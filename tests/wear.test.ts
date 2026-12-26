// Wear on any texture: it takes away more as it rises, never through a wall,
// in one piece, the same every time, and is kept with the building.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, printPose, validateBuilding } from '../src/geometry/building.ts';
import { floorPolygons, jointPolygons, unitsOf } from '../src/geometry/building-texture.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { boundsOf, type Place } from '../src/geometry/textures/pattern.ts';
import { wearLayers } from '../src/geometry/textures/wear.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const window1 = { wall: 'front', type: 'window', at: 40, width: 20, height: 20, sill: 20, frame: true };
const box = { width: 100, depth: 80, height: 60, roof: 'gable', door: 'none', openings: [window1], quoins: true, ridgeTiles: true };
const foot = { kind: 'footprint', shape: 'L', width: 120, depth: 110, wing: 50, roofShape: 'hip', ridgeTiles: true, quoins: true };
const hall = { id: 's1', name: 'Hall', width: 100, depth: 80, height: 50, roofType: 'gable' };
const sect = { kind: 'sections', ridgeTiles: true, quoins: true, sections: [hall] };
/** A building of a kind with a texture on its walls, its roof or its floors. */
const textured = (kind: string, where: string, id: string): object => {
  if (kind === 'loose') return { kind: 'freewall', length: 150, texture: id };
  if (where === 'floor') return { ...(kind === 'box' ? { ...box, upper: [{ height: 40 }] } : kind === 'foot' ? foot : sect), floorTexture: id };
  if (where === 'roof') return { ...(kind === 'box' ? box : kind === 'foot' ? foot : sect), roofTexture: id };
  return kind === 'sect' ? { ...sect, sections: [{ ...hall, wallTexture: id }] } : { ...(kind === 'box' ? box : foot), wallTexture: id };
};
const at = (b: object, scale: number) => validateBuilding(scale === 32 ? b : scaleBuilding(validateBuilding(b), 64)) as object;
type Parts = { id: string; name: string; role: string; solid: Manifold }[];
const build = <T>(b: object, look: (parts: Parts) => T): T => {
  const parts = buildGarage(wasm, b) as Parts;
  try {
    return look(parts);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const pieces = (s: Manifold) => {
  const all = s.decompose(), n = all.length;
  all.forEach((q) => q.delete());
  return n;
};

test('the units wear works on lie between the joints', () => {
  const s = { textureScale: 100, textureJoint: 0.6 };
  const cases: [string, Place, number[][]][] = [
    ...['brick', 'block', 'ashlar', 'stone', 'glazed', 'panels', 'planks'].map((kind): [string, Place, number[][]] => [kind, 'wall', jointPolygons(kind, [0, 160], [6, 70], s, 11).map(boundsOf)]),
    ...['tiles', 'slabs', 'boards', 'flags', 'brick'].map((kind): [string, Place, number[][]] => [kind, 'floor', floorPolygons(kind, [0, 160], [6, 70], s, 11).map(boundsOf)]),
  ];
  for (const [kind, place, joints] of cases) {
    const uprights = joints.filter((j) => j[2] - j[0] < 1), units = unitsOf(kind, place, [0, 160], [6, 70], 100, 11).map(boundsOf);
    assert.ok(units.length > 8, kind);
    for (const [x0, y0, x1, y1] of units) {
      const mid = (j: number[]) => (j[0] + j[2]) / 2;
      const beside = (j: number[]) => j[1] < Math.min(y1, 70) - 1e-6 && j[3] > Math.max(y0, 6) + 1e-6;
      for (const x of [x0, x1]) if (x > 0.01 && x < 159.99) assert.ok(uprights.some((j) => Math.abs(mid(j) - x) < 1e-6 && beside(j)), kind + ' ' + place + ' at ' + x);
      assert.ok(!uprights.some((j) => mid(j) > x0 + 1e-6 && mid(j) < x1 - 1e-6 && beside(j)), kind + ': a joint through it');
    }
  }
  assert.deepEqual(unitsOf('crack', 'wall', [0, 90], [0, 50], 100), []);
});

const worn = (kind: string, id: string, wear: number) => ({ ...textured(kind, 'wall', id), wear });
test('no wear is the building as it was; more wear takes away more, in one piece', () => {
  for (const [kind, id] of [['box', 'brick'], ['box', 'plain'], ['foot', 'stone'], ['sect', 'planks'], ['loose', 'drystone'], ['loose', 'plain'], ['box', 'flemish'], ['loose', 'boxprofile']]) {
    const volumes = [undefined, 0, 30, 60, 100].map((wear) =>
      build(at(wear === undefined ? textured(kind, 'wall', id) : worn(kind, id, wear), 32), (parts) => {
        for (const p of parts) assert.equal(pieces(p.solid), 1, `${kind} ${id} ${wear}: ${p.name}`);
        return parts.filter((p) => p.role === 'wall').reduce((t, p) => t + p.solid.volume(), 0);
      }),
    );
    assert.equal(volumes[0], volumes[1], kind + ' ' + id + ': none is none');
    for (const i of [2, 3, 4]) assert.ok(volumes[i] < volumes[i - 1] - 0.5, `${kind} ${id}: ${volumes.join(', ')}`);
  }
});
test('roofs and floors with a texture wear too, the same every time', () => {
  for (const [where, id] of [['roof', 'tile'], ['roof', 'slates'], ['floor', 'tiles'], ['floor', 'checkers']])
    for (const kind of ['box', 'foot', 'sect']) {
      const role = where === 'roof' ? 'roof' : 'buildingBase';
      const volume = (wear: number) => build({ ...textured(kind, where, id), wear }, (parts) => {
        for (const p of parts) assert.equal(pieces(p.solid), 1, `${kind} ${where} ${id} ${wear}: ${p.name}`);
        return parts.filter((p) => p.role === role).reduce((t, p) => t + p.solid.volume(), 0);
      });
      const [none, some] = [volume(0), volume(70)];
      assert.ok(some < none - 3, `${kind} ${where} ${id}: ${some} of ${none}`);
      assert.equal(some, volume(70));
    }
});

test('a worn wall keeps 0.8 mm behind the damage, at any thickness it is allowed at', () => {
  for (const wall of [1.2, 2, 3])
    for (const wallTexture of ['plain', 'brick', 'boxprofile']) {
      // The kernel's joints may go deeper than wear in a thin wall, so they are kept shallow here.
      const b = { ...foot, quoins: false, roofShape: 'flat', ridgeTiles: false, wall, wallTexture, textureDepth: 0.3, wear: 100 };
      build(b, (parts) => {
        for (const p of parts.filter((q) => q.role === 'wall')) {
          const lying = printPose(p as Parameters<typeof printPose>[0]), low = lying.boundingBox().min[2];
          // 0.79 mm up from its back, and at its back: the same, but for the mitres of its ends.
          const [back, behind] = [0.02, 0.79].map((z) => { const s = lying.slice(low + z), a = s.area(); s.delete(); return a; });
          const ends = 2 * 0.79 * 90;
          assert.ok(Math.abs(behind - back) < ends && behind > 0, `${wallTexture}, wall ${wall}: ${behind} of ${back}`);
          const holes = lying.slice(low + 0.79), outlines = holes.toPolygons().length;
          assert.equal(outlines, 1, wallTexture + ', wall ' + wall + ': nothing breaks through');
          holes.delete();
          lying.delete();
        }
      });
    }
  // A loose wall is worn on both faces: its middle stays whole, beside the slot of a dovetail as well.
  for (const thick of [2, 5, 8])
    build({ kind: 'freewall', length: 90, height: 30, thick, texture: 'plain', top: 'flat', pillars: false, wear: 100 }, ([p]) => {
      const middle = wasm.Manifold.cube([80, 0.8, 24]).translate([5, thick / 2 - 0.4, 1]), whole = p.solid.intersect(middle);
      assert.ok(Math.abs(whole.volume() - middle.volume()) < 0.01, thick + ' mm thick: ' + whole.volume());
      for (const s of [middle, whole]) s.delete();
    });
});

test('worn presets with a film, a lip or a sunk cornice in them once: whole, and nothing in anything else', () => {
  // A film of nothing where a wall steps back at its foot; an end dentil sunk into the next wall; a tile gone at the ridge, a lip left.
  const cases: [string, RegExp][] = [['car-wash', /^front$/], ['score-beacon', /^back$/], ['footprint-court', /^edge-[12]$/], ['classic', /^roof-(left|right)$/]];
  for (const [id, which] of cases) {
    const preset = BUILDING_PRESETS.find((p) => p.id === id) as { building: object } | undefined;
    assert.ok(preset, id);
    build({ ...preset.building, wear: 80 }, (parts) => {
      const some = parts.filter((p) => which.test(p.id));
      assert.ok(some.length, id);
      for (const p of some) assert.equal(pieces(p.solid), 1, id + ': ' + p.name);
      assert.deepEqual(checkKit(some as Parameters<typeof checkKit>[0]), [], id);
    });
  }
});

test('wear is checked, kept, and a share: the same at every scale', () => {
  for (const b of [box, foot, sect, { kind: 'freewall' }] as object[]) {
    assert.equal((validateBuilding(b) as { wear: number }).wear, 0);
    const w = validateBuilding({ ...b, wear: 40 });
    assert.equal((w as { wear: number }).wear, 40);
    assert.equal(scaleBuilding(w, 64).wear, 40);
    assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(w))), w);
    for (const wear of [-1, 101, NaN, '50']) assert.throws(() => validateBuilding({ ...b, wear }), /Wear must be between 0 and 100 %/);
  }
  assert.throws(() => validateBuilding({ ...foot, wall: 1, wear: 10 }), /too thin for wear/);
  assert.throws(() => validateBuilding({ ...box, thickness: { wall: 1 }, wear: 10 }), /too thin for wear/);
  assert.throws(() => validateBuilding({ kind: 'freewall', thick: 1, texture: 'plain', wear: 10 }), /does not take wear/);
});

test('what wear shows at one setting is still there at a higher one', () => {
  const units = unitsOf('brick', 'wall', [0, 160], [0, 70], 100, 11);
  const rings = (wear: number) => new Set(wearLayers({ x: [0, 160], y: [0, 70], wear, seed: 11, units, k: 1, joint: 0.6, depth: 0.5, deepest: 0.5, most: 2.2, margin: 2, cracks: true, edges: { top: true }, standing: false }).filter((l) => l.mark === 'grain').flatMap((l) => l.rings.map((r) => JSON.stringify(r))));
  assert.equal(rings(0).size, 0);
  let before = rings(20);
  for (const wear of [40, 60, 80, 100]) {
    const now = rings(wear);
    assert.ok(now.size > before.size, wear + ': ' + now.size);
    for (const r of before) assert.ok(now.has(r), 'gone at ' + wear);
    before = now;
  }
});
