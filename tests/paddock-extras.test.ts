// The add-ons of the paddock and of endurance racing: a glass gallery, a
// position board, a fabric awning and a tyre rack, against any box building.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBuilding } from '../src/geometry/building.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';

const house = (extras: object[], more: object = {}) => ({ width: 160, depth: 90, height: 60, baseHeight: 5, door: 'none', roof: 'flat', openings: [], upper: [{ height: 56, openings: [{ wall: 'front', type: 'door', at: 80, width: 24, height: 40, leaf: 'glazed', frame: true }] }], extras, ...more });
const cases: [string, object, object?][] = [
  ['gallery', { type: 'gallery', at: 80, width: 120, height: 46 }],
  ['gallery upright on posts', { type: 'gallery', at: 80, width: 150, height: 46, front: 'upright', rows: '2', foot: 'glass', held: 'posts', roof: 'slope', text: 'RACE CONTROL', panes: 'open', ends: 'panels', paint: 'iron' }],
  ['positions', { type: 'positions', wall: 'left', at: 45, foot: 12 }],
  ['loose positions', { type: 'positions', wall: 'back', at: 80, foot: 8, width: 70, rows: 6, plates: 'loose', colour: 'white', places: 'plain' }],
  ['awning', { type: 'fabricawning', at: 80, width: 140, high: 56, reach: 50, left: 'cloth', right: 'window' }],
  ['awning on brackets', { type: 'fabricawning', at: 80, width: 100, high: 54, reach: 30, held: 'brackets', edge: 'points', stripes: 'narrow', text: 'PADDOCK CLUB' }],
  ['rack', { type: 'tyrerack', at: 80 }, { extras: [{ type: 'tyrerack', at: 80 }, { type: 'tyrerack', wall: 'left', at: 45, tiers: '1', paint: 'steel' }] }],
  ['rack side on', { type: 'tyrerack', at: 80, shown: 'side', tiers: '2', width: 90, paint: 'yellow' }, { extras: [{ type: 'tyrerack', at: 80, shown: 'side', tiers: '2', width: 90, paint: 'yellow' }, { type: 'positions', wall: 'left', at: 45, foot: 12, lamps: 'none', heading: '' }] }],
];
for (const [name, extra, more] of cases)
  for (const scale of SCALES) test(name + ' at 1:' + scale, () => { sound(atScale(house([extra], more), scale), name + ' 1:' + scale, /^extra-/); });
test('a side of an awning higher than the plate is refused, with the height that goes', () => {
  const b = (high: number, left: string) => ({ width: 137, depth: 105, height: 76, baseHeight: 10, door: 'none', openings: [], roof: 'gable', upper: [{ height: 45, openings: [] }, { height: 45, openings: [] }], extras: [{ type: 'fabricawning', at: 68.5, width: 50, reach: 29.6, high, fall: 14.9, left, right: 'open', edge: 'none' }] });
  let says = '';
  try { validateBuilding(b(204.4, 'cloth') as never); } catch (e) { says = (e as Error).message; }
  const most = Number(/sides too high to print in one piece: put it at most ([\d.]+) mm/.exec(says)?.[1]);
  assert.ok(most > 180 && most < 204, says);
  sound(validateBuilding(b(most, 'cloth') as never), 'as high as it says', /^extra-/, (parts) => { const s = parts.find((p) => /side-1/.test(p.id))!, { min, max } = s.solid.boundingBox(); assert.ok(max[2] - min[2] <= 190.01); });
});
test('the figures of loose rows lie wholly on their squares, in low rows too', () => {
  sound(validateBuilding({"scale": 64, "width": 87, "depth": 38, "height": 34, "baseHeight": 5, "door": "none", "openings": [], "roof": "flat", "upper": [{"height": 22.5, "openings": []}, {"height": 22.5, "openings": []}], "extras": [{"type": "positions", "wall": "back", "at": 43.5, "foot": 19.6709, "width": 34.5598, "row": 3.979, "rows": 10, "heading": "TEAM 7", "colour": "blue", "places": "block", "plates": "loose", "lamps": "row", "row1": "P1", "row2": "1 27", "row3": "3 TEAM", "row4": "1 27", "row5": "1 27", "row6": "", "row7": "12 104", "row8": "12 104", "row9": "12 104", "row10": "3 TEAM", "row11": "1 27", "row12": "3 TEAM"}]} as never), 'low loose rows', /^extra-/);
});
test('a gallery cut in pieces beside a rib or a seam, not through it', () => {
  const b = {"scale": 24, "width": 298.6667, "depth": 126.6667, "height": 104, "baseHeight": 13.3333, "door": "none", "openings": [], "roof": "flat", "upper": [{"height": 60, "openings": []}, {"height": 60, "openings": []}], "extras": [{"type": "gallery", "wall": "back", "storey": "3", "at": 149.3333, "width": 265.9643, "reach": 38.7725, "height": 40, "front": "lean", "pane": 19.1176, "rows": "1", "foot": "glass", "ends": "glass", "panes": "open", "paint": "white", "roof": "slope", "held": "posts", "apart": 40.6387, "text": "A"}]};
  sound(validateBuilding(b as never), 'the rib at the cut', /^extra-/);
  // Every width moves the ribs and the seams along past the cuts.
  for (let width = 216; width <= 288; width += 6) sound(validateBuilding({ ...b, extras: [{ ...b.extras[0], width }] } as never), 'gallery ' + width + ' wide', /^extra-1-(floor|roof)/);
});
test('the lamps of a board under a gable stay whole, up to the highest it goes', () => {
  const b = {"scale": 24, "width": 173.3333, "depth": 86.6667, "height": 104, "baseHeight": 13.3333, "door": "none", "openings": [], "roof": "gable", "upper": [], "extras": [{"type": "positions", "wall": "front", "at": 86.6667, "foot": 36.5877, "width": 71.3512, "row": 16.4223, "rows": 5, "heading": "TEAM 7", "colour": "blue", "places": "plain", "plates": "fixed", "lamps": "row", "row1": "P1", "row2": "", "row3": "12 104", "row4": "3 TEAM", "row5": "P1", "row6": "1 27", "row7": "1 27", "row8": "P1", "row9": "1 27", "row10": "1 27", "row11": "", "row12": ""}]}, low = (foot: number) => ({ ...b, extras: [{ ...b.extras[0], foot }] });
  let says = '';
  try { validateBuilding(b as never); } catch (e) { says = (e as Error).message; }
  const most = Number(/its foot at most ([\d.]+) mm/.exec(says)?.[1]);
  assert.ok(most > 35 && most < 36.59, says);
  sound(validateBuilding(low(most) as never), 'as high as it says', /^extra-/);
});
// The sides of cloth stand before the wall from the table up: what hangs there is refused before the build, never by it.
const sides = { type: 'fabricawning', at: 81.5, width: 57, reach: 30, high: 82, fall: 8, left: 'cloth', right: 'cloth', held: 'posts' };
const besideSides = (more: object[], b: object = {}, awning: object = {}) => ({ width: 163, depth: 105, height: 76, baseHeight: 10, door: 'none', openings: [], roof: 'flat', upper: [{ height: 45, openings: [] }], ...b, extras: [{ ...sides, ...awning }, ...more] });
const said = (b: object) => { try { validateBuilding(b as never); return ''; } catch (e) { return (e as Error).message; } };
test('the cloth sides of an awning keep their place on the wall', () => {
  const sign = { type: 'blade', wall: 'front', at: 53, up: 12, height: 30 }, wants = 'Fabric awning has a cloth side where the upright sign is: move one of them, or leave that side open.';
  assert.equal(said(besideSides([sign])), wants);
  assert.equal(said({ ...besideSides([]), extras: [sign, sides] }), wants);
  assert.equal(said(besideSides([sign], {}, { left: 'open' })), '');
  assert.equal(said(besideSides([sign], {}, { left: 'open', right: 'window' })), '');
  for (const more of [{ type: 'hoist', wall: 'front', at: 53, sill: 8, height: 24 }, { type: 'numberboard', wall: 'front', at: 53, up: 10, size: 10, numbers: '7 24', text: 'LAP' }]) assert.match(said(besideSides([more])), /fabric awning: move one of them/, more.type);
});
test('whatever passes beside or between the sides of an awning builds, at every scale', () => {
  const count: Record<string, number[]> = {};
  for (const scale of SCALES) for (const x of [{ type: 'blade', up: 12, height: 30 }, { type: 'hoist', sill: 8, height: 24 }, { type: 'numberboard', up: 10, size: 10, numbers: '7 24', text: 'LAP' }, { type: 'positions', foot: 15, rows: 3, width: 24 }]) for (let at = 21; at <= 141; at += scale === 32 ? 4 : 12) {
    const name = [x.type, scale, at].join(), n = (count[x.type] ??= [0, 0]);
    let b;
    try { b = validateBuilding(atScale(besideSides([{ ...x, wall: 'front', at }]), scale)); } catch { n[1]++; continue; }
    n[0]++;
    sound(b, name, /^extra-/);
  }
  for (const [type, [built, refused]] of Object.entries(count)) assert.ok(built > 5 && refused > 5, type + ': ' + built + ' built, ' + refused + ' refused');
});
test('windows, doors and add-ons between the sides stay allowed, and floors still lift off', () => {
  const openings = [{ type: 'door', wall: 'front', at: 70, width: 20, height: 40 }, { type: 'window', wall: 'front', at: 96, width: 16, height: 20, sill: 20 }];
  sound(validateBuilding(besideSides([{ type: 'blade', wall: 'front', at: 84, up: 12, height: 30 }], { openings }) as never), 'under the awning', /^extra-/);
  // The sides are not glued to the wall: they hold no floor down.
  const lift = { lift: { roof: true, floors: true } }, high = { high: 105 };
  assert.equal(said(besideSides([], lift, high)), said(besideSides([], lift, { ...high, left: 'open', right: 'open' })));
});
