// Carved rock: the rock gallery's face with crags, and the cutting, the rock alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, printPose, validateBuilding } from '../src/geometry/building.ts';
import { ROCK_GALLERY, buildRockGallery, rockAt, rockGalleryFootprint, type RockGallery } from '../src/geometry/rock-gallery.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { kitNotes, type KitBuilding } from '../src/building-kit.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 0 };

for (const shelter of [true, false])
  test((shelter ? 'the gallery' : 'the cutting') + ': whole bodies in relief, on their footprint, printing clean, running on across the joins', () => {
    const g = validateBuilding({ kind: 'rockgallery', shelter, relief: 10, length: 330 }) as unknown as RockGallery;
    const parts = buildGarage(wasm, g, PLATE);
    try {
      const short = { ...g, length: 100 }, one = buildGarage(wasm, short);
      assert.deepEqual(one.map((p) => p.id), buildingLayout(short).parts.map((p) => p.id));
      one.forEach((p) => p.solid.delete());
      const rocks = parts.filter((p) => p.id.startsWith('rock'));
      assert.ok(rocks.length >= 2);
      if (!shelter) assert.equal(rocks.length, parts.length);
      assert.deepEqual(checkKit(parts), []);
      const [, , x1, y1] = rockGalleryFootprint(g), front = shelter ? g.span : 0;
      for (const p of rocks) {
        assert.equal(p.solid.status(), 'NoError');
        const bodies = p.solid.decompose();
        assert.equal(bodies.length, 1, p.name);
        bodies.forEach((q) => q.delete());
        const box = p.solid.boundingBox();
        assert.ok(Math.abs(box.max[1] - y1) < 1e-4 && box.max[0] < x1 + 1e-4);
        // Real relief: at mid height the rock's depth varies by several mm, never thinner than its back.
        const depths: number[] = [];
        for (let x = box.min[0] + 3; x < box.max[0] - 3; x += 5) {
          const probe = wasm.Manifold.cube([0.2, 200, 0.2]).translate([x, front - 0.5, 30]);
          const hit = p.solid.intersect(probe), b = hit.boundingBox();
          depths.push(b.max[1] - b.min[1]);
          hit.delete();
          probe.delete();
        }
        assert.ok(Math.max(...depths) - Math.min(...depths) > 3, depths.map((d) => d.toFixed(1)).join(' '));
        assert.ok(Math.min(...depths) >= ROCK_GALLERY.rock - 1e-3);
        // It lies on its flat back: nothing but the plate under it.
        const printed = printPose(p), low = printed.slice(0.05), over = printed.project();
        assert.ok(Math.abs(low.area() - over.area()) < over.area() * 0.01, p.name + ' stands on its whole back');
        for (const s of [printed, low, over]) s.delete();
      }
      // Two runs meet with the same face: their end sections alike.
      const side = (p: (typeof rocks)[number], x: number) => { const t = p.solid.rotate([0, 90, 0]), s = t.slice(-x), a = s.area(); t.delete(); s.delete(); return a; };
      const join = rocks[0].solid.boundingBox().max[0];
      const a = side(rocks[0], join - 0.01), b = side(rocks[1], join + 0.01);
      assert.ok(Math.abs(a - b) < a * 0.04, a + ' / ' + b);
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  });

test('the rock is the same every time and uses its whole depth; a face without relief stays laid stone', () => {
  const at = Array.from({ length: 3000 }, (_, i) => rockAt((i % 60) * 5, Math.floor(i / 60) * 2.5));
  assert.ok(Math.min(...at) >= 0 && Math.max(...at) <= 1 && Math.max(...at) - Math.min(...at) > 0.7);
  assert.equal(rockAt(12.3, 45.6), rockAt(12.3, 45.6));
  const old = validateBuilding({ kind: 'rockgallery' }) as unknown as RockGallery;
  assert.deepEqual([old.relief, old.shelter], [0, true]);
  assert.deepEqual(rockGalleryFootprint(old), [0, -ROCK_GALLERY.pillarDepth - ROCK_GALLERY.overhang, 200, 220 + ROCK_GALLERY.rock]);
});

test('the notes of a cutting speak of the rock alone', () => {
  const b = validateBuilding({ kind: 'rockgallery', shelter: false, relief: 8 });
  const notes = kitNotes('Test', b as KitBuilding, buildingLayout(b).parts, {});
  assert.match(notes, /rock cutting kit/);
  assert.doesNotMatch(notes, /pillars|roof/);
});
test('a gallery with rock on its roof: whole, flat underneath, the same height where two pieces meet', () => {
  const parts = buildRockGallery(wasm, { kind: 'rockgallery', top: 'rock', relief: 8 }, { width: 200, depth: 200, margin: 5 });
  try {
    const roofs = parts.filter((p) => /^roof/.test(p.id));
    assert.equal(roofs.length, 4);
    for (const p of roofs) {
      const bodies = p.solid.decompose();
      assert.equal(bodies.length, 1, p.name);
      bodies.forEach((q) => q.delete());
      const { min, max } = p.solid.boundingBox();
      assert.ok(Math.abs(min[2] - 80) < 1e-6 && max[2] > 88, p.name + ' ' + min[2] + ' ' + max[2]);
    }
    // The area cut through each side of the join between the halves is the same.
    const at = (id: string, y: number) => { const m = parts.find((p) => p.id === id)!.solid, turned = m.rotate([90, 0, 0]), cs = turned.slice(y), a = cs.area(); cs.delete(); turned.delete(); return a; };
    const a = at('roof-valley-1', 109.95), b = at('roof-rock-1', 110.05);
    assert.ok(a > 100 && Math.abs(a - b) < 0.02 * a, a + ' ' + b);
  } finally {
    for (const p of parts) p.solid.delete();
  }
  assert.throws(() => buildRockGallery(wasm, { kind: 'rockgallery', top: 'grass' }), /Choose a flat roof/);
});
