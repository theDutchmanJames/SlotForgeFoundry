// Each setting of the water tower, the cooling tower and the gasholder does something.
import assert from 'node:assert/strict';
import test from 'node:test';
import { measures } from './industry-checks.ts';

const CHANGES: Record<string, object[]> = {
  watertower: [{ height: 170 }, { width: 80 }, { tank: 40 }, { legsWider: 5 }, { frames: 'k' }, { bottom: 'none' }, { roof: 'flat' }, { bands: 1 }, { railing: 'none' }, { ladder: 'none' }, { riser: false }, { walls: 'boards' }, { text: 'A' }, { wear: 50 }],
  coolingtower: [{ width: 120 }, { height: 170 }, { waist: 70 }, { mouth: 90 }, { open: 24 }, { legs: 24 }, { ribCount: 20 }, { railing: false }, { walls: 'brick' }, { text: 'A' }, { wear: 50 }],
  gasholder: [{ width: 130 }, { height: 120 }, { columns: 10 }, { tiers: 2 }, { frames: 'k' }, { lifts: 1 }, { risen: 10 }, { walls: 'brick' }, { text: 'A' }, { wear: 50 }],
};
for (const [kind, list] of Object.entries(CHANGES)) test('each setting changes it: ' + kind, () => {
  const plain = measures({ kind });
  for (const more of list) assert.notEqual(measures({ kind, ...more }), plain, JSON.stringify(more));
});
