// Patches of another material on a part of a wall: at every scale, on every
// wall and storey, one flat piece without thin bits between the two; each
// colours its own face and joints; and without any nothing changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, printPose, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { PATCH_MARK, TRIM_MARK, WALL_TEXTURES, jointMarks } from '../src/geometry/building-texture.ts';
import { patchPlace } from '../src/geometry/wall-patches.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { WALL_MATERIALS, buildingPaint, paintList, setColours } from '../src/building-colours.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 220, depth: 220, margin: 0 };
const HOUSE = { width: 160, depth: 110, height: 70, door: 'none', roof: 'flat', wallTexture: 'brick', openings: [{ wall: 'front', type: 'window', at: 80, width: 30, height: 30, sill: 24, frame: true }] };
const RIGHT = { wall: 'front', texture: 'boards', start: 80, end: 160, from: 0, to: 70 };
const PANEL = { wall: 'back', texture: 'plain', start: 50, end: 100, from: 15, to: 50 };
const built = <T>(b: object, look: (parts: KitPart[]) => T, plate: typeof PLATE | null = PLATE) => {
  const parts = buildGarage(wasm, b, plate) as KitPart[];
  try { return look(parts); } finally { for (const p of parts) p.solid.delete(); }
};
const front = (parts: KitPart[], id = 'front') => parts.find((p) => p.id === id)!;
/** The volume of a wall inside a box [u0, z0, u1, z1] of the front, z from the floor of a 10 mm base. */
const inside = (p: KitPart, [u0, z0, u1, z1]: number[], floor = 10) => {
  const box = wasm.Manifold.cube([u1 - u0, 20, z1 - z0]).translate([u0, -5, floor + z0]), q = p.solid.intersect(box), v = q.volume();
  box.delete(); q.delete();
  return v;
};
/** The front wall's face, a hair under its surface: what of it is not cut away, in the frame of the wall. */
const surface = (p: KitPart, depth = 0.05) => {
  const turned = p.solid.rotate([-90, 0, 0]), box = turned.boundingBox(), s = turned.slice(box.max[2] - depth);
  turned.delete();
  return s;
};

test('patches print clean at every scale: half a wall, a bay, over a band, upstairs, in a gable, worn', () => {
  const kinds: [string, object][] = [
    ['half', { ...HOUSE, patches: [RIGHT, PANEL] }],
    ['side by side', { ...HOUSE, patches: [{ ...RIGHT, end: 120, strip: 3 }, { ...RIGHT, texture: 'stone', start: 120 }, { ...RIGHT, wall: 'left', texture: 'planks', start: 0, end: 60, to: 35 }] }],
    ['over a band', { ...HOUSE, lowerTexture: 'stone', lowerHeight: 18, patches: [{ ...PANEL, texture: 'block', from: 5 }, { ...RIGHT, texture: 'brick', from: 18 }] }],
    ['upstairs', { ...HOUSE, upper: [{ height: 60, wallTexture: 'planks', openings: [], patches: [{ ...PANEL, texture: 'brick' }] }], patches: [RIGHT] }],
    ['gable, worn', { ...HOUSE, roof: 'gable', ridge: 'depth', pitch: 35, wear: 50, patches: [RIGHT, { ...PANEL, texture: 'ashlar' }] }],
    ['leaning', { ...HOUSE, openings: [], lean: 8, patches: [{ ...RIGHT, texture: 'planks' }] }],
  ];
  for (const [name, b] of kinds)
    for (const scale of [24, 32, 43, 64] as const) {
      const c = scaleBuilding(validateBuilding(b), scale);
      validateBuilding(c);
      built(c, (parts) => checkKit(parts, { width: 260, depth: 260, margin: 0 }, name + ' 1:' + scale + ' '));
    }
});

test('every material goes on a patch, and next to every other nothing thinner than the line between them stands', () => {
  for (const [id] of WALL_TEXTURES)
    built({ ...HOUSE, openings: [], wallTexture: id === 'brick' ? 'block' : 'brick', patches: [{ ...PANEL, wall: 'front', texture: id }] }, (parts) => {
      const wall = front(parts), bodies = wall.solid.decompose();
      assert.equal(bodies.length, 1, id);
      bodies.forEach((x) => x.delete());
      // The line round it: 0.6 mm wide, whole all the way round.
      const face = surface(wall), z = wall.solid.boundingBox().max[2], x0 = wall.solid.boundingBox().min[0];
      const lay = (u0: number, z0: number, u1: number, z1: number) => { const by = face.bounds(), top = by.max[1]; return wasm.CrossSection.square([u1 - u0, z1 - z0]).translate([x0 + u0, top - (z - 10 - z0)]); };
      for (const [u0, z0, u1, z1] of [[49.75, 14.75, 50.25, 50.25], [99.75, 14.75, 100.25, 50.25], [49.75, 14.75, 100.25, 15.25], [49.75, 49.75, 100.25, 50.25]]) {
        const strip = lay(u0, z0, u1, z1), on = face.intersect(strip);
        assert.ok(Math.abs(on.area() - strip.area()) < 0.02, id + ': the line is cut, ' + on.area() + ' of ' + strip.area());
        strip.delete(); on.delete();
      }
      face.delete();
    });
});

test('inside a patch the wall is as if all of it were of that material, outside as without the patch', () => {
  const plain = { ...HOUSE, openings: [] };
  for (const texture of ['block', 'planks', 'stone', 'metal', 'plain']) {
    const of = built({ ...plain, wallTexture: texture }, (p) => [inside(front(p), [82, 5, 150, 65]), 0]),
      brick = built(plain, (p) => inside(front(p), [10, 5, 78, 65]));
    built({ ...plain, patches: [{ ...RIGHT, texture }] }, (p) => {
      assert.ok(Math.abs(inside(front(p), [82, 5, 150, 65]) - of[0]) < 0.5, texture);
      assert.ok(Math.abs(inside(front(p), [10, 5, 78, 65]) - brick) < 0.5, texture + ' beside it');
    });
  }
  // Of the wall's own bricks the rows run on: only the line round it is smooth, over a band too.
  for (const band of [{}, { lowerTexture: 'stone', lowerHeight: 17 }]) {
    const all = built({ ...plain, ...band }, (p) => inside(front(p), [52, 20, 98, 48]));
    built({ ...plain, ...band, patches: [{ ...PANEL, wall: 'front', texture: 'brick', from: 4 }] }, (p) => assert.ok(Math.abs(inside(front(p), [52, 20, 98, 48]) - all) < 0.05));
  }
});

test('a patch keeps clear of windows and letters as the wall does, and stays flat', () => {
  const at = { ...HOUSE, lettering: [{ wall: 'front', text: 'PIT', at: 130, up: 45, height: 10, cut: false }], patches: [RIGHT] };
  const bare = built({ ...at, wallTexture: 'plain', patches: [] }, (p) => inside(front(p), [80, 54, 95.5, 56.5]));
  built(at, (p) => assert.ok(Math.abs(inside(front(p), [80, 54, 95.5, 56.5]) - bare) < 0.01, 'smooth over the window'));
  built({ ...HOUSE, patches: [RIGHT] }, (p) => {
    const laid = printPose(front(p)), flat = laid.boundingBox();
    assert.ok(Math.abs(flat.max[2] - 3) < 1e-6, String(flat.max[2]));
    laid.delete();
  });
});

test('without patches a building is the same as ever', () => {
  const mesh = (b: object) => built(b, (parts) => parts.map((p) => { const m = p.solid.getMesh(); return [p.id, Array.from(m.vertProperties), Array.from(m.triVerts)]; }));
  assert.deepEqual(mesh({ ...HOUSE, patches: [] }), mesh(HOUSE));
  const b = validateBuilding(HOUSE) as Building;
  assert.deepEqual(b.patches, []);
  built(HOUSE, (parts) => assert.equal(jointMarks(front(parts).solid.getMesh())!.patches, undefined));
});

test('a patch is saved and checked, in plain words', () => {
  const kept = validateBuilding(JSON.parse(JSON.stringify(validateBuilding({ ...HOUSE, patches: [{ ...RIGHT, strip: 2 }, { ...PANEL, strip: 0 }] })))) as Building;
  assert.deepEqual(kept.patches, [{ ...RIGHT, strip: 2 }, PANEL]);
  const no = (more: object, words: RegExp, house: object = {}) => assert.throws(() => validateBuilding({ ...HOUSE, ...house, patches: [{ ...RIGHT, ...more }] }), words);
  no({ colour: 'red' }, /does not know/);
  no({ wall: 'roof' }, /choose the front, back/);
  no({ texture: 'velvet' }, /choose a material/);
  no({ end: 170 }, /past the end of the front wall: keep it from 0 to 160 mm/);
  no({ start: -1 }, /past the end/);
  no({ to: 80 }, /higher than its wall: keep it from 0 to 70 mm/);
  no({ start: 160 }, /ends before it starts/);
  no({ from: 70 }, /top under its foot/);
  no({ start: 159.5 }, /at least 1 mm/);
  no({ start: NaN }, /a start and an end/);
  no({ strip: 11 }, /0 to 10 mm wide/);
  no({}, /container/, { container: 'steel', openings: [] });
  no({}, /need solid walls/, { wallStyle: 'braced', openings: [] });
  assert.throws(() => validateBuilding({ ...HOUSE, patches: [RIGHT, { ...PANEL, wall: 'front' }] }), /Patch 2 lies over patch 1 on the front wall/);
  assert.throws(() => validateBuilding({ ...HOUSE, patches: Array(13).fill(RIGHT) }), /at most 12 patches/);
  assert.throws(() => validateBuilding({ ...HOUSE, patches: 'x' }), /at most 12 patches/);
  for (const bad of ['x', [null], [3], {}]) assert.throws(() => validateBuilding({ ...HOUSE, upper: [{ height: 60, openings: [], patches: bad }] }), /[Pp]atch.*storey 2/);
  // Touching is no overlap; the same place on another wall neither.
  validateBuilding({ ...HOUSE, patches: [RIGHT, { ...RIGHT, start: 0, end: 80 }, { ...RIGHT, wall: 'back' }] });
});

test('uneven faces are held to the wall for a patch too', () => {
  assert.throws(() => validateBuilding({ ...HOUSE, wallTexture: 'plain', thickness: { wall: 2 }, textureRelief: 0.9, patches: [{ ...RIGHT, texture: 'brick' }] }), /[Uu]neven faces/);
});

test('the places offered fit any wall, and halves meet', () => {
  for (const [L, H] of [[160, 70], [101.37, 43.28], [33.3, 21.1]]) {
    const [l, r, u, d] = ['left', 'right', 'upper', 'lower'].map((id) => patchPlace(id, L, H));
    assert.deepEqual([l.start, l.end, r.end, u.to, d.from], [0, r.start, L, H, 0]);
    assert.equal(u.from, d.to);
  }
});

test('the view gets the face, the joints and the grain of a patch by their own marks, and a wide strip as trim', () => {
  built({ ...HOUSE, lean: 0, patches: [{ ...RIGHT, strip: 3 }, { ...RIGHT, texture: 'block', start: 0, end: 30 }] }, (parts) => {
    const mesh = front(parts).solid.getMesh(), j = jointMarks(mesh)!;
    assert.equal(j.kind, 'brick');
    assert.deepEqual([...j.patches!].sort(), ['block', 'boards']);
    const n = j.patches!.indexOf('boards'), area = new Map<number, number>();
    for (let t = 0; t < j.marks.length; t++) {
      const v = [0, 1, 2].map((k) => mesh.triVerts[3 * t + k] * 3);
      const p = v.map((i) => [...mesh.vertProperties.subarray(i, i + 3)]);
      // Only what lies in the outside face.
      if (p.some((q) => q[1] > 0.001)) continue;
      const a = Math.abs((p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) - (p[1][2] - p[0][2]) * (p[2][0] - p[0][0])) / 2, mark = j.marks[t];
      area.set(mark, (area.get(mark) ?? 0) + a);
      const x = (p[0][0] + p[1][0] + p[2][0]) / 3;
      if (mark === PATCH_MARK + 3 * n) assert.ok(x > 81.4, 'the face of the boards lies right of the strip: ' + x);
      if (mark === 0) assert.ok(x > 29.9 && x < 78.6 || p.every((q) => q[2] < 10.001), 'the bricks lie between: ' + x);
    }
    assert.ok(area.get(PATCH_MARK + 3 * n)! > 2000 && area.get(TRIM_MARK)! > 110, JSON.stringify([...area]));
    assert.ok(j.marks.includes(PATCH_MARK + 3 * n + 1), 'its joints');
  });
  // Sloping planks and a wall that leans out keep their marks; a plain wall is plain round its patch.
  built({ ...HOUSE, openings: [], wallTexture: 'plain', lean: 8, patches: [{ ...RIGHT, texture: 'planks' }] }, (parts) => {
    const j = jointMarks(front(parts).solid.getMesh())!;
    assert.deepEqual([j.surface, j.kind, j.patches], ['wall', 'plain', ['planks']]);
    assert.ok(j.marks.includes(PATCH_MARK) && j.marks.includes(PATCH_MARK + 1) && j.marks.includes(PATCH_MARK + 2));
  });
});

test('a patch is painted by its material whatever the walls are painted, and listed for painting', () => {
  built({ ...HOUSE, lowerTexture: 'stone', lowerHeight: 15, patches: [RIGHT, PANEL] }, (parts) => {
    const kit = parts.map((p) => ({ id: p.id, name: p.name, role: p.role, joints: jointMarks(p.solid.getMesh()) }));
    const wall = kit.find((p) => p.id === 'front')!;
    for (const set of ['material', 'racing']) assert.equal(buildingPaint(setColours(set), kit)(wall)!.patches![0].face, WALL_MATERIALS.boards.face, set);
    // Of the wall's own bricks it is painted with them.
    const same = { ...wall, joints: { ...wall.joints!, patches: ['brick', 'stone'] } }, paint = buildingPaint({ ...setColours('racing'), set: 'custom', band: 0x123456 })(same)!;
    assert.deepEqual(paint.patches!.map((p) => p.face), [paint.face, 0x123456]);
    const list = paintList(setColours('material'), kit).join('\n');
    assert.match(list, /- Patches on the walls, boards \(1 part\)/);
    assert.match(list, /- Patches on the walls, smooth: #/);
  });
});

test('a break in a patch follows the patch and shows its bricks', () => {
  const b = { ...HOUSE, openings: [], wallTexture: 'planks', patches: [{ ...RIGHT, texture: 'brick' }], damage: [{ wall: 'front', at: 120, width: 40, depth: 30, kind: 'hole', storey: 0, above: 15, edge: 'bricks', skin: 5, rubble: 20, number: 1 }, { wall: 'back', at: 80, width: 50, depth: 30, kind: 'hole', storey: 0, above: 15, edge: 'bricks', skin: 0, rubble: 0, number: 2 }] };
  for (const scale of [24, 32, 43, 64] as const)
    built(scaleBuilding(validateBuilding({ ...b, patches: [...b.patches, { ...RIGHT, wall: 'back', texture: 'stone' }] }), scale), (parts) => {
      checkKit(parts, { width: 260, depth: 260, margin: 0 }, 'broken 1:' + scale + ' ');
      const j = jointMarks(front(parts).solid.getMesh())!;
      assert.deepEqual([j.kind, j.patches, j.accents], ['planks', ['brick'], undefined], 'no bricks of another colour behind bricks');
      const heap = jointMarks(front(parts, 'rubble-1').solid.getMesh());
      assert.equal(heap!.kind, 'brick');
    });
});

test('a break in a patch of bricks over a band runs along its rows', () => {
  const b = { ...HOUSE, openings: [], wallTexture: 'planks', lowerTexture: 'stone', lowerHeight: 18, patches: [{ ...RIGHT, texture: 'brick', from: 18 }] };
  const wall = (damage: object[]) => built({ ...b, damage }, (parts) => front(parts).solid.translate([0, 0, 0]));
  const before = wall([]), after = wall([{ wall: 'front', at: 120, width: 40, depth: 26, kind: 'hole', storey: 0, above: 28, edge: 'bricks', skin: 0, rubble: 0, number: 1 }]);
  const gone = before.subtract(after), { min, max } = gone.boundingBox();
  for (const z of [min[2], max[2]]) { const rows = (z - 28) / 3.4; assert.ok(Math.abs(rows - Math.round(rows)) < 0.01, 'on a row: ' + rows); }
  [before, after, gone].forEach((s) => s.delete());
});

test('a wall with a patch longer than the plate is cut, its seam straight through the patch', () => {
  const long = { ...HOUSE, width: 300, openings: [], patches: [{ ...RIGHT, start: 120, end: 180, from: 15, to: 50 }] };
  const whole = built(long, (parts) => front(parts).solid.volume(), null);
  built(long, (parts) => {
    checkKit(parts, PLATE);
    const pieces = parts.filter((p) => /^front-\d$/.test(p.id));
    assert.equal(pieces.length, 2);
    assert.ok(Math.abs(pieces.reduce((s, p) => s + p.solid.volume(), 0) - whole) < 0.01 * whole);
    // The left piece ends in one line over the height of the patch.
    const ends = [20, 30, 40, 45].map((z) => { const box = wasm.Manifold.cube([400, 20, 0.2]).translate([-50, -5, 10 + z]), q = pieces[0].solid.intersect(box), x = q.boundingBox().max[0]; box.delete(); q.delete(); return x; });
    assert.ok(Math.max(...ends) - Math.min(...ends) < 0.01, String(ends));
  });
});

test('another size and low relief take the patches along', () => {
  const wide = resizeWalls(validateBuilding({ ...HOUSE, patches: [RIGHT, PANEL] }) as Building, 200, 90);
  assert.deepEqual(wide.dropped, []);
  assert.deepEqual((wide.building as Building).patches.map((p) => [p.start, p.end]), [[100, 200], [62.5, 125]]);
  // One too narrow on a shorter wall goes, and is named.
  const short = resizeWalls(validateBuilding({ ...HOUSE, patches: [RIGHT, { ...PANEL, end: 51.2 }] }) as Building, 100, 90);
  assert.deepEqual([short.dropped, (short.building as Building).patches.length], [['a patch on a wall'], 1]);
  const flat = lowRelief(validateBuilding({ ...HOUSE, patches: [RIGHT, PANEL, { ...RIGHT, wall: 'left', start: 50, end: 100 }] }) as Building);
  assert.deepEqual((flat.building as Building).patches.map((p) => p.wall), ['front']);
  assert.ok(flat.dropped.includes('patches on the other walls'));
});

test('the smallest patch, one over a whole wall and one a hair from the end all come out whole', () => {
  const each = [{ start: 40, end: 41, from: 30, to: 31 }, { start: 0, end: 160, from: 0, to: 70 }, { start: 0.3, end: 159.8, from: 0.2, to: 69.9 }, { start: 5, end: 20, from: 5, to: 20, strip: 10 }];
  for (const texture of ['brick', 'planks', 'stone'])
    for (const place of each)
      for (const scale of [32, 64] as const)
        built(scaleBuilding(validateBuilding({ ...HOUSE, wear: 20, wallTexture: 'block', patches: [{ wall: 'front', texture, ...place }] }), scale), (parts) => {
          checkKit(parts, PLATE, texture + JSON.stringify(place));
          const solid = front(parts).solid, full = solid.boundingBox();
          assert.ok(solid.volume() > 0.6 * (full.max[0] - full.min[0]) * (full.max[1] - full.min[1]) * (full.max[2] - full.min[2]) * 0.8, 'the wall is there');
        });
});

test('uneven bricks of a patch are its own faces, set back within its edge', () => {
  built({ ...HOUSE, openings: [], wallTexture: 'plain', textureRelief: 0.6, patches: [{ ...PANEL, wall: 'front', texture: 'brick' }] }, (parts) => {
    checkKit(parts, PLATE);
    const mesh = front(parts).solid.getMesh(), j = jointMarks(mesh)!;
    let deep = 0;
    for (let t = 0; t < j.marks.length; t++) {
      const p = [0, 1, 2].map((k) => { const i = mesh.triVerts[3 * t + k] * 3; return [...mesh.vertProperties.subarray(i, i + 3)]; });
      if (!p.every((q) => q[1] > 0.1 && q[1] < 0.7)) continue;
      deep++;
      assert.ok(j.marks[t] >= PATCH_MARK, 'a brick set back is the patch, not the wall');
    }
    assert.ok(deep > 50, String(deep));
  });
});
