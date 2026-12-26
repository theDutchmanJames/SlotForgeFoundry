// A building in its colours: the joints of its textures found in its parts,
// and each part painted by what it is made of or in a set chosen for it.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage } from '../src/geometry/building.ts';
import { FLOOR_MARK, FLOOR_TEXTURES, WALL_TEXTURES, jointMarks } from '../src/geometry/building-texture.ts';
import { COLOUR_SETS, FLOOR_MATERIALS, WALL_MATERIALS, ROOF_MATERIALS, buildingPaint, paintList, partColours, checkColours, setColours, hexText, textHex, type PaintedPart } from '../src/building-colours.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';

const wasm = await Module();
wasm.setup();
const marked = (building: unknown) => {
  const parts = buildGarage(wasm, building, null);
  try {
    return parts.map((p) => ({ id: p.id, role: p.role, joints: jointMarks(p.solid.getMesh()) }));
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};

test('the joints of a brick wall and a tiled roof are found in their parts, and nowhere else', () => {
  const parts = marked({ width: 100, depth: 80, door: 'none', wallTexture: 'brick', wallTextures: { back: 'planks' }, roof: 'gable', roofTexture: 'tile' });
  const by = Object.fromEntries(parts.map((p) => [p.id, p]));
  assert.equal(by.front.joints!.kind, 'brick');
  assert.equal(by.front.joints!.surface, 'wall');
  assert.equal(by.back.joints!.kind, 'planks');
  const roof = parts.find((p) => p.role === 'roof')!;
  assert.equal(roof.joints!.kind, 'tile');
  assert.equal(roof.joints!.surface, 'roof');
  // Some of a wall is joint, most of it face.
  const m = by.front.joints!.marks;
  const joint = m.filter((v) => v === 1).length;
  assert.ok(joint > 0 && joint < m.length);
  // The base has no joints.
  assert.equal(parts.find((p) => p.role === 'buildingBase')!.joints, null);
});

test('a plain building has no joints to shade', () => {
  for (const p of marked({ width: 80, depth: 60, door: 'none' })) assert.equal(p.joints, null, p.id);
});

test('colours by material: bricks red with light mortar, a tiled roof terracotta, doors and trim their own', () => {
  const paint = buildingPaint(setColours('material'));
  const wall = paint({ role: 'wall', joints: { surface: 'wall', kind: 'brick' } } as PaintedPart)!;
  assert.equal(wall.face, WALL_MATERIALS.brick.face);
  assert.equal(wall.joint, WALL_MATERIALS.brick.joint);
  assert.equal(paint({ role: 'roof', joints: { surface: 'roof', kind: 'tile' } } as PaintedPart)!.face, ROOF_MATERIALS.tile.face);
  assert.equal(paint({ role: 'roof' } as PaintedPart)!.face, ROOF_MATERIALS.plain.face);
  assert.equal(paint({ role: 'wall' } as PaintedPart)!.face, WALL_MATERIALS.plain.face);
  assert.equal(paint({ role: 'door' } as PaintedPart)!.face, setColours('material').doors);
  assert.equal(paint({ role: 'frame' } as PaintedPart)!.face, setColours('material').trim);
  assert.equal(paint({ role: 'buildingBase' } as PaintedPart)!.face, setColours('material').base);
  // A prop keeps its role colour.
  assert.equal(paint({ role: 'body' } as PaintedPart), null);
});

test('a colour chosen for the walls: mortar stays light round bricks, other joints are a shade of it', () => {
  const paint = buildingPaint({ ...setColours('material'), set: 'custom', walls: 0xc9a86a });
  const brick = paint({ role: 'wall', joints: { surface: 'wall', kind: 'brick' } } as PaintedPart)!;
  assert.equal(brick.face, 0xc9a86a);
  assert.equal(brick.joint, WALL_MATERIALS.brick.joint);
  const planks = paint({ role: 'wall', joints: { surface: 'wall', kind: 'planks' } } as PaintedPart)!;
  assert.equal(planks.face, 0xc9a86a);
  assert.ok(planks.joint! < 0xc9a86a && planks.joint !== WALL_MATERIALS.planks.joint);
});

test('a stepped gable is built of what most walls are', () => {
  const parts = [
    { id: 'front', role: 'wall', joints: { surface: 'wall', kind: 'brick' } },
    { id: 'back', role: 'wall', joints: { surface: 'wall', kind: 'brick' } },
    { id: 'gable-front', role: 'wall' },
  ];
  assert.equal(buildingPaint(setColours('material'), parts)(parts[2])!.face, WALL_MATERIALS.brick.face);
});

test('colours as kept are put right; every set gives every surface a colour', () => {
  assert.deepEqual(checkColours(null), setColours('material'));
  assert.equal(checkColours({ set: 'nonsense' }).set, 'material');
  assert.equal(checkColours({ set: 'custom', doors: 'red' }).doors, setColours('material').doors);
  assert.equal(checkColours({ trim: null }).trim, setColours('material').trim, 'only walls and roof follow their textures');
  for (const [id] of COLOUR_SETS) {
    const c = setColours(id);
    for (const key of ['trim', 'doors', 'base'] as const) assert.ok(Number.isInteger(c[key]), id + ' ' + key);
    assert.deepEqual(checkColours(c), c);
  }
  assert.equal(hexText(0x0a0b0c), '#0a0b0c');
  assert.equal(textHex('#A4533C'), 0xa4533c);
  assert.equal(textHex('red'), null);
});

test('textured standard buildings have joints to shade in their walls', () => {
  // A few with textures: their walls have joints to shade.
  for (const id of ['hut-brick', 'timber-cottage', 'canal-house']) {
    const p = BUILDING_PRESETS.find((q) => q.id === id);
    assert.ok(marked(p!.building).some((q) => q.joints?.surface === 'wall'), id);
  }
});

test('a base with a floor of its own in a room shows and lists both floors', () => {
  const parts = buildGarage(wasm, { width: 120, depth: 120, door: 'none', floorTexture: 'boards', partitions: [{ storey: 0, x0: 60, y0: 3.5, x1: 60, y1: 116.5, door: null }], floorTextures: { 2: 'checkers' } } as never);
  const painted = parts.map((p) => { const joints = jointMarks(p.solid.getMesh()); p.solid.delete(); return { id: p.id, role: p.role, joints }; }) as PaintedPart[];
  const base = painted.find((p) => p.id === 'base')!, joints = base.joints!;
  assert.deepEqual([joints.kind, ...(joints.floors ?? [])].sort(), ['boards', 'checkers']);
  // Each has marks of its own, and a colour for each of them.
  const paint = buildingPaint(null, painted)(base)!, marks = new Set(joints.marks);
  assert.ok(marks.has(4) && marks.has(FLOOR_MARK + 1));
  assert.deepEqual([paint.floor!.face, paint.floors![0].face].sort(), [FLOOR_MATERIALS.boards.face, FLOOR_MATERIALS.checkers.face].sort());
  for (const m of marks) if (m >= FLOOR_MARK) assert.ok(paint.floors![Math.floor((m - FLOOR_MARK) / 3)], 'mark ' + m);
  const list = paintList(null, painted);
  assert.equal(list.filter((l) => l.startsWith('- Floors, ')).length, 2);
  // Its second colour is a tile, not a joint.
  assert.match(list.find((l) => l.includes('checkerboard'))!, /every other tile/);
  assert.match(list.find((l) => l.includes('floorboards'))!, /thin wash/);
});

test('the paint list says what a second colour is for, and works light joints in', () => {
  const line = (kind: string, surface: string, role: string) => paintList(null, [{ id: 'x', role, joints: { surface, kind } }]).find((l) => l.includes('paint them'))!;
  assert.match(line('baylines', 'floor', 'buildingBase'), /then paint the lines and the numbers #E3B32C/);
  assert.match(line('grasspavers', 'floor', 'buildingBase'), /paint the grass/);
  assert.match(line('mosaicwall', 'wall', 'wall'), /into the joints and wipe/);
  assert.match(line('planks', 'wall', 'wall'), /thin wash/);
  for (const [id] of [...WALL_TEXTURES, ...FLOOR_TEXTURES]) assert.ok(id === 'plain' || WALL_MATERIALS[id] || FLOOR_MATERIALS[id], id);
});

test('half-timbering has dark beams on plaster, and the colour of the walls goes on the plaster', () => {
  const wall = (joints: object) => [{ id: 'front', name: 'Front wall', role: 'wall', joints: { surface: 'wall', ...joints } }] as unknown as PaintedPart[], plain = wall({ kind: 'timber' });
  for (const [walls, plaster] of [[null, 0xe9e2d2], [0xd8b46a, 0xd8b46a]] as const) {
    const colours = { set: 'custom', walls }, shown = buildingPaint(colours, plain)(plain[0])!, one = partColours(colours, plain).get('front')!;
    assert.deepEqual([shown.face, shown.joint], [0x4b3a2c, plaster], 'in the view: the beams stand proud');
    assert.deepEqual([one.face, one.joint], [plaster, 0x4b3a2c], 'as one colour, in a 3MF: the plaster');
    assert.ok(paintList(colours, plain).some((l) => l.includes('paint them ' + hexText(plaster).toUpperCase() + ', then the beams #4B3A2C')));
  }
  // The same in a band and in a patch; brick keeps its mortar.
  const mixed = wall({ kind: 'brick', band: { kind: 'timber', below: 20 }, patches: ['timber'] }), shown = buildingPaint(null, mixed)(mixed[0])!, one = partColours(null, mixed).get('front')!;
  assert.equal(shown.lower!.face, 0x4b3a2c);
  assert.deepEqual([one.band!.face, one.patches![0].face, one.patches![0].joint], [0xe9e2d2, 0xe9e2d2, 0x4b3a2c]);
});
