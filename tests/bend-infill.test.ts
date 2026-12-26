// Buildings that fill the inside of a bend or a loop of the track.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { INFILL, mostWalls } from '../src/geometry/bend-infill.ts';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { cornerTurns } from '../src/geometry/footprint-building.ts';
import { trackLoops } from '../src/geometry/ground.ts';
import { buildingParts } from './infill-parts.ts';
import { fillBend, infillBends, infillStart, withInfill, type InfillSettings, type InfillTarget } from '../src/planner-infill.ts';
import { footprint, sizeText } from '../src/planner-buildings.ts';
import { SCALES } from '../src/geometry/model-scale.ts';
import type { Ring, Vec2 } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
type Any = any;
const why = (f: () => unknown) => { try { f(); return ''; } catch (e) { return (e as Error).message; } };
const turn = ([x, y]: Vec2, a: number, at: Vec2): Vec2 => [at[0] + x * Math.cos(a) - y * Math.sin(a), at[1] + x * Math.sin(a) + y * Math.cos(a)];
/** A piece of curved road: from inside radius to outside, over an angle, in steps as the pieces have. */
const curve = (r: number, wide: number, from: number, to: number, c: Vec2 = [0, 0], step = 0.05): Ring => {
  const n = Math.ceil((to - from) / step), arc = (q: number) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const t = from + ((to - from) * i) / n; return [c[0] + q * Math.cos(t), c[1] + q * Math.sin(t)]; });
  return [...arc(r + wide), ...arc(r).reverse()];
};
const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** A hairpin round the origin: its bend at the right, in two pieces, two straights going left. */
const hairpin = (r: number, long = 400, a = 0, at: Vec2 = [0, 0]): Ring[] => [curve(r, 160, -Math.PI / 2, 0), curve(r, 160, 0, Math.PI / 2), box(-long, r, 0, r + 160), box(-long, -r - 160, 0, -r)].map((q) => q.map((p) => turn(p as Vec2, a, at)));
/** An oval. */
const oval = (r: number, long: number): Ring[] => [curve(r, 160, -Math.PI / 2, Math.PI / 2, [long / 2, 0]), curve(r, 160, Math.PI / 2, (3 * Math.PI) / 2, [-long / 2, 0]), box(-long / 2, r, long / 2, r + 160), box(-long / 2, -r - 160, long / 2, -r)];
const poly = (rings: Ring[]) => wasm.CrossSection.union(rings.map((r) => new wasm.CrossSection([r as Vec2[]], 'EvenOdd').add(new wasm.CrossSection([[...r].reverse() as Vec2[]], 'Positive'))));
/** How far the base of a building stands from the track: nothing of it within the gap, and something just past it. */
const clear = (track: Ring[], made: ReturnType<typeof fillBend>, gap: number, label: string) => {
  const base = footprint({ id: 'x', name: 'x', building: made.building, pose: made.pose } as Any) as Ring, road = poly(track);
  const near = (by: number) => road.offset(by, 'Round', 2, 200).intersect(poly([base])).area();
  assert.ok(near(gap - 0.5) < 0.5, label + ': ' + near(gap - 0.5) + ' mm² too near the track');
  assert.ok(near(gap + 3) > 5, label + ': it follows the track');
  // Where it is drawn is where it stands.
  assert.ok(poly([base]).intersect(poly([made.outline])).area() > poly([made.outline]).area() - 1, label + ': in its place');
};
const fair = (points: Vec2[], least: number, label: string) => {
  const turns = cornerTurns(points as Ring);
  assert.ok(turns.every((t) => Math.abs(t) >= 3 && Math.abs(t) <= 90 + 1e-6), label + ': corners');
  points.forEach((p, i) => { const q = points[(i + 1) % points.length]; assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= least - 0.02, label + ': walls'); });
};
const bendOf = (track: Ring[], i = 0): InfillTarget => ({ kind: 'bend', bend: infillBends(wasm, track)[i] });
const fill = (track: Ring[], target: InfillTarget, more: Partial<InfillSettings> = {}, taken: Ring[] = []) => {
  const settings = { ...infillStart(target, more.scale), ...more };
  return { settings, ...fillBend(wasm, { track, taken, target, settings }) };
};

test('the bends of a track: a hairpin of two pieces is one, and only the inside counts', () => {
  const bends = infillBends(wasm, hairpin(120));
  assert.equal(bends.length, 1);
  assert.ok(Math.abs(bends[0].radius - 120) < 0.3 && Math.abs(bends[0].to - bends[0].from - Math.PI) < 0.1);
  assert.equal(infillBends(wasm, oval(120, 300)).length, 2);
  assert.equal(infillBends(wasm, [box(0, 0, 400, 160)]).length, 0);
});
test('it follows the bend at the gap asked for, whichever way the bend lies, with straight walls of one length', () => {
  for (const r of [90, 150, 260]) for (const [a, at] of [[0, [0, 0]], [0.7, [300, -120]], [2.5, [-80, 900]], [-1.9, [5, 5]]] as [number, Vec2][]) for (const gap of [0, 10, 25]) {
    const track = hairpin(r, 400, a, at), label = r + ' ' + a + ' ' + gap, made = fill(track, bendOf(track), { gap });
    clear(track, made, gap, label);
    fair((made.building as Any).points, 12, label);
  }
});
test('deeper, narrower and rounder do what they say', () => {
  const track = hairpin(150), t = bendOf(track), size = (m: Any) => [m.building.width, m.building.depth];
  const a = size(fill(track, t, { deep: 60 })), b = size(fill(track, t, { deep: 120 })), wide = size(fill(track, t, { deep: 120, width: 140 }));
  assert.ok(Math.abs(b[1] - a[1] - 60) < 1.5, String([a, b]));
  assert.ok(Math.abs(wide[0] - 140) < 1);
  // As deep as the straights beside it, and on past the bend.
  assert.ok(Math.abs(size(fill(track, t, { deep: 300 }))[1] - 300) < 3);
  const walls = (n: number) => (fill(track, t, { deep: 137, walls: n }).building as Any).points.length;
  assert.ok(walls(4) < walls(8) && walls(8) < walls(16), [4, 8, 16].map(walls).join());
});
test('a shallow bend and a quarter turn have no ends too sharp to print', () => {
  for (const span of [1.1, Math.PI / 2, 2, 2.6]) for (const deep of [30, 60, 100]) {
    const track = [curve(200, 160, 0, span), box(-1, -1, -0.5, -0.5).map(([x, y]) => [x - 900, y]) as Ring], t = bendOf(track);
    const made = fill(track, t, { deep, width: 260 });
    fair((made.building as Any).points, 12, span + ' ' + deep);
    clear([track[0]], made, 10, span + ' ' + deep);
    // Its ends reach nearly as far as the bend does.
    if (span > 2.5 && deep > 30) assert.ok((made.building as Any).width > 0.8 * Math.min(260, 2 * Math.sqrt(187 ** 2 - (187 - deep) ** 2)), span + ' ' + deep + ' ' + (made.building as Any).width);
  }
});
test('a whole loop, with both its bends round and its straights straight', () => {
  const track = oval(110, 260), loop = trackLoops(wasm, track)[0], t: InfillTarget = { kind: 'loop', loop: loop as Any };
  const made = fill(track, t);
  clear(track, made, 10, 'oval');
  fair((made.building as Any).points, 12, 'oval');
  assert.match(why(() => fill(oval(110, 1400), { kind: 'loop', loop: trackLoops(wasm, oval(110, 1400))[0] as Any })), /at most 1200 mm.*Fill one of its bends/);
});
test('it keeps clear of what stands in the bend', () => {
  const track = hairpin(200), t = bendOf(track), hut = box(-20, -150, 40, -90);
  const made = fill(track, t, { deep: 190 }, [hut]);
  const base = footprint({ building: made.building, pose: made.pose } as Any) as Ring;
  assert.ok(poly([hut]).offset(9.5, 'Round', 2, 60).intersect(poly([base])).area() < 0.5);
  assert.match(why(() => fill(track, t, { deep: 190 }, [box(20, -30, 80, 30)])), /Something stands in the middle/);
  assert.match(why(() => fill(track, t, {}, [box(150, -30, 198, 30)])), /Something stands in this bend already/);
});
test('storeys, roofs, windows and a door, and every part prints, at every scale', () => {
  for (const scale of SCALES) for (const roof of ['flat', 'hip'] as const) {
    const track = hairpin(130), t = bendOf(track), made = fill(track, t, { scale, roof, storeys: 2 }), b = made.building as Any;
    assert.equal(b.scale ?? 32, scale);
    assert.equal(b.upper.length, 1);
    assert.ok(b.openings.filter((o: Any) => o.type === 'door').length === 1 && b.openings.length > 6 && b.upper[0].openings.length > 6, '1:' + scale);
    clear(track, made, made.settings.gap, '1:' + scale);
    buildingParts(wasm, b, scale + ' ' + roof);
  }
});
test('the two end walls of an L under a hip roof are the same: no seam through a corner', () => {
  const parts = buildGarage(wasm, validateBuilding({ kind: 'footprint', shape: 'L', width: 120, depth: 110, wing: 50, roofShape: 'hip', ridgeTiles: true, quoins: true }));
  const area = (id: string) => parts.find((p) => p.id === id)!.solid.surfaceArea();
  const ends = [area('edge-2'), area('edge-5')];
  parts.forEach((p) => p.solid.delete());
  assert.ok(Math.abs(ends[0] - ends[1]) < 1, ends.join(' and '));
});

test('a hip roof whose ridge runs over a short end wall leaves that wall in one piece', () => {
  for (const [r, deep] of [[130, 114], [130, 90], [200, 130], [160, 140]]) for (const walls of [6, 8, 10]) {
    const track = hairpin(r), ids = buildingParts(wasm, fill(track, bendOf(track), { scale: 24, roof: 'hip', deep, walls, windows: false, door: false }).building, r + ' ' + deep + ' ' + walls);
    assert.ok(ids.length > 10);
  }
});
test('a large one comes in parts that fit the plate, with a sawtooth roof too', () => {
  const track = hairpin(300), t = bendOf(track);
  for (const roof of ['flat', 'hip', 'sawtooth'] as const) buildingParts(wasm, fill(track, t, { roof, deep: 280, storeys: 1, walls: 12 }).building, 'large ' + roof);
});
test('what cannot be is refused with a value that works', () => {
  const track = hairpin(120), t = bendOf(track);
  const most = Number(/at most (\d+) in a half turn/.exec(why(() => fill(track, t, { walls: 32 })))![1]);
  assert.equal(most, mostWalls(107, 12));
  assert.equal(why(() => fill(track, t, { walls: most })), '');
  const gap = Number(/a gap of at most (\d+) mm/.exec(why(() => fill(track, t, { gap: 118 })))![1]);
  assert.ok(gap === 104 || gap === 105);
  assert.ok(!/gap/.test(why(() => fill(track, t, { gap, deep: 20 }))));
  assert.match(why(() => fill(track, t, { deep: 5 })), /20 to 1200 mm/);
  assert.match(why(() => fill(track, t, { storeys: 9 })), /1 to 4 storeys/);
  assert.match(why(() => fill(track, t, { height: 10 })), /30 to 180 mm high/);
  assert.match(why(() => fill(hairpin(220), t)), /no longer there/);
  assert.equal(withInfill(infillStart(t), 'fill-width', '').width, 0);
  assert.equal(withInfill(infillStart(t), 'fill-scale', '64').height, 30);
  assert.ok(INFILL.most === 1200);
});

test('the size of a shaped building is given in whole millimetres, with its storeys', () => {
  const b = { kind: 'footprint', shape: 'custom', width: 345.32, depth: 129.98, height: 56 } as never;
  assert.equal(sizeText(b), 'Drawn footprint · 345 × 130 mm');
  assert.equal(sizeText({ ...(b as object), upper: [{ height: 56 }] } as never), 'Drawn footprint · 345 × 130 mm · 2 storeys');
});
