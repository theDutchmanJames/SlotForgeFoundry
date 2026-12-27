// The ends of roof beams that stick out of a wall, or the spouts that drain a
// flat roof, an add-on (extras.ts): a row on a thin strip of plaster along the
// wall, the strip as the walls are. It prints on its back, the beams up.
import { LONGEST, checkEnds, checkJuts, cutAt } from './endurance-wall.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { half, thick } from './plain-shapes.ts';
import { ACCENT_MARK, tagged } from './building-texture.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Ring, Vec3 } from '../types.ts';

export const BEAM_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 60, 0, 1500), num('width', 'Length of the row', 100, 8, 1400), num('above', 'Height above the floor', 48, 4, 500),
  pick('shape', 'They are', 'round', ['round', 'Round beams'], ['square', 'Square beams'], ['spout', 'Spouts for the rain']), num('size', 'How thick', 4, 2, 14), num('reach', 'Stick out', 8, 2, 40), num('spacing', 'From one to the next', 13, 4, 120),
  pick('lengths', 'Their length', 'uneven', ['even', 'All the same'], ['uneven', 'A little uneven']), pick('paint', 'Colour', 'timber', ['timber', 'Wood'], ['iron', 'Dark grey'], ['white', 'White'], ['turquoise', 'Turquoise']),
];
export interface BeamSettings { wall: Side; at: number; width: number; above: number; shape: string; size: number; reach: number; spacing: number; lengths: string; paint: string }
/** A beam end: its middle at (u, v) on the wall, from the wall out. */
export function beamEnd(T: Pick<Tools, 'own' | 'wasm' | 'sweep' | 'union' | 'minus'>, shape: string, size: number, reach: number, u: number, v: number, along: Vec3, up: Vec3, origin: Vec3, out: Vec3): Manifold {
  const r = size / 2, sq = (a: number, b: number): Ring => [[u - a, v - b], [u + a, v - b], [u + a, v + b], [u - a, v + b]], run = (ring: Ring, from: number, to: number) => T.sweep(ring, along, up, origin, out, from, to);
  const ring = (q: number): Ring => Array.from({ length: 20 }, (_, i) => [u + q * Math.cos((i * Math.PI) / 10), v + q * Math.sin((i * Math.PI) / 10)]);
  if (shape === 'square') return T.union(run(sq(r, r), 0, reach - 0.4), run(sq(r - 0.35, r - 0.35), 0, reach));
  if (shape === 'spout') { const w = Math.max(0.8, size * 0.24); return T.minus(run(sq(r, r), 0, reach), run([[u - r + w, v - r + w], [u + r - w, v - r + w], [u + r - w, v + r + 1], [u - r + w, v + r + 1]], Math.min(reach * 0.35, 2), reach + 1)); }
  return T.union(run(ring(r), 0, reach - 0.4), run(ring(r - 0.35), 0, reach));
}
/** Each a little longer or shorter than the next, always the same way. */
export const uneven = (i: number) => 1 - 0.09 * ((i * 7) % 4);

export function beamPlan(e: BeamSettings, P: WallPlace, name = 'Row of roof beams'): WallPlan {
  const k = detailScale(), z = P.levels[0].floor + e.above, tb = thick(1.2, 1) + P.relief, rim = Math.max(0.8, 1.2 * k), v = Math.max(e.shape === 'spout' ? 2.6 : 1.8, e.size) / 2 + rim, h = e.width / 2, n = Math.max(1, Math.floor((e.width - Math.max(1.8, e.size) - 2 * rim) / e.spacing + 1e-6) + 1), size = Math.max(e.shape === 'spout' ? 2.6 : 1.8, e.size);
  if (e.width < size + 2 * rim) throw Error(name + ' is too short: at least ' + mm(Math.ceil(size + 2 * rim)) + ' mm.');
  if (e.reach < tb + 0.8) throw Error(name + ' sticks out too little: at least ' + mm(Math.ceil((tb + 0.8) * 10) / 10) + ' mm.');
  if (n > 1 && e.spacing < size + 1.2) throw Error(name + ' has them too close to each other: at least ' + mm(Math.ceil((size + 1.2) * 10) / 10) + ' mm from one to the next.');
  const { span, holes } = wallRoom(P, e.wall, z + v, name), box: OnWall = [e.at - h, z - v, e.at + h, z + v];
  checkEnds(name, e.at, h, span, e.width);
  const most = P.open ? P.levels.at(-1)!.eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * h), e.reach + GAP))) - 0.3;
  if (z + v > most) throw Error(name + ' is too high for this wall: at most ' + mm(Math.max(0, Math.floor((most - v - P.levels[0].floor) * 10) / 10)) + ' mm above the floor.');
  if (holes.some((q) => meets(q, box, 0.2))) throw Error(name + ' runs across a window or a door: move them higher or lower, or make the row shorter.');
  checkJuts(name, P, e.wall, box, 3.4 * k);
  const at = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * e.spacing), pieces = cutAt(-h, h, at.slice(1).map((u, i) => (u + at[i]) / 2), LONGEST), items: WallItem[] = pieces.map(([a, b], c) => ({
    key: 'beams' + half(pieces, c).id, name: ', row' + half(pieces, c).name, role: 'wall', up: OUT, apart: [c * 8 - (pieces.length - 1) * 4, -18, 6], clear: 'y',
    make: (T) => {
      const o: Vec3 = [0, -GAP, 0], g0 = a + (c ? 0.05 : 0), g1 = b - (c < pieces.length - 1 ? 0.05 : 0), Z: Vec3 = [0, 0, 1], X: Vec3 = [1, 0, 0], bits: Manifold[] = [];
      const plate = (d: number) => T.box(g0 + d, -GAP - tb, z - v + d, g1 - d, -GAP, z + v - d), strip = T.union(T.box(g0, -GAP - tb + 0.35, z - v, g1, -GAP, z + v), plate(0.35));
      at.forEach((u, i) => { if (u > a && u < b) bits.push(beamEnd(T, e.shape, size, e.lengths === 'uneven' ? tb + 0.8 + (e.reach - tb - 0.8) * uneven(i) : e.reach, u, z, X, Z, o, OUT)); });
      // Its own colour only where it stands out from the strip.
      return bits.length ? T.union(strip, tagged(T.own, T.own(T.union(...bits).subtract(T.box(-1e4, -GAP - tb * 0.6, -1e4, 1e4, 1, 1e4))), 'beam' + e.paint, ACCENT_MARK)) : strip;
    },
  }));
  return { items, from: e.at - h, to: e.at + h, deep: e.reach + GAP, mirrored: false, at: e.at, high: [z - v, z + v] };
}
