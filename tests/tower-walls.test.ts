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
test('brick bands, ivy, adverts and shutters beside a tower', () => {
  const bands = ['colour', 'proud', 'soldier', 'dentil', 'tooth'].map((style, i) => ({ wall: 'all', style, from: 8 + i * 15, rows: style === 'soldier' ? 2 : 1, every: 0, colour: 'buff' }));
  const ivy = (wall: string, root: string) => ({ wall, kind: 'ivy', root, at: 0, width: 100, height: 84, coverage: 90, number: 1 });
  const advert = (start: number) => ({ wall: 'front', start, end: 136, from: 12, to: 70, lines: ['TEA'], ground: 'cream', ink: 'fadedBlue', border: 'line', wear: 30, number: 2, cut: false });
  const window = { wall: 'front', type: 'window', at: 58, width: 22, height: 30, sill: 26, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, shutters: true, boxed: true };
  const TURRET = { ...CORNER, foot: 'steps', start: 52, rows: '1', height: 160 };
  both({ brickBands: bands, extras: [CORNER] }, 'bands to a corner tower');
  both({ brickBands: bands, extras: [CLOCK] }, 'bands to a clock tower');
  both({ climbers: [ivy('front', 'left'), ivy('left', 'right')], extras: [TURRET] }, 'ivy round a turret, on both its walls');
  both({ climbers: [ivy('front', 'left')], extras: [CLOCK] }, 'ivy past a clock tower');
  both({ openings: [window], adverts: [{ ...advert(100), lines: ['TEA'] }], extras: [CORNER] }, 'shutters and an advert beside it');
  assert.throws(() => sound({ ...HOUSE, adverts: [advert(5)], extras: [CORNER] }, 'advert'), /Painted advert 1 runs over the corner tower/);
  assert.throws(() => sound({ ...HOUSE, adverts: [{ ...advert(5), wall: 'left', end: 105 }], extras: [CORNER] }, 'advert'), /Painted advert 1 runs over the corner tower/);
  assert.throws(() => sound({ ...HOUSE, adverts: [advert(5)], extras: [CLOCK] }, 'advert'), /Painted advert 1 runs over the clock tower/);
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
