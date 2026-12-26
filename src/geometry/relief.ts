// The hills of a ground: heights painted on the plan, kept in a grid, and
// where rock was painted. Nothing here knows about solids: ground-hills.ts
// bends the ground's pieces to it, the Track Planner paints it.
import type { Vec2 } from '../types.ts';

/** Distance between two places of the grid, mm. */
export const CELL = 8;
export const HILL_RANGE = Object.freeze([-90, 250] as const); // mm from the ground's own top
const MOST = 400000; // places in a grid: a table of 5 by 5 m

/**
 * A grid: heights in mm above the ground's own top, and how much of it is rock
 * (0 to 1), at (i0 + i, j0 + j) times CELL. Outside it all is flat.
 */
export interface Relief {
  i0: number;
  j0: number;
  cols: number;
  rows: number;
  high: Float32Array;
  rock: Float32Array;
}
/** As a layout file has it: its place and size, and its heights (tenths of mm) and rock (hundredths) in base64. */
export interface SavedRelief {
  i: number;
  j: number;
  cols: number;
  rows: number;
  high: string;
  rock: string;
}
export const flatRelief = (): Relief => ({ i0: 0, j0: 0, cols: 0, rows: 0, high: new Float32Array(0), rock: new Float32Array(0) });
export const isFlat = (r: Relief | null | undefined) => !r || !r.cols;

/** The same grid with room for these places as well. */
function roomy(r: Relief, i0: number, j0: number, i1: number, j1: number): Relief {
  if (r.cols) {
    i0 = Math.min(i0, r.i0);
    j0 = Math.min(j0, r.j0);
    i1 = Math.max(i1, r.i0 + r.cols - 1);
    j1 = Math.max(j1, r.j0 + r.rows - 1);
  }
  const cols = i1 - i0 + 1,
    rows = j1 - j0 + 1;
  if (cols * rows > MOST) throw Error('The hills reach too far apart. Use a second ground for the other end.');
  const out: Relief = { i0, j0, cols, rows, high: new Float32Array(cols * rows), rock: new Float32Array(cols * rows) };
  for (let j = 0; j < r.rows; j++) {
    const to = (j + r.j0 - j0) * cols + r.i0 - i0;
    out.high.set(r.high.subarray(j * r.cols, (j + 1) * r.cols), to);
    out.rock.set(r.rock.subarray(j * r.cols, (j + 1) * r.cols), to);
  }
  return out;
}
const at = (r: Relief, grid: Float32Array, i: number, j: number) => {
  const a = i - r.i0,
    b = j - r.j0;
  return a < 0 || b < 0 || a >= r.cols || b >= r.rows ? 0 : grid[b * r.cols + a];
};
/** A grid read between its places: a soft curve that never rises over what was painted. */
function read(r: Relief, grid: Float32Array, x: number, y: number) {
  const u = x / CELL,
    v = y / CELL,
    i = Math.floor(u),
    j = Math.floor(v);
  if (i < r.i0 - 2 || j < r.j0 - 2 || i > r.i0 + r.cols + 1 || j > r.j0 + r.rows + 1) return 0;
  const weigh = (t: number) => [((1 - t) * (1 - t) * (1 - t)) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, (t * t * t) / 6];
  const a = weigh(u - i),
    b = weigh(v - j);
  let sum = 0;
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) sum += a[p] * b[q] * at(r, grid, i + p - 1, j + q - 1);
  return sum;
}
export const heightAt = (r: Relief, x: number, y: number) => read(r, r.high, x, y);
export const rockAt = (r: Relief, x: number, y: number) => read(r, r.rock, x, y);

// ---- Painting ----
export const BRUSHES = Object.freeze([
  ['raise', 'Raise'],
  ['lower', 'Lower'],
  ['level', 'Level off'],
  ['smooth', 'Smooth'],
  ['rock', 'Rock'],
  ['soil', 'No rock'],
] as const);
export type Brush = (typeof BRUSHES)[number][0];
/** One dab: where, how wide (radius, mm), how much (mm, or 0 to 1 for the brushes that blend), and the height to level off to. */
export interface Dab {
  brush: Brush;
  at: Vec2;
  radius: number;
  amount: number;
  level?: number;
}
const soft = (t: number) => (t >= 1 ? 0 : (1 - t * t) * (1 - t * t));
const bounded = (v: number) => Math.min(HILL_RANGE[1], Math.max(HILL_RANGE[0], v));
/** Paints dabs over each other, one after the other. The relief given stays as it was. */
export function paint(relief: Relief, dabs: readonly Dab[]): Relief {
  if (!dabs.length) return relief;
  const span = (k: 0 | 1, s: -1 | 1) => dabs.map((d) => (s < 0 ? Math.floor((d.at[k] - d.radius) / CELL) : Math.ceil((d.at[k] + d.radius) / CELL)));
  const least = (l: number[]) => l.reduce((a, b) => Math.min(a, b), Infinity),
    most = (l: number[]) => l.reduce((a, b) => Math.max(a, b), -Infinity);
  const r = roomy(relief, least(span(0, -1)), least(span(1, -1)), most(span(0, 1)), most(span(1, 1)));
  for (const d of dabs) {
    const n = Math.ceil(d.radius / CELL),
      ci = Math.round(d.at[0] / CELL),
      cj = Math.round(d.at[1] / CELL),
      before = d.brush === 'smooth' ? r.high.slice() : r.high;
    for (let j = Math.max(cj - n, r.j0); j <= Math.min(cj + n, r.j0 + r.rows - 1); j++)
      for (let i = Math.max(ci - n, r.i0); i <= Math.min(ci + n, r.i0 + r.cols - 1); i++) {
        const w = soft(Math.hypot(i * CELL - d.at[0], j * CELL - d.at[1]) / d.radius);
        if (!w) continue;
        const k = (j - r.j0) * r.cols + i - r.i0,
          blend = Math.min(1, w * d.amount);
        if (d.brush === 'raise') r.high[k] = bounded(r.high[k] + w * d.amount);
        else if (d.brush === 'lower') r.high[k] = bounded(r.high[k] - w * d.amount);
        else if (d.brush === 'level') r.high[k] += ((d.level ?? 0) - r.high[k]) * blend;
        else if (d.brush === 'rock') r.rock[k] = Math.max(r.rock[k], Math.min(1, w * 2 * d.amount));
        else if (d.brush === 'soil') r.rock[k] = Math.min(r.rock[k], 1 - Math.min(1, w * 2 * d.amount));
        else {
          let sum = 0;
          for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) sum += at(r, before, i + p, j + q);
          r.high[k] += (sum / 9 - before[k]) * blend;
        }
      }
  }
  return trimmed(r);
}
/** Ready shapes to drop: each is laid over what is there, the higher one showing (the lower one, for a hollow). */
export const SHAPES = Object.freeze([
  ['hill', 'Hill'],
  ['ridge', 'Ridge'],
  ['plateau', 'Plateau'],
  ['bank', 'Bank'],
  ['hollow', 'Hollow'],
  ['pond', 'Pond'],
] as const);
export type HillShape = (typeof SHAPES)[number][0];
export interface Drop {
  shape: HillShape;
  at: Vec2;
  /** Across, mm; a ridge and a bank are three times as long as they are wide. */
  size: number;
  height: number;
  /** Degrees. */
  turn: number;
}
export function dropShape(relief: Relief, d: Drop): Relief {
  const long = d.shape === 'ridge' || d.shape === 'bank' ? 1.5 : 0.5,
    reach = d.size * Math.hypot(long, 0.5) + CELL,
    t = (d.turn * Math.PI) / 180,
    down = d.shape === 'hollow' || d.shape === 'pond';
  const r = roomy(relief, Math.floor((d.at[0] - reach) / CELL), Math.floor((d.at[1] - reach) / CELL), Math.ceil((d.at[0] + reach) / CELL), Math.ceil((d.at[1] + reach) / CELL));
  const ease = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
  for (let j = 0; j < r.rows; j++)
    for (let i = 0; i < r.cols; i++) {
      const x = (i + r.i0) * CELL - d.at[0],
        y = (j + r.j0) * CELL - d.at[1],
        u = (x * Math.cos(t) + y * Math.sin(t)) / d.size,
        v = (-x * Math.sin(t) + y * Math.cos(t)) / d.size;
      // How far from its middle (a point, or a line along it): 0 there, 1 at its foot.
      const off = long > 1 ? Math.hypot(Math.max(0, Math.abs(u) - 1), v) * 2 : Math.hypot(u, v) * 2;
      if (off >= 1) continue;
      let h = 0;
      if (d.shape === 'hill' || d.shape === 'ridge' || d.shape === 'hollow') h = ease(1 - off);
      else if (d.shape === 'plateau') h = ease((1 - off) / 0.4);
      else if (d.shape === 'pond') h = ease((1 - off) / 0.3);
      // A bank: steep at the front, a long slope behind.
      else h = v < 0 ? ease((1 - off) / 0.35) : ease(1 - off);
      const k = j * r.cols + i;
      r.high[k] = bounded(down ? Math.min(r.high[k], -h * d.height) : Math.max(r.high[k], h * d.height));
    }
  return trimmed(r);
}

const FAINT = 0.05;
/** Without the rows and columns round it where nothing is painted. */
function trimmed(r: Relief): Relief {
  let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let j = 0; j < r.rows; j++)
    for (let i = 0; i < r.cols; i++) {
      const k = j * r.cols + i;
      if (Math.abs(r.high[k]) < FAINT) r.high[k] = 0;
      if (r.rock[k] < 0.01) r.rock[k] = 0;
      if (r.high[k] || r.rock[k]) { a = Math.min(a, i); b = Math.min(b, j); c = Math.max(c, i); d = Math.max(d, j); }
    }
  if (c < a) return flatRelief();
  if (!a && !b && c === r.cols - 1 && d === r.rows - 1) return r;
  const cols = c - a + 1,
    rows = d - b + 1,
    cut = (g: Float32Array) => { const out = new Float32Array(cols * rows); for (let j = 0; j < rows; j++) out.set(g.subarray((j + b) * r.cols + a, (j + b) * r.cols + a + cols), j * cols); return out; };
  return { i0: r.i0 + a, j0: r.j0 + b, cols, rows, high: cut(r.high), rock: cut(r.rock) };
}
/** The lowest and the highest of it, the flat round it counted. */
export function rangeOf(r: Relief): [low: number, high: number] {
  let lo = 0, hi = 0;
  for (const v of r.high) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo, hi];
}

// ---- Kept in a layout ----
const toText = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
export function saveRelief(r: Relief): SavedRelief | null {
  if (isFlat(r)) return null;
  const high = new Uint8Array(r.high.length * 2);
  r.high.forEach((v, k) => { const n = Math.round(v * 10) & 0xffff; high[2 * k] = n & 255; high[2 * k + 1] = n >> 8; });
  return { i: r.i0, j: r.j0, cols: r.cols, rows: r.rows, high: toText(high), rock: r.rock.some(Boolean) ? toText(Uint8Array.from(r.rock, (v) => Math.round(v * 100))) : '' };
}
// any: from a file, checked here.
export function loadRelief(input: any): Relief {
  if (input === null || input === undefined) return flatRelief();
  const bad = () => Error('Invalid hills in the layout file.');
  const { i, j, cols, rows, high, rock } = typeof input === 'object' ? input : ({} as any);
  if (![i, j].every((v) => Number.isInteger(v) && Math.abs(v) < 1e5) || ![cols, rows].every((v) => Number.isInteger(v) && v > 0) || cols * rows > MOST || typeof high !== 'string' || typeof rock !== 'string') throw bad();
  const bytes = (s: string) => { try { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { throw bad(); } };
  const h = bytes(high), k = bytes(rock), n = cols * rows;
  if (h.length !== 2 * n || (k.length && k.length !== n)) throw bad();
  const out: Relief = { i0: i, j0: j, cols, rows, high: new Float32Array(n), rock: new Float32Array(n) };
  for (let q = 0; q < n; q++) {
    out.high[q] = bounded((((h[2 * q] | (h[2 * q + 1] << 8)) << 16) >> 16) / 10);
    if (k.length) out.rock[q] = Math.min(1, k[q] / 100);
  }
  return out;
}

// ---- On the plan ----
/** Lines of equal height, `every` mm apart, as short straight pieces: [height, x0, y0, x1, y1]. */
export function contours(r: Relief, every: number): [number, number, number, number, number][] {
  const out: [number, number, number, number, number][] = [],
    [lo, hi] = rangeOf(r);
  for (let j = r.j0 - 2; j <= r.j0 + r.rows; j++)
    for (let i = r.i0 - 2; i <= r.i0 + r.cols; i++) {
      const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]): Vec2 => [a * CELL, b * CELL]),
        h = p.map(([x, y]) => heightAt(r, x, y)),
        from = Math.min(...h),
        to = Math.max(...h);
      for (let n = Math.ceil(Math.max(lo, from) / every); n * every < Math.min(hi, to); n++) {
        // Not at the flat itself, which is not a line but all the ground round it.
        const level = n ? n * every : 0.01 * every;
        const hits: Vec2[] = [];
        for (let q = 0; q < 4; q++) {
          const a = h[q] - level, b = h[(q + 1) % 4] - level;
          if (a > 0 !== b > 0) { const t = a / (a - b), s = p[q], e = p[(q + 1) % 4]; hits.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]); }
        }
        for (let q = 0; q + 1 < hits.length; q += 2) out.push([n * every, ...hits[q], ...hits[q + 1]]);
      }
    }
  return out;
}
// Low to high: water, meadow, straw, earth, snow.
const HEAT: readonly (readonly [number, number, number])[] = [[52, 104, 160], [112, 160, 150], [120, 142, 92], [206, 182, 96], [190, 110, 62], [236, 226, 214]];
/** The colour of a height between the lowest and the highest, the flat always the same green. */
export function heat(h: number, lo: number, hi: number): [number, number, number] {
  const t = h < 0 ? 2 - 2 * Math.min(1, h / Math.min(-1, lo)) : 2 + 3 * Math.min(1, h / Math.max(1, hi)),
    i = Math.min(HEAT.length - 2, Math.floor(t)),
    f = t - i;
  return [0, 1, 2].map((k) => Math.round(HEAT[i][k] + (HEAT[i + 1][k] - HEAT[i][k]) * f)) as [number, number, number];
}
