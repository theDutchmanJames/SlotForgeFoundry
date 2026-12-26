// Corner towers, clock towers, roof lanterns and glass roofs on a box building:
// every part one body that prints without supports and runs into nothing, at
// every scale; what cannot be is refused with a value that does.
import assert from 'node:assert/strict';
import test from 'node:test';
import { TOWER_COLOURS, TOWER_IDS, TOWER_PRESETS } from '../src/building-presets-towers.ts';
import { PRESET_GROUPS } from '../src/building-presets.ts';
import { validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { idleFields } from '../src/geometry/extras.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';
import { overAir } from './print-checks.ts';

const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 }, OUT = { overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4 };
const HOUSE = { door: 'none', width: 170, depth: 130, height: 90, ...FLAT, roof: 'flat', wallTexture: 'plain', openings: [] };
const GABLE = { roof: 'gable', ridge: 'width', pitch: 36, roofTexture: 'slates', ridgeTiles: true, ...OUT };
const on = (type: string, more: object = {}, house: object = {}) => ({ ...HOUSE, ...house, extras: [{ type, ...more }] });
const EXTRA = /^extra/;
const ids = (parts: KitPart[]) => parts.map((p) => p.id.replace(/^extra-\d+-/, ''));
const everyScale = (b: object, label: string, look: (parts: KitPart[]) => void = () => {}) => { for (const s of SCALES) sound(atScale(b, s), label + ' 1:' + s, EXTRA, look); };
/** A smooth one bridges only the flat tops of its windows and arches. */
const little = (parts: KitPart[]) => { for (const p of parts) assert.ok(overAir(p) < 620, p.name + ' prints ' + overAir(p).toFixed(0) + ' mm² over air'); };

test('corner towers of every shape from the ground up, at every scale', () => {
  everyScale(on('cornertower'), 'round', (parts) => { assert.deepEqual(ids(parts), ['walls-1', 'walls-2', 'roof']); little(parts); assert.ok(Math.abs(parts[0].solid.boundingBox().min[2]) < 1e-6, 'it stands on the table'); });
  everyScale(on('cornertower', { shape: 'square', corner: 'backright', cornice: 'arches', roof: 'flat', windows: 'slit' }), 'square', little);
  everyScale(on('cornertower', { shape: 'eight', corner: 'backleft', roof: 'bell', cover: 'seams', finial: 'spike', windows: 'pointed' }, { ...GABLE, roof: 'hip', width: 130 }), 'eight', little);
});
test('turrets on each foot, at every scale', () => {
  for (const [foot, shape, roof, cover] of [['cone', 'round', 'dome', 'slates'], ['steps', 'square', 'cone', 'plain'], ['bowl', 'eight', 'bell', 'slates']])
    everyScale(on('cornertower', { foot, shape, roof, cover, start: 52, rows: '1', height: 160, finial: 'vane', corner: 'frontright' }, { overhangFront: 3, overhangRight: 3 }), foot, (parts) => { assert.deepEqual(ids(parts), ['foot', 'walls-1', 'walls-2', 'roof', 'vane']); little(parts); });
});
test('a tower that stays under the eaves', () => {
  sound(on('cornertower', { height: 60, rows: '1', roof: 'flat', windowHeight: 18, width: 36 }), 'low', EXTRA, (parts) => assert.deepEqual(ids(parts), ['walls', 'roof']));
});
test('clock towers on a flat roof, over a ridge and against a wall, at every scale', () => {
  everyScale(on('clocktower', { belfry: 'open' }), 'flat', (parts) => { assert.deepEqual(ids(parts), ['walls', 'belfry', 'roof', 'clock-1', 'clock-2', 'clock-3', 'clock-4']); little(parts); });
  everyScale(on('clocktower', { x: 85, y: 65, shape: 'eight', clocks: '2', clockWidth: 14, belfry: 'bell', roof: 'dome', windows: 'none' }, GABLE), 'ridge', (parts) => { assert.equal(ids(parts)[0], 'foot'); little(parts); });
  everyScale(on('clocktower', { wall: 'front', at: 85, width: 48, clocks: '1', marks: 'numerals', roof: 'flat', cornice: 'arches', height: 180 }, GABLE), 'wall', little);
  everyScale(on('clocktower', { wall: 'right', at: 60, shape: 'round', out: 'most', clocks: '1', height: 200 }), 'round against a wall', little);
});
test('of brick, worn, and of a stone of its own', () => {
  sound(on('cornertower', {}, { wallTexture: 'brick', wear: 30 }), 'brick', EXTRA);
  sound(on('clocktower', { walls: 'ashlar', shape: 'square' }, { wallTexture: 'brick' }), 'ashlar', EXTRA);
});
test('roof lanterns with every roof, on a flat roof, a ridge and a slope, at every scale', () => {
  for (const roof of ['hip', 'gable', 'glass', 'flat']) everyScale(on('lantern', { roof, x: 85, y: 65 }, roof === 'hip' ? {} : GABLE), roof, little);
  sound(on('lantern', { x: 60, y: 34, length: 40, width: 18, height: 10, panes: '4' }, GABLE), 'on a slope', EXTRA);
  sound(on('lantern', { x: 85, y: 65, along: 'depth', length: 60, width: 24, panes: '5' }), 'the other way', EXTRA);
});
test('glass roofs in a flat roof, one slope and both, at every scale', () => {
  for (const s of SCALES) sound(atScale({ ...HOUSE, extras: [{ type: 'glassroof', x: 85, y: 65 }, { type: 'unit', kind: 'cooler', x: 24, y: 24 }] }, s), 'flat 1:' + s, EXTRA, (parts) => assert.deepEqual(ids(parts), ['glass', 'unit']));
  everyScale(on('glassroof', { x: 85, y: 32, sides: 'both', width: 100, panes: '9' }, GABLE), 'both', (parts) => assert.deepEqual(ids(parts), ['glass-1', 'glass-2']));
  // Turned: the slopes run left and right.
  sound(on('glassroof', { x: 45, y: 65, sides: 'both', width: 24, depth: 70 }, { ...GABLE, ridge: 'depth' }), 'left and right', EXTRA);
  // Longer than the plate it is cut in a bar.
  sound(on('glassroof', { x: 150, y: 34, width: 230, depth: 30, panes: '18' }, { ...GABLE, width: 300 }), 'long', EXTRA, (parts) => assert.equal(parts.length, 2));
});
test('the opening in the roof is as large as the glass, and the building is cut round a tower', () => {
  const volume = (b: object) => { let v = 0; sound(b, 'roof', /^(roof|extra)/, (parts) => { v = parts.filter((p) => /^roof/.test(p.id)).reduce((n, p) => n + p.solid.volume(), 0); }); return v; };
  const bare = volume({ ...on('unit', { kind: 'cooler', x: 30, y: 30 }) });
  assert.ok(volume(on('glassroof', { x: 85, y: 65 })) < bare - 3000);
  assert.ok(volume(on('cornertower')) < bare - 500);
});
test('what once went wrong', () => {
  const HIP = { roof: 'hip', pitch: 35, roofTexture: 'tile', ridgeTiles: true, ...OUT };
  // The highest point under them lay between the places looked at, and the edges of the hip tiles stayed in the foot.
  sound(on('lantern', { x: 75, y: 61, length: 78, panes: '6' }, HIP), 'lantern over hip tiles', EXTRA);
  sound(on('clocktower', { x: 92, y: 50, width: 48, windows: 'none', clocks: '1' }, HIP), 'tower over hip tiles', EXTRA);
  // Under the eaves the tip is against the wall: no vane there that would stick into it, and no thin edge.
  for (const out of ['quarter', 'half']) sound(on('cornertower', { height: 60, windows: 'none', out, roofHeight: 24, finial: 'vane' }), 'under the eaves, ' + out, EXTRA, (parts) => assert.deepEqual(ids(parts), ['walls', 'roof']));
  // A band or arches of a tower against a wall never reach into a roof that climbs beside it.
  sound(on('clocktower', { wall: 'left', at: 60, width: 46, out: 'most', height: 200, cornice: 'arches', clocks: '1', windows: 'none' }, { roof: 'slope', pitch: 37, ridge: 'width' }), 'beside a climbing roof', EXTRA);
  // The arches of a cornice hold on to the wall at the corners.
  sound(on('clocktower', { cornice: 'arches', width: 50, rise: 90, clocks: '1' }, { wallTexture: 'oldbrick' }), 'arches', EXTRA);
});
test('two add-ons of one kind have names of their own', () => {
  sound({ ...HOUSE, extras: [{ type: 'cornertower', width: 40 }, { type: 'cornertower', width: 40, corner: 'backright' }, { type: 'lantern', x: 85, y: 65 }] }, 'two towers', EXTRA);
});

const why = (b: object) => { try { validateBuilding(b); return ''; } catch (e) { return (e as Error).message; } };
/** It is refused, and what the message says to do instead works. */
const refused = (b: { extras: object[] }, reason: RegExp, field?: string) => {
  const said = why(b), m = reason.exec(said);
  assert.ok(m, 'refused with ' + reason + ', not: ' + (said || 'nothing'));
  if (field) assert.equal(why({ ...b, extras: [{ ...b.extras[0], [field]: Number(m[1]) }] }), '', field + ' ' + m[1] + ' works');
};
test('what cannot be is refused, and the value the message names works', () => {
  const window = { openings: [{ type: 'window', wall: 'front', at: 90, width: 30, height: 40, sill: 20 }] };
  refused(on('cornertower', { height: 100 }), /runs into the roof: end its walls at ([\d.]+) mm or higher/, 'height');
  refused(on('cornertower', { foot: 'cone', start: 20 }), /no room for its foot over the base: let it begin at ([\d.]+) mm/, 'start');
  refused(on('cornertower', { foot: 'cone', rows: '1', start: 99 }), /begins on the wall, under the roof: at ([\d.]+) mm at most/, 'start');
  refused(on('cornertower', { rows: '4' }), /room for \d rows of these windows: take fewer, or make its walls at least ([\d.]+) mm high/, 'height');
  refused(on('cornertower', { width: 100 }, { openings: [{ ...window.openings[0], at: 60 }] }), /stands across a window or a door in the front wall: make it at most ([\d.]+) mm wide/, 'width');
  refused(on('cornertower', { clocks: '4', clockWidth: 48, rows: '1', height: 200 }), /too narrow for its clocks: make them at most ([\d.]+) mm wide/, 'clockWidth');
  refused(on('cornertower', { windowWidth: 38 }), /too narrow for its windows: make them at most ([\d.]+) mm wide/);
  refused(on('cornertower', { windowWidth: 22, count: '1', windowHeight: 10 }), /, window height: at least ([\d.]+) mm for this width/);
  refused(on('clocktower', { x: 10 }), /over the edge of the roof: its middle at ([\d.]+) to/, 'x');
  refused(on('clocktower', { wall: 'front', at: 90, height: 190, rows: '2', clocks: '1' }, window), /across a window or a door: put its middle at ([\d.]+) mm/, 'at');
  refused(on('clocktower', { wall: 'front', at: 8, height: 190, clocks: '1' }), /past the end of the wall: put its middle at ([\d.]+) to/, 'at');
  refused(on('clocktower', { rise: 30, windows: 'none' }), /no room for its clocks: make its walls at least ([\d.]+) mm high above the roof/, 'rise');
  refused(on('clocktower', { wall: 'front', at: 85, height: 150, windows: 'none' }, GABLE), /clock face behind the roof or the wall: make its walls at least ([\d.]+) mm high/, 'height');
  refused(on('clocktower', {}, { roof: 'vault' }), /choose another roof/);
  refused(on('cornertower', {}, { standType: 'legs', standHeight: 40 }), /stands on the table: not beside a building on a stand/);
  refused(on('cornertower', {}, { ...GABLE, gutters: true, downpipes: 'left' }), /where a downpipe comes down/);
  refused(on('clocktower', { wall: 'front', at: 85, height: 190, clocks: '1' }, { ...GABLE, gutters: true }), /cut the gutter over the front wall in two/);
  refused(on('cornertower', {}, { leaveOut: ['roof'] }), /needs the roof/);
  refused(on('lantern', { x: 20 }), /over the edge of the roof: its middle at ([\d.]+) to/, 'x');
  refused(on('lantern', { width: 90, x: 85, y: 65 }), /wider than it is long: make it at most ([\d.]+) mm wide/, 'width');
  refused(on('lantern', { panes: '20', length: 40, x: 85, y: 65, width: 20 }), /no room for so many panes: at most \d+/);
  refused(on('lantern', { panes: '2', x: 85, y: 65 }), /panes too wide for their height: take at least \d+/);
  refused(on('glassroof', { x: 85, y: 65 }, GABLE), /over a ridge, a hip or an edge of the slope/);
  refused(on('glassroof', { x: 85, y: 34, sides: 'both' }), /slopes both ways.*choose one slope/);
  refused(on('lantern', { x: 85, y: 30 }, { roof: 'mansard', pitch: 40, ridge: 'width' }), /over the steep part of the roof/);
  refused(on('glassroof', { x: 20, y: 65 }), /its middle ([\d.]+) to/, 'x');
  refused(on('glassroof', { x: 85, y: 65, panes: '30', width: 40 }), /no room for so many panes: at most \d+ side by side/);
});
test('two things in one place are refused', () => {
  const two = (a: object, b: object, house: object = {}) => why({ ...HOUSE, ...house, extras: [a, b] });
  assert.match(two({ type: 'clocktower', x: 85, y: 65 }, { type: 'lantern', x: 85, y: 65 }), /runs into .* on the roof/);
  assert.match(two({ type: 'glassroof', x: 85, y: 65 }, { type: 'unit', kind: 'cooler', x: 85, y: 65 }), /runs into .* on the roof/);
  assert.match(two({ type: 'cornertower' }, { type: 'porch', wall: 'front', at: 34, width: 44 }), /runs into/);
  assert.match(two({ type: 'lantern', x: 85, y: 65 }, { type: 'unit', kind: 'cooler', x: 20, y: 20 }), /^$/);
  assert.match(why(on('lantern', { x: 85, y: 65 }, { chimney: { x: 85, y: 65, width: 20, depth: 20, height: 20 } })), /runs into .*chimney.* on the roof/i);
  assert.match(why(on('glassroof', { x: 85, y: 65 }, { rooflights: [{ x: 85, y: 65, width: 30, depth: 30 }] })), /runs into .* on the roof/);
});
test('settings that do nothing as the others stand are hidden', () => {
  assert.ok(idleFields({ type: 'cornertower', foot: 'ground', roof: 'flat', clocks: '0', windows: 'none' } as never).join().includes('start'));
  const idle = idleFields({ type: 'clocktower', wall: 'roof', belfry: 'none', roof: 'cone', clocks: '4', windows: 'round' } as never);
  assert.deepEqual([...idle].sort(), ['at', 'belfryHeight', 'height', 'out']);
});
test('settings are kept, and a saved building opens as it was', () => {
  for (const type of ['cornertower', 'clocktower', 'lantern', 'glassroof']) { const b = validateBuilding(on(type, type === 'cornertower' ? {} : { x: 85, y: 65 })); assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b); }
  // Counts and the time stay as they are at another scale.
  const e = (scaleBuilding(validateBuilding(on('clocktower', { hour: '4', minute: '25' })), 64) as { extras: Record<string, unknown>[] }).extras[0];
  assert.deepEqual([e.hour, e.minute, e.rows, e.clocks, e.width], ['4', '25', '1', '4', 21]);
});
test('the standard buildings with towers and glass, at the ends of the scales', () => {
  const town = PRESET_GROUPS.find(([title]) => title === 'Town buildings')![1] as string[];
  for (const p of TOWER_PRESETS) {
    assert.ok(town.includes(p.id) && TOWER_COLOURS[p.id] && TOWER_IDS.includes(p.id) && p.note.length > 40, p.id);
// The largest and the smallest scale; a hip roof is too wide for the plate at 1:24, there the usual one.
    for (const s of [24, 64] as const) { const large = atScale(p.building, s), b = /cut to fit the plate/.test(why(large)) ? p.building : large; sound(b, p.id + ' 1:' + s, EXTRA); }
  }
});
