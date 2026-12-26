// Roofs and floors that lift off without glue: every part one body that prints
// flat, the rim under each found by the walls with the play set, all of it free
// to come straight up; what cannot is refused with what to do instead; a
// building that is glued stays as it was.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { kitNotes } from '../src/building-kit.ts';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const window = (wall: string, at: number, more: object = {}) => ({ wall, type: 'window', at, width: 24, height: 30, sill: 18, ...more });
const HOUSE = { door: 'none', width: 124, depth: 90, height: 60, overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5, openings: [window('front', 40), { wall: 'front', type: 'door', at: 95, width: 24, height: 46 }] };
const TWO = { ...HOUSE, upper: [{ height: 55, openings: [window('front', 40), window('back', 60)] }] };
const LIFT = { roof: true, floors: true, play: 0.3, ties: 2 };
const lifts = (more: object = {}, lift: object = {}) => ({ ...HOUSE, lift: { ...LIFT, ...lift }, ...more });
const why = (b: object) => { try { validateBuilding(b); return ''; } catch (e) { return (e as Error).message; } };
const ROOFS: Record<string, object> = { flat: { roof: 'flat' }, slope: { roof: 'slope', pitch: 14 }, 'slope to the left': { roof: 'slope', rises: 'left', pitch: 16 }, gable: { roof: 'gable', ridge: 'width', pitch: 36 }, 'gable the other way': { roof: 'gable', ridge: 'depth', pitch: 22 }, hip: { roof: 'hip', pitch: 30 } };

/** What comes up with the roof (n: 0), or with the floor of storey n: by its id. Whatever else there is stays. */
function goesUp(id: string, n: number) {
  if (/^(roof|chimney|dormer|gutter|sign|light)/.test(id)) return true;
  if (/^extra-\d+-(unit|shape|board|kerb|sides|lantern|slab-roof|bars|frame-)/.test(id)) return true;
  const storey = Number(/^(?:floor|front|back|left|right|sash|frame|brace|railing|counter|flap|awning|leaf)(\d)/.exec(id)?.[1] ?? 1);
  return !!n && storey >= n;
}
/** Lifts them straight up, step by step, through whatever stays. */
export function comesUp(b: object, n: number, label: string, up = goesUp) {
  const parts = buildGarage(wasm, b) as KitPart[];
  try {
    const moving = parts.filter((p) => up(p.id, n)), rest = parts.filter((p) => !up(p.id, n));
    assert.ok(moving.length && rest.length, label);
    for (const by of [0.4, 1.5, 3.5, 8, 20, 45, 90])
      for (const m of moving) {
        const s = m.solid.translate([0, 0, by]);
        for (const q of rest) { const both = s.intersect(q.solid), v = both.volume(); both.delete(); assert.ok(v < 0.01, label + ': ' + m.name + ' catches on ' + q.name + ' ' + by + ' mm up, ' + v.toFixed(2)); }
        s.delete();
      }
  } finally {
    for (const p of parts) p.solid.delete();
  }
}

test('each roof that lifts off prints flat in one body a part, and comes straight up, at every scale', () => {
  for (const [name, roof] of Object.entries(ROOFS)) for (const s of SCALES) {
    const b = atScale(lifts(roof), s);
    sound(b, name + ' 1:' + s, /^(roof|front|back|left|right)/, (parts) => assert.equal(parts.filter((p) => /^roof-tie/.test(p.id)).length, name.startsWith('gable') ? 2 : 0));
    comesUp(b, 0, name + ' 1:' + s);
  }
});
test('a floor comes up with the storey on it, at every scale', () => {
  for (const s of SCALES) {
    const b = atScale({ ...TWO, ...ROOFS.gable, lift: LIFT }, s);
    sound(b, 'two storeys 1:' + s);
    comesUp(b, 2, 'floor 1:' + s);
    comesUp(b, 0, 'roof 1:' + s);
  }
});
test('the play is what is set, all round, and the rim keeps two lines of the nozzle', () => {
  for (const play of [0.1, 0.3, 0.8]) {
    const parts = buildGarage(wasm, lifts({}, { play })) as KitPart[], f = parts.find((p) => p.id === 'roof-frame')!.solid.boundingBox();
    assert.ok(Math.abs(f.min[0] - 3 - play) < 1e-3 && Math.abs(124 - 3 - f.max[0] - play) < 1e-3 && Math.abs(f.min[1] - 3 - play) < 1e-3, String(play));
    parts.forEach((p) => p.solid.delete());
  }
  const small = lifts({ width: 24, depth: 10, height: 40, openings: [] }, { play: 1 }), most = Number(/at most ([\d.]+) mm here/.exec(why(small))?.[1]);
  assert.ok(most > 0 && most < 1, why(small));
  sound({ ...small, lift: { ...LIFT, play: most } }, 'the play it names', /^roof/);
});
test('with what is on the roof, the walls and inside, it still comes straight up', () => {
  const T: [string, object, number][] = [
    ['gutters', { ...ROOFS.gable, gutters: true, downpipes: 'left' }, 0], ['chimney', { ...ROOFS.gable, chimney: { x: 60, y: 30, width: 12, depth: 12, height: 20 } }, 0],
    ['shop front', { roof: 'flat', overhangFront: 0, extras: [{ type: 'front', text: 'CAFE' }] }, 0], ['stepped gable', { roof: 'gable', ridge: 'depth', pitch: 30, gableFront: 'stepped', overhangFront: 0 }, 0],
    ['roof units', { roof: 'flat', extras: [{ type: 'unit', x: 60, y: 45 }] }, 0], ['dormer', { roof: 'gable', ridge: 'width', pitch: 40, dormers: [{ x: 62, y: 14, width: 22, height: 12 }] }, 0],
    ['missing tiles', { ...ROOFS.gable, roofTexture: 'tile', roofDamage: { missing: 30 } }, 0], ['bare rafters', { ...ROOFS.gable, roofTexture: 'tile', roofDamage: { bare: 50 } }, 0], ['a corner that came down', { ...ROOFS.gable, roofTexture: 'tile', roofDamage: { corner: 'front-left', cornerSize: 30 } }, 0],
    ['a passage', { width: 150, openings: [], extras: [{ type: 'passage', at: 75, width: 34, height: 42 }] }, 0], ['a neighbour', { joined: ['left'], overhangLeft: 0, ...ROOFS.gable }, 0],
    ['a room upstairs that stands back', { upper: [{ height: 50, width: 90, depth: 70, openings: [] }] }, 2], ['scaffolding', { extras: [{ type: 'scaffold', wall: 'left', from: 0, to: 90, gap: 14 }], upper: [{ height: 50, openings: [] }] }, 2],
    ['bare timbers', { ...ROOFS.gable, unfinished: { front: 0, back: 0, left: 0, right: 0, edge: 'corners', uneven: 5, number: 1, empty: true, roof: 'bare', bare: 60, bareFrom: 'back' } }, 0], ['sloping ground', { ...ROOFS.hip, extras: [{ type: 'slope' }] }, 0],
  ];
  for (const [name, more, n] of T) { const b = lifts(more); assert.equal(why(b), '', name); /* Bare timbers leave slivers of the boards, glued or not. */ sound(b, name, name === 'bare timbers' ? /^(roof-(frame|tie)|front|back)/ : /^(roof|floor|front|back|left|right)/); comesUp(b, n, name); }
});
test('what would hold it down is refused, with what to do instead', () => {
  const T: [object, RegExp][] = [
    [{ roof: 'vault', rise: 20 }, /barrel vault.*Choose a flat, sloped, two-sided or hip roof, or Fixed with glue/], [{ roof: 'gambrel' }, /gambrel/i], [{ leaveOut: ['roof'] }, /Put the roof back/], [{ roofLip: 'none' }, /choose Frame with tabs/],
    [{ extras: [{ type: 'cornertower', corner: 'backright', height: 150 }] }, /take it off, or choose Fixed with glue/],
    [{ upper: [{ height: 50, openings: [] }], extras: [{ type: 'pipes', wall: 'left', at: 45 }] }, /glued to the walls of two storeys/], [{ upper: [{ height: 50, openings: [] }], extras: [{ type: 'buttress', wall: 'left', at: 45, count: '1', height: 100 }] }, /glued to the walls of two storeys/],
    [{ access: 'ladder', accessTo: 'roof', accessWall: 'right' }, /way up on the right wall is glued to the roof/],
  ];
  for (const [more, say] of T) { assert.match(why(lifts(more)), say); assert.equal(why({ ...lifts(more), lift: null }), '', JSON.stringify(more)); }
  // Kept on the ground floor, it does not.
  assert.equal(why(lifts({ upper: [{ height: 50, openings: [] }], extras: [{ type: 'buttress', wall: 'left', at: 45, count: '1', height: 45 }] })), '');
  const many = Number(/choose (\d)/.exec(why(lifts({ ...ROOFS.gable, width: 60, openings: [] }, { ties: 8 })))?.[1]);
  if (many) assert.equal(why(lifts({ ...ROOFS.gable, width: 60, openings: [] }, { ties: many })), '');
  for (const lift of [{ play: 0 }, { play: 2 }, { ties: 0 }, { ties: 1.5 }, { roof: 'yes' }, { more: 1 }]) assert.notEqual(why(lifts(ROOFS.gable, lift)), '', JSON.stringify(lift));
});
test('still being built without a roof, only its floors lift; finished, its roof does again', () => {
  const b = { ...TWO, lift: LIFT, unfinished: { front: 20, back: 0, left: 0, right: 0, edge: 'corners', uneven: 5, number: 1, empty: true, roof: 'none', bare: 100, bareFrom: 'back' } };
  sound(b, 'no roof yet');
  assert.deepEqual((validateBuilding(b) as { lift: object }).lift, LIFT);
});
test('glued, a building is as it was, and what says nothing is not kept', () => {
  const was = measures(TWO);
  assert.equal(measures({ ...TWO, lift: null }), was);
  assert.equal((validateBuilding({ ...TWO, lift: { ...LIFT, roof: false, floors: false } }) as { lift: unknown }).lift, null);
  assert.equal((validateBuilding({ ...HOUSE, lift: { ...LIFT, roof: false } }) as { lift: unknown }).lift, null, 'no floors to lift');
  const parts = (b: object) => measures(b, /^(front|back|left|right|roof$|floor\d$|base)/);
  assert.equal(parts({ ...TWO, lift: LIFT }), parts(TWO), 'only the rims are others');
  for (const more of [{ play: 0.5 }, { floors: false }, { roof: false }]) assert.notEqual(measures({ ...TWO, lift: { ...LIFT, ...more } }), measures({ ...TWO, lift: LIFT }));
  assert.notEqual(measures({ ...HOUSE, ...ROOFS.gable, lift: { ...LIFT, ties: 3 } }), measures({ ...HOUSE, ...ROOFS.gable, lift: LIFT }));
});
test('at another scale the play and the number of ties stay, and back again it is what it was', () => {
  const b = validateBuilding({ ...HOUSE, ...ROOFS.gable, lift: { ...LIFT, ties: 3 } }) as { lift: object };
  const small = scaleBuilding(b, 64);
  assert.deepEqual(small.lift, b.lift);
  assert.deepEqual(scaleBuilding(small, 32).lift, b.lift);
});
test('the notes of the kit say what is glued and what is not', () => {
  const notes = (b: object) => kitNotes('House', validateBuilding(b) as never, buildingLayout(b).parts as never, {});
  const loose = notes({ ...TWO, ...ROOFS.gable, gutters: true, downpipes: 'left', lift: LIFT }), fixed = notes({ ...TWO, ...ROOFS.gable, gutters: true, downpipes: 'left' });
  assert.match(loose, /Do not glue the roof to the walls: it lifts straight off/);
  assert.match(loose, /without glue: it lifts straight off with its storey/);
  assert.match(loose, /glue the ties under the ridge/);
  assert.match(loose, /not to the gutter/);
  assert.doesNotMatch(fixed, /lifts straight off|ties|not to the gutter/);
});
test('a wide two-sided roof has ties that fit the plate', () => {
  sound({ ...HOUSE, width: 180, depth: 150, overhangLeft: 2, overhangRight: 2, overhangFront: 2, overhangBack: 2, roof: 'gable', ridge: 'depth', pitch: 20, openings: [], lift: LIFT, scale: null }, 'wide', /^roof/);
});
