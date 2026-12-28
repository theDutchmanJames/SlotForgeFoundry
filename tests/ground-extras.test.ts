// More for the ground: other table shapes, ready-made looks, the filament it
// takes, paving that stops on a slope, and props on its plug holes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Module from 'manifold-3d';
import { GROUND_DEFAULTS, GROUND_TEXTURES, buildGround, checkGround, insideOf, isPaving, planGround, type Ground, type GroundSite } from '../src/geometry/ground.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { dropShape, flatRelief, saveRelief } from '../src/geometry/relief.ts';
import { PEGGED } from '../src/geometry/prop-pegs.ts';
import { SCALES } from '../src/geometry/model-scale.ts';
import { filamentText, groundNotes, groundPanel, groundSite, groundTint, liftOf, newGround, withField, type GroundPlan } from '../src/planner-ground.ts';
import { GROUND_LOOKS, lookOf, withLook } from '../src/ground-looks.ts';
import { holeAt, newProp, peggedOf, pegLengthOf, poseAt, propRow, propTool, propUnder, withPropTool } from '../src/planner-props.ts';
import { hillTool } from '../src/planner-hills.ts';
import { footprint, type LayoutBuilding } from '../src/planner-buildings.ts';
import type { Ring, Vec2, Wasm } from '../src/types.ts';

const wasm = (await Module()) as unknown as Wasm;
(wasm as unknown as { setup(): void }).setup();
const plate = { width: 220, depth: 220, margin: 5 };
const [W, D, R] = [360, 300, 60];
const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const track: Ring[] = [box(-R, -R, W + R, 0), box(-R, D, W + R, D + R), box(-R, 0, 0, D), box(W, 0, W + R, D)];
const site: GroundSite = { track, tops: [10, 10, 10, 10] };
const make = (set: Partial<Ground> = {}) => checkGround({ ...GROUND_DEFAULTS, id: 'g-1', name: 'Infield', at: [100, 100], texture: 'plain', ...set });
const plan = (g: Ground, at: GroundSite = site) => ({ id: g.id, taken: [], ...planGround(wasm, g, at, plate) }) as GroundPlan;
const using = <T>(g: Ground, at: GroundSite, work: (parts: ReturnType<typeof buildGround>) => T, opts = {}) => {
  const parts = buildGround(wasm, g, at, plate, opts);
  try { return work(parts); } finally { for (const p of parts) p.solid.delete(); }
};
const hills = (height = 40) => saveRelief(dropShape(flatRelief(), { shape: 'hill', at: [180, 150], size: 200, height, turn: 0 }));
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, what + ': ' + a + ' is not ' + b);

test('a table can be L-, U- or T-shaped, oval, rounded, or a shape of your own', () => {
  const table = { kind: 'outside', toTable: true, tableWidth: 1200, tableDepth: 900, tableCutWide: 300, tableCutDeep: 200, gap: 0 } as const, inner = (W + 2 * R) * (D + 2 * R);
  const of = (set: Partial<Ground>) => plan(make({ ...table, ...set }));
  near(of({}).area, 1200 * 900 - inner, 60, 'rectangle');
  for (const tableCorner of ['front-left', 'front-right', 'back-left', 'back-right'] as const) {
    const p = of({ tableShape: 'l', tableCorner });
    near(p.area, 1200 * 900 - 300 * 200 - inner, 60, tableCorner);
    const at: Vec2 = [W / 2 + (tableCorner.endsWith('left') ? -500 : 500), D / 2 + (tableCorner.startsWith('front') ? -400 : 400)];
    assert.equal(insideOf(p.outline)(at), false, tableCorner + ' is left out');
    assert.equal(insideOf(p.outline)([W - at[0], D - at[1]]), true, 'and the one across is there');
  }
  for (const tableSide of ['front', 'back', 'left', 'right'] as const) {
    near(of({ tableShape: 'u', tableSide }).area, 1200 * 900 - 300 * 200 - inner, 60, 'U ' + tableSide);
    near(of({ tableShape: 't', tableSide }).area, 1200 * 900 - 2 * 300 * 200 - inner, 60, 'T ' + tableSide);
    const out = { front: [0, -440], back: [0, 440], left: [-590, 0], right: [590, 0] }[tableSide];
    assert.equal(insideOf(of({ tableShape: 'u', tableSide }).outline)([W / 2 + out[0], D / 2 + out[1]]), false, 'the opening is at ' + tableSide);
    assert.equal(insideOf(of({ tableShape: 't', tableSide }).outline)([W / 2 + out[0], D / 2 + out[1]]), true, 'the narrow end is at ' + tableSide);
  }
  near(of({ tableShape: 'oval' }).area, (Math.PI * 1200 * 900) / 4 - inner, 900, 'oval');
  near(of({ tableRound: 100 }).area, 1200 * 900 - (4 - Math.PI) * 1e4 - inner, 200, 'rounded');
  assert.throws(() => of({ tableShape: 'l', tableCutWide: 1190 }), /at least 50 mm stays/);
  assert.throws(() => of({ tableShape: 't', tableCutWide: 590 }), /at least 50 mm stays/);
  // The oval of the table's own size leaves the corners of a track that is nearly as large outside.
  assert.equal(of({}).table!.off, false);
  assert.equal(of({ tableShape: 'oval', tableWidth: 520, tableDepth: 460 }).table!.off, true);
  // Your own shape begins as the one there is, and stays where it is.
  const l = make({ ...table, tableShape: 'l' }), own = withField(l, 'g-tableShape', 'own', plan(l));
  assert.equal(own.points.length, 6);
  near(plan(own).area, plan(l).area, 60, 'own');
  const oval = make({ ...table, tableShape: 'oval' }), flowing = withField(oval, 'g-tableShape', 'own', plan(oval));
  assert.equal(flowing.points.length, 8);
  near(plan(flowing).area / plan(oval).area, 1, 0.03, 'flowing');
  assert.throws(() => make({ ...table, tableShape: 'own', points: [] }), /at least three corners/);
  assert.throws(() => make({ tableShape: 'round' as never }), /Choose the table/);
});

test('ground from before these settings opens as the rectangle it was', () => {
  const old = JSON.parse(JSON.stringify(make({ kind: 'outside', toTable: true })));
  for (const k of ['tableShape', 'tableCutWide', 'tableCutDeep', 'tableCorner', 'tableSide', 'tableRound', 'pavedTo', 'slopeTexture']) delete old[k];
  assert.deepEqual(checkGround(old), make({ kind: 'outside', toTable: true }));
});

test('the filament is worked out close to what the pieces really take', () => {
  for (const [what, set] of Object.entries({ hollow: {}, solid: { hollow: false }, hills: { hills: hills() }, 'a pond': { height: 30, levelWithRoad: false, hills: saveRelief(dropShape(flatRelief(), { shape: 'pond', at: [180, 150], size: 150, height: 15, turn: 0 })) }, 'a step': { kind: 'area', points: [[600, 0], [900, 0], [900, 250], [600, 250]], levelWithRoad: false, height: 30, outer: 'step', outerWide: 40, outerFoot: 12 }, 'a slope': { kind: 'area', points: [[600, 0], [900, 0], [900, 250], [600, 250]], levelWithRoad: false, height: 30, outer: 'slope', outerWide: 50, outerFoot: 6 } } as Record<string, Partial<Ground>>)) {
    const g = make({ numbers: false, ...set }), { bulk } = plan(g), real = using(g, site, (parts) => parts.reduce((s, p) => s + p.solid.volume(), 0), { plain: true });
    assert.ok(Math.abs(bulk.volume / real - 1) < 0.07, what + ': ' + Math.round(bulk.volume) + ' for ' + Math.round(real));
    assert.ok(bulk.dense > 0 && bulk.dense <= bulk.volume, what);
  }
  assert.equal(filamentText({ volume: 100000, dense: 100000 }, { density: 1.24, infill: 15 }), '120 g');
  assert.equal(filamentText({ volume: 1100000, dense: 100000 }, { density: 1.24, infill: 100 }), '1.4 kg');
});

test('paving stops where a hill gets too steep, and something that grows goes on', () => {
  const kinds = (g: Ground) => using(g, site, (parts) => {
    const all = new Set<string>();
    for (const p of parts) {
      assert.equal(p.solid.status(), 'NoError');
      assert.equal(p.solid.decompose().length, 1);
      const m = p.solid.getMesh(), j = jointMarks(m as never);
      if (!j) continue;
      for (const k of [j.kind, ...(j.floors ?? [])]) all.add(k);
      assert.ok(groundTint(g, j).face >= 0);
    }
    return [...all].sort().join();
  });
  const small = { hills: hills(60), rockFrom: 90, textureScale: 150 };
  assert.equal(kinds(make({ ...small, texture: 'slabs' })), 'lawn,slabs');
  assert.equal(kinds(make({ ...small, texture: 'slabs', pavedTo: 90 })), 'slabs');
  assert.equal(kinds(make({ ...small, texture: 'slabs', slopeTexture: 'plain' })), 'slabs');
  assert.equal(kinds(make({ ...small, texture: 'earth' })), 'earth');
  assert.ok(isPaving('cobbles') && isPaving('decking') && !isPaving('gravel') && !isPaving('lawn'));
  assert.throws(() => make({ slopeTexture: 'cobbles' }), /texture for slopes/);
});

const put = (entry: LayoutBuilding, p: GroundPlan, at: Vec2, flip = false) => ({ ...entry, pose: poseAt(entry, at, p.outline, track, flip) });
const withProps = (g: Ground, props: LayoutBuilding[]) => { const at = { ...site, ...groundSite([], props), track, tops: site.tops, highs: undefined, lows: undefined } as GroundSite; return { at, plan: plan(g, at) }; };

test('every prop with pegs stands on a plug hole: its own holes are made, and nothing is in their way', () => {
  const g = make({ plugs: 'track', plugInset: 16, plugEvery: 60 }), bare = plan(g);
  // Not those in a corner: something wide would stick out there.
  bare.plugs = bare.plugs.filter(([x, y]) => (x > 45 && x < W - 45) || (y > 45 && y < D - 45));
  const all = plan(g).plugs.length;
  let tried = 0;
  for (const scale of SCALES) {
    const props: LayoutBuilding[] = [];
    PEGGED.forEach((type) => {
      let entry: LayoutBuilding;
      try { entry = newProp({ type, scale }, 'b-' + type); } catch (e) { assert.match((e as Error).message, /too small for a peg/); return; }
      // One at every second hole, as many as there is room for.
      const hole = bare.plugs[(props.length * 2) % bare.plugs.length], turned = put(entry, bare, hole);
      if (props.length * 2 < bare.plugs.length) props.push(turned);
      tried++;
      // The middle of its pegs is on the hole, and its front looks at the track.
      const { pegs } = peggedOf(turned)!, m = pegs.reduce((s, q) => [s[0] + q[0] / pegs.length, s[1] + q[1] / pegs.length], [0, 0]);
      near(m[0], hole[0], 1e-6, type); near(m[1], hole[1], 1e-6, type);
    });
    const { at, plan: made } = withProps(g, props);
    assert.deepEqual(made.missed, [], '1:' + scale);
    assert.equal(made.stands.length, props.length);
    assert.ok(made.plugs.length < all, 'the plug hole under a prop is gone');
    using(g, at, (parts) => {
      const whole = wasm.Manifold.union(parts.map((p) => p.solid));
      for (const e of props) {
        const p = peggedOf(e)!;
        for (const [x, y] of p.pegs) {
          const peg = wasm.Manifold.cylinder(p.deep, p.wide / 2 - 0.1, p.wide / 2 - 0.1, 24).translate([x, y, 10 - p.deep + 0.02]), round = wasm.Manifold.cylinder(1, p.wide / 2 + 0.9, p.wide / 2 + 0.9, 24).translate([x, y, 8.5]);
          assert.ok(whole.intersect(peg).volume() < 1e-3, e.name + ' has room for its peg');
          assert.ok(whole.intersect(round).volume() > round.volume() * 0.3, e.name + ' has a wall round it');
        }
      }
      for (const p of parts) assert.equal(p.solid.decompose().length, 1);
    }, { plain: true });
  }
  assert.ok(tried > 100, String(tried));
});

test('a prop faces the track, or away from it, on the straight and beside a bend', () => {
  const g = make({ plugs: 'track' }), p = plan(g), lamp = newProp({ type: 'crash-barrier', scale: 32 }, 'b-1');
  const front = (e: LayoutBuilding): Vec2 => [Math.sin(e.pose.a), -Math.cos(e.pose.a)];
  const low = front(put(lamp, p, [180, 6]));
  near(low[1], -1, 1e-6, 'to the road below'); near(front(put(lamp, p, [180, 6], true))[1], 1, 1e-6, 'its back to it');
  near(front(put(lamp, p, [6, 150]))[0], -1, 1e-6, 'to the road at the left');
});

test('the kerb makes way for a prop, and stays beside it', () => {
  const g = make({ kerb: 5, kerbHeight: 0.8 }), e = put(newProp({ type: 'barrier', scale: 32 }, 'b-1'), plan(g), [180, 6]), { at, plan: made } = withProps(g, [e]);
  assert.equal(made.stands.length, 1);
  using(g, at, (parts) => {
    const all = wasm.Manifold.union(parts.map((p) => p.solid)), foot = new wasm.CrossSection([footprint(e) as Ring], 'NonZero').extrude(5).translate([0, 0, 10.01]);
    assert.ok(all.intersect(foot).volume() < 1e-3);
    assert.ok(all.boundingBox().max[2] > 10.7, 'the kerb is there');
  }, { plain: true });
});

test('on a hill the ground is level under a prop, at the height it has there', () => {
  const g = make({ hills: hills(30), rockFrom: 90, height: 14, levelWithRoad: false }), bare = plan(g), e = put(newProp({ type: 'railing', scale: 32 }, 'b-1'), bare, [180, 110]), { at, plan: made } = withProps(g, [e]);
  assert.equal(made.stands.length, 1);
  const z = made.stands[0].z;
  assert.ok(z > 20 && z < 44, String(z));
  near(liftOf(e, [g], new Map([[g.id, made]])), z - pegLengthOf(e), 1e-9, 'it stands on it');
  const ring = peggedOf(e)!.ring, mid = ring.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]);
  using(g, at, (parts) => {
    const all = wasm.Manifold.union(parts.map((p) => p.solid));
    for (const q of ring) {
      const [x, y] = [mid[0] + (q[0] - mid[0]) * 0.7, mid[1] + (q[1] - mid[1]) * 0.8] /* clear of its holes, near the ends */;
      const top = all.intersect(wasm.Manifold.cube([0.4, 0.4, 200]).translate([x - 0.2, y - 0.2, 0])).boundingBox().max[2];
      near(top, z, 0.35, 'level at its corner');
    }
    for (const [x, y] of peggedOf(e)!.pegs) assert.ok(all.intersect(wasm.Manifold.cylinder(4, 1, 1, 16).translate([x, y, z - 4.4])).volume() < 0.05, 'its hole goes up with the hill');
  }, { plain: true });
});

test('a prop that cannot stand there says why, and the others do', () => {
  const g = make({ plugs: 'track' }), p = plan(g), lamp = (id: string, at: Vec2) => put(newProp({ type: 'street-lamp', scale: 32 }, id), p, at);
  assert.deepEqual(withProps(g, [lamp('b-1', [180, 1.5]), lamp('b-2', [180, 60]), lamp('b-3', [180, 61])]).plan.missed, [{ id: 'b-1', why: 'edge' }, { id: 'b-3', why: 'prop' }]);
  assert.deepEqual(withProps(make({ levelWithRoad: false, height: 4 }), [lamp('b-1', [180, 60])]).plan.missed, [{ id: 'b-1', why: 'thin' }]);
  const fenced = make({ fence: 'picket', fenceOn: 'track' }), hole = plan(fenced).fence.pegs[0];
  assert.deepEqual(withProps(fenced, [lamp('b-1', hole)]).plan.missed, [{ id: 'b-1', why: 'fence' }]);
  // Beside the ground it is nobody's.
  const { plan: none } = withProps(g, [lamp('b-1', [900, 900])]);
  assert.equal(none.stands.length + none.missed.length, 0);
});

test('a whole row: on the free holes, clear of each other, and one is found again under a click', () => {
  const g = make({ plugs: 'track', plugEvery: 30 }), p = plan(g), ids = () => 'b-' + crypto.randomUUID();
  const { props, left } = propRow({ ...propTool(), type: 'barrier' }, p, track, [], ids, 400);
  assert.ok(props.length > 10 && left > 0);
  assert.equal(props.length + left, p.plugs.length);
  const made = withProps(g, props).plan;
  assert.equal(made.stands.length, props.length);
  assert.equal(made.missed.length, 0);
  assert.equal(propRow({ ...propTool(), type: 'street-lamp', every: 2 }, p, track, [], ids, 400).props.length, Math.ceil(p.plugs.length / 2));
  assert.equal(propRow({ ...propTool(), type: 'street-lamp' }, p, track, [], ids, 3).props.length, 3);
  assert.equal(propRow({ ...propTool(), type: 'barrier' }, p, track, props, ids, 400).props.length, 0, 'not over those there are');
  const mid = footprint(props[3]).reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]) as Vec2;
  assert.equal(propUnder(props, mid)?.id, props[3].id);
  assert.deepEqual(holeAt(p, [p.plugs[0][0] + 3, p.plugs[0][1]], 12), p.plugs[0]);
  assert.equal(holeAt(p, [180, 150], 12), null);
  assert.match(groundNotes(g, made, [{ name: 'Crowd barrier', count: 12 }]), /12 × Crowd barrier/);
  assert.throws(() => withPropTool(propTool(), 'p-every', '0'), /1 to 20/);
  assert.equal(withPropTool(propTool(), 'p-type', 'nothing').type, 'street-lamp');
});

test('every look can be made for every kind of ground, and is known again', () => {
  const kinds: Partial<Ground>[] = [{}, { kind: 'outside', width: 90 }, { kind: 'area', points: [[600, 0], [900, 0], [900, 300], [600, 300]] }];
  for (const set of kinds)
    for (const look of GROUND_LOOKS) {
      // What was there before leaves nothing behind; its place and its gap stay.
      const was = make({ ...set, gap: 1.2, wear: 70, fence: 'mesh', face: 'brick', height: 9 }), g = withLook(was, look.id, plan(was).outline), p = plan(g);
      assert.ok(GROUND_TEXTURES.some(([id]) => id === g.texture));
      assert.equal(g.gap, 1.2); assert.equal(g.height, 9); assert.equal(g.face, 'plain');
      if (look.hills && set.kind !== 'outside') assert.ok(g.hills, look.id + ' has hills');
      if (!look.hills || g.hills) assert.equal(lookOf(g), look.id);
      if (g.fence !== 'none') assert.ok(p.fence.places.length > 3, look.id + ' has a fence on ' + (set.kind ?? 'inside'));
      assert.match(groundPanel(g, p, { hill: hillTool(), prop: propTool(), filament: { density: 1.24, infill: 100 }, nameOf: () => 'x' }, null), /Ready-made looks[\s\S]*of filament at 15 % infill, or [\d.]+ k?g printed solid/);
    }
  const painted = make({ hills: hills(20) });
  assert.deepEqual(withLook(painted, 'hillside', []).hills, painted.hills, 'hills you painted stay');
  assert.equal(lookOf(make({ texture: 'lawn', wear: 12 })), null);
  assert.equal(newGround([], 'Infield', { kind: 'inside', at: [0, 0] }).pavedTo, 15);
});
