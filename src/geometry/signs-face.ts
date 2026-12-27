// The face of a sign for all that carries one: the add-ons of signs-extras.ts,
// the boards of a grandstand (signs-stand.ts) and the sign on a roof. A board in
// one of five shapes with a raised rim, its words broken into lines so that they
// are as large as they can be, or the user's own picture (signs-picture.ts).
// Drawn standing along x and z, facing -y; it prints on its back.
import { painted } from './building-texture.ts';
import { pick, type Field } from './extra-fields.ts';
import { LETTERING, checkText, fitHeight, textShape, textWidth } from './lettering.ts';
import { O, X, Z, rect, thick } from './plain-shapes.ts';
import { checkShows, pictureSize, pictureSolids, readPicture } from './signs-picture.ts';
import { detailScale } from './thickness.ts';
import { BRIGHT_PAINTS, PAINTS, paintKey } from './wall-paints.ts';
import { OUT, type Tools } from './wall-room.ts';
import type { CrossSection, Manifold, Ring, Vec2 } from '../types.ts';

export const SIGN_SHAPES: [string, string][] = [['rect', 'Rectangle'], ['round', 'Rounded'], ['oval', 'Oval'], ['diamond', 'Diamond'], ['banner', 'Banner']];
const PAINT_LIST = [...PAINTS, ...BRIGHT_PAINTS.filter(([id]) => ['brightRed', 'orange', 'yellow', 'brightBlue'].includes(id))];
/** The colours of a sign: the building's own, or a paint by name. */
export const SIGN_COLOURS: [string, string][] = [['doors', 'As the doors'], ['trim', 'As the windows and trim'], ...PAINT_LIST.map(([id, name]): [string, string] => [id, name])];
export const RIMS: [string, string][] = [['line', 'A raised rim'], ['double', 'Two lines'], ['none', 'None']];
export const boardPick = (of: string) => pick('board', 'Colour of the board', of, ...SIGN_COLOURS);
export const letterPick = () => pick('letters', 'Colour of the letters', 'auto', ['auto', 'One that shows up on it'], ...SIGN_COLOURS);
export const rimPicks = (): Field[] => [pick('rim', 'Its rim', 'line', ...RIMS), pick('rimColour', 'Colour of the rim', 'letters', ['letters', 'As the letters'], ['board', 'As the board'], ...SIGN_COLOURS)];

export interface SignLook { shape: string; board: string; letters: string; rim: string; rimColour: string }
/** Letters lower than this run together in the print, mm. */
export const LEAST_LETTER = 2.5;
const light = (id: string) => { const v = PAINT_LIST.find(([q]) => q === id)?.[2] ?? 0; return (0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)) / 255 > 0.5; };
/** The colour of the letters where that is left to the app: the building's other one, or black or white. */
export const lettersOn = (l: Pick<SignLook, 'board' | 'letters'>) => (l.letters !== 'auto' ? l.letters : l.board === 'doors' ? 'trim' : l.board === 'trim' ? 'doors' : light(l.board) ? 'black' : 'white');
export const rimOf = (l: SignLook) => (l.rimColour === 'letters' ? lettersOn(l) : l.rimColour === 'board' ? l.board : l.rimColour);
export function checkLook(l: Pick<SignLook, 'board' | 'letters'>, name: string) {
  if (l.letters === l.board) throw Error(name + ' has its letters in the colour of its board: choose another colour for one of them.');
}
/** A solid in one of the colours of a sign. */
export const inColour = (T: Pick<Tools, 'own'>, s: Manifold, colour: string) => painted(T.own, s, colour === 'doors' ? 'door' : colour === 'trim' ? 'trim' : paintKey(colour));

/** How far a board and what is raised on it stand out, and how wide its rim is. */
export const SIGN = { deep: () => thick(2, 1.6), up: LETTERING.depth, rimUp: 0.8, rim: () => Math.max(0.9, 1.3 * detailScale()), line: 0.8 };
/** From the back of a sign to its front. */
export const signDeep = () => SIGN.deep() + SIGN.rimUp;
const inset = (rim: string) => { const k = detailScale(), w = SIGN.rim(); return rim === 'none' ? 1.2 * k : rim === 'double' ? w + 0.8 * k + 0.5 + SIGN.line + 1.8 * k : w + 1.1 * k; };

/** The outline of a board from its middle. */
export function signRing(shape: string, w: number, h: number): Ring {
  const a = w / 2, b = h / 2;
  if (shape === 'oval') return Array.from({ length: 72 }, (_, i): Vec2 => { const g = (i * Math.PI) / 36; return [a * Math.cos(g), b * Math.sin(g)]; });
  // Its two sharper points are cut off where they would be too thin to print.
  if (shape === 'diamond') { const t = Math.min(0.8, b / 4, a / 4), u = a * (1 - t / b), v = b * (1 - t / a); return a >= b ? [[u, -t], [u, t], [0, b], [-u, t], [-u, -t], [0, -b]] : [[a, 0], [t, v], [-t, v], [-a, 0], [-t, -v], [t, -v]]; }
  if (shape === 'banner') { const n = notch(w, h); return [[-a, -b], [a, -b], [a - n, 0], [a, b], [-a, b], [-a + n, 0]]; }
  if (shape === 'round') { const r = corner(w, h); return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([p, q], j) => Array.from({ length: 9 }, (_, i): Vec2 => { const g = ((j + i / 8) * Math.PI) / 2; return [p * (a - r) + r * Math.cos(g), q * (b - r) + r * Math.sin(g)]; })); }
  return rect(-a, -b, a, b);
}
const notch = (w: number, h: number) => Math.min(h * 0.32, w * 0.14);
const corner = (w: number, h: number) => Math.min(h * 0.28, w * 0.28);
/** Half the width free at `q` above or below the middle of a board, `m` in from its edge. */
export function roomAt(shape: string, w: number, h: number, m: number, q: number): number {
  const a = w / 2, b = h / 2;
  if (q > b - m) return -1;
  if (shape === 'oval') return (a - m) * Math.sqrt(Math.max(0, 1 - (q / (b - m)) ** 2));
  if (shape === 'diamond') return a * (1 - q / b) - (m * Math.hypot(a, b)) / b;
  if (shape === 'banner') return a - notch(w, h) - m * 1.2;
  if (shape === 'round') { const r = Math.max(0, corner(w, h) - m), z = q - (b - m - r); return a - m - r + (z > 0 ? Math.sqrt(Math.max(0, r * r - z * z)) : r); }
  return a - m;
}

/** The ways to break words into at most `most` lines. */
function breaks(words: string[], most: number): string[][] {
  if (most < 2 || words.length < 2) return [[words.join(' ')]];
  return [[words.join(' ')], ...words.slice(1).flatMap((_, i) => breaks(words.slice(i + 1), most - 1).map((rest) => [words.slice(0, i + 1).join(' '), ...rest]))];
}
export interface Laid { lines: string[]; size: number; pitch: number }
const PITCH = 1.42;
/** The words as large as they go on a board: in one line where that is nearly as large as in more. `room`: half the width free at a height from the middle. */
export function layWords(text: string, high: number, room: (q: number) => number, most = 3): Laid {
  let best: Laid = { lines: [text], size: 0, pitch: 0 };
  for (const lines of breaks(text.split(' '), most)) {
    const n = lines.length, fits = (s: number) => lines.every((t, i) => textWidth(t, s) / 2 + 0.12 * s <= room(Math.abs((n - 1) / 2 - i) * PITCH * s + s / 2));
    let lo = 0, hi = Math.min(LETTERING.height[1], high / (1 + (n - 1) * PITCH));
    if (fits(hi)) lo = hi; else for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    if (lo > best.size * (n > best.lines.length ? 1.15 : 1)) best = { lines, size: lo, pitch: PITCH * lo };
  }
  return best;
}
/** The words on a sign: refused where they would be too small to read. */
export function signWords(text: string, l: SignLook, w: number, h: number, name: string, share = 0.78): Laid | null {
  const t = checkText(text, name);
  if (!t) return null;
  const m = inset(l.rim), laid = layWords(t, (h - 2 * m) * (l.shape === 'diamond' || l.shape === 'oval' ? 1 : share + 0.12), (q) => roomAt(l.shape, w, h, m, q));
  if (laid.size < LEAST_LETTER) throw Error(name + ' has no room for “' + t + '” in letters that can be read: make it larger, choose a rectangle, or write less.');
  return laid;
}
/** The largest sign that lies on a plate of 200 mm with its edge free, mm. */
export const ON_PLATE = 190;
/** Checks a sign without making it. */
export function checkSign(l: SignLook, w: number, h: number, text: string, name: string) {
  if (Math.max(w, h) > ON_PLATE) throw Error(name + ' is too large to print in one piece: at most ' + ON_PLATE + ' mm wide and high.');
  if (Math.min(w, h) < 2 * inset(l.rim) + 2) throw Error(name + ' is too small for its rim: make it larger, or take the rim off.');
  if (text) checkLook(l, name);
  signWords(text, l, w, h, name);
}

/** Lines of words as one shape round a middle. */
export function wordShape(T: Pick<Tools, 'wasm' | 'own'>, laid: Laid, [u, v]: Vec2): CrossSection {
  const n = laid.lines.length;
  return T.own(T.wasm.CrossSection.union(laid.lines.map((t, i) => T.own(textShape(T.wasm, T.own, t, laid.size).translate([u - textWidth(t, laid.size) / 2, v + ((n - 1) / 2 - i) * laid.pitch - laid.size / 2])))));
}
/** A shape standing in x and z, from `d0` to `d1` out of a plane at y. */
export const lay = (T: Pick<Tools, 'sweep'>, s: CrossSection | Ring, y: number, d0: number, d1: number) => T.sweep(s as Ring, X, Z, y ? [0, y, 0] : O, OUT, d0, d1);

export interface SignFace { x: number; z: number; w: number; h: number; /** Its back. */ y: number; text: string; /** The user's picture, over the words or in their place. */ picture?: string }
/** A whole sign: its board, its rim and what is on it. Its middle at x, z. */
export function signSolid(T: Tools, l: SignLook, f: SignFace, name = 'This sign'): Manifold {
  const { own, wasm } = T, t = SIGN.deep(), out = own(T.poly(signRing(l.shape, f.w, f.h)).translate([f.x, f.z])), sharp = l.shape === 'round' || l.shape === 'oval' ? 'Round' : 'Miter';
  const line = (from: number, wide: number) => { const o = from ? own(out.offset(-from, sharp, 4)) : out; return own(o.subtract(own(out.offset(-from - wide, sharp, 4)))); };
  const bits = [inColour(T, lay(T, out, f.y, 0, t), l.board)], rw = SIGN.rim(), rim = rimOf(l);
  if (l.rim !== 'none') bits.push(inColour(T, lay(T, line(0, rw), f.y, t - 0.05, t + SIGN.rimUp), rim));
  if (l.rim === 'double') bits.push(inColour(T, lay(T, line(rw + 0.8 * detailScale() + 0.5, SIGN.line), f.y, t - 0.05, t + SIGN.up), rim));
  const words = (laid: Laid | null, z: number) => { if (laid) bits.push(inColour(T, lay(T, wordShape(T, laid, [f.x, z]), f.y, t - 0.05, t + SIGN.up), lettersOn(l))); };
  if (f.picture) {
    const room = pictureRoom(l, f.w, f.h, f.text, f.picture);
    if (room.words) words(bandWords(f.text, room.words[0], room.words[1], name), f.z + room.words[2]);
    bits.push(...pictureSolids(T, readPicture(f.picture, name), room.size, [f.x, f.z + room.up], l.board, name).map(({ colour, shape }) => inColour(T, lay(T, shape, f.y, t - 0.05, t + SIGN.up), colour)));
  } else words(signWords(f.text, l, f.w, f.h, name), f.z);
  return own(wasm.Manifold.union(bits));
}
/** One line of words in a band under a picture. */
export function bandWords(text: string, w: number, h: number, name: string): Laid | null {
  const t = checkText(text, name), size = fitHeight(t, w, h);
  if (!t) return null;
  if (size < LEAST_LETTER) throw Error(name + ' has no room for “' + t + '” under the picture: make it larger or higher, or write less.');
  return { lines: [t], size, pitch: 0 };
}
/** How large the picture goes on a board and how far over its middle, and the band its words have under it: wide, high, from the middle. */
export function pictureRoom(l: SignLook, w: number, h: number, text: string, picture: string): { size: number; up: number; words: [number, number, number] | null } {
  const [pw, ph] = pictureSize(picture), m = inset(l.rim), H = h - 2 * m, band = text ? Math.min(Math.max(LEAST_LETTER * 1.15, H * 0.2), LETTERING.height[1]) : 0, gap = text ? band * 0.35 : 0;
  const mid = (band + gap) / 2, high = H - band - gap;
  /** The largest scale at which all four corners lie within the board. */
  const fits = (s: number) => [mid + (ph * s) / 2, Math.abs(mid - (ph * s) / 2)].every((q) => (pw * s) / 2 <= roomAt(l.shape, w, h, m, q) + 1e-9);
  let lo = 0, hi = Math.max(0, high) / ph;
  if (fits(hi)) lo = hi; else for (let i = 0; i < 24; i++) { const s = (lo + hi) / 2; if (fits(s)) lo = s; else hi = s; }
  return { size: lo, up: mid, words: text ? [2 * Math.max(0, roomAt(l.shape, w, h, m, h / 2 - m)), band, band / 2 + m - h / 2] : null };
}
/** Checks a sign with a picture on it. */
export function checkPictured(l: SignLook, w: number, h: number, text: string, picture: string, name: string) {
  checkSign(l, w, h, '', name);
  checkShows(picture, l.board, name);
  if (text) {
    if (l.shape === 'oval' || l.shape === 'diamond') throw Error(name + ' has no room for words under the picture in this shape: choose a rectangle, or take the words off.');
    checkLook(l, name);
  }
  const r = pictureRoom(l, w, h, text, picture);
  if (r.words) bandWords(text, r.words[0], r.words[1], name);
  if (Math.max(...pictureSize(picture)) * r.size < 5) throw Error(name + ' has no room for its picture: make it larger.');
}
