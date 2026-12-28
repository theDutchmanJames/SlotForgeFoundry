import test from 'node:test';
import assert from 'node:assert/strict';
import { HILL_TYPES, OFFROAD_DEFAULTS, OFFROAD_LIMITS, OFFROAD_TYPES, offroadStart, validateOffroad, type OffroadSettings } from '../src/geometry/offroad.ts';
import { OFFROAD_SKIN, offroadGround, offroadSpan, offroadStrips, offroadTop, type OffroadSite } from '../src/geometry/offroad-surface.ts';

const site = (length = 200, lanes = [-32.5, 32.5], half = 70, radius = 0): OffroadSite => ({ length, half, radius, lanes: () => lanes, gutter: 6.5 });
const kinds = Object.entries(OFFROAD_TYPES).filter(([k]) => k !== 'none').flatMap(([k, list]) => list.map(([t]) => [k, t] as const));
const highest = (o: OffroadSettings, at: OffroadSite, height?: number) => {
  const g = offroadGround(o, at, height), [a, b] = offroadSpan(o, at.length);
  let top = 0, low = 99;
  for (const { from, to } of offroadStrips(o, at))
    for (let s = a; s <= b; s += 4) for (let v = from; v <= to; v += 2.5) { const [z] = g(s, v); assert.ok(Number.isFinite(z), o.offroadType + ' at ' + s + ', ' + v); top = Math.max(top, z); low = Math.min(low, z); }
  return { top, low };
};

test('every surface is as high as asked, never thinner than its skin, on every kind of piece', () => {
  const sites = [site(), site(100), site(157, [-32.5, 32.5], 70, 200), site(300, [0], 45), site(200, [-97.5, -32.5, 32.5, 97.5], 135), site(200, [-50, 50], 100)];
  for (const [k, t] of kinds)
    for (const at of sites) {
      if (HILL_TYPES.includes(t) && at.radius) continue;
      const o = offroadStart(k, t), { top, low } = highest(o, at), want = offroadTop(o, at);
      assert.ok(top <= want + 1e-9 && top > want * 0.72, `${t} on ${at.length} mm, ${at.lanes(0).length} lanes: ${top} for ${want}`);
      assert.ok(low >= OFFROAD_SKIN - 1e-9, t);
    }
});
test('the pads stay clear of every slot, its braid and the margin', () => {
  const at = site(200, [-97.5, -32.5, 32.5, 97.5], 135);
  for (const o of [offroadStart('dunes', 'flow'), { ...offroadStart('rocky', 'bed'), offroadWidth: 'strip' }, { ...offroadStart('obst', 'logs'), offroadLanes: '2,3', offroadWheels: 'outer' }])
    for (const { from, to } of offroadStrips(o, at)) {
      assert.ok(to > from && from >= -135 && to <= 135);
      for (const lane of at.lanes(0)) assert.ok(from >= lane + 7.5 - 1e-9 || to <= lane - 7.5 + 1e-9);
    }
  assert.equal(offroadStrips(offroadStart('dunes', 'flow'), at).length, 5);
});
test('one lane or one side covers only that', () => {
  const at = site(), o = offroadStart('dunes', 'flow');
  assert.deepEqual(offroadStrips({ ...o, offroadLanes: '2' }, at).map((x) => [x.from, x.to]), [[0, 25], [40, 70]]);
  assert.deepEqual(offroadStrips({ ...o, offroadLanes: '2', offroadWheels: 'outer' }, at).map((x) => [x.from, x.to]), [[40, 70]]);
});
test('two pieces meet at the same height, and a faded end runs out', () => {
  const at = site(), g = offroadGround({ ...offroadStart('dunes', 'flow'), offroadHeight: 7, offroadRough: 0, offroadEnd: 'out' }, at), h = offroadGround({ ...offroadStart('rocky', 'bed'), offroadRough: 0, offroadHeight: 7 }, site(100));
  for (const v of [-15, 0, 12]) { assert.ok(Math.abs(g(-100, v)[0] - h(-50, v)[0]) < 0.02); assert.ok(g(100, v)[0] < OFFROAD_SKIN + 0.01); }
});
test('a patch lies where it is put and stays on the piece', () => {
  const o = { ...offroadStart('rocky', 'bed'), offroadRun: 'patch', offroadLength: 40 };
  assert.deepEqual(offroadSpan({ ...o, offroadAt: 50 }, 200), [-20, 20]);
  assert.deepEqual(offroadSpan({ ...o, offroadAt: 100 }, 200), [60, 100]);
  assert.deepEqual(offroadSpan({ ...o, offroadLength: 500 }, 200), [-100, 100]);
});
test('the settings refuse what cannot be made, in plain words', () => {
  const piece = { kind: 'straight', lanes: 2 };
  assert.doesNotThrow(() => validateOffroad({ ...piece, ...OFFROAD_DEFAULTS }));
  assert.doesNotThrow(() => validateOffroad({ kind: 'import' }));
  for (const [k, t] of kinds) assert.doesNotThrow(() => validateOffroad({ ...piece, ...offroadStart(k, t) }));
  const dunes = { ...piece, ...offroadStart('dunes', 'flow') };
  assert.throws(() => validateOffroad({ ...dunes, offroadHeight: 31 }), /between 1 and 30 mm/);
  assert.throws(() => validateOffroad({ ...dunes, offroadType: 'bed' }), /Unknown kind/);
  assert.doesNotThrow(() => validateOffroad({ ...dunes, offroadLanes: '3' }), 'a lane that was taken away');
  assert.throws(() => validateOffroad({ ...dunes, special: { type: 'pit' } }), /plain straight or corner/);
  assert.throws(() => validateOffroad({ kind: 'curve', ...offroadStart('cross', 'arch') }), /plain straight/);
  for (const [key, [low, high]] of Object.entries(OFFROAD_LIMITS)) { const v = OFFROAD_DEFAULTS[key as keyof OffroadSettings] as number; assert.ok(v >= low && v <= high, key); }
});
