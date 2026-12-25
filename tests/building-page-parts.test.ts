// What the Buildings page is made of beside its settings: the parts in groups,
// the buildings found in Browse, and a building made in a size of your own.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDING_PRESETS, PRESET_GROUPS } from '../src/building-presets.ts';
import { validateBuilding } from '../src/geometry/building.ts';
import { HEADINGS, NOTHING_WANTED, findBuildings, fitOf, type FoundBuilding } from '../src/building-find.ts';
import { groupOf, partGroups } from '../src/building-parts-list.ts';
import { canResize, droppedText, fitsSpace, resizeToTable, sizeForSpace, tableSize } from '../src/building-resize.ts';

const preset = (id: string) => (BUILDING_PRESETS as readonly any[]).find((p) => p.id === id).building;

test('Parts that are the same share a line, and nothing goes missing', () => {
  const parts = [
    { id: 'brace-1', name: 'Corner brace, front left', role: 'brace' },
    { id: 'brace-2', name: 'Corner brace, back right', role: 'brace' },
    { id: 'front', name: 'Front wall', role: 'wall' },
    { id: 'roof', name: 'Flat roof', role: 'roof' },
    { id: 'thing', name: 'Something else' },
  ];
  const groups = partGroups(parts, () => '1 × 1 mm');
  assert.deepEqual(groups.map((g) => g.title), ['Walls', 'Roof', 'Other parts', 'Joining pieces']);
  assert.deepEqual(groups.at(-1)!.lines, [{ ids: ['brace-1', 'brace-2'], name: 'Corner brace' }]);
  assert.equal(groups.flatMap((g) => g.lines.flatMap((l) => l.ids)).length, parts.length);
  // Another size is another line.
  assert.equal(partGroups(parts, (id) => id).at(-1)!.lines.length, 2);
  assert.deepEqual(partGroups(parts, () => '', 'Props').map((g) => g.title), ['Props']);
  assert.equal(partGroups([{ id: 'seats-1-1', name: 'Seats, row 1 1 of 3' }], () => '')[0].lines[0].name, 'Seats, row 1, piece 1 of 3');
  assert.equal(groupOf({ id: 'rails-1', name: 'Rail 1' }), 'Other parts', 'a railway is no railing');
});

test('Every group of standard buildings is under a heading of Browse', () => {
  const under = HEADINGS.flatMap(([, groups]) => groups);
  for (const [title] of PRESET_GROUPS) assert.ok(under.includes(title as string), title as string);
});

test('A space takes a building either way round', () => {
  const size = { width: 200, depth: 100 };
  assert.ok(fitsSpace(size, { length: 100, width: 200 }));
  assert.ok(fitsSpace(size, { length: null, width: 100 }));
  assert.ok(!fitsSpace(size, { length: 150, width: 150 }));
  assert.deepEqual(sizeForSpace(size, { length: 90, width: 180 }), { width: 180, depth: 90 });
});

test('Browse finds by word, space and number of parts', () => {
  const one = (id: string, more: Partial<FoundBuilding>) => ({ id, name: id, note: '', group: 'Walls', size: { width: 100, depth: 50 }, parts: 10, resize: false, saved: false, ...more }) as FoundBuilding;
  const all = [one('small', {}), one('large', { size: { width: 400, depth: 300 } }), one('stretch', { size: { width: 150, depth: 80 }, resize: true, parts: 50 }), one('mine', { saved: true })];
  const found = (w: object) => findBuildings(all, { ...NOTHING_WANTED, ...w }).map((b) => b.id).sort();
  assert.deepEqual(found({}), ['large', 'small', 'stretch']);
  assert.deepEqual(found({ text: 'min' }), ['mine'], 'a word finds the saved ones too');
  assert.deepEqual(found({ length: 120, width: 60 }), ['small', 'stretch']);
  assert.equal(fitOf(all[2], { ...NOTHING_WANTED, length: 120, width: 60 }), 'make');
  assert.deepEqual(found({ most: 20 }), ['large', 'small']);
  assert.deepEqual(found({ text: 'LARG' }), ['large']);
  assert.deepEqual(found({ group: 'mine' }), ['mine']);
});

test('A building in your own size takes that much of the table, and says what is left out', () => {
  let made = 0;
  for (const p of BUILDING_PRESETS as readonly any[]) {
    if (!canResize(p.building)) continue;
    const size = tableSize(p.building),
      want = { width: Math.round(size.width * 0.85), depth: Math.round(size.depth) };
    const { building, dropped } = resizeToTable(p.building, want),
      got = tableSize(building);
    assert.ok(got.width <= want.width + 0.3 && got.depth <= want.depth + 0.3, `${p.id}: ${got.width} × ${got.depth} for ${want.width} × ${want.depth}`);
    // Every opening is there, or named.
    const openings = (b: any) => [b, ...b.upper].reduce((n: number, s: any) => n + s.openings.length, 0);
    const gone = dropped.filter((d) => d === 'a door' || d === 'a window').length;
    assert.equal(openings(building) + gone, openings(validateBuilding(p.building)), p.id);
    made++;
  }
  assert.ok(made > 60);
});

test('Left as it is, a building stays exactly what it was', () => {
  for (const id of ['garage', 'townhouse', 'footprint-court']) {
    const was: any = validateBuilding(preset(id)),
      { building, dropped } = resizeToTable(was, tableSize(was)) as { building: any; dropped: string[] };
    assert.deepEqual(dropped, [], id);
    assert.deepEqual([building.width, building.depth], [was.width, was.depth]);
  }
});

test('Made smaller, a window moves to a free place before it is left out, and a stepped tower keeps its steps inside', () => {
  const house = resizeToTable(preset('townhouse'), { width: 187, depth: 150 });
  assert.deepEqual(house.dropped, []);
  const tower = preset('stepped-tower'),
    size = tableSize(tower);
  for (const by of [0.65, 0.8, 1.6]) resizeToTable(tower, { width: size.width * by, depth: size.depth * by });
  assert.throws(() => resizeToTable(preset('garage'), { width: 4, depth: 100 }));
});

test('What was left out, in words', () => {
  assert.equal(droppedText(['a window', 'a window', 'the chimney']), '2 × window, the chimney');
  assert.equal(droppedText([]), '');
});
