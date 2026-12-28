// Broken piece on a shaped or a connected building finds a free place in a
// wall by itself: on every standard building, clear of what is there, and what
// it finds can be built.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { addShellBreak, damageOf } from '../src/break-fields.ts';
import { editWalls } from '../src/building-edit.ts';
import { kitNotes } from '../src/building-kit.ts';
import { addBay } from '../src/building-outline.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { footprintWalls } from '../src/geometry/footprint-building.ts';

const wasm = await Module();
wasm.setup();
// any: a standard building of either kind, checked here.
const SHELLS = BUILDING_PRESETS.map((p) => ({ id: p.id, b: validateBuilding(p.building) as any })).filter(({ b }) => b.kind === 'footprint' || b.kind === 'sections');

test('a place on every standard building with room, inside its wall', () => {
  let found = 0;
  for (const { id, b } of SHELLS)
    for (let level = 0; level < (b.kind === 'sections' ? b.sections.length : 1 + b.upper.length); level++) {
      const next = addShellBreak(b, level);
      if (!next) continue;
      found++;
      const d = damageOf(next, level).at(-1)!, w = editWalls(next, level).find((q) => q.id === d.wall)!;
      assert.ok(d.at - d.width / 2 > 0 && d.at + d.width / 2 < w.length, id);
      const two = addShellBreak(next, level);
      if (two) assert.equal(damageOf(two, level).length, 2, id);
    }
  assert.ok(SHELLS.length > 5 && found >= SHELLS.length / 2, found + ' of ' + SHELLS.length);
});

for (const id of ['footprint-l', 'connected'])
  test(id + ': the first place builds, in every storey and section', () => {
    let b = SHELLS.find((p) => p.id === id)!.b;
    for (let level = 0; level < (b.kind === 'sections' ? b.sections.length : 1 + b.upper.length); level++) b = addShellBreak(b, level) ?? b;
    const parts = buildGarage(wasm, b, { width: 200, depth: 200, margin: 5 });
    assert.ok(parts.length);
    parts.forEach((p) => p.solid.delete());
  });

const HOLE = { wall: 'edge-1', at: 60, width: 40, depth: 30, kind: 'hole', above: 12, edge: 'bricks', skin: 0, rubble: 20, number: 1 };
const L = { kind: 'footprint', shape: 'L', width: 220, depth: 180, wing: 80, height: 75, wallTexture: 'brick', damage: [HOLE, { ...HOLE, wall: 'edge-6', at: 90, rubble: 0 }], upper: [{ height: 60, openings: [], damage: [{ ...HOLE, at: 110, rubble: 0 }] }] };

test('a building with a bay added and one made larger take their broken pieces along', () => {
  const b = validateBuilding(L) as any, on = (q: any, d: any) => { const w = footprintWalls(q).find((x) => x.id === d.wall)!; return [w.a[0] + w.dir[0] * d.at, w.a[1] + w.dir[1] * d.at]; };
  const cut = addBay(b, 'edge-3') as any, before = on(b, b.damage[1]), after = on(cut, cut.damage[1]);
  assert.notEqual(cut.damage[1].wall, 'edge-6', 'renumbered');
  assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 0.01, before + ' ' + after);
  const big = resizeWalls(b, 330, 270), g = big.building as any;
  assert.deepEqual([g.damage[0].at, g.upper[0].damage[0].at, big.dropped], [90, 165, []]);
  // Far smaller: what has no room goes, and is named.
  const small = resizeWalls(validateBuilding({ ...L, wing: 40, damage: [{ ...HOLE, at: 110, width: 190 }] }) as any, 120, 120);
  assert.ok(small.dropped.includes('a broken piece'), small.dropped.join());
});

test('the kit says where the rubble goes', () => {
  const b = validateBuilding(L) as any, parts = [{ id: 'rubble-1', name: 'Rubble 1' }];
  assert.match(kitNotes('L', b, parts as any, {}), /Rubble prints as it stands/);
  assert.doesNotMatch(kitNotes('L', b, [], {}), /Rubble/);
});
