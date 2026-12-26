// Silos, and the railings round a tank: every part one body that prints without supports, fits
// the plate and runs into nothing, at every scale.
import test from 'node:test';
import { SCALES, atScale, sound } from './industry-checks.ts';

const KITS: Record<string, object> = {
  'silos on legs': { kind: 'silos' },
  'wide, low silos on legs': { kind: 'silos', count: 2, width: 66, height: 30, gap: 49, text: '' },
  'silos on the ground': { kind: 'silos', base: 'flat', count: 2, roof: 'dome', walls: 'boxprofile', height: 200, ladder: 'plain', wear: 40 },
};
for (const scale of SCALES) test('every one at 1:' + scale, () => { for (const [label, b] of Object.entries(KITS)) sound(atScale(b, scale), label + ' 1:' + scale); });
test('every railing goes round a tank', () => {
  for (const railing of ['glass', 'wires', 'iron', 'mesh', 'lattice', 'solid']) sound({ kind: 'storagetank', walls: 'plain', railing }, railing);
});
