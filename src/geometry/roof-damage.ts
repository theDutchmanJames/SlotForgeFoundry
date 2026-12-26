// Damage to a roof: patches where the tiles are gone and the boards and
// battens show, a part of it open down to the rafters, and a corner that has
// come down. Every panel of a roof prints lying on its underside, so all is
// drawn in the panel's own frame, seen from above, and cut or added as columns
// from the underside up: nothing of it hangs over air, and the panel stays one
// piece. The tiles stay round whatever stands on the roof, along its gutters
// and over its walls, where the frame under it holds on.
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import { ACCENT_MARK, roofUnits, tagged } from './building-texture.ts';
import type { TextureSettings } from './building-texture.ts';
import { band, boundsOf, chance, rect, seeded } from './textures/pattern.ts';
import { detailScale } from './thickness.ts';

export const ROOF_CORNERS = Object.freeze([
  ['none', 'None'],
  ['front-left', 'Front left'],
  ['front-right', 'Front right'],
  ['back-left', 'Back left'],
  ['back-right', 'Back right'],
] as const);
const SIDES: Readonly<Record<string, string>> = { front: 'front', back: 'back', left: 'left', right: 'right' };
/** How much of the tiles can be gone, how much of the roof bare, %; and the number that varies it. */
export const ROOF_DAMAGE_LIMITS = Object.freeze({ missing: [0, 90], bare: [0, 100], pattern: [1, 99] } as const);
export interface RoofDamage {
  /** Tiles gone, % of the roof. */
  missing: number;
  /** Open down to the rafters, % of the roof, counted from one side of it. */
  bare: number;
  bareFrom: string;
  /** The corner that came down, and how far along the edges, mm. */
  corner: string;
  cornerSize: number;
  pattern: number;
}
export const ROOF_DAMAGE_DEFAULTS: Readonly<RoofDamage> = Object.freeze({ missing: 0, bare: 0, bareFrom: 'back', corner: 'none', cornerSize: 40, pattern: 1 });

/** Something on the roof, on the plan of the top storey: the damage stays clear of it. */
export interface OnRoof {
  name: string;
  box: readonly number[];
}
/** What the check needs to know of the building. */
export interface DamagedRoof {
  roof: string;
  arch: number;
  container: string;
  sign: string;
  gutters: boolean;
  roofRailing: boolean;
  leaveOut: readonly string[];
  gableFront: string;
  wayUp: boolean;
  shopFront: boolean;
  width: number;
  depth: number;
  /** The width of a tooth of a sawtooth roof, along the way it rises. */
  tooth: number | null;
  things: readonly OnRoof[];
}
const mm = (v: number) => String(Math.round(v * 10) / 10);
/** The damage as it is kept: null when the roof has none. Refuses what the roof cannot have. */
// any: the damage from saved building data, checked here.
export function checkRoofDamage(input: any, b: DamagedRoof): RoofDamage | null {
  if (input == null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) throw Error('The damage to the roof is not readable.');
  for (const k of Object.keys(input)) if (!Object.hasOwn(ROOF_DAMAGE_DEFAULTS, k)) throw Error('The damage to the roof has an unknown setting: ' + k + '.');
  const d: RoofDamage = { ...ROOF_DAMAGE_DEFAULTS, ...input };
  const within = (v: unknown, [lo, hi]: readonly [number, number]) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!within(d.missing, ROOF_DAMAGE_LIMITS.missing)) throw Error('The missing tiles are 0 to 90 % of the roof.');
  if (!within(d.bare, ROOF_DAMAGE_LIMITS.bare)) throw Error('The bare rafters are 0 to 100 % of the roof.');
  if (!Object.hasOwn(SIDES, d.bareFrom)) throw Error('Choose the side of the roof the bare rafters start from.');
  if (!ROOF_CORNERS.some(([id]) => id === d.corner)) throw Error('Choose the corner of the roof that came down from the list, or none.');
  if (!within(d.pattern, ROOF_DAMAGE_LIMITS.pattern) || !Number.isInteger(d.pattern)) throw Error('The pattern of the damage to the roof is a whole number from 1 to 99.');
  if (!within(d.cornerSize, [1, 2000])) throw Error('The size of the collapsed corner is a number of mm.');
  if (!d.missing && !d.bare && d.corner === 'none') return null;
  if (b.leaveOut.includes('roof')) throw Error('The roof is left off: there is none to damage. Put it back, or clear the damage to the roof.');
  if (b.container !== 'none') throw Error('The roof of a container is one sheet of steel: it has no tiles or rafters to lose.');
  if (b.roof === 'vault') throw Error('A barrel vault prints standing on its end, so it has no missing tiles or bare rafters: choose another roof, or clear the damage to the roof.');
  if (b.arch) throw Error('An arched roof has no missing tiles or bare rafters: make it flat, or clear the damage to the roof.');
  if (b.sign === 'billboard') throw Error('A billboard stands on the roof: take it off, or clear the damage to the roof.');
  if (d.corner !== 'none') {
    const [end, side] = d.corner.split('-');
    const clash = b.gutters ? 'gutters along its eaves' : b.roofRailing && b.roof === 'flat' ? 'a railing round it' : b.wayUp ? 'a way up to it' : end === 'front' && b.shopFront ? 'a shop front over its front edge' : end === 'front' && b.gableFront !== 'none' ? 'a stepped gable at the front' : null;
    if (clash) throw Error('The roof has ' + clash + ': take that off, or leave its corners whole.');
    const most = Math.min(b.width, b.depth) * 0.5;
    if (d.cornerSize > most + 0.011) throw Error('The collapsed corner is at most ' + mm(Math.floor(most * 10) / 10) + ' mm on this roof.');
    if (b.tooth != null && d.cornerSize > b.tooth * 0.8 + 0.011) throw Error('The collapsed corner of a sawtooth roof stays in one tooth: at most ' + mm(Math.floor(b.tooth * 8) / 10) + ' mm.');
    const cx = side === 'left' ? 0 : b.width, cy = end === 'front' ? 0 : b.depth;
    for (const { name, box: [x0, y0, x1, y1] } of b.things) {
      const far = Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1));
      if (far < d.cornerSize * 1.3 + 2) throw Error('The collapsed corner reaches ' + name + ': make it smaller, choose another corner, or move ' + name + '.');
    }
  }
  return d;
}

/** A panel of a roof, or a flat roof: its frame and what is round it. */
export interface DamagePlace {
  /** The panel's own axes: across it, up it, out of its top; and a point on its underside at the eaves. */
  U: Vec3;
  S: Vec3;
  N: Vec3;
  O: Vec3;
  /** How steep it is, as a tangent; its thickness; how deep the pockets for the frame's tabs go into its underside. */
  steep: number;
  thick: number;
  pocket: number;
  /** The top storey, and its overhangs. */
  W: number;
  D: number;
  over: { front: number; back: number; left: number; right: number };
  /** How far in from the outside of the walls the roof may be open, clear of what holds it; and from its other edges. */
  inner: number;
  edge: number;
  /** Tiles that stay along every side of the roof on the plan, mm: under a railing. */
  rim: number;
  /** Tiles that stay along the eaves, over a gutter. */
  eaves: number;
  things: readonly OnRoof[];
  /** Where the panel is cut to fit the plate, on the plan. */
  seams: readonly [readonly number[], readonly number[]];
  /** Which panel this is, to vary its patches. */
  index: number;
}

// A field of smooth hills between 0 and 1: near places have near values.
function noise(seed: number, x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = (v: number) => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j);
  const at = (a: number, b: number) => chance(seed, i + a + 400, j + b + 400);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}
const cornerOf = (d: RoofDamage, p: Pick<DamagePlace, 'W' | 'D' | 'over'>): { c: Vec2; way: Vec2 } => {
  const front = d.corner.startsWith('front'), left = d.corner.endsWith('left');
  return { c: [left ? -p.over.left : p.W + p.over.right, front ? -p.over.front : p.D + p.over.back], way: [left ? 1 : -1, front ? 1 : -1] };
};
/** The ragged outline of the corner that came down, on the plan, `by` as large; past the edges of the roof. */
function cornerRing(d: RoofDamage, p: Pick<DamagePlace, 'W' | 'D' | 'over'>, by: number, jag: number): Ring {
  const { c, way } = cornerOf(d, p), n = 26, ds = detailScale();
  const ring: Ring = [[c[0] - way[0] * 200, c[1] - way[1] * 200], [c[0] + way[0] * 0.01, c[1] - way[1] * 200]];
  const edge = Array.from({ length: n + 1 }, (_, i): Vec2 => {
    const a = (Math.PI / 2) * (i / n);
    // The line runs on squarer than a circle, in and out as boards broke off.
    const square = 1 / Math.max(Math.cos(a), Math.sin(a)), r = (d.cornerSize + (Math.abs(way[0]) ? (d.corner.endsWith('left') ? p.over.left : p.over.right) : 0)) * (0.55 + 0.45 * square) * by * (0.86 + 0.24 * noise(d.pattern * 31 + 5, i / 4, by * 3)) + (i % 2 ? 1 : -1) * jag * ds * (0.4 + 0.6 * chance(d.pattern + 17, i, Math.round(by * 10)));
    return [c[0] + way[0] * Math.max(0.5, r) * Math.cos(a), c[1] + way[1] * Math.max(0.5, r) * Math.sin(a)];
  });
  ring.push([edge[0][0], c[1] - way[1] * 200], ...edge, [c[0] - way[0] * 200, edge[n][1]]);
  return ring;
}
/** Whether a point of the plan lies where the corner came down, or within `room` of it: no tab of the frame goes there. */
export function inCorner(d: RoofDamage | null, p: Pick<DamagePlace, 'W' | 'D' | 'over'>, [x, y]: Readonly<Vec2>, room: number) {
  if (!d || d.corner === 'none') return false;
  const { c, way } = cornerOf(d, p), r = d.cornerSize * 1.6 + room;
  return (x - c[0]) * way[0] < r + Math.max(p.over.left, p.over.right) && (y - c[1]) * way[1] < r + Math.max(p.over.front, p.over.back);
}

type Matrix = Parameters<Manifold['transform']>[0];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function frames({ U, S, N, O }: DamagePlace) {
  const out = [...U, 0, ...S, 0, ...N, 0, ...O, 1] as unknown as Matrix;
  const back = [U[0], S[0], N[0], 0, U[1], S[1], N[1], 0, U[2], S[2], N[2], 0, -dot(U, O), -dot(S, O), -dot(N, O), 1] as unknown as Matrix;
  // A point of the plan, on the underside of the panel, in its frame.
  const flat = ([x, y]: Vec2): Vec2 => {
    const z = O[2] - ((x - O[0]) * N[0] + (y - O[1]) * N[1]) / N[2], v: Vec3 = [x - O[0], y - O[1], z - O[2]];
    return [dot(v, U), dot(v, S)];
  };
  const plan = ([u, s]: Vec2): Vec2 => [O[0] + U[0] * u + S[0] * s, O[1] + U[1] * u + S[1] * s];
  return { out, back, flat, plan };
}
const turned = (wasm: Wasm, own: Own, rings: Ring[]) => own(new wasm.CrossSection(rings, 'NonZero'));
const biggest = (own: Own, solid: Manifold) => solid.decompose().map(own).reduce((a, b) => (b.volume() > a.volume() ? b : a));

/** The frame under a roof whose corner came down: cut off short of the hole. */
export function cutFrame(wasm: Wasm, own: Own, frame: Manifold, d: RoofDamage | null, p: DamagePlace): Manifold {
  if (!d || d.corner === 'none') return frame;
  const { out, flat } = frames(p);
  const hole = own(turned(wasm, own, [cornerRing(d, p, 1, 0.9).map(flat)]).offset(1.5, 'Miter', 2));
  const cut = own(own(own(hole.extrude(120)).translate([0, 0, -80])).transform(out));
  const left = own(frame.subtract(cut));
  return left.isEmpty() ? frame : biggest(own, left);
}

/** One panel of a damaged roof, or a flat roof: tiles gone, its rafters bare, its corner down.
 * `fresh`: a roof going up, its timbers straight and whole. */
export function damagedRoof(wasm: Wasm, own: Own, panel: Manifold, d: RoofDamage, p: DamagePlace, settings: TextureSettings, kind: string, fresh = false): Manifold {
  const { CrossSection, Manifold } = wasm;
  const ds = detailScale(), rt = p.thick, seed = d.pattern * 97 + p.index * 13;
  const { out, back, flat, plan } = frames(p);
  const local = own(panel.transform(back));
  // The tiles lie on boards: what is gone is as deep as that leaves whole over the pockets in the underside.
  const deep = Math.max(rt * 0.2, Math.min(1.3 * ds, rt * 0.42, rt - p.pocket - 0.4)), boards = rt - deep;
  const base = own(local.slice(boards - 0.03));
  if (base.isEmpty()) return panel;
  const { min, max } = base.bounds(), x: Vec2 = [min[0] - 1, max[0] + 1], y: Vec2 = [min[1] - 1, max[1] + 1];
  const union = (list: CrossSection[]) => (list.length ? own(CrossSection.union(list)) : own(CrossSection.square([0, 0])));
  const boxes = (list: readonly OnRoof[], by: number) => list.map(({ box: [x0, y0, x1, y1] }) => own(turned(wasm, own, [([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Ring).map(flat)]).offset(by, 'Miter', 2)));
  // Kept clear: what stands up from the roof, one with it or on it, its eaves over a gutter, its sides under a railing.
  const raised = own(local.slice(rt + 0.3));
  const kept: CrossSection[] = [...boxes(p.things, 1.6 * ds)];
  if (!raised.isEmpty()) kept.push(own(raised.offset(1.1 * ds, 'Miter', 2)));
  if (p.eaves) kept.push(turned(wasm, own, [rect(x[0] - 9, min[1] - 9, x[1] + 9, min[1] + p.eaves)]));
  const clear = union(kept);
  const planRect = (by: { front: number; back: number; left: number; right: number }) => turned(wasm, own, [([[by.left, by.front], [p.W - by.right, by.front], [p.W - by.right, p.D - by.back], [by.left, p.D - by.back]] as Ring).map(flat)]);
  // Past its edges too: they stand upright on the building, so they lean in the panel's own frame.
  let open = own(own(base.offset(rt * p.steep + 1, 'Miter', 2)).subtract(clear));
  if (p.rim) open = own(open.intersect(planRect({ front: p.rim - p.over.front, back: p.rim - p.over.back, left: p.rim - p.over.left, right: p.rim - p.over.right })));

  // The tiles, or pieces of sheet or felt about as large, from the texture's own frame into the panel's.
  const lift = rt * p.steep;
  let units = roofUnits(settings, kind, [-x[1], -x[0]], [y[0] - lift, y[1] - lift]).map((r) => r.map(([a, s]): Vec2 => [-a, s + lift]).reverse());
  const tiled = units.length > 0;
  if (!tiled) {
    // Sheets keep straight edges; felt and thatch tear.
    const straight = ['metal', 'seam', 'rustysheets'].includes(kind), w = (straight ? 9 : 6.5) * ds, h = (straight ? 15 : 6.5) * ds;
    const node = (i: number, j: number): Vec2 => [x[0] + (i + (straight ? 0 : (chance(seed, i, j) - 0.5) * 0.9)) * w, y[0] + (j + (straight ? 0 : (chance(seed + 3, i, j) - 0.5) * 0.9)) * h];
    units = [];
    for (let i = 0; x[0] + i * w < x[1]; i++) for (let j = 0; y[0] + j * h < y[1]; j++) units.push([node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)]);
  }
  const cells = units.map((ring, i) => {
    const [x0, y0, x1, y1] = boundsOf(ring), at: Vec2 = [(x0 + x1) / 2, (y0 + y1) / 2];
    return { ring, at, on: plan(at), score: noise(seed, at[0] / (21 * ds), at[1] / (17 * ds)) + 0.16 * chance(seed + 9, i) + 0.1 * noise(seed + 5, at[0] / (6 * ds), at[1] / (6 * ds)) };
  });
  const gone = new Set<(typeof cells)[number]>(), bare = new Set<(typeof cells)[number]>();
  // The worst of them first: more of them gone only ever adds to what is gone.
  const order = [...cells].sort((a, b) => b.score - a.score);
  order.slice(0, Math.round((order.length * d.missing) / 100)).forEach((c) => gone.add(c));
  if (d.bare) {
    const from = ([px, py]: Vec2) => ({ front: py / p.D, back: 1 - py / p.D, left: px / p.W, right: 1 - px / p.W })[d.bareFrom]!;
    for (const c of cells) if (d.bare >= 100 || from(c.on) < d.bare / 100 + 0.09 * (noise(seed + 21, c.at[0] / (9 * ds), c.at[1] / (9 * ds)) - 0.5)) gone.add(c), bare.add(c);
  }
  let hole: CrossSection | null = null, stubs: CrossSection | null = null, ends: CrossSection | null = null;
  if (d.corner !== 'none') {
    hole = own(turned(wasm, own, [cornerRing(d, p, 1, 0.9).map(flat)]).intersect(own(base.offset(rt * p.steep + 1, 'Miter', 2))));
    if (hole.isEmpty()) hole = null;
    else {
      // The ends of rafters stick out into it, those of battens less far; the tiles round it slid off.
      stubs = own(hole.subtract(turned(wasm, own, [cornerRing(d, p, 0.66, 2.2).map(flat)])));
      ends = own(hole.subtract(turned(wasm, own, [cornerRing(d, p, 0.86, 1.6).map(flat)])));
      const { c, way } = cornerOf(d, p);
      const within = ([px, py]: Vec2) => Math.hypot(Math.max(0, (px - c[0]) * way[0]), Math.max(0, (py - c[1]) * way[1]));
      for (const q of cells) if (within(q.on) < d.cornerSize * 1.24 + 6 * ds + 9 * ds * noise(seed + 33, q.at[0] / (7 * ds), q.at[1] / (7 * ds))) gone.add(q);
    }
  }
  if (!gone.size && !hole) return panel;
  const area = (set: Iterable<{ ring: Ring }>) => {
    const rings = [...set].map((c) => c.ring);
    return rings.length ? own(turned(wasm, own, rings).offset(0.01, 'Miter', 2)) : own(CrossSection.square([0, 0]));
  };
  // No strip of tile or slot between two too narrow for the nozzle.
  const tidy = (c: CrossSection, by: number) => (c.isEmpty() ? c : own(own(c.offset(-by, 'Miter', 3)).offset(by, 'Miter', 3)));
  const all = fresh && d.bare >= 100, off = all ? open : tidy(own(area(gone).intersect(open)), 0.4);

  // The timbers: rafters up the slope, battens across them at the rows of the tiles, boards up the slope between.
  const rafterEvery = 13 * ds, rafter = 2.3 * ds, board = 5.2 * ds;
  const rows = tiled ? [...units.map((r) => boundsOf(r))].map((q) => q[3] - q[1]).sort((a, b) => a - b)[Math.floor(units.length / 2)] : 0;
  const battenEvery = rows > 0 ? rows * Math.max(1, Math.ceil((4.2 * ds) / rows)) : 7 * ds, batten = Math.max(0.9, 1.15 * ds);
  const strips = (rings: Ring[]) => turned(wasm, own, rings);
  const long: Ring[] = [], wide: Ring[] = [], seams: Ring[] = [], lost: Ring[] = [];
  for (let k = Math.ceil(x[0] / rafterEvery); k * rafterEvery < x[1]; k++) long.push(rect(k * rafterEvery - rafter / 2, y[0] - 5, k * rafterEvery + rafter / 2, y[1] + 5));
  for (let k = Math.floor((y[0] - lift) / battenEvery); k * battenEvery + lift < y[1]; k++) {
    const s = k * battenEvery + lift + batten;
    const askew = fresh ? 0 : 0.5 * ds;
    wide.push(band([x[0] - 5, s + (chance(seed, k, 1) - 0.5) * askew], [x[1] + 5, s + (chance(seed, k, 2) - 0.5) * askew], batten));
    if (fresh) continue;
    // Here and there a length of one is broken out.
    for (let q = Math.floor(x[0] / rafterEvery); q * rafterEvery < x[1]; q++) if (chance(seed + 40, k, q) < 0.13) lost.push(rect((q + 0.5) * rafterEvery - rafterEvery * (0.2 + 0.2 * chance(seed + 41, k, q)), s - 2 * ds, (q + 0.5) * rafterEvery + rafterEvery * (0.2 + 0.2 * chance(seed + 42, k, q)), s + 2 * ds));
  }
  const rafters = strips(long), battens = lost.length ? own(strips(wide).subtract(strips(lost))) : strips(wide);
  // Where the roof may be open right through: inside the walls and their frame, clear of its edges, of what stands on it and of the seams between its pieces.
  const inner = { front: p.inner, back: p.inner, left: p.inner, right: p.inner };
  let through = own(own(planRect(inner).intersect(own(base.offset(-p.edge, 'Miter', 2)))).subtract(own(clear.offset(1.5 * ds, 'Miter', 2))));
  const seamRoom = 8 + rt * p.steep;
  for (const [axis, list] of p.seams.entries())
    for (const v of list) {
      const far = 3000, ring: Ring = axis ? [[-far, v - seamRoom], [far, v - seamRoom], [far, v + seamRoom], [-far, v + seamRoom]] : [[v - seamRoom, -far], [v + seamRoom, -far], [v + seamRoom, far], [v - seamRoom, far]];
      through = own(through.subtract(turned(wasm, own, [ring.map(flat)])));
    }
  const airy = tidy(own((all ? off : own(area(bare).intersect(off))).intersect(through)), 0.8);
  // Among the boards a length of one gone, to see in.
  const slots: Ring[] = [];
  for (let k = Math.floor(x[0] / board), n = 0; !fresh && k * board < x[1]; k++)
    for (let s = y[0] + 20 * ds * chance(seed + 50, k); s < y[1]; s += 24 * ds, n++) if (chance(seed + 51, k, n) < 0.3) slots.push(rect(k * board + 0.25, s, (k + 1) * board - 0.25, s + (8 + 13 * chance(seed + 52, k, n)) * ds));
  const peep = slots.length ? own(own(strips(slots).intersect(own(off.offset(-1.6 * ds, 'Miter', 2)))).intersect(through)) : own(CrossSection.square([0, 0]));
  const slit = tidy(own(own(union([airy, peep]).subtract(rafters)).subtract(battens)), 0.4);
  // And no strip of board between two of them that is too narrow to print.
  const gaps = slit.isEmpty() ? slit : own(own(slit.offset(0.42, 'Miter', 3)).offset(-0.42, 'Miter', 3));

  const accent = (solid: Manifold, name: string) => tagged(own, solid, name, ACCENT_MARK);
  const column = (section: CrossSection, from: number, to: number) => own(own(section.extrude(to - from)).translate([0, 0, from]));
  let made = local;
  if (!off.isEmpty()) {
    made = own(made.subtract(accent(column(off, boards, rt + 30), 'roofboards')));
    // The gaps between the boards, not under a batten.
    for (let k = Math.floor(x[0] / board); k * board < x[1]; k++) seams.push(rect(k * board - 0.21, y[0], k * board + 0.21, y[1]));
    const lines = own(own(strips(seams).intersect(own(off.offset(-0.3, 'Miter', 2)))).subtract(own(battens.offset(0.1, 'Miter', 2))));
    if (!lines.isEmpty()) made = own(made.subtract(accent(column(lines, boards - Math.min(0.3, boards * 0.2), boards + 0.05), 'olddark')));
  }
  if (!gaps.isEmpty()) made = own(made.subtract(accent(column(gaps, -1, rt + 30), 'roofboards')));
  if (hole) made = own(made.subtract(accent(column(own(hole.subtract(clear)), -1, rt + 30), 'roofboards')));
  // What stays in the open parts: rafters a little under the boards, battens over them.
  const low = boards * 0.86, high = boards + deep * 0.6;
  const add: Manifold[] = [];
  const put = (section: CrossSection, from: number, to: number, name: string) => {
    const c = tidy(section, 0.35);
    if (!c.isEmpty()) add.push(accent(column(c, from, to), name));
  };
  if (!airy.isEmpty()) {
    // The boards between them are gone, over the rafters too.
    const over = own(own(airy.intersect(rafters)).subtract(battens));
    if (!over.isEmpty()) made = own(made.subtract(accent(column(own(over.offset(0.02, 'Miter', 2)), low, rt + 30), 'rafters')));
  }
  if (!off.isEmpty()) {
    const upon = own(own(battens.intersect(off)).intersect(own(base.offset(-0.05, 'Miter', 2))));
    put(hole ? own(upon.subtract(hole)) : upon, boards - 0.1, high, 'rafters');
    const through2 = own(battens.intersect(airy));
    if (!through2.isEmpty()) put(hole ? own(through2.subtract(hole)) : through2, 0, high, 'rafters');
  }
  if (hole && stubs && ends) {
    // A hair back into the roof, so each is one with it.
    const root = own(own(hole.offset(0.6, 'Miter', 2)).subtract(hole));
    put(own(own(rafters.intersect(own(stubs.add(root)))).intersect(base)), 0, low, 'rafters');
    put(own(own(battens.intersect(own(ends.add(root)))).intersect(base)), 0, boards, 'rafters');
  }
  // A tile that slid down and stuck, askew.
  if (tiled && !fresh) {
    const random = seeded(seed + 70), solid = own(own(own(off.offset(-0.5, 'Miter', 2)).intersect(base)).subtract(hole ? union([airy, peep, hole]) : union([airy, peep])));
    const slid: Ring[] = [];
    for (const c of order) {
      if (!gone.has(c) || random() > 0.05) continue;
      const a = (random() < 0.5 ? -1 : 1) * (0.14 + random() * 0.34), [, y0, , y1] = boundsOf(c.ring), down = (y1 - y0) * (0.2 + 0.4 * random());
      slid.push(c.ring.map(([u, s]): Vec2 => [c.at[0] + 0.92 * ((u - c.at[0]) * Math.cos(a) - (s - c.at[1]) * Math.sin(a)), c.at[1] - down + 0.92 * ((u - c.at[0]) * Math.sin(a) + (s - c.at[1]) * Math.cos(a))]));
    }
    const tiles = slid.length ? tidy(own(turned(wasm, own, slid).intersect(solid)), 0.5) : null;
    if (tiles && !tiles.isEmpty()) add.push(column(tiles, boards - 0.1, rt - deep * 0.12));
  }
  // Within the panel: it is mitred where it meets the next one, and every panel is convex.
  if (add.length) made = own(made.add(own(own(Manifold.union(add)).intersect(own(local.hull())))));
  return own(biggest(own, made).transform(out));
}
