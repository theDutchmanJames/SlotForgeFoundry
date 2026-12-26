// Ribs, a beam and a catch fence on a free-standing wall: every part prints
// without supports and runs into nothing at every scale, along every plan and
// round a bend; the wall is never cut through a post's hole; what cannot be
// says what to do instead, and a wall without them is as it was.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { freeWallCurve, freeWallFootprint, freeWallLayout, WALL_PLANS, type FreeWall } from '../src/geometry/free-wall.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { SCALES, atScale, measures } from './industry-checks.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const OVAL = { kind: 'freewall', texture: 'plain', top: 'flat', height: 44, thick: 7, pillars: false, length: 330, ribs: 'tapered', ribOut: 8 };
const within = (b: FreeWall, label: string) => (parts: { name: string; solid: { boundingBox(): { min: number[]; max: number[] } } }[]) => {
  const [x0, y0, x1, y1] = withBuilding(b as never, () => freeWallFootprint(b));
  for (const p of parts) { const { min, max } = p.solid.boundingBox(); assert.ok(min[0] > x0 - 0.02 && min[1] > y0 - 0.02 && max[0] < x1 + 0.02 && max[1] < y1 + 0.02 && min[2] > -0.01, label + ': ' + p.name + ' within its footprint: ' + [min, max, x0, y0, x1, y1]); }
};
const PLATE = { width: 200, depth: 200, margin: 5 };
const laidOut = (b: FreeWall & { thickness?: object; scale?: number }) => { const { thickness: _t, scale: _s, ...own } = b; return withBuilding(b as never, () => freeWallLayout(own, PLATE)).parts.map((p) => p.id + p.name); };
/** One body each, on the plate, as laid out, clear of each other, printing without supports. The slot of a dovetail closes over 5 mm at most, as on any wall; the joints of a pattern bridge half a millimetre; round a bend the edge of the beam has flat slivers a tenth of a millimetre wide. */
const good = (more: object, label: string, scales: readonly (typeof SCALES)[number][] = SCALES) => {
  for (const s of scales) {
    const b = atScale({ ...OVAL, ...more }, s), name = label + ' 1:' + s, parts = buildGarage(wasm, b, PLATE) as KitPart[], w = b as unknown as FreeWall, plain = w.texture === 'plain' && !w.wear;
    checkKit(parts, PLATE, name + ': ', (p) => (/^catch|gate/.test(p.id) ? 0.5 : plain ? (w.plan === 'curve' ? 250 : 24) : Infinity));
    assert.deepEqual(printCheck(parts).filter((p) => p.hits || p.air || (p.thin && (plain || /^catch/.test(p.id)))), [], name);
    assert.deepEqual(parts.map((p) => p.id + p.name), laidOut(b as never), name);
    within(b as unknown as FreeWall, name)(parts);
    parts.forEach((p) => p.solid.delete());
  }
};

test('ribs of both shapes on every side, with a beam and without', () => {
  for (const ribs of ['straight', 'tapered']) for (const ribSide of ['back', 'front', 'both']) good({ ribs, ribSide, ribBeam: ribSide !== 'front', top: ribs === 'straight' ? 'coping' : 'flat', fence: 'none' }, ribs + ' ' + ribSide);
});
test('a catch fence, upright and leaning, on ribs and on a plain wall', () => {
  for (const [fence, ribs, lean] of [['straight', 'none', 30], ['leaning', 'none', 30], ['leaning', 'straight', 50], ['leaning', 'tapered', 10]] as const) good({ fence, ribs, lean, top: ribs === 'none' ? 'coping' : 'flat' }, fence + ' on ' + ribs);
});
for (const [plan, name] of WALL_PLANS)
  test('running ' + name.toLowerCase() + ', with pillars, steps and an opening', () => {
    for (const more of [{ pillars: false }, { pillars: true, steps: 1, opening: 'farm', top: 'coping' }, { pillars: true, opening: 'gap', ribs: 'none', height: 30 }]) good({ plan, side: 170, radius: 420, angle: 48, fence: 'leaning', ribSide: 'both', ...more }, plan + ' ' + JSON.stringify(more));
  });
test('round a bend on either side, tight and wide', () => {
  for (const bend of ['in', 'out']) for (const [radius, angle] of [[130, 120], [1500, 12]]) good({ plan: 'curve', bend, radius, angle, fence: 'leaning', ribSide: 'back' }, bend + ' ' + radius);
});
test('worn and textured walls keep their ribs', () => {
  for (const texture of ['brick', 'panels', 'stone', 'plain', 'boardmarked', 'planks']) good({ texture, wear: texture === 'plain' ? 60 : 0, fence: 'straight' }, texture, [32, 64]);
});
test('on the plan only the side with ribs, or the one the fence leans over, takes more ground', () => {
  const at = (more: object) => freeWallFootprint(validateBuilding({ ...OVAL, ribs: 'none', ...more }) as unknown as FreeWall);
  assert.deepEqual(at({}).map((v) => v + 0), [0, 0, 330, 7]);
  const back = at({ ribs: 'straight' }), front = at({ ribs: 'straight', ribSide: 'front' }), fence = at({ fence: 'leaning' });
  assert.ok(back[1] > -0.01 && back[3] > 15 && front[1] < -8 && front[3] < 7.01 && fence[1] < -5 && fence[3] < 7.01);
  const bent = validateBuilding({ ...OVAL, plan: 'curve', ribSide: 'front' }) as unknown as FreeWall;
  assert.ok(Math.abs(freeWallCurve(bent)!.near - (450 - 8.9)) < 0.01, 'the ribs keep off the track');
});
test('what cannot be is refused, with what to do instead', () => {
  const refused = (more: object, why: RegExp) => assert.throws(() => validateBuilding({ ...OVAL, ...more }), why);
  refused({ top: 'ruined' }, /level top: choose another top/);
  refused({ texture: 'rock', thick: 14 }, /level top/);
  refused({ ribs: 'none', fence: 'straight', top: 'upright' }, /choose Flat or Coping stones/);
  refused({ ribs: 'none', fence: 'straight', thick: 3 }, /at least 4\.5 mm thick/);
  refused({ height: 16 }, /leave the beam out/);
  refused({ ribSpacing: 10, ribWidth: 8 }, /run into each other: put them at least 15 mm apart/);
  refused({ lean: 70, fence: 'leaning' }, /between 10 and 50°/);
  refused({ ribs: 'wavy' }, /ribs of the wall/);
});
test('the layout lists the parts on any plate, and a wall without them is as it was', () => {
  const plain = { kind: 'freewall', length: 300, texture: 'brick' };
  assert.equal(measures({ ...plain, ribs: 'none', fence: 'none', ribOut: 20 }), measures(plain));
  assert.ok(freeWallLayout({ ...OVAL, fence: 'leaning' }, null).parts.length > 12);
});
