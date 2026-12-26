// The settings of the factory chimney beside a building.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBuilding } from '../src/geometry/building.ts';
import { EXTRA_FIELDS } from '../src/geometry/extras.ts';
import { measures } from './industry-checks.ts';

const EXTRA = /^extra/;
/** A brick works with a plinth, gutters, wear and windows in every wall but at the front, where its door is. */
const WORKS = {
  door: 'roller', width: 150, depth: 110, height: 66, roof: 'gable', pitch: 25, wallTexture: 'brick', plinth: 5, gutters: true, wear: 20,
  openings: [['back', 30], ['left', 30], ['left', 80], ['right', 80]].map(([wall, x]) => ({ type: 'window', wall, at: x, width: 30, height: 26, sill: 26, frame: true })),
};
const beside = (more: object = {}, house: object = WORKS) => ({ ...house, extras: [{ type: 'factorychimney', at: 90, height: 170, ...more }] });

test('a chimney that cannot be is refused, with the reason', () => {
  const no = (more: object, why: RegExp, house: object = WORKS) => assert.throws(() => validateBuilding(beside(more, house)), why);
  no({ shape: 'oval' }, /choose shape from the list/);
  no({ height: 2000 }, /height: /);
  no({ smoke: 1 }, /unknown setting/);
  no({ mouth: 40, foot: 30 }, /Factory chimney.* is wider at the top/);
  no({ at: 400 }, /past the end of the wall/);
  no({ wall: 'front', at: 75 }, /in front of a door/);
  no({}, /in front of a door/, { ...WORKS, openings: [{ type: 'door', wall: 'back', at: 95, width: 24, height: 50 }] });
  no({}, /not beside a building on a stand/, { ...WORKS, standType: 'legs', standHeight: 60 });
  assert.throws(() => validateBuilding({ ...WORKS, extras: [{ type: 'factorychimney', at: 60 }, { type: 'factorychimney', at: 80 }] }), /./);
});
test('each setting of the add-on does something', () => {
  const house = { ...WORKS, wallTexture: 'plain', wear: 0, openings: [] }, plain = measures(beside({}, house), EXTRA), other: Record<string, unknown> = { wall: 'right', at: 80, text: 'AB' };
  for (const f of EXTRA_FIELDS.factorychimney as readonly { key: string; value?: unknown; choices?: readonly (readonly [string, string])[] }[]) {
    const now = (validateBuilding(beside({}, house)) as unknown as { extras: Record<string, unknown>[] }).extras[0][f.key];
    const next = other[f.key] ?? (f.choices ? f.choices.find(([id]) => id !== now && id !== 'same')![0] : (now as number) + 3);
    if (f.key === 'paint') continue; // Only its colour changes.
    assert.notEqual(measures(beside({ [f.key]: next, ...(f.key === 'wall' ? { at: 50 } : f.key === 'walls' ? { walls: 'stone' } : {}) }, house), EXTRA), plain, f.key);
  }
});
