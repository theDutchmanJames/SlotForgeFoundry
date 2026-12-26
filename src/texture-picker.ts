// Textures as pictures in headed groups. Two uses: the walls' material, a
// grid of its own, and any list of textures in a form, which becomes a button
// with the texture chosen, its pictures folding out under it. The list itself
// stays the field of the form that is checked, saved and restored.
import { esc } from './ui.ts';
import { ROOF_TEXTURES, WALL_TEXTURES } from './geometry/building-texture.ts';
import { WALL_STONES } from './geometry/free-wall.ts';
import { groupOf, pictureOf } from './geometry/textures/registry.ts';
import type { PatternGroup, Place } from './geometry/textures/pattern.ts';

type Option = readonly string[]; // [id, label]
const SAME = 'M20 11H40M20 17H40';
/** The pictures of the textures drawn in building-texture.ts; a pattern brings its own. */
export const SWATCH_LINES: Record<string, string> = {
  plain: '',
  seam: 'M6 0V28M8 0V28M20 0V28M22 0V28M34 0V28M36 0V28M48 0V28M50 0V28',
  brick: 'M0 7H60M0 14H60M0 21H60M8 0V7M24 0V7M40 0V7M56 0V7M16 7V14M32 7V14M48 7V14M8 14V21M24 14V21M40 14V21M56 14V21M16 21V28M32 21V28M48 21V28',
  block: 'M0 10H60M0 20H60M15 0V10M45 0V10M30 10V20M15 20V28M45 20V28',
  crack: 'M6 4l5 5 2 7 6 3M34 3l-3 6 4 5-2 7 5 3M46 16l5 3 1 7',
  metal: 'M3 0V28M9 0V28M15 0V28M21 0V28M27 0V28M33 0V28M39 0V28M45 0V28M51 0V28M57 0V28',
  tile: 'M0 7H60M0 14H60M0 21H60M5 0V7M15 0V7M25 0V7M35 0V7M45 0V7M55 0V7M10 7V14M20 7V14M30 7V14M40 7V14M50 7V14M5 14V21M15 14V21M25 14V21M35 14V21M45 14V21M55 14V21',
  planks: 'M0 6H60M0 12H60M0 18H60M0 24H60M23 0V6M47 6V12M12 12V18M38 18V24M54 24V28M6 3H14M30 9H40M44 15H52M8 21H18M22 26H32',
  ashlar: 'M0 9.3H60M0 18.6H60M20 0V9.3M52 0V9.3M4 9.3V18.6M36 9.3V18.6M20 18.6V28M52 18.6V28',
  boards: 'M7 0V28M15 0V28M23 0V28M31 0V28M39 0V28M47 0V28M55 0V28M3 4V12M11 14V24M19 2V9M27 16V26M35 5V13M43 18V25M51 3V11',
  stone: 'M0 6H60M0 14H60M0 19H60M12 0V6M30 0V6M47 0V6M6 6V14M22 6V14M41 6V14M55 6V14M15 14V19M33 14V19M50 14V19M9 19V28M27 19V28M44 19V28',
  glazed: 'M0 7H60M0 14H60M0 21H60M7 0V28M14 0V28M21 0V28M28 0V28M35 0V28M42 0V28M49 0V28M56 0V28',
  panels: 'M0 3H60M0 18H60M12 0V28M37 0V28',
  weathered: 'M6 0V28M16 0V28M22 0V28M33 0V28M39 0V28M51 0V28M6 11H16M22 19H33M39 7H51M10 14V24M27 3V14M45 12V22M3 6V15',
  drystone: 'M0 7H60M0 15H22M22 14H60M0 22H60M13 0V7M31 0V7M44 0V7M7 7V15M22 7V15M36 7V14M52 7V14M14 15V22M28 14V22M46 14V22M5 22V28M23 22V28M38 22V28M55 22V28',
  rock: 'M0 9l9 -5 11 6 13 -7 10 5 17 -4M9 4l3 11 8 -5M12 15l-7 13M12 15l14 5 7 -17M26 20l-3 8M26 20l15 2 2 -14M41 22l5 6M41 22l19 -6',
  timber: 'M2 0V28M20 0V28M38 0V28M56 0V28M0 2H60M0 14H60M0 26H60M2 14L20 2M38 26L56 14',
  shingle: 'M0 7H60M0 14H60M0 21H60M6 0V7M11 0V7M19 0V7M26 0V7M32 0V7M41 0V7M47 0V7M55 0V7M3 7V14M10 7V14M16 7V14M24 7V14M30 7V14M37 7V14M45 7V14M52 7V14M7 14V21M13 14V21M22 14V21M28 14V21M35 14V21M42 14V21M50 14V21M57 14V21',
};
// The same names mean something else on a floor.
const FLOOR_LINES: Record<string, string> = {
  tiles: 'M0 4H60M0 14H60M0 24H60M5 0V28M15 0V28M25 0V28M35 0V28M45 0V28M55 0V28',
  boards: 'M0 7H60M0 14H60M0 21H60M23 0V7M47 7V14M12 14V21M38 21V28',
  flags: 'M0 8H60M0 19H60M14 0V8M33 0V8M51 0V8M6 8V19M25 8V19M44 8V19M18 19V28M39 19V28',
  slabs: 'M0 14H60M10 0V28M30 0V28M50 0V28',
};
// Where the textures of building-texture.ts belong.
const GROUPS: Record<Place, Record<string, PatternGroup>> = {
  wall: { brick: 'Brick', stone: 'Stone', ashlar: 'Stone', drystone: 'Stone', block: 'Concrete and render', crack: 'Concrete and render', metal: 'Metal', panels: 'Metal', planks: 'Wood', boards: 'Wood', timber: 'Wood', weathered: 'Wood', glazed: 'Tiles' },
  // A wall of its own has concrete panels between posts, where a building's are of metal.
  loose: { brick: 'Brick', stone: 'Stone', ashlar: 'Stone', drystone: 'Stone', rock: 'Stone', block: 'Concrete and render', panels: 'Concrete and render', planks: 'Wood', boards: 'Wood' },
  floor: { slabs: 'Workshop', tiles: 'Indoors', boards: 'Indoors', flags: 'Outdoors', brick: 'Outdoors' },
  roof: { tile: 'Tiles', shingle: 'Wood', metal: 'Metal', seam: 'Metal' },
};
const ORDER: readonly PatternGroup[] = ['Brick', 'Stone', 'Concrete and render', 'Workshop', 'Indoors', 'Outdoors', 'Tiles', 'Metal', 'Wood'];
// A roof's groups are few: named for what lies on a roof.
const ROOF_TITLES: Partial<Record<PatternGroup, string>> = { Tiles: 'Tiles and slates', Wood: 'Wood and thatch' };

const linesOf = (id: string, place: Place) => (id === '' || id === 'none' ? SAME : (place === 'floor' ? FLOOR_LINES[id] : undefined) ?? SWATCH_LINES[id] ?? pictureOf(id));
const picture = (id: string, place: Place) => `<svg viewBox="0 0 60 28" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="60" height="28"/><path d="${linesOf(id, place) ?? 'M10 14H50'}"/></svg>`;

/** The textures of a list in their groups; first, without a heading, plain and "the same as". */
export function textureGroups(list: readonly Option[], place: Place): { title: string; items: Option[] }[] {
  const first = { title: '', items: list.filter(([id]) => ['', 'none', 'plain'].includes(id)) };
  const rest = list.filter((o) => !first.items.includes(o));
  const inGroup = (id: string) => GROUPS[place][id] ?? groupOf(id, place);
  return [first, ...ORDER.map((g) => ({ title: (place === 'roof' && ROOF_TITLES[g]) || g, items: rest.filter(([id]) => inGroup(id) === g) }))].filter((g) => g.items.length);
}
/** The pictures of a list, each a button with its id in `attr`. */
export const textureTiles = (list: readonly Option[], place: Place, attr: string, chosen?: string) =>
  `<div class="bd-swatches">${textureGroups(list, place)
    .map(
      ({ title, items }) =>
        `<div class="tx-group" role="group" aria-label="${esc(title || 'Plain')}">${title ? `<h4>${esc(title)}</h4>` : ''}${items
          .map(([id, label]) => `<button type="button" ${attr}="${esc(id)}"${chosen === undefined ? '' : ` aria-pressed="${id === chosen}"`}>${picture(id, place)}<span>${esc(label)}</span></button>`)
          .join('')}</div>`,
    )
    .join('')}</div>`;

// The lists of textures the kinds of buildings share.
const LISTS = new Map<unknown, Place>([[WALL_TEXTURES, 'wall'], [ROOF_TEXTURES, 'roof'], [WALL_STONES, 'loose']]);
/** What marks a select as a list of textures, by the list its options come from: the place they are for. Nothing for any other list. */
export const textureAttr = (list: unknown) => (LISTS.has(list) ? ' data-texture="' + LISTS.get(list) + '"' : '');
// The one that is folded out, by the name of its list: kept when its part of the form is drawn again.
let open = '';
const drawn = new WeakMap<HTMLElement, string>();
function draw(box: HTMLElement, select: HTMLSelectElement, place: Place) {
  const list = [...select.options].filter((o) => !o.hidden && !o.disabled).map((o): Option => [o.value, o.text]);
  const now = list.find(([id]) => id === select.value) ?? ['', ''],
    out = open === select.name,
    name = select.closest('label')!.querySelector('span')?.textContent ?? '';
  box.hidden = select.closest('label')!.hidden;
  const html = `<button type="button" class="tx-now" data-tx-open aria-expanded="${out}" aria-label="${esc(name + ': ' + now[1])}">${picture(now[0], place)}<span>${esc(now[1])}</span><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>${out ? textureTiles(list, place, 'data-tx', select.value) : ''}`;
  if (drawn.get(box) === html) return;
  drawn.set(box, html);
  const at = box.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
  const again = at && (at.dataset.tx === undefined ? '[data-tx-open]' : '[data-tx="' + CSS.escape(at.dataset.tx) + '"]');
  box.innerHTML = html;
  if (again) box.querySelector<HTMLElement>(again)?.focus({ preventScroll: true });
}
/** Puts pictures on every list of textures in a form, and brings those there up to date. Draws nothing that has not changed. */
export function syncTextures(form: HTMLElement) {
  for (const select of form.querySelectorAll('select')) {
    const label = select.closest('label');
    // A twin of the walls' material stays out of sight, and a short list is buttons already.
    if (!label || !select.name || label.classList.contains('bd-twin')) continue;
    const next = label.nextElementSibling as HTMLElement | null;
    let box = next?.classList.contains('tx') ? next : null;
    if (!box && label.classList.contains('picked')) continue;
    const place = select.dataset.texture as Place | undefined;
    if (!place) continue;
    if (!box) {
      box = document.createElement('div');
      box.className = 'tx';
      box.dataset.txFor = select.name;
      label.classList.add('picked', 'tx-name');
      select.tabIndex = -1;
      label.after(box);
      // What opens this setting lands on its button.
      select.addEventListener('focus', () => box!.querySelector<HTMLElement>('[data-tx-open]')?.focus());
    }
    draw(box, select, place);
  }
}
/** Folds out the pictures of one list, or folds them away. */
export function openTextures(form: HTMLElement, name: string, on = true) {
  open = on ? name : '';
  syncTextures(form);
}
/** The clicks of the pictures; `form` is drawn again and again. */
export function listenTextures(form: HTMLElement) {
  form.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>('[data-tx], [data-tx-open]');
    const box = button?.closest<HTMLElement>('.tx');
    if (!button || !box) return;
    const select = box.previousElementSibling!.querySelector('select')!;
    if (button.dataset.txOpen !== undefined) return openTextures(form, select.name, open !== select.name);
    if (select.value === button.dataset.tx) return;
    select.value = button.dataset.tx!;
    syncTextures(form);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // A list changed in another way shows its new texture too.
  form.addEventListener('change', () => syncTextures(form));
}
