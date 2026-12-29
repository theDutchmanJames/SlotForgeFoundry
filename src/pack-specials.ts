// The special pieces a track pack can offer, built from its rules. Track Set's
// specials shelf and the Planner's Specials tab both read them from here.
import { defaultTrack, validateTrack } from './track.ts';
import { OFFROAD_KEYS } from './geometry/offroad.ts';
import { DIGITAL_SPECIALS, SINGLE_LANE_SPECIALS, SPECIAL_PIECES, specialTrackParams } from './special-pieces.ts';
import type { TrackPack } from './library-database.ts';

// Short names for tiles; the piece itself keeps the full name.
export const SPECIAL_SHORT_NAMES = Object.freeze({
  hairpin: 'Hairpin',
  r0Crossover: 'R0 crossover',
  crossover: 'Crossover',
  curvedCrossover: 'Curved crossover',
  pit: 'Pit lane',
  curvedPitLane: 'Curved pit lane',
  pitEntry: 'Pit entry',
  pitExit: 'Pit exit',
  diamond: 'Diamond',
  duel: 'Duel',
  chicane: 'Chicane',
  timing: 'Timing',
  turnout: 'Turnout',
  laneChange: 'Lane change',
  curvedLaneChange: 'Curved change',
  crossLaneChange: 'X change',
  hairpinLaneChange: 'Hairpin change',
  powerFeed: 'CU feed',
  curvedPit: 'Curved pit',
  digitalPit: 'Digital pit',
  lapSensor: 'Lap sensor',
  joker: 'Joker lap',
});

// The hairpins, the crossovers and the duel cross or race two lanes, so they need two.
export const TWO_LANE_ONLY = new Set(['hairpin', 'r0Crossover', 'crossover', 'curvedCrossover', 'duel']);

export function specialsFor(lanes: number) {
  return SPECIAL_PIECES.filter(([type]) => !TWO_LANE_ONLY.has(type) || lanes === 2);
}

// The shelf of a single-lane pack, in Track Set and in the Planner, also
// offers the pieces made for one lane; a pack of two lanes or more the
// digital ones.
export function shelfSpecialsFor(lanes: number, collection?: TrackPack) {
  return [...specialsFor(lanes), ...(lanes === 1 ? SINGLE_LANE_SPECIALS : DIGITAL_SPECIALS.filter(([type]) => !collection || canMake(collection, type)))];
}

// A digital piece needs room between the lanes for its crossing or its pit:
// a pack whose lanes are too close together is not offered it.
function canMake(collection: TrackPack, type: string) {
  try {
    validateTrack(packSpecialTrack(collection, type).params);
    return true;
  } catch {
    return false;
  }
}

// The Planner also offers an end stop with the specials: the pack's
// shortest plain straight with its slots stopped short of end B.
export const END_STOP = 'endstop';
export function packEndStopTrack(collection: TrackPack) {
  const straights = collection.pieces
    .map((p) => p.track)
    .filter((track) => track.params.kind === 'straight' && !track.params.special && !track.params.endStop);
  const base = straights.sort((a, b) => a.params.length - b.params.length)[0] ?? {
    params: {
      ...defaultTrack(),
      kind: 'straight',
      width: collection.rules.width,
      lanes: collection.rules.lanes,
      laneSpacing: collection.rules.laneSpacing,
    },
    plan: null,
  };
  const track = structuredClone(base);
  Object.assign(track.params, { endStop: true, segments: 1, borderSegments: 1 });
  delete track.params.startingGrid;
  // The buffer and the wires need a plain road.
  for (const key of OFFROAD_KEYS) delete track.params[key];
  return track;
}

// The Control Unit feed: the pack's plain straight, with braid openings on
// every strip of every lane in its middle, where the wires from a digital
// Control Unit or powerbase are soldered on. Not a special: any number of
// them can be laid.
export const POWER_FEED = 'powerFeed';
export function packPowerFeedTrack(collection: TrackPack) {
  const track = packEndStopTrack(collection);
  delete track.params.endStop;
  Object.assign(track.params, { braidFeedSide: 'both', braidFeedLane: 0, braidFeedStations: [0.5] });
  return track;
}

// A special piece on the pack's rules, taken from its first plain straight.
export function packSpecialTrack(collection: TrackPack, type: string) {
  if (type === END_STOP) return packEndStopTrack(collection);
  if (type === POWER_FEED) return packPowerFeedTrack(collection);
  const base =
    collection.pieces.find(
      (p) => p.track.params.kind === 'straight' && !p.track.params.special,
    )?.track.params ??
    collection.pieces[0]?.track.params ??
    // An empty pack: its rules on the default piece, never the piece that
    // happens to be open in Track Set.
    defaultTrack();
  return {
    params: specialTrackParams(type, {
      ...base,
      ...collection.rules.trackside,
      ...collection.rules.markings,
      width: collection.rules.width,
      lanes: collection.rules.lanes,
      laneSpacing: collection.rules.laneSpacing,
    }, collection.rules),
    plan: null,
  };
}
