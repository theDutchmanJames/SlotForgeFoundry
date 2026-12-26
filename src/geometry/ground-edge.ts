// The outer edge of a ground, where it meets neither the track nor a building:
// straight down, sloping to the table or with a lower step in front; its top
// edges rounded or bevelled; and a wall of stones, blocks or sleepers on the
// sides that stand upright.
import type { Mat4 } from 'manifold-3d';
import { courseJoints, faceCells, faceCuts, jointPolygons, painted, tagged } from './building-texture.ts';
import { rect } from './textures/pattern.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

export const OUTER_EDGES = Object.freeze([
  ['straight', 'Straight down'],
  ['slope', 'Slopes down'],
  ['step', 'A lower step in front'],
] as const);
export const RIMS = Object.freeze([
  ['square', 'Square'],
  ['round', 'Rounded'],
  ['bevel', 'Bevelled'],
] as const);
/** What its upright sides are built of. */
export const EDGE_FACES = Object.freeze([
  ['plain', 'Smooth'],
  ['stone', 'Dry stone wall'],
  ['ashlar', 'Large stone blocks'],
  ['block', 'Concrete blocks'],
  ['brick', 'Brick wall'],
  ['sleepers', 'Railway sleepers'],
  ['boards', 'Upright boards'],
  ['rubble', 'Rubble stone'],
  ['boardmarked', 'Board-marked concrete'],
] as const);
export const FACE_COLOURS: Readonly<Record<string, number>> = Object.freeze({ stone: 0x9a958a, ashlar: 0xbdb29a, block: 0xb0ada5, brick: 0xa4533c, sleepers: 0x5d4a38, boards: 0x7f5d3d, rubble: 0x99907f, boardmarked: 0xaeaba3 });

export interface EdgeSettings {
  outer: (typeof OUTER_EDGES)[number][0];
  outerWide: number;
  outerFoot: number;
  rim: (typeof RIMS)[number][0];
  rimSize: number;
  face: (typeof EDGE_FACES)[number][0];
  faceScale: number;
  faceDepth: number;
  /** That wall beside the track as well, for ground that stands higher than the road. */
  faceTrack: boolean;
}
export const EDGE_DEFAULTS: Readonly<EdgeSettings> = Object.freeze({ outer: 'straight', outerWide: 30, outerFoot: 3.2, rim: 'square', rimSize: 0.8, face: 'plain', faceScale: 100, faceDepth: 0.6, faceTrack: false });
export const EDGE_LIMITS = Object.freeze({
  outerWide: [6, 300, 'How far in it reaches', 'mm'],
  outerFoot: [1.6, 100, 'Height at the outside', 'mm'],
  rimSize: [0.3, 3, 'Size of the rounding or bevel', 'mm'],
  faceScale: [50, 200, 'Size of the stones or boards', '%'],
  faceDepth: [0.3, 1.2, 'Depth of the joints', 'mm'],
} as const satisfies Partial<Record<keyof EdgeSettings, readonly [number, number, string, string]>>);
export const EDGE_LISTS = Object.freeze({ outer: OUTER_EDGES, rim: RIMS, face: EDGE_FACES }) as Readonly<Record<string, readonly (readonly [string, string])[]>>;

/** A stretch of the outer edge, the ground on its left; `loop`: all the way round. */
export interface Run {
  points: Vec2[];
  loop: boolean;
}
const LONG = 4; // the edge is looked at in pieces this long, mm
/** The parts of these outlines where `outer` says so. */
export function outerRuns(rings: readonly Ring[], outer: (p: Vec2) => boolean): Run[] {
  return rings.flatMap((ring): Run[] => {
    const pts = ring.flatMap((p, i) => {
      const q = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / LONG));
      return Array.from({ length: n }, (_, k): Vec2 => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
    });
    const n = pts.length, on = pts.map((p, i) => { const q = pts[(i + 1) % n]; return outer([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); });
    if (on.every(Boolean)) return [{ points: thin(pts, true), loop: true }];
    const out: Run[] = [], first = on.indexOf(false);
    let run: Vec2[] = [];
    for (let k = 1; k <= n; k++) {
      const i = (first + k) % n;
      if (on[i]) { if (!run.length) run.push(pts[i]); run.push(pts[(i + 1) % n]); }
      else { if (run.length) out.push({ points: thin(run, false), loop: false }); run = []; }
    }
    return out;
  });
}
// Without the points in between on a straight line.
function thin(pts: Vec2[], loop: boolean): Vec2[] {
  const n = pts.length;
  return pts.filter((p, i) => {
    if (!loop && (i === 0 || i === n - 1)) return true;
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6 * Math.hypot(p[0] - a[0], p[1] - a[1]) * Math.hypot(b[0] - p[0], b[1] - p[1]);
  });
}
export const runLines = (runs: readonly Run[]) => runs.flatMap(({ points: p, loop }) => (loop ? p : p.slice(1)).map((q, i): [number, number, number, number] => { const a = loop ? p[(i + p.length - 1) % p.length] : p[i]; return [a[0], a[1], q[0], q[1]]; }));
/** Everything nearer than this to those stretches, all of it or only what a box needs. */
export function besideRuns(wasm: Wasm, own: Own, runs: readonly Run[], by: number, box?: { min: ArrayLike<number>; max: ArrayLike<number> }): CrossSection | null {
  const round = Array.from({ length: 48 }, (_, i): Vec2 => [by * Math.cos((i * Math.PI) / 24), by * Math.sin((i * Math.PI) / 24)]);
  const near = (xs: number[], ys: number[]) => !box || (Math.max(...xs) + by >= box.min[0] && Math.min(...xs) - by <= box.max[0] && Math.max(...ys) + by >= box.min[1] && Math.min(...ys) - by <= box.max[1]);
  const parts = runLines(runs).filter(([ax, ay, bx, by1]) => near([ax, bx], [ay, by1])).map(([ax, ay, bx, by1]) => {
    const l = Math.hypot(bx - ax, by1 - ay) || 1, x = (-(by1 - ay) / l) * by, y = ((bx - ax) / l) * by;
    return [[ax - x, ay - y], [bx - x, by1 - y], [bx + x, by1 + y], [ax + x, ay + y]] as Ring;
  });
  const joints = runs.flatMap(({ points, loop }) => (loop ? points : points.slice(1, -1)).filter(([x, y]) => near([x], [y])).map(([x, y]) => round.map(([u, v]): Vec2 => [x + u, y + v])));
  // All in one drawing: joining them one by one takes far longer.
  return parts.length ? own(new wasm.CrossSection([...parts, ...joints], 'NonZero')) : null;
}

/**
 * What to cut from the top edges of an outline at this height, the solid on
 * the left of its rings. One body follows every ring all the way round, so
 * its corners meet in a mitre.
 */
export function rimCut(wasm: Wasm, own: Own, shape: CrossSection, top: number, rim: EdgeSettings['rim'], size: number): Manifold | null {
  if (rim === 'square') return null;
  // Terraces no higher than a thin layer of filament: they print as the curve itself, at any corner.
  const n = Math.max(4, Math.ceil(size / 0.15)), out: Manifold[] = [], all = own(shape.offset(0.5, 'Miter', 2));
  for (let i = 0; i < n; i++) {
    const z = ((i + 0.5) / n) * size, in1 = rim === 'bevel' ? z : size - Math.sqrt(size * size - z * z);
    const band = own(all.subtract(own(shape.offset(-in1, 'Miter', 2))));
    if (!band.isEmpty()) out.push(own(own(band.extrude(size / n + (i === n - 1 ? 1 : 0.001))).translate([0, 0, top - size + (i * size) / n])));
  }
  return out.length ? own(wasm.Manifold.union(out)) : null;
}

// ---- A wall on its upright sides ----
const SHARP = 0.42; // a corner turning more than this ends a face, radians
/** A stretch of a run without a sharp corner. */
interface Stretch {
  points: Vec2[];
  far: number[];
}
function stretches({ points, loop }: Run): Stretch[] {
  const n = points.length, way = (a: Vec2, b: Vec2) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const sharp = (i: number) => { const d = way(points[i], points[(i + 1) % n]) - way(points[(i + n - 1) % n], points[i]); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > SHARP; };
  const whole = loop ? points.findIndex((_, i) => sharp(i)) : 0, from = Math.max(0, whole);
  const line = loop ? [...points.slice(from), ...points.slice(0, from), points[from]] : points, out: Vec2[][] = [[line[0]]];
  for (let i = 1; i < line.length; i++) {
    out.at(-1)!.push(line[i]);
    if (i < line.length - 1 && sharp((i + from) % n)) out.push([line[i]]);
  }
  return out.map((p) => ({ points: p, far: p.slice(1).reduce<number[]>((s, q, i) => [...s, s[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])], [0]) }));
}
const SLEEPER = { high: 6.5, long: [62, 80] }; // 20 cm high, 2 to 2.5 m long
/**
 * The joints of a wall on these stretches of edge from z0 to z1, as solids to
 * cut away: `most` deep at most, only where the edge runs through the box.
 */
export function faceJoints(wasm: Wasm, own: Own, runs: readonly Run[], z0: number, z1: number, g: EdgeSettings, most: number, box: readonly [number, number, number, number]): Manifold[] {
  const deep = Math.min(g.faceDepth, most);
  if (g.face === 'plain' || deep < 0.2 || z1 - z0 < 3) return [];
  const settings = { textureScale: g.faceScale, textureJoint: 0.7, textureDepth: deep, textureRelief: 0, wear: 0 }, k = g.faceScale / 100;
  return runs.flatMap(stretches).flatMap(({ points, far }, nth) => {
    const L = far.at(-1)!;
    if (L < 6) return [];
    // The part of it in the box: joints are the same whichever piece they are cut from.
    let u0 = Infinity, u1 = -Infinity;
    points.slice(1).forEach((q, i) => {
      const p = points[i], out = (k: 0 | 1) => Math.max(p[k], q[k]) < box[k] - 2 || Math.min(p[k], q[k]) > box[k + 2] + 2;
      if (out(0) || out(1)) return;
      // On a long straight side only as far as the box reaches.
      const l = far[i + 1] - far[i] || 1, ends = [0, 1];
      for (const k of [0, 1] as const) {
        const d = q[k] - p[k];
        if (Math.abs(d) < 1e-6) continue;
        const [a, b] = [(box[k] - 4 - p[k]) / d, (box[k + 2] + 4 - p[k]) / d];
        ends[0] = Math.max(ends[0], Math.min(a, b));
        ends[1] = Math.min(ends[1], Math.max(a, b));
      }
      if (ends[1] <= ends[0]) return;
      u0 = Math.min(u0, far[i] + ends[0] * l);
      u1 = Math.max(u1, far[i] + ends[1] * l);
    });
    if (u1 <= u0) return [];
    const x: [number, number] = [0, L], y: [number, number] = [z0, z1], seed = 17 + nth, w = settings.textureJoint, end = deep + 0.8;
    const cuts: Manifold[] = [];
    const from = (a: number) => Math.max(a, u0), to = (a: number) => Math.min(L - a, u1);
    const clip = (a: number) => own(new wasm.CrossSection([rect(from(a), z0 + 0.4, to(a), z1 + 1)], 'Positive'));
    const cut = (rings: Ring[], a: number, d: number, back = false) => {
      const some = rings.filter((r) => r.some((p) => p[0] >= u0) && r.some((p) => p[0] <= u1));
      if (!some.length || to(a) - from(a) < 0.5) return;
      const cs = own(own(new wasm.CrossSection(some, 'Positive')).intersect(clip(a)));
      if (!cs.isEmpty()) cuts.push(back ? painted(own, own(cs.extrude(1 + d)), 'trim') : tagged(own, own(cs.extrude(1 + d)), g.face, 1));
    };
    if (g.face === 'sleepers') {
      const c = SLEEPER.high * k, rows: Ring[] = [], ends: Ring[] = [];
      for (let row = 0; z0 + row * c < z1; row++) {
        const foot = z0 + row * c, [lo, hi] = SLEEPER.long.map((v) => v * k);
        if (row) rows.push(rect(-1, foot - w / 2, L + 1, foot + w / 2));
        for (let u = (row % 2 ? 0.5 : 1) * lo; u < L; u += lo + ((row * 7) % 3) * (hi - lo) * 0.5) ends.push(rect(u - w / 2, foot, u + w / 2, Math.min(z1 + 1, foot + c)));
      }
      cut(rows, 0, deep);
      cut(ends, end, deep);
    } else {
      cut(jointPolygons(g.face, x, y, settings, seed), end, deep);
      if (['brick', 'block', 'ashlar'].includes(g.face)) cut(courseJoints(g.face, x, y, settings), 0, deep);
      // Some of the stones set back, as in a wall laid by hand.
      if (g.face === 'stone') for (const half of [0.5, 1]) cut(faceCells('stone', x, y, g.faceScale, seed, z0, end).filter((c) => (c.back > 0.5 ? 1 : 0.5) === half).map((c) => c.ring), end, deep * 0.6 * half, true);
      if (to(end) - from(end) > 1) cuts.push(...faceCuts(wasm, own, g.face, settings, { place: 'wall', x, y, seed, standing: true, most: deep, clip: { inner: clip(end), corner: clip(0) }, at: (s) => s }));
    }
    // Drawn flat, u along it, v up, into it from 1 on; then laid along the edge.
    return cuts.map((c) => own(own(own(c.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, -1, 0, 1] as Mat4)).refineToLength(points.length > 2 ? 3 : 1e6)).warp(along(points, far))));
  });
}
// Puts (u, d, z) at u along the line and d to its left, turning evenly from one side to the next.
function along(points: readonly Vec2[], far: readonly number[]) {
  const n = points.length, side = points.slice(1).map((q, i): Vec2 => { const p = points[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
  const at = points.map((_, i): Vec2 => { const a = side[Math.max(0, i - 1)], b = side[Math.min(n - 2, i)], m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(m[0], m[1]) || 1; return [m[0] / l, m[1] / l]; });
  return (v: [number, number, number]) => {
    let lo = 0, hi = n - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (far[m] <= v[0]) lo = m; else hi = m - 1; }
    const l = far[lo + 1] - far[lo] || 1, t = (v[0] - far[lo]) / l, f = Math.min(1, Math.max(0, t)), [p, q] = [points[lo], points[lo + 1]], [a, b] = [at[lo], at[lo + 1]], d = v[1];
    v[0] = p[0] + (q[0] - p[0]) * t + (a[0] + (b[0] - a[0]) * f) * d;
    v[1] = p[1] + (q[1] - p[1]) * t + (a[1] + (b[1] - a[1]) * f) * d;
  };
}
// ---- The outline of a drawn area ----
/** Its outline: through its corners in one flowing line, or with its corners rounded. */
export function areaOutline(points: readonly Vec2[], { curved, corner }: { curved: boolean; corner: number }): Vec2[] {
  const n = points.length;
  if (n < 3 || (!curved && !corner)) return points.map(([x, y]): Vec2 => [x, y]);
  if (curved)
    // Through every corner, its way there set by its neighbours and by how far they are (centripetal), so that it makes no loops.
    return points.flatMap((p1, i) => {
      const p0 = points[(i + n - 1) % n], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n], gap = (a: Vec2, b: Vec2) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
      const a = gap(p0, p1), b = gap(p1, p2), c = gap(p2, p3), steps = Math.max(2, Math.min(48, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3)));
      const m1 = [0, 1].map((k) => b * ((p1[k] - p0[k]) / a - (p2[k] - p0[k]) / (a + b) + (p2[k] - p1[k]) / b)), m2 = [0, 1].map((k) => b * ((p2[k] - p1[k]) / b - (p3[k] - p1[k]) / (b + c) + (p3[k] - p2[k]) / c));
      return Array.from({ length: steps }, (_, s): Vec2 => { const t = s / steps, u = 1 - t, at = (k: 0 | 1) => (1 + 2 * t) * u * u * p1[k] + t * u * u * m1[k] + t * t * (3 - 2 * t) * p2[k] - t * t * u * m2[k]; return [at(0), at(1)]; });
    });
  return points.flatMap((p, i): Vec2[] => {
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    if (la < 0.01 || lb < 0.01) return [[p[0], p[1]]];
    const u = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], v = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb], half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2;
    if (half < 0.02 || half > Math.PI / 2 - 0.01) return [[p[0], p[1]]];
    // As round as asked, or as its sides leave room for.
    const back = Math.min(corner / Math.tan(half), la / 2, lb / 2), r = back * Math.tan(half), m = Math.hypot(u[0] + v[0], u[1] + v[1]), far = r / Math.sin(half), c = [p[0] + ((u[0] + v[0]) / m) * far, p[1] + ((u[1] + v[1]) / m) * far];
    const s = Math.atan2(p[1] + u[1] * back - c[1], p[0] + u[0] * back - c[0]), e = Math.atan2(p[1] + v[1] * back - c[1], p[0] + v[0] * back - c[0]), turn = Math.atan2(Math.sin(e - s), Math.cos(e - s)), steps = Math.max(2, Math.ceil(Math.abs(turn) / 0.07));
    return Array.from({ length: steps + 1 }, (_, k): Vec2 => [c[0] + r * Math.cos(s + (turn * k) / steps), c[1] + r * Math.sin(s + (turn * k) / steps)]);
  });
}

/** The skin of a solid along these stretches in a colour of its own, for the view. */
export function paintFace(own: Own, solid: Manifold, beside: CrossSection, z0: number, z1: number): Manifold {
  const over = own(own(beside.extrude(z1 - z0)).translate([0, 0, z0])), skin = own(solid.intersect(over));
  return skin.isEmpty() ? solid : own(own(solid.subtract(over)).add(painted(own, skin, 'trim')));
}
