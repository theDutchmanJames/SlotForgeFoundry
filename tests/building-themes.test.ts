// The themes of Browse buildings: every standard building in one at least,
// new ones by their group, and the filter together with the others.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NOTHING_WANTED, findBuildings, type FoundBuilding, type Wanted } from '../src/building-find.ts';
import { BUILDING_PRESETS, PRESET_GROUPS } from '../src/building-presets.ts';
import { GROUP_THEMES, BUILDING_THEMES, buildingThemeName, themesOf } from '../src/building-themes.ts';

const themeIds = BUILDING_THEMES.map((t) => t.id);

test('every standard building has a theme, and each theme has buildings', () => {
  const count = new Map<string, number>();
  for (const [group, ids] of PRESET_GROUPS)
    for (const id of ids) {
      const themes = themesOf(id, group as string);
      assert.ok(themes.length, id);
      for (const t of themes) {
        assert.ok(buildingThemeName(t), `${id}: no theme ${t}`);
        count.set(t, (count.get(t) ?? 0) + 1);
      }
    }
  for (const t of BUILDING_THEMES) assert.ok(count.get(t.id), t.name);
});

test('themes name standard buildings only, none twice', () => {
  const known = new Set<string>(BUILDING_PRESETS.map((p) => p.id));
  assert.equal(new Set(themeIds).size, themeIds.length);
  assert.equal(new Set(BUILDING_THEMES.map((t) => t.name)).size, BUILDING_THEMES.length);
  assert.ok(!themeIds.includes('all'), '"all" is any theme');
  for (const t of BUILDING_THEMES) {
    assert.deepEqual(t.buildings.filter((id) => !known.has(id)), [], t.name);
    assert.equal(new Set(t.buildings).size, t.buildings.length, t.name + ' names one twice');
  }
});

test('a building not named takes the themes of its group', () => {
  for (const [group] of PRESET_GROUPS) assert.ok(GROUP_THEMES[group as string]?.length, `${group} needs a theme in GROUP_THEMES`);
  for (const [group, themes] of Object.entries(GROUP_THEMES)) for (const t of themes) assert.ok(themeIds.includes(t), `${group}: no theme ${t}`);
  assert.deepEqual(themesOf('brand-new', 'Harbour'), ['harbour']);
  assert.deepEqual(themesOf('brand-new', 'A new group'), ['any']);
  assert.ok(themesOf('curved-hangar', 'Circuit buildings').includes('airfield'), 'one that is named goes by its own');
  assert.ok(!themesOf('curved-hangar', 'Circuit buildings').includes('classic'));
});

test('the theme works together with group, search, space, parts and sorting', () => {
  const one = (id: string, group: string, more: Partial<FoundBuilding> = {}): FoundBuilding => ({ id, name: id, note: '', group, size: { width: 100, depth: 50 }, parts: 10, resize: false, ...more });
  const all = [
    one('container-crane', 'Harbour', { size: { width: 400, depth: 300 }, parts: 60 }),
    one('harbour-cafe', 'Village', { size: { width: 200, depth: 100 } }),
    one('canal-house', 'Town buildings'),
    one('village-pub', 'Village'),
    one('new-quay', 'Harbour', { parts: 5 }),
    one('mine', 'My buildings', { saved: true }),
  ];
  const found = (w: Partial<Wanted>) => findBuildings(all, { ...NOTHING_WANTED, theme: 'harbour', ...w }).map((b) => b.id);
  assert.deepEqual(found({}), ['container-crane', 'harbour-cafe', 'canal-house', 'new-quay']);
  assert.deepEqual(found({ group: 'Village' }), ['harbour-cafe']);
  assert.deepEqual(found({ text: 'house' }), ['canal-house']);
  assert.deepEqual(found({ length: 120, width: 60 }), ['canal-house', 'new-quay']);
  assert.deepEqual(found({ most: 5 }), ['new-quay']);
  assert.deepEqual(found({ sort: 'large' }).slice(0, 2), ['container-crane', 'harbour-cafe']);
  assert.deepEqual(found({ group: 'mine' }), [], 'a saved building has no theme');
  assert.deepEqual(found({ text: 'mine' }), []);
  assert.equal(findBuildings(all, NOTHING_WANTED).length, 5, 'any theme shows them all');
});
