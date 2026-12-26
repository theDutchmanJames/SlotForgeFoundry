// Pieces of ground bent to painted heights: whole, upright, meeting each other,
// level beside the track, and rock where it is steep or painted.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Module from 'manifold-3d';
import { HILL_DEFAULTS, ROCKS, bend, hillsOver, lowestHill, markRock, rockRelief, type HillSettings } from '../src/geometry/ground-hills.ts';
import { dropShape, flatRelief, heightAt, paint, type Relief } from '../src/geometry/relief.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import type { Manifold, Own, Wasm } from '../src/types.ts';

const wasm = (await Module()) as unknown as Wasm;
(wasm as unknown as { setup(): void }).setup();
const using = (work: (own: Own) => void) => {
  const made = new Set<{ delete(): void }>();
  try {
    work((s) => (made.add(s), s));
  } finally {
    for (const s of made) s.delete();
  }
};
const TOP = 10;
const hill = (height = 45, size = 200): Relief => dropShape(flatRelief(), { shape: height < 0 ? 'hollow' : 'hill', at: [100, 0], size, height: Math.abs(height), turn: 0 });
/** Two pieces side by side, 100 by 160 mm each, meeting at x = 100, hollow underneath. */
const pieces = (own: Own) => [0, 100].map((x) => {
  const slab = own(own(wasm.Manifold.cube([100, 160, TOP])).translate([x, -80, 0])), room = own(own(wasm.Manifold.cube([90, 150, 8])).translate([x + 5, -75, -1]));
  return own(slab.subtract(room));
});
const over = (own: Own, r: Relief, set: Partial<HillSettings> = {}, level: [number, number, number, number][] = [], under: [number, number][][] = []) =>
  hillsOver(wasm, own, { ...HILL_DEFAULTS, ...set }, r, [0, -80, 200, 80], level, under, lowestHill(3))!;
/** The top of a solid at a place. */
const topAt = (s: Manifold, own: Own, x: number, y: number) => own(s.intersect(own(own(wasm.Manifold.cube([0.2, 0.2, 900], true)).translate([x, y, 0])))).boundingBox().max[2];

test('nothing is painted: no hills, also when they are painted elsewhere', () => {
  using((own) => {
    assert.equal(hillsOver(wasm, own, HILL_DEFAULTS, flatRelief(), [0, 0, 100, 100], [], [], -1), null);
    assert.equal(hillsOver(wasm, own, HILL_DEFAULTS, hill(), [900, 900, 1000, 1000], [], [], -1), null);
  });
});
test('pieces stay whole, keep their foot, stand as high as painted and meet at the seam', () => {
  for (const [kind] of ROCKS)
    for (const height of [45, 120])
      using((own) => {
        const hills = over(own, hill(height), { rockKind: kind });
        const bent = pieces(own).map((p) => bend(own, hills.mask ? markRock(own, p, hills.mask, TOP - 1) : p, hills, 2));
        for (const p of bent) {
          const what = kind + ' ' + height;
          assert.equal(p.status(), 'NoError', what);
          assert.equal(p.decompose().map(own).length, 1, what);
          assert.ok(Math.abs(p.boundingBox().min[2]) < 1e-6, what);
          assert.ok(p.boundingBox().max[2] > TOP + height * 0.85, what + ': ' + p.boundingBox().max[2]);
        }
        const [a, b] = bent;
        assert.ok(own(a.intersect(b)).volume() < 0.05, 'they do not run into each other');
        for (const y of [-70, -31, 0, 22, 64]) assert.ok(Math.abs(topAt(a, own, 99.8, y) - topAt(b, own, 100.2, y)) < 1.6, kind + ' a step at ' + y);
      });
});
test('a hollow never comes through the bottom', () => {
  using((own) => {
    const hills = over(own, hill(-60));
    assert.ok(hills.height(100, 0) >= lowestHill(3) - 1e-9);
    for (const p of pieces(own)) assert.equal(own(bend(own, p, hills, 2)).decompose().map(own).length, 1);
  });
});
test('nothing overhangs more than it did: only up and down', () => {
  using((own) => {
    const hills = over(own, hill(90)), flat = pieces(own)[0], bent = bend(own, flat, hills, 2);
    const area = (s: Manifold) => own(s.project()).area();
    assert.ok(Math.abs(area(flat) - area(bent)) < 0.5);
  });
});
test('beside the track it stays level, and so it does under a building', () => {
  using((own) => {
    const r = hill(60), hills = over(own, r, { hillFlat: 15, hillEase: 40, rockFrom: 90 }, [[100, -80, 100, 80]], [[[150, -20], [180, -20], [180, 20], [150, 20]]]);
    for (const [x, y] of [[100, 0], [108, 30], [90, -10], [165, 0]]) assert.ok(Math.abs(hills.height(x, y)) < 0.3, x + ', ' + y + ': ' + hills.height(x, y));
    assert.ok(hills.height(60, 0) > 5 && hills.height(60, 0) < heightAt(r, 60, 0));
  });
});
test('rock where it is steep or painted, in a colour of its own; none at 90 degrees', () => {
  using((own) => {
    assert.ok(over(own, hill(120)).mask);
    assert.equal(over(own, hill(120), { rockFrom: 90 }).mask, null);
    const hills = over(own, paint(hill(20), [{ brush: 'rock', at: [50, 0], radius: 40, amount: 1 }]), { rockFrom: 90 });
    assert.ok(hills.mask && hills.rock(50, 0) > 0.9 && hills.rock(150, 0) === 0);
    const marks = jointMarks(bend(own, markRock(own, pieces(own)[0], hills.mask, TOP - 1), hills, 2).getMesh() as never);
    assert.ok(marks?.marks.some((m) => m > 0) && marks.marks.some((m) => m === 0));
  });
});
test('rock is as rough as asked, and smooth at 0', () => {
  for (const [kind] of ROCKS) {
    const all = (rough: number) => Array.from({ length: 900 }, (_, i) => rockRelief(kind, rough, (i % 30) * 1.7, Math.floor(i / 30) * 1.7, i / 20)), span = (l: number[]) => Math.max(...l) - Math.min(...l);
    assert.equal(span(all(0)), 0);
    assert.ok(span(all(3)) > 2 && span(all(3)) < 10, kind + ' ' + span(all(3)));
    assert.ok(span(all(6)) > span(all(3)) * 1.3, kind);
  }
});
