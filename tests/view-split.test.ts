// The view cuts a wall's triangles along the top of the band at its foot.
import assert from 'node:assert/strict';
import test from 'node:test';
import { splitAtHeight } from '../src/view-split.ts';

const area = (c: number[]) => {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = c, u = [bx - ax, by - ay, bz - az], v = [cx - ax, cy - ay, cz - az];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].map((n) => n / 2);
};
const each = (corners: number[]) => Array.from({ length: corners.length / 9 }, (_, i) => corners.slice(i * 9, i * 9 + 9));

test('triangles that cross the height are cut there, the same way round and as large together', () => {
  // A wall in two triangles, one triangle under the height and one that touches it.
  const positions = [0, 0, 0, 100, 0, 0, 100, 0, 60, 0, 0, 60, 50, 0, 20],
    indices = [0, 1, 2, 0, 2, 3, 0, 1, 4, 4, 2, 3];
  const { corners, from } = splitAtHeight(positions, indices, 20), parts = each(corners);
  assert.equal(parts.length, from.length);
  for (const t of parts) {
    const z = [t[2], t[5], t[8]];
    assert.ok(z.every((v) => v <= 20 + 1e-6) || z.every((v) => v >= 20 - 1e-6), z.join());
  }
  for (let i = 0; i < 4; i++) {
    const whole = area([0, 1, 2].flatMap((j) => positions.slice(indices[i * 3 + j] * 3, indices[i * 3 + j] * 3 + 3))), mine = parts.filter((_, j) => from[j] === i).map(area);
    whole.forEach((v, a) => assert.ok(Math.abs(v - mine.reduce((s, m) => s + m[a], 0)) < 1e-6));
    for (const m of mine) assert.ok(m.every((v, a) => v * whole[a] >= -1e-9), 'turned over');
  }
  assert.deepEqual([0, 1, 2, 3].map((i) => from.filter((f) => f === i).length), [3, 3, 1, 1]);
});

test('a height outside the part leaves its triangles as they are', () => {
  const positions = [0, 0, 0, 10, 0, 0, 0, 0, 10];
  assert.deepEqual(splitAtHeight(positions, [0, 1, 2], 50), { corners: positions, from: [0] });
});
