// The add-ons of the desert and of a modern city at night in one place, for
// paddock-extras.ts: a covered walkway, roof beams and a glass front, each made
// to a plan against its wall (wall-room.ts).
import { BEAM_FIELDS, beamPlan, type BeamSettings } from './desert-beams.ts';
import { WALKWAY_FIELDS, idleWalkway, walkwayPlan, type WalkwaySettings } from './desert-walkway.ts';
import { FRONT_FIELDS, frontPlan, idleFront, type FrontSettings } from './nightcity-front.ts';
import type { Field } from './extra-fields.ts';
import type { WallPlace, WallPlan } from './wall-room.ts';

export const DESERT_TYPES = [['coveredwalk', 'Covered walkway'], ['roofbeams', 'Row of roof beams'], ['glassfront', 'Glass front']] as const;
export type DesertType = (typeof DESERT_TYPES)[number][0];
export const DESERT_FIELDS: Readonly<Record<DesertType, readonly Field[]>> = { coveredwalk: WALKWAY_FIELDS, roofbeams: BEAM_FIELDS, glassfront: FRONT_FIELDS };
interface Entry { type: string; [key: string]: unknown }
export const isDesert = (e: { type: string }): boolean => Object.hasOwn(DESERT_FIELDS, e.type);
export const desertOnTable = (e: Entry) => e.type === 'coveredwalk';
export const desertIdle = (e: Entry): string[] => (e.type === 'coveredwalk' ? idleWalkway(e) : e.type === 'glassfront' ? idleFront(e) : []);
export function desertPlan(e: Entry, P: WallPlace, name?: string): WallPlan {
  if (e.type === 'coveredwalk') return walkwayPlan(e as unknown as WalkwaySettings, P, name);
  return e.type === 'roofbeams' ? beamPlan(e as unknown as BeamSettings, P, name) : frontPlan(e as unknown as FrontSettings, P, name);
}
