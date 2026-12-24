// The check every kit made of a table of settings goes through (plain-kind.ts).
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, printSize, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { known, overAir } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Each part one body on the plate, printing without supports but for the bridges it is known for, running into nothing and within its footprint. */
export function sound(input: object, label: string) {
  const b = validateBuilding(input) as { kind: 'openpits'; scale?: number }, parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    assert.deepEqual(parts.map((p) => p.id), buildingLayout(b).parts.map((p) => p.id), label);
    assert.deepEqual(checkKit(parts).filter((p) => p.hits || (p.air && p.air.area > 3)), [], label);
    const [x0, y0, x1, y1] = withBuilding(b as never, () => RALLY_KINDS[b.kind].footprint(b as never));
    for (const p of parts) {
      const bodies = p.solid.decompose(), size = printSize(p), { min, max } = p.solid.boundingBox();
      assert.equal(bodies.length, 1, label + ' ' + p.id);
      bodies.forEach((s) => s.delete());
      assert.ok(Math.max(size[0], size[1]) <= 190, label + ' ' + p.id + ' ' + size);
      assert.ok(overAir(p) <= Math.max(2, known(p) * (b.scale ? Math.max(1, (32 / b.scale) ** 2) : 1)), label + ' ' + p.id + ' prints ' + overAir(p) + ' over air');
      assert.ok(min[2] > -0.01 && min[0] > x0 - 0.1 && max[0] < x1 + 0.1 && min[1] > y0 - 0.1 && max[1] < y1 + 0.1, label + ' ' + p.id + ' outside its footprint');
    }
  } finally {
    for (const p of parts) p.solid.delete();
  }
}
