// The borders of a SlotForge Circuit layout. In Circuit a border is a piece of
// its own, laid beside the road; in Foundry it belongs to the road piece it
// lies along. This file finds the stretch of road edge each border covers and
// gives that road the same border: as wide, from the same point to the same
// point, with the same tapered end.
import { BORDER_WISH, type BorderMark } from './planner-borders.ts';
import type { BorderEnd, BorderEnds } from './geometry/border-ends.ts';
import type { BorderSide } from './geometry/placements.ts';
import type { Pose } from './planner-model.ts';
import type { TrackParams } from './track.ts';
import type { Vec2 } from './types.ts';

/** A border of the layout: the points along its edge at the road, and how wide it is at each. */
export interface CircuitBorder {
  name: string;
  /** Along the road, evenly spaced, Y-up. */
  edge: Vec2[];
  /** The same points on its far edge. */
  far: Vec2[];
  width: number[];
  /** How far apart the points are, in mm. */
  step: number;
  /** Its height above the table at its two ends. */
  z: [number, number];
  /** Which ends taper to nothing, and over how many mm. */
  tips: [number, number];
}
/** A road piece as it lies on the plan. */
export interface BorderedRoad {
  params: TrackParams;
  pose: Pose;
  h: [number, number];
}
/** The border settings a road gets. */
export interface FoundBorders {
  params: Partial<TrackParams>;
  mark: BorderMark;
}

// A border laid by hand may lie this far off the road edge, in mm.
const REACH = 6;
// Two borders this close along an edge run on into each other.
const JOIN = 3;
const SIDES = [['outer', 1], ['inner', -1]] as const;

/** A point of the plan on a road: how far along it, 0 to 1, and how far to its left. */
function onRoad({ params: p, pose }: BorderedRoad, [x, y]: Vec2): [number, number] {
  const dx = x - pose.x, dy = y - pose.y, c = Math.cos(pose.a), s = Math.sin(pose.a);
  const u = c * dx + s * dy, v = (pose.flip ? -1 : 1) * (c * dy - s * dx);
  if (p.kind === 'straight') return [u / p.length + 0.5, v];
  const angle = (p.angle * Math.PI) / 180;
  return [Math.atan2(u, v + p.radius) / angle + 0.5, Math.hypot(u, v + p.radius) - p.radius];
}
const edgeLength = (p: TrackParams, sign: number) =>
  p.kind === 'straight' ? p.length : ((p.radius + (sign * p.width) / 2) * p.angle * Math.PI) / 180;

/** Part of a road edge with a border along it. */
interface Stretch {
  from: number;
  to: number;
  /** The width where it starts and stops, and the most it has. */
  start: number;
  stop: number;
  width: number;
  /** Over how many mm it tapers to nothing at each end; 0 where it does not. */
  tips: [number, number];
  borders: Set<CircuitBorder>;
}

/** The stretches of a road's edge that a border lies along. */
function stretchOf(border: CircuitBorder, first: number, last: number, along: number[], length: number): Stretch {
  const back = along[last] < along[first];
  const [a, b] = back ? [last, first] : [first, last];
  // Where the next point would be on the next road, this one runs to its end.
  const near = (1.5 * border.step) / length;
  const from = along[a] < near ? 0 : Math.min(1, along[a]), to = along[b] > 1 - near ? 1 : Math.max(0, along[b]);
  const end = border.edge.length - 1;
  const tip = (i: number) => (i === 0 ? border.tips[0] : i === end ? border.tips[1] : 0);
  return {
    from, to, start: border.width[a], stop: border.width[b],
    width: Math.max(...border.width.slice(first, last + 1)),
    tips: [tip(a), tip(b)], borders: new Set([border]),
  };
}

/**
 * The borders of every road, in the order of roads, and the borders that lie
 * along none of them.
 */
export function bordersAlong(borders: readonly CircuitBorder[], roads: readonly BorderedRoad[]) {
  const found = roads.map((): Record<BorderSide, Stretch[]> => ({ outer: [], inner: [] }));
  const reachOf = roads.map(({ params: p }) => Math.hypot(p.kind === 'straight' ? p.length : 2 * (p.radius + p.width) * Math.sin(Math.min(Math.PI, (p.angle * Math.PI) / 180) / 2), 2 * p.width) + REACH);
  // Lays a border along the roads its edge touches, and tells whether there are any.
  const lay = (border: CircuitBorder, edge: Vec2[], far: Vec2[]) => {
    let touches = false;
    const n = edge.length, long = border.step * n;
    const middle = edge[n >> 1];
    // For every point of the border, the road edge it lies nearest to.
    const best: { road: number; side: BorderSide; off: number; t: number }[] = [];
    roads.forEach((road, r) => {
      if (Math.hypot(middle[0] - road.pose.x, middle[1] - road.pose.y) > reachOf[r] + long) return;
      edge.forEach((q, i) => {
        const [t, v] = onRoad(road, q), slack = REACH / edgeLength(road.params, 1);
        if (!(t > -slack && t < 1 + slack)) return;
        const beyond = Math.max(0, -t, t - 1) * edgeLength(road.params, 1);
        for (const [side, sign] of SIDES) {
          const off = Math.abs(v - (sign * road.params.width) / 2) + beyond;
          if (off > REACH || (best[i] && best[i].off <= off)) continue;
          // Beside the road, not on it, and at its height.
          if (sign * (onRoad(road, far[i])[1] - v) <= 0) continue;
          const at = i / (n - 1), z = border.z[0] + (border.z[1] - border.z[0]) * at;
          if (Math.abs(z - (road.h[0] + (road.h[1] - road.h[0]) * t)) > REACH) continue;
          best[i] = { road: r, side, off, t };
        }
      });
    });
    for (let i = 0; i < n; i++) {
      const at = best[i];
      if (!at) continue;
      let j = i;
      while (j + 1 < n && best[j + 1]?.road === at.road && best[j + 1].side === at.side) j++;
      const p = roads[at.road].params, length = edgeLength(p, at.side === 'outer' ? 1 : -1);
      const along: number[] = [];
      for (let k = i; k <= j; k++) along[k] = best[k].t;
      // Only a corner of it touches this road.
      if ((j - i) * border.step >= Math.min(4, length / 2)) {
        found[at.road][at.side].push(stretchOf(border, i, j, along, length));
        touches = true;
      }
      i = j;
    }
    return touches;
  };
  // A border can also lie the other way round, its far edge against the road.
  for (const border of borders)
    if (!lay(border, border.edge, border.far) && !border.tips.some(Boolean)) lay(border, border.far, border.edge);
  const used = new Set<CircuitBorder>();
  const kept = found.map((sides, r) => {
    const p = roads[r].params;
    const one = (side: BorderSide, sign: number) => {
      const length = edgeLength(p, sign), runs: Stretch[] = [];
      for (const s of sides[side].sort((a, b) => a.from - b.from)) {
        const last = runs.at(-1);
        if (!last || (s.from - last.to) * length > JOIN) {
          runs.push({ ...s, borders: new Set(s.borders) });
          continue;
        }
        if (s.to > last.to) Object.assign(last, { to: s.to, stop: s.stop, tips: [last.tips[0], s.tips[1]] });
        last.width = Math.max(last.width, s.width);
        for (const b of s.borders) last.borders.add(b);
      }
      // A road piece takes one border a side: the longest it has here.
      const run = runs.sort((a, b) => b.to - b.from - (a.to - a.from))[0];
      if (run) for (const b of run.borders) used.add(b);
      return run && { run, length };
    };
    return { outer: one('outer', 1), inner: one('inner', -1) };
  });
  const notes = new Set<string>();
  return {
    roads: kept.map(({ outer, inner }): FoundBorders | null => settingsOf(outer, inner, notes)),
    left: borders.filter((b) => !used.has(b)),
    notes: [...notes],
  };
}

type Kept = { run: Stretch; length: number } | undefined;
function endsOf({ run, length }: NonNullable<Kept>): BorderEnds | undefined {
  const tips = run.tips.filter(Boolean).length, room = ((run.to - run.from) * length) / Math.max(1, tips);
  const end = (at: number, open: number, taper: number): BorderEnd | undefined => {
    // Foundry tapers a border over its own width, or twice that.
    if (taper && room > 1.02 * run.width)
      return { shape: 'rounded', length: taper >= 1.25 * run.width && room > 2.02 * run.width ? 'long' : 'short', at };
    return at === open ? undefined : { shape: 'square', length: 'short', at };
  };
  const start = end(run.from, 0, run.tips[0]), finish = end(run.to, 1, run.tips[1]);
  return start || finish ? { ...(start && { start }), ...(finish && { finish }) } : undefined;
}

function settingsOf(outer: Kept, inner: Kept, notes: Set<string>): FoundBorders | null {
  const both = [outer, inner].filter((s): s is NonNullable<Kept> => Boolean(s));
  if (!both.length) return null;
  const round = (v: number) => Number(v.toFixed(3));
  // How wide a border is at a joint. One that tapers to nothing has its own end for that.
  const at = ({ run }: NonNullable<Kept>, last: boolean) => {
    const reaches = last ? run.to === 1 : run.from === 0, width = last ? run.stop : run.start;
    return reaches && !run.tips[last ? 1 : 0] && width > 0.5 ? width : run.width;
  };
  const shared = (last: boolean) => {
    const widths = both.map((s) => at(s, last));
    if (Math.max(...widths) - Math.min(...widths) > 0.5)
      notes.add('Some road pieces have a wide border on one side and a narrow one on the other. At their joints both are as wide as the narrow one.');
    return round(Math.min(...widths));
  };
  const entry = shared(false), exit = shared(true), middle = round(Math.max(...both.map((s) => s.run.width)));
  const ends = { outer: outer && endsOf(outer), inner: inner && endsOf(inner) };
  return {
    params: {
      borderSide: outer && inner ? 'both' : outer ? 'outer' : 'inner',
      borderEntry: entry,
      borderExit: exit,
      borderApex: middle,
      ...(outer && inner && Math.abs(outer.run.width - inner.run.width) > 0.5 && { outerApexWidth: round(outer.run.width), innerApexWidth: round(inner.run.width) }),
      apexPosition: 0.5,
      borderMount: BORDER_WISH.mount,
      borderJoint: BORDER_WISH.joint,
      ...((ends.outer || ends.inner) && { borderEnds: { ...(ends.outer && { outer: ends.outer }), ...(ends.inner && { inner: ends.inner }) } }),
    },
    mark: { width: entry, middle, stop: 'square' },
  };
}
