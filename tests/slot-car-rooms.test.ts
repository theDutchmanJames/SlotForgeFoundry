// Cable exits, air slots, a place for a device and places for cars: every part
// one body that prints flat and runs into nothing, at every scale; what is in
// the way is named with a place that works; a building without them stays as it was.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, storeyStack, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { idleFields } from '../src/geometry/extras.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';
import { glazingSheets } from '../src/building-glazing.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { roomTries } from '../src/building-room-tries.ts';
import { ROOM_PRESETS } from '../src/building-presets-rooms.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit as kitCheck } from '../src/geometry/kit-check.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';

// any: a building's settings, changed freely.
type Any = any;
const wasm = await Module();
wasm.setup();
const window = (wall: string, at: number, more: object = {}) => ({ wall, type: 'window', at, width: 24, height: 30, sill: 18, ...more });
const HUT = { door: 'none', width: 132, depth: 100, height: 60, wallTexture: 'brick', openings: [window('front', 45), { wall: 'front', type: 'door', at: 100, width: 24, height: 46 }] };
const HALL = { door: 'none', width: 184, depth: 178, height: 66, wallTexture: 'brick', openings: [] };
const why = (b: object) => { try { validateBuilding(b); return ''; } catch (e) { return (e as Error).message; } };
const put = (extras: object[], more: object = {}, house: object = HUT): Any => ({ ...house, ...more, extras });
const cable = (more: object = {}) => ({ type: 'cable', at: 70, x: 60, y: 60, ...more }), vents = (more: object = {}) => ({ type: 'vents', at: 70, x: 70, y: 50, ...more });
const device = (more: object = {}) => ({ type: 'device', x: 60, y: 50, ...more }), cars = (more: object = {}) => ({ type: 'cars', places: '2', x: 92, y: 89, ...more });
const volume = (b: object, id: string) => { const parts = buildGarage(wasm, b) as KitPart[], v = parts.find((p) => p.id === id)!.solid.volume(); parts.forEach((p) => p.solid.delete()); return v; };
/** The measures, and how much of each part is on one side of a slanting plane: another text when only a hole moved. */
const print = (b: object) => { const parts = buildGarage(wasm, b) as KitPart[]; return parts.map((p) => { const cut = p.solid.trimByPlane([1, 0.7, 0], 80), t = p.id + p.solid.volume().toFixed(2) + ':' + cut.volume().toFixed(2) + p.solid.boundingBox().min.map((q) => q.toFixed(1)); cut.delete(); p.solid.delete(); return t; }).join(); };
const everyScale = (b: object, label: string, only = /./, look: (parts: KitPart[]) => void = () => {}) => { for (const s of SCALES) sound(atScale(b, s), label + ' 1:' + s, only, look); };

test('cable exits and air slots in the walls, the floor and the roof print at every scale', () => {
  for (const s of SCALES) {
    sound(atScale(put([cable(), cable({ kind: 'hole', wall: 'left', at: 50 }), cable({ kind: 'floor' }), vents({ wall: 'right', at: 50, slotLong: 12 })]), s), 'in walls and floor 1:' + s);
    for (const roof of [{ roof: 'flat', felt: true }, { roof: 'slope', pitch: 14, roofTexture: 'metal' }, { roof: 'gable', ridge: 'width', pitch: 30, roofTexture: 'tile' }]) sound(atScale(put([vents({ in: 'roof', y: roof.roof === 'gable' ? 27 : 50, columns: 2, rows: 3 })], roof), s), roof.roof + ' roof 1:' + s, /^(roof|front|back)/);
  }
});
test('a hole is as large as it is set, whatever the scale, and the slots take out what they are', () => {
  const plain = { ...HUT, wallTexture: 'plain' }, was = volume(plain, 'back');
  assert.ok(Math.abs(was - volume(put([cable({ cableWide: 12, cableHigh: 6 })], {}, plain), 'back') - 12 * 6 * 3) < 0.05);
  assert.ok(Math.abs(was - volume(put([vents({ rim: 'none', columns: 2, rows: 4, slotLong: 10, slotWide: 2 })], {}, plain), 'back') - 2 * 4 * 10 * 2 * 3) < 0.05);
  for (const s of [24, 43, 64] as const) assert.equal(atScale(put([cable()]), s).extras[0].cableWide, 10);
  assert.ok(Math.abs(volume(plain, 'base') - volume(put([cable({ kind: 'floor' })], {}, plain), 'base') - Math.PI * 25 * 4) < 2);
});
test('a place for a device keeps its size and its place free, at every scale it fits', () => {
  for (const s of SCALES) sound(atScale(put([device({ deviceLong: 40, deviceWide: 24, deviceHigh: 14 })]), s), 'device 1:' + s, /./, (parts) => assert.ok(parts.some((p) => /-rim$/.test(p.id))));
  assert.match(why({ ...scaleBuilding(validateBuilding(put([device()])), 64) }), /^Place for a device: this takes/);
  assert.equal(buildingLayout(put([device({ held: 'none' })])).parts.filter((p: Any) => p.id.startsWith('extra')).length, 0);
});
// The windows themselves are as every shop window: at 1:64 thinner than two lines, as before.
test('places for cars, one level and three, open and glazed, at every scale', () => {
  const small = { door: 'none', width: 135, depth: 128, height: 60, braces: false, openings: [] }, at = { x: 67.5, y: 64, carLong: 118, carWide: 63, carHigh: 40 };
  everyScale(put([cars(at)], {}, small), 'glazed', /^(?!sash)/, (parts) => assert.equal(parts.filter((p) => /-place-\d/.test(p.id)).length, 2));
  everyScale(put([cars({ ...at, front: 'open', marks: 'cut', numbers: 'no', faces: 'back' })], {}, small), 'open');
  everyScale(put([cars({ ...at, carWide: 56, levels: '3', carHigh: 34, front: 'wall' })], { height: 130 }, small), 'three levels', /^(extra|base|front)/, (parts) => { assert.equal(parts.filter((p) => /-shelf-/.test(p.id)).length, 4); assert.equal(parts.filter((p) => /-upright-/.test(p.id)).length, 3); });
  for (const faces of ['left', 'right']) sound(put([cars({ ...at, faces, carWide: 54, levels: '2', sides: 'solid' })], { height: 110 }, small), 'to the ' + faces);
});
test('the places count on from one add-on to the next, over the storeys', () => {
  const b = put([cars({ places: '2' }), cars({ places: '2', storey: '2' })], { upper: [{ height: 66, openings: [] }], lift: { roof: true, floors: true, play: 0.3, ties: 2 } }, { ...HALL, braces: false });
  sound(b, 'two storeys', /^(extra|floor|front|sash)/, (parts) => assert.deepEqual(parts.filter((p) => /-place-/.test(p.id)).map((p) => p.id), ['extra-1-place-1', 'extra-1-place-2', 'extra-2-place-3', 'extra-2-place-4']));
  assert.equal(glazingSheets(b).filter((s) => /window/.test(s.name)).length, 4);
});
test('what is in the way is named, and what it says works', () => {
  const T: [string, Any, RegExp][] = [
    ['notch in a corner', put([cable({ at: 2 })]), /middle at ([\d.]+) mm from the left end/],
    ['hole over a window', put([cable({ kind: 'hole', wall: 'front', at: 45, above: 30 })]), /front window.*middle at ([\d.]+) mm from the left end/],
    ['slots over a door', put([vents({ wall: 'front', at: 100, columns: 1 })]), /front door.*middle at ([\d.]+) mm from the left end/],
    ['notch into a partition', put([cable({ at: 70 })], { partitions: [{ storey: 0, x0: 70, x1: 70, y0: 50, y1: 96.8 }] }), /partition 1.*middle at ([\d.]+) mm from the left end/],
    ['slots at the lettering', put([vents({ at: 70, above: 20, columns: 1 })], { lettering: [{ wall: 'back', text: 'PIT', at: 70, up: 30, height: 10 }] }), /lettering.*middle at ([\d.]+) mm from the left end/],
    ['slots at broken wall', put([vents({ at: 70, above: 30, columns: 1 })], { damage: [{ wall: 'back', at: 70, width: 24, depth: 20, kind: 'hole', above: 26, storey: 0 }] }), /broken piece.*middle at ([\d.]+) mm from the left end/],
    ['notch into a passage', put([cable({ wall: 'back', at: 130 }), { type: 'passage', at: 30, width: 26, height: 40, edge: 'none' }], { openings: [], width: 160 }), /passage.*middle at ([\d.]+) mm from the left end/],
  ];
  for (const [name, b, say] of T) {
    const no = why(b), at = say.exec(no)?.[1];
    assert.ok(at, name + ': ' + no);
    b.extras[0].at = Number(at);
    assert.equal(why(b), '', name + ' at ' + at);
    sound(b, name, /^(front|back|left|right)/);
  }
  const P: [string, Any, RegExp][] = [
    ['device in the walls', put([device({ x: 10 })]), /into the walls/], ['device on a partition', put([device()], { partitions: [{ storey: 0, x0: 60, x1: 60, y0: 20, y1: 80 }] }), /partition 1/],
    ['device on another', put([device({ deviceLong: 40, deviceWide: 20 }), device({ x: 65, deviceLong: 40, deviceWide: 20 })]), /place for a device 2/], ['device on a brace', put([device({ x: 40, y: 26 })]), /corner brace/], ['hole under a prop', put([cable({ kind: 'floor' })], { props: [{ type: 'pit-board', x: 55, y: 50, storey: 0 }] }), /prop 1/],
  ];
  for (const [name, b, say] of P) {
    const no = why(b), [, x, y] = /middle at ([\d.]+) mm from the left and ([\d.]+) mm from the front/.exec(no) ?? [];
    assert.match(no, say, name); assert.ok(x, name + ': ' + no);
    Object.assign(b.extras[0], { x: Number(x), y: Number(y) });
    assert.equal(why(b), '', name + ' at ' + x + ', ' + y);
    sound(b, name, /^(extra|base|partition|brace|prop)/);
  }
  const big = put([cars({ places: '4' })], {}, { ...HALL, braces: false }), [, w, d] = /at least ([\d.]+) mm wide and ([\d.]+) mm deep/.exec(why(big)) ?? [];
  assert.ok(w, why(big));
  assert.equal(why({ ...big, width: Number(w), depth: Number(d), extras: [{ ...big.extras[0], x: Number(w) / 2, y: Number(d) / 2 }] }), '');
  const low = put([cars({ levels: '2' })], {}, { ...HALL, braces: false }), high = Number(/at least ([\d.]+) mm high/.exec(why(low))?.[1]);
  assert.equal(why({ ...low, height: high }), '', why(low));
});
test('where they cannot be it says what to do instead', () => {
  const T: [object, RegExp][] = [
    [put([cable()], { leaveOut: ['back'] }), /left out: choose another wall/], [put([vents({ storey: '2' })]), /storey 2: the building has 1/], [put([vents({ in: 'roof' })], { leaveOut: ['roof'] }), /put it back, or choose A wall/],
    [put([vents({ in: 'roof', y: 50 })], { roof: 'gable', ridge: 'width', pitch: 30 }), /ridge/], [put([vents({ in: 'roof' })], { roof: 'vault', rise: 20 }), /choose another roof, or A wall/], [put([vents({ columns: 12 })]), /at most 118/], [put([vents({ slotGap: 0.5 })]), /at least|0\.8/],
    [put([cable()], { open: true, waist: 20, openings: [] }), /solid walls/], [put([cable({ kind: 'floor' }), { type: 'slope' }]), /notch at the foot of a wall instead/], [put([cars({ levels: '5' })], { height: 200 }, { ...HALL, braces: false }), /Choose \d levels/],
    [put([cars()], { leaveOut: ['front'] }, { ...HALL, braces: false }), /As it is for the front wall/], [put([vents({ in: 'roof' }), { type: 'unit', x: 70, y: 50 }]), /on the roof: move one/],
    [put([vents({ in: 'roof' })], { roof: 'flat', arch: 4 }), /arched/],
  ];
  for (const [b, say] of T) assert.match(why(b), say, JSON.stringify((b as Any).extras));
});
test('each setting does something, and one that does not is hidden', () => {
  const T: [string, Any, object[]][] = [
    ['cable', put([cable()]), [{ kind: 'hole' }, { kind: 'floor' }, { wall: 'left', at: 50 }, { at: 40 }, { cableWide: 14 }, { cableHigh: 5 }]], ['cable', put([cable({ kind: 'hole' })]), [{ above: 25 }]],
    ['vents', put([vents()]), [{ in: 'roof' }, { wall: 'left', at: 50 }, { at: 60 }, { above: 20 }, { lie: 'upright', columns: 6, rows: 2 }, { columns: 2 }, { rows: 4 }, { slotLong: 10 }, { slotWide: 3 }, { slotGap: 3.5 }, { rim: 'none' }]], ['vents', put([vents({ in: 'roof' })]), [{ x: 60 }, { y: 45 }]],
    ['device', put([device()]), [{ x: 65 }, { y: 45 }, { deviceLong: 50 }, { deviceWide: 30 }, { deviceHigh: 7 }, { held: 'none' }, { gap: 'none' }, { gap: 'left' }]], ['cable', put([cable({ kind: 'floor' })]), [{ x: 40 }, { y: 40 }]],
    ['cars', put([cars({ levels: '2' })], { height: 130 }, { ...HALL, braces: false }), [{ places: '1' }, { levels: '1' }, { faces: 'back' }, { x: 90 }, { y: 90 }, { carLong: 150 }, { carWide: 66 }, { carHigh: 44 }, { marks: 'cut' }, { numbers: 'no' }, { sides: 'solid' }, { front: 'open' }, { front: 'wall' }]],
  ];
  for (const [name, b, list] of T) { const was = print(b); for (const more of list) assert.notEqual(print({ ...b, extras: [{ ...b.extras[0], ...more }] }), was, name + JSON.stringify(more)); }
  const idle = (e: object) => idleFields((validateBuilding(put([e], { height: 130 }, { ...HALL, braces: false })) as Any).extras[0]);
  assert.deepEqual(idle(cable()), ['x', 'y', 'above']);
  assert.deepEqual(idle(cable({ kind: 'floor' })), ['wall', 'at', 'cableHigh', 'above']);
  assert.deepEqual(idle(vents()), ['x', 'y']);
  assert.deepEqual(idle(vents({ in: 'roof' })), ['wall', 'storey', 'at', 'above']);
  assert.deepEqual(idle(device({ held: 'none' })), ['gap']);
  assert.deepEqual(idle(cars({ faces: 'left', carWide: 60 })), ['sides', 'front']);
});
test('with patches, sloping ground, scaffolding, still being built and against a neighbour', () => {
  const T: [string, Any][] = [
    ['patch', put([cable(), vents({ wall: 'left', at: 50 })], { patches: [{ wall: 'back', start: 50, end: 90, from: 0, to: 30, texture: 'plain' }] })],
    ['slope', put([cable(), vents({ wall: 'left', at: 50 }), { type: 'slope' }])],
    ['scaffold', put([vents({ wall: 'front', at: 72, columns: 1, above: 4, rows: 3, slotLong: 8 }), { type: 'scaffold', to: 128 }], { depth: 120 })],
    ['still built', put([cars({ front: 'glazed' }), cable({ at: 92 })], { unfinished: { front: 0, back: 20, left: 10, right: 0, roof: 'none', empty: true } }, { ...HALL, braces: false })],
    ['neighbour', put([cable(), device()], { joined: ['left'] })],
    ['lifts off', put([vents({ in: 'roof', y: 27, columns: 2, rows: 3 }), cable(), device()], { roof: 'gable', ridge: 'width', pitch: 30, lift: { roof: true, floors: false, play: 0.3, ties: 2 } })],
  ];
  for (const [name, b] of T) { const no = why(b); assert.equal(no, '', name); sound(b, name); }
});
test('larger than the plate it is cut clear of the holes, and nothing falls out', () => {
  const b = put([cable({ at: 150 }), vents({ at: 100, above: 14 }), cable({ kind: 'floor', x: 150, y: 90 }), vents({ in: 'roof', x: 150, y: 90 })], {}, { ...HALL, width: 300, depth: 180 }), parts = buildGarage(wasm, b, { width: 200, depth: 200, margin: 5 }) as KitPart[];
  assert.ok(parts.some((p) => /^back-\d/.test(p.id)) && parts.some((p) => /^roof-\d/.test(p.id)));
  for (const p of parts) { const n = p.solid.decompose(); assert.equal(n.length, 1, p.name); n.forEach((s) => s.delete()); p.solid.delete(); }
});
test('against a neighbour a wall of that side is refused, not a hole in the floor or slots in the roof', () => {
  const by = (e: object) => why(put([e], { joined: ['left'] }));
  assert.match(by(cable({ wall: 'left', at: 50 })), /neighbour/);
  assert.equal(by(cable({ kind: 'floor', wall: 'left' })), '');
  assert.equal(by(vents({ in: 'roof', wall: 'left' })), '');
});
test('beside a garage door, on a smaller storey upstairs, with thin walls', () => {
  assert.match(why(put([cars({ places: '1' })], { door: 'roller', doorWidth: 60, doorHeight: 50 }, { ...HALL, braces: false })), /garage door/i);
  const up = put([device({ storey: '2', x: 64, y: 46, deviceLong: 40, deviceWide: 24, deviceHigh: 14 }), vents({ storey: '2', wall: 'front', at: 45, columns: 1 }), cable({ kind: 'hole', wall: 'right', at: 50 })], { upper: [{ height: 50, width: 90, depth: 70, openings: [] }] });
  assert.equal(why(up), '');
  sound(up, 'smaller storey');
  sound(put([cable(), vents({ wall: 'left', at: 50 }), vents({ in: 'roof' }), device({ deviceLong: 40 })], { thickness: { wall: 1.2, roof: 1.2 }, lift: { roof: true, floors: false, play: 0.3, ties: 2 } }), 'thin walls and roof', /^(front|back|left|right|roof$|extra)/);
  // A wall that stops short of the front of the places.
  assert.match(why(put([cars()], { unfinished: { front: 40, back: 0, left: 0, right: 0, roof: 'none', empty: true } }, { ...HALL, braces: false })), /higher than the front wall stands so far/);
});
test('the standard buildings with room inside print at the scales they fit, and say why not at the others', () => {
  const never: Record<string, RegExp> = { 'car-shelves 24': /Choose 1 level/ };
  for (const p of ROOM_PRESETS) for (const s of SCALES) {
    const no = never[p.id + ' ' + s];
    if (no) { assert.throws(() => validateBuilding(atScale(p.building, s)), no); continue; }
    const parts = buildGarage(wasm, atScale(p.building, s), { width: 200, depth: 200, margin: 5 }) as KitPart[];
    // The windows are as every shop window: thinner than two lines at 1:64, as before.
    assert.deepEqual(kitCheck(parts).filter((q: Any) => !/^sash/.test(q.id) && (q.hits || q.thin)), [], p.id + ' ' + s);
    parts.forEach((q) => q.solid.delete());
  }
});
test('the page finds a place for each in most buildings, and what it adds is sound', () => {
  let found = 0, tried = 0;
  for (const id of ['garage', 'classic', 'pit-modern', 'village-pub', 'scrutineering']) for (const type of ['cable', 'vents', 'device', 'cars']) {
    const b = validateBuilding((BUILDING_PRESETS as Any[]).find((p) => p.id === id).building) as Any, x = roomTries(b, type).find((e) => !why({ ...b, extras: [...b.extras, e] }));
    tried++;
    if (!x) continue;
    found++;
    const parts = buildGarage(wasm, { ...b, extras: [...b.extras, x] }) as KitPart[];
    assert.deepEqual(kitCheck(parts).filter((q: Any) => q.hits), [], id + ' ' + type);
    parts.forEach((q) => q.solid.delete());
  }
  assert.ok(found >= tried * 0.7, found + ' of ' + tried);
});
test('in low relief and in another size they stay where they can', () => {
  const b = put([cable({ wall: 'front', at: 72 }), device(), vents({ in: 'roof' })], { height: 60 });
  assert.deepEqual((lowRelief(validateBuilding(b) as Any).building as Any).extras.map((e: Any) => e.type), ['cable']);
  const r = resizeWalls(validateBuilding(put([cable(), device()])) as Any, 200, 120);
  assert.equal((r.building as Any).extras.length, 2, r.dropped.join());
  assert.equal(storeyStack(r.building as Any)[0].openings.filter((o) => o.by).length, 1);
});
