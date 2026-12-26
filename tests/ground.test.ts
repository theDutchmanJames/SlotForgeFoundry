// The ground round the track: that its pieces fit the gap, the plate and each
// other, and that a layout file with ground is checked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Module from 'manifold-3d';
import { GROUND_DEFAULTS, GROUND_TEXTURES, TEST, buildGround, checkGround, fitTest, planGround, trackLoops, validateGrounds, type Ground, type GroundSite } from '../src/geometry/ground.ts';
import { filling, groundMap, groundNotes, newGround, usualGround, withField, type GroundPlan } from '../src/planner-ground.ts';
import { dropShape, flatRelief, saveRelief } from '../src/geometry/relief.ts';
import { standFence } from '../src/geometry/ground-fence.ts';
import type { Ring, Vec2, Wasm } from '../src/types.ts';

const wasm = (await Module()) as unknown as Wasm;
(wasm as unknown as { setup(): void }).setup();
const plate = { width: 200, depth: 200, margin: 5 };
// A square circuit of 60 mm road round a room of 300 by 240 mm, in four straights that touch.
const [W, D, R] = [300, 240, 60];
const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const track: Ring[] = [box(-R, -R, W + R, 0), box(-R, D, W + R, D + R), box(-R, 0, 0, D), box(W, 0, W + R, D)];
const site: GroundSite = { track, tops: [8, 8, 8, 8] };
const make = (set: Partial<Ground> = {}) => checkGround({ ...GROUND_DEFAULTS, id: 'g-1', name: 'Infield', at: [100, 100], texture: 'plain', ...set });
const area = (rings: Ring[]) => rings.reduce((s, r) => s + r.reduce((t, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return t + x * v - u * y; }, 0) / 2, 0);
const using = <T>(g: Ground, at: GroundSite, work: (parts: ReturnType<typeof buildGround>) => T, opts = {}) => {
  const parts = buildGround(wasm, g, at, plate, opts);
  try {
    return work(parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};

test('the loop of a circuit is found, and nothing where it is open', () => {
  const loops = trackLoops(wasm, track);
  assert.equal(loops.length, 1);
  assert.ok(Math.abs(loops[0].area - W * D) < 200, String(loops[0].area));
  assert.equal(trackLoops(wasm, track.slice(0, 3)).length, 0);
  assert.equal(trackLoops(wasm, []).length, 0);
  assert.ok(filling(loops[0], [make()]));
  assert.equal(filling(loops[0], [make({ at: [900, 0] })]), undefined);
});

test('the infield keeps the gap all the way along, and its pieces fit the plate', () => {
  for (const gap of [0, 0.4, 2]) {
    const plan = planGround(wasm, make({ gap }), site, plate);
    assert.ok(Math.abs(plan.area - (W - 2 * gap) * (D - 2 * gap)) < 5, gap + ': ' + plan.area);
    assert.equal(plan.top, 8);
  }
  using(make(), site, (parts) => {
    assert.ok(parts.length >= 4);
    parts.forEach((p, i) => {
      assert.equal(p.n, i + 1);
      const { min, max } = p.solid.boundingBox();
      assert.ok(max[0] - min[0] <= 190.01 && max[1] - min[1] <= 190.01, 'fits the plate');
      assert.ok(Math.abs(min[2]) < 1e-6 && Math.abs(max[2] - 8) < 1e-6);
      assert.ok(min[0] >= 0.39 && min[1] >= 0.39 && max[0] <= W - 0.39 && max[1] <= D - 0.39, 'clear of the track');
      assert.equal(p.solid.decompose().length, 1, 'one body');
      assert.equal(p.solid.status(), 'NoError');
    });
  });
});

test('pieces do not run into each other, and together they are the whole ground', () => {
  const plan = planGround(wasm, make(), site, plate);
  using(make({ hollow: false, numbers: false }), site, (parts) => {
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++) {
        const both = parts[i].solid.intersect(parts[j].solid);
        assert.ok(both.volume() < 0.01, i + ' and ' + j);
        both.delete();
      }
    const sum = parts.reduce((s, p) => s + p.solid.volume(), 0) / 8;
    // What is missing is the play along the seams.
    assert.ok(sum < plan.area && sum > plan.area * 0.985, sum + ' of ' + plan.area);
  });
});

test('one piece alone is the same as it is among all of them', () => {
  const g = make({ texture: 'flags', plugs: 'all' });
  using(g, site, (all) =>
    using(g, site, (one) => {
      assert.equal(one.length, 1);
      assert.equal(one[0].n, 2);
      assert.ok(Math.abs(one[0].solid.volume() - all[1].solid.volume()) < 1e-3);
    }, { only: 2 }),
  );
});

test('every texture lies flat at the height of the road, in one body', () => {
  // On a small ground, so that each is quick.
  const small = make({ kind: 'area', points: [[20, 20], [90, 20], [90, 80], [20, 80]] });
  for (const [texture] of GROUND_TEXTURES)
    using({ ...small, texture }, site, ([p, ...rest]) => {
      assert.equal(rest.length, 0, texture);
      assert.equal(p.solid.status(), 'NoError', texture);
      assert.equal(p.solid.decompose().length, 1, texture);
      const { min, max } = p.solid.boundingBox();
      assert.ok(Math.abs(max[2] - 8) < 1.01 && Math.abs(min[2]) < 1e-6, texture + ' ' + max[2]);
    });
});

test('an area over the track is cut off at its edge, and round buildings', () => {
  const g = make({ kind: 'area', points: [[-200, 50], [150, 50], [150, 150], [-200, 150]] as Vec2[] });
  const plan = planGround(wasm, g, site, plate);
  // Inside the loop 150 wide, and outside it from -60 to -200.
  assert.ok(Math.abs(plan.area - (150 - 0.4 + 140 - 0.4) * 100) < 10, String(plan.area));
  const home = { ...site, buildings: [box(50, 80, 100, 120)] };
  assert.ok(Math.abs(plan.area - planGround(wasm, g, home, plate).area - 51 * 41) < 5);
  assert.ok(Math.abs(planGround(wasm, { ...g, aroundBuildings: false }, home, plate).area - plan.area) < 1e-6);
});

test('the strip outside goes round the whole track', () => {
  const plan = planGround(wasm, make({ kind: 'outside', width: 30 }), site, plate);
  assert.ok(plan.outline.some((r) => area([r]) < 0), 'a ring');
  using(make({ kind: 'outside', width: 30 }), site, (parts) => {
    for (const p of parts) assert.equal(p.solid.decompose().length, 1);
  });
});

test('a strip round the outside leaves the infield free, and two grounds keep apart', () => {
  const strip = planGround(wasm, make({ kind: 'outside', width: 30 }), site, plate);
  const alone = planGround(wasm, make(), site, plate).area;
  assert.equal(planGround(wasm, make(), { ...site, taken: [strip.outline] }, plate).area, alone);
  const left = planGround(wasm, make({ kind: 'area', points: [[10, 10], [100, 10], [100, 200], [10, 200]] }), site, plate);
  const rest = planGround(wasm, make({ gap: 1 }), { ...site, taken: [strip.outline, left.outline] }, plate).area;
  assert.ok(Math.abs(rest - ((W - 2) * (D - 2) - 92 * 192)) < 5, String(rest));
});

test('its top is level with the lowest road beside it, or as high as you say', () => {
  assert.equal(planGround(wasm, make(), { track, tops: [20, 12, 40, 30] }, plate).top, 12);
  assert.equal(planGround(wasm, make({ levelWithRoad: false, height: 5 }), site, plate).top, 5);
  assert.throws(() => buildGround(wasm, make(), { track, tops: [1, 1, 1, 1] }, plate), /too thin/);
});

test('plug holes stay in from the edge, off the seams, and leave a floor', () => {
  const g = make({ plugs: 'track', plugSize: 3, plugDepth: 5, plugInset: 6 });
  const plan = planGround(wasm, g, site, plate);
  assert.ok(plan.plugs.length > 15);
  for (const [x, y] of plan.plugs) {
    const edge = Math.min(x, y, W - x, D - y);
    assert.ok(Math.abs(edge - 6.4) < 0.3, x + ',' + y);
  }
  using(g, site, (holed) =>
    using({ ...g, plugs: 'none' }, site, (whole) => {
      const lost = whole.reduce((s, p) => s + p.solid.volume(), 0) - holed.reduce((s, p) => s + p.solid.volume(), 0);
      // Their pins of plastic stand in the hollow, so more is added than taken: only that they differ.
      assert.ok(Math.abs(lost) > 1);
      for (const p of holed) assert.equal(p.solid.genus(), whole[p.n - 1].solid.genus(), 'no hole goes through');
    }),
  );
});

test('moving the cuts and a largest piece keep every piece on the plate', () => {
  for (const set of [{ cutX: 30 }, { cutX: -500, cutY: 500 }, { maxPiece: 100 }, { joints: false }, { jointPlay: 0 }])
    for (const p of planGround(wasm, make(set), site, plate).pieces) {
      const xs = p.outline.flat().map(([x]) => x), ys = p.outline.flat().map(([, y]) => y), most = set.maxPiece ?? 190;
      assert.ok(Math.max(...xs) - Math.min(...xs) <= most + 0.01 && Math.max(...ys) - Math.min(...ys) <= most + 0.01, JSON.stringify(set));
    }
});

test('a fence brings its own holes, all of them, also where a cut runs through one', () => {
  for (const more of [{}, { maxPiece: 90 }, { kerb: 8, kerbHeight: 2 }, { hollow: false }, { fenceOn: 'track' as const, fenceGates: 1 }]) {
    const g = make({ fence: 'picket', plugs: 'all', texture: 'slabs', ...more }), plan = planGround(wasm, g, site, plate);
    assert.ok(plan.fence.places.length > 3 && plan.fence.pegs.length >= 2 * plan.fence.places.length);
    assert.equal(plan.fence.base, plan.top + (g.kerb ? 2 : 0));
    using(g, site, (pieces) => {
      const all = wasm.Manifold.union(pieces.map((p) => p.solid)), fence = standFence(wasm, g, plan.fence), stands = wasm.Manifold.union(fence.map((p) => p.solid)), hit = all.intersect(stands);
      try {
        // The texture lies lower than the fence: nothing of the fence is in the ground.
        assert.ok(hit.volume() < 0.5, JSON.stringify(more) + ': ' + hit.volume() + ' mm3 of the fence runs into the ground');
        // Solid ground round every peg: a cut just above its end is there.
        assert.ok(all.boundingBox().min[2] === 0);
        for (const [x, y] of plan.plugs) assert.ok(plan.fence.pegs.every((q) => Math.hypot(q[0] - x, q[1] - y) > (g.plugSize + plan.fence.hole) / 2 + 1), 'a plug hole runs into one of the fence');
      } finally {
        [all, stands, hit, ...fence.map((p) => p.solid)].forEach((s) => s.delete());
      }
    });
  }
  assert.throws(() => make({ fence: 'hedge' as never }), /fence from the list/);
  assert.throws(() => make({ fenceGates: 1.5 }), /whole number/);
});

test('hills: every piece whole, level along the track and under the fence, also with nothing asked to be level', () => {
  const hills = saveRelief(dropShape(flatRelief(), { shape: 'plateau', at: [150, 120], size: 500, height: 30, turn: 0 }));
  for (const more of [{}, { fence: 'boards', hillFlat: 0, hillEase: 0 }, { texture: 'slabs', fence: 'iron', plugs: 'all' as const }, { hollow: false, kerb: 6, kerbHeight: 2 }]) {
    const g = make({ hills, ...more } as Partial<Ground>), plan = planGround(wasm, g, site, plate);
    using(g, site, (pieces) => {
      assert.equal(pieces.length, plan.pieces.length);
      for (const p of pieces) {
        const parts = p.solid.decompose();
        assert.equal(parts.length, 1, JSON.stringify(more) + ' piece ' + p.n);
        parts.forEach((s) => s.delete());
        assert.ok(Math.abs(p.solid.boundingBox().min[2]) < 1e-6);
      }
      const all = wasm.Manifold.union(pieces.map((p) => p.solid)), fence = plan.fence.places.length ? standFence(wasm, g, plan.fence) : [], stands = wasm.Manifold.union([...fence.map((p) => p.solid), ...track.map((r) => { const c = new wasm.CrossSection([r], 'Positive'), s = c.extrude(60); c.delete(); return s; })]), hit = all.intersect(stands);
      try {
        assert.ok(all.boundingBox().max[2] > plan.top + 25, 'it is there');
        assert.ok(hit.volume() < 1, JSON.stringify(more) + ': the hill runs ' + hit.volume() + ' mm3 into the fence or the track');
      } finally {
        [all, stands, hit, ...fence.map((p) => p.solid)].forEach((s) => s.delete());
      }
    });
  }
  assert.throws(() => make({ hills: { i: 0 } as never }), /Invalid hills/);
});

test('the ground outside can run out to the edges of a table', () => {
  const g = make({ kind: 'outside', toTable: true, tableWidth: 600, tableDepth: 500 });
  const track0 = (W + 2 * R + 0.8) * (D + 2 * R + 0.8);
  assert.ok(Math.abs(planGround(wasm, g, site, plate).area - (600 * 500 - track0)) < 20);
  assert.throws(() => planGround(wasm, { ...g, tableWidth: 300, tableDepth: 300 }, site, plate), /no room/);
});

test('a turned texture leaves the piece where it was', () => {
  const small = make({ kind: 'area', points: [[20, 20], [90, 20], [90, 80], [20, 80]], texture: 'slabs' });
  using(small, site, ([flat]) =>
    using({ ...small, textureAngle: 45 }, site, ([turned]) => {
      const [a, b] = [flat, turned].map((p) => p.solid.boundingBox());
      for (const k of [0, 1, 2]) assert.ok(Math.abs(a.min[k] - b.min[k]) < 0.01 && Math.abs(a.max[k] - b.max[k]) < 0.01);
      const other = flat.solid.subtract(turned.solid);
      assert.ok(other.volume() > 20, 'its joints run another way');
      other.delete();
    }),
  );
});

test('the test piece lies along the sharpest bend of the track', () => {
  // A round hole: any place along it will do.
  const half = (from: number): Ring => [...Array.from({ length: 49 }, (_, i): Vec2 => { const t = from + (i * Math.PI) / 48; return [260 * Math.cos(t), 260 * Math.sin(t)]; }), ...Array.from({ length: 49 }, (_, i): Vec2 => { const t = from + ((48 - i) * Math.PI) / 48; return [200 * Math.cos(t), 200 * Math.sin(t)]; })];
  const round = { track: [half(0), half(Math.PI)], tops: [8, 8] };
  const solid = fitTest(wasm, make({ at: [0, 0] }), round)!;
  const { min, max } = solid.boundingBox();
  assert.ok(Math.max(max[0] - min[0], max[1] - min[1]) <= TEST.size + 0.01 && max[2] === TEST.thick && Math.abs(min[0]) < 1e-6);
  assert.equal(solid.decompose().length, 1);
  solid.delete();
  assert.equal(fitTest(wasm, make({ kind: 'area', points: [[900, 900], [1000, 900], [1000, 1000]] }), site), null);
});

test('what cannot be made says why', () => {
  assert.throws(() => planGround(wasm, make(), { track: [] }, plate), /Lay some track first/);
  assert.throws(() => planGround(wasm, make(), { track: track.slice(0, 3) }, plate), /no closed loop/);
  assert.throws(() => planGround(wasm, make({ at: [2000, 0] }), site, plate), /no longer there/);
  assert.throws(() => planGround(wasm, make({ kind: 'area', points: [[-50, -50], [-10, -50], [-10, -10]] }), site, plate), /no room/);
  assert.throws(() => planGround(wasm, make(), { ...site, taken: [[box(-10, -10, W + 10, D + 10)]] }, plate), /no room/);
});

test('ground in a layout file is checked, and what is missing is as usual', () => {
  assert.deepEqual(checkGround({ id: 'g-a', name: 'A' }), { id: 'g-a', name: 'A', ...GROUND_DEFAULTS });
  validateGrounds(undefined);
  validateGrounds([make()]);
  for (const bad of [{}, [null], [make(), make()], [{ ...make(), id: 'x' }], [{ ...make(), gap: '1' }], [{ ...make(), gap: 99 }], [{ ...make(), texture: 'lava' }], [{ ...make(), kind: 'area' }], [{ ...make(), points: [[0]] }], [{ ...make(), plugs: 'x' }], [{ ...make(), hollow: 1 }]])
    assert.throws(() => validateGrounds(bad), JSON.stringify(bad));
});

test('a field of the panel changes one setting, and a wrong one is refused', () => {
  assert.equal(withField(make(), 'g-gap', '1.5').gap, 1.5);
  assert.equal(withField(make(), 'g-name', ' Paddock ').name, 'Paddock');
  assert.throws(() => withField(make(), 'g-name', '  '), /name/);
  assert.throws(() => withField(make(), 'g-gap', ''), /number/);
  assert.throws(() => withField(make(), 'g-gap', '50'), /between 0 and 5/);
  const area = make({ kind: 'area', points: [[0, 0], [9, 0], [9, 9]], gap: 2 });
  assert.deepEqual(usualGround(area).points, area.points);
  assert.equal(usualGround(area).gap, GROUND_DEFAULTS.gap);
  assert.equal(newGround([make()], 'Infield', {}).name, 'Infield 2');
});

test('the map has every piece with its number, and the notes say how to print them', () => {
  const g = make({ plugs: 'track' }), plan = { id: g.id, taken: [], ...planGround(wasm, g, site, plate) } as GroundPlan;
  const map = groundMap('A & B', plan);
  assert.ok(map.includes('A &amp; B'));
  assert.equal(map.match(/<path/g)!.length, plan.pieces.length);
  assert.equal(map.match(/text-anchor/g)!.length, plan.pieces.length);
  assert.match(groundNotes(g, plan), /No supports/);
});
