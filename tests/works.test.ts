// The works beside the track: an empty factory and its ruin, steelworks, a brewery and a power station.
// Every part one body that prints without supports and fits the plate, at every scale.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { WORKS_COLOURS, WORKS_PRESETS } from '../src/building-presets-works.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 3 };
const kit = (b: object, label: string, look: (parts: KitPart[]) => void = () => {}) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    checkKit(parts, PLATE, label + ': ');
    look(parts);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};

for (const p of WORKS_PRESETS)
  test(p.name + ' prints at every scale', () => {
    assert.ok(WORKS_COLOURS[p.id], 'has colours');
    for (const scale of [24, 32, 64] as const) kit(scale === 32 ? p.building : scaleBuilding(validateBuilding(p.building), scale), p.id + ' 1:' + scale);
  });

test('a steel frame cut in two to fit the plate stays whole, piece by piece', () => {
  const b = { width: 290, depth: 96, height: 60, door: 'none', roof: 'gable', pitch: 10, ridge: 'width', overhangLeft: 0, overhangRight: 0, steel: { across: 'width', spacing: 60 } };
  kit(b, 'long frames', (parts) => {
    const frames = parts.filter((p) => /^steel-frame-\d+-\d+$/.test(p.id));
    assert.ok(frames.length >= 4, 'the frames are cut: ' + frames.length);
    for (const f of frames) {
      const bodies = f.solid.decompose();
      assert.equal(bodies.length, 1, f.name);
      bodies.forEach((q) => q.delete());
    }
  });
});
