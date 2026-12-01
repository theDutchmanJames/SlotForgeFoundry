import {
  defaultTrack,
  trackParameters,
  validateTrack,
  buildTrack,
  TRACK_PROFILE_LIMITS,
  CONNECTOR_MODES,
} from './track.ts';
import { importedTrackPaths } from './geometry/import-track.ts';
import { BRAID_STYLES, braidRaised } from './geometry/solids.ts';
import { JOINT_FIT_LIMITS, TAB_SIZE_LIMITS } from './geometry/joint-fit.ts';
import { clipSpec, currentClipType } from './geometry/clip-types.ts';
import {
  SCREW_CLIP_LABELS,
  SCREW_CLIP_LIMITS,
  SCREW_DIRECTIONS,
} from './geometry/screw-clip.ts';
import { checkProject, newProject } from './project.ts';
import { refreshCustomTrack } from './custom-track.ts';
import { defaultPackRules } from './track-pack-rules.ts';
import { defaultStartingGrid } from './geometry/starting-grid.ts';
import type { TrackParams } from './track.ts';
import type { CustomRecipe } from './custom-track.ts';
import type { Wasm } from './types.ts';

/** The shared print profile of a pack: the settings every piece takes, any subset of them. */
export type LibraryProfile = Partial<TrackParams>;
/** A track piece as the library keeps it: its settings and what it was drawn from. */
export interface LibraryTrack {
  params: TrackParams;
  // any: a drawn plan from saved data, checked by checkProject() and importedTrackPaths()
  plan?: any;
  custom?: CustomRecipe | null;
  sourceName?: string;
  /** Which corner of the R1 to R8 family this is, and the family's R1 inner road edge. */
  curveFamily?: { index?: number; r1InnerRadius?: number };
}

// A recipe owns its drawing, centreline, connectors' locations and print
// segments. A collection can link any subset of these physical dimensions.
const sizes = {
  ...TRACK_PROFILE_LIMITS,
  tabWidth: TAB_SIZE_LIMITS.width,
  tabLength: TAB_SIZE_LIMITS.length,
  tabThickness: TAB_SIZE_LIMITS.thickness,
  tabClearance: JOINT_FIT_LIMITS.tab,
  clipClearance: JOINT_FIT_LIMITS.tab, // Version one used the wider tab range.
};
// The Kevan Sideclip settings. A pack that never set them leaves them out.
const screwSizes = SCREW_CLIP_LIMITS;
export const SCREW_PROFILE_FIELDS = Object.freeze([...Object.keys(screwSizes), 'screwDirection']);
export const SHARED_PROFILE_FIELDS = Object.freeze([
  ...Object.keys(sizes),
  'hollow',
  'reinforcement',
  'roadCentreLine',
  'braidStyle',
  'joint',
  'clipType',
  'jointFitVersion',
  ...SCREW_PROFILE_FIELDS,
]);
const record = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);

// any: a saved profile or one read from a form, checked here
export function validateLibraryProfile(profile: any): LibraryProfile {
  if (!record(profile)) throw Error('The collection needs a shared profile.');
  // A sparse collection links only the settings present in its profile.
  if (Object.hasOwn(profile, 'clipType'))
    profile = { ...profile, clipType: currentClipType(profile.clipType) };
  if (profile.jointFitVersion === 1) {
    profile = { ...profile, jointFitVersion: 2 };
    if (Number.isFinite(profile.clipClearance)) {
      profile.tabClearance = profile.clipClearance;
      profile.clipClearance = Math.min(
        profile.clipClearance,
        JOINT_FIT_LIMITS.clip[1],
      );
    }
  }
  // any: the values are not checked yet
  for (const [key, value] of Object.entries<any>(profile)) {
    if (!SHARED_PROFILE_FIELDS.includes(key))
      throw Error('Unknown collection profile setting: ' + key);
    if (key === 'tabThickness' && value === null) continue;
    if (SCREW_PROFILE_FIELDS.includes(key)) {
      if (value === null) continue;
      if (key === 'screwDirection') {
        if (!SCREW_DIRECTIONS.includes(value))
          throw Error('Choose from the top, from the bottom or per road side for the screws.');
        continue;
      }
      const [min, max] = screwSizes[key as keyof typeof screwSizes];
      if (!Number.isFinite(value) || value < min || value > max)
        throw Error(SCREW_CLIP_LABELS[key as keyof typeof SCREW_CLIP_LABELS] + ' must be between ' + min + ' and ' + max + '.');
      continue;
    }
    if (key === 'hollow') {
      if (typeof value !== 'boolean')
        throw Error('Choose a hollow or solid track body.');
    } else if (key === 'reinforcement') {
      if (typeof value !== 'boolean') throw Error('Choose whether to reinforce the underside.');
    } else if (key === 'roadCentreLine') {
      if (!['none', 'solid', 'dashed'].includes(value))
        throw Error('Choose off, solid or dashed for the centre line.');
    } else if (key === 'braidStyle') {
      if (!BRAID_STYLES.includes(value))
        throw Error('Choose a recessed or a raised braid.');
    } else if (key === 'joint') {
      if (!CONNECTOR_MODES.includes(value))
        throw Error('Choose a valid road connector mode.');
    } else if (key === 'clipType') {
      if (
        value !== null &&
        (typeof value !== 'string' || !clipSpec({ clipType: value } as Parameters<typeof clipSpec>[0]))
      )
        throw Error('Choose a valid collection clip type.');
    } else if (key === 'jointFitVersion') {
      if (![1, 2].includes(value))
        throw Error('Unknown connector fit version.');
    } else {
      const [min, max] =
        key === 'clipClearance' && profile.jointFitVersion === 2
          ? JOINT_FIT_LIMITS.clip
          : sizes[key as keyof typeof sizes];
      if (!Number.isFinite(value) || value < min || value > max)
        throw Error(`${key} must be between ${min} and ${max} mm.`);
    }
  }
  if (
    profile.slotDepth >= profile.height ||
    (profile.hollow && profile.slotDepth + profile.wall > profile.height)
  )
    throw Error(
      'Slot depth leaves insufficient material below the guide slot.',
    );
  if (profile.hollow && profile.deck >= profile.height)
    throw Error('The deck must leave space inside the hollow body.');
  // The recess depth plays no part while the strips sit on raised lands.
  if (
    !braidRaised(profile) &&
    (profile.braidDepth > profile.slotDepth ||
      profile.braidDepth >= profile.height ||
      (profile.hollow && profile.braidDepth >= profile.deck))
  )
    throw Error(
      'The braid recess must stay within the deck and above the slot floor.',
    );
  return profile;
}

export function profileFromTrack(track: { params: TrackParams }): LibraryProfile {
  const p = trackParameters(track.params);
  return Object.fromEntries(
    SHARED_PROFILE_FIELDS.map((key): [string, unknown] => [key, p[key as keyof typeof p] ?? null]).filter(
      ([key, value]) => value !== null || !SCREW_PROFILE_FIELDS.includes(key),
    ),
  );
}

export function trackWithProfile(track: LibraryTrack, profile: LibraryProfile = {}) {
  if (!record(track?.params))
    throw Error('A library piece needs editable track settings.');
  profile = validateLibraryProfile(profile);
  const recipe = structuredClone(track);
  recipe.params = trackParameters({ ...recipe.params, ...profile });
  const resolved = recipe.custom ? refreshCustomTrack(recipe) : recipe;
  checkProject({ ...newProject(), track: resolved });
  const p = resolved.params;
  validateLibraryProfile(profileFromTrack(resolved));
  validateTrack(p);
  if (p.kind === 'import') importedTrackPaths(p as Parameters<typeof importedTrackPaths>[0], resolved.plan);
  return resolved;
}

// Run inside the geometry worker before committing a collection change.
// This catches collisions at the real tab positions, plus short or narrow
// pieces whose shared dimensions would make printable joints impossible.
export function validateLibraryTrack(wasm: Wasm, track: LibraryTrack) {
  const recipe = trackWithProfile(track);
  const parts = buildTrack(wasm, recipe.params, recipe.plan);
  for (const part of parts) part.solid.delete();
  return true;
}

export function starterPack(lanes = 2) {
  const singleLane = lanes === 1;
  const rules = defaultPackRules();
  if (singleLane) Object.assign(rules, { width: 100, lanes: 1, angle: 30 });
  const common = {
    ...defaultTrack(),
    width: rules.width,
    lanes: rules.lanes,
    laneSpacing: rules.laneSpacing,
    height: 10,
    hollow: true,
    deck: 2,
    wall: 2,
    slotWidth: 3,
    slotDepth: 8,
    braidWidth: 5,
    braidDepth: 0.5,
    braidGap: 0.6,
    joint: 'clips',
    // A centred guide occupies the middle of the joint. Flanking clips let
    // either end mate to either end of another single-lane piece.
    ...(singleLane ? { connectorCounts: { seamClips: 2 } } : {}),
  };
  const piece = (name: string, shape: Partial<TrackParams>) => ({
    name,
    track: {
      params: { ...structuredClone(common), ...shape },
      plan: null,
      sourceName: '',
    },
  });
  const pieces = [
    piece('Full straight', { kind: 'straight', length: 200 }),
    piece('Half straight', { kind: 'straight', length: 100 }),
    piece('Quarter straight', { kind: 'straight', length: 50 }),
    piece('Starting grid', {
      kind: 'straight', length: 200,
      startingGrid: defaultStartingGrid({ ...common, kind: 'straight', length: 200 }),
    }),
  ];
  // Both families start on the same inner edge and use the same angular
  // tessellation. Two nested single-lane roads span one two-lane road.
  // Every piece starts whole, in one road segment: cutting a piece to fit a
  // print plate is a choice made in Track Set or with Segment for printing.
  for (let i = 0; i < 6; i++) {
    pieces.push(
      piece('R' + (i + 1) + ' corner', {
        kind: 'curve',
        radius: rules.r1InnerRadius + (i + 0.5) * common.width,
        angle: 30,
        curveGridRadius: 1400,
      }),
    );
  }
  return {
    name: singleLane ? 'SlotForge Basic Single Lane' : 'SlotForge Basic',
    rules,
    profile: profileFromTrack(pieces[0].track),
    pieces,
  };
}
