// Long bridges: the parts, how they fit together, and a bridge in a layout.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { createEngine } from '../src/engine.ts';
import { SolidWorkshop } from '../src/geometry/solids.ts';
import { FACES, pillarsFor, pillarsOf, settingsFor, STONE_BRIDGE, stoneSag, TRUSS_DEFAULTS, trussBridge, trussCuts, trussNotes, validateBridges, validateTruss, type BridgeRun, type TrussSettings } from '../src/geometry/truss-bridge.ts';
import { archBetween } from '../src/geometry/stone-fascia.ts';
import { angleOf, bridgeKind, bridgePanel, bridgeStates, bridgeSteps, chainOf, liftChain, runOf, tidyBridges, underTruss } from '../src/planner-bridge.ts';
import { newLayout, placeSource, setElevation, surfaces, validateLayout, type Layout, type PieceDef } from '../src/planner-model.ts';
import { colourRole } from '../src/viewport.ts';
import { defaultTrack, trackParameters } from '../src/track.ts';

const wasm = await Module();
wasm.setup();
const engine = createEngine(wasm), plate = { width: 200, depth: 200, margin: 0 };
const run = (deg = 12, more: Partial<BridgeRun> = {}): BridgeRun => ({ joints: [0, 200, 400, 600, 800, 1000], origin: [0, 0], angle: 0, start: 0, slope: Math.tan((deg * Math.PI) / 180), left: 70, right: 70, high: 12, ...more });
const kind = (more: Partial<TrussSettings> = {}): TrussSettings => ({ ...TRUSS_DEFAULTS, ...more });

const stone = (more: Partial<TrussSettings> = {}): TrussSettings => kind({ ...STONE_BRIDGE, ...more });
const face = (truss: string, more: Partial<TrussSettings> = {}): TrussSettings => kind({ truss, ...settingsFor(truss), ...more });
const tries: [string, BridgeRun, TrussSettings][] = [
  ['steel, 12 degrees', run(), kind()],
  ['timber on stone, 30 degrees', run(30), kind({ truss: 'timber', pillar: 'pier', size: 22, every: 1 })],
  ['a railing on columns, level', run(0, { start: 80 }), kind({ place: 'above', pillar: 'columns', every: 3 })],
  ['a girder, turned on the table', run(8, { angle: 2.1, origin: [300, -120], start: 40, left: 55, right: 80 }), kind({ truss: 'plate' })],
  ['stone arches, 12 degrees', run(12, { start: 40, joints: [0, 160, 320, 480] }), stone()],
  ['steep stone, turned on the table', run(30, { angle: 2.1, origin: [300, -120], left: 55, right: 80, joints: [0, 170, 340, 510] }), stone({ stone: 'rubble', arch: 'pointed', parapet: 0 })],
  ['low brick arches over two joints', run(4, { joints: [0, 200, 400, 600, 800] }), stone({ every: 2, stone: 'brick', arch: 'flat' })],
  ['level stone, wide arches cut for the plate', run(0, { start: 150, joints: [0, 350, 700] }), stone({ stones: 150, face: 3 })],
  ['wooden arches on timber frames', run(8, { start: 60, joints: [0, 200, 400, 600] }), face('wood')],
  ['steep wood without braces, turned on the table', run(28, { angle: 2.1, origin: [300, -120], left: 55, right: 80, joints: [0, 170, 340, 510] }), face('wood', { brace: 'none', stones: 140, parapet: 0 })],
  ['riveted steel on steel frames', run(8, { start: 60, joints: [0, 200, 400, 600] }), face('iron')],
  ['level steel on stone piers', run(0, { start: 170, joints: [0, 170, 340, 510, 680] }), face('iron', { pillar: 'pier', arch: 'flat', brace: 'single', face: 3, parapet: 14 })],
  ['low steel, only just off the table', run(3, { joints: [0, 200, 400] }), face('iron', { stones: 70 })],
  ['pillars alone', run(10), kind({ truss: 'none', pillar: 'columns' })],
];
for (const [name, r, t] of tries)
  test(name + ': every part is whole, fits the others and the road, and lies flat on the plate', () => {
    const work = new SolidWorkshop(wasm);
    try {
      const parts = trussBridge(work, r, t, plate), c = Math.cos(r.angle), s = Math.sin(r.angle);
      assert.equal(new Set(parts.map((p) => p.id)).size, parts.length);
      const road = r.joints.slice(1).map((b, i) => {
        const a = r.joints[i], level = work.own(work.own(wasm.Manifold.cube([b - a, r.left + r.right, r.high])).translate([a, -r.right, 0])), up = work.own(level.transform([1, 0, r.slope, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, r.start, 1]));
        return work.own(work.own(up.rotate([0, 0, (r.angle * 180) / Math.PI])).translate([r.origin[0], r.origin[1], 0]));
      });
      const boxes = parts.map((p) => p.solid.boundingBox());
      parts.forEach((p, i) => {
        assert.equal(p.solid.status(), 'NoError', p.id);
        assert.equal(p.solid.decompose().map((x) => work.own(x)).length, 1, p.id + ' is one piece');
        assert.ok(boxes[i].min[2] > -1e-6, p.id + ' stays above the table');
        for (const slab of road) assert.ok(work.and(slab, p.solid).volume() < 0.5, p.id + ' in the road');
        for (let j = i + 1; j < parts.length; j++) {
          if ([0, 1, 2].some((k) => boxes[i].min[k] > boxes[j].max[k] || boxes[j].min[k] > boxes[i].max[k])) continue;
          const v = work.and(p.solid, parts[j].solid).volume();
          assert.ok(v < 1, p.id + ' in ' + parts[j].id + ': ' + v);
        }
        p.printPose!((solid) => {
          const { min, max } = solid.boundingBox(), low = solid.slice(min[2] + 0.05), size = [max[0] - min[0], max[1] - min[1]].sort((a, b) => a - b);
          assert.ok(low.area() > (p.id.includes('pillar') ? 40 : 60), p.id + ' stands on ' + low.area());
          assert.ok(size[1] <= 200.5 || /head|beam|foot/.test(p.id), p.id + ' is ' + size[1] + ' long');
          if (/pillar/.test(p.id)) assert.ok(max[2] - min[2] <= t.tall + 0.1, p.id + ' is too tall');
          low.delete();
        }, true);
      });
      // The feet stay under the bridge: the next piece has supports of its own.
      for (const p of parts.filter((q) => /foot/.test(q.id))) { const mesh = p.solid.getMesh(); for (let i = 0; i < mesh.numVert; i++) { const x = mesh.vertProperties[i * mesh.numProp] - r.origin[0], y = mesh.vertProperties[i * mesh.numProp + 1] - r.origin[1], along = x * c + y * s; assert.ok(along > -0.01 && along < 1000.01, p.id); } }
      // Under every joint lies a head or a beam, right against the road.
      const under = parts.filter((p) => /head|beam/.test(p.id)).length, high = r.joints.filter((x) => r.start + r.slope * x > 12).length;
      if (t.truss !== 'none') assert.ok(under >= high, under + ' for ' + high);
      for (const p of parts.filter((q) => /head|beam/.test(q.id))) {
        const { min, max } = p.solid.boundingBox(), x = (min[0] + max[0]) / 2, y = (min[1] + max[1]) / 2, along = (x - r.origin[0]) * c + (y - r.origin[1]) * s;
        const hit = p.solid.rayCast([x, y, 2000], [x, y, -5])[0];
        assert.ok(Math.abs(hit.position[2] - (r.start + r.slope * along)) < 0.05, p.id + ' meets the road');
      }
    } finally { work.close(); }
  });
test('pillars: both ends and every so many; one without room is left out, and that is said', () => {
  const high = run(0, { start: 100 });
  assert.deepEqual(pillarsOf(high, kind({ every: 1 })).stands, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(pillarsOf(high, kind({ every: 2 })).stands, [0, 2, 4, 5]);
  assert.deepEqual(pillarsOf(high, kind({ every: 3 })).stands, [0, 3, 5]);
  const some = pillarsOf({ ...high, blocked: [2] }, kind({ every: 2 }));
  assert.deepEqual([some.stands, some.missing, Math.max(...some.spans)], [[0, 4, 5], [2], 800]);
  assert.match(trussNotes({ ...high, blocked: [2] }, kind()).join(' '), /One pillar has no room.*longest span is 800 mm/);
  assert.match(trussNotes(run(30), kind()).join(), /climbs at 30°/);
  assert.deepEqual(trussNotes(run(5), kind()), []);
  for (const each of [60, 135, 200, 350]) {
    const r = run(10, { joints: Array.from({ length: 7 }, (_, i) => i * each) }), cuts = [0, ...trussCuts(r, kind(), 200), 6 * each];
    cuts.slice(1).forEach((x, i) => assert.ok((x - cuts[i]) * Math.hypot(1, r.slope) <= 200 && x - cuts[i] > 25, each + ': ' + cuts));
  }
  for (const bad of [{ depth: 5 }, { every: 1.5 }, { truss: 'glass' }, { truss: 'none', pillar: 'none' }, { tall: NaN }]) assert.throws(() => validateTruss(kind(bad as never)));
});

const straight = trackParameters({ ...defaultTrack(), kind: 'straight', length: 200 }), corner = trackParameters({ ...defaultTrack(), kind: 'curve', radius: 220, angle: 45 });
const source = (name: string, params: object) => ({ name, ...engine.plannerSource({ track: { params, plan: null }, plate, autoFit: false } as never) }) as unknown as PieceDef;
const defs = new Map([['s1', source('Straight', straight)], ['s2', source('Corner', corner)]]);
/** Straights in a row with a corner at each end. */
function layoutOf(n = 5) {
  const layout = newLayout() as Layout;
  for (const [id, def] of defs) layout.sources[id] = { name: def.name, track: def.track };
  let at = placeSource(layout, defs, 's2');
  for (let i = 0; i < n; i++) at = placeSource(layout, defs, 's1', at.end);
  placeSource(layout, defs, 's2', at.end);
  return { layout, row: layout.nodes.filter((q) => q.source === 's1').map((q) => q.id) };
}
test('in a layout: a row of straights climbs in one line, and the bridge stands under it', () => {
  const { layout, row } = layoutOf(), chain = chainOf(layout, defs, row);
  assert.deepEqual([chain.ids.length, Math.round(chain.length)], [5, 1000]);
  liftChain(layout, defs, chain, 0, 180);
  // The corner behind it comes along, and nothing is torn apart.
  assert.deepEqual(layout.nodes.filter((n) => n.source === 's2').map((n) => Math.max(...n.h)).sort((a, b) => a - b), [0, 180]);
  // And the other way round.
  const turned = structuredClone(layout), now = chainOf(turned, defs, row);
  liftChain(turned, defs, now, now.b, now.a);
  const back = chainOf(turned, defs, row);
  assert.deepEqual([back.a, back.b, back.ids[0]], [0, 180, chain.ids.at(-1)]);
  layout.bridges = [{ id: 'b', nodes: chain.ids, settings: kind() }];
  assert.doesNotThrow(() => validateLayout(JSON.parse(JSON.stringify(layout))));
  const rows = surfaces(layout, defs), [state] = bridgeStates(layout, defs, rows);
  assert.equal(state.problem, undefined);
  assert.match(state.notes.join(), /low and the high end the road bends 10° in one sharp kink/);
  assert.ok(Math.abs(state.run!.slope - 0.18) < 1e-6 && state.run!.joints.length === 6 && state.run!.left >= 69.9);
  const made = engine.plannerSupports({ requests: [], bridges: [{ id: 'bridge-1', run: state.run, settings: state.bridge.settings }], plate } as never) as unknown as { id: string; name: string; stl: Uint8Array; footprint: unknown[]; fit?: { fits: boolean } }[];
  assert.ok(made.length > 20 && made.every((p) => p.stl.length > 200));
  assert.match(bridgeStates(layout, defs, rows, plate)[0].notes.join(), /a straight of 200 mm prints 203.2 mm long/);
  assert.doesNotMatch(bridgeStates(layout, defs, rows, { ...plate, width: 220 })[0].notes.join(), /too long/);
  // Only what stands on the table takes room there.
  assert.ok(made.some((p) => p.id.includes('foot') && p.footprint.length > 0) && made.filter((p) => p.id.includes('beam')).every((p) => p.footprint.length === 0));
  assert.match(bridgeSteps(state, made), /1000 mm long, climbing at 10.2 degrees[\s\S]*Pillar head/);
  assert.match(bridgePanel(state, chainOf(layout, defs, chain.ids), (_k, now) => now), /name="pl-brB"[^>]*value="180"/);
  assert.equal(angleOf(1000 * Math.tan(Math.PI / 6), 1000), 30);
});
test('what is no straight row is refused, and a broken bridge says so without stopping the layout', () => {
  const { layout, row } = layoutOf(4), all = layout.nodes.map((n) => n.id);
  assert.throws(() => chainOf(layout, defs, all), /Only plain straights/);
  assert.throws(() => chainOf(layout, defs, [row[0], row[2]]), /without a gap/);
  assert.throws(() => chainOf(layout, defs, []), /Choose/);
  liftChain(layout, defs, chainOf(layout, defs, row), 0, 80);
  layout.bridges = [{ id: 'b', nodes: [...row], settings: kind() }];
  setElevation(layout, defs, row[1], 20, 60, 0);
  assert.match(bridgeStates(layout, defs, surfaces(layout, defs))[0].problem!, /no longer climbs in one line/);
  layout.nodes = layout.nodes.filter((n) => n.id !== row[0]);
  tidyBridges(layout);
  assert.deepEqual(layout.bridges[0].nodes, row.slice(1));
  layout.nodes = [];
  tidyBridges(layout);
  assert.equal(layout.bridges, undefined);
  assert.throws(() => validateBridges([{ id: 'b', nodes: ['x'], settings: {} }], new Set()), /Invalid bridge/);
  const nodes = [{ id: 'low', h: [0, 0] }, { id: 'high', h: [90, 90] }];
  assert.equal(underTruss({ a: 'low', b: 'high', clearance: 78 }, { nodes, bridges: [{ id: 'b', nodes: ['high'], settings: kind({ depth: 30 }) }] } as never).clearance, 48);
});
test('stone faces: flat on the side of the road and the pillars, their stones up on the plate, each an L with its own leg', () => {
  const work = new SolidWorkshop(wasm);
  try {
    const r = run(12, { start: 40, joints: [0, 160, 320, 480] }), parts = trussBridge(work, r, stone({ every: 1 }), plate), faces = parts.filter((p) => /-face-/.test(p.id)), of = (p: (typeof parts)[number]) => p.solid.boundingBox();
    assert.equal(faces.length, 6, 'one for every arch on each side, the last with both its legs');
    for (const p of faces) {
      const left = p.id.includes('left'), { min, max } = of(p);
      assert.ok(Math.abs(left ? min[1] - 70 : max[1] + 70) < 1e-6, p.id + ' lies against the road');
      assert.ok(Math.abs(min[2]) < 1e-6, p.id + ' stands on the table');
      p.printPose!((solid) => {
        const box = solid.boundingBox(), size = [box.max[0] - box.min[0], box.max[1] - box.min[1]], back = solid.slice(box.min[2] + 0.01), above = solid.project();
        assert.ok(size.every((v) => v <= 200.01), p.id + ' fits the plate: ' + size);
        assert.ok(box.max[2] - box.min[2] < 5.2, p.id + ' is a flat plate');
        // Nothing hangs over: its back is its whole outline.
        assert.ok(Math.abs(back.area() - above.area()) < 0.5, p.id + ' lies flat');
        back.delete();
        above.delete();
      }, true);
    }
    // Every pillar reaches from the one face to the other, to glue them to.
    for (const p of parts.filter((q) => /pillar|head/.test(q.id))) assert.ok(Math.abs(of(p).min[1] + 70) < 1e-6 && Math.abs(of(p).max[1] - 70) < 1e-6, p.id);
    // Without a wall above it, it stays under the road; with one it stands out above it.
    const low = trussBridge(work, r, stone({ every: 1, parapet: 0 }), plate).filter((p) => /-face-/.test(p.id)), high = (list: typeof low) => Math.max(...list.map((p) => of(p).max[2])), road = 40 + 480 * r.slope + 12 * Math.hypot(1, r.slope);
    assert.ok(high(low) < road && high(low) > road - 1, high(low) + ' under ' + road);
    assert.ok(Math.abs(high(faces) - road - 8) < 0.01);
  } finally { work.close(); }
});
test('wood and steel: open plates with a flat back against the road and every pillar, whole past the hanging joint', () => {
  for (const truss of ['wood', 'iron']) {
    const work = new SolidWorkshop(wasm);
    try {
      const r = run(8, { start: 60, joints: [0, 200, 400, 600, 800] }), t = face(truss), parts = trussBridge(work, r, t, plate), faces = parts.filter((p) => /-face-/.test(p.id)), box = (p: (typeof parts)[number]) => p.solid.boundingBox();
      for (const p of faces) {
        const { min, max } = box(p);
        assert.ok(Math.abs(p.id.includes('left') ? min[1] - 70 : max[1] + 70) < 1e-6, p.id + ' lies against the road');
        p.printPose!((solid) => {
          const b = solid.boundingBox(), back = solid.slice(b.min[2] + 0.01), above = solid.project(), hull = (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]);
          assert.ok(Math.abs(back.area() - above.area()) < 0.5, p.id + ' has a flat back: ' + (above.area() - back.area()));
          assert.ok(b.max[2] - b.min[2] < t.face + 2.6, p.id + ' is a flat plate');
          assert.ok(back.area() < hull * 0.85, p.id + ' is open');
          back.delete();
          above.delete();
        }, true);
      }
      // Pillars, heads and beams reach both faces and stick out nowhere, or the plates would not lie flat.
      for (const p of parts.filter((q) => /pillar|head|beam/.test(q.id))) assert.ok(Math.abs(box(p).min[1] + 70) < 1e-6 && Math.abs(box(p).max[1] - 70) < 1e-6, p.id + ' ' + box(p).min[1] + ' to ' + box(p).max[1]);
      for (const x of [200, 600]) assert.equal(faces.filter((p) => p.id.includes('left') && box(p).min[0] < x - 25 && box(p).max[0] > x + 25).length, 1, truss + ' runs on past the joint at ' + x);
      assert.ok(parts.every((p) => p.id.startsWith('bridge-' + truss + '-')));
    } finally { work.close(); }
  }
  // Stone piers under steel are stone.
  const work = new SolidWorkshop(wasm);
  try { const ids = trussBridge(work, run(0, { start: 120, joints: [0, 160, 320] }), face('iron', { pillar: 'pier' }), plate).map((p) => p.id); assert.ok(ids.some((id) => id.startsWith('bridge-stone-pillar')) && ids.some((id) => id.startsWith('bridge-iron-face'))); } finally { work.close(); }
  assert.deepEqual(['bridge-1-stone-pillar-1-1', 'bridge-2-wood-face-left-1', 'bridge-1-iron-beam-2', 'bridge-1-truss-left-1'].map((id) => colourRole({ id, role: 'support' })), ['stoneBridge', 'woodBridge', 'steelBridge', 'support']);
});
test('stone carries a joint between two pillars: half the pillars, no cut near it, and the plates joined where the stone is deep', () => {
  const at = (deg: number, n: number) => run(deg, { start: 60, joints: Array.from({ length: n + 1 }, (_, i) => i * 200) });
  // A short arch that is left over comes at the low end.
  assert.deepEqual([pillarsOf(at(8, 4), stone()).stands, pillarsOf(at(8, 5), stone()).stands], [[0, 2, 4], [0, 1, 3, 5]]);
  const work = new SolidWorkshop(wasm);
  try {
    const r = at(8, 4), parts = trussBridge(work, r, stone(), plate), faces = parts.filter((p) => /-face-left/.test(p.id)).map((p) => p.solid.boundingBox());
    assert.equal(parts.filter((p) => /-foot-/.test(p.id)).length, 3);
    for (const x of [200, 600]) {
      const over = faces.filter(({ min, max }) => min[0] < x && max[0] > x);
      assert.equal(over.length, 1, 'one plate runs on past the joint at ' + x);
      assert.ok(over[0].min[0] < x - 25 && over[0].max[0] > x + 25);
      const beam = parts.find((p) => /-beam-/.test(p.id) && Math.abs(p.solid.boundingBox().min[0] + 5 - x) < 1)!.solid.boundingBox();
      assert.ok(Math.abs(beam.min[1] + 70) < 1e-6 && Math.abs(beam.max[1] - 70) < 1e-6, 'its beam reaches both faces');
    }
    const joiners = parts.filter((p) => /-joiner-left/.test(p.id)).map((p) => p.solid.boundingBox());
    assert.ok(joiners.length >= 3);
    for (const { min, max } of joiners) assert.ok(max[2] - min[2] > 18, 'joined over ' + (max[2] - min[2]) + ' mm');
  } finally { work.close(); }
  // Thinner stone and longer arches bend more, and only then is there a warning.
  const r = at(0, 6), sag = (span: number, more = {}) => stoneSag(r, stone(more), span);
  assert.ok(sag(200) < sag(400) && sag(400) < 0.5 && sag(600) > 0.8 && sag(400, { crown: 6, parapet: 0 }) > 0.8 && sag(400, { face: 4 }) < sag(400) * 0.6);
  assert.deepEqual(trussNotes(r, stone()), []);
  assert.match(trussNotes(r, stone({ every: 3 })).join(), /may sag/);
});
test('stone arches stay under the road at any slope, and get lower where there is no room', () => {
  for (const kindOf of ['round', 'flat', 'pointed']) for (const deg of [0, 5, 15, 30]) for (const at of [0, 20, 60, 200]) {
    const slope = Math.tan((deg * Math.PI) / 180), roof = (u: number) => at + slope * u - 12, arch = archBetween(20, 170, roof, slope, kindOf);
    if (!arch) { assert.ok(roof(170) < 60, kindOf + deg + '/' + at); continue; }
    assert.ok(arch.from >= 20 && arch.to <= 170.01 && arch.spring >= 2.9, JSON.stringify([kindOf, deg, at, arch.spring]));
    for (const [u, z] of arch.line) assert.ok(z <= roof(u) + 0.01);
  }
});
test('stone: its notes, what the menu brings along, and a bridge saved before it had these settings', () => {
  const high = run(0, { start: 100 });
  assert.deepEqual(trussNotes(high, stone()), []);
  assert.match(trussNotes(high, stone({ pillar: 'none' })).join(), /Without pillars nothing holds the faces/);
  assert.match(trussNotes(high, stone({ every: 5 })).join(), /longest arch spans 1000 mm and may sag about [\d.]+ mm/);
  for (const bad of [{ face: 0.5 }, { arch: 'odd' }, { stone: 'jelly' }, { crown: 2 }, { parapet: -1 }, { joint: NaN }]) assert.throws(() => validateTruss(stone(bad as never)));
  const menu = (values: Record<string, string>) => { const els = Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value, dataset: { plField: k } }])); return { els, form: { querySelector: (q: string) => els[/"(\w+)"/.exec(q)![1]] } }; };
  const a = menu({ brTruss: 'stone', brPillar: 'steel', brEvery: '2', brSize: '18' });
  bridgeKind(a.form as never, a.els.brTruss as never, 'steel');
  assert.deepEqual([a.els.brPillar.value, a.els.brEvery.value, a.els.brSize.value], ['pier', '2', '18'], 'a size of your own stays');
  assert.deepEqual(bridgeKind(a.form as never, a.els.brTruss as never, 'stone'), []);
  // From any kind to any other, the pillar is one that goes with it.
  for (const from of ['steel', 'stone', 'wood', 'iron', 'plate']) for (const to of ['steel', 'stone', 'wood', 'iron', 'timber']) for (const pillar of pillarsFor(from)) {
    const m = menu({ brTruss: to, brPillar: pillar, brEvery: '3', brSize: '18' });
    bridgeKind(m.form as never, m.els.brTruss as never, from);
    assert.ok(pillarsFor(to).includes(m.els.brPillar.value), [from, to, pillar, m.els.brPillar.value].join());
    assert.equal(m.els.brEvery.value, '3', 'a choice of your own stays');
  }
  for (const [name, { set, pillars }] of Object.entries(FACES)) { assert.ok(pillars.includes(set.pillar)); assert.doesNotThrow(() => validateTruss(kind({ truss: name, ...settingsFor(name) }))); }
  const { layout, row } = layoutOf(3), chain = chainOf(layout, defs, row);
  liftChain(layout, defs, chain, 0, 90);
  const { face, arch, crown, parapet, stone: _s, stones, joint, ...old } = stone();
  layout.bridges = [{ id: 'b', nodes: chain.ids, settings: old as never }];
  assert.doesNotThrow(() => validateLayout(JSON.parse(JSON.stringify(layout))));
  const [state] = bridgeStates(layout, defs, surfaces(layout, defs));
  assert.deepEqual([face, arch, crown, parapet, stones, joint], (['face', 'arch', 'crown', 'parapet', 'stones', 'joint'] as const).map((k) => state.bridge.settings[k]));
  const html = bridgePanel(state, chain, (_k, now) => now);
  assert.match(html, /name="pl-brCrown"[^>]*value="12"/);
  assert.doesNotMatch(html, /Round columns/);
  assert.match(html, /Every 2nd connection/);
  assert.match(bridgeSteps(state, []), /Glue the faces to the side of the road and the pillars/);
  assert.equal(underTruss({ a: 'low', b: 'high', clearance: 78 }, { nodes: [{ id: 'low', h: [0, 0] }, { id: 'high', h: [90, 90] }], bridges: [{ id: 'b', nodes: ['high'], settings: old }] } as never).clearance, 66);
});
test('a pillar leaves room for the road below it', () => {
  const { layout, row } = layoutOf(4), chain = chainOf(layout, defs, row);
  liftChain(layout, defs, chain, 90, 90);
  // Another straight on the table, right across under the second joint.
  const [a] = layout.nodes.filter((n) => n.id === chain.ids[1]), at = defs.get('s1')!.sections[0].ports[chain.back[1] ? 1 : 0].xy, { pose } = a, c = Math.cos(pose.a), s = Math.sin(pose.a);
  layout.nodes.push({ ...structuredClone(a), id: 'under', h: [0, 0], pose: { ...pose, x: pose.x + c * at[0] - s * at[1], y: pose.y + s * at[0] + c * at[1], a: pose.a + Math.PI / 2 } });
  const r = runOf(layout, defs, surfaces(layout, defs), { nodes: chain.ids, settings: kind({ every: 1 }) });
  assert.deepEqual(r.blocked, [1]);
});
