// Broken walls: a hole anywhere, the top gone or only the outer layer, along
// the wall's own bricks, with rubble: at every scale, clear of the openings,
// printing clean; and what was saved before stays as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, heapFeet, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { garageRects } from '../src/planner-buildings.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 0 };
const HOUSE = { width: 180, depth: 120, height: 80, door: 'none', roof: 'flat', wallTexture: 'brick', openings: [{ wall: 'front', type: 'window', at: 40, width: 30, height: 36, sill: 22, frame: true }] };
const HOLE = { wall: 'front', at: 118, width: 60, depth: 44, kind: 'hole', storey: 0, above: 12, edge: 'bricks', skin: 6, rubble: 26, number: 1 };
const built = <T>(b: object, look: (parts: KitPart[]) => T) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try { return look(parts); } finally { for (const p of parts) p.solid.delete(); }
};
const volume = (parts: KitPart[], id: RegExp) => parts.filter((p) => id.test(p.id)).reduce((s, p) => s + p.solid.volume(), 0);
/** The front wall of the old breach below, measured before breaks had settings of their own. */
const OLD = 34141.496;
const whole = built(HOUSE, (parts) => volume(parts, /^front/));

test('every kind of break prints clean, at every scale', () => {
  const kinds: [string, object][] = [
    ['hole', { ...HOUSE, damage: [HOLE] }],
    ['top', { ...HOUSE, leaveOut: ['roof'], damage: [{ wall: 'front', at: 118, width: 76, depth: 70, kind: 'top', skin: 5, rubble: 30, number: 2 }] }],
    ['plaster', { ...HOUSE, wallTexture: 'plain', damage: [{ ...HOLE, kind: 'skin', rubble: 0 }, { ...HOLE, wall: 'left', at: 60 }] }],
    ['stone foot', { ...HOUSE, lowerTexture: 'stone', wear: 30, damage: [HOLE, { ...HOLE, wall: 'back', at: 90, edge: 'ragged' }] }],
    ['upstairs', { ...HOUSE, upper: [{ height: 60, wallTexture: 'block', openings: [] }], damage: [{ ...HOLE, storey: 1, wall: 'right', at: 60, above: 5 }] }],
    ['gable', { ...HOUSE, roof: 'gable', pitch: 30, leaveOut: ['roof'], damage: [{ wall: 'left', at: 60, width: 60, depth: 40, kind: 'top', skin: 4, rubble: 20 }] }],
  ];
  for (const [name, b] of kinds)
    for (const scale of [24, 32, 43, 64] as const) {
      const c = scale === 32 ? b : scaleBuilding(b, scale);
      built(c, (parts) => {
        checkKit(parts, PLATE, name + ' 1:' + scale + ' ');
        const said = buildingLayout(c).parts.map((p: { id: string }) => p.id).filter((id: string) => id.startsWith('rubble-'));
        assert.deepEqual(parts.filter((p) => p.id.startsWith('rubble-')).map((p) => p.id), said, name);
      });
    }
});

test('a hole goes right through, the outer layer leaves wall behind it', () => {
  const area = 60 * 44;
  const through = whole - built({ ...HOUSE, damage: [{ ...HOLE, skin: 0, rubble: 0 }] }, (parts) => volume(parts, /^front/));
  const skin = whole - built({ ...HOUSE, damage: [{ ...HOLE, kind: 'skin', skin: 0, rubble: 0 }] }, (parts) => volume(parts, /^front/));
  assert.ok(through > area * 3 * 0.4 && through < area * 3 * 1.1, String(through));
  assert.ok(skin > 0.15 * through && skin < 0.55 * through, skin + ' of ' + through);
});

test('a break goes round a window, and says so when nothing is left to take', () => {
  // Over the window, frame and all: what stands round it stays, in one piece.
  built({ ...HOUSE, damage: [{ ...HOLE, at: 62, width: 90, depth: 60, above: 8, rubble: 0 }] }, (parts) => {
    checkKit(parts, PLATE);
    const clear = wasm.Manifold.cube([36, 20, 42]).translate([22, -10, 10 + 19]);
    const wall = parts.filter((p) => /^front(-\d+)?$/.test(p.id)).reduce((s, p) => { const q = p.solid.intersect(clear), v = q.volume(); q.delete(); return s + v; }, 0);
    clear.delete();
    const ring = built(HOUSE, (all) => { const box = wasm.Manifold.cube([36, 20, 42]).translate([22, -10, 29]); const v = all.filter((p) => /^front(-\d+)?$/.test(p.id)).reduce((s, p) => { const q = p.solid.intersect(box), w = q.volume(); q.delete(); return s + w; }, 0); box.delete(); return v; });
    assert.ok(Math.abs(wall - ring) < 0.5, wall + ' ' + ring);
  });
  assert.throws(() => built({ ...HOUSE, damage: [{ ...HOLE, at: 40, width: 20, depth: 20, above: 30 }] }, () => {}), /takes nothing out/);
});

test('settings are checked, in plain words', () => {
  const no = (more: object, words: RegExp, house: object = {}) => assert.throws(() => validateBuilding({ ...HOUSE, ...house, damage: [{ ...HOLE, ...more }] }), words);
  no({ kind: 'top' }, /leave the roof out first, or choose a hole/);
  no({ kind: 'dent' }, /choose the top of the wall/);
  no({ edge: 'wavy' }, /choose an edge/);
  no({ storey: 2 }, /storey the building does not have/);
  no({ at: 20 }, /reaches into a corner/);
  no({ above: 60 }, /higher than its wall/);
  no({ skin: 99 }, /outer layer comes off/);
  no({ rubble: -1 }, /rubble reaches out/);
  no({ number: 1.5 }, /whole number/);
  no({ colour: 'red' }, /does not know/);
  no({}, /too thin to lose only/, { thickness: { wall: 0.8 }, textureDepth: 0.3 });
  no({}, /left out/, { leaveOut: ['front'], openings: [] });
  no({}, /solid wall/, { wallStyle: 'braced', openings: [] });
});

test('the same settings give the same break, another number another one', () => {
  const at = (number: number) => built({ ...HOUSE, damage: [{ ...HOLE, number }] }, (parts) => [volume(parts, /^front/), volume(parts, /^rubble/)].map((v) => v.toFixed(3)).join());
  assert.equal(at(1), at(1));
  assert.notEqual(at(1), at(2));
});

test('a breach saved before is as it was, and is saved the same', () => {
  const old = { ...HOUSE, leaveOut: ['roof'], damage: [{ wall: 'front', at: 118, width: 60, depth: 40 }] };
  assert.deepEqual((validateBuilding(old) as Building).damage, old.damage);
  const v = built(old, (parts) => volume(parts, /^front/));
  assert.ok(Math.abs(v - OLD) < 0.01, String(v));
  assert.ok(!buildingLayout(old).parts.some((p: { id: string }) => p.id.startsWith('rubble')));
});

test('rubble lies outside the base on every wall, on the plan and clear of what stands there', () => {
  for (const wall of ['front', 'back', 'left', 'right']) {
    const b = { ...HOUSE, openings: [], damage: [{ ...HOLE, wall, at: 58 }] }, kit = validateBuilding(b) as Building, [foot] = heapFeet(kit);
    assert.ok(garageRects(kit).some((r) => r.join() === foot.join()), wall);
    built(b, (parts) => {
      const { min, max } = parts.find((p) => p.id === 'rubble-1')!.solid.boundingBox();
      assert.ok(Math.abs(min[2]) < 1e-6, 'on the table');
      const roomy = 5;
      assert.ok(min[0] > foot[0] - roomy && min[1] > foot[1] - roomy && max[0] < foot[2] + roomy && max[1] < foot[3] + roomy, wall + ' ' + [min, max, foot].join(' | '));
    });
  }
  // A flight of steel stairs along the same wall.
  built({ ...HOUSE, upper: [{ height: 60, openings: [] }], damage: [HOLE], extras: [{ type: 'steelstair', wall: 'front', shape: 'straight', to: '2', at: 150 }] }, (parts) => checkKit(parts, PLATE));
});

test('a break moves along with its wall when the building gets another size', () => {
  const { building } = resizeWalls(validateBuilding({ ...HOUSE, damage: [HOLE] }), 240, 160) as { building: Building };
  assert.equal(building.damage.length, 1);
  assert.ok(building.damage[0].at > HOLE.at);
  assert.equal(building.damage[0].number, 1);
});
