// What a desert race adds: the clay house, the tall roadside sign, the covered
// walkway, the row of roof beams and a parapet of clay; each option, at the
// scales, and with what else a building has.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBuilding } from '../src/geometry/building.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const refused = (b: object, why: RegExp) => assert.throws(() => validateBuilding(b), why);
/** Every choice of a kind, one at a time, each another building than the standard one. */
const choices = (kind: string, but: readonly string[] = []) => {
  const defs = validateBuilding({ kind }) as unknown as Record<string, unknown>;
  return (RALLY_KINDS as unknown as Record<string, { fields: [string, string, unknown][] }>)[kind].fields.flatMap(([key, , of]) => (but.includes(key) || !(Array.isArray(of) || typeof defs[key] === 'boolean') ? [] : Array.isArray(of) ? of.map(([v]) => ({ [key]: v })).filter((o) => o[key] !== defs[key]) : [{ [key]: !defs[key] }]));
};
test('a clay house: every option builds soundly, at the largest and the smallest scale', () => {
  for (const o of choices('clayhouse')) for (const s of [32, 64] as const) sound(atScale({ kind: 'clayhouse', ...o }, s), 'clay house 1:' + s + ' ' + JSON.stringify(o));
  for (const s of SCALES) sound(atScale({ kind: 'clayhouse', storeys: 1, top: 'dome', ladder: false, beams: 'all', yard: 'left' }, s), 'one storey 1:' + s);
});
test('a clay house has no window behind its ladder, and says so where a storey does not fit', () => {
  const ids = (b: object) => measures({ kind: 'clayhouse', yard: 'none', ...b }).split(',').filter((t) => /^window-1-front/.test(t)).length;
  assert.equal(ids({ ladder: true }), 1); assert.equal(ids({ ladder: false }), 2);
  refused({ kind: 'clayhouse', storeys: 3, stepIn: 40 }, /no room for storey/); refused({ kind: 'clayhouse', width: 60 }, /./);
});
test('a tall roadside sign: every option, your own words, and the scales', () => {
  for (const o of [...choices('roadsign'), { text: 'MOTEL', second: '', third: '' }, { text: 'FUEL', second: 'LAST ONE', third: '' }]) for (const s of [32, 64] as const) sound(atScale({ kind: 'roadsign', ...o }, s), 'sign 1:' + s + ' ' + JSON.stringify(o));
  assert.notEqual(measures({ kind: 'roadsign', text: 'MOTEL' }), measures({ kind: 'roadsign', text: 'DINER' }));
});

const box = (o: object = {}) => ({ width: 160, depth: 90, height: 86, baseHeight: 5, door: 'none', roof: 'flat', openings: [], ...o });
const walk = (o: object = {}) => ({ type: 'coveredwalk', wall: 'front', at: 80, width: 150, reach: 34, high: 82, ...o });
/** With the braces in the corners: some of these are one part alone. */
const MINE = /^(extra-|brace)/;
test('a covered walkway: posts, roofs, floors and pumps, on every wall and at every scale', () => {
  for (const o of [{}, { posts: 'plain', top: 'plain', edge: 0 }, { posts: 'vee', top: 'ribs' }, { posts: 'arches', paint: 'walls' }, { floor: 'slab' }, { floor: 'boards', text: 'MOTEL', edge: 10 }, { reach: 92, apart: 150, pumps: '2' }, { reach: 92, apart: 150, pumps: '4', posts: 'vee' }])
    for (const s of SCALES) sound(atScale(box({ extras: [walk(o)] }), s), 'walkway 1:' + s + ' ' + JSON.stringify(o), MINE);
  for (const wall of ['back', 'left', 'right']) sound(box({ extras: [walk({ wall, at: 45, width: 80 })] }), wall, MINE);
});
test('a name on a walkway stands in its middle, whatever pieces its edge is cut in', () => {
  const b = box({ width: 312, extras: [walk({ at: 156, width: 304, text: 'MOTEL', edge: 12 })] }), names = measures(b, /^extra-1-sign/).split(/,(?=extra)/);
  assert.equal(names.length % 2, 1);
});
test('a covered walkway beside doors, storeys, a neighbour, a gable and a lift-off roof', () => {
  const door = { wall: 'front', type: 'door', at: 40, width: 25, height: 58, frame: false };
  sound(box({ openings: [door, { ...door, at: 120 }], extras: [walk()] }), 'doors', MINE);
  sound(box({ upper: [{ height: 60, openings: [] }], extras: [walk()] }), 'two storeys', MINE);
  sound(box({ roof: 'gable', ridge: 'width', lift: { roof: true, floors: false, play: 0.3, ties: 2 }, extras: [walk({ high: 80 })] }), 'lift-off gable', MINE);
  sound(box({ depth: 45, extras: [walk()] }), 'half depth', MINE);
  refused(box({ openings: [{ ...door, height: 74 }], extras: [walk()] }), /window or a door/);
  refused(box({ extras: [walk({ pumps: '2' })] }), /no room for pumps: let it reach/); refused(box({ extras: [walk({ pumps: '1', reach: 90, floor: 'slab' })] }), /take the floor or the pumps out/);
  refused(box({ extras: [walk({ high: 120 })] }), /too high for this wall/);
});
test('roof beams: their shapes, lengths and paint, over doors and beside other add-ons', () => {
  const beams = (o: object = {}) => ({ type: 'roofbeams', wall: 'front', at: 80, width: 140, above: 74, ...o });
  for (const o of [{}, { shape: 'square', paint: 'white' }, { shape: 'spout', spacing: 30 }, { size: 9, reach: 16 }]) for (const s of SCALES) sound(atScale(box({ extras: [beams(o)] }), s), 'beams 1:' + s + ' ' + JSON.stringify(o), MINE);
  sound(box({ extras: [beams({ above: 78 }), walk({ high: 74 })] }), 'over a walkway', MINE);
  refused(box({ openings: [{ wall: 'front', type: 'window', at: 80, width: 30, height: 30, sill: 48, frame: false }], extras: [beams({ above: 70 })] }), /window or a door/);
});
test('a parapet of clay round a flat roof and along a balcony prints, and is another shape than a solid one', () => {
  for (const s of SCALES) sound(atScale({ ...box({ roofRailing: true, railingStyle: 'clay' }), width: 110 }, s), 'clay parapet 1:' + s, /^roofrail/);
  assert.notEqual(measures(box({ roofRailing: true, railingStyle: 'clay' }), /rail/), measures(box({ roofRailing: true, railingStyle: 'solid' }), /rail/));
});
test('what the random check found: beam ends keep clear of windows in a low storey, a door is whole', () => {
  sound({ kind: 'clayhouse', scale: 64, width: 71.8, depth: 60.73, storeyHigh: 24, stepIn: 11.24, angle: 5, corner: 6.46, parapet: 5.37, windows: 3, opening: 'slit', beams: 'all', ladder: false, yard: 'none' }, 'low storeys');
  sound({ kind: 'clayhouse', width: 97, depth: 62, storeyHigh: 50, stepIn: 14, side: 'right', angle: 2, corner: 30, edge: 'horns', parapet: 8, ladder: false, yard: 'none', windows: 1, beams: 'none' }, 'large round corners');
  sound({ kind: 'clayhouse', width: 123.14, depth: 148.28, storeyHigh: 68.82, stepIn: 24.48, side: 'middle', angle: 1, corner: 15.08, parapet: 20.91, windows: 0, beams: 'none', top: 'dome', yard: 'none' }, 'a ladder on a high edge');
  const low = { kind: 'clayhouse', width: 141.12, depth: 134.15, storeyHigh: 40.65, stepIn: 21.35, side: 'right', angle: 7, corner: 32.72, windows: 1, joinery: 'red', beams: 'all', top: 'dome', ladder: false, yard: 'none' };
  refused({ ...low, storeyHigh: 28 }, /no room for a door under the beams/); sound({ ...low, parapet: 15.73, beams: 'none', storeyHigh: 50 }, 'a low door'); sound({ ...low, storeyHigh: 56 }, 'beams on all sides');
});
