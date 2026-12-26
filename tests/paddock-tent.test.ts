// The tent of the paddock, the scaffold stand and the campsite: every choice builds, at every scale.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { sound } from './plain-kinds.ts';
import { SCALES } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const at = (b: object, scale: (typeof SCALES)[number]) => (scale === 32 ? validateBuilding(b) : scaleBuilding(validateBuilding(b), scale));
const cases: [string, object][] = [
  ['tent', { kind: 'paddocktent' }],
  ['tent closed', { kind: 'paddocktent', bays: 4, depth: 110, height: 64, roofShape: 'curve', frontSide: 'rolled', backSide: 'window', leftSide: 'window', rightSide: 'closed', racks: 'both', text: 'TYRE SERVICE', stripes: 'none', ground: 'chequer' }],
  ['tent middle', { kind: 'paddocktent', bays: 2, bayWidth: 70, roofRise: 8, frontSide: 'closed', leftSide: 'rolled', racks: 'middle', shown: 'side', tiers: 2, ground: 'none', hem: 'none', wallColour: 'blue' }],
  ['stand', { kind: 'scaffoldstand' }],
  ['stand long', { kind: 'scaffoldstand', bays: 6, rows: 7, seats: 'red', aisle: 'left', back: 'open', frames: 'yellow', first: 24 }],
  ['stand plain', { kind: 'scaffoldstand', bays: 1, rows: 2, seats: 'none', aisle: 'none', ends: false, front: false, text: 'NIGHT RACE', back: 'white' }],
  ['camp', { kind: 'campsite' }],
  ['camp straight', { kind: 'campsite', columns: 4, rows: 1, tents: 'bell', colours: 'white', turned: 'straight', ground: 'none' }],
];
for (const [name, b] of cases) for (const scale of SCALES) test(name + ' at 1:' + scale, () => sound(at(b, scale), name + ' 1:' + scale));
test('the cloth at the back of a scaffold stand has its own colour, its tubes theirs', () => {
  const parts = buildGarage(wasm, validateBuilding({ kind: 'scaffoldstand', back: 'red', frames: 'yellow' } as never), { width: 200, depth: 200, margin: 5 }) as KitPart[];
  for (const p of parts) {
    if (/^back/.test(p.id)) { const m = jointMarks(p.solid.getMesh()); assert.equal(m?.surface, 'prop'); assert.equal(m?.kind, 'red'); assert.deepEqual(m?.accents, ['yellow']); }
    p.solid.delete();
  }
});
test('the railing at the front of a scaffold stand ends in a post on both sides of the steps', () => {
  for (const aisle of ['left', 'middle', 'right']) for (const scale of SCALES) {
    const parts = buildGarage(wasm, at({ kind: 'scaffoldstand', aisle }, scale) as never, { width: 200, depth: 200, margin: 5 }) as KitPart[];
    for (const p of parts) {
      if (/^front/.test(p.id)) {
        const { min, max } = p.solid.boundingBox(), tall = (x0: number, x1: number) => { const cut = p.solid.trimByPlane([1, 0, 0], x0).trimByPlane([-1, 0, 0], -x1), box = cut.boundingBox(), full = cut.volume() / ((x1 - x0) * (box.max[1] - box.min[1]) * (max[2] - min[2])); cut.delete(); return full; };
        for (const [x0, x1] of [[min[0] + 0.1, min[0] + 0.4], [max[0] - 0.4, max[0] - 0.1]]) assert.ok(tall(x0, x1) > 0.6, aisle + ' 1:' + scale + ' ' + p.name + ' ' + tall(x0, x1).toFixed(2));
      }
      p.solid.delete();
    }
  }
});
