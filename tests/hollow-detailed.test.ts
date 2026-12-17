// Hollow out on a detailed, curved part (src/geometry/shell-simplify.ts offsetSolid): through its distance
// field on the native engine, by a Minkowski sum on WebAssembly. Either way the wall is the thickness asked
// for, to within 1 % of the exact shell's volume; a part of few flat faces keeps the exact way.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { offsetSolid, shellSolid } from '../src/geometry/shell-simplify.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();

test('a ball hollowed to a 2 mm wall comes within 1 % of the exact shell', () => {
  const made: Manifold[] = [];
  const own = <T extends { delete(): void }>(m: T) => (made.push(m as unknown as Manifold), m);
  try {
    const ball = own(wasm.Manifold.sphere(20, 96));
    const shell = shellSolid(wasm, ball, { thickness: 2, direction: 'inside', openings: [] }, own);
    const exact = (4 / 3) * Math.PI * (20 ** 3 - 18 ** 3);
    assert.ok(Math.abs(shell.volume() - exact) / exact < 0.01, shell.volume() + ' against ' + exact);
    assert.equal(shell.decompose().map(own).length, 2, 'the wall and nothing else: one body outside, the cavity');
  } finally {
    made.forEach((m) => m.delete());
  }
});

test('a part of few flat faces is offset exactly', () => {
  const made: Manifold[] = [];
  const own = <T extends { delete(): void }>(m: T) => (made.push(m as unknown as Manifold), m);
  try {
    const box = own(wasm.Manifold.cube([40, 30, 20], true));
    const shrunk = offsetSolid(wasm, box, -2, own);
    assert.ok(Math.abs(shrunk.volume() - 36 * 26 * 16) < 1e-6, 'a 2 mm smaller box, exactly: ' + shrunk.volume());
  } finally {
    made.forEach((m) => m.delete());
  }
});
