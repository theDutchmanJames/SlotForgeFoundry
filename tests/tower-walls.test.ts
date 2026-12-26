// Towers together with what else can be done to the wall they stand against:
// patches of another material, holes, the outer layer off, a heap of rubble.
// Every part still prints, and none runs into another.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, type KitPart } from '../src/geometry/building.ts';
import { atScale, sound } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();

const HOUSE = { door: 'none', width: 140, depth: 110, height: 90, roof: 'flat', wallTexture: 'brick', openings: [], overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const PATCH = { wall: 'front', texture: 'stone', start: 0, end: 140, from: 0, to: 90 };
const CORNER = { type: 'cornertower' }, CLOCK = { type: 'clocktower', wall: 'front', at: 70, clocks: '1', height: 180 };
const hole = (more: object) => [{ wall: 'front', at: 70, width: 40, depth: 25, kind: 'hole', above: 20, storey: 0, ...more }];
const both = (more: object, label: string) => { for (const s of [32, 64] as const) sound(atScale({ ...HOUSE, ...more }, s), label + ' 1:' + s); };

test('a tower against a wall with patches', () => {
  both({ patches: [PATCH], extras: [CORNER] }, 'behind a corner tower');
  both({ patches: [{ ...PATCH, end: 40, to: 40 }], extras: [CORNER] }, 'half behind it');
  both({ patches: [{ ...PATCH, texture: 'ashlar', start: 70 }], wallTexture: 'boards', extras: [CLOCK] }, 'half behind a clock tower');
  both({ patches: [{ ...PATCH, end: 75 }], extras: [{ ...CORNER, foot: 'steps', start: 52, rows: '1', height: 160 }] }, 'under a turret');
});
test('a tower against a broken wall', () => {
  both({ damage: hole({}), extras: [CLOCK] }, 'a hole behind it');
  both({ damage: hole({ at: 34 }), extras: [CORNER] }, 'a hole at the corner');
  both({ damage: hole({ kind: 'skin' }), extras: [CLOCK] }, 'the outer layer off');
});
test('a heap of rubble lies in front of a tower, not hidden inside it', () => {
  const heap = (rubble: number, width: number) => {
    const parts = buildGarage(wasm, { ...HOUSE, damage: hole({ above: 0, rubble, width }), extras: [CLOCK] }, { width: 200, depth: 200, margin: 5 }) as KitPart[];
    try {
      const it = parts.find((p) => p.id === 'rubble-1')!;
      for (const p of parts) if (p !== it) { const over = p.solid.intersect(it.solid); assert.ok(over.volume() < 1e-3, p.name); over.delete(); }
      assert.equal(it.solid.decompose().map((s) => s.delete()).length, 1);
      return it.solid.boundingBox();
    } finally { for (const p of parts) p.solid.delete(); }
  };
  // The tower is 44 mm wide and stands 22 mm out: the largest piece used to be the one inside it.
  assert.ok(heap(25, 80).min[1] < -24, 'it reaches out past the tower');
  assert.throws(() => heap(15, 25), /Rubble 1 has no room at the foot of the front wall/);
});
