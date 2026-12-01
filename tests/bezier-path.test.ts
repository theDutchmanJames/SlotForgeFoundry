import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import {
  bezierSegments,
  customTrackPlan,
  flowingLaneReport,
  validateCustomTrack,
  type BezierNode,
  type BezierRecipe,
  type CustomTrackPlan,
  type FlowingRecipe,
} from '../src/custom-track.ts';
import { defaultTrack } from '../src/track.ts';
import { checkProject, newProject } from '../src/project.ts';
import { createEngine } from '../src/engine.ts';
import { starterPack } from '../src/library-profile.ts';
import { endsOf, newLayout, placeSource, type Defs, type Layout, type Placed } from '../src/planner-model.ts';

type FlatPlan = Extract<CustomTrackPlan, { flatCrossing: unknown }>;

const p = { ...defaultTrack(), kind: 'import', lanes: 2, width: 100, laneSpacing: 50 };
const node = (x: number, y: number, angle: number, before: number, after = before): BezierNode => ({ at: [x, y], angle, before, after });
const path = (nodes: BezierNode[], extra = {}): BezierRecipe => ({ shape: 'bezier', version: 1, nodes, ...extra });
const oval = path([node(450, 0, 0, 250), node(900, 250, 90, 140), node(450, 500, 180, 250), node(0, 250, 270, 140)], { closed: true });
const eight = path([node(450, 250, -45, 200), node(850, 250, 90, 200), node(450, 250, 225, 200), node(50, 250, 90, 200)], {
  closed: true,
  crossingMode: 'flat-pieces',
});
const turn = (a: number, b: number) => {
  const d = b - a;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
};
const facets = (line: number[][]) => line.slice(1).map((q, i) => Math.atan2(q[1] - line[i][1], q[0] - line[i][0]));

test('a Bezier path of one curve is the flowing curve with the same handles', () => {
  const flowing = { shape: 'flowing', version: 1, controlPoints: [[0, 0], [150, 0], [250, 200], [400, 200]] } as FlowingRecipe;
  const bezier = path([node(0, 0, 0, 1, 150), node(400, 200, 0, 150, 1)]);
  assert.deepEqual(bezierSegments(bezier), [flowing.controlPoints]);
  assert.deepEqual(customTrackPlan(bezier, p), customTrackPlan(flowing, p));
});

test('a Bezier path is smooth through its points: its lanes never turn more than one facet does', () => {
  const s = path([node(0, 0, 0, 100), node(300, 150, 30, 150, 120), node(600, 150, 0, 100)]);
  const plan = customTrackPlan(s, p);
  for (const lane of plan.lanes) {
    const a = facets(lane);
    for (let i = 1; i < a.length; i++) assert.ok(turn(a[i - 1], a[i]) < 0.05, 'facet ' + i);
  }
  // It ends square to the directions of its first and last points.
  for (const lane of plan.lanes) {
    const a = facets(lane);
    assert.ok(turn(a[0], 0) < 1e-9 && turn(a.at(-1)!, 0) < 1e-9);
  }
});

test('a closed Bezier loop closes on itself, in two halves that meet square', () => {
  const plan = customTrackPlan(oval, p) as FlatPlan;
  const { sections, crossings } = plan.flatCrossing;
  assert.equal(crossings.length, 0);
  assert.equal(sections.length, 2);
  for (const [i, s] of sections.entries()) {
    const next = sections[(i + 1) % 2];
    for (const side of [0, 1]) {
      const end = s.sides[side],
        start = next.sides[side];
      assert.ok(Math.hypot(end.at(-1)![0] - start[0][0], end.at(-1)![1] - start[0][1]) < 1e-9);
      assert.ok(turn(facets(end).at(-1)!, facets(start)[0]) < 1e-9, 'seam ' + i);
    }
  }
  // Its lanes come back to where they start.
  for (const lane of plan.lanes) assert.ok(Math.hypot(lane[0][0] - lane.at(-1)![0], lane[0][1] - lane.at(-1)![1]) < 1e-9);
  // The tightest lane radius is reported, the inside lane the tighter.
  const [outer, inner] = flowingLaneReport(oval, p, plan).map((r) => r.minRadius);
  assert.ok(inner! < outer! && Math.abs(outer! - inner! - 50) < 1);
});

test('a Bezier path that crosses itself asks for flat pieces on supports', () => {
  assert.throws(() => customTrackPlan({ ...eight, crossingMode: undefined }, p), /Flat pieces on supports/);
  const plan = customTrackPlan(eight, p) as FlatPlan;
  assert.equal(plan.flatCrossing.crossings.length, 1);
  assert.ok(plan.flatCrossing.sections.length >= 2);
});

test('a Bezier path says what is wrong with it', () => {
  assert.throws(() => validateCustomTrack(path([node(0, 0, 0, 50)])), /2–96 points/);
  assert.throws(() => validateCustomTrack(path([node(0, 0, 0, 50), node(100, 0, 0, 0.5)])), /handles of at least 1 mm/);
  assert.throws(() => validateCustomTrack(path([node(0, 0, 0, 50), { ...node(100, 0, 0, 50), corner: true } as BezierNode])), /2–96 points/);
  assert.throws(() => validateCustomTrack(path(Array.from({ length: 97 }, (_, i) => node(i * 10, 0, 0, 5)))), /2–96 points/);
  assert.throws(() => validateCustomTrack(path([node(0, 0, 0, 50), node(0.5, 0, 0, 50)])), /Points 1 and 2 need to be at least 1 mm apart/);
  assert.throws(() => validateCustomTrack(path([node(0, 0, 0, 50), node(100, 0, 0, 50), node(0, 0.5, 0, 50)], { closed: true })), /Points 3 and 1/);
  assert.throws(() => validateCustomTrack(path([node(0, 0, 0, 50), node(100, 0, 0, 50)], { radius: 40 })), /no waypoints/);
  // Too tight a bend for the road: it says where to drag.
  assert.throws(
    () => customTrackPlan(path([node(0, 0, 0, 20), node(0, 60, 180, 20)]), p),
    /folds.*Drag the handles further out or move the points apart/,
  );
  // A road that runs back over itself.
  assert.throws(
    () => customTrackPlan(path([node(0, 0, 0, 100), node(400, 0, 90, 100), node(250, 30, 270, 100)]), p),
    /overlaps itself|folds/,
  );
});

test('a project keeps its Bezier path', () => {
  const project = checkProject({ ...newProject(), track: { ...newProject().track, params: p, custom: oval } });
  assert.deepEqual(project.track.custom, oval);
  assert.equal(project.track.plan.flatCrossing.sections.length, 2);
  assert.throws(() => checkProject({ ...newProject(), track: { ...newProject().track, params: p, custom: { ...oval, nodes: [] } } }), /2–96 points/);
});

test('a whole drawn Bezier loop cuts to the print plate and closes in the planner', async () => {
  const wasm = await init();
  wasm.setup();
  const engine = createEngine(wasm);
  const plate = { width: 200, depth: 200, margin: 5 };
  const params = { ...structuredClone(starterPack(2).pieces[0].track.params), width: 100, lanes: 2, laneSpacing: 50, kind: 'import', segments: 1, borderSegments: 1 };
  const def = { name: 'Oval', ...engine.plannerSource({ track: { params, custom: oval }, plate, autoFit: true }) };
  assert.equal(def.warning, '');
  assert.ok(def.meshes.filter((m) => m.role === 'road').length >= 10);
  const layout = newLayout();
  layout.sources.s1 = { name: 'Oval', track: def.track };
  const defs = new Map([['s1', def]]) as unknown as Defs;
  (placeSource as (layout: Layout, defs: Defs, source: string) => Placed)(layout, defs, 's1');
  assert.equal(layout.nodes.length, def.sections.length);
  assert.equal(endsOf(layout, defs).open.length, 0);
});

test('editing a Bezier path: an oval as roomy as asked, and points added, inserted, turned and removed', async () => {
  const { addBezierPoint, bezierOval, handlePoint, insertBezierPoint, moveBezierHandle, removeBezierPoint } = await import('../src/bezier-path.ts');
  // The oval's centre line is nowhere tighter than the radius asked for, and not much roomier.
  for (const radius of [150, 300]) {
    const o = bezierOval(radius);
    validateCustomTrack(o);
    const [report] = flowingLaneReport(o, { ...p, lanes: 1, width: 60, laneSpacing: 25 });
    assert.ok(report.minRadius! >= radius && report.minRadius! < radius * 1.1, String(report.minRadius));
  }
  // A point between two runs from the one before towards the one after.
  const s = path([node(0, 0, 0, 50), node(400, 0, 0, 50)]);
  assert.equal(addBezierPoint(s, 0, [200, 100]), 1);
  // Its handles reach a third of the way to each: both points are 223.607 mm away.
  assert.deepEqual(s.nodes[1], { at: [200, 100], angle: 0, before: 74.536, after: 74.536 });
  assert.deepEqual(handlePoint(s.nodes[1], 'before'), [125.464, 100]);
  // At the end of an open path it runs on from the last point.
  assert.equal(addBezierPoint(s, 2, [400, 300]), 3);
  assert.equal(s.nodes[3].angle, 90);
  // On top of a point, nothing is added.
  assert.equal(addBezierPoint(s, 3, [400, 300.5]), 3);
  assert.equal(s.nodes.length, 4);
  // Inserting halfway keeps the curve where it was.
  const before = customTrackPlan(oval, p).lanes[0];
  const split = structuredClone(oval);
  assert.equal(insertBezierPoint(split, 1), 2);
  assert.equal(split.nodes.length, 5);
  const after = customTrackPlan(split, p).lanes[0];
  const off = (q: number[], line: number[][]) => Math.min(...line.slice(1).map((b, i) => {
    const a = line[i], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
  }));
  assert.ok(Math.max(...after.map((q) => off(q, before))) < 0.1);
  // After the last point of an open path, it goes on straight ahead.
  const open = path([node(0, 0, 0, 50), node(100, 0, 90, 50)]);
  insertBezierPoint(open, 1);
  assert.deepEqual(open.nodes[2].at, [100, 200]);
  // A dragged handle turns its point; the other handle keeps its length.
  const turned = node(0, 0, 0, 30, 60);
  moveBezierHandle(turned, 'before', [0, 40]);
  assert.deepEqual(turned, { at: [0, 0], angle: -90, before: 40, after: 60 });
  moveBezierHandle(turned, 'after', [0.5, 0]);
  assert.equal(turned.angle, -90);
  // At least two points stay.
  const two = path([node(0, 0, 0, 50), node(100, 0, 0, 50)]);
  assert.equal(removeBezierPoint(two, 1), 1);
  assert.equal(two.nodes.length, 2);
  assert.equal(removeBezierPoint(split, 4), 3);
  assert.equal(split.nodes.length, 4);
});

test('a Bezier path of 96 points, a whole track, builds within the preview', () => {
  // A wavy ring of 96 points, nearly 2 m across, each point on its line.
  const nodes = Array.from({ length: 96 }, (_, i) => {
    const a = (i / 96) * 2 * Math.PI,
      r = 900 + 60 * Math.sin(6 * a),
      dr = 360 * Math.cos(6 * a);
    const dx = dr * Math.cos(a) - r * Math.sin(a),
      dy = dr * Math.sin(a) + r * Math.cos(a);
    const handle = (Math.hypot(dx, dy) * (2 * Math.PI)) / 96 / 3;
    return node(r * Math.cos(a), r * Math.sin(a), (Math.atan2(dy, dx) * 180) / Math.PI, handle);
  });
  const ring = path(nodes, { closed: true });
  const started = performance.now();
  const plan = customTrackPlan(ring, p) as FlatPlan;
  assert.ok(performance.now() - started < 2000);
  assert.equal(plan.flatCrossing.sections.length, 2);
  // Each of its curves is cut no finer than its bends need (a single flowing
  // curve takes at least sixteen steps), so a busier track still fits the
  // preview's 1800 stations.
  for (const lane of plan.lanes) assert.ok(lane.length >= 96 * 4 && lane.length < 96 * 8, String(lane.length));
});
