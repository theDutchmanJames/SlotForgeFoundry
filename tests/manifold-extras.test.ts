// Manifold's setProperties and levelSet, which call back into JavaScript: the same answers on either engine
// (npm test runs WebAssembly, npm run test:native the native one).
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';

const wasm = await Module();
wasm.setup();

test('setProperties gives every vertex the properties a JavaScript function works out', () => {
  const cube = wasm.Manifold.cube([2, 4, 6], true);
  // One property per vertex besides its position: its height, plus 10.
  const marked = cube.setProperties(1, (prop, position) => {
    prop[0] = position[2] + 10;
  });
  try {
    assert.equal(marked.numProp(), 1, 'one property beside the position');
    const mesh = marked.getMesh();
    assert.equal(mesh.numProp, 4);
    for (let v = 0; v < mesh.numVert; v++) {
      const [, , z] = mesh.position(v);
      assert.equal(mesh.extras(v)[0], z + 10);
    }
    assert.ok(Math.abs(marked.volume() - 48) < 1e-9, 'the solid unchanged');
  } finally {
    cube.delete();
    marked.delete();
  }
});

test('levelSet makes the solid where a JavaScript distance function is positive', () => {
  const r = 5;
  const ball = wasm.Manifold.levelSet(([x, y, z]) => r - Math.hypot(x, y, z), { min: [-6, -6, -6], max: [6, 6, 6] }, 0.5);
  try {
    assert.equal(ball.status(), 'NoError');
    const exact = (4 / 3) * Math.PI * r ** 3;
    assert.ok(Math.abs(ball.volume() - exact) / exact < 0.01, ball.volume() + ' is within 1 % of ' + exact);
    assert.equal(ball.genus(), 0);
  } finally {
    ball.delete();
  }
});
