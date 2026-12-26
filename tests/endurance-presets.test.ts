// The standard buildings of the paddock and the endurance race, and their
// add-ons where they meet the rest of a building: a stand, a passage, floors
// that lift off, a neighbour, a wall against the backdrop.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { paddockTries } from '../src/building-paddock-tries.ts';
import { ENDURANCE_COLOURS, ENDURANCE_IDS, ENDURANCE_PRESETS } from '../src/building-presets-endurance.ts';
import { cutToDepth } from '../src/half-depth.ts';
import { PRESET_GROUPS } from '../src/building-presets.ts';
import { HEADINGS } from '../src/building-find.ts';
import { themesOf } from '../src/building-themes.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Known of any building: a hair at the seam of a split wall, and the brackets of steel stairs. */
const known = (p: { hits?: unknown; thin?: { volume: number } | null; air?: { area: number } | null }) => !p.hits && (!p.thin || p.thin.volume < 6) && (!p.air || p.air.area <= 5);
for (const p of ENDURANCE_PRESETS)
  test(p.name + ' prints at every scale', () => {
    assert.ok(PRESET_GROUPS.find(([title]) => title === 'Paddock and endurance')![1].includes(p.id) && ENDURANCE_COLOURS[p.id] && p.note.length > 40);
    assert.ok(themesOf(p.id, 'Paddock and endurance').includes('endurance'));
    for (const s of SCALES) {
      const parts = buildGarage(wasm, atScale(p.building, s), PLATE) as KitPart[];
      try {
        assert.equal(new Set(parts.map((q) => q.name)).size, parts.length, 'each part has a name of its own');
        assert.deepEqual(checkKit(parts).filter((q) => !known(q as never)), [], '1:' + s);
        for (const q of parts) { const { min, max } = q.solid.boundingBox(), sizes = [0, 1, 2].map((i) => max[i] - min[i]).sort((a, b) => a - b); assert.ok(sizes[1] <= 190.01, p.id + ' 1:' + s + ': ' + q.name + ' fits the plate'); }
      } finally { for (const q of parts) q.solid.delete(); }
    }
  });
test('every group of standard buildings is listed under a heading of Browse buildings', () => {
  const listed = HEADINGS.flatMap(([, groups]) => groups);
  for (const [title] of PRESET_GROUPS) assert.ok(listed.includes(title as string), String(title));
  assert.equal(ENDURANCE_IDS.length, 7);
});

const house = (extras: object[], more: object = {}) => ({ width: 170, depth: 96, height: 60, baseHeight: 5, door: 'none', roof: 'flat', openings: [], upper: [{ height: 56, openings: [] }], extras, ...more });
const GALLERY = { type: 'gallery', at: 85, width: 130, height: 44 }, BOARD = { type: 'positions', wall: 'left', at: 48, foot: 12, rows: 6 }, AWNING = { type: 'fabricawning', at: 85, width: 120, high: 54 }, RACK = { type: 'tyrerack', wall: 'back', at: 85 };
const REST = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const meets: [string, object][] = [
  ['all four at once', house([{ ...GALLERY, reach: 24 }, { ...AWNING, wall: 'right', at: 48, width: 80 }, BOARD, RACK])],
  ['on a stand', house([{ ...GALLERY, foot: 'glass' }, { ...BOARD, foot: 50 }, { ...AWNING, wall: 'back', held: 'brackets', high: 92, width: 90 }], { standType: 'frames', standHeight: 40 })],
  ['with a sill, bands and quoins', house([GALLERY, BOARD, RACK], { bands: true, quoins: true, plinth: 6, wallTexture: 'brick' })],
  ['over a passage', house([{ ...GALLERY, wall: 'back', width: 100 }, { type: 'passage', at: 85, width: 60, height: 36 }, BOARD], { height: 74 })],
  ['on a roof that lifts off', house([{ ...AWNING, high: 50 }, { ...BOARD, rows: 3 }, RACK], { lift: { roof: true } })],
  ['at a neighbour', house([GALLERY, { ...AWNING, wall: 'left', at: 48, width: 70 }], { ...REST, joined: ['right'] })],
  ['at half its depth against a backdrop', cutToDepth(validateBuilding(house([GALLERY, { ...BOARD, at: 66, width: 40 }]) as never) as never, { side: 'back', deep: 60, back: 'flat' }).building],
  ['beside steel stairs', house([GALLERY, { ...BOARD, rows: 4 }, RACK, { type: 'steelstair', wall: 'right', at: 70 }])],
  ['beside scaffolding', house([GALLERY, { type: 'scaffold', wall: 'back', to: 130 }, BOARD])],
];
for (const [name, b] of meets) for (const s of SCALES) test('the add-ons ' + name + ' at 1:' + s, () => { sound(atScale(b, s), name, /^extra-/); });

const refuses = (extras: object[], says: RegExp, more: object = {}) => assert.throws(() => validateBuilding(house(extras, more) as never), says);
test('what is glued across two storeys holds no floor that lifts off', () => {
  const lift = { floors: true };
  refuses([{ ...BOARD, foot: 30, rows: 8 }], /Position board/, { lift });
  assert.ok(validateBuilding(house([{ ...BOARD, foot: 8, rows: 3 }], { lift }) as never));
});
test('two add-ons that would run into each other are refused, with what to do', () => {
  refuses([AWNING, { ...RACK, wall: 'front' }], /move/);
  refuses([BOARD, { ...BOARD, at: 60 }], /move/);
  refuses([RACK, { type: 'scaffold', wall: 'back', to: 130 }], /[Ss]caffold/);
  refuses([BOARD], /neighbour|joined|against/, { ...REST, joined: ['left'] });
  refuses([{ ...GALLERY, storey: '3' }], /storey/i);
  refuses([{ ...GALLERY, wall: 'back' }], /backdrop|board|back/i, { ...REST, backdrop: { side: 'back' } });
});
test('Add finds a place for each on a plain building', () => {
  for (const s of SCALES) for (const type of ['gallery', 'positions', 'fabricawning', 'tyrerack']) {
    const b = scaleBuilding(validateBuilding(house([]) as never), s) as { extras: object[] };
    assert.ok(paddockTries(b, type).some((e) => { try { validateBuilding({ ...b, extras: [e] } as never); return true; } catch { return false; } }), type + ' 1:' + s);
  }
});
test('the rows of a board keep the words of the user, saved and opened', () => {
  const rows = { row1: '1 99', row2: '2 GT', row3: '' }, b = validateBuilding(house([{ ...BOARD, rows: 3, heading: '23:59', ...rows }]) as never) as unknown as { extras: Record<string, unknown>[] };
  const again = validateBuilding(JSON.parse(JSON.stringify(b))) as unknown as typeof b;
  for (const [k, v] of Object.entries({ ...rows, heading: '23:59' })) assert.equal(again.extras[0][k], v);
});
test('the foot of a board, the size of its rows and a tyre go with the scale', () => {
  const b = atScale(house([BOARD, RACK]), 64) as unknown as { extras: Record<string, number>[] };
  assert.equal(b.extras[0].foot, 6);
  assert.equal(b.extras[0].row, 4.5);
  assert.equal(b.extras[0].rows, 6);
});
test('the name on the edge of a long awning is there though the edge is in two', () => {
  const cut = (text: string) => { const parts = buildGarage(wasm, atScale(house([{ ...AWNING, wall: 'front', at: 120, width: 230, text }], { width: 240 }), 32), PLATE) as KitPart[], v = parts.filter((p) => /hem/.test(p.id)).map((p) => p.solid.volume()); parts.forEach((p) => p.solid.delete()); return v; };
  const without = cut(''), named = cut('PADDOCK');
  assert.ok(without.length > 1);
  named.forEach((v, i) => assert.ok(v > without[i] + 1));
});
