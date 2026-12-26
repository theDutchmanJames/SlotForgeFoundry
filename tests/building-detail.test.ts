// The finer details of box buildings: set-back windows, stones and bricks
// round openings, corner stones, bands, cornices, ridge tiles, chimneys and
// dormer windows. All of it prints flat, and none of it is there unasked.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { detailed, simple } from '../src/building-detail.ts';
import { buildGarage, buildingLayout, printPose, validateBuilding, type Building, type PosedPart } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { DOOR_MARK, TRIM_MARK, jointMarks } from '../src/geometry/building-texture.ts';
import { buildingPaint, paintList } from '../src/building-colours.ts';
import { garageExtras } from '../src/planner-buildings.ts';
import { known } from './print-checks.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import type { Manifold } from '../src/types.ts';
const wasm = await Module();
wasm.setup();

type Part = PosedPart & { id: string; name: string; role?: string; solid: Manifold };
const withParts = (b: object, fn: (parts: Part[]) => void, plate: { width: number; depth: number } | null = null) => {
  const parts = buildGarage(wasm, b, plate) as unknown as Part[];
  try {
    fn(parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
const overAir = (part: Part) => {
  const printed = printPose(part),
    m = printed.getMesh();
  let over = 0;
  for (let i = 0; i < m.triVerts.length; i += 3) {
    const v = [0, 1, 2].map((k) => Array.from(m.vertProperties.subarray(m.triVerts[i + k] * m.numProp, m.triVerts[i + k] * m.numProp + 3)));
    const a = v[1].map((x, j) => x - v[0][j]),
      c = v[2].map((x, j) => x - v[0][j]);
    const n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
    const len = Math.hypot(...n);
    if (len && n[2] / len < -0.71 && Math.min(v[0][2], v[1][2], v[2][2]) > 0.05) over += len / 2;
  }
  printed.delete();
  return over;
};
/** Every part in one piece, over no air, none running into another, and those the layout names. */
const sound = (b: object, name: string) =>
  withParts(b, (parts) => {
    assert.deepEqual(parts.map((p) => p.id + '|' + p.name).sort(), buildingLayout(b).parts.map((p) => p.id + '|' + p.name).sort(), name);
    for (const p of parts) {
      const bodies = p.solid.decompose();
      assert.equal(bodies.length, 1, name + ': ' + p.name);
      bodies.forEach((s) => s.delete());
      if (!/^(base|roof|floor)/.test(p.id)) assert.ok(overAir(p) <= Math.max(0.5, known(p)), name + ': ' + p.name + ' prints ' + overAir(p).toFixed(1) + ' mm² over air');
    }
    for (let i = 0; i < parts.length; i++)
      for (const q of parts.slice(i + 1)) {
        const both = parts[i].solid.intersect(q.solid),
          v = both.volume();
        both.delete();
        assert.ok(v < 0.01, name + ': ' + parts[i].name + ' and ' + q.name + ' overlap by ' + v);
      }
  });
const preset = (id: string) => BUILDING_PRESETS.find((p) => p.id === id)!.building;
const box = { width: 120, depth: 100, height: 70, door: 'none', roof: 'flat' };
const win = { wall: 'front', type: 'window', at: 60, width: 32, height: 36, sill: 16 };

test('the townhouse, detailed: every part prints flat and none runs into another', () => sound(preset('townhouse'), 'townhouse'));

test('the Print check finds nothing in the townhouse: no sliver of a ridge tile beside a dormer', () => withParts(preset('townhouse'), (parts) => assert.deepEqual(checkKit(parts), [])));

test('detailed keeps clear of a stepped gable, a terrace railing, a vault and arched windows', () => {
  for (const id of ['canal-house', 'vip', 'village-station', 'briefing-hall']) sound(detailed(preset(id) as unknown as Building), id);
});

test('each kind of set-back window, and each head, on a small box', () => {
  for (const sash of ['sash', 'casement', 'industrial', 'shop']) sound({ ...box, openings: [{ ...win, sash, across: 3, up: 3 }] }, sash);
  for (const head of ['bricks', 'keystone', 'hood', 'pediment']) sound({ ...box, wallTexture: 'brick', openings: [{ ...win, sash: 'sash', frame: true, lintel: true, ledge: true, head }] }, head);
  for (const head of ['bricks', 'keystone']) sound({ ...box, openings: [{ ...win, shape: 'arch', sash: 'sash', lintel: true, head }] }, head + ' round an arch');
  for (const leaf of ['six', 'fanlight']) sound({ ...box, openings: [{ wall: 'front', type: 'door', at: 60, width: 24, height: 50, leaf, lintel: true, head: 'pediment', jambs: true, step: true }] }, leaf);
});

test('a set-back window sits in its hole: behind the face, flush with the inside', () => {
  withParts({ ...box, openings: [{ ...win, sash: 'sash' }] }, (parts) => {
    const { min, max } = parts.find((p) => p.id === 'sash-1')!.solid.boundingBox();
    assert.ok(Math.abs(max[1] - 3) < 1e-6 && min[1] > 1, `${min[1]} to ${max[1]}`);
    assert.ok(!parts.some((p) => p.id === 'frame-1'));
  });
});

test('the band between the storeys runs on up the wall above, and round every corner', () => {
  const two = { ...box, upper: [{ height: 60 }] };
  const at = (b: object, id: string, z: number) => {
    let out = 0;
    withParts(b, (parts) => {
      const s = parts.find((p) => p.id === id)!.solid,
        zb = s.boundingBox().min[2],
        cut = s.slice(zb + z);
      out = -cut.bounds().min[1];
      cut.delete();
    });
    return out;
  };
  assert.ok(Math.abs(at({ ...two, bands: true }, 'floor2', 3) - 1.5) < 1e-6);
  assert.ok(Math.abs(at({ ...two, bands: true }, 'front2', 3) - 1.5) < 1e-6);
  assert.ok(at(two, 'floor2', 3) < 1e-6 && at(two, 'front2', 3) < 1e-6);
});

test('detailed gives the front door a surround, and simple takes it off', () => {
  const b = detailed({ ...box, openings: [{ wall: 'front', type: 'door', at: 60, width: 24, height: 45, leaf: 'panels' }] } as unknown as Building);
  assert.deepEqual([b.openings[0].head, b.openings[0].jambs, b.openings[0].leaf], ['pediment', true, 'six']);
  const s = simple(b);
  assert.deepEqual([s.openings[0].head, s.openings[0].jambs, s.openings[0].leaf], [undefined, undefined, 'panels']);
});

test('a step runs past the pilasters beside its door, in the kit and in the Planner alike', () => {
  const door = { wall: 'front', type: 'door', at: 60, width: 24, height: 45, leaf: 'six', step: true };
  for (const jambs of [false, true]) {
    const b = validateBuilding({ ...box, openings: [{ ...door, jambs }] }) as Building;
    withParts(b, (parts) => {
      const { min, max } = parts.find((p) => p.id === 'step-1')!.solid.boundingBox();
      const [x0, , x1] = garageExtras(b).steps[0];
      assert.ok(Math.abs(min[0] - x0) < 1e-6 && Math.abs(max[0] - x1) < 1e-6, `${min[0]} to ${max[0]}, planned ${x0} to ${x1}`);
    });
  }
});

test('a building without the details is kept as it always was', () => {
  const b = validateBuilding({ ...box, openings: [{ ...win, sash: 'none', head: 'block' }], roof: 'gable', dormers: [] }) as Building;
  assert.deepEqual([b.quoins, b.bands, b.corniceStyle, b.ridgeTiles], [false, false, 'plain', false]);
  for (const key of ['sash', 'head', 'jambs']) assert.ok(!(key in b.openings[0]), key);
});

test('simple takes the details off, and gives the windows a flat frame', () => {
  const s = simple(preset('townhouse') as unknown as Building);
  const all = [s, ...s.upper].flatMap((q) => q.openings);
  assert.ok(all.every((o) => !o.sash && !o.head && !o.jambs));
  assert.ok(all.filter((o) => o.type === 'window').every((o) => o.frame));
  assert.ok(!s.quoins && !s.bands && !s.ridgeTiles && s.corniceStyle === 'plain' && !s.chimney!.pots && s.dormers.every((d) => !d.sash));
});

test('what does not go together is refused in words', () => {
  const bad: [object, RegExp][] = [
    [{ openings: [{ ...win, sash: 'stained' }] }, /kind of window/],
    [{ openings: [{ ...win, width: 8, height: 8, sash: 'sash', across: 6, up: 6 }] }, /panes are too small/],
    [{ openings: [{ ...win, shape: 'arch', lintel: true, head: 'pediment' }] }, /square opening/],
    [{ openings: [{ ...win, jambs: true }] }, /square door/],
    [{ openings: [{ ...win, sill: 30, height: 34, lintel: true, head: 'pediment' }] }, /reaches too high/],
    [{ quoins: 'yes' }, /corner stones/],
    [{ corniceStyle: 'gold' }, /cornice/],
    [{ roof: 'gable', chimney: { x: 60, y: 60, width: 12, depth: 10, height: 12, pots: 9 } }, /0 to 4 pots/],
  ];
  for (const [patch, says] of bad) assert.throws(() => validateBuilding({ ...box, ...patch }), says);
});

test('remade at another scale it still builds, with as many pots', () => {
  const small = detailed({ ...box, wallTexture: 'brick', roof: 'gable', openings: [win], chimney: { x: 60, y: 50, width: 20, depth: 12, height: 16, pots: 2 } } as unknown as Building);
  assert.ok(small.openings[0].sash && small.quoins && small.ridgeTiles);
  for (const [from, scale] of [[small, 24], [small, 64], [preset('townhouse'), 43]] as const) {
    const b = scaleBuilding(validateBuilding(from), scale) as Building;
    assert.equal(b.chimney!.pots, from === small ? 2 : 3);
    withParts(b, (parts) => assert.ok(parts.every((p) => p.solid.volume() > 0)));
  }
});

test('trim and doors on a wall take their own colours, a floor with a band stays a floor', () => {
  withParts(preset('townhouse'), (parts) => {
    const painted = parts.map((p) => ({ id: p.id, name: p.name, role: p.role, joints: jointMarks(p.solid.getMesh()) }));
    const of = (id: string) => painted.find((p) => p.id === id)!;
    assert.ok(of('floor2').joints!.marks.includes(TRIM_MARK), 'the band is trim');
    assert.ok(of('front').joints!.marks.includes(TRIM_MARK) && of('front').joints!.marks.includes(DOOR_MARK));
    const paint = buildingPaint(null, painted);
    assert.equal(paint(of('floor2'))!.face, 0x6f757b);
    assert.equal(paint(of('floor2'))!.trim, 0xece7dc);
    assert.ok(JSON.stringify(paintList(null, painted)).includes('Windows and trim'));
  });
});

const TOWN = ['corner-shop', 'village-station', 'canal-house', 'trackside-garage', 'timber-cottage', 'ruined-townhouse'];
test('the town buildings print flat, fit together and pass the Print check', () => {
  for (const id of TOWN) {
    sound(preset(id), id);
    withParts(preset(id), (parts) => assert.deepEqual(checkKit(parts), [], id));
  }
});

test('the town buildings can be made at 1:24 and 1:43', () => {
  for (const id of TOWN) for (const scale of [24, 43] as const) assert.doesNotThrow(() => validateBuilding(scaleBuilding(preset(id), scale)), id + ' 1:' + scale);
});

test('a wall cut to fit the plate keeps all that stands out of it', () => {
  // Keystones and pediments stand out more than 2 mm: they used to be shaved off, and their colour with them.
  const b = { ...box, width: 300, wallTexture: 'brick', openings: [{ ...win, sash: 'sash', lintel: true, head: 'keystone' }, { ...win, at: 230, sash: 'sash', lintel: true, head: 'pediment' }] };
  const front = (parts: Part[]) => parts.filter((p) => /^front(-\d)?$/.test(p.id));
  const out = (parts: Part[]) => Math.min(...front(parts).map((p) => p.solid.boundingBox().min[1]));
  let whole = 0;
  withParts(b, (parts) => { whole = out(parts); });
  assert.ok(whole < -2.1);
  withParts(b, (parts) => {
    assert.equal(front(parts).length, 2);
    assert.ok(Math.abs(out(parts) - whole) < 1e-6);
  }, { width: 200, depth: 200 });
});

const awned = (more: object = {}, rest: object = {}) => ({ ...box, ...rest, openings: [{ ...win, awning: 18, ...more }] });
test('an awning: one piece, clear of all else, nothing over air', () => {
  for (const frame of [false, true]) for (const wall of ['front', 'left', 'back', 'right']) sound(awned({ frame, wall, at: 50 }), 'awning ' + wall);
  sound(awned({ type: 'door', sill: 0, height: 48, across: undefined, up: undefined }), 'awning over a door');
  withParts(awned(), (parts) => {
    const awning = parts.find((p) => p.id === 'awning-1')!, marks = jointMarks(awning.solid.getMesh())!;
    assert.ok(marks.marks.includes(TRIM_MARK) && marks.marks.includes(0), 'two colours');
    const { min } = awning.solid.boundingBox();
    assert.ok(min[1] < -18 && min[1] > -20, 'reaches out ' + -min[1]);
  });
});

test('an awning is refused where it does not fit, and 0 is none', () => {
  assert.equal((validateBuilding(awned({ awning: 0 })) as Building).openings[0].awning, undefined);
  assert.throws(() => validateBuilding(awned({ awning: 60 })), /reaches out/);
  assert.throws(() => validateBuilding(awned({ lintel: true })), /without a lintel/);
  assert.throws(() => validateBuilding(awned({ flap: true })), /without a lintel/);
  assert.throws(() => validateBuilding(awned({ height: 48, frame: true })), /needs wall above it/);
  assert.throws(() => validateBuilding({ ...box, openings: [{ ...win, at: 40, awning: 18 }, { ...win, at: 78, awning: 18 }] }), /touch/);
  for (const scale of [24, 43, 64] as const) assert.doesNotThrow(() => validateBuilding(scaleBuilding(awned(), scale)));
});

test('a stepped gable with stones, and felt on a flat roof: only when asked for', () => {
  const plain = { ...(preset('canal-house') as unknown as Building), gableStones: false };
  const gable = (b: object) => { let out: [number, boolean] = [0, false]; withParts(b, (parts) => { const p = parts.find((q) => q.id === 'gable-front')!, m = jointMarks(p.solid.getMesh()); out = [p.solid.volume(), !!m?.marks.includes(TRIM_MARK) && !!m.marks.includes(DOOR_MARK) && m.kind === 'brick']; }); return out; };
  assert.equal(gable(plain)[1], false);
  assert.equal(gable(preset('canal-house'))[1], true);
  const roof = (b: object) => { let kind: string | undefined; withParts(b, (parts) => { const p = parts.find((q) => q.id === 'roof')!; kind = jointMarks(p.solid.getMesh())?.kind; }); return kind; };
  assert.equal(roof(box), undefined);
  assert.equal(roof({ ...box, felt: true }), 'felt');
});

test('the letters of a sign and on a wall take the colour of the trim', () => {
  withParts({ ...box, sign: 'fascia', signWidth: 80, signHeight: 12, signText: 'SHOP', lettering: [{ wall: 'back', text: 'YARD', at: 60, up: 40, height: 8, cut: false }] }, (parts) => {
    const paint = buildingPaint(undefined, []);
    for (const id of ['sign', 'back']) {
      const p = parts.find((q) => q.id === id)!, joints = jointMarks(p.solid.getMesh())!;
      assert.ok(joints.marks.includes(TRIM_MARK), id);
      assert.ok(paint({ ...p, role: p.role!, joints } as never)!.trim !== undefined, id);
    }
  });
});

test('detailed treats every sheet as metal and every bond as brick', () => {
  const look = (kind: string | undefined, wallTexture: string) => {
    const window = { wall: kind ? 'edge-1' : 'left', type: 'window', at: 40, width: 24, height: 24, sill: 14 };
    const b = detailed(validateBuilding({ ...(kind && { kind, roofShape: 'hip', shape: 'rectangle' }), wallTexture, openings: [window] }) as Building) as unknown as { quoins: boolean; roofTexture: string; openings: { type: string; sash?: string; ledge?: boolean; head?: string; frame?: boolean }[] };
    const w = b.openings.find((o) => o.type === 'window')!;
    return [w.sash, !!w.ledge, w.head ?? '', w.frame !== false, b.quoins, ...(kind ? [b.roofTexture] : [])];
  };
  for (const kind of [undefined, 'footprint']) {
    for (const id of ['boxprofile', 'boxbroad', 'rivets']) assert.deepEqual(look(kind, id), look(kind, 'metal'), String(kind) + ' ' + id);
    for (const id of ['flemish', 'english', 'roman', 'oldbrick']) assert.deepEqual(look(kind, id), look(kind, 'brick'), String(kind) + ' ' + id);
    assert.equal(look(kind, 'metal')[0], 'industrial');
    assert.equal(look(kind, 'brick')[2], 'bricks');
    // Small tiles are no stones: no keystones, no corner stones.
    assert.deepEqual([look(kind, 'mosaicwall')[2], look(kind, 'mosaicwall')[4]], ['', false]);
  }
});
