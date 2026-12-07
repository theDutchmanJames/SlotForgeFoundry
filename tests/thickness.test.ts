// Thickness of every part as the maker sets it, and buildings without a
// minimum size: a 20 × 20 mm hut is as good as a garage.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { KIT, buildGarage, printSize, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { TRIM } from '../src/geometry/opening-shapes.ts';
import { checkThickness, thicknessRoles, withThickness } from '../src/geometry/thickness.ts';

const wasm = await Module();
wasm.setup();
const built = (b: object) => buildGarage(wasm, validateBuilding(b)) as KitPart[];
const free = (parts: KitPart[]) => parts.forEach((p) => p.solid.delete());
const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;

test('a thickness is in force only while its building is built, and its dependants follow', () => {
  assert.equal(KIT.wall, 3);
  withThickness({ wall: 1, base: 1, roof: 0.5 }, () => {
    assert.equal(KIT.wall, 1);
    // The groove goes half through a thin base; the wall kept beside an opening is twice the wall.
    assert.equal(KIT.groove, 0.5);
    assert.equal(KIT.frame, 2);
    assert.ok(KIT.tabRoof + 0.2 < 0.5, 'the tab pocket stays inside the roof');
    withThickness({ wall: 2 }, () => assert.equal(KIT.wall, 2));
    assert.equal(KIT.wall, 1);
  });
  assert.equal(KIT.wall, 3);
  assert.equal(KIT.frame, 6);
  // Even when the build throws, the building's thickness goes with it.
  assert.throws(() => withThickness({ wall: 1 }, () => { throw Error('x'); }), /x/);
  assert.equal(KIT.wall, 3);
});

test('thicknesses are checked: known parts, 0.5 mm and up', () => {
  assert.equal(checkThickness(undefined), null);
  assert.equal(checkThickness({}), null);
  assert.deepEqual(checkThickness({ wall: 0.5, roof: 12 }), { wall: 0.5, roof: 12 });
  assert.throws(() => checkThickness({ wall: 0.4 }), /Walls must be between 0.5 and 200 mm thick/);
  assert.throws(() => checkThickness({ wall: '2' }), /Walls must be between/);
  assert.throws(() => checkThickness({ chimney: 2 }), /no "chimney"/);
  assert.throws(() => checkThickness([1]), /list of parts/);
  assert.throws(() => validateBuilding({ thickness: { seat: 2 } }), /no "seat"/);
  const b = validateBuilding({ thickness: { wall: 1.5 } }) as Building;
  assert.deepEqual(b.thickness, { wall: 1.5 });
  // Kept through a second check, as the page and the Library do.
  assert.deepEqual((validateBuilding(b) as Building).thickness, { wall: 1.5 });
  assert.ok(thicknessRoles(undefined).includes('sill'));
});

test('the walls, roof, door leaf, sill and step print as thick as set', () => {
  const base = { door: 'none', roof: 'flat', openings: [
    { wall: 'front', type: 'door', at: 40, width: 28, height: 48, step: true, leaf: 'plain' },
    { wall: 'back', type: 'window', at: 60, width: 40, height: 30, sill: 25, ledge: true },
  ] };
  const sizes = (thickness?: object) => {
    const parts = built(thickness ? { ...base, thickness } : base);
    const of = (id: string) => printSize(parts.find((p) => p.id === id)!);
    const out = { left: of('left')[2], roof: of('roof')[2], step: Math.min(...of('step-1')), ids: parts.map((p) => p.id) };
    free(parts);
    return out;
  };
  const before = sizes();
  assert.ok(near(before.left, KIT.wall), 'a wall prints flat, as thick as the kit: ' + before.left);
  const after = sizes({ wall: 1.2, roof: 1.5, step: 2 });
  assert.ok(near(after.left, 1.2), 'the wall: ' + after.left);
  assert.ok(near(after.roof, 1.5), 'the roof: ' + after.roof);
  assert.ok(near(after.step, 2), 'the step: ' + after.step);
  assert.deepEqual(after.ids, before.ids);
  assert.equal(TRIM.ledge, 3, 'the window sill back to the kit after the build');
});

test('a miniature hut of 20 × 20 mm builds with thin walls, every roof, a door, a window and a storey', () => {
  const thin = { wall: 0.8, floor: 0.8, roof: 0.8, base: 0.8, frame: 0.5, door: 0.5 };
  for (const roof of ['flat', 'slope', 'gable', 'hip', 'gambrel', 'mansard', 'sawtooth', 'vault'])
    for (const extra of [
      { door: 'none', openings: [{ wall: 'front', type: 'door', at: 10, width: 6, height: 12 }] },
      { door: 'none', openings: [{ wall: 'left', type: 'window', at: 10, width: 6, height: 5, sill: 8 }] },
      { upper: [{ height: 15 }] },
    ]) {
      const parts = built({ width: 20, depth: 20, height: 20, baseHeight: 2, doorWidth: 10, doorHeight: 12, breakAt: 4, rise: 6, roof, ...extra, thickness: thin });
      for (const p of parts) assert.ok(!p.solid.isEmpty(), roof + ' ' + p.id);
      const all = parts.map((p) => printSize(p));
      assert.ok(all.every((s) => s.every((v) => v <= 40)), roof + ': every part is miniature');
      free(parts);
    }
  // With the kit's 3 mm walls a door does not fit 20 mm: said so plainly.
  assert.throws(() => validateBuilding({ width: 20, depth: 20, height: 20, doorWidth: 10 }), /door is too wide for this building: at most 2 mm/);
});
