// The factory chimney beside a building, one of its add-ons: against every
// wall, whatever stands out there, of what the building is made of, its place
// on the table kept free.
import assert from 'node:assert/strict';
import test from 'node:test';
import { INDUSTRY_PRESETS } from '../src/building-presets-industry.ts';
import { validateBuilding, type Building } from '../src/geometry/building.ts';
import { garageRects } from '../src/planner-buildings.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const EXTRA = /^extra/;
/** A brick works with a plinth, gutters, wear and windows in every wall but at the front, where its door is. */
const WORKS = {
  door: 'roller', width: 150, depth: 110, height: 66, roof: 'gable', pitch: 25, wallTexture: 'brick', plinth: 5, gutters: true, wear: 20,
  openings: [['back', 30], ['left', 30], ['left', 80], ['right', 80]].map(([wall, x]) => ({ type: 'window', wall, at: x, width: 30, height: 26, sill: 26, frame: true })),
};
const beside = (more: object = {}, house: object = WORKS) => ({ ...house, extras: [{ type: 'factorychimney', at: 90, height: 170, ...more }] });

test('a chimney beside every wall of a brick works, at every scale', () => {
  for (const [i, wall] of ['front', 'back', 'left', 'right'].entries()) {
    const shape = ['round', 'square', 'eight', 'round'][i], more = { wall, shape, at: wall === 'front' ? 12 : 60, ladder: i % 2 ? 'cage' : 'plain', ...(wall === 'front' ? { foot: 24, mouth: 16, gap: 45 } : {}) };
    sound(atScale(beside(more), SCALES[i]), wall + ' 1:' + SCALES[i], EXTRA);
  }
});
test('it is of what its building is made of, keeps clear of a wide roof and a cornice, and can stand away from the wall', () => {
  assert.notEqual(measures(beside(), EXTRA), measures(beside({ walls: 'plain' }), EXTRA));
  assert.equal(measures(beside(), EXTRA), measures(beside({ walls: 'brick' }), EXTRA));
  sound(beside({}, { ...WORKS, roof: 'flat', gutters: false, cornice: 5, overhangBack: 25 }), 'wide roof', EXTRA);
  // A low one under the edge of the roof, its crown just at the eaves.
  sound(beside({ height: 84, plinth: 'none', bands: '0', ladder: 'none' }, { ...WORKS, roof: 'flat', gutters: false, overhangBack: 15 }), 'under the eaves', EXTRA);
  const back = (gap: number) => { let y = 0; sound(beside({ gap }, { ...WORKS, wallTexture: 'plain', wear: 0 }), 'gap', EXTRA, (parts) => { y = Math.min(...parts.map((p) => p.solid.boundingBox().min[1])); }); return y; };
  assert.ok(Math.abs(back(30) - back(0) - 30) < 0.01);
});
test('the planner keeps their place on the table free', () => {
  for (const more of [{ wall: 'right', at: 70, ladder: 'cage' }, { shape: 'eight', plinth: 'steps', gap: 12 }]) {
    const b = validateBuilding(beside(more)) as Building;
    sound(b, 'place on the table', EXTRA, (parts) => {
      const [x0, y0, x1, y1] = garageRects(b).at(-1)!;
      for (const p of parts) { const { min, max } = p.solid.boundingBox(); assert.ok(min[0] > x0 - 0.01 && min[1] > y0 - 0.01 && max[0] < x1 + 0.01 && max[1] < y1 + 0.01, p.name + ' stands within ' + [x0, y0, x1, y1] + ': ' + [min, max]); }
    });
  }
});
test('the chimneys of the mill and the boiler house are sound', () => {
  for (const p of INDUSTRY_PRESETS) if (!('kind' in p.building)) sound(p.building, p.id, EXTRA);
});
