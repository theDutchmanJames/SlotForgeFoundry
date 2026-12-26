// The add-ons of the paddock and of endurance racing: a glass gallery, a
// position board, a fabric awning and a tyre rack, against any box building.
import test from 'node:test';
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
