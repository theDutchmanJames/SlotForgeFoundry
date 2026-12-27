// The ramps of a stage end in an edge a nozzle can print, not in a knife edge a slicer leaves out.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';

const wasm = await Module();
wasm.setup();
for (const [height, rampLength, planks] of [[14, 70, false], [14, 70, true], [30, 160, true], [6, 60, true]] as const)
  test(`ramps ${rampLength} mm long up to ${height} mm${planks ? ', with planks' : ''}`, () => {
    const parts = buildGarage(wasm, validateBuilding({ kind: 'stage', height, rampLength, planks }), null) as KitPart[];
    try {
      const ramps = parts.filter((p) => p.id.startsWith('ramp-'));
      assert.equal(ramps.length, 2);
      assert.deepEqual(checkKit(ramps, 0.8).filter((p) => p.thin), []);
      for (const r of ramps) {
        const { min, max } = r.solid.boundingBox();
        assert.ok(Math.abs(max[0] - min[0] - rampLength) < 1e-3 && Math.abs(max[2] - height) < 1e-3, 'as long and as high as asked');
      }
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  });
