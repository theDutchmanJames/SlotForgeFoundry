// The tent of the paddock, the scaffold stand and the campsite: every choice builds, at every scale.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { sound } from './plain-kinds.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { checkKit } from './print-checks.ts';
import { SCALES } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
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
// Settings a check with random numbers found, each as it failed.
const found: [string, object][] = [
  ['steep rows, the second handrail over the seats, 1', { kind: 'scaffoldstand', scale: 24, bays: 4, bayWidth: 34.6784, rows: 5, run: 25.9152, rise: 15.4429, first: 26.9312, seats: 'blue', aisle: 'right', back: 'yellow', text: 'HOSPITALITY VILLAGE NORTH', ends: true, front: true, frames: 'green' }],
  ['steep rows, the second handrail over the seats, 2', { kind: 'scaffoldstand', scale: 32, bays: 4, bayWidth: 44.8111, rows: 6, run: 20.2221, rise: 11.589, first: 9.711, seats: 'red', aisle: 'middle', back: 'white', text: 'HOSPITALITY VILLAGE NORTH', ends: true, front: true, frames: 'green' }],
  ['steep rows, the second handrail over the seats, 3', { kind: 'scaffoldstand', scale: 32, bays: 4, bayWidth: 61.2306, rows: 4, run: 20.3018, rise: 12.893, first: 18.173, seats: 'planks', aisle: 'right', back: 'white', text: 'PADDOCK', ends: true, front: false, frames: 'yellow' }],
  ['steep rows, the second handrail over the seats, 4', { kind: 'scaffoldstand', scale: 64, bays: 2, bayWidth: 19.9926, rows: 6, run: 10.9352, rise: 5.2812, first: 9.4326, seats: 'green', aisle: 'right', back: 'white', text: '', ends: true, front: true, frames: 'yellow' }],
  ['steep rows, the second handrail over the seats, 5', { kind: 'scaffoldstand', scale: 43, bays: 2, bayWidth: 44.0454, rows: 5, run: 14.1784, rise: 9.6792, first: 8.9106, seats: 'blue', aisle: 'middle', back: 'open', text: 'PADDOCK', ends: true, front: false, frames: 'steel' }],
  ['steep rows, the second handrail over the seats, 6', { kind: 'scaffoldstand', scale: 43, bays: 1, bayWidth: 46.9549, rows: 3, run: 11.1628, rise: 9.6333, first: 13.8504, seats: 'blue', aisle: 'none', back: 'white', text: 'TEAM 7', ends: true, front: false, frames: 'yellow' }],
  ['steep rows, the second handrail over the seats, 7', { kind: 'scaffoldstand', scale: 24, bays: 2, bayWidth: 43.6209, rows: 4, run: 23.6614, rise: 20.1211, first: 13.9526, seats: 'planks', aisle: 'left', back: 'green', text: 'PADDOCK', ends: true, front: false, frames: 'iron' }],
  ['steep rows, the second handrail over the seats, 8', { kind: 'scaffoldstand', scale: 43, bays: 2, bayWidth: 28.3038, rows: 5, run: 11.7941, rise: 7.9769, first: 12.8746, seats: 'blue', aisle: 'none', back: 'open', text: '', ends: true, front: true, frames: 'steel' }],
  ['the ropes of a tunnel tent end before it, 9', { kind: 'campsite', scale: 43, columns: 3, rows: 3, placeWidth: 55.1305, placeDepth: 88.452, tents: 'tunnel', tentSize: 70, colours: 'white', turned: 'straight', pattern: 1, ground: 'green', things: 'fire' }],
  ['the ropes of a tunnel tent end before it, 10', { kind: 'campsite', scale: 64, columns: 3, rows: 3, placeWidth: 41.2144, placeDepth: 67.6515, tents: 'mixed', tentSize: 112, colours: 'army', turned: 'straight', pattern: 1, ground: 'stone', things: 'fire' }],
  ['the ropes of a tunnel tent end before it, 11', { kind: 'campsite', scale: 64, columns: 2, rows: 3, placeWidth: 43.3108, placeDepth: 50.49, tents: 'tunnel', tentSize: 70, colours: 'orange', turned: 'straight', pattern: 86, ground: 'green', things: 'fire' }],
  ['a rolled side behind the edge, 12', { kind: 'paddocktent', scale: 43, bays: 4, bayWidth: 38.1423, depth: 98.7616, height: 34.4392, roofRise: 21.6, roofShape: 'gable', roofColour: 'white', stripes: 'none', second: 'green', hem: 'straight', text: 'TEAM 7', frontSide: 'closed', backSide: 'rolled', leftSide: 'rolled', rightSide: 'rolled', wallColour: 'yellow', frames: 'iron', ground: 'plain', racks: 'middle', tiers: 1, shown: 'side', tyre: 12.8104, wide: 6.9294, paint: 'iron' }],
  ['a rolled side behind the edge, 13', { kind: 'paddocktent', scale: 64, bays: 2, bayWidth: 30.6356, depth: 46.8367, height: 43.3781, roofRise: 8.9922, roofShape: 'gable', roofColour: 'pitboard', stripes: 'none', second: 'red', hem: 'straight', text: 'HOSPITALITY VILLAGE NORTH', frontSide: 'rolled', backSide: 'open', leftSide: 'closed', rightSide: 'rolled', wallColour: 'red', frames: 'iron', ground: 'chequer', racks: 'back', tiers: 1, shown: 'side', tyre: 9.1481, wide: 5.6925, paint: 'steel' }],
  ['a name above the points, 14', { kind: 'paddocktent', scale: 32, bays: 2, bayWidth: 53.6086, depth: 113.8609, height: 51.2323, roofRise: 35.0644, roofShape: 'curve', roofColour: 'yellow', stripes: 'narrow', second: 'green', hem: 'points', text: 'HOSPITALITY VILLAGE NORTH', frontSide: 'rolled', backSide: 'closed', leftSide: 'closed', rightSide: 'open', wallColour: 'pitboard', frames: 'white', ground: 'tiles', racks: 'none', tiers: 4, shown: 'tread', tyre: 16.771, wide: 8.8126, paint: 'steel' }],
  ['racks clear of the rivets, 15', { kind: 'paddocktent', scale: 24, bays: 4, bayWidth: 81.736, depth: 155.8559, height: 72.3744, roofRise: 31.4428, roofShape: 'curve', roofColour: 'blue', stripes: 'wide', second: 'red', hem: 'straight', text: '', frontSide: 'window', backSide: 'closed', leftSide: 'window', rightSide: 'open', wallColour: 'white', frames: 'steel', ground: 'chequer', racks: 'both', tiers: 3, shown: 'side', tyre: 15.3273, wide: 24.5239, paint: 'blue' }],
  ['a rolled side behind the edge, 16', { kind: 'paddocktent', scale: 64, bays: 1, bayWidth: 22.516, depth: 48.2915, height: 18.9027, roofRise: 8.864, roofShape: 'gable', roofColour: 'orange', stripes: 'none', second: 'white', hem: 'points', text: 'A', frontSide: 'window', backSide: 'rolled', leftSide: 'window', rightSide: 'window', wallColour: 'red', frames: 'iron', ground: 'decking', racks: 'none', tiers: 5, shown: 'side', tyre: 11.6557, wide: 5.5373, paint: 'blue' }],
  ['a rolled side behind the edge, 17', { kind: 'paddocktent', scale: 43, bays: 4, bayWidth: 46.9011, depth: 97.6387, height: 53.6193, roofRise: 25.341, roofShape: 'gable', roofColour: 'green', stripes: 'none', second: 'pitboard', hem: 'points', text: 'PADDOCK', frontSide: 'closed', backSide: 'rolled', leftSide: 'window', rightSide: 'closed', wallColour: 'orange', frames: 'white', ground: 'tiles', racks: 'both', tiers: 2, shown: 'tread', tyre: 13.7474, wide: 6.7799, paint: 'white' }],
  ['racks between the frames of one bay, 18', { kind: 'paddocktent', scale: 64, bays: 1, bayWidth: 38.8387, depth: 38.2992, height: 24.047, roofRise: 16.0891, racks: 'middle', tiers: 2, shown: 'tread', tyre: 7.8126, wide: 4.5347 }],
  ['pegs on the edge of the ground, 19', { kind: 'campsite', scale: 64, columns: 6, rows: 5, placeWidth: 33.2625, placeDepth: 41.1259, tents: 'mixed', tentSize: 95, colours: 'mixed', turned: 'straight', pattern: 38, ground: 'green', things: 'none' }],
  ['pegs on the edge of the ground, 20', { kind: 'campsite', scale: 32, columns: 2, rows: 3, placeWidth: 54.3904, placeDepth: 130.5899, tents: 'dome', tentSize: 97, colours: 'white', turned: 'straight', pattern: 1, ground: 'stone', things: 'fire' }],
  ['a fire clear of the tents in one column, 21', { kind: 'campsite', columns: 1, rows: 3, placeWidth: 50.6509, placeDepth: 94.0058, tents: 'tunnel', tentSize: 103, colours: 'red', turned: 'straight', pattern: 98 }],
];
// Stricter than sound(): no two parts share material, no letter over air.
for (const [name, b] of found) test('found by chance: ' + name, () => {
  const parts = buildGarage(wasm, validateBuilding(b as never), PLATE) as KitPart[];
  try { checkKit(parts, PLATE, name + ': '); } finally { parts.forEach((p) => p.solid.delete()); }
});
// Nearly half a circle: the cloth ran into the frames and the sides, and the frames were thin where they are steep.
const steep: object[] = [
  { kind: 'paddocktent', scale: 43, bays: 4, bayWidth: 47.4653, depth: 87.3155, height: 66.0747, roofRise: 40.1193, roofShape: 'curve', roofColour: 'red', stripes: 'wide', second: 'orange', hem: 'straight', text: 'HOSPITALITY VILLAGE NORTH', frontSide: 'open', backSide: 'rolled', leftSide: 'rolled', rightSide: 'open', wallColour: 'white', frames: 'steel', ground: 'decking', racks: 'none', tiers: 3, shown: 'tread', tyre: 19.6512, wide: 3.8651, paint: 'white' },
  { kind: 'paddocktent', scale: 43, bays: 4, bayWidth: 30.7534, depth: 35.8553, height: 49.3521, roofRise: 17.7568, roofShape: 'curve', roofColour: 'pitboard', stripes: 'narrow', second: 'white', hem: 'straight', text: 'TEAM 7', frontSide: 'window', backSide: 'open', leftSide: 'window', rightSide: 'window', wallColour: 'red', frames: 'white', ground: 'none', racks: 'none', tiers: 2, shown: 'tread', tyre: 9.7851, wide: 5.3881, paint: 'red' },
  { kind: 'paddocktent', scale: 32, bays: 4, bayWidth: 99.1047, depth: 69.5241, height: 77.5356, roofRise: 32.6104, roofShape: 'curve', roofColour: 'yellow', stripes: 'none', second: 'red', hem: 'scallops', text: 'PADDOCK', frontSide: 'closed', backSide: 'open', leftSide: 'open', rightSide: 'open', wallColour: 'red', frames: 'steel', ground: 'tiles', racks: 'back', tiers: 2, shown: 'tread', tyre: 15.5589, wide: 5.4763, paint: 'blue' },
  { kind: 'paddocktent', scale: 64, bays: 2, bayWidth: 17.942, depth: 27.2036, height: 36.4561, roofRise: 12.2782, roofShape: 'curve', roofColour: 'green', stripes: 'narrow', second: 'white', hem: 'scallops', text: 'TEAM 7', frontSide: 'closed', backSide: 'rolled', leftSide: 'closed', rightSide: 'closed', wallColour: 'red', frames: 'steel', ground: 'tiles', racks: 'middle', tiers: 1, shown: 'tread', tyre: 7.5945, wide: 3.8477, paint: 'white' },
  { kind: 'paddocktent', scale: 43, bays: 4, bayWidth: 44.987, depth: 55.1833, height: 68.9454, roofRise: 24.3823, roofShape: 'curve', roofColour: 'red', stripes: 'wide', second: 'green', hem: 'scallops', text: 'HOSPITALITY VILLAGE NORTH', frontSide: 'closed', backSide: 'closed', leftSide: 'open', rightSide: 'window', wallColour: 'blue', frames: 'white', ground: 'chequer', racks: 'none', tiers: 2, shown: 'tread', tyre: 16.3466, wide: 3.8085, paint: 'yellow' },
  { kind: 'paddocktent', scale: 43, bays: 2, bayWidth: 29.1161, depth: 40.3445, height: 48.8719, roofRise: 19.5019, roofShape: 'curve', roofColour: 'blue', stripes: 'none', second: 'white', hem: 'none', text: 'A', frontSide: 'closed', backSide: 'open', leftSide: 'closed', rightSide: 'rolled', wallColour: 'orange', frames: 'white', ground: 'none', racks: 'middle', tiers: 2, shown: 'tread', tyre: 10.6755, wide: 8.275, paint: 'steel' },
  { kind: 'paddocktent', scale: 24, bays: 7, bayWidth: 78.6455, depth: 88.6986, height: 106.7502, roofRise: 39.74, roofShape: 'curve', roofColour: 'orange', stripes: 'none', second: 'pitboard', hem: 'straight', text: 'PADDOCK', frontSide: 'window', backSide: 'rolled', leftSide: 'open', rightSide: 'window', wallColour: 'blue', frames: 'white', ground: 'plain', racks: 'none', tiers: 2, shown: 'tread', tyre: 25.5703, wide: 14.047, paint: 'white' },
  { kind: 'paddocktent', scale: 32, bays: 4, bayWidth: 84.3481, depth: 69.3371, height: 52.5068, roofRise: 34.2826, roofShape: 'curve', roofColour: 'white', stripes: 'wide', second: 'pitboard', hem: 'straight', text: 'TEAM 7', frontSide: 'window', backSide: 'closed', leftSide: 'open', rightSide: 'open', wallColour: 'blue', frames: 'iron', ground: 'none', racks: 'middle', tiers: 2, shown: 'side', tyre: 15.8964, wide: 9.8165, paint: 'red' },
  { kind: 'paddocktent', scale: 24, bays: 4, bayWidth: 98.2345, depth: 90.7947, height: 97.3593, roofRise: 42.8344, roofShape: 'curve', roofColour: 'pitboard', stripes: 'wide', second: 'pitboard', hem: 'straight', text: 'A', frontSide: 'window', backSide: 'window', leftSide: 'closed', rightSide: 'open', wallColour: 'orange', frames: 'steel', ground: 'tiles', racks: 'none', tiers: 3, shown: 'tread', tyre: 46.017, wide: 8.581, paint: 'white' },
  { kind: 'paddocktent', scale: 24, bays: 3, bayWidth: 84.8456, depth: 173.2237, height: 72.9951, roofRise: 72.3948, roofShape: 'curve', roofColour: 'green', stripes: 'narrow', second: 'yellow', hem: 'points', text: 'TEAM 7', frontSide: 'window', backSide: 'open', leftSide: 'rolled', rightSide: 'rolled', wallColour: 'green', frames: 'iron', ground: 'tiles', racks: 'back', tiers: 2, shown: 'side', tyre: 17.8832, wide: 8.1859, paint: 'yellow' },
  { kind: 'paddocktent', scale: 64, bays: 4, bayWidth: 23.0459, depth: 62.0785, height: 24.402, roofRise: 26.9947, roofShape: 'curve', roofColour: 'blue', stripes: 'none', second: 'green', hem: 'none', text: 'PADDOCK', frontSide: 'rolled', backSide: 'closed', leftSide: 'window', rightSide: 'window', wallColour: 'pitboard', frames: 'steel', ground: 'decking', racks: 'none', tiers: 2, shown: 'tread', tyre: 7.4709, wide: 3.612, paint: 'white' },
  { kind: 'paddocktent', scale: 32, bays: 4, bayWidth: 53.9564, depth: 56.4539, height: 53.4776, roofRise: 26.9988, roofShape: 'curve', roofColour: 'yellow', stripes: 'none', second: 'yellow', hem: 'none', text: 'PADDOCK', frontSide: 'closed', backSide: 'rolled', leftSide: 'closed', rightSide: 'closed', wallColour: 'yellow', frames: 'white', ground: 'none', racks: 'none', tiers: 3, shown: 'tread', tyre: 23.5103, wide: 9.9163, paint: 'iron' },
  { kind: 'paddocktent', scale: 64, bays: 4, bayWidth: 48.2061, depth: 24.8978, height: 35.0685, roofRise: 11.7965, roofShape: 'curve', roofColour: 'yellow', stripes: 'narrow', second: 'orange', hem: 'points', text: '', frontSide: 'rolled', backSide: 'rolled', leftSide: 'window', rightSide: 'window', wallColour: 'red', frames: 'white', ground: 'chequer', racks: 'none', tiers: 2, shown: 'tread', tyre: 12.1048, wide: 5.7568, paint: 'blue' },
  { kind: 'paddocktent', scale: 24, bays: 3, bayWidth: 127.6119, depth: 96.0603, height: 107.7677, roofRise: 47.6694, roofShape: 'curve', roofColour: 'green', stripes: 'narrow', second: 'orange', hem: 'none', text: 'PADDOCK', frontSide: 'window', backSide: 'open', leftSide: 'open', rightSide: 'closed', wallColour: 'orange', frames: 'white', ground: 'tiles', racks: 'back', tiers: 3, shown: 'tread', tyre: 21.1935, wide: 6.6426, paint: 'white' },
];
test('a curved roof too steep is refused with the height that goes, and builds at that height', () => {
  for (const b of steep) {
    let v: unknown, says = '';
    try { v = validateBuilding(b as never); } catch (e) { says = (e as Error).message; }
    if (!v) { const most = Number(/at most ([\d.]+) mm high over the sides here/.exec(says)?.[1]); assert.ok(most > 5, says); v = validateBuilding({ ...b, roofRise: most } as never); }
    const parts = buildGarage(wasm, v as never, PLATE) as KitPart[];
    try { checkKit(parts, PLATE, JSON.stringify(b) + ': '); assert.deepEqual(printCheck(parts).filter((p) => p.hits || (p.thin && p.thin.volume > 1)), [], JSON.stringify(b)); } finally { parts.forEach((p) => p.solid.delete()); }
  }
});
test('a name that does not fit its edge or its cloth is refused, not left out', () => {
  const long = 'THE VERY LONG HOSPITALITY VILLAGE NORTH';
  assert.throws(() => validateBuilding({ kind: 'paddocktent', bays: 1, bayWidth: 32, text: long, racks: 'none' } as never), /name is too long for the edge of the tent/);
  assert.throws(() => validateBuilding({ kind: 'scaffoldstand', bays: 1, bayWidth: 30, text: long, aisle: 'none' } as never), /name is too long for the cloth of the stand/);
  // Nor where no edge or cloth carries it.
  validateBuilding({ kind: 'paddocktent', bays: 1, bayWidth: 32, text: long, racks: 'none', hem: 'none' } as never);
  validateBuilding({ kind: 'scaffoldstand', bays: 1, bayWidth: 30, text: long, aisle: 'none', back: 'open' } as never);
  const box = { width: 120, depth: 80, height: 70, door: 'none', openings: [], roof: 'flat' }, awning = { type: 'fabricawning', wall: 'front', at: 60, width: 30, high: 60, text: long };
  assert.throws(() => validateBuilding({ ...box, extras: [awning] } as never), /name is too long for the edge of fabric awning/);
  validateBuilding({ ...box, extras: [{ ...awning, edge: 'none' }] } as never);
  validateBuilding({ ...box, extras: [{ ...awning, text: 'TEAM 7' }] } as never);
  assert.throws(() => validateBuilding({ ...box, extras: [{ type: 'positions', wall: 'front', at: 60, foot: 12, width: 20, rows: 2, heading: long }] } as never), /heading in letters too small/);
});
test('the closed tyre tent keeps its name at every scale', async () => {
  const { BUILDING_PRESETS } = await import('../src/building-presets.ts'), tent = BUILDING_PRESETS.find((p) => p.id === 'tyre-tent-closed')!.building as { text: string };
  // The letters stand out from the edge: without them it has less plastic.
  const edge = (b: object) => { const parts = buildGarage(wasm, b as never, PLATE) as KitPart[], v = parts.filter((p) => p.id.startsWith('hem-front')).reduce((n, p) => n + p.solid.volume(), 0); parts.forEach((p) => p.solid.delete()); return v; };
  for (const scale of SCALES) assert.ok(edge(at(tent, scale)) > edge(at({ ...tent, text: '' }, scale)) + 1, String(scale));
});
test('the windows of a low, small tent end below its hem', () => {
  for (const hem of ['straight', 'points', 'scallops']) for (const text of ['', 'A']) for (const height of [18.3, 22, 30]) {
    let v; try { v = validateBuilding({ kind: 'paddocktent', scale: 64, bays: 4, bayWidth: 30.3, depth: 51.4, height, roofRise: 13.4, hem, text, frontSide: 'window', backSide: 'window', racks: 'none' } as never); } catch { continue; }
    const parts = buildGarage(wasm, v, PLATE) as KitPart[];
    try { assert.deepEqual(printCheck(parts).filter((p) => p.hits), [], [hem, text, height].join()); checkKit(parts, PLATE, [hem, text, height].join() + ': '); } finally { parts.forEach((p) => p.solid.delete()); }
  }
  validateBuilding({ kind: 'paddocktent', scale: 64, bays: 4, bayWidth: 30.3, depth: 51.4, height: 18.3, roofRise: 13.4, hem: 'straight', text: 'A', frontSide: 'window', backSide: 'window', racks: 'none' } as never);
});
test('a tent too high for its frames to print is refused', () => {
  assert.throws(() => validateBuilding({ kind: 'paddocktent', scale: 24, height: 123.5, depth: 146.9, roofRise: 72.8 } as never), /frames are too high to print/);
});
test('the camp fires stand clear of every tent, or the campsite says there is no room', () => {
  let built = 0;
  for (const scale of SCALES) for (const tents of ['tunnel', 'bell']) for (const [columns, rows] of [[1, 2], [2, 1], [3, 1], [3, 2]]) for (const wide of [tents === 'bell' ? 78 : 54, 90]) {
    const name = [tents, scale, columns, rows, wide].join();
    let v;
    try { v = at({ kind: 'campsite', tents, columns, rows, placeWidth: wide }, scale); } catch (e) { assert.match((e as Error).message, /no room for a camp fire/); continue; }
    built++;
    const parts = buildGarage(wasm, v as never, PLATE) as KitPart[];
    try { assert.ok(parts.some((p) => /^fire/.test(p.id)), name); checkKit(parts, PLATE, name + ': '); } finally { parts.forEach((p) => p.solid.delete()); }
  }
  assert.ok(built > 40, String(built));
});
test('the cuts between the plates of a campsite go beside its pegs', () => {
  const found = { kind: 'campsite', scale: 24, columns: 4, rows: 2, placeWidth: 180.3283, placeDepth: 175.0935, tents: 'ridge', tentSize: 104, colours: 'yellow', turned: 'loose', pattern: 1, ground: 'stone', things: 'fire' };
  // Other depths move the pegs past the cuts.
  for (const placeDepth of [175.0935, 172, 169, 166, 163]) {
    const parts = buildGarage(wasm, validateBuilding({ ...found, placeDepth } as never), PLATE) as KitPart[];
    try { assert.deepEqual(printCheck(parts).filter((p) => p.hits || p.thin), [], String(placeDepth)); } finally { parts.forEach((p) => p.solid.delete()); }
  }
});
