// The Against a backdrop card of the Buildings page: which side is cut off, how
// deep the building stays and what that side is like. What it does is in
// half-depth.ts; the side itself is kept in the building (geometry/backdrop.ts).
import { BACKDROP_SIDES } from './geometry/backdrop.ts';
import type { Building } from './geometry/building.ts';
import { BACKS, SCREWS, cutToDepth, halfDepthOf, usualDepth, type Back, type HalfDepth } from './half-depth.ts';

type Field = (name: string, label: string, value: unknown, range: readonly unknown[], unit?: string, extra?: string) => string;
// any: a building as the page has it, and the elements of its form by name.
type Any = any;
const list = (name: string, label: string, choices: readonly (readonly string[])[], extra = '') => `<label class="bd-row field"${extra}><span>${label}</span><select name="${name}">${choices.map(([id, text]) => `<option value="${id}">${text}</option>`).join('')}</select></label>`;

export const backdropCard = (field: Field) => `<section class="bd-box" data-bd-tab="walls" data-bd-card="backdrop" data-bd-kinds="garage"><h3>Against a backdrop</h3>
      ${list('hdSide', 'Side cut off', [['none', 'None, it stands free'], ...BACKDROP_SIDES])}
      <div data-bd-hd>${field('hdDeep', 'How deep it stays', 45, [8, 1200])}
      ${list('hdBack', 'The cut side is', BACKS)}</div>
      <p class="bd-hint hint">For the back of the table: the building keeps this much of its depth, and the side that is cut stands flat against the wall or a board, with no edge at the base and no roof past it. Leave it open, close it with a flat wall to glue or tape, or hang it on two screws with ${SCREWS}. What no longer fits is left out; Undo brings it back.</p>
    </section>`;

export function fillBackdrop(e: Any, b: Any) {
  const d = halfDepthOf(b);
  e.hdSide.value = d?.side ?? 'none';
  e.hdDeep.value = d?.deep ?? usualDepth(b);
  e.hdBack.value = d?.back ?? 'open';
}
/** Only the fields that do something. */
export function showBackdrop(form: ParentNode, b: Any) {
  form.querySelector<HTMLElement>('[data-bd-hd]')!.hidden = !b.backdrop;
}
/** The building as the card now asks for it, and what was left out; checked. */
export function readBackdrop(e: Any, b: Building): { building: Building; dropped: string[] } {
  const side = e.hdSide.value as HalfDepth['side'] | 'none', was = halfDepthOf(b);
  if (side === 'none') {
    const { backdrop, ...rest } = b;
    return { building: { ...rest, leaveOut: b.leaveOut.filter((w) => w !== backdrop?.side) } as Building, dropped: [] };
  }
  // Newly cut on this side: as deep as one usually is, or as it was if that is less.
  const now = side === 'back' ? b.depth : b.width, back = e.hdBack.value as Back;
  if (was?.side === side) return cutToDepth(b, { side, deep: e.hdDeep.value === '' ? NaN : Number(e.hdDeep.value), back });
  return firstCut(b, side, Math.min(now, usualDepth(b)), now, back);
}
/** Cut as deep as asked, or as little deeper as its doors and windows need. */
function firstCut(b: Building, side: HalfDepth['side'], from: number, now: number, back: Back) {
  for (let deep = from; ; deep = Math.min(now, deep + 5)) try {
    return cutToDepth(b, { side, deep, back });
  } catch (why) {
    if (deep >= now) throw why;
  }
}
