// Shop fronts, porches, side buildings, set-back entrances, roof units and
// upright signs: every part one body that prints without supports, nothing
// inside another, at every scale; and the settings they refuse.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildingPaint } from '../src/building-colours.ts';
import { EXTRA_FIELDS, EXTRA_TYPES, extraFeet, frontTop } from '../src/geometry/extras.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const DOOR = { type: 'door', wall: 'front', at: 60, width: 34, height: 66 };
const BOX = { door: 'none', width: 160, depth: 120, height: 90, overhangFront: 0, wallTexture: 'brick', openings: [DOOR] };
const withParts = (b: object, fn: (parts: KitPart[]) => void) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    fn(parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
const sound = (b: object, label: string) =>
  withParts(b, (all) => {
    const parts = all.filter((p) => /^extra/.test(p.id));
    assert.ok(parts.length, label);
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (p.air && p.air.area > 3)), [], label);
    assert.deepEqual(buildingLayout(b).parts.map((p) => p.id).filter((id) => /^extra/.test(id)), [...new Set(parts.map((p) => p.id.replace(/(-front)-\d$/, '$1')))], label);
  });

test('a shop front of every shape, like the walls and painted', () => {
  for (const [shape] of [['flat'], ['step'], ['arch'], ['peak'], ['curve']]) for (const face of ['wall', 'sign']) sound({ ...BOX, wallTexture: 'panels', extras: [{ type: 'front', shape, face, text: 'SHOP' }] }, shape + ' ' + face);
  sound({ ...BOX, width: 260, extras: [{ type: 'front', text: 'AUTO PARTS' }] }, 'longer than the plate');
});
test('a porch and a side building on every wall, a set-back entrance', () => {
  for (const [i, wall] of ['front', 'back', 'left', 'right'].entries()) {
    sound({ ...BOX, plinth: 5, openings: [], extras: [{ type: 'annex', wall, roof: i % 2 ? 'flat' : 'lean', opening: ['window', 'door', 'shutter', 'none'][i], at: 60 }] }, 'side building ' + wall);
    sound({ ...BOX, openings: [], extras: [{ type: 'porch', wall, roof: ['flat', 'gable', 'curved', 'flat'][i], at: 60, height: 60 }] }, 'porch ' + wall);
  }
  sound({ ...BOX, extras: [{ type: 'recess', at: 60 }] }, 'set-back entrance');
});
test('every roof unit, and an upright sign on every wall', () => {
  sound({ ...BOX, extras: ['cooler', 'fan', 'pipes', 'hatch', 'tank', 'duct'].map((kind, i) => ({ type: 'unit', kind, x: 30 + (i % 3) * 50, y: 30 + Math.floor(i / 3) * 50 })) }, 'units');
  for (const [i, wall] of ['front', 'back', 'left', 'right'].entries()) sound({ ...BOX, extras: [{ type: 'blade', wall, shape: ['round', 'arrow', 'square', 'round'][i], text: 'MOTEL' }] }, 'sign ' + wall);
});
test('at 1:24 and 1:64 they build as they do at 1:32', () => {
  const b = { ...BOX, extras: [{ type: 'annex', wall: 'right', at: 60, width: 80, depth: 50, height: 62 }, { type: 'unit', kind: 'tank', x: 60, y: 60 }, { type: 'front', shape: 'step', rise: 26, text: 'CAFE' }] };
  for (const scale of [24, 64] as const) {
    const s = scaleBuilding(validateBuilding(b), scale) as typeof BOX & { extras: { width: number }[] };
    assert.ok(Math.abs(s.extras[0].width - (80 * 32) / scale) < 0.2, 'scaled ' + s.extras[0].width);
    withParts(s, (parts) => assert.equal(parts.filter((p) => /^extra/.test(p.id)).every((p) => { const d = p.solid.decompose(); d.forEach((q) => q.delete()); return d.length === 1; }), true));
  }
});
test('a front is highest in the middle and the same on both sides', () => {
  assert.equal(frontTop('step', 0.5), 1);
  for (const shape of ['flat', 'step', 'arch', 'peak', 'curve']) for (const u of [0, 0.2, 0.4]) assert.ok(frontTop(shape, u) <= frontTop(shape, 0.5) && Math.abs(frontTop(shape, u) - frontTop(shape, 1 - u)) < 1e-9, shape);
});
test('settings that cannot be are refused, with the reason', () => {
  const no = (b: object, why: RegExp) => assert.throws(() => validateBuilding({ ...BOX, ...b }), why);
  no({ extras: [{ type: 'front' }], overhangFront: 5 }, /overhang/);
  no({ extras: [{ type: 'front' }, { type: 'front' }] }, /one shop front/);
  no({ extras: [{ type: 'unit' }], roof: 'gable' }, /flat roof/);
  no({ extras: [{ type: 'unit', x: 158 }] }, /edge of the roof/);
  no({ extras: [{ type: 'recess', wall: 'left' }] }, /put a door there/);
  no({ extras: [{ type: 'porch', height: 60 }] }, /across the door/);
  no({ openings: [{ type: 'window', wall: 'right', at: 60, width: 30, height: 30, sill: 30 }], extras: [{ type: 'annex', wall: 'right', at: 60 }] }, /cover a window/);
  no({ extras: [{ type: 'tower' }] }, /unknown type/);
  no({ extras: [{ type: 'porch', colour: 1 }] }, /unknown setting/);
  assert.deepEqual((validateBuilding({ ...BOX }) as Building).extras, []);
});
test('every type lists its settings, and the Planner gets what stands on the table', () => {
  for (const [id] of EXTRA_TYPES) assert.ok(EXTRA_FIELDS[id].length > 1, id);
  assert.equal(extraFeet(validateBuilding({ ...BOX, extras: [{ type: 'annex', wall: 'right', at: 60 }, { type: 'unit' }] }) as Building).length, 1);
});
test('letters on a dark sign are light', () => {
  const paint = buildingPaint({ set: 'custom', walls: 0xffffff, trim: 0x223355, doors: 0x222222 }, []);
  const p = paint({ id: 'extra-1-front', role: 'wall' } as never)!;
  assert.equal(p.trim, 0xf1efe9);
});
test('the shops and car buildings that have them build whole', () => {
  const ids = ['auto-parts-store', 'filling-station', 'drive-in-box-office', 'salvage-yard'];
  for (const id of ids) sound(BUILDING_PRESETS.find((p) => p.id === id)!.building, id);
});
