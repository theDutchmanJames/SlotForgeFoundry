// Hills: the road rises together with its slot and braid.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { createEngine } from '../src/engine.ts';
import { withPrintableSolid } from '../src/geometry/joints.ts';
import { printableSTL } from '../src/kit.ts';
import { bridgeOpenings, HILL_LEAD, HILL_MIN_RADIUS, type HillPiece, hillAt, hillBend, hillRelief, hillTop, hillWarning } from '../src/geometry/offroad-hill.ts';
import { HILL_TYPES, offroadStart } from '../src/geometry/offroad.ts';
import { offroadSite, type OffroadRoad } from '../src/geometry/offroad-site.ts';
import { endsOf, newLayout, placeSource, type PieceDef } from '../src/planner-model.ts';
import { buildTestJoint, buildTrack, defaultTrack, trackParameters, validateTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const engine = createEngine(wasm);

const hill = (type: string, changes = {}) =>
  trackParameters({ ...defaultTrack(), kind: 'straight', length: 200, ...offroadStart(type === 'road' ? 'dunes' : 'cross', type), offroadDetail: 'draft', ...changes });
function built<R>(p: TrackParams, inspect: (parts: TrackResult[]) => R, options: object = { planning: true }) {
  const parts = buildTrack(wasm, p, undefined, undefined, undefined, options);
  try {
    return inspect(parts);
  } finally {
    parts.forEach((part) => part.solid.delete());
  }
}
const roadOf = (parts: TrackResult[]) => parts.find((part) => part.role === 'road')!;
const near = (actual: number, expected: number, tolerance: number, what = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, what + ' expected ' + expected + ' ± ' + tolerance + '; measured ' + actual);
const topAt = (solid: Manifold, x: number, y: number) => solid.rayCast([x, y, 300], [x, y, -5])[0]?.position[2] ?? 0;
const pieces = (solid: Manifold) => { const all = solid.decompose(), n = all.length; all.forEach((q) => q.delete()); return n; };
/** The area of faces that hang over flatter than 45°, off the bed. */
function hanging(solid: Manifold) {
  const { numProp, vertProperties: at, triVerts } = solid.getMesh(), bed = solid.boundingBox().min[2] + 0.02;
  let area = 0;
  for (let i = 0; i < triVerts.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at.subarray(triVerts[i + k] * numProp, triVerts[i + k] * numProp + 3));
    if (Math.max(a[2], b[2], c[2]) < bed) continue;
    const e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], size = Math.hypot(...n);
    if (n[2] < -0.715 * size) area += size / 2;
  }
  return area;
}
function sound(parts: TrackResult[], what: string) {
  for (const { solid, id } of parts) {
    assert.equal(solid.status(), 'NoError', what + ' ' + id);
    assert.equal(pieces(solid), 1, what + ' ' + id + ' is one piece');
  }
}

test('the curve: level at both ends, smooth, up and back or one way only', () => {
  for (const type of HILL_TYPES)
    for (const length of [100, 180, 350]) {
      const p = hill(type, { length }), H = p.offroadHill!, up = { ...p, offroadHillPart: 'up' }, down = { ...p, offroadHillPart: 'down' };
      for (const d of [0, 5, HILL_LEAD]) {
        near(hillAt(p, length, d), 0, 1e-9, type);
        near(hillAt(p, length, length - d), 0, 1e-9, type);
        near(hillAt(up, length, d), 0, 1e-9, type);
        near(hillAt(up, length, length - d), H, 1e-9, type);
        near(hillAt(down, length, d), H, 1e-9, type);
        near(hillAt(down, length, length - d), 0, 1e-9, type);
      }
      for (const q of [p, up, down]) {
        let highest = 0;
        for (let d = 0.05; d < length; d += 0.05) {
          const a = hillAt(q, length, d - 0.05), b = hillAt(q, length, d), c = hillAt(q, length, d + 0.05);
          assert.ok(Math.abs(b - a) < 0.2 && Math.abs(c - 2 * b + a) < 0.01, type + ' ' + length + ' is smooth at ' + d);
          highest = Math.max(highest, b);
        }
        near(highest, H, 0.01, type + ' reaches its height');
      }
      // A deck and logs lie on a level top.
      for (const d of [-0.99, -0.5, 0, 0.5, 0.99]) near(hillAt(p, length, length / 2 + d * hillTop(p, length)), hillTop(p, length) ? H : hillAt(p, length, length / 2), 1e-9, type);
    }
  assert.equal(hillAt(trackParameters({ ...defaultTrack(), kind: 'straight' }), 200, 100), 0);
  // Rolling road: more waves on a longer piece.
  const long = hill('road', { length: 420, offroadHill: 11 });
  assert.equal([82, 210, 337].map((d) => Math.round(hillAt(long, 420, d) * 10) / 10).every((z) => z > 10.5), true);
  assert.ok(hillAt(long, 420, 145) < 0.1);
});

test('the sharpest curve, and the warning for it', () => {
  // Two arcs over a run w and a height H: a radius of w² / 4H.
  const p = hill('arch', { offroadHill: 8 }), bend = hillBend(p, 200);
  near(bend.crest, 85 ** 2 / 32, 2);
  near(bend.dip, 85 ** 2 / 32, 2);
  assert.ok(bend.steepest > 5 && bend.steepest < 15);
  assert.equal(hillWarning(p, 200), null);
  assert.match(hillWarning({ ...p, offroadHill: 20 }, 200)!, /radius of 90 mm .*150 mm and wider.*at most 12 mm/);
  assert.equal(HILL_MIN_RADIUS, 150);
  assert.deepEqual(hillBend({}, 200), { crest: Infinity, dip: Infinity, steepest: 0 });
  // The height it advises is a height it accepts.
  const lower = Number(/at most ([\d.]+)/.exec(hillWarning({ ...p, offroadHill: 20 }, 200)!)![1]);
  assert.equal(hillWarning({ ...p, offroadHill: lower }, 200), null);
});

for (const type of HILL_TYPES)
  test(type + ': one solid piece on the bed, level at the ends, slot and braid as deep as ever', () => {
    const p = hill(type, { offroadHill: 14, offroadOpen: 'closed' });
    built(p, (parts) => {
      sound(parts, type);
      const road = roadOf(parts).solid, box = road.boundingBox(), y = p.laneSpacing / 2, braid = y + p.slotWidth / 2 + p.braidWidth / 2;
      near(box.min[2], 0, 1e-5);
      near(box.min[0], -100, 1e-4);
      near(box.max[0], 100, 1e-4);
      // Printed flat, only the joints of the stonework have little ledges.
      assert.ok(hanging(road) < (type === 'arch' ? 2500 : 1), type + ' hangs over: ' + hanging(road));
      const relief = hillRelief(p, offroadSite(p as unknown as OffroadRoad));
      for (let x = -99; x < 100; x += 9) {
        const lift = hillAt(p, 200, x + 100), rate = (hillAt(p, 200, x + 100.01) - hillAt(p, 200, x + 99.99)) / 0.02, a = Math.atan(rate);
        // The place below the surface at x, square to the road.
        const under = (depth: number, at: number) => topAt(road, x + depth * Math.sin(a), at) - (p.height + lift - depth * Math.cos(a));
        near(under(p.slotDepth, y), 0, 0.04, type + ' slot at ' + x);
        near(under(p.slotDepth, -y), 0, 0.04, type + ' slot at ' + x);
        near(under(p.braidDepth, braid), 0, 0.04, type + ' braid at ' + x);
        assert.ok(relief(x, 0) >= 0 && relief(x, 0) <= 1.01);
        near(topAt(road, x, 0), p.height + lift + relief(x, 0), 0.5, type + ' top at ' + x);
      }
      // Standing upright at the ends, at the normal height so that a plain piece can follow.
      for (const x of [-99.9, 99.9]) near(topAt(road, x, 0), p.height, 0.02);
      // Solid under the hill: only at the table does it start.
      for (const x of [-60, -20, 45]) near(road.rayCast([x, 60, -5], [x, 60, 300])[0].position[2], 0, 1e-5);
    }, {});
  });

test('any lanes, spacing, width and road profile', () => {
  const tries: [string, object][] = [
    ['road', { lanes: 1, width: 100 }],
    ['bridge', { offroadSlot: 'rise', offroadOpen: 'closed', lanes: 8, width: 420, laneSpacing: 50, hollow: false }],
    ['arch', { offroadOpen: 'closed', lanes: 1, width: 40, braidWidth: 0, length: 120, offroadHill: 6 }],
    ['crest', { lanes: 2, width: 90, laneSpacing: 40, height: 9, slotDepth: 6, braidStyle: 'raised', offroadHill: 4, length: 120 }],
    ['planks', { offroadSlot: 'rise', offroadOpen: 'closed', laneAdjustment: { version: 1, mode: 'squeeze', spacingMm: 58, anchor: 'centre' } }],
  ];
  for (const [type, changes] of tries)
    built(hill(type, changes), (parts) => {
      sound(parts, type + JSON.stringify(changes));
      for (const part of parts) if (part.role !== 'offroad') assert.ok(hanging(part.solid) < (type === 'arch' ? 1000 : 1), type + JSON.stringify(changes) + ' ' + hanging(part.solid));
    });
});

test('open below: a bridge is open right through, also its borders, and the slot keeps its floor', () => {
  for (const [type, more, count] of [['arch', {}, 1], ['arch', { offroadArches: 3 }, 3], ['bridge', {}, 1], ['planks', { offroadPrint: 'flat' }, 2]] as [string, object, number][])
    built(hill(type, { offroadSlot: 'rise', offroadHill: 14, borderSide: 'both', ...more }), (parts) => {
      sound(parts, type);
      const p = hill(type, { offroadSlot: 'rise', offroadHill: 14, borderSide: 'both', ...more }) as unknown as HillPiece, open = bridgeOpenings(p);
      assert.ok(open.length >= count, type + ' has ' + open.length);
      for (const { x, high } of open) {
        assert.ok(high > 5);
        for (const part of parts) if (part.role !== 'offroad') for (const y of [-60, -32.5, 0, 32.5, 60]) {
          const hit = part.solid.rayCast([x, y, -5], [x, y, 300])[0];
          if (hit) near(hit.position[2], high, 0.6, type + ' ' + part.id + ' over the opening');
        }
        // The floor of the slot, and more than a millimetre and a half under it.
        const y = p.laneSpacing! / 2, road = roadOf(parts).solid;
        assert.ok(topAt(road, x, y) - road.rayCast([x, y, -5], [x, y, 300])[0].position[2] > 1.5);
      }
    });
  assert.deepEqual(bridgeOpenings(hill('arch', { offroadOpen: 'closed' }) as unknown as HillPiece), []);
  assert.deepEqual(bridgeOpenings(hill('bridge') as unknown as HillPiece), []);
});

test('a raised road prints on its long side, never on its top', () => {
  const p = hill('crest', { borderSide: 'both' });
  built(p, (parts) => {
    for (const part of parts) withPrintableSolid(part, (solid) => { const { min, max } = solid.boundingBox(); near(min[2], 0, 1e-4); near(max[2], part.role === 'road' ? p.width : part.solid.boundingBox().max[1] - part.solid.boundingBox().min[1], 0.01); }, { sideDown: true });
    const project = { mode: 'track', track: { params: p } } as never, heights = (faceDown: boolean) => { let seen: number[] = []; printableSTL(roadOf(parts) as never, ((solid: Manifold) => { const { min, max } = solid.boundingBox(); seen = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]; return new Uint8Array(84); }) as never, undefined, project, faceDown); return seen; };
    near(heights(true)[2], p.width, 0.01);
  });
  const flat = hill('crest', { offroadPrint: 'flat' });
  built(flat, (parts) => {
    const road = roadOf(parts), relief = topAt(road.solid, 0, 0);
    let top = 0;
    printableSTL(road as never, ((solid: Manifold) => { top = topAt(solid, 0, 0); return new Uint8Array(84); }) as never, undefined, { mode: 'track', track: { params: flat } } as never, true);
    near(top, relief, 0.01, 'the hill still points up');
  });
});

test('railings and low walls: loose, in notches at the edge, printed lying down', () => {
  for (const type of ['bridge', 'planks', 'arch'])
    for (const borderSide of ['none', 'inner'])
      built(hill(type, { borderSide, offroadSlot: 'rise', offroadHill: 14 }), (parts) => {
        sound(parts, type);
        const rails = parts.filter((part) => part.id.startsWith('offroad-rail-'));
        assert.equal(rails.length, 2);
        for (const rail of rails) {
          assert.equal(rail.role, 'offroad');
          for (const other of parts) {
            if (other === rail) continue;
            const hit = other.solid.intersect(rail.solid);
            near(hit.volume(), 0, 0.5, type + ' ' + rail.id + ' and ' + other.id);
            hit.delete();
          }
          const { min, max } = rail.solid.boundingBox();
          assert.ok(Math.min(Math.abs(min[1]), Math.abs(max[1])) >= 70 - 2.41);
          for (const sideDown of [false, true])
            withPrintableSolid(rail, (solid) => {
              const lying = solid.boundingBox();
              near(lying.min[2], 0, 1e-5);
              near(lying.max[2], 2.4, 1e-4);
              assert.ok(hanging(solid) < 0.5, type + ' ' + hanging(solid));
            }, { sideDown });
        }
      });
  built(hill('bridge', { offroadSlot: 'rise', offroadRails: false }), (parts) => assert.equal(parts.length, 1));
});

test('over two pieces: the raised ends meet, in the hand and in the planner', () => {
  const clips = { joint: 'clips', offroadHill: 18 };
  built(hill('arch', { ...clips, offroadHillPart: 'up' }), (parts) => {
    sound(parts, 'up');
    const road = roadOf(parts).solid;
    near(topAt(road, 99.9, 60), 30, 0.7);
    for (const clip of parts.filter((part) => part.role === 'clip')) {
      const box = clip.solid.boundingBox();
      assert.ok(box.min[2] > 17, 'the clip is up at the raised end');
      const hit = clip.solid.intersect(road);
      near(hit.volume(), 0, 0.5);
      hit.delete();
      // Free from the table up, so that it can be put in from below.
      const below = clip.solid.project(), way = below.extrude(box.min[2]), blocked = way.intersect(road);
      assert.ok(blocked.volume() < way.volume() * 0.02, clip.id + ' is blocked from below: ' + blocked.volume());
      [below, way, blocked].forEach((q) => q.delete());
    }
  });
  const plate = { width: 450, depth: 450, margin: 0 };
  const source = (name: string, params: TrackParams) => ({ name, ...engine.plannerSource({ track: { params, plan: null }, plate, autoFit: false }) }) as unknown as PieceDef;
  const defs = new Map([
    ['s1', source('Up', hill('arch', { ...clips, offroadHillPart: 'up' }))],
    ['s2', source('Down', hill('arch', { ...clips, offroadHillPart: 'down' }))],
    ['s3', source('Whole', hill('arch', clips))],
  ]);
  assert.deepEqual([...defs.values()].map((def) => def.sections[0].ports.map((port) => port.baseZ ?? 0)), [[0, 18], [18, 0], [0, 0]]);
  const [a, b] = defs.get('s1')!.sections[0].ports;
  near(b.xy[0] - a.xy[0], 200, 1e-6);
  const layout = newLayout();
  for (const [id, def] of defs) layout.sources[id] = { name: def.name, track: def.track };
  let active = placeSource(layout, defs, 's1');
  active = placeSource(layout, defs, 's2', active.end);
  placeSource(layout, defs, 's3', active.end);
  assert.equal(endsOf(layout, defs).joints.size, 4);
  // Both halves stand on the table.
  for (const node of layout.nodes) node.h.forEach((h) => near(h, 0, 1e-6));
});

test('what cannot be made is refused; what a car may not manage is not', () => {
  const refuse = (type: string, changes: object, text: RegExp) => assert.throws(() => validateTrack(hill(type, changes)), text, type + JSON.stringify(changes));
  refuse('crest', { length: 45 }, /A hill needs a road at least 50 mm long/);
  refuse('bridge', { offroadSlot: 'rise', length: 60, offroadHill: 40 }, /too sharp for the slot/);
  refuse('road', { tracksideSide: 'outer' }, /trackside accessories/);
  refuse('road', { whiteLineRoad: 'both' }, /white lines or kerbstones/);
  refuse('road', { borderSide: 'both', borderMount: 'tabs' }, /glued on/);
  // A border in more parts is simply made in one.
  built(hill('road', { borderSide: 'both', borderSegments: 2 }), (parts) => assert.equal(parts.filter((q) => q.role === 'border').length, 2));
  refuse('arch', { width: 80, laneSpacing: 64 }, /no room beside the slot for the railings/);
  assert.doesNotThrow(() => validateTrack(hill('arch', { width: 80, laneSpacing: 64, offroadRails: false })));
  assert.doesNotThrow(() => validateTrack(hill('bridge', { offroadSlot: 'rise', offroadHill: 20 })));
});

test('a fit sample of a hill is a flat cut, and a plain piece is as before', () => {
  const sample = buildTestJoint(wasm, hill('bridge', { offroadSlot: 'rise', joint: 'clips' }), 'start');
  try {
    assert.ok(sample.every((part) => part.role !== 'offroad' && part.solid.boundingBox().max[2] <= 14));
  } finally {
    sample.forEach((part) => part.solid.delete());
  }
  const plain = trackParameters({ ...defaultTrack(), kind: 'straight', length: 200 });
  const mesh = (p: TrackParams) => built(p, (parts) => parts.map((part) => Array.from(part.solid.getMesh().vertProperties)));
  assert.deepEqual(mesh({ ...plain, offroadKind: 'none', offroadHill: 40, offroadHillPart: 'up' }), mesh(plain));
});
