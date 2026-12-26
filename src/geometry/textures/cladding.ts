// Walls of sheet, plate, boards, logs and concrete, cast or hung on a frame.
// How a pattern is written: pattern.ts.
import type { FlatLayer, Pattern, PatternArea } from './pattern.ts';
import type { Ring, Vec2 } from '../../types.ts';
import { PRINTS, band, chance, ngon, rect, rowJoints, rows } from './pattern.ts';

/** Where things of this width start along a face, the first at or before its start. */
function* steps([from, to]: readonly [number, number], wide: number): Generator<number> {
  for (let i = Math.floor(from / wide); i * wide < to; i++) yield i * wide;
}
/** Pieces of differing widths side by side, from before the start of a face to past its end: [from, to]. */
function* pieces(a: PatternArea, row: number, least: number, more: number): Generator<[number, number]> {
  let x = a.x[0] - least - more * chance(a.seed + 7, row);
  for (let i = 0; x < a.x[1]; i++) {
    const to = x + least + more * chance(a.seed + 11, row, i);
    yield [x, to];
    x = to;
  }
}

/** The level joints at both ends of a face only, on to the corners: for a pattern whose own layer has them in between. Two layers with all of them take the kernel many times as long. */
const cornerJoints = (a: PatternArea, high: number): FlatLayer => ({
  rings: [[a.x[0] - 1, a.x[0] + 4], [a.x[1] - 4, a.x[1] + 1]].flatMap(([from, to]) => rowJoints({ ...a, x: [from + 1, to - 1] }, high)), corner: true,
});
const PLATE = { high: 13.5, long: 25, rivet: 1.6, every: 3.4 };
const BROAD = { pitch: 12, rib: 4.6, side: 0.9 };
const GLASS = 7;
const LOG = 6.5;
const SHAKE = { course: 6.5, least: 2.8, more: 2.4 };
const CLAP = { course: 7, least: 65, more: 60 };
/** Tiny tiles, their joints narrower than others': [from one to the next, the joint]. */
const mosaic = ({ k, joint }: PatternArea): [number, number] => {
  const thin = Math.max(0.4, 0.75 * joint);
  return [Math.max(3 * k, thin + PRINTS), thin];
};
/** Every shingle: no gap over the gap of the row below, or water would run in. */
function shakes(a: PatternArea) {
  const out: { row: number; i: number; x: number; to: number; y: number }[] = [], { k, joint } = a, apart = joint + 0.3 * k;
  let below: number[] = [];
  for (const [row, y] of rows(a, SHAKE.course * k)) {
    const gaps: number[] = [];
    for (const [x] of pieces(a, row, Math.max(SHAKE.least * k, PRINTS + joint) + apart, SHAKE.more * k)) {
      const hit = below.find((g) => Math.abs(g - x) < apart);
      gaps.push(hit === undefined ? x : hit + (hit > x ? -apart : apart));
    }
    gaps.slice(1).forEach((to, i) => out.push({ row, i, x: gaps[i], to, y }));
    out.push({ row, i: gaps.length, x: gaps[gaps.length - 1], to: a.x[1] + 5 * k, y });
    below = gaps;
  }
  return out;
}

export const CLADDING: readonly Pattern[] = [
  {
    id: 'boxprofile',
    label: 'Box-profile sheet',
    words: 'box-profile sheet',
    on: ['wall', 'loose'],
    colours: { face: 0x7f8d98, joint: 0x5b6670 },
    picture: 'M4 0V28M6 0V28M14 0V28M16 0V28M24 0V28M26 0V28M34 0V28M36 0V28M44 0V28M46 0V28M54 0V28M56 0V28',
    smallest: 2.2,
    deep: 2,
    bare: true,
    cracks: false,
    // Upright ribs with sloping sides, the sheet between them set back.
    draw: ({ x: [x0, x1], k }) => {
      const pitch = 7 * k, rib = 2.2 * k, side = 0.6 * k, waves: Vec2[][] = [];
      for (let x = Math.floor(x0 / pitch) * pitch; x < x1; x += pitch) waves.push([[x + rib, 0], [x + rib + side, 2], [x + pitch - side, 2], [x + pitch, 0]]);
      return [{ waves, along: 'y', mark: 'face' }];
    },
  },
  {
    id: 'boxbroad',
    label: 'Box-profile sheet, broad ribs',
    words: 'broad box-profile sheet',
    on: ['wall', 'loose'],
    colours: { face: 0x66796b, joint: 0x47564b },
    picture: 'M2 0V28M5 0V28M17 0V28M20 0V28M27 0V28M32 0V28M35 0V28M47 0V28M50 0V28M57 0V28',
    smallest: 1.6,
    deep: 2,
    bare: true,
    cracks: false,
    // As broad a rib as the trough beside it, and a low crease down the middle of the trough.
    draw: ({ x, k }) => {
      const { pitch, rib, side } = BROAD, waves: Vec2[][] = [];
      for (const at of steps(x, pitch * k)) {
        const mid = (rib + pitch) / 2;
        waves.push(([[rib, 0], [rib + side, 2], [mid - 0.8, 2], [mid - 0.4, 1.3], [mid + 0.4, 1.3], [mid + 0.8, 2], [pitch - side, 2], [pitch, 0]] as Vec2[]).map(([u, d]): Vec2 => [at + u * k, d]));
      }
      return [{ waves, along: 'y', mark: 'face' }];
    },
  },
  {
    id: 'rivets',
    label: 'Riveted steel plates',
    on: ['wall', 'loose'],
    colours: { face: 0x77818a, joint: 0x3c444b },
    picture: 'M0 14H60M30 0V14M8 14V28M52 14V28M3 3h1M10 3h1M17 3h1M24 3h1M35 3h1M42 3h1M49 3h1M56 3h1M3 11h1M10 11h1M17 11h1M24 11h1M35 11h1M42 11h1M49 11h1M56 11h1M3 17h1M13 17h1M20 17h1M27 17h1M34 17h1M41 17h1M47 17h1M56 17h1M3 25h1M13 25h1M20 25h1M27 25h1M34 25h1M41 25h1M47 25h1M56 25h1',
    // Smaller, the plates would be all rivets.
    smallest: 1.1,
    bare: true,
    cracks: false,
    // A row of rivets inside every edge, each in a dark ring that takes a wash of paint. Setting the plates back round them instead shows less and takes the kernel seconds.
    draw: (a) => {
      const { k, joint, x: [x0, x1] } = a, high = PLATE.high * k, long = PLATE.long * k;
      // What stands between two rings, and between a ring and a joint, stays printable.
      const head = (PLATE.rivet * k) / 2, ring = head + Math.max(0.4, 0.45 * k), inset = joint / 2 + PRINTS + ring, every = Math.max(PLATE.every * k, 2 * ring + PRINTS);
      const across = Math.max(1, Math.floor((long - 2 * inset) / every)), up = Math.max(1, Math.floor((high - 2 * inset) / every));
      const at: Vec2[] = [], ends: Ring[] = [];
      for (const [row, y] of rows(a, high))
        for (const start of steps([x0 - long, x1], long)) {
          const x = start + (row % 2 ? long / 2 : 0);
          ends.push(rect(x - joint / 2, y, x + joint / 2, y + high));
          for (let i = 0; i <= across; i++)
            for (let j = 0; j <= up; j++) {
              const u = x + inset + ((long - 2 * inset) * i) / across;
              if ((i % across === 0 || j % up === 0) && u > x0 - ring && u < x1 + ring) at.push([u, y + inset + ((high - 2 * inset) * j) / up]);
            }
        }
      return [
        { rings: [...rowJoints(a, high), ...ends, ...at.map((p) => ngon(p, ring, 8, Math.PI / 8))], stand: at.map((p) => ngon(p, head, 8, Math.PI / 8)) },
        cornerJoints(a, high),
      ];
    },
  },
  {
    id: 'glassblock',
    label: 'Glass blocks',
    on: ['wall', 'loose'],
    colours: { face: 0xa9cfca, joint: 0xe3e5df },
    picture: 'M0 1H60M0 14H60M0 27H60M4 1V27M17 1V27M30 1V27M43 1V27M56 1V27M7 4h7v7h-7ZM20 4h7v7h-7ZM33 4h7v7h-7ZM46 4h7v7h-7ZM7 17h7v7h-7ZM20 17h7v7h-7ZM33 17h7v7h-7ZM46 17h7v7h-7ZM9 9l3 -3M22 9l3 -3M35 9l3 -3M48 9l3 -3M9 22l3 -3M22 22l3 -3M35 22l3 -3M48 22l3 -3',
    // Smaller, there would be no room for the groove.
    smallest: 1.2,
    // Square blocks in line, a groove round the pane of each and two slanting glints across it, where there is room for them.
    draw: (a) => {
      const { k, joint, x } = a, size = GLASS * k, line = Math.max(0.4, 0.5 * k), rim = joint / 2 + Math.max(PRINTS, 0.85 * k), pane = size - 2 * (rim + line);
      const uprights = [...steps(x, size)].map((u) => rect(u - joint / 2, a.y[0] - 1, u + joint / 2, a.y[1] + 1));
      const grooves: Ring[] = [];
      for (const [, y] of rows(a, size))
        for (const u of steps(x, size)) {
          const [l, r, f, t] = [u + rim, u + size - rim, y + rim, y + size - rim];
          // Wide joints on small blocks leave no pane: the whole of it is sunk.
          if (pane < PRINTS) {
            grooves.push(rect(l, f, r, t));
            continue;
          }
          grooves.push(rect(l, f, r, f + line), rect(l, t - line, r, t), rect(l, f, l + line, t), rect(r - line, f, r, t));
          const c: Vec2 = [u + size / 2, y + size / 2], s = pane * 0.24;
          if (pane > 2.6) for (const [off, half] of [[-0.62, s], [0.62, s * 0.8]]) grooves.push(band([c[0] + off * k - half, c[1] - off * k - half], [c[0] + off * k + half, c[1] - off * k + half], line));
        }
      return [{ rings: [...rowJoints(a, size), ...uprights] }, cornerJoints(a, size), { rings: grooves, depth: 0.7, mark: 'grain' }];
    },
    units: (a) => [...rows(a, GLASS * a.k)].flatMap(([, y]) => [...steps(a.x, GLASS * a.k)].map((u) => rect(u, y, u + GLASS * a.k, y + GLASS * a.k))),
  },
  {
    id: 'logs',
    label: 'Log cabin',
    words: 'logs',
    on: ['wall', 'loose'],
    colours: { face: 0x9a6b3f, joint: 0x4b321d },
    picture: 'M0 1H60M0 10H60M0 19H60M0 28H60M6 5H20M34 7H52M14 14H34M44 15H56M4 23H16M28 25H46',
    smallest: 3,
    deep: 2.2,
    bare: true,
    cracks: false,
    // Round logs, a dark seam between them, long cracks and a knot here and there where the log is roundest.
    draw: (a) => {
      const { k, depth, x: [x0, x1] } = a, high = LOG * k;
      // Round enough to see, yet nowhere so steep that it hangs when it prints standing.
      const deep = Math.min(2.2, (0.25 * high) / depth), waves: Vec2[][] = [], splits: Ring[] = [];
      for (const [row, y] of rows(a, high)) {
        waves.push(Array.from({ length: 11 }, (_, i): Vec2 => [y + (high * i) / 10, deep * Math.abs(i / 5 - 1) ** 2.2]));
        for (let i = 0, x = x0 - 20 * k * chance(a.seed, row); x < x1; i++) {
          const long = (7 + 14 * chance(a.seed + 1, row, i)) * k, at = y + high * (0.34 + 0.32 * chance(a.seed + 2, row, i)), w = Math.max(0.4, 0.45 * k) / 2;
          if (chance(a.seed + 3, row, i) < 0.25) splits.push(ngon([x + long / 2, at], 0.75 * k, 10));
          else splits.push([[x, at], [x + long * 0.4, at - w], [x + long, at + w * 0.4], [x + long * 0.55, at + w]]);
          x += long + (5 + 16 * chance(a.seed + 4, row, i)) * k;
        }
      }
      return [{ waves, along: 'x', mark: 'face', corner: true }, { rings: rowJoints(a, high), depth: deep, corner: true }, { rings: splits, depth: 0.7, mark: 'grain' }];
    },
  },
  {
    id: 'shakes',
    label: 'Wooden wall shingles',
    words: 'wooden shingles',
    on: ['wall', 'loose'],
    colours: { face: 0x9c7a57, joint: 0x513b28 },
    picture: 'M0 7H9V8H21V7H34V9H42V7H60M0 16H14V15H25V17H38V16H49V15H60M0 25H8V24H19V25H31V26H45V25H60M9 0V7M21 0V7M34 0V7M42 0V7M53 0V7M14 8V16M25 8V16M38 9V16M49 7V15M8 16V25M19 16V25M31 17V25M45 16V25M55 15V25',
    smallest: 1.2,
    bare: true,
    cracks: false,
    // Split wood of differing widths and lengths, each row over the one below. No deeper than a joint: a shelf or a floor across the wall may lie on any part of a row.
    draw: (a) => {
      const { k, seed } = a, c = SHAKE.course * k, all = shakes(a), w = Math.max(0.4, 0.75 * a.joint);
      // Some are shorter than their neighbours: more shadow shows under them.
      const foot = ({ row, i, y }: (typeof all)[number]) => y + Math.floor(3 * chance(seed + 21, row, i)) * 0.35 * k;
      return [
        { waves: [...rows(a, c)].map(([, y]) => [[y, 0], [y + c, 0.5]]), along: 'x', mark: 'face', corner: true },
        // The shadow under each, and the gaps beside it.
        { rings: [...all.map((s) => rect(s.x, s.y - w, s.to, foot(s))), ...all.map(({ x, y }) => rect(x - w / 2, y - 0.01, x + w / 2, y + c))] },
      ];
    },
    units: (a) => shakes(a).map(({ x, to, y }) => rect(x, y, to, y + SHAKE.course * a.k)),
  },
  {
    id: 'clapboard',
    label: 'Overlapping boards',
    on: ['wall', 'loose'],
    colours: { face: 0xe4e0d2, joint: 0x8d897c },
    picture: 'M0 8H60M0 9.5H60M0 17H60M0 18.5H60M0 26H60M0 27.5H60M40 0V8M16 9.5V17M50 18.5V26',
    smallest: 4,
    deep: 1.9,
    bare: true,
    cracks: false,
    // Broad smooth boards, thick at the foot, with a dark line under each, broad enough to show below the lap from above. Standing, no ledge is deeper than a joint.
    draw: (a) => {
      const { k, joint, standing } = a, c = CLAP.course * k, lap = standing ? 0.75 : 1.6, line = standing ? 1 : 1.9;
      const all = [...rows(a, c)];
      return [
        { waves: all.map(([, y]) => [[y, 0], [y + c, lap]]), along: 'x', mark: 'face', corner: true },
        { rings: all.map(([, y]) => rect(a.x[0] - 1, y + c - Math.max(joint, 1.1 * k), a.x[1] + 1, y + c)), depth: line, corner: true },
        { rings: all.flatMap(([row, y]) => [...pieces(a, row, CLAP.least * k, CLAP.more * k)].map(([x]) => rect(x - joint / 2, y, x + joint / 2, y + c))), depth: line },
      ];
    },
    // A length of a board breaks out, not all of it.
    units: (a) => [...rows(a, CLAP.course * a.k)].flatMap(([row, y]) => [...pieces(a, row, CLAP.least * a.k, CLAP.more * a.k)].flatMap(([x, to], i) => {
      const n = 3 + Math.floor(3 * chance(a.seed + 31, row, i));
      return Array.from({ length: n }, (_, j) => rect(x + ((to - x) * j) / n, y, x + ((to - x) * (j + 1)) / n, y + CLAP.course * a.k));
    })),
  },
  {
    id: 'mosaicwall',
    label: 'Small mosaic tiles',
    words: 'mosaic tiles',
    on: ['wall', 'loose'],
    colours: { face: 0x5fa3ad, joint: 0xdfe3df },
    picture: 'M0 4H60M0 9H60M0 14H60M0 19H60M0 24H60M5 0V28M10 0V28M15 0V28M20 0V28M25 0V28M30 0V28M35 0V28M40 0V28M45 0V28M50 0V28M55 0V28',
    // Smaller, there would be more joint than tile.
    smallest: 1,
    mortar: true,
    // Tiny square tiles in line, one in five a shade darker and a hair further back.
    draw: (a) => {
      const [size, joint] = mosaic(a), dark: Ring[] = [];
      for (const [row, y] of rows(a, size))
        for (const u of steps(a.x, size)) if (chance(a.seed, row, Math.round(u / size)) < 0.2) dark.push(rect(u, y, u + size, y + size));
      return [
        { rings: [...rowJoints({ ...a, joint }, size), ...[...steps(a.x, size)].map((u) => rect(u - joint / 2, a.y[0] - 1, u + joint / 2, a.y[1] + 1))] },
        cornerJoints({ ...a, joint }, size),
        { rings: dark, depth: 0.4, mark: 'grain' },
      ];
    },
    units: (a) => {
      const [size] = mosaic(a);
      return [...rows(a, size)].flatMap(([, y]) => [...steps(a.x, size)].map((u) => rect(u, y, u + size, y + size)));
    },
  },
];
