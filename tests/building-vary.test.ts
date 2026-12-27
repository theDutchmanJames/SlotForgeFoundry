// Age, Surprise me and a street of one building: what they keep, what they
// change, and that what they make can be built and printed.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { ageBuilding, canAge, cleanBuilding } from '../src/building-age.ts';
import { AGES, checkAged } from '../src/building-aged.ts';
import { checkColours } from '../src/building-colours.ts';
import { BUILDING_PRESETS, presetColours } from '../src/building-presets.ts';
import { CHANGES, surprise, surpriseParts } from '../src/building-surprise.ts';
import { checkKit, isSound } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { houseOfRow } from '../src/geometry/terrace-engine.ts';
import { OWN_STYLE, whyNoStreet } from '../src/geometry/terrace.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
// any: buildings of every kind.
const preset = (id: string): any => validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building);
const all = BUILDING_PRESETS.map((p) => ({ id: p.id, building: validateBuilding(p.building) as any, colours: checkColours(presetColours(p.id)) }));
const LEVELS = AGES.map(([id]) => id).filter((id) => id !== 'new');
const sound = (b: any) => {
  const parts = buildGarage(wasm as never, b, PLATE);
  try {
    return { sound: isSound(parts, PLATE), faults: checkKit(parts).filter((f) => f.hits || f.air).map((f) => f.name) };
  } finally {
    for (const p of parts) p.solid.delete();
  }
};

test('New after any age gives back the clean building, for every standard building', () => {
  let aged = 0;
  for (const { id, building, colours } of all) {
    if (!canAge(building)) continue;
    const clean = cleanBuilding(building, colours);
    for (const level of LEVELS) {
      const old = ageBuilding(building, colours, level);
      assert.deepEqual(validateBuilding(old.building), old.building, id + ' ' + level + ' is as it is saved');
      assert.equal(checkAged(old.colours?.aged)?.level, level);
      const back = ageBuilding(old.building, old.colours, 'new');
      assert.deepEqual(back.building, clean.building, id + ' ' + level);
      assert.deepEqual(checkColours(back.colours), checkColours(clean.colours), id + ' ' + level + ', its colours');
      aged++;
    }
  }
  assert.ok(aged > 400, String(aged));
});

test('Older is further gone, and the same number gives the same damage', () => {
  const house = preset('village-tall-house');
  const wear = LEVELS.map((l) => ageBuilding(house, null, l).building.wear);
  assert.ok(wear[0] < wear[1] && wear[1] < wear[2], wear.join());
  assert.deepEqual(ageBuilding(house, null, 'ruined', 3), ageBuilding(house, null, 'ruined', 3));
  assert.notDeepEqual(ageBuilding(house, null, 'ruined', 3).building, ageBuilding(house, null, 'ruined', 4).building);
  assert.ok(ageBuilding(house, null, 'ruined').building.roofDamage);
});

test('What was changed by hand on an aged building stays when it gets another age', () => {
  const { building, colours } = ageBuilding(preset('village-tall-house'), null, 'used');
  const mine = validateBuilding({ ...(building as object), pitch: 41 });
  assert.equal(ageBuilding(mine, colours, 'worn').building.pitch, 41);
});

test('A surprise is the same for the same number and keeps what the user relies on', () => {
  const kept = (b: any) => ({ kind: b.kind, scale: b.scale, thickness: b.thickness, passage: b.passage, clearWidth: b.clearWidth, clearHeight: b.clearHeight, span: b.span, stand: b.stand, sign: b.sign?.text, texts: JSON.stringify(b).match(/"(text|label)":"[^"]*"/g)?.sort() });
  let drawn = 0;
  for (const { id, building, colours } of all) {
    if (!surpriseParts(building).length) continue;
    for (const n of [1, 2]) {
      const made = surprise({ building, colours }, n, {});
      assert.deepEqual(made, surprise({ building, colours }, n, {}), id);
      if (!made) continue;
      drawn++;
      assert.deepEqual(validateBuilding(made.building), made.building, id);
      const was = kept(building), now = kept(made.building);
      assert.deepEqual({ ...now, texts: undefined }, { ...was, texts: undefined }, id + ' ' + n);
      for (const text of was.texts ?? []) assert.ok(now.texts?.includes(text), id + ' ' + n + ' lost ' + text);
    }
  }
  assert.ok(drawn > 300, String(drawn));
});

test('Only what may change changes', () => {
  const b = preset('village-tall-house'), none = Object.fromEntries(CHANGES.map(([id]) => [id, false]));
  for (let n = 1; n <= 6; n++) {
    const paint = surprise({ building: b, colours: null }, n, { may: { ...none, colours: true } });
    assert.ok(paint);
    assert.deepEqual(paint.building, b, 'only the colours');
    const roof = surprise({ building: b, colours: null }, n, { may: { ...none, roof: true } });
    if (!roof) continue;
    assert.deepEqual([roof.building.wallTexture, roof.building.width, roof.building.openings], [b.wallTexture, b.width, b.openings]);
  }
});

// A few of every sort, the ones with faults found in the sweep of all of them among them:
// broken pieces at a corner, vents on a rooflight, a porch over a step or under a balcony, a chimney on slates.
for (const [id, ages, draws] of [
  ['garage', ['ruined'], [1, 2]],
  ['village-tall-house', ['ruined'], []],
  ['stable', ['worn'], [1, 4]],
  ['tower', ['ruined'], [1]],
  ['parc-ferme', ['worn'], [1, 2]],
  ['ivy-cottage', [], [1]],
  ['drag-timing-booth', ['ruined'], [1]],
  ['desert-fuel-stop', ['worn'], [1]],
  ['wall-concrete', ['ruined'], [1]],
  ['stall-kiosk', [], [1]],
] as const)
  test('Aged and varied, it prints: ' + id, () => {
    const building = preset(id), colours = presetColours(id);
    // As the page does it: the next draw when one cannot be made.
    const first = (what: string, make: (i: number) => { building: any } | null) => {
      const why: string[] = [];
      for (let i = 0; i < 5; i++)
        try {
          const made = make(i);
          if (!made) continue;
          const found = sound(made.building);
          if (found.sound) return;
          why.push(found.faults.join());
        } catch (err) {
          why.push((err as Error).message);
        }
      assert.fail(id + ' ' + what + ': ' + why.join(' | '));
    };
    for (const level of ages) first(level, (i) => ageBuilding(building, colours, level, 1 + i));
    for (const n of draws) first('variation ' + n, (i) => surprise({ building, colours }, n * 100 + i, {}));
  });

test('A street of one building: its houses are variations of it, and it is saved and scaled whole', () => {
  const source = { name: 'Mine', building: preset('garage'), colours: null };
  const row: any = validateBuilding({ kind: 'terrace', style: OWN_STYLE, count: 3, number: 7, differ: '3', age: 'mixed', source });
  assert.equal(row.houses.length, 3);
  assert.equal(new Set(row.houses.map((h: any) => JSON.stringify(h))).size, 3);
  // As a file has it: without what is undefined.
  const filed = (b: unknown) => JSON.parse(JSON.stringify(b));
  assert.deepEqual(filed(validateBuilding(filed(row))), filed(row));
  const same: any = validateBuilding({ kind: 'terrace', style: OWN_STYLE, count: 3, number: 7, differ: '3', age: 'mixed', source });
  assert.deepEqual(same.houses, row.houses);
  for (const scale of [24, 43, 64] as const) assert.equal((validateBuilding(scaleBuilding(row, scale)) as any).houses.length, 3);
  assert.equal(whyNoStreet(source.building), null);
  assert.ok(whyNoStreet(preset('container')));
  const found = sound(row);
  assert.deepEqual(found.faults, []);
});

test('A street of a worn house is new when it is asked to be', () => {
  const worn = ageBuilding(preset('village-tall-house'), null, 'worn'), street = (age: string): any => validateBuilding({ kind: 'terrace', style: OWN_STYLE, count: 2, age, source: { name: 'Mine', building: worn.building, colours: worn.colours } });
  for (const h of street('new').houses) assert.deepEqual([h.building.wear, h.building.roofDamage ?? null, h.building.damage.length], [0, null, 0]);
  for (const h of street('ruined').houses) assert.equal(checkAged(h.colours.aged)?.level, 'ruined');
});

test('A hole above a foot of stones is made in a pattern without single bricks to follow too', () => {
  const house = preset('ticket-office'), d = { wall: 'back', at: 33, width: 26, depth: 20, kind: 'hole', storey: 0, above: 30, edge: 'bricks', skin: 4, rubble: 0, number: 49 };
  for (const wallTexture of ['brick', 'flemish']) {
    const b: any = validateBuilding({ ...house, wallTexture, lowerTexture: 'stone', lowerHeight: 14.5, openings: house.openings.filter((o: any) => o.wall !== 'back'), extras: [], damage: [d] });
    for (const p of buildGarage(wasm as never, b, PLATE)) p.solid.delete();
  }
});

test('A shop window under an awning breaks, it is not boarded up: the boards would run into the awning', () => {
  for (let n = 1; n <= 12; n++) {
    const b: any = ageBuilding(preset('city-hotel'), null, 'ruined', n).building;
    for (const s of [b, ...b.upper]) for (const o of s.openings) if (o.awning) assert.notEqual(o.state, 'boarded');
  }
});

test('The pavement of a wide house comes in pieces that fit the plate, on both sides of what stands in it', () => {
  const row = validateBuilding({ kind: 'terrace', style: OWN_STYLE, count: 2, number: 11, source: { name: 'Mine', building: preset('auction-hall'), colours: null } });
  const parts = houseOfRow(wasm as never, row, 0, PLATE), long = (id: string) => parts.filter((p) => p.id.startsWith(id)).reduce((t, p) => { const { min, max } = p.solid.boundingBox(); return t + max[0] - min[0]; }, 0);
  try {
    for (const p of parts.filter((q) => q.id.includes('pavement'))) {
      const { min, max } = p.solid.boundingBox();
      assert.ok(!p.solid.isEmpty() && max[0] - min[0] <= 190, p.id + ' ' + (max[0] - min[0]));
    }
    assert.ok(parts.some((p) => p.id === 'pavement-2'));
    assert.ok(long('pavement') > 0.5 * (row as any).houses[0].building.width, String(long('pavement')));
  } finally {
    for (const p of parts) p.solid.delete();
  }
});

test('A house with scaffolding round a corner stands in a street without it', () => {
  const row = validateBuilding({ kind: 'terrace', style: OWN_STYLE, count: 2, differ: '0', source: { name: 'Mine', building: preset('house-going-up'), colours: null } });
  const parts = buildGarage(wasm as never, row, PLATE);
  try {
    assert.ok(parts.length > 10 && parts.every((p) => p.solid && !p.solid.isEmpty()));
  } finally {
    for (const p of parts) p.solid.delete();
  }
});

test('An aged record that is not one is left out, and an old file has none', () => {
  assert.equal((checkColours({ aged: { level: 'ancient' } }) as any).aged, undefined);
  assert.equal((checkColours({ walls: 0xffffff }) as any).aged, undefined);
});

test('The mountain and seaside kinds get other looks by chance, and what the track needs stays', () => {
  const keep: Record<string, string[]> = { viaduct: ['top', 'span', 'clearance', 'width', 'arches', 'archesLeft', 'archesRight'], snowgallery: ['bend', 'span', 'clearance', 'length', 'radius', 'angle'], promenade: ['length', 'depth', 'high'], pier: ['under', 'head', 'span', 'clearance', 'trackAt', 'length'], lighthouse: ['foot', 'head'], beachhuts: ['huts', 'width', 'depth', 'firstNumber'] };
  for (const { id, building, colours } of all.filter((p) => p.building.kind in keep)) {
    const seen = new Set<string>();
    for (let n = 1; n <= 6; n++) {
      const made = surprise({ building, colours }, n, {});
      if (!made) continue;
      for (const key of keep[building.kind]) assert.deepEqual(made.building[key], building[key], id + ' ' + key);
      if (n < 3) assert.deepEqual(sound(made.building), { sound: true, faults: [] }, id + ' ' + n);
      seen.add(JSON.stringify(made.building));
    }
    assert.ok(seen.size >= 4, id + ': ' + seen.size + ' different');
  }
});

test('in a street down a slope the add-ons go up with their house', () => {
  const building = preset('crash-test-hall'), porch = (b: any) => b.extras.find((e: any) => e.type === 'porch').height; // on the floor of the house
  const row: any = validateBuilding({ kind: 'terrace', style: OWN_STYLE, count: 3, number: 2, differ: '0', fall: 'left', source: { name: 'Mine', building, colours: null } });
  const heights = row.houses.map((h: any) => h.building.baseHeight);
  assert.ok(new Set(heights).size > 1, 'the street goes down');
  for (const h of row.houses) assert.equal(porch(h.building), porch(building));
  // Others with add-ons measured from the table: a covered walkway, pipes.
  for (const id of ['desert-motel', 'process-works', 'school-clock-tower', 'filling-station']) assert.doesNotThrow(() => validateBuilding({ kind: 'terrace', style: OWN_STYLE, count: 3, number: 2, differ: '0', fall: 'left', source: { name: 'Mine', building: preset(id), colours: null } }), id);
});
