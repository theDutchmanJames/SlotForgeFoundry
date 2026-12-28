// Rock that stands on a ground: an outline drawn on the plan, how high and how
// steep it is, in how many steps it goes up, and what its face is made of.
// Heights only, so nothing overhangs and it prints without supports.
import { noise } from './rock-gallery.ts';
import type { Ring, Vec2 } from '../types.ts';

export const ROCK_FACES = Object.freeze([
  ['blocks', 'Blocks'],
  ['crags', 'Crags'],
  ['slabs', 'Flat slabs'],
  ['stones', 'Round stones'],
  ['smooth', 'Grass slope'],
] as const);
export type RockFace = (typeof ROCK_FACES)[number][0];
export interface RockShape {
  points: readonly Vec2[];
  /** Of its top above the ground, mm. */
  height: number;
  /** Of its faces, degrees. */
  steep: number;
  /** How many steps it goes up in, and how wide the ledge on each is, mm. */
  steps: number;
  ledge: number;
  face: RockFace;
  /** About how wide a block or a stone is, mm. */
  block: number;
  /** 0 even, 1 as broken as it gets. */
  broken: number;
  /** Loose stones round its foot: how far they lie from it, mm; 0 for none. */
  loose: number;
  seed: number;
}
const bound = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (v: number) => { const c = bound(v, 0, 1); return c * c * (3 - 2 * c); };
/** How far inside the outline a place is, mm; less than nothing outside it. */
export function insideBy(ring: Ring | readonly Vec2[], x: number, y: number): number {
  let best = Infinity, hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? bound(((x - ax) * dx + (y - ay) * dy) / l, 0, 1) : 0;
    best = Math.min(best, (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2);
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) hit = !hit;
  }
  return (hit ? 1 : -1) * Math.sqrt(best);
}
/** A crooked net of cells: which cell a place is in (two numbers of its own), and how far it is from the edge to the next. */
function net(x: number, y: number, size: number, seed: number): { edge: number; a: number; b: number; x: number; y: number } {
  const i = Math.floor(x / size), j = Math.floor(y / size), at: [number, number, number, number, number][] = [];
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const r = (n: number) => noise(i + p + 0.01, j + q + 0.01, seed + n), cx = (i + p + 0.15 + 0.7 * r(1)) * size, cy = (j + q + 0.15 + 0.7 * r(2)) * size;
    at.push([(x - cx) ** 2 + (y - cy) ** 2, r(3), r(4), cx, cy]);
  }
  let one = at[0];
  for (const c of at) if (c[0] < one[0]) one = c;
  let edge = Infinity;
  for (const c of at) if (c !== one) edge = Math.min(edge, (c[0] - one[0]) / (2 * Math.hypot(c[3] - one[3], c[4] - one[4])));
  return { edge, a: one[1], b: one[2], x: one[3], y: one[4] };
}
interface Block { x: number; y: number; h: number; tx: number; ty: number; r: number }

/** The height of a rock at any place, mm above the ground; 0 beside it. */
export function rockShape(s: RockShape): (x: number, y: number) => number {
  const tan = Math.tan((bound(s.steep, 10, 88) * Math.PI) / 180), rise = s.height / s.steps, run = rise / tan, c = s.block, wild = s.broken;
  const wander = (x: number, y: number) => (noise(x / (c * 2.6), y / (c * 2.6), s.seed + 1) - 0.5) * c * 1.5 * wild;
  // Up a face, along its ledge, up the next: the height so far inside the outline.
  const climb = (d: number) => {
    if (d <= 0) return 0;
    const n = Math.min(s.steps - 1, Math.floor(d / (run + s.ledge)));
    return rise * (n + Math.min(1, (d - n * (run + s.ledge)) / run));
  };
  const lie = (x: number, y: number) => insideBy(s.points, x, y);
  if (s.face === 'smooth')
    return (x, y) => { const d = lie(x, y); return d <= 0 ? 0 : s.height * ease(d / (s.height / tan) / 1.5); };
  const blocks = new Map<string, Block | null>();
  const wide = s.face === 'slabs' ? 1.9 : 1;
  const cell = c * wide;
  const blockAt = (i: number, j: number): Block | null => {
    const key = i + ',' + j, was = blocks.get(key);
    if (was !== undefined) return was;
    const r = (n: number) => noise(i + 0.01, j + 0.01, s.seed + 40 + n), x = (i + 0.5 + (r(1) - 0.5) * 0.95) * cell, y = (j + 0.5 + (r(2) - 0.5) * 0.95) * cell;
    const d = lie(x, y) + wander(x, y);
    let made: Block | null = null;
    if (d > 0) {
      // A block stands as high as the step it is on, give or take; at the foot some have come down.
      const n = Math.min(s.steps, Math.floor(d / (s.ledge + run) + (s.face === 'crags' ? r(3) * 0.9 : 0.55 + (r(3) - 0.5) * 0.5 * wild)));
      const base = s.face === 'crags' ? Math.min(s.height, climb(d) + rise * 0.4 * r(3)) : rise * Math.max(n, 0);
      const low = Math.max(c * (0.18 + 0.3 * r(6)), base * (1 - wild * 0.22 * r(4)));
      const tilt = (s.face === 'crags' ? 0.55 : s.face === 'slabs' ? 0.05 : 0.14) * wild;
      made = { x, y, h: Math.min(low, s.height * 1.02), tx: (r(7) - 0.5) * 2 * tilt, ty: (r(8) - 0.5) * 2 * tilt, r: cell * (0.42 + 0.3 * r(5)) };
    }
    blocks.set(key, made);
    return made;
  };
  // Small stones that came down, the larger ones nearest the rock.
  const rubble = (x: number, y: number, d: number) => {
    if (!s.loose || d < -s.loose * 1.3 || d > c * 0.6) return 0;
    let best = 0;
    for (const [part, size] of [[0, bound(c * 0.38, 3.5, 14)], [1, bound(c * 0.2, 2.4, 8)]]) {
      const n = net(x, y, size, s.seed + 70 + 9 * part), off = -lie(n.x, n.y) / s.loose, there = (1 - bound(off, 0, 1)) * (part ? 0.95 : 0.6);
      if (off > 1 || n.a > there) continue;
      const t = n.edge / (size * 0.3);
      best = Math.max(best, Math.min(1, t * 1.6) * size * (0.35 + 0.4 * n.b) + ((x - n.x) * (n.a - 0.3) + (y - n.y) * (n.b - 0.5)) * 0.35);
    }
    return best;
  };
  return (x, y) => {
    const far = lie(x, y);
    if (far < -Math.max(cell, s.loose * 1.3)) return 0;
    // Broken corners: a net of small faces, each shifted a little its own way.
    const chips = net(x + 3 * noise(x / 7, y / 7, s.seed + 3), y + 3 * noise(x / 7, y / 7, s.seed + 4), c * (s.face === 'crags' ? 0.42 : 0.33), s.seed + 60), shift = s.face === 'stones' ? 0 : c * 0.2 * wild;
    // Edges of blocks run crooked.
    const wx = x + (chips.a - 0.5) * shift + (noise(x / (c * 0.45), y / (c * 0.45), s.seed + 5) - 0.5) * c * 0.34 * wild, wy = y + (chips.b - 0.5) * shift + (noise(x / (c * 0.45), y / (c * 0.45), s.seed + 6) - 0.5) * c * 0.34 * wild;
    const i = Math.floor(wx / cell), j = Math.floor(wy / cell);
    const near: [number, Block | null, number, number][] = [];
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
      const r = (n: number) => noise(i + p + 0.01, j + q + 0.01, s.seed + 40 + n), bx = (i + p + 0.5 + (r(1) - 0.5) * 0.95) * cell, by = (j + q + 0.5 + (r(2) - 0.5) * 0.95) * cell;
      near.push([(wx - bx) ** 2 + (wy - by) ** 2, blockAt(i + p, j + q), bx, by]);
    }
    let best = 0;
    for (const [d2, b, bx, by] of near) {
      if (!b) continue;
      // How far outside this block's own patch the place is (less than nothing inside it).
      let out = -Infinity;
      for (const [e2, , ox, oy] of near) { const l = Math.hypot(ox - bx, oy - by); if (l > 1e-6) out = Math.max(out, (d2 - e2) / (2 * l)); }
      let h: number;
      const top = b.h + (wx - b.x) * b.tx + (wy - b.y) * b.ty;
      if (s.face === 'stones') {
        const t = Math.hypot(wx - b.x, wy - b.y) / (cell * 0.8), dome = Math.sqrt(Math.max(0, 1 - Math.min(1, t) ** 2.4));
        h = out > 0.12 * cell ? 0 : b.h * 0.55 + b.h * 0.45 * dome - Math.max(0, out + cell * 0.12) * 3.2;
      } else {
        const edge = out + c * 0.045; // the crack between two blocks
        // Down its side in courses: each a steep face and a narrow lip.
        const course = (s.face === 'slabs' ? 0.2 : 0.3 + 0.3 * b.r / cell) * c, lip = (s.face === 'slabs' ? 0.1 : 0.035) * c * (0.4 + wild), full = course / tan + lip;
        const down = edge <= 0 ? 0 : (() => { const k = Math.floor(edge / full), f = edge - k * full; return k * course + Math.min(course, Math.max(0, f - lip) * tan); })();
        const worn = edge > -c * 0.1 ? (1 + edge / (c * 0.1)) ** 2 * c * 0.05 * Math.min(1, Math.max(0, 1 - Math.max(0, edge) / (c * 0.1))) : 0;
        // Cracks over its top and down its sides, not in every block.
        const crack = b.r / cell > 0.5 ? Math.max(0, 1 - chips.edge / (c * 0.03 + 0.35)) * c * 0.05 * wild : 0;
        h = top - down - worn - crack + (chips.a - 0.5) * c * (s.face === 'crags' ? 0.16 : 0.07) * wild;
      }
      if (h > best) best = h;
    }
    best = Math.max(best, rubble(x, y, far));
    if (best <= 0) return 0;
    const grain = (noise(x / 3.1, y / 3.1, s.seed + 8) - 0.5) * 0.9 + (noise(x / 9, y / 9, s.seed + 9) - 0.5) * 1.6;
    return Math.max(0, best + grain * wild * Math.min(1, best / 3) * (s.face === 'stones' ? 0.7 : 1));
  };
}

/** One level of a rock: a shape that stands on the level under it, with rock or a flat place for grass on top. */
export interface RockLevel extends RockShape {
  top: 'rock' | 'grass';
}
/** Levels on top of each other: the height of a place, and whether it is for grass. */
export function rockPile(levels: readonly RockLevel[]): (x: number, y: number) => { high: number; grass: boolean } {
  let from = 0;
  const all = levels.map((s) => { const at = { s, from, shape: rockShape(s) }; from += s.height; return at; });
  return (x, y) => {
    let high = 0, grass = false;
    for (const { s, from, shape } of all) {
      const h = shape(x, y);
      if (h <= 0) continue;
      // Grass lies in the middle, a rim of rock round it.
      const rim = s.block * (0.75 + 0.9 * noise(x / (s.block * 0.8), y / (s.block * 0.8), s.seed + 90));
      if (s.top === 'grass' && insideBy(s.points, x, y) > rim && h > s.height * 0.55) {
        high = Math.max(high, from + s.height * 0.94 + 1.4 * (noise(x / 26, y / 26, s.seed + 91) - 0.5));
        grass = true;
      } else if (from + h > high) {
        high = from + h;
        grass = false;
      }
    }
    return { high, grass };
  };
}
