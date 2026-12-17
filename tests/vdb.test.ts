// OpenVDB's tools in the native engine (src/native/manifold.ts vdbOf, native/src/vdb.cc): a whole solid grown,
// shrunk, rounded and smoothed through its distance field, and a broken mesh made one closed solid. Native
// only: run by npm run test:native, skipped on WebAssembly.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { vdbOf } from '../src/native/manifold.ts';

const wasm = await Module();
wasm.setup();
const vdb = vdbOf(wasm);
const skip = !vdb && 'OpenVDB is in the native engine only';
const near = (value: number, expected: number, share: number, what: string) =>
  assert.ok(Math.abs(value - expected) <= Math.abs(expected) * share, what + ': ' + value.toFixed(2) + ' should be within ' + share * 100 + ' % of ' + expected.toFixed(2));

test('offset grows a cube by the distance all round, with rounded edges and corners, and shrinks it back', { skip }, () => {
  const cube = wasm.Manifold.cube([10, 10, 10], true);
  const grown = vdb!.offset(cube, 1, 0.1);
  const shrunk = vdb!.offset(cube, -1, 0.1);
  try {
    assert.equal(grown.status(), 'NoError');
    const bodies = grown.decompose();
    assert.equal(bodies.length, 1);
    bodies.forEach((b) => b.delete());
    // A 10 mm cube grown by 1 mm: faces, quarter-round edges and eighth-sphere corners.
    near(grown.volume(), 1000 + 6 * 100 + 12 * 10 * (Math.PI / 4) + (4 / 3) * Math.PI, 0.01, 'grown');
    const b = grown.boundingBox();
    near(b.max[0] - b.min[0], 12, 0.01, 'grown width');
    near(shrunk.volume(), 512, 0.01, 'shrunk to 8 mm');
  } finally {
    [cube, grown, shrunk].forEach((s) => s.delete());
  }
});

test('round takes the outside edges of a cube to the radius, and fills the inside corner of an L', { skip }, () => {
  const cube = wasm.Manifold.cube([10, 10, 10], true);
  const rounded = vdb!.round(cube, 1, 0.1, 'outside');
  // An L: two bars meeting at a right angle, with an inside corner.
  const a = wasm.Manifold.cube([10, 3, 5]);
  const b = wasm.Manifold.cube([3, 10, 5]);
  const ell = a.add(b);
  const filled = vdb!.round(ell, 1.5, 0.1, 'inside');
  try {
    assert.equal(rounded.status(), 'NoError');
    // Each edge loses (1 - π/4) r² along its length; the corners a little more.
    assert.ok(rounded.volume() < 1000 - 12 * 8 * (1 - Math.PI / 4) * 0.9 && rounded.volume() > 960, 'rounded: ' + rounded.volume());
    const b = rounded.boundingBox();
    near(b.max[0] - b.min[0], 10, 0.01, 'still 10 mm across');
    // The inside corner gains a fillet's worth: (1 - π/4) r² along its 5 mm height.
    assert.ok(filled.volume() > ell.volume() + 0.5 * (1 - Math.PI / 4) * 1.5 ** 2 * 5, 'filled: ' + filled.volume() + ' over ' + ell.volume());
  } finally {
    [cube, rounded, a, b, ell, filled].forEach((s) => s.delete());
  }
});

test('smooth takes the sharpness off a cube, and rebuild closes a mesh with a hole in it', { skip }, () => {
  const cube = wasm.Manifold.cube([10, 10, 10], true);
  const smooth = vdb!.smooth(cube, 0.2, 10);
  // A finely meshed ball (an imported STL, say) with six triangles taken out: no longer a closed solid.
  const ball = wasm.Manifold.sphere(5, 64);
  const mesh = ball.getMesh();
  const broken = new Uint32Array([...mesh.triVerts.slice(0, 300), ...mesh.triVerts.slice(318)]);
  const rebuilt = vdb!.rebuild(mesh.vertProperties, broken, 0.1);
  try {
    assert.equal(smooth.status(), 'NoError');
    assert.ok(smooth.volume() < 1000 && smooth.volume() > 900, 'smoothed: ' + smooth.volume());
    assert.throws(() => new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: mesh.vertProperties, triVerts: broken })), /Not manifold/);
    assert.equal(rebuilt.status(), 'NoError');
    assert.equal(rebuilt.genus(), 0);
    const bodies = rebuilt.decompose();
    assert.equal(bodies.length, 1, 'one body');
    bodies.forEach((b) => b.delete());
    near(rebuilt.volume(), ball.volume(), 0.02, 'rebuilt');
    assert.throws(() => vdb!.offset(cube, 1, 0.0001), /too fine/);
  } finally {
    [cube, smooth, ball, rebuilt].forEach((s) => s.delete());
  }
});
