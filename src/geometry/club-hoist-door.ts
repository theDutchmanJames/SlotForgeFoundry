// A loading door high in an outside wall of a box building, with a hoist beam
// over it: a barn, a mill, a warehouse. An extra (extras.ts), drawn against a
// wall along y = 0 (wall-room.ts), x from its middle. The door is a planked leaf
// in a frame, glued on; it prints on its back. The beam comes out of the wall on
// a brace, a block and a hook hanging from it, one flat piece that prints on its
// side.
import { painted, tagged } from './building-texture.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { barRing } from './lattice.ts';
import { O, X, Y, Z, rect, thick } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Ring, Vec2 } from '../types.ts';

export const HOIST_FIELDS: readonly Field[] = [
  onWallPick('front'), pick('leaves', 'The door', '2', ['1', 'One leaf'], ['2', 'Two leaves']), pick('beam', 'Over it', 'hook', ['hook', 'A beam with a hook'], ['beam', 'A beam'], ['none', 'Nothing']),
  num('at', 'Its middle from the left end', 60, 0, 1500), num('sill', 'Its foot above the floor', 60, 0, 600), num('width', 'Width', 26, 14, 80), num('height', 'Height', 32, 18, 100), num('reach', 'The beam reaches out', 16, 9, 60),
];
export interface HoistDoor { wall: Side; leaves: string; beam: string; at: number; sill: number; width: number; height: number; reach: number }
const plan = (e: HoistDoor) => {
  const k = detailScale(), beam = thick(3.2, 2), over = e.beam === 'none' ? 0 : 4 * k + beam;
  return { k, beam, over, high: e.height + over, frame: Math.max(1.6, 2.2 * k), deep: Math.max(1.6, 1.8 * k) };
};
export const hoistHigh = (e: HoistDoor) => plan(e).high;
export const idleHoist = (e: { beam?: unknown }) => (e.beam === 'none' ? ['reach'] : []);

/** The door and its beam, planned: throws what cannot be, starting with its name. */
export function hoistPlan(e: HoistDoor, P: WallPlace, name = 'Loading door'): WallPlan {
  const p = plan(e), { k, beam, frame, deep } = p, floor = P.levels[0].floor, z = floor + e.sill, off = P.relief + GAP, h = e.width / 2, out = Math.max(off + deep + 1.2 * k, e.beam === 'none' ? 0 : off + e.reach);
  // The hook hangs clear of the door.
  if (e.beam === 'hook') { const least = Math.ceil((deep + Math.max(k, 0.7 * k + 0.5) + 2.4 * k + 1 + Math.max(1.5, 2 * k)) * 10) / 10; if (e.reach < least) throw Error(name + ': its hook would hang against the door. Let the beam reach out at least ' + mm(least) + ' mm, or take a beam without a hook.'); }
  const { span, holes } = wallRoom(P, e.wall, Math.min(z + p.high, P.levels.at(-1)!.eave), name);
  if (e.at - h < span[0] - 0.011 || e.at + h > span[1] + 0.011) throw Error(name + ' reaches past the end of the wall: put its middle at ' + mm(Math.ceil((span[0] + h) * 10) / 10) + ' to ' + mm(Math.floor((span[1] - h) * 10) / 10) + ' mm from the left end.');
  // Under the roof: the door over its two corners, the beam out to its end.
  const least = Math.min(P.under(e.wall, e.at - h, off + deep + 1.2 * k) - e.height, P.under(e.wall, e.at + h, off + deep + 1.2 * k) - e.height, P.under(e.wall, e.at, out) - p.high) - 0.5 * k;
  if (z > least + 0.01) throw Error(name + ' reaches the roof: ' + (least >= floor ? 'put its foot at most ' + mm(Math.floor((least - floor) * 10) / 10) + ' mm above the floor.' : 'make it lower.'));
  const box: OnWall = [e.at - h, z, e.at + h, z + p.high];
  if (holes.some((q) => meets(box, q, 0.3))) throw Error(name + ' would cover a window or a door: move one of them.');
  const jut = P.juts(e.wall).find((q) => meets(box, q.box, 0.3));
  if (jut) throw Error(name + ' runs into ' + jut.name + ': move one of them.');
  const items: WallItem[] = [{
    key: 'leaf', name: '', role: 'door', up: OUT, apart: [0, -16, 0],
    make: (T) => {
      const y = -off, face = y - deep, x1 = h - frame, z0 = z + frame, z1 = z + e.height - frame, n = Math.max(2, Math.round((2 * x1) / Math.max(3, 4.4 * k))), step = (2 * x1) / n;
      const rim = T.minus(T.box(-h, face - 1 * k, z, h, face + 0.05, z + e.height), T.box(-x1, face - 9, z0, x1, face + 9, z1)), bar = Math.max(1.2, 2.2 * k), on: Ring[] = [], strap: Ring[] = [];
      // Each leaf ledged and braced, a pair of strap hinges on its outer side.
      const leaves: Vec2[] = e.leaves === '2' ? [[-x1, -0.3], [0.3, x1]] : [[-x1, x1]], low = z0 + (z1 - z0) * 0.16, high = z1 - (z1 - z0) * 0.16;
      leaves.forEach(([a, b], i) => {
        const left = e.leaves === '2' ? i === 0 : true, s = left ? a : b, t = left ? b : a;
        on.push(rect(a, low - bar / 2, b, low + bar / 2), rect(a, high - bar / 2, b, high + bar / 2), barRing([s, low], [t, high], bar));
        const w = Math.max(0.8, 1 * k), long = (b - a) * 0.66 * (left ? 1 : -1);
        for (const v of [low, high]) strap.push(rect(Math.min(s, s + long), v - w / 2, Math.max(s, s + long), v + w / 2));
      });
      const union = (rings: Ring[]) => T.own(T.wasm.CrossSection.union(rings.map(T.poly))), inside = T.poly(rect(-x1 - 0.05, z0 - 0.05, x1 + 0.05, z1 + 0.05)), battens = T.own(union(on).intersect(inside)), iron = T.own(union(strap).intersect(inside)), t = 0.7 * k + 0.1;
      // The joints between the planks, not under what lies on them: that would hang.
      const joints = T.own(union(Array.from({ length: n - 1 }, (_, i) => { const x = -x1 + (i + 1) * step; return rect(x - 0.25, z0, x + 0.25, z1); })).subtract(T.own(battens.add(iron)))), leaf = T.minus(T.box(-h, face, z, h, y, z + e.height), T.sweep(joints, X, Z, O, Y, face - 1, face + 0.5));
      const split = e.leaves === '2' ? [T.box(-0.3, face - 9, z0, 0.3, face + 0.7, z1)] : [];
      return T.union(T.minus(T.union(leaf, T.sweep(battens, X, Z, O, Y, face - t, face + 0.05), painted(T.own, T.sweep(iron, X, Z, O, Y, face - t - 0.4, face + 0.05), 'trim')), ...split), painted(T.own, rim, 'trim'));
    },
  }];
  if (e.beam !== 'none') items.push({
    key: 'beam', name: ', hoist beam', role: 'frame', up: X, apart: [0, -24, 10],
    make: (T) => {
      const top = z + p.high, b0 = top - beam, R = e.reach, wide = Math.max(1.6, 2.4 * k), foot = Math.max(beam, 3 * k), a = -off, tip = a - R, drop = e.beam === 'hook' ? Math.min(e.height * 0.4, 11 * k) : 0, hang = tip + 2.4 * k + 0.6, wire = Math.max(1, 1.1 * k), r = Math.max(1.5, 2 * k);
      // The beam, a plate against the wall over the door, a short brace between them.
      const rings: Ring[] = [[[tip, b0 + beam * 0.35], [tip, top], [a, top], [a, b0], [tip + beam * 0.5, b0]], rect(a - Math.max(1.2, 1.4 * k), z + e.height + 0.4, a, top)], brace = Math.min(R * 0.4, (b0 - z - e.height - 0.4) / 0.6);
      rings.push([[a, b0 - brace * 0.6], [a, b0 + 0.1], [a - brace - foot * 0.3, b0 + 0.1]]);
      let shape = T.own(T.wasm.CrossSection.union(rings.map(T.poly)));
      if (drop) {
        const y = hang, disc = (c: Vec2, q: number) => T.own(T.wasm.CrossSection.circle(q, 32).translate(c)), z2 = b0 - drop;
        // A block on a short chain, the hook under it: an open ring.
        const hook = T.own(T.own(disc([y, z2], r).subtract(disc([y, z2], Math.max(0.55, r - wire)))).subtract(T.poly([[y, z2], [y - r * 2, z2 + r * 0.2], [y - r * 2, z2 + r * 2], [y - wire * 0.5, z2 + r * 2]])));
        shape = T.own(T.wasm.CrossSection.union([shape, disc([y, b0 - r * 0.9], r), T.poly(rect(y - wire / 2, z2 + r - wire, y + wire / 2, b0 + 0.1)), hook]));
      }
      return tagged(T.own, T.sweep(shape, Y, Z, O, X, -wide / 2, wide / 2), 'timber', 0, 'frame');
    },
  });
  return { items, from: e.at - h - 0.3, to: e.at + h + 0.3, deep: out + 0.2, mirrored: false, at: e.at };
}
