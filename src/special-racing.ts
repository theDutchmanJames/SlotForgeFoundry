import { braidSpan, dot, left, minus, move } from './geometry/solids.ts';
import { measuredLane, vertexNormals } from './geometry/import-track.ts';
import { borderEndProfile } from './geometry/border-ends.ts';
import { borderPath, maxBorderWidth } from './geometry/border-profile.ts';
import { laneOffsetAt, validateLaneBends } from './lane-adjustment.ts';
import { hasSlotPosition } from './slot-position.ts';
import { fitPlate } from './geometry/plate.ts';
import type { Vec2 } from './types.ts';
import type { BorderSide } from './geometry/placements.ts';
import type { TrackParams, TrackPath } from './track.ts';

/** The settings of a hairpin, a lane crossover, a late-apex duel or a chicane. Each reads its own. */
interface RacingSpecial {
  type: string;
  crossingAt: number;
  isolation: number;
  apex: number;
  offset: number;
  hand: string;
  entryRadius: number;
  exitRadius: number;
  /** Lane crossover: how much of the road the lanes take to change sides, in mm; all of it when left out. */
  swapLength?: number;
}
/** A racing special: a hairpin, a lane crossover, a late-apex duel or a chicane. */
export type RacingPiece = TrackParams & { special: RacingSpecial };
/** Where the axis of a racing piece runs, and which way, at one point along it. */
interface AxisFrame {
  xy: Vec2;
  direction: Vec2;
}
/** A stretch of a chicane's axis: straight, or a circular arc of its curvature. */
interface AxisSpan {
  start: number;
  end: number;
  frame(d: number): AxisFrame;
  curvature: number;
}
/** The axis of a racing corner. */
type CurveAxis = ReturnType<typeof curveAxis>;
/** The axis of any racing piece: what a chicane has, and what only a corner has. */
type Axis = ReturnType<typeof chicaneAxis> & Partial<CurveAxis>;

const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sample = <T>(steps: number, at: (t: number) => T) =>
  Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
const smooth = (t: number) => t * t * t * (10 + t * (-15 + 6 * t));
const mix = (a: Vec2, b: Vec2, t: number) => move(a, minus(b, a), t);
const degrees = (angle: number) => (angle * Math.PI) / 180;
export const isRacingPiece = (p: { special?: { type: string } | null }): p is RacingPiece =>
  ['hairpin', 'r0Crossover', 'crossover', 'duel', 'chicane'].includes(p.special?.type as string);
/** A piece whose lanes change sides once: the R0 Crossover, or the lane crossover on a straight or a corner. */
const crossesOnce = (type: unknown) => type === 'r0Crossover' || type === 'crossover';
/** A crossover: a hairpin that crosses its lanes twice, or a piece that crosses them once. */
export const isCrossover = (type: unknown) => type === 'hairpin' || crossesOnce(type);
/** Where the road of a racing piece starts on its inside: the R0 Crossover fills the whole half disc. */
export const roadInside = (p: { special?: { type: string } | null; radius: number; width: number }) =>
  p.special?.type === 'r0Crossover' ? -p.radius : -p.width / 2;
/** The angle, in degrees, at which the two lanes of an R0 Crossover cross. */
export const r0CrossingAngle = (p: { radius: number; laneSpacing: number }) =>
  (2 * Math.asin(Math.min(1, p.laneSpacing / (2 * p.radius))) * 180) / Math.PI;
type SwapPiece = { kind: string; length: number; radius: number; angle: number; laneSpacing: number; special: { swapLength?: number } };
/** The road of a lane crossover along its centre line, in mm. */
export const swapRoad = (p: Pick<SwapPiece, 'kind' | 'length' | 'radius' | 'angle'>) =>
  p.kind === 'curve' ? (p.radius * p.angle * Math.PI) / 180 : p.length;
/** How much of that road its lanes take to change sides. */
export const swapLengthOf = (p: SwapPiece) => Math.min(p.special.swapLength ?? Infinity, swapRoad(p));
/** The angle, in degrees, at which the lanes of a lane crossover cross. */
export const swapAngle = (p: SwapPiece) =>
  (2 * Math.atan((Math.PI * p.laneSpacing) / (2 * swapLengthOf(p))) * 180) / Math.PI;

function within(value: number, min: number, max: number, name: string) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw Error(name + ' must be between ' + min + ' and ' + max + '.');
}

// Each shift consists of two true tangent circular arcs and a diagonal straight.
// Solve the endpoint displacement for turn angle using tan(angle / 2). Increasing
// the specified footprint length opens the line at the same requested radius.
function shiftGeometry(run: number, offset: number, radius: number, label: string) {
  const discriminant = run * run - offset * (4 * radius - offset);
  const z = offset / (run + Math.sqrt(Math.max(0, discriminant)));
  const angle = 2 * Math.atan(z);
  const diagonal =
    run * Math.cos(angle) + (offset - 2 * radius) * Math.sin(angle);
  if (discriminant < -1e-7 || angle >= Math.PI / 2 || diagonal < -1e-6)
    throw Error(
      'The ' +
        label +
        ' bend cannot fit its radius and offset. Lengthen the chicane, reduce its offset or use a smaller ' +
        label +
        ' radius.',
    );
  return { angle, diagonal: Math.max(0, diagonal) };
}

export function validateRacingPiece(p: RacingPiece) {
  const s = p.special;
  // The racing lines are laid out about the road centre.
  if (hasSlotPosition(p))
    throw Error('Special pieces define their own lanes. Set Slots on the road to Centred.');
  if (s.type === 'chicane') {
    if (p.kind !== 'straight')
      throw Error('The bus-stop chicane uses a straight entry and exit.');
    if (!['left', 'right'].includes(s.hand))
      throw Error('Choose the first turn direction.');
    within(s.offset, 1, 5000, 'Chicane lateral offset (mm)');
    const shoulder =
      p.width / 2 +
      Math.max(
        ...(['inner', 'outer'] as const).map((side) =>
          p.borderSide === side || p.borderSide === 'both'
            ? maxBorderWidth(p, side)
            : 0,
        ),
      );
    for (const [label, r] of [
      ['entry', s.entryRadius],
      ['exit', s.exitRadius],
    ] as [string, number][]) {
      within(r, 1, 20000, 'Chicane ' + label + ' radius (mm)');
      if (r <= shoulder + 0.1)
        throw Error(
          'The ' +
            label +
            ' radius must exceed ' +
            Number((shoulder + 0.1).toFixed(2)) +
            ' mm to clear the road and its borders.',
        );
      shiftGeometry(0.42 * p.length, s.offset, r, label);
    }
    return;
  }
  if (s.type === 'crossover') {
    if (p.lanes !== 2) throw Error('A lane crossover changes the sides of two lanes. Choose a two-lane pack.');
    if (p.laneAdjustment)
      throw Error('A lane crossover lays out its own slots. Set lane spacing through the piece to Uniform.');
    if (p.kind === 'curve') within(p.angle, 10, 180, 'Sweep of the lane crossover (degrees)');
    if (s.swapLength !== undefined) within(s.swapLength, 20, 20000, 'Length of the crossing (mm)');
    within(s.isolation, 0.2, 12, 'Braid isolation clearance (mm)');
    const angle = swapAngle(p);
    if (angle < 12)
      throw Error('The lanes would cross at only ' + angle.toFixed(1) + '°, too shallow for a guide to follow. Let them change sides over at most ' +
        Math.floor((Math.PI * p.laneSpacing) / (2 * Math.tan((6 * Math.PI) / 180))) + ' mm.');
    if (angle > 100)
      throw Error('The lanes would change sides too sharply. Give the crossing at least ' +
        Math.ceil((Math.PI * p.laneSpacing) / (2 * Math.tan((50 * Math.PI) / 180))) + ' mm of road.');
    return;
  }
  if (p.kind !== 'curve' || p.lanes !== 2)
    throw Error(
      'This racing corner needs a two-lane curve. Choose a two-lane pack.',
    );
  if (p.laneAdjustment)
    throw Error(
      'This corner defines its own racing lines. Set lane spacing through the piece to Uniform.',
    );
  if (s.type === 'r0Crossover') {
    if (p.angle !== 180)
      throw Error('The R0 Crossover turns through half a circle. Set the sweep angle to 180°.');
    within(s.isolation, 0.2, 12, 'Braid isolation clearance (mm)');
    if (p.borderSide === 'inner' || p.borderSide === 'both')
      throw Error('The R0 Crossover is filled inside its turn, so it takes no inside border. Set Borders to None or Outside.');
    // Both ends lie on one straight edge, a lane radius either side of the middle.
    if (p.radius < p.width / 2 + 1)
      throw Error('The lane radius must be at least ' + Math.ceil(p.width / 2 + 1) +
        ' mm, half the road width and a little more, so the two ends of the crossover do not overlap.');
    const angle = r0CrossingAngle(p);
    if (angle < 12)
      throw Error('The lanes would cross at only ' + angle.toFixed(1) +
        '°, too shallow for a guide to follow. Make the lane radius at most ' +
        Math.floor(p.laneSpacing / (2 * Math.sin((6 * Math.PI) / 180))) + ' mm.');
  } else if (s.type === 'hairpin') {
    within(p.angle, 45, 210, 'Crossover hairpin sweep (degrees)');
    within(s.crossingAt, 0.12, 0.38, 'First crossing position');
    within(s.isolation, 0.2, 12, 'Braid isolation clearance (mm)');
  } else {
    within(p.angle, 70, 145, 'Late-apex corner sweep (degrees)');
    within(s.apex, 0.52, 0.75, 'Outside lane apex position');
  }
}

const bendSteps = (angle: number, radius: number) =>
  Math.max(
    2,
    Math.ceil(angle / (2 * Math.acos(1 - 0.025 / Math.max(1, radius)))),
  );

function chicaneAxis(p: RacingPiece) {
  const { offset, hand, entryRadius, exitRadius } = p.special;
  const sign = hand === 'left' ? 1 : -1;
  const spans: AxisSpan[] = [];
  let x = -p.length / 2,
    y = 0,
    heading = 0,
    total = 0;
  function append(length: number, curvature: number) {
    if (length < 1e-8) return;
    const start: Vec2 = [x, y],
      a = heading,
      end = total + length;
    function frame(d: number): AxisFrame {
      const b = a + curvature * d;
      const xy: Vec2 = curvature
        ? [
            start[0] + (Math.sin(b) - Math.sin(a)) / curvature,
            start[1] + (Math.cos(a) - Math.cos(b)) / curvature,
          ]
        : move(start, [Math.cos(a), Math.sin(a)], d);
      return { xy, direction: [Math.cos(b), Math.sin(b)] };
    }
    spans.push({ start: total, end, frame, curvature });
    [x, y] = frame(length).xy;
    heading += curvature * length;
    total = end;
  }
  function shift(radius: number, turn: number, label: string) {
    const { angle, diagonal } = shiftGeometry(
      0.42 * p.length,
      offset,
      radius,
      label,
    );
    append(radius * angle, turn / radius);
    append(diagonal, 0);
    append(radius * angle, -turn / radius);
  }
  append(0.04 * p.length, 0);
  shift(entryRadius, sign, 'entry');
  append(0.08 * p.length, 0);
  shift(exitRadius, -sign, 'exit');
  append(0.04 * p.length, 0);
  const margin =
    p.width / 2 +
    Math.max(
      0,
      ...(['inner', 'outer'] as const).map((side) =>
        p.borderSide === side || p.borderSide === 'both'
          ? maxBorderWidth(p, side)
          : 0,
      ),
    );
  const knots = spans.flatMap((span) => {
    const length = span.end - span.start;
    const steps = span.curvature
      ? bendSteps(
          Math.abs(length * span.curvature),
          1 / Math.abs(span.curvature) + margin,
        )
      : 1;
    return sample(steps, (t) => (span.start + t * length) / total);
  });
  return {
    knots,
    total,
    frame(t: number) {
      const travel = t * total;
      const span = spans.find((item) => travel <= item.end) ?? spans.at(-1)!;
      return span.frame(travel - span.start);
    },
  };
}

function curveAxis(p: RacingPiece) {
  const angle = degrees(p.angle),
    arc = p.radius * angle;
  const entry = p.special.type === 'duel' ? (p.radius * 150) / 460 : 0;
  const exit = p.special.type === 'duel' ? (p.radius * 210) / 460 : 0;
  const total = entry + arc + exit;
  const arcT = (t: number) => (entry + arc * t) / total;
  const radial = (t: number, r: number): Vec2 => {
    const a = (t - 0.5) * angle;
    return [r * Math.sin(a), r * Math.cos(a) - p.radius];
  };
  const direction = (t: number): Vec2 => [
    Math.cos((t - 0.5) * angle),
    -Math.sin((t - 0.5) * angle),
  ];
  const steps = bendSteps(
    angle,
    Math.max(
      p.curveGridRadius || 0,
      p.radius +
        p.width / 2 +
        (['both', 'outer'].includes(p.borderSide)
          ? maxBorderWidth(p, 'outer')
          : 0),
    ),
  );
  const knots = [0, ...sample(steps, arcT), 1];
  function frame(t: number): AxisFrame {
    const u = Math.max(0, Math.min(1, (total * t - entry) / arc)),
      dir = direction(u);
    const longitudinal = total * t - entry - arc * u;
    return { xy: move(radial(u, p.radius), dir, longitudinal), direction: dir };
  }
  function station(xy: Vec2) {
    const a = Math.atan2(xy[0], xy[1] + p.radius);
    if (a < -angle / 2)
      return (
        (entry + dot(minus(xy, radial(0, p.radius)), direction(0))) / total
      );
    if (a > angle / 2)
      return (
        (entry + arc + dot(minus(xy, radial(1, p.radius)), direction(1))) /
        total
      );
    return arcT(a / angle + 0.5);
  }
  return {
    frame,
    knots,
    total,
    angle,
    radial,
    direction,
    station,
    entry,
    exit,
  };
}

// The plain road under a lane crossover on a straight.
function straightAxis(p: RacingPiece): Axis {
  return {
    knots: [0, 1],
    total: p.length,
    frame: (t: number): AxisFrame => ({ xy: [(t - 0.5) * p.length, 0], direction: [1, 0] }),
    station: (xy: Vec2) => xy[0] / p.length + 0.5,
  };
}

function axisFor(p: RacingPiece): Axis {
  if (p.special.type === 'crossover' && p.kind === 'straight') return straightAxis(p);
  return p.special.type === 'chicane' ? chicaneAxis(p) : curveAxis(p);
}
const across = (frame: AxisFrame, v: number) => move(frame.xy, left(frame.direction), v);

export function racingTrackPoint(p: RacingPiece, t: number, v: number) {
  return across(axisFor(p).frame(t), v);
}

// The later route joins one large circular exit arc, tangent at its measured
// apex and at the exit straight. The shorter lane keeps turning farther down
// the exit. Both end at the standard pack spacing and join direction.
function duelLanes(p: RacingPiece, axis: CurveAxis) {
  const h = p.laneSpacing / 2,
    { angle, radial, direction } = axis;
  const laneWall = Math.max(braidSpan(p), p.wall);
  const shoulderClearance =
    p.width / 2 -
    h -
    p.slotWidth / 2 -
    laneWall -
    1;
  const channel = p.slotWidth + 2 * laneWall;
  if (shoulderClearance <= 0 || p.laneSpacing <= channel + 1)
    throw Error(
      'Widen the road or reduce the slot and braid widths to leave room for the two racing lines.',
    );
  const scale = Math.min(
    p.laneSpacing / 100,
    shoulderClearance / 26,
    (p.laneSpacing - channel - 1) / 40,
  );
  const aPeak = 0.36,
    bPeak = p.special.apex,
    inner = p.radius - h,
    outer = p.radius + h;
  const insetA = 25 * scale,
    insetB = 39 * scale;
  const steps = Math.max(64, axis.knots.length);
  function approach(base: number, inset: number, peak: number) {
    return [
      move(radial(0, base), direction(0), -axis.entry),
      ...sample(steps, (t) => radial(t * peak, base - inset * smooth(t))),
    ];
  }
  const laneA = approach(inner, insetA, aPeak),
    laneB = approach(outer, insetB, bPeak);
  const a = laneA.at(-1)!,
    bRadius = outer - insetB,
    da = angle * (1 - aPeak),
    db = angle * (1 - bPeak);
  const aRadius = inner - insetA;
  const control = move(
    a,
    direction(aPeak),
    (inner - aRadius * Math.cos(da)) / Math.sin(da),
  );
  const bExit = insetB / Math.tan(db / 2);
  if (bExit >= axis.exit - 0.2)
    throw Error(
      'The late apex leaves too little exit straight. Increase the centre radius or move the apex earlier.',
    );
  const aExit = move(
    radial(1, inner),
    direction(1),
    Math.max(axis.exit * 0.77, (bExit + axis.exit) / 2),
  );
  const c1 = mix(a, control, 0.76),
    c2 = mix(aExit, control, 0.7);
  const bCurveRadius = bRadius + insetB / (1 - Math.cos(db));
  const bendCentre = radial(bPeak, bRadius - bCurveRadius);
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    laneA.push(
      mix(
        mix(mix(a, c1, u), mix(c1, c2, u), u),
        mix(mix(c1, c2, u), mix(c2, aExit, u), u),
        u,
      ),
    );
    const v = radial(bPeak + u * (1 - bPeak), bCurveRadius);
    laneB.push([bendCentre[0] + v[0], bendCentre[1] + v[1] + p.radius]);
  }
  laneA.push(move(radial(1, inner), direction(1), axis.exit));
  laneB.push(move(radial(1, outer), direction(1), axis.exit));
  return [laneA, laneB];
}

// Full lane order is restored at the far joint. Each swap uses a smooth
// transition with a nonzero crossing angle and zero slope at either end.
function hairpinOffset(p: RacingPiece, lane: number, t: number) {
  const x = 2 * Math.min(t, 1 - t),
    c = 2 * p.special.crossingAt;
  // Remap the selected crossing to the middle of a cosine. Both approaches
  // have zero slope at the joint and the apex, with a continuous slope at c.
  const phase = (x * (1 - c)) / (c + x * (1 - 2 * c));
  return (lane - 0.5) * p.laneSpacing * Math.cos(Math.PI * phase);
}

// The R0 Crossover: each lane is a half circle of the lane radius,
// its centre half a lane spacing to one side of the middle. Lane 1 enters on
// the inside and leaves on the outside, lane 2 the other way round, so both
// lanes are exactly as long, and they cross once, at the top of the turn.
function r0Offset(p: RacingPiece, lane: number, t: number) {
  const a = Math.PI * (t - 0.5),
    cx = (0.5 - lane) * p.laneSpacing;
  return cx * Math.sin(a) + Math.sqrt(p.radius * p.radius - cx * cx * Math.cos(a) ** 2) - p.radius;
}

// A lane crossover: the lanes change sides over the middle of the road, with
// no slope where they start and end, so they run straight into the next piece.
function swapOffset(p: RacingPiece, lane: number, t: number) {
  const u = Math.max(0, Math.min(1, 0.5 + ((t - 0.5) * swapRoad(p)) / swapLengthOf(p)));
  return (lane - 0.5) * p.laneSpacing * Math.cos(Math.PI * u);
}

function offsetOfLane(path: TrackPath, t: number, lane: Vec2[]) {
  const centre = path.point(t, 0),
    dir = path.tangent(t),
    norm = left(dir);
  let best = Infinity;
  for (let i = 1; i < lane.length; i++) {
    const a = minus(lane[i - 1], centre),
      b = minus(lane[i], centre);
    const da = dot(a, dir),
      db = dot(b, dir);
    if (da > 1e-7 || db < -1e-7 || db - da <= 1e-10) continue;
    const v = dot(mix(a, b, Math.max(0, Math.min(1, -da / (db - da)))), norm);
    if (Math.abs(v) < Math.abs(best)) best = v;
  }
  return best;
}

function distanceToLane(xy: Vec2, curve: Vec2[]) {
  let closest = Infinity;
  for (let i = 1; i < curve.length; i++) {
    const origin = curve[i - 1],
      v = minus(curve[i], origin);
    const t = Math.max(0, Math.min(1, dot(minus(xy, origin), v) / dot(v, v)));
    closest = Math.min(closest, distance(xy, move(origin, v, t)));
  }
  return closest;
}

// Find full-width, square braid ends on each lane. Leave the guide cutter
// continuous across the insert. Distance is taken to the entire opposing
// guide, so a change in crossing angle also changes the insulating span.
function isolationSites(p: RacingPiece, path: TrackPath, axis: CurveAxis) {
  const acrossWidth =
    2 * (p.slotWidth / 2 + braidSpan(p)) + p.special.isolation;
  const once = crossesOnce(p.special.type);
  const crossings = once ? [0.5] : [p.special.crossingAt, 1 - p.special.crossingAt];
  const sites = path.measuredLanes!.map((lane, i) => {
    const other = path.laneCurves![1 - i];
    const ts = path.laneStations!;
    return crossings.map((c, j) => {
      const k = ts.findIndex((t) => Math.abs(t - c) < 1e-10);
      const cT = lane.ts[k];
      const mid = lane.ts[ts.findIndex((t) => Math.abs(t - 0.5) < 1e-10)];
      const bounds = once ? [0, 1] : j === 0 ? [0, mid] : [mid, 1];
      const result = bounds.map((outside) => {
        let clear = outside,
          inside = cT;
        if (distanceToLane(lane.at(clear), other) <= acrossWidth + 1)
          throw Error(
            'Braid breaks run together. Increase lane spacing, or reduce the braid width or isolation clearance.',
          );
        for (let n = 0; n < 25; n++) {
          const t = (clear + inside) / 2;
          if (distanceToLane(lane.at(t), other) < acrossWidth) inside = t;
          else clear = t;
        }
        return clear;
      });
      return result;
    });
  });
  const protectedStations = crossings.map((_, j) => {
    const starts: number[] = [],
      ends: number[] = [];
    path.measuredLanes!.forEach((lane, i) => {
      const [a, b] = sites[i][j];
      const pad = (p.wall + p.braidFeedLength + 0.5) / lane.total;
      // The braid feeds lie beside the slot. Where the lanes cross the turn
      // steeply, as on the R0 Crossover, their outer corners reach
      // further round it than the slot does.
      const beside = p.slotWidth / 2 + braidSpan(p) + p.wall;
      for (const v of [-beside, 0, beside]) {
        starts.push(axis.station(lane.atOffset(a - pad, v)));
        ends.push(axis.station(lane.atOffset(b + pad, v)));
      }
    });
    return [Math.min(...starts), Math.max(...ends)];
  });
  return { sites, protectedStations, crossings };
}

export function racingPath(p: RacingPiece) {
  validateRacingPiece(p);
  const axis = axisFor(p);
  const stations = new Set(axis.knots);
  for (const count of [32, p.segments, p.borderSegments])
    sample(count, (t) => stations.add(t));
  stations.add(p.apexPosition);
  const path: TrackPath = {
    total: axis.total,
    stations: [...stations].sort((a, b) => a - b),
    point: (t: number, v: number) => across(axis.frame(t), v),
    tangent: (t: number) => axis.frame(t).direction,
    normal: (t: number) => left(axis.frame(t).direction),
  };
  const type = p.special.type;
  if (type === 'duel') {
    path.laneCurves = duelLanes(p, axis as CurveAxis);
    const shoulder =
      p.width / 2 -
      (p.slotWidth / 2 +
        Math.max(braidSpan(p), p.hollow ? p.wall : 0));
    for (const lane of path.laneCurves) {
      let previous = -Infinity;
      for (const xy of lane) {
        const t = axis.station!(xy);
        const frame = axis.frame(t);
        if (
          t < previous - 1e-7 ||
          Math.abs(dot(minus(xy, frame.xy), left(frame.direction))) >= shoulder
        )
          throw Error(
            'The late-apex slot runs out of road. Increase the width or centre radius, or move the apex earlier.',
          );
        previous = t;
      }
    }
    path.laneOffsets = (t) =>
      path.laneCurves!.map((curve) => offsetOfLane(path, t, curve));
  } else {
    path.laneOffsets = (t) =>
      Array.from({ length: p.lanes }, (_, i) =>
        type === 'hairpin' ? hairpinOffset(p, i, t) : type === 'r0Crossover' ? r0Offset(p, i, t) : type === 'crossover' ? swapOffset(p, i, t) : laneOffsetAt(p, i, t),
      );
    const laneStations = new Set<number>(isCrossover(type) ? [] : axis.knots);
    if (isCrossover(type)) {
      const steps = Math.max(160, axis.knots.length * 2);
      sample(steps, (t) => laneStations.add(t));
      if (type === 'crossover') {
        // Fine enough over the crossing itself, and a point where it starts and ends.
        const share = swapLengthOf(p) / swapRoad(p);
        sample(steps, (u) => laneStations.add(0.5 + (u - 0.5) * share));
      }
      for (const t of crossesOnce(type) ? [0.5] : [p.special.crossingAt, 0.5, 1 - p.special.crossingAt])
        laneStations.add(t);
    } else if (p.laneAdjustment) sample(160, (t) => laneStations.add(t));
    path.laneStations = [...laneStations]
      .sort((a, b) => a - b)
      .filter((t, i, ts) => !i || t - ts[i - 1] > 1e-10);
    path.laneCurves = Array.from({ length: p.lanes }, (_, i) =>
      path.laneStations!.map((t) => path.point(t, path.laneOffsets!(t)[i])),
    );
  }
  path.laneNormals = path.laneCurves.map((lane) => {
    validateLaneBends(p, lane);
    const normals = vertexNormals(lane);
    normals[0] = left(path.tangent(0));
    normals[normals.length - 1] = left(path.tangent(1));
    return normals;
  });
  path.measuredLanes = path.laneCurves.map((lane, i) =>
    measuredLane(lane, path.laneNormals![i]),
  );
  function edgeSpan(sign: number, a: number, b: number) {
    const ts = [a, ...path.stations.filter((t) => t > a && t < b), b];
    const xy = ts.map((t) => path.point(t, (sign * p.width) / 2));
    return xy.slice(1).reduce((len, v, i) => len + distance(xy[i], v), 0);
  }
  path.edgeLength = (sign) => edgeSpan(sign, 0, 1);
  path.segmentLengths = Array.from({ length: p.segments }, (_, i) =>
    Math.min(
      ...[-1, 1].map((sign) =>
        edgeSpan(sign, i / p.segments, (i + 1) / p.segments),
      ),
    ),
  );
  path.minLength = Math.min(path.edgeLength(-1), path.edgeLength(1));
  if (isCrossover(type)) {
    Object.assign(path, isolationSites(p, path, axis as CurveAxis));
  }
  return path;
}

// Cut a small two-ended window from the actual racing geometry. Translate and
// rotate its ends into their assembled position so both clip pockets and their
// neighbouring slots occupy the same relative positions as the full piece.
export function racingJointSamplePath(source: TrackPath, p: RacingPiece, joint: string, length: number) {
  const internal = joint === 'seam';
  const swaps = !internal && crossesOnce(p.special.type);
  const middle = p.segments > 1 ? Math.floor(p.segments / 2) / p.segments : 0.5;
  const start = internal ? middle : 1;
  const finish = internal ? middle : 0;
  let before = Math.min(length / (2 * source.total!), start);
  let after = Math.min(length / (2 * source.total!), 1 - finish);
  for (const [lo, hi] of source.protectedStations ?? []) {
    if (internal && lo <= middle && middle <= hi)
      throw Error(
        'The selected road seam passes through the crossover. Change the segment count before exporting its test joint.',
      );
    if (hi < start) before = Math.min(before, start - hi);
    if (lo > finish) after = Math.min(after, lo - finish);
  }
  const station = (t: number) =>
    t < 0.5 ? start + (2 * t - 1) * before : finish + (2 * t - 1) * after;
  const origin = (t: number) => (t < 0.5 ? start : finish);
  function local(t: number, v: Vec2): Vec2 {
    const longitudinal = source.tangent(origin(t));
    return [dot(v, longitudinal), dot(v, left(longitudinal))];
  }
  const path = {
    point(t, v) {
      return local(
        t,
        minus(source.point(station(t), v), source.point(origin(t), 0)),
      );
    },
    tangent(t) {
      return local(t, source.tangent(station(t)));
    },
    laneOffsets(t) {
      // A crossover that crosses once swaps its lanes: across a joint between its two
      // ends, the slot that leaves on one side runs on in the slot on that side.
      const offsets = source.laneOffsets!(station(t));
      return swaps && t >= 0.5 ? offsets.reverse() : offsets;
    },
  } as TrackPath;
  const ts = new Set(sample(80, (t) => t));
  for (const t of source.stations) {
    if (t > start - before && t < start)
      ts.add(0.5 + (0.5 * (t - start)) / before);
    if (t > finish && t < finish + after)
      ts.add(0.5 + (0.5 * (t - finish)) / after);
  }
  const exact = [...ts].map((t) =>
    Math.abs(2 * t - Math.round(2 * t)) < 2e-10 ? Math.round(2 * t) / 2 : t,
  );
  path.stations = exact
    .sort((a, b) => a - b)
    .filter((t, i, all) => !i || t - all[i - 1] > 1e-10);
  path.laneCurves = source.laneCurves!.map((_, i) =>
    path.stations.map((t) => path.point(t, path.laneOffsets!(t)[i])),
  );
  path.laneNormals = path.laneCurves.map((lane) => vertexNormals(lane));
  path.normal = (t) => left(path.tangent(t));
  path.segmentLengths = [
    [0, 0.5],
    [0.5, 1],
  ].map(([a, b]) =>
    Math.min(
      ...[-1, 1].map((sign) => {
        const line = path.stations
          .filter((t) => t >= a && t <= b)
          .map((t) => path.point(t, (sign * p.width) / 2));
        return line
          .slice(1)
          .reduce((sum, xy, i) => sum + distance(xy, line[i]), 0);
      }),
    ),
  );
  return path;
}

/**
 * How many slices an R0 Crossover prints in: the fewest, an odd number
 * so that one slice is centred on the crossing, that each fit the plate,
 * turned as it lies best, and whose middle slice holds the whole crossing
 * with its braid breaks. Where no count does both, the most slices that
 * still keep the crossing whole.
 */
export function r0Segments(p: RacingPiece, plate: { width: number; depth: number } = { width: 200, depth: 200 }) {
  const [a, b] = racingPath({ ...p, segments: 1 }).protectedStations![0];
  const span = Math.max(b - 0.5, 0.5 - a) * 2;
  // Its borders print apart, in their own segments.
  const reach = p.radius + p.width / 2;
  let best = 1;
  for (let n = 1; n <= 31; n += 2) {
    if (1 / n <= span) break;
    best = n;
    const turn = Math.PI / n;
    const wedge: Vec2[] = [[0, 0], ...sample(24, (u) => [reach * Math.cos(turn * u), reach * Math.sin(turn * u)] as Vec2)];
    if (fitPlate(wedge, plate.width, plate.depth).fits) return n;
  }
  return best;
}

export function racingPlan(p: RacingPiece) {
  const path = racingPath(p),
    edge = p.width / 2;
  const bound = (ts: number[], fn: (t: number) => number) => ts.map((t) => path.point(t, fn(t)));
  const inside = roadInside(p);
  const outline = [
    ...(p.special.type === 'r0Crossover' ? [path.point(0.5, inside)] : bound(path.stations, () => inside)),
    ...bound(path.stations, () => edge).reverse(),
  ];
  const borders: Vec2[][] = [];
  for (const [side, sign] of [
    ['inner', -1],
    ['outer', 1],
  ] as [BorderSide, number][]) {
    if (p.borderSide !== side && p.borderSide !== 'both') continue;
    const b = borderEndProfile(borderPath(path, p, side), p, side);
    const rim = b.stations.map((t) => b.path.point(t, sign * edge));
    const free = b.stations.map((t) =>
      b.path.point(t, sign * (edge + b.widthAt(t))),
    );
    borders.push([...rim, ...free.reverse()]);
  }
  const details: Vec2[][] = [];
  if (path.sites && p.braidWidth)
    for (const [i, sites] of path.sites.entries()) {
      const lane = path.measuredLanes![i],
        lo = p.slotWidth / 2 + p.braidGap;
      for (const t of sites.flat())
        for (const sign of [-1, 1])
          details.push([
            lane.atOffset(t, sign * lo),
            lane.atOffset(t, sign * (lo + p.braidWidth)),
          ]);
    }
  return { outlines: [outline], lanes: path.laneCurves!, borders, details };
}
