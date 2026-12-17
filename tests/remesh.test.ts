// Reduce triangles → Even triangles (src/geometry/shell-simplify.ts simplifySolid with remesh): a part made again
// of triangles about one size across, from its distance field, on the native engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { applyEdit } from '../src/editor.ts';
import { checkProject, newProject } from '../src/project.ts';
import { vdbOf } from '../src/native/manifold.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const native = !!vdbOf(wasm);

test('a ball of long slivers made again of even triangles about 1 mm across', { skip: !native && 'native engine only' }, () => {
  // A ball stretched from a few rings and many slices: long thin triangles.
  const ball = wasm.Manifold.sphere(15, 200);
  const slivers = ball.scale([1, 1, 1]);
  const out = applyEdit(wasm, slivers, { type: 'simplify', deviation: 0.25, remesh: 1 } as never) as Manifold;
  try {
    assert.ok(Math.abs(out.volume() - slivers.volume()) / slivers.volume() < 0.01, 'the same ball: ' + out.volume());
    const mesh = out.getMesh();
    const sides: number[] = [];
    for (let f = 0; f < mesh.numTri; f++)
      for (let k = 0; k < 3; k++) {
        const a = mesh.position(mesh.triVerts[f * 3 + k]),
          b = mesh.position(mesh.triVerts[f * 3 + ((k + 1) % 3)]);
        sides.push(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      }
    sides.sort((x, y) => x - y);
    const median = sides[sides.length >> 1],
      p95 = sides[Math.floor(sides.length * 0.95)];
    assert.ok(median > 0.5 && median < 1.2, 'triangles about 1 mm across: ' + median);
    assert.ok(p95 < median * 2, 'and even: the longest sides near the typical one (' + p95 + ' against ' + median + ')');
  } finally {
    [ball, slivers, out].forEach((m) => m.delete());
  }
});

test('even triangles say what they need on WebAssembly, and a saved size of 0 is refused', () => {
  const box = wasm.Manifold.cube([10, 10, 10]);
  try {
    if (!native) assert.throws(() => applyEdit(wasm, box, { type: 'simplify', deviation: 0.25, remesh: 1 } as never), /native geometry engine/);
  } finally {
    box.delete();
  }
  const p = newProject();
  p.mode = 'editor';
  (p.editor.ops as unknown[]).push({ type: 'simplify', id: 's', target: 'body', deviation: 0.25, remesh: 0 });
  assert.throws(() => checkProject(JSON.parse(JSON.stringify(p))), /size above 0 mm/);
});
