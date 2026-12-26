// Storage tanks: every part one body that prints without supports, fits
// the plate and runs into nothing, at every scale.
import test from 'node:test';
import { SCALES, atScale, sound } from './industry-checks.ts';

const KITS: Record<string, object> = {
  'tank with a stair round it': { kind: 'storagetank', height: 110, width: 90 },
  'three tanks, a straight stair': { kind: 'storagetank', count: 3, width: 60, height: 80, stair: 'straight', text: '1, 2, 3', roof: 'dome' },
  'tall tanks with a caged ladder': { kind: 'storagetank', count: 2, stair: 'cage', lowWall: false, walls: 'plain', height: 230, width: 70 },
  'tanks lying down': { kind: 'storagetank', shape: 'lying', count: 2, width: 60, height: 200, stair: 'cage', text: 'FUEL' },
};
for (const scale of SCALES) test('every one at 1:' + scale, () => { for (const [label, b] of Object.entries(KITS)) sound(atScale(b, scale), label + ' 1:' + scale); });
