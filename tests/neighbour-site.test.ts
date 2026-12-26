// A building between two neighbours together with what was made apart from it:
// scaffolding, timber props, a passage and walls still going up.
import assert from 'node:assert/strict';
import test from 'node:test';
import { atScale, measures, sound } from './industry-checks.ts';

const HOUSE = { door: 'none', width: 150, depth: 110, height: 90, roof: 'flat', wallTexture: 'brick', openings: [], overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const BETWEEN = { ...HOUSE, joined: ['left', 'right'] }, EXTRA = /^extra/;
const both = (b: object, label: string) => { for (const s of [32, 64] as const) sound(atScale(b, s), label + ' 1:' + s, /./); };

test('scaffolding before a house between two others is not cut off at its neighbours', () => {
  for (const ladder of ['left', 'right']) {
    const extras = [{ type: 'scaffold', to: 150, ladder, foot: 'striped', sheet: 'net' }];
    both({ ...BETWEEN, extras }, 'ladder ' + ladder);
    assert.deepEqual(measures({ ...BETWEEN, extras }, EXTRA), measures({ ...HOUSE, extras }, EXTRA));
  }
  assert.throws(() => sound({ ...BETWEEN, extras: [{ type: 'scaffold', to: 150, corner: 'left', next: 60 }] }, 'corner'), /The left side stands against a neighbour/);
});
test('props, a passage and a house still going up between two others', () => {
  both({ ...BETWEEN, extras: [{ type: 'shores', wall: 'front', at: 75 }] }, 'props');
  both({ ...BETWEEN, extras: [{ type: 'passage', at: 75, width: 40, height: 50 }] }, 'passage');
  both({ ...BETWEEN, unfinished: { front: 24, back: 10, left: 20, right: 30, edge: 'corners', uneven: 14, number: 3, empty: true, roof: 'none', bare: 100, bareFrom: 'back' } }, 'half built');
});
