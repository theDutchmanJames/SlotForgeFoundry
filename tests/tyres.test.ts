// Slot car tyres and the moulds to cast them in: the size to cast, the tread, every part, the notes and the steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { castTyre, checkTyre, RUBBERS, TYRE_DEFAULTS, TYRE_LIMITS, type TyreDesign } from '../src/geometry/tyre-design.ts';
import { buildTyre, buildTyreMould, tyreLayout, type TyrePart } from '../src/geometry/tyre-mould.ts';
import { checkTread, SLICK, treadFacts, treadGrid } from '../src/geometry/tyre-tread.ts';
import { mixing, tyreNotes, tyreReadme } from '../src/tyre-notes.ts';
import { TREADS, TYRE_PRESETS } from '../src/tyre-presets.ts';
import { treadPicture } from '../src/tyre-tread-editor.ts';
import { createEngine } from '../src/engine.ts';
import { parseSTL } from '../src/editor.ts';

const wasm = await Module();
wasm.setup();
const plate = { width: 200, depth: 200, margin: 0 };
type More = { [K in keyof TyreDesign]?: TyreDesign[K] extends object ? Partial<TyreDesign[K]> : TyreDesign[K] };
const tyre = (more: More = {}, base: TyreDesign = TYRE_DEFAULTS): TyreDesign => {
  const d = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(more)) d[k] = v && typeof v === 'object' ? { ...(d[k] as object), ...v } : v;
  return checkTyre(d);
};
const preset = (id: string) => structuredClone(TYRE_PRESETS.find((p) => p.id === id)!.tyre);
function built(d: TyreDesign, look: (parts: Record<string, TyrePart>, all: TyrePart[]) => void) {
  const parts = buildTyreMould(wasm, d, plate);
  try {
    look(Object.fromEntries(parts.map((p) => [p.id, p])), parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
}
const size = (p: TyrePart) => { const b = p.solid.boundingBox(); return b.max.map((v, i) => v - b.min[i]); };
const near = (a: number, b: number, by = 0.05) => assert.ok(Math.abs(a - b) <= by, a + ' is not ' + b);

test('a cast tyre stretched on its rim comes to the size asked for', () => {
  for (const d of [tyre(), tyre({ grip: 8 }), tyre({ diameter: 26, rim: { diameter: 15 } })]) {
    const c = castTyre(d), s = 1 - d.rubber.shrink / 100, hole = c.bore * s, wall = (c.outside - c.bore) * s, rim = d.rim.diameter / 2;
    near(hole, rim * (1 - d.grip / 100), 1e-6);
    // The rubber keeps its volume: stretched round, its wall and its width shrink alike.
    let on = wall;
    for (let i = 0; i < 40; i++) on = wall / Math.sqrt((rim + on / 2) / (hole + wall / 2));
    near(rim + on, d.diameter / 2 + d.mould.truing, 1e-3);
    near(c.width * s * (on / wall), d.width, 1e-3);
  }
  // Cast on the rim itself nothing is stretched.
  const own = castTyre(tyre({ mould: { middle: 'rim' } }));
  assert.equal(own.bore, 8.25);
  assert.equal(own.rib, null);
});

test('every ready-made tyre makes a sound mould that fits the plate, without a warning', () => {
  for (const p of TYRE_PRESETS) {
    const d = checkTyre(p.tyre), L = tyreLayout(d, plate);
    built(d, (_, all) => {
      for (const part of all) {
        assert.equal(part.solid.status(), 'NoError', p.id + ' ' + part.id);
        const bits = part.solid.decompose();
        bits.forEach((b) => b.delete());
        assert.equal(bits.length, 1, p.id + ': ' + part.name + ' is in ' + bits.length + ' pieces');
        assert.ok(size(part)[0] <= 200 && size(part)[1] <= 200, p.id + ' ' + part.id);
      }
    });
    assert.deepEqual(tyreNotes(d, L).filter((n) => n.level === 'warn'), [], p.id);
  }
});

test('every ready-made tread prints on common tyres and shows its own picture', () => {
  for (const t of TREADS) {
    for (const [diameter, width, rim] of [[20, 10.5, 16.5], [21, 8, 15]]) {
      const d = tyre({ diameter, width, rim: { diameter: rim, width: 7 } });
      d.tread = structuredClone(t.tread);
      if ((diameter - rim) / 2 - t.tread.depth < 0.7) continue;
      assert.deepEqual(tyreNotes(checkTyre(d), tyreLayout(d)).filter((n) => n.level === 'warn' && !/smallest block/.test(n.text)), [], t.id);
      const parts = buildTyre(wasm, d);
      const plain = buildTyre(wasm, { ...d, tread: SLICK });
      const [a, b] = [parts[0].solid.volume(), plain[0].solid.volume()];
      assert.ok(t.id === 'slick' ? a === b : a < 0.97 * b && a > 0.6 * b, t.id + ' ' + a / b);
      [...parts, ...plain].forEach((p) => p.solid.delete());
    }
    assert.match(treadPicture({ ...TYRE_DEFAULTS, tread: t.tread }), /^<svg/);
  }
});

test('the hollow in the mould is the tyre: its volume, and how much there is to mix', () => {
  for (const id of ['gt-rear', 'classic', 'raid']) {
    // No play and nothing to cut off, so the block less the cores is what is poured.
    const d = tyre({ mould: { cut: 0 } }, preset(id)), L = tyreLayout(d, plate);
    built(d, (p, all) => {
      const block = all.filter((q) => q.role === 'block'), b = L.block;
      const whole = wasm.Manifold.cube([b.x, b.y, L.cast.width], true).translate([0, 0, L.cast.width / 2]);
      let hollow = whole;
      for (const q of [...block, p.core]) {
        for (const [x, y] of [[0, 0], ...(q.copies ?? [])]) {
          const moved = q.solid.translate([x, y, 0]), next = hollow.subtract(moved);
          moved.delete();
          hollow.delete();
          hollow = next;
        }
      }
      // Only what is inside the tyres: not the screw holes and the rounded corners.
      let rubber = 0;
      for (const [x, y] of L.places) {
        const round = wasm.Manifold.cylinder(L.cast.width, L.cast.outside + 0.01, L.cast.outside + 0.01, 96).translate([x, y, 0]), one = hollow.intersect(round);
        rubber += one.volume() / 1000;
        one.delete();
        round.delete();
      }
      hollow.delete();
      // The core has a groove for the rib, which the sum leaves out.
      assert.ok(Math.abs(rubber / L.all - 1) < 0.07, id + ': ' + rubber + ' ml against ' + L.all);
      assert.ok(mixing(d, L).ml > L.all + 2 && Math.abs(mixing(d, L).a + mixing(d, L).b - mixing(d, L).grams) < 1e-9);
    });
  }
});

test('the parts fit into each other: block in tray, collar on block, core in tray, nothing overlaps', () => {
  for (const d of [tyre(), preset('rally'), tyre({ mould: { middle: 'rim' }, width: 11 })]) {
    built(d, (p, all) => {
      const inPlace = all.filter((q) => !/^core-|^hub$/.test(q.id));
      for (let i = 0; i < inPlace.length; i++)
        for (let j = 0; j < i; j++) {
          const both = inPlace[i].solid.intersect(inPlace[j].solid), v = both.volume();
          both.delete();
          assert.ok(v < 0.5, inPlace[i].name + ' runs ' + v.toFixed(2) + ' mm³ into ' + inPlace[j].name);
        }
      // The rubber can be cut flush: the top of the block is the top of the tyre.
      const top = Math.max(...all.filter((q) => q.role === 'block').map((q) => q.solid.boundingBox().max[2]));
      near(top, castTyre(d).width, 1e-6);
      assert.ok((p.core ?? p.cap).solid.boundingBox().max[2] > p.collar.solid.boundingBox().max[2] + 5, 'a handle above the collar');
    });
  }
});

test('one piece for a slick, halves for tread, and what the user chose', () => {
  assert.equal(tyreLayout(tyre()).halves, false);
  const rally = tyreLayout(preset('rally'));
  assert.equal(rally.halves, true);
  assert.ok(rally.screws.at.length === 5 && rally.screws.length <= rally.block.y);
  assert.equal(tyreLayout(tyre({ mould: { split: 'two' } })).halves, true);
  assert.equal(tyreLayout(tyre({ mould: { split: 'one' } }, preset('rally'))).halves, false);
  // A low mould has no room for screws, and says what to do instead.
  const low = preset('vintage'), L = tyreLayout(low);
  assert.deepEqual([L.halves, L.screws.at.length], [true, 0]);
  assert.ok(tyreNotes(low, L).some((n) => /rubber bands/.test(n.text)));
  // Grooves that run round pull straight out of halves; grooves open to the side slide out of one piece.
  const round = tyre({ tread: { ...SLICK, rings: [{ at: 0, width: 1.5 }] } }), h1 = tyreLayout(round).hooks;
  assert.ok(h1.halves < 0.05 && h1.straight > 0.8, JSON.stringify(h1));
  const across = tyre({ shoulder: 0, tread: { ...SLICK, cuts: [{ points: [[0.5, -1.2], [0.5, 1.2]], width: 1.5 }] } }), h2 = tyreLayout(across).hooks;
  assert.ok(h2.straight < 0.05 && h2.halves > 0.5, JSON.stringify(h2));
});

test('a mould of silicone: printed tyres on pins, a hole that holds the core, no ribs in the way', () => {
  const d = tyre({ mould: { way: 'silicone' } }, preset('rally')), L = tyreLayout(d, plate);
  built(d, (p) => {
    assert.deepEqual(Object.keys(p).sort(), ['box', 'core', 'core-looser', 'core-tighter', 'hub', 'master']);
    const both = p.master.solid.intersect(p.box.solid);
    assert.ok(both.volume() < 0.5);
    both.delete();
    near(size(p.master)[2], L.cast.width + d.mould.cut, 0.01);
    // The pins stand out above the printed tyres.
    assert.ok(p.box.solid.boundingBox().max[2] > L.cast.width + d.mould.cut + 9);
    near(size(p.master)[0], 2 * L.cast.outside, 0.2);
  });
  assert.ok(L.silicone > 20 && L.silicone < 200, String(L.silicone));
  assert.ok(tyreNotes({ ...d, rubber: RUBBERS.silicone }, L).some((n) => /Silicone sticks to silicone/.test(n.text)));
});

test('the tread is measured as it is made', () => {
  const g = treadGrid({ ...SLICK, slope: 0, rings: [{ at: 0, width: 2 }] }, 20, 10), facts = treadFacts(g);
  near(facts.touching, 0.8, 0.02);
  near(facts.smallest, 4, 0.35);
  assert.equal(facts.blocks, 2);
  assert.equal(treadFacts(treadGrid(SLICK, 20, 10)).touching, 1);
  // Shifted and mirrored it covers as much on both halves.
  const shift = treadGrid({ ...SLICK, mirror: 'shift', cuts: [{ points: [[0.2, 0.3], [0.4, 1.2]], width: 1 }] }, 20, 10);
  const half = (from: number, to: number) => { let s = 0; for (let j = from; j < to; j++) for (let i = 0; i < shift.along; i++) s += shift.depth[j * shift.along + i]; return s; };
  assert.ok(Math.abs(half(0, Math.floor(shift.across / 2)) / half(Math.ceil(shift.across / 2), shift.across) - 1) < 0.05);
});

test('the pins of a pouring box and the cores are one solid at any size', () => {
  // Found by trying random tyres: the tips of the pins once came loose at these sizes.
  const d = tyre({ diameter: 27.305103851996876, width: 8.648059437818853, shoulder: 1.09, grip: 8.293980995330019, rim: { diameter: 23.523085894306696, width: 7.958903043977406, groove: false }, mould: { way: 'silicone', count: 5, truing: 0.799605186469669, cut: 2.2258682321877536, wall: 7.3090598917608425, play: 0.25 } });
  for (const way of ['silicone', 'print'] as const)
    built({ ...d, mould: { ...d.mould, way } }, (_, all) => {
      for (const p of all) {
        const bits = p.solid.decompose();
        bits.forEach((b) => b.delete());
        assert.equal(bits.length, 1, p.name);
      }
    });
});

test('what cannot be made or needs care is said in words', () => {
  assert.throws(() => tyre({ diameter: 17 }), /thick on this rim/);
  assert.throws(() => tyre({ tread: { ...TREADS[1].tread, depth: 1.4 } }), /left under the grooves/);
  assert.throws(() => tyre({ shoulder: 3 }), /rounded edges/);
  assert.throws(() => tyre({ width: 7, mould: { middle: 'rim' } }), /at least as wide as the rim/);
  assert.throws(() => tyre({ mould: { count: 2.5 } }), /whole number/);
  assert.throws(() => checkTyre({ diameter: 'x' }), /Diameter must be between/);
  assert.throws(() => checkTread({ ...SLICK, cuts: [{ width: 1, points: [[0, 0]] }] }), /2 to 12 points/);
  const fine = tyre({ tread: { ...SLICK, rings: [{ at: 0, width: 0.4 }] } });
  assert.ok(tyreNotes(fine, tyreLayout(fine)).some((n) => n.level === 'warn' && /less than two printed lines/.test(n.text)));
  assert.ok(tyreNotes(tyre(), tyreLayout(tyre()), ['The tray']).some((n) => /does not fit your print plate/.test(n.text)));
  // An older or bare design is filled in.
  assert.deepEqual(checkTyre({}), checkTyre(TYRE_DEFAULTS));
});

test('the least and the most of every setting either builds or is refused in words', () => {
  let made = 0;
  for (const [key, [min, max]] of Object.entries(TYRE_LIMITS))
    for (const v of [min, max]) {
      const d = structuredClone(TYRE_DEFAULTS), path = key.split('.');
      (path.length > 1 ? (d as unknown as Record<string, Record<string, number>>)[path[0]] : (d as unknown as Record<string, number>))[path.at(-1)!] = v;
      try {
        checkTyre(d);
      } catch (err) {
        assert.match((err as Error).message, /[a-z]{3,} .*\.$/);
        continue;
      }
      built(d, (_, all) => { for (const p of all) assert.equal(p.solid.status(), 'NoError', key + ' ' + v); });
      made++;
    }
  assert.ok(made > 25, String(made));
});

test('the kit: every part flat on the plate, readable, and steps that match the mould', () => {
  const engine = createEngine(wasm);
  for (const d of [tyre(), preset('rally'), tyre({ mould: { way: 'silicone' } }, preset('raid')), tyre({ mould: { middle: 'rim' }, width: 11 })]) {
    const files = engine.tyreKit({ tyre: d, plate }) as { id: string; name: string; quantity: number; bytes: Uint8Array }[], L = tyreLayout(d, plate);
    for (const f of files) {
      const solid = parseSTL(wasm, f.bytes), { min } = solid.boundingBox();
      for (const v of min) near(v, 0, 1e-3);
      assert.ok(solid.volume() > 100, f.name);
      solid.delete();
    }
    const text = tyreReadme('Test', d, L, files.map((f, i) => ({ ...f, file: i + '.stl' })), tyreNotes(d, L));
    assert.match(text, /NOT YET CAST BY US/);
    assert.match(text, d.mould.way === 'silicone' ? /mould silicone and pour/ : /Set the (halves|block) in the tray/);
    assert.equal(/Take the core out first/.test(text.split('LOOK OUT')[0]), d.mould.middle === 'core');
    assert.ok(!/undefined|NaN|\.\./.test(text), text);
    // The steps are numbered through.
    const steps = [...text.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
    assert.deepEqual(steps, steps.map((_, i) => i + 1));
  }
});
