// Room inside a box building, and in its walls, for what the extras put there:
// a place for a device or for cars, a hole for a cable, air slots. What is in
// the way is named, with the nearest place that is free.
import type { WallHole } from './wall-holes.ts';

export type Plan = readonly [number, number, number, number];
export interface Thing { name: string; box: readonly number[] }
const mm = (v: number) => String(Math.round(v * 10) / 10);
const meets = (a: readonly number[], b: readonly number[], by = 0) => a[0] < b[2] + by && b[0] < a[2] + by && a[1] < b[3] + by && b[1] < a[3] + by;
const E = 0.011;

/** Refuses a place on a floor that is not inside the walls or stands on something. `room`: between the walls; `outside`: the walls and their clearance, both sides together; `smaller`: what to do where it does not fit at all. */
export function checkPlace(name: string, box: Plan, room: Plan, things: readonly Thing[], outside: number, smaller: string) {
  const w = box[2] - box[0], d = box[3] - box[1], W = room[2] - room[0], D = room[3] - room[1];
  if (w > W + E || d > D + E)
    throw Error(name + ': this takes ' + mm(w) + ' × ' + mm(d) + ' mm inside, and there is ' + mm(W) + ' × ' + mm(D) + ': make the building at least ' + mm(Math.ceil((Math.max(w, W) + outside) * 10) / 10) + ' mm wide and ' + mm(Math.ceil((Math.max(d, D) + outside) * 10) / 10) + ' mm deep there, or ' + smaller + '.');
  const inside = box[0] > room[0] - E && box[1] > room[1] - E && box[2] < room[2] + E && box[3] < room[3] + E, hit = things.find((t) => meets(box, t.box));
  if (inside && !hit) return;
  // The nearest place that is free, a millimetre at a time and hard against the walls.
  const x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2, along = (lo: number, hi: number, of: number) => [...new Set([lo, hi, Math.min(hi, Math.max(lo, of)), ...Array.from({ length: Math.max(0, Math.floor(hi) - Math.ceil(lo) + 1) }, (_, i) => Math.ceil(lo) + i)])];
  const xs = along(room[0] + w / 2, room[2] - w / 2, x), ys = along(room[1] + d / 2, room[3] - d / 2, y);
  let best: { x: number; y: number; far: number } | null = null;
  for (const px of xs) for (const py of ys) {
    const far = Math.hypot(px - x, py - y);
    if (best && far >= best.far) continue;
    // To a tenth, as it is said and set.
    const [qx, qy] = [Math.round(px * 10) / 10, Math.round(py * 10) / 10], q = [qx - w / 2, qy - d / 2, qx + w / 2, qy + d / 2];
    if (q[0] > room[0] - E && q[1] > room[1] - E && q[2] < room[2] + E && q[3] < room[3] + E && !things.some((t) => meets(q, t.box))) best = { x: qx, y: qy, far };
  }
  const why = name + (hit ? ': this would stand on ' + hit.name : ': this reaches into the walls');
  if (best) throw Error(why + '. Put its middle at ' + mm(best.x) + ' mm from the left and ' + mm(best.y) + ' mm from the front' + (hit ? ', or move what is there.' : '.'));
  throw Error(why + ', and nowhere else on this floor is free: ' + smaller + ', or take ' + (hit ? hit.name : 'something out') + ' away.');
}

/** Refuses a hole in a wall that is not all in it or meets something there. `long`, `high`: the wall; `end`, `top`: how far it keeps from its ends and from the ceiling; `things`: what is on the wall or stands against it inside. */
export function checkHole(name: string, o: Pick<WallHole, 'wall' | 'at' | 'width' | 'height' | 'sill' | 'edge'>, wall: { long: number; high: number; end: number; top: number; foot: number; gap: number }, things: readonly Thing[]) {
  const half = o.width / 2 + o.edge, most = wall.high - wall.top - o.height - o.edge;
  if (o.sill < wall.foot + o.edge - E) throw Error(name + ': this reaches into the floor. Put it at least ' + mm(Math.ceil((wall.foot + o.edge - o.sill) * 10) / 10) + ' mm higher.');
  if (o.sill > most + E) throw Error(name + (most < wall.foot + o.edge ? ': this is too high for the wall, at most ' + mm(Math.max(0, wall.high - wall.top - 2 * o.edge - wall.foot)) + ' mm.' : ': this reaches too high in the wall. Put it at least ' + mm(Math.ceil((o.sill - most) * 10) / 10) + ' mm lower.'));
  const lo = wall.end + half, hi = wall.long - wall.end - half;
  if (hi < lo - E) throw Error(name + ': this is too wide for the ' + o.wall + ' wall, at most ' + mm(Math.max(0, wall.long - 2 * wall.end - 2 * o.edge)) + ' mm.');
  const at = (u: number) => [u - half, o.sill - o.edge, u + half, o.sill + o.height + o.edge], hitAt = (u: number) => things.find((t) => meets(at(u), t.box, wall.gap)), hit = hitAt(o.at), inside = o.at > lo - E && o.at < hi + E;
  if (inside && !hit) return;
  const free = [Math.ceil(lo * 10) / 10, Math.floor(hi * 10) / 10, ...Array.from({ length: Math.max(0, Math.floor((hi - lo) * 2)) }, (_, i) => Math.ceil(lo * 2) / 2 + i / 2)].filter((u) => u > lo - E && u < hi + E && !hitAt(u)).sort((p, q) => Math.abs(p - o.at) - Math.abs(q - o.at))[0];
  const why = name + (hit ? ': this runs into ' + hit.name : ': this reaches into a corner of the ' + o.wall + ' wall');
  throw Error(why + (free === undefined ? '. There is no room for it along the ' + o.wall + ' wall at this height. Make it smaller, choose another wall, or move what is there.' : '. Put its middle at ' + mm(free) + ' mm from the left end' + (hit ? ', or move what is there.' : '.')));
}
