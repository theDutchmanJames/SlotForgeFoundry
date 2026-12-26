// Holes for what has a wire or gets warm, extras of a box building (extras.ts):
// a cable exit, a notch at the foot of a wall, a round hole up it or a hole down
// through the base; and air slots, a grid of them in a wall or in the roof. Those
// in a wall are openings to the rest of the building (storeyStack lists them), so
// textures, bands and seams keep clear of them as of a window.
import { num, onWallPick, pick, real, type Field } from './extra-fields.ts';
import { painted } from './building-texture.ts';
import { rect } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Tools } from './plain-kind.ts';
import type { CrossSection, Manifold, Ring, Vec2 } from '../types.ts';

type Wall = 'front' | 'back' | 'left' | 'right';
export const STOREY_PICK = pick('storey', 'On storey', '1', ['1', 'Ground floor'], ['2', 'Storey 2'], ['3', 'Storey 3'], ['4', 'Storey 4']);
export const CABLE_FIELDS: readonly Field[] = [
  pick('kind', 'Kind', 'notch', ['notch', 'A notch at the foot of a wall'], ['hole', 'A round hole in a wall'], ['floor', 'A round hole in the floor']),
  { ...onWallPick('back'), label: 'In' } as Field,
  num('at', 'Its middle from the left end', 60, 0, 1500), num('x', 'From the left', 60, 0, 1500), num('y', 'From the front', 60, 0, 1500),
  real('cableWide', 'Width, whatever the scale', 10, 2, 60), real('cableHigh', 'Height, whatever the scale', 7, 2, 40), num('above', 'Its middle above the floor', 16, 0, 300),
];
export const VENT_FIELDS: readonly Field[] = [
  pick('in', 'In', 'wall', ['wall', 'A wall'], ['roof', 'The roof']), { ...onWallPick('back'), label: 'Which wall' } as Field, STOREY_PICK,
  num('at', 'Their middle from the left end', 60, 0, 1500), num('above', 'Up from the floor', 12, 0, 300), num('x', 'From the left', 60, 0, 1500), num('y', 'From the front', 60, 0, 1500),
  pick('lie', 'Slots', 'level', ['level', 'Side to side'], ['upright', 'Up and down']),
  real('columns', 'Side by side', 3, 1, 20, true), real('rows', 'Over each other', 5, 1, 20, true),
  num('slotLong', 'A slot, how long', 14, 3, 90), num('slotWide', 'A slot, how wide', 2, 0.8, 20), num('slotGap', 'Between two slots', 2.6, 0.8, 20),
  pick('rim', 'Round them', 'rim', ['none', 'Nothing'], ['rim', 'A raised rim']),
];
export interface CableSettings { kind: 'notch' | 'hole' | 'floor'; wall: Wall; at: number; x: number; y: number; cableWide: number; cableHigh: number; above: number }
export interface VentSettings { in: 'wall' | 'roof'; wall: Wall; storey: string; at: number; above: number; x: number; y: number; lie: string; columns: number; rows: number; slotLong: number; slotWide: number; slotGap: number; rim: string }
/** The settings that say nothing as the others stand. */
export const idleCable = (e: { [key: string]: unknown }) => (e.kind === 'floor' ? ['wall', 'at', 'cableHigh', 'above'] : e.kind === 'hole' ? ['x', 'y', 'cableHigh'] : ['x', 'y', 'above']);
export const idleVent = (e: { [key: string]: unknown }) => (e.in === 'roof' ? ['wall', 'storey', 'at', 'above'] : ['x', 'y']);

const mm = (v: number) => String(Math.round(v * 10) / 10);
/** A rim round the slots: how wide, how far out, and how much wall there is between it and them. */
const RIM = () => ({ wide: Math.max(0.9, 1.6 * detailScale()), out: Math.max(0.6, 0.9 * detailScale()) });
const FINE = 0.8, LONGEST = 118;
/** The slots of a grid, each [x0, y0, x1, y1] round the middle of the whole, and how large that is. */
export function ventGrid(e: VentSettings): { slots: number[][]; wide: number; high: number } {
  const [w, h] = e.lie === 'upright' ? [e.slotWide, e.slotLong] : [e.slotLong, e.slotWide], g = e.slotGap, wide = e.columns * w + (e.columns - 1) * g, high = e.rows * h + (e.rows - 1) * g, slots: number[][] = [];
  for (let i = 0; i < e.columns; i++) for (let j = 0; j < e.rows; j++) { const x = i * (w + g) - wide / 2, y = j * (h + g) - high / 2; slots.push([x, y, x + w, y + h]); }
  return { slots, wide, high };
}
/** Refuses slots too fine to print, or a grid no part would hold together. */
export function checkVentSizes(e: VentSettings, name: string) {
  const { wide, high } = ventGrid(e);
  for (const [key, what] of [['slotWide', 'a slot'], ['slotGap', 'what is left between two slots']] as const) if (e[key] < FINE - 0.011) throw Error(name + ': ' + what + ' is too narrow to print, at least ' + FINE + ' mm.');
  const over = Math.max(wide, high);
  if (over > LONGEST) throw Error(name + ' take up ' + mm(over) + ' mm: at most ' + LONGEST + ', so that a wall or a roof can be cut to fit the plate beside them. Take fewer or shorter slots.');
}

/** A hole in a wall as storeyStack lists it: `by` is the extra it is made for. */
export interface WallHole { wall: Wall; type: 'cable exit' | 'air slots'; at: number; width: number; height: number; sill: number; frame: false; shape: string; edge: number; by: object; slots?: number[][] }
/** The holes the extras of a building make in the walls of a storey, 0 the ground floor. */
// any: extras as saved, not all of them checked yet.
export const wallHoles = (b: { extras?: readonly any[] }, storey: number): WallHole[] =>
  (Array.isArray(b.extras) ? b.extras : []).flatMap((e): WallHole[] => {
    if (e?.type === 'cable' && !storey && e.kind !== 'floor' && [e.at, e.above, e.cableWide, e.cableHigh].every(Number.isFinite)) {
      const round = e.kind === 'hole';
      return [{ wall: e.wall, type: 'cable exit', at: e.at, width: e.cableWide, height: round ? e.cableWide : e.cableHigh, sill: round ? e.above - e.cableWide / 2 : 0, frame: false, shape: round ? 'round' : 'square', edge: 0, by: e }];
    }
    if (e?.type !== 'vents' || e.in === 'roof' || Number(e.storey) - 1 !== storey || ![e.at, e.above, e.columns, e.rows, e.slotLong, e.slotWide, e.slotGap].every(Number.isFinite)) return [];
    const { slots, wide, high } = ventGrid(e), r = e.rim === 'none' ? 0 : RIM().wide;
    return [{ wall: e.wall, type: 'air slots', at: e.at, width: wide, height: high, sill: e.above, frame: false, shape: 'square', edge: r, by: e, slots: slots.map(([x0, y0, x1, y1]) => [x0, y0 + high / 2, x1, y1 + high / 2]) }];
  });
/** The air slots as they are cut: along the wall from its left end, and up from its floor. */
export const slotSection = (T: Pick<Tools, 'own' | 'wasm'>, o: { at: number; sill: number; slots?: number[][] }, floor: number): CrossSection =>
  T.own(new T.wasm.CrossSection(o.slots!.map(([x0, y0, x1, y1]): Ring => rect(o.at + x0, floor + o.sill + y0, o.at + x1, floor + o.sill + y1)), 'NonZero'));
/** The raised rim round a grid added to its wall. `on`: a section at the middle of the grid's foot, from and to so far out of the wall's face. */
export function withRim(T: Tools, wall: Manifold, o: WallHole, sink: number, on: (section: CrossSection, from: number, to: number) => Manifold): Manifold {
  if (!o.edge) return wall;
  const inner = T.poly(rect(-o.width / 2, 0, o.width / 2, o.height));
  return T.own(wall.add(painted(T.own, on(T.own(T.own(inner.offset(o.edge, 'Miter', 2)).subtract(inner)), -sink, RIM().out), 'trim')));
}

/** The holes in the floor of the ground floor for a cable: where, and how wide. */
export const floorHoles = (b: { extras?: readonly any[] }): { x: number; y: number; r: number }[] => (b.extras ?? []).filter((e) => e.type === 'cable' && e.kind === 'floor').map((e) => ({ x: e.x, y: e.y, r: e.cableWide / 2 }));

/** Air slots in the roof: where on the plan of the top storey, their slots and their rim. */
export interface RoofVent { x: number; y: number; width: number; depth: number; slots: Vec2[][]; rim: { wide: number; out: number } | null; name: string }
export const roofVents = (b: { extras?: readonly any[] }): RoofVent[] =>
  (b.extras ?? []).filter((e) => e.type === 'vents' && e.in === 'roof').map((e) => {
    const { slots, wide, high } = ventGrid(e);
    return { x: e.x, y: e.y, width: wide, depth: high, slots: slots.map(([x0, y0, x1, y1]): Vec2[] => [[e.x + x0, e.y + y0], [e.x + x1, e.y + y1]]), rim: e.rim === 'none' ? null : RIM(), name: 'Air slots' };
  });
/** What they take of the roof, their rim with them. */
export const ventBox = (e: VentSettings): [number, number, number, number] => { const { wide, high } = ventGrid(e), r = (e.rim === 'none' ? 0 : RIM().wide) + 0.8; return [e.x - wide / 2 - r, e.y - high / 2 - r, e.x + wide / 2 + r, e.y + high / 2 + r]; };
