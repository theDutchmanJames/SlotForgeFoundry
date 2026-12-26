// Timber props that hold up an outside wall of a box building, an extra
// (extras.ts): a row of raking props, each a post against the wall, a sole
// board on the table and one or two struts from the board up to the post.
// Drawn against a wall along y = 0 (wall-room.ts), x from the middle of the
// row. Each is one flat piece that prints lying on its side.
import { rowPlaces } from './buttress.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { tagged } from './building-texture.ts';
import { O, X, Z, rect } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, mm, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Ring, Vec2 } from '../types.ts';

export const SHORE_FIELDS: readonly Field[] = [
  onWallPick('right'), pick('count', 'How many', '2', ...Array.from({ length: 10 }, (_, i): [string, string] => [String(i + 1), String(i + 1)])),
  num('at', 'Middle of the row from the left end', 60, 0, 1500), num('spacing', 'Apart, middle to middle', 45, 6, 400),
  num('height', 'Height above the table', 60, 15, 184), num('reach', 'Reaches out', 34, 10, 140),
  pick('struts', 'Struts', '2', ['1', 'One, to the top'], ['2', 'Two, to the top and half way']),
  pick('made', 'Made of', 'timber', ['timber', 'Timber'], ['steel', 'Steel']),
];
export interface ShoreSettings { wall: Side; count: string; at: number; spacing: number; height: number; reach: number; struts: string; made: string }

/** The props, planned: throws what cannot be, starting with their name. */
export function shorePlan(e: ShoreSettings, P: WallPlace, name = 'Timber props'): WallPlan {
  const k = detailScale(), H = e.height, R = e.reach, n = Number(e.count), b = Math.max(1.5, 2.4 * k), w = Math.max(1.8, 3 * k) / 2, floor = P.levels[0].floor;
  // The post stands clear of the base, against what stands out furthest on the wall; the sole board in front of the base.
  const at = P.relief + GAP, foot = P.out(e.wall, false) + GAP, least = Math.max(at, foot) + 2 * b + 5 * k;
  if (R < least) throw Error(name + ' stand on the table in front of the base: they reach out at least ' + mm(Math.ceil(least * 10) / 10) + ' mm.');
  if (R > 184 || H > 184) throw Error(name + ' are too large for the plate: at most 184 mm high and out.');
  if (n > 1 && e.spacing < 2 * w + 1) throw Error(name + ' run into each other: at least ' + mm(Math.ceil((2 * w + 1) * 10) / 10) + ' mm apart.');
  if (H < floor + 6 * b) throw Error(name + ' are too low: at least ' + mm(Math.ceil(floor + 6 * b)) + ' mm high.');
  const places = rowPlaces(e, P, name, w, R);
  const bar = (p: Vec2, q: Vec2): Ring => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (-(q[1] - p[1]) / l) * (b / 2), nz = ((q[0] - p[0]) / l) * (b / 2); return [[p[0] - nx, p[1] - nz], [q[0] - nx, q[1] - nz], [q[0] + nx, q[1] + nz], [p[0] + nx, p[1] + nz]]; };
  const items: WallItem[] = places.map((x, i): WallItem => ({
    key: String(i + 1), name: n > 1 ? ' ' + (i + 1) : '', role: 'frame', up: X, apart: [0, -18, 0],
    make: (T) => {
      const sole = Math.max(1.2, 1.8 * k), head: Vec2 = [at + b / 2, H - 1.6 * b], toe: Vec2 = [R - 1.4 * b, sole * 0.6];
      const struts = [bar(toe, head), ...(e.struts === '2' ? [bar([toe[0] - Math.min(1.6 * b, (toe[0] - foot) * 0.3), toe[1]], [head[0], floor + 0.2 + (head[1] - floor) * 0.42])] : [])];
      // A block on the sole board holds their feet.
      const shape = T.own(T.wasm.CrossSection.union([rect(at, floor + 0.2, at + b, H), rect(foot, 0, R, sole), rect(R - 0.8 * b, 0, R, sole + b * 0.8), ...struts].map(T.poly)));
      const inside = T.own(shape.intersect(T.poly(rect(at, 0, R, H))));
      return tagged(T.own, T.sweep(inside, OUT, Z, O, X, x - w, x + w), e.made === 'steel' ? 'galvanised' : 'wood', 0, 'prop');
    },
  }));
  return { items, from: e.at + places[0] - w - 0.3, to: e.at + places[n - 1] + w + 0.3, deep: R + 0.5, mirrored: false, at: e.at };
}
