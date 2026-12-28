// Pegs under props, for the plug holes of a ground: every prop that has them
// whole and printing without supports at every scale, its pegs in the holes the
// ground makes, and nothing changed where they are off.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, printPose, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { GROUND_DEFAULTS } from '../src/geometry/ground.ts';
import { holeFor } from '../src/geometry/garden-fence.ts';
import { PROPS, placeProp } from '../src/geometry/props.ts';
import { PEGGED, PEG_DEFAULTS, pegHole, pegsOf, pegWords } from '../src/geometry/prop-pegs.ts';
import { PROPS_KIT, propsFootprint, validatePropsKit } from '../src/geometry/props-kit.ts';
import { checkKit as findings } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { ACCENT_MARK, jointMarks } from '../src/geometry/building-texture.ts';
import { kitNotes, type KitBuilding } from '../src/building-kit.ts';
import { plugGaps } from '../src/planner-ground.ts';
import type { Own } from '../src/types.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 0 };
type Made = { parts: KitPart[]; pegs: NonNullable<ReturnType<typeof pegsOf>> | null };
const kit = (type: string, scale: number, extra = {}) => ({ kind: 'props', items: [{ type, count: 1 }], pegs: true, ...(scale === 32 ? {} : { scale }), ...extra });
const made = (b: ReturnType<typeof kit>, fn: (m: Made) => void) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    fn({ parts, pegs: withBuilding(b as { scale?: number }, () => pegsOf(b.items[0].type, validatePropsKit({ items: b.items, ...PEG_DEFAULTS, pegs: true, ...pegKeys(b) }))) });
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const pegKeys = (b: object) => Object.fromEntries(Object.entries(b).filter(([k]) => /^peg./.test(k)));

/** Everything a prop on pegs is held to. */
function held(b: ReturnType<typeof kit>, label: string) {
  const { pegThick: t, pegLength: long, pegLoose: loose } = { ...PEG_DEFAULTS, ...pegKeys(b) } as typeof PEG_DEFAULTS;
  made(b, ({ parts, pegs }) => {
    assert.ok(pegs, label + 'has pegs');
    assert.deepEqual(parts.map((p) => p.id), buildingLayout(b).parts.map((p) => p.id));
    checkKit(parts, PLATE, label);
    for (const f of findings(parts, null)) assert.fail(label + JSON.stringify(f));
    const temp: { delete(): void }[] = [], own: Own = (s) => (temp.push(s), s);
    try {
      const all = own(wasm.Manifold.union(parts.map((p) => p.solid)));
      // What is under the ground's face: the pegs, and only them.
      const below = own(all.trimByPlane([0, 0, -1], -long + 0.01)), bodies = below.decompose().map(own);
      assert.equal(bodies.length, pegs!.at.length, label + 'pegs under it');
      for (const [i, m] of bodies.sort((p, q) => p.boundingBox().min[0] - q.boundingBox().min[0]).entries()) {
        const { min, max } = m.boundingBox(), [x, y] = pegs!.at[i];
        assert.ok(Math.abs(min[2]) < 1e-4, label + 'as long as set');
        assert.ok([max[0] - min[0], max[1] - min[1]].every((v) => Math.abs(v - t) < 1e-3), label + 'as thick as set');
        assert.ok(Math.abs((min[0] + max[0]) / 2 - x) < 1e-3 && Math.abs((min[1] + max[1]) / 2 - y) < 1e-3, label + 'where it says');
        // In a round hole of the ground, half its looseness all round.
        const hole = own(own(wasm.Manifold.cylinder(long + 2, holeFor(t, loose) / 2, holeFor(t, loose) / 2, 96)).translate([x, y, -1]));
        assert.ok(own(m.subtract(hole)).volume() < 1e-4, label + 'goes into the hole');
      }
      if (bodies.length > 1) assert.ok(pegs!.apart >= holeFor(t, loose) + 1.2 - 1e-6, label + 'room between the holes');
      // On its footprint.
      const [x0, y0, x1, y1] = withBuilding(b as { scale?: number }, () => propsFootprint(validatePropsKit({ items: b.items, pegs: true, ...pegKeys(b) }))), box = all.boundingBox();
      assert.ok(box.min[1] >= y0 - 0.51 && box.max[1] <= y1 + 0.51 && box.min[0] >= x0 - PROPS_KIT.gap / 2 && box.max[0] <= x1 + PROPS_KIT.gap / 2, label + 'footprint ' + JSON.stringify([box, x0, y0, x1, y1]));
      const slab = (x: number, y: number, rx: number, ry: number, z0: number, z1: number) => own(own(wasm.Manifold.cube([2 * rx, 2 * ry, z1 - z0])).translate([x - rx, y - ry, z0]));
      if (pegs!.into) {
        const body = parts[0].solid, q = t / 2 + 0.15;
        for (const [x, y] of pegs!.at) {
          // Walls of 0.8 mm on all four sides of its hole, and over it.
          const cross = own(wasm.Manifold.union([slab(x, y, q + 0.8, q, long, long + pegs!.into + q + 0.79), slab(x, y, q, q + 0.8, long, long + pegs!.into + q + 0.79)])), hole = slab(x, y, q, q, long - 1, long + pegs!.into + q);
          const lost = own(own(cross.subtract(hole)).subtract(body)).volume();
          assert.ok(lost < 0.3, label + 'walls round the hole of a loose peg: ' + lost);
          // Straight in from below, nothing in its way.
          assert.ok(own(body.intersect(slab(x, y, t / 2, t / 2, long - 1, long + pegs!.into - 0.2))).volume() < 1e-4, label + 'its hole is open');
        }
        assert.ok(pegs!.into >= 2);
      } else {
        // In one piece, flat on the plate, and as thick right up into the prop.
        const holder = parts.find((p) => own(p.solid.trimByPlane([0, 0, -1], -long + 0.01)).volume() > 1)!;
        for (const [x, y] of pegs!.at) assert.ok(own(slab(x, y, t / 2, t / 2, long - 0.5, long + t * 0.95).subtract(holder.solid)).volume() < 1e-3, label + 'held as thick as it is');
        const printed = own(printPose(holder)), first = own(printed.slice(0.02));
        assert.ok(first.area() > pegs!.at.length * t * (long - t / 2), label + 'on the plate');
        // Through its foot from above.
        const foot = parts.find((p) => p.id.endsWith('-foot'));
        if (foot) for (const [x, y] of pegs!.at) assert.ok(own(foot.solid.intersect(slab(x, y, t / 2 + 0.15, t / 2 + 0.15, 0, 60))).volume() < 1e-4, label + 'through its foot');
      }
      // Every face in a colour the prop has.
      for (const p of parts) {
        const j = jointMarks(p.solid.getMesh());
        assert.ok(j && j.surface === 'prop' && j.marks.every((m) => m < ACCENT_MARK + (j.accents?.length ?? 0)), label + p.id + ' has its colours');
      }
    } finally {
      temp.forEach((s) => s.delete());
    }
  });
}

for (const scale of [32, 64, 24, 43])
  test('at 1:' + scale + ' every prop on pegs is whole, prints without supports and fits the holes of the ground', () => {
    const none: string[] = [];
    for (const type of PEGGED) {
      if (withBuilding({ scale }, () => pegsOf(type, { ...PEG_DEFAULTS, pegs: true }))) held(kit(type, scale), type + ' at 1:' + scale + ': ');
      else none.push(type);
    }
    // Too low for a hole in its foot at the smallest scale only.
    assert.deepEqual(none, scale === 64 ? ['planter', 'starter-stand'] : []);
  });

test('thin, thick, long and set at a distance: still whole and printable', () => {
  for (const type of ['railing', 'barrier', 'street-lamp', 'brake-100', 'pylon', 'crash-barrier', 'pit-wall', 'parasol', 'tyre-wall'])
    for (const [scale, extra] of [[32, { pegThick: 1.2, pegLength: 2 }], [32, { pegThick: 4, pegLength: 12, pegLoose: 0 }], [32, { pegApart: 20 }], [64, { pegThick: 1.2, pegApart: 11 }], [64, { pegThick: 3 }]] as const) {
      const p = { ...PEG_DEFAULTS, pegs: true, ...extra };
      if (withBuilding({ scale }, () => pegsOf(type, p))) held(kit(type, scale, extra), type + ' ' + scale + JSON.stringify(extra) + ': ');
    }
  // The distance asked for, where the prop allows it; under its posts where they are.
  const apart = (type: string, pegApart: number) => pegsOf(type, { ...PEG_DEFAULTS, pegs: true, pegApart })!.apart;
  assert.ok(Math.abs(apart('railing', 25) - 25) < 1e-9 && Math.abs(apart('crash-barrier', 25) - 25) < 1e-9);
  assert.ok(Math.abs(apart('railing', 0) - 38.1) < 1e-9 && Math.abs(apart('railing', 60) - 38.1) < 1e-9);
  assert.equal(apart('brake-100', 25), 14);
});

test('a peg as it starts fits a plug hole as the ground starts with', () => {
  const { wide, deep } = pegHole(PEG_DEFAULTS);
  assert.equal(wide, GROUND_DEFAULTS.plugSize);
  assert.ok(holeFor(PEG_DEFAULTS.pegThick, PEG_DEFAULTS.pegLoose) <= GROUND_DEFAULTS.plugSize && deep <= GROUND_DEFAULTS.plugDepth);
});

test('the planner says how far apart the plug holes came out', () => {
  // Two rows of holes: the jump from one to the other is no distance between holes.
  assert.equal(plugGaps([[0, 0], [39.6, 0], [39.6, 39.2], [500, 0], [539.6, 0]], 40), '39.2 to 39.6 mm');
  assert.equal(plugGaps([[0, 0], [36, 0], [72, 0]], 40), '36 mm');
  assert.equal(plugGaps([[0, 0]], 40), '');
});

test('without pegs a kit is what it was: the same parts in the same places, saved designs open', () => {
  const items = [{ type: 'railing', count: 2 }, { type: 'crash-barrier', count: 1 }, { type: 'street-lamp', count: 1 }, { type: 'drum', count: 1 }];
  const parts = buildGarage(wasm, { kind: 'props', items }, PLATE), temp: { delete(): void }[] = [], own: Own = (s) => (temp.push(s), s);
  let x = 0, i = 0;
  for (const it of items)
    for (let k = 0; k < it.count; k++) {
      for (const q of placeProp(wasm, own, { type: it.type, x, y: 0 }, 0)) {
        const now = parts[i++];
        assert.deepEqual(now.solid.boundingBox(), q.solid.boundingBox());
        assert.equal(now.solid.volume(), q.solid.volume());
      }
      x += PROPS.find((p) => p.id === it.type)!.size[0] + PROPS_KIT.gap;
    }
  assert.equal(i, parts.length);
  parts.forEach((p) => p.solid.delete());
  temp.forEach((s) => s.delete());
  // As saved before there were pegs.
  const old = validatePropsKit({ kind: 'props', items });
  assert.deepEqual([old.pegs, propsFootprint(old)], [false, propsFootprint({ ...old, ...PEG_DEFAULTS })]);
  assert.throws(() => validatePropsKit({ items, pegThick: 1 }), /Peg thickness: 1.2 to 6 mm/);
  assert.throws(() => validatePropsKit({ items, pegApart: NaN }), /Distance between two pegs: 0 to 200 mm/);
  assert.throws(() => validatePropsKit({ items, pegs: 'yes' }), /on or off/);
  assert.throws(() => validatePropsKit({ items, peg: 2 }), /unknown setting/);
});

test('pegs keep their size when the scale changes, and the kit says what they are', () => {
  const b = validateBuilding(scaleBuilding({ kind: 'props', items: [{ type: 'railing', count: 1 }, { type: 'planter', count: 1 }, { type: 'drum', count: 1 }], ...PEG_DEFAULTS, pegs: true, pegApart: 18 }, 64)) as KitBuilding & typeof PEG_DEFAULTS;
  assert.deepEqual([b.pegThick, b.pegLength, b.pegLoose, b.pegApart], [1.9, 4.5, 0.3, 18]);
  const notes = kitNotes('Street', b, buildingLayout(b).parts, {});
  assert.match(notes, /3 mm wide and at least 4\.9 mm deep/);
  assert.match(notes, /Railing: two pegs, 18 mm apart/);
  assert.match(notes, /Foot too small for a peg: Planter\./);
  assert.match(notes, /No pegs: Oil drum\./);
  const words = pegWords(['drum'], (t) => t, { ...PEG_DEFAULTS, pegs: true });
  assert.deepEqual([words.with, words.none, words.small], [[], ['drum'], []]);
  assert.doesNotMatch(kitNotes('Street', validateBuilding({ kind: 'props', items: [{ type: 'railing', count: 1 }] }) as KitBuilding, [], {}), /peg/);
});
