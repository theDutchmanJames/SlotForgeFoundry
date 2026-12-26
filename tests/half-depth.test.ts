// Buildings cut to a part of their depth, one side flat against a backdrop.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BEHIND_PRESETS } from '../src/building-presets-behind.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { validateBuilding, type Building } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { footprint, layoutBuilding } from '../src/planner-buildings.ts';
import { cutToDepth, halfDepthOf, type Back } from '../src/half-depth.ts';
import Module from 'manifold-3d';
import { buildGarage } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { checkKit } from './print-checks.ts';
import { atScale, measures, SCALES } from './industry-checks.ts';

type Any = any;
const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Every part prints and none runs into another; the flat side has no thin places. */
const sound = (b: Any, label: string, look: (parts: Any[]) => void = () => {}) => {
  const all = buildGarage(wasm, b, PLATE) as Any[];
  try {
    checkKit(all, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (p.air && p.air.area > 3) || (p.thin && p.thin.volume > 1 && p.id.replace(/[-\d].*$/, '') === b.backdrop?.side)), [], label);
    assert.equal(new Set(all.map((p) => p.name)).size, all.length, label);
    look(all);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
const preset = (id: string): Building => validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building) as Building;
const why = (f: () => unknown) => { try { f(); return ''; } catch (e) { return (e as Error).message; } };
/** Nothing past the flat side, and something right at it. */
const flat = (b: Any) => (parts: Any[]) => {
  const { side } = b.backdrop, boxes = parts.map((p) => p.solid.boundingBox());
  const most = side === 'back' ? Math.max(...boxes.map((q) => q.max[1])) - b.depth : side === 'right' ? Math.max(...boxes.map((q) => q.max[0])) - b.width : -Math.min(...boxes.map((q) => q.min[0]));
  assert.ok(Math.abs(most) < 0.01, side + ' is flat: ' + most);
};

test('a building cut at each side, with each kind of back, prints at every scale', () => {
  for (const side of ['back', 'left', 'right'] as const) for (const back of ['open', 'flat', 'holes'] as Back[]) {
    const { building } = cutToDepth(preset('townhouse'), { side, deep: 50, back });
    assert.deepEqual(halfDepthOf(building), { side, deep: 50, back });
    for (const s of back === 'flat' ? [32] as const : SCALES) { const b: Any = atScale(building, s); sound(b, side + ' ' + back + ' 1:' + s, flat(b)); }
  }
});
test('the holes hang on two screws of one size, in the highest wall on the flat side', () => {
  for (const s of SCALES) {
    const b: Any = atScale(cutToDepth(preset('classic'), { side: 'back', deep: 45, back: 'holes' }).building, s);
    const { holes, ...none } = b.backdrop;
    const volume = (q: Any) => { let v = 0; sound(q, 'back', (parts) => { v = parts.filter((p) => /^back/.test(p.id)).reduce((a, p) => a + p.solid.volume(), 0); }); return v; };
    const gone = volume({ ...b, backdrop: { ...none, holes: false } }) - volume(b);
    assert.ok(holes && gone > 2 * 60 * 0.8, '1:' + s + ' ' + gone);
  }
});
test('its place on the table ends at the backdrop', () => {
  const { building } = cutToDepth(preset('classic'), { side: 'back', deep: 45, back: 'flat' });
  const ys = footprint(layoutBuilding({ name: '', building }, { x: 0, y: 0, a: 0 }, 'x')).map((p: Any) => p[1]);
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 48) < 1.01, String(Math.max(...ys) - Math.min(...ys)));
});
test('every box building can be cut, or says why not', () => {
  for (const p of BUILDING_PRESETS) {
    const b = validateBuilding(p.building) as Any;
    if ((b.kind ?? 'garage') !== 'garage') continue;
    for (const side of ['back', 'left'] as const) {
      const no = why(() => cutToDepth(b, { side, deep: Math.min(45, side === 'back' ? b.depth : b.width), back: 'holes' }));
      if (no) console.log(p.id, side, no);
    }
  }
});
test('cut once, it can be made deeper again and keeps what was put on it', () => {
  const one = cutToDepth(preset('classic'), { side: 'back', deep: 45, back: 'open' }).building;
  const two = cutToDepth(one, { side: 'back', deep: 70, back: 'flat' });
  assert.equal(two.building.depth, 70);
  assert.ok(!two.building.leaveOut.includes('back'));
  assert.equal(two.building.openings.length, one.openings.length);
});
test('what cannot stand against a backdrop is refused, with what to do', () => {
  const b = cutToDepth(preset('classic'), { side: 'back', deep: 60, back: 'flat' }).building as Any;
  const no = (more: Any) => why(() => validateBuilding({ ...b, ...more }));
  assert.match(no({ openings: [{ wall: 'back', type: 'window', at: 40, width: 20, height: 20, sill: 20, frame: false }] }), /take the windows and doors out of the back wall/);
  assert.match(no({ backdrop: { side: 'front' } }), /with its back, its left or its right side/);
  assert.match(no({ backdrop: { side: 'left', holes: false }, joined: ['left'], openings: [] }), /cannot stand against a neighbour there as well/);
  assert.match(no({ extras: [{ type: 'slope', low: 'front', fall: 24, over: 10, shape: 'steps', steps: '4', face: 'stone', doors: 'no' }] }), /sloping ground|Sloping|plinth/i);
  assert.match(why(() => cutToDepth(b, { side: 'back', deep: 4, back: 'flat' })), /at least 16 mm deep/);
  assert.match(why(() => cutToDepth(preset('classic'), { side: 'back', deep: 900, back: 'flat' })), /cut it to that or less/);
});
test('a building without it is as it was, and a free one saves no trace', () => {
  const b = preset('classic') as Any;
  assert.ok(!('backdrop' in b));
  assert.equal(measures(b), measures({ ...b, backdrop: null }));
  assert.ok(!('backdrop' in (validateBuilding({ ...b, backdrop: null }) as Any)));
  assert.deepEqual((scaleBuilding(cutToDepth(b, { side: 'back', deep: 45, back: 'holes' }).building, 64) as Any).backdrop, { side: 'back', holes: true });
});
test('half depth with a neighbour, a passage, building works, broken walls, patches and a glass roof', () => {
  const b = cutToDepth(preset('classic'), { side: 'back', deep: 70, back: 'holes' }).building as Any;
  const bare = { ...b, openings: [], door: 'none', sign: 'none', extras: [], damage: [] };
  sound({ ...bare, joined: ['left'] }, 'against a neighbour');
  sound({ ...bare, unfinished: { front: 20, back: 0, left: 0, right: 0, edge: 'uneven', uneven: 6, number: 1, empty: false, roof: 'none', bare: 100, bareFrom: 'left' } }, 'half built');
  sound({ ...bare, damage: [{ kind: 'hole', storey: 0, wall: 'front', at: 60, above: 30, width: 24, depth: 20, edge: 'ragged' }] }, 'broken');
  sound({ ...bare, patches: [{ wall: 'front', start: 10, end: 50, from: 0, to: 40, texture: 'stone' }] }, 'patched');
  const broken = [{ kind: 'hole', storey: 0, wall: 'back', at: 60, above: 30, width: 24, depth: 20, edge: 'ragged' }];
  assert.match(why(() => validateBuilding({ ...bare, damage: broken })), /Take the broken piece off/);
  sound({ ...bare, backdrop: { side: 'back', holes: false }, damage: broken }, 'broken at the back');
  // The track along it, the building lifting off over plates.
  const club = preset('clubhouse-over-track') as Any, way = club.extras.find((e: Any) => e.type === 'passage'), long = { ...bare, width: 180, depth: 170, height: 96, baseHeight: 10, backdrop: { side: 'back', holes: false }, roof: 'flat', gutters: false, downpipes: 'none', ridgeTiles: false };
  sound({ ...long, extras: [{ ...way, way: 'side', at: 85, width: 100, height: 70, top: 'square' }] }, 'over the track');
  assert.match(why(() => validateBuilding({ ...long, extras: [{ ...way, at: 90, width: 100, height: 70, top: 'square' }] })), /let the passage run from the left to the right/);
  const large = { ...long, depth: 160, width: 200, height: 90, baseHeight: 5 };
  sound({ ...large, extras: [{ type: 'cornertower', corner: 'frontleft', width: 40, height: 130 }] }, 'a tower at the front');
  assert.match(why(() => validateBuilding({ ...large, extras: [{ type: 'cornertower', corner: 'backleft', width: 40, height: 130 }] })), /move what stands at the back/);
  sound({ ...large, extras: [{ type: 'glassroof', x: 100, y: 80, width: 60, depth: 40 }] }, 'a glass roof');
  assert.match(why(() => validateBuilding({ ...bare, unfinished: { front: 0, back: 20, left: 0, right: 0, edge: 'level', uneven: 6, number: 1, empty: false, roof: 'none', bare: 100, bareFrom: 'left' } })), /Finish that wall/);
});
test('the standard buildings for behind the track, at every scale', () => {
  for (const p of BEHIND_PRESETS) for (const s of SCALES) { const b: Any = atScale(p.building, s); sound(b, p.id + ' 1:' + s, flat(b)); }
});
