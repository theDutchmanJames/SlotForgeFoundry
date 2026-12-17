// Hollow out's extras (src/geometry/shell-simplify.ts hollowExtras): drain holes from the cavity's lowest places
// down through the floor, and a gyroid lattice in the cavity joined to its walls. Both engines.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { applyEdit } from '../src/editor.ts';
import { checkProject, newProject } from '../src/project.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
// The top of a 40 × 30 × 20 box (its frame and outline), and the box.
const frame = { origin: [0, 0, 20], normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] };
const rect = [[[-20, -15], [20, -15], [20, 15], [-20, 15]]];
const closedHollow = { type: 'hollow', frame, loops: rect, thickness: 2, closed: true };
function box() {
  const c = wasm.Manifold.cube([40, 30, 20]);
  const b = c.translate([-20, -15, 0]);
  c.delete();
  return b;
}

test('a sealed hollow box with two drain holes: two round holes through its floor into the cavity', () => {
  const part = box();
  const plain = applyEdit(wasm, part, closedHollow as never) as Manifold;
  const drained = applyEdit(wasm, part, { ...closedHollow, drain: { count: 2, diameter: 3 } } as never) as Manifold;
  try {
    // Two 3 mm holes through the 2 mm floor.
    const holes = plain.volume() - drained.volume();
    assert.ok(Math.abs(holes - 2 * Math.PI * 1.5 ** 2 * 2) < 1, 'two holes through the floor: ' + holes);
    // Sealed, the cavity's surface is apart from the outside; opened by the holes, they are one surface.
    assert.equal(plain.decompose().length, 2);
    assert.equal(drained.decompose().length, 1, 'the cavity opens to the outside');
  } finally {
    [part, plain, drained].forEach((m) => m.delete());
  }
});

test('a gyroid lattice fills the cavity, joined to the walls as one body', () => {
  const part = box();
  const plain = applyEdit(wasm, part, closedHollow as never) as Manifold;
  const latticed = applyEdit(wasm, part, { ...closedHollow, infill: { cell: 10, wall: 0.8 } } as never) as Manifold;
  try {
    const added = latticed.volume() - plain.volume();
    const cavity = 36 * 26 * 16;
    // A gyroid sheet 0.8 mm thick with 10 mm cells fills roughly 0.8 × 3.1 / 10 of a cavity.
    assert.ok(added > cavity * 0.15 && added < cavity * 0.35, 'the lattice: ' + added + ' of ' + cavity);
    // Joined to the walls, with no loose piece or sliver: the outside, and the gyroid's two channels through the
    // cavity (a gyroid parts space in two), each its own sealed hollow.
    const bodies = latticed.decompose();
    assert.equal(bodies.length, 3, 'the outside and two channels');
    for (const b of bodies) assert.ok(Math.abs(b.volume()) > 100, 'no sliver: ' + b.volume());
    bodies.forEach((b) => b.delete());
  } finally {
    [part, plain, latticed].forEach((m) => m.delete());
  }
});

test('extras that cannot work are said, and refused in a saved project', () => {
  const part = box();
  try {
    assert.throws(() => applyEdit(wasm, part, { ...closedHollow, drain: { count: 9, diameter: 3 } } as never), /1 to 4 drain holes/);
    assert.throws(() => applyEdit(wasm, part, { ...closedHollow, infill: { cell: 10, wall: 6 } } as never), /under half its cell/);
  } finally {
    part.delete();
  }
  const p = newProject();
  p.mode = 'editor';
  (p.editor.ops as unknown[]).push({ ...closedHollow, id: 'h', target: 'body', infill: { cell: 1, wall: 0.4 } });
  assert.throws(() => checkProject(JSON.parse(JSON.stringify(p))), /lattice cell/);
});

test('with a lattice, two drain holes open both of its channels', () => {
  const part = box();
  const both = applyEdit(wasm, part, { ...closedHollow, infill: { cell: 10, wall: 0.8 }, drain: { count: 2, diameter: 3 } } as never) as Manifold;
  try {
    // Both channels open to the outside: one surface, no sealed hollow left.
    assert.equal(both.decompose().length, 1);
  } finally {
    [part, both].forEach((m) => m.delete());
  }
});
