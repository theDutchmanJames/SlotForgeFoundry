// A building on a drawn outline built and held to the printer, for the tests of the buildings in a bend.
import assert from 'node:assert/strict';
import { buildGarage } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import type { Wasm } from '../src/types.ts';
import { checkKit } from './print-checks.ts';

const PLATE = { width: 200, depth: 200, margin: 5 };
// any: a building's settings, and its parts as built.
export const buildingParts = (wasm: Wasm, b: any, label: string) => {
  const parts = buildGarage(wasm, b, PLATE) as any[];
  try {
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(parts).filter((p) => p.hits), [], label);
    return parts.map((p) => p.id as string);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
