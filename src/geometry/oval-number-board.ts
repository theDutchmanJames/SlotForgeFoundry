// A scoreboard turned by hand: a painted board of planks with a heading, and
// the user's own numbers on it, every figure a loose plate that hangs on a
// hook or slides into a slot, so that the score can be changed. It stands on
// trestles of its own with a walkway, a railing and a ladder for whoever
// changes it, and a crate of spare figures; or it goes on the wall of any
// building (extras.ts). The board prints on its back, the hooks standing up.
import { painted } from './building-texture.ts';
import { num, onWallPick, pick, words as wordsField, type Field } from './extra-fields.ts';
import { LETTERING, checkText, fitHeight, raisedText, textWidth } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, REAR, X, Y, Z, O, rect, thick } from './plain-shapes.ts';
import { barRing } from './lattice.ts';
import { railingPanel } from './railing-panel.ts';
import { detailScale } from './thickness.ts';
import { GAP, meets, mm, wallRoom, type OnWall, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const PLATE_HOLDS = [['hooks', 'Hang on hooks'], ['slots', 'Slide into slots']] satisfies [string, string][];
const TOPS = [['cap', 'Straight, a weather board over it'], ['peak', 'Pointed'], ['arch', 'Rounded'], ['flat', 'Straight']] as const;
export type NumberBoard = { text: string; numbers: string; more: string; size: number; hold: string; top: string };
export const BOARD_LIMITS = { size: [10, 44] } as const;
const LONGEST = 184;

/** The rows of a text: a comma between two rows, a space between two columns; the figures of a column stand under each other. */
export function boardRows(numbers: string, more = ''): string[] {
  const rows = [...numbers.split(','), ...more.split(',')].map((r) => checkText(r, 'A number').split(' ').filter(Boolean)).filter((r) => r.length), columns = Math.max(0, ...rows.map((r) => r.length));
  const wide = Array.from({ length: columns }, (_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length)));
  return rows.map((r) => wide.map((w, i) => (r[i] ?? '').padStart(w)).join(' '));
}
export type BoardPlan = ReturnType<typeof boardPlan>;
/** Its sizes and where each figure is, x from its middle, z from its foot, its back at y 0. `what`: its name in what it refuses. */
export function boardPlan(s: NumberBoard, what = 'The scoreboard') {
  const k = detailScale(), rows = boardRows(s.numbers, s.more), hooks = s.hold === 'hooks', heading = checkText(s.text, 'The heading');
  if (!rows.length) throw Error(what + ' has no numbers: give it at least one, a comma between two rows.');
  const cols = Math.max(...rows.map((r) => r.length)), play = 0.2, t = Math.max(1, 1.2 * k), rim = Math.max(1.4, 2.4 * k), deep = Math.max(1.8, 2.4 * k);
  const neck = Math.max(0.65, 0.85 * k), head = neck + 0.35, eye = head + 0.2, zone = hooks ? 2 * eye + 2 * Math.max(0.7, 0.8 * k) : 0;
  const ph = s.size, pw = Math.round(ph * 74) / 100, pitch = pw + Math.max(0.6, 0.9 * k), sep = hooks ? Math.max(1.2, 2 * k) : Math.max(1, 1.6 * k) + 2 * (play + 0.95 * (t + play));
  const figure = hooks ? ph - zone - Math.max(0.6, 0.8 * k) : ph - 2 * t - Math.max(1, 1.6 * k);
  if (figure < 3.4) throw Error('Plates this small have no room for a figure: make them at least ' + Math.ceil(3.4 + ph - figure) + ' mm high' + (hooks ? ', or let them slide into slots.' : '.'));
  const inner = cols * pitch + Math.max(1, 1.6 * k), top = heading ? Math.max(5.5, 0.62 * ph + 2 * k) : 0, wide = Math.max(inner + 2 * rim, 12 * k, heading ? textWidth(heading, Math.max(2.8, 4.6 * k)) + 2 * rim + 3.6 * k : 0), foot = rim + (hooks ? Math.max(0.8, 1.4 * k) : 0), rowsHigh = rows.length * ph + (rows.length - 1) * sep, eave = foot + rowsHigh + (hooks ? sep * 0.7 : 0.4) + rim + top + (heading ? 0.6 * k : 0);
  const crown = s.top === 'peak' ? wide * 0.14 : s.top === 'arch' ? wide * 0.12 : 0, high = eave + crown;
  if (wide > LONGEST) throw Error(what + ' would be ' + Math.round(wide) + ' mm wide: at most ' + LONGEST + ' mm. ' + (inner + 2 * rim > LONGEST ? 'Take fewer figures in a row, or smaller plates.' : 'Take a shorter heading.'));
  if (high > LONGEST) throw Error(what + ' would be ' + Math.round(high) + ' mm high: at most ' + LONGEST + ' mm. Take fewer rows, or smaller plates.');
  const letters = heading ? fitHeight(heading, wide - 2 * rim - 3 * k, top * 0.68) : 0;
  const plates = rows.flatMap((r, i) => [...r.padEnd(cols)].flatMap((c, j) => {
    // A slot is filled up to the last figure, or the rest would slide; a hook without a figure stays empty.
    const last = r.trimEnd().length;
    return c === ' ' && (hooks || j >= last) ? [] : [{ c, row: i + 1, at: j + 1, x: -inner / 2 + Math.max(0.5, 0.8 * k) + (j + 0.5) * pitch, z: foot + (rows.length - 1 - i) * (ph + sep) }];
  }));
  // Every figure in one size, the spare ones too: the widest sets it.
  const digit = Math.min(...[...new Set('0123456789' + rows.join('').replaceAll(' ', ''))].map((c) => fitHeight(c, pw - Math.max(1.2, 1.6 * k), figure)));
  return { k, digit, rows, cols, hooks, heading, letters, play, t, rim, deep, neck, head, eye, ph, pw, pitch, sep, figure, inner, wide, foot, rowsHigh, eave, crown, high, top, topShape: s.top, plates, out: deep + Math.max(t + 0.3 + LETTERING.depth, hooks ? t + 1.6 : t + play + 0.7) };
}
/** Ring in x and z, from y to y. */
const upright = (T: Tools, ring: Ring | CrossSection, y0: number, y1: number) => T.sweep(ring, X, Z, O, Y, y0, y1);

/** The board, its foot at z 0, its back at y 0. */
export function makeBoard(T: Tools, p: BoardPlan): Manifold {
  const { k, wide, eave, crown, deep, rim } = p, h = wide / 2, ledge = Math.max(0.8, 1.1 * k), face = -deep;
  const outline: Ring = [[-h, 0], [h, 0], ...(!crown ? ([[h, eave], [-h, eave]] as Vec2[]) : p.topShape === 'peak' ? ([[h, eave], [0, eave + crown], [-h, eave]] as Vec2[]) : Array.from({ length: 33 }, (_, i): Vec2 => [h * Math.cos((Math.PI * i) / 32), eave + crown * Math.sin((Math.PI * i) / 32)]))];
  const whole = T.poly(outline), field = T.own(whole.offset(-rim, 'Miter', 3)), wood = painted(T.own, upright(T, whole, face, 0), 'door');
  // Planks side by side, a joint between each two; none where a hook stands.
  const joints: Manifold[] = [], plank = Math.max(4, 7 * k), n = Math.max(2, Math.round((wide - 2 * rim) / plank));
  const over = p.foot + p.rowsHigh + (p.hooks ? p.sep * 0.7 : 0.4);
  if (p.hooks) for (let i = 1; i < n; i++) { const x = -h + rim + (i * (wide - 2 * rim)) / n; if (p.plates.every((q) => Math.abs(q.x - x) > p.head + 0.6)) joints.push(T.box(x - 0.3, face - 1, 0, x + 0.3, face + 0.45, over)); }
  const parts: Manifold[] = [T.minus(wood, ...joints.map((j) => T.own(j.intersect(upright(T, field, face - 1, 0)))))];
  // A rim all round; of slots the right side is open, to slide the plates in.
  let border = T.own(whole.subtract(field));
  if (!p.hooks) border = T.own(border.subtract(T.poly(rect(h - rim - 0.01, p.foot - 0.01, h + 1, p.foot + p.rowsHigh + 0.01))));
  parts.push(painted(T.own, upright(T, border, face - ledge, face + 0.05), 'trim'));
  // The heading over a strip of its own.
  if (p.heading) {
    parts.push(painted(T.own, T.box(-h + rim / 2, face - ledge * 0.7, over, h - rim / 2, face + 0.05, over + Math.max(0.9, 1.1 * k)), 'trim'));
    parts.push(painted(T.own, T.own(raisedText(T.wasm, T.own, p.heading, p.letters, [0, (over + Math.max(0.9, 1.1 * k) + eave - rim) / 2 + crown * 0.25], -0.05, LETTERING.depth).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, face, 0, 1])), 'trim'));
  }
  if (p.hooks) {
    // A pin with a small head that a plate drops behind.
    const long = p.t + 0.45, hook = T.own(T.poly([[0, -0.3], [p.neck, -0.3], [p.neck, long], [p.head, long + 0.44], [p.head, long + 0.95], [0, long + 0.95]]).revolve(24)), stood = T.own(hook.rotate([90, 0, 0]));
    // One at every place, also where no figure hangs now.
    const x0 = p.plates[0].x - (p.plates[0].at - 1) * p.pitch;
    for (let i = 0; i < p.rows.length; i++) for (let j = 0; j < p.cols; j++) if (p.rows.some((r) => (r[j] ?? ' ') !== ' ')) parts.push(painted(T.own, T.own(stood.translate([x0 + j * p.pitch, face, hookZ(p, p.foot + (p.rows.length - 1 - i) * (p.ph + p.sep))])), 'trim'));
  } else {
    // Rails with an undercut: a plate is wider behind than in front and cannot fall out.
    const w = p.t + p.play, c = 0.95 * w, x0 = -h + rim - 0.05, x1 = h;
    for (let i = 0; i <= p.rows.length; i++) {
      const z = p.foot + i * (p.ph + p.sep), under = i ? z - p.sep + p.play : z - rim * 0.6, above = i < p.rows.length ? z - p.play : z - p.sep + rim * 0.6;
      const ring: Ring = [[0.05, under], [0.05, above], [0, above], ...((i < p.rows.length ? [[-w, above + c]] : [[-w, above]]) as Vec2[]), ...((i ? [[-w, under - c]] : [[-w, under]]) as Vec2[]), [0, under]];
      parts.push(painted(T.own, T.sweep(ring.map(([y, v]): Vec2 => [y + face, v]), Y, Z, O, X, x0, x1), 'trim'));
    }
    // What the plates stop against.
    parts.push(painted(T.own, T.box(x0, face - w, p.foot - 0.1, -p.inner / 2 + 0.1, face + 0.05, p.foot + p.rowsHigh + 0.1), 'trim'));
  }
  return T.union(...parts);
}
/** Where the hook of a plate is whose foot is at z. */
const hookZ = (p: BoardPlan, z: number) => z + p.ph - Math.max(0.7, 0.8 * p.k) - p.eye + (p.eye - p.neck) - 0.04;
/** A plate with a figure, its foot at z 0, its middle at x 0, its back at y 0; blank for a space. */
export function makePlate(T: Tools, p: BoardPlan, c: string): Manifold {
  const { t, ph, pw } = p, h = pw / 2, r = Math.min(0.8, 1 * p.k), gap = p.hooks ? 0 : p.play;
  let body: Manifold;
  if (p.hooks) {
    const cs = T.own(T.own(T.poly(rect(-h, 0, h, ph)).offset(-r, 'Round', 2, 24)).offset(r, 'Round', 2, 24)), eye = T.own(T.wasm.CrossSection.circle(p.eye, 32).translate([0, ph - Math.max(0.7, 0.8 * p.k) - p.eye]));
    body = upright(T, T.own(cs.subtract(eye)), -t, 0);
  } else body = T.sweep([[0, gap * 0.4], [0, ph - gap * 0.4], [-t, ph - gap * 0.4 - t], [-t, gap * 0.4 + t]], Y, Z, O, X, -h, h);
  // White, its figure dark.
  body = painted(T.own, body, 'trim');
  if (c === ' ') return body;
  const size = p.digit, z = p.hooks ? Math.max(0.4, 0.55 * p.k) + p.figure / 2 : ph / 2;
  return T.union(body, painted(T.own, T.own(raisedText(T.wasm, T.own, c, size, [0, z], -0.05, 0.5).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, -t, 0, 1])), 'door'));
}
/** The board and its plates as parts, moved to where they are. */
export function boardParts(p: BoardPlan, at: Vec3, apart = 1): PlainPart[] {
  const to = (T: Tools, m: Manifold, x = 0, y = 0, z = 0) => T.own(m.translate([at[0] + x, at[1] + y, at[2] + z]));
  return [
    { id: 'scoreboard', name: 'Scoreboard', role: 'wall', pose: FRONT, apart: [0, -8 * apart, 0], make: (T) => to(T, makeBoard(T, p)) },
    ...p.plates.map((q): PlainPart => ({
      id: 'digit-' + q.row + '-' + q.at, name: (q.c === ' ' ? 'Blank plate' : 'Plate ' + q.c) + ', row ' + q.row + ' place ' + q.at, role: 'wall', pose: FRONT, apart: [0, -24 * apart, 0],
      make: (T) => to(T, makePlate(T, p, q.c), q.x, -p.deep - (p.hooks ? 0.12 : 0.1), q.z),
    })),
  ];
}

type Board = NumberBoard & { kind: 'numberboard'; legs: number; walkway: boolean; spare: string };
const SPARES = [['none', 'None'], ['one', '0 to 9, one of each'], ['two', '0 to 9, two of each']] as const;
/** What it stands on: sizes from the board's. */
function standing(b: Board) {
  const p = boardPlan(b), k = p.k, post = thick(3.4, 1.8), wide = thick(3, 1.8), H = b.legs + p.eave - 1.5 * k, x = p.wide / 2 - 3 * k - wide / 2, back = Math.max(16 * k, H * 0.34), deck = { top: b.legs - 1.5 * k, thick: thick(2.2, 1.4), deep: 15 * k, rail: 12 * k, bar: thick(1.8, 1.2) };
  const n = b.spare === 'none' ? 0 : b.spare === 'two' ? 20 : 10, each = p.t + 0.5 + 0.35, wall = thick(1.4, 1), crate = { n, each, wall, x0: p.wide / 2 + 5 * k, long: n * each + 0.6 + 2 * wall, deep: p.pw + 1 + 2 * wall, high: p.ph * 0.62 + wall };
  const lean = 0.31, ladder = { thick: thick(1.7, 1.3), wide: 9 * k, lean, run: deck.top * Math.tan(lean) + thick(1.7, 1.3) / Math.cos(lean) + 1 };
  return { p, k, post, wide, H, x, back, deck, crate, ladder };
}
/** One of the two frames: an upright behind the board, a strut to the back, a foot; with a walkway an arm to the front on a knee. */
function trestle(T: Tools, b: Board, s: ReturnType<typeof standing>, x: number): Manifold {
  const { k, post, H, back, deck, wide } = s, y0 = 0.1, y1 = y0 + post, foot = thick(3, 1.8), bar = thick(2.6, 1.6), front = b.walkway ? -deck.deep * 0.55 : -5 * k;
  const bits: Ring[] = [rect(y0, 0, y1, H), rect(front, 0, back, foot), barRing([back - bar * 0.7, foot * 0.6], [y0 + post / 2, H * 0.82], bar), barRing([y0 + post / 2, H * 0.4], [y0 + post / 2 + (back - y1) * 0.56, H * 0.4], bar * 0.8)];
  if (b.walkway) {
    const z1 = deck.top - deck.thick, z0 = z1 - bar;
    bits.push(rect(-deck.deep, z0, y1, z1), barRing([-deck.deep + bar, z0 + bar / 2], [y0 + post / 2, Math.max(foot, z0 - deck.deep * 0.95)], bar * 0.85));
  }
  const cs = T.own(T.wasm.CrossSection.union(bits.map((r) => T.poly(r)))), kept = T.own(cs.intersect(T.poly(rect(-deck.deep - 1, 0, back + 9, H))));
  return T.sweep(kept, Y, Z, O, X, x - wide / 2, x + wide / 2);
}
function ladder(T: Tools, s: ReturnType<typeof standing>): Manifold {
  const { k, deck, ladder: l } = s, sin = Math.sin(l.lean), cos = Math.cos(l.lean), low = -deck.top / cos, up = 7 * k, long = up - low, side = thick(1.7, 1.2), y0 = -deck.deep + 0.6 * k, rung = thick(1.5, 1.1);
  const n = Math.max(2, Math.round(long / (6 * k))), flat = T.union(T.box(0, low, 0, side, up, l.thick), T.box(l.wide - side, low, 0, l.wide, up, l.thick), ...Array.from({ length: n }, (_, i) => low + ((i + 0.6) * long) / n).map((v) => T.box(side - 0.1, v - rung / 2, 0, l.wide - side + 0.1, v + rung / 2, l.thick)));
  // u across is y, v up along its slope, out to the left.
  return T.own(flat.transform([0, 1, 0, 0, sin, 0, cos, 0, -cos, 0, sin, 0, -s.p.wide / 2 - 0.08, y0, deck.top, 1]));
}
function crateOf(T: Tools, s: ReturnType<typeof standing>, y: number): Manifold {
  const c = s.crate, hollow = T.box(c.x0 + c.wall, y + c.wall, c.wall, c.x0 + c.long - c.wall, y + c.deep - c.wall, 999), box = T.box(c.x0, y, 0, c.x0 + c.long, y + c.deep, c.high), lines: Manifold[] = [];
  // Slats: a groove round it between each two.
  for (let i = 1; i < 3; i++) { const z = (i * c.high) / 3, g = 0.3, v0 = 0.4; lines.push(T.sweep([[-g, z - 2 * v0], [g, z], [-g, z + 2 * v0]].map(([a, v]): Vec2 => [y + a, v]), Y, Z, O, X, c.x0 - 1, c.x0 + c.long + 1), T.sweep([[g, z - 2 * v0], [-g, z], [g, z + 2 * v0]].map(([a, v]): Vec2 => [y + c.deep + a, v]), Y, Z, O, X, c.x0 - 1, c.x0 + c.long + 1)); }
  return T.minus(box, hollow, ...lines);
}
export const numberBoard = plainKind<Board>({
  kind: 'numberboard',
  title: 'Scoreboard with number plates',
  hint: 'A scoreboard from before there was electricity: whoever keeps the score walks along it and changes the plates. Write the numbers as they stand on it, a comma between two rows and a space between two columns. Every figure is a loose plate that hangs on a hook or slides into a slot from the right; a crate of spare figures lets you change the score during a race.',
  defaults: { kind: 'numberboard', text: 'LAP LEADERS', numbers: '7 24, 12 24, 3 23, 21 22', more: '', size: 18, hold: 'hooks', top: 'cap', legs: 36, walkway: true, spare: 'one' },
  limits: { size: BOARD_LIMITS.size, legs: [6, 110] },
  fields: [['text', 'Heading'], ['numbers', 'Numbers, a comma between rows'], ['more', 'More rows'], ['size', 'Height of a plate'], ['hold', 'The plates', PLATE_HOLDS], ['top', 'Top of the board', TOPS], ['legs', 'Its foot above the table'], ['walkway', 'A walkway with a railing and a ladder'], ['spare', 'Spare figures in a crate', SPARES]],
  check: (b) => {
    const s = standing(b);
    if (b.walkway && b.legs < 18 * s.k) throw Error('A walkway under the scoreboard needs its foot at least ' + Math.ceil(18 * s.k) + ' mm above the table: raise it, or leave the walkway out.');
    if (s.H > 186) throw Error('The scoreboard would stand ' + Math.round(s.H) + ' mm high: at most 186 mm. Lower it, or take fewer rows.');
  },
  parts: (b) => {
    const s = standing(b), { p, k, x, post, wide, deck } = s, list = boardParts(p, [0, 0, b.legs]);
    for (const [q, side] of [[-1, 'left'], [1, 'right']] as const) list.push({ id: 'trestle-' + side, name: 'Trestle, ' + side, role: 'frame', pose: [q, 0, 0], apart: [q * 14, 6, 0], make: (T) => trestle(T, b, s, q * x) });
    // Between the two, crossed braces where there is height for them.
    const inside = 2 * (x - wide / 2) - 0.2, z0 = thick(3, 1.8) + 1 * k, z1 = b.legs + p.eave * 0.3;
    if (z1 - z0 > 12 * k && inside > 14 * k) list.push({ id: 'brace', name: 'Braces between the trestles', role: 'frame', pose: REAR, apart: [0, 22, 0], make: (T) => T.sweep(T.truss(inside, z1 - z0, { member: thick(2.4, 1.6), brace: thick(1.9, 1.3), bay: 46 * k, tab: [2, 0] }).shape, X, Z, [-inside / 2, 0, z0], Y, 0.4, 0.4 + post * 0.7) });
    if (p.topShape === 'cap') list.push({ id: 'cap', name: 'Weather board', role: 'frame', pose: 'up', apart: [0, 0, 16], make: (T) => { const z = b.legs + p.eave, h = p.wide / 2 + 2 * k; return T.sweep([[-p.deep - 3 * k, z], [1.2 * k, z], [1.2 * k, z + 2.2 * k], [-p.deep - 3 * k, z + Math.max(1, 1.1 * k)]], Y, Z, O, X, -h, h); } });
    if (b.walkway) {
      const h = p.wide / 2, z = deck.top;
      list.push(
        { id: 'deck', name: 'Walkway', role: 'floor', pose: 'up', apart: [0, -10, -8], make: (T) => T.minus(T.box(-h, -deck.deep, z - deck.thick, h, 0.05, z), ...[1, 2, 3].map((i) => { const y = -deck.deep + (i * deck.deep) / 4; return T.box(-h - 1, y - 0.3, z - 0.45, h + 1, y + 0.3, z + 1); })) },
        { id: 'rail', name: 'Railing of the walkway', role: 'frame', pose: FRONT, apart: [0, -30, 0], make: (T) => T.own(railingPanel(T.wasm, T.own, 'bars', { len: p.wide, height: deck.rail + deck.thick + 2 * k, band: deck.thick + 2 * k, thick: deck.bar, post: thick(2, 1.4) }).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, -h, -deck.deep - 0.05 - deck.bar, z - deck.thick - 2 * k, 1])) },
        { id: 'ladder', name: 'Ladder', role: 'frame', pose: [-Math.cos(s.ladder.lean), 0, Math.sin(s.ladder.lean)], apart: [-26, 0, 0], make: (T) => ladder(T, s) },
      );
    }
    if (s.crate.n) {
      const c = s.crate, y = -c.deep;
      list.push({ id: 'crate', name: 'Crate for the spare figures', role: 'frame', pose: 'up', apart: [16, 0, 0], make: (T) => crateOf(T, s, y) });
      for (let i = 0; i < c.n; i++) list.push({
        id: 'digit-spare-' + (i + 1), name: 'Spare plate ' + (i % 10) + (i > 9 ? ', second' : ''), role: 'wall', pose: [1, 0, 0], apart: [16, 0, 26],
        // Standing in the crate one behind the other, its figure towards the right.
        make: (T) => T.own(makePlate(T, p, String(i % 10)).transform([0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, c.x0 + c.wall + 0.45 + i * c.each, y + c.deep / 2, c.wall + 0.05, 1])),
      });
    }
    return list;
  },
  footprint: (b) => {
    const s = standing(b), k = s.k, cap = s.p.topShape === 'cap' ? 2 * k : 0, front = Math.max(5 * k, s.p.out, s.p.topShape === 'cap' ? s.p.deep + 3 * k : 0, b.walkway ? s.deck.deep + s.deck.bar + 0.1 : 0, s.crate.n ? s.crate.deep : 0);
    return [-s.p.wide / 2 - Math.max(cap, b.walkway ? s.ladder.run : 0), -front, s.crate.n ? s.crate.x0 + s.crate.long : s.p.wide / 2 + cap, s.back + 1];
  },
  about: (b, fmt) => { const s = standing(b); return 'A scoreboard ' + fmt(s.p.wide) + ' mm wide and ' + fmt(b.legs + s.p.high) + ' mm high with ' + s.p.rows.length + (s.p.rows.length > 1 ? ' rows' : ' row') + ' of plates ' + fmt(b.size) + ' mm high that ' + (s.p.hooks ? 'hang on hooks' : 'slide into slots') + '.'; },
  steps: (b) => [
    'Glue the two trestles behind the board, their uprights against its back near its ends' + (standing(b).p.wide > 0 ? ', and the braces between them.' : '.'),
    ...(b.top === 'cap' ? ['Glue the weather board on top, its higher side at the back.'] : []),
    ...(b.walkway ? ['Lay the walkway on the arms of the trestles, glue its railing along the front and lean the ladder against its left end.'] : []),
    b.hold === 'hooks' ? 'Hang the plates on their hooks: over the head of the hook, then down behind it. No glue, so that you can change them.' : 'Slide the plates into their rows from the right, the bevelled edges under the rails. No glue, so that you can change them.',
    ...(b.spare !== 'none' ? ['Stand the spare plates in the crate.'] : []),
  ],
  printing: 'The board lies on its back, its hooks or rails up; the plates lie on their backs, their figures up, in a second colour if you have one; trestles, ladder, railing and braces lie flat. No supports.',
});

/** On the wall of any building: its fields in the list of extras. */
export const BOARD_FIELDS: readonly Field[] = [
  onWallPick('front'),
  num('at', 'Its middle from the left end', 60, 0, 1500), num('up', 'Its foot above the floor', 30, 0, 600),
  wordsField('text', 'Heading', 'LEADERS'), wordsField('numbers', 'Numbers, a comma between rows', '7 24, 12 23'),
  num('size', 'Height of a plate', 18, ...BOARD_LIMITS.size), pick('hold', 'The plates', 'hooks', ...PLATE_HOLDS), pick('top', 'Top of the board', 'flat', ['flat', 'Straight'], ['peak', 'Pointed'], ['arch', 'Rounded']),
];
export type BoardOnWall = Omit<NumberBoard, 'more'> & { wall: Side; at: number; up: number };
/** The board on a wall, on two battens that hold it clear of what stands out there: throws what cannot be, starting with its name. */
export function wallBoardPlan(e: BoardOnWall, P: WallPlace, name = 'Number board'): WallPlan {
  const p = boardPlan({ ...e, more: '' }, name), { k } = p, z = P.levels[0].floor + e.up, off = P.relief + GAP + Math.max(1.6, 2.2 * k), h = p.wide / 2, out = off + p.out, edge = 0.5 * k;
  const { span, holes } = wallRoom(P, e.wall, Math.min(z + p.high, P.levels.at(-1)!.eave), name);
  if (p.wide > span[1] - span[0]) throw Error(name + ' is ' + mm(p.wide) + ' mm wide, more than the wall: take fewer figures in a row, or smaller plates.');
  if (e.at - h < span[0] - 0.011 || e.at + h > span[1] + 0.011) throw Error(name + ' reaches past the end of the wall: put its middle at ' + mm(Math.ceil((span[0] + h) * 10) / 10) + ' to ' + mm(Math.floor((span[1] - h) * 10) / 10) + ' mm from the left end.');
  // Under the roof all along its top: a rounded one is nearest to a slope between its corner and its middle.
  const less = (t: number) => p.crown * (1 - (p.topShape === 'arch' ? Math.sqrt(1 - t * t) : 1 - Math.abs(t)));
  const roof = Math.min(...Array.from({ length: 33 }, (_, i) => i / 16 - 1).map((t) => P.under(e.wall, e.at + t * h, out) + less(t))) - edge;
  if (z + p.high > roof + 0.01) throw Error(name + ' reaches the roof: ' + (roof - p.high >= P.levels[0].floor ? 'put its foot at most ' + mm(Math.floor((roof - p.high - P.levels[0].floor) * 10) / 10) + ' mm above the floor.' : 'take fewer rows, or smaller plates.'));
  const box: OnWall = [e.at - h, z, e.at + h, z + p.high];
  if (holes.some((q) => meets(box, q, 0.3))) throw Error(name + ' would cover a window or a door: move one of them, or take smaller plates.');
  const jut = P.juts(e.wall).find((q) => meets(box, q.box, 0.3));
  if (jut) throw Error(name + ' runs into ' + jut.name + ': move one of them.');
  const w = Math.max(1.8, 3 * k), x = h - 0.16 * p.wide;
  const items: WallItem[] = [
    ...boardParts(p, [0, -off, z]).map(({ id, name: called, role, apart, make }): WallItem => ({ key: id, name: id === 'scoreboard' ? '' : ', ' + called.toLowerCase(), role, up: FRONT, apart: [apart[0], apart[1] - 12, apart[2]], make: make as unknown as WallItem['make'] })),
    ...([-1, 1] as const).map((q, i): WallItem => ({ key: 'batten-' + (i + 1), name: ', batten ' + (i + 1), role: 'frame', up: [1, 0, 0], apart: [0, -6, 0], clear: 'x', make: (T) => T.box(q * x - w / 2, -off + 0.05, z + p.eave * 0.08, q * x + w / 2, -GAP, z + p.eave * 0.92) })),
  ];
  return { items, from: e.at - h - 0.3, to: e.at + h + 0.3, deep: out + 0.2, mirrored: false, at: e.at };
}
/** What it takes up of its wall, up from the ground floor. */
export const boardHigh = (e: BoardOnWall) => boardPlan({ ...e, more: '' }).high;
