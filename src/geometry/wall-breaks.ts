// Broken walls: a piece gone from the top of a wall, a hole anywhere in it, or
// only its outer layer fallen off, with the bricks behind it showing. The edge
// follows the wall's own bricks, blocks or stones, some of them broken in two,
// or runs ragged through a wall without any. What fell out lies in a heap at
// the foot of the wall, if wanted.
//
// All of it is cut square into a wall that prints flat, its outside up: nothing
// hangs. The heap prints as it stands: each brick reaches down to the ground.
import { ACCENT_MARK, DRAWN, jointPolygons, tagged, unitsOf, wallSeed, type TextureSettings } from './building-texture.ts';
import { rect, seeded } from './textures/pattern.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

/** What is broken. */
export const BREAK_KINDS = Object.freeze([
  ['top', 'The top of the wall'],
  ['hole', 'A hole right through'],
  ['skin', 'Only the outer layer'],
] as const);
export type BreakKind = (typeof BREAK_KINDS)[number][0];
/** How its edge runs. */
export const BREAK_EDGES = Object.freeze([
  ['bricks', 'Along the bricks'],
  ['ragged', 'Ragged'],
] as const);
export type BreakEdge = (typeof BREAK_EDGES)[number][0];

/** What a break has besides its wall, its place, its width and its depth. One saved without any of it is as it always was. */
export interface BreakMore {
  kind?: BreakKind;
  /** The storey it is in, 0 the ground floor; the top of a wall breaks on the top storey only. */
  storey?: number;
  /** Its foot above the floor, for a hole or an outer layer. */
  above?: number;
  edge?: BreakEdge;
  /** How far the outer layer is off round it. */
  skin?: number;
  /** How far the heap at the foot of the wall reaches out; 0 for none. */
  rubble?: number;
  /** Another pattern. */
  number?: number;
}
export const BREAK_KEYS = Object.freeze(['kind', 'storey', 'above', 'edge', 'skin', 'rubble', 'number'] as const);
export const BREAK_LIMITS = Object.freeze({ skin: [0, 40], rubble: [0, 60], number: [1, 99] } as const);
/** A new break in the page. */
export const NEW_BREAK = Object.freeze({ edge: 'bricks', skin: 4, rubble: 0, number: 1 } as const);

/** A break made the old way: from the top, by its size alone. */
export const isOldBreak = (d: object) => !BREAK_KEYS.some((k) => k in d);

export interface BreakWall {
  wall: string;
  length: number;
  /** Its floor and its eaves, and how far up its solid can reach. */
  floor: number;
  eave: number;
  over: number;
  thick: number;
  /** The textures of the wall: its own, and one along its foot up to `split`. */
  main: string;
  lower: string;
  split: number;
  /** Parts of it in another material, [u0, z0, u1, z1], where each is drawn from and its rows start. */
  patches?: readonly { texture: string; box: readonly [number, number, number, number]; bottom: number; origin: number }[];
  /** Kept whole: from the corners, over the floor and under the eaves. */
  side: number;
  low: number;
  high: number;
  /** Windows, doors and their frames: [u0, z0, u1, z1], room round them. */
  clear: readonly (readonly [number, number, number, number])[];
}
interface Placed extends BreakMore {
  at: number;
  width: number;
  depth: number;
}

const CROOKED = 0.3; // how much of its size an edge wanders
const FINE = 0.35; // slivers thinner than twice this go
/** Rounded blob: how far out a place lies, 1 on the edge, for a break `grow` larger all round. */
function reachOf(d: Placed, w: BreakWall, grow: number) {
  const random = seeded((d.number ?? 1) * 7177 + Math.round(d.at * 10) * 31 + wallSeed(w.wall)),
    waves = [2, 3, 5, 7].map((n) => ({ n, phase: random() * 2 * Math.PI, size: (0.5 + random()) / n }));
  const total = waves.reduce((s, q) => s + q.size, 0);
  const wander = (t: number) => 1 - CROOKED * (0.5 + 0.5 * waves.reduce((s, q) => s + (q.size / total) * Math.sin(q.n * t + q.phase), 0));
  const a = d.width / 2 + grow;
  if ((d.kind ?? 'top') === 'top') {
    // Deepest near its middle, its sides climbing to the top.
    const lean = (random() - 0.5) * 0.5;
    return (u: number, z: number) => {
      const t = (u - d.at) / a;
      if (Math.abs(t) >= 1) return 2;
      const deep = (d.depth + grow) * Math.pow(1 - Math.pow(Math.abs(t + lean * (1 - t * t)), 2.2), 0.6) * wander(t * 3 + 1);
      return deep > 0 && Number.isFinite(deep) ? (w.eave - z) / deep : 2;
    };
  }
  const b = d.depth / 2 + grow,
    zc = w.floor + (d.above ?? 0) + d.depth / 2;
  return (u: number, z: number) => {
    const x = (u - d.at) / a,
      y = (z - zc) / b;
    return Math.pow(Math.pow(Math.abs(x), 2.6) + Math.pow(Math.abs(y), 2.6), 1 / 2.6) / wander(Math.atan2(y, x));
  };
}

/** The bricks or stones of a wall, its foot in its own texture; none for a wall without any. */
export function unitsOn(w: BreakWall, scale: number): Ring[] {
  const seed = wallSeed(w.wall),
    x: Vec2 = [0, w.length],
    part = (kind: string, lo: number, hi: number) => (hi > lo ? unitsOf(kind, 'wall', x, [lo, hi], scale, seed) : []);
  let all = w.split > w.floor ? [...part(w.lower, w.floor, w.split), ...part(w.main, w.split, w.over)] : part(w.main, w.floor, w.over);
  // A patch has its own, cut off at its edge like the wall's round it.
  for (const { texture, box: [a, c, e, f], bottom, origin } of w.patches ?? []) {
    all = all.flatMap((r) => {
      const [[u0, z0], , [u1, z1]] = r;
      if (u1 <= a || u0 >= e || z1 <= c || z0 >= f) return [r];
      const m0 = Math.max(z0, c), m1 = Math.min(z1, f);
      return ([[u0, z0, u1, c], [u0, f, u1, z1], [u0, m0, a, m1], [e, m0, u1, m1]] as const).flatMap(([x0, y0, x1, y1]) => (x1 - x0 > LEFT && y1 - y0 > LEFT ? [rect(x0, y0, x1, y1)] : []));
    });
    all.push(...unitsOf(texture, 'wall', x, [bottom, w.over], scale, seed, origin).flatMap((r) => {
      const [[u0, z0], , [u1, z1]] = r, x0 = Math.max(u0, a), y0 = Math.max(z0, c), x1 = Math.min(u1, e), y1 = Math.min(z1, f);
      return x1 - x0 > LEFT && y1 - y0 > LEFT ? [x0 === u0 && y0 === z0 && x1 === u1 && y1 === z1 ? r : rect(x0, y0, x1, y1)] : [];
    }));
  }
  return all;
}
const LEFT = 0.4; // less of a brick than this is nothing
/** What the wall is made of in the middle of a break, and whether that is a patch. */
export function materialAt(w: BreakWall, d: Placed): { kind: string; patch: boolean } {
  const z = (d.kind ?? 'top') === 'top' ? w.eave - d.depth / 2 : w.floor + (d.above ?? 0) + d.depth / 2,
    p = w.patches?.find(({ box: [a, c, e, f] }) => d.at > a && d.at < e && z > c && z < f);
  return p ? { kind: p.texture, patch: true } : { kind: w.main, patch: false };
}

/** Broken in two across it: the end that stays goes, its broken side uneven. */
function half([p, , q]: Ring, towards: number, random: () => number): Ring {
  const [x0, z0] = p,
    [x1, z1] = q,
    s = x0 + (x1 - x0) * (0.35 + 0.3 * random()),
    jag = Math.min((x1 - x0) * 0.16, (z1 - z0) * 0.4),
    side: Ring = [0, 0.35, 0.7, 1].map((t, i): Vec2 => [s + (i % 2 ? 1 : -1) * jag * (0.4 + 0.6 * random()), z0 + (z1 - z0) * t]);
  return towards > (x0 + x1) / 2 ? [...side, [x1, z1], [x1, z0]].reverse() as Ring : [[x0, z0], ...side, [x0, z1]];
}
const areaOf = (r: readonly (readonly number[])[]) => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2;
const upright = (r: Ring): Ring => (areaOf(r) < 0 ? [...r].reverse() as Ring : r);

/** What a break takes out of its wall, seen from outside: right through, and of the outer layer round it. */
export function breakOutline(wasm: Wasm, own: Own, d: Placed, w: BreakWall, scale: number): { through: CrossSection | null; skin: CrossSection | null } {
  const { CrossSection } = wasm,
    kind = d.kind ?? 'top',
    k = scale / 100,
    top = kind === 'top' ? w.over : w.eave - w.high,
    x0 = w.side, x1 = w.length - w.side, z0 = w.floor + w.low;
  const inside = reachOf(d, w, 0), all = (d.edge ?? 'bricks') === 'bricks' ? unitsOn(w, scale) : [];
  // Some brick patterns have no single bricks to follow. Over a foot of stones, those stones are none of this break's.
  const units = all.some(([[a, lo], , [b, hi]]) => inside((a + b) / 2, (lo + hi) / 2) < 1) ? all : [];
  const near = w.clear.filter(([a, , b]) => b > d.at - d.width && a < d.at + d.width);
  const cut = (grow: number, turn: number): CrossSection | null => {
    const reach = reachOf(d, w, grow),
      random = seeded((d.number ?? 1) * 919 + turn * 131 + Math.round(d.at));
    let shape: CrossSection;
    if (units.length) {
      const gone: Ring[] = [];
      for (const r of units) {
        const [[a, lo], , [b, hi]] = r,
          chance = random();
        if (a < x0 || b > x1 || lo < z0 - 1e-6 || (kind !== 'top' && hi > top + 1e-6)) continue;
        if (near.some((q) => b > q[0] && a < q[2] && hi > q[1] && lo < q[3])) continue;
        const f = reach((a + b) / 2, (lo + hi) / 2);
        if (f >= 1) continue;
        // One in three on the edge is broken in two, its far end left in the wall.
        const edge = Math.max(reach(a, (lo + hi) / 2), reach(b, (lo + hi) / 2)) >= 1;
        gone.push(edge && chance < 0.36 ? upright(half(r, d.at, random)) : r);
      }
      if (!gone.length) return null;
      shape = own(new CrossSection(gone, 'NonZero'));
    } else {
      // No bricks to follow: a jagged line round the same shape.
      const step = Math.max(1.6, 3 * k),
        ring: Ring = [];
      const jag = () => 1 - 0.13 * random();
      if (kind === 'top') {
        const a = d.width / 2 + grow, n = Math.max(6, Math.round((2 * a) / step));
        const foot = (u: number) => { let lo = 0; for (let z = 0; z <= d.depth + grow; z += 0.25) if (reach(u, w.eave - z) < 1) lo = z; return lo; };
        ring.push([d.at - a, w.over + 1]);
        for (let i = 0; i <= n; i++) { const u = d.at - a + (2 * a * i) / n; ring.push([u, w.eave - foot(Math.min(d.at + a - 0.01, Math.max(d.at - a + 0.01, u))) * jag()]); }
        ring.push([d.at + a, w.over + 1]);
      } else {
        const a = d.width / 2 + grow, b = d.depth / 2 + grow, zc = w.floor + (d.above ?? 0) + d.depth / 2,
          n = Math.max(9, Math.round((Math.PI * (a + b)) / step));
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.6 * (random() - 0.5)) * 2 * Math.PI) / n, c = Math.cos(t), s = Math.sin(t),
            f = 1 / reach(d.at + a * c, zc + b * s);
          ring.push([d.at + a * c * f * jag(), zc + b * s * f * jag()]);
        }
      }
      shape = own(own(new CrossSection([upright(ring)], 'NonZero')).intersect(own(new CrossSection([rect(x0, z0, x1, top + (kind === 'top' ? 2 : 0))], 'Positive'))));
      if (near.length) shape = own(shape.subtract(own(new CrossSection(near.map(([a, lo, b, hi]) => rect(a, lo, b, hi)), 'NonZero'))));
    }
    // Slivers of wall between two bricks gone, and slits, go; bricks left without a neighbour fall out.
    const e = FINE;
    shape = own(own(own(shape.offset(e, 'Miter')).offset(-2 * e, 'Miter')).offset(e, 'Miter'));
    const rings = shape.toPolygons().map((r) => r.map(([x, y]): Vec2 => [x, y])) as Ring[];
    const outer = rings.filter((r) => areaOf(r) > 0.5);
    if (!outer.length) return null;
    return own(new CrossSection(outer, 'NonZero'));
  };
  const through = kind === 'skin' ? null : cut(0, 1);
  if (kind !== 'skin' && !through) return { through: null, skin: null };
  const round = kind === 'skin' ? cut(0, 1) : (d.skin ?? 0) > 0 ? cut(d.skin!, 2) : null;
  return { through, skin: round && through ? own(round.add(through)) : round };
}

/** What the cuts of an outer layer show: bricks of their own colour behind plaster or sheets, more of the same in masonry. */
export const barePaint = (own: Own, w: BreakWall, d: Placed) => {
  const { kind: made, patch } = materialAt(w, d), masonry = ['brick', 'block', 'stone', 'ashlar'].includes(made), as = (kind: string) => (s: Manifold) => tagged(own, s, kind, ACCENT_MARK);
  if (masonry && patch) return { face: (s: Manifold) => tagged(own, s, made, 0, 'patch'), joint: (s: Manifold) => tagged(own, s, made, 1, 'patch') };
  return masonry ? { face: (s: Manifold) => s, joint: (s: Manifold) => brickTag(own, s, w.main) } : { face: as('fillbrick'), joint: as('fillmortar') };
};
/** How deep the outer layer comes off, and the joints of the bricks behind it; null in a wall too thin for it. */
export function skinDepth(thick: number, joints: number): { deep: number; joint: number } | null {
  const joint = Math.min(0.4, thick * 0.15),
    deep = Math.max(Math.min(1.2, thick / 3), joints + 0.2);
  return thick - deep - joint < 0.5 - 1e-9 ? null : { deep, joint };
}
/** The joints of the bricks behind the outer layer, over a region of the wall. */
export function behindJoints(wasm: Wasm, own: Own, w: BreakWall, d: Placed, region: CrossSection, s: Pick<TextureSettings, 'textureScale' | 'textureJoint'>): CrossSection | null {
  const { min, max } = region.bounds(),
    made = materialAt(w, d).kind,
    kind = ['brick', 'block', 'stone', 'ashlar'].includes(made) ? made : 'brick';
  // Another bond than the face: the seed for stones, half a brick along for bricks.
  const shift = kind === 'stone' ? 0 : (DRAWN[kind as 'brick'].length * s.textureScale) / 400;
  const polys = jointPolygons(kind, [min[0] - 20, max[0] + 20], [w.floor, max[1] + 1], s, wallSeed(w.wall) + 1);
  if (!polys.length) return null;
  const all = own(own(own(new wasm.CrossSection(polys, 'Positive')).translate([shift, 0])).intersect(region));
  return all.isEmpty() ? null : all;
}
/** Joints of the wall's own texture: the wall stays what it is, whatever shows behind its outer layer. */
export const brickTag = (own: Own, solid: Manifold, kind: string) => tagged(own, solid, kind, 1);

/** A heap of what fell out: `width` along the wall, `out` from it, its back upright at y = 0, standing on z = 0. */
export function rubbleHeap(wasm: Wasm, own: Own, { width, out, high, brick, seed }: { width: number; out: number; high: number; brick: { long: number; course: number }; seed: number }): Manifold {
  const { Manifold } = wasm,
    random = seeded(seed),
    a = width / 2;
  // How high the heap is at a place, 0 at its edge.
  const lumps = [0, 1, 2].map(() => ({ x: (random() - 0.5) * width * 0.6, r: 0.5 + 0.4 * random() }));
  const rise = (x: number, y: number) => {
    const f = 1 - Math.pow(Math.abs(x) / a, 2) - Math.pow(y / out, 2);
    return f <= 0 ? 0 : high * Math.pow(f, 1.15) * (0.72 + 0.28 * Math.max(...lumps.map((q) => 1 - Math.min(1, Math.abs(x - q.x) / (q.r * a)))));
  };
  /** A box turned and tipped, all of it reaching down to the ground. */
  const block = (x: number, y: number, z: number, size: Vec3, yaw: number, tip: number, roll: number) => {
    const pts: Vec3[] = [];
    for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) for (const l of [-0.5, 0.5]) {
      let [p, q, r] = [i * size[0], j * size[1], l * size[2]];
      [p, r] = [p * Math.cos(tip) - r * Math.sin(tip), p * Math.sin(tip) + r * Math.cos(tip)];
      [q, r] = [q * Math.cos(roll) - r * Math.sin(roll), q * Math.sin(roll) + r * Math.cos(roll)];
      [p, q] = [p * Math.cos(yaw) - q * Math.sin(yaw), p * Math.sin(yaw) + q * Math.cos(yaw)];
      const at: Vec3 = [x + p, y + q, Math.max(0.3, z + r)];
      pts.push(at, [at[0], at[1], 0]);
    }
    return own(Manifold.hull(pts));
  };
  const solids: Manifold[] = [];
  // Mortar and crumbs under it: a low mound, one body.
  const mound: Vec3[][] = [];
  for (const f of [1, 0.85, 0.7, 0.55, 0.4, 0.22]) {
    const ring: Vec3[] = [];
    for (let i = 0; i <= 18; i++) { const t = (Math.PI * i) / 18, x = Math.cos(t) * a * 0.94 * f, y = Math.sin(t) * out * 0.94 * f; ring.push([x, y, Math.max(0.6, rise(x, y) * 0.85)], [x, y, 0]); }
    mound.push(ring);
  }
  solids.push(...mound.map((r) => own(Manifold.hull(r))));
  const each = brick.long * brick.long * 0.5,
    n = Math.min(70, Math.max(8, Math.round((Math.PI * a * out) / 2 / each)));
  for (let i = 0; i < n; i++) {
    // Evenly over the half ellipse, a little loose.
    const t = Math.PI * ((i * 0.618034 + 0.15 * random()) % 1), f = Math.sqrt((i + 0.5) / n) * 0.92,
      x = Math.cos(t) * a * f, y = Math.sin(t) * out * f,
      whole = random() > 0.35, long = brick.long * (whole ? 1.15 : 0.6);
    // Whole bricks lie nearly flat, broken ones stick out at an angle.
    const tip = whole ? 0.45 : 0.95;
    solids.push(block(x, y, rise(x, y) * 0.9 + brick.course * 0.2, [long, brick.long * 0.55, brick.course], random() * Math.PI, (random() - 0.5) * tip, (random() - 0.5) * tip));
  }
  const all = own(Manifold.union(solids));
  return own(all.intersect(own(Manifold.cube([width * 3, out * 3, high * 4 + 40]).translate([-width * 1.5, 0, 0]))));
}

/** A heap in its place, cut clear of all that stands there: the largest piece left of it, or null. */
export function clearHeap(wasm: Wasm, own: Own, heap: Manifold, parts: readonly { id: string; solid: Manifold }[]): Manifold | null {
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => own(own(wasm.Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
  const { min, max } = heap.boundingBox(), zone = box(min[0] - 1, min[1] - 1, 0.002, max[0] + 1, max[1] + 1, max[2]);
  // A tower is hollow, its walls in halves: the ground inside them is taken as well.
  const hollow = new Map<string, CrossSection[]>();
  for (const q of parts) {
    const near = own(q.solid.intersect(zone));
    if (near.isEmpty() || near.volume() < 1e-3) continue;
    const seen = own(near.project()), of = /^(extra-\d+-walls)(-\d+)?$/.exec(q.id)?.[1];
    if (of) hollow.set(of, [...(hollow.get(of) ?? []), own(own(q.solid.trimByPlane([0, 0, -1], -max[2])).project())]);
    heap = own(heap.subtract(own(own(seen.offset(0.4, 'Miter')).extrude(max[2] + 2)).translate([0, 0, -1])));
  }
  for (const seen of hollow.values()) heap = own(heap.subtract(own(own(own(wasm.CrossSection.hull(seen)).offset(0.4, 'Miter')).extrude(max[2] + 2)).translate([0, 0, -1])));
  const bodies = heap.decompose().map(own);
  return bodies.length ? bodies.reduce((m, q) => (q.volume() > m.volume() ? q : m)) : null;
}
