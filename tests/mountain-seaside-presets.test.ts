// The standard buildings of the mountain pass and the seaside: they print at
// every scale, are listed with their colours and their theme, and those over
// the track leave the way through free.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { HEADINGS } from '../src/building-find.ts';
import { PRESET_GROUPS } from '../src/building-presets.ts';
import { themesOf } from '../src/building-themes.ts';
import { buildGarage, buildingLayout, printSize, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { MOUNTAIN_COLOURS, MOUNTAIN_PRESETS } from '../src/mountain-presets.ts';
import { SEASIDE_COLOURS, SEASIDE_PRESETS } from '../src/seaside-presets.ts';
import { SCALES, atScale } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Known of any building: a hair at the seam of a split wall, a row of shingles that ends in a sliver, the bars of a window at the small scales. */
const known = (p: { id: string; hits?: unknown; thin?: { volume: number } | null; air?: { area: number } | null }, scale: number) => !p.hits && (!p.thin || p.thin.volume < (/^roof/.test(p.id) ? 12 : 6) || (scale === 64 && /sash/.test(p.id))) && (!p.air || p.air.area <= 5);
for (const [group, theme, presets, colours] of [['Mountain pass', 'mountain', MOUNTAIN_PRESETS, MOUNTAIN_COLOURS], ['Seaside', 'seaside', SEASIDE_PRESETS, SEASIDE_COLOURS]] as const) {
  test(group + ' is listed under a heading, with its theme and its colours', () => {
    const ids = PRESET_GROUPS.find(([title]) => title === group)![1] as readonly string[];
    assert.ok(HEADINGS.some(([, groups]) => groups.includes(group)));
    assert.deepEqual([...ids], presets.map((p) => p.id));
    for (const p of presets) assert.ok(colours[p.id] && p.note.length > 40 && themesOf(p.id, group).includes(theme), p.id);
  });
  for (const p of presets) for (const s of SCALES) test(p.name + ' prints at 1:' + s, () => {
    const b = atScale(p.building, s), parts = buildGarage(wasm, b, PLATE) as KitPart[];
    try {
      assert.equal(new Set(parts.map((q) => q.name)).size, parts.length, 'each part has a name of its own');
      // Walls cut in two at 1:24 are one line in the list of a house; the kinds list each part.
      if ('kind' in p.building) assert.deepEqual(parts.map((q) => q.id), buildingLayout(b as never).parts.map((q: { id: string }) => q.id));
      assert.deepEqual(checkKit(parts).filter((q) => !known(q as never, s)), []);
      for (const q of parts) { const [x, y] = printSize(q), n = q.solid.decompose(); assert.equal(n.length, 1, q.name); n.forEach((m) => m.delete()); assert.ok(Math.max(x, y) <= 190.01, q.name + ' fits the plate: ' + x + ' x ' + y); }
    } finally { for (const q of parts) q.solid.delete(); }
  });
}

/** What of the parts stands in the way of a car: a box through the opening, from x0 to x1 along the building. */
function blocked(b: object, x0: number, x1: number, high: number) {
  const parts = buildGarage(wasm, validateBuilding(b), PLATE) as KitPart[], way = wasm.Manifold.cube([x1 - x0, 2000, high]).translate([x0, -1000, 0]);
  const out = parts.filter((p) => { const q = p.solid.intersect(way), v = q.volume(); q.delete(); return v > 0.01; }).map((p) => p.name);
  way.delete(); parts.forEach((p) => p.solid.delete());
  return out;
}
const kindOf = (b: { kind?: string }) => RALLY_KINDS[b.kind as 'viaduct'];
test('the track runs under the viaduct and the pier, as wide and as high as they say', () => {
  for (const b of [{ kind: 'viaduct', span: 240, clearance: 90, archesLeft: 2, archesRight: 0 }, { kind: 'pier', under: 'track', length: 460, trackAt: 180, span: 230, clearance: 85 }]) {
    const v = validateBuilding(b), mid = withBuilding(v as never, () => kindOf(b).way!(v as never))!, room = kindOf(b).underAt;
    // A pier is as high all the way across; an arch where a car of 70 mm passes on two lanes 70 mm off its middle.
    const half = b.kind === 'pier' ? 114.9 : 70, high = b.kind === 'pier' ? 84.9 : Math.min(...[-half, half].map((d) => room!(v as never, mid + d))) - 0.2;
    assert.ok(high > 60, b.kind + ' ' + high);
    assert.deepEqual(blocked(b, mid - half, mid + half, high), [], b.kind);
  }
});
test('the avalanche gallery is as wide and as high over the road as it says', () => {
  const parts = buildGarage(wasm, validateBuilding({ kind: 'snowgallery', span: 230, clearance: 85 }), PLATE) as KitPart[], road = wasm.Manifold.cube([900, 229.8, 84.8]).translate([-200, 0.1, 0]);
  for (const p of parts) { const q = p.solid.intersect(road); assert.ok(q.volume() < 0.01, p.name + ' stands on the road'); q.delete(); p.solid.delete(); }
  road.delete();
});
