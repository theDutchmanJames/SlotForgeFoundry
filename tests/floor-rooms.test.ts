// Floors of their own for storeys, rooms, balconies and sections, and how a
// building saves them; how worn it is.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, floorRooms, keepFloors, validateBuilding, type Building } from '../src/geometry/building.ts';
import { buildFootprint, validateFootprint } from '../src/geometry/footprint-building.ts';
import { buildConnected, validateConnected } from '../src/geometry/connected-building.ts';
import { roomsWithin } from '../src/geometry/floor-rooms.ts';
import { JOINT_TAGS } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { SWATCH_LINES, textureAttr, textureGroups } from '../src/texture-picker.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { RAILING_STYLES } from '../src/geometry/railing-panel.ts';
import { WALL_STONES } from '../src/geometry/free-wall.ts';
import { pictureOf } from '../src/geometry/textures/registry.ts';
import { FLOOR_TEXTURES, ROOF_TEXTURES, WALL_TEXTURES } from '../src/geometry/building-texture.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
type Part = { id: string; role: string; solid: Manifold };
// What lies on each floor: the textures whose joints are in it and the box they fill on the plan; its volume and pieces.
const floorsOf = (parts: Part[]) => {
  try {
    return Object.fromEntries(
      parts.filter((p) => ['buildingBase', 'floor'].includes(p.role)).map((p) => {
        const mesh = p.solid.getMesh(), kinds: Record<string, number[]> = {};
        for (let r = 0; r < mesh.runOriginalID.length; r++) {
          const tag = JOINT_TAGS.get(mesh.runOriginalID[r]);
          if (tag?.surface !== 'floor' || tag.mark !== 1) continue;
          const box = (kinds[tag.kind] ??= [Infinity, Infinity, -Infinity, -Infinity]);
          for (let i = mesh.runIndex[r]; i < mesh.runIndex[r + 1]; i++) {
            const v = mesh.triVerts[i] * mesh.numProp, x = mesh.vertProperties[v], y = mesh.vertProperties[v + 1];
            box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
          }
        }
        return [p.id, { kinds, volume: p.solid.volume(), pieces: p.solid.decompose().length }];
      }),
    );
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const box = (input: object) => validateBuilding(input) as Building;
const HOUSE = { width: 200, depth: 140, door: 'none', floorTexture: 'slabs', partitions: [{ storey: 0, x0: 100, y0: 3.5, x1: 100, y1: 136.5, door: null }], upper: [{ height: 50, balcony: 20 }] };

test('rooms: what the walls part, numbered from the front left; a short partition parts nothing', () => {
  assert.equal(roomsWithin([0, 0, 100, 60], []).length, 1);
  const across = roomsWithin([0, 0, 100, 60], [[0, 29, 100, 31], [49, 31, 51, 60]]);
  assert.deepEqual(across.map((r) => [r.n, r.at]), [[1, [50, 14.5]], [2, [24.5, 45.5]], [3, [75.5, 45.5]]]);
  assert.equal(roomsWithin([0, 0, 100, 60], [[49, 0, 51, 40]]).length, 1, 'a way round its end');
  assert.equal(roomsWithin([0, 0, 100, 60], [[49, 1, 51, 58.5]]).length, 2, 'a gap at its end is no way through');
  // Round a corner: the number still stands inside the room.
  const L = roomsWithin([0, 0, 100, 60], [[60, 20, 62, 60], [60, 18, 100, 20]]);
  assert.equal(L.length, 2);
  for (const r of L) assert.ok(r.rects.some(([x0, y0, x1, y1]) => r.at[0] > x0 && r.at[0] < x1 && r.at[1] > y0 && r.at[1] < y1), 'room ' + r.n);
  // Dividing walls part the ground floor only.
  const b = box({ width: 240, depth: 100, rooms: { along: 'width', sizes: [80, 80, 80] }, doorWidth: 60, upper: [{ height: 40 }] });
  assert.deepEqual([floorRooms(b, 0).length, floorRooms(b, 1).length], [3, 1]);
});

test('a building without floors of its own is saved and built as before', () => {
  const b = box({ upper: [{ height: 40 }] });
  assert.deepEqual([b.floorTexture, b.floorTextures, b.upper[0].floorTexture, b.upper[0].floorTextures], ['plain', {}, '', {}]);
  assert.equal(validateFootprint({ upper: [{ height: 40 }] }).upper[0].floorTexture, '');
  assert.equal(validateConnected({}).sections[0].floorTexture, '');
  // Chosen the same as the rest, it is cut just the same.
  const plain = floorsOf(buildGarage(wasm, HOUSE, null) as Part[]);
  const same = floorsOf(buildGarage(wasm, { ...HOUSE, floorTextures: { 1: 'slabs' }, upper: [{ height: 50, balcony: 20, floorTexture: 'slabs', floorTextures: { balcony: 'slabs' } }] }, null) as Part[]);
  assert.deepEqual(same, plain);
});

test('floors are checked, and go with the room or the balcony they are for', () => {
  assert.throws(() => box({ ...HOUSE, floorTextures: { 1: 'marble' } }), /floor texture/);
  assert.throws(() => box({ ...HOUSE, floorTextures: { attic: 'tiles' } }), /room or a balcony/);
  assert.throws(() => box({ ...HOUSE, floorTextures: ['tiles'] }), /not readable/);
  assert.throws(() => box({ ...HOUSE, upper: [{ height: 50, floorTexture: 'marble' }] }), /floor texture/);
  assert.throws(() => validateFootprint({ upper: [{ height: 40, floorTexture: 'marble' }] }), /floor texture/);
  const conn = validateConnected({});
  assert.throws(() => validateConnected({ ...conn, sections: conn.sections.map((s) => ({ ...s, floorTexture: 'marble' })) }), /floor texture/);
  const b = box({ ...HOUSE, floorTextures: { 1: 'tiles', 2: 'boards', 3: 'flags' }, upper: [{ height: 50, floorTexture: 'boards', floorTextures: { balcony: 'flags' } }] });
  assert.deepEqual(b.floorTextures, { 1: 'tiles', 2: 'boards' }, 'there is no third room');
  assert.deepEqual([b.upper[0].floorTexture, b.upper[0].floorTextures], ['boards', {}], 'nor a balcony');
  assert.deepEqual(box(JSON.parse(JSON.stringify(b))), b, 'saved and opened');
  const small = box(scaleBuilding(b, 64));
  assert.deepEqual(small.floorTextures, b.floorTextures, 'kept at another scale');
});

test('each room, storey and balcony has its own floor, each part in one piece', () => {
  const f = floorsOf(buildGarage(wasm, { ...HOUSE, floorTextures: { 2: 'tiles' }, upper: [{ height: 50, balcony: 20, floorTexture: 'boards', floorTextures: { balcony: 'flags' } }] }, null) as Part[]);
  assert.deepEqual(Object.keys(f.base.kinds).sort(), ['slabs', 'tiles']);
  assert.ok(f.base.kinds.slabs[2] < 100 && f.base.kinds.tiles[0] > 100, 'each on its side of the partition');
  assert.deepEqual(Object.keys(f.floor2.kinds).sort(), ['boards', 'flags']);
  assert.ok(f.floor2.kinds.flags[3] < 0 && f.floor2.kinds.boards[1] > 0, 'the balcony in front of the wall');
  for (const [id, p] of Object.entries(f)) assert.equal(p.pieces, 1, id);
  // A smooth room in a tiled building, and a tiled one in a smooth building.
  const smooth = floorsOf(buildGarage(wasm, { ...HOUSE, floorTextures: { 1: 'plain' } }, null) as Part[]);
  assert.ok(smooth.base.kinds.slabs[0] > 100);
  const one = floorsOf(buildGarage(wasm, { ...HOUSE, floorTexture: 'plain', floorTextures: { 1: 'tiles' } }, null) as Part[]);
  assert.deepEqual(Object.keys(one.base.kinds), ['tiles']);
  assert.deepEqual(one.floor2.kinds, {});
  // Every room its own, dividing walls and a partition set back on a smaller storey.
  const all = floorsOf(buildGarage(wasm, { width: 240, depth: 100, door: 'none', rooms: { along: 'width', sizes: [80, 80, 80] }, floorTextures: { 1: 'tiles', 2: 'boards', 3: 'brick' }, partitions: [{ storey: 1, x0: 33.5, y0: 60, x1: 206.5, y1: 60, door: null }], upper: [{ height: 45, width: 180, depth: 80, x: 30, y: 20, floorTextures: { 2: 'tiles' } }] }, null) as Part[]);
  assert.deepEqual(Object.keys(all.base.kinds).sort(), ['boards', 'brick', 'tiles']);
  assert.deepEqual(Object.keys(all.floor2.kinds), ['tiles']);
  assert.ok(all.floor2.kinds.tiles[1] > 60, 'behind its partition');
  for (const [id, p] of Object.entries(all)) assert.equal(p.pieces, 1, id);
});

test('a storey of a shaped building and a part of a connected one have their own floor', () => {
  const f = floorsOf(buildFootprint(wasm, { shape: 'L', floorTexture: 'slabs', upper: [{ height: 40, floorTexture: 'boards' }, { height: 40 }] }, null) as Part[]);
  assert.deepEqual([Object.keys(f.base.kinds), Object.keys(f['floor-2'].kinds), Object.keys(f['floor-3'].kinds)], [['slabs'], ['boards'], ['slabs']]);
  const conn = validateConnected({ floorTexture: 'slabs' });
  const c = floorsOf(buildConnected(wasm, { ...conn, sections: conn.sections.map((s, i) => ({ ...s, floorTexture: i ? 'boards' : '' })) }, null) as Part[]);
  assert.deepEqual(Object.keys(c.base.kinds).sort(), ['boards', 'slabs']);
  assert.ok(c.base.kinds.slabs[3] <= 120 && c.base.kinds.boards[1] >= 120, 'the wing behind the hall');
  assert.equal(c.base.pieces, 1);
});

test('a building has the same rooms at every scale', () => {
  // A partition that stops 4.8 mm short of the back wall leaves a way through; one that stops 2 mm short does not.
  for (const [end, rooms] of [[111.7, 1], [114.5, 2]]) {
    const b = box({ width: 300, depth: 120, door: 'none', partitions: [{ storey: 0, x0: 150, y0: 3.5, x1: 150, y1: end, door: null }] });
    for (const scale of [32, 24, 43, 64] as const) { const s = box(scaleBuilding(b, scale)); assert.equal(withBuilding(s, () => floorRooms(s, 0)).length, rooms, end + ' at 1:' + scale); }
  }
});

test('a partition that comes or goes leaves the floors where they were', () => {
  const b = box({ ...HOUSE, floorTextures: { 1: 'tiles', 2: 'boards' } });
  const front = { storey: 0, x0: 3.5, y0: 40, x1: 98.7, y1: 40, door: null };
  const more = keepFloors(b, { ...b, partitions: [...b.partitions, front] });
  assert.deepEqual(Object.values(more.floorTextures).sort(), ['boards', 'tiles', 'tiles'], 'both halves keep the floor');
  const c = box(more), right = floorRooms(c, 0).find((r) => r.at[0] > 100)!;
  assert.equal(c.floorTextures[right.n], 'boards');
  assert.deepEqual(box(keepFloors(c, { ...c, partitions: c.partitions.slice(0, 1) })).floorTextures, { 1: 'tiles', 2: 'boards' });
  // The last wall gone: the floor of the largest room is the building's, and the storey above, with its balcony, keeps what it had.
  const bare = box(keepFloors(c, { ...c, partitions: [] }));
  assert.deepEqual([bare.floorTextures, bare.floorTexture, bare.upper[0].floorTexture], [{}, 'boards', 'slabs']);
  // Rooms of one size: the wall between them stood where the middle of the new room is.
  const wall = (x: number, storey = 0) => ({ storey, x0: x, y0: 3.5, x1: x, y1: 116.5, door: null });
  const d = box({ width: 300, depth: 120, door: 'none', floorTexture: 'boards', partitions: [wall(100), wall(200)], floorTextures: { 1: 'tiles', 2: 'tiles', 3: 'slabs' } });
  assert.deepEqual(box(keepFloors(d, { ...d, partitions: [d.partitions[1]] })).floorTextures, { 1: 'tiles', 2: 'slabs' });
  const both = box({ width: 300, depth: 120, door: 'none', floorTexture: 'boards', partitions: [wall(150), wall(150, 1)], floorTextures: { 1: 'checkers', 2: 'checkers' }, upper: [{ height: 45, balcony: 15, floorTextures: { 1: 'slabs', 2: 'slabs' } }] });
  const open = box(keepFloors(both, { ...both, partitions: [both.partitions[1]] }));
  assert.deepEqual([open.floorTexture, open.floorTextures, open.upper[0].floorTexture, open.upper[0].floorTextures], ['checkers', {}, 'boards', { 1: 'slabs', 2: 'slabs' }]);
  const up = box(keepFloors(both, { ...both, partitions: [both.partitions[0]] }));
  assert.deepEqual([up.floorTexture, up.floorTextures, up.upper[0].floorTexture, up.upper[0].floorTextures], ['boards', { 1: 'checkers', 2: 'checkers' }, 'slabs', { balcony: 'boards' }]);
  // Moved, or not to be built: as it was.
  assert.deepEqual(keepFloors(b, { ...b, partitions: [{ ...b.partitions[0], x0: 60, x1: 60 }] }).floorTextures, b.floorTextures);
  const wrong = { ...b, width: NaN };
  assert.equal(keepFloors(b, wrong), wrong);
});

test('wear is saved with every kind that has it, and checked', () => {
  for (const kind of [undefined, 'footprint', 'sections', 'freewall', 'huntingtower', 'archhouse', 'tunnelportal', 'levelcrossing', 'openpits', 'carshelter', 'hangar', 'roundtower', 'trackbridge', 'pitmodule', 'pitbays', 'controltower', 'curvedhut', 'brickhut']) {
    const b = (kind ? { kind } : {}) as object;
    const checked = validateBuilding({ ...b, wear: 35 }) as { wear?: number };
    assert.equal(checked.wear, 35, String(kind));
    assert.equal((validateBuilding(b) as { wear?: number }).wear, 0, String(kind));
    assert.throws(() => validateBuilding({ ...b, wear: 101 }), /Wear must be between 0 and 100/);
  }
});

test('the menus: every texture under a heading once, plain first', () => {
  for (const [place, list, titles] of [['wall', WALL_TEXTURES, ['', 'Brick', 'Stone', 'Concrete and render', 'Tiles', 'Metal', 'Wood']], ['loose', WALL_STONES, ['', 'Brick', 'Stone', 'Concrete and render', 'Tiles', 'Metal', 'Wood']], ['floor', FLOOR_TEXTURES, ['', 'Workshop', 'Indoors', 'Outdoors']], ['roof', ROOF_TEXTURES, ['', 'Tiles and slates', 'Metal', 'Wood and thatch']]] as const) {
    const groups = textureGroups([['', 'Same as the rest'], ...list], place);
    assert.deepEqual(groups.map((g) => g.title).filter((t) => !(titles as readonly string[]).includes(t)), [], place);
    assert.deepEqual(groups.flatMap((g) => g.items.map(([id]) => id)).sort(), ['', ...list.map(([id]) => id)].sort(), place);
    assert.deepEqual(groups[0].items.map(([id]) => id), ['', 'plain']);
    // Every one with a picture of its own.
    for (const [id] of list) assert.ok(id === 'plain' || SWATCH_LINES[id] || pictureOf(id) || place === 'floor', place + ' ' + id);
  }
  // A wall of its own has concrete panels, a building metal ones.
  const under = (place: 'wall' | 'loose', list: readonly (readonly string[])[], id: string) => textureGroups(list, place).find((g) => g.items.some((o) => o[0] === id))!.title;
  assert.deepEqual([under('wall', WALL_TEXTURES, 'panels'), under('loose', WALL_STONES, 'panels'), under('loose', WALL_STONES, 'rock')], ['Metal', 'Concrete and render', 'Stone']);
});

test('the lists of the kinds say what they are for: walls, roofs and walls of their own get pictures', () => {
  const said: Record<string, string> = {};
  for (const [kind, r] of Object.entries(RALLY_KINDS)) for (const [key, , type] of r.fields) if (textureAttr(type)) said[kind + ' ' + key] = /"(\w+)"/.exec(textureAttr(type))![1];
  for (const [field, place] of [['huntingtower roof', 'roof'], ['levelcrossing roof', 'roof'], ['carshelter roof', 'roof'], ['huntingtower walls', 'wall'], ['hangar walls', 'wall'], ['trackbridge sides', 'wall'], ['freewall texture', 'loose']]) assert.equal(said[field], place, field);
  assert.equal(textureAttr(RAILING_STYLES), '');
});
