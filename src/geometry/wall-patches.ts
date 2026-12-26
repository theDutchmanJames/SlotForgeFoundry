// Patches: another material on a part of a wall. Bricks on the left half and
// boards on the right, a rendered bay between bricks, a piece mended with
// blocks, a panel under a window. Its joints stop at its edge and those of the
// wall round it too, a smooth line between the two, so nothing thin stands
// between them; the wall itself stays one flat piece.
import type { CrossSection, Own, Wasm } from '../types.ts';
import { rect } from './textures/pattern.ts';

/** A part of a wall in another material: from `start` to `end` along it, seen from outside, and `from` to `to` above the floor of its storey. */
export interface WallPatch {
  wall: string;
  texture: string;
  start: number;
  end: number;
  from: number;
  to: number;
  /** A smooth strip along its edge so wide, in the colour of the trim; 0 only a fine line. */
  strip?: number;
}
export const PATCH_KEYS = Object.freeze(['wall', 'texture', 'start', 'end', 'from', 'to', 'strip'] as const);
/** At most so many on a storey, each at least so wide and high, mm. */
export const PATCHES = Object.freeze({ most: 12, least: 1, strip: [0, 10] as const });
/** The line between two materials that stays smooth, mm: as over the band along the foot of the walls. */
const LINE = 0.6;
const FAR = 10;

/** The places offered at once: shares of the wall, [start, end, from, to]. */
export const PATCH_PLACES = Object.freeze<[id: string, name: string, share: readonly [number, number, number, number]][]>([
  ['left', 'Left half', [0, 0.5, 0, 1]],
  ['right', 'Right half', [0.5, 1, 0, 1]],
  ['middle', 'Middle', [0.3, 0.7, 0, 1]],
  ['upper', 'Upper half', [0, 1, 0.5, 1]],
  ['lower', 'Lower half', [0, 1, 0, 0.5]],
  ['bay', 'A piece in it', [0.3, 0.7, 0.25, 0.75]],
]);
/** One of those places on a wall this long and high. */
export function patchPlace(id: string, length: number, height: number) {
  const [a, b, c, d] = PATCH_PLACES.find(([key]) => key === id)![2],
    r = (v: number) => Math.round(v * 10) / 10;
  // A whole length or height as it is, not rounded past it.
  const at = (share: number, all: number) => (share === 1 ? all : r(share * all));
  return { start: at(a, length), end: at(b, length), from: at(c, height), to: at(d, height) };
}

/** The wall a patch lies on: its length, its foot, the height of its storey and how far up its solid can reach. */
export interface PatchedWall {
  length: number;
  bottom: number;
  height: number;
  top: number;
}
/** How wide the smooth line round a patch is. */
export const lineOf = (p: WallPatch) => Math.max(LINE, p.strip ?? 0);
/** A patch in its wall's frame, [u0, z0, u1, z1]. Where it reaches an end, the foot or the eaves it runs on past them: round the corner, up into a gable. */
export function patchBox(p: WallPatch, { length, bottom, height, top }: PatchedWall): [number, number, number, number] {
  // Less than this beside it would be nothing but its line.
  const near = lineOf(p) / 2 + 0.5;
  return [p.start < near ? -FAR : p.start, p.from < near ? bottom - FAR : bottom + p.from, length - p.end < near ? length + FAR : p.end, height - p.to < near ? top + FAR : bottom + p.to];
}

/** Where on a wall each material goes: the wall's own outside the patches, and each patch, all clear of the lines between them; and the strips to paint. */
export function patchRegions(wasm: Wasm, own: Own, patches: readonly WallPatch[], w: PatchedWall): { rest: CrossSection; of: CrossSection[]; strips: CrossSection | null } {
  const { CrossSection } = wasm,
    shape = ([u0, z0, u1, z1]: readonly number[], by: number) => (u1 - u0 + 2 * by > 0 && z1 - z0 + 2 * by > 0 ? own(new CrossSection([rect(u0 - by, z0 - by, u1 + by, z1 + by)], 'Positive')) : null);
  const minus = (a: CrossSection, b: CrossSection | null) => (b ? own(a.subtract(b)) : a);
  const boxes = patches.map((p) => patchBox(p, w));
  const lines = boxes.map((q, i) => minus(shape(q, lineOf(patches[i]) / 2)!, shape(q, -lineOf(patches[i]) / 2)));
  const all = own(CrossSection.union(lines));
  const wall = shape([-FAR, w.bottom - FAR, w.length + FAR, w.top + FAR], 0)!,
    rest = minus(minus(wall, own(CrossSection.union(boxes.map((q) => shape(q, 0)!)))), all);
  const wide = lines.filter((_, i) => (patches[i].strip ?? 0) > LINE);
  return { rest, of: boxes.map((q) => minus(shape(q, 0)!, all)), strips: wide.length ? own(CrossSection.union(wide)) : null };
}
/** Joints cut off along the edge of a patch, without what is left of them too thin to print. */
export const noThin = (own: Own, joints: CrossSection) => own(own(joints.offset(-0.12, 'Miter')).offset(0.12, 'Miter'));
