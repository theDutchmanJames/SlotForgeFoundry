// The window that turns a layered drawing (drawings/art.ts) into a solid in STL Edit: every item of every
// layer gets a role (base plate, raised, cut in, or left out) and a height, on a live plan of the drawing.
import { esc } from './ui.ts';
import { byRows, itemSets, ringsBox, suggestRoles, type Art, type ArtItem, type Fill } from './drawings/art.ts';
import { artTextLoops } from './art-text.ts';
import { ART_LIMITS, type ArtPiece, type ArtSolidInput } from './geometry/art-solid.ts';
import type { Ring } from './types.ts';

const loopsOf = (sets: Fill[] | undefined) => (sets ?? []).flatMap((f) => f.loops);

export type ItemRole = 'base' | 'raised' | 'cut' | 'off';
export interface ArtImportOptions {
  showDialog(title: string, body: string): void;
  closeDialog(): void;
  /** The drawing as read, and the file's name. */
  art: Art;
  name: string;
  /** Builds the solid in the geometry worker: one STL per part. */
  build(input: ArtSolidInput): Promise<{ name: string; bytes: Uint8Array }[]>;
  /** A design is open in STL Edit: the parts can be added to it instead of starting a new one. */
  openDesign?: boolean;
  /** Takes the parts into STL Edit: a new design, or added to the open one. */
  done(parts: { name: string; bytes: Uint8Array }[], name: string, addToOpen: boolean): Promise<unknown>;
  onError(error: unknown): void;
}

const ROLE_NAMES: Record<ItemRole, string> = { base: 'Base plate', raised: 'Raised', cut: 'Cut in', off: 'Leave out' };
const ROLE_FILL: Record<ItemRole, string> = { base: 'color-mix(in srgb, var(--ink) 38%, var(--panel))', raised: 'var(--d-focus, #e8a33d)', cut: 'var(--panel, #1e2228)', off: 'none' };

/** Each item's fill sets in mm: its shapes, and its text drawn in its font. */
export function itemShapes(art: Art) {
  const notes: string[] = [];
  const missing = new Map<string, number>(); // font name: texts drawn in Foundry's own instead
  const empty: string[] = [];
  const fonts = new Map<string, string>();
  const shapes = new Map<string, Fill[]>();
  for (const it of art.items) {
    let textLoops: Ring[] = [];
    if (it.text) {
      const t = artTextLoops(it.text);
      textLoops = t.loops;
      fonts.set(it.id, t.family);
      if (t.substituted) missing.set(it.text.font, (missing.get(it.text.font) ?? 0) + 1);
      if (!t.loops.length && it.text.text.trim()) empty.push(it.label);
    }
    shapes.set(it.id, itemSets(it, textLoops));
  }
  for (const [font, n] of missing)
    notes.push('The font ' + font + ' is not installed on this computer: ' + (n === 1 ? 'its text is' : 'its ' + n + ' texts are') + ' drawn in Foundry’s own font. Install the font, or turn the text into outlines in your drawing program, for the exact letters.');
  if (empty.length) notes.push('No letters could be drawn for ' + empty.join(', ') + ': the font has none for them. They are left out.');
  return { shapes, fonts, notes };
}

export function showArtImport({ showDialog, closeDialog, art, name, build, openDesign, done, onError }: ArtImportOptions) {
  const { shapes, fonts, notes } = itemShapes(art);
  const boxes = new Map(art.items.map((it) => [it.id, ringsBox(loopsOf(shapes.get(it.id)))]));
  const guess = suggestRoles(art.items, boxes);
  const first = new Map<string, ItemRole>(art.items.map((it) => [it.id, (shapes.get(it.id)?.length ? guess.get(it.id) : 'off') ?? 'raised']));
  const roles = new Map(first);
  // The pieces a sheet holds (each base plate with what stands on it), to take one on its own.
  const pieces = byRows(
    art.items.filter((it) => first.get(it.id) === 'base' && boxes.get(it.id)),
    (it) => boxes.get(it.id)!,
  );
  const inPiece = (piece: ArtItem, it: ArtItem) => {
    const p = boxes.get(piece.id)!,
      b = boxes.get(it.id);
    const tol = Math.max(p[2] - p[0], p[3] - p[1]) * 1e-4;
    return it === piece || (!!b && p[0] <= b[0] + tol && p[1] <= b[1] + tol && p[2] >= b[2] - tol && p[3] >= b[3] - tol);
  };
  function take(id: string) {
    const piece = pieces.find((p) => p.id === id);
    for (const it of art.items) roles.set(it.id, !piece || inPiece(piece, it) ? first.get(it.id)! : 'off');
  }
  const heights = new Map<string, number | null>(); // per item: null = the default for its role
  let base = 1,
    raise = 1,
    cut = 0.5,
    scale = 100,
    separate = false,
    split = true,
    addToOpen = false;

  const whole = ringsBox(art.items.flatMap((it) => loopsOf(shapes.get(it.id))));
  // What is being made: the extent of the items not left out (the whole drawing if all are).
  const extent = () => ringsBox(art.items.filter((it) => roles.get(it.id) !== 'off').flatMap((it) => loopsOf(shapes.get(it.id)))) ?? whole;
  const measure = (box: ReturnType<typeof ringsBox>, k = scale / 100) => (box ? (box[2] - box[0]) * k : 0).toFixed(1) + ' × ' + (box ? (box[3] - box[1]) * k : 0).toFixed(1) + ' mm';
  const size = () => measure(extent());
  const numberField = (key: string, label: string, value: number, unit: string, min: number, max: number, step = 0.1) =>
    `<label class="ai-field"><span>${esc(label)}</span><span class="ai-input"><input type="number" data-ai="${key}" value="${value}" min="${min}" max="${max}" step="${step}"><small>${unit}</small></span></label>`;
  const roleSelect = (attr: string, value: ItemRole | '', withMixed = false) =>
    `<select ${attr}>${withMixed ? '<option value="">Mixed</option>' : ''}${(Object.keys(ROLE_NAMES) as ItemRole[]).map((r) => `<option value="${r}"${r === value ? ' selected' : ''}>${ROLE_NAMES[r]}</option>`).join('')}</select>`;
  const itemRow = (it: ArtItem) => {
    const what = it.text ? 'Text · ' + esc(fonts.get(it.id) ?? '') : it.fills.length ? it.fills.length + (it.fills.length === 1 ? ' filled shape' : ' filled shapes') : (shapes.get(it.id)?.length ? 'Outlines' : 'Open lines only');
    return `<div class="ai-item" data-ai-item="${it.id}"><span class="ai-swatch"></span><span class="ai-label"><b>${esc(it.label)}</b><small>${what}</small></span>${roleSelect('data-ai-role="' + it.id + '"', roles.get(it.id)!)}<input type="number" data-ai-height="${it.id}" min="${ART_LIMITS.height[0]}" max="${ART_LIMITS.height[1]}" step="0.1" placeholder="" aria-label="Height of ${esc(it.label)}"></div>`;
  };
  const layerBlock = (layer: string) => {
    const items = art.items.filter((it) => it.layer === layer);
    return `<section class="ai-layer"><header><b>${esc(layer)}</b><small>${items.length} ${items.length === 1 ? 'item' : 'items'}</small>${roleSelect('data-ai-layer="' + esc(layer) + '"', '', true)}</header>${items.map(itemRow).join('')}</section>`;
  };

  showDialog(
    'Layered drawing to 3D',
    `<div id="art-import"><p class="ai-summary">${esc(name)} · ${art.items.length} ${art.items.length === 1 ? 'item' : 'items'} on ${art.layers.length} ${art.layers.length === 1 ? 'layer' : 'layers'} · <span data-ai-size>${size()}</span></p>
    ${pieces.length > 1 ? `<label class="ai-field ai-take"><span>Take</span><select data-ai-take><option value="">The whole drawing</option>${pieces.map((p, k) => `<option value="${p.id}">Piece ${k + 1} · ${measure(boxes.get(p.id)!, 1)}</option>`).join('')}</select></label>` : ''}
    ${[...art.warnings, ...notes].map((w) => `<p class="hint warn">${esc(w)}</p>`).join('')}
    <div class="ai-plan" data-ai-plan></div>
    <div class="ai-settings">
      ${numberField('base', 'Base plate', base, 'mm thick', ART_LIMITS.height[0], ART_LIMITS.height[1])}
      ${numberField('raise', 'Raised', raise, 'mm above', ART_LIMITS.height[0], ART_LIMITS.height[1])}
      ${numberField('cut', 'Cut in', cut, 'mm deep', ART_LIMITS.height[0], ART_LIMITS.height[1])}
      ${numberField('scale', 'Scale', scale, '%', 1, 1000, 1)}
    </div>
    <label class="ai-check"><input type="checkbox" data-ai="split" checked> Each separate piece as its own part, to lie on the plate by itself</label>
    <label class="ai-check"><input type="checkbox" data-ai="separate"> Raised shapes as a separate part, for a second colour</label>
    ${openDesign ? '<label class="ai-check"><input type="checkbox" data-ai="add"> Add to the open design instead of starting a new one</label>' : ''}
    <p class="hint">Click a shape on the plan, or choose for each item below, what it becomes. A height left empty uses the one above for its role.</p>
    <div class="ai-layers">${art.layers.map(layerBlock).join('')}</div>
    <p class="ai-error" data-ai-error role="alert"></p>
    <div class="dialog-actions"><button type="button" data-ai-cancel>Cancel</button><button type="button" class="primary" data-ai-create>Create the solid</button></div></div>`,
  );
  const host = document.querySelector<HTMLElement>('#art-import')!; // just shown
  const q = <E extends Element = HTMLElement>(s: string) => host.querySelector<E>(s)!; // all in the markup above
  const error = q('[data-ai-error]'),
    create = q<HTMLButtonElement>('[data-ai-create]');

  function plan() {
    const all = extent();
    if (!all) return '';
    const w = all[2] - all[0],
      h = all[3] - all[1],
      pad = Math.max(w, h) * 0.02;
    const order: ItemRole[] = ['base', 'raised', 'cut', 'off'];
    const paths = [...art.items]
      .sort((a, b) => order.indexOf(roles.get(a.id)!) - order.indexOf(roles.get(b.id)!))
      .map((it) => {
        const role = roles.get(it.id)!;
        const d = loopsOf(shapes.get(it.id)).map((r) => 'M' + r.map(([x, y]) => x.toFixed(2) + ' ' + (-y).toFixed(2)).join('L') + 'Z').join('');
        if (!d) return '';
        const fill = ROLE_FILL[role];
        return `<path data-ai-shape="${it.id}" d="${d}" fill="${fill}" fill-rule="evenodd" stroke="${role === 'off' ? 'var(--muted, #888)' : 'none'}" stroke-width="1" stroke-dasharray="${role === 'off' ? '3 3' : ''}" vector-effect="non-scaling-stroke"><title>${esc(it.label)}: ${ROLE_NAMES[role]}</title></path>`;
      });
    return `<svg viewBox="${all[0] - pad} ${-all[3] - pad} ${w + 2 * pad} ${h + 2 * pad}" role="img" aria-label="Plan of the drawing, coloured by what each shape becomes">${paths.join('')}</svg>`;
  }
  function sync() {
    q('[data-ai-plan]').innerHTML = plan();
    for (const it of art.items) {
      const row = q(`[data-ai-item="${it.id}"]`);
      const role = roles.get(it.id)!;
      row.dataset.role = role;
      q<HTMLSelectElement>(`[data-ai-role="${it.id}"]`).value = role;
      const input = q<HTMLInputElement>(`[data-ai-height="${it.id}"]`);
      input.disabled = role === 'off';
      input.placeholder = role === 'off' ? '' : String(role === 'base' ? base : role === 'raised' ? raise : cut);
    }
    for (const layer of art.layers) {
      const set = new Set(art.items.filter((it) => it.layer === layer).map((it) => roles.get(it.id)));
      host.querySelector<HTMLSelectElement>(`[data-ai-layer="${CSS.escape(layer)}"]`)!.value = set.size === 1 ? [...set][0]! : '';
    }
    q('[data-ai-size]').textContent = size();
    error.textContent = '';
  }

  function input(): ArtSolidInput {
    const k = scale / 100;
    const pieces: ArtPiece[] = [];
    for (const it of art.items) {
      const role = roles.get(it.id)!;
      if (role === 'off') continue;
      const sets = (shapes.get(it.id) ?? []).map((f) => ({ loops: f.loops.map((r) => r.map(([x, y]) => [x * k, y * k] as [number, number])), rule: f.rule }));
      if (!sets.length) continue;
      pieces.push({ sets, role, height: heights.get(it.id) ?? (role === 'base' ? base : role === 'raised' ? raise : cut) });
    }
    return { pieces, base, separate, split };
  }

  host.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.dataset.aiTake !== undefined) take(t.value);
    else if (t.dataset.aiRole) roles.set(t.dataset.aiRole, t.value as ItemRole);
    else if (t.dataset.aiLayer !== undefined && t.value)
      for (const it of art.items) if (it.layer === t.dataset.aiLayer) roles.set(it.id, t.value as ItemRole);
    else if (t.dataset.aiHeight) heights.set(t.dataset.aiHeight, t.value === '' ? null : Number(t.value));
    else if (t.dataset.ai === 'separate') separate = (t as HTMLInputElement).checked;
    else if (t.dataset.ai === 'split') split = (t as HTMLInputElement).checked;
    else if (t.dataset.ai === 'add') addToOpen = (t as HTMLInputElement).checked;
    sync();
  });
  host.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    const v = Number(t.value);
    if (!t.dataset.ai || t.type !== 'number' || !t.validity.valid || !(v > 0)) return;
    if (t.dataset.ai === 'base') base = v;
    if (t.dataset.ai === 'raise') raise = v;
    if (t.dataset.ai === 'cut') cut = v;
    if (t.dataset.ai === 'scale') scale = v;
    sync();
  });
  // Clicking a shape on the plan turns it to the next role.
  host.addEventListener('click', (e) => {
    const shape = (e.target as Element).closest?.('[data-ai-shape]');
    if (!shape) return;
    const id = shape.getAttribute('data-ai-shape')!; // the selector found it
    const order: ItemRole[] = ['raised', 'base', 'cut', 'off'];
    roles.set(id, order[(order.indexOf(roles.get(id)!) + 1) % order.length]);
    sync();
  });
  q('[data-ai-cancel]').addEventListener('click', () => closeDialog());
  create.addEventListener('click', async () => {
    error.textContent = '';
    const bad = host.querySelector<HTMLInputElement>('input:invalid');
    if (bad) {
      error.textContent = 'Enter heights between ' + ART_LIMITS.height[0] + ' and ' + ART_LIMITS.height[1] + ' mm, and a scale of 1 to 1000 %.';
      bad.focus();
      return;
    }
    create.disabled = true;
    create.textContent = 'Creating…';
    try {
      const parts = await build(input());
      closeDialog();
      await done(parts, name.replace(/\.[^.]+$/, ''), addToOpen);
    } catch (err) {
      error.textContent = (err as Error).message;
      create.disabled = false;
      create.textContent = 'Create the solid';
      onError(err);
    }
  });
  sync();
}
