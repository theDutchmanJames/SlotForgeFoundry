// The two edges of a placed section, and what lies along them on the plan:
// borders and barriers that are not applied yet, and the lines and kerbs,
// which are paint and so have no outline of their own.
import { sourcePartMap, xyOf, type LayoutNode, type PieceDef } from './planner-model.ts';
import type { RoadSide } from './planner-borders.ts';
import type { Vec2 } from './types.ts';

/** What lies along one side of a section. */
export interface SideMarks {
  /** Border width at the ends, and in the middle. */
  border?: [number, number];
  line?: boolean;
  kerb?: boolean;
  /** A barrier, this far out from the edge of the road. */
  barrier?: number;
}
export type Marks = Partial<Record<RoadSide, SideMarks>>;

const nearest = (loop: readonly Vec2[], p: Vec2) => {
  let best = 0,
    least = Infinity;
  loop.forEach((q, i) => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < least) [best, least] = [i, d];
  });
  return best;
};
const area = (loop: readonly Vec2[]) =>
  Math.abs(loop.reduce((sum, [x, y], i) => sum + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * y, 0)) / 2;

/**
 * The left and the right edge of a section's road, from its end A to its end
 * B, as it lies in the layout. Null for a piece with other than two ends.
 */
export function roadEdges(n: Pick<LayoutNode, 'index' | 'pose'>, def: PieceDef): Record<RoadSide, Vec2[]> | null {
  const s = def.sections[n.index],
    parts = sourcePartMap(def);
  if (s.ports.length !== 2) return null;
  const loop = s.parts
    .map((id) => parts.get(id))
    .filter((p) => p?.role === 'road')
    .flatMap((p) => (p!.outline ?? []) as Vec2[][])
    .sort((a, b) => area(b) - area(a))[0];
  if (!loop || loop.length < 4) return null;
  const [a, b] = s.ports.map((p) => [p.edges[0], p.edges.at(-1)!].map((q) => nearest(loop, q as Vec2)));
  if (new Set([...a, ...b]).size < 4) return null;
  // Round the outline from a corner at A to the first corner at B, not over A itself.
  const walk = (from: number, not: number) => {
    for (const step of [1, -1]) {
      const chain = [loop[from]];
      for (let i = (from + step + loop.length) % loop.length; i !== not && i !== from; i = (i + step + loop.length) % loop.length) {
        chain.push(loop[i]);
        if (b.includes(i)) return chain;
      }
    }
    return null;
  };
  const chains = [walk(a[0], a[1]), walk(a[1], a[0])];
  if (!chains[0] || !chains[1]) return null;
  const [one, two] = chains.map((c) => c!.map((p) => xyOf(n.pose, p)));
  // Left is on the left hand going from A to B.
  const ahead = [one[1][0] - one[0][0], one[1][1] - one[0][1]],
    over = [two[0][0] - one[0][0], two[0][1] - one[0][1]];
  return ahead[0] * over[1] - ahead[1] * over[0] > 0 ? { left: two, right: one } : { left: one, right: two };
}

/** An edge moved sideways; out is positive away from the road, by how far along it is, 0 to 1. */
export function beside(edge: readonly Vec2[], side: RoadSide, out: (t: number) => number): Vec2[] {
  const sign = side === 'left' ? 1 : -1;
  return edge.map((p, i) => {
    const q = edge[Math.max(0, i - 1)],
      r = edge[Math.min(edge.length - 1, i + 1)],
      l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1,
      d = sign * out(i / (edge.length - 1));
    return [p[0] - ((r[1] - q[1]) / l) * d, p[1] + ((r[0] - q[0]) / l) * d];
  });
}
const path = (line: readonly Vec2[]) => line.map(([x, y]) => Number(x.toFixed(2)) + ',' + Number((-y).toFixed(2))).join(' ');

/** The drawing of what lies along a section, for the plan. Left and right are seen from A to B. */
export function marksSvg(edges: Record<RoadSide, Vec2[]>, marks: Marks) {
  let svg = '';
  for (const side of ['left', 'right'] as const) {
    const m = marks[side],
      edge = edges[side];
    if (!m) continue;
    if (m.border) {
      const [ends, middle] = m.border;
      const far = beside(edge, side, (t) => ends + (middle - ends) * Math.sin(Math.PI * t));
      svg += '<polygon class="pm-new-border" points="' + path([...edge, ...far.reverse()]) + '"/>';
    }
    if (m.line) svg += '<polyline class="pm-line" points="' + path(beside(edge, side, () => (m.kerb ? -13 : -7))) + '"/>';
    if (m.kerb) {
      const at = path(beside(edge, side, () => -5));
      svg += '<polyline class="pm-kerb" points="' + at + '"/><polyline class="pm-kerb red" points="' + at + '"/>';
    }
    if (m.barrier !== undefined) svg += '<polyline class="pm-new-barrier" points="' + path(beside(edge, side, () => m.barrier!)) + '"/>';
  }
  return svg;
}
