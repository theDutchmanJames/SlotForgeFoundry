// A notice board on a wall, an extra (extras.ts): a heading in a band of its
// own and rows of the user's own lines under it, the first word of each (a time,
// a place) in a column, with a line between two rows and a raised rim. One flat
// part in up to three colours that prints on its back.
import { num, onWallPick, pick, real, words, type Field } from './extra-fields.ts';
import { LETTERING, checkText, fitHeight, textShape, textWidth } from './lettering.ts';
import { rect } from './plain-shapes.ts';
import { LEAST_LETTER, ON_PLATE, SIGN, SIGN_COLOURS, boardPick, checkLook, inColour, lay, letterPick, lettersOn } from './signs-face.ts';
import { onWall } from './signs-place.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Ring, Vec2 } from '../types.ts';

export const NOTICE_ROWS = 10;
const FIRST = ['10.00 PRACTICE', '11.30 JUNIORS', '1.00 SPORTS', '2.30 SALOONS', '4.00 FINAL', '', '', '', '', ''];
export const NOTICE_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 40, 0, 1500), num('foot', 'Its foot above the table', 26, 2, 700), num('width', 'Width', 64, 18, 180), num('row', 'Height of a row', 9, 4, 40), real('rows', 'Rows', 5, 1, NOTICE_ROWS, true),
  words('heading', 'Heading', "TODAY'S RACES"), pick('band', 'The heading is', 'band', ['band', 'On a coloured band'], ['letters', 'In coloured letters']), pick('top', 'Top of the board', 'flat', ['flat', 'Straight'], ['arch', 'Arched'], ['peak', 'Pointed']),
  pick('columns', 'The first word of a row', 'column', ['column', 'In a column of its own'], ['plain', 'Like the rest']), pick('lines', 'Lines between the rows', 'thin', ['thin', 'Yes'], ['none', 'No']),
  boardPick('yellow'), letterPick(), pick('second', 'Colour of the heading and the lines', 'brightRed', ...SIGN_COLOURS), pick('edge', 'Colour of the rim', 'letters', ['letters', 'As the letters'], ['second', 'As the heading']),
  ...FIRST.map((of, i) => words('row' + (i + 1), 'Row ' + (i + 1), of)),
];
export interface NoticeSettings { wall: Side; at: number; foot: number; width: number; row: number; rows: number; heading: string; band: string; top: string; columns: string; lines: string; board: string; letters: string; second: string; edge: string; [row: `row${number}`]: string }
export const idleNotice = (e: { [key: string]: unknown }) => [...(e.heading ? [] : ['band']), ...Array.from({ length: NOTICE_ROWS }, (_, i) => i + 1).filter((i) => i > Number(e.rows)).map((i) => 'row' + i)];

export function noticePlan(e: NoticeSettings, P: WallPlace, name = 'Notice board'): WallPlan {
  const k = detailScale(), W = e.width, h = W / 2, R = e.row, n = e.rows, rim = SIGN.rim(), pad = 1.4 * k + 0.3, heading = checkText(e.heading, name), headed = heading ? Math.max(R * 1.25, LEAST_LETTER * 1.7) : 0;
  const zr = e.foot + rim + 0.6 * k + n * R, z1 = zr + headed + (headed ? 0 : 0.6 * k) + rim, rise = e.top === 'flat' ? 0 : Math.min(W * 0.16, 14 * k), top = z1 + rise, x0 = -h + rim + pad, x1 = h - rim - pad;
  checkLook(e, name);
  if (e.second === e.board) throw Error(name + ' has its heading in the colour of its board: choose another colour for one of them.');
  if (W > ON_PLATE) throw Error(name + ' is too wide to print in one piece: at most ' + ON_PLATE + ' mm.');
  if (top - e.foot > 185) throw Error(name + ' is too high to print in one piece: give it fewer or lower rows.');
  const texts = Array.from({ length: n }, (_, i) => checkText(e[`row${i + 1}`], name + ', row ' + (i + 1))), parts = texts.map((t): [string, string] => { const i = t.indexOf(' '); return e.columns === 'column' && i > 0 ? [t.slice(0, i), t.slice(i + 1)] : ['', t]; });
  // All rows in letters of one size: the largest at which the column and the longest line go side by side.
  const wide = (s: number) => { const c = Math.max(0, ...parts.map(([a]) => (a ? textWidth(a, s) : 0))); return Math.max(0, ...parts.map(([a, b]) => (a ? c + s * 0.75 + textWidth(b, s) : textWidth(b, s)))); };
  let size = Math.min(LETTERING.height[1], R * 0.64);
  if (wide(size) > x1 - x0) { let lo = 0; for (let i = 0; i < 24; i++) { const mid = (lo + size) / 2; if (wide(mid) <= x1 - x0) lo = mid; else size = mid; } size = lo; }
  if (texts.some(Boolean) && size < LEAST_LETTER) throw Error(name + ' has letters too small to read: ' + (R * 0.64 < LEAST_LETTER ? 'make its rows higher.' : 'make it wider, or write less in its longest row.'));
  const title = heading ? fitHeight(heading, x1 - x0, Math.min(LETTERING.height[1], headed * 0.62)) : 0;
  if (heading && title < LEAST_LETTER) throw Error(name + ' has its heading in letters too small to read: write less in it, or make the board wider or its rows higher.');
  const deep = SIGN.deep() + SIGN.rimUp;
  onWall(name, P, e.wall, e.at, W, e.foot, top, deep + GAP);
  const outline = (): Ring => {
    if (e.top === 'peak') return [[-h, e.foot], [h, e.foot], [h, z1], [0, top], [-h, z1]];
    if (e.top === 'arch') return [[-h, e.foot], [h, e.foot], ...Array.from({ length: 33 }, (_, i): Vec2 => { const g = (Math.PI * i) / 32; return [h * Math.cos(g), z1 + rise * Math.sin(g)]; })];
    return rect(-h, e.foot, h, z1);
  };
  const items: WallItem[] = [{
    key: 'sign', name: '', role: 'wall', up: OUT, apart: [0, -24, 0], clear: 'y',
    make: (T) => {
      const { own, wasm } = T, y = -GAP, t = SIGN.deep(), out = T.poly(outline()), inner = own(out.offset(-rim, 'Miter', 4)), ink = lettersOn(e), on = SIGN.up, step = 0.4;
      const bits = [inColour(T, lay(T, out, y, 0, t), e.board), inColour(T, lay(T, own(out.subtract(inner)), y, t - 0.05, t + SIGN.rimUp), e.edge === 'second' ? e.second : ink)];
      const say = (s: string, high: number, x: number, z: number) => own(textShape(wasm, own, s, high).translate([x, z - high / 2])), join = (list: ReturnType<typeof say>[]) => own(wasm.CrossSection.union(list));
      if (heading) {
        const zc = zr + headed / 2 + (rise ? rise * 0.16 : 0), words = say(heading, title, -textWidth(heading, title) / 2, zc);
        if (e.band === 'band') bits.push(inColour(T, lay(T, own(inner.intersect(T.poly(rect(-h, zr, h, top)))), y, t - 0.05, t + step), e.second), inColour(T, lay(T, words, y, t + step - 0.05, t + step + on), e.board));
        else bits.push(inColour(T, lay(T, own(own(inner.offset(0.05, 'Miter', 4)).intersect(T.poly(rect(-h, zr, h, zr + 0.8)))), y, t - 0.05, t + on), e.second), inColour(T, lay(T, words, y, t - 0.05, t + on), e.second));
      }
      // A thin line under every row but the last, clear of the letters over and under it.
      const line = Math.min(0.8, R - size - 0.5);
      if (e.lines === 'thin' && line >= 0.45 && n > 1) bits.push(inColour(T, lay(T, own(own(inner.offset(0.05, 'Miter', 4)).intersect(join(Array.from({ length: n - 1 }, (_, i) => T.poly(rect(-h, zr - (i + 1) * R - line / 2, h, zr - (i + 1) * R + line / 2)))))), y, t - 0.05, t + 0.35), e.second));
      const column = Math.max(0, ...parts.map(([a]) => (a ? textWidth(a, size) : 0))) + size * 0.75, rows = parts.flatMap(([a, b], i) => { const z = zr - (i + 0.5) * R; return [...(a ? [say(a, size, x0, z)] : []), ...(b ? [say(b, size, a ? x0 + column : x0, z)] : [])]; });
      if (rows.length) bits.push(inColour(T, lay(T, join(rows), y, t - 0.05, t + on), ink));
      return own(wasm.Manifold.union(bits));
    },
  }];
  return { items, from: e.at - h - 0.2, to: e.at + h + 0.2, deep: deep + GAP + 0.2, mirrored: false, at: e.at, high: [e.foot, top] };
}
