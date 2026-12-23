// Gantries and bridges over the track: a start gantry, a half gantry and a
// footbridge, each printing without supports, and spanning a straight.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { GANTRY, buildGantry, gantryLayout, stairOf, validateGantry, type Gantry } from '../src/geometry/gantry.ts';
import { buildGarage, fitsPlate, printPose, printSize } from '../src/geometry/building.ts';
import type { KitPart } from '../src/geometry/container-crane.ts';
import { OVER_CLEAR, overGantry, overPose, overlap, straightAcross, toPlan } from '../src/planner-buildings.ts';
import type { Ring } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;
const PLATE = { width: 200, depth: 200, margin: 0 };
const VARIANTS = [{}, { type: 'half', reach: 180 }, { type: 'bridge' }, { span: 400, lights: 0, board: false }, { type: 'bridge', span: 300, clearance: 100 }];
const withParts = <T,>(settings: object, plate: Parameters<typeof buildGantry>[2], check: (parts: KitPart[], part: (id: string) => KitPart | undefined) => T) => {
  const parts = buildGantry(wasm, { kind: 'gantry', ...settings }, plate);
  try {
    return check(parts, (id) => parts.find((p) => p.id === id));
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
};
const overAir = (part: KitPart) => {
  const printed = printPose(part);
  const m = printed.getMesh();
  let over = 0;
  for (let i = 0; i < m.triVerts.length; i += 3) {
    const v = [0, 1, 2].map((k) => Array.from(m.vertProperties.subarray(m.triVerts[i + k] * m.numProp, m.triVerts[i + k] * m.numProp + 3)));
    const a = v[1].map((x, j) => x - v[0][j]),
      b = v[2].map((x, j) => x - v[0][j]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const len = Math.hypot(...n);
    if (n[2] / len < -0.71 && Math.min(v[0][2], v[1][2], v[2][2]) > 0.05) over += len / 2;
  }
  printed.delete();
  return over;
};

test('a gantry is checked', () => {
  const g = validateGantry({});
  assert.deepEqual([g.type, g.span, g.clearance, g.lights], ['start', 220, 70, 5]);
  assert.throws(() => validateGantry({ type: 'arch' }), /start gantry, a half gantry or a footbridge/);
  assert.throws(() => validateGantry({ span: 0 }), /Span must be between 1 and 1200 mm/);
  assert.throws(() => validateGantry({ span: 60, lights: 10 }), /no room for 10 start lights on a beam of 60 mm: at most 7/);
  assert.throws(() => validateGantry({ lights: 2.5 }), /whole number/);
  assert.deepEqual(gantryLayout({ type: 'bridge' }).parts.map((p) => p.id), ['stair-1', 'stairrail-1', 'stair-2', 'stairrail-2', 'deck', 'rail-front', 'rail-back']);
  assert.equal(stairOf(validateGantry({ clearance: 70 })).steps, 10);
});

test('every part is one body, fits the plate, takes no space of another, and prints without supports', () => {
  for (const settings of VARIANTS)
    withParts(settings, PLATE, (parts) => {
      const label = JSON.stringify(settings);
      for (const p of parts) {
        assert.equal(p.solid.decompose().length, 1, p.name + ' is one body ' + label);
        assert.ok(fitsPlate(printSize(p), PLATE), p.name + ' fits: ' + printSize(p) + ' ' + label);
        // Only the top of a pin socket in the beam is bridged, 6.3 mm across.
        const sockets = p.id.startsWith('beam') ? 2 * (GANTRY.pin[0] + 0.3) * (GANTRY.pin[1] + 0.2 + 1) : 0;
        assert.ok(overAir(p) <= sockets + 1, p.name + ' prints ' + overAir(p).toFixed(1) + ' mm² over air ' + label);
      }
      for (let i = 0; i < parts.length; i++)
        for (let j = i + 1; j < parts.length; j++) {
          const both = parts[i].solid.intersect(parts[j].solid);
          assert.ok(both.volume() < 0.01, parts[i].name + ' and ' + parts[j].name + ' overlap ' + label);
          both.delete();
        }
    });
});

test('the beam drops onto the pins of the legs; the walkway lies on the landings', () => {
  withParts({}, null, (_, part) => {
    const leg = part('leg-1')!.solid.boundingBox(),
      beam = part('beam')!.solid.boundingBox();
    assert.ok(near(leg.max[2], 70 + GANTRY.pin[1]), 'the pin stands above the clearance: ' + leg.max[2]);
    assert.ok(near(beam.min[2], 70), 'the beam sits at the clearance');
  });
  withParts({ type: 'bridge' }, null, (_, part) => {
    const stair = part('stair-1')!.solid.boundingBox(),
      deck = part('deck')!.solid.boundingBox();
    assert.ok(stair.max[2] > 70 && near(deck.min[2], 70), 'the walkway lies on the landings, the stairs\' own railing standing up beside it');
    assert.ok(deck.min[0] < stair.max[0] - 10, 'the walkway reaches onto the landing');
  });
});

test('over a straight a gantry takes its width, its span centred on the road, its feet clear of it', () => {
  // A straight 300 long along x, 110 wide, borders included.
  const road: Ring[] = [[[0, -55], [300, -55], [300, 55], [0, 55]]];
  const over = straightAcross({ xy: [0, 0] }, { xy: [300, 0] }, road);
  assert.ok(near(over.width, 110) && near(over.at[0], 150) && near(over.at[1], 0));
  for (const type of ['start', 'half', 'bridge']) {
    const building = overGantry(validateGantry({ type }), over.width) as Gantry;
    assert.equal(building.span, 110 + 2 * OVER_CLEAR + (type === 'bridge' ? 0 : GANTRY.foot[0] - GANTRY.leg));
    const entry = { id: 'b-1', name: 'G', building, pose: overPose(building, over) };
    assert.ok(overlap(entry, road) < 0.5, type + ': its feet stand clear of the road');
  }
  // The start gantry's legs stand each side of the road, the span's middle on its middle.
  const start = overGantry(validateGantry({}), over.width) as Gantry;
  const entry = { id: 'b-1', name: 'G', building: start, pose: overPose(start, over) };
  const left = toPlan(entry, [GANTRY.foot[0] / 2, GANTRY.foot[0] / 2]);
  assert.ok(near(left[0], 150, 0.01) && left[1] < -55, 'a leg beside the road: ' + left);
});

test('lattice members: legs as tubes and the beam as a girder opened with diamonds, one body each, printing without supports', async () => {
  const { GANTRY, legOf } = await import('../src/geometry/gantry.ts');
  const { fitsPlate, printPose, printSize } = await import('../src/geometry/building.ts');
  const over = (part: KitPart) => {
    const printed = printPose(part);
    const m = printed.getMesh();
    let a = 0;
    for (let i = 0; i < m.triVerts.length; i += 3) {
      const v = [0, 1, 2].map((k) => Array.from(m.vertProperties.subarray(m.triVerts[i + k] * m.numProp, m.triVerts[i + k] * m.numProp + 3)));
      const p = v[1].map((x, j) => x - v[0][j]),
        q = v[2].map((x, j) => x - v[0][j]);
      const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      const len = Math.hypot(...n);
      if (n[2] / len < -0.71 && Math.min(v[0][2], v[1][2], v[2][2]) > 0.05) a += len / 2;
    }
    printed.delete();
    return a;
  };
  const plate = { width: 200, depth: 200, margin: 0 };
  for (const settings of [{ members: 'lattice' }, { members: 'lattice', type: 'half', reach: 180 }, { members: 'lattice', type: 'bridge' }, { members: 'lattice', lights: 0, span: 400 }, { members: 'timber' }, { members: 'timber', type: 'half' }, { members: 'timber', type: 'bridge' }, { members: 'timber', span: 400, clearance: 120 }]) {
    const parts = buildGantry(wasm, settings, plate);
    try {
      const label = JSON.stringify(settings);
      for (const p of parts) {
        assert.equal(p.solid.decompose().length, 1, p.name + ' is one body ' + label);
        assert.ok(fitsPlate(printSize(p), plate), p.name + ' fits ' + label);
        // Bridged: only the tops of the pin sockets in the beam.
        assert.ok(over(p) <= (p.id.startsWith('beam') ? 30 : 0.5), p.name + ' prints ' + over(p).toFixed(1) + ' mm² over air ' + label);
      }
      for (let i = 0; i < parts.length; i++)
        for (let j = i + 1; j < parts.length; j++) {
          const both = parts[i].solid.intersect(parts[j].solid);
          assert.ok(both.volume() < 0.01, parts[i].name + ' and ' + parts[j].name + ' overlap ' + label);
          both.delete();
        }
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  }
  // Opened: a lattice leg's panel is far lighter than it would be solid.
  const parts = buildGantry(wasm, { members: 'lattice' });
  try {
    const L = legOf({ members: 'lattice' } as Gantry);
    assert.equal(L, GANTRY.lattice.leg);
    assert.ok(parts.find((p) => p.id === 'leg-1-front')!.solid.volume() < 0.6 * L * GANTRY.lattice.girder[1] * 96, 'a lattice panel, far lighter than a solid one');
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
  assert.throws(() => validateGantry({ members: 'wood' }), /solid, lattice or timber/);
  // Timber: the same open truss with chunkier members, the board of planks.
  assert.ok(legOf({ members: 'timber' } as Gantry) > legOf({ members: 'lattice' } as Gantry));
  assert.deepEqual(gantryLayout({ members: 'timber' }).parts.map((p) => p.id), gantryLayout({ members: 'lattice' }).parts.map((p) => p.id));
  {
    // A board less than its box: the grooves (and the light holes) cut from it; for timber the grooves too.
    const shortOf = (members: string) => {
      const kit = buildGantry(wasm, { members, lights: 0 });
      const s = kit.find((p) => p.id === 'board')!.solid;
      const { min, max } = s.boundingBox();
      const v = (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]) - s.volume();
      kit.forEach((p) => p.solid.delete());
      return v;
    };
    assert.ok(shortOf('lattice') < 0.01 && shortOf('timber') > 20, 'grooves between the planks');
  }
  // Laid out as legs of a foot and four panels each, the beam's girders and top, and a board.
  const legParts = (k: number) => ['foot-' + k, ...['front', 'back', 'out', 'in'].map((s) => 'leg-' + k + '-' + s)];
  assert.deepEqual(gantryLayout({ members: 'lattice' }).parts.map((p) => p.id), [...legParts(1), ...legParts(2), 'beam-front', 'beam-back', 'beam-top', 'board']);
  assert.deepEqual(gantryLayout({ members: 'lattice', type: 'half', board: false }).parts.map((p) => p.id), [...legParts(1), 'beam-front', 'beam-back', 'beam-top']);
  // The layout names the parts the build makes, in its order.
  for (const settings of [{ members: 'lattice' }, { members: 'timber', type: 'half' }, { members: 'lattice', type: 'half', sign: true }]) {
    const built = buildGantry(wasm, settings);
    assert.deepEqual(built.map((p) => p.id), gantryLayout(settings).parts.map((p) => p.id), JSON.stringify(settings));
    built.forEach((p) => p.solid.delete());
  }
  const kit = buildGantry(wasm, { members: 'lattice' });
  try {
    const foot = kit.find((p) => p.id === 'foot-1')!.solid.boundingBox(),
      leg = { min: foot.min, max: kit.find((p) => p.id === 'leg-1-front')!.solid.boundingBox().max },
      front = kit.find((p) => p.id === 'beam-front')!.solid.boundingBox(),
      back = kit.find((p) => p.id === 'beam-back')!.solid.boundingBox(),
      board = kit.find((p) => p.id === 'board')!.solid.boundingBox();
    const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
    // Between the legs, in their front and back faces.
    const { leg: L, girder: [bh] } = GANTRY.lattice,
      o = (foot.max[1] - foot.min[1] - L) / 2;
    assert.ok(near(front.min[1], o) && near(back.max[1], o + L), 'the girders in the legs’ faces');
    assert.ok(near(board.max[1], front.min[1]), 'the board on the front girder');
    assert.ok(near(front.min[2], 70), 'the girders at the clearance');
    // The legs up to the top of the beam; the top lies on them and both girders, closing it.
    const top = kit.find((p) => p.id === 'beam-top')!.solid.boundingBox();
    assert.ok(near(leg.max[2], 70 + bh) && near(top.min[2], 70 + bh) && near(top.min[1], front.min[1]) && near(top.max[1], back.max[1]), 'the top over both girders and the legs');
    assert.ok(near(top.min[0], o), 'from the outside of the legs');
  } finally {
    kit.forEach((p) => p.solid.delete());
  }
});

test('a half gantry can carry a box sign on its leg instead of a beam', async () => {
  const { kitNotes } = await import('../src/building-kit.ts');
  assert.throws(() => validateGantry({ type: 'start', sign: true }), /for a half gantry/);
  // A box sign as low as its maker wants.
  assert.doesNotThrow(() => validateGantry({ type: 'half', sign: true, boardHeight: 12 }));
  assert.throws(() => validateGantry({ type: 'half', hut: true }), /unknown setting: hut/);
  const plate = { width: 200, depth: 200, margin: 0 };
  for (const settings of [{ type: 'half', members: 'lattice', sign: true, boardHeight: 40 }, { type: 'half', sign: true, boardHeight: 30 }, { type: 'half', sign: true, reach: 400, boardHeight: 60, clearance: 140 }]) {
    const kit = buildGantry(wasm, settings, plate);
    try {
      const g = validateGantry(settings);
      for (const p of kit) {
        assert.equal(p.solid.decompose().length, 1, p.name);
        assert.ok(overAir(p) < 0.5, p.name + ' prints without supports ' + JSON.stringify(settings));
      }
      for (let i = 0; i < kit.length; i++)
        for (let j = i + 1; j < kit.length; j++) {
          const both = kit[i].solid.intersect(kit[j].solid);
          assert.ok(both.volume() < 0.01, kit[i].name + ' and ' + kit[j].name + ' overlap');
          both.delete();
        }
      const signs = kit.filter((p) => /^sign/.test(p.id)).map((p) => p.solid.boundingBox());
      assert.ok(Math.abs(Math.min(...signs.map((b) => b.min[2])) - g.clearance) < 0.01 && Math.abs(Math.max(...signs.map((b) => b.max[2])) - g.clearance - g.boardHeight) < 0.01, 'on top of the leg, as high as the board');
      assert.ok(!kit.some((p) => /^beam|^board/.test(p.id)), 'no beam with a box sign');
      assert.match(kitNotes('Gantry', g, gantryLayout(g, plate).parts, {}), /Glue the box sign on top of the leg/);
    } finally {
      kit.forEach((p) => p.solid.delete());
    }
  }
});

// Found 2026-11-26: the beam prints on its back, its front up, the sockets for the legs' pins across
// it; a square socket's front printed over air. The pin and its socket are pointed at 45° to the front.
test('a solid beam prints with nothing over air: its pin sockets pointed to the front', async () => {
  const { checkKit } = await import('./print-checks.ts');
  for (const type of ['start', 'half']) {
    const parts = buildGarage(wasm, { kind: 'gantry', type, members: 'solid', span: 180, reach: 160 }, { width: 200, depth: 200, margin: 0 });
    try {
      checkKit(parts, { width: 200, depth: 200, margin: 0 }, type + ': ');
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  }
});

// Found 2026-12-13: where a lattice beam met a leg it looked untidy: the
// girders lay over the outside of the legs, so over each leg the girder's X
// showed doubled against the leg's just behind, and the leg's X ran up
// through the beam past its bottom chord. Its legs, printed standing, had no
// bars across (a bar would print over air), so they never looked like the
// beam's top. Now the girders run between the legs, in their faces, and each
// leg is four flat panels made as the top is: one column of X's, a bar
// across between each two, one level with the girders' bottom chord.
test('a lattice leg is four panels made as the top is; the girders run between the legs, in their faces', async () => {
  const { legOf, footOf } = await import('../src/geometry/gantry.ts');
  for (const settings of [{ members: 'lattice', span: 300, clearance: 100 }, { members: 'timber' }, { members: 'lattice', legWidth: 30 }, { members: 'lattice', legWidth: 50 }, { members: 'lattice', type: 'half', legWidth: 40, board: false }])
    withParts(settings, null, (_, part) => {
      const g = validateGantry(settings);
      const half = g.type === 'half';
      const L = legOf(g),
        o = (footOf(g) - L) / 2,
        { post: P, girder: [bh, gt], pitch } = GANTRY[g.members as 'lattice' | 'timber'];
      const ft = half ? GANTRY.foot[1] + 1 : GANTRY.foot[1];
      const zB = g.clearance,
        zT = zB + bh;
      const label = JSON.stringify(settings);
      const inside = (solid: KitPart['solid'], a0: number, b0: number, c0: number, a1: number, b1: number, c1: number) => {
        const b = wasm.Manifold.cube([a1 - a0, b1 - b0, c1 - c0]).translate([a0, b0, c0]);
        const both = solid.intersect(b),
          v = both.volume();
        b.delete();
        both.delete();
        return v;
      };
      const box = (id: string) => part(id)!.solid.boundingBox();
      // The panels: the front and back as wide as the leg, in the girders'
      // faces; the sides between them; all from the foot to the top of the beam.
      const sides: [string, number, number, number, number][] = [
        ['leg-1-front', o, o, o + L, o + gt],
        ['leg-1-back', o, o + L - gt, o + L, o + L],
        ['leg-1-out', o, o + gt, o + gt, o + L - gt],
        ['leg-1-in', o + L - gt, o + gt, o + L, o + L - gt],
      ];
      for (const [id, x0, y0, x1, y1] of sides) {
        const b = box(id);
        assert.ok(near(b.min[0], x0) && near(b.max[0], x1) && near(b.min[1], y0) && near(b.max[1], y1) && near(b.min[2], ft) && near(b.max[2], zT), id + ' in place ' + label);
      }
      // Up the front, as along the top: a bar across at the foot, at the
      // bottom of the beam (level with the girders' bottom chord) and at the
      // top, and between them no further apart than the pitch.
      const front = part('leg-1-front')!.solid,
        bar = (z: number) => inside(front, o + P, o, z, o + L - P, o + gt, z + P);
      const across = (L - 2 * P) * gt * P;
      for (const z of [ft, zB, zT - P]) assert.ok(near(bar(z), across, 0.5), 'a bar across at ' + z + ' ' + label);
      const gaps = Math.ceil((zB - ft - P - P) / pitch);
      for (let k = 1; k < gaps; k++) {
        const z = ft + (k * (zB - ft)) / gaps;
        assert.ok(near(bar(z), across, 0.5), 'a bar between, at ' + z.toFixed(1) + ' ' + label);
      }
      // One column: nothing up the middle of the panel but its X's and bars.
      const mid = o + L / 2;
      assert.ok(inside(front, mid - 0.4, o, ft + P + 1, mid + 0.4, o + gt, zB - 1) < 0.4 * (zB - ft) * gt, 'one column of X’s ' + label);
      // The girders from leg to leg, in their faces; the top over it all.
      for (const [id, y0] of [['beam-front', o], ['beam-back', o + L - gt]] as [string, number][]) {
        const b = box(id);
        assert.ok(near(b.min[0], o + L) && near(b.max[0], o + L + (half ? g.reach : g.span)) && near(b.min[1], y0) && near(b.max[1], y0 + gt) && near(b.min[2], zB) && near(b.max[2], zT), id + ' from leg to leg ' + label);
      }
      const top = box('beam-top');
      assert.ok(near(top.min[0], o) && near(top.max[0], half ? o + L + g.reach : o + 2 * L + g.span) && near(top.min[2], zT), 'the top over the legs ' + label);
      // The foot: a low ridge just inside the panels.
      assert.ok(inside(part('foot-1')!.solid, o + gt, o + gt, ft + 0.01, o + L - gt, o + L - gt, ft + 3) > 1, 'a ridge on the foot ' + label);
    });
});

test('a lattice or timber leg is as wide as its maker sets it', async () => {
  const { legOf, footOf, leastLeg } = await import('../src/geometry/gantry.ts');
  assert.equal(legOf(validateGantry({ members: 'lattice' })), GANTRY.lattice.leg, 'empty keeps the kit’s own');
  assert.equal(legOf(validateGantry({ members: 'timber', legWidth: 0 })), GANTRY.timber.leg);
  const wide = validateGantry({ members: 'lattice', legWidth: 42 });
  assert.equal(legOf(wide), 42);
  assert.equal(footOf(wide), 50, 'its foot plate 8 mm wider: 50 × 50');
  // A solid leg follows the thickness of posts and beams, not this.
  assert.equal(legOf(validateGantry({ members: 'solid', legWidth: 42 })), GANTRY.leg);
  assert.throws(() => validateGantry({ members: 'lattice', legWidth: 5 }), /Leg width must be between 10 and 100 mm/);
  assert.throws(() => validateGantry({ members: 'lattice', legWidth: 101 }), /Leg width must be between/);
  assert.throws(() => validateGantry({ members: 'timber', legWidth: 12 }), new RegExp('A timber leg is at least ' + leastLeg(validateGantry({ members: 'timber' })) + ' mm wide'));
  assert.throws(() => validateGantry({ members: 'lattice', legWidth: 11 }), /A lattice leg is at least 12 mm/);
  for (const settings of [{ members: 'lattice', legWidth: 12 }, { members: 'lattice', legWidth: 60, span: 300 }, { members: 'timber', legWidth: 100, span: 400 }, { members: 'lattice', type: 'half', legWidth: 50 }])
    withParts(settings, PLATE, (parts, part) => {
      const label = JSON.stringify(settings);
      const b = part('foot-1')!.solid.boundingBox();
      assert.ok(near(b.max[0] - b.min[0], footOf(validateGantry(settings))), 'the foot round the leg ' + label);
      for (const p of parts) {
        assert.equal(p.solid.decompose().length, 1, p.name + ' is one body ' + label);
        assert.ok(overAir(p) < 0.5, p.name + ' prints ' + overAir(p).toFixed(1) + ' mm² over air ' + label);
      }
      for (let i = 0; i < parts.length; i++)
        for (let j = i + 1; j < parts.length; j++) {
          const both = parts[i].solid.intersect(parts[j].solid);
          assert.ok(both.volume() < 0.01, parts[i].name + ' and ' + parts[j].name + ' overlap ' + label);
          both.delete();
        }
    });
});

// Found 2026-12-13: a box sign, 12 mm deep, sat on top of an open 22 mm leg:
// it missed the corner posts and touched only the tips of the bars, floating.
// Now the leg's side panels have a bar across at their top, under the sign.
test('a box sign rests on the bars across the top of its leg', async () => {
  const { legOf, footOf } = await import('../src/geometry/gantry.ts');
  for (const settings of [{ type: 'half', members: 'lattice', sign: true, boardHeight: 40, clearance: 90 }, { type: 'half', members: 'timber', sign: true, legWidth: 60 }])
    withParts(settings, PLATE, (_, part) => {
      const g = validateGantry(settings);
      const L = legOf(g),
        o = (footOf(g) - L) / 2,
        { depth } = GANTRY.sign;
      // Under the sign's footprint, the top millimetre of each side panel is solid.
      for (const id of ['leg-1-out', 'leg-1-in']) {
        const b = part(id)!.solid.boundingBox();
        const cut = wasm.Manifold.cube([b.max[0] - b.min[0], depth, 1]).translate([b.min[0], o + L / 2 - depth / 2, g.clearance - 1]);
        const both = part(id)!.solid.intersect(cut);
        assert.ok(near(both.volume(), (b.max[0] - b.min[0]) * depth, 0.05), id + ' carries the sign: ' + both.volume().toFixed(1));
        both.delete();
        cut.delete();
      }
    });
});

// Found 2026-12-13: on a lattice or timber gantry, posts and beams did
// nothing: it set only a solid leg's side, its field showing that leg's 10 mm.
test('posts and beams set a lattice or timber gantry’s members', async () => {
  const { thicknessDefaults, withThickness } = await import('../src/geometry/thickness.ts');
  const { scaleBuilding } = await import('../src/geometry/model-scale.ts');
  assert.equal(thicknessDefaults('gantry', { members: 'solid' }).post, '10');
  assert.equal(thicknessDefaults('gantry', { members: 'lattice' }).post, String(GANTRY.lattice.post));
  assert.equal(thicknessDefaults('gantry', { members: 'timber' }).post, String(GANTRY.timber.post));
  // Scaled to 1:24 with none set, a lattice gantry's posts follow its own, not a solid leg's.
  assert.equal(scaleBuilding({ kind: 'gantry', members: 'lattice' }, 24).thickness.post, Math.round(GANTRY.lattice.post * (32 / 24) * 100) / 100);
  const girderOf = (settings: object, post: number | null) =>
    withThickness(post == null ? null : { post }, () =>
      withParts(settings, null, (parts, part) => {
        const label = JSON.stringify(settings) + ' posts ' + post;
        for (const p of parts) {
          assert.equal(p.solid.decompose().length, 1, p.name + ' is one body ' + label);
          assert.ok(overAir(p) < 0.5, p.name + ' prints ' + overAir(p).toFixed(1) + ' mm² over air ' + label);
        }
        for (let i = 0; i < parts.length; i++)
          for (let j = i + 1; j < parts.length; j++) {
            const both = parts[i].solid.intersect(parts[j].solid);
            assert.ok(both.volume() < 0.01, parts[i].name + ' and ' + parts[j].name + ' overlap ' + label);
            both.delete();
          }
        const b = part('beam-front')!.solid.boundingBox();
        return { thick: b.max[1] - b.min[1], leg: part('leg-1-front')!.solid.volume() };
      }),
    );
  for (const members of ['lattice', 'timber']) {
    const own = girderOf({ members }, null),
      thin = girderOf({ members }, 1),
      thick = girderOf({ members }, 6);
    assert.ok(near(own.thick, GANTRY[members as 'lattice' | 'timber'].girder[1]), members + ': its own girders');
    assert.ok(near(thin.thick, (GANTRY[members as 'lattice' | 'timber'].girder[1] / GANTRY[members as 'lattice' | 'timber'].post) * 1) && thin.leg < own.leg, members + ': thinner members');
    assert.ok(near(thick.thick, (GANTRY[members as 'lattice' | 'timber'].girder[1] / GANTRY[members as 'lattice' | 'timber'].post) * 6) && thick.leg > own.leg, members + ': thicker members');
  }
  // A solid gantry's leg still follows it.
  const { legOf } = await import('../src/geometry/gantry.ts');
  withThickness({ post: 14 }, () => assert.equal(legOf(validateGantry({ members: 'solid' })), 14));
  // Too thick for the beam, or for the leg.
  withThickness({ post: 8 }, () => assert.throws(() => validateGantry({ members: 'lattice' }), /at most 7.2 mm: room for an X/));
  withThickness({ post: 6 }, () => assert.throws(() => validateGantry({ members: 'lattice', legWidth: 17 }), /at least 18 mm wide with posts of 6 mm/));
});

// Asked 2026-12-13: a countersunk screw hole in the middle of each foot, its sizes the user's.
test('an open leg’s foot can have a countersunk screw hole in its middle', async () => {
  const { legOf, footOf, footThick } = await import('../src/geometry/gantry.ts');
  const { withThickness } = await import('../src/geometry/thickness.ts');
  const { kitNotes } = await import('../src/building-kit.ts');
  for (const settings of [{ members: 'lattice', footScrew: true }, { members: 'timber', type: 'half', footScrew: true, screwDiameter: 4, screwHead: 8 }, { members: 'lattice' }])
    withParts(settings, PLATE, (parts, part) => {
      const g = validateGantry(settings);
      const L = legOf(g),
        c = footOf(g) / 2,
        ft = footThick(g),
        r = g.screwDiameter / 2,
        R = g.screwHead / 2,
        label = JSON.stringify(settings);
      const foot = part('foot-1')!.solid;
      const ring = (r0: number, r1: number, z0: number, z1: number) => {
        const outer = wasm.Manifold.cylinder(z1 - z0, r1, r1, 48).translate([c, c, z0]),
          inner = wasm.Manifold.cylinder(z1 - z0 + 2, r0, r0, 48).translate([c, c, z0 - 1]),
          shape = r0 > 0 ? outer.subtract(inner) : outer,
          both = foot.intersect(shape),
          v = both.volume();
        [...new Set([outer, inner, shape, both])].forEach((m) => m.delete());
        return v;
      };
      if (!g.footScrew) {
        assert.ok(ring(0, r, 0, ft) > 0.9 * Math.PI * r * r * ft, 'no hole unless asked for ' + label);
        return;
      }
      // Through the foot; at its top as wide as the head, narrowing at 45° to the hole.
      assert.ok(ring(0, r - 0.05, -1, ft + 1) < 1e-6, 'a hole through the foot ' + label);
      assert.ok(ring(0, R - 0.1, ft - 0.1, ft) < 1e-6, 'the head flush with its top ' + label);
      assert.ok(ring(r + 0.3, R, 0, ft - (R - r) - 0.1) > 0.5, 'solid round the hole under the countersink ' + label);
      assert.ok(R < L / 2, 'inside the leg ' + label);
      for (const p of parts) {
        assert.equal(p.solid.decompose().length, 1, p.name + ' is one body ' + label);
        assert.ok(overAir(p) < 0.5, p.name + ' prints ' + overAir(p).toFixed(1) + ' mm² over air ' + label);
      }
      assert.match(kitNotes('Gantry', g, gantryLayout(g, PLATE).parts, {}), /Screw (each|the) foot down/);
    });
  assert.throws(() => validateGantry({ members: 'lattice', footScrew: true, screwDiameter: 4, screwHead: 4 }), /wider than its hole/);
  assert.throws(() => validateGantry({ members: 'lattice', footScrew: true, screwHead: 20 }), /does not fit inside the leg: at most/);
  withThickness({ base: 0.5 }, () => assert.throws(() => validateGantry({ members: 'lattice', footScrew: true }), /The foot is 0.5 mm thick: a countersunk head of 7 mm on a 3.5 mm hole needs 1.75 mm/));
  // A screw is its own size at every scale; the leg grows with the gantry.
  const { scaleBuilding } = await import('../src/geometry/model-scale.ts');
  const big = scaleBuilding({ kind: 'gantry', members: 'lattice', legWidth: 30, footScrew: true, screwDiameter: 3.5, screwHead: 7 }, 24);
  assert.deepEqual([big.screwDiameter, big.screwHead, big.legWidth], [3.5, 7, 40]);
  // The notes for a lattice gantry tell how its legs go together.
  const g = validateGantry({ members: 'lattice' });
  assert.match(kitNotes('Gantry', g, gantryLayout(g).parts, {}), /Glue the four panels of each leg into a box on its foot/);
});

// Found 2026-12-13: a leg's panels lie flat to print, so at a high clearance
// they were longer than the plate. They are cut and joined as the beam is.
test('a leg panel longer than the plate is cut, its pieces joined by tabs', () => {
  for (const settings of [{ members: 'lattice', clearance: 200 }, { members: 'timber', type: 'half', clearance: 190 }])
    withParts(settings, PLATE, (parts) => {
      const label = JSON.stringify(settings);
      const pieces = parts.filter((p) => /^leg-1-front-\d$/.test(p.id));
      assert.equal(pieces.length, 2, 'the front of the leg in two ' + label);
      for (const p of parts) {
        assert.ok(fitsPlate(printSize(p), PLATE), p.name + ' fits ' + label);
        assert.equal(p.solid.decompose().length, 1, p.name + ' is one body ' + label);
        assert.ok(overAir(p) < 0.5, p.name + ' prints ' + overAir(p).toFixed(1) + ' mm² over air ' + label);
      }
      for (let i = 0; i < parts.length; i++)
        for (let j = i + 1; j < parts.length; j++) {
          const both = parts[i].solid.intersect(parts[j].solid);
          assert.ok(both.volume() < 0.01, parts[i].name + ' and ' + parts[j].name + ' overlap ' + label);
          both.delete();
        }
      // The two pieces together reach from the foot to the top of the beam.
      const [a, b] = pieces.map((p) => p.solid.boundingBox());
      assert.ok(Math.min(a.min[2], b.min[2]) < 6 && Math.max(a.max[2], b.max[2]) > settings.clearance + 20, 'the whole height ' + label);
    });
});

// Found 2026-12-13: where the top was cut to fit the plate, a solid block
// 16 mm wide filled it all across for its dovetail. Now its pieces butt
// together, each ending in a bar across, as truss sections meet.
test('a lattice top cut to fit the plate meets in a double bar, no solid block', () => {
  withParts({ members: 'lattice' }, PLATE, (parts) => {
    const g = validateGantry({ members: 'lattice' });
    const { leg: L, post: P, girder: [bh, gt] } = GANTRY.lattice;
    const tops = parts.filter((p) => /^beam-top-\d$/.test(p.id)).map((p) => p.solid);
    assert.equal(tops.length, 2, 'the top in two');
    const [a, b] = tops.map((t) => t.boundingBox());
    const c = a.max[0];
    assert.ok(near(b.min[0], c), 'the pieces meet end to end');
    const o = a.min[1],
      z = g.clearance + bh;
    const inside = (solid: KitPart['solid'], x0: number, x1: number) => {
      const box = wasm.Manifold.cube([x1 - x0, L, gt]).translate([x0, o, z]);
      const both = solid.intersect(box),
        v = both.volume();
      box.delete();
      both.delete();
      return v;
    };
    // A bar across at the end of each, all of it solid.
    assert.ok(near(inside(tops[0], c - P, c), P * L * gt, 0.05) && near(inside(tops[1], c, c + P), P * L * gt, 0.05), 'a bar across at each end');
    // Past the bars, open lattice, not a block.
    assert.ok(inside(tops[0], c - P - 8, c - P) < 0.6 * 8 * L * gt && inside(tops[1], c + P, c + P + 8) < 0.6 * 8 * L * gt, 'open beside the bars');
  });
});

// Found 2026-12-13: with text typed on the board, unticking the board did
// nothing: the gantry was refused ("Text goes on the board"), so the board
// stayed. Now the text is kept but left off while there is no board.
test('unticking the board takes it away, its text kept for when it comes back', () => {
  for (const members of ['solid', 'lattice', 'timber']) {
    const g = validateGantry({ members, board: false, text: 'FINISH' });
    assert.equal(g.text, 'FINISH', members + ': the text is kept');
    withParts({ members, board: false, text: 'FINISH' }, null, (parts) => {
      assert.ok(!parts.some((p) => p.id === 'board'), members + ': no board');
      if (members === 'solid') {
        const plain = buildGantry(wasm, { members, board: false });
        const v = (ps: KitPart[]) => ps.find((p) => p.id === 'beam')!.solid.volume();
        assert.ok(near(v(parts), v(plain), 1e-6), 'no letters on a beam without its board');
        plain.forEach((p) => p.solid.delete());
      }
    });
  }
  // A box sign or a footbridge has no board either: its text is kept, left off.
  assert.doesNotThrow(() => validateGantry({ type: 'half', sign: true, text: 'FINISH' }));
  assert.doesNotThrow(() => validateGantry({ type: 'bridge', text: 'FINISH' }));
  // With the board, text too long for it is still refused.
  assert.throws(() => validateGantry({ span: 15, lights: 0, text: 'FINISHFINISHFINISH' }), /too small/);
});
