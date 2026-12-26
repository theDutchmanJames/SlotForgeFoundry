// A box building on sloping ground, an extra (extras.ts): the ground falls from
// one side to the other, and the building stands level on a plinth whose foot
// follows it on all four sides. The plinth is four panels under the edge of the
// base, mitred at the corners and lying on their backs to print like the walls,
// with cross walls inside a large one, and a flight of steps down to the ground
// at every door. The building itself is made as always and set on top.
// The same slope is what the Track Planner's ground takes under the building
// (planner-ground.ts), so the two fit without anything being set twice.
import { num, pick, type Field } from './extra-fields.ts';
import { WALL_TEXTURES, tagged, wallJoints, type TextureSettings } from './building-texture.ts';
import { half, halves, rect } from './plain-shapes.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Wall = 'front' | 'back' | 'left' | 'right';
const SIDES: readonly Wall[] = ['front', 'back', 'left', 'right'];
export const SLOPE_FIELDS: readonly Field[] = [
  pick('low', 'Low side', 'front', ['front', 'The front'], ['back', 'The back'], ['left', 'The left'], ['right', 'The right']),
  num('fall', 'The ground falls', 24, 3, 120), num('over', 'Plinth at the high side', 10, 4, 60),
  pick('shape', 'Top of the plinth', 'steps', ['steps', 'Goes down in steps'], ['slope', 'Runs down with the ground'], ['level', 'Level, up to the base']),
  pick('steps', 'Steps in the plinth', '4', ...Array.from({ length: 7 }, (_, i): [string, string] => [String(i + 2), String(i + 2)])),
  pick('face', 'Plinth of', 'stone', ['same', 'The same as the walls'], ...WALL_TEXTURES.map(([id, label]): [string, string] => [id, label])),
  pick('doors', 'Steps at the doors', 'yes', ['yes', 'Down to the ground'], ['no', 'None']),
];
export interface SlopeSettings { low: Wall; fall: number; over: number; shape: string; steps: string; face: string; doors: string }
/** What a plinth needs to know of its building. */
export interface SlopeHouse {
  width: number; depth: number; baseHeight: number; extras?: readonly any[];
  openings: readonly { wall: string; type: string; at: number; width: number; state?: string; step?: boolean }[];
  [key: string]: any;
}
/** The building's base: how far it reaches out past the walls, how high it is hollow underneath and how thick its rim is; and how thick a wall is. */
export interface BaseRoom { ledge: number; hollow: number; rim: number; plate: number }

const mm = (v: number) => String(Math.round(v * 10) / 10);
export const slopeOf = (b: { extras?: readonly any[] }): SlopeSettings | null => (Array.isArray(b.extras) ? b.extras.find((e) => e?.type === 'slope') ?? null : null);
/** How high the plinth is where it is highest: so far up the building stands. */
export const slopeLift = (b: { extras?: readonly any[] }) => { const e = slopeOf(b); return e ? e.fall + e.over : 0; };
/** How far the plinth stands out past the base. */
const PROUD = () => Math.max(0.8, 1.2 * detailScale());
const across = (low: Wall) => low === 'front' || low === 'back';

/**
 * Along the low side the ground stays level this far in: the edge of the
 * slope is under the building, not under the plinth's own front, where a
 * printed ground (bent in small steps) would stand up a little.
 */
const LEVEL = (long: number) => Math.min(10, long * 0.15);
/** The height of the ground at a place on the building's own plan: 0 along the low side and beyond, the whole fall along the high one. */
export function slopeGround(b: { width: number; depth: number; extras?: readonly any[] }, ledge: number): ((x: number, y: number) => number) | null {
  const e = slopeOf(b);
  if (!e) return null;
  const long = (across(e.low) ? b.depth : b.width) + 2 * ledge, level = LEVEL(long);
  const from = { front: (_x: number, y: number) => y + ledge, back: (_x: number, y: number) => b.depth + ledge - y, left: (x: number) => x + ledge, right: (x: number) => b.width + ledge - x }[e.low];
  return (x, y) => e.fall * Math.min(1, Math.max(0, (from(x, y) - level) / (long - level)));
}
/** A side of the plinth: its left end as you look at it, which way it runs and which way is into the building. */
const sideOf = (b: { width: number; depth: number }, w: Wall, m: number): { a: Vec2; dir: Vec2; inward: Vec2; long: number } => {
  const W = b.width, D = b.depth;
  if (w === 'front') return { a: [-m, -m], dir: [1, 0], inward: [0, 1], long: W + 2 * m };
  if (w === 'back') return { a: [W + m, D + m], dir: [-1, 0], inward: [0, -1], long: W + 2 * m };
  if (w === 'left') return { a: [-m, D + m], dir: [0, -1], inward: [1, 0], long: D + 2 * m };
  return { a: [W + m, -m], dir: [0, 1], inward: [-1, 0], long: D + 2 * m };
};
const point = (s: { a: Vec2; dir: Vec2; inward: Vec2 }, u: number, n: number): Vec2 => [s.a[0] + s.dir[0] * u + s.inward[0] * n, s.a[1] + s.dir[1] * u + s.inward[1] * n];

/** The steps at a door: where they are along their side of the plinth, how many, how high and how far out. */
interface Flight { wall: Wall; name: string; u0: number; u1: number; n: number; rise: number; foot: number; landing: number; tread: number; out: number; box: [number, number, number, number] }
function flightsOf(e: SlopeSettings, b: SlopeHouse, base: BaseRoom): Flight[] {
  if (e.doors !== 'yes') return [];
  const k = detailScale(), m = base.ledge, ground = slopeGround(b, m)!, top = e.fall + e.over + b.baseHeight, landing = Math.max(4, 9 * k), tread = Math.max(2.5, 8 * k), begin = PROUD() + 0.2;
  const doors = b.openings.filter((o) => o.type === 'door' && o.state !== 'bricked');
  return doors.map((o) => {
    const wall = o.wall as Wall, s = sideOf(b, wall, m), h = o.width / 2 + 2 * k, u = o.at + m, same = doors.filter((q) => q.wall === wall);
    // From where the ground is highest along it, so that no step runs into the slope.
    const foot = Math.max(ground(...point(s, u - h, 0)), ground(...point(s, u + h, 0))), n = Math.max(1, Math.ceil((top - foot) / (6.2 * k) - 1e-6)), out = begin + landing + (n - 1) * tread;
    const [p, q] = [point(s, u - h, 0), point(s, u + h, -out)];
    return { wall, name: 'steps at the ' + wall + ' door' + (same.length > 1 ? ' ' + (same.indexOf(o) + 1) : ''), u0: u - h, u1: u + h, n, rise: (top - foot) / n, foot, landing, tread, out, box: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])] };
  });
}
/** What the plinth and its steps take of the ground, on the plan. */
export function slopeFeet(b: SlopeHouse, base: BaseRoom): [number, number, number, number][] {
  const e = slopeOf(b), r = base.ledge + PROUD();
  return e ? [[-r, -r, b.width + r, b.depth + r], ...flightsOf(e, b, base).map((f) => f.box)] : [];
}
/** The same ground on the plan of a layout: how high it is, straight up from one side to the other and level beyond. */
export interface SlopedGround {
  /** What stands on it, on the plan, with some room round it. */
  rings: Ring[];
  /** Up the slope: (x, y) · up less from, over long, is how far up a point is, from 0 to 1. */
  up: Vec2;
  from: number;
  long: number;
  fall: number;
}
export const slopedAt = (s: SlopedGround, x: number, y: number) => s.fall * Math.min(1, Math.max(0, (x * s.up[0] + y * s.up[1] - s.from) / s.long));
/** The ground a building on a slope asks for, `plan` taking a point of the building to the layout. */
export function slopeSite(b: SlopeHouse, base: BaseRoom, plan: (p: Vec2) => Vec2): SlopedGround | null {
  const e = slopeOf(b);
  if (!e) return null;
  const s = sideOf(b, e.low, base.ledge), a = plan(s.a), q = plan(point(s, 0, 1)), up: Vec2 = [q[0] - a[0], q[1] - a[1]], long = (across(e.low) ? b.depth : b.width) + 2 * base.ledge, level = LEVEL(long);
  return { rings: slopeFeet(b, base).map(([x0, y0, x1, y1]) => rect(x0 - 6, y0 - 6, x1 + 6, y1 + 6).map((p) => plan(p as Vec2))), up, from: a[0] * up[0] + a[1] * up[1] + level, long: long - level, fall: e.fall };
}
export const slopeIdle = (e: { [key: string]: unknown }) => (e.shape === 'steps' ? [] : ['steps']);

/** Refuses what cannot stand on a slope, with what to do instead. `beside`: the add-ons that stand on the ground, and what to do with each. */
export function checkSlope(b: SlopeHouse, e: SlopeSettings, name: string, base: BaseRoom, beside: readonly { name: string; instead: string }[]) {
  const flip = { front: 'back', back: 'front', left: 'right', right: 'left' }[e.low], k = detailScale();
  if (b.lane) throw Error(name + ': a garage with the track into it stands on level ground. Leave the slope out.');
  if (b.standType !== 'none') throw Error(name + ': the building stands on a stand. Let it stand on the table first.');
  if (b.extras?.some((q: any) => q.type === 'passage')) throw Error(name + ': a passage comes out level with the ground on both sides. Take the passage or the slope off.');
  if (b.access !== 'none') throw Error(name + ': the way up outside stands on level ground. Take it off; the doors get steps of their own here.');
  if (b.door !== 'none' && e.low !== 'back') throw Error(name + ': the garage doors are at the front, and cars need the ground level with them. Let the back be the low side, or take the garage doors off.');
  if (b.steel?.outside?.length) throw Error(name + ': the steel columns outside stand on level ground. Have the steelwork inside only.');
  if (beside.length) throw Error(beside[0].name + (/s$/.test(beside[0].name) ? ' stand' : ' stands') + ' on the ground, and here that slopes: ' + beside[0].instead);
  if ((b.damage ?? []).some((d: any) => (d?.rubble ?? 0) > 0)) throw Error(name + ': rubble lies on level ground. Set Rubble to 0 for the broken pieces.');
  if ((b.props ?? []).some((p: any) => p?.storey < 0)) throw Error(name + ': props on the table beside the building would stand on the slope. Put them inside, or take them off.');
  if (b.openings.some((o) => o.step)) throw Error(name + ' brings its own steps to the doors: untick Step at the door.');
  const long = (across(e.low) ? b.depth : b.width) + 2 * base.ledge, steepest = (long - LEVEL(long)) * 0.7;
  if (e.fall > steepest) throw Error(name + ' is too steep for a building this ' + (across(e.low) ? 'deep' : 'wide') + ': let the ground fall at most ' + mm(Math.floor(steepest * 10) / 10) + ' mm.');
  const flights = flightsOf(e, b, base), most = 170, far = flights.find((f) => f.out > most);
  if (far) {
    const steps = Math.floor((most - PROUD() - 0.2 - far.landing) / far.tread) + 1, fall = Math.floor(e.fall - (far.n - steps) * 6.2 * k);
    throw Error('The ' + far.name + ' reach out ' + mm(far.out) + ' mm, too far to print: ' + (fall >= 3 * k ? 'let the ground fall at most ' + mm(fall) + ' mm, ' : 'let the ' + flip + ' be the low side, ') + 'or choose None for Steps at the doors.');
  }
  flights.forEach((f, i) => flights.slice(i + 1).forEach((g) => {
    if (f.wall === g.wall && f.u0 < g.u1 + 0.4 && g.u0 < f.u1 + 0.4) throw Error('The ' + f.name + ' run into the ' + g.name + ': move one of the doors ' + mm(Math.ceil((Math.min(f.u1, g.u1) - Math.max(f.u0, g.u0) + 0.5) * 10) / 10) + ' mm along, or choose None for Steps at the doors.');
  }));
}

/** How high the plinth's own stone comes at both ends of a stretch of a side, from its left end: level stretches, or one that slopes. */
function plinthTop(e: SlopeSettings, at: (u: number) => number, long: number, past: number): Vec2[] {
  const H = e.fall + e.over, lo = -past, hi = long + past;
  if (e.shape === 'level') return [[lo, H], [hi, H]];
  const [g0, g1] = [at(0), at(long)], n = Number(e.steps);
  if (e.shape === 'slope') return [[lo, g0 + e.over], [0, g0 + e.over], [long, g1 + e.over], [hi, g1 + e.over]];
  // In steps: each as high as the ground under its higher end asks for; the low side as high as the lowest of them.
  if (Math.abs(g1 - g0) < 1e-6) { const z = Math.max(g0, e.fall / n) + e.over; return [[lo, z], [hi, z]]; }
  return Array.from({ length: n }, (_, i): Vec2[] => { const z = Math.max(at((i * long) / n), at(((i + 1) * long) / n)) + e.over; return [[i ? (i * long) / n : lo, z], [i < n - 1 ? ((i + 1) * long) / n : hi, z]]; }).flat();
}

/**
 * The parts of the plinth, where they stand: z 0 on the lowest ground, the
 * base on top at the height of slopeLift. `walls`: what each wall of the
 * building is made of at its foot.
 */
export function slopeParts(e: SlopeSettings, b: SlopeHouse, base: BaseRoom, look: { walls: Record<Wall, string>; texture: TextureSettings } | null): PlainPart[] {
  const { ledge: m, plate: t, hollow, rim } = base, k = detailScale(), H = e.fall + e.over, p = PROUD(), ground = slopeGround(b, m)!, Z: Vec3 = [0, 0, 1], parts: PlainPart[] = [];
  const out = (w: Wall): Vec3 => { const { inward } = sideOf(b, w, m); return [-inward[0], -inward[1], 0]; };
  const low = sideOf(b, e.low, m), S = (across(e.low) ? b.depth : b.width) + 2 * m, level = LEVEL(S), rise = e.fall / (S - level);
  /** Cut off along the ground: its slope, and just over the edge at the foot of that. */
  const onGround = (T: Tools, solid: Manifold) => {
    const r = Math.min(7, level - 1);
    for (const [tilt, from] of [[rise, level], [rise / 2, level - r]]) {
      const [x, y] = point(low, 0, from), l = Math.hypot(tilt, 1);
      solid = T.own(solid.trimByPlane([(-tilt * low.inward[0]) / l, (-tilt * low.inward[1]) / l, 1 / l], (-tilt * (low.inward[0] * x + low.inward[1] * y)) / l));
    }
    return solid;
  };
  for (const w of SIDES) {
    const s = sideOf(b, w, m), cuts = halves(0, s.long), at = (u: number) => ground(...point(s, u, 0));
    cuts.forEach(([u0, u1], i) => parts.push({
      id: w + half(cuts, i).id, name: 'plinth, ' + w + half(cuts, i).name, role: 'wall', pose: out(w), apart: [out(w)[0] * 26 + s.dir[0] * i * 8, out(w)[1] * 26 + s.dir[1] * i * 8, -10],
      make: (T) => {
        const dir: Vec3 = [...s.dir, 0], inward: Vec3 = [...s.inward, 0], a: Vec3 = [...s.a, 0], sweep = (r: Ring, n0: number, n1: number) => T.sweep(r, dir, Z, a, inward, n0, n1);
        let slab = tagged(T.own, sweep(rect(-p, 0, s.long + p, H), 0, t), look ? look.walls[w] : 'plain', 0, 'wall');
        const line = plinthTop(e, at, s.long, p), band: Ring = [[-p, 0], [s.long + p, 0], ...[...line].reverse()], stone = look ? (e.face === 'same' ? look.walls[w] : e.face) : 'plain';
        let front = tagged(T.own, sweep(band, -p, 0.01), stone, 0, 'patch');
        if (look) {
          const frame = (n: number) => ({ a: point(s, -n, -n), dir: s.dir, inward: s.inward });
          // The wall over the plinth, in line with the building's own; the plinth in its own stone, its joints running on round the corners.
          const under = T.own(T.poly(band).offset(0.6, 'Miter', 2)), over = T.own(T.poly(rect(0, 0, s.long, H)).subtract(under));
          const upper = over.isEmpty() ? null : wallJoints(T.wasm, T.own, w, { length: s.long, bottom: 0, top: H, frame: frame(0) as never, thick: t, only: over }, [], look.texture, look.walls[w]);
          if (upper) slab = T.minus(slab, upper);
          const own = T.own(T.own(T.poly(band).translate([p, 0])).offset(-0.6, 'Miter', 2)), joints = wallJoints(T.wasm, T.own, 'plinth ' + w, { length: s.long + 2 * p, bottom: 0, top: H, frame: frame(p) as never, thick: t + p, only: own, patch: true }, [], look.texture, stone);
          if (joints) front = T.minus(front, joints);
        }
        let solid = T.union(slab, front);
        const along = (n0: Vec2, q: Vec2, off = 0) => { const l = Math.hypot(n0[0], n0[1]); solid = T.own(solid.trimByPlane([n0[0] / l, n0[1] / l, 0], (n0[0] * q[0] + n0[1] * q[1]) / l + off)); };
        // Mitred where two sides meet, square where a long one is cut.
        if (i) along(s.dir, point(s, u0, 0), 0.04); else along([s.dir[0] - s.inward[0], s.dir[1] - s.inward[1]], s.a);
        if (i < cuts.length - 1) along([-s.dir[0], -s.dir[1]], point(s, u1, 0), 0.04); else along([-s.dir[0] - s.inward[0], -s.dir[1] - s.inward[1]], point(s, s.long, 0));
        return biggest(T, onGround(T, solid));
      },
    }));
  }
  // Cross walls under a large base, up to its underside: from the front to the back, or across a deep building.
  const W = b.width + 2 * m, D = b.depth + 2 * m, wide = W >= D, n = Math.ceil((wide ? W : D) / 150) - 1, inner = t + 0.2;
  for (let j = 1; j <= n; j++) {
    const at = -m + (j * (wide ? W : D)) / (n + 1), from = -m + inner, to = (wide ? b.depth : b.width) + m - inner, cuts = halves(from, to), lip = Math.max(0, rim - t) + 0.4;
    cuts.forEach(([c0, c1], i) => parts.push({
      id: 'bearer-' + j + half(cuts, i).id, name: 'cross wall ' + j + half(cuts, i).name, role: 'divider', pose: wide ? [1, 0, 0] : [0, 1, 0], apart: wide ? [0, i * 8, -10] : [i * 8, 0, -10],
      make: (T) => {
        const h = Math.max(1.6, 2.4 * k) / 2, [v0, v1] = [c0 + (i ? 0.04 : 0), c1 - (i < cuts.length - 1 ? 0.04 : 0)], box = (a0: number, z0: number, a1: number, z1: number) => (wide ? T.box(at - h, a0, z0, at + h, a1, z1) : T.box(a0, at - h, z0, a1, at + h, z1));
        // Up into the hollow of the base, clear of its rim.
        const tall = hollow > 1 ? box(Math.max(v0, from + lip), H - 0.01, Math.min(v1, to - lip), H + hollow - 0.1) : null;
        return onGround(T, T.union(box(v0, 0, v1, H), ...(tall ? [tall] : [])));
      },
    }));
  }
  flightsOf(e, b, base).forEach((f, i) => {
    const s = sideOf(b, f.wall, m), slopes = at2(ground, s, f), up: Vec3 = slopes < 0 ? [-s.dir[0], -s.dir[1], 0] : [...s.dir, 0];
    parts.push({
      id: 'steps-' + (i + 1), name: f.name, role: 'buildingBase', pose: up, apart: [out(f.wall)[0] * 45, out(f.wall)[1] * 45, -10],
      make: (T) => {
        const top = H + b.baseHeight, begin = p + 0.2, close = b.baseHeight >= 2.5 ? 0.2 : begin, line: Vec2[] = [[f.out, 0]];
        for (let j = f.n - 1; j >= 1; j--) line.push([begin + f.landing + j * f.tread, top - j * f.rise], [begin + f.landing + (j - 1) * f.tread, top - j * f.rise]);
        line.push([begin + f.landing, top], [close, top], [close, H + 0.2], [begin, H + 0.2], [begin, 0]);
        // Out from the plinth and up; the same all along it, so it prints on its side, the one that reaches lowest.
        const solid = T.sweep(line.filter((q, j) => !j || q[0] !== line[j - 1][0] || q[1] !== line[j - 1][1]), [-s.inward[0], -s.inward[1], 0], Z, [...s.a, 0], [...s.dir, 0], f.u0, f.u1);
        return slopes ? onGround(T, solid) : T.own(solid.trimByPlane([0, 0, 1], f.foot));
      },
    });
  });
  return parts;
}
/** Which way the ground runs along a flight: up from its left end, down, or level (0). */
const at2 = (ground: (x: number, y: number) => number, s: Parameters<typeof point>[0], f: Flight) => { const d = ground(...point(s, f.u1, 0)) - ground(...point(s, f.u0, 0)); return Math.abs(d) < 1e-6 ? 0 : d; };
/** Without the specks a joint can cut loose at an edge. */
function biggest(T: Tools, solid: Manifold): Manifold {
  const all = solid.decompose().map(T.own);
  return all.length < 2 ? solid : all.reduce((a, q) => (q.volume() > a.volume() ? q : a));
}
