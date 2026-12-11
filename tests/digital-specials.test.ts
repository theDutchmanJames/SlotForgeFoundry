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

test('a joker lap runs as a loop: its infield is a thin plate, clear of the flippers and feeds, and it still prints in sections', async (t) => {
  const { pitLayout, jokerInfields, jokerKeep } = await import('../src/geometry/special-junction-layout.ts');
  const { pitBraidLayout } = await import('../src/geometry/pit-braids.ts');
  const joker = make('joker');
  const geometry = pitLayout(joker as unknown as JunctionPiece);
  const electrical = pitBraidLayout(joker as never, geometry);
  const [infield] = jokerInfields(joker as unknown as JunctionPiece, geometry, jokerKeep(geometry, electrical));
  assert.ok(infield.length > 10, 'one infield');
  const xs = infield.map((q) => q[0]);
  for (const [a, b] of jokerKeep(geometry, electrical)) assert.ok(!(Math.min(...xs) < b && Math.max(...xs) > a), 'clear of ' + a + '–' + b);
  assert.equal(jokerInfields(make('pit') as unknown as JunctionPiece, pitLayout(make('pit') as unknown as JunctionPiece)).length, 0, 'a pit lane has none');
  const [road] = build(t, joker).filter((part) => part.role === 'road');
  const box = road.solid.boundingBox();
  // At the middle of the infield the road is only the plate: near the top,
  // a point there is outside the road (an even count of rings around it).
  const xs2 = infield.map((q) => q[0]), ys2 = infield.map((q) => q[1]);
  const centre = [(Math.min(...xs2) + Math.max(...xs2)) / 2, (Math.min(...ys2) + Math.max(...ys2)) / 2];
  const slice = road.solid.slice(joker.height - 0.5);
  const around = (x: number, y: number) => slice.toPolygons().reduce((n, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
      if ((ring[i][1] > y) !== (ring[j][1] > y) && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside;
    return n + (inside ? 1 : 0);
  }, 0);
  assert.equal(around(centre[0], centre[1]) % 2, 0, 'nothing above the plate in the infield');
  assert.equal(around(centre[0], joker.width / 2 - 5) % 2, 1, 'the road beside it is whole');
  slice.delete();
  assert.ok(box.min[2] >= -1e-6);
  const sections = build(t, { ...joker, segments: 3 }).filter((part) => part.role === 'road');
  // A zero-volume sliver where two cuts nearly meet is not a loose piece.
  for (const part of sections) assert.equal(part.solid.decompose().filter((body) => body.volume() > 1e-3).length, 1, part.id + ' is one body');
  assert.match(specialAssemblyNotes(joker).join(' '), /joker lane runs as a loop/);
});

test('an X-shaped double lane change: both lanes cross at once, the slots cross in the middle, the braids stop either side', async (t) => {
  const { laneChangeLayout, laneChangeBraids } = await import('../src/geometry/lane-change.ts');
  const x = make('crossLaneChange');
  x.length = laneChangeLength(x as never);
  const model = laneChangeLayout(x as never);
  assert.equal(model.crossings.length, 2);
  const [a, b] = model.crossings;
  assert.ok(a.cross && b.cross && Math.abs(a.cross.x - b.cross.x) < 1e-6, 'they cross at one point');
  const braids = laneChangeBraids(x as never, model);
  for (const rail of braids.conductors)
    for (const q of rail.points) assert.ok(Math.abs(q[0] - a.cross!.x) > a.cross!.gap - 1 || Math.abs(q[1]) > 20, 'no strip at the X');
  const parts = build(t, x);
  assert.equal(parts.filter((part) => part.role === 'turnout').length, 2);
  assert.equal(parts.filter((part) => part.role === 'driveTemplate').length, 2, 'worked from under the baseboard');
  const motor = make('crossLaneChange', { motorMount: true, driveBelow: false });
  motor.length = laneChangeLength(motor as never);
  assert.throws(() => buildTrack(wasm, motor as never), /In an X the other crossing slot comes through before the motor/);
});

test('a lane change in a hairpin turns half a circle; the Control Unit feed is a plain straight with feeds on every strip', async (t) => {
  const { starterPack } = await import('../src/library-profile.ts');
  const { packSpecialTrack } = await import('../src/pack-specials.ts');
  const pack = starterPack(2) as never;
  const hairpin = packSpecialTrack(pack, 'hairpinLaneChange').params as SpecialPiece & { angle: number; radius: number };
  assert.equal(hairpin.kind, 'curve');
  assert.equal(hairpin.angle, 180);
  assert.equal(build(t, hairpin).filter((part) => part.role === 'turnout').length, 1);
  const feed = packSpecialTrack(pack, 'powerFeed').params as unknown as Record<string, unknown>;
  assert.equal(feed.special, undefined, 'not a special: any number can be laid');
  assert.equal(feed.kind, 'straight');
  assert.equal(feed.braidFeedSide, 'both');
  assert.equal(feed.braidFeedLane, 0);
  assert.equal(feed.endStop, undefined);
  const plain = packSpecialTrack(pack, 'endstop').params as unknown as Record<string, unknown>;
  const volume = (p: unknown) => {
    const parts = buildTrack(wasm, p as never);
    const v = parts.find((part) => part.role === 'road')!.solid.volume();
    parts.forEach((part) => part.solid.delete());
    return v;
  };
  assert.ok(volume(feed) < volume({ ...plain, endStop: false }), 'the feed openings go through the road');
  assert.ok(shelfSpecialsFor(2, pack).some(([id]) => id === 'powerFeed'));
});

test('a joker lap’s panel calls its lane the joker lane', async () => {
  const { specialControls } = await import('../src/special-piece-controls.ts');
  const html = specialControls(make('joker'));
  assert.match(html, /Joker lane offset/);
  assert.match(html, /Joker lane · joker open/);
  assert.match(specialControls(make('pit')), /Pit lane offset/);
});

test('a digital pit lane on a curve: laid out straight along the centre line, bent onto the arc, with its joints, flipper and receivers', async (t) => {
  const { starterPack } = await import('../src/library-profile.ts');
  const { packSpecialTrack } = await import('../src/pack-specials.ts');
  const { pitOnRoad } = await import('../src/geometry/special-junction-layout.ts');
  const p = packSpecialTrack(starterPack(2) as never, 'curvedPit').params as SpecialPiece & { radius: number; angle: number };
  assert.equal(p.kind, 'curve');
  assert.equal(p.special.type, 'pit');
  assert.equal(p.angle % 30, 0, 'it sweeps whole pack corners');
  const road = pitOnRoad(p as unknown as JunctionPiece);
  const r = (q: number[]) => Math.hypot(q[0], q[1] + p.radius);
  for (const lane of road.lanePaths.slice(0, p.lanes)) {
    const radii = lane.map(r);
    assert.ok(Math.max(...radii) - Math.min(...radii) < 1e-6, 'a main lane keeps its radius');
  }
  const pit = road.lanePaths[p.lanes].map(r);
  assert.ok(Math.max(...pit) - (p.radius + p.laneSpacing / 2) > p.special.pitOffset! - 1, 'the pit lane runs out to its offset, outside');
  const parts = build(t, p);
  for (const role of ['road', 'clip', 'turnout', 'motorMount']) assert.ok(parts.some((part) => part.role === role), role);
  for (const part of parts) assert.ok(part.solid.volume() > 0, part.id);
  const plan = specialPreview(p);
  assert.equal(plan.turnouts!.length, 1);
  assert.equal(plan.sensors!.length, 2);
  for (const ring of plan.sensors!) assert.ok(r(ring[0]) > p.radius - p.width, 'the receivers lie on the curve');
  // Two print sections, each whole.
  const sections = build(t, { ...p, segments: 2 }).filter((part) => part.role === 'road');
  assert.equal(sections.length, 2);
  assert.throws(() => buildTrack(wasm, { ...p, special: { ...p.special, pitGrid: { position: 0.5 } } } as never), /pit grid marker is not available on a curved pit lane/);
  assert.throws(() => buildTrack(wasm, { ...p, borderSide: 'outer', special: { ...p.special, motorMount: false } } as never), /pushrod cannot pass under a border/);
});
