// Balconies and bay windows on houses: every part one body that prints without
// supports and runs into nothing, on every wall and at every scale; and the
// places they are refused.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { RAILING_STYLES } from '../src/geometry/railing-panel.ts';
import { checkKit } from './print-checks.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const WALLS = ['front', 'back', 'left', 'right'];
const HOUSE = {
  door: 'none', width: 150, depth: 130, height: 90, overhangFront: 0, wallTexture: 'brick', bands: true, plinth: 5, openings: [],
  upper: [{ height: 80, wallTexture: 'brick', openings: [{ type: 'door', wall: 'front', at: 60, width: 26, height: 60, frame: true }] }],
};
// The same without bricks: much quicker to build and check.
const PLAIN = { ...HOUSE, wallTexture: 'plain', upper: [{ ...HOUSE.upper[0], wallTexture: 'plain' }] };
const sound = (b: object, label: string) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const parts = all.filter((p) => /^extra/.test(p.id));
    assert.ok(parts.length >= 3, label);
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (p.thin && /^extra/.test(p.id)) || (p.air && p.air.area > 3)), [], label);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
test('a balcony on every wall, with every railing', () => {
  RAILING_STYLES.forEach(([railing], i) => sound({ ...(i ? PLAIN : HOUSE), extras: [{ type: 'balcony', wall: WALLS[i % 4], railing, at: 60, width: 40 + i * 6, reach: 10 + i * 3 }] }, 'balcony ' + railing));
});
test('a bay window on every wall, on the table and on a corbel', () => {
  WALLS.forEach((wall, i) => {
    const shape = i % 2 ? 'square' : 'angled';
    sound({ ...(i ? PLAIN : HOUSE), extras: [{ type: 'bay', wall, shape, at: 60 }] }, 'bay on the table ' + wall);
    sound({ ...PLAIN, upper: [{ height: 80, openings: [] }], extras: [{ type: 'bay', wall, shape, storey: '2', at: 70, width: 40 + i * 10, reach: 10 + i * 2, height: 40, sill: 20 }] }, 'bay upstairs ' + wall);
  });
});
test('the panes of a bay are short enough to print their tops across', () => {
  for (const width of [26, 54, 110, 170]) {
    const parts = buildGarage(wasm, { ...PLAIN, width: 180, extras: [{ type: 'bay', at: 90, width }] }, PLATE) as KitPart[];
    const p = parts.find((q) => q.id === 'extra-1-bay')!, box = p.solid.boundingBox(), cut = p.solid.slice((box.min[2] + box.max[2]) / 2);
    const xs = cut.decompose().map((c) => c.bounds()).sort((a, b) => a.min[0] - b.min[0]);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i].min[0] - xs[i - 1].max[0] < 14.5, width + ' wide: a pane of ' + (xs[i].min[0] - xs[i - 1].max[0]));
    parts.forEach((q) => q.solid.delete());
  }
});
test('at 1:24 and 1:64 they build as they do at 1:32', () => {
  const b = validateBuilding({ ...PLAIN, extras: [{ type: 'balcony', at: 60 }, { type: 'bay', wall: 'right', at: 60 }] });
  for (const scale of [24, 64] as const) sound(scaleBuilding(b, scale), '1:' + scale);
});
test('where they cannot be is refused, with the reason', () => {
  const no = (extra: object, why: RegExp, more = {}) => assert.throws(() => validateBuilding({ ...HOUSE, ...more, extras: [extra] }), why);
  no({ type: 'balcony', storey: '3' }, /the building has 2/);
  no({ type: 'balcony', at: 5 }, /past the end of the wall/);
  no({ type: 'balcony', at: 75, width: 30 }, /door it is at/);
  no({ type: 'bay', height: 90 }, /top of the wall/);
  no({ type: 'bay', at: 60 }, /covers part of/, { openings: [{ type: 'window', wall: 'front', at: 80, width: 30, height: 30, sill: 25 }] });
  assert.ok(validateBuilding({ ...HOUSE, openings: [{ type: 'window', wall: 'front', at: 60, width: 30, height: 30, sill: 25 }], extras: [{ type: 'bay', at: 60 }] }));
});
test('houses, shops and halls become a shallow front with an open back', () => {
  let made = 0;
  for (const id of ['townhouse', 'canal-house', 'corner-shop', 'timber-cottage', 'village-station', 'auto-parts-store', 'classic']) {
    const from = validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building), kept = JSON.stringify(from);
    const { building, dropped } = lowRelief(from as never);
    assert.equal(building.depth, 45, id);
    assert.ok(building.leaveOut.includes('back') && [building, ...building.upper].every((s) => s.openings.every((o) => o.wall === 'front')), id);
    assert.ok(dropped.length, id);
    assert.equal(JSON.stringify(from), kept, 'the building it came from stays as it was');
    const parts = buildGarage(wasm, building, PLATE) as KitPart[];
    assert.deepEqual(printCheck(parts).filter((p) => p.hits || (p.air && p.air.area > 3)).map((p) => p.id), [], id);
    parts.forEach((p) => p.solid.delete());
    made++;
  }
  assert.equal(made, 7);
});
