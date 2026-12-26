// A row of houses: every row of every style is made of valid buildings at each
// scale, some of them built and checked for printing; the same number gives the
// same row; one house changed, swapped or put back leaves the others; parts,
// colours and notes for each house; and what was found wrong on the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATE, anyRow, rowAt, soundHouse, wasm } from './terrace-checks.ts';
import { ROW_STYLES } from '../src/geometry/terrace-styles.ts';
import { chimneyHigh, clearPitch } from '../src/geometry/terrace-maker.ts';
import { ROW_GAP, housePlaces, putHouse, rowFrom, swapHouse } from '../src/geometry/terrace.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { buildHouse } from '../src/geometry/terrace.ts';
import { checkColours, partColours } from '../src/building-colours.ts';
import { glazingSheets } from '../src/building-glazing.ts';
import { rowGroups } from '../src/building-parts-list.ts';
import { createRowBuilder, rowNotes, streetSvg } from '../src/terrace-page.ts';
import { TERRACE_PRESETS } from '../src/building-presets-terrace.ts';
import { footprint as tableFootprint } from '../src/planner-buildings.ts';

// any: rows as a saved file has them
type Loose = any;
const text = (v: unknown) => JSON.stringify(v), SCALES = [24, 32, 43, 64] as const;
const row = (settings: object, scale: 24 | 32 | 43 | 64 = 32): Loose => rowAt(settings as Loose, scale);

test('every row is made of valid buildings, at every scale', () => {
  for (const style of ROW_STYLES) for (let number = 1; number <= 24; number++) {
    const scale = SCALES[number % 4], t = row(anyRow(style.id, number), scale), label = style.id + ' ' + number + ' at 1:' + scale;
    assert.equal(t.houses.length, t.count, label);
    // Saved and opened again it is the same, and each house opens by itself.
    const saved = validateBuilding({ ...t, ...(scale !== 32 && { scale }) }) as Loose;
    assert.equal(text(validateBuilding(JSON.parse(text(saved)))), text(saved), label);
    assert.equal(text(saved.houses), text(t.houses), label);
    for (const h of t.houses) assert.equal(text(validateBuilding(h.building)), text(h.building), label + ', ' + h.name);
    // Side by side, a hair apart so that they go together.
    const at = housePlaces(t);
    for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i] - at[i - 1] - t.houses[i - 1].building.width - ROW_GAP) < 0.011, label);
    for (const [i, h] of t.houses.entries()) assert.deepEqual(h.building.joined ?? [], [...(i ? ['left'] : []), ...(i < t.count - 1 ? ['right'] : [])], label);
  }
});
test('two to twelve houses, of any size asked for that a house can have', () => {
  for (const count of [2, 7, 12]) assert.equal(row({ count }).houses.length, count);
  const t = row({ count: 6, sizing: 'length', length: 540 }), wide = t.houses.reduce((a: number, h: Loose) => a + h.building.width, 0);
  // From one end of the base to the other, the hair between the houses too.
  assert.ok(Math.abs(wide + 5 * ROW_GAP + 6 - 540) < 0.2, 'the row is as long as asked: ' + wide);
  for (const bad of [{ count: 1 }, { count: 13 }, { storeysFrom: 3, storeysTo: 2 }, { widthFrom: 90, widthTo: 70 }, { style: 'castle' }]) assert.throws(() => row(bad), Error, text(bad));
});
test('neighbours differ, unless all alike is asked for; the same number gives the same row', () => {
  const seen = (h: Loose) => text([h.colours, h.building.wallTexture, h.building.roof, h.building.gableFront, h.building.openings]);
  for (const style of ROW_STYLES) for (let number = 1; number <= 30; number++) {
    const t = row({ style: style.id, number, count: 8, differ: '3' });
    for (let i = 1; i < 8; i++) assert.notEqual(seen(t.houses[i]), seen(t.houses[i - 1]), style.id + ' ' + number);
    assert.equal(text(row({ style: style.id, number, count: 8, differ: '3' })), text(t));
  }
  const alike = row({ style: 'brick', differ: '0', shops: 'none', count: 4 });
  for (const h of alike.houses) assert.equal(text([h.colours, h.building.width, h.building.upper.length]), text([alike.houses[0].colours, alike.houses[0].building.width, alike.houses[0].building.upper.length]));
  assert.notEqual(text(row({ number: 1 }).houses), text(row({ number: 2 }).houses));
});
test('one house swapped, changed by hand or put back leaves the others as they are', () => {
  const t = row({ style: 'canal', number: 7 }), others = (a: Loose, i: number) => text(a.houses.filter((_: unknown, j: number) => j !== i));
  const swapped = swapHouse(t, 2) as Loose;
  assert.notEqual(text(swapped.houses[2]), text(t.houses[2]));
  assert.equal(others(swapped, 2), others(t, 2));
  const changed = putHouse(t, 1, { ...t.houses[1], name: 'Mine', building: validateBuilding({ ...t.houses[1].building, wallTexture: 'ashlar', brickBands: [], width: 100, joined: [] }) } as Loose) as Loose;
  assert.equal(others(changed, 1), others(t, 1));
  // One that stood with its side against a backdrop stands against its neighbour now.
  const cut = putHouse(t, 1, { ...t.houses[1], building: validateBuilding({ ...t.houses[1].building, openings: [], upper: t.houses[1].building.upper.map((u: Loose) => ({ ...u, openings: [] })), joined: [], backdrop: { side: 'left', holes: false } }) } as Loose) as Loose;
  assert.ok(!('backdrop' in cut.houses[1].building));
  assert.deepEqual([changed.houses[1].own, changed.houses[1].name, changed.houses[1].building.wallTexture, changed.houses[1].building.joined], [true, 'Mine', 'ashlar', ['left', 'right']]);
  // Another setting makes the other houses again, not that one; no other setting, no other houses.
  const { houses: _, ...settings } = changed;
  assert.equal(text(rowFrom(settings, changed).houses ?? changed.houses), text(changed.houses));
  const next = validateBuilding(rowFrom({ ...settings, number: 99 }, changed) as Loose) as Loose;
  assert.equal(next.houses[1].building.wallTexture, 'ashlar');
  assert.notEqual(text(next.houses[0]), text(t.houses[0]));
});
test('a row at another scale is in proportion, and back again', () => {
  const t = row({ style: 'village', number: 4 }), small = scaleBuilding(t as Loose, 64) as Loose;
  assert.equal(small.scale, 64);
  assert.ok(Math.abs(small.widthFrom - t.widthFrom / 2) < 0.02);
  assert.equal(small.count, t.count);
  assert.doesNotThrow(() => validateBuilding(small));
  assert.equal(text(scaleBuilding(small, 32)), text(t));
});
test('a slope, a corner house, an archway and fronts only', () => {
  const t = row({ style: 'brick', fall: 'right', drop: 6, count: 4 }), bases = t.houses.map((h: Loose) => h.building.baseHeight);
  for (let i = 1; i < 4; i++) assert.ok(Math.abs(bases[i - 1] - bases[i] - 6) < 1e-6, bases.join());
  const arch = row({ style: 'oldtown', archway: true, number: 4 });
  assert.equal(arch.houses.filter((h: Loose) => h.building.extras.some((e: Loose) => e.type === 'passage')).length, 1);
  const corner = row({ style: 'brick', cornerRight: true }).houses.at(-1).building;
  assert.ok(corner.openings.some((o: Loose) => o.wall === 'right'), 'windows round the corner');
  assert.ok(!row({ style: 'brick' }).houses[1].building.openings.some((o: Loose) => ['left', 'right'].includes(o.wall)), 'no windows into the neighbour');
  for (const h of row({ style: 'canal', form: 'relief' }).houses) assert.ok(h.building.depth < 60 && h.building.leaveOut.includes('back'));
});
test('houses of each style print: one body, no supports, on the plate, clear of their neighbours', () => {
  ROW_STYLES.forEach((style, s) => {
    const scale = SCALES[s % 4], t = row({ ...anyRow(style.id, 40 + s), count: 2 }, scale);
    t.houses.forEach((_: unknown, i: number) => soundHouse(t, i, style.id + ' at 1:' + scale + ' house ' + (i + 1), scale));
  });
});
test('parts, colours, glazing and notes for each house', () => {
  const t = row({ style: 'brick', number: 3, count: 2, widthFrom: 72, widthTo: 74 }), parts: Loose[] = t.houses.flatMap((h: Loose, i: number) => {
    const made = buildHouse(wasm, t, i, PLATE) as KitPart[], out = made.map((p) => ({ id: 'h' + (i + 1) + '-' + p.id, name: 'House ' + (i + 1) + ': ' + p.name[0].toLowerCase() + p.name.slice(1), role: p.role, of: h.colours }));
    made.forEach((p) => p.solid.delete());
    return out;
  });
  const groups = rowGroups(parts, () => '');
  assert.deepEqual(groups.map((g) => g.title), ['House 1', 'House 2']);
  assert.equal(groups.flatMap((g) => g.lines.flatMap((l) => l.ids)).length, parts.length);
  assert.ok(groups[0].lines.every((l) => !/^House/.test(l.name)));
  const colours = partColours(null, parts);
  for (const i of [0, 1]) assert.equal((colours.get('h' + (i + 1) + '-front') as Loose).face, t.houses[i].colours.walls);
  assert.ok(glazingSheets(t).some((s) => s.name.startsWith('House 2: ')));
  const notes = rowNotes('My row', t, parts);
  assert.equal(notes.length, 2);
  assert.match(notes[1].text, /^My row, House 2/);
  assert.deepEqual(rowNotes('Shed', { kind: 'garage' }, []), []);
  assert.equal((streetSvg(t, 0).match(/data-row-house/g) ?? []).length, 2);
});
test('a row is built house by house, and only the houses that changed', async () => {
  let built = 0;
  const builder = createRowBuilder(async () => (built++, [{ id: 'front', name: 'Front wall', role: 'wall', positions: new Float32Array(3), apart: [0, 0, 0] }]));
  let t = row({ count: 5, number: 7 });
  const steps: number[] = [], make = () => builder.parts(t, PLATE, () => true, (_, ready) => steps.push(ready));
  assert.equal((await make())!.length, 5);
  assert.deepEqual([built, steps], [5, [0, 1, 2, 3, 4]]);
  // One house changed over and over: the four that stay are not forgotten, nor built again.
  for (let i = 0; i < 60; i++) {
    t = { ...t, houses: t.houses.map((h: Loose, j: number) => (j === 2 ? { ...h, building: { ...h.building, depth: 100 + i / 10 } } : h)) };
    const parts = await make();
    assert.deepEqual(parts!.map((p: Loose) => p.id), [1, 2, 3, 4, 5].map((n) => 'h' + n + '-front'));
  }
  assert.equal(built, 65);
});
test('the drawing of a front is as wide on the left as on the right', () => {
  // A front that rises in steps or a curve was drawn half a house off.
  for (let number = 1; number < 40; number++) {
    const t = row({ style: 'canal', number, count: 2 }), i = t.houses.findIndex((h: Loose) => h.building.extras.some((e: Loose) => e.type === 'front'));
    if (i < 0) continue;
    const W = t.houses[i].building.width, x0 = housePlaces(t)[i], house = streetSvg(t, 0).split('data-row-house')[i + 1];
    const curve = [...house.matchAll(/points="([^"]+)"/g)].map((m) => m[1].split(' ').map((p) => p.split(',').map(Number))).find((p) => p.length === 43)!, high = (u: number) => curve.find(([x]) => Math.abs(x - x0 - u * W) < 0.2)![1];
    for (const u of [0.1, 0.25, 0.4]) assert.ok(Math.abs(high(u) - high(1 - u)) < 0.3, 'row ' + number);
    return;
  }
  assert.fail('no front that rises');
});
test('the standard rows, and the place a row takes on the table', () => {
  for (const p of TERRACE_PRESETS) {
    const t = row(p.building), spot = tableFootprint({ building: t, pose: { x: 0, y: 0, a: 0 } } as Loose), xs = spot.map((q: Loose) => q[0]);
    const wide = t.houses.reduce((a: number, h: Loose) => a + h.building.width, 0);
    assert.ok(Math.max(...xs) - Math.min(...xs) >= wide && Math.max(...xs) - Math.min(...xs) < wide + 60, p.id);
    assert.ok(p.note.length > 40);
  }
});
test('a side against a neighbour has nothing that reaches past it', () => {
  const box = { width: 90, depth: 80, height: 60, joined: ['left'], overhangLeft: 0, door: 'none' } as Loose;
  assert.deepEqual((validateBuilding(box) as Loose).joined, ['left']);
  assert.throws(() => validateBuilding({ ...box, openings: [{ wall: 'left', type: 'window', at: 40, width: 20, height: 20, sill: 20 }] }), /left/i);
  assert.equal('joined' in (validateBuilding({ ...box, joined: [] }) as object), false, 'an ordinary building is kept as before');
  const parts = withBuilding(validateBuilding(box) as Loose, () => buildGarage(wasm, validateBuilding(box) as Loose, PLATE)) as KitPart[];
  for (const p of parts) assert.ok(p.solid.boundingBox().min[0] > -0.11, p.name);
  parts.forEach((p) => p.solid.delete());
});
test('a door leaf is one with its wall, also at sizes where it only just touches the doorway', () => {
  // At 1:24 the leaf of this door came out as a loose body.
  const b = validateBuilding({ width: 130.67, depth: 90, baseHeight: 13.99, height: 106.67, door: 'none', scale: 24, openings: [{ wall: 'front', type: 'door', at: 99.07, width: 33.33, height: 82.67, frame: false, lintel: true, leaf: 'panels' }] } as Loose) as Loose;
  const parts = withBuilding(b, () => buildGarage(wasm, b, PLATE)) as KitPart[], bodies = parts.find((p) => p.id === 'front')!.solid.decompose();
  assert.equal(bodies.length, 1);
  bodies.forEach((s) => s.delete());
  parts.forEach((p) => p.solid.delete());
});
test('half-timbering of a row has dark beams on light plaster, any other as before', () => {
  const wall = [{ id: 'front', name: 'Front wall', role: 'wall', joints: { surface: 'wall', kind: 'timber' } }] as Loose, of = (colours: Loose) => partColours(colours, wall).get('front') as Loose;
  const before = of({ set: 'custom', walls: null }), oak = of({ set: 'custom', walls: null, oak: true });
  assert.deepEqual([before.face, before.joint], [0xe9e2d2, 0x4b3a2c]);
  assert.deepEqual([oak.face, oak.joint], [0x4b3a2c, 0xe9e2d2]);
  assert.equal('oak' in checkColours({ set: 'custom', walls: null }), false);
  assert.equal('oak' in checkColours({ set: 'custom', walls: 0x445566, oak: true }), false, 'not on painted walls');
});
test('roofs and chimneys leave no hair of a slate or of mortar', () => {
  // 36° over 48 mm left a strip of slates a fifth of a millimetre wide along the top.
  assert.notEqual(clearPitch(36, 'slates', [48], 32), 36);
  assert.equal(clearPitch(36, 'tile', [48], 32), 36);
  assert.notEqual(clearPitch(41, 'tile', [50], 32), 41);
  // Never steeper than a roof can be: a pitch of 45° went over it.
  for (let run = 30; run < 70; run += 0.5) for (const want of [30, 38, 45]) assert.ok(clearPitch(want, 'slates', [run, run + 3], 32) <= 45);
  for (const scale of SCALES) for (let w = 18; w < 30; w++) assert.ok(Math.abs(chimneyHigh(w, 8, scale) - w) < 6);
});
