// Lettering on a detailed surface through its distance field (src/geometry/text-relief.ts fieldTextTool): on a
// finely meshed ball, raised and engraved letters a millimetre from its surface, square to it, in one boolean.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { applyEdit, surfaceRegion } from '../src/editor.ts';
import { vdbOf } from '../src/native/manifold.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const native = !!vdbOf(wasm);
const rect = (w: number, h: number) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];

test('an O on a finely meshed ball: raised and engraved a millimetre, square to its surface', { skip: !native && 'native engine only' }, () => {
  const ball = wasm.Manifold.sphere(20, 360);
  const made: Manifold[] = [ball];
  try {
    // The triangle at the ball's side, facing +x.
    const m = ball.getMesh();
    let triangle = -1;
    for (let f = 0; f < m.numTri && triangle < 0; f++) {
      const p = m.position(m.triVerts[f * 3]);
      if (p[0] > 19.9 && Math.abs(p[1]) < 0.5 && Math.abs(p[2]) < 0.5) triangle = f;
    }
    const face = surfaceRegion(ball, triangle, 30);
    const { origin, normal, u, v } = face;
    const op = {
      type: 'add', tool: 'text', profileKind: 'text', text: 'O', textHeight: 6, depth: 1,
      loops: [rect(8, 6), rect(5, 2)], frame: { origin, normal, u, v },
      textPatch: { triangle, point: origin, tolerance: 30 },
    };
    const raised = applyEdit(wasm, ball, op as never) as Manifold;
    made.push(raised);
    const cut = applyEdit(wasm, ball, { ...op, type: 'cut' } as never) as Manifold;
    made.push(cut);
    // 38 mm² of letter a millimetre deep, to within the detail (0.15 mm here).
    const added = raised.volume() - ball.volume(),
      taken = ball.volume() - cut.volume();
    assert.ok(added > 37 && added < 42, 'raised: ' + added);
    assert.ok(taken > 34 && taken < 39.5, 'engraved: ' + taken);
    // The letters' tops: a millimetre off the ball, all over (not the face's flat plane a millimetre out).
    const top = raised.boundingBox().max[0];
    assert.ok(Math.abs(top - 21) < 0.05, 'the top a millimetre off: ' + top);
    assert.equal(raised.decompose().length, 1);
  } finally {
    made.forEach((x) => x.delete());
  }
});
