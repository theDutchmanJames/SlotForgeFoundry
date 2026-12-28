// The shape of the table a ground can fill: a rectangle, an L, a U, a T, an
// oval, or an outline of your own. On the plan the front of the table is at
// the bottom.
import { areaOutline } from './ground-edge.ts';
import type { Ring, Vec2 } from '../types.ts';

export const TABLE_SHAPES = Object.freeze([
  ['rect', 'Rectangle'],
  ['l', 'L-shaped'],
  ['u', 'U-shaped'],
  ['t', 'T-shaped'],
  ['oval', 'Oval or round'],
  ['own', 'A shape of your own'],
] as const);
export const TABLE_CORNERS = Object.freeze([
  ['front-left', 'Front left'],
  ['front-right', 'Front right'],
  ['back-left', 'Back left'],
  ['back-right', 'Back right'],
] as const);
export const TABLE_SIDES = Object.freeze([
  ['front', 'The front'],
  ['back', 'The back'],
  ['left', 'The left'],
  ['right', 'The right'],
] as const);
export interface TableSettings {
  tableShape: (typeof TABLE_SHAPES)[number][0];
  /** What is left out of the rectangle: along its side, and into it. A T leaves out two of them. */
  tableCutWide: number;
  tableCutDeep: number;
  /** An L: which corner is left out; a U and a T: at which side. */
  tableCorner: (typeof TABLE_CORNERS)[number][0];
  tableSide: (typeof TABLE_SIDES)[number][0];
  /** Its outer corners rounded. */
  tableRound: number;
}
export const TABLE_DEFAULTS: Readonly<TableSettings> = Object.freeze({ tableShape: 'rect', tableCutWide: 1000, tableCutDeep: 600, tableCorner: 'front-right', tableSide: 'front', tableRound: 0 });
export const TABLE_LISTS = Object.freeze({ tableShape: TABLE_SHAPES, tableCorner: TABLE_CORNERS, tableSide: TABLE_SIDES }) as Readonly<Record<'tableShape' | 'tableCorner' | 'tableSide', readonly (readonly [string, string])[]>>;
export const TABLE_LIMITS = Object.freeze({
  tableCutWide: [20, 9900, 'Left out, along the side', 'mm'],
  tableCutDeep: [20, 9900, 'Left out, into the table', 'mm'],
  tableRound: [0, 2000, 'Round the corners of the table', 'mm'],
} as const);
const LEFT = 50; // of the table beside what is left out, at least

type Sized = TableSettings & { tableWidth: number; tableDepth: number; points: readonly Vec2[]; curved: boolean; corner: number };
/** The table's outline, anticlockwise, its middle at (x, y). Throws where nothing sensible is left of it. */
export function tableOutline(t: Sized, [x, y]: Vec2): Ring {
  if (t.tableShape === 'own') return areaOutline(t.points, t);
  const w = t.tableWidth / 2, d = t.tableDepth / 2;
  if (t.tableShape === 'oval') return Array.from({ length: 144 }, (_, i): Vec2 => [x + w * Math.cos((i * Math.PI) / 72), y + d * Math.sin((i * Math.PI) / 72)]);
  let ring: Vec2[];
  if (t.tableShape === 'rect') ring = [[-w, -d], [w, -d], [w, d], [-w, d]];
  else if (t.tableShape === 'l') {
    const [a, b] = [t.tableCutWide, t.tableCutDeep];
    if (a > 2 * w - LEFT || b > 2 * d - LEFT) throw Error('Less of the table must be left out: at least ' + LEFT + ' mm stays both ways.');
    // Drawn with its front right corner out, then mirrored to the one that is.
    const [fx, fy] = [t.tableCorner.endsWith('left') ? -1 : 1, t.tableCorner.startsWith('back') ? -1 : 1];
    ring = ([[-w, -d], [w - a, -d], [w - a, -d + b], [w, -d + b], [w, d], [-w, d]] as Vec2[]).map(([u, v]): Vec2 => [u * fx, v * fy]);
    if (fx * fy < 0) ring.reverse();
  } else {
    // Drawn with that side in front, then turned round.
    const across = t.tableSide === 'left' || t.tableSide === 'right', [W, D] = across ? [d, w] : [w, d], a = t.tableCutWide, b = t.tableCutDeep, two = t.tableShape === 't' ? 2 : 1;
    if (two * a > 2 * W - LEFT || b > 2 * D - LEFT) throw Error('Less of the table must be left out: at least ' + LEFT + ' mm stays both ways.');
    ring = two > 1 ? [[a - W, -D], [W - a, -D], [W - a, b - D], [W, b - D], [W, D], [-W, D], [-W, b - D], [a - W, b - D]] : [[-W, -D], [-a / 2, -D], [-a / 2, b - D], [a / 2, b - D], [a / 2, -D], [W, -D], [W, D], [-W, D]];
    const turn = { front: ([u, v]: Vec2): Vec2 => [u, v], back: ([u, v]: Vec2): Vec2 => [-u, -v], left: ([u, v]: Vec2): Vec2 => [v, -u], right: ([u, v]: Vec2): Vec2 => [-v, u] }[t.tableSide];
    ring = ring.map(turn);
  }
  return ring.map(([u, v]): Vec2 => [x + u, y + v]);
}
/** The corners to begin a shape of your own with: those of the table as it is, a flowing line through eight for an oval. */
export function tableCorners(t: Sized, outline: readonly Vec2[]): { points: Vec2[]; curved: boolean } {
  const tidy = ([x, y]: Vec2): Vec2 => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  if (t.tableShape === 'oval') return { points: outline.filter((_, i) => i % 18 === 0).map(tidy), curved: true };
  return { points: outline.map(tidy), curved: false };
}
