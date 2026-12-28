// A standard building in a size of your own: its walls longer or shorter, its
// doors and windows the size they were, moved along to stay in place, or to the
// nearest free place. What no longer fits is left out, and named.
import { footprintWalls } from './geometry/footprint-building.ts';
import { validateBuilding, wallLength } from './geometry/building.ts';
import { PATCHES } from './geometry/wall-patches.ts';
import { layoutBuilding, footprint, type AnyBuilding } from './planner-buildings.ts';

export interface TableSize {
  width: number;
  depth: number;
}
/** How much of the table a building takes: its base, and all that stands out past it. */
export function tableSize(building: unknown): TableSize {
  const points = footprint(layoutBuilding({ name: '', building }, { x: 0, y: 0, a: 0 }, 'x'));
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const span = (v: number[]) => Math.round((Math.max(...v) - Math.min(...v)) * 10) / 10;
  return { width: span(xs), depth: span(ys) };
}

// any: a building's settings, of either kind that has a plain width and depth; checked by validateBuilding.
type Settings = any;
/** Whether its width and depth can be set: a building of four walls, or a shaped one that was not drawn. */
export const canResize = (b: Settings) => {
  const kind = b.kind ?? 'garage';
  return kind === 'garage' ? !b.lane && (b.container ?? 'none') === 'none' : kind === 'footprint' && !['custom', 'octagon', 'round'].includes(b.shape);
};
/** Whether a building this big goes in a space, either way round. A side left empty is as long as you like. */
export function fitsSpace(size: TableSize, space: { length: number | null; width: number | null }) {
  const a = space.length ?? Infinity,
    b = space.width ?? Infinity;
  return (size.width <= a && size.depth <= b) || (size.width <= b && size.depth <= a);
}
/** The size to ask for so a building fills no more than a space, turned the way it fits best. */
export function sizeForSpace(size: TableSize, space: { length: number | null; width: number | null }): TableSize {
  const a = space.length ?? Infinity,
    b = space.width ?? Infinity;
  const at = (x: number, y: number) => ({ width: Math.min(size.width, x), depth: Math.min(size.depth, y) });
  const straight = at(a, b),
    turned = at(b, a);
  return straight.width * straight.depth >= turned.width * turned.depth ? straight : turned;
}

const round = (v: number) => Math.round(v * 10) / 10;
const NAMES: Record<string, string> = { chimney: 'the chimney', rooflights: 'a rooflight', dormers: 'a dormer', extras: 'an add-on', partitions: 'a partition', stairs: 'stairs inside', props: 'a prop', damage: 'a broken piece', climbers: 'a climbing plant', courtyards: 'a courtyard' };

/** The building with these walls, and what had to be left out of it. Refuses a size its walls cannot have. */
export function resizeWalls(from: AnyBuilding, width: number, depth: number): { building: AnyBuilding; dropped: string[] } {
  const was: Settings = validateBuilding(from),
    b: Settings = structuredClone(was);
  const fx = width / was.width,
    fy = depth / was.depth;
  const along = (wall: string) => (wall === 'front' || wall === 'back' ? fx : fy);
  Object.assign(b, { width: round(width), depth: round(depth) });
  const footprintKind = was.kind === 'footprint';
  // Each storey: its size, and where its openings and letters are along their walls.
  const lengths = (s: Settings, shape: Settings): ((wall: string) => number) => {
    if (!footprintKind) return (wall) => wallLength(s, wall);
    const walls = new Map(footprintWalls(shape).map((w) => [w.id, w.length]));
    return (wall) => walls.get(wall) ?? 0;
  };
  if (footprintKind) {
    if (b.wing) b.wing = round(was.wing * Math.min(fx, fy));
    b.courtyards = (b.courtyards ?? []).map((c: Settings) => ({ ...c, x: round(c.x * fx), y: round(c.y * fy), width: round(c.width * fx), depth: round(c.depth * fy) }));
  } else {
    // A set-back storey: as rounded, it must not reach past the one below.
    let below: TableSize = b;
    for (const s of b.upper) {
      if (s.x) s.x = round(s.x * fx);
      if (s.y) s.y = round(s.y * fy);
      if (s.width) s.width = Math.min(round(s.width * fx), round(below.width - (s.x || 0)));
      if (s.depth) s.depth = Math.min(round(s.depth * fy), round(below.depth - (s.y || 0)));
      below = { width: s.width || below.width, depth: s.depth || below.depth };
    }
    if (b.rooms) {
      const total = b.rooms.along === 'width' ? width : depth,
        old = was.rooms.sizes.reduce((a: number, v: number) => a + v, 0);
      const sizes = was.rooms.sizes.map((v: number) => round((v * total) / old));
      sizes[sizes.length - 1] = round(total - sizes.slice(0, -1).reduce((a: number, v: number) => a + v, 0));
      b.rooms.sizes = sizes;
    }
    if (b.accessAt > 0) b.accessAt = round(b.accessAt * along(b.accessWall));
  }
  const old = [was, ...was.upper],
    now = [b, ...b.upper];
  now.forEach((s, k) => {
    const before = lengths(old[k], was),
      after = lengths(s, b);
    // A shaped building's broken pieces are kept with their storey.
    for (const key of footprintKind ? ['openings', 'damage'] : ['openings', 'lettering'])
      if (s[key]) s[key] = s[key].map((o: Settings) => ({ ...o, at: round((o.at * after(o.wall)) / (before(o.wall) || 1)) }));
    // A raised panel keeps its size, its middle as far along as the windows it goes round.
    if (s.trims) s.trims = s.trims.map((t: Settings) => {
      const wall = t.wall === 'all' ? 'front' : t.wall, L = after(wall), half = (t.end - t.start) / 2;
      if (t.place !== 'panel' || !L || !before(wall)) return t;
      const middle = Math.max(half, Math.min(L - half, ((t.start + half) * L) / before(wall)));
      return { ...t, start: round(middle - half), end: round(middle + half) };
    });
  });
  // A patch covers the same share of its wall; one too narrow by then goes.
  let narrow = 0;
  if (!footprintKind)
    now.forEach((s, k) => {
      const f = (p: Settings) => wallLength(s, p.wall) / wallLength(old[k], p.wall);
      // A painted advert keeps its share of the wall as well.
      if (s.adverts) s.adverts = s.adverts.map((a: Settings) => ({ ...a, start: round(a.start * f(a)), end: round(a.end * f(a)) }));
      if (s.patches) s.patches = s.patches.map((p: Settings) => ({ ...p, start: Math.min(round(p.start * f(p)), wallLength(s, p.wall)), end: Math.min(round(p.end * f(p)), wallLength(s, p.wall)) })).filter((p: Settings) => p.end - p.start >= PATCHES.least || (narrow++, false));
    });
  const plan = (o: Settings) => ({ ...o, x: o.x < 0 ? o.x : round(o.x * fx), y: o.y < 0 ? o.y : round(o.y * fy) });
  if (b.chimney) b.chimney = plan(b.chimney);
  for (const key of ['rooflights', 'dormers', 'props', 'stairs']) if (b[key]) b[key] = b[key].map(plan);
  if (b.extras) b.extras = b.extras.map((e: Settings) => ({ ...e, ...(e.at !== undefined && { at: round(e.at * along(e.type === 'passage' ? (e.way === 'side' ? 'left' : 'front') : e.wall)) }), ...(e.x !== undefined && { x: round(e.x * fx) }), ...(e.y !== undefined && { y: round(e.y * fy) }) }));
  // Scaffolding keeps its share of its wall, and of the next one round the corner.
  if (b.extras) b.extras = b.extras.map((e: Settings) => (e.type === 'scaffold' ? { ...e, from: round(e.from * along(e.wall)), to: round(e.to * along(e.wall)), next: round(e.next * along(e.wall === 'front' || e.wall === 'back' ? 'left' : 'front')) } : e));
  if (b.climbers) b.climbers = b.climbers.map((c: Settings) => { const f = along(c.wall); return { ...c, at: round(c.at * f), width: round(c.width * f) }; });
  if (b.damage && !footprintKind) b.damage = b.damage.map((d: Settings) => ({ ...d, at: round(d.at * along(d.wall)) }));
  if (b.partitions)
    b.partitions = b.partitions.map((p: Settings) => {
      const q = { ...p, x0: round(p.x0 * fx), x1: round(p.x1 * fx), y0: round(p.y0 * fy), y1: round(p.y1 * fy) };
      return p.door ? { ...q, door: { ...p.door, at: Math.hypot(q.x1 - q.x0, q.y1 - q.y0) / 2 } } : q;
    });
  delete b.cuts;

  const dropped: string[] = Array(narrow).fill('a patch on a wall');
  const passes = (c: Settings) => {
    try {
      return validateBuilding(c) as AnyBuilding;
    } catch {
      return null;
    }
  };
  const whole = passes(b);
  if (whole) return { building: whole, dropped };
  // Not as it was: the bare walls and roof first, then back what fits, one thing at a time.
  const bare: Settings = { ...structuredClone(b), openings: [], upper: b.upper.map((s: Settings) => ({ ...s, openings: [], ...(s.lettering && { lettering: [] }), ...(s.adverts && { adverts: [] }), ...(s.trims && { trims: [] }), ...(s.damage && { damage: [] }) })) };
  if (bare.lettering) bare.lettering = [];
  if (bare.adverts) bare.adverts = [];
  if (bare.trims) bare.trims = [];
  for (const key of Object.keys(NAMES)) if (bare[key]) bare[key] = Array.isArray(bare[key]) ? [] : null;
  const door = footprintKind ? 'none' : bare.door;
  if (!footprintKind) {
    // The garage door and the sign as wide as there is room for; the way up, if it still reaches.
    const inside = Math.min(...(b.rooms?.along === 'width' ? b.rooms.sizes : [b.width])) - 16;
    if (door !== 'none') bare.doorWidth = Math.min(bare.doorWidth, Math.floor(inside));
    if (bare.sign !== 'none') bare.signWidth = Math.min(bare.signWidth, Math.floor(b.width - 10));
  }
  let ok = passes(bare);
  // The garage door narrower still, where its frame or the kit's corners need the room.
  for (let w = bare.doorWidth - 1; !ok && door !== 'none' && w >= was.doorWidth / 3; w--) if ((ok = passes({ ...bare, doorWidth: w }))) bare.doorWidth = w;
  if (!ok && bare.access !== undefined && bare.access !== 'none' && (ok = passes({ ...bare, access: 'none' }))) {
    bare.access = 'none';
    dropped.push('the way up');
  }
  if (!ok && bare.sign !== undefined && bare.sign !== 'none' && (ok = passes({ ...bare, sign: 'none' }))) {
    bare.sign = 'none';
    dropped.push('the sign');
  }
  if (!ok && bare.stepRoof && (ok = passes({ ...bare, stepRoof: 'none' }))) {
    bare.stepRoof = 'none';
    dropped.push('the roofs on the steps');
  }
  if (!ok) return { building: validateBuilding(bare) as AnyBuilding, dropped }; // says why it cannot be this size
  // What a thing is, and how it is put in: `by` further along, for the nearest place that is free.
  const tries: { name: string; add: (c: Settings, by: number) => void; reach?: number }[] = [];
  const target = (c: Settings, k: number) => (k ? c.upper[k - 1] : c);
  now.forEach((s, k) => {
    // The doors first: a house can miss a window sooner than its way in.
    for (const o of [...s.openings].sort((p: Settings, q: Settings) => +(q.type === 'door') - +(p.type === 'door'))) tries.push({ name: o.type === 'door' ? 'a door' : 'a window', reach: 60, add: (c, by) => target(c, k).openings.push(by ? { ...o, at: round(o.at + by) } : o) });
  });
  for (const key of ['courtyards', 'extras', 'chimney', 'rooflights', 'dormers', 'partitions', 'stairs', 'damage', 'props', 'climbers'])
    if (Array.isArray(b[key])) for (const item of b[key]) tries.push({ name: NAMES[key], reach: item.at === undefined && item.x === undefined ? 0 : 40, add: (c, by) => c[key].push(!by ? item : item.at === undefined ? { ...item, x: round(item.x + by) } : { ...item, at: round(item.at + by) }) });
    else if (b[key]) tries.push({ name: NAMES[key], add: (c) => (c[key] = b[key]) });
  now.slice(1).forEach((s, i) => {
    for (const d of s.damage ?? []) tries.push({ name: NAMES.damage, reach: 40, add: (c, by) => c.upper[i].damage.push(by ? { ...d, at: round(d.at + by) } : d) });
  });
  now.forEach((s, k) => {
    for (const l of s.lettering ?? []) tries.push({ name: 'lettering', reach: 40, add: (c, by) => target(c, k).lettering.push(by ? { ...l, at: round(l.at + by) } : l) });
  });
  now.forEach((s, k) => {
    for (const a of s.adverts ?? []) tries.push({ name: 'a painted advert', reach: 40, add: (c, by) => target(c, k).adverts.push(by ? { ...a, start: round(a.start + by), end: round(a.end + by) } : a) });
  });
  // The trim strips last: they go round all the rest.
  now.forEach((s, k) => {
    for (const t of s.trims ?? []) tries.push({ name: t.place === 'panel' ? 'a raised panel' : 'a trim strip', reach: t.place === 'panel' ? 12 : 0, add: (c, by) => { const q = target(c, k); q.trims = [...(q.trims ?? []), by ? { ...t, start: round(t.start + by), end: round(t.end + by) } : t]; } });
  });
  let made: Settings = bare;
  for (const { name, add, reach = 0 } of tries) {
    let put = false;
    for (let step = 0; !put && step <= reach; step += 2)
      for (const by of step ? [step, -step] : [0]) {
        const next = structuredClone(made);
        add(next, by);
        const good = passes(next);
        if (!good) continue;
        (made = next), (ok = good), (put = true);
        break;
      }
    if (!put) dropped.push(name);
  }
  return { building: ok!, dropped };
}

/** The building to stand on a piece of table this big, and what had to be left out of it. */
export function resizeToTable(from: AnyBuilding, want: TableSize) {
  const b: Settings = validateBuilding(from),
    now = tableSize(b);
  let result = resizeWalls(b, b.width + want.width - now.width, b.depth + want.depth - now.depth);
  // What stood out past the walls can have gone: measure again, once.
  const got = tableSize(result.building),
    r: Settings = result.building;
  if (Math.abs(got.width - want.width) > 0.2 || Math.abs(got.depth - want.depth) > 0.2) {
    const again = resizeWalls(b, r.width + want.width - got.width, r.depth + want.depth - got.depth);
    const size = tableSize(again.building);
    if (size.width <= want.width + 0.2 && size.depth <= want.depth + 0.2) result = again;
  }
  return result;
}

/** What was left out, in words: "a window × 2, the chimney". */
export function droppedText(dropped: readonly string[]) {
  const count = new Map<string, number>();
  for (const d of dropped) count.set(d, (count.get(d) ?? 0) + 1);
  return [...count].map(([name, n]) => (n > 1 ? n + ' × ' + name.replace(/^an? /, '') : name)).join(', ');
}
