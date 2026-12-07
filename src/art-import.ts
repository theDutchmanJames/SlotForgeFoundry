// The shapes of a layered drawing (drawings/art.ts) in mm, for Layered drawing to 3D (art-studio.ts): each
// item's fills, and its text drawn in its font, with a note for each font this computer does not have.
import { itemSets, type Art, type Fill } from './drawings/art.ts';
import { artTextLoops } from './art-text.ts';
import type { Ring } from './types.ts';

/** Each item's fill sets in mm: its shapes, and its text drawn in its font. */
export function itemShapes(art: Art) {
  const notes: string[] = [];
  const missing = new Map<string, number>(); // font name: texts drawn in Foundry's own instead
  const empty: string[] = [];
  const fonts = new Map<string, string>();
  const shapes = new Map<string, Fill[]>();
  for (const it of art.items) {
    let textLoops: Ring[] = [];
    if (it.text) {
      const t = artTextLoops(it.text);
      textLoops = t.loops;
      fonts.set(it.id, t.family);
      if (t.substituted) missing.set(it.text.font, (missing.get(it.text.font) ?? 0) + 1);
      if (!t.loops.length && it.text.text.trim()) empty.push(it.label);
    }
    shapes.set(it.id, itemSets(it, textLoops));
  }
  for (const [font, n] of missing)
    notes.push('The font ' + font + ' is not installed on this computer: ' + (n === 1 ? 'its text is' : 'its ' + n + ' texts are') + ' drawn in Foundry’s own font. Install the font, or turn the text into outlines in your drawing program, for the exact letters.');
  if (empty.length) notes.push('No letters could be drawn for ' + empty.join(', ') + ': the font has none for them. They are left out.');
  return { shapes, fonts, notes };
}
