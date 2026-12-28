import { defaultTrack } from './track.ts';
import { braidSpan } from './geometry/solids.ts';
import { hillFor } from './geometry/offroad-hill.ts';
import { TRACKSIDE_DEFAULTS, validateTrackside } from './geometry/trackside.ts';
import { validatePaint } from './geometry/paint-guides.ts';
import { MARKING_DEFAULTS, markingsOf } from './markings-controls.ts';
import {
  TEXTURE_DEFAULTS,
  TEXTURE_KEYS,
  takesRoadTexture,
  textureSettings,
  validateRoadTexture,
} from './geometry/road-texture.ts';
import { hasOffroad, OFFROAD_DEFAULTS, OFFROAD_KEYS, offroadSettings, isHill, takesOffroad, validateOffroad, type OffroadSettings } from './geometry/offroad.ts';
import { carriesOffroad } from './offroad-list.ts';
import type { TrackParams } from './track.ts';
import type { LibraryTrack } from './library-profile.ts';

/** Settings read by name: a piece's, or a part of a pack's rules. */
type Named = Record<string, unknown>;
/** The defaults' own types, without their literal values. */
type Loose<T> = {
  -readonly [K in keyof T]: T[K] extends number ? number : T[K] extends string ? string : T[K] extends boolean ? boolean : T[K];
};
/** The white lines and kerbstones of a pack. */
export type PackMarkings = Loose<typeof MARKING_DEFAULTS>;
/** The road surface texture of a pack. */
export type PackTexture = Loose<typeof TEXTURE_DEFAULTS>;
/** The trackside accessories of a pack. */
export type PackTrackside = Loose<typeof TRACKSIDE_DEFAULTS>;
/** The borders of a pack. */
export type PackBorders = Loose<typeof BORDER_DEFAULTS>;
/** The off-road surface of a pack. */
export type PackOffroad = OffroadSettings;
/** The dimensions of a pack. */
export type PackDimensions = ReturnType<typeof defaultPackRules>;
/** The parts of a pack's rules besides its dimensions. */
export interface PackRuleExtras {
  trackside?: Partial<PackTrackside>;
  markings?: Partial<PackMarkings>;
  texture?: Partial<PackTexture>;
  borders?: Partial<PackBorders>;
  offroad?: Partial<PackOffroad>;
}
/** A pack's design rules as validatePackRules() returns them: its dimensions, and the optional parts. */
export interface PackRules extends PackDimensions {
  trackside?: PackTrackside;
  markings?: PackMarkings;
  texture?: PackTexture;
  borders?: PackBorders;
  offroad?: PackOffroad;
}
/** One of the parts of a pack's rules a piece may set its own way. */
export type PackSection = (typeof PACK_SECTIONS)[number];

// The white lines and kerbstones every piece of a pack starts with. Optional,
// like its trackside accessories.
// any: saved pack rules or a form's values, checked here
export function validatePackMarkings(markings: any): PackMarkings {
  if (
    !markings ||
    typeof markings !== 'object' ||
    Array.isArray(markings) ||
    Object.keys(markings).some((key) => !Object.hasOwn(MARKING_DEFAULTS, key))
  )
    throw Error('The track pack contains unknown marking settings.');
  const all = { ...MARKING_DEFAULTS, ...markings };
  validatePaint({ ...defaultTrack(), ...all });
  if (!['none', 'road', 'free', 'both'].includes(all.kerbEdge))
    throw Error('Choose a border edge for the kerbstones.');
  if (!['inner', 'outer', 'both'].includes(all.kerbSide))
    throw Error('Choose which borders carry kerbstones.');
  for (const [key, name, max] of [
    ['kerbWidth', 'Kerbstone stripe width', 2000],
    ['kerbLength', 'Kerbstone block length', 20000],
  ] as const)
    if (!Number.isFinite(all[key]) || all[key] < 0.1 || all[key] > max)
      throw Error(name + ' must be between 0.1 and ' + max + ' mm.');
  return all;
}
// The trackside accessories every piece of a pack starts with. Optional: a
// pack without them leaves each piece as it is.
// The road surface texture of a pack. Whether its joints are too deep for a
// piece is checked on each piece, which has its own deck.
// any: saved pack rules or a form's values, checked here
export function validatePackTexture(texture: any): PackTexture {
  if (
    !texture ||
    typeof texture !== 'object' ||
    Array.isArray(texture) ||
    Object.keys(texture).some((key) => !Object.hasOwn(TEXTURE_DEFAULTS, key))
  )
    throw Error('The track pack contains unknown texture settings.');
  const all = { ...TEXTURE_DEFAULTS, ...texture };
  validateRoadTexture({ ...defaultTrack(), kind: 'straight', hollow: false, height: 100, ...all });
  return all;
}

// The borders of a pack: for its plain straights and corners. One width at
// the ends of every piece, so the borders of two pieces meet; a corner can
// be wider at its apex, a straight keeps the same width all along.
export const BORDER_DEFAULTS = Object.freeze({
  borderSide: 'none',
  borderWidth: 22,
  borderApexWidth: 35,
  borderMount: 'none',
  borderJoint: 'none',
});
const BORDER_SIDES = ['none', 'outer', 'inner', 'both'];
const BORDER_CONNECTIONS = ['none', 'tabs', 'clips', 'both'];
// any: saved pack rules or a form's values, checked here
export function validatePackBorders(borders: any): PackBorders {
  if (
    !borders ||
    typeof borders !== 'object' ||
    Array.isArray(borders) ||
    Object.keys(borders).some((key) => !Object.hasOwn(BORDER_DEFAULTS, key))
  )
    throw Error('The track pack contains unknown border settings.');
  const all = { ...BORDER_DEFAULTS, ...borders };
  if (!BORDER_SIDES.includes(all.borderSide)) throw Error('Choose a side for the borders.');
  for (const [key, name] of [
    ['borderWidth', 'Border width'],
    ['borderApexWidth', 'Apex width on corners'],
  ] as const)
    if (!Number.isFinite(all[key]) || all[key] < 0 || all[key] > 2000)
      throw Error(name + ' must be between 0 and 2000 mm.');
  if (all.borderSide !== 'none' && !(all.borderWidth > 0))
    throw Error('Give the borders a width at the ends of the pieces.');
  for (const [key, name] of [
    ['borderMount', 'Attach to road'],
    ['borderJoint', 'Join border ends'],
  ] as const)
    if (!BORDER_CONNECTIONS.includes(all[key])) throw Error('Choose a connection for ' + name + '.');
  return all;
}
/** Whether a piece takes the borders of its pack: plain straights and corners. */
export const takesPackBorders = (params: { kind: string; special?: unknown }) =>
  ['straight', 'curve'].includes(params.kind) && !params.special;
/** The piece settings for the borders of a pack, on a straight or a corner. */
export function packBorderParams(borders: Partial<PackBorders> | undefined, kind: string) {
  const b = { ...BORDER_DEFAULTS, ...borders };
  return {
    borderSide: b.borderSide,
    borderEntry: b.borderWidth,
    borderExit: b.borderWidth,
    borderApex: kind === 'curve' ? b.borderApexWidth : b.borderWidth,
    // One apex for both sides, in the middle of the piece.
    apexPosition: 0.5,
    innerApexWidth: undefined,
    outerApexWidth: undefined,
    innerApexPosition: undefined,
    outerApexPosition: undefined,
    borderMount: b.borderMount,
    borderJoint: b.borderJoint,
  };
}
/** Gives a straight or a corner the borders of its pack, in place. */
export function applyPackBorders<T extends { kind: string }>(params: T, borders: Partial<PackBorders> | undefined) {
  for (const [key, value] of Object.entries(packBorderParams(borders, params.kind)))
    if (value === undefined) delete (params as Named)[key];
    else (params as Named)[key] = value;
  return params;
}

// any: saved pack rules or a form's values, checked here
export function validatePackTrackside(trackside: any): PackTrackside {
  if (
    !trackside ||
    typeof trackside !== 'object' ||
    Array.isArray(trackside) ||
    Object.keys(trackside).some((key) => !Object.hasOwn(TRACKSIDE_DEFAULTS, key))
  )
    throw Error('The track pack contains unknown trackside settings.');
  const all = { ...TRACKSIDE_DEFAULTS, ...trackside };
  validateTrackside(all);
  return all;
}

// The off-road surface of a pack: for its plain straights and corners. Whether
// a piece can carry it is settled for each piece.
// any: saved pack rules or a form's values, checked here
export function validatePackOffroad(offroad: any, lanes = 8): PackOffroad {
  if (
    !offroad ||
    typeof offroad !== 'object' ||
    Array.isArray(offroad) ||
    Object.keys(offroad).some((key) => !Object.hasOwn(OFFROAD_DEFAULTS, key))
  )
    throw Error('The track pack contains unknown off-road settings.');
  const all = { ...OFFROAD_DEFAULTS, ...offroad };
  validateOffroad({ kind: 'straight', lanes, ...all });
  return all;
}
/**
 * The off-road settings the rule of a pack gives a plain straight or corner. A
 * piece that cannot carry the surface keeps a flat, plain road: a corner under
 * a hill or too short for one, a sloped piece, a starting grid. It still has the holes when the
 * pack has them everywhere. Nothing at all: the piece has no such settings.
 */
export function packOffroadParams(offroad: Partial<PackOffroad> | undefined, params: Parameters<typeof carriesOffroad>[0]) {
  const rule = offroadSettings(offroad ?? {});
  // A short straight gets a lower hill, or none.
  const hill = isHill(rule) ? hillFor(rule, (params as { length?: number }).length ?? 200) : rule.offroadHill;
  const want = !hasOffroad(rule) || (hill && carriesOffroad(params, rule))
    ? { ...rule, offroadHill: hill }
    : { ...rule, offroadKind: 'none', offroadType: 'none', offroadHoles: isHill(rule) ? 'needed' : rule.offroadHoles };
  return idleOffroad(want) ? Object.fromEntries(OFFROAD_KEYS.map((key) => [key, undefined])) : { ...want };
}
const idleOffroad = (s: OffroadSettings) => !hasOffroad(s) && s.offroadHoles !== 'grid';
/** Gives a plain straight or corner the off-road surface of its pack, in place. */
export function applyPackOffroad<T extends Parameters<typeof carriesOffroad>[0]>(params: T, offroad: Partial<PackOffroad> | undefined) {
  if (!takesOffroad(params)) return params;
  for (const [key, value] of Object.entries(packOffroadParams(offroad, params)))
    if (value === undefined) delete (params as Named)[key];
    else (params as Named)[key] = value;
  return params;
}

export function defaultPackRules() {
  return {
    width: 200,
    lanes: 2,
    laneSpacing: 100,
    r1InnerRadius: 200,
    angle: 45,
  };
}

// any: saved pack rules, or rules read from a form, checked here
export function validatePackRules(rules: any, profile?: Partial<TrackParams> | null): PackRules {
  const defaults = defaultPackRules();
  if (
    !rules ||
    typeof rules !== 'object' ||
    Array.isArray(rules) ||
    Object.keys(rules).some((key) => !['trackside', 'markings', 'texture', 'borders', 'offroad'].includes(key) && !Object.hasOwn(defaults, key))
  )
    throw Error('The track pack contains unknown design rules.');
  for (const [key, name, min, max] of [
    ['width', 'Road width', 2, 5000],
    ['lanes', 'Lane count', 1, 8],
    ['laneSpacing', 'Slot spacing', 0.1, 1000],
    ['r1InnerRadius', 'R1 inner road edge radius', 0.1, 20000],
    ['angle', 'Curve angle', 0.1, 359],
  ] as const) {
    if (!Number.isFinite(rules[key]) || rules[key] < min || rules[key] > max)
      throw Error(name + ' must be between ' + min + ' and ' + max + '.');
  }
  if (!Number.isInteger(rules.lanes))
    throw Error('Lane count must be a whole number.');
  if (rules.r1InnerRadius + rules.width / 2 > 20000)
    throw Error('The centre radius of R1 must be at most 20,000 mm.');
  const p = profile ? { ...defaultTrack(), ...profile } : null;
  const channel = p ? p.slotWidth + 2 * braidSpan(p) : 0;
  if (!Number.isFinite(channel))
    throw Error('Set a valid guide width, braid width and braid offset for the pack.');
  if (
    (rules.lanes - 1) * rules.laneSpacing + channel >= rules.width ||
    (rules.lanes > 1 && channel >= rules.laneSpacing)
  )
    throw Error(
      'The pack lanes and braid recesses need more room. Increase the road width or change the slot spacing.',
    );
  return {
    ...rules,
    ...(rules.trackside !== undefined && { trackside: validatePackTrackside(rules.trackside) }),
    ...(rules.markings !== undefined && { markings: validatePackMarkings(rules.markings) }),
    ...(rules.texture !== undefined && { texture: validatePackTexture(rules.texture) }),
    ...(rules.borders !== undefined && { borders: validatePackBorders(rules.borders) }),
    ...(rules.offroad !== undefined && { offroad: validatePackOffroad(rules.offroad, rules.lanes) }),
  };
}

// Old libraries store physical recipes but lack design rules. Interpret names
// such as R4 using the same nested width formula as the piece designer.
export function rulesFromPieces(pieces: readonly { name: string; track: LibraryTrack }[], name?: string) {
  const defaults = defaultPackRules();
  const native = pieces.filter(({ track }) =>
    ['straight', 'curve'].includes(track?.params?.kind),
  );
  const base = (native[0] ?? pieces[0])?.track?.params;
  if (!base) return defaults;
  const curves = native.filter(
    ({ track }) =>
      track.params.kind === 'curve' && track.params.width === base.width,
  );
  let minimum = Infinity;
  for (const { track, name } of curves) {
    const index =
      track.curveFamily?.index ?? Number(/^R([1-8])\b/i.exec(name)?.[1] ?? 1);
    const inner =
      track.curveFamily?.r1InnerRadius ??
      track.params.radius - (index - 0.5) * base.width;
    if (Number.isFinite(inner) && inner >= 0.1)
      minimum = Math.min(minimum, inner);
  }
  const derived = {
    width: base.width,
    lanes: base.lanes,
    laneSpacing: base.laneSpacing,
    r1InnerRadius: Number.isFinite(minimum) ? minimum : defaults.r1InnerRadius,
    angle: curves[0]?.track.params.angle ?? defaults.angle,
  };
  const originalStarter =
    name === 'SlotForge Basic' &&
    derived.angle === 30 &&
    (['width', 'lanes', 'laneSpacing', 'r1InnerRadius'] as const).every(
      (key) => derived[key] === defaults[key],
    ) &&
    curves.some((piece) => piece.name === 'R1 corner') &&
    curves.some((piece) => piece.name === 'R6 corner');
  if (originalStarter) derived.angle = defaults.angle;
  try {
    return validatePackRules(derived);
  } catch {
    return defaults;
  }
}

// The parts of a pack's rules a piece may still set its own way: its
// borders, lines and kerbs, road texture, off-road surface and trackside
// accessories. The
// shared print profile, the road width and the lanes it cannot.
export const PACK_SECTIONS = Object.freeze(['borders', 'markings', 'texture', 'offroad', 'trackside'] as const);
/** The section of Track Set that shows each part. */
export const PACK_SECTION_TAB = Object.freeze({
  borders: 'borders',
  markings: 'markings',
  texture: 'markings',
  offroad: 'offroad',
  trackside: 'trackside',
});
const BORDER_KEYS = [
  'borderSide',
  'borderEntry',
  'borderApex',
  'borderExit',
  'apexPosition',
  'innerApexWidth',
  'outerApexWidth',
  'innerApexPosition',
  'outerApexPosition',
  'borderMount',
  'borderJoint',
];
/** The piece settings each part covers. */
export const PACK_SECTION_KEYS = Object.freeze({
  borders: BORDER_KEYS,
  markings: [...Object.keys(MARKING_DEFAULTS), 'whiteLineGroove'],
  texture: TEXTURE_KEYS,
  offroad: OFFROAD_KEYS,
  trackside: Object.keys(TRACKSIDE_DEFAULTS),
});
const isTurnout = (params: { special?: { type: string } }) => params.special?.type === 'turnout';
/**
 * The settings a pack's rules give this piece for one part, or null when the
 * pack has no rule for it or the piece does not take it.
 */
export function packSectionFor(section: string, rules: PackRuleExtras = {}, params: TrackParams) {
  if (section === 'borders')
    return rules.borders && takesPackBorders(params) ? packBorderParams(rules.borders, params.kind) : null;
  if (section === 'markings')
    return rules.markings && !isTurnout(params) ? validatePackMarkings(rules.markings) : null;
  if (section === 'texture')
    return rules.texture && takesRoadTexture(params) ? { ...TEXTURE_DEFAULTS, ...rules.texture } : null;
  if (section === 'offroad')
    return rules.offroad && takesOffroad(params) ? packOffroadParams(rules.offroad, params) : null;
  if (section === 'trackside')
    return rules.trackside && !isTurnout(params) ? { ...TRACKSIDE_DEFAULTS, ...rules.trackside } : null;
  return null;
}
// Left out or at its default is the same, and with no surface and no holes the rest does nothing.
const sameOffroad = (a: object, b: object) => {
  const [x, y] = [offroadSettings(a as Named), offroadSettings(b as Named)];
  return (idleOffroad(x) && idleOffroad(y)) || JSON.stringify(x) === JSON.stringify(y);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** The parts in which this piece has settings of its own, not its pack's. */
export function packDifferences(params: TrackParams, rules: PackRuleExtras = {}) {
  const have = { ...defaultTrack(), ...params, ...textureSettings(params), ...markingsOf(params as Partial<TrackParams>) };
  return new Set(
    PACK_SECTIONS.filter((section) => {
      const want = packSectionFor(section, rules, params);
      if (section === 'offroad') return want && !sameOffroad(params, want);
      return want && Object.entries(want).some(([key, value]) => !same((have as Named)[key], value));
    }),
  );
}
/** This piece with its pack's settings for these parts. */
export function withPackSections(params: TrackParams, rules: PackRuleExtras, sections: readonly string[]) {
  const next = { ...params };
  for (const section of sections) {
    const want = packSectionFor(section, rules, params);
    if (!want) continue;
    if (section === 'markings') delete (next as Named).whiteLineGroove;
    for (const [key, value] of Object.entries(want))
      if (value === undefined) delete (next as Named)[key];
      else (next as Named)[key] = value;
  }
  return next;
}
/** The parts an edit of a piece changed. */
export function changedPackSections(before: Named, after: Named) {
  return PACK_SECTIONS.filter((section) =>
    section === 'offroad' ? !sameOffroad(before, after) : PACK_SECTION_KEYS[section].some((key) => !same(before[key], after[key])),
  );
}
/**
 * The rule a pack takes from one of its pieces for a part. A straight has no
 * apex of its own, so the pack keeps the apex it has for its corners.
 */
export function packSectionFrom(section: string, params: Partial<TrackParams>, rules: PackRuleExtras = {}) {
  if (section === 'borders')
    return validatePackBorders({
      borderSide: params.borderSide ?? 'none',
      borderWidth: params.borderEntry ?? BORDER_DEFAULTS.borderWidth,
      borderApexWidth:
        params.kind === 'curve'
          ? (params.outerApexWidth ?? params.innerApexWidth ?? params.borderApex ?? BORDER_DEFAULTS.borderApexWidth)
          : (rules.borders?.borderApexWidth ?? BORDER_DEFAULTS.borderApexWidth),
      borderMount: params.borderMount ?? 'none',
      borderJoint: params.borderJoint ?? 'none',
    });
  if (section === 'markings') return validatePackMarkings(markingsOf(params));
  if (section === 'texture') return validatePackTexture(textureSettings(params));
  if (section === 'offroad') return validatePackOffroad(offroadSettings(params));
  return validatePackTrackside(
    Object.fromEntries(Object.keys(TRACKSIDE_DEFAULTS).map((key) => [key, (params as Named)[key] ?? (TRACKSIDE_DEFAULTS as Named)[key]])),
  );
}
/** The extra parts of a pack's rules, kept when its dimensions are saved. */
export const packRuleExtras = (rules: Named = {}) =>
  Object.fromEntries(['trackside', 'markings', 'texture', 'borders', 'offroad'].filter((k) => rules[k] !== undefined).map((k) => [k, rules[k]]));
/** Whether a piece takes this part of its pack's rules at all. */
export const takesPackSection = (section: string, params: TrackParams) =>
  packSectionFor(section, { borders: BORDER_DEFAULTS, markings: {}, texture: {}, trackside: {}, offroad: {} }, params) !== null;
