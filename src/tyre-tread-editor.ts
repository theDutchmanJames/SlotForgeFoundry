// The tread builder: the tyre rolled out flat, a few blocks of the pattern
// side by side. Grooves are drawn in the middle one and come back in the others.
import { esc } from './ui.ts';
import { castTyre, rimProfile, roadRadius, roadStations, sidewall, type TyreDesign } from './geometry/tyre-design.ts';
import { onRim } from './geometry/tyre-mould.ts';
import { allRings, blockCuts, isSlick, TREAD_LIMITS, type Tread } from './geometry/tyre-tread.ts';
import type { Vec2 } from './types.ts';

/** What is chosen in the builder: a groove all round, or a drawn one. */
export type Chosen = { kind: 'ring' | 'cut'; i: number } | null;

const f = (v: number) => Number(v.toFixed(3));
/** The tread as drawing: road, grooves and, for the builder, the ones drawn by hand on top. */
function strip(d: TyreDesign, blocks: number, from: number) {
  const t = d.tread, pitch = (Math.PI * d.diameter) / t.repeats, W = d.width, Y = (v: number) => f(((1 - v) / 2) * W);
  const path = (points: readonly Vec2[], k: number) => points.map(([u, v], i) => (i ? 'L' : 'M') + f((u + k) * pitch) + ' ' + Y(v)).join('');
  const rings = allRings(t).map((r) => `<line x1="${f(from * pitch)}" x2="${f((from + blocks) * pitch)}" y1="${Y(r.at)}" y2="${Y(r.at)}" stroke-width="${r.width}"/>`).join('');
  const cuts = blockCuts(t).map((c) => { let s = ''; for (let k = from - 3; k < from + blocks + 3; k++) s += path(c.points, k); return `<path d="${s}" stroke-width="${c.width}"/>`; }).join('');
  return { pitch, W, Y, path, body: rings + cuts };
}

/** A small picture of a tread, for its tile. */
export function treadPicture(d: TyreDesign) {
  const blocks = Math.max(2, Math.round((2.1 * d.width) / ((Math.PI * d.diameter) / d.tread.repeats))), s = strip(d, blocks, 0), w = Math.min(blocks * s.pitch, 2.1 * d.width), id = 'tt' + Math.random().toString(36).slice(2, 8);
  return `<svg class="ty-tread" viewBox="0 0 ${f(w)} ${s.W}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><clipPath id="${id}"><rect width="${f(w)}" height="${s.W}" rx="${f(Math.min(1.2, d.shoulder + 0.4))}"/></clipPath><g clip-path="url(#${id})"><rect class="ty-road" width="${f(w)}" height="${s.W}"/><g class="ty-grooves">${s.body}</g></g></svg>`;
}

/** A small picture of a tyre: from the side with its rim, and from the front with its tread, both at one scale. */
export function tyrePicture(d: TyreDesign, tall = 26) {
  const D = Math.min(d.diameter, tall), k = D / d.diameter, W = Math.min(d.width * k, 20), c = tall / 2, r = (d.rim.diameter / 2) * k, blocks = d.tread.repeats, s = strip(d, Math.ceil(blocks / 3), 0), id = 'tp' + Math.random().toString(36).slice(2, 8), x = tall + 2 + (20 - W) / 2;
  return `<svg class="ty-pic" viewBox="0 0 ${tall + 22} ${tall}" aria-hidden="true"><circle class="ty-road" cx="${c}" cy="${c}" r="${f(D / 2)}"/><circle class="ty-rim" cx="${c}" cy="${c}" r="${f(r)}"/><circle class="ty-hole" cx="${c}" cy="${c}" r="${f(Math.max(0.8, r * 0.2))}"/><clipPath id="${id}"><rect x="${f(x)}" y="${f(c - D / 2)}" width="${f(W)}" height="${f(D)}" rx="${f(Math.min(1.5, d.shoulder * k + 0.5))}"/></clipPath><g clip-path="url(#${id})"><rect class="ty-road" x="${f(x)}" y="0" width="${f(W)}" height="${tall}"/><g class="ty-grooves" transform="translate(${f(x + W)} ${f(c - D / 2)}) scale(${f(k)}) rotate(90)">${s.body}</g></g></svg>`;
}

/**
 * The tyre cut through where it sits on its rim, the side you see at the left.
 * sizes: with its sizes written in, for the Rim section; without, a small picture.
 */
export function rimPicture(d: TyreDesign, sizes = false) {
  const c = castTyre({ ...d, grip: 0, rubber: { ...d.rubber, shrink: 0 }, mould: { ...d.mould, truing: 0, middle: 'core' } }), side = (c.width - d.rim.width) / 2;
  const R = d.diameter / 2, low = Math.min(...rimProfile(d).map((q) => q[0])), foot = low - Math.max(1.6, d.rim.ridgeHeight * 1.4), left = Math.min(-c.bulge, side) - 0.4, right = Math.max(c.width, side + d.rim.width) + 0.4;
  const at = (r: number, z: number) => f(z) + ' ' + f(R - r), line = (p: readonly (readonly number[])[]) => 'M' + p.map(([r, z]) => at(r, z)).join('L') + 'Z';
  const tyre = line([...c.inside.slice().reverse(), ...sidewall(c), ...roadStations(c).map((z) => [roadRadius(c, z), z])]), rim = line([[foot, side], ...onRim(d).map(([r, z]) => [r, z + side]), [foot, side + d.rim.width]]);
  const more = sizes ? 2.6 : 0, w = right - left + 2 * more, h = R - foot + 0.4 + (sizes ? 2.4 : 0);
  let marks = '';
  if (sizes) {
    const text = (x: number, y: number, s: string, anchor = 'middle') => `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}">${s}</text>`, across = (a: number, b: number, y: number) => `<path d="M${f(a)} ${f(y)}H${f(b)}M${f(a)} ${f(y - 0.25)}v.5M${f(b)} ${f(y - 0.25)}v.5"/>`;
    const r = d.rim, m = c.width / 2 - (r.kind === 'ridge' || r.kind === 'air' ? r.ridgeOff : 0), y = R - foot;
    marks = '<g class="ty-marks">' + across(side, side + r.width, y + 0.55) + text(side + r.width / 2, y + 1.75, 'rim ' + f(r.width)) +
      (r.kind === 'air' ? '<g class="on-tyre">' + across(m - r.airWidth / 2, m + r.airWidth / 2, R - r.diameter / 2 - 0.45) + text(m, R - r.diameter / 2 - 0.85, 'trough ' + f(r.airWidth)) + '</g>' : '') +
      (r.kind === 'ridge' ? '<g class="on-rim">' + across(m - r.ridgeWidth / 2, m + r.ridgeWidth / 2, y - 0.5) + text(m, y - 0.85, 'ridge ' + f(r.ridgeWidth)) + '</g>' : '') + '</g>';
  }
  return `<svg class="ty-cut" viewBox="${f(left - more)} -0.2 ${f(w)} ${f(h)}" aria-hidden="true"><path class="ty-cut-rim" d="${rim}"/><path class="ty-cut-tyre" d="${tyre}"/>${marks}</svg>`;
}

export function createTreadEditor({ host, get, change, choose, chosen }: {
  host: HTMLElement;
  get: () => TyreDesign;
  /** A new tread; done when the pointer lets go, so it is one step to undo. */
  change: (tread: Tread, done: boolean) => void;
  choose: (next: Chosen) => void;
  chosen: () => Chosen;
}) {
  let drawing: Vec2[] | null = null, tool: 'pick' | 'draw' = 'pick', hover: Vec2 | null = null, drag: { what: 'ring' | 'point' | 'cut'; i: number; p: number; from: Vec2; was: Tread } | null = null;
  host.innerHTML = `<div class="ty-tools" role="group" aria-label="Tread builder">
    <button type="button" data-tt="pick">Choose and move</button><button type="button" data-tt="draw">Draw a groove</button><button type="button" data-tt="ring">Add one all round</button><span></span><button type="button" data-tt="delete">Delete groove</button></div>
    <svg class="ty-draw" tabindex="0" role="application" aria-label="The tread rolled out flat"></svg><p class="ty-hint" role="status"></p>`;
  const svg = host.querySelector('svg')!, hint = host.querySelector<HTMLElement>('.ty-hint')!;
  const view = () => { const d = get(), pitch = (Math.PI * d.diameter) / d.tread.repeats, side = d.width * 0.16;
    // As many blocks beside the one you draw in as fill the width.
    const more = Math.max(1, Math.min(4, Math.round((1.45 * d.width) / pitch - 0.5)));
    return { d, pitch, side, more, x: -more * pitch, w: (2 * more + 1) * pitch, h: d.width + 2 * side };
  };
  function draw() {
    const { d, pitch, side, more, x, w, h } = view(), t = d.tread, s = strip(d, 2 * more + 1, -more), now = chosen(), own = t.mirror !== 'none', dot = Math.max(w, h) / 70;
    svg.setAttribute('viewBox', `${f(x)} ${f(-side)} ${f(w)} ${f(h)}`);
    const mine = t.cuts.map((c, i) => `<path class="ty-own" data-cut="${i}" d="${s.path(c.points, 0)}" stroke-width="${c.width}"${now?.kind === 'cut' && now.i === i ? ' data-on' : ''}/>`).join('');
    const rings = t.rings.map((r, i) => `<line class="ty-own" data-ring="${i}" x1="0" x2="${f(pitch)}" y1="${s.Y(r.at)}" y2="${s.Y(r.at)}" stroke-width="${r.width}"${now?.kind === 'ring' && now.i === i ? ' data-on' : ''}/>`).join('');
    const picked = now?.kind === 'cut' ? t.cuts[now.i] : null;
    const dots = picked ? picked.points.map(([u, v], i) => `<circle class="ty-dot" data-point="${i}" cx="${f(u * pitch)}" cy="${s.Y(v)}" r="${f(dot)}"/>`).join('') : '';
    const next = drawing ? `<path class="ty-new" d="${s.path([...drawing, ...(hover ? [hover] : [])], 0)}" stroke-width="${lastWidth()}"/>${drawing.map(([u, v]) => `<circle class="ty-dot" cx="${f(u * pitch)}" cy="${s.Y(v)}" r="${f(dot)}"/>`).join('')}` : '';
    svg.innerHTML = `<clipPath id="ty-clip"><rect x="${f(x)}" y="${f(-side)}" width="${f(w)}" height="${f(h)}"/></clipPath><rect class="ty-road" x="${f(x)}" y="0" width="${f(w)}" height="${s.W}"/><g class="ty-grooves" clip-path="url(#ty-clip)">${s.body}</g>
      <g class="ty-aside"><rect x="${f(x)}" y="${f(-side)}" width="${f(w)}" height="${f(side)}"/><rect x="${f(x)}" y="${s.W}" width="${f(w)}" height="${f(side)}"/></g>
      <g class="ty-other"><rect x="${f(x)}" y="0" width="${f(more * pitch)}" height="${s.W}"/><rect x="${f(pitch)}" y="0" width="${f(more * pitch)}" height="${s.W}"/></g>
      <rect class="ty-block" x="0" y="0" width="${f(pitch)}" height="${s.W}"/>${own ? `<line class="ty-mirror" x1="0" x2="${f(pitch)}" y1="${s.Y(0)}" y2="${s.Y(0)}"/>` : ''}${rings}${mine}${next}${dots}`;
    svg.classList.toggle('drawing', tool === 'draw');
    for (const b of host.querySelectorAll<HTMLButtonElement>('[data-tt]')) {
      if (b.dataset.tt === 'pick' || b.dataset.tt === 'draw') b.setAttribute('aria-pressed', String(b.dataset.tt === tool));
      if (b.dataset.tt === 'delete') b.disabled = !now;
    }
    hint.textContent = tool === 'draw'
      ? drawing ? 'Click for the next point. Double-click or press Enter to finish, Esc to stop.' : 'Click where the groove starts, inside the outlined block or past the edge of the tyre.'
      : isSlick(t) ? 'A slick. Draw a groove, add one all round, or take a ready-made tread.' : now ? 'Drag it, or a point of it. Set its width at the right.' : 'Click a groove in the outlined block to change it. ' + (own ? 'The other half is its mirror image.' : 'It comes back round the whole tyre.');
  }
  const lastWidth = () => { const t = get().tread; return t.cuts.at(-1)?.width ?? t.rings.at(-1)?.width ?? 1; };
  function at(e: MouseEvent, snap = true): Vec2 {
    const m = svg.getScreenCTM()!, p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), { d, pitch } = view();
    const u = p.x / pitch, v = 1 - (2 * p.y) / d.width, to = (x: number, step: number) => (snap && !e.altKey ? Math.round(x / step) * step : x);
    return [f(Math.max(-1, Math.min(2, to(u, 0.05)))), f(Math.max(-1.3, Math.min(1.3, to(v, 0.05))))];
  }
  function finish() {
    const points = drawing?.filter((q, i, all) => !i || q[0] !== all[i - 1][0] || q[1] !== all[i - 1][1]) ?? [];
    drawing = hover = null;
    if (points.length > 1) {
      const t = structuredClone(get().tread);
      if (t.cuts.length >= TREAD_LIMITS.cuts) { hint.textContent = 'A tread takes up to ' + TREAD_LIMITS.cuts + ' drawn grooves.'; return; }
      t.cuts.push({ points: points.slice(0, TREAD_LIMITS.points), width: lastWidth() });
      t.pattern = 'own';
      tool = 'pick';
      choose({ kind: 'cut', i: t.cuts.length - 1 });
      change(t, true);
    }
    draw();
  }
  function remove() {
    const now = chosen(), t = structuredClone(get().tread);
    if (!now) return;
    (now.kind === 'cut' ? t.cuts : t.rings).splice(now.i, 1);
    t.pattern = 'own';
    choose(null);
    change(t, true);
  }
  host.addEventListener('click', (e) => {
    const what = (e.target as Element).closest<HTMLElement>('[data-tt]')?.dataset.tt;
    if (!what) return;
    if (what === 'delete') return remove();
    if (what === 'ring') {
      const t = structuredClone(get().tread);
      if (t.rings.length >= TREAD_LIMITS.rings) return;
      const free = [0, 0.5, -0.5, 0.25, -0.25, 0.75, -0.75].find((v) => t.rings.every((r) => Math.abs(r.at - v) > 0.12)) ?? 0;
      t.rings.push({ at: free, width: lastWidth() });
      t.pattern = 'own';
      tool = 'pick';
      choose({ kind: 'ring', i: t.rings.length - 1 });
      return change(t, true);
    }
    tool = what as 'pick' | 'draw';
    drawing = hover = null;
    if (tool === 'draw') choose(null);
    draw();
  });
  svg.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    svg.focus();
    if (tool === 'draw') {
      if (drawing && drawing.length >= TREAD_LIMITS.points - 1) { drawing.push(at(e)); return finish(); }
      (drawing ??= []).push(at(e));
      return draw();
    }
    const el = e.target as SVGElement, point = el.dataset.point, cut = el.dataset.cut, ring = el.dataset.ring, now = chosen();
    if (point !== undefined && now?.kind === 'cut') drag = { what: 'point', i: now.i, p: Number(point), from: at(e, false), was: structuredClone(get().tread) };
    else if (cut !== undefined) { choose({ kind: 'cut', i: Number(cut) }); drag = { what: 'cut', i: Number(cut), p: 0, from: at(e, false), was: structuredClone(get().tread) }; }
    else if (ring !== undefined) { choose({ kind: 'ring', i: Number(ring) }); drag = { what: 'ring', i: Number(ring), p: 0, from: at(e, false), was: structuredClone(get().tread) }; }
    else choose(null);
    if (drag) svg.setPointerCapture(e.pointerId);
    draw();
  });
  const moved = (e: MouseEvent) => {
    const t = structuredClone(drag!.was), to = at(e, false), step = (x: number) => (e.altKey ? f(x) : f(Math.round(x / 0.05) * 0.05)), within = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
    const du = to[0] - drag!.from[0], dv = to[1] - drag!.from[1];
    if (drag!.what === 'ring') t.rings[drag!.i].at = within(step(t.rings[drag!.i].at + dv), -1, 1);
    else if (drag!.what === 'point') { const q = t.cuts[drag!.i].points[drag!.p]; q[0] = within(step(q[0] + du), -1, 2); q[1] = within(step(q[1] + dv), -1.3, 1.3); }
    else { const a = step(du), b = step(dv); for (const q of t.cuts[drag!.i].points) { q[0] = within(f(q[0] + a), -1, 2); q[1] = within(f(q[1] + b), -1.3, 1.3); } }
    t.pattern = 'own';
    return t;
  };
  svg.addEventListener('pointermove', (e) => {
    if (drag) { if (JSON.stringify(moved(e)) !== JSON.stringify(get().tread) && Math.hypot(...at(e, false).map((v, i) => v - drag!.from[i])) > 0.01) change(moved(e), false); return; }
    if (drawing) { hover = at(e); draw(); }
  });
  const drop = (e: PointerEvent) => {
    if (!drag) return;
    const far = Math.hypot(...at(e, false).map((v, i) => v - drag!.from[i])) > 0.01, next = far ? moved(e) : null;
    drag = null;
    if (next) change(next, true);
  };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', () => { if (drag) { const was = drag.was; drag = null; change(was, false); } });
  svg.addEventListener('dblclick', () => { if (drawing) finish(); });
  svg.addEventListener('keydown', (e) => {
    const now = chosen(), by: Record<string, Vec2> = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] };
    if (e.key === 'Enter' && drawing) finish();
    else if (e.key === 'Escape' && (drawing || tool === 'draw')) { drawing = hover = null; tool = 'pick'; draw(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && now) remove();
    else if (by[e.key] && now) {
      const t = structuredClone(get().tread), [a, b] = by[e.key], within = (x: number, lo: number, hi: number) => f(Math.max(lo, Math.min(hi, x)));
      if (now.kind === 'ring') t.rings[now.i].at = within(t.rings[now.i].at + b, -1, 1);
      else for (const q of t.cuts[now.i].points) { q[0] = within(q[0] + a, -1, 2); q[1] = within(q[1] + b, -1.3, 1.3); }
      t.pattern = 'own';
      change(t, true);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return { draw, busy: () => Boolean(drag || drawing) };
}

/** The grooves as a list, to set each by number or take it out. */
export function grooveRows(t: Tread, now: Chosen) {
  const row = (kind: 'ring' | 'cut', i: number, name: string, width: number, at?: number) => `<div class="ty-groove"${now?.kind === kind && now.i === i ? ' data-on' : ''}><button type="button" data-ty-groove="${kind}-${i}">${esc(name)}</button>${at === undefined ? '' : `<label title="Where it is across the tyre: 0 is the middle, 100 the edge"><input type="number" name="${kind}-${i}-at" value="${Math.round(at * 100)}" min="-100" max="100" step="5" aria-label="${esc(name)}, place across the tyre in %"><small>%</small></label>`}<label title="How wide it is at the road"><input type="number" name="${kind}-${i}-width" value="${width}" min="${TREAD_LIMITS.width[0]}" max="${TREAD_LIMITS.width[1]}" step="0.1" aria-label="${esc(name)}, width in mm"><small>mm</small></label><button type="button" class="ty-x" data-ty-remove="${kind}-${i}" aria-label="Delete ${esc(name.toLowerCase())}" title="Delete">×</button></div>`;
  return t.rings.map((r, i) => row('ring', i, 'All round ' + (i + 1), r.width, r.at)).join('') + t.cuts.map((c, i) => row('cut', i, 'Drawn ' + (i + 1), c.width)).join('');
}
