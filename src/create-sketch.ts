import './create-sketch.css';
import { helpPill } from './help-pill.ts';
import { esc, icon, sect } from './ui.ts';
import { editArt, type EditArt } from './edit-art.ts';
import { sketchCanvas } from './create-sketch-canvas.ts';
import {
  defaultSketchGrid,
  exactGridPitch,
  gridAxisAngle,
  planeToGrid,
  resolveSketchGrid,
} from './sketch-grid.ts';
import {
  sketchEntityInGrid,
  sketchEntityOnPlane,
} from './sketch-grid-entities.ts';
import {
  importSketchDrawing,
  sketchElementPath,
  sketchPaths,
  validateSketch,
} from './create-sketch-data.ts';
import type { ShapeEntity, SketchEntity } from './create-sketch-data.ts';
import type { SketchGrid, SketchGridConfig } from './sketch-grid.ts';
import type { Vec2 } from './types.ts';

/** A sketch as a design keeps it. */
export interface SavedSketch {
  entities: SketchEntity[];
  grid?: SketchGridConfig;
  plane?: string;
  offset?: number;
  name?: string;
}
/** What editSketch() is opened with. */
export interface EditSketchOptions {
  sketch?: SavedSketch | null;
  grid?: SketchGridConfig;
  referenceLoops?: Vec2[][];
  planeLabel?: string;
  title?: string;
  importFirst?: boolean;
  error?: string;
  plane?: string;
  offset?: number;
  name?: string;
  hasFace?: boolean;
  /**
   * Drawn in place, not in a window: the tools over `panel` and the drawing over `view`, the 3D view, which
   * `follow` turns to look straight at the workplane, `scale` pixels to the millimetre, with the sketch point
   * `centre` at the page point `at`.
   */
  inPlace?: {
    panel: HTMLElement;
    view: HTMLElement;
    follow(plane: string, offset: number, scale: number, centre: Vec2, at: { x: number; y: number }): void;
  };
}
/** One undo step. */
interface Snapshot {
  entities: SketchEntity[];
  gridConfig: SketchGridConfig;
  plane: string;
}
/** An element while its fields are read back from the form. */
interface EditedEntity {
  type: SketchEntity['type'];
  points?: Vec2[];
  closed?: boolean;
  [key: string]: unknown;
}

const TOOL_ART: Record<string, EditArt> = { select: 'select', line: 'line', arc: 'arc', rectangle: 'rect', circle: 'circ', slot: 'slot', lProfile: 'ell' };
const names: Record<string, string> = {
  select: 'Select',
  line: 'Line',
  arc: 'Arc',
  rectangle: 'Rectangle',
  circle: 'Circle',
  slot: 'Slot',
  lProfile: 'L-profile',
  path: 'Path',
};
const hints: Record<string, string> = {
  select: 'Click a line or shape to change its sizes.',
  line: 'Click the start and end. Continue clicking to join segments. Enter ends the chain.',
  arc: 'Click the start, a point on the arc, and the end.',
  rectangle:
    'Click opposite corners, or enter the lower-left corner and dimensions.',
  circle: 'Click the centre, then a point on the circumference.',
  slot: 'Click the centre, then a tip to set the length and direction.',
  lProfile:
    'Set the two leg lengths and wall thickness, then click the outside corner.',
};
const defaults: Record<string, object> = {
  line: {
    points: [
      [0, 0],
      [20, 0],
    ],
  },
  arc: {
    points: [
      [0, 0],
      [10, 10],
      [20, 0],
    ],
  },
  rectangle: { x: 0, y: 0, width: 30, height: 18 },
  circle: { x: 0, y: 0, diameter: 12 },
  slot: { x: 0, y: 0, length: 24, width: 6, angle: 0 },
  lProfile: { x: 0, y: 0, width: 40, height: 30, thickness: 4 },
};
const template = (type: string) => ({ type, ...structuredClone(defaults[type]) });
const fields: Record<string, string[][]> = {
  rectangle: [
    ['x', 'Corner X'],
    ['y', 'Corner Y'],
    ['width', 'Width'],
    ['height', 'Height'],
    ['angle', 'Angle', '°'],
  ],
  circle: [
    ['x', 'Centre X'],
    ['y', 'Centre Y'],
    ['diameter', 'Diameter'],
  ],
  slot: [
    ['x', 'Centre X'],
    ['y', 'Centre Y'],
    ['length', 'Tip-to-tip length'],
    ['width', 'Width'],
    ['angle', 'Angle', '°'],
  ],
  lProfile: [
    ['x', 'Corner X'],
    ['y', 'Corner Y'],
    ['width', 'Horizontal leg'],
    ['height', 'Vertical leg'],
    ['thickness', 'Wall thickness'],
    ['angle', 'Angle', '°'],
  ],
};
const display = (n: number) => String(Number(n.toPrecision(12)));
const labelShape = (e: SketchEntity, i: number) =>
  (e.type === 'path'
    ? e.closed
      ? 'Closed outline'
      : 'Open path'
    : names[e.type]) +
  ' ' +
  (i + 1);
const near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8;

// Only the shapes read the draft, and each of them has one.
function drawn(tool: string, points: Vec2[], draft: ShapeEntity | null) {
  const [a, b, c] = points;
  if (!a) return null;
  if (tool === 'lProfile') return { ...draft, x: a[0], y: a[1] };
  if (!b || near(a, b)) return null;
  if (tool === 'line') return { type: tool, points: [a, b] };
  if (tool === 'arc') return c ? { type: tool, points: [a, b, c] } : null;
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  if (tool === 'rectangle') {
    const angle = ((draft!.angle ?? 0) * Math.PI) / 180;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const u = dx * c + dy * s,
      v = -dx * s + dy * c,
      left = Math.min(0, u),
      bottom = Math.min(0, v);
    return {
      type: tool,
      x: a[0] + c * left - s * bottom,
      y: a[1] + s * left + c * bottom,
      width: Math.abs(u),
      height: Math.abs(v),
      ...(draft!.angle ? { angle: draft!.angle } : {}),
    };
  }
  if (tool === 'circle')
    return { type: tool, x: a[0], y: a[1], diameter: 2 * Math.hypot(dx, dy) };
  if (tool === 'slot')
    return {
      ...draft,
      x: a[0],
      y: a[1],
      length: 2 * Math.hypot(dx, dy),
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    };
  return null;
}

function numberField(key: string, label: string, value: number, unit = 'mm') {
  return (
    '<label class="field"><span>' +
    esc(label) +
    '</span><span class="input-wrap"><input type="number" step="any" data-key="' +
    key +
    '" value="' +
    esc(display(value)) +
    '"><small>' +
    unit +
    '</small></span></label>'
  );
}

export async function editSketch({
  sketch,
  grid: savedGrid = sketch?.grid,
  referenceLoops = [],
  planeLabel = 'Selected face',
  title = 'Edit sketch',
  importFirst = false,
  error = '',
  plane = sketch?.plane ?? 'xy',
  offset = sketch?.offset ?? 0,
  name = sketch?.name ?? 'Sketch',
  hasFace = false,
  inPlace,
}: EditSketchOptions = {}): Promise<SavedSketch | null> {
  const dialog = document.createElement('dialog');
  dialog.className = 'create-sketch work-screen' + (inPlace ? ' in-place' : '');
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML =
    '<header><h2>' +
    esc(title) +
    '</h2>' +
    helpPill('sketch') +
    '<button type="button" data-sk-cancel aria-label="Close sketch">×</button></header>' +
    '<div class="sk-layout"><aside class="friendly"><div class="property-scroll">' +
    sect(
      'Draw',
      '<div class="pick pick-pictures sk-tools" role="group" aria-label="Sketch tools" style="--across:4">' +
        Object.entries(names)
          .filter(([key]) => key !== 'path')
          .map(([key, label]) => '<button type="button" data-sk-tool="' + key + '">' + editArt(TOOL_ART[key]) + '<span>' + label + '</span></button>')
          .join('') +
        '<button type="button" data-sk-import>' + editArt('svg') + '<span>SVG or DXF</span></button></div><input type="file" data-sk-file accept=".svg,.dxf" hidden>' +
        '<p class="hint" data-sk-hint></p>' +
        '<button type="button" class="secondary full" data-sk-project>Use the outline of the face</button>' +
        '<label class="field sk-element-list"><span>Shape to change</span><select data-sk-list></select></label>' +
        '<label class="field" data-sk-jump-label hidden><span>Shape number</span><span class="input-wrap"><input type="number" data-sk-jump min="1" step="1"></span></label>',
    ) +
    '<section data-sk-properties></section>' +
    sect(
      'Squares',
      '<label class="field"><span>Size of a square</span><span class="input-wrap"><input type="number" data-sk-grid min=".001" step="any" list="sk-pitches"><small>mm</small></span></label><datalist id="sk-pitches"><option value="1"></option><option value="2"></option><option value="5"></option><option value="10"></option><option value="20"></option></datalist>' +
        '<label class="check"><input type="checkbox" data-sk-snap>Snap to the squares</label>' +
        '<label class="check"><input type="checkbox" data-sk-visible>Show the squares</label>' +
        '<label class="field"><span>Start from</span><select data-sk-placement><option value="balanced">The middle of the face</option><option value="corner">The lower-left corner</option><option value="workplane">The zero of the design</option><option value="custom">A point you pick</option></select></label>' +
        '<div class="sk-grid-tools"><button type="button" class="secondary" data-sk-zero aria-pressed="false">Pick zero</button><button type="button" class="secondary" data-sk-align aria-pressed="false">Line up with an edge</button><button type="button" class="secondary" data-sk-reverse title="Turn the X direction round">Turn X round</button><button type="button" class="secondary" data-sk-exact>Fit whole squares</button></div>' +
        '<div class="hint" data-sk-grid-info aria-live="polite"></div>',
    ) +
    sect(
      'Name and place',
      '<label class="field"><span>Name</span><input data-sk-name maxlength="120"></label><label class="field"><span>Drawn on</span><select data-sk-plane><option value="xy">The plate, from above</option><option value="xz">Upright, from the front</option><option value="yz">Upright, from the side</option>' +
        (hasFace || plane === 'face' ? '<option value="face">' + esc(planeLabel) + '</option>' : '') +
        '</select></label><label class="field"><span>Away from it by</span><span class="input-wrap"><input data-sk-offset type="number" step="any"><small>mm</small></span></label>',
    ) +
    '</div><footer class="property-commit"><div class="sk-status" role="status" data-sk-status></div><div class="form-actions"><button type="button" class="secondary" data-sk-undo title="Undo" aria-label="Undo">' + icon('undo') + '</button><button type="button" class="secondary" data-sk-redo title="Redo" aria-label="Redo">' + icon('redo') + '</button>' +
    '<button type="button" class="secondary" data-sk-cancel>Cancel</button><button type="button" class="primary" data-sk-finish>Finish</button></div></footer></aside>' +
    '<div class="sk-view"><canvas tabindex="0" aria-label="Sketch workplane"></canvas><div class="sk-viewfooter"><span data-sk-position></span><span data-sk-density hidden></span><span>Middle-drag to pan · Scroll to zoom</span><button type="button" class="secondary" data-sk-fit>Fit</button></div></div></div>';
  for (const box of dialog.querySelectorAll('details')) box.classList.add('sect');
  for (const box of dialog.querySelectorAll('label.check input')) box.setAttribute('role', 'switch');
  document.body.append(dialog);
  // Every element asked for is in the markup above.
  const $ = <E extends Element = HTMLInputElement>(selector: string) => dialog.querySelector<E>(selector)!;
  const canvas = $<HTMLCanvasElement>('canvas'),
    list = $<HTMLSelectElement>('[data-sk-list]'),
    panel = $<HTMLElement>('[data-sk-properties]'),
    status = $('[data-sk-status]'),
    finish = $('[data-sk-finish]');
  const nameInput = $('[data-sk-name]'),
    planeInput = $<HTMLSelectElement>('[data-sk-plane]'),
    offsetInput = $('[data-sk-offset]'),
    gridInput = $('[data-sk-grid]'),
    snap = $('[data-sk-snap]'),
    gridPlacement = $<HTMLSelectElement>('[data-sk-placement]'),
    gridVisible = $('[data-sk-visible]');
  planeInput.value = plane;
  offsetInput.value = offset as unknown as string;
  nameInput.value = name;
  let entities: SketchEntity[] = structuredClone(sketch?.entities ?? []),
    selected = -1,
    tool = 'select',
    draft: SketchEntity | null = null,
    pending: Vec2[] = [],
    cursor: Vec2 | null = null;
  let undo: Snapshot[] = [],
    redo: Snapshot[] = [],
    result: SavedSketch | null = null,
    currentVertex = 0,
    invalid = '',
    summary = '',
    editStart: Snapshot | null = null,
    closed = false,
    chainStart: Vec2 | null = null;
  let view: ReturnType<typeof sketchCanvas>,
    contours: ReturnType<typeof sketchPaths>,
    pickGrid: string | null = null,
    gridResolved: SketchGrid,
    gridSource: SketchGridConfig | undefined,
    gridRefs: Vec2[][] | undefined;
  const emptyRefs: Vec2[][] = [];
  const activeRefs = () =>
    planeInput.value === 'face' ? referenceLoops : emptyRefs;
  let gridConfig = savedGrid ?? defaultSketchGrid(activeRefs());
  let gridInputInvalid = false;
  const planeGrids = new Map<string, SketchGridConfig>();
  const snapshot = (): Snapshot => ({ entities, gridConfig, plane: planeInput.value });
  const active = () => (selected >= 0 ? entities[selected] : draft);
  const history = (snapshot: Snapshot) => {
    undo.push(snapshot);
    if (undo.length > 50) undo.shift();
    redo = [];
  };
  function backup() {
    if (editStart && editStart.entities !== entities) history(editStart);
    editStart = null;
  }
  function saveEntities(next: SketchEntity[]) {
    backup();
    history(snapshot());
    entities = next;
  }
  function updateGrid(writePitch = true) {
    const refs = activeRefs();
    if (gridSource !== gridConfig || gridRefs !== refs) {
      gridResolved = resolveSketchGrid(gridConfig, refs);
      gridSource = gridConfig;
      gridRefs = refs;
    }
    if (writePitch) {
      gridInput.value = display(gridConfig.pitch);
      gridInputInvalid = false;
    }
    snap.checked = gridConfig.snap;
    gridVisible.checked = gridConfig.visible;
    gridPlacement.value = gridConfig.placement;
    const bounded = !!activeRefs().length;
    for (const opt of gridPlacement.options)
      opt.disabled = !bounded && ['corner', 'balanced'].includes(opt.value);
    $('[data-sk-exact]').hidden = !bounded;
    $('[data-sk-zero]').setAttribute(
      'aria-pressed',
      String(pickGrid === 'origin'),
    );
    $('[data-sk-align]').setAttribute(
      'aria-pressed',
      String(pickGrid === 'axis'),
    );
    const summary = $('[data-sk-grid-info]');
    if (pickGrid === 'origin')
      summary.textContent =
        'Click a hole rim or centre, a corner, or a point for zero. Alt-click for a free point.';
    else if (pickGrid === 'axis')
      summary.textContent =
        'Click a straight edge to set +X. Reverse X flips its direction.';
    else {
      const { columns, rows, margins } = gridResolved;
      const angle = Number((gridConfig.angle % 360).toFixed(3));
      const mm = (n: number) => Number(n.toFixed(4));
      const marginsText = !bounded
        ? ''
        : gridConfig.placement === 'balanced'
          ? ' · Edge margins ' +
            mm(margins[0]) +
            ' mm X, ' +
            mm(margins[1]) +
            ' mm Y'
          : gridConfig.placement === 'corner'
            ? ' · Remaining ' +
              mm(margins[2]) +
              ' mm X, ' +
              mm(margins[3]) +
              ' mm Y'
            : '';
      summary.textContent =
        (bounded
          ? columns +
            ' × ' +
            rows +
            ' whole squares in face bounds' +
            marginsText +
            ' · '
          : '') +
        '+X at ' +
        angle +
        '°';
    }
    canvas.style.cursor =
      pickGrid || tool !== 'select' ? 'crosshair' : 'default';
    view?.request();
  }
  function setGrid(next: Partial<SketchGridConfig>, { writePitch = true, record = true } = {}) {
    backup();
    if (record) history(snapshot());
    const localDraft = draft && sketchEntityInGrid(draft, gridResolved);
    gridConfig = { ...gridConfig, ...next };
    pickGrid = null;
    updateGrid(writePitch);
    if (localDraft) draft = sketchEntityOnPlane(localDraft, gridResolved);
    if (cursor) refreshGuide(cursor);
    properties();
    updateStatus();
  }
  function pickDatum(mode: string) {
    if (invalid || gridInputInvalid) {
      updateStatus();
      return;
    }
    pickGrid = pickGrid === mode ? null : mode;
    pending = [];
    chainStart = null;
    view.guide(null, null);
    updateGrid(false);
  }
  function updateStatus(extra = '') {
    const configError = !nameInput.value.trim()
      ? 'Give the sketch a name.'
      : gridInputInvalid
        ? 'Enter a finite square size of at least 0.001 mm.'
        : !Number.isFinite(offsetInput.valueAsNumber)
          ? 'Enter a plane offset in millimetres.'
          : '';
    status.textContent =
      invalid ||
      configError ||
      extra ||
      summary ||
      'Draw a shape or import a vector outline.';
    status.classList.toggle('sk-error', Boolean(invalid || configError));
    finish.disabled = !!(invalid || configError) || !entities.length;
    $('[data-sk-undo]').disabled = !undo.length && !editStart;
    $('[data-sk-redo]').disabled = !redo.length;
    $('[data-sk-project]').hidden = !activeRefs().length;
  }
  function info() {
    summary = '';
    if (entities.length) {
      const { loops, paths } = contours;
      const label = (n: number, s: string) => n + ' ' + s + (n === 1 ? '' : 's');
      summary =
        label(loops.length, 'closed outline') +
        ' · ' +
        label(paths.length, 'open path');
    }
    updateStatus();
  }
  function model() {
    contours = entities.length
      ? sketchPaths({ entities })
      : { loops: [], paths: [] };
    view.data(entities, activeRefs(), selected, contours.loops);
    // A large vector drawing can contain thousands of disconnected outlines.
    // Keep the element picker small, with numerical access to every element.
    const first = Math.max(0, selected - 75),
      last = Math.min(entities.length, first + 150);
    list.innerHTML =
      '<option value="-1">Choose…</option>' +
      entities
        .slice(first, last)
        .map(
          (e, j) =>
            '<option value="' +
            (first + j) +
            '">' +
            esc(labelShape(e, first + j)) +
            '</option>',
        )
        .join('');
    $('[data-sk-jump-label]').hidden = entities.length <= 150;
    $('[data-sk-jump]').max = String(entities.length);
    list.value = String(selected);
    info();
  }
  function properties() {
    for (const b of dialog.querySelectorAll<HTMLElement>('[data-sk-tool]'))
      b.setAttribute('aria-pressed', String(b.dataset.skTool === tool));
    $('[data-sk-hint]').textContent = hints[tool];
    const entity = active();
    const e = entity && sketchEntityInGrid(entity, gridResolved);
    view.vertex(e?.type === 'path' ? currentVertex : null);
    if (!e) {
      panel.replaceChildren();
      return;
    }
    let inputs = '';
    if (e.points) {
      if (e.type === 'path') {
        currentVertex = Math.min(
          e.points.length - 1,
          Math.max(0, currentVertex),
        );
        inputs +=
          '<label class="field"><span>Corner</span><span class="input-wrap"><input data-sk-vertex type="number" min="1" max="' +
          e.points.length +
          '" value="' +
          (currentVertex + 1) +
          '"><small>of ' +
          e.points.length +
          '</small></span></label>';
      }
      const indices =
        e.type === 'path' ? [currentVertex] : e.points.map((_, i) => i);
      for (const i of indices) {
        const prefix =
          e.type === 'path'
            ? 'Vertex'
            : (e.type === 'arc'
                ? ['Start', 'On arc', 'End']
                : ['Start', 'End'])[i];
        inputs +=
          numberField('p' + i + 'x', prefix + ' X', e.points[i][0]) +
          numberField('p' + i + 'y', prefix + ' Y', e.points[i][1]);
      }
      if (e.type === 'line') {
        const [[ax, ay], [bx, by]] = e.points;
        inputs +=
          numberField('lineLength', 'Length', Math.hypot(bx - ax, by - ay)) +
          numberField(
            'lineAngle',
            'Angle',
            (Math.atan2(by - ay, bx - ax) * 180) / Math.PI,
            '°',
          );
      }
      if (e.type === 'path' && e.points.length >= 3)
        inputs +=
          '<label class="check"><input data-sk-closed type="checkbox" role="switch" ' +
          (e.closed ? 'checked' : '') +
          '>Closed outline</label>';
    } else
      for (const [key, label, unit] of fields[e.type])
        inputs += numberField(key, label, (e as unknown as Record<string, number>)[key] ?? 0, unit);
    panel.innerHTML = sect(
      selected >= 0 ? labelShape(e, selected) : names[tool],
      inputs +
      (selected < 0
        ? '<button type="button" class="secondary full" data-sk-add>Put it there</button>'
        : '<button type="button" class="secondary full" data-sk-delete>Delete this shape</button>'),
    );
    panel.firstElementChild!.classList.add('sect');
  }
  function resetTool(kind: string, index = -1) {
    backup();
    invalid = '';
    tool = kind;
    pickGrid = null;
    selected = index;
    draft =
      kind === 'select'
        ? null
        : sketchEntityOnPlane(template(kind) as SketchEntity, gridResolved);
    pending = [];
    chainStart = null;
    cursor = null;
    currentVertex = 0;
    canvas.style.cursor = kind === 'select' ? 'default' : 'crosshair';
    if (index >= 0 && !list.querySelector('option[value="' + index + '"]'))
      model();
    list.value = String(index);
    $('[data-sk-jump]').value = index < 0 ? '' : String(index + 1);
    view.select(index);
    view.guide(null, null);
    updateGrid(false);
    properties();
    updateStatus();
  }
  function commitShape(e: SketchEntity) {
    const next = [...entities, e];
    validateSketch({ entities: next });
    saveEntities(next);
    invalid = '';
    selected = next.length - 1;
    model();
  }
  function drawnInGrid(points: Vec2[]) {
    const local = drawn(
      tool,
      points.map((p) => planeToGrid(gridResolved, p)),
      draft && sketchEntityInGrid(draft, gridResolved) as ShapeEntity,
    );
    return local ? sketchEntityOnPlane(local as SketchEntity, gridResolved) : null;
  }
  function refreshGuide(p: Vec2 | null) {
    cursor = p;
    const last = pending.at(-1);
    let guide: { points: Vec2[]; closed: boolean; entity?: SketchEntity } | null = null;
    if (!pickGrid && tool !== 'select' && p) {
      try {
        const e = drawnInGrid([...pending, p]);
        if (e) guide = { ...sketchElementPath(e), entity: e };
      } catch {
        /* The next point can complete a transient zero-width shape. */
      }
      if (!guide && last) guide = { points: [...pending, p], closed: false };
    }
    view.guide(guide, last);
    const local = p && planeToGrid(gridResolved, p);
    $('[data-sk-position]').textContent = local
      ? 'X ' +
        Number(local[0].toFixed(3)) +
        ' · Y ' +
        Number(local[1].toFixed(3)) +
        ' mm'
      : '';
  }
  function click(p: Vec2, hit: number | null | undefined, target: { edge?: Vec2[] } | null | undefined) {
    if (pickGrid === 'origin') {
      setGrid({ origin: [...p] as Vec2, placement: 'custom' });
      return;
    }
    if (pickGrid === 'axis') {
      if (!target?.edge) {
        updateStatus('Click closer to a straight edge on the face or sketch.');
        return;
      }
      const [a, b] = target.edge;
      const angle = gridAxisAngle(a, b);
      if (angle != null) setGrid({ angle });
      return;
    }
    if (tool === 'select') {
      resetTool('select', hit ?? -1);
      return;
    }
    const needed = tool === 'arc' ? 3 : tool === 'lProfile' ? 1 : 2;
    if (pending.length < needed - 1) {
      if (tool === 'line') chainStart = p;
      pending.push(p);
      refreshGuide(p);
      return;
    }
    try {
      const e = drawnInGrid([...pending, p]);
      if (!e) return;
      commitShape(e);
      if (tool === 'line') {
        if (chainStart && near(chainStart, p)) {
          resetTool('select', selected);
          return;
        }
        pending = [p];
        selected = -1;
        list.value = '-1';
        view.select(-1);
        properties();
        refreshGuide(p);
      } else resetTool('select', selected);
    } catch (error) {
      invalid = (error as Error).message;
      updateStatus();
    }
  }
  function patchEntity(input: HTMLInputElement) {
    const entity = active();
    if (!entity) return;
    const e = sketchEntityInGrid(entity, gridResolved);
    let edited: EditedEntity = { ...e };
    // Read the whole form, including other still-focused or invalid fields.
    if (e.points) edited.points = e.points.slice();
    for (const field of panel.querySelectorAll<HTMLInputElement>('input[data-key]')) {
      const key = field.dataset.key!,
        v = field.valueAsNumber;
      if (!Number.isFinite(v))
        throw Error('Enter a number for each dimension.');
      if (key === 'lineLength' || key === 'lineAngle') continue;
      const p = key.match(/^p(\d+)([xy])$/);
      if (p) {
        const i = Number(p[1]);
        // A point field is drawn only for an element with points.
        edited.points![i] = [...edited.points![i]] as Vec2;
        edited.points![i][p[2] === 'x' ? 0 : 1] = v;
      } else edited[key] = v;
    }
    if (e.type === 'line') {
      // The Closed box has no data-key, which is in neither list.
      if (['lineLength', 'lineAngle'].includes(input.dataset.key as string)) {
        const length = panel.querySelector<HTMLInputElement>(
          '[data-key=lineLength]',
        )!.valueAsNumber;
        if (length <= 0) throw Error('Enter a positive line length.');
        const angle =
          (panel.querySelector<HTMLInputElement>('[data-key=lineAngle]')!.valueAsNumber *
            Math.PI) /
          180;
        const [x, y] = edited.points![0];
        edited.points![1] = [
          x + length * Math.cos(angle),
          y + length * Math.sin(angle),
        ];
        panel.querySelector<HTMLInputElement>('[data-key=p1x]')!.value = display(
          edited.points![1][0],
        );
        panel.querySelector<HTMLInputElement>('[data-key=p1y]')!.value = display(
          edited.points![1][1],
        );
      } else {
        const [[ax, ay], [bx, by]] = edited.points!;
        panel.querySelector<HTMLInputElement>('[data-key=lineLength]')!.value = display(
          Math.hypot(bx - ax, by - ay),
        );
        panel.querySelector<HTMLInputElement>('[data-key=lineAngle]')!.value = display(
          (Math.atan2(by - ay, bx - ax) * 180) / Math.PI,
        );
      }
    }
    if (input.matches('[data-sk-closed]')) edited.closed = input.checked;
    edited = sketchEntityOnPlane(edited as SketchEntity, gridResolved);
    sketchElementPath(edited as SketchEntity);
    if (selected >= 0) {
      editStart ??= snapshot();
      const next = entities.slice();
      next[selected] = edited as SketchEntity;
      validateSketch({ entities: next });
      entities = next;
      invalid = '';
      model();
    } else {
      draft = edited as SketchEntity;
      invalid = '';
      updateStatus();
      if (cursor) refreshGuide(cursor);
    }
  }
  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      const imported = importSketchDrawing(await file.text(), file.name);
      if (closed) return;
      const next = [
        ...entities,
        ...imported.entities.map((e) => sketchEntityOnPlane(e as SketchEntity, gridResolved)),
      ];
      validateSketch({ entities: next });
      saveEntities(next);
      resetTool('select', next.length - 1);
      model();
      view.fit();
      if (imported.warnings.length) updateStatus(imported.warnings.join(' '));
    } catch (error) {
      if (!closed) {
        updateStatus((error as Error).message);
        status.classList.add('sk-error');
      }
    }
  }
  // In place, the tools lie over the tool column and the drawing over the 3D view, kept there as they move.
  const drawing = $<HTMLElement>('.sk-view');
  const place = () => {
    if (!inPlace) return;
    const at = (el: HTMLElement, r: DOMRect) => Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    at(dialog, inPlace.panel.getBoundingClientRect());
    at(drawing, inPlace.view.getBoundingClientRect());
  };
  const placing = inPlace ? new ResizeObserver(place) : null;
  if (inPlace) {
    placing!.observe(inPlace.panel);
    placing!.observe(inPlace.view);
    addEventListener('resize', place);
    place();
    document.body.classList.add('sketch-in-place');
    dialog.show();
  } else dialog.showModal();
  updateGrid();
  const densityLabel = $('[data-sk-density]');
  let shownSpacing = 0;
  view = sketchCanvas(canvas, {
    click,
    move: refreshGuide,
    hover: () => !!pickGrid || tool !== 'select',
    grid: () => gridResolved,
    gridPick: () => pickGrid,
    gridDensity(spacing: number) {
      if (spacing === shownSpacing) return;
      shownSpacing = spacing;
      densityLabel.hidden = !spacing;
      densityLabel.textContent = spacing
        ? 'Grid lines shown every ' + display(spacing) + ' mm'
        : '';
    },
    snap: () => snap.checked,
    view: inPlace
      ? (scale, centre) => {
          const r = canvas.getBoundingClientRect();
          inPlace.follow(planeInput.value, offsetInput.valueAsNumber || 0, scale, centre, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
        }
      : undefined,
  });
  function undoEdit(backward: boolean) {
    backup();
    const stack = backward ? undo : redo,
      other = backward ? redo : undo;
    if (!stack.length) return;
    other.push(snapshot());
    const before = stack.pop()!;
    entities = before.entities;
    gridConfig = before.gridConfig;
    planeInput.value = before.plane;
    plane = before.plane;
    updateGrid();
    resetTool('select');
    model();
  }
  dialog.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    try {
      if (b.hasAttribute('data-sk-zero')) pickDatum('origin');
      else if (b.hasAttribute('data-sk-align')) pickDatum('axis');
      else if (b.hasAttribute('data-sk-reverse'))
        setGrid({ angle: (gridConfig.angle + 180) % 360 });
      else if (b.hasAttribute('data-sk-exact')) {
        const pitch = exactGridPitch(activeRefs(), gridConfig.angle);
        if (pitch == null || pitch < 0.001) {
          updateStatus(
            'These extents do not have an exact fit at 0.001 mm precision. Choose a pitch and keep equal edge margins.',
          );
          return;
        }
        setGrid({ pitch, placement: 'corner' });
      } else if (b.hasAttribute('data-sk-tool')) resetTool(b.dataset.skTool!);
      else if (b.hasAttribute('data-sk-add')) {
        if (invalid) return;
        // The Add button is drawn only for a draft.
        commitShape(draft!);
        resetTool('select', selected);
        view.fit();
      } else if (b.hasAttribute('data-sk-delete')) {
        saveEntities(entities.filter((_, i) => i !== selected));
        resetTool('select');
        model();
      } else if (b.hasAttribute('data-sk-project')) {
        const next: SketchEntity[] = [
          ...entities,
          ...activeRefs().map((points) => ({
            type: 'path' as const,
            points: points.map((p) => p.slice() as Vec2),
            closed: true,
          })),
        ];
        validateSketch({ entities: next });
        saveEntities(next);
        resetTool('select', next.length - 1);
        model();
      } else if (b.hasAttribute('data-sk-fit')) view.fit();
      else if (b.hasAttribute('data-sk-undo')) undoEdit(true);
      else if (b.hasAttribute('data-sk-redo')) undoEdit(false);
      else if (b.hasAttribute('data-sk-import')) $('[data-sk-file]').click();
      else if (b.hasAttribute('data-sk-cancel')) dialog.close();
      else if (b.hasAttribute('data-sk-finish')) {
        if (finish.disabled) return;
        result = {
          entities,
          grid: gridConfig,
          plane: planeInput.value,
          offset: offsetInput.valueAsNumber,
          name: nameInput.value.trim(),
        };
        validateSketch(result);
        dialog.close();
      }
    } catch (error) {
      invalid = (error as Error).message;
      updateStatus();
    }
  });
  list.onchange = () => resetTool('select', Number(list.value));
  $('[data-sk-jump]').onchange = (event) => {
    const value = (event.target as HTMLInputElement).valueAsNumber;
    if (Number.isInteger(value) && value >= 1 && value <= entities.length)
      resetTool('select', value - 1);
  };
  panel.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.matches('[data-sk-vertex]')) return;
    try {
      patchEntity(input);
    } catch (error) {
      invalid = (error as Error).message;
      updateStatus();
    }
  });
  panel.addEventListener('change', (event) => {
    if ((event.target as HTMLInputElement).matches('[data-sk-vertex]')) {
      // The vertex field is drawn only for a path, which has points.
      currentVertex = Math.min(
        active()!.points!.length - 1,
        Math.max(0, ((event.target as HTMLInputElement).valueAsNumber || 1) - 1),
      );
      currentVertex = Math.round(currentVertex);
      properties();
    } else {
      backup();
      updateStatus();
    }
  });
  nameInput.oninput = () => updateStatus();
  offsetInput.oninput = () => {
    updateStatus();
    view.request();
  };
  planeInput.onchange = () => {
    // A workplane change is its own undo step; otherwise undoing the next
    // drawing step would also switch the workplane back.
    history({ entities, gridConfig, plane });
    planeGrids.set(plane, gridConfig);
    plane = planeInput.value;
    gridConfig = planeGrids.get(plane) ?? defaultSketchGrid(activeRefs());
    updateGrid();
    resetTool('select', selected);
    view.data(entities, activeRefs(), selected, contours.loops);
    view.fit();
    updateStatus();
  };
  gridInput.oninput = () => {
    const p = gridInput.valueAsNumber;
    gridInputInvalid = !Number.isFinite(p) || p < 0.001;
    if (gridInputInvalid) {
      updateStatus();
      return;
    }
    if (gridConfig.pitch !== p) setGrid({ pitch: p }, { writePitch: false });
    else updateStatus();
  };
  gridPlacement.onchange = () => {
    if (gridPlacement.value === 'custom') {
      gridPlacement.value = gridConfig.placement;
      pickDatum('origin');
    } else setGrid({ placement: gridPlacement.value });
  };
  snap.onchange = () => setGrid({ snap: snap.checked }, { writePitch: false });
  gridVisible.onchange = () =>
    setGrid({ visible: gridVisible.checked }, { writePitch: false });
  $('[data-sk-file]').onchange = (e) => {
    const file = (e.target as HTMLInputElement).files![0];
    (e.target as HTMLInputElement).value = '';
    importFile(file);
  };
  // Esc stops picking a datum or ends a line; in place (no window to close) that is all it does.
  function escape(event: Event) {
    if (pickGrid) {
      event.preventDefault();
      pickGrid = null;
      updateGrid(false);
      updateStatus();
    } else if (pending.length) {
      event.preventDefault();
      resetTool('select', entities.length - 1);
    }
  }
  dialog.addEventListener('keydown', (e) => {
    if (inPlace && e.key === 'Escape') {
      escape(e);
      return;
    }
    if ((e.target as Element).matches('input, select, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoEdit(!e.shiftKey);
    } else if (e.key === 'Enter' && pending.length) {
      e.preventDefault();
      resetTool('select', entities.length - 1);
    }
  });
  dialog.addEventListener('cancel', escape);
  const finished = new Promise<SavedSketch | null>((resolve) =>
    dialog.addEventListener('close', () => resolve(result), { once: true }),
  );
  try {
    model();
    resetTool('select', entities.length === 1 ? 0 : -1);
    view.fit();
    if (error) {
      updateStatus(error);
      status.classList.add('sk-error');
    }
    if (importFirst) $('[data-sk-file]').click();
    return await finished;
  } finally {
    closed = true;
    view.dispose();
    placing?.disconnect();
    removeEventListener('resize', place);
    document.body.classList.remove('sketch-in-place');
    dialog.remove();
  }
}
