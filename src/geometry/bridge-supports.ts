import { dot, left, length2, minus, move, unit } from './solids.ts';
import type { SolidWorkshop } from './solids.ts';
import type { Rect } from 'manifold-3d';
import type { CrossSection, Ring, Vec2 } from '../types.ts';

/** The road over a crossing: its two edges, right then left, point by point. */
export interface BridgeSection {
  sides: Ring[];
}
/** How a bridge is held up: how many supports, blocks or pegs, and the pegs' size [across, along]. */
export interface BridgeSupportSettings {
  bridgeSupportCount: number;
  bridgeSupportStyle?: string;
  bridgePegSize?: readonly number[] | null;
}
/** The heights along a bridge (0 to 1 along it): its level passage and the ramps up to it. */
export interface BridgeProfile {
  crossingAt?: number | null;
  level: { start: number; end: number; z: number };
  approaches: readonly { start: number; end: number; zStart: number; zEnd: number }[];
}
/** A stretch of the road where supports may stand: level at z, or rising along its bearing. */
interface Zone {
  level: boolean;
  z: number;
  range: Vec2;
  bearing?: { origin: Vec2; span: number; direction: Vec2; grade: number };
}
/** A support's size: deep along the road, and its pegs wide (0 for one block across). */
interface Shape {
  depth: number;
  peg: number;
}
/** Something in the way, with its bounds. */
interface Obstacle {
  solid: CrossSection;
  bounds: Rect;
}
/** A place for a support: where along the road, the deck's height and slope there, its feet. */
interface Candidate {
  station: number;
  center: Vec2;
  gradient: Vec2;
  top: number;
  low: number;
  high: number;
  feet: Vec2[][];
}

const BLOCK_DEPTH = 10;
// A peg is a rectangular post under one road edge; pegs stand in pairs.
// Its size is [across the road, along the road] in millimetres.
export const PEG_SIZE = Object.freeze([20, 20]);
export const PEG_LIMITS = Object.freeze([5, 100]);
const GAP = 1;
const EPS = 0.000001;

// Each support spans both road walls. All elevations refer to the underside
// of the deck above the table, including on a planar pitched approach.
function roadFrames(section: BridgeSection) {
  const [right, leftEdge] = section.sides;
  const centers = right.map((q, i) => move(q, minus(leftEdge[i], q), 0.5));
  const stations: number[] = [0];
  for (let i = 1; i < centers.length; i++)
    stations.push(stations[i - 1] + length2(minus(centers[i], centers[i - 1])));
  const length = stations.at(-1)!; // stations starts with 0
  const frame = (t: number) => {
    const distance = t * length;
    let lo = 0,
      hi = stations.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (stations[mid] <= distance) lo = mid;
      else hi = mid;
    }
    const f = (distance - stations[lo]) / (stations[lo + 1] - stations[lo]);
    const at = (line: Ring) => move(line[lo], minus(line[lo + 1], line[lo]), f);
    const a = at(right),
      b = at(leftEdge);
    const across = unit(minus(b, a));
    let forward = left(across);
    if (dot(forward, minus(centers[lo + 1], centers[lo])) < 0)
      forward = forward.map((v) => -v) as Vec2;
    return { center: at(centers), forward, walls: [a, b] };
  };
  return { length, frame };
}

function collides(section: CrossSection, others: readonly Obstacle[]) {
  const box = section.bounds();
  for (const { solid, bounds } of others) {
    if (
      box.max[0] <= bounds.min[0] ||
      box.min[0] >= bounds.max[0] ||
      box.max[1] <= bounds.min[1] ||
      box.min[1] >= bounds.max[1]
    )
      continue;
    const intersection = section.intersect(solid);
    try {
      if (intersection.area() > EPS) return true;
    } finally {
      intersection.delete();
    }
  }
  return false;
}

function supportCandidates(work: SolidWorkshop, geometry: ReturnType<typeof roadFrames>, zone: Zone, obstacles: readonly Obstacle[], shape: Shape) {
  const [start, end] = zone.range;
  const { length, frame } = geometry;
  // Both top edges must contact the same planar deck. Keep the full block
  // depth off the boundary between a ramp and its level neighbour.
  const half = shape.depth / 2;
  const a = start + half / length,
    b = end - half / length;
  if (b < a) return [];
  const sampleCount = Math.min(
    2048,
    Math.max(1, Math.ceil(((b - a) * length) / 2)),
  );
  const candidates: Candidate[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const station = a + ((b - a) * i) / sampleCount;
    const { center, forward, walls } = frame(station);
    const foot = (p: Vec2, q: Vec2) => [
      move(p, forward, -half),
      move(q, forward, -half),
      move(q, forward, half),
      move(p, forward, half),
    ];
    const across = minus(walls[1], walls[0]),
      inset = shape.peg / length2(across);
    // One footprint from wall to wall, or one square under each road edge.
    const feet = shape.peg
      ? [
          foot(walls[0], move(walls[0], across, inset)),
          foot(move(walls[1], across, -inset), walls[1]),
        ]
      : [foot(walls[0], walls[1])];
    const corners = feet.flat();
    let top = zone.z,
      gradient: Vec2 = [0, 0],
      low = top,
      high = top;
    if (zone.bearing) {
      const { origin, direction, grade, span } = zone.bearing;
      const ds = corners.map((q) => dot(minus(q, origin), direction));
      if (Math.min(...ds) < -EPS || Math.max(...ds) > span + EPS) continue;
      const heights = ds.map((d) => zone.z + d * grade);
      low = Math.min(...heights);
      high = Math.max(...heights);
      top = zone.z + dot(minus(center, origin), direction) * grade;
      gradient = direction.map((q) => q * grade) as Vec2;
    }
    if (low < 0.8) continue;
    const floor = new work.wasm.CrossSection(feet, 'EvenOdd');
    try {
      if (!collides(floor, obstacles))
        candidates.push({ station, center, gradient, top, low, high, feet });
    } finally {
      floor.delete();
    }
  }
  return candidates;
}

function planBlocks(work: SolidWorkshop, geometry: ReturnType<typeof roadFrames>, zones: readonly Zone[], obstacles: readonly Obstacle[], count: number, shape: Shape) {
  // Establish feasible stations on each side before dividing the requested
  // count. A wide border or an oblique crossing may block only one side.
  const used: Obstacle[] = [],
    slots = zones.map((zone) => ({
      ...zone,
      count: 0,
      candidates: supportCandidates(work, geometry, zone, obstacles, shape),
    }));
  try {
    // Choose a disjoint pool in route order; quantiles of this pool give
    // even spacing across the printable portions of each approach.
    for (const zone of slots) {
      const pool: Candidate[] = [];
      for (const candidate of zone.candidates) {
        if (
          pool.length &&
          (candidate.station - pool.at(-1)!.station) * geometry.length <
            shape.depth + GAP
        )
          continue;
        const floor = new work.wasm.CrossSection(candidate.feet, 'EvenOdd');
        try {
          if (collides(floor, used)) continue;
          const clearance = floor.offset(GAP, 'Miter');
          used.push({ solid: clearance, bounds: clearance.bounds() });
          pool.push(candidate);
        } finally {
          floor.delete();
        }
      }
      zone.candidates = pool;
    }
    let remaining = count;
    const allocate = (list: typeof slots, max: number) => {
      while (remaining && max > 0) {
        const best = list
          .filter((s) => s.count < s.candidates.length)
          .sort(
            (a, b) =>
              a.count - b.count || b.candidates.length - a.candidates.length,
          )[0];
        if (!best) break;
        best.count++;
        remaining--;
        max--;
      }
    };
    const level = slots.filter((s) => s.level);
    allocate(level, 2);
    allocate(
      slots.filter((s) => !s.level),
      remaining,
    );
    allocate(level, remaining);
    if (remaining) return null;
    return slots
      .flatMap((slot) =>
        Array.from({ length: slot.count }, (_, i) => {
          const index = Math.floor(
            ((i + 0.5) * slot.candidates.length) / slot.count,
          );
          return slot.candidates[index];
        }),
      )
      .sort((a, b) => a.station - b.station);
  } finally {
    for (const { solid } of used) solid.delete();
  }
}

export function bridgeBlocks(
  work: SolidWorkshop,
  p: BridgeSupportSettings,
  section: BridgeSection,
  profile: BridgeProfile,
  { sectionIndex, crossingIndex, obstacles, occupied }: { sectionIndex: number; crossingIndex: number; obstacles: CrossSection | null | undefined; occupied: CrossSection[] },
) {
  const count = p.bridgeSupportCount;
  if (!count) return [];
  const geometry = roadFrames(section);
  const width = length2(
    minus(geometry.frame(0).walls[1], geometry.frame(0).walls[0]),
  );
  // Two pegs need room for a gap between them; a narrower road gets blocks.
  const [across, along] = p.bridgePegSize ?? PEG_SIZE;
  const pegs = p.bridgeSupportStyle === 'pegs' && width >= 2 * across + GAP;
  const shape = pegs
    ? { depth: along, peg: across }
    : { depth: BLOCK_DEPTH, peg: 0 };
  const crossAt =
    profile.crossingAt ?? (profile.level.start + profile.level.end) / 2;
  const zones: Zone[] = [
    { level: true, z: profile.level.z, range: [profile.level.start, crossAt] },
    { level: true, z: profile.level.z, range: [crossAt, profile.level.end] },
    ...profile.approaches.map((r): Zone => {
      const origin = geometry.frame(r.start).center;
      const direction = minus(geometry.frame(r.end).center, origin);
      const span = length2(direction);
      return {
        level: false,
        range: [r.start, r.end],
        z: r.zStart,
        bearing: {
          origin,
          span,
          direction: unit(direction),
          grade: (r.zEnd - r.zStart) / span,
        },
      };
    }),
  ];
  const forbidden = ([obstacles, ...occupied].filter((s) => s && !s.isEmpty()) as CrossSection[]) // only solids are kept
    .map((solid) => ({ solid, bounds: solid.bounds() }));
  const blocks = planBlocks(work, geometry, zones, forbidden, count, shape);
  if (!blocks)
    throw Error(
      'Crossing ' +
        (crossingIndex + 1) +
        ' has too little clear space for ' +
        count +
        ' bridge supports. Reduce the support count, lengthen the upper passage, or move nearby roads and borders.',
    );
  return blocks.flatMap(({ station, center, gradient, top, feet }, i) => {
    occupied.push(work.own(work.section(feet).offset(GAP, 'Miter')));
    return feet.map((corners, side) => {
      const heights = corners.map(
          (q) => top + dot(minus(q, center), gradient),
        ),
        low = Math.min(...heights),
        high = Math.max(...heights);
      const prism = work.prism(work.section([corners]), 0, top);
      const solid =
        high - low < EPS
          ? prism
          : work.own(
              prism.warp((vertex) => {
                if (vertex[2] > 0)
                  vertex[2] = top + dot(minus(vertex as unknown as Vec2, center), gradient); // its x and y
              }),
            );
      return {
        id:
          'support-' +
          (crossingIndex + 1) +
          '-' +
          (i + 1) +
          (pegs ? '-' + 'ab'[side] : ''),
        name:
          'Crossing ' +
          (crossingIndex + 1) +
          (pegs ? ' · Peg ' : ' · Support ') +
          (i + 1) +
          (pegs ? ['A', 'B'][side] : '') +
          ' · ' +
          (high - low < EPS
            ? Number(top.toFixed(1))
            : Number(low.toFixed(1)) + '–' + Number(high.toFixed(1))) +
          ' mm',
        role: 'support',
        station,
        crossingSection: sectionIndex,
        solid,
      };
    });
  });
}
