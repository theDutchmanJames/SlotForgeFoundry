// SlotForge Circuit's track file (.slotforge.json): FreeForm circuits as road,
// pieces with their place for the Track Planner. circuit-contract.test.ts
// checks the same against Circuit itself where its sources are at hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isCircuitFile, readCircuitFile, skippedText } from '../src/circuit-file.ts';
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
  const swap = { id: 'x', name: 'Crossover', parameters: { ...straight.parameters, laneRoutes: [[[0, 40], [1, 120]], [[0, 120], [1, 40]]] } };
  const wall = { id: 'w', name: 'Border', parameters: { type: 'straight-border', lengthMm: 200, widthMm: 50, side: 'outer' } };
  const pieces = piecesOf(file([narrowing, swap, wall], [at('n'), at('x'), at('w'), at('w')]));
  assert.equal(pieces.placements.length, 1);
  close(ends(pieces, 0, 1)[0], [0, -40]);
  close(ends(pieces, 0, 1)[1], [200, -60]);
  assert.equal(skippedText(pieces.skipped), 'Crossover, Border (2)');
  assert.throws(() => readCircuitFile(file([wall], [at('w')])), /None of the pieces.*Border/);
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
