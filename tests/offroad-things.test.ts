import test from 'node:test';
import assert from 'node:assert/strict';
import { offroadStart } from '../src/geometry/offroad.ts';
import { offroadColour, offroadGround, offroadSpan, offroadStrips, OFFROAD_SKIN, OFFROAD_STUFF, type OffroadSite } from '../src/geometry/offroad-surface.ts';
import { barkAt, barkStuff, isThing, THING_COLOURS, THING_STUFF } from '../src/geometry/offroad-things.ts';

const site = (length = 200, lanes = [-32.5, 32.5], half = 70, radius = 0): OffroadSite => ({ length, half, radius, lanes: () => lanes, gutter: 6.5 });
const types = ['logs', 'humps', 'steps', 'tyres', 'boards', 'sacks', 'bricks', 'bones', 'tray', 'rails', 'grid'], start = (t: string) => offroadStart(['rails', 'grid'].includes(t) ? 'cross' : 'obst', t);
const is = (stuff: number, kind: number) => Math.floor(stuff) === kind;

test('the bark closes round a log, is never above it, and is the same every time', () => {
  for (const r of [2, 4, 9, 20]) {
    let least = 9, most = 0;
    for (let x = -60; x < 60; x += 0.7) {
      assert.ok(Math.abs(barkAt(x, Math.PI, r, 4) - barkAt(x, -Math.PI, r, 4)) < 1e-6, 'closed at ' + x);
      for (let a = -3; a < 3.1; a += 0.3) {
        const d = barkAt(x, a, r, 4), stuff = barkStuff(x, a, r, 4);
        least = Math.min(least, d); most = Math.max(most, d);
        assert.ok(is(stuff, THING_STUFF.bark) || is(stuff, THING_STUFF.sawn));
      }
    }
    assert.ok(least >= 0 && most <= Math.min(1.2, 0.24 * r + 0.1) + 1e-9 && most > 2 * least, `${r}: ${least} to ${most}`);
  }
  assert.equal(barkAt(12.3, 0.4, 4, 7), barkAt(12.3, 0.4, 4, 7));
  assert.notEqual(barkAt(12.3, 0.4, 4, 7), barkAt(12.3, 0.4, 4, 8));
});
test('a log is round: its top is the height asked for, its side falls away as a circle', () => {
  const p = { ...start('logs'), offroadCount: 1, offroadHeight: 4, offroadSize: 8, offroadRough: 0, offroadFall: 0, offroadRim: 'wall' }, g = offroadGround(p, site());
  let top = 0, middle = 0;
  for (let s = -3; s <= 3; s += 0.02) { const [z] = g(s, 0); if (z > top + 1e-9) { top = z; middle = s; } }
  assert.ok(Math.abs(top - 4) < 0.02);
  for (const d of [1, 2, 3]) assert.ok(Math.abs(top - (g(middle + d, 0)[0] + g(middle - d, 0)[0]) / 2 - (4 - Math.sqrt(16 - d * d))) < 0.1, d + ' mm beside its middle');
});
test('every thing gives the height asked for, stays above the skin and has a colour', () => {
  for (const t of types) {
    assert.ok(isThing(t));
    for (const at of [site(), site(100), site(157, [-32.5, 32.5], 70, 200), site(200, [0], 45), site(200, [-97.5, -32.5, 32.5, 97.5], 135)]) {
      const p = { ...start(t), offroadBend: 0, offroadHeight: 5, offroadFall: 0 }, g = offroadGround(p, at), [a, b] = offroadSpan(p, at.length);
      let top = 0, low = 9;
      for (const { from, to } of offroadStrips(p, at)) for (let s = a; s <= b; s += 2.1) for (let v = from; v <= to; v += 1.3) {
        const [z, stuff] = g(s, v);
        if (!offroadColour(p, stuff).every((c) => c >= 0 && c <= 1)) assert.fail(t + ' ' + stuff);
        top = Math.max(top, z); low = Math.min(low, z);
      }
      assert.ok(low >= OFFROAD_SKIN - 1e-9 && top <= 5 + 1e-9, `${t}: ${low} to ${top}`);
      assert.ok(top > 4.75, `${t} on ${at.length} mm: ${top}`);
    }
  }
  for (const kind of Object.values(THING_STUFF)) assert.ok(THING_COLOURS[kind], String(kind));
});
test('at a joint all pieces have one height, whatever lies on them', () => {
  for (const t of types) {
    if (t === 'logs' || t === 'tray') continue;
    const p = { ...start(t), offroadRim: 'wall', offroadFall: 10 }, plain = offroadGround({ ...start('humps'), offroadRim: 'wall' }, site());
    for (const L of [100, 200]) for (const v of [-55, -15, 0, 12, 60]) assert.ok(Math.abs(offroadGround(p, site(L))(L / 2, v)[0] - plain(100, v)[0]) < 0.02, `${t} ${L} at ${v}`);
  }
});
test('tyres and sacks lie between the slots, and the head of the skeleton in one strip', () => {
  const at = site();
  for (const seed of [1, 4, 9, 23]) {
    for (const [t, kind] of [['tyres', THING_STUFF.rubber], ['sacks', THING_STUFF.sack]] as const) {
      const p = { ...start(t), offroadSeed: seed }, g = offroadGround(p, at);
      for (const { from, to } of offroadStrips(p, at)) for (let s = -95; s < 95; s += 0.5) for (const v of [from + 0.1, to - 0.1]) assert.ok(!is(g(s, v)[1], kind), `${t} ${seed}: cut at ${s}, ${v}`);
    }
    const g = offroadGround({ ...start('bones'), offroadSeed: seed }, at), eyes: number[] = [];
    for (let s = -95; s < 95; s += 0.7) for (let v = -70; v < 70; v += 0.7) if (g(s, v)[1] === OFFROAD_STUFF.dark) eyes.push(v);
    assert.ok(eyes.length > 10 && Math.max(...eyes) < 25 && Math.min(...eyes) > -25, 'eye sockets of ' + seed);
  }
});
