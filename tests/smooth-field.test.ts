// The brush's Smooth by the part's shape (src/mesh-sculpt.ts, native/src/vdb.cc SmoothRegion): the corners that
// move are put onto the surface smoothed around them. A bumpy ball's brushed top comes out much smoother, the
// rest of it is not touched, and on WebAssembly it says what it needs.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { editedSurfaceMesh, faceRuns } from '../src/mesh-sculpt.ts';
import { meshFromSolid, meshSignature, weldedMesh } from '../src/mesh-topology.ts';
import { vdbOf } from '../src/native/manifold.ts';

const wasm = await Module();
wasm.setup();
const native = !!vdbOf(wasm);

/** A ball of radius 20 whose corners are pushed in and out by up to 0.4 mm, the same every run. */
function bumpyBall() {
  const ball = wasm.Manifold.sphere(20, 96);
  const mesh = ball.getMesh();
  ball.delete();
  const p = mesh.vertProperties;
  for (let v = 0; v < p.length / mesh.numProp; v++) {
    const bump = 1 + (Math.sin(v * 12.9898) * 43758.5453 % 1) * 0.02;
    for (let c = 0; c < 3; c++) p[v * mesh.numProp + c] *= bump;
  }
  const solid = new wasm.Manifold(mesh);
  const out = meshFromSolid(solid);
  solid.delete();
  return out;
}
/** How far the corners stray from a ball, as a spread (mm). */
function spread(positions: Float32Array, corners: number[]) {
  const r = corners.map((v) => Math.hypot(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]));
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / r.length);
}

function brushTop(input: ReturnType<typeof bumpyBall>) {
  const mesh = weldedMesh(input);
  const faces: number[] = [];
  for (let f = 0; f < mesh.indices.length / 3; f++)
    if ([0, 1, 2].every((k) => mesh.positions[mesh.indices[f * 3 + k] * 3 + 2] > 10)) faces.push(f);
  return {
    mesh,
    op: { method: 'smooth' as const, sourceKey: meshSignature(input), selection: faceRuns(faces), iterations: 3, strength: 1, protectEdges: false, field: true },
  };
}

test('a bumpy ball brushed on top: the bumps halved, its size kept, no corner sliding, the rest exactly as it was', { skip: !native && 'native engine only' }, () => {
  const input = bumpyBall();
  const { mesh, op } = brushTop(input);
  const out = editedSurfaceMesh(wasm, input, op);
  const top: number[] = [],
    rest: number[] = [];
  for (let v = 0; v < mesh.positions.length / 3; v++) (mesh.positions[v * 3 + 2] > 12 ? top : rest).push(v);
  const before = spread(mesh.positions, top),
    after = spread(out.positions, top);
  assert.ok(after < before / 2, 'the bumps: ' + before.toFixed(3) + ' → ' + after.toFixed(3) + ' mm');
  // Straight onto the surface: a corner moves in or out, not along it (smoothing towards neighbours slides them).
  for (const v of top) {
    const a = [0, 1, 2].map((c) => mesh.positions[v * 3 + c]),
      b = [0, 1, 2].map((c) => out.positions[v * 3 + c]);
    const cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b);
    assert.ok(20 * Math.acos(Math.min(1, cos)) < 0.2, 'a corner slid along the ball');
  }
  for (const v of rest.filter((v) => mesh.positions[v * 3 + 2] < 9))
    for (let c = 0; c < 3; c++) assert.equal(out.positions[v * 3 + c], mesh.positions[v * 3 + c], 'a corner away from the brush moved');
  // Smoothed, not shrunk: the top stays on the ball.
  const radius = top.reduce((a, v) => a + Math.hypot(out.positions[v * 3], out.positions[v * 3 + 1], out.positions[v * 3 + 2]), 0) / top.length;
  assert.ok(Math.abs(radius - 20) < 0.1, 'the top is still the ball: ' + radius);
});

test('on WebAssembly, smoothing by the shape says it needs the native engine', { skip: native && 'WebAssembly only' }, () => {
  const input = bumpyBall();
  assert.throws(() => editedSurfaceMesh(wasm, input, brushTop(input).op), /native geometry engine/);
});
