// Empty buildings: windows and doors boarded up, bricked up or broken, and
// damage to a roof. Every part one body that prints without supports, fits the
// plate and runs into nothing, at every scale; the same settings always give
// the same damage; what cannot be is refused; and a building without them is
// what it always was. Roofs with other things on them: derelict-roofs.test.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { presetColours } from '../src/building-presets.ts';
import { DERELICT_COLOURS, DERELICT_IDS, DERELICT_PRESETS } from '../src/building-presets-derelict.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const SCALES = [24, 32, 43, 64] as const;
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const sound = (b: object, label: string, look: (parts: KitPart[]) => void = () => {}) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    checkKit(parts, PLATE, label + ': ');
    look(parts);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const volumes = (b: object) => {
  let out: Record<string, number> = {};
  sound(b, 'volumes', (parts) => (out = Object.fromEntries(parts.map((p) => [p.id, Math.round(p.solid.volume() * 1000) / 1000]))));
  return out;
};
const at = (b: object, scale: (typeof SCALES)[number]) => (scale === 32 ? b : scaleBuilding(b, scale));
/** A window of every shape and make, and two doors. */
const OPENINGS = [
  { wall: 'front', type: 'window', at: 30, width: 32, height: 34, sill: 22, sash: 'sash', across: 2, up: 4, ledge: true, lintel: true, head: 'bricks' },
  { wall: 'front', type: 'window', at: 80, width: 30, height: 40, sill: 18, sash: 'industrial', across: 3, up: 4, shape: 'arch', lintel: true, head: 'keystone' },
  { wall: 'front', type: 'window', at: 132, width: 34, height: 32, sill: 22, frame: true, across: 3, up: 2 },
  { wall: 'back', type: 'window', at: 40, width: 28, height: 28, sill: 26, shape: 'round', across: 2, up: 2, frame: true },
  { wall: 'back', type: 'window', at: 110, width: 60, height: 32, sill: 24, across: 4, up: 2, ledge: true },
  { wall: 'left', type: 'door', at: 40, width: 24, height: 52, jambs: true, lintel: true, leaf: 'glazed' },
  { wall: 'right', type: 'door', at: 50, width: 26, height: 52, lintel: true, leaf: 'fanlight' },
];
const HOUSE = { width: 170, depth: 90, height: 74, door: 'none', roof: 'flat', wallTexture: 'brick', ...FLAT, openings: OPENINGS };
const inState = (state: string | null, more: object = {}, house: object = HOUSE) => ({ ...house, openings: OPENINGS.map((o, i) => (state ? { ...o, state, statePattern: i + 1, ...more } : o)) });

for (const state of ['boarded', 'bricked', 'broken'])
  test('openings ' + state + ' print as sound parts at every scale, frames, arches, ledges and lintels and all', () => {
    for (const scale of SCALES) sound(at(inState(state), scale), state + ' 1:' + scale);
    sound(inState(state, state === 'bricked' ? { stateFill: 'block' } : {}, { ...HOUSE, wallTexture: 'plain' }), state + ' in a plain wall');
  });

test('a boarded or bricked opening is one with the wall; a broken window is a part of its own', () => {
  const ids = (b: object) => Object.keys(volumes(b)).filter((id) => /^(sash|frame)-/.test(id));
  assert.deepEqual(ids(inState('boarded')), []);
  assert.deepEqual(ids(inState('bricked')), []);
  assert.ok(ids(inState('broken')).length >= 5);
  const plain = volumes(inState(null)), bricked = volumes(inState('bricked'));
  assert.ok(bricked.front > plain.front, 'the holes are filled');
});

test('they go with shutters and awnings, walls that lean out and a storey above', () => {
  const each = (state: string) => [
    { wall: 'front', type: 'window', at: 34, width: 24, height: 30, sill: 22, shutters: true, state },
    { wall: 'front', type: 'window', at: 88, width: 34, height: 30, sill: 20, sash: 'shop', awning: 14, state },
    { wall: 'front', type: 'window', at: 138, width: 26, height: 32, sill: 20, sash: 'sash', head: 'bricks', lintel: true, state },
  ];
  for (const state of ['boarded', 'bricked', 'broken'])
    sound({ ...HOUSE, openings: each(state), upper: [{ height: 50, lean: 12, openings: [{ wall: 'front', type: 'window', at: 80, width: 36, height: 24, sill: 14, frame: true, state }] }] }, state);
});

test('the same settings give the same damage, another number another', () => {
  const one = (statePattern: number, pattern: number) => volumes({ ...HOUSE, openings: [{ ...OPENINGS[0], state: 'boarded', statePattern }], roofDamage: { missing: 30, pattern } });
  const a = one(3, 4), b = one(5, 6);
  assert.deepEqual(one(3, 4), a);
  assert.notEqual(a.front, b.front);
  assert.notEqual(a.roof, b.roof);
});

test('as new saves nothing, and what cannot be is refused in plain words', () => {
  const [o] = (validateBuilding({ ...HOUSE, openings: [{ ...OPENINGS[0], state: 'none', statePattern: 7, stateFill: 'brick' }], roofDamage: { missing: 0, bare: 0, corner: 'none' } }) as Building).openings;
  assert.ok(!('state' in o) && !('statePattern' in o) && !('stateFill' in o));
  assert.equal((validateBuilding({ ...HOUSE, roofDamage: { missing: 0 } }) as Building).roofDamage, null);
  const refused = (more: object, what: RegExp) => assert.throws(() => validateBuilding({ ...HOUSE, openings: [{ ...OPENINGS[0], ...more }] }), what);
  refused({ state: 'burnt' }, /state from the list/);
  refused({ state: 'boarded', statePattern: 100 }, /whole number from 1 to 99/);
  refused({ state: 'boarded', statePattern: 1.5 }, /whole number/);
  refused({ state: 'bricked', stateFill: 'gold' }, /bricks or concrete blocks/);
  refused({ state: 'boarded', counter: true }, /counter or a flap/);
  assert.throws(() => validateBuilding({ ...HOUSE, openings: [{ ...OPENINGS[5], leaf: 'planks', state: 'broken' }] }), /no glass to break/);
});

test('a building without them is what it always was', () => {
  // Measured before there was any of this, and before flat roofs were finished.
  const { base, front, back, left, right, 'roof-1': roof } = volumes({ ...BUILDING_PRESETS.find((p) => p.id === 'garage')!.building, flatFinish: undefined, roofKerb: undefined }) as Record<string, number>;
  const was = { front: 13864.436, back: 23932.762, left: 37514.585, right: 37514.585, roof: 36421.884 };
  void base;
  for (const [k, v] of Object.entries({ front, back, left, right, roof })) assert.ok(Math.abs(v - was[k as keyof typeof was]) < 0.01, k + ': ' + v);
});

test('the two standard buildings are sound at every scale, with colours of their own', () => {
  assert.deepEqual(DERELICT_IDS, DERELICT_PRESETS.map((p) => p.id));
  for (const p of DERELICT_PRESETS) {
    assert.ok(DERELICT_COLOURS[p.id] && presetColours(p.id), p.id + ' has colours');
    for (const scale of SCALES) sound(at(p.building, scale), p.id + ' 1:' + scale);
  }
});
