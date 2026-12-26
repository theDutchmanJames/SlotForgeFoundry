// Outside steelwork: steel stairs, fire escapes and caged ladders up a wall,
// the pipe bridge over the track and the overhead crane. Every part one body
// that prints without supports, fits the plate and runs into nothing, at every
// scale; what cannot be is refused; and stairs end level with the floor they
// lead to.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { STEEL_COLOURS, STEEL_PRESETS } from '../src/building-presets-steel.ts';
import { FRAME_MATERIALS, partColours } from '../src/building-colours.ts';
import { presetColours } from '../src/building-presets.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { buildGarage, buildingLayout, storeyStack, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { RAILING_STYLES } from '../src/geometry/railing-panel.ts';
import { garageRects } from '../src/planner-buildings.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const SCALES = [24, 32, 43, 64] as const;
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const door = (wall: string, at: number) => ({ type: 'door', wall, at, width: 24, height: 54, frame: true });
/** Three storeys, a door upstairs in the back wall and one in the right wall. */
const HOUSE = { door: 'none', width: 260, depth: 180, height: 80, ...FLAT, wallTexture: 'plain', openings: [], upper: [{ height: 70, openings: [door('back', 200), door('right', 150)] }, { height: 60, openings: [] }] };
const stairs = (more: object, house: object = HOUSE) => ({ ...house, extras: [{ type: 'steelstair', at: 200, ...more }] });
/** Builds it, holds the parts it is about to the printer, and gives them to `look`. */
const sound = (b: object, label: string, only = /./, look: (parts: KitPart[]) => void = () => {}) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const parts = all.filter((p) => only.test(p.id));
    assert.ok(parts.length >= 3, label);
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (only.test(p.id) && (p.thin || (p.air && p.air.area > 3)))), [], label);
    look(parts);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
const EXTRA = /^extra/;
const volumeOf = (b: object, only = /./) => { const parts = buildGarage(wasm, b, PLATE) as KitPart[]; const v = parts.filter((p) => only.test(p.id)).map((p) => p.id + ':' + p.solid.volume().toFixed(2) + ':' + p.solid.boundingBox().min.map((q) => q.toFixed(1))).join(); parts.forEach((p) => p.solid.delete()); return v; };

test('every kind of steel stairs, at every scale', () => {
  for (const scale of SCALES)
    for (const [label, more] of Object.entries({
      'fire escape to storey 2': {}, 'fire escape to storey 3, chequer plate': { to: '3', steps: 'chequer', railing: 'glass' }, 'stair tower to the roof': { shape: 'tower', to: 'roof', from: 'right', at: 60, railing: 'mesh' },
      'straight flight': { shape: 'straight', at: 220 }, 'ladder to the roof': { shape: 'ladder', to: 'roof', at: 60 }, 'ladder to a door': { shape: 'ladder' }, 'its own height': { to: 'height', height: 60 },
    })) {
      const b = validateBuilding(stairs(more));
      sound(scale === 32 ? b : scaleBuilding(b, scale), label + ' 1:' + scale, EXTRA);
    }
});
test('steel stairs against every wall, coming up from both ends, clear of bricks, bands and stones', () => {
  const brick = { ...HOUSE, wallTexture: 'brick', plinth: 5, bands: true, quoins: true, upper: HOUSE.upper.map((u) => ({ ...u, wallTexture: 'brick' })) };
  for (const wall of ['front', 'back', 'left', 'right'])
    for (const from of ['left', 'right']) sound(stairs({ wall, from, to: '3', at: wall === 'front' || wall === 'back' ? (from === 'left' ? 200 : 60) : from === 'left' ? 150 : 30 }, wall === 'front' ? brick : HOUSE), wall + ' from the ' + from, EXTRA);
});
test('every railing prints on the stairs', () => {
  for (const [railing] of RAILING_STYLES) for (const scale of [32, 64] as const) { const b = validateBuilding(stairs({ railing })); sound(scale === 32 ? b : scaleBuilding(b, scale), railing + ' 1:' + scale, EXTRA); }
});
test('the top landing is level with the floor or the roof it leads to, and so is the step of a ladder', () => {
  for (const shape of ['zigzag', 'tower', 'straight'])
    for (const to of shape === 'straight' ? ['2'] : ['2', '3', 'roof']) {
      const b = validateBuilding(stairs({ shape, to })) as Building, levels = storeyStack(b);
      sound(b, shape + ' to ' + to, EXTRA, (parts) => {
        const tops = parts.filter((p) => /-landing-\d+$/.test(p.id)).map((p) => p.solid.boundingBox().max[2]), want = to === 'roof' ? levels.at(-1)!.eave + 3 : levels[Number(to) - 1].floor;
        assert.ok(Math.abs(Math.max(...tops) - want) < 1e-3, shape + ' to ' + to + ': ' + Math.max(...tops) + ', not ' + want);
        // A fire escape has a landing at every floor on its way.
        for (const l of levels.slice(1)) if (l.floor <= want + 0.01) assert.ok(tops.some((z) => Math.abs(z - l.floor) < 1e-3), shape + ' passes the floor at ' + l.floor);
        // The first flight stands on the table, the last ends at the top.
        const flights = parts.filter((p) => /-flight-\d+$/.test(p.id)).map((p) => p.solid.boundingBox());
        assert.ok(Math.abs(Math.min(...flights.map((q) => q.min[2]))) < 1e-3);
        assert.ok(Math.max(...flights.map((q) => q.max[2])) > want - 8);
      });
    }
  const b = validateBuilding(stairs({ shape: 'ladder' })) as Building;
  sound(b, 'ladder', EXTRA, (parts) => {
    const step = parts.find((p) => /step to the door/.test(p.name))!;
    assert.ok(Math.abs(step.solid.boundingBox().max[2] - storeyStack(b)[1].floor) < 1e-3);
  });
});
test('the layout lists the parts that are built, and the planner keeps their place on the table free', () => {
  for (const more of [{}, { shape: 'tower', to: 'roof' }, { shape: 'ladder', to: 'roof' }, { shape: 'straight' }]) {
    const b = validateBuilding(stairs(more)) as Building, ids = buildingLayout(b).parts.map((p: { id: string }) => p.id).filter((id: string) => EXTRA.test(id));
    sound(b, 'layout', EXTRA, (parts) => {
      assert.deepEqual(parts.map((p) => p.id), ids);
      assert.equal(new Set(parts.map((p) => p.name)).size, parts.length, 'each part has a name of its own');
      const [x0, y0, x1, y1] = garageRects(b).at(-1)!;
      for (const p of parts) { const { min, max } = p.solid.boundingBox(); assert.ok(min[0] > x0 - 0.01 && min[1] > y0 - 0.01 && max[0] < x1 + 0.01 && max[1] < y1 + 0.01, p.name + ' stands within ' + [x0, y0, x1, y1]); }
    });
  }
});
test('each setting of the stairs changes them', () => {
  const plain = volumeOf(stairs({}), EXTRA);
  for (const more of [{ wall: 'front' }, { shape: 'straight' }, { shape: 'ladder' }, { to: '3' }, { to: 'height', height: 70 }, { from: 'right', at: 60 }, { steps: 'chequer' }, { railing: 'mesh' }, { at: 190 }, { width: 24 }]) assert.notEqual(volumeOf(stairs(more), EXTRA), plain, JSON.stringify(more));
  // To one storey a fire escape turns half way too; higher up a tower has more landings.
  assert.notEqual(volumeOf(stairs({ to: '3', shape: 'tower' }), EXTRA), volumeOf(stairs({ to: '3' }), EXTRA));
});
test('stairs that cannot be are refused, with the reason', () => {
  const no = (more: object, why: RegExp, house: object = HOUSE) => assert.throws(() => validateBuilding(stairs(more, house)), why);
  no({ shape: 'spiral' }, /choose kind from the list/);
  no({ width: 5 }, /width: 10 to 40/);
  no({ colour: 'red' }, /unknown setting/);
  no({ to: '4' }, /goes up to storey 4: the building has 3/);
  no({ to: 'height', height: 400 }, /climb past the top/);
  no({ at: 250 }, /past the end of the wall/);
  no({ to: '3', wall: 'right', at: 60 }, /that takes .* mm of wall, and there is 110/, { ...HOUSE, depth: 110, upper: [{ height: 70, openings: [] }, { height: 60, openings: [] }] });
  no({ to: 'roof' }, /ends on a flat roof/, { ...HOUSE, roof: 'gable', pitch: 30 });
  no({}, /not beside a building on a stand/, { ...HOUSE, standType: 'legs', standHeight: 60 });
  no({ to: '3' }, /stand flush/, { ...HOUSE, depth: 200, upper: [{ height: 70, depth: 150, y: 0, openings: [] }, { height: 60, openings: [] }] });
  no({ at: 200 }, /room for the brackets/, { ...HOUSE, openings: [{ type: 'window', wall: 'back', at: 133, width: 60, height: 60, sill: 8 }] });
});

const KITS: Record<string, object> = {
  'pipe bridge': { kind: 'pipebridge' },
  'one pipe on I-beams': { kind: 'pipebridge', pipes: 1, girders: 'beam', trestles: 'beam', ends: 'shut', walkway: false, bore: 26, wear: 60 },
  crane: { kind: 'overheadcrane' },
  'long crane on lattice columns': { kind: 'overheadcrane', columns: 'zigzag', wear: 60, length: 400, span: 240, height: 140, along: 0, across: 100, lowered: 100 },
};
test('the pipe bridge and the overhead crane, at every scale', () => {
  for (const scale of SCALES) for (const [label, b] of Object.entries(KITS)) sound(scale === 32 ? b : scaleBuilding(validateBuilding(b), scale), label + ' 1:' + scale);
});
test('the smallest and the largest of them, and every trestle and column', () => {
  sound({ kind: 'overheadcrane', height: 40, span: 60, length: 90 }, 'smallest crane');
  sound(scaleBuilding(validateBuilding({ kind: 'overheadcrane', height: 180, span: 280, length: 400 }), 24), 'highest crane at 1:24');
  sound(scaleBuilding(validateBuilding({ kind: 'pipebridge', pipes: 5, bore: 20, clearance: 135, span: 290 }), 24), 'highest pipe bridge at 1:24');
  sound(scaleBuilding(validateBuilding({ kind: 'pipebridge', pipes: 6, bore: 6, clearance: 50, span: 80 }), 64), 'smallest pipe bridge at 1:64');
  for (const style of ['classic', 'single', 'k', 'diamond', 'arch']) { sound({ kind: 'pipebridge', trestles: style, span: 80, walkway: false, ends: 'shut' }, 'trestle ' + style); sound({ kind: 'overheadcrane', columns: style, length: 120 }, 'column ' + style); }
});
test('the road under a pipe bridge is clear, as wide and as high as set', () => {
  const span = 210, clearance = 100;
  sound({ kind: 'pipebridge', span, clearance }, 'clear road', /./, (parts) => {
    const room = wasm.Manifold.cube([span - 0.02, 1000, clearance]).translate([0.01, -500, 0]);
    for (const p of parts) { const both = p.solid.intersect(room); assert.ok(both.volume() < 0.01, p.name + ' stands in the road'); both.delete(); }
    room.delete();
  });
});
test('each setting of the kits changes them, and bad ones are refused', () => {
  const pipes = volumeOf({ kind: 'pipebridge' }), crane = volumeOf({ kind: 'overheadcrane' });
  for (const more of [{ span: 200 }, { clearance: 80 }, { pipes: 2 }, { bore: 14 }, { trestles: 'k' }, { girders: 'beam' }, { ends: 'shut' }, { walkway: false }, { wear: 50 }]) assert.notEqual(volumeOf({ kind: 'pipebridge', ...more }), pipes, JSON.stringify(more));
  for (const more of [{ length: 300 }, { span: 170 }, { height: 80 }, { columns: 'cross' }, { along: 10 }, { across: 90 }, { lowered: 10 }, { cab: false }, { text: '5 T' }, { wear: 50 }]) assert.notEqual(volumeOf({ kind: 'overheadcrane', ...more }), crane, JSON.stringify(more));
  const no = (b: object, why: RegExp) => assert.throws(() => validateBuilding(b), why);
  no({ kind: 'pipebridge', pipes: 7 }, /1 to 6/);
  no({ kind: 'pipebridge', pipes: 1.5 }, /1 to 6/);
  no({ kind: 'pipebridge', span: 20 }, /80 to 290 mm/);
  no({ kind: 'pipebridge', trestles: 'wood' }, /choose trestles/);
  no({ kind: 'pipebridge', pipes: 6, bore: 32 }, /wider than the plate/);
  no({ kind: 'overheadcrane', along: 120 }, /0 to 100/);
  no({ kind: 'overheadcrane', jib: true }, /unknown setting/);
  // Places in per cent and the number of pipes stay as they are at another scale.
  assert.equal((scaleBuilding(validateBuilding({ kind: 'overheadcrane', along: 30 }), 64) as unknown as { along: number }).along, 30);
  assert.equal((scaleBuilding(validateBuilding({ kind: 'pipebridge', pipes: 4 }), 64) as unknown as { pipes: number }).pipes, 4);
});
test('the bridge and the trolley stand where they are set', () => {
  const middle = (b: object, id: string, axis: number) => { const parts = buildGarage(wasm, { kind: 'overheadcrane', ...b }, PLATE) as KitPart[], { min, max } = parts.find((p) => p.id === id)!.solid.boundingBox(); parts.forEach((p) => p.solid.delete()); return (min[axis] + max[axis]) / 2; };
  assert.ok(middle({ along: 0 }, 'trolley', 0) < 60 && middle({ along: 100 }, 'trolley', 0) > 170);
  assert.ok(middle({ across: 0 }, 'trolley', 1) < 30 && middle({ across: 100 }, 'trolley', 1) > 120);
  assert.ok(middle({ lowered: 100 }, 'hook', 2) < middle({ lowered: 0 }, 'hook', 2) - 15);
});
test('steel shows in steel colours, whatever the building is painted', () => {
  const steels = Object.values(FRAME_MATERIALS).map((m) => m.face);
  for (const p of STEEL_PRESETS) {
    assert.ok(STEEL_COLOURS[p.id], p.id + ' has colours');
    const parts = buildGarage(wasm, p.building, PLATE) as KitPart[];
    const painted = parts.map((q) => ({ id: q.id, name: q.name, role: q.role, joints: jointMarks(q.solid.getMesh()) }));
    const shown = partColours(presetColours(p.id), painted as never);
    for (const q of painted) if (q.role === 'frame' && (!p.building.kind ? /^extra-\d+-(rail|flight|post|end|shut|brack|ladder|tie)/.test(q.id) : true)) assert.ok(steels.includes(shown.get(q.id)!.face), p.id + ', ' + q.name);
    parts.forEach((q) => q.solid.delete());
  }
});
test('the standard buildings of steel and works are sound', () => {
  for (const p of STEEL_PRESETS) sound(p.building, p.id, 'extras' in p.building ? EXTRA : 'steel' in p.building ? /^steel/ : /./);
});
test('a fire escape builds at every scale, its brackets clear of the bands round the floors', () => {
  const b = validateBuilding(STEEL_PRESETS.find((p) => p.id === 'works-fire-escape')!.building) as Building;
  for (const scale of [24, 64] as const) sound(scaleBuilding(b, scale), 'works-fire-escape 1:' + scale, EXTRA);
});
