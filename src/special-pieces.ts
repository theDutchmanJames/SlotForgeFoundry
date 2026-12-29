import { TEXTURE_KEYS } from './geometry/road-texture.ts';
import { OFFROAD_KEYS } from './geometry/offroad.ts';
import { racingPlan, isRacingPiece, r0Segments, type RacingPiece } from './special-racing.ts';
import { PIT_BOX, PIT_OPEN_RUN, gentlePitTransition, pitExitOnly, pitLengthFor, pitOnRoad, pitOpen, pitRoadWidth, validateSpecialJunction } from './geometry/special-junction-layout.ts';
import { hairpinWireProfile } from './geometry/special-racing-tools.ts';
import {
  diamondJumperSize,
  specialJunctionPlan,
} from './geometry/special-junction-layout.ts';
import { timingPlan } from './geometry/timing-straight.ts';
import { PIT_MOTOR_DEFAULTS } from './geometry/pit-motor-settings.ts';
import { pitActuatorSpec } from './geometry/pit-turnout.ts';
import { PIT_CONTACT_DEFAULTS } from './geometry/pit-braids.ts';
import { pitGridLayout } from './geometry/starting-grid.ts';
import { hasSlotPosition, slotVaries } from './slot-position.ts';
import {
  TURNOUT_INSERT,
  turnoutDefaultShape,
  turnoutDefaults,
  turnoutHasBlade,
  turnoutModeName,
  turnoutSettings,
} from './geometry/turnout-layout.ts';
import { TURNOUT_DRIVE } from './geometry/turnout-drive.ts';
import { LANE_CHANGE_DEFAULTS, laneChangeBraids, laneChangeLayout, laneChangeLength, laneChangeSettings } from './geometry/lane-change.ts';
import { ALTERNATING, alternatingLayout } from './geometry/turnout-alternating.ts';
import { ROCKER, rockerLayout } from './geometry/turnout-rocker.ts';
import { turnoutLayout } from './geometry/turnout-layout.ts';
import type { TrackParams } from './track.ts';
import type { TimingPiece } from './geometry/timing-straight.ts';
import type { Jumper } from './geometry/pit-braids.ts';
import type { JunctionPiece } from './geometry/special-junction-paths.ts';
import type { PitGridMark, TrackPiece } from './geometry/import-track.ts';

/** The settings of a special piece: which special it is, and the settings each kind reads. */
export interface SpecialSettings {
  type: string;
  preset?: string;
  side?: string;
  crossingAt?: number;
  crossingAngle?: number;
  isolation?: number;
  apex?: number;
  offset?: number;
  hand?: string;
  entryRadius?: number;
  exitRadius?: number;
  detector?: string;
  sensorSize?: number;
  swapLength?: number;
  stripLength?: number;
  pitOffset?: number;
  pitWhiteLine?: boolean;
  pitCrossingStyle?: string;
  // A pit piece's ends: 'both' (the default), or an open 'entry' or 'exit'.
  pitEnds?: string;
  pitTransition?: number;
  pitShape?: number;
  pitBendTarget?: number;
  pitContactMode?: string;
  pitContactLength?: number;
  pitGrid?: PitGridMark;
  turnoutPosition?: string;
  turnoutMode?: string;
  turnoutAngle?: number;
  turnoutRadius?: number;
  turnoutPlay?: number;
  motorMount?: boolean;
  motorStroke?: number;
  changeLayout?: string;
  fromLane?: number;
  crossingLength?: number;
  passLength?: number;
  irSensor?: boolean;
  sensorLead?: number;
  driveBelow?: boolean;
  actuatorThrow?: number;
  braidStart?: number;
  braidEnd?: number;
}
/** A track piece that is a special. */
export type SpecialPiece = TrackParams & { special: SpecialSettings };
const fmtMm = (n: number) => String(Number(n.toFixed(2)));

// A flipper worked from under the baseboard by a twin-coil point motor or a servo.
function belowNotes(p: SpecialPiece) {
  const throwMm = fmtMm(p.special.actuatorThrow ?? 6);
  return [
    'Print the baseboard template flat. Lay it on the baseboard where the piece will go, its edges on the road’s edges and its notches at the flipper’s toe, and mark the slot. Cut the slot through the baseboard, then lay the piece.',
    `Fix the point motor or servo under the baseboard so its pin, or a wire from its horn, comes up through the slot into the crank eye from below. The eye moves only a little; with ${throwMm} mm of throw, link it with a spring wire (an omega loop) so the blade rests firmly against each stop without straining it.`,
    'A twin-coil point motor works from two momentary buttons, or a passing-contact switch: never leave a coil powered. A capacitor discharge unit gives it a stronger pulse and protects its coils.',
    'A servo needs a control signal: a two-position servo board with a button or switch, a servo tester, or your digital electronics. Set its two end positions so the blade just reaches each stop.',
  ];
}
/** A list of paths: each a list of [x, y] points. */
type Paths = number[][][];
/** What the preview of a special draws: its outlines, lanes and the details of its kind. */
export interface SpecialPlan {
  outlines: Paths;
  borders?: Paths;
  lanes: Paths;
  details?: Paths;
  conductors?: unknown[];
  jumpers?: Jumper[];
  turnouts?: { side: string; outline: number[][]; guide: number[][] }[];
  pitWhiteLines?: Paths;
  pitWhiteLineGrooves?: Paths;
  pitGrid?: { paint: Paths; grooves: Paths };
  sensors?: Paths;
}
/** What specialPreview reads of the plan of a diamond, pit or turnout. */
interface JunctionPlan {
  outlinePaths: Paths;
  borderPaths: Paths;
  lanePaths: Paths;
  detailPaths: Paths;
  conductors: unknown[];
  jumpers: Jumper[];
  turnouts: { side: string; outline: number[][]; guide: number[][] }[];
  pitWhiteLines?: Paths;
  pitWhiteLineGrooves?: Paths;
  sensors?: Paths;
}
/** The pack's design rules a turnout is made to. */
type PackRules = Parameters<typeof turnoutDefaults>[1];

// The specials every pack can make, whatever its lane count allows.
export const SPECIAL_PIECES = Object.freeze([
  ['hairpin', 'Double-crossover hairpin'],
  ['r0Crossover', 'R0 Crossover'],
  ['crossover', 'Lane crossover'],
  ['curvedCrossover', 'Lane crossover in a corner'],
  ['pit', 'Single-lane pit'],
  ['curvedPitLane', 'Pit lane in a curve'],
  ['pitEntry', 'Pit entry'],
  ['pitExit', 'Pit exit'],
  ['diamond', 'Flat diamond crossing'],
  ['duel', 'Late-apex duel'],
  ['chicane', 'Bus-stop chicane'],
  ['timing', 'Timing straight'],
]);
// Specials for a road with one lane only. They are kept apart from the list
// above because they cannot be made from a multi-lane pack.
export const SINGLE_LANE_SPECIALS = Object.freeze([['turnout', 'Turnout']]);
// Specials for a digital track, where every lane carries the same supply and
// a car can be sent into another lane. They need two lanes or more.
export const DIGITAL_SPECIALS = Object.freeze([
  ['laneChange', 'Lane change'],
  ['curvedLaneChange', 'Lane change in a curve'],
  ['crossLaneChange', 'Double lane change (X)'],
  ['hairpinLaneChange', 'Lane change in a hairpin'],
  ['digitalPit', 'Digital pit lane'],
  ['curvedPit', 'Digital pit lane in a curve'],
  ['lapSensor', 'Lap and start sensor'],
  ['joker', 'Joker lap'],
  ['powerFeed', 'Control Unit feed'],
]);
// Pieces made from another special: which one, and what they set on it.
const PRESETS: Record<string, { type: string; settings: (p: TrackParams) => Partial<SpecialSettings> }> = {
  // The road is made a curve in specialTrackParams. On a curve a pushrod
  // cannot pass under a border, so the flipper starts with its motor.
  curvedPitLane: { type: 'pit', settings: () => ({ motorMount: true, motorStroke: TURNOUT_DRIVE.stroke }) },
  // A pit lane that leaves the road and runs on out of the piece as a road of
  // its own, and one that comes in that way and joins the road.
  pitEntry: { type: 'pit', settings: () => ({ pitEnds: 'entry' }) },
  pitExit: { type: 'pit', settings: () => ({ pitEnds: 'exit' }) },
  digitalPit: { type: 'pit', settings: () => ({ irSensor: true, sensorSize: 3.2, sensorLead: 40, motorMount: true, motorStroke: TURNOUT_DRIVE.stroke }) },
  // The road is made a curve in specialTrackParams.
  curvedPit: { type: 'pit', settings: () => ({ irSensor: true, sensorSize: 3.2, sensorLead: 40, motorMount: true, motorStroke: TURNOUT_DRIVE.stroke }) },
  // A longer way round that each car takes once: a pit lane well out from the road.
  joker: {
    type: 'pit',
    settings: (p) => ({ irSensor: true, sensorSize: 3.2, sensorLead: 40, motorMount: true, motorStroke: TURNOUT_DRIVE.stroke,
      pitOffset: Math.max(120, 2 * p.laneSpacing), pitWhiteLine: false }),
  },
  lapSensor: { type: 'timing', settings: () => ({ detector: 'ir', sensorSize: 3.2 }) },
  // The road is made a curve in specialTrackParams.
  curvedLaneChange: { type: 'laneChange', settings: () => ({}) },
  hairpinLaneChange: { type: 'laneChange', settings: () => ({}) },
  // The road is made a curve in specialTrackParams.
  curvedCrossover: { type: 'crossover', settings: () => ({}) },
  // Both lanes cross at once, in an X: worked from under the baseboard,
  // since a motor under the road needs a much longer crossing there.
  crossLaneChange: { type: 'laneChange', settings: () => ({ changeLayout: 'cross', motorMount: false, driveBelow: true }) },
};
/** Whether a shelf entry, or a piece's special, is a digital one. */
export const isDigitalSpecial = (type: string | undefined) => DIGITAL_SPECIALS.some(([id]) => id === type);
/** The badge that marks a digital piece on its tile or button. */
export const DIGITAL_BADGE = '<span class="digital-badge" title="For digital track">Digital</span>';
/** The special a shelf entry makes: a preset's own special, or the entry itself. */
export const specialBaseType = (type: string) => PRESETS[type]?.type ?? type;
/** The shelf entry a piece was made from: its preset, or its special. */
export const specialShelfType = (special: { type: string; preset?: string } | undefined) => special?.preset ?? special?.type;
export const ALL_SPECIAL_PIECES = Object.freeze([
  ...SPECIAL_PIECES,
  ...SINGLE_LANE_SPECIALS,
  ...DIGITAL_SPECIALS,
]);
export const specialPieceName = (type: string) =>
  ALL_SPECIAL_PIECES.find(([id]) => id === type)?.[1] ?? '';

export const specialKind = (type: string) =>
  type === 'hairpin' || type === 'r0Crossover' || type === 'duel' ? 'curve' : 'straight';

// rules: the pack's design rules, when the piece is made from a pack.
export function specialDefaults(type: string, p: TrackParams, rules?: PackRules): SpecialSettings {
  const preset = PRESETS[type];
  if (preset) return { ...specialDefaults(preset.type, p, rules), ...preset.settings(p), preset: type };
  switch (type) {
    case 'turnout':
      return turnoutDefaults(p, rules);
    case 'laneChange':
      return { type, ...LANE_CHANGE_DEFAULTS };
    case 'hairpin':
      return { type, crossingAt: 0.25, isolation: 2 };
    case 'r0Crossover':
    case 'crossover':
      return { type, isolation: 2 };
    case 'pit':
      return {
        type,
        side: 'left',
        pitOffset: Math.max(40, p.laneSpacing),
        pitWhiteLine: false,
        pitCrossingStyle: 'solid',
        turnoutPosition: 'main',
        ...PIT_CONTACT_DEFAULTS,
        ...PIT_MOTOR_DEFAULTS,
      };
    case 'diamond':
      return { type, crossingAngle: 90, isolation: 1.5 };
    case 'duel':
      return { type, apex: 0.62 };
    case 'chicane':
      return {
        type,
        offset: 150,
        entryRadius: Math.max(280, 1.4 * p.width),
        exitRadius: Math.max(330, 1.65 * p.width),
        hand: 'left',
      };
    case 'timing':
      return { type, detector: 'optical', sensorSize: 3.2, stripLength: 38 };
    default:
      throw Error('Choose an available special track piece.');
  }
}

export function specialTrackParams(shelfType: string, base: TrackParams, rules?: PackRules) {
  const type = specialBaseType(shelfType);
  const p: TrackParams = {
    ...base,
    kind: specialKind(type),
    special: specialDefaults(shelfType, base, rules),
    segments: 1,
    borderSegments: 1,
  };
  delete p.laneAdjustment;
  // A road surface texture is for plain straights and corners: a special made
  // from a textured straight starts with a plain road.
  for (const key of TEXTURE_KEYS) delete p[key];
  // So is an off-road surface.
  for (const key of OFFROAD_KEYS) delete p[key];
  // The pack's plain straight may carry its slot off-centre. A diamond or a
  // pit keeps it when it is the same at both ends, so it joins the
  // straights. Any other special lays out its own lanes about the road
  // centre, so road connectors placed by hand beside that slot do not carry
  // over: the special gets standard rows.
  // A pit on a curve lays its lanes out about the centre line, like the other curved specials.
  const keepSlot = hasSlotPosition(p) && !slotVaries(p) && ['diamond', 'pit'].includes(type) &&
    shelfType !== 'curvedPit' && shelfType !== 'curvedPitLane';
  if (p.slotPosition && p.placements && !keepSlot) {
    const placements = Object.fromEntries(
      Object.entries(p.placements).filter(([key]) => !/^(start|seam|finish)(Tabs|Clips)$/.test(key)),
    );
    if (Object.keys(placements).length) p.placements = placements;
    else delete p.placements;
  }
  if (!keepSlot) delete p.slotPosition;
  delete p.startingGrid;
  delete p.curveGridRadius;
  if (type === 'hairpin' || type === 'duel') {
    p.radius = Math.max(type === 'hairpin' ? 330 : 460, 1.65 * p.width);
    p.angle = type === 'hairpin' ? 180 : 112;
  } else if (type === 'crossover') {
    // Long enough for the lanes to cross at about 45 degrees: a whole number
    // of the pack's own straights, so it takes their place in a layout.
    const need = 3.5 * p.laneSpacing;
    if (shelfType === 'curvedCrossover') {
      const radius = (Number.isFinite(rules?.r1InnerRadius) ? rules!.r1InnerRadius : 200) + 1.5 * p.width;
      const step = Number.isFinite(rules?.angle) && rules!.angle >= 1 ? rules!.angle : 15;
      Object.assign(p, { kind: 'curve', radius, angle: Math.min(180, Math.ceil((need / radius) * (180 / Math.PI) / step - 1e-9) * step) });
    } else {
      const step = base.kind === 'straight' && !base.special && base.length >= 20 ? base.length : 50;
      p.length = Math.ceil(need / step - 1e-9) * step;
    }
  } else if (type === 'chicane') p.length = Math.max(1200, 5 * p.width);
  else if (shelfType === 'joker') p.length = Math.max(900, 4.5 * p.width);
  else if (type === 'pit') {
    p.length = Math.max(600, 3 * p.width);
    // An open pit lane leaves as a one-lane road of its own beside the main
    // road, measured on centred lanes: an off-centre slot changes nothing else.
    if (p.special!.pitEnds === 'entry' || p.special!.pitEnds === 'exit') {
      const centred = { ...p, slotPosition: undefined };
      p.special = { ...p.special!, pitOffset: Math.max(p.special!.pitOffset!, pitRoadWidth(centred as never, 1)) };
    }
    if (shelfType === 'curvedPit' || shelfType === 'curvedPitLane') {
      // The pit on the outside of the pack's second corner, sweeping as many
      // of its corners' angles as the pit's length needs along the centre line.
      const radius = (Number.isFinite(rules?.r1InnerRadius) ? rules!.r1InnerRadius : 200) + 1.5 * p.width;
      const step = Number.isFinite(rules?.angle) && rules!.angle >= 1 ? rules!.angle : 15;
      const need = (p.length / radius) * (180 / Math.PI);
      Object.assign(p, { kind: 'curve', radius, angle: Math.min(180, Math.ceil(need / step - 1e-9) * step) });
    }
  }
  else if (type === 'r0Crossover') {
    // Half a circle, each lane on a radius of 0.6 road widths, so the two ends
    // lie side by side on one straight edge with a little plate between them.
    // Three slices, so the crossing at the top lies whole in the middle one.
    Object.assign(p, { radius: Math.round(0.6 * p.width), angle: 180 });
    if (p.borderSide === 'inner') p.borderSide = 'none';
    else if (p.borderSide === 'both') p.borderSide = 'outer';
    // As many slices as it takes to fit the plate, the crossing whole in the middle one.
    try {
      p.segments = r0Segments(p as RacingPiece);
    } catch {
      // A pack the crossover cannot be made from keeps one piece; building it says why.
    }
  }
  else if (type === 'diamond') p.length = Math.max(440, 2.2 * p.width);
  else if (type === 'laneChange') {
    // The crossing bends no tighter than the inside of the pack's tightest
    // corner, and is at least a third of a metre long.
    const bend = Math.max(150, Number.isFinite(rules?.r1InnerRadius) ? rules!.r1InnerRadius : 0);
    const crossingLength = Math.max(LANE_CHANGE_DEFAULTS.crossingLength, Math.ceil(Math.sqrt(6 * p.laneSpacing * bend) / 10) * 10);
    p.special = { ...p.special!, crossingLength };
    p.length = laneChangeLength(p as SpecialPiece);
    if (shelfType === 'hairpinLaneChange') {
      // Half a turn, on the radius a hairpin has.
      Object.assign(p, { kind: 'curve', radius: Math.max(330, 1.65 * p.width), angle: 180 });
    } else if (shelfType === 'curvedLaneChange') {
      // On the pack's second corner, sweeping as many of its corners' angles
      // as the crossings need along the centre line.
      const width = p.width;
      const radius = (Number.isFinite(rules?.r1InnerRadius) ? rules!.r1InnerRadius : 200) + 1.5 * width;
      const step = Number.isFinite(rules?.angle) && rules!.angle >= 1 ? rules!.angle : 15;
      const need = (p.length / radius) * (180 / Math.PI);
      Object.assign(p, { kind: 'curve', radius, angle: Math.min(180, Math.ceil(need / step - 1e-9) * step) });
    }
  } else if (type === 'turnout') {
    // A turnout is a bare road for now: no borders, barriers or road markings,
    // and no extra braid openings of its own.
    Object.assign(p, {
      borderSide: 'none',
      tracksideSide: 'none',
      whiteLineRoad: 'none',
      whiteLineBorder: 'none',
      roadCentreLine: 'none',
      roadKerbSide: 'none',
      kerbEdge: 'none',
      braidFeedSide: 'none',
    });
    delete p.borderEnds;
    const shape = turnoutDefaultShape(p as SpecialPiece, base.kind === 'straight' && !base.special ? base.length : undefined, rules);
    p.length = shape.length;
    p.special = { ...p.special!, turnoutAngle: shape.turnoutAngle };
  } else p.length = Math.max(200, p.width);
  // A pit lane moves out and back in one gentle bend, no tighter than the
  // inside of the pack's tightest corner. The pit grows to fit it, a curve
  // by whole corners of the pack.
  if (type === 'pit') {
    const bend = Math.max(150, Number.isFinite(rules?.r1InnerRadius) ? rules!.r1InnerRadius : 200);
    // The transition is left empty, so it is chosen to fit as the pit is set:
    // the pit grows here to make room for a smooth one, on a curve one smooth
    // on either side of it.
    p.special = { ...p.special!, pitShape: 2, pitBendTarget: bend };
    const transition = Math.max(...(p.kind === 'curve' ? ['left', 'right'] : [p.special.side]).map((side) =>
      gentlePitTransition({ ...p, special: { ...p.special!, side } } as never, bend)));
    const open = p.special.pitEnds === 'entry' || p.special.pitEnds === 'exit';
    const need = pitLengthFor(transition, p.special.pitEnds, open ? PIT_OPEN_RUN : PIT_BOX);
    if (p.kind === 'curve') {
      const step = Number.isFinite(rules?.angle) && rules!.angle >= 1 ? rules!.angle : 15;
      const sweep = (need / p.radius) * (180 / Math.PI);
      if (sweep > p.angle) p.angle = Math.min(180, Math.ceil(sweep / step - 1e-9) * step);
    } else p.length = Math.max(p.length, need);
  }
  // A digital piece, or a pit on a curve, starts with its motor under the
  // road; where the island beside the flipper is too narrow for it, with the
  // pushrod instead, or on a curve, where no pushrod passes under a border,
  // worked from under the baseboard.
  if (p.special?.motorMount && (type === 'laneChange' || type === 'pit')) {
    try {
      validateSpecialJunction(p as never);
    } catch {
      p.special = { ...p.special, motorMount: false, ...(type === 'pit' && p.kind === 'curve' ? { driveBelow: true } : {}) };
    }
  }
  return p;
}

// How to try the Rocker insert, and what a car's guide has to reach.
function rockerCheck(p: SpecialPiece) {
  const rk = rockerLayout(p, turnoutLayout(p));
  const mm = (n: number) => String(Number(n.toFixed(1)));
  return (
    'With the piece on the table, push the heel of the blade, behind its pivot, back flush with the wall of the slot it stands into, with a small screwdriver as a guide would. ' +
    'The blade must rock over and click into place, and the heel must then stand into the other slot. Do it a few times both ways before a car runs. ' +
    'The heel stands ' + mm(ROCKER.out) + ' mm into the slot at its tip, up to ' + mm(p.height - rk.z.heelTop) + ' mm below the road surface: a car’s guide must reach deeper than that and be no thicker than ' +
    mm(p.slotWidth - ROCKER.out - 0.1) + ' mm, so it can push the heel back. Each car changes the way for the next one; the first car goes the way the blade is set.'
  );
}

// How to try the Alternating insert, and what a car's guide has to reach.
function alternatingCheck(p: SpecialPiece) {
  const alt = alternatingLayout(p, turnoutLayout(p));
  const mm = (n: number) => String(Number(n.toFixed(1)));
  return (
    'With the piece on the table, push the trip that stands out of a slot wall back flush with a small screwdriver, as a guide would. ' +
    'The blade must turn over and click into place, and the trip in the other slot must come out. Do it a few times both ways before a car runs. ' +
    'The trips stand about ' + mm(ALTERNATING.out) + ' mm into the slot, from ' + mm(p.height - alt.z.top) + ' to ' + mm(p.height - alt.z.nose) +
    ' mm below the road surface: a car’s guide must reach deeper than ' + mm(p.height - alt.z.top) + ' mm and be no thicker than ' +
    mm(p.slotWidth - ALTERNATING.out - 0.1) + ' mm, so it can push the trip back. Each car changes the way for the next one; the first car goes the way the blade is set.'
  );
}

export function validateSpecialType(p: TrackParams) {
  if (p.special === undefined) return;
  if (!p.special || !ALL_SPECIAL_PIECES.some(([id]) => id === p.special!.type))
    throw Error('This track contains an unknown special piece.');
  // A lane change, a lane crossover or a pit lane can be on a straight or on a curve.
  if (p.kind !== specialKind(p.special.type) && !(['laneChange', 'crossover', 'pit'].includes(p.special.type) && p.kind === 'curve'))
    throw Error('The stored road geometry does not match this special piece.');
  if (p.special.type === 'pit' && p.special.turnoutPosition !== undefined &&
      !['main', 'pit'].includes(p.special.turnoutPosition))
    throw Error('Choose Main lane or Pit lane for the flipper position.');
  if (p.special.type === 'turnout' && p.special.turnoutPosition !== undefined &&
      !['main', 'pit'].includes(p.special.turnoutPosition))
    throw Error('Choose Straight on or Branch for the blade position.');
  if (p.laneAdjustment)
    throw Error(
      'Special pieces define their own lanes. Use the template controls to change their layout.',
    );
  // A diamond or a pit may move its slots: validateSlotPosition.
  // A pit on a curve lays its lanes out about the centre line, like every other curved special.
  if (hasSlotPosition(p) && !(['diamond', 'pit'].includes(p.special.type) && p.kind !== 'curve'))
    throw Error('Special pieces define their own lanes. Set Slots on the road to Centred.');
}

export function specialPreview(p: SpecialPiece): SpecialPlan {
  if (isRacingPiece(p)) return racingPlan(p);
  if (p.special.type === 'timing') return timingPlan(p as TimingPiece);
  const plan = specialJunctionPlan(p as JunctionPiece) as JunctionPlan;
  return {
    outlines: plan.outlinePaths,
    borders: plan.borderPaths,
    lanes: plan.lanePaths,
    details: plan.detailPaths,
    conductors: plan.conductors,
    jumpers: plan.jumpers,
    turnouts: plan.turnouts,
    pitWhiteLines: plan.pitWhiteLines,
    pitWhiteLineGrooves: plan.pitWhiteLineGrooves,
    sensors: plan.sensors,
    pitGrid: p.special.type === 'pit' && p.special.pitGrid ? pitGridLayout(p as TrackPiece) : undefined,
  };
}

/**
 * How far a car runs on one braid where a flipper's slots part, and where
 * they join again: the island between them has no room for two strips
 * there. The longest of each, in mm; null for a piece without a flipper or
 * without braid, or when the piece cannot be made as it stands.
 */
// exit: a pit exit, where the strips start at the open end and the one-braid
// run (after) is before the slots join.
export function islandRuns(p: SpecialPiece): { after: number; before: number | null; exit: boolean } | null {
  if (!(p.braidWidth > 0)) return null;
  try {
    if (p.special.type === 'laneChange') {
      const model = laneChangeLayout(p as never);
      const { runs } = laneChangeBraids(p as never, model);
      return { after: Math.max(...runs.map((r) => r.after)), before: Math.max(...runs.map((r) => r.before)), exit: false };
    }
    if (p.special.type !== 'pit' && p.special.type !== 'turnout') return null;
    // A pit is measured as laid out, straight: an exit as the entry it is
    // made from, where its merge stands in for the flipper.
    const exit = p.special.type === 'pit' && pitExitOnly(p.special);
    const flat = p.special.type === 'pit' ? pitOnRoad(p as unknown as JunctionPiece).flat : p;
    const plan = specialPreview(exit ? { ...flat, special: { ...flat.special, pitEnds: 'entry' } } as SpecialPiece : flat as SpecialPiece);
    const toes = (plan.turnouts ?? []).map((t) => Math.min(...t.outline.map((q) => q[0])));
    const islands = ((plan.conductors ?? []) as { route: string; points: number[][] }[]).filter((c) => c.route.endsWith('island'));
    if (!toes.length || !islands.length) return null;
    const toe = Math.max(...toes);
    const after = Math.max(...islands.map((c) => c.points[0][0] - toe));
    // A pit lane joins its lane again as far from the middle as it left; an
    // open one runs on out of the piece instead.
    const before = p.special.type === 'pit' && !pitOpen(p.special) ? Math.max(...islands.map((c) => -toe - c.points.at(-1)![0])) : null;
    return { after, before, exit };
  } catch {
    return null;
  }
}

export function specialAssemblyNotes(p: SpecialPiece) {
  switch (p.special.type) {
    case 'diamond':
    case 'hairpin':
    case 'r0Crossover':
    case 'crossover':
      return [
        'Follow each guide slot through the crossing. Stop the braid at every insulating land and reconnect matching ends of the same conductor underneath with insulated wire.',
        ...(p.special.type !== 'diamond' && p.braidWidth > 0
          ? [
              'Use wire up to ' +
                hairpinWireProfile(p).maxDiameter +
                ' mm in outside diameter including insulation. Fit the lane 1 jumpers in the deep grooves first, then the lane 2 jumpers above them. Seat both below the table-facing surface.',
            ]
          : []),
        ...(p.special.type === 'diamond' && p.braidWidth > 0
          ? [
              'The underside channels accommodate two crossing leads of up to ' +
                diamondJumperSize(p).wireOD +
                ' mm outside diameter each, including insulation. Fit the P road’s leads first, then the Q road’s leads, keeping both below the table-facing surface.',
            ]
          : []),
        'With power disconnected, check continuity along each conductor and isolation between the two sides of every slot and between controller circuits. Try the test STL with your widest pickups and longest guide before printing the whole piece.',
      ];
    case 'pit': {
      const { screwMin, screwMax } = pitActuatorSpec(p);
      return [
        'Print one pivot bearing per flipper with its broad flat face on the bed and the oblong peg pointing up. From the road side, dry-fit the peg in its matching socket. The shoulder must sit flat. Apply a small amount of adhesive to the peg only, seat it and let it cure with the bore clear.',
        'Tap the blind pilot under the blade for an M2 × 0.4 screw. Lower the blade into its seat halfway between routes. From underneath, slide the crank’s integral 4 mm pivot pin through the bearing and align its D-shaped tip with the blade socket.',
        `At the keyed pivot, fit one M2 90° countersunk retaining screw, ${screwMin}–${screwMax} mm long including the head, from below. Seat the head flush with the crank. The screw, crank and blade turn together. Check that the crown sits level with the road and moves freely between both stops.`,
        ...(p.special.motorMount ? [
          'Print the slider upside down, with its flat face on the bed. Print the crank with its arm on the bed and its two pins pointing up. Print the motor cradle flat. None of them needs support.',
          'Lay the slider in its channel between the main slot and the pit slot, flat face towards the road, before the crank goes in. The second pin of the crank goes up into the slot of the slider, and its arm then holds the slider in.',
          'Push a straight pin that fits the eye of the plunger into the hole under the end of the slider, with a drop of glue. No wire has to be bent. Tap the two pilot holes behind the motor cavity for M2 × 0.4 screws.',
          'Seat the motor in its cradle with the plunger towards the slider and hook the eye of the plunger over the pin. Fit the cradle with two M2 × 4 mm 90° countersunk screws through its slots. Move the slider by hand: on the flat at each end of its slot the flipper must rest against its stop. Slide the cradle until the motor reaches both ends, then tighten the screws. The leads drop through the notch behind the motor; drill a hole in the baseboard for them.',
        ] : p.special.driveBelow ? belowNotes(p) : [
          'Fit a bent pushrod into the crank eye and run it through the recessed channel towards the pit-side edge. Adjust the linkage so the nose seats at both ends of its travel without loading the stops. The print kit lists the eye and retainer dimensions, the travel between stops and the retaining screw length at the pivot.',
        ]),
        ...(p.special.preset === 'joker' ? [
          'A joker lap: each car must take the joker lane once a race. The infield between the road and the joker lane is a thin plate on the table, so the joker lane runs as a loop of its own; it holds the piece together, so leave it in. The receiver in the joker lane tells your race software a car took it.',
        ] : []),
        ...(p.special.irSensor ? [
          'For a digital track: in the main slot floor before each flipper, and in each pit box, there is a hole for an infrared receiver. Push each receiver up from below until its face sits just under the slot floor, facing up, and glue it. The first sets the flipper before the car reaches it; the one in the pit box counts the pit stop. Their leads run out to the side in the channels under the road.',
        ] : []),
        'With the track flat on the table, switch between Main lane and Pit lane. Roll a car through each route by hand and check that its guide passes the nose and heel freely.',
        ...(p.braidWidth > 0 ? [
          p.special.pitContactMode === 'braid'
            ? 'Leave a tail at both ends of each island braid. Fold each tail down through its slot and back under the island. Lay the outer braids continuously around the fork and merge. At each round hole, solder a jumper to the underside of the continuous braid and pass the wire through the hole. Follow the dashed path on the conductor map to the matching island tail and solder the connection.'
            : 'Lay the two outer braids continuously around the fork and merge. Trim each island-facing braid to its shelf. At each ring on the conductor map, solder a wire to the underside of the braid and feed the wire through the hole.',
          'Seat each connection in its underside recess, clear of the table. Connect L to L and R to R for the same driver. Each mirrored pit uses its own driver’s feed.',
          'Keep braid clear of the blade throughout its travel. With the controllers disconnected, check continuity on both routes and isolation between opposite conductors.',
        ] : []),
      ];
    }
    case 'turnout': {
      const { turnoutMode: mode, pitContactMode } = turnoutSettings(p.special);
      const { screwMin, screwMax, armBottom } = pitActuatorSpec(p);
      // The stout crank of the slider drive starts lower, so its screw is longer.
      const drop = Math.max(0, armBottom - TURNOUT_DRIVE.armBottom);
      const crankScrew = Number((screwMin + drop).toFixed(1)) + '–' + Number((screwMax + drop).toFixed(1));
      const kinds = {
        digital: 'Digital: a moving blade, worked by a slider and a push-pull motor under the road between the two slots.',
        manual: 'Hand-set point: the same moving blade, set by hand. It clicks into either position.',
        alternating: 'Alternating: the same moving blade, turned over by the cars. Each car pushes a small trip in its slot, so the next car goes the other way. No motor and no wiring.',
        rocker: 'Rocker: one blade that the cars rock over. Behind its pivot its heel stands into the slot the car takes; the guide pushes it back and the next car goes the other way. A finger printed with the blade clicks it into place. No motor and no wiring.',
        analog: 'Analog: no moving parts. Both slots stay open, with a fixed nose between them.',
        closed: 'Closed: the branch slot is filled in, level with the road. Cars can only go straight on.',
      };
      const others = Object.entries(kinds).filter(([id]) => id !== mode).map(([, text]) => text);
      return [
        `The area around the split is a separate insert. This one is ${turnoutModeName(mode)}. The road is the same for every insert, so you can print another insert later and swap it.`,
        kinds[mode as keyof typeof kinds] + ' The other inserts: ' + others.join(' '),
        'Print the insert with its flat underside on the bed. Tap the two pilot holes under the road for M2 × 0.4 screws.',
        `Turn the road over. Lower the insert into its pocket from below until it sits against the roof of the pocket and its two lugs are in their recesses. Fit two M2 × ${TURNOUT_INSERT.screwLength} mm 90° countersunk screws through the lugs, with their heads flush. To change the insert, take out the two screws. The braid stays where it is.`,
        ...(turnoutHasBlade(mode) ? [
          'Print the pivot bearing with its broad flat face on the bed and the oblong peg pointing up. Dry-fit the peg in its socket in the insert. The shoulder must sit flat. Put a little adhesive on the peg only, seat it and let it cure with the bore clear.',
          'Tap the blind pilot under the blade for an M2 × 0.4 screw. Fit the blade before the insert goes into the road: lower it into its seat halfway between its two positions.',
          ...(mode === 'digital' ? [
            'Print the slider upside down, with its flat face on the bed. Print the crank with its arm on the bed and its two pins pointing up. Print the motor cradle flat. None of them needs support.',
            'Screw the insert into the road first. Then lay the slider in its channel between the two slots, flat face towards the road. It goes in after the insert and comes out again without removing it.',
          ] : []),
          ...(mode === 'rocker' ? [
            'Print the rocker blade as it lies in the road, on its underside. Its thin finger is a short bridge from the heel to the nub at its tip and needs no support. PETG suits the finger better than PLA. Clean the faces of the heel smooth: they are what a car’s guide touches.',
            'Lower the blade into its seat in the insert with the finger in its pocket between the two slots: the nub at its tip rests on one side of the low ridge in the pocket floor.',
          ] : []),
          ...(mode === 'alternating' ? [
            'Print the shuttle upside down, with its flat face on the bed, and the crank with its arm on the bed and its two pins pointing up. Neither needs support. Clean the faces of the two trips smooth: they are what a car’s guide touches.',
            'Screw the insert into the road first. Then, from below, lay the shuttle in its bay between the two slots, flat face towards the road, a trip towards each slot. It goes in after the insert and comes out again without removing it.',
          ] : []),
          mode === 'digital' || mode === 'alternating'
            ? `From below, slide the crank’s pivot pin through the bearing and line up its D-shaped tip with the socket in the blade. Its other pin goes up into the slot of the ${mode === 'digital' ? 'slider' : 'shuttle'}, and its arm then holds the ${mode === 'digital' ? 'slider' : 'shuttle'} in. Fit one M2 90° countersunk screw, ${crankScrew} mm long including the head, with its head flush with the crank.`
            : `From below, slide the pivot pin through the bearing and line up its D-shaped tip with the socket in the blade. Fit one M2 90° countersunk screw, ${screwMin}–${screwMax} mm long including the head, with its head flush with the pin.`,
          ...(mode === 'digital' ? [
            'Push a straight pin that fits the eye of the plunger into the hole under the end of the slider, with a drop of glue. No wire has to be bent. Tap the two pilot holes behind the motor cavity for M2 × 0.4 screws.',
            'Seat the motor in its cradle with the plunger towards the slider and hook the eye of the plunger over the pin. Fit the cradle with two M2 × 4 mm 90° countersunk screws through its slots. Move the slider by hand: on the flat at each end of its slot the blade must rest against its stop. Slide the cradle until the motor reaches both ends, then tighten the screws. The leads drop through the notch behind the motor; drill a hole in the baseboard for them.',
          ] : []),
          mode === 'digital'
            ? 'With the piece on the table, move the slider between Straight on and Branch. The blade must reach both stops freely and its crown must sit level with the road.'
            : mode === 'alternating'
              ? alternatingCheck(p)
              : mode === 'rocker'
                ? rockerCheck(p)
                : 'With the insert screwed in, push the blade across by its crown. It rides over a low ridge in the slot floor and stays on either side. Its crown must sit level with the road.',
        ] : []),
        ...(p.braidWidth > 0 ? [
          'Lay the two outside braids in one piece past the split. The two braids between the slots start behind the insert. ' +
            (pitContactMode === 'braid'
              ? 'Leave a tail on each of them, fold it down through its slot and back under the road.'
              : 'Trim each of them to its shelf.') +
            ' At each ring on the conductor map, solder a wire under the braid and pass it through the hole. Follow the dashed line to join each inside braid to the outside braid of the other slot: left to left and right to right.',
          'Seat the wires in their recesses under the road, clear of the table. With the controller disconnected, check continuity along both routes and isolation between the left and right braids.',
        ] : []),
      ];
    }
    case 'laneChange': {
      const s = laneChangeSettings(p.special);
      const { screwMin, screwMax, armBottom } = pitActuatorSpec(p);
      const drop = Math.max(0, armBottom - TURNOUT_DRIVE.armBottom);
      const crankScrew = s.motorMount
        ? Number((screwMin + drop).toFixed(1)) + '–' + Number((screwMax + drop).toFixed(1))
        : screwMin + '–' + screwMax;
      return [
        'For a digital track only. Every lane carries the same supply, so a car keeps running as it crosses from one slot to the next. On an analog track each lane has its own controller and the crossing would join them.',
        'Each crossing has a flipper where it leaves its lane. Print the pivot bearing with its broad flat face on the bed and the oblong peg pointing up. Dry-fit the peg in its socket, put a little adhesive on the peg only, seat it and let it cure with the bore clear.',
        `Tap the blind pilot under the blade for an M2 × 0.4 screw. Lower the blade into its seat halfway between its two positions. From below, slide the crank’s pivot pin through the bearing and line up its D-shaped tip with the socket in the blade. Fit one M2 90° countersunk screw, ${crankScrew} mm long including the head, with its head flush.`,
        ...(s.motorMount ? [
          'Print the slider upside down, with its flat face on the bed, the crank with its arm on the bed and its two pins pointing up, and the motor cradle flat. None of them needs support.',
          'Lay the slider in its channel between the lane and the crossing slot, flat face towards the road, before the crank goes in. Push a straight pin that fits the eye of the plunger into the hole under the end of the slider, with a drop of glue.',
          'Seat the motor in its cradle with the plunger towards the slider and hook its eye over the pin. Fit the cradle with two M2 × 4 mm 90° countersunk screws through its slots. Move the slider by hand: at each end of its slot the blade must rest against its stop. The leads drop through the notch behind the motor.',
        ] : s.driveBelow ? belowNotes(p) : [
          'Fit a bent pushrod into the crank eye and run it through the channel under the road to the edge, for a lever, a point motor or a servo beside the track.',
        ]),
        ...(s.irSensor ? [
          `In the slot floor before each flipper there is a ${fmtMm(s.sensorSize)} mm hole for the infrared receiver of your lane-change electronics. Push the receiver up from below until its face sits just under the slot floor, facing up, and glue it. Its leads run out to the edge in the channel under the road.`,
          'The car’s infrared LED sits just behind its guide. The receiver sees the car pass and the electronics set the flipper before the guide reaches it, so keep it at the distance you set, or further for a slow flipper.',
        ] : []),
        ...(p.braidWidth > 0 ? [
          'Lay each braid strip in its recess as the conductor map shows. The strips beside a crossing slot run on into the next lane; those that stop on an island stop where the map shows.',
          'Where a strip on an island has rings at both ends, solder a wire under the braid at each ring, pass it through the hole and follow the dashed line under the road to the strip of the same side. Seat the wires in their recesses, clear of the table.',
          'With the supply disconnected, check that every left-hand strip is joined to the others and every right-hand strip to the others, and that no left strip touches a right one.',
        ] : []),
        'Move the flipper between Straight on and Lane change and roll a car through each way by hand: its guide must pass the blade freely both ways.',
      ];
    }
    case 'timing':
      if (p.special.detector === 'ir')
        return [
          'For a digital track. In each slot floor on the line there is a hole for the infrared receiver of your lap counter or control unit. Push the receiver up from below until its face sits just under the slot floor, facing up, and glue it.',
          'The car’s infrared LED passes over the receiver, which reads the car’s number. The running braids stay continuous. The leads run out to the side in the channel under the road.',
        ];
      return p.special.detector === 'strip'
        ? [
            'Fit a short metal sensing strip on each side of each guide. Fold the ends down beside the insulating lands. Connect the isolated pair to its lane’s compatible dead-strip timing input.',
            'Join the incoming and outgoing running braids of matching polarity underneath the piece, separately from the sensing pair. Route insulated wires through the recessed exits.',
          ]
        : [
            'Install a facing side-looking infrared emitter and receiver in each lane’s underside pockets. Align their optical centres with the windows in the guide slot. The running braids stay continuous.',
            'Route the leads in the recessed cable channels and connect each gate to its compatible lap timer. Sensors, wiring and timer are separate hardware.',
          ];
    default:
      return [
        'Lay continuous braid along each side of each guide slot. Match the same conductors at every print seam.',
      ];
  }
}
