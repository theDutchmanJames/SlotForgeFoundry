import './custom-track.css';
import { helpPill } from './help-pill.ts';
import type { Vec2 } from './types.ts';
import { esc, field, fmt } from './ui.ts';
import { trackParameters, type TrackParams } from './track.ts';
import {
  MAX_BEZIER_POINTS,
  MAX_PATH_POINTS,
  flowingLaneReport,
  isBezier,
  isFlowing,
  refreshCustomTrack,
  type BezierNode,
  type BezierRecipe,
  type CustomRecipe,
  type CustomTrackItem,
  type CustomTrackPlan,
  type FlowingRecipe,
} from './custom-track.ts';
import type { PackRules } from './track-pack-rules.ts';
import type { SlotPosition } from './slot-position.ts';
import type { Crossing } from './flat-crossing.ts';
import {
  addBezierPoint,
  bezierOval,
  bezierPathData,
  handlePoint,
  insertBezierPoint,
  moveBezierHandle,
  newBezier,
  removeBezierPoint,
} from './bezier-path.ts';
import {
  FLOWING_PRESETS,
  flowingDirections,
  flowingPreset,
  mirrorFlowing,
  moveFlowingHandle,
  setFlowingDirection,
} from './flowing-curve.ts';
import {
  creatorLaneControls,
  bindCreatorLaneControls,
} from './creator-lane-controls.ts';

/** The three ways to draw a piece. */
type Mode = 'points' | 'flowing' | 'bezier';
type Side = 'before' | 'after';
/**
 * The drawing being edited, as one shape for all three modes: a path through
 * points, a flowing curve or a Bezier path. Only the fields of its own mode are
 * there and read.
 */
interface Draft {
  shape?: 'flowing' | 'bezier';
  version: number;
  points: Vec2[];
  radius: number;
  controlPoints: number[][];
  nodes: BezierNode[];
  closed?: boolean;
  crossingMode?: string;
  upperPasses?: string[];
}
/** A laid-out drawing as the editor reads it: road outlines, lanes and any flat crossing. */
interface DrawnPlan {
  outlines: number[][][];
  lanes: number[][][];
  flatCrossing?: { crossings: Crossing[] } | null;
}
/** A drawn piece, as refreshCustomTrack() lays it out. */
type DrawnTrack = CustomTrackItem & { params: TrackParams; plan: CustomTrackPlan; sourceName?: string };
/** The part of the drawing in view: its centre and size, in mm. */
interface Camera {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** What openCustomTrackEditor() opens on. */
export interface CustomTrackEditorOptions {
  /** The piece to edit, or the settings a new one starts from. */
  track: { params: TrackParams; custom?: CustomRecipe | null; plan?: unknown; sourceName?: string };
  /** Takes the finished piece; false (or a throw) when it cannot be built. */
  onApply: (track: DrawnTrack) => unknown;
  collectionName?: string;
  packRules?: Pick<PackRules, 'width' | 'lanes' | 'laneSpacing' | 'r1InnerRadius'> | null;
  /** 'flowing' or 'bezier' to start a new piece in that shape. */
  shape?: string;
}

const SVG = 'http://www.w3.org/2000/svg';
const pointString = (point: readonly number[]) => point.join(',');
const polyline = (points: readonly (readonly number[])[]) => points.map(pointString).join(' ');
const rounded = (n: number) => Number(n.toFixed(3));
const degrees = (a: number) => Number(((a * 180) / Math.PI).toFixed(4)) || 0;
const HANDLE_FIELDS: Record<string, [number, number]> = {
  ctEndX: [3, 0],
  ctEndY: [3, 1],
  ctHandle1X: [1, 0],
  ctHandle1Y: [1, 1],
  ctHandle2X: [2, 0],
  ctHandle2Y: [2, 1],
};
const HANDLE_NAMES: Record<number, string> = {
  1: 'Start direction handle',
  2: 'End direction handle',
  3: 'Curve end',
};
// The selected point of a Bezier path: its fields and what each sets.
const BEZIER_FIELDS: Record<string, (n: BezierNode, v: number) => number> = {
  ctBX: (n, v) => (n.at[0] = v),
  ctBY: (n, v) => (n.at[1] = v),
  ctBAngle: (n, v) => (n.angle = v),
  ctBBefore: (n, v) => (n.before = v),
  ctBAfter: (n, v) => (n.after = v),
};
const BEZIER_VALUES: Record<string, (n: BezierNode) => number> = {
  ctBX: (n) => n.at[0],
  ctBY: (n) => n.at[1],
  ctBAngle: (n) => n.angle,
  ctBBefore: (n) => n.before,
  ctBAfter: (n) => n.after,
};

// `shape: 'flowing'` starts a new piece as a flowing curve, `shape: 'bezier'`
// as a Bezier path. A saved piece reopens in the shape it was drawn in.
export function openCustomTrackEditor({
  track,
  onApply,
  collectionName,
  packRules,
  shape,
}: CustomTrackEditorOptions) {
  const editing = track.params.kind === 'import' && track.custom;
  const p = trackParameters({ ...track.params, kind: 'import' });
  delete p.special;
  delete p.startingGrid;
  // A piece handed over from a plain straight or curve may carry an
  // off-centre slot. A path through points draws its lanes about the road
  // centre; a flowing curve or a Bezier path takes the slot position set
  // here, and keeps its own when it is edited.
  let slot: SlotPosition | null | undefined =
    editing && (isFlowing(track.custom) || isBezier(track.custom)) ? p.slotPosition : undefined;
  delete p.slotPosition;
  if (packRules)
    Object.assign(p, {
      width: packRules.width,
      lanes: packRules.lanes,
      laneSpacing: packRules.laneSpacing,
    });
  // The tightest slot in a pack is the inside lane of its R1 curve.
  const preferred = packRules
    ? rounded(
        packRules.r1InnerRadius +
          (p.width - (p.lanes - 1) * p.laneSpacing) / 2,
      )
    : 200;
  // A starting shape whose inside lane keeps to the preferred radius.
  const startingShape = (name: string, radius: number) =>
    flowingPreset(
      name,
      p.width,
      Number.isFinite(radius) && Number.isFinite(p.lanes * p.laneSpacing)
        ? radius + ((p.lanes - 1) * p.laneSpacing) / 2
        : 0,
    );
  // Each shape keeps its own draft, so trying the other one loses nothing.
  const drafts = {
    points:
      editing && !isFlowing(track.custom) && !isBezier(track.custom)
        ? structuredClone(track.custom)
        : {
            version: 1,
            radius: Math.max(125, Math.ceil(p.width * 0.75)),
            points: [
              [0, 0],
              [200, 0],
            ],
          },
    flowing:
      editing && isFlowing(track.custom)
        ? structuredClone(track.custom)
        : {
            version: 1,
            shape: 'flowing',
            controlPoints: startingShape('bend', preferred),
          },
    bezier: editing && isBezier(track.custom) ? structuredClone(track.custom) : newBezier(),
  } as Record<Mode, Draft>;
  let mode: Mode = editing
    ? isFlowing(track.custom)
      ? 'flowing'
      : isBezier(track.custom)
        ? 'bezier'
        : 'points'
    : shape === 'flowing' || shape === 'bezier'
      ? shape
      : 'points';
  let recipe = drafts[mode];
  const dialog = document.createElement('dialog');
  dialog.className = 'custom-track-editor';
  dialog.setAttribute('aria-labelledby', 'custom-track-title');
  dialog.innerHTML = `
    <header><div><h2 id="custom-track-title">Draw a freeform path</h2>${collectionName ? '<p class="hint">Track pack · ' + esc(collectionName) + '</p>' : ''}</div>${helpPill('custom-path')}<button type="button" data-custom="close" aria-label="Close drawing">×</button></header>
    <div class="ct-body"><div class="ct-surface"><svg role="img" aria-label="Road and lane path drawing" tabindex="0" data-custom-canvas>
      <defs><pattern id="ct-grid" patternUnits="userSpaceOnUse"><path fill="none" vector-effect="non-scaling-stroke"/></pattern></defs>
      <rect data-ct-grid fill="url(#ct-grid)"/>
      <g data-ct-world transform="scale(1,-1)"><g data-ct-road></g><polyline data-ct-polygon fill="none" vector-effect="non-scaling-stroke"/><g data-ct-handles></g></g>
    </svg><div class="ct-view"><label><input data-ct-snap type="checkbox" checked> Snap 5 mm</label><button type="button" data-custom="out" aria-label="Zoom out">−</button><button type="button" data-custom="in" aria-label="Zoom in">+</button><button type="button" data-custom="fit">Fit drawing</button></div></div>
    <div class="ct-controls"><label class="ct-name">Piece name<input data-ct-name maxlength="100" class="text" value="${esc(track.sourceName || ({ flowing: 'Flowing curve', bezier: 'Bezier path' } as Record<string, string>)[mode] || 'Custom piece')}"></label>
    <label class="ct-name">Shape<select data-ct-shape><option value="points">Path through points</option><option value="flowing">Flowing curve</option><option value="bezier">Bezier path</option></select></label>
    ${field('ctWidth', 'Road width', p.width, 'mm', { min: 2, max: 5000 })}
    ${field('ctLanes', 'Lanes', p.lanes, '', { min: 1, max: 8, step: 1 })}
    ${field('ctSpacing', 'Distance between lanes', p.laneSpacing, 'mm', { min: 0.1, max: 1000 })}
    ${packRules ? '<p class="hint">Change road width, lanes and spacing in Pack rules.</p>' : ''}
    ${creatorLaneControls()}
    <div data-ct-for="bezier">
    <div class="ct-point-buttons"><button type="button" data-custom="oval">Start from an oval</button></div>
    <p class="hint">Click the grid to add a point after the selected one, and drag as you click to pull out its handles. Drag a point to move it, or a round handle to turn the road through it. Arrow keys move the selected point.</p>
    </div>
    <div data-ct-for="points bezier">
    <label class="ct-loop"><input type="checkbox" data-ct-closed ${drafts.points.closed ? 'checked' : ''}> Close loop</label>
    <label class="ct-name">When the road crosses itself<select data-ct-crossing-mode><option value="">Flag overlap</option><option value="flat-pieces">Flat pieces on supports</option></select></label>
    <div data-ct-crossings></div>
    </div>
    <div data-ct-for="bezier">
    <label class="ct-name">Selected point<select data-ct-bpoint></select></label>
    ${field('ctBX', 'X', 0, 'mm', { min: -20000, max: 20000 })}
    ${field('ctBY', 'Y', 0, 'mm', { min: -20000, max: 20000 })}
    ${field('ctBAngle', 'Direction', 0, '°', { min: -360, max: 360 })}
    ${field('ctBBefore', 'Handle before', 100, 'mm', { min: 1, max: 20000 })}
    ${field('ctBAfter', 'Handle after', 100, 'mm', { min: 1, max: 20000 })}
    <div class="ct-point-buttons"><button type="button" data-custom="b-insert">Insert after</button><button type="button" data-custom="b-remove">Remove point</button></div>
    </div>
    <div data-ct-for="points">
    ${field('ctRadius', 'Centre bend radius', drafts.points.radius, 'mm', { min: 0.1, max: 20000 })}
    <p class="hint">Click the grid to extend the path. Drag a point or enter its coordinates. Bends round off where straight sections meet.</p>
    <label class="ct-name">Selected point<select data-ct-point></select></label>
    ${field('ctX', 'X', 0, 'mm', { min: -20000, max: 20000 })}
    ${field('ctY', 'Y', 0, 'mm', { min: -20000, max: 20000 })}
    <div class="ct-point-buttons"><button type="button" data-custom="add">Add point</button><button type="button" data-custom="remove">Remove point</button></div>
    </div>
    <div data-ct-for="flowing">
    <div class="ct-preset"><label class="ct-name">Starting shape<select data-ct-preset>${FLOWING_PRESETS.map(([value, name]) => '<option value="' + value + '">' + name + '</option>').join('')}</select></label><button type="button" data-custom="preset">Use shape</button></div>
    <div class="ct-point-buttons"><button type="button" data-custom="mirror">Mirror to the other side</button></div>
    <p class="hint">Drag the round handles to shape the curve. The square moves the end. The start stays at 0, 0.</p>
    <label class="ct-loop"><input type="checkbox" data-ct-lock checked> Keep start and end directions</label>
    ${field('ctStartDirection', 'Start direction', 0, '°', { min: -360, max: 360 })}
    ${field('ctEndDirection', 'End direction', 0, '°', { min: -360, max: 360 })}
    <details class="ct-coordinates"><summary>Exact handle coordinates · mm</summary>
    ${[
      ['ctEndX', 'End X'],
      ['ctEndY', 'End Y'],
      ['ctHandle1X', 'Start handle X'],
      ['ctHandle1Y', 'Start handle Y'],
      ['ctHandle2X', 'End handle X'],
      ['ctHandle2Y', 'End handle Y'],
    ]
      .map(([key, label]) => field(key, label, 0, 'mm', { min: -20000, max: 20000 }))
      .join('')}
    </details>
    </div>
    <div data-ct-for="flowing bezier">
    <label class="ct-name">Slots on the road<select data-ct-slot><option value="">Centred</option><option value="outer">Off-centre, from the left edge</option><option value="inner">Off-centre, from the right edge</option></select></label>
    <div data-ct-slot-fields hidden>
    ${field('ctSlotStart', 'Slot at the start', 0, 'mm', { min: 0, max: 5000, step: 0.5 })}
    ${field('ctSlotEnd', 'Slot at the end', 0, 'mm', { min: 0, max: 5000, step: 0.5 })}
    <p class="hint">From the edge to the centre of the slot nearest it, looking along the road from its start; any other slots follow it at the lane spacing. The same at both ends to join off-centre straights and curves.</p>
    </div>
    ${field('ctPreferred', 'Preferred minimum radius', preferred, 'mm', { min: 1, max: 20000 })}
    <p class="hint" data-ct-readout></p>
    </div>
    </div></div><footer><span role="status" data-ct-status></span><button type="button" data-custom="cancel">Cancel</button><button type="button" class="primary" data-custom="apply">${collectionName ? 'Add to pack' : 'Use track piece'}</button></footer>`;
  document.body.append(dialog);
  // Elements of the dialog, all in the HTML above (or drawn into it).
  const $ = <E extends Element = HTMLInputElement>(s: string) => dialog.querySelector<E>(s)!;
  const input = (name: string) => dialog.querySelector<HTMLInputElement>('[name="' + name + '"]')!;
  const svg = $<SVGSVGElement>('[data-custom-canvas]');
  const select = $<HTMLSelectElement>('[data-ct-point]');
  const status = $<HTMLElement>('[data-ct-status]');
  const apply = $<HTMLButtonElement>('[data-custom="apply"]');
  const readAdjustment = bindCreatorLaneControls(dialog, p.laneAdjustment);
  if (packRules)
    for (const key of ['ctWidth', 'ctLanes', 'ctSpacing'])
      input(key).readOnly = true;
  $('[data-ct-crossing-mode]').value = drafts.points.crossingMode || '';
  $('[data-ct-shape]').value = mode;
  const flowing = () => mode === 'flowing';
  const bezier = () => mode === 'bezier';
  const bselect = $<HTMLSelectElement>('[data-ct-bpoint]');
  let bSelected = drafts.bezier.nodes.length - 1,
    // What is dragged on a Bezier path: a point, or one of its handles.
    bDrag: { handle?: Side; node?: boolean; pull?: boolean } | null = null;
  // The directions a kept curve holds. They change only when the user turns
  // an end, so sliding a handle along its line never lets them drift.
  let kept = flowingDirections(drafts.flowing.controlPoints),
    activeHandle = 3;
  let selected = drafts.points.points.length - 1,
    camera: Camera | null | undefined,
    dragging = false,
    frame = 0,
    committing = false,
    proposed: DrawnTrack | null | undefined;
  function element(tag: string, attrs: Record<string, unknown>) {
    const item = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs))
      item.setAttribute(key, value as string);
    return item;
  }
  function setCamera(x: number, y: number, width: number, height: number) {
    camera = { x, y, width, height };
    svg.setAttribute(
      'viewBox',
      [x - width / 2, -y - height / 2, width, height].join(' '),
    );
    const grid = $('[data-ct-grid]');
    const diagonal = Math.max(width, height) * 6;
    for (const [k, v] of Object.entries({
      x: x - diagonal / 2,
      y: -y - diagonal / 2,
      width: diagonal,
      height: diagonal,
    }))
      grid.setAttribute(k, v as unknown as string);
    const target = width / 24;
    const step =
      [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000].find(
        (s) => s >= target,
      ) ?? 5000;
    const pattern = $('#ct-grid');
    pattern.setAttribute('width', step as unknown as string);
    pattern.setAttribute('height', step as unknown as string);
    pattern.firstElementChild!.setAttribute(
      'd',
      'M 0 ' + step + ' V 0 H ' + step,
    );
  }
  function fit() {
    const pts = [
      ...(flowing()
        ? recipe.controlPoints
        : bezier()
          ? recipe.nodes.flatMap((n) => [n.at, handlePoint(n, 'before'), handlePoint(n, 'after')])
          : recipe.points),
      ...(proposed?.plan.outlines.flat() ?? []),
    ];
    const xs = pts.map((q) => q[0]),
      ys = pts.map((q) => q[1]);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    setCamera(
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      Math.max(160, x1 - x0) * 1.6,
      Math.max(120, y1 - y0) * 1.8,
    );
  }
  // Write the curve into its fields, leaving alone the one being typed in.
  function flowingFields(typing?: unknown) {
    const c = recipe.controlPoints;
    for (const [name, [index, axis]] of Object.entries(HANDLE_FIELDS))
      if (input(name) !== typing) input(name).value = c[index][axis] as unknown as string;
    const directions = $('[data-ct-lock]').checked
      ? kept
      : flowingDirections(c);
    if (input('ctStartDirection') !== typing)
      input('ctStartDirection').value = degrees(directions.start) as unknown as string;
    if (input('ctEndDirection') !== typing)
      input('ctEndDirection').value = degrees(directions.end) as unknown as string;
  }
  function moveHandle(index: number, q: number[], typing?: unknown) {
    const keep = $('[data-ct-lock]').checked;
    recipe.controlPoints = moveFlowingHandle(
      recipe.controlPoints,
      index,
      q,
      keep && kept,
    );
    if (!keep) kept = flowingDirections(recipe.controlPoints);
    activeHandle = index;
    flowingFields(typing);
  }
  function setMode(next: Mode) {
    mode = next;
    recipe = drafts[mode];
    for (const el of dialog.querySelectorAll<HTMLElement>('[data-ct-for]'))
      el.hidden = !el.dataset.ctFor!.split(' ').includes(mode);
    svg.classList.toggle('ct-flowing', flowing());
    // Both a path through points and a Bezier path can close and cross.
    if (!flowing()) {
      $('[data-ct-closed]').checked = Boolean(recipe.closed);
      $('[data-ct-crossing-mode]').value = recipe.crossingMode || '';
      $('[data-ct-crossings]').replaceChildren();
    }
    proposed = null;
    pointFields();
  }
  // Write the selected point into its fields, leaving alone the one being typed in.
  function bezierFields(typing?: unknown) {
    const nodes = recipe.nodes;
    bSelected = Math.min(bSelected, nodes.length - 1);
    const node = nodes[bSelected];
    for (const [name, value] of Object.entries(BEZIER_VALUES))
      if (input(name) !== typing) input(name).value = value(node) as unknown as string;
    if (bselect.length !== nodes.length)
      bselect.replaceChildren(...nodes.map((_, i) => new Option('Point ' + (i + 1), i as unknown as string)));
    bselect.value = String(bSelected);
    $('[data-custom="b-remove"]').disabled = nodes.length <= 2;
    $('[data-custom="b-insert"]').disabled = nodes.length >= MAX_BEZIER_POINTS;
  }
  // The slot position of a flowing curve or a Bezier path, from its recipe.
  function slotFields() {
    const s = slot;
    $('[data-ct-slot]').value = s?.edge ?? '';
    $('[data-ct-slot-fields]').hidden = !s;
    // Centred, the slot nearest an edge is this far from it.
    const centred = rounded(p.width / 2 - ((p.lanes - 1) / 2) * p.laneSpacing);
    input('ctSlotStart').value = (s?.startMm ?? centred) as unknown as string;
    input('ctSlotEnd').value = (s?.endMm ?? centred) as unknown as string;
  }
  function pointFields() {
    if (flowing() || bezier()) slotFields();
    if (flowing()) return flowingFields();
    if (bezier()) return bezierFields();
    const [x, y] = recipe.points[selected];
    input('ctX').value = x as unknown as string;
    input('ctY').value = y as unknown as string;
    if (select.length !== recipe.points.length) {
      select.replaceChildren(
        ...recipe.points.map((_, i) => new Option('Point ' + (i + 1), i as unknown as string)),
      );
    }
    select.value = String(selected);
    $('[data-custom="remove"]').disabled = recipe.points.length <= 2;
    $('[data-custom="add"]').disabled = recipe.points.length >= MAX_PATH_POINTS;
    $('[data-custom="add"]').textContent =
      selected < recipe.points.length - 1 ? 'Insert after' : 'Add point';
  }
  function draw(changed?: unknown) {
    const road = $('[data-ct-road]');
    let crossingNotice = '';
    const adjustment = readAdjustment(p, changed);
    if (adjustment) p.laneAdjustment = adjustment;
    else delete p.laneAdjustment;
    try {
      if (
        [...dialog.querySelectorAll<HTMLInputElement>('input[type="number"]')].some(
          (el) =>
            !el.disabled &&
            !el.closest('[data-ct-for][hidden], [data-ct-slot-fields][hidden]') &&
            el.name !== 'ctPreferred' &&
            (!Number.isFinite(el.valueAsNumber) || !el.validity.valid),
        )
      )
        throw Error(
          flowing()
            ? 'Enter valid dimensions, directions and handle coordinates to preview your piece.'
            : bezier()
              ? 'Enter valid dimensions and a position, direction and handles for the point to preview your piece.'
              : 'Enter valid dimensions and point coordinates to preview your piece.',
        );
      if (slot && (flowing() || bezier())) p.slotPosition = slot;
      else delete p.slotPosition;
      try {
        proposed = refreshCustomTrack({ ...track, params: p, custom: recipe } as DrawnTrack);
      } catch (err) {
        if (
          flowing() ||
          recipe.crossingMode ||
          !(err as Error).message.includes('overlaps itself')
        )
          throw err;
        // Show where the routes cross before the user commits to an overpass.
        proposed = refreshCustomTrack({
          ...track,
          params: p,
          custom: { ...recipe, crossingMode: 'flat-pieces' },
        } as DrawnTrack);
        if (!(proposed.plan as DrawnPlan).flatCrossing?.crossings.length) throw err;
        crossingNotice =
          'Crossing detected. Choose Flat pieces on supports to create separate decks.';
      }
      const plan: DrawnPlan = proposed.plan;
      road.replaceChildren(
        ...plan.outlines.map((outline) =>
          element('polygon', {
            points: polyline(outline),
            class: 'ct-road',
            'vector-effect': 'non-scaling-stroke',
          }),
        ),
        ...plan.lanes.map((l) =>
          element('polyline', {
            points: polyline(l),
            fill: 'none',
            class: 'ct-lane',
            'vector-effect': 'non-scaling-stroke',
          }),
        ),
      );
      if (flowing() || bezier()) {
        // The preferred radius is advice: a tighter lane still builds.
        const report = flowingLaneReport(recipe as FlowingRecipe | BezierRecipe, p, plan as CustomTrackPlan);
        const limit = input('ctPreferred').valueAsNumber;
        const advise = Number.isFinite(limit) && limit > 0;
        let tight = false;
        report.forEach(({ radii }, i) => {
          const lane = plan.lanes[i];
          for (let j = 1; advise && j < lane.length; j++)
            if (Math.min(radii[j - 1], radii[j]) < limit) {
              tight = true;
              road.append(
                element('polyline', {
                  points: polyline([lane[j - 1], lane[j]]),
                  fill: 'none',
                  class: 'ct-tight',
                  'vector-effect': 'non-scaling-stroke',
                }),
              );
            }
        });
        $('[data-ct-readout]').textContent =
          'Smallest radius per lane: ' +
          report
            .map((lane) =>
              lane.minRadius === null ? 'straight' : fmt(lane.minRadius),
            )
            .join(' / ') +
          (report.some((lane) => lane.minRadius !== null) ? ' mm' : '') +
          '. Slot lengths: ' +
          report.map((lane) => fmt(lane.length)).join(' / ') +
          ' mm.' +
          (tight
            ? ' Red sections are tighter than your preferred ' +
              fmt(limit) +
              ' mm.'
            : '');
      }
      const crossings = plan.flatCrossing?.crossings ?? [];
      for (const c of crossings) {
        // firstDirection or secondDirection, by name.
        const direction = (c as unknown as Record<string, number[]>)[c.upperPass + 'Direction'];
        const ends = [-1, 1].map((sign) =>
          c.point.map((v, i) => v + sign * p.width * 0.6 * direction[i]),
        );
        road.append(
          element('polyline', {
            points: polyline(ends),
            class: 'ct-upper-road',
            'stroke-width': Math.max(1, p.width * 0.65),
          }),
        );
        road.append(
          element('polyline', {
            points: polyline(ends),
            class: 'ct-upper-arrow',
            'vector-effect': 'non-scaling-stroke',
          }),
        );
      }
      const choices = $('[data-ct-crossings]');
      if (choices.childElementCount !== crossings.length) {
        choices.replaceChildren(
          ...crossings.map((_, i) => {
            const label = document.createElement('label');
            label.className = 'ct-name';
            label.append('Crossing ' + (i + 1) + ' · upper road');
            const selectPass = document.createElement('select');
            selectPass.dataset.ctPass = i as unknown as string;
            selectPass.add(new Option('First pass along the path', 'first'));
            selectPass.add(new Option('Second pass along the path', 'second'));
            label.append(selectPass);
            return label;
          }),
        );
      }
      crossings.forEach((c, i) => {
        const selector = choices.children[i].querySelector('select')!; // added above
        selector.value = c.upperPass!; // the plan sets every upper pass
        selector.disabled = Boolean(crossingNotice);
      });
      status.textContent =
        crossingNotice ||
        (crossings.length
          ? 'Highlighted road goes over. Both passages print flat.'
          : '');
      status.classList.toggle('ct-error', Boolean(crossingNotice));
    } catch (err) {
      proposed = null;
      road.replaceChildren();
      $('[data-ct-crossings]').replaceChildren();
      $('[data-ct-readout]').textContent = '';
      status.textContent = (err as Error).message;
      status.classList.add('ct-error');
    }
    if (!camera) fit();
    const scale = svg.getScreenCTM()?.a || 1;
    if (bezier()) {
      // The centre line, the points, and the handles of the selected point.
      const size = 7 / scale;
      const node = recipe.nodes[bSelected];
      const last = recipe.nodes.length - 1;
      const sides = (['before', 'after'] as Side[]).filter(
        (side) =>
          recipe.closed ||
          !((side === 'before' && bSelected === 0) || (side === 'after' && bSelected === last)),
      );
      $('[data-ct-polygon]').setAttribute('points', '');
      $('[data-ct-handles]').replaceChildren(
        element('path', {
          d: bezierPathData(recipe as BezierRecipe),
          fill: 'none',
          class: 'ct-tangent',
          'vector-effect': 'non-scaling-stroke',
        }),
        element('path', {
          d: sides.map((side) => 'M ' + node.at.join(' ') + ' L ' + handlePoint(node, side).join(' ')).join(' '),
          class: 'ct-tangent',
          'vector-effect': 'non-scaling-stroke',
        }),
        ...recipe.nodes.map((n, i) =>
          element('rect', {
            x: n.at[0] - size,
            y: n.at[1] - size,
            width: size * 2,
            height: size * 2,
            'data-ct-node': i,
            role: 'button',
            tabindex: 0,
            'aria-label': 'Point ' + (i + 1) + '. Arrow keys move 1 mm, Shift moves 10 mm, Delete removes it',
            class: i === bSelected ? 'ct-selected' : '',
            'vector-effect': 'non-scaling-stroke',
          }),
        ),
        ...sides.map((side) => {
          const [cx, cy] = handlePoint(node, side);
          return element('circle', {
            cx,
            cy,
            r: size * 0.8,
            'data-ct-bhandle': side,
            'aria-label': 'Handle ' + side + ' point ' + (bSelected + 1),
            'vector-effect': 'non-scaling-stroke',
          });
        }),
      );
    } else if (flowing()) {
      const c = recipe.controlPoints;
      const size = 7 / scale;
      $('[data-ct-polygon]').setAttribute('points', '');
      $('[data-ct-handles]').replaceChildren(
        element('path', {
          d: 'M 0 0 L ' + c[1].join(' ') + ' M ' + c[3].join(' ') + ' L ' + c[2].join(' '),
          class: 'ct-tangent',
          'vector-effect': 'non-scaling-stroke',
        }),
        element('circle', { cx: 0, cy: 0, r: size * 0.6, class: 'ct-start' }),
        ...[1, 2, 3].map((i) =>
          element(i === 3 ? 'rect' : 'circle', {
            ...(i === 3
              ? {
                  x: c[3][0] - size,
                  y: c[3][1] - size,
                  width: size * 2,
                  height: size * 2,
                }
              : { cx: c[i][0], cy: c[i][1], r: size }),
            'data-ct-handle': i,
            role: 'button',
            tabindex: 0,
            'aria-label':
              HANDLE_NAMES[i] + '. Arrow keys move 1 mm, Shift moves 10 mm',
            class: i === activeHandle ? 'ct-selected' : '',
            'vector-effect': 'non-scaling-stroke',
          }),
        ),
      );
    } else {
      $('[data-ct-polygon]').setAttribute(
        'points',
        polyline(
          recipe.closed ? [...recipe.points, recipe.points[0]] : recipe.points,
        ),
      );
      $('[data-ct-handles]').replaceChildren(
        ...recipe.points.map((q, i) =>
          element('circle', {
            cx: q[0],
            cy: q[1],
            r: 7 / scale,
            'data-ct-index': i,
            class: i === selected ? 'ct-selected' : '',
            'vector-effect': 'non-scaling-stroke',
          }),
        ),
      );
    }
    apply.disabled =
      !proposed ||
      Boolean(crossingNotice) ||
      !$('[data-ct-name]').value.trim() ||
      committing;
  }
  function local(e: { clientX: number; clientY: number }, snap = $('[data-ct-snap]').checked) {
    const matrix = $<SVGGraphicsElement>('[data-ct-world]').getScreenCTM();
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix!.inverse(), // only pointer and wheel events on the shown drawing call this, so it is rendered
    );
    return [q.x, q.y].map((v) => (snap ? Math.round(v / 5) * 5 : rounded(v))) as Vec2;
  }
  // The first draw sets the camera.
  function zoom(factor: number, x = camera!.x, y = camera!.y) {
    const f = Math.max(5 / camera!.width, Math.min(1e5 / camera!.width, factor));
    setCamera(
      x + (camera!.x - x) * f,
      y + (camera!.y - y) * f,
      camera!.width * f,
      camera!.height * f,
    );
  }
  function scheduleDraw() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
  }
  let pan: { x: number; y: number; camera: Camera; scale: number } | null | undefined;
  svg.addEventListener('pointerdown', (e) => {
    if (!committing && (e.button === 1 || (e.button === 0 && e.ctrlKey))) {
      e.preventDefault();
      pan = { x: e.clientX, y: e.clientY, camera: camera!, scale: svg.getScreenCTM()!.a }; // drawn: both set
      svg.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0 || committing) return;
    if (bezier()) {
      const grabbedHandle = (e.target as Element).closest<SVGElement>('[data-ct-bhandle]'),
        grabbedNode = (e.target as Element).closest<SVGElement>('[data-ct-node]');
      if (grabbedHandle) bDrag = { handle: grabbedHandle.dataset.ctBhandle as Side };
      else if (grabbedNode) {
        bSelected = Number(grabbedNode.dataset.ctNode);
        bDrag = { node: true };
      } else {
        // A new point after the selected one; dragging pulls out its handles.
        const added = addBezierPoint(recipe as BezierRecipe, bSelected, local(e));
        if (added === bSelected) return;
        bSelected = added;
        bDrag = { pull: true };
      }
      dragging = true;
      svg.setPointerCapture(e.pointerId);
      pointFields();
      draw();
      return;
    }
    if (flowing()) {
      const grabbed = (e.target as Element).closest<SVGElement>('[data-ct-handle]');
      if (!grabbed) return;
      activeHandle = Number(grabbed.dataset.ctHandle);
      dragging = true;
      svg.setPointerCapture(e.pointerId);
      draw();
      return;
    }
    const handle = (e.target as Element).closest<SVGElement>('[data-ct-index]');
    if (handle) {
      selected = Number(handle.dataset.ctIndex);
      dragging = true;
      svg.setPointerCapture(e.pointerId);
    } else if (recipe.points.length < MAX_PATH_POINTS) {
      recipe.points.push(local(e));
      selected = recipe.points.length - 1;
    }
    pointFields();
    draw();
  });
  svg.addEventListener('pointermove', (e) => {
    if (pan && svg.hasPointerCapture(e.pointerId)) {
      setCamera(
        pan.camera.x - (e.clientX - pan.x) / pan.scale,
        pan.camera.y + (e.clientY - pan.y) / pan.scale,
        pan.camera.width,
        pan.camera.height,
      );
      return;
    }
    if (!dragging || !svg.hasPointerCapture(e.pointerId)) return;
    if (bezier()) {
      const node = recipe.nodes[bSelected],
        q = local(e);
      if (bDrag?.node) node.at = q;
      else if (bDrag?.handle) moveBezierHandle(node, bDrag.handle, q);
      else if (bDrag?.pull) {
        // Pulling out a new point's handles: both as long as the drag.
        moveBezierHandle(node, 'after', q);
        node.before = node.after;
      }
      bezierFields();
    } else if (flowing()) moveHandle(activeHandle, local(e));
    else {
      recipe.points[selected] = local(e);
      pointFields();
    }
    scheduleDraw();
  });
  svg.addEventListener('keydown', (e) => {
    const index = Number((e.target as SVGElement).dataset?.ctHandle);
    const delta = ({
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    } as Record<string, number[]>)[e.key];
    if (bezier() && !committing && (e.target as SVGElement).dataset?.ctNode !== undefined) {
      const i = Number((e.target as SVGElement).dataset.ctNode);
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        bSelected = removeBezierPoint(recipe as BezierRecipe, i);
      } else if (delta) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        bSelected = i;
        const at = recipe.nodes[i].at;
        recipe.nodes[i].at = [rounded(at[0] + delta[0] * step), rounded(at[1] + delta[1] * step)];
      } else return;
      bezierFields();
      draw();
      $('[data-ct-node="' + bSelected + '"]')?.focus();
      return;
    }
    if (!flowing() || !delta || !index || committing) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const q = recipe.controlPoints[index];
    moveHandle(index, [q[0] + delta[0] * step, q[1] + delta[1] * step]);
    draw();
    $('[data-ct-handle="' + index + '"]').focus();
  });
  svg.addEventListener('lostpointercapture', () => {
    // The drawing is redrawn as it is dragged: give the selected point the
    // keys again, for the arrows and Delete.
    if (bezier() && dragging) {
      draw();
      $('[data-ct-node="' + bSelected + '"]')?.focus({ preventScroll: true });
    }
    bDrag = null;
    dragging = false;
    pan = null;
  });
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(
        Math.exp(Math.max(-1, Math.min(1, e.deltaY * 0.001))),
        ...local(e, false),
      );
      scheduleDraw();
    },
    { passive: false },
  );
  select.addEventListener('change', () => {
    selected = Number(select.value);
    pointFields();
    draw();
  });
  bselect.addEventListener('change', () => {
    bSelected = Number(bselect.value);
    bezierFields();
    draw();
  });
  const params: Record<string, 'width' | 'lanes' | 'laneSpacing'> = {
    ctWidth: 'width',
    ctLanes: 'lanes',
    ctSpacing: 'laneSpacing',
  };
  dialog.addEventListener('input', (e) => {
    const key = (e.target as HTMLInputElement).name,
      value = (e.target as HTMLInputElement).valueAsNumber;
    if ((e.target as Element).matches('[data-ct-shape]')) {
      setMode((e.target as HTMLSelectElement).value as Mode);
      // Frame the other drawing once it is drawn.
      camera = null;
    } else if ((e.target as Element).matches('[data-ct-lock]')) {
      // From here on the curve holds the directions it has now.
      kept = flowingDirections(recipe.controlPoints);
    } else if (key === 'ctStartDirection' || key === 'ctEndDirection') {
      if (Number.isFinite(value)) {
        const end = key === 'ctStartDirection' ? 'start' : 'end';
        kept = { ...kept, [end]: (value * Math.PI) / 180 };
        recipe.controlPoints = setFlowingDirection(
          recipe.controlPoints,
          end,
          kept[end],
        );
        if (!$('[data-ct-lock]').checked)
          kept = flowingDirections(recipe.controlPoints);
        flowingFields(e.target);
      }
    } else if (Object.hasOwn(HANDLE_FIELDS, key)) {
      const [index] = HANDLE_FIELDS[key];
      const q = Object.entries(HANDLE_FIELDS)
        .filter(([, [i]]) => i === index)
        .sort((a, b) => a[1][1] - b[1][1])
        .map(([name]) => input(name).valueAsNumber);
      if (q.every(Number.isFinite)) moveHandle(index, q, e.target);
    } else if ((e.target as Element).matches('[data-ct-crossing-mode]')) {
      if ((e.target as HTMLSelectElement).value) recipe.crossingMode = (e.target as HTMLSelectElement).value;
      else delete recipe.crossingMode;
    } else if ((e.target as Element).matches('[data-ct-closed]')) {
      recipe.closed = (e.target as HTMLInputElement).checked;
    } else if ((e.target as Element).matches('[data-ct-pass]')) {
      const i = Number((e.target as HTMLSelectElement).dataset.ctPass);
      recipe.upperPasses ??= [];
      while (recipe.upperPasses.length <= i) recipe.upperPasses.push('second');
      recipe.upperPasses[i] = (e.target as HTMLSelectElement).value;
    } else if (Object.hasOwn(BEZIER_FIELDS, key)) {
      if (Number.isFinite(value)) BEZIER_FIELDS[key](recipe.nodes[bSelected], value);
    } else if (key === 'ctX' || key === 'ctY') {
      if (Number.isFinite(value))
        recipe.points[selected][key === 'ctX' ? 0 : 1] = value;
    } else if ((e.target as Element).matches('[data-ct-slot]')) {
      const edge = (e.target as HTMLSelectElement).value;
      if (!edge) slot = undefined;
      else
        slot = {
          version: 1,
          edge,
          startMm: input('ctSlotStart').valueAsNumber,
          endMm: input('ctSlotEnd').valueAsNumber,
        };
      $('[data-ct-slot-fields]').hidden = !edge;
    } else if (key === 'ctSlotStart' || key === 'ctSlotEnd') {
      if (slot && Number.isFinite(value))
        slot = { ...slot, [key === 'ctSlotStart' ? 'startMm' : 'endMm']: value };
    } else if (key === 'ctRadius') recipe.radius = value;
    else if (Object.hasOwn(params, key)) p[params[key]] = value;
    draw(e.target);
  });
  // Once a typed coordinate or direction is entered, show where a kept
  // direction put the handle.
  dialog.addEventListener('change', (e) => {
    if (
      flowing() &&
      (Object.hasOwn(HANDLE_FIELDS, (e.target as HTMLInputElement).name) ||
        (e.target as HTMLInputElement).name === 'ctStartDirection' ||
        (e.target as HTMLInputElement).name === 'ctEndDirection') &&
      Number.isFinite((e.target as HTMLInputElement).valueAsNumber)
    )
      flowingFields();
  });
  dialog.addEventListener('click', async (e) => {
    e.stopPropagation();
    const action = (e.target as Element).closest<HTMLElement>('[data-custom]')?.dataset.custom;
    if (!action || committing) return;
    if (action === 'cancel' || action === 'close') {
      dialog.close();
      return;
    }
    if (action === 'fit') fit();
    if (action === 'oval') {
      // Its ends no tighter than the preferred radius for the inside lane.
      const limit = input('ctPreferred').valueAsNumber;
      const inside = Number.isFinite(limit) && limit > 0 ? limit : preferred;
      drafts.bezier = recipe = bezierOval(
        Math.max(inside + ((p.lanes - 1) * p.laneSpacing) / 2, p.width * 0.6),
      ) as Draft;
      bSelected = 0;
      $('[data-ct-closed]').checked = true;
      $('[data-ct-crossing-mode]').value = '';
      bezierFields();
      camera = null;
    }
    if (action === 'b-insert') {
      bSelected = insertBezierPoint(recipe as BezierRecipe, bSelected);
      bezierFields();
    }
    if (action === 'b-remove') {
      bSelected = removeBezierPoint(recipe as BezierRecipe, bSelected);
      bezierFields();
    }
    if (action === 'preset' || action === 'mirror') {
      recipe.controlPoints =
        action === 'preset'
          ? startingShape(
              $('[data-ct-preset]').value,
              input('ctPreferred').valueAsNumber,
            )
          : mirrorFlowing(recipe.controlPoints);
      if (action === 'preset') $('[data-ct-lock]').checked = true;
      kept = flowingDirections(recipe.controlPoints);
      flowingFields();
      // Frame the new curve once it is drawn.
      camera = null;
    }
    if (action === 'in' || action === 'out') {
      zoom(action === 'in' ? 0.75 : 1 / 0.75);
    }
    if (action === 'remove' && recipe.points.length > 2) {
      recipe.points.splice(selected, 1);
      selected = Math.min(selected, recipe.points.length - 1);
      pointFields();
    }
    if (action === 'add' && recipe.points.length < MAX_PATH_POINTS) {
      const point = recipe.points[selected],
        next = recipe.points[selected + 1];
      const inserted = next
        ? point.map((n, i) => rounded((n + next[i]) / 2))
        : point.map((n, i) => rounded(2 * n - recipe.points[selected - 1][i]));
      recipe.points.splice(++selected, 0, inserted as Vec2);
      pointFields();
      fit();
    }
    if (action === 'apply') {
      if (!proposed || apply.disabled) return;
      committing = true;
      apply.disabled = true;
      try {
        const result = await onApply({
          ...proposed,
          sourceName: $('[data-ct-name]').value.trim(),
        });
        if (result === false)
          throw Error(
            'Could not build this track piece with its current settings.',
          );
        dialog.close();
      } catch (err) {
        committing = false;
        draw();
        status.textContent = (err as Error).message;
        status.classList.add('ct-error');
      }
      return;
    }
    draw();
  });
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('cancel', (e) => {
    if (committing) e.preventDefault();
  });
  dialog.addEventListener(
    'close',
    () => {
      cancelAnimationFrame(frame);
      dialog.remove();
    },
    { once: true },
  );
  dialog.showModal();
  setMode(mode);
  draw();
  return dialog;
}
