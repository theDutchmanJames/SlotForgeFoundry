// Help & Guides, as in SlotForge Anvil and Frame: a start page, topics by workspace, search, and an article
// for every page and tool; and the Help drawer, with the article for the page or tool in use.
// The articles themselves are in src/help/. The styles (help.css) are imported by main.ts, so tests can
// load this file.
import START from './help/start.ts';
import TRACK from './help/track.ts';
import PLANNER from './help/planner.ts';
import BUILDINGS from './help/buildings.ts';
import TYRES from './help/tyres.ts';
import CREATE from './help/create.ts';
import PART from './help/part.ts';
import FACE from './help/face.ts';
import REPAIR from './help/repair.ts';
import type { HelpArticle } from './help/start.ts';

/** A group of articles, with its title in the list and the line on its tile. */
export interface HelpGroup {
  id: string;
  title: string;
  words: string;
  topics: HelpArticle[];
}
/** An article, with the group it is in. */
export type HelpTopic = HelpArticle & { group: HelpGroup };
export interface HelpOptions {
  /** Opens a page or tool from its article. */
  openTool: (tool: string) => void;
  /** The tool of the Help pill on screen, '' when there is none. */
  here: () => string;
  /** Where the drawer goes: below the top bar, and beside the settings column it explains. */
  place: () => { top: number; right: number };
}

export const GROUPS: HelpGroup[] = [
  { id: 'start', title: 'Getting started', words: 'The pages, the view, saving and exporting', topics: START },
  { id: 'track', title: 'Track Set', words: 'Packs, pieces, slots, borders and joints', topics: TRACK },
  { id: 'planner', title: 'Track Planner', words: 'A whole track from pieces, bridges and pits', topics: PLANNER },
  { id: 'buildings', title: 'Buildings', words: 'Buildings beside the track, as kits', topics: BUILDINGS },
  { id: 'tyres', title: 'Tyres', words: 'Moulds to cast slot car tyres in', topics: TYRES },
  { id: 'create', title: 'STL Edit · create', words: 'New shapes, sketches and drawings', topics: CREATE },
  { id: 'part', title: 'STL Edit · the part', words: 'Move, cut, stretch, round and combine', topics: PART },
  { id: 'face', title: 'STL Edit · faces', words: 'What you can do with a face, edge or hole', topics: FACE },
  { id: 'repair', title: 'STL Edit · repair', words: 'Broken, rough and heavy models', topics: REPAIR },
];

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
const plain = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
const normal = (s: string) =>
  plain(s)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const ALL: HelpTopic[] = GROUPS.flatMap((g) => g.topics.map((t) => ({ ...t, group: g })));
const byId = new Map(ALL.map((t) => [t.id, t] as const));
const INDEX = ALL.map((t) => ({ t, title: normal(t.title), key: normal(`${t.title} ${t.note} ${t.words} ${t.body} ${t.group.title}`) }));

export const HELP_TOPICS = ALL;
export function topicOfTool(tool: string): string {
  return ALL.find((t) => t.tools?.includes(tool))?.id ?? '';
}

// The tools an article can open by itself; the others need a face, a file or a drawing first.
const PAGES = ['home', 'library', 'settings', 'planner', 'buildings', 'tyres'];
const PART_TOOLS = ['select', 'primitive', 'transform', 'trim-top', 'split', 'stretch-section', 'feature-pattern', 'reshape', 'mould', 'simplify', 'copies'];
export function opensFromHelp(tool: string): boolean {
  return PAGES.includes(tool) || tool.startsWith('track/') || PART_TOOLS.some((t) => tool === 'editor/' + t);
}

export function searchHelp(q: string): HelpTopic[] {
  const n = normal(q),
    terms = n.split(' ').filter(Boolean);
  if (!terms.length) return [];
  return INDEX.filter((x) => terms.every((w) => x.key.includes(w)))
    .map((x) => ({ t: x.t, score: x.title === n ? 3 : x.title.includes(n) ? 2 : terms.some((w) => x.title.includes(w)) ? 1 : 0 }))
    .sort((a, b) => b.score - a.score || a.t.title.localeCompare(b.t.title))
    .map((x) => x.t);
}
function marked(text: string, q: string): string {
  const terms = normal(q)
    .split(' ')
    .filter((w) => w.length > 1);
  if (!terms.length) return esc(text);
  // normal() leaves letters, digits and spaces only, so the words need no escaping.
  return text
    .split(new RegExp(`(${terms.join('|')})`, 'gi'))
    .map((part, i) => (i % 2 ? `<mark>${esc(part)}</mark>` : esc(part)))
    .join('');
}
function snippet(t: HelpTopic, q: string): string {
  const text = plain(`${t.note} ${t.body}`),
    terms = normal(q).split(' ').filter(Boolean),
    at = Math.max(0, terms.map((w) => text.toLowerCase().indexOf(w)).find((n) => n >= 0) ?? 0),
    from = Math.max(0, at - 50);
  return (from ? '…' : '') + text.slice(from, from + 150) + (from + 150 < text.length ? '…' : '');
}

// The start page's steps: title, line, and the article each one opens.
export const FIRST_STEPS: [string, string, string][] = [
  ['Set your print plate', 'Settings › Printer: how big a part may be.', 'plate'],
  ['Pick a track pack', 'Home: a set of pieces that fit together.', 'packs'],
  ['Print the fit samples', 'They show which clearance your printer needs.', 'fit-samples'],
  ['Lay out your track', 'Track Planner: click pieces until the loop closes.', 'planner'],
  ['Cut to fit and export', 'Cut what is too big for your plate, then Export STLs.', 'segmenting'],
];

export type Help = ReturnType<typeof createHelp>;
export function createHelp(opts: HelpOptions) {
  const state = { topic: 'home-page', query: '', open: new Set<string>(), recent: [] as string[], here: '' };
  // The drawer: help for the page in use, with the model still there to work on.
  const drawer: { topic: string; query: string; el: HTMLElement | null } = { topic: '', query: '', el: null };
  let box: HTMLDialogElement | null = null;
  let watch = 0;

  const seen = (id: string) => {
    if (byId.has(id)) state.recent = [id, ...state.recent.filter((x) => x !== id)];
  };

  function rail() {
    const cur = state.query.trim() ? '' : state.topic;
    return `<button type="button" class="help-topic help-start" data-help="home-page"${cur === 'home-page' ? ' aria-current="page"' : ''}>Help home</button>
      ${GROUPS.map((g) => {
        const has = g.topics.some((t) => t.id === cur);
        return `<details class="help-group" data-help-group="${g.id}"${has || state.open.has(g.id) ? ' open' : ''}><summary>${esc(g.title)}<em>${g.topics.length}</em></summary>
          ${g.topics.map((t) => `<button type="button" class="help-topic" data-help="${t.id}"${t.id === cur ? ' aria-current="page"' : ''}>${esc(t.title)}${t.id === state.here ? '<span class="help-herek">this page</span>' : ''}</button>`).join('')}</details>`;
      }).join('')}`;
  }

  function home() {
    const recent = state.recent.slice(0, 6);
    return `<div class="help-home">
      <section class="help-startcard"><span class="help-k">Start here</span><h3 tabindex="-1">Your first track, step by step</h3>
        <ol class="help-steps">${FIRST_STEPS.map(([t, line, id], i) => `<li><button type="button" data-help="${id}"><i>Step ${i + 1}</i><b>${esc(t)}</b><small>${esc(line)}</small></button></li>`).join('')}</ol>
        <button type="button" class="sf-btn ghost sm" data-help="first-track">Read the whole guide →</button></section>
      ${recent.length ? `<div><span class="help-k">You read lately</span><div class="help-related">${recent.map(chip).join('')}</div></div>` : ''}
      <div><span class="help-k">Browse by workspace · ${ALL.length} articles</span><div class="help-tiles">${GROUPS.map((g) => `<button type="button" class="help-tile" data-help="${g.topics[0].id}"><b>${esc(g.title)}</b><em>${g.topics.length}</em><small>${esc(g.words)}</small></button>`).join('')}</div></div>
    </div>`;
  }
  const chip = (id: string) => `<button class="help-chip" type="button" data-help="${id}">${esc(byId.get(id)!.title)} →</button>`;

  // An article, in the Help window (full) or in the drawer.
  function article(t: HelpTopic, full: boolean): string {
    const i = ALL.indexOf(t);
    const step = (x: HelpTopic | undefined, dir: 'prev' | 'next') => (x ? `<button type="button" class="help-step ${dir}" data-help="${x.id}"><small>${dir === 'prev' ? '← Before' : 'Next →'}</small>${esc(x.title)}</button>` : '<span></span>');
    const related = t.related ?? [];
    const tool = t.tools?.find(opensFromHelp);
    // A window in front (a sketch, a drawing) has to be closed before another page can open.
    const opens = full && tool && t.id !== state.here && !document.querySelector('dialog[open]:not(.help-dialog)');
    return `<article class="help-article"><div class="help-crumb">Help / ${esc(t.group.title)}</div><h3 tabindex="-1">${esc(t.title)}</h3>
      ${t.id === state.here ? '<span class="help-here">About this page</span>' : ''}
      <div class="help-plain"><b>In plain words</b><p>${esc(t.note)}</p></div>
      <div class="help-body">${t.body}</div>
      ${opens ? `<div class="help-actions"><button class="sf-btn sm" type="button" data-help-tool="${tool}">Go to this ${PAGES.includes(tool) ? 'page' : 'tool'} ↗</button></div>` : ''}
      ${related.length ? `<span class="help-k">Related guides</span><div class="help-related">${related.map(chip).join('')}</div>` : ''}
      <nav class="help-nextprev" aria-label="More articles">${step(ALL[i - 1], 'prev')}${step(ALL[i + 1], 'next')}</nav></article>`;
  }

  function hits(query: string): string {
    const list = searchHelp(query);
    return `<div class="help-crumb">Help / Search</div><h3 tabindex="-1">Find an answer</h3><p class="help-muted" role="status">${list.length} ${list.length === 1 ? 'topic' : 'topics'} matching “${esc(query)}”</p>
      ${list.map((t) => `<button type="button" class="help-hit" data-help="${t.id}"><strong>${marked(t.title, query)}</strong><small>${esc(t.group.title)}</small><span>${marked(snippet(t, query), query)}</span></button>`).join('') || '<p class="help-muted">Try other words, or browse the topics.</p>'}`;
  }

  // ---- the Help window

  function draw(focus = false) {
    if (!box) return;
    box.querySelector('.help-rail')!.innerHTML = rail();
    const r = box.querySelector('.help-reader')!,
      t = byId.get(state.topic);
    r.innerHTML = state.query.trim() ? hits(state.query) : t ? article(t, true) : home();
    r.scrollTop = 0;
    if (focus) r.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
  }
  function show(id: string) {
    state.query = '';
    box!.querySelector<HTMLInputElement>('[data-help-search]')!.value = '';
    state.topic = byId.has(id) ? id : 'home-page';
    seen(state.topic);
  }

  function build() {
    box = document.createElement('dialog');
    box.className = 'help-dialog';
    box.setAttribute('aria-label', 'Help and Guides');
    box.innerHTML = `<section class="help-hub"><div class="help-header"><div class="help-heading"><span class="help-k">SlotForge Foundry</span><h2>Help &amp; Guides</h2><p>From a first straight to a whole circuit you can print.</p></div>
      <label class="help-search"><span class="help-k">Find an answer</span><input type="search" data-help-search maxlength="200" placeholder="Search Help, such as clip or bridge"></label>
      <button type="button" class="sf-btn ghost sm help-close" aria-label="Close Help">✕</button></div>
      <div class="help-shell"><nav class="help-rail" aria-label="Help topics"></nav><div class="help-reader"></div></div></section>`;
    keepInside(box);
    // Closed, it leaves the page; what was read and searched is kept in state.
    box.addEventListener('close', () => {
      if (box?.open) return;
      box?.remove();
      box = null;
    });
    box.querySelector<HTMLElement>('.help-close')!.onclick = () => box!.close();
    box.addEventListener('click', (e) => {
      if (e.target === box) return box!.close();
      const b = (e.target as Element).closest<HTMLElement>('[data-help],[data-help-tool]');
      if (!b) return;
      if (b.dataset.helpTool) {
        box!.close();
        return opts.openTool(b.dataset.helpTool);
      }
      show(b.dataset.help!);
      draw(true);
    });
    box.addEventListener(
      'toggle',
      (e) => {
        const g = (e.target as Element).closest<HTMLDetailsElement>('[data-help-group]');
        if (g) g.open ? state.open.add(g.dataset.helpGroup!) : state.open.delete(g.dataset.helpGroup!);
      },
      true,
    );
    box.querySelector('[data-help-search]')!.addEventListener('input', (e) => {
      state.query = (e.target as HTMLInputElement).value;
      draw();
    });
    document.body.append(box);
  }

  function open(id = 'home-page') {
    state.here = topicOfTool(opts.here());
    closeDrawer();
    if (!box) build();
    show(id);
    draw();
    if (!box!.open) box!.showModal();
    box!.querySelector<HTMLElement>('.help-reader h3')?.focus({ preventScroll: true });
  }

  // What happens in Help stays there: the page and the windows under it listen for clicks, keys and typing.
  function keepInside(el: HTMLElement) {
    for (const type of ['click', 'keydown', 'input', 'change', 'pointerdown']) el.addEventListener(type, (e) => e.stopPropagation());
  }

  // ---- the drawer

  function drawDrawer(focus = false) {
    const body = drawer.el!.querySelector('.help-dbody')!,
      t = byId.get(drawer.topic);
    body.innerHTML = drawer.query.trim() ? hits(drawer.query) : t ? article(t, false) : '<p class="help-muted">No help for this yet. Open Help for every guide.</p>';
    body.scrollTop = 0;
    if (focus) body.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
  }
  function buildDrawer() {
    const el = (drawer.el = document.createElement('div'));
    el.className = 'help-drawer';
    el.setAttribute('role', 'complementary');
    el.setAttribute('aria-label', 'Help for this page');
    el.hidden = true;
    el.innerHTML = `<div class="help-dhead"><label class="help-dsearch"><span class="help-k">Search Help</span><input type="search" data-help-dsearch maxlength="200" placeholder="Search Help"></label><button type="button" class="help-key" data-help-dclose title="Close (Esc)" aria-label="Close Help">Esc</button></div>
      <div class="help-dbody"></div>
      <div class="help-dfoot"><span><kbd>F1</kbd> help for this page</span><button type="button" class="sf-btn sm help-dopen" data-help-dfull>Open in Help ↗</button></div>`;
    keepInside(el);
    el.addEventListener('click', (e) => {
      if ((e.target as Element).closest('[data-help-dclose]')) return closeDrawer();
      if ((e.target as Element).closest('[data-help-dfull]')) return open(drawer.topic);
      const b = (e.target as Element).closest<HTMLElement>('[data-help]');
      if (!b) return;
      drawer.query = '';
      el.querySelector<HTMLInputElement>('[data-help-dsearch]')!.value = '';
      drawer.topic = b.dataset.help!;
      seen(drawer.topic);
      drawDrawer(true);
    });
    el.querySelector('[data-help-dsearch]')!.addEventListener('input', (e) => {
      drawer.query = (e.target as HTMLInputElement).value;
      drawDrawer();
    });
  }
  // A window in front makes the rest of the page inert, so there the drawer lives in that window.
  const front = () => [...document.querySelectorAll<HTMLDialogElement>('dialog:modal')].at(-1) ?? document.body;
  function placeDrawer() {
    const el = drawer.el!,
      host = front();
    if (el.parentElement !== host) host.append(el);
    const { top, right } = host === document.body ? opts.place() : { top: 0, right: 0 };
    el.style.setProperty('--help-top', `${Math.round(top)}px`);
    el.style.setProperty('--help-right', `${Math.round(right)}px`);
  }
  const drawerOpen = () => !!drawer.el && !drawer.el.hidden && drawer.el.checkVisibility();
  function openDrawer(tool: string, focus = true) {
    if (!drawer.el) buildDrawer();
    state.here = drawer.topic = topicOfTool(tool) || 'first-track';
    drawer.query = '';
    drawer.el!.querySelector<HTMLInputElement>('[data-help-dsearch]')!.value = '';
    seen(drawer.topic);
    placeDrawer();
    drawer.el!.hidden = false;
    drawDrawer(focus);
    // While it is open it follows the page in use: there are many ways to change page, and one pill to look at.
    clearInterval(watch);
    watch = window.setInterval(follow, 300);
  }
  function follow() {
    if (box?.open) return;
    // Also puts it back when the window it was in closed or drew itself again.
    const topic = topicOfTool(opts.here());
    if (topic && topic !== state.here && !drawer.query.trim()) openDrawer(opts.here(), false);
    else placeDrawer();
  }
  function closeDrawer() {
    clearInterval(watch);
    if (drawer.el) drawer.el.hidden = true;
  }

  return {
    open,
    openDrawer,
    closeDrawer,
    // F1: the drawer for this page, or closes it again.
    toggleDrawer() {
      if (drawerOpen()) closeDrawer();
      else openDrawer(opts.here());
    },
    get drawerOpen() {
      return drawerOpen();
    },
    get windowOpen() {
      return !!box?.open;
    },
  };
}
