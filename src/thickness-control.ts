// The Wall thickness view: every shown part coloured by how thick its wall is, triangle by triangle, against the
// thinnest wall the maker's printer prints (red thinner, amber up to half as thick again, green thicker). It is
// measured once per part by the native engine (native/src/thickness.cc); a new thinnest wall only recolours.
// Its styles are the section view's (section-view.css, imported by section-control.ts).
import { icon } from './ui.ts';

interface ThicknessPart {
  id: string;
  positions: Float32Array;
  indices: Uint32Array | Uint16Array;
}
/** The viewport the view is mounted on. */
interface ThicknessHost {
  sourceParts?: ThicknessPart[];
  hidden?: Set<string>;
  showThickness(id: string, positions: Float32Array, indices: Uint32Array | Uint16Array, values: Float32Array | null, thin: number): void;
  clearThickness(): void;
  onPartsChanged?: ((next: ThicknessPart[]) => void) | null;
  onVisibilityChanged?: ((next: Set<string>) => void) | null;
}
// any: the geometry engine's reply.
type EngineCall = (type: string, payload: unknown) => Promise<any>;
export interface ThicknessControl {
  close(): void;
}

const STORE = 'foundry.thinnestWall';
/** The thinnest wall to print, mm: two lines of a 0.4 mm nozzle unless the maker set another. */
export function savedThinnest() {
  const n = Number(globalThis.localStorage?.getItem(STORE));
  return n > 0 && n <= 20 ? n : 0.8;
}

/** Keeps the thinnest wall to print for next time, for the Wall thickness view and the print check. */
export function saveThinnest(n: number) {
  if (n > 0 && n <= 20) globalThis.localStorage?.setItem(STORE, String(n));
}

/** The thinnest wall, and the share of the surface thinner than thin, over the parts measured. */
export function thicknessSummary(parts: { positions: Float32Array; indices: Uint32Array | Uint16Array; values: Float32Array }[], thin: number) {
  let least = Infinity,
    area = 0,
    under = 0;
  for (const { positions: p, indices: t, values } of parts)
    for (let f = 0; f < values.length; f++) {
      const [a, b, c] = [t[f * 3] * 3, t[f * 3 + 1] * 3, t[f * 3 + 2] * 3];
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const w = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const s = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
      area += s;
      if (values[f] < thin) under += s;
      least = Math.min(least, values[f]);
    }
  return { least, share: area ? under / area : 0 };
}

export function mountThicknessView(view: ThicknessHost, call: EngineCall, toolbar: HTMLElement, container: HTMLElement, onOpen?: () => void): ThicknessControl {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'icon-button thickness-toggle';
  toggle.title = 'Wall thickness: colour the parts by how thick their walls are';
  toggle.setAttribute('aria-label', 'Wall thickness');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.innerHTML = icon('thickness') + '<span class="view-word">Thin walls</span>';
  toolbar.append(toggle);
  const panel = document.createElement('div');
  panel.className = 'thickness-controls';
  panel.hidden = true;
  panel.innerHTML =
    '<strong>Wall thickness</strong><button type="button" data-close aria-label="Close wall thickness">×</button>' +
    '<label class="thickness-thin">Thinnest wall to print <input aria-label="Thinnest wall to print in millimetres" type="number" min="0.05" max="20" step="0.05"> mm</label>' +
    '<p class="thickness-key"><span data-key="thin"></span><span data-key="near"></span><span data-key="thick"></span></p>' +
    '<output aria-live="polite"></output>';
  container.append(panel);
  const input = panel.querySelector<HTMLInputElement>('[type=number]')!,
    status = panel.querySelector('output')!;
  let thin = savedThinnest();
  input.value = String(thin);
  let active = false,
    request = 0;
  let parts = view.sourceParts ?? [];
  // Measured once per part shown: the same arrays answer from here.
  const measured = new WeakMap<Float32Array, Float32Array>();
  const fmt = (mm: number) => Number(mm.toFixed(2)) + ' mm';
  function key() {
    const [a, b, c] = panel.querySelectorAll<HTMLElement>('[data-key]');
    a.textContent = 'Under ' + fmt(thin);
    b.textContent = 'Under ' + fmt(thin * 1.5);
    c.textContent = 'Thicker';
  }
  function paint() {
    const shown: { positions: Float32Array; indices: Uint32Array | Uint16Array; values: Float32Array }[] = [];
    for (const p of parts) {
      const values = measured.get(p.positions);
      if (!values) continue;
      view.showThickness(p.id, p.positions, p.indices, values, thin);
      if (!view.hidden?.has(p.id)) shown.push({ ...p, values });
    }
    if (!shown.length) return;
    const { least, share } = thicknessSummary(shown, thin);
    panel.dataset.state = share > 0 ? 'thin' : 'ready';
    status.textContent = !Number.isFinite(least)
      ? 'No wall found: the surface is open. Check & repair it first.'
      : share > 0
        ? 'Thinnest ' + fmt(least) + ' · ' + (share < 0.001 ? 'under 0.1' : Number((share * 100).toFixed(1))) + ' % of the surface is too thin to print'
        : 'Thinnest ' + fmt(least) + ' · every wall prints';
  }
  async function measure() {
    const task = ++request;
    const todo = parts.filter((p) => !measured.has(p.positions) && !view.hidden?.has(p.id));
    if (todo.length) {
      panel.dataset.state = 'updating';
      status.textContent = 'Measuring…';
    }
    try {
      for (const p of todo) {
        const values: Float32Array = await call('wallThickness', { positions: p.positions, indices: p.indices instanceof Uint32Array ? p.indices : Uint32Array.from(p.indices) });
        if (!active || task !== request) return;
        measured.set(p.positions, values);
      }
      if (!parts.length) status.textContent = 'Show a part to measure it';
      paint();
    } catch (error) {
      if (!active || task !== request) return;
      view.clearThickness();
      panel.dataset.state = 'error';
      status.textContent = (error as Error).message;
    }
  }
  function close() {
    if (!active) return;
    active = false;
    request++;
    panel.hidden = true;
    toggle.setAttribute('aria-pressed', 'false');
    view.clearThickness();
  }
  toggle.onclick = () => {
    if (active) return close();
    onOpen?.();
    active = true;
    parts = view.sourceParts ?? [];
    key();
    panel.hidden = false;
    toggle.setAttribute('aria-pressed', 'true');
    void measure();
  };
  panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => {
    close();
    toggle.focus();
  };
  input.oninput = () => {
    const n = input.valueAsNumber;
    if (!(n > 0) || !input.validity.valid) return;
    thin = n;
    saveThinnest(n);
    key();
    paint();
  };
  // The section view listens too: both are told.
  const partsBefore = view.onPartsChanged,
    visibilityBefore = view.onVisibilityChanged;
  view.onPartsChanged = (next) => {
    partsBefore?.(next);
    parts = next;
    if (active) void measure();
  };
  view.onVisibilityChanged = (next) => {
    visibilityBefore?.(next);
    if (active) void measure();
  };
  return { close };
}
