// A building over the track that lifts off: plates or feet that stay on the
// table, notches for the fingers, and what the Track Planner says about the
// room for the cars.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { FLOOR_TEXTURES } from '../src/geometry/building-texture.ts';
import { LIFT } from '../src/geometry/drop-back.ts';
import { PASSAGE_PRESETS } from '../src/building-presets-passages.ts';
import { CITY_PRESETS } from '../src/building-presets-city.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
type Any = any;
const over = (way: object = {}, more: object = {}) => ({ width: 220, depth: 110, height: 84, baseHeight: 9, door: 'none', roof: 'flat', wallTexture: 'brick', extras: [{ type: 'passage', at: 110, width: 100, height: 64, top: 'segment', track: 'yes', ...way }], ...more });
const why = (b: object) => { try { validateBuilding(b); return ''; } catch (e) { return (e as Error).message; } };
const SEAT = /^(base|extra-\d+-(plate|foot))/;

test('every way to lift it off prints and fits, at every scale', () => {
  for (const s of SCALES) for (const seat of ['plates', 'feet']) for (const way of ['front', 'side'])
    sound(atScale(over({ seat, way, grip: 'notches', at: way === 'side' ? 65 : 110, ...(way === 'side' && { width: 60 }) }, way === 'side' ? { width: 136, depth: 130 } : {}), s), seat + ' ' + way + ' 1:' + s, SEAT);
});
test('the base drops over them with the play asked for, and comes off straight up', () => {
  for (const seat of ['plates', 'feet']) for (const seatPlay of ['0.2', '1']) {
    const parts = buildGarage(wasm, over({ seat, seatPlay, grip: 'notches' }), null) as KitPart[];
    const seats = parts.filter((p) => /-(plate|foot)-/.test(p.id)), house = parts.filter((p) => !seats.includes(p)), play = Number(seatPlay);
    assert.equal(seats.length, seat === 'feet' ? 4 : 2);
    const hits = (dx: number, dy: number, dz: number) => { let v = 0; for (const p of house) { const at = p.solid.translate([dx, dy, dz]); for (const q of seats) { const cut = at.intersect(q.solid); v += cut.volume(); cut.delete(); } at.delete(); } return v; };
    for (const dz of [0, 1, 3, 8, 30]) assert.ok(hits(0, 0, dz) < 1e-3, 'free at ' + dz);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      assert.ok(hits(dx * (play - 0.05), dy * (play - 0.05), 0) < 1e-3, seat + ': within the play it moves');
      assert.ok(hits(dx * (play + 0.3), dy * (play + 0.3), 0) > 0.5, seat + ': no further');
    }
    assert.ok(seats.every((q) => Math.abs(q.solid.boundingBox().min[2]) < 1e-6 && q.solid.boundingBox().max[2] <= 9 - 4 - LIFT.under + 1e-6));
    for (const p of parts) p.solid.delete();
  }
});
test('a plate larger than the printer comes in parts', () => {
  const b = validateBuilding(over({ seat: 'plates', at: 250, width: 90 }, { width: 510, depth: 210 }));
  assert.ok(buildingLayout(b).parts.filter((p) => /-plate-1-/.test(p.id)).length === 4);
  sound(b, 'a large one', /^extra-\d+-(plate|foot)/);
});
test('the notches keep clear of what stands beside it, and of a neighbour', () => {
  const notch = (b: object) => { const all = buildGarage(wasm, b, null) as KitPart[], v = all.filter((p) => /^base/.test(p.id)).reduce((s, p) => s + p.solid.volume(), 0); all.forEach((p) => p.solid.delete()); return v; };
  assert.ok(notch(over()) - notch(over({ grip: 'notches' })) > 100);
  const door = { openings: [{ wall: 'left', type: 'door', at: 55, width: 24, height: 58, frame: false, step: true }] };
  sound(over({ grip: 'notches', seat: 'plates' }, door), 'beside a step', SEAT);
  sound(over({ grip: 'notches', seat: 'plates' }, { joined: ['left', 'right'] }), 'in a row', SEAT);
  sound(over({ grip: 'notches', seat: 'feet' }, { joined: ['left'] }), 'at the end of a row', SEAT);
  const blocked = why(over({ grip: 'notches' }, { extras: [{ ...over().extras[0], grip: 'notches' }, { type: 'dock', wall: 'left', at: 55, length: 104 }] }));
  assert.match(blocked, /fingers cannot get under the base at the left, loading dock is in the way/);
});
test('what cannot be is refused with a value that works', () => {
  for (const more of [{ seat: 'plates' }, { grip: 'notches' }, { seat: 'feet', grip: 'notches' }]) {
    const least = /at least ([\d.]+) mm high/.exec(why(over(more, { baseHeight: 5 })))?.[1];
    assert.ok(least, JSON.stringify(more));
    assert.equal(why(over(more, { baseHeight: Number(least) })), '');
  }
  for (const [floorTexture] of FLOOR_TEXTURES) assert.match(why(over({ seat: 'plates' }, { floorTexture })) + '.', FLOOR_TEXTURES.findIndex(([id]) => id === floorTexture) < 6 ? /^\.$/ : /the base is solid/, floorTexture);
  const two = [{ ...over().extras[0], at: 55, width: 60, seat: 'feet' }, { ...over().extras[0], at: 165, width: 60 }];
  assert.match(why(over({}, { extras: two })), /Take the other passage off/);
});
test('a building without them is as it was', () => {
  const plain = over(), off = over({ seat: 'none', seatPlay: '0.4', grip: 'none' });
  assert.equal(measures(plain), measures(off));
  // A passage with a floor keeps what was chosen, and nothing comes of it.
  assert.equal(measures(over({ track: 'no' })), measures(over({ track: 'no', seat: 'plates', grip: 'notches' })));
});
test('with the rest of a building: towers, glass roofs, building works, broken walls, another size', () => {
  const more: object[] = [
    { unfinished: { front: 14, back: 10, left: 8, right: 14, edge: 'corners', uneven: 10, number: 1, empty: true, roof: 'none', bare: 100, bareFrom: 'back' } },
    { damage: [{ kind: 'hole', storey: 0, wall: 'left', at: 60, above: 30, width: 24, depth: 20, edge: 'ragged' }] }, { patches: [{ wall: 'left', start: 10, end: 60, from: 0, to: 40, texture: 'stone' }] },
  ];
  for (const m of more) sound(over({ seat: 'plates', grip: 'notches' }, m), JSON.stringify(m).slice(0, 40), SEAT);
  const extra = (e: object) => over({}, { extras: [{ ...over().extras[0], seat: 'feet', grip: 'notches' }, e] });
  for (const e of [{ type: 'glassroof', x: 110, y: 55, width: 60, depth: 40 }, { type: 'scaffold', wall: 'back', from: 0, to: 50, levels: '1', rise: 50 }, { type: 'cornertower', corner: 'frontleft', width: 40, height: 160 }])
    if ((e as Any).type !== 'cornertower') sound(extra(e), (e as Any).type, SEAT);
    else {
      // A tower goes down to the table through the corner of the base: plates keep clear of it.
      assert.match(why(extra(e)), /corner tower goes down to the table at the front left corner.*Choose Locating plates/);
      const two = [{ ...over().extras[0], seat: 'plates', grip: 'notches' }, e, { ...e, corner: 'backleft' }, { ...e, corner: 'backright' }];
      sound(over({}, { extras: two }), 'three towers', SEAT);
    }
  const wide = resizeWalls(validateBuilding(over({ seat: 'plates', grip: 'notches' })) as Any, 260, 130) as Any;
  assert.equal(wide.building.extras[0].seat, 'plates');
});
test('the standard buildings over the track lift off, at every scale', () => {
  for (const p of [...PASSAGE_PRESETS, ...CITY_PRESETS].filter((q) => q.id.endsWith('-over-track'))) {
    const e = (validateBuilding(p.building) as Any).extras.find((q: Any) => q.type === 'passage');
    assert.ok(e.seat !== 'none' && e.grip === 'notches', p.id);
    for (const s of SCALES) sound(atScale(p.building, s), p.id + ' 1:' + s, SEAT);
  }
});
