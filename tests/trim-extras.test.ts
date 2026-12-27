// Trim strips and raised panels, doors, windows in one frame, roof edges and
// step roofs, the details of a grandstand and the link bridge: every choice at
// four scales, what is refused with what to change, that a building without
// them is saved as it was, and a test for each fault found on the way.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { trimPartNotes } from '../src/building-trim-notes.ts';
import { kitNotes, type KitBuilding } from '../src/building-kit.ts';
import { roomTries } from '../src/building-room-tries.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { surprise } from '../src/building-surprise.ts';
import { editWalls } from '../src/building-edit.ts';
import { addBay, asOutline, chamferCorner } from '../src/building-outline.ts';
import { cutToDepth } from '../src/half-depth.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';
import { canResize, resizeToTable, tableSize } from '../src/building-resize.ts';
import { buildGarage, buildingLayout, fitsPlate, printSize, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { EXTRA_FIELDS } from '../src/geometry/extras.ts';
import { checkKit as kitFaults } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { HANDLES } from '../src/geometry/trim-doors.ts';
import { TRIM_PLACES } from '../src/geometry/trim-strips.ts';
import { baseParts, layoutBuilding, shapeOf } from '../src/planner-buildings.ts';
import { TRIM_COLOURS, TRIM_IDS, TRIM_PRESETS } from '../src/trim-presets.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';
import { overAir } from './print-checks.ts';

type Loose = Record<string, any>;
const wasm = await Module();
wasm.setup();
const win = (wall: string, at: number, more: object = {}) => ({ type: 'window', wall, at, width: 22, height: 26, sill: 22, frame: true, across: 2, up: 2, ...more });
const way = (wall: string, at: number, more: object = {}) => ({ type: 'door', wall, at, width: 24, height: 46, frame: true, leaf: 'small', ...more });
const house = (more: object = {}): Loose => ({ width: 126, depth: 100, height: 66, baseHeight: 6, door: 'none', roof: 'flat', overhangFront: 8, overhangBack: 8, overhangLeft: 8, overhangRight: 8, openings: [way('front', 63), win('front', 25), win('front', 101), win('left', 50), win('back', 50)], ...more });
const two = (more: object = {}, up: object = {}): Loose => house({ upper: [{ height: 64, openings: [way('right', 50, { height: 42, width: 20 }), win('front', 63)], ...up }], ...more });
const preset = (id: string) => structuredClone(BUILDING_PRESETS.find((p) => p.id === id)!.building) as Loose;
const built = <T>(b: object, look: (parts: KitPart[]) => T): T => { const parts = buildGarage(wasm, validateBuilding(b), { width: 200, depth: 200, margin: 5 }) as KitPart[]; try { return look(parts); } finally { parts.forEach((p) => p.solid.delete()); } };
const whole = (b: object, only: RegExp, label: string) => built(b, (parts) => { for (const p of parts) if (only.test(p.id)) { const n = p.solid.decompose(); assert.equal(n.length, 1, label + ': ' + p.id); n.forEach((q) => q.delete()); } });
const refuses = (b: object, says: RegExp) => assert.throws(() => validateBuilding(b as never), says);

// ---- Trim strips ----
const PANEL = { place: 'panel', high: 1.8, wall: 'right', start: 30, end: 70, from: 14, to: 50, field: 'white' };
for (const s of SCALES) test('trim strips at every place, at 1:' + s, () => {
  for (const [place] of TRIM_PLACES) sound(atScale(house({ trims: [place === 'panel' ? PANEL : { place, high: 3, ...(place === 'height' && { from: 58 }) }] }), s), place + ' 1:' + s, /^(front|left|back|right)/);
  sound(atScale(house({ trims: [{ ...PANEL, clock: 22 }, { place: 'floor', high: 4 }, { place: 'top', high: 2, colour: 'red' }] }), s), 'a clock 1:' + s, /^(front|left|back|right)/);
});
test('trim strips on a shaped and on a connected building', () => {
  for (const id of ['footprint-l', 'connected']) for (const s of [32, 64] as const) {
    const b = preset(id), strips = [{ place: 'floor', high: 3 }, { place: 'top', high: 2 }];
    if (b.kind === 'sections') b.sections.forEach((q: Loose) => (q.trims = strips)); else b.trims = strips;
    whole(atScale(b, s), /wall|front|back|left|right/, id + ' 1:' + s);
    assert.notEqual(measures(atScale(b, s)), measures(atScale(preset(id), s)), id);
  }
});
test('trim that does not fit is refused with what to change', () => {
  refuses(house({ trims: Array.from({ length: 9 }, () => ({ place: 'floor' })) }), /at most 8/);
  refuses(house({ trims: [{ place: 'nowhere' }] }), /list/);
  refuses(house({ trims: [{ ...PANEL, end: 200 }] }), /mm/);
});
test('a strip keeps clear of the railing of a balcony on its wall', () => {
  const b = preset('paddock-hospitality');
  for (const u of [b, ...(b.upper ?? [])]) u.trims = [{ place: 'floor', high: 4 }, { place: 'top', high: 3 }];
  built(b, (parts) => { for (const p of parts) if (/^rail|balcony/.test(p.id)) for (const q of parts) if (q !== p && /^(front|back|left|right)/.test(q.id)) { const both = p.solid.intersect(q.solid); assert.ok(both.volume() < 0.01, p.id + ' and ' + q.id); both.delete(); } });
});

// ---- Doors and windows ----
for (const s of SCALES) test('doors with a small window, handles and steps at 1:' + s, () => {
  for (const [handle] of HANDLES) for (const leaf of ['small', 'panels', 'planks', 'glazed', 'plain']) for (const frame of [true, false]) sound(atScale(house({ openings: [way('front', 63, { handle, leaf, frame, step: true, steps: 1 + (leaf.length % 3) }), way('back', 40, { handle, leaf, frame })] }), s), handle + ' ' + leaf + ' 1:' + s, /^(front|back|step|leaf)/);
});
test('a handle over the groove of a plank or over a pane does not start over air', () => {
  for (const id of ['harbour-cafe', 'toll-booth', 'scrutineering', 'ivy-cottage']) for (const handle of ['knob', 'bar']) {
    const b = preset(id);
    for (const o of b.openings) if (o.type === 'door' && o.leaf && o.leaf !== 'open' && !o.swing) o.handle = handle;
    built(b, (parts) => { for (const p of parts) if (/^(front|back|left|right)/.test(p.id)) assert.ok(overAir(p) < 0.6, id + ' ' + handle + ' ' + p.id + ' ' + overAir(p)); });
  }
});
for (const s of SCALES) test('two to five windows in one frame at 1:' + s, () => {
  for (const group of [2, 3, 4, 5]) for (const sash of ['none', 'sash', 'casement']) if (sash === 'none' || s < 60) sound(atScale(house({ openings: [win('front', 63, { width: 70, group, across: 1, up: 1, sash }), win('back', 63, { width: 70, group, across: 1, up: 2, sash, frame: true })] }), s), group + ' ' + sash + ' 1:' + s, /^(front|back|frame|sash)/);
});
test('windows in one frame that cannot be are refused', () => {
  const one = (more: object) => house({ openings: [win('front', 63, { width: 60, group: 3, ...more })] });
  refuses(one({ width: 12 }), /too narrow for 3 windows/);
  refuses(one({ shape: 'arch', height: 40, sill: 12 }), /square/);
  refuses(one({ shutters: true }), /shutters go beside a single window/);
  refuses(one({ group: 6 }), /1 to 5/);
  refuses(house({ openings: [way('front', 75, { handle: 'wheel' })] }), /choose a handle/);
});
test('windows in one frame go under an awning and over a counter: the raised layer stays off', () => {
  const b = preset('stall-kiosk'), o = b.openings[1];
  Object.assign(o, { group: 2, across: 2, up: 2, sash: 'none', frame: true });
  sound(b, 'kiosk', /^(frame|awning|counter)/);
});

// ---- Roofs ----
for (const s of SCALES) test('a coloured edge round every roof at 1:' + s, () => {
  for (const roof of ['flat', 'slope', 'gable', 'hip', 'gambrel', 'mansard', 'sawtooth']) for (const roofTexture of roof === 'flat' ? ['plain'] : ['tile', 'seam']) whole(atScale(house({ roof, roofTexture, pitch: 28, roofEdge: 'trim' }), s), /^roof/, roof + ' ' + roofTexture + ' 1:' + s);
});
test('the edge of a tiled roof stays one with the roof, and leaves no films in it', () => {
  for (const [id, s] of [['ivy-cottage', 24], ['coaching-inn', 24], ['village-pub', 43], ['city-shops-boarded', 43], ['turret-villa', 43]] as const) whole({ ...scaleBuilding(validateBuilding(preset(id)), s), roofEdge: 'trim' }, /^roof/, id);
  for (const id of ['footprint-l', 'connected']) whole({ ...preset(id), roofEdge: 'red' }, /roof/, id);
});
for (const s of SCALES) for (const stepRoof of ['flat', 'slope']) test('a roof on every step, ' + stepRoof + ', at 1:' + s, () => {
  const tower = house({ stepRoof, roofEdge: 'trim', upper: [{ width: 92, depth: 70, x: 17, y: 15, height: 60, openings: [win('front', 46, { sill: 26 })] }, { width: 58, depth: 50, x: 17, y: 0, height: 60, openings: [] }] });
  sound(atScale(tower, s), stepRoof, /^(steproof|floor)/, (parts) => assert.ok(parts.filter((p) => /^steproof/.test(p.id)).length >= 7, 'four on the first step, three on the second'));
});
test('a step roof over a window is refused, and its settings are kept only while there is one', () => {
  refuses(two({ stepRoof: 'slope', stepPitch: 45 }, { width: 86, depth: 60, x: 20, y: 30, openings: [win('front', 43, { sill: 6 })] }), /is where .* would lie: move it/);
  refuses(two({ stepRoof: 'dome' }), /list/);
  refuses(two({ stepRoof: 'slope', stepPitch: 70 }), /between 8° and 50°/);
  const plain = JSON.stringify(validateBuilding(two()));
  assert.equal(JSON.stringify(validateBuilding(two({ roofEdge: 'none', stepRoof: 'none', stepOver: 5, stepPitch: 25, trims: [] }))), plain);
  assert.equal((scaleBuilding(validateBuilding(two({ stepRoof: 'slope', stepPitch: 30 }, { depth: 60, openings: [] })), 64) as Loose).stepPitch, 30, 'a pitch is no length');
});

// ---- Grandstands ----
/** Its sections bridge the tops of the pockets for their tabs, 8 mm long, as they always did; the braces of the posts of a curved stand as before; the blocks of a bench the gap between two boards, under 1.5 mm. */
const stand = (b: object, label: string) => built(b, (parts) => {
  for (const p of parts) { const n = p.solid.decompose(); assert.equal(n.length, 1, label + ' ' + p.id); n.forEach((q) => q.delete()); assert.ok(fitsPlate(printSize(p), { width: 200, depth: 200, margin: 5 }), label + ' ' + p.id); if (!/^stand-|^canopy|^bench/.test(p.id) && !(/^post/.test(p.id) && (b as Loose).trusses === 'none')) assert.ok(overAir(p) < 0.6, label + ' ' + p.id + ' ' + overAir(p)); }
  assert.deepEqual(kitFaults(parts).filter((q) => q.hits || (!(/^post/.test(q.id) && (b as Loose).trusses === 'none') && ((q.air && q.air.area > 3) || (q.thin && !/^stand-/.test(q.id))))), [], label);
  assert.deepEqual(parts.map((p) => p.id).sort(), buildingLayout(validateBuilding(b)).parts.map((p: { id: string }) => p.id).sort(), label);
});
const STAND = { kind: 'grandstand', length: 200, rows: 4, roof: 'canopy', roofHeight: 56 };
for (const s of SCALES) test('the details of a grandstand, straight and round a bend, at 1:' + s, () => {
  for (const curve of [undefined, { radius: 420, angle: 30, facing: 'in' }]) {
    const at = (more: object) => atScale({ ...STAND, ...(curve && { curve }), ...more }, s);
    for (const more of [{ trusses: 'open' }, { backWall: 'boards' }, { benchStyle: 'blocks' }, { canopyEdge: 'trim' }, { trusses: 'open', backWall: 'boards', benchStyle: 'blocks', canopyEdge: 'trim', aisles: 1 }]) stand(at(more), Object.keys(more).join() + (curve ? ' bent' : '') + ' 1:' + s);
  }
});
test('the lapped boards of a curved stand leave nothing loose where two sections meet', () => {
  whole({ kind: 'grandstand', length: 271.5, rows: 2, rowDepth: 14.88, rowRise: 6.7, frontHeight: 10.42, benchStyle: 'block', parapet: true, aisles: 0, backHeight: 18.98, roof: 'none', curve: { radius: 299.16, angle: 52, facing: 'in' }, sectionLength: 81.86, stairs: 'left', title: 'HILL STAND', backWall: 'boards', thickness: { wall: 2.23, post: 2.98, roof: 2.23, seat: 1.64 }, scale: 43 }, /^stand/, 'bent boards');
});

// ---- Link bridge ----
const BRIDGE = { type: 'linkbridge', wall: 'right', storey: '2', at: 50, width: 30, long: 90 };
const linked = (more: object = {}, b: object = {}) => two({ extras: [{ ...BRIDGE, ...more }], ...b });
for (const f of (EXTRA_FIELDS as Record<string, readonly { key: string; label: string; choices?: readonly (readonly [string, string])[] }[]>).linkbridge) {
  if (!f.choices || f.key === 'storey') continue;
  test('link bridge, ' + f.label + ': every choice', () => f.choices!.forEach(([id], i) => sound(atScale(linked({ [f.key]: id, text: i % 2 ? 'NORTH' : '', ...(f.key === 'wall' && (id === 'front' || id === 'back') && { at: 32 }) }, f.key === 'wall' ? { upper: [{ height: 64, openings: [] }] } : {}), SCALES[i % 4]), f.key + ' ' + id, /^extra-/)));
}
for (const s of SCALES) test('a long link bridge comes in pieces over trestles, its name in the middle, at 1:' + s, () => {
  sound(atScale(linked({ long: 300, far: 'legs', text: 'PADDOCK', top: 'gable' }), s), 'long 1:' + s, /^extra-/);
  sound(atScale(linked({ long: 170, far: 'legs', top: 'none' }), s), 'on legs 1:' + s, /^extra-/);
});
test('the legs of a link bridge stand inside the outline of the track planner; one between two buildings leaves the table free', () => {
  const feet = (b: object) => { const v = validateBuilding(b as never), [x, y] = shapeOf(v as never).centre; return baseParts(layoutBuilding({ name: 'Test', building: v }, { x, y, a: 0 }, 'b-1') as never); };
  assert.deepEqual(feet(linked()), feet(two()), 'nothing on the table');
  for (const more of [{ far: 'legs', long: 120 }, { far: 'wall', long: 300 }]) {
    const loops = feet(linked(more));
    built(linked(more), (parts) => {
      const legs = parts.filter((p) => /-legs/.test(p.id));
      assert.ok(legs.length);
      for (const p of legs) { const { min, max } = p.solid.boundingBox(); assert.ok(min[2] < 0.01, 'on the table'); assert.ok(loops.some((l) => { const X = l.map((q) => q[0]), Y = l.map((q) => q[1]); return Math.min(...X) <= min[0] + 0.05 && Math.max(...X) >= max[0] - 0.05 && Math.min(...Y) <= min[1] + 0.05 && Math.max(...Y) >= max[1] - 0.05; }), p.id); }
    });
  }
});
test('a link bridge that does not fit is refused with what to change', () => {
  refuses(house({ extras: [BRIDGE] }), /add a storey first/);
  refuses(linked({ storey: '3' }), /the building has 2/);
  refuses(linked({ at: 5 }), /past the end of the wall/);
  refuses(linked({ head: 36, high: 32 }), /roof too low over the railing: at least/);
  refuses(linked({ head: 40 }), /height under its roof at least/);
  refuses(linked({ head: 62 }), /reaches up into the roof/);
  refuses(linked({ width: 18 }), /in front of a window or a door/);
  refuses(linked({ text: 'A VERY LONG NAME FOR A SHORT BRIDGE', long: 30 }), /no room for/);
  refuses(linked({ board: 24 }, { openings: [win('right', 50, { height: 40, sill: 17 })] }), /floor across a window or a door: make/);
});
test('the Add button finds a door upstairs, on a storey that stands back too', () => {
  for (const y of [0, 20]) {
    const b = validateBuilding(two({}, { depth: 80, y, openings: [way('right', 40, { height: 42, width: 20, frame: false })] }) as never) as Loose;
    const fits = roomTries(b, 'linkbridge').find((e: Loose) => { try { validateBuilding({ ...structuredClone(b), extras: [e] } as never); return true; } catch { return false; } }) as Loose;
    assert.deepEqual([fits.wall, fits.at], ['right', 40 + y]);
  }
});

// ---- The rest of the app ----
test('the standard buildings in one colour print at every scale, and are listed with their colours', () => {
  assert.deepEqual(Object.keys(TRIM_COLOURS).sort(), [...TRIM_IDS].sort());
  for (const p of TRIM_PRESETS) for (const s of SCALES) built(atScale(p.building, s), (parts) => {
    // A hair at the seam of a split wall is known of any building, and a grandstand's pockets for its tabs.
    assert.deepEqual(kitFaults(parts).filter((q) => q.hits || (q.thin && q.thin.volume >= 6 && !/^stand-/.test(q.id)) || (q.air && q.air.area > 5)), [], p.id + ' 1:' + s);
    for (const q of parts) { const [x, y] = printSize(q), n = q.solid.decompose(); assert.equal(n.length, 1, q.name); n.forEach((m) => m.delete()); assert.ok(Math.max(x, y) <= 190.01, q.name + ' 1:' + s + ' fits the plate: ' + x + ' x ' + y); }
  });
});
test('the notes say how the new parts go together', () => {
  const says = (id: string, words: RegExp) => assert.match(kitNotes('One', validateBuilding(preset(id) as never) as KitBuilding, buildingLayout(validateBuilding(preset(id) as never)).parts, {}), words, id);
  says('trim-clubhouse', /Link bridge: glue its strip to the wall/);
  says('trim-clubhouse', /Glue the roofs on the steps/);
  says('trim-clubhouse', /coloured edge of the roof/);
  says('trim-race-office', /raised panels/);
  says('trim-grandstand', /Glue a roof truss from each post/);
  assert.deepEqual(trimPartNotes(validateBuilding(house())), []);
});
test('Surprise me gives a building the new looks now and then, and what it makes prints', () => {
  const found = new Set<string>();
  for (const id of ['race-control', 'trim-clubhouse', 'farmhouse', 'stand-covered', 'footprint-l']) for (let n = 1; n <= 40; n++) {
    const b = surprise({ building: preset(id), colours: {} }, n)!.building as Loose, all = [b, ...(b.upper ?? [])], text = JSON.stringify(b);
    if (all.some((q) => q.trims?.length)) found.add('strips');
    if (b.roofEdge) found.add('edge');
    if (b.stepRoof) found.add('steps');
    for (const w of ['"handle":"knob"', '"handle":"bar"', '"group":', '"benchStyle":"blocks"', '"backWall":"boards"', '"canopyEdge":"trim"']) if (text.includes(w)) found.add(w);
    if (n <= 2) whole(b, /./, id + ' ' + n);
  }
  assert.equal(found.size, 9, [...found].join());
});
test('made old, they still print', async () => {
  const { ageBuilding } = await import('../src/building-age.ts');
  for (const id of TRIM_IDS) for (const level of ['worn', 'ruined'] as const) { const b = preset(id); let made; try { made = ageBuilding(validateBuilding(b as never), {}, level as never, 3); } catch (e) { assert.fail(id + ' ' + level + ': ' + (e as Error).message); } whole(made.building, /./, id + ' ' + level); }
});
test('a link bridge keeps clear of the way up the outside', () => {
  for (const [access, says] of [['stairs', /runs into the staircase/], ['ladder', /runs into the ladder/], ['spiral', /runs into the spiral/], ['zigzag', /runs into the zigzag/], ['caged', /runs into the caged/]] as const) {
    const b = (at: number) => two({ depth: 170, access, accessWall: 'right', accessTo: '2', accessAt: at, extras: [{ ...BRIDGE, at: 130 }] }, { openings: [], depth: 170 });
    refuses(b(access === 'stairs' ? 40 : 128), says);
  }
});
test('a building made another size keeps the trim that fits, and names what does not', () => {
  for (const p of TRIM_PRESETS.filter((q) => canResize(q.building as never))) {
    const size = tableSize(p.building as never), count = (b: Loose) => [b, ...(b.upper ?? [])].reduce((n, s) => n + (s.trims?.length ?? 0), 0);
    for (const f of [0.8, 1.15]) {
      const { building, dropped } = resizeToTable(p.building as never, { width: Math.round(size.width * f), depth: Math.round(size.depth) });
      assert.equal(count(building) + dropped.filter((d) => /trim strip|raised panel/.test(d)).length, count(validateBuilding(p.building as never)), p.id + ' ' + f);
      if (f > 1) assert.deepEqual(dropped, [], p.id);
    }
  }
});
test('strips set on one wall follow it when the outline is drawn anew, a courtyard goes or a corner is cut', () => {
  const walls = (b: Loose) => (b.trims ?? []).map((t: Loose) => t.place + ' ' + t.wall).sort();
  const plain = asOutline(validateBuilding({ ...preset('footprint-l'), openings: [], upper: [] } as never) as never) as Loose, at = (n: number) => 'edge-' + n;
  assert.ok(editWalls(plain as never, 0).some((w) => w.id === at(3)), 'its walls are named so');
  const wall = editWalls(plain as never, 0).find((w) => w.id === at(3))!, L = wall.length;
  const b = validateBuilding({ ...plain, trims: [{ place: 'top', wall: at(3), high: 3 }, { place: 'panel', wall: at(3), start: L / 2 - 9, end: L / 2 + 9, from: 20, to: 38, high: 2 }, { place: 'floor', wall: 'all', high: 3 }] } as never) as Loose;
  const cut = chamferCorner(b as never, 0, 12) as Loose;
  assert.deepEqual(walls(cut), ['floor all', 'panel ' + at(4), 'top ' + at(4)]);
  const bay = addBay(b as never, at(3), 12) as Loose;
  assert.deepEqual(walls(bay), ['floor all', 'panel ' + at(5), ...[3, 4, 5, 6, 7].map((n) => 'top ' + at(n))]);
  const p = bay.trims.find((t: Loose) => t.place === 'panel'), m = editWalls(bay as never, 0).find((w) => w.id === at(5))!.length;
  assert.ok(Math.abs((p.start + p.end) / 2 - m / 2) < 0.1, 'still in the middle');
  sound(bay, 'bay', /edge|wall/);
});
test('half as deep, against a backdrop or in a row, a building keeps the trim of the walls it has left', () => {
  for (const p of TRIM_PRESETS.filter((q) => !(q.building as Loose).kind)) for (const side of ['back', 'left', 'right'] as const) {
    const { building } = cutToDepth(validateBuilding(p.building as never) as never, { side, deep: 60, back: 'open' }) as { building: Loose };
    assert.ok(building.trims?.length || building.roofEdge, p.id + ' ' + side);
    whole(building, /^(front|left|right|back|steproof|roof)/, p.id + ' ' + side);
  }
  const own = two({ trims: [{ place: 'top', wall: 'left', high: 3 }, { place: 'under', wall: 'all', high: 2 }, { place: 'floor', wall: 'all', high: 3 }] });
  assert.deepEqual((lowRelief(validateBuilding(own as never) as never).building as Loose).trims.map((t: Loose) => t.place), ['under', 'floor']);
});
test('strips on every wall stop at a neighbour, at every scale', () => {
  for (const s of SCALES) sound(atScale({ ...two({ trims: [{ place: 'top', high: 3 }, { place: 'floor', high: 3 }, { place: 'row', high: 2 }], roofEdge: 'trim', overhangRight: 0 }, { openings: [win('front', 63)], trims: [{ place: 'under', high: 2 }] }), joined: ['right'] }, s), 'joined 1:' + s, /^(front|back|left|right|roof)/);
});
test('the frames under a raised, curved stand with thin walls and a boarded back clear its tabs, at 1:32 and 1:64', () => {
  for (const [s, angle] of [[32, 45], [64, 30]] as const) {
    const b = atScale({ kind: 'grandstand', rows: 4, raised: 40, aisles: 1, backWall: 'boards', curve: { radius: 420, angle, facing: 'in' } }, s) as Loose;
    built({ ...b, thickness: { ...b.thickness, wall: 1.5 } }, (parts) => assert.deepEqual(kitFaults(parts).filter((q) => q.hits), [], '1:' + s));
  }
});
test('the lips of tiles leave no loose slips in the groove beside a coloured edge', () => {
  for (const s of SCALES) whole({ ...scaleBuilding(validateBuilding(preset('oval-timing-hut') as never), s), roofEdge: 'trim' }, /^roof/, 'tiles 1:' + s);
});
