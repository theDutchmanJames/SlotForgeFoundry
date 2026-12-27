// An SVG file of the user's own as a picture on a sign (geometry/signs-picture.ts).
// The file is untrusted: it is read as text and never put in the page, what could
// run or point outside it is refused, and only plain filled shapes are taken from
// it. Each colour becomes the nearest paint, a few at most, and the shapes corners
// on a grid, so that the building keeps the picture without the file.
import { ringArea, type Art } from './art.ts';
import { readSvgArt } from './svg.ts';
import { PICTURE, PICTURE_PAINTS, readPicture, writePicture, type PictureShape } from '../geometry/signs-picture.ts';
import type { Ring, Vec2 } from '../types.ts';

/** The largest file, in letters. */
export const SVG_MOST = 1_500_000;
const NAMED: Readonly<Record<string, number>> = {
  black: 0, white: 0xffffff, red: 0xff0000, lime: 0x00ff00, green: 0x008000, blue: 0x0000ff, yellow: 0xffff00, cyan: 0x00ffff, aqua: 0x00ffff, magenta: 0xff00ff, fuchsia: 0xff00ff, silver: 0xc0c0c0, gray: 0x808080, grey: 0x808080, maroon: 0x800000, olive: 0x808000, purple: 0x800080, teal: 0x008080, navy: 0x000080,
  orange: 0xffa500, gold: 0xffd700, crimson: 0xdc143c, darkred: 0x8b0000, darkblue: 0x00008b, darkgreen: 0x006400, brown: 0xa52a2a, tan: 0xd2b48c, beige: 0xf5f5dc, ivory: 0xfffff0, tomato: 0xff6347, orangered: 0xff4500, darkorange: 0xff8c00, firebrick: 0xb22222, steelblue: 0x4682b4, royalblue: 0x4169e1, skyblue: 0x87ceeb, lightblue: 0xadd8e6, darkgray: 0xa9a9a9, darkgrey: 0xa9a9a9, lightgray: 0xd3d3d3, lightgrey: 0xd3d3d3, dimgray: 0x696969, dimgrey: 0x696969, whitesmoke: 0xf5f5f5, pink: 0xffc0cb, violet: 0xee82ee, indigo: 0x4b0082, khaki: 0xf0e68c, chocolate: 0xd2691e, forestgreen: 0x228b22, seagreen: 0x2e8b57, limegreen: 0x32cd32, midnightblue: 0x191970, dodgerblue: 0x1e90ff, slategray: 0x708090, slategrey: 0x708090,
};
/** A colour as the drawing writes it; null for none that can be seen. */
export function svgColour(text: string): number | null {
  const s = text.trim().slice(0, 80).toLowerCase().replace(/\s*!important$/, '');
  if (s === 'transparent') return null;
  if (/^url\(/.test(s)) throw Error('This picture has a colour that fades into another, or a pattern: fill its shapes with plain colours, and save it again.');
  if (Object.hasOwn(NAMED, s)) return NAMED[s];
  if (s === 'currentcolor') return 0;
  const hex = /^#([0-9a-f]{3,8})$/.exec(s)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const full = hex.length < 5 ? [...hex].map((c) => c + c).join('') : hex;
    return full.length === 8 && full.endsWith('00') ? null : parseInt(full.slice(0, 6), 16);
  }
  const rgb = /^rgba?\(([^()]*)\)$/.exec(s)?.[1].split(/[\s,/]+/).filter(Boolean);
  if (rgb && rgb.length >= 3) {
    const v = rgb.slice(0, 3).map((q) => Math.round(Math.max(0, Math.min(255, q.endsWith('%') ? parseFloat(q) * 2.55 : parseFloat(q)))));
    if (v.every(Number.isFinite)) return rgb[3] !== undefined && parseFloat(rgb[3]) === 0 ? null : (v[0] << 16) | (v[1] << 8) | v[2];
  }
  throw Error('This picture has a colour the app does not know, “' + s.slice(0, 30) + '”: fill its shapes with plain colours, and save it again.');
}
/** How far two colours look apart. */
const apart = (a: number, b: number) => { const [r, g, c] = [16, 8, 0].map((s) => ((a >> s) & 255) - ((b >> s) & 255)), m = (((a >> 16) & 255) + ((b >> 16) & 255)) / 2; return (2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * c * c; };
const faceOf = (id: string) => PICTURE_PAINTS.find(([q]) => q === id)![2];
// What is wood or metal is no paint for a picture.
const CHOICE = PICTURE_PAINTS.filter(([id]) => !['bareWood', 'darkWood', 'bronze'].includes(id));
/** The paint nearest to a colour. */
export const nearestPaint = (rgb: number, from: readonly (readonly [string, string, number])[] = CHOICE) => from.reduce((p, q) => (apart(q[2], rgb) < apart(p[2], rgb) ? q : p))[0];

/** A loop with the corners that make no difference left out. */
function thinned(r: Ring, by: number): Ring {
  const n = r.length;
  if (n < 5) return r;
  // Cut in two at its first corner and the one furthest from it, each half held to `by`.
  let far = 1;
  for (let i = 1; i < n; i++) if (Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]) > Math.hypot(r[far][0] - r[0][0], r[far][1] - r[0][1])) far = i;
  const keep = new Set([0, far]), stack: Vec2[] = [[0, far], [far, n]];
  while (stack.length) {
    const [a, b] = stack.pop()!, p = r[a], q = r[b % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((q[0] - p[0]) * (r[i][1] - p[1]) - (q[1] - p[1]) * (r[i][0] - p[0])) / len; if (d > worst) { worst = d; at = i; } }
    if (at > 0 && worst > by) { keep.add(at); stack.push([a, at], [at, b]); }
  }
  return r.filter((_, i) => keep.has(i));
}
/** Refuses what a picture may not have in it, before it is read. */
function checkText(text: string) {
  if (text.length > SVG_MOST) throw Error('This file is too large for a picture on a sign: at most 1.5 MB. Choose a simpler drawing.');
  if (/<\s*(?:[\w-]+:)?script\b/i.test(text) || /\son[a-z]+\s*=\s*["']/i.test(text) || /javascript\s*:/i.test(text)) throw Error('This file has a script in it: save the drawing as a plain SVG, and choose that.');
  if (/<\s*(?:[\w-]+:)?(?:foreignObject|iframe|embed|object)\b/i.test(text)) throw Error('This file has a web page in it: save the drawing as a plain SVG, and choose that.');
  if (/<\s*(?:[\w-]+:)?image\b/i.test(text)) throw Error('This file has a photo in it, and a photo cannot be printed as shapes: trace it to plain shapes first.');
  if (/\b(?:href|src)\s*=\s*["']\s*[^#"'\s]/i.test(text) || /url\(\s*(?:["']\s*)?[^#"'\s)]/i.test(text) || /@import\b/i.test(text)) throw Error('This file points to something outside it: save the drawing as a plain SVG with everything in it.');
}
const ONLY_LINES = 'This picture is drawn in lines only: turn its lines into filled shapes (Stroke to Path, Outline Stroke), and save it again.';
export interface SignPicture { picture: string; /** Its paints, by name on screen. */ colours: string[]; /** What was left out or changed. */ notes: string[] }
/** Reads an SVG file for a sign. Throws with what to change where nothing of it can be printed. */
export function readSignPicture(text: string): SignPicture {
  checkText(text);
  const notes: string[] = [];
  let art: Art;
  try { art = readSvgArt(text, true); } catch (e) {
    const why = (e as Error).message;
    if (!/no closed shapes/.test(why)) throw Error('This file cannot be read as a drawing: save it again as a plain SVG from your drawing program. (' + why.slice(0, 160) + ')');
    throw Error(/stroke/.test(text) ? ONLY_LINES : 'There are no filled shapes in this file to print.');
  }
  if (art.items.some((i) => i.text)) throw Error('This picture has words in it as text: turn them into outlines in your drawing program (Object to Path, Create Outlines), and save it again.');
  for (const w of art.warnings) {
    if (/^Skipped SVG element <(\w+)>/.test(w)) throw Error('This picture has something in it that cannot be read (' + /<(\w+)>/.exec(w)![1] + '): turn everything into plain shapes in your drawing program, and save it again.');
    if (/^Clipping/.test(w)) notes.push('Shapes that were cut off by another are there whole.');
  }
  const fills = art.items.flatMap((i) => i.fills).flatMap((f) => { const rgb = svgColour(f.colour ?? 'black'), loops = f.loops.filter((r) => r.length > 2 && r.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))); return rgb === null || !loops.length ? [] : [{ rgb, loops, whole: f.rule === 'nonzero', area: loops.reduce((n, r) => n + Math.abs(ringArea(r)), 0) }]; }).filter((f) => f.area > 0);
  const lines = art.warnings.includes('Lines') || art.items.some((i) => i.open || i.outlines.length);
  if (!fills.length) throw Error(lines ? ONLY_LINES : 'There are no filled shapes in this file to print.');
  if (lines) notes.push('Lines are left out: only filled shapes are printed.');
  if (fills.length > PICTURE.shapes) throw Error('This picture has ' + fills.length + ' shapes: at most ' + PICTURE.shapes + '. Join those of one colour, or choose a simpler one.');
  // Each colour as the nearest paint; the smallest of too many join the one most like them.
  const area = new Map<string, number>(), paints = fills.map((f) => nearestPaint(f.rgb));
  fills.forEach((f, i) => area.set(paints[i], (area.get(paints[i]) ?? 0) + f.area));
  const kept = [...area].sort((a, b) => b[1] - a[1]).slice(0, PICTURE.colours).map(([id]) => id), from = CHOICE.filter(([id]) => kept.includes(id));
  if (area.size > kept.length) notes.push('It had more colours: the smallest ones became the nearest of these.');
  // On the grid.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of fills) for (const r of f.loops) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const step = PICTURE.grid / Math.max(x1 - x0, y1 - y0), on = ([x, y]: Vec2): Vec2 => [Math.round((x - x0) * step), Math.round((y - y0) * step)], width = Math.max(1, Math.round((x1 - x0) * step)), height = Math.max(1, Math.round((y1 - y0) * step));
  if (Math.min(width, height) < 20) throw Error('This picture is a single thin line: choose one that is not so long and narrow.');
  for (const by of [0.6, 1, 1.6, 2.5, 4]) {
    const shapes = fills.flatMap((f, i): PictureShape[] => {
      const loops = f.loops.map((r) => thinned(r.map(on).filter((p, j, all) => { const q = all[(j + all.length - 1) % all.length]; return p[0] !== q[0] || p[1] !== q[1]; }), by)).filter((r) => r.length > 2 && Math.abs(ringArea(r)) > 4);
      return loops.length ? [{ colour: kept.includes(paints[i]) ? paints[i] : nearestPaint(f.rgb, from), loops, ...(f.whole && { whole: true as const }) }] : [];
    });
    if (!shapes.length) break;
    const picture = writePicture({ width, height, shapes });
    if (picture.length > PICTURE.length || shapes.reduce((n, s) => n + s.loops.reduce((m, r) => m + r.length, 0), 0) > PICTURE.points) continue;
    readPicture(picture);
    return { picture, colours: [...new Set(shapes.map((s) => s.colour))].map((id) => PICTURE_PAINTS.find(([q]) => q === id)![1]), notes };
  }
  throw Error('This picture has too much detail for a sign: choose a simpler one.');
}
/** The picture with one of its paints changed. */
export function repaint(picture: string, from: string, to: string): string {
  const p = readPicture(picture);
  return writePicture({ ...p, shapes: p.shapes.map((s) => (s.colour === from ? { ...s, colour: to } : s)) });
}
export { faceOf };
