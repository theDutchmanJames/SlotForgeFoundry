// Signs, notice boards, pictures, loudspeakers, lamps and roof signs, for any
// building: every choice, at four scales, where they can be fixed, and what is
// refused with what to change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ageBuilding } from '../src/building-age.ts';
import { surprise } from '../src/building-surprise.ts';
import { roomTries } from '../src/building-room-tries.ts';
import { validateBuilding } from '../src/geometry/building.ts';
import { EXTRA_FIELDS } from '../src/geometry/extras.ts';
import { RACING_GIANTS } from '../src/geometry/signs-giants.ts';
import { cutToDepth } from '../src/half-depth.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';

const NONE = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 }, FLAT = { roof: 'flat', ...NONE };
const house = (extras: object[], more: object = {}) => ({ width: 190, depth: 130, height: 76, baseHeight: 5, door: 'none', ...FLAT, openings: [], upper: [{ height: 78, openings: [] }], extras, ...more });
/** A square in a ring in a frame: three colours, one shape inside another. */
export const PICTURE = '800 600|brightBlue:0,0 800,0 800,600 0,600|white:60,60 740,60 740,540 60,540|brightRed:200,300 400,120 600,300 400,480;320,300 400,220 480,300 400,380|black:360,300 400,260 440,300 400,340';
const NOTICE = { type: 'noticeboard', wall: 'front', at: 60, foot: 60, width: 84, row: 11 }, SIGNS = { type: 'signs', wall: 'front', at: 95, foot: 60, count: 2, width: 84, height: 36, text1: 'RACE CONTROL', text2: 'PIT LANE' }, PIC = { type: 'picturesign', wall: 'front', at: 60, foot: 60, width: 70, height: 60, picture: PICTURE, text: 'CLUB' };
const HORNS = { type: 'speakers', wall: 'front', at: 95, foot: 110, count: 2, spacing: 60, size: 14 }, FRAME = { type: 'framesign', x: 95, y: 65, width: 130, height: 44, clear: 20, text: 'GRAND PRIX' }, CORNERS = { type: 'roofspeakers', size: 14, corners: 'all' };
const RAILS = { roofRailing: true, railingStyle: 'lattice', upper: [{ height: 78, balcony: 20, railing: true, openings: [] }] };
const own = /^extra-/;
const ALONE: [string, object, object][] = [['noticeboard', NOTICE, {}], ['signs', SIGNS, {}], ['picturesign', PIC, {}], ['speakers', HORNS, {}], ['framesign', FRAME, {}], ['roofspeakers', CORNERS, {}]];
/** A sign that is one part has another beside it: a check needs two. */
const with2 = (type: string, e: object) => (['noticeboard', 'picturesign'].includes(type) ? [e, { ...e, wall: 'back' }] : type === 'roofspeakers' ? [e, { ...SIGNS, wall: 'back' }] : [e]);
for (const [type, e, more] of ALONE) for (const f of (EXTRA_FIELDS as Record<string, readonly { key: string; label: string; choices?: readonly (readonly [string, string])[] }[]>)[type]) {
  if (!f.choices || f.key === 'wall' || f.key === 'place') continue;
  test(type + ', ' + f.label + ': every choice', () => f.choices!.map(([id]) => id).forEach((id, i) => {
    const s = SCALES[i % 4], more2 = f.key === 'behind' && id === 'other' ? { back: 'WELCOME' } : f.key === 'heads' ? { place: 'post', count: 1 } : f.key === 'letters' && id === ((e as { board?: string }).board ?? 'doors') ? { board: 'white' } : f.key === 'board' ? { second: id === 'black' ? 'white' : 'black' } : f.key === 'second' && id === 'yellow' ? { board: 'white' } : f.key === 'shape' && type === 'picturesign' && ['oval', 'diamond'].includes(id) ? { text: '' } : {};
    if (type !== 'noticeboard') delete (more2 as { second?: string }).second;
    if (type === 'framesign' && f.key === 'faces') Object.assign(more2, { width: 90, text: 'PITS' });
    if (type === 'framesign' && f.key === 'letters' && id === 'white') return;
    if (type === 'noticeboard' && f.key === 'letters' && id === 'yellow') Object.assign(more2, { board: 'white' });
    if (type === 'picturesign' && f.key === 'letters' && id === 'white') Object.assign(more2, { board: 'cream' });
    sound(atScale(house(with2(type, { ...e, [f.key]: id, ...more2 }), more), s), type + ' ' + f.key + ' ' + id + ' 1:' + s, own);
  }));
}
test('every add-on of signs at every scale', () => { for (const s of SCALES) for (const [type, e, more] of ALONE) sound(atScale(house(with2(type, e), more), s), type + ' 1:' + s, own); });
test('signs on railings and on the edges of canopies, at every scale', () => {
  for (const s of SCALES) {
    for (const wall of ['front', 'back', 'left', 'right']) sound(atScale(house([{ ...SIGNS, wall, place: 'rail', at: 65, width: 50, foot: 160 }], RAILS), s), 'roof railing ' + wall + ' 1:' + s, own);
    sound(atScale(house([{ ...SIGNS, place: 'rail', foot: 84 }], RAILS), s), 'balcony of a storey 1:' + s, own);
    sound(atScale(house([{ type: 'balcony', wall: 'front', storey: '2', at: 95, width: 90 }, { ...SIGNS, place: 'rail', count: 1, height: 20 }]), s), 'balcony 1:' + s, own);
    for (const [name, e] of Object.entries({
      porch: { type: 'porch', wall: 'front', roof: 'flat', at: 95, width: 100, height: 60 }, awning: { type: 'fabricawning', wall: 'front', at: 95, width: 120, high: 70, held: 'posts', reach: 40 }, walk: { type: 'coveredwalk', wall: 'front', at: 95, width: 150, high: 66, edge: 10 }, dock: { type: 'dock', wall: 'front', at: 95, length: 140, canopy: 'flat', text: '' }, slope: { type: 'dock', wall: 'front', at: 95, length: 140, canopy: 'slope', text: '' },
    })) sound(atScale(house([e, { ...SIGNS, place: 'edge', count: 1, width: 80 }, { ...PIC, wall: 'front', place: 'edge', at: 95, width: 60, height: 50, foot: 90, text: '' }].slice(0, 2)), s), name + ' 1:' + s, own);
  }
});
test('the giant shapes of racing', () => { for (const [i, [shape]] of RACING_GIANTS.entries()) for (const height of [24, 44, 90]) sound(atScale(house([{ type: 'giant', shape, height, x: 52, y: 65 }, { type: 'giant', shape, height, faces: 'back', x: 148, y: 65 }], { width: 200 }), SCALES[i % 4]), shape + ' ' + height, own); });

const SHED = { width: 104, depth: 90, height: 70, baseHeight: 5, door: 'none', ...FLAT, openings: [{ wall: 'front', type: 'door', at: 30, width: 26, height: 50 }, { wall: 'front', type: 'window', at: 74, width: 24, height: 24, sill: 26 }] };
const CASES: [string, object][] = [['a small shed', SHED], ['a house of two storeys', house([], { openings: [40, 150].map((at) => ({ wall: 'front', type: 'window', at, width: 30, height: 30, sill: 24 })) })], ['a brick hall with railings', house([], { ...RAILS, wallTexture: 'brick' })], ['a roof with a slope', { width: 150, depth: 110, height: 70, door: 'none', roof: 'gable', openings: [] }]];
test('the Add button finds a place for each, at every scale', () => {
  for (const [name, more] of CASES) for (const s of SCALES) for (const [type] of ALONE) {
    if (name === 'a roof with a slope' && ['framesign', 'roofspeakers'].includes(type)) continue;
    const b = atScale(more, s) as object, found = roomTries(b, type).findIndex((e) => { try { validateBuilding({ ...b, extras: [e] }); return true; } catch { return false; } });
    assert.ok(found >= 0, type + ' on ' + name + ' 1:' + s);
    const e = roomTries(b, type)[found], one = ['noticeboard', 'picturesign', 'signs'].includes(type) || e.count === 1;
    if (one && !('place' in e)) { const wall = e.wall === 'back' ? 'left' : 'back', two = roomTries(b, type).find((q) => { if (q.wall !== wall) return false; try { validateBuilding({ ...b, extras: [e, q] }); return true; } catch { return false; } }); if (two) sound({ ...b, extras: [e, two] }, type + ' added to ' + name + ' 1:' + s, own); }
    else if (!one) sound({ ...b, extras: type === 'roofspeakers' ? [e, roomTries(b, 'speakers').find((q) => { try { validateBuilding({ ...b, extras: [e, q] }); return true; } catch { return false; } })] : [e] }, type + ' added to ' + name + ' 1:' + s, own);
  }
});
test('what does not fit is refused with what to change', () => {
  const no = (e: object, why: RegExp, more: object = {}) => assert.throws(() => validateBuilding(house([e], more)), why);
  no({ ...SIGNS, width: 30, height: 10, text1: 'COMMENTATORS AND TIMEKEEPERS' }, /no room for “COMMENTATORS/);
  no({ ...SIGNS, board: 'red', letters: 'red' }, /colour of its board/);
  no({ ...SIGNS, count: 6 }, /./);
  no({ ...SIGNS, place: 'rail' }, /railing/);
  no({ ...SIGNS, place: 'edge' }, /canopy|awning/);
  no({ ...NOTICE, line1: 'A LINE THAT IS FAR TOO LONG TO BE READ ON THIS BOARD AT ALL' }, /./);
  no({ ...NOTICE, rows: 10, row: 20 }, /./);
  no({ ...PIC, picture: 'rubbish' }, /picture/i);
  no({ ...PIC, picture: '100 100|white:0,0 100,0 100,100 0,100', board: 'white' }, /colour/);
  no({ ...FRAME, width: 400 }, /./);
  assert.throws(() => validateBuilding(atScale(house([{ ...FRAME, width: 170, x: 100, behind: 'none' }], { width: 260, upper: [] }), 24)), /too large to print in one piece: at most 190/);
  no({ ...FRAME }, /flat/, { roof: 'gable' });
  no({ ...CORNERS }, /flat/, { roof: 'gable' });
  no({ ...CORNERS, size: 14, inset: 90 }, /./);
});
test('the words and the picture stay: opened again, at another scale, at half its depth, old and changed by Surprise me', () => {
  const b = validateBuilding(house([{ ...NOTICE, at: 50, width: 80 }, { ...SIGNS, count: 1, at: 145, width: 70, text1: 'MY OWN SIGN' }, { ...PIC, wall: 'left', at: 100, width: 44, foot: 20 }, FRAME], { climbers: [] }) as never);
  const kept = (q: { extras: object[] }) => q.extras.map((e) => Object.entries(e).filter(([k, v]) => /^(text|title|line|heading|picture|back|note)/.test(k) && typeof v === 'string'));
  assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b);
  for (const s of SCALES) assert.deepEqual(kept(atScale(b, s) as never), kept(b as never));
  const { building } = cutToDepth(b as never, { side: 'back', deep: 60, back: 'flat' });
  assert.deepEqual(kept(building as never), kept(b as never).slice(0, 2));
  sound(building, 'at half its depth', own);
  const colours = { walls: null, trim: 0xffffff, doors: 0x2f5d50, roof: null, base: null, frames: null, band: null };
  for (const age of ['used', 'worn', 'ruined'] as const) { const old = ageBuilding(b, colours, age); assert.deepEqual(kept(old.building), kept(b as never), age); sound(validateBuilding(old.building), age, own); }
  let changed = 0;
  for (let n = 1; n <= 12; n++) { const next = surprise({ building: b, colours } as never, n); if (!next) continue; changed++; assert.deepEqual(kept(next.building), kept(b as never), 'number ' + n); if (n < 5) sound(validateBuilding(next.building), 'number ' + n, own); }
  assert.ok(changed > 5);
});
test('beside a lift-off roof, a neighbour, on a stand and on worn brick', () => {
  const all = [{ ...NOTICE, at: 50, width: 80 }, { ...SIGNS, count: 1, at: 145, width: 70 }, { ...HORNS, wall: 'back' }];
  for (const [name, more] of Object.entries({ loose: { lift: { roof: true } }, brick: { wallTexture: 'brick', wear: 60, upper: [{ height: 78, wallTexture: 'stone', openings: [] }] }, stand: { standType: 'legs', standHeight: 40 } })) for (const s of [32, 64] as const) sound(atScale(house(all, more), s), name + ' 1:' + s, own);
});
test('small horns keep a neck that prints', () => {
  for (const size of [6, 6.9, 9]) for (const s of [43, 64] as const) sound(atScale(house([{ ...HORNS, size }]), s), 'horn ' + size + ' 1:' + s, own);
});
test('two signs in one place are refused, on a wall, a railing and the edge of an awning', () => {
  const awning = { type: 'fabricawning', wall: 'front', at: 95, width: 120, high: 70, held: 'posts', reach: 40 }, one = { ...SIGNS, count: 1, width: 60 };
  for (const [more, before] of [[{}, []], [{ place: 'rail', foot: 160 }, []], [{ place: 'edge' }, [awning]]] as [object, object[]][]) {
    const b = (at: number) => house([...before, { ...one, ...more, at: 70, height: 20 }, { ...one, ...more, at, height: 20 }], 'place' in more && !before.length ? RAILS : {});
    assert.throws(() => validateBuilding(b(100)), /runs into/, JSON.stringify(more));
    if (!before.length) sound(validateBuilding(b(135)), 'side by side ' + JSON.stringify(more), own);
  }
});
