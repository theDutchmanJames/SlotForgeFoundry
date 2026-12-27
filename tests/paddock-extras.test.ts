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
