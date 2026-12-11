import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { buildTrack, defaultTrack } from '../src/track.ts';
import { DIGITAL_SPECIALS, specialAssemblyNotes, specialPreview, specialShelfType, specialTrackParams } from '../src/special-pieces.ts';
import { shelfSpecialsFor } from '../src/pack-specials.ts';
import { pitLayout, pitSensors } from '../src/geometry/special-junction-paths.ts';
import { laneChangeLength } from '../src/geometry/lane-change.ts';
import type { SpecialPiece } from '../src/special-pieces.ts';
import type { JunctionPiece } from '../src/geometry/special-junction-paths.ts';

const wasm = await init();
wasm.setup();
const base = { ...defaultTrack(), kind: 'straight' };
const make = (shelf: string, extra: Record<string, unknown> = {}) => {
  const p = specialTrackParams(shelf, base as never) as SpecialPiece;
  p.special = { ...p.special, ...extra };
  return p;
};
function build(t: { after(fn: () => void): void }, p: SpecialPiece) {
  const parts = buildTrack(wasm, p as never);
  t.after(() => parts.forEach((part) => part.solid.delete()));
  return parts;
}

test('the digital shelf: lane change, digital pit lane, lap sensor and joker lap, each made from its special', () => {
  const shelf = shelfSpecialsFor(2).map(([id]) => id);
  for (const [id] of DIGITAL_SPECIALS) assert.ok(shelf.includes(id), id);
  assert.equal(make('digitalPit').special.type, 'pit');
  assert.equal(make('joker').special.type, 'pit');
  assert.equal(make('lapSensor').special.type, 'timing');
  assert.equal(specialShelfType(make('joker').special), 'joker');
  assert.equal(specialShelfType(make('pit').special), 'pit');
});

test('a digital pit has a receiver before its flipper and one in its pit box, clear of the seams', (t) => {
  const p = make('digitalPit');
  const geometry = pitLayout(p as unknown as JunctionPiece);
  const sensors = pitSensors(p as unknown as JunctionPiece, geometry);
  assert.equal(sensors.length, 2);
  const [entry, box] = sensors;
  assert.ok(entry.point[0] < geometry.forks[0].mainToe[0] - 30);
  assert.ok(Math.abs(box.point[1] - entry.point[1]) > p.special.pitOffset! - 1, 'the second is out in the pit lane');
  const two = { ...p, segments: 2 };
  const [, moved] = pitSensors(two as unknown as JunctionPiece, pitLayout(two as unknown as JunctionPiece), [0, 0.5, 1]);
  assert.notEqual(moved.point[0], 0, 'off the seam in the middle');
  const parts = build(t, p);
  assert.ok(parts.some((part) => part.role === 'motorMount'), 'a digital pit has its motor');
  const plain = build(t, { ...p, special: { ...p.special, irSensor: false } });
  const volume = (list: typeof parts) => list.find((part) => part.role === 'road')!.solid.volume();
  assert.ok(volume(parts) < volume(plain), 'the receiver holes take material away');
  assert.equal(specialPreview(p).sensors!.length, 2);
  assert.match(specialAssemblyNotes(p).join(' '), /pit box/);
});

test('a joker lap is a pit lane well out from the road, longer, with its receivers', (t) => {
  const p = make('joker');
  assert.ok(p.special.pitOffset! >= 120);
  assert.ok(p.length >= 900);
  assert.equal(p.special.pitWhiteLine, false);
  const parts = build(t, p);
  assert.ok(parts.some((part) => part.role === 'turnout'));
});

test('a digital lap sensor has a receiver hole in each slot floor on the line', (t) => {
  const p = make('lapSensor');
  assert.equal(p.special.detector, 'ir');
  const [road] = build(t, p).filter((part) => part.role === 'road');
  const optical = build(t, make('timing')).filter((part) => part.role === 'road')[0];
  assert.ok(road.solid.volume() > 0 && optical.solid.volume() > 0);
  const plan = specialPreview(p);
  assert.equal(plan.details!.length, p.lanes, 'one receiver per lane');
  assert.match(specialAssemblyNotes(p).join(' '), /infrared receiver/);
});

test('receiver settings are checked', () => {
  assert.throws(() => buildTrack(wasm, make('digitalPit', { sensorSize: 30 }) as never), /Receiver diameter/);
  assert.throws(() => buildTrack(wasm, make('digitalPit', { irSensor: 'yes' }) as never), /infrared receivers/);
});

test('a flipper worked from under the baseboard has no pushrod channel and comes with a baseboard template', (t) => {
  for (const shelf of ['digitalPit', 'laneChange']) {
    const p = make(shelf, { motorMount: false, driveBelow: true, actuatorThrow: 8 });
    if (shelf === 'laneChange') p.length = laneChangeLength(p as never);
    const parts = build(t, p);
    const template = parts.find((part) => part.role === 'driveTemplate');
    assert.ok(template, shelf + ' has a template');
    const box = template!.solid.boundingBox();
    assert.ok(box.max[2] <= 1e-6 && box.min[2] < -1, 'it lies under the road');
    assert.ok(!parts.some((part) => part.role === 'motorMount'));
    const rod = build(t, make(shelf, { motorMount: false }));
    const road = (list: typeof parts) => list.find((part) => part.role === 'road')!.solid.volume();
    if (shelf === 'laneChange') {
      // Without the channel the road keeps more material.
      const same = make(shelf, { motorMount: false });
      same.length = p.length;
      assert.ok(road(parts) > road(build(t, same)));
    } else assert.ok(road(parts) > road(rod));
    assert.match(specialAssemblyNotes(p).join(' '), /baseboard template/);
    assert.match(specialAssemblyNotes(p).join(' '), /momentary buttons/);
  }
  assert.throws(() => buildTrack(wasm, make('digitalPit', { motorMount: false, driveBelow: true, actuatorThrow: 99 }) as never), /Actuator throw/);
});

test('a lane change lengthens itself to fit a layout that needs more road', async () => {
  const { readSpecialFields } = await import('../src/special-piece-controls.ts');
  const p = make('laneChange');
  const fields: Record<string, unknown> = { spLength: p.length, spChangeLayout: 'double' };
  readSpecialFields(fields, p as never);
  assert.equal(p.special.changeLayout, 'double');
  assert.equal(fields.length, laneChangeLength({ lanes: p.lanes, special: p.special }));
  const longer: Record<string, unknown> = { spLength: 5000, spChangeLayout: 'single' };
  readSpecialFields(longer, p as never);
  assert.equal(longer.length, 5000, 'a longer road is kept');
});

test('a digital preset’s conductor map carries its own name', async () => {
  const { wiringDiagram } = await import('../src/special-print.ts');
  assert.match(String(wiringDiagram(make('digitalPit'))), /Digital pit lane · conductor map/);
});

test('a digital preset is named by its preset in the Library', async () => {
  const { pieceDetail } = await import('../src/library-view.ts');
  assert.match(pieceDetail({ params: make('digitalPit'), plan: null } as never), /^Digital pit lane · /);
  assert.match(pieceDetail({ params: make('joker'), plan: null } as never), /^Joker lap · /);
  assert.match(pieceDetail({ params: make('pit'), plan: null } as never), /^Single-lane pit · /);
});

test('a pack whose lanes are too close together is not offered the digital pieces that cannot fit', async () => {
  const { starterPack } = await import('../src/library-profile.ts');
  const roomy = starterPack(2) as never;
  assert.ok(shelfSpecialsFor(2, roomy).some(([id]) => id === 'laneChange'));
  const tight = starterPack(2) as { rules: Record<string, number> };
  Object.assign(tight.rules, { width: 60, laneSpacing: 25 });
  const offered = shelfSpecialsFor(2, tight as never).map(([id]) => id);
  assert.ok(!offered.includes('laneChange'), 'no lane change between lanes 25 mm apart');
  assert.ok(offered.includes('pit'), 'the analog specials stay on the shelf');
});

test('the one-braid runs are measured for lane changes, pits and turnouts', async () => {
  const { islandRuns } = await import('../src/special-pieces.ts');
  const { islandRunText } = await import('../src/special-piece-controls.ts');
  const lane = make('laneChange');
  lane.length = laneChangeLength(lane as never);
  const runs = islandRuns(lane)!;
  assert.ok(runs.after > 50 && runs.after < 150 && runs.before! > 10, JSON.stringify(runs));
  const shorter = make('laneChange', { crossingLength: 250 });
  shorter.length = laneChangeLength(shorter as never);
  assert.ok(islandRuns(shorter)!.after < runs.after, 'a sharper crossing parts the slots sooner');
  const pit = islandRuns(make('pit'))!;
  assert.ok(pit.after > 0 && pit.before! > 0);
  const turnout = specialTrackParams('turnout', { ...defaultTrack(), kind: 'straight', lanes: 1, width: 100 } as never) as SpecialPiece;
  const t = islandRuns(turnout)!;
  assert.ok(t.after > 0 && t.before === null);
  assert.equal(islandRuns({ ...make('pit'), braidWidth: 0 }), null, 'no braid, nothing to measure');
  assert.match(islandRunText(pit), /^A car runs on one braid for \d+ mm after the flipper and \d+ mm before the slots join again\. $/);
  assert.equal(islandRunText(null), '');
});

test('the braid strips can be set further from the flipper, on pits, turnouts and lane changes, but not nearer than they fit', async () => {
  const { islandRuns } = await import('../src/special-pieces.ts');
  const lane = make('laneChange');
  lane.length = laneChangeLength(lane as never);
  const near = islandRuns(lane)!;
  const far = make('laneChange', { braidStart: Math.ceil(near.after) + 20, braidEnd: Math.ceil(near.before!) + 10 });
  far.length = lane.length;
  const moved = islandRuns(far)!;
  assert.equal(moved.after, Math.ceil(near.after) + 20);
  assert.ok(Math.abs(moved.before! - (Math.ceil(near.before!) + 10)) < 1e-6);
  const pit = make('pit');
  const pitNear = islandRuns(pit)!;
  const pitFar = islandRuns(make('pit', { braidStart: Math.ceil(pitNear.after) + 15, braidEnd: Math.ceil(pitNear.before!) + 15 }))!;
  assert.ok(Math.abs(pitFar.after - (Math.ceil(pitNear.after) + 15)) < 0.5, JSON.stringify(pitFar));
  assert.ok(Math.abs(pitFar.before! - (Math.ceil(pitNear.before!) + 15)) < 0.5, JSON.stringify(pitFar));
  const turnout = specialTrackParams('turnout', { ...defaultTrack(), kind: 'straight', lanes: 1, width: 100 } as never) as SpecialPiece;
  const tNear = islandRuns(turnout)!;
  const tFar = islandRuns({ ...turnout, special: { ...turnout.special, braidStart: Math.ceil(tNear.after) + 10 } })!;
  assert.ok(Math.abs(tFar.after - (Math.ceil(tNear.after) + 10)) < 0.5, JSON.stringify(tFar));
  // Nearer than fits is refused, naming the closest; a far one still builds.
  assert.throws(() => buildTrack(wasm, make('pit', { braidStart: 5 }) as never), /Braid start after the flipper must be at least \d+ mm/);
  const tooNear = make('laneChange', { braidEnd: 1 });
  tooNear.length = lane.length;
  assert.throws(() => buildTrack(wasm, tooNear as never), /Braid end before the slots join must be at least \d+ mm/);
  assert.throws(() => buildTrack(wasm, make('pit', { braidStart: -3 }) as never), /between 0 and 2000/);
  const parts = buildTrack(wasm, far as never);
  assert.ok(parts.length > 1);
  parts.forEach((part) => part.solid.delete());
});

test('an empty braid distance in the panel goes back to as close as it fits', async () => {
  const { readSpecialFields } = await import('../src/special-piece-controls.ts');
  const p = make('pit', { braidStart: 90 });
  readSpecialFields({ spBraidStart: NaN }, p as never);
  assert.equal('braidStart' in p.special, false);
  readSpecialFields({ spBraidStart: 95 }, p as never);
  assert.equal(p.special.braidStart, 95);
});
test('digital pieces carry a Digital badge on their Library card; analog ones do not', async () => {
  const { card } = await import('../src/library-view.ts');
  const { isDigitalSpecial } = await import('../src/special-pieces.ts');
  const badge = (shelf: string) => card({ id: shelf, name: shelf, track: { params: make(shelf), plan: null } } as never, {} as never).includes('digital-badge');
  for (const shelf of ['laneChange', 'digitalPit', 'lapSensor', 'joker']) assert.ok(badge(shelf), shelf);
  for (const shelf of ['pit', 'timing', 'diamond']) assert.ok(!badge(shelf), shelf);
  assert.ok(isDigitalSpecial('curvedLaneChange'));
  assert.ok(!isDigitalSpecial('pit'));
});
