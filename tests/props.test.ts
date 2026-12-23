// Props: each prop printing flat without supports however it is turned; a
// kit of props on its own; props in and around a building, checked.
import { PROP_COLOURS, buildingPaint, paintList } from '../src/building-colours.ts';
import { ACCENT_MARK, DOOR_MARK, TRIM_MARK, jointMarks } from '../src/geometry/building-texture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, printSize, type KitPart } from '../src/geometry/building.ts';
import { PROPS, checkPropList, placeProp, propFootprint } from '../src/geometry/props.ts';
import { propsFootprint, validatePropsKit } from '../src/geometry/props-kit.ts';
import { footprint, validateBuildings } from '../src/planner-buildings.ts';
import { kitNotes, type KitBuilding } from '../src/building-kit.ts';
import type { Deletable, Own } from '../src/types.ts';
import { checkKit, overAir } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 0 };
const withParts = (b: object, fn: (parts: KitPart[], part: (id: string) => KitPart) => void) => {
  const parts = buildGarage(wasm, b, PLATE);
  try {
    fn(parts as KitPart[], (id) => parts.find((p) => p.id === id) as KitPart);
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};

test('every prop, turned any way, is whole, clear of itself and prints without supports, as big as it says', () => {
  for (const p of PROPS)
    for (const rotation of [0, 90, 180, 270]) {
      const temp: Deletable[] = [],
        own: Own = (s) => (temp.push(s), s);
      try {
        const parts = placeProp(wasm, own, { type: p.id, x: 10, y: 20, rotation }, 5).map((q) => ({ id: 'prop-' + q.key, name: p.name + ' ' + q.name, solid: q.solid, turn: q.pose }));
        checkKit(parts, PLATE, p.id + ' at ' + rotation + '°: ');
        // A real solid each: an invalid one would pass as one body.
        for (const q of parts) assert.ok(q.solid.status() === 'NoError' && q.solid.volume() > 1, p.id + ' ' + q.name + ' is a solid at ' + rotation + '°');
        for (const q of parts) assert.ok(overAir(q) < 0.5, p.id + ' ' + q.name + ' prints over air at ' + rotation + '°');
        // On its footprint, standing on the floor.
        const [fw, fd] = propFootprint(p.id, rotation);
        const lo = [Infinity, Infinity, Infinity],
          hi = [-Infinity, -Infinity, -Infinity];
        for (const q of parts) {
          const { min, max } = q.solid.boundingBox();
          for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], min[k])), (hi[k] = Math.max(hi[k], max[k]));
        }
        assert.ok(lo[0] >= 10 - 1.01 && hi[0] <= 10 + fw + 1.01 && lo[1] >= 20 - 1.01 && hi[1] <= 20 + fd + 1.01, p.id + ' within its footprint at ' + rotation + '°');
        assert.ok(lo[2] >= 5 - 1e-6, p.id + ' on the floor, not sunk into it');
        // Small parts, as small as they look.
        for (const q of parts) assert.ok(printSize(q).every((v) => v < 60), p.id + ' ' + q.name + ' size');
      } finally {
        temp.forEach((s) => s.delete());
      }
    }
});

test('a kit of props: so many of each in a row, named, on the plate, with its notes', () => {
  const b = { kind: 'props', items: [{ type: 'tyre-stack', count: 3 }, { type: 'workbench', count: 1 }, { type: 'pit-board', count: 2 }] };
  const ids = buildingLayout(b).parts.map((p) => p.id);
  assert.deepEqual(ids, ['tyre-stack-1', 'tyre-stack-2', 'tyre-stack-3', 'workbench-1-top', 'workbench-1-end-1', 'workbench-1-end-2', 'workbench-1-shelf', 'pit-board-1-board', 'pit-board-1-foot', 'pit-board-2-board', 'pit-board-2-foot']);
  withParts(b, (parts) => checkKit(parts, PLATE, 'kit: '));
  const [x0, y0, x1, y1] = propsFootprint(b);
  assert.deepEqual([x0, y0], [0, 0]);
  assert.equal(x1, 3 * 19 + 44 + 2 * 14 + 5 * 4);
  assert.equal(y1, 19);
  assert.equal(footprint({ building: b, pose: { x: 0, y: 0, a: 0 } }).length, 4);
  const notes = kitNotes('Pit props', validateBuilding(b) as KitBuilding, buildingLayout(b).parts, {});
  assert.match(notes, /3 × stack of tyres, 1 × workbench, 2 × pit board/);
  assert.match(notes, /A workbench: stand its two end frames up/);
  assert.throws(() => validateBuilding({ kind: 'props', items: [] }), new RegExp('1 to ' + PROPS.length + ' kinds'));
  assert.throws(() => validateBuilding({ kind: 'props', items: [{ type: 'cone', count: 13 }] }), /1 to 12/);
  assert.throws(() => validateBuilding({ kind: 'props', items: [{ type: 'cone', count: 1 }, { type: 'cone', count: 2 }] }), /twice/);
});

test('props in and around a building: on its floors and the table, clear of each other and all else', () => {
  const b = {
    door: 'none',
    upper: [{ height: 60 }],
    props: [
      { type: 'workbench', x: 20, y: 150, storey: 0 },
      { type: 'tool-chest', x: 30, y: 40, rotation: 90 },
      { type: 'crate', x: 40, y: 60, storey: 1 },
      { type: 'cone', x: 20, y: -30, storey: -1 },
    ],
  };
  withParts(b, (parts, part) => {
    checkKit(parts, PLATE, 'building props: ');
    // The crate on the floor of storey 2, the cone on the table.
    assert.ok(part('prop-3').solid.boundingBox().min[2] > 10 + 75, 'on the floor of storey 2');
    assert.ok(Math.abs(part('prop-4').solid.boundingBox().min[2]) < 1e-6, 'on the table');
  });
  // On a stand, a prop on the table stays on the table.
  withParts({ door: 'none', standType: 'legs', standHeight: 40, props: [{ type: 'barrier', x: 0, y: -20, storey: -1 }] }, (_parts, part) => {
    assert.ok(Math.abs(part('prop-1').solid.boundingBox().min[2]) < 1e-6);
  });
  const notes = kitNotes('Garage', validateBuilding(b) as KitBuilding, buildingLayout(b).parts, {});
  assert.match(notes, /Glue each prop where it stands/);
  assert.match(notes, /Props print as they lie/);
});

test('props that do not fit are refused, saying why', () => {
  const v = (props: object[], extra = {}) => validateBuilding({ door: 'none', props, ...extra });
  assert.throws(() => v([{ type: 'workbench', x: 1, y: 100 }]), /stands inside the ground floor, 2 mm clear of its walls/);
  assert.throws(() => v([{ type: 'cone', x: 10, y: 10, storey: -1 }]), /clear of the base/);
  assert.throws(() => v([{ type: 'cone', x: 400, y: 10, storey: -1 }]), /at most 150 mm from the building/);
  assert.throws(() => v([{ type: 'crate', x: 30, y: 30 }, { type: 'crate', x: 40, y: 40 }]), /stands on prop 1/);
  assert.throws(() => v([{ type: 'pit-board', x: 30, y: 30 }], { height: 40 }), /too tall for the ground floor/);
  assert.throws(() => v([{ type: 'crate', x: 30, y: 30, storey: 2 }]), /a storey the building has not got/);
  assert.throws(() => v([{ type: 'crate', x: 30, y: 30, rotation: 45 }]), /0, 90, 180 or 270/);
  // Into a dividing wall: refused when the building is made.
  assert.throws(() => withParts({ door: 'none', rooms: { along: 'width', sizes: [60, 60] }, props: [{ type: 'crate', x: 50, y: 60 }] }, () => {}), /runs into the dividing wall: move it/);
});

test('the braking boards kit: its signs, and how they go together', () => {
  const b = { kind: 'props', items: [{ type: 'brake-150', count: 2 }, { type: 'chevron-left', count: 1 }, { type: 'pit-in', count: 1 }] };
  const ids = buildingLayout(b).parts.map((p) => p.id);
  assert.deepEqual(ids, ['brake-150-1-board', 'brake-150-1-foot', 'brake-150-2-board', 'brake-150-2-foot', 'chevron-left-1-board', 'chevron-left-1-foot', 'pit-in-1-board', 'pit-in-1-foot']);
  withParts(b, (parts) => checkKit(parts, PLATE, 'signs: '));
  const notes = kitNotes('Braking boards', validateBuilding(b) as KitBuilding, buildingLayout(b).parts, {});
  assert.match(notes, /A sign: push its two posts into the sockets in its foot/);
  assert.match(notes, /a pit board and a sign on their backs/);
});

test('the pit garage’s props have colours of their own, in the paint and in the paint list', () => {
  const b = validateBuilding({ kind: 'props', items: ['tyre-stack', 'tyre', 'drum', 'gas-bottle', 'crate', 'tool-chest', 'workbench'].map((type) => ({ type, count: 1 })) });
  const parts = buildGarage(wasm, b);
  try {
    const painted = parts.map((p) => ({ id: p.id, role: 'frame', joints: jointMarks(p.solid.getMesh()) }));
    const paint = buildingPaint(null, painted);
    for (const p of painted) {
      assert.equal(p.joints?.surface, 'prop', p.id);
      assert.equal(paint(p)?.face, PROP_COLOURS[p.joints!.kind].face, p.id);
    }
    assert.match(paintList(null, painted).join('\n'), /Props, black rubber: #2F3136 \(2 parts\)/);
    // Accents: the chest's pulls as trim, its mat as a door.
    const chest = painted.find((p) => p.id.startsWith('tool-chest'))!;
    assert.ok(chest.joints!.marks!.includes(TRIM_MARK) && chest.joints!.marks!.includes(DOOR_MARK));
  } finally {
    for (const p of parts) p.solid.delete();
  }
});

test('every prop but the plain shapes has colours of its own, each one known and listed to paint', () => {
  for (const p of PROPS) {
    const temp: Deletable[] = [],
      own: Own = (s) => (temp.push(s), s);
    try {
      const parts = placeProp(wasm, own, { type: p.id, x: 0, y: 0 }, 0).map((q) => ({ id: p.id + q.key, role: 'frame', joints: jointMarks(q.solid.getMesh()) }));
      if (p.group === 'Shapes') {
        assert.ok(parts.every((q) => !q.joints), p.id + ' is plain');
        continue;
      }
      const paint = buildingPaint(null, parts);
      for (const q of parts) {
        assert.equal(q.joints?.surface, 'prop', q.id);
        const c = paint(q)!;
        assert.equal(c.face, PROP_COLOURS[q.joints!.kind]?.face, q.id);
        // Every triangle's mark has a colour in the paint: none falls back to the part's own.
        const names = q.joints!.accents ?? [];
        assert.ok(names.every((k) => PROP_COLOURS[k]), q.id + ': ' + names);
        assert.equal(c.accents?.length ?? 0, names.length, q.id);
        assert.ok(q.joints!.marks!.every((m) => m === 0 || m === TRIM_MARK || m === DOOR_MARK || (m >= ACCENT_MARK && m < ACCENT_MARK + names.length)), q.id);
      }
    } finally {
      temp.forEach((s) => s.delete());
    }
  }
  // A piece in a fourth colour is in the list: the green hill on the poster.
  const temp: Deletable[] = [];
  const poster = placeProp(wasm, (s) => (temp.push(s), s), { type: 'poster-frame', x: 0, y: 0 }, 0).map((q) => ({ id: q.key, role: 'frame', joints: jointMarks(q.solid.getMesh()) }));
  const lines = paintList(null, poster).join('\n');
  for (const k of ['green', 'gold', 'poster']) assert.match(lines, new RegExp('#' + PROP_COLOURS[k].face.toString(16).padStart(6, '0'), 'i'));
  temp.forEach((s) => s.delete());
});

test('a saved design with the car or the figure, no longer made, opens without them', () => {
  assert.ok(!PROPS.some((p) => p.id === 'figure' || p.id === 'car-block'));
  const placed = checkPropList([{ type: 'figure', x: 1, y: 1 }, { type: 'cone', x: 5, y: 6 }, { type: 'car-block', x: 2, y: 2 }]);
  assert.deepEqual(placed.map((p) => [p.type, p.x]), [['cone', 5]]);
  assert.deepEqual(validatePropsKit({ items: [{ type: 'car-block', count: 1 }, { type: 'trophy', count: 2 }] }).items, [{ type: 'trophy', count: 2 }]);
  // A kit of nothing else is a new kit's.
  assert.deepEqual(validatePropsKit({ items: [{ type: 'figure', count: 2 }] }).items, validatePropsKit({}).items);
  // A layout's buildings lose them too, and stand on the plan; the others stay as they were written.
  const entry = (id: string, building: object) => ({ id: 'b-' + id, name: id, building, pose: { x: 0, y: 0, a: 0 } });
  const cone = { type: 'cone', x: 10, y: -30, rotation: 0, storey: -1 };
  const list = [entry('old', { ...validateBuilding({}), props: [cone, { ...cone, type: 'car-block' }] }), entry('kit', { kind: 'props', items: [{ type: 'figure', count: 1 }, { type: 'cone', count: 1 }] }), entry('new', { kind: 'garage' })];
  validateBuildings(list);
  assert.deepEqual((list[0].building as { props: object[] }).props, [cone]);
  assert.deepEqual((list[1].building as { items: object[] }).items, [{ type: 'cone', count: 1 }]);
  assert.deepEqual(list[2].building, { kind: 'garage' });
  for (const e of list.slice(0, 2)) assert.ok(footprint(e as unknown as Parameters<typeof footprint>[0]).flat().every(Number.isFinite));
  // Any other unknown prop is still refused.
  assert.throws(() => checkPropList([{ type: 'dragon' }]), /choose a prop from the list/);
  assert.throws(() => validatePropsKit({ items: [] }), /Choose 1 to/);
});
