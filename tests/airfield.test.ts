// The kits of the old airfield: sound as they come, at every scale and at the
// ends of their ranges; every setting shows; the large hangar's doors; and a
// hangar saved before it could have more doors is as it was.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { AIRFIELD_GROUP, AIRFIELD_PRESETS } from '../src/building-presets-airfield.ts';
import { BUILDING_PRESETS, PRESET_GROUPS } from '../src/building-presets.ts';
import { ROOF_TEXTURES, WALL_TEXTURES } from '../src/geometry/building-texture.ts';
import { buildGarage, buildingLayout, printPose, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { shapeOf } from '../src/planner-buildings.ts';
import { sound } from './plain-kinds.ts';

const wasm = await Module();
wasm.setup();
const BIG = { kind: 'hangar', width: 420, height: 130, bays: 2, bayLength: 120, doors: 'ajar', count: 6, pockets: true, text: 'HANGAR 2' };
const KITS: Record<string, object[]> = {
  controltower: [
    { width: 80, depth: 70, height: 48, deck: 12, access: 'ladder', railing: 'bars', walls: 'brick' }, { width: 170, depth: 150, height: 76, deck: 24, railing: 'iron' }, { storeys: 1, roofRail: false, text: 'WATCH OFFICE' },
    { storeys: 1, height: 48, lookout: false, access: 'none', mast: true }, { lookout: false, mast: false, roofRail: false, access: 'none', text: '' }, { railing: 'glass', wear: 60 },
  ],
  curvedhut: [{ width: 70, bays: 1, bayLength: 40, text: '' }, { width: 170, bays: 2, bayLength: 130, doors: 'double', walls: 'weathered', wear: 50 }, { dormers: false, chimney: false }],
  brickhut: [{ bays: 2, bayWidth: 30, depth: 56, height: 38, pitch: 10, doors: 'ends' }, { bays: 9, bayWidth: 60, depth: 135, height: 70, pitch: 35, doors: 'all', text: 'STORES', wear: 40 }, { chimney: false, roof: 'slates', walls: 'boards' }, { bays: 4, doors: 'ends', text: 'CREW ROOM' }, { bays: 2, bayWidth: 30, depth: 56, height: 38, pitch: 10, doors: 'ends', text: 'OPS' }],
  groundplates: [{ width: 60, length: 60, slab: 30, text: '', marks: 'none', tufts: false, wear: 0 }, { width: 500, length: 240, slab: 130, thick: 2, text: '09 L', paint: 'sunk', wear: 100 }, { marks: 'line', size: 40, thick: 8 }],
};
for (const [kind, inputs] of Object.entries(KITS)) {
  test(kind + ' is sound as it comes and at the ends of its ranges', () => [{}, ...inputs].forEach((b, i) => sound({ kind, ...b }, kind + ' ' + i)));
  test(kind + ' is sound at 1:24, 1:43 and 1:64', () => {
    for (const scale of [24, 43, 64] as const) for (const [i, b] of [{}, ...inputs].entries()) sound(scaleBuilding(validateBuilding({ kind, ...b }) as never, scale), kind + ' ' + i + ' 1:' + scale);
  });
}
test('a hangar with more door leaves is sound: open, ajar and shut, with pockets and without, at every scale', () => {
  for (const b of [BIG, { ...BIG, doors: 'open' }, { ...BIG, doors: 'shut', pockets: false, text: '' }, { ...BIG, count: 4, width: 520, walls: 'brick', wear: 40 }, { ...BIG, count: 8, width: 300 }, { kind: 'hangar', pockets: true }, { kind: 'hangar', doors: 'ajar' }, { ...BIG, doors: 'none' }]) {
    sound(b, JSON.stringify(b));
    for (const scale of [24, 43, 64] as const) sound(scaleBuilding(validateBuilding(b) as never, scale), JSON.stringify(b) + ' 1:' + scale);
  }
});
const build = (b: object) => buildGarage(wasm, validateBuilding(b) as never) as KitPart[];
const measure = (b: object) => { const parts = build(b), out = parts.map((p) => [p.id, p.solid.volume(), p.solid.surfaceArea(), ...p.solid.boundingBox().min] as const); parts.forEach((p) => p.solid.delete()); return out; };
const same = (a: ReturnType<typeof measure>, b: ReturnType<typeof measure>) => a.length === b.length && a.every((p, i) => p.every((v, j) => (typeof v === 'number' ? Math.abs(v - (b[i][j] as number)) < 0.01 : v === b[i][j])));
test('every setting changes something', () => {
  const OTHER: Record<string, Record<string, unknown>> = {
    controltower: { width: 140, depth: 110, height: 60, storeys: 1, deck: 14, access: 'ladder', lookout: false, mast: false, roofRail: false, railing: 'mesh', walls: 'brick', wear: 50, text: 'TOWER' },
    curvedhut: { width: 120, bays: 2, bayLength: 60, doors: 'double', dormers: false, chimney: false, walls: 'plain', wear: 50, text: 'HUT 5' },
    brickhut: { bays: 4, bayWidth: 40, depth: 90, height: 50, pitch: 25, doors: 'ends', chimney: false, walls: 'plain', roof: 'plain', wear: 50, text: 'OPS' },
    groundplates: { width: 250, length: 330, slab: 50, thick: 4, text: '09', size: 60, paint: 'sunk', marks: 'none', tufts: false, wear: 0 },
  };
  for (const [kind, others] of Object.entries(OTHER)) {
    const own = validateBuilding({ kind }) as unknown as Record<string, unknown>, was = measure(own);
    assert.deepEqual(Object.keys(others).sort(), Object.keys(own).filter((v) => v !== 'kind').sort(), kind);
    for (const [key, v] of Object.entries(others)) {
      assert.ok(!same(measure({ kind, [key]: v }), was), kind + ' ' + key);
      assert.ok(RALLY_KINDS[kind as keyof typeof RALLY_KINDS].fields.some((f) => f[0] === key), key + ' has a field');
    }
  }
  for (const v of [{ count: 4 }, { pockets: false }, { doors: 'open' }]) assert.ok(!same(measure({ ...BIG, ...v }), measure(BIG)), JSON.stringify(v));
});
test('every texture of a wall and a roof is sound', () => {
  for (const [kind, key, list] of [['controltower', 'walls', WALL_TEXTURES], ['curvedhut', 'walls', WALL_TEXTURES], ['brickhut', 'walls', WALL_TEXTURES], ['brickhut', 'roof', ROOF_TEXTURES]] as const)
    for (const [i, [id]] of list.entries()) sound(i % 2 ? { kind, [key]: id } : scaleBuilding(validateBuilding({ kind, [key]: id }) as never, 64), kind + ' ' + key + ' ' + id);
});
/** Volume and surface of each part, measured before a hangar could have more doors. */
const BEFORE: Record<string, number[][]> = {
  '{}': [[58366.118, 53826.485], [58366.118, 53826.485], [14966.31, 14532.236], [25470.111, 24390.884], [2975.266, 4619.229], [2975.266, 4619.229], [1962.616, 2831.163]],
  '{"doors":"shut","bays":1,"text":""}': [[58366.118, 53826.485], [14966.31, 14532.236], [25470.111, 24390.884], [2975.266, 4619.229], [2975.266, 4619.229]],
  '{"width":260,"height":120,"bays":1,"walls":"brick"}': [[42609.266, 39385.037], [42609.266, 39385.037], [15906.486, 16572.859], [26586.209, 28922.582], [15907.038, 16573.114], [26585.595, 28922.487], [5666.841, 8653.638], [5666.841, 8653.638], [2794.616, 3999.163]],
  '{"doors":"none","wear":40,"ribs":false}': [[59113.916, 51347.643], [59113.916, 51347.643], [14819.519, 14698.941], [24966.944, 25773.316], [1962.616, 2831.163]],
};
test('a hangar saved before is as it was: two leaves under a rail, no pockets', () => {
  const b = validateBuilding({ kind: 'hangar' }) as unknown as Record<string, unknown>;
  assert.equal(b.count, 2);
  assert.equal(b.pockets, false);
  assert.deepEqual(buildingLayout(b as never).parts.map((p) => p.id), ['shell-1', 'shell-2', 'front', 'back', 'door-a', 'door-b', 'sign']);
  for (const [saved, sizes] of Object.entries(BEFORE)) measure({ kind: 'hangar', ...JSON.parse(saved) }).forEach(([id, volume, area], i) => assert.ok(Math.abs(volume - sizes[i][0]) < 0.05 && Math.abs(area - sizes[i][1]) < 0.05, saved + ' ' + id));
});
test('the runway number runs on from plate to plate, and every plate lies flat with its paint up', () => {
  const parts = build({ kind: 'groundplates', wear: 0, tufts: false }), top = (p: KitPart) => { const q = printPose(p), b = q.boundingBox(); q.delete(); return b.max[2] - b.min[2]; };
  assert.equal(parts.length, 6);
  assert.ok(parts.every((p) => Math.abs(top(p) - 3.4) < 0.01), 'raised paint on each');
  // The plates meet in the joints: together as large as set.
  const box = parts.map((p) => p.solid.boundingBox());
  assert.ok(Math.min(...box.map((b) => b.min[0])) === 0 && Math.abs(Math.max(...box.map((b) => b.max[0])) - 240) < 0.01 && Math.abs(Math.max(...box.map((b) => b.max[1])) - 320) < 0.01);
  parts.forEach((p) => p.solid.delete());
});
test('what they refuse', () => {
  assert.throws(() => validateBuilding({ kind: 'controltower', storeys: 3 }), /storeys: 1 to 2/);
  assert.throws(() => validateBuilding({ kind: 'controltower', access: 'lift' }), /from the list/);
  assert.throws(() => validateBuilding({ kind: 'controltower', width: 20 }), /width: 80 to 170 mm/);
  assert.throws(() => validateBuilding({ kind: 'curvedhut', text: 'HUT ~' }), /no letter/);
  assert.throws(() => validateBuilding({ kind: 'curvedhut', bays: 1.5 }), /lengths: 1 to 10/);
  assert.throws(() => validateBuilding({ kind: 'brickhut', pitch: 60 }), /slope of the roof/);
  assert.throws(() => validateBuilding({ kind: 'brickhut', wear: 101 }), /Wear must be/);
  assert.throws(() => validateBuilding({ kind: 'groundplates', width: 900, length: 1200 }), /too large for one kit/);
  assert.throws(() => validateBuilding({ kind: 'groundplates', slab: NaN }), /size of a slab/);
  assert.throws(() => validateBuilding({ kind: 'hangar', count: 3 }), /2, 4, 6 or 8/);
});
test('they stand under Old airfield, and in the Track Planner', () => {
  assert.ok(PRESET_GROUPS.includes(AIRFIELD_GROUP as never));
  for (const p of AIRFIELD_PRESETS) {
    assert.ok(BUILDING_PRESETS.some((q) => q.id === p.id), p.id);
    sound(p.building, p.id);
    assert.ok(shapeOf(validateBuilding(p.building) as never)!.front!.p.every(Number.isFinite), p.id);
  }
});
