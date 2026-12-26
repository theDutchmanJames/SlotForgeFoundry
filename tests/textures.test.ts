// Textures: the ones a saved building may have come out as they always did,
// and the patterns of geometry/textures/ work wherever their place is. Wear: wear.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { FLOOR_TEXTURES, ROOF_TEXTURES, WALL_TEXTURES, faceCuts, jointMarks } from '../src/geometry/building-texture.ts';
import { WALL_STONES } from '../src/geometry/free-wall.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { FLOOR_MATERIALS, ROOF_MATERIALS, WALL_MATERIALS, partColours } from '../src/building-colours.ts';
import { PATTERNS, patternsFor } from '../src/geometry/textures/registry.ts';
import { depthOf, layerSolids } from '../src/geometry/textures/layers.ts';
import { boundsOf, clipRing, drawnAt, rect, turning, type PatternArea, type Place } from '../src/geometry/textures/pattern.ts';
import type { Deletable, Manifold, Own } from '../src/types.ts';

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
const kept = <T>(run: (own: Own) => T): T => {
  const temp: Deletable[] = [];
  try {
    return run((s) => (temp.push(s), s));
  } finally {
    temp.forEach((s) => s.delete());
  }
};

// Made before patterns and wear came (2026-12-25): volume, area, triangles, bounding box, marks of each kind. Never made again from newer code,
// but for the L of 1:32: a seam right through the corner of its second wall is closed since 2026-12-27 (less area, the same volume and size).
const FINGERPRINTS = JSON.parse(readFileSync(new URL('./texture-fingerprints.json', import.meta.url), 'utf8')) as Record<string, [number, number, number, number[], Record<string, number>]>;
for (const kind of ['box', 'foot', 'sect', 'loose'])
  test('every texture a saved building may have comes out as it always did: ' + kind, () => {
    let seen = 0;
    for (const [key, [volume, area, triangles, bounds, marks]] of Object.entries(FINGERPRINTS)) {
      const [, on, where = '', id, scale] = /^(\w+)(?: (wall|roof|floor))? (\w+) @(\d+)$/.exec(key)!;
      if (on !== kind) continue;
      seen++;
      build(at(textured(kind, where, id), Number(scale)), (parts) => {
        const sum = (of: (s: Manifold) => number) => parts.reduce((t, p) => t + of(p.solid), 0);
        const near = (got: number, was: number, what: string) => assert.ok(Math.abs(got - was) <= 1e-5 * Math.abs(was) + 0.002, `${key}: ${what} ${got}, was ${was}`);
        near(sum((s) => s.volume()), volume, 'volume');
        near(sum((s) => s.surfaceArea()), area, 'area');
        assert.equal(sum((s) => s.numTri()), triangles, key + ': triangles');
        const boxes = parts.map((p) => p.solid.boundingBox());
        [0, 1, 2].forEach((i) => {
          near(Math.min(...boxes.map((b) => b.min[i])), bounds[i], 'size');
          near(Math.max(...boxes.map((b) => b.max[i])), bounds[i + 3], 'size');
        });
        const now: Record<string, number> = {};
        for (const p of parts) for (const m of jointMarks(p.solid.getMesh())?.marks ?? []) now[m] = (now[m] ?? 0) + 1;
        assert.deepEqual(now, Object.fromEntries(Object.entries(marks).filter(([k]) => /^\d+$/.test(k))), key + ': marks');
      });
    }
    assert.ok(seen >= 20, kind + ': ' + seen);
  });

const LISTS: Record<Place, { list: readonly (readonly string[])[]; colours: Record<string, { face: number }> }> = {
  wall: { list: WALL_TEXTURES, colours: WALL_MATERIALS },
  floor: { list: FLOOR_TEXTURES, colours: FLOOR_MATERIALS },
  roof: { list: ROOF_TEXTURES, colours: ROOF_MATERIALS },
  loose: { list: WALL_STONES, colours: WALL_MATERIALS },
};
test('a pattern in a list is in every menu of its places, with colours, a picture and a name of its own', () => {
  const builtIn = new Set(Object.values(LISTS).flatMap(({ list }) => list.map(([id]) => id)).filter((id) => !PATTERNS.some((p) => p.id === id)));
  for (const id of ['brick', 'plain', 'tile', 'flags', 'drystone', 'weathered']) assert.ok(builtIn.has(id), id + ' is still a texture of its own');
  assert.equal(new Set(PATTERNS.map((p) => p.id)).size, PATTERNS.length, 'every id once');
  for (const p of PATTERNS) {
    assert.match(p.id, /^[a-z][a-z0-9]*$/);
    assert.ok(p.on.length, p.id);
    assert.match(p.picture, /^M[-MHVLlhvmcCqQaAzZsStT0-9 .,]+$/, p.id + ': its picture');
    for (const place of p.on) {
      assert.equal(LISTS[place].list.filter(([id]) => id === p.id).length, 1, p.id + ' on ' + place);
      assert.equal(LISTS[place].colours[p.id].face, p.colours.face);
    }
  }
  for (const [place, { list }] of Object.entries(LISTS)) assert.equal(new Set(list.map(([, label]) => label)).size, list.length, place + ': every label once');
});

const areaOf = (place: Place, k: number, seed = 5, standing = place === 'loose'): PatternArea => ({ x: [0, 90], y: [4, 64], yOrigin: 4, k, joint: 0.6, depth: 0.5, seed, place, standing });
test('every pattern draws the same each time, no deeper than it says, its units convex', () => {
  for (const p of PATTERNS)
    for (const place of p.on)
      for (const scale of [200, 100, 50]) {
        const a = areaOf(place, drawnAt(p, scale)), layers = p.draw(a);
        assert.ok(layers.length, p.id);
        assert.deepEqual(layers, p.draw(a), p.id + ' is seeded');
        for (const l of layers) assert.ok(depthOf(l) <= (p.deep ?? 1) + 1e-9, p.id + ': a layer ' + depthOf(l) + ' deep, `deep` says ' + (p.deep ?? 1));
        assert.ok(a.k * p.smallest >= 0.8 - 1e-9, p.id + ' prints');
        for (const u of p.units?.(a) ?? []) {
          const way = Math.sign(turning(u));
          for (let i = 0; i < u.length; i++) {
            const [q, r, s] = [u[i], u[(i + 1) % u.length], u[(i + 2) % u.length]];
            assert.ok(way * ((r[0] - q[0]) * (s[1] - r[1]) - (r[1] - q[1]) * (s[0] - r[0])) > -1e-6, p.id + ': a unit that is not convex');
          }
        }
      }
});

test('every pattern is cut into its places in one piece, at 1:32 and 1:64, worn too', () => {
  for (const p of PATTERNS)
    for (const place of p.on)
      for (const textureScale of [100, 50])
        for (const wear of [0, 80])
          kept((own) => {
            const slab = own(wasm.Manifold.cube([90, 60, 4]));
            const room = own(new wasm.CrossSection([rect(0, 0, 90, 60)], 'Positive'));
            const cuts = faceCuts(wasm, own, p.id, { textureScale, textureJoint: 0.6, textureDepth: 0.5, wear }, { place, x: [0, 90], y: [0, 60], seed: 3, standing: place === 'loose', most: 2.2, clip: { inner: room, corner: room }, at: (q) => own(q.transform([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 5, 1])) });
            const what = `${p.id} on ${place} at ${textureScale} %, wear ${wear}`;
            assert.ok(cuts.length, what);
            const out = own(slab.subtract(own(wasm.Manifold.union(cuts))));
            const bodies = out.decompose().map(own).filter((b) => b.volume() > 1);
            assert.equal(bodies.length, 1, what + ': loose pieces');
            assert.ok(out.volume() < slab.volume() - 5, what + ': it shows');
          });
});

test('a pattern reaches every part a texture does: walls, bands, gables, shop fronts, pits, towers, roofs, floors', () => {
  const wall = patternsFor('wall').find((p) => p.mortar)!.id, roof = patternsFor('roof')[0].id, floor = patternsFor('floor')[0].id;
  const cases: [string, object, string, RegExp][] = [
    ['a band', { ...box, lowerTexture: wall, lowerHeight: 20 }, wall, /^front$/],
    ['a stepped gable', { ...box, wallTexture: wall, gableFront: 'stepped', gableStones: true, overhangFront: 0, openings: [] }, wall, /gable/],
    ['a shop front', { ...box, roof: 'flat', ridgeTiles: false, overhangFront: 0, wallTexture: wall, extras: [{ type: 'front', shape: 'step', rise: 20, text: '' }] }, wall, /^extra/],
    ['a pit building', { kind: 'pitmodule', wallTexture: wall }, wall, /^(bay-1|end)$/],
    ['a pit row', { kind: 'pitbays', wallTexture: wall }, wall, /^(bay-1|end)$/],
    ['a round tower', { kind: 'roundtower', walls: wall }, wall, /./],
    ['a hunting tower', { kind: 'huntingtower', walls: wall, roof }, wall, /./],
    ['a crossing', { kind: 'levelcrossing', walls: wall, roof }, wall, /./],
    ['a shape', textured('foot', 'wall', wall), wall, /./],
    ['sections', textured('sect', 'wall', wall), wall, /./],
    ['a box roof', textured('box', 'roof', roof), roof, /^roof/],
    ['a hip roof', textured('foot', 'roof', roof), roof, /roof/],
    ['a section roof', textured('sect', 'roof', roof), roof, /roof/],
    ['a floor', textured('box', 'floor', floor), floor, /^(base|floor2)$/],
    ['a shape floor', textured('foot', 'floor', floor), floor, /base/],
    ['a section floor', textured('sect', 'floor', floor), floor, /base/],
    ['a loose wall', textured('loose', '', wall), wall, /./],
  ];
  for (const [name, b, id, part] of cases)
    build(at(b, 32), (parts) => {
      const found = parts.filter((p) => part.test(p.id)).map((p) => jointMarks(p.solid.getMesh())).filter((j) => j && (j.kind === id || j.band?.kind === id));
      assert.ok(found.length, name + ': nothing of ' + id + ' in ' + parts.map((p) => p.id).join(', '));
      for (const p of parts) assert.equal(pieces(p.solid), 1, name + ': ' + p.name);
    });
});

test('its colours and words are on the paint list', () => {
  const p = patternsFor('wall').find((q) => q.mortar)!;
  build(textured('box', 'wall', p.id), (parts) => {
    const painted = parts.map((q) => ({ id: q.id, role: q.role, joints: jointMarks(q.solid.getMesh()) }));
    const front = partColours(null, painted).get('front')!;
    assert.equal(front.face, p.colours.face);
    assert.equal(front.joint, p.colours.joint);
    assert.equal(front.name, 'Walls, ' + (p.words ?? p.label.toLowerCase()));
    // Mortar stays light when the walls are painted.
    assert.equal(partColours({ set: 'custom', walls: 0x223344 }, painted).get('front')!.joint, p.colours.joint);
  });
});

test('rows run on to the corner, the rest keeps off it', () => {
  const p = patternsFor('wall').find((q) => q.mortar)!;
  build({ ...box, quoins: false, roof: 'flat', ridgeTiles: false, openings: [], wallTexture: p.id }, (parts) => {
    const front = parts.find((q) => q.id === 'front')!.solid, { min, max } = front.boundingBox();
    // At the very end of the wall some of its height is cut, by the rows alone.
    const end = front.intersect(wasm.Manifold.cube([0.3, 0.1, max[2] - min[2]]).translate([min[0] + 0.2, 0, min[2]]));
    const high = max[2] - min[2], solid = end.volume() / (0.3 * 0.1);
    assert.ok(solid < high * 0.95, solid + ' of ' + high);
    end.delete();
  });
});

test('layers: each to its own depth, what stands stays, slopes slope, all shallower together in a thin wall', () => {
  kept((own) => {
    const over = { x: [0, 10], y: [0, 10], mm: 0.5, most: 5 } as const;
    const volume = (layers: Parameters<typeof layerSolids>[2], o: object = {}) => {
      const into = own(own(wasm.Manifold.cube([10, 10, 9])).translate([0, 0, 1]));
      return layerSolids(wasm, own, layers, { ...over, ...o }).reduce((t, c) => t + own(c.solid.intersect(into)).volume(), 0);
    };
    const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, a + ' / ' + b);
    near(volume([{ rings: [rect(0, 0, 10, 10)] }]), 50);
    near(volume([{ rings: [rect(0, 0, 10, 10)], depth: 3 }]), 150);
    near(volume([{ rings: [rect(-5, -5, 10, 10), rect(2, 2, 8, 20)], stand: [rect(4, 4, 6, 6)] }]), 48);
    // Two outlines turning opposite ways add up, they do not cancel out.
    near(volume([{ rings: [rect(0, 0, 6, 10), [...rect(4, 0, 10, 10)].reverse()] }]), 50);
    near(volume([{ waves: [[[0, 0], [10, 2]]], along: 'x' }]), 50);
    near(volume([{ waves: [[[0, 0], [5, 0], [10, 2]]], along: 'y' }]), 25);
    near(volume([{ waves: [[[0, 0], [10, 2]]], along: 'x', stand: [rect(0, 0, 5, 10)] }]), 25);
    // 2 mm asked for and 1 mm to spare: half of each.
    near(volume([{ rings: [rect(0, 0, 5, 10)], depth: 4 }, { rings: [rect(5, 0, 10, 10)], depth: 2 }], { most: 1 }), 75);
    assert.deepEqual(layerSolids(wasm, own, [{ rings: [] }, { waves: [], along: 'x' }, { rings: [rect(0, 0, 1, 1)], depth: 0 }], over), []);
  });
  assert.deepEqual(boundsOf(clipRing(rect(-5, -5, 5, 5), [0, 0, 3, 9])), [0, 0, 3, 5]);
  assert.deepEqual(clipRing(rect(-5, -5, 5, 5), [6, 6, 9, 9]), []);
});
