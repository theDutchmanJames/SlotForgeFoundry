// Signs, notice boards, loudspeakers and lamps in one place, for
// paddock-extras.ts: what is made to a plan against its wall, a railing or an
// awning (wall-room.ts). What goes on a flat roof is with the add-ons that stand
// there (extras.ts): the sign on a frame, and the loudspeakers on its corners.
import { PICTURE_FIELDS, SIGN_FIELDS, idlePicture, idleSigns, picturePlan, signsPlan, type PictureSettings, type SignSettings } from './signs-boards.ts';
import { NOTICE_FIELDS, idleNotice, noticePlan, type NoticeSettings } from './signs-notice.ts';
import { FRAME_SIGN_FIELDS, frameSignPlan, idleFrameSign, type FrameSignSettings } from './signs-roof.ts';
import { ROOF_SPEAKER_FIELDS, SPEAKER_FIELDS, idleSpeakers, roofSpeakersPlan, speakersOnTable, speakersPlan, type RoofSpeakerSettings, type SpeakerSettings } from './signs-speakers.ts';
import type { Field } from './extra-fields.ts';
import type { PlainPart } from './plain-kind.ts';
import type { WallPlace, WallPlan } from './wall-room.ts';

export const SIGN_TYPES = [['noticeboard', 'Notice board'], ['signs', 'Row of signs'], ['picturesign', 'Picture sign'], ['speakers', 'Row of loudspeakers or lights']] as const;
export type SignType = (typeof SIGN_TYPES)[number][0];
export const SIGN_TYPE_FIELDS: Readonly<Record<SignType, readonly Field[]>> = { noticeboard: NOTICE_FIELDS, signs: SIGN_FIELDS, picturesign: PICTURE_FIELDS, speakers: SPEAKER_FIELDS };
interface Entry { type: string; [key: string]: unknown }
export const isSign = (e: { type: string }): boolean => Object.hasOwn(SIGN_TYPE_FIELDS, e.type);
export const signOnTable = (e: Entry) => e.type === 'speakers' && speakersOnTable(e);
export const signIdle = (e: Entry): string[] => (e.type === 'noticeboard' ? idleNotice(e) : e.type === 'signs' ? idleSigns(e) : e.type === 'picturesign' ? idlePicture(e) : idleSpeakers(e));
export function signPlan(e: Entry, P: WallPlace, name?: string): WallPlan {
  if (e.type === 'noticeboard') return noticePlan(e as unknown as NoticeSettings, P, name);
  if (e.type === 'signs') return signsPlan(e as unknown as SignSettings, P, name);
  return e.type === 'picturesign' ? picturePlan(e as unknown as PictureSettings, P, name) : speakersPlan(e as unknown as SpeakerSettings, P, name);
}

/** What stands on a flat roof. */
export const ROOF_SIGN_TYPES = [['framesign', 'Roof sign on a frame'], ['roofspeakers', 'Loudspeaker or light on a roof']] as const;
export const ROOF_SIGN_FIELDS: Readonly<Record<(typeof ROOF_SIGN_TYPES)[number][0], readonly Field[]>> = { framesign: FRAME_SIGN_FIELDS, roofspeakers: ROOF_SPEAKER_FIELDS };
export const isRoofSign = (e: { type: string }): boolean => Object.hasOwn(ROOF_SIGN_FIELDS, e.type);
export const roofSignIdle = (e: Entry): string[] => (e.type === 'framesign' ? idleFrameSign(e) : []);
/** Its boxes on the plan of the top storey, and its parts. */
export function roofSignPlan(e: Entry, P: WallPlace, name?: string): { boxes: number[][]; items: () => PlainPart[] } {
  if (e.type === 'roofspeakers') return roofSpeakersPlan(e as unknown as RoofSpeakerSettings, P, name);
  const s = e as unknown as FrameSignSettings, p = frameSignPlan(s, P, name);
  return { boxes: [[s.x - p.ax, s.y - p.ay, s.x + p.ax, s.y + p.ay]], items: p.items };
}
