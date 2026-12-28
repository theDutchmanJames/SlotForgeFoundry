// The posts of a stand's canopy: thick ones on a small stand have room between
// the parapet and the board along the front, straight and round a bend.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';

const wasm = await Module();
wasm.setup();
const SMALL = { kind: 'grandstand', scale: 64, rows: 3, rowDepth: 10, rowRise: 4, frontHeight: 8, length: 120, roof: 'canopy', roofHeight: 30 };
for (const [name, more] of [['straight', {}], ['round a bend', { curve: { radius: 260, angle: 40, facing: 'in' } }]] as const)
  for (const post of [2, 3, 4])
    test(name + ', posts of ' + post + ' mm at 1:64 stand clear', () => {
      const parts = buildGarage(wasm, validateBuilding({ ...SMALL, ...more, thickness: { post } }), { width: 200, depth: 200, margin: 5 });
      const wrong = checkKit(parts, null).filter((p) => /post/i.test(p.name) && p.hits?.length);
      parts.forEach((p) => p.solid.delete());
      assert.deepEqual(wrong.map((p) => p.name + ' ' + JSON.stringify(p.hits)), []);
    });
