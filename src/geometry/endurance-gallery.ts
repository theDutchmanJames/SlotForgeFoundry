// A glass gallery along an upper storey of a box building, an extra (extras.ts):
// a room of glass over the boxes of a pit building, on brackets or on posts from
// the table, its front upright or leaning out, its roof flat or sloping. Its
// floor prints upside down with its ribs up, the glazed frames on their backs,
// the roof as it lies.
import { brackets, checkEnds, checkJuts, cutAt, postRow } from './endurance-wall.ts';
import { num, onWallPick, pick, words, type Field } from './extra-fields.ts';
import { LETTERING, fitHeight, textWidth } from './lettering.ts';
import { board, half, halves, rect, thick } from './plain-shapes.ts';
import { accent, coat, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { CrossSection, Manifold, Ring, Vec3 } from '../types.ts';

export const GALLERY_FIELDS: readonly Field[] = [
  onWallPick('front'), pick('storey', 'Along', '2', ['2', 'Storey 2'], ['3', 'Storey 3'], ['4', 'Storey 4']),
  num('at', 'Middle from the left end', 60, 0, 1500), num('width', 'Width', 90, 24, 900), num('reach', 'Reaches out', 26, 10, 70), num('height', 'Height of the glass', 30, 14, 70),
  pick('front', 'The glass', 'lean', ['upright', 'Upright'], ['lean', 'Leaning out']), num('pane', 'Width of a pane', 15, 6, 60), pick('rows', 'Panes over each other', '1', ['1', 'One'], ['2', 'Two'], ['3', 'Three']),
  pick('foot', 'Down at the floor', 'panels', ['glass', 'Glass'], ['panels', 'A band of panels']), pick('ends', 'Its ends', 'glass', ['glass', 'Glass'], ['panels', 'Panels']),
  pick('panes', 'The panes are', 'solid', ['solid', 'Printed'], ['open', 'Open, for clear sheet']), pick('paint', 'Its frames', 'white', ['white', 'White'], ['iron', 'Dark grey'], ['steel', 'Bare metal']),
  pick('roof', 'Its roof', 'flat', ['flat', 'Flat'], ['slope', 'Falls to the front']),
  pick('held', 'Held on', 'brackets', ['brackets', 'Brackets on the wall'], ['posts', 'Posts on the table']), num('apart', 'Posts at most apart', 50, 20, 150), words('text', 'Name along its roof'),
];
export interface GallerySettings {
  wall: Side; storey: string; at: number; width: number; reach: number; height: number; front: string; pane: number; rows: string; foot: string; ends: string; panes: string; paint: string; roof: string; held: string; apart: number; text: string;
}
export const idleGallery = (e: { [key: string]: unknown }) => (e.held === 'posts' ? [] : ['apart']);

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1];
const LEAN = Math.tan((13 * Math.PI) / 180), FALL = Math.tan((7 * Math.PI) / 180);

/** Where a rib or a seam goes: one that the cut between two pieces would slice to a sliver stands whole beside that cut. */
const besideCut = (u: number, wide: number, cuts: readonly (readonly number[])[]) => {
  for (const [c] of cuts.slice(1)) { const less = wide / 2 - Math.abs(u - c) - 0.05; if (less > -0.05 && less < 0.85) return c + (u < c ? -1 : 1) * (wide / 2 + 0.6); }
  return u;
};
/** A glazed frame drawn flat: its outline, bars across it, a bead round each pane, the panes themselves. */
export interface Glazing { outline: CrossSection; bars: Ring[]; /** Panels in place of glass. */ panels?: Ring | null; edge: number; open: boolean; thick: number; paint: Paint }
export function glazed(T: Tools, g: Glazing, a: Vec3, b: Vec3, origin: Vec3, dir: Vec3): Manifold {
  const { own } = T, k = detailScale(), lay = (cs: CrossSection, to: number) => T.sweep(cs, a, b, origin, dir, 0, to), glass = Math.max(0.9, g.thick * 0.45);
  const rim = own(g.outline.subtract(own(g.outline.offset(-g.edge, 'Miter', 3)))), bars = own(own(T.wasm.CrossSection.union([rim, ...g.bars.map((r) => T.poly(r))])).intersect(g.outline));
  const panel = g.panels ? own(T.poly(g.panels).intersect(g.outline)) : null, frame = bars;
  // A bead a little lower round every pane, wherever the pane stays wide enough for it.
  const bead = own(own(frame.offset(0.55 * k, 'Miter', 3)).intersect(g.outline)), hollow = own(g.outline.subtract(bead)), beaded = !hollow.isEmpty();
  const body = [lay(frame, g.thick), ...(beaded ? [lay(bead, g.thick * 0.72)] : []), ...(panel ? [lay(panel, g.thick * 0.72 - 0.3)] : [])];
  const solid = coat(own, T.union(...body), g.paint);
  if (g.open) return solid;
  const pane = panel ? own(g.outline.subtract(panel)) : g.outline;
  return pane.isEmpty() ? solid : own(accent(own, lay(own(pane.offset(-0.02, 'Miter', 3)), glass), 'glass').add(solid));
}

export function galleryPlan(e: GallerySettings, P: WallPlace, name = 'Glass gallery'): WallPlan {
  const k = detailScale(), level = P.levels[Number(e.storey) - 1];
  if (!level) throw Error(name + ' is on storey ' + e.storey + ': the building has ' + P.levels.length + (P.levels.length > 1 ? '.' : '. Add a storey first.'));
  const S = level.floor, h = e.width / 2, D = e.reach, H = e.height, lean = e.front === 'lean' ? LEAN : 0, fall = e.roof === 'slope' ? FALL : 0, tf = thick(2.4, 1.7), tfh = tf * Math.hypot(1, lean), slab = thick(1.8, 1.2), rib = 2.6 * k, zb = S - slab - rib, lid = thick(1.8, 1.4);
  const far = D + lean * H, o = 2.4 * k, lip = 0.7 * k, paint = e.paint as Paint, open = e.panes === 'open';
  /** The underside of its roof, y out from the wall. */
  const under = (y: number) => S + H + fall * (far - y), highest = under(0) + lid / Math.cos(Math.atan(fall)) + 1.2 * k;
  const { span, holes } = wallRoom(P, e.wall, highest, name);
  checkEnds(name, e.at, h + o, span, e.width);
  const mine = holes.map(([a, z0, b, z1]): OnWall => [a - e.at, z0, b - e.at, z1]), all: OnWall = [e.at - h - o, zb, e.at + h + o, highest];
  if (D < tfh + 7 * k) throw Error(name + ' reaches out too little: at least ' + mm(Math.ceil(tfh + 7 * k)) + ' mm here.');
  if (Number(e.storey) === P.levels.length && !P.open) {
    const most = Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.min(level.width + level.depth, Math.max(0, e.at + q * (h + o))), far + o))) - 0.3;
    if (highest > most) throw Error(name + ' reaches past the top of the wall: its glass at most ' + mm(Math.max(0, Math.floor((H - (highest - most)) * 10) / 10)) + ' mm high here.');
  }
  checkJuts(name, P, e.wall, all, 3.4 * k);
  // Windows and doors are wholly behind the glass, or clear of it.
  const te = tf, inner = h - te - 0.3;
  for (const q of mine) {
    if (!meets(q, [-h - o, zb, h + o, highest])) continue;
    if (q[1] < S - 1) { if (q[3] > zb - 0.1) throw Error(name + ' has its floor across the top of a window or a door of the storey below: keep that at least ' + mm(Math.ceil((q[3] - zb + 0.2) * 10) / 10) + ' mm lower.'); continue; }
    if (q[0] < -inner || q[2] > inner) { if (q[0] < h + o && q[2] > -h - o) throw Error(name + ' has an end in front of a window or a door: make it wider, or narrower, or move one of them.'); }
    if (q[3] > under(0) - 0.2) throw Error(name + ' has its roof across a window or a door: make the glass at least ' + mm(Math.ceil(q[3] - under(0) + H + 0.3)) + ' mm high.');
  }

  const items: WallItem[] = [], m = thick(1.7, 1.15), edge = thick(2.4, 1.5), n = Math.max(1, Math.round(e.width / e.pane)), at = Array.from({ length: n + 1 }, (_, j) => -h + (j * e.width) / n), rows = Number(e.rows);
  if (e.width / n - m < 2.5) throw Error(name + ' has its panes too narrow to print: at least ' + mm(Math.ceil(m + 3)) + ' mm wide.');
  const low = e.foot === 'panels' ? Math.min(H * 0.28, 8 * k) : 0;
  const sills = Array.from({ length: rows - 1 }, (_, j) => low + ((j + 1) * (H - low)) / rows);

  // Its floor: a plate with ribs under it, a deeper beam round the edge; upside down on the plate.
  const floors = halves(-h - lip, h + lip, 0.46);
  floors.forEach(([a, b], c) => items.push({
    key: 'floor' + half(floors, c).id, name: ', floor' + half(floors, c).name, role: 'buildingBase', up: [0, 0, -1], apart: [c * 8 - (floors.length - 1) * 4, -16, -8], clear: 'z',
    make: (T) => {
      // The beam at the back is set in from the wall: a band along the wall cuts the plate back, not the beam to a sliver.
      const x0 = -h - lip, x1 = h + lip, y0 = -D - lip, w = thick(2, 1.4), set = 2 * k, count = Math.max(1, Math.round((x1 - x0) / (15 * k))), ribs: Manifold[] = [];
      for (let j = 1; j < count; j++) { const u = besideCut(x0 + (j * (x1 - x0)) / count, w * 0.8, floors); ribs.push(T.box(u - w * 0.4, y0 + 0.2, zb + 0.5 * k, u + w * 0.4, -GAP - 0.2, S - slab + 0.1)); }
      const solid = T.union(T.box(x0, y0, S - slab, x1, -GAP, S), T.box(x0 + 0.4 * k, y0 + 0.4 * k, zb, x1 - 0.4 * k, y0 + 0.4 * k + w, S - slab + 0.1), T.box(x0 + 0.4 * k, -GAP - set - w, zb, x1 - 0.4 * k, -GAP - set, S - slab + 0.1), T.box(x0 + 0.4 * k, y0 + 0.4 * k, zb, x0 + 0.4 * k + w, -GAP, S - slab + 0.1), T.box(x1 - 0.4 * k - w, y0 + 0.4 * k, zb, x1 - 0.4 * k, -GAP, S - slab + 0.1), ...ribs);
      return floors.length > 1 ? T.own(solid.intersect(T.box(a + (c ? 0.05 : -1), -1e3, -1, b - (c < floors.length - 1 ? 0.05 : -1), 1e3, 1e4))) : solid;
    },
  }));

  // The glazed front, in pieces between two panes, each with a post of its own at the joint.
  const cos = 1 / Math.hypot(1, lean), sin = lean * cos, fronts = cutAt(-h, h, at);
  fronts.forEach(([a, b], c) => items.push({
    key: 'glass' + half(fronts, c).id, name: ', glazed front' + half(fronts, c).name, role: 'frame', up: [0, -cos, -sin], apart: [c * 8 - (fronts.length - 1) * 4, -30, 4],
    make: (T) => {
      const x0 = a + (c ? 0.05 : 0), x1 = b - (c < fronts.length - 1 ? 0.05 : 0), v = (z: number) => z / cos, long = v(H), over = 3 * k;
      const bars = [...at.filter((u) => u > x0 + m && u < x1 - m).map((u) => rect(u - m / 2, -over, u + m / 2, long + over)), rect(x0, -over, x1, edge * 1.1), rect(x0, long - edge, x1, long + over), ...sills.map((z) => rect(x0, v(z) - m / 2, x1, v(z) + m / 2)), ...(low ? [rect(x0, v(low) - m / 2, x1, v(low) + m / 2)] : [])];
      const solid = glazed(T, { outline: T.poly(rect(x0, -over, x1, long + over)), bars, panels: low ? rect(x0, -over, x1, v(low)) : null, edge, open, thick: tf, paint }, X, [0, -sin, cos], [0, -D + tfh, S], [0, -cos, -sin]);
      return T.own(T.own(solid.trimByPlane(Z, S + 0.05)).trimByPlane([0, 0, -1], -(S + H - 0.05)));
    },
  }));

  // Its two ends, from the wall to the back of the front.
  for (const d of [-1, 1]) {
    const q = d > 0 ? 2 : 1, front = (z: number) => D + lean * (z - S) - tfh - 0.1, z0 = S + 0.05, zt = (y: number) => under(y) - 0.05, zf = Math.min(zt(front(S + H)), S + H + fall * 3 * k);
    items.push({
      key: 'end-' + q, name: ', ' + (d > 0 ? 'right' : 'left') + ' end', role: 'frame', up: [d, 0, 0], apart: [d * 14, -16, 4], clear: 'x',
      make: (T) => {
        const ring: Ring = [[GAP, z0], [front(z0), z0], [front(zf), zf], [GAP, zt(GAP)]], outline = T.poly(ring), deep = front(z0) - GAP, bays = Math.max(1, Math.round(deep / e.pane)), panels = e.ends === 'panels';
        const lines = Array.from({ length: bays - 1 }, (_, j) => GAP + ((j + 1) * deep) / bays).map((u) => rect(u - m / 2, z0 - 1, u + m / 2, highest));
        return glazed(T, { outline, bars: [...lines, ...[...sills, ...(low ? [low] : [])].map((z) => rect(GAP - 1, S + z - m / 2, far + 1, S + z + m / 2))], panels: panels ? rect(-1, z0 - 1, far + 2, highest + 1) : low ? rect(-1, z0 - 1, far + 2, S + low) : null, edge: edge * 0.9, open: open && !panels, thick: te, paint }, OUT, Z, [d * (h - te), 0, 0], [d, 0, 0]);
      },
    });
  }

  // Its roof: a plate with a raised rim and seams, standing out over the glass.
  const deg = (Math.atan(fall) * 180) / Math.PI, long = (far + o) / Math.cos(Math.atan(fall)), roofs = halves(-h - o, h + o, 0.54);
  roofs.forEach(([a, b], c) => items.push({
    key: 'roof' + half(roofs, c).id, name: ', roof' + half(roofs, c).name, role: 'roof', up: [0, -Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)], apart: [c * 8 - (roofs.length - 1) * 4, -16, 22], clear: 'z',
    make: (T) => {
      const x0 = -h - o, x1 = h + o, rim = thick(1.6, 1.1), seam = thick(1, 0.8), count = Math.max(2, Math.round((x1 - x0) / (12 * k))), up = 0.7 * k, high = lid + 1.1 * k;
      const bits = [T.box(x0, -long, 0, x1, -GAP, lid), T.box(x0, -long, 0, x1, -long + rim, high), T.box(x0, -long, 0, x0 + rim, -GAP, high), T.box(x1 - rim, -long, 0, x1, -GAP, high), ...Array.from({ length: count - 1 }, (_, j) => { const u = besideCut(x0 + ((j + 1) * (x1 - x0)) / count, seam, roofs); return T.box(u - seam / 2, -long + 0.2, 0.2, u + seam / 2, -GAP - 0.2, lid + up); })];
      const whole = T.own(T.own(T.union(...bits).rotate([deg, 0, 0])).translate([0, 0, under(0)]));
      return roofs.length > 1 ? T.own(whole.intersect(T.box(a + (c ? 0.05 : -1), -1e3, -1, b - (c < roofs.length - 1 ? 0.05 : -1), 1e3, 1e4))) : whole;
    },
  }));
  let deep = far + o;
  if (e.text) {
    const wide = Math.min(e.width, 180), size = fitHeight(e.text, wide - 6 * k, Math.min(LETTERING.height[1], 6.5 * k)), w = Math.min(wide, textWidth(e.text, size) + 9 * k) / 2, t = thick(1.6, 1.2), y = -long * Math.cos((deg * Math.PI) / 180) - Math.sin((deg * Math.PI) / 180) * (lid + 1.2 * k) - 0.05 - t, z0 = under(far + o) - 1.4 * k, high = Math.max(size / 0.62, lid + 2.4 * k);
    deep = -y;
    items.push({ key: 'sign', name: ', name board', role: 'wall', up: OUT, apart: [0, -38, 22], make: (T) => board({ ...T, k } as Parameters<typeof board>[0], [-w, z0, w, z0 + high], y, t, e.text, true) });
  }

  const posts = e.held === 'posts';
  let bottom = zb;
  if (posts) {
    const base = P.out(e.wall, false) + GAP, face = -D + 0.4 * k;
    const row = postRow({ x0: -h, x1: h, front: face, foot: 0, top: zb - 0.05, holes: mine, floor: P.levels[0].floor, apart: e.apart, paint, name, high: 'choose brackets on the wall.' });
    if (-face - row.thick < base) throw Error(name + ' has its posts on the base of the building: let it reach out at least ' + mm(Math.ceil((base + row.thick + 0.4 * k) * 10) / 10) + ' mm.');
    items.push(...row.items);
  } else {
    const b = brackets({ x0: -h, x1: h, top: () => zb, reach: D * 0.9, low: P.levels[0].floor + 4 * k, holes: mine.filter((q) => q[1] < S - 1), paint, name, else: 'choose Posts on the table for Held on, or make it wider.' });
    bottom = zb - b.drop;
    items.push(...b.items);
  }
  return { items, from: e.at - h - o - 0.2, to: e.at + h + o + 0.2, deep: deep + 0.3, mirrored: false, at: e.at, high: [bottom, highest] };
}
