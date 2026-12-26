// What the engine does with a row of houses one house at a time: the picture
// on the Buildings page, the kit and the print check.
import type { Wasm } from '../types.ts';
import { validateBuilding } from './building.ts';
import type { PlateSize } from './drive-through.ts';
import { checkKit, type PartCheck } from './kit-check.ts';
import { buildHouse, inRow, type Terrace } from './terrace.ts';
import { withBuilding } from './thickness.ts';

/** One house of a row and its piece of pavement, where it would stand alone. */
export function houseOfRow(wasm: Wasm, input: unknown, house: number, plate: PlateSize | null) {
  const row = validateBuilding(input) as unknown as Terrace & { scale?: number };
  return withBuilding(row, () => buildHouse(wasm, row, house, plate));
}
/** The colours of the house a part of a row is of, to go with it. */
export const withColours = (part: object) => ('of' in part ? { of: (part as { of: unknown }).of } : {});
/** The print check of a row: each house by itself, its parts by their ids and names in the row. */
export function checkRow(wasm: Wasm, input: unknown, plate: PlateSize | null, thinnest?: number): PartCheck[] {
  const row = validateBuilding(input) as unknown as Terrace & { scale?: number };
  return row.houses.flatMap((_, i) => {
    const to = inRow(i, row.houses.length, 'House ' + (i + 1)), parts = houseOfRow(wasm, row, i, plate);
    try {
      return checkKit(parts, thinnest).map((p) => ({ ...p, id: to.id + p.id, name: to.name + p.name[0].toLowerCase() + p.name.slice(1), ...(p.hits && { hits: p.hits.map((id) => to.id + id) }) }));
    } finally {
      for (const p of parts) p.solid.delete();
    }
  });
}
