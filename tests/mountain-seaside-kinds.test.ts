// The viaduct, the avalanche gallery, the promenade, the pier, the lighthouse
// and the beach huts: every choice of every setting prints, at four scales, and
// what cannot be made is refused with what to change.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { SCALES, atScale } from './industry-checks.ts';
import { sound } from './plain-kinds.ts';

const wasm = await Module();
wasm.setup();
const SMALL: Record<string, object> = {
  viaduct: { span: 120, clearance: 60, side: 40, archesLeft: 1, archesRight: 0, width: 50 }, snowgallery: { length: 90, span: 120, radius: 260, angle: 24 },
  promenade: { length: 220, lamps: 2 }, pier: { length: 260, headLength: 90, headWidth: 90, lamps: 2, span: 90, clearance: 60, trackAt: 90 }, lighthouse: { height: 180 }, beachhuts: { huts: 2 },
};
// Settings that show only with another one.
const WITH: Record<string, object> = { colour: {}, lamp: { lamps: 1 }, doors: { face: 'arches' } };
for (const [kind, small] of Object.entries(SMALL)) {
  const k = RALLY_KINDS[kind as 'viaduct'], scales = [...SCALES];
  test(k.title + ': it opens the same after saving, at every scale', () => {
    for (const s of SCALES) { const b = atScale({ kind, ...small }, s); assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b); sound(b, kind + ' 1:' + s); }
  });
  for (const [key, label, choices, , when] of k.fields) {
    if (!Array.isArray(choices) || key === 'walls' || key === 'paving') continue;
    test(k.title + ', ' + label + ': every choice', () => {
      choices.forEach(([id]: readonly [string, string], i: number) => sound(atScale({ kind, ...small, ...(when && { [when[0]]: when[1] }), ...WITH[key], [key]: id }, scales[i % 4]), kind + ' ' + key + ' ' + id + ' 1:' + scales[i % 4]));
    });
  }
}
test('the walls of the four of stone take every texture, worn or not', () => {
  const walls = RALLY_KINDS.viaduct.fields.find(([key]) => key === 'walls')![2] as readonly (readonly [string, string])[];
  walls.forEach(([id], i) => { const kind = ['viaduct', 'snowgallery', 'promenade', 'lighthouse'][i % 4]; sound({ kind, ...SMALL[kind], walls: id, wear: (i % 3) * 30 }, kind + ' ' + id); });
});
const refuses = (b: object, says: RegExp) => assert.throws(() => validateBuilding(b), says);
test('what cannot be made is refused, with what to change', () => {
  refuses({ kind: 'viaduct', clearance: 130, edgeHigh: 30, arches: 'full', span: 300, archesLeft: 8, archesRight: 8, side: 200 }, /arches or the edges lower|take fewer arches/);
  refuses({ kind: 'viaduct', top: 'rails', width: 14 }, /no room for rails/);
  refuses({ kind: 'snowgallery', span: 300, roofSlope: 25 }, /less steep, or the road narrower/);
  refuses({ kind: 'snowgallery', bend: 'in', radius: 160 }, /larger radius/);
  refuses({ kind: 'promenade', length: 60, lamps: 0 }, /None for the steps/);
  refuses({ kind: 'promenade', high: 128 }, /steps would be too long for the plate: make it at most 1\d\d mm high/);
  refuses({ kind: 'promenade', lamps: 12 }, /lamp posts stand too close/);
  refuses({ kind: 'pier', under: 'track', trackAt: 40 }, /too close to the shore/);
  refuses({ kind: 'pier', under: 'track', length: 200 }, /too short to go over the track/);
  refuses({ kind: 'pier', length: 356, headLength: 192, scale: 24, lamps: 7, lamp: 'hook' }, /so many lamp posts/);
  refuses({ kind: 'pier', headWidth: 40 }, /narrower than the pier/);
  refuses({ kind: 'lighthouse', head: 100, foot: 60 }, /wider at the top/);
  refuses({ kind: 'lighthouse', foot: 150, head: 30, height: 200 }, /for windows/);
  refuses({ kind: 'lighthouse', railHigh: 30, glass: 14 }, /railing as high as its glass/);
  refuses({ kind: 'beachhuts', width: 40, rise: 60 }, /too steep: let them rise at most 48 mm/);
  refuses({ kind: 'beachhuts', base: 0 }, /porch needs a deck/);
});
// Each of these came out wrong in the check with random settings.
const FOUND: [string, object][] = [
  ['a lattice railing on a small viaduct, in one body', { kind: 'viaduct', scale: 64, span: 90.01517773792855, clearance: 32.110394958458095, archesLeft: 1, archesRight: 1, side: 21.276364134008233, pier: 8.807311536188848, arches: 'low', width: 38.30541802118785, top: 'road', edge: 'lattice', edgeHigh: 10.860488536935527, walls: 'plain', wear: 0 }],
  ['the sleepers of a railway at the joints of its deck', { kind: 'viaduct', span: 141.8, clearance: 72, side: 57.5, pier: 17.2, width: 78, top: 'rails' }],
  ['a wide arch at 1:24 in three lengths', { kind: 'viaduct', scale: 24, span: 400, clearance: 95.4, side: 50, pier: 24, width: 96, top: 'track' }],
  ['battlements cut at the middle of an arch', { kind: 'viaduct', span: 204.3, clearance: 82.2, side: 54.9, pier: 15.1, width: 82.9, top: 'track', edge: 'battlements', edgeHigh: 29.4 }],
  ['the faces of a long viaduct with one very wide arch', { kind: 'viaduct', scale: 24, span: 353.654, clearance: 79.6, archesLeft: 6, archesRight: 1, side: 85.227, pier: 38.468, width: 90, edge: 'none' }],
  ['ribs over a wide road at 1:24 in three lengths', { kind: 'snowgallery', scale: 24, length: 318, span: 400, clearance: 74.3, roofSlope: 7.3, pillars: 'arches', apart: 43 }],
  ['a wall of old bricks round a bend, without crumbs', { kind: 'snowgallery', bend: 'out', radius: 384.9, angle: 38, span: 224, clearance: 51, pillars: 'straight', apart: 36.5, roof: 'grass', walls: 'oldbrick', wear: 87 }],
  ['snow over the edge of a steep roof', { kind: 'snowgallery', scale: 43, length: 233.5, span: 140, clearance: 70.6, roofSlope: 21.3, pillars: 'vee', apart: 49.8 }],
  ['snow over the edge of a steep roof round a bend', { kind: 'snowgallery', scale: 43, bend: 'in', radius: 291.7, angle: 21.3, span: 208.5, clearance: 27.5, roofSlope: 25, apart: 32 }],
  ['ribs in two lengths, neither longer than the plate', { kind: 'snowgallery', scale: 24, length: 200, span: 343.6, clearance: 81.2, roofSlope: 3.3, apart: 72, roof: 'bare' }],
  ['grass over the edge of a steep roof round a bend', { kind: 'snowgallery', bend: 'in', radius: 464.9, angle: 20.4, span: 150.3, clearance: 91, roofSlope: 23, roof: 'grass', apart: 45 }],
  ['the low edge of a steep bare roof at 1:64', { kind: 'snowgallery', scale: 64, length: 173, span: 77.8, clearance: 44.9, roofSlope: 21.8, roof: 'bare', apart: 33.5 }],
  ['a high lattice railing without crumbs', { kind: 'promenade', length: 357, depth: 87.8, high: 69, steps: 'left', railing: 'lattice', railHigh: 31.7, lamps: 0 }],
  ['the ribs of the middle run of a bend lie on their side', { kind: 'snowgallery', scale: 24, bend: 'in', radius: 381.04263783481093, angle: 128.5519245842248, span: 227.9, clearance: 114.2, roofSlope: 7.07, pillars: 'vee', apart: 41.7, roof: 'bare' }],
  ['a walk of boards without crumbs', { kind: 'promenade', scale: 24, length: 434.34149177481487, depth: 146.67866824990077, high: 75.575097673561, paving: 'boards', railing: 'none', lamps: 0 }],
  ['a deep walk of parquet without flakes', { kind: 'promenade', scale: 43, length: 239.34399063282876, depth: 262.2985277662664, high: 48.46944155510457, paving: 'parquet', railing: 'none', steps: 'none', lamps: 0 }],
  ['a deep promenade, its ends in two', { kind: 'promenade', scale: 24, length: 256, depth: 359, high: 78, face: 'plain', walls: 'rivets', lamps: 0 }],
  ['the bands of a worn sea wall', { kind: 'promenade', length: 195, depth: 44, high: 103, walls: 'english', wear: 87, lamps: 0 }],
  ['a long name over a pier', { kind: 'pier', text: 'PADDOCK', width: 48, head: 'none', lamps: 0 }],
  ['a lamp post with one globe and a knob on it, at 1:43', { kind: 'pier', scale: 43, length: 300, width: 43, high: 29.3, head: 'none', lamps: 2, lamp: 'one' }],
  ['a pier with hardly room for a row of piles past the track', { kind: 'pier', scale: 64, length: 148.7, width: 28.9, under: 'track', span: 72.7, clearance: 24.9, trackAt: 48.4, piles: 'iron', apart: 34, head: 'platform', headLength: 53.7, headWidth: 63, lamps: 0 }],
  ['the sill of a window in an eight-sided lighthouse', { kind: 'lighthouse', shape: 'eight', height: 180 }],
  ['the bars of a window where an eight-sided lighthouse leans in much', { kind: 'lighthouse', shape: 'eight', profile: 'curved', height: 170.7, foot: 103.3, head: 51.7, windowRows: 2 }],
  ['a window just over the joint of a curved lighthouse', { kind: 'lighthouse', scale: 24, height: 290.9, foot: 149, head: 82, door: false, glass: 38, rail: 'solid', railHigh: 10, profile: 'curved', windowRows: 1 }],
  ['huts on a high deck', { kind: 'beachhuts', huts: 1, width: 37.3, depth: 56, high: 42.2, rise: 41.5, base: 28.8, porch: 10.9, colour: 'yellow', numbers: false }],
  ['huts with upright stripes in one body', { kind: 'beachhuts', scale: 24, huts: 1, width: 54.571, depth: 52.542, high: 34.9, rise: 14.076, base: 5.255, porch: 10.24, colour: 'yellow', stripes: 'upright', numbers: false }],
  ['steep huts, their walls thin at the top', { kind: 'beachhuts', scale: 24, huts: 1, width: 77.6, depth: 89, high: 102, rise: 51.8, porch: 0 }],
];
for (const [name, b] of FOUND) test('found: ' + name, () => sound(b, name));
test('a part cut into more than six pieces has a letter for each, and no piece ends in a sliver', () => {
  const parts = buildGarage(wasm, validateBuilding(FOUND.find(([name]) => /very wide arch/.test(name))![1]), { width: 200, depth: 200, margin: 5 }) as KitPart[];
  assert.ok(parts.filter((p) => /^front-/.test(p.id)).length > 6);
  assert.deepEqual(parts.filter((p) => /undefined/.test(p.id + p.name)), []);
  assert.deepEqual(checkKit(parts.filter((p) => /^(front|back)-/.test(p.id))).filter((p) => (p.thin?.volume ?? 0) > 2.5), []);
  parts.forEach((p) => p.solid.delete());
});

test('the snow and the grass of an avalanche gallery run on from one length of its roof into the next', () => {
  for (const roof of ['snow', 'grass']) {
    const parts = buildGarage(wasm, validateBuilding({ kind: 'snowgallery', length: 240, roof }));
    try {
      const skinTop = (id: string, x: number) => {
        const m = parts.find((p) => p.id === id)!.solid.getMesh(), tops = new Map<number, number>();
        for (let i = 0; i < m.vertProperties.length; i += m.numProp) { const [px, y, z] = m.vertProperties.subarray(i, i + 3); if (Math.abs(px - x) < 0.02) tops.set(Math.round(y * 100), Math.max(z, tops.get(Math.round(y * 100)) ?? 0)); }
        return tops;
      };
      const joint = 120, a = skinTop('roof-1b', joint - 0.05), b = skinTop('roof-2b', joint + 0.05), both = [...a.keys()].filter((y) => b.has(y));
      assert.ok(both.length > 10, roof + ': ' + both.length + ' points to compare');
      for (const y of both) assert.ok(Math.abs(a.get(y)! - b.get(y)!) < 0.25, roof + ' at y ' + y / 100 + ': ' + a.get(y) + ' and ' + b.get(y));
    } finally {
      for (const p of parts) p.solid.delete();
    }
  }
});
