// A passage right through a box building, and one on sloping ground: every part
// one body that prints without supports and runs into nothing, at every scale;
// what cannot be is refused with a value that does; and on the Track Planner
// the track runs through the one and the ground comes up to the other.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { PASSAGE_COLOURS, PASSAGE_IDS, PASSAGE_PRESETS } from '../src/building-presets-passages.ts';
import { PRESET_GROUPS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { idleFields } from '../src/geometry/extras.ts';
import { GROUND_DEFAULTS, buildGround, checkGround, planGround } from '../src/geometry/ground.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { slopeGround, slopeLift } from '../src/geometry/slope-plinth.ts';
import type { Vec2, Wasm } from '../src/types.ts';
import { baseParts, headroomOver, layoutBuilding, overlap, snapPose } from '../src/planner-buildings.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { groundSite, liftOf, type GroundPlan } from '../src/planner-ground.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';
import { checkKit } from './print-checks.ts';

const wasm = (await Module()) as unknown as Wasm;
(wasm as unknown as { setup(): void }).setup();
const HOUSE = { door: 'none', width: 130, depth: 110, height: 78, roof: 'gable', pitch: 35, wallTexture: 'brick', openings: [] as object[] };
const way = (more: object = {}) => ({ type: 'passage', at: 65, ...more });
const slope = (more: object = {}) => ({ type: 'slope', ...more });
const house = (extras: object[], more: object = {}) => ({ ...HOUSE, extras, ...more });
const door = (wall: string, at: number, more: object = {}) => ({ type: 'door', wall, at, width: 24, height: 56, frame: true, ...more });
const sash = (wall: string, at: number) => ({ type: 'window', wall, at, width: 20, height: 30, sill: 26, frame: false });
const PARTS = /^(extra|base|front|back|left|right)/;
const PLATE = { width: 200, depth: 200, margin: 5 };
const names = (parts: KitPart[]) => parts.map((p) => p.id);
const everyScale = (b: object, label: string, look: (parts: KitPart[]) => void = () => {}) => { for (const s of SCALES) sound(atScale(b, s), label + ' 1:' + s, PARTS, look); };
/** All the parts on a plate of 200 mm, long ones split: each prints, nothing runs into anything and nothing is thin. */
const kit = (b: object, label: string, look: (parts: KitPart[]) => void = () => {}, thin = /./) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(parts).filter((p) => p.hits || (p.thin && thin.test(p.id)) || (p.air && p.air.area > 3)), [], label);
    look(parts);
  } finally { for (const p of parts) p.solid.delete(); }
};
const why = (b: object) => { try { validateBuilding(b); } catch (e) { return (e as Error).message; } return ''; };
const number = (text: string, find: RegExp) => { const hit = find.exec(text); assert.ok(hit, 'no value in: ' + text); return Number(hit[1]); };

test('passages both ways, with every top and edging, at every scale', () => {
  everyScale(house([way()]), 'plain', (parts) => assert.ok(names(parts).includes('base') && names(parts).includes('extra-1-lining')));
  everyScale(house([way({ way: 'side', at: 55, top: 'segment', edge: 'band' })]), 'side');
  everyScale(house([way({ top: 'pointed', height: 60, edge: 'key', inside: 'boards' })]), 'pointed');
  everyScale(house([way({ top: 'square', edge: 'none' })]), 'square');
});
test('with the track through it the base is open, and the storeys above stay', () => {
  const upper = [{ height: 66, openings: [sash('front', 65)], wallTexture: 'brick' }];
  everyScale(house([way({ track: 'yes', width: 80, height: 60, top: 'segment' })], { upper }), 'track', (parts) => {
    const bases = parts.filter((p) => /^base/.test(p.id));
    assert.deepEqual(bases.map((p) => p.name), ['Base plate 1 of 2', 'Base plate 2 of 2']);
    assert.ok(parts.some((p) => p.id === 'front2'), 'the storey above is there');
    const [a, c] = bases.map((p) => p.solid.boundingBox()), gap = c.min[0] - a.max[0], front = parts.find((p) => p.id === 'front')!.solid.boundingBox();
    assert.ok(gap > 0.9 * (80 / 130) * (front.max[0] - front.min[0]), 'the way is clear between them: ' + gap);
  });
});
test('nothing of a building is in the way of the track', () => {
  const parts = buildGarage(wasm, house([way({ track: 'yes', width: 80, height: 60, top: 'square' })]), PLATE), room = wasm.Manifold.cube([79.8, 400, 9.99 + 59.8]).translate([65 - 39.9, -100, 0]);
  for (const p of parts) { const hit = p.solid.intersect(room); assert.ok(hit.volume() < 0.01, p.name + ' stands in the way'); hit.delete(); p.solid.delete(); }
});
test('you cannot look into the building from its passage', () => {
  // Out from the middle of the passage, every way: a wall or the ceiling.
  const parts = buildGarage(wasm, house([way({ top: 'square' })]), PLATE), lining = parts.find((p) => p.id === 'extra-1-lining')!.solid;
  const { min, max } = lining.boundingBox();
  assert.ok(min[1] < 3.5 && max[1] > 106.5, 'from wall to wall');
  for (const y of [10, 55, 100]) for (const [box, at] of [[[60, 0.2, 0.2], [5, y, 30]], [[60, 0.2, 0.2], [65, y, 30]], [[0.2, 0.2, 40], [65, y, 40]]] as [number[], number[]][]) {
    const ray = wasm.Manifold.cube(box as [number, number, number]).translate(at as [number, number, number]), hit = ray.intersect(lining);
    assert.ok(hit.volume() > 0.01, 'open at ' + at.join()); ray.delete(); hit.delete();
  }
  for (const p of parts) p.solid.delete();
});
test('large ones, split to fit the plate', () => {
  kit(house([way({ at: 160, width: 200, height: 118, top: 'segment', track: 'yes' })], { width: 320, depth: 170, height: 135, roof: 'flat', wallTexture: 'ashlar' }), 'wide', (parts) => assert.ok(names(parts).includes('extra-1-lining-l') && names(parts).includes('extra-1-lining-r')));
  kit(house([way({ way: 'side', at: 60, track: 'yes', width: 60 })], { width: 260, depth: 120, roof: 'flat', wallTexture: 'plain' }), 'long', (parts) => { assert.ok(names(parts).includes('extra-1-lining-b')); assert.ok(parts.filter((p) => /^base/.test(p.id)).length >= 4); });
});
test('what once went wrong with passages', () => {
  // A seam through the stones over the arch left a thin edge: the wall is cut beside the passage.
  kit(atScale(house([way({ at: 75 })], { width: 150 }), 24), 'a seam beside the arch');
  // Front to back it moved with the depth of a building that changed size, not with its width.
  const wider = resizeWalls(validateBuilding(house([way()])) as never, 260, 110), deeper = resizeWalls(validateBuilding(house([way({ way: 'side', at: 55 })])) as never, 130, 165);
  assert.deepEqual([wider, deeper].map((r) => [(r.building as unknown as { extras: { at: number }[] }).extras[0].at, r.dropped.length]), [[130, 0], [82.5, 0]]);
  // Two of them, one open for the track.
  sound(house([way({ at: 34, width: 30, height: 40 }), way({ at: 94, width: 30, height: 40, track: 'yes' })]), 'two', PARTS, (parts) => assert.deepEqual(parts.filter((p) => /^(base|extra)/.test(p.id)).map((p) => p.name), ['Base plate 1 of 2', 'Base plate 2 of 2', 'Passage 1, walls and ceiling', 'Passage 2, walls and ceiling']));
});
test('a passage that cannot be is refused with a value that works', () => {
  const works = (b: object) => assert.equal(why(b), '');
  let say = why(house([way({ height: 90 })]));
  works(house([way({ height: number(say, /at most ([\d.]+) mm/) })]));
  say = why(house([way({ height: 20 })]));
  works(house([way({ height: number(say, /at least ([\d.]+) mm/) })]));
  say = why(house([way({ width: 128, top: 'square' })]));
  works(house([way({ width: number(say, /at most ([\d.]+) mm/), top: 'square' })]));
  say = why(house([way({ at: 5 })]));
  works(house([way({ at: number(say, /its middle at ([\d.]+) mm/) })]));
  // Openings in the front, and in the back, where it comes out mirrored.
  for (const [o, label] of [[sash('front', 60), /window at 60 mm in the front wall/], [door('back', 70, { frame: false }), /door at 70 mm in the back wall/]] as [object, RegExp][]) {
    const wide = { openings: [o], width: 170 };
    say = why(house([way()], wide));
    assert.match(say, label);
    works(house([way({ at: number(say, /its middle at ([\d.]+) mm/) })], wide));
  }
  const patched = { width: 170, patches: [{ wall: 'front', start: 50, end: 80, from: 0, to: 40, texture: 'stone' }] };
  if (!why(house([], patched))) { say = why(house([way()], patched)); assert.match(say, /patch/); works(house([way({ at: number(say, /its middle at ([\d.]+) mm/) })], patched)); }
  const props = { props: [{ type: 'barrel', storey: 0, x: 60, y: 50 }] };
  if (!why(house([], props))) assert.match(why(house([way()], props)), /stands in the passage: keep the floor free from/);
  assert.match(why(house([way({ track: 'yes' })], { standType: 'legs', standHeight: 60 })), /on a stand/);
  assert.match(why(house([way(), way({ way: 'side', at: 55 })])), /passage/i);
  // A porch in front of it.
  assert.match(why(house([way(), { type: 'porch', wall: 'front', at: 65 }])), /porch/);
});

const DOORS = { openings: [door('front', 65), door('left', 50), door('right', 60), door('back', 40)] };
test('plinths of every shape on every side, at every scale', () => {
  everyScale(house([slope()], DOORS), 'steps', (parts) => assert.equal(names(parts).filter((id) => /steps/.test(id)).length, 4));
  everyScale(house([slope({ low: 'left', shape: 'slope', fall: 40, over: 14 })], { openings: [door('front', 65), door('right', 60)] }), 'slope');
  everyScale(house([slope({ low: 'back', shape: 'level', face: 'same', doors: 'no' })], DOORS), 'level', (parts) => assert.ok(!names(parts).some((id) => /steps/.test(id))));
  everyScale(house([slope({ low: 'right', steps: '8', face: 'brick', fall: 10, over: 4 })], { wallTexture: 'plain', roof: 'flat' }), 'low');
});
test('a long building on a slope has cross walls and fits the plate', () => {
  kit(house([slope({ low: 'back', over: 14 })], { width: 260, depth: 170, roof: 'flat', wallTexture: 'plain', openings: [door('front', 65)] }), 'long', (parts) => assert.ok(['extra-1-front-a', 'extra-1-front-b', 'extra-1-bearer-1'].every((id) => names(parts).includes(id)), names(parts).join()));
});
test('the building stands level on its plinth and the foot of that follows the ground', () => {
  for (const low of ['front', 'back', 'left', 'right']) {
    const b = validateBuilding(house([slope({ low, fall: 30, over: 9 })], DOORS)) as Parameters<typeof slopeLift>[0] & { width: number; depth: number }, parts = buildGarage(wasm, b, PLATE), ground = slopeGround(b, 3)!;
    assert.ok(Math.abs(parts.find((p) => p.id === 'base')!.solid.boundingBox().min[2] - 39) < 1e-6);
    let touching = 0;
    for (const p of parts.filter((q) => q.id.startsWith('extra-1-'))) {
      const m = p.solid.getMesh(), n = m.numProp;
      for (let i = 0; i < m.numVert; i++) {
        const [x, y, z] = [m.vertProperties[i * n], m.vertProperties[i * n + 1], m.vertProperties[i * n + 2]], over = z - ground(x, y);
        // Under the high side a step may stand up to its foot in the slope beyond the plinth.
        assert.ok(over > -0.45, p.name + ' goes ' + -over + ' into the ground');
        if (Math.abs(over) < 0.02) touching++;
      }
    }
    assert.ok(touching > 20, 'it stands on it');
    for (const p of parts) p.solid.delete();
  }
});
test('what once went wrong with slopes', () => {
  // The ground of the planner bends in small steps: at the edge of the slope it stood up into the front of the plinth.
  const b = validateBuilding(house([slope({ fall: 24 })])) as unknown as Parameters<typeof slopeGround>[0], ground = slopeGround(b, 3)!;
  assert.equal(ground(65, 0), 0);
  assert.equal(ground(65, 6), 0);
  // A side with nothing of the wall over its plinth had other colours than the rest.
  const parts = buildGarage(wasm, house([slope()], { wallTexture: 'stone' }), PLATE) as KitPart[], sides = parts.filter((p) => /^extra-1-(front|back|left|right)$/.test(p.id));
  assert.deepEqual(sides.map((p) => { const j = jointMarks(p.solid.getMesh() as never)!; return [j.kind, j.patches]; }), Array.from({ length: 4 }, () => ['stone', ['stone']]));
  for (const p of parts) p.solid.delete();
  assert.ok(ground(65, 20) > 1 && Math.abs(ground(65, 113) - 24) < 1e-9);
});
test('a slope that cannot be is refused with a value that works', () => {
  const flat = house([], DOORS);
  let say = why({ ...flat, extras: [slope({ fall: 110 })] });
  assert.equal(why({ ...flat, openings: [], extras: [slope({ fall: number(say, /at most ([\d.]+) mm/) })] }), '');
  const big = { openings: [door('front', 120)], width: 240, depth: 240, roof: 'flat' };
  say = why(house([slope({ fall: 118, over: 40 })], big));
  assert.match(say, /too far to print/);
  assert.equal(why(house([slope({ fall: number(say, /fall at most ([\d.]+) mm/), over: 40 })], big)), '');
  assert.match(why(house([slope()], { openings: [door('front', 65, { step: true })] })), /Step at the door/);
  assert.match(why(house([slope()], { door: 'roller' })), /Let the back be the low side/);
  assert.equal(why(house([slope({ low: 'back' })], { door: 'roller' })), '');
  assert.match(why(house([slope(), way()])), /Take the passage or the slope off/);
  assert.match(why(house([slope(), slope()])), /one Sloping ground off/);
  assert.match(why(house([slope()], { standType: 'legs', standHeight: 60 })), /stand/);
  assert.match(why(house([slope(), { type: 'porch', wall: 'front', at: 65 }])), /Porch stands on the ground/);
});
test('fields that do nothing are hidden, and both change size with the scale', () => {
  const [p, s] = (validateBuilding(house([way({ edge: 'none' })])) as unknown as { extras: never[] }).extras.concat((validateBuilding(house([slope({ shape: 'level' })])) as unknown as { extras: never[] }).extras);
  // Without the track through it, there is nothing to lift off either.
  assert.deepEqual(idleFields(p), ['edgeWide', 'seat', 'seatPlay', 'grip']);
  assert.deepEqual(idleFields(s), ['steps']);
  const half = scaleBuilding(validateBuilding(house([slope({ fall: 24, steps: '5' })])) as never, 64) as { extras: { fall: number; steps: string }[] };
  assert.deepEqual([half.extras[0].fall, half.extras[0].steps], [12, '5']);
});

const entry = (building: object, pose = { x: 0, y: 0, a: 0 }) => layoutBuilding({ name: 'x', building }, pose, 'b-1');
/** A road of 80 mm along a line through the origin, in two pieces. */
const road = (turn: number, wide = 80) => [-300, 0].map((from) => [[from, -wide / 2], [from + 300, -wide / 2], [from + 300, wide / 2], [from, wide / 2]].map(([x, y]): Vec2 => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]));
test('on the Track Planner the track runs through a passage', () => {
  const b = house([way({ track: 'yes', width: 100, height: 64, top: 'square' })], { width: 170, at: 85 , extras: [way({ at: 85, track: 'yes', width: 100, height: 64, top: 'square' })] });
  delete (b as { at?: number }).at;
  const e = entry(b);
  assert.equal(baseParts(e).length, 2);
  for (const turn of [0.1, Math.PI / 2 + 0.2, 2]) {
    // Dropped askew and beside the middle, it turns along the road and sets itself over it.
    const loops = road(turn), off = { ...e, pose: { x: 6, y: -9, a: turn - Math.PI / 2 + 0.25 } }, pose = snapPose(off, loops)!;
    assert.ok(pose && overlap({ ...e, pose }, loops) < 0.5);
    assert.ok(Math.abs(Math.sin(pose.a - turn + Math.PI / 2)) < 1e-6, 'along the road');
    assert.ok(Math.abs(pose.x * -Math.sin(turn) + pose.y * Math.cos(turn)) < 0.01, 'the road in the middle');
  }
  const head = headroomOver({ ...e, pose: { x: 0, y: 0, a: -Math.PI / 2 } }, [{ polys: road(0) }] as never, () => 8)!;
  assert.ok(Math.abs(head.room - (10 + 64 - 8)) < 0.01, 'the room over the road: ' + head.room);
  // Far from any track it stays where it was put.
  assert.equal(snapPose({ ...e, pose: { x: 0, y: 900, a: 0 } }, road(0)), null);
});
test('the ground of the Track Planner rises under a building on a slope just as it asks', () => {
  for (const [low, a, aroundBuildings] of [['front', 0, false], ['left', 0.5, true]] as const) {
    const e = entry(house([slope({ low, fall: 24, over: 10 })], DOORS), { x: 0, y: 0, a });
    const g = checkGround({ ...GROUND_DEFAULTS, id: 'g-1', name: 'Hill', kind: 'area', points: [[-190, -190], [190, -190], [190, 190], [-190, 190]], height: 12, levelWithRoad: false, texture: 'plain', numbers: false, plugs: 'none', aroundBuildings });
    const site = groundSite([], [e]), plan = planGround(wasm, g, site, null) as unknown as GroundPlan, lift = liftOf(e, [g], new Map([[g.id, plan]]));
    assert.equal(lift, 12, 'it stands on the ground');
    const pieces = buildGround(wasm, g, site, null) as unknown as { solid: import('../src/types.ts').Manifold }[], parts = buildGarage(wasm, e.building, null as never) as KitPart[];
    const put = (s: KitPart['solid'], by: number) => s.translate([-65, -55, lift + by]).rotate([0, 0, (a * 180) / Math.PI]);
    let sunk = 0, under = 0;
    for (const p of parts) {
      const here = put(p.solid, 0.05), lower = put(p.solid, -0.6);
      for (const q of pieces) { const hit = here.intersect(q.solid), foot = lower.intersect(q.solid); sunk += hit.volume(); under += foot.volume(); hit.delete(); foot.delete(); }
      here.delete(); lower.delete();
    }
    assert.ok(sunk < 12, low + ': the building goes ' + sunk.toFixed(1) + ' mm³ into the ground');
    // The whole foot of the plinth, 4 mm wide all round, rests on it.
    assert.ok(under > 0.4 * 4 * 2 * (130 + 110), low + ': it rests on the ground: ' + under.toFixed(0));
    const level = pieces.reduce((z, q) => Math.max(z, q.solid.boundingBox().max[2]), 0);
    assert.ok(Math.abs(level - 36) < 0.05, 'as high as asked: ' + level);
    for (const p of [...parts, ...pieces]) p.solid.delete();
  }
  // Without such a building nothing about the ground's surroundings changes.
  assert.deepEqual(Object.keys(groundSite([], [entry(house([]))])).sort(), ['buildings', 'highs', 'lows', 'supports', 'tops', 'track']);
});
test('the standard buildings that show them print at every scale', () => {
  const town = PRESET_GROUPS.find(([name]) => name === 'Town buildings')![1] as readonly string[];
  for (const p of PASSAGE_PRESETS) {
    assert.ok(town.includes(p.id) && PASSAGE_IDS.includes(p.id) && PASSAGE_COLOURS[p.id] && p.note);
    // The beams of the half-timbered wall texture come out thin in the picture of any building that has it: not looked at here.
    for (const s of SCALES) kit(atScale(p.building, s), p.id + ' 1:' + s, undefined, p.id === 'coaching-inn' ? /^(?!(front|back|left|right)2)/ : /./);
  }
});
