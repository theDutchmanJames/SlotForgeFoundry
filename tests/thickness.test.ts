// Thickness of every part as the maker sets it, and buildings without a
// minimum size: a 20 × 20 mm hut is as good as a garage.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { KIT, buildGarage, printSize, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { TRIM } from '../src/geometry/opening-shapes.ts';
import { checkThickness, thicknessRoles, withThickness } from '../src/geometry/thickness.ts';

const wasm = await Module();
wasm.setup();
const built = (b: object) => buildGarage(wasm, validateBuilding(b)) as KitPart[];
const free = (parts: KitPart[]) => parts.forEach((p) => p.solid.delete());
const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;

test('a thickness is in force only while its building is built, and its dependants follow', () => {
  assert.equal(KIT.wall, 3);
  withThickness({ wall: 1, base: 1, roof: 0.5 }, () => {
    assert.equal(KIT.wall, 1);
    // The groove goes half through a thin base; the wall kept beside an opening is twice the wall.
    assert.equal(KIT.groove, 0.5);
    assert.equal(KIT.frame, 2);
    assert.ok(KIT.tabRoof + 0.2 < 0.5, 'the tab pocket stays inside the roof');
    withThickness({ wall: 2 }, () => assert.equal(KIT.wall, 2));
    assert.equal(KIT.wall, 1);
  });
  assert.equal(KIT.wall, 3);
  assert.equal(KIT.frame, 6);
  // Even when the build throws, the building's thickness goes with it.
  assert.throws(() => withThickness({ wall: 1 }, () => { throw Error('x'); }), /x/);
  assert.equal(KIT.wall, 3);
});

test('thicknesses are checked: known parts, 0.5 mm and up', () => {
  assert.equal(checkThickness(undefined), null);
  assert.equal(checkThickness({}), null);
  assert.deepEqual(checkThickness({ wall: 0.5, roof: 12 }), { wall: 0.5, roof: 12 });
  assert.throws(() => checkThickness({ wall: 0.4 }), /Walls must be between 0.5 and 200 mm thick/);
  assert.throws(() => checkThickness({ wall: '2' }), /Walls must be between/);
  assert.throws(() => checkThickness({ chimney: 2 }), /no "chimney"/);
  assert.throws(() => checkThickness([1]), /list of parts/);
  assert.throws(() => validateBuilding({ thickness: { seat: 2 } }), /no "seat"/);
  const b = validateBuilding({ thickness: { wall: 1.5 } }) as Building;
  assert.deepEqual(b.thickness, { wall: 1.5 });
  // Kept through a second check, as the page and the Library do.
  assert.deepEqual((validateBuilding(b) as Building).thickness, { wall: 1.5 });
  assert.ok(thicknessRoles(undefined).includes('sill'));
});

test('the walls, roof, door leaf, sill and step print as thick as set', () => {
  const base = { door: 'none', roof: 'flat', openings: [
    { wall: 'front', type: 'door', at: 40, width: 28, height: 48, step: true, leaf: 'plain' },
    { wall: 'back', type: 'window', at: 60, width: 40, height: 30, sill: 25, ledge: true },
  ] };
  const sizes = (thickness?: object) => {
    const parts = built(thickness ? { ...base, thickness } : base);
    const of = (id: string) => printSize(parts.find((p) => p.id === id)!);
    const out = { left: of('left')[2], roof: of('roof')[2], step: Math.min(...of('step-1')), ids: parts.map((p) => p.id) };
    free(parts);
    return out;
  };
  const before = sizes();
  assert.ok(near(before.left, KIT.wall), 'a wall prints flat, as thick as the kit: ' + before.left);
  const after = sizes({ wall: 1.2, roof: 1.5, step: 2 });
  assert.ok(near(after.left, 1.2), 'the wall: ' + after.left);
  assert.ok(near(after.roof, 1.5), 'the roof: ' + after.roof);
  assert.ok(near(after.step, 2), 'the step: ' + after.step);
  assert.deepEqual(after.ids, before.ids);
  assert.equal(TRIM.ledge, 3, 'the window sill back to the kit after the build');
});

test('a miniature hut of 20 × 20 mm builds with thin walls, every roof, a door, a window and a storey', () => {
  const thin = { wall: 0.8, floor: 0.8, roof: 0.8, base: 0.8, frame: 0.5, door: 0.5 };
  for (const roof of ['flat', 'slope', 'gable', 'hip', 'gambrel', 'mansard', 'sawtooth', 'vault'])
    for (const extra of [
      { door: 'none', openings: [{ wall: 'front', type: 'door', at: 10, width: 6, height: 12 }] },
      { door: 'none', openings: [{ wall: 'left', type: 'window', at: 10, width: 6, height: 5, sill: 8 }] },
      { upper: [{ height: 15 }] },
    ]) {
      const parts = built({ width: 20, depth: 20, height: 20, baseHeight: 2, doorWidth: 10, doorHeight: 12, breakAt: 4, rise: 6, roof, ...extra, thickness: thin });
      for (const p of parts) assert.ok(!p.solid.isEmpty(), roof + ' ' + p.id);
      const all = parts.map((p) => printSize(p));
      assert.ok(all.every((s) => s.every((v) => v <= 40)), roof + ': every part is miniature');
      free(parts);
    }
  // With the kit's 3 mm walls a door does not fit 20 mm: said so plainly.
  assert.throws(() => validateBuilding({ width: 20, depth: 20, height: 20, doorWidth: 10 }), /door is too wide for this building: at most 2 mm/);
});

test('a marshal hut of 20 × 20 mm builds, its walls as thin as set', () => {
  const hut = { kind: 'marshalpost', width: 20, depth: 20, deckHeight: 0, wallHeight: 6, roomHeight: 16, fall: 2, overhang: 2, entrance: 0, ladder: false };
  const thick = (t?: object) => {
    const parts = built(t ? { ...hut, thickness: t } : hut);
    const cabin = printSize(parts.find((p) => p.id === 'cabin')!);
    free(parts);
    return cabin;
  };
  const a = thick({ wall: 0.8, post: 1.5, roof: 0.8, floor: 1, base: 1 });
  assert.ok(near(a[0], 20) && near(a[1], 20), 'a 20 × 20 mm cabin: ' + a);
  // Its roof stays as thin as set; the posts' pins stay inside it.
  assert.doesNotThrow(() => thick({ roof: 0.5, post: 0.5 }));
});

test('one building of every kind builds with every part 0.5 mm thick', async () => {
  const { BUILDING_PRESETS } = await import('../src/building-presets.ts');
  const kinds = new Map<string, object>();
  for (const p of BUILDING_PRESETS) {
    const b = p.building as { kind?: string };
    if (!kinds.has(b.kind ?? 'standard')) kinds.set(b.kind ?? 'standard', b);
  }
  assert.ok(kinds.size > 20, kinds.size + ' kinds');
  for (const [kind, b] of kinds) {
    const roles = thicknessRoles((b as { kind?: string }).kind);
    const parts = built({ ...b, thickness: Object.fromEntries(roles.map((r) => [r, 0.5])) });
    assert.ok(parts.length && parts.every((p) => !p.solid.isEmpty()), kind);
    free(parts);
  }
});

test('each kind lists only the parts it has a thickness for', () => {
  assert.deepEqual(thicknessRoles('marshalpost'), ['floor', 'wall', 'post', 'base', 'roof', 'sign']);
  assert.deepEqual(thicknessRoles('caravan'), []);
  assert.throws(() => validateBuilding({ kind: 'marshalpost', thickness: { sill: 2 } }), /no "sill"/);
  assert.ok(thicknessRoles('footprint').includes('floor') && !thicknessRoles('footprint').includes('wall'), 'a shaped building sets its walls in its own fields');
});

test('a small half-glazed door keeps its wall: its border shrinks, glass and panel only where they fit', () => {
  for (const [width, height] of [[2, 4], [6, 12], [8, 30], [28, 48]]) {
    const parts = built({ door: 'none', openings: [{ wall: 'front', type: 'door', at: 60, width, height, leaf: 'glazed' }] });
    const front = printSize(parts.find((p) => p.id === 'front')!);
    assert.ok(near(front[0], 120) && near(front[2], 3), width + ' × ' + height + ': the front wall is whole, ' + front);
    free(parts);
  }
});

test('typing the default a Thickness field shows changes nothing, in every kind', async () => {
  const { BUILDING_PRESETS } = await import('../src/building-presets.ts');
  const { thicknessDefaults } = await import('../src/geometry/thickness.ts');
  const kinds = new Map<string, object>();
  for (const p of BUILDING_PRESETS) {
    const b = p.building as { kind?: string };
    if (!kinds.has(b.kind ?? 'standard')) kinds.set(b.kind ?? 'standard', b);
  }
  const volumes = (b: object) => {
    const parts = built(b);
    const out = parts.map((p) => p.id + ' ' + p.solid.volume().toFixed(2));
    free(parts);
    return out;
  };
  for (const [kind, b] of kinds) {
    const shown = Object.entries(thicknessDefaults((b as { kind?: string }).kind, b)).filter(([, v]) => Number.isFinite(Number(v)));
    if (!shown.length) continue;
    const plain = volumes(b);
    assert.deepEqual(volumes({ ...b, thickness: Object.fromEntries(shown.map(([r, v]) => [r, Number(v)])) }), plain, kind + ': as its own defaults');
  }
});

test('a small half-glazed door: its glazing sheet matches the glass, never negative', async () => {
  const { glazingSheets } = await import('../src/building-glazing.ts');
  const { leafBorder } = await import('../src/geometry/opening-shapes.ts');
  for (const [width, height] of [[4, 10], [8, 20], [28, 48]]) {
    const sheets = glazingSheets(validateBuilding({ door: 'none', openings: [{ wall: 'front', type: 'door', at: 60, width, height, leaf: 'glazed' }] })) as { name: string; points: number[][] }[];
    const door = sheets.find((s) => /glazed door/.test(s.name))!;
    const [w, h] = [Math.max(...door.points.map((p) => p[0])), Math.max(...door.points.map((p) => p[1]))];
    const k = leafBorder('glazed', width, height);
    assert.ok(w > 0 && h > 0, width + ' × ' + height);
    assert.ok(near(w, width - 2 * k + 4) && near(h, height / 2 - k + 4), width + ' × ' + height + ': ' + w + ' × ' + h);
  }
  // A panelled door keeps its 3 mm border, small or not.
  assert.equal(leafBorder('panels', 10, 20), 3);
});

test('a small building keeps its base solid, its frames inside its walls, its low north lights closed', () => {
  const base = (thickness: object) => {
    const parts = built({ door: 'none', width: 10, depth: 10, height: 10, baseHeight: 30, thickness });
    const v = parts.find((p) => p.id === 'base')!.solid.volume();
    free(parts);
    return v;
  };
  // The base's sides (half its top) thicker than half the base: no hollow, and no slot cut where one would be.
  assert.ok(near(base({ base: 18 }), base({ base: 30 }), 0.01));
  for (const [W, t] of [[8, undefined], [5, 0.5]] as const) {
    const parts = built({ door: 'none', width: W, depth: W, height: 10, ...(t ? { thickness: { wall: t, base: t, roof: t, floor: t } } : {}) });
    const frame = printSize(parts.find((p) => p.id === 'roof-frame')!);
    const wall = t ?? 3;
    assert.ok(frame[0] <= W - 2 * (wall + 0.2) + 0.01, W + ' mm: the frame is ' + frame[0] + ' mm, inside the walls');
    free(parts);
  }
  assert.throws(() => validateBuilding({ door: 'none', width: 7, depth: 7 }), /no room inside: with walls 3 mm thick the building is at least 7.4 mm/);
  const lights = (pitch: number, depth: number) => {
    const parts = built({ door: 'none', width: 120, depth, height: 40, roof: 'sawtooth', rises: 'back', teeth: 3, pitch });
    const genus = parts.filter((p) => p.id.startsWith('light')).map((p) => p.solid.genus());
    free(parts);
    return genus;
  };
  assert.ok(lights(10, 60).every((g) => g === 0), 'a low tooth: no panes');
  assert.ok(lights(30, 180).every((g) => g > 0), 'a tall tooth: its panes');
});

test('what was a fixed minimum now follows the building: breaches, partitions, containers, ladders', () => {
  // A breach in a low wall leaves a quarter of it.
  assert.doesNotThrow(() => validateBuilding({ door: 'none', width: 30, depth: 30, height: 20, roof: 'flat', leaveOut: ['roof'], damage: [{ wall: 'front', at: 15, width: 6, depth: 14 }] }));
  // A container's corner and rails in proportion: a 1:43 container takes a window 5.3 mm from its corner.
  const box = { door: 'none', width: 141, depth: 57, height: 60, roof: 'flat', container: 'frame', overhangFront: 1.5, overhangBack: 1.5, overhangLeft: 1.5, overhangRight: 1.5, thickness: { wall: 1 } };
  const window = (at: number) => ({ ...box, openings: [{ wall: 'front', type: 'window', at, width: 16, height: 20, sill: 20 }] });
  assert.doesNotThrow(() => validateBuilding(window(15)));
  assert.throws(() => validateBuilding(window(12)), /at least 5.25 mm from a container corner/);
  assert.throws(() => validateBuilding({ ...box, overhangFront: 1 }), /at least 1.5 mm overhang/);
  // A marshal post's ladder as wide as its opening leaves.
  const parts = built({ kind: 'marshalpost', width: 40, depth: 36, deckHeight: 30, entrance: 12 });
  const ladder = printSize(parts.find((p) => p.id === 'ladder')!);
  assert.ok(Math.min(...ladder) > 0 && ladder.some((v) => near(v, 9.6, 0.05)), 'a 9.6 mm ladder: ' + ladder);
  free(parts);
});
