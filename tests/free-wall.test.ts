// The free-standing wall: every texture, top, plan and opening builds whole
// pieces that fit the plate, lock without touching and print without
// supports; its gate, its steps, its outline on the plan and its kit's notes.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { kitNotes, type KitBuilding } from '../src/building-kit.ts';
import { buildGarage, printSize, validateBuilding, type Building, type PosedPart } from '../src/geometry/building.ts';
import { FREE_WALL, WALL_OPENINGS, WALL_PLANS, WALL_STONES, WALL_TOPS, freeWallFootprint, freeWallGap, freeWallLayout, freeWallOutline, type FreeWall } from '../src/geometry/free-wall.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import type { Manifold } from '../src/types.ts';
const wasm = await Module();
wasm.setup();

type Part = PosedPart & { id: string; name: string; role: string; solid: Manifold };
const PLATE = { width: 200, depth: 200, margin: 5 };
/** The parts as laid out: its thickness and scale are taken off before its own settings are read. */
const laidOut = (b: FreeWall) => {
  const { thickness: _t, scale: _s, ...own } = b as FreeWall & { thickness?: object; scale?: number };
  return withBuilding(b as never, () => freeWallLayout(own, PLATE)).parts;
};
const wall = (more: object = {}) => validateBuilding({ kind: 'freewall', ...more }) as unknown as FreeWall;
const withParts = (b: object, fn: (parts: Part[]) => void) => {
  const parts = buildGarage(wasm, b as Building, PLATE) as unknown as Part[];
  try {
    fn(parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
/** Whole pieces, as laid out, on the plate and on the table, clear of each other, printing without supports. */
const sound = (b: FreeWall, label: string) =>
  withParts(b, (parts) => {
    assert.deepEqual(parts.map((p) => p.id + p.name), laidOut(b).map((p) => p.id + p.name), label);
    const [x0, y0, x1, y1] = withBuilding(b as never, () => freeWallFootprint(b));
    for (const p of parts) {
      const bodies = p.solid.decompose();
      bodies.forEach((x) => x.delete());
      assert.equal(bodies.length, 1, label + ': ' + p.name + ' in one piece');
      const [w, d] = printSize(p as never);
      assert.ok(Math.max(w, d) <= 190.01, label + ': ' + p.name + ' fits the plate: ' + w + ' × ' + d);
      const { min, max } = p.solid.boundingBox();
      assert.ok(min[0] >= x0 - 0.01 && min[1] >= y0 - 0.01 && max[0] <= x1 + 0.01 && max[1] <= y1 + 0.01 && min[2] >= -0.01, label + ': ' + p.name + ' within its footprint');
    }
    const found = (checkKit(parts as never) as { name: string; air?: unknown; hits?: unknown }[]).filter((f) => f.air || f.hits);
    assert.deepEqual(found, [], label);
  });

for (const [texture, name] of WALL_STONES)
  test('a wall of ' + name.toLowerCase() + ' under every top', () => {
    for (const [top] of WALL_TOPS) sound(wall({ texture, top, thick: 10, length: 230, height: 30, steps: 1 }), texture + ' ' + top);
  });

for (const [plan, name] of WALL_PLANS)
  test('a wall running ' + name.toLowerCase() + ', with pillars and without, with every opening', () => {
    WALL_OPENINGS.forEach(([opening], i) => sound(wall({ plan, opening, pillars: i % 2 === 0, place: ['left', 'middle', 'right'][i % 3], length: 300, side: 140, steps: i % 3 }), plan + ' ' + opening));
  });

test('rock keeps its slots as deep as its dovetails where the front steps, and no ledge too steep', () => {
  sound(wall({ plan: 'three', length: 300, side: 90, height: 42.5, thick: 12.5, texture: 'rock', spacing: 60, opening: 'boarded', gateWidth: 48, place: 'right', steps: 1, drop: 14.5 }), 'stepped rock');
  sound(wall({ plan: 'yard', length: 197.5, side: 200, height: 28, thick: 22.5, texture: 'rock', pillars: false }), 'thick rock');
});

test('the standard walls are sound at every scale', () => {
  const walls = BUILDING_PRESETS.filter((p) => p.building.kind === 'freewall');
  assert.ok(walls.length >= 7);
  for (const p of walls) for (const scale of [24, 43, 64] as const) sound(validateBuilding(scaleBuilding(validateBuilding(p.building as never), scale)) as unknown as FreeWall, p.id + ' 1:' + scale);
});

test('a wall too thin for a dovetail is glued end to end, and says so', () => {
  const thin = wall({ thick: 3, length: 400, pillars: false });
  sound(thin, 'thin');
  const notes = (b: FreeWall) => withNotes(b);
  assert.match(notes(thin), /Glue the pieces end to end/);
  assert.match(notes(wall({ length: 400 })), /slides down over the dovetail/);
});
const withNotes = (b: FreeWall) => {
  const text = kitNotes('Test', b as unknown as KitBuilding, laidOut(b) as never, {} as never) as unknown;
  return Array.isArray(text) ? text.join('\n') : String(text);
};

test('its front steps down from left to right, and its height is at its lowest', () => {
  withParts(wall({ steps: 2, drop: 7, height: 30, pillars: false, top: 'flat', length: 150 }), ([p]) => {
    const high = (x: number) => {
      const slab = p.solid.trimByPlane([1, 0, 0], x - 1), thin = slab.trimByPlane([-1, 0, 0], -(x + 1));
      const z = thin.boundingBox().max[2];
      slab.delete();
      thin.delete();
      return z;
    };
    assert.deepEqual([25, 75, 125].map((x) => Math.round(high(x))), [44, 37, 30]);
  });
});

test('a gate hangs between its pillars, clear of them and of the table', () => {
  for (const opening of ['farm', 'boarded', 'iron']) {
    const b = wall({ opening, gateWidth: 50 }), gap = freeWallGap(b)!;
    withParts(b, (parts) => {
      const gate = parts.find((p) => p.id === 'gate')!.solid.boundingBox();
      assert.ok(gate.min[0] >= gap[0] + FREE_WALL.play - 0.01 && gate.max[0] <= gap[1] - FREE_WALL.play + 0.01 && gate.min[2] > 1, opening);
    });
  }
  withParts(wall({ opening: 'gap' }), (parts) => assert.ok(!parts.some((p) => p.id === 'gate')));
});

test('on the plan a wall round a corner takes only its own ground', () => {
  const area = (ring: readonly (readonly number[])[]) => Math.abs(ring.reduce((s, [x, y], i) => s + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0)) / 2;
  const [x0, y0, x1, y1] = freeWallFootprint(wall({ plan: 'corner' })), all = (x1 - x0) * (y1 - y0);
  assert.ok(area(freeWallOutline(wall({ plan: 'corner' }))) < 0.3 * all);
  assert.ok(area(freeWallOutline(wall({ plan: 'three' }))) < 0.4 * all);
  assert.ok(Math.abs(area(freeWallOutline(wall({ plan: 'yard' }))) - all) < 1e-6);
});

test('what does not fit is refused in plain words', () => {
  assert.throws(() => wall({ texture: 'gold' }), /what the wall is built of/);
  assert.throws(() => wall({ steps: 9 }), /how often the wall steps down/);
  assert.throws(() => wall({ opening: 'gap', length: 60 }), /too short for its opening: at least \d+ mm/);
  assert.throws(() => wall({ height: 5 }), /too low for its top/);
  assert.throws(() => wall({ thick: 1 }), /at least \d+ mm thick/);
  assert.throws(() => wall({ plan: 'yard', side: 20 }), /long and deep/);
  assert.throws(() => wall({ colour: 'red' }), /unknown setting: colour/);
});

test('a wall along a curve follows its radius on either side, every texture and thickness', () => {
  WALL_STONES.forEach(([texture], i) => {
    for (const bend of ['in', 'out']) {
      const b = wall({ plan: 'curve', texture, bend, radius: [150, 450, 1000][i % 3], angle: [90, 45, 25][i % 3], thick: texture === 'rock' ? 14 : 8, pillars: i % 2 === 0, top: WALL_TOPS[i % 4][0], steps: i % 2 });
      assert.ok(Math.abs(b.length - (b.radius * b.angle * Math.PI) / 180) < 0.06, 'its length follows');
      sound(b, texture + ' ' + bend);
      // Every point of it within its thickness of the curve, its middle at the middle of the front.
      withParts(b, (parts) => {
        const cy = bend === 'in' ? -b.radius : b.radius,
          out = 4; // a pillar and its cap
        for (const p of parts) {
          const { vertProperties: v, numProp: n } = p.solid.getMesh();
          for (let q = 0; q < v.length; q += n) {
            const r = Math.hypot(v[q] - b.length / 2, v[q + 1] - cy) - b.radius;
            const y = bend === 'in' ? r : -r;
            assert.ok(y > -out && y < b.thick + out, texture + ' ' + bend + ': ' + y);
          }
        }
      });
    }
  });
});

test('a curved wall says what does not fit its curve; a saved straight wall is as it was', () => {
  assert.throws(() => wall({ plan: 'curve', radius: 20 }), /radius of at least/);
  assert.throws(() => wall({ plan: 'curve', radius: 3000, angle: 120 }), /Change the radius or the angle/);
  assert.throws(() => wall({ plan: 'curve', angle: 200 }), /between 5 and 180°/);
  assert.throws(() => wall({ plan: 'curve', radius: 60, angle: 180, opening: 'iron', gateWidth: 80 }), /too wide for this curve/);
  assert.equal(wall({ length: 333 }).length, 333);
  assert.equal(wall({ plan: 'curve' }).length, wall(wall({ plan: 'curve' })).length, 'checked twice it is the same');
});

test('a pillar holds on to its wall whatever the wall is built of', () => {
  // Corner and three-sided walls, ruined, where a pillar has little of the wall beside it.
  // Each on one of four walls in turn.
  for (const [i, [texture]] of WALL_STONES.entries())
    for (const [plan, thick, scale] of [([['corner', 3, 32], ['corner', 8, 64], ['three', 5, 24], ['three', 4, 43]] as const)[i % 4]]) {
      const w = scaleBuilding(wall({ plan, length: 150, side: 90, thick, top: 'ruined', texture }) as never, scale);
      withParts(w, (parts) => { for (const p of parts) { const bodies = p.solid.decompose(); bodies.forEach((x) => x.delete()); assert.equal(bodies.length, 1, `${texture} ${plan} ${thick} mm 1:${scale} ${p.id} in one piece`); } });
    }
  // How much of a straight wall runs into its pillar, over 24 mm of its height: most of its 8 mm, not a few shreds.
  const contact = (texture: string, wear: number) => {
    const [part, ...rest] = buildGarage(wasm, wall({ length: 240, thick: 8, height: 32, top: 'flat', texture, wear }) as never) as unknown as Part[];
    const own: Manifold[] = [part.solid, ...rest.map((p) => p.solid)], keep = (m: Manifold) => (own.push(m), m);
    const { min } = part.solid.boundingBox();
    const upright = keep(keep(part.solid.trimByPlane([0, 0, 1], min[2] + 1)).trimByPlane([0, 0, -1], -min[2] - 25));
    // Its end alone, turned so that a level cut is one across the wall.
    const end = keep(keep(upright.trimByPlane([-1, 0, 0], -min[0] - 30)).rotate([0, -90, 0])), foot = end.boundingBox().min[2];
    const slice = (x: number) => { const c = end.slice(foot + x), q = c.bounds(), out = { area: c.area(), wide: q.max[1] - q.min[1] }; c.delete(); return out; };
    // The first pillar starts at the end of the wall: its other edge is where the wall gets thin again.
    let x = 3;
    while (slice(x).wide > 9) x += 0.1;
    assert.ok(x > 5 && x < 25, texture + ': a pillar at the end, ' + x);
    let least = Infinity;
    for (let u = x - 1.2; u < x + 0.4; u += 0.1) least = Math.min(least, slice(u).area);
    own.forEach((m) => m.delete());
    return least;
  };
  const plain = contact('plain', 0);
  for (const [texture] of WALL_STONES) if (texture !== 'rock') { const holds = contact(texture, 60); assert.ok(holds > plain * 0.7, texture + ': ' + holds + ' of ' + plain + ' mm² holds the pillar'); }
});
