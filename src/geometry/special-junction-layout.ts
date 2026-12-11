import { borderPath, borderWidth, maxBorderWidth } from './border-profile.ts';
import { borderEndProfile, borderSeam } from './border-ends.ts';
import { braidSpan } from './solids.ts';
import { pitBraidLayout, validateBraidDistances, validatePitContacts } from './pit-braids.ts';
import { pitActuatorSpec, turnoutOutline } from './pit-turnout.ts';
import { validatePitMotorSettings } from './pit-motor-settings.ts';
import { pitDriveLayout } from './pit-drive.ts';
import { validateTurnoutDrive } from './turnout-drive.ts';
import { pitWhiteLines } from './pit-white-line.ts';
import { turnoutPlan, validateTurnout } from './turnout-layout.ts';
import { LANE_CHANGE_LIMITS, bendPoint, densify, laneChangeOnRoad, unrolled, validateLaneChange } from './lane-change.ts';
import {
  diamondLayout,
  jokerInfields,
  jokerKeep,
  keyhole,
  offsets,
  pitExitOnly,
  pitLayout,
  pitOpen,
  pitPrintPath,
  PIT_BOX,
  PIT_OPEN_RUN,
  pitEaseBend,
  pitLengthFor,
  pitRise,
  pitRoadWidth,
  pitSensors,
  pitSides,
  pitStations,
  pitTransitionLength,
  pointOnAxis,
} from './special-junction-paths.ts';
export {
  diamondLayout,
  offsets,
  PIT_ENDS,
  pitExitOnly,
  pitLengthFor,
  pitStations,
  pitTransitionLength,
  PIT_BOX,
  PIT_OPEN_RUN,
  pitOpen,
  pitRoadWidth,
  pitLayout,
  pitPrintPath,
  pitSensors,
  jokerInfields,
  jokerKeep,
  JOKER_INFIELD_PLATE,
  pointOnAxis,
} from './special-junction-paths.ts';
import type { Vec2 } from '../types.ts';
import type { BorderSide } from './placements.ts';
import type { BorderEndPath } from './border-ends.ts';
import type { TrackPiece } from './import-track.ts';
import type { JunctionPiece, PitPrintPath } from './special-junction-paths.ts';

const fmtMm = (v: number) => String(Number(v.toFixed(1)));

/** A road's drawing path, as the border outlines read it. */
type BorderOutlinePath = BorderEndPath & { borderSeams?: number[] };

export const sides = (p: { borderSide: string }) =>
  ['inner', 'outer'].filter(
    (s): s is BorderSide => p.borderSide === s || p.borderSide === 'both',
  );
export const bandPolygon = (
  path: { stations: number[]; point(t: number, offset: number): Vec2 },
  t0: number,
  t1: number,
  lo: number | ((t: number) => number),
  hi: number | ((t: number) => number),
) => {
  const ts = [t0, ...path.stations.filter((t) => t > t0 && t < t1), t1];
  const edge = (value: number | ((t: number) => number)) =>
    ts.map((t) => path.point(t, typeof value === 'number' ? value : value(t)));
  return [...edge(lo), ...edge(hi).reverse()];
};

function borderPolygons(path: BorderOutlinePath, p: TrackPiece) {
  return sides(p).flatMap((side) => {
    const profile = borderEndProfile(
      borderPath(path, p, side),
      p,
      side,
      borderWidth,
    );
    const sign = side === 'outer' ? 1 : -1,
      edge = (sign * p.width) / 2;
    return Array.from({ length: p.borderSegments }, (_, i) =>
      bandPolygon(
        profile.path,
        borderSeam(profile.path, p, i),
        borderSeam(profile.path, p, i + 1),
        edge,
        (t) => edge + sign * profile.widthAt(t),
      ),
    );
  });
}

export function diamondJumperSize(p: Pick<TrackPiece, 'height' | 'slotDepth' | 'braidWidth'>) {
  const depth = Math.min(1.8, p.height - p.slotDepth - 0.45);
  const width = Math.min(2, p.braidWidth * 0.8);
  // Leads of different circuits cross below the deck. Reserve room to stack
  // two insulated wires plus a small clearance above the table face.
  const wireOD = Math.max(
    0,
    Math.floor(100 * (Math.min(width, depth / 2) - 0.1)) / 100,
  );
  return { depth, width, wireOD };
}

export function validateSpecialJunction(piece: JunctionPiece) {
  // A pit lane on a curve is checked as laid out, straight along its centre line.
  if (piece.special.type === 'pit' && piece.kind === 'curve') {
    const { radius, angle } = piece as JunctionPiece & { radius: number; angle: number };
    if (!(Number.isFinite(radius) && radius - piece.width / 2 - (piece.special.side !== 'left' ? piece.special.pitOffset : 0) >= 20))
      throw Error('The curve is too tight for this pit lane: its inside edge needs a radius of at least 20 mm. Increase the centre radius, or put the pit on the outside.');
    if (!(Number.isFinite(angle) && angle > 0 && angle <= 180)) throw Error('Choose a sweep angle up to 180° for a pit lane on a curve.');
    if (piece.special.pitGrid) throw Error('A pit grid marker is not available on a curved pit lane yet. Switch it off.');
  }
  // A pit exit has no flipper: its drive and receivers are not checked.
  const straight = piece.special.type === 'pit' ? unrolled(piece) : piece;
  const p = piece.special.type === 'pit' && pitExitOnly(piece.special)
    ? { ...straight, special: { ...straight.special, motorMount: false, driveBelow: false, irSensor: false } }
    : straight;
  const s = p.special;
  if (
    !(
      Number.isFinite(p.length) &&
      p.length > 0 &&
      Number.isFinite(p.width) &&
      p.width > 0
    )
  )
    throw Error('Choose a positive road length and width.');
  const outer = ((p.lanes - 1) * p.laneSpacing) / 2;
  const shelf = p.slotWidth / 2 + braidSpan(p);
  if (outer + Math.max(shelf, p.slotWidth / 2 + p.wall) >= p.width / 2)
    throw Error(
      'The outer lane needs more shoulder. Widen the road or reduce lane spacing.',
    );
  if (s.type === 'pit') {
    if (s.pitWhiteLine !== undefined && typeof s.pitWhiteLine !== 'boolean')
      throw Error('Choose on or off for the pit divider stripe.');
    if (s.pitCrossingStyle !== undefined && !['solid', 'dashed'].includes(s.pitCrossingStyle))
      throw Error('Choose solid or dashed pit entry and exit markings.');
    validatePitMotorSettings(s);
    validatePitContacts(s);
    validateBraidDistances(s);
    if (s.irSensor !== undefined && typeof s.irSensor !== 'boolean')
      throw Error('Choose whether to make seats for infrared receivers.');
    if (s.irSensor) {
      for (const [k, name] of [['sensorSize', 'Receiver diameter'], ['sensorLead', 'Receiver before the flipper']] as const) {
        const [min, max] = LANE_CHANGE_LIMITS[k];
        const value = s[k] as number;
        if (!(Number.isFinite(value) && value >= min && value <= max))
          throw Error(name + ' must be between ' + min + ' and ' + max + ' mm.');
      }
      if (p.height - p.slotDepth < 1) throw Error('Leave at least 1 mm under the guide for the infrared receivers.');
    }
    if (!['left', 'right', 'both'].includes(s.side))
      throw Error('Choose a left, right or mirrored pair of pits.');
    if (s.pitEnds !== undefined && !['both', 'entry', 'exit'].includes(s.pitEnds))
      throw Error('Choose whether the pit lane rejoins at both ends, or only at its entry or its exit.');
    if (pitOpen(s)) {
      const which = s.pitEnds === 'entry' ? 'pit entry' : 'pit exit';
      if (s.preset === 'joker') throw Error('A joker lane rejoins the road at both ends. Set Pit ends to entry and exit.');
      if (s.pitWhiteLine) throw Error('The pit divider stripe is not available on a ' + which + ' yet. Switch it off.');
      if (s.pitGrid) throw Error('A pit grid marker is not available on a ' + which + ' yet. Switch it off.');
      // At the open end the pit lane is a one-lane road beside the main road.
      for (const sign of pitSides(s.side)) {
        const need = pitRoadWidth(p, sign);
        if (!(Number.isFinite(s.pitOffset) && s.pitOffset >= need - 1e-9))
          throw Error('On a ' + which + ' the pit lane leaves as a one-lane road ' + fmtMm(need) + ' mm wide, beside the main road. Set Pit lane offset to at least ' + fmtMm(need) + ' mm.');
      }
    }
    if (s.side === 'both' && p.lanes < 2)
      throw Error('Mirrored independent pits need at least two main lanes.');
    if (
      !(
        Number.isFinite(s.pitOffset) &&
        s.pitOffset > Math.max(p.slotWidth + 7, 2 * shelf + 1) &&
        s.pitOffset <= 2000
      )
    )
      throw Error(
        'Increase pit offset until both braid shelves and the turnout pivot clear each other (maximum 2000 mm).',
      );
    const drive = pitActuatorSpec(p);
    if (
      p.slotWidth < 2 ||
      p.slotDepth < 3.2 ||
      p.height - p.slotDepth < drive.minGuideFloor - 1e-9 ||
      p.slotDepth - p.braidDepth < 2.8
    )
      throw Error(
        `The pit turnout needs a guide at least 2 mm wide and 3.2 mm deep, with 2.8 mm below the braid shelf. Leave at least ${Number(drive.minGuideFloor.toFixed(2))} mm under the guide for the underside linkage channel.`,
      );
    if (drive.screwMin > drive.screwMax)
      throw Error('Increase track height and guide depth to leave room for the actuator key and a blind retaining screw below the road surface.');
    // The pit lane's transition: how far it takes to move out, and back.
    if (s.pitTransition !== undefined) {
      const [min, max] = PIT_TRANSITION_LIMITS;
      if (!(Number.isFinite(s.pitTransition) && s.pitTransition >= min && s.pitTransition <= max))
        throw Error('Pit lane transition must be between ' + min + ' and ' + max + ' mm.');
      const need = pitLengthFor(s.pitTransition, s.pitEnds);
      if (p.length < need - 1e-6)
        throw Error('A pit lane transition of ' + fmtMm(s.pitTransition) + ' mm needs a pit at least ' + fmtMm(need) +
          ' mm long along its centre line' + (piece.kind === 'curve' ? ', a longer sweep' : '') + '. Lengthen the pit or shorten the transition.');
    }
    const transition = pitTransitionLength(p);
    if (transition ** 2 / (pitEaseBend(s) * s.pitOffset) < Math.max(14, 3 * shelf))
      throw Error(
        'The pit approach bends too sharply. Lengthen the pit lane transition or the road, or reduce pit offset.',
      );
    const { forks, lanePaths } = pitLayout(p);
    if (s.motorMount) validateTurnoutDrive(s);
    if (s.motorMount)
      forks.forEach((fork, i) => pitDriveLayout(p, fork, lanePaths[p.lanes + i]));
    return;
  }
  if (s.type === 'turnout') return validateTurnout(p);
  if (s.type === 'laneChange') {
    validateLaneChange(p);
    return;
  }
  if (s.type !== 'diamond')
    throw Error('Choose an available special junction.');
  if (
    !(
      Number.isFinite(s.crossingAngle) &&
      s.crossingAngle >= 55 &&
      s.crossingAngle <= 125
    )
  )
    throw Error('Choose a diamond crossing angle between 55° and 125°.');
  if (
    !(Number.isFinite(s.isolation) && s.isolation >= 0.25 && s.isolation <= 40)
  )
    throw Error('Choose 0.25–40 mm of extra braid isolation at the diamond.');
  const { roads, gap } = diamondLayout(p);
  if (
    p.braidWidth &&
    (diamondJumperSize(p).depth < 0.5 || !diamondJumperSize(p).wireOD)
  )
    throw Error(
      'The diamond needs at least 0.95 mm under the guide and braid wide enough for recessed jumper leads. Reduce guide depth or increase track height or braid width.',
    );
  const rad = (s.crossingAngle * Math.PI) / 180;
  if (
    p.braidWidth > 0 &&
    p.lanes > 1 &&
    2 * gap + 4 >= p.laneSpacing / Math.sin(rad)
  )
    throw Error(
      'The insulating gaps would remove the braid between crossings. Increase lane spacing or reduce braid width and isolation.',
    );
  for (const road of roads)
    for (const arm of road.arms) {
      for (const sign of [-1, 1]) {
        const side = sign === 1 ? 'outer' : 'inner';
        const width = sides(p).includes(side) ? maxBorderWidth(p, side) : 0;
        if (arm.reach(sign * (p.width / 2 + width)) < 5)
          throw Error(
            'Lengthen the diamond arms, narrow the borders or bring the crossing angle closer to 90° so its four ends stay clear.',
          );
      }
    }
  if (
    p.lanes > 0 &&
    p.braidWidth > 0 &&
    roads.some((road) =>
      road.laneData.some(({ d, crossings }) =>
        crossings.some(
          (x) =>
            x - gap - 2 <= road.arms[0].seam(d) ||
            x + gap + 2 >= road.arms[1].seam(d),
        ),
      ),
    )
  )
    throw Error(
      'The braid interruptions reach the central crossing edge. Widen the road or reduce lane spacing or braid isolation.',
    );
}

export function specialJunctionPlan(p: JunctionPiece) {
  validateSpecialJunction(p);
  if (p.special.type === 'turnout') return turnoutPlan(p);
  if (p.special.type === 'laneChange') {
    // On a curve, the layout bent onto the arc.
    const road = laneChangeOnRoad(p);
    const turnouts = road.flippers.map(({ side, outline, guide }) => ({ side, outline, guide }));
    const seat = road.model.settings.sensorSize / 2 + 0.1;
    const sensors = road.sensors.map(([x, y]) =>
      Array.from({ length: 25 }, (_, i): Vec2 => [x + seat * Math.cos(i * Math.PI / 12), y + seat * Math.sin(i * Math.PI / 12)]));
    const path = road.path;
    return {
      outlinePaths: [bandPolygon(path, 0, 1, -p.width / 2, p.width / 2)],
      lanePaths: road.lanePaths,
      borderPaths: borderPolygons(path as never, p),
      breaks: [],
      detailPaths: [...turnouts.map((f) => f.outline), ...road.conductors.map((c) => c.points), ...sensors],
      jumpers: road.jumpers,
      conductors: road.conductors,
      turnouts,
      sensors,
    };
  }
  if (p.special.type === 'pit') {
    // On a curve, laid out straight and bent onto the arc.
    const road = pitOnRoad(p);
    const { flat, geometry: raw, electrical, flatPath, path, line } = road;
    const { forks } = raw;
    const ring = (pts: Vec2[]) => line([...pts, pts[0]]);
    const open = flat.special.turnoutPosition === 'pit';
    const turnouts = forks.map((fork) => {
      const outline = turnoutOutline(fork, open ? 1 : 0);
      return { side: fork.side, outline: ring(outline),
        guide: line(open ? fork.pitGuide : fork.mainGuide) };
    });
    const stripes = pitWhiteLines(flat, raw);
    const seat = (flat.special.sensorSize ?? 3.2) / 2 + 0.1;
    const sensors = pitSensors(flat, raw, flatPath.cuts).map(({ point }) => {
      const [x, y] = road.bend(point);
      return Array.from({ length: 25 }, (_, i): Vec2 => [x + seat * Math.cos(i * Math.PI / 12), y + seat * Math.sin(i * Math.PI / 12)]);
    });
    // A joker lap's infield shows as a hole in the plate.
    const infields = jokerInfields(flat, raw, jokerKeep(raw, electrical)).map((r) => ring(r).slice(0, -1));
    const outline = bandPolygon(path, 0, 1, -p.width / 2, p.width / 2);
    return {
      sensors,
      outlinePaths: [infields.length ? keyhole(outline, infields) : outline],
      lanePaths: road.lanePaths,
      borderPaths: borderPolygons(path, p),
      breaks: [],
      detailPaths: [
        ...turnouts.map((f) => f.outline),
        ...electrical.conductors.map((c) => line(c.points)),
      ],
      jumpers: electrical.jumpers.map((j) => ({ ...j, from: road.bend(j.from), to: road.bend(j.to), openings: j.openings.map((o) => ({ ...o, outline: line(o.outline) })) })),
      conductors: electrical.conductors.map(({ driver, side, route, points, polygon }) =>
        ({ driver, side, route, points: line(points), polygon: line(polygon) })),
      turnouts,
      pitWhiteLines: stripes.paint.map((r) => ring(r as Vec2[]).slice(0, -1)),
      pitWhiteLineGrooves: stripes.grooves.map((r) => ring(r as Vec2[]).slice(0, -1)),
    };
  }  const { roads, breaks, gap, lanePaths } = diamondLayout(p);
  const h = p.length / 2,
    w = p.width / 2;
  const ends: Vec2[][] = [],
    borderPaths: Vec2[][] = [],
    detailPaths: Vec2[][] = [];
  for (const road of roads) {
    for (const arm of road.arms) {
      const outer = arm.sign > 0 ? 1 : 0;
      ends.push([
        arm.path.point(1 - outer, -w),
        arm.path.point(outer, -w),
        arm.path.point(outer, w),
        arm.path.point(1 - outer, w),
      ]);
      borderPaths.push(...borderPolygons(arm.path, arm.config));
    }
    for (const { d, crossings } of road.laneData) {
      const trackBraid = p.slotWidth / 2 + p.braidGap + p.braidWidth / 2;
      if (p.braidWidth > 0)
        for (const sign of [-1, 1]) {
          let start = -h;
          for (const x of crossings.concat(h + gap)) {
            detailPaths.push(
              [start, x - gap].map((q) =>
                pointOnAxis(road.axis, q, d + sign * trackBraid),
              ),
            );
            start = x + gap;
          }
        }
    }
  }
  const perimeter = ends.pop()!;
  const matches = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.001;
  while (ends.length) {
    const end = perimeter.at(-1)!;
    const index = ends.findIndex(
      (line) => matches(line[0], end) || matches(line.at(-1)!, end),
    );
    if (index < 0) throw Error('The diamond arm edges did not meet.');
    const [line] = ends.splice(index, 1);
    if (!matches(line[0], end)) line.reverse();
    perimeter.push(...line.slice(1));
  }
  perimeter.pop();
  return {
    outlinePaths: [perimeter],
    borderPaths,
    lanePaths,
    detailPaths,
    breaks,
  };
}

/**
 * A road path laid out straight, bent onto a curve (see lane-change.ts):
 * every point mapped by bend, the directions measured on the bent road.
 */
export function bentPath<P extends { point(t: number, d: number): Vec2; atOffset?(t: number, d: number): Vec2 }>(flat: P, bend: (q: readonly number[]) => Vec2, width: number) {
  const point = (t: number, d: number) => bend(flat.point(t, d));
  // Across the road is exactly along the line from the curve's centre, so
  // take the directions from there: an end face stays square to the road.
  const across = (t: number): Vec2 => {
    const a = point(t, -1), b = point(t, 1);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const tangent = (t: number): Vec2 => {
    const [x, y] = across(t);
    return [y, -x];
  };
  const edgeLength = (sign: number) => {
    let sum = 0, previous = point(0, (sign * width) / 2);
    for (let i = 1; i <= 600; i++) {
      const next = point(i / 600, (sign * width) / 2);
      sum += Math.hypot(next[0] - previous[0], next[1] - previous[1]);
      previous = next;
    }
    return sum;
  };
  return {
    ...flat,
    point,
    pointOnCircle: point,
    atOffset: (t: number, d: number) => bend((flat.atOffset ?? flat.point)(t, d)),
    tangent,
    normal: across,
    edgeLength,
    minLength: Math.min(edgeLength(-1), edgeLength(1)),
  };
}

/**
 * A pit lane as it lies on its road. On a curve it is laid out straight,
 * along the centre line, and bent onto the arc: flat is the unrolled piece,
 * geometry and electrical its layout there, path the road's print path on
 * the curve, and line bends a path of the layout.
 */
export function pitOnRoad(p: JunctionPiece) {
  // A pit exit is a pit entry turned end for end, with no flipper at its
  // merge: it is laid out as one, and everything is turned with the road.
  const exit = pitExitOnly(p.special);
  const unrolledPiece = unrolled(p);
  const flat = exit
    ? { ...unrolledPiece, special: { ...unrolledPiece.special, motorMount: false, driveBelow: false, irSensor: false } }
    : unrolledPiece;
  const layout = pitLayout(flat);
  const electrical = pitBraidLayout(flat, layout);
  const flatPath = pitPrintPath(layout.path, layout.forks, flat, electrical);
  // The exit's island strips keep clear of the merge as the entry's keep
  // clear of its flipper, but it has no flipper of its own.
  const geometry = exit ? { ...layout, forks: [] as typeof layout.forks } : layout;
  const curved = p.kind === 'curve';
  const curveBend = bendPoint(p as never);
  const turn = (q: readonly number[]): Vec2 => (exit ? [-q[0], q[1]] : [q[0], q[1]]);
  const bend = (q: readonly number[]): Vec2 => (curved ? curveBend(turn(q)) : turn(q));
  // A line keeps running the way the cars do.
  const line = (pts: readonly (readonly number[])[]) => {
    const out = curved ? densify(pts, 2).map(bend) : exit ? pts.map(bend) : (pts as Vec2[]);
    return exit ? out.reverse() : out;
  };
  const travel = exit ? turnedPitPath(flatPath) : flatPath;
  const path = curved ? (bentPath(travel, curveBend, p.width) as unknown as typeof flatPath) : travel;
  return { flat, geometry, electrical, flatPath, path, curved, exit, bend, curveBend, line, lanePaths: geometry.lanePaths.map(line) };
}

/** A pit's print path turned end for end: t runs the other way, and so does x. */
function turnedPitPath(path: PitPrintPath): PitPrintPath {
  const back = (t: number) => 1 - t;
  const turn = (q: Vec2): Vec2 => [-q[0], q[1]];
  return {
    ...path,
    stations: path.stations.map(back).reverse(),
    cuts: path.cuts.map(back).reverse(),
    segmentLengths: path.segmentLengths.slice().reverse(),
    point: (t: number, d: number) => turn(path.point(back(t), d)),
    atOffset: (t: number, d: number) => turn(path.atOffset(back(t), d)),
    laneOffsets: (t: number) => path.laneOffsets(back(t)),
    widthAt: (t: number) => path.widthAt(back(t)),
  };
}

/** What a pit lane's transition may be set to, in mm. */
export const PIT_TRANSITION_LIMITS = [40, 5000] as const;

/**
 * The tightest bend of a pit lane as it lies on its road, in mm of radius:
 * where it moves out and back, on a straight or bent onto a curve.
 */
export function pitBend(piece: JunctionPiece) {
  const p = unrolled(piece);
  const curved = piece.kind === 'curve';
  const bend = curved ? bendPoint(piece as never) : (q: readonly number[]): Vec2 => [q[0], q[1]];
  const rise = pitRise(p);
  const lanes = offsets(p);
  const { approach, bay } = pitStations(p);
  const steps = Math.max(60, Math.ceil(((bay - approach) * p.length) / 2));
  let least = Infinity;
  for (const sign of pitSides(p.special.side)) {
    const base = sign > 0 ? lanes.at(-1)! : lanes[0];
    // Both transitions of a pit with both ends are the same; an open pit has one.
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const t = approach + ((bay - approach) * i) / steps;
      return bend([(t - 0.5) * p.length, base + sign * rise(t)]);
    });
    for (let i = 2; i < pts.length; i++) {
      const [a, b, q] = [pts[i - 2], pts[i - 1], pts[i]];
      const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(q[0] - b[0], q[1] - b[1]), ac = Math.hypot(q[0] - a[0], q[1] - a[1]);
      const area = Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / 2;
      if (area > 1e-9) least = Math.min(least, (ab * bc * ac) / (4 * area));
    }
  }
  return least;
}

/**
 * A transition, in mm, gentle enough that the pit lane bends no tighter than
 * bend as it lies on its road, in steps of 10 mm.
 */
export function gentlePitTransition(piece: JunctionPiece, bend: number) {
  // On a curve no transition is gentler than the lanes it runs between: aim
  // a little tighter than the tightest of them, then.
  let target = bend;
  if (piece.kind === 'curve') {
    const { radius } = piece as JunctionPiece & { radius: number };
    const lanes = offsets(piece);
    for (const sign of pitSides(piece.special.side)) {
      const outer = sign > 0 ? lanes.at(-1)! : lanes[0];
      target = Math.min(target, 0.8 * (radius + outer), 0.8 * (radius + outer + sign * piece.special.pitOffset));
    }
  }
  let T = Math.max(PIT_TRANSITION_LIMITS[0], Math.ceil(Math.sqrt(6.135 * piece.special.pitOffset * target) / 10) * 10);
  // On a curve the pit lane may bend tighter or gentler than on a straight,
  // up to half a turn.
  for (let i = 0; i < 200 && T < PIT_TRANSITION_LIMITS[1]; i++) {
    const trial = withPitTransition(piece, T);
    if (pitBend(trial) >= target - 1e-6) break;
    if (trial.kind === 'curve' && (trial as JunctionPiece & { angle: number }).angle >= 180) break;
    T += 10;
  }
  // A curve sweeps half a turn at most: the longest transition that fits it.
  if (piece.kind === 'curve') {
    const half = (piece as JunctionPiece & { radius: number }).radius * Math.PI;
    for (; T > PIT_TRANSITION_LIMITS[0] && pitLengthFor(T, piece.special.pitEnds, pitOpen(piece.special) ? PIT_OPEN_RUN : PIT_BOX) > half; T -= 10);
  }
  return T;
}

/** A pit with this transition, made long enough for it along its centre line. */
export function withPitTransition(piece: JunctionPiece, transition: number): JunctionPiece {
  const special = { ...piece.special, pitTransition: transition };
  const open = pitOpen(special);
  const need = pitLengthFor(transition, special.pitEnds, open ? PIT_OPEN_RUN : PIT_BOX);
  if (piece.kind !== 'curve') return { ...piece, special, length: Math.max(piece.length, need) };
  const p = piece as JunctionPiece & { radius: number; angle: number };
  const sweep = (need / p.radius) * (180 / Math.PI);
  return { ...p, special, angle: Math.max(p.angle, Math.min(180, sweep)) } as JunctionPiece;
}

/**
 * The open end of a pit entry or exit, on its print path: the main road's
 * end, as wide as the road with its own lanes, and each pit lane's end, a
 * one-lane road of its own. t is where the open end is.
 */
export function pitOpenEnds(p: JunctionPiece, path: PitPrintPath) {
  if (!pitOpen(p.special)) return null;
  const t = pitExitOnly(p.special) ? 0 : 1;
  const main = offsets(p);
  // Where the main road's centre is across the band, which is wider here.
  const centre = (u: number) => path.laneOffsets(u)[0] - main[0];
  const mainRoad = {
    ...path,
    point: (u: number, d: number) => path.atOffset(u, d + centre(u)),
    atOffset: (u: number, d: number) => path.atOffset(u, d + centre(u)),
    widthAt: () => p.width,
    laneOffsets: () => main,
  };
  const pits = pitSides(p.special.side).map((sign, i) => {
    const index = p.lanes + i;
    const lane = (u: number) => path.laneOffsets(u)[index];
    return {
      sign,
      width: pitRoadWidth(p, sign),
      path: {
        ...path,
        point: (u: number, d: number) => path.atOffset(u, d + lane(u)),
        atOffset: (u: number, d: number) => path.atOffset(u, d + lane(u)),
        widthAt: () => pitRoadWidth(p, sign),
        laneOffsets: () => [0],
      },
    };
  });
  // The whole print path, with the main road's own end where the pit lane is open.
  const at = (u: number) => Math.abs(u - t) < 1e-9;
  const mainEnd: PitPrintPath = {
    ...path,
    point: (u: number, d: number) => (at(u) ? mainRoad : path).point(u, d),
    atOffset: (u: number, d: number) => (at(u) ? mainRoad : path).atOffset(u, d),
    widthAt: (u: number) => (at(u) ? p.width : path.widthAt(u)),
    laneOffsets: (u: number) => (at(u) ? main : path.laneOffsets(u)),
  };
  return { t, mainRoad, mainEnd, pits };
}
