// The finer details of the towers and the marshal posts: open staircases, bars
// in rooflights, braces, handrails and planks; nothing changed when they are
// off, every part one piece that prints and clear of the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS, PRESET_GROUPS } from '../src/building-presets.ts';
import { detailed, simple } from '../src/building-detail.ts';
import { kitNotes, type KitBuilding } from '../src/building-kit.ts';
import { buildGarage, validateBuilding, type Building, type PosedPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import type { Manifold } from '../src/types.ts';
const wasm = await Module();
wasm.setup();

type Part = PosedPart & { id: string; name: string; solid: Manifold };
const box = (more: object = {}) => validateBuilding({ width: 120, depth: 100, height: 60, door: 'none', ...more }) as Building;
const post = (more: object = {}) => validateBuilding({ kind: 'marshalpost', ...more }) as Building;
function withParts<T>(b: object, fn: (parts: Part[], volume: (id: string) => number) => T): T {
  const parts = buildGarage(wasm, b as Building) as unknown as Part[];
  try {
    return fn(parts, (id) => parts.find((p) => p.id === id)!.solid.volume());
  } finally {
    for (const p of parts) p.solid.delete();
  }
}
const sound = (parts: Part[]) => {
  assert.deepEqual(checkKit(parts), []);
  for (const p of parts) {
    const pieces = p.solid.decompose();
    assert.equal(pieces.length, 1, p.name + ' is one piece');
    pieces.forEach((q) => q.delete());
  }
};

test('a staircase open under its steps is lighter, one piece, and as big as a closed one', () => {
  const stairs = { standType: 'legs', standHeight: 60, access: 'stairs', accessWall: 'right', accessAt: -30, accessTo: 'base' };
  const read = (more: object) => withParts(box({ ...stairs, ...more }), (parts, volume) => (sound(parts), { volume: volume('access'), box: parts.find((p) => p.id === 'access')!.solid.boundingBox() }));
  const closed = read({}), open = read({ openStairs: true });
  assert.ok(open.volume < closed.volume - 500, closed.volume + ' → ' + open.volume);
  assert.deepEqual(open.box, closed.box);
  // Too low to open: it stays closed, and still builds.
  withParts(box({ ...stairs, standHeight: 10, accessAt: 0, openStairs: true }), sound);
  assert.throws(() => box({ openStairs: 'yes' }), /open under its steps/);
  assert.match(kitNotes('x', box({ ...stairs, openStairs: true }) as unknown as KitBuilding, [], {}), /its open side on the outside/);
});

test('a rooflight has bars that print with the roof, on flat and sloped roofs', () => {
  const light = { x: 60, y: 50, width: 32, depth: 24 };
  for (const roof of ['flat', 'slope']) {
    const read = (bars?: number) => withParts(box({ roof, rooflights: [{ ...light, ...(bars != null && { bars }) }] }), (parts) => (sound(parts), parts.filter((p) => p.id.startsWith('roof')).reduce((v, p) => v + p.solid.volume(), 0)));
    const none = read(), three = read(3);
    assert.equal(read(0), none);
    // Three bars 1.6 mm wide, through the roof.
    assert.ok(three - none > 3 * 1.6 * 24 * 1.5, roof + ': ' + (three - none));
  }
  assert.ok(!('bars' in box({ rooflights: [{ ...light, bars: 0 }] }).rooflights[0]), 'a saved rooflight without bars stays as it was');
  assert.throws(() => box({ rooflights: [{ ...light, bars: 9 }] }), /0 to 8 bars/);
  assert.throws(() => box({ rooflights: [{ ...light, bars: 1.5 }] }), /0 to 8 bars/);
  assert.throws(() => box({ rooflights: [{ ...light, width: 12, bars: 6 }] }), /too narrow/);
  // A number of bars, not a size: it stays the same at every scale.
  assert.equal((scaleBuilding(box({ rooflights: [{ ...light, bars: 3 }] }), 64) as Building).rooflights[0].bars, 3);
});

test('a marshal post has braces, a handrail and planks, at any height', () => {
  const all = { braces: true, handrail: true, planks: true };
  for (const more of [{}, { deckHeight: 20 }, { deckHeight: 60, roof: 'pergola' }, { deckHeight: 150, roof: 'flat' }, { deckHeight: 0, ladder: false, walls: 'boards' }, { entrance: 0, ladder: false, walls: 'plain' }]) withParts(post({ ...more, ...all }), sound);
  const read = (more: object) => withParts(post({ deckHeight: 100, roof: 'flat', walls: 'plain', ...more }), (_, volume) => ({ stand: volume('stand'), cabin: volume('cabin'), roof: volume('roof') }));
  const plain = read({});
  assert.ok(read({ braces: true }).stand > plain.stand + 100);
  assert.ok(read({ handrail: true }).cabin > plain.cabin + 50);
  const planked = read({ planks: true });
  assert.ok(planked.cabin < plain.cabin && planked.roof < plain.roof);
  for (const key of Object.keys(all)) assert.throws(() => post({ [key]: 1 }), /Choose whether the marshal post has/);
});

test('Detailed opens a staircase and splits a rooflight, Simple takes both back', () => {
  const b = box({ height: 60, standType: 'legs', standHeight: 60, access: 'stairs', accessWall: 'right', accessAt: -30, accessTo: 'base', rooflights: [{ x: 60, y: 50, width: 32, depth: 24 }] });
  const fine = detailed(b);
  assert.equal(fine.openStairs, true);
  assert.equal(fine.rooflights[0].bars, 3);
  assert.deepEqual([simple(fine).openStairs, simple(fine).rooflights], [false, b.rooflights]);
});

test('the standard towers and marshal posts pass the Print check and work at 1:43 and 1:64', () => {
  const ids = PRESET_GROUPS.filter(([name]) => name === 'Towers and offices' || name === 'Marshal posts').flatMap(([, list]) => list);
  assert.ok(ids.length >= 25);
  for (const id of ids) {
    const b = validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building) as Building;
    for (const scale of [43, 64] as const) assert.doesNotThrow(() => validateBuilding(scaleBuilding(b, scale)), id + ' at 1:' + scale);
  }
  for (const id of ['crosswalk-tower', 'hut-legs', 'marshal-lookout', 'camera-tower']) withParts(validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building), (parts) => assert.deepEqual(checkKit(parts), [], id));
});
