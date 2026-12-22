import test from 'node:test';
import assert from 'node:assert/strict';
import { straightSkeleton, type Vec2 } from '../src/geometry/straight-skeleton.ts';
import { footprintPoints, courtyardPoints } from '../src/geometry/footprint-building.ts';

const area = (p: readonly Vec2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/**
 * The faces cover the plan exactly, each on its own wall's side, and where faces meet, a roof over them is
 * as high on either side: every corner of a face is as far in from that face's wall as from each other
 * face's wall that shares it.
 */
function verify(rings: Vec2[][], label: string) {
  const faces = straightSkeleton(rings);
  assert.equal(faces.length, rings.reduce((s, r) => s + r.length, 0), label + ': a face for each wall');
  const plan = rings.reduce((s, r) => s + area(r), 0);
  const covered = faces.reduce((s, f) => s + area(f.points), 0);
  assert.ok(Math.abs(covered - plan) < plan * 1e-6, label + ': covers ' + covered + ' of ' + plan);
  const heights = new Map<string, number[]>();
  for (const f of faces) {
    assert.ok(f.points.length >= 3 && area(f.points) > 0, label + ': face ' + f.ring + ':' + f.index);
    const r = rings[f.ring], a = r[f.index], b = r[(f.index + 1) % r.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    for (const q of f.points) {
      const d = n[0] * (q[0] - a[0]) + n[1] * (q[1] - a[1]);
      assert.ok(d > -1e-6, label + ': a face behind its wall');
      const k = q.map((v) => Math.round(v * 1000)).join();
      (heights.get(k) ?? heights.set(k, []).get(k)!).push(d);
    }
  }
  for (const ds of heights.values()) assert.ok(Math.max(...ds) - Math.min(...ds) < 1e-5, label + ': a step in the roof');
  return faces;
}

test('a rectangle: two triangles at the ends, two trapezoids meeting along the ridge', () => {
  const faces = verify([footprintPoints({ shape: 'rectangle', width: 200, depth: 100 } as never)], 'rectangle');
  assert.deepEqual(faces.map((f) => f.points.length), [4, 3, 4, 3]);
  // The ridge: 50 in from the long walls, from x 50 to x 150.
  const front = faces[0].points.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6));
  assert.deepEqual(front.slice(2), [[150, 50], [50, 50]]);
  // A square is a pyramid: four triangles meeting at the middle.
  assert.deepEqual(verify([footprintPoints({ shape: 'rectangle', width: 100, depth: 100 } as never)], 'square').map((f) => f.points.length), [3, 3, 3, 3]);
});

test('the shaped outlines and courtyards: L, U, T, octagon, round, one or more courtyards', () => {
  for (const shape of ['L', 'U', 'T', 'octagon', 'round'])
    verify([footprintPoints({ shape, width: 220, depth: 180, wing: 70, sides: 16 } as never)], shape);
  verify([footprintPoints({ shape: 'rectangle', width: 200, depth: 160 } as never), courtyardPoints({ shape: 'rectangle', x: 60, y: 50, width: 80, depth: 60 } as never)], 'a courtyard');
  verify(
    [
      footprintPoints({ shape: 'rectangle', width: 300, depth: 160 } as never),
      courtyardPoints({ shape: 'rectangle', x: 40, y: 40, width: 80, depth: 60 } as never),
      courtyardPoints({ shape: 'octagon', x: 170, y: 40, width: 80, depth: 80 } as never),
    ],
    'two courtyards',
  );
  verify([footprintPoints({ shape: 'L', width: 300, depth: 300, wing: 140 } as never), courtyardPoints({ shape: 'round', x: 40, y: 40, width: 60, depth: 60, sides: 12 } as never)], 'an L round a round courtyard');
});

test('random outlines: stars, combs with many events at once, courtyards anywhere', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < 200; k++) {
    const n = 3 + Math.floor(rnd() * 20);
    verify([Array.from({ length: n }, (_, i): Vec2 => { const a = (2 * Math.PI * (i + 0.2 + 0.6 * rnd())) / n, r = 40 + 60 * rnd(); return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; })], 'star ' + k);
  }
  for (let k = 0; k < 100; k++) {
    const teeth = 2 + Math.floor(rnd() * 5), tw = 5 + Math.floor(rnd() * 4) * 5, x = 2 * teeth * tw;
    const top: Vec2[] = [];
    for (let t = 0, xx = x; t < 2 * teeth; t++, xx -= tw) {
      const h = t % 2 === 0 ? 40 + Math.floor(rnd() * 5) * 10 : 20 + Math.floor(rnd() * 2) * 10;
      top.push([xx, h], [xx - tw, h]);
    }
    const poly: Vec2[] = [[0, 0], [x, 0], ...top];
    // Corners in a straight line are no corners.
    const clean = poly.filter((p, i) => { const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9; });
    verify([clean], 'comb ' + k);
  }
  for (let k = 0; k < 100; k++) {
    const W = 200 + Math.floor(rnd() * 20) * 10, D = 150 + Math.floor(rnd() * 15) * 10;
    const rings: Vec2[][] = [[[0, 0], [W, 0], [W, D], [0, D]]];
    const placed: number[][] = [];
    for (let h = 0; h < 3; h++) {
      const w = 20 + rnd() * 50, d = 20 + rnd() * 50, cx = 15 + rnd() * (W - w - 30), cy = 15 + rnd() * (D - d - 30);
      if (placed.some(([a, b, c, e]) => cx < c + 10 && a < cx + w + 10 && cy < e + 10 && b < cy + d + 10)) continue;
      placed.push([cx, cy, cx + w, cy + d]);
      rings.push([[cx, cy], [cx, cy + d], [cx + w, cy + d], [cx + w, cy]]);
    }
    verify(rings, 'courtyards ' + k);
  }
});

test('walls at speeds of their own: a band round a courtyard, its wider sides faster, meets in one ring of ridges', () => {
  // 70 mm each side, 60 front and back: the sides move 70/60 as fast, so all reach the middle at once.
  const outer: Vec2[] = [[0, 0], [230, 0], [230, 190], [0, 190]];
  const court: Vec2[] = [[70, 60], [70, 130], [160, 130], [160, 60]];
  const k = 35 / 30;
  const speeds = [[1, k, 1, k], [k, 1, k, 1]];
  const faces = straightSkeleton([outer, court], speeds);
  const rings = [outer, court];
  const plan = area(outer) + area(court);
  assert.ok(Math.abs(faces.reduce((t, f) => t + area(f.points), 0) - plan) < 1e-6);
  // Every corner of every face is reached at the same time from each wall that shares it: 0 on the walls, 30 on the ridges.
  for (const f of faces) {
    const r = rings[f.ring], a = r[f.index], b = r[(f.index + 1) % r.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    for (const q of f.points) {
      const time = (n[0] * (q[0] - a[0]) + n[1] * (q[1] - a[1])) / speeds[f.ring][f.index];
      assert.ok(Math.abs(time) < 1e-6 || Math.abs(time - 30) < 1e-6, 'time ' + time);
    }
  }
  // The ridges: one rectangle, its corners on the lines from each outer corner to the courtyard's.
  const ridge = faces[0].points.slice(2).map((p) => p.map((v) => Math.round(v * 1e6) / 1e6));
  assert.deepEqual(ridge, [[195, 30], [35, 30]]);
  assert.throws(() => straightSkeleton([outer], [[1, 0, 1, 1]]), /speed above 0/);
});

test('a ring with fewer than 3 corners, or a wall with no length, is refused', () => {
  assert.throws(() => straightSkeleton([[[0, 0], [10, 0]]]), /at least 3 corners/);
  assert.throws(() => straightSkeleton([[[0, 0], [10, 0], [10, 0], [0, 10]]]), /no length/);
});
