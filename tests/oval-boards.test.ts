// Number boards, the lap pylon and the start of a drag strip: every part one
// body that prints without supports, at every scale; the user's own numbers;
// and what they refuse.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, printPose, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { cutToDepth } from '../src/half-depth.ts';
import { presetColours } from '../src/building-presets.ts';
import { buildingPaint } from '../src/building-colours.ts';
import { boardRows, boardPlan } from '../src/geometry/oval-number-board.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const parts = (b: object, look: (parts: KitPart[]) => void) => { const all = buildGarage(wasm, b, PLATE) as KitPart[]; try { look(all); } finally { for (const p of all) p.solid.delete(); } };
const refuses = (b: object, why: RegExp) => assert.throws(() => validateBuilding(b), why);
const BOARD = { kind: 'numberboard' }, PYLON = { kind: 'lappylon' }, DRAG = { kind: 'dragstart' };
const HOUSE = { door: 'none', width: 170, depth: 120, height: 92, wallTexture: 'brick', openings: [] };

test('the figures of a column stand under each other', () => {
  assert.deepEqual(boardRows('7 24, 12 3'), [' 7 24', '12  3']);
  assert.deepEqual(boardRows('1,', ' 22 ,'), [' 1', '22']);
  assert.deepEqual(boardRows(''), []);
});
for (const scale of SCALES) {
  test('scoreboards at 1:' + scale, () => {
    for (const [i, b] of [{}, { hold: 'slots', top: 'arch', spare: 'two', text: 'LAPS' }, { hold: 'slots', top: 'peak', walkway: false, spare: 'none', legs: 8, numbers: 'A1 B2 C3' }, { text: '', top: 'flat', numbers: '5', more: '6, 7', legs: 70 }].entries()) sound(atScale({ ...BOARD, ...b }, scale), 'board ' + i);
  });
  test('lap pylons at 1:' + scale, () => {
    for (const [i, b] of [{}, { plates: 'slots', crown: 'lamp', faces: 'two', foot: 'block' }, { height: 120, places: 3, numbers: '101, 7', text: '', faces: 'front', crown: 'flat', width: 44 }, { height: 480, places: 20, width: 40, lap: '', faces: 'two' }].entries()) sound(atScale({ ...PYLON, ...b }, scale), 'pylon ' + i);
  });
  test('drag strip starts at 1:' + scale, () => {
    for (const [i, b] of [{}, { lanes: 3, tree: 'beside', waiting: 300, staging: 300, numbers: '7' }, { lanes: 1, numbers: '', waiting: 0, water: 0, staging: 500, barrier: false, tree: 'none' }, { lanes: 4, laneWide: 136, water: 136, treeHigh: 136, numbers: '11, 12, 13, 14' }, { lanes: 1, numbers: 'A' }, { lanes: 2, laneWide: 36, tree: 'none', water: 32 }].entries()) sound(atScale({ ...DRAG, ...b }, scale), 'start ' + i);
  });
  test('a number board on a wall at 1:' + scale, () => {
    for (const [i, wall] of ['front', 'back', 'left', 'right'].entries()) sound(atScale({ ...HOUSE, cornice: i === 2 ? 4 : 0, extras: [{ type: 'numberboard', wall, at: 60, up: 14, hold: i % 2 ? 'slots' : 'hooks', top: ['flat', 'peak', 'arch', 'flat'][i], text: 'LAPS' }] }, scale), 'on ' + wall, /^extra/);
  });
}
test('every plate is loose: none touches the board or another', () => {
  for (const hold of ['hooks', 'slots']) parts({ ...BOARD, hold }, (all) => {
    const board = all.find((p) => p.id === 'scoreboard')!, plates = all.filter((p) => /^digit-\d/.test(p.id));
    assert.equal(plates.length, 14 + (hold === 'slots' ? 6 : 0));
    for (const p of plates) { const hit = board.solid.intersect(p.solid); assert.ok(hit.volume() < 1e-3, p.name); hit.delete(); }
  });
});
test('a plate drops over the head of its hook, and hangs behind it', () => {
  for (const scale of SCALES) withBuilding(atScale(BOARD, scale) as never, () => { const p = boardPlan({ text: '', numbers: '8', more: '', size: 18 * (32 / scale), hold: 'hooks', top: 'flat' }); assert.ok(p.eye > p.head + 0.15 && p.head > p.neck + 0.3, String(scale)); });
});
test('the plates of a board in slots cannot fall out forwards', () => {
  parts({ ...BOARD, hold: 'slots' }, (all) => {
    const board = all.find((p) => p.id === 'scoreboard')!, plate = all.find((p) => p.id === 'digit-1-2')!, out = plate.solid.translate([0, -0.8, 0]), hit = board.solid.intersect(out), side = plate.solid.translate([100, 0, 0]), free = board.solid.intersect(side);
    assert.ok(hit.volume() > 1, 'held at the front'); assert.ok(free.volume() < 1e-3, 'free to the right');
    for (const s of [out, hit, side, free]) s.delete();
  });
});
test('the numbers are the user’s own', () => {
  for (const [b, key] of [[BOARD, 'numbers'], [PYLON, 'numbers'], [DRAG, 'numbers']] as const) assert.notEqual(measures({ ...b, [key]: '8, 9' }), measures({ ...b, [key]: '1, 2' }));
  parts({ ...PYLON, plates: 'slots', numbers: '24, 7', faces: 'two' }, (all) => assert.deepEqual(all.filter((p) => p.name.startsWith('Plate')).map((p) => p.name), ['Plate 24, front, place 1', 'Plate 7, front, place 2', 'Plate 24, back, place 1', 'Plate 7, back, place 2']));
});
test('the start lights stand clear of the table on the island, lamps to the cars', () => parts(DRAG, (all) => { const t = all.find((p) => p.id === 'strip-tree')!, q = printPose(t), box = q.boundingBox(); assert.ok(box.max[2] - box.min[2] < 12); q.delete(); assert.ok(t.solid.boundingBox().min[2] > 3); }));
test('what cannot be says what to do instead', () => {
  refuses({ ...BOARD, numbers: ' , ' }, /has no numbers: give it at least one/);
  refuses({ ...BOARD, numbers: '123456789012345' }, /mm wide: at most 184 mm\. Take fewer figures in a row/);
  refuses({ ...BOARD, legs: 10 }, /walkway under the scoreboard needs its foot at least 18 mm/);
  refuses({ ...BOARD, size: 40, numbers: '1, 2, 3, 4', text: '' }, /mm high: at most 18[46] mm.*fewer rows/);
  refuses({ ...BOARD, numbers: '1', text: 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW' }, /Take a shorter heading/);
  // A heading longer than the numbers makes the board wider.
  assert.ok(validateBuilding({ ...BOARD, numbers: '1' }));
  refuses({ ...PYLON, places: 3 }, /3 places and 10 numbers/);
  refuses({ ...PYLON, height: 80, places: 20 }, /make the pylon higher, or take fewer places/);
  refuses({ ...PYLON, width: 18, numbers: '88888' }, /too long for a pylon/);
  refuses({ ...DRAG, lanes: 1 }, /more numbers than lanes/);
  refuses({ ...DRAG, water: 10, staging: 130 }, /at least 30 mm long, or 0 to leave it out/);
});
test('a number board on a wall keeps clear of all else on it', () => {
  const on = (e: object, b: object = {}) => ({ ...HOUSE, ...b, extras: [{ type: 'numberboard', at: 60, up: 22, text: '', ...e }] });
  refuses(on({ at: 5 }), /reaches past the end of the wall: put its middle at/);
  refuses(on({ up: 80 }), /reaches the roof: put its foot at most/);
  refuses(on({}, { openings: [{ type: 'window', wall: 'front', at: 60, width: 30, height: 30, sill: 26 }] }), /cover a window or a door/);
  refuses({ ...HOUSE, extras: [{ type: 'numberboard', at: 60, up: 22 }, { type: 'blade', wall: 'front', at: 60, up: 24, height: 40 }] }, /runs into upright sign/);
  refuses({ ...HOUSE, extras: [{ type: 'numberboard', at: 60, up: 22 }, { type: 'numberboard', at: 70, up: 22 }] }, /runs into number board 2/);
  refuses(on({}, { climbers: [{ wall: 'front' }] }), /climbing plant/);
});
test('a number board goes with a roof that lifts off, a stand, half depth and storeys', () => {
  const e = { type: 'numberboard', at: 60, up: 22, text: 'LAPS' }, on = /^extra/;
  sound({ ...HOUSE, lift: { roof: true, floors: false }, extras: [e] }, 'lift', on);
  sound({ ...HOUSE, standType: 'legs', standHeight: 50, extras: [e] }, 'on legs', on);
  sound({ ...HOUSE, upper: [{ height: 80 }], extras: [{ ...e, up: 70 }] }, 'over two storeys', on);
  refuses({ ...HOUSE, upper: [{ height: 80 }], lift: { roof: false, floors: true }, extras: [{ ...e, up: 70 }] }, /lift|glued|hold/i);
});
test('the figures of a board are white with dark digits, whatever the trim', () => {
  parts({ ...HOUSE, extras: [{ type: 'numberboard', at: 60, up: 22, text: '' }] }, (all) => {
    const paint = buildingPaint({ ...presetColours('oval-timing-hut'), trim: 0x203020, doors: 0xf4f4f0 } as never, all as never), p = paint(all.find((q) => /-digit-/.test(q.id)) as never) as { trim: number; door: number };
    assert.equal(p.trim, 0xf1efe9); assert.ok(p.door < 0x808080);
  });
});
for (const scale of SCALES) test('a loading door with its hoist beam at 1:' + scale, () => {
  const barn = { ...HOUSE, width: 150, depth: 130, roof: 'gambrel', ridge: 'depth', pitch: 24, lowerPitch: 58, overhangFront: 5 };
  sound(atScale({ ...barn, extras: [{ type: 'hoist', wall: 'front', at: 75, sill: 72 }] }, scale), 'in a gable', /^extra/);
  sound(atScale({ ...HOUSE, wallTexture: 'stone', extras: [{ type: 'hoist', wall: 'left', leaves: '1', beam: 'beam', at: 60, sill: 40 }, { type: 'hoist', wall: 'back', at: 60, sill: 30, width: 60, height: 40, reach: 40 }] }, scale), 'on walls', /^extra/);
  sound(atScale({ ...HOUSE, extras: [{ type: 'hoist', beam: 'none', at: 60, sill: 40 }, { type: 'numberboard', at: 128, up: 20, text: '' }] }, scale), 'without a beam', /^extra/);
});
test('a loading door keeps clear of the roof, the windows and what else is on the wall', () => {
  const on = (e: object, b: object = {}) => ({ ...HOUSE, ...b, extras: [{ type: 'hoist', at: 60, sill: 40, ...e }] });
  refuses(on({ sill: 80 }), /reaches the roof: put its foot at most/);
  refuses(on({ at: 4 }), /past the end of the wall/);
  refuses(on({}, { openings: [{ type: 'window', wall: 'front', at: 60, width: 30, height: 30, sill: 26 }] }), /cover a window/);
  refuses({ ...HOUSE, extras: [{ type: 'hoist', at: 60, sill: 40 }, { type: 'numberboard', at: 70, up: 22 }] }, /runs into/);
  refuses({ ...HOUSE, upper: [{ height: 80 }], lift: { roof: false, floors: true }, extras: [{ type: 'hoist', at: 60, sill: 75 }] }, /lift|glued|hold/i);
});
test('number boards and loading doors at half depth and on walls not up to their height yet', () => {
  const b = { ...HOUSE, roof: 'gable', ridge: 'width', pitch: 30, extras: [{ type: 'numberboard', at: 55, up: 22, text: '' }, { type: 'hoist', at: 125, sill: 40 }, { type: 'hoist', wall: 'back', at: 60, sill: 40 }] };
  const { building, dropped } = cutToDepth(validateBuilding(b) as never, { side: 'back', deep: 45, back: 'flat' });
  assert.equal((building as { extras: unknown[] }).extras.length, 2, 'what is on the wall that goes is left out');
  assert.ok(dropped.length);
  sound(building, 'half depth', /^extra/);
  const half = { front: 40, back: 0, left: 0, right: 0, edge: 'level', uneven: 5, number: 1, empty: false, roof: 'none', bare: 100, bareFrom: 'back' };
  // On the part that is there; where the wall stops short, it says so.
  sound({ ...HOUSE, unfinished: half, extras: [{ type: 'numberboard', at: 55, up: 4, text: '', numbers: '7', size: 18 }, { type: 'hoist', wall: 'back', at: 60, sill: 40 }] }, 'half built', /^extra/);
  refuses({ ...HOUSE, unfinished: half, extras: [{ type: 'hoist', at: 60, sill: 40 }] }, /roof|wall/);
});
test('a lap pylon has all its places in one size and all its numbers in another', () => {
  // Found on the pictures: the 10 was much smaller than 1 to 9. The height of what stands up from the panel, per letter group.
  for (const [plates, numbers] of [['fixed', '7, 24, 1, 88, 3, 104'], ['slots', '7, 24, 1']]) parts({ kind: 'lappylon', places: 10, plates, numbers, height: 280, width: 44 }, (all) => {
    const high = (id: string, from: (b: { min: number[]; max: number[] }) => boolean, test = 0.2) => {
      const p = all.find((q) => q.id === id)!, m = p.solid as unknown as { boundingBox(): { min: number[] } }, y = m.boundingBox().min[1];
      // A cut just under the front of the letters, laid flat.
      const flat = (p.solid as never as { rotate(r: number[]): { slice(h: number): { decompose(): { bounds(): { min: number[]; max: number[] } }[] } } }).rotate([90, 0, 0]);
      return flat.slice(y + test).decompose().map((c) => c.bounds()).filter(from).map((b) => Math.round((b.max[1] - b.min[1]) * 10) / 10);
    };
    // The strip of the places: the letters left of the line between the two.
    const places = all.filter((p) => /^pylon-panel-front/.test(p.id)).flatMap((p) => high(p.id, (b) => b.max[0] < -8 && b.max[1] - b.min[1] > 2 && b.max[0] - b.min[0] < 9));
    assert.ok(places.length >= 10, plates + ': ' + places); assert.ok(Math.max(...places) - Math.min(...places) < 0.3, plates + ': ' + places);
  });
});
test('every figure of a board is as high as the next, the spare ones too', () => {
  const p = withBuilding(validateBuilding({ kind: 'numberboard' }) as never, () => boardPlan({ text: '', numbers: '1 7 W, 8', more: '', size: 18, hold: 'hooks', top: 'flat' }));
  assert.ok(p.digit > 3 && p.digit <= p.figure);
});
test('the panels of a lap pylon with plates are one body', () => {
  // Found with random settings: a skin without volume between two rails.
  for (const b of [
    { scale: 24, height: 239.84, width: 69.62, places: 16, numbers: '7 24, 12 23', more: '1', text: 'LEADERS OF THE RACE', lap: 'WM', faces: 'two', crown: 'fins' },
    { scale: 32, height: 390.19, width: 44.47, places: 17, numbers: '1', more: '24, 7, 12, 3, 88, 21', text: 'A', lap: 'LAPS', faces: 'four', crown: 'flat' },
  ]) sound(validateBuilding({ kind: 'lappylon', plates: 'slots', ...b }), 'pylon', /^pylon-panel/);
});
test('a hook that would hang against its door, and a rounded board under a steep roof, say what to do', () => {
  // Found with random settings: both were only refused by the build, as parts running into each other.
  refuses({ scale: 64, width: 87, depth: 64, height: 31, baseHeight: 5, door: 'none', roof: 'gable', extras: [{ type: 'hoist', leaves: '1', beam: 'hook', at: 16.67, sill: 1.11, width: 8.44, height: 12.31, reach: 4.63 }] }, /hook would hang against the door\. Let the beam reach out at least [\d.]+ mm/);
  const b = { scale: 43, width: 104.93, depth: 75.91, height: 50.6, baseHeight: 7.44, door: 'none', openings: [], wallTexture: 'planks', roof: 'gable', ridge: 'depth' }, board = { type: 'numberboard', wall: 'front', at: 40.92, text: 'LEADERS OF THE RACE', numbers: '7 24 3, 12 23 1, 9 1 11', size: 10.83, hold: 'hooks', top: 'arch' };
  refuses({ ...b, extras: [{ ...board, up: 2.42 }] }, /reaches the roof: put its foot at most/);
  let most = 0; try { validateBuilding({ ...b, extras: [{ ...board, up: 2.42 }] }); } catch (e) { most = Number(/at most ([\d.]+) mm/.exec((e as Error).message)![1]); }
  sound(validateBuilding({ ...b, extras: [{ ...board, up: most }] }), 'as high as it says', /^extra/);
  // The least reach it names is enough, at every scale.
  for (const scale of SCALES) {
    const k = 32 / scale, on = (reach: number) => ({ scale, width: 150 * k, depth: 120 * k, height: 80 * k, door: 'none', roof: 'flat', extras: [{ type: 'hoist', at: 75 * k, sill: 20 * k, reach }] });
    let least = 0; try { validateBuilding(on(9 * k)); least = 9 * k; } catch (e) { least = Number(/at least ([\d.]+) mm/.exec((e as Error).message)![1]); }
    sound(validateBuilding(on(least)), 'hook 1:' + scale, /^extra/);
  }
});
