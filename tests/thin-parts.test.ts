// What came out thinner than one line of a nozzle in the print check of all
// standard buildings: landings beside their railings' slots, gutters, stair
// railings and props at small scales, a roof's seam beside a rooflight.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, type KitPart } from '../src/geometry/building.ts';
import { planPart } from '../src/geometry/building-cuts.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { atScale } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
// Under a line of a 0.4 mm nozzle; a hair of it at a corner is no flaw.
const LINE = 0.55, HAIR = 2.5;

const CASES: [string, 32 | 64, RegExp][] = [
  ['stairs-switchback', 32, /landing/], ['stairs-switchback', 64, /landing/], ['hut-frames', 32, /landing/], ['hut-frames', 64, /landing/],
  ['inspection-lane', 32, /^roof/], ['classic', 64, /^gutter/], ['stall-twin', 64, /^gutter/], ['race-hq', 64, /^access/],
  ['props-circuit', 64, /catch-fence|pit-wall|sign-board/], ['props-garage', 64, /car-lift/], ['props-machinery', 64, /gantry-crane/],
  ['props-pitcrew', 64, /pit-perch|cooling-fan/], ['props-pit', 64, /workbench-1-end/], ['props-street', 64, /railing/], ['props-trackside', 64, /barrier/],
];
for (const [id, scale, which] of CASES)
  test(`${id} at 1:${scale}: ${which.source} no thinner than a line of a nozzle`, () => {
    const parts = buildGarage(wasm, atScale(BUILDING_PRESETS.find((p) => p.id === id)!.building, scale), PLATE) as KitPart[];
    try {
      const looked = parts.filter((p) => which.test(p.id));
      assert.ok(looked.length, 'nothing to look at');
      assert.deepEqual(checkKit(looked, LINE).filter((p) => p.thin && p.thin.volume > HAIR).map((p) => [p.id, p.thin!.volume]), []);
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  });

test('a cut set by itself keeps from the sides of a rooflight where it can; one that was chosen stays', () => {
  const beside: [number, number][] = [[95, 105]];
  const free = planPart('roofX', 300, 160, []).cuts, kept = planPart('roofX', 300, 160, [], undefined, [[145, 155]]).cuts;
  assert.deepEqual(free, [150]);
  assert.ok(kept.every((c) => c <= 145 || c >= 155), String(kept));
  assert.deepEqual(planPart('roofX', 200, 160, [], [100], beside).cuts, [100]);
  // No room left beside it: as without.
  assert.deepEqual(planPart('roofX', 300, 160, [], undefined, [[0, 300]]).cuts, [150]);
});
