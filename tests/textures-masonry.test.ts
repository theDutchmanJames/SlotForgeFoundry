// The masonry patterns (geometry/textures/masonry.ts): each in one piece with
// wall left behind it, the same every time, at every scale and wear, and quick.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { faceCuts } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { MASONRY } from '../src/geometry/textures/masonry.ts';
import { boundsOf, drawnAt, rect, type FlatLayer, type PatternArea } from '../src/geometry/textures/pattern.ts';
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
const area = (id: string, o: Partial<PatternArea> = {}): PatternArea => ({ x: [0, 90], y: [0, 60], yOrigin: 0, k: drawnAt(MASONRY.find((p) => p.id === id)!, 100), joint: 0.6, depth: 0.5, seed: 5, place: 'wall', standing: false, ...o });
const drawn = (id: string, o: Partial<PatternArea> = {}) => MASONRY.find((p) => p.id === id)!.draw(area(id, o));
/** A slab with a pattern in its top face, THICK thick, and the time it took. */
const THICK = 2.4;
function cut(own: Own, id: string, { wide = 90, high = 60, textureScale = 100, wear = 0, joint = 0.6, depth = 0.5, standing = false } = {}) {
  const slab = own(wasm.Manifold.cube([wide, high, THICK])), room = own(new wasm.CrossSection([rect(1.5, 0.3, wide - 1.5, high + 1)], 'Positive')),
    corner = own(new wasm.CrossSection([rect(-1, 0.3, wide + 1, high + 1)], 'Positive'));
  const started = process.cpuUsage().user;
  const cuts = faceCuts(wasm, own, id, { textureScale, textureJoint: joint, textureDepth: depth, wear }, { place: standing ? 'loose' : 'wall', x: [0, wide], y: [0, high], seed: 3, standing, most: THICK - 0.8, clip: { inner: room, corner }, at: (q) => own(q.transform([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, THICK + 1, 1])) });
  const out = own(slab.subtract(own(wasm.Manifold.union(cuts))));
  return { out, ms: (out.numTri(), (process.cpuUsage().user - started) / 1000), slab };
}
const bodies = (own: Own, s: Manifold) => s.decompose().map(own).length;

test('the walls asked for are there', () => {
  assert.deepEqual(MASONRY.map((p) => p.id), ['flemish', 'english', 'roman', 'oldbrick', 'rubble', 'flint', 'roughcast', 'fallenplaster', 'boardmarked', 'precast', 'vjoint']);
  for (const p of MASONRY) assert.deepEqual([...p.on], ['wall', 'loose'], p.id);
});

test('one closed piece, with wall behind it, at 1:24, 1:32 and 1:64 and wear 0, 50 and 100', () => {
  for (const p of MASONRY)
    for (const textureScale of [133, 100, 50])
      for (const wear of [0, 50, 100])
        kept((own) => {
          const { out, slab } = cut(own, p.id, { textureScale, wear }), what = `${p.id} at ${textureScale} %, wear ${wear}`;
          assert.equal(out.status(), 'NoError', what);
          assert.equal(bodies(own, out), 1, what + ': pieces');
          assert.ok(slab.volume() - out.volume() > 30, what + ': it shows');
          // Nothing reaches the last 0.8 mm: that much of the slab is whole.
          const behind = own(out.intersect(own(wasm.Manifold.cube([90, 60, 0.79]))));
          assert.ok(Math.abs(behind.volume() - 90 * 60 * 0.79) < 0.01, what + ': the wall behind it');
        });
});

test('the widest and the narrowest joints, and a standing wall', () => {
  for (const p of MASONRY)
    for (const o of [{ joint: 1.5, depth: 1, textureScale: 50 }, { joint: 0.4, depth: 0.3, textureScale: 200 }, { standing: true }])
      kept((own) => {
        const { out } = cut(own, p.id, o), what = p.id + ' ' + JSON.stringify(o);
        assert.equal(bodies(own, out), 1, what);
        // Enough stands at the face to be a wall, not a comb.
        const top = own(out.slice(THICK - 0.03)).area();
        assert.ok(top > 0.12 * 90 * 60 && top < 0.98 * 90 * 60, what + ': ' + top);
      });
});

test('the same wall gives the same pattern, another wall another one', () => {
  for (const p of MASONRY) assert.deepEqual(drawn(p.id), drawn(p.id), p.id);
  for (const id of ['oldbrick', 'rubble', 'flint', 'roughcast', 'fallenplaster', 'roman', 'boardmarked']) assert.notDeepEqual(drawn(id), drawn(id, { seed: 6 }), id);
});

test('each unit covers its share: together they fill the face, once', () => {
  for (const p of MASONRY)
    if (p.units)
      kept((own) => {
        const a = area(p.id), face = own(new wasm.CrossSection([rect(2, 2, 88, 58)], 'Positive'));
        const each = p.units!(a).map((u) => own(own(new wasm.CrossSection([u], 'Positive')).intersect(face)));
        const sum = each.reduce((t, c) => t + c.area(), 0), all = own(wasm.CrossSection.union(each)).area();
        assert.ok(all > 0.985 * face.area(), p.id + ': gaps, ' + all + ' of ' + face.area());
        assert.ok(sum < 1.02 * all, p.id + ': they overlap, ' + sum + ' / ' + all);
      });
});

test('English bond: no joint over a joint; long thin bricks neither', () => {
  for (const id of ['english', 'roman']) {
    const units = MASONRY.find((p) => p.id === id)!.units!(area(id)), rowsOf = new Map<string, number[]>();
    for (const u of units) {
      const [x, y] = boundsOf(u);
      rowsOf.set(y.toFixed(3), [...(rowsOf.get(y.toFixed(3)) ?? []), x]);
    }
    const all = [...rowsOf.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, x]) => x);
    assert.ok(all.length > 10);
    for (let i = 1; i < all.length; i++) for (const x of all[i]) for (const v of all[i - 1]) assert.ok(Math.abs(x - v) > 1.2, id + ': ' + x + ' over ' + v);
  }
});

test('fallen plaster: the bricks lie deeper than the plaster, their joints deeper still and only there', () => {
  const [gone, joints] = drawn('fallenplaster') as FlatLayer[];
  assert.ok((gone.depth ?? 1) > 0.5 && (joints.depth ?? 1) > (gone.depth ?? 1) + 0.4);
  kept((own) => {
    const patches = own(new wasm.CrossSection([...gone.rings], 'NonZero')), lines = own(new wasm.CrossSection([...joints.rings], 'NonZero'));
    // Small wobbles of the edge between the two sides of a joint aside.
    assert.ok(own(lines.subtract(patches)).area() < 0.01 * lines.area());
    const bare = own(patches.intersect(own(new wasm.CrossSection([rect(0, 0, 90, 60)], 'Positive')))).area() / (90 * 60);
    assert.ok(bare > 0.1 && bare < 0.6, 'patches: ' + bare);
  });
});

test('no sliver over the last joint, no groove running on under the face', () => {
  for (const id of ['english', 'roman', 'precast', 'boardmarked']) {
    // The joints of a face that ends just above one of them.
    const first = drawn(id, { y: [0, 500] }).find((l): l is FlatLayer => 'rings' in l && !!l.corner && l.mark !== 'face')!.rings[0], top = first[2][1] + 0.1;
    const last = drawn(id, { y: [0, top] }).find((l): l is FlatLayer => 'rings' in l && !!l.corner && l.mark !== 'face')!.rings.at(-1)!;
    assert.ok(boundsOf(last)[3] > top, id);
  }
  // An arched house, its cornice over the grooves of its upper wall: no bubbles inside.
  const parts = buildGarage(wasm, validateBuilding({ kind: 'archhouse', walls: 'vjoint' })) as { name: string; solid: Manifold }[];
  for (const q of parts) {
    kept((own) => assert.equal(bodies(own, q.solid), 1, q.name));
    q.solid.delete();
  }
});

test('a wall of 300 by 100 mm is cut quickly', () => {
  // In time of this process alone, the best of two, and generous: other work on the machine slows it down all the same.
  for (const p of MASONRY)
    kept((own) => {
      const took = () => cut(own, p.id, { wide: 300, high: 100 }).ms;
      const ms = Math.min(took(), took());
      assert.ok(ms < 6000, p.id + ': ' + Math.round(ms) + ' ms');
    });
});

test('on a building with openings every part stays in one piece', () => {
  const box = { width: 100, depth: 80, height: 60, roof: 'gable', door: 'none', openings: [{ wall: 'front', type: 'window', at: 40, width: 20, height: 20, sill: 20, frame: true }], quoins: true };
  for (const p of MASONRY)
    for (const scale of [24, 32, 64]) {
      const b = validateBuilding({ ...box, wallTexture: p.id, wear: 50 });
      const parts = buildGarage(wasm, scale === 32 ? b : validateBuilding(scaleBuilding(b, scale as never))) as { name: string; solid: Manifold }[];
      try {
        for (const q of parts) kept((own) => assert.equal(bodies(own, q.solid), 1, `${p.id} 1:${scale}: ${q.name}`));
      } finally {
        parts.forEach((q) => q.solid.delete());
      }
    }
});
