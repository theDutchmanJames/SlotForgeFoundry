// Uneven faces: bricks, blocks and stones set back by differing amounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, printPose, validateBuilding } from '../src/geometry/building.ts';
import { faceCells, jointPolygons } from '../src/geometry/building-texture.ts';
import { checkKit } from '../src/geometry/kit-check.ts';

const wasm = await Module();
wasm.setup();
const box = (r: readonly (readonly number[])[]) => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))];

test('the faces lie between the joints, the same every time, at several depths, none past the ends', () => {
  for (const kind of ['brick', 'block', 'stone']) {
    const cells = faceCells(kind, [0, 160], [6, 70], 100, 11, 6, 2);
    assert.ok(cells.length > 10, kind);
    assert.deepEqual(cells, faceCells(kind, [0, 160], [6, 70], 100, 11, 6, 2));
    assert.equal(new Set(cells.map((c) => c.back)).size, 3, kind + ': three depths');
    const w = 0.6, uprights = jointPolygons(kind, [0, 160], [6, 70], { textureScale: 100, textureJoint: w }, 11, 6).map(box).filter((j) => j[2] - j[0] < 1);
    for (const c of cells) {
      const [a, lo, b, hi] = box(c.ring);
      assert.ok(a >= 2 && b <= 158 && lo >= 6 && hi <= 70);
      // Its sides are joints, and no joint runs through it.
      for (const x of [a, b]) if (x > 0.01 && x < 159.99) assert.ok(uprights.some((j) => Math.abs((j[0] + j[2]) / 2 - x) < 1e-6 && j[1] < hi && j[3] > lo), kind + ' at ' + x);
      assert.ok(!uprights.some((j) => (j[0] + j[2]) / 2 > a + 1e-6 && (j[0] + j[2]) / 2 < b - 1e-6 && j[1] < hi - 1e-6 && j[3] > lo + 1e-6), kind + ': a joint through a face');
    }
  }
  assert.deepEqual(faceCells('planks', [0, 100], [0, 50], 100), []);
});

const plain = { wallTexture: 'stone', roof: 'gable', openings: [{ wall: 'left', type: 'window', at: 60, width: 24, height: 24, sill: 25, frame: true }] };
const kinds = [
  ['a garage', plain],
  ['a shape', { kind: 'footprint', shape: 'L', width: 160, depth: 140, wing: 60, wallTexture: 'block' }],
  ['sections', { kind: 'sections', wallTexture: 'brick', sections: [{ id: 's1', name: 'Hall', width: 140, depth: 100, height: 60, wallTexture: 'brick' }] }],
] as const;
test('every kind of building takes them: less plastic, single bodies, no part into another, printing clean', () => {
  for (const [name, b] of kinds) {
    const settings: object = name === 'sections' ? { ...b, wallTexture: undefined } : b;
    const clean = Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined));
    const flat = buildGarage(wasm, clean), uneven = buildGarage(wasm, { ...clean, textureRelief: 0.6 });
    const volume = (parts: typeof flat) => parts.filter((p) => p.role === 'wall').reduce((s, p) => s + p.solid.volume(), 0);
    assert.ok(volume(uneven) < volume(flat) - 100, name + ': ' + volume(uneven) + ' / ' + volume(flat));
    for (const p of uneven) {
      const bodies = p.solid.decompose();
      assert.equal(bodies.length, 1, name + ': ' + p.name);
      bodies.forEach((q) => q.delete());
    }
    assert.deepEqual(checkKit(uneven), [], name);
    for (const p of [...flat, ...uneven]) p.solid.delete();
  }
});

test('the face steps back by a third of the depth at a time, the joints deeper still, the back of the wall whole', () => {
  const parts = buildGarage(wasm, { ...plain, textureRelief: 0.6 });
  const wall = printPose(parts.find((p) => p.id === 'back')!);
  // The outside prints up: the area at each height falls at each step, and is whole below the joints (0.5 + 0.6 deep).
  const at = (down: number) => { const s = wall.slice(3 - down); const a = s.area(); s.delete(); return a; };
  const areas = [0.1, 0.3, 0.5, 0.7, 1.2].map(at);
  for (let i = 1; i < areas.length; i++) assert.ok(areas[i] > areas[i - 1] + 50, areas.join(', '));
  wall.delete();
  for (const p of parts) p.solid.delete();
});

test('on a built wall every step between two faces lies in a joint', () => {
  // Just under the face only level stones are left; just above the joints' floor, everything but the joints.
  // So growing the joints a hair covers every edge between the two: no step runs across a stone.
  for (const wallTexture of ['stone', 'brick', 'block']) {
    const parts = buildGarage(wasm, { roof: 'flat', wallTexture, textureRelief: 0.6 });
    const wall = printPose(parts.find((p) => p.id === 'back')!);
    const top = wall.boundingBox().max[2];
    const level = wall.slice(top - 0.1), stones = wall.slice(top - 0.7);
    // Each stone, shrunk clear of its joints' sides, is wholly there or wholly gone at the face.
    let odd = 0, seen = 0;
    const each = stones.decompose();
    for (const s of each) {
      const core = s.offset(-0.05, 'Miter', 2), hit = core.intersect(level), share = hit.area() / Math.max(1e-9, core.area());
      if (s.area() < 400 && core.area() > 1) { seen++; if (share > 0.02 && share < 0.98) odd++; }
      for (const q of [core, hit]) q.delete();
    }
    assert.ok(seen > 40 && odd <= seen * 0.02, wallTexture + ': ' + odd + ' of ' + seen + ' stepped across');
    for (const q of [...each, level, stones, wall]) q.delete();
    for (const p of parts) p.solid.delete();
  }
});

test('too deep for the wall is refused, plain walls take any', () => {
  assert.throws(() => validateBuilding({ ...plain, textureRelief: 1.2 }), /Uneven faces must be between 0 and 1 mm/);
  assert.throws(() => validateBuilding({ kind: 'footprint', wall: 2, textureRelief: 0.8 }), /at most 0\.5 mm in walls 2 mm thick/);
  assert.throws(() => validateBuilding({ kind: 'footprint', wall: 1, textureRelief: 0.2 }), /too thin for uneven faces/);
  assert.equal((validateBuilding({}) as { textureRelief?: number }).textureRelief, 0);
});
