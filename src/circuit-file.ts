// Opens SlotForge Circuit's own track file (.slotforge.json, format
// slotforge.layout v1). A FreeForm circuit becomes the same lanes and heights
// a Circuit drawing gives, and a Bezier path where its shape allows one. Track
// pieces become piece recipes with a place for each, for the Track Planner.
// Circuit works Y-down, Foundry Y-up.
import { bordersAlong, type CircuitBorder } from './circuit-borders.ts';
import { starterPack } from './library-profile.ts';
import { specialDefaults } from './special-pieces.ts';
import type { BezierNode, BezierRecipe } from './custom-track.ts';
import type { LibraryTrack } from './library-profile.ts';
import type { InferredWidths, ProfileSource } from './imports.ts';
import type { BorderMark } from './planner-borders.ts';
import type { Pose } from './planner-model.ts';
import type { SlotPosition } from './slot-position.ts';
import type { TrackParams } from './track.ts';
import type { Vec2, Vec3 } from './types.ts';

/** A FreeForm circuit, read as parseDrawing() reads a drawing. */
export interface CircuitDrawing {
  shapes: Vec2[][];
  outlines: Vec2[][];
  lanes: Vec2[][];
  slotEdges: Vec2[][];
  braidEdges: Vec2[][];
  tapeEdges: Vec2[][];
  tables: Vec2[][];
  openPaths: Vec2[][];
  warnings: string[];
  units: string;
  inferredWidths: InferredWidths;
  profileSource: ProfileSource;
  heights?: Vec3[];
}
/** The FreeForm circuit as a path that can be reshaped, with its lanes. */
export interface CircuitBezier {
  recipe: BezierRecipe;
  lanes: number;
  laneSpacing: number;
}
/** A piece of the circuit: its recipe, where it lies and its height at both ends. */
export interface CircuitPlacement {
  source: number;
  pose: Pose;
  h: [number, number];
}
/** Pieces that are not in the layout, and why. */
export interface CircuitSkipped {
  name: string;
  count: number;
}
/** What a road piece becomes when it cannot be made with all it has in Circuit. */
export interface CircuitInstead {
  track: LibraryTrack;
  /** What it loses, for the message: “without its borders”. */
  without: string;
  borders?: BorderMark;
}
export interface CircuitSource {
  name: string;
  track: LibraryTrack;
  /** What the layout remembers of the borders it got. */
  borders?: BorderMark;
  /** Tried in turn when the piece itself cannot be made. */
  instead?: CircuitInstead[];
}
export interface CircuitPieces {
  sources: CircuitSource[];
  placements: CircuitPlacement[];
  skipped: CircuitSkipped[];
  notes: string[];
}
export type CircuitFile =
  | { kind: 'freeform'; title: string; drawing: CircuitDrawing; bezier: CircuitBezier | null }
  | { kind: 'pieces'; title: string; pieces: CircuitPieces };

// As many as Circuit allows; a border is one of them, but no piece of the layout here.
const MAX_PIECES = 2000;
const finite = (v: unknown, limit = 1e6): v is number => Number.isFinite(v) && Math.abs(v as number) <= limit;
const need = (ok: unknown, message = 'This Circuit file has an invalid piece. Export the track from Circuit again.') => {
  if (!ok) throw Error(message);
};
const rad = (d: number) => (d * Math.PI) / 180;
const r4 = (v: number) => Number(v.toFixed(4)) + 0;
const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

// any: a parsed JSON file, not checked yet
export const isCircuitFile = (data: any): boolean => data?.format === 'slotforge.layout';

/** The guide and conductor of a routed board. */
// any: the routed profile of a piece in the file, checked here
function routedProfile(s: any) {
  for (const key of ['laneSpacingMm', 'slotWidthMm', 'slotDepthMm', 'conductorWidthMm', 'conductorGapMm'])
    need(finite(s?.[key], 1000) && s[key] >= 0);
  need(Number.isInteger(s.laneCount) && s.laneCount >= 1 && s.laneCount <= 8);
  const tape = s.conductor === 'tape';
  return {
    tape,
    widths: {
      slotWidth: s.slotWidthMm,
      slotDepth: s.slotDepthMm,
      braidWidth: s.conductorWidthMm,
      braidGap: s.conductorGapMm,
      // Copper tape sits on the road, so it needs no recess.
      braidDepth: tape || !finite(s.recessDepthMm, 100) ? 0 : s.recessDepthMm,
    },
    channel: s.slotWidthMm + 2 * (s.conductorGapMm + s.conductorWidthMm),
  };
}

/**
 * How much road to give lanes whose drawing has none beside them: half a lane
 * spacing beyond the outer slots, and at least 5 mm beyond the braid.
 */
export const roadWidthFor = (spread: number, lanes: number, channel: number) =>
  Math.round(Math.max(lanes > 1 ? (spread * lanes) / (lanes - 1) : 0, spread + channel + 10) * 10) / 10;

// ---- FreeForm ----

interface Cubic {
  p: Vec2;
  /** Unit tangent, and the normal Circuit counts lane offsets along (Y-down). */
  tangent: Vec2;
  normal: Vec2;
  speed: number;
  curvature: number;
}
function cubic(c: Vec2[], t: number): Cubic {
  const u = 1 - t;
  const at = (i: number) => u * u * u * c[0][i] + 3 * u * u * t * c[1][i] + 3 * u * t * t * c[2][i] + t * t * t * c[3][i];
  const v = (i: number) => 3 * u * u * (c[1][i] - c[0][i]) + 6 * u * t * (c[2][i] - c[1][i]) + 3 * t * t * (c[3][i] - c[2][i]);
  const a = (i: number) => 6 * u * (c[2][i] - 2 * c[1][i] + c[0][i]) + 6 * t * (c[3][i] - 2 * c[2][i] + c[1][i]);
  const vx = v(0), vy = v(1), speed = Math.hypot(vx, vy);
  if (speed < 1e-6) throw Error('A curve of this FreeForm circuit has no direction at one of its points. Pull out its handles in Circuit.');
  const tangent: Vec2 = [vx / speed, vy / speed];
  return { p: [at(0), at(1)], tangent, normal: [-tangent[1], tangent[0]], speed, curvature: (vx * a(1) - vy * a(0)) / speed ** 3 };
}
const beside = (q: Cubic, d: number): Vec2 => [q.p[0] + q.normal[0] * d, q.p[1] + q.normal[1] * d];

// How far a stretch of the lane spacing has gone at a distance along its
// span, 0 to 1, as Circuit eases it (squeezed() in its routed-spline.ts).
// any: the stretch of a span, checked by readFreeform()
function stretchAt(z: any, u: number) {
  const ease = (x: number) => x * x * x * (10 + x * (-15 + 6 * x));
  const e = z.envelope;
  if (!e) return 64 * (u * (1 - u)) ** 3;
  const lo = e.peak - e.transition, hi = e.peak + e.transition;
  if (u <= lo || u >= hi) return 0;
  const weight = (v: number) => ease(Math.max(0, Math.min(1, (v <= e.peak ? v - lo : hi - v) / e.transition)));
  const knots = [...new Set<number>([lo, e.peak, hi, ...(e.stops ?? []).filter((v: number) => v > lo && v < hi)])].sort((a, b) => a - b);
  const i = Math.max(1, knots.findIndex((v) => v >= u)), a = knots[i - 1], b = knots[i];
  return weight(a) + (weight(b) - weight(a)) * ease((u - a) / (b - a));
}

const LENGTH_STEPS = 512;
/** Distance along a cubic at t, by Simpson's rule. */
function arcOf(c: Vec2[]) {
  const speed = (t: number) => cubic(c, t).speed;
  const sums = [0];
  for (let i = 1; i <= LENGTH_STEPS; i++) {
    const a = (i - 1) / LENGTH_STEPS, b = i / LENGTH_STEPS;
    sums.push(sums[i - 1] + ((b - a) * (speed(a) + 4 * speed((a + b) / 2) + speed(b))) / 6);
  }
  const length = sums[LENGTH_STEPS];
  return (t: number) => {
    const i = Math.min(LENGTH_STEPS - 1, Math.floor(t * LENGTH_STEPS)), a = i / LENGTH_STEPS;
    return (sums[i] + ((t - a) * (speed(a) + 4 * speed((a + t) / 2) + speed(t))) / 6) / length;
  };
}

// any: the FreeForm model of a file, checked here
function checkFreeform(m: any) {
  const point = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((v) => finite(v, 50000));
  need(m?.version === 1 && typeof m.closed === 'boolean' && Array.isArray(m.nodes) && m.nodes.length <= 240 && [1, -1].includes(m.side));
  need(m.nodes.length >= 2, 'This FreeForm circuit has fewer than two points. Finish drawing it in Circuit first.');
  need(Number.isInteger(m.laneCount) && m.laneCount >= 1 && m.laneCount <= 8);
  need(Number.isInteger(m.referenceLane) && m.referenceLane >= 1 && m.referenceLane <= m.laneCount);
  for (const n of m.nodes) {
    need(n && point(n.p) && point(n.in) && point(n.out) && (n.heightMm === undefined || finite(n.heightMm, 5000)));
    const z = n.squeeze;
    if (z === undefined) continue;
    need(z && finite(z.spacingMm, 300) && z.spacingMm > 0 && Array.isArray(z.domain) && z.domain.length === 2);
    need(z.domain.every((v: unknown) => finite(v, 1) && v >= 0) && z.domain[1] - z.domain[0] > 1e-8);
    const e = z.envelope;
    if (e === undefined) continue;
    need(e && finite(e.peak, 1) && finite(e.transition, 1) && e.transition > 0 && e.peak - e.transition >= -1e-9 && e.peak + e.transition <= 1 + 1e-9);
    need(e.stops === undefined || (Array.isArray(e.stops) && e.stops.length <= 96 && e.stops.every((v: unknown) => finite(v, 1) && v > 0)));
  }
}

// any: the parameters of a FreeForm definition, checked here
function readFreeform(p: any): { drawing: CircuitDrawing; bezier: CircuitBezier | null } {
  const m = p.freeform, s = p.routed;
  const profile = routedProfile(s);
  checkFreeform(m);
  const spacing: number = s.laneSpacingMm, count: number = m.laneCount;
  // The lane that was drawn, counted along the normal.
  const drawn: number = m.side === 1 ? m.referenceLane - 1 : count - m.referenceLane;
  const spans = (m.nodes as any[]).slice(0, m.closed ? undefined : -1).map((a, i) => {
    const b = m.nodes[(i + 1) % m.nodes.length];
    const c: Vec2[] = [a.p, [a.p[0] + a.out[0], a.p[1] + a.out[1]], [b.p[0] + b.in[0], b.p[1] + b.in[1]], b.p];
    const z = a.squeeze, arc = z && arcOf(c);
    const spacingAt = z
      ? (t: number) => spacing + (z.spacingMm - spacing) * stretchAt(z, z.domain[0] + (z.domain[1] - z.domain[0]) * arc!(t))
      : () => spacing;
    return { c, a, b, spacingAt };
  });
  const lanes: Vec2[][] = Array.from({ length: count }, () => []);
  const heights: Vec3[] = [];
  const raised = m.nodes.some((n: any) => n.heightMm);
  for (const [k, { c, a, b, spacingAt }] of spans.entries()) {
    const frame = (t: number) => {
      const q = cubic(c, t), gap = spacingAt(t);
      return lanes.map((_, i) => beside(q, (i - drawn) * gap));
    };
    // Halve each step of the span until no chord leaves its lane.
    const sag = (a: Vec2[], q: Vec2[], b: Vec2[]) => Math.max(...q.map((p, j) => {
      const x = b[j][0] - a[j][0], y = b[j][1] - a[j][1];
      return Math.abs((p[0] - a[j][0]) * y - (p[1] - a[j][1]) * x) / (Math.hypot(x, y) || 1);
    }));
    const rows: { t: number; row: Vec2[] }[] = [{ t: 0, row: frame(0) }];
    const walk = (from: number, a: Vec2[], to: number, b: Vec2[], deep: number) => {
      const t = (from + to) / 2, q = frame(t);
      if (deep < 6 && sag(a, q, b) > 0.03) {
        walk(from, a, t, q, deep + 1);
        walk(t, q, to, b, deep + 1);
      } else rows.push({ t: to, row: b });
    };
    for (let i = 0; i < 8; i++) walk(i / 8, rows.at(-1)!.row, (i + 1) / 8, frame((i + 1) / 8), 0);
    rows.forEach(({ t, row }, i) => {
      if (k && !i) return; // the point where the last span ended
      row.forEach(([x, y], j) => lanes[j].push([x, -y]));
      if (raised) row.forEach(([x, y]) => heights.push([x, -y, (a.heightMm || 0) + ((b.heightMm || 0) - (a.heightMm || 0)) * t]));
    });
  }
  // A loop ends exactly where it starts, however its last sum was rounded.
  if (m.closed) for (const line of lanes) line[line.length - 1] = [...line[0]] as Vec2;
  return {
    drawing: {
      shapes: [], outlines: [], lanes, slotEdges: [], braidEdges: [], tapeEdges: [], tables: [], openPaths: [], warnings: [], units: 'mm',
      inferredWidths: { ...profile.widths },
      profileSource: { circuit: true, exportOptions: null, slot: 'metadata', conductor: 'metadata', conductorType: profile.tape ? 'tape' : 'braid' },
      ...(raised && { heights }),
    },
    bezier: bezierOf(m, spans.map((v) => v.c), ((count - 1) / 2 - drawn) * spacing, spacing),
  };
}

const BEZIER_POINTS = 96;
// The road's centre as a Bezier path: the drawn slot moved sideways to the
// middle of the lanes. A moved cubic is no cubic, so each span is divided
// until its own cubics follow it within 0.05 mm. Null where the lane spacing
// changes, the road has a corner, or it would take too many points.
// any: a checked FreeForm model
function bezierOf(m: any, spans: Vec2[][], offset: number, laneSpacing: number): CircuitBezier | null {
  if (m.nodes.some((n: any) => n.squeeze)) return null;
  const frame = (c: Vec2[], t: number) => {
    const q = cubic(c, t);
    return { at: beside(q, offset), tangent: q.tangent, speed: q.speed * (1 - offset * q.curvature) };
  };
  // The handles of a cubic that follows the curve from a to b: the two that
  // carry it through the curve's own middle, or as the curve sets out.
  const handles = (c: Vec2[], from: number, to: number): [number, number] => {
    const a = frame(c, from), b = frame(c, to), mid = frame(c, (from + to) / 2).at;
    const x = ((mid[0] - (a.at[0] + b.at[0]) / 2) * 8) / 3, y = ((mid[1] - (a.at[1] + b.at[1]) / 2) * 8) / 3;
    const turn = a.tangent[1] * b.tangent[0] - a.tangent[0] * b.tangent[1];
    const plain: [number, number] = [(a.speed * (to - from)) / 3, (b.speed * (to - from)) / 3];
    if (Math.abs(turn) < 0.05) return plain;
    const out = (y * b.tangent[0] - x * b.tangent[1]) / turn, back = (a.tangent[0] * y - a.tangent[1] * x) / turn;
    return [out / plain[0], back / plain[1]].every((v) => v > 0.5 && v < 2) ? [out, back] : plain;
  };
  const joints: { at: Vec2; tangent: Vec2; before: number; after: number }[] = [];
  for (const [k, c] of spans.entries()) {
    let parts = 1, rows: ReturnType<typeof frame>[] = [], reach: [number, number][] = [];
    for (; ; parts *= 2) {
      if (parts > 32) return null;
      rows = Array.from({ length: parts + 1 }, (_, i) => frame(c, i / parts));
      if (rows.some((r) => r.speed <= 1e-6)) return null;
      reach = Array.from({ length: parts }, (_, i) => handles(c, i / parts, (i + 1) / parts));
      const off = rows.slice(1).some((b, i) => {
        const a = rows[i], [out, back] = reach[i];
        const own = [a.at, [0, 1].map((j) => a.at[j] + a.tangent[j] * out), [0, 1].map((j) => b.at[j] - b.tangent[j] * back), b.at] as Vec2[];
        return Array.from({ length: 7 }, (_, n) => (n + 1) / 8).some((f) => {
          // Only sideways: how fast a curve runs through its points is no matter.
          const p = cubic(own, f).p;
          let t = (i + f) / parts;
          for (let turns = 0; turns < 6; turns++) {
            const q = frame(c, t);
            t += ((p[0] - q.at[0]) * q.tangent[0] + (p[1] - q.at[1]) * q.tangent[1]) / q.speed;
          }
          const q = frame(c, t);
          return Math.hypot(p[0] - q.at[0], p[1] - q.at[1]) > 0.05;
        });
      });
      if (!off) break;
    }
    rows.forEach((r, i) => {
      const before = i ? reach[i - 1][1] : 0, after = i < parts ? reach[i][0] : 0;
      if (k && !i) {
        const at = joints.at(-1)!;
        at.after = after;
        if (Math.abs(at.tangent[0] * r.tangent[1] - at.tangent[1] * r.tangent[0]) > 2e-4) at.after = -1;
      } else joints.push({ at: r.at, tangent: r.tangent, before, after });
    });
  }
  if (m.closed) {
    const end = joints.pop()!, start = joints[0];
    start.before = Math.abs(end.tangent[0] * start.tangent[1] - end.tangent[1] * start.tangent[0]) > 2e-4 ? -1 : end.before;
  } else {
    joints[0].before = joints[0].after;
    joints.at(-1)!.after = joints.at(-1)!.before;
  }
  if (joints.length > BEZIER_POINTS || joints.some((j) => j.before < 1 || j.after < 1)) return null;
  // Around 0, 0: a path keeps within 20 m of it.
  const middle = [0, 1].map((i) => (Math.min(...joints.map((j) => j.at[i])) + Math.max(...joints.map((j) => j.at[i]))) / 2);
  const nodes: BezierNode[] = joints.map((j) => ({
    at: [r4(j.at[0] - middle[0]), r4(middle[1] - j.at[1])],
    angle: Number(((Math.atan2(-j.tangent[1], j.tangent[0]) * 180) / Math.PI).toFixed(6)),
    before: r4(j.before),
    after: r4(j.after),
  }));
  if (nodes.some((n) => n.at.some((v) => Math.abs(v) > 20000))) return null;
  return { recipe: { shape: 'bezier', version: 1, nodes, ...(m.closed && { closed: true }) }, lanes: m.laneCount, laneSpacing };
}

// ---- Pieces ----

const place = (o: Pose, [x, y]: readonly number[]): Vec2 => {
  const v = o.flip ? -y : y, c = Math.cos(o.a), s = Math.sin(o.a);
  return [o.x + c * x - s * v, o.y + s * x + c * v];
};
/** A pose given within another. */
const within = (o: Pose, i: Pose): Pose => {
  const [x, y] = place(o, [i.x, i.y]);
  return { x, y, a: o.a + (o.flip ? -i.a : i.a), flip: o.flip !== i.flip };
};

/** One run of road: straight, or a bend to the right (degrees above 0) or left. */
interface Run {
  /** Where it starts and which way it runs, in the piece's own coordinates, Y-up. */
  frame: Pose;
  length?: number;
  radius?: number;
  bend?: number;
  width: number;
  /** Slots from the left edge at the start and the end. */
  slots: number[];
  slotsEnd: number[];
  /** Fractions of the piece's climb at its two ends. */
  from: number;
  to: number;
  /** Its two lanes change sides, over this many mm of it; 0 for its whole length. */
  swap?: number;
  /** Another road like it crosses its middle, turned this many degrees to the left. */
  crossing?: number;
}

// The recipe of a run and where the recipe lies when the run starts at its frame.
function recipeOf(run: Run, base: TrackParams): { params: TrackParams; pose: Pose } | null {
  const { width, slots, slotsEnd, bend = 0 } = run;
  const params: TrackParams = { ...base, width: r4(width), lanes: slots.length };
  const gap = slots.length > 1 ? (slots.at(-1)! - slots[0]) / (slots.length - 1) : 0;
  if (gap) params.laneSpacing = r4(gap);
  const centred = [slots, slotsEnd].every((list) => list.every((v, i) => Math.abs(v - (width / 2 + (i - (list.length - 1) / 2) * gap)) < 0.005));
  if (run.crossing !== undefined) {
    if (!centred) return null;
    params.special = { ...specialDefaults('diamond', params), crossingAngle: run.crossing };
  }
  // Slots that change sides are one piece with a lane crossover.
  const swaps = run.swap !== undefined && centred && slots.length === 2;
  if (swaps) params.special = { ...specialDefaults(bend ? 'curvedCrossover' : 'crossover', params), ...(run.swap && { swapLength: run.swap }) };
  if (!centred) {
    // The left edge is the outer edge of a bend to the right, and of a straight.
    const edge = bend < 0 ? 'inner' : 'outer';
    const ends = slots.map((v, i) => ({ startMm: r4(v), endMm: r4(slotsEnd[i]) }));
    params.slotPosition = (slots.length > 1 ? { version: 1, edge, lanes: ends } : { version: 1, edge, ...ends[0] }) as SlotPosition;
  }
  if (!bend) {
    Object.assign(params, { kind: 'straight', length: r4(run.length!) });
    return { params, pose: within(run.frame, { x: run.length! / 2, y: 0, a: 0, flip: false }) };
  }
  const angle = Math.abs(bend), radius = run.radius!, flip = bend < 0, half = rad(angle / 2);
  Object.assign(params, { kind: 'curve', radius: r4(radius), angle: Number(angle.toFixed(6)) });
  // A corner is drawn about its middle: turn it so its start lies in the frame.
  const own: Pose = { x: 0, y: 0, a: flip ? half : -half, flip };
  const [x, y] = place(own, [-radius * Math.sin(half), radius * Math.cos(half) - radius]);
  return { params, pose: within(run.frame, { ...own, x: -x, y: -y }) };
}

// The runs of a Circuit piece: one for each stretch of road, or null for a
// piece without slots.
// any: the parameters of a definition, checked here
function runsOf(p: any, name: string, notes: Set<string>): Run[] | null {
  need(p && typeof p.type === 'string');
  if (p.type !== 'track') return ['straight', 'curve'].includes(p.type) ? roadRuns(p, p, name, notes) : null;
  need(Array.isArray(p.roads) && p.roads.length >= 1 && p.roads.length <= 8);
  const crossing = crossingOf(p);
  if (crossing !== null) return roadRuns(p, p.roads[0], name, notes)?.map((run) => ({ ...run, crossing })) ?? null;
  // Pit lanes and turnouts: the road the branch leaves runs on through the piece.
  // any: the roads of the piece, checked by roadRuns()
  const roads: any[] = p.spurs?.length ? [p.roads[p.spurs[0]?.road ?? 0] ?? p.roads[0]] : p.roads;
  const runs = roads.map((road) => roadRuns(p, road, name, notes));
  // Roads that cross in any other way have no match.
  if (runs.some((r) => !r) || (!p.spurs?.length && roads.length > 1 && roadsMeet(roads))) return null;
  if (p.spurs?.length) notes.add('“' + name + '” has a branch. Here it is the main road only: the Planner has pit lanes and turnouts of its own to put in its place.');
  return (runs as Run[][]).flat();
}

const direction = (degrees: number): Vec2 => [Math.cos(rad(degrees)), Math.sin(rad(degrees))];
// Two straight roads through each other's middle, alike in all but direction:
// how many degrees the second lies to the left of the first. Null for the rest.
// any: a track piece, its roads checked by roadRuns()
function crossingOf(p: any): number | null {
  if (p.roads.length !== 2 || p.spurs?.length) return null;
  const [a, b] = p.roads;
  const straight = (r: any) => r && finite(r.x) && finite(r.y) && finite(r.angleDeg) && r.parts?.length === 1 && r.parts[0]?.length === 1 && !r.laneRoutes && !r.laneOffsetsMm;
  if (!straight(a) || !straight(b) || a.parts[0][0] !== b.parts[0][0]) return null;
  if (['widthMm', 'laneCount', 'laneSpacingMm'].some((k) => a[k] !== b[k])) return null;
  const middle = (r: any) => { const [c, s] = direction(r.angleDeg), half = r.parts[0][0] / 2; return [r.x + c * half, r.y + s * half]; };
  const [m, n] = [middle(a), middle(b)];
  if (Math.hypot(m[0] - n[0], m[1] - n[1]) > 0.5) return null;
  // Circuit's Y runs down, so its angles run the other way round.
  const turn = (((a.angleDeg - b.angleDeg) % 180) + 180) % 180;
  return turn >= 55 && turn <= 125 ? turn : null;
}
// Whether two of these straight roads run over each other; roads with bends count as meeting.
// any: the roads of a piece, checked by roadRuns()
function roadsMeet(roads: any[]) {
  return roads.some((a, i) => roads.slice(0, i).some((b) => {
    if (a.parts.length !== 1 || b.parts.length !== 1 || a.parts[0].length > 1 || b.parts[0].length > 1) return true;
    const [c, s] = direction(a.angleDeg);
    if (Math.abs(s * Math.cos(rad(b.angleDeg)) - c * Math.sin(rad(b.angleDeg))) > 1e-6) return true;
    const x = c * (b.x - a.x) + s * (b.y - a.y), y = c * (b.y - a.y) - s * (b.x - a.x);
    const back = Math.cos(rad(a.angleDeg - b.angleDeg)) < 0, from = back ? x - b.parts[0][0] : x;
    return Math.abs(y) < (a.widthMm + b.widthMm) / 2 - 0.01 && from < a.parts[0][0] - 0.01 && from + b.parts[0][0] > 0.01;
  }));
}

// The runs of one road of a piece: the piece itself, or a road of a track piece.
// any: the parameters of a definition and its road, checked here
function roadRuns(p: any, road: any, name: string, notes: Set<string>): Run[] | null {
  need(road);
  if (road.slotless) return null;
  need(finite(road.widthMm, 10000) && road.widthMm > 0);
  let slots: number[] = road.laneOffsetsMm;
  if (!slots) {
    need(Number.isInteger(road.laneCount) && road.laneCount >= 1 && road.laneCount <= 8);
    const gap = road.laneCount > 1 ? road.laneSpacingMm : 0;
    need(finite(gap, 10000));
    slots = Array.from({ length: road.laneCount }, (_, i) => road.widthMm / 2 + (i - (road.laneCount - 1) / 2) * gap);
  }
  need(Array.isArray(slots) && slots.length >= 1 && slots.length <= 8 && slots.every((v, i) => finite(v, 10000) && v > 0 && v < road.widthMm && (!i || v > slots[i - 1])));
  let slotsEnd = slots, swap: number | undefined;
  const routes = road.laneRoutes;
  if (routes !== undefined) {
    need(Array.isArray(routes) && routes.length === slots.length && routes.every((r: unknown) => Array.isArray(r) && r.length >= 2 && r.every((k) => Array.isArray(k) && finite(k[1], 10000))));
    slotsEnd = routes.map((r: number[][]) => r.at(-1)![1]);
    if (slotsEnd.some((v, i) => i && v <= slotsEnd[i - 1])) {
      // Slots that swap sides: a lane crossover, or plain road between the same slots.
      const crossed = slotsEnd;
      slotsEnd = [...crossed].sort((a, b) => a - b);
      if (slots.length === 2 && slots.every((v, i) => Math.abs(crossed[1 - i] - v) < 0.01)) swap = swapShare(routes);
      else notes.add('“' + name + '” crosses its slots in a way Foundry has no piece for. Here it is plain road of the same size.');
    } else if (routes.some((r: number[][]) => r.length > 2)) notes.add('“' + name + '” moves its slots partway along. Here they run evenly from one end to the other.');
  }
  if (p.laneChange || road.changes?.length) notes.add('“' + name + '” is a lane changer. Here it is plain road of the same size, without the changer.');
  let width: number = road.widthMm, shift = 0;
  if (p.routed) {
    // A routed board has its own margins. Every piece gets the same road
    // about its lanes, so the ends of straights, corners and flowing curves meet.
    const middle = (slots[0] + slots.at(-1)!) / 2;
    width = routedWidth(p.routed);
    shift = middle - width / 2;
    slots = slots.map((v) => v - shift);
    slotsEnd = slotsEnd.map((v) => v - shift);
  }
  const start = (x: number, y: number, degrees = 0): Pose => ({ x, y: -y, a: -rad(degrees), flip: false });
  if (p.type === 'straight') {
    need(finite(p.lengthMm, 10000) && p.lengthMm > 0);
    return [{ frame: start(0, shift + width / 2), length: p.lengthMm, width, slots, slotsEnd, from: 0, to: 1, ...(swap !== undefined && { swap: swap * p.lengthMm }) }];
  }
  if (p.type === 'curve') {
    need(finite(p.innerRadiusMm, 10000) && p.innerRadiusMm > 0 && finite(p.angleDeg, 180) && p.angleDeg > 0);
    const radius = p.innerRadiusMm + shift + width / 2;
    // Its slots count from the inner edge, on the right of this bend.
    const left = (list: number[]) => list.map((v) => width - v).reverse();
    return [{ frame: start(0, -radius), radius, bend: p.angleDeg, width, slots: left(slots), slotsEnd: left(slotsEnd), from: 0, to: 1, ...(swap !== undefined && { swap: swap * radius * rad(p.angleDeg) }) }];
  }
  need(finite(road.x) && finite(road.y) && finite(road.angleDeg) && Array.isArray(road.parts) && road.parts.length >= 1 && road.parts.length <= 12);
  const lengths = road.parts.map((q: number[]) => {
    need(Array.isArray(q) && finite(q[0], 10000) && q[0] > 0 && (q.length === 1 || (finite(q[1], 359) && q[1] !== 0 && q[0] > width / 2)));
    return q.length > 1 ? q[0] * Math.abs(rad(q[1])) : q[0];
  });
  const total = lengths.reduce((a: number, b: number) => a + b, 0);
  if (swap !== undefined && lengths.length > 1) {
    swap = undefined;
    notes.add('“' + name + '” crosses its slots in a bend that Foundry has no piece for. Here it is plain road of the same size.');
  }
  const at = (f: number) => slots.map((v, i) => v + (slotsEnd[i] - v) * f);
  let frame = start(road.x, road.y, road.angleDeg), done = 0;
  return road.parts.map(([size, bend]: number[], i: number): Run => {
    const from = done / total, to = (done += lengths[i]) / total;
    const run: Run = { frame, width, slots: at(from), slotsEnd: at(to), from, to, ...(swap !== undefined && { swap: swap * total }), ...(bend ? { radius: size, bend } : { length: size }) };
    const turn = bend ? rad(Math.abs(bend)) : 0, side = bend > 0 ? -1 : 1;
    frame = within(frame, bend
      ? { x: size * Math.sin(turn), y: side * size * (1 - Math.cos(turn)), a: side * turn, flip: false }
      : { x: size, y: 0, a: 0, flip: false });
    return run;
  });
}

// How much of a road its slots take to change sides, 0 to 1; 0 for all of it,
// and where they do not do it in the middle.
function swapShare(routes: number[][][]) {
  const spans = routes.map((r) => {
    const first = r.findIndex((k) => Math.abs(k[1] - r[0][1]) > 0.01), last = r.findLastIndex((k) => Math.abs(k[1] - r.at(-1)![1]) > 0.01);
    return [r[first - 1]?.[0], r[last + 1]?.[0]];
  });
  const [from, to] = spans[0];
  const alike = spans.every(([a, b]) => Math.abs(a - from) < 1e-6 && Math.abs(b - to) < 1e-6);
  return alike && to > from && to - from < 1 - 1e-6 && Math.abs(from + to - 1) < 1e-3 ? to - from : 0;
}

// A border of a Circuit layout: its edge at the road and its far edge, in points along it.
// any: the parameters of a definition, checked here
function borderOf(p: any, name: string, outer: Pose, z: [number, number]): CircuitBorder {
  const curved = p.type === 'curve-border', w = p.widthMm;
  need(finite(w, 10000) && w > 0);
  if (curved) need(finite(p.innerRadiusMm, 10000) && p.innerRadiusMm > 0 && finite(p.angleDeg, 360) && p.angleDeg > 0);
  else need(finite(p.lengthMm, 10000) && p.lengthMm > 0);
  const inner = p.side === 'inner', radius = curved ? p.innerRadiusMm + (inner ? w : 0) : 0;
  const length = curved ? radius * rad(p.angleDeg) : p.lengthMm, steps = Math.max(8, Math.min(400, Math.ceil(length / 2)));
  const narrow = finite(p.narrowMm, 10000) && p.narrowMm > 0 ? Math.min(w, p.narrowMm) : 0;
  const tapers = !curved && ['in', 'out'].includes(p.taper);
  const at = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  // As wide as Circuit draws it: a quarter of a sine wave from its narrow end.
  const width = at.map((t) => (tapers ? narrow + (w - narrow) * Math.sin((Math.PI / 2) * (p.taper === 'in' ? t : 1 - t)) : w));
  // Its place in the piece's own coordinates, Y-up: v from the edge at the road, outwards.
  const point = (t: number, v: number): Vec2 => {
    if (!curved) return place(outer, [t * length, inner ? v - w : -v]);
    const r = radius + (inner ? -v : v), a = t * rad(p.angleDeg);
    return place(outer, [r * Math.sin(a), r * Math.cos(a)]);
  };
  return {
    name, width, z, step: length / steps,
    edge: at.map((t) => point(t, 0)), far: at.map((t) => point(t, w)),
    tips: [tapers && !narrow && p.taper === 'in' ? length : 0, tapers && !narrow && p.taper === 'out' ? length : 0],
  };
}

// any: the routed profile of a piece, checked by routedProfile()
function routedWidth(s: any) {
  const { channel } = routedProfile(s), spread = (s.laneCount - 1) * s.laneSpacingMm;
  if (s.constructionMode === 'table') return roadWidthFor(spread, s.laneCount, channel);
  need(finite(s.innerClearanceMm, 5000) && finite(s.outerClearanceMm, 5000));
  return Math.max(spread + 2 * Math.min(s.innerClearanceMm, s.outerClearanceMm), spread + channel + 4);
}

/** Track settings to build Circuit's pieces with: the standard set's, with the guide of a routed board. */
// any: the parameters of a definition, checked by routedProfile()
function baseFor(p: any, notes: Set<string>): TrackParams {
  const lanes = p.routed?.laneCount ?? p.laneOffsetsMm?.length ?? p.laneCount ?? p.roads?.[0]?.laneCount ?? p.roads?.[0]?.laneOffsetsMm?.length;
  const base = structuredClone(starterPack(lanes === 1 ? 1 : 2).pieces[0].track.params);
  if (!p.routed) return base;
  const { widths } = routedProfile(p.routed);
  const { slotDepth, braidDepth, ...across } = widths;
  Object.assign(base, across);
  if (slotDepth > 0 && slotDepth + base.wall <= base.height) base.slotDepth = slotDepth;
  else notes.add('Circuit’s ' + slotDepth + ' mm slot depth does not fit a ' + base.height + ' mm track, so the slots are ' + base.slotDepth + ' mm deep.');
  if (braidDepth < base.deck) base.braidDepth = braidDepth;
  return base;
}

// any: a file of format slotforge.layout, checked here
function readPieces(data: any, definitions: Map<string, any>): CircuitPieces {
  const sources: CircuitPieces['sources'] = [], keys = new Map<string, number>();
  const placements: (CircuitPlacement & { level: boolean })[] = [], borders: CircuitBorder[] = [];
  // The roads a border can lie along: straights and corners, before they get a recipe of their own.
  const roads: { name: string; params: TrackParams; plain?: TrackParams; pose: Pose; h: [number, number]; at: number }[] = [];
  const skipped = new Map<string, number>(), notes = new Set<string>();
  const sourceFor = (name: string, track: LibraryTrack, more: Partial<CircuitSource> = {}) => {
    const key = JSON.stringify([name, track, more]);
    if (!keys.has(key)) keys.set(key, sources.push({ name, track, ...more }) - 1);
    return keys.get(key)!;
  };
  for (const piece of data.pieces) {
    const def = definitions.get(piece?.definitionId);
    need(def && finite(piece.x) && finite(piece.y) && finite(piece.angle));
    const p = def.parameters, name = String(def.name || 'Track piece').slice(0, 100);
    const outer: Pose = { x: piece.x, y: -piece.y, a: -rad(piece.angle), flip: Boolean(piece.flip) };
    const e = piece.elevation;
    need(e === undefined || (finite(e?.startMm, 5000) && finite(e.endMm, 5000)));
    const z = (f: number) => (e ? e.startMm + (e.endMm - e.startMm) * f : 0);
    if (p?.type === 'routed-spline') {
      const c = p.controlPointsMm;
      need(Array.isArray(c) && c.length === 4 && c.every((q: unknown) => Array.isArray(q) && q.length === 2 && q.every((v) => finite(v, 20000))));
      const params: TrackParams = { ...baseFor(p, notes), kind: 'import', width: r4(routedWidth(p.routed)), lanes: p.routed.laneCount, laneSpacing: p.routed.laneSpacingMm };
      const squeeze = p.squeeze;
      if (squeeze?.shape === 'apex' && squeeze.anchorLane === 'centre' && finite(squeeze.spacingMm, 300))
        params.laneAdjustment = { version: 1, mode: squeeze.spacingMm > params.laneSpacing ? 'spread' : 'squeeze', anchor: 'centre', spacingMm: squeeze.spacingMm };
      else if (squeeze) notes.add('“' + name + '” changes its lane spacing in a way the Planner has no match for. Here its lanes keep one spacing.');
      const controlPoints = c.map(([x, y]: number[]): Vec2 => [r4(x - c[0][0]), r4(c[0][1] - y)]);
      placements.push({
        source: sourceFor(name, { params, custom: { shape: 'flowing', version: 1, controlPoints }, sourceName: name }),
        pose: within(outer, { x: c[0][0], y: -c[0][1], a: 0, flip: false }), h: [z(0), z(1)], level: z(0) === z(1),
      });
      continue;
    }
    if (p?.type === 'straight-border' || p?.type === 'curve-border') {
      borders.push(borderOf(p, name, outer, [z(0), z(1)]));
      continue;
    }
    const runs = runsOf(p, name, notes);
    if (!runs) {
      skipped.set(name, (skipped.get(name) ?? 0) + 1);
      continue;
    }
    const base = baseFor(p, notes);
    for (const run of runs) {
      const made = recipeOf(run, base);
      if (!made) {
        skipped.set(name, (skipped.get(name) ?? 0) + 1);
        continue;
      }
      const { params, pose: own } = made, pose = within(outer, own);
      const a = p.laneAdjustment;
      if (a && !params.slotPosition) params.laneAdjustment = { version: 1, mode: a.mode, anchor: a.anchor, spacingMm: a.spacingMm };
      // A plain straight is its own mirror image, so it needs no mirrored print.
      if (params.kind === 'straight' && !params.slotPosition) {
        if (pose.flip && params.special?.type === 'diamond') params.special.crossingAngle = 180 - params.special.crossingAngle!;
        pose.flip = false;
      }
      const h: [number, number] = [z(run.from), z(run.to)];
      if (params.special?.type === 'diamond') {
        placements.push({ source: sourceFor(name, { params, sourceName: name }), pose, h, level: h[0] === h[1] });
        continue;
      }
      const plain = params.special && { ...params, special: undefined };
      if (plain) delete plain.special;
      roads.push({ name, params, ...(plain && { plain }), pose, h, at: placements.length });
      placements.push({ source: -1, pose, h, level: h[0] === h[1] });
    }
  }
  const along = bordersAlong(borders, roads);
  for (const note of along.notes) notes.add(note);
  for (const { name } of along.left) skipped.set(name, (skipped.get(name) ?? 0) + 1);
  roads.forEach(({ name, params, plain, at }, i) => {
    const track = (p: TrackParams): LibraryTrack => ({ params: p, sourceName: name });
    const own = along.roads[i], instead: CircuitInstead[] = [];
    if (own) {
      const { borderEnds, ...whole } = own.params;
      const wide = { ...params, ...own.params };
      if (borderEnds) instead.push({ track: track({ ...params, ...whole }), borders: own.mark, without: 'its borders run on to the end of the piece' });
      instead.push({ track: track(params), without: 'it has no borders' });
      if (plain) instead.push({ track: track(plain), without: 'it is plain road, without the crossover' });
      placements[at].source = sourceFor(name, track(wide), { borders: own.mark, instead });
    } else placements[at].source = sourceFor(name, track(params), plain ? { instead: [{ track: track(plain), without: 'it is plain road, without the crossover' }] } : {});
  });
  settleHeights(placements, sources, notes);
  return {
    sources,
    placements: placements.map(({ source, pose, h }) => ({ source, pose, h })),
    skipped: [...skipped].map(([name, count]) => ({ name, count })),
    notes: [...notes],
  };
}

// Circuit's heights as lifts above the table, the lowest road on it. The
// Planner tilts straights only; where it could not follow, all lies flat.
function settleHeights(placements: (CircuitPlacement & { level: boolean })[], sources: CircuitPieces['sources'], notes: Set<string>) {
  if (!placements.some((p) => p.h.some(Boolean))) return;
  const low = Math.min(...placements.flatMap((p) => p.h));
  for (const p of placements) p.h = p.h.map((v) => r4(v - low)) as [number, number];
  const fits = placements.every(({ h, level, source }) => {
    const p = sources[source].track.params;
    if (Math.max(...h) > 500) return false;
    if (level) return true;
    return p.kind === 'straight' && p.slotDepth * Math.hypot(1, (h[1] - h[0]) / p.length) < p.height;
  });
  if (fits) return;
  for (const p of placements) p.h = [0, 0];
  notes.add('This track climbs in a bend, climbs too steeply or rises above 500 mm, which the Planner cannot follow. It lies flat here: set the lifts of its bridges in the Planner.');
}

/** Reads Circuit's track file. Throws with a message for the user where it cannot. */
// any: a parsed JSON file, checked here
export function readCircuitFile(data: any): CircuitFile {
  need(isCircuitFile(data) && data.version === 1, 'This track file comes from another version of Circuit. Export it again from the latest Circuit.');
  need(Array.isArray(data.pieces) && Array.isArray(data.definitions));
  need(data.pieces.length, 'This Circuit file has no track in it.');
  need(data.pieces.length <= MAX_PIECES && data.definitions.length <= MAX_PIECES, 'This Circuit file has more than 2,000 pieces.');
  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim().slice(0, 100) : 'Circuit track';
  const definitions = new Map<string, any>(data.definitions.map((d: any) => [d?.id, d]));
  const free = data.pieces.map((p: any) => definitions.get(p?.definitionId)).find((d: any) => d?.parameters?.type === 'freeform');
  if (free) return { kind: 'freeform', title, ...readFreeform(free.parameters) };
  const pieces = readPieces(data, definitions);
  need(pieces.placements.length, 'None of the pieces in this Circuit file has a match in Foundry: ' + skippedText(pieces.skipped) + '.');
  return { kind: 'pieces', title, pieces };
}

/** “Crossing (2), Pit entry”: the pieces left out, the first few by name. */
export function skippedText(skipped: readonly CircuitSkipped[]) {
  const named = skipped.slice(0, 6).map((s) => s.name + (s.count > 1 ? ' (' + s.count + ')' : ''));
  const rest = skipped.slice(6).reduce((n, s) => n + s.count, 0);
  return named.join(', ') + (rest ? ' and ' + plural(rest, 'more piece') : '');
}
