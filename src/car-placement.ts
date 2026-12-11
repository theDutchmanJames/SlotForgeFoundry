import { laneChangeOnRoad } from './geometry/lane-change.ts';
import { nativePath, trackParameters, type TrackParams } from './track.ts';
import { laneOffsetAt } from './lane-adjustment.ts';
import { diamondLayout } from './geometry/special-junction-paths.ts';
import { pitOnRoad } from './geometry/special-junction-layout.ts';
import { turnoutLayout } from './geometry/turnout-layout.ts';
import { independentSpans, sectionStations } from './geometry/bridge-sections.ts';
import { interpolateStation } from './geometry/braid-feeds.ts';
import type { BridgeLayout } from './geometry/bridge-sections.ts';
import type { BridgeDiagram } from './geometry/bridge-build.ts';
import type { JunctionPiece } from './geometry/special-junction-paths.ts';
import type { TurnoutLayoutSettings } from './geometry/turnout-layout.ts';
import type { Vec2, Vec3 } from './types.ts';

/** A road a model car can drive along: a measured polyline, its length and its section. */
export interface CarRoute {
  id: string;
  label: string;
  section: number | undefined;
  points: Vec3[];
  distances: number[];
  length: number;
  closed: boolean;
}
/** The part of a built piece the car follows or was clicked on. */
export interface CarPart {
  role?: string;
  crossingSection?: unknown;
  bridgeDiagram?: BridgeDiagram;
}
/** A piece as the car preview receives it: its settings and plan. */
export interface CarTrack {
  params?: TrackParams;
  plan?: { flatCrossing?: BridgeLayout | null; lanes?: number[][][] } | null;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function measuredRoute(id: string, label: string, line: readonly (readonly number[])[], height: number, section?: number): CarRoute | null {
  const points: Vec3[] = [], distances: number[] = [];
  let length = 0;
  for (const [x, y, z = height] of line) {
    const point: Vec3 = [x, y, z];
    if (!point.every(Number.isFinite)) return null;
    if (points.length) {
      const step = distance(point, points.at(-1)!);
      if (step < 1e-7) continue;
      length += step;
    }
    points.push(point);
    distances.push(length);
  }
  if (!length) return null;
  return { id, label, section, points, distances, length,
    closed: points.length > 2 && distance(points[0], points.at(-1)!) < 1e-6 };
}

function bridgeRoutes(p: TrackParams, layout: BridgeLayout, parts: CarPart[]): CarRoute[] {
  const { sections, crossings } = independentSpans(layout);
  const elevated = new Set(crossings.map(c => c[(c.upperPass + 'Section') as 'firstSection' | 'secondSection']));
  const profiles = new Map(parts.filter(part => part.bridgeDiagram)
    .map((part): [unknown, number[][]] => [part.crossingSection, part.bridgeDiagram!.path]));
  return sections.flatMap((section, i) => {
    const profile = profiles.get(i);
    // Only the built bridge knows the actual approach and landing stations.
    if (elevated.has(i) && !profile) return [];
    const metric = sectionStations(section.sides);
    const cuts = (profile ?? []).map(([t]) => t);
    const stations = [...new Set([...metric.stations, ...cuts])].sort((a, b) => a - b);
    return section.lanes.map((lane, j) => {
      const line = stations.map(t => {
        const z = profile ? interpolateStation(cuts, t, k => profile[k] as Vec2)[1] : 0;
        return [...metric.at(lane, t), p.height + z];
      });
      return measuredRoute(`passage-${i + 1}-lane-${j + 1}`,
        `Passage ${i + 1} · Lane ${j + 1}`, line, p.height, i);
    }).filter(Boolean) as CarRoute[];
  });
}

// Called on enabling the preview or changing the displayed road. Neither
// moving the car nor changing its scale regenerates any track geometry.
export function buildCarRoutes(track: CarTrack | null | undefined, parts: CarPart[] = []): CarRoute[] {
  if (!track?.params) return [];
  const p = trackParameters(track.params) as TrackParams;
  const crossing = track.plan?.flatCrossing;
  if (p.kind === 'import' && crossing?.crossings?.length) return bridgeRoutes(p, crossing, parts);

  let lanes: readonly (readonly number[])[][];
  if (p.kind === 'import') lanes = track.plan?.lanes ?? [];
  else if (p.special?.type === 'pit') lanes = pitOnRoad(p as JunctionPiece).lanePaths;
  else if (p.special?.type === 'diamond') lanes = diamondLayout(p as JunctionPiece).lanePaths;
  else if (p.special?.type === 'turnout') lanes = turnoutLayout(p as TurnoutLayoutSettings).lanePaths;
  else if (p.special?.type === 'laneChange') lanes = laneChangeOnRoad(p as JunctionPiece).lanePaths;
  else {
    const path = nativePath(p);
    lanes = path.laneCurves ?? Array.from({ length: p.lanes }, (_, i) =>
      path.stations.map(t => path.point(t, laneOffsetAt(p, i, t))));
  }
  return lanes.map((line, i) => {
    const number = i + 1;
    if (p.special?.type === 'pit' && i >= p.lanes) {
      const left = p.special.side === 'left' || (p.special.side === 'both' && i === p.lanes);
      return measuredRoute(left ? 'pit-left' : 'pit-right', left ? 'Left pit' : 'Right pit', line, p.height);
    }
    if (p.special?.type === 'turnout')
      return measuredRoute(i ? 'branch' : 'lane-1', i ? 'Branch' : 'Straight on', line, p.height);
    if (p.special?.type === 'laneChange' && i >= p.lanes) {
      const n = i - p.lanes + 1;
      return measuredRoute('crossing-' + n, lanes.length - p.lanes > 1 ? 'Crossing ' + n : 'Lane change', line, p.height);
    }
    const label = p.special?.type === 'diamond'
      ? `Road ${Math.floor(i / p.lanes) + 1} · Lane ${i % p.lanes + 1}` : `Lane ${number}`;
    return measuredRoute('lane-' + number, label, line, p.height);
  }).filter(Boolean) as CarRoute[];
}

function pointAtDistance(route: CarRoute, at: number) {
  let lo = 0, hi = route.points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (route.distances[mid] < at) lo = mid;
    else hi = mid;
  }
  const a = route.points[lo], b = route.points[hi];
  const u = (at - route.distances[lo]) / (route.distances[hi] - route.distances[lo]);
  return a.map((n, i) => n + (b[i] - n) * u);
}

export function carPose(route: CarRoute | null | undefined, t: number) {
  if (!route) return null;
  const s = clamp(Number.isFinite(t) ? t : 0.5, 0, 1) * route.length;
  const at = (d: number) => pointAtDistance(route, route.closed
    ? ((d % route.length) + route.length) % route.length : clamp(d, 0, route.length));
  // Centre a short chord on the guide, including either side of a mesh
  // vertex. The unit vector carries pitch on inclined bridge approaches.
  const delta = Math.min(1, route.length / 8);
  const position = pointAtDistance(route, s);
  let a = at(s - delta);
  const b = at(s + delta);
  // A drawn cusp can double back over its own chord. Use the outgoing
  // segment in that case so even a direction reversal has a finite heading.
  if (distance(a, b) < 1e-7) a = position;
  const size = distance(a, b);
  return { position, forward: size ? b.map((v, i) => (v - a[i]) / size) : [1, 0, 0] };
}

export function nearestCarRoute(routes: CarRoute[], hitPoint: readonly number[] | null | undefined, part?: CarPart | null) {
  if (!hitPoint || (part && part.role !== 'road')) return null;
  const [x, y, z] = hitPoint;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let nearest: { id: string; t: number } | null = null, best = Infinity;
  for (const route of routes) {
    if (part?.crossingSection != null && route.section !== part.crossingSection) continue;
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1], b = route.points[i];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const lengthSquared = dx * dx + dy * dy;
      if (lengthSquared < 1e-14) continue;
      const u = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared, 0, 1);
      // Hits can land inside a recessed guide. XY fixes the station while
      // elevation distinguishes overlapping roads at the same XY position.
      const heightError = Number.isFinite(z) ? a[2] + u * (b[2] - a[2]) - z : 0;
      const error = (a[0] + u * dx - x) ** 2 + (a[1] + u * dy - y) ** 2 + heightError ** 2;
      if (error >= best) continue;
      const travel = route.distances[i - 1] + u * (route.distances[i] - route.distances[i - 1]);
      nearest = { id: route.id, t: travel / route.length };
      best = error;
    }
  }
  return nearest;
}
