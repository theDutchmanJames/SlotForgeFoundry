import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { buildTrack, defaultTrack } from '../src/track.ts';
import { specialTrackParams, specialPreview, specialAssemblyNotes } from '../src/special-pieces.ts';
import { laneChangeBraids, laneChangeLayout, laneChangeLength, laneChangeSensors, crossingY } from '../src/geometry/lane-change.ts';
import { shelfSpecialsFor } from '../src/pack-specials.ts';
import type { SpecialPiece } from '../src/special-pieces.ts';
import type { JunctionPiece } from '../src/geometry/special-junction-paths.ts';

const wasm = await init();
wasm.setup();
const base = { ...defaultTrack(), kind: 'straight' };

// A lane change of this layout on the default road, widened where it needs more lanes or spacing.
function piece(layout: string, extra: Record<string, unknown> = {}, road: Record<string, unknown> = {}) {
  const wider = layout === 'weave' ? { lanes: 3, width: 210 } : layout === 'overtake' ? { laneSpacing: 110, width: 240 } : {};
  const p = specialTrackParams('laneChange', { ...base, ...wider, ...road } as never) as SpecialPiece;
  p.special = { ...p.special, changeLayout: layout, ...extra };
  p.length = laneChangeLength(p as never);
  return p;
}

function build(t: { after(fn: () => void): void }, p: SpecialPiece) {
  const parts = buildTrack(wasm, p as never);
  t.after(() => parts.forEach((part) => part.solid.delete()));
  return parts;
}

test('a digital lane change is on the shelf of packs with two lanes or more, not one', () => {
  assert.ok(shelfSpecialsFor(2).some(([id]) => id === 'laneChange'));
  assert.ok(!shelfSpecialsFor(1).some(([id]) => id === 'laneChange'));
});

test('every lane change layout builds a road, a flipper for each crossing and its motor drive', (t) => {
  for (const [layout, crossings] of [['single', 1], ['double', 2], ['overtake', 1], ['weave', 4]] as const) {
    const parts = build(t, piece(layout));
    assert.equal(parts.filter((part) => part.role === 'road').length, 1, layout);
    assert.equal(parts.filter((part) => part.role === 'turnout').length, crossings, layout + ' blades');
    assert.equal(parts.filter((part) => part.role === 'motorMount').length, crossings, layout + ' motors');
    assert.equal(new Set(parts.map((part) => part.id)).size, parts.length, layout + ' ids are unique');
    for (const part of parts) assert.ok(part.solid.volume() > 0, layout + ' ' + part.id);
  }
});

test('a crossing slot leaves one lane and joins the next, smoothly and inside the road', () => {
  const p = piece('single') as unknown as JunctionPiece;
  const model = laneChangeLayout(p);
  const [c] = model.crossings;
  assert.equal(c.from, 0);
  assert.equal(c.to, 1);
  assert.equal(crossingY(c, c.xs), model.lanes[0]);
  assert.equal(crossingY(c, c.xe), model.lanes[1]);
  assert.ok(c.xs > -p.length / 2 && c.xe < p.length / 2);
  // The flipper's toe is at the start of the crossing, and the receiver before it.
  const [sensor] = laneChangeSensors(model);
  assert.ok(Math.abs(model.forks[0].mainToe[0] - c.xs) < 5);
  assert.ok(Math.abs(model.forks[0].mainToe[0] - sensor[0] - 40) < 1e-9);
  assert.equal(sensor[1], model.lanes[0]);
});

test('a single lane change feeds every braid strip from an end of the piece; an overtaking slot is fed by wires', () => {
  const single = piece('single') as unknown as JunctionPiece;
  const braids = laneChangeBraids(single, laneChangeLayout(single));
  assert.equal(braids.jumpers.length, 0);
  assert.equal(braids.conductors.length, 6);
  const over = piece('overtake') as unknown as JunctionPiece;
  const fed = laneChangeBraids(over, laneChangeLayout(over));
  // The overtaking slot's two strips and the lane's strip beside it stop at both ends.
  assert.equal(fed.conductors.filter((c) => c.route === 'island').length, 2);
  assert.equal(fed.jumpers.length, 4);
  for (const j of fed.jumpers) assert.ok(Math.abs(j.from[0] - j.to[0]) < 1e-6, 'each wire runs straight across the road');
});

test('the receiver seat goes through the slot floor, and is left out when switched off', (t) => {
  const [withSeat] = build(t, piece('single', { motorMount: false }));
  const plain = piece('single', { motorMount: false, irSensor: false });
  plain.length = withSeat.solid.boundingBox().max[0] * 2;
  const [without] = build(t, plain);
  assert.ok(withSeat.solid.volume() < without.solid.volume());
  const p = piece('single');
  const model = laneChangeLayout(p as unknown as JunctionPiece);
  const [[x, y]] = laneChangeSensors(model);
  const below = withSeat.solid.rayCast?.([x, y, -1], [x, y, p.height + 1]);
  if (below) assert.equal(below.length, 0, 'nothing under the slot at the receiver');
});

test('a lane change preview draws its flippers, receivers and strips, and its notes say it is for digital track', () => {
  const p = piece('double');
  const plan = specialPreview(p);
  assert.equal(plan.turnouts!.length, 2);
  assert.equal(plan.sensors!.length, 2);
  assert.ok(plan.lanes.length === 4);
  const notes = specialAssemblyNotes(p).join(' ');
  assert.match(notes, /digital track only/);
  assert.match(notes, /infrared receiver/);
});

test('refusals: one lane, no lane beyond, too sharp a crossing, a weave on two lanes', () => {
  assert.throws(() => buildTrack(wasm, { ...piece('single'), lanes: 1 } as never), /two lanes or more/);
  assert.throws(() => buildTrack(wasm, piece('single', { fromLane: 2 }) as never), /no lane to its left/);
  assert.throws(() => buildTrack(wasm, piece('single', { crossingLength: 120 }) as never), /bends too sharply/);
  const weave = piece('weave');
  assert.throws(() => buildTrack(wasm, { ...weave, lanes: 2, width: 140 } as never), /three lanes or more/);
});

test('a lane change splits into print segments clear of its flippers', (t) => {
  const p = piece('double', {}, {});
  p.segments = 3;
  const parts = build(t, p);
  assert.equal(parts.filter((part) => part.role === 'road').length, 3);
});

test('the braid beside a flipper runs on over its motor: only the slider head keeps it back', () => {
  const p = piece('single') as unknown as JunctionPiece;
  const model = laneChangeLayout(p);
  const braids = laneChangeBraids(p, model);
  const [drive] = braids.drives;
  const toe = model.forks[0].mainToe[0];
  const island = braids.conductors.filter((c) => c.points[0][0] > toe + 1 && c.points[0][0] < drive.end + 50);
  assert.equal(island.length, 2, 'the lane strip and the crossing strip on the island');
  for (const strip of island) assert.ok(strip.points[0][0] < drive.end, 'starts before the end of the motor');
});
