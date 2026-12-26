// Floors: inside, in a workshop and out of doors. x and y are the plan's.
// They print face up, so every layer is a level step: a slope this shallow
// would only come out as steps anyway. How a pattern is written: pattern.ts.
import type { Ring, Vec2 } from '../../types.ts';
import type { Layer, Pattern, PatternArea, Span } from './pattern.ts';
import { PRINTS, band, boundsOf, chance, hexagon, ngon, rect, seeded, turning } from './pattern.ts';

// ---- What several of them share ----
/** `smallest` for something this wide with a joint of 0.6 mm taken off it: what is left still prints. */
const laid = (wide: number) => (PRINTS * wide) / (PRINTS + 0.6);
/** All of the area, for a layer that leaves only its `stand` outlines. */
const all = ({ x, y }: PatternArea) => rect(x[0] - 1, y[0] - 1, x[1] + 1, y[1] + 1);
const shows = (r: Ring, { x, y }: PatternArea) => {
  const b = boundsOf(r);
  return b[2] > x[0] && b[0] < x[1] && b[3] > y[0] && b[1] < y[1];
};
const spin = ([x, y]: Readonly<Vec2>, turn: number, [cx, cy]: Readonly<Vec2> = [0, 0]): Vec2 => [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)];
/** A convex outline with every side moved in by d; [] when nothing worth printing is left. */
function inset(ring: Ring, d: number): Ring {
  const way = turning(ring) < 0 ? -1 : 1;
  let out = ring;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1e-6) return;
    const nx = (-(q[1] - p[1]) / len) * way,
      ny = ((q[0] - p[0]) / len) * way;
    const off = (v: Vec2) => (v[0] - p[0]) * nx + (v[1] - p[1]) * ny - d;
    out = out.flatMap((v, n): Vec2[] => {
      const w = out[(n + 1) % out.length],
        a = off(v),
        b = off(w);
      if (a >= 0 && b >= 0) return [v];
      if (a < 0 && b < 0) return [];
      const t = a / (a - b),
        cut: Vec2 = [v[0] + t * (w[0] - v[0]), v[1] + t * (w[1] - v[1])];
      return a >= 0 ? [v, cut] : [cut];
    });
  });
  return out.length > 2 && Math.abs(turning(out)) > 2 * PRINTS * PRINTS ? out : [];
}
/** Its corners cut off, by this share of the sides next to them: a stone worn round. */
const rounded = (ring: Ring, share: number): Ring =>
  ring.flatMap((p, i): Vec2[] => {
    const a = ring[(i + ring.length - 1) % ring.length],
      b = ring[(i + 1) % ring.length];
    return [[p[0] + (a[0] - p[0]) * share, p[1] + (a[1] - p[1]) * share], [p[0] + (b[0] - p[0]) * share, p[1] + (b[1] - p[1]) * share]];
  });
/** The area with its joints no wider than leaves something this wide (at 100 %) printable. */
const snug = (a: PatternArea, wide: number): PatternArea => ({ ...a, joint: Math.min(a.joint, Math.max(0.4, wide * a.k - PRINTS)) });
/** Everything but these: the joints round units. */
const between = (a: PatternArea, units: readonly Ring[], depth = 1): Layer => ({ rings: [all(a)], stand: units.map((u) => inset(u, a.joint / 2)).filter((r) => r.length), depth });
/** Some of them a step lower and a shade darker, so a floor is not all one tone. */
const darker = (units: readonly Ring[], seed: number, share: number, depth = 0.4): Layer => ({ rings: units.filter((_, i) => chance(seed + 11, i) < share), depth, mark: 'grain' });
/** Lines every `step` along an axis, `wide` across. */
function lines(a: PatternArea, axis: 0 | 1, step: number, wide: number): Ring[] {
  const [from, to] = axis ? a.y : a.x,
    out: Ring[] = [];
  for (let i = Math.floor(from / step); i * step < to + wide; i++) out.push(axis ? rect(a.x[0] - 1, i * step - wide / 2, a.x[1] + 1, i * step + wide / 2) : rect(i * step - wide / 2, a.y[0] - 1, i * step + wide / 2, a.y[1] + 1));
  return out;
}
/** The numbers i for which something `step` apart touches a span, one more at each side. */
function* over([from, to]: Span, step: number, more = 1) {
  for (let i = Math.floor(from / step) - more; i * step < to + more * step; i++) yield i;
}

// ---- Workshop ----
const PLATE = { pitch: 3.8, long: 3.5, wide: 1.2, sheet: [40, 80] }; // sheets of 1.25 by 2.5 m
function chequer(a: PatternArea): Layer[] {
  const p = PLATE.pitch * a.k,
    l = (PLATE.long * a.k) / 2,
    w = (PLATE.wide * a.k) / 2,
    // Sheets end between two lozenges, or their seam would cut some to crumbs.
    sheet = PLATE.sheet.map((s) => Math.round((s * a.k) / p) * p),
    stand: Ring[] = [];
  for (const i of over(a.x, p))
    for (const j of over(a.y, p)) {
      const turn = ((i + j) % 2 ? 1 : -1) * (Math.PI / 4),
        at: Vec2 = [(i + 0.5) * p, (j + 0.5) * p];
      stand.push(([[-l, 0], [-l * 0.45, -w], [l * 0.45, -w], [l, 0], [l * 0.45, w], [-l * 0.45, w]] as Vec2[]).map((q) => spin(q, turn, at)));
    }
  return [
    { rings: [all(a)], stand, depth: 0.8, mark: 'grain' },
    { rings: [...lines(a, 0, sheet[0], a.joint), ...lines(a, 1, sheet[1], a.joint)], depth: 1.4 },
  ];
}
const GRATE = { bar: 1, gap: 1.3, long: 7.5, cross: 1, frame: 1.5, across: 14, down: 6 }; // a panel of 14 slots by 6
function grating(a: PatternArea): Layer[] {
  const g = GRATE,
    k = a.k,
    step = (g.bar + g.gap) * k,
    wide = g.across * step - g.bar * k + 2 * g.frame * k + a.joint,
    high = g.down * g.long * k - g.cross * k + 2 * g.frame * k + a.joint,
    slots: Ring[] = [],
    low: Ring[] = [];
  for (const i of over(a.x, wide, 0))
    for (const j of over(a.y, high, 0)) {
      const x = i * wide + a.joint / 2 + g.frame * k,
        y = j * high + a.joint / 2 + g.frame * k,
        top = y + (g.down * g.long - g.cross) * k;
      for (let n = 0; n < g.across; n++) {
        const x0 = x + n * step,
          x1 = x0 + g.gap * k;
        if (x1 < a.x[0] || x0 > a.x[1]) continue;
        // The cross bars lie a step lower than the bars that carry you.
        low.push(rect(x0, y, x1, top));
        for (let m = 0; m < g.down; m++) slots.push(rect(x0, y + m * g.long * k, x1, y + ((m + 1) * g.long - g.cross) * k));
      }
    }
  return [{ rings: low, depth: 0.6, mark: 'grain' }, { rings: slots, depth: 2.4 }, { rings: [...lines(a, 0, wide, a.joint), ...lines(a, 1, high, a.joint)] }];
}
const SLAB = [64, 52];
/** A crack from one place to another, wandering: its pieces, and the points it went by. */
function crack(from: Vec2, to: Vec2, wide: number, k: number, random: () => number): { rings: Ring[]; path: Vec2[] } {
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]),
    steps = Math.max(2, Math.round(far / (3.4 * k))),
    path: Vec2[] = [from];
  let off = 0;
  for (let i = 1; i <= steps; i++) {
    off = i === steps ? 0 : off * 0.75 + (random() - 0.5) * 4.6 * k;
    const t = i / steps;
    path.push([from[0] + (to[0] - from[0]) * t - ((to[1] - from[1]) / far) * off, from[1] + (to[1] - from[1]) * t + ((to[0] - from[0]) / far) * off]);
  }
  return { rings: path.slice(1).flatMap((q, i) => [band(path[i], q, wide), ngon(q, wide / 2, 8)]), path };
}
function* slabs(a: PatternArea): Generator<[box: [number, number, number, number], random: () => number]> {
  const [w, h] = SLAB.map((s) => s * a.k);
  for (const i of over(a.x, w, 0)) for (const j of over(a.y, h, 0)) yield [[i * w, j * h, (i + 1) * w, (j + 1) * h], seeded(a.seed * 3571 + i * 50021 + j * 977 + 7)];
}
function concrete(a: PatternArea): Layer[] {
  const { k } = a,
    wide = Math.max(0.45, a.joint * 0.8),
    cracks: Ring[] = [],
    patches: Ring[] = [],
    rims: Ring[] = [],
    broken: Ring[] = [];
  for (const [[x0, y0, x1, y1], random] of slabs(a)) {
    const w = x1 - x0,
      h = y1 - y0,
      upright = random() < 0.5,
      s = 0.25 + 0.5 * random(),
      e = 0.2 + 0.6 * random();
    // One crack right across every slab, a branch off it to a side.
    const main = crack(upright ? [x0 + w * s, y0] : [x0, y0 + h * s], upright ? [x0 + w * e, y1] : [x1, y0 + h * e], wide, k, random);
    const fork = main.path[Math.floor(main.path.length * (0.3 + 0.4 * random()))],
      far = random() < 0.5;
    cracks.push(...main.rings, ...crack(fork, upright ? [far ? x1 : x0, y0 + h * random()] : [x0 + w * random(), far ? y1 : y0], wide, k, random).rings);
    // A corner cracked off, sunk a little.
    if (random() < 0.7) {
      const cx = random() < 0.5 ? x0 : x1,
        cy = random() < 0.5 ? y0 : y1,
        p: Vec2 = [cx + (cx === x0 ? 1 : -1) * (8 + 7 * random()) * k, cy],
        q: Vec2 = [cx, cy + (cy === y0 ? 1 : -1) * (8 + 7 * random()) * k],
        c = crack(p, q, wide, k * 0.7, random);
      cracks.push(...c.rings);
      broken.push([[cx, cy], ...c.path]);
    }
    // Patches: sawn out square and filled again, never quite level.
    for (let n = 0; n < 2; n++) {
      if (random() > (n ? 0.4 : 0.8)) continue;
      const pw = (5 + 6 * random()) * k,
        ph = (4.5 + 6 * random()) * k,
        // One in the left half and one in the right, so two never run into each other.
        at: Vec2 = [x0 + (n * w) / 2 + pw + 3 * k + random() * Math.max(0, w / 2 - 2 * pw - 6 * k), y0 + ph + 3 * k + random() * (h - 2 * ph - 6 * k)],
        turn = (random() - 0.5) * 0.24;
      const box = (grow: number) => rect(-pw - grow, -ph - grow, pw + grow, ph + grow).map((q) => spin(q, turn, at));
      patches.push(box(0));
      rims.push(box(wide));
    }
  }
  return [
    { rings: broken, depth: 0.4, mark: 'grain', stand: rims },
    { rings: patches, depth: 0.4, mark: 'grain' },
    { rings: rims, stand: patches },
    { rings: cracks, stand: rims },
    { rings: [...lines(a, 0, SLAB[0] * k, a.joint), ...lines(a, 1, SLAB[1] * k, a.joint)], depth: 1.4 },
  ];
}
// The strokes of the numbers painted on the bays, in a box of 1 by 2.
const DIGITS: Vec2[][] = [
  [[0, 0], [1, 0], [1, 2], [0, 2], [0, 0]],
  [[0.1, 1.55], [0.6, 2], [0.6, 0]],
  [[0, 2], [1, 2], [1, 1], [0, 1], [0, 0], [1, 0]],
  [[0, 2], [1, 2], [1, 0], [0, 0], [1, 0], [1, 1], [0.25, 1]],
  [[0, 2], [0, 0.8], [1, 0.8], [1, 2], [1, 0]],
  [[1, 2], [0, 2], [0, 1], [1, 1], [1, 0], [0, 0]],
  [[1, 2], [0, 2], [0, 0], [1, 0], [1, 1], [0, 1]],
  [[0, 2], [1, 2], [0.4, 0]],
  [[0, 0], [1, 0], [1, 2], [0, 2], [0, 0], [0, 1], [1, 1]],
  [[1, 1], [0, 1], [0, 2], [1, 2], [1, 0], [0, 0]],
];
const BAY = { wide: 74, line: 1.6, number: 5.5, stroke: 1.3, drain: 7, slot: 1.2, bar: 1.2, every: 150 };
/** Laid out over the floor it is given: whole bays side by side, the channel down the middle of them. */
function bays(a: PatternArea): Layer[] {
  const { k } = a,
    b = BAY,
    paint: Ring[] = [],
    slots: Ring[] = [],
    rims: Ring[] = [];
  const [x0, x1] = a.x,
    w = x1 - x0,
    h = a.y[1] - a.y[0],
    count = Math.max(1, Math.round(w / (b.wide * k))),
    channels = Math.max(1, Math.round(h / (b.every * k))),
    half = (b.drain * k) / 2;
  let n = 0;
  for (let c = 0; c < channels; c++) {
    const from = a.y[0] + (h * c) / channels,
      to = a.y[0] + (h * (c + 1)) / channels,
      mid = (from + to) / 2;
    // The channel: a rim each side, and the slots of its grate.
    for (const s of [-1, 1]) rims.push(rect(x0 - 1, mid + s * half - a.joint / 2, x1 + 1, mid + s * half + a.joint / 2));
    const step = (b.slot + b.bar) * k;
    for (const i of over([x0, x1], step)) {
      // Every so often one length of grate ends and the next begins.
      if (i % 20 === 0) rims.push(rect(i * step + (b.slot * k - a.joint) / 2, mid - half, i * step + (b.slot * k + a.joint) / 2, mid + half));
      else slots.push(rect(i * step, mid - half + 1.3 * k, i * step + b.slot * k, mid + half - 1.3 * k));
    }
    for (const side of [-1, 1]) {
      const near = mid + side * (half + 5 * k),
        end = side < 0 ? from - 1 : to + 1;
      if (side * (end - near) < 8 * k) continue;
      for (let i = 0; i <= count; i++) {
        // The outer lines keep off the walls.
        const x = Math.min(x1 - 3 * k, Math.max(x0 + 3 * k, x0 + (w * i) / count)),
          l = (b.line * k) / 2;
        paint.push(rect(x - l, Math.min(near, end), x + l, Math.max(near, end)));
        // A short bar across its end.
        paint.push(rect(Math.max(x0 + 3 * k - l, x - 4 * k), Math.min(near, near + side * 2 * l), Math.min(x1 - 3 * k + l, x + 4 * k), Math.max(near, near + side * 2 * l)));
      }
      for (let i = 0; i < count; i++) {
        const digits = [...String(++n)].map(Number),
          size = b.number * k,
          y = near + side * 2 * k - (side < 0 ? 2 * size : 0);
        if (side * (end - near) < 2 * size + 4 * k || w / count < 2.5 * size) continue;
        digits.forEach((d, at) => {
          const x = x0 + (w * (i + 0.5)) / count + (at - digits.length / 2) * 1.5 * size + 0.25 * size,
            path = DIGITS[d].map(([u, v]): Vec2 => [x + u * size, y + v * size]);
          path.forEach((q, m) => paint.push(rect(q[0] - (b.stroke * k) / 2, q[1] - (b.stroke * k) / 2, q[0] + (b.stroke * k) / 2, q[1] + (b.stroke * k) / 2), ...(m ? [band(path[m - 1], q, b.stroke * k)] : [])));
        });
      }
    }
  }
  return [{ rings: paint, depth: 0.6 }, { rings: rims, mark: 'grain' }, { rings: slots, depth: 2.4, mark: 'grain' }];
}

// ---- Indoors ----
const CHECK = 8; // a tile, square
function* checks({ x, y, k }: PatternArea): Generator<[tile: Ring, dark: boolean]> {
  const s = CHECK * k;
  for (let i = Math.floor(x[0] / s); i * s < x[1]; i++) for (let j = Math.floor(y[0] / s); j * s < y[1]; j++) yield [rect(i * s, j * s, (i + 1) * s, (j + 1) * s), (i + j) % 2 !== 0];
}
/** Blocks of 1 by `times` in a herringbone, turned; which of the two ways each lies. */
function herringbone(a: PatternArea, wide: number, times: number, turn: number): [block: Ring, upright: boolean][] {
  const w = wide * a.k,
    out: [Ring, boolean][] = [],
    b = boundsOf(rect(a.x[0], a.y[0], a.x[1], a.y[1]).map((p) => spin(p, -turn)));
  for (const j of over([b[1], b[3]], w, times))
    for (const m of over([b[0] - j * w, b[2] - j * w], 2 * times * w)) {
      const i = j + 2 * times * m;
      for (const [r, upright] of [[rect(i, j, i + times, j + 1), false], [rect(i + times, j + 1 - times, i + times + 1, j + 1), true]] as const) {
        const block = r.map(([x, y]) => spin([x * w, y * w], turn));
        if (shows(block, a)) out.push([block, upright]);
      }
    }
  return out;
}
const PARQUET = { wide: 2.4, times: 4 };
const parquet = (a: PatternArea) => herringbone(a, PARQUET.wide, PARQUET.times, Math.PI / 4);
const HEX = 6.6;
function hexes(a: PatternArea): [tile: Ring, third: number][] {
  const w = HEX * a.k,
    high = (w * Math.sqrt(3)) / 2,
    out: [Ring, number][] = [];
  for (const j of over(a.y, high))
    for (const i of over(a.x, w)) {
      const tile = hexagon([(i + (j & 1) / 2) * w, j * high], w);
      // One in three, never two of them side by side.
      if (shows(tile, a)) out.push([tile, (((i - (j >> 1) + j * 2) % 3) + 3) % 3]);
    }
  return out;
}
const CHIP = 2.8;
function chips(a: PatternArea): Ring[] {
  const s = CHIP * a.k,
    out: Ring[] = [];
  for (const i of over(a.x, s, 0)) for (const j of over(a.y, s, 0)) out.push(rect(i * s, j * s, (i + 1) * s, (j + 1) * s));
  return out;
}

// ---- Out of doors ----
const COBBLE = { high: 5.2, wide: [4.6, 7.4] };
function cobbles(a: PatternArea): Ring[] {
  const h = COBBLE.high * a.k,
    out: Ring[] = [];
  // Rows laid by eye: each line between two of them wanders a little.
  const line = (row: number, x: number) => row * h + 0.09 * h * (Math.sin(x / (3.1 * h) + 6.3 * chance(a.seed, row, 1)) + Math.sin(x / (1.3 * h) + 6.3 * chance(a.seed, row, 2)));
  for (const row of over(a.y, h)) {
    const random = seeded(a.seed * 3571 + row * 50021 + 13);
    const [least, most] = COBBLE.wide.map((v) => v * a.k);
    for (let x = Math.floor(a.x[0] / 100) * 100 - random() * most - most; x < a.x[1]; ) {
      const to = x + least + random() * (most - least),
        lean = (random() - 0.5) * 0.12 * h,
        stone: Ring = [[x, line(row, x)], [to, line(row, to)], [to + lean, line(row + 1, to)], [x, line(row + 1, x)]];
      if (shows(stone, a)) out.push(stone);
      x = to + Math.max(0, lean);
    }
  }
  return out;
}
const FAN = { ring: 3.3, rings: 5 };
/** Fans like the scales of a fish: arcs of setts round a centre, each fan standing on the shoulders of two others. */
function fans(a: PatternArea): [sett: Ring, rim: boolean][] {
  const s = FAN.ring * a.k,
    R = s * FAN.rings,
    out: [Ring, boolean][] = [];
  // Where an arc of radius r meets the fan beside it, whose centre is a radius over and half of one down.
  const side = (r: number) => Math.acos(Math.min(1, (r * r + (R * R) / 4) / (r * R * Math.sqrt(5)))) - Math.atan(0.5);
  for (const j of over(a.y, R / 2, 3))
    for (const i of over(a.x, 2 * R)) {
      const at: Vec2 = [(2 * i + (j & 1)) * R, (j * R) / 2];
      const point = (r: number, t: number): Vec2 => {
        const low = side(r);
        return spin([r, 0], Math.PI - low - (Math.PI - 2 * low) * t, at);
      };
      for (let n = 1; n <= FAN.rings; n++) {
        const count = n === 1 ? 1 : Math.max(2, Math.round((n - 0.5) * (Math.PI - 2 * side((n - 0.5) * s)) * 0.97));
        for (let c = 0; c < count; c++) {
          const sett: Ring = n === 1 ? [at, ...[0, 0.25, 0.5, 0.75, 1].map((t) => point(s, t))] : [point((n - 1) * s, c / count), point(n * s, c / count), point(n * s, (c + 1) / count), point((n - 1) * s, (c + 1) / count)];
          if (shows(sett, a)) out.push([sett, n === FAN.rings]);
        }
      }
    }
  return out;
}
const PAVER = { wide: 3.6, times: 2 };
const pavers = (a: PatternArea) => herringbone(a, PAVER.wide, PAVER.times, Math.PI / 4).map(([block]) => block);
const GRASS = { pitch: 5.2, hole: 3.9, across: 4, down: 3, rim: 1.5 }; // a slab of 4 holes by 3, its edge this much wider than the bars
function grass(a: PatternArea): Layer[] {
  const p = GRASS.pitch * a.k,
    rim = GRASS.rim * a.k,
    wide = GRASS.across * p + rim,
    high = GRASS.down * p + rim,
    r = (GRASS.hole * a.k) / 2 / Math.cos(Math.PI / 8),
    joint = Math.min(a.joint, PRINTS),
    full: Ring[] = [],
    low: Ring[] = [];
  for (const i of over(a.x, wide, 0))
    for (const j of over(a.y, high, 0))
      for (let n = 0; n < GRASS.across * GRASS.down; n++) {
        const at: Vec2 = [i * wide + rim / 2 + ((n % GRASS.across) + 0.5) * p, j * high + rim / 2 + (Math.floor(n / GRASS.across) + 0.5) * p],
          hole = ngon(at, r, 8, Math.PI / 8);
        if (!shows(hole, a)) continue;
        // The grass stands high in some and is trodden down in others.
        (chance(a.seed, i * 131 + j, n) < 0.55 ? full : low).push(hole);
      }
  return [
    { rings: full, depth: 0.7 },
    { rings: low, depth: 1.4 },
    { rings: [...lines(a, 0, wide, joint), ...lines(a, 1, high, joint)], mark: 'grain' },
  ];
}
const STONE = 3.4;
/** Where pebbles lie: a honeycomb with its corners pushed about, so they fit together and no two are alike. */
function pebbles(a: PatternArea): Ring[] {
  const w = STONE * a.k,
    high = (w * Math.sqrt(3)) / 2,
    out: Ring[] = [];
  const shaken = (p: Vec2): Vec2 => {
    // A corner is shared by three: pushed the same way for each of them.
    const u = Math.round((p[0] / w) * 2),
      v = Math.round((p[1] / high) * 3);
    return [p[0] + (chance(a.seed, u, v) - 0.5) * 0.5 * w, p[1] + (chance(a.seed + 1, u, v) - 0.5) * 0.5 * w];
  };
  for (const j of over(a.y, high))
    for (const i of over(a.x, w)) {
      // Moved in by next to nothing: what a push made hollow is cut straight.
      const cell = inset(hexagon([(i + (j & 1) / 2) * w, j * high], w).map(shaken), 0.001);
      if (cell.length && shows(cell, a)) out.push(cell);
    }
  return out;
}
const SLABS = { wide: 14, high: 19 }; // 45 by 60 cm
/** Slabs in rows, each row half a slab along. */
function halfBond(a: PatternArea): Ring[] {
  const w = SLABS.wide * a.k,
    h = SLABS.high * a.k,
    out: Ring[] = [];
  for (const j of over(a.y, w)) for (const i of over(a.x, h)) out.push(rect((i + (j & 1) / 2) * h, j * w, (i + 1 + (j & 1) / 2) * h, (j + 1) * w));
  return out.filter((r) => shows(r, a));
}
// Slabs of four sizes that fill a square of 6 by 6 units; [x0, y0, x1, y1] each.
const MIXED = { unit: 4.2, slabs: [[0, 0, 4, 2], [4, 0, 6, 3], [0, 2, 2, 6], [2, 2, 4, 4], [4, 3, 6, 4], [2, 4, 6, 6]] };
function mixedSlabs(a: PatternArea): Ring[] {
  const u = MIXED.unit * a.k,
    out: Ring[] = [];
  for (const i of over(a.x, 6 * u))
    for (const j of over([a.y[0] - (i & 1) * 2 * u, a.y[1]], 6 * u))
      for (const [x0, y0, x1, y1] of MIXED.slabs) {
        // Every square turned over at random and the columns shifted, so the pattern does not show.
        const [l, r] = chance(a.seed + 3, i, j) < 0.5 ? [x0, x1] : [6 - x1, 6 - x0],
          at = (6 * j + (i & 1) * 2) * u;
        out.push(rect(6 * i * u + l * u, at + y0 * u, 6 * i * u + r * u, at + y1 * u));
      }
  return out.filter((r) => shows(r, a));
}
const LAWN = { pitch: 2.9, long: 3.1, wide: 1.35 };
/** Short grass: blades lying every way, some a step lower than others. */
function lawn(a: PatternArea): Layer[] {
  const p = LAWN.pitch * a.k,
    l = (LAWN.long * a.k) / 2,
    w = (LAWN.wide * a.k) / 2,
    steps: Ring[][] = [[], []];
  for (const i of over(a.x, p))
    for (const j of over(a.y, p)) {
      const at: Vec2 = [(i + 0.5 + (chance(a.seed, i, j) - 0.5) * 0.3) * p, (j + 0.5 + (chance(a.seed + 1, i, j) - 0.5) * 0.3) * p],
        blade = ([[-l, 0], [l * 0.2, -w], [l, 0], [l * 0.2, w]] as Vec2[]).map((q) => spin(q, chance(a.seed + 2, i, j) * 2 * Math.PI, at));
      if (shows(blade, a)) steps[(i + j) & 1].push(blade);
    }
  return [{ rings: steps[0], depth: 0.7, mark: 'grain' }, { rings: steps[1], depth: 1.3 }];
}
const EARTH = { pitch: 4.4, stone: [1.6, 3.4], share: 0.68 };
/** Bare earth: stones here and there, standing out of it. */
function earth(a: PatternArea): Layer[] {
  const p = EARTH.pitch * a.k,
    stones: Ring[] = [],
    hollows: Ring[] = [];
  for (const i of over(a.x, p))
    for (const j of over(a.y, p)) {
      const n = (k: number) => chance(a.seed + k, i, j),
        at: Vec2 = [(i + 0.5 + (n(1) - 0.5) * 0.4) * p, (j + 0.5 + (n(2) - 0.5) * 0.4) * p],
        size = (n(3) < EARTH.share ? EARTH.stone[0] + n(4) * (EARTH.stone[1] - EARTH.stone[0]) : 3.4) * a.k;
      // Seven sides, each corner nearer or further: no two alike.
      const ring = Array.from({ length: 7 }, (_, c): Vec2 => { const r = (size / 2) * (0.8 + 0.4 * chance(a.seed + 5 + c, i, j)), t = ((c + n(4)) / 7) * 2 * Math.PI; return [at[0] + r * 1.15 * Math.cos(t), at[1] + r * 0.9 * Math.sin(t)]; });
      if (n(3) < EARTH.share) stones.push(ring);
      else if (n(3) < 0.85) hollows.push(ring);
    }
  return [{ rings: [all(a)], stand: stones, depth: 0.7 }, { rings: hollows, depth: 1.2 }];
}
const DECK = { wide: 6.6, joist: 19, groove: 0.6, screw: 1.2 };
/** Boards along x, each a few joists long, meeting on a joist. */
function deckBoards(a: PatternArea): Ring[] {
  const w = DECK.wide * a.k,
    joist = DECK.joist * a.k,
    out: Ring[] = [];
  for (const row of over(a.y, w, 0)) {
    const first = Math.floor(chance(a.seed, row) * 2) * 2 + (row & 1);
    for (const i of over([a.x[0] - first * joist, a.x[1] - first * joist], 5 * joist, 0)) out.push(rect((first + 5 * i) * joist, row * w, (first + 5 * i + 5) * joist, (row + 1) * w));
  }
  return out;
}
function decking(a: PatternArea): Layer[] {
  const w = DECK.wide * a.k,
    joist = DECK.joist * a.k,
    groove = Math.max(0.4, DECK.groove * a.k),
    screw = Math.max(PRINTS, DECK.screw * a.k),
    boards = deckBoards(a),
    grooves: Ring[] = [],
    screws: Ring[] = [];
  for (const row of over(a.y, w, 0))
    for (const s of [-1, 1]) {
      const y = (row + 0.5) * w + (s * w) / 6;
      grooves.push(rect(a.x[0] - 1, y - groove / 2, a.x[1] + 1, y + groove / 2));
    }
  // Two screws at every joist, two at each side of a joint.
  for (const [x0, y0, x1] of boards.map(boundsOf))
    for (let n = 0; n <= 5; n++) {
      const x = n === 0 ? x0 + 1.9 * a.k : n === 5 ? x1 - 1.9 * a.k : x0 + n * joist;
      for (const s of [-1, 1]) screws.push(ngon([x, y0 + w / 2 + (s * w) / 6], screw / 2, 8, Math.PI / 8));
    }
  return [{ rings: grooves, depth: 0.8, mark: 'grain' }, { rings: screws, depth: 1.2 }, between(snug(a, 2.4), boards, 1.6)];
}

export const FLOORS: readonly Pattern[] = [
  // Workshop
  {
    id: 'chequer',
    label: 'Chequer plate',
    on: ['floor'],
    colours: { face: 0xa9b0b6, joint: 0x4b5157 },
    picture: 'M2 7.7Q6.6 6.3 8 1.7Q3.4 3.1 2 7.7M2 11Q6.6 12.4 8 17Q3.4 15.6 2 11M2 26.3Q6.6 24.9 8 20.3Q3.4 21.7 2 26.3M12 1.7Q16.6 3.1 18 7.7Q13.4 6.3 12 1.7M12 17Q16.6 15.6 18 11Q13.4 12.4 12 17M12 20.3Q16.6 21.7 18 26.3Q13.4 24.9 12 20.3M22 7.7Q26.6 6.3 28 1.7Q23.4 3.1 22 7.7M22 11Q26.6 12.4 28 17Q23.4 15.6 22 11M22 26.3Q26.6 24.9 28 20.3Q23.4 21.7 22 26.3M32 1.7Q36.6 3.1 38 7.7Q33.4 6.3 32 1.7M32 17Q36.6 15.6 38 11Q33.4 12.4 32 17M32 20.3Q36.6 21.7 38 26.3Q33.4 24.9 32 20.3M42 7.7Q46.6 6.3 48 1.7Q43.4 3.1 42 7.7M42 11Q46.6 12.4 48 17Q43.4 15.6 42 11M42 26.3Q46.6 24.9 48 20.3Q43.4 21.7 42 26.3M52 1.7Q56.6 3.1 58 7.7Q53.4 6.3 52 1.7M52 17Q56.6 15.6 58 11Q53.4 12.4 52 17M52 20.3Q56.6 21.7 58 26.3Q53.4 24.9 52 20.3',
    smallest: PLATE.wide,
    deep: 1.4,
    cracks: false,
    draw: chequer,
  },
  {
    id: 'grating',
    label: 'Steel grating',
    on: ['floor'],
    colours: { face: 0x949ca3, joint: 0x23272b },
    picture: 'M4 0V28M8 0V28M12 0V28M16 0V28M20 0V28M24 0V28M28 0V28M32 0V28M36 0V28M40 0V28M44 0V28M48 0V28M52 0V28M56 0V28M0 7H60M0 21H60',
    smallest: GRATE.bar,
    deep: 2.4,
    cracks: false,
    draw: grating,
  },
  {
    id: 'oldconcrete',
    label: 'Cracked concrete, patched',
    words: 'cracked concrete',
    on: ['floor'],
    colours: { face: 0xaeaba3, joint: 0x5c5a55 },
    picture: 'M30 0V28M0 0L6 5L5 10L13 14L12 20L19 28M13 14L22 11L30 14M38 7H52V18H38ZM52 13L56 15L60 13M38 14L30 20',
    smallest: 0.8,
    deep: 1.4,
    draw: concrete,
    units: (a) => [...slabs(a)].map(([box]) => rect(...box)),
  },
  {
    id: 'baylines',
    label: 'Bay lines and drain',
    words: 'concrete, its lines yellow',
    on: ['floor'],
    colours: { face: 0x9b9d9c, joint: 0xe3b32c },
    second: 'paint the lines and the numbers',
    picture: 'M0 11H60M0 17H60M4 12V16M8 12V16M12 12V16M16 12V16M20 12V16M24 12V16M28 12V16M32 12V16M36 12V16M40 12V16M44 12V16M48 12V16M52 12V16M56 12V16M10 0V8M30 0V8M50 0V8M10 20V28M30 20V28M50 20V28',
    smallest: BAY.bar,
    deep: 2.4,
    draw: bays,
  },
  // Indoors
  {
    id: 'parquet',
    label: 'Herringbone parquet',
    on: ['floor'],
    colours: { face: 0xb98450, joint: 0x5a3a20 },
    picture: 'M60 26L58 28M60 19.6L51.6 28M60 13.1L48.4 24.8M48.4 24.8L51.6 28M51.6 21.6L60 13.1M60 6.7L48.4 18.3M48.4 18.3L51.6 21.6M38.7 28L35.5 24.8M35.5 24.8L32.2 28M45.1 28L38.7 21.6M38.7 21.6L35.5 24.8M51.6 15.1L60 6.7M60 0.2L48.4 11.9M48.4 11.9L51.6 15.1M32.2 28L38.7 21.6M38.7 21.6L35.5 18.3M35.5 18.3L25.8 28M51.6 28L38.7 15.1M38.7 15.1L35.5 18.3M35.5 18.3L45.1 28M51.6 8.7L60 0.2M53.8 0L48.4 5.4M48.4 5.4L51.6 8.7M25.8 28L38.7 15.1M38.7 15.1L35.5 11.9M35.5 11.9L22.6 24.8M22.6 24.8L25.8 28M48.4 24.8L51.6 21.6M51.6 21.6L38.7 8.7M38.7 8.7L35.5 11.9M35.5 11.9L48.4 24.8M51.6 2.2L53.8 0M49.4 0L51.6 2.2M25.8 21.6L38.7 8.7M38.7 8.7L35.5 5.4M35.5 5.4L22.6 18.3M22.6 18.3L25.8 21.6M48.4 18.3L51.6 15.1M51.6 15.1L38.7 2.2M38.7 2.2L35.5 5.4M35.5 5.4L48.4 18.3M12.9 28L9.7 24.8M9.7 24.8L6.4 28M19.3 28L12.9 21.6M12.9 21.6L9.7 24.8M25.8 15.1L38.7 2.2M38.7 2.2L36.5 0M34.4 0L22.6 11.9M22.6 11.9L25.8 15.1M48.4 11.9L51.6 8.7M51.6 8.7L42.9 0M36.5 0L48.4 11.9M6.4 28L12.9 21.6M12.9 21.6L9.7 18.3M9.7 18.3L0 28M25.8 28L12.9 15.1M12.9 15.1L9.7 18.3M9.7 18.3L19.3 28M25.8 8.7L34.4 0M28 0L22.6 5.4M22.6 5.4L25.8 8.7M48.4 5.4L51.6 2.2M42.9 0L48.4 5.4M0 28L12.9 15.1M12.9 15.1L9.7 11.9M9.7 11.9L0 21.6M22.6 24.8L25.8 21.6M25.8 21.6L12.9 8.7M12.9 8.7L9.7 11.9M9.7 11.9L22.6 24.8M25.8 2.2L28 0M23.6 0L25.8 2.2M0 21.6L12.9 8.7M12.9 8.7L9.7 5.4M9.7 5.4L0 15.1M22.6 18.3L25.8 15.1M25.8 15.1L12.9 2.2M12.9 2.2L9.7 5.4M9.7 5.4L22.6 18.3M0 15.1L12.9 2.2M12.9 2.2L10.7 0M8.7 0L0 8.7M22.6 11.9L25.8 8.7M25.8 8.7L17.1 0M10.7 0L22.6 11.9M2.2 0L0 2.2M22.6 5.4L25.8 2.2M17.1 0L22.6 5.4',
    smallest: laid(PARQUET.wide),
    cracks: false,
    // The blocks lying the other way a step lower and a shade darker, as the light catches them.
    draw: (a) => {
      const blocks = parquet(a);
      return [{ rings: blocks.filter(([, upright]) => upright).map(([b]) => b), depth: 0.4, mark: 'grain' }, between(snug(a, PARQUET.wide), blocks.map(([b]) => b))];
    },
    units: (a) => parquet(a).map(([b]) => b),
  },
  {
    id: 'checkers',
    label: 'Checkerboard tiles',
    on: ['floor'],
    colours: { face: 0xe8e3d6, joint: 0x3f3d3a },
    second: 'paint every other tile, the lower ones,',
    picture: 'M0 7H60M0 14H60M0 21H60M10 0V28M20 0V28M30 0V28M40 0V28M50 0V28M0 9h10M0 10.5h10M0 12h10M0 23h10M0 24.5h10M0 26h10M10 2h10M10 3.5h10M10 5h10M10 16h10M10 17.5h10M10 19h10M20 9h10M20 10.5h10M20 12h10M20 23h10M20 24.5h10M20 26h10M30 2h10M30 3.5h10M30 5h10M30 16h10M30 17.5h10M30 19h10M40 9h10M40 10.5h10M40 12h10M40 23h10M40 24.5h10M40 26h10M50 2h10M50 3.5h10M50 5h10M50 16h10M50 17.5h10M50 19h10',
    smallest: 7,
    // Every other tile in the colour of the joints and a little lower, so it reads in one colour of filament too.
    draw: (a) => [{ rings: [...checks(a)].filter(([, dark]) => dark).map(([tile]) => tile), depth: 0.5 }, { rings: [...lines(a, 0, CHECK * a.k, a.joint), ...lines(a, 1, CHECK * a.k, a.joint)] }],
    // The light ones: a chip shows in the colour of the face, and would be a white spot on a dark tile.
    units: (a) => [...checks(a)].filter(([, dark]) => !dark).map(([tile]) => tile),
  },
  {
    id: 'hextiles',
    label: 'Hexagon tiles',
    on: ['floor'],
    colours: { face: 0xc9785a, joint: 0xddd3c3 },
    picture: 'M0 5L6 1L12 5V13L6 17L0 13M12 5L18 1L24 5V13L18 17L12 13M24 5L30 1L36 5V13L30 17L24 13M36 5L42 1L48 5V13L42 17L36 13M48 5L54 1L60 5V13L54 17L48 13M6 17V25M18 17V25M30 17V25M42 17V25M54 17V25M0 28L6 25L12 28L18 25L24 28L30 25L36 28L42 25L48 28L54 25L60 28',
    smallest: laid(HEX),
    draw: (a) => {
      const tiles = hexes(a);
      return [{ rings: tiles.filter(([, third]) => third === 0).map(([t]) => t), depth: 0.4, mark: 'grain' }, between(a, tiles.map(([t]) => t))];
    },
    units: (a) => hexes(a).map(([t]) => t),
  },
  {
    id: 'floormosaic',
    label: 'Small mosaic tiles',
    words: 'small mosaic',
    on: ['floor'],
    colours: { face: 0x5f9ea6, joint: 0xe4e6df },
    picture: 'M0 4H60M0 8H60M0 12H60M0 16H60M0 20H60M0 24H60M4 0V28M8 0V28M12 0V28M16 0V28M20 0V28M24 0V28M28 0V28M32 0V28M36 0V28M40 0V28M44 0V28M48 0V28M52 0V28M56 0V28',
    smallest: 1, // a tile at least 1.6 mm beside its joint: smaller, wear leaves crumbs of it
    draw: (a) => {
      // Wide joints get no wider than a third of a tile and its joint: the tiles are what there is to see.
      const s = CHIP * a.k,
        joint = Math.min(snug(a, CHIP).joint, 0.35 * s);
      return [darker(chips(a), a.seed, 0.42), { rings: [...lines(a, 0, s, joint), ...lines(a, 1, s, joint)] }];
    },
    units: chips,
  },
  // Out of doors
  {
    id: 'cobbles',
    label: 'Cobbles',
    on: ['floor'],
    colours: { face: 0x8f8d88, joint: 0x4a463f },
    picture: 'M2 3Q6 0 11 2Q14 5 10 8Q5 10 2 7ZM15 2Q21 0 27 3Q28 7 23 8Q17 9 15 6ZM31 3Q36 0 41 2Q44 5 40 8Q34 9 31 7ZM46 2Q52 0 57 3Q58 7 53 8Q47 9 46 6ZM5 13Q10 10 17 12Q20 16 15 18Q8 19 5 17ZM22 12Q28 10 33 13Q34 17 29 18Q23 19 21 16ZM38 13Q43 10 49 12Q52 15 48 18Q41 19 38 17ZM2 23Q7 20 12 22Q14 25 11 27H3ZM17 22Q23 20 29 23Q30 26 28 27H17ZM34 23Q39 20 44 22Q46 25 43 27H35ZM49 22Q54 20 58 23V27H49Z',
    smallest: 1.8,
    deep: 1.6,
    // Worn round: a top, a step down round its edge, then the gap.
    draw: (a) => {
      const own = cobbles(a),
        { joint } = snug(a, 3.2),
        round = own.map((u) => inset(u, joint / 2)).filter((r) => r.length).map((r) => rounded(r, 0.25));
      return [darker(own, a.seed, 0.3, 0.4), { rings: [all(a)], stand: round.map((r) => inset(r, 0.55 * a.k)).filter((r) => r.length), depth: 0.8, mark: 'grain' }, { rings: [all(a)], stand: round, depth: 1.6 }];
    },
    units: cobbles,
  },
  {
    id: 'fansetts',
    label: 'Fan-pattern setts',
    on: ['floor'],
    colours: { face: 0x9a9893, joint: 0x504d48 },
    picture: 'M6.9 29.7A10 10 0 0 1 23.1 29.7M1.9 28.1A15 15 0 0 1 28.1 28.1M36.9 29.7A10 10 0 0 1 53.1 29.7M31.9 28.1A15 15 0 0 1 58.1 28.1M-4.1 25.2A5 5 0 0 1 4.1 25.2M-8.1 22.2A10 10 0 0 1 8.1 22.2M-13.1 20.6A15 15 0 0 1 13.1 20.6M25.9 25.2A5 5 0 0 1 34.1 25.2M21.9 22.2A10 10 0 0 1 38.1 22.2M16.9 20.6A15 15 0 0 1 43.1 20.6M55.9 25.2A5 5 0 0 1 64.1 25.2M51.9 22.2A10 10 0 0 1 68.1 22.2M46.9 20.6A15 15 0 0 1 73.1 20.6M10.9 17.7A5 5 0 0 1 19.1 17.7M6.9 14.7A10 10 0 0 1 23.1 14.7M1.9 13.1A15 15 0 0 1 28.1 13.1M40.9 17.7A5 5 0 0 1 49.1 17.7M36.9 14.7A10 10 0 0 1 53.1 14.7M31.9 13.1A15 15 0 0 1 58.1 13.1M-4.1 10.2A5 5 0 0 1 4.1 10.2M-8.1 7.2A10 10 0 0 1 8.1 7.2M-13.1 5.6A15 15 0 0 1 13.1 5.6M25.9 10.2A5 5 0 0 1 34.1 10.2M21.9 7.2A10 10 0 0 1 38.1 7.2M16.9 5.6A15 15 0 0 1 43.1 5.6M55.9 10.2A5 5 0 0 1 64.1 10.2M51.9 7.2A10 10 0 0 1 68.1 7.2M46.9 5.6A15 15 0 0 1 73.1 5.6M10.9 2.7A5 5 0 0 1 19.1 2.7M40.9 2.7A5 5 0 0 1 49.1 2.7',
    smallest: laid(2.7),
    deep: 1.2,
    draw: (a) => {
      const own = fans(a);
      // The outer arc of every fan in darker stone, so the fans show from afar.
      return [{ rings: own.filter(([, rim], i) => rim || chance(a.seed + 11, i) < 0.08).map(([u]) => u), depth: 0.4, mark: 'grain' }, between(snug(a, 2.7), own.map(([u]) => u), 1.2)];
    },
    units: (a) => fans(a).map(([u]) => u),
  },
  {
    id: 'blockpaving',
    label: 'Herringbone brick paving',
    on: ['floor'],
    colours: { face: 0xa65a44, joint: 0xc7b99c },
    picture: 'M60 25.6L57.9 23.5M57.9 23.5L53.5 28M60 21.5L57.9 23.5M53.5 28L60 21.5M60 16.7L57.9 14.6M57.9 14.6L49 23.5M49 23.5L53.5 28M60 12.5L57.9 14.6M44.5 28L40.1 23.5M40.1 23.5L35.6 28M53.5 28L44.5 19.1M44.5 19.1L40.1 23.5M53.5 19.1L60 12.5M60 7.8L57.9 5.7M57.9 5.7L49 14.6M49 14.6L53.5 19.1M60 3.6L57.9 5.7M35.6 28L44.5 19.1M44.5 19.1L40.1 14.6M40.1 14.6L31.2 23.5M31.2 23.5L35.6 28M49 23.5L53.5 19.1M53.5 19.1L44.5 10.2M44.5 10.2L40.1 14.6M40.1 14.6L49 23.5M53.5 10.2L60 3.6M54.7 0L49 5.7M49 5.7L53.5 10.2M26.7 28L22.3 23.5M22.3 23.5L17.8 28M35.6 28L26.7 19.1M26.7 19.1L22.3 23.5M35.6 19.1L44.5 10.2M44.5 10.2L40.1 5.7M40.1 5.7L31.2 14.6M31.2 14.6L35.6 19.1M49 14.6L53.5 10.2M53.5 10.2L44.5 1.3M44.5 1.3L40.1 5.7M40.1 5.7L49 14.6M53.5 1.3L54.7 0M52.2 0L53.5 1.3M17.8 28L26.7 19.1M26.7 19.1L22.3 14.6M22.3 14.6L13.4 23.5M13.4 23.5L17.8 28M31.2 23.5L35.6 19.1M35.6 19.1L26.7 10.2M26.7 10.2L22.3 14.6M22.3 14.6L31.2 23.5M35.6 10.2L44.5 1.3M44.5 1.3L43.3 0M36.9 0L31.2 5.7M31.2 5.7L35.6 10.2M49 5.7L53.5 1.3M43.3 0L49 5.7M8.9 28L4.5 23.5M4.5 23.5L0 28M17.8 28L8.9 19.1M8.9 19.1L4.5 23.5M17.8 19.1L26.7 10.2M26.7 10.2L22.3 5.7M22.3 5.7L13.4 14.6M13.4 14.6L17.8 19.1M31.2 14.6L35.6 10.2M35.6 10.2L26.7 1.3M26.7 1.3L22.3 5.7M22.3 5.7L31.2 14.6M35.6 1.3L36.9 0M34.4 0L35.6 1.3M0 28L8.9 19.1M8.9 19.1L4.5 14.6M4.5 14.6L0 19.1M13.4 23.5L17.8 19.1M17.8 19.1L8.9 10.2M8.9 10.2L4.5 14.6M4.5 14.6L13.4 23.5M17.8 10.2L26.7 1.3M26.7 1.3L25.5 0M19.1 0L13.4 5.7M13.4 5.7L17.8 10.2M31.2 5.7L35.6 1.3M25.5 0L31.2 5.7M0 19.1L8.9 10.2M8.9 10.2L4.5 5.7M4.5 5.7L0 10.2M13.4 14.6L17.8 10.2M17.8 10.2L8.9 1.3M8.9 1.3L4.5 5.7M4.5 5.7L13.4 14.6M17.8 1.3L19.1 0M16.5 0L17.8 1.3M0 10.2L8.9 1.3M8.9 1.3L7.6 0M1.3 0L0 1.3M13.4 5.7L17.8 1.3M7.6 0L13.4 5.7',
    smallest: laid(PAVER.wide),
    draw: (a) => {
      const own = pavers(a);
      return [darker(own, a.seed, 0.3), between(snug(a, PAVER.wide), own)];
    },
    units: pavers,
  },
  {
    id: 'grasspavers',
    label: 'Grass pavers',
    words: 'concrete pavers, grass in them',
    on: ['floor'],
    colours: { face: 0xb4b1a8, joint: 0x5d8440 },
    second: 'paint the grass in their openings',
    picture: 'M5 2H10L13 5V9L10 12H5L2 9V5ZM20 2H25L28 5V9L25 12H20L17 9V5ZM35 2H40L43 5V9L40 12H35L32 9V5ZM50 2H55L58 5V9L55 12H50L47 9V5ZM5 16H10L13 19V23L10 26H5L2 23V19ZM20 16H25L28 19V23L25 26H20L17 23V19ZM35 16H40L43 19V23L40 26H35L32 23V19ZM50 16H55L58 19V23L55 26H50L47 23V19Z',
    smallest: GRASS.pitch - GRASS.hole,
    deep: 1.4,
    draw: grass,
  },
  {
    id: 'gravel',
    label: 'Gravel',
    on: ['floor'],
    colours: { face: 0xc2b496, joint: 0x7d705a },
    picture: 'M4 4L8 2L11 5L8 8L4 7ZM15 3L19 4L19 8L14 8ZM24 5L28 2L31 6L27 9ZM36 2L41 4L39 8L35 7ZM46 4L50 3L52 7L47 9ZM55 2L59 5L56 8ZM2 13L7 12L8 16L4 18ZM12 12L16 13L17 17L12 17ZM21 14L25 12L28 15L24 18ZM32 12L37 13L36 17L31 17ZM42 14L46 12L48 16L44 18ZM52 12L57 13L56 17L52 17ZM5 22L9 21L11 25L6 26ZM16 21L20 23L18 26L14 25ZM25 22L29 21L31 25L26 26ZM36 21L40 23L38 26L34 25ZM45 22L49 21L51 25L46 26ZM55 21L58 23L57 26Z',
    smallest: 1.15, // drawn no smaller than two thirds: finer it only takes long to cut
    deep: 1.6,
    cracks: false,
    // Stones lying higher and lower, the lower ones a shade darker.
    draw: (a) => {
      const own = pebbles(a),
        { joint } = snug(a, 2.4);
      // From the middle of one side to the middle of the next: rounder than its cell, with gaps at the corners.
      const stand = own.map((u) => inset(u, Math.max(0.2, joint / 3))).filter((r) => r.length).map((r) => r.map((p, i): Vec2 => [(p[0] + r[(i + 1) % r.length][0]) / 2, (p[1] + r[(i + 1) % r.length][1]) / 2]));
      return [darker(own, a.seed, 0.4, 0.8), { rings: [all(a)], stand, depth: 1.6 }];
    },
    units: pebbles,
  },
  {
    id: 'pavingbond',
    label: 'Paving slabs, half bond',
    on: ['floor'],
    colours: { face: 0xb9b4a8, joint: 0x7a766d },
    picture: 'M0 9.3H60M0 18.6H60M12 0V9.3M36 0V9.3M24 9.3V18.6M48 9.3V18.6M12 18.6V28M36 18.6V28',
    smallest: laid(SLABS.wide),
    draw: (a) => {
      const own = halfBond(a);
      return [darker(own, a.seed, 0.25), between(a, own)];
    },
    units: halfBond,
  },
  {
    id: 'pavingmixed',
    label: 'Paving slabs, mixed sizes',
    on: ['floor'],
    colours: { face: 0xb3a88f, joint: 0x776d5a },
    picture: 'M0 9H20M20 0V28M10 9V28M10 18H20M20 14H30M30 0V28M20 5H60M44 5V19M30 19H60M52 19V28M30 12H44',
    smallest: laid(MIXED.unit),
    draw: (a) => {
      const own = mixedSlabs(a);
      return [darker(own, a.seed, 0.3), between(a, own)];
    },
    units: mixedSlabs,
  },
  {
    id: 'lawn',
    label: 'Short grass',
    on: ['floor'],
    colours: { face: 0x6b8f47, joint: 0x4a6b30 },
    second: 'wash the hollows darker',
    picture: 'M5 8L7 3M11 7L10 2M17 9L20 4M26 6L24 2M32 8L35 3M41 7L40 2M48 8L51 4M56 6L55 2M3 18L6 13M12 17L10 12M19 19L22 14M28 17L27 12M36 18L39 13M45 17L43 12M53 19L56 14M6 27L8 22M15 27L13 22M24 27L27 22M33 26L31 21M41 27L44 22M50 27L48 22',
    smallest: 1.1,
    deep: 1.3,
    cracks: false,
    draw: lawn,
  },
  {
    id: 'earth',
    label: 'Bare earth with stones',
    on: ['floor'],
    colours: { face: 0xb0a186, joint: 0x7a5f42 },
    second: 'paint the earth, leave the stones',
    picture: 'M8 6L11 5L12 8L9 9ZM25 4L28 3L30 6L26 7ZM45 8L48 6L50 9L47 11ZM16 16L18 15L19 17L17 18ZM35 15L39 14L40 17L36 19ZM54 18L56 17L57 20L55 21ZM7 23L10 22L11 25L8 26ZM27 24L29 23L30 25L28 26Z',
    smallest: 1.2,
    deep: 1.2,
    cracks: false,
    draw: earth,
  },
  {
    id: 'decking',
    label: 'Wooden decking',
    on: ['floor'],
    colours: { face: 0xa9825a, joint: 0x40301f },
    picture: 'M0 14H60M0 5H60M0 9H60M0 19H60M0 23H60M22 0V14M44 14V28M17 4V6M17 8V10M27 4V6M27 8V10M39 18V20M39 22V24M49 18V20M49 22V24',
    smallest: 1.35, // the strip between a groove and the edge of its board
    deep: 1.6,
    cracks: false,
    draw: decking,
    units: deckBoards,
  },
];
