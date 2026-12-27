// The tabs between the sections of a stand and the bays of a pit row, and parts that face aslant, as they print.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, printSize, validateBuilding } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { tabInWall } from '../src/geometry/section-tab.ts';

const wasm = await Module();
wasm.setup();
const make = (id: string, scale: 24 | 32 | 43 | 64) => buildGarage(wasm, scaleBuilding(validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building) as never, scale), { width: 200, depth: 200, margin: 5 });

test('a slot leaves two lines of wall outside it and is open inside', () => {
  for (const wall of [2, 2.4, 3, 4]) {
    const [t0, t1] = tabInWall(wall, 1.8, 0.15, 0), [s0, s1] = tabInWall(wall, 1.8, 0.15, 0.15);
    assert.ok(s0 >= 0.8 && s1 > wall && t1 - t0 >= 0.8 && Math.abs(t0 - s0 - 0.15) < 1e-9 && s1 > t1, wall + ': ' + [t0, t1, s0, s1]);
  }
  // The thinnest: still held by the wall.
  const [t0, t1] = tabInWall(1.2, 1.8, 0.15, 0);
  assert.ok(t0 <= 0.8 && t1 - t0 >= 0.8);
});

for (const [id, scale] of [['stand', 32], ['stand-curved', 32], ['stand-curved', 64], ['trim-grandstand', 32], ['trim-grandstand', 64], ['pit-boxes', 32], ['night-stand-bend', 43], ['night-stand-bend', 64]] as const)
  test(id + ' 1:' + scale + ': its sections have no thin walls at their joints and run into nothing', () => {
    const parts = make(id, scale);
    try {
      for (const f of checkKit(parts, 0.8).filter((q) => /section|Bay/.test(q.name))) {
        assert.ok(!f.air && !f.hits, f.name + ' ' + JSON.stringify(f));
        assert.ok((f.thin?.volume ?? 0) < 4, f.name + ': ' + f.thin?.volume + ' mm³ thin');
      }
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  });

// Thin walls: a tab stands in past them, and the frames under a raised stand make room for it.
for (const [id, scale] of [['stand-raised', 43], ['stand-raised', 64], ['stand-double', 64]] as const)
  test(id + ' 1:' + scale + ': its frames clear the tabs between its sections', () => {
    const parts = make(id, scale);
    try {
      assert.deepEqual(checkKit(parts, null).filter((f) => f.hits || f.air), []);
      for (const p of parts.filter((q) => /frame/.test(q.id))) {
        const bodies = p.solid.decompose();
        bodies.forEach((q) => q.delete());
        assert.equal(bodies.length, 1, p.name);
      }
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  });

test('the side railings of a podium print lying flat', () => {
  const parts = make('pit-row-modern', 32);
  try {
    const rails = parts.filter((p) => p.name.startsWith('Podium railing'));
    assert.equal(rails.length, 3);
    for (const p of rails) assert.ok(printSize(p)[2] < 3.2, p.name + ': ' + printSize(p));
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
});
