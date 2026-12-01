// Editing a Bezier path: its points, each with a direction and a handle
// before and after it, always in line (see validateBezier in custom-track.js).
import { MAX_BEZIER_POINTS, bezierSegments, type BezierNode, type BezierRecipe } from './custom-track.ts';
import type { Vec2 } from './types.ts';

/** One side of a point: the handle before it or after it. */
type Side = 'before' | 'after';

const r3 = (n: number) => Number(n.toFixed(3));
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid = (a: readonly number[], b: readonly number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
// Degrees in (-180, 180], anticlockwise from +x.
const angleOf = (v: readonly number[]) => {
  const a = r3((Math.atan2(v[1], v[0]) * 180) / Math.PI);
  return a === -180 ? 180 : a || 0;
};
const handle = (n: number) => r3(Math.max(1, n));

/** Where the handle on one side of a point is. */
export function handlePoint(node: BezierNode, side: Side) {
  const a = (node.angle * Math.PI) / 180,
    d = side === 'after' ? node.after : -node.before;
  return [node.at[0] + Math.cos(a) * d, node.at[1] + Math.sin(a) * d];
}

/** A new path: a straight between two points, to draw on from. */
export const newBezier = (): BezierRecipe => ({
  shape: 'bezier',
  version: 1,
  nodes: [
    { at: [0, 0], angle: 0, before: 100, after: 100 },
    { at: [300, 0], angle: 0, before: 100, after: 100 },
  ],
});

/**
 * A closed oval, twice as long as wide, whose centre line is nowhere tighter
 * than `radius`: an ellipse of four points. Its ends are the tightest, at
 * b² / a = the radius (four cubics bend them about 2 % less than that).
 */
export function bezierOval(radius: number): BezierRecipe {
  const b = r3(2 * radius),
    a = r3(4 * radius),
    k = 0.5523;
  const node = (at: Vec2, angle: number, h: number) => ({ at, angle, before: handle(k * h), after: handle(k * h) });
  return {
    shape: 'bezier',
    version: 1,
    closed: true,
    nodes: [node([0, -b], 0, a), node([a, 0], 90, b), node([0, b], 180, a), node([-a, 0], -90, b)],
  };
}

/**
 * Add a point after point i, at q, and return its index. Between two points
 * it runs from the one before towards the one after, so the road stays
 * smooth through it; at the end of an open path it runs on from point i. Each
 * handle reaches a third of the way to the point on its side. Dragging as
 * the user clicks then sets its direction and handles (moveBezierHandle).
 */
export function addBezierPoint(recipe: BezierRecipe, i: number, q: readonly number[]) {
  const { nodes } = recipe;
  if (nodes.length >= MAX_BEZIER_POINTS) return i;
  const from = nodes[i],
    to = recipe.closed || i < nodes.length - 1 ? nodes[(i + 1) % nodes.length] : null;
  if (dist(from.at, q) < 1 || (to && dist(to.at, q) < 1)) return i;
  const v = to ? [to.at[0] - from.at[0], to.at[1] - from.at[1]] : [q[0] - from.at[0], q[1] - from.at[1]];
  // Two points on top of each other give no direction: run on from point i.
  const angle = Math.hypot(...v) < 1 ? from.angle : angleOf(v);
  nodes.splice(i + 1, 0, {
    at: q.map(r3) as Vec2,
    angle,
    before: handle(dist(from.at, q) / 3),
    after: handle((to ? dist(to.at, q) : dist(from.at, q)) / 3),
  });
  return i + 1;
}

/**
 * Insert a point halfway along the curve after point i, keeping the curve's
 * shape: the curve is split in two at its middle. After the last point of an
 * open path, the path goes on straight ahead for 200 mm.
 */
export function insertBezierPoint(recipe: BezierRecipe, i: number) {
  const { nodes } = recipe;
  if (nodes.length >= MAX_BEZIER_POINTS) return i;
  const segments = bezierSegments(recipe);
  if (i >= segments.length) {
    const last = nodes[i];
    const a = (last.angle * Math.PI) / 180;
    nodes.push({ at: [last.at[0] + 200 * Math.cos(a), last.at[1] + 200 * Math.sin(a)].map(r3) as Vec2, angle: last.angle, before: 70, after: 70 });
    return i + 1;
  }
  const [p0, p1, p2, p3] = segments[i];
  const p01 = mid(p0, p1),
    p12 = mid(p1, p2),
    p23 = mid(p2, p3),
    p012 = mid(p01, p12),
    p123 = mid(p12, p23),
    at = mid(p012, p123);
  const next = nodes[(i + 1) % nodes.length];
  nodes[i].after = handle(dist(p0, p01));
  next.before = handle(dist(p23, p3));
  nodes.splice(i + 1, 0, {
    at: at.map(r3) as Vec2,
    angle: angleOf([p123[0] - p012[0], p123[1] - p012[1]]),
    before: handle(dist(p012, at)),
    after: handle(dist(at, p123)),
  });
  return i + 1;
}

/** Drag one handle of a point to q: it turns the point, the other handle keeps its length. */
export function moveBezierHandle(node: BezierNode, side: Side, q: readonly number[]) {
  const v = [q[0] - node.at[0], q[1] - node.at[1]];
  const d = Math.hypot(...v);
  if (d < 1) return;
  node.angle = angleOf(side === 'after' ? v : [-v[0], -v[1]]);
  node[side] = handle(d);
}

/** Remove point i, keeping at least two. Returns the point to select next. */
export function removeBezierPoint(recipe: BezierRecipe, i: number) {
  if (recipe.nodes.length <= 2) return i;
  recipe.nodes.splice(i, 1);
  return Math.min(i, recipe.nodes.length - 1);
}

/** The centre line of a path as an SVG path, for drawing while the road cannot be built. */
export const bezierPathData = (recipe: BezierRecipe) =>
  bezierSegments(recipe)
    .map(([a, b, c, d], i) => (i ? '' : 'M ' + a.join(' ') + ' ') + 'C ' + [b, c, d].map((q) => q.join(' ')).join(', '))
    .join(' ');
