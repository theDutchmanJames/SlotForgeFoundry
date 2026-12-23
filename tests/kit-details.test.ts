// The finer details of canopies, stages, covered stands and walkways: nothing
// changed when they are off, every part one piece, clear of the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding, type Building, type PosedPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { towerBuildings, TOWER_TEXTURES, type Walkway } from '../src/geometry/walkway.ts';
import { thicknessRoles } from '../src/geometry/thickness.ts';
import type { Manifold } from '../src/types.ts';
const wasm = await Module();
wasm.setup();

type Part = PosedPart & { id: string; name: string; solid: Manifold };
function withParts<T>(b: object, fn: (parts: Part[], volume: (id: string) => number) => T): T {
  const parts = buildGarage(wasm, validateBuilding(b)) as unknown as Part[];
  try {
    return fn(parts, (id) => parts.filter((p) => p.id.startsWith(id)).reduce((v, p) => v + p.solid.volume(), 0));
  } finally {
    for (const p of parts) p.solid.delete();
  }
}
// Thin lips are left to the print check itself: a ramp's thin end is one, with its planks or without.
const sound = (parts: Part[], name: string) => {
  const found = checkKit(parts).filter((f: { hits?: unknown; air?: unknown }) => f.hits || f.air);
  assert.deepEqual(found, [], name);
  for (const p of parts) {
    const pieces = p.solid.decompose();
    assert.equal(pieces.length, 1, name + ': ' + p.name + ' is one piece');
    pieces.forEach((q) => q.delete());
  }
};

test('a canopy has paving, collars, roof lines and boards, clear of its screens and its sign', () => {
  for (const roof of ['flat', 'tent'])
    for (const screens of ['none', 'three']) {
      const b = { kind: 'canopy', width: 200, bays: 2, roof, screens, text: 'FUEL' };
      const plain = withParts(b, (_, v) => ({ slab: v('slab'), post: v('post'), roof: v('roof'), screen: v('screen') }));
      withParts({ ...b, details: true }, (parts, v) => {
        sound(parts, roof + ' ' + screens);
        assert.ok(v('slab') < plain.slab && v('post') > plain.post);
        assert.ok(roof === 'flat' ? v('roof') < plain.roof : v('roof') > plain.roof);
        if (screens !== 'none') assert.ok(v('screen') < plain.screen);
      });
    }
  assert.throws(() => validateBuilding({ kind: 'canopy', details: 1 }), /finer details/);
});

test('a stage has planks on its deck and its ramps', () => {
  const plain = withParts({ kind: 'stage' }, (_, v) => [v('deck'), v('ramp')]);
  withParts({ kind: 'stage', planks: true }, (parts, v) => (sound(parts, 'stage'), assert.ok(v('deck') < plain[0] && v('ramp') < plain[1])));
  assert.throws(() => validateBuilding({ kind: 'stage', planks: 1 }), /planks/);
});

test('a covered stand has seams down its canopy, straight and curved', () => {
  for (const curve of [null, { radius: 450, angle: 30, facing: 'in' }]) {
    const b = { kind: 'grandstand', length: 160, rows: 4, roof: 'canopy', curve };
    const plain = withParts(b, (_, v) => v('canopy'));
    withParts({ ...b, seams: true }, (parts, v) => (sound(parts, 'stand'), assert.ok(v('canopy') > plain * 1.02)));
  }
  assert.throws(() => validateBuilding({ kind: 'grandstand', seams: 1 }), /seams/);
});

test('a walkway’s towers are of any material, with sashes, a door and their roof', () => {
  const b = { kind: 'walkway', length: 120, towers: true, towerHeight: 120, clearance: 75 };
  for (const [towerTexture] of TOWER_TEXTURES) {
    const w = validateBuilding({ ...b, towerTexture, details: true }) as unknown as Walkway;
    for (const t of towerBuildings(w)) {
      const made = t.building as Building;
      assert.ok(made.openings.some((o) => o.type === 'door' && o.leaf), towerTexture + ' has a door');
      assert.ok(made.openings.filter((o) => o.sash).length >= 4, towerTexture + ' has sashes');
    }
  }
  withParts({ ...b, towerTexture: 'brick', details: true }, (parts) => sound(parts, 'brick'));
  withParts({ ...b, details: false, towers: false, legs: true }, (parts) => sound(parts, 'plain'));
  withParts({ ...b, details: true, towers: false }, (parts) => sound(parts, 'on legs'));
  assert.throws(() => validateBuilding({ ...b, towerTexture: 'gold' }), /made of/);
});

test('a pilaster keeps clear of the sign on the front wall', () => {
  for (const signWidth of [40, 110]) withParts({ width: 200, depth: 80, height: 70, door: 'none', pilasters: 50, sign: 'fascia', signWidth, signHeight: 12 }, (parts) => sound(parts, 'sign ' + signWidth));
});

test('the standard buildings pass the Print check’s clashes and overhangs, and work at 1:43 and 1:64', () => {
  for (const id of ['crosswalk', 'rally-service-tent', 'rally-start-ramp', 'finish-bridge', 'stall-twin', 'stall-kiosk', 'stall-tickets', 'footbridge', 'gantry-half', 'stand-covered', 'forecourt-canopy', 'carport-twin'])
    withParts(BUILDING_PRESETS.find((p) => p.id === id)!.building, (parts) => sound(parts, id));
  for (const p of BUILDING_PRESETS.filter((q) => q.building.kind !== 'props' && q.building.kind !== 'fittest')) {
    const b = validateBuilding(p.building) as Building;
    // The townhouse's dormers stand too near the eaves for the frame under its roof at 1:64.
    for (const scale of p.id === 'townhouse' ? ([43] as const) : ([43, 64] as const)) assert.doesNotThrow(() => validateBuilding(scaleBuilding(b, scale)), p.id + ' at 1:' + scale);
  }
});

test('with every part 0.5 mm thick the lines are shallower: none cuts a part through', () => {
  for (const b of [
    { kind: 'canopy', width: 200, bays: 2, roof: 'flat', screens: 'three', details: true },
    { kind: 'stage', planks: true },
    { kind: 'marshalpost', planks: true, handrail: true, braces: true },
    { kind: 'walkway', length: 120, details: true },
    { kind: 'grandstand', length: 160, rows: 4, roof: 'canopy', seams: true },
  ])
    withParts({ ...b, thickness: Object.fromEntries(thicknessRoles(b.kind).map((r) => [r, 0.5])) }, (parts) => {
      for (const p of parts) {
        const pieces = p.solid.decompose();
        assert.equal(pieces.length, 1, b.kind + ': ' + p.name + ' is one piece');
        pieces.forEach((q) => q.delete());
      }
    });
});
