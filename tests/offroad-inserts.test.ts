// Obstacles placed one by one: the list, where they stand, and their solids.
import assert from 'node:assert/strict';
import test from 'node:test';
import { layStage, STAGES, surpriseStage, insertsGround, INSERT_DEFAULTS, INSERT_MODELS, placeInserts, readInserts, roomFor, writeInserts, type Insert } from '../src/geometry/offroad-inserts.ts';
import { insertModel } from '../src/geometry/offroad-models.ts';
import { offroadSite } from '../src/geometry/offroad-site.ts';
import { offroadTop } from '../src/geometry/offroad-surface.ts';
import { roadHoleDepth } from '../src/geometry/offroad-pins.ts';
import { withPrintableSolid } from '../src/geometry/joints.ts';
import { READY_CARS, highestFor, judgeOffroad } from '../src/offroad-links.ts';
import { validateTrack } from '../src/track.ts';
import { buildOffroadPads, buildOffroadTestStrip } from '../src/geometry/offroad-loose.ts';
import { wasm, built, CORNER, pick, sockets, surface } from './offroad-checks.ts';

const one = (more: Partial<Insert> = {}): Insert => ({ ...INSERT_DEFAULTS, ...more });
const mix = (list: Partial<Insert>[], more: object = {}) => surface('mix', 'mix', { offroadInserts: writeInserts(list.map(one)), ...more });
const area = (ring: readonly (readonly number[])[]) => ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + (x * b - a * y) / 2; }, 0);

test('the list is kept as short text and comes back the same; nonsense is refused', () => {
  const list = [one({ at: 12, count: 3 }), one({ model: 'boulder', wheels: 'turns', lead: false, high: 80 })];
  assert.deepEqual(readInserts(writeInserts(list)), list);
  assert.equal(writeInserts([one()]), '[{"model":"log"}]');
  assert.deepEqual(readInserts(''), []);
  for (const bad of ['x', '{}', '[{"model":"elephant"}]', '[{"count":0}]', '[{"high":999}]', '[{"count":1.5}]', '[{"wheels":"all"}]', '[{"lanes":"9"}]', JSON.stringify(Array(25).fill({}))]) assert.throws(() => readInserts(bad), Error, bad);
  assert.throws(() => validateTrack(surface('mix', 'mix', { offroadInserts: 'x' })), /cannot be read/);
});
test('a row stands where it is put, lower at both ends, under the wheels of every lane', () => {
  const p = mix([{ model: 'log', count: 3, pitch: 30, at: 10 }]), site = offroadSite(p), top = offroadTop(p, site), ground = insertsGround(p, site, top);
  assert.deepEqual([...new Set(placeInserts(p, site, top).map((q) => q.s))], [-20, 10, 40]);
  const highest = (s: number) => { let z = 0; for (let v = -69; v < 70; v += 0.5) for (let d = -4; d <= 4; d += 0.5) z = Math.max(z, ground(s + d, v)[0]); return z; };
  assert.ok(highest(10) > top * 0.8 && highest(10) <= top + 1e-9 && highest(-20) < top * 0.7 && highest(-5) === 0);
  // Never over a slot or its braid, and low beside it.
  for (const lane of site.lanes(0)) for (let d = 0; d < site.gutter + 1; d += 0.5) for (const q of [-d, d]) assert.equal(ground(10, lane + q)[0], 0);
  for (const lane of site.lanes(0)) assert.ok(ground(10, lane + site.gutter + 1.1)[0] < 1.1);
  const sides = (wheels: string) => placeInserts(mix([{ model: 'log', count: 4, wheels }]), site, 4).map((q) => q.v);
  assert.equal(sides('outer').length, 8);
  assert.equal(sides('turns').length, 8);
  assert.notDeepEqual(sides('turns'), sides('outer'));
  assert.equal(placeInserts(mix([{ model: 'log', lanes: '1', wheels: 'outer' }]), site, 4).length, 1);
  // The furthest place of a row still fits, and what does not fit on the piece is left out.
  const row = one({ model: 'boulder', count: 3, pitch: 40 }), room = roomFor(row, 200);
  assert.equal(new Set(placeInserts(mix([{ ...row, at: Math.floor(room) }]), site, 4).map((q) => q.nth)).size, 3);
  assert.equal(new Set(placeInserts(mix([{ ...row, at: Math.ceil(room) + 1 }]), site, 4).map((q) => q.nth)).size, 2);
  assert.equal(placeInserts(mix([{ model: 'log', at: 500 }]), site, 4).length, 0);
});
test('every model keeps to its height and its outline, small and large, on a narrow and a wide strip', () => {
  assert.equal(new Set(INSERT_MODELS.map((m) => m.id)).size, INSERT_MODELS.length);
  for (const m of INSERT_MODELS)
    for (const high of [2, 5, 10]) for (const size of [0.6, 1, 1.8]) for (const room of (m.across ? [[-11, 11], [-25, 25], [-9, 21]] : [[-11, 11], [-25, 25]]) as [number, number][]) {
      const say = [m.id, high, size, room].join(' '), shape = m.shape({ high, size, room, seed: 3, rough: 0.8 }), again = m.shape({ high, size, room, seed: 3, rough: 0.8 });
      const xs = shape.outline.map(([x]) => x), ys = shape.outline.map(([, y]) => y);
      assert.ok(shape.outline.length >= 3 && area(shape.outline) > 4, say + ' runs round counter-clockwise');
      assert.ok(Math.min(...ys) >= room[0] - 1e-6 && Math.max(...ys) <= room[1] + 1e-6, say + ' stays in its room');
      let top = 0;
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.9) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.9) {
        const [z, stuff] = shape.up(x, y);
        assert.ok(Number.isFinite(z) && Number.isFinite(stuff) && z <= high + 0.01, say + ' ' + z);
        assert.equal(again.up(x, y)[0], z);
        top = Math.max(top, z);
      }
      assert.ok(top > high * 0.6, say + ' is ' + top + ' high');
    }
});
for (const [name, more] of [['a straight', {}], ['a corner', CORNER], ['a hollow road in two parts', { segments: 2, hollow: true }]] as const)
  test('as parts on ' + name + ': whole, flat below, clear of the road, each with its pins', () => {
    const p = mix([{ model: 'log', count: 3, at: -50 }, { model: 'boulder', at: 40, count: 2, high: 150, turn: 20 }], { offroadHeight: 5, ...more });
    built(p, (parts, work) => {
      const things = pick(parts, 'offroad-insert'), roads = parts.filter((q) => q.role === 'road');
      assert.ok(things.length >= 12);
      for (const q of things) {
        assert.equal(q.solid.status(), 'NoError');
        assert.equal(q.solid.decompose().map((x) => work.own(x)).length, 1, q.id);
        assert.ok(Math.abs(q.solid.boundingBox().min[2] - p.height) < 1e-4);
        for (const other of [...things, ...roads]) if (other !== q) assert.ok(work.and(other.solid, q.solid).volume() < 1e-2, q.id + ' in ' + other.id);
        if ('printPose' in q) withPrintableSolid(q as never, (solid) => assert.ok(Math.abs(solid.boundingBox().min[2]) < 1e-4), { sideDown: true });
        assert.equal(q.note === undefined, (q.pins ?? 0) > 1);
      }
      const wanted = things.reduce((sum, q) => sum + (q.pins ?? 0), 0);
      assert.ok(wanted >= things.length, 'at least one pin each');
      const holes = roads.flatMap((road) => sockets(work, road.solid, 0, p.height, 1));
      assert.equal(holes.length, wanted);
      for (const x of holes) assert.ok(Math.abs(x.boundingBox().min[2] - (p.height - roadHoleDepth(p))) < 1e-3);
    });
  });
test('one with the road: a single part, and two in the same place do not clash', () => {
  built(mix([{ model: 'log' }, { model: 'boulder', at: 5 }], { offroadHold: 'fused' }), (parts, work) => {
    assert.equal(pick(parts, 'offroad').length, 0);
    assert.equal(parts.find((q) => q.role === 'road')!.solid.decompose().map((x) => work.own(x)).length, 1);
  });
  built(mix([{ model: 'log' }, { model: 'boulder', at: 5 }]), (parts, work) => {
    const things = pick(parts, 'offroad-insert');
    for (const a of things) for (const b of things) if (a !== b) assert.ok(work.and(a.solid, b.solid).volume() < 1e-2);
  });
});
test('ready-made stages and surprises fit on every length, and nothing lies over anything else', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const { parts } of STAGES) for (const { model } of parts) assert.ok(insertModel(model), model);
  for (const length of [120, 200, 350, 700])
    for (const list of [...STAGES.map((x) => layStage(x.parts, length)), ...Array.from({ length: 30 }, () => surpriseStage(length, random))]) {
      assert.ok(list.length > 0);
      assert.deepEqual(readInserts(writeInserts(list)), list);
      const ends = list.map((q) => { const half = length / 2 - roomFor(q, length); return [q.at - half, q.at + half]; });
      ends.forEach(([a, b], i) => assert.ok(a >= -length / 2 - 1 && b <= length / 2 + 1 && (!i || a >= ends[i - 1][1] - 1), JSON.stringify(list)));
    }
});
test('for other tracks: the obstacles alone, on the plate', () => {
  const parts = buildOffroadPads(wasm, mix([{ model: 'log' }, { model: 'boulder', at: 50 }]) as never);
  assert.equal(parts.length, 6);
  for (const { solid } of parts) { assert.ok(Math.abs(solid.boundingBox().min[2]) < 1e-4); solid.delete(); }
  assert.throws(() => buildOffroadTestStrip(wasm, mix([{ model: 'log' }]) as never), /one surface/);
});
test('the car check knows them, and gives one height for the whole piece', () => {
  const p = mix([{ model: 'log', count: 3 }], { offroadHeight: 12 }) as never, site = offroadSite(p);
  assert.ok(judgeOffroad(p, site, READY_CARS.rally).some((f) => f.tone !== 'good'));
  const top = highestFor(p, site, READY_CARS.raid);
  assert.ok(top > 1 && top <= 30);
  assert.ok(insertModel('log')!.across);
});
