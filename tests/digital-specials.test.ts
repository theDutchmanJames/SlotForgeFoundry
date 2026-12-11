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
