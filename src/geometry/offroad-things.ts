// What lies on the off-road ground: logs, stones, tyres, sacks, bones and so
// on, and the railway and the cattle grid. Every thing has its true shape in
// mm and lies in the soil: where the soil is higher, it is buried. The soil
// runs out at the edges and meets the next piece at a joint; a thing keeps its
// shape and only gets a slanted cut where a pad ends.
//
// All things of a piece are laid out once. After that a place only looks at
// the few things near it.
import { THING_COLOURS, THING_STUFF } from './thing-stuff.ts';
import { offroadBankOn, offroadSettings, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { clamp, dice, ease, logRows, noise, OFFROAD_SKIN, OFFROAD_STUFF, offroadSpan, offroadStrips, slotTaper, type Ground, type OffroadSite } from './offroad-surface.ts';

export { THING_COLOURS, THING_STUFF };
const { bark, sawn, bone, brick, concrete, rubber, sack, steel, moss, board, stone, wood, earth, sand, pebble } = THING_STUFF;
const { min, max, abs, floor, round, sqrt, hypot, sin, cos, asin, atan2, exp, sign, PI } = Math;
const TAU = PI * 2;
export const tone = (kind: number, t: number) => kind + 0.99 * clamp(t, 0, 1);

// ---- noise with a grain, and broken cells ----
const GX = Array.from({ length: 16 }, (_, i) => cos((i * TAU) / 16) * 1.45), GY = Array.from({ length: 16 }, (_, i) => sin((i * TAU) / 16) * 1.45);
/** Noise from about -1 to 1, without the squares that plain noise shows. `wrap`: after so many it comes back in y. */
export function wave(x: number, y: number, k: number, wrap = 0) {
  const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b);
  const j0 = wrap ? ((j % wrap) + wrap) % wrap : j, j1 = wrap ? (j0 + 1) % wrap : j + 1;
  const at = (p: number, q: number, f: number, g: number) => { const n = (dice(p, q, k) * 16) | 0; return GX[n] * f + GY[n] * g; };
  const p = at(i, j0, a, b), q = at(i + 1, j0, a - 1, b), r = at(i, j1, a, b - 1), s = at(i + 1, j1, a - 1, b - 1);
  return p + (q - p) * u + (r - p + (p - q - r + s) * u) * w;
}
/** The last cell asked for: distances to the nearest and the next middle, its dice, and where in it. */
export let F = 0, G = 0, ID = 0, CX = 0, CY = 0;
export function cells(x: number, y: number, k: number, wrap = 0) {
  const i = floor(x), j = floor(y);
  let f = 99, g = 99, ip = 0, jp = 0;
  for (let q = j - 1; q < j + 2; q++) {
    const jw = wrap ? ((q % wrap) + wrap) % wrap : q;
    for (let p = i - 1; p < i + 2; p++) {
      const d1 = dice(p, jw, k), dx = x - p - 0.1 - 0.8 * d1, dy = y - q - 0.1 - 0.8 * ((d1 * 997) % 1), d = dx * dx + dy * dy;
      if (d < f) { g = f; f = d; ip = p; jp = jw; CX = dx; CY = dy; } else if (d < g) g = d;
    }
  }
  F = sqrt(f); G = sqrt(g); ID = dice(ip, jp, k + 1);
}
/** Grain of sawn or split wood, 0 on the wood to 1 in a line: x along it, y across it. */
export function grain(x: number, y: number, k: number) {
  const q = y + 1.1 * wave(x / 26, y / 7, k), rings = 0.5 + 0.5 * sin((q * TAU) / 1.7), split = abs(wave(x / 15, y / 1.5, k + 1));
  return 0.45 * rings * rings + (split < 0.09 ? 0.75 * (1 - split / 0.09) : 0);
}

/** The soil at a place, as fine relief in mm for a depth of 1: clods, crumbs and small stones. `SOIL` is what it is made of. */
let SOIL = 0;
function soilAt(x: number, y: number, k: number, stones = 0.16) {
  const a = 0.45 * wave(x / 8.3, y / 8.3, k) + 0.3 * wave((x + y * 0.6) / 2.9, (y - x * 0.6) / 2.9, k + 1), crumb = 0.22 * wave((x - y * 0.8) / 1.15, (y + x * 0.8) / 1.15, k + 2);
  SOIL = tone(earth, 0.45 + 0.5 * a + crumb);
  cells(x / 3.7, y / 3.7, k + 3);
  if (ID < stones) {
    const r = 0.2 + 0.24 * ((ID * 91) % 1), d = F + 0.1 * wave(x / 1.4, y / 1.4, k + 4);
    if (d < r) { SOIL = tone(pebble, 0.6 * ((ID * 57) % 1) + 0.5 * (1 - d / r)); return 0.4 + a + 1.7 * r * (sqrt(1 - (max(0, d) / r) ** 2) + 0.35); }
  }
  return 0.4 + a + crumb;
}
/** The soil for other shapes: its relief for a depth of 1, and what it is made of there. */
export const soilRelief = (x: number, y: number, k: number, stones?: number): readonly [number, number] => { const h = soilAt(x, y, k, stones); return [h, SOIL]; };
/** Blown sand: ripples with a sharp ridge that wander, fork and die out, with grains on them. From 0 to about 1. */
function sandAt(x: number, y: number, k: number) {
  const bend = 1.5 * wave(x / 34, y / 21, k) + 0.5 * wave(x / 9, y / 8, k + 1), q = (x + 0.14 * y) / 4.4 + bend, t = q - floor(q), ridge = t < 0.68 ? ease(t / 0.68) : ease((1 - t) / 0.32);
  const much = clamp(0.55 + 0.9 * wave(x / 24, y / 19, k + 2), 0.12, 1), fine = 0.16 * wave(x / 0.95, y / 0.95, k + 3);
  SOIL = tone(sand, 0.3 + 0.55 * ridge * much + fine);
  return 0.72 * ridge * much + fine + 0.12;
}

// ---- bark ----
export let BARK = 0;
/** As `barkAt`; leaves in BARK what is there. */
export function barkSkin(x: number, a: number, r: number, seed: number) {
  const n = max(5, round((TAU * r) / 2.5)), long = 8.5 * sqrt(max(1, r) / 4), k = seed * 7 + 401, deep = min(1.2, 0.24 * r + 0.1);
  // The furrows wander along the log, and run around a knot.
  let turn = 0.09 * sin(a * 2 + x / 9 + seed) + (0.5 / n) * TAU * wave(x / 6.5, 0.5, k), knot = 9, kx = 0, ka = 0;
  const kr = clamp(r * 0.42, 0.9, 3.2), pitch = 30 + 2 * r, ki = floor(x / pitch);
  for (let i = ki - 1; i < ki + 2; i++) {
    if (dice(i, 5, k) > 0.72) continue;
    // Sideways or a little up: never quite on top, where the wheels run.
    const side = dice(i, 6, k), at = (side < 0.5 ? -1 : 1) * (0.3 + 0.75 * dice(i, 7, k)), dx = x - (i + 0.2 + 0.6 * dice(i, 8, k)) * pitch, da = a - at, d = hypot(dx * 0.72, da * r) / kr;
    if (d < knot) { knot = d; kx = dx; ka = da; }
  }
  if (knot < 4) turn += -(ka / (0.25 + abs(ka))) * 0.55 * (kr / r) * exp(-((knot / 1.9) ** 2)) * ease(knot);
  const w = ((a + turn) / TAU) * n;
  // Here and there the bark is off and the grey wood shows, with drying cracks along it.
  const off = wave(x / 21, ((a / TAU) * 6 + 6), k + 9, 6) + 0.25 * wave(x / 4, w, k + 10, n);
  if (off > 0.47 && knot > 1.7) {
    const line = abs(wave(x / 16, w * 2, k + 11, n * 2)), split = abs(wave(x / 24 + 7, w, k + 12, n)), crack = split < 0.045 ? 1 - split / 0.045 : 0;
    BARK = tone(sawn, 0.55 - 0.45 * crack - 0.5 * ease(1 - line * 5) + 0.12 * wave(x / 9, w, k + 13, n));
    return deep * min(1, 0.7 * ease((off - 0.47) * 14) + 0.16 * ease(1 - line * 5) + 0.45 * crack);
  }
  cells(x / long, w, k, n);
  const own = ID, gap = (G - F) * (0.8 + 0.4 * own), edge = 1 - ease(gap / 0.42), end = abs(CX), flake = 0.13 * own + 0.1 * abs(wave(x / 3.2, w * 3, k + 2, n * 3));
  // Plates crack across, and lie one over the other like scales.
  const over = (CX + 0.5) * long / (2.6 + 2 * own) + own * 5, across = abs(over - round(over)) * (2.6 + 2 * own), snap = dice(round(over), floor(own * 999), k + 3) > 0.45 ? 0.42 * ease(1 - across / 0.55) * ease(1.2 - end) : 0;
  let depth = min(1, 0.1 + flake + edge * (0.72 + 0.2 * wave(x / 5, w, k + 4, n)) + snap * (1 - edge));
  BARK = tone(bark, 0.88 - 0.95 * depth + 0.22 * (own - 0.5) + 0.1 * wave(x / 1.6, w * 3, k + 5, n * 3));
  if (knot < 1.75) {
    // A knot: a thick collar round the stump of a branch, which has rings of its own.
    const ring = 0.5 + 0.5 * cos(knot * 9.5), core = knot < 0.95 ? 0.42 + 0.22 * ring + (knot < 0.22 ? 0.4 : 0) + (abs(kx * 0.5 + ka * r) < 0.16 ? 0.25 : 0) : 0, collar = 0.55 * (1 - ease(abs(knot - 1.25) * 2.2)), t = ease((1.75 - knot) * 2.2);
    if (knot < 0.95) { depth = min(1, core); BARK = tone(sawn, 0.42 - 0.35 * ring - (knot < 0.22 ? 0.4 : 0)); } else depth = depth * (1 - t) + (0.42 * depth + 0.4 * (1 - collar) * depth) * t;
  }
  return deep * depth;
}
/**
 * How deep the bark lies below a round log of radius r, in mm, at x mm along it
 * and at angle a round it: 0 on top, up to pi either way, and closed below. At
 * most a fifth of the radius or so; times what the roughness asks for.
 */
export const barkAt = (x: number, a: number, r: number, seed: number) => barkSkin(x, a, r, seed);
/** The same place as a colour of THING_COLOURS. */
export const barkStuff = (x: number, a: number, r: number, seed: number) => { barkSkin(x, a, r, seed); return BARK; };
/** Growth rings on a sawn end: groove from 0 to 1 at `d` from the heart and angle a. `BARK` is what is there. */
export function ringsAt(d: number, a: number, r: number, seed: number) {
  const q = d * (1 + 0.05 * sin(a * 2 + seed) + 0.03 * sin(a * 5 + seed * 3)), rim = r - min(1, 0.22 * r), step = clamp(r / 3.2, 1.1, 2.2);
  if (q > rim) { BARK = tone(bark, 0.25); return 0.35; }
  const ring = (0.5 + 0.5 * cos((q * TAU) / step)) ** 2, crack = [0.7, 2.9, 4.6].some((c, i) => abs(sin((a - c - seed) / 2)) * 2 * d < 0.2 * (1 - (d / rim) * 0.6) && cos(a - c - seed) > 0 && d < rim * (0.9 - 0.2 * i));
  BARK = tone(sawn, crack ? 0 : 0.95 - 0.65 * ring);
  return crack ? 1 : 0.55 * ring;
}

// ---- things on a plan ----
/** One thing: where it lies and which way it points, how far it reaches, and its height at a place on it, below 0 where it is not. It sets MADE. */
export interface Thing { x: number; y: number; c: number; s: number; r: number; up: (x: number, y: number) => number }
export let MADE = 0;
/** Says what a thing is made of at the place asked for. */
export const paint = (stuff: number) => { MADE = stuff; };
/** The things near a place, found through a grid of squares. */
export class Heap {
  private squares = new Map<number, Thing[]>();
  private side = 5;
  constructor(list: Thing[]) {
    for (const t of list)
      for (let i = floor((t.x - t.r) / this.side); i <= floor((t.x + t.r) / this.side); i++)
        for (let j = floor((t.y - t.r) / this.side); j <= floor((t.y + t.r) / this.side); j++) {
          const at = i * 8192 + j, here = this.squares.get(at);
          if (here) here.push(t); else this.squares.set(at, [t]);
        }
  }
  /** The highest thing here, or -1; MADE is what it is made of. */
  top(x: number, y: number) {
    const here = this.squares.get(floor(x / this.side) * 8192 + floor(y / this.side));
    let best = -1, made = 0;
    if (here) for (const t of here) {
      const dx = x - t.x, dy = y - t.y;
      if (dx * dx + dy * dy >= t.r * t.r) continue;
      const h = t.up(dx * t.c + dy * t.s, dy * t.c - dx * t.s);
      if (h > best) { best = h; made = MADE; }
    }
    MADE = made;
    return best;
  }
}

/** The piece as the things see it. */
export interface Plan {
  o: OffroadSettings;
  site: OffroadSite;
  /** Size over the usual 8 mm, dice, body of the pads and depth of the fine relief, mm. */
  z: number;
  k: number;
  B: number;
  D: number;
  from: number;
  to: number;
  /** Middle of the run, half its length. */
  mid: number;
  run: number;
  rows: { s: number; r: number }[];
  /** The strips of road at a place along it, and how far from an edge a thing stays. */
  strips: (s: number) => { from: number; to: number; ends: [boolean, boolean] }[];
  /** Whether things end before the outside / left and the inside / right edge of the road. */
  ends: [boolean, boolean];
  /** A place on the road on a flat plan, and a thing there, turned by `a` from along the road. */
  plan: (s: number, v: number) => [number, number];
  lay: (s: number, v: number, a: number, r: number, up: Thing['up']) => Thing;
}
/** What one thing by itself has to go by. */
export type Bench = Pick<Plan, 'z' | 'k' | 'B' | 'D' | 'plan' | 'lay'>;
/** Where we are: along and across, on the flat plan, from the nearest slot, and the cut that a thing gets here (mm above the skin). */
interface Here { s: number; v: number; x: number; y: number; u: number; turn: number; cut: number }
/** Height of the soil and of the thing on it (below 0: none), in mm above the skin, and what they are made of. */
type Laid = [number, number, number, number];
type Maker = (p: Plan) => (h: Here) => Laid;

/** Rolls the height of an edge off: e is how far inside it, r how round. */
export const rolled = (e: number, r: number) => (e >= r ? 0 : r - sqrt(max(0, r * r - (r - e) ** 2)));
const roomIn = (q: { from: number; to: number; ends: [boolean, boolean] }, free = 1) => [q.from + (q.ends[0] ? free + 1.5 : free), q.to - (q.ends[1] ? free + 1.5 : free)] as const;

/** A broken stone: flat faces cut at random round a middle. */
export function lump(p: Bench, s: number, v: number, r: number, high: number, k: number, kind: number, flat = 0.4): Thing {
  const n = 7, a0 = dice(k, 1, p.k) * TAU, face = Array.from({ length: n }, (_, i) => {
    const a = a0 + ((i + 0.6 * dice(k, 10 + i, p.k)) * TAU) / n, d = r * (0.62 + 0.33 * dice(k, 20 + i, p.k)), up = (high * (0.7 + 1.5 * dice(k, 30 + i, p.k))) / (r * (1 - flat));
    return [cos(a) * up, sin(a) * up, d * up];
  }), tx = (dice(k, 2, p.k) - 0.5) * 0.35, ty = (dice(k, 3, p.k) - 0.5) * 0.35, light = dice(k, 4, p.k);
  return p.lay(s, v, 0, r, (x, y) => {
    let h = high + tx * x + ty * y, on = 0;
    for (let i = 0; i < n; i++) { const f = face[i], q = f[2] - x * f[0] - y * f[1]; if (q < h) { h = q; on = i + 1; } }
    MADE = tone(kind, 0.25 + 0.5 * light + 0.25 * dice(k, 40 + on, p.k));
    return h;
  });
}
/** A round bar through points with a height and a radius each: a bone, a root, a steel bar. */
export type Knot = readonly [s: number, v: number, z: number, r: number];
export function rod(p: Bench, line: readonly Knot[], up: (x: number, y: number, along: number, d: number, r: number) => number): Thing[] {
  const out: Thing[] = [];
  let run = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = p.plan(line[i - 1][0], line[i - 1][1]), [bx, by] = p.plan(line[i][0], line[i][1]), az = line[i - 1][2], bz = line[i][2], ar = line[i - 1][3], br = line[i][3];
    const long = max(0.001, hypot(bx - ax, by - ay)), c = (bx - ax) / long, s = (by - ay) / long, begin = run, big = max(ar, br);
    run += long;
    out.push({ x: (ax + bx) / 2, y: (ay + by) / 2, c, s, r: long / 2 + big, up: (x, y) => {
      const t = clamp(x / long + 0.5, 0, 1), r = ar + (br - ar) * t, over = x - (t - 0.5) * long, d = sqrt(over * over + y * y);
      if (d >= r) return -1;
      return az + (bz - az) * t + sqrt(r * r - d * d) - up(x, y, begin + t * long, d, r);
    } });
  }
  return out;
}

// ---- logs ----
const logs: Maker = ({ o, site, k, B, D, rows, ends, plan }) => {
  const gap = rows.length > 1 ? rows[1].s - rows[0].s : 60, half = site.half;
  const list = rows.map(({ s, r }, i) => {
    const lead = r < (o.offroadSize / 2) * 0.9, [x, y] = plan(s, 0), a = site.radius ? s / site.radius : 0, [x2, y2] = o.offroadStagger ? plan(s + gap / 2, 0) : [x, y], a2 = site.radius && o.offroadStagger ? (s + gap / 2) / site.radius : a;
    return {
      r, i, high: B * (lead ? 0.76 : 1), at: [[x, y, cos(a), sin(a)], [x2, y2, cos(a2), sin(a2)]],
      bow: min(0.2 * r, max(0, 0.4 * (gap - 2 * r))) * (dice(i, 1, k) < 0.5 ? -1 : 1), phase: (dice(i, 2, k) - 0.5) * 1.2, thin: (dice(i, 3, k) < 0.5 ? -1 : 1) * (0.06 + 0.07 * dice(i, 4, k)),
      left: ends[0] ? half - 2.2 - 4.5 * dice(i, 5, k) : Infinity, right: ends[1] ? half - 2.2 - 4.5 * dice(i, 6, k) : Infinity, slant: 1 + 0.5 * dice(i, 7, k),
    };
  });
  const low = 0.13 * B, bank = 0.3 * min(B, 3), scale = D / 0.95;
  return ({ x: px, y: py, turn, cut }) => {
    let best = -1, stuff = 0, soil = low + D * 0.55 * soilAt(px, py, k), heap = 0;
    const ground = SOIL;
    for (const l of list) {
      const [ox, oy, c, s] = l.at[o.offroadStagger && turn ? 1 : 0], dx = px - ox, dy = py - oy, along = dy * c + dx * s, x = dx * c - dy * s;
      if (abs(x) > l.r + 9) continue;
      const t = along / half, d = x - l.bow * sin(t * 2.1 + l.phase), r = l.r * (1 - l.thin * t), mid = l.high - r, away = abs(d) - r;
      const past = max(along - l.left, -along - l.right);
      if (away > 0 || past > 0) { const q = max(away, past, 0); heap = max(heap, (max(0, mid) + bank) * exp(-q / 1.7) - 0.02 * q); continue; }
      const lim = min(cut, -past * l.slant), whole = mid + sqrt(r * r - d * d), a = asin(clamp(d / r, -1, 1));
      const deep = D && barkSkin(along + l.i * 137, a, r, o.offroadSeed + l.i * 13) * scale;
      let h = whole - deep * (0.3 + 0.7 * sqrt(max(0, 1 - (d / r) ** 2))), made = D ? BARK : tone(bark, 0.7);
      if (h > lim) {
        const up = lim - mid;
        h = lim - min(0.42, D * 0.6) * ringsAt(hypot(d, up), atan2(up, d), r, l.i * 2.3 + (along > 0 ? 1 : 0));
        made = BARK;
      } else if (D) {
        const green = wave(along / 11 + l.i * 9, x / 6, k + 31) + 0.3 * wave(along / 2.6, x / 2.6, k + 32) + 0.25 * sin(a);
        if (green > 0.42) { h = min(whole, h + min(1, (green - 0.42) * 7) * D * (0.3 + 0.18 * wave(along / 0.9, x / 0.9, k + 33))); made = tone(moss, 0.5 + 0.9 * wave(along / 1.1, x / 1.1, k + 33)); }
      }
      if (h > best) { best = h; stuff = made; }
      heap = max(heap, max(0, mid) + bank);
    }
    soil = min(soil + heap * 0.8, max(soil, heap + D * 0.3 * (ground - floor(ground)), 0.6 * B));
    return [soil, ground, best, stuff];
  };
};

// ---- earth mounds, left and right in turn ----
const humps: Maker = ({ o, k, B, D }) => ({ s, x, y, u, turn }) => {
  const t = u - o.offroadTrack / 2, a = 0.5 - 0.5 * cos(TAU * (s / o.offroadWave + turn * 0.5)), side = 0.35 + 0.65 * exp(-((t / 15) ** 4)), big = a * side;
  // Rain has washed gullies down the flanks; the tyres have pressed their tread into the top.
  const flank = 4 * a * (1 - a), run = wave(s / 26, (y + 3 * wave(x / 12, y / 12, k + 6)) / 4.4, k + 7), gully = flank * ease(1 - abs(run) * 3.2);
  const track = exp(-((t / 5.6) ** 6)) * clamp(1.7 * wave(x / 13, y / 9, k + 8) + 0.95, 0.12, 1);
  const q = (s + abs(t) * 0.75 + (t > 0 ? 1.7 : 0)) / 3.4, lug = q - floor(q), press = ease((0.5 - abs(lug - 0.5)) * 9 - 1.4) * (abs(t) < 0.45 || abs(abs(t) - 5) < 0.4 ? 0 : 1);
  let h = (0.05 + 0.95 * big) * B;
  const loose = soilAt(x, y, k, 0.2), ground = SOIL, rim = exp(-(((abs(t) - 6.6) / 1.1) ** 2));
  h += D * (loose * 0.75 * (1 - track) - 0.6 * gully * (1 - track) + track * (0.15 + 0.7 * press - 0.45) + 0.4 * rim * a);
  return [max(0, h), ground >= pebble && track < 0.5 ? ground : tone(earth, (ground - floor(ground)) * (1 - track) + track * (0.18 + 0.5 * press) - 0.35 * gully), -1, 0];
};

// ---- stone steps ----
/** In a bend things that lie row by row get longer towards the outside. */
const fan = (site: OffroadSite, v: number) => (site.radius ? 1 + v / site.radius : 1);
const steps: Maker = ({ site, k, B, D, mid, run, ends, lay }) => {
  const n = 3, foot = max(10, run - 8), deep = foot / n, F2 = 0.65 * D, list: Thing[] = [], half = site.half;
  // From the foot on either side to the top, each step in rows of its own blocks. Its front edge is worn uneven.
  // The lowest step stands clear of the soil, which comes up to it at a joint.
  const rise = [0.52, 0.77, 1].map((q) => q * B);
  const front = (i: number, dir: number) => mid + dir * (foot - i * deep);
  let id = 0;
  const row = (a: number, b: number, level: number, dir: number, nosing: boolean) => {
    const count = max(1, round((b - a) / 17));
    for (let r = 0; r < count; r++) {
      const s0 = a + ((b - a) * r) / count, s1 = a + ((b - a) * (r + 1)) / count, first = nosing && r === (dir < 0 ? 0 : count - 1);
      for (let v = -half - 6 * dice(id, 1, k); v < half; ) {
        const w = 12 + 13 * dice(id, 2, k), me = id++, D3 = (j: number) => dice(me, j, k);
        let lo = max(-half, v), hi = min(half, v + w);
        v += w;
        if (ends[1] && lo < -half + 3) lo = -half + 1.5 + 4 * D3(4);
        if (ends[0] && hi > half - 3) hi = half - 1.5 - 4 * D3(5);
        if (hi - lo < 5) continue;
        const move = first ? (D3(6) - 0.5) * 2.2 : 0, h0 = s0 + (first && dir < 0 ? move : 0), h1 = s1 + (first && dir > 0 ? move : 0), hx = ((h1 - h0) / 2) * fan(site, (lo + hi) / 2) - 0.4, hy = (hi - lo) / 2 - 0.2;
        const tilt = [(D3(7) - 0.5) * 0.024, (D3(8) - 0.5) * 0.02], low = 0.16 * D3(9) * min(1, B / 3), a = D3(10) * PI, light = D3(11), ca = cos(a), sa = sin(a), crack = D3(12) < 0.4, cs = (D3(13) - 0.5) * hy, soft = 0.8 + 0.9 * D3(14);
        list.push(lay((h0 + h1) / 2, (lo + hi) / 2, 0, hypot(hx, hy) + 1.5, (x, y) => {
          const wob = 0.35 * wave(x / 4 + me, y / 4, k + 2) + 0.22 * wave(x / 1.4, y / 1.4 + me, k + 3), e = min(hx - abs(x), hy - abs(y), (hx + hy - abs(x) - abs(y)) * 0.71 - 0.6) + (D ? wob : 0);
          if (e <= 0) return -1;
          const chip = D ? ease((wave(x / 5 + me * 3, y / 5, k + 4) - 0.28) * 4) * ease(1 - e / 3.2) : 0;
          let h = level - low + tilt[0] * x + tilt[1] * y - min(level * 0.8, rolled(e, soft) + chip * F2 * 2);
          // The marks of the chisel, pits, and a crack here and there.
          const q = (x * ca + y * sa + 0.5 * wave(x / 6, y / 6 + me, k + 5)) / 1.45, m = q - floor(q), where = clamp(0.1 + 1.5 * wave(x / 7 + me, y / 7, k + 6), 0, 1), cut = where * (1 - abs(2 * m - 1)) ** 2;
          const pit = ease((wave(x / 1.2, y / 1.2 + me, k + 7) - 0.46) * 6), line = crack ? abs(x * 0.35 + y - cs + 1.6 * wave(x / 5, me, k + 8)) : 9, split = line < 0.4 ? 1 - line / 0.4 : 0;
          h -= F2 * (0.5 * cut + 0.4 * pit + 1.5 * split + 0.9 * (0.5 - 0.5 * wave(x / 4.6, y / 4.6 + me, k + 9)) + 0.25 * abs(wave(x / 1.7, y / 1.7 + me, k + 11)));
          MADE = tone(stone, 0.22 + 0.5 * light - 0.35 * pit - 0.5 * split - 0.12 * cut + 0.35 * wave(x / 7, y / 7 + me, k + 10) + (e < 1.4 ? 0.12 : 0));
          return h;
        }));
      }
    }
  };
  for (let i = 0; i < n; i++) {
    const level = rise[i];
    if (i === n - 1) row(front(i, -1), front(i, 1), level, -1, true);
    else { row(front(i, -1), front(i + 1, -1) + 1, level, -1, true); row(front(i + 1, 1) - 1, front(i, 1), level, 1, true); }
  }
  const heap = new Heap(list), low = 0.05 * B;
  return ({ s, v, x, y }) => {
    const top = heap.top(x, y), made = MADE, i = min(n - 1, floor((foot - abs(s - mid) - 1.5) / deep)), rag = 6.5 + 1.6 * wave(x / 4, 2, k + 22), inside = !(ends[0] && v > half - rag) && !(ends[1] && v < -half + rag);
    const loose = soilAt(x, y, k + 20, 0.15), ground = SOIL;
    // Earth and moss fill the joints.
    const fill = i >= 0 && inside ? rise[i] - min(1, 0.32 * B) + F2 * 0.6 * loose : -1;
    return fill > top ? [low + F2 * loose, ground, fill, wave(x / 9, y / 9, k + 21) > 0.12 ? tone(moss, loose * 0.6 - 0.1) : tone(earth, 0.2)] : [low + F2 * loose, ground, top, made];
  };
};

// ---- tyres ----
/** A tyre on its side, with another tread and wear for every `me`. */
export function tyreThing({ z, k, B, D, lay }: Bench, me: number, s: number, v: number, small = 1): Thing {
  const R = 11.6 * z;
  const E = (j: number) => dice(me, j, k), a = E(1) * TAU, lean = 0.06 * B * E(2), ln = [cos(E(3) * TAU) * lean, sin(E(3) * TAU) * lean], high = B * (0.86 + 0.14 * E(4)), wide = 7.3 * z, lugs = 2 * round(13 * sqrt(z)), worn = 0.4 + 0.6 * E(5), text = E(6) * TAU;
  return lay(s, v, a, R + 0.2, (x0, y0) => {
    const x = x0 / small, y = y0 / small, d = hypot(x, y), q = R - d, th = atan2(y, x);
    if (q <= 0 || q >= wide) return -1;
    const t = q / wide, turn = (th / TAU) * lugs, f = turn - floor(turn), odd = floor(turn) & 1;
    // A round shoulder with the lugs of the tread, the bulge of the side wall, and the bead round the hole.
    const body = t < 0.3 ? sqrt(1 - ((0.3 - t) / 0.3) ** 2) : t < 0.78 ? 1 - 0.1 * ((t - 0.3) / 0.48) ** 2 : 0.9 * sqrt(max(0, 1 - ((t - 0.78) / 0.24) ** 2));
    let h = high * (0.12 + 0.88 * body) + (ln[0] * x + ln[1] * y) / R - lean, light = 0.3;
    const groove = t < (odd ? 0.3 : 0.4) && f > 0.64 + 0.03 * odd ? 1 : 0;
    h -= D * (1.25 * worn * groove);
    const ring = (c: number, w: number) => ease(1.4 - abs(t - c) / w);
    const mark = t > 0.5 && t < 0.63 && cos(th - text) > 0.35 ? (sin(th * 31 * sqrt(z)) > -0.1 && sin(th * 11 + 2) > -0.75 ? 0.55 : 0) : 0;
    h += D * (0.35 * ring(0.45, 0.028) + 0.35 * ring(0.68, 0.028) + mark - 0.6 * ring(0.79, 0.03) - 0.55);
    light = 0.28 + 0.5 * mark + 0.25 * ring(0.45, 0.03) + 0.25 * ring(0.68, 0.03) - 0.3 * groove + 0.25 * wave(x / 5 + me, y / 5, k + 1) + 0.15 * (t < 0.3 ? 1 : 0);
    MADE = tone(rubber, light);
    return h;
  });
}
const tyres: Maker = (p) => {
  const { z, k, B, D, from, to, strips } = p, list: Thing[] = [], R = 11.6 * z, pitch = 25 * z;
  let id = 0;
  const tyre = (s: number, v: number, small = 1) => list.push(tyreThing(p, id++, s, v, small));
  const fits = strips(p.mid).map((q) => roomIn(q, 0.4)).every(([a, b]) => b - a >= 1.7 * R || b - a < 0.9 * R);
  const count = max(1, floor((to - from - 14) / pitch)), first = (from + to) / 2 - ((count - 1) * pitch) / 2;
  for (let i = 0; i < count; i++) {
    if (fits) {
      strips(first + i * pitch).forEach((_, g) => {
        // Every strip has rows of its own, so that no slot cuts through a tyre.
        const s = clamp(first + (i + (g & 1 ? 0.5 : 0)) * pitch + (dice(i, g, k + 1) - 0.5) * 1.4 * z, from + R + 4, to - R - 4), q = strips(s)[g];
        if (!q) return;
        const [a, b] = roomIn(q, 0.4), small = min(1, (b - a) / (2 * R)), wide = 2 * R * small, n = small > 0.84 ? floor((b - a) / wide + 1e-6) : 0, spare = b - a - wide * n;
        for (let j = 0; j < n; j++) {
          if ((g & 1 && i === count - 1 && count > 1) || dice(i, g * 9 + j, k + 2) < 0.1) continue;
          tyre(clamp(s + (n > 1 ? ((j & 1) - 0.5) * 7 * z : 0), from + R + 2, to - R - 2), a + wide * (j + 0.5) + (spare * (j + 0.3 + 0.4 * dice(i, g, k + 3))) / n, small);
        }
      });
    } else for (let j = -floor(p.site.half / (pitch * 0.94)); j * pitch * 0.94 <= p.site.half; j++) {
      const v = j * pitch * 0.94, s = first + (i + (j & 1 ? 0.5 : 0)) * pitch;
      if (s + R < to && abs(v) + R < p.site.half - 1 && dice(i, j, k + 2) > 0.1) tyre(s, v);
    }
  }
  const heap = new Heap(list), low = 0.2 * B;
  return ({ x, y }) => {
    const top = heap.top(x, y), made = MADE, drift = 0.36 * B * wave(x / 17, y / 14, k + 5), loose = soilAt(x, y, k + 6, 0.17);
    // Sand has blown over some of them, and a car has dusted the rest.
    return [max(0, low + drift + D * 0.6 * loose), SOIL, top, made];
  };
};

// ---- sand boards ----
const boards: Maker = ({ o, site, k, B, D, mid, run }) => {
  const long = min(run * 0.72, 90), half = 7.4;
  return ({ s, v, x, y, u, turn }) => {
    const lanes = site.lanes(s);
    // Of two boards that would touch between two lanes, both get narrower; in the same place there is one.
    let c = o.offroadTrack / 2, w = half;
    if (u < 60) {
      let gap = Infinity;
      for (const lane of lanes) { const d = abs(v - lane) + u; if (abs(d - 2 * u) > 1e-6 && d < gap && lanes.some((l) => l !== lane && (l - v) * (lane - v) <= 0 && abs(abs(v - l) - u) < 1e-6)) gap = d; }
      const apart = abs(gap - o.offroadTrack);
      if (apart < 9) c = gap / 2; else if (apart < 2 * half + 1) w = apart / 2 - 0.5;
    }
    const t = u - c, a = abs(t), at = s - mid + (turn ? 3 : -2), e = long - abs(at), ripple = sandAt(x, y, k), dune = 0.5 + 0.5 * wave(x / 26, y / 15, k + 6);
    const berm = exp(-(((a - w - 1.8) / 1.7) ** 2)) * ease(e / 8 + 0.6);
    const soil = max(0, (0.18 + 0.2 * dune) * B + 0.22 * B * berm + D * (1.15 * ripple - 0.1));
    const ground = SOIL;
    // Round corners, and the ends bent down into the sand like a shovel.
    const inX = min(w - a, e, 0.71 * (w - a + e) - 1.3);
    if (inX <= 0) return [soil, ground, -1, 0];
    const dip = 0.5 * B * (1 - ease((e + 1) / 15)), wide = w / half, X = at / 7.2, i = floor(X), f = (X - i - 0.5) * 7.2, b = a / wide;
    let h = 0.72 * B, light = 0.55;
    if (e < 12 && e > 4.2 && b < 4.6) { const q = max(abs(e - 8) - 1.6, b - 3) ; if (q < 0.9) return [soil, ground, q < 0 ? 0.12 * B : 0.72 * B - dip, q < 0 ? tone(sand, 0.2) : tone(board, 0.8)]; }
    if (b > 6.2 || e < 1.7) { h = B * 0.94; light = 0.85; }
    else if (e > 12) {
      // Ribs across, pegs between them, and two long holes that let the sand through.
      if (abs(f) > 2.95) { h = B * 0.9; light = 0.8; }
      else if (abs(b - 3.1) < 1.75 && abs(f) < 0.85) { h = 0.3 * B; light = 0; }
      else {
        const px = (f + 2.4) / 1.6, py = (b + 0.8) / 1.6, d = hypot(px - round(px), py - round(py)) * 1.6;
        if (d < 0.62 && abs(abs(f) - 1.6) < 1 ) { h = B * (0.98 - 0.12 * d); light = 0.95; } else light = 0.42;
      }
    }
    h -= rolled(inX, 0.7) + dip + D * 0.12 * (0.5 + wave(x / 1.8, y / 1.8, k + 8));
    // Sand lies on it in the low places.
    const blown = (0.72 + 0.14 * wave(x / 9, y / 7, k + 9)) * B * ease(1.5 * wave(x / 19, y / 9, k + 10) + 0.1) * ease(inX / 3.5) + D * 0.3 * ripple;
    return blown > h ? [max(soil, blown), ground, -1, 0] : [soil, ground, h, tone(board, light + 0.2 * wave(x / 4, y / 4, k + 11))];
  };
};

// ---- sandbags ----
/** A filled sack, half as wide as hx and half as long as hy, tied at one end. */
export function sackThing({ z, k, B, D, lay }: Bench, me: number, s: number, v: number, hx: number, hy: number, high: number, turn: number): Thing {
  const E = (m: number) => dice(me, m, k + 1), tie = E(3) < 0.5 ? 1 : -1, light = E(4), bend = (E(5) - 0.5) * 1.6 * z, seam = (E(6) < 0.5 ? -1 : 1) * hx * (0.5 + 0.12 * E(9));
  const thick = min(high * 0.95, 0.62 * B + 0.5), neck = hy - 2.6 * z;
  return lay(s, v, turn, hypot(hx, hy) + 1, (x0, y0) => {
    const y = y0 * tie, x = x0 - bend * (1 - (y / hy) ** 2) + bend * 0.5, q0 = abs(y) / hy;
    if (q0 >= 1) return -1;
    // The tied end is choked by its cord, with a frill beyond it.
    const choke = 1 - 0.34 * exp(-(((y - neck) / (0.85 * z)) ** 2)) - (y > neck ? 0.18 : 0), w = hx * choke * (1 - 0.1 * q0 ** 4) * (y < 0 ? min(1, 1.15 * sqrt(max(0, 1 - q0 ** 9))) : 1), p = abs(x) / w;
    if (p >= 1) return -1;
    const end = y > neck ? 0.62 + 0.08 * cos((y - neck) / z) : min(1, sqrt(max(0, 1 - q0 ** (y > 0 ? 5 : 7))) + 0.05), full = sqrt(1 - p ** 2.5) * end;
    let h = high - thick * (1 - full), dark = 0;
    // Folds pull towards the ends, the filling sags, and the cloth has a weave.
    const pull = ease((q0 - 0.45) * 2.4), fold = pull * abs(sin((x / hx) * (5 + 3 * light) + 1.4 * wave(y / 4, me, k + 2))) ** 3, sag = 0.5 * wave(x / 4.6 + me, y / 6.5, k + 3), dent = ease(1.6 * wave(x / 9 + me * 2, y / 2.7, k + 4) - 0.25);
    const weave = sin((x * TAU) / 1.3) * sin((y * TAU) / 1.3), s = abs(x - seam), sewn = s < 0.5 && y < neck - 1 ? 1 : 0, stitch = sewn ? 0.35 * sin((y * TAU) / 1.6) : 0;
    const cord = abs(y - neck) < 0.5 * z ? 0.5 : 0;
    h += D * (sag * 0.7 - 0.6 * fold - 0.45 * dent + 0.055 * weave + stitch * 0.7 + cord - 0.25);
    dark = 0.55 * fold + 0.35 * dent + (cord ? 0.5 : 0) + (stitch < 0 ? 0.25 : 0);
    MADE = tone(sack, 0.42 + 0.35 * light + 0.3 * sag + 0.07 * weave - dark - 0.35 * p ** 6);
    return h;
  });
}
const sacks: Maker = (p) => {
  const { site, z, k, B, D, mid, strips } = p, list: Thing[] = [], a = 10.6 * z;
  let id = 0;
  for (let i = -2; i < 3; i++)
    strips(mid + i * a).forEach((q, g) => {
      const [lo, hi] = roomIn(q, 0.8), n = max(1, round((hi - lo) / (21 * z))), cuts = Array.from({ length: n + 1 }, (_, j) => lo + ((hi - lo) * (j + (j && j < n ? (dice(i, g * 9 + j, k) - 0.5) * 0.4 + (i & 1 ? 0.12 : -0.12) : 0))) / n);
      if (hi - lo < 5) return;
      for (let j = 0; j < n; j++) {
        const me = id++, E = (m: number) => dice(me, m, k + 1), hy = (cuts[j + 1] - cuts[j]) / 2 + 0.2, hx = a * (0.56 + 0.05 * E(1)) * fan(site, (cuts[j] + cuts[j + 1]) / 2), high = B * (1 - 0.2 * abs(i)) * (0.94 + 0.06 * E(2)), turn = (E(7) - 0.5) * 0.1 * min(1, 12 / hy);
        list.push(sackThing(p, me, mid + i * a + (E(8) - 0.5) * z, (cuts[j] + cuts[j + 1]) / 2, hx, hy, high, turn));
      }
    });
  const heap = new Heap(list), low = 0.04 * B, reach = 2.5 * a;
  return ({ s, x, y }) => {
    const top = heap.top(x, y), made = MADE, loose = soilAt(x, y, k + 6, 0.14), near = ease(1 - (abs(s - mid) - reach) / (14 * z));
    return [low + 0.1 * B * near + D * 0.6 * loose, SOIL, top, made];
  };
};

// ---- rubble ----
const bricks: Maker = (p) => {
  const { z, k, B, D, from, to, strips, lay } = p, list: Thing[] = [], cell = 8.4 * z;
  let id = 0;
  const near = (s: number, v: number, reach: number): number | null => {
    // A brick that a slot would cut moves aside; one that finds no room is left out.
    const q = strips(s).reduce<{ from: number; to: number; ends: [boolean, boolean] } | null>((a, b) => { const off = (c: typeof b) => max(c.from - v, v - c.to); return !a || off(b) < off(a) ? b : a; }, null);
    if (!q || max(q.from - v, v - q.to) > cell / 2) return null;
    const [a, b] = roomIn(q, 0.2);
    return b - a < 2 * reach ? null : clamp(v, a + reach, b - reach);
  };
  const block = (s: number, v0: number, kind: number) => {
    const me = id++, E = (j: number) => dice(me, j, k + 1), broken = E(1) < 0.55, hx = (broken ? 2 + 2.2 * E(2) : 4.9) * z, hy = (kind === brick ? 2.4 : 2.2 + 1.6 * E(3)) * z, reach = max(hx, hy);
    const turn = (hx > 3 * z && B > 0 ? E(4) : E(4)) * PI, side = abs(sin(turn)) * hx + abs(cos(turn)) * hy, v = near(s, v0, min(side, reach));
    if (v === null) return;
    const high = B * (0.5 + 0.5 * E(5)), tx = ((E(6) - 0.5) * 0.5 * B) / hx, ty = ((E(7) - 0.5) * 0.3 * B) / hy, light = E(8), face = E(9), rough = 0.35 + 0.65 * E(10), lime = E(11) < 0.4, over = abs(tx) * hx + abs(ty) * hy;
    list.push(lay(s, v, turn, hypot(hx, hy) + 0.6, (x, y) => {
      const jag = 0.9 * wave(y / 1.9 + me, x / 5, k + 2) + 0.4 * wave(y / 0.9, x / 2 + me, k + 3), wear = 0.32 * wave(x / 2.6 + me, y / 2.6, k + 4);
      const end = broken ? hx - x - 0.9 + jag : hx - x, corner = (hx + hy - abs(x) - abs(y)) * 0.71 - rough * (0.5 + wave(sign(x) * 3 + me, sign(y) * 3, k + 5)), e = min(end, hx + x, hy - abs(y), corner) + wear * (D ? 1 : 0);
      if (e <= 0) return -1;
      let h = high - over + tx * x + ty * y - rolled(e, 0.45), t = 0.25 + 0.55 * light, made = kind;
      if (kind === brick && face < 0.38) { const q = min(3.4 * z - abs(x + (broken ? 0.6 * z : 0)), 1.35 * z - abs(y)); if (q > 0) { h -= D * 0.95 * ease(q / 0.7); t -= 0.18; } }
      else if (kind === brick && face < 0.7) { const c = 2.9 * z, i = clamp(round(x / c), -1, 1); if (hypot(x - i * c, y) < 0.85 * z) { h -= D * 1.5; t -= 0.4; } }
      const skin = wave(x / 1.25 + me, y / 1.25, k + 6), patch = lime ? wave(x / 3.4 + me * 2, y / 3.4, k + 7) - 0.12 : -1;
      if (patch > 0) { h += D * min(0.45, patch * 3); made = concrete; t = 0.8; }
      h -= D * (0.22 * abs(skin) + (kind === concrete ? 0.55 * ease((wave(x / 2.2 + me, y / 2.2, k + 8) - 0.2) * 3) : 0) + (broken && end < 1.6 ? 0.5 * abs(jag) : 0));
      MADE = tone(made, t + 0.25 * skin + (e < 0.8 ? 0.15 : 0));
      return h;
    }));
  };
  const n = max(1, floor((to - from - 6) / cell)), m = max(1, floor((2 * p.site.half) / cell));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const E = (q: number) => dice(i, j, k + 100 + q), s = (from + to) / 2 + (i + 0.5 - n / 2 + (E(0) - 0.5) * 0.7) * cell, v = (j + 0.5 - m / 2 + (E(1) - 0.5) * 0.7) * cell;
      if (E(2) < 0.84) block(s, v, E(3) < 0.74 ? brick : concrete);
      for (let q = 0; q < 6; q++) {
        const r = (0.8 + 1.5 * E(20 + q)) * sqrt(z), a = s + (E(30 + q) - 0.5) * cell * 1.3, b = near(a, v + (E(40 + q) - 0.5) * cell * 1.3, r);
        if (b !== null) list.push(lump(p, a, b, r, B * (0.22 + 0.3 * E(50 + q)), i * 400 + j * 7 + q, E(60 + q) < 0.6 ? brick : concrete));
      }
      if (E(4) < 0.045) {
        // A steel bar out of the concrete, bent.
        const a = E(5) * TAU, b = near(s, v, 6 * z);
        if (b !== null) list.push(...rod(p, [0, 1, 2, 3].map((q): Knot => [s + cos(a) * (q - 1.5) * 3.4 * z, b + sin(a) * (q - 1.5) * 3.4 * z + (q === 0 || q === 3 ? 0.9 * z : 0), B * (0.68 - 0.12 * q), 0.6]), (_x, _y, along) => { MADE = tone(steel, 0.12); return D * (sin((along * TAU) / 1.3) > 0.3 ? 0.25 : 0); }));
      }
    }
  const heap = new Heap(list), low = 0.1 * B;
  return ({ x, y }) => {
    const top = heap.top(x, y), made = MADE, dust = soilAt(x, y, k + 40, 0.5);
    if (SOIL >= pebble && (ID * 331) % 1 < 0.45) SOIL = tone(brick, SOIL - floor(SOIL));
    return [low + 0.12 * B + 0.1 * B * (0.5 + 0.5 * wave(x / 15, y / 15, k + 44)) + D * 0.7 * dust, SOIL, top, made];
  };
};

// ---- the bones of a dinosaur ----
/** Outlines of a skull from the side, snout at 1, the back of the head at 0. */
const SKULL = [[0, 0.12], [0.01, 0.3], [0.09, 0.41], [0.22, 0.43], [0.31, 0.46], [0.39, 0.42], [0.52, 0.41], [0.68, 0.37], [0.82, 0.33], [0.93, 0.26], [0.99, 0.15], [0.985, 0.03], [0.9, -0.01], [0.74, -0.035], [0.58, -0.02], [0.44, 0.02], [0.35, 0.02], [0.27, -0.06], [0.16, -0.09], [0.08, -0.03]];
const JAW = [[0.03, -0.02], [0.13, 0.025], [0.27, 0.06], [0.4, 0.02], [0.6, -0.01], [0.8, 0], [0.93, 0.01], [0.965, -0.05], [0.92, -0.12], [0.75, -0.14], [0.55, -0.145], [0.36, -0.175], [0.2, -0.16], [0.07, -0.1]];
const HOLES = [[0.29, 0.255, 0.052, 0.088, 0.25, 1], [0.505, 0.195, 0.095, 0.082, -0.3, 0.85], [0.135, 0.17, 0.046, 0.115, -0.2, 0.85], [0.665, 0.16, 0.032, 0.026, 0, 0.7], [0.875, 0.19, 0.05, 0.028, 0.35, 0.8]];
/** Rounds the corners of an outline. */
const smooth = (p: number[][], times: number): number[][] => (times ? smooth(p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), times - 1) : p);
/** How far inside an outline a place is; below 0 outside. */
function within(p: number[][], x: number, y: number) {
  let best = Infinity, inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0], ay = p[j][1], bx = p[i][0] - ax, by = p[i][1] - ay, t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by), 0, 1), dx = x - ax - bx * t, dy = y - ay - by * t;
    best = min(best, dx * dx + dy * dy);
    if (ay > y !== p[i][1] > y && x < (bx * (y - ay)) / by + ax) inside = !inside;
  }
  return inside ? sqrt(best) : -sqrt(best);
}
/** The surface of a bone for `rod`: pores and drying cracks. */
export const boneSkin = ({ k, D }: Bench) => (x: number, y: number, along: number, d: number, r: number) => {
  const spot = wave(x / 3.1, y / 3.1, k + 1), line = abs(wave(along / 7, y / 0.9 + along * 0.02, k + 2)), crack = line < 0.1 ? 1 - line / 0.1 : 0, pore = ease((wave(x / 1.1, y / 1.1, k + 3) - 0.4) * 4);
  MADE = tone(bone, 0.78 + 0.35 * spot - 0.4 * crack - 0.3 * pore - 0.45 * (d / r) ** 4);
  return D * (0.3 * crack + 0.3 * pore + 0.12 * (0.5 + spot));
};
/** A long bone: a shaft that is thinner in the middle, a round head on a neck, two knuckles at the other end. */
export function longBone(p: Bench, s: number, v: number, a: number, size: number, r: number, bent = 0.05): Thing[] {
  const { B } = p, list: Thing[] = [], skin = boneSkin(p), add = (line: readonly Knot[]) => list.push(...rod(p, line, skin));
  const c = cos(a), q = sin(a), at = (x: number, y: number, h: number, w: number): Knot => [s + x * c - y * q, v + x * q + y * c, h * B, w];
  const zc = (w: number, top: number) => top - w / B, half = size / 2;
  add([-0.42, -0.25, -0.05, 0.15, 0.32, 0.43].map((t) => { const w = r * (0.82 + 2.1 * t * t); return at(t * size, bent * size * (1 - 5 * t * t), zc(w, 0.7 + 0.1 * t), w); }));
  add([at(-half * 0.86, 0, zc(r * 1.2, 0.78), r * 1.2), at(-half * 0.95, r * 1.5, zc(r * 1.3, 0.86), r * 1.35)]);
  add([at(-half * 0.84, -r * 0.9, zc(r, 0.7), r * 1.05), at(-half * 0.7, -r * 1.25, zc(r * 0.8, 0.6), r * 0.7)]);
  for (const y of [-1, 1]) add([at(half * 0.8, y * r * 0.75, zc(r * 1.2, 0.8), r * 1.15), at(half * 0.95, y * r * 1.05, zc(r * 1.2, 0.86), r * 1.25)]);
  return list;
}
/** A skull seen from the side with its jaw open, `skull` mm long: `way` is where the snout points, `flip` the side of the jaw. */
export function skullThings(p: Bench, s: number, v: number, skull: number, way: number, flip: number): Thing[] {
  const { k, B, D, lay } = p, list: Thing[] = [];
  const upper = smooth(SKULL, 2), lower = smooth(JAW, 2), open = 0.2, hinge = [0.1, -0.1], co = cos(open), so = sin(open), shift = 0.09;
  // Points of the skull are drawn with the snout to +x; `way` turns it, `flip` says which side the jaw is on.
  const place = (x: number, y: number): [number, number] => [s + way * (x - 0.5) * skull, v + flip * (y - shift) * skull];
  const jaw = (x: number, y: number): [number, number] => [hinge[0] + x * co + y * so - 0.03, hinge[1] - x * so + y * co];
  const beastly = lay(s, v, 0, skull * 0.66, (x0, y0) => {
    const x = (x0 * way) / skull + 0.5, y = (y0 * flip) / skull + shift, rough = D ? 0.006 * wave(x * 22, y * 22, k + 5) : 0;
    let e = within(upper, x, y) + rough, h = -1;
    if (e > 0) {
      const full = sqrt(1 - (1 - min(1, e / 0.13)) ** 2);
      h = B * (0.42 + 0.46 * full);
      // The brow over the eye, the cheek bone, and a ridge along the nose.
      h += B * (0.13 * exp(-(((x - 0.31) / 0.07) ** 2) - ((y - 0.385) / 0.035) ** 2) + 0.07 * exp(-(((y - 0.31 + 0.12 * (x - 0.5)) / 0.03) ** 2)) * ease((x - 0.35) * 8) + 0.06 * exp(-(((x - 0.24) / 0.09) ** 2) - ((y - 0.045) / 0.04) ** 2));
      let light = 0.82;
      for (const [hx, hy, a, b, turn, deep] of HOLES) {
        const dx = x - hx, dy = y - hy, X = dx * cos(turn) + dy * sin(turn), Y = dy * cos(turn) - dx * sin(turn), q = hypot(X / a, Y / b);
        if (q > 1.7) continue;
        if (q < 1) { const sunk = ease((1 - q) * 3.2); h = h * (1 - sunk) + B * (1 - deep) * 0.6 * sunk; light -= 0.75 * sunk; if (q < 0.8 && deep > 0.75) { MADE = OFFROAD_STUFF.dark; return max(0.02 * B, h); } }
        else h += B * 0.07 * ease((1.45 - q) * 3);
      }
      const seam = min(abs(x - 0.41 - 0.05 * sin(y * 26)), abs(x - 0.75 + 0.3 * (y - 0.1) - 0.012 * sin(y * 70)), abs(y - 0.075 - 0.02 * sin(x * 30)) + (x < 0.42 ? 9 : 0)) * skull, crack = seam < 0.32 ? 1 - seam / 0.32 : 0, pit = ease((wave(x * skull / 1.3, y * skull / 1.3, k + 6) - 0.3) * 4) * ease((x - 0.5) * 5), spot = wave(x * 9, y * 9, k + 7);
      MADE = tone(bone, light + 0.3 * spot - 0.4 * crack - 0.25 * pit - 0.25 * ease(1 - e / 0.03));
      return h - D * (0.55 * crack + 0.35 * pit + 0.25 * abs(wave(x * 17, y * 17, k + 8)));
    }
    const jx = x - hinge[0] + 0.03, jy = y - hinge[1], X = jx * co - jy * so, Y = jx * so + jy * co;
    e = within(lower, X, Y) + rough;
    if (e <= 0) return -1;
    h = B * (0.3 + 0.42 * sqrt(1 - (1 - min(1, e / 0.06)) ** 2));
    const hole = hypot((X - 0.3) / 0.045, (Y + 0.05) / 0.028), seam = abs(X - 0.42 - 0.25 * Y) * skull, crack = seam < 0.3 ? 1 - seam / 0.3 : 0;
    if (hole < 1) h -= B * 0.3 * ease((1 - hole) * 3);
    MADE = tone(bone, 0.72 + 0.3 * wave(x * 9, y * 9, k + 7) - 0.4 * crack - (hole < 1 ? 0.5 : 0) - 0.25 * ease(1 - e / 0.025));
    return h - D * (0.5 * crack + 0.3 * abs(wave(x * 17, y * 17, k + 8)));
  });
  list.push(beastly);
  // Teeth: long ones in the middle of the row, bent back.
  const tooth = (at: (x: number, y: number) => [number, number], x: number, y: number, size: number, dir: number, w: number) => {
    const p3 = [[0, 0], [-0.12, 0.55], [-0.42, 1]].map(([a, b], i): Knot => { const [ts, tv] = at(x + a * size, y + dir * b * size); return [ts, tv, B * (0.5 - 0.1 * i) - w * 0.3, w * [1, 0.78, 0.3][i]]; });
    list.push(...rod(p, p3, (_x, _y, _a, d, r) => { MADE = tone(bone, 1 - 0.35 * (d / r) ** 3); return 0; }));
  };
  const width = max(0.55, 0.0185 * skull);
  for (let i = 0; i < 11; i++) { const t = i / 10, x = 0.45 + 0.51 * t, big = (0.05 + 0.055 * sin(PI * min(1, 0.25 + 0.75 * t)) + 0.015 * dice(i, 1, k + 9)) * (dice(i, 2, k + 9) < 0.12 ? 0.4 : 1); tooth(place, x, 0.012 - 0.03 * sin(PI * t), big, -1, width); }
  const low = (x: number, y: number) => { const [a, b] = jaw(x, y); return place(a, b); };
  for (let i = 0; i < 9; i++) { const t = i / 8; tooth(low, 0.46 + 0.46 * t, -0.012, 0.05 + 0.025 * sin(PI * t) + 0.012 * dice(i, 3, k + 9), 1, width * 0.9); }
  return list;
}
const bones: Maker = (p) => {
  const { site, k, B, D, from, to, mid, strips, lay } = p, list: Thing[] = [], all = strips(mid).map((q) => ({ ...q, room: q.to - q.from })), length = to - from;
  // The skeleton lies in the widest strip, as near the middle as can be, so that no slot runs through its spine or its head.
  const main = all.reduce((a, b) => (b.room > a.room + 1 || (b.room > a.room - 1 && abs(b.from + b.to) < abs(a.from + a.to)) ? b : a)), room = main.room - 3, axis = (main.from + main.to) / 2;
  const most = min(room / 23, length / 62), z = p.z > most ? most * (1.2 - (0.2 * most) / p.z) : p.z, way = dice(1, 1, k) < 0.5 ? -1 : 1, flip = dice(1, 2, k) < 0.5 ? -1 : 1;
  const pitted = boneSkin(p), add = (line: readonly Knot[]) => list.push(...rod(p, line, pitted));
  const long = (...q: [number, number, number, number, number, number?]) => list.push(...longBone(p, ...q));
  // Along the skeleton: the skull first, then neck, ribs, hips and tail. A long piece gets a longer tail, not a larger beast.
  const skull = min(33 * z, room / 0.72), beast = min(length - 12, 150 * z), start = mid + (way * beast) / 2, S = (t: number) => start - way * t, tail = beast;
  const bow = max(0, min(7 * z, room / 2 - 7 * z)), neck = skull * 0.93, line = (t: number) => axis + flip * (bow * sin(((t - neck) / (tail - neck)) * 4.4) - (0.03 * skull) * exp(-(t - neck) / 8));
  const cs = S(skull * 0.5), cv = axis;
  list.push(...skullThings(p, cs, cv, skull, way, flip));
  // ---- spine: neck, back, hips, tail ----
  const spine: { t: number; w: number; kind: number }[] = [], back = tail - neck;
  for (let t = neck + 1.5 * z, i = 0; t < tail - 2; i++) {
    const f = (t - neck) / back, kind = f < 0.17 ? 0 : f < 0.6 ? 1 : f < 0.7 ? 2 : 3, w = z * (kind === 0 ? 1 + f : kind === 1 ? 1.25 : kind === 2 ? 1.25 : 1.15 * (1 - 0.8 * (f - 0.7) / 0.3));
    spine.push({ t, w, kind });
    t += 4.5 * max(0.38 * z, w) * (kind === 2 ? 0.82 : 1);
  }
  const point = (t: number, side: number, off = 0): [number, number] => { const slope = (line(t + 0.5) - line(t - 0.5)) * -way, n = hypot(1, slope); return [S(t) - (side * slope) / n - off * way, line(t) + side / n]; };
  spine.forEach(({ t, w, kind }, i) => {
    const deep = kind === 3 ? clamp(1.05 - (t - neck) / back, 0, 0.35) + 0.42 : 0.8, a = atan2(line(t + 0.5) - line(t - 0.5), -way), hop = kind === 3 ? 0 : 0.03 * (dice(i, 1, k + 11) - 0.5) * B, [s, v] = point(t, 0);
    // From above: a waisted body with rims at both ends, and the ridge of its spine along the middle.
    list.push(lay(s, v, a, 3 * w, (x, y) => {
      const X = abs(x) / (2.05 * w), waist = (1.75 + 0.75 * X ** 3) * w, Y = abs(y) / waist;
      if (X >= 1 || Y >= 1) return -1;
      const round1 = sqrt(1 - Y ** 2.4) * (1 - rolled((1 - X) * 2.05 * w, 0.5 * w) / (0.9 * w) * 0.6), ridge = exp(-((y / (0.55 * w)) ** 2)) * ease((1 - abs(x + 0.4 * w) / (1.7 * w)) * 2.4), rim = ease((X - 0.72) * 9);
      const h = B * (deep - 0.34 + 0.3 * round1 + 0.24 * ridge + 0.05 * rim) + hop, spot = wave(s + x / 2.4, v + y / 2.4, k + 12), pore = ease((wave(s + x / 1.1, v + y / 1.1, k + 13) - 0.35) * 4) * (1 - ridge);
      MADE = tone(bone, 0.55 + 0.35 * ridge + 0.2 * rim + 0.25 * spot - 0.35 * pore - 0.3 * Y ** 4);
      return h - D * (0.3 * pore + 0.12 * (0.5 + spot));
    }));
    if (kind === 3 && w < 0.6 * z) return;
    // Wings to both sides, swept back.
    const reach = (kind === 1 ? 4.7 : kind === 2 ? 4.6 : 3.7) * w, r = 0.72 * w;
    for (const side of [-1, 1]) {
      const [as, av] = point(t, side * 1.1 * w), [bs, bv] = point(t + 0.9 * w, side * reach), h = B * (deep - 0.08);
      add([[as, av, h - r, r * 1.15], [bs, bv, h - 0.1 * B - r * 0.8, r * 0.75]]);
    }
  });
  // ---- ribs: they rise from the spine, bend back, and run into the sand ----
  const ribs = spine.filter((q) => q.kind === 1);
  ribs.forEach(({ t }, i) => {
    const f = ribs.length > 1 ? i / (ribs.length - 1) : 0.5;
    for (const side of [-1, 1]) {
      const E = (j: number) => dice(i * 2 + (side + 1) / 2, j, k + 21), full = (24 + 17 * sin(PI * (0.2 + 0.62 * f))) * z * (0.9 + 0.2 * E(1)), snapped = E(2) < 0.22 ? 0.45 + 0.2 * E(3) : 0, r = 1.32 * z, sweep = 0.32 + 0.25 * f + 0.1 * (E(4) - 0.5);
      const at = (q: number, slip = 0): Knot => {
        // An arc over the ground: out from the spine first, then more and more to the tail.
        const a = q * 1.05, out = 3.2 * z + (full * sin(a)) / 1.05, behind = full * (sweep * q + 0.42 * (1 - cos(a))), high = 0.5 + 0.44 * sin(PI * min(1, 0.12 + 0.62 * q)) - 0.62 * max(0, q - 0.55) ** 1.4, w = r * (1.05 - 0.42 * q);
        const [s, v] = point(t, side * (out + slip));
        return [s - way * (behind + slip * 0.6), v, high * B - w, w];
      };
      const line2 = Array.from({ length: 11 }, (_, q) => at(q / 10));
      if (!snapped) add(line2);
      else {
        // A broken rib: its end has slid aside.
        const n = round(snapped * 10);
        add(line2.slice(0, n + 1));
        add(Array.from({ length: 10 - n }, (_, q) => at((q + n + 1) / 10, 1.6 * z)));
      }
    }
  });
  // ---- hips: two blades beside the spine ----
  const hip = spine.filter((q) => q.kind === 2), hips = hip.length ? (hip[0].t + hip.at(-1)!.t) / 2 : neck + back * 0.65;
  for (const side of [-1, 1]) {
    const blade = [[-8, 4.6], [-5, 6.6], [0, 7.2], [5, 6], [8.5, 4]].map(([q, y], i): Knot => { const [s, v] = point(hips + q * z, side * y * z), w = [1.3, 2, 2.3, 1.9, 1.1][i] * z; return [s, v, B * (0.7 - 0.05 * abs(i - 2)) - w, w]; });
    if (B * 2 > z) add(blade);
  }
  // ---- legs, claws and loose bones in the strips beside it ----
  const others = all.filter((q) => q !== main && q.room > 11), ribFrom = neck + back * 0.17, ribTo = neck + back * 0.6;
  let id = 0;
  for (const q of others) {
    const beside = min(abs(q.from - axis), abs(q.to - axis)) < main.room, [lo, hi] = roomIn(q, 1.2), v = (lo + hi) / 2, tall = hi - lo;
    // Where the ribs come across there is no room for more.
    const free = (beside ? [[from + 5, S(way > 0 ? ribTo + 9 * z : ribFrom - 2 * z)], [S(way > 0 ? ribFrom - 2 * z : ribTo + 9 * z), to - 5]] : [[from + 5, to - 5]]).filter(([a, b]) => b - a > 12);
    for (const [a, b] of free) {
      const n = max(1, floor((b - a) / (44 * z)));
      for (let i = 0; i < n; i++) {
        const E = (j: number) => dice(id, j, k + 31), cell = (b - a) / n, s = a + cell * (i + 0.5), what = (id + (dice(1, 3, k) < 0.5 ? 1 : 0)) % 3, size = min(36 * z, cell - 4), steep = (E(1) < 0.5 ? -1 : 1) * min(0.6, max(0.1, asin(clamp((tall - 7 * z) / size, 0, 0.55))) * (0.5 + 0.5 * E(2)));
        id++;
        if (what === 0) long(s, v, steep + (E(3) < 0.5 ? PI : 0), size, min(1.75 * z, size * 0.055));
        else if (what === 1) {
          // Shin and calf bone side by side.
          const c = cos(steep), y = sin(steep), thick = min(1.35 * z, size * 0.045);
          long(s - y * 1.7 * z, v + c * 1.7 * z, steep, size * 0.95, thick, 0.03);
          add([-0.45, -0.2, 0.1, 0.42].map((t, j): Knot => { const w = z * [0.95, 0.6, 0.55, 0.85][j]; return [s + t * size * c + y * 2.6 * z, v + t * size * y - c * 2.6 * z, B * (0.6 - 0.12 * j) - w, w]; }));
        } else {
          // A foot: three toes of small bones, each with a claw.
          const dir = E(4) < 0.5 ? 1 : -1, u = min(1, size / (26 * z), tall / (19 * z)) * z, s0 = s - dir * 12 * u;
          for (const [j, turn] of [-0.42, 0, 0.42].entries()) {
            let x = 0, a = turn;
            for (let m = 0; m < 4; m++) {
              const part = [8.5, 5.4, 4.2, 5][m] * u * (j === 1 ? 1.1 : 0.92), r = [1.25, 1.1, 0.95, 1][m] * u, x0 = x + 0.9 * u, x1 = x + part - 0.7 * u, at = (q: number, w: number, h: number, side = 0): Knot => [s0 + dir * (q * cos(a) - side * sin(a)), v + (j - 1) * 2.1 * u + q * sin(a) + side * cos(a), B * h - w, w];
              const h = 0.78 - 0.07 * m;
              if (m < 3) { add([at(x0, r * 1.3, h), at((x0 + x1) / 2, r * 0.75, h - 0.07), at(x1, r * 1.2, h)]); }
              else add([at(x0, r * 1.2, h), at(x0 + part * 0.45, r * 0.95, h + 0.04, 0.5 * u), at(x0 + part, r * 0.35, h - 0.12, -0.5 * u)]);
              x += part;
            }
          }
        }
      }
    }
  }
  // A few splinters and teeth lie about.
  for (let i = 0; i < round((length * site.half) / 500); i++) {
    const s = from + 5 + (length - 10) * dice(i, 1, k + 41), q = all[floor(dice(i, 2, k + 41) * all.length)], [lo, hi] = roomIn(q, 2), v = lo + (hi - lo) * dice(i, 3, k + 41), a = dice(i, 4, k + 41) * TAU, l = 2.4 * z * (0.6 + dice(i, 5, k + 41)), w = 0.7 * z;
    if (hypot(s - cs, v - cv) < skull * 0.8) continue;
    add([[s - cos(a) * l, clamp(v - sin(a) * l, lo, hi), 0.45 * B - w, w], [s + cos(a) * l, clamp(v + sin(a) * l, lo, hi), 0.36 * B - w, w * 0.6]]);
  }
  const heap = new Heap(list);
  return ({ x, y }) => {
    const top = heap.top(x, y), made = MADE;
    // No sand in the eye sockets: they look back at you.
    if (made === OFFROAD_STUFF.dark && top >= 0) return [0, made, top, made];
    const ripple = sandAt(x, y, k + 51), drift = 0.5 + 0.7 * wave(x / 31, y / 23, k + 52);
    return [max(0, B * (0.1 + 0.2 * clamp(drift, 0, 1)) + D * 0.75 * ripple), SOIL, top, made];
  };
};

// ---- a level crossing: rails, sleepers and planks between them ----
const rails: Maker = (p) => {
  const { site, k, B, D, mid, run, ends, lay, strips } = p, list: Thing[] = [], half = site.half, gauge = 22.5, plank = [min(half, ends[0] ? half - 3.5 : half), max(-half, ends[1] ? -half + 3.5 : -half)];
  for (let v = -half - 2, i = 0; v < half + 2; v += 2.75, i++)
    for (const side of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const E = (q: number) => dice(i * 10 + j + (side > 0 ? 5 : 0), q, k + 1), a = 35.6 + j * 2.7 + (E(1) - 0.5) * 1.8, at = v + (E(2) - 0.5) * 1.8;
        if (a > run - 3 || strips(mid).every((q) => at < q.from + 1.2 || at > q.to - 1.2)) continue;
        list.push(lump(p, mid + side * a, at, 1.5 + 0.8 * E(3), B * (0.62 - 0.075 * j + 0.13 * E(4)), i * 20 + j + (side > 0 ? 10 : 0), stone, 0.35));
      }
  // Ends of sleepers stick out of the ballast.
  for (let v = round(-half / 19) * 19; v < half; v += 19) for (const side of [-1, 1]) {
    const me = round(v / 19) * 2 + (side > 0 ? 1 : 0) + 90, wide = 4 + 0.5 * dice(me, 1, k + 2), out = 5 + 1.4 * dice(me, 2, k + 2);
    if (35 + out > run - 2) continue;
    list.push(lay(mid + side * 35, v, 0, 9, (x0, y) => {
      const x = x0 * side, e = min(out - x + 0.3 * wave(y / 1.5, me, k + 3), wide - abs(y));
      if (e <= 0 || x < -2) return -1;
      const g = grain(x + me * 40, y, k + 4), heart = hypot(out - x, y - 1);
      MADE = tone(wood, 0.5 - 0.6 * g + 0.2 * wave(x / 3, y / 3 + me, k + 5));
      return B * 0.66 - rolled(e, 0.6) - D * (0.55 * g + (heart < 3 ? 0.15 * (0.5 + 0.5 * cos(heart * 5)) : 0));
    }));
  }
  const heap = new Heap(list);
  // The planks between the rails and beside them: their edges, from the inside out.
  const seams = [-19.6, -13.1, -6.4, 0.2, 6.6, 13, 19.6], out = [24.3, 29.4, 34.6];
  return ({ s: s0, v, x, y }) => {
    const s = s0 - mid, a = abs(s), r = a - gauge, soil = max(0, B * (0.24 + 0.1 * ease((46 - a) / 8)) + D * 0.6 * soilAt(x, y, k + 6, 0.35)), ground = SOIL;
    if (abs(r) < 1.45) {
      // The head of the rail: bright where wheels run, brown at its edges.
      const e = 1.45 - abs(r), shine = ease((e - 0.25) * 3), rust = wave(v / 3.4, r, k + 7);
      return [0, ground, B - rolled(e, 0.5) - D * (1 - shine) * 0.15 * abs(rust), tone(steel, 0.1 + 0.85 * shine + 0.12 * rust)];
    }
    if (a > 34.6) { const top = heap.top(x, y); return [soil, ground, top, MADE]; }
    if (v > plank[0] || v < plank[1]) return [soil, ground, -1, 0];
    const inner = a < gauge, list2 = inner ? seams : out, q = inner ? s : a;
    let i = 0;
    while (i < list2.length - 2 && q > list2[i + 1]) i++;
    const lo = list2[i], hi = list2[i + 1], me = i + (inner ? 0 : s > 0 ? 20 : 30), across = min(q - lo, hi - q);
    // The groove for the flange of the wheel, beside each rail.
    if (across < 0) return [0, ground, 0.36 * B, OFFROAD_STUFF.dark];
    const long = 50 + 16 * dice(me, 1, k + 8), t = v / long + dice(me, 2, k + 8), n = floor(t), id = dice(me, n, k + 9), end = min(t - n, n + 1 - t) * long, edge = min(across - 0.25, end - 0.25, plank[0] - v, v - plank[1]) + (D ? 0.25 * wave(v / 3.1, me, k + 10) * ease(1.6 - across) : 0);
    if (edge <= 0) return [0, ground, 0.42 * B, OFFROAD_STUFF.dark];
    const c = (q - (lo + hi) / 2), g = grain(v + me * 71, c + id * 40, k + 11), bolt = hypot(c, end - 3.4), check = end < 11 ? abs(c - (id - 0.5) * 3 + 0.05 * end) : 9, split = check < 0.35 * (1 - end / 11) ? 1 : 0, spike = end < 8 ? 9 : hypot(c, (v / 19 - round(v / 19)) * 19);
    let h = B * (0.84 + 0.06 * id) - rolled(edge, 0.7), light = 0.38 + 0.4 * id - 0.55 * g + 0.25 * wave(v / 13, c / 3 + me, k + 12);
    h -= D * (0.65 * g + 0.9 * split + 0.3 * ease(1.5 * wave(v / 9, c / 3 + me, k + 13)));
    const head = min(bolt, spike);
    if (head < 1.25) { h = B * (0.86 + 0.06 * id) - D * (head < 0.85 ? 0.35 - 0.25 * sqrt(1 - (head / 0.86) ** 2) : 1.1); return [0, ground, h, head < 0.85 ? tone(steel, 0.35) : tone(wood, 0.05)]; }
    if (split) light = 0;
    return [0, ground, h, tone(wood, light)];
  };
};

// ---- a cattle grid: steel tubes over a pit, in a concrete frame ----
const grid: Maker = ({ k, B, D, mid }) => {
  const pitch = 7.4, r = 2.45, inside = 29.6, outside = 35;
  return ({ s: s0, v, x, y }) => {
    const s = s0 - mid, a = abs(s);
    if (a > outside + 0.7 * wave(v / 7, s > 0 ? 1 : 5, k)) {
      // Trodden earth, with the prints of hooves before the grid.
      const loose = soilAt(x, y, k + 1, 0.16), ground = SOIL;
      cells(x / 9, y / 9, k + 2);
      const cx = CX * 9, cy = CY * 9, turn = (ID - 0.7) * 2, X = cx * cos(turn) - cy * sin(turn), Y = cy * cos(turn) + cx * sin(turn);
      // Two pointed halves, closer together at the toes.
      const print = ID > 0.45 ? hypot(X / 2.1, (abs(Y) - 0.95 + 0.14 * X) / (0.8 - 0.16 * X)) : 9, hoof = ease((1 - print) * 3.5), rim = print < 2 ? exp(-(((print - 1.35) / 0.25) ** 2)) : 0;
      return [max(0, B * 0.62 + 0.1 * B * wave(x / 19, y / 17, k + 3) + D * (0.6 * loose - 0.95 * hoof + 0.15 * rim)), hoof > 0.4 ? tone(earth, 0.08) : ground, -1, 0];
    }
    if (a > inside) {
      // The frame: cast concrete with worn, chipped edges and seams; bolts hold the steel.
      const w = outside - inside, q = a - inside, seg = v / 31 + 0.5 + (s > 0 ? 0.35 : 0), joint = abs(seg - round(seg)) * 31, chip = ease((wave(v / 5, s > 0 ? 3 : 8, k + 4) - 0.2) * 4), e = min(q + 0.25, w - q + 0.7 * wave(v / 7, s > 0 ? 1 : 5, k), joint - 0.05) - 0.8 * chip * (q > w / 2 ? 1 : 0);
      const pore = ease((wave(x / 1.5, y / 1.5, k + 5) - 0.33) * 4), stain = wave(v / 4.5, s / 9, k + 6), bolt = hypot(q - 1.9, (v / 15.5 - round(v / 15.5)) * 15.5);
      let h = B * 0.93 - (e < 0 ? 0.9 : rolled(e, 0.6)) - D * (0.45 * pore + 0.2 * abs(wave(x / 4, y / 4, k + 7)));
      if (bolt < 2) { h = B * 0.93 + D * 0.15; if (bolt < 1.15) h = B * 0.93 + min(0.07 * B, D * 0.6); return [0, 0, h, tone(steel, bolt < 1.15 ? 0.6 : 0.22)]; }
      return [0, 0, h, e < 0 ? OFFROAD_STUFF.dark : tone(concrete, 0.6 + 0.3 * stain - 0.4 * pore)];
    }
    const i = clamp(round(s / pitch), -3, 3), bow = 0.25 * sin(v / 31 + i * 2), d = abs(s - i * pitch - bow) / r, beam = abs((v / 24 - floor(v / 24) - 0.5) * 24);
    if (d < 1) {
      const rust = 0.55 * wave(v / 9, i * 3 + d, k + 8) + 0.35 * wave(v / 2.3, i * 5 + d * 2, k + 9), worn = ease((0.62 - d) * 3), weld = d > 0.55 ? exp(-(((beam - 2.4) / 0.7) ** 2)) : 0, scale = ease((rust - 0.12) * 5) * (1 - 0.8 * worn);
      const h = B * (1 - 0.03 * dice(i, 3, k)) - r * 1.05 * (1 - sqrt(1 - d * d)) - D * (0.35 * scale + 0.1 * abs(rust)) + D * 0.6 * weld * (0.7 + 0.3 * sin(v * 5));
      return [0, 0, max(0, h), tone(steel, 0.35 + 0.65 * worn - 0.5 * scale + 0.15 * rust)];
    }
    // Down in the pit: the beams that carry the tubes, and mud with leaves.
    if (beam < 2.2) return [0, 0, 0.42 * B - D * 0.3 * abs(wave(s / 2, v / 2, k + 10)), tone(steel, 0.05)];
    return [max(0, 0.03 * B + D * 0.3 * soilAt(x, y, k + 11, 0.3)), OFFROAD_STUFF.dark, -1, 0];
  };
};

// ---- a tray for real grass, sand or gravel ----
const tray: Maker = ({ o, site, B, from, to }) => {
  const clear = site.gutter + o.offroadFree, deep = min(0.5, 0.2 * B);
  return ({ s, v, x, y, u }) => {
    let edge = min(u - clear, site.half - abs(v), s - from, to - s);
    if (o.offroadWidth === 'strip') edge = min(edge, clear + o.offroadStrip - u);
    // The floor stays plain: it is there to be filled.
    if (edge >= 2) return [0, OFFROAD_STUFF.grass, -1, 0];
    // An edging of small stones, all as high as the tray.
    const along = min(s - from, to - s) < min(u - clear, site.half - abs(v)) ? v : s, q = along / 8.5 + 0.12 * wave(along / 9, 2, 3), gap = abs(q - round(q)) * 8.5, id = dice(floor(q), 5, 3);
    const pit = ease((wave(x / 1.3, y / 1.3, 4) - 0.35) * 4), joint = gap < 0.5 ? 1 - gap / 0.5 : 0;
    return [0, 0, B - deep * (joint + 0.35 * pit), tone(stone, 0.35 + 0.5 * id - 0.35 * joint - 0.2 * pit)];
  };
};

const MAKERS: Readonly<Record<string, Maker>> = { logs, humps, steps, tyres, boards, sacks, bricks, bones, rails, grid, tray };
export const isThing = (type: string) => Object.hasOwn(MAKERS, type);

/**
 * The ground of a piece with things on it. `top` is the height asked for: the
 * highest place gets exactly that.
 */
export function thingsGround(input: OffroadInput, site: OffroadSite, top: number): Ground {
  const o = offroadSettings(input), { length: L, half, radius: R } = site, patch = o.offroadRun === 'patch', [from, to] = offroadSpan(o, L), run = to - from, clear = site.gutter + o.offroadFree;
  const strip = o.offroadWidth === 'strip', slope = o.offroadRim === 'slope' && !strip, falls: [boolean, boolean] = [slope && !offroadBankOn(input, 'outer'), slope && !offroadBankOn(input, 'inner')];
  // Beside a side piece they end before the edge too: only the ground goes on down.
  const ends: [boolean, boolean] = [falls[0] || (!strip && offroadBankOn(input, 'outer')), falls[1] || (!strip && offroadBankOn(input, 'inner'))];
  const taper = slotTaper(input, site, top), B = top - OFFROAD_SKIN, D = min(1.25, 0.45 * B) * (o.offroadRough / 100) ** 0.62;
  const plan = (s: number, v: number): [number, number] => (R ? [(R + v) * sin(s / R), (R + v) * cos(s / R) - R] : [s, v]);
  const lanesAt = (s: number) => [...site.lanes(s)].sort((a, b) => a - b), mid0 = lanesAt(0), still = [-0.5, -0.2, 0.3, 0.5].every((t) => lanesAt(t * L).every((v, i) => abs(v - mid0[i]) < 1e-9));
  const strips = (s: number) => offroadStrips(o, site, s).map(({ from: a, to: b }) => ({ from: a, to: b, ends: [ends[1] && a <= -half + 0.01, ends[0] && b >= half - 0.01] as [boolean, boolean] }));
  const make = MAKERS[o.offroadType]({
    o, site, z: o.offroadSize / 8, k: o.offroadSeed * 17, B, D, from, to, mid: (from + to) / 2, run: run / 2, rows: logRows(o, L), strips, ends, plan,
    lay: (s, v, a, r, up) => { const [x, y] = plan(s, v), q = a - (R ? s / R : 0); return { x, y, c: cos(q), s: sin(q), r, up }; },
  });
  // Edges of the pads that are neither a slot nor the side of the road: half way to the next lane.
  const open = still ? offroadStrips(o, site, 0).flatMap((q) => [q.from, q.to]).filter((v) => abs(v) < half - 0.01 && mid0.every((lane) => abs(abs(v - lane) - clear) > 0.01)) : [];
  const here: Here = { s: 0, v: 0, x: 0, y: 0, u: 0, turn: 0, cut: Infinity };
  let order = mid0, last = NaN, right = false, outside = false, least = 0;
  const look = (s: number, v: number) => {
    if (!still && s !== last) { order = lanesAt(s); last = s; }
    let u = Infinity, n = 0;
    for (const lane of order) { if (v > lane) n++; const d = abs(v - lane); if (d < u) { u = d; right = v > lane; } }
    outside = n === 0 || n === order.length;
    here.s = s; here.v = v; here.u = u; here.turn = n % 2;
    if (R) { here.x = (R + v) * sin(s / R); here.y = (R + v) * cos(s / R) - R; } else { here.x = s; here.y = v; }
    // Down to the slot: a loose part that prints standing stays thick at the edge it stands on.
    least = taper.fused ? 0 : n === 0 || right ? taper.foot : 0.2;
    let cut = taper.wide ? (least + ((1 - least) * (u - clear)) / taper.wide) * B : Infinity;
    const edge = (d: number) => { if (d < 2.5) cut = min(cut, (0.08 + (0.92 * d) / 2.5) * B); };
    if (outside && falls[v > 0 ? 0 : 1]) edge(half - abs(v));
    for (const q of open) edge(abs(v - q));
    here.cut = max(0, cut);
    return here;
  };
  const tidy = o.offroadType === 'tray';
  let highest = 0.01;
  const step = clamp(sqrt((run * half) / 4500), 1.2, 3), inset = min(6, run / 4);
  if (!tidy) for (const { from: a, to: b } of offroadStrips(o, site)) for (let v = a + 1; v < b; v += step) for (let s = from + inset; s <= to - inset; s += step) { const [soil, , thing] = make(look(s, v)); highest = max(highest, soil, thing); }
  const size = tidy ? 1 : B / highest, between = o.offroadBetween / 100, joint = (o.offroadJoin / 100) * B, blend = min(22, run / 4), out = min(o.offroadOut, run / 2);
  return (s, v) => {
    const at = look(s, v), { u, cut } = at, laid = make(at), [soil, , thing, made] = laid;
    let ground = laid[1];
    if (tidy) return [OFFROAD_SKIN + max(soil, thing), thing > soil ? made : ground];
    const across = (between + (1 - between) * ease((u - clear) / 11)) * (outside ? 1 - (o.offroadFall / 100) * ease((u - clear) / 32) : 1);
    let h = min(B, soil * size) * across, t = thing * size * across, fade = 1, near = Infinity;
    for (const [d, how] of [[s - from, o.offroadStart], [to - s, o.offroadEnd]] as const) {
      // Runs on: the soil comes to the height that all pieces share, and no thing stands above that at the joint.
      if (how === 'on' && !patch) { h = joint * across + (h - joint * across) * ease(d / blend); near = min(near, d); }
      else if (how === 'out') { fade = min(fade, ease(d / out)); t *= ease(d / (out * 0.45)); }
    }
    let side = 1;
    const uneven = () => 0.6 + 0.8 * noise(s / 17, v > 0 ? 3 : 8, o.offroadSeed + 60);
    if (strip) { const d = clear + o.offroadStrip - u; side = ease(d / min(o.offroadStrip / 2, max(0.1, o.offroadRimWidth * 0.6 * uneven()))); t = min(t, (0.08 + (0.92 * max(0, d)) / 2.5) * B); }
    else if (outside && falls[v > 0 ? 0 : 1]) side = ease((half - abs(v)) / max(0.1, o.offroadRimWidth * uneven()));
    const edge = taper.wide ? ease(least + ((1 - least) * (u - clear)) / (taper.wide * (taper.fused ? 1.1 : 0.7 + 0.6 * noise(s / 9, right ? 5 : 2, o.offroadSeed + 61)))) : 1;
    h *= fade * side * edge;
    t = min(t, joint * across * side * edge + max(0, near) * 0.9);
    // Where the soil has run out, no stones stick out of it.
    if (ground >= pebble && fade * side * edge < 0.45) ground = tone(earth, 0.5);
    t = min(t, cut);
    return t > h ? [min(top, OFFROAD_SKIN + t), made] : [min(top, OFFROAD_SKIN + h), ground];
  };
}
