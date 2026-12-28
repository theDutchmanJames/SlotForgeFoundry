import assert from 'node:assert/strict';
import test from 'node:test';
import { offroadStart, OFFROAD_KEYS } from '../src/geometry/offroad.ts';
import { packEndStopTrack, packPowerFeedTrack, packSpecialTrack } from '../src/pack-specials.ts';
import { ALL_SPECIAL_PIECES } from '../src/special-pieces.ts';
import type { TrackPack } from '../src/library-database.ts';
import { defaultTrack, validateTrack } from '../src/track.ts';
import { packOffroadParams } from '../src/track-pack-rules.ts';
import { HILL_TYPES } from '../src/geometry/offroad.ts';

const dunes = { ...defaultTrack(), kind: 'straight', length: 200, ...offroadStart('dunes', 'flow') };
const rules = { width: 140, lanes: 2, laneSpacing: 65, r1InnerRadius: 200, angle: 45 };

test('a special piece made from an off-road straight has a plain road', () => {
  const pack = { rules, pieces: [{ track: { params: dunes, plan: null } }] } as unknown as TrackPack;
  for (const [type] of ALL_SPECIAL_PIECES) {
    const p = packSpecialTrack(pack, type).params as unknown as Record<string, unknown>;
    assert.deepEqual(OFFROAD_KEYS.filter((key) => p[key] !== undefined), [], type);
  }
});
test('so have the end stop and the power feed of the pack', () => {
  const pack = { rules, pieces: [{ track: { params: dunes, plan: null } }] } as unknown as TrackPack;
  for (const { params } of [packEndStopTrack(pack), packPowerFeedTrack(pack)]) {
    assert.equal(params.offroadKind, undefined);
    validateTrack(params);
  }
});
test('a hill as the rule of a pack: lower on a short straight, none where it does not fit', () => {
  for (const type of HILL_TYPES)
    for (const length of [45, 60, 80, 100, 130, 200, 400]) {
      const rule = { ...offroadStart(type === 'road' ? 'dunes' : 'cross', type), offroadHill: 12 }, piece = { ...defaultTrack(), kind: 'straight', length };
      const got = packOffroadParams(rule, piece) as Partial<typeof rule>;
      assert.doesNotThrow(() => validateTrack({ ...piece, ...got }), type + ' ' + length);
      if (length === 45) assert.equal(got.offroadKind, undefined);
      if (length === 400) assert.equal(got.offroadHill, 12);
    }
});
