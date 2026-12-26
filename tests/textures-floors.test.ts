// The floors of geometry/textures/floors.ts: each cut into a floor in one
// piece at every scale, new and worn, with enough left under it, and not so
// fine that a large floor takes long. What holds for every pattern: textures.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { TEXTURE_DEFAULTS, floorFinish, jointMarks } from '../src/geometry/building-texture.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { FLOORS } from '../src/geometry/textures/floors.ts';
import { boundsOf, drawnAt, turning, type Pattern, type PatternArea } from '../src/geometry/textures/pattern.ts';
import type { Deletable, Manifold, Own } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
/** A floor of 4 mm thick with a texture, looked at and thrown away. */
function floor<T>(p: Pattern, settings: object, look: (solid: Manifold, own: Own) => T, [w, d, t] = [70, 50, 4]): T {
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  try {
    const slab = own(wasm.Manifold.cube([w, d, t])),
      area = own(wasm.CrossSection.square([w, d]));
    return look(floorFinish(wasm, own, slab, area, t, { ...TEXTURE_DEFAULTS, ...settings }, p.id), own);
  } finally {
    temp.forEach((s) => s.delete());
  }
}
const whole = (solid: Manifold, own: Own) => solid.decompose().map(own).length;
/** A 1:32 texture size at each scale. */
const SCALES = [[24, 133], [32, 100], [64, 50]] as const;
const area = (p: Pattern, textureScale = 100, more: Partial<PatternArea> = {}): PatternArea => ({ x: [0, 120], y: [0, 90], yOrigin: 0, k: drawnAt(p, textureScale), joint: 0.6, depth: 0.5, seed: 3, place: 'floor', standing: false, ...more });

test('the floors asked for are there, each once', () => {
  assert.deepEqual(FLOORS.map((p) => p.id), ['chequer', 'grating', 'oldconcrete', 'baylines', 'parquet', 'checkers', 'hextiles', 'floormosaic', 'cobbles', 'fansetts', 'blockpaving', 'grasspavers', 'gravel', 'pavingbond', 'pavingmixed', 'lawn', 'earth', 'decking']);
  for (const p of FLOORS) assert.deepEqual(p.on, ['floor'], p.id);
});

for (const p of FLOORS)
  test(p.id + ': one closed piece with a floor left under it, the same every time, at 1:24, 1:32 and 1:64, new and worn', () => {
    for (const [scale, textureScale] of SCALES) {
      let before = Infinity;
      for (const wear of [0, 50, 100]) {
        const what = `${p.id} at 1:${scale}, wear ${wear}`;
        const seen = floor(p, { textureScale, wear }, (s, own) => {
          assert.equal(s.status(), 'NoError', what);
          assert.equal(whole(s, own), 1, what + ': loose pieces');
          // Nothing is cut through what is to be left: a slice there is the whole floor.
          assert.ok(Math.abs(s.slice(0.79).area() - 70 * 50) < 1e-3, what + ': cut too deep');
          assert.ok(s.volume() < 70 * 50 * 4 - 15, what + ': it shows');
          assert.ok(s.volume() <= before + 1e-6, what + ': wear only takes away');
          return [s.volume(), s.surfaceArea(), s.numTri()];
        });
        before = seen[0];
        if (wear === 50) assert.deepEqual(floor(p, { textureScale, wear }, (s) => [s.volume(), s.surfaceArea(), s.numTri()]), seen, what + ': the same again');
      }
    }
  });

test('the widest and narrowest joints, the deepest cuts and a thin floor', () => {
  for (const p of FLOORS)
    for (const [settings, t] of [[{ textureJoint: 1.5, textureScale: 50 }, 4], [{ textureJoint: 0.4, textureDepth: 0.3 }, 4], [{ textureDepth: 1, wear: 100 }, 2]] as const)
      floor(p, settings, (s, own) => {
        const what = p.id + ' ' + JSON.stringify(settings);
        assert.equal(whole(s, own), 1, what);
        assert.ok(Math.abs(s.slice(0.79).area() - 3500) < 1e-3, what + ': cut too deep');
        // Something of its face still stands, or it is a floor lowered all over. The skin's edge stands anyway: 1.5 mm of it.
        const stands = s.slice(t - 0.05).area() - (3500 - 67 * 47);
        assert.ok(stands > 0.08 * 67 * 47, what + ': stands ' + stands);
      }, [70, 50, t]);
});

test('what stands is wide enough to print', () => {
  for (const p of FLOORS)
    for (const [scale, textureScale] of SCALES)
      floor(p, { textureScale }, (s, own) => {
        const top = own(s.slice(3.9)),
          kept = own(own(top.offset(-0.2, 'Miter', 2)).offset(0.2, 'Miter', 2));
        assert.ok(top.area() - kept.area() < 0.01 * top.area(), `${p.id} at 1:${scale}: ${top.area() - kept.area()} mm2 narrower than a line of filament`);
      });
});

test('its units lie side by side: they fill the floor once', () => {
  // The checkerboard gives its light tiles only.
  for (const p of FLOORS.filter((q) => q.units && q.id !== 'checkers')) {
    const units = p.units!(area(p, 100, { x: [0, 60], y: [0, 40] }));
    const temp: Deletable[] = [];
    const own: Own = (s) => (temp.push(s), s);
    const room = own(wasm.CrossSection.square([60, 40]));
    const once = own(own(new wasm.CrossSection(units.map((r) => (turning(r) < 0 ? [...r].reverse() : r)), 'Positive')).intersect(room)).area();
    const sum = units.reduce((t, r) => t + own(own(new wasm.CrossSection([turning(r) < 0 ? [...r].reverse() : r], 'Positive')).intersect(room)).area(), 0);
    temp.forEach((s) => s.delete());
    assert.ok(once > 0.93 * 2400, p.id + ' covers ' + once);
    assert.ok(sum - once < 0.03 * 2400, p.id + ' overlaps ' + (sum - once));
  }
});

test('the checkerboard has two colours, half and half', () => {
  floor(FLOORS.find((p) => p.id === 'checkers')!, {}, (s) => {
    const mesh = s.getMesh(), { marks } = jointMarks(mesh)!;
    const flat = { 3: 0, 4: 0 } as Record<number, number>;
    marks.forEach((m, t) => {
      const [a, b, c] = [0, 1, 2].map((i) => { const v = mesh.triVerts[3 * t + i] * mesh.numProp; return [...mesh.vertProperties.slice(v, v + 3)]; });
      if (Math.max(a[2], b[2], c[2]) - Math.min(a[2], b[2], c[2]) < 1e-6) flat[m] = (flat[m] ?? 0) + Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    });
    assert.ok(flat[4] > 0.8 * flat[3] && flat[4] < 2 * flat[3], JSON.stringify(flat));
  });
});

test('the hexagons in the darker shade never touch, and the bays fit the floor they are on', () => {
  const hex = FLOORS.find((p) => p.id === 'hextiles')!, a = area(hex);
  const [dark] = hex.draw(a);
  assert.ok('rings' in dark && dark.rings.length > 20);
  const middles = (dark.rings as [number, number][][]).map((r) => r.reduce((t, q) => [t[0] + q[0] / 6, t[1] + q[1] / 6], [0, 0]));
  middles.forEach((m, i) => middles.slice(i + 1).forEach((n) => assert.ok(Math.hypot(m[0] - n[0], m[1] - n[1]) > 1.5 * 6.6)));
  const bays = FLOORS.find((p) => p.id === 'baylines')!;
  for (const [w, d] of [[40, 40], [120, 90], [300, 200], [600, 400]]) {
    const [paint, , slots] = bays.draw(area(bays, 100, { x: [5, 5 + w], y: [5, 5 + d] })) as { rings: [number, number][][] }[];
    assert.ok(paint.rings.length && slots.rings.length, w + ' x ' + d);
    for (const r of paint.rings) {
      const b = boundsOf(r);
      assert.ok(b[0] >= 5 && b[2] <= 5 + w, 'a line in the wall of a floor ' + w + ' wide');
    }
  }
});

test('a floor stays light enough to build and show', () => {
  for (const p of FLOORS)
    floor(p, {}, (s) => assert.ok(s.numTri() < 40000, p.id + ': ' + s.numTri() + ' triangles'), [150, 100, 4]);
});

test('in a building: the base and an upper floor, at three scales', () => {
  for (const p of FLOORS)
    for (const scale of [24, 32, 64] as const) {
      const b = validateBuilding({ width: 120, depth: 100, height: 60, door: 'none', upper: [{ height: 40 }], floorTexture: p.id });
      const parts = buildGarage(wasm, scale === 32 ? b : scaleBuilding(b, scale)) as { id: string; solid: Manifold }[];
      try {
        const floors = parts.filter((q) => jointMarks(q.solid.getMesh())?.surface === 'floor');
        assert.equal(floors.length, 2, p.id + ' at 1:' + scale);
        for (const q of floors) {
          const all = q.solid.decompose();
          assert.equal(all.length, 1, `${p.id} at 1:${scale}: ${q.id}`);
          all.forEach((s) => s.delete());
        }
      } finally {
        parts.forEach((q) => q.solid.delete());
      }
    }
});

test('the base of a box building: whole under every floor, and nothing of it starts in mid-air', () => {
  // The base of a building and how much of it is whole at a height over the underside of its floor.
  const base = (more: object, scale: 32 | 64) => {
    const parts = buildGarage(wasm, scaleBuilding(validateBuilding({ width: 130, depth: 110, height: 65, roof: 'flat', standHeight: 60, ...more }), scale) as never, null);
    for (const p of parts) if (p.id !== 'base') p.solid.delete();
    return parts.find((p) => p.id === 'base') as KitPart;
  };
  for (const [standType, scale, textureDepth, wear] of [['none', 32, 0.5, 0], ['legs', 32, 0.5, 0], ['none', 64, 1, 100], ['tower', 64, 1, 0], ['legs', 64, 1, 100]] as const) {
    const own = base({ standType, textureDepth, floorTexture: 'plain' }, scale), { min, max } = own.solid.boundingBox();
    // Hollow on a stand: 0.79 mm over the underside of the deck under the floor, else over the table.
    const at = (standType === 'none' ? min[2] : max[2] - (scale === 64 ? 2 : 4)) + 0.79, whole = own.solid.slice(at), full = standType === 'none' ? own.solid.project() : whole;
    for (const p of FLOORS) {
      const b = base({ standType, textureDepth, wear, floorTexture: p.id }, scale), label = p.id + ' ' + standType + ' 1:' + scale + ' wear ' + wear, cut = b.solid.slice(at);
      assert.ok(Math.abs(cut.area() - full.area()) < 0.5, label + ': whole under the floor, ' + cut.area() + ' of ' + full.area());
      const bodies = b.solid.decompose();
      assert.equal(bodies.length, 1, label);
      assert.deepEqual(checkKit([b]).filter((q) => q.air), [], label + ' prints over air');
      // On a stand it stays hollow, to take it; without one it prints as it stands.
      assert.equal(!!b.flip, standType !== 'none', label);
      for (const s of [cut, ...bodies, b.solid]) s.delete();
    }
    for (const s of new Set([whole, full])) s.delete();
    own.solid.delete();
  }
  // Floors there always were print as they did.
  const old = base({ floorTexture: 'tiles' }, 32);
  assert.ok(old.flip);
  old.solid.delete();
});

test('a small mosaic keeps tiles to look at beside its joints, at every scale', () => {
  const mosaic = FLOORS.find((p) => p.id === 'floormosaic')!;
  for (const [, textureScale] of SCALES) {
    const units = mosaic.units!(area(mosaic, textureScale));
    const [x0, , x1] = boundsOf(units[Math.floor(units.length / 2)]);
    assert.ok(x1 - x0 - 0.6 >= 1.55, textureScale + ' %: ' + (x1 - x0 - 0.6));
  }
});
