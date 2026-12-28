// The outer edge of a ground: slopes, steps, rounded edges and walls on its
// sides; climbing with the road, running on under bridges, wires, and fences
// that go up and down with it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Module from 'manifold-3d';
import { GROUND_DEFAULTS, insideOf, buildGround, checkGround, planGround, type Ground, type GroundSite } from '../src/geometry/ground.ts';
import { EDGE_FACES, EDGE_LIMITS, areaOutline, outerRuns } from '../src/geometry/ground-edge.ts';
import { fenceKinds, followed, lyingFence, standFence } from '../src/geometry/ground-fence.ts';
import { CONCRETED, FENCE_STYLES, fenceSection } from '../src/geometry/garden-fence.ts';
import { JOINT_TAGS } from '../src/geometry/building-texture.ts';
import { groupOf } from '../src/geometry/textures/registry.ts';
import { dropShape, flatRelief, saveRelief } from '../src/geometry/relief.ts';
import { fenceFiles, groundNotes, groundPanel, liftOf, withField, type GroundPlan } from '../src/planner-ground.ts';
import { hillTool } from '../src/planner-hills.ts';
import { propTool } from '../src/planner-props.ts';
import type { Manifold, Ring, Vec2, Wasm } from '../src/types.ts';

const wasm = (await Module()) as unknown as Wasm;
(wasm as unknown as { setup(): void }).setup();
const plate = { width: 200, depth: 200, margin: 5 };
const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// A straight road of 300 mm, 60 wide, and a ground above it (y 0 to 100).
const site: GroundSite = { track: [box(-50, -60, 350, 0)], tops: [12], highs: [[12, 12, 12, 12]], lows: [4] };
const make = (set: Partial<Ground> = {}) => checkGround({ ...GROUND_DEFAULTS, id: 'g-1', name: 'Bank', kind: 'area', points: box(0, -20, 160, 100), texture: 'plain', numbers: false, ...set });
const using = <T>(solids: Manifold[], work: () => T): T => { try { return work(); } finally { solids.forEach((s) => s.delete()); } };
const built = <T>(g: Ground, at: GroundSite, work: (parts: Manifold[]) => T, opts = {}) => { const parts = buildGround(wasm, g, at, plate, opts).map((p) => p.solid); return using(parts, () => work(parts)); };
/** The top of a solid at a place. */
const topAt = (s: Manifold, x: number, y: number) => { const pin = wasm.Manifold.cube([0.3, 0.3, 900], true).translate([x, y, 0]), hit = s.intersect(pin); return using([pin, hit], () => (hit.isEmpty() ? 0 : hit.boundingBox().max[2])); };
/** How much of its surface has which paint. */
const paintOf = (s: Manifold) => {
  const mesh = s.getMesh(), P = mesh.numProp, sum = { trim: 0, joint: 0 };
  for (let r = 0; r < mesh.runOriginalID!.length; r++) {
    const kind = JOINT_TAGS.get(mesh.runOriginalID![r])?.kind;
    for (let i = mesh.runIndex![r]; i < mesh.runIndex![r + 1]; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => { const v = mesh.triVerts[i + k] * P; return [0, 1, 2].map((d) => mesh.vertProperties[v + d]); }), u = b.map((n, d) => n - a[d]), w = c.map((n, d) => n - a[d]);
      if (kind) sum[kind === 'trim' ? 'trim' : 'joint'] += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    }
  }
  return sum;
};
const sound = (s: Manifold, what: string) => {
  const parts = s.decompose();
  using(parts, () => assert.equal(parts.length, 1, what + ': in one body'));
  assert.equal(s.status(), 'NoError', what);
  assert.ok(Math.abs(s.boundingBox().min[2]) < 1e-6, what + ': on the plate');
};

test('an outer edge that slopes runs down to its foot, and stays level beside the track', () => {
  built(make({ outer: 'slope', outerWide: 40, outerFoot: 3 }), site, ([s, ...rest]) => {
    assert.equal(rest.length, 0);
    sound(s, 'slope');
    assert.ok(Math.abs(topAt(s, 80, 99.5) - 3) < 0.4, 'foot ' + topAt(s, 80, 99.5));
    assert.ok(Math.abs(topAt(s, 80, 80) - 7.5) < 0.5, 'half way ' + topAt(s, 80, 80));
    assert.ok(Math.abs(topAt(s, 80, 50) - 12) < 0.05);
    for (const x of [1, 40, 159]) assert.ok(Math.abs(topAt(s, x, 1) - 12) < 0.05, 'beside the track at ' + x);
  });
  // Ground all round by the track has no outer edge: nothing changes.
  const square = [box(-60, -60, 160, 0), box(-60, 100, 160, 160), box(-60, 0, 0, 100), box(100, 0, 160, 100)];
  const inside = { track: square, tops: [12, 12, 12, 12] };
  built(make({ kind: 'inside', at: [50, 50], outer: 'slope' }), inside, ([s]) => assert.ok(Math.abs(topAt(s, 50, 2) - 12) < 1e-6));
});

test('a step is a lower part in front, hollow and textured as the rest', () => {
  for (const more of [{}, { texture: 'slabs' }, { hollow: false }, { kerb: 5, kerbHeight: 2 }, { rim: 'round' as const, rimSize: 1.5 }, { outerFoot: 8, face: 'stone' as const }]) {
    const g = make({ outer: 'step', outerWide: 25, outerFoot: 5, ...more }), plan = planGround(wasm, g, site, plate), what = JSON.stringify(more);
    assert.ok(plan.ledge.length > 0);
    built(g, site, ([s]) => {
      sound(s, what);
      assert.ok(Math.abs(topAt(s, 80, 88) - g.outerFoot) < 1.01, what + ' ' + topAt(s, 80, 88));
      assert.ok(Math.abs(topAt(s, 80, 50) - 12) < 1.01, what);
      assert.ok(topAt(s, 1, 3) > 10.9, what + ': no step right beside the track');
    });
  }
  assert.throws(() => planGround(wasm, make({ outer: 'step', outerWide: 300, hillFlat: 0 }), { track: [] }, plate), /narrower/);
});

test('edges are rounded or bevelled away from the track, never where two pieces meet', () => {
  const long = make({ points: box(0, -20, 300, 100), rimSize: 2 });
  for (const rim of ['round', 'bevel'] as const)
    built({ ...long, rim }, site, (parts) => {
      assert.ok(parts.length > 1);
      parts.forEach((s) => sound(s, rim));
      const all = wasm.Manifold.union(parts);
      using([all], () => {
        assert.ok(topAt(all, 80, 99.8) < 11.5, rim + ' ' + topAt(all, 80, 99.8));
        assert.ok(Math.abs(topAt(all, 80, 0.7) - 12) < 1e-6, 'level beside the track');
        for (let x = 5; x < 295; x += 2.3) assert.ok(topAt(all, x, 50) > 11.99 || topAt(all, x, 50) === 0, 'level at a seam');
      });
    });
});

test('its sides are built of stones, blocks, bricks or sleepers, in one body and no wider than before', () => {
  const plain = make({ levelWithRoad: false, height: 25 });
  let smooth = 0;
  built(plain, site, ([s]) => void (smooth = s.volume()));
  for (const [face] of EDGE_FACES)
    if (face !== 'plain')
      built({ ...plain, face }, site, ([s]) => {
        sound(s, face);
        const { min, max } = s.boundingBox(), less = smooth - s.volume();
        assert.ok(less > 20 && less < 2500, face + ' takes ' + less);
        assert.ok(max[0] <= 160.001 && min[0] >= -0.001 && max[1] <= 100.001 && max[2] <= 25.001, face);
      });
  // Sides too thin for joints stay smooth instead of being cut through.
  built({ ...plain, face: 'brick', wall: 0.8 }, site, ([s]) => assert.ok(Math.abs(s.volume() - smooth) < smooth));
  // Along a round edge, and at both sides of a seam.
  const round: Ring = Array.from({ length: 60 }, (_, i): Vec2 => [150 + 120 * Math.cos((i * Math.PI) / 30), 200 + 120 * Math.sin((i * Math.PI) / 30)]);
  built({ ...plain, points: round, face: 'stone' }, site, (parts) => {
    assert.ok(parts.length > 1);
    parts.forEach((s, i) => sound(s, 'round ' + i));
  });
});

test('ground climbs along with a road that climbs, as far as it may', () => {
  const ramp: GroundSite = { track: [box(-50, -60, 350, 0)], tops: [12], highs: [[12, 52, 52, 12]], lows: [4] };
  const at = (x: number) => 12 + (x + 50) / 10;
  built(make({ climb: 250 }), ramp, ([s]) => {
    sound(s, 'climbing');
    for (const x of [20, 80, 140]) assert.ok(Math.abs(topAt(s, x, 1.5) - at(x)) < 0.5, x + ': ' + topAt(s, x, 1.5) + ' for ' + at(x));
    assert.ok(Math.abs(topAt(s, 80, 80) - 12) < 0.1, 'level further off');
  });
  built(make({ climb: 5 }), ramp, ([s]) => assert.ok(Math.abs(topAt(s, 140, 1.5) - 17) < 0.3));
  built(make(), ramp, ([s]) => assert.ok(Math.abs(topAt(s, 140, 1.5) - 12) < 1e-6));
  assert.equal(planGround(wasm, make({ raise: -3 }), site, plate).top, 9);
  assert.equal(planGround(wasm, make({ raise: 4 }), site, plate).top, 16);
});

test('ground runs on under a bridge and keeps clear of its supports', () => {
  const low = box(-50, -60, 350, 0), bridge = box(60, 0, 120, 160), pier = box(85, 40, 95, 60);
  const over: GroundSite = { track: [low, bridge], tops: [12, 90], highs: [[12, 12, 12, 12], [90, 90, 90, 90]], lows: [4, 82], supports: [pier] };
  const cut = planGround(wasm, make(), over, plate), on = planGround(wasm, make({ underBridges: true }), over, plate);
  assert.ok(on.area - cut.area > 5000 && on.area - cut.area < 6100, String(on.area - cut.area));
  assert.equal(on.top, 12);
  assert.ok(planGround(wasm, make({ underBridges: true, bridgeRoom: 80 }), over, plate).area - cut.area < 1, 'not where there is too little room');
  built(make({ underBridges: true }), over, (parts) => { const all = wasm.Manifold.union(parts); using([all], () => { assert.equal(topAt(all, 90, 50), 0); assert.ok(topAt(all, 70, 50) > 11.9); }); });
});

test('a drawn area can flow through its corners or have them rounded', () => {
  const pts = box(0, 0, 100, 60), size = (r: readonly Vec2[]) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2;
  assert.deepEqual(areaOutline(pts, { curved: false, corner: 0 }), pts);
  const flowing = areaOutline(pts, { curved: true, corner: 50 });
  for (const p of pts) assert.ok(flowing.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9), 'through every corner');
  const r = areaOutline(pts, { curved: false, corner: 10 });
  assert.ok(Math.abs(size(r) - (6000 - (4 - Math.PI) * 100)) < 2, String(size(r)));
  // More than there is room for, corners on one line and two in one place.
  for (const odd of [pts, [[0, 0], [50, 0], [100, 0], [100, 60]], [[0, 0], [0, 0], [100, 0], [50, 80]]] as Vec2[][])
    for (const how of [{ curved: true, corner: 0 }, { curved: false, corner: 300 }]) for (const p of areaOutline(odd, how)) assert.ok(p.every(Number.isFinite) && Math.abs(p[0]) < 200 && Math.abs(p[1]) < 200);
  assert.ok(planGround(wasm, make({ curved: true }), site, plate).area > planGround(wasm, make(), site, plate).area);
});

test('holes go right through for lamps, with a channel for the wires out to the edge', () => {
  const g = make({ plugs: 'all', plugThrough: true, wires: true, numbers: true }), plan = planGround(wasm, g, site, plate);
  assert.ok(plan.plugs.length > 5 && plan.wires.length > 0);
  built(g, site, ([s]) => {
    sound(s, 'wires');
    for (const [x, y] of plan.plugs) assert.equal(topAt(s, x, y), 0, 'open at ' + x + ',' + y);
    // The way out: somewhere along the outer side the bottom is open.
    const strip = wasm.Manifold.cube([170, 0.4, 0.4]).translate([-5, 99.4, 0.5]), all = wasm.Manifold.cube([0.4, 110, 0.4]).translate([159.4, -5, 0.5]), left = wasm.Manifold.cube([0.4, 110, 0.4]).translate([0.2, -5, 0.5]);
    const cut = [strip, all, left].map((b) => s.intersect(b));
    using([strip, all, left, ...cut], () => assert.ok(cut.some((c, i) => { const parts = c.decompose(); return using(parts, () => parts.length > 1 && i >= 0); }), 'a way out'));
  });
  built(make({ plugs: 'track', wires: true, wireDeep: 20 }), site, ([s]) => sound(s, 'deep channel'));
  built(make({ hollow: false, plugs: 'outer', wires: true, outer: 'step', outerFoot: 5 }), site, ([s]) => sound(s, 'step with wires'));
});

test('a wall or a building on the ground gets a smooth place, and stands on top of it', () => {
  const home = { ...site, buildings: [box(40, 30, 100, 60)] }, g = make({ texture: 'cobbles', aroundBuildings: false });
  built(g, home, ([s]) => {
    for (let x = 42; x < 98; x += 3.7) assert.ok(Math.abs(topAt(s, x, 45) - 12) < 1e-6, 'smooth at ' + x);
    assert.ok(Array.from({ length: 30 }, (_, i) => topAt(s, 20 + i * 3.7, 80)).some((z) => z < 11.9), 'cobbles beside it');
  });
  assert.equal(liftOf({ id: 'b', name: 'b', x: 0, y: 0, a: 0, building: {} } as never, [], new Map()), 0);
});

test('a fence goes up and down with the hills, its sections joined, in a few slopes', () => {
  const wave = (x: number) => 10 * Math.sin(x / 60), row = Array.from({ length: 8 }, (_, i) => ({ at: [i * 80.15, 0] as Vec2, turn: 0, len: 80, gate: i === 3, end: i === 7 }));
  const set = followed(row, wave);
  set.forEach((p, i) => {
    if (i) assert.ok(Math.abs(p.z! - (set[i - 1].z! + set[i - 1].rise! * 80)) < 1e-6, 'joined at ' + i);
    if (!p.gate && i !== 4) assert.ok(Math.abs(p.z! + p.rise! * 80 - wave(p.at[0] + 80)) < 2.1, 'close to the hill at ' + i);
  });
  assert.equal(set[3].rise, 0, 'a gate stays level');
  assert.ok(followed(row, () => 0).every((p) => p.z === 0 && p.rise === 0));
  assert.equal(fenceKinds(followed(row, () => 0)).length, 3);
  // Round a closed line it comes back to where it began.
  const ring = [[0, 0, 0], [80.1, 0, 90], [80.1, 80.1, 180], [0, 80.1, 270]].map(([x, y, turn]) => ({ at: [x, y] as Vec2, turn, len: 80, gate: false, end: false })), round = followed(ring, (x, y) => x / 9 + y / 7);
  assert.ok(Math.abs(round[3].z! + round[3].rise! * 80 - round[0].z!) < 0.1);
  assert.deepEqual(followed([], wave), []);
});

test('a fence on hills stands in its holes, and prints flat', () => {
  const hills = saveRelief(dropShape(flatRelief(), { shape: 'hill', at: [80, 95], size: 150, height: 25, turn: 0 }));
  const g = make({ hills, fence: 'boards', fenceOn: 'outer', fenceFollows: true, fenceConcrete: true, hillFlat: 4, hillEase: 20 }), plan = planGround(wasm, g, site, plate);
  assert.ok(plan.fence.places.some((p) => p.rise), 'it slopes');
  assert.ok(planGround(wasm, { ...g, fenceFollows: false }, site, plate).fence.places.every((p) => !p.rise));
  built(g, site, (parts) => {
    parts.forEach((s) => sound(s, 'under a fence'));
    const fence = standFence(wasm, g, plan.fence).map((p) => p.solid), all = wasm.Manifold.union(parts), stands = wasm.Manifold.union(fence), hit = all.intersect(stands);
    using([...fence, all, stands, hit], () => assert.ok(hit.volume() < 60, 'the fence runs ' + hit.volume() + ' mm3 into the ground'));
  });
  const kind = plan.fence.kinds.find((k) => k.rise)!, flat = lyingFence(wasm, g, plan.fence, kind);
  using([flat], () => { sound(flat, 'section'); assert.ok(flat.boundingBox().max[2] < g.fencePost + 0.1); });
  assert.match(fenceFiles(g, kind)[0], /-(up|down)-\d+-x\d+\.stl$/);
  assert.match(groundNotes(g, { id: 'g-1', taken: [], ...plan } as GroundPlan), /up-5/);
});

test('concrete posts and foot board, in one piece with the fence', () => {
  for (const [style] of FENCE_STYLES) {
    const look = { style, height: 30, post: 3.2, postEvery: 40, board: 0, gap: 0, top: 'flat', line: 'level', cap: 'none', trellis: false, peg: 2.4, pegLong: 5 } as const, own = <T>(s: T) => s;
    const wood = fenceSection(wasm, own as never, look, 80), hard = fenceSection(wasm, own as never, { ...look, concrete: true }, 80);
    using([wood, hard], () => {
      const parts = hard.decompose();
      using(parts, () => assert.equal(parts.length, 1, style));
      assert.equal(Math.abs(hard.volume() - wood.volume()) > 5, CONCRETED.includes(style), style);
      assert.ok(Math.abs(hard.boundingBox().min[2] + 5) < 1e-6 && Math.abs(hard.boundingBox().max[2] - wood.boundingBox().max[2]) < 0.6, style);
    });
  }
});

test('the panel shows what goes with each edge, and wrong values are refused', () => {
  const plan = { id: 'g-1', taken: [], ...planGround(wasm, make(), site, plate) } as GroundPlan, html = (set: Partial<Ground>) => groundPanel(make(set), plan, { hill: hillTool(), prop: propTool(), filament: { density: 1.24, infill: 15 }, nameOf: () => '' }, null, 'shape');
  assert.ok(!html({}).includes('g-outerWide') && html({ outer: 'step' }).includes('g-outerWide') && html({ face: 'stone' }).includes('g-faceDepth'));
  assert.ok(html({}).includes('g-corner') && !html({ curved: true }).includes('g-corner'));
  assert.equal(withField(make(), 'g-outer', 'slope').outer, 'slope');
  assert.throws(() => withField(make(), 'g-outer', 'cliff'), /edge from the list/);
  for (const [key, [, max]] of Object.entries(EDGE_LIMITS)) assert.throws(() => withField(make(), 'g-' + key, String(max + 1)), /must be between/);
  assert.equal(groupOf('earth', 'floor'), 'Outdoors');
  assert.equal(outerRuns([box(0, 0, 10, 10)], () => true)[0].loop, true);
});

test('looking a point up in an outline gives the same answer as looking at every side', () => {
  const rings: Ring[] = [Array.from({ length: 50 }, (_, i): Vec2 => { const r = i % 2 ? 40 : 22, a = (i * Math.PI) / 25; return [r * Math.cos(a) - 7, r * Math.sin(a) + 3]; }), box(-12, -5, 4, 10).reverse()], quick = insideOf(rings);
  let hits = 0;
  for (let x = -60; x < 60; x += 1.7) for (let y = -60; y < 60; y += 1.3) {
    const slow = rings.reduce((all, ring) => ring.reduce((hit, a, i) => { const b = ring[(i + 1) % ring.length]; return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !hit : hit; }, all), false);
    assert.equal(quick([x, y]), slow, x + ',' + y);
    hits += +slow;
  }
  assert.ok(hits > 500);
  assert.equal(insideOf([])([0, 0]), false);
});

test('no lip stays standing along a curved step, and stones set back keep the colour of the wall', () => {
  const round: Ring = Array.from({ length: 90 }, (_, i): Vec2 => [80 + 85 * Math.cos((i * Math.PI) / 45), 60 + 85 * Math.sin((i * Math.PI) / 45)]);
  for (const rim of ['square', 'round'] as const)
    built(make({ points: round, outer: 'step', outerWide: 20, outerFoot: 4, rim }), site, ([s]) => {
      sound(s, rim);
      const above = s.slice(5), outside = new wasm.CrossSection([round], 'Positive'), inner = outside.offset(-10, 'Round', 2, 96), lip = above.subtract(inner), far = lip.toPolygons().flat().filter((p) => p[1] > 25);
      [above, outside, inner, lip].forEach((c) => c.delete());
      assert.equal(far.length, 0, rim + ': a lip at ' + far[0]);
    });
  const parts = buildGround(wasm, make({ levelWithRoad: false, height: 30, face: 'stone' }), site, plate).map((p) => p.solid);
  using(parts, () => {
    const paint = paintOf(parts[0]);
    assert.ok(paint.trim > paint.joint, JSON.stringify(paint));
  });
});
