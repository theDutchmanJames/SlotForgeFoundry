// Props: the small things in and around a race circuit's buildings, at 1:32.
// Each is one part or a few that glue together, every part printing as it
// lies without supports: round things stand on their bases, their grooves
// V-shaped; boxes with fronts lie on their backs; tables and benches come as
// flat frames and tops. A prop is drawn in its own frame, x across its width,
// y front to back, z up from the floor, the front at y = 0; each part says
// how it lies to print, [turn about z, then over about x], in that frame.

import { kitShapes } from './kit-shapes.ts';
import { MORE_PARTS, MORE_PROPS, buildShape, type PropPose } from './props-more.ts';
import { buildCircuitProp } from './props-circuit.ts';
import { buildPitProp } from './props-pit.ts';
import { buildStreetProp } from './props-street.ts';
import { buildWorkshopProp } from './props-workshop.ts';
import type { Manifold, Own, Vec2, Wasm } from '../types.ts';
import { atScale, detailScale } from './thickness.ts';

/** A part of a prop in its own frame, and the [z, x] turn that lays it to print. */
export interface PropPart {
  key: string;
  name: string;
  solid: Manifold;
  pose: PropPose;
}
/** A prop on a plan, as checkPropList keeps it. */
export interface PlacedProp {
  type: string;
  x: number;
  y: number;
  rotation?: number;
  storey?: number;
}

/** The props: id, name, group, size [width, depth, height] in mm. */
export const PROPS = Object.freeze([
  { id: 'tyre-stack', name: 'Stack of tyres', group: 'Pit lane', size: [19, 19, 24] },
  { id: 'tyre', name: 'Tyre', group: 'Pit lane', size: [19, 19, 6] },
  { id: 'tool-chest', name: 'Tool chest', group: 'Pit lane', size: [20, 12, 26] },
  { id: 'workbench', name: 'Workbench', group: 'Pit lane', size: [44, 16, 27] },
  { id: 'gas-bottle', name: 'Gas bottle', group: 'Pit lane', size: [9, 9, 28] },
  { id: 'drum', name: 'Oil drum', group: 'Pit lane', size: [18, 18, 27] },
  { id: 'pit-board', name: 'Pit board', group: 'Pit lane', size: [14, 12, 40] },
  { id: 'cone', name: 'Cone', group: 'Circuit', size: [11, 11, 15] },
  { id: 'barrier', name: 'Crowd barrier', group: 'Circuit', size: [40, 10, 20] },
  { id: 'extinguisher', name: 'Fire extinguisher', group: 'Circuit', size: [5, 5, 16] },
  { id: 'podium', name: 'Podium', group: 'Circuit', size: [42, 12, 12] },
  { id: 'parasol', name: 'Parasol', group: 'Paddock', size: [28, 28, 32] },
  { id: 'crate', name: 'Crate', group: 'Paddock', size: [24, 18, 16] },
  { id: 'table', name: 'Table', group: 'Paddock', size: [30, 16, 23] },
  { id: 'counter', name: 'Counter', group: 'Paddock', size: [42, 12, 18] },
  { id: 'rubble', name: 'Rubble', group: 'Paddock', size: [28, 22, 12] },
  { id: 'fuel-pump', name: 'Fuel pump', group: 'Paddock', size: [10, 9, 24] },
  { id: 'brake-150', name: 'Braking board 150', group: 'Signs', size: [22, 10, 42] },
  { id: 'brake-100', name: 'Braking board 100', group: 'Signs', size: [22, 10, 42] },
  { id: 'brake-50', name: 'Braking board 50', group: 'Signs', size: [22, 10, 42] },
  { id: 'chevron-left', name: 'Chevrons, left', group: 'Signs', size: [30, 10, 26] },
  { id: 'chevron-right', name: 'Chevrons, right', group: 'Signs', size: [30, 10, 26] },
  { id: 'pit-in', name: 'Pit in sign', group: 'Signs', size: [36, 10, 28] },
  { id: 'pit-out', name: 'Pit out sign', group: 'Signs', size: [36, 10, 28] },
  ...MORE_PROPS,
]);
/** The props of several parts, and what each part is called. */
export const PROP_PARTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  workbench: ['top', 'end-1', 'end-2', 'shelf'],
  table: ['top', 'end-1', 'end-2'],
  'pit-board': ['board', 'foot'],
  parasol: ['canopy', 'pole', 'foot'],
  ...Object.fromEntries(['brake-150', 'brake-100', 'brake-50', 'chevron-left', 'chevron-right', 'pit-in', 'pit-out'].map((id) => [id, ['board', 'foot']])),
  ...MORE_PARTS,
});
export const PROP_IDS = PROPS.map((p) => p.id);
/** Props there were once (up to v1.25): a saved design that holds one opens without it. */
const RETIRED = new Set<unknown>(['figure', 'car-block']);
// any: saved props, before they are checked
export const stillMade = (p: any) => !RETIRED.has(p?.type);
/** A prop as drawn for 1:32. */
const drawn = (id: string) => PROPS.find((p) => p.id === id);
/** A prop at the scale of the building it is in: its size in proportion (detailScale). */
export const propOf = (id: string) => {
  const p = drawn(id),
    f = detailScale();
  return p && f !== 1 ? { ...p, size: atScale(p.size) } : p;
};
/** How much room props keep between them, and to whatever stands near. */
export const PROP_GAP = 2;

/** A prop's footprint, turned by `rotation` (0, 90, 180 or 270): [width, depth] on the plan. */
export function propFootprint(type: string, rotation = 0) {
  const [w, d] = propOf(type)!.size; // every caller passes props checked by checkPropList() or validatePropsKit()
  return rotation % 180 ? [d, w] : [w, d];
}

/**
 * The parts of a prop in its own frame: each { key, name, solid, pose }, pose
 * the [z, x] turn that lays it to print.
 */
export function propParts(wasm: Wasm, own: Own, type: string) {
  const { Manifold, CrossSection } = wasm;
  const { box, sweep } = kitShapes(wasm, own);
  // Drawn for 1:32; placeProp sizes it to its building's scale.
  const prop = drawn(type);
  if (!prop) throw Error('There is no prop called ' + type + '.');
  const [W, D, H] = prop.size;
  // A solid of revolution about the vertical through (cx, cy), from a profile [r, z] drawn up its side, counter-clockwise.
  const turned = (pts: Vec2[], cx = W / 2, cy = D / 2) => own(own(Manifold.revolve(own(new CrossSection([pts], 'Positive')), 64)).translate([cx, cy, 0]));
  const minus = (a: Manifold, ...cuts: Manifold[]) => (cuts.length ? own(a.subtract(own(Manifold.union(cuts)))) : a);
  const union = (...bits: Manifold[]) => own(Manifold.union(bits));
  const flat: PropPose = [0, 0],
    onBack: PropPose = [0, -90]; // the back face down, the front up
  const parts: PropPart[] = [];
  const add = (key: string, name: string, solid: Manifold, pose = flat) => parts.push({ key, name, solid, pose });
  // Drawn in their own modules, by where they belong.
  const ctx = { W, D, H, box, sweep, turned, minus, union, add, own, wasm, onBack, name: prop.name };
  if (![buildPitProp, buildCircuitProp, buildWorkshopProp, buildStreetProp, buildShape].some((build) => build(type, ctx))) throw Error('There is no drawing of ' + type + '.');

  return within(own, parts, prop.size);
}
/** Fine details raised on a face can stand a hair past a prop's size: then all of it is drawn in a little, to keep to it. */
function within(own: Own, parts: PropPart[], size: readonly number[]): PropPart[] {
  const boxes = parts.map((p) => p.solid.boundingBox());
  const lo = [0, 1, 2].map((i) => Math.min(0, ...boxes.map((b) => b.min[i]))),
    hi = [0, 1, 2].map((i) => Math.max(size[i], ...boxes.map((b) => b.max[i])));
  if ([0, 1, 2].every((i) => lo[i] > -1e-4 && hi[i] < size[i] + 1e-4)) return parts;
  const [a, b, c] = [0, 1, 2].map((i) => size[i] / (hi[i] - lo[i]));
  return parts.map((p) => ({ ...p, solid: own(own(p.solid.translate([-lo[0], -lo[1], -lo[2]])).scale([a, b, c])) }));
}

/**
 * A prop placed: its parts turned by `rotation` about z and moved so its
 * footprint's corner nearest the origin is at (x, y), standing on z. Each
 * part's print turn follows the rotation, so it still lies as it should.
 */
export function placeProp(wasm: Wasm, own: Own, { type, x, y, rotation = 0 }: PlacedProp, z: number): PropPart[] {
  const [W, D] = propOf(type)!.size; // every caller passes props checked by checkPropList() or validatePropsKit()
  const parts = propParts(wasm, own, type);
  // Drawn for 1:32: as big as its building's scale has it, then turned about its middle, its footprint's corner to (x, y).
  const f = detailScale();
  const [fw, fd] = propFootprint(type, rotation);
  return parts.map((p) => {
    const sized = f === 1 ? p.solid : own(p.solid.scale([f, f, f]));
    const turned = own(own(sized.translate([-W / 2, -D / 2, 0])).rotate([0, 0, rotation]));
    return { ...p, solid: own(turned.translate([x + fw / 2, y + fd / 2, z])), pose: [p.pose[0] - rotation, p.pose[1]] };
  });
}

/** Checks a list of props on a plan: known, turned square, each where it is meant to be. */
/** The parts of a list of props: one each, or for a prop of several parts each of them. */
export function propPartIds(props: readonly { type: string }[]) {
  return props.flatMap((p, i) => {
    const name = 'Prop ' + (i + 1) + ', ' + propOf(p.type)!.name.toLowerCase(); // checkPropList() keeps known props only
    return (PROP_PARTS[p.type] ?? ['']).map((key) => ({ id: 'prop-' + (i + 1) + (key ? '-' + key : ''), name: name + (key ? ', ' + key.replace('-', ' ') : ''), role: 'frame' }));
  });
}
// any: saved project data, checked here
export function checkPropList(list: any, where = ''): Required<PlacedProp>[] {
  if (!Array.isArray(list) || list.length > 40) throw Error('At most 40 props' + where + '.');
  return list.filter(stillMade).map((p: any, i: number) => {
    const name = 'Prop ' + (i + 1) + where;
    if (!p || typeof p !== 'object' || Object.keys(p).some((k) => !['type', 'x', 'y', 'rotation', 'storey'].includes(k))) throw Error(name + ' has a type, a place, a turn and a storey.');
    if (!propOf(p.type)) throw Error(name + ': choose a prop from the list.');
    const q = { type: p.type, x: p.x ?? 0, y: p.y ?? 0, rotation: p.rotation ?? 0, storey: p.storey ?? 0 };
    if (![q.x, q.y].every(Number.isFinite)) throw Error(name + ' needs a place.');
    if (![0, 90, 180, 270].includes(q.rotation)) throw Error(name + ' turns 0, 90, 180 or 270°.');
    if (!Number.isInteger(q.storey) || q.storey < -1) throw Error(name + ' stands on a storey, or on the table outside.');
    return q;
  });
}
