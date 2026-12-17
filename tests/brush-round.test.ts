// The brush's Round edges (src/mesh-sculpt.ts roundedWithin): edges rounded only near the triangles painted.
// A block painted on its top: the top's edges come out round, its bottom ones stay sharp.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { applySurfaceEdit, faceRuns } from '../src/mesh-sculpt.ts';
import { meshFromSolid, meshSignature, weldedMesh } from '../src/mesh-topology.ts';
import { vdbOf } from '../src/native/manifold.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const native = !!vdbOf(wasm);

function paintedTop(block: Manifold) {
  const input = meshFromSolid(block);
  const mesh = weldedMesh(input);
  const top: number[] = [];
  for (let f = 0; f < mesh.indices.length / 3; f++)
    if ([0, 1, 2].every((k) => mesh.positions[mesh.indices[f * 3 + k] * 3 + 2] > 19.99)) top.push(f);
  return { method: 'round' as const, sourceKey: meshSignature(input), selection: faceRuns(top), radius: 2, edges: 'outside' as const };
}

test('a block painted on its top: the top edges round, the bottom ones as sharp as before', { skip: !native && 'native engine only' }, () => {
  const block = wasm.Manifold.cube([30, 20, 20]);
  const out = applySurfaceEdit(wasm, block, paintedTop(block));
  try {
    const area = (z: number) => {
      const s = out.slice(z);
      const a = s.area();
      s.delete();
      return a;
    };
    assert.ok(Math.abs(area(2) - 600) < 1e-6, 'the bottom untouched: ' + area(2));
    assert.ok(area(19.8) < 600 - 10, 'the top edges rounded: ' + area(19.8));
    // A 2 mm round takes (1 − π/4) × 4 mm² from the section along each edge.
    const lost = block.volume() - out.volume();
    assert.ok(lost > 100 * 0.86 * 0.8 && lost < 100 * 0.86 * 3, 'what the top edges lost: ' + lost);
    assert.equal(out.decompose().length, 1);
  } finally {
    [block, out].forEach((m) => m.delete());
  }
});

test('on WebAssembly, the brush says rounding needs the native engine', { skip: native && 'WebAssembly only' }, () => {
  const block = wasm.Manifold.cube([30, 20, 20]);
  try {
    assert.throws(() => applySurfaceEdit(wasm, block, paintedTop(block)), /native geometry engine/);
  } finally {
    block.delete();
  }
});
