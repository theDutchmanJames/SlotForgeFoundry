// House colours: three colours, and which surface takes which; and the sets
// of standard buildings that share them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SURFACES, buildingPaint, checkColours, paintList } from '../src/building-colours.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { BUILDING_SETS, setHouse, setPaintOf } from '../src/building-sets.ts';
import { HOUSE_DEFAULT, checkHouse, houseColours } from '../src/house-colours.ts';

test('each surface takes the house colour chosen for it, or keeps its texture', () => {
  const h = checkHouse({ strong: 0x112233, light: 0xeeeeee, dark: 0x222222, use: { walls: 'dark', roof: 'strong', trim: 'light', doors: 'strong', base: 'dark', band: 'texture', floor: 'texture', frames: 'texture' } });
  const c = houseColours(h);
  assert.deepEqual([c.set, c.walls, c.roof, c.trim, c.doors, c.base, c.band, c.floor, c.frames], ['house', 0x222222, 0x112233, 0xeeeeee, 0x112233, 0x222222, null, null, null]);
  // As saved and opened again.
  assert.deepEqual(checkColours(JSON.parse(JSON.stringify(c))), c);
  const paint = buildingPaint(c, []);
  assert.equal(paint({ id: 'roof', role: 'roof' })!.face, 0x112233);
  assert.match(paintList(c, [{ id: 'roof', role: 'roof' }])[0], /House colours/);
});

test('house colours as kept are put right', () => {
  assert.deepEqual(checkHouse(null), { ...HOUSE_DEFAULT, use: { ...HOUSE_DEFAULT.use } });
  const h = checkHouse({ strong: 'red', light: -1, dark: 0, use: { doors: 'texture', walls: 'pink', roof: 'texture' }, every: 'yes' });
  assert.deepEqual([h.strong, h.light, h.dark, h.use.doors, h.use.walls, h.use.roof, h.every], [HOUSE_DEFAULT.strong, HOUSE_DEFAULT.light, 0, HOUSE_DEFAULT.use.doors, HOUSE_DEFAULT.use.walls, 'texture', false], 'doors have no texture of their own; black is a colour');
});

test('every set names standard buildings, none twice, and has its colours', () => {
  const known = new Set<string>(BUILDING_PRESETS.map((p) => p.id));
  assert.equal(new Set(BUILDING_SETS.map((s) => s.id)).size, BUILDING_SETS.length);
  for (const s of BUILDING_SETS) {
    assert.deepEqual(s.buildings.filter((id) => !known.has(id)), [], s.name);
    assert.equal(new Set(s.buildings).size, s.buildings.length, s.name);
    assert.ok(s.buildings.length >= 5, s.name);
    const c = setPaintOf(s), h = setHouse(s);
    assert.equal(c.set, 'house');
    assert.ok(SURFACES.some(([key]) => c[key] === h.strong), s.name + ' shows its strong colour');
  }
});
