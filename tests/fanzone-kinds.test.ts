// The fanzone and farm kits, the giant shapes for a flat roof and the letters
// on a slope: sound at every scale and at the ends of their ranges.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { GIANTS } from '../src/geometry/giant-shapes.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { spanOf } from '../src/planner-buildings.ts';
import { known, overAir } from './print-checks.ts';
import { sound } from './plain-kinds.ts';

const wasm = await Module();
wasm.setup();
const KITS: Record<string, object[]> = {
  floodtower: [{}, { height: 100, width: 16, rows: 1, count: 2, ladder: false }, { height: 420, width: 44, rows: 5, count: 8 }],
  ferriswheel: [{}, { diameter: 120, count: 6, gondola: 16, text: '' }, { diameter: 225, count: 18, gondola: 40 }],
  dodgems: [{}, { width: 90, depth: 70, height: 34, count: 0, text: '' }, { width: 180, depth: 135, height: 90, count: 12 }],
  toilets: [{}, { count: 1, width: 26, height: 48 }, { count: 12, width: 48, height: 86 }],
  containerstack: [{}, { bays: 1, rows: 1, length: 70, deck: false, text: '' }, { bays: 3, rows: 2, length: 190, railing: 'lattice' }],
  farmfence: [{}, { count: 0, length: 50, height: 18, gate: 'iron' }, { count: 3, length: 138, height: 56, style: 'cross', gate: 'iron' }, { style: 'pickets', gate: 'none' }],
};
for (const [kind, inputs] of Object.entries(KITS)) {
  test(kind + ' is sound as it comes and at the ends of its ranges', () => inputs.forEach((b, i) => sound({ kind, ...b }, kind + ' ' + i)));
  test(kind + ' is sound at 1:24, 1:43 and 1:64, its counts kept', () => {
    const b = validateBuilding({ kind }) as unknown as Record<string, number>;
    for (const scale of [24, 43, 64] as const) {
      const s = scaleBuilding(b as never, scale) as Record<string, number>;
      for (const key of ['bays', 'rows', 'count']) assert.equal(s[key], b[key], key);
      sound(s, kind + ' 1:' + scale);
    }
    assert.equal(spanOf(b as never), null);
  });
}

const BOX = { width: 150, depth: 110, height: 70, door: 'none', wallTexture: 'plain', openings: [], overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
/** Builds it and hands over its extras, each one body that prints as it lies and runs into nothing. */
function extras(input: object, label: string, look?: (parts: KitPart[]) => void) {
  const b = validateBuilding(input), parts = buildGarage(wasm, b as never) as KitPart[];
  try {
    assert.deepEqual(parts.map((p) => p.id), buildingLayout(b).parts.map((p) => p.id), label);
    assert.deepEqual(checkKit(parts).filter((p) => p.hits), [], label);
    const own = parts.filter((p) => p.id.startsWith('extra'));
    for (const p of own) {
      const bodies = p.solid.decompose();
      assert.equal(bodies.length, 1, label + ' ' + p.id);
      bodies.forEach((s) => s.delete());
      assert.ok(overAir(p) <= Math.max(2, known(p)), label + ' ' + p.id + ' prints ' + overAir(p) + ' over air');
    }
    look?.(own);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
}
test('every giant shape stands on a flat roof, facing any way, at every scale', () => {
  for (const [i, [shape]] of GIANTS.entries()) {
    const faces = ['front', 'right', 'back', 'left'][i % 4], b = { ...BOX, roof: 'flat', extras: [{ type: 'giant', shape, faces, height: 50, x: 75, y: 55 }] };
    extras(b, shape);
    extras({ ...b, extras: [{ ...b.extras[0], height: 20 }] }, shape + ' small');
    for (const scale of [24, 64] as const) extras(scaleBuilding(validateBuilding(b) as never, scale), shape + ' 1:' + scale);
  }
  const no = (more: object, say: RegExp) => assert.throws(() => validateBuilding({ ...BOX, roof: 'flat', ...more }), say);
  no({ roof: 'gable', extras: [{ type: 'giant' }] }, /flat roof/);
  no({ extras: [{ type: 'giant', x: 5 }] }, /edge of the roof/);
  no({ extras: [{ type: 'giant', x: 75, y: 55 }, { type: 'unit', x: 75, y: 55 }] }, /runs into/);
});
test('a letter board lies on the slope over any wall, on tiles too, and prints flat', () => {
  const board = { type: 'roofsign', at: 60, up: 12, width: 80, height: 18, text: 'CAFE' };
  for (const roofTexture of ['plain', 'tile', 'metal', 'shingle', 'seam'])
    for (const [roof, more, walls] of [['gable', { ridge: 'width' }, ['front', 'back']], ['gable', { ridge: 'depth' }, ['left', 'right']], ['hip', {}, ['front']], ['slope', { rises: 'back' }, ['front']]] as const)
      for (const wall of walls) {
        const at = wall === 'left' || wall === 'right' ? 55 : 75;
        extras({ ...BOX, roof, pitch: 32, roofTexture, ...more, extras: [{ ...board, wall, at, width: 60 }] }, roof + ' ' + wall + ' ' + roofTexture, ([p]) => {
          const flat = p.solid.rotate([0, 0, p.turn![0]]).rotate([p.turn![1], 0, 0]), { min, max } = flat.boundingBox();
          assert.ok(max[2] - min[2] < 4 && Math.abs(max[0] - min[0] - 60) < 0.05 && Math.abs(max[1] - min[1] - 18) < 0.05, 'flat ' + wall);
          flat.delete();
        });
      }
  for (const scale of [24, 64] as const) extras(scaleBuilding(validateBuilding({ ...BOX, roof: 'gable', ridge: 'width', pitch: 32, extras: [{ ...board, at: 75 }] }) as never, scale), 'board 1:' + scale);
  const no = (more: object, say: RegExp) => assert.throws(() => validateBuilding({ ...BOX, roof: 'gable', ridge: 'width', pitch: 32, ...more }), say);
  no({ roof: 'flat', extras: [board] }, /sloped roof/);
  no({ extras: [{ ...board, wall: 'left', at: 55 }] }, /one flat slope/);
  no({ extras: [{ ...board, up: 60 }] }, /one flat slope/);
  no({ roof: 'slope', rises: 'back', pitch: 20, extras: [{ ...board, up: 105 }] }, /one flat slope/);
  no({ extras: [{ ...board, at: 20 }] }, /past the end of the roof/);
});
test('low relief keeps a giant shape and roof letters where they fit, and builds without them where not', () => {
  const shallow = (b: object) => lowRelief(validateBuilding({ ...BOX, ...b }) as never), types = (r: ReturnType<typeof shallow>) => r.building.extras.map((e) => e.type);
  const big = { type: 'giant', shape: 'doughnut', faces: 'front', height: 60, x: 75, y: 70 }, sign = { type: 'roofsign', wall: 'front', at: 75, up: 8, width: 80, height: 18, text: 'CAFE' };
  const kept = shallow({ roof: 'flat', extras: [big] });
  assert.deepEqual(types(kept), ['giant']);
  assert.equal(kept.building.extras[0].y, 22.5);
  extras(kept.building, 'giant in low relief');
  assert.deepEqual(types(shallow({ roof: 'flat', extras: [{ ...big, shape: 'burger', height: 90 }] })), []);
  const roof = { roof: 'gable', ridge: 'width', pitch: 32 };
  assert.deepEqual(types(shallow({ ...roof, extras: [sign] })), ['roofsign']);
  const none = shallow({ ...roof, extras: [{ ...sign, up: 40 }] });
  assert.deepEqual(types(none), []);
  assert.ok(none.dropped.includes('what stood on the roof'));
});
