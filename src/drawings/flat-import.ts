import type { Vec2 } from '../types.ts';
import type { RoadSettings } from '../geometry/solids.ts';
import type { Crossing } from '../flat-crossing.ts';
import { distance } from './curves.ts';
import { braidSpan, dot, left, minus, move, unit } from '../geometry/solids.ts';
import { vertexNormals } from '../geometry/import-track.ts';
import { interpolateStation } from '../geometry/braid-feeds.ts';
import {
  findPathIntersections,
  findRouteCrossings,
  flatCrossingPlan,
} from '../flat-crossing.ts';
import { assertSimpleOutline } from '../custom-track.ts';
import { roadWidthFor } from '../circuit-file.ts';

/** The guide settings a road group needs to space its lanes. */
export type FlatImportProfile = Pick<RoadSettings, 'slotWidth' | 'braidWidth' | 'braidGap'>;
/** The lanes (slot centre paths) and spot heights read from a drawing. */
export interface FlatDrawing {
  lanes?: Vec2[][];
  /** [x, y, z] spot heights on the slot centrelines. */
  heights?: number[][];
}
/** A lane registered against the reference lane of its road. */
interface LaneMatch {
  shift: number;
  predictedTs: number[];
  actual: Vec2[];
  actualTs: number[];
}
/** A route along a road's centre, for reading heights. */
interface HeightRoute {
  line: Vec2[];
  closed: boolean;
}
type HeightCrossing = Crossing & { circuitHeightDifference?: number };
/** How to read a drawing's roads. */
export interface FlatImportOptions {
  /** The drawing has no road edges: make the road of its slot paths, crossing or not. */
  road?: boolean;
  /** Widen the road where the given width leaves nothing beside the outer braid. */
  widen?: boolean;
}
/** The road is too narrow for its lanes: the width it takes. */
class NarrowRoad extends Error {
  width: number;
  constructor(message: string, width: number) {
    super(message);
    this.width = width;
  }
}
// Less road than this beside the outer braid is not worth printing.
const SHOULDER = 2;

const isClosed = (line: Vec2[]) =>
  line.length > 2 && distance(line[0], line.at(-1)!) < 1e-5;
const matchTolerance = 0.3; // mm; both lane offsets may have been tessellated independently.
const ambiguous =
  'The slot paths do not identify one consistent road through this crossing. Export continuous SLOT_CENTRES for each passage, or choose Create track piece → Freeform path to draw the route.';

function stations(line: Vec2[]) {
  const distances = [0];
  for (let i = 1; i < line.length; i++)
    distances.push(distances[i - 1] + distance(line[i - 1], line[i]));
  const total = distances.at(-1);
  return distances.map((d) => d / total!);
}

function offsetLine(line: Vec2[], closed: boolean) {
  const normals = vertexNormals(closed ? line.slice(0, -1) : line, closed);
  if (closed) normals.push(normals[0]);
  return (offset: number) => line.map((p, i) => move(p, normals[i], offset));
}

const sample = (points: Vec2[], ts: number[], t: number) => interpolateStation(ts, t, (i) => points[i]);

// At a closed lane, the first SVG/DXF vertex can be anywhere. Cut its
// cyclic point list at the point corresponding to the reference lane's seam.
function orientedLines(line: Vec2[], start: Vec2, closed: boolean) {
  if (!closed)
    return [line, line.slice().reverse()].filter(
      (v) => distance(start, v[0]) <= matchTolerance,
    );
  const choices: Vec2[][] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i],
      delta = minus(line[i + 1], a);
    const t = Math.max(
      0,
      Math.min(1, dot(minus(start, a), delta) / dot(delta, delta)),
    );
    const seam = move(a, delta, t);
    if (distance(seam, start) > matchTolerance) continue;
    const rotated = [
      seam,
      ...line.slice(i + 1, -1),
      ...line.slice(0, i + 1),
      seam,
    ].filter((p, j, list) => !j || distance(p, list[j - 1]) > 1e-7);
    choices.push(rotated, rotated.slice().reverse());
  }
  return choices;
}

// Recover a road from parallel, ordered lane paths. Register using a measured
// transverse offset, then verify the full route in both directions. Merely
// picking the nearest lane at the X can jump to a different passage.
function registerLane(
  reference: Vec2[],
  offset: (shift: number) => Vec2[],
  candidate: Vec2[],
  closed: boolean,
): LaneMatch | null {
  if (closed !== isClosed(candidate)) return null;
  let longest = 1;
  for (let j = 2; j < reference.length; j++)
    if (
      distance(reference[j - 1], reference[j]) >
      distance(reference[longest - 1], reference[longest])
    )
      longest = j;
  const a = reference[longest - 1],
    b = reference[longest];
  const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const tangent = unit(minus(b, a)),
    normal = left(tangent);
  // At a mitered corner the endpoint can move along the tangent. Along the
  // middle of a straight its signed distance from the reference is exact.
  for (let i = 1; i < candidate.length; i++) {
    const edge = minus(candidate[i], candidate[i - 1]);
    if (Math.abs(dot(unit(edge), tangent)) < 0.95) continue;
    const t = dot(minus(mid, candidate[i - 1]), tangent) / dot(edge, tangent);
    if (t < 0 || t > 1) continue;
    const shift = dot(minus(move(candidate[i - 1], edge, t), mid), normal);
    if (Math.abs(shift) < 0.01 || Math.abs(shift) >= 5000) continue;
    const predicted = offset(shift),
      predictedTs = stations(predicted);
    for (const actual of orientedLines(candidate, predicted[0], closed)) {
      if (distance(predicted.at(-1)!, actual.at(-1)!) > matchTolerance) continue;
      const actualTs = stations(actual);
      if (
        predicted.every(
          (p, j) =>
            distance(p, sample(actual, actualTs, predictedTs[j])) <=
            matchTolerance,
        ) &&
        actual.every(
          (p, j) =>
            distance(p, sample(predicted, predictedTs, actualTs[j])) <=
            matchTolerance,
        )
      )
        return { shift, predictedTs, actual, actualTs };
    }
  }
  return null;
}

// Fractions of corresponding straight chords survive differences in how
// Circuit sampled an inner and outer curve. Preserve every drawn lane vertex.
function remap(ts: number[], to: number[], t: number) {
  let lo = 0,
    hi = ts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] <= t) lo = mid;
    else hi = mid;
  }
  return to[lo] + ((to[hi] - to[lo]) * (t - ts[lo])) / (ts[hi] - ts[lo]);
}

// Lanes whose spacing changes along the road are no parallel offsets of each
// other. Circuit samples all lanes of one road at the same places, so their
// points answer one to one and lie square across the road at each of them.
function stretchedRoad(lanes: Vec2[][], width: number, channel: number, widen: boolean) {
  const [first] = lanes,
    closed = isClosed(first),
    n = first.length;
  if (lanes.length < 2 || lanes.length > 8 || n < 2 || n > 4096 || lanes.some((l) => l.length !== n || isClosed(l) !== closed)) return null;
  const along = vertexNormals(closed ? first.slice(0, -1) : first, closed);
  if (closed) along.push(along[0]);
  const across = (line: Vec2[], j: number) => dot(minus(line[j], first[j]), along[j]);
  const ordered = lanes.slice().sort((a, b) => across(a, 0) - across(b, 0));
  let spread = 0;
  for (let j = 0; j < n; j++) {
    const whole = distance(ordered[0][j], ordered.at(-1)![j]);
    spread = Math.max(spread, whole);
    for (let i = 1; i < ordered.length; i++) {
      const step = minus(ordered[i][j], ordered[i - 1][j]),
        gap = dot(step, along[j]);
      // The first lane may itself run at an angle to the road where it moves sideways.
      if (gap <= channel || Math.hypot(step[0], step[1]) > gap * 1.05) return null;
    }
  }
  checkRoom(spread, ordered.length, channel, width, widen);
  const center: Vec2[] = [], left: Vec2[] = [], right: Vec2[] = [];
  for (let j = 0; j < n; j++) {
    const a = ordered[0][j], b = ordered.at(-1)![j], u = unit(minus(b, a));
    const middle: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    center.push(middle);
    left.push(move(middle, u, width / 2));
    right.push(move(middle, u, -width / 2));
  }
  return { closed, center, left, right, lanes: ordered };
}

function checkRoom(spread: number, lanes: number, channel: number, width: number, widen: boolean) {
  if (spread + channel + (widen ? 2 * SHOULDER : 0) >= width)
    throw new NarrowRoad(
      `Set road width above ${(spread + channel).toFixed(1)} mm so the outer braid recesses fit.`,
      roadWidthFor(spread, lanes, channel),
    );
}

function roadGroup(reference: Vec2[], remaining: Set<Vec2[]>, width: number, profile: FlatImportProfile, widen: boolean) {
  const closed = isClosed(reference),
    offset = offsetLine(reference, closed),
    refTs = stations(reference);
  const members: LaneMatch[] = [
    { shift: 0, predictedTs: refTs, actual: reference, actualTs: refTs },
  ];
  for (const other of remaining) {
    const match = registerLane(reference, offset, other, closed);
    if (match) {
      remaining.delete(other);
      members.push(match);
    }
  }
  members.sort((a, b) => a.shift - b.shift);
  const channel = profile.slotWidth + 2 * braidSpan(profile);
  if (!Number.isFinite(channel))
    throw Error('Set a valid guide width, braid width and braid offset before importing.');
  if (
    members.length > 8 ||
    members.some((v, i) => i && v.shift - members[i - 1].shift <= channel)
  )
    throw Error(ambiguous);
  const spread = members.at(-1)!.shift - members[0].shift;
  checkRoom(spread, members.length, channel, width, widen);
  const ts = [
    ...new Set(
      members
        .flatMap((m) => m.actualTs.map((t) => remap(m.predictedTs, refTs, t)))
        .concat(refTs),
    ),
  ]
    .sort((a, b) => a - b)
    .filter((t, i, list) => !i || t - list[i - 1] > 1e-9);
  const centerOffset = (members.at(-1)!.shift + members[0].shift) / 2;
  const edge = (shift: number) => {
    const line = offset(shift);
    return ts.map((t) => sample(line, refTs, t));
  };
  return {
    closed,
    center: edge(centerOffset),
    left: edge(centerOffset + width / 2),
    right: edge(centerOffset - width / 2),
    lanes: members.map((m) =>
      ts.map((t) =>
        sample(m.actual, m.actualTs, remap(refTs, m.predictedTs, t)),
      ),
    ),
  };
}

// The drawn lane centre paths are authoritative. A table or merged surface
// silhouette does not identify which side belongs to which passage.
// Height of a road at fraction t of its centre route, from Circuit's spot
// heights on the slot centrelines. Both passes share the crossing point, so
// samples near any crossing are ignored and the height comes from the
// nearest samples before and after along this route.
function routeHeight(
  line: Vec2[],
  closed: boolean,
  t: number,
  heights: number[][],
  crossingPoints: number[][],
  width: number,
) {
  const at = stations(line),
    total = line.reduce(
      (sum, p, i) => (i ? sum + distance(line[i - 1], p) : 0),
      0,
    );
  const accepted: { s: number; z: number }[] = [];
  for (const [x, y, z] of heights) {
    const p = [x, y];
    if (crossingPoints.some((c) => distance(c, p) < width)) continue;
    let best = Infinity,
      station = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        l2 = dx * dx + dy * dy;
      const f = l2
        ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2))
        : 0;
      const d = distance(p, [a[0] + f * dx, a[1] + f * dy]);
      if (d < best) {
        best = d;
        station = at[i - 1] + f * (at[i] - at[i - 1]);
      }
    }
    if (best <= width / 2 + 1) accepted.push({ s: station, z });
  }
  if (!accepted.length) return null;
  const gap = (from: number, to: number) => {
    const d = to - from;
    return closed ? (d + 1) % 1 : d;
  };
  let before: { s: number; z: number; d: number } | undefined,
    after: { s: number; z: number; d: number } | undefined;
  for (const sample of accepted) {
    const back = gap(sample.s, t),
      ahead = gap(t, sample.s);
    if (back >= 0 && (!before || back < before.d)) before = { ...sample, d: back };
    if (ahead >= 0 && (!after || ahead < after.d)) after = { ...sample, d: ahead };
  }
  if (!before || !after) return (before || after)!.z; // accepted has a sample
  const span = before.d + after.d;
  if (span * total < 1e-6) return before.z;
  return before.z + ((after.z - before.z) * before.d) / span;
}

function liftFromHeights(
  flatCrossing: { crossings: HeightCrossing[] },
  routes: HeightRoute[],
  heights: number[][] | undefined,
  width: number,
) {
  if (!heights?.length) return null;
  const points = flatCrossing.crossings.map((c) => c.point).filter(Boolean);
  if (points.length !== flatCrossing.crossings.length) return null;
  let decided = 0;
  for (const c of flatCrossing.crossings) {
    const [one, two] = routes;
    const first = routeHeight(one.line, one.closed, c.first, heights, points, width);
    const second = routeHeight(two.line, two.closed, c.second, heights, points, width);
    if (first === null || second === null || Math.abs(first - second) < 1)
      continue;
    c.upperPass = first > second ? 'first' : 'second';
    c.circuitHeightDifference = Number(Math.abs(first - second).toFixed(1));
    decided++;
  }
  if (!decided) return null;
  const rises = flatCrossing.crossings
    .map((c) => c.circuitHeightDifference)
    .filter((v) => v !== undefined);
  return (
    'Circuit’s height plan chose the upper pass at ' +
    (decided === flatCrossing.crossings.length
      ? decided === 1
        ? 'the crossing'
        : 'all ' + decided + ' crossings'
      : decided + ' of ' + flatCrossing.crossings.length + ' crossings') +
    ' (' +
    rises.map((v) => v + ' mm').join(', ') +
    ' between running surfaces).'
  );
}

export function inspectFlatImport(drawing: FlatDrawing, width: number, profile: FlatImportProfile, { road = false, widen = false }: FlatImportOptions = {}) {
  for (let at = width, tries = 0; ; tries++) {
    try {
      const answer = inspectRoads(drawing, at, profile, road, widen);
      return answer && { ...answer, width: at === width ? undefined : at };
    } catch (error) {
      if (!(error instanceof NarrowRoad)) throw error;
      // No width was typed yet: take one that leaves road beside the lanes.
      // One lane may ask first and the whole road after it, so ask again.
      if (!widen || tries === 4 || error.width <= at) return { warning: error.message, width: undefined };
      at = error.width;
    }
  }
}

function inspectRoads(drawing: FlatDrawing, width: number, profile: FlatImportProfile, road: boolean, widen: boolean) {
  const lanes = drawing.lanes;
  if (!lanes?.length) return null;
  if (lanes.length > 16 || lanes.reduce((n, p) => n + p.length, 0) > 16000)
    return {
      warning:
        'This drawing is too large to resolve crossings in one import. Import a smaller set of roads to generate separate flat pieces.',
    };
  let detected = false;
  try {
    for (let i = 0; i < lanes.length && !detected; i++) {
      detected =
        findRouteCrossings(lanes[i], { closed: isClosed(lanes[i]) }).length > 0;
      for (let j = i + 1; !detected && j < lanes.length; j++)
        detected = findPathIntersections(lanes[i], lanes[j]).length > 0;
    }
    if (!detected) {
      const endpoints = lanes
        .filter((l) => !isClosed(l))
        .flatMap((l) => [l[0], l.at(-1)!]);
      if (
        endpoints.some(
          (p) => endpoints.filter((q) => distance(p, q) < 1e-5).length > 2,
        )
      )
        return { warning: ambiguous };
      if (!road) return null;
    }
    if (!Number.isFinite(width) || width < 2 || width > 5000)
      throw Error('Set road width between 2 and 5000 mm.');
    const channel = profile.slotWidth + 2 * braidSpan(profile);
    // Lanes sampled together need no matching by distance, which would add up
    // the points of all of them.
    const together = road ? stretchedRoad(lanes, width, channel, widen) : null;
    const remaining = new Set(together ? [] : lanes),
      roads: ReturnType<typeof roadGroup>[] = together ? [together] : [];
    while (remaining.size) {
      const reference = remaining.values().next().value!; // remaining is not empty
      remaining.delete(reference);
      roads.push(roadGroup(reference, remaining, width, profile, widen));
    }
    if (roads.length > 1 && !road) {
      const whole = stretchedRoad(lanes, width, channel, widen);
      if (whole) roads.splice(0, roads.length, whole);
    }
    if (roads.length === 1) {
      const r = roads[0];
      const flatCrossing = flatCrossingPlan(
        r.center,
        r.left,
        r.right,
        r.lanes,
        { closed: r.closed, splitClosed: road },
      ) ?? (road
        ? // One open road: a single section, from end to end.
          {
            closed: false,
            crossings: [],
            sections: [{ start: 0, end: 1, sides: [r.right, r.left], outlines: [[...r.right, ...r.left.slice().reverse()]], lanes: r.lanes }],
          }
        : null);
      if (!flatCrossing) throw Error(ambiguous);
      for (const section of flatCrossing.sections)
        assertSimpleOutline(section.outlines[0]);
      const route: HeightRoute = { line: r.center, closed: r.closed };
      const heightNote = liftFromHeights(
        flatCrossing,
        [route, route],
        drawing.heights,
        width,
      );
      return heightNote ? { flatCrossing, heightNote } : { flatCrossing };
    }
    if (
      roads.length !== 2 ||
      roads.some((r) => r.closed || findRouteCrossings(r.center).length)
    )
      throw Error(ambiguous);
    const intersections = findPathIntersections(
      roads[0].center,
      roads[1].center,
    );
    if (!intersections.length) throw Error(ambiguous);
    const sections = roads.map((r) => ({
      start: 0,
      end: 1,
      sides: [r.right, r.left],
      outlines: [[...r.right, ...r.left.slice().reverse()]],
      lanes: r.lanes,
    }));
    for (const section of sections) assertSimpleOutline(section.outlines[0]);
    const flatCrossing = {
      closed: false,
      independentRoutes: true,
      sections,
      crossings: intersections.map((c) => ({
        ...c,
        firstSection: 0,
        secondSection: 1,
        firstLocal: c.first,
        secondLocal: c.second,
        upperPass: 'second',
      })),
    };
    const heightNote = liftFromHeights(
      flatCrossing,
      roads.map((r) => ({ line: r.center, closed: false })),
      drawing.heights,
      width,
    );
    return heightNote ? { flatCrossing, heightNote } : { flatCrossing };
  } catch (error) {
    if (error instanceof NarrowRoad) throw error;
    return { warning: (error as Error).message };
  }
}
