// Make a mould (src/geometry/mould.ts): a part turned into a block with its shape inside, in two halves parted
// where it is widest, with round keys and a pour hole, as an edit in the history. Both engines.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { encodeSTL } from '../src/editor.ts';
import { createEngine } from '../src/engine.ts';
import { mouldHalves, widestHeight } from '../src/geometry/mould.ts';
import { checkProject, newProject, toBase64, type EditOp } from '../src/project.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
function work() {
  const made: Manifold[] = [];
  return { own: <T extends { delete(): void }>(m: T) => (made.push(m as unknown as Manifold), m), done: () => made.forEach((m) => m.delete()) };
}

test('a ball is parted at its middle, its widest place', () => {
  const { own, done } = work();
  try {
    const ball = own(wasm.Manifold.sphere(10, 64));
    assert.ok(Math.abs(widestHeight(ball, own)) < 0.6, 'the middle');
    const cone = own(wasm.Manifold.cylinder(20, 10, 2, 64));
    assert.ok(widestHeight(cone, own) < 1, 'a cone parts at its wide foot');
  } finally {
    done();
  }
});

test('the halves: the block less the ball, keys up from the lower into sockets in the upper, a pour hole', () => {
  const { own, done } = work();
  try {
    const ball = own(wasm.Manifold.sphere(10, 64));
    const { lower, upper, split } = mouldHalves(wasm, ball, { type: 'mould', margin: 8, clearance: 0, keys: true, sprue: 6 }, own);
    const block = 36 ** 3;
    // Together: the block less the ball and the pour hole (the keys' bumps fill all but their gap).
    const together = lower.volume() + upper.volume();
    const sprue = Math.PI * 9 * 18;
    assert.ok(together < block - ball.volume() && together > block - ball.volume() - sprue - 50, 'the two halves: ' + together);
    assert.ok(lower.boundingBox().max[2] > split + 1, 'the keys stand up from the lower half');
    assert.ok(Math.abs(upper.boundingBox().min[2] - split) < 1e-6, 'the upper half starts at the parting');
    // The pour hole goes through the upper half's top: a ray down the middle meets the cavity, not a lid.
    const hits = upper.rayCast([0, 0, 30], [0, 0, 5]);
    assert.equal(hits.length, 0, 'nothing in the way down the pour hole to the ball');
  } finally {
    done();
  }
});

test('as an edit: the part becomes its two halves, checked when a project opens', (t) => {
  const ball = wasm.Manifold.sphere(10, 48);
  const project = newProject();
  project.mode = 'editor';
  project.editor.source = { data: toBase64(encodeSTL(ball)), label: 'Ball' };
  ball.delete();
  const engine = createEngine(wasm);
  t.after(() => engine.dispose());
  const op = { type: 'mould', id: 'm1', target: 'body', margin: 6, clearance: 0.2, keys: true, sprue: 5 } as unknown as EditOp;
  project.editor.ops = [op];
  const parts = engine.build(checkProject(JSON.parse(JSON.stringify(project))));
  assert.deepEqual(parts.map((p: { id: string }) => p.id).sort(), ['body', 'm1']);
  assert.ok(parts.every((p: { name: string }) => / mould, (lower|upper)$/.test(p.name)));
  project.editor.ops = [{ ...op, margin: 1 } as EditOp];
  assert.throws(() => checkProject(JSON.parse(JSON.stringify(project))), /mould wall of 2 to 50 mm/);
});
