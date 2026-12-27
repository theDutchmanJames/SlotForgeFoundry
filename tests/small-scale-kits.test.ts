// Standard buildings remade at 1:64: they build, and their parts do not run into each other.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { tabInWall } from '../src/geometry/thickness.ts';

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

test('a joining tab: in the middle of a wall, or against the inside of a thin one', () => {
  assert.deepEqual(tabInWall(3, 1.8).map((v) => +v.toFixed(3)), [0.6, 2.4], 'as it always was at 1:32');
  for (const shell of [0.8, 1.2, 1.5, 2, 2.4]) {
    const [t0, t1] = tabInWall(shell, 1.8), [s0, s1] = tabInWall(shell, 1.8, 0.15);
    assert.ok(t0 > 0 && t1 <= shell, 'inside the wall');
    assert.ok(s0 > 0.3, 'the slot does not come through the outside');
    assert.ok(s0 < t0 && s1 > t1, 'with play round the tab');
  }
});
