// The section Age and variations of the Buildings page: how old the whole
// building is, in one click; Surprise me, a variation of it again and again;
// and a street of variations of it. The drawing is done without the page in
// building-age.ts, building-surprise.ts and geometry/terrace.ts.
import { ageBuilding, canAge } from './building-age.ts';
import { AGES, checkAged, isAge, type Age } from './building-aged.ts';
import { checkColours } from './building-colours.ts';
import { CHANGES, surprise, surpriseParts, type Change, type Dressed, type May } from './building-surprise.ts';
import { OWN_STYLE, whyNoStreet } from './geometry/terrace.ts';
import { icon } from './ui.ts';

const art = (lines: string) => `<svg class="bd-art" viewBox="0 0 70 38" aria-hidden="true">${lines}</svg>`;
/** One house four times: its roof whole, then with tiles gone, its windows boarded, a hole in its wall. */
const AGE_ART: Record<Age, string> = {
  new: art('<path d="M14 36V18H56V36z"/><path class="on" d="M9 19 35 4 61 19z"/><path d="M21 23h9v8h-9zM41 22h8v14h-8z"/>'),
  used: art('<path d="M14 36V18H56V36z"/><path class="on" d="M9 19 35 4 61 19z"/><path d="M21 23h9v8h-9zM41 22h8v14h-8z"/><path class="line" d="M15 33h5M32 34h5M51 31h4M24 13h6"/>'),
  worn: art('<path d="M14 36V18H56V36z"/><path class="on" d="M9 19 35 4 61 19z"/><path d="M21 23h9v8h-9zM41 22h8v14h-8z"/><path class="line" d="M20 25l11 3M20 29l11-2M15 34h5M32 22h5v3h4M23 13h5v-2h5M43 14h6"/>'),
  ruined: art('<path d="M14 36V18H28l3 4 3-3 2 5 4-3 3 3 2-6H56V36z"/><path class="on" d="M9 19 27 9l3 5 3-4 2 6 2 3zM47 11l14 8H48z"/><path d="M41 25h8v11h-8z"/><path class="line" d="M20 24l10 5M20 30l10-5M52 36l4-3 4 3M12 32v-6l3-3"/>'),
};
export const AGE_MIXED = [...AGES, ['mixed', 'Mixed']] as const;
const DIFFER = [['0', 'All alike'], ['1', 'A little'], ['2', 'A lot'], ['3', 'All different']] as const;
const options = (list: readonly (readonly [string, string])[], chosen: string) => list.map(([id, label]) => `<option value="${id}"${id === chosen ? ' selected' : ''}>${label}</option>`).join('');

/** Its cards, in the form of the page. */
export const varyCards = () => `
    <section class="bd-box" data-bd-tab="vary" data-bd-card="age" data-bd-vary hidden><h3>Age</h3>
      <div class="pick-pictures bd-ages" role="group" aria-label="Age">${AGES.map(([id, label]) => `<button type="button" data-vary-age="${id}" aria-pressed="false">${AGE_ART[id]}<span>${label}</span></button>`).join('')}</div>
      <p class="bd-hint hint" data-vary-aged></p></section>
    <section class="bd-box" data-bd-tab="vary" data-bd-card="surprise" data-bd-vary hidden><h3>Surprise me</h3>
      <p class="bd-hint hint">The same building as someone else might have made it. Its kind, its scale, the way through it and your words stay.</p>
      <div class="bd-sub">What may change</div>
      <div class="bd-may">${CHANGES.map(([id, label]) => `<label class="bd-check check" data-vary-for="${id}"><input type="checkbox" data-vary-may="${id}" checked><span>${label}</span></label>`).join('')}</div>
      <button type="button" class="sf-btn primary bd-wide-btn" data-vary-surprise>${icon('redo')}Surprise me</button>
      <p class="bd-hint hint" role="status" data-vary-line></p></section>
    <section class="bd-box" data-bd-tab="vary" data-bd-card="street" data-bd-vary hidden><h3>A street of it</h3>
      <p class="bd-hint hint">This building side by side, each one a variation. The building itself stays as it is; Undo brings it back.</p>
      <label class="bd-row field"><span>How many houses</span><span class="bd-input input-wrap"><input type="number" data-vary-street="count" min="2" max="12" step="1" value="5"></span></label>
      <label class="bd-row field"><span>How much they differ</span><select data-vary-street="differ">${options(DIFFER, '3')}</select></label>
      <label class="bd-row field"><span>Age</span><select data-vary-street="age">${options(AGE_MIXED, 'new')}</select></label>
      <button type="button" class="sf-btn bd-wide-btn" data-vary-make>${icon('building')}Make a street</button></section>`;

/** What the years did, in words: "4 windows and doors boarded up or broken, tiles gone, ivy". */
// any: a building of any kind.
export function ageWords(b: any): string {
  const openings = [b, ...(b.upper ?? [])].flatMap((s) => s.openings ?? []).filter((o) => o.state).length, holes = (b.damage ?? []).filter((d: { kind?: string }) => d.kind !== 'skin').length, skins = (b.damage ?? []).length - holes;
  const said = [
    ...(b.wear ? ['wear ' + b.wear + ' %'] : []),
    ...(openings ? [openings + (openings > 1 ? ' windows or doors' : ' window or door') + ' boarded up, bricked up or broken'] : []),
    ...(b.roofDamage ? [b.roofDamage.bare || b.roofDamage.corner !== 'none' ? 'the roof open in places' : b.roof === 'flat' ? 'the roof torn' : 'tiles gone'] : []),
    ...(holes ? [holes > 1 ? holes + ' holes in the walls' : 'a hole in a wall'] : []),
    ...(skins ? ['bare patches in the walls'] : []),
    ...(b.climbers?.length ? ['plants up the walls'] : []),
  ];
  return said.join(', ');
}

interface VaryOptions {
  form: HTMLElement;
  // any: the building as the page has it, its pending edits read; throws when they cannot be.
  now: () => any;
  colours: () => any;
  name: () => string;
  /** Shows it, as one step back; false when it cannot be built (or, asked for a sound one, printed), undefined when something newer took its place. */
  put: (made: Dressed, sound: boolean) => Promise<boolean | undefined>;
  /** A house of a row is open: it has its street already. */
  inRow: () => boolean;
  /** Whether what is open now prints as it is. */
  sound: () => Promise<boolean>;
  /** A new building, apart from the one it came from. */
  street: (row: any, name: string) => Promise<boolean | undefined>;
  error: (text: string) => void;
}
/** So many draws have to print as well as build. */
const SOUND = 6;
const markOf = (p: Dressed) => JSON.stringify([p.building, checkColours(p.colours)]);
export function createVaryPanel({ form, now, colours, name, put, inRow, sound, street, error }: VaryOptions) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => form.querySelector<T>(s)!;
  // The building surprises are drawn from, and what came of it: while it or one of those is open, the next is drawn from the same.
  const drawn = new Set<string>();
  let base: Dressed | null = null, last = '', number = Math.floor(Math.random() * 9000), count = 0, busy = false;
  const open = (): Dressed => ({ building: now(), colours: colours() });
  const may = (): May => Object.fromEntries([...form.querySelectorAll<HTMLInputElement>('[data-vary-may]')].map((e) => [e.dataset.varyMay as Change, e.checked]));

  /** Puts one there: false when it cannot be built, or does not print while the building it came from does. */
  let strict = true;
  async function show(made: Dressed, i: number) {
    let done = await put(made, strict && i < SOUND);
    // A building with a part too large for the plate already is not kept from changing for it.
    if (done === false && strict && i === 0 && !(await sound())) (strict = false), (done = await put(made, false));
    return done;
  }

  async function age(level: Age) {
    strict = true;
    const from = open(), was = checkAged(from.colours?.aged);
    // The same one again: as old, but other damage. A draw that cannot be built is left for the next.
    const first = was && was.level === level ? was.number + 1 : 1;
    for (let i = 0; i < 8; i++) {
      const done = await show(ageBuilding(from.building, from.colours, level, first + i), level === 'new' ? SOUND : i);
      if (done !== false) return;
      if (level === 'new') break;
    }
    error('It cannot be made ' + (level === 'new' ? 'new' : level) + ' as it is now. Change something of it and try again.');
  }
  async function draw() {
    strict = true;
    const from = open(), chosen = may();
    if (!surpriseParts(from.building).some((id) => chosen[id])) return void ($('[data-vary-line]').textContent = 'Tick something that may change first.');
    const now = markOf(from);
    if (!base || !drawn.has(now)) {
      base = from;
      count = 0;
      drawn.clear();
      drawn.add(now);
    }
    for (let i = 0, tried = 0; i < 12; i++) {
      const made = surprise(base, ++number, { may: chosen });
      if (!made || markOf(made) === now) continue;
      const done = await show(made, tried++);
      if (done === undefined) return;
      if (!done) continue;
      last = JSON.stringify(open().building);
      drawn.add(markOf(open()));
      count++;
      $('[data-vary-line]').textContent = 'Variation ' + count + '. Undo goes back one.';
      return;
    }
    $('[data-vary-line]').textContent = 'Nothing else came of it: let more of it change.';
  }
  /** The street from its card, or as a new one with all of it as it comes. */
  async function make(asSet = true) {
    const { building, colours: own } = open(), why = whyNoStreet(building);
    if (why) throw Error(why);
    const value = (key: string) => $<HTMLInputElement | HTMLSelectElement>(`[data-vary-street="${key}"]`).value;
    const n = asSet ? Number(value('count')) : 5;
    if (!Number.isInteger(n) || n < 2 || n > 12) throw Error('A street has 2 to 12 houses.');
    const row = { kind: 'terrace', style: OWN_STYLE, count: n, differ: asSet ? value('differ') : '3', age: asSet ? value('age') : checkAged(own?.aged)?.level ?? 'new', source: { name: name(), building, colours: own }, ...(building.scale && { scale: building.scale }) };
    for (let i = 0; i < 4; i++) if ((await street({ ...row, number: 1 + Math.floor(Math.random() * 999) }, name() + ', street')) !== false) return;
    throw Error('No street came of this building. Change something of it and try again.');
  }

  // Its fields are not settings of the building: the page does not build for them.
  for (const card of form.querySelectorAll('[data-bd-vary]')) for (const type of ['input', 'change']) card.addEventListener(type, (e) => e.stopPropagation());
  form.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-bd-vary] button');
    if (!b || busy) return;
    busy = true;
    form.classList.add('bd-varying');
    error('');
    try {
      if (isAge(b.dataset.varyAge)) await age(b.dataset.varyAge);
      else if (b.dataset.varySurprise !== undefined) await draw();
      else if (b.dataset.varyMake !== undefined) await make();
    } catch (err) {
      error((err as Error).message);
    } finally {
      busy = false;
      form.classList.remove('bd-varying');
    }
  });
  let shown = '';
  return {
    make,
    /** The cards that suit the building. */
    draw(building: any) {
      const key = JSON.stringify([building, colours()?.aged, inRow()]);
      if (key === shown) return;
      shown = key;
      const aged = checkAged(colours()?.aged), level: Age = aged?.level ?? 'new', parts = surpriseParts(building), row = building.kind === 'terrace';
      $('[data-bd-card="age"]').hidden = row || !canAge(building);
      for (const b of form.querySelectorAll<HTMLElement>('[data-vary-age]')) b.setAttribute('aria-pressed', String(b.dataset.varyAge === level && (level !== 'new' || !ageWords(building))));
      const words = ageWords(building);
      $('[data-vary-aged]').textContent = aged ? words[0]?.toUpperCase() + words.slice(1) + '. Change any of it in the other sections, or press ' + AGES.find(([id]) => id === level)![1] + ' again for other damage.' : 'Wear, damage and faded paint over the whole building at once. New cleans it.';
      $('[data-bd-card="surprise"]').hidden = !parts.length;
      for (const line of form.querySelectorAll<HTMLElement>('[data-vary-for]')) line.hidden = !parts.includes(line.dataset.varyFor as Change);
      if (last !== JSON.stringify(building)) $('[data-vary-line]').textContent = '';
      $('[data-bd-card="street"]').hidden = row || inRow() || !!whyNoStreet(building);
      if (aged) $<HTMLSelectElement>('[data-vary-street="age"]').value = aged.level;
    },
  };
}
