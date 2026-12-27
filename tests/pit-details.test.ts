// The finer details of the pit buildings: every part one piece, laid out as
// built, nothing changed when they are off, and Simple and Detailed.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { detailed, simple } from '../src/building-detail.ts';
import { kitNotes, type KitBuilding } from '../src/building-kit.ts';
import { buildGarage, buildingLayout, validateBuilding, type Building, type PosedPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import type { PitModule } from '../src/geometry/pit-module.ts';
import type { PitBays } from '../src/geometry/pit-bays.ts';
import type { Manifold } from '../src/types.ts';
const wasm = await Module();
wasm.setup();

type Part = PosedPart & { id: string; name: string; solid: Manifold };
const FULL = { door: 'windows', panes: 4, transom: true, lines: true, felt: true, ends: true, rear: true, units: true };
const module = (more: object = {}) => validateBuilding({ kind: 'pitmodule', ...more }) as unknown as PitModule;
const bays = (more: object = {}) => validateBuilding({ kind: 'pitbays', ...more }) as unknown as PitBays;
const withParts = (b: object, fn: (parts: Part[]) => void) => {
  const parts = buildGarage(wasm, b as Building) as unknown as Part[];
  try {
    fn(parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
const lipsOnly = (parts: Part[]) => (checkKit(parts) as { id: string; thin?: unknown; clash?: unknown }[]).filter((f) => !(f.thin && /^rail-/.test(f.id)));

for (const [name, b] of [
  ['a pit building', module({ ...FULL, columns: true, deepen: 6 })],
  ['one bay with a name board', module({ ...FULL, bays: 1, columns: true, deepen: 2, numbers: false, text: 'PADDOCK' })],
  ['a pit lane of every kind of bay', bays({ ...FULL, types: ['single', 'box', 'podium', 'single'] })],
  ['a pit lane without pillars', bays({ ...FULL, types: ['box', 'single'], pillars: false })],
] as const)
  test(name + ' with every detail: each part one piece, as laid out, none in another', () => {
    withParts(b, (parts) => {
      assert.deepEqual(parts.map((p) => p.id + ' ' + p.name).sort(), buildingLayout(b as unknown as Building).parts.map((p) => p.id + ' ' + p.name).sort());
      for (const p of parts) {
        const bodies = p.solid.decompose();
        bodies.forEach((x) => x.delete());
        assert.equal(bodies.length, 1, p.id);
      }
      // A railing can have a narrow bit; nothing else may be found.
      assert.deepEqual(lipsOnly(parts), []);
    });
  });

test('a pit building saved before the details is as it was', () => {
  for (const [b, volume] of [[module(), 902354.5], [bays(), 1386489]] as const)
    // But for its railings, drawn finer since, and the tabs between its bays, against the inside of the wall since.
    withParts(b, (parts) => assert.ok(Math.abs(parts.filter((p) => !/rail|^roof(back|left|right)/.test(p.id)).reduce((s, p) => s + p.solid.volume(), 0) - volume) < 2));
});

test('Detailed gives a pit building its details and Simple takes them off', () => {
  for (const b of [module(), bays({ types: ['box', 'single'] })]) {
    const fine = detailed(b as unknown as Building) as unknown as PitModule;
    assert.equal(fine.door, 'windows');
    assert.ok(fine.panes === 4 && fine.transom && fine.lines && fine.felt && fine.ends && fine.rear && fine.units);
    assert.deepEqual(simple(fine as unknown as Building), { ...b, door: 'roller' });
  }
  // A long name on the deep fascia: the fascia stays as it is when the shallow one is too low for it.
  const named = module({ numbers: false, deepen: 14, doorHeight: 40, text: 'GRAND PRIX' });
  assert.equal((simple(named as unknown as Building) as unknown as PitModule).text, 'GRAND PRIX');
});

test('details that do not fit are refused in plain words', () => {
  assert.throws(() => withParts(module({ bayWidth: 60, doorWidth: 30, panes: 8 }), () => {}), /too many panes/);
  assert.throws(() => module({ panes: 2.5 }), /panes/);
  assert.throws(() => module({ door: 'glass' }), /door/);
  // A fascia deeper than there is room for stops 2 mm over the doors.
  const low = (deepen: number) => { let v = 0; withParts(module({ bays: 1, deepen, doorHeight: 57, numbers: false }), (parts) => (v = parts[0].solid.volume())); return v; };
  assert.ok(Math.abs(low(14) - low(6)) < 1e-6);
});

test('the notes tell where the back doors, the windows and the roof units go', () => {
  const b = bays({ ...FULL });
  const text = kitNotes('Pits', b as unknown as KitBuilding, buildingLayout(b as unknown as Building).parts, {});
  assert.match(text, /Glue a back door/);
  assert.match(text, /cooling unit/);
  assert.doesNotMatch(kitNotes('Pits', bays() as unknown as KitBuilding, [], {}), /back door|cooling/);
});

for (const id of ['pitrow', 'pit-modern', 'pit-building', 'pit-row-modern', 'pit-boxes', 'pit-tower'])
  test('the standard ' + id + ' can be made at 1:43 and 1:64, and prints clean', () => {
    const b = validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building) as Building;
    for (const k of [43, 64] as const) assert.doesNotThrow(() => validateBuilding(scaleBuilding(b as Parameters<typeof scaleBuilding>[0], k)), '1:' + k);
    withParts(b, (parts) => assert.deepEqual(lipsOnly(parts), []));
  });
