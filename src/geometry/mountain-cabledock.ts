// The platform where a cable car comes in, an add-on (extras.ts): a floor with
// a notch the cabin hangs in, steel arms over it from the wall, on them the
// frame the cable runs over with its great wheel, and the cabin itself, fixed
// to that frame by its hanger. Every part prints flat or standing as it is.
import { brackets, checkEnds, checkJuts } from './endurance-wall.ts';
import { num, onWallPick, pick, railingChoices, words, type Field } from './extra-fields.ts';
import { barRing } from './lattice.ts';
import { LETTERING, fitHeight, raisedText } from './lettering.ts';
import { cloth, dyed } from './paddock-awning.ts';
import { circleOf } from './tall-shapes.ts';
import { rect, thick } from './plain-shapes.ts';
import { railingPanel, type RailingStyle } from './railing-panel.ts';
import { coat, gusset, section, sheet, steelSheet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
const CABINS: [string, string][] = [['red', 'Red'], ['yellow', 'Yellow'], ['blue', 'Blue'], ['green', 'Green'], ['orange', 'Orange'], ['white', 'White']];
export const CABLE_DOCK_FIELDS: readonly Field[] = [
  onWallPick('right'), pick('storey', 'At storey', '2', ...[1, 2, 3, 4, 5, 6].map((n): [string, string] => [String(n), String(n)])), num('at', 'Middle from the left end', 50, 0, 1500), num('width', 'Width of the platform', 100, 36, 185), num('reach', 'Reaches out', 64, 24, 120),
  num('high', 'Height of the arms over it', 58, 30, 120), pick('cabin', 'Cabin', 'red', ['none', 'None'], ...CABINS), words('text', 'Number on the cabin', '1'), pick('railing', 'Railing', 'bars', ...railingChoices), pick('paint', 'Steel', 'green', ['steel', 'Bare metal'], ['iron', 'Dark grey'], ['green', 'Green'], ['white', 'White'], ['yellow', 'Yellow']),
];
export interface CableDockSettings { wall: Side; storey: string; at: number; width: number; reach: number; high: number; cabin: string; text: string; railing: string; paint: string }
export const idleCableDock = (e: { [key: string]: unknown }) => (e.cabin === 'none' ? ['text'] : []);

/** What the cabin measures: across the cable, along it, and up. */
const cabinSize = () => { const k = detailScale(); return { w: 30 * k, l: 40 * k, h: 34 * k, play: 1.6 * k + 0.3 }; };

export function cableDockPlan(e: CableDockSettings, P: WallPlace, name = 'Cable car platform'): WallPlan {
  const k = detailScale(), s = P.levels[Number(e.storey) - 1], C = cabinSize(), h = e.width / 2, D = e.reach, slab = thick(2.4, 1.6), paint = e.paint as Paint, notch = C.w / 2 + C.play, deepNotch = Math.min(D * 0.6, C.l * 0.62), tr = thick(1.8, 1.3), rh = 20 * k;
  if (!s) throw Error(name + ' is on storey ' + e.storey + ': the building has ' + P.levels.length + '.');
  const F = s.floor - 0.3, z0 = F - slab;
  if (h < notch + 9 * k) throw Error(name + ' is too narrow for the notch the cabin hangs in: at least ' + mm(Math.ceil(2 * (notch + 9 * k))) + ' mm wide.');
  if (Math.max(e.width, D) > 188) throw Error(name + ' is too large for the plate: make it at most 188 mm wide and as far out.');
  if (D - deepNotch < 8 * k) throw Error(name + ' leaves no floor behind the cabin: let it reach out at least ' + mm(Math.ceil(deepNotch + 8 * k)) + ' mm.');
  if (z0 < 6 * k + 2) throw Error(name + ' has no room under it for its cabin: put it on a higher storey.');
  const { span, holes } = wallRoom(P, e.wall, F + 2, name), top = F + e.high, zc = F + 1 * k, roof = zc + C.h, frame = thick(2.6, 1.8);
  checkEnds(name, e.at, h, span, e.width);
  // The arms go up the wall past the floor above, if that stands flush.
  const upper = wallRoom(P, e.wall, top, name).holes.map(([a, b, c, d]): OnWall => [a - e.at, b, c - e.at, d]), mine = holes.map(([a, b, c, d]): OnWall => [a - e.at, b, c - e.at, d]);
  if (top - roof < 9 * k) throw Error(name + ' has its arms too low over the cabin: at least ' + mm(Math.ceil(C.h + 10 * k)) + ' mm.');
  const last = P.levels.at(-1)!, eave = P.open ? last.eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * h), D + C.l))), wheel = Math.min(notch + 7 * k, h - 2 * k), most = eave - frame - 5 * k;
  if (top > most) throw Error(name + ' reaches up into the roof: its arms at most ' + mm(Math.floor((most - F) * 10) / 10) + ' mm over the floor, or make the storey higher.');
  if (mine.some((q) => meets(q, [-h, z0, h, F - 0.2], 0.1))) throw Error(name + ' has its floor across a window or a door: make the ones of the storey below lower, or make it narrower.');
  if (P.columns(e.wall).deep) throw Error(name + ' cannot go on a wall with steel columns outside: take those off, or choose another wall.');
  const items: WallItem[] = [], yn = -(D - deepNotch), yc0 = yn - C.play, yc = yc0 - C.l / 2, Df = -yc + C.l * 0.32, ta = thick(2.6, 1.6);
  const plate = (y1: number): Ring => [[-h, y1], [-h, -D], [-notch, -D], [-notch, yn], [notch, yn], [notch, -D], [h, -D], [h, y1]];
  items.push({
    key: 'floor', name: ', floor', role: 'floor', up: Z, apart: [0, -10, 0], clear: 'z',
    make: (T) => {
      const slabs = T.sweep(plate(-GAP), X, [0, 1, 0], O, Z, z0, F), edge = 2.2 * k, warn = T.poly([[-notch - edge, -D], [-notch, -D], [-notch, yn], [notch, yn], [notch, -D], [notch + edge, -D], [notch + edge, yn + edge], [-notch - edge, yn + edge]]);
      const n = Math.max(2, Math.round((D * 0.9) / (4 * k))), grooves = Array.from({ length: n - 1 }, (_, j) => T.box(-h - 1, -D + ((j + 1) * D) / n - 0.25, F - 0.4, h + 1, -D + ((j + 1) * D) / n + 0.25, F + 1)), body = cloth(T, T.minus(slabs, ...grooves), 'concrete'), strip = T.sweep(warn, X, [0, 1, 0], O, Z, F - 0.5, F);
      // A yellow edge along the notch.
      return T.union(T.minus(body, strip), dyed(T, strip, 'yellow'));
    },
  });
  // Its railings: beside the notch and round both ends.
  const rail = (T: Parameters<WallItem['make']>[0], len: number) => coat(T.own, railingPanel(T.wasm, T.own, e.railing as RailingStyle, { len, height: rh, band: Math.max(1.2, 1.8 * k), thick: tr, post: Math.max(2.4, 2.8 * k) }), paint);
  for (const d of [-1, 1] as const) {
    const a = d < 0 ? -h : notch + 0.4, b = d < 0 ? -notch - 0.4 : h, len = D - tr - 0.1 - Math.max(GAP, P.relief + GAP);
    items.push({ key: d < 0 ? 'railing-1' : 'railing-2', name: ', railing ' + (d < 0 ? 'left' : 'right') + ' of the cabin', role: 'frame', up: OUT, apart: [d * 6, -22, 8], make: (T) => T.own(rail(T, b - a).transform([-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, b, -D, F + 0.05, 1])) });
    items.push({ key: d < 0 ? 'end-1' : 'end-2', name: ', ' + (d < 0 ? 'left' : 'right') + ' end', role: 'frame', up: [d, 0, 0], apart: [d * 18, -10, 8], clear: 'x', make: (T) => { const y0 = -D + tr + 0.05; return T.own(d < 0 ? rail(T, len).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, -h, y0, F + 0.05, 1]) : rail(T, len).transform([0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, h, y0 + len, F + 0.05, 1])); } });
  }
  // Two arms from the wall, clear of the railings: a flat girder each, held by a strut.
  const xa = notch + 3.2 * k + ta / 2, strut = Math.min(e.high - rh - 4 * k, 22 * k);
  if (upper.some((q) => [-1, 1].some((d) => meets(q, [d * xa - ta / 2 - 0.4, top - strut, d * xa + ta / 2 + 0.4, top + 0.2])))) throw Error(name + ' has its arms in front of a window: move it, or change the height of the arms.');
  for (const d of [-1, 1] as const) items.push({
    key: d < 0 ? 'arm-1' : 'arm-2', name: ', arm ' + (d < 0 ? 1 : 2), role: 'frame', up: [1, 0, 0], apart: [d * 10, -12, 20], clear: 'x',
    make: (T) => {
      const m = thick(3, 1.8), g = sheet(), edge = thick(0.9, 0.8), foot = top - strut, bar = thick(1.9, 1.2), low = top - Math.min(6 * k, strut * 0.4);
      section(g, [GAP - 1, top - m / 2], [Df, top - m / 2], m, edge);
      g.full.push(rect(GAP, foot, GAP + m, top - 0.1), barRing([GAP + m * 0.6, foot + m * 0.5], [Df * 0.72, top - m * 0.7], bar * 1.3), barRing([Df * 0.72, top - m], [Df * 0.36, foot + (top - foot) * 0.36 + m * 0.3], bar));
      gusset(g, [GAP + m - 0.05, top - m + 0.05], 1, -1, strut * 0.26);
      g.plates.push(rect(Df * 0.72 - 2.4 * k, low, Df * 0.72 + 2.4 * k, top - 0.1));
      const solid = steelSheet(T, g, ta, OUT, Z, [d * xa - ta / 2, 0, 0], X, { within: [GAP, foot, Df, top], paint });
      return T.own(solid.simplify(2e-3));
    },
  });
  // The frame on them that the cable runs over, and the wheel on that.
  const xf = xa + ta / 2 + 1.2 * k, mid = thick(3.4, 2.2), beam = thick(2.6, 1.7), yw = -Math.min(Df - wheel * 0.55, Math.max(wheel + 3 * k + GAP + P.relief, Df * 0.5));
  items.push({
    key: 'frame', name: ', frame over the arms', role: 'frame', up: Z, apart: [0, -10, 34], clear: 'z',
    make: (T) => {
      const y1 = -GAP - 1.5 * k, y0 = -Df, bar = (a: Vec2, b: Vec2, w: number) => T.poly(barRing(a, b, w)), n = Math.max(2, Math.round((y1 - y0) / (xf * 0.9))), sy = (y1 - y0) / n, shapes = [T.own(T.poly(rect(-xf, y0, xf, y1)).subtract(T.poly(rect(-xf + beam, y0 + beam, xf - beam, y1 - beam)))), T.poly(rect(-mid / 2, y0, mid / 2, y1)), T.poly(circleOf([0, yw], 5 * k, 32)), T.poly(rect(-xf, yc - 3 * k, xf, yc + 3 * k))];
      for (let j = 0; j < n; j++) for (const d of [-1, 1]) { const a = y0 + j * sy, b = a + sy; shapes.push(bar([d * mid * 0.4, j % 2 ? a : b], [d * (xf - beam * 0.6), j % 2 ? b : a], Math.max(1.2, beam * 0.7))); }
      const all = T.own(T.own(T.wasm.CrossSection.union(shapes)).intersect(T.poly(rect(-xf, y0, xf, y1))));
      return coat(T.own, T.sweep(all, X, [0, 1, 0], O, Z, top + 0.05, top + 0.05 + frame), paint);
    },
  });
  const rw = Math.min(wheel, Df * 0.42);
  items.push({
    key: 'wheel', name: ', wheel', role: 'frame', up: Z, apart: [0, -10, 48],
    make: (T) => {
      const z = top + frame + 0.1, w = thick(3, 1.8), g = 0.6 * k, c: Vec2 = [0, yw], ring = (r: number) => T.poly(circleOf(c, r, 64)), up = (cs: ReturnType<typeof ring>, a: number, b: number) => T.sweep(cs, X, [0, 1, 0], O, Z, a, b), rim = Math.max(1.8, 2.6 * k);
      const spokes = Array.from({ length: 6 }, (_, j) => { const a = (j * Math.PI) / 3; return T.poly(barRing([0, yw], [(rw - rim * 0.6) * Math.cos(a), yw + (rw - rim * 0.6) * Math.sin(a)], Math.max(1.3, 1.8 * k))); });
      // The groove for the cable runs round its rim, its upper side sloped.
      const body = T.union(up(T.own(ring(rw).subtract(ring(rw - rim))), z, z + w), up(T.own(T.wasm.CrossSection.union(spokes)), z, z + w * 0.6), up(ring(2.6 * k), z, z + w + 1.2 * k)), cutter = T.own(T.own(T.poly([[rw - g, z + w * 0.42], [rw + 1, z + w * 0.42], [rw + 1, z + w * 0.42 + g + 1.2], [rw, z + w * 0.42 + g * 1.1]]).revolve(64)).translate([0, yw, 0]));
      return coat(T.own, T.minus(body, cutter), 'iron');
    },
  });
  if (e.cabin !== 'none') items.push({
    key: 'cabin', name: ', cabin', role: 'frame', up: Z, apart: [0, -44, 6],
    make: (T) => {
      const hull = (pts: Vec3[]) => T.own(T.wasm.Manifold.hull(pts)), c = 3.4 * k, W = C.w / 2, L = C.l / 2, corner = (w: number, l: number, cc: number): Vec2[] => [[-w + cc, -l], [w - cc, -l], [w, -l + cc], [w, l - cc], [w - cc, l], [-w + cc, l], [-w, l - cc], [-w, -l + cc]], tier = (by: number, z: number) => corner(W - by, L - by, c - by * 0.3).map(([x, y]): Vec3 => [x, y + yc, z]);
      const body = hull([...tier(1.4 * k, zc), ...tier(0, zc + 2.4 * k), ...tier(0, roof - 2.6 * k), ...tier(1.6 * k, roof)]), tint = e.cabin === 'white' ? 'red' : 'white', band = T.own(body.intersect(T.box(-99, -400, zc + 6 * k, 99, 0, zc + 8.4 * k)));
      // Its windows lie a little deeper than the paint, all their edges sloped.
      const w0 = zc + 9.6 * k, w1 = roof - 4 * k, d = 0.55, cuts: Manifold[] = [], fills: Manifold[] = [];
      const pane = (out: Vec3, along: Vec3, u0: number, u1: number, off: number) => {
        const ring = (by: number, o: number): Vec3[] => [[u0 + by, w0 + by], [u1 - by, w0 + by], [u1 - by, w1 - by], [u0 + by, w1 - by]].map(([u, v]): Vec3 => [out[0] * (off + o) + along[0] * u, yc + out[1] * (off + o) + along[1] * u, v]);
        cuts.push(hull([...ring(-0.34, 0.3), ...ring(d * 1.1, -d)]));
        fills.push(hull([...ring(d * 1.1, -d), ...ring(d * 1.1, -d - 0.6)]));
      };
      const m = Math.max(0.9, 1.1 * k), row = (len: number, n: number): Vec2[] => Array.from({ length: n }, (_, j) => { const s = (len - (n - 1) * m) / n; return [-len / 2 + j * (s + m), -len / 2 + j * (s + m) + s]; });
      for (const q of [-1, 1]) { for (const [a, b] of row(C.l - 2 * c - 0.6 * k, 3)) pane([q, 0, 0], [0, 1, 0], a, b, W); for (const [a, b] of row(C.w - 2 * c - 0.6 * k, 2)) pane([0, q, 0], [1, 0, 0], a, b, L); }
      const belt = T.box(-99, -400, zc + 6 * k, 99, 0, zc + 8.4 * k), bits = [T.minus(cloth(T, body, e.cabin), belt, ...cuts, ...fills), dyed(T, band, tint), dyed(T, T.union(...fills), 'glass')];
      if (e.text) { const size = fitHeight(e.text, C.w - 2 * c, Math.min(LETTERING.height[1], 4.4 * k)); if (size >= 2.2) bits.push(dyed(T, T.own(raisedText(T.wasm, T.own, e.text, size, [0, zc + 2.6 * k + size * 0.35], -0.2, 0.45).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, yc - L, 0, 1])), tint)); }
      return T.union(...bits);
    },
  }, {
    key: 'hanger', name: ', hanger of the cabin', role: 'frame', up: X, apart: [0, -44, 26],
    make: (T) => {
      // From the roof of the cabin up to the frame, a flat plate that spreads at both ends.
      const t = thick(2.4, 1.6), a = roof + 0.05, b = top - 0.05, y = -yc, m = 2.6 * k, f = Math.min(8 * k, C.l * 0.3), e1 = Math.min(3 * k, (b - a) * 0.3), ring: Ring = [[y - f, a], [y + f, a], [y + f, a + e1 * 0.5], [y + m, a + e1], [y + m, b - e1], [y + f, b - e1 * 0.5], [y + f, b], [y - f, b], [y - f, b - e1 * 0.5], [y - m, b - e1], [y - m, a + e1], [y - f, a + e1 * 0.5]];
      return coat(T.own, T.sweep(ring, OUT, Z, O, X, -t / 2, t / 2), 'iron');
    },
  });
  const under = P.levels[Number(e.storey) - 2], held = brackets({ x0: -h, x1: h, top: () => z0, reach: Math.min(D * 0.92, D - 1), low: (under?.floor ?? 0) + 4 * k, holes: mine, paint, name, else: 'move it, or make the windows below lower.', pitch: 34 });
  // None under the notch, where the cabin hangs.
  const count = items.length;
  for (const p of held.items) { const u = held.at[held.items.indexOf(p)]; if (Math.abs(u) > notch + 1.4 * k) items.push(p); }
  if (items.length < count + 2) throw Error(name + ' has no room for its brackets beside the cabin: make it wider, or move it.');
  const out = Math.max(D, Df, -yc + C.l / 2) + 0.7;
  checkJuts(name, P, e.wall, [e.at - h, z0 - held.drop, e.at + h, top + frame], 1.2 * k);
  return { items, from: e.at - h - 0.2, to: e.at + h + 0.2, deep: out, mirrored: false, at: e.at, high: [Math.min(z0 - held.drop, zc), top + frame + 5 * k] };
}
