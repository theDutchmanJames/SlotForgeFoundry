// A picture of the user's own on a sign, as a building keeps it: a text with its
// size and, in the order they are painted, its shapes, each in a paint by name
// (wall-paints.ts) and as corners on a whole-number grid. It is made from an SVG
// file once (drawings/sign-picture.ts); the building needs that file no more, and
// the text says nothing but shapes. A text from a saved building is checked here.
import { BRIGHT_PAINTS, PAINTS } from './wall-paints.ts';
import type { Tools } from './wall-room.ts';
import type { CrossSection, Ring, Vec2 } from '../types.ts';

/** The longest side of the grid, and the most shapes, corners and letters a picture has. */
export const PICTURE = Object.freeze({ grid: 1000, shapes: 300, points: 5000, length: 60000, colours: 4 });
export const PICTURE_PAINTS = [...PAINTS, ...BRIGHT_PAINTS];
export interface PictureShape { colour: string; loops: Ring[]; /** What a loop goes round twice is filled, not left open. */ whole?: true }
export interface Picture { width: number; height: number; shapes: PictureShape[] }
const known = new Set(PICTURE_PAINTS.map(([id]) => id));

/** `W H|paint:x,y x,y x,y;x,y ...|paint*:...`, the star where a loop inside another one the same way round is filled too. */
export const writePicture = (p: Picture) => [p.width + ' ' + p.height, ...p.shapes.map((s) => s.colour + (s.whole ? '*' : '') + ':' + s.loops.map((r) => r.map((q) => q.join(',')).join(' ')).join(';'))].join('|');
let last: { text: string; picture: Picture } | null = null;
export function readPicture(text: unknown, name = 'The picture'): Picture {
  if (typeof text === 'string' && last?.text === text) return last.picture;
  const bad = () => Error(name + ' has a picture that cannot be read: choose its SVG file again.');
  if (typeof text !== 'string' || text.length > PICTURE.length) throw bad();
  const [head, ...rest] = text.split('|'), whole = (s: string) => { if (!/^\d{1,4}$/.test(s) || Number(s) > PICTURE.grid) throw bad(); return Number(s); }, [width, height] = head.split(' ').map(whole);
  if (head.split(' ').length !== 2 || !(width > 0) || !(height > 0) || !rest.length || rest.length > PICTURE.shapes) throw bad();
  let points = 0;
  const shapes = rest.map((s): PictureShape => {
    const cut = s.indexOf(':'), all = s[cut - 1] === '*', colour = s.slice(0, all ? cut - 1 : cut);
    if (cut < 0 || !known.has(colour)) throw bad();
    const loops = s.slice(cut + 1).split(';').map((r): Ring => r.split(' ').map((q): Vec2 => { const at = q.split(','); if (at.length !== 2 || ++points > PICTURE.points) throw bad(); return [whole(at[0]), whole(at[1])]; }));
    if (loops.some((r) => r.length < 3)) throw bad();
    return { colour, loops, ...(all && { whole: true as const }) };
  });
  const picture = { width, height, shapes };
  last = { text, picture };
  return picture;
}
/** What a setting that holds a picture may say: nothing, or a picture. */
export function checkPicture(v: unknown, name: string): string {
  if (v === '' || v === undefined || v === null) return '';
  readPicture(v, name);
  return v as string;
}
export const pictureSize = (text: string): Vec2 => { const p = readPicture(text); return [p.width, p.height]; };
export const pictureColours = (text: string) => [...new Set(readPicture(text).shapes.map((s) => s.colour))];

/** Nothing thinner than this is printed, mm. */
const THIN = 0.8;
/** The shapes of a picture `size` mm to a step of its grid, its middle at a point: one for each colour, what lies under another left out, and what is too thin to print. */
export function pictureSolids(T: Pick<Tools, 'wasm' | 'own'>, p: Picture, size: number, [u, v]: Vec2, board: string, name: string): { colour: string; shape: CrossSection }[] {
  const { own, wasm } = T, by = new Map<string, CrossSection>();
  for (const s of p.shapes) {
    const shape = own(own(own(new wasm.CrossSection(s.loops, s.whole ? 'NonZero' : 'EvenOdd')).scale([size, size])).translate([u - (p.width * size) / 2, v - (p.height * size) / 2]));
    if (shape.isEmpty()) continue;
    // Painted over what is there.
    for (const [colour, under] of by) if (colour !== s.colour) by.set(colour, own(under.subtract(shape)));
    by.set(s.colour, by.has(s.colour) ? own(by.get(s.colour)!.add(shape)) : shape);
  }
  // Paint in the colour of the board is the board itself.
  by.delete(board);
  const area = [...by.values()].reduce((n, s) => n + s.area(), 0), out: { colour: string; shape: CrossSection }[] = [];
  let kept = 0;
  for (const [colour, whole] of by) {
    // Opened by the width of a line: what is thinner goes, corners stay but for a trace.
    const r = THIN / 2, core = own(whole.offset(-r, 'Round', 2, 32));
    if (core.isEmpty()) continue;
    // Corners stay sharp where they are thick enough.
    const shape = own(own(own(core.offset(r + 0.02, 'Miter', 2)).intersect(whole)).simplify(0.01)), bits = shape.decompose().map(own).filter((q) => q.area() > THIN * THIN);
    if (!bits.length) continue;
    const clean = own(wasm.CrossSection.compose(bits));
    kept += clean.area();
    out.push({ colour, shape: clean });
  }
  if (!out.length || kept < area * 0.85) throw Error(name + ' has a picture with lines too thin to print at this size: make the sign larger, or choose a picture with bolder shapes.');
  return out;
}
/** Whether a picture shows on a board: not where all of it is in the board's colour. */
export function checkShows(text: string, board: string, name: string) {
  if (pictureColours(text).every((c) => c === board)) throw Error(name + ' has a picture in the colour of its board: choose another colour for the board.');
}
