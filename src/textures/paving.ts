// Road surface textures drawn by rule: setts, fans, bricks, blocks, slabs,
// boards and cracked tarmac. Each is one tile of 200 mm square that repeats in
// both directions, like cobbles.js: x runs along the road and y across it.
// A stone has as few corners as its shape needs, so a road of them builds
// quickly and keeps its STL small.

/** One repeatable tile of stones. */
export interface RoadTexture {
  readonly id: string;
  readonly name: string;
  /** What its stones are called in the hints. */
  readonly unit?: string;
  /** The tile is this many mm square as drawn. */
  readonly size: number;
  /** The gap between two stones as drawn. */
  readonly joint: number;
  /** A stone is this far across, its short side, as drawn. */
  readonly stone: number;
  /** What that is on a real road, mm, for the model scales. */
  readonly real: number;
  /** Each stone as x, y, x, y, ... in mm. */
  readonly stones: readonly (readonly number[])[];
}
type Point = [number, number];

const SIZE = 200,
  GAP = 1; // between two stones as drawn
const G = GAP / 2;

// The same tile every time: a small seeded generator.
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A straight-sided stone; its long sides get points every `step`, so that it bends with a corner. */
function slab(x0: number, y0: number, x1: number, y1: number, step = Infinity): number[] {
  const n = Math.max(1, Math.ceil((x1 - x0 - 2 * G) / step)),
    out: number[] = [];
  const at = (i: number) => x0 + G + ((x1 - x0 - 2 * G) * i) / n;
  for (let i = 0; i <= n; i++) out.push(at(i), y0 + G);
  for (let i = n; i >= 0; i--) out.push(at(i), y1 - G);
  return out;
}

/** A convex cell made smaller by half a gap all round. */
function inset(ring: Point[], d = G): number[] {
  let area = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    area += a[0] * b[1] - b[0] * a[1];
  });
  const r = area < 0 ? [...ring].reverse() : ring;
  // Each side moved in, and each corner where two moved sides meet.
  const sides = r.map((a, i) => {
    const b = r[(i + 1) % r.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u: Point = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { at: [a[0] - u[1] * d, a[1] + u[0] * d] as Point, u };
  });
  return sides.flatMap((s, i) => {
    const p = sides[(i + sides.length - 1) % sides.length],
      cross = p.u[0] * s.u[1] - p.u[1] * s.u[0];
    if (Math.abs(cross) < 1e-6) return s.at;
    const t = ((s.at[0] - p.at[0]) * s.u[1] - (s.at[1] - p.at[1]) * s.u[0]) / cross;
    return [p.at[0] + p.u[0] * t, p.at[1] + p.u[1] * t];
  });
}

// Courses across the road, the setts in each of slightly different lengths.
function setts(): number[][] {
  const random = seeded(41),
    rows = 18,
    course = SIZE / rows,
    out: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const parts = Array.from({ length: 14 }, () => 0.8 + 0.4 * random()),
      whole = parts.reduce((a, b) => a + b, 0);
    let y = random() * course;
    for (const part of parts) {
      const wide = (part / whole) * SIZE;
      out.push(slab(r * course, y, (r + 1) * course, y + wide));
      y += wide;
    }
  }
  return out;
}

// Arcs of setts like the scales of a fish, each fan on the shoulders of two others.
function fans(): number[][] {
  const rings = 5,
    s = 10,
    R = s * rings,
    out: number[][] = [];
  // Where an arc meets the fan beside it, whose centre is a radius over and half of one down.
  const side = (r: number) => Math.acos(Math.min(1, (r * r + (R * R) / 4) / (r * R * Math.sqrt(5)))) - Math.atan(0.5);
  for (let j = 0; j < (2 * SIZE) / R; j++)
    for (let i = 0; i < SIZE / (2 * R); i++) {
      const cx = (2 * i + (j & 1)) * R,
        cy = (j * R) / 2;
      const point = (r: number, t: number): Point => {
        const low = side(r),
          a = Math.PI - low - (Math.PI - 2 * low) * t;
        return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
      };
      for (let n = 1; n <= rings; n++) {
        const count = n === 1 ? 1 : Math.max(2, Math.round((n - 0.5) * (Math.PI - 2 * side((n - 0.5) * s)) * 0.97));
        for (let c = 0; c < count; c++)
          out.push(
            inset(
              n === 1
                ? [[cx, cy], ...[0, 0.25, 0.5, 0.75, 1].map((t) => point(s, t))]
                : [
                    point((n - 1) * s, c / count),
                    point(n * s, c / count),
                    point(n * s, (c + 1) / count),
                    point((n - 1) * s, (c + 1) / count),
                    // The small rings bend much: their inner sides follow the ring within.
                    ...(n < 4 ? [0.5] : []).map((t) => point((n - 1) * s, (c + 1 - t) / count)),
                  ],
            ),
          );
      }
    }
  return out;
}

// Bricks across the road, every other course half a brick over.
const bricks = () => rows(20, 10, (r, i) => [r * 10, (i + (r % 2) / 2) * 20, (r + 1) * 10, (i + 1 + (r % 2) / 2) * 20]);
// Large slabs in half bond.
const slabs = () => rows(8, 5, (r, i) => [(i + (r % 2) / 2) * 40, r * 25, (i + 1 + (r % 2) / 2) * 40, (r + 1) * 25], 10);
// Concrete cast in bays: a joint along the road and one across at every bay.
const bays = () => rows(4, 2, (r, i) => [i * 100, r * 50, (i + 1) * 100, (r + 1) * 50], 10);
// Boards along the road, as on the old board tracks, their ends staggered.
const boards = () => rows(20, 2, (r, i) => [i * 100 + ((r * 3) % 5) * 20, r * 10, (i + 1) * 100 + ((r * 3) % 5) * 20, (r + 1) * 10], 10);
function rows(count: number, each: number, box: (row: number, i: number) => [number, number, number, number], step?: number) {
  return Array.from({ length: count * each }, (_, n) => slab(...box(Math.floor(n / each), n % each), step));
}

// Blocks of one by two, each pair turned a quarter from the next.
function herringbone(): number[][] {
  const w = 10,
    out: number[][] = [];
  for (let j = 0; j < SIZE / w; j++)
    for (let m = 0; m < SIZE / (4 * w); m++) {
      const i = (j + 4 * m) % (SIZE / w);
      out.push(slab(i * w, j * w, (i + 2) * w, (j + 1) * w), slab((i + 2) * w, (j - 1) * w, (i + 3) * w, (j + 1) * w));
    }
  return out;
}

function hexagons(): number[][] {
  const across = 12, // rows; even, so that the shifted rows meet at the seam
    along = 10,
    w = SIZE / along,
    h = SIZE / across,
    out: number[][] = [];
  for (let r = 0; r < across; r++)
    for (let i = 0; i < along; i++) {
      const x = (i + (r % 2) / 2) * w,
        y = r * h;
      out.push(inset([[x + w / 2, y - h / 3], [x + w / 2, y + h / 3], [x, y + (2 * h) / 3], [x - w / 2, y + h / 3], [x - w / 2, y - h / 3], [x, y - (2 * h) / 3]]));
    }
  return out;
}

// Tarmac broken up by frost and lorries: large plates between ragged cracks.
function cracks(): number[][] {
  const n = 5,
    cell = SIZE / n,
    random = seeded(97);
  const sites = Array.from({ length: n * n }, (_, k): Point => [((k % n) + 0.15 + 0.7 * random()) * cell, (Math.floor(k / n) + 0.15 + 0.7 * random()) * cell]);
  const all = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => sites.map(([x, y]): Point => [x + dx * SIZE, y + dy * SIZE])));
  // The same crack for the plates on both sides of it, and on the far side of
  // the tile: how far a point of it wanders depends only on where it lies.
  const wander = ([x, y]: Point): Point => {
    const wave = (a: number, b: number, c: number) => Math.sin((2 * Math.PI * (a * x + b * y)) / SIZE + c);
    return [x + 1.3 * wave(9, 4, 1) + 0.8 * wave(-13, 17, 2), y + 1.3 * wave(5, -11, 4) + 0.8 * wave(19, 7, 5)];
  };
  return sites.map((s) => {
    let ring: Point[] = [[-SIZE, -SIZE], [2 * SIZE, -SIZE], [2 * SIZE, 2 * SIZE], [-SIZE, 2 * SIZE]];
    for (const o of all) {
      const nx = o[0] - s[0],
        ny = o[1] - s[1];
      if (!nx && !ny) continue;
      const most = (o[0] ** 2 + o[1] ** 2 - s[0] ** 2 - s[1] ** 2) / 2;
      ring = ring.flatMap((a, i) => {
        const b = ring[(i + 1) % ring.length],
          da = a[0] * nx + a[1] * ny - most,
          db = b[0] * nx + b[1] * ny - most;
        const cut = (): Point => [a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)];
        return da <= 0 ? (db <= 0 ? [a] : [a, cut()]) : db <= 0 ? [cut()] : [];
      });
    }
    // From the middle of a side outwards the points lie the same from both plates.
    const ragged = ring.flatMap((a, i): Point[] => {
      const b = ring[(i + 1) % ring.length],
        parts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
      return Array.from({ length: parts }, (_, k): Point => [a[0] + ((b[0] - a[0]) * k) / parts, a[1] + ((b[1] - a[1]) * k) / parts]);
    });
    return inset(ragged.map(wander));
  });
}

const texture = (id: string, name: string, unit: string, stone: number, real: number, stones: number[][]): RoadTexture =>
  Object.freeze({ id, name, unit, size: SIZE, joint: GAP, stone, real, stones });

export const PAVING: readonly RoadTexture[] = Object.freeze([
  texture('setts', 'Stone setts', 'Setts', 11.1, 150, setts()),
  texture('fans', 'Fan setts', 'Setts', 10, 140, fans()),
  texture('bricks', 'Brick paving', 'Bricks', 10, 110, bricks()),
  texture('herringbone', 'Herringbone', 'Blocks', 10, 110, herringbone()),
  texture('hexagons', 'Hexagons', 'Blocks', 20, 350, hexagons()),
  texture('slabs', 'Paving slabs', 'Slabs', 25, 600, slabs()),
  texture('concrete', 'Concrete bays', 'Bays', 50, 2000, bays()),
  texture('boards', 'Wooden boards', 'Boards', 10, 160, boards()),
  texture('cracked', 'Cracked tarmac', 'Plates', 40, 1000, cracks()),
]);
