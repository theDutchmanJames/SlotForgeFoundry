// What a grandstand can have besides its rows: steps in its aisles, a catch
// fence in front, an awning edge and a name board, straight and round a bend,
// with frames, an upper tier, staircases and seats, at every scale.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { grandstandLayout, profile, standExtent, type Grandstand } from '../src/geometry/grandstand.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { sound as clean } from './industry-checks.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { kitNotes } from '../src/building-kit.ts';
import { shapeOf } from '../src/planner-buildings.ts';
import { SCALES, atScale, measures } from './industry-checks.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const STEEP = { kind: 'grandstand', length: 250, rows: 5, rowDepth: 16, rowRise: 14, frontHeight: 20, backHeight: 16, aisles: 1 };
const IN = { radius: 500, angle: 40, facing: 'in' }, OUT = { radius: 500, angle: 40, facing: 'out' };
const NEW = /^(catch|awning|title)/;
const good = (more: object, label: string, scales: readonly (typeof SCALES)[number][] = SCALES) => {
  for (const s of scales) {
    const b = atScale({ ...STEEP, ...more }, s), name = label + ' 1:' + s, parts = buildGarage(wasm, b, PLATE) as KitPart[];
    try {
      const mine = parts.filter((p) => NEW.test(p.id));
      checkKit(mine, PLATE, name + ': ');
      assert.deepEqual(printCheck(parts).filter((p) => NEW.test(p.id) && (p.hits || (p.thin || (p.air && p.air.area > 3)))), [], name);
      assert.deepEqual(parts.map((p) => p.id + p.name).sort(), buildingLayout(b).parts.map((p: { id: string; name: string }) => p.id + p.name).sort(), name);
      for (const p of parts) { const n = p.solid.decompose(); n.forEach((m) => m.delete()); assert.equal(n.length, 1, name + ': ' + p.name); assert.ok(p.solid.boundingBox().min[2] > -0.01, name + ': ' + p.name + ' on the table'); }
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  }
};
test('a steep stand with more steps in its aisles', () => {
  for (const aisleSteps of [1, 2, 3]) good({ aisleSteps }, aisleSteps + ' steps');
  const g = validateBuilding({ ...STEEP, aisleSteps: 3 }) as unknown as Grandstand, tops = profile(g, true).top.slice(0, 3);
  assert.deepEqual(tops.map((r) => [r[0], r[3]]), [[7, 23.5], [11, 27], [15, 30.5]]);
});
test('a catch fence, upright and leaning, straight and round a bend either way', () => {
  for (const [i, curve] of [null, IN, OUT].entries()) for (const fence of ['straight', 'leaning']) good({ curve, fence, parapet: i !== 1, fenceHeight: 50 }, fence + ' ' + (curve?.facing ?? 'straight'));
});
test('with frames, raised, an upper tier, staircases, railings and seats', () => {
  for (const curve of [null, IN]) {
    good({ curve, fence: 'leaning', raised: 34, stairs: 'both', railings: true, rows: 4 }, 'raised', [32, 64]);
    good({ curve, fence: 'leaning', build: 'frames', benchStyle: 'wood', rowDepth: 18 }, 'frames', [32, 64]);
    good({ curve, fence: 'straight', title: 'SPEEDWAY', titleShape: 'arch', upperTier: 3, rowRise: 9, rows: 4, benchStyle: 'seats', rowDepth: 18 }, 'upper', [32, 64]);
  }
});
test('an awning and a name on the canopy, or a name on the back wall', () => {
  for (const curve of [null, IN, OUT]) for (const [canopyEdge, titleShape] of [['scallops', 'pediment'], ['points', 'arch'], ['plain', 'board']]) {
    good({ curve, roof: 'canopy', canopyEdge, title: 'MEMBERS', titleShape, seams: canopyEdge === 'points', rowRise: 9 }, canopyEdge + ' ' + (curve?.facing ?? ''));
    good({ curve, title: 'EAST BANK', titleShape }, 'open ' + titleShape, [32, 64]);
  }
});
test('on the plan it takes the ground of what stands out', () => {
  for (const more of [{ fence: 'leaning' }, { fence: 'leaning', curve: IN }, { fence: 'leaning', curve: OUT }, { title: 'NORTH' }, { roof: 'canopy', canopyEdge: 'scallops', title: 'NORTH', curve: OUT }]) {
    const b = validateBuilding({ ...STEEP, ...more }) as unknown as Grandstand, plan = shapeOf(b as never), parts = buildGarage(wasm, b, PLATE) as KitPart[], [x0, y0, x1, y1] = plan.box;
    for (const p of parts) { const { min, max } = p.solid.boundingBox(); if (NEW.test(p.id)) assert.ok(min[0] > x0 - 0.3 && min[1] > y0 - 0.3 && max[0] < x1 + 0.3 && max[1] < y1 + 0.3, JSON.stringify(more) + p.name + [min, max, plan.box]); p.solid.delete(); }
  }
  assert.ok(withBuilding(validateBuilding(STEEP) as never, () => standExtent(validateBuilding({ ...STEEP, fence: 'leaning' }) as unknown as Grandstand))[1] < -12);
});
test('what cannot be is refused, with what to do instead', () => {
  const refused = (more: object, why: RegExp) => assert.throws(() => validateBuilding({ ...STEEP, ...more }), why);
  refused({ fence: 'leaning', roof: 'canopy' }, /leave the canopy out, or put a Wall with a catch fence/);
  refused({ canopyEdge: 'scallops' }, /choose A canopy on posts/);
  refused({ title: 'NORTH', railings: true }, /take the railings off/);
  refused({ title: 'NORTH', build: 'frames', benchStyle: 'wood' }, /choose A stepped shell/);
  refused({ title: 'THE VERY LONGEST OF ALL NAMES IN USE', length: 70, aisles: 0 }, /too long for this stand: a shorter name/);
  refused({ aisleSteps: 5, rowDepth: 12 }, /fewer than 5/);
  refused({ fence: 'straight', fenceHeight: 120, raised: 60 }, /at most 180 mm/);
  refused({ title: 'É' }, /no letter/);
});
test('a stand without them is as it was, and one with them scales and tells how it goes together', () => {
  assert.equal(measures({ ...STEEP, curve: IN, aisleSteps: 1, fence: 'none', lean: 20 }), measures({ ...STEEP, curve: IN }));
  const b = scaleBuilding(validateBuilding({ ...STEEP, aisleSteps: 3, fence: 'leaning', lean: 25, fenceHeight: 40 }), 64);
  assert.deepEqual([b.aisleSteps, b.lean, b.fenceHeight], [3, 25, 20]);
  const g = validateBuilding({ ...STEEP, fence: 'leaning', title: 'NORTH' });
  const text = String([kitNotes('Test', g as never, grandstandLayout(g).parts as never, {} as never)].flat().join('\n'));
  assert.match(text, /posts of the catch fence to the front of the stand/);
  assert.match(text, /name board against the back of the back wall/);
});
test('the posts of a fence stand clear of the tabs between two sections, which come through the front wall at 1:64', () => {
  for (const aisles of [0, 2]) clean(atScale({ kind: 'grandstand', length: 260, rows: 8, aisles, rowDepth: 16, rowRise: 14, frontHeight: 14, benchStyle: 'seats', railings: true, aisleSteps: aisles ? 3 : 1, fence: 'leaning' }, 64), 'aisles ' + aisles, /^catch/);
});
test('round a bend the posts of a canopy with an awning or a name stand clear of the wall and of the board in front of them', () => {
  // Found with random settings: at 1:43 the posts went 2 mm into the wall, or the ones at the ends into the board.
  for (const b of [
    { scale: 43, rows: 6, rowDepth: 14.57, rowRise: 10.7, frontHeight: 7.69, aisles: 0, benchStyle: 'seats', backHeight: 11.05, curve: { radius: 368.97, angle: 77, facing: 'in' }, canopyEdge: 'points', thickness: { post: 3.4 } },
    { scale: 43, rows: 6, rowDepth: 13.19, rowRise: 4.77, frontHeight: 5.48, aisles: 1, backHeight: 14.97, seams: true, curve: { radius: 265.35, angle: 79, facing: 'out' }, canopyEdge: 'scallops', thickness: { post: 3.4 } },
    { scale: 43, rows: 3, rowDepth: 18.51, rowRise: 7.93, frontHeight: 5.91, aisles: 0, benchStyle: 'seats', backHeight: 14.5, curve: { radius: 281, angle: 43, facing: 'out' }, title: 'MEMBERS', thickness: { post: 3.2 } },
  ]) {
    const parts = buildGarage(wasm, validateBuilding({ kind: 'grandstand', roof: 'canopy', ...b }), PLATE) as KitPart[];
    try { assert.deepEqual(printCheck(parts).filter((p) => /^(post|fascia|awning|title)/.test(p.id) && p.hits), [], JSON.stringify(b)); } finally { parts.forEach((p) => p.solid.delete()); }
  }
});
test('posts as thick as at 1:32 have room behind an awning or a name on a stand at 1:64', () => {
  // They came through the awning once, and were refused after that: the canopy reaches a little further for them now.
  const small = { kind: 'grandstand', scale: 64, length: 94.85, rows: 2, rowDepth: 12.73, rowRise: 4.41, frontHeight: 8.41, aisles: 0, benchStyle: 'seats', backHeight: 5.25, roof: 'canopy', canopyEdge: 'scallops', title: 'WM' };
  // Round a bend there is less room: refused, with a thickness that is accepted.
  const bend = (post: number) => ({ ...small, curve: { radius: 200, angle: 35, facing: 'in' }, thickness: { post } });
  let most = 0;
  assert.throws(() => validateBuilding(bend(4)), (e: Error) => (most = Number(/at most ([\d.]+) mm/.exec(e.message)?.[1])) > 0);
  validateBuilding(bend(most));
  for (const b of [small, { ...small, canopyEdge: 'plain' }, { ...small, canopyEdge: 'plain', title: '' }, { ...small, thickness: { post: 2.6 } }, { ...small, thickness: { post: 5 } }, bend(2)]) {
    const parts = buildGarage(wasm, validateBuilding(b), PLATE) as KitPart[];
    try { assert.deepEqual(printCheck(parts).filter((p) => p.hits), [], JSON.stringify(b)); } finally { parts.forEach((p) => p.solid.delete()); }
  }
});
