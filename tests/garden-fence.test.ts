// Fences and gates: every kind one body that prints flat over no air, pegs
// that fit the holes made for them, and rows that follow a line.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { FENCE_STYLES, fenceDepth, fenceGate, fencePosts, fenceRow, fenceSection, gatePegs, holeFor, pegOff, type FenceLook } from '../src/geometry/garden-fence.ts';
import { FENCE_DEFAULTS, fenceKinds, layFence, lyingFence, standFence, type GroundFence } from '../src/geometry/ground-fence.ts';
import { validateBuilding } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { sound } from './plain-kinds.ts';
import type { Manifold, Own, Ring, Vec2 } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const LOOK: FenceLook = { style: 'picket', height: 30, post: 3.2, postEvery: 40, board: 0, gap: 0, top: 'pointed', line: 'level', cap: 'none', trellis: false, peg: 2.4, pegLong: 5 };
const using = (work: (own: Own) => void) => {
  const made = new Set<{ delete(): void }>();
  try {
    work((s) => (made.add(s), s));
  } finally {
    for (const s of made) s.delete();
  }
};
const whole = (s: Manifold, own: Own) => s.decompose().map(own).length;
/** Its section, front down, at a height above the plate. */
const lying = (s: Manifold, own: Own) => { const f = own(s.rotate([90, 0, 0])); return own(f.translate([0, 0, -f.boundingBox().min[2]])); };

for (const [style] of FENCE_STYLES)
  test(style + ': one body at every size, with nothing too thin to print', () => {
    for (const [height, k, post] of [[8, 0.5, 1.6], [30, 1, 3.2], [90, 1.33, 6]] as const)
      for (const more of [{}, { line: 'scallop', cap: 'ball', trellis: true, top: 'round' }, { line: 'arch', cap: 'flat', top: 'flat' }, { cap: 'point' }] as Partial<FenceLook>[])
        using((own) => {
          const look = { ...LOOK, style, height, post, ...more }, what = style + ' ' + height + ' ' + JSON.stringify(more), s = own(fenceSection(wasm, own, look, 60, { k, end: !!more.cap }));
          assert.equal(whole(s, own), 1, what);
          const { min, max } = s.boundingBox(), deep = fenceDepth(look);
          assert.ok(Math.abs(min[2] + look.pegLong) < 1e-6, what + ': its pegs');
          assert.ok(min[1] >= -deep / 2 - 1e-6 && max[1] <= deep / 2 + 1e-6, what + ': as thick as its posts');
          const flat = lying(s, own), first = own(flat.slice(0.2)), kept = own(own(first.offset(-0.3, 'Miter', 2)).offset(0.3, 'Miter', 2));
          assert.ok(first.area() - kept.area() < 0.06 * first.area() + 1, what + ': ' + (first.area() - kept.area()).toFixed(1) + ' of ' + first.area().toFixed(0) + ' mm2 too thin on the plate');
        });
  });

test('printed front down, nothing starts in mid-air and no bridge is longer than 14 mm', () => {
  for (const [style] of FENCE_STYLES)
    for (const [height, post, k] of [[30, 3.2, 1], [54, 3.6, 1.33], [90, 10, 1.33], [14, 1.6, 0.5]] as const)
      using((own) => {
        const look = { ...LOOK, style, height, post, trellis: true };
        for (const [what, s] of [['section', own(fenceSection(wasm, own, look, 120, { k }))], ['gate', own(fenceGate(wasm, own, look, 60, 'single', true, k).frame)], ['leaf', own(fenceGate(wasm, own, look, 60, 'single', false, k).leaves[0].solid)]] as const) {
          const flat = lying(s, own), high = flat.boundingBox().max[2];
          let under = own(flat.slice(0.1));
          for (let z = 0.3; z < high; z += 0.2) {
            const now = own(flat.slice(z));
            for (const q of own(now.subtract(under)).decompose().map(own)) {
              if (q.area() < 0.2) continue;
              const far = own(q.subtract(own(under.offset(7, 'Round', 2, 32))));
              assert.ok(far.area() < 0.05, [style, what, height, 'bridges too far at', z.toFixed(1), far.area().toFixed(1)].join(' '));
            }
            under = now;
          }
        }
      });
});
test('a gate is one piece when it is shut, and posts with loose leaves when it is not', () => {
  for (const [style] of FENCE_STYLES)
    for (const kind of ['single', 'double', 'slide'] as const)
      for (const [len, height] of [[24, 12], [50, 30], [180, 80]] as const)
        using((own) => {
          const what = [style, kind, len].join(' '), look = { ...LOOK, style, height };
          const shut = fenceGate(wasm, own, look, len, kind, true);
          own(shut.frame);
          assert.equal(whole(shut.frame, own), 1, what);
          assert.equal(shut.leaves.length, 0);
          const open = fenceGate(wasm, own, look, len, kind, false);
          own(open.frame);
          assert.equal(whole(open.frame, own), 1, what);
          assert.equal(open.leaves.length, kind === 'double' ? 2 : 1);
          for (const l of open.leaves) {
            own(l.solid);
            assert.equal(whole(l.solid, own), 1, what + ': leaf');
            const b = l.solid.boundingBox();
            assert.ok(b.min[0] >= -1e-6 && b.max[0] <= l.wide + 1e-6 && b.min[2] > 0.8, what + ': leaf in its place');
          }
          const [a, b] = gatePegs(look, len);
          assert.ok(a > 0 && b < len);
        });
});

test('posts are evenly apart, on from one section to the next', () => {
  const posts = fencePosts(LOOK, 80);
  assert.deepEqual(posts, [1.6, 41.6]);
  assert.deepEqual(fencePosts(LOOK, 80, true).map((v) => Math.round(v * 10) / 10), [1.6, 40, 78.4]);
  assert.equal(fencePosts({ post: 3.2, postEvery: 120 }, 60).length, 2, 'never on one peg');
});

const circle = (r: number): Ring => Array.from({ length: 180 }, (_, i): Vec2 => [r * Math.cos((i * Math.PI) / 90), r * Math.sin((i * Math.PI) / 90)]);
const square: Ring = [[0, 0], [400, 0], [400, 300], [0, 300]];
test('a row goes round bends and corners without a gap or an overlap', () => {
  for (const [line, section] of [[circle(200), 80], [circle(60), 80], [square, 80], [square, 240], [[...circle(150)].reverse(), 50]] as const) {
    const row = fenceRow(line, { section, deep: 3.2 }), n = row.length;
    assert.ok(n > 2);
    assert.ok(new Set(row.map((p) => p.len)).size <= 5, 'few different lengths: ' + [...new Set(row.map((p) => p.len))]);
    row.forEach((p, i) => {
      const t = (p.turn * Math.PI) / 180, q = row[(i + 1) % n], gap = Math.hypot(p.at[0] + p.len * Math.cos(t) - q.at[0], p.at[1] + p.len * Math.sin(t) - q.at[1]);
      assert.ok(gap > 0.09 && gap < 2.2, 'gap ' + gap);
      assert.ok(p.len <= section * 1.06 && !p.end && !p.gate);
    });
  }
});
test('gates stand on straight stretches, as many as asked, and can be moved along', () => {
  const at = (shift: number) => fenceRow(square, { section: 80, deep: 3.2, gates: 3, gate: 60, shift }).filter((p) => p.gate);
  assert.equal(at(0).length, 3);
  for (const p of at(0)) assert.ok(Math.abs(p.len - 60) < 0.5 && Math.abs(p.turn % 90) < 1e-6);
  assert.notDeepEqual(at(0.5), at(0));
});
test('where the fence is not wanted there is none, and the row ends in a post', () => {
  const row = fenceRow(square, { section: 80, deep: 3.2, keep: (p) => p[1] < 1 });
  assert.ok(row.length >= 4 && row.every((p) => p.at[1] < 1 && Math.abs(p.turn) < 1e-6));
  assert.equal(row.filter((p) => p.end).length, 1);
});

test('every peg of a standing fence goes into its own hole, and nothing else touches the ground', () => {
  for (const more of [{}, { fence: 'iron', fenceGates: 2, fenceGateState: 'open', fenceGateKind: 'double' }, { fence: 'boards', fenceGates: 1, fencePost: 6, fencePeg: 3 }, { fence: 'mesh', fenceFlip: true, fencePeg: 6 }, { fence: 'picket', fenceFlip: true, fenceGates: 2, fenceGateState: 'open', fenceGateKind: 'single' }] as Partial<GroundFence>[]) {
    const g: GroundFence = { ...FENCE_DEFAULTS, fence: 'picket', ...more }, plan = layFence(g, [circle(180)], () => true, 10);
    using((own) => {
      const parts = standFence(wasm, g, plan);
      parts.forEach((p) => own(p.solid));
      const all = own(wasm.Manifold.union(parts.map((p) => p.solid))), under = own(all.trimByPlane([0, 0, -1], -9.99));
      // An open gate keeps off the road: nothing further out than the posts and their caps.
      for (const p of parts) for (const v of own(p.solid.project()).toPolygons().flat()) assert.ok(Math.hypot(v[0], v[1]) < 180 + g.fencePost, p.name + ' reaches over the edge');
      const holes = own(wasm.CrossSection.union(plan.pegs.map((p) => own(own(wasm.CrossSection.circle(plan.hole / 2 - 0.05, 48)).translate(p)))));
      const outside = own(own(under.project()).subtract(holes));
      assert.ok(outside.area() < 0.01, JSON.stringify(more) + ': ' + outside.area() + ' mm2 of peg beside the holes');
      assert.equal(whole(under, own), plan.pegs.length, 'a peg in every hole');
      assert.ok(under.boundingBox().min[2] > 10 - plan.deep + 0.3);
      assert.equal(fenceKinds(plan.places).reduce((n, k) => n + k.count, 0), plan.places.length);
      for (const kind of fenceKinds(plan.places)) {
        const flat = own(lyingFence(wasm, g, plan, kind)), b = flat.boundingBox();
        assert.ok(b.min.every((v) => Math.abs(v) < 1e-6) && b.max[2] < fenceDepth({ post: g.fencePost }) + 1e-6);
      }
    });
  }
});
test('a gate slides along the inside, whichever way the fence faces', () => {
  for (const fenceFlip of [false, true]) {
    const g: GroundFence = { ...FENCE_DEFAULTS, fence: 'slats', fenceFlip, fenceGates: 1, fenceGateState: 'open', fenceGateKind: 'slide' };
    using((own) => {
      for (const p of standFence(wasm, g, layFence(g, [square], () => true, 10))) {
        const { min, max } = own(p.solid).boundingBox();
        assert.ok(min[0] > -g.fencePost && min[1] > -g.fencePost && max[0] < 400 + g.fencePost && max[1] < 300 + g.fencePost, p.name + ' is over the road');
      }
    });
  }
});
test('a hole fits its peg from corner to corner, and thin ground does without', () => {
  assert.ok(Math.abs(holeFor(2.4, 0.3) - 3.694) < 0.001);
  assert.ok(Math.abs(pegOff({ peg: 2.4, post: 3.2 }) + 0.4) < 1e-9);
  const g: GroundFence = { ...FENCE_DEFAULTS, fence: 'picket' };
  assert.equal(layFence(g, [circle(100)], () => true, 2).pegs.length, 0);
  assert.throws(() => layFence({ ...g, fenceGates: 1, fenceGateWidth: 200 }, [circle(300)], () => true, 10, { width: 120, depth: 120, margin: 5 }), /wider than your print plate/);
});

const KITS: object[] = [
  {}, { count: 0 }, { count: 3, gate: 'none', stand: 'pegs' }, { gateState: 'open', gate: 'double', style: 'iron' }, { gateState: 'ajar', style: 'boards', trellis: true, height: 54 }, { gate: 'slide', gateState: 'open', style: 'slats', gateWidth: 110 },
  { height: 8, length: 30, gateWidth: 24, post: 1.6, postEvery: 10, gateState: 'open' }, { height: 90, length: 180, gateWidth: 180, post: 10, count: 12, peg: 6, cap: 'ball' }, { gateState: 'ajar', stand: 'pegs', pegLong: 20 },
];
test('the kit is sound as it comes and at the ends of its ranges', () => KITS.forEach((b, i) => sound({ kind: 'gardenfence', ...b }, 'gardenfence ' + i)));
for (const [style] of FENCE_STYLES) test('the kit is sound with ' + style, () => [{}, { gateState: 'ajar', line: 'scallop', trellis: true }].forEach((b) => sound({ kind: 'gardenfence', style, ...b }, style)));
test('the kit is sound at 1:24, 1:43 and 1:64', () => {
  for (const b of [{}, { gate: 'double', gateState: 'open', style: 'railing' }]) for (const scale of [24, 43, 64] as const) sound(scaleBuilding(validateBuilding({ kind: 'gardenfence', ...b }) as never, scale) as object, 'gardenfence 1:' + scale);
});
