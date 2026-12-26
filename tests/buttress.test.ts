// Buttresses against a wall: each one body that prints on its side without
// supports, stands on the table and runs into nothing, at every scale; clear of
// windows, the roof and steel columns, or refused with what to do instead.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buttressPlan } from '../src/geometry/buttress.ts';
import { buildGarage, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const HOUSE = { door: 'none', width: 180, depth: 160, height: 90, ...FLAT, wallTexture: 'plain', openings: [] };
const row = (more: object = {}, house: object = {}) => ({ ...HOUSE, ...house, extras: [{ type: 'buttress', wall: 'right', at: 80, ...more }] });
const sound = (b: object, label: string, look: (parts: KitPart[]) => void = () => {}) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const parts = all.filter((p) => /^extra/.test(p.id));
    assert.ok(parts.length, label);
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (/^extra/.test(p.id) && (p.thin || (p.air && p.air.area > 3)))), [], label);
    for (const p of parts) if (!/-b$/.test(p.id)) assert.ok(Math.abs(p.solid.boundingBox().min[2]) < 1e-6, label + ': ' + p.name + ' stands on the table');
    look(parts);
  } finally {
    for (const p of all) p.solid.delete();
  }
};

test('every shape and face, at every scale', () => {
  for (const scale of [24, 32, 43, 64] as const)
    for (const [stages, face] of [['1', 'stone'], ['2', 'brick'], ['0', 'plain'], ['2', 'stone'], ['0', 'brick']])
      sound(scaleBuilding(validateBuilding(row({ stages, face })), scale), [stages, face, '1:' + scale].join(' '), (parts) => assert.equal(parts.length, 3));
});
test('against every wall, past bricks, a plinth, corner stones and bands of two storeys', () => {
  for (const wall of ['front', 'back', 'left', 'right'])
    sound(row({ wall, height: 130 }, { wallTexture: 'brick', plinth: 5, quoins: true, bands: true, cornice: 4, upper: [{ height: 60, wallTexture: 'brick', openings: [] }] }), wall);
});
test('higher than the plate they come in two pieces', () => {
  sound(row({ height: 230, count: '1' }, { height: 150, upper: [{ height: 90, openings: [] }] }), 'tall', (parts) => assert.equal(parts.length, 2));
});
test('what cannot be is refused, with what to do instead', () => {
  const refused = (b: object, why: RegExp) => assert.throws(() => validateBuilding(b), why);
  refused(row({}, { openings: [{ type: 'window', wall: 'right', at: 80, width: 30, height: 40, sill: 20 }] }), /across a window or a door: put the middle of the row at \d+ mm/);
  refused(row({ spacing: 100 }), /past the end of the wall: take fewer/);
  refused(row({ spacing: 9 }), /run into each other/);
  // Past a balcony all round, the way up or whatever else stands out, there has to be something left of it.
  assert.throws(() => buttressPlan({ wall: 'front', count: '1', at: 50, spacing: 50, width: 10, reach: 6, height: 60, stages: '1', face: 'plain', paint: 'wall' }, { levels: [{ floor: 6, eave: 90 }], out: () => 5 } as never), /reach out at least 7\.7 mm/);
  refused(row({ height: 160 }), /reach the roof/);
  refused(row({}, { standType: 'legs', standHeight: 40 }), /stands on the table/);
  refused({ ...row({}), extras: [...row({}).extras, { type: 'porch', wall: 'right', at: 80, width: 44 }] }, /runs into/);
});
test('settings are kept, and a saved building opens as it was', () => {
  const b = validateBuilding(row({ count: '5', spacing: 30 })) as Building;
  assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b);
});
