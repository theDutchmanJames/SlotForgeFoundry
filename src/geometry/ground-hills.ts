// Bends the pieces of a ground to the heights painted on it (relief.ts). A
// piece is made flat first, with its texture, holes and ribs; then every point
// moves straight up or down. So nothing overhangs, a hole stays upright, and
// the pieces meet as they did: the height depends on the place alone.
import { painted } from './building-texture.ts';
import { CELL, heightAt, isFlat, rockAt, type Relief } from './relief.ts';
import { noise } from './rock-gallery.ts';
import { slopedAt, type SlopedGround } from './slope-plinth.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

export const ROCKS = Object.freeze([
  ['rough', 'Rough rock'],
  ['layers', 'Rock in layers'],
  ['boulders', 'Boulders'],
] as const);
export interface HillSettings {
  /** Beside the track it stays level this far, and rises over so much more. */
  hillFlat: number;
  hillEase: number;
  /** Steeper than this many degrees it is rock; 90: only where rock is painted. */
  rockFrom: number;
  rockKind: (typeof ROCKS)[number][0];
  /** How far crags, ledges or boulders stand out, mm. */
  rockRough: number;
}
export const HILL_DEFAULTS: Readonly<HillSettings> = Object.freeze({ hillFlat: 12, hillEase: 40, rockFrom: 45, rockKind: 'rough', rockRough: 4 });
export const HILL_LIMITS = Object.freeze({
  hillFlat: [0, 200, 'Level beside the track', 'mm'],
  hillEase: [0, 300, 'Rises over', 'mm'],
  rockFrom: [15, 90, 'Rock where steeper than', '°'],
  rockRough: [0, 12, 'Roughness of the rock', 'mm'],
} as const satisfies Partial<Record<keyof HillSettings, readonly [number, number, string, string]>>);

const FINE = 4; // the grid the slopes are measured on, mm
const FOOT = 1; // up to here a piece stays as it is: its foot and its number
const LEFT = 0.6; // left of the room under the top where the ground is lowest

const ease = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
const away = (x: number, y: number, [ax, ay, bx, by]: readonly number[]) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
};
/** How rock changes a height there: only up and down, so never an overhang. */
export function rockRelief(kind: HillSettings['rockKind'], rough: number, x: number, y: number, h: number): number {
  if (!rough) return 0;
  if (kind === 'layers') {
    const step = 2.4 * rough, bed = (h + 0.1 * x - 0.06 * y) / step + 1.2 * noise(x / 34, y / 34, 21), on = bed - Math.floor(bed);
    return (Math.min(1, on / 0.35) - on) * step + rough * 0.35 * (noise(x / 5, y / 5, 22) - 0.5);
  }
  if (kind === 'boulders') {
    const c = 7 + 2.6 * rough, i = Math.floor(x / c), j = Math.floor(y / c);
    let best = 0;
    for (let q = -1; q <= 1; q++)
      for (let p = -1; p <= 1; p++) {
        const s = (n: number) => noise(i + p + 0.01, j + q + 0.01, 30 + n), r = c * (0.42 + 0.26 * s(3));
        const d = Math.hypot(x - (i + p + 0.2 + 0.6 * s(1)) * c, y - (j + q + 0.2 + 0.6 * s(2)) * c) / r;
        if (d < 1) best = Math.max(best, Math.sqrt(1 - d * d) * (0.6 + 0.6 * s(4)));
      }
    return best * rough * 1.7;
  }
  // Broken rock: blocks that tilt each their own way, with ridges between them and smaller breaks on top.
  const u = x + 7 * noise(x / 13, y / 13, 14), v = y + 7 * noise(x / 13, y / 13, 15);
  const block = noise(u / 15, v / 15, 11) * 3, on = block - Math.floor(block);
  const ridge = 1 - Math.abs(2 * noise(x / 27, y / 27, 13) - 1), small = noise(x / 5, y / 5, 12);
  return rough * 1.6 * (0.55 * (Math.min(1, on / 0.75) + Math.floor(block)) * 0.6 + 0.4 * ridge + 0.3 * small - 0.6);
}

/** The heights of a ground over a part of the plan. */
export interface Terrain {
  /** How far a place moves up or down. */
  height: (x: number, y: number) => number;
  /** From 0, the texture of the ground, to 1, rock. */
  rock: (x: number, y: number) => number;
  /** The fine grid, from (i0, j0) times FINE: rock, and what moves at all. */
  grid: { i0: number; j0: number; cols: number; rows: number; stone: Float32Array; moved: Float32Array; /** How steep it is there, degrees. */ steep: Float32Array };
}
export interface Hills extends Terrain {
  /** Where it is more rock than not, and where it moves by more than half a millimetre; null where nowhere. */
  mask: CrossSection | null;
  moved: CrossSection | null;
}
/** From one place to another, and how far above the ground's own top it lies at both (0 unless given). */
export type Line = readonly [ax: number, ay: number, bx: number, by: number, az?: number, bz?: number];
export const linesOf = (rings: readonly Ring[], high?: (ring: number, point: number) => number): Line[] => rings.flatMap((ring, r) => ring.map((p, i): Line => { const j = (i + 1) % ring.length, q = ring[j]; return high ? [p[0], p[1], q[0], q[1], high(r, i), high(r, j)] : [p[0], p[1], q[0], q[1]]; }));
/** An outer edge that slopes down: its lines, the outline it belongs to, how wide the slope is and how far it goes down. */
export interface Fall {
  lines: readonly Line[];
  region: readonly Ring[];
  wide: number;
  down: number;
}
/** What shapes a ground besides what is painted on it: lines it keeps to, outlines it stays level inside, a sloping edge. */
export interface Lie {
  lines: readonly Line[];
  under: readonly Ring[];
  fall: Fall | null;
  /** Under a building on a slope it slopes just as that asks. */
  slopes?: readonly SlopedGround[];
}
export const isLevel = (lie: Lie) => !lie.fall && !lie.slopes?.length && !lie.lines.some((l) => l[4] || l[5]);
/**
 * level: lines the ground keeps to (the track's edges, fences), at their
 * height; under: outlines it stays level inside; lowest: how far down it can
 * go; fall: its outer edge slopes down.
 */
export function terrain(g: HillSettings, relief: Relief, box: readonly [number, number, number, number], level: readonly Line[], under: readonly Ring[], lowest: number, fall: Fall | null = null, slopes: readonly SlopedGround[] = []): Terrain | null {
  // Round such a building it runs on from there, as it does from a road that climbs.
  if (slopes.length) level = [...level, ...slopes.flatMap((s) => linesOf(s.rings, (r, i) => slopedAt(s, ...(s.rings[r][i] as Vec2))))];
  const rises = level.some((s) => s[4] || s[5]), all = !!fall || rises;
  if (isFlat(relief) && !all) return null;
  const reach = g.hillFlat + Math.max(g.hillEase, fall?.wide ?? 0) + 2 * FINE,
    [l, b, r, t] = all ? box : [Math.max(box[0], (relief.i0 - 2) * CELL), Math.max(box[1], (relief.j0 - 2) * CELL), Math.min(box[2], (relief.i0 + relief.cols + 1) * CELL), Math.min(box[3], (relief.j0 + relief.rows + 1) * CELL)];
  if (l >= r || b >= t) return null;
  const i0 = Math.floor(l / FINE) - 2, j0 = Math.floor(b / FINE) - 2, cols = Math.ceil(r / FINE) + 3 - i0, rows = Math.ceil(t / FINE) + 3 - j0;
  // How far every place of the fine grid is from what the ground stays level along.
  const far = new Float32Array(cols * rows).fill(reach);
  const near = (s: Line, reach: number, see: (k: number, x: number, y: number) => void) => {
    const from = (v: number, w: number, o: number) => Math.max(0, Math.floor((Math.min(v, w) - reach) / FINE) - o), to = (v: number, w: number, o: number, n: number) => Math.min(n - 1, Math.ceil((Math.max(v, w) + reach) / FINE) - o);
    const [ia, ib, ja, jb] = [from(s[0], s[2], i0), to(s[0], s[2], i0, cols), from(s[1], s[3], j0), to(s[1], s[3], j0, rows)];
    for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) see(j * cols + i, (i + i0) * FINE, (j + j0) * FINE);
  };
  for (const s of level) near(s, reach, (k, x, y) => { const d = away(x, y, s as readonly number[]); if (d < far[k]) far[k] = d; });
  // The height those lines ask for: of several the nearest counts most by far, so it runs over smoothly between them.
  const asked = new Float32Array(rises ? cols * rows : 0);
  if (rises) {
    const wide = g.hillFlat + g.hillEase + 2 * FINE, sum = new Float64Array(asked.length), share = new Float64Array(asked.length);
    for (const s of level) {
      const long = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(long / FINE)), part = long / n || 0.01;
      for (let q = 0; q < n; q++) {
        const f = (q + 0.5) / n, x0 = s[0] + (s[2] - s[0]) * f, y0 = s[1] + (s[3] - s[1]) * f, z = (s[4] ?? 0) + ((s[5] ?? 0) - (s[4] ?? 0)) * f;
        near([x0, y0, x0, y0], wide, (k, x, y) => { const d = (x - x0) ** 2 + (y - y0) ** 2 + 2, w = part / (d * d); sum[k] += w * z; share[k] += w; });
      }
    }
    for (let k = 0; k < asked.length; k++) asked[k] = share[k] ? sum[k] / share[k] : 0;
  }
  const within = (x: number, y: number, ring: Ring) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit; } return hit; };
  if (under.length) for (let k = 0; k < far.length; k++) if (under.some((ring) => within(((k % cols) + i0) * FINE, (Math.floor(k / cols) + j0) * FINE, ring))) far[k] = 0;
  if (rises) for (const s of slopes) for (let k = 0; k < far.length; k++) { const x = ((k % cols) + i0) * FINE, y = (Math.floor(k / cols) + j0) * FINE; if (s.rings.some((ring) => within(x, y, ring))) { far[k] = 0; asked[k] = slopedAt(s, x, y); } }
  const between = (grid: Float32Array, x: number, y: number) => {
    const u = Math.min(cols - 1.001, Math.max(0, x / FINE - i0)), v = Math.min(rows - 1.001, Math.max(0, y / FINE - j0)), i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * cols + i;
    return (grid[k] * (1 - p) + grid[k + 1] * p) * (1 - q) + (grid[k + cols] * (1 - p) + grid[k + cols + 1] * p) * q;
  };
  // How far in from the outer edge every place is; less than nothing outside it, so that it reads evenly up to the edge.
  const inward = new Float32Array(fall ? cols * rows : 0).fill(reach);
  if (fall) {
    for (const s of fall.lines) near(s, reach, (k, x, y) => { const d = away(x, y, s as readonly number[]); if (d < inward[k]) inward[k] = d; });
    for (let k = 0; k < inward.length; k++) if (inward[k] < 3 * FINE && !fall.region.reduce((hit, ring) => hit !== within(((k % cols) + i0) * FINE, (Math.floor(k / cols) + j0) * FINE, ring), false)) inward[k] = -inward[k];
  }
  // From 0 at the top of that slope to 1 at its foot. Where the track or a fence is nearer than it is wide, it is as wide as there is room.
  const falls = (x: number, y: number) => {
    if (!fall) return 0;
    const d = between(inward, x, y), room = Math.max(0, between(far, x, y) - g.hillFlat);
    return room <= 0 ? 0 : Math.max(0, Math.min(1.5, 1 - d / Math.min(fall.wide, room + Math.max(0, d))));
  };
  const free = (x: number, y: number) => { const d = between(far, x, y) - g.hillFlat; return d <= 0 ? 0 : g.hillEase ? ease(d / g.hillEase) : 1; };
  const bare = (x: number, y: number) => {
    if (!all) return heightAt(relief, x, y) * free(x, y);
    const f = free(x, y), down = falls(x, y);
    return (heightAt(relief, x, y) * f + (rises ? between(asked, x, y) * (1 - f) : 0)) * (1 - Math.min(1, down)) - (fall ? fall.down * down : 0);
  };
  const plain = new Float32Array(cols * rows), stone = new Float32Array(cols * rows), moved = new Float32Array(cols * rows), slant = new Float32Array(cols * rows);
  for (let k = 0; k < plain.length; k++) plain[k] = Math.max(lowest, bare(((k % cols) + i0) * FINE, (Math.floor(k / cols) + j0) * FINE));
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < cols - 1; i++) {
      const k = j * cols + i, x = (i + i0) * FINE, y = (j + j0) * FINE,
        steep = (Math.atan(Math.hypot(plain[k + 1] - plain[k - 1], plain[k + cols] - plain[k - cols]) / (2 * FINE)) * 180) / Math.PI;
      slant[k] = steep;
      stone[k] = Math.max(rockAt(relief, x, y) * free(x, y), g.rockFrom >= 90 ? 0 : ease((steep - g.rockFrom) / 8 + 0.5));
      moved[k] = Math.max(Math.abs(plain[k]), stone[k]);
    }
  const rock = (x: number, y: number) => between(stone, x, y);
  return {
    rock,
    height: (x, y) => {
      // Rock beside the track or a fence is no rougher than it is free to rise there.
      const h = bare(x, y), s = rock(x, y) * Math.min(1, 3 * free(x, y));
      return Math.max(lowest, s > 0.01 ? h + s * rockRelief(g.rockKind, g.rockRough, x, y, h) : h);
    },
    grid: { i0, j0, cols, rows, stone, moved, steep: slant },
  };
}
export function hillsOver(wasm: Wasm, own: Own, ...of: Parameters<typeof terrain>): Hills | null {
  const t = terrain(...of);
  if (!t) return null;
  const { i0, j0, cols, rows, stone, moved } = t.grid;
  return { ...t, mask: maskOf(wasm, own, stone, cols, rows, i0, j0), moved: maskOf(wasm, own, moved, cols, rows, i0, j0) };
}
/** Where it is steeper than this many degrees, in patches of some size; null where nowhere. */
export function steeperThan(wasm: Wasm, own: Own, { grid: { i0, j0, cols, rows, steep } }: Terrain, limit: number): CrossSection | null {
  const mask = maskOf(wasm, own, steep.map((v) => (v - limit) / 4 + 0.5), cols, rows, i0, j0);
  if (!mask) return null;
  // No specks of the one in the other: they go as the edge moves out, back in, and out again.
  const smooth = own(own(own(mask.offset(3, 'Round', 2, 32)).offset(-6, 'Round', 2, 32)).offset(3, 'Round', 2, 32));
  return smooth.isEmpty() ? null : smooth;
}
// The part of the plan where the grid is over a half, cell by cell.
function maskOf(wasm: Wasm, own: Own, grid: Float32Array, cols: number, rows: number, i0: number, j0: number): CrossSection | null {
  const rings: Ring[] = [];
  for (let j = 0; j < rows - 1; j++) {
    let run = -1; // a run of whole cells is one box
    const close = (i: number) => { if (run >= 0) rings.push([[(run + i0) * FINE, (j + j0) * FINE], [(i + i0) * FINE, (j + j0) * FINE], [(i + i0) * FINE, (j + j0 + 1) * FINE], [(run + i0) * FINE, (j + j0 + 1) * FINE]]); run = -1; };
    for (let i = 0; i < cols - 1; i++) {
      const k = j * cols + i, h = [grid[k], grid[k + 1], grid[k + cols + 1], grid[k + cols]].map((v) => v - 0.5), p: Vec2[] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      if (h.every((v) => v > 0)) { if (run < 0) run = i; continue; }
      close(i);
      if (h.every((v) => v <= 0)) continue;
      const cut = p.flatMap((a, q): Vec2[] => { const c = p[(q + 1) % 4], u = h[q], v = h[(q + 1) % 4], f = u / (u - v); return [...(u > 0 ? [a] : []), ...(u > 0 !== v > 0 ? [[a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f] as Vec2] : [])]; });
      if (cut.length > 2) rings.push(cut.map(([u, v]): Vec2 => [(u + i0) * FINE, (v + j0) * FINE]));
    }
    close(cols - 1);
  }
  if (!rings.length) return null;
  const all = own(own(own(new wasm.CrossSection(rings, 'NonZero')).offset(0.05, 'Miter', 2)).simplify(0.05));
  return all.isEmpty() ? null : all;
}

/** The rock of a flat piece marked, to show in a colour of its own: its skin from `from` up, where the mask is. */
export function markRock(own: Own, solid: Manifold, mask: CrossSection, from: number): Manifold {
  const over = own(own(mask.extrude(500)).translate([0, 0, from])), rock = own(solid.intersect(over));
  return rock.isEmpty() ? solid : own(own(solid.subtract(over)).add(painted(own, rock, 'door')));
}
/** A flat piece bent to the hills. `skin`: from this height up it moves as one; below, it stretches. */
export function bend(own: Own, solid: Manifold, hills: Hills, skin: number, coarse = false): Manifold {
  const foot = Math.min(FOOT, skin / 2), long = coarse ? 6 : hills.mask ? 2.4 : 3.6;
  return own(own(solid.refineToLength(long)).warp((v) => {
    if (v[2] <= foot) return;
    v[2] += hills.height(v[0], v[1]) * Math.min(1, (v[2] - foot) / (skin - foot));
  }));
}
/** How far down hills can go where a ground moves as one from this height up. */
export const lowestHill = (skin: number) => -Math.max(0, skin - Math.min(FOOT, skin / 2) - LEFT);
