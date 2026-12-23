// The sizes of the finer details at 1:32, shared by every kind of building.
import { thicknessTable } from './thickness.ts';

// Finer details at 1:32. Corner stones: long and short in turn, so high, the
// gap between two, how far out. A band round the floor between two storeys,
// how far out. A cornice in steps: how far out in all; its blocks (dentils),
// wide and apart. Ridge and hip tiles: how far down the roof, how high, how
// long. A brick chimney's top: each step out, and high; a pot on it: its
// foot, how high, its plate.
export const DETAIL = thicknessTable({
  quoinLong: 8, quoinShort: 5, quoinHigh: 6, quoinGap: 0.5, quoinOut: 1,
  band: 1.5, bandFoot: 3, cornice: 2.6, corniceHigh: 6, dentil: 2, dentilGap: 1.6,
  gableStone: 2.4, gableHatch: 16, felt: 32,
  ridge: 2.6, ridgeUp: 0.8, ridgeLong: 7,
  corbel: 0.8, corbelHigh: 1.7, pot: 4.6, potHigh: 8, potPlate: 1, potsMost: 4,
}, {}, {}, { except: ['quoinGap', 'potsMost'] });
