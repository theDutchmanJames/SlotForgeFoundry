// A wall or a grandstand bent to the corner beside it: the bend is found in
// the outlines of the track, across all the pieces it is made of, and the
// building takes its radius, its angle and its place from it.
import { validateBuilding } from './geometry/building.ts';
import { GRANDSTAND_LIMITS, STAND } from './geometry/grandstand.ts';
import type { Grandstand } from './geometry/grandstand.ts';
import { FREE_WALL_LIMITS, outOf, type FreeWall } from './geometry/free-wall.ts';
import { withBuilding, type Thickness } from './geometry/thickness.ts';
import { GAP, overlap, shapeOf, toPlan, type AnyBuilding, type BuildingPose, type PlacedBuilding } from './planner-buildings.ts';
import type { Ring, Vec2 } from './types.ts';

/** An edge of the track that runs round a circle. */
export interface TrackBend {
  centre: Vec2;
  radius: number;
  /** Where it begins and ends round its centre, in radians; to is the larger. */
  from: number;
  to: number;
  /** Whether the track lies inside this edge, so what stands beside it is outside the bend. */
  outside: boolean;
}
interface Edge {
  a: readonly number[];
  b: readonly number[];
  /** Square to it, away from the track. */
  n: Vec2;
}
const TAU = 2 * Math.PI;
const signedArea = (loop: Ring) => loop.reduce((s, [x, y], i) => s + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * y, 0) / 2;
/** The edges of an outline, points on top of each other left out. */
function edgesOf(loop: Ring): Edge[] {
  const pts = loop.filter((p, i) => Math.hypot(p[0] - loop[(i + 1) % loop.length][0], p[1] - loop[(i + 1) % loop.length][1]) > 1e-3);
  if (pts.length < 3) return [];
  const way = signedArea(pts) > 0 ? 1 : -1;
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, n: [(way * (b[1] - a[1])) / l, (-way * (b[0] - a[0])) / l] };
  });
}
/** The circle nearest to points on it (least squares), or null when they lie on a line. */
function circleThrough(pts: readonly (readonly number[])[]): { centre: Vec2; radius: number } | null {
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length,
    my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  let uu = 0, uv = 0, vv = 0, ur = 0, vr = 0, rr = 0;
  for (const p of pts) {
    const u = p[0] - mx, v = p[1] - my, q = u * u + v * v;
    uu += u * u; uv += u * v; vv += v * v; ur += u * q; vr += v * q; rr += q;
  }
  const det = uu * vv - uv * uv;
  if (det < 1e-9 * (uu + vv) ** 2) return null;
  const cx = (ur * vv - vr * uv) / det / 2,
    cy = (vr * uu - ur * uv) / det / 2;
  return { centre: [mx + cx, my + cy], radius: Math.sqrt(cx * cx + cy * cy + rr / pts.length) };
}
const turnOf = (e: Edge, f: Edge) => Math.abs(Math.atan2(e.n[0] * f.n[1] - e.n[1] * f.n[0], e.n[0] * f.n[0] + e.n[1] * f.n[1]));

/**
 * The bend nearest a point beside the track, no further than reach from it:
 * the circle its edge runs round and how far it goes, over every piece that
 * carries on round the same circle. Null when there is none. Of a point on
 * the track itself only the nearest edge counts, whichever side it is on (either).
 */
export function bendBeside(at: readonly number[], loops: readonly Ring[], reach: number, either = false): TrackBend | null {
  const all: Edge[] = [],
    near: { d: number; run: Edge[]; i: number }[] = [];
  for (const loop of loops) {
    const run = edgesOf(loop);
    run.forEach((e, i) => {
      all.push(e);
      const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1];
      const t = Math.max(0, Math.min(1, ((at[0] - e.a[0]) * dx + (at[1] - e.a[1]) * dy) / (dx * dx + dy * dy)));
      const px = at[0] - e.a[0] - t * dx, py = at[1] - e.a[1] - t * dy, d = Math.hypot(px, py);
      // The side of the track the point is on; an edge facing away is behind the track.
      if (d <= reach && (either || d < 0.5 || px * e.n[0] + py * e.n[1] > -0.01 * d)) near.push({ d, run, i });
    });
  }
  near.sort((p, q) => p.d - q.d);
  for (const { run, i } of near) {
    const m = run.length;
    // Three edges one after another, this one among them, turning little by little on one circle.
    for (const back of [1, 0, 2]) {
      if (m < 4) break;
      const three = [0, 1, 2].map((k) => run[(i - back + k + m) % m]);
      const turns = [turnOf(three[0], three[1]), turnOf(three[1], three[2])];
      if (turns.some((t) => t < 1e-4 || t > 0.4)) continue;
      const pts = [three[0].a, ...three.map((e) => e.b)];
      let circle = circleThrough(pts);
      if (!circle || circle.radius > 5000 || pts.some((p) => Math.abs(Math.hypot(p[0] - circle!.centre[0], p[1] - circle!.centre[1]) - circle!.radius) > 0.03)) continue;
      const side = (e: Edge, c: Vec2) => (e.a[0] + e.b[0]) / 2 * e.n[0] + ((e.a[1] + e.b[1]) / 2) * e.n[1] - c[0] * e.n[0] - c[1] * e.n[1] > 0;
      const outside = side(run[i], circle.centre);
      if (three.some((e) => side(e, circle!.centre) !== outside)) continue;
      const on = (e: Edge, off: number) =>
        [e.a, e.b].every((p) => Math.abs(Math.hypot(p[0] - circle!.centre[0], p[1] - circle!.centre[1]) - circle!.radius) < off) &&
        side(e, circle!.centre) === outside && Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) < 0.5 * circle!.radius;
      // The circle again through all that lies on it: a short run of short edges places it only roughly.
      const stretch = (off: number) => reached(all.filter((e) => on(e, off)), run[i], circle!);
      let got = stretch(0.4);
      if (!got) continue;
      circle = circleThrough(got.edges.flatMap((e) => [e.a, e.b])) ?? circle;
      got = stretch(0.08) ?? got;
      return { ...circle, from: got.from, to: got.to, outside };
    }
  }
  return null;
}
/** How far the edges on a circle go on from one of them without a break, and which they are. */
function reached(edges: Edge[], seed: Edge, { centre, radius }: { centre: Vec2; radius: number }) {
  const angle = (p: readonly number[]) => Math.atan2(p[1] - centre[1], p[0] - centre[0]);
  // Pieces stand a joint's width apart at most.
  const gap = Math.min(0.2, 4 / radius);
  const start = angle([(seed.a[0] + seed.b[0]) / 2, (seed.a[1] + seed.b[1]) / 2]);
  const spans = edges.map((e) => {
    const mid = angle([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]),
      half = Math.asin(Math.min(1, Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / 2 / radius));
    return { e, up: (((mid - start) % TAU) + TAU) % TAU, half };
  });
  if (!spans.length) return null;
  const used = new Set<Edge>();
  // Upwards from the seed, then downwards, each as far as it is unbroken.
  const walk = (dir: 1 | -1) => {
    let end = 0;
    for (const s of spans.map((q) => ({ e: q.e, half: q.half, mid: dir > 0 ? q.up : (TAU - q.up) % TAU })).sort((p, q) => p.mid - q.mid)) {
      if (s.mid - s.half > end + gap) break;
      end = Math.max(end, s.mid + s.half);
      used.add(s.e);
    }
    return Math.min(end, TAU);
  };
  const to = start + walk(1),
    from = start - walk(-1);
  return { from: to - from > TAU ? to - TAU : from, to, edges: [...used] };
}

/** Whether a building can take the shape of a bend: a single run of wall, or a grandstand. */
export const canBend = (b: AnyBuilding) => b.kind === 'grandstand' || (b.kind === 'freewall' && ['straight', 'curve'].includes((b as unknown as FreeWall).plan));

/**
 * The building bent to the bend beside its front and stood along it: all of
 * the bend, or as many degrees of it as asked for, about where it stands.
 * What it cannot be bent with (a staircase, a corner), and a bend that is
 * not there, throw an error that says so.
 */
export function fitBend(entry: PlacedBuilding, loops: readonly Ring[], reach: number, degrees: number | null = null) {
  return withBuilding(entry.building as { thickness?: Thickness }, () => fitBendAs(entry, loops, reach, degrees));
}
function fitBendAs(entry: PlacedBuilding, loops: readonly Ring[], reach: number, degrees: number | null): { building: AnyBuilding; pose: BuildingPose; radius: number; angle: number; whole: boolean; clear: boolean } {
  const b = entry.building;
  if (!canBend(b)) throw Error('Only a straight or a curved wall and a grandstand can follow a bend.');
  const wall = b.kind === 'freewall';
  const shape = shapeOf(b),
    front = toPlan(entry, shape.front!.p); // only a gantry has none
  // Dropped with its front on the track, it is its middle that tells which side it is on.
  const bend = bendBeside(front, loops, reach) ?? bendBeside(toPlan(entry, shape.centre), loops, reach) ?? bendBeside(front, loops, reach, true);
  if (!bend) throw Error('There is no bend within ' + reach + ' mm of the front of this building. Drag it next to the bend first.');
  const s = bend.outside ? 1 : -1;
  // What reaches forward of its front: a pillar's cap, or a canopy.
  const ahead = wall ? outOf(b as unknown as FreeWall) : (b as Grandstand).roof === 'canopy' ? STAND.reach : 0;
  const longest = wall ? FREE_WALL_LIMITS.length[1] : GRANDSTAND_LIMITS.length[1];
  const least = wall ? 5 : 10;
  let first: ReturnType<typeof stood> | null = null;
  // The gap is measured to the track's edge as it is drawn, in short straight lines: a little more where that takes it.
  for (let extra = 0; extra <= 3; extra += 0.5) {
    const made = stood(extra);
    if (made.clear) return made;
    first ??= made;
  }
  return first!;

  function stood(extra: number) {
    const { centre, from, to, radius: edge } = bend!;
    const radius = Math.round((edge + s * (GAP + extra + ahead)) * 100) / 100;
    if (radius < 1) throw Error('This bend is too tight to stand inside it.');
    const span = ((to - from) * 180) / Math.PI,
      most = Math.min(180, span, (longest / radius) * (180 / Math.PI));
    if (most < least) throw Error(span < least ? 'This bend turns only ' + Math.round(span * 10) / 10 + '°: too little to bend a building to.' : 'This bend is too wide for a building this long.');
    if (degrees !== null && !(degrees >= least && degrees <= 180)) throw Error('Cover between ' + least + ' and 180° of the bend, or leave it empty for all of it.');
    const angle = Math.floor(Math.min(most, degrees ?? 180) * 10 + 1e-6) / 10,
      half = (angle * Math.PI) / 360;
    // About where it stands, but no further than the bend goes.
    let mid = Math.atan2(front[1] - centre[1], front[0] - centre[0]);
    while (mid < (from + to) / 2 - Math.PI) mid += TAU;
    while (mid > (from + to) / 2 + Math.PI) mid -= TAU;
    mid = from + half > to - half ? (from + to) / 2 : Math.max(from + half, Math.min(to - half, mid));
    const building = validateBuilding(
      wall ? { ...b, plan: 'curve', radius, angle, bend: s > 0 ? 'in' : 'out' } : { ...b, curve: { radius, angle, facing: s > 0 ? 'in' : 'out' } },
    );
    const shape = shapeOf(building),
      curve = shape.curve!; // it was just bent
    // Turned so its middle points the way of the bend's, its curve round the same centre.
    const a = mid - Math.atan2(curve.dir[1], curve.dir[0]),
      u = curve.centre[0] - shape.centre[0],
      v = curve.centre[1] - shape.centre[1];
    const pose = { x: centre[0] - (Math.cos(a) * u - Math.sin(a) * v), y: centre[1] - (Math.sin(a) * u + Math.cos(a) * v), a };
    return { building, pose, radius, angle, whole: angle > span - 0.2, clear: overlap({ building, pose }, loops) < 0.5 };
  }
}
