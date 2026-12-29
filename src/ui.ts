import {
  Box,
  House,
  Route,
  Layers,
  Download,
  Save,
  FolderOpen,
  Undo2,
  Redo2,
  FileUp,
  Eye,
  EyeOff,
  Scan,
  Compass,
  SquareSplitHorizontal,
  Ruler,
  MousePointer2,
  SlidersHorizontal,
  PackageOpen,
  Scissors,
  Move3d,
  ChevronDown,
  Check,
  Grid2X2,
  Plus,
  RotateCcw,
  TriangleAlert,
  Paintbrush,
  ArrowUpRight,
  FileBox,
  Focus,
  Waypoints,
  X,
  Info,
  PencilRuler,
  Cylinder,
  Rotate3d,
  Spline,
  Layers2,
  CircleDot,
  Blend,
  LibraryBig,
  Pencil,
  Trash2,
  CarFront,
  ArrowUpFromLine,
  Mountain,
  Fence,
  Warehouse,
  Gauge,
  CircleHelp,
  Search,
  type IconNode,
} from 'lucide';

export const navigationHint =
  'Drag to orbit · Middle-drag to pan · Scroll to zoom';

const symbols: Record<string, IconNode> = {
  building: Warehouse,
  tyre: [['circle', { cx: 12, cy: 12, r: 9.5 }], ['circle', { cx: 12, cy: 12, r: 5 }], ['path', { d: 'M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8' }]],
  rim: [['circle', { cx: 12, cy: 12, r: 9 }], ['circle', { cx: 12, cy: 12, r: 2.2 }], ['path', { d: 'M12 3v6.8M12 14.2V21M3 12h6.8M14.2 12H21' }]],
  drop: [['path', { d: 'M12 3c3.6 4.3 6 7.3 6 10.6a6 6 0 0 1-12 0C6 10.3 8.4 7.3 12 3z' }]],
  box: Box,
  home: House,
  track: Route,
  layers: Layers,
  export: Download,
  save: Save,
  open: FolderOpen,
  undo: Undo2,
  redo: Redo2,
  import: FileUp,
  eye: Eye,
  eyeoff: EyeOff,
  fit: Scan,
  view: Compass,
  section: SquareSplitHorizontal,
  measure: Ruler,
  select: MousePointer2,
  settings: SlidersHorizontal,
  kit: PackageOpen,
  split: Scissors,
  move: Move3d,
  down: ChevronDown,
  check: Check,
  plate: Grid2X2,
  plus: Plus,
  reset: RotateCcw,
  warning: TriangleAlert,
  arrow: ArrowUpRight,
  part: FileBox,
  focus: Focus,
  join: Waypoints,
  markings: Paintbrush,
  close: X,
  info: Info,
  sketch: PencilRuler,
  extrude: Cylinder,
  revolve: Rotate3d,
  sweep: Spline,
  loft: Layers2,
  hole: CircleDot,
  edge: Blend,
  pattern: Grid2X2,
  library: LibraryBig,
  pencil: Pencil,
  trash: Trash2,
  car: CarFront,
  trackside: Fence,
  offroad: Mountain,
  lift: ArrowUpFromLine,
  thickness: Gauge,
  help: CircleHelp,
  search: Search,
};
export function icon(name: string) {
  return (
    '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (symbols[name] || [])
      .map(
        ([tag, at]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(at)
            .filter(([k]) => k !== 'key')
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('') +
    '</svg>'
  );
}
export const esc = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[
        c
      ],
  );
export function button(action: string, label: unknown, glyph?: string | null, cls = '') {
  return (
    '<button type="button" data-action="' +
    action +
    '" class="' +
    cls +
    '">' +
    (glyph ? icon(glyph) : '') +
    '<span>' +
    esc(label) +
    '</span></button>'
  );
}
export function tool(action: string, label: unknown, glyph: string) {
  return (
    '<button type="button" class="icon-button" data-action="' +
    action +
    '" aria-label="' +
    esc(label) +
    '" title="' +
    esc(label) +
    '">' +
    icon(glyph) +
    '</button>'
  );
}
export const fmt = (value: unknown) =>
  Number.isFinite(value)
    ? Number((value as number).toFixed(2)).toLocaleString('en-US', {
        maximumFractionDigits: 2,
      })
    : '—';
/** How a number field is checked and shown. */
export interface FieldOptions {
  step?: number | string;
  min?: number | string | null;
  max?: number | string | null;
  optional?: boolean;
  placeholder?: string;
}
export function field(key: string, label: unknown, value: unknown, unit = 'mm', opts: FieldOptions = {}) {
  return (
    '<label class="field"><span>' +
    esc(label) +
    '</span><span class="input-wrap"><input type="number" name="' +
    key +
    '" value="' +
    esc(value) +
    '" step="' +
    (opts.step ?? 'any') +
    '" ' +
    (opts.min != null ? 'min="' + opts.min + '"' : '') +
    (opts.max != null ? ' max="' + opts.max + '"' : '') +
    (opts.optional
      ? ' placeholder="' + esc(opts.placeholder ?? '') + '"'
      : ' required') +
    '><small>' +
    esc(unit) +
    '</small></span></label>'
  );
}
/**
 * A slider under the number field `key`, between `min` and `max` in steps of
 * `step`. It has no name of its own: moving it sets the field (see slideField).
 */
export function slider(key: string, label: unknown, min: number, max: number, value: number, step = 0.1, ends?: [string, string]) {
  // Rounded inwards: a cut at either end of the slider is still inside.
  const lo = Math.ceil(min / step - 1e-9) * step,
    hi = Math.floor(max / step + 1e-9) * step;
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  return (
    '<input type="range" class="field-slider" data-slide="' +
    key +
    (ends ? '" data-slide-min="' + ends[0] + '" data-slide-max="' + ends[1] : '') +
    '" min="' +
    lo.toFixed(digits) +
    '" max="' +
    hi.toFixed(digits) +
    '" step="' +
    step +
    '" value="' +
    esc(Number.isFinite(value) ? value : (lo + hi) / 2) +
    '" aria-label="' +
    esc(label) +
    '">'
  );
}
/**
 * A slider moved: its field takes the value, as if typed. A field typed: its
 * slider follows. Returns the field that changed for a slider, else null.
 */
export function slideField(el: HTMLInputElement): HTMLInputElement | null {
  const form = el.form;
  if (!form) return null;
  if (el.dataset.slide) {
    const target = form.elements.namedItem(el.dataset.slide) as HTMLInputElement | null;
    if (!target) return null;
    const digits = Math.max(0, -Math.floor(Math.log10(Number(el.step) || 0.1)));
    target.value = String(+Number(el.value).toFixed(digits));
    return target;
  }
  if (!el.name || !Number.isFinite(el.valueAsNumber)) return null;
  const own = form.querySelector<HTMLInputElement>('[data-slide="' + el.name + '"]');
  if (own) own.value = String(el.valueAsNumber);
  // A slider whose ends are other fields (the split angle's, the arc's start and end).
  for (const end of ['min', 'max'] as const)
    for (const s of form.querySelectorAll<HTMLInputElement>('[data-slide-' + end + '="' + el.name + '"]')) {
      const value = (form.elements.namedItem(s.dataset.slide!) as HTMLInputElement | null)?.value;
      s[end] = String(el.valueAsNumber);
      if (value != null) s.value = value;
    }
  return null;
}
export function choice(key: string, label: unknown, value: unknown, options: readonly (readonly unknown[])[]) {
  return (
    '<label class="field"><span>' +
    esc(label) +
    '</span><select name="' +
    key +
    '">' +
    options
      .map(
        ([k, v]) =>
          '<option value="' +
          esc(k) +
          '" ' +
          (value === k ? 'selected' : '') +
          '>' +
          esc(v) +
          '</option>',
      )
      .join('') +
    '</select></label>'
  );
}
export function check(key: string, label: unknown, checked: unknown) {
  return (
    '<label class="check"><input type="checkbox" name="' +
    key +
    '" ' +
    (checked ? 'checked' : '') +
    '>' +
    esc(label) +
    '</label>'
  );
}
export function details(label: unknown, body: string, open = false, readout = '', cls = '') {
  return (
    '<details ' +
    (cls ? 'class="' + cls + '" ' : '') +
    (open ? 'open' : '') +
    '><summary>' +
    '<span>' + esc(label) + '</span>' +
    (readout ? '<small data-property-readout="' + esc(readout) + '"></small>' : '') +
    icon('down') +
    '</summary><div class="details-body">' +
    body +
    '</div></details>'
  );
}

/** Settings few people need, folded away under the ones they belong to. */
export const more = (label: unknown, body: string, readout = '', open = false) => details(label, body, open, readout, 'more');

export const BRAND_SLOGAN = 'FORGED LAYER BY LAYER';

export function shell() {
  const brandIcon = new URL('../assets/slotforge-foundry.svg?inline', import.meta.url);
  // Light lettering for the dark theme, dark lettering for the light one.
  const wordmark = new URL('../assets/brand/foundry-dark.svg?inline', import.meta.url);
  const wordmarkLight = new URL('../assets/brand/foundry-light.svg?inline', import.meta.url);
  // The SlotForge App Collection mark, bottom right like the other apps.
  const collectionMark = new URL('../assets/brand/slotforge-dark.svg?inline', import.meta.url);
  const collectionMarkLight = new URL('../assets/brand/slotforge-light.svg?inline', import.meta.url);
  return `<header class="appbar">
  <div class="brand" role="img" aria-label="SlotForge Foundry"><img class="brand-icon" src="${esc(brandIcon.href)}" width="42" height="42" alt=""><span class="brand-copy"><span class="brand-wordmark"><img class="wm-dark" src="${esc(wordmark.href)}" width="590" height="89" alt=""><img class="wm-light" src="${esc(wordmarkLight.href)}" width="590" height="89" alt=""></span><small>${BRAND_SLOGAN}</small></span></div>
  <nav aria-label="Workspaces and library">${button('mode-home', 'Home', 'home')}${button('mode-track', 'Track Set', 'layers')}${button('mode-planner', 'Track Planner', 'track')}${button('mode-buildings', 'Buildings', 'building')}${button('mode-tyres', 'Tyres', 'tyre')}${button('mode-editor', 'STL Edit', 'box')}<button type="button" data-action="mode-library" aria-pressed="false">${icon('library')}<span>Library</span></button><button type="button" data-action="mode-settings" aria-pressed="false" title="Settings">${icon('settings')}<span>Settings</span></button></nav>
  <div class="app-actions" role="group" aria-label="Project files"><button type="button" class="plate-chip" data-action="plate" title="Print plate" aria-describedby="plate-fit">${icon('plate')}<b id="plate-size">200 × 200 mm</b><span id="plate-fit" class="plate-fit" hidden></span></button><button type="button" class="quiet" data-action="open" title="Open project or model" aria-label="Open project or model">${icon('open')}<span>Open</span></button>${button('save', 'Save', 'save', 'quiet')}<button type="button" class="quiet help-btn" data-help-open title="Help &amp; Guides (F1: help for this page)" aria-label="Help &amp; Guides"><b class="help-q" aria-hidden="true">?</b><span>Help</span></button><i aria-hidden="true"></i>${button('export-menu', 'Export STLs', 'export', 'primary')}<span class="tone-switch" role="group" aria-label="Theme"><button type="button" data-action="theme-light" aria-pressed="false" title="Light theme">☼<span> Light</span></button><button type="button" data-action="theme-dark" aria-pressed="true" title="Dark theme">☾<span> Dark</span></button></span></div>
</header>
<div id="layout-return" role="status" hidden><button type="button" class="primary" data-action="back-to-layout">${icon('track')}Back to layout</button><span></span></div>
<main class="workspace"><aside id="project-panel" class="sidebar" aria-label="Workspace tools, parts and history">
<div class="creation-panel"><div class="side-header"><h2 id="creation-label">Create track</h2><button type="button" id="project-close" class="icon-button" aria-label="Close tools and parts">${icon('close')}</button></div><div id="pack-rail" hidden></div><div class="creation-actions">${button('new-custom', 'Track packs', 'layers')}${button('import-context', 'Import Circuit', 'import')}</div></div>
<div id="edit-head" hidden></div>
<div class="rail-list"><details id="parts-box" class="parts-box" open><summary class="section-label parts-heading">${icon('part')}<span id="parts-heading">Assembly</span><span id="part-count"></span>${icon('down')}</summary><div id="parts"></div></details><div id="history"></div></div><div id="edit-foot" class="pack-foot" hidden></div></aside>
<section class="stage"><div class="stage-head"><button type="button" id="project-toggle" class="outline" aria-expanded="false" aria-controls="project-panel">${icon('layers')} Tools &amp; parts</button><div class="stage-heading"><h1 id="model-title"></h1><button type="button" id="rename-project" data-action="rename" title="Rename project"><span id="project-name"></span>${icon('pencil')}</button></div><div class="history-actions" role="group" aria-label="Edit history">${tool('undo', 'Undo', 'undo')}${tool('redo', 'Redo', 'redo')}</div><span id="stl-link" class="stl-link" hidden></span>${button('save-stl-part', 'Save to Library', 'library', 'secondary')}</div>
<div id="track-sections"></div>
<div id="canvas-wrap"><div id="viewport"></div><div id="pack-overview" hidden></div>
<div class="track-selection" role="group" aria-label="Selected track part"><button type="button" class="part-location" data-action="reveal-selected" title="Show selected part in assembly" aria-label="Show selected part in assembly">${icon('part')}<span id="track-name-slot"></span>${icon('down')}</button>${button('edit-part', 'Edit as STL', 'arrow', 'part-transfer')}</div>
<div class="view-style"><span class="status-dot"></span><span id="view-model-state">Solid view</span><button type="button" data-action="view-fit-warning" hidden>View warning</button></div>
<div id="view-tools"><button type="button" data-action="scale-car" aria-pressed="false" aria-controls="scale-car-panel" title="Place a scale car on the track" hidden>${icon('car')} Scale car</button><button type="button" data-action="offroad-lift" aria-pressed="false" title="Lift the loose off-road parts, to look under them" hidden>${icon('lift')}<span>Lift</span></button>${tool('pick', 'Select surface or part', 'select')}<button type="button" class="icon-button" data-action="measure" title="Measure two points" aria-label="Measure two points">${icon('measure')}<span class="view-word">Measure</span></button><i></i><button type="button" class="icon-button" data-action="fit" title="Fit all" aria-label="Fit all">${icon('fit')}<span class="view-word">Fit</span></button></div>
<div class="canvas-foot"><span class="axis"><b>X</b><b>Y</b><b>Z</b></span><span id="view-hint">${navigationHint}</span></div><div id="model-info"></div></div>
<div class="part-summary"><div id="editor-selection-meta">${icon('part')}<strong id="selected-name">—</strong></div><div class="dimensions"><small>Dimensions · X × Y × Z</small><strong id="selected-size">—</strong></div><button type="button" id="move-selected" data-open-tool="transform" class="part-output" aria-label="Move selected part" title="Move selected part" hidden>${icon('move')}<span>Move</span></button><button data-action="plate" class="fit-result" id="fit-result"></button></div></section>
<aside class="inspector" aria-label="Tool settings"><div id="scope-switch" hidden></div><div id="inspector"></div><div id="pack-panel" hidden></div></aside></main>
<main id="track-planner" hidden aria-label="Track Planner"></main><main id="home" hidden aria-label="Home"></main><main id="buildings-page" hidden aria-label="Buildings"></main><main id="tyres-page" hidden aria-label="Tyres"></main><main id="library-page" hidden aria-label="Library"></main><main id="settings-page" hidden aria-label="Settings"></main>
<footer class="statusbar"><span id="status" role="status">Opening workbench…</span><button type="button" id="cancel-work" hidden>Cancel calculation</button><span id="mesh-info"></span><span class="units">mm</span><span class="sf-footer-brand"><img class="wm-dark" src="${esc(collectionMark.href)}" width="621" height="90" alt="SlotForge App Collection"><img class="wm-light" src="${esc(collectionMarkLight.href)}" width="621" height="90" alt="SlotForge App Collection"></span></footer>
<div id="notice" role="alert" hidden></div><dialog id="dialog"><div id="dialog-content"></div></dialog><input id="file" type="file" hidden>`;
}

/** Keeps the buttons of the top bar apart: it takes the first step of help.css's data-tight that fits. */
export function setupTopBar() {
  const bar = document.querySelector<HTMLElement>('.appbar')!; // all in shell()
  const pages = bar.querySelector('nav')!;
  const actions = bar.querySelector('.app-actions')!;
  const fits = () => {
    const a = pages.lastElementChild!.getBoundingClientRect(),
      b = actions.getBoundingClientRect();
    // In a very narrow window the pages have a row of their own.
    return b.right <= innerWidth && (a.top >= b.bottom || a.right + 4 <= b.left);
  };
  const fit = () => {
    for (const step of ['0', '1', '2', '3', '4', '5']) {
      bar.dataset.tight = step;
      if (fits()) return;
    }
  };
  fit();
  addEventListener('resize', fit);
  // Home and the Library show fewer buttons, and the fonts can arrive later.
  new MutationObserver(fit).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  void document.fonts.ready.then(fit);
  // The print plate says there when a part is too big, which makes it wider.
  new MutationObserver(fit).observe(bar.querySelector('.plate-chip')!, { childList: true, subtree: true, characterData: true, attributes: true });
}

export function setupProjectPanel() {
  // All three are in shell().
  const panel = document.getElementById('project-panel')!;
  const toggle = document.getElementById('project-toggle')!;
  const close = document.getElementById('project-close')!;
  const compact = matchMedia('(max-width: 830px)');
  function setOpen(open: boolean, returnFocus = false) {
    panel.classList.toggle('project-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) close.focus();
    else if (returnFocus && compact.matches) toggle.focus();
  }
  toggle.addEventListener('click', () =>
    setOpen(!panel.classList.contains('project-open')),
  );
  close.addEventListener('click', () => setOpen(false, true));
  panel.addEventListener('click', (event) => {
    if (
      compact.matches &&
      (event.target as Element).closest(
        '#edit-foot button, .pack-menu button, .creation-actions button, [data-part], [data-op], [data-pack-piece], .pack-foot button',
      )
    )
      setOpen(false, true);
  });
  compact.addEventListener('change', () => setOpen(false));
  document.addEventListener('pointerdown', (event) => {
    if (
      panel.classList.contains('project-open') &&
      !panel.contains(event.target as Node | null) &&
      !toggle.contains(event.target as Node | null)
    )
      setOpen(false);
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        event.key === 'Escape' &&
        panel.classList.contains('project-open') &&
        !document.querySelector('dialog[open]')
      ) {
        setOpen(false, true);
        event.stopPropagation();
      }
    },
    true,
  );
}

/** A group of settings with a heading. */
export const sect = (label: string, body: string) => details(label, body, true);
