import { drawKeySpec, retainedClipSpec } from './keeper-dimensions.ts';
import { SCREW_CLIP_TYPE, screwClipSpec, type ScrewPack } from './screw-clip.ts';

const clips = {
  'carrera-retained': {
    ...retainedClipSpec('Carrera with two keepers', 60, 14.8, 4.5),
    keeperOffsets: [-15, 15],
    clipName: 'Carrera clip',
  },
};

/** The fields of a piece that choose its connector clip. */
interface ClipParams {
  clipType?: string | null;
  jointFitVersion?: number;
  height: number;
}
/** A clip as drawKeySpec(), screwClipSpec() or the table above give it. */
interface ClipSource {
  name: string;
  clipName?: string;
  width: number;
  length: number;
  thickness: number;
  minimumHeight: number;
  keeperOffsets: number[];
  retained?: boolean;
  screw?: boolean;
  // Filled in by clipSpec() where a clip has none.
  pocketHalfWidth?: number;
  seatHeight?: number;
  roofThickness?: number;
  retainerWidth?: number;
  retainerThickness?: number;
  verticalClearance?: number;
}

export function currentClipType(type: string | null | undefined): string {
  if (type == null || type === '' || type === 'slotforge') return 'draw-key';
  return type === 'carrera' ? 'carrera-retained' : type;
}

export function clipSpec(p: ClipParams) {
  if (!p.clipType || p.jointFitVersion === 1) return null;
  const type = currentClipType(p.clipType);
  const spec: ClipSource | false =
    type === 'draw-key'
      ? drawKeySpec(p.height)
      : type === SCREW_CLIP_TYPE
        ? screwClipSpec(p as ScrewPack) // clipType is set here: it is the screw clip
        : Object.hasOwn(clips, type) && clips[type as keyof typeof clips];
  if (!spec)
    throw Error(
      'Choose a supported connector in the project clip type settings.',
    );
  return {
    pocketHalfWidth: spec.width / 2,
    seatHeight: 0.3,
    clipName: spec.retained ? spec.name : spec.name + ' clip',
    ...spec,
    type,
    reach: spec.length / 2,
    halfWidth: spec.width / 2,
  };
}

export function clipAttribution(p: { clipType?: string | null }) {
  // Preserve the source credit when editing a previously exported STL.
  const type = p.clipType;
  if (!['carrera', 'carrera-retained', 'slotforge'].includes(type as string)) return null;
  return [
    'Carrera Slotcar Track Connector Clip by URSUS (@URSUS_570437).',
    'https://www.printables.com/model/1163344-carrera-slotcar-track-connector-clip',
    'Creative Commons Attribution-ShareAlike 4.0 International',
    'https://creativecommons.org/licenses/by-sa/4.0/',
    type !== 'slotforge'
      ? 'Original clip by URSUS supplies the source geometry. The project file records any further edits made in the STL editor.'
      : 'The embedded STL is a SlotForge adaptation of the URSUS fork, licensed CC BY-SA 4.0.',
  ].join('\n');
}

function clipCredit(type: string | null | undefined) {
  if (!['carrera', 'carrera-retained', 'slotforge'].includes(type as string))
    return undefined;
  return (
    'URSUS printables.com/model/1163344 CC BY-SA 4.0 | ' +
    (type === 'slotforge' ? 'SlotForge adapted clip' : 'original clip')
  );
}

export function clipSTLHeader(type: string | null | undefined) {
  const credit = clipCredit(type);
  return credit && credit + ' source';
}

// Binary STL has no standard metadata field. Recognize the two headers this
// app writes so opening a previously exported clip preserves its credit.
export function clipTypeFromHeader(bytes: Uint8Array) {
  const header = new TextDecoder().decode(bytes.subarray(0, 80));
  return ['carrera', 'slotforge'].find((type) =>
    // Both types have a credit.
    header.startsWith(clipCredit(type)!),
  );
}
