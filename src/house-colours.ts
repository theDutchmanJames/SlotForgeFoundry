// House colours: three colours chosen once, and which of them each surface of
// a building takes. A building painted in them keeps them as its own colours,
// so one that is saved stays as it is when the house colours change.
import { BY_TEXTURE, SURFACES, checkColours, hexText, textHex, type Colours, type Surface } from './building-colours.ts';
import { esc } from './ui.ts';

export type HouseColour = 'strong' | 'light' | 'dark';
export const HOUSE_COLOURS: ReadonlyArray<readonly [HouseColour, string]> = Object.freeze([['strong', 'Strong colour'], ['light', 'Light colour'], ['dark', 'Dark colour']] as const);
/** The colour a surface takes; 'texture' where it keeps its texture's own. */
export type HouseUse = HouseColour | 'texture';
export interface House extends Record<HouseColour, number> {
  use: Record<Surface, HouseUse>;
  /** Also for every standard building opened from now on. */
  every: boolean;
}
export const HOUSE_DEFAULT: Readonly<House> = Object.freeze({
  strong: 0x1f7049,
  light: 0xf1ede2,
  dark: 0x3a4047,
  use: Object.freeze({ walls: 'light', band: 'texture', roof: 'dark', trim: 'strong', doors: 'strong', base: 'dark', floor: 'texture', frames: 'light' }),
  every: false,
});
const COLOUR = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffffff;
const isUse = (key: string, v: unknown): v is HouseUse => (v === 'texture' ? BY_TEXTURE.has(key) : HOUSE_COLOURS.some(([id]) => id === v));
/** House colours as kept, anything else put right. */
export function checkHouse(input: unknown): House {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<Record<string, unknown>>;
  const use = (raw.use && typeof raw.use === 'object' ? raw.use : {}) as Record<string, unknown>;
  const pick = (key: HouseColour) => (COLOUR(raw[key]) ? raw[key] : HOUSE_DEFAULT[key]);
  return {
    strong: pick('strong'),
    light: pick('light'),
    dark: pick('dark'),
    use: Object.fromEntries(SURFACES.map(([key]) => [key, isUse(key, use[key]) ? use[key] : HOUSE_DEFAULT.use[key]])) as House['use'],
    every: raw.every === true,
  };
}
/** The colours of a building painted in them. */
export function houseColours(h: House): Colours {
  return checkColours({ set: 'house', ...Object.fromEntries(SURFACES.map(([key]) => { const u = h.use[key]; return [key, u === 'texture' ? null : h[u]]; })) });
}

const KEY = 'foundry.buildings.house';
export function readHouse(): House {
  try {
    return checkHouse(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return checkHouse(null);
  }
}
export function keepHouse(h: House) {
  try {
    localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    // Storage can be off: they are as they are until the page is left.
  }
}

/** The card in the Colours tab. */
export const houseCard = () => `<section class="bd-box" data-bd-tab="colours" data-bd-card="house" data-bd-always data-bd-house><h3>House colours</h3>
      <p class="bd-hint hint">Choose three colours once, and paint every building of your circuit in them. Signs, doors, trim strips and roof edges follow too, unless you gave them a colour of their own.</p>
      ${HOUSE_COLOURS.map(([key, label]) => `<label class="bd-row field"><span>${label}</span><span class="bd-input input-wrap"><input type="color" name="hc-${key}" class="bd-colour"></span></label>`).join('')}
      <div class="bd-sub">What takes which</div>
      ${SURFACES.map(([key, label]) => `<label class="bd-row field"><span>${esc(label)}</span><select name="hc-use-${key}">${HOUSE_COLOURS.map(([id, name]) => `<option value="${id}">${name.replace(' colour', '')}</option>`).join('')}${BY_TEXTURE.has(key) ? `<option value="texture">${key === 'frames' ? 'By material' : 'By texture'}</option>` : ''}</select></label>`).join('')}
      <label class="bd-check check"><input type="checkbox" name="hc-every"><span>Use them for every standard building I open</span></label>
      <div class="bd-adds"><button type="button" class="sf-btn" data-bd-house-use>Paint this building in them</button></div></section>`;

/** Works the card: `paint` paints the building open now, `inThem` tells whether it is painted in them. */
export function workHouseCard(card: HTMLElement, paint: (c: Colours, done: boolean) => void, inThem: () => boolean) {
  const field = (name: string) => card.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!;
  const fill = (h: House) => {
    for (const [key] of HOUSE_COLOURS) field('hc-' + key).value = hexText(h[key]);
    for (const [key] of SURFACES) field('hc-use-' + key).value = h.use[key];
    (field('hc-every') as HTMLInputElement).checked = h.every;
  };
  const read = () =>
    checkHouse({
      ...Object.fromEntries(HOUSE_COLOURS.map(([key]) => [key, textHex(field('hc-' + key).value)])),
      use: Object.fromEntries(SURFACES.map(([key]) => [key, field('hc-use-' + key).value])),
      every: (field('hc-every') as HTMLInputElement).checked,
    });
  const change = (e: Event) => {
    e.stopPropagation();
    const done = e.type === 'change', h = read();
    if (done) keepHouse(h);
    // The building in them follows while a colour is being picked.
    if ((e.target as HTMLInputElement).name !== 'hc-every' && inThem()) paint(houseColours(h), done);
  };
  card.addEventListener('input', change);
  card.addEventListener('change', change);
  card.querySelector('[data-bd-house-use]')!.addEventListener('click', () => paint(houseColours(read()), true));
  fill(readHouse());
  return { fill };
}
