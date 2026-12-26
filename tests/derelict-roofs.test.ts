// Damage to a roof: tiles gone, rafters bare, a corner down, on every kind of
// roof that can have it and beside whatever stands on one.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit } from './print-checks.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const BOX = { width: 130, depth: 100, height: 50, door: 'none', openings: [], wallTexture: 'plain' };
const build = <T>(b: object, look: (parts: KitPart[]) => T): T => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    return look(parts);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const roofVolume = (parts: KitPart[]) => parts.filter((p) => /^roof(?!.*frame)/.test(p.id)).reduce((s, p) => s + p.solid.volume(), 0);
/** The damaged building is sound, has the parts it had, and less roof; no panel starts in mid-air. */
const sound = (b: object, label: string) => {
  const whole = build({ ...b, roofDamage: null }, (parts) => ({ ids: parts.map((p) => p.id), volume: roofVolume(parts) }));
  build(b, (parts) => {
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(parts.map((p) => p.id).filter((id) => /^roof/.test(id) && !whole.ids.includes(id)).filter((id) => !/frame/.test(id)), [], label + ': the same panels');
    assert.ok(roofVolume(parts) < whole.volume, label + ': less roof');
    for (const c of printCheck(parts.filter((p) => /^roof/.test(p.id)))) assert.ok((c.air?.area ?? 0) < 1, label + ': ' + c.name + ' starts in mid-air');
  });
};
const MIX = { missing: 20, bare: 30, bareFrom: 'back', corner: 'front-right', cornerSize: 26, pattern: 3 };
const ROOFS: [string, object][] = [
  ['slope', { roof: 'slope', pitch: 15, roofTexture: 'metal' }], ['gable', { roof: 'gable', pitch: 32, roofTexture: 'slates' }], ['hip', { roof: 'hip', pitch: 30, roofTexture: 'tile' }], ['gambrel', { roof: 'gambrel', breakAt: 24, roofTexture: 'shingle' }],
  ['mansard', { roof: 'mansard', breakAt: 24, roofTexture: 'plain' }], ['sawtooth', { roof: 'sawtooth', roofTexture: 'seam' }], ['flat', { roof: 'flat', felt: true }],
];
for (const [name, more] of ROOFS)
  test('a ' + name + ' roof with all three kinds of damage is sound at every scale', () => {
    for (const scale of [24, 32, 43, 64] as const) {
      const b = { ...BOX, ...more, roofDamage: MIX };
      sound(scale === 32 ? b : scaleBuilding(b, scale), name + ' 1:' + scale);
    }
  });

test('each kind of damage by itself, and the whole roof bare', () => {
  for (const roofDamage of [{ missing: 5 }, { missing: 90 }, { bare: 100 }, { bare: 40, bareFrom: 'left' }, ...['front-left', 'front-right', 'back-left', 'back-right'].map((corner) => ({ corner, cornerSize: 30 }))])
    sound({ ...BOX, roof: 'gable', pitch: 30, roofTexture: 'tile', roofDamage }, JSON.stringify(roofDamage));
});

test('chimneys, dormers, rooflights, gutters and steel frames inside go with it', () => {
  const big = { ...BOX, width: 180, depth: 140, height: 70, roof: 'gable', pitch: 38, roofTexture: 'slates' };
  const plain = { ...big, chimney: { x: 40, y: 40, width: 14, depth: 12, height: 20 }, gutters: true, steel: { spacing: 45 }, roofDamage: { missing: 40, bare: 45, bareFrom: 'back' } };
  sound(plain, 'chimney, gutters, steel');
  sound({ ...big, dormers: [{ x: 28, y: 70, width: 28, height: 20 }], roofDamage: { missing: 50, bare: 60 } }, 'dormer');
  sound({ ...big, rooflights: [{ x: 130, y: 70, width: 22, depth: 26 }], roofDamage: { missing: 60, bare: 100 } }, 'rooflight');
});

test('units, a railing and lettering on the roof stay on tiles', () => {
  const flat = { ...BOX, width: 180, depth: 140, roof: 'flat', roofDamage: { missing: 70, bare: 100 } };
  sound({ ...flat, extras: [{ type: 'unit', kind: 'cooler', x: 90, y: 70 }] }, 'a unit');
  sound({ ...flat, roofRailing: true, overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 }, 'a railing');
  sound({ ...BOX, width: 180, depth: 140, roof: 'gable', pitch: 35, roofTexture: 'tile', ridge: 'width', extras: [{ type: 'roofsign', wall: 'front', at: 90, text: 'TYRES' }], roofDamage: { missing: 70 } }, 'lettering');
});

test('a roof in pieces, and one over an upper storey', () => {
  sound({ ...BOX, width: 320, depth: 230, roof: 'flat', roofDamage: { missing: 25, bare: 40, corner: 'back-left', cornerSize: 60 } }, 'a large flat roof');
  sound({ ...BOX, roof: 'gable', pitch: 30, roofTexture: 'tile', upper: [{ height: 44, width: 110, depth: 90, x: 10, y: 5, openings: [] }], roofDamage: MIX }, 'upstairs');
});

test('it grows and shrinks with the building, its amounts do not', () => {
  const small = (validateBuilding(scaleBuilding({ ...BOX, roof: 'gable', roofDamage: MIX }, 64)) as Building).roofDamage!;
  assert.deepEqual([small.missing, small.bare, small.pattern, small.cornerSize], [20, 30, 3, 13]);
});

test('what a roof cannot have is refused in plain words', () => {
  const refused = (more: object, damage: object, what: RegExp) => assert.throws(() => validateBuilding({ ...BOX, roof: 'gable', pitch: 30, ...more, roofDamage: damage }), what);
  refused({}, { holes: 3 }, /unknown setting: holes/);
  refused({}, { missing: 95 }, /0 to 90 %/);
  refused({}, { bare: -1 }, /0 to 100 %/);
  refused({}, { bare: 10, bareFrom: 'top' }, /side of the roof/);
  refused({}, { corner: 'middle' }, /corner of the roof/);
  refused({}, { missing: 10, pattern: 2.5 }, /whole number/);
  refused({}, { corner: 'front-left', cornerSize: 60 }, /at most 50 mm/);
  refused({ gutters: true }, { corner: 'front-left', cornerSize: 20 }, /gutters/);
  refused({ leaveOut: ['roof'] }, { missing: 10 }, /left off/);
  refused({ roof: 'vault' }, { missing: 10 }, /barrel vault/);
  refused({ chimney: { x: 20, y: 20, width: 14, depth: 12, height: 20 } }, { corner: 'front-left', cornerSize: 30 }, /reaches/);
});
