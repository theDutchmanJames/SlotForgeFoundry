// Placing obstacles one by one, in the Off-road section of Track Set: a drawing
// of the piece to click on, the list of what stands on it, and the window with
// all models. The list itself is one text field of the piece form.
import { esc, icon, more } from './ui.ts';
import { layStage, STAGES, surpriseStage, INSERT_DEFAULTS, INSERT_LIMITS, INSERT_MODELS, INSERT_WHEELS, insertsGround, MAX_INSERTS, placeInserts, readInserts, roomFor, writeInserts, type Insert } from './geometry/offroad-inserts.ts';
import { insertModel, type InsertModel } from './geometry/offroad-models.ts';
import { offroadColour, offroadTop, type OffroadSite } from './geometry/offroad-surface.ts';
import { offroadSite, type OffroadRoad } from './geometry/offroad-site.ts';
import { offroadSettings } from './geometry/offroad.ts';

type Values = Record<string, unknown>;
type Piece = OffroadRoad & Values;
const ROAD = [0.3, 0.32, 0.36], SLOT = [0.13, 0.14, 0.16];
const listOf = (text: unknown): Insert[] => { try { return readInserts(text); } catch { return []; } };

// ---- pictures of the models ----
const WIDE = 120, HIGH = 90, pictures = new Map<string, string>(), waiting: string[] = [];
let drawing = false;
/** A model from above, lit from the top left. */
export function modelPixels(model: InsertModel, out: Uint8ClampedArray, wide = WIDE, high = HIGH) {
  const long = Math.max(30, model.long * 1.35), step = Math.max(long / wide, 44 / high), shape = model.shape({ high: 6, size: 1, room: [-19, 19], seed: 5, rough: 0.8 }), p = { offroadKind: 'mix', offroadType: 'mix' };
  const at = (i: number, j: number) => shape.up((i - wide / 2) * step, (high / 2 - j) * step);
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
    const [z, stuff] = at(i, j), on = z >= 0, dx = on ? Math.max(z, 0) - Math.max(at(i - 1, j)[0], 0) : 0, dy = on ? Math.max(z, 0) - Math.max(at(i, j - 1)[0], 0) : 0;
    const light = Math.min(1.5, Math.max(0.35, 0.95 + (dx * 0.32 + dy * 0.24) / step)), c = on ? offroadColour(p, stuff, light) : [0, 0, 0], k = (j * wide + i) * 4;
    out[k] = c[0] * 255; out[k + 1] = c[1] * 255; out[k + 2] = c[2] * 255; out[k + 3] = on ? 255 : 0;
  }
}
async function drawWaiting() {
  if (drawing) return;
  drawing = true;
  const canvas = document.createElement('canvas'), paint = canvas.getContext('2d')!;
  [canvas.width, canvas.height] = [WIDE, HIGH];
  for (let id = waiting.shift(); id; id = waiting.shift()) {
    const image = paint.createImageData(WIDE, HIGH);
    modelPixels(insertModel(id)!, image.data);
    paint.putImageData(image, 0, 0);
    pictures.set(id, canvas.toDataURL());
    for (const place of document.querySelectorAll('i[data-insert-art="' + id + '"]')) place.outerHTML = art(id);
    await new Promise((done) => setTimeout(done));
  }
  drawing = false;
}
const art = (id: string) => {
  const known = pictures.get(id);
  if (known) return '<img class="insert-art" alt="" src="' + known + '">';
  if (!waiting.includes(id)) { waiting.push(id); setTimeout(drawWaiting); }
  return '<i class="insert-art" data-insert-art="' + id + '" aria-hidden="true"></i>';
};

// ---- the drawing of the piece, stretched out straight ----
const PLAN = 292;
let chosen = 0, drawnFor = '', drawnUrl = '', piece: Piece | null = null;
/** How many mm one pixel is, and how high the drawing gets. */
const scaleOf = (site: OffroadSite) => { const mm = Math.max(site.length / PLAN, (site.half * 2) / 210); return { mm, wide: Math.round(site.length / mm), high: Math.round((site.half * 2) / mm) }; };
function drawPlan(p: Piece, site: OffroadSite) {
  const key = JSON.stringify([p.offroadInserts, p.offroadHeight, p.offroadTrack, p.offroadFree, p.offroadRough, p.offroadBend, p.length, p.width, p.lanes, p.laneSpacing, p.radius, p.angle, p.kind, p.laneAdjustment, p.slotWidth, p.braidWidth]);
  if (key === drawnFor) return drawnUrl;
  const { mm, wide, high } = scaleOf(site), ground = insertsGround(p, site, offroadTop(p, site)), canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [wide, high];
  const paint = canvas.getContext('2d')!, image = paint.createImageData(wide, high), z = new Float32Array(wide + 1), above = new Float32Array(wide + 1);
  for (let j = 0; j < high; j++) {
    const v = site.half - (j + 0.5) * mm;
    let left = 0;
    for (let i = 0; i < wide; i++) {
      const s = (i + 0.5) * mm - site.length / 2, [h, stuff] = ground(s, v), slot = site.lanes(s).some((lane) => Math.abs(v - lane) < Math.max(1.5, mm));
      const light = Math.min(1.5, Math.max(0.4, 0.95 + ((h - left) * 0.3 + (h - above[i]) * 0.22) / mm)), c = h > 0 ? offroadColour(p, stuff, light) : slot ? SLOT : ROAD, k = (j * wide + i) * 4;
      image.data[k] = c[0] * 255; image.data[k + 1] = c[1] * 255; image.data[k + 2] = c[2] * 255; image.data[k + 3] = 255;
      left = h; z[i] = h;
    }
    above.set(z);
  }
  paint.putImageData(image, 0, 0);
  drawnFor = key;
  return (drawnUrl = canvas.toDataURL());
}
function planHtml(p: Piece, list: readonly Insert[]) {
  const site = offroadSite(p), { mm, wide, high } = scaleOf(site), things = placeInserts(p, site, offroadTop(p, site));
  const boxes = things.map((q) => {
    const reach = Math.min(q.r, (q.model.long * list[q.entry].size) / 200 + 1), x = (q.s - reach + site.length / 2) / mm, y0 = (site.half - Math.min(q.to, q.v + q.r)) / mm, y1 = (site.half - Math.max(q.from, q.v - q.r)) / mm;
    return '<rect data-insert-pick="' + q.entry + '" x="' + x.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + ((2 * reach) / mm).toFixed(1) + '" height="' + (y1 - y0).toFixed(1) + '" rx="3"' + (q.entry === chosen ? ' class="on"' : '') + '/>';
  }).join('');
  return '<svg viewBox="0 0 ' + wide + ' ' + high + '" data-insert-plan role="img" aria-label="The piece from above with its obstacles">' +
    '<image href="' + drawPlan(p, site) + '" width="' + wide + '" height="' + high + '"/>' + boxes + '</svg><div class="slider-ends"><span>end A</span><span>end B</span></div>';
}

// ---- the list, and the settings of one ----
const number = (key: keyof typeof INSERT_LIMITS, label: string, value: number, unit: string, step = 1, low: number = INSERT_LIMITS[key][0], high: number = INSERT_LIMITS[key][1]) =>
  '<label class="field"><span>' + label + '</span><span class="input-wrap"><input type="number" data-insert-key="' + key + '" value="' + value + '" min="' + low + '" max="' + high + '" step="' + step + '"><small>' + unit + '</small></span></label>';
const range = (key: string, label: string, value: number, low: number, high: number, ends: [string, string], step = 1) =>
  '<input type="range" class="field-slider" data-insert-key="' + key + '" aria-label="' + label + '" min="' + low + '" max="' + high + '" step="' + step + '" value="' + value + '"><div class="slider-ends"><span>' + ends[0] + '</span><span>' + ends[1] + '</span></div>';
function settingsHtml(q: Insert, p: Piece) {
  const site = offroadSite(p), half = Math.max(1, Math.floor(roomFor(q, site.length))), lanes = site.lanes(0).length;
  return '<div class="insert-settings">' +
    number('at', 'Place from the middle', q.at, 'mm', 1, -half, half) + range('at', 'Place along the piece', q.at, -half, half, ['end A', 'end B']) +
    number('count', 'How many in a row', q.count, '') + (q.count > 1 ? number('pitch', 'From one to the next', q.pitch, 'mm') + '<label class="check"><input type="checkbox" data-insert-key="lead"' + (q.lead ? ' checked' : '') + '>First and last lower</label>' : '') +
    number('high', 'Height', q.high, '%', 5) + range('high', 'Height', q.high, 10, 200, ['low', 'high'], 5) + number('size', 'Size', q.size, '%', 5) + range('size', 'Size', q.size, 40, 250, ['small', 'large'], 5) +
    number('turn', 'Turned', q.turn, '°', 5) +
    '<label class="field"><span>Under</span><select data-insert-key="wheels">' + INSERT_WHEELS.filter(([id]) => id !== 'turns' || q.count > 1).map(([id, name]) => '<option value="' + id + '"' + (id === q.wheels ? ' selected' : '') + '>' + name + '</option>').join('') + '</select></label>' +
    (lanes > 1 ? '<label class="field"><span>Lanes</span><select data-insert-key="lanes"><option value="all">All lanes</option>' + Array.from({ length: lanes }, (_, i) => '<option value="' + (i + 1) + '"' + (q.lanes === String(i + 1) ? ' selected' : '') + '>Lane ' + (i + 1) + '</option>').join('') + '</select></label>' : '') +
    '<div class="insert-acts"><button type="button" class="secondary" data-insert-act="seed">Another shape</button><button type="button" class="secondary" data-insert-act="copy">Copy</button><button type="button" class="secondary" data-insert-act="remove">Remove</button></div></div>';
}
/** The whole editor. The text field stays in the form and says what changed. */
export const mixControls = (text: string) =>
  '<label class="field picked insert-field"><span>Obstacles</span><input type="text" name="offroadInserts" tabindex="-1" value="' + esc(text) + '"></label><div data-insert-page></div>';
const NOTE = 'Click the road to put another one there, or drag one along.';
export function showMix(form: HTMLFormElement, params: Values) {
  const page = form.querySelector<HTMLElement>('[data-insert-page]');
  if (!page) return;
  if (params.offroadKind !== 'mix') { piece = null; return; }
  piece = params as Piece;
  const list = listOf(params.offroadInserts);
  chosen = Math.min(chosen, Math.max(0, list.length - 1));
  const rows = list.map((q, i) => { const m = insertModel(q.model)!; const fits = new Set(placeInserts(piece!, offroadSite(piece!), 4).filter((x) => x.entry === i).map((x) => x.nth)).size; return '<button type="button" class="insert-row" data-insert-pick="' + i + '" aria-pressed="' + (i === chosen) + '">' + art(q.model) + '<span><b>' + esc(m.name) + '</b><small>' + (fits < q.count ? (fits ? 'Only ' + fits + ' of ' + q.count + ' fit' : 'Too long for this piece') : (q.count > 1 ? q.count + ' in a row' : 'One') + ' · ' + Math.round(q.at) + ' mm') + '</small></span></button>' + (i === chosen ? settingsHtml(q, piece!) : ''); }).join('');
  const html = (list.length ? planHtml(piece, list) + '<p class="hint">' + NOTE + '</p>' : '<p class="hint">Nothing on this piece yet.</p>') + '<div class="insert-list">' + rows + '</div>' +
    '<button type="button" class="secondary full" data-insert-act="add"' + (list.length >= MAX_INSERTS ? ' disabled' : '') + '>' + icon('add') + '<span>Add an obstacle</span></button>';
  const whole = html + more('Ready-made stages', '<div class="insert-stages">' + STAGES.map((x) => '<button type="button" class="secondary" data-insert-stage="' + x.id + '">' + esc(x.name) + '</button>').join('') + '</div><button type="button" class="secondary full" data-insert-stage="surprise">Surprise me</button><p class="hint">These take the place of what is on this piece now. Undo brings it back.</p>', '', !list.length || page.querySelector<HTMLDetailsElement>('details.more')?.open);
  if (page.dataset.drawn === whole) return;
  // What has the cursor keeps it.
  const now = document.activeElement as HTMLElement | null, key = now && page.contains(now) ? (now.dataset.insertKey ? '[data-insert-key="' + now.dataset.insertKey + '"][type="' + (now as HTMLInputElement).type + '"]' : now.dataset.insertAct ? '[data-insert-act="' + now.dataset.insertAct + '"]' : now.dataset.insertPick ? 'button[data-insert-pick="' + chosen + '"]' : '') : '';
  page.innerHTML = page.dataset.drawn = whole;
  if (key) page.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
}

// ---- the window with all models ----
let put: ((model: string) => void) | null = null;
function browse(then: (model: string) => void) {
  put = then;
  let box = document.querySelector<HTMLDialogElement>('#insert-window');
  if (!box) {
    box = document.createElement('dialog');
    box.id = 'insert-window';
    box.setAttribute('aria-labelledby', 'insert-window-title');
    box.addEventListener('click', (e) => {
      const el = e.target as Element, b = el.closest<HTMLElement>('[data-insert-model]');
      if (b) { put?.(b.dataset.insertModel!); box!.close(); } else if (el === box || el.closest('[data-insert-close]')) box!.close();
    });
    box.addEventListener('input', (e) => fill((e.target as HTMLInputElement).value));
    document.body.append(box);
  }
  const window = box, fill = (find: string) => {
    const words = find.trim().toLowerCase(), groups = [...new Set(INSERT_MODELS.map((m) => m.group))];
    const html = groups.map((group) => { const some = INSERT_MODELS.filter((m) => m.group === group && (m.name + ' ' + group).toLowerCase().includes(words)); return some.length ? '<h3>' + esc(group) + '</h3><div class="insert-grid">' + some.map((m) => '<button type="button" data-insert-model="' + m.id + '">' + art(m.id) + '<span>' + esc(m.name) + '</span></button>').join('') + '</div>' : ''; }).join('');
    window.querySelector('[data-insert-all]')!.innerHTML = html || '<p class="hint">Nothing by that name.</p>';
  };
  box.innerHTML = '<header><h2 id="insert-window-title">Browse obstacles</h2><input type="search" placeholder="Find an obstacle" aria-label="Find an obstacle"><button type="button" data-insert-close aria-label="Close">' + icon('close') + '</button></header><div data-insert-all></div>';
  fill('');
  box.showModal();
}

/** Clicks, dragging and typing in the editor. `tell` says that the text field has a new value. */
export function listenMix(panel: HTMLElement, tell: (el: HTMLInputElement) => void) {
  const fieldOf = (el: Element) => el.closest('form')?.elements.namedItem('offroadInserts') as HTMLInputElement | null;
  const change = (el: Element, edit: (list: Insert[]) => void) => {
    const field = fieldOf(el);
    if (!field) return;
    const list = listOf(field.value);
    edit(list);
    // Nothing gets pushed off the piece.
    const now = list[chosen], room = now && piece ? Math.floor(roomFor(now, offroadSite(piece).length)) : -1;
    if (now && room >= 0) now.at = Math.max(-room, Math.min(room, now.at));
    const text = writeInserts(list);
    if (text === field.value) return;
    field.value = text;
    tell(field);
  };
  const placeOf = (svg: Element, clientX: number) => { const box = svg.getBoundingClientRect(), L = offroadSite(piece!).length; return Math.round(((clientX - box.left) / box.width - 0.5) * L); };
  const kept = (at: number) => { const half = Math.floor(offroadSite(piece!).length / 2); return Math.max(-half, Math.min(half, at)); };
  let drag: { svg: Element; from: number; at: number; moved: boolean } | null = null;
  panel.addEventListener('pointerdown', (e) => {
    const svg = (e.target as Element).closest('[data-insert-plan]'), on = (e.target as Element).closest<SVGElement>('rect[data-insert-pick]');
    if (!svg || !on || !piece || e.button) return;
    chosen = Number(on.dataset.insertPick);
    drag = { svg, from: placeOf(svg, e.clientX), at: listOf(piece.offroadInserts)[chosen].at, moved: false };
    svg.setPointerCapture(e.pointerId);
  });
  panel.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const by = placeOf(drag.svg, e.clientX) - drag.from;
    if (Math.abs(by) > 1) drag.moved = true;
    const { mm } = scaleOf(offroadSite(piece!));
    for (const box of drag.svg.querySelectorAll<SVGElement>('rect[data-insert-pick="' + chosen + '"]')) box.setAttribute('transform', 'translate(' + (by / mm).toFixed(1) + ' 0)');
  });
  panel.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const { svg, from, at, moved } = drag, to = kept(at + placeOf(svg, e.clientX) - from);
    drag = null;
    if (moved) change(svg, (list) => { list[chosen].at = to; });
    else showMix(svg.closest('form')!, piece!);
  });
  panel.addEventListener('pointercancel', () => { drag = null; });
  panel.addEventListener('click', (e) => {
    const el = e.target as Element;
    if (!piece || !el.closest('[data-insert-page]')) return;
    const row = el.closest<HTMLElement>('button[data-insert-pick]'), act = el.closest<HTMLElement>('[data-insert-act]')?.dataset.insertAct, svg = el.closest('[data-insert-plan]');
    const stage = el.closest<HTMLElement>('[data-insert-stage]')?.dataset.insertStage;
    if (stage) change(el, (list) => {
      const length = offroadSite(piece!).length, ready = STAGES.find((x) => x.id === stage);
      list.splice(0, list.length, ...(ready ? layStage(ready.parts, length, 1 + Math.floor(Math.random() * 9000)) : surpriseStage(length, Math.random)));
      chosen = 0;
    });
    else if (row) { chosen = Number(row.dataset.insertPick); showMix(el.closest('form')!, piece); }
    else if (act === 'add') {
      const form = el.closest('form')!;
      browse((model) => change(form.querySelector('[data-insert-page]') ?? form, (list) => {
        // The first free place, from end A on.
        const half = offroadSite(piece!).length / 2, need = insertModel(model)!.long, taken = list.map((q) => [q.at, ((q.count - 1) * q.pitch + insertModel(q.model)!.long) / 2]);
        let at = 0;
        for (let s = -half + need; s < half - need; s += 5) if (taken.every(([m, r]) => Math.abs(m - s) > r + need / 2 + 3)) { at = Math.round(s); break; }
        list.push({ ...INSERT_DEFAULTS, model, at, seed: list.length + 1 });
        chosen = list.length - 1;
      }));
    } else if (act) change(el, (list) => {
      const q = list[chosen];
      if (!q) return;
      if (act === 'seed') q.seed = (q.seed % 9999) + 1;
      else if (act === 'remove') { list.splice(chosen, 1); chosen = Math.max(0, chosen - 1); }
      else if (act === 'copy' && list.length < MAX_INSERTS) { list.push({ ...q, at: kept(q.at + (q.count - 1) * q.pitch + insertModel(q.model)!.long + 5), seed: (q.seed % 9999) + 1 }); chosen = list.length - 1; }
    });
    else if (svg && !el.closest('rect')) change(el, (list) => {
      const q = list[chosen];
      if (!q || list.length >= MAX_INSERTS) return;
      list.push({ ...q, at: kept(placeOf(svg, (e as MouseEvent).clientX)), count: 1, seed: (q.seed % 9999) + 1 });
      chosen = list.length - 1;
    });
  });
  panel.addEventListener('change', (e) => {
    // The form is asked first: the field itself is drawn anew when the list changes.
    const el = e.target as HTMLInputElement, key = el.dataset.insertKey as keyof Insert | undefined, form = el.form;
    if (!key || !form) return;
    change(el, (list) => {
      const q = list[chosen] as unknown as Values | undefined;
      if (!q) return;
      if (key === 'lead') q.lead = el.checked;
      else if (key === 'wheels' || key === 'lanes') q[key] = el.value;
      else if (Number.isFinite(el.valueAsNumber)) {
        const [low, high] = INSERT_LIMITS[key as keyof typeof INSERT_LIMITS], v = Math.min(high, Math.max(low, el.valueAsNumber));
        q[key] = key === 'count' || key === 'seed' ? Math.round(v) : v;
      }
    });
    if (piece) showMix(form, { ...piece, offroadInserts: (form.elements.namedItem('offroadInserts') as HTMLInputElement).value });
  });
  // A slider moves its number along.
  panel.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.type === 'range' && el.dataset.insertKey) { const twin = el.closest('.insert-settings')?.querySelector<HTMLInputElement>('input[type="number"][data-insert-key="' + el.dataset.insertKey + '"]'); if (twin) twin.value = el.value; }
  });
}
export const mixSummary = (o: Values) => { const list = listOf(offroadSettings(o).offroadInserts); return list.reduce((n, q) => n + q.count, 0); };
