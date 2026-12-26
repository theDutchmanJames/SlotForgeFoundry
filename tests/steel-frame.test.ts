// Steelwork for any standard building: frames inside, columns outside.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_DEFAULTS, buildGarage, buildingLayout, printPose, printSize, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { STEEL_DEFAULTS, STEEL_TOPS } from '../src/geometry/steel-frame.ts';
import { frameMaterial } from '../src/geometry/frame-material.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { kitNotes } from '../src/building-kit.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 220, depth: 220, margin: 3 };
const HALL = { width: 150, depth: 170, height: 75, door: 'none' };
const ALL = ['roof', 'front', 'back', 'left', 'right'];
function withParts(b: object, look: (steel: KitPart[], all: KitPart[]) => void) {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    look(parts.filter((p) => p.id.startsWith('steel')), parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
}
const meets = (a: KitPart, c: KitPart) => {
  const both = a.solid.intersect(c.solid), v = both.volume();
  both.delete();
  return v;
};

test('a building has no steelwork until it is asked for', () => {
  assert.equal(BUILDING_DEFAULTS.steel, null);
  assert.ok(!buildingLayout({}).parts.some((p) => p.id.startsWith('steel')));
  assert.equal((validateBuilding({ steel: { inside: false } }) as Building).steel, null, 'no frames and no columns is none');
});

for (const roof of ['flat', 'slope', 'gable', 'hip', 'gambrel', 'vault', 'sawtooth'])
  test('frames under a ' + roof + ' roof: one piece each, flat on the plate, clear of everything', () => {
    const b = { ...HALL, roof, rise: 30, steel: {} };
    const ids = buildingLayout(b).parts.map((p) => p.id).filter((id) => id.startsWith('steel'));
    withParts(b, (steel, all) => {
      assert.deepEqual(steel.map((p) => p.id), ids);
      assert.ok(steel.length > 1);
      for (const p of steel) {
        const bodies = p.solid.decompose();
        assert.equal(bodies.length, 1, p.name);
        bodies.forEach((q) => q.delete());
        const size = printSize(p);
        assert.ok(size[2] < 7 && Math.max(size[0], size[1]) < 214, p.name + ' lies flat: ' + size);
        const pose = printPose(p), foot = pose.slice(0.1);
        assert.ok(foot.area() > 300, p.name + ' lies on the plate with ' + Math.round(foot.area()) + ' mm²');
        foot.delete();
        pose.delete();
        for (const q of all) if (q !== p) assert.ok(meets(p, q) < 0.05, p.name + ' meets ' + q.name);
        assert.ok(Math.abs(p.solid.boundingBox().min[2] - 10) < 1e-6, 'stands on the floor');
      }
    });
  });

test('a frame follows a gable up to its ridge', () => {
  withParts({ ...HALL, roof: 'gable', pitch: 30, steel: {} }, ([first]) => {
    const ridge = 85 + 75 * Math.tan(Math.PI / 6);
    const top = first.solid.boundingBox().max[2];
    assert.ok(top < ridge && top > ridge - 3, top + ' under ' + ridge);
  });
});

for (const [top] of STEEL_TOPS)
  test('every top holds together with and without rivets: ' + top, () => {
    for (const rivets of [true, false])
      withParts({ ...HALL, roof: 'gable', steel: { top, rivets } }, (steel) => {
        for (const p of steel) {
          const bodies = p.solid.decompose();
          assert.equal(bodies.length, 1);
          bodies.forEach((q) => q.delete());
        }
      });
  });

test('a bare steel building: no walls, no roof; eaves beams and crosses tie the frames', () => {
  assert.throws(() => validateBuilding({ ...HALL, leaveOut: ALL }), /Keep at least one wall, or put steel frames inside/);
  const b = { ...HALL, roof: 'gable', steel: {}, leaveOut: ALL };
  withParts(b, (steel, all) => {
    assert.deepEqual(all.filter((p) => !p.id.startsWith('steel')).map((p) => p.id), ['base']);
    assert.equal(steel.filter((p) => /-eaves-/.test(p.id)).length, 2);
    assert.equal(steel.filter((p) => /-cross-/.test(p.id)).length, 2);
    for (const [i, p] of steel.entries()) for (const q of steel.slice(i + 1)) assert.ok(meets(p, q) < 0.05, p.name + ' meets ' + q.name + ' by ' + meets(p, q));
    const notes = kitNotes('Hall', validateBuilding(b) as never, all.map(({ id, name }) => ({ id, name })) as never, Object.fromEntries(all.map((p) => [p.id, printSize(p)])) as never);
    assert.match(notes, /no walls/);
    assert.match(notes, /Lay the eaves beams/);
    assert.doesNotMatch(notes, /undefined|Glue the wall into/);
  });
});

test('the eaves beams of a long bare hall are cut to fit the plate', () => {
  for (const depth of [300, 418, 430])
    withParts({ ...HALL, depth, steel: { spacing: 90 }, leaveOut: ALL }, (steel) => {
      const beams = steel.filter((p) => /-eaves-left/.test(p.id));
      assert.ok(beams.length > 1);
      for (const p of beams) assert.ok(Math.max(...printSize(p)) <= 214.01, depth + ': ' + printSize(p));
    });
});

test('a frame longer than the plate is cut with laps that fit into one another', () => {
  withParts({ ...HALL, width: 300, steel: { across: 'width' } }, (steel) => {
    const first = steel.filter((p) => p.id.startsWith('steel-frame-1-'));
    assert.equal(first.length, 2);
    assert.ok(meets(first[0], first[1]) < 0.05);
    const [a, c] = first.map((p) => p.solid.boundingBox());
    assert.ok(a.max[0] > c.min[0] + 5, 'they lap');
    for (const p of first) assert.ok(printSize(p)[0] <= 214);
  });
});

test('columns outside stand clear of windows and doors, and reach up a gable', () => {
  const window = { wall: 'left', type: 'window', at: 85, width: 60, height: 40, sill: 20, frame: true };
  const b = { ...HALL, roof: 'gable', openings: [window], steel: { inside: false, outside: ['left', 'front'], spacing: 30 } };
  withParts(b, (steel) => {
    const left = steel.filter((p) => /-left-/.test(p.id)), front = steel.filter((p) => /-front-/.test(p.id));
    assert.ok(left.length >= 2);
    for (const p of left) {
      const { min, max } = p.solid.boundingBox();
      assert.ok(max[1] < 85 - 30 - 3 || min[1] > 85 + 30 + 3, 'beside the window: ' + min[1] + ' to ' + max[1]);
      assert.ok(max[0] <= 0.001, 'outside the wall');
    }
    const tops = front.map((p) => p.solid.boundingBox().max[2]);
    assert.ok(Math.max(...tops) > tops[0] + 15, 'higher in the middle: ' + tops);
  });
});

test('steelwork scales with its building and is steel in every view', () => {
  const small = validateBuilding(scaleBuilding({ ...HALL, steel: { ...STEEL_DEFAULTS } }, 64)) as Building;
  assert.deepEqual([small.steel!.beam, small.steel!.spacing], [3.5, 27.5]);
  withParts(small, (steel) => assert.ok(steel.length > 1));
  assert.equal(frameMaterial({}, 'steel2-frame-1'), 'steel');
  assert.throws(() => validateBuilding({ steel: { beam: 0 } }), /beam is 3 to 20 mm deep/);
  assert.throws(() => validateBuilding({ steel: { colour: 1 } }), /setting it does not know/);
});

test('a dividing wall, a storey above and a stand all go with steel frames', () => {
  withParts({ ...HALL, rooms: { along: 'depth', sizes: [85, 85] }, steel: { spacing: 40 } }, (steel) => assert.ok(steel.length > 2));
  withParts({ ...HALL, upper: [{ height: 60 }], steel: {} }, (steel) => assert.ok(steel.some((p) => p.id.startsWith('steel2-'))));
  withParts({ ...HALL, standType: 'legs', standHeight: 40, steel: {} }, (steel) => assert.ok(Math.abs(steel[0].solid.boundingBox().min[2] - 50) < 1e-6));
});

test('steel steps aside for doors, dividing walls, props and downpipes', () => {
  // Two garages side by side: the frames span the depth, beside the doors.
  const row = { width: 240, depth: 160, height: 75, doorWidth: 90, rooms: { along: 'width', sizes: [120, 120] }, steel: {} };
  withParts(row, (steel) => {
    assert.ok(steel.length >= 2);
    for (const p of steel) {
      const { min, max } = p.solid.boundingBox();
      for (const x of [60, 180]) assert.ok(max[0] < x - 45 || min[0] > x + 45, 'not in the doorway: ' + min[0] + ' to ' + max[0]);
    }
  });
  const pipes = { ...HALL, roof: 'gable', gutters: true, downpipes: 'left', overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5, steel: { inside: false, outside: ['left', 'right'], spacing: 40 } };
  withParts(pipes, (steel, all) => {
    assert.ok(all.some((p) => p.id.startsWith('downpipe')) && steel.length >= 4);
    for (const p of steel) for (const q of all) if (q !== p) assert.ok(meets(p, q) <= 0.05, p.name + ' meets ' + q.name);
  });
});

test('columns outside stop just under a gutter', () => {
  withParts({ ...HALL, roof: 'gable', gutters: true, steel: { inside: false, outside: ['left', 'right'], spacing: 40 } }, (steel, all) => {
    const gutter = Math.min(...all.filter((p) => p.id.startsWith('gutter')).map((p) => p.solid.boundingBox().min[2]));
    assert.equal(steel.length, 10);
    for (const p of steel) {
      const top = p.solid.boundingBox().max[2];
      assert.ok(top < gutter && top > gutter - 1, top + ' under ' + gutter);
      for (const q of all) if (q !== p) assert.ok(meets(p, q) <= 0.05, p.name + ' meets ' + q.name);
    }
  });
});

test('a low storey gets a shallower truss instead of an error', () => {
  withParts({ ...HALL, height: 42, steel: { trussDeep: 40 } }, ([first]) => assert.ok(first));
});

test('a frame bridges nothing longer than the gap between the flanges of its beam', () => {
  for (const [scale, beam] of [[32, 7], [24, 7], [64, 7], [32, 12], [32, 20]] as const)
    for (const top of ['pratt', 'beam', 'cross']) {
      const b = { ...HALL, width: 170, depth: 180, height: 110, roof: 'gable', steel: { top, beam, trussDeep: 24, outside: ['left'] } };
      const s = (scale === 32 ? validateBuilding(b) : validateBuilding(scaleBuilding(b, scale))) as Building,
        B = s.steel!.beam;
      // A single beam is a little deeper on a low roof edge: 5.5 mm is a short bridge at any scale.
      const gap = Math.max(5.5, B - 2 * Math.min(B / 3, Math.max(0.9, B / 5)));
      withParts(s, (steel) => {
        for (const p of steel) {
          const pose = printPose(p),
            onPlate = pose.slice(0.05),
            // What lies on the plate, grown by half the longest bridge allowed, closes every gap that short.
            closed = onPlate.offset(Math.min(gap, 10) / 2 + 0.15, 'Miter');
          let hangs = 0;
          for (let z = 0.3; z < 6; z += 0.4) {
            const here = pose.slice(z),
              out = here.subtract(closed);
            hangs = Math.max(hangs, out.area());
            here.delete();
            out.delete();
          }
          [pose, onPlate, closed].forEach((q) => q.delete());
          assert.ok(hangs < 0.5, p.name + ' 1:' + scale + ' ' + top + ' beam ' + B + ' hangs over ' + hangs.toFixed(1) + ' mm²');
        }
      });
    }
});
