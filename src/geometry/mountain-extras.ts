// The add-ons of a mountain pass and of the seaside in one place, for
// paddock-extras.ts: carved eaves, a timber balcony, a bell gable, a cable car
// platform and a slipway against a wall (wall-room.ts), and the lamp room of a
// lighthouse on a flat roof (seaside-lightroom.ts).
import { BELL_GABLE_FIELDS, bellGablePlan, idleBellGable, type BellGableSettings } from './mountain-bellgable.ts';
import { CABLE_DOCK_FIELDS, cableDockPlan, idleCableDock, type CableDockSettings } from './mountain-cabledock.ts';
import { EAVES_FIELDS, eavesPlan, idleEaves, type EavesSettings } from './mountain-eaves.ts';
import { LONG_BALCONY_FIELDS, longBalconyPlan, type LongBalconySettings } from './mountain-balcony.ts';
import { SLIPWAY_FIELDS, idleSlipway, slipwayPlan, type SlipwaySettings } from './seaside-slipway.ts';
import type { Field } from './extra-fields.ts';
import type { WallPlace, WallPlan } from './wall-room.ts';

export const MOUNTAIN_TYPES = [['eaves', 'Carved eaves'], ['longbalcony', 'Timber balcony'], ['bellgable', 'Bell gable'], ['cabledock', 'Cable car platform'], ['slipway', 'Slipway']] as const;
export type MountainType = (typeof MOUNTAIN_TYPES)[number][0];
export const MOUNTAIN_FIELDS: Readonly<Record<MountainType, readonly Field[]>> = { eaves: EAVES_FIELDS, longbalcony: LONG_BALCONY_FIELDS, bellgable: BELL_GABLE_FIELDS, cabledock: CABLE_DOCK_FIELDS, slipway: SLIPWAY_FIELDS };
interface Entry { type: string; [key: string]: unknown }
export const isMountain = (e: { type: string }): boolean => Object.hasOwn(MOUNTAIN_FIELDS, e.type);
export const mountainOnTable = (e: Entry) => e.type === 'slipway';
export const mountainIdle = (e: Entry): string[] => (e.type === 'eaves' ? idleEaves(e) : e.type === 'bellgable' ? idleBellGable(e) : e.type === 'cabledock' ? idleCableDock(e) : e.type === 'slipway' ? idleSlipway(e) : []);
export function mountainPlan(e: Entry, P: WallPlace, name?: string): WallPlan {
  if (e.type === 'eaves') return eavesPlan(e as unknown as EavesSettings, P, name);
  if (e.type === 'longbalcony') return longBalconyPlan(e as unknown as LongBalconySettings, P, name);
  if (e.type === 'bellgable') return bellGablePlan(e as unknown as BellGableSettings, P, name);
  return e.type === 'cabledock' ? cableDockPlan(e as unknown as CableDockSettings, P, name) : slipwayPlan(e as unknown as SlipwaySettings, P, name);
}
