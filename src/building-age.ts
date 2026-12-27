// The age of a whole building in one go: new, used, worn or ruined. It uses the
// settings there are already (the wear of the walls, fallen plaster, rusty
// sheets, broken and boarded windows, a roof with its tiles gone, holes with
// rubble, ivy, old adverts), each of them put to the test on its own, so what
// cannot be on this building is simply left out. A building is made clean
// first, so one age after another never piles up. What was there before is
// kept beside the colours, and New puts it back. No DOM.
import { checkAged, type Age, type Aged } from './building-aged.ts';
import { addAdvert, addClimber, freeRooms } from './building-dress.ts';
import { WALLS, validateBuilding, wallSpots } from './geometry/building.ts';
import { RALLY_KINDS } from './geometry/rally-kinds.ts';
import { chance } from './geometry/terrace-maker.ts';

// any: a building of any kind and its colours as the page has them.
type Loose = any;
const LOOKS = {
  used: { wear: 22, fade: 0.1, sign: 25 },
  worn: { wear: 52, fade: 0.24, sign: 50 },
  ruined: { wear: 85, fade: 0.42, sign: 72 },
} as const;
/** Finishes that are old by themselves, and what they are new; the other way round for a building that gets old. */
const NEW_OF: Readonly<Record<string, string>> = { fallenplaster: 'plain', crack: 'plain', rustysheets: 'metal', weathered: 'planks' };
const PLASTER = 'fallenplaster', RUST = 'rustysheets', GREY = 'weathered';

const kindOf = (b: Loose): string => b.kind ?? 'garage';
/** Its storeys, or its sections. */
const partsOf = (b: Loose): [string, Loose][] => (kindOf(b) === 'sections' ? b.sections.map((s: Loose, i: number) => ['sections.' + i, s]) : [['', b], ...(b.upper ?? []).map((s: Loose, i: number) => ['upper.' + i, s])]);
/** The settings that say what walls and roofs are made of, by their paths. */
function finishes(b: Loose): [path: string, holder: Loose, key: string, place: 'wall' | 'roof'][] {
  const out: [string, Loose, string, 'wall' | 'roof'][] = [], kind = kindOf(b);
  const add = (at: string, holder: Loose, key: string, place: 'wall' | 'roof') => { if (typeof holder[key] === 'string') out.push([at ? at + '.' + key : key, holder, key, place]); };
  if (Object.hasOwn(RALLY_KINDS, kind)) {
    for (const key of ['walls', 'base', 'piers', 'sides', 'texture']) add('', b, key, 'wall');
    add('', b, 'roof', 'roof');
    return out;
  }
  for (const [at, s] of partsOf(b)) {
    add(at, s, 'wallTexture', 'wall');
    add(at, s, 'lowerTexture', 'wall');
    for (const wall of Object.keys(s.wallTextures ?? {})) add((at ? at + '.' : '') + 'wallTextures', s.wallTextures, wall, 'wall');
  }
  add('', b, 'roofTexture', 'roof');
  return out;
}
/** Settings of single kinds that show their age. */
const OLD: Readonly<Record<string, readonly { key: string; to: string; from: Age[] }[]>> = {
  freewall: [{ key: 'top', to: 'ruined', from: ['ruined'] }],
  factorychimney: [{ key: 'crown', to: 'broken', from: ['ruined'] }],
  roadsign: [{ key: 'paint', to: 'rust', from: ['worn', 'ruined'] }],
};
const NEW_BY_KIND: Readonly<Record<string, Record<string, [old: string, fresh: string]>>> = { freewall: { top: ['ruined', 'coping'] }, factorychimney: { crown: ['broken', 'corbel'] }, roadsign: { paint: ['rust', 'iron'] } };

/** The building with one change to it, or as it was when that cannot be. */
function attempt(b: Loose, change: (next: Loose) => void): Loose {
  const next = structuredClone(b);
  try {
    change(next);
    return validateBuilding(next);
  } catch {
    return b;
  }
}
const plantKey = (c: Loose) => ['plant', c.wall, c.kind, c.root, c.number].join('|');
const signKey = (a: Loose, k: number) => ['sign', k, a.wall, a.number, ...a.lines].join('|');
const mix = (a: number, b: number, t: number) => [16, 8, 0].reduce((v, s) => v | (Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s), 0);
/** What paint turns to with the years: grey-brown, a little darker. */
const DUST = 0x7f786c;

/** The building as new: every setting of age off, what an age changed as it was. */
export function cleanBuilding(building: Loose, colours: Loose): { building: Loose; colours: Loose } {
  let b = validateBuilding(building) as Loose;
  const { aged: raw, ...rest } = colours ?? {}, aged = checkAged(raw), c = { ...rest };
  if (kindOf(b) === 'terrace' || kindOf(b) === 'props') return { building: b, colours: c };
  const before = new Map((aged?.was ?? []).map(([path, from, to]) => [path, [from, to]] as const));
  // Damage first: a roof put back, or a texture, may need the walls whole.
  if (b.damage?.length) {
    const open = b.damage.some((d: Loose) => (d.kind ?? 'top') === 'top');
    b = attempt(b, (q) => (q.damage = []));
    if (open) b = attempt(b, (q) => (q.leaveOut = q.leaveOut.filter((w: string) => w !== 'roof')));
  }
  if (b.roofDamage) b = attempt(b, (q) => (q.roofDamage = null));
  if (kindOf(b) === 'garage' && partsOf(b).some(([, s]) => s.openings.some((o: Loose) => o.state)))
    b = attempt(b, (q) => { for (const [, s] of partsOf(q)) for (const o of s.openings) for (const key of ['state', 'statePattern', 'stateFill']) delete o[key]; });
  if (aged?.added.length) b = attempt(b, (q) => {
    q.climbers = (q.climbers ?? []).filter((p: Loose) => !aged.added.includes(plantKey(p)));
    partsOf(q).forEach(([, s], k) => { if (s.adverts) s.adverts = s.adverts.filter((a: Loose) => !aged.added.includes(signKey(a, k))); });
  });
  if (partsOf(b).some(([, s]) => s.adverts?.some((a: Loose) => a.wear))) b = attempt(b, (q) => { for (const [, s] of partsOf(q)) for (const a of s.adverts ?? []) a.wear = 0; });
  if (b.wear) b = attempt(b, (q) => (q.wear = 0));
  const paths = finishes(b).map(([path, holder, key]) => [path, holder[key]] as const);
  for (const [path, now] of paths) {
    const known = before.get(path), to = known && known[1] === now ? known[0] : NEW_OF[now];
    if (to) b = attempt(b, (q) => { const f = finishes(q).find(([p, holder, key]) => p === path && holder[key] === now); if (f) f[1][f[2]] = to; });
  }
  for (const [key, [old, fresh]] of Object.entries(NEW_BY_KIND[kindOf(b)] ?? {}))
    if (b[key] === old) b = attempt(b, (q) => (q[key] = before.get(key)?.[0] ?? fresh));
  for (const [surface, from, to] of aged?.paint ?? []) if (c[surface] === to) c[surface] = from;
  return { building: b, colours: c };
}

/** The building at an age: from its clean self, so it does not matter how old it was before. The same number gives the same damage. */
export function ageBuilding(building: Loose, colours: Loose, level: Age, number = 1): { building: Loose; colours: Loose } {
  const clean = cleanBuilding(building, colours);
  if (level === 'new' || ['terrace', 'props'].includes(kindOf(clean.building))) return clean;
  const look = LOOKS[level], ruined = level === 'ruined', worn = level !== 'used', kind = kindOf(clean.building);
  const lot = (...of: (string | number)[]) => chance('age', number, ...of), was: Aged['was'] = [], added: string[] = [];
  let b = clean.building;
  if ('wear' in b) b = attempt(b, (q) => (q.wear = look.wear));
  // What was of an old finish already keeps it, whatever made it so.
  const wasOld = new Map(finishes(validateBuilding(building)).map(([path, holder, key]) => [path, holder[key]] as const));
  const oldAgain = (path: string, now: string) => { const had = wasOld.get(path); return had && NEW_OF[had] === now && !checkAged(colours?.aged)?.was.some(([p]) => p === path) ? had : null; };
  // Plaster comes off in patches, on a wall here and there at first; sheets of steel rust, planks go grey.
  if (worn) {
    const plastered = finishes(b).filter(([, holder, key, place]) => place === 'wall' && holder[key] === 'plain'), first = Math.floor(lot('plaster') * plastered.length);
    for (const [path, holder, key, place] of finishes(b)) {
      const now = holder[key], i = plastered.findIndex(([p]) => p === path), to = oldAgain(path, now) ?? (place === 'wall' && now === 'plain' && (ruined || i === first || lot('plaster', path) < 0.5) ? PLASTER : place === 'roof' && now === 'metal' ? RUST : ruined && now === 'planks' ? GREY : null);
      if (!to) continue;
      const next = attempt(b, (q) => { const f = finishes(q).find(([p]) => p === path)!; f[1][f[2]] = to; });
      if (next !== b) (b = next), was.push([path, now, to]);
    }
  }
  for (const { key, to, from } of OLD[kind] ?? []) if (from.includes(level) && b[key] !== to) {
    const now = b[key], next = attempt(b, (q) => (q[key] = to));
    if (next !== b) (b = next), was.push([key, now, to]);
  }
  if (kind === 'garage') b = ageHouse(b, level, lot, added);
  // Colours chosen for it fade; those that follow a texture have its wear already.
  const c = { ...clean.colours }, paint: Aged['paint'] = [];
  for (const surface of ['walls', 'band', 'roof', 'trim', 'doors', 'frames']) {
    const from = c[surface];
    if (!Number.isInteger(from)) continue;
    const to = mix(from, DUST, look.fade);
    if (to !== from) (c[surface] = to), paint.push([surface, from, to]);
  }
  const aged: Aged = { level, number, was, paint, added };
  return { building: b, colours: { ...c, aged } };
}

type Lot = (...of: (string | number)[]) => number;
/** What only a building of four walls can have: its windows, its roof, holes, plants and adverts. */
function ageHouse(start: Loose, level: Age, lot: Lot, added: string[]): Loose {
  let b = start;
  const ruined = level === 'ruined', worn = level !== 'used', ds = 32 / (b.scale ?? 32);
  // The sides first, where it shows; the front keeps its looks longest.
  const last = (w: string) => ({ back: 1, front: 2 })[w] ?? 0;
  const byAge = (list: readonly string[], what: string) => [...list].sort((p, q) => last(p) - last(q) || lot(what, p) - lot(what, q));
  const walls = byAge(WALLS.filter((w) => !b.leaveOut.includes(w) && !(b.joined ?? []).includes(w)), 'walls');
  for (const [, s] of partsOf(b)) if (s.adverts?.length) { b = attempt(b, (q) => { for (const [, u] of partsOf(q)) for (const a of u.adverts ?? []) a.wear = LOOKS[level as 'used'].sign; }); break; }
  if (worn) {
    // Windows: some with their panes out, some boarded up; a door boarded up in a ruin.
    const all = partsOf(b).flatMap(([, s], k) => s.openings.map((o: Loose, i: number) => ({ o, k, i })));
    const order = all.map((q) => ({ ...q, at: lot('window', q.k, q.i) + (q.o.wall === 'front' ? 0.12 : 0) + (q.o.type === 'door' ? 0.25 : 0) + (q.o.boxed || q.o.shut || q.o.awning ? 0.3 : 0) }));
    const take = Math.max(1, Math.round(all.length * (ruined ? 0.62 : 0.2)));
    let done = 0;
    for (const { o, k, i } of order.sort((p, q) => p.at - q.at)) {
      if (done >= take) break;
      // Boards would stand in the awning over it.
      const pick = lot('state', k, i), states = o.awning ? ['broken'] : o.type === 'door' ? (ruined ? (pick < 0.4 ? ['broken', 'boarded'] : ['boarded']) : ['broken']) : pick < (ruined ? 0.5 : 0.6) ? ['broken', 'boarded'] : pick < 0.92 || !ruined ? ['boarded'] : ['bricked'];
      for (const state of states) {
        const next = attempt(b, (q) => { const w = partsOf(q)[k][1].openings[i]; w.state = state; w.statePattern = 1 + Math.floor(lot('pattern', k, i) * 99); });
        if (next === b) continue;
        b = next;
        done++;
        break;
      }
    }
    // The roof: tiles gone, and of a ruin the rafters bare on one side or a corner down.
    const flat = b.roof === 'flat', pattern = 1 + Math.floor(lot('roof') * 99), side = ['back', 'left', 'right'][Math.floor(lot('side') * 3)], corner = ['back-left', 'back-right', 'front-left', 'front-right'][Math.floor(lot('corner') * 4)];
    const damage = ruined
      ? [...(lot('fall') < 0.55 ? [{ missing: 26, bare: flat ? 0 : 22, bareFrom: side, corner, cornerSize: Math.round(Math.min(b.width, b.depth) * 0.3), pattern }] : []), { missing: 30, bare: flat ? 26 : 38, bareFrom: side, pattern }, { missing: 30, bare: 30, bareFrom: 'back', pattern }, { missing: 34, pattern }]
      : [{ missing: flat ? 7 : 12, pattern }, { missing: 5, pattern }];
    for (const d of damage) {
      const next = attempt(b, (q) => (q.roofDamage = d));
      if (next !== b) { b = next; break; }
    }
    // The outer layer of a wall off in one place; of a ruin a hole right through too, the bricks at its foot.
    const breaks = ruined ? ['hole', 'skin', 'skin'] : ['skin'];
    breaks.forEach((what, n) => { b = breakIn(b, walls, what, n, ruined, lot); });
    // Ivy finds its way up.
    for (let n = 0; n < (ruined ? 2 : 1); n++) {
      if (!ruined && lot('ivy') > 0.7) break;
      try {
        const have = (b.climbers ?? []).length, grown = addClimber(b, walls.slice(n));
        const next = attempt(grown, (q) => { const p = q.climbers[have], k = ruined ? 1 : 0.62; p.kind = lot('kind', n) < 0.75 ? 'ivy' : 'creeper'; p.number = 1 + Math.floor(lot('plant', n) * 99); p.height = Math.max(4, Math.round(p.height * k * (0.75 + 0.25 * lot('high', n)))); p.width = Math.max(4, Math.round(p.width * (ruined ? 1 : 0.7))); p.coverage = ruined ? 74 : 58; });
        b = next;
        added.push(plantKey(b.climbers[have]));
      } catch {
        break;
      }
    }
  }
  // An advert painted long ago, on a wall of brick with room for a large one.
  const bare = walls.filter((w) => w !== 'front' && [...BRICKS, 'plain', PLASTER].includes(textureAt(b, 0, w)));
  if (worn && bare.length && !b.adverts?.length && lot('advert') < 0.6)
    try {
      const next = addAdvert(b, 0, bare), a = next.adverts.at(-1);
      if (a.end - a.start >= 44 * ds && a.to - a.from >= 20 * ds)
        b = attempt(next, (q) => { const n = q.adverts.at(-1), [ground, ink] = [['cream', 'fadedBlue'], ['cream', 'fadedRed'], ['fadedBlue', 'cream'], ['fadedRed', 'cream']][Math.floor(lot('ink') * 4)]; n.wear = LOOKS[level as 'worn'].sign; n.number = 1 + Math.floor(lot('sign') * 99); n.ground = ground; n.ink = ink; }), added.push(signKey(b.adverts.at(-1), 0));
    } catch {
      // No bare wall to paint it on.
    }
  return b;
}

const BRICKS = ['brick', 'flemish', 'english', 'roman', 'oldbrick'];
const textureAt = (b: Loose, storey: number, wall: string): string => { const s = storey ? b.upper[storey - 1] : b; return s.wallTextures?.[wall] ?? s.wallTexture; };
/** A broken place in the freest part of a wall, or the building as it was. */
function breakIn(b: Loose, walls: readonly string[], kind: string, n: number, ruined: boolean, lot: Lot): Loose {
  const ds = 32 / (b.scale ?? 32), half = (v: number) => Math.round(v * 2) / 2;
  for (let w = 0; w < walls.length; w++) {
    const wall = walls[(n + w) % walls.length], storeys = 1 + b.upper.length;
    for (let j = 0; j < storeys; j++) {
      const storey = (n + j) % storeys;
      let rooms: number[][];
      try {
        const { length, height, taken } = wallSpots(b, storey, wall);
        const others = b.damage.filter((d: Loose) => d.wall === wall && d.storey === storey).map((d: Loose) => [d.at - d.width / 2 - 6 * ds, 0, d.at + d.width / 2 + 6 * ds, height]);
        // As far from the corners, the floors and the frames of windows as a hole keeps (breakWall).
        const near = 6 * Math.max(ds, 0.6), corner = 10 * Math.max(ds, 0.6);
        rooms = freeRooms(length, height, [[0, 0, corner, height], [length - corner, 0, length, height], ...taken.map(([a, c, e, f]) => [a - near, c - near, e + near, f + near]), ...others], 5 * Math.max(ds, 0.6)).filter(([u0, z0, u1, z1]) => u1 - u0 >= 14 * ds && z1 - z0 >= 12 * ds).sort((p, q) => (q[2] - q[0]) * (q[3] - q[1]) - (p[2] - p[0]) * (p[3] - p[1]));
      } catch {
        continue;
      }
      for (const [u0, z0, u1, z1] of rooms.slice(0, 3)) {
        const width = half(Math.min(u1 - u0 - 2 * ds, (kind === 'hole' ? 34 : 26) * ds * (0.8 + 0.5 * lot('wide', n)))), depth = half(Math.min(z1 - z0 - 2 * ds, width * (0.6 + 0.3 * lot('deep', n)), 30 * ds)), at = half(u0 + width / 2 + ds + (u1 - u0 - width - 2 * ds) * lot('at', n)), above = half(z0 + ds + (z1 - z0 - depth - 2 * ds) * lot('above', n) * (kind === 'hole' ? 0.5 : 1));
        // Between bricks, a small hole closes up again.
        if (kind === 'hole' && (width < 18 * ds || depth < 14 * ds)) continue;
        const d = { wall, at, width, depth, kind, storey, above, edge: BRICKS.includes(textureAt(b, storey, wall)) ? 'bricks' : 'ragged', skin: kind === 'hole' ? half(4 * ds) : 0, rubble: kind === 'hole' && ruined ? half(14 * ds) : 0, number: 1 + Math.floor(lot('break', n) * 99) };
        for (const more of [{}, { skin: 0, rubble: 0 }]) {
          const next = attempt(b, (q) => q.damage.push({ ...d, ...more }));
          if (next !== b) return next;
        }
      }
    }
  }
  return b;
}

/** Whether the years show on this building: something of it can change besides its colours. */
export const canAge = (building: Loose): boolean => !['terrace', 'props'].includes(kindOf(building)) && ('wear' in building || kindOf(building) in OLD);
