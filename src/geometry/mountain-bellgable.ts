// A bell gable, an add-on (extras.ts): a slab of wall that rises over the roof
// with one, two or three arched openings, a bell hanging in each, as on a
// chapel in the mountains. It is glued to a wall whose roof does not reach out
// and prints flat on its back, bells and all.
import { WALL_TEXTURES } from './building-texture.ts';
import { checkEnds, checkJuts } from './endurance-wall.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { standing, onWalls } from './mountain-wood.ts';
import { rect, thick } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { dressWalls } from './wall-finish.ts';
import { GAP, OUT, meets, mm, type OnWall, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Ring, Vec2 } from '../types.ts';

export const BELL_GABLE_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 40, 0, 1500), num('width', 'Width', 34, 10, 180), num('rise', 'Rises above the roof', 34, 8, 150), num('foot', 'Comes down the wall', 14, 3, 150),
  pick('bells', 'Bells', '1', ['1', 'One'], ['2', 'Two, side by side'], ['3', 'Three, one on top'], ['0', 'None, a plain gable']), pick('top', 'Its top', 'curved', ['pointed', 'Pointed'], ['curved', 'Curved'], ['stepped', 'Stepped'], ['flat', 'Flat']),
  pick('finial', 'On top', 'cross', ['cross', 'A cross'], ['ball', 'A ball'], ['none', 'Nothing']), pick('metal', 'Bells of', 'gold', ['gold', 'Bronze'], ['black', 'Black iron']),
  pick('walls', 'Built of', 'plain', ...WALL_TEXTURES.map(([a, b]): [string, string] => [a, b])),
];
export interface BellGableSettings { wall: Side; at: number; width: number; rise: number; foot: number; bells: string; top: string; finial: string; metal: string; walls: string }
export const idleBellGable = (e: { [key: string]: unknown }) => (e.bells === '0' ? ['metal'] : []);

/** The top of the slab over its shoulders, from left to right, v from the shoulders up. */
function topLine(kind: string, h: number, rise: number): Vec2[] {
  if (kind === 'pointed') return [[-h, 0], [0, rise], [h, 0]];
  if (kind === 'flat') return [[-h, rise], [h, rise]];
  if (kind === 'stepped') return [[-h, 0], [-h, rise * 0.34], [-h * 0.66, rise * 0.34], [-h * 0.66, rise * 0.67], [-h * 0.33, rise * 0.67], [-h * 0.33, rise], [h * 0.33, rise], [h * 0.33, rise * 0.67], [h * 0.66, rise * 0.67], [h * 0.66, rise * 0.34], [h, rise * 0.34], [h, 0]];
  // A shoulder that sweeps in, then a round head.
  const r = h * 0.5, y = Math.max(0, rise - r), left: Vec2[] = Array.from({ length: 9 }, (_, j) => { const a = (j / 8) * (Math.PI / 2); return [-h + (h - r) * Math.sin(a), y * (1 - Math.cos(a))]; }), head: Vec2[] = Array.from({ length: 23 }, (_, j) => { const a = Math.PI * (1 - (j + 1) / 24); return [r * Math.cos(a), y + (rise - y) * Math.sin(a)]; });
  return [...left, ...head, ...left.map(([u, v]): Vec2 => [-u, v]).reverse()];
}

export function bellGablePlan(e: BellGableSettings, P: WallPlace, name = 'Bell gable'): WallPlan {
  const k = detailScale(), top = P.levels.at(-1)!, h = e.width / 2, side = e.wall === 'front' || e.wall === 'back', long = side ? top.width : top.depth, t = thick(4, 2.2), out = Math.max(0.5, 0.8 * k);
  const plane = (l: typeof top) => ({ front: l.oy, back: -(l.oy + l.depth), left: l.ox, right: -(l.ox + l.width) })[e.wall], start = (l: typeof top) => ({ front: l.ox, back: -(l.ox + l.width), left: -(l.oy + l.depth), right: l.oy })[e.wall], dx = start(top) - start(P.levels[0]), dy = plane(top) - plane(P.levels[0]);
  if (P.over(e.wall) > 0.01) throw Error(name + ' stands where the roof reaches out over the ' + e.wall + ' wall: set the overhang there to 0.');
  if (P.gutter(e.wall)) throw Error(name + ' stands where the gutter over the ' + e.wall + ' wall is: take the gutters off, or choose another wall.');
  if (P.rail) throw Error(name + ' stands where the railing round the roof is: take that off first.');
  if (top.lean) throw Error(name + ' needs a top storey with upright walls.');
  if (P.columns(e.wall).deep) throw Error(name + ' cannot go on a wall with steel columns outside: take those off, or choose another wall.');
  checkEnds(name, e.at, h, [0, long], e.width);
  const edges = Array.from({ length: 13 }, (_, j) => (P.open ? top.eave : P.edge(e.wall, Math.min(long - 0.01, Math.max(0.01, e.at - h + (j * e.width) / 12))))), high = Math.max(...edges), z0 = Math.min(...edges) - e.foot, z1 = high + e.rise;
  if (z0 < top.floor + k) throw Error(name + ' comes down past the top storey: at most ' + mm(Math.floor((Math.min(...edges) - top.floor - k) * 10) / 10) + ' mm down the wall.');
  if (z1 - z0 + (e.finial === 'none' ? 0 : 12 * k) > 188) throw Error(name + ' is too tall to print in one piece: let it rise less, or make it narrower.');
  const holes = P.holes(e.wall, P.levels.length - 1), box: OnWall = [e.at - h, z0, e.at + h, z1], hit = holes.filter((q) => meets(q, box, 0.3));
  if (hit.length) { const most = Math.floor((Math.min(...edges) - Math.max(...hit.map((q) => q[3])) - 0.4) * 10) / 10; throw Error(name + ' covers a window: ' + (most >= 3 * k ? 'let it come down the wall at most ' + mm(most) + ' mm.' : 'move one of them.')); }
  checkJuts(name, P, e.wall, [box[0] + dx, box[1], box[2] + dx, box[3]], Math.max(P.relief, 0.1) + 0.2);
  // Its openings keep clear of the roof behind it.
  const n = Number(e.bells), low = high + 1.5 * k, room = z1 - low, headShare = e.top === 'flat' ? 0.1 : 0.42, headRise = Math.min(room * headShare, h * (e.top === 'curved' ? 0.9 : 0.8)), shoulder = z1 - headRise, pier = Math.max(1.8, 2.6 * k), cap = Math.max(1.2, 1.8 * k);
  const cells: { x: number; z: number; w: number; h: number }[] = [];
  if (n) {
    const rows = n === 3 ? 2 : 1, roomHigh = (e.top === 'flat' ? z1 - cap : n === 3 ? z1 - headRise * 0.25 : shoulder + headRise * 0.35) - pier * 0.6 - low, each = (roomHigh - (rows - 1) * pier) / rows, across = n === 1 ? 1 : 2, w = Math.min((e.width - (across + 1) * pier) / across, each * 0.62, 26 * k);
    if (w < 4.6 * k + 1.2 || each < 7 * k + 1.5) throw Error(name + ' has no room for its bells: let it rise ' + mm(Math.ceil(e.rise * 1.25)) + ' mm or more above the roof, make it wider, or take fewer bells.');
    for (let j = 0; j < across; j++) cells.push({ x: (j - (across - 1) / 2) * (w + pier), z: low, w, h: each });
    if (n === 3) cells.push({ x: 0, z: low + each + pier, w, h: each });
  }
  const outline: Ring = [[-h, z0], [h, z0], ...topLine(e.top, h, headRise).map(([u, v]): Vec2 => [u, shoulder + v]).reverse()].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-6) as Ring;
  const arch = (c: { x: number; z: number; w: number; h: number }, by = 0): Ring => { const r = c.w / 2 + by, spring = c.z + c.h - c.w / 2; return [[c.x - r, c.z - by], [c.x + r, c.z - by], ...Array.from({ length: 19 }, (_, j): Vec2 => { const a = (j * Math.PI) / 18; return [c.x + r * Math.cos(a), spring + r * Math.sin(a)]; })]; };
  // A shape near the top of an opening that would come out of the slab is refused by its room above.
  const items: WallItem[] = [{
    key: 'gable', name: '', role: 'wall', up: OUT, apart: [0, -26, 12], clear: 'y',
    make: (T) => {
      const { CrossSection } = T.wasm, face = T.poly(outline), open = cells.map((c) => T.poly(arch(c))), whole = open.length ? T.own(face.subtract(T.own(CrossSection.union(open)))) : face;
      const slab = standing(T, whole, GAP, t), keep = [...cells.map((c) => ({ poly: arch(c, 1.6 * k).map(([u, v]): Vec2 => [u + h, v]) }))];
      const bits = [e.walls === 'plain' ? slab : dressWalls(T, slab, e.walls, { thick: t, wear: 0 }, [{ id: 'front', a: [-h, -GAP - t], dir: [1, 0], inward: [0, 1], length: e.width, z: [z0, z1], keep }])];
      // A moulding along the top, bands at the shoulders and the foot, and a ring round each opening.
      const inside = T.own(face.offset(-cap, 'Miter', 3)), rim = T.own(T.own(face.subtract(inside)).intersect(T.poly(rect(-h - 1, shoulder - cap, h + 1, z1 + 1)))), sill = T.poly(rect(-h, low - 1.5 * k - cap * 0.9, h, low - 1.5 * k)), foot = T.poly(rect(-h, z0, h, z0 + cap));
      const rings = cells.map((c, i) => T.own(T.own(T.poly(arch(c, 1.2 * k)).subtract(open[i])).intersect(face))), trim = T.own(T.own(CrossSection.union([rim, sill, foot, ...rings])).subtract(open.length ? T.own(CrossSection.union(open)) : T.poly(rect(1e3, 0, 1e3 + 1, 1))));
      bits.push(onWalls(T, standing(T, trim, GAP, t + out), 'trim'));
      if (e.finial !== 'none') {
        const a = Math.max(1.5, 1.8 * k), f = Math.min(t, thick(2.4, 1.6)), s = [T.poly(rect(-a * 1.3, z1 - cap, a * 1.3, z1 + 1.4 * k))];
        if (e.finial === 'cross') s.push(T.poly(rect(-a / 2, z1, a / 2, z1 + 11 * k)), T.poly(rect(-3.4 * k, z1 + 6.6 * k - a / 2, 3.4 * k, z1 + 6.6 * k + a / 2)));
        else s.push(T.own(T.own(CrossSection.circle(2.6 * k, 32)).translate([0, z1 + 3.2 * k])));
        bits.push(onWalls(T, standing(T, T.own(CrossSection.union(s)), GAP, f), e.finial === 'cross' ? 'black' : 'trim'));
      }
      for (const c of cells) {
        // Half a bell, flat at the back, on a yoke across the head of its opening.
        const spring = c.z + c.h - c.w / 2, yoke = Math.max(1.4, 1.8 * k), r = c.w * 0.36, zt = spring + yoke / 2, hb = Math.min(c.h - c.w / 2 - 1.2 * k, r * 2.1), line: Ring = [[0, -0.4], [r * 0.34, -0.4], [r * 0.5, hb * 0.12], [r * 0.58, hb * 0.4], [r * 0.72, hb * 0.72], [r, hb * 0.94], [r, hb], [0, hb]].map(([u, v]): Vec2 => [u, zt - yoke * 0.5 - v]);
        const bell = T.own(T.own(T.own(T.poly([...line].reverse()).revolve(40)).translate([c.x, -GAP, 0])).trimByPlane([0, -1, 0], GAP));
        const cut = T.own(bell.trimByPlane([0, 1, 0], -(GAP + t + out)));
        bits.push(onWalls(T, T.box(c.x - c.w / 2 - 0.3, -GAP - Math.min(t, yoke * 1.4), zt - yoke / 2, c.x + c.w / 2 + 0.3, -GAP, zt + yoke / 2), 'barrel'), onWalls(T, cut, e.metal));
      }
      return T.own(T.union(...bits).translate([0, dy, 0]));
    },
  }];
  return { items, from: e.at + dx - h - 0.2, to: e.at + dx + h + 0.2, deep: GAP + t + out + 0.2 - dy, mirrored: false, at: e.at + dx, high: [z0, z1 + (e.finial === 'none' ? 0 : 12 * k)] };
}
