// The classic open pits and the pit wall set: every part one body that fits
// the plate, prints without supports and runs into nothing, at every scale;
// what they refuse; and what the pit wall stands on in the Track Planner.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBuilding } from '../src/geometry/building.ts';
import { spanOf } from '../src/planner-buildings.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { sound } from './plain-kinds.ts';

const PITS = [{ kind: 'openpits' }, { kind: 'openpits', bays: 2, top: 'deck', railing: 'bars' }, { kind: 'openpits', bays: 1, top: 'plain', counter: false, flags: false, text: '' }];
test('the open pits, with boards, a deck or nothing on top', () => PITS.forEach((b, i) => sound(b, 'pits ' + i)));
test('the pit wall, whole and each section alone', () => {
  sound({ kind: 'pitwall' }, 'whole');
  const none = { kind: 'pitwall', count: 0, platform: false, cage: false, gantry: false, podium: false };
  for (const one of ['platform', 'cage', 'gantry', 'podium']) sound({ ...none, [one]: true, fence: one !== 'cage' }, one);
  assert.throws(() => validateBuilding(none), /at least one section/);
});
test('at 1:24, 1:43 and 1:64: sizes in proportion, the number of boxes and sections kept', () => {
  for (const scale of [24, 43, 64] as const) {
    const pits = scaleBuilding(validateBuilding({ kind: 'openpits', bays: 2 }), scale), wall = scaleBuilding(validateBuilding({ kind: 'pitwall', count: 1 }), scale);
    assert.equal(pits.bays, 2);
    assert.equal(wall.count, 1);
    assert.ok(Math.abs(wall.length - (110 * 32) / scale) < 0.02);
    sound(pits, 'pits 1:' + scale);
    sound(wall, 'wall 1:' + scale);
  }
});
test('what cannot be is refused, with the reason', () => {
  assert.throws(() => validateBuilding({ kind: 'openpits', bays: 0 }), /boxes: 1 to 12/);
  assert.throws(() => validateBuilding({ kind: 'openpits', bays: 1.5 }), /boxes/);
  assert.throws(() => validateBuilding({ kind: 'openpits', top: 'garden' }), /on the roof/);
  assert.throws(() => validateBuilding({ kind: 'openpits', text: 'OIL, ~' }), /no letter/);
  assert.throws(() => validateBuilding({ kind: 'openpits', colour: 1 }), /unknown setting/);
  assert.throws(() => validateBuilding({ kind: 'pitwall', fence: 'yes' }), /fence/i);
});
test('the pit wall stands beside the track, its half gantry over it', () => {
  const b = validateBuilding({ kind: 'pitwall' }) as never, kind = RALLY_KINDS.pitwall;
  assert.equal(kind.footprint(b)[1], -130);
  const [feet] = kind.feet!(b)!;
  assert.ok(feet.every(([, y]) => y >= 0));
  assert.equal(kind.feet!(validateBuilding({ kind: 'pitwall', gantry: false }) as never), null);
  // Its headroom is that of its own scale, also when asked for later.
  assert.equal(spanOf(b)!.under(0, 0), 88);
  assert.ok(Math.abs(spanOf(scaleBuilding(b, 64))!.under(0, 0) - 44) < 0.01);
});
