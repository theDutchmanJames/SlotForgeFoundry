import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildTestJoint, buildTrack, chooseSegmentation, defaultTrack, nativePath, type TrackResult } from '../src/track.ts';
import { r0CrossingAngle, r0Segments, racingPlan, type RacingPiece } from '../src/special-racing.ts';
import { SPECIAL_PIECES, specialTrackParams } from '../src/special-pieces.ts';
import { specialsFor } from '../src/pack-specials.ts';
import { readSpecialFields } from '../src/special-piece-controls.ts';
import { fitPlate } from '../src/geometry/plate.ts';
import { crossingCoupon, wiringDiagram } from '../src/special-print.ts';
import type { Vec2 } from '../src/types.ts';

const wasm = await Module();
wasm.setup();

// The R0 Crossover of a pack with this road width and lane spacing.
const crossover = (width = 200, laneSpacing = 100, extra = {}) =>
  ({ ...specialTrackParams('r0Crossover', { ...defaultTrack(), width, laneSpacing }), ...extra }) as RacingPiece;

function built(p: RacingPiece, inspect: (parts: TrackResult[]) => void) {
  const parts = buildTrack(wasm, p);
  try {
    inspect(parts);
  } finally {
    parts.forEach((part) => part.solid.delete());
  }
}
function solidAt(part: TrackResult, xy: Vec2, z: number) {
  const probe = wasm.Manifold.cube([0.04, 0.04, 0.04], true);
  const placed = probe.translate([...xy, z]);
  const hit = part.solid.intersect(placed);
  try {
    return hit.volume() > 3.2e-5;
  } finally {
    [probe, placed, hit].forEach((m) => m.delete());
  }
}

test('the R0 Crossover is a special piece for two-lane packs only', () => {
  assert.ok(SPECIAL_PIECES.some(([id, name]) => id === 'r0Crossover' && name === 'R0 Crossover'));
  assert.ok(specialsFor(2).some(([id]) => id === 'r0Crossover'));
  assert.ok(!specialsFor(1).some(([id]) => id === 'r0Crossover'));
  assert.ok(!specialsFor(4).some(([id]) => id === 'r0Crossover'));
  const p = crossover();
  assert.equal(p.kind, 'curve');
  assert.equal(p.angle, 180);
  assert.equal(p.radius, 120);
});

test('both lanes are half circles of the lane radius, as long as each other, and swap sides once', () => {
  for (const [width, spacing] of [[200, 100], [140, 65], [80, 40]]) {
    const p = crossover(width, spacing);
    const path = nativePath(p);
    const [one, two] = path.measuredLanes!;
    assert.ok(Math.abs(one.total - Math.PI * p.radius) < 0.05, one.total + ' is half a circle');
    assert.ok(Math.abs(one.total - two.total) < 1e-6, 'the lanes are as long as each other');
    // Lane 1 enters on the inside of the turn and leaves on the outside.
    const enter = path.laneOffsets!(0), leave = path.laneOffsets!(1);
    assert.ok(Math.abs(enter[0] + spacing / 2) < 1e-9 && Math.abs(enter[1] - spacing / 2) < 1e-9);
    assert.ok(Math.abs(leave[0] - spacing / 2) < 1e-9 && Math.abs(leave[1] + spacing / 2) < 1e-9);
    // Every point of a lane lies on its own circle, centred half a spacing from the middle.
    for (const [i, lane] of path.laneCurves!.entries()) {
      const centre: Vec2 = [(0.5 - i) * spacing, -p.radius];
      for (const xy of lane) assert.ok(Math.abs(Math.hypot(xy[0] - centre[0], xy[1] - centre[1]) - p.radius) < 1e-6);
    }
    // They cross once, at the top, at the angle the panel gives.
    assert.deepEqual(path.crossings, [0.5]);
    const top = path.laneOffsets!(0.5);
    assert.ok(Math.abs(top[0] - top[1]) < 1e-9);
    const expected = (2 * Math.asin(spacing / (2 * p.radius)) * 180) / Math.PI;
    assert.ok(Math.abs(r0CrossingAngle(p) - expected) < 1e-9);
    // Each lane has one stretch of broken braid, round the crossing.
    for (const [i, sites] of path.sites!.entries()) {
      assert.equal(sites.length, 1);
      const lane = path.measuredLanes![i];
      const at = lane.ts[path.laneStations!.indexOf(0.5)];
      assert.ok(sites[0][0] < at && at < sites[0][1]);
    }
  }
});

test('the piece is a filled half disc with both ends on its straight edge', () => {
  const p = crossover(200, 100, { segments: 1 });
  const reach = p.radius + p.width / 2;
  const plan = racingPlan(p);
  assert.equal(plan.outlines.length, 1);
  built(p, (parts) => {
    const road = parts.find((part) => part.id === 'road-1')!;
    assert.equal(road.solid.decompose().length, 1);
    const box = road.solid.boundingBox();
    assert.ok(Math.abs(box.max[0] - box.min[0] - 2 * reach) < 0.5, 'as wide as the disc');
    assert.ok(Math.abs(box.max[1] - box.min[1] - reach) < 0.5, 'as deep as its radius');
    // The deck runs on from the inside of the road to the middle of the edge.
    const edge = -p.radius;
    for (const x of [0, -(p.radius - p.width / 2) / 2, (p.radius - p.width / 2) / 2])
      assert.ok(solidAt(road, [x, edge + 5], p.height - 0.5), 'deck at ' + x);
    // Both slots open on the straight edge, one road end each side of the middle.
    for (const x of [-p.radius - 50, -p.radius + 50, p.radius - 50, p.radius + 50])
      assert.ok(!solidAt(road, [x, edge + 1], p.height - 1), 'slot at ' + x);
  });
});

test('it is sliced into the fewest odd slices that fit the plate, the crossing whole in the middle one', () => {
  for (const [width, spacing, slices] of [[200, 100, 5], [156, 78, 3], [140, 65, 3], [100, 50, 1]]) {
    const p = crossover(width, spacing);
    assert.equal(p.segments, slices, width + ' mm road');
    const [lo, hi] = nativePath(p).protectedStations![0];
    const middle = Math.floor(p.segments / 2);
    assert.ok(middle / p.segments < lo && hi < (middle + 1) / p.segments, 'crossing inside the middle slice');
    built(p, (parts) => {
      for (const road of parts.filter((part) => part.role === 'road')) {
        assert.equal(road.solid.decompose().length, 1, road.name);
        assert.ok(fitPlate(road.footprintXY!, 200, 200).fits, road.name + ' fits the plate');
      }
    });
  }
  // On a bigger plate it needs fewer slices.
  assert.equal(r0Segments(crossover(200, 100), { width: 300, depth: 300 }), 3);
});

test('a new lane radius slices it again, unless the slices were set by hand', () => {
  const p = crossover(200, 100);
  const fields = (radius: number, segments = p.segments) => {
    const f: Record<string, unknown> = { radius, segments, spRadius: radius, spIsolation: 2 };
    readSpecialFields(f, p);
    return f.segments;
  };
  assert.equal(fields(105), r0Segments({ ...p, radius: 105 }));
  assert.notEqual(fields(105), p.segments);
  assert.equal(fields(105, 7), 7);
});

test('Fit to plate keeps the crossing whole', () => {
  const p = crossover(200, 100, { segments: 1 });
  const fit = chooseSegmentation(wasm, p, undefined as never, { width: 200, depth: 200, margin: 0 } as never, 'road-1');
  assert.equal(fit.fits, true);
  assert.equal(fit.count, 5);
});

test('a test joint of its end is a plain road end', () => {
  const p = crossover(140, 65, { joint: 'clips' });
  const parts = buildTestJoint(wasm, p, 'start');
  try {
    const roads = parts.filter((part) => part.role === 'road');
    assert.ok(roads.length >= 1);
    for (const road of roads) {
      const box = road.solid.boundingBox();
      assert.ok(box.max[1] - box.min[1] < p.width + 1, 'no wider than the road');
    }
  } finally {
    parts.forEach((part) => part.solid.delete());
  }
});

test('ribs under the filled deck', () => {
  built(crossover(140, 65, { reinforcement: true }), (parts) => {
    for (const road of parts.filter((part) => part.role === 'road')) {
      assert.equal(road.solid.status(), 'NoError');
      assert.equal(road.solid.decompose().length, 1, road.name);
    }
  });
});

test('settings it cannot be made with are refused in words', () => {
  const p = crossover(200, 100);
  assert.throws(() => buildTrack(wasm, { ...p, angle: 150 }), /half a circle/);
  assert.throws(() => buildTrack(wasm, { ...p, radius: 90 }), /at least 101 mm/);
  assert.throws(() => buildTrack(wasm, { ...p, radius: 600 }), /too shallow for a guide/);
  assert.throws(() => buildTrack(wasm, { ...p, borderSide: 'inner' }), /no inside border/);
  assert.throws(() => buildTrack(wasm, { ...p, segments: 4 }), /passes through the crossing of the lanes/);
});

test('the crossing test print and the conductor map cover its one crossing', () => {
  const p = crossover(140, 65);
  const coupon = crossingCoupon(wasm, p as never);
  try {
    assert.equal(coupon.status(), 'NoError');
    const box = coupon.boundingBox();
    assert.ok(box.max[0] - box.min[0] < 2 * p.radius, 'only the crossing, not the whole disc');
  } finally {
    coupon.delete();
  }
  const map = JSON.stringify(wiringDiagram(p as never));
  assert.match(map, /Lane 1/);
  assert.match(map, /Lane 2/);
});

test('with an outside border the braid feeds beside the crossing stay clear of the seams', () => {
  // A pack with borders on both sides: the crossover keeps the outside one.
  const p = { ...specialTrackParams('r0Crossover', { ...defaultTrack(), width: 200, laneSpacing: 100, height: 10, slotDepth: 8, borderSide: 'both' }) } as RacingPiece;
  assert.equal(p.borderSide, 'outer');
  assert.equal(p.segments, 5);
  built(p, (parts) => {
    assert.ok(parts.some((part) => part.role === 'border'));
    for (const road of parts.filter((part) => part.role === 'road')) assert.equal(road.solid.decompose().length, 1);
  });
});
