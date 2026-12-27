// Flat roofs finished as such: felt on the steps too, joints under the top, a raised edge. At every scale, with
// random settings, each part one body, nothing in mid-air and nothing in the place of another part.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { detailed, simple } from '../src/building-detail.ts';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { takesKerb } from '../src/trim-roof-fields.ts';
import { KERB, hidesSeams, skinOf } from '../src/geometry/trim-flat.ts';
import type { Building } from '../src/geometry/building.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const built = <T>(b: object, look: (parts: ReturnType<typeof buildGarage>) => T): T => {
  const parts = buildGarage(wasm, b, PLATE);
  try {
    return look(parts);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const flat = (more: object) => validateBuilding({ width: 260, depth: 180, height: 70, roof: 'flat', flatFinish: true, roofKerb: 2.5, upper: [{ width: 180, depth: 110, height: 50, x: 30, y: 40 }], ...more });
const sound = (b: Building, label: string) =>
  built(b, (parts) => {
    for (const p of parts.filter((q) => /^(roof|floor\d+)(-\d+|-frame)?$/.test(q.id))) {
      const bodies = p.solid.decompose();
      assert.equal(bodies.length, 1, label + ': ' + p.name + ' in one body');
      bodies.forEach((q) => q.delete());
    }
    return checkKit(parts, null).filter((f) => f.air || f.hits).map((f) => f.name + ' ' + JSON.stringify([f.air, f.hits]));
  });
/** Nothing that was not so without the finish: a tall door can touch the floor frame over it at a small scale. */
const noWorse = (b: Building, label: string) => {
  const found = sound(b, label);
  if (found.length) assert.deepEqual(found, sound({ ...b, flatFinish: undefined, roofKerb: undefined } as Building, label), label);
};

test('a flat roof left alone keeps no setting of the finish; a wrong one is refused', () => {
  const b = validateBuilding({ roof: 'flat', flatFinish: false, roofKerb: 0 }) as Building;
  assert.ok(!('flatFinish' in b) && !('roofKerb' in b));
  assert.throws(() => validateBuilding({ flatFinish: 'yes' }), /flat roofs/);
  for (const roofKerb of [KERB.most + 1, 0.2, NaN, '3']) assert.throws(() => validateBuilding({ roofKerb }), /raised edge/);
});

test('from above, no slot, tab or seam cut shows deeper than the felt lines', () => {
  assert.ok(hidesSeams(3) && !hidesSeams(1.6));
  const open = (b: object) =>
    built(b, (parts) => {
      // How much of the top of the floor of storey 2, half a skin down, is not there.
      const floors = parts.filter((p) => /^floor2(-\d+)?$/.test(p.id));
      assert.ok(floors.length > 1, 'cut in pieces');
      let area = 0, ends = 0;
      for (const p of floors) {
        const { max } = p.solid.boundingBox(), top = (b as { roofKerb?: number }).roofKerb ? max[2] - (b as { roofKerb: number }).roofKerb : max[2], slice = p.solid.slice(top - skinOf(3) + 0.15);
        area += slice.area();
        ends += slice.numVert();
        slice.delete();
      }
      return { area, ends };
    });
  const done = open(flat({})), plain = open(flat({ flatFinish: undefined, roofKerb: undefined }));
  assert.ok(done.area > plain.area, done.area + ' > ' + plain.area);
  assert.ok(done.ends < plain.ends, 'straight seams: ' + done.ends + ' < ' + plain.ends);
});

for (const scale of [24, 32, 43, 64] as const)
  test('1:' + scale + ': finished flat roofs with random settings are sound', () => {
    let seed = scale;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
    let made = 0;
    for (let i = 0; i < 40 && made < 6; i++) {
      const W = 110 + r() * 170, D = 90 + r() * 120, w = W * (0.45 + r() * 0.5), d = D * (0.45 + r() * 0.5);
      const input = {
        width: Math.round(W), depth: Math.round(D), height: Math.round(45 + r() * 30), roof: 'flat', flatFinish: true, roofKerb: Math.round((1 + r() * 8) * 10) / 10, roofRailing: r() < 0.2,
        cornice: pick([0, 0, 5]), sign: pick(['none', 'billboard']), signWidth: 60, signHeight: 14, signText: 'PITS', gutters: r() < 0.3, wallTexture: pick(['plain', 'brick']),
        upper: r() < 0.75 ? [{ width: Math.round(w), depth: Math.round(d), height: 45, x: Math.round((W - w) * r()), y: Math.round((D - d) * r()) }] : [],
      };
      let b: Building;
      try {
        b = scaleBuilding(validateBuilding(input) as never, scale) as Building;
      } catch {
        continue; // a combination the maker refuses with a reason
      }
      made++;
      noWorse(b, JSON.stringify(input));
    }
    assert.ok(made >= 4, String(made));
  });

test('a building on legs with a sign at the edge: the raised edge makes room', () => assert.deepEqual(sound(validateBuilding(BUILDING_PRESETS.find((p) => p.id === 'timing')!.building) as Building, 'timing'), []));

test('Detailed finishes a flat roof and Simple takes it off', () => {
  const b = detailed(validateBuilding({ roof: 'flat' }) as Building) as Building & { flatFinish?: true; roofKerb?: number };
  assert.ok(b.flatFinish && b.roofKerb);
  const s = simple(b) as typeof b;
  assert.ok(!s.flatFinish && !s.roofKerb);
});

test('the field of the raised edge shows only where there can be one', () => {
  const of = (id: string) => validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building);
  assert.ok(takesKerb(of('garage')) && takesKerb(of('power-station')));
  // A railing round its roof, and no step under it.
  assert.ok(!takesKerb(of('corner-shop')));
  assert.ok(!takesKerb({ ...of('garage'), roof: 'gable' }));
});
