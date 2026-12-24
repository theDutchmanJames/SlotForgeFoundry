// The paddock kits and the track bridges: sound at every scale and at the ends
// of their ranges, cut into pieces where they are longer than the plate, and
// standing clear of the track in the Track Planner.
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildingLayout, validateBuilding } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { halves } from '../src/geometry/plain-shapes.ts';
import { shapeOf, spanOf } from '../src/planner-buildings.ts';
import { sound } from './plain-kinds.ts';

const KITS: Record<string, object[]> = {
  carshelter: [{}, { bays: 1, back: false, bayWidth: 130, depth: 60, height: 40, text: 'P1' }],
  hangar: [{}, { width: 260, height: 120, bays: 1, doors: 'shut', text: '' }, { width: 80, height: 40, bays: 1, doors: 'none' }],
  roundtower: [{}, { storeys: 1, width: 50, deck: 8, text: '' }, { storeys: 3, width: 100, deck: 20, height: 40 }],
  carousel: [{}, { count: 6, width: 80, deck: 8, steps: false }, { count: 16, width: 135, deck: 50 }],
  tripleboard: [{}, { width: 60, height: 20, text: '' }],
  trackbridge: [{}, { style: 'covered', text: 'GRAND PRIX' }, { style: 'bow', span: 290 }, { span: 80, clearance: 50, stairs: false }, { style: 'covered', span: 120, width: 90 }, { style: 'bow', span: 80, width: 24 }],
};
for (const [kind, inputs] of Object.entries(KITS)) {
  test(kind + ' is sound as it comes and at the ends of its ranges', () => inputs.forEach((b, i) => sound({ kind, ...b }, kind + ' ' + i)));
  test(kind + ' is sound at 1:24, 1:43 and 1:64, its counts kept', () => {
    const b = validateBuilding({ kind }) as unknown as Record<string, number>;
    for (const scale of [24, 43, 64] as const) {
      const s = scaleBuilding(b as never, scale) as Record<string, number>;
      for (const key of ['bays', 'storeys', 'count']) assert.equal(s[key], b[key], key);
      sound(s, kind + ' 1:' + scale);
    }
  });
}
test('a long part is cut into pieces that fit, two sides in different places', () => {
  assert.deepEqual(halves(0, 185), [[0, 185]]);
  for (const [long, share] of [[186, 0.5], [450, 0.55], [450, 0.45], [365, 0.55]]) {
    const cuts = halves(-10, long - 10, share);
    assert.equal(cuts[0][0], -10);
    assert.equal(cuts.at(-1)![1], long - 10);
    cuts.forEach(([a, b], i) => assert.ok(b > a && b - a <= 185.001 && (!i || cuts[i - 1][1] === a)));
  }
  const ids = (style: string) => buildingLayout(validateBuilding({ kind: 'trackbridge', style })).parts.map((p) => p.id);
  assert.ok(ids('suspension').includes('side-1-b') && ids('covered').includes('roof-b') && ids('bow').includes('deck-b'));
});
test('a track bridge stands beside the track and clear over it; the others stand on the table', () => {
  const b = validateBuilding({ kind: 'trackbridge' }) as never, span = spanOf(b)!;
  assert.equal(span.under(120, 20), 90);
  assert.equal(span.feet.length, 2);
  assert.ok(span.feet[0][2] <= 0 && span.feet[1][0] >= 240);
  assert.ok(Math.abs(spanOf(scaleBuilding(b, 64) as never)!.under(0, 0) - 45) < 0.01);
  for (const kind of Object.keys(KITS)) {
    const own = validateBuilding({ kind }) as never;
    if (kind !== 'trackbridge') assert.equal(spanOf(own), null, kind);
    assert.ok(shapeOf(own)!.front!.p.every(Number.isFinite), kind);
  }
});
test('what they refuse', () => {
  assert.throws(() => validateBuilding({ kind: 'hangar', width: 80, height: 70 }), /three quarters/);
  assert.throws(() => validateBuilding({ kind: 'trackbridge', style: 'rope' }), /style/);
  assert.throws(() => validateBuilding({ kind: 'carousel', count: 5 }), /arches: 6 to 16/);
  assert.throws(() => validateBuilding({ kind: 'tripleboard', text: 'A, ~' }), /no letter/);
});
