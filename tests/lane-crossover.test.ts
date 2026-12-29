// The lane crossover: two lanes that change sides once, on a straight or in a corner.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildTestJoint, buildTrack, chooseSegmentation, defaultTrack, nativePath, type TrackResult } from '../src/track.ts';
import { racingPlan, swapAngle, type RacingPiece } from '../src/special-racing.ts';
import { ALL_SPECIAL_PIECES, specialAssemblyNotes, specialTrackParams } from '../src/special-pieces.ts';
import { shelfSpecialsFor } from '../src/pack-specials.ts';
import { readSpecialFields, specialControls } from '../src/special-piece-controls.ts';
import { crossingCoupon, wiringDiagram } from '../src/special-print.ts';
import { checkProject, newProject } from '../src/project.ts';

const wasm = await Module();
wasm.setup();
const crossover = (type = 'crossover', width = 200, laneSpacing = 100, extra = {}) =>
  ({ ...specialTrackParams(type, { ...defaultTrack(), kind: 'straight', length: 200, height: 10, slotDepth: 8, width, laneSpacing }), ...extra }) as RacingPiece;
function built(p: RacingPiece, inspect: (parts: TrackResult[]) => void) {
  const parts = buildTrack(wasm, p);
  try {
    inspect(parts);
  } finally {
    parts.forEach((part) => part.solid.delete());
  }
}

test('it is offered to two-lane packs only, on a straight and in a corner', () => {
  for (const type of ['crossover', 'curvedCrossover']) {
    assert.ok(ALL_SPECIAL_PIECES.some(([id]) => id === type));
    assert.ok(shelfSpecialsFor(2).some(([id]) => id === type));
    for (const lanes of [1, 4]) assert.ok(!shelfSpecialsFor(lanes).some(([id]) => id === type));
  }
  // It takes the place of a whole number of the pack's straights.
  assert.equal(crossover().length, 400);
  assert.equal(crossover('curvedCrossover').kind, 'curve');
});

test('the lanes change sides once and run straight on at both ends', () => {
  for (const p of [crossover(), crossover('curvedCrossover'), crossover('crossover', 179, 90, { length: 358 }), crossover('crossover', 200, 100, { length: 600, special: { type: 'crossover', isolation: 2, swapLength: 350 } })]) {
    const path = nativePath(p), half = p.laneSpacing / 2;
    const at = (t: number) => path.laneOffsets!(t);
    for (const [t, sign] of [[0, -1], [1, 1]]) {
      assert.ok(Math.abs(at(t)[0] - sign * half) < 1e-9 && Math.abs(at(t)[1] + sign * half) < 1e-9);
      // The first and last bit of slot runs along the road, so it meets the next piece in line.
      const near = at(t ? 0.999 : 0.001);
      assert.ok(Math.abs(near[0] - at(t)[0]) < 0.002);
    }
    assert.ok(Math.abs(at(0.5)[0]) < 1e-9 && Math.abs(at(0.5)[1]) < 1e-9);
    assert.deepEqual(path.crossings, [0.5]);
    for (const sites of path.sites!) assert.equal(sites.length, 1);
    assert.equal(racingPlan(p).outlines.length, 1);
  }
  // Shorter crosses more steeply.
  assert.ok(swapAngle(crossover('crossover', 200, 100, { special: { type: 'crossover', isolation: 2, swapLength: 250 } })) > swapAngle(crossover()) + 10);
});

test('it builds in one piece per part, with borders, and fits the plate with its crossing whole', () => {
  for (const p of [crossover(), crossover('curvedCrossover')]) {
    const fit = chooseSegmentation(wasm, p, undefined as never, { width: 200, depth: 200, margin: 0 } as never, 'road-1');
    assert.equal(fit.fits, true);
    const [lo, hi] = nativePath({ ...p, segments: fit.count! }).protectedStations![0];
    for (let i = 1; i < fit.count!; i++) assert.ok(i / fit.count! < lo || i / fit.count! > hi, 'a seam through the crossing');
    built({ ...p, segments: fit.count!, borderSide: 'both', borderSegments: 2 }, (parts) => {
      assert.equal(parts.filter((part) => part.role === 'road').length, fit.count);
      assert.ok(parts.filter((part) => part.role === 'border').length >= 4);
      for (const part of parts) assert.equal(part.solid.status(), 'NoError');
      for (const road of parts.filter((part) => part.role === 'road')) assert.equal(road.solid.decompose().length, 1, road.name);
    });
  }
});

test('its settings, test print, wiring map, notes and test joint all work', () => {
  const p = crossover();
  assert.match(specialControls(p as never), /Length of the crossing/);
  assert.match(specialControls(p as never), /cross at 43°/);
  // As long as the road, the crossing grows with it; a shorter one is kept.
  const read = (swap: number, length = 400) => {
    const own = structuredClone(p), fields: Record<string, unknown> = { spLength: length, spSwapLength: swap, spIsolation: 2 };
    readSpecialFields(fields, own);
    return (own.special as { swapLength?: number }).swapLength;
  };
  assert.equal(read(400, 600), undefined);
  assert.equal(read(NaN), undefined);
  assert.equal(read(300), 300);
  const coupon = crossingCoupon(wasm, p as never);
  assert.equal(coupon.status(), 'NoError');
  assert.ok(coupon.boundingBox().max[0] - coupon.boundingBox().min[0] < p.length);
  coupon.delete();
  assert.match(wiringDiagram(p as never), /Lane crossover[\s\S]*Underside jumper · Lane 2/);
  assert.ok(specialAssemblyNotes(p as never).some((note) => /jumpers/.test(note)));
  const joint = buildTestJoint(wasm, { ...p, joint: 'clips' }, 'start');
  assert.ok(joint.some((part) => part.role === 'road'));
  joint.forEach((part) => part.solid.delete());
  const project = newProject();
  project.track.params = p;
  assert.equal(checkProject(JSON.parse(JSON.stringify(project))).track.params.special!.type, 'crossover');
});

test('settings it cannot be made with are refused in words', () => {
  const p = crossover();
  const make = (extra: object) => () => buildTrack(wasm, { ...p, ...extra } as RacingPiece);
  assert.throws(make({ lanes: 1 }), /two-lane pack/);
  assert.throws(make({ length: 2000 }), /too shallow for a guide/);
  assert.throws(make({ special: { ...p.special, swapLength: 60 } }), /too sharply/);
  assert.throws(make({ segments: 2 }), /passes through the crossing/);
});
