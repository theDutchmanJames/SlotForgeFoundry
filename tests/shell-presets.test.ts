// The standard shaped and connected buildings: each part one piece, the Print
// check finds nothing, and all of them fit a 200 mm plate.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding, type PosedPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import type { Manifold } from '../src/types.ts';
const wasm = await Module();
wasm.setup();

for (const p of BUILDING_PRESETS.filter((q) => ['footprint', 'sections'].includes((q.building as { kind?: string }).kind ?? '')))
  test(p.id + ' prints flat, passes the Print check and fits a 200 mm plate', () => {
    const parts = buildGarage(wasm, p.building, { width: 200, depth: 200 }) as unknown as (PosedPart & { id: string; name: string; solid: Manifold })[];
    try {
      // The Print check looks for thin bits, islands in mid-air and parts that run into each other.
      assert.deepEqual(checkKit(parts), []);
      for (const q of parts) {
        const bodies = q.solid.decompose();
        bodies.forEach((x) => x.delete());
        assert.equal(bodies.length, 1, q.id + ' in one piece');
      }
      assert.doesNotThrow(() => validateBuilding(scaleBuilding(validateBuilding(p.building) as Parameters<typeof scaleBuilding>[0], 24)));
    } finally {
      for (const q of parts) q.solid.delete();
    }
  });
test('the connected halls can still be made at 1:43', () => {
  assert.doesNotThrow(() => validateBuilding(scaleBuilding(BUILDING_PRESETS.find((p) => p.id === 'connected')!.building as Parameters<typeof scaleBuilding>[0], 43)));
});
