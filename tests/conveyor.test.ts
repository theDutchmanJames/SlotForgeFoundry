// The conveyor bridge: every part one body that prints without supports, fits the plate and runs into
// nothing (every kind at every scale: conveyor-scales and conveyor-small); the track goes through between its trestles, and the
// planner knows how high it is there; what cannot be is refused.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { spanOf } from '../src/planner-buildings.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const conveyor = (more: object = {}) => ({ kind: 'conveyor', ...more });
const sound = (b: object, label: string, only = /./, look: (parts: KitPart[]) => void = () => {}) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const parts = all.filter((p) => only.test(p.id));
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (only.test(p.id) && (p.thin || (p.air && p.air.area > 3)))), [], label);
    look(all);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
test('the smallest and the steepest, without windows, and every trestle', () => {
  for (const scale of [64] as const) for (const more of [{ length: 120, low: 12, high: 50, width: 16, trestleCount: 2, foot: 'open' }, { length: 210, low: 12, high: 120, trestleCount: 2 }, { windows: false, foot: 'open', railing: 'glass', low: 80, high: 80 }]) sound(scaleBuilding(validateBuilding(conveyor(more)), scale), JSON.stringify(more) + ' 1:' + scale);
  // A name on the girder, in front of the hoods.
  for (const scale of [32, 64] as const) sound(scaleBuilding(validateBuilding(conveyor({ cover: 'hoods', walkway: false, foot: 'open', low: 66, high: 114, text: 'ABC WORKS' })), scale), 'a name before the hoods 1:' + scale);
  // Its rivets and lumps at the ends of the scales.
  sound(scaleBuilding(validateBuilding(conveyor({ cover: 'open', length: 437, low: 62, high: 101, width: 28, trestles: 'single', foot: 'open', load: 'gravel' })), 64), 'a long open belt 1:64');
  sound(scaleBuilding(validateBuilding(conveyor({ length: 231, low: 56, high: 114, width: 17, windows: false, trestles: 'classic', trestleCount: 4, girders: 'beam', railing: 'lattice', head: 'open', load: 'gravel', wear: 50 })), 24), 'a narrow hopper 1:24');
  for (const trestles of ['classic', 'single', 'zigzag', 'arch']) sound(conveyor({ trestles, length: 220, trestleCount: 2, walkway: false, load: 'none' }), trestles);
});
test('the track goes through between its trestles, and the planner knows how high it is there', () => {
  for (const more of [{}, { cover: 'open', foot: 'open', head: 'open', low: 70, high: 70 }, { length: 300, low: 20, high: 100, trestleCount: 2 }]) {
    const b = validateBuilding(conveyor(more)) as Building, kind = RALLY_KINDS.conveyor, feet = kind.feet!(b as never)!, span = spanOf(b)!, [x0, y0, x1, y1] = kind.footprint(b as never);
    sound(b, 'planner', /^$/, (parts) => {
      for (const p of parts) {
        const { min, max } = p.solid.boundingBox();
        assert.ok(min[0] > x0 - 0.01 && min[1] > y0 - 0.01 && max[0] < x1 + 0.01 && max[1] < y1 + 0.01, p.name + ' lies within the footprint');
        // Whatever comes down to the table stands within one of its feet.
        if (min[2] < 1) assert.ok(feet.some((r) => min[0] > r[0][0] - 0.01 && max[0] < r[2][0] + 0.01 && min[1] > r[0][1] - 0.01 && max[1] < r[2][1] + 0.01), p.name + ' stands on its feet');
      }
      // Beside the feet nothing hangs lower than the planner says.
      for (let x = Math.ceil(x0); x < x1 - 1; x += 7) {
        if (feet.some((r) => x + 1 > r[0][0] && x < r[2][0])) continue;
        const under = Math.min(span.under(x, 0), span.under(x + 1, 0)), room = wasm.Manifold.cube([1, 400, under - 0.05]).translate([x, -200, 0]);
        for (const p of parts) { const both = p.solid.intersect(room); assert.ok(both.volume() < 1e-3, p.name + ' hangs lower than ' + under + ' at ' + x); both.delete(); }
        room.delete();
      }
    });
    // Where the track goes through there is no foot.
    const way = kind.way!(b as never);
    assert.ok(!feet.some((r) => way > r[0][0] - 20 && way < r[2][0] + 20), 'the way through at ' + way);
  }
  const b = validateBuilding(conveyor()) as Building, span = spanOf(b)!;
  assert.ok(span.under(250, 0) > span.under(120, 0) + 20, 'it climbs');
});
test('each setting changes it, and bad ones are refused', () => {
  const measure = (more: object) => { const parts = buildGarage(wasm, conveyor(more), PLATE) as KitPart[], v = parts.map((p) => p.id + p.solid.volume().toFixed(2) + p.solid.boundingBox().max.map((q) => q.toFixed(1))).join(); parts.forEach((p) => p.solid.delete()); return v; };
  const plain = measure({});
  for (const more of [{ length: 330 }, { low: 30 }, { high: 110 }, { width: 24 }, { cover: 'hoods' }, { windows: false }, { trestles: 'k' }, { trestleCount: 2 }, { girders: 'beam' }, { walkway: false }, { railing: 'mesh' }, { foot: 'open' }, { head: 'open' }, { load: 'none' }, { text: 'A' }, { wear: 50 }]) assert.notEqual(measure(more), plain, JSON.stringify(more));
  const no = (more: object, why: RegExp) => assert.throws(() => validateBuilding(conveyor(more)), why);
  no({ speed: 3 }, /unknown setting speed/);
  no({ cover: 'glass' }, /choose over the belt from the list/);
  no({ trestleCount: 2.5 }, /2 to 5/);
  no({ length: 60 }, /110 to 480 mm/);
  no({ low: 90, high: 60 }, /climbs to the right/);
  no({ length: 150, low: 12, high: 120 }, /too steeply: at most 30 degrees. Make it at least 188 mm long/);
  no({ low: 80, high: 100 }, /at most 62 mm high with one/);
  no({ length: 130, low: 40, high: 40, trestleCount: 4 }, /no room for 4 trestles/);
  assert.equal((scaleBuilding(validateBuilding(conveyor()), 64) as unknown as { trestleCount: number }).trestleCount, 3, 'a count keeps to its number at another scale');
});
