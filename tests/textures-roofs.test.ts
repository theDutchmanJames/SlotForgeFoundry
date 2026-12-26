// The roof textures of geometry/textures/roofs.ts: in one piece at every scale
// and wear, with roof left under them, also where panels meet and round dormers and rooflights.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { faceCuts, jointMarks, roofJoints } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { ROOFS } from '../src/geometry/textures/roofs.ts';
import { drawnAt, type PatternArea } from '../src/geometry/textures/pattern.ts';
import type { Deletable, Manifold, Own } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const kept = <T>(run: (own: Own) => T): T => {
  const temp: Deletable[] = [];
  try {
    return run((s) => (temp.push(s), s));
  } finally {
    temp.forEach((s) => s.delete());
  }
};
const settings = { textureScale: 100, textureJoint: 0.6, textureDepth: 0.5 };
/** A roof panel lying flat, 80 by 60 mm, its texture cut in. */
const panel = (own: Own, id: string, o: object, thick: number) => {
  const slab = own(wasm.Manifold.cube([80, 60, thick]));
  const cuts = faceCuts(wasm, own, id, { ...settings, ...o }, { place: 'roof', x: [-2, 82], y: [-2, 62], yOrigin: 0, seed: 1, most: thick - 0.8, topMargin: 3, at: (q) => own(q.transform([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, thick + 1, 1])) });
  return { slab, cut: own(slab.subtract(own(wasm.Manifold.union(cuts)))) };
};
const bodies = (own: Own, s: Manifold) => s.decompose().map(own).filter((b) => b.volume() > 1).length;

test('the roofs asked for are there', () => {
  assert.deepEqual(ROOFS.map((p) => p.id), ['slates', 'pantiles', 'fishscale', 'thatch', 'rustysheets']);
});

for (const { id } of ROOFS)
  test(id + ': one closed piece with roof left under it, at 1:24, 1:32 and 1:64, new, worn and very worn', () => {
    for (const textureScale of [133, 100, 50])
      for (const wear of [0, 50, 100])
        for (const thick of [2, 3])
          kept((own) => {
            const what = `${id} at ${textureScale} %, wear ${wear}, ${thick} mm`, { slab, cut } = panel(own, id, { textureScale, wear }, thick);
            assert.equal(cut.status(), 'NoError', what);
            assert.equal(bodies(own, cut), 1, what + ': loose pieces');
            assert.ok(slab.volume() - cut.volume() > 100, what + ': it shows');
            // Nothing is cut through the last 0.8 mm of it.
            const under = own(cut.intersect(own(wasm.Manifold.cube([80, 60, 0.79]))));
            assert.ok(Math.abs(under.volume() - 80 * 60 * 0.79) < 0.5, what + ': ' + under.volume());
          });
  });

test('every roof texture is the same each time', () => {
  for (const { id } of ROOFS)
    kept((own) => {
      const [a, b] = [1, 2].map(() => panel(own, id, { wear: 50 }, 3).cut);
      assert.equal(a.volume(), b.volume(), id);
      assert.equal(a.numTri(), b.numTri(), id);
    });
});

test('a wide roof does not take many shapes to draw', () => {
  // Counted, not timed: a busy machine is no fault of the pattern. A net of joined lines or a slope for every tile makes far more.
  for (const p of ROOFS)
    for (const scale of [100, 50]) {
      const k = drawnAt(p, scale), size = scale / 100;
      const a: PatternArea = { x: [0, 300 * size], y: [0, 100 * size], yOrigin: 0, k, joint: 0.6, depth: 0.5, seed: 1, place: 'roof', standing: false };
      const corners = p.draw(a).reduce((t, l) => t + ('waves' in l ? l.waves : l.rings).reduce((u, r) => u + r.length, 0) + (l.stand ?? []).reduce((u, r) => u + r.length, 0), 0);
      assert.ok(corners < 25000, `${p.id} at ${scale} %: ${corners}`);
    }
});

test('a small thatched roof goes without the dressed ridge', () => {
  const thatch = ROOFS.find((p) => p.id === 'thatch')!;
  const stands = (high: number) => thatch.draw({ x: [0, 60], y: [-2, high + 2], yOrigin: 0, k: 1, joint: 0.6, depth: 0.5, seed: 1, place: 'roof', standing: false }).some((l) => l.stand?.length);
  assert.equal(stands(60), true);
  assert.equal(stands(20), false);
});

// Hips, a valley, a dormer and a rooflight.
const roofs: Record<string, object> = {
  'hip box': { width: 120, depth: 160, height: 60, roof: 'hip', pitch: 45, door: 'none', ridgeTiles: true, dormers: [{ x: 60, y: 20, width: 20, height: 12 }] },
  'gable box': { roof: 'gable', ridge: 'width', door: 'none', dormers: [{ x: 60, y: 30, width: 30, height: 18 }], rooflights: [{ x: 60, y: 135, width: 30, depth: 24 }] },
  'L with valleys': { kind: 'footprint', shape: 'L', width: 120, depth: 110, wing: 50, roofShape: 'hip', ridgeTiles: true },
};
for (const [name, b] of Object.entries(roofs))
  test(name + ': every roof part in as many pieces as a plain one, worn and small too', () => {
    const count = (o: object, scale: number) => {
      const whole = validateBuilding({ ...b, ...o } as never);
      const parts = buildGarage(wasm, (scale === 32 ? whole : scaleBuilding(whole as never, 64)) as never) as { id: string; role: string; solid: Manifold }[];
      try {
        return { textured: parts.filter((p) => jointMarks(p.solid.getMesh())?.kind === (o as { roofTexture?: string }).roofTexture).length, bodies: parts.map((p) => p.id + ' ' + kept((own) => bodies(own, p.solid))) };
      } finally {
        parts.forEach((p) => p.solid.delete());
      }
    };
    for (const scale of [32, 64]) {
      const plain = count({}, scale);
      for (const { id } of ROOFS)
        for (const wear of scale === 32 ? (name === 'L with valleys' ? [0, 80] : [80]) : [0]) {
          const got = count({ roofTexture: id, wear }, scale);
          assert.ok(got.textured, `${id} shows`);
          assert.deepEqual(got.bodies, plain.bodies, `${id} 1:${scale} wear ${wear}`);
        }
    }
  });

test('on the thin roof of a small kind, whose thickness is not told, a texture goes no deeper than a millimetre', () => {
  for (const { id } of ROOFS)
    kept((own) => {
      const slab = own(wasm.Manifold.cube([60, 40, 1.8]));
      const cut = own(slab.subtract(roofJoints(wasm, own, slab, { dir: [0, 1], t: 0, eave: [0, 0], topAt: () => 1.8, bounds: slab.boundingBox() }, settings, id)!));
      const under = own(cut.intersect(own(wasm.Manifold.cube([60, 40, 0.79]))));
      assert.ok(Math.abs(under.volume() - 60 * 40 * 0.79) < 0.5, id);
      assert.equal(bodies(own, cut), 1, id);
    });
});
