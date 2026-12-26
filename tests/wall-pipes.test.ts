// Pipes and ducts on a wall: every part one body that prints without supports,
// fits the plate and runs into nothing, at every scale; they keep clear of
// windows, doors, gutters and columns or are refused with a place where they
// can go; and the planner knows where they stand.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { garageRects } from '../src/planner-buildings.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const EXTRA = /^extra/;
const pane = (wall: string, at: number, sill = 24) => ({ type: 'window', wall, at, width: 36, height: 40, sill, sash: 'industrial', ledge: true, lintel: true });
const HOUSE = { door: 'none', width: 220, depth: 210, height: 110, ...FLAT, wallTexture: 'plain', openings: [] };
const pipes = (more: object = {}, house: object = {}) => ({ ...HOUSE, ...house, extras: [{ type: 'pipes', wall: 'right', at: 100, ...more }] });
const sound = (b: object, label: string, look: (parts: KitPart[], all: KitPart[]) => void = () => {}) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const parts = all.filter((p) => EXTRA.test(p.id));
    assert.ok(parts.length >= 2, label);
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (EXTRA.test(p.id) && (p.thin || (p.air && p.air.area > 3)))), [], label);
    look(parts, all);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
const measure = (b: object) => { const parts = buildGarage(wasm, b, PLATE) as KitPart[]; const v = parts.filter((p) => EXTRA.test(p.id)).map((p) => p.id + ':' + p.solid.volume().toFixed(2) + ':' + p.solid.boundingBox().min.map((q) => q.toFixed(1))).join(); parts.forEach((p) => p.solid.delete()); return v; };


const ENDS = ['cowl', 'hood', 'wall', 'shut'];
test('round pipes up a wall, along it and both, with every end, at every scale', () => {
  for (const scale of [24, 32, 43, 64] as const)
    for (const [end, run] of [['cowl', 'up'], ['hood', 'up'], ['wall', 'both'], ['shut', 'along'], ...(scale === 32 ? [['hood', 'both'], ['cowl', 'along']] : [])]) {
      // Three swan necks need a wall that goes on above them, or the roof edge.
      const b = validateBuilding(pipes({ end, run, size: 8, count: '3', to: run === 'up' && (end === 'cowl' || end === 'hood') ? 'over' : 'roof', at: run === 'up' ? 100 : 30, height: 56, length: 110 }));
      sound(scale === 32 ? b : scaleBuilding(b, scale), [end, run, '1:' + scale].join(' '));
    }
});
test('a square duct up a wall, along it and both, with every end, at every scale', () => {
  for (const scale of [24, 32, 43, 64] as const)
    for (const end of ENDS) for (const run of ['up', 'along', 'both']) {
      const b = validateBuilding(pipes({ kind: 'duct', end, run, size: 18, to: 'roof', at: run === 'up' ? 100 : 30, height: 56, length: 110 }));
      sound(scale === 32 ? b : scaleBuilding(b, scale), ['duct', end, run, '1:' + scale].join(' '));
    }
});
test('against every wall, to the left and the right, past bricks, bands, gutters and steel columns', () => {
  const brick = { wallTexture: 'brick', plinth: 5, quoins: true, bands: true, upper: [{ height: 60, wallTexture: 'brick', openings: [] }] };
  for (const [wall, side] of [['front', 'left'], ['back', 'right'], ['left', 'left'], ['right', 'right']]) sound(pipes({ wall, side, run: 'both', at: side === 'left' ? 180 : 30, height: 60, length: 140, end: 'wall' }, wall === 'front' ? brick : {}), wall + ' to the ' + side);
  sound(pipes({ to: 'over', count: '4', end: 'hood' }, brick), 'over a brick wall of two storeys');
  sound(pipes({ to: 'roof', end: 'wall' }, { roof: 'gable', gutters: true }), 'under a gutter');
  for (const run of ['up', 'along']) sound(pipes({ run, at: run === 'up' ? 100 : 20, height: 56, length: 170, end: 'wall', to: 'roof' }, { roof: 'gable', gutters: false, steel: { spacing: 50, outside: ['left', 'right'] } }), 'past steel columns, ' + run, (_, all) => assert.ok(all.filter((p) => /-column-/.test(p.id) && p.solid.boundingBox().max[0] > 220.5).length >= 4, 'the columns stay'));
  sound(pipes({ low: 40, to: 'over' }, { standType: 'legs', standHeight: 40, baseHeight: 6 }), 'up from the wall of a building on a stand');
  sound(pipes({ to: 'over', count: '1', size: 24 }, { height: 160, upper: [{ height: 90, openings: [] }] }), 'in lengths', (parts) => assert.ok(parts.filter((p) => /-up-1-/.test(p.id)).length >= 2));
});
test('the sizes and the numbers they can have', () => {
  // A short piece beside its flange on the wall needs no bracket.
  sound(pipes({ low: 45, count: '1', run: 'both', at: 60, height: 77, length: 60, end: 'wall' }), 'a short way up');
  for (const more of [{ count: '1', size: 3 }, { count: '1', size: 34 }, { count: '4', size: 14 }, { count: '4', size: 3 }, { kind: 'duct', size: 34 }, { kind: 'duct', size: 6 }, { kind: 'duct', size: 4, end: 'shut', to: 'height', height: 80 }, { valve: 'none' }, { paint: 'rust' }, { paint: 'iron', to: 'height', height: 70, end: 'shut' }]) sound(pipes({ to: 'over', ...more }), JSON.stringify(more));
});
test('no part stands before a window or a door', () => {
  const b = validateBuilding(pipes({ run: 'both', at: 20, height: 98, length: 170, end: 'wall' }, { openings: [pane('right', 75), pane('right', 155), { type: 'door', wall: 'right', at: 115, width: 20, height: 54 }] }));
  sound(b, 'over the windows', (parts) => {
    for (const [x0, x1, z0, z1] of [[57, 93, 34, 74], [137, 173, 34, 74], [105, 125, 10, 64]]) { const room = wasm.Manifold.cube([60, x1 - x0, z1 - z0]).translate([221, x0, z0]); for (const p of parts) { const both = p.solid.intersect(room); assert.ok(both.isEmpty(), p.name); both.delete(); } room.delete(); }
  });
});
test('the layout lists the parts that are built, and the planner keeps their place on the table free', () => {
  for (const more of [{}, { run: 'both', at: 30, height: 60, length: 100, end: 'hood' }, { wall: 'left', to: 'over', end: 'hood', count: '4' }, { kind: 'duct', size: 24, end: 'hood', to: 'roof', wall: 'back' }]) {
    const b = validateBuilding(pipes(more)) as Building, ids = buildingLayout(b).parts.map((p: { id: string }) => p.id).filter((id: string) => EXTRA.test(id));
    sound(b, JSON.stringify(more), (parts) => {
      assert.deepEqual(parts.map((p) => p.id), ids);
      assert.equal(new Set(parts.map((p) => p.name)).size, parts.length, 'each part has a name of its own');
      const [x0, y0, x1, y1] = garageRects(b).at(-1)!;
      for (const p of parts) { const { min, max } = p.solid.boundingBox(); assert.ok(min[0] > x0 - 0.01 && min[1] > y0 - 0.01 && max[0] < x1 + 0.01 && max[1] < y1 + 0.01, p.name + ' stands within ' + [x0, y0, x1, y1] + ': ' + min + ' / ' + max); }
    });
  }
  // High on the wall they take no room on the table.
  assert.equal(garageRects(validateBuilding(pipes({ run: 'along', at: 30, length: 120 })) as Building).length, garageRects(validateBuilding(HOUSE) as Building).length);
  validateBuilding(pipes({ run: 'along', at: 30, length: 120, height: 70 }, { standType: 'legs', standHeight: 30 }));
  assert.equal(garageRects(validateBuilding(pipes({ low: 50 })) as Building).length, garageRects(validateBuilding(HOUSE) as Building).length);
});
test('each setting changes them', () => {
  const plain = measure(pipes());
  for (const more of [{ at: 101 }, { wall: 'left' }, { kind: 'duct' }, { count: '3' }, { size: 10 }, { run: 'both', at: 30 }, { low: 40 }, { to: 'roof' }, { to: 'height', height: 70 }, { end: 'wall' }, { valve: 'none' }]) assert.notEqual(measure(pipes(more)), plain, JSON.stringify(more));
  const along = { run: 'along', at: 60, length: 100 };
  assert.notEqual(measure(pipes({ ...along, length: 90 })), measure(pipes(along)));
  assert.notEqual(measure(pipes({ ...along, at: 110, length: 70, side: 'left' })), measure(pipes({ ...along, at: 110, length: 70 })));
});
test('pipes that cannot be are refused, with the reason', () => {
  const no = (more: object, why: RegExp, house: object = {}) => assert.throws(() => validateBuilding(pipes(more, house)), why);
  no({ count: '7' }, /choose side by side from the list/);
  no({ size: 60 }, /thickness: 3 to 34/);
  no({ colour: 'red' }, /unknown setting/);
  no({ at: 150 }, /across a window or a door: start them at \d+ mm from the left end/, { openings: [pane('right', 150)] });
  no({ run: 'along', at: 20, length: 150, height: 50 }, /across a window or a door: make them shorter, or change their height/, { openings: [pane('right', 100)] });
  no({ at: 2 }, /past the end of the wall: start them at/);
  no({}, /go through the gutter/, { roof: 'gable', gutters: true });
  no({ run: 'along', at: 20, height: 105 }, /reach the roof: at most/);
  no({ run: 'along', at: 20, height: 12 }, /too low along the wall/);
  no({ low: 8 }, /begin at 0, on the table, or at \d+ mm or more/);
  no({ run: 'both', at: 30, height: 30 }, /no room to go up/);
  no({}, /not beside a building on a stand/, { standType: 'legs', standHeight: 60 });
  no({ to: 'over' }, /stand flush/, { upper: [{ height: 60, width: 160, x: 20, openings: [] }] });
});
