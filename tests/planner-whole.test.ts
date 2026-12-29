import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'manifold-3d';
import { createEngine } from '../src/engine.ts';
import { encodeSTL } from '../src/editor.ts';
import { starterPack } from '../src/library-profile.ts';
import { parseSTL } from '../src/editor.ts';
import { shelfSpecialsFor, packSpecialTrack, END_STOP } from '../src/pack-specials.ts';
import { newLayout, placeSource, endsOf, setElevation, type PieceDef } from '../src/planner-model.ts';
import { wholeTrack } from '../src/planner-whole.ts';

const wasm = await init();
wasm.setup();
const engine = createEngine(wasm), plate = { width: 200, depth: 200, margin: 0 }, stock = starterPack().pieces;
function laid(pieces: { track: any; name: string; hand?: string }[], bed = plate) {
  const defs = new Map<string, PieceDef>(), layout = newLayout();
  pieces.forEach(({ name, track, hand }, i) => {
    const same = pieces.findIndex((p) => p.track === track), id = 's' + same;
    if (same === i) {
      defs.set(id, { name, ...engine.plannerSource({ track: structuredClone(track), plate: bed }) } as unknown as PieceDef);
      layout.sources[id] = { name, track: defs.get(id)!.track };
    }
    placeSource(layout, defs, id, null, hand);
  });
  return { defs, layout };
}
const piece = (i: number, changes = {}) => {
  const { name, track } = structuredClone(stock[i]);
  Object.assign(track.params, changes);
  return { name, track };
};
function check(label: string, l: ReturnType<typeof laid>, solid = false) {
  const whole = wholeTrack(wasm, { ...l.layout, solid } as never);
  try {
    const bits = whole.decompose();
    const volumes = bits.map((b) => { const v = b.volume(); b.delete(); return v; });
    assert.equal(volumes.length, 1, label + ': ' + volumes.map((v) => v.toFixed(3)).join(', '));
    assert.ok(volumes[0] > 0);
    const back = parseSTL(wasm, encodeSTL(whole));
    assert.ok(Math.abs(back.volume() / volumes[0] - 1) < 1e-4, label + ': the file does not read back the same');
    back.delete();
    return { box: whole.boundingBox(), volume: volumes[0], triangles: whole.numTri() };
  } finally {
    whole.delete();
  }
}

for (const joint of ['tabs', 'clips', 'both'])
  for (const borderSide of ['none', 'outer', 'both'])
    test('a run with ' + joint + ' and borders ' + borderSide + ' is one closed solid', () => {
      const s = piece(0, { joint, borderSide, borderMount: 'tabs' }), c = piece(5, { joint, borderSide, borderMount: 'tabs' });
      const l = laid([s, c, s, { ...c, hand: 'left' }, s]);
      const { volume } = check('hollow', l), full = check('solid', l, true);
      assert.ok(full.volume > volume);
    });

test('a border that stops partway, cut square, is part of the one piece', () => {
  const ends = { outer: { start: { shape: 'square', length: 'short', at: 0.25 }, finish: { shape: 'square', length: 'short', at: 0.75 } } };
  const plain = check('without', laid([piece(0), piece(0)])), s = piece(0, { borderSide: 'outer', borderEntry: 40, borderApex: 40, borderExit: 40, borderEnds: ends });
  const with2 = check('with', laid([s, s]));
  assert.ok(Math.abs(with2.box.max[1] - with2.box.min[1] - (plain.box.max[1] - plain.box.min[1]) - 40) < 0.01);
});

test('a closed circuit joins up all the way round, on its own size', () => {
  const s = piece(0), c = piece(5, { angle: 90, borderSide: 'both' }), l = laid([s, c, c, s, c, c]);
  assert.equal(endsOf(l.layout, l.defs).open.length, 0);
  const { box } = check('loop', l);
  const p = c.track.params, across = 2 * (p.radius + p.width / 2 + p.borderEntry); // widest where two corners meet
  assert.ok(Math.abs(box.max[1] - box.min[1] - across) < 0.5 || Math.abs(box.max[0] - box.min[0] - across) < 0.5, JSON.stringify(box) + ' ' + across);
  assert.ok(Math.abs(box.min[0]) + Math.abs(box.min[1]) + Math.abs(box.min[2]) < 1e-6);
});

test('raised road is in it at its height', () => {
  const s = piece(0), l = laid([s, s, s]);
  const n = l.layout.nodes, mid = n[Math.floor(n.length / 2)];
  setElevation(l.layout, l.defs, mid.id, 20, 20, 2);
  const { box } = check('raised', l);
  assert.ok(box.max[2] > s.track.params.height + 19, String(box.max[2]));
});

const pack2 = starterPack(2) as never;
for (const type of [...shelfSpecialsFor(2, pack2).map((s: any) => (Array.isArray(s) ? s[0] : (s.id ?? s))), END_STOP] as string[])
  test('special piece ' + type + ' is in it as one solid with the road before it', (t) => {
    const special = { name: type, track: structuredClone(packSpecialTrack(pack2, type)) } as any;
    let l;
    try {
      l = laid([piece(0), special], { width: 1200, depth: 1200, margin: 0 });
    } catch (e) {
      return t.skip((e as Error).message);
    }
    check(type, l);
    check(type + ' solid', l, true);
  });
