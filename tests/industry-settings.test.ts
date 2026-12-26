// The kits of a works yard: each setting of silos and tanks
// does something, and what cannot be is refused, with the reason.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBuilding } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { measures } from './industry-checks.ts';

/** Settings that go together with the one changed are given with it. */
const CHANGES: Record<string, object[]> = {
  silos: [{ count: 2 }, { width: 50 }, { height: 90 }, { gap: 20 }, { base: 'flat' }, { clear: 40 }, { frames: 'k' }, { roof: 'flat' }, { bands: 2 }, { walkway: false }, { ladder: 'none' }, { railing: 'mesh' }, { walls: 'brick' }, { text: 'A' }, { wear: 50 }],
  storagetank: [{ shape: 'lying', stair: 'none' }, { count: 2 }, { width: 100 }, { height: 70 }, { roof: 'dome' }, { bands: 2 }, { stair: 'cage' }, { railing: 'mesh' }, { lowWall: false }, { pipe: false }, { walls: 'brick' }, { text: 'GAS' }, { wear: 50 }],
};
for (const [kind, list] of Object.entries(CHANGES)) test('each setting changes it: ' + kind, () => {
  const plain = measures({ kind });
  for (const more of list) assert.notEqual(measures({ kind, ...more }), plain, JSON.stringify(more));
});
test('what cannot be is refused, with the reason', () => {
  const no = (b: object, why: RegExp) => assert.throws(() => validateBuilding(b), why);
  for (const kind of ['silos', 'storagetank', 'watertower', 'coolingtower', 'gasholder']) { no({ kind, colour: 'red' }, /unknown setting/); no({ kind, height: 5000 }, / to \d+ mm/); no({ kind, walls: 'gold' }, /from the list/); }
  no({ kind: 'silos', count: 7 }, /1 to 6/);
  no({ kind: 'silos', count: 1.5 }, /1 to 6/);
  no({ kind: 'storagetank', shape: 'lying', stair: 'spiral' }, /one that lies down has a ladder or none/);
  no({ kind: 'storagetank', height: 330, width: 40 }, /too high and too narrow for a stair/);
  no({ kind: 'watertower', height: 40, width: 112, legsWider: 90 }, /stand so far out/);
  no({ kind: 'watertower', legsWider: 90 }, /where the ladder goes. Take at most \d+ %/);
  no({ kind: 'coolingtower', waist: 100, mouth: 90 }, /narrowest place/);
  no({ kind: 'coolingtower', legs: 10 }, /closer together/);
  no({ kind: 'gasholder', risen: 120 }, /0 to 100/);
  no({ kind: 'gasholder', width: 218, columns: 20 }, /fit the plate/);
});
test('counts and per cents stay as they are at another scale', () => {
  const kept: Record<string, Record<string, number>> = { silos: { count: 4, bands: 5, wear: 30 }, watertower: { legsWider: 20, bands: 4 }, coolingtower: { legs: 26, ribCount: 30 }, gasholder: { columns: 10, tiers: 4, lifts: 3, risen: 40 } };
  for (const [kind, more] of Object.entries(kept)) {
    const b = scaleBuilding(validateBuilding({ kind, ...more }), 64) as unknown as Record<string, number>;
    for (const [key, v] of Object.entries(more)) assert.equal(b[key], v, kind + ' ' + key);
  }
  // The spread of a hunting tower's legs is a length, and goes with the scale.
  assert.equal((scaleBuilding(validateBuilding({ kind: 'huntingtower', splay: 12 }), 64) as unknown as { splay: number }).splay, 6);
});
