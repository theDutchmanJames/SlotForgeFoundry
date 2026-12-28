import test from 'node:test';
import assert from 'node:assert/strict';
import { offroadStart, OFFROAD_LIMITS, OFFROAD_TYPES, isHill, type OffroadSettings } from '../src/geometry/offroad.ts';
import { offroadGround, OFFROAD_SKIN, type OffroadSite } from '../src/geometry/offroad-surface.ts';
import { driveOffroad, highestFor, judgeOffroad, OFFROAD_CAR_LIMITS, OFFROAD_CARS, offroadCar, validateOffroadCar, type OffroadCar, type OffroadFindingKind, type OffroadPose } from '../src/geometry/offroad-car.ts';

const site = (length = 200, lanes = [-32.5, 32.5], half = 70, radius = 0): OffroadSite => ({ length, half, radius, lanes: () => lanes, gutter: 6.5 });
const { raid, quad, rally } = OFFROAD_CARS;
const near = (value: number, want: number, room: number, what = '') => assert.ok(Math.abs(value - want) <= room, `${what} ${value}, by hand ${want}`);
const peak = (poses: OffroadPose[], f: (q: OffroadPose) => number) => poses.reduce((a, b) => (f(b) > f(a) ? b : a));
const find = (p: OffroadSettings, at: OffroadSite, car: OffroadCar, kind: OffroadFindingKind) => judgeOffroad(p, at, car).find((f) => f.kind === kind)!;
/** One smooth log in the middle of a 60 mm patch that fades out: the car has all wheels on the road when it straddles it. */
const log = (height: number): OffroadSettings => ({ ...offroadStart('obst', 'logs'), offroadCount: 1, offroadHeight: height, offroadRough: 0, offroadFall: 0, offroadSlotSlope: 0, offroadRim: 'wall' });
/** A floor of 0.8 mm with a rim round it. */
const pad: OffroadSettings = { ...offroadStart('obst', 'tray'), offroadRough: 0 };

test('without a surface nothing moves', () => {
  for (const q of driveOffroad({ offroadKind: 'none' }, site(), raid, 0).poses)
    assert.deepEqual([q.front, q.rear, q.pitch, q.lean, q.drop, q.blade, q.clearance, q.climb], [0, 0, 0, 0, 0, 6, 5, 0]);
  assert.deepEqual(judgeOffroad({ offroadKind: 'none' }, site(), raid), []);
  assert.throws(() => driveOffroad(pad, site(), raid, 2), /no such lane/);
});
test('one log: the wheels go up it, the guide reaches down further and the belly passes over', () => {
  for (const [car, height] of [[raid, 5], [quad, 6], [rally, 3]] as const) {
    const { poses } = driveOffroad(log(height), site(), car, 0), top = peak(poses, (q) => q.front);
    near(top.front, height, 0.05); near(top.x, 0, 1);
    near(top.pitch, Math.atan(height / car.wheelbase) * 180 / Math.PI, 0.1, 'pitch');
    // The guide is before the axle, so the nose lifts it more than the wheels.
    const guide = height * (1 + car.guideAhead / car.wheelbase);
    near(top.drop, Math.min(car.guideTravel, guide), 0.1, 'drop');
    near(top.blade, 6 - Math.max(0, guide - car.guideTravel), 0.1, 'blade');
    // Half way over, all four wheels are back on the road.
    near(Math.min(...poses.map((q) => q.clearance)), car.clearance - height, 0.05, 'room');
  }
});
test('one log: the highest that passes is the room under the car', () => {
  assert.equal(highestFor(log(4), site(), raid), 5);
  assert.equal(highestFor(log(4), site(), rally), 1.5);
  assert.equal(highestFor(log(4), site(), { ...raid, clearance: 0 }), null);
  assert.equal(find(log(5), site(), raid, 'belly').severity, 'ok');
  assert.equal(find(log(5.2), site(), raid, 'belly').severity, 'warn');
});
test('a flat pad lifts the whole car, and one side only makes it lean', () => {
  const at = (p: OffroadSettings, car = raid as OffroadCar) => driveOffroad(p, site(), car, 1).poses.find((q) => Math.abs(q.x - 60) < 0.6)!;
  const q = at(pad);
  for (const v of [q.front, q.rear, q.drop]) near(v, OFFROAD_SKIN, 1e-6);
  near(q.pitch, 0, 1e-6); near(q.lean, 0, 1e-6);
  // The rim beside the slot is 4 mm and stands under the belly.
  near(q.clearance, 5 + 0.8 - 4, 1e-6);
  near(at({ ...pad, offroadWheels: 'outer' }, quad).lean, Math.atan(0.8 / 48) * 180 / Math.PI, 1e-6);
  near(at({ ...pad, offroadWheels: 'inner' }, quad).lean, -Math.atan(0.8 / 48) * 180 / Math.PI, 1e-6);
});
test('driven the other way, left is right', () => {
  const p = { ...pad, offroadWheels: 'outer' }, there = driveOffroad(p, site(), raid, 0), back = driveOffroad(p, site(), raid, 0, { reverse: true });
  assert.ok(there.poses[0].x < there.poses.at(-1)!.x && back.poses[0].x > back.poses.at(-1)!.x);
  const middle = (d: typeof there, x: number) => d.poses.find((q) => Math.abs(q.x - x) < 0.6)!;
  near(middle(back, -60).lean, -middle(there, 60).lean, 1e-6);
});
test('a long way up: the car stands on the slope and the guide stays in', () => {
  const p = { ...offroadStart('dunes', 'road'), offroadHill: 60, offroadHillPart: 'up', offroadRough: 0, offroadJoin: 100, offroadSlotSlope: 0, offroadFall: 0, offroadRim: 'wall' }, at = site(600);
  const { poses } = driveOffroad(p, at, raid, 0), q = peak(poses, (x) => x.pitch);
  // Two arcs over the 570 mm between the level ends: over the wheelbase around the middle it rises 60 (1 - 4 (1/2 - 47.5 / 570)2).
  near(q.pitch, Math.atan((60 * (1 - 4 * (0.5 - 47.5 / 570) ** 2)) / 95) * 180 / Math.PI, 0.1); near(q.x, 47.5, 4);
  // The wheels stand on the relief of the road, without the skin of a loose pad.
  const relief = offroadGround(p, at)(0, -32.5 + 29)[0] - OFFROAD_SKIN;
  near(q.drop, relief, 0.4); assert.equal(q.blade, 6);
  assert.equal(find(p, at, raid, 'climb').severity, 'ok');
  assert.equal(find({ ...p, offroadHill: 100 }, site(150), raid, 'climb').severity, 'warn');
});
test('a hill: guide and belly only feel its curve, so a longer hill leaves more room', () => {
  const p = { ...offroadStart('dunes', 'road'), offroadHill: 10, offroadRough: 0, offroadWave: 600 }, room = (length: number) => find(p, site(length), rally, 'belly').value;
  // The top is an arc over the half length less 15 mm: at half a wheelbase the road is 2 h (41 / run)2 lower.
  for (const length of [200, 400]) near(rally.clearance - room(length), 20 * (41 / (length / 2 - 15)) ** 2, 0.45, length + ' mm:');
  assert.ok(room(200) < 0 && room(400) > 0);
});
test('a step: the push against the wheel follows from its radius', () => {
  const p = { ...offroadStart('rocky', 'slabs'), offroadRun: 'patch', offroadLength: 60, offroadRough: 0, offroadSlotSlope: 0, offroadHeight: 6 }, g = offroadGround(p, site());
  const { poses } = driveOffroad(p, site(), raid, 0), first = poses.find((q) => q.climb > 1)!;
  const step = Math.max(...[-1, 1].flatMap((q) => [-0.4, 0, 0.4].map((t) => g(-30, -32.5 + q * (29 + t * 11))[0])));
  near(first.climb, Math.acos((11.5 - step) / 11.5) * 180 / Math.PI, 3);
  const f = find(p, site(), raid, 'climb');
  assert.equal(f.severity, 'warn'); assert.match(f.setting, /^offroad(Start|End)$/); near(Math.abs(f.x!), 30, 1.5); assert.match(f.message, /too steep/);
  assert.ok(find({ ...p, offroadStart: 'out', offroadEnd: 'out' }, site(), raid, 'climb').value < f.value);
  // The same step is easier for a larger wheel.
  assert.ok(find(p, site(), { ...raid, wheelRadius: 20 }, 'climb').value < f.value);
});
test('a crest: the speed at which the front takes off', () => {
  // Over half a car to either side, 5 mm: a circle of 47.5 x 47.5 / 10 = 226 mm, and v2 = g r.
  near(find(log(5), site(), raid, 'crest').value, Math.sqrt(9.81 * 0.2256), 0.05);
  assert.equal(find(log(5), site(), raid, 'crest').severity, 'ok');
  assert.equal(find({ ...offroadStart('dunes', 'road'), offroadHill: 25 }, site(), raid, 'crest').severity, 'warn');
});
test('in a corner the wheelbase is measured along the lane, not along the middle of the road', () => {
  const at = site((220 * Math.PI) / 3, [-32.5, 32.5], 70, 220), p = { ...log(5), offroadBend: 0 };
  for (const lane of [0, 1]) {
    const { poses } = driveOffroad(p, at, raid, lane), scale = (220 + at.lanes(0)[lane]) / 220;
    near(peak(poses, (q) => q.front).x, 0, 2); near(peak(poses, (q) => q.rear).x * scale, 95, 2.5);
  }
});
test('beyond its ends a surface runs on, fades out, or stops', () => {
  const on = offroadStart('dunes', 'flow'), d = driveOffroad(on, site(100), raid, 0), out = driveOffroad({ ...on, offroadStart: 'out', offroadEnd: 'out' }, site(100), raid, 0);
  assert.ok(Math.abs(d.poses[0].front - d.poses.at(-1)!.front) < 0.3, 'a row of the same piece');
  assert.ok(d.poses.every((q) => q.front > 0.5 && q.rear > 0.5));
  assert.equal(out.poses[0].front, 0); assert.equal(out.poses.at(-1)!.rear, 0);
});
test('the room beside the car: other lanes, railings, the edge of the road and the logs', () => {
  const dunes = offroadStart('dunes', 'flow'), widths = (p: OffroadSettings, at: OffroadSite, car: OffroadCar) => judgeOffroad(p, at, car).filter((f) => f.kind === 'width');
  assert.match(widths(dunes, site(), raid)[0].message, /side by side touch.*70 mm.*65 mm/);
  assert.equal(widths(dunes, site(), quad)[0].severity, 'ok');
  assert.equal(widths(dunes, site(200, [-40, 40], 85), raid)[0].severity, 'ok');
  assert.equal(widths(dunes, site(200, [0], 45), raid)[0].severity, 'ok');
  assert.match(widths(offroadStart('cross', 'bridge'), site(200, [0], 36), raid)[0].message, /railings/);
  assert.equal(widths(dunes, site(200, [0], 30), raid)[0].setting, 'offroadBanks');
  assert.equal(widths({ ...dunes, offroadBanks: 'both' }, site(200, [0], 30), raid)[0].severity, 'ok');
  assert.equal(widths({ ...offroadStart('cross', 'twin'), offroadTrack: 30 }, site(), quad)[0].setting, 'offroadTrack');
});
test('fine relief that will not show is told', () => {
  const p = offroadStart('sandy', 'ripples');
  assert.equal(find(p, site(), raid, 'relief').severity, 'ok');
  assert.equal(find({ ...p, offroadRough: 10 }, site(), raid, 'relief').severity, 'warn');
  assert.equal(find({ ...p, offroadHeight: 1 }, site(), raid, 'relief').severity, 'warn');
  assert.equal(find({ ...p, offroadRough: 0 }, site(), raid, 'relief').severity, 'ok');
});
test('the highest found passes and a little higher does not', () => {
  for (const [k, t] of [['dunes', 'steep'], ['cross', 'arch'], ['sandy', 'ruts']]) {
    const p = offroadStart(k, t), key = isHill(p) ? 'offroadHill' : 'offroadHeight', h = highestFor(p, site(), raid)!;
    const bad = (v: number) => judgeOffroad({ ...p, [key]: v }, site(), raid).some((f) => f.severity === 'warn' && !['width', 'relief'].includes(f.kind));
    assert.ok(h > OFFROAD_LIMITS[key][0] && !bad(h) && bad(h + 0.1), t + ' ' + h);
  }
});
test('every type gives plain answers for every car, on odd pieces too', () => {
  const kinds = Object.entries(OFFROAD_TYPES).filter(([k]) => k !== 'none').flatMap(([k, list]) => list.map(([t]) => [k, t] as const));
  const squeezed: OffroadSite = { ...site(150, [-32.5, 32.5], 70), lanes: (s) => [-32.5 + 6 * Math.cos(s / 40), 32.5 - 6 * Math.cos(s / 40)] };
  for (const [i, [k, t]] of kinds.entries()) {
    const p = offroadStart(k, t), at = isHill(p) ? site(100) : [site(100), squeezed, site(80, [-32.5, 32.5], 70, 90)][i % 3], list = judgeOffroad(p, at, [raid, quad, rally][i % 3]);
    for (const kind of ['guide', 'braid', 'belly', 'climb', 'lean', 'crest', 'width', 'relief']) assert.ok(list.some((f) => f.kind === kind), t + ' ' + kind);
    for (const f of list) assert.ok(!/NaN|undefined|-\d/.test(f.message) && !Number.isNaN(f.value), t + ': ' + f.message);
  }
});
test('a car of your own is checked', () => {
  for (const car of Object.values(OFFROAD_CARS)) assert.doesNotThrow(() => validateOffroadCar(car));
  assert.equal(offroadCar({ clearance: 6, name: 'Mine' }).clearance, 6);
  for (const [key, [low, high]] of Object.entries(OFFROAD_CAR_LIMITS)) for (const v of [low - 1, high + 1, NaN]) assert.throws(() => offroadCar({ [key]: v }), /must be between/);
  assert.throws(() => offroadCar({ wheelbase: 42, wheelRadius: 22 }), /wheels would touch/);
  assert.throws(() => offroadCar({ trackWidth: 25, tyreWidth: 25 }), /tyres would touch/);
  assert.throws(() => offroadCar({ width: 50 }), /narrower/);
});
