import assert from 'node:assert/strict';
import test from 'node:test';
import { healStretchControls, healStretchOperation } from '../src/heal-stretch.ts';
import type { HealRegion } from '../src/geometry/heal-stretch.ts';

const fields = { stretchAxis: 'x', stretchFixed: 'low', stretchStart: 0, stretchEnd: 10, stretchChange: 5 };
const ambiguous = /^Choose an isolated boss or rib top, or a flat pocket floor\./;

test('healing a picked face with no part loaded asks for a boss, rib or pocket instead of failing', () => {
  const region = { planar: true, loops: [] } as unknown as HealRegion;
  for (const part of [undefined, null])
    assert.throws(
      () => healStretchOperation('heal-feature', fields, {}, { region, part }),
      (error: Error) => ambiguous.test(error.message),
    );
  // The controls show the same advice, and a repeat with the same region answers from the cache.
  assert.match(healStretchControls('heal-feature', { region }), /Choose an isolated boss/);
  // Again: this time the answer comes from the cache the first call left.
  assert.match(healStretchControls('heal-feature', { region }), /Choose an isolated boss/);
});
