// SlotForge Circuit's track file (.slotforge.json): FreeForm circuits as road,
// pieces with their place for the Track Planner. circuit-contract.test.ts
// checks the same against Circuit itself where its sources are at hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isCircuitFile, readCircuitFile, skippedText } from '../src/circuit-file.ts';
import { borderEndProfile } from '../src/geometry/border-ends.ts';
import { customTrackPlan } from '../src/custom-track.ts';
import { inspectFlatImport } from '../src/drawings/flat-import.ts';
import { laneOffsetAt } from '../src/lane-adjustment.ts';
import { xyOf } from '../src/planner-model.ts';
import { checkProject, newProject } from '../src/project.ts';
import { buildTrack, defaultTrack, nativePath } from '../src/track.ts';
import Module from 'manifold-3d';

const routed = { laneCount: 2, laneSpacingMm: 80, slotWidthMm: 3, slotDepthMm: 6, conductor: 'braid', conductorWidthMm: 6, conductorGapMm: 1, recessDepthMm: 0.6, innerClearanceMm: 40, outerClearanceMm: 60 };
// any: definitions and pieces as Circuit writes them, broken ones among them
const file = (definitions: any[], pieces: any[]): any => ({ format: 'slotforge.layout', version: 1, title: 'Test track', definitions, pieces });
const K = 0.5523 * 500;
const node = (x: number, y: number, tx: number, ty: number, more = {}) => ({ p: [x, y], out: [tx * K, ty * K], in: [-tx * K, -ty * K], ...more });
const oval = [node(0, -400, 1, 0), node(700, 0, 0, 1), node(0, 400, -1, 0), node(-700, 0, 0, -1)];
const freeform = (nodes: object[], more = {}) =>
  file([{ id: 'f', name: 'FreeForm', parameters: { type: 'freeform', routed, freeform: { version: 1, closed: true, laneCount: 2, referenceLane: 1, side: 1, nodes, ...more } } }], [{ id: 'p', definitionId: 'f', x: 0, y: 0, angle: 0, flip: false }]);
const wasm = await Module();
wasm.setup();
const profile = { ...defaultTrack(), height: 12 };
function roadOf(data: object, width = 2) {
  const read = readCircuitFile(data);
  assert.ok(read.kind === 'freeform');
  const p = { ...profile, ...read.drawing.inferredWidths };
  const answer = inspectFlatImport(read.drawing, width, p, { road: true, widen: true });
  assert.ok(answer?.flatCrossing, answer?.warning);
  return { read, answer, flat: answer.flatCrossing, p };
}
const gaps = (lanes: number[][][]) => lanes[0].map((q, i) => Math.hypot(q[0] - lanes[1][i][0], q[1] - lanes[1][i][1]));

test('a FreeForm loop becomes road in two halves, wide enough for its lanes', async () => {
  const { answer, flat, read, p } = roadOf(freeform(oval));
  assert.equal(answer.width, 160);
  assert.equal(flat.crossings.length, 0);
  assert.equal(flat.sections.length, 2);
  assert.ok(gaps(read.drawing.lanes).every((g) => Math.abs(g - 80) < 0.01));
  const project = newProject();
  project.track.params = { ...p, kind: 'import', width: 160, lanes: 2, borderSide: 'none', segments: 3, joint: 'clips', jointStart: 'clips', jointEnd: 'clips' };
  project.track.plan = { lanes: read.drawing.lanes, flatCrossing: flat, outlines: flat.sections.flatMap((s) => s.outlines) };
  const { track } = checkProject(JSON.parse(JSON.stringify(project)));
  const parts = buildTrack(wasm, track.params, track.plan);
  const roads = parts.filter((part) => part.role === 'road');
  assert.equal(roads.length, 6);
  for (const road of roads) assert.equal(road.solid.decompose().length, 1);
  for (const part of parts) part.solid.delete();
});

test('an open FreeForm road is one section with two ends to join', () => {
  const { flat, read, p } = roadOf(freeform(oval.slice(0, 3), { closed: false }));
  assert.equal(flat.sections.length, 1);
  const project = newProject();
  project.track.params = { ...p, kind: 'import', width: 160, lanes: 2, borderSide: 'none', segments: 4, joint: 'clips', jointStart: 'clips', jointEnd: 'clips' };
  project.track.plan = { lanes: read.drawing.lanes, flatCrossing: flat, outlines: flat.sections.flatMap((s) => s.outlines) };
  const { track } = checkProject(JSON.parse(JSON.stringify(project)));
  const parts = buildTrack(wasm, track.params, track.plan);
  assert.equal(parts.filter((part) => part.role === 'road').length, 4);
  assert.ok(parts.some((part) => part.role === 'clip'));
  for (const part of parts) part.solid.delete();
});

test('a long FreeForm circuit with many points and eight lanes stays within the limits', () => {
  const n = 60, r = 9000, reach = (4 / 3) * Math.tan(Math.PI / n / 2) * r;
  const nodes = Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n, t = [-Math.sin(a) * reach, Math.cos(a) * reach];
    return { p: [r * Math.cos(a), r * Math.sin(a)], out: t, in: [-t[0], -t[1]] };
  });
  const data = freeform(nodes, { laneCount: 8 });
  data.definitions[0].parameters.routed = { ...routed, laneCount: 8 };
  const { flat } = roadOf(data);
  assert.equal(flat.sections.length, 2);
  assert.ok(flat.sections.every((s) => s.lanes.length === 8));
});

test('a FreeForm loop whose lanes move together keeps them on one road', () => {
  const { answer, flat, read } = roadOf(freeform(oval.map((n, i) => (i === 1 ? { ...n, squeeze: { spacingMm: 50, domain: [0, 1] } } : n))));
  assert.equal(answer.width, 160);
  assert.equal(flat.sections.every((s) => s.lanes.length === 2), true);
  const between = gaps(read.drawing.lanes);
  assert.ok(Math.abs(Math.min(...between) - 50) < 0.1 && Math.abs(Math.max(...between) - 80) < 0.01);
  assert.ok(read.kind === 'freeform' && read.bezier === null);
});

test('a FreeForm loop opens as a Bezier path along the same slots', () => {
  for (const more of [{}, { side: -1 }, { referenceLane: 2 }]) {
    const read = readCircuitFile(freeform(oval, more));
    assert.ok(read.kind === 'freeform' && read.bezier);
    const { recipe, lanes, laneSpacing } = read.bezier;
    // Few enough points to reshape it by hand.
    assert.ok(recipe.nodes.length <= 16, recipe.nodes.length + ' points');
    const plan = customTrackPlan(recipe, { ...profile, kind: 'import', width: 160, lanes, laneSpacing });
    const size = (list: number[][][], i: number) => { const v = list.flat().map((q) => q[i]); return [Math.min(...v), Math.max(...v)]; };
    for (const i of [0, 1]) {
      const [a, b] = size(plan.lanes, i), [c, d] = size(read.drawing.lanes, i);
      assert.ok(Math.abs(b - a - (d - c)) < 0.2, b - a + ' against ' + (d - c));
    }
  }
});

test('a width that was typed is kept, or refused with the least there is', () => {
  const read = readCircuitFile(freeform(oval));
  assert.ok(read.kind === 'freeform');
  const p = { ...profile, ...read.drawing.inferredWidths };
  assert.equal(inspectFlatImport(read.drawing, 130, p, { road: true })?.width, undefined);
  assert.match(inspectFlatImport(read.drawing, 90, p, { road: true })?.warning ?? '', /above 97\.0 mm/);
  // Without asking for road, lanes that never cross are left alone, as before.
  assert.equal(inspectFlatImport(read.drawing, 160, p), null);
});

const straight = { id: 's', name: 'Straight', parameters: { type: 'straight', lengthMm: 200, laneCount: 2, laneSpacingMm: 80, widthMm: 160 } };
const curve = { id: 'c', name: 'Curve', parameters: { type: 'curve', innerRadiusMm: 220, angleDeg: 60, laneCount: 2, laneSpacingMm: 80, widthMm: 160 } };
const at = (definitionId: string, more = {}) => ({ id: definitionId + Math.random(), definitionId, x: 0, y: 0, angle: 0, flip: false, ...more });
function piecesOf(data: object) {
  const read = readCircuitFile(data);
  assert.ok(read.kind === 'pieces');
  return read.pieces;
}
const ends = ({ sources, placements }: ReturnType<typeof piecesOf>, i: number, lane = 0) => {
  const { source, pose } = placements[i], p = sources[source].track.params, path = nativePath(p);
  return [0, 1].map((t) => xyOf(pose, path.point(t, laneOffsetAt(p, lane, t))));
};
const close = (a: readonly number[], b: readonly number[]) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01, a + ' against ' + b);

test('straights and corners lie where Circuit has them, mirrored and turned', () => {
  const pieces = piecesOf(file([straight, curve], [at('s'), at('c', { x: 200, y: 300 }), at('c', { x: 10, y: 20, angle: 90, flip: true })]));
  assert.equal(pieces.sources.length, 2);
  // Circuit's slots at 40 and 120 mm from the top edge, Y downwards.
  close(ends(pieces, 0, 1)[0], [0, -40]);
  close(ends(pieces, 0, 0)[1], [200, -120]);
  // The corner starts where the straight ends.
  close(ends(pieces, 1, 0)[0], [200, -300 + 260]);
  const turn = Math.PI / 3;
  close(ends(pieces, 1, 0)[1], [200 + 260 * Math.sin(turn), -300 + 260 * Math.cos(turn)]);
  // Mirrored, then turned a quarter: its first slot lies at (0, 260) before the turn.
  close(ends(pieces, 2, 0)[0], [10 - 260, -20]);
});

test('off-centre slots keep their place, and what has no match is named', () => {
  const narrowing = { id: 'n', name: 'Narrowing', parameters: { ...straight.parameters, laneRoutes: [[[0, 40], [1, 60]], [[0, 120], [1, 100]]] } };
  const rail = { id: 'x', name: 'Guardrail', parameters: { type: 'scenery', lengthMm: 200, widthMm: 14 } };
  const wall = { id: 'w', name: 'Border', parameters: { type: 'straight-border', lengthMm: 200, widthMm: 50, side: 'outer' } };
  const pieces = piecesOf(file([narrowing, rail, wall], [at('n'), at('x'), at('w', { y: 900 }), at('w', { y: 1900 })]));
  assert.equal(pieces.placements.length, 1);
  close(ends(pieces, 0, 1)[0], [0, -40]);
  close(ends(pieces, 0, 1)[1], [200, -60]);
  // Borders that lie along no road.
  assert.equal(skippedText(pieces.skipped), 'Guardrail, Border (2)');
  assert.throws(() => readCircuitFile(file([wall], [at('w')])), /None of the pieces.*Border/);
});

// The lanes Beardy's layout lost: a crossover as Policar, Ninco and most others sell it.
const crossover = { id: 'x', name: 'Crossover', parameters: { type: 'straight', lengthMm: 358, laneCount: 2, laneSpacingMm: 90, widthMm: 179, laneRoutes: [[[0, 44.5], [1, 134.5]], [[0, 134.5], [1, 44.5]]] } };
const policar = { laneCount: 2, laneSpacingMm: 90, widthMm: 179 };
const long = { id: 'l', name: 'Straight 358', parameters: { type: 'straight', lengthMm: 358, ...policar } };
const short = { id: 'k', name: 'Straight 179', parameters: { type: 'straight', lengthMm: 179, ...policar } };
const r2 = { id: 'r', name: 'R2', parameters: { type: 'curve', innerRadiusMm: 268.5, angleDeg: 45, ...policar } };
const edging = { id: 'b', name: 'Straight border', parameters: { type: 'straight-border', lengthMm: 179, widthMm: 60, side: 'outer' } };
const out = { id: 'e', name: 'End border', parameters: { ...edging.parameters, lengthMm: 90, taper: 'out' } };
const insideR2 = { id: 'i', name: 'R2 inner border', parameters: { type: 'curve-border', innerRadiusMm: 208.5, widthMm: 60, angleDeg: 22.5, side: 'inner' } };
const outsideR2 = { id: 'o', name: 'R2 outer border', parameters: { type: 'curve-border', innerRadiusMm: 447.5, widthMm: 60, angleDeg: 22.5, side: 'outer' } };
const all = [crossover, long, short, r2, edging, out, insideR2, outsideR2];
const paramsOf = ({ sources, placements }: ReturnType<typeof piecesOf>, i: number) => sources[placements[i].source].track.params;

test('a crossover changes the sides of its lanes, on a straight and in a corner', () => {
  const bend = { id: 'y', name: 'Racing curve', parameters: { type: 'curve', innerRadiusMm: 214, angleDeg: 90, laneCount: 2, laneSpacingMm: 78, widthMm: 156, laneRoutes: [[[0, 39], [1, 117]], [[0, 117], [1, 39]]] } };
  const pieces = piecesOf(file([...all, bend], [at('x', { x: 100, y: 200 }), at('l', { x: 458, y: 200 }), at('y', { x: 0, y: 0 })]));
  assert.deepEqual(pieces.skipped, []);
  assert.deepEqual(pieces.notes, []);
  const p = paramsOf(pieces, 0);
  assert.deepEqual([p.special?.type, p.kind, p.length, p.width, p.lanes, p.laneSpacing], ['crossover', 'straight', 358, 179, 2, 90]);
  assert.deepEqual([paramsOf(pieces, 2).special?.type, paramsOf(pieces, 2).kind, paramsOf(pieces, 2).angle], ['crossover', 'curve', 90]);
  for (const i of [0, 2]) {
    const q = paramsOf(pieces, i), offsets = nativePath(q).laneOffsets!;
    assert.ok(Math.abs(offsets(0)[0] - offsets(1)[1]) < 1e-9 && Math.abs(offsets(0)[0] + q.laneSpacing / 2) < 1e-9);
  }
  // It meets the straight behind it, slot on slot.
  const end = [0, 1].map((lane) => xyOf(pieces.placements[0].pose, nativePath(p).point(1, nativePath(p).laneOffsets!(1)[lane])));
  const next = [0, 1].map((lane) => ends(pieces, 1, lane)[0]);
  for (const e of end) assert.ok(next.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) < 0.01));
  // Where it cannot be made there is plain road in its place, never a hole.
  assert.equal(pieces.sources[pieces.placements[0].source].instead?.at(-1)?.track.params.special, undefined);
});

test('a crossover that swaps in part of its road keeps that', () => {
  const part = { ...crossover, parameters: { ...crossover.parameters, laneRoutes: [[[0, 44.5], [0.2, 44.5], [0.8, 134.5], [1, 134.5]], [[0, 134.5], [0.2, 134.5], [0.8, 44.5], [1, 44.5]]] } };
  assert.ok(Math.abs(paramsOf(piecesOf(file([part], [at('x')])), 0).special!.swapLength! - 0.6 * 358) < 0.01);
});

test('two roads that cross, roads side by side and roads with a branch all come in', () => {
  const lane = { widthMm: 76, laneCount: 2, laneSpacingMm: 35 };
  const cross = { id: 'q', name: 'Intersection', parameters: { type: 'track', roads: [{ x: 0, y: 115, angleDeg: 0, ...lane, parts: [[230]] }, { x: 115, y: 0, angleDeg: 90, ...lane, parts: [[230]] }] } };
  const four = { id: 'v', name: 'Lap counter, 4 lanes', parameters: { type: 'track', roads: [{ x: 0, y: 89.5, angleDeg: 0, ...policar, parts: [[179]] }, { x: 0, y: 268.5, angleDeg: 0, ...policar, parts: [[179]] }] } };
  const pit = { id: 'p', name: 'Pit entry', parameters: { type: 'track', roads: [{ x: 0, y: 87.5, angleDeg: 0, widthMm: 175, laneCount: 2, laneSpacingMm: 90, parts: [[300]] }], spurs: [{ road: 0, lane: 1, at: 0.22, end: [300, 220, 0], widthMm: 90 }] } };
  const offCentre = { ...cross, id: 'z', name: 'Crossroads', parameters: { type: 'track', roads: [cross.parameters.roads[0], { ...cross.parameters.roads[1], x: 60 }] } };
  const pieces = piecesOf(file([cross, four, pit, offCentre], [at('q', { x: 1000 }), at('v'), at('p', { x: 3000 }), at('z', { x: 5000 })]));
  assert.equal(skippedText(pieces.skipped), 'Crossroads');
  assert.equal(pieces.placements.length, 4);
  assert.deepEqual([paramsOf(pieces, 0).special?.type, paramsOf(pieces, 0).special?.crossingAngle, paramsOf(pieces, 0).length], ['diamond', 90, 230]);
  assert.ok(Math.hypot(pieces.placements[0].pose.x - 1115, pieces.placements[0].pose.y + 115) < 0.01);
  assert.deepEqual([pieces.placements[1].pose.y, pieces.placements[2].pose.y], [-89.5, -268.5]);
  assert.match(pieces.notes.join(), /“Pit entry” has a branch/);
});

/** Where the border of a side of a placed road runs, on the plan, and how wide it is halfway. */
function borderOf(pieces: ReturnType<typeof piecesOf>, i: number, side: 'outer' | 'inner') {
  const p = paramsOf(pieces, i), path = nativePath(p), profile = borderEndProfile(path, p as never, side), sign = side === 'outer' ? 1 : -1;
  const point = (t: number, more = 0) => xyOf(pieces.placements[i].pose, path.point(t, sign * (p.width / 2 + more)));
  return { from: point(profile.start), to: point(profile.finish), far: point((profile.start + profile.finish) / 2, 60), width: profile.widthAt((profile.start + profile.finish) / 2), ends: p.borderEnds?.[side] };
}

test('borders come in on the pieces they lie along, only where they are', () => {
  // A straight with borders below its first half, one with none, and one whose border tapers away.
  const pieces = piecesOf(file(all, [
    at('l'), at('b', { y: 179 }),
    at('l', { x: 358 }),
    at('l', { x: 716 }), at('b', { x: 716, y: 179 }), at('e', { x: 895, y: 179 }),
    // Above the road: the border turned over, as Circuit lays it there.
    at('k', { x: 1074 }), at('b', { x: 1074, flip: true }),
  ]));
  assert.deepEqual(pieces.skipped, []);
  assert.equal(pieces.placements.length, 4);
  assert.deepEqual([0, 1, 2, 3].map((i) => paramsOf(pieces, i).borderSide), ['inner', 'none', 'inner', 'outer']);
  const first = borderOf(pieces, 0, 'inner');
  close(first.from, [0, -179]);
  close(first.to, [179, -179]);
  close(first.far, [89.5, -239]);
  assert.equal(first.width, 60);
  assert.equal(first.ends?.finish?.shape, 'square');
  assert.equal(first.ends?.start, undefined);
  const tapered = borderOf(pieces, 2, 'inner');
  close(tapered.to, [716 + 179 + 90, -179]);
  assert.deepEqual([tapered.ends?.finish?.shape, tapered.ends?.finish?.length], ['rounded', 'long']);
  const above = borderOf(pieces, 3, 'outer');
  assert.equal(above.ends, undefined);
  close(above.far, [1074 + 89.5, 60]);
  // The layout knows them as its own borders, to change on the Borders tab.
  assert.deepEqual(pieces.sources[pieces.placements[0].source].borders, { width: 60, middle: 60, stop: 'square' });
});

test('borders follow corners, mirrored and turned, two short ones as one', () => {
  for (const turned of [{}, { flip: true }, { angle: 90 }, { angle: 200, flip: true }]) {
    const spin = 'flip' in turned ? -1 : 1, start = ('angle' in turned ? turned.angle! : 0);
    const next = { ...turned, angle: start + spin * 22.5 };
    const pieces = piecesOf(file(all, [at('r', turned), at('i', turned), at('i', next), at('o', next)]));
    assert.deepEqual(pieces.skipped, []);
    const p = paramsOf(pieces, 0);
    assert.equal(p.borderSide, 'both');
    assert.equal(p.borderEnds?.inner, undefined);
    assert.ok(Math.abs(p.borderEnds!.outer!.start!.at - 0.5) < 1e-6 && p.borderEnds!.outer!.finish === undefined);
    assert.deepEqual([p.borderEntry, p.borderApex, p.borderExit], [60, 60, 60]);
  }
});

test('one long border serves several roads, a crossover too, and borders of another level stay off', () => {
  const long2 = { ...edging, id: 'g', parameters: { ...edging.parameters, lengthMm: 500 } };
  const pieces = piecesOf(file([...all, long2], [at('x'), at('k', { x: 358 }), at('g', { y: 179 })]));
  assert.deepEqual([0, 1].map((i) => paramsOf(pieces, i).borderSide), ['inner', 'inner']);
  assert.equal(paramsOf(pieces, 0).special?.type, 'crossover');
  assert.equal(paramsOf(pieces, 0).borderEnds, undefined);
  close(borderOf(pieces, 1, 'inner').to, [500, -179]);
  const high = { elevation: { startMm: 80, endMm: 80 } };
  const raised = piecesOf(file(all, [at('k'), at('k', { y: 179 + 60, ...high }), at('b', { y: 179, ...high })]));
  assert.equal(paramsOf(raised, 0).borderSide, 'none');
  assert.equal(paramsOf(raised, 1).borderSide, 'outer');
});

test('a road of several bends becomes one piece for each', () => {
  const road = { x: 0, y: 80, angleDeg: 0, widthMm: 160, laneCount: 2, laneSpacingMm: 80, parts: [[100], [300, 45], [300, -45]] };
  const pieces = piecesOf(file([{ id: 't', name: 'S-bend', parameters: { type: 'track', roads: [road] } }], [at('t')]));
  assert.equal(pieces.placements.length, 3);
  // Slot 0 of a bend to the left is its outer one, on the right as on the others.
  const right = [0, 1, 2].map((i) => [0, 1].map((lane) => ends(pieces, i, lane)));
  const joined = (a: readonly number[]) => (b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
  for (const i of [0, 1]) for (const lane of [0, 1]) assert.ok(right[i + 1].some((l) => joined(right[i][lane][1])(l[0])));
});

test('heights become lifts on straights, and lie flat where a corner climbs', () => {
  const up = { elevation: { startMm: 0, endMm: 20 } }, high = { elevation: { startMm: 20, endMm: 20 } };
  const ramp = piecesOf(file([straight, curve], [at('s', up), at('c', high)]));
  assert.deepEqual(ramp.placements.map((p) => p.h), [[0, 20], [20, 20]]);
  assert.deepEqual(ramp.notes, []);
  const banked = piecesOf(file([curve], [at('c', up)]));
  assert.deepEqual(banked.placements[0].h, [0, 0]);
  assert.match(banked.notes.join(), /climbs in a bend/);
});

test('other files and broken ones are refused in words', () => {
  assert.equal(isCircuitFile({ format: 'slotforge-layout' }), false);
  assert.equal(isCircuitFile(null), false);
  assert.throws(() => readCircuitFile({ format: 'slotforge.layout', version: 9 }), /another version of Circuit/);
  assert.throws(() => readCircuitFile(file([], [])), /no track in it/);
  assert.throws(() => readCircuitFile(file([straight], [at('missing')])), /invalid piece/);
  assert.throws(() => readCircuitFile(file([{ ...straight, parameters: { ...straight.parameters, lengthMm: 1e9 } }], [at('s')])), /invalid piece/);
  assert.throws(() => readCircuitFile(freeform([oval[0]])), /fewer than two points/);
  assert.throws(() => readCircuitFile(freeform([oval[0], { p: ['x', 0], in: [0, 0], out: [0, 0] }])), /invalid piece/);
});
