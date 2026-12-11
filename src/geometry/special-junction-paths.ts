import { braidSpan, dot, left, move } from './solids.ts';
import { pitTurnoutProfile } from './pit-turnout.ts';
import { hasSlotPosition, slotLaneOffsetAt } from '../slot-position.ts';
import type { Vec2 } from '../types.ts';
import type { MeasuredLane, SpecialSettings, TrackPiece } from './import-track.ts';
import type { BorderEnds } from './border-ends.ts';
import type { BorderSide } from './placements.ts';

/** A special junction's settings: a piece with its special part set. */
export type JunctionPiece = TrackPiece & { special: SpecialSettings };
/** A pit lane's printed road path, as pitLayout() lays it out. */
export type PitPath = ReturnType<typeof pitLayout>['path'];
/** A pit lane's road path with its print seams, as pitPrintPath() lays them out. */
export type PitPrintPath = PitPath & {
  cuts: number[];
  segmentLengths: number[];
  measuredLanes?: MeasuredLane[];
};
/** A pit turnout, as pitTurnoutProfile() shapes it. */
export type PitFork = ReturnType<typeof pitTurnoutProfile>;
/** The span pitPrintPath() keeps clear of road seams for the pit's electrics. */
export interface PitElectrical {
  protectedEndX?: number;
  driveSpan?: { min: number; max: number } | null;
}

// Where each lane runs across the road. A diamond or a pit may
// carry its slots off-centre, the same distance from the edge all along.
export const offsets = (p: TrackPiece) =>
  Array.from({ length: p.lanes }, (_, i) =>
    hasSlotPosition(p) ? slotLaneOffsetAt(p, i, 0) : (i - (p.lanes - 1) / 2) * p.laneSpacing,
  );
const fractions = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const stations = (p: { segments: number; borderSegments: number }, n: number, extra: number[] = []) =>
  [
    ...new Set([
      ...fractions(n),
      ...fractions(p.segments),
      ...fractions(p.borderSegments),
      ...extra,
    ]),
  ].sort((a, b) => a - b);
export const pointOnAxis = (axis: Vec2, x: number, d: number) =>
  move(move([0, 0], axis, x), left(axis), d);
const pitApproachStart = 0.085;
/** Where the pit box starts on a pit saved before its transition could be set. */
export const pitBayStart = 0.355;
/**
 * Where a pit lane starts to move out from its lane, and where it reaches its
 * offset, as fractions of the length. Its transition, if set, is how far that
 * takes along the road; a pit saved without one keeps the old proportions.
 */
export function pitStations(p: { length: number; special: Pick<SpecialSettings, 'pitTransition'> }) {
  const T = filled(p).special.pitTransition;
  return { approach: pitApproachStart, bay: Number.isFinite(T) && T! > 0 ? pitApproachStart + T! / p.length : pitBayStart };
}
/** How far along the road a pit lane takes to move out to its offset. */
export const pitTransitionLength = (p: { length: number; special: Pick<SpecialSettings, 'pitTransition'> }) =>
  (pitStations(p).bay - pitApproachStart) * p.length;
/** The open run a pit lane keeps at its full offset before an open end. */
export const PIT_OPEN_RUN = 60;
/** The pit box a pit lane with both ends keeps between its two transitions. */
export const PIT_BOX = 150;
/**
 * How long a pit is, along its centre line, for a transition: room for the
 * lead before it, and extra after it, at full offset. A new pit has a pit
 * box there (PIT_BOX), or an open run (PIT_OPEN_RUN); no extra is the least
 * that works.
 */
export function pitLengthFor(transition: number, ends: string | undefined, extra = 0) {
  const open = ends === 'entry' || ends === 'exit';
  const need = (open ? transition + extra : 2 * transition + extra) / (open ? 1 - pitApproachStart : 1 - 2 * pitApproachStart);
  return extra ? Math.ceil(need / 10) * 10 : need;
}
/** The tightest curvature of a pit lane, times transition² / offset: 6 for the old shape, a little more for the eased one. */
export const pitEaseBend = (s: Pick<SpecialSettings, 'pitTransition' | 'pitEnds'>) =>
  !(Number.isFinite(s.pitTransition) && s.pitTransition! > 0) ? 6 : pitExitOnly(s) ? 10 / Math.sqrt(3) : 6.135;
/** A curved pit as it lies: the map from its unrolled layout onto the arc, and its centre radius. */
export interface PitCurveInfo { bend: (q: readonly number[]) => Vec2; radius: number }

/**
 * How a pit lane bends as it lies on its road, where it moves out and back:
 * its tightest bend, in mm of radius, and on a curve its flattest curvature
 * the way the road turns, in 1/mm. Below zero it turns against the bend.
 * flat is the pit laid out straight, along its centre line.
 */
export function pitCurveOf(flat: JunctionPiece, curve?: PitCurveInfo) {
  const bend = curve ? curve.bend : (q: readonly number[]): Vec2 => [q[0], q[1]];
  const rise = pitRise(flat);
  const lanes = offsets(flat);
  const { approach, bay } = pitStations(flat);
  const steps = Math.max(60, Math.ceil(((bay - approach) * flat.length) / 2));
  const curvature = (a: readonly number[], b: readonly number[], q: readonly number[]) => {
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(q[0] - b[0], q[1] - b[1]), ac = Math.hypot(q[0] - a[0], q[1] - a[1]);
    const cross = (b[0] - a[0]) * (q[1] - b[1]) - (b[1] - a[1]) * (q[0] - b[0]);
    return ab * bc * ac > 1e-12 ? (2 * cross) / (ab * bc * ac) : 0;
  };
  // Which way the road turns: + left, − right.
  const way = curve ? Math.sign(curvature(bend([-1, 0]), bend([0, 0]), bend([1, 0]))) : 0;
  let least = Infinity, flattest = Infinity;
  for (const sign of pitSides(flat.special.side)) {
    const base = sign > 0 ? lanes.at(-1)! : lanes[0];
    // Both transitions of a pit with both ends are the same; an open pit has one.
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const t = approach + ((bay - approach) * i) / steps;
      return bend([(t - 0.5) * flat.length, base + sign * rise(t)]);
    });
    for (let i = 2; i < pts.length; i++) {
      const k = curvature(pts[i - 2], pts[i - 1], pts[i]);
      if (Math.abs(k) > 1e-12) least = Math.min(least, 1 / Math.abs(k));
      if (curve) flattest = Math.min(flattest, k * way);
    }
  }
  return { least, flattest: curve ? flattest : null };
}

/**
 * What a smooth pit lane asks of its transition: a tightest bend no tighter
 * than bend, or on a curve than a little inside the lanes it runs between;
 * and on a curve, turning the way the road does all along, at least a
 * quarter as much as the wider of those lanes, as track pieces of two radii
 * would. Below that it turns against the bend.
 */
export function pitSmoothness(flat: JunctionPiece, radius: number | undefined, bend: number) {
  let target = bend, flattest = -Infinity;
  if (radius !== undefined) {
    const lanes = offsets(flat);
    for (const sign of pitSides(flat.special.side)) {
      const outer = sign > 0 ? lanes.at(-1)! : lanes[0];
      const [a, b] = [radius + outer, radius + outer + sign * flat.special.pitOffset];
      target = Math.min(target, 0.8 * a, 0.8 * b);
      flattest = Math.max(flattest, 0.25 / Math.max(a, b));
    }
  }
  return { target, flattest };
}

// A pit laid out straight whose transition is empty is laid out with the
// one chosen for it: pitOnRoad() chooses it for a curve, as it lies.
function filled<P extends { length: number; special: Pick<SpecialSettings, 'pitTransition'> }>(p: P): P {
  const s = p.special as SpecialSettings;
  if (s.pitShape !== 2 || (Number.isFinite(s.pitTransition) && s.pitTransition! > 0) || !('lanes' in p)) return p;
  return resolvePitTransition(p as unknown as JunctionPiece) as unknown as P;
}

const autoTransitions = new Map<string, number>();
/**
 * A pit with its transition: one typed in, or for a pit made with the eased
 * shape and left empty, the smoothest that fits its length as it is set.
 * A pit saved before keeps its old shape. flat is laid out straight.
 */
export function resolvePitTransition<P extends JunctionPiece>(flat: P, curve?: PitCurveInfo): P {
  const s = flat.special;
  if (s.type !== 'pit' || s.pitShape !== 2 || (Number.isFinite(s.pitTransition) && s.pitTransition! > 0)) return flat;
  const key = JSON.stringify([flat.length, flat.width, flat.lanes, flat.laneSpacing, (flat as { slotPosition?: unknown }).slotPosition ?? null,
    s.side, s.pitEnds ?? 'both', s.pitOffset, s.pitBendTarget ?? null, curve?.radius ?? null]);
  let T = autoTransitions.get(key);
  if (T === undefined) {
    const { target, flattest } = pitSmoothness(flat, curve?.radius, s.pitBendTarget ?? 200);
    // As long as fits: the lead, the transition, once or twice, and the pit
    // box, or the open run of an entry or exit, where the pit is long enough.
    const open = pitOpen(s);
    const room = open ? (1 - pitApproachStart) * flat.length : ((1 - 2 * pitApproachStart) * flat.length) / 2;
    const extra = open ? PIT_OPEN_RUN : PIT_BOX / 2;
    const most = Math.floor((room - extra >= 40 ? room - extra : 0.6 * room) / 10) * 10;
    T = Math.max(40, Math.ceil(Math.sqrt(6.135 * s.pitOffset * target) / 10) * 10);
    for (; T < most; T += 10) {
      const trial = { ...flat, special: { ...s, pitTransition: T } };
      const c = pitCurveOf(trial, curve);
      if (c.least >= target - 1e-6 && (c.flattest === null || c.flattest >= flattest)) break;
    }
    T = Math.max(40, Math.min(T, most));
    if (autoTransitions.size > 500) autoTransitions.clear();
    autoTransitions.set(key, T);
  }
  return { ...flat, special: { ...s, pitTransition: T } };
}

/** How far out a pit lane is from its lane at t, as a fraction of the length: 0 in the lane, pitOffset in the box. */
export function pitRise(given: { length: number; special: Pick<SpecialSettings, 'pitTransition' | 'pitEnds' | 'pitOffset'> }) {
  const p = filled(given);
  const { approach, bay } = pitStations(p);
  const open = pitOpen(p.special);
  const O = p.special.pitOffset!;
  // With a transition set, the pit lane leaves its lane as a turnout's branch
  // does, so the slots part as soon as before, and its bend fades to nothing
  // where it reaches its offset: it settles into the pit box, or the open run
  // of an entry or exit, without a kink, on a straight or a curve. Its
  // tightest bend is PIT_EASE_BEND × offset / transition². A pit saved before
  // keeps the shape it had.
  // A pit exit has no flipper where it joins its lane, so its bend grows from
  // nothing there too: it eases in at both ends.
  const gentle = Number.isFinite(p.special.pitTransition) && p.special.pitTransition! > 0;
  const ease = !gentle
    ? (u: number) => u * u * (3 - 2 * u)
    : pitExitOnly(p.special)
      ? (u: number) => u * u * u * (10 + u * (6 * u - 15))
      : (u: number) => u * u * (3 + u * (1 + u * (3 * u - 6)));
  // An open pit lane rises at its entry and runs on out of the far end.
  const along = (t: number) => (open ? t : Math.min(t, 1 - t));
  return (t: number) => O * ease(Math.max(0, Math.min(1, (along(t) - approach) / (bay - approach))));
}
export const pitSides = (side: string) => side === 'both' ? [1, -1] : [side === 'left' ? 1 : -1];
/** Which ends of a pit piece join its lane: both, or only its entry or its exit. */
export const PIT_ENDS = [
  ['both', 'Entry and exit'],
  ['entry', 'Entry only · the pit lane runs out open'],
  ['exit', 'Exit only · the pit lane comes in open'],
] as const;
/**
 * Whether the pit lane leaves the piece as a road end of its own. A pit exit
 * is laid out as an entry and turned end for end (see pitOnRoad), so the
 * layout here always has its open end at the finish.
 */
export const pitOpen = (s: Pick<SpecialSettings, 'pitEnds'>) => s.pitEnds === 'entry' || s.pitEnds === 'exit';
/** A pit exit: the open end at the start, and no flipper at its merge. */
export const pitExitOnly = (s: Pick<SpecialSettings, 'pitEnds'>) => s.pitEnds === 'exit';
/**
 * How wide the road of an open pit lane is where it leaves the piece: the
 * main road's own margin beside its outer lane, either side of the pit slot.
 */
export function pitRoadWidth(p: TrackPiece, sign: number) {
  const lanes = offsets(p);
  const outer = sign > 0 ? lanes.at(-1)! : lanes[0];
  return 2 * (p.width / 2 - sign * outer);
}
export function pitLayout(given: JunctionPiece) {
  const p = filled(given);
  const { length: L, width: W } = p,
    s = p.special,
    O = s.pitOffset;
  const laneOffsets = offsets(p);
  const branches = pitSides(s.side);
  const open = pitOpen(s);
  const x = (t: number) => (t - 0.5) * L;
  const rise = pitRise(p);
  const { approach, bay } = pitStations(p);
  const half = W / 2;
  const bounds = (t: number): [number, number] => [
    -half - (branches.includes(-1) ? rise(t) : 0),
    half + (branches.includes(1) ? rise(t) : 0),
  ];
  function point(t: number, d: number): Vec2 {
    const [lo, hi] = bounds(t);
    const y =
      d < -half
        ? lo + d + half
        : d > half
          ? hi + d - half
          : mix(lo, hi, (d + half) / W);
    return [x(t), y];
  }
  const template = stations(
    p,
    Math.max(100, Math.min(256, Math.ceil(Math.sqrt(O / 0.004)))),
    [approach, bay, 1 - bay, 1 - approach],
  );
  const widthAt = (t: number) => {
    const [lo, hi] = bounds(t);
    return hi - lo;
  };
  const outerLane = (sign: number) => (sign > 0 ? laneOffsets.at(-1)! : laneOffsets[0]);
  const path = {
    stations: template,
    point,
    tangent: (): Vec2 => [1, 0],
    normal: (): Vec2 => [0, 1],
    minLength: L,
    widthAt,
    atOffset(t: number, d: number): Vec2 {
      const [lo, hi] = bounds(t);
      return [x(t), d + (hi + lo) / 2];
    },
    laneOffsets(t: number) {
      const r = rise(t),
        b = bounds(t),
        mid = (b[0] + b[1]) / 2;
      return [
        ...laneOffsets,
        ...branches.map((sign) => outerLane(sign) + sign * r),
      ].map((y) => y - mid);
    },
    edgeLength(sign: number) {
      let sum = 0,
        previous = point(0, sign * half);
      for (const t of template.slice(1)) {
        const next = point(t, sign * half);
        sum += Math.hypot(next[0] - previous[0], next[1] - previous[1]);
        previous = next;
      }
      return sum;
    },
  };
  const lanePaths = laneOffsets.map((y): Vec2[] => [
    [x(0), y],
    [x(1), y],
  ]);
  const branchTs = template.filter((t) => t >= approach && (open || t <= 1 - approach));
  const forks = branches.map((sign) => {
    const y = outerLane(sign);
    const branch = branchTs.map((t): Vec2 => [x(t), y + sign * rise(t)]);
    lanePaths.push(branch);
    return pitTurnoutProfile(p, branch, y, sign);
  });
  return { path, lanePaths, forks, branches };
}

/**
 * The infrared receivers of a digital pit: one in the main lane before each
 * flipper, and one in each pit box, clear of the print seams (cuts, as
 * fractions of the length). edge is where each one's leads leave the road.
 */
export function pitSensors(p: JunctionPiece, geometry: Pick<ReturnType<typeof pitLayout>, 'forks' | 'lanePaths'>, cuts: number[] = [0, 1]) {
  const s = p.special;
  if (!s.irSensor) return [];
  const size = s.sensorSize ?? 3.2, lead = s.sensorLead ?? 40;
  const seams = cuts.slice(1, -1).map((t) => (t - 0.5) * p.length);
  const clear = (x: number) => seams.every((c) => Math.abs(c - x) > size / 2 + 3);
  return geometry.forks.flatMap((fork, i) => {
    const pit = geometry.lanePaths[p.lanes + i];
    const base = pit[0][1];
    const box = [0, 15, -15, 30, -30, 45, -45].find(clear) ?? 0;
    const y = pit.reduce((best, q) => (Math.abs(q[0] - box) < Math.abs(best[0] - box) ? q : best))[1];
    return [
      { point: [fork.mainToe[0] - lead, base] as Vec2, edge: fork.sign * (p.width / 2 + 1) },
      { point: [box, y] as Vec2, edge: fork.sign * (p.width / 2 + s.pitOffset + 1) },
    ];
  });
}

/** How thick a joker lap's infield plate is: it lies on the table, just holding the loop together. */
export const JOKER_INFIELD_PLATE = 1.6;

/**
 * A joker lap's infield: the ground between the road and the joker lane,
 * lowered to a thin plate so the joker lane runs as a loop of its own. One
 * polygon per joker; none for a pit lane. It keeps clear of the road's edge,
 * of a strip of road either side of the joker slot, and of the flippers,
 * motors and feed wires at either end (avoid: x spans to keep).
 */
export function jokerInfields(p: JunctionPiece, geometry: Pick<ReturnType<typeof pitLayout>, 'forks' | 'lanePaths'>, avoid: [number, number][] = []) {
  if (p.special.preset !== 'joker') return [];
  const span = p.braidWidth > 0 ? p.slotWidth / 2 + p.braidGap + p.braidWidth : p.slotWidth / 2;
  const strip = span + p.wall + 4;
  // Between the last thing to keep at the entry and the first at the exit.
  let lo = -Infinity, hi = Infinity;
  for (const [a, b] of avoid) {
    if (b <= 0) lo = Math.max(lo, b);
    else if (a >= 0) hi = Math.min(hi, a);
  }
  return geometry.forks.flatMap((fork, i) => {
    const sign = fork.sign;
    const lane = geometry.lanePaths[p.lanes + i];
    const inner = p.width / 2 + 3;
    const edge = lane
      .filter(([x]) => x > lo + 4 && x < hi - 4)
      .map(([x, y]): Vec2 => [x, sign * y - strip])
      .filter(([, y]) => y - inner >= 6);
    if (edge.length < 3) return [];
    const ring: Vec2[] = [
      ...edge.map(([x, y]): Vec2 => [x, sign * y]),
      ...edge.slice().reverse().map(([x]): Vec2 => [x, sign * inner]),
    ];
    return [ring];
  });
}

/** What a joker's infield keeps clear of: each flipper, its motor and the feed wires of the island braids. */
export function jokerKeep(geometry: Pick<ReturnType<typeof pitLayout>, 'forks'>, electrical: { jumpers: { to: Vec2; from: Vec2 }[]; driveSpan?: { min: number; max: number } | null }): [number, number][] {
  return [
    ...geometry.forks.map((fork): [number, number] => [fork.mainToe[0] - 5, fork.guardEndX + 2]),
    ...(electrical.driveSpan ? [[electrical.driveSpan.min - 2, electrical.driveSpan.max + 2] as [number, number]] : []),
    ...electrical.jumpers.flatMap((j) => [j.from[0], j.to[0]]).map((x): [number, number] => [x - 4, x + 4]),
  ];
}

/** A polygon with holes in it, as one outline: each hole joined to the edge by a slit. */
export function keyhole(outer: Vec2[], holes: Vec2[][]) {
  const area = (r: Vec2[]) => r.reduce((s, q, i) => s + q[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * q[1], 0);
  let ring = outer.slice();
  for (const raw of holes) {
    // The hole runs the other way round from the outline.
    const hole = Math.sign(area(raw)) === Math.sign(area(ring)) ? raw.slice().reverse() : raw.slice();
    let best = [0, 0, Infinity];
    ring.forEach((a, i) => hole.forEach((b, j) => {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d < best[2]) best = [i, j, d];
    }));
    const [i, j] = best;
    ring = [...ring.slice(0, i + 1), ...hole.slice(j), ...hole.slice(0, j + 1), ...ring.slice(i)];
  }
  return ring;
}

// Keep both points and merge off every printed road seam. Allocate candidate seams
// in the remaining length, then sample the unchanged outer shoulders at those cuts.
export function pitPrintPath(path: PitPath, forks: PitFork[], p: JunctionPiece, electrical?: PitElectrical | null): PitPrintPath {
  const shift = (x: number) => 0.5 + x / p.length;
  const fork = forks[0];
  // A digital pit's receiver sits before the flipper, clear of a seam.
  const s = p.special;
  let protectedStart = fork.mainToe[0] - 5 - (s.irSensor ? (s.sensorLead ?? 40) + (s.sensorSize ?? 3.2) + 4 : 0);
  let protectedEnd = Math.max(fork.guardEndX + 2, electrical?.protectedEndX ?? -Infinity);
  // The slider and the motor of a driven flipper lie in one road segment.
  if (electrical?.driveSpan) {
    protectedStart = Math.min(protectedStart, electrical.driveSpan.min - 1);
    protectedEnd = Math.max(protectedEnd, electrical.driveSpan.max + 1);
  }
  const lo = Math.max(0, shift(protectedStart));
  const hi = Math.min(1, shift(protectedEnd));
  // An open pit lane has no merge to keep clear at its far end.
  const stock = (pitOpen(s) ? [[0, lo], [hi, 1]] : [
    [0, lo],
    [hi, 1 - hi],
    [1 - lo, 1],
  ]).filter(([a, b]) => b > a);
  if (!stock.length && p.segments > 1)
    throw Error(
      'The turnout and merge occupy every possible seam. Lengthen the pit or use one road segment.',
    );
  const free = stock.reduce((sum, [a, b]) => sum + b - a, 0);
  const cuts = fractions(p.segments).map((n) => {
    let d = n * free;
    for (const [a, b] of stock) {
      if (d <= b - a) return a + d;
      d -= b - a;
    }
    return 1;
  });
  cuts[0] = 0;
  cuts[cuts.length - 1] = 1;
  const actual = (t: number) => {
    const idx = Math.min(cuts.length - 2, Math.floor(t * p.segments));
    return cuts[idx] + (cuts[idx + 1] - cuts[idx]) * (t * p.segments - idx);
  };
  const inverse = (u: number) => {
    let idx = 0;
    while (idx < cuts.length - 2 && u > cuts[idx + 1]) idx++;
    return (idx + (u - cuts[idx]) / (cuts[idx + 1] - cuts[idx])) / p.segments;
  };
  const stations = [
    ...new Set([
      ...path.stations.map(inverse),
      ...fractions(p.segments),
      ...fractions(p.borderSegments),
    ]),
  ].sort((a, b) => a - b);
  return {
    ...path,
    stations,
    cuts,
    point: (t: number, d: number) => path.point(actual(t), d),
    atOffset: (t: number, d: number) => path.atOffset(actual(t), d),
    laneOffsets: (t: number) => path.laneOffsets(actual(t)),
    widthAt: (t: number) => path.widthAt(actual(t)),
    segmentLengths: cuts.slice(1).map((cut, i) => (cut - cuts[i]) * p.length),
  };
}

export function diamondLayout(p: JunctionPiece) {
  const angle = (p.special.crossingAngle * Math.PI) / 180;
  const dirs: Vec2[] = [
      [1, 0],
      [Math.cos(angle), Math.sin(angle)],
    ],
    laneOffsets = offsets(p);
  const h = p.width / 2,
    end = p.length / 2;
  const bigShelf = p.slotWidth / 2 + braidSpan(p);
  const gap =
    (bigShelf * (1 + Math.abs(Math.cos(angle))) + p.special.isolation) /
    Math.sin(angle);
  const roads = dirs.map((axis, i) => {
    const normal = left(axis),
      otherNormal = left(dirs[1 - i]);
    const factor = dot(otherNormal, axis),
      along = dot(otherNormal, normal);
    const laneData = laneOffsets.map((d) => {
      const crossings = laneOffsets
        .map((q) => (q - along * d) / factor)
        .sort((a, b) => a - b);
      return { d, crossings };
    });
    const arms = [-1, 1].map((sign) => {
      const direction = sign * Math.sign(factor);
      const seam = (d: number) =>
        (direction * Math.max(h, Math.abs(d)) - along * d) / factor;
      const reach = (d: number) => sign * (sign * end - seam(d));
      const num = Math.max(1, p.segments - 1);
      let borderEnds: Partial<Record<BorderSide, BorderEnds>> | undefined;
      if (p.borderEnds) {
        borderEnds = {};
        for (const side of ['inner', 'outer'] as const) {
          const key = sign === 1 ? 'finish' : 'start';
          if (p.borderEnds[side]?.[key])
            borderEnds[side] = { [key]: p.borderEnds[side][key] };
        }
      }
      const config = {
        ...p,
        kind: 'straight',
        length: reach(0),
        segments: num,
        borderEnds,
      };
      const path = {
        point(t: number, d = 0) {
          return pointOnAxis(
            axis,
            sign === 1 ? mix(seam(d), end, t) : mix(-end, seam(d), t),
            d,
          );
        },
        tangent: () => axis,
        normal: () => normal,
        minLength: Math.min(reach(h), reach(-h)),
        edgeLength: (s: number) => reach(s * h),
        stations: stations(config, 32),
        laneOffsets: () => laneOffsets,
      };
      return { sign, config, path, seam, axis, reach };
    });
    return { axis, normal, laneData, arms };
  });
  const breaks = roads[0].laneData.flatMap(({ d, crossings }) =>
    crossings.map((x) => ({ x, y: d, radius: gap })),
  );
  const lanePaths = roads.flatMap(({ axis, laneData }) =>
    laneData.map(({ d }) => [-end, end].map(x => pointOnAxis(axis, x, d))));
  const core = roads[0].arms;
  const coreLoop = [
    core[0].path.point(1, -h),
    core[1].path.point(0, -h),
    core[1].path.point(0, h),
    core[0].path.point(1, h),
  ];
  return { roads, breaks, coreLoop, gap, lanePaths };
}
