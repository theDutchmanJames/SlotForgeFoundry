// Broken walls of a shaped or a connected building: a hole right through or
// only the outer layer off, along the wall's own bricks, with a heap of what
// fell out, all as a box building has them (wall-breaks.ts). Kept with the
// storey or the section it is in, as its trim strips are. The top of a wall
// does not break here: these buildings always have their roof on.
import { DRAWN, bandTop, cutDepth, patchBoxes, textureOf, type Finish, type TextureSettings } from './building-texture.ts';
import { onShellWall, type ShellOpening, type ShellWall, type Sweep } from './shell-details.ts';
import { DETAIL } from './detail-sizes.ts';
import { taken } from './shell-trim.ts';
import { atScale, detailScale } from './thickness.ts';
import { BREAK_EDGES, BREAK_LIMITS, barePaint, behindJoints, breakOutline, brickTag, clearHeap, materialAt, rubbleHeap, skinDepth, type BreakEdge, type BreakWall } from './wall-breaks.ts';
import type { KitPart } from './building.ts';
import type { Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';

export interface ShellBreak {
  wall: string;
  at: number;
  width: number;
  /** How high it is. */
  depth: number;
  kind: 'hole' | 'skin';
  /** Its foot above the floor. */
  above: number;
  edge: BreakEdge;
  skin: number;
  rubble: number;
  number: number;
}
/** What is broken: a storey or a section, its walls and what else is on them. */
export interface BrokenLevel extends Finish {
  height: number;
  openings: readonly ShellOpening[];
  damage?: readonly ShellBreak[];
}
/** Kept whole: `quoins` at the corners, `drop` under the top (a cornice); `joined`, where other sections stand against a wall, [u0, z0, u1, z1] from the floor. */
export interface BreakRoom {
  wall: number;
  quoins?: boolean;
  drop?: number;
  joined?: (wall: string) => readonly (readonly number[])[];
}
export const SHELL_BREAKS = Object.freeze({ most: 6, least: 1, foot: 2, under: 5, base: 3.3 });
const DEFAULTS = Object.freeze({ kind: 'hole', above: 10, edge: 'bricks', skin: 0, rubble: 0, number: 1 });
const mm = (v: number) => String(Math.round(v * 10) / 10);
const ROUNDED = 0.03; // a size remade for another scale is rounded

/** A wall as a break sees it. */
function brokenWall(s: BrokenLevel, w: ShellWall, floor: number, room: BreakRoom): BreakWall {
  const eave = floor + s.height, gap = 2;
  return {
    wall: w.id, length: w.length, floor, eave, over: eave + 2, thick: room.wall,
    main: textureOf(s, w.id), lower: s.lowerTexture ?? 'none', split: bandTop(s, floor), patches: patchBoxes(s, w.id, w.length, floor, eave),
    side: room.wall + (room.quoins ? DETAIL.quoinLong + 1 : 2), low: SHELL_BREAKS.foot, high: SHELL_BREAKS.under + (room.drop ?? 0),
    clear: [
      ...s.openings.filter((o) => o.wall === w.id).map((o) => { const [a, c, e, f] = taken(o); return [a - gap, floor + c - gap, e + gap, floor + f + gap] as const; }),
      ...(room.joined?.(w.id) ?? []).map(([a, c, e, f]) => [a - room.wall - gap, floor + c, e + room.wall + gap, floor + f + gap] as const),
    ],
  };
}

/** Where nothing of a wall breaks away: its openings and the sections against it, [u0, z0, u1, z1] from the floor. */
export const keptWhole = (s: BrokenLevel, w: ShellWall, room: BreakRoom) => brokenWall(s, w, 0, room).clear;

/** The broken pieces of a storey or a section, checked; none where there are none, so it stays as it was saved. */
// any: the breaks from saved settings, checked here
export function checkShellBreaks(list: any, walls: readonly (ShellWall & { ring?: number })[], s: BrokenLevel, settings: TextureSettings, where: string, room: BreakRoom): ShellBreak[] | undefined {
  if (list === undefined || list === null) return undefined;
  if (!Array.isArray(list) || list.length > SHELL_BREAKS.most) throw Error('Up to ' + SHELL_BREAKS.most + ' broken pieces' + where + '.');
  if (!list.length) return undefined;
  return list.map((input: any, i: number) => {
    const name = 'Broken piece ' + (i + 1) + where;
    if (!input || typeof input !== 'object' || Object.keys(input).some((k) => !['wall', 'at', 'width', 'depth'].includes(k) && !Object.hasOwn(DEFAULTS, k))) throw Error(name + ' has a setting this version does not know.');
    const d = { ...DEFAULTS, ...input }, w = walls.find((q) => q.id === d.wall);
    if (!w) throw Error(name + ' is in a wall the building does not have: choose another wall, or remove it.');
    if (!['hole', 'skin'].includes(d.kind)) throw Error(name + ': choose a hole right through or only the outer layer.');
    if (!BREAK_EDGES.some(([id]) => id === d.edge)) throw Error(name + ': choose an edge along the bricks or a ragged one.');
    if (![d.at, d.width, d.depth, d.above].every(Number.isFinite)) throw Error(name + ' has a place, a width and a height.');
    if (d.width < SHELL_BREAKS.least || d.depth < SHELL_BREAKS.least) throw Error(name + ' is at least ' + SHELL_BREAKS.least + ' mm wide and high.');
    const [n0, n1] = BREAK_LIMITS.number;
    if (!Number.isInteger(d.number) || d.number < n0 || d.number > n1) throw Error(name + ': its pattern is a whole number from ' + n0 + ' to ' + n1 + '.');
    for (const [v, [lo, hi], what] of [[d.skin, BREAK_LIMITS.skin, 'the outer layer comes off round it'], [d.rubble, BREAK_LIMITS.rubble, 'the rubble reaches out']] as const) {
      const top = Math.ceil(hi * detailScale());
      if (!Number.isFinite(v) || v < lo || v > top) throw Error(name + ': ' + what + ' from ' + lo + ' to ' + top + ' mm.');
    }
    const { side } = brokenWall(s, w, 0, room), edge = Math.round(side * 100) / 100;
    if (d.at - d.width / 2 < edge - ROUNDED || d.at + d.width / 2 > w.length - edge + ROUNDED) throw Error(name + ' reaches into a corner: keep it ' + mm(edge) + ' mm from both ends of the ' + mm(w.length) + ' mm wall.');
    if (d.above < 0 || d.above + d.depth > s.height + ROUNDED) throw Error(name + ' is higher than its wall: ' + mm(s.height) + ' mm from the floor at most.');
    if ((d.kind === 'skin' || d.skin > 0) && !skinDepth(room.wall, cutDepth(settings))) throw Error(name + ': walls ' + mm(room.wall) + ' mm thick are too thin to lose only their outer layer.');
    if (d.rubble > 0 && (w.ring ?? 0) > 0) throw Error(name + ' looks out on a courtyard: its rubble has no table to lie on. Set Rubble to 0.');
    return { wall: d.wall, at: d.at, width: d.width, depth: d.depth, kind: d.kind, above: d.above, edge: d.edge, skin: d.skin, rubble: d.rubble, number: d.number };
  });
}

/** A wall with its breaks cut, and the boxes they were cut in: what a cut to the plate leaves loose there is no part. */
export function breakShellWall(wasm: Wasm, own: Own, solid: Manifold, w: ShellWall, floor: number, s: BrokenLevel, settings: TextureSettings, room: BreakRoom, sweep: Sweep): { solid: Manifold; loose: Zone[] } {
  const loose: Zone[] = [], out = 14;
  for (const [i, d] of (s.damage ?? []).entries()) {
    if (d.wall !== w.id) continue;
    const at = brokenWall(s, w, floor, room), { through, skin } = breakOutline(wasm, own, d, at, settings.textureScale);
    if (!through && !skin) throw Error('Broken piece ' + (i + 1) + ' takes nothing out: make it larger, or move it clear of the windows and doors.');
    const cuts: Manifold[] = [], place = (section: NonNullable<typeof through>, n0: number, n1: number) => onShellWall(w, sweep, section, n0, n1);
    if (through) cuts.push(place(through, -room.wall - 1, out));
    if (skin) {
      const { deep, joint } = skinDepth(room.wall, cutDepth(settings))!, paint = barePaint(own, at, d); // checkShellBreaks() refused a wall too thin for it
      cuts.push(paint.face(place(skin, -deep, out)));
      const joints = behindJoints(wasm, own, at, d, skin, settings);
      if (joints) cuts.push(paint.joint(place(joints, -deep - joint, 1)));
    }
    const cutter = cuts.length > 1 ? own(wasm.Manifold.union(cuts)) : cuts[0], { min, max } = cutter.boundingBox();
    const zone: Zone = [min.map((v) => v - 0.5) as Vec3, max.map((v) => v + 0.5) as Vec3];
    loose.push(zone);
    const before = count(solid);
    solid = own(solid.subtract(cutter));
    const bodies = solid.decompose().map(own);
    if (bodies.length > before) {
      const kept = bodies.filter((q) => !inZone(q, zone));
      if (!kept.length || kept.length > before) throw Error('Broken piece ' + (i + 1) + ' breaks its wall in two: move it along the wall, or make it smaller.');
      solid = kept.length > 1 ? own(wasm.Manifold.union(kept)) : kept[0];
    }
  }
  return { solid, loose };
}
type Zone = readonly [Vec3, Vec3];
export const inZone = (solid: Manifold, [lo, hi]: Zone) => {
  const { min, max } = solid.boundingBox();
  return [0, 1, 2].every((k) => min[k] >= lo[k] && max[k] <= hi[k]);
};
const count = (solid: Manifold) => {
  const all = solid.decompose();
  all.forEach((q) => q.delete());
  return all.length;
};

/** A heap to lay: the break it fell from, the wall that was, and that wall at the ground, where it lies. */
export interface ShellHeap {
  id: string;
  name: string;
  d: ShellBreak;
  level: BrokenLevel;
  floor: number;
  wall: ShellWall;
  foot: ShellWall;
}
/** The heaps of a building's levels, numbered through all of them. */
export function shellHeaps(levels: readonly { level: BrokenLevel; floor: number; walls: readonly ShellWall[]; feet: readonly ShellWall[] }[]): ShellHeap[] {
  const list: ShellHeap[] = [];
  for (const { level, floor, walls, feet } of levels)
    for (const d of level.damage ?? []) {
      if (!(d.rubble > 0)) continue;
      const wall = walls.find((w) => w.id === d.wall)!, foot = feet.find((w) => w.id === d.wall)!; // checkShellBreaks() put it on one of them, and each storey has the walls of the ground floor
      list.push({ id: 'rubble-' + (list.length + 1), name: 'Rubble ' + (list.length + 1), d, level, floor, wall, foot });
    }
  return list;
}
/** Where a heap lies: its middle along the wall at the ground, and its size. */
function heapSize({ d, wall, foot }: ShellHeap) {
  const out = d.rubble, width = Math.min(Math.max(d.width * 1.15, out * 1.2), 150 * detailScale(), foot.length);
  // An upper storey may stand out: right under the hole all the same.
  const under = (wall.a[0] - foot.a[0]) * foot.dir[0] + (wall.a[1] - foot.a[1]) * foot.dir[1] + d.at;
  return { out, width, at: Math.min(Math.max(under, width / 2), foot.length - width / 2) };
}
const heapSpot = ({ foot: w }: ShellHeap, at: number, n: number): Vec2 => [w.a[0] + w.dir[0] * at - w.inward[0] * n, w.a[1] + w.dir[1] * at - w.inward[1] * n];
/** The heap's corners on the plan, from just inside the edge of the base. */
export function shellHeapRing(h: ShellHeap): Vec2[] {
  const { out, width, at } = heapSize(h), edge = SHELL_BREAKS.base - 0.4;
  return [[at - width / 2, edge], [at - width / 2, SHELL_BREAKS.base + out], [at + width / 2, SHELL_BREAKS.base + out], [at + width / 2, edge]].map(([u, n]) => heapSpot(h, u, n));
}
/** The heaps as parts, clear of all that stands there. */
export function buildShellHeaps(wasm: Wasm, own: Own, heaps: readonly ShellHeap[], settings: TextureSettings, room: BreakRoom, parts: readonly KitPart[]): KitPart[] {
  return heaps.map((h) => {
    const { d, level, floor, wall, foot, id, name } = h, { out, width, at } = heapSize(h), k = detailScale(),
      high = Math.min(out * 0.5, atScale(22)) * Math.min(1, d.depth / (12 * k)),
      kind = materialAt(brokenWall(level, wall, floor, room), d).kind,
      size = DRAWN[kind === 'block' ? 'block' : 'brick'], f = settings.textureScale / 100;
    let heap = rubbleHeap(wasm, own, { width, out, high: Math.max(2 * k, high), brick: { long: size.length * f, course: Math.min(size.course, 5) * f }, seed: d.number * 3331 + Math.round(d.at) });
    // Its underside carries the texture of the wall it fell from, so the view gives it that wall's colour.
    const under = own(own(wasm.Manifold.cube([width * 4, out * 3 + 1, 1.02])).translate([-width * 2, -1, -1]));
    heap = own(own(heap.subtract(brickTag(own, under, kind))).translate([0, 0, -0.02]));
    const [ox, oy] = heapSpot(h, at, SHELL_BREAKS.base);
    heap = own(heap.transform([-foot.dir[0], -foot.dir[1], 0, 0, -foot.inward[0], -foot.inward[1], 0, 0, 0, 0, 1, 0, ox, oy, 0, 1]));
    const solid = clearHeap(wasm, own, heap, parts);
    if (!solid) throw Error(name + ' has no room at the foot of its wall: move the broken piece, or leave its rubble out.');
    return { id, name, role: 'wall', solid: solid.translate([0, 0, 0]), apart: [-foot.inward[0] * 40, -foot.inward[1] * 40, 0], lie: [0, 0, 0] };
  });
}
