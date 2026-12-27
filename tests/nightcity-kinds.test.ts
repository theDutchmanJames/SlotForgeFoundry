// What a night race in a city adds: glass towers, a hotel over the track, a
// glass front for any wall and the large curved roof of a grandstand; each
// option, at the scales, and with what else a building has.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBuilding } from '../src/geometry/building.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { SCALES, atScale, measures, sound } from './industry-checks.ts';

const refused = (b: object, why: RegExp) => assert.throws(() => validateBuilding(b), why);
const choices = (kind: string) => {
  const defs = validateBuilding({ kind }) as unknown as Record<string, unknown>;
  return (RALLY_KINDS as unknown as Record<string, { fields: [string, string, unknown][] }>)[kind].fields.flatMap(([key, , of]) => (Array.isArray(of) ? of.map(([v]) => ({ [key]: v })).filter((o) => o[key] !== defs[key]) : typeof defs[key] === 'boolean' ? [{ [key]: !defs[key] }] : []));
};
for (const kind of ['glasstower', 'trackhotel'])
  test(kind + ': every option builds soundly, at 1:32 and the smallest scale', () => {
    for (const o of choices(kind)) for (const s of [32, 64] as const) sound(atScale({ kind, ...o }, s), kind + ' 1:' + s + ' ' + JSON.stringify(o));
  });
test('a tower that steps back, its sides facing exactly the four ways where they do, prints at every scale', () => {
  for (const shape of ['bow', 'square', 'cut']) for (const s of SCALES) sound(atScale({ kind: 'glasstower', shape, width: 88, depth: 78, storeys: 15, storeyHigh: 20, steps: 2, stepIn: 7, grid: 'tall', fins: 'upright', finShape: 'taper', crown: 'fins', text: '' }, s), shape + ' 1:' + s);
});
test('the hotel leaves the track free under it: nothing lower than its clear height between the blocks', async () => {
  const { buildGarage } = await import('../src/geometry/building.ts'), { default: Module } = await import('manifold-3d');
  const wasm = await Module(); wasm.setup();
  for (const s of SCALES) {
    const b = atScale({ kind: 'trackhotel', text: 'GRAND HOTEL' }, s) as unknown as { span: number; clearance: number }, parts = buildGarage(wasm, b, { width: 200, depth: 200, margin: 5 });
    const way = wasm.Manifold.cube([b.span - 0.02, 500, b.clearance - 0.02]).translate([-b.span / 2 + 0.01, -250, 0]);
    for (const p of parts) assert.ok(p.solid.intersect(way).volume() < 0.01, '1:' + s + ': ' + p.name + ' is clear of the track');
  }
  refused({ kind: 'trackhotel', clearance: 30 }, /./);
});

const box = (o: object = {}) => ({ width: 160, depth: 100, height: 80, baseHeight: 5, door: 'none', roof: 'flat', openings: [], ...o });
const front = (o: object = {}) => ({ type: 'glassfront', wall: 'front', at: 80, width: 140, foot: 6, height: 66, ...o });
/** With the braces in the corners: some of these are one part alone. */
const MINE = /^(extra-|brace)/;
test('a glass front: every grid, open and printed panes, fins and bands, at every scale', () => {
  for (const o of [{}, { grid: 'tall', band: 'white' }, { grid: 'bricks', lit: 'many' }, { grid: 'diamonds', pane: 14 }, { grid: 'strips' }, { panes: 'open' }, { fins: 'upright', finShape: 'wave' }, { fins: 'upright', finShape: 'taper', panes: 'open' }, { fins: 'level' }]) for (const s of SCALES) sound(atScale(box({ extras: [front(o)] }), s), 'glass front 1:' + s + ' ' + JSON.stringify(o), MINE);
});
test('a glass front goes up past storeys that stand flush, also where rounding at a scale parts them by a hair', () => {
  const b = { rooms: { along: 'width', sizes: [100, 100, 100] }, depth: 130, height: 74, door: 'panel', doorWidth: 78, doorHeight: 52, roof: 'flat', upper: [{ height: 62 }], extras: [front({ wall: 'right', at: 65, width: 116, foot: 8, height: 124 })] };
  for (const s of SCALES) sound(atScale(b, s), 'two storeys 1:' + s, MINE);
  // It would hold down a floor that has to lift off.
  refused(box({ upper: [{ height: 60, openings: [] }], lift: { roof: false, floors: true, play: 0.3, ties: 2 }, extras: [front({ height: 120 })] }), /Glass front/);
  refused(box({ upper: [{ height: 60, depth: 80, y: 10, openings: [] }], extras: [front({ height: 120 })] }), /flush/);
  // Up into the edge of a roof: said in plain words, not as a part that comes out empty.
  const gambrel = { width: 114, depth: 123, height: 89, baseHeight: 4, door: 'none', openings: [], roof: 'gambrel', ridge: 'width', extras: [front({ wall: 'left', at: 61.5, width: 86.73, foot: 51.06, height: 75.24 })] };
  assert.throws(() => sound(gambrel, 'gambrel'), /Glass front reaches up into the roof/); sound({ ...gambrel, extras: [front({ wall: 'left', at: 61.5, width: 86.73, foot: 51.06, height: 66 })] }, 'gambrel, lower', MINE);
  refused(box({ openings: [{ wall: 'front', type: 'window', at: 80, width: 30, height: 30, sill: 30, frame: false }], extras: [front()] }), /cover a window or a door/);
});

const stand = (o: object = {}) => ({ kind: 'grandstand', length: 240, rows: 5, cover: 'arc', ...o });
const ROOF = /^(bigr|title|rail-back|upper-rail-back)/;
test('the large curved roof of a stand: its three curves, straight and round a bend, at every scale', () => {
  for (const cover of ['arc', 'wing', 'wave']) for (const s of SCALES) {
    sound(atScale(stand({ cover, title: 'WEST' }), s), cover + ' 1:' + s, ROOF);
    for (const facing of ['in', 'out']) sound(atScale(stand({ cover, rows: 4, curve: { radius: 400, angle: 50, facing } }), s), cover + ' ' + facing + ' 1:' + s, ROOF);
  }
});
test('the curved roof with railings, an upper tier, a raised deck, a catch fence and long ribs in two lengths', () => {
  sound(stand({ railings: true }), 'railings', ROOF); sound(stand({ railings: true, rows: 4, curve: { radius: 400, angle: 60, facing: 'out' } }), 'railings, bend', ROOF);
  sound(stand({ rows: 4, upperTier: 3 }), 'upper tier', ROOF); sound(stand({ rows: 4, raised: 40, stairs: 'both' }), 'raised', ROOF);
  sound(stand({ fence: 'leaning', coverHigh: 90 }), 'fence', /^(bigr|catch)/); sound(stand({ coverHigh: 140 }), 'two lengths', ROOF);
  sound(stand({ rowDepth: 14, rowRise: 8, coverBay: 160 }), 'far apart', ROOF);
  refused(stand({ rows: 2, scale: 64, rowDepth: 9.35, rowRise: 5.66, frontHeight: 4.9, backHeight: 8.21, railings: true, curve: { radius: 265.79, angle: 57, facing: 'in' }, cover: 'wing', coverHigh: 13.83, coverOut: 4.48, coverBay: 42.75 }), /comes down on the back railing: let it rise at least \d+ mm/);
  sound(stand({ rows: 6, rowDepth: 20.64, rowRise: 9.96, railings: true, cover: 'wing', coverHigh: 48.62, coverOut: 17.61 }), 'a sharp turn at the back', ROOF);
});
test('what a curved roof cannot go with is refused, and a stand without one is as it was', () => {
  refused(stand({ roof: 'canopy' }), /canopy on posts already/); refused(stand({ build: 'frames', benchStyle: 'wood' }), /stepped shell/);
  refused(stand({ rows: 10, rowDepth: 24 }), /at most 189 mm|190 mm/); refused(stand({ fence: 'straight', fenceHeight: 110, coverHigh: 20 }), /curved roof/);
  assert.equal(measures(stand({ cover: 'none' })), measures({ kind: 'grandstand', length: 240, rows: 5 }));
});
test('what the random check found: fins clear of the roof edge, a base within the plate, a plain word for what is too high', () => {
  for (const s of SCALES) sound(atScale({ kind: 'trackhotel', tower: 'both', fins: 'upright', finReach: 8 }, s), 'fins 1:' + s);
  sound({ kind: 'trackhotel', span: 290, storeys: 1, storeyHigh: 25.79, fins: 'upright', finShape: 'wave', finReach: 11.1, tower: 'none', grid: 'strips', text: 'TEAM 7' }, 'short fins');
  refused({ kind: 'glasstower', shape: 'six', width: 143, depth: 59, panes: 'open' }, /too pointed for open panes/); refused({ kind: 'glasstower', shape: 'six', width: 143, depth: 59, crown: 'fins' }, /too pointed for a crown/);
  sound({ kind: 'glasstower', shape: 'six', width: 143, depth: 59, storeys: 4 }, 'pointed, printed panes');
  refused({ kind: 'glasstower', width: 181, depth: 130 }, /base of the glass tower would not fit/); refused({ kind: 'glasstower', shape: 'bow', width: 184, depth: 105 }, /with this outline/);
  refused({ kind: 'glasstower', scale: 24, crown: 'slope', crownHigh: 200 }, /too high for the plate/);
});
