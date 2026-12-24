// Buildings that follow a bend in straight sections: every part is one body
// that prints without supports on the plate, lies inside the outline the
// Planner uses and takes no space of another; the sections meet at their
// joints; saved ones open again.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, printPose, printSize, validateBuilding } from '../src/geometry/building.ts';
import { checkCurve, bendPlace, facetCount, facets } from '../src/geometry/facets.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { kitNotes } from '../src/building-kit.ts';
import { planShapes, shapeOf } from '../src/planner-buildings.ts';
import type { Vec2 } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const bend = (radius: number, angle: number, facing: 'in' | 'out') => ({ radius, angle, facing });
const CASES: Record<string, object[]> = {
  benches: [{ kind: 'bench', curve: bend(300, 60, 'in') }, { kind: 'bench', style: 'plain', count: 5, curve: bend(300, 90, 'out') }],
  hoardings: [
    { kind: 'billboard', style: 'hoarding', height: 25, clearance: 0, text: 'SLOTFORGE', curve: bend(450, 60, 'in') },
    { kind: 'billboard', style: 'hoarding', height: 25, clearance: 10, text: 'SLOTFORGE', textCut: true, curve: bend(300, 90, 'out') },
    { kind: 'billboard', style: 'hoarding', height: 15, clearance: 0, border: false, scale: 64, curve: bend(100, 120, 'out') },
  ],
  'rock galleries': [
    { kind: 'rockgallery', bend: 'in', radius: 500, angle: 45 },
    { kind: 'rockgallery', bend: 'out', radius: 300, angle: 60, relief: 8 },
    { kind: 'rockgallery', shelter: false, bend: 'in', radius: 450, angle: 45, relief: 10 },
    { kind: 'rockgallery', shelter: false, bend: 'out', radius: 250, angle: 90 },
  ],
  platforms: [
    { kind: 'platform', curve: bend(450, 45, 'in') },
    { kind: 'platform', stair: 'both', curve: bend(450, 60, 'out') },
    { kind: 'platform', stair: 'none', depth: 60, height: 45, curve: bend(200, 120, 'in') },
    { kind: 'platform', stair: 'right', depth: 50, height: 30, railingHeight: 13, boardHeight: 8, stairWidth: 15, scale: 64, curve: bend(200, 60, 'in') },
  ],
  grandstands: [
    { kind: 'grandstand', rows: 4, aisles: 1, raised: 35, stairs: 'both', railings: true, curve: bend(450, 60, 'in') },
    { kind: 'grandstand', rows: 4, aisles: 1, raised: 35, stairs: 'left', railings: true, curve: bend(500, 60, 'out') },
    { kind: 'grandstand', rows: 3, aisles: 1, build: 'frames', benchStyle: 'wood', curve: bend(450, 45, 'in') },
    { kind: 'grandstand', rows: 4, upperTier: 3, aisles: 1, curve: bend(500, 40, 'in') },
    { kind: 'grandstand', rows: 4, benchStyle: 'wood', backrests: true, roof: 'canopy', curve: bend(500, 40, 'out') },
  ],
};
for (const [name, list] of Object.entries(CASES))
  test(name + ' round a bend: every part prints, fits its place and takes no space of another', () => {
    for (const settings of list) {
      const label = JSON.stringify(settings),
        b = validateBuilding(structuredClone(settings)),
        parts = buildGarage(wasm, b, PLATE);
      try {
        assert.deepEqual(parts.map((p) => [p.id, p.name, p.role]), buildingLayout(b).parts.map((p) => [p.id, p.name, p.role]), label);
        assert.equal(new Set(parts.map((p) => p.id)).size, parts.length, 'one of each id');
        const outline = new wasm.CrossSection([shapeOf(b).outline as Vec2[]], 'NonZero').offset(0.05, 'Miter');
        for (const p of parts) {
          const at = label + ' ' + p.name;
          assert.equal(p.solid.decompose().length, 1, at + ': one body');
          const [w, d, h] = printSize(p);
          assert.ok(w <= 190.01 && d <= 190.01 && h <= 190.01, at + ': on the plate, ' + [w, d, h]);
          const printed = printPose(p);
          assert.ok(printed.slice(0.05).area() > 4, at + ': it stands on the plate');
          assert.ok(p.solid.project().subtract(outline).area() < 0.5, at + ': inside its outline');
          assert.ok(p.solid.boundingBox().min[2] > -0.01, at + ': on the table');
        }
        const faults = checkKit(parts).filter((f) => 'hits' in f || 'air' in f);
        assert.deepEqual(faults, [], label);
        // Its notes and its plan are written without a gap; saved and opened again it is the same.
        const entry = { id: 'b-1', name: 'Test', building: b, colours: {}, pose: { x: 0, y: 0, a: 0 } } as unknown as Parameters<typeof planShapes>[0];
        assert.doesNotMatch(JSON.stringify(planShapes(entry)), /null/, label);
        assert.doesNotMatch(kitNotes('Test', b as never, parts.map((p) => ({ id: p.id, name: p.name })) as never, {} as never), /NaN|undefined/, label);
        assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b, label);
      } finally {
        parts.forEach((p) => p.solid.delete());
      }
    }
  });

test('sections round a bend share their joints, and a curve is checked', () => {
  for (const facing of ['in', 'out'] as const) {
    const c = bend(400, 90, facing),
      F = facets(c, facetCount(c, 100, 50), bendPlace(c));
    assert.ok(F.n >= 7 && (F.half * 360) / Math.PI <= 12.01, 'gentle joints: ' + F.n);
    // The front corners of a section lie on its two joints, where the next begins.
    const [cx, cy] = bendPlace(c).centre;
    for (let j = 0; j <= F.n; j++) {
      const p = F.atJoint(j, 0, 0);
      assert.ok(Math.hypot(p[0] - cx, p[1] - cy) > 399.9, 'never nearer the middle than the radius');
    }
    assert.ok(facing === 'in' ? F.width(50) > F.width(0) : F.width(50) < F.width(0));
  }
  assert.equal(checkCurve(null, 'bench'), null);
  assert.throws(() => checkCurve({ radius: 400, angle: 45, facing: 'up' }, 'bench'));
  assert.throws(() => checkCurve({ radius: 400, angle: 200, facing: 'in' }, 'bench'), /angle/i);
  assert.throws(() => validateBuilding({ kind: 'platform', depth: 110, curve: bend(120, 90, 'out') }), /too tight|at least/);
  assert.throws(() => validateBuilding({ kind: 'bench', count: 8, curve: bend(200, 20, 'in') }), /bench/i);
  assert.throws(() => validateBuilding({ kind: 'rockgallery', bend: 'in', radius: 120, angle: 45 }), /too tight/);
});
