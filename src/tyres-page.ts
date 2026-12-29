// The Tyres page: a slot car tyre and the mould to cast it in. The tyre and
// its mould in 3D in the middle, ready-made and saved tyres at the left, the
// settings at the right. The sums and shapes are in src/geometry/tyre-*.ts.
import './buildings.css';
import './tyres.css';
import { zipSync, strToU8 } from 'fflate';
import { createBuildingHistory } from './building-edit.ts';
import { fileSafe, kitStlName } from './building-kit.ts';
import { helpPill } from './help-pill.ts';
import { kit3mf, stlMesh } from './kit-extras.ts';
import { savedPlateColours } from './plate-colours.ts';
import { checkTyre, RUBBERS, TYRE_DEFAULTS, TYRE_LIMITS, TYRE_NAMES, type TyreDesign, type TyreKey } from './geometry/tyre-design.ts';
import { isSlick, TREAD_LIMITS, type Tread } from './geometry/tyre-tread.ts';
import type { TyreLayout } from './geometry/tyre-mould.ts';
import { insideLine, mixing, tyreNotes, tyreReadme, type TyreNote } from './tyre-notes.ts';
import { RIMS, TREADS, TYRE_PRESETS } from './tyre-presets.ts';
import { createTreadEditor, grooveRows, rimPicture, treadPicture, tyrePicture, type Chosen } from './tyre-tread-editor.ts';
import { esc, icon } from './ui.ts';
import { Viewport, type ViewPart } from './viewport.ts';
import type { TrackLibrary } from './library-store.ts';

interface PlateSize {
  width: number;
  depth: number;
  margin?: number;
}
interface TyresPageOptions {
  host: HTMLElement;
  // any: a message back from the geometry worker
  call: (method: string, payload?: unknown) => Promise<any>;
  store: () => Promise<TrackLibrary>;
  download: (name: string, data: string | Uint8Array, type: string) => void;
  notice: (text: string) => void;
  plate: () => PlateSize;
}
/** A part as the engine sends it. */
type MouldPart = ViewPart & { name: string; role: string; quantity: number; copies: number[][]; footprintXY: number[][]; fit: { fits: boolean }; size: { min: number[]; max: number[] } };
interface Made {
  layout: TyreLayout;
  worn: MouldPart[];
  /** The same with a quarter cut away. */
  open: MouldPart[];
  mould: MouldPart[];
}
type View = 'tyre' | 'open' | 'mould' | 'apart' | 'plate' | 'draw';
type Tab = 'tyre' | 'rim' | 'tread' | 'rubber' | 'mould';

const KEY = 'foundry.tyre';
const TABS: [Tab, string, string][] = [['tyre', 'Tyre', 'tyre'], ['rim', 'Rim', 'rim'], ['tread', 'Tread', 'layers'], ['rubber', 'Rubber', 'drop'], ['mould', 'Mould', 'box']];
const VIEWS: [View, string][] = [['tyre', 'Tyre'], ['open', 'Cut open'], ['mould', 'Mould'], ['apart', 'Apart'], ['plate', 'On the plate'], ['draw', 'Draw the tread']];
const COLOURS: Record<string, number> = { tyre: 0x34363c, rim: 0xc9ccd2, tray: 0x7d9cc4, block: 0xd9a860, core: 0x77b183, collar: 0xc06f6f, box: 0x7d9cc4, master: 0x565a63, hub: 0xa58abb };
const n = (v: number, d = 1) => String(Number(v.toFixed(d)));
const read = (o: unknown, key: string) => key.split('.').reduce((at, k) => (at as Record<string, unknown>)[k], o);
function write(o: object, key: string, value: unknown) {
  const path = key.split('.'), last = path.pop()!;
  (path.reduce((at, k) => (at as Record<string, unknown>)[k] as object, o) as Record<string, unknown>)[last] = value;
}

export function createTyresPage({ host, call, store, download, notice, plate }: TyresPageOptions) {
  let tyre = structuredClone(TYRE_DEFAULTS), name = TYRE_PRESETS[0].name, savedId: string | null = null, from = TYRE_PRESETS[0].id;
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) as string);
    if (kept) { tyre = checkTyre(kept.tyre); name = String(kept.name || name).slice(0, 120); savedId = kept.savedId ?? null; from = kept.from ?? ''; }
  } catch {
    // Nothing kept, or nothing that can be read: the first ready-made tyre.
  }
  let tab: Tab = 'tyre', view: View = 'tyre', chosen: Chosen = null, made: Made | null = null, notes: TyreNote[] = [], viewport: Viewport | null = null, shown = '', serial = 0, busy = false, wrong = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const step = () => ({ tyre, name, savedId, from }), history = createBuildingHistory(step());
  const $ = <E extends Element = HTMLElement>(s: string) => host.querySelector<E>(s)!;

  host.innerHTML = `<div class="bd ty">
<aside class="bd-col" aria-label="Tyres to start from">
  <div class="ty-now"><span data-ty-pic></span><span><b data-ty-name></b><small data-ty-size></small></span></div>
  <div class="ty-lists"><div class="bd-lh"><span>Ready-made tyres</span></div><div class="ty-list" data-ty-presets></div>
  <div class="bd-lh" data-ty-mine-head hidden><span>Saved in the Library</span></div><div class="ty-list" data-ty-mine></div></div>
  <div class="bd-foot"><div class="ty-notes" data-ty-notes role="status"></div></div>
</aside>
<section class="bd-centre">
  <header><label class="pl-title bd-title" title="Rename this tyre">${icon('pencil')}<input name="tyreName" aria-label="Tyre name" maxlength="120"></label>
    <span class="bd-pill" data-ty-pill></span>
    <div class="pl-tools"><button type="button" class="pl-icon" data-ty="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${icon('undo')}</button><button type="button" class="pl-icon" data-ty="redo" title="Redo (Ctrl+Y)" aria-label="Redo">${icon('redo')}</button>
    <button type="button" class="sf-btn" data-ty="save">${icon('library')}Save to Library</button>
    <button type="button" class="sf-btn primary" data-ty="export">${icon('export')}Export mould</button>
    ${helpPill('tyres')}</div>
  </header>
  <nav class="pl-sections bd-tabs" aria-label="Settings of the tyre">${TABS.map(([id, label, glyph]) => `<button type="button" data-ty-tab="${id}">${icon(glyph)}<span>${label}</span></button>`).join('')}</nav>
  <div class="bd-stage"><div class="ty-build" hidden></div><div class="bd-model"></div><div class="bd-plates" hidden></div>
    <div class="bd-views pick pick-words ty-views" role="group" aria-label="View">${VIEWS.map(([id, label]) => `<button type="button" data-ty-view="${id}">${label}</button>`).join('')}</div>
    <div class="ty-key" data-ty-key></div>
    <div class="bd-viewtools" data-ty-tools><button type="button" data-ty="fit" title="Show it whole">Fit</button></div>
    <div class="bd-message" role="status" hidden></div></div>
  <footer><span data-ty-cast></span><span class="bd-grow"></span><span data-ty-mix></span></footer>
</section>
<aside class="bd-panel" aria-label="Settings"><form class="bd-form" autocomplete="off"><div class="property-scroll" data-ty-panel></div></form></aside></div>`;

  // ---- The settings ----
  const number = (key: TyreKey, label = TYRE_NAMES[key], unit = 'mm') => {
    const [min, max, by] = TYRE_LIMITS[key];
    return `<label class="field"><span>${esc(label)}</span><span class="input-wrap"><input type="number" name="${key}" value="${n(read(tyre, key) as number, 3)}" min="${min}" max="${max}" step="${by}"><small>${unit}</small></span></label>`;
  };
  const treadNumber = (key: 'depth' | 'repeats' | 'slope', label: string, unit: string) => {
    const [min, max, by] = TREAD_LIMITS[key];
    return `<label class="field"><span>${label}</span><span class="input-wrap"><input type="number" name="tread.${key}" value="${tyre.tread[key]}" min="${min}" max="${max}" step="${by}"><small>${unit}</small></span></label>`;
  };
  const check = (key: string, label: string) => `<label class="bd-check check"><input type="checkbox" name="${key}"${read(tyre, key) ? ' checked' : ''}><span>${label}</span></label>`;
  const pick = (key: string, label: string, options: [string, string, string?][]) => `<div class="bd-sub">${label}</div><div class="pick pick-words ty-pick" role="group" aria-label="${esc(label)}">${options.map(([v, text, title]) => `<button type="button" data-ty-set="${key}" data-value="${v}" aria-pressed="${String(read(tyre, key)) === v}"${title ? ` title="${esc(title)}"` : ''}>${text}</button>`).join('')}</div>`;
  const box = (title: string, body: string) => `<section class="bd-box"><h3>${title}</h3>${body}</section>`, hint = (text: string) => `<p class="bd-hint hint">${text}</p>`;

  const withRim = (rim: Partial<TyreDesign['rim']>): TyreDesign => ({ ...tyre, rim: { ...tyre.rim, ...rim } });
  const sameRim = (rim: Partial<TyreDesign['rim']>) => Object.entries(rim).every(([k, v]) => tyre.rim[k as keyof TyreDesign['rim']] === v);
  const panels: Record<Tab, () => string> = {
    tyre: () => box('Size on the rim', number('diameter') + number('width') + hint('As you measure it on the car. Foundry works out the size to cast: its wall gets thinner when it is stretched over the rim.')) +
      box('Shape', number('shoulder') + number('bulge') + number('crown') + hint('The sidewall you see bulges out a little, the other one is flat. A crown makes the edges lower than the middle, so the tyre runs on its middle.')),
    rim: () => box('Your rim', `<div class="ty-section" data-ty-section></div><div class="ty-rims">${RIMS.map((r) => `<button type="button" data-ty-rim="${r.id}" aria-pressed="${sameRim(r.rim)}" title="${esc(r.note)}">${rimPicture(withRim(r.rim))}<span>${r.name}</span></button>`).join('')}</div>` +
        hint('Most rims have a raised ridge round the middle, and the tyre a channel inside that drops over it. An air rim has a trough in that ridge. Take the one that looks like yours, then set its sizes.')) +
      box('Its sizes', number('rim.diameter', tyre.rim.kind === 'flat' ? 'Diameter' : 'Diameter, over the ridge') + number('rim.width', 'Width') +
        (tyre.rim.kind === 'flat' ? '' : number('rim.ridgeWidth', tyre.rim.kind === 'edges' ? 'Width of each ridge' : undefined) + number('rim.ridgeHeight')) + (tyre.rim.kind === 'ridge' || tyre.rim.kind === 'air' ? number('rim.ridgeOff') : '') + number('rim.axle') +
        hint(tyre.rim.kind === 'flat' ? 'Measure the part the tyre sits on, without flanges.' : 'Measure over the ridge and beside it: half the difference is the height of the ridge. Shops often name a rim by a rounded size, so do not go by the name.')) +
      (tyre.rim.kind === 'air' ? box('Its trough', number('rim.airWidth') + number('rim.airDepth') + number('rim.airSlope', undefined, '°') + (tyre.mould.middle === 'core' ? number('fill', undefined, '%') : '') +
        hint('An ordinary tyre rests on the two rings of this rim and sags in between. This one gets a rib inside that fills the trough. At 100 % it stands on the floor and holds the middle up. Less leaves air under it, so the middle can give; at 0 % there is no rib. Measure the depth from the top of the rings.')) : '') +
      (tyre.mould.middle === 'core' ? box('How tight it sits', number('grip', 'Inside smaller by', '%') + check('mould.spares', 'Two spare cores, 1.5 % looser and tighter') + hint('4 % is a start, not a rule: it depends on your rubber. The spare cores let you compare.')) : ''),
    tread: () => box('Ready-made', `<div class="ty-treads">${TREADS.map((t) => `<button type="button" data-ty-tread="${t.id}" aria-pressed="${tyre.tread.pattern === t.id}" title="${esc(t.note)}">${treadPicture({ ...tyre, tread: t.tread })}<span>${t.name}</span></button>`).join('')}</div>` + `<button type="button" class="sf-btn ty-wide" data-ty-view="draw">${icon('pencil')}Draw your own</button>`) +
      (isSlick(tyre.tread) ? hint('A slick has the most grip on a smooth track. Tread is for the look, for a rally car that may slide a little, and for off-road track.') :
        box('Pattern', treadNumber('repeats', 'Blocks round the tyre', '') + treadNumber('depth', 'Depth', 'mm') + treadNumber('slope', 'Slope of the groove walls', '°') + pick('tread.mirror', 'Left and right', [['none', 'Drawn whole'], ['mirror', 'Mirrored'], ['shift', 'Shifted', 'Mirrored, and half a block further round']]) + '<p class="ty-facts" data-ty-facts></p>') +
        box('Grooves', `<div class="ty-grooves-list" data-ty-grooves>${grooveRows(tyre.tread, chosen)}</div>`)),
    rubber: () => box('What you cast it in', pick('rubber.kind', 'Kind', [['urethane', 'Urethane'], ['silicone', 'Silicone']]) + hint(tyre.rubber.kind === 'urethane' ? 'Two-part urethane rubber of about 40 Shore is what most builders use. It can be sanded round. It sticks to a bare print, so the mould needs a sealing coat and a release spray.' : 'Two-part silicone comes out of a print easily and grips well on a clean track. It picks up dust, is hard to sand, and glue hardly holds on it.')) +
      box('From the bottle', number('rubber.hardness', undefined, 'Shore A') + number('rubber.shrink', undefined, '%') + number('rubber.density', undefined, 'g') + number('rubber.ratio', undefined, 'g') + hint('Take these from the bottle or its data sheet.')) +
      box('To mix', '<table class="ty-mix" data-ty-amounts></table>' + hint('With a tenth and 2 ml extra for what stays in the cup.')),
    mould: () => box('How you make it', pick('mould.way', 'Cast in', [['print', 'The print'], ['silicone', 'Silicone']]) + hint(tyre.mould.way === 'print' ? 'You pour the rubber straight into the printed mould. Quickest.' : 'You print the tyre itself, pour mould silicone round it, and cast in that. One step more; it bends off any tread and lasts for many tyres.') +
        (tyre.mould.way === 'print' ? pick('mould.middle', 'In the middle', [['core', 'A core'], ['rim', 'Your own rim']]) + (tyre.mould.middle === 'rim' ? hint('The rubber sets on the rim and stays there: no stretch, no glue. Roughen a smooth rim first.') : '') + pick('mould.split', 'Block', [['auto', 'Choose for me'], ['one', 'One piece'], ['two', 'Two halves']]) + '<p class="ty-facts" data-ty-split></p>' : '')) +
      box('How many', number('mould.count', undefined, '')) +
      box('To finish it', number('mould.truing') + number('mould.cut') + check('mould.hub', 'A sanding hub, as big as the rim') + (tyre.mould.hub ? number('mould.hubBore') : '') + hint('The rubber stands a little above the mould. Cut it flush, then sand the tyre round on the hub in a drill.')) +
      box('Printing', number('mould.line') + number('mould.play') + number('mould.wall') + hint('A printed line is as wide as your nozzle, or a little wider. Foundry uses it to warn about tread that is too fine.')),
  };
  function drawPanel() {
    const p = $('[data-ty-panel]'), top = p.scrollTop;
    p.innerHTML = `<h3 class="bd-tab-title">${icon(TABS.find(([id]) => id === tab)![2])}${TABS.find(([id]) => id === tab)![1]}</h3><p class="bd-error" role="alert"${wrong ? '' : ' hidden'}>${esc(wrong)}</p>` + panels[tab]();
    p.scrollTop = top;
    facts();
  }
  // What follows from the settings, without drawing the fields again.
  function facts() {
    const put = (s: string, html: string) => { const el = host.querySelector(s); if (el) el.innerHTML = html; };
    const error = $('.bd-error');
    error.hidden = !wrong;
    error.textContent = wrong;
    put('[data-ty-name]', esc(name));
    put('[data-ty-size]', esc(n(tyre.diameter) + ' × ' + n(tyre.width) + ' mm on ' + n(tyre.rim.diameter)));
    put('[data-ty-pic]', tyrePicture(tyre));
    if (!wrong) put('[data-ty-section]', rimPicture(tyre, true));
    const L = made?.layout;
    if (L) {
      const mix = mixing(tyre, L), c = L.cast;
      put('[data-ty-facts]', '<b>' + Math.round(100 * L.touching) + ' %</b> touches the road · smallest block <b>' + n(L.smallest) + ' mm</b>');
      put('[data-ty-split]', L.halves ? 'Two halves' + (L.screws.at.length ? ', ' + L.screws.at.length + ' screws M3 × ' + L.screws.length + ' with nuts.' : ', held with rubber bands or a clamp.') : 'One piece: no seam over the road face.');
      put('[data-ty-amounts]', `<tr><th>Rubber</th><td>${n(mix.ml)} ml</td></tr><tr><th>Part A</th><td>${n(mix.a)} g</td></tr><tr><th>Part B</th><td>${n(mix.b)} g</td></tr>${mix.silicone ? `<tr><th>Mould silicone</th><td>${n(mix.silicone, 0)} ml</td></tr>` : ''}`);
      put('[data-ty-cast]', 'Cast <b>' + n(2 * c.outside, 2) + ' mm</b> across, <b>' + insideLine(tyre) + '</b>');
      put('[data-ty-mix]', tyre.mould.count + (tyre.mould.count === 1 ? ' tyre' : ' tyres') + ' · mix <b>' + n(mix.grams) + ' g</b>' + (mix.silicone ? ' · mould silicone <b>' + n(mix.silicone, 0) + ' ml</b>' : ''));
    }
    const warn = notes.filter((x) => x.level === 'warn').length;
    put('[data-ty-notes]', wrong ? '' : notes.length ? notes.map((x) => `<p class="${x.level}">${esc(x.text)}</p>`).join('') : `<p>${icon('check')}Nothing to look out for.</p>`);
    const pill = $('[data-ty-pill]');
    pill.classList.toggle('warn', Boolean(wrong || warn));
    pill.textContent = busy ? 'Working it out…' : wrong ? 'Check the settings' : warn ? warn + (warn === 1 ? ' thing to change' : ' things to change') : 'Ready to print';
    $<HTMLInputElement>('[name="tyreName"]').value = name;
    $<HTMLButtonElement>('[data-ty="undo"]').disabled = !history.canUndo;
    $<HTMLButtonElement>('[data-ty="redo"]').disabled = !history.canRedo;
    $<HTMLButtonElement>('[data-ty="export"]').disabled = $<HTMLButtonElement>('[data-ty="save"]').disabled = Boolean(wrong);
    for (const b of host.querySelectorAll<HTMLElement>('[data-ty-preset]')) b.setAttribute('aria-pressed', String(b.dataset.tyPreset === from && !savedId));
    for (const b of host.querySelectorAll<HTMLElement>('[data-ty-open]')) b.setAttribute('aria-pressed', String(b.dataset.tyOpen === savedId));
    for (const b of host.querySelectorAll<HTMLElement>('[data-ty-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tyTab === tab));
    for (const b of host.querySelectorAll<HTMLElement>('.ty-views [data-ty-view]')) b.setAttribute('aria-pressed', String(b.dataset.tyView === view));
  }
  // A ready-made tyre that is changed is one of your own.
  function changed() {
    if (from && name === TYRE_PRESETS.find((p) => p.id === from)?.name) name = 'My tyre';
    from = '';
  }
  const message = (text: string) => { const m = $('.bd-message'); m.hidden = !text; m.textContent = text; };

  // ---- The view ----
  const builder = createTreadEditor({
    host: $('.ty-build'), get: () => tyre, chosen: () => chosen, choose: (next) => { chosen = next; grooves(); },
    change(tread, done) {
      tyre = { ...tyre, tread };
      changed();
      builder.draw();
      if (done) { drawPanel(); void rebuild(); } else grooves();
    },
  });
  function grooves() {
    const el = host.querySelector('[data-ty-grooves]');
    if (el) el.innerHTML = grooveRows(tyre.tread, chosen);
  }
  // Every core and printed tyre where it stands, not only the first.
  const standing = (parts: MouldPart[]) => parts.flatMap((p) => [p, ...p.copies.map(([x, y], i): MouldPart => {
    const positions = p.positions.slice();
    for (let k = 0; k < positions.length; k += 3) { positions[k] += x; positions[k + 1] += y; }
    const moved = (q: number[]) => [q[0] + x, q[1] + y, q[2]];
    return { ...p, id: p.id + '#' + (i + 2), positions, bounds: p.bounds && { min: moved(p.bounds.min), max: moved(p.bounds.max) } };
  })]);
  function show(refit = false) {
    const plates = view === 'plate', building = view === 'draw';
    $('.bd-stage').classList.toggle('drawing', building);
    $('.ty-build').hidden = !building;
    $('.bd-model').hidden = plates;
    $('.bd-plates').hidden = !plates;
    $('[data-ty-tools]').hidden = plates;
    if (building) builder.draw();
    if (!made) return;
    const parts = view === 'open' ? made.open : view === 'tyre' || building ? made.worn : made.mould;
    const key = $('[data-ty-key]');
    key.hidden = plates || building || view === 'tyre' || view === 'open';
    key.innerHTML = made.mould.map((p) => `<span><i style="background:#${COLOURS[p.role].toString(16).padStart(6, '0')}"></i>${esc(p.name)}${p.quantity > 1 ? ' × ' + p.quantity : ''}</span>`).join('');
    if (plates) return drawPlates();
    viewport ??= new Viewport($('.bd-model'), () => {});
    viewport.showShadows();
    viewport.resize();
    // Another kind of mould, or another number of tyres, is shown whole again.
    const what = view === 'tyre' || view === 'open' || building ? 'worn' + (building ? '-small' : '') : view + made.mould.map((p) => p.id + p.quantity).join();
    viewport.setPaint(paint, false);
    viewport.setParts(standing(parts), refit || what !== shown);
    viewport.setApart(view === 'apart' ? 1 : 0);
    if (refit || what !== shown) viewport.fit();
    shown = what;
  }
  const paint = (p: ViewPart) => ({ face: COLOURS[p.role ?? ''] ?? 0x999999 });
  function drawPlates() {
    const bed = plate();
    $('.bd-plates').innerHTML = made!.mould.map((p) => {
      const xs = p.footprintXY.map((q) => q[0]), ys = p.footprintXY.map((q) => q[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), x = (bed.width - w) / 2 - Math.min(...xs), y = (bed.depth - h) / 2 - Math.min(...ys);
      return `<div class="bd-plate${p.fit.fits ? '' : ' big'}"><svg viewBox="0 0 ${bed.width} ${bed.depth}" aria-hidden="true"><rect class="bd-bed" width="${bed.width}" height="${bed.depth}" rx="4"/><polygon class="bd-piece" points="${p.footprintXY.map((q) => n(q[0] + x) + ',' + n(q[1] + y)).join(' ')}"/></svg><span><b>${esc(p.name)}${p.quantity > 1 ? ' × ' + p.quantity : ''}</b><small>${n(w)} × ${n(h)} × ${n(p.size.max[2] - p.size.min[2])} mm${p.fit.fits ? '' : ' · too big for the plate'}</small></span></div>`;
    }).join('');
  }

  // ---- Changes ----
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(step())); } catch { /* Storage can be off; the tyre is still on the page. */ } };
  async function rebuild({ record = true, refit = false } = {}) {
    clearTimeout(timer);
    const mine = ++serial;
    try {
      tyre = checkTyre(tyre);
    } catch (err) {
      wrong = (err as Error).message;
      busy = false;
      return facts();
    }
    busy = true;
    facts();
    message('Making the mould…');
    try {
      const next: Made = await call('tyreParts', { tyre, plate: plate() });
      if (mine !== serial) return;
      made = next;
      wrong = '';
      notes = tyreNotes(tyre, next.layout, next.mould.filter((p) => !p.fit.fits).map((p) => 'The ' + p.name.toLowerCase()));
      if (record) history.commit(step());
      keep();
    } catch (err) {
      if (mine !== serial) return;
      wrong = (err as Error).message;
    }
    busy = false;
    message('');
    show(refit);
    facts();
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => void rebuild(), 260); };
  /** Another tyre in place of this one. */
  function take(next: { tyre: TyreDesign; name: string; savedId?: string | null; from?: string }, record = true) {
    tyre = structuredClone(next.tyre);
    name = next.name;
    savedId = next.savedId ?? null;
    from = next.from ?? '';
    chosen = null;
    drawPanel();
    return rebuild({ record, refit: true });
  }
  async function listSaved() {
    try {
      const saved = await (await store()).tyres();
      $('[data-ty-mine-head]').hidden = !saved.length;
      $('[data-ty-mine]').innerHTML = saved.map((t) => `<button type="button" data-ty-open="${esc(t.id)}">${tyrePicture(t.tyre)}<span><b>${esc(t.name)}</b><small>${n(t.tyre.diameter)} × ${n(t.tyre.width)} mm on ${n(t.tyre.rim.diameter)}</small></span></button>`).join('');
      if (savedId && !saved.some((t) => t.id === savedId)) savedId = null;
    } catch {
      // Without the Library the page still works; saving says what is wrong.
    }
  }
  function drop(which: string) {
    const [kind, i] = which.split('-'), tread = structuredClone(tyre.tread);
    (kind === 'cut' ? tread.cuts : tread.rings).splice(Number(i), 1);
    tread.pattern = 'own';
    chosen = null;
    tyre = { ...tyre, tread };
    changed();
    drawPanel();
    builder.draw();
    void rebuild();
  }
  async function save() {
    await rebuild();
    if (wrong) return;
    savedId = await (await store()).saveTyre({ id: savedId ?? undefined, name: name || 'Tyre', tyre, updated: Date.now() });
    keep();
    await listSaved();
    facts();
    notice('Saved in the Library: ' + (name || 'Tyre') + '.');
  }
  async function exportKit() {
    await rebuild();
    if (wrong || !made) return;
    message('Writing the files…');
    try {
      const files: { id: string; name: string; quantity: number; size: number[]; bytes: Uint8Array }[] = await call('tyreKit', { tyre, plate: plate() }), roles = new Map(made.mould.map((p) => [p.id, p.role]));
      const listed = files.map((f, i) => ({ ...f, file: kitStlName(i, f.name + (f.quantity > 1 ? ', print ' + f.quantity : '')) }));
      const zip: Record<string, Uint8Array> = {};
      for (const f of listed) zip[f.file] = f.bytes;
      const { bytes, plates } = kit3mf(name || 'Tyre mould', listed.flatMap((f) => Array.from({ length: f.quantity }, () => ({ name: f.name, mesh: stlMesh(f.bytes), colour: { name: f.name, face: COLOURS[roles.get(f.id) ?? 'tray'] } }))) as Parameters<typeof kit3mf>[1], plate(), savedPlateColours());
      const file = fileSafe(name || 'Tyre');
      zip[file + '.3mf'] = bytes;
      zip['README.txt'] = strToU8(tyreReadme(name || 'Tyre', tyre, made.layout, listed, notes) + '\n' + file + '.3mf has every part as often as you need it, laid out on ' + plates + (plates === 1 ? ' plate' : ' plates') + ' of ' + plate().width + ' × ' + plate().depth + ' mm.\n');
      download(file + ' mould.zip', zipSync(zip, { level: 6 }), 'application/zip');
      notice('Mould downloaded: ' + files.length + ' STL files, the same as one 3MF, and the steps in README.txt. Nobody has cast this one yet: make one tyre before a set.');
    } finally {
      message('');
    }
  }

  host.addEventListener('submit', (e) => e.preventDefault());
  host.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement, key = el.name;
    if (key === 'tyreName') { name = el.value; $('[data-ty-name]').textContent = name; keep(); return; }
    if (!key || el.type === 'checkbox') return;
    const value = el.valueAsNumber;
    if (!Number.isFinite(value)) return;
    const groove = /^(ring|cut)-(\d+)-(at|width)$/.exec(key);
    if (groove) {
      const tread: Tread = structuredClone(tyre.tread), i = Number(groove[2]);
      if (groove[1] === 'cut') tread.cuts[i].width = value;
      else if (groove[3] === 'at') tread.rings[i].at = value / 100;
      else tread.rings[i].width = value;
      tread.pattern = 'own';
      tyre = { ...tyre, tread };
      if (view === 'draw') builder.draw();
    } else {
      tyre = structuredClone(tyre);
      write(tyre, key, value);
      for (const b of host.querySelectorAll<HTMLElement>('[data-ty-rim]')) b.setAttribute('aria-pressed', String(sameRim(RIMS.find((r) => r.id === b.dataset.tyRim)!.rim)));
    }
    changed();
    soon();
  });
  host.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.name === 'tyreName') { name = el.value.trim() || 'Tyre'; history.commit(step()); keep(); return facts(); }
    if (el.type !== 'checkbox') return;
    tyre = structuredClone(tyre);
    write(tyre, el.name, el.checked);
    changed();
    drawPanel();
    void rebuild();
  });
  host.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b || !host.contains(b)) return;
    const d = b.dataset;
    try {
      if (d.tyTab) {
        tab = d.tyTab as Tab;
        drawPanel();
        $('[data-ty-panel]').scrollTop = 0;
        // Each section shows what it is about.
        const next: View = tab === 'mould' ? (view === 'tyre' || view === 'open' || view === 'draw' ? 'apart' : view) : tab === 'rim' ? 'open' : tab === 'tread' && view === 'draw' ? view : 'tyre';
        if (next !== view) { view = next; show(); }
        facts();
      }
      else if (d.tyView) { view = d.tyView as View; if (view === 'draw' && tab !== 'tread') { tab = 'tread'; drawPanel(); } show(); facts(); }
      else if (d.tyPreset) { const p = TYRE_PRESETS.find((q) => q.id === d.tyPreset)!; await take({ tyre: p.tyre, name: p.name, from: p.id }); }
      else if (d.tyOpen) await page.open(d.tyOpen);
      else if (d.tyRim) { tyre = structuredClone(tyre); Object.assign(tyre.rim, RIMS.find((r) => r.id === d.tyRim)!.rim); changed(); drawPanel(); await rebuild(); }
      else if (d.tyTread) { tyre = { ...tyre, tread: structuredClone(TREADS.find((t) => t.id === d.tyTread)!.tread) }; chosen = null; changed(); drawPanel(); if (view === 'draw') builder.draw(); await rebuild(); }
      else if (d.tySet) {
        tyre = structuredClone(tyre);
        if (d.tySet === 'rubber.kind') tyre.rubber = { ...RUBBERS[d.value as 'urethane'] };
        else write(tyre, d.tySet, d.value);
        // Your own rim stands in a printed mould only.
        if (d.tySet === 'mould.way' && d.value === 'silicone') tyre.mould.middle = 'core';
        changed();
        drawPanel();
        if (view === 'draw') builder.draw();
        await rebuild();
      }
      else if (d.tyGroove) { const [kind, i] = d.tyGroove.split('-'); chosen = { kind: kind as 'ring' | 'cut', i: Number(i) }; grooves(); if (view !== 'draw') { view = 'draw'; show(); facts(); } builder.draw(); }
      else if (d.tyRemove) drop(d.tyRemove);
      else if (d.ty === 'undo' || d.ty === 'redo') await stepTo(d.ty);
      else if (d.ty === 'fit') viewport?.fit();
      else if (d.ty === 'save') await save();
      else if (d.ty === 'export') await exportKit();
    } catch (err) {
      notice((err as Error).message);
    }
  });
  async function stepTo(way: 'undo' | 'redo') {
    const to = history[way]();
    await take(to, false);
    if (view === 'draw') builder.draw();
  }
  addEventListener('keydown', (e) => {
    if (host.hidden || !(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    void stepTo(key === 'y' || e.shiftKey ? 'redo' : 'undo');
  }, true);
  new ResizeObserver(() => { if (!host.hidden) viewport?.resize(); }).observe($('.bd-model'));

  $('[data-ty-presets]').innerHTML = TYRE_PRESETS.map((p) => `<button type="button" data-ty-preset="${p.id}">${tyrePicture(p.tyre)}<span><b>${esc(p.name)}</b><small>${esc(p.note)}</small></span></button>`).join('');
  drawPanel();
  const page = {
    async show() {
      await listSaved();
      if (made) { show(); facts(); } else await rebuild({ record: false, refit: true });
    },
    async open(id: string) {
      const saved = await (await store()).tyre(id);
      await listSaved();
      await take({ tyre: saved.tyre, name: saved.name, savedId: saved.id });
    },
  };
  return page;
}
