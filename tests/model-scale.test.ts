// A building at another scale: the same building smaller or larger, its
// thicknesses and its 1:32 details too; counts, angles and joints as they were.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { KIT, buildGarage, printSize, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { BASE_SCALE, checkScale, scaleBuilding } from '../src/geometry/model-scale.ts';
import { propOf } from '../src/geometry/props.ts';
import { withBuilding } from '../src/geometry/thickness.ts';

const wasm = await Module();
wasm.setup();
const near = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= tol;
const built = (b: object) => buildGarage(wasm, validateBuilding(b)) as KitPart[];
const free = (parts: KitPart[]) => parts.forEach((p) => p.solid.delete());

test('a scale is 1:24, 1:32, 1:43 or 1:64, kept with the building; 1:32 is none', () => {
  assert.equal(checkScale(undefined), null);
  assert.equal(checkScale(32), null);
  assert.equal(checkScale(43), 43);
  assert.throws(() => checkScale(50), /Choose a scale: 1:24, 1:32, 1:43, 1:64/);
  assert.equal((validateBuilding({ scale: 43 }) as Building).scale, 43);
  assert.equal((validateBuilding({ scale: 32 }) as Building).scale, undefined);
});

test('the garage at 1:43: every length and thickness times 32/43, its panes and pitch as they were', () => {
  const b = validateBuilding(BUILDING_PRESETS.find((p) => p.id === 'classic')!.building) as Building;
  const s = scaleBuilding(b, 43);
  const k = 32 / 43;
  assert.equal(s.scale, 43);
  assert.ok(near(s.width, b.width * k) && near(s.height, b.height * k));
  assert.equal(s.pitch, b.pitch);
  assert.deepEqual(s.openings.map((o: { across?: number }) => o.across), b.openings.map((o) => (o as { across?: number }).across));
  assert.ok(near(s.thickness.wall, 3 * k) && near(s.thickness.roof, 3 * k));
  assert.equal(s.play, b.play, 'the joints fit as they did');
  // Back to 1:32: the building as it was, no thicknesses of its own.
  const back = scaleBuilding(validateBuilding(s), BASE_SCALE);
  assert.equal(back.scale, undefined);
  assert.equal(back.thickness, undefined);
  assert.ok(near(back.width, b.width) && near(back.depth, b.depth) && near(back.height, b.height));
  // Built: the walls as thick as scaled, the 1:32 details (a frame's width) and props in proportion.
  // (A plain garage: the classic's walls have relief standing out of them.)
  const parts = built(scaleBuilding(validateBuilding({}), 43));
  assert.ok(near(printSize(parts.find((p) => p.id === 'front')!)[2], 3 * k, 0.05));
  free(parts);
  withBuilding({ scale: 43 }, () => {
    assert.ok(near(KIT.trim, 3 * k, 1e-9), 'a frame 3 mm wide at 1:32');
    assert.equal(KIT.play, 0.2, 'the clearance stays');
    assert.ok(near(propOf('tyre-stack')!.size[2], 24 * k, 1e-9), 'a stack of tyres in proportion');
  });
  assert.equal(KIT.trim, 3);
});

test('one building of every kind builds at 1:43 and 1:64; at 1:24 a limit drawn for 1:32 grows with it', () => {
  const kinds = new Map<string, object>();
  for (const p of BUILDING_PRESETS) {
    const b = p.building as { kind?: string };
    if (!kinds.has(b.kind ?? 'standard')) kinds.set(b.kind ?? 'standard', b);
  }
  for (const to of [43, 64] as const)
    for (const [kind, b] of kinds) {
      const parts = built(scaleBuilding(validateBuilding(b), to));
      assert.ok(parts.length && parts.every((p) => !p.solid.isEmpty()), kind + ' at 1:' + to);
      free(parts);
    }
  // A sign 180 mm long at most at 1:32 may be 240 mm at 1:24.
  assert.throws(() => validateBuilding({ sign: 'fascia', signText: 'X', signWidth: 200 }), /Sign width must be between 1 and 180/);
  assert.doesNotThrow(() => validateBuilding({ sign: 'fascia', signText: 'X', signWidth: 200, width: 220, scale: 24 }));
});

test('the kit notes name the scale a building is made for, when it is not 1:32', async () => {
  const { kitNotes } = await import('../src/building-kit.ts');
  const { buildingLayout } = await import('../src/geometry/building.ts');
  const at43 = validateBuilding(scaleBuilding(validateBuilding({}), 43));
  assert.match(kitNotes('Shed', at43 as never, buildingLayout(at43).parts, {}), /^Shed · SlotForge Foundry building kit · made for 1:43\n/);
  assert.match(kitNotes('Shed', validateBuilding({}) as never, buildingLayout({}).parts, {}), /^Shed · SlotForge Foundry building kit\n/);
});

test('limits at another scale read to a hundredth; an unset thickness is the kit own at any scale', () => {
  assert.throws(() => validateBuilding({ width: 0, scale: 24 }), /Width must be between 1.33 and 2000 mm/);
  assert.throws(() => validateBuilding({ width: 0, scale: 43 }), /Width must be between 0.74 and 1116.28 mm/);
  // At 1:43 with its walls left at the kit's 3 mm: at 1:32 they are 3 × 43/32.
  const s = scaleBuilding(validateBuilding({ scale: 43 }), BASE_SCALE);
  assert.ok(near(s.thickness.wall, 4.03), 'walls ' + s.thickness.wall);
});
