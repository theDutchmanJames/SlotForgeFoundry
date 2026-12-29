// Off-road track: surfaces and obstacles beside the slot of a plain straight
// or corner, and hills over which the road rises together with its slot.
//
// Cars in a slot cannot steer, so everything here is driven over. Two ways:
//   - loose pads on a flat road: the wheels climb, the slot stays where it is,
//     so the guide has to reach down. How high depends on the car.
//   - a hill: the road, its slot and its braid rise together, so the guide
//     stays in the slot. A low car still grounds on a short, high top: a longer
//     piece, or a way up and a way down apart, lets it over a higher hill.
// A pad covers the whole piece, or is a short patch somewhere on it.
//
// This file holds the settings and what they mean. The shape of the ground is
// in offroad-surface.ts, the solids in offroad-parts.ts, hills in
// offroad-hill.ts and what a car makes of it in offroad-car.ts.

export const OFFROAD_KINDS = Object.freeze([
  ['none', 'None'],
  ['dunes', 'Dunes'],
  ['rocky', 'Rocky'],
  ['sandy', 'Sandy'],
  ['wood', 'Woodland'],
  ['path', 'Off-road path'],
  ['snow', 'Snow, ice'],
  ['mud', 'Mud'],
  ['cross', 'Crossings'],
  ['obst', 'Obstacles'],
  ['mix', 'Place your own'],
] as const);
export type OffroadKind = (typeof OFFROAD_KINDS)[number][0];

export const OFFROAD_TYPES: Readonly<Record<string, readonly (readonly [string, string])[]>> = Object.freeze({
  none: [['none', 'None']],
  dunes: [['flow', 'Flowing'], ['steep', 'Steep one side'], ['whoops', 'Even waves'], ['road', 'Rolling road']],
  rocky: [['bed', 'Bedrock'], ['slabs', 'Broken slabs'], ['stones', 'Pressed-in stones']],
  sandy: [['ripples', 'Wind ripples'], ['ruts', 'Wheel ruts'], ['drift', 'Blown drifts']],
  wood: [['roots', 'Roots'], ['leaves', 'Leaves, twigs']],
  path: [['gravel', 'Gravel tracks'], ['wash', 'Washboard'], ['holes', 'Potholes']],
  snow: [['tracks', 'Tracks in snow'], ['drifts', 'Snowdrifts'], ['ice', 'Cracked ice']],
  mud: [['mruts', 'Deep ruts'], ['tread', 'Tyre tracks'], ['dry', 'Dried mud']],
  cross: [['twin', 'Twin logs'], ['bridge', 'Log deck'], ['planks', 'Plank bridge'], ['arch', 'Stone bridge'], ['crest', 'Rally crest'],
    ['ford', 'Stream'], ['pool', 'Water pool'], ['rails', 'Railway'], ['grid', 'Cattle grid']],
  mix: [['mix', 'Obstacles you place']],
  obst: [['logs', 'Logs'], ['humps', 'Left-right humps'], ['steps', 'Stone steps'], ['tyres', 'Sunken tyres'], ['boards', 'Sand boards'],
    ['sacks', 'Sandbags'], ['bricks', 'Rubble'], ['bones', 'Old bones'], ['tray', 'Tray to fill']],
});

/** The types where the road rises with its slot. They are special road pieces: no loose pads, no pins. */
export const HILL_TYPES: readonly string[] = Object.freeze(['road', 'arch', 'crest']);
/** Decks of which the user says whether the slot rises along (a hill) or stays level with the track (loose parts beside it). */
export const DECK_TYPES: readonly string[] = Object.freeze(['bridge', 'planks']);

export interface OffroadSettings {
  offroadKind: string;
  offroadType: string;
  /** Height of a loose surface above the road, mm. */
  offroadHeight: number;
  /** How far a hill lifts the road, mm; the whole of it, the way up or the way down. */
  offroadHill: number;
  offroadHillPart: string;
  /** A deck: whether the slot stays level with the track, or rises with it. */
  offroadSlot: string;
  /** Under a bridge: open from side to side, or closed; and how many arches a stone bridge has. */
  offroadOpen: string;
  offroadArches: number;
  /** The open length under the logs of a log crossing. */
  offroadGap: number;
  /** The obstacles placed one by one, as text: see offroad-inserts.ts. */
  offroadInserts: string;
  /** Pools and puddles: with water, or empty to fill yourself. */
  offroadWater: string;
  /** The shape under a natural ground: hills that go on and on, or one big rise with its top, a low hump and ridges along it. */
  offroadForm: string;
  offroadTop: number;
  offroadHump: number;
  offroadRidges: number;
  offroadWave: number;
  offroadSize: number;
  offroadCount: number;
  offroadSpacing: number;
  offroadStagger: boolean;
  offroadRough: number;
  offroadDiff: number;
  offroadFall: number;
  offroadBetween: number;
  offroadBend: number;
  offroadSeed: number;
  /** Which wheels meet it, and in which lanes ('all', or numbers such as '1,3'). */
  offroadWheels: string;
  offroadLanes: string;
  /** Between the middles of the left and right wheels: for ruts, boards and twin logs. */
  offroadTrack: number;
  offroadRun: string;
  offroadLength: number;
  offroadAt: number;
  offroadWidth: string;
  offroadStrip: number;
  offroadStart: string;
  offroadEnd: string;
  offroadJoin: number;
  offroadOut: number;
  offroadFree: number;
  offroadSlotSlope: number;
  offroadBanks: string;
  offroadBankWidth: number;
  offroadRim: string;
  offroadRimWidth: number;
  offroadRails: boolean;
  offroadHold: string;
  offroadPin: number;
  offroadPinLength: number;
  offroadPinFit: number;
  offroadSpare: number;
  offroadHoles: string;
  offroadPitch: number;
  offroadCaps: boolean;
  /** How the parts lie on the printer: on their side the layers follow the relief. */
  offroadPrint: string;
  /** How fine the surface is drawn. */
  offroadDetail: string;
}

export const OFFROAD_DEFAULTS: Readonly<OffroadSettings> = Object.freeze({
  offroadKind: 'none',
  offroadType: 'none',
  offroadHeight: 4,
  offroadHill: 10,
  offroadHillPart: 'whole',
  offroadSlot: 'level',
  offroadOpen: 'open',
  offroadArches: 1,
  offroadGap: 48,
  offroadInserts: '',
  offroadWater: 'water',
  offroadForm: 'waves',
  offroadTop: 60,
  offroadHump: 35,
  offroadRidges: 2,
  offroadWave: 110,
  offroadSize: 14,
  offroadCount: 9,
  offroadSpacing: 14,
  offroadStagger: false,
  offroadRough: 45,
  offroadDiff: 20,
  offroadFall: 30,
  offroadBetween: 100,
  offroadBend: 30,
  offroadSeed: 4,
  offroadWheels: 'both',
  offroadLanes: 'all',
  offroadTrack: 50,
  offroadRun: 'piece',
  offroadLength: 60,
  offroadAt: 50,
  offroadWidth: 'road',
  offroadStrip: 18,
  offroadStart: 'on',
  offroadEnd: 'on',
  offroadJoin: 40,
  offroadOut: 25,
  offroadFree: 1,
  offroadSlotSlope: 3,
  offroadBanks: 'none',
  offroadBankWidth: 34,
  offroadRim: 'slope',
  offroadRimWidth: 16,
  offroadRails: true,
  offroadHold: 'pins',
  offroadPin: 2.6,
  offroadPinLength: 9,
  offroadPinFit: 0.2,
  offroadSpare: 2,
  offroadHoles: 'needed',
  offroadPitch: 20,
  offroadCaps: true,
  offroadPrint: 'side',
  offroadDetail: 'fine',
});
export const OFFROAD_KEYS = Object.freeze(Object.keys(OFFROAD_DEFAULTS) as (keyof OffroadSettings)[]);

/** Lowest and highest value of each number, with its name for a message. */
export const OFFROAD_LIMITS = Object.freeze({
  offroadHeight: [1, 30, 'The height of the surface', ' mm'],
  offroadHill: [2, 100, 'The height of the hill', ' mm'],
  offroadTop: [20, 80, 'The place of the top', ' %'],
  offroadHump: [0, 80, 'The height of the low hump', ' %'],
  offroadRidges: [0, 4, 'The number of ridges', ''],
  offroadWave: [20, 600, 'The length of the hills', ' mm'],
  offroadSize: [2, 60, 'The size', ' mm'],
  offroadCount: [1, 30, 'The number', ''],
  offroadSpacing: [4, 100, 'The distance between the logs', ' mm'],
  offroadRough: [0, 100, 'The roughness', ' %'],
  offroadDiff: [0, 100, 'The difference between left and right', ' %'],
  offroadFall: [0, 80, 'The fall to the outside', ' %'],
  offroadBetween: [20, 100, 'The height between the wheels', ' %'],
  offroadBend: [0, 80, 'Lower in bends', ' %'],
  offroadSeed: [1, 9999, 'The shape number', ''],
  offroadTrack: [30, 75, 'The distance between the wheels', ' mm'],
  offroadLength: [10, 1000, 'The length of the patch', ' mm'],
  offroadAt: [0, 100, 'The place of the patch', ' %'],
  offroadStrip: [6, 60, 'The width beside the slot', ' mm'],
  offroadJoin: [0, 100, 'The height at the joint', ' %'],
  offroadOut: [3, 200, 'The length of the slope', ' mm'],
  offroadFree: [0, 8, 'The room beside the braid', ' mm'],
  offroadSlotSlope: [0, 12, 'The slope towards the slot', ' mm'],
  offroadBankWidth: [12, 120, 'The width of the side pieces', ' mm'],
  offroadRimWidth: [2, 40, 'The width of the slope at the edge', ' mm'],
  offroadPin: [1.7, 5, 'The pin thickness', ' mm'],
  offroadPinLength: [5, 20, 'The pin length', ' mm'],
  offroadPinFit: [0, 0.6, 'The fit of the pins', ' mm'],
  offroadSpare: [0, 20, 'The number of spare pins', ''],
  offroadPitch: [10, 60, 'The distance between the holes', ' mm'],
  offroadArches: [1, 5, 'The number of arches', ''],
  offroadGap: [15, 150, 'The gap under the logs', ' mm'],
} as const);
const WHOLE = ['offroadRidges', 'offroadCount', 'offroadSeed', 'offroadSpare', 'offroadArches'];

export const OFFROAD_CHOICES = Object.freeze({
  offroadForm: [['waves', 'Rolling hills'], ['rise', 'One big rise']],
  offroadHillPart: [['whole', 'Up and down'], ['up', 'Way up'], ['down', 'Way down']],
  offroadSlot: [['level', 'Stays level'], ['rise', 'Rises along']],
  offroadOpen: [['open', 'Open'], ['closed', 'Closed']],
  offroadWater: [['water', 'Water'], ['empty', 'Empty']],
  offroadPrint: [['side', 'On their side'], ['flat', 'Flat']],
  offroadDetail: [['draft', 'Quick'], ['fine', 'Fine'], ['extra', 'Extra fine']],
  offroadWheels: [['both', 'Both wheels'], ['outer', 'Outside / left'], ['inner', 'Inside / right']],
  offroadRun: [['piece', 'Whole piece'], ['patch', 'A patch']],
  offroadWidth: [['road', 'Whole road'], ['strip', 'Beside the slot']],
  offroadStart: [['on', 'Runs on'], ['out', 'Fades out']],
  offroadEnd: [['on', 'Runs on'], ['out', 'Fades out']],
  offroadBanks: [['none', 'None'], ['both', 'Both'], ['outer', 'Outside / left'], ['inner', 'Inside / right']],
  offroadRim: [['slope', 'Slopes down'], ['wall', 'Straight']],
  offroadHold: [['pins', 'Loose pins'], ['glue', 'Glue or tape'], ['fused', 'One with the track']],
  offroadHoles: [['needed', 'Only where used'], ['grid', 'Everywhere']],
} as const);

/** Good starting values for a surface: what its type wants, over the defaults. The page sets these when a type is chosen. */
export const OFFROAD_START: Readonly<Record<string, Partial<OffroadSettings>>> = Object.freeze({
  dunes: { offroadHeight: 6.5, offroadWave: 130, offroadRough: 60 },
  road: { offroadHill: 7.5, offroadRough: 60, offroadWave: 130 },
  rocky: { offroadHeight: 4, offroadWave: 110, offroadSize: 17, offroadRough: 55 },
  sandy: { offroadHeight: 4, offroadWave: 90, offroadRough: 50 },
  wood: { offroadHeight: 5, offroadWave: 100, offroadSize: 5, offroadRough: 50, offroadCount: 9 },
  path: { offroadHeight: 3, offroadWave: 90, offroadSize: 5, offroadRough: 55 },
  snow: { offroadHeight: 4, offroadWave: 110, offroadRough: 45 },
  mud: { offroadHeight: 4, offroadWave: 100, offroadSize: 14, offroadRough: 55 },
  cross: { offroadHeight: 4, offroadWave: 120, offroadSize: 8, offroadHill: 8, offroadRough: 45, offroadDiff: 10 },
  obst: { offroadHeight: 4, offroadWave: 90, offroadSize: 8, offroadRough: 45, offroadDiff: 10, offroadFall: 10 },
  mix: { offroadHeight: 4, offroadRough: 70, offroadInserts: '[{"model":"log","count":3}]' },
  twin: { offroadHeight: 7.5, offroadCount: 1, offroadStart: 'out', offroadEnd: 'out', offroadOut: 45, offroadFall: 0, offroadRough: 60 },
  bridge: { offroadHeight: 6, offroadStart: 'out', offroadEnd: 'out', offroadOut: 20, offroadFall: 0, offroadRough: 60 },
  planks: { offroadHeight: 6, offroadStart: 'out', offroadEnd: 'out', offroadOut: 20, offroadFall: 0, offroadRough: 60 },
  arch: { offroadHill: 7.5 },
  crest: { offroadHill: 7 },
  logs: { offroadCount: 3, offroadSpacing: 14, offroadRun: 'patch', offroadLength: 60, offroadStart: 'out', offroadEnd: 'out' },
});
/** All settings of a surface as it starts; what the user set about fixing, holes and side pieces is kept. */
export function offroadStart(kind: string, type: string): OffroadSettings {
  return { ...OFFROAD_DEFAULTS, ...OFFROAD_START[kind], ...OFFROAD_START[type], offroadKind: kind, offroadType: type };
}

export type OffroadInput = Partial<OffroadSettings> | { readonly [key: string]: unknown };
export const offroadSettings = (p: OffroadInput) =>
  Object.fromEntries(OFFROAD_KEYS.map((key) => [key, (p as Partial<OffroadSettings>)[key] ?? OFFROAD_DEFAULTS[key]])) as unknown as OffroadSettings;
export const hasOffroad = (p: OffroadInput | null | undefined) => ((p as Partial<OffroadSettings>)?.offroadKind ?? 'none') !== 'none';
/** The road rises with its slot. */
export const isHill = (p: OffroadInput | null | undefined) => {
  if (!hasOffroad(p)) return false;
  const { offroadType, offroadSlot } = p as Partial<OffroadSettings>;
  return HILL_TYPES.includes(String(offroadType)) || (DECK_TYPES.includes(String(offroadType)) && offroadSlot === 'rise');
};
/** Loose pads lie on a flat road. */
export const hasPads = (p: OffroadInput | null | undefined) => hasOffroad(p) && !isHill(p);
/** Obstacles placed one by one on the bare road. */
export const isMix = (p: OffroadInput | null | undefined) => (p as Partial<OffroadSettings>)?.offroadKind === 'mix';
/** The surface is one with the road: the piece prints as a whole. */
export const isFused = (p: OffroadInput | null | undefined) => hasPads(p) && (p as Partial<OffroadSettings>).offroadHold === 'fused';
export const hasHoles = (p: OffroadInput | null | undefined) => {
  if (!p) return false;
  const s = offroadSettings(p);
  return !isHill(p) && !isFused(p) && (s.offroadHoles === 'grid' || (hasPads(p) && s.offroadHold === 'pins'));
};
/** The widest side piece there is room for: inside a bend its middle is in the way. */
export const offroadBankRoom = (p: OffroadInput, side: 'outer' | 'inner') => {
  const { kind, radius = 0, width = 0 } = p as { kind?: string; radius?: number; width?: number };
  return side === 'inner' && kind === 'curve' ? (radius - width / 2 - 2) / 1.2 : Infinity;
};
/** Narrower than this a side piece is not made. */
export const OFFROAD_LEAST_BANK = 6;
/** Whether a side piece stands here. Not where a border or a barrier stands against the road already. */
export const offroadBankOn = (p: OffroadInput, side: 'outer' | 'inner') => {
  const s = offroadSettings(p), { borderSide, tracksideSide } = p as { borderSide?: string; tracksideSide?: string };
  if ([borderSide, tracksideSide].some((at) => at === 'both' || at === side) || offroadBankRoom(p, side) < OFFROAD_LEAST_BANK) return false;
  return hasOffroad(p) && !isMix(p) && s.offroadRun === 'piece' && s.offroadWidth === 'road' && (s.offroadBanks === 'both' || s.offroadBanks === side);
};
/** Which lanes carry it, counted from 0. A piece without any of the chosen lanes has it in all of its own: lanes can be taken away later. */
export function offroadLanes(p: OffroadInput, count: number): number[] {
  const s = offroadSettings(p);
  const all = Array.from({ length: count }, (_, i) => i);
  if (s.offroadLanes === 'all') return all;
  const chosen = new Set(s.offroadLanes.split(',').map((x) => Number(x) - 1));
  const on = all.filter((i) => chosen.has(i));
  return on.length ? on : all;
}

/** What of a piece the off-road settings are checked against. */
export interface OffroadPiece extends Partial<OffroadSettings> {
  kind?: string;
  special?: unknown;
  lanes?: number;
  borderSide?: string;
  tracksideSide?: string;
  slopeForm?: string;
  startingGrid?: unknown;
  endStop?: unknown;
  roadTexture?: string;
  segments?: number;
  slotLayout?: unknown;
}
/** Only a plain straight or corner takes it: lane changes, pits and crossings need their whole surface, and an end stop a plain road for its buffer and wires. */
export const takesOffroad = (p: { kind?: string; special?: unknown; endStop?: unknown }) => ['straight', 'curve'].includes(p.kind ?? '') && !p.special && !p.endStop;

/** Refuses what cannot be made. What a car will not get over is only warned about, in offroad-car.ts. */
export function validateOffroad(p: OffroadPiece) {
  const s = offroadSettings(p);
  if (!OFFROAD_KINDS.some(([id]) => id === s.offroadKind)) throw Error('Unknown off-road surface.');
  for (const [key, choices] of Object.entries(OFFROAD_CHOICES))
    if (!choices.some(([id]) => id === s[key as keyof OffroadSettings])) throw Error('Unknown off-road setting.');
  for (const [key, [low, high, name, unit]] of Object.entries(OFFROAD_LIMITS) as [keyof OffroadSettings, readonly [number, number, string, string]][]) {
    const v = s[key] as number;
    if (!Number.isFinite(v) || v < low || v > high) throw Error(`${name} must be between ${low} and ${high}${unit}.`);
    if (WHOLE.includes(key) && !Number.isInteger(v)) throw Error(name + ' must be a whole number.');
  }
  for (const key of ['offroadStagger', 'offroadRails', 'offroadCaps'] as const)
    if (typeof s[key] !== 'boolean') throw Error('Unknown off-road setting.');
  if (s.offroadLanes !== 'all' && !/^[1-8](,[1-8])*$/.test(s.offroadLanes)) throw Error('Choose the lanes for the off-road surface.');
  if (!hasOffroad(s) && s.offroadHoles !== 'grid') return;
  if (hasOffroad(s) && !OFFROAD_TYPES[s.offroadKind].some(([id]) => id === s.offroadType)) throw Error('Unknown kind of off-road surface.');
  if (p.endStop) throw Error('An end stop keeps a plain road. Set Off-road and its holes to None, or switch End stop off.');
  if (!takesOffroad(p)) throw Error('Only a plain straight or corner can be an off-road piece. Set Off-road to None for this piece.');
  if (!hasOffroad(s)) return;
  if ((p.slopeForm ?? 'none') !== 'none') throw Error('A sloped piece cannot carry an off-road surface yet. Set Slope to Level, or Off-road to None.');
  if (p.startingGrid) throw Error('An off-road surface would cover the starting grid. Switch one of them off.');
  if (isHill(s) && p.kind !== 'straight') throw Error('A hill needs a plain straight: the road cannot bend in two directions at once.');
  if (isHill(s) && (p.segments ?? 1) !== 1) throw Error('A hill prints as one road piece. Set the road Segments to 1.');
}
