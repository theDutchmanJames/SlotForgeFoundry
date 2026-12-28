// Bugs found where the off-road parts meet the planner, the packs and the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { offroadLanes, offroadStart } from '../src/geometry/offroad.ts';
import { judgeOffroad, OFFROAD_CARS } from '../src/geometry/offroad-car.ts';
import { hillFor } from '../src/geometry/offroad-hill.ts';
import { offroadSite } from '../src/geometry/offroad-site.ts';
import { offroadBlock } from '../src/offroad-controls.ts';
import { carriesOffroad, withOffroadSurface } from '../src/offroad-list.ts';
import { fitOffroad, offroadReport } from '../src/planner-offroad.ts';
import { crossings, drivenTop, surfaces, type PieceDef } from '../src/planner-model.ts';
import { withoutJoints } from '../src/planner-whole.ts';
import { applyPackOffroad, validatePackRules } from '../src/track-pack-rules.ts';
import { starterPack } from '../src/library-profile.ts';
import { buildTrack, defaultTrack, validateTrack, type TrackParams } from '../src/track.ts';
import { setPartColours, Viewport } from '../src/viewport.ts';
import { surface, wasm } from './offroad-checks.ts';

const crest = withOffroadSurface({}, 'cross/crest'), dunes = offroadStart('dunes', 'flow');
const plain = { ...defaultTrack(), kind: 'straight', length: 200, borderSide: 'none', joint: 'none' } as TrackParams;

test('an end stop keeps a plain road in every route', () => {
  const stop = { ...plain, endStop: true };
  for (const set of [crest, dunes, { offroadHoles: 'grid' }]) assert.throws(() => validateTrack({ ...stop, ...set }), /An end stop keeps a plain road/);
  assert.doesNotThrow(() => validateTrack(stop));
  assert.equal(offroadBlock({ ...stop })?.field, 'endStop');
  assert.equal(carriesOffroad(stop, {}), false);
  assert.deepEqual(applyPackOffroad({ ...stop }, dunes), stop);
  assert.deepEqual(fitOffroad(stop, dunes), {});
});

const square = [[-100, -50], [100, -50], [100, 50], [-100, 50]] as [number, number][];
/** A straight on the plan with as many ends as asked. */
const def = (params: object, ends = 2) => ({
  name: 'Straight', track: { params: { ...plain, ...params } }, warning: '',
  sections: [{ parts: ['road-1'], hardwareEnds: {}, sides: [], ports: [{ xy: [-100, 0] }, { xy: [100, 0] }].slice(0, ends) }],
  meshes: [{ id: 'road-1', role: 'road', name: 'Road', outline: [square] }],
}) as unknown as PieceDef;
const node = (id: string, a: number, h: number) => ({ id, source: id, index: 0, pose: { x: 30, y: -20, a, flip: false }, h: [h, h], supports: 0 });

test('track over a hill is measured from the hill, also where a piece has one end', () => {
  const clear = (under: PieceDef, a: number) => crossings(surfaces({ nodes: [node('a', a, 0), node('b', a + Math.PI / 2, 60)] } as never, new Map([['a', under], ['b', def({})]])))[0].clearance;
  const flat = clear(def({}), 0.4), hill = clear(def(crest), 0.4);
  assert.ok(Math.abs(flat - hill - crest.offroadHill) < 0.05, `${flat} ${hill}`);
  assert.ok(Math.abs(clear(def(crest, 1), 0.4) - hill) < 1e-9);
});

test('headroom counts what the cars drive over', () => {
  const top = (params: object) => drivenTop({ n: node('a', 0, 12) as never, def: def(params) });
  assert.equal(top({}), 12 + plain.height);
  assert.equal(top(crest), 12 + plain.height + crest.offroadHill);
  assert.equal(top(dunes), 12 + plain.height + dunes.offroadHeight);
});

test('a surface for a lane that was taken away lies in the lanes that are left', () => {
  assert.deepEqual([offroadLanes({ offroadLanes: '2' }, 1), offroadLanes({ offroadLanes: '1,3' }, 2), offroadLanes({ offroadLanes: '2' }, 3)], [[0], [0], [1]]);
  assert.doesNotThrow(() => validateTrack({ ...plain, lanes: 1, ...dunes, offroadLanes: '2' }));
  const { rules } = starterPack(1);
  assert.doesNotThrow(() => validatePackRules({ ...rules, offroad: { ...dunes, offroadLanes: '2' } }));
});

test('in the planner one straight that cannot take a hill does not stop the others', () => {
  assert.equal(fitOffroad(plain, crest).settings?.offroadHill, crest.offroadHill);
  const short = fitOffroad({ ...plain, length: 100 }, crest);
  assert.ok(short.lower && short.settings!.offroadHill === hillFor(crest, 100));
  const cases: [string, object, RegExp][] = [
    ['Tiny', { length: 40 }, /too short/], ['Cut', { segments: 2 }, /cut into parts/],
    ['Walls', { tracksideSide: 'both' }, /barriers/], ['Lines', { whiteLineRoad: 'both' }, /lines or kerbs/],
  ];
  const fits = cases.map(([name, more, why]) => { const fit = fitOffroad({ ...plain, ...more }, crest); assert.match(fit.why!, why); return [name, fit] as const; });
  const said = offroadReport([...fits, ['Half', short], ['Full', fitOffroad(plain, crest)], ['Corner', fitOffroad({ ...plain, kind: 'curve' }, crest)]]);
  assert.match(said, /Tiny stays as it is: it is too short for this hill\. Cut stays/);
  assert.match(said, /Half is short, so the road rises only [\d.]+ mm there\.$/);
  assert.doesNotMatch(said, /Full|Corner/);
  // A cut straight takes loose parts, and a wrong number is an error, not a piece to skip.
  assert.ok(fitOffroad({ ...plain, segments: 2 }, dunes).settings);
  assert.throws(() => fitOffroad(plain, { ...crest, offroadHill: NaN }), /height of the hill/);
});

test('the car check knows where a border or a barrier takes the place of a side piece', () => {
  const p = { ...plain, width: 110, laneSpacing: 55, ...dunes, offroadBanks: 'both' }, site = offroadSite(p);
  const over = (more: object) => judgeOffroad({ ...p, ...more }, site, OFFROAD_CARS.raid).filter((f) => /over the edge of the road/.test(f.message)).length;
  assert.equal(over({}), 0);
  for (const more of [{ borderSide: 'both' }, { borderSide: 'outer' }, { tracksideSide: 'inner' }]) assert.equal(over(more), 1, JSON.stringify(more));
  const lean = (more: object) => judgeOffroad({ ...p, ...more }, site, OFFROAD_CARS.raid).find((f) => f.kind === 'lean')!.value;
  assert.ok(Math.abs(lean({ borderSide: 'both' }) - lean({ offroadBanks: 'none' })) < 1e-9);
});

test('the whole track in one piece has no pin holes', () => {
  const volume = (p: TrackParams) => { const parts = buildTrack(wasm, p, undefined, undefined, undefined, { planning: true }), v = parts.find((q) => q.role === 'road')!.solid.volume(); parts.forEach((q) => q.solid.delete()); return v; };
  const flat = volume(withoutJoints({ ...plain, hollow: false }));
  for (const more of [{}, { offroadHoles: 'grid' }]) {
    const p = surface('dunes', 'flow', { ...plain, hollow: false, ...more });
    assert.ok(volume(p) < flat - 1);
    assert.ok(Math.abs(volume(withoutJoints(p)) - flat) < 1e-3);
  }
});

test('a colour of your own for off-road parts shows on the piece', (t) => {
  t.after(() => setPartColours({}));
  const view = Object.create(Viewport.prototype);
  Object.assign(view, { renderer: {}, offroad: { ...plain, ...dunes } });
  const pad = { id: 'offroad-pad-1', role: 'offroad', positions: new Float32Array([0, 20, 13, 9, 20, 13, 0, 30, 13]), indices: new Uint32Array([0, 1, 2]), bounds: { min: [0, 20, 13], max: [9, 30, 13] } };
  const look = (id: string) => { const { material } = view.displayMesh({ ...pad, id }, 1000); return [material.vertexColors, material.color.getHex()]; };
  assert.deepEqual(look('offroad-pad-1'), [true, 0xffffff]);
  setPartColours({ offroad: 0x123456 });
  for (const id of ['offroad-pad-1', 'offroad-pin']) assert.deepEqual(look(id), [false, 0x123456]);
});
