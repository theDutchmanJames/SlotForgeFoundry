import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { checkKit, type CheckedPart } from '../src/geometry/kit-check.ts';
import { checkNotes, checkSentences } from '../src/building-check.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage } from '../src/geometry/building.ts';

const wasm = await Module();
wasm.setup();
const { Manifold } = wasm;
const box = (x: number, y: number, z: number, at: [number, number, number] = [0, 0, 0]) => Manifold.cube([x, y, z]).translate(at);
// A part that prints as it stands.
const part = (id: string, solid: InstanceType<typeof Manifold>): CheckedPart => ({ id, name: 'Part ' + id, solid, lie: [0, 0, 0] });
const check = (parts: CheckedPart[], thinnest = 0.8) => {
  try {
    return checkKit(parts, thinnest);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
// A plate with a fin standing on it, the fin this thick.
const plateWithFin = (fin: number) => Manifold.union([box(20, 20, 2), box(fin, 12, 6, [8, 4, 2])]);

test('a fin thinner than the thinnest wall is found, up to its top', () => {
  const [found] = check([part('a', plateWithFin(0.5))]);
  assert.ok(found?.thin, 'found');
  // Its first millimetre stands over the plate, as the skin of a surface would.
  assert.ok(found.thin.from >= 1.8 && found.thin.from <= 3.2, 'from ' + found.thin.from);
  assert.ok(found.thin.to >= 7.8, 'to ' + found.thin.to);
});

test('a fin as thick as the thinnest wall, or thicker, is not', () => {
  assert.deepEqual(check([part('a', plateWithFin(0.8))]), []);
  assert.deepEqual(check([part('a', plateWithFin(1.2))]), []);
  // The same 0.5 mm fin passes a thinner limit.
  assert.deepEqual(check([part('a', plateWithFin(0.5))], 0.4), []);
});

test('a sloped or mitred edge and a ribbed top print as their skin: not found', () => {
  // A wedge: a 20 × 20 plate whose top slopes from 3 mm to nothing.
  const wedge = Manifold.hull([box(20, 20, 0.01), box(0.01, 20, 3)]);
  // Ribs 0.6 mm wide and 0.5 mm high on a 3 mm plate, as a texture stands.
  const ribs = Manifold.union([box(20, 20, 3), ...Array.from({ length: 10 }, (_, i) => box(0.6, 20, 0.5, [i * 2, 0, 3]))]);
  assert.deepEqual(check([part('w', wedge)]), []);
  assert.deepEqual(check([part('r', ribs)]), []);
});

test('an island that starts in mid-air is found; an overhang held at its edge is not', () => {
  // A post with a slab floating 2 mm over the plate beside it.
  const floating = Manifold.union([box(4, 4, 10), box(6, 6, 2, [10, 0, 2])]);
  const [found] = check([part('f', floating)]);
  assert.ok(found?.air, 'found');
  assert.ok(Math.abs(found.air.at - 2) <= 0.2, 'at ' + found.air.at);
  assert.ok(Math.abs(found.air.area - 36) < 1, 'area ' + found.air.area);
  // A slab over a gap right across the part, with nothing beside it.
  const [over] = check([part('g', Manifold.union([box(6, 6, 2), box(6, 6, 2, [0, 0, 3])]))]);
  assert.ok(over?.air && Math.abs(over.air.at - 3) <= 0.2, 'over a gap: ' + JSON.stringify(over));
  // An L: an arm reaching out from the top of a post, held where it joins.
  const arm = Manifold.union([box(4, 4, 10), box(12, 4, 2, [0, 0, 10])]);
  assert.deepEqual(check([part('l', arm)]), []);
});

test('a layer of many thousands of small pieces is checked too, and the engine lives on', () => {
  // A plate with 6400 pits that close at half its height, and one island hanging free above it.
  const pits = Array.from({ length: 6400 }, (_, i): [number, number][] => { const x = 1 + (i % 80) * 2, y = 1 + Math.floor(i / 80) * 2; return [[x, y], [x, y + 1], [x + 1, y + 1], [x + 1, y]]; });
  const pitted = new wasm.CrossSection([[[0, 0], [161, 0], [161, 161], [0, 161]], ...pits]);
  const plate = () => Manifold.union([pitted.extrude(1), box(161, 161, 1, [0, 0, 1])]);
  assert.deepEqual(check([part('p', plate())]).filter((f) => f.air), []);
  // As many bumps on it: the island among them is still found.
  const bumps = new wasm.CrossSection(pits.map((p) => [...p].reverse())).extrude(1).translate([0, 0, 2]);
  assert.deepEqual(check([part('b', Manifold.union([plate(), bumps]))]).filter((f) => f.air), []);
  const [found] = check([part('i', Manifold.union([plate(), bumps, box(3, 3, 0.4, [170, 0, 2.6])]))]);
  assert.ok(found?.air && Math.abs(found.air.area - 9) < 0.1, JSON.stringify(found));
  pitted.delete();
});

test('parts that run into each other are found, each naming the other; parts that touch are not', () => {
  const found = check([part('a', box(10, 10, 3)), part('b', box(10, 10, 3, [8, 0, 0])), part('c', box(10, 10, 3, [18, 0, 0]))]);
  assert.deepEqual(
    found.map((p) => [p.id, p.hits]),
    [
      ['a', ['b']],
      ['b', ['a']],
    ],
  );
});

test('the words: each finding a sentence, other parts by name, and all clear said so', () => {
  const names = new Map([['a', 'Front wall'], ['b', 'Roof']]);
  const p = { id: 'a', name: 'Front wall', thin: { volume: 3, from: 2, to: 8 }, air: { area: 4, at: 2.4 }, hits: ['b'] };
  const words = checkSentences(p, names, 0.8);
  assert.equal(words.length, 3);
  assert.match(words[0], /narrower than 0\.8 mm, from 2 to 8 mm up/);
  assert.match(words[1], /mid-air 2\.4 mm up/);
  assert.match(words[2], /Runs into Roof when/);
  assert.match(checkNotes([p], names, 0.8), /^Print check .*\n- Front wall: Has bits/);
  assert.match(checkNotes([], names, 0.8), /Every part should print/);
  assert.throws(() => checkKit([], 0), /more than 0 mm/);
});

test('standard buildings with textures, sloped roofs and lapped boards pass', () => {
  const plate = { width: 220, depth: 220, margin: 0 };
  for (const id of ['classic', 'hillclimb-lodge']) {
    const parts = buildGarage(wasm, BUILDING_PRESETS.find((p) => p.id === id)!.building, plate);
    try {
      const found = checkKit(parts);
      assert.deepEqual(found.map((p) => p.name), [], id);
    } finally {
      for (const p of parts) p.solid.delete();
    }
  }
});

test('finely divided floors are checked in the engine of the page too, and in a time to wait for', () => {
  // These once ran it out of memory, after which nothing was built any more; a check of the gravel took minutes.
  for (const [floorTexture, more] of [['floormosaic', { textureDepth: 0.3 }], ['gravel', {}]] as const)
    for (const standType of ['none', 'legs']) {
      const parts = buildGarage(wasm, { width: 130, depth: 110, height: 65, standType, floorTexture, textureScale: 50, ...more } as never, null);
      const from = process.cpuUsage(), found = check(parts.map((p) => ({ ...p, name: p.name })) as CheckedPart[]), used = process.cpuUsage(from);
      assert.deepEqual(found.filter((p) => p.id === 'base' && p.air), [], floorTexture);
      assert.ok((used.user + used.system) / 1e6 < 90, floorTexture + ' ' + standType + ' took ' + (used.user + used.system) / 1e6 + ' s');
    }
});
