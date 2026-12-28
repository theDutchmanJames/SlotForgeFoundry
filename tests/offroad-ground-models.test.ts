import test from 'node:test';
import assert from 'node:assert/strict';
import { INSERT_MODELS } from '../src/geometry/offroad-models.ts';
import { GROUND_MODELS } from '../src/geometry/models-ground.ts';
import type { Vec2 } from '../src/types.ts';

const specs = [2, 5, 10].flatMap((high) => [0.6, 1, 1.8].flatMap((size) => ([[-14, 14], [-25, 25]] as Vec2[]).map((room) => ({ high, size, room, seed: 31, rough: 0.7 }))));
const crosses = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => {
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9;
};
const inside = (ring: Vec2[], x: number, y: number) => { let on = false; ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) on = !on; }); return on; };

test('every ground model has a name, a group and an id of its own, and takes the place of its stand-in', () => {
  assert.equal(new Set(INSERT_MODELS.map((m) => m.id)).size, INSERT_MODELS.length);
  for (const m of GROUND_MODELS) { assert.ok(m.name && m.group && m.long >= 20 && m.long <= 60, m.id); assert.equal(INSERT_MODELS.find((q) => q.id === m.id), m); }
});
test('every ground model stays within its height, its room and its outline, at every height and size', () => {
  for (const m of GROUND_MODELS)
    for (const spec of specs) {
      const { outline, up } = m.shape(spec), what = `${m.id} ${spec.high} mm, ${spec.size}, ${spec.room}`, n = outline.length;
      const area = outline.reduce((sum, [x, y], i) => { const [p, q] = outline[(i + 1) % n]; return sum + x * q - p * y; }, 0) / 2;
      assert.ok(area > 60, what + ': counter-clockwise ' + area);
      for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (i || j < n - 1) assert.ok(!crosses(outline[i], outline[i + 1], outline[j], outline[(j + 1) % n]), what + ': its outline crosses itself');
      const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
      assert.ok(Math.min(...ys) >= spec.room[0] - 1e-6 && Math.max(...ys) <= spec.room[1] + 1e-6, what + ': room');
      assert.ok(Math.max(...xs) - Math.min(...xs) <= m.long * spec.size + 1.5, `${what}: ${Math.max(...xs) - Math.min(...xs)} long`);
      if (m.across) assert.ok(Math.min(...ys) < spec.room[0] + 1e-6 && Math.max(...ys) > spec.room[1] - 1e-6, what + ': from slot to edge');
      let top = 0;
      const step = Math.sqrt(area) / 34;
      for (let x = Math.min(...xs) + 0.13; x < Math.max(...xs); x += step)
        for (let y = Math.min(...ys) + 0.11; y < Math.max(...ys); y += step) {
          const [h, stuff] = up(x, y);
          assert.ok(Number.isFinite(h) && Number.isFinite(stuff) && h <= spec.high + 0.01, `${what}: ${h} ${stuff}`);
          if (inside(outline, x, y)) { assert.ok(h >= 0.4 || h < 0, what + ': thin ' + h); top = Math.max(top, h); }
        }
      // A small one in little room only gets as high as its sides can climb.
      assert.ok(top > spec.high * (spec.size < 1 && spec.high > 5 ? 0.6 : 0.85), `${what}: ${top} for ${spec.high}`);
    }
});
test('another shape number gives another one, the same gives the same', () => {
  for (const m of GROUND_MODELS) {
    const of = (seed: number) => { const { up } = m.shape({ high: 5, size: 1, room: [-20, 20], seed, rough: 0.7 }), out: number[] = []; for (let x = -9; x < 10; x += 1.7) for (let y = -9; y < 10; y += 1.7) out.push(up(x, y)[0]); return out; };
    const a = of(31), b = of(31), c = of(62);
    assert.deepEqual(a, b, m.id);
    assert.ok(a.filter((h, i) => Math.abs(h - c[i]) > 0.2).length > a.length * 0.25, m.id + ' differs');
  }
});
