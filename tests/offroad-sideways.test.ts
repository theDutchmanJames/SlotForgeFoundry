// Loose parts on their side, the log crossing with a level slot, and a surface that is one with the road.
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasHoles } from '../src/geometry/offroad.ts';
import { buildOffroadPads } from '../src/geometry/offroad-loose.ts';
import { offroadSTL } from '../src/offroad-links.ts';
import { withPrintableSolid } from '../src/geometry/joints.ts';
import { printableSTL } from '../src/kit.ts';
import type { Manifold } from '../src/types.ts';
import { wasm, CORNER, surface, built, pick } from './offroad-checks.ts';

const topAt = (solid: Manifold, x: number, y: number) => solid.rayCast([x, y, 300], [x, y, -5])[0]?.position[2] ?? 0;
const size = (solid: Manifold) => { const { min, max } = solid.boundingBox(); return [0, 1, 2].map((i) => max[i] - min[i]); };
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, what + ' ' + a + ' for ' + b);

test('the log crossing: the slot stays level, the logs lie loose in the banks under the wheels', () => {
  for (const offroadCount of [1, 2, 3]) {
    const p = surface('cross', 'twin', { offroadCount });
    built(p, (parts) => {
      const road = parts.find((q) => q.role === 'road')!.solid, logs = pick(parts, 'offroad-log'), pads = pick(parts, 'offroad-pad');
      near(size(road)[2], p.height, 1e-3, 'a plain road');
      assert.ok(logs.length >= 3 && logs.length <= 4 * offroadCount, offroadCount + ' gives ' + logs.length);
      for (const log of logs) {
        for (const other of [...pads, ...logs]) if (other !== log) { const hit = other.solid.intersect(log.solid); near(hit.volume(), 0, 0.5, log.id + ' in ' + other.id); hit.delete(); }
        const { min, max } = log.solid.boundingBox(), y = (min[1] + max[1]) / 2;
        // Its ends rest on a bank; under its middle is the gully.
        for (const x of [min[0] + 3, max[0] - 3]) near(Math.max(...pads.map((q) => topAt(q.solid, x, y))), min[2], 0.05, 'seat');
        assert.ok(Math.max(...pads.map((q) => topAt(q.solid, 0, y))) < min[2] + 0.01, 'nothing under the log is in its way');
        withPrintableSolid(log, (solid) => { near(solid.boundingBox().min[2], 0, 1e-4); near(size(solid)[2], max[0] - min[0], 1e-3, 'stands on its end'); }, { sideDown: true });
      }
    });
  }
});
test('on a strip beside the slot the logs of a crossing lie on the strip', () => {
  const p = surface('cross', 'twin', { offroadWidth: 'strip', offroadStrip: 14 });
  built(p, (parts) => {
    const pads = pick(parts, 'offroad-pad'), logs = pick(parts, 'offroad-log');
    assert.ok(logs.length >= 2);
    for (const { solid } of logs) {
      const { min, max } = solid.boundingBox(), y = (min[1] + max[1]) / 2;
      for (const x of [min[0] + 3, max[0] - 3]) near(Math.max(...pads.map((q) => topAt(q.solid, x, y))), min[2], 0.05, 'seat on the strip');
    }
  });
});
test('loose parts stand on their edge on a straight, and lie flat in a corner or when asked', () => {
  for (const [more, stands] of [[{}, true], [{ offroadPrint: 'flat' }, false], [CORNER, false]] as [object, boolean][])
    built(surface('rocky', 'bed', { offroadBanks: 'both', ...more }), (parts) => {
      for (const part of parts.filter((q) => /^offroad-(pad|bank)/.test(q.id))) {
        assert.equal('printPose' in part && Boolean(part.printPose), stands, part.id);
        if (stands) withPrintableSolid(part, (solid) => { near(solid.boundingBox().min[2], 0, 1e-4); near(size(solid)[2], size(part.solid)[1], 1e-3); const foot = solid.slice(0.2); assert.ok(foot.area() > 1.5 * 200, part.id + ' stands on ' + foot.area()); foot.delete(); }, { sideDown: true });
      }
    });
});
test('one with the track: one road part, no holes, no pins, printed whole on its side', () => {
  for (const type of [['dunes', 'flow'], ['cross', 'twin'], ['cross', 'bridge']]) {
    const p = surface(type[0], type[1], { offroadHold: 'fused', offroadHoles: 'grid' });
    assert.equal(hasHoles(p), false);
    built(p, (parts) => {
      const road = parts.find((q) => q.role === 'road')!;
      assert.ok(!parts.some((q) => /^offroad-(pad|pin|cap)/.test(q.id)));
      const all = road.solid.decompose(); assert.equal(all.length, 1); all.forEach((q) => q.delete());
      assert.ok(size(road.solid)[2] > p.height + 3);
      // The slot stays as deep and as wide as in a plain road.
      near(topAt(road.solid, 0, p.laneSpacing / 2), p.height - p.slotDepth, 0.02);
      for (const faceDown of [true, false]) {
        let high = 0;
        printableSTL(road as never, ((solid: Manifold) => { high = size(solid)[2]; return new Uint8Array(84); }) as never, undefined, { mode: 'track', track: { params: p } } as never, faceDown);
        near(high, p.width, 0.01, 'on its side');
      }
    });
  }
});
test('for other tracks the log crossing comes with its logs', () => {
  const parts = buildOffroadPads(wasm, surface('cross', 'twin'));
  assert.equal(parts.filter((q) => q.id.startsWith('offroad-log')).length, 4);
  parts.forEach((q) => q.solid.delete());
  // One file with every part as it prints: apart, and on the plate.
  offroadSTL(wasm, surface('cross', 'twin') as never, 'other', (one) => { const all = one.decompose(); assert.equal(all.length, 7); for (const q of all) { near(q.boundingBox().min[2], 0, 1e-3); q.delete(); } return new Uint8Array(1); });
});
