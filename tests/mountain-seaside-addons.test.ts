// The add-ons of the mountain pass and the seaside, for any building: every
// choice, at four scales, where they meet the rest of a building, and what is
// refused with what to change. With them the railings they brought.
import assert from 'node:assert/strict';
import test from 'node:test';
import { roomTries } from '../src/building-room-tries.ts';
import { validateBuilding } from '../src/geometry/building.ts';
import { EXTRA_FIELDS } from '../src/geometry/extras.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { cutToDepth } from '../src/half-depth.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';

const house = (extras: object[], more: object = {}) => ({ width: 170, depth: 110, height: 66, baseHeight: 5, door: 'none', roof: 'gable', ridge: 'depth', pitch: 30, overhangFront: 12, overhangBack: 12, overhangLeft: 12, overhangRight: 12, openings: [], upper: [{ height: 78, openings: [] }], extras, ...more });
const NONE = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 }, FLAT = { roof: 'flat', ...NONE };
const EAVES = { type: 'eaves', wall: 'front' }, BALCONY = { type: 'longbalcony', wall: 'front', storey: '2', at: 85, width: 150 }, BELLS = { type: 'bellgable', wall: 'front', at: 85 }, DOCK = { type: 'cabledock', wall: 'right', storey: '2', at: 55 }, SLIP = { type: 'slipway', wall: 'left', at: 55 }, LAMP = { type: 'lightroom', x: 85, y: 55 };
const own = /^extra-/;
/** Two of what is one part each: a check needs more than one part. */
const PAIR: Record<string, string> = { bellgable: 'back', slipway: 'right' };

// Each choice of each add-on, the scales by turns.
const ALONE: [string, object, object][] = [['eaves', EAVES, {}], ['longbalcony', BALCONY, {}], ['bellgable', BELLS, NONE], ['cabledock', DOCK, {}], ['slipway', SLIP, {}], ['lightroom', LAMP, FLAT]];
for (const [type, e, more] of ALONE) for (const f of (EXTRA_FIELDS as Record<string, readonly { key: string; label: string; choices?: readonly (readonly [string, string])[] }[]>)[type]) {
  if (!f.choices || f.key === 'wall' || f.key === 'storey') continue;
  // A dozen of the many wall textures is enough here: they are tested on the walls themselves.
  const ids = f.choices.map(([id]) => id).filter((_, i) => f.choices!.length < 16 || i % 4 === 0);
  test(type + ', ' + f.label + ': every choice', () => ids.forEach((id, i) => sound(atScale(house([{ ...e, [f.key]: id }, ...(PAIR[type] ? [{ ...e, wall: PAIR[type], [f.key]: id }] : [])], more), SCALES[i % 4]), type + ' ' + f.key + ' ' + id + ' 1:' + SCALES[i % 4], own)));
}
const meets: [string, object][] = [
  ['together on one house', house([EAVES, { ...EAVES, wall: 'back', cut: 'hearts', edge: 'points' }, BALCONY, DOCK, SLIP])],
  ['on a flat roof', house([LAMP, { ...BELLS, foot: 10 }, { ...DOCK, high: 50 }], FLAT)],
  ['on a stand', house([EAVES, BALCONY, DOCK], { standType: 'legs', standHeight: 70 })],
  ['on a roof that lifts off', house([EAVES, BALCONY, SLIP], { lift: { roof: true } })],
  ['at a neighbour', house([EAVES, BALCONY, { ...SLIP, wall: 'left' }], { overhangRight: 0, joined: ['right'] })],
  ['on three storeys', house([EAVES, BALCONY, { ...BALCONY, storey: '3', railing: 'pines', held: 'beams' }, DOCK], { upper: [{ height: 78, openings: [] }, { height: 60, openings: [] }] })],
  ['on worn stone with a plinth, bands and quoins', house([EAVES, BALCONY, SLIP], { wallTexture: 'stone', wear: 60, plinth: 6, bands: true, quoins: true })],
  ['on logs', house([EAVES, BALCONY], { wallTexture: 'logs', roofTexture: 'shingle' })],
];
for (const [name, b] of meets) for (const s of SCALES) test('the add-ons ' + name + ' at 1:' + s, () => sound(atScale(b, s), name, own));
test('the add-ons at half the depth of a house against a backdrop', () => sound(cutToDepth(validateBuilding(house([{ ...EAVES }, { ...BALCONY }], { overhangBack: 0 }) as never) as never, { side: 'back', deep: 60, back: 'flat' }).building, 'half depth', own));
test('carved eaves follow each roof that has a plain edge', () => {
  for (const [roof, ridge] of [['flat', 'width'], ['slope', 'width'], ['gable', 'width'], ['gable', 'depth'], ['hip', 'width'], ['gambrel', 'depth'], ['mansard', 'width']]) for (const wall of ['front', 'left']) {
    const small = { width: 140, depth: 100, roof, ridge };
    sound(house([{ ...EAVES, wall, cut: 'clovers' }], small), roof + ' ' + wall, own);
  }
});
test('a balcony goes round what stands out of the wall under it', () => {
  const windows = [30, 85, 140].map((at) => ({ type: 'window', wall: 'front', at, width: 20, height: 26, sill: 16, shutters: true }));
  for (const s of SCALES) sound(atScale(house([BALCONY], { openings: windows }), s), 'shutters 1:' + s, own);
});
test('the railings with a pattern go wherever a railing goes', () => {
  for (const [i, style] of ['hearts', 'diamonds', 'clovers', 'pines', 'balusters', 'rounds'].entries()) sound(atScale(house([{ type: 'balcony', wall: 'front', storey: '2', at: 60, width: 60 }], { width: 120, ...FLAT, roofRailing: true, railingStyle: style }), SCALES[i % 4]), 'railing ' + style, /rail/);
});
const refuses = (extras: object[], says: RegExp, more: object = {}) => assert.throws(() => validateBuilding(house(extras, more) as never), says);
test('what does not fit is refused, with what to change', () => {
  refuses([EAVES], /reach out at least [\d.]+ mm over the front wall/, { overhangFront: 0 });
  refuses([EAVES], /needs the roof/, { leaveOut: ['roof'] });
  refuses([{ ...BALCONY, storey: '3' }], /the building has 2/);
  refuses([BALCONY], /add a storey first/, { upper: [] });
  refuses([{ ...BALCONY, high: 60, railing: 'bars' }], /railing/);
  refuses([BELLS], /set the overhang there to 0/);
  refuses([{ ...BELLS, rise: 8, bells: '3' }], /no room for its bells/, NONE);
  refuses([{ ...BELLS, foot: 120 }], /comes down past the top storey/, NONE);
  refuses([LAMP], /stands on a flat roof/);
  refuses([{ ...LAMP, x: 10 }], /its middle at/, FLAT);
  refuses([{ ...LAMP, high: 40, height: 10 }], /railing as high as its glass/, FLAT);
  refuses([{ ...DOCK, storey: '1' }], /put it on a higher storey/);
  refuses([{ ...DOCK, width: 40 }], /too narrow for the notch/);
  refuses([{ ...DOCK, high: 100 }], /at most [\d.]+ mm over the floor/, { ...FLAT, upper: [{ height: 90, openings: [] }] });
  refuses([{ ...SLIP, gauge: 60 }], /at most [\d.]+ mm apart/);
  refuses([SLIP], /not beside a building on a stand/, { standType: 'legs', standHeight: 60 });
  refuses([BALCONY, { ...DOCK, wall: 'front', at: 85 }], /move/);
});
test('a platform larger than the plate is refused', () => {
  const b = scaleBuilding(validateBuilding(house([{ ...DOCK, width: 160, wall: 'back', at: 120 }], { width: 240, roof: 'flat', ...NONE }) as never), 24);
  assert.throws(() => validateBuilding(b), /too large for the plate|at most 188/);
});
test('Add finds a place for each on a building that has room', () => {
  for (const [type, , more] of ALONE) for (const s of SCALES) {
    const b = scaleBuilding(validateBuilding(house([], more) as never), s);
    assert.ok(roomTries(b as never, type as never).some((e: object) => { try { validateBuilding({ ...b, extras: [e] } as never); return true; } catch { return false; } }), type + ' 1:' + s);
  }
});
test('they open again as they were saved', () => {
  const b = validateBuilding(house([EAVES, BALCONY, DOCK, SLIP]) as never);
  assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b);
});
