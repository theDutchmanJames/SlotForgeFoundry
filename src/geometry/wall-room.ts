// What a large extra against an outside wall (a loading dock, pipes and ducts)
// needs to know of its building, and how its parts are listed and made. Both
// are drawn against a wall along y = 0: x along it from its left end as you look
// at it, the building behind it at y > 0, z up from the table.
import { kitShapes, type KitShapes } from './kit-shapes.ts';
import type { Grip } from './drop-back.ts';
import type { StairPart, StairPlace } from './steel-stairs.ts';
import type { Mount } from './signs-place.ts';
import type { Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';

export type Side = 'front' | 'left' | 'back' | 'right';
/** [x0, z0, x1, z1] on a wall. */
export type OnWall = readonly [number, number, number, number];
/** The building as its walls see it, more than steel stairs need. */
export interface WallPlace extends StairPlace {
  /** The windows and doors of a storey in a wall, with their frames, sills and lintels, from that storey's left end. */
  holes: (wall: Side, storey: number) => OnWall[];
  /** The underside of the roof, or of its gutter, over a wall: at x along it and up to `out` from it. */
  under: (wall: Side, x: number, out: number) => number;
  /** The top of the roof at the edge over a wall, and whether a gutter hangs there. */
  edge: (wall: Side, x: number) => number;
  gutter: (wall: Side) => boolean;
  /** How far the roof reaches out over a wall. */
  over: (wall: Side) => number;
  /** The steel columns outside a wall: how far out they reach (0: none), and where along the ground floor they stand. */
  columns: (wall: Side) => { deep: number; at: number[]; half: number };
  /** The underside of the roof above the eaves, over a point of the top storey's own plan; the slopes it is made of there. */
  roofAt: (x: number, y: number) => number;
  planes: readonly { dir: Vec2; s0: number; t: number }[];
  panelAt: (x: number, y: number) => { dir: Vec2; s0: number; t: number } | null;
  /** The kerb round an opening in the roof: how wide, and how high over it. */
  light: { frame: number; up: number };
  /** Whether that roof is flat, whether it is flat or simple slopes that something can sit over, and whether a railing runs round it. */
  flat: boolean;
  plain: boolean;
  rail: boolean;
  /** How far anything stands out from the walls, bases aside; whether a storey has a balcony; and the lettering on a wall. */
  relief: number;
  balcony: boolean;
  lettered: (wall: Side) => OnWall[];
  /** What a passage through the building needs to know of its inside, and a plinth under it of its base: how far out that reaches, how high its hollow is and how thick its rim. */
  inside: { wall: number; play: number; corner: number; hangs: number; between: number };
  base: { ledge: number; hollow: number; rim: number; plate: number; deck: number; sides: readonly [left: number, right: number]; back: number; solid: boolean };
  /** Where the fingers get under the base of a building that lifts off (drop-back.ts). */
  grips: () => readonly Grip[];
  /** What stands on the table at or under the base: a tower goes down through it. */
  down: () => readonly { name: string; box: readonly number[] }[];
  /** The way up the outside to an upper floor or the roof alone, on the plan of the ground floor: none, or one box. Asks nothing of the add-ons. */
  wayUp: () => readonly { name: string; box: readonly number[] }[];
  /** What stands out from a wall besides its relief and the add-ons, how far, and where on it, from the left end of the ground floor's wall and up from the table. */
  juts: (wall: Side) => { name: string; box: OnWall; out: number }[];
  /** The number of the first place for a car of an add-on: they count on from one to the next. */
  firstCar?: (e: object) => number;
  /** The railings and the front edges of canopies before a wall that a sign can go on. */
  mounts?: (wall: Side, extras?: readonly object[]) => Mount[];
  /** No roof on it: left out, or not there yet. */
  open: boolean;
}
export interface Tools extends KitShapes { wasm: Wasm; own: Own; union: (...s: Manifold[]) => Manifold; minus: (a: Manifold, ...cuts: Manifold[]) => Manifold }
/** A part: which way is up on the plate, and along which way it is cut clear of what stands out on the wall ('y': its back is made level in front of it). */
export interface WallItem extends Omit<StairPart, 'solid'> { name: string; role: string; make: (T: Tools) => Manifold }
/** `from`, `to`: along the wall; `deep`: out from it, on the table; `high`: from where to where it covers the wall, if not all of it. */
export interface WallPlan { items: WallItem[]; from: number; to: number; deep: number; mirrored: boolean; at: number; high?: Vec2; /** What stands close before the wall besides, on the table and not glued to it. */ close?: OnWall[]; /** What it covers of the wall where that is not one box: along the edge of a roof. */ on?: OnWall[]; /** Its straight front edge, that a sign can go on: from x0 to x1 as its parts are drawn, its face at y, and what is on it already. */ edge?: { x0: number; x1: number; y: number; z0: number; z1: number; taken: boolean } }

/** The glue gap against the wall. */
export const GAP = 0.2;
export const OUT: Vec3 = [0, -1, 0];
export const mm = (v: number) => String(Math.round(v * 10) / 10);

/** The wall from the table up to `rise`: from where to where, and what is in it. Throws where the storeys on the way are not one flush, upright wall. */
export function wallRoom(P: WallPlace, wall: Side, rise: number, name: string): { span: Vec2; holes: OnWall[] } {
  const ground = P.levels[0], side = wall === 'front' || wall === 'back';
  const plane = (l: typeof ground) => ({ front: l.oy, back: -(l.oy + l.depth), left: l.ox, right: -(l.ox + l.width) })[wall];
  const start = (l: typeof ground) => ({ front: l.ox, back: -(l.ox + l.width), left: -(l.oy + l.depth), right: l.oy })[wall];
  let span: Vec2 = [-Infinity, Infinity];
  const holes: OnWall[] = [];
  P.levels.forEach((l, i) => {
    if (i && l.floor > rise - 0.01) return;
    if (l.lean || Math.abs(plane(l) - plane(ground)) > 0.05) throw Error(name + ' needs one upright wall: the storeys it goes past have to stand flush with the ground floor there.');
    const a = start(l) - start(ground);
    span = [Math.max(span[0], a), Math.min(span[1], a + (side ? l.width : l.depth))];
    holes.push(...P.holes(wall, i).map(([x0, z0, x1, z1]): OnWall => [x0 + a, z0, x1 + a, z1]));
  });
  return { span, holes };
}
export const meets = (a: OnWall, b: OnWall, by = 0) => a[0] < b[2] + by && b[0] < a[2] + by && a[1] < b[3] + by && b[1] < a[3] + by;

/** The parts made, in their wall's own frame. */
export function buildWallPlan(wasm: Wasm, own: Own, plan: WallPlan): StairPart[] {
  const T: Tools = {
    ...kitShapes(wasm, own), wasm, own,
    union: (...s) => (s.length === 1 ? s[0] : own(wasm.Manifold.union(s))),
    minus: (a, ...cuts) => (cuts.length ? own(a.subtract(cuts.length === 1 ? cuts[0] : own(wasm.Manifold.union(cuts)))) : a),
  }, s = plan.mirrored ? -1 : 1;
  return plan.items.map(({ key, up, apart, clear, above, make }) => {
    const made = make(T);
    return { key, solid: own((plan.mirrored ? own(made.mirror([1, 0, 0])) : made).translate([plan.at, 0, 0])), up: [up[0] * s, up[1], up[2]], apart: [apart[0] * s, apart[1], apart[2]], ...(clear && { clear }), ...(above !== undefined && { above }) };
  });
}
