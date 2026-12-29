// The one place where the Off-road section reaches for what a car makes of the ground and for the STL files of
// loose parts. The menu speaks of a car in the numbers its owner can measure; offroad-car.ts wants a few more.
import { OFFROAD_LIMITS, isHill } from './geometry/offroad.ts';
import { offroadSite, type OffroadRoad } from './geometry/offroad-site.ts';
import type { OffroadSite } from './geometry/offroad-surface.ts';
import { OFFROAD_CARS, driveOffroad as drive, judgeOffroad as judge, type OffroadCar as FullCar, type OffroadDrive } from './geometry/offroad-car.ts';
import { buildOffroadPads, buildOffroadTestStrip, type OtherTrack } from './geometry/offroad-loose.ts';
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
const short = (c: FullCar): OffroadCar => ({ drop: c.guideTravel, room: c.clearance, guide: c.guideDepth, axles: c.wheelbase, wheel: c.wheelRadius * 2, wide: c.width });
export const READY_CARS: Readonly<Record<string, OffroadCar>> = Object.freeze({ raid: short(OFFROAD_CARS.raid), quad: short(OFFROAD_CARS.quad), rally: short(OFFROAD_CARS.rally) });
/** Lowest and highest value of each number of a car, with its name. */
export const CAR_LIMITS: Readonly<Record<keyof OffroadCar, readonly [number, number, string]>> = Object.freeze({
  drop: [0, 40, 'Travel of the drop arm'],
  room: [0, 25, 'Room under the car'],
  guide: [2, 12, 'Guide depth'],
  axles: [52, 160, 'Between the axles'],
  wheel: [10, 50, 'Wheel height'],
  wide: [40, 110, 'Width over the wheels'],
});
const full = (c: OffroadCar): FullCar => {
  const ready = (['raid', 'quad', 'rally'] as const).find((id) => JSON.stringify(READY_CARS[id]) === JSON.stringify(c));
  return ready ? OFFROAD_CARS[ready] : { ...OFFROAD_CARS.raid, name: 'My own', guideTravel: c.drop, clearance: c.room, guideDepth: c.guide, wheelbase: c.axles, wheelRadius: Math.min(c.wheel, c.axles - 1) / 2, width: c.wide, trackWidth: c.wide - 12 };
};

/** The car with its front axle at s: how high its wheels stand on the ground, and how far the guide hangs down. */
export interface CarPose { s: number; front: number; rear: number; drop: number }
/** What the car makes of the piece. `field` is the setting that helps: one of the piece, or 'car.' and one of the car. */
export interface Finding { tone: 'good' | 'warn' | 'bad'; text: string; field?: string }
/** Highest ground under the left and right wheels and the road below it, at every place along the piece and beyond it. */
export interface GroundLines { left(s: number): number; right(s: number): number; road(s: number): number }

// The side view asks for the ground and the poses of the same drive.
let last: { key: string; run: OffroadDrive } | null = null;
function ran(p: OffroadTrack, site: OffroadSite, car: OffroadCar, lane: number) {
  const key = JSON.stringify([p, car, lane]);
  if (last?.key !== key) last = { key, run: drive(p, site, full(car), lane) };
  return last.run;
}
export function groundLines(p: OffroadTrack, site: OffroadSite, car: OffroadCar, lane: number): GroundLines {
  const { ground } = ran(p, site, car, lane), first = ground[0].x, step = (ground.at(-1)!.x - first) / (ground.length - 1);
  const at = (s: number) => ground[Math.max(0, Math.min(ground.length - 1, Math.round((s - first) / step)))];
  return { left: (s) => at(s).left, right: (s) => at(s).right, road: (s) => at(s).road };
}
export const driveOffroad = (p: OffroadTrack, site: OffroadSite, car: OffroadCar, lane: number): CarPose[] =>
  ran(p, site, car, lane).poses.map(({ x, front, rear, drop, float }) => ({ s: x, front, rear, drop: drop + float }));
/** What to tell about it; one 'good' line when the height is right. */
export function judgeOffroad(p: OffroadTrack, site: OffroadSite, car: OffroadCar): Finding[] {
  return judge(p, site, full(car)).map(({ kind, severity, message, setting }) =>
    severity === 'ok' ? { tone: 'good', text: message } : { tone: kind === 'guide' ? 'bad' : 'warn', text: message, field: setting });
}
/**
 * The highest this car should manage; 0 when even the lowest is too much. The same search as highestFor in
 * offroad-car.ts, one check at a time, so that the page can go on in between.
 */
export function* highestSteps(p: OffroadTrack, site: OffroadSite, car: OffroadCar): Generator<void, number> {
  const key = isHill(p) ? 'offroadHill' : 'offroadHeight', [least, most] = OFFROAD_LIMITS[key], c = full(car);
  const fits = (tenths: number) => judge({ ...p, [key]: tenths / 10 }, site, c).every((f) => f.severity === 'ok' || f.kind === 'width' || f.kind === 'relief');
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
export function offroadSTL(wasm: Wasm, params: OffroadTrack, file: OffroadFile, encode: (solid: Manifold) => Uint8Array): Uint8Array {
  if (isHill(params)) throw Error('A hill is part of its own road: it has no loose parts.');
  const track = params as unknown as OtherTrack, parts = file === 'test' ? buildOffroadTestStrip(wasm, track) : buildOffroadPads(wasm, track);
  try {
    if (file === 'test') {
      const one = wasm.Manifold.compose(parts.map((part) => part.solid));
      try { return encode(one); } finally { one.delete(); }
    }
    // Every part as it prints, one behind the other.
    let back = 0;
    const placed = parts.map((part) => {
      const put = (solid: Manifold) => { const { min, max } = solid.boundingBox(), y = back - min[1]; back += max[1] - min[1] + 8; return solid.translate([0, y, -min[2]]); };
      return part.printPose ? part.printPose(put, true) : put(part.solid);
    });
    try {
      const one = wasm.Manifold.compose(placed);
      try { return encode(one); } finally { one.delete(); }
    } finally {
      placed.forEach((solid) => solid.delete());
    }
  } finally {
    for (const part of parts) part.solid.delete();
  }
}
