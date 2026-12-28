import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { OFFROAD_DEFAULTS, OFFROAD_TYPES, isHill, offroadStart } from '../src/geometry/offroad.ts';
import { offroadGround } from '../src/geometry/offroad-surface.ts';
import { offroadPlace, offroadSite } from '../src/geometry/offroad-site.ts';
import { offroadNotes } from '../src/geometry/offroad-parts.ts';
import { roadHoleDepth } from '../src/geometry/offroad-pins.ts';
import { buildOffroadPads, buildOffroadTestStrip, testStripHeights } from '../src/geometry/offroad-loose.ts';
import { SolidWorkshop } from '../src/geometry/solids.ts';
import { buildTestJoint, buildTrack, chooseSegmentation, defaultTrack, validateTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const types = Object.entries(OFFROAD_TYPES).flatMap(([k, list]) => list.map(([t]) => [k, t] as const)).filter(([k, t]) => k !== 'none' && !isHill(offroadStart(k, t)));
const STRAIGHT = { kind: 'straight', length: 200 }, CORNER = { kind: 'curve', radius: 220, angle: 45 };
const piece = (more: object): TrackParams => ({ ...defaultTrack(), ...STRAIGHT, ...more });
const surface = (kind: string, type: string, more: object = {}) => piece({ ...offroadStart(kind, type), ...more });

/** Builds a piece, hands it to `look` and cleans up. */
function built(p: TrackParams, look: (parts: TrackResult[], work: SolidWorkshop) => void) {
  const work = new SolidWorkshop(wasm);
  try {
    const parts = buildTrack(wasm, p);
    for (const part of parts) work.own(part.solid);
    look(parts, work);
  } finally { work.close(); }
}
const pick = (parts: TrackResult[], start: string) => parts.filter((q) => q.id.startsWith(start));
/** The holes in a flat face: hollows of their own, that open nowhere else. */
function sockets(work: SolidWorkshop, solid: Manifold, low: number, high: number, face: number) {
  const plan = work.own(solid.project()), hollow = work.own(work.prism(plan, low, high).subtract(solid));
  return hollow.decompose().map((x) => work.own(x)).filter((x) => {
    const { min, max } = x.boundingBox();
    return Math.abs((face > 0 ? max : min)[2] - (face > 0 ? high : low)) < 1e-3 && max[0] - min[0] < 6 && max[1] - min[1] < 6 && x.volume() > 3;
  });
}
function check(p: TrackParams, name: string) {
  built(p, (parts, work) => {
    const roads = parts.filter((q) => q.role === 'road'), off = parts.filter((q) => q.role === 'offroad'), pads = pick(off, 'offroad-pad'), banks = pick(off, 'offroad-bank');
    assert.ok(pads.length >= (p.segments ?? 1), name);
    assert.equal(new Set(parts.map((q) => q.id)).size, parts.length);
    for (const q of parts) { assert.equal(q.solid.status(), 'NoError', name + q.id); assert.ok(q.solid.volume() > 0); }
    for (const q of [...pads, ...banks]) {
      assert.equal(q.solid.decompose().map((x) => work.own(x)).length, 1, `${name}: ${q.id} is one solid`);
      assert.equal(q.solid.genus(), 0, `${name}: nothing goes through ${q.id}`);
      for (const road of roads) assert.ok(work.and(road.solid, q.solid).volume() < 1e-2, `${name}: ${q.id} overlaps ${road.id}`);
    }
    for (let i = 0; i < pads.length; i++) for (const q of [...pads.slice(i + 1), ...banks]) assert.ok(work.and(pads[i].solid, q.solid).volume() < 1e-3, `${name}: ${pads[i].id} overlaps ${q.id}`);
    for (const q of pads) assert.ok(Math.abs(q.solid.boundingBox().min[2] - p.height) < 1e-4);
    for (const q of banks) assert.ok(Math.abs(q.solid.boundingBox().min[2]) < 1e-6);
    for (const q of off.filter((x) => x.quantity)) for (const other of parts) if (other !== q) assert.ok(work.and(q.solid, other.solid).volume() < 1e-6, `${name}: ${q.id} lies in ${other.id}`);
    // Every pin has its own closed hole in the road, and one in its pad with enough above it.
    const wanted = pads.reduce((sum, q) => sum + (q.pins ?? 0), 0), pin = parts.find((q) => q.id === 'offroad-pin');
    const holes = roads.flatMap((road) => sockets(work, road.solid, 0, p.height, 1)), depth = roadHoleDepth(p);
    assert.equal(holes.length, wanted, name + ': holes in the road');
    for (const x of holes) assert.ok(Math.abs(x.boundingBox().min[2] - (p.height - depth)) < 1e-3);
    assert.equal(pin?.quantity ?? 0, wanted && wanted + 2, name);
    if (!pin) return;
    const box = pin.solid.boundingBox(), long = box.max[0] - box.min[0];
    for (const pad of pads) {
      assert.equal(pad.note === undefined, (pad.pins ?? 0) > 1);
      if (!pad.pins) continue;
      const own = sockets(work, pad.solid, p.height, p.height + 0.79, -1);
      assert.equal(own.length, pad.pins, `${name}: holes in ${pad.id}`);
      for (const x of own) {
        const { min, max } = x.boundingBox(), mid = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2] as const;
        // Straight up from the hole: first air as deep as it is, then pad for at least 0.75 mm.
        const probe = work.own(wasm.Manifold.cylinder(30, 0.9).translate([mid[0], mid[1], p.height]));
        const solid = work.and(probe, pad.solid), at = solid.boundingBox();
        assert.ok(at.min[2] - p.height >= 1.2 - 1e-3 && long <= depth + at.min[2] - p.height, `${name}: the pin is no longer than its holes`);
        const roof = work.own(wasm.Manifold.cylinder(0.75, 0.9).translate([mid[0], mid[1], at.min[2] + 0.001]));
        assert.ok(work.and(roof, pad.solid).volume() > roof.volume() * 0.999, `${name}: enough above the hole of ${pad.id}`);
      }
    }
  });
}

for (const [half, list] of [types.slice(0, 15), types.slice(15)].entries())
  test('every surface on a hollow straight and a solid corner, part ' + (half + 1), () => {
    for (const [k, t] of list) {
      check(surface(k, t, { offroadBanks: 'both' }), t + ' on a straight');
      check(surface(k, t, { ...CORNER, hollow: false }), t + ' in a corner');
    }
  });
test('other roads: lanes, segments, a patch, a strip, a squeeze, joints and ribs', () => {
  const clips = { joint: 'clips' };
  for (const [name, more] of Object.entries({
    'one lane': { lanes: 1, width: 80 },
    'four lanes': { ...CORNER, radius: 400, lanes: 4, width: 270, offroadBanks: 'both' },
    'two segments with clips': { ...clips, length: 300, segments: 2, offroadBanks: 'both' },
    'a corner in two with tabs': { ...CORNER, joint: 'tabs', segments: 2, offroadBanks: 'both' },
    'a patch over a seam': { segments: 2, offroadRun: 'patch', offroadLength: 80 },
    'a patch at the end': { offroadRun: 'patch', offroadLength: 50, offroadAt: 100 },
    'a strip': { offroadWidth: 'strip', offroadStrip: 14 },
    'one side of one lane': { offroadLanes: '2', offroadWheels: 'outer' },
    'a squeeze': { laneAdjustment: { version: 1, mode: 'squeeze', anchor: 'centre', spacingMm: 45 }, offroadBanks: 'both' },
    'a squeeze that joins two strips': { laneAdjustment: { version: 1, mode: 'squeeze', anchor: 'centre', spacingMm: 40 }, offroadWidth: 'strip', offroadStrip: 16 },
    'braid feeds': { braidFeedSide: 'both', braidFeedStations: [0.25, 0.5, 0.75] },
    'barriers': { tracksideSide: 'both' },
    'borders and barriers': { borderSide: 'both', tracksideSide: 'both', offroadBanks: 'both' },
    'raised braid': { braidStyle: 'raised' },
    'thick pins': { offroadPin: 5, offroadHeight: 8, offroadPinLength: 20 },
    'painted lines with a groove': { whiteLineRoad: 'both', whiteLineGroove: true, hollow: false },
  })) {
    check(surface('dunes', 'flow', more), name);
    if (name !== 'thick pins') check(surface('rocky', 'bed', more), name);
  }
});

test('a plain piece is what it was, whatever its unused off-road settings say', () => {
  for (const shape of [STRAIGHT, { ...CORNER, joint: 'clips', segments: 2 }]) {
    const meshes = [{}, { ...OFFROAD_DEFAULTS, offroadHeight: 9 }].map((more) => {
      const parts = buildTrack(wasm, piece({ ...shape, ...more }));
      return parts.map((q) => { const m = q.solid.getMesh(); q.solid.delete(); return [q.id, Buffer.from(m.vertProperties.buffer.slice(0)).toString('base64'), Buffer.from(m.triVerts.buffer.slice(0)).toString('base64')]; });
    });
    assert.deepEqual(meshes[0], meshes[1]);
  }
});
test('holes everywhere, also without a surface: caps for those nothing stands on', () => {
  built(piece({ offroadHoles: 'grid' }), (parts, work) => {
    const holes = sockets(work, parts[0].solid, 0, 12, 1).length, cap = parts.find((q) => q.id === 'offroad-cap')!;
    assert.ok(holes > 40 && cap.quantity === holes);
    assert.ok(!parts.some((q) => q.id === 'offroad-pin' || q.id.startsWith('offroad-pad')));
    const { min, max } = cap.solid.boundingBox();
    assert.ok(Math.abs(max[0] - min[0] - roadHoleDepth(piece({}))) < 0.06 && Math.abs(min[2]) < 1e-6);
  });
  built(surface('dunes', 'flow', { offroadHoles: 'grid', offroadRun: 'patch' }), (parts, work) => {
    const holes = sockets(work, parts[0].solid, 0, 12, 1).length, cap = parts.find((q) => q.id === 'offroad-cap')!;
    assert.ok(cap.quantity! < holes && cap.quantity! > 20 && parts.some((q) => q.id === 'offroad-pin'));
  });
  built(surface('dunes', 'flow', { offroadHoles: 'grid', offroadRun: 'patch', offroadCaps: false }), (parts) => assert.ok(!parts.some((q) => q.id === 'offroad-cap')));
});
test('the holes of two surfaces and of a road without one are the same', () => {
  const where = (p: TrackParams) => { let out: string[] = []; built(p, (parts, work) => { out = sockets(work, parts[0].solid, 0, 12, 1).map((x) => { const { min } = x.boundingBox(); return min.map((n) => n.toFixed(2)).join(); }).sort(); }); return out; };
  const plain = where(piece({ offroadHoles: 'grid' }));
  assert.deepEqual(where(surface('dunes', 'flow', { offroadHoles: 'grid' })), plain);
  assert.deepEqual(where(surface('obst', 'logs', { offroadHoles: 'grid', offroadLanes: '1' })), plain);
});
test('with glue there are no holes and no pins, and a surface too thin for pins says so', () => {
  const plain = buildTrack(wasm, piece({}));
  built(surface('dunes', 'flow', { offroadHold: 'glue' }), (parts) => {
    assert.ok(!parts.some((q) => ['offroad-pin', 'offroad-cap'].includes(q.id)));
    assert.equal(parts[0].solid.volume(), plain[0].solid.volume());
    assert.ok(pick(parts, 'offroad-pad').every((q) => q.note === undefined && q.pins === undefined));
  });
  plain.forEach((q) => q.solid.delete());
  built(surface('dunes', 'flow', { offroadHeight: 1.5 }), (parts) => assert.ok(!parts.some((q) => q.id === 'offroad-pin') && pick(parts, 'offroad-pad').every((q) => q.pins === 0 && /glue/.test(q.note!))));
});
test('a low road refuses holes in plain words, and takes a surface with glue', () => {
  const low = { height: 2.8, slotDepth: 1.5, hollow: false, braidDepth: 0.3 };
  assert.throws(() => validateTrack(surface('dunes', 'flow', low)), /too low for holes with pins/);
  assert.doesNotThrow(() => validateTrack(surface('dunes', 'flow', { ...low, offroadHold: 'glue' })));
  assert.throws(() => validateTrack(surface('dunes', 'flow', { width: 29, lanes: 1, offroadFree: 8 })), /no room for an off-road surface/);
});
test('a side piece meets the pad at the edge of the road; none beside a border, a barrier or in a tight bend', () => {
  const p = surface('rocky', 'bed', { offroadBanks: 'both' }), ground = offroadGround(p, offroadSite(p));
  built(p, (parts) => {
    const bank = parts.find((q) => q.id === 'offroad-bank-outer-1')!.solid.getMesh();
    let met = 0;
    for (let i = 0; i < bank.numVert; i++) {
      const [x, y, z] = bank.vertProperties.slice(i * bank.numProp, i * bank.numProp + 3);
      if (z < 1 || Math.abs(y - 70.15) > 1e-3) continue;
      assert.ok(Math.abs(z - p.height - ground(x, 70)[0]) < 0.01, `${x}: ${z - p.height} for ${ground(x, 70)[0]}`); met++;
    }
    assert.ok(met > 150);
  });
  const sides = (more: object) => { const q = surface('dunes', 'flow', { offroadBanks: 'both', ...more }); let ids: string[] = []; built(q, (parts) => { ids = pick(parts, 'offroad-bank').map((x) => x.id); }); return [ids, offroadNotes(q)] as const; };
  const [border, said] = sides({ borderSide: 'outer' });
  assert.deepEqual(border, ['offroad-bank-inner-1']);
  assert.match(said.join(), /No side piece on the left: the border/);
  const [barrier, told] = sides({ tracksideSide: 'inner' });
  assert.deepEqual(barrier, ['offroad-bank-outer-1']);
  assert.match(told.join(), /No side piece on the right: the barrier/);
  assert.match(sides({ kind: 'curve', radius: 75, angle: 45 })[1].join(), /too tight/);
  assert.deepEqual(sides({}), [['offroad-bank-outer-1', 'offroad-bank-inner-1'], []]);
  // Without its side piece the ground slopes down there again.
  const b = surface('dunes', 'flow', { offroadBanks: 'both', borderSide: 'outer' });
  assert.ok(offroadGround(b, offroadSite(b))(0, 70)[0] < 0.81 && offroadGround(b, offroadSite(b))(0, -70)[0] > 0.81);
});
test('a joint sample and fitting to the plate leave the surface out', () => {
  const p = surface('dunes', 'flow', { joint: 'clips', offroadHoles: 'grid', length: 300 });
  const sample = buildTestJoint(wasm, p);
  assert.ok(!sample.some((q) => q.role === 'offroad'));
  sample.forEach((q) => q.solid.delete());
  const fit = chooseSegmentation(wasm, p, undefined, { width: 200, depth: 200 }, 'road-1');
  assert.ok(fit.fits && fit.count === 2);
});
test('for other tracks: the pads alone, flat at 0', () => {
  for (const more of [{}, { ...CORNER, segments: 2 }, { slotWidth: 4, braidWidth: 0, lanes: 3, laneSpacing: 80, width: 260 }]) {
    const p = surface('path', 'gravel', { offroadBanks: 'both', borderSide: 'both', ...more }), pads = buildOffroadPads(wasm, p), site = offroadSite(p);
    assert.equal(pads.length, (p.lanes + 1) * p.segments);
    for (const { id, solid } of pads) {
      assert.match(id, /^offroad-pad-/);
      assert.ok(solid.status() === 'NoError' && solid.genus() === 0 && Math.abs(solid.boundingBox().min[2]) < 1e-6);
      const m = solid.getMesh();
      for (let i = 0; i < m.numVert; i += 7) {
        const [s, v] = offroadPlace(site, m.vertProperties[i * m.numProp], m.vertProperties[i * m.numProp + 1]);
        for (const lane of site.lanes(s)) assert.ok(Math.abs(v - lane) > site.gutter + 1 - 1e-3);
      }
      solid.delete();
    }
  }
  assert.throws(() => buildOffroadPads(wasm, piece({})), /Choose a loose off-road surface/);
  assert.throws(() => buildOffroadPads(wasm, surface('dunes', 'road')), /Choose a loose off-road surface/);
  assert.throws(() => buildOffroadPads(wasm, surface('dunes', 'flow', { width: NaN })), /road width/);
});
test('the test strip: rising heights, and three fits for the pins', () => {
  assert.deepEqual(testStripHeights({ offroadHeight: 5 }), [1, 2, 3, 4, 5]);
  assert.deepEqual(testStripHeights({ offroadHeight: 1 }), [1]);
  for (const [k, t] of types) {
    const parts = buildOffroadTestStrip(wasm, surface(k, t));
    assert.deepEqual(parts.map((q) => q.id), ['offroad-test-right', 'offroad-test-left', 'offroad-test-pins', 'offroad-pin']);
    for (const { solid } of parts) assert.ok(solid.status() === 'NoError' && Math.abs(solid.boundingBox().min[2]) < 1e-4 && solid.decompose().map((x) => x.delete()).length === 1, t);
    const n = testStripHeights(surface(k, t)).length, tops = Array.from({ length: n }, (_, i) => {
      const x = -100 + (200 / n) * i, cut = [parts[0].solid, parts[1].solid].map((s) => { const a = s.trimByPlane([1, 0, 0], x + 1), b = a.trimByPlane([-1, 0, 0], -(x + 200 / n - 1)), z = b.boundingBox().max[2]; a.delete(); b.delete(); return z; });
      return Math.max(...cut);
    });
    const high = surface(k, t).offroadHeight!;
    assert.ok(tops.at(-1)! <= high + 0.01 && tops.at(-1)! > high * 0.7, `${t}: ${tops} for ${high}`);
    parts.forEach((q) => q.solid.delete());
  }
  assert.throws(() => buildOffroadTestStrip(wasm, surface('dunes', 'flow'), { steps: 0 }), /number of heights/);
});
