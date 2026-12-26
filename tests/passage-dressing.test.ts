// A passage through a building and a building on a slope, together with what
// else its walls and roof can have: brick bands, ivy, adverts, patches, holes,
// turrets, lanterns. Every part still prints, and none runs into another.
import assert from 'node:assert/strict';
import test from 'node:test';
import { atScale, sound } from './industry-checks.ts';

const HOUSE = { door: 'none', width: 150, depth: 110, height: 90, roof: 'flat', wallTexture: 'brick', openings: [], overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const WAY = { type: 'passage', at: 75, width: 40, height: 55 }, SLOPE = { type: 'slope' };
const TURRET = { type: 'cornertower', foot: 'steps', start: 60, rows: '1', height: 160 };
const BANDS = ['colour', 'proud', 'soldier', 'dentil', 'tooth'].map((style, i) => ({ wall: 'all', style, from: 8 + i * 15, rows: style === 'soldier' ? 2 : 1, every: 0, colour: 'buff' }));
const IVY = [{ wall: 'front', kind: 'ivy', root: 'left', at: 0, width: 150, height: 86, coverage: 100, number: 1 }];
const HOLE = [{ wall: 'front', at: 28, width: 30, depth: 25, kind: 'hole', above: 20, storey: 0 }];
const PATCH = [{ wall: 'front', texture: 'stone', start: 0, end: 75, from: 0, to: 90 }];
const advert = (more: object = {}) => [{ wall: 'front', start: 5, end: 145, from: 12, to: 70, lines: ['TEA'], ground: 'cream', ink: 'fadedBlue', border: 'line', wear: 30, number: 2, cut: false, ...more }];
const both = (more: object, label: string) => { for (const s of [32, 64] as const) sound(atScale({ ...HOUSE, ...more }, s), label + ' 1:' + s); };

test('round the ends of a passage', () => {
  both({ brickBands: BANDS, extras: [{ ...WAY, edge: 'key' }] }, 'bands');
  both({ climbers: IVY, extras: [{ ...WAY, track: 'yes' }] }, 'ivy over it');
  both({ adverts: advert({ from: 66, to: 88 }), extras: [{ ...WAY, height: 45 }] }, 'an advert above it');
  both({ damage: HOLE, extras: [WAY, TURRET] }, 'a hole and a turret beside it');
  assert.throws(() => sound({ ...HOUSE, adverts: advert(), extras: [WAY] }, 'advert'), /Painted advert 1 runs over the front passage/);
  assert.throws(() => sound({ ...HOUSE, patches: PATCH, extras: [WAY] }, 'patch'), /Passage runs into the patch .*: put its middle at \d+ mm/);
});
test('on a slope', () => {
  both({ brickBands: BANDS, climbers: IVY, extras: [SLOPE] }, 'bands and ivy');
  both({ patches: PATCH, damage: [{ ...HOLE[0], at: 110 }], extras: [SLOPE] }, 'a patch and a hole');
  both({ adverts: advert(), extras: [SLOPE, { type: 'lantern', x: 75, y: 55 }] }, 'an advert and a lantern');
  both({ extras: [SLOPE, TURRET] }, 'a turret');
});
test('with scaffolding, and half built', () => {
  const site = (more: object = {}) => ({ unfinished: { front: 24, back: 10, left: 20, right: 30, edge: 'corners', uneven: 14, number: 3, empty: true, roof: 'none', bare: 100, bareFrom: 'back', ...more } }), SCAFFOLD = { type: 'scaffold', to: 150 };
  both({ extras: [{ ...WAY, way: 'side', at: 55, track: 'yes' }, SCAFFOLD] }, 'a track the other way');
  both({ ...site(), extras: [{ ...WAY, height: 50 }] }, 'half built with a passage');
  both({ ...site(), extras: [SLOPE] }, 'half built on a slope');
  assert.throws(() => sound({ ...HOUSE, extras: [{ ...WAY, track: 'yes' }, SCAFFOLD] }, 'track'), /Passage runs into scaffolding/);
  assert.throws(() => sound({ ...HOUSE, ...site({ front: 45 }), extras: [{ ...WAY, height: 50 }] }, 'low'), /The front wall stops under the top of the front passage: at most \d+ mm/);
  assert.throws(() => sound({ ...HOUSE, extras: [SLOPE, SCAFFOLD] }, 'slope'), /Scaffolding stands on the ground, and here that slopes/);
  assert.throws(() => sound({ ...HOUSE, extras: [SLOPE, { type: 'shores', wall: 'front', at: 75 }] }, 'slope'), /Timber props stand on the ground/);
});
