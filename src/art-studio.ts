// Layered drawing to 3D, live in STL Edit's view: the drawing lies flat as a sketch, its shapes are clicked
// and pulled up into a plate, raised art or cuts, and Finish keeps the part while the sketch goes.
import './art-studio.css';
import { esc } from './ui.ts';
import { ringsBox, suggestRoles, type Art, type ArtItem, type Box, type Fill } from './drawings/art.ts';
import { itemShapes } from './art-import.ts';
import { ART_LIMITS, type ArtPiece, type ArtPreviewPiece, type ArtSolidInput } from './geometry/art-solid.ts';
import type { Viewport, ViewPart } from './viewport.ts';
import type { Ring } from './types.ts';

/** What a shape becomes: still flat (the sketch, gone at Finish), the plate, raised on it, or cut into it. */
export type StudioRole = 'flat' | 'base' | 'raised' | 'cut';
export interface ArtStudioOptions {
  stage: Viewport;
  /** Where the panel goes (the tool settings column) and the view it works in. */
  panelHost: HTMLElement;
  viewHost: HTMLElement;
  art: Art;
  name: string;
  /** The shapes extruded as the view shows them (the geometry worker). */
  preview(pieces: ArtPreviewPiece[]): Promise<ViewPart[]>;
  /** The finished solid: one STL per part. */
  build(input: ArtSolidInput): Promise<{ name: string; bytes: Uint8Array }[]>;
  openDesign?: boolean;
  done(parts: { name: string; bytes: Uint8Array }[], name: string, addToOpen: boolean): Promise<unknown>;
  /** The studio has closed (finished or cancelled): the view is the design's again. */
  closed(): void;
}
export interface ArtStudio {
  /** A click on a shape in the view; Shift adds it to the shapes chosen or takes it out. */
  pick(id: string, shift: boolean): void;
  cancel(): void;
}

const ROLE_NAMES: Record<StudioRole, string> = { flat: 'Flat', base: 'Plate', raised: 'Raise', cut: 'Cut in' };
const ROLE_HINTS: Record<StudioRole, string> = {
  flat: 'Left as the sketch: gone when you finish',
  base: 'The plate the rest stands on, from the bottom up',
  raised: 'Standing up from the top of the plate',
  cut: 'Sunk into the plate from its top',
};
// The view's colours for each role: the plate grey, raised art amber, a cut red, the sketch blue.
export const STUDIO_COLOURS: Record<StudioRole, number> = { flat: 0x3d8fd6, base: 0x8a929c, raised: 0xe8a33d, cut: 0xe5484d };
const DEFAULT_HEIGHT: Record<Exclude<StudioRole, 'flat'>, number> = { base: 1, raised: 1, cut: 0.5 };
const round = (v: number) => Math.round(v * 10) / 10;
const clampHeight = (v: number) => Math.min(ART_LIMITS.height[1], Math.max(ART_LIMITS.height[0], round(v)));
const within = (a: Box, b: Box) => {
  const t = Math.max(a[2] - a[0], a[3] - a[1]) * 1e-4;
  return a[0] <= b[0] + t && a[1] <= b[1] + t && a[2] >= b[2] - t && a[3] >= b[3] - t;
};

export function openArtStudio(o: ArtStudioOptions): ArtStudio {
  const { stage, art } = o;
  const { shapes, notes } = itemShapes(art);
  const loopsOf = (id: string) => (shapes.get(id) ?? []).flatMap((f: Fill) => f.loops);
  const boxes = new Map(art.items.map((it) => [it.id, ringsBox(loopsOf(it.id))]));
  const usable = art.items.filter((it) => boxes.get(it.id));
  const guess = suggestRoles(usable, boxes);
  const roles = new Map<string, StudioRole>(usable.map((it) => [it.id, 'flat']));
  const heights = new Map<string, number>(); // a height of its own; otherwise the role's
  const chosen = new Set<string>();
  let scale = 100,
    split = true,
    separate = false,
    addToOpen = false,
    closed = false,
    busy = false;

  const heightOf = (id: string) => {
    const r = roles.get(id)!;
    return r === 'flat' ? 0 : heights.get(id) ?? DEFAULT_HEIGHT[r];
  };
  const k = () => scale / 100;
  const byId = new Map(usable.map((it) => [it.id, it]));
  const plates = () => usable.filter((it) => roles.get(it.id) === 'base');
  const plateTop = () => Math.max(0, ...plates().map((it) => heightOf(it.id)));
  // Whether a shape lies on a plate: then pulled up it stands on it, pushed down it is cut into it.
  const onPlate = (id: string) => plates().some((p) => p.id !== id && within(boxes.get(p.id)!, boxes.get(id)!));
  // Where a flat shape lies: on the top of the plate under it, the highest, or on the table.
  const restsOn = (id: string) => Math.max(0, ...plates().filter((p) => p.id !== id && within(boxes.get(p.id)!, boxes.get(id)!)).map((p) => heightOf(p.id)));

  // The panel, in the tool settings column, over what is there.
  const panel = document.createElement('div');
  panel.className = 'art-studio';
  panel.id = 'art-studio';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Layered drawing to 3D');
  o.panelHost.append(panel);
  document.body.classList.add('art-studio-on');
  // The arrow to pull the chosen shapes up (or push them down), over the view.
  const arrow = document.createElement('button');
  arrow.type = 'button';
  arrow.className = 'art-arrow';
  arrow.hidden = true;
  arrow.title = 'Drag up or down to extrude the chosen shapes';
  arrow.setAttribute('aria-label', 'Extrude the chosen shapes: drag up or down');
  arrow.innerHTML = '<span class="art-arrow-head"></span><span class="art-arrow-shaft"></span><b data-art-arrow-value></b>';
  o.viewHost.append(arrow);

  // ── The live view ──
  let serial = 0,
    shown = 0,
    framed = false,
    queued: number | null = null;
  const pieces = (): ArtPreviewPiece[] =>
    usable.map((it) => ({
      id: it.id,
      role: roles.get(it.id)!,
      height: heightOf(it.id) || 1, // a flat shape's is not used
      sets: scaled(shapes.get(it.id) ?? []),
      ...((roles.get(it.id) === 'flat' || roles.get(it.id) === 'cut') && { at: restsOn(it.id) }),
    }));
  const scaled = (sets: Fill[]) => (k() === 1 ? sets : sets.map((f) => ({ loops: f.loops.map((r) => r.map(([x, y]) => [x * k(), y * k()] as [number, number])), rule: f.rule })));
  // Each shape in the colour of what it becomes; the ones chosen lighter.
  const lighter = (hex: number) => [16, 8, 0].reduce((v, s) => v | (Math.round(((hex >> s) & 255) + (255 - ((hex >> s) & 255)) * 0.45) << s), 0);
  // Drawn again now, or with the next parts shown (redraw false).
  const paint = (redraw = true) => {
    const picked = new Set(chosen);
    stage.setPaint((p) => {
      const face = STUDIO_COLOURS[(p.role?.replace(/^art-/, '') as StudioRole) ?? 'flat'] ?? STUDIO_COLOURS.flat;
      return { face: picked.has(p.id) ? lighter(face) : face };
    }, redraw);
  };
  paint(false);
  function refresh() {
    // At most one call on its way and one waiting: a drag sends the latest only.
    if (busy) {
      queued = ++serial;
      return;
    }
    const mine = ++serial;
    busy = true;
    o.preview(pieces())
      .then((parts) => {
        if (closed || mine < shown) return;
        shown = mine;
        paint(false);
        stage.setParts(parts, !framed, new Set());
        framed = true;
        stage.select(null, new Set(), chosen);
      })
      .catch((err) => showError((err as Error).message))
      .finally(() => {
        busy = false;
        if (queued !== null && !closed) {
          queued = null;
          refresh();
        }
      });
  }
  const highlight = () => {
    paint();
    stage.select(null, new Set(), chosen);
  };

  // ── The panel ──
  const extruded = () => usable.filter((it) => roles.get(it.id) !== 'flat');
  const extent = (list: ArtItem[]) => ringsBox(list.map((it) => boxes.get(it.id)!).flatMap((b): Ring[] => [[[b[0], b[1]], [b[2], b[3]]]]));
  const sizeText = () => {
    const list = extruded();
    const box = extent(list.length ? list : usable);
    if (!box) return '';
    const z = list.length ? Math.max(plateTop(), ...list.map((it) => (roles.get(it.id) === 'raised' ? plateTop() + heightOf(it.id) : roles.get(it.id) === 'base' ? heightOf(it.id) : 0))) : 0;
    return ((box[2] - box[0]) * k()).toFixed(1) + ' × ' + ((box[3] - box[1]) * k()).toFixed(1) + (z ? ' × ' + z.toFixed(1) : '') + ' mm';
  };
  const label = (it: ArtItem) => it.label;
  function chosenRole(): StudioRole | '' {
    const set = new Set([...chosen].map((id) => roles.get(id)));
    return set.size === 1 ? [...set][0]! : '';
  }
  function chosenHeight() {
    const set = new Set([...chosen].filter((id) => roles.get(id) !== 'flat').map(heightOf));
    return set.size === 1 ? [...set][0]! : null;
  }
  // A cut as deep as the plate it lies in, or deeper, goes through it: a hole.
  function cutHint() {
    const ids = [...chosen];
    const through = ids.length > 0 && ids.every((id) => restsOn(id) > 0 && heightOf(id) >= restsOn(id));
    const plate = Math.max(...ids.map(restsOn));
    return 'Drag the arrow down, or type the depth (5 or −5 both cut 5 mm down). ' +
      (through
        ? 'It goes through the ' + round(plate) + ' mm plate: a hole.'
        : plate > 0
          ? 'Make it ' + round(plate) + ' mm or more to cut a hole through the plate.'
          : '');
  }
  function render() {
    const role = chosenRole();
    const h = chosenHeight();
    const names = [...chosen].map((id) => byId.get(id)!).map(label);
    const pick = chosen.size
      ? `<div class="as-chosen"><div class="as-chosen-head"><b>${chosen.size === 1 ? esc(names[0]!) : chosen.size + ' shapes chosen'}</b><button type="button" class="as-link" data-as-clear>Choose none</button></div>
        <div class="as-roles" role="group" aria-label="What the chosen shapes become">${(Object.keys(ROLE_NAMES) as StudioRole[]).map((r) => `<button type="button" data-as-role="${r}" aria-pressed="${r === role}" title="${esc(ROLE_HINTS[r])}"><i style="background:#${STUDIO_COLOURS[r].toString(16).padStart(6, '0')}"></i>${ROLE_NAMES[r]}</button>`).join('')}</div>
        <label class="as-height"><span>${role === 'base' ? 'Thickness' : role === 'cut' ? 'Depth' : 'Height above the plate'}</span><span class="as-input"><input type="number" data-as-height step="0.1" value="${h ?? ''}" placeholder="${role === '' ? 'mixed' : ''}"${role === 'flat' ? ' disabled' : ''}><small>mm</small></span></label>
        <p class="as-hint">${role === 'flat' ? 'Drag the arrow in the view up to extrude them, or pick what they become.' : role === 'cut' ? cutHint() : 'Drag the arrow in the view, or type the height.'}</p>
        <button type="button" class="as-suggest" data-as-suggest>${chosen.size === 1 ? 'Make this a plate with what lies on it raised' : 'Make these plates with what lies on them raised'}</button></div>`
      : `<p class="as-hint">Click a shape in the view to choose it, Shift-click to add more, or choose a whole layer below. Then drag its arrow up to extrude it, or pick what it becomes.</p>
        <button type="button" class="as-suggest" data-as-suggest>Make it a plate with the rest raised on it</button>`;
    const layerList = art.layers
      .map((layer) => {
        const items = usable.filter((it) => it.layer === layer);
        if (!items.length) return '';
        return `<section class="as-layer"><button type="button" class="as-layer-name" data-as-layer="${esc(layer)}" title="Choose every shape on this layer"><b>${esc(layer)}</b><small>${items.length} ${items.length === 1 ? 'shape' : 'shapes'}</small></button>
          <div class="as-items">${items.map((it) => `<button type="button" class="as-item" data-as-item="${it.id}" data-role="${roles.get(it.id)}" aria-pressed="${chosen.has(it.id)}"><i></i>${esc(label(it))}</button>`).join('')}</div></section>`;
      })
      .join('');
    panel.innerHTML = `<header class="as-head"><h2>Layered drawing to 3D</h2><p>${esc(o.name)} · <span data-as-size>${sizeText()}</span></p></header>
      ${[...art.warnings, ...notes].map((w) => `<p class="hint warn">${esc(w)}</p>`).join('')}
      ${pick}
      <div class="as-layers">${layerList}</div>
      <details class="as-more"><summary>Size and parts</summary>
        <label class="as-height"><span>Scale</span><span class="as-input"><input type="number" data-as-scale min="1" max="1000" step="1" value="${scale}"><small>%</small></span></label>
        <label class="as-check"><input type="checkbox" data-as-split${split ? ' checked' : ''}> Each separate piece as its own part</label>
        <label class="as-check"><input type="checkbox" data-as-separate${separate ? ' checked' : ''}> Raised shapes as a separate part, for a second colour</label>
        ${o.openDesign ? `<label class="as-check"><input type="checkbox" data-as-add${addToOpen ? ' checked' : ''}> Add to the open design</label>` : ''}
      </details>
      <p class="as-error" data-as-error role="alert"></p>
      <div class="as-actions"><button type="button" data-as-cancel>Cancel</button><button type="button" class="primary" data-as-finish${extruded().length ? '' : ' disabled'}>Finish</button></div>`;
  }
  const showError = (text: string) => {
    const e = panel.querySelector<HTMLElement>('[data-as-error]');
    if (e) e.textContent = text;
  };
  function changed(rebuild = true) {
    render();
    if (rebuild) refresh();
    else highlight();
  }
  // A role for the chosen shapes, each keeping a height of its own if it has one.
  function setRole(role: StudioRole) {
    for (const id of chosen) roles.set(id, role);
    changed();
  }
  function setHeight(v: number) {
    for (const id of chosen) if (roles.get(id) !== 'flat') heights.set(id, clampHeight(v));
    changed();
  }

  panel.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    if (b.dataset.asRole) setRole(b.dataset.asRole as StudioRole);
    else if (b.hasAttribute('data-as-clear')) {
      chosen.clear();
      changed(false);
    } else if (b.dataset.asLayer !== undefined) {
      const items = usable.filter((it) => it.layer === b.dataset.asLayer).map((it) => it.id);
      const all = items.every((id) => chosen.has(id));
      if (!(e as MouseEvent).shiftKey) chosen.clear();
      for (const id of items) all && (e as MouseEvent).shiftKey ? chosen.delete(id) : chosen.add(id);
      changed(false);
    } else if (b.dataset.asItem) pick(b.dataset.asItem, (e as MouseEvent).shiftKey);
    else if (b.hasAttribute('data-as-suggest')) {
      // The chosen shapes and all that lies on them, or the whole drawing: its plates and the rest raised.
      const picked = [...chosen].map((id) => boxes.get(id)!);
      const targets = chosen.size ? usable.filter((it) => chosen.has(it.id) || picked.some((b) => within(b, boxes.get(it.id)!))) : usable;
      const local = chosen.size ? suggestRoles(targets, boxes) : guess;
      // A shape on its own, with nothing on it, is the plate.
      for (const it of targets) roles.set(it.id, targets.length === 1 ? 'base' : local.get(it.id) ?? 'raised');
      changed();
    } else if (b.hasAttribute('data-as-cancel')) cancel();
    else if (b.hasAttribute('data-as-finish')) await finish(b as HTMLButtonElement);
  });
  panel.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const v = Number(t.value);
    if (t.hasAttribute('data-as-height') && t.value !== '') {
      // A depth is how far a cut goes down, typed either way round.
      const cuts = [...chosen].some((id) => roles.get(id) === 'cut');
      const value = cuts ? Math.abs(v) : v;
      const [lo, hi] = ART_LIMITS.height;
      if (!Number.isFinite(value) || value < lo || value > hi) {
        showError((cuts ? 'The depth' : 'The height') + ' must be between ' + lo + ' and ' + hi + ' mm' + (cuts ? ', with or without a minus.' : '.'));
        return;
      }
      setHeight(value);
    }
    else if (t.hasAttribute('data-as-scale') && t.validity.valid && v > 0) {
      scale = v;
      changed();
    } else if (t.hasAttribute('data-as-split')) split = t.checked;
    else if (t.hasAttribute('data-as-separate')) separate = t.checked;
    else if (t.hasAttribute('data-as-add')) addToOpen = t.checked;
  });

  function pick(id: string, shift: boolean) {
    if (!byId.has(id)) return;
    if (shift) chosen.has(id) ? chosen.delete(id) : chosen.add(id);
    else if (chosen.size === 1 && chosen.has(id)) chosen.clear();
    else {
      chosen.clear();
      chosen.add(id);
    }
    changed(false);
  }

  // ── The arrow: on the top of the chosen shapes, dragged up or down ──
  function arrowAt() {
    if (!chosen.size) return null;
    const box = extent([...chosen].map((id) => byId.get(id)!));
    if (!box) return null;
    const ids = [...chosen];
    const top = Math.max(...ids.map((id) => (roles.get(id) === 'base' ? heightOf(id) : roles.get(id) === 'raised' ? plateTop() + heightOf(id) : plateTop())));
    return [((box[0] + box[2]) / 2) * k(), ((box[1] + box[3]) / 2) * k(), top];
  }
  let frame = 0;
  const place = () => {
    if (closed) return;
    const at = arrowAt();
    const p = at && stage.projectPoint(at);
    arrow.hidden = !p || !p.visible;
    if (p && p.visible) {
      arrow.style.left = p.x + 'px';
      arrow.style.top = p.y + 'px';
      const role = chosenRole();
      const h = chosenHeight();
      arrow.querySelector('[data-art-arrow-value]')!.textContent = role === 'flat' || h === null ? '' : (role === 'cut' ? '−' : '') + h.toFixed(1) + ' mm';
    }
    frame = requestAnimationFrame(place);
  };
  frame = requestAnimationFrame(place);
  arrow.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !chosen.size) return;
    e.preventDefault();
    arrow.setPointerCapture(e.pointerId);
    const at = arrowAt()!;
    // Millimetres per pixel along the arrow, from two points a millimetre apart up the view.
    const a = stage.projectPoint(at),
      b = stage.projectPoint([at[0], at[1], at[2] + 1]);
    // At least 10 px a millimetre, so a far view still moves in tenths.
    const perMm = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
    const startY = e.clientY;
    const start = new Map([...chosen].map((id) => [id, { role: roles.get(id)!, height: heightOf(id) }]));
    arrow.classList.add('dragging');
    const move = (ev: PointerEvent) => {
      const d = (startY - ev.clientY) / perMm; // up is positive
      for (const [id, s] of start) {
        if (s.role === 'flat') {
          // A flat shape pulled up stands on the plate it lies on, or becomes the plate; pushed down into a plate, it is cut in.
          if (Math.abs(d) < 0.2) {
            roles.set(id, 'flat');
            continue;
          }
          const role: StudioRole = d > 0 ? (onPlate(id) ? 'raised' : 'base') : onPlate(id) ? 'cut' : 'flat';
          roles.set(id, role);
          if (role !== 'flat') heights.set(id, clampHeight(Math.abs(d)));
        } else if (s.role === 'cut') heights.set(id, clampHeight(s.height - d));
        else heights.set(id, clampHeight(s.height + d));
      }
      changed();
    };
    const up = () => {
      arrow.classList.remove('dragging');
      arrow.removeEventListener('pointermove', move);
      arrow.removeEventListener('pointerup', up);
      arrow.removeEventListener('pointercancel', up);
    };
    arrow.addEventListener('pointermove', move);
    arrow.addEventListener('pointerup', up);
    arrow.addEventListener('pointercancel', up);
  });
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && chosen.size && !(e.target as Element)?.closest?.('input')) {
      chosen.clear();
      changed(false);
    }
  };
  document.addEventListener('keydown', keys);

  // ── Finish and cancel ──
  function input(): ArtSolidInput {
    const list: ArtPiece[] = [];
    for (const it of extruded()) {
      const role = roles.get(it.id) as Exclude<StudioRole, 'flat'>;
      list.push({ sets: scaled(shapes.get(it.id) ?? []), role, height: heightOf(it.id) });
    }
    return { pieces: list, base: plateTop() || DEFAULT_HEIGHT.base, separate, split };
  }
  function close() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(frame);
    document.removeEventListener('keydown', keys);
    panel.remove();
    arrow.remove();
    document.body.classList.remove('art-studio-on');
    stage.setPaint(null, false);
    o.closed();
  }
  function cancel() {
    close();
  }
  async function finish(button: HTMLButtonElement) {
    showError('');
    button.disabled = true;
    button.textContent = 'Finishing…';
    try {
      const made = await o.build(input());
      const name = o.name.replace(/\.[^.]+$/, '');
      const add = addToOpen;
      close();
      await o.done(made, name, add);
    } catch (err) {
      showError((err as Error).message);
      button.disabled = false;
      button.textContent = 'Finish';
    }
  }

  render();
  refresh();
  return { pick, cancel };
}

