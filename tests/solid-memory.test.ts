// A building made with what was remembered of the builds before it is the building made from nothing:
// the same parts, sizes and colours, also after a change and after what was kept has been let go.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { jointMarks, passTag } from '../src/geometry/building-texture.ts';
import { asLabelled, remember } from '../src/geometry/solid-memory.ts';
import type { Wasm } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Each part: its id, volume and the area in each colour. */
function described(kernel: Wasm, b: object) {
  const parts = buildGarage(kernel, b, PLATE);
  try {
    return parts.map((p) => {
      const mesh = p.solid.getMesh(), marks = jointMarks(mesh)?.marks, areas: Record<number, number> = {};
      for (let t = 0; t < mesh.numTri; t++) {
        const [a, c, d] = [...mesh.verts(t)].map((v) => mesh.position(v)), u = [0, 1, 2].map((k) => c[k] - a[k]), w = [0, 1, 2].map((k) => d[k] - a[k]);
        areas[marks?.[t] ?? 0] = (areas[marks?.[t] ?? 0] ?? 0) + Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
      }
      return { id: p.id, volume: p.solid.volume(), areas };
    });
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
}
/** The same parts and sizes; colours too, unless only the shapes are to be held against each other. */
function same(a: ReturnType<typeof described>, b: ReturnType<typeof described>, label: string, colours = true) {
  assert.deepEqual(a.map((p) => p.id), b.map((p) => p.id), label);
  const sum = (o: Record<number, number>) => Object.values(o).reduce((x, y) => x + y, 0);
  a.forEach((p, i) => {
    assert.ok(Math.abs(p.volume - b[i].volume) < 0.01, label + ': volume of ' + p.id);
    assert.ok(Math.abs(sum(p.areas) - sum(b[i].areas)) < 0.5, label + ': surface of ' + p.id);
    if (!colours) return;
    for (const mark of new Set([...Object.keys(p.areas), ...Object.keys(b[i].areas)]))
      assert.ok(Math.abs((p.areas[+mark] ?? 0) - (b[i].areas[+mark] ?? 0)) < 0.5, label + ': colour ' + mark + ' of ' + p.id + ': ' + p.areas[+mark] + ' and ' + b[i].areas[+mark]);
  });
}
const preset = (id: string) => structuredClone(BUILDING_PRESETS.find((p) => p.id === id)!.building) as any; // any: changed below

// Box buildings, a shaped one, a tapered tower, props with turned shapes, a stand and a container.
for (const id of ['garage', 'footprint-t', 'booth-column', 'props-pit', 'stand-curved', 'stall-container', 'tyre-depot'])
  test(id + ': made again and after a change, the same as from nothing', () => {
    const memory = remember(wasm, 1e6, passTag), b = validateBuilding(preset(id));
    const again = () => memory.run(() => described(memory.wasm, b)), first = again();
    // Where two colours lie in one plane, the kernel by itself may show the other of the two.
    same(described(wasm, b), first, 'first', false);
    const made = memory.stats.made;
    same(first, again(), 'again');
    // Bends and tapers are a function of the kernel's and done again; nothing else may be.
    assert.ok(memory.stats.made - made <= made * 0.25, id + ' made ' + (memory.stats.made - made) + ' of ' + made + ' again');
    const next = preset(id);
    if (typeof next.height === 'number') {
      next.height += 1;
      const changed = validateBuilding(next);
      const fresh = remember(wasm, 1e6, passTag);
      same(fresh.run(() => described(fresh.wasm, changed)), memory.run(() => described(memory.wasm, changed)), 'changed');
      fresh.clear();
      same(first, again(), 'back');
    }
    memory.clear();
    assert.equal(memory.stats.triangles, 0);
    same(first, again(), 'after it was let go');
  });

// 'desert-sign' and 'trim-race-office' have colours in one plane.
for (const id of ['garage', 'trim-race-office', 'desert-sign'])
  test(id + ': a memory far too small for it shows the same colours', () => {
    const large = remember(wasm, 1e6, passTag), memory = remember(wasm, 3000, passTag), b = validateBuilding(preset(id)), first = large.run(() => described(large.wasm, b));
    for (let i = 0; i < 2; i++) same(first, memory.run(() => described(memory.wasm, b)), 'small memory');
    assert.ok(memory.stats.triangles <= 3000, String(memory.stats.triangles));
  });

test('the same cutter in two colours stays two', () => {
  const memory = remember(wasm, 1e5);
  memory.run(() => {
    const box = memory.wasm.Manifold.cube([1, 2, 3]);
    assert.notEqual(asLabelled(box, 'brick').originalID(), asLabelled(box, 'trim').originalID());
    assert.equal(asLabelled(box, 'brick').originalID(), asLabelled(box, 'brick').originalID());
  });
});

test('a solid from elsewhere is refused, and one deleted cannot be used', () => {
  const memory = remember(wasm, 1e5);
  memory.run(() => {
    const box = memory.wasm.Manifold.cube([1, 2, 3]), other = wasm.Manifold.cube([1, 1, 1]);
    assert.throws(() => box.add(other), /not made with the memory/);
    other.delete();
    box.delete();
    assert.throws(() => box.volume(), /after it was deleted/);
  });
});
test('outside a build an outline is extruded by the kernel itself', () => {
  remember(wasm, 1e5).run(() => {});
  const outline = wasm.CrossSection.square([2, 2]), solid = outline.extrude(3);
  assert.ok(solid instanceof wasm.Manifold);
  solid.delete();
  outline.delete();
});
