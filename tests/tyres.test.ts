// Slot car tyres and the moulds to cast them in: the size to cast, the tread, every part, the notes and the steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { castTyre, checkTyre, rimProfile, RUBBERS, TYRE_DEFAULTS, TYRE_LIMITS, type TyreDesign } from '../src/geometry/tyre-design.ts';
import { buildTyre, buildTyreMould, tyreLayout, type TyrePart } from '../src/geometry/tyre-mould.ts';
import { checkTread, SLICK, treadFacts, treadGrid } from '../src/geometry/tyre-tread.ts';
import { mixing, tyreNotes, tyreReadme } from '../src/tyre-notes.ts';
import { RIMS, TREADS, TYRE_PRESETS } from '../src/tyre-presets.ts';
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
    // In rubber that keeps its volume and its width, every ring keeps its area.
    const c = castTyre(d), s = 1 - d.rubber.shrink / 100, rim = rimProfile(d), square = (p: readonly (readonly number[])[]) => p.slice(1).reduce((n, q, i) => n + (q[1] - p[i][1]) * q[0] ** 2, 0) / p.at(-1)![1];
    near(c.bore * s, rim[0][0] * (1 - d.grip / 100), 1e-6);
    near(Math.sqrt((c.outside * s) ** 2 - square(c.inside) * s * s + square(rim)), d.diameter / 2 + d.mould.truing, 0.02);
    near(c.width * s, d.width - d.bulge, 1e-6);
  }
  // The same tyres on a small and a large hub, as a maker measured them: 19.0 to 20.2 mm, 21.6 to 22.6, 23.8 to 24.8.
  for (const [small, large] of [[19, 20.2], [21.6, 22.6], [23.8, 24.8]]) {
    const flat = { kind: 'flat', width: 8 } as const, off = { truing: 0 }, rubber = { shrink: 0 };
    // Cast to be the small one unstretched on the small hub, it has this size on the large one.
    const grip = 100 * (1 - 15.8 / 17.2), c = castTyre(tyre({ diameter: large, grip, rim: { ...flat, diameter: 17.2 }, mould: off, rubber }));
    near(2 * c.bore, 15.8, 1e-6);
    near(2 * c.outside, small, 0.12);
  }
  // Cast on the rim itself nothing is stretched.
  const own = castTyre(tyre({ mould: { middle: 'rim' } }));
  near(own.bore, 7.15, 1e-9);
  near(own.channel, 8.25, 1e-9);
});

test('the tyre has a channel that drops over the ridge of the rim, and the core is that rim, a little smaller', () => {
  for (const { id, rim } of RIMS) {
    const d = tyre({ width: 12, diameter: 21, rim }), parts = buildTyre(wasm, d), [on, wheel] = parts.map((p) => p.solid);
    const both = on.intersect(wheel), gap = on.volume() + wheel.volume();
    assert.ok(both.volume() < 1, id + ': tyre and rim share ' + both.volume() + ' mm³');
    assert.ok(gap > 0);
    both.delete();
    // Cut through at every height the tyre lies on the rim, but for the bit of room beside the ridge.
    const hole = (s: typeof on, z: number, least: boolean) => { const r = s.slice(z).toPolygons().flat().map(([x, y]) => Math.hypot(x, y)); return least ? Math.min(...r) : Math.max(...r); };
    const w = d.width - d.bulge, mid = w / 2, ridge = hole(on, mid, true), edge = hole(on, (w - rimWidth(d)) / 2 + 0.3, true);
    if (rim.kind === 'ridge') near(ridge - edge, d.rim.ridgeHeight, 0.02);
    // The rib stands on the floor of the trough.
    if (rim.kind === 'air') near(ridge - edge, d.rim.ridgeHeight - d.rim.airDepth, 0.02);
    if (rim.kind === 'edges') near(edge - ridge, d.rim.ridgeHeight, 0.02);
    if (rim.kind === 'flat') near(edge, ridge, 0.02);
    near(hole(wheel, mid, false), ridge, 0.05);
    parts.forEach((p) => p.solid.delete());
    const c = castTyre(d), low = c.inside[0][0], middle = c.inside.find((q) => q[1] >= c.width / 2)![0];
    for (const way of ['print', 'silicone'] as const)
      built({ ...d, mould: { ...d.mould, way, count: 1, spares: false, hub: false } }, (p) => {
        // One core, standing at the middle in print; beside the box for silicone.
        const box = p.core.solid.boundingBox(), x = (box.max[0] + box.min[0]) / 2, foot = way === 'print' ? 0 : 4.4;
        const wide = (z: number) => Math.max(...p.core.solid.slice(z).toPolygons().flat().map(([u, v]) => Math.hypot(u - x, v)));
        near(wide(foot + c.width / 2), middle, 0.02);
        near(wide(foot + 0.2), low, 0.02);
      });
  }
});
const rimWidth = (d: TyreDesign) => d.rim.width;

test('on an air rim the rib fills the trough as far as you set, and the road face stays the size asked for', () => {
  const air = RIMS.find((r) => r.id === 'air')!.rim, at = (fill: number) => tyre({ width: 12, diameter: 21, rim: air, fill });
  const rib = (d: TyreDesign) => { const c = castTyre(d); return (c.channel - Math.min(...c.inside.slice(3, -3).map((q) => q[0]))) / (1 - d.grip / 100) * (1 - d.rubber.shrink / 100); };
  near(rib(at(100)), 2, 1e-6);
  near(rib(at(50)), 1, 1e-6);
  // More rubber in the trough is more rubber to pour.
  const [none, half, full] = [0, 50, 100].map((f) => tyreLayout(at(f)).one);
  assert.ok(none < half && half < full, [none, half, full].join());
  assert.match(tyreNotes(at(0), tyreLayout(at(0))).map((n) => n.text).join(), /sags into it/);
  assert.match(tyreNotes(at(50), tyreLayout(at(50))).map((n) => n.text).join(), /50 % of the trough/);
  assert.ok(!/trough/.test(tyreNotes(at(100), tyreLayout(at(100))).map((n) => n.text).join()));
  assert.throws(() => tyre({ width: 12, diameter: 21, rim: { ...air, airWidth: 5.4 } }), /as wide as the ridge/);
  assert.throws(() => tyre({ width: 12, diameter: 21, rim: { ...air, airSlope: 60 } }), /closes before/);
  assert.throws(() => tyre({ width: 12, diameter: 21, rim: { ...air, airDepth: 7 } }), /down to the axle/);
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
      assert.ok(Math.abs(rubber / L.all - 1) < 0.08, id + ': ' + rubber + ' ml against ' + L.all);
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
    near(size(p.master)[2], L.cast.width + d.mould.cut + L.cast.bulge, 0.03);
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
  const d = tyre({ diameter: 27.305103851996876, width: 8.648059437818853, shoulder: 1.09, grip: 8.293980995330019, rim: { diameter: 23.523085894306696, width: 7.958903043977406, kind: 'flat' }, mould: { way: 'silicone', count: 5, truing: 0.799605186469669, cut: 2.2258682321877536, wall: 7.3090598917608425, play: 0.25 } });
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
  assert.throws(() => tyre({ rim: { ridgeWidth: 9 } }), /as wide as the rim/);
  assert.throws(() => tyre({ rim: { ridgeOff: 2 } }), /partly off the rim/);
  assert.throws(() => tyre({ bulge: 2.5 }), /bulges out too far/);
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
    // A core with a ridge does not slide out: the tyre comes off it like off a rim.
    assert.equal(/over the ridge and go round/.test(text), d.mould.middle === 'core');
    assert.ok(!/Take the core out first/.test(text));
    assert.ok(!/undefined|NaN|\.\./.test(text), text);
    // The steps are numbered through.
    const steps = [...text.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
    assert.deepEqual(steps, steps.map((_, i) => i + 1));
  }
});
