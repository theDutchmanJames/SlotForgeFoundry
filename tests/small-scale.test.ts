// Standard buildings whose parts ran into each other at a small scale, or with a low base or first row.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, standSizeFor, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Every part one body, and none in another. */
const apart = (b: object, label: string) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const boxes = parts.map((p) => p.solid.boundingBox());
    parts.forEach((p, i) => {
      const bodies = p.solid.decompose();
      assert.equal(bodies.length, 1, label + ': ' + p.name + ' in one body');
      bodies.forEach((q) => q.delete());
      for (let j = i + 1; j < parts.length; j++) {
        if (![0, 1, 2].every((k) => boxes[i].min[k] < boxes[j].max[k] && boxes[j].min[k] < boxes[i].max[k])) continue;
        const both = p.solid.intersect(parts[j].solid), v = both.volume();
        both.delete();
        assert.ok(v < 0.02, label + ': ' + p.name + ' runs into ' + parts[j].name + ' by ' + v.toFixed(2) + ' mm³');
      }
    });
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const preset = (id: string) => validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building);

for (const id of ['garage', 'classic', 'hut-legs', 'post-box', 'timing', 'commentary-booth', 'stand-mini', 'stand-bleachers'])
  test(id + ' at 1:64: no part runs into another', () => apart(scaleBuilding(preset(id), 64), id));

test('a hut on frames or legs with a thin base: the tabs stop short of the walls', () => {
  for (const standType of ['frames', 'tower', 'legs', 'column']) apart({ width: 80, depth: 70, height: 45, door: 'none', baseHeight: 3, thickness: { base: 2 }, standType, standSize: standType === 'tower' ? 48 : 12 }, standType);
});
test('a stand of frames with a low first row keeps a frame between its boards', () => {
  for (const curve of [null, { angle: 45, radius: 250, facing: 'in' }]) apart({ kind: 'grandstand', build: 'frames', benchStyle: 'wood', length: 160, rows: 3, rowDepth: 20, rowRise: 10, frontHeight: 3, curve }, curve ? 'curved' : 'straight');
});

test('another kind of stand gets a size that suits it', () => {
  const b = validateBuilding({ width: 80, depth: 70, height: 45, door: 'none', standType: 'legs' }) as Building;
  assert.equal(standSizeFor(b, 'legs'), 12);
  const tower = { ...b, standType: 'tower', standSize: standSizeFor(b, 'tower') };
  assert.ok(tower.standSize >= 30, String(tower.standSize));
  apart(tower, 'tower');
  assert.equal(standSizeFor(tower as Building, 'tower'), tower.standSize, 'a size that suits is kept');
  assert.equal(standSizeFor(tower as Building, 'legs'), 12, 'and back to legs');
  validateBuilding({ ...tower, standType: 'legs', standSize: standSizeFor(tower as Building, 'legs') });
});
