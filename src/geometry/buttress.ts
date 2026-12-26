// Buttresses against an outside wall of a box building, an extra (extras.ts): a
// row of piers from the table up the wall, notched over the edge of the base, in
// one stage or two, each with a sloping top. Drawn against a wall along y = 0
// (wall-room.ts), x from the middle of the row. Each prints lying on its side:
// its whole outline is on the plate, so nothing hangs over air.
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { painted, tagged } from './building-texture.ts';
import { half, halves } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Ring, Vec2, Vec3 } from '../types.ts';

export const BUTTRESS_FIELDS: readonly Field[] = [
  onWallPick('right'), pick('count', 'How many', '3', ...Array.from({ length: 10 }, (_, i): [string, string] => [String(i + 1), String(i + 1)])),
  num('at', 'Middle of the row from the left end', 60, 0, 1500), num('spacing', 'Apart, middle to middle', 50, 8, 400),
  num('width', 'Width', 10, 4, 60), num('reach', 'Reaches out', 14, 6, 80), num('height', 'Height above the table', 70, 15, 700),
  pick('stages', 'Shape', '2', ['1', 'Straight, with a sloping top'], ['2', 'In two stages'], ['0', 'Leaning, one long slope']),
  pick('face', 'Face', 'stone', ['stone', 'Courses of stone'], ['brick', 'Courses of brick'], ['plain', 'Smooth']),
  pick('paint', 'Colour', 'wall', ['wall', 'Its own stone or brick'], ['trim', 'Like the trim']),
];
export interface ButtressSettings { wall: Side; count: string; at: number; spacing: number; width: number; reach: number; height: number; stages: string; face: string; paint: string }

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];

/** Where each of a row against a wall stands, from the middle of the row: `w` half its width, `R` how far out it reaches. Throws where there is no room, with where there is. */
export function rowPlaces(e: Pick<ButtressSettings, 'wall' | 'count' | 'at' | 'spacing' | 'height'>, P: WallPlace, name: string, w: number, R: number): number[] {
  const n = Number(e.count), H = e.height, k = detailScale();
  const places = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * e.spacing);
  const { span, holes } = wallRoom(P, e.wall, Math.min(H, P.levels.at(-1)!.eave), name);
  const box = (x: number): OnWall => [x - w, 0, x + w, H];
  const fits = (at: number) => places.every((x) => { const q = box(at + x); return q[0] > span[0] - 0.011 && q[2] < span[1] + 0.011 && !holes.some((h) => meets(q, h, 0.3)); });
  const roof = Math.min(...places.map((x) => P.under(e.wall, e.at + x, R))) - 0.5 * k;
  if (H > roof + 0.01) throw Error(name + ' reach the roof: at most ' + mm(Math.floor(roof)) + ' mm high here.');
  if (!fits(e.at)) {
    const near = Array.from({ length: Math.ceil(span[1] - span[0]) }, (_, j) => Math.floor(span[0] + j)).filter(fits).sort((a, b) => Math.abs(a - e.at) - Math.abs(b - e.at))[0];
    const past = places.some((x) => e.at + x - w < span[0] - 0.011 || e.at + x + w > span[1] + 0.011);
    throw Error(name + (past ? ' reach past the end of the wall' : ' stand across a window or a door') + ': ' + (near === undefined ? 'take fewer, or change how far apart they are.' : 'put the middle of the row at ' + mm(near) + ' mm from the left end.'));
  }
  const columns = P.columns(e.wall);
  if (columns.deep && places.some((x) => columns.at.some((u) => Math.abs(e.at + x - u) < columns.half + w + 0.3))) throw Error(name + ' run into the steel columns outside this wall: move them, or change how far apart they are.');
  return places;
}
/** The buttresses, planned: throws what cannot be, starting with their name. */
export function buttressPlan(e: ButtressSettings, P: WallPlace, name = 'Buttresses'): WallPlan {
  const k = detailScale(), n = Number(e.count), H = e.height, R = e.reach, w = e.width / 2, floor = P.levels[0].floor;
  const foot = P.out(e.wall, false) + GAP, tip = GAP + Math.max(0.8, 1.2 * k), least = foot + Math.max(1.6, 2.5 * k);
  if (R < least) throw Error(name + ' stand on the table in front of the base: they reach out at least ' + mm(Math.ceil(least * 10) / 10) + ' mm.');
  if (n > 1 && e.spacing < e.width + 1) throw Error(name + ' run into each other: at least ' + mm(e.width + 1) + ' mm apart.');
  if (R > 184) throw Error(name + ' reach out too far to fit the plate.');
  // How far the top slopes down from the wall to its front, and where the lower of two stages ends.
  const slope = (deep: number) => Math.min(deep * 1.2, (H - floor) * 0.45), upper = Math.max(least, R * 0.6), middle = floor + (H - floor) * 0.5;
  if (H - floor < 12 * k) throw Error(name + ' are too low: at least ' + mm(Math.ceil(floor + 12 * k)) + ' mm high.');
  const front: Vec2[] = e.stages === '0' ? [[R, 0], [R, Math.min(floor, 3 * k)], [tip, H]]
    : e.stages === '1' || R - upper < 1 ? [[R, 0], [R, H - slope(R)], [tip, H]]
      : [[R, 0], [R, middle - (R - upper) * 1.2], [upper, middle], [upper, Math.max(middle + 1, H - slope(upper))], [tip, H]];
  const ring: Ring = [[foot, 0], ...front, [GAP, H], [GAP, floor + 0.1], [foot, floor + 0.1]];

  const places = rowPlaces(e, P, name, w, R);

  // The courses: joints round the front and both sides, level like those of the wall; V-shaped on the sides, one of which lies on the plate.
  const course = e.face === 'brick' ? Math.max(1.6, 2.6 * k) : 7 * k, deep = Math.min(e.face === 'brick' ? 0.3 : 0.4, w * 0.12), joint = 1.8 * deep, cuts = halves(0, H);
  const items: WallItem[] = places.flatMap((x, i) => cuts.map(([a, b], c): WallItem => ({
    key: String(i + 1) + half(cuts, c).id, name: (n > 1 ? ' ' + (i + 1) : '') + half(cuts, c).name, role: 'wall', up: X, apart: [0, -18, c * 10], clear: 'x',
    make: (T) => {
      const all = T.poly(ring);
      let solid = painted(T.own, T.sweep(all, OUT, Z, O, X, x - w, x + w), e.paint === 'trim' ? 'trim' : undefined);
      if (e.face !== 'plain') {
        const core = T.own(all.offset(-deep, 'Miter', 2)), joints = [], sides = [];
        for (let z = course; z < H - course * 0.6; z += course) {
          for (const d of [-1, 1]) sides.push(T.sweep([[d * (w + 0.1), z - 0.9 * (deep + 0.1)], [d * (w + 0.1), z + 0.9 * (deep + 0.1)], [d * (w - deep), z]], X, Z, [x, 0, 0], OUT, GAP + deep + 0.4, R + 1));
          joints.push(T.sweep([[0, z - joint / 2], [R + 1, z - joint / 2], [R + 1, z + joint / 2], [0, z + joint / 2]], OUT, Z, O, X, x - w - 1, x + w + 1));
        }
        // In front to one depth all the way up; the back, against the wall, stays whole.
        const keep = T.union(T.sweep(core, OUT, Z, O, X, x - w - 1, x + w + 1), T.sweep([[0, -1], [GAP + deep + 0.4, -1], [GAP + deep + 0.4, H + 1], [0, H + 1]], OUT, Z, O, X, x - w - 1, x + w + 1));
        if (joints.length) solid = T.minus(solid, tagged(T.own, T.union(T.minus(T.union(...joints), keep), ...sides), e.face === 'brick' ? 'brick' : 'ashlar', 1));
      }
      if (cuts.length > 1) solid = T.own(solid.intersect(T.sweep([[-1, a + (c ? 0.04 : -1)], [R + 1, a + (c ? 0.04 : -1)], [R + 1, b - (c < cuts.length - 1 ? 0.04 : -1)], [-1, b - (c < cuts.length - 1 ? 0.04 : -1)]], OUT, Z, O, X, x - w - 1, x + w + 1)));
      return solid;
    },
  })));
  return { items, from: e.at + places[0] - w - 0.3, to: e.at + places[n - 1] + w + 0.3, deep: R + 0.5, mirrored: false, at: e.at };
}
