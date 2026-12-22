// Rounded edges: the outside top edge of the base and of a flat roof.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';

const wasm = await Module();
wasm.setup();
const built = (b: object, plate: { width: number; depth: number; margin: number } | null = null) => buildGarage(wasm, b, plate);
const free = (...kits: ReturnType<typeof built>[]) => kits.flat().forEach((p) => p.solid.delete());
const volume = (kit: ReturnType<typeof built>, id: RegExp) => kit.filter((p) => id.test(p.id)).reduce((s, p) => s + p.solid.volume(), 0);
const FP = { kind: 'footprint', shape: 'rectangle', width: 120, depth: 100, openings: [] };

test('a quarter round along the whole edge, mitred at the corners', () => {
  const sharp = built(FP), round = built({ ...FP, edgeRound: 1 });
  // The base reaches 3 mm out all round: 126 × 106. Four facets of a quarter round of 1 mm.
  let section = 0;
  for (let k = 0, x0 = 0, z0 = 0; k < 4; k++) {
    const a = ((k + 1) / 4) * (Math.PI / 2), x1 = 1 - Math.cos(a), z1 = Math.sin(a);
    section += ((1 - z0 + 1 - z1) / 2) * (x1 - x0);
    [x0, z0] = [x1, z1];
  }
  const cut = volume(sharp, /^base/) - volume(round, /^base/), edge = 2 * (126 + 106);
  assert.ok(cut < section * edge && cut > section * (edge - 8), cut + ' of ' + section * edge);
  // Nothing else changes but the flat roof.
  assert.ok(volume(sharp, /^roof/) > volume(round, /^roof/) + 50);
  assert.ok(Math.abs(volume(sharp, /^edge/) - volume(round, /^edge/)) < 1e-6);
  free(sharp, round);
});

test('inside corners and courtyards are rounded too, and nothing past the edge is cut', () => {
  for (const b of [{ ...FP, shape: 'L', width: 160, depth: 140, wing: 60 }, { ...FP, width: 200, depth: 170, courtyards: [{ shape: 'rectangle', x: 70, y: 60, width: 60, depth: 50 }] }]) {
    const sharp = built(b), round = built({ ...b, edgeRound: 1.2 });
    assert.deepEqual(checkKit(round), []);
    for (const id of ['base', 'roof']) {
      const p = sharp.find((q) => q.id === id)!, q = round.find((x) => x.id === id)!;
      const gone = p.solid.subtract(q.solid), box = q.solid.boundingBox(), top = p.solid.boundingBox().max[2];
      assert.ok(gone.boundingBox().min[2] > top - 1.2 - 1e-6, 'only the top 1.2 mm');
      // What went lies within 1.2 mm of the outline.
      const plan = p.solid.project(), inner = plan.offset(-1.21, 'Miter', 4), core = inner.extrude(200), inside = gone.intersect(core);
      assert.ok(inside.volume() < 1e-3, id + ': ' + inside.volume());
      assert.ok(Math.abs(box.max[2] - top) < 1e-6);
      for (const s of [gone, plan, inner, core, inside]) s.delete();
    }
    free(sharp, round);
  }
});

test('a slab cut to fit the plate keeps its seams sharp', () => {
  const b = { ...FP, width: 300, depth: 100 }, plate = { width: 200, depth: 200, margin: 0 };
  const whole = built({ ...b, edgeRound: 1 }), pieces = built({ ...b, edgeRound: 1 }, plate);
  assert.ok(pieces.filter((p) => /^base/.test(p.id)).length > 1);
  assert.ok(Math.abs(volume(whole, /^base/) - volume(pieces, /^base/)) < 0.5);
  free(whole, pieces);
});

test('a base that prints upside down is bevelled, sloped roofs stay sharp, the kit still goes together', () => {
  const sharp = built({ roof: 'gable' }), round = built({ roof: 'gable', edgeRound: 1 });
  const base = round.find((p) => p.id === 'base')!;
  // Half a millimetre down the bevel stands half a millimetre in: 45°.
  const at = (z: number) => { const s = base.solid.slice(z), b = s.bounds(); s.delete(); return b.max[0]; };
  const top = base.solid.boundingBox().max[2], out = base.solid.boundingBox().max[0];
  assert.ok(Math.abs(out - at(top - 0.5) - 0.5) < 0.01, 'in by ' + (out - at(top - 0.5)));
  assert.ok(Math.abs(volume(sharp, /^roof/) - volume(round, /^roof/)) < 1e-6);
  assert.deepEqual(checkKit(round), checkKit(sharp));
  free(sharp, round);
  assert.throws(() => validateBuilding({ edgeRound: 2 }), /Rounded edges must be between 0 and 1\.5 mm/);
  assert.throws(() => validateBuilding({ ...FP, edgeRound: -1 }), /Rounded edges must be between 0 and 1\.5 mm/);
});
