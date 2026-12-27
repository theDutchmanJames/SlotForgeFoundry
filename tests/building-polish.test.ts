// The details of the buildings redone after the review of December 2026:
// railings in seven styles, stairs open under their steps, pit buildings with
// walls of masonry and window frames, balconies with the floor's texture,
// single seats, a box sign with letters and a tyre bridge with a name.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildingPaint } from '../src/building-colours.ts';
import { buildGarage, buildingLayout, printSize, validateBuilding } from '../src/geometry/building.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { RAILING_STYLES } from '../src/geometry/railing-panel.ts';
import { checkKit, overAir } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 220, depth: 220, margin: 0 };
type Part = ReturnType<typeof buildGarage>[number];
const withParts = (b: object, fn: (parts: Part[], part: (id: string) => Part) => void) => {
  const parts = buildGarage(wasm, b, PLATE);
  try {
    fn(parts, (id) => {
      const p = parts.find((q) => q.id === id);
      assert.ok(p, 'there is a part ' + id + ' among ' + parts.map((q) => q.id));
      return p;
    });
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const total = (parts: Part[], id: string) => parts.filter((p) => p.id.startsWith(id)).reduce((v, p) => v + p.solid.volume(), 0);
const styles = RAILING_STYLES.map((s) => s[0] as string);
const preset = (id: string) => BUILDING_PRESETS.find((p) => p.id === id)!.building;

test('a railing of every style is one flat body, on a platform and beside its stairs', () => {
  assert.deepEqual([...styles].sort(), ['balusters', 'bars', 'clay', 'clovers', 'diamonds', 'glass', 'hearts', 'iron', 'lattice', 'mesh', 'pines', 'rounds', 'solid', 'wires']);
  for (const railingStyle of styles)
    withParts({ kind: 'platform', railingStyle, stair: 'both' }, (parts) => {
      const rails = parts.filter((p) => /^(rail|stair)-/.test(p.id));
      assert.ok(rails.length >= 5, railingStyle);
      checkKit(rails, PLATE, railingStyle + ': ');
      assert.ok(rails.filter((p) => /^rail/.test(p.id)).every((p) => printSize(p)[2] < 4), railingStyle + ' lies flat');
    });
});

test('a staircase left open: less plastic, still one body that prints without supports', () => {
  const b = { door: 'none', height: 60, upper: [{ height: 40 }], access: 'stairs', accessWall: 'left', accessAt: -30, accessTo: '2' };
  const volume = (openStairs: boolean) => {
    let v = 0;
    withParts({ ...b, openStairs }, (_, part) => {
      const s = part('access');
      checkKit([s], PLATE, 'open ' + openStairs + ': ');
      v = s.solid.volume();
    });
    return v;
  };
  assert.ok(volume(true) < 0.8 * volume(false));
});

test('pit buildings: walls of masonry, frames round the end windows, no railing between two roofs as high', () => {
  for (const wallTexture of ['plain', 'brick', 'block', 'ashlar', 'stone'])
    for (const b of [{ kind: 'pitbays', types: ['single', 'box', 'podium', 'box'], ends: true, felt: true, lines: true, roofRailing: true, wallTexture }, { kind: 'pitmodule', bays: 2, ends: true, felt: true, lines: true, wallTexture }])
      withParts(b, (parts) => {
        const label = b.kind + ' ' + wallTexture + ': ';
        assert.deepEqual(parts.map((p) => p.id), buildingLayout(b).parts.map((p) => p.id), label + 'the layout names every part');
        for (const p of parts) assert.equal(p.solid.decompose().length, 1, label + p.name + ' is one body');
        const frames = parts.filter((p) => /^endwindow-/.test(p.id));
        assert.equal(frames.length, b.kind === 'pitbays' ? 6 : 8, label);
        checkKit(frames, PLATE, label);
        const kinds = jointMarks(parts.find((p) => p.id === 'bay-1')!.solid.getMesh());
        assert.equal(kinds?.kind, wallTexture, label);
        if (b.kind === 'pitbays') assert.deepEqual(parts.map((p) => p.id).filter((id) => /^roof(left|right)/.test(id)), ['roofleft-1', 'roofleft-2', 'roofright-4'], label);
      });
  assert.throws(() => buildingLayout({ kind: 'pitbays', wallTexture: 'wicker' }), /what the walls of the pit building/);
});

test('a balcony has the texture of the floor, clear of its railing', () => {
  const b = { door: 'none', floorTexture: 'boards', upper: [{ height: 45, balcony: 25, railing: true }] };
  const at = (floorTexture: string) => {
    let v = 0;
    withParts({ ...b, floorTexture }, (_, part) => {
      const probe = wasm.Manifold.cube([60, 12, 10]).translate([30, -15, part('floor2').solid.boundingBox().max[2] - 1]);
      const hit = part('floor2').solid.intersect(probe);
      v = hit.volume();
      probe.delete();
      hit.delete();
    });
    return v;
  };
  assert.ok(at('boards') < at('plain') - 1, 'joints between the boards of the balcony');
});

test('single seats, straight and on a curve: strips of one body each, over nothing', () => {
  for (const extra of [{}, { curve: { radius: 450, angle: 45, facing: 'in' } }, { curve: { radius: 450, angle: 45, facing: 'out' } }])
    withParts({ kind: 'grandstand', rows: 4, aisles: 1, benchStyle: 'seats', ...extra }, (parts) => {
      const seats = parts.filter((p) => /^seats-/.test(p.id));
      assert.ok(seats.length >= 4, JSON.stringify(extra));
      for (const p of seats) assert.ok(overAir(p) <= 0.5, p.name + ' prints ' + overAir(p));
      for (const p of parts) assert.equal(p.solid.decompose().length, 1, p.name);
    });
});

test('a box sign shows its letters on both faces; one too small for them goes without', () => {
  const b = { kind: 'gantry', type: 'half', sign: true, members: 'lattice', boardHeight: 34, reach: 190 };
  const face = (extra: object) => {
    let v = 0;
    withParts({ ...b, ...extra }, (parts) => {
      checkKit(parts.filter((p) => /^sign/.test(p.id)), PLATE, 'sign: ');
      assert.ok(Math.abs(total(parts, 'signface-front') - total(parts, 'signface-back')) < 1);
      v = total(parts, 'signface-front');
    });
    return v;
  };
  assert.ok(face({ text: 'PIT LANE' }) > face({ text: '' }) + 10);
});

test('a tyre bridge carries its name, or none', () => {
  const side = (text: string) => {
    let v = 0;
    withParts({ kind: 'tyrebridge', text }, (parts) => {
      checkKit(parts.filter((p) => !/^deck/.test(p.id)), PLATE, text + ': ');
      v = parts.reduce((s, p) => s + p.solid.volume(), 0);
    });
    return v;
  };
  assert.ok(side('RACING TYRES') > side('') + 10);
});

test("a sign's letters show on its board when doors and trim share a colour", () => {
  const sign = { id: 'sign', role: 'wall', joints: { kind: 'plain', surface: 'wall', marks: [6, 7] } } as unknown as Parameters<ReturnType<typeof buildingPaint>>[0];
  const p = buildingPaint({ set: 'racing' }, [sign])(sign)!;
  assert.notEqual(p.door, p.trim);
});

test('the buildings the review found wanting build whole at every scale', () => {
  for (const id of ['garage', 'vip', 'pit-boxes', 'pit-building', 'gantry-sign', 'footbridge', 'stairs-switchback', 'platform-both', 'pit-tower'])
    // A pit bay, printed on its end, and a tall staircase do not fit a printer at 1:24.
    for (const scale of /^pit-/.test(id) ? ([32, 43, 64] as const) : ([32, 24, 43, 64] as const))
      withParts(scale === 32 ? preset(id) : scaleBuilding(validateBuilding(preset(id)), scale), (parts) => parts.forEach((p) => assert.equal(p.solid.decompose().length, 1, id + ' 1:' + scale + ': ' + p.name)));
});
