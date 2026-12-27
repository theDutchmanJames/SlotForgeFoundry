// How many colours each print plate of a building kit may have: for a printer
// with one filament, two or four. Kept on this device, as the printer is.
import { PLATE_COLOURS, packByColour, type Plate } from './kit-extras.ts';

const STORE = 'foundry.buildings.plateColours';
export function savedPlateColours(): number {
  try {
    const n = Number(localStorage.getItem(STORE));
    return (PLATE_COLOURS as readonly number[]).includes(n) ? n : 0;
  } catch {
    return 0;
  }
}
export function savePlateColours(n: number) {
  try {
    if ((PLATE_COLOURS as readonly number[]).includes(n)) localStorage.setItem(STORE, String(n));
  } catch {
    // Storage can be off: any number of colours next time.
  }
}
const WORDS: Readonly<Record<number, string>> = { 0: 'Any', 1: 'One', 2: 'Two', 4: 'Four' };
/** The card in the Printing section. */
export const plateColoursCard = () => `<section class="bd-box" data-bd-tab="print" data-bd-card="plateColours" data-bd-always><h3>Colours on a plate</h3>
      <label class="bd-row field"><span>At most</span><select name="plateColours" data-bd-plate-colours>${PLATE_COLOURS.map((n) => `<option value="${n}">${WORDS[n]}</option>`).join('')}</select></label>
      <p class="bd-later" data-bd-plate-count role="status"></p>
      <p class="bd-hint hint">Sorts the parts in the kit's 3MF, so that a plate has no more colours than your printer can load. One prints each colour apart, to glue on afterwards. It goes by the main colour of each part: letters, sills and joints on it can be painted, or painted on in your slicer. The notes in the kit list the colours of every plate.</p></section>`;
/** How many plates it takes, in words. */
export function plateCount(parts: readonly { size: readonly number[]; colour?: { face: number } | null }[], plate: Plate, most: number) {
  if (!parts.length) return '';
  const count = (n: number) => Math.max(...packByColour(parts, plate, n).map((q) => q.plate + 1));
  const now = count(most), least = most ? count(0) : now, colours = new Set(parts.map((p) => p.colour?.face ?? -1)).size;
  return `${now} ${now === 1 ? 'plate' : 'plates'} for ${colours} ${colours === 1 ? 'colour' : 'colours'}${now > least ? `, ${now - least} more than with the colours mixed` : ''}.`;
}
