// Scaffolding, timber props and a building still going up: every part one body
// that prints without supports and runs into nothing, at every scale; what
// cannot be is refused with a value that does; a finished building stays as it was.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SITE_COLOURS, SITE_IDS, SITE_PRESETS } from '../src/building-presets-site.ts';
import { BUILDING_PRESETS, PRESET_GROUPS } from '../src/building-presets.ts';
import { glazingSheets } from '../src/building-glazing.ts';
import { resizeWalls } from '../src/building-resize.ts';
import { startSite } from '../src/building-site-form.ts';
import { buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { idleFields } from '../src/geometry/extras.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const window = (wall: string, at: number, more: object = {}) => ({ wall, type: 'window', at, width: 24, height: 30, sill: 18, ...more });
const HOUSE = { door: 'none', width: 130, depth: 90, height: 66, wallTexture: 'brick', roof: 'gable', ridge: 'width', pitch: 36, openings: [window('front', 40), { wall: 'front', type: 'door', at: 95, width: 24, height: 50 }], upper: [{ height: 60, wallTexture: 'brick', openings: [window('front', 40, { frame: true }), window('front', 95, { sash: 'sash' })] }] };
const LOW = { ...HOUSE, upper: [] };
const scaffold = (more: object = {}, house: object = HOUSE) => ({ ...house, extras: [{ type: 'scaffold', to: 130, ...more }] });
const why = (b: object) => { try { validateBuilding(b); return ''; } catch (e) { return (e as Error).message; } };
const EXTRA = /^extra/;
const everyScale = (b: object, label: string, only: RegExp, look: (parts: KitPart[]) => void = () => {}) => { for (const s of SCALES) sound(atScale(b, s), label + ' 1:' + s, only, look); };
// any: a building's settings, changed freely.
type Any = any;

test('scaffolding prints flat in one body each, at every scale', () => {
  everyScale(scaffold(), 'plain', EXTRA, (parts) => { const names = parts.map((p) => p.name).join(); for (const n of ['front frame', 'back frame', 'left end', 'right end', 'ladder 1', 'ladder 2', 'deck 1', 'deck 2']) assert.ok(names.includes(n), n); });
  everyScale(scaffold({ corner: 'right', next: 70, sheet: 'net', foot: 'striped' }), 'round the right corner', EXTRA, (parts) => assert.ok(parts.some((p) => /round the corner/.test(p.name))));
  everyScale(scaffold({ corner: 'left', next: 80, ladder: 'right', levels: '3', rise: 46, sheet: 'sheet', sheetOn: 'left', braces: 'cross', made: 'timber', deck: 'metal' }), 'round the left corner', EXTRA);
});
test('it stands on the table, clear of the base and the wall', () => {
  sound(scaffold({ gap: 12 }), 'clear', EXTRA, (parts) => {
    assert.ok(Math.abs(Math.min(...parts.map((p) => p.solid.boundingBox().min[2]))) < 0.01);
    assert.ok(Math.max(...parts.map((p) => p.solid.boundingBox().max[1])) < -11.9);
  });
});
test('each setting of the scaffolding does something, and one that does not is hidden', () => {
  const as = (more: object) => measures(atScale(scaffold(more, LOW), 32), EXTRA), base = { levels: '1', rise: 50, gap: 12, sheet: 'net' }, was = as(base);
  for (const more of [{ to: 100 }, { from: 12 }, { levels: '2', rise: 28 }, { rise: 44 }, { depth: 30 }, { gap: 16 }, { spacing: 30 }, { made: 'timber' }, { deck: 'metal' }, { rails: 'none' }, { braces: 'none' }, { braces: 'ends' }, { ladder: 'right' }, { ladder: 'none' }, { foot: 'plain' }, { sheet: 'none' }, { sheet: 'sheet' }, { sheetOn: 'left' }, { corner: 'right' }])
    assert.notEqual(as({ ...base, ...more }), was, JSON.stringify(more));
  const idle = (more: object) => idleFields((validateBuilding(scaffold(more)) as Any).extras[0]);
  assert.deepEqual(idle({}), ['next', 'sheetOn', 'sheetPaint']);
  assert.deepEqual(idle({ corner: 'left', sheet: 'net' }), ['from']);
  assert.deepEqual(idle({ corner: 'right', sheet: 'net' }), ['to']);
});
test('what is on the wall behind it is kept clear of, and the distance it names works', () => {
  const T: [string, object, object?][] = [
    ['the base', { gap: 3 }],
    ['shutters', { gap: 6 }, { openings: [window('front', 40, { shutters: true, shut: false })] }],
    ['a window box', { gap: 6 }, { openings: [window('front', 40, { boxed: true })] }],
    ['an awning', { gap: 6 }, { openings: [window('front', 40, { awning: 16 })] }],
    ['a climbing plant', { gap: 5 }, { climbers: [{ wall: 'front', kind: 'ivy', root: 'left', at: 0, width: 60, height: 60, coverage: 90, number: 1 }] }],
    ['the roof', { gap: 6, levels: '3', rise: 46 }, { overhangFront: 9 }],
    ['a gutter round the corner', { gap: 6, corner: 'right', levels: '2', rise: 60 }, { ridge: 'depth', gutters: true, overhangLeft: 4, overhangRight: 4 }],
  ];
  let refused = 0;
  for (const [name, e, house] of T) {
    const b: Any = scaffold(e, { ...HOUSE, ...house }), no = why(b), gap = /at least ([\d.]+) mm away from the wall/.exec(no)?.[1];
    if (!no) { sound(b, name, /./); continue; }
    refused++;
    assert.ok(gap, name + ': ' + no);
    b.extras[0].gap = Number(gap);
    assert.equal(why(b), '', name + ' at ' + gap);
    sound(b, name, /./);
  }
  assert.ok(refused >= 4, refused + ' refused');
});
test('against patches, brick bands and a painted advert it stands as it is', () => {
  sound(scaffold({}, { ...LOW, patches: [{ wall: 'front', start: 0, end: 30, from: 0, to: 40, texture: 'plain' }], adverts: [{ wall: 'front', start: 55, end: 80, from: 12, to: 50, lines: ['TEA'], ground: 'cream', ink: 'fadedBlue', border: 'line', wear: 30, number: 2, cut: false }] }), 'patched', /./);
});
test('other add-ons on the same wall are refused, and those beside it are not', () => {
  const both = (e: object, more: object = {}) => why({ ...scaffold(more), extras: [{ type: 'scaffold', to: 130, ...more }, e] });
  assert.match(both({ type: 'porch', wall: 'front', at: 95 }), /runs into .*porch/i);
  assert.match(both({ type: 'cornertower', corner: 'frontleft', width: 40, height: 190 }), /runs into .*tower/i);
  assert.match(both({ type: 'scaffold', wall: 'front', from: 20, to: 90 }), /runs into/);
  assert.match(both({ type: 'shores', wall: 'front', count: '1', at: 60, height: 50 }), /runs into .*props/i);
  assert.equal(both({ type: 'cornertower', corner: 'backright', width: 40, height: 190 }), '');
  assert.equal(both({ type: 'shores', wall: 'back', count: '2', at: 60, height: 50 }), '');
  assert.equal(both({ type: 'scaffold', wall: 'back', from: 0, to: 130 }), '');
  assert.match(why({ ...scaffold(), openings: [{ wall: 'front', type: 'door', at: 95, width: 24, height: 50, step: true }], baseHeight: 10 }), /step of the front door: move one of them/);
});
test('values of its own that do not go together name one that does', () => {
  for (const e of [{ rise: 24, levels: '3', made: 'timber' }, { depth: 14 }]) { const no = why(atScale(scaffold(e), 64)); assert.match(no, /at least [\d.]+ mm (from deck to deck|wide)/, JSON.stringify(e)); }
  assert.match(why(scaffold({ from: 10, to: 40 })), /no room for its ladders: make it at least [\d.]+ mm long, or leave the ladders out/);
  assert.match(why(scaffold({ to: 180 })), /past the end of the wall: let it end at 130 mm/);
  assert.match(why(scaffold({ corner: 'right', next: 120 })), /at most 90 mm along it/);
});
test('timber props, one flat piece each, at every scale', () => {
  const b = { ...HOUSE, extras: [{ type: 'shores', wall: 'right', count: '2', at: 45, spacing: 40, height: 70, reach: 40 }] };
  everyScale(b, 'props', EXTRA, (parts) => assert.equal(parts.length, 2));
  sound({ ...b, extras: [{ ...b.extras[0], struts: '1', made: 'steel', count: '3', spacing: 25 }] }, 'steel', EXTRA, (parts) => assert.equal(parts.length, 3));
  const near = { ...b, extras: [{ ...b.extras[0], reach: 10 }] }, least = Number(/at least ([\d.]+) mm/.exec(why(near))![1]);
  assert.equal(why({ ...near, extras: [{ ...near.extras[0], reach: least }] }), '');
});
test('walls that stop short, with every edge, at every scale', () => {
  const u = { front: 26, back: 20, left: 24, right: 30 };
  everyScale({ ...LOW, openings: [], unfinished: u }, 'corners', /./);
  for (const edge of ['uneven', 'left', 'right', 'level']) sound({ ...LOW, openings: [], unfinished: { ...u, edge, uneven: 16, number: 4 } }, edge, /./);
  for (const wallTexture of ['plain', 'block', 'stone', 'planks', 'oldbrick']) sound({ ...LOW, wallTexture, openings: [], unfinished: { ...u, uneven: 12 } }, wallTexture, /./);
  // Only the top storey is cut, and it is lower for it.
  sound({ ...HOUSE, unfinished: { ...u, edge: 'level' } }, 'two storeys', /./, (parts) => {
    const top = (id: string) => parts.find((p) => p.id === id)!.solid.boundingBox().max[2];
    assert.ok(top('right2') < top('back2') - 5, top('right2') + ' under ' + top('back2'));
    assert.ok(!parts.some((p) => /^roof|frame|sash/.test(p.id) && !/^floor/.test(p.id)), 'no roof and no windows');
  });
});
test('stones cut near the end of a wall leave no sliver', () => {
  // What stood there by itself at the mitre was a wedge too thin to print.
  for (const s of [24, 32] as const) sound(atScale({ ...LOW, wallTexture: 'stone', width: 130, rooms: { along: 'width', sizes: [60, 70] }, openings: [], unfinished: { front: 30, back: 20, left: 5, right: 25, edge: 'level' } }, s), 'stone ' + s, /./);
});
test('a wall cut to fit the plate loses the pieces that are all above its edge', () => {
  // The gable of a long wall is a piece of its own, and was refused as a wall in pieces.
  for (const b of [{ width: 260, wallTexture: 'block' }, { width: 300 }]) {
    const ids = measures({ ...LOW, ...b, openings: [], ridge: 'depth', unfinished: { front: 24, back: 30, left: 20, right: 28, number: 5 } }, /^front/).split(',').map((q) => q.split(':')[0]).filter((q) => q.startsWith('front'));
    assert.deepEqual(ids, ['front-1', 'front-2']);
  }
});
test('bare timbers, all of the roof or a share of it', () => {
  for (const [roof, more] of [['gable', {}], ['hip', { bare: 50, bareFrom: 'left' }], ['flat', {}]] as const) everyScale({ ...LOW, roof, roofTexture: 'pantiles', unfinished: { roof: 'bare', ...more } }, roof, /./);
});
test('an unfinished wall stays over what is in it, and says how low it can go', () => {
  const b: Any = { ...LOW, unfinished: { front: 40 } }, no = why(b), most = /at most ([\d.]+) mm under the eaves/.exec(no)?.[1];
  assert.match(no, /stops under the top of the front door/i);
  if (most) assert.equal(why({ ...b, unfinished: { front: Number(most), uneven: 0 } }), '');
  assert.match(why({ ...LOW, unfinished: { front: 10, roof: 'bare' } }), /choose no roof yet/);
  assert.match(why({ ...(BUILDING_PRESETS.find((p) => (p.building as Any).container === 'right')!.building as object), unfinished: {} }), /choose no container/);
  assert.match(why({ ...LOW, unfinished: { floors: 2 } }), /unknown setting/);
});
test('what is finished is kept for later: empty windows and doors now, all of it back when it is switched off', () => {
  const whole = { ...HOUSE, chimney: { x: 30, y: 30, width: 12, depth: 12, height: 20 }, gutters: true };
  const b = validateBuilding({ ...whole, unfinished: {} }) as Any;
  assert.ok(b.chimney && b.gutters && b.upper[0].openings[0].frame);
  const ids = buildingLayout(b).parts.map((p: { id: string }) => p.id);
  assert.ok(!ids.some((id: string) => /chimney|gutter|sash|^frame/.test(id)), ids.join());
  assert.equal(glazingSheets(b).length, 0, 'no glass to cut yet');
  assert.ok(glazingSheets(validateBuilding(whole)).length > 0);
  assert.equal(measures({ ...b, unfinished: null }), measures(whole));
  // A door that will have planks is a hole for now.
  const door = (unfinished: object | null) => { let v = 0; sound({ ...LOW, openings: [{ wall: 'front', type: 'door', at: 95, width: 24, height: 50, leaf: 'planks' }], unfinished }, 'door', /^(front|back)$/, (p) => { v = p.find((q) => q.id === 'front')!.solid.volume(); }); return v; };
  assert.ok(door({ roof: 'whole' }) < door(null) - 500);
});
test('settings are kept, scaled and carried over when the building is stretched', () => {
  const b = validateBuilding({ ...scaffold({ corner: 'right', next: 45 }), unfinished: { front: 6, number: 7 } }) as Any;
  assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b);
  assert.equal((validateBuilding(HOUSE) as Any).unfinished, null);
  const half = scaleBuilding(b, 64) as Any;
  assert.deepEqual([half.unfinished.front, half.unfinished.number, half.unfinished.bare, half.extras[0].next, half.extras[0].levels], [3, 7, 100, 22.5, '2']);
  const wide = resizeWalls(b, 195, 90) as Any;
  assert.deepEqual(wide.dropped, []);
  assert.equal(wide.building.extras[0].next, 45);
  assert.equal((resizeWalls(validateBuilding(scaffold()) as Any, 195, 90) as Any).building.extras[0].to, 195);
  // A shallow front keeps the scaffolding before it, without its corner.
  const front = lowRelief(b as Any) as Any;
  assert.equal(front.building.extras[0].corner, 'none');
});
test('the switch begins with walls as low as they can be', () => {
  for (const s of SCALES) {
    const u = (startSite(validateBuilding(atScale(HOUSE, s))) as Any).unfinished;
    assert.ok(u.left > 0 && u.right > 0 && u.back > 0, s + ': ' + JSON.stringify(u));
    assert.equal(why({ ...atScale(HOUSE, s), unfinished: u }), '');
  }
});
test('the standard buildings, at the ends of the scales', () => {
  const town = PRESET_GROUPS.find(([title]) => title === 'Town buildings')![1] as string[];
  for (const p of SITE_PRESETS) {
    assert.ok(town.includes(p.id) && SITE_COLOURS[p.id] && SITE_IDS.includes(p.id) && p.note.length > 40, p.id);
    sound(atScale(p.building, 64), p.id + ' 1:64', /./);
    sound(atScale(p.building, 24), p.id + ' 1:24', EXTRA);
  }
});
