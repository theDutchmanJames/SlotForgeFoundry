// The standard buildings open as they are, and those that were once a little too long for it fit a 200 mm plate with its margin.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, fitsPlate, printSize, validateBuilding, type KitPart } from '../src/geometry/building.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };

test('every standard building opens', () => {
  for (const p of BUILDING_PRESETS) assert.doesNotThrow(() => validateBuilding(p.building), p.id);
});
for (const id of ['abandoned-factory', 'briefing-hall', 'crosswalk', 'factory-ruin', 'paddock-club', 'paddock-hospitality', 'race-hq', 'scrutineering', 'steel-workshop'])
  test(id + ' fits a 200 mm plate', () => {
    const parts = buildGarage(wasm, BUILDING_PRESETS.find((p) => p.id === id)!.building, PLATE) as KitPart[];
    try {
      assert.deepEqual(parts.filter((p) => !fitsPlate(printSize(p), PLATE)).map((p) => p.id), []);
    } finally {
      for (const p of parts) p.solid.delete();
    }
  });
