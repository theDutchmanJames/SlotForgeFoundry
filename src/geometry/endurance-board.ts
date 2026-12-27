// A position board against a wall of a box building, an extra (extras.ts): a row
// for each place with its number in the user's own text, a heading over them,
// all on one board or as loose plates that lie in it and can be changed, and a
// row of lamps over it. A slim, tall building with one makes a scoreboard tower.
// Everything prints on its back.
import { ACCENT_MARK, tagged } from './building-texture.ts';
import { checkEnds, checkJuts, cutAt } from './endurance-wall.ts';
import { num, onWallPick, pick, real, words, type Field } from './extra-fields.ts';
import { LETTERING, fitHeight, raisedText, textWidth } from './lettering.ts';
import { half, thick } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Vec3 } from '../types.ts';

/** The most rows a board has. */
export const BOARD_ROWS = 12;
const FIRST = ['1 27', '2 4', '3 61', '4 18', '5 33', '6 7', '7 90', '8 12', '', '', '', ''];
export const POSITION_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 40, 0, 1500), num('foot', 'Its foot above the table', 40, 2, 700), num('width', 'Width', 44, 18, 135), num('row', 'Height of a row', 9, 5, 30),
  real('rows', 'Rows', 8, 1, BOARD_ROWS, true), words('heading', 'Heading', 'LAP 128'), pick('colour', 'The board is', 'black', ['black', 'Black'], ['white', 'White'], ['blue', 'Blue']),
  pick('places', 'The first word of a row', 'block', ['block', 'On a coloured square'], ['plain', 'Like the rest']), pick('plates', 'Its rows are', 'fixed', ['fixed', 'One with the board'], ['loose', 'Loose plates, to change']),
  pick('lamps', 'Lamps over it', 'row', ['none', 'None'], ['row', 'A row of lamps']),
  ...FIRST.map((of, i) => words('row' + (i + 1), 'Row ' + (i + 1), of)),
];
export interface PositionSettings { wall: Side; at: number; foot: number; width: number; row: number; rows: number; heading: string; colour: string; places: string; plates: string; lamps: string; [row: `row${number}`]: string }
export const idlePositions = (e: { [key: string]: unknown }) => Array.from({ length: BOARD_ROWS }, (_, i) => i + 1).filter((i) => i > Number(e.rows)).map((i) => 'row' + i);

/** The board, its letters, the square behind a place and the figure on it, as painted boards (building-colours.ts). */
const LOOKS: Readonly<Record<string, readonly [string, string, string, string]>> = { black: ['pitboard', 'signboard', 'yellow', 'pitboard'], white: ['signboard', 'pitboard', 'red', 'signboard'], blue: ['pitsign', 'signboard', 'signboard', 'pitsign'] };
const paint = (T: Tools, s: Manifold, kind: string) => (s.isEmpty() ? s : tagged(T.own, s, kind, ACCENT_MARK, 'prop'));

/** A row's text as it stands on the board: its first word, and the rest. */
export function splitRow(text: string): [string, string] {
  const i = text.indexOf(' ');
  return i < 0 ? ['', text] : [text.slice(0, i), text.slice(i + 1)];
}

export function positionPlan(e: PositionSettings, P: WallPlace, name = 'Position board'): WallPlan {
  const k = detailScale(), h = e.width / 2, W = e.width, R = e.row, n = e.rows, rim = thick(1.6, 1.1), t = thick(2, 1.6), up = Math.max(0.8, 1 * k), loose = e.plates === 'loose', deepIn = loose ? thick(1.2, 1) : 0, tb = t + deepIn;
  const headed = e.heading ? Math.max(R * 1.15, 5 * k) : 0, z0 = e.foot, zr = z0 + rim + n * R, z1 = zr + headed + rim, lampHigh = 3.4 * k, lamps = e.lamps === 'row', highest = z1 + (lamps ? lampHigh + 0.05 : 0);
  const { span, holes } = wallRoom(P, e.wall, highest, name);
  checkEnds(name, e.at, h, span, W);
  const all: OnWall = [e.at - h, z0, e.at + h, highest], eave = P.levels.at(-1)!.eave;
  // Under a slope the roof is measured a little past its ends: that near, its back would be cut clear of the roof (extras.ts).
  const most = P.open ? eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * (h + 1.1)), tb + 5 * k))) - 0.3;
  if (highest > most + 1e-6) throw Error(name + ' reaches past the top of the wall: ' + (most - (highest - z0) >= 2 * k ? 'its foot at most ' + mm(Math.floor((most - highest + z0) * 10) / 10) + ' mm above the table, or fewer or lower rows.' : 'give it fewer or lower rows, or make the building higher.'));
  if (z0 < P.levels[0].floor && P.out(e.wall, false) > 0) throw Error(name + ' begins below the floor, where the base stands out: its foot at least ' + mm(Math.ceil(P.levels[0].floor * 10) / 10) + ' mm above the table.');
  const hole = holes.find((q) => meets(q, all, 0.3));
  if (hole) throw Error(name + ' would cover a window or a door: move one of them, or make the board narrower or shorter.');
  checkJuts(name, P, e.wall, all, 3 * k);

  const bar0 = thick(0.9, 0.8) / 2, edge = bar0 + (loose ? 0.5 : 0.3);
  // The letters of every row one size; the first words in a column of their own.
  const texts = Array.from({ length: n }, (_, i) => e[`row${i + 1}`]), parts = texts.map(splitRow), column = parts.some(([a]) => a) ? Math.min(W * 0.36, Math.max(R, ...parts.map(([a]) => Math.max(textWidth(a || '1', R * 0.6) + 3 * k, textWidth(a || '1', R * 0.62) + 2 * edge + 0.15)))) : 0;
  const pad = 1.6 * k, x0 = -h + rim, x1 = h - rim, most1 = R * 0.62;
  // The coloured square stops short of the edge of its row, and the figure on it lies wholly on the square.
  const figureWide = e.places === 'block' ? Math.min(column - 1.6 * k, column - 2 * edge - 0.1) : column - 1.6 * k;
  const size = Math.min(LETTERING.height[1], ...parts.flatMap(([a, b]) => [...(a ? [fitHeight(a, figureWide, most1)] : []), ...(b ? [fitHeight(b, a ? x1 - x0 - column - 2 * pad : x1 - x0 - 2 * pad, most1)] : [])]));
  if (texts.some(Boolean) && size < 2.4) throw Error(name + ' has letters too small to print: make its rows higher or the board wider, or write less in a row.');
  const title = headed ? fitHeight(e.heading, x1 - x0 - 2 * pad, Math.min(LETTERING.height[1], headed * 0.62)) : 0;
  if (headed && title < 1.8) throw Error(name + ' has its heading in letters too small to print: write less in it, or make the board wider or its rows higher.');
  const inset = Math.max(bar0 + 0.2, Math.min(edge, R / 2 - size / 2 - 0.05));
  const [board, letters, square, figure] = LOOKS[e.colour];
  /** A text standing against y, x from its middle. */
  const text = (T: Tools, s: string, high: number, x: number, z: number, y: number, kind: string) => paint(T, T.own(raisedText(T.wasm, T.own, s, high, [x, z], -0.01, LETTERING.depth).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, y, 0, 1])), kind);
  const rowZ = (i: number) => zr - (i + 0.5) * R, play = 0.15;
  /** What stands on a row whose face is at y. */
  const inRow = (T: Tools, i: number, y: number): Manifold[] => {
    const [a, b] = parts[i], z = rowZ(i), out: Manifold[] = [], sq = e.places === 'block' && a, step = sq ? 0.4 : 0;
    if (sq) out.push(paint(T, T.box(x0 + inset, y - step, z - R / 2 + inset, x0 + column, y + 0.05, z + R / 2 - inset), square));
    if (a) out.push(text(T, a, size, x0 + column / 2, z, y - step, sq ? figure : letters));
    if (b) out.push(text(T, b, size, a ? (x0 + column + x1) / 2 : 0, z, y, letters));
    return out;
  };
  const items: WallItem[] = [], back = -GAP, face = back - tb, rows = Array.from({ length: n }, (_, i) => i), cuts = cutAt(z0, z1, rows.slice(1).map((i) => zr - i * R)).reverse();
  cuts.forEach(([a, b], c) => items.push({
    key: 'board' + half(cuts, c).id, name: ', board' + half(cuts, c).name, role: 'frame', up: OUT, apart: [0, -20, -c * 8], clear: 'y',
    make: (T) => {
      const { own } = T, bar = thick(0.9, 0.8), sunk = Math.min(0.5, 0.45 * k + 0.1), f = face - up;
      // A frame that stands out, its rows sunk in it with a bar between each two.
      let solid = T.minus(T.box(-h, f, z0, h, back, z1), T.box(x0, f - 1, z0 + rim, x1, face, z1 - rim));
      if (loose) solid = T.minus(solid, ...rows.map((i) => T.box(x0, face - 1, rowZ(i) - R / 2 + bar / 2, x1, face + deepIn, rowZ(i) + R / 2 - bar / 2)));
      else solid = T.union(solid, ...rows.slice(1).map((i) => T.box(x0 - 0.1, face - sunk, zr - i * R - bar / 2, x1 + 0.1, face + 0.1, zr - i * R + bar / 2)));
      if (headed) solid = T.union(solid, T.box(x0 - 0.1, f, zr - bar / 2, x1 + 0.1, face + 0.1, zr + bar));
      solid = tagged(own, solid, board, 0, 'prop');
      const on: Manifold[] = loose ? [] : rows.flatMap((i) => inRow(T, i, face));
      if (headed) { on.push(text(T, e.heading, title, 0, zr + bar / 2 + headed / 2, face, letters)); }
      if (on.length) solid = T.union(solid, ...on);
      return cuts.length > 1 ? own(solid.intersect(T.box(-h - 1, -1e3, a + (a > z0 ? 0.05 : -1), h + 1, 1e3, b - (b < z1 ? 0.05 : -1)))) : solid;
    },
  }));
  if (loose) rows.forEach((i) => items.push({
    key: 'plate-' + (i + 1), name: ', row ' + (i + 1), role: 'frame', up: OUT, apart: [0, -34, 0],
    make: (T) => {
      const bar = thick(0.9, 0.8), y = face - Math.min(0.3, 0.3 * k), z = rowZ(i), inner = bar / 2 + play, plate = tagged(T.own, T.box(x0 + play, y, z - R / 2 + inner, x1 - play, face + deepIn - 0.1, z + R / 2 - inner), board, 0, 'prop');
      return T.union(plate, ...inRow(T, i, y));
    },
  }));
  let out = tb + up;
  if (lamps) {
    const count = Math.max(1, Math.round(W / (13 * k))), far = 5 * k;
    out = Math.max(out, far + GAP);
    items.push({
      key: 'lamps', name: ', lamps', role: 'frame', up: OUT, apart: [0, -20, 18], clear: 'y',
      make: (T) => {
        const zl = z1 + 0.05, zh = zl + lampHigh, w = 2.6 * k, bits = [T.box(-h, back - thick(1.6, 1.2), zl + 0.7 * k, h, back, zh)], glow: Manifold[] = [];
        for (let i = 0; i < count; i++) {
          // A hood that narrows as it stands out, a lens in its front.
          const u = -h + ((i + 0.5) * W) / count, y1 = back - far, at = (q: number, y: number, a: number, b: number): Vec3[] => [[u - q, y, a], [u + q, y, a], [u + q, y, b], [u - q, y, b]];
          bits.push(T.own(T.wasm.Manifold.hull([...at(w, back, zl, zh), ...at(w, back - far * 0.5, zl, zh), ...at(w * 0.8, y1, zl + 0.3 * k, zh - 0.4 * k)])));
          glow.push(T.box(u - w * 0.55, y1 - 0.35, zl + 0.8 * k, u + w * 0.55, y1 + 0.1, zh - 0.9 * k));
        }
        return T.union(tagged(T.own, T.union(...bits), 'galvanised', 0, 'prop'), ...glow.map((g) => paint(T, g, 'gold')));
      },
    });
  }
  return { items, from: e.at - h - 0.2, to: e.at + h + 0.2, deep: out + 0.8, mirrored: false, at: e.at, high: [z0, highest] };
}
