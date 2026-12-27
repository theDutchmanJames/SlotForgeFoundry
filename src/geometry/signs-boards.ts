// Signs of the user's own words on a wall, a railing or an awning: one or up to
// six in a row, all alike but for what they say; and a sign with the user's own
// picture. Extras (extras.ts), glued on by their backs.
import { num, pick, real, words, type Field } from './extra-fields.ts';
import { boardPick, checkPictured, checkSign, letterPick, rimPicks, signDeep, signSolid, SIGN_SHAPES, type SignLook } from './signs-face.ts';
import { placeFields, spotFor, type Placed } from './signs-place.ts';
import { OUT, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';

export const SIGN_MOST = 6;
const FIRST = ['RACE CONTROL', 'PADDOCK', 'TIMING', 'OFFICE', 'TICKETS', 'CAFE'];
const shapePick = (of: string) => pick('shape', 'Shape', of, ...SIGN_SHAPES);
export const SIGN_FIELDS: readonly Field[] = [
  ...placeFields(40, 44), real('count', 'Signs in the row', 1, 1, SIGN_MOST, true), num('width', 'Width of each', 56, 12, 180), num('height', 'Height of each', 16, 6, 120), num('gap', 'Between two', 6, 1, 200),
  shapePick('round'), boardPick('doors'), letterPick(), ...rimPicks(), ...FIRST.map((of, i) => words('text' + (i + 1), 'Words on sign ' + (i + 1), of)),
];
export interface SignSettings extends Placed, SignLook { count: number; width: number; height: number; gap: number; [text: `text${number}`]: string }
export const idleSigns = (e: { [key: string]: unknown }) => [...(Number(e.count) > 1 ? [] : ['gap']), ...(e.rim === 'none' ? ['rimColour'] : []), ...Array.from({ length: SIGN_MOST }, (_, i) => i + 1).filter((i) => i > Number(e.count)).map((i) => 'text' + i)];

export function signsPlan(e: SignSettings, P: WallPlace, name = 'Row of signs'): WallPlan {
  const n = e.count, W = n * e.width + (n - 1) * e.gap, deep = signDeep(), H = e.height, each = Array.from({ length: n }, (_, i) => ({ text: e[`text${i + 1}`], x: (i - (n - 1) / 2) * (e.width + e.gap), of: n > 1 ? name + ', sign ' + (i + 1) : name }));
  for (const s of each) checkSign(e, e.width, H, s.text, s.of);
  const { z0, y, cover } = spotFor(e, P, name, W, H, deep);
  const items = each.map((s, i): WallItem => ({ key: 'sign-' + (i + 1), name: n > 1 ? ', sign ' + (i + 1) : '', role: 'wall', up: OUT, apart: [0, -24, 0], ...(cover && { clear: 'y' as const }), make: (T) => signSolid(T, e, { x: s.x, z: z0 + H / 2, w: e.width, h: H, y, text: s.text }, s.of) }));
  return { items, from: e.at - W / 2 - 0.2, to: e.at + W / 2 + 0.2, deep: deep - y + 0.2, mirrored: false, at: e.at, high: [z0, z0 + H], ...(!cover && { on: [] }) };
}

export const PICTURE_FIELDS: readonly Field[] = [
  ...placeFields(40, 44), { key: 'picture', label: 'Your picture', of: '', picture: true }, num('width', 'Width', 40, 12, 180), num('height', 'Height', 40, 10, 180), shapePick('rect'), boardPick('white'), ...rimPicks(), words('text', 'Words under it'), letterPick(),
];
export interface PictureSettings extends Placed, SignLook { picture: string; width: number; height: number; text: string }
export const idlePicture = (e: { [key: string]: unknown }) => [...(e.rim === 'none' ? ['rimColour'] : []), ...(e.text || (e.rim !== 'none' && e.rimColour === 'letters') ? [] : ['letters'])];
export function picturePlan(e: PictureSettings, P: WallPlace, name = 'Picture sign'): WallPlan {
  const deep = signDeep(), W = e.width, H = e.height;
  // Until a file is chosen it is a sign with its words alone.
  if (e.picture) checkPictured(e, W, H, e.text, e.picture, name); else checkSign(e, W, H, e.text, name);
  const { z0, y, cover } = spotFor(e, P, name, W, H, deep);
  const items: WallItem[] = [{ key: 'sign', name: '', role: 'wall', up: OUT, apart: [0, -24, 0], ...(cover && { clear: 'y' as const }), make: (T) => signSolid(T, e, { x: 0, z: z0 + H / 2, w: W, h: H, y, text: e.text, picture: e.picture }, name) }];
  return { items, from: e.at - W / 2 - 0.2, to: e.at + W / 2 + 0.2, deep: deep - y + 0.2, mirrored: false, at: e.at, high: [z0, z0 + H], ...(!cover && { on: [] }) };
}
