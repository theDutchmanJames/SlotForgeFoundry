// Open frames show as what they are made of: steel or timber, not as trim.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { BUILDING_PRESETS, presetColours } from '../src/building-presets.ts';
import { FRAME_MATERIALS, buildingPaint, checkColours, paintList, partColours } from '../src/building-colours.ts';
import { buildGarage } from '../src/geometry/building.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';

const wasm = await Module();
wasm.setup();
const partsOf = (id: string) => {
  const parts = buildGarage(wasm, BUILDING_PRESETS.find((p) => p.id === id)!.building);
  const out = parts.map((p) => ({ id: p.id, role: p.role, joints: jointMarks(p.solid.getMesh()) }));
  parts.forEach((p) => p.solid.delete());
  return out;
};

test('open frames are steel or timber in the colours their building starts in', () => {
  const cases: [string, string, RegExp][] = [
    ['gantry-lattice', 'steel', /^(foot|leg|beam)-/],
    ['gantry-timber', 'timber', /^(foot|leg|beam)-/],
    ['tyre-bridge', 'steel', /^(canopy|wall)-/],
    ['stand-raised', 'steel', /^(frame|stair|rail)-/],
    ['camera-tower', 'steel', /^(tower-(front|back|left|right)|roofrail-|access$)/],
    ['finish-bridge', 'steel', /^(leg-|access$)/],
    ['press-tower', 'steel', /^(column$|railing|roofrail-|access$)/],
    ['platform', 'steel', /^(frame|rail|stair)-/],
    ['pit-building', 'steel', /^(rail|roofrail|roofback)-/],
    ['stairs-switchback', 'steel', /^(rail|flight)-/],
    ['rally-hunting-tower', 'timber', /^(frame-|ladder$)/],
  ];
  for (const [id, material, open] of cases) {
    const parts = partsOf(id),
      paint = buildingPaint(presetColours(id), parts);
    const frames = parts.filter((p) => open.test(p.id));
    assert.ok(frames.length, id);
    for (const p of frames) assert.equal(paint(p)!.face, FRAME_MATERIALS[material].face, id + ' ' + p.id);
    for (const p of parts) if (!open.test(p.id) && !/^side-|bench-/.test(p.id)) assert.notEqual(p.joints?.surface, 'frame', id + ' ' + p.id);
    assert.match(paintList(presetColours(id), parts).join('\n'), new RegExp('Frames and railings, ' + material));
  }
});

test('a solid parapet keeps the colour of the trim', () => {
  const parts = partsOf('corner-shop'),
    paint = buildingPaint(presetColours('corner-shop'), parts);
  const parapet = parts.filter((p) => p.id.startsWith('roofrail-'));
  assert.ok(parapet.length);
  for (const p of parapet) assert.equal(paint(p)!.face, presetColours('corner-shop').trim, p.id);
});

test('a colour of your own goes on the open frames; colours saved before them follow the material', () => {
  const parts = partsOf('gantry-lattice'),
    leg = parts.find((p) => p.id.startsWith('leg-'))!;
  const own = checkColours({ set: 'custom', walls: 1, band: null, roof: 2, trim: 3, doors: 4, base: 5, floor: null, frames: 0x123456 });
  assert.equal(buildingPaint(own, parts)(leg)!.face, 0x123456);
  assert.equal(partColours(own, parts).get(leg.id)!.surface, 'frames');
  const old = checkColours({ set: 'custom', walls: 1, band: null, roof: 2, trim: 3, doors: 4, base: 5, floor: null });
  assert.equal(old.frames, null);
  assert.equal(buildingPaint(old, parts)(leg)!.face, FRAME_MATERIALS.steel.face);
});
