// Signs of the user's own words on the front and the back wall of a grandstand.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { SIGN_SHAPES } from '../src/geometry/signs-face.ts';
import { kitNotes } from '../src/building-kit.ts';
import { SCALES, atScale } from './industry-checks.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const STAND = { kind: 'grandstand', length: 260, rows: 4, rowDepth: 16, rowRise: 9, frontHeight: 20, backHeight: 16, aisles: 1 };
const IN = { radius: 500, angle: 40, facing: 'in' }, OUT = { radius: 500, angle: 40, facing: 'out' };
const good = (more: object, label: string, scales: readonly (typeof SCALES)[number][] = SCALES) => {
  for (const s of scales) {
    const b = atScale({ ...STAND, ...more }, s), name = label + ' 1:' + s, parts = buildGarage(wasm, b, PLATE) as KitPart[];
    try {
      const mine = parts.filter((p) => /^standsign/.test(p.id));
      assert.ok(mine.length, name);
      checkKit(mine, PLATE, name + ': ');
      assert.deepEqual(printCheck(parts).filter((p) => /^standsign/.test(p.id) && (p.hits || p.thin || (p.air && p.air.area > 3))), [], name);
      assert.deepEqual(parts.map((p) => p.id + p.name).sort(), buildingLayout(b).parts.map((p: { id: string; name: string }) => p.id + p.name).sort(), name);
      for (const p of parts) { const n = p.solid.decompose(); n.forEach((m) => m.delete()); assert.equal(n.length, 1, name + ': ' + p.name); }
      // Each lies on flat wall: pushed a hair into it, its whole back touches.
      for (const p of mine) {
        const front = /front/.test(p.id), walls = parts.filter((q) => /^(upper-)?(stand|end)(-|$)/.test(q.id)), size = p.solid.boundingBox();
        if ((more as { curve?: object }).curve) continue;
        const into = p.solid.translate([0, front ? 0.4 : -0.4, 0]), area = (size.max[0] - size.min[0]) * (size.max[2] - size.min[2]);
        let held = 0;
        for (const w of walls) { const m = into.intersect(w.solid); held += m.volume() / 0.4; m.delete(); }
        into.delete();
        assert.ok(held > area * 0.3, name + ': ' + p.name + ' lies on ' + held.toFixed(0) + ' of ' + area.toFixed(0) + ' mm²');
      }
    } finally { parts.forEach((p) => p.solid.delete()); }
  }
};
test('signs on both walls of a stand, straight and round a bend, in every shape', () => {
  for (const curve of [null, IN, OUT]) good({ curve, frontSigns: 'TICKETS / FOOD', backSigns: 'EAST BANK' }, 'signs ' + (curve?.facing ?? ''));
  for (const [signShape] of SIGN_SHAPES) good({ signShape, frontSigns: 'A1 / B2', signWide: 80, signHigh: 24, signBoard: 'yellow', signRim: 'double' }, signShape, [32, 64]);
});
test('between the posts of a canopy, under a railing and a name, and on two tiers', () => {
  for (const curve of [null, IN]) {
    good({ curve, roof: 'canopy', frontSigns: 'GATE A / GATE B', signWide: 44, title: 'MEMBERS' }, 'canopy');
    good({ curve, railings: true, backSigns: 'BLOCK 1 / BLOCK 2', raised: 34, frontSigns: 'NORTH' }, 'raised', [32, 64]);
    good({ curve, title: 'MAIN STAND', backSigns: 'BLOCK 1 / BLOCK 2' }, 'name', [32, 64]);
    good({ curve, upperTier: 3, signWide: 80, frontSigns: 'LOWER ROWS', backSigns: 'UPPER ROWS / EXIT' }, 'tiers', [32, 64]);
  }
});
test('what does not fit is refused with what to change', () => {
  const no = (more: object, why: RegExp) => assert.throws(() => validateBuilding({ ...STAND, ...more }), why);
  no({ frontSigns: 'COMMENTATORSANDTIMEKEEPERS' }, /no room for “COMMENT/);
  no({ frontSigns: 'A/B/C/D/E' }, /too wide: make them at most 49 mm wide, or write fewer/);
  no({ frontSigns: 'A', signHigh: 30 }, /at most 28 mm high/);
  no({ frontSigns: 'A', fence: 'straight' }, /catch fence/);
  no({ backSigns: 'A', cover: 'arc' }, /curved roof/);
  no({ frontSigns: 'A/B/C', curve: { ...IN, angle: 20 } }, /straight section/);
  no({ frontSigns: 'A', build: 'frames', benchStyle: 'wood', rowDepth: 18 }, /stepped shell/);
  no({ frontSigns: 'A/B/C/D/E', roof: 'canopy', signWide: 20 }, /room for at most 4/);
});
test('a stand without signs is as it was, and one with them says how they go on', () => {
  assert.equal((validateBuilding(STAND) as unknown as { frontSigns: string }).frontSigns, '');
  const b = validateBuilding({ ...STAND, frontSigns: ' A /  / B ' }) as unknown as { frontSigns: string };
  assert.equal(b.frontSigns, 'A / B');
  assert.match(String([kitNotes('Stand', b as never, buildingLayout(b).parts as never, {} as never)].flat().join()), /Glue the signs flat/);
});
test('long, flat diamonds keep ends that print', () => {
  for (const [signWide, signHigh] of [[90, 11.6], [100, 14], [14, 26]]) good({ signShape: 'diamond', signWide, signHigh, backSigns: 'A', length: 300 }, 'flat diamond ' + signWide, [24, 32]);
});
