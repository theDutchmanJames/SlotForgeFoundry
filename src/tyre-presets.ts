// Ready-made treads, and tyres to start from. Treads are drawn coarser than
// real ones: at 1:32 a true groove is finer than a printer can make.
import { TYRE_DEFAULTS, type TyreDesign } from './geometry/tyre-design.ts';
import { SLICK, type Tread, type TreadCut } from './geometry/tyre-tread.ts';
import type { Vec2 } from './types.ts';

const line = (width: number, ...points: Vec2[]): TreadCut => ({ width, points });
const tread = (pattern: string, repeats: number, depth: number, more: Partial<Tread>): Tread => ({ ...SLICK, pattern, repeats, depth, ...more });

/** Ready-made treads: their id, name, what they are for, and the tread. */
export const TREADS: readonly { id: string; name: string; note: string; tread: Tread }[] = [
  { id: 'slick', name: 'Slick', note: 'The most grip on a smooth track.', tread: SLICK },
  { id: 'ribbed', name: 'Ribbed', note: 'Three grooves all round.', tread: tread('ribbed', 20, 0.8, { mirror: 'mirror', rings: [{ at: 0, width: 1.1 }, { at: 0.55, width: 1.1 }] }) },
  { id: 'vintage', name: 'Vintage ribs', note: 'Two zigzag grooves, for a narrow early racing tyre.', tread: tread('vintage', 16, 0.6, { mirror: 'mirror', cuts: [line(1, [0, 0.3], [0.5, 0.44], [1, 0.3])] }) },
  { id: 'classic', name: 'Classic racing', note: 'Four rows of blocks, as in the sixties.', tread: tread('classic', 13, 0.8, { mirror: 'shift', rings: [{ at: 0, width: 1 }, { at: 0.52, width: 1 }], cuts: [line(1, [0.1, 0.52], [0.3, 1.2]), line(1, [0.5, 0], [0.7, 0.52])] }) },
  { id: 'wet', name: 'Wet weather', note: 'A wide middle groove with arms to the sides.', tread: tread('wet', 12, 0.9, { mirror: 'mirror', rings: [{ at: 0, width: 1.5 }], cuts: [line(1.1, [0, 0.05], [0.3, 0.55], [0.42, 1.2]), line(1, [0.64, 0.42], [0.86, 1.2])] }) },
  { id: 'road-rally', name: 'Road rally', note: 'Slanted cuts in a mostly closed face.', tread: tread('road-rally', 14, 0.8, { mirror: 'shift', rings: [{ at: 0.3, width: 1.1 }], cuts: [line(1.1, [0, 0.3], [0.45, 1.2])] }) },
  { id: 'gravel', name: 'Gravel', note: 'Square blocks in shifted rows.', tread: tread('gravel', 10, 1.1, { mirror: 'shift', rings: [{ at: 0.4, width: 1.1 }], cuts: [line(1.4, [0.25, 0.4], [0.25, 1.2]), line(1.2, [0.72, 0.4], [0.76, 1.2]), line(1.2, [0, -0.4], [0.06, 0.4])] }) },
  { id: 'mud', name: 'Mud', note: 'Wide bars that take turns left and right.', tread: tread('mud', 11, 1.4, { mirror: 'shift', slope: 10, cuts: [line(2, [0, 0.05], [0.12, 0.6], [0.16, 1.3])] }) },
  { id: 'snow', name: 'Snow', note: 'Many small blocks, cut across.', tread: tread('snow', 12, 0.9, { mirror: 'shift', rings: [{ at: 0.42, width: 1.1 }], cuts: [line(1.05, [0, 0.42], [0.12, 1.2]), line(1.05, [0.5, 0.42], [0.62, 1.2]), line(1.05, [0.2, -0.42], [0.3, 0.42])] }) },
  { id: 'chevron', name: 'Chevrons', note: 'Arrows round the tyre, open to the sides.', tread: tread('chevron', 14, 1.1, { mirror: 'mirror', slope: 8, cuts: [line(1.4, [0, 0], [0.45, 1.25])] }) },
];

const from = (more: { [K in keyof TyreDesign]?: TyreDesign[K] extends object ? Partial<TyreDesign[K]> : TyreDesign[K] }): TyreDesign => {
  const base = structuredClone(TYRE_DEFAULTS) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(more)) base[k] = v && typeof v === 'object' ? { ...(base[k] as object), ...v } : v;
  return base as unknown as TyreDesign;
};
const treadOf = (id: string) => structuredClone(TREADS.find((t) => t.id === id)!.tread);

/**
 * Rims as they are found on slot cars, over their ridge. Makers differ, also
 * within one make: these are values to start from, the rim itself decides.
 */
export const RIMS: readonly { id: string; name: string; note: string; rim: Partial<TyreDesign['rim']> }[] = [
  { id: 'small', name: '15.8 mm', note: 'Small hub, ridge 5 mm', rim: { kind: 'ridge', diameter: 15.8, width: 8.2, ridgeWidth: 5, ridgeHeight: 1.15, ridgeOff: 0 } },
  { id: 'middle', name: '16.5 mm', note: 'Middle hub, ridge 5 mm', rim: { kind: 'ridge', diameter: 16.5, width: 8.2, ridgeWidth: 5, ridgeHeight: 1.1, ridgeOff: 0 } },
  { id: 'large', name: '17.2 mm', note: 'Large hub, ridge 5 mm', rim: { kind: 'ridge', diameter: 17.2, width: 8.2, ridgeWidth: 5, ridgeHeight: 1.1, ridgeOff: 0 } },
  { id: 'air', name: 'Air rim', note: 'Two rings with a trough between them', rim: { kind: 'air', diameter: 17.2, width: 10, ridgeWidth: 5.6, ridgeHeight: 1.1, ridgeOff: 0, airWidth: 3.8, airDepth: 2, airSlope: 20 } },
  { id: 'wide', name: 'Wide ridge', note: '15 mm, ridge 6.4 mm', rim: { kind: 'ridge', diameter: 15, width: 10.4, ridgeWidth: 6.4, ridgeHeight: 1.1, ridgeOff: 0 } },
  { id: 'narrow', name: 'Narrow ridge', note: '16 mm, ridge 3.5 mm', rim: { kind: 'ridge', diameter: 16, width: 9, ridgeWidth: 3.5, ridgeHeight: 1.1, ridgeOff: 0 } },
  { id: 'edges', name: 'Two edges', note: 'A ridge at both edges', rim: { kind: 'edges', diameter: 15.5, width: 10, ridgeWidth: 1.5, ridgeHeight: 1, ridgeOff: 0 } },
  { id: 'flat', name: 'Flat', note: 'No ridge at all', rim: { kind: 'flat', ridgeOff: 0 } },
];

/** Tyres to start from. Sizes are common ones; measure your own rim and the tyre that was on it. */
export const TYRE_PRESETS: readonly { id: string; name: string; note: string; tyre: TyreDesign }[] = [
  { id: 'gt-rear', name: 'GT rear, slick', note: '20 × 10.5 mm on a 16.5 mm rim', tyre: from({}) },
  { id: 'gt-front', name: 'GT front, slick', note: '19 × 8.5 mm on a 15.8 mm rim', tyre: from({ diameter: 19, width: 8.5, rim: { diameter: 15.8, width: 8.2 } }) },
  { id: 'large-rear', name: 'Large GT rear', note: '20.5 × 11 mm on a 17.2 mm rim', tyre: from({ diameter: 20.5, width: 11, rim: { diameter: 17.2, width: 8.2 } }) },
  { id: 'wide-rear', name: 'Wide single-seater rear', note: '21 × 14 mm on a 15 mm rim', tyre: from({ diameter: 21, width: 14, shoulder: 1.5, bulge: 0.8, rim: { diameter: 15, width: 12, ridgeWidth: 7.5 }, mould: { count: 2 } }) },
  { id: 'vintage', name: 'Vintage, tall and narrow', note: '21 × 6.5 mm on a 15 mm rim', tyre: from({ diameter: 21, width: 6.5, shoulder: 1.2, crown: 0.3, bulge: 0.8, rim: { diameter: 15, width: 5, ridgeWidth: 2.5 }, tread: treadOf('vintage') }) },
  { id: 'classic', name: 'Classic racing', note: '20.5 × 8.5 mm, blocks', tyre: from({ diameter: 20.5, width: 8.5, shoulder: 0.8, bulge: 0.8, rim: { diameter: 15.8, width: 7.4 }, tread: treadOf('classic') }) },
  { id: 'rally', name: 'Rally, gravel', note: '21 × 8 mm on a 15 mm rim', tyre: from({ diameter: 21, width: 8, shoulder: 0.6, bulge: 0.8, rim: { diameter: 15, width: 7, ridgeWidth: 4.5 }, tread: treadOf('gravel') }) },
  { id: 'raid', name: 'Raid truck, mud', note: '26 × 10 mm on a 16 mm rim', tyre: from({ diameter: 26, width: 10, shoulder: 1, bulge: 1, rim: { diameter: 16, width: 8.5 }, tread: treadOf('mud'), mould: { count: 2 } }) },
];
