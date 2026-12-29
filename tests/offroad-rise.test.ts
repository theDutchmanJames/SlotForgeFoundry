// One big rise: its shape, every ground on it, and a car over it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isRise, ridgesOn, riseAt, RISE_KINDS } from '../src/geometry/offroad-rise.ts';
import { offroadGround, OFFROAD_SKIN, OFFROAD_STUFF, hasTracks, offroadStrips, standsOnSide, tooHighToStand, type OffroadSite } from '../src/geometry/offroad-surface.ts';
import { OFFROAD_TYPES, offroadStart, validateOffroad, type OffroadSettings } from '../src/geometry/offroad.ts';
import { highestFor, judgeOffroad, READY_CARS } from '../src/offroad-links.ts';

const site = (radius = 0): OffroadSite => ({ length: 200, half: 70, radius, lanes: () => [-32.5, 32.5], gutter: 6.5 });
const rise = (kind: string, type: string, more: Partial<OffroadSettings> = {}): OffroadSettings => ({ ...offroadStart(kind, type), offroadForm: 'rise', offroadHeight: 18, ...more });
/** The highest of a strip at every 4 mm along the piece. */
const line = (o: OffroadSettings, at: OffroadSite, strip: number) => {
  const g = offroadGround(o, at), { from, to } = offroadStrips(o, at, 0)[strip];
  return Array.from({ length: 51 }, (_, i) => { const s = i * 4 - 100; let h = 0; for (let v = from + 1; v < to; v += 2) h = Math.max(h, g(s, v)[0]); return h; });
};

test('the shape: low at both ends, a low hump, one top where it is set, left and right apart', () => {
  const o = { offroadTop: 60, offroadHump: 35 }, at = (t: number, turn = 0, apart = 0) => riseAt(o, t, turn, apart, 0.5, 0, 0), all = Array.from({ length: 201 }, (_, i) => i / 200);
  assert.deepEqual([at(0), at(0.05), at(1)], [0, 0, 0]);
  const top = (turn: number, apart: number) => all.reduce((best, t) => (at(t, turn, apart) > at(best, turn, apart) ? t : best), 0);
  assert.ok(Math.abs(top(0, 0) - 0.59) < 0.02 && top(0, 1) - top(1, 1) > 0.2, top(0, 0) + ' ' + top(0, 1) + ' ' + top(1, 1));
  assert.ok(all.every((t) => at(t) >= 0 && at(t) <= 1));
  // No step anywhere, also at the extremes.
  for (const offroadTop of [20, 50, 80]) for (const offroadHump of [0, 80]) for (const turn of [0, 1]) for (let i = 1; i < 400; i++) {
    const h = (t: number) => riseAt({ offroadTop, offroadHump }, t, turn, 1, 0.5, 0, 0);
    assert.ok(Math.abs(h(i / 400) - h((i - 1) / 400)) < 0.035, [offroadTop, offroadHump, turn, i].join());
  }
  // The hump lifts the way up; without it there is none.
  assert.ok(riseAt({ offroadTop: 60, offroadHump: 60 }, 0.27, 0, 0, 0.5, 0, 0) > riseAt({ offroadTop: 60, offroadHump: 0 }, 0.27, 0, 0, 0.5, 0, 0) + 0.25);
  assert.deepEqual([ridgesOn(2, 60, 60), ridgesOn(2, 28, 60), ridgesOn(4, 28, 60), ridgesOn(0, 60, 60)], [2, 1, 2, 0]);
});
for (const kind of RISE_KINDS)
  test(kind + ': every kind of it lies on the rise, as high as asked and low at both ends', () => {
    for (const [type] of OFFROAD_TYPES[kind]) {
      const o = rise(kind, type);
      if (type === 'road') { assert.equal(isRise(o), false); continue; }
      assert.doesNotThrow(() => validateOffroad({ kind: 'straight', ...o } as never));
      for (const radius of [0, 340]) {
        const at = site(radius), want = radius ? 18 * (1 - o.offroadBend / 100) : 18, h = line(o, at, 1), high = Math.max(...h);
        assert.ok(high > want - 2.2 && high <= want + 0.01, [type, radius, high, want].join(' '));
        const where = h.indexOf(high) / 50;
        assert.ok(where > 0.4 && where < 0.75, type + ' has its top at ' + where);
        assert.ok(Math.max(h[0], h[1], h[49], h[50]) < 6.5, type + ' is low at its ends: ' + [h[0], h[50]]);
        assert.ok(Math.min(...h) >= OFFROAD_SKIN - 1e-6);
      }
      // Water does not lie on a slope.
      const g = offroadGround(o, site());
      for (let s = -20; s < 40; s += 3) for (const { from, to } of offroadStrips(o, site(), 0)) for (let v = from + 8; v < to - 8; v += 3) { const [h, stuff] = g(s, v); assert.ok(stuff !== OFFROAD_STUFF.water && !(stuff >= 33 && stuff < 36), type + ' has water at ' + h); }
    }
  });
test('hills that roll on are as they were, and a patch has a rise of its own', () => {
  const { offroadForm: _f, offroadTop: _t, offroadHump: _h, offroadRidges: _r, ...old } = offroadStart('rocky', 'bed'), a = offroadGround(old as never, site()), b = offroadGround(offroadStart('rocky', 'bed'), site());
  for (let s = -99; s < 100; s += 7) for (const v of [-60, -10, 0, 12, 55]) assert.deepEqual(a(s, v), b(s, v));
  const patch = offroadGround(rise('dunes', 'flow', { offroadRun: 'patch', offroadLength: 100, offroadAt: 50 }), site());
  assert.ok(patch(10, 0)[0] > 12 && patch(-45, 0)[0] < 4);
});
test('the car check drives over it: a drop arm manages more than a rally car, and too high is said', () => {
  const o = { kind: 'straight', length: 200, width: 140, ...rise('dunes', 'flow') } as never, raid = highestFor(o, site(), READY_CARS.raid), rally = highestFor(o, site(), READY_CARS.rally);
  assert.ok(raid > rally && raid >= 5, raid + ' and ' + rally);
  console.log('  highest rise: raid car ' + raid + ' mm, quad ' + highestFor(o, site(), READY_CARS.quad) + ' mm, rally car ' + rally + ' mm');
  assert.ok(judgeOffroad({ ...(o as object), offroadHeight: 30 } as never, site(), READY_CARS.rally).some((f) => f.tone === 'bad'));
});
test('wheel tracks lie level on top: no slope across them, on small hills or a big rise, to the edge of the road', () => {
  let kinds = 0;
  for (const kind of RISE_KINDS) for (const [type] of OFFROAD_TYPES[kind]) {
    if (!hasTracks({ offroadType: type })) continue;
    kinds++;
    for (const [offroadForm, offroadHeight] of [['rise', 18], ['rise', 9], ['waves', 6]] as const) for (const half of [70, 57.5]) for (const offroadPrint of ['side', 'flat']) {
      // Without the relief itself, the height across the lane is that of the ground under it.
      const o = { ...offroadStart(kind, type), offroadForm, offroadHeight, offroadPrint, offroadRough: 0 }, at = { ...site(), half }, g = offroadGround(o, at);
      for (let s = -60; s <= 60; s += 6) for (const [lane, way] of [[32.5, 1], [32.5, -1], [-32.5, -1]] as const) {
        const row = [-5.5, -3, 0, 3, 5.5].map((d) => lane + way * (25 + d)).filter((v) => Math.abs(v) < half - 1.5).map((v) => g(s, v)[0]);
        if (row.length < 5) continue;
        // One side of a track is as high as the other: what is left is the rut that wanders a little.
        assert.ok(Math.abs((row[0] + row[1] - row[3] - row[4]) / 2) < 2.6, [type, offroadForm, offroadHeight, half, offroadPrint, s, lane, way, row.map((h) => h.toFixed(1))].join(' '));
      }
    }
  }
  assert.equal(kinds, 7);
  const low = { kind: 'straight', ...rise('snow', 'tracks', { offroadHeight: 8 }) }, high = { ...low, offroadHeight: 18 };
  assert.deepEqual([standsOnSide(low, site()), standsOnSide(high, site()), tooHighToStand(high, site()), standsOnSide({ ...high, offroadType: 'drifts' }, site())], [true, false, true, true]);
});
test('a longer drop arm takes a higher rise', () => {
  const o = { kind: 'straight', length: 200, width: 140, ...rise('snow', 'tracks') } as never, at = [6, 12, 20, 30].map((drop) => highestFor(o, site(), { ...READY_CARS.quad, drop }));
  for (let i = 1; i < at.length; i++) assert.ok(at[i] >= at[i - 1], at.join());
  assert.ok(at[2] > at[0] + 4, at.join());
  console.log('  quad with an arm of 6, 12, 20 and 30 mm: ' + at.join(', ') + ' mm');
});
