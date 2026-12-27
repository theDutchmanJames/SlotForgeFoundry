// Standard buildings remade at 1:64: they build, and their parts do not run into each other.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };

for (const id of ['townhouse', 'stand-double', 'stand-raised', 'night-stand-bend', 'pit-row-modern', 'pit-building', 'rally-arch-house', 'rally-timing-caravan'])
  test(id + ' at 1:64', () => {
    const preset = BUILDING_PRESETS.find((p) => p.id === id)!;
    const parts = buildGarage(wasm, validateBuilding(scaleBuilding(validateBuilding(preset.building), 64)), PLATE) as KitPart[];
    try {
      assert.deepEqual(checkKit(parts, null).filter((p) => p.hits).map((p) => [p.id, p.hits]), []);
      for (const p of parts) assert.equal(p.solid.status(), 'NoError', p.id);
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  });
