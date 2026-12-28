// The natural grounds of offroad-surface.ts, drawn as they are in nature: rock,
// sand, soil with roots, gravel, snow, mud and water.
//
// Everything a piece holds (stones, plates, roots, leaves) is thrown with its
// shape number once and kept in small squares, so that a place only looks at
// what lies there. All of it reaches as far as it is asked for: the side
// pieces read the same ground beside the road.
import type { OffroadSettings } from './offroad.ts';
import { clamp, dice, ease, OFFROAD_STUFF, type OffroadSite, type Spot } from './offroad-surface.ts';

const { min, max, abs, floor, ceil, sqrt, hypot, sin, cos, atan2, exp, PI } = Math;
const TAU = PI * 2;
/** Large shape 0 to 1, fine relief in mm, and what it is made of. */
type Shape = [number, number, number];
export type Field = (x: number, y: number) => number;
/** A shade of a material: 0 dark, 1 light. */
export const shade = (stuff: number, t: number) => stuff + clamp(t, 0, 0.99);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 below a, 1 above b. */
export const ramp = (a: number, b: number, x: number) => ease((x - a) / (b - a));

// ---- noise without a grid in sight, from a shuffled table ----
const GX = Float64Array.from({ length: 16 }, (_, i) => cos((TAU * (i + 0.5)) / 16) * 1.5), GY = Float64Array.from({ length: 16 }, (_, i) => sin((TAU * (i + 0.5)) / 16) * 1.5);
/** Smooth hills and dips about 1 wide, from -1 to 1. */
export function smooth(k: number): Field {
  const p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = floor(dice(i, 77, k) * (i + 1)), a = p[i]; p[i] = p[j]; p[j] = a; }
  p.copyWithin(256, 0, 256);
  return (x, y) => {
    const X = floor(x), Y = floor(y), i = X & 255, j = Y & 255, a = x - X, b = y - Y, u = a * a * a * (a * (a * 6 - 15) + 10), w = b * b * b * (b * (b * 6 - 15) + 10);
    const p0 = p[i] + j, p1 = p[i + 1] + j, q = p[p0 & 511] & 15, r = p[p1 & 511] & 15, s = p[(p0 + 1) & 511] & 15, t = p[(p1 + 1) & 511] & 15;
    const low = GX[q] * a + GY[q] * b, high = GX[s] * a + GY[s] * (b - 1);
    const y0 = low + u * (GX[r] * (a - 1) + GY[r] * b - low), y1 = high + u * (GX[t] * (a - 1) + GY[t] * (b - 1) - high);
    return y0 + w * (y1 - y0);
  };
}

/** Squares of ground that remember what lies in them. */
function squares<T>(size: number, fill: (i: number, j: number) => T): (x: number, y: number) => T {
  const kept = new Map<number, T>();
  let at = NaN, now: T;
  return (x, y) => {
    const i = floor(x / size), j = floor(y / size), key = (i + 32768) * 65536 + j + 32768;
    if (key === at) return now;
    let own = kept.get(key);
    if (own === undefined) kept.set(key, (own = fill(i, j)));
    at = key;
    return (now = own);
  };
}

// ---- plates: straight cracks of one width between them ----
interface Plate { x: number; y: number; id: number; tx: number; ty: number }
interface OnPlate { me: Plate; next: Plate; edge: number; dx: number; dy: number }
/** Which plate a place lies on and how far it is from the nearest crack; in plates of about 1 wide. `six`: in a honeycomb, six-sided where they are not loose. */
export function plates(k: number, loose = 0.8, six = false) {
  const row = six ? 0.866 : 1;
  const one = (i: number, j: number): Plate => ({
    x: i + 0.5 + (six && j & 1 ? 0.5 : 0) + loose * (dice(i, j, k) - 0.5), y: (j + 0.5 + loose * (dice(i, j, k + 1) - 0.5)) * row, id: dice(i, j, k + 2), tx: dice(i, j, k + 3) - 0.5, ty: dice(i, j, k + 4) - 0.5,
  });
  const near = squares(1, (i, j) => { const list: Plate[] = []; for (let q = -2; q < 3; q++) for (let p = -2; p < 3; p++) if (abs(p) + abs(q) < 4) list.push(one(i + p, j + q)); return list; });
  const out: OnPlate = { me: null!, next: null!, edge: 0, dx: 0, dy: 0 };
  return (x: number, y: number) => {
    const list = near(x, y / row);
    let best = 99, me = list[0], next = me;
    for (let i = 0; i < list.length; i++) { const c = list[i], d = (c.x - x) ** 2 + (c.y - y) ** 2; if (d < best) { best = d; me = c; } }
    let edge = 9;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c === me) continue;
      const ax = c.x - me.x, ay = c.y - me.y, l = ax * ax + ay * ay, d = (((c.x + me.x) / 2 - x) * ax + ((c.y + me.y) / 2 - y) * ay) / sqrt(l);
      if (d < edge) { edge = d; next = c; }
    }
    out.me = me; out.next = next; out.edge = edge; out.dx = x - me.x; out.dy = y - me.y;
    return out;
  };
}

// ---- ripples: waves that fork and end, as wind and water make them ----
/** How clear the last ripple asked for is: 1 in a full wave, 0 where one ends between two others. */
export let clearWave = 0;
/** The place in the wave, 0 to 1, of waves `long` mm apart that run along x and bend by `turn`. */
export function ripples(k: number, long: number, bend: number, wild: number) {
  const size = long * 2.6, reach = size * 1.45, turn = smooth(k + 9), f = TAU / long;
  interface Wave { x: number; y: number; fx: number; fy: number; at: number }
  const wave = (i: number, j: number): Wave => {
    const x = (i + 0.2 + 0.6 * dice(i, j, k)) * size, y = (j + 0.2 + 0.6 * dice(i, j, k + 1)) * size, a = bend * turn(x / 55, y / 38);
    return { x, y, fx: f * cos(a), fy: f * sin(a), at: f * x + wild * (dice(i, j, k + 2) - 0.5) * TAU + bend * 5 * turn(x / 70 + 40, y / 26) };
  };
  const near = squares(size, (i, j) => { const list: Wave[] = []; for (let q = -2; q < 3; q++) for (let p = -2; p < 3; p++) list.push(wave(i + p, j + q)); return list.filter((w) => abs(w.x - (i + 0.5) * size) < reach + size / 2 && abs(w.y - (j + 0.5) * size) < reach + size / 2); });
  return (x: number, y: number) => {
    let re = 0, im = 0, all = 0.001;
    const list = near(x, y);
    for (let i = 0; i < list.length; i++) {
      const w = list[i], dx = x - w.x, dy = y - w.y, d = 1 - (dx * dx + dy * dy) / (reach * reach);
      if (d <= 0) continue;
      const a = w.at + dx * w.fx + dy * w.fy, m = d * d * d;
      re += m * cos(a); im += m * sin(a); all += m;
    }
    clearWave = min(1, (sqrt(re * re + im * im) / all) * 2.4);
    return atan2(im, re) / TAU + 0.5;
  };
}
/** A ripple of sand: a long way up, a sharp crest and a short way down. */
export const sandWave = (t: number) => (t < 0.68 ? ease(t / 0.68) * 0.75 + 0.25 * (t / 0.68) : ease((1 - t) / 0.32));

// ---- stones ----
interface Stone {
  x: number; y: number; r: number; id: number; high: number;
  /** Turn and how much longer than wide. */
  c: number; s: number; long: number;
  /** The planes of an angular stone: each a direction, how high it is over the middle and how steep; none for a round one. */
  faces: Float64Array | null;
  /** Whether it lies here at all, by where its middle is; asked once. */
  lies?: boolean;
}
interface Sort {
  /** Middle radius, mm, and how many of the places have one. */
  r: number; share: number;
  /** Height over radius, and the share of angular stones. */
  high: number; sharp: number;
  /** Longest over widest. */
  long?: number;
  /** May lie over one another. */
  over?: boolean;
  /** All turned about this way, and tilted to one side by about so much: layers of rock. */
  way?: number; dip?: number;
}
function stone(x: number, y: number, r: number, i: number, j: number, k: number, sort: Sort): Stone {
  const R = (n: number) => dice(i, j, k + 10 + n), a = sort.way === undefined ? R(0) * PI : sort.way + (R(0) - 0.5) * 0.7, high = r * sort.high * (0.75 + 0.5 * R(1)), n = 5 + floor(R(2) * 4);
  let faces: Float64Array | null = null;
  if (R(3) < sort.sharp) {
    // Its top, tilted; steep sides all round; and two chips off its upper edges.
    faces = new Float64Array((n + 3) * 3);
    const t = sort.dip ? PI / 2 + (R(4) - 0.5) * 1.5 : R(4) * TAU, tilt = sort.dip ? sort.dip * (0.5 + R(5)) : (0.05 + 0.2 * R(5)) * min(1, sort.high * 2);
    faces.set([cos(t) * tilt, sin(t) * tilt, high * 0.94]);
    for (let q = 0; q < n; q++) {
      const b = ((q + 0.75 * (R(20 + q) - 0.5)) * TAU) / n, d = r * (0.72 + 0.28 * R(30 + q)), steep = (0.9 + 1.5 * R(40 + q)) * max(0.8, sort.high * 1.6);
      faces.set([cos(b) * steep, sin(b) * steep, d * steep], (q + 1) * 3);
    }
    for (let q = 0; q < 2; q++) { const b = R(50 + q) * TAU, steep = (0.35 + 0.4 * R(52 + q)) * max(0.5, sort.high * 1.5); faces.set([cos(b) * steep, sin(b) * steep, high * (1.02 + 0.12 * R(54 + q))], (n + 1 + q) * 3); }
  }
  return { x, y, r, id: R(6), high, c: cos(a), s: sin(a), long: 1 + ((sort.long ?? 1.35) - 1) * R(7), faces };
}
/** Height of a stone at a place, mm; 0 or less beside it. */
function onStone(q: Stone, x: number, y: number): number {
  const dx = x - q.x, dy = y - q.y, a = (dx * q.c + dy * q.s) / q.long, b = dy * q.c - dx * q.s, f = q.faces;
  if (!f) { const d = (a * a + b * b) / (q.r * q.r); return d < 1 ? q.high * (1 - d) ** 0.6 : 0; }
  let h = 99;
  for (let i = 0; i < f.length; i += 3) { const z = f[i + 2] - f[i] * a - f[i + 1] * b; if (z < h) h = z; }
  return h;
}
/** Where a stone may lie: moved clear of a slot, or null; and the piece it speaks for. */
type Fit = ((x: number, y: number, r: number) => number | null) & { where: string };
/**
 * Stones of several sizes, the large ones first, none over another. A stone
 * near a slot moves aside, or is left out where there is no room for it.
 */
function scatter(k: number, sorts: Sort[], fit: Fit, square = 5): (x: number, y: number) => Stone[] {
  // The same piece is asked for again and again, at another height or for another car.
  const name = [k, square, fit.where, JSON.stringify(sorts)].join(), had = thrown.get(name);
  if (had) return had;
  const made = throwStones(k, sorts, fit, square);
  if (thrown.size > 7) thrown.delete(thrown.keys().next().value!);
  thrown.set(name, made);
  return made;
}
const thrown = new Map<string, (x: number, y: number) => Stone[]>();
function throwStones(k: number, sorts: Sort[], fit: Fit, square: number): (x: number, y: number) => Stone[] {
  interface Try { stone: Stone; sort: number; lies?: boolean }
  const cells = sorts.map((s) => s.r * 2.3), tries = sorts.map(() => new Map<number, Try | null>()), most = sorts.map((s) => s.r * 1.3 * (s.long ?? 1.35) + s.r);
  const attempt = (n: number, i: number, j: number): Try | null => {
    const key = (i + 32768) * 65536 + j + 32768, had = tries[n].get(key);
    if (had !== undefined) return had;
    const kk = k + n * 101, s = sorts[n], z = cells[n];
    let made: Try | null = null;
    if (dice(i, j, kk) < s.share) {
      const r = s.r * (0.7 + 0.6 * dice(i, j, kk + 1) ** 1.6), x = (i + dice(i, j, kk + 2)) * z, y = fit(x, (j + dice(i, j, kk + 3)) * z, r);
      if (y !== null) made = { stone: stone(x, y, r, i, j, kk, s), sort: n };
    }
    tries[n].set(key, made);
    return made;
  };
  const around = (n: number, x: number, y: number, d: number, each: (t: Try) => void) => {
    const z = cells[n], reach = d + most[n];
    for (let i = floor((x - reach) / z); i <= floor((x + reach) / z); i++) for (let j = floor((y - reach) / z); j <= floor((y + reach) / z); j++) { const t = attempt(n, i, j); if (t) each(t); }
  };
  const lies = (t: Try): boolean => {
    if (t.lies !== undefined) return t.lies;
    const a = t.stone, room = a.r * sqrt(a.long) * 0.92;
    if (!sorts[t.sort].over)
      for (let n = 0; n <= t.sort; n++) {
        const z = cells[n], reach = room + most[n] * 0.92;
        for (let i = floor((a.x - reach) / z); i <= floor((a.x + reach) / z); i++)
          for (let j = floor((a.y - reach) / z); j <= floor((a.y + reach) / z); j++) {
            const q = attempt(n, i, j);
            if (!q || q === t || (n === t.sort && q.stone.id <= a.id)) continue;
            const b = q.stone, d = room + b.r * sqrt(b.long) * 0.92;
            if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < d * d && lies(q)) return (t.lies = false);
          }
      }
    return (t.lies = true);
  };
  return squares(square, (i, j) => {
    const x = (i + 0.5) * square, y = (j + 0.5) * square, list: Stone[] = [];
    for (let n = 0; n < sorts.length; n++)
      around(n, x, y, square * 0.71, (t) => { const q = t.stone; if (hypot(q.x - x, q.y - y) < q.r * q.long * 1.05 + square * 0.71 && lies(t)) list.push(q); });
    return list;
  });
}
interface Hit { high: number; id: number; r: number; sharp: boolean }
const HIT: Hit = { high: 0, id: 0, r: 0, sharp: false };
/** The highest stone at a place; `high` is 0 beside them all. */
function highestStone(list: Stone[], x: number, y: number, lies?: (q: Stone) => boolean): Hit {
  HIT.high = 0;
  for (let i = 0; i < list.length; i++) { const q = list[i]; if (lies && !(q.lies ??= lies(q))) continue; const h = onStone(q, x, y); if (h > HIT.high) { HIT.high = h; HIT.id = q.id; HIT.r = q.r; HIT.sharp = !!q.faces; } }
  return HIT;
}

// ---- roots and twigs: round, branching, thinner to their ends ----
/** One length of it: from a to b, how thick, how high its middle is over the soil, and how far along it is. */
interface Tube { ax: number; ay: number; bx: number; by: number; ar: number; br: number; az: number; bz: number; from: number; long: number; id: number }
const inSquares = (tubes: Tube[], size: number, room: number) => {
  const kept = new Map<number, Tube[]>(), key = (i: number, j: number) => (i + 32768) * 65536 + j + 32768, none: Tube[] = [];
  for (const t of tubes) {
    const r = max(t.ar, t.br) * room;
    for (let i = floor((min(t.ax, t.bx) - r) / size); i <= floor((max(t.ax, t.bx) + r) / size); i++)
      for (let j = floor((min(t.ay, t.by) - r) / size); j <= floor((max(t.ay, t.by) + r) / size); j++) { const q = key(i, j), list = kept.get(q); if (list) list.push(t); else kept.set(q, [t]); }
  }
  return (x: number, y: number) => kept.get(key(floor(x / size), floor(y / size))) ?? none;
};
interface OnTube { high: number; soil: number; along: number; round: number; r: number; id: number }
const TUBE: OnTube = { high: -9, soil: 0, along: 0, round: 0, r: 0, id: 0 };
/** The highest root at a place, in mm over the soil, and how far the soil is pushed up beside it. */
function highestTube(list: Tube[], x: number, y: number): OnTube {
  TUBE.high = -9; TUBE.soil = 0;
  for (let i = 0; i < list.length; i++) {
    const q = list[i], dx = q.bx - q.ax, dy = q.by - q.ay, l = dx * dx + dy * dy, t = clamp(((x - q.ax) * dx + (y - q.ay) * dy) / l, 0, 1), px = x - q.ax - dx * t, py = y - q.ay - dy * t;
    const d = sqrt(px * px + py * py), r = q.ar + (q.br - q.ar) * t, z = q.az + (q.bz - q.az) * t;
    if (z < -r) continue;
    if (d < r) {
      const h = z + sqrt(r * r - d * d);
      // Where two meet they grow into one another.
      const near = r * 0.25, both = TUBE.high > -8 ? max(0, near - abs(h - TUBE.high)) ** 2 / (4 * near) : 0;
      if (h > TUBE.high) { TUBE.high = h + both; TUBE.along = q.from + t * q.long; TUBE.round = ((px * dy - py * dx) / sqrt(l) / r); TUBE.r = r; TUBE.id = q.id; } else TUBE.high += both;
    }
    const soil = max(0, z + r) * 0.3 * exp(-max(0, d - r * 0.8) / (0.55 * r + 0.3));
    if (soil > TUBE.soil) TUBE.soil = soil;
  }
  return TUBE;
}
function roots(k: number, n: number, thick: number, L: number, half: number, long: number): Tube[] {
  const out: Tube[] = [], way = smooth(k + 3), up = smooth(k + 4), step = max(3, thick * 0.7);
  let made = 0;
  const grow = (x: number, y: number, a: number, r: number, length: number, deep: number, z: number) => {
    const id = made++, R = (i: number) => dice(id, i, k), steps = ceil(length / step);
    let from = 0, h = z, fork = 2 + floor(R(1) * 4);
    for (let i = 0; i < steps; i++) {
      const t = i / steps, q = (i + 1) / steps, ar = r * (1 - 0.8 * t ** 1.3), br = r * (1 - 0.8 * q ** 1.3);
      a += way(id * 7.3 + from / 13, 0.5) * 0.42 + way(id * 3.1 + from / 34, 9.5) * 0.12;
      const X = x + cos(a) * step, Y = y + sin(a) * step;
      // It dives into the soil here and there, and for good at its end.
      const H = br * (0.12 + 0.75 * up(id * 5.7 + from / 24, 0.5)) - br * 1.3 * ramp(0.86, 1, q);
      out.push({ ax: x, ay: y, bx: X, by: Y, ar, br, az: h, bz: H, from, long: step, id });
      if (--fork === 0 && deep < 2 && i < steps - 3 && br > 0.45) {
        const side = R(20 + i) < 0.5 ? 1 : -1;
        grow(X, Y, a + side * (0.45 + 0.5 * R(40 + i)), br * (0.55 + 0.25 * R(60 + i)), (length - from) * (0.45 + 0.4 * R(80 + i)), deep + 1, H);
        a -= side * 0.18; fork = 4 + floor(R(100 + i) * 5);
      }
      x = X; y = Y; h = H; from += step;
    }
  };
  for (let i = 0; i < n; i++) {
    const R = (q: number) => dice(i, q, k + 7), side = (i + (R(0) < 0.25 ? 1 : 0)) & 1 ? 1 : -1, r = (thick / 2) * (i % 3 === 0 ? 1 : 0.4 + 0.4 * R(3));
    grow(-L / 2 + (L * (i + 0.2 + 0.6 * R(1))) / n, side * (half + 6), -side * PI / 2 + (R(2) - 0.5) * 1.3, r, long * (0.75 + 0.5 * R(4)), 0, r * 0.3);
  }
  return out;
}
function twigs(k: number, n: number, thick: number, L: number, half: number): Tube[] {
  const out: Tube[] = [];
  for (let i = 0; i < n; i++) {
    const R = (q: number) => dice(i, q, k), r = thick * (0.7 + 0.6 * R(0)), long = 14 + 22 * R(1);
    let x = ((i + R(2)) / n - 0.5) * L, y = (R(3) - 0.5) * 2 * half, a = R(4) * TAU;
    for (let q = 0; q < 5; q++) {
      const s = long / 5, X = x + cos(a) * s, Y = y + sin(a) * s, ar = r * (1 - q * 0.15);
      out.push({ ax: x, ay: y, bx: X, by: Y, ar, br: ar * 0.85, az: r * 0.4, bz: r * 0.4, from: q * s, long: s, id: i });
      if (q === 1 || q === 3) { const b = a + (R(10 + q) < 0.5 ? 0.8 : -0.8), l = s * (0.7 + 0.8 * R(20 + q)); out.push({ ax: X, ay: Y, bx: X + cos(b) * l, by: Y + sin(b) * l, ar: ar * 0.7, br: ar * 0.4, az: r * 0.3, bz: 0, from: 0, long: l, id: i }); }
      x = X; y = Y; a += (R(5 + q) - 0.5) * 0.7;
    }
  }
  return out;
}

// ---- leaves ----
interface Leaf { x: number; y: number; c: number; s: number; long: number; wide: number; lobes: number; z: number; tilt: number; curl: number; stuff: number }
function leaves(k: number, size: number) {
  const cell = size * 0.62, near = squares(cell, (i, j) => {
    const list: Leaf[] = [];
    for (let q = -2; q < 3; q++) for (let p = -2; p < 3; p++) {
      const R = (n: number) => dice(i + p, j + q, k + n), a = R(0) * TAU, long = size * (0.75 + 0.5 * R(1)), oak = R(2) < 0.4, x = (i + p + R(3)) * cell, y = (j + q + R(4)) * cell;
      if (hypot(x - (i + 0.5) * cell, y - (j + 0.5) * cell) > long / 2 + cell * 0.71) continue;
      const own = R(5);
      list.push({ x, y, c: cos(a), s: sin(a), long: long / 2, wide: long * (oak ? 0.3 : 0.2 + 0.09 * R(6)), lobes: oak ? 3.5 : 0, z: R(7), tilt: (R(8) - 0.5) * 0.25, curl: 0.1 + 0.35 * R(9),
        stuff: shade(own < 0.36 ? OFFROAD_STUFF.leaf : own < 0.62 ? OFFROAD_STUFF.rust : own < 0.9 ? OFFROAD_STUFF.ochre : OFFROAD_STUFF.fresh, R(10)) });
    }
    return list.sort((a, b) => b.z - a.z);
  });
  const out = { high: 0, vein: 0, stuff: 0 };
  /** The upper leaf at a place: how high it lies, 0 to about 1.3, how far its veins stand out, and its colour. */
  return (x: number, y: number) => {
    out.high = 0; out.vein = 0; out.stuff = 0;
    for (const q of near(x, y)) {
      const dx = x - q.x, dy = y - q.y, a = (dx * q.c + dy * q.s) / q.long, b = dy * q.c - dx * q.s;
      if (abs(a) >= 1) {
        // Its stalk.
        if (a > -1.45 && a < 0 && abs(b) < 0.3) { out.high = q.z * 0.8 + 0.25; out.stuff = q.stuff; return out; }
        continue;
      }
      const w = q.wide * (1 - abs(a) ** 2.2) ** 0.75 * (1 + 0.12 * a) * (q.lobes ? 0.78 + 0.24 * cos(a * q.lobes * PI) : 1), d = abs(b) / max(0.01, w);
      if (d >= 1) continue;
      const rib = max(0, 1 - abs(b) / 0.35), side = max(0, 1 - abs(((a * q.long + abs(b) * 0.9) / 1.15 + 50) % 1 - 0.5) * 4.5) * (1 - rib) * 0.55;
      out.high = q.z * 0.8 + 0.2 + q.tilt * b / q.wide + q.curl * d * d; out.vein = max(rib, side); out.stuff = q.stuff;
      return out;
    }
    return out;
  };
}

// ---- wheels ----
const TYRE = 5.6;
/** The print of a tyre, 0 to 1 deep: blocks in a chevron, those on the left half a step on from those on the right. */
export function tread(s: number, t: number, step: number) {
  const a = abs(t);
  if (a > TYRE) return 0;
  const box = (x: number, share: number) => { const q = x - floor(x), d = min(q, share - q); return d <= 0 ? 0 : min(1, (d * step) / 0.4); };
  const inner = min(ease((a - 0.25) / 0.4), ease((3.2 - a) / 0.4)) * box((s + a * 0.9) / step + (t > 0 ? 0.5 : 0), 0.62);
  const outer = min(ease((a - 3.4) / 0.4), ease((TYRE - a) / 0.5)) * box((s + a * 0.35) / step + (t > 0 ? 0.2 : 0.7), 0.6);
  return max(inner, outer);
}

/** A tuft of grass: blades from one place. */
export const tuft = (dx: number, dy: number, r: number, turn: number) => {
  const d = hypot(dx, dy) / r;
  if (d >= 1) return 0;
  const a = atan2(dy, dx) + turn, blade = 0.5 + 0.5 * cos(a * 11 + 2.2 * sin(a * 3 + turn * 5) + d * 1.4);
  return (1 - d) ** 0.55 * (d < 0.25 ? 1 : 0.35 + 0.65 * blade) * (d > 0.55 + 0.45 * blade ? 0 : 1);
};

interface Clump { x: number; y: number; r: number; a: number }
/** Tufts of grass here and there; `at` moves one aside or leaves it out. */
const clumps = (size: number, share: number, r: number, k: number, at: (x: number, y: number, r: number) => number | null) => {
  const one = (i: number, j: number): Clump[] => {
    if (dice(i, j, k) >= share) return [];
    const x = (i + dice(i, j, k + 1)) * size, z = r * (1 + 0.8 * dice(i, j, k + 2)), y = at(x, (j + dice(i, j, k + 3)) * size, z);
    return y === null ? [] : [{ x, y, r: z, a: dice(i, j, k + 4) * 9 }];
  };
  return squares(size, (i, j) => [-1, 0, 1].flatMap((p) => [-1, 0, 1].flatMap((q) => one(i + p, j + q))));
};

/** The natural grounds of a piece. `body` is how high the ground gets over its skin, `middle` the middle of a patch along the road. */
export function groundShapes(o: OffroadSettings, site: OffroadSite, body: number, grain: number, middle: number): ((at: Spot) => Shape) | null {
  const type = o.offroadType, kind = o.offroadKind, k = o.offroadSeed * 17 + 1000, rough = o.offroadRough / 100, G = rough * 1.2, size = o.offroadSize, wave = o.offroadWave;
  const { length: L, half, radius } = site, clear = site.gutter + o.offroadFree, B = max(0.5, body - grain), differ = (o.offroadDiff / 100) * (radius ? 0.5 : 1);
  if (!['dunes', 'rocky', 'sandy', 'wood', 'path', 'snow', 'mud'].includes(kind) && !['crest', 'ford', 'pool'].includes(type)) return null;
  const n1 = smooth(k), n2 = smooth(k + 1), n3 = smooth(k + 2), S = OFFROAD_STUFF;
  /** The long hills under it all; left and right of a slot they can differ. */
  const hill = (s: number, v: number, turn: number) => 0.5 - 0.5 * cos(TAU * (s / wave + n1(s / 75 + 9, v / 55 + 3) * 0.32 + turn * differ * 0.5));
  /** Broken small: grit, crumbs. */
  const grit = (x: number, y: number) => 0.5 + 0.32 * n2(x / 1.7, y / 1.7) + 0.24 * n3(x / 0.8, y / 0.8);
  /** 0 at the joints: what wanders is in its place there, so that the next piece goes on with it. */
  const calm = (s: number) => ease((L / 2 - abs(s)) / 24);
  const wander = (s: number, strip: number) => calm(s) * (n1(s / 38, strip * 5.3 + 0.5) * 1.5 + n2(s / 13, strip * 3.7 + 0.5) * 0.4);
  const place = (x: number, y: number, r: number) => {
    const lanes = site.lanes(clamp(radius ? x / (1 + y / radius) : x, -L / 2, L / 2) + middle);
    for (const lane of lanes) {
      // As long as the longest side of a turned one.
      const d = y - lane, room = clear + r * 1.25, short = room - abs(d);
      if (short <= 0) continue;
      if (short > r) return null;
      const at = lane + (d > 0 ? 1 : -1) * room;
      return lanes.some((q) => abs(at - q) < room - 0.01) ? null : at;
    }
    return y;
  };
  const fit: Fit = Object.assign(place, { where: JSON.stringify([type, o.offroadTrack, L, half, radius, clear, middle, [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((q) => site.lanes(q * L + middle))]) }), free: Fit = Object.assign((_: number, y: number) => y, { where: '' });
  /** The wheel track at any place, for what lies there with its middle: how far from its middle. */
  const besideTrack = (e: number, v: number) => {
    const s = radius ? e / (1 + v / radius) : e, lanes = [...site.lanes(clamp(s, -L / 2, L / 2) + middle)].sort((a, b) => a - b);
    let u = Infinity, strip = 0;
    for (const lane of lanes) { if (v > lane) strip++; u = min(u, abs(v - lane)); }
    return abs(u - o.offroadTrack / 2 + wander(s, strip));
  };

  switch (kind) {
    // ---- sand ----
    case 'dunes': case 'sandy': {
      const small = ripples(k + 20, type === 'ripples' ? 5.2 : 4.2, 0.55, 0.34), pebbles = scatter(k + 40, [{ r: 1.4, share: 0.012, high: 0.7, sharp: 0.6 }, { r: 0.7, share: 0.018, high: 0.8, sharp: 0.4 }], fit);
      const lumps = plates(k + 50, 0.9), step = 4.1;
      /** Sand with its ripples `much` high, and a pebble here and there. */
      const sand = (w: number, e: number, v: number, much: number): Shape => {
        const h = highestStone(pebbles(e, v), e, v);
        if (h.high > 0) return [w, min(G * 1.1, h.high * 0.9 + 0.1), h.id < 0.4 ? shade(S.stone, 0.3 + h.id) : h.id - 0.4];
        const t = much > 0.02 ? mix(0.4, sandWave(small(e, v)), clearWave) : 0;
        return [w, G * (much * t * 0.86 + 0.14 * grit(e, v)), 0.15 + 0.75 * t * much + 0.1 * n1(e / 21, v / 17)];
      };
      if (kind === 'dunes')
        return ({ s, v, e, turn }) => {
          // Ripples are higher on one side and lower on another, as the wind has it.
          const gust = clamp(0.75 + 0.6 * n2(e / 37, v / 26), 0.25, 1);
          if (type === 'road') {
            // A track of sand: packed in the middle, blown over here and there.
            return sand(0.35, e, v, 0.7 + 0.3 * gust);
          }
          if (type === 'whoops') return sand(0.5 - 0.5 * cos(TAU * (s / wave + turn * differ * 0.5)), e, v, gust * 0.8);
          if (type === 'steep') {
            const q = s / wave + 0.24 * n1(s / 85, v / 40) + turn * differ * 0.5 + 0.5, x = q - floor(q), lee = x > 0.7;
            if (!lee) { const a = x / 0.7; return sand(a * a * (1.9 - 0.9 * a), e, v, gust * ramp(0, 0.12, x)); }
            // The steep side: smooth, with tongues of sand that slid down.
            const a = (1 - x) / 0.3, slide = abs(n2(v / 5.5, floor(q) * 7 + 0.5)) ;
            return [ease(a) * 0.6 + a * 0.4, G * (0.45 * ramp(0.06, 0.5, slide) * ramp(0, 0.3, a) + 0.4 * ramp(0.9, 1, a) + 0.12 * grit(e, v)), 0.05 + 0.3 * slide];
          }
          // Long dunes whose crest wanders, sharp on top, with a hollow side.
          const h = hill(s, v, turn), crest = h ** 1.15 * (0.78 + 0.22 * n3(s / 80 + 4, v / 60));
          return sand(clamp(crest + 0.05 * (1 - abs(n2(e / 24, v / 34))) * h, 0, 1), e, v, gust);
        };
      if (type === 'ruts')
        return ({ s, v, e, u, turn, strip }) => {
          const t = u - o.offroadTrack / 2 + wander(s, strip), a = abs(t), h = 0.62 + 0.34 * hill(s, v, turn), ragged = n2(e / 4.5, v / 4.5) * 0.9 + n3(e / 1.8, v / 1.8) * 0.4;
          const track = ramp(7.4, 4.9, a + ragged * 0.6), p = lumps(e / 2.6 + 0.3 * n3(e / 3, v / 3), v / 2.6);
          if (track > 0.55) {
            const print = tread(s, t, step);
            return [h - 0.42 * track, G * (0.95 - 0.8 * print + 0.05 * grit(e, v)), 0.08 + 0.35 * (1 - print)];
          }
          // The sand pushed out of it, broken into clods that rolled down.
          const edge = exp(-(((a - 8.3) / 2) ** 2)) * (0.75 + 0.6 * n1(e / 9, v / 9)), clod = p.me.id > 0.45 ? ease(p.edge * 3.2) * p.me.id : 0;
          if (edge > 0.22) return [h - 0.42 * track + 0.2 * edge, G * (0.25 + 0.75 * clod * edge), 0.35 + 0.5 * clod];
          return sand(h - 0.42 * track, e, v, 0.75 * ramp(9, 13, a));
        };
      if (type === 'drift') {
        // Tongues of blown sand over hard, scoured ground.
        const ground = plates(k + 60, 0.95);
        return ({ s, v, e, turn }) => {
          const h = hill(s, v, turn), x = s / wave * 2.1 + 0.55 * n1(s / 70, v / 21) + 0.5 * n2(v / 30, 3.5), q = x - floor(x), own = floor(x), high = clamp(0.62 + 0.75 * n3(own * 3.7 + 0.5, v / 24 + own * 1.9), 0, 1);
          const rise = q < 0.74 ? (q / 0.74) ** 1.5 : ease((1 - q) / 0.26), d = rise * high;
          if (d < 0.07) {
            const c = ground(e / 9 + 0.2 * n3(e / 5, v / 5), v / 7), crack = c.edge * 8 < 0.3 && c.me.id + c.next.id > 0.9, w = h * 0.3 + 0.55 * d, z = highestStone(pebbles(e, v), e, v);
            return z.high > 0 ? [w, min(G * 1.1, z.high), shade(S.stone, z.id)] : [w, crack ? 0 : G * (0.35 + 0.3 * grit(e, v)), crack ? shade(S.soil, 0.95) : 0.05 + 0.2 * c.me.id];
          }
          return q < 0.74 ? sand(h * 0.3 + 0.7 * d, e, v, 0.95 * ramp(0.05, 0.3, d)) : [h * 0.3 + 0.7 * d, G * (0.3 * ramp(0.1, 0.5, abs(n2(v / 4, own + 0.5))) + 0.1 * grit(e, v)), 0.05];
        };
      }
      return ({ s, v, e, turn }) => sand(0.3 + 0.7 * hill(s, v, turn), e, v, clamp(0.9 + 0.4 * n2(e / 37, v / 26), 0.5, 1));
    }

    // ---- rock ----
    case 'rocky': {
      const chips = plates(k + 20, 0.95), rubble = scatter(k + 30, [{ r: 1.5, share: 0.5, high: 0.75, sharp: 0.9 }, { r: 0.75, share: 0.6, high: 0.8, sharp: 0.7 }], fit);
      /** A broken face: small flats at odd angles, with grit. */
      const broken = (x: number, y: number, fine: number) => {
        const c = chips(x / fine + 0.35 * n2(x / 5, y / 5), y / fine);
        return clamp(0.5 + (c.dx * c.me.tx + c.dy * c.me.ty) * 1.1 + (c.me.id - 0.5) * 0.28 + 0.16 * n3(x / 0.9, y / 0.9) + 0.14 * n2(x / 2.1, y / 2.1), 0, 1);
      };
      /** Soil between the stones, with rubble in it. */
      const soil = (w: number, x: number, y: number, moss: number): Shape => {
        const h = highestStone(rubble(x, y), x, y);
        if (h.high > 0.05) return [w, min(G, h.high * 0.9), shade(S.stone, 0.15 + 0.6 * h.id)];
        return [w, G * 0.45 * grit(x, y), moss > 0.42 ? shade(S.moss, 0.3 + 0.5 * grit(x, y)) : shade(S.soil, 0.2 + 0.6 * grit(x, y))];
      };
      if (type === 'stones') {
        const stones = scatter(k + 60, [
          { r: size * 0.5, share: 0.62, high: 0.42, sharp: 0.85 }, { r: size * 0.3, share: 0.75, high: 0.5, sharp: 0.75 }, { r: size * 0.17, share: 0.8, high: 0.6, sharp: 0.75 }, { r: max(0.7, size * 0.075), share: 0.85, high: 0.65, sharp: 0.6 },
        ], fit), tall = size * 0.5 * 0.42 * 1.3;
        return ({ s, v, e, turn }) => {
          const x = e + 0.35 * n2(e / 2.4, v / 2.4), y = v + 0.35 * n3(e / 2.4, v / 2.4), h = highestStone(stones(x, y), x, y), low = 0.26 * hill(s, v, turn), damp = n1(e / 14 + 30, v / 14);
          if (h.high <= 0.02) {
            const w = low + 0.03 * n2(e / 6, v / 6);
            return [w, G * (0.75 * grit(e, v)), damp > 0.42 ? shade(S.moss, 0.2 + 0.6 * grit(e, v)) : shade(S.soil, 0.15 + 0.7 * grit(e, v))];
          }
          const big = clamp(h.r / (size * 0.4), 0, 1), id = h.id, up = h.high / tall, own = h.sharp ? broken(x, y, 3.4) : 0.1 + 0.45 * grit(x, y) + 0.3 * broken(x, y, 5);
          // The soil lies against its foot.
          const moss = damp > 0.3 && up < 0.42 + 0.35 * n3(x / 2, y / 2) && big > 0.5;
          return [low + 0.74 * min(1, up), G * (1.25 * own) * (0.45 + 0.5 * big) * min(1, h.high * 2), moss ? shade(S.moss, 0.3 + 0.5 * own) : shade(S.stone, 0.1 + 0.55 * id + 0.35 * own)];
        };
      }
      if (type === 'slabs') {
        const slab = plates(k + 70, 0.75), wide = size * 1.55;
        return ({ s, v, e, turn }) => {
          const jx = 0.9 * n2(e / 5.5, v / 5.5) + 0.35 * n3(e / 1.7, v / 1.7), jy = 0.9 * n3(e / 5.5 + 7, v / 5.5) + 0.35 * n2(e / 1.7 + 7, v / 1.7), x = e + jx, y = v + jy;
          const c = slab(x / wide, y / (wide * 0.72)), id = c.me.id, dx = c.dx * wide, dy = c.dy * wide * 0.72, R = (n: number) => { const q = id * (97.3 + n * 13.7); return q - floor(q); };
          let edge = c.edge * wide * 0.8, level = 0.46 * R(1) + 0.24 * hill(s, v, turn) + 0.055 * (dx * c.me.tx + dy * c.me.ty);
          // Some broke in two, and the halves settled apart.
          const a = R(2) * PI, line = dx * cos(a) + dy * sin(a) + (R(3) - 0.5) * size * 0.4 + jx * 0.6;
          let half2 = 0;
          if (R(4) < 0.6) { half2 = line > 0 ? 1 : 0; edge = min(edge, abs(line) + 0.45); if (half2) level += 0.13 * (R(5) - 0.35) + 0.012 * (dx * c.me.ty - dy * c.me.tx); }
          const gap = 0.75 + 0.5 * n1(e / 8, v / 8);
          if (edge < gap) return soil(0.06 + 0.1 * hill(s, v, turn), e, v, n1(e / 13 + 30, v / 13));
          // Its top layers came off along an edge: low steps that follow the grain of the stone.
          const b = R(6) * TAU, off = dx * cos(b) + dy * sin(b) + 1.6 * n1(e / 6, v / 6) - size * (0.12 + 0.3 * R(7)), flake = R(8) < 0.75 ? ramp(0, 0.45, off) * 0.55 + ramp(0, 0.45, off - 2.6 - 2 * R(9)) * 0.5 : 0;
          const chip = ramp(gap, gap + 0.5, edge) * 0.55 + 0.45 * ramp(gap, gap + 0.8 + 2.4 * max(0, n2(e / 3.2 + 20, v / 3.2)), edge), face = broken(e, v, 4.2);
          return [clamp(mix(0.12, 0.2 + level, chip) - (flake * chip) / B * 0.9, 0, 1.2), G * (0.04 + 0.95 * face) * chip, shade(S.stone, 0.08 + 0.5 * R(10) + 0.12 * half2 + 0.3 * face - 0.12 * flake)];
        };
      }
      // Bedrock: great tilted blocks that all lie the same way, their flanks in layers, cracked through, with rubble in the hollows.
      const way = (dice(1, 2, k) - 0.5) * 1.1 + 0.5, blocks = scatter(k + 80, [
        { r: size * 0.95, share: 1, high: 0.24, sharp: 1, long: 2.2, over: true, way, dip: 0.18 }, { r: size * 0.55, share: 0.75, high: 0.3, sharp: 1, long: 2, over: true, way, dip: 0.24 }, { r: size * 0.28, share: 0.5, high: 0.5, sharp: 1, long: 1.7, over: true, way, dip: 0.25 },
      ], free, 6), joints = plates(k + 90, 0.7), tall = size * 0.95 * 0.31, cw = cos(way), sw = sin(way), bed = max(0.12, 0.55 / B);
      return ({ s, v, e, turn }) => {
        const jx = 1.1 * n2(e / 6.5, v / 6.5) + 0.35 * n3(e / 1.9, v / 1.9), jy = 1.1 * n3(e / 6.5 + 7, v / 6.5) + 0.35 * n2(e / 1.9 + 7, v / 1.9), x = e + jx, y = v + jy;
        const h = highestStone(blocks(x, y), x, y), up = h.high / tall, id = h.id, big = 0.22 * hill(s, v, turn);
        if (up < 0.1) return soil(big + 0.04, e, v, n1(e / 13 + 30, v / 13));
        // Layers: each a ledge with a broken edge.
        const q = (up + 0.05 * n1(e / 9, v / 9) + 0.022 * n2(e / 2.6 + 3, v / 2.6) + 0.012 * n3(e / 1.1, v / 1.1)) / bed, i = floor(q), f = q - i, ledge = (i + ramp(0.84, 0.94, f) * 0.85 + f * 0.15) * bed;
        // Cracks along and across the grain of the rock; not every one has opened.
        const a = x * cw + y * sw, b = y * cw - x * sw, c = joints(a / (size * 1.25), b / (size * 0.62)), wide = c.edge * size * 0.7, open = (c.me.id + c.next.id) % 1, crack = open > 0.42 ? ramp(0.12, 0.2 + 0.55 * open, wide + 0.25 * n1(e / 6, v / 6)) : 1;
        const face = broken(e, v, 3.6), layer = 0.5 + 0.5 * sin(b * 2.6 + 3 * n1(a / 12, b / 4) + id * 9), w = big + 0.78 * min(1.05, mix(up, ledge, 0.9)) + 0.05 * (c.me.id - 0.5);
        return [w - ((1 - crack) * min(0.9, B * 0.3)) / B, G * crack * (0.1 + 0.55 * face + 0.2 * layer), crack < 0.25 ? shade(S.soil, 0.1) : shade(S.stone, 0.1 + 0.3 * id + 0.2 * c.me.id + 0.35 * face + 0.1 * layer - (f > 0.8 ? 0.2 : 0))];
      };
    }

    // ---- under the trees ----
    case 'wood': {
      if (type === 'leaves') {
        const leaf = leaves(k + 20, 5.6), at = inSquares(twigs(k + 30, ceil((o.offroadCount * L) / 75), clamp(size / 8, 0.45, 2), L + 20, half + 20), 5, 1.2);
        return ({ s, v, e, turn }) => {
          const h = hill(s, v, turn), q = leaf(e, v), twig = highestTube(at(e, v), e, v), z = q.high * min(0.75, B * 0.25);
          if (twig.high > 0.05 && twig.high + 0.35 > z - 0.2) return [(0.72 * h * (B - 1.4) + 0.55 + min(1, twig.high + 0.3)) / B, G * 0.3 * (0.5 + 0.5 * n3(twig.along / 2.5, twig.round * 2)), shade(S.bark, 0.3 + 0.4 * ((twig.id * 0.37) % 1) + 0.2 * twig.round)];
          if (!q.stuff) return [(0.72 * h * (B - 1.4)) / B, G * 0.3 * grit(e, v), shade(S.soil, 0.4 * grit(e, v))];
          return [(0.72 * h * (B - 1.4) + z) / B, G * (0.1 + 0.7 * q.vein), q.stuff + 0.12 * (q.vein - 0.5) * (q.stuff % 1 > 0.2 && q.stuff % 1 < 0.8 ? 1 : 0)];
        };
      }
      const list = roots(k + 40, o.offroadCount, size, L + 10, half, half * 2.1), at = inSquares(list, 6, 2.4), leaf = leaves(k + 50, 4.6), litter = scatter(k + 60, [{ r: 1.5, share: 0.06, high: 0.7, sharp: 0.6 }, { r: 0.7, share: 0.08, high: 0.8, sharp: 0.5 }], fit);
      const tall = (size / 2) * 1.3;
      return ({ s, v, e, turn }) => {
        const x = e + 0.25 * n2(e / 3, v / 3), y = v + 0.25 * n3(e / 3, v / 3), t = highestTube(at(x, y), x, y), low = 0.3 * hill(s, v, turn) + 0.035 * n1(e / 7, v / 7), over = t.high / tall, soil = t.soil / tall;
        if (over > soil * 0.8 && over > 0.01) {
          // Bark: long ridges that split and join, and rings where it is knobbly.
          const a = t.along, r = Math.asin(clamp(t.round, -1, 1)) * t.r, ridge = 1 - abs(n2(a / 5.5 + t.id * 3.1, r / 0.75 + t.id)) * 1.7, knob = max(0, n3(a / 4.5, t.id * 2.3 + 0.5));
          return [low + 0.7 * min(1, over), G * (0.12 + 0.5 * clamp(ridge, 0, 1) + 0.25 * knob) * min(1, t.r / 0.9), shade(S.bark, 0.15 + 0.55 * clamp(ridge, 0, 1) + 0.25 * (1 - abs(t.round)))];
        }
        const w = low + 0.7 * soil, z = highestStone(litter(e, v), e, v), moss = n1(e / 11 + 20, v / 11) + 0.35 * (soil > 0.05 ? 1 : 0);
        if (z.high > 0) return [w, min(G, z.high * 0.9), shade(S.stone, 0.4 * z.id)];
        if (moss > 0.36) return [w, G * (0.35 + 0.45 * abs(n3(e / 1.1, v / 1.1) + 0.5 * n2(e / 0.7, v / 0.7))), shade(S.moss, 0.25 + 0.6 * grit(e, v))];
        const q = n2(e / 16 + 9, v / 16) > -0.12 ? leaf(e, v) : null;
        // Of the leaves only the upper ones lie on the soil.
        if (q && q.stuff && q.high > 0.72) return [w, G * (0.35 + 0.3 * (q.high - 0.7) + 0.25 * q.vein), q.stuff];
        const needle = 1 - min(1, abs(n3(e / 0.7 + v / 5, v / 4.2 - e / 9)) * 3.2);
        return [w, G * (0.35 * grit(e, v) + 0.12 * needle), 0.1 + 0.35 * grit(e, v) + 0.25 * needle];
      };
    }

    // ---- gravel ----
    case 'path': {
      const r = size / 2, gravel = scatter(k + 20, [{ r: r * 0.85, share: 0.22, high: 0.62, sharp: 0.8 }, { r: r * 0.45, share: 0.62, high: 0.7, sharp: 0.75 }, { r: max(0.55, r * 0.24), share: 0.85, high: 0.8, sharp: 0.6 }], fit, 4);
      const packed = scatter(k + 30, [{ r: 0.95, share: 0.5, high: 0.4, sharp: 0.6 }, { r: 0.55, share: 0.75, high: 0.5, sharp: 0.4 }], fit, 4);
      const inTrack = (e: number, v: number) => ramp(8.6, 5.4, besideTrack(e, v) + n2(e / 5, v / 5) * 1.1 + n3(e / 2, v / 2) * 0.5) > 0.5, tufts = clumps(9, 0.4, 2.2, k + 40, (e, v, z) => (besideTrack(e, v) < 8 ? null : fit(e, v, z)));
      const holes = type === 'holes' ? scatter(k + 50, [{ r: 8.2, share: 0.7, high: 0.3, sharp: 0, long: 1.35 }, { r: 4.4, share: 0.4, high: 0.3, sharp: 0, long: 1.3 }], fit, 8) : null;
      const inHole = (e: number, v: number) => {
        let d = 9;
        if (holes) for (const q of holes(e, v)) { const dx = e - q.x, dy = v - q.y; d = min(d, hypot((dx * q.c + dy * q.s) / q.long, dy * q.c - dx * q.s) / q.r); }
        return d + 0.14 * n2(e / 4, v / 4) + 0.08 * n3(e / 1.6, v / 1.6);
      };
      const crestOf = (s: number, v: number) => 0.5 + 0.5 * cos(TAU * (s / 15 + 0.09 * n1(v / 7, s / 40) + 0.03 * n2(v / 2.5, s / 9)));
      const loose = (q: Stone) => !inTrack(q.x, q.y) || (type === 'wash' && crestOf(q.x, q.y) < 0.25 && q.r < 1.6) || inHole(q.x, q.y) < 0.9, firm = (q: Stone) => inTrack(q.x, q.y) && inHole(q.x, q.y) > 1 && (type !== 'wash' || q.id < 0.25);
      return ({ s, v, e, u, turn, strip }) => {
        const t = u - o.offroadTrack / 2 + wander(s, strip), a = abs(t), ragged = n2(e / 5, v / 5) * 1.1 + n3(e / 2, v / 2) * 0.5, track = ramp(8.6, 5.4, a + ragged), h = hill(s, v, turn);
        let c = 0.5, w = (1 - 0.46 * track) * (0.68 + 0.32 * h) + 0.07 * exp(-(((a - 9) / 2.2) ** 2));
        if (type === 'wash') {
          // Ridges across the wheel tracks, their crests a little crooked, with the loose stones in the dips.
          c = crestOf(s, v);
          w = (1 - 0.62 * track) * (0.62 + 0.25 * h) + track * 0.5 * (c * c * 0.4 + c * 0.6) + 0.05 * exp(-(((a - 9) / 2.2) ** 2));
        }
        if (holes) {
          const d = inHole(e, v);
          if (d < 1) {
            // A broken rim, a stony bottom, and water in the deepest.
            const deep = ramp(1, 0.72, d) * 0.6 + 0.4 * ramp(1, 0.2, d), z = highestStone(gravel(e, v), e, v, loose), W = w - 0.4 * deep;
            if (d < 0.6 && n1(e / 30 + 5, v / 30) > -0.05 && z.high < 0.7) return [W, 0.03, shade(S.puddle, 0.5 + 0.4 * n1(e / 6, v / 6))];
            return z.high > 0 ? [W, min(G, z.high * 0.8), 0.25 + 0.5 * z.id] : [W, G * 0.35 * grit(e, v), shade(S.soil, 0.45 + 0.5 * grit(e, v))];
          }
          w += 0.05 * ramp(1.35, 1, d);
        }
        const z = highestStone(gravel(e, v), e, v, loose), stone = z.high, id = z.id;
        for (const q of tufts(e, v)) { const b = tuft(e - q.x, v - q.y, q.r, q.a); if (b > 0) return [w + 0.1 * b, G * (0.3 + 0.7 * b), shade(S.blade, 0.1 + 0.8 * b)]; }
        if (stone > 0) return [w, min(G, stone * 0.85 + 0.05), 0.4 + 0.6 * id];
        const f = highestStone(packed(e, v), e, v, firm);
        if (f.high > 0) return [w, min(G, 0.15 * G + f.high * 0.9), 0.35 + 0.45 * f.id];
        if (track > 0.5) return [w, G * (0.08 + 0.3 * grit(e, v)), 0.05 + 0.25 * (0.2 + 1.6 * c) * grit(e, v)];
        return [w, G * 0.35 * grit(e, v), 0.3 * grit(e, v)];
      };
    }

    // ---- snow and ice ----
    case 'snow': {
      if (type === 'ice') {
        const sheet = plates(k + 20, 0.9), hair = plates(k + 30, 0.95), fine = plates(k + 40, 0.95);
        return ({ s, v, e, turn }) => {
          const h = hill(s, v, turn), jx = 0.8 * n2(e / 7, v / 7) + 0.25 * n3(e / 1.6, v / 1.6), jy = 0.8 * n3(e / 7 + 5, v / 7) + 0.25 * n2(e / 1.6 + 5, v / 1.6), drift = n1(e / 30 + 5, v / 22) + 0.35 * n2(e / 9, v / 9) + 0.08 * n3(e / 2.4, v / 2.4);
          // Snow blown over it, in soft low heaps.
          if (drift > 0.2) { const up = ramp(0.2, 0.55, drift); return [0.5 + 0.12 * h + 0.38 * up, G * (0.1 + 0.3 * (0.5 + 0.5 * n2(e / 3.5, v / 6)) + 0.1 * grit(e, v)), 0.12 * (1 - up)]; }
          const c = sheet((e + jx) / 25, (v + jy) / 21), id = c.me.id, edge = c.edge * 23, push = (id + c.next.id) % 1, w = 0.36 + 0.16 * h + 0.16 * id + 0.01 * (c.dx * c.me.tx + c.dy * c.me.ty) * 23;
          if (edge < 0.42) return [w - 0.2, 0, shade(S.deep, 0.1)];
          // Where the plates press together their edges broke up.
          const ridge = push > 0.55 ? ramp(3.4, 0.6, edge) : 0;
          if (ridge > 0.05) { const f = fine(e / 2.6, v / 2.6); return [w + ridge * (0.1 + 0.14 * f.me.id), G * (0.2 + 0.6 * ridge * clamp(0.5 + f.dx * f.me.tx * 2 + f.dy * f.me.ty * 2, 0, 1)), 0.25 + 0.5 * f.me.id]; }
          const q = hair((e + jx * 1.5) / 9.5, (v + jy * 1.5) / 8), thin = q.edge * 9 < 0.24 && (q.me.id + q.next.id) % 1 > 0.35, cloud = n2(e / 5, v / 5);
          if (thin) return [w, 0, 0.1];
          return [w, G * (0.58 + 0.1 * cloud), shade(S.ice, clamp(0.45 + 0.35 * cloud + 0.3 * (q.me.id - 0.5), 0.05, 0.95))];
        };
      }
      const crust = ripples(k + 50, 6.5, 0.8, 0.5), clods = plates(k + 60, 0.95);
      /** Snow that lay down softly, with the marks of the wind in it. */
      const soft = (w: number, e: number, v: number, wind: number): Shape => {
        const t = wind > 0.02 ? crust(e + v * 0.35, v) : 0, up = wind > 0.02 ? mix(0.3, t < 0.8 ? (t / 0.8) ** 1.6 : (1 - t) / 0.2, clearWave) : 0;
        return [w, G * (wind * 0.7 * up + 0.22 * (0.5 + 0.5 * n2(e / 4, v / 4)) + 0.1 * grit(e, v)), 0.12 * (1 - up) * wind + 0.05 * grit(e, v)];
      };
      if (type === 'drifts')
        return ({ s, v, e, turn }) => {
          const h = hill(s, v, turn), x = (s / wave) * 2 + 0.5 * n1(s / 60, v / 26) + 0.35 * n2(v / 38, 7.5) + turn * differ * 0.3, i = floor(x), q = x - i, high = clamp(0.7 + 0.6 * n3(i * 5.1 + 0.5, v / 28), 0.12, 1);
          // A long back, a crest that hangs over a little, and a hollow behind it.
          const rise = q < 0.72 ? ease(q / 0.72) ** 1.25 : 1 - ramp(0.72, 0.9, q) * 1.06 + 0.06 * ramp(0.88, 1, q);
          return soft(0.24 * h + 0.76 * clamp(rise, 0, 1) * high, e, v, q < 0.72 ? clamp(0.8 + n2(e / 26, v / 20), 0.2, 1) * ramp(0.02, 0.3, q) : 0);
        };
      return ({ s, v, e, u, turn, strip }) => {
        const t = u - o.offroadTrack / 2 + wander(s, strip), a = abs(t), ragged = n2(e / 3.8, v / 3.8) * 0.5 + n3(e / 1.5, v / 1.5) * 0.25, track = ramp(6.6, 5.2, a + ragged), h = 0.68 + 0.26 * hill(s, v, turn);
        if (track > 0.5) { const print = tread(s, t, 3.9); return [h - 0.44 * track, G * (0.95 - 0.85 * print), 0.3 + 0.55 * print]; }
        // Pressed out beside the wheel: crumbs and small blocks.
        const edge = exp(-(((a - 7.8) / 1.7) ** 2)) * (0.7 + 0.5 * n1(e / 8, v / 8)), c = clods(e / 2.4, v / 2.4), w = h - 0.44 * track + 0.17 * edge;
        if (edge > 0.25 && c.me.id > 0.35) return [w, G * (0.2 + 0.8 * edge * ease(c.edge * 3.5) * c.me.id), 0.2 * (1 - ease(c.edge * 3.5))];
        return soft(w, e, v, 0.8 * ramp(8.5, 13, a) * clamp(0.4 + n1(e / 24, v / 20), 0, 1));
      };
    }

    // ---- mud ----
    case 'mud': {
      if (type === 'dry') {
        const large = plates(k + 30, 0.85), small = plates(k + 40, 0.9);
        return ({ s, v, e, turn }) => {
          const jx = 0.7 * n2(e / 5, v / 5) + 0.25 * n3(e / 1.5, v / 1.5), jy = 0.7 * n3(e / 5 + 5, v / 5) + 0.25 * n2(e / 1.5 + 5, v / 1.5), h = hill(s, v, turn), c = large((e + jx) / size, (v + jy) / size), edge = c.edge * size, id = c.me.id, wide = 0.45 + 0.3 * ((id + c.next.id) % 1);
          if (edge < wide) return [0.03, G * 0.25 * grit(e, v), shade(S.wet, 0.15 * grit(e, v))];
          // The skin of each plate dried first and curled up at its edge; smaller cracks go only part of the way.
          const curl = exp(-(edge - wide) / (size * 0.11)), side = ramp(wide, wide + 0.55, edge), q = small((e + jx) / (size * 0.42), (v + jy) / (size * 0.42)), thin = q.edge * size * 0.42, part = (q.me.id + q.next.id) % 1 > 0.45 ? ramp(0.45, 0.12, thin) : 0;
          const w = 0.44 + 0.2 * h + 0.1 * id + 0.2 * curl + 0.015 * (c.dx * c.me.tx + c.dy * c.me.ty) * size, face = 0.5 + 0.5 * n2(e / 2.6, v / 2.6);
          return [mix(0.08, w, side) - (part * min(0.55, B * 0.2)) / B, G * (1 - part) * side * (0.3 + 0.25 * face + 0.15 * grit(e, v) + 0.25 * (n1(e / 1.6 + 50, v / 1.6) < -0.52 ? 0 : 1)), part > 0.5 ? 0 : 0.2 + 0.35 * id + 0.35 * curl + 0.15 * face];
        };
      }
      /** Wet soil that was churned up. */
      const churned = (w: number, e: number, v: number, much: number): Shape => {
        // Rounded lumps with creases between them.
        const lump = (0.62 * sqrt(min(1, 1.6 * abs(n2(e / 3.3, v / 3.3) - 0.17))) + 0.38 * sqrt(min(1, 1.6 * abs(n3(e / 1.6, v / 1.6) + 0.14)))) * clamp(much + 0.45 + 0.8 * n1(e / 9 + 30, v / 9), 0.15, 1);
        return [w, G * (0.05 + 0.85 * lump + 0.1 * grit(e, v)), 0.05 + 0.6 * lump + 0.2 * grit(e, v)];
      };
      if (type === 'tread')
        // More than one car went here: the last print lies over the others.
        return ({ s, v, e, u, turn, strip }) => {
          const h = 0.6 + 0.3 * hill(s, v, turn), t = u - o.offroadTrack / 2 + wander(s, strip), old = t + 5.5 * n1(s / 60 + 20, strip * 4.1 + 0.5) + calm(s) * 2.5, soft = n2(e / 3, v / 3) * 0.3, a = abs(t) + soft, b = abs(old) + soft;
          const last = ramp(6.3, 5.4, a), first = ramp(6.3, 5.4, b) * 0.6;
          if (last > 0.5) { const p = tread(s, t, 4.3); return [h - 0.17 * last, G * (1 - 0.9 * p), p > 0.5 ? shade(S.wet, 0.55) : 0.25 + 0.3 * grit(e, v)]; }
          if (first > 0.3) { const p = tread(s * 0.98 + 2, old, 3.5); return [h - 0.17 * max(last, first), G * (0.85 - 0.6 * p), 0.15 + 0.3 * (1 - p)]; }
          const edge = exp(-(((min(a, b + 0.6) - 7) / 1.2) ** 2));
          const q = churned(h + 0.07 * edge - 0.17 * last, e, v, 0.3 + 0.5 * edge); q[1] = min(G, q[1] + 0.25 * G * edge); return q;
        };
      const still = smooth(k + 50);
      return ({ s, v, e, u, turn, strip }) => {
        const t = u - o.offroadTrack / 2 + wander(s, strip), a = abs(t), ragged = n2(e / 4, v / 4) * 0.8 + n3(e / 1.7, v / 1.7) * 0.35, track = ramp(7.6, 4.6, a + ragged * 0.7), h = 0.62 + 0.28 * hill(s, v, turn);
        const pool = still(s / 24, strip * 3 + 0.5) + 0.1 * ragged - 0.4 * (t / 6) ** 4;
        if (pool > 0.2 && track > 0.5) return [0.02, G * 0.25 * (0.5 + 0.5 * sin(hypot(s - floor(s / 24) * 24 - 12, t * 1.6) * 1.7)), shade(S.puddle, 0.35 + 0.35 * ramp(0.2, 0.45, pool))];
        const wetness = ramp(-0.05, 0.2, pool) * track;
        if (track > 0.6) { const p = tread(s, t, 4.4); return [h - 0.56 * track - 0.06 * wetness, G * (0.95 - 0.85 * p * (1 - 0.6 * wetness)), wetness > 0.3 || p > 0.6 ? shade(S.wet, 0.5 + 0.3 * (1 - p)) : 0.1 + 0.3 * grit(e, v)]; }
        // The mud pressed up beside the wheels: a soft wall that broke and folded over.
        const edge = exp(-(((a - 8.9) / 2.1) ** 2)) * (0.85 + 0.5 * n1(e / 8, v / 8)), fold = 0.5 + 0.5 * sin(a * 2.3 + 2.5 * n2(e / 5, v / 5)), q = churned(h - 0.56 * track + 0.2 * edge, e, v, 0.35 + 0.5 * edge);
        q[1] = min(G, q[1] * (1 - 0.3 * edge) + 0.4 * G * edge * fold);
        return q;
      };
    }
    default: break;
  }

  // ---- crossings ----
  if (type === 'crest') {
    const gravel = scatter(k + 20, [{ r: 1.5, share: 0.3, high: 0.6, sharp: 0.8 }, { r: 0.8, share: 0.75, high: 0.7, sharp: 0.7 }], fit, 4), packed = scatter(k + 30, [{ r: 0.8, share: 0.4, high: 0.4, sharp: 0.5 }], fit, 4);
    return ({ s, v, e, u, strip }) => {
      const t = u - o.offroadTrack / 2 + wander(s, strip), track = ramp(8, 5.2, abs(t) + n2(e / 5, v / 5)), big = highestStone(gravel(e, v), e, v, (q) => besideTrack(q.x, q.y) > 6.8).high, z = big > 0 ? HIT : highestStone(packed(e, v), e, v, (q) => besideTrack(q.x, q.y) <= 6.8), w = 0.5 - 0.32 * track + 0.1 * exp(-(((abs(t) - 8.6) / 2) ** 2));
      if (z.high > 0) return [w + (big > 0 ? 0.4 * min(1, big) : 0), min(G, z.high * 0.9), 0.45 + 0.55 * z.id];
      return [w, G * (track > 0.5 ? 0.4 + 0.4 * sin(s * 1.6 + abs(t) * 0.8) + 0.2 * grit(e, v) : 0.7 * grit(e, v)), 0.3 * grit(e, v)];
    };
  }
  const ford = type === 'ford', rounded = scatter(k + 20, [
    { r: ford ? 4 : 3.1, share: 0.5, high: 0.5, sharp: 0.12, long: 1.5 }, { r: 2, share: 0.7, high: 0.6, sharp: 0.12, long: 1.5 }, { r: 1.05, share: 0.75, high: 0.65, sharp: 0.1 }, { r: 0.6, share: 0.8, high: 0.7, sharp: 0.1 },
  ], fit, 4), flow = ripples(k + 30, 3.4, 0.7, 0.35), reach = min(L * 0.33, 62);
  const drops = Array.from({ length: 5 }, (_, i) => ({ x: (dice(i, 1, k + 60) - 0.5) * reach * 1.5, y: (dice(i, 2, k + 60) - 0.5) * half * 1.7 }));
  /** How far from the edge of the water, mm; below 0 in it. */
  const shore = (s: number, v: number, e: number) => {
    const ragged = 2.6 * n2(e / 11, v / 11) + 0.7 * n3(e / 3.2, v / 3.2);
    if (ford) return abs(s - 9 * n1(v / 42, 0.5)) - 15 - 4 * n1(v / 26, 5.5) + ragged;
    // One pool under all lanes: it runs on beneath the slots, and ends before the edge of the road.
    const d = hypot(s / reach, v / max(12, half - 9)) ;
    return (d - 1) * min(reach, max(12, half - 9)) + ragged * 1.3;
  };
  const shoreAt = (e: number, v: number) => shore(radius ? e / (1 + v / radius) : e, v, e), plants = clumps(10, 0.42, 2.4, k + 40, (e, v, z) => (shoreAt(e, v) < 3 + z || besideTrack(e, v) < 6 + z ? null : fit(e, v, z)));
  // In the water only the larger stones stand out; on the bank many, further on a few, and none in the wheel tracks but small ones.
  const lies = (q: Stone) => {
    const d = shoreAt(q.x, q.y);
    if (d < 0) return q.r > 1.6 && (q.id > (ford ? 0.62 : 0.8) || (d > -4 && q.id > 0.35));
    if (besideTrack(q.x, q.y) < 6 + q.r * 0.8) return q.r < 1.2 && q.id < 0.15;
    return d < 7 + 3 * n1(q.x / 12, q.y / 12) || q.id < 0.28;
  };
  const stoneAt = (w: number, high: number, id: number, wet: boolean): Shape => [w + 0.36 * min(1, high / 2.2), min(G, high * 0.5), wet ? shade(S.wetstone, 0.3 + 0.5 * id) : shade(S.stone, 0.15 + 0.8 * ((id * 7.7) % 1))];
  return ({ s, v, e, u, turn, strip }) => {
    const d = shore(s, v, e), z = highestStone(rounded(e, v), e, v, lies), high = z.high, id = z.id;
    if (d < 0) {
      const deep = ramp(0, 7, -d);
      if (high > 0.3) return stoneAt(0, high, id, high < 0.75);
      let y: number;
      if (ford) { const q = flow(v * 0.45 + 2 * n1(e / 14, v / 20) * 3, e * 1.5); y = 0.5 + 0.5 * cos(TAU * q) * clearWave; }
      else { y = 0.4 + 0.12 * n1(e / 7, v / 7); for (const q of drops) { const l = hypot(e - q.x, v - q.y); if (l < 22) y += 0.42 * cos((TAU * l) / 3.3) * (1 - l / 22) ** 1.5; } }
      // It lies still against its bank.
      return [0, G * 0.62 * clamp(y, 0, 1) * (0.35 + 0.65 * ramp(0, 3, -d)), shade(deep > 0.5 ? S.pond : S.shallow, 0.3 + 0.35 * clamp(y, 0, 1) + (deep > 0.5 ? 0.25 * (1 - deep) : 0.3 * (1 - deep)))];
    }
    // The bank: a wet strip, then stones washed clean, then dry ground with grass.
    const t = u - o.offroadTrack / 2 + wander(s, strip), track = ramp(7.8, 5, abs(t) + 0.8 * n2(e / 4, v / 4)), rise = (ford ? 0.62 : 0.55) * ramp(0, 13, d) + 0.1 * ramp(0, 1.6, d) + 0.16 * (ford ? 0.5 + 0.5 * n1(e / 40, v / 40) : hill(s, v, turn)) * ramp(2, 20, d), w = rise * (1 - 0.3 * track);
    const damp = d < 2.8 + 1.2 * n2(e / 5, v / 5);
    if (high > 0.05) return stoneAt(w, high, id, d < 1.6 && high < 0.75);
    if (track > 0.5) {
      const p = tread(s, t, 4.2);
      return [w, G * (0.8 - 0.65 * p + 0.15 * grit(e, v)), damp ? shade(S.wet, 0.4 + 0.4 * (1 - p)) : 0.05 + 0.25 * grit(e, v)];
    }
    for (const q of plants(e, v)) { const b = tuft(e - q.x, v - q.y, q.r, q.a); if (b > 0) return [w + 0.16 * b, G * (0.3 + 0.7 * b), shade(S.blade, 0.1 + 0.8 * b)]; }
    return [w, G * (0.15 + 0.45 * grit(e, v)), damp ? shade(S.wet, 0.3 + 0.4 * grit(e, v)) : 0.05 + 0.3 * grit(e, v)];
  };
}
