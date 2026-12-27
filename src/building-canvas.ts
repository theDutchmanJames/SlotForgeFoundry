import { BOX_FLOWERS, DRESSING_DEFAULTS, SHUTTER_STYLES, BOX, boxUnder } from './geometry/window-dressing.ts';
import { PAINTS, paintMenu } from './geometry/wall-paints.ts';
import { DOOR_LEAVES, HEAD, HEADS, OPENING_SHAPES, SASHES, TRIM, outlineOf, overOf } from './geometry/opening-shapes.ts';
import { sectionPlan, sectionElevation } from './building-section-drawing.ts';
import { editStorey, editWalls, changeOpening, repeatOpening, alignOpenings, patchStorey, placeOpening, mirrorOpenings, spaceOpenings, centreOpenings, moveOpenings, copyOpenings, removeOpenings, type EditBuilding, type EditOpening, type EditWall } from './building-edit.ts';
import { footprintPoints, footprintRings, footprintWalls, type Footprint } from './geometry/footprint-building.ts';
import { BAY, addBay, chamferCorner, curveWall, moveWall } from './building-outline.ts';
import { validateBuilding, garageDoors, type Building } from './geometry/building.ts';
import { SHELL_FRAME } from './geometry/shell-details.ts';
import { withBuilding } from './geometry/thickness.ts';
import { HANDLES } from './geometry/trim-doors.ts';
import { GROUP, lightsOf, postsOf } from './geometry/trim-windows.ts';
import type { Thickness } from './geometry/thickness.ts';
import type { ConnectedBuilding } from './building-sections.ts';

/** A building as validateBuilding() checks it. */
type Checked = ReturnType<typeof validateBuilding>;
/** What the page shows: the building, the storey or section, and the wall. */
interface CanvasState {
  building: EditBuilding;
  level: number;
  wall: string;
}
/** The page's side of the canvas. */
interface CanvasOptions {
  getState(): CanvasState;
  commit(next: Checked): Promise<unknown>;
  onWall(wall: string | undefined): void;
  onSection?(index: number): void;
  error(message: string): void;
}
/** A drag on the drawing: the state it started from, where, and what it moves. */
interface Drag extends CanvasState {
  start: DOMPoint;
  index: number | null | undefined;
  group: number[] | null;
  adding: boolean;
  edge: number | null;
  resize: boolean;
  shape: string | undefined;
  matrix: DOMMatrix;
  moved: boolean;
}

const pickOf = (key: keyof typeof DRESSING_DEFAULTS | 'handle', label: string, list: readonly (readonly string[])[], value?: string) =>
  `<label>${label} <select data-opening-choice="${key}">${list.map(([id, text]) => `<option value="${id}"${(value ?? (key === 'handle' ? 'none' : DRESSING_DEFAULTS[key])) === id ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
const escText = (t: unknown) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' } as Record<string, string>)[c]);
// A frame drawn round its opening (open at the foot for a door), and the bars between its panes.
const framePath = (o: EditOpening, H: number) => {
  const k = SHELL_FRAME.trim, x = o.at - o.width / 2 - k, y = H - o.sill - o.height - k;
  return `<rect class="bd-drawing-frame" x="${x}" y="${y}" width="${o.width + 2 * k}" height="${o.height + (o.type === 'window' ? 2 * k : k)}"/>`;
}
// What only a square opening has, taken off one that is no longer square.
const offSquare = (o: EditOpening) => ({ ...(o.jambs && { jambs: false }), ...(o.awning && { awning: 0 }), ...((o.head === 'hood' || o.head === 'pediment') && { head: 'block' }) });
// A window's sill and lintel, and its shutters, drawn round it on the wall.
function trimsSvg(o: EditOpening, H: number) {
  const k = o.frame ? 3 : 0, B = TRIM.beyond;
  const r = (x: number, y: number, w: number, h: number) => `<rect class="bd-drawing-trim" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  let out = '';
  if (o.ledge) out += r(o.at - o.width / 2 - k - B, H - o.sill + k, o.width + 2 * (k + B), TRIM.ledge);
  const J = o.jambs ? HEAD.jamb : 0, over = overOf({ ...o, lintel: !!o.lintel, frame: !!o.frame, jambs: !!o.jambs });
  if (o.lintel && (o.shape ?? 'square') === 'square') {
    if (o.head === 'pediment') {
      const half = o.width / 2 + k + J + B, foot = H - o.sill - o.height - k;
      out += r(o.at - half, foot - HEAD.pediment, 2 * half, HEAD.pediment) + `<polygon class="bd-drawing-trim" points="${o.at - half},${foot - HEAD.pediment} ${o.at + half},${foot - HEAD.pediment} ${o.at},${foot - HEAD.pediment - HEAD.rise * half}"/>`;
    } else out += r(o.at - o.width / 2 - k - J - B, H - o.sill - o.height - k - over, o.width + 2 * (k + J + B), over);
  }
  if (J) for (const side of [-1, 1]) out += r(side < 0 ? o.at - o.width / 2 - k - J : o.at + o.width / 2 + k, H - o.sill - o.height - k, J, o.height + k);
  if (o.boxed) out += r(o.at - o.width / 2 - k, H - o.sill + k + boxUnder(o.ledge ? TRIM.ledge : 0) - BOX.high, o.width + 2 * k, BOX.high);
  if (o.shutters && o.shut) for (const side of [-1, 1]) out += r(side < 0 ? o.at - o.width / 2 : o.at, H - o.sill - o.height, o.width / 2, o.height);
  else if (o.shutters) for (const side of [-1, 1]) out += r(side < 0 ? o.at - o.width - k - TRIM.gap : o.at + o.width / 2 + k + TRIM.gap, H - o.sill - o.height, o.width / 2, o.height);
  return out;
};
const barsPath = (o: EditOpening, H: number) => {
  if (o.type !== 'window') return '';
  const x0 = o.at - o.width / 2, y0 = H - o.sill - o.height, lines: string[] = [];
  for (const [a, c] of lightsOf(o)) for (let j = 1; j < (o.across ?? 1); j++) lines.push(`M${o.at + a + (j * (c - a)) / o.across!} ${y0}V${y0 + o.height}`); // the loop runs only with panes
  for (const [a, c] of postsOf(o)) for (const u of [a, c]) lines.push(`M${o.at + u} ${y0}V${y0 + o.height}`);
  for (let j = 1; j < (o.up ?? 1); j++) lines.push(`M${x0} ${y0 + (j * o.height) / o.up!}H${x0 + o.width}`);
  return lines.length ? `<path class="bd-drawing-bars" d="${lines.join('')}"/>` : '';
};

/**
 * The plan's width and depth in Footprint: a shaped building's from its ground
 * outline, whatever storey is chosen (an upper one has no size of its own);
 * a rectangular one's from the storey chosen.
 */
export function planSize(b: EditBuilding, level: number) {
  if (b.kind === 'footprint') {
    const pts = footprintPoints(b);
    return [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  }
  const s = editStorey(b, level);
  return [s.width, s.depth];
}
/** The storey the size and wing handles change: a shaped building's ground floor, which carries its outline. */
export const sizeLevel = (b: EditBuilding, level: number) => (b.kind === 'footprint' ? 0 : level);

// The lightweight SVG preview never builds meshes while dragging. Release commits one edit.
export function createBuildingCanvas(host: HTMLElement, { getState, commit, onWall, onSection, error }: CanvasOptions) {
  let mode = 'wall', selected: number | null = null, drag: Drag | null = null, preview: Checked | null = null, valid = true;
  // In the footprint of a shaped building: the wall (by its index among all the
  // walls, the outline's first, then each courtyard's) or the corner chosen, { ring, k }.
  let edge: number | null = null, corner: { ring: number; k: number } | null = null;
  // The windows and doors chosen on the wall shown; `selected` is the last one clicked, whose sizes are shown.
  let chosen = new Set<number>();
  const number = (n: number) => Math.round(n * 10) / 10;
  // A preview is a building of the kind shown, checked.
  function state() { return { ...getState(), ...(preview ? { building: preview as unknown as EditBuilding } : {}) }; }
  // Drawn with the building's own thicknesses: its sills, lintels and frames as thick as set.
  function render() {
    withBuilding((state().building as { thickness?: Thickness }), renderAs);
  }
  function renderAs() {
    const { building: b, level, wall } = state();
    if (!['garage', 'footprint', 'sections'].includes(b.kind)) { host.innerHTML = '<p class="bd-hint">The drawing editor is available for rectangular and shaped buildings.</p>'; return; }
    const s = editStorey(b, level), walls = editWalls(b, level), current = walls.find(w => w.id === wall) ?? walls[0];
    const selectedOpening = s.openings[selected as number]?.wall === current.id ? s.openings[selected as number] : null; // null reads no opening
    if (!selectedOpening) selected = null;
    chosen = new Set([...chosen].filter((i) => s.openings[i]?.wall === current.id));
    if (selected !== null) chosen.add(selected);
    else if (chosen.size) selected = [...chosen].at(-1)!;
    const op = selectedOpening;
    const connected = b.kind === 'sections', plan = connected ? sectionPlan(b as unknown as ConnectedBuilding,level) : null;
    const elevation = connected ? sectionElevation(b as unknown as ConnectedBuilding,level,current.id) : null;
    const size = mode === 'plan' && !connected ? planSize(b, level) : null;
    // A connected building has its plan; any other, in the plan, its size.
    const W = mode === 'wall' ? current.length : connected ? plan!.max[0]-plan!.min[0] : size![0], H = mode === 'wall' ? elevation?.height ?? s.height : connected ? plan!.max[1]-plan!.min[1] : size![1];
    const margin = 24;
    const outline = b.kind === 'footprint' ? footprintPoints(b) : [[0, 0], [s.width, 0], [s.width, s.depth], [0, s.depth]];
    const shaped = b.kind === 'footprint';
    if (shaped) {
      const rings = footprintRings(b);
      if (edge !== null && edge >= footprintWalls(b).length) edge = null;
      if (corner !== null && (!rings[corner.ring] || corner.k >= rings[corner.ring].length)) corner = null;
    }
    const parts = mode === 'plan'
      ? connected ? plan!.html : shaped ? outlineHtml(b, outline) : `<polygon class="bd-drawing-wall" points="${outline.map(p => p.join(',')).join(' ')}"/><circle class="bd-shape-handle" data-shape="size" cx="${W}" cy="${H}" r="5"/><text x="${W / 2}" y="-9" text-anchor="middle">${number(W)} mm</text><text x="${W + 8}" y="${H / 2}">${number(H)} mm</text>${b.kind === 'footprint' && b.shape !== 'rectangle' ? `<circle class="bd-shape-handle" data-shape="wing" cx="${b.wing}" cy="${b.wing}" r="5"/><text x="${b.wing + 8}" y="${b.wing - 8}">Wing ${number(b.wing)} mm</text>` : ''}`
      : `${elevation?.html ?? `<rect class="bd-drawing-wall" width="${W}" height="${H}"/>`}${b.kind === 'garage' && level === 0 && wall === 'front' ? garageDoors(b as unknown as Building).map(d => `<rect class="bd-fixed-opening" x="${d.x}" y="${H - d.height}" width="${d.width}" height="${d.height}"/>`).join('') : ''}${s.openings.map((o, i) => o.wall !== current.id ? '' : `<g data-opening="${i}" class="bd-drawing-opening${chosen.has(i) ? ' selected' : ''}">${trimsSvg(o, H)}${o.frame && (o.shape ?? 'square') === 'square' ? framePath(o, H) : ''}${(o.shape ?? 'square') === 'square' ? '' : `<polygon class="bd-drawing-shape" points="${outlineOf(o).map(([a, z]) => (o.at + a) + ',' + (H - o.sill - z)).join(' ')}"/>`}<rect x="${o.at - o.width / 2}" y="${H - o.sill - o.height}" width="${o.width}" height="${o.height}"${(o.shape ?? 'square') === 'square' ? '' : ' style="fill:transparent;stroke:none"'}/>${o.frame || o.sash ? barsPath(o, H) : ''}<text x="${o.at}" y="${H - o.sill - o.height / 2}" text-anchor="middle">${i + 1}</text>${selected === i && chosen.size === 1 ? `<rect data-resize="${i}" class="bd-resize" x="${o.at + o.width / 2 - 3}" y="${H - o.sill - o.height - 3}" width="6" height="6"/>` : ''}</g>`).join('')}${(s.lettering ?? []).filter((l) => l.wall === current.id).map((l) => `<text class="bd-drawing-letters" x="${l.at}" y="${H - l.up}" style="font-size:${l.height}px" text-anchor="middle" dominant-baseline="central">${escText(l.text)}</text>`).join('')}<text x="${W / 2}" y="-9" text-anchor="middle">${current.name} · ${number(W)} × ${number(H)} mm</text>`;
    host.innerHTML = `<div class="bd-drawing-toolbar"><div class="bd-seg"><button type="button" data-canvas-mode="wall" aria-pressed="${mode === 'wall'}">Wall elevation</button><button type="button" data-canvas-mode="plan" aria-pressed="${mode === 'plan'}">Footprint</button></div><label>Wall <select data-canvas-wall>${walls.map(w => `<option value="${w.id}"${w.id === current.id ? ' selected' : ''}>${w.name} · ${number(w.length)} mm</option>`).join('')}</select></label><button type="button" data-canvas-add="window">Add window</button><button type="button" data-canvas-add="door">Add door</button></div>
      <p class="bd-hint">${mode === 'plan' && b.kind === 'footprint' ? 'Click a wall, of the outline or of a courtyard, to choose it and drag it in or out; its neighbours follow. Click a corner to cut it at 45°. A courtyard drawn so becomes a drawn courtyard. Hold Shift to snap to 5 mm. The round handles set the size and wing of an L, U or T; moving a wall makes it a drawn outline.' : mode === 'wall' ? 'Drag an opening to move it; drag its corner to resize. Arrow keys move the selected opening 1 mm; Shift moves 5 mm. Red outlines cannot be applied.' : connected ? 'Select a section in the plan. Drag its corner to resize; the orange handle slides it along its parent. Shared connections are shaded in elevation. Roof profiles are shown; openings stay below the eaves.' : 'Drag the round handles to change the overall size or wing width. Hold Shift to snap to 5 mm. Openings stay at their measured positions; invalid changes are not applied.'}</p>
      <svg class="bd-drawing${valid ? '' : ' invalid'}" tabindex="0" role="img" aria-label="${mode === 'wall' ? 'Wall elevation editor' : 'Building footprint editor'}" viewBox="${(mode === 'plan' && connected ? plan!.min[0] : 0)-margin} ${(mode === 'plan' && connected ? plan!.min[1] : 0)-margin} ${W + margin * 3} ${H + margin * 2}">${parts}</svg>
      <div class="bd-drawing-properties">${mode === 'plan' && b.kind === 'footprint' ? outlineTools(b, outline) : op ? `<strong>${op.type === 'door' ? 'Door' : 'Window'} ${selected! + 1}</strong>${[['at','Centre',op.at],['width','Width',op.width],['height','Height',op.height],...(op.type === 'window' ? [['sill','Sill',op.sill]] : [])].map(([key,label,value]) => `<label>${label} <input type="number" step="1" data-opening-field="${key}" value="${value}"> mm</label>`).join('')}<label><input type="checkbox" data-opening-frame${op.frame ? ' checked' : ''}> Frame</label>${op.type === 'window' ? `<label>Set back <select data-opening-choice="sash">${SASHES.map(([id, label]) => `<option value="${id}"${(op.sash ?? 'none') === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>` : ''}<label>Shape <select data-opening-choice="shape">${OPENING_SHAPES.filter(([id]) => op.type === 'window' || id !== 'round').map(([id, label]) => `<option value="${id}"${(op.shape ?? 'square') === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>${op.type === 'window' ? `<label><input type="checkbox" data-opening-flag="ledge"${op.ledge ? ' checked' : ''}> Sill</label>` : ''}<label><input type="checkbox" data-opening-flag="lintel"${op.lintel ? ' checked' : ''}> Lintel</label>${op.lintel ? `<label>Over it <select data-opening-choice="head">${HEADS.filter(([id]) => (op.shape ?? 'square') === 'square' || (id !== 'hood' && id !== 'pediment')).map(([id, label]) => `<option value="${id}"${(op.head ?? 'block') === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>` : ''}${op.type === 'door' && (op.shape ?? 'square') === 'square' ? `<label><input type="checkbox" data-opening-flag="jambs"${op.jambs ? ' checked' : ''}> Pilasters</label>` : ''}${op.type === 'window' && (op.shape ?? 'square') === 'square' ? `<label><input type="checkbox" data-opening-flag="shutters"${op.shutters ? ' checked' : ''}> Shutters</label>` : ''}${op.shutters ? `<label><input type="checkbox" data-opening-flag="shut"${op.shut ? ' checked' : ''}> Shutters closed</label>` + pickOf('shutterStyle', 'Shutters', SHUTTER_STYLES, op.shutterStyle) + pickOf('shutterColour', 'Colour of the shutters', [['doors', 'As the doors'], ...paintMenu(PAINTS)], op.shutterColour) : ''}${op.type === 'window' ? `<label><input type="checkbox" data-opening-flag="boxed"${op.boxed ? ' checked' : ''}> Window box</label>` : ''}${op.boxed ? pickOf('flowers', 'Plants', BOX_FLOWERS, op.flowers) + pickOf('boxColour', 'Colour of the box', paintMenu(PAINTS), op.boxColour) : ''}${op.type === 'door' ? `<label>Door <select data-opening-choice="leaf">${DOOR_LEAVES.map(([id, label]) => `<option value="${id}"${(op.leaf ?? 'open') === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>${(op.leaf ?? 'open') !== 'open' ? pickOf('handle', 'Handle', HANDLES, op.handle) : ''}${b.kind === 'garage' && (op.leaf ?? 'open') !== 'open' && (op.shape ?? 'square') === 'square' ? `<label><input type="checkbox" data-opening-flag="swing"${op.swing ? ' checked' : ''}> Swings</label>` : ''}` : ''}${op.type === 'window' && (op.frame || op.sash) && (op.shape ?? 'square') === 'square' ? `<label>Windows in one frame <input type="number" step="1" min="1" max="${GROUP.most}" data-opening-field="group" value="${op.group ?? 1}"></label>` : ''}${op.type === 'window' && (op.frame || op.sash) ? [['across','Panes across',op.across ?? 1],['up','Panes up',op.up ?? 1]].map(([key,label,value]) => `<label>${label} <input type="number" step="1" min="1" max="6" data-opening-field="${key}" value="${value}"></label>`).join('') : ''}${groupTools(walls, current)}<label>Row count <input type="number" data-repeat-count min="2" max="16" value="3"></label><label>Gap <input type="number" data-repeat-gap min="6" value="10"> mm</label><button type="button" data-canvas-repeat>Repeat to the right</button>` : '<span>Select an opening to resize it, remove it or repeat it. Shift-click to choose several.</span>'}<button type="button" data-canvas-align="top">Align window tops</button><button type="button" data-canvas-align="bottom">Align window sills</button></div>`;
  }
  // What can be done to the windows and doors chosen, together.
  function groupTools(walls: EditWall[], current: EditWall) {
    const n = chosen.size, others = walls.filter((w) => w.id !== current.id);
    return `<span class="bd-chosen">${n} chosen</span><button type="button" data-canvas-group="mirror">Mirror across the wall</button><button type="button" data-canvas-group="space">Space evenly</button><button type="button" data-canvas-group="centre">Centre on the wall</button>${others.length ? `<label>Copy to <select data-canvas-copy-to>${others.map((w) => `<option value="${w.id}">${w.name}</option>`).join('')}</select></label><button type="button" data-canvas-group="copy">Copy</button>` : ''}<button type="button" data-canvas-group="all">Choose all on this wall</button><button type="button" data-canvas-delete>Remove ${n > 1 ? 'the ' + n : 'selected'}</button>`;
  }
  // The outline: each wall a line to pick and drag, each corner a dot; the size and wing handles for an L, U or T.
  function outlineHtml(b: EditBuilding, pts: readonly (readonly number[])[]) {
    // Every wall of every ring a line to pick and drag, numbered round its ring; every corner a dot.
    const rings = footprintRings(b);
    const walls = footprintWalls(b).map((w, g) => `<line class="bd-edge${edge === g ? ' selected' : ''}" data-shape="edge" data-edge="${g}" x1="${w.a[0]}" y1="${w.a[1]}" x2="${w.end[0]}" y2="${w.end[1]}"/><text class="bd-edge-name" x="${(w.a[0] + w.end[0]) / 2}" y="${(w.a[1] + w.end[1]) / 2}" text-anchor="middle">${w.index + 1}</text>`).join('');
    const corners = rings.flatMap((r, ring) => r.map((p, k) => `<circle class="bd-corner${corner?.ring === ring && corner.k === k ? ' selected' : ''}" data-corner="${k}" data-ring="${ring}" cx="${p[0]}" cy="${p[1]}" r="3.5"/>`)).join('');
    const handles = b.shape === 'custom' ? '' : `<circle class="bd-shape-handle" data-shape="size" cx="${b.width}" cy="${b.depth}" r="5"/>${b.shape !== 'rectangle' ? `<circle class="bd-shape-handle" data-shape="wing" cx="${b.wing}" cy="${b.wing}" r="5"/>` : ''}`;
    // The courtyards, open in the middle.
    const courts = rings.slice(1).map((r, k) => {
      const cx = r.reduce((t, p) => t + p[0], 0) / r.length, cy = r.reduce((t, p) => t + p[1], 0) / r.length;
      return `<polygon class="bd-drawing-court" points="${r.map((p) => p.join(',')).join(' ')}"/><text class="bd-edge-name" x="${cx}" y="${cy}" text-anchor="middle">Courtyard ${k + 1}</text>`;
    }).join('');
    return `<polygon class="bd-drawing-wall" points="${pts.map((p) => p.join(',')).join(' ')}"/>${courts}${walls}${corners}${handles}<text x="${b.width / 2}" y="-9" text-anchor="middle">${number(b.width)} × ${number(b.depth)} mm</text>`;
  }
  function outlineTools(b: EditBuilding, pts: readonly (readonly number[])[]) {
    if (edge !== null) {
      const w = footprintWalls(b)[edge];
      return `<strong>${w.name} · ${number(w.length)} mm</strong><label>Out by <input type="number" step="1" data-outline-depth value="${BAY.depth}"> mm</label><button type="button" data-outline="bay">Pull out a bay</button><button type="button" data-outline="recess">Push in a recess</button><button type="button" data-outline="out">Move the wall out</button><button type="button" data-outline="in">Move the wall in</button><label>Bulge <input type="number" step="1" data-outline-bulge value="${BAY.bulge}"> mm</label><label>in <input type="number" step="1" min="2" max="16" data-outline-facets value="${BAY.facets}"> walls</label><button type="button" data-outline="curve">Curve the wall</button>`;
    }
    if (corner !== null) return `<strong>${corner.ring ? 'Courtyard ' + corner.ring + ', corner ' : 'Corner '}${corner.k + 1}</strong><label>Cut <input type="number" step="1" data-outline-cut value="${BAY.chamfer}"> mm</label><button type="button" data-outline="chamfer">Cut the corner</button>`;
    return `<span>Click a wall or a corner of the outline or of a courtyard.</span><span>${pts.length} walls</span>`;
  }
  function apply(next: Checked) { preview = null; valid = true; const focusCanvas = host.contains(document.activeElement) && !document.activeElement!.matches('input,select'); return commit(next).then(() => { if (focusCanvas) host.querySelector('svg')?.focus(); }).catch(e => error(e.message)); }
  function act(fn: () => Checked): Promise<void> | void { try { return apply(fn()); } catch (e) { error((e as Error).message); } }
  host.addEventListener('click', e => {
    const section = (e.target as Element).closest<HTMLElement>('[data-select-section]');
    if (section && !(e.target as Element).hasAttribute('data-shape')) { selected = null; onSection?.(Number(section.dataset.selectSection)); return; }
    const dot = (e.target as Element).closest<HTMLElement>('[data-corner]');
    if (dot) { corner = { ring: Number(dot.dataset.ring ?? 0), k: Number(dot.dataset.corner) }; edge = null; render(); return; }
    const t = (e.target as Element).closest('button'); if (!t) return;
    const { building: b, level, wall } = getState();
    if (t.dataset.outline) {
      const w = edge !== null && footprintWalls(b)[edge]?.id, by = Number(host.querySelector<HTMLInputElement>('[data-outline-depth]')?.value), cut = Number(host.querySelector<HTMLInputElement>('[data-outline-cut]')?.value);
      const kind = t.dataset.outline;
      let next;
      const bulge = Number(host.querySelector<HTMLInputElement>('[data-outline-bulge]')?.value), facets = Number(host.querySelector<HTMLInputElement>('[data-outline-facets]')?.value);
      // The outline tools show for a shaped building; no wall chosen (false) is refused as no wall.
      // The cut button shows only with a corner chosen.
      try { next = kind === 'chamfer' ? chamferCorner(b as unknown as Footprint, corner!.k, cut, corner!.ring) : kind === 'curve' ? curveWall(b as unknown as Footprint, w as string, bulge, facets) : kind === 'bay' || kind === 'recess' ? addBay(b as unknown as Footprint, w as string, kind === 'bay' ? by : -by) : moveWall(b as unknown as Footprint, w as string, kind === 'out' ? by : -by); }
      catch (err) { error((err as Error).message); return; }
      // A bay's face is its third wall, chosen next to drag it further; a cut corner, its new wall.
      if (kind === 'bay' || kind === 'recess') edge! += 2; // addBay() needed a wall chosen
      // The cut corner's new wall: the wall that started there, among all the walls.
      if (kind === 'chamfer') { edge = footprintWalls(b).findIndex((x) => x.ring === corner!.ring) + corner!.k; corner = null; }
      apply(next);
      return;
    }
    if (t.dataset.canvasMode) { mode = t.dataset.canvasMode; render(); }
    else if (t.dataset.canvasAdd) act(() => placeOpening(b, level, wall, t.dataset.canvasAdd));
    else if (t.hasAttribute('data-canvas-repeat')) act(() => repeatOpening(b, level, selected!, Number(host.querySelector<HTMLInputElement>('[data-repeat-count]')!.value), Number(host.querySelector<HTMLInputElement>('[data-repeat-gap]')!.value))); // shown with an opening selected
    else if (t.hasAttribute('data-canvas-delete')) { const gone = [...chosen]; chosen = new Set(); selected = null; act(() => removeOpenings(b, level, gone)); }
    else if (t.dataset.canvasGroup === 'all') { const s = editStorey(b, level); chosen = new Set(s.openings.map((o, i) => (o.wall === wall ? i : -1)).filter((i) => i >= 0)); selected = [...chosen].at(-1) ?? null; render(); }
    else if (t.dataset.canvasGroup) {
      const list = [...chosen], g = t.dataset.canvasGroup;
      act(() => g === 'mirror' ? mirrorOpenings(b, level, list) : g === 'space' ? spaceOpenings(b, level, list) : g === 'centre' ? centreOpenings(b, level, list) : copyOpenings(b, level, list, host.querySelector<HTMLSelectElement>('[data-canvas-copy-to]')!.value));
    }
    else if (t.dataset.canvasAlign) act(() => alignOpenings(b, level, wall, t.dataset.canvasAlign!));
  });
  host.addEventListener('change', e => {
    const { building: b, level } = getState();
    // The opening fields show with an opening selected.
    if ((e.target as HTMLInputElement).hasAttribute('data-canvas-wall')) { selected = null; chosen = new Set(); onWall((e.target as HTMLInputElement).value); render(); }
    // A frame off takes its panes with it: they need its bars.
    else if ((e.target as HTMLInputElement).hasAttribute('data-opening-frame')) act(() => changeOpening(b, level, selected!, (e.target as HTMLInputElement).checked ? { frame: true } : { frame: false, ...(editStorey(b, level).openings[selected!].type === 'window' && !editStorey(b, level).openings[selected!].sash && { across: 1, up: 1, group: undefined }) }));
    else if ((e.target as HTMLInputElement).dataset.openingChoice) {
      const key = (e.target as HTMLInputElement).dataset.openingChoice, value = (e.target as HTMLInputElement).value;
      // An open doorway or an arched one has no leaf to swing.
      const stops = (key === 'leaf' && value === 'open') || (key === 'shape' && value !== 'square');
      act(() => changeOpening(b, level, selected!, { [key!]: value, ...(stops && { swing: false }), ...(key === 'shape' && value !== 'square' && { group: undefined }), ...(key === 'shape' && value !== 'square' && offSquare(editStorey(b, level).openings[selected!])) }));
    }
    else if ((e.target as HTMLInputElement).dataset.openingFlag) {
      const key = (e.target as HTMLInputElement).dataset.openingFlag!, on = (e.target as HTMLInputElement).checked;
      // Without its shutters there is nothing to close.
      act(() => changeOpening(b, level, selected!, { [key]: on, ...(key === 'shutters' && !on && { shut: false }) }));
    }
    else if ((e.target as HTMLInputElement).dataset.openingField) act(() => changeOpening(b, level, selected!, { [(e.target as HTMLInputElement).dataset.openingField!]: (e.target as HTMLInputElement).value === '' ? NaN : Number((e.target as HTMLInputElement).value) }));
  });
  // The drawing is on the page while it is clicked, so it has a screen matrix.
  const point = (e: PointerEvent, svg: SVGSVGElement) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM()!.inverse()); };
  host.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const opening = (e.target as Element).closest<HTMLElement>('[data-opening]'), shape = (e.target as Element).closest<HTMLElement>('[data-shape]'), svg = (e.target as Element).closest<SVGSVGElement>('svg');
    if (!svg || (!opening && !shape)) return;
    e.preventDefault();
    const p = point(e, svg), snapshot = structuredClone(getState());
    if (opening) {
      const i = Number(opening.dataset.opening);
      // Shift- or Ctrl-click adds one to those chosen, or takes it away; a click alone chooses it, or keeps the group to drag.
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        if (chosen.has(i) && chosen.size > 1) { chosen.delete(i); selected = [...chosen].at(-1)!; drag = null; render(); return; }
        chosen.add(i);
      } else if (!chosen.has(i)) chosen = new Set([i]);
      selected = i;
    }
    if (shape?.dataset.shape === 'edge') { edge = Number(shape.dataset.edge); corner = null; onWall?.(footprintWalls(snapshot.building)[edge]?.id); }
    drag = { ...snapshot, start: p, index: selected, group: opening && chosen.size > 1 ? [...chosen] : null, adding: e.shiftKey || e.ctrlKey || e.metaKey, edge, resize: (e.target as Element).hasAttribute('data-resize'), shape: shape?.dataset.shape, matrix: svg.getScreenCTM()!.inverse(), moved: false };
    host.setPointerCapture(e.pointerId); render();
  });
  host.addEventListener('pointermove', e => {
    if (!drag) return;
    // A drag is on the drawing.
    const svg = host.querySelector('svg')!, p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(drag.matrix), snap = (n: number) => Math.round(n / (e.shiftKey ? 5 : 1)) * (e.shiftKey ? 5 : 1);
    const dx = q.x - drag.start.x, dy = q.y - drag.start.y;
    drag.moved ||= Math.abs(dx) + Math.abs(dy) > 0.5;
    const b = drag.building, s = editStorey(b, drag.level);
    let next;
    if (drag.shape === 'edge') {
      // Out along the wall's outward normal, as far as the pointer went that way.
      // A wall drag has its wall.
      const w = footprintWalls(b)[drag.edge!], by = snap(-(dx * w.inward[0] + dy * w.inward[1]));
      try { preview = by ? moveWall(b as unknown as Footprint, w.id, by) : null; valid = true; error(''); }
      catch (err) { valid = false; error((err as Error).message); preview = null; }
      render();
      return;
    } else if (drag.shape) {
      const connected = b.kind === 'sections', level = drag.shape === 'offset' ? drag.level : sizeLevel(b, drag.level), g = editStorey(b, level);
      const patch = drag.shape === 'offset' ? {offset:snap(s.offset!+(['front','back'].includes(s.side!)?dx:dy))} : drag.shape === 'wing' ? { wing: snap(b.wing + dx) } : { width: snap(g.width + (connected && g.parent && g.side==='left'?-dx:dx)), depth: snap(g.depth + (connected && g.parent && g.side==='front'?-dy:dy)) };
      next = patchStorey(b, level, patch);
    } else if (drag.group && !drag.resize) {
      // The chosen ones together, by whole millimetres (Shift: 5).
      try { preview = moveOpenings(b, drag.level, drag.group, snap(dx), snap(-dy)); valid = true; error(''); }
      catch (err) { valid = false; error((err as Error).message); preview = null; }
      render();
      return;
    } else {
      // A drag of one opening has its index.
      const o = s.openings[drag.index!];
      const patch = drag.resize ? { width: snap(o.width + dx), at: number(o.at + snap(dx) / 2), height: snap(o.height - dy) } : { at: snap(o.at + dx), ...(o.type === 'window' ? { sill: snap(o.sill - dy) } : {}) };
      next = patchStorey(b, drag.level, { openings: s.openings.map((o, i) => i === drag!.index ? { ...o, ...patch } : o) });
    }
    try { preview = validateBuilding(next); valid = true; error(''); }
    catch (err) { valid = false; error((err as Error).message); preview = null; }
    render();
  });
  host.addEventListener('pointerup', e => {
    if (!drag) return;
    const next = preview, changed = drag.moved;
    // A click on one of a group, not dragged and not adding to it, chooses that one alone.
    if (!changed && drag.group && !drag.adding) chosen = new Set([drag.index!]); // a group was clicked on one of it
    drag = null; preview = null;
    if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
    if (changed && valid && next) apply(next); else { valid = true; render(); }
    host.querySelector('svg')?.focus();
  });
  function cancel() { drag = null; preview = null; valid = true; render(); }
  host.addEventListener('pointercancel', cancel);
  host.addEventListener('lostpointercapture', () => { if (drag) cancel(); });
  host.addEventListener('keydown', e => {
    if ((e.target as Element).matches('input,select')) return;
    if (e.key === 'Escape') { cancel(); return; }
    if (mode !== 'wall' || selected === null || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Delete'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const { building: b, level } = getState(), s = editStorey(b, level), o = s.openings[selected], step = e.shiftKey ? 5 : 1;
    if (!o) return;
    // The keys move, or remove, all those chosen.
    const list = [...chosen];
    if (e.key === 'Delete') { chosen = new Set(); selected = null; act(() => removeOpenings(b, level, list)); return; }
    act(() => moveOpenings(b, level, list, e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0));
  });
  // The plan (its footprint) or a wall's elevation, as its own buttons do.
  function setMode(next: string) { mode = next === 'plan' ? 'plan' : 'wall'; selected = null; chosen = new Set(); render(); }
  return { render, cancel, setMode };
}
