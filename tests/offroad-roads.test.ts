import test from 'node:test';
import { CORNER, surface, check } from './offroad-checks.ts';

test('other roads: lanes, segments, a patch, a strip, a squeeze, joints and ribs', () => {
  const clips = { joint: 'clips' };
  for (const [name, more] of Object.entries({
    'one lane': { lanes: 1, width: 80 },
    'four lanes': { ...CORNER, radius: 400, lanes: 4, width: 270, offroadBanks: 'both' },
    'two segments with clips': { ...clips, length: 300, segments: 2, offroadBanks: 'both' },
    'a corner in two with tabs': { ...CORNER, joint: 'tabs', segments: 2, offroadBanks: 'both' },
    'a patch over a seam': { segments: 2, offroadRun: 'patch', offroadLength: 80 },
    'a patch at the end': { offroadRun: 'patch', offroadLength: 50, offroadAt: 100 },
    'a strip': { offroadWidth: 'strip', offroadStrip: 14 },
    'one side of one lane': { offroadLanes: '2', offroadWheels: 'outer' },
    'a squeeze': { laneAdjustment: { version: 1, mode: 'squeeze', anchor: 'centre', spacingMm: 45 }, offroadBanks: 'both' },
    'a squeeze that joins two strips': { laneAdjustment: { version: 1, mode: 'squeeze', anchor: 'centre', spacingMm: 40 }, offroadWidth: 'strip', offroadStrip: 16 },
    'braid feeds': { braidFeedSide: 'both', braidFeedStations: [0.25, 0.5, 0.75] },
    'barriers': { tracksideSide: 'both' },
    'borders and barriers': { borderSide: 'both', tracksideSide: 'both', offroadBanks: 'both' },
    'raised braid': { braidStyle: 'raised' },
    'thick pins': { offroadPin: 5, offroadHeight: 8, offroadPinLength: 20 },
    'painted lines with a groove': { whiteLineRoad: 'both', whiteLineGroove: true, hollow: false },
  })) {
    check(surface('dunes', 'flow', more), name);
    if (name !== 'thick pins') check(surface('rocky', 'bed', more), name);
  }
});
