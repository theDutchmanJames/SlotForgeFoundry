// Walls laid of bricks, blocks, stones and glass, and what is put on them:
// render, plaster, small tiles. How a pattern is written: pattern.ts.
import type { Ring, Vec2 } from '../../types.ts';
import type { FlatLayer, Pattern, PatternArea } from './pattern.ts';
import { PRINTS, band, boundsOf, chance, clipRing, ngon, rect, rowJoints, rows, seeded } from './pattern.ts';

/** The factor to draw at when the joints are set wide: what is `least` high at 100 % keeps enough between two of them to print. */
const roomy = (a: PatternArea, least: number) => Math.max(a.k, (a.joint + PRINTS) / least);
/**
 * Everything cut but what is left standing. In squares side by side, a layer
 * each: one face with thousands of holes in it takes the kernel seconds.
 */
function allBut({ x, y }: PatternArea, stand: readonly Ring[], how: Pick<FlatLayer, 'depth' | 'mark'>): FlatLayer[] {
  const x0 = x[0] - 1, y0 = y[0] - 1, wide = x[1] + 1 - x0, high = y[1] + 1 - y0;
  const size = stand.length > EACH ? Math.sqrt((wide * high * EACH) / stand.length) : Math.max(wide, high),
    nx = Math.ceil(wide / size - 1e-9), ny = Math.ceil(high / size - 1e-9);
  const inside: Ring[][] = Array.from({ length: nx * ny }, () => []);
  for (const ring of stand) {
    const b = boundsOf(ring);
    for (let j = Math.max(0, Math.floor((b[1] - y0) / size)); j < ny && y0 + j * size <= b[3]; j++)
      for (let i = Math.max(0, Math.floor((b[0] - x0) / size)); i < nx && x0 + i * size <= b[2]; i++) inside[j * nx + i].push(ring);
  }
  return inside.map((rings, n) => {
    const i = n % nx, j = Math.floor(n / nx);
    return { ...how, rings: [rect(x0 + i * size, y0 + j * size, x0 + (i + 1) * size, y0 + (j + 1) * size)], stand: rings };
  });
}
/** About how many things stand in such a square: with fewer, putting the squares together costs more than they save. */
const EACH = 1200;
/** What of a convex outline lies where nx * x + ny * y <= at. */
function cutOff(ring: Ring, nx: number, ny: number, at: number): Ring {
  const out: Vec2[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      dp = nx * p[0] + ny * p[1] - at,
      dq = nx * q[0] + ny * q[1] - at;
    if (dp <= 0) out.push(p);
    if (dp <= 0 !== dq <= 0) out.push([p[0] + (dp / (dp - dq)) * (q[0] - p[0]), p[1] + (dp / (dp - dq)) * (q[1] - p[1])]);
  });
  return out.length > 2 ? out : [];
}
/** A convex outline, turning counter-clockwise, made smaller all round; [] when nothing is left. */
function inset(ring: Ring, by: number): Ring {
  let out = ring;
  ring.forEach(([x0, y0], i) => {
    const [x1, y1] = ring[(i + 1) % ring.length],
      len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6 || !out.length) return;
    const nx = (y1 - y0) / len,
      ny = -(x1 - x0) / len;
    out = cutOff(out, nx, ny, nx * x0 + ny * y0 - by);
  });
  return out;
}
/** Its corners cut off at this share of each side, 0.5 at most: a stone worn round. Points too near to the last to show in print are left out. */
const rounded = (ring: Ring, share: number): Ring => {
  const out = ring.flatMap(([x0, y0], i): Vec2[] => {
    const [x1, y1] = ring[(i + 1) % ring.length];
    return [
      [x0 + (x1 - x0) * share, y0 + (y1 - y0) * share],
      [x1 - (x1 - x0) * share, y1 - (y1 - y0) * share],
    ];
  });
  const fewer = out.filter((p, i) => i % 2 || Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > 0.35);
  return fewer.length > 2 ? fewer : out;
};

/**
 * Stones of all sizes filling the face, out to the middle of their joints:
 * one round each point of a loose grid, some points left out for the big ones.
 * `keep`: how much of the grid is filled; `loose`: how far a point strays, across
 * and up, as a share of its square; `free`: where no stone starts. With each its point.
 */
function stones(a: PatternArea, wide: number, high: number, keep: number, loose: readonly [number, number], free: (y: number) => boolean = () => false): { ring: Ring; at: Vec2 }[] {
  const { x, y, yOrigin, seed } = a;
  // Worked out as if as wide as high, and stretched after.
  const f = wide / high;
  const i0 = Math.floor(x[0] / wide) - 3, i1 = Math.ceil(x[1] / wide) + 3,
    j0 = Math.floor((y[0] - yOrigin) / high) - 3, j1 = Math.ceil((y[1] - yOrigin) / high) + 3;
  const across = i1 - i0 + 1;
  const points: ({ at: Vec2; size: number } | null)[] = [];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const random = seeded(Math.imul(seed, 3571) + Math.imul(i, 50021) + Math.imul(j, 7879) + 17);
      // Every other row half a stone along, as they are laid.
      const at: Vec2 = [(i + (j % 2 ? 0.5 : 0) + 0.5 + loose[0] * (random() - 0.5)) * high, yOrigin + (j + 0.5 + loose[1] * (random() - 0.5)) * high];
      const size = random();
      points.push(random() < keep && !free(at[1]) ? { at, size: size * 0.22 * high * high } : null);
    }
  const out: { ring: Ring; at: Vec2 }[] = [];
  points.forEach((p, n) => {
    if (!p) return;
    const [px, py] = p.at, i = n % across, j = Math.floor(n / across);
    if (i < 2 || i > across - 3 || j < 2 || j > j1 - j0 - 2) return;
    let ring: Ring = rect(px - 2.5 * high, py - 2.5 * high, px + 2.5 * high, py + 2.5 * high);
    const near: { d: number; nx: number; ny: number; at: number }[] = [];
    for (let v = Math.max(0, j - 3); v <= Math.min(j1 - j0, j + 3); v++)
      for (let u = Math.max(0, i - 3); u <= Math.min(across - 1, i + 3); u++) {
        const q = points[v * across + u];
        if (!q || q === p) continue;
        const nx = q.at[0] - px, ny = q.at[1] - py, d = Math.hypot(nx, ny);
        near.push({ d, nx: nx / d, ny: ny / d, at: (nx * px + ny * py) / d + (d * d + p.size - q.size) / (2 * d) });
      }
    near.sort((q, r) => q.d - r.d);
    for (const q of near) {
      if (!ring.length) break;
      ring = cutOff(ring, q.nx, q.ny, q.at);
    }
    if (ring.length) out.push({ ring: ring.map(([u, v]): Vec2 => [u * f, v]), at: [px * f, py] });
  });
  return out;
}
/** Of each outline, what is left inside its joints and wide enough to print. */
const inJoints = (rings: readonly Ring[], by: number, share: number) => rings.map((r) => inset(r, by)).filter((r) => r.length && inset(r, PRINTS / 2).length).map((r) => rounded(r, share));
/** The spans of a level (axis 1) or upright (axis 0) line inside an outline of any shape. */
function spans(ring: Ring, axis: 0 | 1, at: number): [number, number][] {
  const hits: number[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    if (p[axis] <= at !== q[axis] <= at) hits.push(p[1 - axis] + ((at - p[axis]) / (q[axis] - p[axis])) * (q[1 - axis] - p[1 - axis]));
  });
  hits.sort((a, b) => a - b);
  return hits.flatMap((h, i): [number, number][] => (i % 2 ? [] : [[h, hits[i + 1]]]));
}
/** A strip `width` wide along such a line, where all of it lies inside the outline. */
function strips(ring: Ring, axis: 0 | 1, at: number, width: number, from = -Infinity, to = Infinity): Ring[] {
  const [low, high] = [at - width / 2, at + width / 2].map((v) => spans(ring, axis, v));
  return low.flatMap(([a0, a1]) => high.flatMap(([b0, b1]): Ring[] => {
    const s = Math.max(a0, b0, from), e = Math.min(a1, b1, to);
    return e - s < 0.3 ? [] : [axis ? rect(s, at - width / 2, e, at + width / 2) : rect(at - width / 2, s, at + width / 2, e)];
  }));
}

// Flemish bond: a long brick and a short one in turn, each short one over the middle of a long one.
const FLEMISH = { course: 3.4, long: 8, short: 4 };
function* flemish(a: PatternArea) {
  const { course, long, short } = FLEMISH, k = roomy(a, course), c = course * k, pair = (long + short) * k;
  for (const [row, y] of rows(a, c)) {
    const shift = row % 2 ? pair / 2 : 0;
    for (let x = Math.floor((a.x[0] - shift) / pair) * pair + shift; x < a.x[1]; x += pair) yield { x, y, long: long * k, pair, c };
  }
}

/** Rows of bricks of one length each: how long, and how far along, by row. */
function laid(a: PatternArea, course: number, of: (row: number) => { long: number; shift: number }): Ring[] {
  const out: Ring[] = [];
  for (const [row, y] of rows(a, course)) {
    const { long, shift } = of(row);
    for (let x = Math.floor((a.x[0] - shift) / long) * long + shift; x < a.x[1]; x += long) out.push(rect(x, y, x + long, y + course));
  }
  return out;
}
/** The level joints of such rows. One that would leave a sliver above it, at the top of the face, runs on to the top. */
const levels = (a: PatternArea, high: number) => rowJoints(a, high).map((r) => (a.y[1] - r[2][1] < 0.4 ? rect(r[0][0], r[0][1], r[1][0], a.y[1] + 1) : r));
/** The upright joints at the start of each of those bricks. */
const uprights = (bricks: readonly Ring[], joint: number) => bricks.map((b) => rect(b[0][0] - joint / 2, b[0][1], b[0][0] + joint / 2, b[2][1]));

// English bond: a row of long bricks, a row of short ones, the short ones a quarter along so no joint runs up.
const ENGLISH = { course: 3.3, long: 8 };
const english = (a: PatternArea) => {
  const k = roomy(a, ENGLISH.course);
  return { course: ENGLISH.course * k, bricks: laid(a, ENGLISH.course * k, (row) => (row % 2 ? { long: (ENGLISH.long / 2) * k, shift: (ENGLISH.long / 4) * k } : { long: ENGLISH.long * k, shift: 0 })) };
};
// Long thin bricks, each row moved along by an amount of its own, never in line with the last.
const ROMAN = { course: 2.3, long: 15 };
const roman = (a: PatternArea) => {
  const k = roomy(a, ROMAN.course), long = ROMAN.long * k;
  return { course: ROMAN.course * k, bricks: laid(a, ROMAN.course * k, (row) => ({ long, shift: long * ([0, 0.45, 0.2, 0.7, 0.33, 0.83][((row % 6) + 6) % 6] + 0.06 * chance(a.seed, row, 9)) })) };
};

/** The bonds laid in level rows of brick, and how high a row of each is at 100 %. */
export const BRICK_COURSES: Readonly<Record<string, number>> = Object.freeze({ flemish: FLEMISH.course, english: ENGLISH.course, roman: ROMAN.course });
/** How high a row of one of them is drawn, at a factor and with joints so wide. */
export const courseAt = (id: string, k: number, joint: number) => { const c = BRICK_COURSES[id]; return c * Math.max(k, (joint + PRINTS) / c); };

// Old bricks: rows that sag, long and short ones as they came, no two alike.
const OLD = { course: 3.7, long: 8.4 };
function oldBricks(a: PatternArea) {
  const k = roomy(a, OLD.course - 0.4), c = OLD.course * k, long = OLD.long * k;
  // Level at the ends of the wall, where the rows of the next wall meet them.
  const calm = (x: number) => Math.min(1, Math.max(0, Math.min(x - a.x[0], a.x[1] - x) / (6 * k) - 0.5));
  const line = (row: number, x: number) => {
    const turn = 6.3 * chance(a.seed, row >> 1, 71);
    return a.yOrigin + row * c + 0.42 * k * calm(x) * (row <= 0 ? 0 : Math.sin(x / (9 * k) + turn) * 0.75 + Math.sin(x / (4.1 * k) + 2 * turn + row) * 0.35);
  };
  const units: Ring[] = [];
  for (const [row] of rows(a, c)) {
    const end = (i: number) => (i + (row % 2 ? 0.5 : 0) + 0.24 * (chance(a.seed, row, i) - 0.5)) * long;
    for (let i = Math.floor(a.x[0] / long) - 2; end(i) < a.x[1]; i++) {
      const at = chance(a.seed, row, i + 4001) < 0.24 ? [end(i), (end(i) + end(i + 1)) / 2, end(i + 1)] : [end(i), end(i + 1)];
      for (let n = 1; n < at.length; n++) units.push([[at[n - 1], line(row, at[n - 1])], [at[n], line(row, at[n])], [at[n], line(row + 1, at[n])], [at[n - 1], line(row + 1, at[n - 1])]]);
    }
  }
  return { units, c, k };
}

// Fallen plaster: what is left of it, and the bricks behind it.
const FALLEN = { course: 3.4, long: 8, wide: 38, high: 27 };
function fallen(a: PatternArea): { patches: Ring[]; cracks: Ring[]; k: number } {
  const k = roomy(a, FALLEN.course), w = FALLEN.wide * k, h = FALLEN.high * k, patches: Ring[] = [], cracks: Ring[] = [];
  for (let j = Math.floor((a.y[0] - a.yOrigin) / h) - 1; a.yOrigin + j * h < a.y[1]; j++)
    for (let i = Math.floor(a.x[0] / w) - 1; i * w < a.x[1] + w; i++) {
      const random = seeded(Math.imul(a.seed, 3571) + Math.imul(i, 50021) + Math.imul(j, 7879) + 99);
      const big = random() < 0.72, size = big ? 0.8 + 0.28 * random() : 0.28 + 0.2 * random();
      const cx = (i + (j % 2 ? 0.5 : 0) + 0.5 + 0.12 * (random() - 0.5)) * w, cy = a.yOrigin + (j + 0.42 + 0.16 * (random() - 0.5)) * h;
      if (random() < 0.12) continue;
      // Broken off in flakes: long bulges first, a ragged edge over them.
      const n = big ? 22 : 11, t1 = 6.3 * random(), t2 = 6.3 * random();
      const ring = Array.from({ length: n }, (_, s): Vec2 => {
        const t = (2 * Math.PI * (s + 0.5 * (random() - 0.5))) / n,
          r = size * (0.76 + 0.13 * Math.sin(2 * t + t1) + 0.12 * Math.sin(3 * t + t2) + 0.17 * (random() - 0.5));
        return [cx + Math.cos(t) * r * 0.46 * w, cy + Math.sin(t) * r * 0.46 * h];
      });
      patches.push(ring);
      if (!big) continue;
      // A crack or two running on from its edge.
      for (const s of [Math.floor(random() * 5), 12 + Math.floor(random() * 5)]) {
        let p = ring[s], turn = Math.atan2(p[1] - cy, p[0] - cx);
        for (let m = 0; m < 3; m++) {
          turn += (random() - 0.5) * 1.5;
          const len = (1.6 + 1.6 * random()) * k, q: Vec2 = [p[0] + Math.cos(turn) * len, p[1] + Math.sin(turn) * len];
          cracks.push(band(p, q, 0.5), ngon(q, 0.25, 8));
          p = q;
        }
      }
    }
  return { patches, cracks, k };
}

// Flint: knobbly stones in a lot of mortar, two rows of brick through it every so often, as such walls are built.
const FLINT = { size: 3.7, course: 3.4, field: 23.2 };
function flint(a: PatternArea) {
  const k = roomy(a, FLINT.size - 0.9), size = FLINT.size * k, c = FLINT.course * k, turn = FLINT.field * k + 2 * c;
  const into = (y: number) => (((y - a.yOrigin) % turn) + turn) % turn;
  const nodules = stones(a, size * 1.12, size, 0.92, [0.62, 0.62], (y) => into(y) > turn - 2 * c).flatMap(({ ring, at }) => {
    const b = boundsOf(ring), foot = at[1] - into(at[1]);
    const cut = clipRing(ring, [b[0], foot, b[2], foot + turn - 2 * c]);
    return cut.length ? [cut] : [];
  });
  const bands: number[] = [];
  for (const [, y] of rows({ y: a.y, yOrigin: a.yOrigin - 2 * c }, turn)) if (y > a.yOrigin) bands.push(y);
  const long = 8 * k;
  const bricks = bands.flatMap((y) => [0, 1].flatMap((n) => laid({ ...a, y: [y + n * c, y + (n + 1) * c - 1e-6], yOrigin: y + n * c }, c, () => ({ long, shift: n * long / 2 }))));
  return { nodules, bricks, lines: bands.flatMap((y) => [y, y + c, y + 2 * c]), k };
}

// Rubble: stones as they came out of the field, wider than high.
const RUBBLE = { wide: 8.8, high: 5 };
const rubble = (a: PatternArea) => {
  const k = roomy(a, 3.4);
  return { k, units: stones(a, RUBBLE.wide * k, RUBBLE.high * k, 0.88, [0.72, 0.34]).map((s) => s.ring) };
};

// Big blocks with a groove between them that slopes in from both sides.
const BLOCK = { high: 13, long: 27, deep: 2.4 };
const blocks = (a: PatternArea) => {
  const high = BLOCK.high * a.k, long = BLOCK.long * a.k;
  // As wide as it takes to slope at 45 degrees, so it also prints standing; a flat foot of half a joint.
  const deep = a.standing ? 1.8 : BLOCK.deep, foot = a.joint / 4, half = Math.min(high / 4, foot + deep * a.depth);
  return { high, deep, foot, half, units: laid(a, high, (row) => ({ long, shift: row % 2 ? long / 2 : 0 })) };
};

// Concrete cast against boards: how high a board is, how wide a panel of them, and the holes of the ties, two rows of two to a panel.
const CAST = { board: 4.6, long: 46, every: 4, hole: 2.1 };
const PRECAST = { wide: 44, high: 29, rim: 3.6 };

export const MASONRY: readonly Pattern[] = [
  {
    id: 'flemish',
    label: 'Bricks, Flemish bond',
    words: 'bricks in Flemish bond',
    on: ['wall', 'loose'],
    colours: { face: 0x9c4a38, joint: 0xcdc6b8 },
    picture: 'M0 7H60M0 14H60M0 21H60M12 0V7M20 0V7M32 0V7M40 0V7M52 0V7M2 7V14M10 7V14M22 7V14M30 7V14M42 7V14M50 7V14M12 14V21M20 14V21M32 14V21M40 14V21M52 14V21M2 21V28M10 21V28M22 21V28M30 21V28M42 21V28M50 21V28',
    smallest: 2.8,
    mortar: true,
    uneven: true,
    draw: (a) => {
      const j = a.joint / 2;
      return [
        { rings: rowJoints(a, FLEMISH.course * roomy(a, FLEMISH.course)), corner: true },
        { rings: [...flemish(a)].flatMap(({ x, y, long, c }) => [rect(x - j, y, x + j, y + c), rect(x + long - j, y, x + long + j, y + c)]) },
      ];
    },
    units: (a) => [...flemish(a)].flatMap(({ x, y, long, pair, c }) => [rect(x, y, x + long, y + c), rect(x + long, y, x + pair, y + c)]),
  },
  {
    id: 'english',
    label: 'Bricks, English bond',
    words: 'bricks in English bond',
    on: ['wall', 'loose'],
    colours: { face: 0xa85a3e, joint: 0xd3ccbd },
    picture: 'M0 7H60M0 14H60M0 21H60M8 0V7M24 0V7M40 0V7M56 0V7M4 7V14M12 7V14M20 7V14M28 7V14M36 7V14M44 7V14M52 7V14M8 14V21M24 14V21M40 14V21M56 14V21M4 21V28M12 21V28M20 21V28M28 21V28M36 21V28M44 21V28M52 21V28',
    smallest: 1.9,
    mortar: true,
    uneven: true,
    draw: (a) => {
      const { course, bricks } = english(a);
      return [{ rings: levels(a, course), corner: true }, { rings: uprights(bricks, a.joint) }];
    },
    units: (a) => english(a).bricks,
  },
  {
    id: 'roman',
    label: 'Bricks, long and thin',
    words: 'long thin bricks',
    on: ['wall', 'loose'],
    colours: { face: 0x86705f, joint: 0xcfc7b8 },
    picture: 'M0 4H60M0 8H60M0 12H60M0 16H60M0 20H60M0 24H60M28 0V4M12 4V8M43 4V8M34 8V12M3 8V12M21 12V16M52 12V16M9 16V20M40 16V20M26 20V24M57 20V24M16 24V28M47 24V28',
    smallest: 1.31,
    mortar: true,
    uneven: true,
    draw: (a) => {
      const { course, bricks } = roman(a);
      return [{ rings: levels(a, course), corner: true }, { rings: uprights(bricks, a.joint) }];
    },
    units: (a) => roman(a).bricks,
  },
  {
    id: 'oldbrick',
    label: 'Bricks, old and uneven',
    words: 'old uneven bricks',
    on: ['wall', 'loose'],
    colours: { face: 0x9a5540, joint: 0xc3b8a4 },
    picture: 'M0 27.8L5.1 27.7L5.7 27.1L5.6 22.6L5.1 22.1L0 22.2ZM7.6 26L9 27.5L14.8 28L22.8 28L22.7 24.8L20.8 22.9L7.8 22L7.3 22.6ZM28.8 28L29.6 27.2L29.6 24.2L29 23.5L24.5 23.1L23.9 23.6L23.9 28ZM36.4 28L36.5 23.8L35.9 23.3L31.5 23.5L30.9 24.1L31 28ZM38 27L39 28L52.3 28L52.2 23.6L51.7 23L38.5 23.3L37.9 23.8ZM60 28L60 23L54.4 23L53.8 23.6L53.8 28ZM1.5 18.8L3.5 20.8L14.7 21.3L15.2 20.7L15.3 15.8L14.7 15.2L1.9 15.1L1.4 15.6ZM16.9 20.3L17.5 20.9L29.6 21.9L30.1 21.4L30.1 17.9L28 15.7L17.2 15.2L16.7 15.7ZM31.5 21.5L32.1 22.1L38 22L38.6 21.4L38.5 16.7L38 16.1L31.9 15.9L31.4 16.4ZM40.1 21.3L40.7 21.9L46.4 21.9L46.9 21.3L46.7 16.7L46.1 16.1L40.4 16.2L39.8 16.8ZM48.5 21.1L49.1 21.6L60 21.8L60 16.5L48.8 16.2L48.3 16.7ZM0 13.6L5.9 13.5L6.4 12.9L6.5 9L5.9 8.4L0 8.3ZM7.7 12.5L8.3 13.1L21.5 13.9L22.1 13.4L22.1 9.6L21.5 9L8.2 8.2L7.7 8.7ZM23.4 13.5L24 14.1L37.9 14.7L38.4 14.1L38.3 11L36.1 9L24 8.6L23.4 9.1ZM40.1 14.2L40.6 14.7L52 14.4L52.7 13.8L53.1 9.6L52.6 9.1L40.6 9.1L40.1 9.7ZM54.6 14.2L55.2 14.8L60 14.8L60 9.3L55.1 9.1L54.5 9.6ZM0.6 6.1L1.1 6.7L13.8 7L14.4 6.4L14.4 2.3L13.8 1.7L2.1 1L0.6 2.4ZM16 6.5L16.6 7.1L21.6 7.3L22.1 6.7L21.9 3L20.1 1.4L17.4 1.4L15.7 3.3ZM23.6 6.8L24.2 7.4L29.3 7.3L29.8 6.8L29.6 2.2L28.9 1.6L25.2 1.6L23.4 3.5ZM31.4 6.5L31.9 7.1L47.2 7.6L47.7 7.1L47.8 2.3L47.3 1.8L32.1 1.7L31.6 2.2ZM49 7.1L49.6 7.7L59.9 8.1L60 8L60 2.6L60 2.6L49.8 1.8L49.2 2.4Z',
    smallest: 1.88,
    deep: 1.4,
    mortar: true,
    uneven: true,
    draw: (a) => {
      const { units, c, k } = oldBricks(a), deep = a.standing ? 1 : 1.4;
      const bricks = units.map((u, i): Ring => {
        // Each corner drawn in by an amount of its own, and now and then one knocked off.
        const j = a.joint / 2, [p, q, r, s] = u, less = (n: number) => j + 0.3 * k * chance(a.seed + 1, i, n) ** 2;
        const ring: Vec2[] = [[p[0] + less(0), p[1] + less(1)], [q[0] - less(2), q[1] + less(3)], [r[0] - less(4), r[1] - less(5)], [s[0] + less(6), s[1] - less(7)]];
        return ring.flatMap((v, n): Vec2[] => {
          const cut = chance(a.seed + 2, i, n) < 0.16 ? (0.7 + 0.6 * chance(a.seed + 2, i, n + 9)) * k : 0.3 * k;
          const to = (w: Vec2): Vec2 => {
            const d = Math.hypot(w[0] - v[0], w[1] - v[1]), l = Math.min(cut, d / 3);
            return [v[0] + ((w[0] - v[0]) / d) * l, v[1] + ((w[1] - v[1]) / d) * l];
          };
          return [to(ring[(n + 3) % 4]), to(ring[(n + 1) % 4])];
        });
      });
      const back = (from: number, to: number) => units.filter((u, i) => chance(a.seed + 3, i) >= from && chance(a.seed + 3, i) < to && u[0][0] > a.x[0] + 2 && u[1][0] < a.x[1] - 2);
      const ends = [...rows(a, c)].filter(([, y]) => y > a.y[0] + 1e-9).flatMap(([, y]) => [rect(a.x[0] - 1, y - a.joint / 2, a.x[0] + 3 * k, y + a.joint / 2), rect(a.x[1] - 3 * k, y - a.joint / 2, a.x[1] + 1, y + a.joint / 2)]);
      return [
        { rings: ends, depth: deep, corner: true },
        ...allBut(a, bricks, { depth: deep }),
        { rings: back(0, 0.25), depth: deep * 0.3, mark: 'face' },
        { rings: back(0.25, 0.42), depth: deep * 0.6, mark: 'face' },
      ];
    },
    units: (a) => oldBricks(a).units,
  },
  {
    id: 'rubble',
    label: 'Rubble stone',
    on: ['wall', 'loose'],
    colours: { face: 0x9c917c, joint: 0xcfc7b6 },
    picture: 'M9.8 24L2.1 25.4L0 26.6L0 26.8L0 28L16.1 28L16.1 26.6L15.4 25L12.5 23.9ZM34.2 28L33.7 24L33.3 22.2L32.7 21.7L29.9 22.2L19.9 24.8L17.3 26.6L17.3 28ZM48.4 28L48.3 25.4L46 24.1L37 23L35 24.4L35.4 28ZM52.1 23.7L50 24.2L49.5 25.4L49.6 28L60 28L60 26.7L54.3 24.3ZM8.1 18.4L0 17.1L0 24.4L1.6 24.3L9.2 22.9L11 21.8L10.4 19.3ZM29.7 17.6L20 15.1L16.4 15.1L12.4 17.8L11.6 19.1L12.2 21.8L13.1 22.8L16.1 24L19.4 23.7L29.5 21.1L32.1 20.1L32.2 18.6ZM45.9 16.4L36.3 17.5L33.4 18L33.4 18.5L33.3 20.2L33.4 20.8L34.1 21.3L36.8 21.7L46.3 22.9L49.4 23.1L51.6 22.6L52.2 21.6L52.4 18.5L51.7 17.4L49.1 16.4ZM60 16L59.3 16L54.8 17.3L53.5 18.5L53.4 21.7L55 23.3L60 25.4ZM0.9 9.5L0 11.8L0 15.4L0.5 16L8.5 17.2L11.6 16.9L15.6 14.3L16.5 13.1L15.9 11.2L14.6 10.2L10.4 8.3L8 7.8L2.8 8.2ZM32.8 9.3L29.4 7.8L26.6 8L18.9 10.1L17.1 11.1L17.7 12.9L20.3 14L30.1 16.5L32.9 16.9L33.1 15.6L33.6 10.9ZM47.9 13.9L48 9.4L46.3 8.4L39.4 8.8L37.1 9.1L35.4 9.6L34.8 10.9L34.3 15.3L36.5 16.2L45.5 15.3ZM59.8 13.7L59.8 10.5L58.2 9.2L52 7.7L50.2 7.5L49.5 7.9L49.2 9.2L49.1 13.9L49.7 15.4L52.4 16.4L54.2 16.3L58.7 14.9ZM9.4 5.5L10.9 1.1L9.6 0L0 0L0 6.6L0.2 6.7L2.5 7L7.7 6.7ZM12.2 1.1L10.6 5.7L11.2 7.3L15.2 9.2L18.2 9.1L26 6.9L27.8 5.5L27.4 2.4L25.4 1L21.6 0L12.9 0ZM37.4 6.6L39.1 1.4L38.6 0L32.3 0L29.4 1.1L28.6 2.3L29 5.5L30 6.8L33.5 8.3L34.8 8.5L36.6 8ZM42.8 0L41.9 0.1L40.4 1.5L38.7 6.4L40.1 7.6L46.8 7.1L48.7 6.9L49.5 6.5L49.8 5.5L49.9 2.3L49.4 1.1L47.6 0ZM60 0.9L53.5 1.5L51.1 2.5L51 5.5L52.5 6.6L58.7 8.2L60 8.2Z',
    smallest: 1.2, // drawn no smaller than two thirds: finer it only takes long to cut
    deep: 1.8,
    mortar: true,
    uneven: true,
    draw: (a) => {
      const { units, k } = rubble(a), deep = a.standing ? 1 : 1.8, by = a.joint / 2 + 0.05 * k;
      const inside = (from: number, to: number) => units.filter((u, i) => chance(a.seed + 3, i) >= from && chance(a.seed + 3, i) < to && Math.min(...u.map((p) => p[0])) > a.x[0] + 2 && Math.max(...u.map((p) => p[0])) < a.x[1] - 2);
      return [
        ...allBut(a, inJoints(units, by, 0.17), { depth: deep }),
        // Their edges a step lower: round stones, not flat ones.
        ...allBut(a, units.map((u) => inset(u, by + 0.55 * k)).filter((u) => u.length && inset(u, PRINTS / 2).length).map((u) => rounded(u, 0.25)), { depth: deep * 0.5, mark: 'face' }),
        { rings: inside(0, 0.35), depth: deep * 0.25, mark: 'face' },
      ];
    },
    units: (a) => rubble(a).units,
  },
  {
    id: 'flint',
    label: 'Flint with brick rows',
    words: 'flint with rows of brick',
    on: ['wall', 'loose'],
    colours: { face: 0x5a5c5f, joint: 0xd2cbbc },
    picture: 'M50.2 26.1L48.3 27.5L48.1 28L53.6 28L53.4 26.9L52.1 25.9ZM8 23.3L5.9 22.7L4 22.6L2.8 23.3L2.1 24.4L2.1 25.6L3.4 26.8L5.5 27.5L7.3 27.4L8.1 26.6L8.8 25.4L9.1 24.4ZM11.3 26.9L13.2 28L16.5 28L16.3 26.7L15 24.2L13.7 22.6L12.9 22.4L11.9 22.7L11.1 23.3L10.4 24.3L10.1 25.4ZM20.9 23.6L19.4 22.4L17.7 22L16.4 22.4L16.4 24L17.7 26.4L18.9 28L19.1 28L20.2 28L20.6 27.9L21.1 26.8L21.5 25.2ZM26 23.4L24.2 24.1L22.9 25.3L22.4 26.7L23.7 27.7L26.2 27.8L28 27.8L27.8 26.4L27.4 24.3ZM35.8 25.5L35.5 23.3L35.1 21.8L34.6 21.4L32.7 21.4L30 21.8L28.3 22.2L28.6 23.7L29.1 26.1L30.1 27.8L30.9 28L32.3 28L33 27.9L34.8 27.2ZM42.7 25.3L43.1 22.6L43 20.8L41.2 21.1L38.4 21.8L36.9 23.4L37.1 25.5L38 27.1L39.3 27.8L40.7 27.8L41.8 27.2ZM48.7 23.7L46.4 22.1L44.7 21.3L44.4 22.7L44 25.3L44.5 26.9L45.7 27.2L47.3 26.6L49 25.3ZM58.3 25.1L58.1 23.8L57.2 22.5L55.8 21.8L54.2 22.2L53 23.6L53 25L54.3 26L56 26.4L57.5 26.1ZM3.8 20.1L3.5 18.2L1.8 17.4L0 17.8L0 21.8L0.4 22L2.1 22.2L3.3 21.6ZM9.1 15.6L6.7 15.7L4.8 16.4L4.7 17.8L5.1 19.9L6.5 21.5L8.6 22.2L10.4 22.2L11.1 21.6L11.3 19.7L10.7 17.1ZM18.7 19.4L19.6 17.5L18 15.8L14.3 14.9L11.8 14.8L12 16.6L12.5 19.4L13.3 21.2L14.2 21.4L15.6 21.3L17.2 20.8ZM21 17.6L20 19.6L20.3 21.5L21.8 22.6L23.9 22.8L25.9 22L27.2 21.4L26.8 20L26.1 17.6L25 16L23.9 15.7L22.8 15.7L22 16.1ZM33.8 19L33.7 17.5L31.9 16.4L28.8 16.2L27.4 17.3L28 19.5L29.9 20.5L32.3 20.2ZM40 16.6L37.2 16L35.2 16L35 17.3L35 19.1L35.4 20.4L35.9 20.8L37.8 20.6L40.6 19.9L42.1 18.9L41.8 17.7ZM46.1 18.5L48.1 16L48.6 13.4L47.4 11.5L45.7 12.1L43.9 14.9L43.1 17.4L43.4 18.8L44 19.9L44.7 20ZM49.2 16.8L47.3 19.1L47.5 21.3L49.8 22.9L52 22.8L53.3 21.2L54.1 19.5L54.2 18.1L53.2 16.8L51.3 15.9ZM55.5 18.2L55.4 19.4L56.3 20.6L57.8 21.3L59.5 21.1L60 20.8L60 16.2L58.6 16.3L56.7 17ZM3.3 13.1L1.6 9.8L0 8.2L0 16.4L1.8 16.1L4.1 15.2ZM3 9.7L4.5 12.7L6.9 14.4L9.2 14.3L11.1 13.6L11.5 11.9L11.8 9.4L9.4 7.9L4.7 7.9ZM13.2 9.3L12.8 11.7L14.9 13.7L18.7 14.7L21.4 15L22 14.7L21.7 12.7L20.5 9.7L18.1 7.9L15.1 7.9ZM27.2 13.7L28.7 11.6L29 9.7L27.9 8.6L25.6 7.9L22.8 7.9L21.9 9.6L23 12.6L24.3 14.5L25.4 14.8L26.2 14.9ZM34.1 10L32 10.6L30.1 11.9L28.7 13.8L29.6 15L32.4 15.2L34.6 14.8L34.9 13.3L35.1 11.1ZM37.3 8.2L36.9 8.8L36.5 10.6L36.2 12.9L37.6 14.7L40.3 15.4L43 13.9L45 10.8L46 8.2L43.7 7.9L39.8 7.9ZM58.9 12.9L58.6 9.8L55.4 7.9L50.3 7.9L47.3 8.6L48.2 10.3L49.7 12.7L51.7 14.7L53.8 15.7L56.1 15.9L58 15.2ZM29.5 8.4L30.2 9.1L32 9.2L34.3 8.7L35.9 8L34.1 7.9L30.9 7.9ZM0 6.8L2.9 6.8L2.9 2L0 2ZM3.9 6.8L16.5 6.8L16.5 2L3.9 2ZM17.5 6.8L30.1 6.8L30.1 2L17.5 2ZM31.1 6.8L43.7 6.8L43.7 2L31.1 2ZM44.7 6.8L57.3 6.8L57.3 2L44.7 2ZM58.3 6.8L60 6.8L60 2L58.3 2Z',
    smallest: 1.2, // drawn no smaller than two thirds: finer it only takes long to cut
    deep: 1.4,
    mortar: true,
    uneven: true,
    draw: (a) => {
      const { nodules, bricks, lines, k } = flint(a), deep = a.standing ? 1 : 1.4, j = a.joint / 2;
      return [
        { rings: lines.map((y) => rect(a.x[0] - 1, y - j, a.x[1] + 1, y + j)), depth: deep, corner: true },
        ...allBut(a, [...inJoints(nodules, j + 0.08 * k, 0.27), ...bricks.map((b) => inset(b, j))], { depth: deep }),
        // Some split open, their flat face further back.
        { rings: nodules.filter((u, i) => chance(a.seed + 3, i) < 0.4 && Math.min(...u.map((p) => p[0])) > a.x[0] + 2 && Math.max(...u.map((p) => p[0])) < a.x[1] - 2), depth: deep * 0.4, mark: 'face' },
      ];
    },
    units: (a) => {
      const { nodules, bricks } = flint(a);
      return [...nodules, ...bricks];
    },
  },
  {
    id: 'roughcast',
    label: 'Rough render',
    on: ['wall', 'loose'],
    colours: { face: 0xddd3bd, joint: 0xb5aa94 },
    picture: 'M54.1 25.9L51.5 27.8L51.5 28L56 28ZM3.7 26.8L3.9 23.6L0 21.4L0 27.8ZM10.8 28L11.4 24.2L9.1 21.7L6.2 24.5L6.8 28ZM13.7 23.8L15.5 23.5L16.1 20.9L13.7 19.9L11.9 21.4ZM21.1 28L22.9 25.6L20.4 23.6L17.4 25.2L18 28ZM29 28L29 26L25.5 25.8L25 28ZM31.3 26.7L32.6 28L32.7 28L34.6 26.2L33.3 24.6L31.7 24.9ZM41.8 23.3L42.1 20.4L38.2 19.6L36.8 22.8L39.4 24.6ZM52.8 25.8L53 23.6L49.6 23L48.8 25.2L50.3 27.1ZM49.1 22.9L48.9 27L51.7 27.7L53.6 24.4L51.8 22.2ZM60 21.8L60 21.8L58 24.3L59.5 25.9L60 25.8ZM1.9 14.6L3.4 17.8L7.4 17L7.5 13.8L4.4 12.5ZM8 16.2L7 17.3L7.3 19.1L9.4 19.1L9.7 17.3ZM18.5 21L19.1 19.4L17.4 18.4L16.2 19.7L17.1 21.1ZM22.1 24L23.5 20.2L21.2 18.8L18.3 20L19.4 23ZM25.4 16.6L27.1 18L29.2 16.4L28.6 14.2L26.2 14.1ZM34.1 18.1L32 18.6L31.9 20.2L33.5 20.7L34.4 19.8ZM44.4 14.3L42.3 15.4L42.4 17.2L44.2 18.2L46 16.1ZM45.8 19.3L50.1 19.9L50.2 16L46.6 13.3L43.7 16.7ZM55.3 20.6L58 19.5L58.7 16L55.5 13.9L53.4 16.9ZM2 7.8L0 10.5L0 11.2L2.7 13.8L6.7 12.1L5.8 8.4ZM8.8 12.7L10.4 13L11.5 11.1L10.3 10L8.5 10.5ZM20.4 11.3L21 8.5L17.2 7.6L16 10.5L18 12.8ZM25.9 14L25.6 12.1L23.2 12.4L22.9 14.4L24.3 15ZM30.2 13.8L32.3 13.5L31.8 10.9L29.9 10.3L28.5 12ZM36.3 6.4L34.2 7.3L33.8 9.6L35.8 10.3L37.3 8.2ZM42 14.1L41.6 11L37.9 10.9L37.1 14.2L39.4 16.2ZM49.6 9.5L47.2 9.1L46.8 12.1L49.1 13.4L50.3 11.8ZM53.6 14L55.6 13.3L55.5 10.6L53.1 9.8L51.7 12.4ZM57.8 13.3L60 14.2L60 9.8L58.4 10.3ZM1.5 4.1L2.8 2.5L2.4 1.1L0.3 1.3L0 3.2ZM5.2 2.7L2.5 5.6L4.2 9.1L8 8.4L8.7 4.4ZM15.6 4.3L13.6 5.6L14.6 8.8L17 8.7L18.5 5.9ZM22.2 5.8L25.8 4.5L26.8 1.1L24.1 0L22.5 0L20 2.2ZM25.3 5.6L28.3 6.3L30.8 5L29.4 1.7L25.6 2ZM37.4 5.7L39.5 3.1L37.6 0.1L34.8 0.9L34.6 3.5ZM42.4 8.6L44 9.1L44.6 7.5L44.1 6.3L41.9 6.9ZM44.5 2L43.1 5L45.5 8L48.7 6.1L48.2 2.4ZM53.1 2.8L50 2.8L49.5 5.7L52.2 7.5L54.7 6.2ZM60 2.3L58.7 1.7L56.7 4.9L58.7 7L60 6.5ZM31.7 1.6L35.8 2L37.1 0L31.7 0ZM57 1.7L59 1.5L58.8 0L56.3 0L55.9 0.5Z',
    smallest: 1,
    // Gravel thrown at wet render: single stones and clumps of them, the render between them a shade darker, or the wall looks smooth from a step away.
    draw: (a) => {
      const step = 2.7 * a.k, lumps: Ring[] = [];
      for (let j = Math.floor((a.y[0] - a.yOrigin) / step) - 1; a.yOrigin + j * step < a.y[1] + step; j++)
        for (let i = Math.floor(a.x[0] / step) - 1; i * step < a.x[1] + step; i++) {
          const random = seeded(Math.imul(a.seed, 3571) + Math.imul(i, 50021) + Math.imul(j, 7879) + 7);
          const cx = (i + random()) * step, cy = a.yOrigin + (j + random()) * step, turn = random() * 6, size = 0.6 + 0.75 * random() ** 1.6;
          const lump = Array.from({ length: 5 }, (_, n): Vec2 => {
            const t = turn + (2 * Math.PI * (n + 0.3 * random())) / 5, r = size * (0.85 + 0.35 * random()) * a.k;
            return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
          });
          // Not one of which only a crumb shows at the top.
          if (boundsOf(lump)[1] < a.y[1] - 0.6) lumps.push(lump);
        }
      return allBut(a, lumps, { depth: 0.8, mark: 'grain' });
    },
  },
  {
    id: 'fallenplaster',
    label: 'Plaster fallen off brick',
    words: 'plaster fallen off the brick',
    on: ['wall', 'loose'],
    // The bricks in the colour of a joint, their joints a shade of the plaster.
    colours: { face: 0xe2d8c2, joint: 0xa4533c },
    second: 'paint the bare bricks',
    picture: 'M27.3 16.2L25.4 14.7L24.4 12.6L21.8 9.5L19 7.5L15.2 7.8L13.1 7.5L8.3 7.9L6.6 10.4L7.1 13.5L5.3 15.3L4.4 16.7L2.7 18.7L1.3 22.9L5.3 25L7 26.7L12.1 25.8L15.4 24.1L16.9 22.1L21.3 22.1L23.5 20.4L25.5 19.6ZM60 9.5L59.7 9.4L57 8.1L54.2 5.9L51.8 4.9L47.8 6.7L45.3 9.3L41 10.4L38.1 12.2L36.5 16.1L36.6 17.9L41 21.3L45.8 21.8L48.8 21.6L51.3 21L54.8 23L59.1 23.6L60 23.5ZM0 0L0 2.9L2.4 3.5L6.3 1.9L7.1 0ZM12.7 24.9H13.3M5.2 24.6H13.8M9 24.6V21.2M17 22.1V21.2M1.9 21.2H22M5 21.2V17.8M13 21.2V17.8M21 21.2V17.8M3.7 17.8H26.3M9 17.8V14.4M17 17.8V14.4M25 17.8V14.6M6.5 14.4H25.1M13 14.4V11M21 14.4V11M6.8 11H22.8M9 11V7.9M17 11V7.7M57 23.2V21.2M42.6 21.2H49.2M52.2 21.2H60M45 21.2V17.8M53 21.2V17.8M36.8 17.8H60M41 17.8V14.4M49 17.8V14.4M57 17.8V14.4M37.3 14.4H60M45 14.4V11M53 14.4V11M40.5 11H60M40.7 10.8H41.3M49 11V7.6M57 11V8.3M47.2 7.6H56M53 7.6V5.5M1 3.1V0.8M0 0.8H6.7M5 0.8V-2.6',
    smallest: 1.9,
    deep: 1.4,
    mortar: true,
    draw: (a) => {
      const { patches, cracks, k } = fallen(a), c = FALLEN.course * k, long = FALLEN.long * k, joints: Ring[] = [];
      for (const p of patches) {
        const [x0, y0, x1, y1] = boundsOf(p);
        for (let row = Math.floor((y0 - a.yOrigin) / c); a.yOrigin + row * c < y1; row++) {
          const y = a.yOrigin + row * c, shift = row % 2 ? long / 2 : 0;
          joints.push(...strips(p, 1, y, a.joint));
          for (let x = Math.floor((x0 - shift) / long) * long + shift; x < x1; x += long) joints.push(...strips(p, 0, x, a.joint, y, y + c));
        }
      }
      return [
        { rings: patches, depth: 0.8 },
        { rings: joints, depth: 1.4, mark: 'grain' },
        { rings: cracks, depth: 0.7, mark: 'grain' },
      ];
    },
  },
  {
    id: 'boardmarked',
    label: 'Poured concrete, board marks',
    words: 'poured concrete with board marks',
    on: ['wall', 'loose'],
    colours: { face: 0xb3b1a9, joint: 0x6b6a66 },
    picture: 'M0 5H60M0 10H60M0 15H60M0 20H60M0 25H60M30 0V28M6.1 7.5A1.4 1.4 0 1 0 8.9 7.5A1.4 1.4 0 1 0 6.1 7.5ZM21.1 7.5A1.4 1.4 0 1 0 23.9 7.5A1.4 1.4 0 1 0 21.1 7.5ZM36.1 7.5A1.4 1.4 0 1 0 38.9 7.5A1.4 1.4 0 1 0 36.1 7.5ZM51.1 7.5A1.4 1.4 0 1 0 53.9 7.5A1.4 1.4 0 1 0 51.1 7.5ZM6.1 22.5A1.4 1.4 0 1 0 8.9 22.5A1.4 1.4 0 1 0 6.1 22.5ZM21.1 22.5A1.4 1.4 0 1 0 23.9 22.5A1.4 1.4 0 1 0 21.1 22.5ZM36.1 22.5A1.4 1.4 0 1 0 38.9 22.5A1.4 1.4 0 1 0 36.1 22.5ZM51.1 22.5A1.4 1.4 0 1 0 53.9 22.5A1.4 1.4 0 1 0 51.1 22.5Z',
    smallest: 1.6,
    deep: 2,
    draw: (a) => {
      const { k, seed } = a, high = CAST.board * k, long = CAST.long * k, hole = (CAST.hole / 2) * k, low: Ring[][] = [[], []], ends: Ring[] = [], streaks: Ring[] = [], holes: Ring[] = [];
      const thin = Math.max(0.4, a.joint * 0.7);
      for (const [row, y] of rows(a, high)) {
        const set = Math.floor(3 * chance(seed, row, 5));
        if (set) low[set - 1].push(rect(a.x[0] - 1, y, a.x[1] + 1, y + high));
        const holed = ((row % CAST.every) + CAST.every) % CAST.every === 1;
        for (let i = Math.floor(a.x[0] / long) - 1; i * long < a.x[1]; i++) {
          const x = i * long;
          if (holed) for (const share of [0.25, 0.75]) holes.push(ngon([x + share * long, y + high / 2], hole, 20));
          // The grain of the wood, pressed into the concrete here and there; in low boards it would leave slivers.
          else for (let n = 0; n < 2; n++) {
            const pick = (salt: number) => chance(seed + salt, row * 9 + n, i);
            if (pick(1) < 0.35 || high < 3.5) continue;
            const from = x + (n / 2 + 0.05 + 0.18 * pick(2)) * long, up = y + high * (0.3 + 0.4 * pick(3));
            streaks.push(band([from, up], [from + (4 + 7 * pick(4)) * k, up + 0.4 * k * (pick(5) - 0.5)], 0.45));
          }
        }
      }
      for (let x = Math.floor(a.x[0] / long) * long; x < a.x[1]; x += long) ends.push(rect(x - a.joint / 2, a.y[0] - 1, x + a.joint / 2, a.y[1] + 1));
      return [
        { rings: low[0], depth: 0.25, mark: 'face', corner: true },
        { rings: low[1], depth: 0.45, mark: 'face', corner: true },
        { rings: levels({ ...a, joint: thin }, high), mark: 'grain', corner: true },
        { rings: ends },
        { rings: streaks, depth: 0.9, mark: 'grain' },
        { rings: holes, depth: 2 },
      ];
    },
  },
  {
    id: 'precast',
    label: 'Precast concrete panels',
    on: ['wall', 'loose'],
    colours: { face: 0xc2beb3, joint: 0x6f6d68 },
    picture: 'M0 1H60M0 27H60M1 1V27M30 1V27M59 1V27M5 5H26V23H5ZM34 5H55V23H34Z',
    smallest: 1.4,
    draw: (a) => {
      const { k, joint } = a, w = PRECAST.wide * k, h = PRECAST.high * k, rim = PRECAST.rim * k, field: Ring[] = [], inner: Ring[] = [], pockets: Ring[] = [];
      const wide = Math.max(joint, 0.8);
      const panels = laid(a, h, () => ({ long: w, shift: 0 }));
      for (const [[x0, y0], , [x1, y1]] of panels) {
        field.push(rect(x0 + rim, y0 + rim, x1 - rim, y1 - rim));
        inner.push(rect(x0 + rim + 0.8 * k, y0 + rim + 0.8 * k, x1 - rim - 0.8 * k, y1 - rim - 0.8 * k));
        // Lifting holes in the corners of the rim, midway between its edges, where enough is left on both sides.
        const at = (wide / 2 + rim) / 2;
        if (at - wide / 2 - 0.7 * k >= 0.4) for (const x of [x0 + at, x1 - at]) for (const y of [y0 + at, y1 - at]) pockets.push(ngon([x, y], 0.7 * k, 12));
      }
      return [
        { rings: levels({ ...a, joint: wide }, h), corner: true },
        { rings: uprights(panels, wide) },
        { rings: field, depth: 0.4, mark: 'face' },
        { rings: inner, depth: 0.8, mark: 'face' },
        { rings: pockets },
      ];
    },
    units: (a) => laid(a, PRECAST.high * a.k, () => ({ long: PRECAST.wide * a.k, shift: 0 })),
  },
  {
    id: 'vjoint',
    label: 'Smooth blocks, deep V joints',
    words: 'smooth blocks with deep V joints',
    on: ['wall', 'loose'],
    colours: { face: 0xd6cbb2, joint: 0xa89c82 },
    picture: 'M0 8H60M0 10H60M0 18H60M0 20H60M24 0V8M26 0V8M9 10V18M11 10V18M39 10V18M41 10V18M24 20V28M26 20V28M54 0V8M56 0V8M54 20V28M56 20V28',
    smallest: 3,
    deep: BLOCK.deep,
    draw: (a) => {
      const { high, deep, foot, half, units } = blocks(a);
      const groove = (at: number): Vec2[] => [[at - half, 0], [at - foot, deep], [at + foot, deep], [at + half, 0]];
      const level = [...rows(a, high)].filter(([, y]) => y > a.y[0] + 1e-9);
      // The upright ones go up the whole face, so those of the even rows leave the odd rows standing, and the other way round.
      const upright = (odd: boolean) => ({
        waves: [...new Set([...rows(a, high)].filter(([row]) => !!(row % 2) === odd).slice(0, 1).flatMap(([, y]) => units.filter((u) => Math.abs(u[0][1] - y) < 1e-6).map((u) => u[0][0])))].map(groove),
        along: 'y' as const,
        // Nor do they run on under the face, or behind a cornice there is a bubble left.
        stand: [rect(a.x[0] - 2, a.y[0] - 2, a.x[1] + 2, a.y[0]), ...[...rows(a, high)].filter(([row]) => !!(row % 2) !== odd).map(([, y]) => rect(a.x[0] - 2, y, a.x[1] + 2, y + high))],
      });
      return [{ waves: level.map(([, y]) => groove(y)), along: 'x', corner: true }, upright(false), upright(true)];
    },
    units: (a) => blocks(a).units,
  },
];
