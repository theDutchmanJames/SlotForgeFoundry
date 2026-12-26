// Places on the floors inside a box building, extras of it (extras.ts): one kept
// free for a device, a power supply or a lap counter, with a low rim that holds
// it; and places for cars, a marked bay for each, side by side, and shelves over
// them where there are more levels. Drawn with u across the places from their
// left end, v back from the noses of the cars and z up from the floor; then
// turned to the side the cars face. x and y are on the plan of the ground floor.
import { num, pick, real, type Field } from './extra-fields.ts';
import { painted } from './building-texture.ts';
import { fitHeight, raisedText } from './lettering.ts';
import { rect } from './plain-shapes.ts';
import { STOREY_PICK } from './wall-holes.ts';
import { detailScale } from './thickness.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import type { Manifold, Vec3 } from '../types.ts';

export const DEVICE_FIELDS: readonly Field[] = [
  { ...STOREY_PICK, of: '1' } as Field, num('x', 'Its middle from the left', 60, 0, 1500), num('y', 'Its middle from the front', 60, 0, 1500),
  real('deviceLong', 'Side to side, whatever the scale', 60, 5, 180), real('deviceWide', 'Front to back, whatever the scale', 35, 5, 180), real('deviceHigh', 'Height, whatever the scale', 25, 2, 180),
  pick('held', 'Held by', 'rim', ['rim', 'A low rim round it'], ['none', 'Nothing: only kept free']),
  pick('gap', 'Gap in the rim for its cable', 'back', ['none', 'None'], ['front', 'At the front'], ['back', 'At the back'], ['left', 'On the left'], ['right', 'On the right']),
];
const counts = (n: number): [string, string][] => Array.from({ length: n }, (_, i) => [String(i + 1), String(i + 1)]);
export const CAR_FIELDS: readonly Field[] = [
  { ...STOREY_PICK, of: '1' } as Field, pick('places', 'Places side by side', '3', ...counts(12)), pick('levels', 'Levels over each other', '1', ...counts(5)),
  pick('faces', 'The cars face', 'front', ['front', 'The front'], ['back', 'The back'], ['left', 'The left'], ['right', 'The right']),
  num('x', 'The middle of the places from the left', 130, 0, 1500), num('y', 'The middle of the places from the front', 90, 0, 1500),
  num('carLong', 'Room for a car, long', 155, 40, 185), num('carWide', 'Room for a car, wide', 72, 24, 180), num('carHigh', 'Room for a car, high', 48, 14, 180),
  pick('marks', 'Lines round each place', 'raised', ['raised', 'Raised'], ['cut', 'Cut in']), pick('numbers', 'Numbers', 'yes', ['yes', 'On every place'], ['no', 'None']),
  pick('sides', 'Uprights between the levels', 'open', ['open', 'Open frames'], ['solid', 'Closed panels']),
  pick('front', 'The front wall', 'glazed', ['wall', 'As it is'], ['open', 'Open at every place'], ['glazed', 'Glazed at every place']),
];
export interface DeviceSettings { storey: string; x: number; y: number; deviceLong: number; deviceWide: number; deviceHigh: number; held: string; gap: string }
export interface CarSettings { storey: string; places: string; levels: string; faces: 'front' | 'back' | 'left' | 'right'; x: number; y: number; carLong: number; carWide: number; carHigh: number; marks: string; numbers: string; sides: string; front: string }
export const idleDevice = (e: { [key: string]: unknown }) => (e.held === 'none' ? ['gap'] : []);
export const idleCars = (e: { [key: string]: unknown }) => [...(e.levels === '1' ? ['sides'] : []), ...(e.faces === 'left' || e.faces === 'right' ? ['front'] : [])];

type Box = [number, number, number, number];
/** A device's rim: how thick and high, and its play round it. */
const RIM = (e: DeviceSettings) => ({ thick: Math.max(1.6, 2 * detailScale()), high: Math.min(5, Math.max(2, e.deviceHigh / 2)), play: 0.5 });
/** What a place for a device takes on the plan, and how high it is. */
export const deviceRoom = (e: DeviceSettings): { box: Box; high: number } => {
  const r = RIM(e), by = r.play + (e.held === 'none' ? 0 : r.thick), w = e.deviceLong / 2 + by, d = e.deviceWide / 2 + by;
  return { box: [e.x - w, e.y - d, e.x + w, e.y + d], high: e.deviceHigh };
};
/** The rim round a device, open where its cable goes. */
export function deviceParts(e: DeviceSettings, floor: number): PlainPart[] {
  if (e.held === 'none') return [];
  const r = RIM(e), [x0, y0, x1, y1] = deviceRoom(e).box, t = r.thick;
  return [{
    id: 'rim', name: 'rim', role: 'frame', pose: 'up', apart: [0, 0, 8],
    make: (T) => {
      const side = e.gap === 'left' || e.gap === 'right', half = Math.min(8, (side ? y1 - y0 : x1 - x0) / 5), box = T.box(x0, y0, floor, x1, y1, floor + r.high), cuts = [T.box(x0 + t, y0 + t, floor - 1, x1 - t, y1 - t, floor + r.high + 1)];
      if (e.gap !== 'none') cuts.push(side ? T.box(e.gap === 'left' ? x0 - 1 : e.x, e.y - half, floor - 1, e.gap === 'left' ? e.x : x1 + 1, e.y + half, floor + r.high + 1) : T.box(e.x - half, e.gap === 'front' ? y0 - 1 : e.y, floor - 1, e.x + half, e.gap === 'front' ? e.y : y1 + 1, floor + r.high + 1));
      return T.minus(box, ...cuts);
    },
  }];
}

/** The sizes of the places: their plates and shelves, the uprights between them, and all of them together. */
export function carRoom(e: CarSettings) {
  const k = detailScale(), n = Number(e.places), levels = Number(e.levels), post = levels > 1 ? Math.max(2.4, 3.2 * k) : 0, plate = Math.max(1.2, 1.4 * k), shelf = Math.max(1.6, 2.4 * k), step = e.carHigh + shelf;
  const across = n * e.carWide + (post ? (n + 1) * post : 0), turned = e.faces === 'left' || e.faces === 'right', [w, d] = turned ? [e.carLong, across] : [across, e.carLong];
  const box: Box = [e.x - w / 2, e.y - d / 2, e.x + w / 2, e.y + d / 2];
  return { n, levels, post, plate, shelf, step, pitch: e.carWide + post, across, turned, box, high: plate + (levels - 1) * step + e.carHigh, uprights: post ? plate + (levels - 1) * step + Math.min(e.carHigh * 0.4, 10 * k) : 0 };
}
/** The longest part in one piece. */
const PIECE = 185;
/** Refuses places that no part could be made for. */
export function checkCarSizes(e: CarSettings, name: string) {
  const r = carRoom(e);
  // Side by side beyond any building, or higher than a panel prints.
  if (r.uprights > 185) { const fit = Math.floor((185 - r.plate - Math.min(e.carHigh * 0.4, 10 * detailScale())) / r.step) + 1; throw Error(name + ': the uprights of ' + r.levels + ' levels would be ' + Math.round(r.uprights) + ' mm high, more than a plate. Choose ' + fit + ' levels, or put more on the next storey.'); }
  if (r.levels > 1 && e.carLong > PIECE + 0.01) throw Error(name + ': with levels over each other a place is at most ' + PIECE + ' mm long, to print in one piece. Choose 1 level, or less room for a car.');
}
/** Turns the places to where the cars face, and brings them to their place. */
export function placeCars(e: CarSettings, floor: number): { turn: number; place: (T: Tools, s: Manifold) => Manifold } {
  const [x0, y0, x1, y1] = carRoom(e).box, [turn, x, y] = ({ front: [0, x0, y0], back: [180, x1, y1], right: [90, x1, y0], left: [-90, x0, y1] } as const)[e.faces];
  return { turn, place: (T, s) => T.own(T.own(s.rotate([0, 0, turn])).translate([x, y, floor])) };
}
/** The plates of the lowest level, the shelves over them and the uprights between; `from`: the number of the first place. */
export function carParts(e: CarSettings, from = 1): PlainPart[] {
  const r = carRoom(e), k = detailScale(), L = e.carLong, gap = 0.15, out: PlainPart[] = [], tab = { long: Math.min(L / 6, Math.max(5, 12 * k)), at: [L * 0.22, L * 0.78] }, reach = r.post / 2 - gap;
  // A place: a plate with a line down both sides and across its back, its number at the nose of the car.
  const place = (T: Tools, i: number, number: number, z: number, thick: number, tabs: boolean) => {
    const u0 = r.post + i * r.pitch + gap, u1 = r.post + i * r.pitch + e.carWide - gap, top = z + thick, line = Math.max(0.9, 1.5 * k), edge = Math.max(0.9, 1.6 * k), up = 0.5, raised = e.marks === 'raised';
    let solid = T.box(u0, 0, z, u1, L, top);
    if (tabs) solid = T.union(solid, ...tab.at.flatMap((v) => [T.box(u0 - reach - gap, v - tab.long / 2, z, u0 + 0.5, v + tab.long / 2, top), T.box(u1 - 0.5, v - tab.long / 2, z, u1 + reach + gap, v + tab.long / 2, top)]));
    const a = u0 + edge, c = u1 - edge, d = L - edge, ring = [T.poly(rect(a, edge, a + line, d)), T.poly(rect(c - line, edge, c, d)), T.poly(rect(a, d - line, c, d))];
    const lines = T.own(T.wasm.CrossSection.union(ring)), high = e.numbers === 'yes' ? fitHeight(String(number), (c - a) * 0.5, Math.min(L * 0.16, 16 * k)) : 0;
    const zone = (s: Manifold) => painted(T.own, s, 'trim');
    const marks: Manifold[] = [zone(T.own(T.own(lines.extrude(up + 0.01)).translate([0, 0, raised ? top - 0.01 : top - up])))];
    if (high > 3) marks.push(zone(T.own(raisedText(T.wasm, T.own, String(number), high, [(u0 + u1) / 2, edge + 2 * k + high / 2], raised ? -0.01 : -up, up + 0.01).translate([0, 0, top]))));
    return raised ? T.union(solid, ...marks) : T.minus(solid, ...marks);
  };
  for (let i = 0; i < r.n; i++) {
    const number = from + i, whole = (T: Tools) => place(T, i, number, 0, r.plate, false);
    if (L <= PIECE) out.push({ id: 'place-' + number, name: 'place ' + number, role: 'floor', pose: 'up', apart: [0, 0, 6], make: whole });
    // A large car's place in two halves, end to end on the floor.
    else for (const [half, v0, v1] of [['front', -1, L / 2], ['back', L / 2, L + 1]] as const) out.push({ id: 'place-' + number + '-' + half, name: 'place ' + number + ', ' + half + ' half', role: 'floor', pose: 'up', apart: [0, half === 'front' ? -5 : 5, 6], make: (T) => T.own(whole(T).intersect(T.box(-1, v0, -1, r.across + 1, v1, r.plate + 9))) });
  }
  for (let j = 1; j < r.levels; j++) for (let i = 0; i < r.n; i++) { const number = from + j * r.n + i; out.push({ id: 'shelf-' + number, name: 'shelf, place ' + number, role: 'floor', pose: 'up', apart: [0, -30, 6 + j * 8], make: (T) => place(T, i, number, r.plate + j * r.step - r.shelf, r.shelf, true) }); }
  if (r.post) for (let i = 0; i <= r.n; i++) out.push({
    id: 'upright-' + (i + 1), name: 'upright ' + (i + 1), role: 'divider', pose: [i < r.n ? -1 : 1, 0, 0] as Vec3, apart: [(i - r.n / 2) * 6, 0, 6],
    make: (T) => {
      const u = i * r.pitch, z = (j: number) => r.plate + j * r.step - r.shelf, bar = Math.max(2.4, 6 * k), cuts: Manifold[] = [];
      for (let j = 1; j < r.levels; j++) for (const v of tab.at) cuts.push(T.box(u - 1, v - tab.long / 2 - gap, z(j) - gap, u + r.post + 1, v + tab.long / 2 + gap, z(j) + r.shelf + gap));
      // Open between a rail under each shelf and one over it.
      if (e.sides === 'open') for (let j = 0; j < r.levels - 1; j++) { const lo = (j ? z(j) + r.shelf : 0) + bar, hi = z(j + 1) - bar; if (hi - lo > 4 * k) cuts.push(T.box(u - 1, bar, lo, u + r.post + 1, L - bar, hi)); }
      return T.minus(T.box(u, 0, 0, u + r.post, L, r.uprights), ...cuts);
    },
  });
  return out;
}
/** Where the front wall is open, or glazed, before the places: an opening at each, along the wall of a storey `s`. `room`: the wall's thickness, and the wall kept beside an opening. */
// any: extras as saved, not all of them checked yet.
export const carFronts = (b: { extras?: readonly any[] }, storey: number, s: { ox: number; width: number; height: number }, room: { wall: number; between: number }) =>
  (Array.isArray(b.extras) ? b.extras : []).flatMap((e) => {
    if (e?.type !== 'cars' || Number(e.storey) - 1 !== storey || e.front === 'wall' || e.faces === 'left' || e.faces === 'right' || ![e.x, e.y, e.carLong, e.carWide, e.carHigh].every(Number.isFinite)) return [];
    const r = carRoom(e), k = detailScale(), open = e.front === 'open', sill = open ? 0 : 4 * k, top = Math.min(s.height - room.between, r.high + (open ? 0 : 2 * k)), kept = Math.max(room.between, r.post), edge = room.wall + room.between;
    return Array.from({ length: r.n }, (_, i) => {
      const mid = r.box[0] - s.ox + r.post + i * r.pitch + e.carWide / 2, half = (r.pitch - kept) / 2, u0 = Math.max(edge, mid - half), u1 = Math.min(s.width - edge, mid + half);
      return { wall: 'front' as const, type: open ? 'door' : 'window', at: (u0 + u1) / 2, width: u1 - u0, height: top - sill, sill, frame: false, shape: 'square', by: e, ...(open ? { leaf: 'open' } : { sash: 'shop', across: 1, up: 1, counter: false, flap: false, flapAngle: 0 }) };
    });
  });
