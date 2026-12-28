// Broken walls of shaped and connected buildings: a hole or only the outer
// layer, along the bricks, on any storey or section, with rubble at the foot
// of the wall: printing clean at every scale, clear of what is on the wall.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from './print-checks.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { footprint, shapeOf } from '../src/planner-buildings.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const built = <T>(b: object, look: (parts: KitPart[]) => T) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try { return look(parts); } finally { parts.forEach((p) => p.solid.delete()); }
};
const HOLE = { wall: 'edge-1', at: 110, width: 60, depth: 40, kind: 'hole', above: 12, edge: 'bricks', skin: 5, rubble: 24, number: 1 };
const L = { kind: 'footprint', shape: 'L', width: 220, depth: 180, wing: 80, height: 75, wallTexture: 'brick' };
const S1 = { id: 's1', name: 'Hall', parent: null, side: 'back', offset: 0, width: 200, depth: 110, height: 70, roofType: 'gable', pitch: 25, ridge: 'width', wallTexture: 'brick' };
const S2 = { id: 's2', name: 'Wing', parent: 's1', side: 'front', offset: 100, width: 100, depth: 70, height: 50, roofType: 'flat', wallTexture: 'block' };
const volume = (parts: KitPart[], id: RegExp) => parts.filter((p) => id.test(p.id)).reduce((s, p) => s + p.solid.volume(), 0);


const at = (d: object) => ({ ...HOLE, ...d });
const KINDS: [string, object][] = [
  ['hole and plaster', { ...L, damage: [HOLE, at({ wall: 'edge-2', at: 45, width: 40, kind: 'skin', rubble: 0 })] }],
  ['plain and ragged', { ...L, wallTexture: 'plain', damage: [HOLE, at({ wall: 'edge-6', at: 90, edge: 'ragged' })] }],
  ['upstairs, standing out', { ...L, bands: true, cornice: 'moulded', quoins: true, upper: [{ height: 60, jetty: 4, wallTexture: 'block', openings: [], damage: [at({ depth: 30, above: 8 })] }] }],
  ['hip roof', { ...L, roofShape: 'hip', pitch: 30, wallTexture: 'stone', wear: 30, damage: [HOLE] }],
  ['round', { kind: 'footprint', shape: 'round', sides: 8, width: 200, depth: 200, height: 70, wallTexture: 'brick', damage: [at({ wall: 'edge-1', at: 41, width: 44, depth: 34 })] }],
  ['two sections', { kind: 'sections', sections: [{ ...S1, damage: [at({ wall: 'front', at: 50 })] }, { ...S2, damage: [at({ wall: 'front', at: 50, width: 50, depth: 28, above: 6 })] }] }],
];
for (const [name, b] of KINDS)
  test(name + ': prints clean at every scale', () => {
    for (const scale of [24, 32, 43, 64] as const) {
      const c = scale === 32 ? b : scaleBuilding(validateBuilding(b), scale);
      built(c, (parts) => {
        checkKit(parts, PLATE, name + ' 1:' + scale + ' ');
        const said = buildingLayout(c).parts.map((p: { id: string }) => p.id).filter((id: string) => id.startsWith('rubble-'));
        assert.deepEqual(parts.filter((p) => p.id.startsWith('rubble-')).map((p) => p.id), said);
        assert.ok(said.length, 'it has rubble');
        for (const p of parts.filter((q) => q.id.startsWith('rubble-'))) assert.ok(Math.abs(p.solid.boundingBox().min[2]) < 0.01, 'it lies on the table');
      });
    }
  });

test('a hole goes right through and the outer layer leaves wall behind it', () => {
  const whole = built(L, (parts) => volume(parts, /^edge-1/)), gone = (d: object) => whole - built({ ...L, damage: [at({ skin: 0, rubble: 0, ...d })] }, (parts) => volume(parts, /^edge-1/));
  const through = gone({}), skin = gone({ kind: 'skin' });
  assert.ok(through > 60 * 40 * 3 * 0.4 && through < 60 * 40 * 3 * 1.1, String(through));
  assert.ok(skin > 0.1 * through && skin < 0.6 * through, skin + ' of ' + through);
});

test('it keeps clear of a window and of the section beside it', () => {
  const window = { wall: 'edge-1', type: 'window', at: 110, width: 24, height: 26, sill: 22, frame: true };
  assert.throws(() => built({ ...L, openings: [window], damage: [at({ width: 16, depth: 16, above: 28 })] }, () => {}), /takes nothing out/);
  built({ ...L, openings: [window], damage: [at({ width: 90, depth: 56, above: 6, rubble: 0 })] }, (parts) => checkKit(parts, PLATE));
  const near = { kind: 'sections', sections: [{ ...S1, damage: [at({ wall: 'front', at: 90, width: 60 })] }, S2] };
  built(near, (parts) => checkKit(parts, PLATE));
});

test('its settings are checked in plain words, and a building without any stays as it was', () => {
  const no = (d: object, words: RegExp, more: object = {}) => assert.throws(() => validateBuilding({ ...L, ...more, damage: [at(d)] }), words);
  no({ wall: 'edge-9' }, /a wall the building does not have/);
  no({ kind: 'top' }, /choose a hole right through or only the outer layer/);
  no({ at: 10 }, /reaches into a corner/);
  no({ above: 60 }, /higher than its wall/);
  no({ rubble: 99 }, /rubble reaches out/);
  no({ number: 0 }, /whole number/);
  no({ colour: 1 }, /does not know/);
  no({}, /too thin to lose only/, { wall: 0.8, textureDepth: 0.3 });
  const yard = { shape: 'rectangle', width: 300, depth: 260, courtyards: [{ shape: 'rectangle', x: 80, y: 70, width: 130, depth: 110 }] };
  const inner = validateBuilding({ ...L, ...yard }) as object;
  const wall = buildingLayout(inner).parts.map((p: { id: string }) => p.id).filter((id: string) => /court|edge-[5-9]/.test(id))[0];
  no({ wall, at: 60, width: 40 }, /looks out on a courtyard/, yard);
  assert.ok(!('damage' in validateBuilding(L)) && !('damage' in validateBuilding({ ...L, damage: [] })));
  assert.throws(() => validateBuilding({ kind: 'sections', sections: [{ ...S1, damage: Array(7).fill(at({ wall: 'back' })) }] }), /Up to 6 broken pieces of Hall/);
});

test('the Track Planner counts the rubble in', () => {
  const area = (b: object) => { const r = shapeOf(validateBuilding(b)).outline; return Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0)) / 2; };
  for (const [b, c] of [[L, { ...L, damage: [HOLE] }], [{ kind: 'sections', sections: [S1, S2] }, { kind: 'sections', sections: [S1, { ...S2, damage: [at({ wall: 'front', at: 50, width: 50, depth: 28 })] }] }]]) assert.ok(area(c) - area(b) > 24 * 45, area(b) + ' ' + area(c));
  assert.ok(footprint({ building: validateBuilding({ ...L, damage: [HOLE] }), pose: { x: 0, y: 0, a: 0 } } as never).length > 6);
});
