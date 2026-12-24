// A building round a bend in short straight sections, set at an angle to each
// other: every part stays flat and straight, so it prints as it does for a
// straight building. Each section is built as if it stood alone, x along its
// front from its middle, y back from its front, z up, and then swung to its
// place; where two sections meet, both are cut along the plane that halves
// the angle between them (a joint).
import { detailScale } from './thickness.ts';
import type { KitPart, PosedPart } from './building.ts';
import type { Manifold, Own, Ring, Vec2, Vec3 } from '../types.ts';

/** A curve as a building keeps it: the radius at its front, its angle in degrees, and whether its front faces the middle of the curve ('in': it stands outside the bend). */
export interface BendCurve {
  radius: number;
  angle: number;
  facing: string;
}
/** Curves at 1:32; at a smaller scale a tighter one too. */
export const CURVE_LIMITS = Object.freeze({ radius: [100, 3000], angle: [10, 180] } as const);
/** A curve as kept, or null for a straight building. What it is of names it in the errors. */
// any: a building's saved curve, checked here
export function checkCurve(c: any, what: string): BendCurve | null {
  if (c === null) return null;
  if (!c || typeof c !== 'object' || Object.keys(c).some((k) => !['radius', 'angle', 'facing'].includes(k))) throw Error('The curve of the ' + what + ' is not readable.');
  const [least, most] = CURVE_LIMITS.radius,
    k = detailScale();
  const lo = Math.ceil(least * Math.min(1, k)),
    hi = Math.floor(most * Math.max(1, k));
  if (!Number.isFinite(c.radius) || c.radius < lo || c.radius > hi) throw Error('The radius must be between ' + lo + ' and ' + hi + ' mm.');
  if (!Number.isFinite(c.angle) || c.angle < CURVE_LIMITS.angle[0] || c.angle > CURVE_LIMITS.angle[1]) throw Error('The angle must be between 10 and 180°.');
  if (!['in', 'out'].includes(c.facing)) throw Error('Choose which way the curved ' + what + ' faces.');
  return { radius: c.radius, angle: c.angle, facing: c.facing };
}
/** Where a bent building stands in its own coordinates: the middle of its front at the origin, facing negative y. */
export const bendPlace = (c: BendCurve): { centre: Vec2; mid: number } => (c.facing === 'in' ? { centre: [0, -c.radius], mid: Math.PI / 2 } : { centre: [0, c.radius], mid: -Math.PI / 2 });
/** How long a curve is along its front. */
export const curveLength = (c: BendCurve) => Math.round(((c.radius * c.angle * Math.PI) / 180) * 10) / 10;

/** Where a section or a joint stands on the plan: the point its own x 0, y 0 comes to, and the way its x runs, in radians. */
interface Place {
  at: Vec2;
  way: number;
}
export type Facets = ReturnType<typeof facets>;

/**
 * The sections of a curve: n of them, from the left end as seen from the
 * front to the right. `mid` is the way from the middle of the curve to the
 * middle of the building, in radians. The front never comes closer to the
 * track than the curve itself: facing in, the middle of each section
 * touches it; facing out, its ends do.
 */
export function facets(c: BendCurve, n: number, { centre, mid }: { centre: Vec2; mid: number }, back = 0) {
  const inward = c.facing === 'in',
    side = inward ? 1 : -1; // whether what lies further back is further from the middle
  const half = (c.angle * Math.PI) / 360 / n,
    tan = Math.tan(half),
    cos = Math.cos(half);
  // From the middle of the curve square to the front of a section.
  const reach = (inward ? c.radius : c.radius * cos) + side * back;
  /** How wide a section is, y back from its front. */
  const width = (y = 0) => 2 * (reach + side * y) * tan;
  /** Its least width between two depths. */
  const least = (y0: number, y1: number) => Math.min(width(y0), width(y1));
  const place = (angle: number, r: number): Place => ({ at: [centre[0] + r * Math.cos(angle), centre[1] + r * Math.sin(angle)], way: angle - side * (Math.PI / 2) });
  const start = mid + side * half * n;
  const section = (k: number) => place(start - side * (2 * k + 1) * half, reach);
  /** The joint left of section j; the last is the right end. Its y runs along the cut. */
  const joint = (j: number) => place(start - side * 2 * j * half, reach / cos);
  const point = (p: Place, [x, y]: Vec2): Vec2 => [p.at[0] + x * Math.cos(p.way) - y * Math.sin(p.way), p.at[1] + x * Math.sin(p.way) + y * Math.cos(p.way)];
  /** A point of a joint; its y counted as the sections' depth, which is longer along the cut. */
  const atJoint = (j: number, x: number, y: number) => point(joint(j), [x, y / cos]);

  const swing = (own: Own, m: Manifold, p: Place, deeper = 1) => {
    const a = Math.cos(p.way),
      b = Math.sin(p.way);
    return own(m.transform([a, b, 0, 0, -b * deeper, a * deeper, 0, 0, 0, 0, 1, 0, p.at[0], p.at[1], 0, 1]));
  };
  /** How a part goes on the plate once swung: laid as it would have been unswung. */
  const swungPose = (part: Omit<PosedPart, 'solid'>, way: number): Omit<PosedPart, 'solid'> => {
    const deg = (way * 180) / Math.PI;
    let out = part.outward;
    if (!out && part.lie) {
      if (part.lie[0]) throw Error('A section’s part cannot lie so.');
      if (!part.lie[1]) return { lie: [0, 0, part.lie[2] - deg], ...(part.flip && { flip: true }) };
      out = [part.lie[1] < 0 ? 1 : -1, 0, 0];
    }
    if (!out) return { lie: [0, 0, -deg], flip: true };
    // Its outer face turned to face the front, then up.
    return { turn: [-90 - deg - (Math.atan2(out[1], out[0]) * 180) / Math.PI, -90] };
  };
  type Piece = Omit<KitPart, 'id' | 'name' | 'role'>;
  const swung = (own: Own, piece: Piece, p: Place, deeper = 1): Piece => {
    const { solid, apart = [0, 0, 0], ...pose } = piece;
    const [x, y, z] = apart as Vec3;
    return { solid: swing(own, solid, p, deeper), ...swungPose(pose, p.way), apart: [x * Math.cos(p.way) - y * Math.sin(p.way), x * Math.sin(p.way) + y * Math.cos(p.way), z] };
  };

  /** The side of a section's left cut that lies in it, t further in, as a plane; and of its right cut. */
  const leftPlane = (t = 0): [Vec3, number] => [[cos, side * Math.sin(half), 0], (-width() / 2 + t) * cos];
  const rightPlane = (t = 0): [Vec3, number] => [[-cos, side * Math.sin(half), 0], (-width() / 2 + t) * cos];
  return {
    n, half, side, inward, reach, width, least, joint, section, atJoint,
    /** A solid of section k, or standing on joint j (as deep as the cut there), on the plan. */
    onSection: (own: Own, m: Manifold, k: number) => swing(own, m, section(k)),
    onJoint: (own: Own, m: Manifold, j: number) => swing(own, m, joint(j), 1 / cos),
    /** A part of section k, or on joint j, with how it prints. */
    sectionPart: (own: Own, piece: Piece, k: number) => swung(own, piece, section(k)),
    jointPart: (own: Own, piece: Piece, j: number) => swung(own, piece, joint(j), 1 / cos),
    /** How a piece prints standing on its left cut. */
    standing: (j: number): Omit<PosedPart, 'solid'> => swungPose({ outward: [1, 0, 0] }, joint(j).way),
    /** How far in from a joint the front lies, t along it into a section: what stands t from the joint is moved by it. */
    dip: (t: number) => -side * t * tan,
    leftPlane, rightPlane,
    /** A solid of a section cut off at both its joints. */
    mitred: (own: Own, m: Manifold) => own(own(m.trimByPlane(...leftPlane())).trimByPlane(...rightPlane())),
    /** Longer than any section between these depths, either side of its middle. */
    beyond: (y0: number, y1: number) => Math.max(width(y0), width(y1)) / 2 + 5,
    /**
     * The outline on the plan from y0 back to y1; with what stands beside
     * its ends: [how far out, from y, to y].
     */
    outline: (y0: number, y1: number, left: Vec3 | null = null, right: Vec3 | null = null, beyondEnd = 0): Ring => {
      const ring: Ring = [];
      if (left) ring.push(atJoint(0, -left[0], left[2]), atJoint(0, -left[0], left[1]), atJoint(0, 0, left[1]));
      for (let j = 0; j <= n; j++) ring.push(atJoint(j, 0, y0));
      if (beyondEnd) ring.push(atJoint(n, beyondEnd, y0));
      if (right) ring.push(atJoint(n, beyondEnd, right[1]), atJoint(n, beyondEnd + right[0], right[1]), atJoint(n, beyondEnd + right[0], right[2]));
      if (beyondEnd) ring.push(atJoint(n, beyondEnd, y1));
      for (let j = n; j >= 0; j--) ring.push(atJoint(j, 0, y1));
      return ring;
    },
  };
}

/**
 * How many sections a curve takes: none turning more than `turn` degrees
 * from the next, none longer than `longest` at its widest (between the
 * front and `deep` behind it).
 */
export function facetCount(c: BendCurve, longest: number, deep: number, turn = 12, least = 1) {
  const widest = c.facing === 'in' ? c.radius + deep : c.radius;
  let n = Math.max(least, Math.ceil(c.angle / turn - 1e-9));
  while (n < 400 && 2 * widest * Math.tan((c.angle * Math.PI) / 360 / n) > longest) n++;
  return n;
}

/** How near an outline comes to the middle of its curve (facing in), or how far from it it reaches (facing out). */
export function nearest(ring: Ring, centre: Vec2, inward: boolean) {
  const from = ring.map(([x, y]) => [x - centre[0], y - centre[1]]);
  if (!inward) return Math.max(...from.map(([x, y]) => Math.hypot(x, y)));
  return Math.min(
    ...from.map(([x, y], i) => {
      const [u, v] = from[(i + 1) % from.length],
        dx = u - x,
        dy = v - y,
        l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, -(x * dx + y * dy) / l)) : 0;
      return Math.hypot(x + t * dx, y + t * dy);
    }),
  );
}
