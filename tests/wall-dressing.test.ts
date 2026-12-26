// What dresses the walls of a building: rows of brick, shutters and window
// boxes, rounded awnings, painted adverts and climbing plants. They print
// clean at every scale, keep clear of what is there, are refused with a word
// on what does work, and leave a building without them as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, wallSpots, type Building, type KitPart } from '../src/geometry/building.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { DRESSED_PRESETS } from '../src/building-presets-dressed.ts';
import { DRESSINGS, addAdvert, addBrickBand, addClimber, dressWindows, wallsFrom } from '../src/building-dress.ts';
import { REDRAWS, advertRows, brickBandRows, climberRows } from '../src/wall-dress-fields.ts';
import { glazingSheets } from '../src/building-glazing.ts';
import { BAND_STYLES } from '../src/geometry/brick-bands.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 260, depth: 260, margin: 0 };
type Any = any; // buildings as the page has them
const win = (at: number, more: object = {}) => ({ wall: 'front', type: 'window', at, width: 26, height: 34, sill: 26, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, ...more });
const HOUSE = { width: 180, depth: 110, height: 80, door: 'none', roof: 'gable', ridge: 'width', pitch: 30, wallTexture: 'brick', openings: [win(50), win(130)] };
const ADVERT = { wall: 'left', start: 10, end: 100, from: 12, to: 70, lines: ['FRESH BREAD', 'EVERY DAY'], ground: 'cream', ink: 'fadedBlue', border: 'line', wear: 30, number: 2, cut: false };
const IVY = { wall: 'front', kind: 'ivy', root: 'left', at: 0, width: 120, height: 74, coverage: 80, number: 1 };
const built = <T>(b: object, look: (parts: KitPart[]) => T, plate: typeof PLATE | null = PLATE) => {
  const parts = buildGarage(wasm, b, plate) as KitPart[];
  try { return look(parts); } finally { for (const p of parts) p.solid.delete(); }
};
const wallOf = (parts: KitPart[], id = 'front') => parts.find((p) => p.id === id)!;
const everyScale = (name: string, b: object) => {
  for (const scale of [24, 32, 43, 64] as const) {
    const c = scaleBuilding(validateBuilding(b), scale);
    built(validateBuilding(c), (parts) => checkKit(parts, PLATE, name + ' 1:' + scale + ' '));
  }
};
/** What stands in front of a wall's face over a rectangle of it, [u0, z0, u1, z1] from its left end and the floor of a 10 mm base. */
const before = (p: KitPart, [u0, z0, u1, z1]: number[]) => {
  const box = wasm.Manifold.cube([u1 - u0, 20, z1 - z0]).translate([u0, -20.05, 10 + z0]), q = p.solid.intersect(box), v = q.volume();
  box.delete(); q.delete();
  return v;
};
const refused = (b: object, why: RegExp) => assert.throws(() => validateBuilding(b), why);

test('shutters of every style, open and closed, window boxes and rounded awnings print clean at every scale', () => {
  everyScale('shutters', { ...HOUSE, openings: [win(45, { shutters: true, shutterStyle: 'boards', shutterColour: 'blue', boxed: true }), win(130, { shutters: true, shutterStyle: 'panels', shut: true, frame: true, sash: undefined }), { ...win(55), wall: 'left', shutters: true, shut: true, shutterStyle: 'louvred', boxed: true, ledge: false, flowers: 'mixed' }, { ...win(55), wall: 'right', shutters: true, shut: true, shutterStyle: 'boards' }] });
  everyScale('awnings', { ...HOUSE, openings: [win(45, { awning: 20, awningShape: 'round' }), { wall: 'front', type: 'door', at: 110, width: 30, height: 55, frame: true, awning: 10, awningShape: 'round' }, { ...win(55), wall: 'left', awning: 38, awningShape: 'round' }] });
});

test('rows of brick print clean at every scale, on every brick texture, into a gable, over a band and with wear', () => {
  const all = BAND_STYLES.map(([style], i) => ({ wall: 'all', style, from: 4 + i * 13, rows: style === 'soldier' ? 2 : 1, every: 0, colour: style === 'colour' ? 'buff' : 'same' }));
  everyScale('styles', { ...HOUSE, brickBands: all });
  everyScale('again and again', { ...HOUSE, ridge: 'depth', wear: 40, brickBands: [{ style: 'proud', from: 5, rows: 1, every: 5, colour: 'redBrick', wall: 'all' }], quoins: true });
  for (const wallTexture of ['flemish', 'english', 'roman'])
    built({ ...HOUSE, wallTexture, brickBands: all }, (parts) => checkKit(parts, PLATE, wallTexture + ' '));
  built({ ...HOUSE, wallTexture: 'plain', lowerTexture: 'brick', lowerHeight: 24, textureRelief: 0.2, brickBands: [{ wall: 'all', style: 'proud', from: 8, rows: 1, every: 0, colour: 'buff' }, { wall: 'all', style: 'colour', from: 15, rows: 1, every: 0, colour: 'buff' }] }, (parts) => checkKit(parts, PLATE, 'foot of brick '));
});

test('painted adverts print clean at every scale, worn or new, raised or sunk, at the very end of a wall', () => {
  everyScale('adverts', { ...HOUSE, adverts: [ADVERT, { ...ADVERT, wall: 'right', lines: ['GARAGE'], cut: true, wear: 0, border: 'double' }, { ...ADVERT, wall: 'back', start: 1, end: 60, from: 1, to: 79, lines: ['TEA', 'COFFEE', 'CAKE'], wear: 100, border: 'none' }] });
});

test('every climbing plant prints clean at every scale, over two storeys, round corners and windows', () => {
  everyScale('plants', { ...HOUSE, height: 60, openings: [win(50, { height: 24, up: 2 })], upper: [{ height: 60, wallTexture: 'stone', openings: [win(50, { height: 24, up: 2, shutters: true })] }],
    climbers: [{ ...IVY, height: 110 }, { ...IVY, wall: 'left', kind: 'wisteria', root: 'right', width: 100, height: 90 }, { ...IVY, wall: 'right', kind: 'rose', root: 'ground', at: 40, width: 60, coverage: 100 }, { ...IVY, wall: 'back', kind: 'creeper', root: 'right', width: 180, coverage: 10 }] });
});

test('walls that lean out, broken walls and walls with corner stones take them too', () => {
  everyScale('leaning', { ...HOUSE, roof: 'flat', lean: 8, openings: [], brickBands: [{ wall: 'all', style: 'proud', from: 20, rows: 1, every: 0, colour: 'buff' }], adverts: [ADVERT], climbers: [{ ...IVY, height: 60 }] });
  built({ ...HOUSE, damage: [{ wall: 'left', kind: 'hole', storey: 0, at: 55, width: 26, above: 30, depth: 24, edge: 'ragged', skin: 1, rubble: 0, number: 1 }], adverts: [{ ...ADVERT }], climbers: [{ ...IVY, wall: 'left', width: 60 }], brickBands: [{ wall: 'all', style: 'proud', from: 20, rows: 1, every: 6, colour: 'buff' }] }, (parts) => checkKit(parts, PLATE, 'broken '));
  built({ ...HOUSE, quoins: true, gutters: true, downpipes: 'left', adverts: [{ ...ADVERT, start: 22, end: 90 }], climbers: [IVY], brickBands: [{ wall: 'all', style: 'dentil', from: 20, rows: 1, every: 5, colour: 'buff' }] }, (parts) => checkKit(parts, PLATE, 'corner stones and pipes '));
});

test('the new standard buildings print clean at every scale', () => {
  for (const p of DRESSED_PRESETS) everyScale(p.id, p.building);
});

test('without any, a building is what it was: nothing on its openings, the walls the same', () => {
  const plain = validateBuilding(HOUSE) as Any;
  for (const key of ['shut', 'shutterStyle', 'shutterColour', 'boxed', 'boxColour', 'flowers', 'awningShape']) assert.ok(!(key in plain.openings[0]), key);
  assert.deepEqual([plain.brickBands, plain.adverts, plain.climbers], [[], [], []]);
  const old = structuredClone(plain);
  for (const key of ['brickBands', 'adverts', 'climbers']) delete old[key];
  assert.deepEqual(validateBuilding(old), plain, 'a building saved before opens the same');
  const same = validateBuilding({ ...HOUSE, openings: [win(50, { shutters: true, shutterStyle: 'louvred', shutterColour: 'doors', awning: 0, awningShape: 'sloping' })] }) as Any;
  assert.ok(!('shutterStyle' in same.openings[0]) && !('awningShape' in same.openings[0]), 'the defaults are not kept');
});

test('ivy grows round the windows and what stands out keeps off them; the same number grows the same plant', () => {
  const clear = [50 - 13, 26, 50 + 13, 60];
  built({ ...HOUSE, baseHeight: 10, climbers: [IVY] }, (parts) => {
    const p = wallOf(parts);
    assert.ok(before(p, clear) < 0.01, 'nothing in front of the window');
    assert.ok(before(p, [2, 0, 34, 74]) > 60, 'leaves beside it');
    const again = built({ ...HOUSE, baseHeight: 10, climbers: [IVY] }, (q) => wallOf(q).solid.volume(), null), other = built({ ...HOUSE, baseHeight: 10, climbers: [{ ...IVY, number: 2 }] }, (q) => wallOf(q).solid.volume(), null);
    assert.ok(Math.abs(p.solid.volume() - again) < 1e-6 && Math.abs(again - other) > 1);
  }, null);
  built({ ...HOUSE, baseHeight: 10, brickBands: [{ wall: 'front', style: 'proud', from: 30, rows: 2, every: 0, colour: 'same' }] }, (parts) => {
    const p = wallOf(parts);
    assert.ok(before(p, [37, 30, 63, 38]) < 0.01);
    assert.ok(before(p, [70, 29, 110, 39]) > 40, 'the row between the windows');
  }, null);
});

test('more leaves cover more of the wall', () => {
  const leaves = (coverage: number) => built({ ...HOUSE, openings: [], climbers: [{ ...IVY, coverage }] }, (parts) => wallOf(parts).solid.volume(), null);
  const [thin, half, full] = [leaves(10), leaves(50), leaves(100)];
  assert.ok(thin < half && half < full, [thin, half, full].join(' < '));
});

test('each has a colour of its own, in the view and in the paint list', () => {
  const b = validateBuilding({ ...HOUSE, openings: [win(50, { shutters: true, shutterColour: 'blue', boxed: true })], brickBands: [{ wall: 'front', style: 'colour', from: 4, rows: 1, every: 0, colour: 'buff' }], adverts: [{ ...ADVERT, wear: 0 }], climbers: [{ ...IVY, wall: 'right', width: 90 }] });
  built(b, (parts) => {
    const names = (id: string) => (jointMarks(wallOf(parts, id).solid.getMesh() as never) as Any)?.accents ?? [];
    const on = ['front', 'left', 'right'].map((id) => names(id));
    assert.ok(on[0].includes('paint-blue') && on[0].includes('paint-buff') && on[0].includes('paint-brown'), JSON.stringify(on));
    assert.ok(on[1].includes('paint-cream') && on[1].includes('paint-fadedBlue'), JSON.stringify(on));
    assert.ok(on[2].includes('paint-leaf'), JSON.stringify(on));

  }, null);
});

test('what cannot work is refused, in words that say what does', () => {
  const band = { wall: 'all', style: 'proud', from: 10, rows: 1, every: 0, colour: 'same' };
  refused({ ...HOUSE, wallTexture: 'boards', brickBands: [band] }, /needs bricks: choose bricks/);
  refused({ ...HOUSE, brickBands: [{ ...band, style: 'colour' }] }, /would not show: choose a colour/);
  refused({ ...HOUSE, brickBands: [{ ...band, from: 200 }] }, /starts 0 to [\d.]+ mm above the floor/);
  refused({ ...HOUSE, brickBands: [{ ...band, rows: 4, every: 3 }] }, /every 5 rows or more/);
  refused({ ...HOUSE, adverts: [{ ...ADVERT, wall: 'front' }] }, /runs over the front window.*without windows/);
  refused({ ...HOUSE, adverts: [{ ...ADVERT, lines: ['', ' '] }] }, /has no words: type what it says/);
  refused({ ...HOUSE, adverts: [{ ...ADVERT, ink: 'cream' }] }, /one colour, so they would not show/);
  refused({ ...HOUSE, adverts: [{ ...ADVERT, end: 300 }] }, /past the end of the left wall: keep it from 1 to 109 mm/);
  refused({ ...HOUSE, adverts: [{ ...ADVERT, end: 24, lines: ['A VERY LONG LINE OF WORDS'] }] }, /is too small for .*larger, or say it in fewer letters/);
  refused({ ...HOUSE, adverts: [ADVERT, ADVERT] }, /runs over painted advert 1/);
  refused({ ...HOUSE, climbers: [{ ...IVY, height: 200 }] }, /climbs 4 to 80 mm up the front wall: as high as its wall/);
  refused({ ...HOUSE, climbers: [{ ...IVY, width: 200 }] }, /spreads 4 to 180 mm/);
  refused({ ...HOUSE, leaveOut: ['front'], openings: [], climbers: [IVY] }, /left out: choose another wall/);
  refused({ ...HOUSE, openings: [win(50, { shut: true })] }, /give it shutters first/);
  refused({ ...HOUSE, openings: [win(50, { boxed: true, sill: 4 })] }, /window box/);
  refused({ ...HOUSE, openings: [win(20, { shutters: true })] }, /shutters reaches into a corner/);
  refused({ ...HOUSE, height: 60, openings: [], upper: [{ height: 60, y: 20, depth: 90, openings: [] }], climbers: [{ ...IVY, height: 100 }] }, /climbs 4 to 60 mm.*does not stand flush/);
});

test('shaped and connected buildings take shutters and window boxes, at every scale', () => {
  for (const id of ['footprint-l', 'connected']) {
    const b = validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building) as Any, s = b.kind === 'sections' ? b.sections[0] : b;
    let put = 0;
    const seen = new Set<string>();
    s.openings = s.openings.map((o: Any) => {
      // One on each wall, so there is room beside it.
      if (o.type !== 'window' || seen.has(o.wall)) return o;
      seen.add(o.wall);
      put++;
      return { ...o, width: 14, across: 1, shape: 'square', shutters: true, shutterStyle: ['boards', 'panels', 'louvred'][put % 3], shut: put % 2 === 0, shutterColour: 'blue', boxed: true };
    });
    assert.ok(put > 1, id);
    everyScale(id, b);
  }
});

test('a staircase up the wall and a window box keep clear of each other', () => {
  const b = { ...HOUSE, roof: 'flat', upper: [{ height: 60, openings: [] }], access: 'stairs', accessTo: '2', accessWall: 'front', accessAt: 10 };
  refused({ ...b, openings: [win(50, { boxed: true })] }, /runs into the window box under the front window.*take the box off, or move the way up/);
  built({ ...b, access: 'ladder', accessAt: 50, openings: [win(50, { boxed: true })] }, (parts) => checkKit(parts, PLATE, 'ladder over a window box '));
});

test('Add finds a place that works, and says so when there is none', () => {
  const blank = validateBuilding({ ...HOUSE, openings: [win(50), win(130), { ...win(30), wall: 'back' }] }) as Any;
  for (const wall of ['front', 'back', 'left', 'right']) {
    const b = addAdvert(blank, 0, wallsFrom(wall, true));
    assert.equal(b.adverts.length, 1);
  }
  assert.equal(addAdvert(blank, 0, ['left']).adverts[0].wall, 'left');
  const full = validateBuilding({ ...HOUSE, openings: [22, 56, 90, 124, 158].map((at) => win(at, { width: 24, height: 60, sill: 10, ledge: false })) }) as Any;
  assert.throws(() => addAdvert(full, 0, ['front']), /no room for a painted advert on the front wall: take a window out/);
  for (const scale of [24, 32, 43, 64] as const) {
    let b = scaleBuilding(blank, scale) as Any;
    for (let i = 0; i < 4; i++) b = addBrickBand(b, 0);
    b = addClimber(addClimber(addAdvert(b, 0, wallsFrom('left', true)), wallsFrom('front', true)), wallsFrom('front', true));
    assert.deepEqual([b.brickBands.length, b.adverts.length, b.climbers.length], [4, 1, 2]);
    built(b, (parts) => checkKit(parts, PLATE, 'added 1:' + scale + ' '));
  }
  assert.throws(() => addBrickBand(validateBuilding({ ...HOUSE, wallTexture: 'plain' }), 0), /choose bricks/);
});

test('all windows are dressed at once where they fit, the others counted; and undressed again', () => {
  const b = validateBuilding({ ...HOUSE, openings: [win(50), win(130), win(18, { width: 12, across: 1 }), { ...win(60), wall: 'back' }], upper: [{ height: 60, wallTexture: 'brick', openings: [win(50, { sill: 18 })] }] }) as Any;
  const open = dressWindows(b, {}, 'open', { shutterStyle: 'boards', shutterColour: 'green' });
  assert.deepEqual([open.done, open.left], [3, 2]);
  assert.match(open.why, /too close|corner/);
  assert.equal(open.building.upper[0].openings[0].shutterStyle, 'boards');
  assert.deepEqual([dressWindows(b, { storey: 1 }, 'box').done, dressWindows(b, { storey: 0, wall: 'back' }, 'round').done], [1, 1]);
  assert.deepEqual(dressWindows(open.building, {}, 'noShutters').building, b);
  // An awning takes the place of a lintel; the rest of the window stays.
  const stone = validateBuilding({ ...HOUSE, openings: [win(50, { lintel: true })] }) as Any, shaded = dressWindows(stone, {}, 'round', { reach: 15 });
  assert.deepEqual([shaded.done, shaded.building.openings[0].lintel, shaded.building.openings[0].awning, shaded.building.openings[0].awningShape], [1, false, 15, 'round']);
  for (const [id] of DRESSINGS) assert.ok(dressWindows(b, {}, id).done > 0, id);
});

test('they follow the building to another scale and size, and into low relief', () => {
  const b = validateBuilding({ ...HOUSE, brickBands: [{ wall: 'all', style: 'proud', from: 10, rows: 2, every: 6, colour: 'buff' }], adverts: [ADVERT], climbers: [{ ...IVY, coverage: 40 }] }) as Building;
  const small = scaleBuilding(b, 64) as Any;
  assert.deepEqual([small.brickBands[0].rows, small.brickBands[0].every, small.brickBands[0].from], [2, 6, 5]);
  assert.deepEqual([small.adverts[0].wear, small.adverts[0].number, small.adverts[0].start, small.adverts[0].to], [30, 2, 5, 35]);
  assert.deepEqual([small.climbers[0].coverage, small.climbers[0].width], [40, 60]);
  const wide = resizeWalls(b, 220, 88);
  assert.deepEqual(wide.dropped, []);
  assert.deepEqual([(wide.building as Any).adverts[0].start, (wide.building as Any).adverts[0].end], [8, 80]);
  assert.ok(Math.abs((wide.building as Any).climbers[0].width - 146.7) < 0.1);
  const low = lowRelief(b);
  assert.ok(low.dropped.includes('painted adverts on the other walls'));
  assert.equal((low.building as Any).climbers.length, 1);
});

test('a closed window needs no glazing; the fields that do nothing stay away', () => {
  const sheets = (shut: boolean) => glazingSheets(validateBuilding({ ...HOUSE, openings: [win(50, { shutters: true, shut })] }) as never).length;
  assert.deepEqual([sheets(false), sheets(true)], [1, 0]);
  const h = { field: (name: string) => name + ' ', icon: () => '', esc: (t: string) => t };
  assert.ok(!/ad-number-0 /.test(advertRows(h, [{ ...ADVERT, wear: 0 }], () => 100, 80)) && /ad-number-0 /.test(advertRows(h, [ADVERT], () => 100, 80)));
  assert.ok(!/cl-at-0 /.test(climberRows(h, [IVY], () => 100, 80)) && /cl-at-0 /.test(climberRows(h, [{ ...IVY, root: 'ground' }], () => 100, 80)));
  assert.ok(!/As the wall/.test(brickBandRows(h, [{ wall: 'all', style: 'colour', from: 0, rows: 1, every: 0, colour: 'buff' }], 80)));
  for (const name of ['ad-wear-0', 'cl-root-1', 'bb-style-0']) assert.ok(REDRAWS.test(name));
  assert.ok(wallSpots(validateBuilding(HOUSE), 0, 'front').taken.length === 2);

});
