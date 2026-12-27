// Browse buildings: a full page with every standard building and the saved
// ones as pictures, to find by group, theme, name, space on the table or parts, and
// to open as designed or in a size of your own.
import { esc, fmt, icon } from './ui.ts';
import { HEADINGS, NOTHING_WANTED, SORTS, findBuildings, fitOf, inTheme, type FoundBuilding, type Wanted } from './building-find.ts';
import { sizeForSpace, type TableSize } from './building-resize.ts';
import { BUILDING_THEMES, buildingThemeName, themesOf } from './building-themes.ts';
import { BUILDING_SETS, buildingSet, setHouse } from './building-sets.ts';
import { hexText } from './building-colours.ts';
import { HOUSE_COLOURS, readHouse } from './house-colours.ts';
import { presetThumb, setPicture } from './preset-thumbs.ts';

interface BrowseOptions {
  host: HTMLElement;
  /** Every building there is to choose, at the scale new buildings open at. */
  list: () => Promise<FoundBuilding[]>;
  /** The name of the building open now, on the way back. */
  current: () => { id: string; name: string };
  open: (b: FoundBuilding, size: TableSize | null) => Promise<void>;
  draw: () => Promise<void>;
  /** A new row of houses. */
  row: () => Promise<void>;
  /** Opens it as a street of variations of itself. */
  street: (b: FoundBuilding, size: TableSize | null) => Promise<void>;
  /** Saves every building of a set in the Library, in the set's colours or in the house colours. */
  saveSet: (set: string, own: boolean) => Promise<void>;
  openFromSet: (set: string, id: string, own: boolean) => Promise<void>;
}
const picture = (b: FoundBuilding) => {
  const src = b.saved ? null : presetThumb(b.id);
  return src ? `<img src="${src}" alt="" loading="lazy" decoding="async">` : icon('building');
};
const sizeText = (s: TableSize) => fmt(Math.round(s.width)) + ' × ' + fmt(Math.round(s.depth)) + ' mm';
const partsText = (n: number) => n + (n === 1 ? ' part' : ' parts');

export function createBuildingBrowse({ host, list, current, open, draw, row, street, saveSet, openFromSet }: BrowseOptions) {
  let wanted: Wanted = { ...NOTHING_WANTED },
    all: FoundBuilding[] = [],
    chosen = '',
    mine = false, // the size to open it in is the user's own
    own: TableSize | null = null,
    back: HTMLElement | null = null,
    set = BUILDING_SETS[0].id,
    house = false; // a set in the house colours
  const page = document.createElement('div');
  page.className = 'bd-browse';
  page.hidden = true;
  page.tabIndex = -1; // a click beside a button keeps Escape working
  host.append(page);
  const $ = <E extends HTMLElement = HTMLElement>(s: string) => page.querySelector<E>(s)!;
  const picked = () => all.find((b) => b.id === chosen);

  function draws() {
    const count = (group: string) => all.filter((b) => (group === 'all' ? !b.saved : group === 'mine' ? b.saved : !b.saved && b.group === group)).length;
    const cat = (group: string, label: string) => `<button type="button" data-bw-group="${esc(group)}" aria-pressed="${wanted.group === group}">${esc(label)}<span>${count(group)}</span></button>`;
    const themes = BUILDING_THEMES.map((t) => [t.id, t.name, all.filter((b) => inTheme(b, t.id)).length] as const).filter(([, , n]) => n);
    const number = (key: 'length' | 'width', label: string) => `<span class="bw-num"><input type="number" min="1" step="any" data-bw="${key}" aria-label="${label}" placeholder="${key}" value="${wanted[key] ?? ''}"><small>mm</small></span>`;
    page.innerHTML = `<header><button type="button" class="sf-btn" data-bw-close>← Back to ${esc(current().name || 'the building')}</button><h2>Browse buildings</h2>
  <label class="pc-search">${icon('search')}<input type="search" data-bw="text" aria-label="Find a building" placeholder="Find a building" value="${esc(wanted.text)}"></label>
  <button type="button" class="sf-btn" data-bw-row title="Houses side by side, each different: choose the style, the size and how many">${icon('building')}Make a row of houses</button>
  <button type="button" class="sf-btn" data-bw-draw>${icon('pencil')}Draw my own</button></header>
<nav class="pc-cats" aria-label="Groups">${cat('all', 'All buildings')}${cat('mine', 'My buildings')}<button type="button" data-bw-group="sets" aria-pressed="${wanted.group === 'sets'}">Sets in one style<span>${BUILDING_SETS.length}</span></button>${HEADINGS.map(([title, groups]) => `<h3>${title}</h3>${groups.map((g) => cat(g, g)).join('')}`).join('')}</nav>
<div class="bw-filter"><div><span title="Which buildings go in this space, either way round">My space</span>${number('length', 'Length of my space')} × ${number('width', 'Width of my space')}</div>
  <label><span>Theme</span><select data-bw="theme"><option value="all">Any theme</option>${themes.map(([id, label, n]) => `<option value="${id}"${wanted.theme === id ? ' selected' : ''}>${esc(label)} (${n})</option>`).join('')}</select></label>
  <label><span>Parts</span><select data-bw="most"><option value="">Any number</option>${[10, 20, 40].map((n) => `<option value="${n}"${wanted.most === n ? ' selected' : ''}>Up to ${n}</option>`).join('')}</select></label>
  <label><span>Sort by</span><select data-bw="sort">${SORTS.map(([id, label]) => `<option value="${id}"${wanted.sort === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
  <button type="button" class="bw-clear" data-bw-clear>Clear</button><span class="bw-count" role="status" data-bw-count></span></div>
<div class="bw-cards" data-bw-cards></div><aside class="pc-detail" aria-label="The building chosen" data-bw-detail></aside>`;
    results();
    detail();
  }
  const card = (b: FoundBuilding) =>
    `<button type="button" class="bw-card" ${b.saved ? 'data-bd-open' : 'data-bd-preset'}="${esc(b.id)}" aria-pressed="${b.id === chosen}" title="${esc(b.note)}">${fitOf(b, wanted) === 'make' ? '<span class="bw-tag">Can be made to fit</span>' : ''}<span class="bw-art">${picture(b)}</span><b>${esc(b.name)}</b><small>${sizeText(b.size)} · ${partsText(b.parts)}</small></button>`;
  /** Nothing found: why, and what to do about it. */
  function none() {
    const themed = wanted.theme !== 'all',
      name = buildingThemeName(wanted.theme);
    const [title, advice] =
      wanted.group === 'mine' && !all.some((b) => b.saved)
        ? ['Nothing saved yet', 'Buildings you save appear here and in the Library.']
        : wanted.group === 'mine' && themed
          ? ['Your own buildings have no theme', 'Choose Any theme to see them.']
          : themed && !all.some((b) => b.group === wanted.group && inTheme(b, wanted.theme)) && wanted.group !== 'all'
            ? [`Nothing in ${wanted.group} for the theme ${name}`, 'Choose All buildings, or another theme.']
            : ['No building like that', themed ? 'Try another theme, a larger space or another word, or clear the filters.' : 'Try a larger space or another word, or clear the filters.'];
    return `<div class="bw-none"><b>${esc(title)}</b>${advice}</div>`;
  }
  // The sets: a page of their own, without the filters.
  const inSets = () => wanted.group === 'sets';
  const swatches = (own: boolean, id: string) => { const h = own ? readHouse() : setHouse(buildingSet(id)!); return `<span class="bw-swatches">${HOUSE_COLOURS.map(([key, label]) => `<i style="background:${hexText(h[key])}" title="${label}"></i>`).join('')}</span>`; };
  const setShot = (id: string, one: string) => { const src = setPicture(id, one) ?? presetThumb(one); return src ? `<img src="${src}" alt="" loading="lazy" decoding="async">` : icon('building'); };
  const nameIn = (one: string) => all.find((b) => !b.saved && b.id === one)?.name ?? one;
  function sets() {
    $('[data-bw-cards]').innerHTML = `<h3>Sets in one style <small>${BUILDING_SETS.length}</small></h3><div class="bw-sets">${BUILDING_SETS.map((s) => `<button type="button" class="bw-set" data-bw-set="${s.id}" aria-pressed="${s.id === set}"><span class="bw-set-art">${s.buildings.slice(0, 6).map((one) => setShot(s.id, one)).join('')}</span><b>${esc(s.name)}</b>${swatches(false, s.id)}<small>${s.buildings.length} buildings</small></button>`).join('')}</div>`;
  }
  function setDetail() {
    const s = buildingSet(set)!;
    $('[data-bw-detail]').innerHTML = `<div class="pc-body friendly"><div class="property-scroll"><h2>${esc(s.name)}</h2><p class="hint">${esc(s.note)}</p>
  <h3>Colours</h3><div class="pick pick-words" role="group" aria-label="Colours"><button type="button" data-bw-house="" aria-pressed="${!house}"><span>The set's own</span></button><button type="button" data-bw-house="1" aria-pressed="${house}"><span>My house colours</span></button></div>${swatches(house, s.id)}
  <h3>In this set</h3><ul class="bw-members">${s.buildings.map((one) => `<li><button type="button" data-bw-member="${one}" title="Open it in these colours">${setShot(s.id, one)}<span>${esc(nameIn(one))}</span></button></li>`).join('')}</ul>
  <p class="hint">Saved, they are under My buildings and in the Track Planner, to place beside your track.</p></div></div>
<footer><p data-bw-error role="alert" hidden></p><button type="button" class="sf-btn primary" data-bw-save-set>${icon('building')}Save all ${s.buildings.length}</button></footer>`;
  }
  function results() {
    page.classList.toggle('in-sets', inSets());
    if (inSets()) return sets();
    const found = findBuildings(all, wanted);
    $('[data-bw-count]').textContent = found.length + (found.length === 1 ? ' building' : ' buildings');
    $('[data-bw-clear]').hidden = !(wanted.text || wanted.theme !== 'all' || wanted.length || wanted.width || wanted.most);
    const grid = (title: string, some: FoundBuilding[]) => (some.length ? `<h3>${esc(title)} <small>${some.length}</small></h3><div class="bw-grid">${some.map(card).join('')}</div>` : '');
    $('[data-bw-cards]').innerHTML = !found.length
      ? none()
      : wanted.group === 'all' && wanted.sort === 'group'
        ? grid('My buildings', found.filter((b) => b.saved)) + HEADINGS.flatMap(([, groups]) => groups).map((g) => grid(g, found.filter((b) => !b.saved && b.group === g))).join('')
        : grid(wanted.group === 'all' ? 'All buildings' : wanted.group === 'mine' ? 'My buildings' : wanted.group, found);
  }
  function detail() {
    if (inSets()) return setDetail();
    const b = picked(),
      box = $('[data-bw-detail]');
    if (!b) {
      box.innerHTML = '<div class="pc-body"><p class="hint">Choose a building to see it larger.</p></div>';
      return;
    }
    const size = own ?? sizeForSpace(b.size, wanted);
    const field = (key: 'width' | 'depth', label: string) => `<label class="field"><span>${label}</span><span class="input-wrap"><input type="number" min="1" step="any" data-bw-size="${key}" value="${Number.isFinite(size[key]) ? Math.round(size[key] * 10) / 10 : ''}"><small>mm</small></span></label>`;
    box.innerHTML = `<div class="pc-body friendly"><div class="property-scroll"><div class="bw-large">${picture(b)}</div><h2>${esc(b.name)}</h2><p class="hint">${esc(b.note)}</p>
  <dl class="bw-facts"><div><dt>Group</dt><dd>${esc(b.saved ? 'My buildings' : b.group)}</dd></div>${b.saved ? '' : `<div><dt>Theme</dt><dd>${esc(themesOf(b.id, b.group).map(buildingThemeName).join(', '))}</dd></div>`}<div><dt>On the table</dt><dd>${sizeText(b.size)}</dd></div><div><dt>Parts to print</dt><dd>${b.parts}</dd></div></dl>
  <h3>Size to open it in</h3><div class="pick pick-words" role="group" aria-label="Size to open it in"><button type="button" data-bw-mine="" aria-pressed="${!mine}"><span>As designed</span></button><button type="button" data-bw-mine="1" aria-pressed="${mine}"${b.resize ? '' : ' disabled'}><span>My size</span></button></div>
  ${!b.resize ? '<p class="hint">This one has a set shape. Change its size with its own settings once it is open, or with the scale.</p>' : mine ? field('width', 'Width') + field('depth', 'Depth') + '<p class="hint">What it takes up on the table. The walls get longer or shorter; doors and windows keep their size and move along. What no longer fits is left out, and Foundry says what.</p>' : ''}</div></div>
<footer><p data-bw-error role="alert" hidden></p>${b.street?.() ? `<button type="button" class="sf-btn" data-bw-street title="Side by side, each one a variation of this building">${icon('building')}Make a street of it</button>` : ''}<button type="button" class="sf-btn primary" data-bd-open-chosen>Open this building</button></footer>`;
  }
  function choose(id: string) {
    chosen = id;
    own = null;
    const b = picked();
    mine = !!b && fitOf(b, wanted) === 'make';
    for (const c of page.querySelectorAll<HTMLElement>('.bw-card')) c.setAttribute('aria-pressed', String((c.dataset.bdPreset ?? c.dataset.bdOpen) === id));
    detail();
  }
  function close() {
    if (page.hidden) return;
    page.hidden = true;
    back?.focus();
  }
  async function openChosen(go = open) {
    const b = picked();
    if (!b) return;
    const size = mine ? own ?? sizeForSpace(b.size, wanted) : null;
    const button = $<HTMLButtonElement>('[data-bd-open-chosen]'),
      error = $('[data-bw-error]');
    button.disabled = true;
    try {
      if (size && !(size.width > 0 && size.depth > 0)) throw Error('Fill in a width and a depth.');
      await go(b, size);
      close();
    } catch (err) {
      error.textContent = (err as Error).message;
      error.hidden = false;
    } finally {
      button.disabled = false;
    }
  }
  page.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.bwClose !== undefined) close();
    else if (d.bwDraw !== undefined) {
      await draw();
      close();
    } else if (d.bwRow !== undefined) {
      await row();
      close();
    } else if (d.bwGroup) {
      wanted.group = d.bwGroup;
      for (const c of page.querySelectorAll<HTMLElement>('[data-bw-group]')) c.setAttribute('aria-pressed', String(c === b));
      results();
      detail();
      $('[data-bw-cards]').scrollTop = 0;
    } else if (d.bwSet) {
      set = d.bwSet;
      for (const c of page.querySelectorAll<HTMLElement>('[data-bw-set]')) c.setAttribute('aria-pressed', String(c === b));
      detail();
    } else if (d.bwHouse !== undefined) {
      house = !!d.bwHouse;
      detail();
      $(`[data-bw-house="${d.bwHouse}"]`).focus();
    } else if (d.bwSaveSet !== undefined || d.bwMember) {
      b.disabled = true;
      try {
        if (d.bwMember) {
          await openFromSet(set, d.bwMember, house);
          return close();
        }
        await saveSet(set, house);
        all = await list();
        $('[data-bw-group="mine"] span').textContent = String(all.filter((q) => q.saved).length);
        // Saved once: another click would save them all again.
        b.textContent = 'Saved in My buildings';
      } catch (err) {
        b.disabled = false;
        const error = $('[data-bw-error]');
        error.textContent = (err as Error).message;
        error.hidden = false;
      }
    } else if (d.bwClear !== undefined) {
      wanted = { ...NOTHING_WANTED, group: wanted.group, sort: wanted.sort };
      choose(chosen);
      draws();
      $('[data-bw="text"]').focus();
    } else if (d.bwMine !== undefined) {
      mine = !!d.bwMine;
      detail();
      $(`[data-bw-mine="${d.bwMine}"]`).focus();
    } else if (d.bwStreet !== undefined) await openChosen(street);
    else if (d.bdOpenChosen !== undefined) await openChosen();
    else if (b.classList.contains('bw-card')) choose((d.bdPreset ?? d.bdOpen)!);
  });
  page.addEventListener('dblclick', (e) => {
    if ((e.target as Element).closest('.bw-card')) void openChosen();
  });
  page.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement,
      number = t.value === '' ? null : Number(t.value);
    const key = t.dataset.bw;
    if (t.dataset.bwSize) {
      const b = picked()!;
      own = { ...(own ?? sizeForSpace(b.size, wanted)), [t.dataset.bwSize]: number ?? NaN };
    } else if (key === 'text') wanted.text = t.value;
    else if (key === 'theme') wanted.theme = t.value;
    else if (key === 'sort') wanted.sort = t.value as Wanted['sort'];
    else if (key === 'length' || key === 'width' || key === 'most') wanted[key] = number && number > 0 ? number : null;
    if (!key) return;
    results();
    if (key === 'theme') $('[data-bw-cards]').scrollTop = 0;
    if (key === 'length' || key === 'width') choose(chosen);
  });
  page.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  });
  return {
    async show() {
      back = document.activeElement as HTMLElement | null;
      // Escape while the saved buildings are read: it does not come up after all.
      let stopped = false;
      const stop = (e: KeyboardEvent) => { if (e.key === 'Escape') { stopped = true; e.stopPropagation(); } };
      document.addEventListener('keydown', stop, true);
      try {
        all = await list();
      } finally {
        document.removeEventListener('keydown', stop, true);
      }
      if (stopped) return;
      chosen = current().id;
      own = null;
      const b = picked();
      mine = !!b && fitOf(b, wanted) === 'make';
      draws();
      page.hidden = false;
      page.querySelector<HTMLElement>(`.bw-card[aria-pressed="true"]`)?.scrollIntoView({ block: 'center' });
      $<HTMLInputElement>('[data-bw="text"]').focus();
    },
    close,
    get shown() {
      return !page.hidden;
    },
  };
}
