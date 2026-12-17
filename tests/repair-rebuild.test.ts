// Inspect and repair → Rebuild (src/mesh-repair.ts), as the dialog calls it: offered on the native engine at a
// detail to suit the model, it makes a broken STL one closed solid, closes its holes, and says so when an
// opening is too wide to bridge rather than give back a scrap. Native only (npm run test:native).
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { createEngine } from '../src/engine.ts';
import { rebuildDetail } from '../src/mesh-repair.ts';
import { vdbOf } from '../src/native/manifold.ts';
import { parseSTL } from '../src/editor.ts';

const wasm = await Module();
wasm.setup();
const native = !!vdbOf(wasm);

/** A ball of latitude and longitude rings as an STL, with `missing` triangles taken out from the 400th. */
function brokenBall(r: number, missing: number) {
  const tris: number[][][] = [];
  const rings = 24,
    steps = 48;
  const at = (i: number, j: number) => {
    const a = (Math.PI * i) / rings,
      b = (2 * Math.PI * j) / steps;
    return [r * Math.sin(a) * Math.cos(b), r * Math.sin(a) * Math.sin(b), r * Math.cos(a)];
  };
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < steps; j++) {
      const p = at(i, j), q = at(i + 1, j), s = at(i + 1, j + 1), t = at(i, j + 1);
      if (i > 0) tris.push([p, q, t]);
      if (i < rings - 1) tris.push([t, q, s]);
    }
  const kept = tris.filter((_, k) => k < 400 || k >= 400 + missing);
  const bytes = new Uint8Array(84 + 50 * kept.length),
    view = new DataView(bytes.buffer);
  view.setUint32(80, kept.length, true);
  kept.forEach((tri, k) => tri.forEach((v, c) => v.forEach((x, d) => view.setFloat32(84 + 50 * k + 12 + 12 * c + 4 * d, x, true))));
  return bytes;
}

test('the detail Rebuild starts at suits the model: a three-hundredth of its size, from 0.05 to 0.5 mm', () => {
  assert.equal(rebuildDetail([0, 0, 0, 30, 10, 10]), 0.1);
  assert.equal(rebuildDetail([0, 0, 0, 3, 1, 1]), 0.05);
  assert.equal(rebuildDetail([0, 0, 0, 900, 10, 10]), 0.5);
});

test('Rebuild is offered on the native engine only', () => {
  const engine = createEngine(wasm);
  engine.inspectSTL(brokenBall(15, 6));
  const offer = engine.rebuildOffer();
  if (native) assert.deepEqual(offer, { detail: 0.1 });
  else assert.equal(offer, null);
  engine.closeSTLReview();
});

test('a ball with a hole is rebuilt as one closed solid, as the dialog shows and then opens it', { skip: !native && 'native engine only' }, () => {
  const engine = createEngine(wasm);
  const inspected = engine.inspectSTL(brokenBall(15, 6));
  assert.ok(inspected.loops.length >= 1, 'the hole is found');
  const preview = engine.previewSTLRebuild({ detail: 0.1, gap: 0 });
  assert.equal(preview.issue, '');
  // The whole ball: thinned out where it is smooth, still thousands of triangles.
  assert.ok(preview.indices.length / 3 > 5000 && preview.indices.length / 3 < 100000, 'the whole ball: ' + preview.indices.length / 3);
  // What Open as new model gets: an STL of one closed solid, as big as the ball.
  const stl = engine.finishSTLRebuild({ detail: 0.1, gap: 0 });
  const solid = parseSTL(wasm, stl);
  try {
    assert.equal(solid.status(), 'NoError');
    const ball = (4 / 3) * Math.PI * 15 ** 3;
    assert.ok(Math.abs(solid.volume() - ball) / ball < 0.02, solid.volume() + ' is the ball');
  } finally {
    solid.delete();
  }
  engine.closeSTLReview();
});

test('an opening too wide for the detail is said, not handed back as a scrap', { skip: !native && 'native engine only' }, () => {
  const engine = createEngine(wasm);
  // A hole the caps cannot cover: the ball's whole cap ring gone leaves a branched edge at fine detail.
  const ball = wasm.Manifold.sphere(15, 64);
  const mesh = ball.getMesh();
  const tri = new Uint32Array([...mesh.triVerts.slice(0, 300), ...mesh.triVerts.slice(318)]);
  const bytes = new Uint8Array(84 + 50 * (tri.length / 3)),
    view = new DataView(bytes.buffer);
  view.setUint32(80, tri.length / 3, true);
  for (let k = 0; k < tri.length / 3; k++)
    for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) view.setFloat32(84 + 50 * k + 12 + 12 * c + 4 * d, mesh.vertProperties[3 * tri[3 * k + c] + d], true);
  engine.inspectSTL(bytes);
  assert.throws(() => engine.previewSTLRebuild({ detail: 0.1, gap: 0 }), /too wide to bridge at this detail/);
  // At a coarser detail it bridges.
  const coarse = engine.previewSTLRebuild({ detail: 0.3, gap: 0 });
  assert.ok(coarse.indices.length / 3 > 2000, 'bridged: ' + coarse.indices.length / 3);
  engine.closeSTLReview();
  ball.delete();
});

/** A flat square sheet, 40 × 40 mm, of 2 × 20 × 20 triangles: a surface with no inside, as an STL. */
function sheet() {
  const n = 20,
    s = 2;
  const tris: number[][][] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const p = [i * s, j * s, 0], q = [(i + 1) * s, j * s, 0], r = [(i + 1) * s, (j + 1) * s, 0], t = [i * s, (j + 1) * s, 0];
      tris.push([p, q, r], [p, r, t]);
    }
  const bytes = new Uint8Array(84 + 50 * tris.length),
    view = new DataView(bytes.buffer);
  view.setUint32(80, tris.length, true);
  tris.forEach((tri, k) => tri.forEach((v, c) => v.forEach((x, d) => view.setFloat32(84 + 50 * k + 12 + 12 * c + 4 * d, x, true))));
  return bytes;
}

test('a single sheet is thickened into a closed wall, where Rebuild finds nothing inside', { skip: !native && 'native engine only' }, () => {
  const engine = createEngine(wasm);
  engine.inspectSTL(sheet());
  assert.throws(() => engine.previewSTLRebuild({ detail: 0.2, gap: 0 }), /Thicken the surface/);
  assert.throws(() => engine.previewSTLRebuild({ detail: 0.5, gap: 0, thicken: 1.2 }), /needs a detail of 0\.4 mm or finer/);
  const solid = parseSTL(wasm, engine.finishSTLRebuild({ detail: 0.1, gap: 0, thicken: 1.2 }));
  try {
    assert.equal(solid.status(), 'NoError');
    const box = solid.boundingBox();
    assert.ok(Math.abs(box.max[2] - box.min[2] - 1.2) < 0.05, 'a 1.2 mm wall: ' + (box.max[2] - box.min[2]));
    // 40 × 40 × 1.2, and round its edge a half-round rim 0.6 mm out: 1920 + 160 × π × 0.6² / 2 ≈ 2010 mm³.
    assert.ok(Math.abs(solid.volume() - (1920 + 80 * Math.PI * 0.36)) < 10, 'the wall: ' + solid.volume());
  } finally {
    solid.delete();
  }
  engine.closeSTLReview();
});

/** A solid's surface as the engine's rebuild takes it. */
function surfaceOf(solid: { getMesh(): { vertProperties: Float32Array; triVerts: Uint32Array; numProp: number } }) {
  const mesh = solid.getMesh();
  const pos = new Float32Array((mesh.vertProperties.length / mesh.numProp) * 3);
  for (let v = 0; v < pos.length / 3; v++) for (let c = 0; c < 3; c++) pos[v * 3 + c] = mesh.vertProperties[v * mesh.numProp + c];
  return [pos, mesh.triVerts] as const;
}

test('Keep sharp edges: a cube rebuilt at 0.5 mm keeps its edges, where without it they round off', { skip: !native && 'native engine only' }, () => {
  const vdb = vdbOf(wasm)!;
  const cube = wasm.Manifold.cube([20, 20, 20]);
  const [pos, tri] = surfaceOf(cube);
  const rounded = vdb.rebuild(pos, tri, 0.5, 0, undefined, 0, false);
  const sharp = vdb.rebuild(pos, tri, 0.5, 0, undefined, 0, true);
  try {
    const lost = (m: typeof cube) => 8000 - m.volume();
    assert.ok(lost(rounded) > 5, 'rounded off without it: ' + lost(rounded));
    // Corners go back onto the faces, not onto the edge lines between them: each edge keeps a bevel about the
    // detail across, a third of what rounding takes.
    assert.ok(Math.abs(lost(sharp)) < lost(rounded) / 2.5, 'kept with it: ' + lost(sharp) + ' against ' + lost(rounded));
    const box = sharp.boundingBox();
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(box.max[c] - box.min[c] - 20) < 0.01, 'its size, exactly');
  } finally {
    [cube, rounded, sharp].forEach((m) => m.delete());
  }
});

test('Keep thin parts: a 0.15 mm fin on a block survives a 0.3 mm rebuild, where without it it goes', { skip: !native && 'native engine only' }, () => {
  const vdb = vdbOf(wasm)!;
  const block = wasm.Manifold.cube([20, 20, 5]);
  const fin = wasm.Manifold.cube([0.15, 10, 8]).translate([10, 5, 5]);
  const part = block.add(fin);
  const [pos, tri] = surfaceOf(part);
  const without = vdb.rebuild(pos, tri, 0.3, 0, undefined, 0, true);
  const kept = vdb.rebuild(pos, tri, 0.3, 0, undefined, 0.3, true);
  try {
    assert.ok(without.boundingBox().max[2] < 6, 'the fin goes without it: ' + without.boundingBox().max[2]);
    assert.ok(kept.boundingBox().max[2] > 12.5, 'the fin stays with it: ' + kept.boundingBox().max[2]);
  } finally {
    [block, fin, part, without, kept].forEach((m) => m.delete());
  }
});
