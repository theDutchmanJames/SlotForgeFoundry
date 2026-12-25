import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { buildTrack, validateTrack } from '../src/track.ts';
import { islandRuns, SPECIAL_PIECES, specialTrackParams } from '../src/special-pieces.ts';
import { shelfSpecialsFor } from '../src/pack-specials.ts';
import { starterPack } from '../src/library-profile.ts';
import { packSpecialTrack } from '../src/pack-specials.ts';
import { jokerInfields, jokerKeep, pitBend, pitCurve, pitOnRoad, pitRoadWidth, pitStations, validateSpecialJunction } from '../src/geometry/special-junction-layout.ts';
import { pitBraidLayout } from '../src/geometry/pit-braids.ts';
import { pitLayout, pitRise } from '../src/geometry/special-junction-paths.ts';
import { readSpecialFields, specialControls, syncSpecialControls } from '../src/special-piece-controls.ts';
import { connectorLayout } from '../src/geometry/connector-layout.ts';
import { assemblyNotes } from '../src/special-print.ts';
import type { SpecialPiece } from '../src/special-pieces.ts';
import type { JunctionPiece } from '../src/geometry/special-junction-paths.ts';

const wasm = await init();
wasm.setup();
type Piece = SpecialPiece & { radius: number; angle: number };
const pack = starterPack(2) as never;
const shelf = (type: string, extra: Record<string, unknown> = {}): Piece => {
  const p = packSpecialTrack(pack, type).params as Piece;
  return { ...p, special: { ...p.special, ...extra } };
};
type Port = { xy: number[]; angle: number; slots: number[][]; edges: number[][]; out?: boolean; branch?: boolean };
type Part = Omit<ReturnType<typeof buildTrack>[number], 'plannerStrip' | 'jointGuides'> & { plannerStrip?: { ports: Port[] }; jointGuides?: { kind: string; point: number[] }[] };
function build(t: { after(fn: () => void): void }, p: Piece, planning = false) {
  const parts = buildTrack(wasm, p as never, undefined, undefined, undefined, { planning }) as unknown as Part[];
  t.after(() => parts.forEach((part) => part.solid.delete()));
  return parts;
}
const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;

test('the shelf: a pit lane in a curve, a pit entry and a pit exit, for analog track', () => {
  const ids = SPECIAL_PIECES.map(([id]) => id);
  for (const id of ['curvedPitLane', 'pitEntry', 'pitExit']) {
    assert.ok(ids.includes(id), id);
    assert.ok(shelfSpecialsFor(2).some(([shelfId]) => shelfId === id), id);
  }
  const curved = shelf('curvedPitLane');
  assert.equal(curved.kind, 'curve');
  assert.equal(curved.special.type, 'pit');
  assert.ok(!curved.special.irSensor, 'an analog pit has no receivers');
  assert.equal(shelf('pitEntry').special.pitEnds, 'entry');
  assert.equal(shelf('pitExit').special.pitEnds, 'exit');
  assert.equal(specialTrackParams('pitEntry', shelf('pit') as never).kind, 'straight');
});

test('a pit entry: the pit lane runs out of the far end at its offset, as a one-lane road beside the main road', (t) => {
  const p = shelf('pitEntry');
  const geometry = pitLayout(p as unknown as JunctionPiece);
  const pitLane = geometry.lanePaths[p.lanes];
  const outer = (p.lanes - 1) * p.laneSpacing / 2;
  assert.ok(near(pitLane.at(-1)![0], p.length / 2), 'it reaches the far end');
  assert.ok(near(pitLane.at(-1)![1], outer + p.special.pitOffset!), 'at its full offset');
  assert.equal(geometry.forks.length, 1);
  // The pit lane's own road is as wide as the main road's margin either side of its slot.
  assert.equal(pitRoadWidth(p as unknown as JunctionPiece, 1), 2 * (p.width / 2 - outer));
  const parts = build(t, p, true);
  assert.ok(parts.some((part) => part.role === 'turnout'), 'it has its flipper');
  const road = parts.find((part) => part.role === 'road')!;
  const box = road.solid.boundingBox();
  assert.ok(near(box.max[1], p.width / 2 + p.special.pitOffset!), 'the plate carries the pit lane to the end');
  // Joints at the far end: the main road's, about its own centre, and the pit lane's.
  const far = (road.jointGuides ?? []).filter((g) => near(g.point[0], p.length / 2, 0.5));
  assert.ok(far.some((g) => Math.abs(g.point[1]) < p.width / 2), 'a joint in the main road');
  assert.ok(far.some((g) => g.point[1] > p.width / 2), 'a joint in the pit lane\'s road');
  // In the Track Planner: the main road's end with its own lanes, and the pit lane's end beside it.
  const ports = road.plannerStrip!.ports;
  assert.equal(ports.length, 3);
  assert.deepEqual(ports[1].slots.map((s) => Math.round(s![1])), [-outer, outer].map(Math.round));
  assert.ok(near(ports[1].xy[1], 0), 'the main end is centred on the main road');
  const branch = ports[2];
  assert.equal(branch.branch, true);
  assert.equal(branch.out, true);
  assert.equal(branch.slots.length, 1);
  assert.ok(near(branch.slots[0][1], outer + p.special.pitOffset!));
  assert.ok(near(Math.min(...branch.edges.map((e) => e[1])), p.width / 2), 'it starts at the main road\'s edge');
});

test('a pit entry\'s island braids run on out of the far end, fed only at the flipper end', () => {
  const p = shelf('pitEntry') as unknown as JunctionPiece;
  const both = shelf('pit') as unknown as JunctionPiece;
  const islands = (q: JunctionPiece) => pitBraidLayout(q, pitLayout(q)).conductors.filter((c) => c.route.endsWith('island'));
  for (const strip of islands(p)) assert.ok(strip.points.at(-1)![0] >= p.length / 2, strip.route + ' reaches the end');
  for (const strip of islands(both)) assert.ok(strip.points.at(-1)![0] < both.length / 2 - 20, strip.route + ' stops before the merge');
  const feeds = (q: JunctionPiece) => pitBraidLayout(q, pitLayout(q)).jumpers.length;
  assert.equal(feeds(p) * 2, feeds(both), 'one feed per strip instead of two');
  const runs = islandRuns(p as unknown as SpecialPiece)!;
  assert.equal(runs.before, null, 'no join to stop before');
  assert.equal(runs.exit, false);
});

test('a pit exit: the entry turned end for end, with its open end at the start and no flipper', (t) => {
  const p = shelf('pitExit');
  const road = pitOnRoad(p as unknown as JunctionPiece);
  assert.equal(road.exit, true);
  assert.equal(road.geometry.forks.length, 0, 'no flipper');
  const pitLane = road.lanePaths[p.lanes];
  const outer = (p.lanes - 1) * p.laneSpacing / 2;
  assert.ok(pitLane[0][0] < pitLane.at(-1)![0], 'the pit lane runs the way the cars do');
  assert.ok(near(pitLane[0][0], -p.length / 2) && near(pitLane[0][1], outer + p.special.pitOffset!), 'it comes in open at the start');
  assert.ok(near(pitLane.at(-1)![1], outer), 'and joins the outer lane');
  const parts = build(t, { ...p, segments: 2 }, true);
  assert.ok(!parts.some((part) => part.role === 'turnout' || part.role === 'motorMount'), 'nothing for a flipper');
  const roads = parts.filter((part) => part.role === 'road');
  const first = roads[0].plannerStrip!.ports;
  const branch = first.find((port) => port.branch)!;
  assert.equal(branch.out, false);
  assert.ok(near(branch.xy[0], -p.length / 2) && near(branch.slots[0][1], outer + p.special.pitOffset!));
  assert.equal(first[0].slots.length, p.lanes, 'the main end has the main lanes only');
  assert.ok(roads.at(-1)!.plannerStrip!.ports.every((port) => !port.branch), 'the far end is the main road alone');
  // Its one braid setting is where the strips stop before the slots join.
  const runs = islandRuns(p as unknown as SpecialPiece)!;
  assert.equal(runs.exit, true);
  const panel = specialControls(p as never);
  assert.match(panel, /Braid end before the slots join/);
  assert.doesNotMatch(panel, /Braid start after the flipper/);
  assert.match(panel, /data-pit-flipper hidden/);
  assert.match(assemblyNotes(p as never), /no flipper/);
});

test('a pit entry and exit on a curve, outside and inside', (t) => {
  for (const [ends, side] of [['entry', 'left'], ['exit', 'left'], ['entry', 'right'], ['exit', 'right']]) {
    const p = shelf('curvedPitLane', { pitEnds: ends, side });
    const parts = build(t, p, true);
    for (const part of parts) assert.ok(part.solid.volume() > 0, part.id);
    const road = pitOnRoad(p as unknown as JunctionPiece);
    const sign = side === 'left' ? 1 : -1;
    const want = p.radius + sign * ((p.lanes - 1) * p.laneSpacing / 2 + p.special.pitOffset!);
    const open = ends === 'entry' ? road.lanePaths[p.lanes].at(-1)! : road.lanePaths[p.lanes][0];
    assert.ok(near(Math.hypot(open[0], open[1] + p.radius), want, 0.05), ends + ' ' + side + ': the open pit lane on its radius');
    const ports = parts.find((part) => part.role === 'road')!.plannerStrip!.ports;
    const branch = ports.find((port) => port.branch)!;
    assert.ok(near(Math.hypot(branch.slots[0][0], branch.slots[0][1] + p.radius), want, 0.05));
  }
  const panel = specialControls(shelf('curvedPitLane') as never);
  assert.match(panel, />Outside</);
  assert.match(panel, />Inside</);
  assert.match(specialControls(shelf('pit') as never), />Left lane</);
});

test('a pit entry or exit refuses what it cannot have', () => {
  const check = (p: Piece) => () => validateSpecialJunction(p as unknown as JunctionPiece);
  const p = shelf('pitEntry');
  const need = pitRoadWidth(p as unknown as JunctionPiece, 1);
  assert.throws(check({ ...p, special: { ...p.special, pitOffset: need - 10 } }), new RegExp('Pit lane offset to at least ' + need + ' mm'));
  assert.throws(check({ ...p, special: { ...p.special, pitWhiteLine: true } }), /divider stripe is not available on a pit entry/);
  assert.throws(check({ ...p, special: { ...p.special, pitGrid: { position: 0.5 } } as never }), /pit grid marker is not available on a pit entry/);
  const joker = shelf('joker');
  assert.throws(check({ ...joker, special: { ...joker.special, pitEnds: 'exit' } }), /joker lane rejoins the road at both ends/);
  assert.throws(check({ ...p, special: { ...p.special, pitEnds: 'middle' } }), /rejoins at both ends, or only at its entry or its exit/);
  // An exit has no flipper, so a motor that would not fit there is no matter.
  const exit = shelf('pitExit', { motorMount: true, motorWidth: 500 });
  assert.doesNotThrow(check(exit));
});

test('review fixes: the Joints panel, the braid labels, a narrow pack and a pit entry in sections', (t) => {
  // The Joints panel lays out the open end as the main road's own end.
  const entry = shelf('pitEntry');
  assert.equal(connectorLayout(entry, null, 'finish').length, entry.width);
  assert.equal(connectorLayout(entry, null, 'start').length, entry.width);
  // The braid labels and the flipper settings follow the Pit ends choice.
  const label = (text: string) => ({ span: { textContent: text } });
  const start = label('Braid start after the flipper'), end = { ...label('Braid end before the slots join'), hidden: false };
  const endInput = { disabled: false, closest: () => ({ ...end, querySelector: () => end.span, set hidden(v: boolean) { end.hidden = v; } }) };
  const groups = [{ hidden: false }, { hidden: false }];
  const hint = { dataset: {} as Record<string, string>, textContent: '' };
  const ends = { value: 'exit', dataset: { pitRoad: '100' } };
  const form = {
    elements: {},
    querySelector: (key: string) => ({
      '[name="spPitEnds"]': ends,
      '[name="spBraidStart"]': { closest: () => ({ querySelector: () => start.span }) },
      '[name="spBraidEnd"]': endInput,
      '[data-pit-ends-hint]': hint,
    } as Record<string, object>)[key],
    querySelectorAll: (key: string) => (key === '[data-pit-flipper]' ? groups : []),
  };
  syncSpecialControls(form as unknown as HTMLFormElement);
  assert.equal(start.span.textContent, 'Braid end before the slots join');
  assert.ok(end.hidden && endInput.disabled, 'no join at the open end');
  assert.ok(groups.every((g) => g.hidden), 'an exit has no flipper');
  assert.match(hint.textContent, /one-lane road 100 mm wide/);
  ends.value = 'both';
  syncSpecialControls(form as unknown as HTMLFormElement);
  assert.equal(start.span.textContent, 'Braid start after the flipper');
  assert.ok(!end.hidden && !endInput.disabled && groups.every((g) => !g.hidden));
  // A pack whose margin is wider than its lane spacing starts its open pit far enough out.
  const wide = packSpecialTrack(starterPack(1) as never, 'pitEntry').params as Piece;
  assert.ok(wide.special.pitOffset! >= pitRoadWidth(wide as unknown as JunctionPiece, 1));
  assert.doesNotThrow(() => validateSpecialJunction(wide as unknown as JunctionPiece));
  // In two sections the pit lane's end and its joint are on the last one.
  const roads = build(t, { ...entry, segments: 2 }, true).filter((part) => part.role === 'road');
  const last = roads.at(-1)!;
  assert.ok(last.plannerStrip!.ports.some((port) => port.branch));
  assert.ok((last.jointGuides ?? []).some((g) => near(g.point[0], entry.length / 2, 0.5) && g.point[1] > entry.width / 2));
  // The two halves of a print section share their ends in the Planner.
  assert.ok(roads.filter((road) => /section 1$/.test(road.name)).every((road) => !road.plannerStrip!.ports.some((port) => port.branch)));
});

test('a pit lane in a curve starts with its motor, so it builds with borders; where no motor fits, from under the baseboard', (t) => {
  const p = shelf('curvedPitLane', {});
  assert.equal(p.special.motorMount, true);
  const parts = build(t, { ...p, borderSide: 'both' } as Piece);
  assert.ok(parts.some((part) => part.role === 'border') && parts.some((part) => part.role === 'motorMount'));
  // A pack whose pit island has no room for the motor.
  const narrow = specialTrackParams('curvedPitLane', { ...shelf('pit'), special: undefined, laneSpacing: 60, width: 160 } as never) as Piece;
  if (!narrow.special.motorMount) assert.equal(narrow.special.driveBelow, true);
  // A curved pit keeps no off-centre slot.
  assert.throws(() => validateTrack({ ...p, slotPosition: { version: 1, edge: 'outer', startMm: 35, endMm: 35 } } as never), /Set Slots on the road to Centred/);
});

test('a pit lane moves out in one gentle bend: a transition setting, its tightest bend, and room for it', (t) => {
  // A new pit bends no tighter than the inside of the pack's tightest corner.
  for (const id of ['pit', 'digitalPit', 'pitEntry', 'pitExit', 'curvedPitLane', 'curvedPit'])
    for (const side of ['left', 'right']) {
      const p = shelf(id, { side });
      assert.equal(p.special.pitShape, 2, id + ' is made smooth, its transition chosen to fit');
      assert.ok(pitOnRoad(p as unknown as JunctionPiece).flat.special.pitTransition! > 0, id);
      assert.ok(pitBend(p as unknown as JunctionPiece) >= 199, id + ' ' + side + ' bends ' + Math.round(pitBend(p as unknown as JunctionPiece)));
      assert.doesNotThrow(() => validateSpecialJunction(p as unknown as JunctionPiece), id);
    }
  // Longer is gentler.
  const p = shelf('pit');
  const at = (T: number) => pitBend({ ...p, length: 3000, special: { ...p.special, pitTransition: T } } as unknown as JunctionPiece);
  assert.ok(at(200) < at(400) && at(400) < at(800));
  const formula = 400 ** 2 / (6.135 * p.special.pitOffset!);
  assert.ok(near(at(400), formula, 0.02 * formula), 'on a straight, T² / 6.135 × offset, to the sampling');
  // A pit saved before the setting keeps its shape.
  const saved = { ...p, length: 600, special: { ...p.special, pitTransition: undefined, pitShape: undefined } };
  assert.ok(near(pitStations(saved as never).bay, 0.355, 1e-12));
  // The panel: the setting, the bend, and the road growing to fit.
  const panel = specialControls(p as never);
  assert.match(panel, /Pit lane transition/);
  assert.match(panel, /tightest bend is \d+ mm in radius/);
  const fields: Record<string, unknown> = { spLength: 400, spPitTransition: 600 };
  const q = { ...p, special: { ...p.special } };
  readSpecialFields(fields, q as never);
  assert.equal(q.special.pitTransition, 600);
  assert.ok((fields.length as number) >= 2 * 600 / 0.83, 'the pit grows to fit');
  const curve = shelf('curvedPitLane');
  const curveFields: Record<string, unknown> = { spRadius: curve.radius, spAngle: 30, spPitTransition: 600 };
  readSpecialFields(curveFields, { ...curve, special: { ...curve.special } } as never);
  assert.ok((curveFields.angle as number) > 30, 'a curve sweeps further');
  // What cannot fit is refused in plain words.
  assert.throws(() => validateSpecialJunction({ ...p, length: 600, special: { ...p.special, pitTransition: 600 } } as unknown as JunctionPiece), /transition of 600 mm needs a pit at least/);
  assert.throws(() => validateSpecialJunction({ ...p, special: { ...p.special, pitTransition: 1 } } as unknown as JunctionPiece), /Pit lane transition must be between 40 and 5000 mm/);
  // It builds, gentle, as an exit on the inside of a curve.
  const exit = shelf('curvedPitLane', { pitEnds: 'exit', side: 'right' });
  for (const part of build(t, exit)) assert.ok(part.solid.volume() > 0, part.id);
});

test('the pit lane settles into its run without a kink, and leaves its lane as a turnout branch does', () => {
  const p = pitOnRoad(shelf('pit') as unknown as JunctionPiece).flat as unknown as Piece;
  const O = p.special.pitOffset!, T = p.special.pitTransition!;
  const rise = pitRise({ ...p, special: { ...p.special } } as never);
  const { approach, bay } = pitStations(p as never);
  const h = 1e-4;
  // Curvature times T² / offset, along the transition.
  const bend = (t: number) => ((rise(t + h) - 2 * rise(t) + rise(t - h)) / (h * h)) * (T / p.length) ** 2 / O;
  assert.ok(near(bend(approach + 3 * h), 6, 0.05), 'it leaves its lane on a turnout\'s curve');
  assert.ok(Math.abs(bend(bay - 3 * h)) < 0.05, 'and its bend fades to nothing where it reaches its offset');
  // It never runs past its offset.
  for (let i = 0; i <= 200; i++) assert.ok(rise(approach + ((bay - approach) * i) / 200) <= O + 1e-9);
  // A pit saved before keeps its old shape.
  const old = pitRise({ ...p, length: 600, special: { ...p.special, pitTransition: undefined, pitShape: undefined } } as never);
  assert.ok(near(old(0.22), O * (((0.22 - 0.085) / 0.27) ** 2 * (3 - 2 * ((0.22 - 0.085) / 0.27))), 1e-9));
});

test('a joker\'s infield is walled all round, closing a hollow road along its edge', (t) => {
  const joker = shelf('joker');
  const road = pitOnRoad(joker as unknown as JunctionPiece);
  const [ring] = jokerInfields(road.flat, road.geometry, jokerKeep(road.geometry, road.electrical));
  const xs = ring.map((q) => q[0]);
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const top = Math.max(...ring.filter((q) => Math.abs(q[0] - mid) < 40).map((q) => q[1]));
  const part = build(t, { ...joker, hollow: true }).find((x) => x.role === 'road')!;
  const slice = part.solid.slice(joker.height / 2);
  const inside = (x: number, y: number) => slice.toPolygons().reduce((n, r) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return n + (c ? 1 : 0);
  }, 0) % 2 === 1;
  assert.ok(inside(mid, top + joker.wall / 2), 'a wall along the infield\'s edge, halfway up');
  slice.delete();
});

test('a pit exit eases in at both ends: no flipper where it joins its lane, so no sudden bend there', () => {
  const p = pitOnRoad(shelf('pitExit') as unknown as JunctionPiece).flat as unknown as Piece;
  const O = p.special.pitOffset!, T = p.special.pitTransition!;
  const rise = pitRise(p as never);
  const { approach, bay } = pitStations(p as never);
  const h = 1e-4;
  const bend = (t: number) => ((rise(t + h) - 2 * rise(t) + rise(t - h)) / (h * h)) * (T / p.length) ** 2 / O;
  assert.ok(Math.abs(bend(approach + 3 * h)) < 0.05, 'where it joins its lane');
  assert.ok(Math.abs(bend(bay - 3 * h)) < 0.05, 'where it reaches its offset');
  // Its tightest bend still follows the setting.
  const formula = T ** 2 / ((10 / Math.sqrt(3)) * O);
  // The formula leaves out the slope at its tightest point, so it is a little under.
  const measured = pitBend(p as unknown as JunctionPiece);
  assert.ok(measured >= formula - 1 && measured < 1.1 * formula, measured + ' against ' + formula);
});

test('on a curve the pit lane keeps turning the way the road does, inside or outside, entry or exit', () => {
  for (const angle of [90, 180])
    for (const pitEnds of ['entry', 'exit', 'both'])
      for (const side of ['left', 'right']) {
        if (pitEnds === 'both' && angle === 90) continue;
        const p = { ...shelf('curvedPitLane', { pitEnds, side }), angle } as Piece;
        const { flattest, least } = pitCurve(p as unknown as JunctionPiece);
        assert.ok(flattest! > 0, angle + '° ' + pitEnds + ' ' + side + ' never turns against the bend: ' + flattest);
        assert.ok(least >= 199, angle + '° ' + pitEnds + ' ' + side + ' bends ' + least);
        assert.doesNotThrow(() => validateSpecialJunction(p as unknown as JunctionPiece));
      }
  // A transition typed in short turns against the bend, and the panel says so.
  const short = shelf('curvedPitLane', { pitEnds: 'exit', side: 'right', pitTransition: 300 });
  assert.ok(pitCurve(short as unknown as JunctionPiece).flattest! < 0);
  assert.match(specialControls(short as never), /turns against the bend/);
  // Empty is chosen to fit, and the placeholder shows what it chose; emptying a typed one goes back to that.
  const auto = shelf('curvedPitLane', { pitEnds: 'exit', side: 'right' });
  const chosen = Math.round(pitOnRoad(auto as unknown as JunctionPiece).flat.special.pitTransition!);
  assert.match(specialControls(auto as never), new RegExp('name="spPitTransition" value="" [^>]*placeholder="' + chosen + '"'));
  const q = { ...short, special: { ...short.special } };
  readSpecialFields({ spPitTransition: '' }, q as never);
  assert.equal(q.special.pitTransition, undefined);
  // A pit saved before keeps its old shape while the field is empty.
  const old = { ...shelf('pit'), length: 600, special: { ...shelf('pit').special, pitShape: undefined } } as Piece;
  assert.ok(near(pitStations(pitOnRoad(old as unknown as JunctionPiece).flat as never).bay, 0.355, 1e-12));
});
test('a chosen transition leaves a pit box, or an open run, where the pit is long enough', () => {
  for (const [id, L, want] of [['pit', 600, 150], ['pit', 1050, 150], ['pitEntry', 600, 60], ['pitExit', 600, 60]] as [string, number, number][]) {
    const p = { ...shelf(id), length: L } as Piece;
    const flat = pitOnRoad(p as unknown as JunctionPiece).flat;
    const { bay } = pitStations(flat as never);
    const left = (id === 'pit' ? 1 - 2 * bay : 1 - bay) * L;
    assert.ok(left >= want - 1, id + ' at ' + L + ' mm keeps ' + Math.round(left) + ' mm');
  }
});
