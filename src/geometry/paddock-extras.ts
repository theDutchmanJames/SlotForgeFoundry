// The add-ons of the paddock and of endurance racing in one place, for
// extras.ts: a glass gallery, a position board, a fabric awning and a tyre
// rack, each made to a plan against its wall (wall-room.ts).
import { AWNING_FIELDS, awningOnTable, awningPlan, idleAwning, type AwningSettings } from './paddock-awning.ts';
import { GALLERY_FIELDS, galleryPlan, idleGallery, type GallerySettings } from './endurance-gallery.ts';
import { POSITION_FIELDS, idlePositions, positionPlan, type PositionSettings } from './endurance-board.ts';
import { RACK_FIELDS, rackPlan, type RackSettings } from './paddock-tyres.ts';
import { DESERT_FIELDS, DESERT_TYPES, desertIdle, desertOnTable, desertPlan, isDesert } from './desert-extras.ts';
import { MOUNTAIN_FIELDS, MOUNTAIN_TYPES, isMountain, mountainIdle, mountainOnTable, mountainPlan } from './mountain-extras.ts';
import { TRIM_FIELDS, TRIM_TYPES, isTrimExtra, trimIdle, trimOnTable, trimPlan } from './trim-extras.ts';
import { SIGN_TYPES, SIGN_TYPE_FIELDS, isSign, signIdle, signOnTable, signPlan } from './signs-extras.ts';
import type { WallPlace, WallPlan } from './wall-room.ts';
import type { Field } from './extra-fields.ts';

export const PADDOCK_TYPES = [['gallery', 'Glass gallery'], ['positions', 'Position board'], ['fabricawning', 'Fabric awning'], ['tyrerack', 'Tyre rack'], ...DESERT_TYPES, ...MOUNTAIN_TYPES, ...TRIM_TYPES, ...SIGN_TYPES] as const;
export type PaddockType = (typeof PADDOCK_TYPES)[number][0];
export const PADDOCK_FIELDS: Readonly<Record<PaddockType, readonly Field[]>> = { gallery: GALLERY_FIELDS, positions: POSITION_FIELDS, fabricawning: AWNING_FIELDS, tyrerack: RACK_FIELDS, ...DESERT_FIELDS, ...MOUNTAIN_FIELDS, ...TRIM_FIELDS, ...SIGN_TYPE_FIELDS };
interface Entry { type: string; [key: string]: unknown }
export const isPaddock = (e: { type: string }): boolean => Object.hasOwn(PADDOCK_FIELDS, e.type);
/** Whether it stands on the table; the others hang on their wall, on a building on a stand too. */
export const paddockOnTable = (e: Entry) => desertOnTable(e) || mountainOnTable(e) || trimOnTable(e) || signOnTable(e) || e.type === 'tyrerack' || (e.type === 'gallery' && e.held === 'posts') || (e.type === 'fabricawning' && awningOnTable(e));
export const paddockIdle = (e: Entry): string[] => (isTrimExtra(e) ? trimIdle(e) : isSign(e) ? signIdle(e) : isMountain(e) ? mountainIdle(e) : e.type === 'gallery' ? idleGallery(e) : e.type === 'positions' ? idlePositions(e) : e.type === 'fabricawning' ? idleAwning(e) : desertIdle(e));
export function paddockPlan(e: Entry, P: WallPlace, name?: string): WallPlan {
  if (isDesert(e)) return desertPlan(e, P, name);
  if (isSign(e)) return signPlan(e, P, name);
  if (isMountain(e)) return mountainPlan(e, P, name);
  if (isTrimExtra(e)) return trimPlan(e, P, name);
  if (e.type === 'gallery') return galleryPlan(e as unknown as GallerySettings, P, name);
  if (e.type === 'positions') return positionPlan(e as unknown as PositionSettings, P, name);
  return e.type === 'fabricawning' ? awningPlan(e as unknown as AwningSettings, P, name) : rackPlan(e as unknown as RackSettings, P, name);
}
type OnWalls = { wall: string; box: readonly number[]; close?: boolean }[];
/** Each of them keeps clear of every other add-on on its wall, over the height each takes there. */
export function checkPaddock(list: readonly Entry[], names: readonly string[], where: (i: number) => OnWalls) {
  if (!list.some(isPaddock)) return;
  const on = list.map((_, i) => where(i));
  list.forEach((e, i) => {
    if (!isPaddock(e)) return;
    on.forEach((others, j) => {
      if (j === i || (j < i && isPaddock(list[j]))) return;
      for (const p of on[i]) for (const q of others) if (p.wall === q.wall && p.box[0] < q.box[2] && q.box[0] < p.box[2] && p.box[1] < q.box[3] && q.box[1] < p.box[3]) throw Error(names[i] + (p.close ? ' has a cloth side where the ' + names[j].toLowerCase() + ' is: move one of them, or leave that side open.' : ' runs into ' + names[j].toLowerCase() + ': move one of them.'));
    });
  });
}
