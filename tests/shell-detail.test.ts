// The finer details of shaped and connected buildings: set-back windows,
// corner stones at any angle, cornices, bands, roof textures, ridge tiles and
// felt. Each part stays one piece, prints over nothing and clears the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { canDetail, detailed, simple } from '../src/building-detail.ts';
import { kitNotes } from '../src/building-kit.ts';
import { buildGarage, buildingLayout, validateBuilding, type Building, type PosedPart } from '../src/geometry/building.ts';
import { TRIM_MARK, DOOR_MARK, jointMarks } from '../src/geometry/building-texture.ts';
import { overAir } from './print-checks.ts';
import type { Manifold } from '../src/types.ts';
const wasm = await Module();
wasm.setup();

type Part = PosedPart & { id: string; name: string; role?: string; solid: Manifold };
type Plate = { width: number; depth: number } | null;
const withParts = (b: object, fn: (parts: Part[]) => void, plate: Plate = { width: 256, depth: 256 }) => {
  const parts = buildGarage(wasm, b, plate) as unknown as Part[];
  try {
    fn(parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
/** Every part in one piece, over nothing, and clear of every other. */
const sound = (b: object, name: string, plate?: Plate) =>
  withParts(b, (parts) => {
    for (const p of parts) {
      const bodies = p.solid.decompose();
      bodies.forEach((q) => q.delete());
      assert.equal(bodies.length, 1, name + ': ' + p.id + ' in one piece');
      if (!/^(base|floor)/.test(p.id)) assert.ok(overAir(p) < 0.5, name + ': ' + p.id + ' prints over nothing');
    }
    const box = parts.map((p) => p.solid.boundingBox());
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++) {
        if ([0, 1, 2].some((k) => box[i].min[k] > box[j].max[k] || box[j].min[k] > box[i].max[k])) continue;
        const both = parts[i].solid.intersect(parts[j].solid),
          v = both.volume();
        both.delete();
        assert.ok(v < 0.05, name + ': ' + parts[i].id + ' and ' + parts[j].id + ' overlap by ' + v);
      }
  }, plate);
const win = (wall: string, at: number, more = {}) => ({ wall, type: 'window', at, width: 24, height: 30, sill: 14, sash: 'sash', ledge: true, lintel: true, head: 'keystone', across: 2, up: 2, ...more });
const door = (wall: string, at: number, more = {}) => ({ wall, type: 'door', at, width: 22, height: 44, sill: 0, leaf: 'six', lintel: true, head: 'pediment', jambs: true, ...more });
const FINE = { quoins: true, ridgeTiles: true, felt: true };
const shaped = (shape: string, roofShape: string, more = {}) => ({
  kind: 'footprint', shape, width: 190, depth: 170, wing: 70, height: 72, roofShape, pitch: 30, domeRise: 30, overhang: 5, wallTexture: 'brick', roofTexture: 'tile', bands: true, cornice: 'moulded', ...FINE,
  openings: shape === 'round' ? [] : [win('edge-1', 45), door('edge-2', 38)],
  upper: [{ height: 60, wallTexture: 'planks', openings: shape === 'round' ? [] : [win('edge-1', 48, { sash: 'casement', head: 'bricks' })] }],
  ...more,
});
const halls = (roofType: string) => ({
  kind: 'sections', ...FINE, roofTexture: 'tile',
  sections: [
    { id: 's1', name: 'Hall', roofType, wallTexture: 'brick', openings: [win('front', 110), door('front', 170, { head: 'hood' })] },
    { id: 's2', name: 'Wing', parent: 's1', side: 'front', offset: 0, width: 70, depth: 60, height: 60, roofType, wallTexture: 'stone', openings: [win('front', 35, { frame: true, head: 'bricks' })] },
  ],
});

for (const shape of ['L', 'U', 'octagon', 'round'])
  test('every detail at once on a shaped building: ' + shape, () => {
    sound(shaped(shape, 'hip'), shape + ' hip');
    sound(shaped(shape, 'flat', { cornice: 'dentils', upper: [] }), shape + ' flat');
  });
test('every detail at once under a sawtooth and a dome', () => {
  sound(shaped('L', 'sawtooth', { cornice: 'plain', roofTexture: 'metal' }), 'sawtooth');
  sound(shaped('octagon', 'dome'), 'dome');
});
test('a wide and a narrow wing under level ridges: the cornice and stones stay under both roofs', () => {
  for (const cornice of ['moulded', 'none']) sound({ kind: 'footprint', shape: 'rectangle', width: 230, depth: 190, height: 70, roofShape: 'hip', overhang: 4, wallTexture: 'stone', cornice, ...FINE, courtyards: [{ x: 70, y: 60, width: 90, depth: 70 }] }, 'court ' + cornice);
});
test('every detail at once on a connected building, whatever its roofs', () => {
  for (const roof of ['flat', 'slope', 'gable', 'hip']) sound(halls(roof), roof);
});
test('a wall square to the plan prints face up on a many-sided building', () =>
  withParts({ kind: 'footprint', shape: 'round', sides: 12, width: 187.5, depth: 187.5, wallTexture: 'stone', lowerTexture: 'ashlar', lowerHeight: 18, upper: [{ height: 60, wallTexture: 'brick' }] }, (parts) => {
    for (const p of parts.filter((q) => q.role === 'wall')) assert.ok(overAir(p) < 0.5, p.id);
  }));
test('cut to a small plate, the walls keep their stones, sills and keystones', () => {
  const b = shaped('L', 'flat', { upper: [], roofTexture: 'plain' });
  const walls = (plate: Plate) => {
    let v = 0;
    withParts(b, (parts) => parts.filter((p) => p.role === 'wall').forEach((p) => (v += p.solid.volume())), plate);
    return v;
  };
  const whole = walls({ width: 256, depth: 256 }), cut = walls({ width: 120, depth: 120 });
  assert.ok(Math.abs(whole - cut) < whole * 1e-4, whole + ' whole, ' + cut + ' cut');
});
test('the layout names the parts that are built, sashes for set-back windows', () => {
  for (const b of [shaped('octagon', 'hip'), halls('gable')])
    withParts(b, (parts) => {
      const names = (list: readonly { id: string; name: string }[]) => list.map((p) => p.id + ' ' + p.name).sort();
      assert.deepEqual(names(parts), names(buildingLayout(b).parts as { id: string; name: string }[]));
      assert.ok(parts.some((p) => /sash-\d/.test(p.id)));
    }, { width: 400, depth: 400 });
});
test('stones, sills and doors take the colours of the trim and the doors', () =>
  withParts(shaped('octagon', 'flat', { upper: [] }), (parts) => {
    const marks = parts.filter((p) => p.role === 'wall').flatMap((p) => [...(jointMarks(p.solid.getMesh())?.marks ?? [])]);
    assert.ok(marks.includes(TRIM_MARK) && marks.includes(DOOR_MARK));
  }));
test('none of it is there unasked', () => {
  const b = validateBuilding({ kind: 'footprint', shape: 'L', openings: [{ wall: 'edge-1', type: 'window', at: 60, width: 30, height: 26, sill: 20, frame: true, across: 2, up: 1 }] }) as unknown as Record<string, unknown> & { openings: object[] };
  for (const k of ['quoins', 'bands', 'ridgeTiles', 'felt']) assert.equal(b[k], false, k);
  assert.deepEqual([b.cornice, b.roofTexture], ['none', 'plain']);
  for (const k of ['sash', 'head', 'jambs']) assert.ok(!Object.hasOwn(b.openings[0], k), k);
});
test('Detailed and Simple on shaped and connected buildings', () => {
  for (const p of BUILDING_PRESETS.filter((q) => ['footprint', 'sections'].includes((q.building as { kind?: string }).kind ?? ''))) {
    assert.ok(canDetail(p.building as object));
    const bare = simple(p.building as unknown as Building), fine = detailed(bare);
    assert.ok(!/"(sash|head|jambs)"/.test(JSON.stringify(bare)), p.id + ' made simple');
    assert.deepEqual(simple(simple(fine)), simple(fine), p.id + ' made simple twice');
    if (JSON.stringify(bare).includes('"window"')) assert.ok(JSON.stringify(fine).includes('"sash"'), p.id + ' made detailed');
  }
});
test('what does not go together is refused in words', () => {
  const b = { kind: 'footprint', shape: 'octagon' };
  assert.throws(() => validateBuilding({ ...b, cornice: 'gold' }), /cornice from the list/);
  assert.throws(() => validateBuilding({ ...b, roofTexture: 'gold' }), /roof texture from the list/);
  assert.throws(() => validateBuilding({ ...b, quoins: 1 }), /corner stones/);
  assert.throws(() => validateBuilding({ kind: 'footprint', height: 60, cornice: 'moulded', openings: [win('edge-1', 45, { height: 34 })] }), /The cornice takes the top/);
});
test('the notes tell how the windows go in and what to paint first', () =>
  withParts(shaped('octagon', 'hip'), (parts) => {
    const notes = kitNotes('Test', validateBuilding(shaped('octagon', 'hip')) as unknown as Parameters<typeof kitNotes>[1], parts as unknown as Parameters<typeof kitNotes>[2], {} as Parameters<typeof kitNotes>[3]);
    assert.match(notes, /drop each window into its hole/);
    assert.match(notes, /Corner stones, the bands between the storeys, the cornice and ridge tiles are part of the parts/);
  }));
