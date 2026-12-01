import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { customTrackPlan, refreshCustomTrack, type CustomRecipe, type CustomTrackItem } from '../src/custom-track.ts';
import { buildTrack, defaultTrack } from '../src/track.ts';
import { checkProject, newProject } from '../src/project.ts';
import { createEngine } from '../src/engine.ts';
import { starterPack } from '../src/library-profile.ts';
import { endsOf, newLayout, placeSource, type Defs, type Layout, type Placed } from '../src/planner-model.ts';
import { pieceDetail } from '../src/library-view.ts';
import { slotTitle } from '../src/slot-position.ts';
import type { Vec2 } from '../src/types.ts';

const wasm = await init();
wasm.setup();
const slot = (startMm: number, endMm = startMm, edge = 'outer') => ({ version: 1, edge, startMm, endMm });
const sBend = { shape: 'flowing', version: 1, controlPoints: [[0, 0], [150, 0], [250, 200], [400, 200]] } as CustomRecipe;
const loop = {
  shape: 'bezier', version: 1, closed: true,
  nodes: [
    { at: [450, 0], angle: 0, before: 250, after: 250 },
    { at: [900, 250], angle: 90, before: 140, after: 140 },
    { at: [450, 500], angle: 180, before: 250, after: 250 },
    { at: [0, 250], angle: -90, before: 140, after: 140 },
  ],
} as CustomRecipe;
const p = { ...defaultTrack(), kind: 'import', lanes: 1, width: 100, laneSpacing: 25 };
const across = (lane: Vec2[], k: number) => lane[k][1];

test('a flowing curve or a Bezier path draws its slot where the slot position puts it', () => {
  // 30 mm from the left edge of a 100 mm road is 20 mm left of the centre, all the way along.
  const plan = customTrackPlan(sBend, { ...p, slotPosition: slot(30) });
  assert.equal(plan.drawnSlot, true);
  assert.ok(Math.abs(across(plan.lanes[0], 0) - 20) < 1e-9);
  assert.ok(Math.abs(plan.lanes[0].at(-1)![1] - 220) < 1e-9);
  // From the right, moving from 20 to 40 mm: 30 right of the centre to 10.
  const moving = customTrackPlan(sBend, { ...p, slotPosition: slot(20, 40, 'inner') });
  assert.ok(Math.abs(across(moving.lanes[0], 0) + 30) < 1e-9);
  assert.ok(Math.abs(moving.lanes[0].at(-1)![1] - 190) < 1e-9);
  // Two lanes follow the first, a lane spacing apart.
  const two = customTrackPlan(sBend, { ...p, lanes: 2, laneSpacing: 40, slotPosition: slot(15) });
  assert.deepEqual(two.lanes.map((lane) => Number(across(lane, 0).toFixed(9))), [-5, 35]);
  // A Bezier loop keeps it the whole way round, from the left of travel.
  const ring = customTrackPlan(loop, { ...p, slotPosition: slot(30) });
  const lane = ring.lanes[0];
  assert.deepEqual(lane[0].map((v) => Number(v.toFixed(9))), [450, 20]);
  assert.ok(Math.hypot(lane.at(-1)![0] - lane[0][0], lane.at(-1)![1] - lane[0][1]) < 1e-9);
});

test('a drawn slot position is checked as a straight of the same length, and refused on other drawings', () => {
  assert.throws(() => customTrackPlan(sBend, { ...p, slotPosition: slot(3) }), /The slot is 3 mm from the left edge\. Keep it between/);
  assert.throws(() => customTrackPlan(sBend, { ...p, lanes: 2, laneSpacing: 40, slotPosition: { version: 1, edge: 'outer', lanes: [{ startMm: 20, endMm: 20 }, { startMm: 30, endMm: 30 }] } }), /only 10 mm apart/);
  // Moving across nearly the whole road on a short bend is too sharp for a guide.
  const short = { shape: 'flowing', version: 1, controlPoints: [[0, 0], [20, 0], [40, 20], [60, 20]] } as CustomRecipe;
  assert.throws(() => customTrackPlan(short, { ...p, width: 200, slotPosition: slot(20, 180) }), /sideways too sharply|folds/);
  assert.throws(
    () => customTrackPlan({ version: 1, radius: 70, points: [[0, 0], [200, 0]] } as CustomRecipe, { ...p, slotPosition: slot(30) }),
    /Slot position works on a flowing curve or a Bezier path\. A path through points keeps its slots about the road centre\./,
  );
  assert.throws(
    () => customTrackPlan(sBend, { ...p, slotPosition: slot(30), laneAdjustment: { version: 1, mode: 'squeeze', spacingMm: 40, anchor: 'centre' } }),
    /squeeze or spread its lanes, or move its slots, not both/,
  );
  // An imported drawing keeps its own lanes: its build refuses the key.
  const drawing = { lanes: [[[0, 0], [200, 0]]], outlines: [[[0, -50], [200, -50], [200, 50], [0, 50]]] };
  assert.throws(() => buildTrack(wasm, { ...p, slotPosition: slot(30) }, drawing), /Imported drawings keep the slot where it is drawn/);
});

test('a drawn piece keeps its slot position, names it, and a new slot position builds a new plan', () => {
  const track = { params: { ...p, slotPosition: slot(30) }, custom: sBend };
  const project = checkProject({ ...newProject(), track });
  assert.deepEqual(project.track.params.slotPosition, slot(30));
  assert.ok(Math.abs(project.track.plan.lanes[0][0][1] - 20) < 1e-9);
  assert.equal(slotTitle(project.track.params), 'slot 30 from left');
  assert.match(pieceDetail(project.track), /Drawn path · 1 lanes · slot 30 from left/);
  // The cached plan of the centred piece does not answer for the off-centre one.
  const centred = refreshCustomTrack({ params: p, custom: sBend } as CustomTrackItem).plan!;
  assert.notEqual(refreshCustomTrack({ params: { ...p, slotPosition: slot(30) }, custom: sBend } as CustomTrackItem).plan!.lanes[0][0][1], centred.lanes[0][0][1]);
});

test('an off-centre flowing curve cuts to the plate and joins an off-centre straight, not a centred one', () => {
  const engine = createEngine(wasm);
  const plate = { width: 200, depth: 200, margin: 5 };
  const pack = starterPack(1).pieces;
  const straight = structuredClone(pack[0].track);
  straight.params.slotPosition = slot(30);
  const params = { ...structuredClone(pack[0].track.params), kind: 'import' };
  const curve = { params: { ...params, slotPosition: slot(30) }, custom: sBend };
  const centred = { params, custom: sBend };
  const defs = new Map([
    ['s', { name: 'Straight', ...engine.plannerSource({ track: straight, plate, autoFit: false }) }],
    ['f', { name: 'Off-centre bend', ...engine.plannerSource({ track: curve, plate, autoFit: true }) }],
    ['c', { name: 'Centred bend', ...engine.plannerSource({ track: centred, plate, autoFit: true }) }],
  ]);
  const cut = defs.get('f')!;
  assert.equal(cut.warning, '');
  assert.ok(cut.track.params.segments >= 3, 'cut for the plate');
  const layout = () => {
    const l = newLayout();
    for (const k of defs.keys()) l.sources[k] = { name: k, track: defs.get(k)!.track };
    (placeSource as (layout: Layout, defs: Defs, source: string) => Placed)(l, defs as unknown as Defs, 's');
    return l;
  };
  const joined = layout();
  (placeSource as (layout: Layout, defs: Defs, source: string) => Placed)(joined, defs as unknown as Defs, 'f');
  assert.equal(endsOf(joined, defs as unknown as Defs).open.length, 2);
  assert.throws(() => (placeSource as (layout: Layout, defs: Defs, source: string) => Placed)(layout(), defs as unknown as Defs, 'c'), /the slot is 30 mm from the left edge on this piece and 50 mm on the next/);
});
