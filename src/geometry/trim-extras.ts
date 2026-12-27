// The add-ons of trim-linkbridge.ts for paddock-extras.ts.
import { LINK_BRIDGE_FIELDS, idleLinkBridge, linkBridgeOnTable, linkBridgePlan, type LinkBridgeSettings } from './trim-linkbridge.ts';
import type { Field } from './extra-fields.ts';
import type { WallPlace, WallPlan } from './wall-room.ts';

export const TRIM_TYPES = [['linkbridge', 'Link bridge']] as const;
export type TrimType = (typeof TRIM_TYPES)[number][0];
export const TRIM_FIELDS: Readonly<Record<TrimType, readonly Field[]>> = { linkbridge: LINK_BRIDGE_FIELDS };
interface Entry { type: string; [key: string]: unknown }
export const isTrimExtra = (e: { type: string }): boolean => Object.hasOwn(TRIM_FIELDS, e.type);
export const trimOnTable = (e: Entry) => e.type === 'linkbridge' && linkBridgeOnTable(e);
export const trimIdle = (e: Entry): string[] => idleLinkBridge(e);
export const trimPlan = (e: Entry, P: WallPlace, name?: string): WallPlan => linkBridgePlan(e as unknown as LinkBridgeSettings, P, name);
