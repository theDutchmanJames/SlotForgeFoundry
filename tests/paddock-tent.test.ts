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
