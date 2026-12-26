// Loading docks against a wall: every part one body that prints without
// supports, fits the plate and runs into nothing, at every scale, on walls of
// every kind; what cannot be is refused; and the planner knows where it stands.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { DOCK_IDS, DOCK_PRESETS } from '../src/building-presets-docks.ts';
import { FRAME_MATERIALS, partColours } from '../src/building-colours.ts';
import { presetColours } from '../src/building-presets.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { buildGarage, buildingLayout, storeyStack, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { DOCK_FIELDS } from '../src/geometry/loading-dock.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { RAILING_STYLES } from '../src/geometry/railing-panel.ts';
import { garageRects } from '../src/planner-buildings.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const EXTRA = /^extra/;
const door = (wall: string, at: number) => ({ type: 'door', wall, at, width: 34, height: 52, leaf: 'planks', lintel: true });
const HOUSE = { door: 'none', width: 230, depth: 160, height: 92, baseHeight: 16, ...FLAT, wallTexture: 'plain', openings: [door('front', 70), door('front', 150)] };
const dock = (more: object = {}, house: object = {}) => ({ ...HOUSE, ...house, extras: [{ type: 'dock', at: 110, length: 170, ...more }] });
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

test('every kind of loading dock, at every scale', () => {
  for (const scale of [24, 32, 43, 64] as const)
    for (const [label, more] of Object.entries({
      plain: {}, 'sloping canopy on brackets, a ramp': { length: 130, canopy: 'slope', right: 'ramp', railing: 'mesh', edge: 'yellow', bumpers: 'even', text: 'STORES' },
      'flat canopy on posts, railing along the front': { canopy: 'flat', held: 'posts', surface: 'chequer', front: 'brick', edge: 'rubber', rails: 'front', railing: 'glass' },
      'boards, no edge': { canopy: 'flat', surface: 'decking', front: 'boards', edge: 'none', railing: 'none', left: 'none' }, 'low, on its own': { wall: 'back', level: 'own', height: 9, front: 'block', surface: 'oldconcrete' },
    })) {
      const b = validateBuilding(dock(more));
      sound(scale === 32 ? b : scaleBuilding(b, scale), label + ' 1:' + scale);
    }
});
test('a dock on walls that are not plain: bricks, a plinth, bands, corner stones, gutters, steel columns outside', () => {
  sound(dock({ canopy: 'slope', held: 'brackets' }, { wallTexture: 'brick', plinth: 5, quoins: true, upper: [{ height: 60, wallTexture: 'brick', openings: [] }], bands: true }), 'bricks and stones');
  sound(dock({ canopy: 'flat', held: 'posts', headroom: 58 }, { roof: 'gable', pitch: 20, gutters: true, depth: 150, openings: [{ ...door('left', 70) }], extras: [] }), 'gutters beside');
  sound(dock({ wall: 'left', at: 80, length: 130, canopy: 'slope' }, { roof: 'gable', pitch: 20, gutters: true, height: 100, openings: [door('left', 80)] }), 'under a gutter with its downpipes');
  for (const held of ['posts', 'brackets'])
    sound(dock({ wall: 'left', at: 85, length: 150, depth: 40, canopy: 'slope', held }, { depth: 170, steel: { spacing: 50, outside: ['left', 'right'] }, openings: [] }), 'columns behind ' + held, (_, all) => {
      // Its columns stay, standing on the platform and ending under the canopy.
      const columns = all.filter((p) => /-column-/.test(p.id) && p.solid.boundingBox().min[0] < -0.5);
      assert.ok(columns.length >= 3, 'columns: ' + columns.length);
      assert.ok(columns.some((p) => p.solid.boundingBox().min[2] >= 16), 'one stands on the platform');
    });
});
test('its top is level with the floor inside, against every wall, in pieces where it is long', () => {
  for (const wall of ['front', 'back', 'left', 'right']) {
    const b = validateBuilding(dock({ wall, at: 80, length: 120 }, { openings: [door(wall, 80)] })) as Building;
    sound(b, wall, (parts) => {
      // Chequer plate stands proud of it.
      const top = parts.find((p) => /-platform/.test(p.id))!.solid.boundingBox().max[2];
      assert.ok(Math.abs(top - storeyStack(b)[0].floor) < 1.2, wall + ': ' + top);
    });
  }
  sound(dock({ at: 150, length: 290, canopy: 'flat', held: 'posts', bumpers: 'even' }, { width: 300 }), 'long', (parts) => assert.ok(parts.filter((p) => /-platform-/.test(p.id)).length === 2));
});
test('the layout lists the parts that are built, and the planner keeps their place on the table free', () => {
  for (const more of [{}, { right: 'ramp', canopy: 'slope', text: 'GOODS' }, { wall: 'back', canopy: 'flat', held: 'posts' }, { wall: 'left', at: 80, length: 100, right: 'steps' }]) {
    const b = validateBuilding(dock(more)) as Building, ids = buildingLayout(b).parts.map((p: { id: string }) => p.id).filter((id: string) => EXTRA.test(id));
    sound(b, JSON.stringify(more), (parts) => {
      assert.deepEqual(parts.map((p) => p.id), ids);
      assert.equal(new Set(parts.map((p) => p.name)).size, parts.length, 'each part has a name of its own');
      const [x0, y0, x1, y1] = garageRects(b).at(-1)!;
      for (const p of parts) { const { min, max } = p.solid.boundingBox(); assert.ok(min[0] > x0 - 0.01 && min[1] > y0 - 0.01 && max[0] < x1 + 0.01 && max[1] < y1 + 0.01, p.name + ' stands within ' + [x0, y0, x1, y1] + ': ' + min + ' / ' + max); }
    });
  }
});
test('each setting and every railing changes the dock', () => {
  const base = { canopy: 'flat', headroom: 62, text: 'A', length: 140 }, plain = measure(dock(base));
  for (const more of [{ at: 112 }, { length: 150 }, { depth: 40 }, { wall: 'back' }, { surface: 'plain' }, { front: 'brick' }, { edge: 'rubber' }, { edge: 'none' }, { bumpers: 'none' }, { left: 'ramp' }, { right: 'steps' }, { railing: 'none' }, { rails: 'front' }, { canopy: 'none' }, { canopy: 'slope' }, { held: 'posts' }, { headroom: 66 }, { text: 'B' }]) assert.notEqual(measure(dock({ ...base, ...more })), plain, JSON.stringify(more));
  for (const [railing] of RAILING_STYLES) sound(dock({ railing, rails: 'front', length: 120 }), railing);
  // Each choice is one that can be made.
  for (const f of DOCK_FIELDS) if ('choices' in f && !['wall', 'railing', 'level'].includes(f.key)) for (const [v] of f.choices) validateBuilding(dock({ ...base, [f.key]: v }));
});
// Joints between bricks grow in area with the platform; how far one reaches over air is what counts.
test('the joints of a long, high front reach no more than 0.45 mm over air', () => {
  for (const scale of [24, 32, 43, 64] as const) for (const front of ['brick', 'block', 'boards']) {
    const b = scaleBuilding(validateBuilding({ door: 'none', width: 300, depth: 150, height: 90, overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0, openings: [], extras: [{ type: 'dock', wall: 'front', at: 150, length: 280, level: 'own', height: 40, front, edge: 'none', bumpers: 'none', left: 'none', right: 'none', railing: 'none' }] }), scale);
    const parts = buildGarage(wasm, b, PLATE) as KitPart[], platforms = parts.filter((p) => /platform/.test(p.id));
    assert.ok(platforms.length);
    for (const p of platforms) {
      const m = p.solid.getMesh(), low = p.solid.boundingBox().min[2];
      for (let i = 0; i < m.triVerts.length; i += 3) {
        const v = [0, 1, 2].map((j) => Array.from(m.vertProperties.subarray(m.triVerts[i + j] * m.numProp, m.triVerts[i + j] * m.numProp + 3)));
        const [a, c] = [v[1], v[2]].map((q) => q.map((x, j) => x - v[0][j])), n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], len = Math.hypot(...n);
        if (len < 1e-9 || n[2] / len > -0.71 || Math.min(...v.map((q) => q[2])) < low + 0.05) continue;
        const wide = [0, 1].map((j) => Math.max(...v.map((q) => q[j])) - Math.min(...v.map((q) => q[j])));
        assert.ok(Math.min(...wide) <= 0.45, front + ' 1:' + scale + ' ' + p.name + ' reaches ' + Math.min(...wide).toFixed(2));
      }
    }
    for (const p of parts) p.solid.delete();
  }
});

test('a dock that cannot be is refused, with the reason', () => {
  const no = (more: object, why: RegExp, house: object = {}) => assert.throws(() => validateBuilding(dock(more, house)), why);
  no({ surface: 'grass' }, /choose surface from the list/);
  no({ length: 5 }, /length: 24 to 900/);
  no({ colour: 'red' }, /unknown setting/);
  no({ length: 260 }, /at most 230 mm long here/);
  no({ at: 20 }, /its middle at 85 to 145 mm/);
  no({}, /raise the base of the building to at least 4 mm/, { baseHeight: 2 });
  no({ level: 'own', height: 24 }, /higher than the floor inside and would cover the foot of a door/);
  no({ level: 'own', height: 40 }, /cover the foot of a window/, { openings: [{ type: 'window', wall: 'front', at: 110, width: 40, height: 40, sill: 10 }] });
  no({}, /where a door has a step/, { openings: [{ ...door('front', 110), step: true }] });
  no({ canopy: 'flat', headroom: 100 }, /canopy too high for this wall: at most/);
  no({ canopy: 'flat', headroom: 40 }, /canopy across a window or a door: put it at least \d+ mm/);
  no({}, /not beside a building on a stand/, { standType: 'legs', standHeight: 60 });
  no({ canopy: 'flat', wall: 'front' }, /stand flush/, { height: 60, openings: [], upper: [{ height: 60, depth: 120, y: 30, openings: [] }] });
});
test('the standard buildings with a dock keep the colours of its parts', () => {
  assert.equal(DOCK_IDS.length, DOCK_PRESETS.length);
  const p = DOCK_PRESETS.find((q) => q.id === 'cold-store')!, parts = buildGarage(wasm, p.building, PLATE) as KitPart[];
  try {
    const shown = partColours(presetColours(p.id), parts.map((q) => ({ id: q.id, name: q.name, role: q.role, joints: jointMarks(q.solid.getMesh()) })) as never), edge = parts.find((q) => /-edge/.test(q.id))!;
    assert.equal(shown.get(edge.id)!.face, FRAME_MATERIALS.rubber.face);
  } finally { for (const q of parts) q.solid.delete(); }
});
