// Heights painted on a ground: brushes, ready shapes, saving, contour lines.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRUSHES, CELL, HILL_RANGE, SHAPES, contours, dropShape, flatRelief, heat, heightAt, isFlat, loadRelief, paint, rangeOf, rockAt, saveRelief, type Dab } from '../src/geometry/relief.ts';

const dab = (set: Partial<Dab> = {}): Dab => ({ brush: 'raise', at: [100, 60], radius: 50, amount: 10, ...set });
test('raise and lower undo each other, and flat stays flat away from the brush', () => {
  const flat = flatRelief(), up = paint(flat, [dab()]);
  assert.ok(isFlat(flat), 'the one given stays as it was');
  assert.ok(heightAt(up, 100, 60) > 8 && heightAt(up, 100, 60) <= 10);
  assert.equal(heightAt(up, 400, 60), 0);
  assert.equal(heightAt(up, 100, -40), 0);
  assert.ok(isFlat(paint(up, [dab({ brush: 'lower' })])));
  assert.ok(heightAt(paint(flat, [dab({ brush: 'lower' })]), 100, 60) < -8);
});
test('it never goes past its range, however often you paint', () => {
  const [lo, hi] = HILL_RANGE;
  assert.deepEqual(rangeOf(paint(flatRelief(), Array(80).fill(dab()))), [0, hi]);
  assert.deepEqual(rangeOf(paint(flatRelief(), Array(80).fill(dab({ brush: 'lower' })))), [lo, 0]);
});
test('level off comes to the height asked, smooth takes the top off', () => {
  const up = paint(flatRelief(), Array(4).fill(dab()));
  const level = paint(up, Array(30).fill(dab({ brush: 'level', level: 12, amount: 1, radius: 90 })));
  for (const [x, y] of [[100, 60], [120, 60], [100, 85]]) assert.ok(Math.abs(heightAt(level, x, y) - 12) < 0.3);
  assert.ok(rangeOf(paint(up, Array(5).fill(dab({ brush: 'smooth', amount: 1 }))))[1] < rangeOf(up)[1] - 1);
});
test('rock is painted and taken away without touching the height', () => {
  const r = paint(flatRelief(), [dab({ brush: 'rock', amount: 1 })]);
  assert.ok(rockAt(r, 100, 60) > 0.95 && heightAt(r, 100, 60) === 0);
  assert.ok(isFlat(paint(r, [dab({ brush: 'soil', amount: 1, radius: 120 })])));
});
test('every ready shape is as high as asked and lies over what was there', () => {
  for (const [shape] of SHAPES) {
    const down = shape === 'hollow' || shape === 'pond', r = dropShape(flatRelief(), { shape, at: [0, 0], size: 160, height: 40, turn: 30 }), [lo, hi] = rangeOf(r);
    assert.ok(Math.abs((down ? -lo : hi) - 40) < 0.5, shape + ' ' + lo + ' ' + hi);
    assert.equal(down ? hi : lo, 0);
    const twice = dropShape(r, { shape, at: [0, 0], size: 160, height: 40, turn: 30 });
    assert.deepEqual(rangeOf(twice), [lo, hi], shape + ' twice is not twice as high');
    assert.ok(Math.abs(heightAt(r, 400, 400)) === 0);
  }
});
test('what is saved opens the same, and a damaged file says so', () => {
  const r = paint(dropShape(flatRelief(), { shape: 'ridge', at: [-300, 120], size: 90, height: 33.3, turn: 70 }), [dab({ brush: 'lower' }), dab({ brush: 'rock' })]);
  const saved = JSON.parse(JSON.stringify(saveRelief(r))), back = loadRelief(saved);
  assert.deepEqual([back.i0, back.j0, back.cols, back.rows], [r.i0, r.j0, r.cols, r.rows]);
  r.high.forEach((v, k) => assert.ok(Math.abs(v - back.high[k]) <= 0.0501));
  r.rock.forEach((v, k) => assert.ok(Math.abs(v - back.rock[k]) <= 0.00501));
  assert.deepEqual(saveRelief(back), saved);
  assert.equal(saveRelief(flatRelief()), null);
  assert.ok(isFlat(loadRelief(null)));
  for (const bad of [{}, 5, { ...saved, cols: saved.cols + 1 }, { ...saved, high: '%%' }, { ...saved, rows: 1e9 }, { ...saved, i: 0.5 }]) assert.throws(() => loadRelief(bad), /Invalid hills/);
});
test('painting far apart is refused before the memory runs out', () => {
  assert.throws(() => paint(paint(flatRelief(), [dab()]), [dab({ at: [90000, 90000] })]), /too far apart/);
});
test('contour lines run at their height, and colours go from low to high', () => {
  const r = dropShape(flatRelief(), { shape: 'hill', at: [0, 0], size: 200, height: 50, turn: 0 }), lines = contours(r, 10);
  assert.deepEqual([...new Set(lines.map(([h]) => h))].sort((a, b) => a - b), [0, 10, 20, 30, 40]);
  for (const [h, x, y] of lines) assert.ok(Math.abs(heightAt(r, x, y) - h) < 1.2, h + ' at ' + heightAt(r, x, y));
  assert.deepEqual(heat(0, -10, 50), heat(0, 0, 5), 'the flat keeps its colour');
  assert.notDeepEqual(heat(-10, -10, 50), heat(50, -10, 50));
  assert.equal(CELL, 8);
  assert.equal(new Set(BRUSHES.map(([id]) => id)).size, BRUSHES.length);
});
