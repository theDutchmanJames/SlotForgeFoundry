// What a slot car makes of an off-road piece. Only ever a warning: whether to
// print it is up to the user.
//
// The wheels carry the car; the guide hangs from its chassis or from a drop
// arm. The car follows the slot and cannot steer round anything. On loose pads
// the slot stays low while the car rises, so the guide has to reach down. On a
// hill the slot rises too, and only the curve of the road over the length of
// the car takes the guide away from it.
//
// Simplified, and untested on real track:
//   - the car creeps: no bouncing, no springs, tyres that do not squash. Only
//     the crest looks at speed;
//   - the chassis is stiff and lies on the mean of its four wheels, though a
//     stiff car on uneven ground really stands on three;
//   - its underside is flat and reaches from axle to axle. The nose and the
//     tail are left out, and so is the push of the guide against the road at
//     the foot of a hill;
//   - magnets are left out. Lifted a few millimetres they hold next to nothing,
//     so nothing here counts on them;
//   - in a corner the rear wheels cut inside, as they do at walking pace. A
//     fast car slides its tail out, back over the line of the front wheels.
import { hillAt, hillRelief } from './offroad-hill.ts';
import { hasOffroad, isHill, offroadBankOn, offroadLanes, offroadSettings, OFFROAD_LIMITS, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { offroadGround, offroadSpan, offroadStrips, type Ground, type OffroadSite } from './offroad-surface.ts';

export interface OffroadCar {
  name: string;
  /** Front axle to rear axle. */
  wheelbase: number;
  wheelRadius: number;
  /** Between the middles of the left and right tyres. */
  trackWidth: number;
  tyreWidth: number;
  /** Room under the belly on a flat road. */
  clearance: number;
  /** How far the guide can drop below its normal place. */
  guideTravel: number;
  /** How deep the blade sits in the slot on a flat road. */
  guideDepth: number;
  /** From the front axle to the middle of the guide; forwards is positive. */
  guideAhead: number;
  /** Over everything. */
  width: number;
}
/** Sizes from raid and rally rules; arm travel and the place of the guide are estimates. */
export const OFFROAD_CARS: Readonly<Record<'raid' | 'quad' | 'rally', Readonly<OffroadCar>>> = Object.freeze({
  raid: { name: 'Raid car with drop arm', wheelbase: 95, wheelRadius: 11.5, trackWidth: 58, tyreWidth: 11, clearance: 5, guideTravel: 10, guideDepth: 6, guideAhead: 8, width: 70 },
  quad: { name: 'Quad with drop arm', wheelbase: 71, wheelRadius: 11, trackWidth: 48, tyreWidth: 11, clearance: 8, guideTravel: 10, guideDepth: 6, guideAhead: 8, width: 60 },
  rally: { name: 'Rally car', wheelbase: 82, wheelRadius: 10.2, trackWidth: 52, tyreWidth: 9, clearance: 1.5, guideTravel: 1.5, guideDepth: 6, guideAhead: 8, width: 62 },
});
export const OFFROAD_CAR_LIMITS = Object.freeze({
  wheelbase: [40, 160, 'The distance between the axles'],
  wheelRadius: [5, 25, 'The wheel radius'],
  trackWidth: [25, 90, 'The distance between the left and right wheels'],
  tyreWidth: [2, 25, 'The tyre width'],
  clearance: [0, 25, 'The room under the car'],
  guideTravel: [0, 40, 'How far the guide can drop'],
  guideDepth: [2, 12, 'The depth of the guide'],
  guideAhead: [-40, 40, 'The place of the guide'],
  width: [30, 110, 'The width of the car'],
} as const);
/** The user's own car over a ready one. Values that do not belong to a car are refused. */
export function offroadCar(own: Partial<OffroadCar>, base: OffroadCar = OFFROAD_CARS.raid): OffroadCar {
  const car = { ...base, ...own };
  validateOffroadCar(car);
  return car;
}
export function validateOffroadCar(car: OffroadCar) {
  if (typeof car.name !== 'string') throw Error('Give the car a name.');
  for (const [key, [low, high, name]] of Object.entries(OFFROAD_CAR_LIMITS) as [keyof typeof OFFROAD_CAR_LIMITS, readonly [number, number, string]][])
    if (!Number.isFinite(car[key]) || car[key] < low || car[key] > high) throw Error(`${name} must be between ${low} and ${high} mm.`);
  if (car.wheelbase <= 2 * car.wheelRadius) throw Error('The front and rear wheels would touch. Make the wheels smaller or the car longer.');
  if (car.trackWidth <= car.tyreWidth) throw Error('The left and right tyres would touch. Make them narrower or further apart.');
  if (car.width < car.trackWidth) throw Error('The car cannot be narrower than the distance between its wheels.');
}

/** Least blade that keeps a car in its slot. */
export const BLADE_LEFT = 2;
/** The braids under a guide are springy: they still touch when the guide floats this high. */
export const BRAID_SPRING = 1;
/** A wheel climbs until the ground pushes back at about this angle: rubber with a grip of 1, half the weight on the driven wheels. */
export const CLIMB_ANGLE = 45;
/** The whole car on a slope: only the rear wheels pull. */
export const SLOPE_ANGLE = 25;
export const LEAN_ANGLE = 6;
/** In a corner the car already wants to roll over. */
export const LEAN_ANGLE_BEND = 4;
/** A brisk car on rough ground, m/s: 140 km/h at 1:32. Below this speed the front must not take off. */
export const CREST_SPEED = 1.2;
/** Relief lower than this does not show from a 0.4 mm nozzle. */
export const RELIEF_SEEN = 0.4;
/** How far railings and low walls reach in from the edge of the road. */
const RAIL = 1.2;
/** What the wheels roll over beside the slot: the pads, or on a hill the relief of the road itself. */
const groundOf = (p: OffroadInput, site: OffroadSite): Ground => {
  if (!isHill(p)) return offroadGround(p, site);
  const relief = hillRelief(p, site);
  return (s, v) => [relief(s, v), 0];
};

const { min, max, abs, floor, round, sqrt, sin, asin, atan, PI } = Math;
const DEG = 180 / PI;

/** The car at one place. Heights are lifts above where it stands on a flat road, all in mm; angles in degrees. */
export interface OffroadPose {
  /** The front axle, along the middle of the road from the middle of the piece. */
  x: number;
  front: number;
  rear: number;
  /** Front left, front right, rear left, rear right, seen in the direction the car drives. */
  wheels: [number, number, number, number];
  /** Nose up is positive. */
  pitch: number;
  /** Left side up is positive. */
  lean: number;
  /** How far the guide hangs below its normal place on the car. */
  drop: number;
  /** What is left of the blade in the slot. */
  blade: number;
  /** How far the guide floats above the road once it can drop no further. */
  float: number;
  /** Least room under the car; below 0 it touches. */
  clearance: number;
  /** Steepest push back against a wheel, and where that wheel touches the ground. */
  climb: number;
  climbAt: number;
}
export interface OffroadDrive {
  lane: number;
  reverse: boolean;
  poses: OffroadPose[];
  /** The ground for a side view: highest under the left and the right wheels, and the bottom line of the slot's road. */
  ground: { x: number; left: number; right: number; road: number }[];
}
export interface DriveOptions {
  /** Drive from the far end of the piece to its start. */
  reverse?: boolean;
  /** Distance between two poses, mm. */
  step?: number;
}

/** Heights along one line, every `h` mm along the lane, from `from`. */
interface Line { z: Float64Array; from: number; h: number }
const read = ({ z, from, h }: Line, x: number) => {
  const q = max(0, min(z.length - 1, (x - from) / h)), i = min(z.length - 2, floor(q));
  return z[i] + (z[i + 1] - z[i]) * (q - i);
};

/** The ground of one lane as the car meets it, read once for both directions. */
interface Lane {
  /** Along the lane for each mm along the middle of the road. */
  scale: number;
  length: number;
  start: number;
  end: number;
  runsOn: boolean;
  road: Line;
  /** Under the front tyres, outside / left first, and under the rear ones for either direction. */
  tyres: [Line, Line];
  rear: [Line, Line];
  belly: { v: number; line: Line }[];
}
const TYRE = [-0.4, 0, 0.4];

function readLane(p: OffroadInput, site: OffroadSite, car: OffroadCar, lane: number, ground: Ground | null): Lane {
  const o = offroadSettings(p), L = site.length, hill = isHill(p), [a, b] = offroadSpan(o, L);
  const mid = site.lanes(0)[lane], scale = site.radius ? (site.radius + mid) / site.radius : 1, length = L * scale;
  const n = max(2, round(length)), h = length / n, reach = car.wheelbase + abs(car.guideAhead) + 2 * car.wheelRadius + 4, extra = Math.ceil(reach / h);
  const whole = o.offroadRun !== 'patch', on = [whole && o.offroadStart === 'on', whole && o.offroadEnd === 'on'], runsOn = !hill && !!ground && on[0] && on[1];
  const still = [-0.5, -0.25, 0.25, 0.5].every((t) => site.lanes(t * L).every((v, i) => abs(v - site.lanes(0)[i]) < 1e-9)), first = still && ground ? offroadStrips(o, site) : [];
  const spots = Array.from({ length: n + 1 }, (_, i) => {
    const s = max(-L / 2, min(L / 2, (i / n - 0.5) * L));
    return { s, slot: still ? mid : site.lanes(s)[lane], strips: still || !ground ? first : offroadStrips(o, site, s), in: s >= a - 1e-9 && s <= b + 1e-9 };
  });
  // Beyond the edge of the road: a side piece carries on at the same height, else there is only plain road or border.
  const banks = { outer: offroadBankOn(o, 'outer'), inner: offroadBankOn(o, 'inner') };
  const at = (i: number, u: number) => {
    const { s, slot, strips, in: inside } = spots[i];
    if (!ground || !inside) return 0;
    let v = slot + u;
    if (v > site.half && banks.outer) v = site.half;
    if (v < -site.half && banks.inner) v = -site.half;
    return strips.some((q) => v >= q.from && v <= q.to) ? max(0, ground(s, v)[0]) : 0;
  };
  /**
   * Beyond the ends lies a piece we do not know. A surface that runs on at both
   * ends meets the same one again, as in a row of them. One open end keeps its
   * height, a faded end or a patch leaves the plain road.
   */
  const extend = (z: Float64Array, edge: (d: number, end: 0 | 1) => number): Line => {
    const out = new Float64Array(n + 1 + 2 * extra);
    for (let i = -extra; i <= n + extra; i++) out[i + extra] = i < 0 ? edge(-i, 0) : i > n ? edge(i - n, 1) : z[i];
    return { z: out, from: -length / 2 - extra * h, h };
  };
  const line = (us: number[]): Line => {
    const z = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) for (const u of us) z[i] = max(z[i], at(i, u));
    return extend(z, (d, end) => (runsOn ? (end ? z[d % n] : z[(n - (d % n)) % n]) : on[end] ? z[end ? n : 0] : 0));
  };
  const up = new Float64Array(n + 1);
  if (hill) for (let i = 0; i <= n; i++) up[i] = hillAt(p, L, (i / n) * L);
  // The high end of a way up meets a way down, and the other way round.
  const road = extend(up, (d, end) => { const top = up[end ? n : 0]; return top > 0.05 ? up[end ? max(0, n - d) : min(n, d)] : 0; });
  const side = (shift: number) => [1, -1].map((q) => line(TYRE.map((t) => shift + q * (car.trackWidth / 2 + t * car.tyreWidth)))) as [Line, Line];
  const tyres = side(0), r = site.radius ? site.radius + mid : 0, cut = r ? sqrt(max(0, r * r - car.wheelbase ** 2)) - r : 0;
  const inner = car.trackWidth / 2 - car.tyreWidth / 2 - 1, edge = min(inner, site.gutter + o.offroadFree + 1), belly = (inner - edge < 2 ? [inner] : [edge, (edge + inner) / 2, inner])
    .flatMap((v) => [v, -v]).map((v) => ({ v, line: line([v]) }));
  belly.push({ v: 0, line: line([0]) });
  return { scale, length, start: a * scale, end: b * scale, runsOn, road, tyres, rear: cut ? side(cut) : tyres, belly };
}

/** The wheels are rolled in finer steps than the ground was read: the first touch of a step is the steepest. */
const FINE = 4;
/** How high a wheel stands at each place along its line, and how far ahead of its axle it touches. */
function roll(ground: Line, road: Line, radius: number): { lift: Line; touch: Line } {
  const h = ground.h / FINE, n = (ground.z.length - 1) * FINE + 1, z = new Float64Array(n), lift = new Float64Array(n), touch = new Float64Array(n), k = floor(radius / h);
  for (let i = 0; i < n; i++) { const a = floor(i / FINE), t = (i % FINE) / FINE, b = t ? a + 1 : a; z[i] = (ground.z[a] + road.z[a]) * (1 - t) + (ground.z[b] + road.z[b]) * t; }
  const round = Float64Array.from({ length: k + 1 }, (_, d) => radius - sqrt(max(0, radius * radius - (d * h) ** 2)));
  for (let i = 0; i < n; i++) {
    let best = z[i], where = 0;
    for (let d = 1; d <= k; d++) {
      if (i + d < n && z[i + d] - round[d] > best + 1e-9) { best = z[i + d] - round[d]; where = d; }
      if (i >= d && z[i - d] - round[d] > best + 1e-9) { best = z[i - d] - round[d]; where = -d; }
    }
    lift[i] = best; touch[i] = where * h;
  }
  return { lift: { z: lift, from: ground.from, h }, touch: { z: touch, from: ground.from, h } };
}
/** How far ahead a wheel touches at most between here and half a step to either side: a first touch lasts only an instant. */
function furthest({ z, from, h }: Line, x: number, dir: number, half: number) {
  let most = 0;
  for (let i = max(0, Math.ceil((x - half - from) / h)), end = min(z.length - 1, floor((x + half - from) / h)); i <= end; i++) most = max(most, dir * z[i]);
  return most;
}

type Wheel = ReturnType<typeof roll>;
interface Rolled { lane: Lane; front: Wheel[]; rear: Wheel[] }
function rollLane(p: OffroadInput, site: OffroadSite, car: OffroadCar, index: number, ground: Ground | null): Rolled {
  const lane = readLane(p, site, car, index, ground), front = lane.tyres.map((l) => roll(l, lane.road, car.wheelRadius));
  return { lane, front, rear: lane.rear === lane.tyres ? front : lane.rear.map((l) => roll(l, lane.road, car.wheelRadius)) };
}
/** From where to where the front axle goes: until the rear wheels are over it too. */
function route({ start, end, runsOn }: Lane, car: OffroadCar, dir: number): [number, number] {
  if (runsOn) return dir > 0 ? [start, end] : [end, start];
  const before = car.wheelRadius + 2, after = car.wheelbase + car.wheelRadius + 2;
  return dir > 0 ? [start - before, end + after] : [end + before, start - after];
}
function poseAt({ lane, front, rear }: Rolled, car: OffroadCar, x: number, dir: number, step: number): OffroadPose {
  const back = x - dir * car.wheelbase, [o, i] = dir > 0 ? [0, 1] : [1, 0];
  const wheels: OffroadPose['wheels'] = [read(front[o].lift, x), read(front[i].lift, x), read(rear[o].lift, back), read(rear[i].lift, back)];
  const f = (wheels[0] + wheels[1]) / 2, r = (wheels[2] + wheels[3]) / 2, roll = (wheels[0] + wheels[2] - wheels[1] - wheels[3]) / 2 / car.trackWidth;
  // Height of the chassis at a place along the car, measured back from the front axle.
  const chassis = (d: number) => f + ((r - f) * d) / car.wheelbase;
  const guide = chassis(-car.guideAhead) - read(lane.road, x + dir * car.guideAhead), float = max(0, guide - car.guideTravel);
  let room = Infinity;
  for (const { v, line } of lane.belly)
    for (let d = 0; d <= car.wheelbase; d += 2) {
      const at = x - dir * d;
      room = min(room, car.clearance + chassis(d) + roll * v * dir - read(line, at) - read(lane.road, at));
    }
  let ahead = 0, touch = x;
  for (const [wheel, at] of [[front[0], x], [front[1], x], [rear[0], back], [rear[1], back]] as const) {
    const far = furthest(wheel.touch, at, dir, max(step, lane.road.h) / 2);
    if (far > ahead) { ahead = far; touch = at + dir * far; }
  }
  return {
    x: x / lane.scale, front: f, rear: r, wheels, pitch: atan((f - r) / car.wheelbase) * DEG, lean: atan(roll) * DEG,
    drop: max(0, min(car.guideTravel, guide)), blade: max(0, car.guideDepth - float), float, clearance: room, climb: asin(min(1, ahead / car.wheelRadius)) * DEG, climbAt: touch / lane.scale,
  };
}
function drive(rolled: Rolled, car: OffroadCar, index: number, { reverse = false, step = 1 }: DriveOptions): OffroadDrive {
  const { lane } = rolled, dir = reverse ? -1 : 1, [from, to] = route(lane, car, dir), n = max(1, Math.ceil(abs(to - from) / max(0.25, step))), apart = abs(to - from) / n;
  const poses = Array.from({ length: n + 1 }, (_, i) => poseAt(rolled, car, from + ((to - from) * i) / n, dir, apart));
  const [left, right] = reverse ? [lane.tyres[1], lane.tyres[0]] : lane.tyres;
  const ground = Array.from(lane.road.z, (road, i) => ({ x: (lane.road.from + i * lane.road.h) / lane.scale, left: road + left.z[i], right: road + right.z[i], road }));
  return { lane: index, reverse, poses, ground };
}
/** Drives the car over the piece in one lane (counted from 0), for a side view. */
export function driveOffroad(p: OffroadInput, site: OffroadSite, car: OffroadCar, lane: number, options: DriveOptions = {}): OffroadDrive {
  if (!(lane in site.lanes(0))) throw Error('This piece has no such lane.');
  return drive(rollLane(p, site, car, lane, hasOffroad(p) ? groundOf(p, site) : null), car, lane, options);
}

export type OffroadFindingKind = 'guide' | 'braid' | 'belly' | 'climb' | 'lean' | 'crest' | 'width' | 'relief';
export interface OffroadFinding {
  kind: OffroadFindingKind;
  severity: 'ok' | 'warn';
  message: string;
  /** The setting that helps most: of the off-road surface, or `laneSpacing` or `width` of the piece. */
  setting: keyof OffroadSettings | 'laneSpacing' | 'width';
  /** What was measured: mm, degrees, or m/s for a crest. */
  value: number;
  /** Where it is worst: the lane from 0, and the front axle, or the wheel itself for a step it cannot climb. */
  lane?: number;
  x?: number;
}
const mm = (v: number) => String(round(v * 10) / 10) + ' mm';

interface Worst { value: number; lane: number; x: number }
interface Measured { blade: Worst; float: Worst; room: Worst; climb: Worst; pitch: Worst; lean: Worst; speed: Worst }
/** The worst of every lane that carries the surface, driven both ways: a piece can be laid either way round. */
function measure(p: OffroadInput, site: OffroadSite, car: OffroadCar, ground: Ground): Measured {
  const start = (value: number): Worst => ({ value, lane: 0, x: 0 });
  const w: Measured = { blade: start(car.guideDepth), float: start(0), room: start(car.clearance), climb: start(0), pitch: start(0), lean: start(0), speed: start(Infinity) };
  for (const index of offroadLanes(p, site.lanes(0).length)) {
    const rolled = rollLane(p, site, car, index, ground), { scale } = rolled.lane, base = car.wheelbase / 2;
    const front = (x: number) => (read(rolled.front[0].lift, x) + read(rolled.front[1].lift, x)) / 2;
    for (const reverse of [false, true])
      for (const q of drive(rolled, car, index, { reverse }).poses) {
        const more = (key: keyof Measured, value: number, x = q.x) => { if (value > w[key].value + 1e-9) w[key] = { value, lane: index, x }; };
        const less = (key: keyof Measured, value: number) => { if (value < w[key].value - 1e-9) w[key] = { value, lane: index, x: q.x }; };
        less('blade', q.blade); more('float', q.float); less('room', q.clearance); more('climb', q.climb, q.climbAt); more('pitch', abs(q.pitch)); more('lean', abs(q.lean));
        // How round the crest is over half a car to either side; a shorter bump is a knock, not a jump.
        const x = q.x * scale, bend = (2 * front(x) - front(x - base) - front(x + base)) / base ** 2;
        if (bend > 1e-6 && !reverse) less('speed', sqrt(9810 / bend) / 1000);
      }
  }
  return w;
}

/** What the height of the surface changes. The width of the car and the relief are looked at apart. */
function heightFindings(p: OffroadInput, site: OffroadSite, w: Measured): OffroadFinding[] {
  const o = offroadSettings(p), hill = isHill(p), height = hill ? 'offroadHill' : 'offroadHeight', out: OffroadFinding[] = [], [a, b] = offroadSpan(o, site.length);
  const add = (kind: OffroadFindingKind, bad: boolean, at: Worst, setting: OffroadFinding['setting'], good: string, wrong: string) =>
    out.push({ kind, severity: bad ? 'warn' : 'ok', message: bad ? wrong : good, setting, value: at.value, lane: at.lane, x: at.x });
  // The height helps most in nearly every case, more than the length of the waves or the height between the wheels.
  add('guide', w.blade.value < BLADE_LEFT, w.blade, height, `The guide stays in the slot: at least ${mm(w.blade.value)} deep.`,
    w.blade.value > 0 ? `The guide nearly leaves the slot: only ${mm(w.blade.value)} is left in it.` : 'The guide comes out of the slot.');
  add('braid', w.float.value > BRAID_SPRING, w.float, height, 'The guide keeps touching the braid.', `The guide lifts ${mm(w.float.value)} off the braid: the car loses power there.`);
  add('belly', w.room.value < -0.01, w.room, height, `The underside stays free: at least ${mm(w.room.value)}.`, `The underside of the car touches: it needs ${mm(max(0.1, -w.room.value))} more room.`);
  // A patch that stops short leaves a step: it should fade out.
  const x = w.climb.x, at = [abs(x - a) < 3 ? o.offroadStart : '', abs(x - b) < 3 ? o.offroadEnd : ''], step = o.offroadRun === 'patch' && !hill;
  const steep = w.climb.value > CLIMB_ANGLE, long = w.pitch.value > SLOPE_ANGLE;
  add('climb', steep || long, steep || !long ? w.climb : w.pitch, step && at[0] === 'on' ? 'offroadStart' : step && at[1] === 'on' ? 'offroadEnd' : height,
    `The wheels can climb it: ${round(w.climb.value)}° at most.`,
    steep ? `A step is too steep for the wheels: ${round(w.climb.value)}°, and about ${CLIMB_ANGLE}° is the most they climb.` : `The car stands too steep: ${round(w.pitch.value)}°. Its wheels may slip.`);
  const most = site.radius ? LEAN_ANGLE_BEND : LEAN_ANGLE;
  add('lean', w.lean.value > most, w.lean, o.offroadWheels !== 'both' ? 'offroadWheels' : o.offroadType === 'logs' && o.offroadStagger ? 'offroadStagger' : height,
    `The car leans ${round(w.lean.value)}° at most.`, `The car leans ${round(w.lean.value)}° to one side${site.radius ? ' in the bend' : ''}: it may roll over or be thrown out of the slot.`);
  add('crest', w.speed.value < CREST_SPEED, w.speed, height, 'A brisk car stays on the ground.',
    `Sharp crest: above about ${(floor(w.speed.value * 10) / 10).toFixed(1)} metres a second the front takes off, and the guide with it.`);
  return out;
}

/** Is there room for the car beside other cars and beside what stands along the road? */
function widthFindings(p: OffroadInput, site: OffroadSite, car: OffroadCar): OffroadFinding[] {
  const o = offroadSettings(p), out: OffroadFinding[] = [], L = site.length;
  const warn = (message: string, setting: OffroadFinding['setting'], value: number, lane?: number) => out.push({ kind: 'width', severity: 'warn', message, setting, value, ...(lane === undefined ? {} : { lane }) });
  let gap = Infinity, edge = Infinity, close = 0, near = 0;
  const on = offroadLanes(o, site.lanes(0).length);
  for (const s of [-0.5, -0.25, 0, 0.25, 0.5].map((t) => t * L)) {
    const at = site.lanes(s);
    for (const i of on) {
      at.forEach((v, j) => { if (j !== i && abs(v - at[i]) < gap) { gap = abs(v - at[i]); close = i; } });
      for (const q of ['outer', 'inner'] as const) {
        const room = site.half - (q === 'outer' ? at[i] : -at[i]);
        if (!offroadBankOn(o, q) && room < edge) { edge = room; near = i; }
      }
    }
  }
  if (gap < car.width) warn(`Two cars side by side touch: they are ${mm(car.width)} wide and the lanes ${mm(gap)} apart.`, 'laneSpacing', gap - car.width, close);
  const rails = o.offroadRails && ['bridge', 'planks', 'arch'].includes(o.offroadType);
  if (rails && edge - RAIL < car.width / 2) warn(`The car rubs along the ${o.offroadType === 'arch' ? 'low walls' : 'railings'}: it needs ${mm(car.width / 2 + RAIL - edge)} more room.`, 'offroadRails', edge - RAIL - car.width / 2, near);
  const tyre = (car.trackWidth + car.tyreWidth) / 2;
  if (edge < tyre) warn(`The outer wheels run ${mm(tyre - edge)} over the edge of the road.`, isHill(o) || o.offroadRun === 'patch' || o.offroadWidth === 'strip' ? 'width' : 'offroadBanks', edge - tyre, near);
  // Two logs side by side under each wheel: the middle of the tyre has to be on them.
  const beside = abs(car.trackWidth - o.offroadTrack) / 2 - o.offroadSize;
  if (o.offroadType === 'twin' && beside > 0) warn('The wheels run beside the logs. Set the distance between the wheels to that of this car.', 'offroadTrack', -beside);
  if (!out.length) out.push({ kind: 'width', severity: 'ok', message: 'The car has room on both sides.', setting: 'laneSpacing', value: min(gap - car.width, edge - tyre) });
  return out;
}

/** How deep the fine relief is: the ground with it less the same ground without, over short stretches. */
function reliefFinding(p: OffroadInput, site: OffroadSite, rough: Ground): OffroadFinding {
  const o = offroadSettings(p), ok = (message: string, value: number): OffroadFinding => ({ kind: 'relief', severity: 'ok', message, setting: 'offroadRough', value });
  if (!o.offroadRough) return ok('The surface is smooth.', 0);
  if (o.offroadType === 'tray') return ok('The tray has a plain floor to fill.', 0);
  const plain = groundOf({ ...o, offroadRough: 0 }, site), [a, b] = offroadSpan(o, site.length), seen: number[] = [];
  // Clear of the sloped edges, where the relief dies out.
  for (const { from, to } of offroadStrips(o, site))
    for (let i = 1; i < 8; i++)
      for (const t of [0.35, 0.5, 0.65]) {
        const s = a + ((b - a) * i) / 8, v = from + (to - from) * t;
        let low = Infinity, high = -Infinity;
        for (let k = 0; k < 10; k++) { const x = s + k * 0.6 - 3, y = v + sin(k * 2.4) * 1.5, z = rough(x, y)[0] - plain(x, y)[0]; low = min(low, z); high = max(high, z); }
        seen.push(high - low);
      }
  seen.sort((x, y) => x - y);
  // Between stones there may be none, so what counts is the more marked part.
  const depth = seen[floor(seen.length * 0.8)] ?? 0;
  if (depth >= RELIEF_SEEN - 0.005) return ok(`The fine relief is about ${mm(depth)} deep and will show.`, depth);
  return { kind: 'relief', severity: 'warn', message: `The fine relief is only about ${depth.toFixed(1)} mm deep: a normal 0.4 mm nozzle will hardly show it.`, setting: o.offroadRough < 100 ? 'offroadRough' : 'offroadHeight', value: depth };
}

/** What this car meets on the piece: one finding of each kind (of width more, if more is wrong), worst case over all lanes with a surface. */
export function judgeOffroad(p: OffroadInput, site: OffroadSite, car: OffroadCar): OffroadFinding[] {
  if (!hasOffroad(p)) return [];
  const ground = groundOf(p, site);
  return [...heightFindings(p, site, measure(p, site, car, ground)), ...widthFindings(p, site, car), reliefFinding(p, site, ground)];
}

/**
 * The highest surface, or hill, that this car gets over without a warning, down
 * to 0.1 mm; null if even the lowest is too much. Room beside the car and fine
 * relief do not count: no height mends the first, and the second wants more of
 * it. On rough ground a higher one may now and then pass again; the search stops
 * below the first it finds wrong.
 */
export function highestFor(p: OffroadInput, site: OffroadSite, car: OffroadCar): number | null {
  if (!hasOffroad(p)) return null;
  const key = isHill(p) ? 'offroadHill' : 'offroadHeight', [least, most] = OFFROAD_LIMITS[key];
  const passes = (tenths: number) => { const q = { ...p, [key]: tenths / 10 }; return heightFindings(q, site, measure(q, site, car, groundOf(q, site))).every((f) => f.severity === 'ok'); };
  let low = least * 10, high = most * 10;
  if (!passes(low)) return null;
  if (passes(high)) return most;
  while (high - low > 1) { const mid = (low + high) >> 1; if (passes(mid)) low = mid; else high = mid; }
  return low / 10;
}
