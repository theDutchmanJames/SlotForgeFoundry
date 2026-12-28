// Off-road settings kept in projects, packs and layouts, and the loose
// off-road parts in the lists and the exports. The parts here are small
// stand-ins with the ids the generator gives them.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import init from 'manifold-3d';
import initSqlJs from 'sql.js';
import { encodeSTL, parseSTL } from '../src/editor.ts';
import { createEngine } from '../src/engine.ts';
import { OFFROAD_DEFAULTS, OFFROAD_KEYS, hasOffroad, isHill, offroadSettings, offroadStart } from '../src/geometry/offroad.ts';
import { hillFor } from '../src/geometry/offroad-hill.ts';
import { SolidWorkshop } from '../src/geometry/solids.ts';
import { packKit, packOffroadSTLs, printableSTL, repeatSTL, type KitProject, type KitSourcePart } from '../src/kit.ts';
import { addCollection, inspectLibraryBytes, newLibraryDatabase, readCollections, setCollectionOffroad, setCollectionRules } from '../src/library-database.ts';
import { starterPack, trackWithProfile } from '../src/library-profile.ts';
import { NEW_PACK_STEPS, RULES_STEPS, offroadControls, optionalStepForms, stepValues } from '../src/new-pack-steps.ts';
import { OFFROAD_SURFACES, offroadSurface, withOffroadSurface } from '../src/offroad-list.ts';
import { printGroups, stlVolume } from '../src/planner-kit.ts';
import { canRamp, crossings, endsOf, layoutPart, newLayout, placeSource, setElevation, surfaces, tally, validateLayout, type PieceDef } from '../src/planner-model.ts';
import { offroadTab, readOffroad } from '../src/planner-panel.ts';
import { layOnRamp, offroadOutline, sectionsFor } from '../src/planner-source.ts';
import { wholeTrack } from '../src/planner-whole.ts';
import { checkProject, newProject } from '../src/project.ts';
import { applyPackOffroad, changedPackSections, packDifferences, packSectionFor, packSectionFrom, takesPackSection, validatePackOffroad, validatePackRules, withPackSections } from '../src/track-pack-rules.ts';
import { buildTrack, defaultTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import { groupTrackParts, trackPartsMarkup } from '../src/track-parts.ts';

const wasm = await init();
wasm.setup();
const SQL = await initSqlJs();
const engine = createEngine(wasm);
const dunes = { ...offroadStart('dunes', 'flow'), offroadHeight: 6 },
  crest = offroadStart('cross', 'crest');
const straight = { ...defaultTrack(), kind: 'straight', length: 200, joint: 'none', borderSide: 'none' } as TrackParams;
type Fake = TrackResult & { quantity?: number };
const box = (x: number, y: number, z: number, at: [number, number, number] = [0, 0, 0]) => {
  const centred = wasm.Manifold.cube([x, y, z], true), placed = centred.translate([at[0], at[1], at[2] + z / 2]);
  centred.delete();
  return placed;
};
/** A round pin standing up, with one flat side along it. */
function pin() {
  const round = wasm.Manifold.cylinder(9, 1.3, 1.3, 32), flat = round.trimByPlane([-1, 0, 0], -0.9);
  round.delete();
  return flat;
}
/** Stand-ins: two pads on the road, a side piece, 14 pins and 6 caps. */
function fakes(t: TestContext, height = straight.height): Fake[] {
  const part = (id: string, name: string, solid: TrackResult['solid'], quantity?: number): Fake => ({ id, name, role: 'offroad', solid, ...(quantity && { quantity }) });
  const parts = [
    part('offroad-pad-1', 'Loose surface 1', box(190, 30, 5, [0, 45, height])),
    part('offroad-pad-2', 'Loose surface 2', box(190, 30, 6, [0, -45, height])),
    part('offroad-bank-outer-1', 'Side piece', box(200, 34, height + 4, [0, 90, 0])),
    part('offroad-pin', 'Loose pins', pin(), 14),
    part('offroad-cap', 'Hole caps', box(4, 4, 2), 6),
  ];
  t.after(() => parts.forEach((p) => p.solid.delete()));
  return parts;
}
const built = (t: TestContext, params = straight) => {
  const parts = buildTrack(wasm, params, undefined, undefined, undefined, { planning: true });
  t.after(() => parts.forEach((p) => p.solid.delete()));
  return parts;
};
const solidOf = (t: TestContext, bytes: Uint8Array) => {
  const solid = parseSTL(wasm, bytes);
  t.after(() => solid.delete());
  return solid;
};

test('a project keeps its off-road settings, refuses a wrong one in plain words and leaves an older one alone', () => {
  const project = newProject();
  assert.deepEqual(checkProject(project).track.params, checkProject(structuredClone(project)).track.params);
  assert.ok(!OFFROAD_KEYS.some((key) => key in checkProject(project).track.params), 'nothing is added to an older project');
  Object.assign(project.track.params, dunes);
  const again = checkProject(JSON.parse(JSON.stringify(project)));
  for (const key of OFFROAD_KEYS) assert.equal(again.track.params[key], dunes[key], key);
  project.track.params.offroadHeight = 99;
  assert.throws(() => checkProject(project), /The height of the surface must be between 1 and 30 mm/);
  Object.assign(project.track.params, crest);
  assert.throws(() => checkProject(project), /A hill needs a plain straight/);
});

test('pack rules: checked, for plain straights and corners, a corner stays flat under a hill', () => {
  assert.deepEqual(validatePackOffroad({}), OFFROAD_DEFAULTS);
  assert.throws(() => validatePackOffroad({ moss: 1 }), /unknown off-road settings/);
  assert.throws(() => validatePackOffroad({ ...dunes, offroadHeight: 0 }), /height of the surface must be/);
  assert.doesNotThrow(() => validatePackRules({ ...starterPack().rules, offroad: { ...dunes, offroadLanes: '5' } }));
  const rules = { offroad: dunes },
    curve = { ...defaultTrack(), kind: 'curve' } as TrackParams;
  assert.equal(takesPackSection('offroad', straight), true);
  assert.equal(takesPackSection('offroad', { ...straight, special: { type: 'pit' } } as TrackParams), false);
  assert.equal(packSectionFor('offroad', {}, straight), null, 'not switched on by itself');
  assert.equal(offroadSettings(packSectionFor('offroad', rules, curve)!).offroadKind, 'dunes');
  assert.equal(hasOffroad(packSectionFor('offroad', { offroad: crest }, curve)), false);
  assert.equal(hasOffroad(packSectionFor('offroad', { offroad: crest }, straight)), true);
  // A sloped piece and a starting grid cannot carry it, but still get the pattern of holes.
  const sloped = { ...straight, slopeForm: 'up', ...dunes } as TrackParams;
  applyPackOffroad(sloped, { ...dunes, offroadHoles: 'grid' });
  assert.deepEqual([sloped.offroadKind, sloped.offroadHoles], ['none', 'grid']);
  applyPackOffroad(sloped, dunes);
  assert.ok(!OFFROAD_KEYS.some((key) => key in sloped), 'nothing is left behind');
});

test('pack rules: what a piece does its own way, what an edit changed and what a pack takes from it', () => {
  const rules = { offroad: dunes },
    own = (p: TrackParams, r = rules) => packDifferences(p, r).has('offroad');
  assert.equal(own(straight), true);
  const follows = withPackSections(straight, rules, ['offroad']);
  assert.equal(own(follows), false);
  assert.equal(own({ ...follows, offroadSeed: 9 }), true);
  // A rule without a surface and a piece from before there were any: the same.
  assert.equal(own(straight, { offroad: { ...OFFROAD_DEFAULTS, offroadHeight: 9 } }), false);
  const curve = { ...defaultTrack(), kind: 'curve' } as TrackParams;
  assert.equal(own(curve, { offroad: crest }), false, 'a corner under a hill is as it should be');
  const named = (p: object) => p as Record<string, unknown>;
  assert.deepEqual(changedPackSections(named(straight), named({ ...straight, ...OFFROAD_DEFAULTS })), []);
  assert.deepEqual(changedPackSections(named(straight), named(follows)), ['offroad']);
  assert.deepEqual(packSectionFrom('offroad', follows), dunes);
});

test('a pack gives its off-road surface to its pieces, keeps it in a backup, and takes it away again', (t) => {
  const db = newLibraryDatabase(SQL, false);
  t.after(() => db.close());
  const pack = starterPack(),
    id = addCollection(db, 'Rally', pack.profile, pack.pieces, pack.rules),
    now = () => readCollections(db).find((c) => c.id === id)!,
    before = now();
  assert.equal(before.rules.offroad, undefined);
  setCollectionOffroad(db, id, dunes);
  for (const { name, track } of now().pieces) {
    // The starting grid of the starter pack keeps its flat road.
    assert.equal(hasOffroad(track.params), !track.params.startingGrid, name);
    trackWithProfile(track, now().profile);
  }
  setCollectionRules(db, id, { ...pack.rules, angle: 30 });
  assert.deepEqual(now().rules.offroad, dunes, 'the dimensions leave it alone');
  assert.deepEqual(inspectLibraryBytes(SQL, db.export()).find((c) => c.id === id)!.rules.offroad, dunes);
  setCollectionOffroad(db, id, crest);
  assert.ok(now().pieces.every(({ track: { params: p } }) => hasOffroad(p) === (p.kind === 'straight' && !p.startingGrid && hillFor(crest, p.length) > 0)));
  assert.ok(now().pieces.some(({ track: { params: p } }) => isHill(p)));
  const revision = now().revision;
  assert.throws(() => setCollectionOffroad(db, id, { ...dunes, offroadHeight: 99 }), /height of the surface/);
  assert.equal(now().revision, revision);
  setCollectionOffroad(db, id, { offroadKind: 'none' });
  assert.deepEqual(now().pieces.map((p) => p.track), before.pieces.map((p) => p.track), 'every piece as it was');
});

test('off-road is a step of a new pack and of the pack rules, off until it is chosen', () => {
  for (const steps of [NEW_PACK_STEPS, RULES_STEPS]) assert.ok(steps.some((s) => s.key === 'offroad'));
  const pack = starterPack(),
    values = stepValues({ profile: pack.profile, rules: {}, pieces: pack.pieces });
  assert.deepEqual(values.offroad, {});
  assert.match(optionalStepForms(values), /data-step="offroad" data-lib-offroad/);
  assert.match(offroadControls({}), /data-offroad-pads hidden[^]*data-offroad-hill hidden/);
  assert.match(offroadControls(crest), /data-offroad-pads hidden[^]*data-offroad-hill>/);
});

test('another surface brings its own values and keeps the fixing, the holes and the side pieces', () => {
  const now = { ...dunes, offroadHold: 'glue', offroadBanks: 'both', offroadHoles: 'grid' };
  assert.deepEqual(withOffroadSurface(now, 'dunes/flow'), now, 'the same surface: nothing changes');
  const logs = withOffroadSurface(now, 'obst/logs');
  assert.deepEqual([logs.offroadRun, logs.offroadHold, logs.offroadBanks, logs.offroadHoles], ['patch', 'glue', 'both', 'grid']);
  assert.equal(offroadSurface(withOffroadSurface(now, 'none')), 'none');
  for (const [surface] of OFFROAD_SURFACES) validatePackOffroad(withOffroadSurface({}, surface));
});

test('the parts list names each kind of off-road part and counts what has to be printed', (t) => {
  const groups = groupTrackParts([{ id: 'road-1', name: 'Road 1', role: 'road' }, ...fakes(t).reverse()]);
  assert.deepEqual(
    groups.map((g) => [g.id, g.label, g.parts.length]),
    [['road', 'Road sections', 1], ['offroad-pad', 'Loose surfaces', 2], ['offroad-bank', 'Off-road side pieces', 1], ['offroad-pin', 'Loose pins', 1], ['offroad-cap', 'Caps for the holes', 1]],
  );
  const html = trackPartsMarkup(groups, new Set(), new Set(), null);
  assert.match(html, /Loose pins, 14 parts/);
  assert.match(html, /×14/);
});

test('pins print lying down on their flat side, all in one file and clear of each other', (t) => {
  const [pins, caps] = fakes(t).slice(3),
    bytes = printableSTL(pins, encodeSTL),
    solid = solidOf(t, bytes),
    copies = solid.decompose();
  t.after(() => copies.forEach((c) => c.delete()));
  assert.equal(copies.length, 14);
  const { min, max } = solid.boundingBox();
  assert.ok(Math.abs(min[2]) < 1e-3);
  assert.ok(Math.abs(max[2] - 2.2) < 0.02, 'flat side down: 2.6 less the 0.4 that is cut off, not ' + max[2]);
  const foot = solid.slice(0.02);
  assert.ok(foot.area() > 14 * 9 * 1.5, 'every pin rests on its flat');
  foot.delete();
  assert.ok(Math.max(max[0] - min[0], max[1] - min[1]) < 75, 'in a block, not in a row');
  // A pin that is made lying down stays as it is made.
  const lying = pins.solid.rotate([0, 90, 0]);
  t.after(() => lying.delete());
  assert.ok(Math.abs(solidOf(t, printableSTL({ ...pins, solid: lying }, encodeSTL)).volume() - 14 * pins.solid.volume()) < 1);
  assert.equal(solidOf(t, printableSTL(caps, encodeSTL)).decompose().length, 6);
  assert.equal(repeatSTL(bytes, 1), bytes);
});

test('the kit prints pads flat side down, says how many pins are in their file and maps only what has a place', (t) => {
  const project = { ...newProject(), track: { params: { ...straight, ...dunes }, plan: null } } as unknown as KitProject,
    loose = fakes(t),
    files = unzipSync(packKit(wasm, [...built(t), ...loose] as KitSourcePart[], project, encodeSTL));
  const csv = strFromU8(files['parts.csv']);
  assert.match(csv, /"Loose pins · 14 in one file","parts\/O\d-Loose pins x14\.stl","1","offroad-pin"/);
  assert.match(csv, /"Loose surface 1"/);
  const map = strFromU8(files['assembly.svg']);
  assert.match(map, /<title>O1 · Loose surface 1<\/title>/);
  assert.doesNotMatch(map, /<title>[^<]*Loose pins/);
  assert.match(map, /Loose pins · 14 in one file · print ×1/);
  const pad = solidOf(t, files['parts/O1-Loose surface 1.stl']).boundingBox();
  assert.ok(Math.abs(pad.min[2]) < 1e-3 && Math.abs(pad.max[2] - 5) < 1e-3);
  const only = unzipSync(packOffroadSTLs([...built(t), ...loose] as KitSourcePart[], encodeSTL, project));
  assert.deepEqual(Object.keys(only).sort(), loose.map((p) => p.id + '.stl').sort());
  assert.throws(() => packOffroadSTLs(built(t) as KitSourcePart[], encodeSTL, project), /no loose off-road parts/);
});

/** A placed piece with the stand-ins in it, as the worker would describe them. */
function pieceWith(t: TestContext, params: TrackParams): PieceDef {
  const parts = [...built(t, params), ...fakes(t, params.height)];
  return {
    name: 'Rally straight',
    track: { params: { ...params, ...dunes }, plan: null },
    sections: sectionsFor(parts, params),
    meshes: parts.map((p) => ({ ...p, outline: p.outline ?? offroadOutline(p), positions: new Float32Array(), indices: new Uint32Array() })),
  } as unknown as PieceDef;
}
const planned = (defs: Record<string, PieceDef>) => {
  const layout = newLayout();
  for (const [id, d] of Object.entries(defs)) layout.sources[id] = { name: d.name, track: d.track };
  return { layout, defs: new Map(Object.entries(defs)) };
};

test('a layout lists and counts the loose parts of its pieces; pins of a cut piece come once', (t) => {
  const cut = pieceWith(t, { ...straight, segments: 2 });
  assert.equal(cut.sections.length, 2);
  assert.ok(cut.sections[0].parts.includes('offroad-pin') && !cut.sections[1].parts.includes('offroad-pin'));
  const pads = cut.meshes.find((m) => m.id === 'offroad-pad-1')!;
  assert.ok(pads.outline?.length, 'a pad shows on the plan');
  assert.equal(cut.meshes.find((m) => m.id === 'offroad-pin')!.outline, undefined);
  const { layout, defs } = planned({ s1: pieceWith(t, straight) });
  const first = placeSource(layout, defs, 's1');
  placeSource(layout, defs, 's1', first.end);
  const of = (id: string) => tally(layout, defs).filter((g) => g.id === id);
  assert.deepEqual(of('offroad-pad-1').map((g) => [g.count, g.quantity]), [[2, undefined]]);
  assert.deepEqual(of('offroad-pin').map((g) => [g.count, g.quantity]), [[2, 14]]);
  layout.nodes[1].pose.flip = true;
  assert.equal(of('offroad-pad-1').length, 2, 'a mirrored pad is another print');
  assert.equal(of('offroad-pin').length, 1, 'a pin is the same either way');
  // Pads lie on the road; only the side piece takes room beside it.
  const row = surfaces({ nodes: [layout.nodes[0]] }, defs)[0];
  assert.equal(row.polys.length, 2);
  const [file] = printGroups([{ piece: 'Rally straight', part: 'Loose pins', role: 'offroad', count: 2, together: 14, bytes: new Uint8Array(84) }]);
  assert.equal(file.file, 'off-road/Rally-straight-Loose-pins-set-of-14-x2.stl');
  assert.equal(file.label, 'Rally straight · Loose pins, 14 in one file');
});

test('a pad for a ramp is as long as the ramp and keeps its flat underside', (t) => {
  const work = new SolidWorkshop(wasm),
    part = { ...fakes(t)[0] };
  try {
    layOnRamp(work, part, { origin: [0, 0], direction: [1, 0], start: 0, end: 1, slope: 0.1 });
    const { min, max } = part.solid.boundingBox();
    assert.ok(Math.abs(max[0] - min[0] - 190 * Math.hypot(1, 0.1)) < 1e-3);
    assert.ok(Math.abs(max[1] - min[1] - 30) < 1e-3);
    assert.ok(Math.abs(max[2] - min[2] - 5) < 1e-3);
    assert.ok(stlVolume(printableSTL(part, encodeSTL)) > 0);
  } finally {
    work.close();
  }
});

test('hills in a layout: the raised end carries the next piece, no tilt, and a road above needs more room', (t) => {
  const plain = pieceWith(t, straight),
    ramp = pieceWith(t, straight);
  Object.assign(ramp.track.params, crest, { offroadHillPart: 'up', offroadHill: 12 });
  Object.assign(plain.track.params, { offroadKind: 'none', offroadType: 'none' });
  ramp.sections = structuredClone(ramp.sections);
  ramp.sections[0].ports[1].baseZ = 12;
  const { layout, defs } = planned({ s1: ramp, s2: plain });
  const up = placeSource(layout, defs, 's1');
  assert.equal(canRamp(layout.nodes[0], ramp), false);
  assert.equal(canRamp(layout.nodes[0], plain), true);
  placeSource(layout, defs, 's2', up.end);
  assert.deepEqual(layout.nodes[1].h, [12, 12]);
  assert.equal(layout.nodes[1].supports, 1);
  assert.equal(endsOf(layout, defs).open.length, 2);
  // Lifting the piece behind it lifts the ramp along.
  setElevation(layout, defs, layout.nodes[1].id, 20, 20, 1);
  assert.deepEqual(layout.nodes[0].h, [8, 8]);
  // A road across the high end.
  const across = structuredClone(layout.nodes[1]);
  Object.assign(across, { id: 'over', h: [60, 60], pose: { x: 80, y: 0, a: Math.PI / 2, flip: false } });
  const over = (kind: PieceDef) => {
    const site = planned({ s1: kind, s2: plain });
    site.layout.nodes = [{ ...structuredClone(layout.nodes[0]), h: [0, 0] }, across];
    site.layout.nodes[0].pose = { x: 0, y: 0, a: 0, flip: false };
    return crossings(surfaces(site.layout, site.defs))[0].clearance;
  };
  assert.ok(Math.abs(over(plain) - over(ramp) - 12) < 0.01, 'the hill takes 12 mm of the headroom');
});

test('a hill is never cut to fit the plate, and the planner says when it is too long', () => {
  const bed = { width: 150, depth: 150, margin: 0 };
  const made = engine.plannerSource({ track: { params: { ...straight, length: 300, ...crest }, plan: null }, plate: bed, autoFit: true });
  assert.equal(made.track.params.segments, 1);
  assert.match(made.warning, /hill prints as one road piece/);
  assert.equal(engine.plannerSource({ track: { params: { ...straight, length: 300 }, plan: null }, plate: bed, autoFit: true }).track.params.segments > 1, true);
});

test('a layout keeps the off-road surface of its sections and refuses a wrong one', () => {
  for (const key of OFFROAD_KEYS) assert.equal(layoutPart(key), 'offroad', key);
  const layout = newLayout();
  layout.sources.s1 = { name: 'Dunes', track: { params: { ...straight, ...dunes } }, own: ['offroad'] } as never;
  assert.deepEqual(validateLayout(JSON.parse(JSON.stringify(layout))), JSON.parse(JSON.stringify(layout)));
  layout.sources.s1.track.params.offroadWave = 5;
  assert.throws(() => validateLayout(layout), /The length of the hills must be between/);
});

test('the Off-road tab of the planner shows and reads the main settings, and keeps the others', () => {
  const now = { ...dunes, offroadRough: 77 },
    html = offroadTab(now, (_key, value) => value);
  assert.match(html, /value="dunes\/flow" selected/);
  assert.match(html, /data-pl-field="offHeight"[^>]*value="6"/);
  const fields: Record<string, string> = { offKind: 'dunes/flow', offHeight: '9', offHill: '10', offPart: 'whole', offSeed: '4', offHold: 'glue', offPrint: 'flat', offSlot: 'level' },
    field = (key: string) => ({ value: fields[key], valueAsNumber: Number(fields[key]) });
  assert.deepEqual(readOffroad(now, field), { ...now, offroadHeight: 9, offroadHold: 'glue', offroadPrint: 'flat' });
  fields.offKind = 'none';
  assert.equal(hasOffroad(readOffroad(now, field)), false);
});

for (const offroadHold of ['pins', 'fused'])
test('the whole track in one file is the road and its borders: a surface is in it only when it is one with the road: ' + offroadHold, () => {
  const defs = new Map([['s1', { name: 'Dunes', ...engine.plannerSource({ track: { params: { ...straight, ...dunes, offroadHold }, plan: null }, plate: { width: 250, depth: 250, margin: 0 } }) } as unknown as PieceDef]]),
    layout = newLayout();
  layout.sources.s1 = { name: 'Dunes', track: defs.get('s1')!.track };
  placeSource(layout, defs, 's1');
  const whole = wholeTrack(wasm, { ...layout, solid: false } as never);
  try {
    const { min, max } = whole.boundingBox();
    assert.equal(max[2] - min[2] > straight.height + 1, offroadHold === 'fused');
  } finally {
    whole.delete();
  }
});
