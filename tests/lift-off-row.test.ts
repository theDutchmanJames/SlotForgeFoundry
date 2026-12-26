// A roof that lifts off, on a house in a row: its panels rest against the
// neighbours' walls and gutters, which stay where they are.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import type { KitPart } from '../src/geometry/building.ts';
import '../src/geometry/building.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildHouse, housePlaces, validateTerrace } from '../src/geometry/terrace.ts';

const wasm = await Module();
wasm.setup();

test('the roof of any house in a row lifts straight off between its neighbours', () => {
  let lifted = 0;
  for (const id of ['row-canal', 'row-hill']) {
    const row = validateTerrace(BUILDING_PRESETS.find((p) => p.id === id)!.building), at = housePlaces(row);
    const built = (t: typeof row, i: number) => buildHouse(wasm, t, i).map((p) => { const solid = p.solid.translate([at[i], 0, 0]); p.solid.delete(); return { ...p, solid }; }) as unknown as KitPart[];
    const street = row.houses.map((_, i) => built(row, i));
    for (const i of row.houses.keys()) {
      let t: typeof row;
      try { t = validateTerrace({ ...row, houses: row.houses.map((q, j) => (j === i ? { ...q, building: { ...q.building, lift: { roof: true, floors: false, play: 0.3, ties: 2 } } } : q)) }); }
      catch (e) { assert.match((e as Error).message, /Fixed with glue/, id + ' house ' + (i + 1)); continue; }
      lifted++;
      const own = built(t, i), up = (p: KitPart) => /^(roof|chimney|dormer|gutter|sign|light)/.test(p.id), moving = own.filter(up), rest = [...own.filter((p) => !up(p)), ...(street[i - 1] ?? []), ...(street[i + 1] ?? [])];
      assert.ok(moving.some((p) => p.id.startsWith('roof')) && rest.length);
      const boxes = rest.map((q) => q.solid.boundingBox());
      for (const by of [0.4, 2, 8, 30]) for (const m of moving) {
        const s = m.solid.translate([0, 0, by]), box = s.boundingBox();
        rest.forEach((q, j) => {
          if ([0, 1, 2].some((k) => box.min[k] >= boxes[j].max[k] || boxes[j].min[k] >= box.max[k])) return;
          const both = s.intersect(q.solid), v = both.volume();
          both.delete();
          assert.ok(v < 0.01, id + ' house ' + (i + 1) + ': ' + m.name + ' catches on ' + q.name + ' ' + by + ' mm up, ' + v.toFixed(2));
        });
        s.delete();
      }
      for (const p of own) p.solid.delete();
    }
    for (const p of street.flat()) p.solid.delete();
  }
  assert.ok(lifted >= 5, lifted + ' houses in a row take a roof that lifts off');
});
