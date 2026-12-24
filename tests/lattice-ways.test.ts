// The lattices of stands and gantries, stands that spread, and the ways up
// beside a ladder and a staircase: every part one body that prints without
// supports, nothing inside another, each way up at the level it goes to.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { frameMaterial } from '../src/geometry/frame-material.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { LATTICES } from '../src/geometry/lattice.ts';
import { WAY_KINDS } from '../src/geometry/way-up.ts';
import { baseParts } from '../src/planner-buildings.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const BOX = { door: 'none', width: 90, depth: 80, height: 45 };
const withParts = (b: object, fn: (parts: KitPart[], part: (id: string) => KitPart) => void) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    fn(parts, (id) => parts.find((p) => p.id === id)!);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
// The short bridges a part is known for, none longer than 14 mm: a cage's bars from hoop to hoop, a spiral's handrail, a ship's ladder's treads.
const BRIDGES: Record<string, number> = { 'Caged ladder': 900, 'Spiral stair': 400 };
const sound = (b: object, label: string) =>
  withParts(b, (parts) => {
    checkKit(parts, PLATE, label + ': ', (p) => BRIDGES[p.name] ?? (/^floods$/.test(p.id) ? 60 : 0.5));
    assert.deepEqual(printCheck(parts).filter((p) => p.air || p.hits), [], label);
    // A long beam is cut to fit the plate: its pieces are numbered.
    assert.deepEqual(buildingLayout(b).parts.map((p) => p.id), [...new Set(parts.map((p) => p.id.replace(/^(beam-\w+)-\d$/, '$1')))], label);
  });

test('every lattice, on a tower that spreads and on frames, straight and spreading', () => {
  LATTICES.slice(1).forEach(([standLattice], i) => {
    sound({ ...BOX, standType: 'tower', standSize: 50, standHeight: 80 + i * 12, standLattice, standSpread: 14 }, 'tower ' + standLattice);
    sound({ ...BOX, standType: 'frames', standHeight: 60, standLattice, standSpread: i % 2 ? 0 : 10 }, 'frames ' + standLattice);
  });
});

test('a tower fits the pockets of its base at a small scale too', () => {
  const small = { door: 'none', width: 50, depth: 45, height: 24, scale: 64, standType: 'tower', standSize: 25, standHeight: 50 };
  sound(small, 'classic at 1:64');
  sound({ ...small, standLattice: 'zigzag', standSpread: 5 }, 'zigzag at 1:64');
});

test('a stand that spreads is as wide at its foot as it says, in the kit and in the Planner, and as before without', () => {
  const at = (standSpread: number) => {
    const b = { ...BOX, standType: 'tower', standSize: 40, standHeight: 90, standLattice: 'k', standSpread };
    let wide = 0;
    withParts(b, (_, part) => {
      const { min, max } = part('tower-front').solid.boundingBox();
      wide = max[0] - min[0];
    });
    return wide;
  };
  assert.ok(Math.abs(at(0) - 40) < 0.01);
  assert.ok(Math.abs(at(15) - 70) < 0.6, 'foot ' + at(15));
  assert.throws(() => validateBuilding({ ...BOX, standType: 'tower', standSize: 40, standHeight: 90, standSpread: 10 }), /another lattice than tall crosses/);
  assert.throws(() => validateBuilding({ ...BOX, standType: 'tower', standSize: 40, standHeight: 50, standLattice: 'k', standSpread: 30 }), /spreads at most 20 mm/);
  assert.throws(() => validateBuilding({ ...BOX, standType: 'frames', standHeight: 60, standLattice: 'k', standSpread: 8, access: 'ladder', accessAt: 40 }), /spread into the way up/);
  // Left over from a tower, a spread means nothing on the table.
  assert.doesNotThrow(() => validateBuilding({ ...BOX, standSpread: 20 }));
});

test('every way up: to a base on a stand and to a roof with a railing, against each wall', () => {
  const walls = ['front', 'back', 'left', 'right'];
  WAY_KINDS.forEach(([access], i) => {
    for (const k of [0, 1]) {
      const accessWall = walls[(i + k * 2) % 4],
        accessAt = access === 'zigzag' ? 3 : 40;
      const b = k ? { ...BOX, access, accessWall, accessAt, accessTo: 'roof', roofRailing: true } : { ...BOX, standType: 'tower', standSize: 50, standHeight: 90, standLattice: 'cross', standSpread: 10, access, accessWall, accessAt };
      const label = access + ' ' + accessWall;
      sound(b, label);
      withParts(b, (parts, part) => {
        const own = parts.filter((p) => /^access/.test(p.id)).map((p) => p.solid.boundingBox());
        // It stands on the table, and reaches its level: no lower.
        const level = k ? part('roof').solid.boundingBox().max[2] : part('base').solid.boundingBox().max[2];
        assert.ok(Math.abs(Math.min(...own.map((q) => q.min[2]))) < 0.01, label + ' on the table');
        assert.ok(Math.max(...own.map((q) => q.max[2])) >= level - 0.01, label + ' reaches');
        // The Planner keeps the same room for it, to a millimetre.
        const [x0, y0, x1, y1] = [Math.min(...own.map((q) => q.min[0])), Math.min(...own.map((q) => q.min[1])), Math.max(...own.map((q) => q.max[0])), Math.max(...own.map((q) => q.max[1]))];
        const plan = baseParts({ building: validateBuilding(b), pose: { x: BOX.width / 2, y: BOX.depth / 2, a: 0 } } as Parameters<typeof baseParts>[0]).flat();
        const [px, py] = [plan.map((p) => p[0]), plan.map((p) => p[1])];
        assert.ok(Math.min(...px) < x0 + 1 && Math.min(...py) < y0 + 1 && Math.max(...px) > x1 - 1 && Math.max(...py) > y1 - 1, label + ' in the plan');
      });
    }
  });
  assert.throws(() => validateBuilding({ ...BOX, access: 'spiral', accessWall: 'front', accessAt: 5, accessTo: 'roof' }), /spiral stair, 32 mm wide, does not fit/);
  assert.throws(() => validateBuilding({ ...BOX, height: 150, standType: 'legs', standSize: 8, standHeight: 60, access: 'caged', accessWall: 'front', accessAt: 40, accessTo: 'roof' }), /a caged ladder goes at most 176 mm/);
});

test('gantries in every lattice, boards of every shape, floodlights', () => {
  const shapes = ['framed', 'arch', 'peak', 'step', 'flat', 'arch'];
  LATTICES.slice(1).forEach(([lattice], i) => sound({ kind: 'gantry', members: i % 2 ? 'lattice' : 'timber', lattice, boardShape: shapes[i], floods: i, lights: i % 2 ? 5 : 0, text: 'START', boardHeight: 30 }, lattice));
  sound({ kind: 'gantry', type: 'half', members: 'lattice', lattice: 'diamond', sign: true, boardHeight: 40, clearance: 90 }, 'box sign');
  assert.throws(() => validateBuilding({ kind: 'gantry', type: 'half', members: 'lattice', reach: 60, floods: 8 }), /no room for 8 floodlights/);
  // A solid gantry keeps the setting, and has none.
  assert.ok(!buildingLayout({ kind: 'gantry', floods: 4 }).parts.some((p) => p.id === 'floods'));
});

test('the open flag post: low and high, with and without its roof, at 1:64', () => {
  for (const more of [{}, { roof: true }, { roof: true, height: 45, steps: 7, text: '3' }, { roof: true, height: 12, steps: 2 }, { roof: true, scale: 64, width: 24, height: 18, steps: 3, landing: 10, tread: 5, railHeight: 10, boardHeight: 4 }]) sound({ kind: 'flagpost', build: 'frame', ...more }, JSON.stringify(more));
});

test('frames and ways up show as steel, or a stand as timber', () => {
  for (const id of ['stand-front', 'access', 'access-rail-left', 'access-flight-1']) assert.equal(frameMaterial({ standType: 'frames' }, id), 'steel', id);
  assert.equal(frameMaterial({ standType: 'frames', standMaterial: 'timber' }, 'stand-left'), 'timber');
  assert.equal(frameMaterial({ standType: 'tower', standMaterial: 'timber' }, 'access'), 'steel');
  assert.equal(frameMaterial({ kind: 'flagpost', build: 'frame' }, 'cheek-left'), 'steel');
  assert.equal(frameMaterial({ kind: 'flagpost', build: 'block' }, 'cheek-left'), null);
});

test('the reworked towers, huts and gantries print and fit', () => {
  for (const id of ['camera-tower', 'press-tower', 'hut-legs', 'hut-frames', 'post-box', 'booth-column', 'gantry-lattice', 'gantry-timber', 'gantry-half', 'gantry-sign', 'flag-post']) {
    const b = BUILDING_PRESETS.find((p) => p.id === id)!.building;
    withParts(b, (parts) => assert.deepEqual(printCheck(parts).filter((p) => p.air || p.hits), [], id));
  }
});
