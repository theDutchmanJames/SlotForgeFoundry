import test from 'node:test';
import assert from 'node:assert/strict';
import { INSERT_MODELS } from '../src/geometry/offroad-models.ts';
import { THING_MODELS } from '../src/geometry/models-things.ts';
import { offroadColour } from '../src/geometry/offroad-surface.ts';
import type { Vec2 } from '../src/types.ts';

const area = (ring: Vec2[]) => ring.reduce((sum, [x, y], i) => { const [p, q] = ring[(i + 1) % ring.length]; return sum + (x * q - p * y) / 2; }, 0);
const cross = (a: Vec2, b: Vec2, c: Vec2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crossing = (ring: Vec2[]) => ring.some((a, i) => ring.some((c, j) => {
  if (j <= i + 1 || (i === 0 && j === ring.length - 1)) return false;
  const b = ring[i + 1], d = ring[(j + 1) % ring.length];
  return cross(a, b, c) * cross(a, b, d) < -1e-9 && cross(c, d, a) * cross(c, d, b) < -1e-9;
}));
const within = (ring: Vec2[], x: number, y: number) => ring.reduce((odd, [x1, y1], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !odd : odd; }, false);

test('every model has its own id and name and is in the list once', () => {
  assert.equal(new Set(INSERT_MODELS.map((m) => m.id)).size, INSERT_MODELS.length);
  assert.equal(new Set(THING_MODELS.map((m) => m.name)).size, THING_MODELS.length);
});
test('every model keeps to its height, its outline and its room, low and high, small and large', () => {
  for (const m of THING_MODELS)
    for (const [high, size, room] of [[1, 0.6, [-14, 14]], [2, 1, [-17, 17]], [5, 1.8, [-25, 25]], [5, 1, [-11, 24]], [10, 1, [-19, 19]]] as [number, number, Vec2][]) {
      const what = `${m.id} ${high} mm, size ${size}`, { outline, up } = m.shape({ high, size, room, seed: 5, rough: 0.7 });
      assert.ok(area(outline) > 10 && !crossing(outline), what + ': outline');
      assert.ok(outline.every(([, y]) => y >= room[0] - 1e-6 && y <= room[1] + 1e-6), what + ': in its room');
      const xs = outline.map((v) => v[0]), ys = outline.map((v) => v[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      if (m.across) assert.ok(y0 < room[0] + 0.01 && y1 > room[1] - 0.01, what + ': from side to side');
      assert.ok(x1 - x0 <= (m.long + 4) * size + (high > 8 ? 8 : 0), `${what}: ${x1 - x0} long`);
      let top = 0;
      for (let i = 0; i <= 60; i++) for (let j = 0; j <= 40; j++) {
        const x = x0 + ((i + 0.013) * (x1 - x0)) / 60, y = y0 + ((j + 0.017) * (y1 - y0)) / 40, [h, stuff] = up(x, y);
        if (!Number.isFinite(h) || h > high + 0.01) assert.fail(`${what}: ${h} at ${x}, ${y}`);
        if (h >= 0 && (h < 0.4 - 1e-9 || !offroadColour({ offroadKind: 'mix' }, stuff).every((c) => c >= 0 && c <= 1))) assert.fail(`${what}: ${h} of ${stuff}`);
        if (within(outline, x, y) !== h >= 0) assert.fail(`${what}: ${h} at the edge ${x}, ${y}`);
        top = Math.max(top, h);
      }
      assert.ok(top > high * 0.9, `${what}: only ${top} high`);
    }
});
test('another number is another one of the kind, the same number the same', () => {
  for (const m of THING_MODELS) {
    const heights = (seed: number) => { const { up } = m.shape({ high: 4, size: 1, room: [-18, 18], seed, rough: 0.7 }); return Array.from({ length: 300 }, (_, i) => up(((i % 20) - 9.5) * 1.1, Math.floor(i / 20) * 2 - 14)[0]); };
    const a = heights(3), b = heights(4);
    assert.deepEqual(a, heights(3));
    assert.ok(a.filter((h, i) => Math.abs(h - b[i]) > 0.05).length > 40, m.id);
  }
});
