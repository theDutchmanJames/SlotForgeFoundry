// A digital lane change: a straight road whose cars can cross from one slot
// to the next. Each crossing slot leaves its lane at a flipper (the pit
// lane's blade, pitTurnoutProfile) and joins the other lane at a fixed merge.
// An infrared receiver in the slot floor before each flipper reads the car.
//
// Every lane of a digital track carries the same supply, so a crossing slot
// joins braid strips of the two lanes freely. A strip that reaches an end of
// the piece is fed from the next piece; one cut off at both ends, on an
// island, is fed by a wire under the road from a strip of the same side.
import { offsets } from './special-junction-paths.ts';
import { pitActuatorSpec, pitTurnoutProfile } from './pit-turnout.ts';
import { braidDistance, braidEndDistance, makeRail, validateBraidDistances, wireOpening, xStation } from './pit-braids.ts';
import { measuredLane } from './import-track.ts';
import { turnoutDriveLayout, TURNOUT_DRIVE, validateTurnoutDrive } from './turnout-drive.ts';
import { PIT_MOTOR_DEFAULTS, validatePitMotorSettings } from './pit-motor-settings.ts';
import { braidSpan } from './solids.ts';
import type { Jumper, Rail, MeasuredLane } from './pit-braids.ts';
import type { JunctionPiece } from './special-junction-paths.ts';
import type { Vec2 } from '../types.ts';

/** The crossings a lane change can have. */
export const LANE_CHANGE_LAYOUTS = Object.freeze([
  ['single', 'Single · one way'],
  ['double', 'Double · there and back'],
  ['cross', 'Double · crossing in an X'],
  ['overtake', 'Overtaking zone'],
  ['weave', 'Weave · every lane'],
] as const);

export const LANE_CHANGE_DEFAULTS = Object.freeze({
  changeLayout: 'single' as string,
  side: 'left' as string,
  fromLane: 1,
  crossingLength: 330,
  passLength: 300,
  irSensor: true,
  sensorSize: 3.2,
  sensorLead: 40,
  turnoutPosition: 'main' as string,
  pitContactMode: 'wire' as string,
  ...PIT_MOTOR_DEFAULTS,
  motorMount: true,
  motorStroke: TURNOUT_DRIVE.stroke,
});

export const LANE_CHANGE_LIMITS = Object.freeze({
  crossingLength: [120, 2000],
  passLength: [60, 3000],
  sensorSize: [1.5, 10],
  sensorLead: [5, 300],
});

// Room on the road before the first sensor and after the last merge, for
// the joints at the ends; and between two crossings one after the other.
const START_ROOM = 30,
  END_ROOM = 40,
  BETWEEN = 70;

/** A lane change's settings, every one set. */
export type LaneChangeSettings = typeof LANE_CHANGE_DEFAULTS;

// any: a piece's special settings, from saved data; checked in validateLaneChange.
export function laneChangeSettings(special: any): LaneChangeSettings {
  return Object.fromEntries(Object.entries(LANE_CHANGE_DEFAULTS).map(([key, value]) =>
    [key, special[key] === undefined ? value : special[key]])) as LaneChangeSettings;
}

/** One rise or fall of a crossing slot, or a straight run. */
interface Leg { x0: number; x1: number; y0: number; y1: number }
/** A crossing slot: from a lane, by its legs, into a lane. */
export interface Crossing {
  from: number;
  to: number;
  sign: number;
  legs: Leg[];
  xs: number;
  xe: number;
  /** The side of the lane it joins that it comes from. */
  mergeSide: number;
  /** Where it crosses another crossing slot, in an X, and how far either side of that its braid strips stop. */
  cross?: { x: number; gap: number };
  points: Vec2[];
}

const ease = (t: number) => t * t * (3 - 2 * t);

function legY(leg: Leg, x: number) {
  if (leg.x1 === leg.x0) return leg.y1;
  return leg.y0 + (leg.y1 - leg.y0) * ease(Math.max(0, Math.min(1, (x - leg.x0) / (leg.x1 - leg.x0))));
}

/** Where a crossing slot lies across the road at x. */
export function crossingY(c: Pick<Crossing, 'legs'>, x: number) {
  const leg = c.legs.find((l) => x <= l.x1) ?? c.legs.at(-1)!;
  return legY(leg, x);
}

function legPoints(leg: Leg): Vec2[] {
  if (leg.y0 === leg.y1) return [[leg.x0, leg.y0], [leg.x1, leg.y1]];
  const n = Math.max(48, Math.ceil((leg.x1 - leg.x0) / 3));
  return Array.from({ length: n + 1 }, (_, i): Vec2 => {
    const x = leg.x0 + ((leg.x1 - leg.x0) * i) / n;
    return [x, legY(leg, x)];
  });
}

/** The lanes each crossing goes between, in order along the road, and in which stage. */
function plan(p: JunctionPiece, s: LaneChangeSettings) {
  const n = p.lanes;
  const sign = s.side === 'left' ? 1 : -1;
  const a = s.fromLane - 1,
    b = a + sign;
  if (s.changeLayout === 'weave') {
    if (n < 3) throw Error('A weave needs three lanes or more. Choose another layout for a two-lane pack.');
    return [
      Array.from({ length: n - 1 }, (_, i) => ({ from: i, to: i + 1 })),
      Array.from({ length: n - 1 }, (_, i) => ({ from: i + 1, to: i })),
    ];
  }
  if (!(Number.isInteger(s.fromLane) && a >= 0 && a < n))
    throw Error('Choose a lane from 1 to ' + n + ' for the lane change to leave.');
  if (b < 0 || b >= n)
    throw Error('Lane ' + s.fromLane + ' has no lane to its ' + s.side + '. Choose the other side or another lane.');
  if (s.changeLayout === 'double') return [[{ from: a, to: b }], [{ from: b, to: a }]];
  // Both lanes at once: the two crossing slots cross each other in the middle.
  if (s.changeLayout === 'cross') return [[{ from: a, to: b }, { from: b, to: a }]];
  if (s.changeLayout === 'overtake') return [[{ from: a, to: a, pass: b }]];
  return [[{ from: a, to: b }]];
}

/** The length of road a lane change needs for its settings. */
export function laneChangeLength(p: Pick<JunctionPiece, 'lanes'> & { special: object }) {
  const s = laneChangeSettings(p.special);
  const lead = START_ROOM + (s.irSensor ? s.sensorLead + s.sensorSize : 0) + 12;
  const X = s.crossingLength;
  const body = s.changeLayout === 'cross' ? X
    : s.changeLayout === 'double' || s.changeLayout === 'weave'
    ? 2 * X + BETWEEN
    : s.changeLayout === 'overtake' ? 2 * X + s.passLength : X;
  return Math.ceil(lead + body + END_ROOM);
}

/**
 * The lane change's layout: the road path, the main lanes and crossing
 * slots, and the flipper of each crossing.
 */
export function laneChangeLayout(p: JunctionPiece) {
  const s = laneChangeSettings(p.special);
  const { length: L, width: W } = p;
  const lanes = offsets(p);
  const stages = plan(p, s);
  const X = s.crossingLength;
  const lead = START_ROOM + (s.irSensor ? s.sensorLead + s.sensorSize : 0) + 12;
  const crossings: Crossing[] = [];
  let x = -L / 2 + lead;
  for (const stage of stages) {
    let stageEnd = x;
    for (const step of stage as { from: number; to: number; pass?: number }[]) {
      const y0 = lanes[step.from];
      let legs: Leg[];
      if (step.pass !== undefined) {
        const mid = (lanes[step.from] + lanes[step.pass]) / 2;
        legs = [
          { x0: x, x1: x + X, y0, y1: mid },
          { x0: x + X, x1: x + X + s.passLength, y0: mid, y1: mid },
          { x0: x + X + s.passLength, x1: x + 2 * X + s.passLength, y0: mid, y1: y0 },
        ];
      } else legs = [{ x0: x, x1: x + X, y0, y1: lanes[step.to] }];
      const first = legs[0], last = legs.at(-1)!;
      const points: Vec2[] = [];
      for (const leg of legs) for (const q of legPoints(leg)) if (!points.length || q[0] > points.at(-1)![0] + 1e-9) points.push(q);
      crossings.push({
        from: step.from,
        to: step.to,
        sign: Math.sign(first.y1 - first.y0),
        legs,
        xs: first.x0,
        xe: last.x1,
        mergeSide: -Math.sign(last.y1 - last.y0),
        points,
      });
      stageEnd = Math.max(stageEnd, last.x1);
    }
    x = stageEnd + BETWEEN;
  }
  // Two crossings of one stage going opposite ways cross each other in an X.
  for (const c of crossings)
    for (const d of crossings)
      if (c !== d && c.from === d.to && c.to === d.from && c.xs === d.xs) {
        const apart = (x: number) => crossingY(c, x) - crossingY(d, x);
        let lo = c.xs, hi = c.xe;
        for (let n = 0; n < 60; n++) {
          const mid = (lo + hi) / 2;
          if (Math.sign(apart(mid)) === Math.sign(apart(c.xs))) lo = mid;
          else hi = mid;
        }
        const x = (lo + hi) / 2;
        // Its braid strips stop where they would meet the other slot's.
        const room = 2 * (p.slotWidth / 2 + p.braidGap + p.braidWidth) + 1;
        let g = 0;
        while (g < c.xe - x && Math.abs(apart(x + g)) < room) g += 0.25;
        c.cross = { x, gap: g + 1 };
      }
  if (crossings.at(-1)!.xe > L / 2 - END_ROOM + 1e-6)
    throw Error('The road is too short for its crossings. Lengthen it to at least ' + laneChangeLength(p) + ' mm, or shorten the crossings.');
  const words = {
    pivotRoom: 'Lengthen the crossing to fit the flipper pivot between the two slots.',
    tailRoom: 'Lengthen the crossing to leave room behind the flipper pivot.',
    tongueRoom: 'Lengthen the crossing to give the flipper room to steer the guide.',
    waist: 'Lengthen the crossing to leave a printable flipper between its guide walls.',
    returnRoom: 'Lengthen the crossing to fit the flipper return.',
    rise: 'Lengthen the crossing or reduce braid depth to leave a smooth rise to the road at the pivot.',
  };
  const forks = crossings.map((c) =>
    pitTurnoutProfile(p, c.points, lanes[c.from], c.sign, {
      startX: c.xs - 40,
      endX: c.legs[0].x1,
      words,
    }));
  const x01 = (t: number) => (t - 0.5) * L;
  const stations = [...new Set([0, 1, ...Array.from({ length: Math.max(1, p.segments) + 1 }, (_, i) => i / Math.max(1, p.segments)),
    ...Array.from({ length: p.borderSegments + 1 }, (_, i) => i / p.borderSegments)])].sort((a, b) => a - b);
  const path = {
    stations,
    point: (t: number, d: number): Vec2 => [x01(t), d],
    tangent: (): Vec2 => [1, 0],
    normal: (): Vec2 => [0, 1],
    minLength: L,
    widthAt: () => W,
    atOffset: (t: number, d: number): Vec2 => [x01(t), d],
    laneOffsets: (t: number) => [...lanes, ...crossings.map((c) => crossingY(c, x01(t)))],
    edgeLength: () => L,
  };
  const lanePaths: Vec2[][] = [
    ...lanes.map((y): Vec2[] => [[-L / 2, y], [L / 2, y]]),
    ...crossings.map((c) => c.points),
  ];
  return { path, lanePaths, forks, crossings, lanes, settings: s };
}

/** A lane change as laneChangeLayout() lays it out. */
export type LaneChangeModel = ReturnType<typeof laneChangeLayout>;

// The island between a lane and a crossing is wide enough for both braid
// strips, with a millimetre between them, from or up to this x.
function islandX(p: JunctionPiece, c: Crossing, laneY: number, side: number, fromX: number, toX: number, opening: boolean) {
  const outer = p.slotWidth / 2 + p.braidGap + p.braidWidth;
  const gap = (x: number) => side * (crossingY(c, x) - laneY) - 2 * outer;
  let lo = fromX, hi = toX;
  // Opening: the first x where the gap reaches 1 mm; closing: the last.
  for (let n = 0; n < 50; n++) {
    const mid = (lo + hi) / 2;
    if ((gap(mid) >= 1) === opening) hi = mid;
    else lo = mid;
  }
  return opening ? hi : lo;
}

/** Where the drive of a crossing's flipper goes: see pitDriveLayout. */
export function laneChangeDriveLayout(p: JunctionPiece, model: Pick<LaneChangeModel, 'forks' | 'crossings'>, i: number) {
  const fork = model.forks[i],
    c = model.crossings[i];
  const base = c.points[0][1];
  // In an X the island ends where the other crossing slot comes through it.
  const lastX = c.cross ? c.cross.x - c.cross.gap : c.legs[0].x1;
  const shift = ([x, y]: Vec2): Vec2 => [x, y - base];
  const lane: Vec2[] = [[c.xs - 60, 0], ...c.points.map(shift).filter(([x]) => x <= lastX + 1e-6)];
  const drive = turnoutDriveLayout(
    p,
    {
      sign: fork.sign,
      fork: { ...fork, heel: shift(fork.heel), mainToe: shift(fork.mainToe) },
      cutLanes: [null, lane],
      ends: { branch: { point: [lastX, 0] } },
    },
    {
      words: {
        narrow: c.cross
          ? 'In an X the other crossing slot comes through before the motor fits beside the flipper. Lengthen the crossing, use a narrower motor or a shorter stroke, or work the flippers from under the baseboard.'
          : 'The island between the lane and the crossing slot is too narrow for the slider and its motor. Lengthen the crossing, or use a narrower motor or a shorter Usable stroke.',
        branchEnds: c.cross
          ? 'In an X the other crossing slot comes through before the motor ends. Lengthen the crossing, use a shorter motor or stroke, or work the flippers from under the baseboard.'
          : 'The crossing ends before the motor does. Lengthen the crossing, or use a shorter motor or stroke.',
        waist: 'The island between the lane and the crossing slot is too narrow behind the flipper for the crank arm and a wall beside each slot. Lengthen the crossing.',
      },
      roadHalf: Infinity,
    },
  );
  return { ...drive, base, sign: fork.sign, crank: { ...drive.crank, base } };
}

/** One end of a braid strip: an end of the piece, a free end on an island, or where it runs on into another strip. */
interface StripEnd { x: number; kind: 'piece' | 'free' | 'into' }
/** A stretch of braid beside one slot, between two ends. */
interface Stretch { line: Vec2[]; start: StripEnd; end: StripEnd; side: number; next?: () => string | null }

/** Where each braid strip of a lane change runs, and the wires that feed the strips cut off on an island. */
export function laneChangeBraids(p: JunctionPiece, model: LaneChangeModel) {
  const conductors: Rail[] = [], jumpers: Jumper[] = [];
  const drives = model.settings.motorMount ? model.forks.map((_, i) => laneChangeDriveLayout(p, model, i)) : [];
  // runs: how far a car runs on one braid after each flipper's toe and
  // before each merge, where the island has no room for two strips.
  const result = { conductors, jumpers, drives, protect: [] as [number, number][], runs: [] as { after: number; before: number }[] };
  if (!p.braidWidth) return result;
  const { crossings, forks, lanes } = model;
  const port = p.length / 2 + 0.05;
  const half = p.braidWidth / 2;
  const laneKey = (i: number, side: number) => 'lane' + i + (side > 0 ? 'L' : 'R');
  const crossKey = (i: number, side: number) => 'cross' + i + (side > 0 ? 'L' : 'R');
  // Where a crossing leaves or joins each side of each lane.
  const events = new Map<string, { x: number; end: StripEnd; start: StripEnd; into?: string }[]>();
  const on = (i: number, side: number) => {
    const k = laneKey(i, side);
    if (!events.has(k)) events.set(k, []);
    return events.get(k)!;
  };
  const stretches = new Map<string, Stretch>();
  crossings.forEach((c, i) => {
    // The island strips start where the island is wide enough and the blade
    // has swung clear. The motor lies under the road and the braid runs over
    // it: only the slider's head, beside each slot, keeps them back, as on a
    // pit lane (turnoutDriveLayout's mainStripStart and stripStart).
    const open = Math.max(
      islandX(p, c, lanes[c.from], c.sign, c.xs, c.legs[0].x1, true) + half + 1,
      forks[i].guardEndX + 1 + half,
    );
    let laneWide = Math.max(open, drives[i]?.mainStripStart ?? -Infinity),
      crossWide = Math.max(open, drives[i]?.stripStart ?? -Infinity);
    const last = c.legs.at(-1)!;
    let narrow = islandX(p, c, lanes[c.to], c.mergeSide, last.x0, c.xe, false) - half - 1;
    // The slots run together where the crossing is a slot's width from the lane.
    let lo = last.x0, hi = c.xe;
    for (let n = 0; n < 50; n++) {
      const mid = (lo + hi) / 2;
      if (c.mergeSide * (crossingY(c, mid) - lanes[c.to]) > p.slotWidth) lo = mid;
      else hi = mid;
    }
    // The user can set the island strips further from the toe and from where
    // the slots join; nearer than they fit is refused.
    const toe = forks[i].mainToe[0];
    const startAt = braidEndDistance(p.special, 'braidStart', Math.max(laneWide, crossWide) - toe);
    if (braidDistance(p.special, 'braidStart') !== undefined) laneWide = crossWide = toe + startAt;
    const endAt = braidEndDistance(p.special, 'braidEnd', hi - narrow);
    narrow = hi - endAt;
    if (narrow <= Math.max(laneWide, crossWide) + 4)
      throw Error('The crossing is too short for the braid strips beside it. Lengthen the crossing, or bring the braid start and end nearer.');
    result.runs.push({ after: Math.max(laneWide, crossWide) - toe, before: hi - narrow });
    // Leaving: the lane's strip on that side runs on as the crossing's outer
    // strip, and a new one starts on the island beside the crossing's inner strip.
    on(c.from, c.sign).push({ x: c.xs, end: { x: c.xs, kind: 'into' }, start: { x: laneWide, kind: 'free' }, into: crossKey(i, c.sign) });
    // Joining: the crossing's outer strip runs on as the lane's, and the two
    // strips facing each other on the island end before it narrows.
    on(c.to, c.mergeSide).push({ x: c.xe, end: { x: narrow, kind: 'free' }, start: { x: c.xe, kind: 'into' } });
    for (const side of [1, -1]) {
      const start: StripEnd = side === c.sign ? { x: c.xs, kind: 'into' } : { x: crossWide, kind: 'free' };
      const end: StripEnd = side === c.mergeSide ? { x: c.xe, kind: 'into' } : { x: narrow, kind: 'free' };
      const next = side === c.mergeSide ? () => laneKey(c.to, side) + '@' + c.xe : undefined;
      if (!c.cross) {
        stretches.set(crossKey(i, side), { line: c.points, side, start, end, next });
        continue;
      }
      // In an X both strips stop either side of the other slot, a gap the
      // car crosses on its momentum; the strips beyond start again.
      const before = c.cross.x - c.cross.gap, after = c.cross.x + c.cross.gap;
      if (before <= start.x + 4 || after >= end.x - 4)
        throw Error('The crossing is too short for its braid strips either side of the X. Lengthen the crossing.');
      stretches.set(crossKey(i, side), { line: c.points, side, start, end: { x: before, kind: 'free' } });
      stretches.set(crossKey(i, side) + 'x', { line: c.points, side, start: { x: after, kind: 'free' }, end, next });
    }
  });
  // The lane's strips between those events, on each side.
  for (let i = 0; i < lanes.length; i++)
    for (const side of [1, -1]) {
      const list = (events.get(laneKey(i, side)) ?? []).sort((a, b) => a.x - b.x);
      let start: StripEnd = { x: -port, kind: 'piece' };
      list.forEach((ev, n) => {
        if (ev.end.x <= start.x + 2) throw Error('Two crossings meet the same side of lane ' + (i + 1) + ' too close together. Lengthen the run between them.');
        stretches.set(laneKey(i, side) + '@' + (start.kind === 'into' ? start.x : '#' + n), {
          line: [[start.x - (start.kind === 'into' ? 0 : 1), lanes[i]], [ev.end.x + (ev.end.kind === 'into' ? 0 : 1), lanes[i]]], side, start, end: ev.end,
          next: ev.into ? () => ev.into! : undefined,
        });
        start = ev.start;
      });
      stretches.set(laneKey(i, side) + '@' + (start.kind === 'into' ? start.x : '#end'), {
        line: [[start.x - (start.kind === 'into' ? 0 : 1), lanes[i]], [port + 1, lanes[i]]], side, start, end: { x: port, kind: 'piece' },
      });
    }
  // Chain each strip from its start to its end across the stretches it runs on through.
  const chains: Stretch[][] = [];
  for (const first of stretches.values()) {
    if (first.start.kind === 'into') continue;
    const chain = [first];
    let cur = first;
    while (cur.end.kind === 'into') {
      const next = stretches.get(cur.next!() ?? '');
      if (!next) throw Error('A braid strip of the lane change has no way on.');
      chain.push(next);
      cur = next;
    }
    chains.push(chain);
  }
  const viaRadius = Math.min(0.9, 0.24 * p.braidWidth);
  const feedLength = Math.max(1.2, 2 * (viaRadius + 0.4));
  const wireWidth = Math.min(1.8, 0.75 * p.braidWidth);
  const wireDepth = Math.min(1.5, (p.height - p.slotDepth) * 0.55);
  const mid = p.slotWidth / 2 + p.braidGap + half;
  const built = chains.map((chain) => {
    const side = chain[0].side;
    const pts: Vec2[] = [];
    for (const stretch of chain)
      for (const q of stretch.line) if (!pts.length || q[0] > pts.at(-1)![0] + 1e-6) pts.push(q);
    const x0 = chain[0].start.x, x1 = chain.at(-1)!.end.x;
    const line = measuredLane([[Math.min(x0, pts[0][0]) - 1, pts[0][1]], ...pts, [Math.max(x1, pts.at(-1)![0]) + 1, pts.at(-1)![1]]]);
    const from = xStation(line, side * mid, x0), to = xStation(line, side * mid, x1);
    const powered = chain[0].start.kind === 'piece' || chain.at(-1)!.end.kind === 'piece';
    return { rail: makeRail(p, line, 1, side, powered ? 'main' : 'island', from, to), line, side, powered, x0, x1 };
  });
  for (const b of built) conductors.push(b.rail);
  for (const b of built) {
    if (b.powered) continue;
    if (b.x1 - b.x0 < 2 * feedLength + 4)
      throw Error('A braid strip on an island is too short for its feeds. Lengthen the crossings or the run between them.');
    // A feed wire under the road keeps clear of a motor there: behind it, as on a pit lane.
    const behind = (x: number) => {
      const drive = drives.find((d) => x >= d.start - 1 && x <= d.end + 1);
      return drive ? drive.end + wireWidth / 2 + 1 + feedLength / 2 : x;
    };
    const ends = [behind(b.x0 + feedLength / 2 + 1), b.x1 - feedLength / 2 - 1];
    if (ends[1] - ends[0] < feedLength + 2)
      throw Error('A braid strip on an island is too short for its feeds behind the motor. Lengthen the crossings or the run between them.');
    for (const x of ends) {
      const xy = b.line.atOffset(xStation(b.line, b.side * mid, x), b.side * mid);
      let best: Vec2 | null = null;
      for (const other of built) {
        if (!other.powered || other.side !== b.side || x < other.x0 + 1 || x > other.x1 - 1) continue;
        const via = other.line.atOffset(xStation(other.line, other.side * mid, x), other.side * mid);
        if (!best || Math.abs(via[1] - xy[1]) < Math.abs(best[1] - xy[1])) best = via;
      }
      if (!best) throw Error('A braid strip on an island has no strip of its side to be fed from. Lengthen the piece.');
      // Two island strips side by side are fed from the same point: their
      // wires share the hole there.
      const shared = jumpers.some((j) => Math.hypot(j.to[0] - best![0], j.to[1] - best![1]) < 2 * viaRadius + 0.5);
      jumpers.push({
        driver: 1,
        side: b.side > 0 ? 'L' : 'R',
        from: xy,
        to: best,
        viaRadius,
        openings: shared ? [wireOpening(xy, viaRadius)] : [wireOpening(xy, viaRadius), wireOpening(best, viaRadius)],
        wireWidth,
        wireDepth,
      });
      result.protect.push([x - feedLength - wireWidth - p.wall, x + feedLength + wireWidth + p.wall]);
    }
  }
  return result;
}

/** Where the infrared receiver of each crossing sits: in the slot floor of the lane it leaves, before the flipper. */
export function laneChangeSensors(model: Pick<LaneChangeModel, 'forks' | 'crossings' | 'lanes' | 'settings'>) {
  if (!model.settings.irSensor) return [];
  return model.crossings.map((c, i): Vec2 => [model.forks[i].mainToe[0] - model.settings.sensorLead, model.lanes[c.from]]);
}

const inRange = (value: number, [min, max]: readonly number[]) => Number.isFinite(value) && value >= min && value <= max;

export function validateLaneChange(p: JunctionPiece) {
  const s = laneChangeSettings(p.special);
  if (!LANE_CHANGE_LAYOUTS.some(([id]) => id === s.changeLayout))
    throw Error('Choose a single, double, overtaking or weave lane change.');
  if (p.lanes < 2) throw Error('A lane change needs a road with two lanes or more.');
  if (!['left', 'right'].includes(s.side)) throw Error('Choose left or right for the lane change.');
  if (!['main', 'pit'].includes(s.turnoutPosition)) throw Error('Choose Straight on or Lane change for the flipper position.');
  if (typeof s.irSensor !== 'boolean') throw Error('Choose whether to make seats for infrared receivers.');
  for (const [k, name] of [['crossingLength', 'Crossing length'], ['passLength', 'Overtaking run'], ['sensorSize', 'Receiver diameter'], ['sensorLead', 'Receiver before the flipper']] as const)
    if (!inRange(s[k], LANE_CHANGE_LIMITS[k]))
      throw Error(name + ' must be between ' + LANE_CHANGE_LIMITS[k][0] + ' and ' + LANE_CHANGE_LIMITS[k][1] + ' mm.');
  validatePitMotorSettings(s);
  validateBraidDistances(p.special);
  if (s.motorMount) validateTurnoutDrive(s);
  const shelf = p.slotWidth / 2 + braidSpan(p);
  const outer = ((p.lanes - 1) * p.laneSpacing) / 2;
  if (outer + Math.max(shelf, p.slotWidth / 2 + p.wall) >= p.width / 2)
    throw Error('The outer lane needs more shoulder. Widen the road or reduce lane spacing.');
  const spacing = s.changeLayout === 'overtake' ? p.laneSpacing / 2 : p.laneSpacing;
  if (spacing < 2 * shelf + 2 + p.slotWidth)
    throw Error(s.changeLayout === 'overtake'
      ? 'An overtaking slot between the lanes needs more lane spacing: at least ' + Math.ceil(2 * (2 * shelf + 2 + p.slotWidth)) + ' mm.'
      : 'Increase lane spacing until the braids of the crossing slot clear the next lane.');
  // The tightest bend of a crossing: a smoothstep across the spacing. A
  // curve's own bend is checked below, on the crossing as it lies.
  const tightest = s.crossingLength ** 2 / (6 * spacing);
  if (p.kind !== 'curve' && tightest < Math.max(60, 3 * shelf))
    throw Error('The crossing bends too sharply. Lengthen it to at least ' + Math.ceil(Math.sqrt(6 * spacing * Math.max(60, 3 * shelf))) + ' mm.');
  const drive = pitActuatorSpec(p);
  if (p.slotWidth < 2 || p.slotDepth < 3.2 || p.height - p.slotDepth < drive.minGuideFloor - 1e-9 || p.slotDepth - p.braidDepth < 2.8)
    throw Error(`The flipper needs a guide at least 2 mm wide and 3.2 mm deep, with 2.8 mm below the braid shelf. Leave at least ${Number(drive.minGuideFloor.toFixed(2))} mm under the guide.`);
  if (drive.screwMin > drive.screwMax)
    throw Error('Increase track height and guide depth to leave room for the flipper key and a blind retaining screw below the road surface.');
  if (s.irSensor && p.height - p.slotDepth < 1)
    throw Error('Leave at least 1 mm under the guide for the infrared receivers.');
  if (p.kind === 'curve') {
    const { radius, angle } = p as JunctionPiece & { radius: number; angle: number };
    if (!(Number.isFinite(radius) && radius - p.width / 2 >= 20))
      throw Error('The curve is too tight for this road: its inside edge needs a radius of at least 20 mm. Increase the centre radius.');
    if (!(Number.isFinite(angle) && angle > 0 && angle <= 180))
      throw Error('Choose a sweep angle up to 180° for a lane change on a curve.');
  }
  const flat = unrolled(p);
  const model = laneChangeLayout(flat);
  // On a curve the crossing bends with the road: measure it as it lies.
  if (p.kind === 'curve' && bentRadius(p, model) < Math.max(60, 3 * shelf))
    throw Error('The crossing bends too sharply on this curve: its tightest bend is ' + Math.round(bentRadius(p, model)) +
      ' mm in radius, at least ' + Math.round(Math.max(60, 3 * shelf)) + ' mm is needed. Lengthen the crossing or increase the radius.');
  laneChangeBraids(flat, model);
  return model;
}

/** The tightest bend of a lane change's crossings, for its preview. */
export function laneChangeBend(p: JunctionPiece) {
  const s = laneChangeSettings(p.special);
  const spacing = s.changeLayout === 'overtake' ? p.laneSpacing / 2 : p.laneSpacing;
  if (p.kind === 'curve') {
    try {
      return bentRadius(p, laneChangeLayout(unrolled(p)));
    } catch {
      // A curve too short for its crossings: the straight measure, for now.
    }
  }
  return s.crossingLength ** 2 / (6 * spacing);
}

/** For a measured lane: the line of a crossing as a measured lane. */
export function crossingLane(c: Crossing): MeasuredLane {
  return measuredLane(c.points);
}

// Print seams of a lane change: kept off every flipper, its drive and its
// receiver, and off the feeds of the island braids, as pitPrintPath does.
export function laneChangePrintPath(p: JunctionPiece, model: LaneChangeModel, braids: ReturnType<typeof laneChangeBraids>) {
  const L = centreLength(p), s = model.settings;
  const keep: [number, number][] = model.forks.map((fork, i) => [
    fork.mainToe[0] - 5 - (s.irSensor ? s.sensorLead + s.sensorSize + 4 : 0),
    Math.max(fork.guardEndX + 2, braids.drives[i] ? braids.drives[i].end + 1 : -Infinity),
  ]);
  for (const [i, drive] of braids.drives.entries()) keep[i][0] = Math.min(keep[i][0], drive.start - 1);
  keep.push(...braids.protect);
  const t = (x: number) => Math.max(0, Math.min(1, 0.5 + x / L));
  const spans = keep.map(([a, b]) => [t(a), t(b)]).sort((a, b) => a[0] - b[0]);
  const stock: number[][] = [];
  let at = 0;
  for (const [a, b] of spans) {
    if (a > at) stock.push([at, a]);
    at = Math.max(at, b);
  }
  if (at < 1) stock.push([at, 1]);
  const free = stock.reduce((sum, [a, b]) => sum + b - a, 0);
  if (p.segments > 1 && free < 1e-6)
    throw Error('The flippers and their drives leave no room for a print seam. Use one road segment or lengthen the piece.');
  const cuts = Array.from({ length: p.segments + 1 }, (_, n) => {
    let d = (n / p.segments) * free;
    for (const [a, b] of stock) {
      if (d <= b - a) return a + d;
      d -= b - a;
    }
    return 1;
  });
  cuts[0] = 0;
  cuts[cuts.length - 1] = 1;
  const raw = p.kind === 'curve' ? curvedRoad(p as JunctionPiece & { radius: number; angle: number }, model) : model.path;
  const actual = (u: number) => {
    const i = Math.min(cuts.length - 2, Math.floor(u * p.segments));
    return cuts[i] + (cuts[i + 1] - cuts[i]) * (u * p.segments - i);
  };
  const inverse = (u: number) => {
    let i = 0;
    while (i < cuts.length - 2 && u > cuts[i + 1]) i++;
    return (i + (u - cuts[i]) / (cuts[i + 1] - cuts[i])) / p.segments;
  };
  const fractions = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
  return {
    ...raw,
    stations: [...new Set([...raw.stations.map(inverse), ...fractions(p.segments), ...fractions(p.borderSegments)])].sort((a, b) => a - b),
    cuts,
    point: (u: number, d: number) => raw.point(actual(u), d),
    atOffset: (u: number, d: number) => raw.atOffset(actual(u), d),
    laneOffsets: (u: number) => raw.laneOffsets(actual(u)),
    widthAt: () => p.width,
    segmentLengths: cuts.slice(1).map((cut, i) => (cut - cuts[i]) * L),
    measuredLanes: undefined as ReturnType<typeof measuredLane>[] | undefined,
  };
}


// A lane change on a curve is laid out as if the road were straight, along
// its centre line, and then bent onto the arc: x is the distance along the
// centre line, y the offset from it, outwards from the curve's centre.

/** How long a lane change's road is along its centre line. */
export const centreLength = (p: Pick<JunctionPiece, 'kind' | 'length'> & { radius?: number; angle?: number }) =>
  p.kind === 'curve' ? (p.radius! * p.angle! * Math.PI) / 180 : p.length;

/** The same piece unrolled: a straight road as long as the curve's centre line. */
export function unrolled<T extends JunctionPiece>(p: T): T {
  return p.kind === 'curve' ? { ...p, kind: 'straight', length: centreLength(p) } : p;
}

/** Where a point of the unrolled piece lies on the curve. */
export function bendPoint(p: Pick<JunctionPiece, 'kind' | 'length'> & { radius?: number; angle?: number }) {
  if (p.kind !== 'curve') return ([x, y]: readonly number[]): Vec2 => [x, y];
  const R = p.radius!;
  return ([x, y]: readonly number[]): Vec2 => {
    const a = x / R;
    return [(R + y) * Math.sin(a), (R + y) * Math.cos(a) - R];
  };
}

/** A path with a point at least every step mm, so it bends smoothly. */
export function densify(points: readonly (readonly number[])[], step = 2): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (i) {
      const [px, py] = points[i - 1];
      const n = Math.ceil(Math.hypot(x - px, y - py) / step);
      for (let k = 1; k < n; k++) out.push([px + ((x - px) * k) / n, py + ((y - py) * k) / n]);
    }
    out.push([x, y]);
  }
  return out;
}

/** The road path of a lane change on a curve, as a native curve has it. */
export function curvePath(p: Pick<JunctionPiece, 'segments' | 'borderSegments'> & { radius: number; angle: number }) {
  const A = (p.angle * Math.PI) / 180;
  const theta = (t: number) => A * (t - 0.5);
  const steps = Math.max(32, Math.ceil(p.angle * 2));
  const stations = new Set<number>();
  for (const count of [steps, p.segments, p.borderSegments]) for (let i = 0; i <= count; i++) stations.add(i / count);
  return {
    stations: [...stations].sort((a, b) => a - b),
    point: (t: number, v: number): Vec2 => [(p.radius + v) * Math.sin(theta(t)), (p.radius + v) * Math.cos(theta(t)) - p.radius],
    tangent: (t: number): Vec2 => [Math.cos(theta(t)), -Math.sin(theta(t))],
    normal: (t: number): Vec2 => [Math.sin(theta(t)), Math.cos(theta(t))],
    pointOnCircle: (t: number, v: number): Vec2 => [(p.radius + v) * Math.sin(theta(t)), (p.radius + v) * Math.cos(theta(t)) - p.radius],
  };
}

/** The tightest bend of each crossing as it lies on the road, in mm of radius. */
export function bentRadius(p: JunctionPiece, model: Pick<LaneChangeModel, 'crossings'>) {
  const bend = bendPoint(p);
  let least = Infinity;
  for (const c of model.crossings) {
    const pts = densify(c.points, 3).map(bend);
    for (let i = 2; i < pts.length; i++) {
      const [a, b, q] = [pts[i - 2], pts[i - 1], pts[i]];
      const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(q[0] - b[0], q[1] - b[1]), ac = Math.hypot(q[0] - a[0], q[1] - a[1]);
      const area = Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / 2;
      if (area > 1e-9) least = Math.min(least, (ab * bc * ac) / (4 * area));
    }
  }
  return least;
}

/** The road path of a lane change on a curve, with what the road generator reads of a lane change's own path. */
function curvedRoad(p: JunctionPiece & { radius: number; angle: number }, model: LaneChangeModel) {
  const curve = curvePath(p);
  const A = (p.angle * Math.PI) / 180;
  return {
    ...curve,
    minLength: (p.radius - p.width / 2) * A,
    widthAt: () => p.width,
    atOffset: curve.point,
    laneOffsets: model.path.laneOffsets,
    edgeLength: (sign: number) => (p.radius + (sign * p.width) / 2) * A,
  };
}
/**
 * A lane change as it lies on its road: on a curve, its unrolled layout bent
 * onto the arc. lanePaths, the flippers' outlines and guides, the braid strips,
 * the feed wires and the receivers, in the piece's own coordinates.
 */
export function laneChangeOnRoad(p: JunctionPiece) {
  const flat = unrolled(p);
  const model = laneChangeLayout(flat);
  const braids = laneChangeBraids(flat, model);
  const curved = p.kind === 'curve';
  const bend = bendPoint(p as never);
  const line = (pts: readonly (readonly number[])[]) => (curved ? densify(pts, 2).map(bend) : (pts as Vec2[]));
  const open = model.settings.turnoutPosition === 'pit';
  return {
    model,
    braids,
    bend,
    line,
    path: laneChangePrintPath(p, model, braids),
    lanePaths: model.lanePaths.map(line),
    mainLanes: model.lanes.map((y) => line([[-flat.length / 2, y], [flat.length / 2, y]])),
    flippers: model.forks.map((fork) => ({
      side: fork.side,
      toe: bend(fork.mainToe),
      heel: bend(fork.heel),
      thrownToe: bend(fork.pitToe),
      guide: line(open ? fork.pitGuide : fork.mainGuide),
      // The outline as drawn, closed, in the pose the flipper is set to.
      outline: (() => {
        const turned = open
          ? fork.outline.map(([x, y]) => {
              const c = Math.cos(fork.swing), s = Math.sin(fork.swing);
              const dx = x - fork.heel[0], dy = y - fork.heel[1];
              return [fork.heel[0] + dx * c - dy * s, fork.heel[1] + dx * s + dy * c] as Vec2;
            })
          : fork.outline;
        const ring = line([...turned, turned[0]]);
        return ring;
      })(),
    })),
    conductors: braids.conductors.map(({ driver, side, route, points, polygon }) => ({ driver, side, route, points: line(points), polygon: line(polygon) })),
    jumpers: braids.jumpers.map((j) => ({ ...j, from: bend(j.from), to: bend(j.to), openings: j.openings.map((o) => ({ ...o, outline: line(o.outline) })) })),
    sensors: laneChangeSensors(model).map(bend),
  };
}
