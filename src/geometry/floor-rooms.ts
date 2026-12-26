// The rooms of a storey of a box building, on the plan: what its dividing
// walls and partitions part from each other. Each room can have a floor
// texture of its own. Rooms are numbered from the front, then from the left.
import { detailScale } from './thickness.ts';
import type { Vec2 } from '../types.ts';

/** A rectangle on the plan: [x0, y0, x1, y1]. */
export type PlanRect = readonly [number, number, number, number];
export interface FloorRoom {
  /** Its number, from 1. */
  n: number;
  /** The rectangles it is made of, side by side. */
  rects: PlanRect[];
  /** A place well inside it: for its number on a plan. */
  at: Vec2;
}
/** A gap this small at the end of a partition is no way through, mm at 1:32: a building has the same rooms at every scale. */
const JOINS = 3;
/** Less floor than this is a gap beside a wall, not a room, mm² at 1:32. */
const LEAST_ROOM = 60;

/** The rooms inside a storey's walls, and what stands between them (`walls`: walls and partitions as thick as they are). One room when nothing parts it. */
export function roomsWithin(inside: PlanRect, walls: readonly PlanRect[]): FloorRoom[] {
  const [X0, Y0, X1, Y1] = inside;
  if (!(X1 > X0 && Y1 > Y0)) return [];
  const k = detailScale(), joins = JOINS * k;
  // An end close to another wall reaches it.
  const reach = (r: PlanRect): PlanRect => (r[2] - r[0] > r[3] - r[1] ? [r[0] - joins, r[1], r[2] + joins, r[3]] : [r[0], r[1] - joins, r[2], r[3] + joins]);
  // Only as far as there is a wall: past its end in the open a partition stays as long as it is.
  const touches = (a: PlanRect, b: PlanRect) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
  const rims: PlanRect[] = [[X0 - 9, Y0 - 9, X0, Y1 + 9], [X1, Y0 - 9, X1 + 9, Y1 + 9], [X0 - 9, Y0 - 9, X1 + 9, Y0], [X0 - 9, Y1, X1 + 9, Y1 + 9]];
  const solid = walls.map((w, i): PlanRect => {
    const far = reach(w),
      others = [...rims, ...walls.filter((_, j) => j !== i)],
      long = w[2] - w[0] > w[3] - w[1];
    const ends: [PlanRect, PlanRect] = long ? [[far[0], w[1], w[0], w[3]], [w[2], w[1], far[2], w[3]]] : [[w[0], far[1], w[2], w[1]], [w[0], w[3], w[2], far[3]]];
    const [a, b] = ends.map((e) => others.some((o) => touches(e, o)));
    return long ? [a ? far[0] : w[0], w[1], b ? far[2] : w[2], w[3]] : [w[0], a ? far[1] : w[1], w[2], b ? far[3] : w[3]];
  });
  const lines = (lo: number, hi: number, at: readonly number[]) => [...new Set([lo, hi, ...at.filter((v) => v > lo && v < hi)])].sort((p, q) => p - q);
  const xs = lines(X0, X1, solid.flatMap((r) => [r[0], r[2]])),
    ys = lines(Y0, Y1, solid.flatMap((r) => [r[1], r[3]]));
  const nx = xs.length - 1,
    ny = ys.length - 1;
  const free = (i: number, j: number) => {
    const x = (xs[i] + xs[i + 1]) / 2,
      y = (ys[j] + ys[j + 1]) / 2;
    return !solid.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
  };
  const seen = new Set<number>(),
    rooms: Omit<FloorRoom, 'n'>[] = [];
  for (let start = 0; start < nx * ny; start++) {
    if (seen.has(start) || !free(start % nx, Math.floor(start / nx))) continue;
    const cells: PlanRect[] = [],
      queue = [start];
    seen.add(start);
    for (let k = queue.pop(); k !== undefined; k = queue.pop()) {
      const i = k % nx,
        j = Math.floor(k / nx);
      cells.push([xs[i], ys[j], xs[i + 1], ys[j + 1]]);
      for (const [p, q] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]])
        if (p >= 0 && p < nx && q >= 0 && q < ny && !seen.has(q * nx + p) && free(p, q)) {
          seen.add(q * nx + p);
          queue.push(q * nx + p);
        }
    }
    const size = ([a, b, c, d]: PlanRect) => (c - a) * (d - b);
    if (cells.reduce((sum, r) => sum + size(r), 0) < LEAST_ROOM * k * k) continue;
    // In the middle of the room, or of its largest rectangle where the middle is not in it.
    const box = [Math.min(...cells.map((r) => r[0])), Math.min(...cells.map((r) => r[1])), Math.max(...cells.map((r) => r[2])), Math.max(...cells.map((r) => r[3]))];
    const middle: Vec2 = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
    const big = cells.reduce((a, r) => (size(r) > size(a) ? r : a));
    rooms.push({ rects: cells, at: inRects(cells, middle) ? middle : [(big[0] + big[2]) / 2, (big[1] + big[3]) / 2] });
  }
  const first = (r: Omit<FloorRoom, 'n'>, k: 0 | 1) => Math.round(Math.min(...r.rects.map((q) => q[k])));
  rooms.sort((p, q) => first(p, 1) - first(q, 1) || first(p, 0) - first(q, 0));
  return rooms.map((r, i) => ({ n: i + 1, ...r }));
}
const inRects = (rects: readonly PlanRect[], [x, y]: Readonly<Vec2>) => rects.some((r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);

/**
 * The floors of the rooms after a wall between them came, went or moved:
 * as many rooms as before keep theirs by number; otherwise each room takes
 * the floor most of it had. `whole`: the floor of the one room that is left,
 * where that is not the storey's own: it becomes the storey's.
 */
export function floorsMoved(floors: Readonly<Record<string, string>>, before: readonly FloorRoom[], after: readonly FloorRoom[]): { floors: Record<string, string>; whole?: string } {
  if (before.length === after.length) return { floors: { ...floors } };
  const out: Record<string, string> = Object.fromEntries(Object.entries(floors).filter(([k]) => !/^\d+$/.test(k)));
  const shared = (a: FloorRoom, b: FloorRoom) => a.rects.reduce((sum, p) => b.rects.reduce((t, q) => t + Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1])), sum), 0);
  let whole: string | undefined;
  for (const r of after) {
    // The floor of each part of it: '' for the storey's own, as one room parted from none before had.
    const share = new Map<string, number>();
    for (const o of before) {
      const was = (before.length > 1 && floors[o.n]) || '';
      share.set(was, (share.get(was) ?? 0) + shared(r, o));
    }
    const [floor] = [...share].reduce((a, b) => (b[1] > a[1] + 0.01 ? b : a), ['', 0]);
    if (floor && after.length > 1) out[r.n] = floor;
    else if (floor) whole = floor;
  }
  return { floors: out, ...(whole && { whole }) };
}
