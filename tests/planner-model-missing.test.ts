import test from 'node:test';
import assert from 'node:assert/strict';
import { addReturnCurve, gapAhead, newLayout, reverseSection } from '../src/planner-model.ts';

test('reversing a section that is not in the layout asks for a corner or a chicane', () => {
  assert.throws(
    () => reverseSection(newLayout(), new Map(), 'gone'),
    /^Error: Select a corner or a chicane section to reverse\.$/,
  );
});

test('a return curve for a section that is not in the layout asks for a turnout', () => {
  assert.throws(() => addReturnCurve(newLayout(), new Map(), 'gone', 'curve', 1), /^Error: Select a turnout first\.$/);
});

test('with no build end chosen there is no gap to fill', () => {
  assert.equal(gapAhead({ open: [] }, undefined), null);
  assert.equal(gapAhead({ open: [] }, null), null);
});
