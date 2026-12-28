// Rocks drawn in levels: whole, printable without supports, clear of the
// track, cut to the plate, and refused in words when a file holds nonsense.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildRock, checkRock, LEVEL_DEFAULTS, ROCK_DEFAULTS, type Rock, type RockLevel } from '../src/geometry/rocks.ts';
import { ROCK_LOOKS, movedRock, newRock, rockMap, rockNotes, rockPanel, scaledRock, smaller, withLevel, withRockField, withRockLook } from '../src/planner-rocks.ts';
import type { Ring, Vec2, Wasm } from '../src/types.ts';

const wasm = (await Module()) as unknown as Wasm;
(wasm as any).setup();
const plate = { width: 220, depth: 220, margin: 5 };
const blob = (x: number, y: number, a: number, b: number): Vec2[] => Array.from({ length: 9 }, (_, i) => { const t = (i / 9) * 2 * Math.PI, w = 1 + 0.15 * Math.sin(3 * t); return [x + a * w * Math.cos(t), y + b * w * Math.sin(t)]; });
const rock = (levels: Partial<RockLevel>[], set: Partial<Rock> = {}): Rock => checkRock({ ...ROCK_DEFAULTS, id: 'r-1', name: 'Rock', ...set, levels: levels.map((l) => ({ ...LEVEL_DEFAULTS, points: blob(0, 0, 70, 45), ...l })) });
const made = <T>(r: Rock, track: Ring[], look: (m: ReturnType<typeof buildRock>) => T, set = {}) => { const m = buildRock(wasm, r, track, plate, set); try { return look(m); } finally { for (const p of m.pieces) p.solid.delete(); m.grass?.delete(); } };
/** The most of a layer that has nothing within reach under it, mm²: a ledge less than 4 mm wide prints, and does not count. */
function hanging(solid: any) {
  const top = solid.boundingBox().max[2];
  let most = 0;
  for (let z = 0.5; z + 0.8 < top; z += 0.8) most = Math.max(most, solid.slice(z + 0.8).subtract(solid.slice(z).offset(1.4, 'Round', 2, 12)).offset(-2, 'Round', 2, 12).area());
  return most;
}

for (const k of ROCK_LOOKS)
  test('a ' + k.name.toLowerCase() + ' is one sound piece that prints as it stands', () => {
    made(rock([k.set]), [], ({ plan, pieces }) => {
      assert.equal(pieces.length, 1);
      const s = pieces[0].solid, box = s.boundingBox();
      assert.equal(String(s.status()), 'NoError');
      assert.ok(Math.abs(box.min[2]) < 1e-3, 'its foot on the plate');
      const asked = k.set.height!;
      assert.ok(plan.height > asked * 0.6 && plan.height < asked + 6, k.name + ' ' + plan.height);
      const over = hanging(s);
      assert.ok(over < 1, k.name + ' hangs over ' + over.toFixed(1) + ' mm²');
      // It stays inside its outline, but for the stones that came down.
      const past = 1.5 + (k.set.loose ?? 0) * 1.6;
      assert.ok(box.max[0] < 70 * 1.15 + past && box.min[1] > -45 * 1.15 - past);
    });
  });
test('a flattened top is a level plate, and the next level stands on it', () => {
  const one = rock([{ height: 30, block: 16, rimHeight: 3 }]);
  made(one, [], ({ pieces }) => {
    const s = pieces[0].solid, under = s.slice(29.5).area(), over = s.slice(30.05).area();
    assert.ok(under - over > 70 * 45, 'most of it ends at 30 mm: ' + (under - over).toFixed(0));
    assert.ok(s.boundingBox().max[2] > 31, 'the rock edge stands above it');
  });
  const two = withLevel(one, smaller(one.levels[0].points));
  made(two, [], ({ plan, pieces }) => {
    assert.equal(pieces.length, 1, 'both levels are one piece');
    assert.deepEqual(plan.levels.map((l) => [l.from, l.to]), [[0, 30], [30, 60]]);
    assert.ok(plan.height > 58);
  });
});
test('a level that runs past the one below goes down to the ground', () => {
  const r = rock([{ height: 25, block: 14 }, { height: 25, block: 14, points: blob(60, 0, 50, 35) }]);
  made(r, [], ({ pieces }) => {
    const s = pieces.reduce((a, b) => (a.solid.volume() > b.solid.volume() ? a : b)).solid;
    assert.ok(s.boundingBox().max[0] > 95);
    assert.ok(hanging(s) < 1, 'nothing hangs in the air: ' + hanging(s));
  });
});
test('it keeps clear of a track it is drawn over', () => {
  const road: Ring = [[-300, -20], [300, -20], [300, 20], [-300, 20]];
  made(rock([{ points: blob(0, 0, 90, 80), loose: 0 }], { gap: 5 }), [road], ({ pieces }) => {
    assert.ok(pieces.length >= 2, 'one on each side');
    for (const p of pieces) {
      const cut = p.solid.project().intersect(new wasm.CrossSection([[[-300, -24], [300, -24], [300, 24], [-300, 24]]], 'Positive'));
      assert.ok(cut.area() < 1, 'over the road: ' + cut.area());
    }
  });
  assert.throws(() => buildRock(wasm, rock([{ points: [[0, -10], [20, -10], [20, 10], [0, 10]] }]), [road], plate), /no room for this rock/);
});
test('loose stones keep off the track too', () => {
  const road: Ring = [[-300, -20], [300, -20], [300, 20], [-300, 20]];
  made(rock([{ points: blob(0, 75, 90, 60), loose: 40 }], { gap: 4 }), [road], ({ pieces }) => {
    for (const p of pieces) assert.ok(p.solid.boundingBox().min[1] > 23.4, String(p.solid.boundingBox().min[1]));
  });
});
test('a large rock is cut to the plate, and a piece asked for is that piece', () => {
  const r = rock([{ points: blob(0, 0, 200, 120) }]);
  made(r, [], ({ plan, pieces }) => {
    assert.ok(pieces.length >= 4);
    for (const p of pieces) { const b = p.solid.boundingBox(); assert.ok(b.max[0] - b.min[0] <= 210 && b.max[1] - b.min[1] <= 210); }
    made(r, [], (one) => { assert.equal(one.pieces.length, 1); assert.ok(Math.abs(one.pieces[0].solid.volume() - pieces[1].solid.volume()) < 1); }, { only: 2 });
    assert.match(rockMap(r.name, plan), /<svg/);
    assert.match(rockNotes(r, plan), /No supports/);
  });
});
test('no loose stone is a piece of its own, and the pieces keep their numbers with grass and without grain', () => {
  const r = rock([{ points: blob(0, 0, 130, 105), loose: 25 }, { points: blob(0, 0, 80, 60) }]), seen = [{}, { view: true }, { view: true, plain: true }].map((set) => made(r, [], ({ plan, pieces }) => { for (const p of pieces) assert.ok(p.solid.volume() > 1500); return plan.pieces; }, set));
  for (const other of seen.slice(1)) {
    assert.equal(other.length, seen[0].length);
    other.forEach((p, i) => { const mid = (o: typeof p) => { const all = o.outline.flat(); return [all.reduce((s, q) => s + q[0], 0) / all.length, all.reduce((s, q) => s + q[1], 0) / all.length]; }, [a, b] = [mid(p), mid(seen[0][i])]; assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 25, 'piece ' + p.n); });
  }
});
test('the same settings give the same rock, another pattern another', () => {
  const v = (seed: number) => made(rock([{ seed }]), [], ({ pieces }) => pieces[0].solid.volume());
  assert.equal(v(5), v(5));
  assert.notEqual(v(5), v(6));
});
for (const face of ['blocks', 'crags', 'slabs', 'stones', 'smooth'] as const)
  test('at the ends of every setting ' + face + ' are still sound, or say why not', () => {
    for (const set of [{ block: 6, height: 20 }, { block: 90 }, { steep: 20 }, { steep: 89, height: 150 }, { steps: 6, ledge: 0 }, { broken: 0 }, { broken: 1, rimHeight: 30, rim: 80 }, { loose: 40 }, { height: 3 }])
      try {
        made(rock([{ ...set, face }]), [], ({ pieces }) => { for (const p of pieces) { assert.equal(String(p.solid.status()), 'NoError'); assert.ok(p.solid.volume() > 100); } }, { plain: true, view: true });
      } catch (e) {
        assert.match((e as Error).message, /too small|no room/, JSON.stringify(set) + face + ': ' + (e as Error).message);
      }
  });
test('grass lies on the level tops in 3D, and is never in what is printed', () => {
  const r = rock([{ height: 30, rimHeight: 3 }]);
  const printed = made(r, [], ({ pieces, grass }) => { assert.equal(grass, null); return pieces[0].solid.volume(); });
  made(r, [], ({ pieces, grass }) => {
    const box = grass!.boundingBox();
    assert.ok(box.min[2] > 29.9 && box.max[2] < 30.2, 'on the level top');
    assert.ok(grass!.volume() / 0.12 > 70 * 45, 'most of it');
    assert.ok(Math.abs(pieces[0].solid.volume() - printed) < 1, 'the rock itself is the same');
  }, { view: true });
  made({ ...r, grass: false }, [], ({ grass }) => assert.equal(grass, null), { view: true });
});
test('scale makes all of it larger or smaller, and back again', () => {
  const r = withLevel(rock([{ height: 30 }]), smaller(blob(0, 0, 70, 45))), twice = withRockField(r, 1, 'r-scale', '200');
  assert.deepEqual([twice.scale, twice.levels[0].height, twice.levels[1].block, twice.gap], [200, 60, 44, r.gap]);
  const wide = (o: Rock) => Math.max(...o.levels[0].points.map((p) => p[0])) - Math.min(...o.levels[0].points.map((p) => p[0]));
  assert.ok(Math.abs(wide(twice) - 2 * wide(r)) < 0.1);
  const back = withRockField(twice, 0, 'r-scale', '100');
  assert.ok(back.levels.every((l, i) => Math.abs(l.height - r.levels[i].height) < 0.02 && l.points.every((p, k) => Math.hypot(p[0] - r.levels[i].points[k][0], p[1] - r.levels[i].points[k][1]) < 0.1)));
  // A ready-made face comes at the scale of the rock, and is known again.
  const crag = withRockLook(twice, 0, 'crag');
  assert.equal(crag.levels[0].height, 180);
  assert.match(rockPanel(crag, 0, undefined, { density: 1.24, infill: 15 }), /rock-look-crag" aria-pressed="true"/);
  assert.throws(() => scaledRock(r, 25), /At 25 % the size of the stones would be 5.5 mm/);
  assert.throws(() => scaledRock(r, 900), /Scale must be between 25 and 400 %/);
  // A layout from before the scale.
  const { scale: _, ...old } = r;
  assert.equal(checkRock(old).scale, 100);
});
test('the panel, its fields and what a file may not hold', () => {
  const r = newRock([], blob(0, 0, 50, 40));
  for (const k of ROCK_LOOKS) assert.doesNotMatch(rockPanel(withRockLook(r, 0, k.id), 0, undefined, { density: 1.24, infill: 15 }), /NaN|undefined/);
  assert.equal(withRockField(r, 0, 'r-broken', '50').levels[0].broken, 0.5);
  assert.equal(withRockField(r, 0, 'r-gap', '9').gap, 9);
  assert.deepEqual(movedRock(r, [10, 0]).levels[0].points[0][0], r.levels[0].points[0][0] + 10);
  assert.throws(() => withRockField(r, 0, 'r-height', '900'), /Height must be between 3 and 250 mm/);
  assert.throws(() => withRockField(r, 0, 'r-height', ''), /Enter a number/);
  assert.throws(() => checkRock({ ...r, levels: [] }), /Invalid rock/);
  assert.throws(() => checkRock({ ...r, levels: [{ ...r.levels[0], points: [[0, 0], [1, NaN], [2, 2]] }] }), /Invalid rock/);
  assert.throws(() => checkRock({ ...r, id: '"><img' }), /Invalid rock/);
});
