// Copies of a whole part: where they go, how many, and that every one is a closed part of its own.
import assert from 'node:assert/strict';
import test from 'node:test';
import { copyMatrices, MAX_COPIES, replacesPart, ringRadius, validateCopies, type CopiesOp } from '../src/geometry/copies.ts';
import { createEngine } from '../src/engine.ts';
import { parseSTL, encodeSTL } from '../src/editor.ts';
import { checkProject, newProject, toBase64, type EditOp } from '../src/project.ts';
import init from 'manifold-3d';

const wasm = await init();
wasm.setup();
const stock = wasm.Manifold.cube([10, 6, 4]);
const data = toBase64(encodeSTL(stock));
stock.delete();

const box = { min: [0, 0, 0], max: [10, 6, 4] };
const step = (o: Partial<CopiesOp> = {}): CopiesOp => ({ id: 'c', kind: 'copy', axis: 'x', count: 3, gap: 5, angle: 360, keep: true, ...o });
const near = (a: number, b: number, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, a + ' is not ' + b);

function build(t: test.TestContext, ...ops: Partial<CopiesOp>[]) {
  const p = newProject();
  p.mode = 'editor';
  p.editor = { source: { label: 'Box', data }, ops: ops.map((o, i) => ({ target: 'body', type: 'copies', ...step({ id: 'c' + i, ...o }) }) as unknown as EditOp) };
  checkProject(JSON.parse(JSON.stringify(p)));
  const engine = createEngine(wasm);
  t.after(() => engine.dispose());
  const parts = engine.build(p) as { id: string; name: string }[];
  return parts.map((part) => {
    const solid = parseSTL(wasm, engine.export({ mode: 'part', id: part.id }));
    const { min, max } = solid.boundingBox(), volume = solid.volume();
    solid.delete();
    return { id: part.id, name: part.name, min, max, volume };
  });
}

test('a copy lies beside the part, with the gap between them', (t) => {
  const [a, b, ...rest] = build(t, { kind: 'copy' });
  assert.equal(rest.length, 0);
  near(a.min[0], 0);
  near(b.min[0], 15);
  near(b.volume, 240, 1e-3);
});
test('a row counts the part itself', (t) => {
  const parts = build(t, { kind: 'row', axis: 'y', count: 4, gap: 2 });
  assert.deepEqual(parts.map((p) => Math.round(p.min[1])), [0, 8, 16, 24]);
  assert.equal(new Set(parts.map((p) => p.id)).size, 4);
});
test('a mirrored part stands beside the part, or takes its place', (t) => {
  const two = build(t, { kind: 'mirror' });
  assert.equal(two.length, 2);
  near(two[1].min[0], 15);
  const one = build(t, { kind: 'mirror', keep: false });
  assert.equal(one.length, 1);
  near(one[0].min[0], 0);
  near(one[0].volume, 240, 1e-3); // still the right way out
  assert.ok(replacesPart(step({ kind: 'mirror', keep: false })) && !replacesPart(step({ keep: false })));
});
test('a ring leaves room between the parts, whole or part of the way round', () => {
  for (const [count, angle] of [[2, 360], [3, 360], [12, 360], [4, 90], [2, 180], [5, -270]]) {
    const op = step({ kind: 'ring', count, angle });
    const mid = [5, 3], all = [mid, ...copyMatrices(op, box).map((m) => [m[0] * mid[0] + m[4] * mid[1] + m[12], m[1] * mid[0] + m[5] * mid[1] + m[13]])];
    assert.equal(all.length, count);
    for (let i = 0; i < count; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(all[i][0] - all[j][0], all[i][1] - all[j][1]) >= Math.hypot(10, 6), count + ' in ' + angle + '°');
  }
  near(ringRadius(step({ kind: 'ring', radius: 50 }), box), 50);
});
test('a copy step that cannot be right is refused', () => {
  validateCopies(step());
  for (const bad of [{ count: 1 }, { count: 2.5 }, { count: MAX_COPIES + 1 }, { gap: NaN }, { angle: 0 }, { angle: 400 }, { radius: 0 }, { kind: 'heap' }, { axis: 'w' }, { keep: 'yes' }])
    assert.throws(() => validateCopies(step(bad as Partial<CopiesOp>)), JSON.stringify(bad));
});
test('copies can be copied again', (t) => {
  assert.equal(build(t, { kind: 'row', count: 3 }, { kind: 'copy', axis: 'z' }).length, 4);
});
