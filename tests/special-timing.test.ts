import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { unzipSync, strFromU8 } from 'fflate';
import { defaultTrack, buildTrack, chooseSegmentation, validateTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import { checkProject, newProject } from '../src/project.ts';
import { specialTrackParams, validateSpecialType, SPECIAL_PIECES, type SpecialPiece } from '../src/special-pieces.ts';
import { packSpecialTrack, specialsFor } from '../src/pack-specials.ts';
import { isRacingPiece, racingPath, validateRacingPiece } from '../src/special-racing.ts';
import { encodeSTL, parseSTL } from '../src/editor.ts';
import { createEngine } from '../src/engine.ts';
import type { TrackPack } from '../src/library-database.ts';
import type { SlotPosition } from '../src/slot-position.ts';
import type { Manifold } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const base = {
  ...defaultTrack(),
  width: 200,
  lanes: 2,
  laneSpacing: 100,
  height: 10,
  slotDepth: 8,
  borderSide: 'both',
};
const params = (type = 'timing') => specialTrackParams(type, base) as SpecialPiece;
// The specials that keep an off-centre slot, the same at both ends.
// The straight pits and the diamond keep a pack's off-centre slot; a pit on a curve does not.
const MOVES = new Set(['diamond', 'pit', 'pitEntry', 'pitExit']);
const withoutSlot = ({ slotPosition, ...rest }: TrackParams) => rest;
const high = (s: Manifold, x: number, y: number) => s.rayCast([x, y, 20], [x, y, -1])[0]?.position[2];
const close = (n: number | undefined, to: number) =>
  assert.ok(Math.abs(n! - to) < 0.001, n + ' should be ' + to);
function withParts(p: TrackParams, fn: (pieces: TrackResult[]) => void) {
  const pieces = buildTrack(wasm, p);
  try {
    fn(pieces);
  } finally {
    pieces.forEach((piece) => piece.solid.delete());
  }
}

test('Optical gate keeps both running braids intact and opens two opposed windows at guide height, with a flush border exit', () => {
  const p = params(),
    y = 50;
  p.hollow = false;
  withParts(p, (parts) => {
    const road = parts.find((piece) => piece.role === 'road')!.solid;
    const socketY = y + p.slotWidth / 2 + 1.2 + p.special.sensorSize! / 2;
    const beamZ = p.height - (p.slotDepth + p.braidDepth) / 2;
    for (const sign of [-1, 1])
      close(high(road, 0, y + sign * 3), p.height - p.braidDepth);
    assert.equal(road.rayCast([0, y, beamZ], [0, socketY, beamZ]).length, 0);
    assert.ok(road.rayCast([4, y, beamZ], [4, socketY, beamZ]).length > 0);
    close(
      road.rayCast([0, socketY, -1], [0, socketY, 20])[0].position[2],
      beamZ + 0.8,
    );
    const outer = parts.find((piece) => piece.id === 'border-outer-1')!.solid;
    const x = p.special.sensorSize! / 2 + p.wall + 1 + 5;
    close(outer.rayCast([x, 105, -1], [x, 105, 20])[0].position[2], 1.35);
    close(outer.rayCast([x + 4, 105, -1], [x + 4, 105, 20])[0].position[2], 0);
  });
});

test('Dead strip has four insulating lands per lane and feed slits, while the guide stays open through each land in the STL', () => {
  const p = params();
  p.special.detector = 'strip';
  p.segments = 2;
  withParts(p, (parts) => {
    const gate = parts.find(
      (piece) =>
        piece.role === 'road' &&
        piece.solid.boundingBox().min[0] < -19 &&
        piece.solid.boundingBox().max[0] > 19,
    );
    assert.ok(gate);
    const printed = parseSTL(wasm, encodeSTL(gate.solid));
    try {
      for (const solid of [gate.solid, printed])
        for (const lane of [-50, 50]) {
          for (const x of [-19, 19]) {
            close(high(solid, x, lane), p.height - p.slotDepth);
            for (const sign of [-1, 1]) {
              const braidY = lane + sign * 4;
              close(high(solid, x, braidY), p.height);
              close(high(solid, x - 4, braidY), p.height - p.braidDepth);
              close(high(solid, x + 4, braidY), p.height - p.braidDepth);
              assert.equal(high(solid, x + 1.3, braidY), undefined);
              assert.equal(high(solid, x - 1.3, braidY), undefined);
            }
          }
        }
    } finally {
      printed.delete();
    }
  });
  p.special.stripLength = 140;
  p.segments = 4;
  assert.throws(() => buildTrack(wasm, p), /seam.*timing equipment/);
});

test('The automatic print layout can segment a timing straight without bisecting its detector', () => {
  const p = params();
  p.length = 385;
  const fit = chooseSegmentation(
    wasm,
    p,
    null,
    { width: 220, depth: 220, margin: 0 },
    'road-1',
  );
  assert.equal(fit.fits, true);
  assert.ok(fit.count! > 1);
});

test('specials taken from a pack whose plain straight has an off-centre slot are centred, valid and the same as from a centred pack; a diamond or a pit keeps a slot the same at both ends', () => {
  const straight = { ...base, kind: 'straight', lanes: 1, length: 300, borderSide: 'none' };
  const pack = (slotPosition?: SlotPosition) => ({
    rules: { width: 200, lanes: 1, laneSpacing: 100 },
    pieces: [{ track: { params: { ...straight, ...(slotPosition ? { slotPosition } : {}) } } }],
  }) as unknown as TrackPack;
  const centred = pack();
  assert.deepEqual(specialsFor(1).map(([type]) => type), ['pit', 'curvedPitLane', 'pitEntry', 'pitExit', 'diamond', 'chicane', 'timing']);
  for (const slotPosition of [
    { version: 1, edge: 'outer', startMm: 35, endMm: 35 },
    { version: 1, edge: 'inner', startMm: 35, endMm: 145 },
  ] as SlotPosition[]) {
    // The pack's own straight really is off-centre and builds that way.
    assert.doesNotThrow(() => validateTrack(pack(slotPosition).pieces[0].track.params));
    for (const [type] of specialsFor(1)) {
      const { params: p } = packSpecialTrack(pack(slotPosition), type);
      if (MOVES.has(type) && slotPosition.startMm === slotPosition.endMm) {
        assert.deepEqual(p.slotPosition, slotPosition, type);
        assert.deepEqual(withoutSlot(p), packSpecialTrack(centred, type).params, type);
      } else {
        assert.equal('slotPosition' in p, false, type);
        assert.deepEqual(p, packSpecialTrack(centred, type).params, type);
      }
      assert.doesNotThrow(() => validateTrack(p), type);
    }
  }
  const timing = packSpecialTrack(pack({ version: 1, edge: 'outer', startMm: 35, endMm: 35 }), 'timing').params;
  withParts(timing, (pieces) => {
    const road = pieces.find((piece) => piece.role === 'road')!.solid;
    for (const x of [-80, 80]) {
      close(high(road, x, 0), timing.height - timing.slotDepth);
      close(high(road, x, 65), timing.height);
      close(high(road, x, -65), timing.height);
    }
  });
});

test('specials do not inherit road connectors placed by hand beside an off-centre slot, unless they keep the slot', () => {
  const straight: TrackParams = {
    ...base, kind: 'straight', lanes: 1, length: 300, width: 100, borderSide: 'both', joint: 'clips',
  };
  delete straight.connectorCounts;
  const road = { startClips: [10], finishClips: [10] },
    border = { sideClips: [0.5] };
  const pack = (params: object) => ({
    rules: { width: 100, lanes: 1, laneSpacing: 100 },
    pieces: [{ track: { params: { ...straight, ...params } } }],
  }) as unknown as TrackPack;
  // Beside a slot 25 mm from the left edge, a clip at 10 mm is clear; on a
  // centred special's slot it would not be.
  const offCentre = { slotPosition: { version: 1, edge: 'outer', startMm: 25, endMm: 25 } };
  assert.doesNotThrow(() => validateTrack({ ...straight, ...offCentre, placements: road }));
  for (const [type] of specialsFor(1)) {
    const { params: p } = packSpecialTrack(pack({ ...offCentre, placements: { ...road, ...border } }), type);
    // Road positions are dropped, border positions stay; a diamond or a pit
    // keeps the slot, and the road positions beside it with it.
    assert.deepEqual(p.placements, MOVES.has(type) ? { ...road, ...border } : border, type);
    const alone = packSpecialTrack(pack({ ...offCentre, placements: road }), type).params;
    if (MOVES.has(type)) assert.deepEqual(alone.placements, road, type);
    else assert.equal('placements' in alone, false, type);
    withParts(alone, (pieces) => assert.ok(pieces.length, type));
    // A centred pack keeps every position, as before.
    assert.deepEqual(packSpecialTrack(pack({ placements: road }), type).params.placements, road, type);
  }
});

test('every special but a diamond and a pit refuses a slot position in plain words, before any lane is laid out', () => {
  const slotPosition = { version: 1, edge: 'outer', startMm: 35, endMm: 35 };
  const refusal = /^Error: Special pieces define their own lanes\. Set Slots on the road to Centred\.$/;
  for (const [type] of SPECIAL_PIECES) {
    const p = { ...params(type), slotPosition };
    if (MOVES.has(type)) {
      assert.doesNotThrow(() => validateSpecialType(p), type);
      assert.doesNotThrow(() => validateTrack(p), type);
      assert.doesNotThrow(() => checkProject({ ...newProject(), track: { params: p, plan: null, sourceName: type } }), type);
      assert.deepEqual(specialTrackParams(type, { ...base, slotPosition }).slotPosition, slotPosition, type);
      // Not moving along it: a diamond or a pit keeps one slot position.
      assert.throws(() => validateTrack({ ...p, slotPosition: { ...slotPosition, endMm: 60 } }),
        new RegExp('^Error: On a ' + (type === 'diamond' ? 'diamond crossing' : 'pit') + ' every slot must be the same distance from the edge at end A and end B\\.$'), type);
      assert.equal('slotPosition' in specialTrackParams(type, { ...base, slotPosition: { ...slotPosition, endMm: 60 } }), false, type);
      continue;
    }
    assert.throws(() => validateSpecialType(p), refusal, type);
    assert.throws(() => validateTrack(p), refusal, type);
    assert.throws(() => checkProject({ ...newProject(), track: { params: p, plan: null, sourceName: type } }), refusal, type);
    assert.doesNotThrow(() => validateSpecialType(params(type)), type);
    // Racing lines are drawn straight from the recipe for previews and print maps.
    if (isRacingPiece(p)) {
      assert.throws(() => validateRacingPiece(p), refusal, type);
      assert.throws(() => racingPath(p), refusal, type);
    }
    // One lane or two, the special made from these values drops the key.
    assert.equal('slotPosition' in specialTrackParams(type, { ...base, slotPosition }), false, type);
  }
  // A plain piece is not this function's business.
  assert.doesNotThrow(() => validateSpecialType({ ...base, kind: 'straight', lanes: 1, slotPosition }));
});

test('specials from a multi-lane pack whose straight moves its slots are centred, keep border positions and drop road ones; a diamond or a pit keeps slots that stay put', () => {
  const straight: TrackParams = { ...base, kind: 'straight', length: 300, borderSide: 'both', joint: 'clips', laneSpacing: 65 };
  delete straight.connectorCounts;
  const pack = (params: object) => ({
    rules: { width: 200, lanes: 2, laneSpacing: 65 },
    pieces: [{ track: { params: { ...straight, ...params } } }],
  }) as unknown as TrackPack;
  const road = { startClips: [0], finishClips: [0] }, border = { sideClips: [0.5] };
  const centred = pack({});
  for (const slotPosition of [
    { version: 1, edge: 'outer', startMm: 35, endMm: 35 },
    { version: 1, edge: 'inner', lanes: [{ startMm: 35, endMm: 95 }, { startMm: 105, endMm: 165 }] },
  ] as SlotPosition[]) {
    // The pack's straight really carries the slots where they were typed.
    assert.doesNotThrow(() => validateTrack(pack({ slotPosition }).pieces[0].track.params));
    const stays = (slotPosition.lanes ?? [slotPosition]).every((e) => e.startMm === e.endMm);
    for (const [type] of specialsFor(2)) {
      const kept = stays && MOVES.has(type);
      const { params: p } = packSpecialTrack(pack({ slotPosition, placements: { ...road, ...border } }), type);
      assert.equal('slotPosition' in p, kept, type);
      assert.deepEqual(p.placements, kept ? { ...road, ...border } : border, type);
      const alone = packSpecialTrack(pack({ slotPosition }), type).params;
      assert.deepEqual(kept ? withoutSlot(alone) : alone, packSpecialTrack(centred, type).params, type);
      assert.doesNotThrow(() => validateTrack(alone), type);
    }
  }
  // A special handed a lane list refuses it like any other slot position; a
  // diamond or a pit takes one that stays put.
  const lanes = { version: 1, edge: 'outer', lanes: [{ startMm: 35, endMm: 35 }, { startMm: 120, endMm: 120 }] };
  for (const [type] of SPECIAL_PIECES)
    if (MOVES.has(type)) assert.doesNotThrow(() => validateTrack({ ...params(type), slotPosition: lanes }), type);
    else
      assert.throws(() => validateTrack({ ...params(type), slotPosition: lanes }),
        /^Error: Special pieces define their own lanes\. Set Slots on the road to Centred\.$/, type);
  const timing = packSpecialTrack(pack({ slotPosition: lanes }), 'timing').params;
  withParts(timing, (pieces) => {
    const solid = pieces.find((piece) => piece.role === 'road')!.solid;
    // Centred 65 mm lanes, not the 35 and 120 mm slots of the pack's straight.
    for (const x of [-80, 80]) {
      close(high(solid, x, 32.5), timing.height - timing.slotDepth);
      close(high(solid, x, -32.5), timing.height - timing.slotDepth);
      close(high(solid, x, 65), timing.height);
    }
  });
});

test('All six pack recipes round-trip and produce printable border STLs and route maps', () => {
  const engine = createEngine(wasm);
  try {
    for (const [type] of SPECIAL_PIECES) {
      const project = newProject();
      project.track = { params: params(type), plan: null, sourceName: type };
      const loaded = checkProject(JSON.parse(JSON.stringify(project)));
      assert.deepEqual(
        loaded.track.params.special,
        project.track.params.special,
      );
      const parts = engine.build(loaded);
      assert.ok(
        parts.some((part) => part.role === 'border'),
        type,
      );
      const kit = unzipSync(engine.kit());
      const wiring = strFromU8(kit['Conductor map.svg']);
      assert.match(wiring, /<polyline/);
      if (type === 'pit') {
        assert.match(wiring, /main island/);
        assert.match(wiring, /pit island/);
        assert.match(wiring, /Underside feed/);
        assert.match(wiring, /Rings · solder access/);
        assert.match(strFromU8(kit['Assembly notes.txt']), /feed the wire through the hole/);
        assert.ok(
          Object.keys(kit).some((name) => /^parts\/V.*\.stl$/.test(name)),
        );
      }
      if (type === 'hairpin') assert.match(wiring, /Underside jumper/);
      assert.ok(strFromU8(kit['Assembly notes.txt']).length > 50);
      const file = Object.keys(kit).find(
        (name) => name.startsWith('parts/T') && name.endsWith('.stl'),
      );
      const solid = parseSTL(wasm, kit[file!]);
      try {
        assert.ok(solid.volume() > 0);
        close(solid.boundingBox().min[2], 0);
      } finally {
        solid.delete();
      }
      if (['diamond', 'hairpin'].includes(type)) {
        const coupon = parseSTL(
          wasm,
          engine.crossingSample(loaded.track.params),
        );
        try {
          assert.ok(coupon.volume() > 0);
          assert.ok(
            coupon.boundingBox().max[0] - coupon.boundingBox().min[0] < 160,
          );
        } finally {
          coupon.delete();
        }
      }
    }
  } finally {
    engine.dispose();
  }
});

test('the pit kit maps island slots and running-braid wire holes to the correct driver on both sides', () => {
  const p = params('pit');
  Object.assign(p.special, { side: 'both', pitContactMode: 'braid', pitContactLength: 1.2 });
  const project = newProject();
  project.track.params = p;
  const engine = createEngine(wasm);
  try {
    engine.build(project);
    const kit = unzipSync(engine.kit());
    const map = strFromU8(kit['Conductor map.svg']);
    for (const driver of [1, 2]) {
      for (const side of ['L', 'R']) {
        const rail = 'Lane ' + driver + ' · ' + side;
        assert.equal(map.split('<title>Braid pass-through · ' + rail + '</title></polygon>').length - 1, 2);
        assert.equal(map.split('<title>Solder access below braid · ' + rail + '</title></circle>').length - 1, 2);
      }
    }
    const notes = strFromU8(kit['Assembly notes.txt']);
    assert.match(notes, /Fold each tail down through its slot and back under the island/);
    assert.match(notes, /underside of the continuous braid/);
    assert.match(notes, /Connect L to L and R to R for the same driver/);
  } finally {
    engine.dispose();
  }
});
