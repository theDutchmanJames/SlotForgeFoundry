// Water towers and cooling towers: every part one body that prints without supports, fits
// the plate and runs into nothing, at every scale.
import test from 'node:test';
import { SCALES, atScale, sound } from './industry-checks.ts';

const KITS: Record<string, object> = {
  'water tower': { kind: 'watertower', text: 'TOWN' },
  'high water tower': { kind: 'watertower', height: 260, width: 100, tank: 80, frames: 'zigzag', roof: 'dome', bottom: 'cone' },
  'legs that lean far': { kind: 'watertower', height: 75, legsWider: 90, ladder: 'none' },
  'legs out to the ladder': { kind: 'watertower', height: 90, legsWider: 70, ladder: 'plain' },
  'cooling tower': { kind: 'coolingtower' },
  'cooling tower on low legs, wide at its mouth': { kind: 'coolingtower', height: 300, waist: 48, mouth: 85, open: 14, legs: 36, railing: false },
  'high cooling tower': { kind: 'coolingtower', height: 320, text: 'POWER', paint: 'stripes' },
};
for (const scale of SCALES) test('every one at 1:' + scale, () => { for (const [label, b] of Object.entries(KITS)) sound(atScale(b, scale), label + ' 1:' + scale); });
