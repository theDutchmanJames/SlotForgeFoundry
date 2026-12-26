// The cladding patterns: sheet, plates, glass blocks, logs, shingles, boards
// and mosaic, each cut into a wall at every scale, new and worn.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { faceCuts } from '../src/geometry/building-texture.ts';
import { CLADDING } from '../src/geometry/textures/cladding.ts';
import { depthOf } from '../src/geometry/textures/layers.ts';
import { boundsOf, drawnAt, rect, type PatternArea, type Place } from '../src/geometry/textures/pattern.ts';
import type { Deletable, Manifold, Own } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const MINE = ['boxprofile', 'boxbroad', 'rivets', 'glassblock', 'logs', 'shakes', 'clapboard', 'mosaicwall'];
const patterns = MINE.map((id) => CLADDING.find((p) => p.id === id)!);
const areaOf = (k: number, place: Place = 'wall', joint = 0.6, depth = 0.5): PatternArea => ({ x: [0, 90], y: [0, 55], yOrigin: 0, k, joint, depth, seed: 5, place, standing: place === 'loose' });
const kept = <T>(run: (own: Own) => T): T => {
  const temp: Deletable[] = [];
  try {
    return run((s) => (temp.push(s), s));
  } finally {
    temp.forEach((s) => s.delete());
  }
};
const THICK = 3;
/** A slab with a pattern in it, face up, the face at z = THICK; cut no deeper than leaves 0.8 mm. */
function cut(own: Own, id: string, { long = 90, high = 55, scale = 32, wear = 0, place = 'wall' as Place, joint = 0.6, depth = 0.5 } = {}): Manifold {
  const room = own(new wasm.CrossSection([rect(1, 0.3, long - 1, high)], 'Positive')), corner = own(new wasm.CrossSection([rect(0, 0.3, long, high)], 'Positive'));
  const cuts = faceCuts(wasm, own, id, { textureScale: 3200 / scale, textureJoint: joint, textureDepth: depth, wear }, {
    place, x: [0, long], y: [0, high], seed: 3, standing: place === 'loose', most: THICK - 0.8, clip: { inner: room, corner },
    at: (q) => own(q.transform([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, THICK + 1, 1])),
  });
  assert.ok(cuts.length, id);
  return own(own(wasm.Manifold.cube([long, high, THICK])).subtract(own(wasm.Manifold.union(cuts))));
}

test('every cladding is offered on walls and on loose walls', () => {
  MINE.forEach((id, i) => assert.deepEqual([...(patterns[i]?.on ?? [])], ['wall', 'loose'], id));
});

test('one closed piece with wall left behind it, at 1:24, 1:32 and 1:64, new and worn', () => {
  for (const { id } of patterns)
    for (const place of ['wall', 'loose'] as const)
      for (const scale of [24, 32, 64])
        for (const wear of [0, 50, 100])
          kept((own) => {
            const what = `${id} on ${place} at 1:${scale}, wear ${wear}`, out = cut(own, id, { scale, wear, place });
            assert.equal(out.status(), 'NoError', what);
            const bodies = out.decompose().map(own);
            assert.equal(bodies.length, 1, what + ': ' + bodies.map((b) => b.volume().toFixed(3)).join(' '));
            // The back 0.8 mm is whole.
            const behind = own(out.intersect(own(wasm.Manifold.cube([90, 55, 0.79]))));
            assert.ok(Math.abs(behind.volume() - 90 * 55 * 0.79) < 0.1, what + ': wall behind it');
            assert.ok(out.volume() < 90 * 55 * THICK - 100, what + ': it shows');
          });
});

test('also with the widest, deepest joints on the smallest drawing', () => {
  for (const { id } of patterns)
    for (const [joint, depth] of [[1.5, 1], [0.4, 0.3]])
      kept((own) => {
        const out = cut(own, id, { scale: 64, joint, depth });
        assert.equal(out.decompose().map(own).length, 1, `${id}, joints ${joint} by ${depth}`);
      });
});

test('the same every time, and another wall gets another', () => {
  for (const p of patterns) {
    const a = areaOf(drawnAt(p, 100));
    assert.deepEqual(p.draw(a), p.draw(a), p.id);
    assert.deepEqual(p.units?.(a), p.units?.(a), p.id);
    if (['logs', 'shakes', 'clapboard', 'mosaicwall'].includes(p.id)) assert.notDeepEqual(p.draw(a), p.draw({ ...a, seed: 6 }), p.id + ': another seed');
  }
  kept((own) => {
    for (const id of MINE) {
      const [a, b] = [cut(own, id, { wear: 50 }), cut(own, id, { wear: 50 })];
      assert.equal(a.volume(), b.volume(), id);
      assert.equal(a.numTri(), b.numTri(), id);
    }
  });
});

test('standing, no ledge of a lapped board or shingle is deeper than a joint', () => {
  for (const id of ['clapboard', 'shakes']) {
    const p = CLADDING.find((q) => q.id === id)!;
    const deepest = (place: Place) => Math.max(...p.draw(areaOf(1, place)).map(depthOf));
    assert.ok(deepest('loose') <= 1, id);
    if (id === 'clapboard') assert.ok(deepest('wall') > 1.4, id + ': more shadow face up');
    else assert.ok(deepest('wall') <= 1, id);
  }
});

test('logs are round, and never so steep that they hang when they print standing', () => {
  const p = CLADDING.find((q) => q.id === 'logs')!;
  for (const k of [0.5, 1, 2])
    for (const depth of [0.3, 0.5, 1]) {
      const [log] = p.draw(areaOf(k, 'loose', 0.6, depth));
      assert.ok('waves' in log);
      for (const wave of log.waves)
        wave.slice(1).forEach(([at, d], i) => assert.ok(Math.abs(d - wave[i][1]) * depth <= 1.001 * (at - wave[i][0]), `k ${k}, depth ${depth}`));
      assert.ok(depthOf(log) * depth >= 0.6, 'round enough to see');
    }
});

test('shingles stay wide enough to print, and no gap lies over the gap below', () => {
  const p = CLADDING.find((q) => q.id === 'shakes')!;
  for (const scale of [200, 100, 50])
    for (const seed of [1, 2, 3, 4, 5]) {
      const a = { ...areaOf(drawnAt(p, scale)), seed }, byRow = new Map<number, number[]>();
      for (const u of p.units!(a)) {
        const [x0, y0, x1] = boundsOf(u);
        assert.ok(x1 - x0 - a.joint >= 0.8 - 1e-9, `a shingle ${x1 - x0} wide at ${scale} %`);
        const key = Math.round(y0 * 1000);
        byRow.set(key, [...(byRow.get(key) ?? []), x0]);
      }
      const all = [...byRow.values()];
      all.slice(1).forEach((row, i) => row.forEach((x) => assert.ok(all[i].every((g) => Math.abs(g - x) >= a.joint - 1e-9), `gaps in line at ${x}, ${scale} %, seed ${seed}`)));
    }
});

test('a wall of 300 by 100 mm is cut quickly', () => {
  // Loose, for a busy machine: about a second on a quiet one.
  for (const { id } of patterns)
    kept((own) => {
      const t = performance.now();
      cut(own, id, { long: 300, high: 100 }).numTri();
      const ms = performance.now() - t;
      assert.ok(ms < 6000, `${id}: ${Math.round(ms)} ms`);
    });
});
