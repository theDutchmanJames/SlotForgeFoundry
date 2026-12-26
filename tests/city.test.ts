// The buildings of the city street race: listed with the town buildings, every
// part prints and nothing runs into anything else, at every scale.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { CITY_COLOURS, CITY_IDS, CITY_PRESETS } from '../src/building-presets-city.ts';
import { PRESET_GROUPS } from '../src/building-presets.ts';
import { buildGarage, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { SCALES, atScale } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Known of any building: the lowest bars of a shop window at 1:64, a hair at the seam of a split wall, the joint between two sections of a stand. */
const known = (p: { id: string; name: string; hits?: unknown; thin?: { volume: number } | null; air?: { area: number } | null }, scale: number) =>
  !p.hits && (!p.thin || p.thin.volume < 6 || /^stand-\d/.test(p.id) || (scale === 64 && /sash/.test(p.id))) && (!p.air || p.air.area <= (/^stand/.test(p.id) ? 36 : 5));

for (const p of CITY_PRESETS)
  test(p.name + ' prints at every scale', () => {
    const town = PRESET_GROUPS.find(([title]) => title === 'Town buildings')![1] as string[];
    assert.ok(town.includes(p.id) && CITY_COLOURS[p.id] && CITY_IDS.includes(p.id) && p.note.length > 40);
    for (const s of SCALES) {
      const parts = buildGarage(wasm, atScale(p.building, s), PLATE) as KitPart[];
      try {
        assert.ok(parts.length > 3);
        assert.equal(new Set(parts.map((q) => q.name)).size, parts.length, 'each part has a name of its own');
        assert.deepEqual(checkKit(parts).filter((q) => !known(q as never, s)), [], '1:' + s);
        for (const q of parts) { const { min, max } = q.solid.boundingBox(), sizes = [0, 1, 2].map((i) => max[i] - min[i]).sort((a, b) => a - b); assert.ok(sizes[1] <= 190.01, p.id + ' 1:' + s + ': ' + q.name + ' fits the plate'); }
      } finally {
        for (const q of parts) q.solid.delete();
      }
    }
  });
test('the street house closes a row: nothing of it reaches past either end', () => {
  const b = CITY_PRESETS.find((p) => p.id === 'city-house-over-track')!.building as { width: number }, parts = buildGarage(wasm, atScale(b, 32), null) as KitPart[];
  for (const q of parts) { const { min, max } = q.solid.boundingBox(); assert.ok(min[0] > -0.01 && max[0] < b.width + 0.01, q.name); q.solid.delete(); }
});
test('the posts of a covered stand run into nothing, at every scale', () => {
  for (const more of [{ length: 240 }, { length: 200, aisles: 0 }, { length: 124 }, { length: 124, aisles: 2 }]) for (const s of SCALES) {
    if (more.aisles === 2 && s === 64) continue; // no room for two aisles there
    const parts = buildGarage(wasm, atScale({ kind: 'grandstand', rows: 6, rowRise: 10, frontHeight: 18, roof: 'canopy', ...more }, s), PLATE) as KitPart[], posts = parts.filter((q) => /^post/.test(q.id));
    assert.ok(posts.length >= 2);
    for (const p of posts) for (const q of parts) if (q !== p) { const hit = p.solid.intersect(q.solid); assert.ok(hit.volume() < 0.01, '1:' + s + ': ' + p.name + ' runs into ' + q.name); hit.delete(); }
    for (const q of parts) q.solid.delete();
  }
});
