// The one place where the Off-road section reaches for what a car makes of the ground and for the STL files of
// loose parts. Until offroad-car.ts and offroad-parts.ts are here it does with simple stand-ins of its own:
// change this file when they land, and nothing else.
import { OFFROAD_LIMITS, isHill, offroadLanes, offroadSettings } from './geometry/offroad.ts';
import { offroadGround, offroadSpan, offroadStrips, type OffroadSite } from './geometry/offroad-surface.ts';
import { offroadSite, type OffroadRoad } from './geometry/offroad-site.ts';
import { hillAt } from './geometry/offroad-hill.ts';
import type { Manifold, Wasm } from './types.ts';

/** A piece as the checks read it: its road and its off-road settings. */
export type OffroadTrack = OffroadRoad & { readonly [key: string]: unknown };
/** A car, in mm: what decides how high the ground may be. */
export interface OffroadCar {
  /** How far the guide can hang down below its place on a flat road. */
  drop: number;
  room: number;
  guide: number;
  axles: number;
  wheel: number;
  wide: number;
}
export const READY_CARS: Readonly<Record<string, OffroadCar>> = Object.freeze({
  raid: { drop: 10, room: 5, guide: 6, axles: 95, wheel: 23, wide: 70 },
  quad: { drop: 10, room: 8, guide: 6, axles: 71, wheel: 22, wide: 60 },
  rally: { drop: 1, room: 1.5, guide: 6, axles: 82, wheel: 20.5, wide: 62 },
});
/** Lowest and highest value of each number of a car, with its name. */
export const CAR_LIMITS: Readonly<Record<keyof OffroadCar, readonly [number, number, string]>> = Object.freeze({
  drop: [0, 50, 'Guide can drop'],
  room: [0.5, 30, 'Room under the car'],
  guide: [3, 9, 'Guide depth'],
  axles: [50, 130, 'Between the axles'],
  wheel: [15, 40, 'Wheel height'],
  wide: [40, 90, 'Width over the wheels'],
});

/** The car with its front axle at s: how high its wheels stand on the ground, and how far the guide hangs down. */
export interface CarPose {
  s: number;
  front: number;
  rear: number;
  drop: number;
}
/** What the car makes of the piece. `field` is the setting that helps: one of the piece, or 'car.' and one of the car. */
export interface Finding {
  tone: 'good' | 'warn' | 'bad';
  text: string;
  field?: string;
}

const { max, min, sqrt, abs } = Math;
/** Highest ground under the left and right wheels, between them and under the slot, at every place along the piece and beyond it. */
export interface GroundLines { left(s: number): number; right(s: number): number; mid(s: number): number; road(s: number): number }
export function groundLines(p: OffroadTrack, site: OffroadSite, car: OffroadCar, lane: number): GroundLines {
  const o = offroadSettings(p), ground = offroadGround(p, site), L = site.length, n = Math.round(L) + 1, side = [new Float32Array(n), new Float32Array(n)], mid = new Float32Array(n), hill = isHill(p);
  const road = (s: number) => (hill ? hillAt(p, L, s + L / 2) : 0), [from, to] = offroadSpan(p, L);
  for (let i = 0; i < n; i++) {
    const s = -L / 2 + (i * L) / (n - 1), at = site.lanes(s)[lane], strips = hill ? null : offroadStrips(p, site, s);
    const high = (v: number) => (abs(v) < site.half && (!strips || (s >= from && s <= to && strips.some((b) => v >= b.from && v <= b.to))) ? ground(s, v)[0] : 0);
    [1, -1].forEach((q, k) => { side[k][i] = max(high(at + q * (car.wide / 2 - 9)), high(at + q * (car.wide / 2 - 6.5)), high(at + q * (car.wide / 2 - 4))); });
    mid[i] = max(high(at + site.gutter + 2), high(at - site.gutter - 2));
  }
  // The next piece carries the same ground, if this one runs on into it.
  const on = !hill && o.offroadRun === 'piece' && o.offroadStart === 'on' && o.offroadEnd === 'on';
  const read = (line: Float32Array) => (s: number) => {
    const i = Math.round(s + L / 2), inside = i >= 0 && i < n;
    return road(s) + (inside ? line[i] : on ? line[((i % (n - 1)) + n - 1) % (n - 1)] : 0);
  };
  return { left: read(side[0]), right: read(side[1]), mid: read(mid), road };
}
/** The car over the piece, from one end to the other; the ground runs on beyond both ends. */
export function driveOffroad(p: OffroadTrack, site: OffroadSite, car: OffroadCar, lane: number): CarPose[] {
  const line = groundLines(p, site, car, lane), r = car.wheel / 2;
  const stand = (s: number) => {
    let up = 0;
    for (let d = -8; d <= 8; d += 2) { const dip = r - sqrt(r * r - d * d); up = max(up, line.left(s + d) - dip, line.right(s + d) - dip); }
    return up;
  };
  const out: CarPose[] = [];
  for (let s = -site.length / 2; s <= site.length / 2; s += 2) {
    const front = stand(s), rear = stand(s - car.axles);
    out.push({ s, front, rear, drop: max(0, front + ((front - rear) * 8) / car.axles - line.road(s + 8)) });
  }
  return out;
}
/** What to tell about it, the worst first; one 'good' line when nothing is wrong. */
export function judgeOffroad(p: OffroadTrack, site: OffroadSite, car: OffroadCar): Finding[] {
  let out = 0, touch = 99;
  for (const lane of offroadLanes(p, site.lanes(0).length)) {
    const line = groundLines(p, site, car, lane);
    for (const c of driveOffroad(p, site, car, lane)) {
      out = max(out, c.drop);
      for (let q = 9; q < car.axles - 8; q += 4) touch = min(touch, car.room + c.rear + ((c.front - c.rear) * q) / car.axles - line.mid(c.s - car.axles + q));
    }
  }
  const height = isHill(p) ? 'offroadHill' : 'offroadHeight', found: Finding[] = [];
  if (car.guide - (out - car.drop) < 2.5) found.push({ tone: 'bad', text: 'The guide comes out of the slot.', field: height });
  else if (out > car.drop + 1) found.push({ tone: 'warn', text: 'The guide lifts off the braid: the power drops out for a moment.', field: height });
  if (touch < 0) found.push({ tone: 'warn', text: 'The underside of the car touches the ground.', field: height });
  const lanes = site.lanes(0);
  if (lanes.some((v, i) => i > 0 && abs(v - lanes[i - 1]) < car.wide)) found.push({ tone: 'warn', text: 'Two of these cars touch when they are side by side.', field: 'laneSpacing' });
  return found.some((f) => f.field === height) ? found : [{ tone: 'good', text: 'This car should get over it.' }, ...found];
}
/** The highest this car should manage, in steps of 0.1 mm; 0 when even the lowest is too much. One check at a time, so that the page can go on in between. */
export function* highestSteps(p: OffroadTrack, site: OffroadSite, car: OffroadCar): Generator<void, number> {
  const key = isHill(p) ? 'offroadHill' : 'offroadHeight', [least, most] = OFFROAD_LIMITS[key];
  const fits = (tenths: number) => !judgeOffroad({ ...p, ...offroadSettings(p), [key]: tenths / 10 }, site, car).some((f) => f.field === key);
  let low = least * 10, high = most * 10;
  if (!fits(low)) return 0;
  yield;
  if (fits(high)) return most;
  while (high - low > 1) {
    yield;
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle; else high = middle;
  }
  return low / 10;
}
/** The same in one go. */
export function highestFor(p: OffroadTrack, site: OffroadSite, car: OffroadCar): number {
  const steps = highestSteps(p, site, car);
  for (;;) { const { done, value } = steps.next(); if (done) return value; }
}
export const siteOf = (p: OffroadTrack): OffroadSite => offroadSite(p);

/** The loose parts of this piece without pins, for track you already have; or a strip in steps of height, to try your car on. */
export type OffroadFile = 'other' | 'test';
/** Runs in the geometry engine. */
export function offroadSTL(_wasm: Wasm, _params: OffroadTrack, _file: OffroadFile, _encode: (solid: Manifold) => Uint8Array): Uint8Array {
  throw Error('The STL files for loose off-road parts are not part of this version yet.');
}
