// Outlines the texts of an imported drawing (drawings/art.ts) with the font the drawing names, when it is
// installed on this computer, or with Foundry's own condensed font when it is not. The glyphs are drawn on a
// canvas and traced (text-outline.ts), large enough that the outline is within about 1/20 mm of the font's.
import { traceGlyphs } from './text-outline.ts';
import type { ArtText } from './drawings/art.ts';
import type { Ring, Vec2 } from './types.ts';

/** The widest canvas drawn, in px: browsers refuse canvases much wider. */
export const MAX_CANVAS = 16000;

/** Foundry's own font: the stand-in for a font this computer does not have. */
export const FALLBACK_FONT = 'SF Barlow Condensed';

const probe = (() => {
  let canvas: HTMLCanvasElement | null = null;
  return () => {
    canvas ??= document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('This browser cannot draw text outlines. Update it or try another browser.');
    return ctx;
  };
})();

/** Whether a font family is installed: text in it measures differently from the generic families. */
function installed(family: string, weight: string, style: string) {
  const ctx = probe();
  const sample = 'MWmwil1O0 .,:7';
  for (const generic of ['monospace', 'serif', 'sans-serif']) {
    ctx.font = style + ' ' + weight + ' 72px ' + generic;
    const plain = ctx.measureText(sample).width;
    ctx.font = style + ' ' + weight + ' 72px "' + family.replace(/"/g, '') + '", ' + generic;
    if (ctx.measureText(sample).width !== plain) return true;
  }
  return false;
}

/** The family to draw a text in: the drawing's font, or a near name of it, or Foundry's own. */
export function fontFor(t: Pick<ArtText, 'font' | 'bold' | 'italic'>) {
  const weight = t.bold ? 'bold' : 'normal',
    style = t.italic ? 'italic' : 'normal';
  const name = t.font.trim();
  // "Formula1 Display Bold" is often installed as "Formula1 Display" with a bold face, or "Formula1".
  const words = name.split(/\s+/).filter(Boolean);
  const candidates: string[] = [];
  for (let n = words.length; n > 0; n--) candidates.push(words.slice(0, n).join(' '));
  const stripped = name.replace(/\s+(bold|italic|regular|black|light|medium|semibold|display)\b/gi, '').trim();
  if (stripped && !candidates.includes(stripped)) candidates.push(stripped);
  for (const family of candidates) if (installed(family, weight, style)) return { family, weight, style, substituted: false };
  return { family: FALLBACK_FONT, weight: 'bold', style, substituted: !!name };
}

/** A text's outline in mm, placed and turned as the drawing has it. */
export function artTextLoops(t: ArtText): { loops: Ring[]; family: string; substituted: boolean } {
  const font = fontFor(t);
  const ctx = probe();
  const canvas = ctx.canvas;
  const lines = t.text.split('\n');
  // The capital height drawn: 160 px traces finely; a long line is drawn smaller, so the canvas stays within
  // what browsers allow (a little over 32,000 px wide).
  let capPx = 160;
  // Size the font so its capital H is capPx tall.
  ctx.font = font.style + ' ' + font.weight + ' 200px "' + font.family + '", sans-serif';
  const capAt200 = ctx.measureText('H').actualBoundingBoxAscent || 140;
  const widest200 = Math.max(...lines.map((l) => ctx.measureText(l).width), 1);
  capPx = Math.min(capPx, (MAX_CANVAS * capAt200) / (widest200 * 1.6));
  const px = (200 * capPx) / capAt200;
  const css = font.style + ' ' + font.weight + ' ' + px.toFixed(2) + 'px "' + font.family + '", sans-serif';
  ctx.font = css;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const pad = Math.ceil(px * 0.5);
  const linePx = capPx * t.lineSpacing;
  canvas.width = Math.ceil(Math.max(...widths, 1) + 2 * pad);
  canvas.height = Math.ceil(capPx + linePx * (lines.length - 1) + px + 2 * pad);
  ctx.font = css;
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'alphabetic';
  // Baseline of the first line, and each line's left edge by the alignment.
  const base0 = pad + capPx;
  lines.forEach((line, i) => {
    const left = t.align === 'left' ? pad : t.align === 'right' ? pad + Math.max(...widths) - widths[i] : pad + (Math.max(...widths) - widths[i]) / 2;
    ctx.fillText(line, left, base0 + i * linePx);
  });
  const bytes = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const alpha = new Uint8Array(bytes.length / 4);
  for (let i = 0; i < alpha.length; i++) alpha[i] = bytes[4 * i + 3];
  const traced = traceGlyphs(alpha, canvas.width, canvas.height);
  if (!traced.length) return { loops: [], family: font.family, substituted: font.substituted };
  // The anchor, in canvas pixels: which edge of the text box sits at (x, y).
  const maxW = Math.max(...widths);
  const ax = t.align === 'left' ? pad : t.align === 'right' ? pad + maxW : pad + maxW / 2;
  const lastBase = base0 + (lines.length - 1) * linePx;
  const ay = t.valign === 'top' ? base0 - capPx : t.valign === 'middle' ? (base0 - capPx + lastBase) / 2 : lastBase;
  // A font size (em) is that many mm from line to line: the capital is the font's share of it.
  const cap = t.em ? (t.height * capAt200) / 200 : t.height;
  const k = cap / capPx,
    cos = Math.cos(t.rotation),
    sin = Math.sin(t.rotation);
  const loops = traced.map((loop) =>
    loop.map(([x, y]): Vec2 => {
      const u = (x + 0.5 - ax) * k * t.widthFactor,
        v = (ay - (y + 0.5)) * k;
      return [t.x + u * cos - v * sin, t.y + u * sin + v * cos];
    }),
  );
  return { loops, family: font.family, substituted: font.substituted };
}
