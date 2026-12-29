// Fit to plate's outline test (track.ts quickSegmentCount): it may only rule out segment counts that cannot fit
// once built, so it never asks for more segments than building every count finds, and the planner's pieces
// come out as before, with fewer builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildTrack, chooseSegmentation, quickSegmentCount, defaultTrack, type TrackParams } from '../src/track.ts';
import { starterPack } from '../src/library-profile.ts';
import { createEngine } from '../src/engine.ts';
import { specialTrackParams } from '../src/special-pieces.ts';

const wasm = await Module();
wasm.setup();
// any: a pack piece as the library keeps it
const pack = starterPack() as { pieces: { name: string; track: { params: TrackParams; plan: null } }[] };

test('the outline test never asks for more road segments than building every count finds', () => {
  const pieces: [string, TrackParams][] = [
    ...pack.pieces.filter((p) => /corner|Full straight/.test(p.name)).map((p) => [p.name, p.track.params] as [string, TrackParams]),
    ['Long straight', { ...defaultTrack(), length: 700 }],
    ['R0 Crossover', specialTrackParams('r0Crossover', { ...defaultTrack(), width: 140, laneSpacing: 65 })],
    ['Lane crossover', specialTrackParams('crossover', { ...defaultTrack(), width: 140, laneSpacing: 65 })],
    ['Lane crossover in a corner', specialTrackParams('curvedCrossover', { ...defaultTrack(), width: 140, laneSpacing: 65 })],
  ];
  for (const plate of [{ width: 180, depth: 180, margin: 0 }, { width: 250, depth: 210, margin: 3 }]) {
    for (const [name, params] of pieces) {
      const quick = quickSegmentCount({ ...params, segments: 1 }, plate);
      const full = chooseSegmentation(wasm, { ...params, segments: 1 }, null as never, plate, 'road-1');
      const label = name + ' on ' + plate.width + ' × ' + plate.depth;
      if (full.fits) assert.ok(quick <= full.count!, label + ': ' + quick + ' is not more than ' + full.count);
      else assert.ok(quick >= 1, label);
    }
  }
});

test('a corner too big for the plate comes out of the planner at the same count as before, and fits', () => {
  const engine = createEngine(wasm);
  const corner = pack.pieces.find((p) => p.name === 'R6 corner')!;
  const plate = { width: 200, depth: 200, margin: 0 };
  const expected = chooseSegmentation(wasm, corner.track.params, null as never, plate, 'road-1');
  const def = engine.plannerSource({ track: corner.track, plate });
  assert.equal(def.track.params.segments, expected.count, 'the same count as before');
  assert.equal(def.warning, '');
  // And it really fits: every road part of a fresh build at that count.
  const parts = buildTrack(wasm, def.track.params, null as never);
  try {
    assert.equal(parts.filter((p) => p.role === 'road').length, expected.count);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
});
