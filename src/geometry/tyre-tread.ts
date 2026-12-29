// The tread of a tyre. One block of it, the pattern, comes back round the
// tyre a whole number of times. It is made of grooves: some run all the way
// round, others are drawn as lines on the tyre rolled out flat.
import type { Manifold, Vec2, Vec3, Wasm } from '../types.ts';
import type { CastTyre } from './tyre-design.ts';

/** A groove all the way round: where it is across the tyre, -1 to 1, and how wide at the road, mm. */
export interface TreadRing {
  at: number;
  width: number;
}
/** A drawn groove: points along the block (0 to 1) and across the tyre (-1 to 1, past it to run out of the side). */
export interface TreadCut {
  points: Vec2[];
  width: number;
}
export interface Tread {
  /** The ready-made pattern it started from. */
  pattern: string;
  /** How often the block comes back round the tyre. */
  repeats: number;
  depth: number;
  /** How far the walls of a groove lean out, degrees. */
  slope: number;
  /** none: drawn over the whole width. mirror: one half, mirrored. shift: mirrored and half a block further. */
  mirror: 'none' | 'mirror' | 'shift';
  rings: TreadRing[];
  cuts: TreadCut[];
}
export const TREAD_LIMITS = { repeats: [4, 72, 1], depth: [0.1, 5, 0.1], slope: [0, 35, 1], width: [0.2, 8, 0.1], rings: 12, cuts: 40, points: 12 } as const;
export const SLICK: Tread = { pattern: 'slick', repeats: 20, depth: 0.8, slope: 5, mirror: 'none', rings: [], cuts: [] };

// any: a saved tread, checked here
export function checkTread(raw: any): Tread {
  const t: Tread = { ...structuredClone(SLICK), ...structuredClone(raw ?? {}) }, L = TREAD_LIMITS;
  const within = (v: unknown, [min, max]: readonly [number, number, number], what: string) => {
    if (typeof v !== 'number' || !(v >= min && v <= max)) throw Error(what + ' must be between ' + min + ' and ' + max + '.');
  };
  within(t.repeats, L.repeats, 'Blocks round the tyre');
  if (!Number.isInteger(t.repeats)) throw Error('Choose a whole number of blocks round the tyre.');
  within(t.depth, L.depth, 'Tread depth');
  within(t.slope, L.slope, 'Slope of the groove walls');
  if (!['none', 'mirror', 'shift'].includes(t.mirror)) throw Error('Choose how the tread is mirrored.');
  if (!Array.isArray(t.rings) || !Array.isArray(t.cuts) || t.rings.length > L.rings || t.cuts.length > L.cuts)
    throw Error('A tread takes up to ' + L.rings + ' grooves all round and ' + L.cuts + ' drawn grooves.');
  for (const r of t.rings) {
    within(r?.at, [-1, 1, 0], 'The place of a groove');
    within(r.width, L.width, 'Groove width');
  }
  for (const c of t.cuts) {
    within(c?.width, L.width, 'Groove width');
    if (!Array.isArray(c.points) || c.points.length < 2 || c.points.length > L.points || !c.points.every((q) => Array.isArray(q) && q.length === 2 && Math.abs(q[0]) <= 3 && Math.abs(q[1]) <= 1.6))
      throw Error('A drawn groove needs 2 to ' + L.points + ' points on the tyre.');
  }
  return t;
}
export const isSlick = (t: Tread) => !t.rings.length && !t.cuts.length;

/** The drawn grooves of one block with their mirror images: points in blocks along and -1 to 1 across. */
export function blockCuts(t: Tread): TreadCut[] {
  if (t.mirror === 'none') return t.cuts;
  const more = t.mirror === 'shift' ? 0.5 : 0;
  return t.cuts.flatMap((c) => [c, { width: c.width, points: c.points.map(([u, v]): Vec2 => [u + more, -v]) }]);
}
/** The grooves all round, mirrored with the rest. */
export function allRings(t: Tread): TreadRing[] {
  if (t.mirror === 'none') return t.rings;
  return t.rings.flatMap((r) => (Math.abs(r.at) < 0.01 ? [r] : [r, { ...r, at: -r.at }]));
}

const rad = (a: number) => (a * Math.PI) / 180;
/** Half the width of a groove at its floor. */
const floorHalf = (width: number, depth: number, slope: number) => Math.max(0.1, width / 2 - depth * Math.tan(rad(slope)));

/** The grooves as solids, on a tyre standing on z = 0 with its axis up; null for a slick. */
export function treadSolid(wasm: Wasm, t: Tread, c: CastTyre, segments: number): Manifold | null {
  if (isSlick(t)) return null;
  const { Manifold: M, CrossSection: C } = wasm, R = c.outside, d = c.depth, made: Manifold[] = [], over = 1.5;
  // Widths grow with the cast; the wall runs on at its slope above the road.
  const half = (w: number, h: number) => { const f = floorHalf(w, d / c.scale, t.slope); return (f + ((w / 2 - f) * h) / d) * c.scale; };
  for (const r of allRings(t)) {
    const z = ((r.at + 1) / 2) * c.width, lo = half(r.width, 0), hi = half(r.width, d + over);
    const cs = new C([[[R - d, z - lo], [R + over, z - hi], [R + over, z + hi], [R - d, z + lo]]], 'NonZero');
    made.push(cs.revolve(segments));
    cs.delete();
  }
  const cuts = blockCuts(t);
  if (cuts.length) {
    const pitch = (2 * Math.PI * R) / t.repeats, bits: Manifold[] = [];
    for (const cut of cuts) {
      const at = cut.points.map(([u, v]): Vec2 => [u * pitch, ((v + 1) / 2) * c.width]), lo = half(cut.width, 0), hi = half(cut.width, d + over);
      // Square where a groove ends, round where it turns.
      const disc = ([x, y]: Vec2, r: number, z: number) => Array.from({ length: 16 }, (_, i): Vec3 => { const a = ((i + 0.5) * Math.PI) / 8, q = r / Math.cos(Math.PI / 16); return [x + q * Math.cos(a), y + q * Math.sin(a), z]; });
      for (let i = 1; i < at.length; i++) {
        const [a, b] = [at[i - 1], at[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1e-6) continue;
        const [x, y] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        const flat = (q: Vec2, out: number): Vec3[] => ([[lo, 0, -d], [hi, hi - lo, over]] as const).flatMap(([w, more, z]) => [-1, 1].map((s): Vec3 => [q[0] - s * w * y + out * more * x, q[1] + s * w * x + out * more * y, z]));
        const round = (q: Vec2) => [...disc(q, lo, -d), ...disc(q, hi, over)];
        bits.push(M.hull([...(i === 1 ? flat(a, -1) : round(a)), ...(i === at.length - 1 ? flat(b, 1) : round(b))]));
      }
    }
    const flat = M.union(bits), fine = flat.refineToLength(Math.max(0.6, R / 14));
    const block = fine.warp((q) => { const a = q[0] / R, r = R + q[2]; [q[0], q[1], q[2]] = [r * Math.cos(a), r * Math.sin(a), q[1]]; });
    for (const b of [...bits, flat, fine]) b.delete();
    for (let i = 0; i < t.repeats; i++) made.push(block.rotate([0, 0, (360 * i) / t.repeats]));
    block.delete();
  }
  const all = M.union(made);
  for (const m of made) m.delete();
  return all;
}

/** One block of the tread as a grid: how deep the groove is at each place, mm on the rim. */
export interface TreadGrid {
  /** Cells along the block and across the tyre, and their size in mm. */
  along: number;
  across: number;
  stepX: number;
  stepY: number;
  depth: Float64Array;
}
export function treadGrid(t: Tread, diameter: number, width: number, cell = 0.15): TreadGrid {
  const pitch = (Math.PI * diameter) / t.repeats;
  const along = Math.max(8, Math.min(160, Math.ceil(pitch / cell))), across = Math.max(8, Math.min(200, Math.ceil(width / cell)));
  const stepX = pitch / along, stepY = width / across, depth = new Float64Array(along * across);
  const tan = Math.tan(rad(Math.max(1, t.slope)));
  const cut = (off: number, w: number, past = 0) => Math.min(t.depth - past / tan, Math.max(0, (w / 2 - off) / tan));
  const lines = blockCuts(t).flatMap((c) => c.points.slice(1).map((q, i) => ({ a: c.points[i], b: q, w: c.width, first: !i, last: i === c.points.length - 2 })));
  const rings = allRings(t);
  for (let j = 0; j < across; j++) {
    const y = (j + 0.5) * stepY;
    let base = 0;
    for (const r of rings) base = Math.max(base, cut(Math.abs(y - ((r.at + 1) / 2) * width), r.width));
    for (let i = 0; i < along; i++) {
      const x = (i + 0.5) * stepX;
      let deep = base;
      for (const { a, b, w, first: opens, last: ends } of lines) {
        const ay = ((a[1] + 1) / 2) * width, dy = ((b[1] - a[1]) / 2) * width, dx = (b[0] - a[0]) * pitch, len = dx * dx + dy * dy;
        // The block before and after it reach into this one.
        const first = Math.floor(Math.min(a[0], b[0])) - 1, last = Math.ceil(Math.max(a[0], b[0])) + 1;
        for (let k = -last; k <= -first; k++) {
          const px = x - (a[0] + k) * pitch, py = y - ay, along = len ? (px * dx + py * dy) / len : 0, s = Math.max(0, Math.min(1, along));
          // Past a square end the wall comes up at its slope; round a turn it is as far as the point.
          const square = (along < 0 && opens) || (along > 1 && ends), past = square ? Math.abs(along - s) * Math.sqrt(len) : 0;
          deep = Math.max(deep, cut(Math.hypot(px - (square ? along : s) * dx, py - (square ? along : s) * dy), w, past));
          if (deep >= t.depth) break;
        }
      }
      depth[j * along + i] = deep;
    }
  }
  return { along, across, stepX, stepY, depth };
}

/** How much rubber touches the road, 0 to 1, and the smallest block: the widest circle in it, mm. */
export function treadFacts(g: TreadGrid) {
  const { along: n, across: m, stepX, stepY, depth } = g, land = (i: number) => depth[i] < 0.02;
  let touching = 0;
  for (let i = 0; i < depth.length; i++) if (land(i)) touching++;
  // Distance to the nearest groove, in two sweeps there and back round the block.
  // The sides of the tyre bound a block too.
  const far = Float64Array.from(depth, (_, i) => { const j = Math.floor(i / n); return land(i) ? (Math.min(j, m - 1 - j) + 0.5) * stepY : 0; }), diagonal = Math.hypot(stepX, stepY);
  const sweep = (from: number, to: number, dir: number) => {
    for (let j = from; j !== to; j += dir)
      for (let pass = 0; pass < 2; pass++)
        for (let k = 0; k < n; k++) {
          const i = dir > 0 ? k : n - 1 - k, at = j * n + i, back = j * n + ((i - dir + n) % n), up = j - dir;
          let v = Math.min(far[at], far[back] + stepX);
          if (up >= 0 && up < m) v = Math.min(v, far[up * n + i] + stepY, far[up * n + ((i + 1) % n)] + diagonal, far[up * n + ((i - 1 + n) % n)] + diagonal);
          far[at] = v;
        }
  };
  for (let r = 0; r < 2; r++) { sweep(0, m, 1); sweep(m - 1, -1, -1); }
  const seen = new Uint8Array(depth.length);
  let smallest = Infinity, blocks = 0;
  for (let s = 0; s < depth.length; s++) {
    if (seen[s] || !land(s)) continue;
    const queue = [s];
    let widest = 0, cells = 0;
    seen[s] = 1;
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      widest = Math.max(widest, far[at]);
      cells++;
      const i = at % n, j = (at - i) / n;
      for (const q of [j * n + ((i + 1) % n), j * n + ((i - 1 + n) % n), j ? at - n : -1, j < m - 1 ? at + n : -1])
        if (q >= 0 && !seen[q] && land(q)) { seen[q] = 1; queue.push(q); }
    }
    if (cells < 3) continue;
    blocks++;
    smallest = Math.min(smallest, 2 * widest);
  }
  return { touching: touching / depth.length, smallest: Math.min(smallest, m * stepY, 1e6), blocks };
}

/**
 * How far the rubber has to give before the tyre comes out, mm: pushed
 * straight up out of a mould in one piece, and pulled sideways out of halves.
 */
export function treadHooks(g: TreadGrid, t: Tread, c: CastTyre, face: (z: number) => number) {
  const { along: n, across: m, depth } = g, deeper = t.depth ? c.depth / t.depth : 0;
  const radius = (i: number, j: number) => Math.min(face(((j + 0.5) / m) * c.width), c.outside - depth[j * n + (((i % n) + n) % n)] * deeper);
  let up = 0, down = 0;
  for (let i = 0; i < n; i++) {
    let above = Infinity, below = Infinity;
    for (let j = m - 1; j >= 0; j--) { const r = radius(i, j); up = Math.max(up, r - above); above = Math.min(above, r); }
    for (let j = 0; j < m; j++) { const r = radius(i, j); down = Math.max(down, r - below); below = Math.min(below, r); }
  }
  let sideways = 0;
  const turn = n * t.repeats, step = (2 * Math.PI) / turn, every = Math.max(1, Math.round(turn / 360)), rows = Math.max(1, Math.round(m / 24));
  // Along a quarter of the turn, from the split to the middle of a half; the tread can start anywhere.
  for (let j = 0; j < m; j += rows)
    for (let start = 0; start < turn / 4; start += every) {
      const a = start * step, r = radius(start, j), y = r * Math.cos(a);
      // a is measured from the split: the wall moves away square to it.
      for (let q = start + 1; q <= turn / 4; q++) {
        const b = q * step, there = y / Math.cos(b);
        if (!(there < c.outside + 0.01) || b > Math.PI / 2 - 1e-6) break;
        sideways = Math.max(sideways, radius(q, j) - there);
      }
    }
  return { straight: Math.min(up, down), halves: sideways };
}
