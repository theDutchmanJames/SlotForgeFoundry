// Sloped roofs: y runs up the slope from the eave, the rows level.
// How a pattern is written: pattern.ts.
import type { Ring, Vec2 } from '../../types.ts';
import type { Layer, Pattern, PatternArea, Wave } from './pattern.ts';
import { band, chance, ngon, rect, rows } from './pattern.ts';

const span = (from: number, to: number, step: number) => Array.from({ length: Math.max(0, Math.ceil((to - from) / step)) }, (_, i) => from + i * step);

const SLATE = { course: 5, wide: 6 };
function* slates(a: PatternArea) {
  const c = SLATE.course * a.k, b = SLATE.wide * a.k;
  for (const [row, y] of rows(a, c)) for (let x = Math.floor(a.x[0] / b) * b - (row % 2 ? b / 2 : 0); x < a.x[1]; x += b) yield { x, y, b, c };
}

// Pantiles: a high roll that laps over the flat pan of the next tile, and one row over the other.
const PAN = { course: 9.5, wide: 6.6, high: 2, lap: 0.6 };
// Across one tile: [share of its width, share of the height]. The first two are the edge of the roll.
const PANTILE: readonly Vec2[] = [[0, 1], [0.03, 0.55], [0.09, 0.25], [0.17, 0.07], [0.25, 0.02], [0.33, 0.07], [0.41, 0.25], [0.56, 0.75], [0.7, 0.95], [0.85, 1]];
const pantileColumns = (a: PatternArea) => span((Math.floor(a.x[0] / (PAN.wide * a.k)) - 1) * PAN.wide * a.k, a.x[1] + PAN.wide * a.k, PAN.wide * a.k);
function pantiles(a: PatternArea): Layer[] {
  const c = PAN.course * a.k, w = PAN.wide * a.k, shade = Math.max(0.5, 0.6 * a.k);
  const wave = (more: number): Wave => pantileColumns(a).flatMap((x) => PANTILE.map(([p, h]): Vec2 => [x + p * w, h * PAN.high + more]));
  const feet = [...rows({ y: [a.y[0] - c, a.y[1] + c], yOrigin: a.yOrigin }, c)].map(([, y]) => y);
  return [
    { waves: [wave(0)], along: 'y', mark: 'face' },
    // The rolls sink towards the row above, which starts high again; the pans are deeper than that already.
    { waves: feet.map((y): Wave => [[y, 0], [y + c, PAN.lap]]), along: 'x', mark: 'face' },
    // The shadow under the edge of the row above follows roll and pan.
    { waves: [wave(PAN.lap)], along: 'y', stand: feet.map((y) => rect(a.x[0] - 2, y, a.x[1] + 2, y + c - shade)) },
  ];
}

// Fish scales: tiles with a round lower end, each row half a tile on. Only their shadows are cut, wide enough
// to make each scale stand proud: tilting every scale too took ten times as long for a difference you hardly see.
const SCALE = { course: 4.6, wide: 6.2, shadow: 0.9 };
function* scales(a: PatternArea) {
  const c = SCALE.course * a.k, w = SCALE.wide * a.k;
  for (const [row, y] of rows({ y: [a.y[0] - c, a.y[1] + c], yOrigin: a.yOrigin }, c)) for (const x of span((Math.floor(a.x[0] / w) - 1) * w + (row % 2 ? w / 2 : 0), a.x[1] + w, w)) yield { x, y, w, c, r: w / 2 };
}
/** The round end of a scale from left to right, about its middle; `r` its radius. */
const round = (x: number, y: number, r: number, n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i): Vec2 => [x - r * Math.cos((Math.PI * i) / n), y - r * Math.sin((Math.PI * i) / n)]);
function fishscales(a: PatternArea): Layer[] {
  const line = Math.max(0.4, 0.7 * a.joint), deep = Math.max(0.6, SCALE.shadow * a.k);
  // Small ones need fewer corners to look round.
  const n = a.k < 0.8 ? 6 : 8;
  const lines: Ring[] = [];
  for (const { x, y, c, r } of scales(a)) {
    lines.push([...round(x, y + r - deep, r, n - 2), ...round(x, y + r, r, n).reverse()]);
    // The joint beside it, from its round end up to the shadow of the next row.
    lines.push(rect(x + r - line / 2, y + r - deep, x + r + line / 2, y + c));
  }
  return [{ rings: lines, depth: 1.3 }];
}

// Thatch: straw combed down the slope in coats, under a thicker ridge with a scalloped edge, held down by hazel rods.
const STRAW = { coat: 12, pitch: 1.6, ridge: 14, scallop: 10 };
function thatch(a: PatternArea): Layer[] {
  const { k } = a, c = STRAW.coat * k, p = STRAW.pitch * k, wide = Math.max(0.6, 0.75 * k);
  const from = Math.floor(a.x[0] / p) - 2, to = Math.ceil(a.x[1] / p) + 2;
  // Straws: thin grooves that run out to a point, one after the other in every lane.
  const straws: Ring[][] = [[], []];
  for (let lane = from; lane < to; lane++) {
    let y = a.y[0] - 20 * k * chance(a.seed + 2, lane);
    for (let n = 0; y < a.y[1]; n++) {
      const r = (salt: number) => chance(a.seed + salt, lane, n);
      const long = (11 + 17 * r(3)) * k, x = (lane + 0.5 + 0.3 * (r(4) - 0.5)) * p, lean = 0.5 * p * (r(5) - 0.5), widest = y + long * (0.25 + 0.4 * r(9));
      straws[r(6) < 0.4 ? 1 : 0].push([[x, y], [x + wide / 2 + lean / 2, widest], [x + lean, y + long], [x - wide / 2 + lean / 2, widest]]);
      y += long - 1.5 * k * r(7);
    }
  }
  // The ridge: the area ends 2 mm above it. A small roof, over a dormer or a porch, goes without.
  const top = a.y[1] - 2, foot = top - STRAW.ridge * k;
  const block: Ring[] = [], rods: Ring[] = [];
  if (foot - a.yOrigin > 1.2 * STRAW.ridge * k) {
    const s = STRAW.scallop * k, drop = 0.35 * s, rod = Math.max(0.8, 0.9 * k), low = foot + drop + 0.8 * k, high = low + 4.5 * k;
    const xs = span((Math.floor(a.x[0] / s) - 1) * s, a.x[1] + s, s), end = xs[xs.length - 1] + s;
    block.push([[end, a.y[1] + 9], [xs[0], a.y[1] + 9], ...xs.flatMap((x) => Array.from({ length: 10 }, (_, i): Vec2 => [x + (s * i) / 10, foot + drop * (1 - Math.sin((Math.PI * i) / 10))])), [end, foot + drop]]);
    for (const y of [low, high]) rods.push(rect(a.x[0] - 2, y - rod / 2, a.x[1] + 2, y + rod / 2));
    for (const x of xs) rods.push(band([x, low], [x + s / 2, high], rod), band([x + s / 2, high], [x + s, low], rod));
  }
  return [
    // Coat over coat: a slow slope in, and a short one out where the next one ends.
    { waves: [...rows({ y: [a.y[0] - c, a.y[1] + c], yOrigin: a.yOrigin }, c)].map(([, y]): Wave => [[y, 1], [y + 0.8 * c, 1.8], [y + c, 1]]), along: 'x', mark: 'face', stand: block },
    // The ridge lies higher than the straw below it, its rods higher still.
    { rings: block, depth: 0.6, mark: 'face', stand: rods },
    { rings: straws[0], depth: 1.9, mark: 'grain', stand: rods },
    { rings: straws[1], depth: 2.6, mark: 'joint', stand: rods },
  ];
}

// Corrugated sheets, each at a height of its own, some with a smaller one nailed over a hole, rust creeping up from their lower ends.
const SHEET = { wave: 4, wide: 6, long: 36, high: 1.1, upper: 0.5, lower: 0.95, rust: 0.15 };
interface Sheet { box: readonly [number, number, number, number]; low: boolean; rust: number; id: number }
function sheets(a: PatternArea): Sheet[] {
  const w = SHEET.wave * SHEET.wide * a.k, l = SHEET.long * a.k, out: Sheet[] = [];
  for (let col = Math.floor(a.x[0] / w) - 1; col * w < a.x[1] + w; col++)
    // No column ends level with the next.
    for (const [row, y] of rows({ y: [a.y[0] - l, a.y[1] + l], yOrigin: a.yOrigin - l * (0.45 * (((col % 2) + 2) % 2) + 0.2 * chance(a.seed + 22, col)) }, l)) {
      const id = col * 211 + row, r = (n: number) => chance(a.seed + 20, id, n), x = col * w;
      const patched = r(3) < 0.42, low = patched || (col + row + (r(0) < 0.2 ? 1 : 0)) % 2 !== 0;
      const full = [x, y, x + w, y + l] as const, rust = r(1) < 0.2 ? 1.2 : 0.1 + 0.4 * r(2);
      if (!patched) {
        out.push({ box: full, low, rust, id });
        continue;
      }
      // A patch, whole waves wide, clear of the ends; the sheet lies round it.
      const px = x + SHEET.wave * a.k * (1 + Math.floor(3 * r(4))), pw = SHEET.wave * a.k * 3, py = y + l * (0.25 + 0.25 * r(5)), ph = l * (0.24 + 0.14 * r(6));
      out.push({ box: [px, py, px + pw, py + ph], low: false, rust: r(7) < 0.5 ? 1.2 : 0, id: id + 7919 });
      out.push({ box: [x, y, x + w, py], low, rust: (rust * l) / (py - y), id }, { box: [x, py + ph, x + w, y + l], low, rust: 0.25 * r(8), id: id + 104729 });
      out.push({ box: [x, py, px, py + ph], low, rust: 0, id }, { box: [px + pw, py, x + w, py + ph], low, rust: 0, id });
    }
  return out;
}
function rustySheets(a: PatternArea): Layer[] {
  const p = SHEET.wave * a.k, all = sheets(a);
  const first = Math.floor(a.x[0] / p) - 1, waves = Math.ceil(a.x[1] / p) + 1 - first;
  const wave = (level: number): Wave => Array.from({ length: waves * 6 + 1 }, (_, i): Vec2 => [(first + i / 6) * p, level + (SHEET.high / 2) * (1 - Math.cos((Math.PI * i) / 3))]);
  // How far the rust has crept up a sheet, wave by wave.
  const edge = ({ box: [x0, y0, x1, y1], rust, id }: Sheet) => {
    const n = Math.round(((x1 - x0) / p) * 1.5);
    return Array.from({ length: n + 1 }, (_, i): Vec2 => [x0 + ((x1 - x0) * i) / n, Math.min(y1, y0 + (y1 - y0) * rust * (0.35 + 1.1 * chance(a.seed + 21, id, 40 + i)))]);
  };
  const nails = all.flatMap(({ box: [x0, y0, x1, y1] }) => (y1 - y0 < 6 * a.k ? [] : span(x0 + p, x1 - 0.1, 2 * p).map((x) => ngon([x, y0 + 1.5 * a.k], Math.max(0.5, 0.6 * a.k), 6))));
  const whole = ({ box: [x0, y0, x1, y1] }: Sheet) => rect(x0, y0, x1, y1);
  // Each layer lies deeper than the one before, so only what is higher has to be left standing in it.
  return [
    { waves: [wave(SHEET.upper)], along: 'y', mark: 'face', stand: nails },
    { waves: [wave(SHEET.lower)], along: 'y', mark: 'grain', stand: [...nails, ...all.filter((s) => !s.low).map(whole)] },
    // Rust has eaten into the sheet: deepest, and in its own colour.
    { waves: [wave(SHEET.lower + SHEET.rust)], along: 'y', stand: [...nails, ...all.map((s): Ring => (s.rust ? [...edge(s), [s.box[2], s.box[3] + 0.01], [s.box[0], s.box[3] + 0.01]] : whole(s)))] },
  ];
}

export const ROOFS: readonly Pattern[] = [
  {
    id: 'slates',
    label: 'Slates',
    on: ['roof'],
    colours: { face: 0x4f565f, joint: 0x2f343a },
    picture: 'M0 7H60M0 14H60M0 21H60M8 0V7M18 0V7M28 0V7M38 0V7M48 0V7M58 0V7M3 7V14M13 7V14M23 7V14M33 7V14M43 7V14M53 7V14M8 14V21M18 14V21M28 14V21M38 14V21M48 14V21M58 14V21M3 21V28M13 21V28M23 21V28M33 21V28M43 21V28M53 21V28',
    smallest: 4,
    // Each row lies over the one below: it slopes into the roof from its lower edge up.
    draw: (a) => [
      { waves: [...rows(a, SLATE.course * a.k)].map(([, y]) => [[y, 0], [y + SLATE.course * a.k, 1]]), along: 'x', mark: 'face' },
      { rings: [...slates(a)].map(({ x, y, c }) => rect(x - a.joint / 2, y, x + a.joint / 2, y + c)) },
    ],
    units: (a) => [...slates(a)].map(({ x, y, b, c }) => rect(x, y, x + b, y + c)),
  },
  {
    id: 'pantiles',
    label: 'Wavy clay tiles',
    on: ['roof'],
    colours: { face: 0xb5603c, joint: 0x74351f },
    picture: 'M0 9q3 -6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0M0 18q3 -6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0M0 27q3 -6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0M6 0V28M18 0V28M30 0V28M42 0V28M54 0V28',
    smallest: 2.6,
    deep: PAN.high + PAN.lap,
    draw: pantiles,
    units: (a) => [...rows(a, PAN.course * a.k)].flatMap(([, y]) => pantileColumns(a).map((x) => rect(x, y, x + PAN.wide * a.k, y + PAN.course * a.k))),
  },
  {
    id: 'fishscale',
    label: 'Fish-scale tiles',
    on: ['roof'],
    colours: { face: 0x8f4a3a, joint: 0x552820 },
    picture: 'M0 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0M-5 7a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0M0 14a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0M-5 21a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0a5 6 0 0 0 10 0',
    smallest: 1.2, // drawn no smaller than two thirds: finer it only takes long to cut
    deep: 1.3,
    draw: fishscales,
    // What shows of it, straight where the round ends of the next row bite into it: a unit has no hollows.
    units: (a) => [...scales(a)].map(({ x, y, c, r }): Ring => [...round(x, y + r, r, 4), [x + r, y + c - 0.41 * r], [x, y + c + 0.58 * r], [x - r, y + c - 0.41 * r]]),
  },
  {
    id: 'thatch',
    label: 'Thatch',
    on: ['roof'],
    colours: { face: 0xb39a62, joint: 0x7a6538 },
    picture: 'M0 5H60M0 9q5 5 10 0q5 5 10 0q5 5 10 0q5 5 10 0q5 5 10 0q5 5 10 0M3 14V22M8 17V27M13 14V20M18 16V26M23 14V23M28 18V28M33 14V21M38 16V27M43 14V22M48 17V28M53 14V20M57 17V26M13 23V28M33 24V28M53 23V28',
    smallest: 0.9,
    deep: 2.6,
    cracks: false,
    draw: thatch,
  },
  {
    id: 'rustysheets',
    label: 'Rusty patched sheets',
    on: ['roof'],
    colours: { face: 0x8b9296, joint: 0x7a4327 },
    second: 'dab the rust on the lowest patches with',
    picture: 'M4 0V28M8 0V28M12 0V12M16 0V12M20 0V12M24 0V28M28 0V28M32 0V28M36 0V16M40 0V16M44 0V16M48 0V28M52 0V28M56 0V28M10 12H22V28H10ZM34 16H46M36 19V28M40 19V28M44 19V28M14 15V25M18 15V25',
    smallest: 1.4,
    deep: SHEET.high + SHEET.lower + SHEET.rust,
    bare: true,
    cracks: false,
    draw: rustySheets,
  },
];
