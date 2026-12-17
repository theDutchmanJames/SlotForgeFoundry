// Wall thickness (native/src/thickness.cc, the Wall thickness view): for every triangle of a part, how thick its
// wall is there, from the triangle's middle straight in to the far side; on the native engine only.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { wallThicknessOf } from '../src/native/manifold.ts';

const wasm = await Module();
wasm.setup();
const measure = wallThicknessOf(wasm);
const skip = !measure && 'native engine only';
const surface = (solid: { getMesh(): { vertProperties: Float32Array; triVerts: Uint32Array; numProp: number } }) => {
  const mesh = solid.getMesh();
  const pos = new Float32Array((mesh.vertProperties.length / mesh.numProp) * 3);
  for (let v = 0; v < pos.length / 3; v++) for (let c = 0; c < 3; c++) pos[v * 3 + c] = mesh.vertProperties[v * mesh.numProp + c];
  return [pos, mesh.triVerts] as const;
};

test('a plate 40 × 30 × 2 mm: 2 mm through its faces, its length and width through its edges', { skip }, () => {
  const plate = wasm.Manifold.cube([40, 30, 2]);
  try {
    const t = measure!(...surface(plate));
    assert.equal(t.length, plate.numTri());
    for (const x of t) assert.ok([2, 30, 40].some((want) => Math.abs(x - want) < 0.01), 'a plate is 2, 30 or 40 mm through: ' + x);
    assert.equal(t.filter((x) => Math.abs(x - 2) < 0.01).length, 4, 'its top and bottom, two triangles each');
  } finally {
    plate.delete();
  }
});

test('a hollow ball with a 1.2 mm wall, outside and in', { skip }, () => {
  const outer = wasm.Manifold.sphere(20, 96);
  const inner = wasm.Manifold.sphere(18.8, 96);
  const shell = outer.subtract(inner);
  try {
    const t = measure!(...surface(shell));
    const sorted = [...t].sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    assert.ok(Math.abs(median - 1.2) < 0.05, 'the wall: ' + median);
    assert.ok(sorted[sorted.length - 1] < 1.4, 'nowhere through the cavity: ' + sorted[sorted.length - 1]);
  } finally {
    [outer, inner, shell].forEach((m) => m.delete());
  }
});

test('an L of 3 mm walls: 3 mm across each arm, never thinner', { skip }, () => {
  const a = wasm.Manifold.cube([30, 3, 20]);
  const b = wasm.Manifold.cube([3, 30, 20]);
  const ell = a.add(b);
  try {
    const t = measure!(...surface(ell));
    assert.ok(Math.abs(Math.min(...t) - 3) < 0.01, 'its walls: ' + Math.min(...t));
    for (const x of t) assert.ok(x > 2.99, 'nowhere thinner than its walls: ' + x);
    assert.ok(t.filter((x) => Math.abs(x - 3) < 0.01).length >= 8, 'both faces of each arm read 3 mm');
  } finally {
    [a, b, ell].forEach((m) => m.delete());
  }
});

test('a bad triangle is refused', { skip }, () => {
  assert.throws(() => measure!(new Float32Array(9), new Uint32Array([0, 1, 7])), /past the vertices/);
});

test('the summary: the thinnest wall, and the share of the surface thinner than the thinnest to print', async () => {
  const { thicknessSummary } = await import('../src/thickness-control.ts');
  // Two triangles of 0.5 mm² each: one 0.6 mm through, one 2 mm.
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]);
  const indices = new Uint16Array([0, 1, 2, 1, 3, 2]);
  const s = thicknessSummary([{ positions, indices, values: new Float32Array([0.6, 2]) }], 0.8);
  assert.ok(Math.abs(s.least - 0.6) < 1e-6);
  assert.equal(s.share, 0.5);
  assert.equal(thicknessSummary([{ positions, indices, values: new Float32Array([0.6, 2]) }], 0.5).share, 0);
});

test('a 16-bit index list is refused by the engine, not misread', { skip }, () => {
  assert.throws(() => measure!(new Float32Array(9), new Uint16Array([0, 1, 2]) as never), /Uint32Array/);
});
