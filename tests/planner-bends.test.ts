// Fit to this bend: the bend beside a building that can follow one is found over all
// the pieces it is made of, and the building stands evenly along it, outside
// or inside, clear of the track.
import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { createEngine } from '../src/engine.ts';
import { starterPack } from '../src/library-profile.ts';
import { newLayout, placeSource, surfaces, type PieceDef, type Placed } from '../src/planner-model.ts';
import { bendBeside, canBend, fitBend } from '../src/planner-bends.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { GAP, footprint, layoutBuilding, overlap, shapeOf, sizeText, snapPose, toPlan, type BuildingPose } from '../src/planner-buildings.ts';
import { validateBuilding } from '../src/geometry/building.ts';
import type { Ring, Vec2 } from '../src/types.ts';

const wasm = await init();
wasm.setup();
const engine = createEngine(wasm),
  stock = starterPack().pieces;
const piece = (index: number) => {
  const { name, track } = structuredClone(stock[index]);
  return { name, ...engine.plannerSource({ track, plate: { width: 450, depth: 450, margin: 0 } }) } as unknown as PieceDef;
};
/** A straight, so many corners of the starter set to the left, a straight: its outlines. */
const track = (corner: number, count: number): Ring[] => {
  const defs = new Map([['s', piece(0)], ['c', piece(corner)]]),
    layout = newLayout();
  for (const [id, d] of defs) layout.sources[id] = { name: d.name, track: d.track };
  let at: Placed = placeSource(layout, defs, 's', undefined as never, undefined as never);
  for (let i = 0; i < count; i++) at = placeSource(layout, defs, 'c', at.end, 'left');
  placeSource(layout, defs, 's', at.end, undefined as never);
  return surfaces(layout, defs).flatMap((r) => r.polys);
};
const wall = { kind: 'freewall', length: 150 },
  stand = { kind: 'grandstand', rows: 4, length: 200 };
const placed = (building: object, pose: BuildingPose) => layoutBuilding({ name: 'Test', building }, pose, 'b-1');
const box = (loops: Ring[]) => loops.flat().reduce(([l, b, r, t], [x, y]) => [Math.min(l, x), Math.min(b, y), Math.max(r, x), Math.max(t, y)], [1e9, 1e9, -1e9, -1e9]);
/** The least distance from a point to the outlines. */
const away = (p: readonly number[], loops: Ring[]) =>
  Math.min(...loops.flatMap((loop) => loop.map((a, i) => {
    const b = loop[(i + 1) % loop.length], dx = b[0] - a[0], dy = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  })));
/** The corner found from a point far out on its far side: its two edges. */
const cornerOf = (loops: Ring[]) => {
  const [l, b, r, t] = box(loops);
  for (let i = 0; i <= 40; i++) {
    const found = bendBeside([r - ((r - l) * i) / 40, b], loops, 400) ?? bendBeside([r, b + ((t - b) * i) / 40], loops, 400);
    if (found?.outside) return found;
  }
  throw Error('no corner');
};
const on = (c: Vec2, r: number, a: number): Vec2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];

for (const [corner, count, middle] of [[4, 3, 300], [5, 2, 500], [6, 3, 700]] as const)
  test('a bend of ' + count + ' corners of ' + middle + ' mm: a wall and a stand fitted outside and inside it', () => {
    const loops = track(corner, count),
      outer = cornerOf(loops);
    const turn = ((outer.to - outer.from) * 180) / Math.PI;
    assert.ok(Math.abs(turn - 30 * count) < 0.6, 'the whole bend, over its pieces: ' + turn);
    assert.ok(outer.radius > middle + 50 && outer.radius < middle + 200, 'its outer edge: ' + outer.radius);
    const mid = (outer.from + outer.to) / 2;
    const inner = bendBeside(on(outer.centre, 2 * middle - outer.radius - 5, mid), loops, 60)!;
    assert.equal(inner.outside, false);
    assert.ok(Math.hypot(inner.centre[0] - outer.centre[0], inner.centre[1] - outer.centre[1]) < 0.1, 'one centre');
    const others = [{ ...stand, raised: 35, stairs: 'both', railings: true, benchStyle: 'wood' }, { ...stand, build: 'frames', benchStyle: 'wood' }, { kind: 'bench' }, { kind: 'billboard', style: 'hoarding', height: 25, clearance: 0 }, { kind: 'platform', depth: 70 }, { kind: 'rockgallery', shelter: false }];
    for (const building of [...others, wall, stand, { ...wall, texture: 'rock', thick: 14, pillars: false }, { ...stand, roof: 'canopy' }])
      for (const edge of [outer, inner]) {
        const s = edge.outside ? 1 : -1;
        // Inside the tightest corner there is no room for a stand's rows.
        if (['grandstand', 'platform'].includes(building.kind) && !edge.outside && middle === 300) continue;
        // Its front towards the track, 30 mm from it, off the middle of the bend.
        const entry = placed(building, { x: 0, y: 0, a: mid + 0.1 - (s * Math.PI) / 2 }),
          f = toPlan(entry, shapeOf(entry.building).front!.p),
          to = on(edge.centre, edge.radius + s * 30, mid + 0.1);
        entry.pose = { ...entry.pose, x: to[0] - f[0], y: to[1] - f[1] };
        const fitted = fitBend(entry, loops, 320),
          label = building.kind + (edge.outside ? ' outside' : ' inside');
        assert.ok(fitted.clear && overlap({ ...entry, ...fitted }, loops) < 0.5, label + ' is clear of the track');
        // As much of a long bend as a row of benches, a platform or a cutting can fill.
        const short = ['bench', 'platform', 'rockgallery'].includes(building.kind);
        assert.ok(short ? fitted.angle > 25 : fitted.whole && Math.abs(fitted.angle - turn) < 0.6, label + ' covers all of it: ' + fitted.angle);
        const { curve, front } = shapeOf(fitted.building);
        validateBuilding(structuredClone(fitted.building));
        assert.equal(curve!.inward, edge.outside, label + ' faces the track');
        const at = { building: fitted.building, pose: fitted.pose };
        // One gap from end to end, 1 mm to 2.5; more in the middle of straight sections outside a bend, or at their joints inside it.
        const flat = building.kind === 'freewall' || building === stand || 'roof' in building ? 0 : 5;
        for (const share of [-0.48, -0.25, 0, 0.25, 0.48]) {
          const a = Math.atan2(curve!.dir[1], curve!.dir[0]) + share * curve!.angle;
          const gap = away(toPlan(at, on(curve!.centre, curve!.near, a)), loops);
          assert.ok(gap > GAP - 0.35 && gap < 2.5 + flat, label + ' at ' + share + ': ' + gap);
        }
        assert.ok(away(toPlan(at, front!.p), loops) < 2.5 + flat, label + ': the middle of its front too');
        // Fitted again it stays as it is, and it can be told to cover less.
        const again = fitBend(at, loops, 320);
        assert.ok(Math.hypot(again.pose.x - fitted.pose.x, again.pose.y - fitted.pose.y) < 0.05 && again.radius === fitted.radius, label + ' twice');
        const less = fitBend(at, loops, 320, 20);
        assert.equal(less.angle, 20);
        assert.equal(less.whole, false);
        assert.ok(less.clear);
      }
  });

test('a hairpin is covered up to half a circle, and a long bend as far as a building goes', () => {
  const loops = track(6, 8), // 240 degrees
    outer = cornerOf(loops),
    entry = placed(wall, { x: 0, y: 0, a: (outer.from + outer.to) / 2 - Math.PI / 2 }),
    f = toPlan(entry, shapeOf(entry.building).front!.p),
    to = on(outer.centre, outer.radius + 10, (outer.from + outer.to) / 2);
  entry.pose = { ...entry.pose, x: to[0] - f[0], y: to[1] - f[1] };
  const got = fitBend(entry, loops, 320);
  assert.equal(got.whole, false);
  const long = (got.building as unknown as { length: number }).length;
  assert.ok(long <= 2000 && long > 1990, String(long));
  assert.ok(got.clear);
  // A stand no longer than one can be: it opens again from the file.
  const seats = fitBend({ ...entry, building: placed(stand, entry.pose).building }, loops, 320);
  validateBuilding(seats.building);
});

test('a straight has no bend; what cannot be bent says so', () => {
  const road: Ring[] = [[[0, 0], [400, 0], [400, 100], [0, 100]]];
  const entry = placed(wall, { x: 200, y: 120, a: 0 });
  assert.equal(bendBeside([200, 110], road, 300), null);
  assert.throws(() => fitBend(entry, road, 320), /no bend within 320 mm/);
  assert.equal(canBend(placed({ ...wall, plan: 'corner' }, entry.pose).building), false);
  const loops = track(5, 2),
    outer = cornerOf(loops),
    at = on(outer.centre, outer.radius + 40, (outer.from + outer.to) / 2);
  const raised = placed({ kind: 'grandstand', rows: 4, length: 200, stairs: 'left' }, { x: at[0], y: at[1], a: (outer.from + outer.to) / 2 - Math.PI / 2 });
  assert.ok(fitBend(raised, loops, 320).clear, 'a stand with a staircase follows it too');
  for (const other of [{ kind: 'billboard' }, { kind: 'marshalpost' }, {}]) assert.equal(canBend(placed(other, raised.pose).building), false);
  assert.throws(() => fitBend({ ...raised, building: placed(wall, raised.pose).building }, loops, 320, 2), /Cover between 5 and 180/);
});

test('a rock gallery fitted to a bend stands over the road, its rock along the border and its pillars clear', () => {
  const loops = track(5, 2),
    outer = cornerOf(loops),
    mid = (outer.from + outer.to) / 2;
  const inner = bendBeside(on(outer.centre, 1000 - outer.radius - 5, mid), loops, 60)!;
  for (const edge of [outer, inner]) {
    const s = edge.outside ? 1 : -1,
      entry = placed({ kind: 'rockgallery', length: 200 }, { x: 0, y: 0, a: mid - (s * Math.PI) / 2 }),
      f = toPlan(entry, shapeOf(entry.building).front!.p),
      to = on(edge.centre, edge.radius + s * 12, mid);
    entry.pose = { ...entry.pose, x: to[0] - f[0], y: to[1] - f[1] };
    const fitted = fitBend(entry, loops, 320),
      g = fitted.building as unknown as { span: number; bend: string; radius: number };
    assert.ok(fitted.clear, 'clear of the track');
    assert.equal(g.bend, edge.outside ? 'in' : 'out');
    assert.ok(Math.abs(g.radius - edge.radius) < 5, 'its rock by the border');
    assert.ok(g.span > Math.abs(outer.radius - inner.radius), 'its road as wide as the track: ' + g.span);
  }
});

test('a curved wall dropped by the track stands clear of it', () => {
  const road: Ring[] = [[[0, 0], [800, 0], [800, 100], [0, 100]]];
  const entry = placed({ kind: 'freewall', plan: 'curve', radius: 300, angle: 90 }, { x: 400, y: 150, a: 0 });
  const f = toPlan(entry, shapeOf(entry.building).front!.p);
  entry.pose.y += 130 - f[1];
  const pose = snapPose(entry, road)!;
  assert.ok(pose, 'it snaps');
  assert.ok(overlap({ ...entry, pose }, road) < 0.5);
  assert.ok(Math.min(...footprint({ ...entry, pose }).map((p) => p[1])) < 103, 'its ends just clear of the border');
});

test('every standard building has a size to list', () => {
  for (const p of BUILDING_PRESETS) assert.doesNotMatch(sizeText(validateBuilding(p.building)), /NaN|undefined/, p.id);
});
