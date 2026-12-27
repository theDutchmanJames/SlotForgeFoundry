// What the kinds made of a table of settings (plain-kind.ts) share: the axes,
// the least thickness, boards with letters, rings of posts, and cutting a long
// part in two for the plate.
import { painted } from './building-texture.ts';
import { LETTERING, fitHeight, raisedText } from './lettering.ts';
import type { Tools } from './plain-kind.ts';
import { detailScale } from './thickness.ts';
import type { Ring, Vec2, Vec3 } from '../types.ts';

export const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
export const FRONT: Vec3 = [0, -1, 0], LEFT: Vec3 = [-1, 0, 0], RIGHT: Vec3 = [1, 0, 0], REAR: Vec3 = [0, 1, 0];
export const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const thick = (at: number, least = 1.6) => Math.max(least, at * detailScale());
/** The words of a text, one to a sign, round and round. */
export const words = (text: string) => text.split(',').map((w) => w.trim()).filter(Boolean);
/** A board standing in x and z with its face at y, letters raised on it. */
export function board(T: Tools, [x0, z0, x1, z1]: number[], y: number, deep: number, text: string, dark: boolean) {
  const plate = T.box(x0, y, z0, x1, y + deep, z1), body = dark ? painted(T.own, plate, 'door') : plate;
  if (!text) return body;
  const h = fitHeight(text, x1 - x0 - 5 * T.k, Math.min(LETTERING.height[1], (z1 - z0) * 0.62));
  if (h < 1.5) return body;
  const letters = raisedText(T.wasm, T.own, text, h, [(x0 + x1) / 2, (z0 + z1) / 2], -0.01, LETTERING.depth);
  return T.union(body, painted(T.own, T.own(letters.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, y, 0, 1])), dark ? 'trim' : 'door'));
}
/** A part longer than this is cut into pieces. */
const PLATE = 185;
/** A length in as many equal pieces as fit the plate; `share` other than a half moves the cuts along, so that two parts side by side are not cut in one place. */
export const halves = (from: number, to: number, share = 0.5): Vec2[] => {
  const L = to - from, off = 2 * share - 1, n = L > PLATE ? Math.ceil((L * (1 + Math.abs(off))) / PLATE) : 1;
  const at = (j: number) => (j === 0 ? from : j === n ? to : from + ((j + off) * L) / n);
  return Array.from({ length: n }, (_, j) => [at(j), at(j + 1)]);
};
/** ' 1 of 2' after a name and '-a' after an id, for a part cut into pieces. */
export const half = (cuts: Vec2[], i: number) => (cuts.length > 1 ? { id: '-' + 'abcdefghijklmnopqrstuvwxyz'[i], name: ' ' + (i + 1) + ' of ' + cuts.length } : { id: '', name: '' });
/** An upright cylinder or cone round a centre. */
export const drum = (T: Tools, [cx, cy]: Vec2, r0: number, r1: number, z0: number, z1: number, n = 72) => T.own(T.wasm.Manifold.cylinder(z1 - z0, r0, r1, n).translate([cx, cy, z0]));
export const tube = (T: Tools, c: Vec2, ro: number, ri: number, z0: number, z1: number, n = 72) => T.minus(drum(T, c, ro, ro, z0, z1, n), drum(T, c, ri, ri, z0 - 1, z1 + 1, n));
/** A box from r0 to r1 out of a centre, `wide` across, turned to an angle in degrees from the front. */
export const spoke = (T: Tools, [cx, cy]: Vec2, angle: number, r0: number, r1: number, wide: number, z0: number, z1: number) =>
  T.own(T.own(T.box(-wide / 2, -r1, z0, wide / 2, -r0, z1).rotate([0, 0, angle])).translate([cx, cy, 0]));
/** An opening through a round wall, its head a point just steeper than 45 degrees, so that it prints standing. */
export const pointed = (T: Tools, [cx, cy]: Vec2, angle: number, r0: number, r1: number, wide: number, z0: number, z1: number) => {
  const h = wide / 2, ring: Ring = [[-h, z0], [h, z0], [h, z1 - 1.1 * h], [0, z1], [-h, z1 - 1.1 * h]];
  return T.own(T.own(T.sweep(ring, X, Z, O, Y, -r1, -r0).rotate([0, 0, angle])).translate([cx, cy, 0]));
};
/** A railing in a ring: a hoop below, bars, a coloured hoop on top; prints standing. Left open between two angles, if given. */
export const ringRail = (T: Tools, c: Vec2, ro: number, ri: number, z0: number, high: number, gap = 0) => {
  const k = T.k, count = Math.max(16, Math.round((2 * Math.PI * ro) / (7.5 * k))), bar = thick(1.8, 1.4), step = 360 / count;
  const bars = Array.from({ length: count }, (_, j) => (j + 0.5) * step).filter((a) => a > gap / 2 && a < 360 - gap / 2).map((a) => spoke(T, c, a, ri + 0.05, ro - 0.05, bar, z0 + 0.5, z0 + high - 0.5));
  const open = gap ? [T.own(T.sweep([[0, 0], ...[-1, -0.5, 0, 0.5, 1].map((q): Vec2 => [Math.sin((q * gap * Math.PI) / 360) * ro * 2, -Math.cos((q * gap * Math.PI) / 360) * ro * 2])], X, Y, [c[0], c[1], 0], Z, z0 - 1, z0 + high + 1))] : [];
  const hoop = (a: number, b: number) => T.minus(tube(T, c, ro, ri, a, b), ...open);
  const ends = gap ? [-1, 1].map((q) => spoke(T, c, (q * gap) / 2 + q * 0.5 * (bar / ro) * 57.3, ri + 0.05, ro - 0.05, bar, z0, z0 + high)) : [];
  return T.union(hoop(z0, z0 + 3 * k), painted(T.own, hoop(z0 + high - 2.6 * k, z0 + high), 'door'), ...bars, ...ends);
};
