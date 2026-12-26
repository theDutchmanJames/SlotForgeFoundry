// Gasholders: every part one body that prints without supports, fits
// the plate and runs into nothing, at every scale.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SCALES, atScale, sound } from './industry-checks.ts';

const KITS: Record<string, object> = {
  gasholder: { kind: 'gasholder' },
  'gasholder, all the way up': { kind: 'gasholder', columns: 8, height: 240, width: 120, lifts: 3, risen: 100, frames: 'k', text: 'GAS' },
  'low gasholder, no room for its second section': { kind: 'gasholder', height: 59, columns: 11, risen: 62 },
  'low gasholder': { kind: 'gasholder', risen: 0, frames: 'none', tiers: 1, width: 90, height: 60 },
};
for (const scale of SCALES) test('every one at 1:' + scale, () => { for (const [label, b] of Object.entries(KITS)) sound(atScale(b, scale), label + ' 1:' + scale); });
test('the drum of a gasholder rises between its columns', () => {
  const top = (risen: number) => { let z = 0; sound({ kind: 'gasholder', risen }, 'risen ' + risen, /./, (parts) => { z = Math.max(...parts.filter((p) => /^Drum/.test(p.name)).map((p) => p.solid.boundingBox().max[2])); }); return z; };
  const [low, mid, high] = [0, 53, 100].map(top);
  // A second section that has only just come up.
  top(44);
  assert.ok(low < mid - 10 && mid < high - 10, [low, mid, high].join());
});
