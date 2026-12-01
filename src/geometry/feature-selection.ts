import {
  faceOf,
  meshEdges,
  meshFromSolid,
  nextCorner,
  weldedMesh,
} from '../mesh-topology.ts';
import { cornerRun } from './corner-run.ts';
import type { Manifold, Vec3 } from '../types.ts';

import { add3, sub3, mul3, dot3, cross3, length3, unit3 } from './vectors.ts';
export { add3, sub3, mul3, dot3, cross3, length3, unit3 };

/** An axis-aligned box in space. */
export interface Bounds {
  min: Vec3;
  max: Vec3;
}
/** A rendered part's welded mesh and its bounds, as picking sees it. */
export interface MeshPart {
  positions: Float32Array;
  indices: Uint32Array;
  bounds: Bounds;
}
/** What topology() reads: a rendered part or a worker's solid. */
export type TopologySource = MeshPart | Manifold;
/** A welded mesh with its half-edge twins, corner points and face normals. */
export interface Topology {
  indices: Uint32Array;
  positions: Float32Array;
  twins: Int32Array;
  point(e: number): Vec3;
  normal(f: number): Vec3;
  bounds: Bounds;
}
/** A sharp edge between two faces: its ends, both normals, its half-edge and whether it is convex. */
export interface Crease {
  a: Vec3;
  b: Vec3;
  n1: Vec3;
  n2: Vec3;
  halfEdge: number;
  convex: boolean;
}
/** A rounded bend of a face's outline: its ends, middle and length, the face's normal. */
export interface Corner {
  start: Vec3;
  end: Vec3;
  middle?: Vec3;
  normal: Vec3;
  startWitness?: Vec3;
  endWitness?: Vec3;
  length: number;
}
/** A circular rim recovered from a polygon: centre, radius, the face's normal, and which way its wall faces. */
export interface Rim {
  center: Vec3;
  radius: number;
  normal: Vec3;
  outward: number;
}
/** A picked edge to finish: a whole crease, a circular rim or a rounded corner, with witnesses (bounding-box fractions) to find it again. */
export interface FinishEdge extends Crease {
  witness: Vec3;
  centerWitness?: Vec3;
  circle?: Rim;
  segments?: number[];
  vertices?: Vec3[];
  corner?: Corner;
  cornerPath?: Vec3[];
  cornerEdges?: (Crease & { witness: Vec3 })[];
  pickDistance?: number;
}
/** A flat face as a hole or seat is placed on it: its frame and outlines (in u, v), where it was picked. */
export interface HoleRegion {
  planar?: boolean;
  loops?: number[][][];
  origin: Vec3;
  u: Vec3;
  v: Vec3;
  normal: Vec3;
  feature?: string;
  seed?: { point?: Vec3; triangle?: number };
  anchor?: number[];
  triangleIndices?: number[];
}
/** The face a hole sits on, saved so it can be found again after upstream edits. */
export interface HoleSeat {
  u: Vec3;
  v: Vec3;
  normal: Vec3;
  witness: Vec3;
  triangle?: number;
}
/** A seat found on the current mesh: its face, its extent along u and v, its outline edges and level. */
export interface ResolvedSeat {
  face: number;
  spans: number[][];
  edges: Vec3[][];
  level: number;
  pick: Vec3;
}
/** Where a hole is on its seat: measured from the low or high end (or the middle) of each axis. */
export interface HoleLocation {
  seat: HoleSeat;
  fromU: string;
  fromV: string;
  offsetU: number;
  offsetV: number;
  kind?: string;
  diameter?: number;
  headDiameter?: number;
}
/** A straight run of a face's outline while corners are traced. */
interface Span {
  edge: Crease;
  dir: Vec3;
  length: number;
  members: number[];
}
type CornerFound = NonNullable<ReturnType<typeof cornerOn>>;
const parallel = (a: Vec3, b: Vec3) => dot3(a, b) > 0.999995;
const cache = new WeakMap<object, Topology>();
const recentSeats = new WeakMap<object, { key: string; value: ResolvedSeat }>();
const fraction = (p: Vec3, b: Bounds) =>
  p.map((x, i) =>
    b.max[i] === b.min[i] ? 0.5 : (x - b.min[i]) / (b.max[i] - b.min[i]),
  ) as Vec3;
const fromFraction = (p: Vec3, b: Bounds) =>
  p.map((x, i) => b.min[i] + x * (b.max[i] - b.min[i])) as Vec3;
const mid = (a: Vec3, b: Vec3) => mul3(add3(a, b), 0.5);

// Picking and replay use identical face numbers on rendered parts and worker solids.
export function topology(source: TopologySource): Topology {
  if (cache.has(source)) return cache.get(source)!;
  const { positions, indices } = weldedMesh(
    (source as MeshPart).positions ? (source as MeshPart) : meshFromSolid(source as Manifold),
  );
  const bounds = (source as MeshPart).bounds ?? (source as Manifold).boundingBox();
  const { twins } = meshEdges(indices, positions.length / 3);
  const normals = new Float32Array(indices.length);
  const vertex = (i: number) => Array.from(positions.subarray(i * 3, i * 3 + 3)) as Vec3;
  const point = (e: number) => vertex(indices[e]);
  const normal = (f: number) => Array.from(normals.subarray(f * 3, f * 3 + 3)) as Vec3;
  for (let e = 0; e < indices.length; e += 3) {
    const a = point(e);
    normals.set(unit3(cross3(sub3(point(e + 1), a), sub3(point(e + 2), a))), e);
  }
  const data = { indices, positions, twins, point, normal, bounds };
  cache.set(source, data);
  return data;
}

const recentBoundaries = new WeakMap<Topology, { normal: Vec3; visited: Set<number>; boundary: number[] }[]>();
export function faceBoundary(t: Topology, face: number) {
  const normal = t.normal(face);
  // On a dense cap, picking, rim detection and corner recognition all need
  // the same boundary. Identical seed normals ensure that the flood-fill's
  // angular criterion stays identical even on a slightly curved mesh.
  const recent = recentBoundaries.get(t) ?? [];
  const hit = recent.find(
    (item) =>
      item.visited.has(face) && normal.every((n, i) => n === item.normal[i]),
  );
  if (hit) return hit.boundary;
  const visited = new Set([face]),
    queue = [face],
    boundary: number[] = [];
  for (let j = 0; j < queue.length; j++) {
    for (let i = 0; i < 3; i++) {
      const e = 3 * queue[j] + i,
        other = t.twins[e];
      if (other < 0 || !parallel(normal, t.normal(faceOf(other))))
        boundary.push(e);
      else if (!visited.has(faceOf(other))) {
        visited.add(faceOf(other));
        queue.push(faceOf(other));
      }
    }
  }
  if (visited.size > 3) {
    recent.unshift({ normal, visited, boundary });
    if (recent.length > 4) recent.pop();
    recentBoundaries.set(t, recent);
  }
  return boundary;
}

function distance2ToSegment(p: Vec3, a: Vec3, b: Vec3) {
  const d = sub3(b, a),
    l = dot3(d, d);
  if (l === 0) return dot3(sub3(p, a), sub3(p, a));
  const delta = sub3(
    sub3(p, a),
    mul3(d, Math.max(0, Math.min(1, dot3(sub3(p, a), d) / l))),
  );
  return dot3(delta, delta);
}

function distance2ToFace(t: Topology, face: number, p: Vec3) {
  const a = t.point(3 * face),
    b = t.point(3 * face + 1),
    c = t.point(3 * face + 2),
    n = t.normal(face);
  if (
    [
      [a, b],
      [b, c],
      [c, a],
    ].every(([s, e]) => dot3(cross3(sub3(e, s), sub3(p, s)), n) >= 0)
  ) {
    const h = dot3(sub3(p, a), n);
    return h * h;
  }
  return Math.min(
    distance2ToSegment(p, a, b),
    distance2ToSegment(p, b, c),
    distance2ToSegment(p, c, a),
  );
}

export function makeHoleSeat(region: HoleRegion, part: { bounds: Bounds }): HoleSeat {
  if (!region?.planar || !region.loops?.length)
    throw Error('Select a flat face for the hole.');
  const { u, v, normal, origin } = region;
  const pick =
    region.seed?.point ??
    add3(
      origin,
      add3(mul3(u, region.anchor?.[0] ?? 0), mul3(v, region.anchor?.[1] ?? 0)),
    );
  return {
    u,
    v,
    normal,
    witness: fraction(pick, part.bounds),
    triangle: region.seed?.triangle ?? region.triangleIndices?.[0],
  };
}

export function resolveSeat(source: TopologySource, seat: HoleSeat): ResolvedSeat {
  const key = [
    seat.triangle,
    ...seat.witness,
    ...seat.normal,
    ...seat.u,
    ...seat.v,
  ].join(',');
  const recent = recentSeats.get(source);
  if (recent?.key === key) return recent.value;
  const t = topology(source),
    p = fromFraction(seat.witness, t.bounds);
  let face = -1,
    nearest = Infinity;
  // Try the original triangle first; re-find the face when an upstream edit retessellates it.
  if (
    Number.isInteger(seat.triangle) &&
    seat.triangle! >= 0 && // an integer, as just checked
    3 * seat.triangle! < t.indices.length &&
    parallel(t.normal(seat.triangle!), seat.normal)
  ) {
    face = seat.triangle!;
    nearest = distance2ToFace(t, face, p);
  }
  for (let i = 0; i < t.indices.length && nearest > 1e-12; i += 3) {
    if (!parallel(t.normal(i / 3), seat.normal)) continue;
    const d = distance2ToFace(t, i / 3, p);
    if (d < nearest) {
      nearest = d;
      face = i / 3;
    }
  }
  if (face < 0)
    throw Error(
      'The mounting face has changed. Pick its current flat surface.',
    );
  const boundary = faceBoundary(t, face);
  const spans = [
    [Infinity, -Infinity],
    [Infinity, -Infinity],
  ];
  const edges = boundary.map((e) => [t.point(e), t.point(nextCorner(e))]);
  for (const [a] of edges)
    [seat.u, seat.v].forEach((direction, i) => {
      const x = dot3(a, direction);
      spans[i][0] = Math.min(x, spans[i][0]);
      spans[i][1] = Math.max(x, spans[i][1]);
    });
  const value = {
    face,
    spans,
    edges,
    level: dot3(t.point(3 * face), seat.normal),
    pick: p,
  };
  recentSeats.set(source, { key, value });
  return value;
}

export function defaultHolePlacement(region: HoleRegion, part: MeshPart) {
  const seat = makeHoleSeat(region, part);
  let spans: number[][], pick: Vec3;
  if (region.feature) {
    ({ spans, pick } = resolveSeat(part, seat));
  } else {
    // The worker already traced this face. Reuse its outline for the initial
    // centre rather than rebuilding a scan's adjacency on the UI thread.
    spans = [
      [Infinity, -Infinity],
      [Infinity, -Infinity],
    ];
    for (const loop of region.loops!) // makeHoleSeat() refused a face without loops
      for (const pt of loop) {
        for (let i = 0; i < 2; i++) {
          spans[i][0] = Math.min(spans[i][0], pt[i]);
          spans[i][1] = Math.max(spans[i][1], pt[i]);
        }
      }
    for (const [i, dir] of [seat.u, seat.v].entries()) {
      const origin = dot3(region.origin, dir);
      spans[i] = spans[i].map((x) => x + origin);
    }
    pick = fromFraction(seat.witness, part.bounds);
  }
  const values = [seat.u, seat.v].map((dir, i) => {
    const x = dot3(pick, dir),
      [lo, hi] = spans[i];
    const origin = x - lo <= hi - x ? 'min' : 'max';
    return {
      origin,
      offset: Number((origin === 'min' ? x - lo : hi - x).toFixed(6)),
    };
  });
  return {
    seat,
    fromU: values[0].origin,
    fromV: values[1].origin,
    offsetU: values[0].offset,
    offsetV: values[1].offset,
  };
}

export function locateHole(source: TopologySource, op: HoleLocation, check = true) {
  const { seat } = op,
    { spans, level, edges } = resolveSeat(source, seat);
  const axis = (span: number[], from: string, x: number) =>
    from === 'min'
      ? span[0] + x
      : from === 'max'
        ? span[1] - x
        : (span[0] + span[1]) / 2 + x;
  const x = axis(spans[0], op.fromU, op.offsetU),
    y = axis(spans[1], op.fromV, op.offsetV);
  const p = add3(
    mul3(seat.normal, level),
    add3(mul3(seat.u, x), mul3(seat.v, y)),
  );
  if (check) {
    // Test all loops, including interior rims. A hole must leave its entire mouth on material.
    let inside = false,
      margin2 = Infinity;
    for (const [a, b] of edges) {
      const ax = dot3(a, seat.u),
        ay = dot3(a, seat.v),
        bx = dot3(b, seat.u),
        by = dot3(b, seat.v);
      if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay))
        inside = !inside;
      margin2 = Math.min(margin2, distance2ToSegment(p, a, b));
    }
    const r = (op.kind === 'plain' ? op.diameter! : op.headDiameter!) / 2; // a checked hole has its sizes
    if (!inside || Math.sqrt(margin2) < r - 1e-6)
      throw Error(
        'The hole crosses a face edge or an existing opening. Move its centre inward or reduce its diameter.',
      );
  }
  return p;
}

export function crease(t: Topology, e: number): Crease | null {
  const other = t.twins[e];
  if (other < 0) return null;
  const n1 = t.normal(faceOf(e)),
    n2 = t.normal(faceOf(other)),
    cos = dot3(n1, n2);
  // A rounded surface consists of small tessellation angles; skip those seams.
  if (cos > Math.cos((3 * Math.PI) / 180) || cos < -0.99999) return null;
  const a = t.point(e),
    b = t.point(nextCorner(e)),
    c = t.point(nextCorner(nextCorner(e)));
  return { a, b, n1, n2, halfEdge: e, convex: dot3(n2, sub3(c, a)) < 0 };
}
function matchingEdge(a: Crease, b: Crease) {
  return (
    a.convex === b.convex &&
    ((parallel(a.n1, b.n1) && parallel(a.n2, b.n2)) ||
      (parallel(a.n1, b.n2) && parallel(a.n2, b.n1)))
  );
}
export function wholeEdge<E extends Crease>(t: Topology, face: number, first: E) {
  const dir = unit3(sub3(first.b, first.a)),
    length = length3(sub3(first.b, first.a));
  let lo = 0,
    hi = length;
  const eps = Math.max(1e-6, length3(sub3(t.bounds.max, t.bounds.min)) * 1e-6);
  const intervals = [];
  for (const e of faceBoundary(t, face)) {
    const item = crease(t, e);
    if (!item || !matchingEdge(first, item)) continue;
    const delta = sub3(item.a, first.a);
    if (length3(cross3(dir, delta)) > eps) continue;
    const a = dot3(delta, dir),
      b = dot3(sub3(item.b, first.a), dir);
    intervals.push([Math.min(a, b), Math.max(a, b)]);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  let start = Infinity,
    end = -Infinity;
  for (const [a, b] of intervals) {
    if (a > end + eps) {
      start = a;
      end = b;
    } else end = Math.max(end, b);
    if (start <= eps && end >= length - eps) {
      lo = start;
      hi = end;
    }
  }
  const a = add3(first.a, mul3(dir, lo)),
    b = add3(first.a, mul3(dir, hi));
  return { ...first, a, b, witness: fraction(mid(a, b), t.bounds) };
}

// A circular CAD edge becomes a polygon in an STL. Recover only closed,
// coplanar cycles with cylindrical neighbours and a consistent radius.
function rimOn<E extends Crease>(t: Topology, halfEdge: number, first: E) {
  const face = faceOf(halfEdge),
    n = t.normal(face);
  const boundary = faceBoundary(t, face);
  if (boundary.length < 8) return null;
  const outgoing = new Map<number, number>();
  for (const e of boundary) {
    const v = t.indices[e];
    outgoing.set(v, outgoing.has(v) ? -1 : e);
  }
  const segments: number[] = [];
  let e = halfEdge;
  while (e >= 0 && segments.length <= boundary.length) {
    segments.push(e);
    e = outgoing.get(t.indices[nextCorner(e)]) as number; // undefined ends the walk: undefined >= 0 is false
    if (e === halfEdge) break;
  }
  if (e !== halfEdge || segments.length < 8) return null;
  const vertices = segments.map((i) => t.point(i)),
    a = vertices[0];
  // Use a long chord and the point farthest from it to obtain a stable circle.
  let b = a;
  for (const p of vertices)
    if (length3(sub3(p, a)) > length3(sub3(b, a))) b = p;
  const chord = sub3(b, a),
    u = unit3(chord),
    v = cross3(n, u),
    half = length3(chord) / 2;
  let bestHeight = 0,
    c: Vec3 | undefined;
  for (const p of vertices) {
    const y = Math.abs(dot3(sub3(p, a), v));
    if (y > bestHeight) {
      bestHeight = y;
      c = p;
    }
  }
  if (bestHeight < half * 0.1) return null;
  const d = sub3(c!, a), // set: bestHeight is above zero here
    y = (dot3(d, d) - 2 * half * dot3(d, u)) / (2 * dot3(d, v));
  const center = add3(a, add3(mul3(u, half), mul3(v, y))),
    radius = length3(sub3(a, center));
  const tolerance = Math.max(1e-6, radius * 0.001);
  let outward = 0,
    radialTurn = 0;
  for (let i = 0; i < segments.length; i++) {
    const edge = crease(t, segments[i]);
    if (
      !edge ||
      edge.convex !== first.convex ||
      Math.abs(dot3(edge.n2, n)) > 0.001
    )
      return null;
    const du = sub3(edge.a, center),
      dv = sub3(edge.b, center),
      s = unit3(add3(du, dv));
    if (
      Math.abs(length3(du) - radius) > tolerance ||
      Math.abs(dot3(du, n)) > tolerance ||
      Math.abs(dot3(edge.n2, s)) < 0.999
    )
      return null;
    const sign = Math.sign(dot3(edge.n2, s));
    if (outward && sign !== outward) return null;
    outward = sign;
    radialTurn += Math.atan2(dot3(cross3(du, dv), n), dot3(du, dv));
  }
  if (Math.abs(Math.abs(radialTurn) - 2 * Math.PI) > 0.001) return null;
  return {
    ...first,
    witness: fraction(mid(first.a, first.b), t.bounds),
    centerWitness: fraction(center, t.bounds),
    circle: { center, radius, normal: n, outward },
    segments,
    vertices,
  };
}
function withRim<E extends Crease>(t: Topology, edge: E) {
  if (Math.abs(dot3(edge.n1, edge.n2)) > 0.001) return null;
  return (
    rimOn(t, edge.halfEdge, edge) ?? rimOn(t, t.twins[edge.halfEdge], edge)
  );
}
const cornerCache = new WeakMap<Topology, Map<number, CornerFound | null>>();
function cornerOn(t: Topology, halfEdge: number) {
  const boundary = faceBoundary(t, faceOf(halfEdge)),
    next = new Map<number, number>();
  for (const e of boundary) {
    const vertex = t.indices[e];
    next.set(vertex, next.has(vertex) ? -1 : e);
  }
  const spans: (Span | null)[] = [];
  let e: number | undefined = halfEdge,
    visited = 0;
  const normal = t.normal(faceOf(halfEdge));
  const joinable = (a: Span | null | undefined, b: Span | null | undefined) =>
    a && b && matchingEdge(a.edge, b.edge) && dot3(a.dir, b.dir) > 1 - 1e-10;
  function join(a: Span, b: Span) {
    a.edge.b = b.edge.b;
    for (const member of b.members) a.members.push(member);
    a.length += b.length;
  }
  do {
    if (e == null || e < 0 || ++visited > boundary.length) return null;
    const edge = crease(t, e);
    const delta = edge && sub3(edge.b, edge.a);
    const s = edge && {
      edge,
      dir: unit3(delta!), // set wherever edge is
      length: length3(delta!),
      members: [e],
    };
    if (joinable(spans.at(-1), s)) join(spans.at(-1)!, s!); // joinable() checked both
    else spans.push(s);
    e = next.get(t.indices[nextCorner(e)]);
  } while (e !== halfEdge);
  if (spans.length > 1 && joinable(spans.at(-1), spans[0])) {
    const tail = spans.pop()!;
    join(tail, spans[0]!); // joinable() checked both
    spans[0] = tail;
  }
  // A null span is an edge that is no crease; cornerRun() leaves it out of any run.
  const run = cornerRun(spans, 0, normal);
  if (!run) return null;
  const cornerEdges = run.map(({ edge }) => ({
    ...edge,
    witness: fraction(mid(edge.a, edge.b), t.bounds),
  }));
  const cornerPath = [
    ...cornerEdges.map((edge) => edge.a),
    cornerEdges.at(-1)!.b, // a run has spans
  ];
  const length = run.reduce((sum, s) => sum + s.length, 0);
  let distance = length / 2,
    middle = cornerPath[0];
  for (const span of run) {
    if (distance <= span.length) {
      middle = add3(span.edge.a, mul3(span.dir, distance));
      break;
    }
    distance -= span.length;
  }
  return {
    corner: {
      start: cornerPath[0],
      end: cornerPath.at(-1)!,
      middle,
      normal,
      startWitness: fraction(cornerPath[0], t.bounds),
      endWitness: fraction(cornerPath.at(-1)!, t.bounds),
      length,
    },
    cornerPath,
    cornerEdges,
    members: run.flatMap((s) => s.members),
  };
}
// Two arcs of a lens have the same endpoints. Distinguish the side of the
// chord containing the bend, allowing either direction along the same arc.
export function matchesCorner(ref: FinishEdge, current: FinishEdge, start: Vec3, end: Vec3, eps: number) {
  const side = (edge: FinishEdge) => {
    const c = edge.corner!; // both have corners when side() is called
    return Math.sign(
      dot3(
        cross3(
          sub3(c.end, c.start),
          sub3(c.middle ?? mid(edge.a, edge.b), c.start),
        ),
        c.normal,
      ),
    );
  };
  const c = current.corner;
  if (!c || !parallel(c.normal, ref.corner!.normal)) return false;
  const near = (a: Vec3, b: Vec3) => length3(sub3(a, b)) <= eps;
  return side(ref) === side(current)
    ? near(c.start, start) && near(c.end, end)
    : near(c.start, end) && near(c.end, start);
}
export function withRoundedCorner<E extends FinishEdge>(t: Topology, edge: E) {
  if (edge.circle || !Number.isInteger(edge.halfEdge)) return edge;
  let cache = cornerCache.get(t);
  if (!cache) {
    cache = new Map();
    cornerCache.set(t, cache);
  }
  const key = edge.halfEdge,
    twin = t.twins[key];
  if (!cache.has(key)) {
    const found = cornerOn(t, key) ?? (twin >= 0 ? cornerOn(t, twin) : null);
    if (cache.size > 8192) cache.clear();
    for (const e of found?.members ?? [key]) {
      if (cache.size >= 8192) break;
      cache.set(e, found);
      cache.set(t.twins[e], found);
    }
    cache.set(key, found);
  }
  const found = cache.get(key);
  return found
    ? {
        ...edge,
        corner: found.corner,
        cornerPath: found.cornerPath,
        cornerEdges: found.cornerEdges,
      }
    : edge;
}
export function pickFinishEdge(part: TopologySource, triangle: number, point: Vec3) {
  const t = topology(part);
  if (
    !Number.isInteger(triangle) ||
    triangle < 0 ||
    triangle * 3 >= t.indices.length
  )
    return null;
  let best: Crease | undefined,
    bestDist = Infinity;
  for (const e of faceBoundary(t, triangle)) {
    const edge = crease(t, e);
    if (!edge) continue;
    const d = distance2ToSegment(point, edge.a, edge.b);
    if (d < bestDist) {
      best = edge;
      bestDist = d;
    }
  }
  if (!best) return null;
  const result: FinishEdge =
    withRim(t, best) ?? withRoundedCorner(t, wholeEdge(t, triangle, best));
  result.pickDistance = Math.sqrt(bestDist);
  return result;
}
export function resolveFinishEdge(solid: TopologySource, ref: FinishEdge) {
  const t = topology(solid),
    p = fromFraction(ref.witness, t.bounds);
  const probes: { point: Vec3; distance: number; edge?: Crease }[] = [{ point: p, distance: Infinity }];
  // An edit can change bounding-box fractions while leaving the actual
  // feature fixed in space. Test the original witness for that case too.
  if (ref.corner) probes.push({ point: mid(ref.a, ref.b), distance: Infinity });
  for (let e = 0; e < t.indices.length; e++) {
    if (t.twins[e] < e) continue;
    const candidate = crease(t, e);
    if (!candidate) continue;
    if (ref.corner && !ref.circle) {
      if (
        candidate.convex !== ref.convex ||
        ![candidate.n1, candidate.n2].some((n) =>
          parallel(n, ref.corner!.normal),
        ) ||
        Math.abs(dot3(candidate.n1, candidate.n2) - dot3(ref.n1, ref.n2)) > 1e-4
      )
        continue;
    } else if (ref.circle) {
      if (
        candidate.convex !== ref.convex ||
        Math.abs(dot3(candidate.n1, candidate.n2)) > 0.001 ||
        ![candidate.n1, candidate.n2].some((n) =>
          parallel(n, ref.circle!.normal),
        )
      )
        continue;
    } else if (!matchingEdge(ref, candidate)) continue;
    for (const probe of probes) {
      const d = distance2ToSegment(probe.point, candidate.a, candidate.b);
      if (d < probe.distance) {
        probe.edge = candidate;
        probe.distance = d;
      }
    }
  }
  const found = probes[0].edge;
  if (!found)
    throw Error(
      'The selected edge has changed. Pick its current crease or circular rim.',
    );
  if (ref.circle) {
    const rim = withRim(t, found);
    if (
      !rim ||
      rim.circle.outward !== ref.circle.outward ||
      !parallel(rim.circle.normal, ref.circle.normal)
    )
      throw Error(
        'This circular rim has changed. Pick the current rim on the model.',
      );
    return rim;
  }
  if (!ref.corner) return wholeEdge(t, faceOf(found.halfEdge), found);
  const original = ref.corner;
  const ends = [[original.start, original.end]];
  if (original.startWitness && original.endWitness)
    ends.unshift([
      fromFraction(original.startWitness, t.bounds),
      fromFraction(original.endWitness, t.bounds),
    ]);
  for (const { edge } of probes) {
    if (!edge) continue;
    const picked = withRoundedCorner(
      t,
      wholeEdge(t, faceOf(edge.halfEdge), edge),
    );
    for (const [a, b] of ends) {
      const tol = Math.max(
        1e-5,
        length3(sub3(t.bounds.max, t.bounds.min)) * 2e-6,
        length3(sub3(a, b)) * 0.15,
      );
      if (matchesCorner(ref, picked, a, b, tol)) return picked;
    }
  }
  throw Error('This rounded corner has changed. Pick its current edge.');
}
