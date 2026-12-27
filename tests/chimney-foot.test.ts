// A brick chimney on a sloped roof stands on a foot that ends in a wedge. It
// prints upside down, so a joint through the thin end of that wedge would
// leave the end in mid-air: at any height the foot prints whole.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { atScale } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
/** What of its chimney starts in mid-air, and in how many pieces it is. */
const chimney = (b: object) => {
  const parts = buildGarage(wasm, b) as KitPart[], c = parts.find((p) => p.id === 'chimney')!;
  try { return { air: checkKit([c], null)[0]?.air?.area ?? 0, pieces: c.solid.decompose().length, volume: c.solid.volume() }; } finally { parts.forEach((p) => p.solid.delete()); }
};
const plain = { door: 'none', width: 130, depth: 100, height: 40, openings: [] };
const stack = (more: object = {}) => ({ x: 65, y: 50, width: 18, depth: 14, height: 20, brick: true, ...more });

test('the brick chimneys of the standard buildings that had the end of their foot in mid-air print whole', () => {
  for (const [id, s] of [['canal-house', 43], ['banded-townhouse', 43], ['city-shops-boarded', 24], ['village-pub', 64]] as const) {
    const { air, pieces } = chimney(atScale(BUILDING_PRESETS.find((p) => p.id === id)!.building, s));
    assert.ok(air === 0 && pieces === 1, id + ' 1:' + s + ': ' + air + ' mm², ' + pieces);
  }
});
test('so does a chimney of any height, over the ridge and on one side of it, on a shallow, a steep and a mansard roof', () => {
  for (const roof of [{ roof: 'gable', ridge: 'width', pitch: 25 }, { roof: 'gable', ridge: 'width', pitch: 45 }, { roof: 'hip', pitch: 35 }, { roof: 'slope', pitch: 14 }, { roof: 'mansard', pitch: 20, lowerPitch: 65 }])
    for (const y of [50, 34]) for (let height = 17; height <= 21; height += 0.8) {
      const { air, pieces } = chimney({ ...plain, ...roof, chimney: stack({ y, height }) });
      assert.ok(air === 0 && pieces === 1, JSON.stringify({ ...roof, y, height, air, pieces }));
    }
});
test('the joints higher up are all there: one for each course, on a flat roof and on a steep one', () => {
  for (const roof of [{ roof: 'flat' }, { roof: 'gable', ridge: 'width', pitch: 45 }]) {
    const parts = buildGarage(wasm, { ...plain, ...roof, chimney: stack({ height: 36 }) }) as KitPart[], c = parts.find((p) => p.id === 'chimney')!.solid;
    const top = c.boundingBox().max[2], area = (down: number) => { const s = c.slice(top - down), a = s.area(); s.delete(); return a; };
    // Below the steps under its top: how often the stack gets narrower than it is on both sides of that.
    let joints = 0, was = false;
    for (let down = 7; down < 35; down += 0.1) { const now = area(down) < 18 * 14 * 0.93; if (now && !was) joints++; was = now; }
    parts.forEach((p) => p.solid.delete());
    assert.ok(joints >= 7, JSON.stringify(roof) + ': ' + joints);
  }
});
