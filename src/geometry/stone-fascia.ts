// The stone face of a long bridge: flat plates, glued to the side of the road
// and of the pillars. Each is an L: a leg down over its pillar, and the strip
// along the road over the arch to the next leg. The back is flat, so a plate
// prints as it lies, with its stones up.
//
// Drawn as it stands, u along the road on the plan and z up: the rows of stone
// and the arches are level and the legs upright, however much the road climbs.
import { rect } from './plain-shapes.ts';
import { frameNodes, framePlates, frameWidths, straightened, type FrameStyle } from './bridge-frame.ts';
import { plateOf, type Layer } from './plate-layers.ts';
import type { Tools } from './plain-kind.ts';
import type { CrossSection, Manifold, Ring, Vec2 } from '../types.ts';

/** Chances that are the same every time; a seed may be any whole number. */
function chances(seed: number) {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const { min, max, abs, ceil, floor, hypot, round, sqrt, cos, PI } = Math;

export interface FasciaSettings {
  /** Thickness of the plate, to the face of the stones, mm. */
  face: number;
  arch: string;
  /** Stone left between the top of an arch and the road, mm. */
  crown: number;
  /** How far the wall stands above the road, mm. */
  parapet: number;
  stone: string;
  /** Size of the stones, %. */
  stones: number;
  /** Depth of the joints, mm. */
  joint: number;
  /** Braces of a wooden or a steel face. */
  brace: string;
}
export const FASCIA_DEFAULTS: Readonly<FasciaSettings> = Object.freeze({ face: 2, arch: 'round', crown: 12, parapet: 8, stone: 'ashlar', stones: 100, joint: 0.6, brace: 'cross' });
export const FASCIA_LIMITS = Object.freeze({
  face: [1.2, 6, 'The thickness of the stone face', ' mm'], crown: [5, 80, 'The stone above an arch', ' mm'], parapet: [0, 30, 'The wall above the road', ' mm'],
  stones: [50, 200, 'The size of the stones', ' %'], joint: [0.3, 1.5, 'The depth of the joints', ' mm'],
} as const);
export const ARCH_KINDS = Object.freeze([['round', 'Round'], ['flat', 'Low and wide'], ['pointed', 'Pointed']] as const);
export const BRACE_KINDS = Object.freeze([['cross', 'Crosses'], ['single', 'Single diagonals'], ['none', 'None']] as const);
export const STONE_KINDS = Object.freeze([['ashlar', 'Dressed blocks'], ['rubble', 'Rough stones'], ['brick', 'Bricks']] as const);

export interface FasciaRun {
  length: number;
  /** Underside of the road at a place along it, and how high the road is there, upright. */
  under: (u: number) => number;
  high: number;
  slope: number;
  /** The pillars: their middles, and whether each stands at an end. */
  legs: { at: number; first: boolean; last: boolean }[];
  /** Width of a leg. */
  wide: number;
  /** Where the road has joints: no plate ends there. */
  joints: readonly number[];
}
export interface FasciaPart { key: string; name: string; solid: Manifold }

/** How far the raised strip on a leg stays from its edges: there the next plate still lies on the pillar. */
const EDGE = 4;
/** Height of a block in the strip up a leg, mm. */
const BLOCK = 8.4;
const STEP = 0.2, PROUD = Object.freeze({ strip: 1, ring: 1, band: 1.4 });

/** The height of an arch over its springing, for half its width `a`. */
function archShape(kind: string, a: number, most = Infinity): { rise: number; at: (x: number) => number } {
  if (kind === 'pointed' && most >= a * sqrt(2)) return { rise: a * sqrt(2), at: (x) => sqrt(max(0, 2.25 * a * a - (abs(x) + a / 2) ** 2)) };
  const rise = min(most, kind === 'flat' ? a * 0.45 : a), r = (a * a + rise * rise) / (2 * rise);
  return { rise, at: (x) => sqrt(max(0, r * r - x * x)) - (r - rise) };
}
export interface Arch { from: number; to: number; spring: number; rise: number; line: Vec2[] }
/** The widest arch that fits between two legs under the climbing road, or none where the road is too low. */
export function archBetween(from: number, to: number, roof: (u: number) => number, slope: number, kind: string): Arch | null {
  const LOW = 3;
  for (let less = 0; to - from - less >= 24; less += 2) {
    const a0 = from + (slope > 0 ? less : 0), a1 = to - (slope < 0 ? less : 0), a = (a1 - a0) / 2, mid = (a0 + a1) / 2, xs = Array.from({ length: 65 }, (_, i) => -a * cos((PI * i) / 64));
    const springOf = (shape: { at: (x: number) => number }) => min(...xs.map((x) => roof(mid + x) - shape.at(x)));
    let shape = archShape(kind, a), spring = springOf(shape);
    if (spring < LOW) {
      // Too low for its full height: a flatter arch, on short legs.
      let lo = 0.5, hi = shape.rise;
      for (let i = 0; i < 24; i++) { const h = (lo + hi) / 2; if (springOf(archShape('round', a, h)) >= LOW) lo = h; else hi = h; }
      shape = archShape('round', a, lo);
      spring = springOf(shape);
      if (spring < LOW - 0.01 || shape.rise < max(5, a * 0.16)) continue;
    }
    return { from: a0, to: a1, spring, rise: shape.rise, line: xs.map((x): Vec2 => [mid + x, spring + shape.at(x)]) };
  }
  return null;
}
const turned = (ring: Ring): Ring => (ring.reduce((sum, [x, y], i) => { const [p, q] = ring[(i + 1) % ring.length]; return sum + x * q - p * y; }, 0) < 0 ? [...ring].reverse() : ring);
/** What of a convex outline lies nearer to one point than to another. */
const nearer = (ring: Vec2[], [ax, ay]: Vec2, [bx, by]: Vec2) => upTo(ring, bx - ax, by - ay, (bx * bx + by * by - ax * ax - ay * ay) / 2);
/** A convex outline, a little smaller all round; nothing when it is too small for that. */
function smaller(ring: Ring, by: number): Ring {
  const at = turned(ring) as Vec2[];
  let out = at;
  at.forEach(([x, y], i) => { const [p, q] = at[(i + 1) % at.length], long = hypot(p - x, q - y); if (long > 1e-9) { const nx = (q - y) / long, ny = (x - p) / long; out = upTo(out, nx, ny, nx * x + ny * y - by); } });
  return out;
}
/** What of a convex outline lies on this side of a line. */
function upTo(ring: Vec2[], nx: number, ny: number, c: number): Vec2[] {
  const d = ([x, y]: Vec2) => x * nx + y * ny - c, out: Vec2[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], dp = d(p), dq = d(q);
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return out;
}
const courseHigh = (brick: boolean, chance: number) => (brick ? 3 : 5.6 + 2.6 * chance);
/** Where the rows of stone meet, from the table up: a level cut follows one. */
function coursesOf(kind: string, k: number, most: number): number[] {
  const out: number[] = [];
  for (let z = 0, row = 0; z < most; row++) out.push((z += courseHigh(kind === 'brick', chances(row * 92821 + 17)()) * k));
  return out;
}
const shrunk = (list: Ring[], by: number) => list.map((r) => smaller(r, by)).filter((r) => r.length > 2);
/** The stones over a region, each out to the middle of its joints. */
function stonesOver(kind: string, [u0, u1]: readonly [number, number], [z0, z1]: readonly [number, number], k: number): Ring[] {
  const out: Ring[] = [];
  if (kind === 'rubble') {
    const a = 10 * k, b = 7 * k, i0 = floor(u0 / a) - 1, j0 = floor(z0 / b) - 1, i1 = ceil(u1 / a) + 1, j1 = ceil(z1 / b) + 1;
    const spot = (i: number, j: number): Vec2 => { const c = chances((i + 500) * 7919 + (j + 500) * 104729); return [(i + (j & 1 ? 0.5 : 0) + 0.5 + 0.62 * (c() - 0.5)) * a, (j + 0.5 + 0.62 * (c() - 0.5)) * b]; };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const p = spot(i, j);
      let cell: Vec2[] = rect(p[0] - 2 * a, p[1] - 2 * b, p[0] + 2 * a, p[1] + 2 * b) as Vec2[];
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (di || dj) cell = nearer(cell, p, spot(i + di, j + dj));
      if (cell.length > 2) out.push(cell);
    }
    return out;
  }
  const brick = kind === 'brick';
  for (let z = 0, row = 0; z < z1; row++) {
    const c = chances(row * 92821 + 17), high = courseHigh(brick, c()) * k;
    if (z + high > z0)
      for (let u = floor(u0 / 200) * 200 - 40 + (brick ? (row & 1) * 4 * k : 20 * c() * k); u < u1; ) {
        const long = (brick ? 8 : 9 + 9 * c()) * k;
        if (u + long > u0) out.push(rect(u, z, u + long, z + high));
        u += long;
      }
    z += high;
  }
  return out;
}

/** The plates of one side, as they lie: u, z, and the stones up. The other side is their mirror image. */
export function stoneFascia(T: Tools, run: FasciaRun, t: FasciaSettings, plate: { width: number; depth: number; margin?: number }, style: 'stone' | FrameStyle = 'stone'): { plates: FasciaPart[]; joiners: FasciaPart[] } {
  const { own, wasm } = T, { length: L, under, slope, legs, wide } = run, sec = hypot(1, slope), k = t.stones / 100, gap = min(0.6, 0.5 + 0.1 * k);
  const flat = (rings: Ring[]): CrossSection => (rings.length ? own(new wasm.CrossSection(rings.map(turned), 'NonZero')) : none()), none = (): CrossSection => { const s = own(new wasm.CrossSection([rect(0, 0, 1, 1)], 'NonZero')); return own(s.subtract(s)); };
  const and = (a: CrossSection, b: CrossSection) => own(a.intersect(b)), less = (a: CrossSection, b: CrossSection) => own(a.subtract(b)), both = (list: CrossSection[]) => (list.length ? own(wasm.CrossSection.union(list)) : none()), grow = (a: CrossSection, by: number) => own(a.offset(by, 'Miter'));
  const top = (u: number) => under(u) + run.high + (t.parapet || -0.3), roof = (u: number) => under(u) - t.crown * sec;
  /** A band along the road, from one height over its underside to another. */
  const along = (a: number, b: number, u0 = 0, u1 = L): Ring => [[u0, under(u0) + a], [u1, under(u1) + a], [u1, under(u1) + b], [u0, under(u0) + b]];
  const crest = top(0) - under(0);

  // ---- legs, arches and the outline ----
  const leg = legs.map(({ at, first, last }) => ({ a: first ? 0 : at - wide / 2, b: last ? L : at + wide / 2, first, last }));
  const frame = style === 'stone' ? null : frameWidths(t, style);
  const arches: (Arch | null)[] = leg.slice(1).map((q, i) => { const v = archBetween(leg[i].b, q.a, roof, slope, t.arch); return v && style === 'wood' ? straightened(v, frame!.panel) : v; }), holes: Ring[] = arches.flatMap((q) => (q ? [[...q.line, [q.to, -5], [q.from, -5]] as Ring] : []));
  // Without a pillar at an end, the road hangs out over its last one.
  if (!leg.length) holes.push([[-1, -5], [L + 1, -5], [L + 1, roof(L + 1)], [-1, roof(-1)]]);
  else { if (leg[0].a > 0) holes.push([[-1, -5], [leg[0].a, -5], [leg[0].a, roof(leg[0].a)], [-1, roof(-1)]]); const z = leg.at(-1)!; if (z.b < L) holes.push([[z.b, -5], [L + 1, -5], [L + 1, roof(L + 1)], [z.b, roof(z.b)]]); }
  const table = flat([rect(-1, 0, L + 1, max(top(0), top(L)) + 1)]), face = and(less(flat([along(-2000, crest)]), flat(holes)), table);

  // ---- what stands out ----
  const strips = leg.map((q) => ({ a: q.first ? 0 : q.a + EDGE, b: q.last ? L : q.b - EDGE }));
  const bandAt = (z: number, a: number, b: number): Ring => rect(a, z - 3.2, b, z), coping = t.parapet >= 4 ? 2.8 : 2.2, string: readonly [number, number] = [-1.2, 1.8];
  const imposts = leg.flatMap((q, i) => [arches[i - 1], arches[i]].flatMap((v) => (v && v.spring > 14 ? [bandAt(v.spring, q.a, q.b)] : []))), plinths = leg.flatMap((q) => (under((q.a + q.b) / 2) > 40 ? [rect(q.a, 0, q.b, 5)] : []));
  const longBand = (a: number, b: number, long: number): Ring[] => { const n = max(1, round(L / long)); return Array.from({ length: n }, (_, i) => along(a, b, (L * i) / n, (L * (i + 1)) / n)); };
  const cope = longBand(crest - coping, crest, 15 * k), course = longBand(string[0], string[1], 24 * k);
  const bands = both([flat([along(crest - coping, crest)]), flat([along(...string)]), flat(imposts), flat(plinths)]), columns = strips.length ? both(strips.map(({ a, b }) => flat([rect(a, -5, b, 2000)]))) : none();
  // A ring of wedge stones round every arch, with a keystone.
  const wedges: Ring[] = [], rings: Ring[] = [];
  for (const q of arches) if (q) {
    const deep = min(t.crown * 0.75 + 0.5, max(4.5, (q.to - q.from) * 0.055) * (0.6 + 0.4 * k)), at = [0], P = q.line;
    for (let i = 1; i < P.length; i++) at.push(at[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = at.at(-1)!, n = 2 * max(3, round(total / (6.5 * k) / 2)) + 1;
    const spot = (s: number): { p: Vec2; out: Vec2 } => {
      let i = 1;
      while (i < P.length - 1 && at[i] < s) i++;
      const f = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), [a, b] = [P[i - 1], P[i]], p: Vec2 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      // Square to the arch, from its neighbours, so that wedges lean evenly.
      const x = P[max(0, i - 2)], y = P[min(P.length - 1, i + 1)], w = hypot(y[0] - x[0], y[1] - x[1]);
      return { p, out: [-(y[1] - x[1]) / w, (y[0] - x[0]) / w] };
    };
    for (let i = 0; i < n; i++) {
      const s0 = (total * i) / n, s1 = (total * (i + 1)) / n, key = i === (n - 1) / 2, out = key ? min(deep * 1.3, t.crown - 0.4) : deep, pts = [0, 1, 2, 3, 4].map((j) => s0 + ((s1 - s0) * j) / 4), pinch = (j: number) => (j === 0 ? gap / 2 : j === 4 ? -gap / 2 : 0);
      const inner = pts.map((s, j) => spot(s + pinch(j))), outer = inner.map(({ p, out: [x, z] }): Vec2 => [p[0] + x * out, p[1] + z * out]);
      wedges.push([...inner.map(({ p }) => p), ...outer.reverse()]);
    }
    const ends = P.map((_, i) => spot(at[i]));
    rings.push([...ends.map(({ p }) => p), ...ends.map(({ p, out: [x, z] }): Vec2 => [p[0] + x * (deep + gap), p[1] + z * (deep + gap)]).reverse()]);
  }
  const ringed = rings.length ? flat(rings) : none();

  // ---- cut into plates ----
  const A = plate.width - 2 * (plate.margin ?? 0), B = plate.depth - 2 * (plate.margin ?? 0), room = 0.1;
  const size = (s: CrossSection) => { const b = s.bounds(); return [b.max[0] - b.min[0], b.max[1] - b.min[1]]; }, fits = (s: CrossSection) => { const [w, h] = size(s); return (w <= A && h <= B) || (w <= B && h <= A); };
  const areas: { key: string; name: string; area: CrossSection }[] = [], joiners: FasciaPart[] = [], HIGH = 3000;
  /** From one plate to the next: beside the raised strip of a leg, and under the arch at the edge of the leg itself. */
  const seam = (i: number): Vec2[] => { const v = arches[i - 1], z = v && v.to >= leg[i].a - 0.01 ? v.spring : -5; return [[leg[i].a, -5], [leg[i].a, z], [strips[i].a, z], [strips[i].a, HIGH]]; };
  const spans = max(1, leg.length);
  for (let i = 0; i < spans; i++) {
    const left: Vec2[] = i ? seam(i) : [[-1, -5], [-1, HIGH]], right: Vec2[] = i + 1 < spans ? seam(i + 1) : [[L + 1, -5], [L + 1, HIGH]], cut = (ring: Vec2[]) => and(face, flat([ring]));
    areas.push({ key: String(i + 1), name: String(i + 1), area: cut([...left, ...right.reverse()]) });
  }
  // The last leg stays on the plate before it, if there is room.
  if (areas.length > 1) { const joined = both([areas.at(-2)!.area, areas.at(-1)!.area]); if (fits(joined)) { areas.pop(); areas.at(-1)!.area = joined; } }
  const pieces: typeof areas = [], HOLD = frame ? frame.edge - 0.1 : 20;
  /** Where no upright cut goes: at a joint of the road, and where the joining plate behind it would meet a pillar. */
  const busy = (u: number) => run.joints.some((x) => abs(x - u) < 28) || leg.some((v) => u > v.a - HOLD - 3 && u < v.b + HOLD + 3);
  /** An open face is cut through its posts, half of a post on each side. */
  const posts = frame ? leg.slice(1).flatMap((q, i) => frameNodes(leg[i].b, q.a, arches[i], frame, style as FrameStyle).slice(1, -1)).filter((u) => !busy(u)) : [];
  const nearPost = (u: number) => posts.reduce((best, p) => (abs(p - u) < abs(best - u) ? p : best), Infinity);
  const free = (u: number) => { for (let d = 0; d < 50; d++) for (const s of [1, -1]) if (!busy(u + s * d)) { const p = nearPost(u + s * d); return abs(p - u) < 25 ? p : u + s * d; } return u; };
  const rows = coursesOf(t.stone, k, max(top(0), top(L))), level = (z: number) => rows.reduce((best, q) => (abs(q - z) < abs(best - z) ? q : best), Infinity);
  interface Cut { up: boolean; at: number; of: CrossSection }
  /**
   * Upright cuts where the stone is deep, near the legs, so that no cut comes
   * in the thin stone at the top of an arch and one whole plate runs on under
   * a joint of the road that hangs there. Null when upright cuts alone do not do.
   */
  const deepCuts = (area: CrossSection, atPosts = posts.length > 0): number[] | null => {
    const { min: b0, max: b1 } = area.bounds(), n = max(2, ceil((b1[0] - b0[0]) / 3)), at = Array.from({ length: n + 1 }, (_, i) => b0[0] + ((b1[0] - b0[0]) * i) / n), low = at.map(() => Infinity), high = at.map(() => -Infinity);
    for (const ring of area.toPolygons()) ring.forEach(([x, z], i) => {
      const [p, q] = ring[(i + 1) % ring.length], long = b1[0] - b0[0], from = ((min(x, p) - b0[0]) / long) * n, to = ((max(x, p) - b0[0]) / long) * n;
      // A corner counts for the places on both sides of it.
      for (const j of [floor(from), ceil(from)]) if (j <= n) { low[j] = min(low[j], x < p ? z : q); high[j] = max(high[j], x < p ? z : q); }
      for (const j of [floor(to), ceil(to)]) if (j <= n) { low[j] = min(low[j], x < p ? q : z); high[j] = max(high[j], x < p ? q : z); }
      for (let j = ceil(from); j <= to; j++) { const v = abs(p - x) < 1e-9 ? z : z + ((q - z) * (at[j] - x)) / (p - x); low[j] = min(low[j], v); high[j] = max(high[j], v); }
    });
    if (atPosts) for (const p of posts) { const j = round(((p - b0[0]) / (b1[0] - b0[0])) * n); if (j > 0 && j < n) at[j] = p; }
    const deep = at.map((u, i) => (busy(u) || (atPosts && !posts.includes(u)) ? -1 : min(45, under(u) - low[i])));
    let reach: { worth: number; cuts: number[] }[] = at.map((_, i) => (i ? { worth: -Infinity, cuts: [] } : { worth: Infinity, cuts: [] }));
    for (let k = 1; k < 9; k++) {
      const next = at.map((): { worth: number; cuts: number[] } => ({ worth: -Infinity, cuts: [] }));
      for (let i = 1; i <= n; i++) {
        if (i < n && deep[i] <= 0) continue;
        let z0 = low[i], z1 = high[i];
        for (let j = i - 1; j >= 0; j--) {
          z0 = min(z0, low[j]);
          z1 = max(z1, high[j]);
          const w = at[i] - at[j] + 0.2, h = z1 - z0 + 0.2;
          if (!((w <= A && h <= B) || (w <= B && h <= A))) break;
          if (w < 30 || reach[j].worth === -Infinity) continue;
          const worth = min(reach[j].worth, i < n ? deep[i] : Infinity);
          if (worth > next[i].worth) next[i] = { worth, cuts: i < n ? [...reach[j].cuts, at[i]] : reach[j].cuts };
        }
      }
      if (next[n].worth > -Infinity) return next[n].cuts;
      reach = next;
    }
    return atPosts ? deepCuts(area, false) : null;
  };
  /** The fewest plates that a strip can be cut into, upright and level. */
  const divide = (area: CrossSection): { list: CrossSection[]; cuts: Cut[] } => {
    const b = area.bounds(), good = deepCuts(area);
    if (good) {
      const ends = [-99, ...good, L + 99], list = ends.slice(1).map((e, j) => and(area, flat([rect(ends[j] + (j ? room / 2 : 0), -9, e - (j < good.length ? room / 2 : 0), HIGH)])));
      if (list.every(fits)) return { list, cuts: good.map((u) => ({ up: true, at: u, of: area })) };
    }
    let best: { list: CrossSection[]; cuts: Cut[] } | null = null;
    for (let n = 1; n < 9 && (!best || best.list.length > n); n++) {
      const at = Array.from({ length: n - 1 }, (_, j) => free(b.min[0] + ((b.max[0] - b.min[0]) * (j + 1)) / n)), ends = [-99, ...at, L + 99];
      if (ends.some((e, j) => j > 0 && e - ends[j - 1] < 12)) continue;
      const list: CrossSection[] = [], cuts: Cut[] = at.map((u) => ({ up: true, at: u, of: area }));
      const all = ends.slice(1).every((e, j) => {
        const part = and(area, flat([rect(ends[j] + (j ? room / 2 : 0), -9, e - (j + 1 < n ? room / 2 : 0), HIGH)]));
        if (part.isEmpty() || fits(part)) { list.push(part); return true; }
        const { min: low, max: high } = part.bounds();
        for (let m = 2; m < 9; m++) {
          const zs = Array.from({ length: m - 1 }, (_, i) => level(low[1] + ((high[1] - low[1]) * (i + 1)) / m)), at2 = [-99, ...zs, HIGH];
          if (at2.some((z, i) => i > 0 && z - at2[i - 1] < 6)) continue;
          const levels = at2.slice(1).map((z, i) => and(part, flat([rect(-99, at2[i] + (i ? room / 2 : 0), L + 99, z - (i + 1 < m ? room / 2 : 0))])));
          if (levels.every((s) => s.isEmpty() || fits(s))) { list.push(...levels); cuts.push(...zs.map((z) => ({ up: false, at: z, of: part }))); return true; }
        }
        return false;
      });
      if (all && (!best || list.length < best.list.length)) best = { list, cuts };
    }
    return best ?? { list: [area], cuts: [] };
  };
  const whole = (list: CrossSection[]) => list.flatMap((s) => s.decompose().map((x) => own(x))).filter((s) => s.area() > 25);
  /** Out of the way of the pillars, the road and the beams under its joints. */
  const behind = less(flat([along(-4000, -1)]), flat([...leg.map((v) => rect(v.a - 3, -99, v.b + 3, HIGH)), ...run.joints.map((x) => [[x - 7, under(x - 7) - 12], [x + 7, under(x + 7) - 12], [x + 7, HIGH], [x - 7, HIGH]] as Ring)]));
  for (const { key, name, area } of areas) {
    const i = Number(key) - 1, q = leg[i], mine = arches[i], found: { name: string; area: CrossSection }[] = [], cuts: Cut[] = [];
    if (fits(area)) found.push(...whole([area]).map((s) => ({ name: '', area: s })));
    else {
      // First its leg comes off, below its arch.
      const below = q && mine ? max(0, min(mine.spring, under(q.a) - t.crown) - 3.2) : 0, above = (z: number) => and(area, flat([rect(-9, z, L + 9, HIGH)]));
      let strip = area, low = 0;
      if (below > 25) {
        low = below;
        // As much of the leg as fits stays on: that is the L.
        if (fits(above(below))) { let lo = 0, hi = below; for (let n = 0; n < 16; n++) { const m = (lo + hi) / 2; if (fits(above(m))) hi = m; else lo = m; } low = min(below, max(20, ceil(hi / (BLOCK * k)) * BLOCK * k)); }
        strip = above(low + room);
      }
      const { list, cuts: made } = divide(strip);
      cuts.push(...made);
      whole(list).forEach((s, j) => found.push({ name: j ? ', strip ' + (j + 1) : '', area: s }));
      if (low) {
        const m = max(1, ceil(low / (max(A, B) - 1))), legs2 = whole(Array.from({ length: m }, (_, j) => and(area, flat([rect(-9, j ? (low * j) / m + room : -9, L + 9, (low * (j + 1)) / m)]))));
        legs2.forEach((s, j) => found.push({ name: ', leg' + (legs2.length > 1 ? ' part ' + (j + 1) + ' of ' + legs2.length : ''), area: s }));
      }
    }
    found.forEach((s, j) => pieces.push({ key: key + (j ? '-' + (j + 1) : ''), name: name + s.name, area: s.area }));
    // Behind a cut, a plate that holds both sides.
    let n = 0, room2 = behind;
    for (const c of cuts) {
      const back = own(and(and(c.of, room2), flat([c.up ? rect(c.at - HOLD, max(0, under(c.at) - 60), c.at + HOLD, HIGH) : rect(-99, c.at - HOLD, L + 99, c.at + HOLD)])).offset(frame ? -0.15 : -1.2, 'Miter'));
      for (const s of whole([back])) {
        const b = s.bounds(), i0 = c.up ? 0 : 1;
        // It has to reach well over the cut on both sides, and fit the plate itself.
        if (s.area() > 60 && b.min[i0] < c.at - (frame ? 1.2 : 5) && b.max[i0] > c.at + (frame ? 1.2 : 5) && fits(s)) {
          n++;
          joiners.push({ key: key + '-' + n, name: name + '.' + n, solid: own(s.extrude(2)) });
          // Where an upright and a level cut meet, the next one stops beside it.
          room2 = less(room2, s);
        }
      }
    }
  }

  if (style !== 'stone') return { plates: framePlates(T, { run, t, style, legs: leg, seams: strips.map((q) => q.a), arches, face, along, crest }, pieces), joiners };

  // ---- the stones on them ----
  const bed = max(0.8, t.face - t.joint), wall = less(face, both([grow(bands, gap), grow(columns, gap), ringed]));
  const plates = pieces.map(({ key, name, area }): FasciaPart => {
    const b = area.bounds(), box = flat([rect(b.min[0] - 1, b.min[1] - 1, b.max[0] + 1, b.max[1] + 1)]), layers: Layer[] = [[area, bed]];
    const base = (s: CrossSection, high: number) => { layers.push([s, high]); };
    /** Stones at one height, their edges a layer lower. */
    const lay = (stones: CrossSection, high: number) => {
      const s = and(own(own(stones.offset(-0.35, 'Miter')).offset(0.35, 'Miter')), area);
      if (s.isEmpty()) return;
      base(s, high - STEP);
      const up = and(own(s.offset(-0.3, 'Miter')), s);
      base(up, high);
    };
    const inBox = (r: Ring) => r.some(([u]) => u > b.min[0] - 1) && r.some(([u]) => u < b.max[0] + 1) && r.some(([, z]) => z > b.min[1] - 1) && r.some(([, z]) => z < b.max[1] + 1);
    const between = (list: Ring[]) => { const near = list.filter(inBox); return near.length ? near : null; };
    /** Loose stones: every one a joint smaller, in three heights. */
    const course3 = (list: Ring[], where: CrossSection, high: number) => {
      const near = between(list);
      if (!near) return;
      const levels: Ring[][] = [[], [], []];
      for (const r of near) levels[floor(chances(round(r[0][0] * 31) + round(r[0][1] * 977) + 7)() * 3)].push(r);
      levels.forEach((rs, i) => {
        if (!rs.length) return;
        // One by one a joint smaller: neighbours of one height stay apart.
        const small = shrunk(rs, gap / 2 + (t.stone === 'rubble' ? 0.5 : 0));
        if (!small.length) return;
        let s = flat(small);
        if (t.stone === 'rubble') s = own(s.offset(0.5, 'Round', 2, 12));
        lay(and(s, where), high + (i - 1) * STEP);
      });
    };
    const z: readonly [number, number] = [b.min[1], b.max[1]], u: readonly [number, number] = [b.min[0], b.max[0]], pattern = stonesOver(t.stone, u, z, k);
    course3(pattern, and(wall, box), t.face);
    // The strips up the legs: large blocks, whole and halved by turns.
    const blocks: Ring[] = [];
    for (const { a, b: e } of strips) for (let j = 0, h = BLOCK * k; j * h < z[1]; j++) { const n2 = max(1, round((e - a) / (20 * k))), w = (e - a) / n2, ends = j & 1 ? [a, ...Array.from({ length: n2 }, (_, i) => a + (i + 0.5) * w), e] : Array.from({ length: n2 + 1 }, (_, i) => a + i * w); ends.slice(1).forEach((v, i) => blocks.push(rect(ends[i], j * h, v, (j + 1) * h))); }
    const strip = less(columns, grow(bands, gap));
    base(and(area, columns), t.face + PROUD.strip - t.joint);
    const near = between(blocks);
    if (near) lay(and(flat(shrunk(near, gap / 2)), strip), t.face + PROUD.strip);
    const proud = less(flat(wedges), both([columns, bands]));
    if (wedges.length) lay(proud, t.face + PROUD.ring);
    // The bands, and round the strips a little further out.
    const parts = [cope, course].map((list) => between(list)).filter((x): x is Ring[] => !!x).map((list) => flat(shrunk(list, 0.25)));
    const solid = both([...parts, flat(imposts), flat(plinths)]);
    base(and(area, bands), t.face + PROUD.band - 0.4);
    lay(solid, t.face + PROUD.band);
    if (strips.length) { base(and(area, and(bands, grow(columns, 0.6))), t.face + PROUD.band + PROUD.strip - 0.4); lay(and(solid, grow(columns, 0.6)), t.face + PROUD.band + PROUD.strip); }
    return { key, name, solid: plateOf(wasm, own, layers) };
  });
  return { plates, joiners };
}
