// Factory chimneys, the kit of its own: every part one body that prints
// without supports, fits the plate and runs into nothing, at every scale; what
// cannot be is refused.
import assert from 'node:assert/strict';
import test from 'node:test';
import { INDUSTRY_COLOURS, INDUSTRY_PRESETS } from '../src/building-presets-industry.ts';
import { validateBuilding } from '../src/geometry/building.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const chimney = (more: object = {}) => ({ kind: 'factorychimney', ...more });

test('chimneys of every shape, foot and top, at every scale', () => {
  for (const scale of SCALES)
    for (const [label, more] of Object.entries({
      'round, with letters': { text: 'WORKS', walls: 'brick' }, 'square with panels and arches': { shape: 'square', plinth: 'panels', crown: 'arcade', walls: 'stone', text: 'MILL' },
      'eight-sided on steps, flared and striped': { shape: 'eight', plinth: 'steps', crown: 'flare', paint: 'stripes', ladder: 'plain' }, 'broken off': { crown: 'broken', plinth: 'none', height: 180, walls: 'oldbrick', wear: 50 },
      'square and plain': { shape: 'square', crown: 'plain', paint: 'top', ladder: 'none', bands: 0, walls: 'plain' },
    })) sound(atScale(chimney(more), scale), label + ' 1:' + scale);
});
test('the smallest and the highest chimney', () => {
  sound(chimney({ height: 90, foot: 18, mouth: 12, plinthHeight: 16, bands: 2 }), 'small');
  sound(atScale(chimney({ height: 620, foot: 110, mouth: 70, plinthHeight: 90, bands: 14, walls: 'plain' }), 24), 'highest at 1:24');
});
test('the sections of a shaft stand on one another, up to the height set', () => {
  sound(chimney({ height: 400, walls: 'plain', text: '' }), 'sections', /./, (parts) => {
    const shaft = parts.filter((p) => p.id.startsWith('shaft')).map((p) => p.solid.boundingBox()).sort((a, b) => a.min[2] - b.min[2]);
    assert.ok(shaft.length >= 2);
    assert.ok(Math.abs(shaft.at(-1)!.max[2] - 400) < 0.01);
    for (const q of shaft) assert.ok(q.max[2] - q.min[2] <= 190.01);
  });
});
test('each setting of a chimney changes it, and bad ones are refused', () => {
  const base = { walls: 'plain', height: 160, foot: 36, mouth: 24 }, plain = measures(chimney(base));
  for (const more of [{ shape: 'square' }, { height: 170 }, { foot: 40 }, { mouth: 26 }, { crown: 'plain' }, { plinth: 'steps' }, { plinthHeight: 30 }, { bands: 1 }, { ladder: 'none' }, { walls: 'brick' }, { text: 'A' }, { wear: 60 }]) assert.notEqual(measures(chimney({ ...base, ...more })), plain, JSON.stringify(more));
  const no = (more: object, why: RegExp) => assert.throws(() => validateBuilding(chimney(more)), why);
  no({ shape: 'oval' }, /choose shape/);
  no({ smoke: true }, /unknown setting/);
  no({ bands: 2.5 }, /0 to 14/);
  no({ foot: 30, mouth: 40 }, /wider at the top than at the foot/);
  no({ height: 80, plinthHeight: 60 }, /too low/);
  no({ height: 100, foot: 90, mouth: 20, plinth: 'none' }, /narrows too fast/);
  no({ text: 'A VERY LONG NAME INDEED', height: 100, foot: 20, mouth: 14 }, /./);
});
test('every standard building of industry has colours, and its chimneys are sound', () => {
  for (const p of INDUSTRY_PRESETS) assert.ok(INDUSTRY_COLOURS[p.id], p.id + ' has colours');
  for (const p of INDUSTRY_PRESETS) if ('kind' in p.building && p.building.kind === 'factorychimney') sound(p.building, p.id);
});
