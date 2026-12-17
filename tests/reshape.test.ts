// Round & resize (src/geometry/reshape.ts, STL Edit → Change the part): every outside edge of a part rounded,
// inside corners filled, or the whole part grown or shrunk so printed parts fit. Exact on a part of few flat
// faces on either engine; a detailed part through its distance field on the native engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { checkReshape, reshapeDetail, reshapeSolid } from '../src/geometry/reshape.ts';
import { applyEdit } from '../src/editor.ts';
import { checkProject, newProject } from '../src/project.ts';
import { vdbOf } from '../src/native/manifold.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
function work(t: { after(fn: () => void): void }) {
  const made: Manifold[] = [];
  t.after(() => made.forEach((m) => m.delete()));
  return <T extends { delete(): void }>(m: T) => (made.push(m as unknown as Manifold), m);
}
const near = (v: number, want: number, share: number, what: string) => assert.ok(Math.abs(v - want) <= Math.abs(want) * share, what + ': ' + v + ' against ' + want);

test('a box: outside edges rounded, then shrunk 0.15 mm all round, as an edit in the history', (t) => {
  const own = work(t);
  const box = own(wasm.Manifold.cube([20, 20, 20], true));
  const rounded = reshapeSolid(wasm, box, { type: 'reshape', mode: 'outside', amount: 2 }, own);
  // A 20 mm cube with 2 mm rounds: the corners and edges of a 16 mm core grown by 2 mm.
  near(rounded.volume(), 16 ** 3 + 6 * 16 ** 2 * 2 + 12 * 16 * Math.PI * 4 / 4 + (4 / 3) * Math.PI * 8, 0.01, 'rounded');
  const b = rounded.boundingBox();
  near(b.max[0] - b.min[0], 20, 0.001, 'still 20 mm across');
  const shrunk = own(applyEdit(wasm, box, { type: 'reshape', mode: 'offset', amount: -0.15 } as never) as Manifold);
  near(shrunk.volume(), 19.7 ** 3, 1e-6, 'a 19.7 mm cube, exactly');
});

test('an L: its inside corner filled to the radius', (t) => {
  const own = work(t);
  const ell = own(own(wasm.Manifold.cube([30, 10, 10])).add(own(wasm.Manifold.cube([10, 30, 10]))));
  const filled = reshapeSolid(wasm, ell, { type: 'reshape', mode: 'inside', amount: 3 }, own);
  // The fillet adds (1 − π/4) r² along the 10 mm height of the inside corner.
  near(filled.volume() - ell.volume(), (1 - Math.PI / 4) * 9 * 10, 0.05, 'the fillet');
});

test('the detail suits the part and the size; settings that cannot work are said', () => {
  assert.equal(reshapeDetail(100, { mode: 'outside', amount: 1 }), 0.2);
  assert.equal(reshapeDetail(100, { mode: 'offset', amount: -0.15 }), 0.1);
  assert.equal(reshapeDetail(300, { mode: 'outside', amount: 0.1 }), 0.1, 'never finer than a three-thousandth');
  assert.throws(() => checkReshape({ mode: 'outside', amount: 0 }), /other than 0 mm/);
  assert.throws(() => checkReshape({ mode: 'outside', amount: -1 }), /above 0 mm/);
  assert.throws(() => checkReshape({ mode: 'sideways', amount: 1 }), /Choose to round/);
  const p = newProject();
  p.mode = 'editor';
  // A saved edit with a damaged size is refused on opening.
  (p.editor.ops as unknown[]).push({ type: 'reshape', id: 'r', target: 'body', mode: 'offset', amount: 0 });
  assert.throws(() => checkProject(JSON.parse(JSON.stringify(p))), /other than 0 mm/);
});

// On WebAssembly this takes Minkowski steps over the whole detailed part: about a minute, so native only.
test('a detailed part (a ball) rounded through its distance field', { skip: !vdbOf(wasm) && 'native engine only' }, (t) => {
  const own = work(t);
  // A ball fused to a box: a curved part with sharp edges where they meet.
  const part = own(own(wasm.Manifold.sphere(12, 64)).add(own(wasm.Manifold.cube([30, 30, 6], true))));
  const rounded = reshapeSolid(wasm, part, { type: 'reshape', mode: 'outside', amount: 1.5 }, own);
  assert.equal(rounded.status(), 'NoError');
  assert.ok(rounded.volume() < part.volume() && rounded.volume() > part.volume() * 0.95, 'a little taken off its edges: ' + rounded.volume() + ' of ' + part.volume());
});
