// The off-road ground as a height at every place of a piece: s along the road
// from its middle, v across it (outside / left is positive), both in mm.
// Everything is drawn from noise with the shape number of the piece, so the
// same settings always give the same ground.
import { insertsGround } from './offroad-inserts.ts';
import { DECK_TYPES, isFused, isHill, isMix, offroadBankOn, offroadLanes, offroadSettings, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { gullyOf, inSeat, logHeight, logLines, LOG_PROUD } from './offroad-logs.ts';

/** The road the ground lies on. */
export interface OffroadSite {
  /** Length along the middle of the road, its half width, and the radius of its middle; 0 on a straight. */
  length: number;
  half: number;
  radius: number;
  /** Where the slots are across the road, at s. */
  lanes: (s: number) => number[];
  /** From the middle of a slot to the edge of its braid. */
  gutter: number;
}
/** What the ground is made of: 0 the ground itself up to 1 its second colour, or one of these. */
export const OFFROAD_STUFF = Object.freeze({ dark: -1, sack: 2, board: 3, grass: 4, brick: 5, bone: 6, rubber: 7, steel: 8, water: 9 });
/** Thinnest a pad gets, so that it still prints and lifts off in one piece. */
export const OFFROAD_SKIN = 0.8;
/** Height above the road and what it is made of. Height 0: no pad here. */
export type Ground = (s: number, v: number) => [number, number];

const { min, max, abs, floor, round, sqrt, hypot, sin, cos, exp, sign, PI } = Math;
const TAU = PI * 2;
export const clamp = (x: number, a: number, b: number) => max(a, min(b, x));
export const ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const wrap = (x: number) => x - floor(x);
/** Dice with a fixed throw for every place. */
export function dice(i: number, j: number, k: number) {
  let a = (Math.imul(i + 7919, 2654435761) ^ Math.imul(j + 104729, 1597334677) ^ Math.imul(k + 15485863, 2246822519)) >>> 0;
  a = Math.imul(a ^ (a >>> 15), 2246822519) >>> 0;
  a = Math.imul(a ^ (a >>> 13), 3266489917) >>> 0;
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, k: number) {
  const i = floor(x), j = floor(y), a = ease(x - i), b = ease(y - j), mix = (p: number, q: number, t: number) => p + (q - p) * t;
  return mix(mix(dice(i, j, k), dice(i + 1, j, k), a), mix(dice(i, j + 1, k), dice(i + 1, j + 1, k), a), b);
}
/** The nearest stone and the next: distances f and g, dice of its own, and where we are on it. */
function cell(x: number, y: number, k: number) {
  const i = floor(x), j = floor(y);
  let f = 9, g = 9, id = 0, dx = 0, dy = 0;
  for (let q = -1; q < 2; q++)
    for (let p = -1; p < 2; p++) {
      const a = i + p + 0.15 + 0.7 * dice(i + p, j + q, k), b = j + q + 0.15 + 0.7 * dice(i + p, j + q, k + 1), d = hypot(a - x, b - y);
      if (d < f) { g = f; f = d; id = dice(i + p, j + q, k + 2); dx = x - a; dy = y - b; }
      else if (d < g) g = d;
    }
  return { f, g, id, dx, dy };
}
const dome = (d: number, r: number) => (d < r ? sqrt(1 - (d / r) ** 2) : 0);

// ---- roots and twigs: wandering lines across the road, thinner to their ends ----
interface Strand { p: [number, number, number][]; from: number; to: number }
function strands(o: OffroadSettings, site: OffroadSite): Strand[] {
  const { length: L, half } = site, n = o.offroadCount, thin = o.offroadType === 'leaves' ? 0.45 : 1, R = (i: number, k: number) => dice(i, k, o.offroadSeed * 31 + 5);
  const lines: [number, number, number][][] = [];
  for (let i = 0; i < n; i++) {
    let x = -L / 2 + (L * (i + 0.25 + 0.5 * R(i, 0))) / n, v = R(i, 1) < 0.5 ? -half - 6 : half + 6, a = ((v < 0 ? 1 : -1) * PI) / 2 + (R(i, 2) - 0.5) * 1.2;
    const r = (o.offroadSize / 2) * (0.55 + 0.6 * R(i, 3)) * thin, d = (7 + 6 * R(i, 4)) * max(1, half / 70), line: [number, number, number][] = [[x, v, r]];
    for (let k = 1; k <= 13; k++) {
      a += (R(i, 10 + k) - 0.5) * 1.1; x += cos(a) * d; v += sin(a) * d;
      line.push([x, v, r * (1 - (0.72 * k) / 13)]);
      if (k !== 4) continue;
      let b = a + (R(i, 40) < 0.5 ? 0.8 : -0.8), p = x, q = v;
      const twig: [number, number, number][] = [[p, q, r * 0.6]];
      for (let m = 1; m < 6; m++) { b += (R(i, 41 + m) - 0.5) * 0.9; p += cos(b) * d * 0.8; q += sin(b) * d * 0.8; twig.push([p, q, r * 0.6 * (1 - m / 6.5)]); }
      lines.push(twig);
    }
    lines.push(line);
  }
  return lines.map((p) => ({ p, from: min(...p.map((q) => q[0])) - 1.4 * r0(p), to: max(...p.map((q) => q[0])) + 1.4 * r0(p) }));
}
const r0 = (p: [number, number, number][]) => p[0][2];
function onStrand(list: Strand[], s: number, v: number) {
  let best = 0;
  for (const { p, from, to } of list) {
    if (s < from || s > to) continue;
    for (let i = 1; i < p.length; i++) {
      const [ax, ay, ar] = p[i - 1], [bx, by, br] = p[i], dx = bx - ax, dy = by - ay;
      const t = clamp(((s - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy), 0, 1), d = hypot(s - ax - dx * t, v - ay - dy * t), r = ar + (br - ar) * t;
      if (d < r * 1.35) best = max(best, r * sqrt(1 - (d / (r * 1.35)) ** 2));
    }
  }
  return best;
}

/** Where the rows of logs lie along the road: their middles, from the first to the last. */
export function logRows(p: OffroadInput, length: number): { s: number; r: number }[] {
  const o = offroadSettings(p), n = o.offroadCount, gap = max(o.offroadSpacing, o.offroadSize), mid = o.offroadRun === 'patch' ? patchMiddle(o, length) : 0;
  // With three or more, the first and the last are thinner: they lead the wheels up and down.
  return Array.from({ length: n }, (_, i) => ({ s: mid + (i - (n - 1) / 2) * gap, r: (o.offroadSize / 2) * (n > 2 && (i === 0 || i === n - 1) ? 0.75 : 1) }));
}
const patchMiddle = (o: OffroadSettings, length: number) => { const half = min(o.offroadLength, length) / 2; return clamp((o.offroadAt / 100 - 0.5) * length, half - length / 2, length / 2 - half); };
/** From where to where along the road the pads run. A patch is moved in if it would reach over an end. */
export function offroadSpan(p: OffroadInput, length: number): [number, number] {
  const o = offroadSettings(p);
  if (o.offroadRun !== 'patch') return [-length / 2, length / 2];
  const half = min(o.offroadLength, length) / 2, mid = patchMiddle(o, length);
  return [mid - half, mid + half];
}

/**
 * The strips of road the pads cover at s, from the inside of the road out:
 * between the slots and out to both edges, clear of slot, braid and margin.
 * `lanes` are the lanes each strip belongs to.
 */
export function offroadStrips(p: OffroadInput, site: OffroadSite, s = 0): { from: number; to: number; lanes: number[] }[] {
  const o = offroadSettings(p), at = site.lanes(s), order = at.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const on = new Set(offroadLanes(o, at.length)), clear = site.gutter + o.offroadFree, out: { from: number; to: number; lanes: number[] }[] = [];
  const add = (from: number, to: number, lanes: number[]) => { if (to - from > 1.2) out.push({ from, to, lanes }); };
  const outer = o.offroadWheels !== 'inner', inner = o.offroadWheels !== 'outer';
  for (let g = 0; g <= order.length; g++) {
    const below = order[g - 1], above = order[g];
    const from = below ? below.v + clear : -site.half, to = above ? above.v - clear : site.half;
    // Below a slot is its inside, above it its outside.
    const a = !!below && on.has(below.i) && outer, b = !!above && on.has(above.i) && inner;
    if (!a && !b) continue;
    if (o.offroadWidth === 'strip') {
      const w = o.offroadStrip;
      if (a && b && 2 * w >= to - from - 2) add(from, to, [below.i, above.i]);
      else { if (a) add(from, min(to, from + w), [below.i]); if (b) add(max(from, to - w), to, [above.i]); }
      continue;
    }
    // One lane only: up to half way to the next lane.
    const half = below && above ? (below.v + above.v) / 2 : 0;
    add(a || !below ? from : half, b || !above ? to : half, [...(a ? [below.i] : []), ...(b ? [above.i] : [])]);
  }
  return out;
}

/** Where a place is: along the road, and across it as seen from its nearest slot. */
interface Spot { s: number; v: number; e: number; u: number; turn: number; right: boolean; strip: number }
type Shape = [number, number, number];

/** The large shape of the ground from 0 to 1, fine relief on it in mm, and what it is made of. */
function shape(o: OffroadSettings, site: OffroadSite, list: Strand[], rows: { s: number; r: number }[], { s, v, e, u, turn, strip }: Spot): Shape {
  const L = site.length, k = o.offroadSeed * 17, g = o.offroadRough / 100, size = o.offroadSize, wave = o.offroadWave, type = o.offroadType;
  const differ = (o.offroadDiff / 100) * (site.radius ? 0.5 : 1);
  const hill = () => 0.5 - 0.5 * cos(TAU * (s / wave + (noise(s / 60 + 9, v / 45 + 3, k) - 0.5) * 0.7 + turn * differ * 0.5));
  // The two wheel tracks of a car: `t` from their middle.
  const t = u - o.offroadTrack / 2, track = exp(-((t / 6.5) ** 4));
  const soil = g * 0.6 * noise(e / 2.2, v / 2.2, k);
  switch (o.offroadKind) {
    case 'dunes': {
      const rip = g * 0.5 * (sin(s * 1.05 + v * 0.12 + 4 * noise(e / 60, v / 34, k + 3)) * 0.5 + 0.5);
      if (type === 'road') return [0.35, rip * 1.6, 0];
      if (type === 'whoops') return [0.5 - 0.5 * cos(TAU * (s / wave + turn * differ * 0.5)), rip * 0.5, 0];
      if (type === 'steep') { const x = wrap(s / wave + 0.35 * (noise(s / 80, v / 34, k) - 0.5) + turn * differ * 0.5); return [x < 0.7 ? ease(x / 0.7) : ease((1 - x) / 0.3), rip, 0]; }
      return [hill() * (0.7 + 0.3 * noise(s / 75 + 4, 0.5, k + 1)), rip, 0];
    }
    case 'rocky': {
      if (type === 'stones') {
        const c = cell(e / size, v / size, k), q = dome(c.f, 0.3 + 0.22 * c.id);
        return [0.28 * hill() + 0.72 * (0.45 + 0.55 * c.id) * q, q ? g * 0.35 * noise(e / 1.7, v / 1.7, k) : g * 0.5 * noise(e / 1.2, v / 1.2, k), q ? 1 : 0];
      }
      const slab = type === 'slabs', bent = slab ? 0.2 : 0.5, wx = (noise(e / 7, v / 7, k + 7) - 0.5) * bent, wy = (noise(e / 7, v / 7, k + 8) - 0.5) * bent;
      const c = cell((e / size) * (slab ? 0.62 : 0.55 + 0.15 * noise(e / 60, v / 60, k + 6)) + wx, (v / size) * (slab ? 1 : 0.8) + wy, k);
      const crack = ease(((c.g - c.f) * size) / (slab ? 2.2 : 1.3)), level = slab ? round(c.id * 3) / 3 : c.id, tilt = slab ? 0.05 : 0.95, own = floor(c.id * 9999);
      const lean = tilt * (c.dx * (dice(own, 1, k) - 0.5) + c.dy * (dice(own, 2, k) - 0.5));
      return [((slab ? 0.3 : 0.22) * hill() + (slab ? 0.5 : 0.62) * level + 0.2 + lean) * (slab ? 0.5 + 0.5 * crack : 0.72 + 0.28 * crack),
        g * (slab ? 0.6 : 1) * noise(e / 2.1, v / 2.1, k + 4) * crack, crack > 0.5 ? 0.35 + 0.65 * c.id : 0];
    }
    case 'sandy': {
      const rip = g * 1.1 * (0.5 + 0.5 * sin((s * TAU) / 6.5 + 6 * noise(e / 30, v / 16, k + 3) + v * 0.05)), h = hill();
      if (type === 'ruts') return [0.62 + 0.38 * h - track * (0.42 + 0.12 * noise(s / 12, v / 9, k)) + 0.1 * exp(-(((t - 8.5) / 3) ** 2)), track > 0.5 ? g * 0.35 * (sin(s * 2.1) > 0.2 ? 1 : 0) : rip * 0.35, 0];
      if (type === 'drift') return [h * 0.45 + 0.55 * ease((noise((s / wave) * 1.6, v / 26, k + 2) - 0.35) * 2.4), rip * 0.4, 0];
      return [0.35 + 0.65 * h, rip, 0];
    }
    case 'wood': {
      const r = onStrand(list, s, v), leaf = type === 'leaves', z = leaf ? 4.2 : 2.6, c = cell(e / z, v / z, k + 9);
      return [0.42 * hill() + 0.58 * clamp(r / ((size / 2) * 1.15), 0, 1), r > 0.5 ? g * 0.35 * abs(sin(v * 0.4 + s * 1.9)) : g * (leaf ? 1 : 0.5) * c.id * ease((c.g - c.f) * 4), r > 0.5 ? 1 : leaf ? 0.2 + c.id * 0.5 : 0];
    }
    case 'path': {
      const c = cell(e / size, v / size, k), grit = dome(c.f, 0.42) * c.id, low = 1 - 0.5 * track, h = hill(), stuff = track > 0.5 ? 0 : grit ? 1 : 0.35;
      if (type === 'wash') return [low * (0.6 + 0.25 * h) + track * 0.3 * (0.5 + 0.5 * cos((TAU * s) / 15)), grit * g * 0.7, stuff];
      if (type === 'holes') { const q = dome(cell(e / 34, v / 34, k + 5).f, 0.34); return [low * (0.72 + 0.28 * h) - 0.42 * q, q ? 0 : grit * g * 0.8, q ? -1 : stuff]; }
      return [low * (0.68 + 0.32 * h), grit * g * 1.3, grit ? 1 : stuff];
    }
    case 'snow': {
      const h = hill(), soft = g * 0.5 * noise(e / 5, v / 5, k + 2) + g * 0.25 * noise(e / 0.9, v / 0.9, k);
      if (type === 'ice') {
        const c = cell(e / 24 + noise(e / 9, v / 9, k) * 0.35, v / 24, k), gap = (c.g - c.f) * 24;
        if (noise(e / 26, v / 20, k + 5) > 0.62) return [0.75 + 0.25 * noise(e / 9, v / 9, k), soft, 0];
        return [0.45 + 0.2 * c.id + 0.1 * h - (gap < 0.9 ? 0.22 : 0), 0, gap < 0.9 ? 0 : 0.7 + 0.3 * c.id];
      }
      if (type === 'drifts') return [0.3 * h + 0.7 * ease((noise((s / wave) * 2, v / 30 + s / 90, k + 2) - 0.3) * 2), soft + g * 0.3 * sin(s * 0.8 + v * 0.35 + 5 * noise(e / 30, v / 20, k)), 0];
      return [0.68 + 0.32 * h - track * 0.5 + 0.12 * exp(-(((t - 8.5) / 2.6) ** 2)), track > 0.5 ? g * 0.6 * (sin(s * 1.7 + t * 0.9 * sign(t)) > 0.1 ? 1 : 0) : soft, track > 0.6 ? 0.55 : 0];
    }
    case 'mud': {
      const h = hill(), lump = g * 0.9 * noise(e / 2.6, v / 2.6, k) * noise(e / 11, v / 11, k + 1), tread = sin(s * 1.5 + abs(t) * 1.1) > 0 ? 1 : 0;
      if (type === 'dry') {
        const c = cell(e / size, v / size, k);
        return (c.g - c.f) * size < 1.3 ? [0.1, 0, -1] : [0.6 + 0.2 * h + 0.12 * c.id + 0.12 * ease(c.f * 2), g * 0.3 * noise(e / 1.5, v / 1.5, k), 0.15 + 0.7 * c.id];
      }
      if (type === 'tread') return [0.6 + 0.3 * h - 0.15 * track, track > 0.5 ? g * 1.3 * tread : lump, track > 0.5 ? 0.35 : 0];
      if (noise(s / 21, strip * 3 + 3, k + 4) + 0.16 * noise(s / 4, v / 4, k) - 0.32 * (t / 6.5) ** 2 > 0.58) return [0.04, 0, OFFROAD_STUFF.water];
      return [0.62 + 0.3 * h - track * 0.6 + 0.2 * exp(-(((t - 9) / 2.4) ** 2)), track > 0.5 ? g * 0.8 * tread : lump, track > 0.5 ? 0.3 : 0];
    }
    case 'cross': return crossing(o, L, { s, v, e, u, turn, strip, right: false }, k, g, hill);
    default: break;
  }
  // ---- obstacles ----
  const z = size / 8, low = 0.22 + 0.12 * noise(e / 30, v / 22, k), soft: Shape = [low, soil, 0];
  switch (type) {
    case 'logs': {
      for (let i = 0; i < rows.length; i++) {
        const gap = rows.length > 1 ? rows[1].s - rows[0].s : 0, d = s - rows[i].s - (o.offroadStagger && turn ? gap / 2 : 0) - (v - strip * 30) * 0.02 * (dice(i, strip, k) - 0.5), r = rows[i].r;
        if (abs(d) < r) return [low * 0.6 + (1 - low * 0.6) * sqrt(1 - (d / r) ** 2) * (r / (size / 2)), g * 0.4 * noise(s / 0.8, v / 9, k), 0.5 + 0.5 * dice(i, strip + 7, k)];
      }
      return [low * 0.6, soil, 0];
    }
    case 'humps': {
      const a = 0.5 - 0.5 * cos(TAU * (s / wave + turn * 0.5)), c = exp(-((t / 15) ** 4));
      return [0.12 + 0.88 * a * (0.35 + 0.65 * c), soil, a * c * 0.8];
    }
    case 'steps': {
      const n = 3, x = (1 - abs(s + (noise(v / 7, 1, k) - 0.5) * 7) / max(10, L / 2 - 8)) * n, i = floor(x), c = cell(e / 19, v / 19, k), a = ease((c.g - c.f) * 11);
      return [clamp((i + ease((x - i) * 4)) / n, 0, 1) * (0.93 + 0.07 * a), g * 0.5 * noise(e / 1.6, v / 1.6, k) * a, a < 0.5 ? 0 : 0.4 + 0.6 * c.id];
    }
    case 'tyres': {
      const p = 25 * z, j = round(v / (p * 0.87)), x = s - (j & 1 ? p / 2 : 0), i = round(x / p), dx = x - i * p, dy = v - j * p * 0.87, d = hypot(dx, dy), R = 8 * z, q = abs(d - R) / (3.7 * z);
      const on = abs(i * p) < L / 2 - R - 10 && dice(i, j, k) > 0.12;
      if (!on || q >= 1) return [on && d < R ? 0.3 : low, soil, 0];
      return [0.25 + 0.75 * sqrt(1 - q ** 3) * (0.8 + 0.2 * dice(i, j, k + 1)), q > 0.35 && d > R && sin(Math.atan2(dy, dx) * 22) > 0 ? g * 0.6 : 0, OFFROAD_STUFF.rubber];
    }
    case 'boards': {
      const w = abs(t), a = min(L * 0.36, 90);
      if (w >= 7.6 || abs(s) >= a) return [low + 0.12 + 0.12 * exp(-(((w - 10) / 3) ** 2)), soil + g * 0.4 * sin(s * 0.9 + 4 * noise(e / 30, v / 20, k)), 0];
      const x = wrap(s / 7.5) - 0.5, rim = w > 6.6 || a - abs(s) < 1.4;
      if (hypot(x * 7.5, w - 3.4) < 2) return [0.35, 0, OFFROAD_STUFF.dark];
      return [rim ? 0.9 : 0.72, abs(x) > 0.42 && !rim ? g * 0.8 : 0, OFFROAD_STUFF.board];
    }
    case 'sacks': {
      const a = 11 * z, i = round(s / a), y = v / (23 * z) + (i & 1) * 0.5, j = floor(y), dx = (s - i * a) / (a / 2), dy = (y - j - 0.5) * 2;
      const p = sqrt(max(0, 1 - abs(dx) ** 2.6)) * sqrt(max(0, 1 - abs(dy) ** 6));
      if (abs(i) > 2 || p <= 0.12) return soft;
      return [0.15 + 0.85 * (1 - 0.27 * abs(i)) * (0.45 + 0.55 * p) * (0.93 + 0.07 * dice(i, j, k)), g * 0.25 * (sin(s * 5) * sin(v * 5) * 0.5 + 0.5), OFFROAD_STUFF.sack];
    }
    case 'bricks': {
      let best = low, stuff = 0, fine = soil;
      const p = 8.6 * z, ci = floor(e / p), cj = floor(v / p);
      for (let i = ci - 1; i < ci + 2; i++)
        for (let j = cj - 1; j < cj + 2; j++) {
          const id = dice(i, j, k);
          if (id < 0.18) continue;
          const x = e - (i + 0.2 + 0.6 * dice(i, j, k + 1)) * p, y = v - (j + 0.2 + 0.6 * dice(i, j, k + 2)) * p, w = dice(i, j, k + 3) * PI, X = x * cos(w) + y * sin(w), Y = y * cos(w) - x * sin(w);
          if (abs(X) >= (id < 0.45 ? 2.6 : 5) * z || abs(Y) >= 2.5 * z) continue;
          const q = 0.35 + 0.45 * id + 0.03 * (X * (dice(i, j, k + 4) - 0.5) + 3 * Y * (dice(i, j, k + 5) - 0.5));
          if (q > best) { best = q; stuff = OFFROAD_STUFF.brick; fine = g * 0.25 * noise(e, v, k); }
        }
      return [best, fine, stuff];
    }
    case 'bones': {
      const p = 15 * z, a = abs(v), end = L / 2 - min(34, L * 0.2), bow = 0.0045 * v * v, i = round((s - bow) / p), d = abs(s - bow - i * p), r = max(1, (3 - a * 0.017) * z);
      let stuff = 0, y = low;
      if (abs(i * p) < end - 4 && d < r && a < site.half - 4) { y = low + (1 - low) * sqrt(1 - (d / r) ** 2) * (0.85 - (0.3 * a) / site.half); stuff = OFFROAD_STUFF.bone; }
      if (a < 5 * z && abs(s) < end) { const q = wrap(s / (p / 2)) - 0.5, w = 1 - (a / (5 * z)) ** 2 - (q * 2.3) ** 2; if (w > 0) { y = max(y, low + (1 - low) * sqrt(w)); stuff = OFFROAD_STUFF.bone; } }
      const skull = 1 - ((s - end - 8) / 13) ** 2 - (v / max(4, 9.5 - (s - end) * 0.2)) ** 2;
      if (skull > 0) { const eye = hypot(s - end - 5, a - 4) < 2; y = eye ? low : low + (1 - low) * skull ** 0.4; stuff = eye ? OFFROAD_STUFF.dark : OFFROAD_STUFF.bone; }
      return [y, stuff === OFFROAD_STUFF.bone ? g * 0.2 * noise(s, v, k) : soil + g * 0.3 * sin(s * 0.8 + v * 0.1), stuff];
    }
    // A tray: a floor with a rim, for real grass, sand or gravel. Its rim is made in offroadGround.
    default: return [0.12, 0, OFFROAD_STUFF.grass];
  }
}

/** Half the length of a deck: whole logs or planks on about the middle 40 % of the road; and how wide each is. */
export function deckOf(o: Pick<OffroadSettings, 'offroadType' | 'offroadSize'>, length: number) {
  const each = o.offroadType === 'planks' ? o.offroadSize * 0.8 : o.offroadSize;
  return { each, half: (max(1, floor((length * 0.4) / each)) * each) / 2 };
}
/** How deep the joints of a deck go, as a part of the height above the thinnest pad. */
export const deckGroove = (o: Pick<OffroadSettings, 'offroadType' | 'offroadSize'>, body: number) => (o.offroadType === 'planks' ? min(0.4, 1.3 / body) : min(0.4, (o.offroadSize * 0.36) / body));

/** What crosses the road. The bridges give only their deck here: offroad-hill.ts lifts the road under it. */
function crossing(o: OffroadSettings, L: number, { s, v, e, u }: Spot, k: number, g: number, hill: () => number): Shape {
  const type = o.offroadType, size = o.offroadSize, rip = g * 0.6 * noise(e / 2.2, v / 2.2, k), wood = deckOf(o, L), deck = abs(s) < wood.half ? 1 : 0;
  // A deck with a level slot: up a bank, over the deck and down again. On a hill the road itself goes up.
  const loose = !isHill(o), body = max(1, o.offroadHeight - OFFROAD_SKIN), bank = loose ? ease((L / 2 - abs(s)) / max(4, L / 2 - wood.half - 3)) : 0;
  switch (type) {
    case 'twin': {
      // Two banks with broken edges, and stones on the floor of the gully between them.
      const { gap } = gullyOf(L, o.offroadGap), d = abs(s) - gap - 2.2 * (noise(v / 8, s > 0 ? 3 : 7, k) - 0.35), c = cell(e / 5, v / 5, k + 2), stone = d < 1 && c.id > 0.35 ? dome(c.f, 0.44) * c.id : 0;
      return [max(ease((d + 3.5) / 4.5) * (0.9 + 0.1 * noise(e / 14, v / 11, k + 1)), 0.03 + min(0.32, 1.6 / body) * stone), rip * (d > 0 ? 1.6 : 0.8), stone ? 0.8 : d < -1 ? OFFROAD_STUFF.dark : 0];
    }
    case 'bridge': {
      const at = (s + wood.half) / size, q = wrap(at) * 2 - 1, id = dice(floor(at), 3, k);
      if (loose) {
        const deep = deckGroove(o, body), log = 1 - deep + deep * sqrt(max(0, 1 - q * q * 0.95)) * (0.88 + 0.12 * id);
        return deck > 0.5 ? [log, g * 0.4 * noise(s / 0.9, v / 9, k), 0.55 + 0.45 * id] : [bank * (1 - deep * 0.35), rip, 0];
      }
      return [0.3 + deck * 0.7 * sqrt(max(0, 1 - q * q * 0.95)) * (0.85 + 0.15 * id), deck > 0.5 ? g * 0.3 * noise(s / 0.9, v / 9, k) : rip, deck > 0.5 ? 0.55 + 0.45 * id : 0];
    }
    case 'planks': {
      const w = wood.each, at = (s + wood.half) / w, q = wrap(at), id = dice(floor(at), 3, k), nail = min(hypot((q - 0.3) * w, u - 12), hypot((q - 0.78) * w, u - 12), hypot((q - 0.3) * w, u - 24), hypot((q - 0.78) * w, u - 24)) < 0.55;
      if (loose) {
        const deep = deckGroove(o, body);
        if (deck > 0.5 && nail) return [1 - deep * 0.75, 0, OFFROAD_STUFF.steel];
        return deck > 0.5 ? [q < 0.09 ? 1 - deep : 1 - deep * 0.3 * id, q < 0.09 ? 0 : g * 0.45 * noise(s / 0.6, v / 11, k), q < 0.09 ? OFFROAD_STUFF.dark : 0.5 + 0.5 * id] : [bank * (1 - deep * 0.5), rip, 0];
      }
      return [0.3 + deck * (q < 0.1 ? 0.1 : 0.55 + 0.15 * id), deck > 0.5 ? g * 0.35 * noise(s / 0.6, v / 11, k) : rip, deck > 0.5 ? (q < 0.1 ? 0 : 0.5 + 0.5 * id) : 0];
    }
    case 'arch': {
      const c = cell((e / size) * 1.1, (v / size) * 1.1, k), a = ease((c.g - c.f) * 5);
      return [0.35 + 0.65 * a * (0.7 + 0.3 * c.id), g * 0.3 * noise(e / 1.4, v / 1.4, k) * a, a > 0.4 ? 0.35 + 0.65 * c.id : 0];
    }
    case 'crest': {
      const c = cell(e / 3.4, v / 3.4, k), track = exp(-(((u - o.offroadTrack / 2) / 6) ** 4)), stone = track < 0.6 ? dome(c.f, 0.4) * c.id : 0;
      return [0.5 - 0.15 * track, stone * g, stone ? 0.8 : 0];
    }
    case 'ford': {
      const d = abs(s - (noise(v / 38, 2, k) - 0.5) * 26) - 15 - 9 * noise(v / 24, 6, k), c = cell(e / 10, v / 10, k), stone = c.id > 0.45 ? dome(c.f, 0.38) : 0;
      if (d < 0) return stone > 0.25 ? [0.2 + 0.6 * stone, 0.2 * rip, 0.8] : [0.05, 0, OFFROAD_STUFF.water];
      const b = cell(e / 6, v / 6, k + 3), edge = d < 9 ? dome(b.f, 0.42) : 0;
      return [0.3 + 0.35 * ease(d / 14) + 0.3 * edge, rip, edge ? 0.8 : 0];
    }
    case 'rails': {
      // Track of 45 mm between the rails: the usual size at 1:32.
      const a = abs(s), x = abs(a - 22.5);
      if (x < 1.3) return [1, 0, OFFROAD_STUFF.steel];
      if (x < 2.6) return [0.3, 0, OFFROAD_STUFF.dark];
      if (a < 34) {
        const q = s / 6.2 + 0.5, i = floor(q), id = dice(i, floor(v / 52 + (i & 1) * 0.5), k), gap = q - i < 0.09;
        return [gap ? 0.5 : 0.8 + 0.08 * id, g * 0.35 * noise(s / 0.6, v / 10, k), gap ? OFFROAD_STUFF.dark : 0.4 + 0.6 * id];
      }
      const c = cell(e / 3.6, v / 3.6, k);
      return [0.35 + 0.3 * ease((42 - a) / 8) + 0.2 * c.id * ease((c.g - c.f) * 3), 0, 0.25 * c.id];
    }
    case 'grid': {
      const a = abs(s);
      if (a > 33) return [0.75, rip, 0];
      if (a > 29.5) return [1, 0, OFFROAD_STUFF.steel];
      const d = (abs(wrap(s / 7.4 + 0.5) - 0.5) * 7.4) / 2.4;
      return d < 1 ? [0.45 + 0.55 * sqrt(1 - d * d), 0, OFFROAD_STUFF.steel] : [0.12, 0, OFFROAD_STUFF.dark];
    }
    default: {
      const a = min(L * 0.33, 62), room = max(6, u > 0 ? 17 : 17), d = hypot(s / a, v / room) + (noise(e / 13, v / 9, k + 2) - 0.5) * 0.24, c = cell(e / 6.5, v / 6.5, k);
      if (d < 1) return [0.12, 0, OFFROAD_STUFF.water];
      const stone = exp(-(((d - 1.13) / 0.1) ** 2)) > 0.35 ? dome(c.f, 0.45) : 0;
      return [0.42 + 0.22 * hill() + 0.36 * stone, rip, stone ? 1 : 0];
    }
  }
}

/** Highest the pads of this piece get: lower in a bend, where a car rolls over sooner. */
export function offroadTop(p: OffroadInput, site: OffroadSite, height = offroadSettings(p).offroadHeight) {
  if (isHill(p)) return 1.8;
  return max(1, site.radius ? height * (1 - offroadSettings(p).offroadBend / 100) : height);
}

/**
 * The ground of a piece. On a hill it is the relief on the risen road,
 * measured from the road surface; else the pads on the flat road. `bare`: a
 * log crossing without its loose logs, as low as the seat where one lies.
 */
export function offroadGround(p: OffroadInput, site: OffroadSite, height?: number, bare = false): Ground {
  const o = offroadSettings(p), { length: L, half } = site, patch = o.offroadRun === 'patch', [from, to] = offroadSpan(o, L), run = to - from, middle = (from + to) / 2;
  if (isMix(p)) return insertsGround(p, site, offroadTop(o, site, height));
  const top = offroadTop(o, site, height), list = o.offroadKind === 'wood' ? strands(o, site) : [], rows = logRows(o, L), clear = site.gutter + o.offroadFree;
  const outerBank = offroadBankOn(p, 'outer'), innerBank = offroadBankOn(p, 'inner');
  const logs = o.offroadType === 'logs', tray = o.offroadType === 'tray';
  const near = patch ? { ...site, length: run } : site, lines = o.offroadType === 'twin' ? logLines(p, near, top) : null;
  const wood = DECK_TYPES.includes(o.offroadType) && !isHill(p) ? deckOf(o, near.length).half : 0;
  const { foot, wide: slotSlope, fused } = slotTaper(p, site, top);
  // A shape in the middle of a piece is in the middle of its patch, and is drawn to fit its length.
  const fixed = lanesFixed(site), order = fixed ? [...site.lanes(0)].sort((a, b) => a - b) : null;
  const spot = (s: number, v: number): Spot => {
    const at = order ?? [...site.lanes(s)].sort((a, b) => a - b);
    let u = Infinity, strip = 0, right = false;
    for (const lane of at) { if (v > lane) strip++; const d = abs(v - lane); if (d < u) { u = d; right = v > lane; } }
    const q = logs ? s : s - middle;
    return { s: q, v, e: site.radius ? q * (1 + v / site.radius) : q, u, turn: strip % 2, right, strip };
  };
  const draw = (at: Spot) => shape(o, near, list, rows, at);
  // Its lowest and highest place, so that the height asked for is the height made.
  let lowest = 9, highest = 0.01;
  const strips = offroadStrips(o, site);
  for (const { from: a, to: b } of strips)
    for (let v = a + 1; v < b; v += 2.5)
      for (let s = from + min(6, run / 4); s <= to - min(6, run / 4); s += 2) {
        const w = draw(spot(s, v))[0];
        if (w > highest) highest = w;
        if (w < lowest) lowest = w;
      }
  lowest = min(lowest, highest - 0.05);
  const body = top - OFFROAD_SKIN, grain = min(body * 0.4, (o.offroadRough / 100) * 0.6), between = o.offroadBetween / 100;
  return (s, v) => {
    const at = spot(s, v), [w, relief, stuff] = draw(at), { u } = at;
    const begin = s - from, rest = to - s;
    if (tray) {
      const edge = min(u - clear, half - abs(v), begin, rest);
      return edge < 2 ? [top, 0] : [OFFROAD_SKIN, stuff];
    }
    const outside = at.strip === 0 || at.strip === (order ?? site.lanes(s)).length;
    const across = (between + (1 - between) * ease((u - clear) / 11)) * (outside ? 1 - (o.offroadFall / 100) * ease((u - clear) / 32) : 1);
    let h = clamp((w - lowest) / (highest - lowest), 0, 1) * (body - grain) * across, fade = 1;
    const joint = (o.offroadJoin / 100) * body * across;
    // Along the road: to the height all pieces share at a joint, or down to nothing.
    for (const [d, how] of [[begin, o.offroadStart], [rest, o.offroadEnd]] as const) {
      if (how === 'on' && !patch) h = joint + (h - joint) * ease(d / min(22, run / 4));
      else if (how === 'out') fade = min(fade, ease(d / min(o.offroadOut, run / 2)));
    }
    // Across: down to the slot, and to the outside of the road where no side piece stands.
    const uneven = 0.6 + 0.8 * noise(s / 17, v > 0 ? 3 : 8, o.offroadSeed + 60);
    let side = 1;
    // The outer logs of a crossing lie near the edge: the slope there stays beside them.
    const rim = lines ? min(o.offroadRimWidth, max(1.5, half - max(...lines.at(0).map(abs), 0) - lines.r)) : o.offroadRimWidth;
    if (o.offroadWidth === 'strip') side = ease((clear + o.offroadStrip - u) / min(o.offroadStrip / 2, max(0.1, o.offroadRimWidth * 0.6 * uneven)));
    else if (o.offroadRim === 'slope' && outside && !(v > 0 ? outerBank : innerBank)) side = ease((half - abs(v)) / max(0.1, rim * uneven));
    // Both sides of a slot come down to it alike. A loose part stands on one of them, and is thicker there.
    const least = at.strip === 0 || at.right ? foot : 0.2;
    const slope = fused ? ease(((u - clear) / slotSlope) * (0.9 + 0.1 * noise(s / 9, 5, o.offroadSeed + 61))) : slotSlope ? ease(least + ((1 - least) * (u - clear)) / (slotSlope * (0.7 + 0.6 * noise(s / 9, at.right ? 5 : 2, o.offroadSeed + 61)))) : 1;
    // A deck keeps its height to its sides, and ends there.
    if (abs(at.s) < wood) { h = clamp((w - lowest) / (highest - lowest), 0, 1) * (body - grain); fade = side = 1; }
    const fine = max(0, min(relief, body * 0.4));
    let high = stuff === OFFROAD_STUFF.water ? OFFROAD_SKIN : min(top, OFFROAD_SKIN + (h + fine) * fade * side * slope);
    if (lines) {
      // The banks stay a little under the logs that lie on them.
      high = OFFROAD_SKIN + max(0, high - OFFROAD_SKIN) * (1 - LOG_PROUD / max(1, body));
      if (bare) return [inSeat(lines, at.s, v) ? min(high, lines.belly) : high, stuff];
      const log = logHeight(lines, at.s, v);
      if (log > high) return [log, 1];
    }
    return [high, stuff];
  };
}
/**
 * How the ground comes down to a slot: over how wide, and to which part of its
 * height. Printed on its side, a loose part stands on that edge, so it is thick
 * enough to stand and nothing leans out too far above it.
 */
export function slotTaper(p: OffroadInput, site: OffroadSite, top: number) {
  const o = offroadSettings(p), stands = standsOnSide(p, site) && !isHill(p), fused = stands && isFused(p), body = max(0.1, top - OFFROAD_SKIN);
  const foot = stands && !fused ? clamp((2.4 - OFFROAD_SKIN) / body, 0.2, 0.7) : 0.2;
  return { foot, fused, wide: stands ? max(o.offroadSlotSlope, 1.25 * (1 - foot) * body) : o.offroadSlotSlope };
}
const lanesFixed = (site: OffroadSite) => { const a = site.lanes(-site.length / 2), b = site.lanes(0), c = site.lanes(site.length / 2); return a.every((v, i) => abs(v - b[i]) < 1e-9 && abs(v - c[i]) < 1e-9); };

/**
 * Whether the loose parts of this piece print standing on their side: only where
 * they are straight, so that the edge they stand on is.
 */
export const standsOnSide = (p: OffroadInput, site: OffroadSite) => offroadSettings(p).offroadPrint === 'side' && !site.radius && lanesFixed(site);

/** The two colours of a surface, and those of what lies on it. */
export const OFFROAD_COLOURS: Readonly<Record<string, readonly [number, number]>> = Object.freeze({
  dunes: [0xc09058, 0xd6ae78], rocky: [0x7b6f60, 0xa19b92], sandy: [0xcfb27e, 0xe0c998], wood: [0x54432f, 0x8a6745], path: [0x8c7355, 0xa69c8c],
  snow: [0xe9eef3, 0xa9c6d6], mud: [0x5d4630, 0x8a6e50], cross: [0xa98458, 0x8a6038], obst: [0xa58a62, 0x8a6038],
  pool: [0xb98d56, 0x9a9286], ford: [0x8c7a55, 0x9a9286], arch: [0x6f695f, 0xa9a294], crest: [0x8c7355, 0xa69c8c], twin: [0x6b4c30, 0x94703f], steps: [0x6d6456, 0xa79f90],
  rails: [0x77706a, 0x84603c], bones: [0xcfa873, 0xcfa873], boards: [0xd0a468, 0xd0a468], bricks: [0x8d8478, 0x8d8478], sacks: [0x7d6c4c, 0x7d6c4c], tray: [0x7a6a50, 0x7a6a50],
  humps: [0x6b4c30, 0xb48d5c], logs: [0x6b4f33, 0x9a7146],
});
export const STUFF_COLOURS: Readonly<Record<number, number>> = Object.freeze({ [-1]: 0x43372a, 2: 0xb8ab85, 3: 0xc9702c, 4: 0x5f7f3a, 5: 0xa0523a, 6: 0xe4dcc4, 7: 0x34373b, 8: 0x929aa2, 9: 0x3f93a8 });
export const offroadColours = (p: OffroadInput) => { const o = offroadSettings(p); return OFFROAD_COLOURS[o.offroadType] ?? OFFROAD_COLOURS[o.offroadKind] ?? OFFROAD_COLOURS.dunes; };
/** The colour of a place, as red, green and blue from 0 to 1. */
export function offroadColour(p: OffroadInput, stuff: number, light = 1): [number, number, number] {
  const [a, b] = offroadColours(p), own = STUFF_COLOURS[stuff], t = clamp(stuff, 0, 1);
  return [16, 8, 0].map((sh) => { const x = (own ?? a) >> sh & 255, y = (own ?? b) >> sh & 255; return clamp(((x + (own === undefined ? (y - x) * t : 0)) / 255) * light, 0, 1); }) as [number, number, number];
}
