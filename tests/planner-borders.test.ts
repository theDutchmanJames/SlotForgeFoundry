import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { createEngine } from '../src/engine.ts';
import { starterPack } from '../src/library-profile.ts';
import { packSpecialTrack, shelfSpecialsFor } from '../src/pack-specials.ts';
import { newLayout, endsOf, placeSource, reverseSection, surfaces, crossings } from '../src/planner-model.ts';
import { applyBorderChange, BORDER_WISH, bordersOf, borderSidesFor, checkBorderWish, planBorders, swapBorders } from '../src/planner-borders.ts';
import type { BorderMark, BorderWish } from '../src/planner-borders.ts';
import type { Defs, Layout, PieceDef } from '../src/planner-model.ts';

const wasm = await init();
wasm.setup();
const engine = createEngine(wasm),
  plate = { width: 450, depth: 450, margin: 0 },
  pack = starterPack(),
  stock = pack.pieces;
const straight = stock.findIndex(({ track }) => track.params.kind === 'straight'),
  corner = stock.findIndex(({ track }) => track.params.kind === 'curve');
// any: a piece recipe, built as the page has the worker build it
const built = (name: string, track: any): PieceDef =>
  ({ name, ...engine.plannerSource({ track, plate, autoFit: false }) }) as unknown as PieceDef;
const piece = (index: number, changes = {}) => {
  const { name, track } = structuredClone(stock[index]);
  Object.assign(track.params, { segments: 1, borderSegments: 1 }, changes);
  return built(name, track);
};
/** A layout of pieces laid end to end: 'S' a straight, 'L' and 'R' corners. */
function lay(run: string, changes: Record<string, object> = {}) {
  const defs: Defs = new Map([['s1', piece(straight, changes.S)], ['s2', piece(corner, changes.C)]]),
    layout = newLayout();
  for (const [id, d] of defs) layout.sources[id] = { name: d.name, track: d.track as Layout['sources'][string]['track'] };
  let end: string | null | undefined;
  for (const c of run) end = placeSource(layout, defs, c === 'S' ? 's1' : 's2', end, c === 'L' ? 'left' : 'right').end;
  return { layout, defs, stops: new Map<string, BorderMark>() };
}
type Laid = ReturnType<typeof lay>;
let serial = 100;
function apply(laid: Laid, wish: Partial<BorderWish>, chosen = laid.layout.nodes.map((n) => n.id)) {
  const { layout, defs, stops } = laid,
    full = { ...BORDER_WISH, ...wish },
    set = new Set(chosen);
  const { changes } = planBorders({ nodes: layout.nodes, defs, net: endsOf(layout, defs), chosen: set, from: layout.nodes[0].id, wish: full, markOf: (n) => stops.get(n.id) });
  for (const n of layout.nodes) {
    const change = changes.get(n.id);
    if (!change) continue;
    const old = defs.get(n.source)!,
      track = structuredClone(old.track);
    applyBorderChange(track.params, change);
    n.source = 's' + ++serial;
    defs.set(n.source, built(old.name, track));
    if (set.has(n.id)) stops.set(n.id, { width: full.width, middle: full.middle, stop: full.stop });
  }
}
/** The outlines of the borders at a joint: the free corners of the two borders that meet there. */
function gapsAtJoints({ layout, defs }: Laid) {
  const net = endsOf(layout, defs),
    rows = new Map(layout.nodes.map((n) => [n.id, n]));
  const reach = (id: string, xy: readonly number[], angle: number) => {
    const n = rows.get(id)!,
      def = defs.get(n.source)!;
    // How far this section's parts reach to the left and right at the joint.
    const across = [-Math.sin(angle), Math.cos(angle)];
    const parts = def.meshes.filter((m) => m.role === 'road' || m.role === 'border');
    let lo = 0, hi = 0;
    for (const part of parts)
      for (const loop of part.outline!)
        for (const q of loop) {
          const y = n.pose.flip ? -q[1] : q[1], c = Math.cos(n.pose.a), s = Math.sin(n.pose.a);
          const p = [n.pose.x + c * q[0] - s * y - xy[0], n.pose.y + s * q[0] + c * y - xy[1]];
          if (Math.abs(p[0] * Math.cos(angle) + p[1] * Math.sin(angle)) > 0.05) continue;
          const v = p[0] * across[0] + p[1] * across[1];
          if (Math.abs(v) > 200) continue;
          lo = Math.min(lo, v); hi = Math.max(hi, v);
        }
    return [lo, hi];
  };
  const out: { left: [number, number]; right: [number, number] }[] = [];
  for (const [key, mate] of net.joints) {
    const e = net.ends.find((x) => x.key === key)!;
    if (!e.out) continue;
    const a = reach(e.id, e.xy, e.angle), b = reach(mate.id, e.xy, e.angle);
    out.push({ left: [a[1], b[1]], right: [-a[0], -b[0]] });
  }
  return out;
}
const half = stock[straight].track.params.width / 2;
const near = (a: number, b: number) => Math.abs(a - b) < 0.06;

test('a border on the left stays on the left through left and right corners', () => {
  const laid = lay('SLSRRS');
  apply(laid, { side: 'left', width: 20, middle: 32 });
  const joints = gapsAtJoints(laid);
  assert.equal(joints.length, 5);
  for (const [i, { left, right }] of joints.entries()) {
    // Wide between the two corners that make one bend.
    const width = half + (i === 3 ? 32 : 20);
    assert.ok(near(left[0], width) && near(left[1], width), 'left meets: ' + left);
    assert.ok(near(right[0], half) && near(right[1], half), 'right is bare: ' + right);
  }
  // On a left-hand corner the left border is the inside one.
  const sides = laid.layout.nodes.map((n) => laid.defs.get(n.source)!.track.params.borderSide);
  assert.deepEqual(sides, ['outer', 'inner', 'outer', 'outer', 'outer', 'outer']);
});

test('the panel reads back what was set, on every section', () => {
  const laid = lay('SLRS');
  apply(laid, { side: 'right', width: 18, middle: 30, mount: 'tabs' });
  for (const n of laid.layout.nodes) {
    const def = laid.defs.get(n.source)!;
    const now = bordersOf(def.track.params, n.pose.flip, 1, laid.stops.get(n.id));
    assert.equal(now.side, 'right');
    assert.equal(now.width, 18);
    assert.equal(now.middle, 30);
    assert.equal(now.mount, 'tabs');
  }
});

test('a row of borders tapers where it stops, not at the open end of the track', () => {
  const laid = lay('SSSS'),
    ids = laid.layout.nodes.map((n) => n.id);
  apply(laid, { side: 'both', width: 20 }, ids.slice(2));
  const ends = (i: number) => laid.defs.get(laid.layout.nodes[i].source)!.track.params.borderEnds;
  assert.equal(ends(2)?.outer?.start?.shape, 'tapered');
  assert.equal(ends(2)?.inner?.start?.at, 0);
  assert.equal(ends(2)?.outer?.finish, undefined);
  assert.equal(ends(3), undefined);
  // The row runs on: the taper goes from the section that had it.
  apply(laid, { side: 'both', width: 20 }, [ids[1]]);
  assert.equal(ends(2), undefined);
  assert.equal(ends(1)?.outer?.start?.shape, 'tapered');
  // And comes back when the borders beside it are taken off.
  apply(laid, { side: 'none' }, [ids[1]]);
  assert.equal(ends(1), undefined);
  assert.equal(laid.defs.get(laid.layout.nodes[1].source)!.track.params.borderSide, 'none');
  assert.equal(ends(2)?.outer?.start?.shape, 'tapered');
});

test('cut square leaves the end of a row full width', () => {
  const laid = lay('SSS');
  apply(laid, { side: 'left', stop: 'square' }, [laid.layout.nodes[1].id]);
  assert.equal(laid.defs.get(laid.layout.nodes[1].source)!.track.params.borderEnds, undefined);
});

test('borders meet the width of a border that was already there', () => {
  const laid = lay('SSRS'),
    ids = laid.layout.nodes.map((n) => n.id);
  apply(laid, { side: 'left', width: 34, middle: 34 }, [ids[0]]);
  apply(laid, { side: 'left', width: 16, middle: 26 }, ids.slice(1));
  for (const { left } of gapsAtJoints(laid)) assert.ok(near(left[0], left[1]), String(left));
  const p = laid.defs.get(laid.layout.nodes[1].source)!.track.params;
  assert.deepEqual([p.borderEntry, p.borderExit], [34, 16]);
});

test('a corner cut into print segments keeps one border through its own cuts', () => {
  const laid = lay('SRS', { C: { segments: 3, borderSegments: 3 } });
  apply(laid, { side: 'both', width: 20, middle: 36 });
  assert.equal(laid.layout.nodes.length, 5);
  for (const { left, right } of gapsAtJoints(laid)) assert.ok(near(left[0], left[1]) && near(right[0], right[1]));
});

test('a piece turned over keeps its border on the same side of the road', () => {
  const laid = lay('SR');
  apply(laid, { side: 'left', width: 20, middle: 30 });
  const node = laid.layout.nodes[1],
    old = laid.defs.get(node.source)!;
  const track = structuredClone(old.track);
  applyBorderChange(track.params, swapBorders(track.params));
  reverseSection(laid.layout, laid.defs, node.id);
  node.source = 'turned';
  laid.defs.set('turned', built(old.name, track));
  assert.equal(track.params.borderSide, 'inner');
  assert.equal(bordersOf(track.params, node.pose.flip, 1).side, 'left');
  const [{ left, right }] = gapsAtJoints(laid);
  assert.ok(near(left[0], left[1]) && near(right[1], half));
});

test('a wide border that reaches another road is found as a crossing without room', () => {
  const laid = lay('RRRRRR');
  assert.equal(crossings(surfaces(laid.layout, laid.defs)).length, 0);
  const extra = placeSource(laid.layout, laid.defs, 's1');
  const loose = laid.layout.nodes.find((n) => n.id === extra.selected)!,
    first = laid.layout.nodes[0];
  // Beside the start of the bend, 30 mm from its road.
  loose.pose = { ...first.pose, y: first.pose.y + 2 * half + 30 };
  assert.equal(crossings(surfaces(laid.layout, laid.defs)).length, 0);
  apply(laid, { side: 'left', width: 60, middle: 60 }, [loose.id, first.id]);
  const hits = crossings(surfaces(laid.layout, laid.defs));
  assert.ok(hits.some((h) => !(h.clearance > 0) && [h.a, h.b].includes(loose.id)));
});

test('widths outside what can be printed are refused', () => {
  assert.throws(() => checkBorderWish({ ...BORDER_WISH, side: 'left', width: 0 }), /Border width/);
  assert.throws(() => checkBorderWish({ ...BORDER_WISH, side: 'left', middle: NaN }), /middle of corners/);
  assert.doesNotThrow(() => checkBorderWish({ ...BORDER_WISH, width: NaN }));
});

for (const [type] of shelfSpecialsFor(2).filter(([type]) => ['chicane', 'timing', 'duel', 'r0Crossover', 'diamond'].includes(type)))
  test('a ' + type + ' takes borders between two straights', () => {
    const laid = lay('S');
    laid.defs.set('s3', built(type, packSpecialTrack(pack as never, type)));
    laid.layout.sources.s3 = { name: type, track: laid.defs.get('s3')!.track as Layout['sources'][string]['track'] };
    const open = endsOf(laid.layout, laid.defs).open.at(-1)!.key;
    const at = placeSource(laid.layout, laid.defs, 's3', open);
    placeSource(laid.layout, laid.defs, 's1', at.end);
    apply(laid, { side: 'both', width: 20 });
    const p = laid.defs.get(laid.layout.nodes[1].source)!.track.params;
    assert.equal(p.borderSide, borderSidesFor(p).length === 2 ? 'both' : 'outer');
  });

test('the border stays wide through a bend of several corners', () => {
  const laid = lay('SRRRLS');
  apply(laid, { side: 'both', width: 20, middle: 34 });
  const widths = laid.layout.nodes.map((n) => {
    const p = laid.defs.get(n.source)!.track.params;
    return [p.borderEntry, p.borderApex, p.borderExit];
  });
  assert.deepEqual(widths, [[20, 20, 20], [20, 34, 34], [34, 34, 34], [34, 34, 20], [20, 34, 20], [20, 20, 20]]);
  for (const { left, right } of gapsAtJoints(laid)) assert.ok(near(left[0], left[1]) && near(right[0], right[1]));
});
