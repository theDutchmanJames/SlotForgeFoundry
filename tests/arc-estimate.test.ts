import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { buildTrack, defaultTrack } from '../src/track.ts';
import { estimateArc } from '../src/arc-estimate.ts';

const wasm = await init();
wasm.setup();

// The mesh as the editor's guides have it: xyz positions, triangle indices.
function meshOf(solid: { getMesh(): { vertProperties: Float32Array; numProp: number; triVerts: Uint32Array } }) {
  const m = solid.getMesh();
  const positions = new Float32Array((m.vertProperties.length / m.numProp) * 3);
  for (let i = 0, j = 0; i < m.vertProperties.length; i += m.numProp, j += 3)
    positions.set(m.vertProperties.subarray(i, i + 3), j);
  return { positions, indices: m.triVerts };
}

test('the arc of a curved road or border is read from its mesh', (t) => {
  const p = { ...defaultTrack(), kind: 'curve', radius: 300, angle: 45, segments: 1, borderSide: 'both', borderSegments: 1, hollow: false };
  const parts = buildTrack(wasm, p);
  t.after(() => parts.forEach((part) => part.solid.delete()));
  const pieces = parts.filter((part) => part.role === 'road' || part.role === 'border');
  assert.ok(pieces.some((part) => part.role === 'border'), 'the curve has borders');
  for (const part of pieces) {
    const { positions, indices } = meshOf(part.solid);
    const arc = estimateArc(positions, indices);
    assert.ok(arc, part.id + ' has an arc');
    // A Foundry curve turns about (0, -radius), its ends at 90° ± half its angle.
    assert.ok(Math.abs(arc.center[0]) < 0.05 && Math.abs(arc.center[1] + 300) < 0.05, part.id + ' centre ' + arc.center);
    assert.ok(Math.abs(arc.start - 67.5) < 0.05 && Math.abs(arc.end - 112.5) < 0.05, part.id + ' ends ' + arc.start + '–' + arc.end);
    assert.ok(Math.abs(arc.mid - (arc.start + arc.end) / 2) <= 0.005);
  }
});

test('a curve moved off the origin is found where it is, and a straight piece has no arc', (t) => {
  const curve = buildTrack(wasm, { ...defaultTrack(), kind: 'curve', radius: 250, angle: 30, segments: 1, borderSide: 'none', hollow: false });
  const straight = buildTrack(wasm, { ...defaultTrack(), kind: 'straight', length: 200, borderSide: 'none', hollow: false });
  t.after(() => [...curve, ...straight].forEach((part) => part.solid.delete()));
  const road = curve.find((part) => part.role === 'road')!;
  const moved = road.solid.rotate([0, 0, 40]).translate([120, -35, 0]);
  t.after(() => moved.delete());
  const { positions, indices } = meshOf(moved);
  const arc = estimateArc(positions, indices)!;
  // (0, -250) turned 40° and moved.
  const q = (40 * Math.PI) / 180;
  const cx = 250 * Math.sin(q) + 120, cy = -250 * Math.cos(q) - 35;
  assert.ok(Math.hypot(arc.center[0] - cx, arc.center[1] - cy) < 0.05, 'centre ' + arc.center);
  assert.ok(Math.abs(arc.start - 115) < 0.05 && Math.abs(arc.end - 145) < 0.05, 'ends ' + arc.start + '–' + arc.end);
  const flat = meshOf(straight.find((part) => part.role === 'road')!.solid);
  assert.equal(estimateArc(flat.positions, flat.indices), null);
});
