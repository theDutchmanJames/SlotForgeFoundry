import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { buildTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import { createEngine } from '../src/engine.ts';
import { starterPack } from '../src/library-profile.ts';
import { specialTrackParams } from '../src/special-pieces.ts';
import { endsOf, newLayout, placeSource, type Defs, type Layout, type Placed } from '../src/planner-model.ts';
import { slotTitle, type SlotPosition } from '../src/slot-position.ts';

const wasm = await init();
wasm.setup();
const engine = createEngine(wasm);
const plate = { width: 200, depth: 200, margin: 5 };
const slot = (startMm: number) => ({ version: 1, edge: 'outer', startMm, endMm: startMm });
const straightOf = (lanes: number, slotPosition?: SlotPosition) => {
  const track = structuredClone(starterPack(lanes).pieces[0].track);
  if (slotPosition) track.params.slotPosition = slotPosition;
  return track;
};
// The top of whichever road part is under [x, y].
function surface(parts: TrackResult[], x: number, y: number) {
  for (const part of parts.filter((q) => q.role === 'road')) {
    const hit = part.solid.rayCast([x, y, 50], [x, y, -5])[0];
    if (hit) return hit.position[2];
  }
  return undefined;
}
function built(p: TrackParams, fn: (parts: TrackResult[]) => void) {
  const parts = buildTrack(wasm, p);
  try {
    fn(parts);
  } finally {
    parts.forEach((part) => part.solid.delete());
  }
}
const near = (a: number | undefined, b: number) => Math.abs(a! - b) < 1e-3;

test('a diamond crossing carries its slots off-centre on both roads', () => {
  // One lane on a 100 mm road, 30 mm from the left of travel: 20 mm left of
  // the centre on the road along x, and on the road along y (to its left, -x).
  const p = specialTrackParams('diamond', straightOf(1, slot(30)).params);
  assert.deepEqual(p.slotPosition, slot(30));
  assert.equal(slotTitle(p), 'slot 30 from left');
  const floor = p.height - p.slotDepth;
  built(p, (parts) => {
    const end = p.length / 2 - 10;
    for (const x of [-end, end]) {
      assert.ok(near(surface(parts, x, 20), floor), 'slot on the road along x at ' + x);
      assert.ok(near(surface(parts, x, 0), p.height), 'no slot at the centre at ' + x);
    }
    for (const y of [-end, end]) {
      assert.ok(near(surface(parts, -20, y), floor), 'slot on the road along y at ' + y);
      assert.ok(near(surface(parts, 0, y), p.height), 'no slot at the centre at ' + y);
    }
  });
});

test('a pit carries its main slot off-centre, its pit lane branching from it', () => {
  for (const lanes of [1, 2]) {
    const p = specialTrackParams('pit', straightOf(lanes, slot(30)).params);
    assert.deepEqual(p.slotPosition, slot(30), lanes + ' lanes');
    const floor = p.height - p.slotDepth;
    const half = p.width / 2;
    // The main slot nearest the left edge; a second follows a lane spacing on.
    const mains = Array.from({ length: lanes }, (_, i) => half - 30 - i * p.laneSpacing);
    built(p, (parts) => {
      for (const x of [-p.length / 2 + 10, 0, p.length / 2 - 10])
        for (const y of mains) assert.ok(near(surface(parts, x, y), floor), lanes + ' lanes: main slot at ' + [x, y]);
      // The pit lane leaves the slot nearest the pit side (left) and runs
      // the pit offset beyond it along the bays.
      assert.ok(near(surface(parts, 0, mains[0] + p.special!.pitOffset!), floor), lanes + ' lanes: pit lane');
    });
  }
});

test('a diamond and a pit with an off-centre slot cut to the plate and join off-centre straights', () => {
  for (const [type, lanes] of [['diamond', 1], ['pit', 1], ['pit', 2]] as [string, number][]) {
    const straight = straightOf(lanes, slot(30));
    const params = specialTrackParams(type, straight.params);
    const defs = new Map([
      ['s', { name: 's', ...engine.plannerSource({ track: straight, plate, autoFit: false }) }],
      ['x', { name: type, ...engine.plannerSource({ track: { params }, plate, autoFit: true }) }],
      ['c', { name: 'centred', ...engine.plannerSource({ track: straightOf(lanes), plate, autoFit: false }) }],
    ]);
    assert.equal(defs.get('x')!.warning, '', type + ' ' + lanes);
    const layout = newLayout();
    for (const k of defs.keys()) layout.sources[k] = { name: k, track: defs.get(k)!.track };
    (placeSource as (layout: Layout, defs: Defs, source: string) => Placed)(layout, defs as unknown as Defs, 's');
    assert.equal(endsOf(layout, defs as unknown as Defs).joints.size, 0);
    (placeSource as (layout: Layout, defs: Defs, source: string) => Placed)(layout, defs as unknown as Defs, 'x');
    // Joined: the straight's end and the special's mate, slots and connectors alike.
    const { joints } = endsOf(layout, defs as unknown as Defs);
    const straightEnds = [...joints.keys()].filter((key) => layout.nodes.some((n) => n.source === 's' && key.startsWith(n.id)));
    assert.equal(straightEnds.length, 1, type + ' ' + lanes);
    // A centred straight does not join its far end.
    const free = endsOf(layout, defs as unknown as Defs).open.find((e) => layout.nodes.some((n) => n.source === 'x' && e.key.startsWith(n.id)));
    assert.throws(() => placeSource(layout, defs as unknown as Defs, 'c', free!.key), /do not line up/, type);
  }
});
