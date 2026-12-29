import { button, field, details, choice, check, esc, fmt, icon, more, sect, slider } from './ui.ts';
import { EDIT_SECTIONS, editTool, faceTools, pickAdvice, toolGrid, toolKeyOf, type ToolKey } from './edit-menus.ts';
import { sideName } from './side-name.ts';
import { jointPicker } from './friendly-controls.ts';
import { assemblyControls, assemblyTab } from './assembly-controls.ts';
import {
  isSolidTool,
  isFeatureTool,
} from './design.ts';
import { createSolidControls } from './create-solid-controls.ts';
import { featureControls } from './create-feature-controls.ts';
import { edgeSelectionLabel } from './wall-edge-modify-controls.ts';
import { isHoleRim, holeModifyControls } from './hole-modify.ts';
import { healStretchControls } from './heal-stretch.ts';
import { jointFitControls } from './joint-controls.ts';
import { apexPositionFor, apexWidthFor } from './geometry/border-profile.ts';
import { solidToolControls } from './solid-tool-controls.ts';
import {
  borderLineFolder,
  kerbFolder,
  lineSizeFolder,
  roadLineFolder,
} from './paint-controls.ts';
import { borderEndControls, laneLayoutControls } from './track-shape-controls.ts';
import { slotPositionControls, slotSpacingHint } from './slot-position-controls.ts';
import { startingGridControls } from './starting-grid-controls.ts';
import { END_STOP_GAP, TRACK_PROFILE_LIMITS } from './track.ts';
import { tracksideControls } from './trackside-controls.ts';
import { offroadControls } from './offroad-controls.ts';
import { textureFolder } from './texture-controls.ts';
import { slopeControls } from './slope-controls.ts';
import { specialControls, specialName } from './special-piece-controls.ts';
import { specialAssemblyNotes } from './special-pieces.ts';
import {
  connectionControls,
  jointCountControls,
  profileDiagram,
  braidFeedControls,
  braidStyleChoices,
} from './connection-controls.ts';
import type { FieldOptions } from './ui.ts';
import type { CreateContext } from './create-solid-controls.ts';
import type { SelectedFace } from './face-selection.ts';
import type { Crossing } from './flat-crossing.ts';
import type { TrackParams } from './track.ts';
import type { SpecialPiece } from './special-pieces.ts';
import type { BorderSide } from './geometry/placements.ts';

/** The settings form, with its fields by name. */
type SettingsForm = {
  elements: { namedItem(name: string): HTMLInputElement | null } & Record<string, HTMLInputElement>;
} & HTMLFormElement;
/** One face of a push / pull: its height before and after, and the change. */
interface FaceChange {
  start: number;
  end: number;
  delta: number;
}
/** What a push / pull would do to the selected faces. */
export interface FaceLevelPlan {
  valid?: boolean;
  changes: FaceChange[];
}
/** The track being shown: its settings and, for a drawn or imported circuit, its plan. */
export interface InspectedTrack {
  params: TrackParams;
  plan?: {
    lanes: unknown[];
    outlines?: unknown[];
    flatCrossing?: { crossings: Crossing[] } | null;
  } | null;
  custom?: unknown;
  sourceName?: string;
}
/** The form's values not yet applied. any: form values read from the settings form */
type Draft = Record<string, any>;
/** A saved edit from the part's history. any: saved history data */
type SavedOp = Record<string, any>;
/** A picked face, or a group of walls picked together. */
export type InspectedRegion = SelectedFace & { wallGroup?: boolean };
/** The part being edited. */
interface InspectedPart {
  name?: string;
  bounds: { min: number[]; max: number[] };
  indices?: ArrayLike<number>;
}
/** A picked edge or hole rim. */
type PickedEdge = Parameters<typeof isHoleRim>[0] & Parameters<typeof edgeSelectionLabel>[0][number];
/** The context the feature, hole and heal tools read. */
type FeatureContext = Parameters<typeof holeModifyControls>[0] &
  Parameters<typeof healStretchControls>[1] &
  Parameters<typeof featureControls>[1] & { edges?: PickedEdge[] };
/** What the part editor's inspector shows. */
export interface EditorInspectorState extends Omit<Parameters<typeof assemblyControls>[1], 'op'> {
  region?: InspectedRegion | null;
  part?: InspectedPart | null;
  op?: SavedOp | null;
  art?: { name?: string } | null;
  measuring?: boolean;
  distance?: number | null;
  selectionCount?: number;
  /** The section of STL Edit that is open, and which button opened the tool. */
  section?: string;
  view?: string;
  /** The number of the step being changed. */
  step?: number;
  partCount?: number;
  selectionReplaced?: boolean;
  extendPicks?: boolean;
  features: FeatureContext;
  activeSketch?: { name?: string; planeLabel?: string } | null;
  tolerance?: number;
  creation: CreateContext & { draft: Draft };
  trimDimension?: string;
  defaultTrimAmount?: number;
  defaultFaceHeight?: number;
  profileKind?: string;
  splitKind?: string;
  axis?: string;
  arc?: { center?: number[]; start?: number; end?: number; mid?: number } | null;
}

const num = (p: TrackParams, k: keyof TrackParams, label: string, unit?: string, opts?: FieldOptions) => field(k, label, p[k], unit, opts);
const full = (act: string, label: string, glyph: string) => button(act, label, glyph, 'secondary full');
// A piece of a pack also has Apply to Pack Rules, always shown.
const settingsForm = (body: string, label: string, linked = false, track = false) =>
  '<form id="settings-form"><div class="property-scroll">' + body + '</div>' +
  '<div class="property-commit' + (linked ? ' pack-linked' : '') + '">' +
  '<div class="pack-apply" data-pack-apply hidden></div>' +
  '<div id="live-status" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">Live view</div>' +
  '<div class="form-actions">' +
  button('restore', 'Undo changes', 'reset', 'secondary') +
  (track ? button('apply-collection', 'Apply to Pack Rules', '', 'secondary') : '') +
  button('apply', label, '', 'primary') +
  '</div></div></form>';

const separateAddition = (enabled: boolean) =>
  sect('What you get', check('separate', 'Keep it as its own part', enabled) +
  '<p id="separate-hint" class="hint" hidden></p>');

export function syncFaceLevels(form: HTMLFormElement | null | undefined, plan: FaceLevelPlan | null | undefined) {
  const box = form?.querySelector<HTMLElement>('[data-face-levels]');
  if (!box) return;
  const changes = plan?.changes ?? [];
  box.hidden = !changes.length;
  if (!changes.length) return;
  let markup: string;
  if (changes.length <= 12) {
    const rows = changes
      .map(
        ({ start, end, delta }, i) =>
          '<tr><th scope="row">' +
          (i + 1) +
          '</th><td>' +
          fmt(start) +
          '</td><td>' +
          fmt(end) +
          '</td><td>' +
          (delta > 0 ? '+' : '') +
          fmt(delta) +
          '</td></tr>',
      )
      .join('');
    markup =
      '<table><caption>Face heights (mm)</caption><thead><tr><th>Face</th><th>Start</th><th>Result</th><th>Change</th></tr></thead><tbody>' +
      rows +
      '</tbody></table>';
  } else {
    const raised = changes.filter(({ delta }) => delta > 0).length;
    const lowered = changes.filter(({ delta }) => delta < 0).length;
    const range = (key: 'start' | 'end') => {
      const levels = changes.map((change) => change[key]);
      const low = Math.min(...levels),
        high = Math.max(...levels);
      return low === high ? fmt(low) : fmt(low) + '–' + fmt(high);
    };
    markup =
      '<strong>' +
      changes.length +
      ' face heights (mm)</strong><p>Start ' +
      range('start') +
      ' · Result ' +
      range('end') +
      '</p>' +
      (changes.every(({ delta }) => Number.isFinite(delta))
        ? '<p>' +
          raised +
          ' raised · ' +
          lowered +
          ' lowered · ' +
          (changes.length - raised - lowered) +
          ' at target</p>'
        : '');
  }
  // Keep screen-reader table navigation intact when only the camera changes.
  if (box.innerHTML !== markup) box.innerHTML = markup;
}

export function syncOperationControls(form: SettingsForm | null | undefined, facePlan?: FaceLevelPlan | null) {
  const extent = form?.elements.namedItem('extent');
  if (extent) {
    const through = extent.value === 'through';
    form!.querySelector<HTMLElement>('[data-fixed-depth]')!.hidden = through;
    form!.elements.namedItem('depth')!.disabled = through;
  }
  const distance = form?.elements.namedItem('faceDistance');
  const commonHeight =
    form?.elements.namedItem('faceMoveMode')?.value === 'height';
  if (distance) {
    form!.querySelector<HTMLElement>('[data-offset-controls]')!.hidden = commonHeight;
    form!.querySelector<HTMLElement>('[data-height-controls]')!.hidden = !commonHeight;
    distance.disabled = commonHeight;
    form!.elements.faceHeight.disabled = !commonHeight;
    for (const button of form!.querySelectorAll<HTMLElement>('[data-move-sign]')) {
      button.setAttribute(
        'aria-pressed',
        String(
          Math.sign(distance.valueAsNumber) === Number(button.dataset.moveSign),
        ),
      );
    }
  }
  const separate = form?.elements.namedItem('separate');
  if (!separate) return;
  const signed =
    form!.elements.namedItem('faceAngle') ??
    form!.elements.namedItem('faceDistance');
  const removing = commonHeight
    ? !facePlan?.valid || facePlan.changes.some(({ delta }) => delta < 0)
    : signed
      ? !(signed.valueAsNumber > 0)
      : (
          form!.elements.namedItem('operation') ??
          form!.elements.namedItem('textMethod')
        )?.value === 'cut';
  const hint = form!.querySelector<HTMLElement>('#separate-hint')!;
  separate.disabled = removing;
  if (removing) {
    separate.checked = false;
    separate.setAttribute('aria-describedby', hint.id);
    hint.textContent = commonHeight
      ? 'Only when every face goes up.'
      : signed?.name === 'faceDistance'
        ? 'An outward move can create a separate printable part.'
        : signed
          ? 'A positive face angle creates a wedge you can print separately.'
          : form!.elements.namedItem('textMethod')
            ? 'Raised lettering can be printed as a separate part.'
            : 'Use Add profile to make a separate part.';
  } else separate.removeAttribute('aria-describedby');
  hint.hidden = !removing;
}

// The eight sections of a piece. The ids are the older tab names, kept so saved
// views, warnings and guides still find their settings.
const trackTasks: [string, string, string][] = [
  ['geometry', 'Shape', 'track'],
  ['profile', 'Cross-section', 'layers'],
  ['borders', 'Borders', 'move'],
  ['markings', 'Markings', 'markings'],
  ['trackside', 'Trackside', 'trackside'],
  ['offroad', 'Off-road', 'offroad'],
  ['joints', 'Joints', 'join'],
  ['print', 'Print', 'plate'],
];
// Which section shows a setting (for warnings that jump to one).
const SECTION_OF_FIELD: [RegExp, string][] = [
  [/^(whiteLine|roadCentreLine|dash|roadKerb|kerb|groove|grid|roadLineGroove|borderLineGroove|spPitWhiteLine|spPitCrossingStyle|spPitGrid)/, 'markings'],
  [/^(segments|borderSegments)$/, 'print'],
  [/^trackside/, 'trackside'],
  [/^offroad/, 'offroad'],
  [/^slot(Edge|Start|End|Lanes|Lane[1-8](Start|End))$/, 'geometry'],
  [/^(roadTexture|texture[A-Z])/, 'markings'],
  [/^slope[A-Z]/, 'geometry'],
];
export function sectionForField(field: string | null | undefined, fallback?: string) {
  return SECTION_OF_FIELD.find(([re]) => re.test(field ?? ''))?.[1] ?? fallback;
}

// A dot marks the sections where a pack piece has settings of its own, not
// its pack rules.
export function trackNavigation(tab: string, own: ReadonlySet<string> = new Set()) {
  return (
    '<nav class="component-nav" aria-label="Track components">' +
    trackTasks
      .map(
        ([id, label, glyph]) =>
          '<button type="button" data-tab="' +
          id +
          '" aria-pressed="' +
          (id === tab) +
          '" class="' +
          (id === tab ? 'active' : '') +
          '"' +
          (own.has(id) ? ' title="' + label + ': own settings, not the pack rules"' : '') +
          '>' +
          icon(glyph) +
          '<span>' +
          label +
          '</span>' +
          (own.has(id) ? '<span class="np-dot" aria-label="Own settings"></span>' : '') +
          '</button>',
      )
      .join('') +
    '</nav>'
  );
}

const assemblyNotesMarkup = (params: SpecialPiece) =>
  specialAssemblyNotes(params).map(note => '<p class="hint">' + esc(note) + '</p>').join('');

export function syncPitAssemblyNotes(form: HTMLFormElement, params: TrackParams) {
  const notes = form.querySelector('[data-assembly-notes="pit"]');
  if (!notes || params.special?.type !== 'pit') return;
  const markup = assemblyNotesMarkup(params as SpecialPiece);
  if (notes.innerHTML !== markup) notes.innerHTML = markup;
}

// pack: for a piece of a pack, whether this section has settings of its own.
export function trackInspector(project: { track: InspectedTrack }, tab: string, draft: Draft = {}, pack: { own?: boolean } | null = null) {
  const p = project.track.params;
  let html = '';
  let road = '';
  if (tab === 'geometry') {
    const kinds: [string, string][] = [
      ['straight', 'Straight'],
      ['curve', 'Corner'],
    ];
    if (project.track.plan)
      kinds.push([
        'import',
        project.track.custom ? 'Drawn path' : 'Circuit drawing',
      ]);
    if (p.special) {
      html += '<h4 class="special-title">' + esc(specialName(p.special.preset ?? p.special.type)) + '</h4>' + specialControls(p as SpecialPiece);
      html += details('Assembly and wiring', '<div data-assembly-notes="' + esc(p.special.type) + '">' +
        assemblyNotesMarkup(p as SpecialPiece) + '</div>' +
        (['hairpin','r0Crossover','crossover','diamond'].includes(p.special.type)
          ? full('export-crossing-sample', 'Export crossing test STL', 'export') : ''));
    } else road += choice('kind', 'Kind of piece', p.kind, kinds);
    if (p.kind === 'import')
      road +=
        '<p class="selection-note">' +
        esc(project.track.sourceName) +
        ' · ' +
        project.track.plan!.lanes.length + // an imported piece always has its plan
        ' lane paths</p>';
    if (p.kind === 'import' && project.track.custom)
      road += full('edit-custom', 'Edit drawn path', 'sketch');
    const crossing =
      p.kind === 'import' ? project.track.plan?.flatCrossing : undefined;
    if (crossing?.crossings.length) {
      const upper = crossing.crossings
        .map((c, i) =>
          choice(
            'crossingUpper' + i,
            'Upper road' +
              (crossing.crossings.length > 1 ? ' at crossing ' + (i + 1) : ''),
            c.upperPass,
            [
              ['first', 'Section ' + (c.firstSection! + 1)], // flatCrossingPlan numbers the sections of each crossing
              ['second', 'Section ' + (c.secondSection! + 1)],
            ],
          ),
        )
        .join('');
      html += details(
        'Bridge and supports',
        '<div data-bridge-profile></div>' +
          upper +
          field(
            'bridgeClearance',
            'Clearance under bridge',
            p.bridgeClearance ?? 60,
            'mm',
            { min: 1, max: 500 },
          ) +
          field(
            'bridgeSupportCount',
            'Blocks per crossing',
            p.bridgeSupportCount ?? 0,
            '',
            { min: 0, max: 32, step: 1 },
          ) +
          check(
            'bridgeApproaches',
            'Include approach blocks',
            p.bridgeApproaches !== false,
          ) +
          '<p class="hint">Set the count to 0 for your own supports. With approach blocks, flat straights tilt up to the level deck. Joints at a change of slope are plain. Within a slope, use integral tabs. Removable clips fit the level pieces.</p>',
        true,
      );
    }
    const width =
      p.kind !== 'import' || project.track.custom || !project.track.plan?.outlines?.length ? num(p, 'width', 'Road width') : '';
    if (!p.special && p.kind === 'curve')
      road +=
        '<label class="field"><span>Inside radius</span><span class="input-wrap"><input type="number" step="any" data-inner-radius><small>mm</small></span></label>' +
        num(p, 'radius', 'Radius at the middle of the road') + num(p, 'angle', 'Angle', '°') + width;
    else if (!p.special && p.kind === 'straight')
      road +=
        num(p, 'length', 'Length') + width +
        slopeControls(p as unknown as Parameters<typeof slopeControls>[0]) +
        check('endStop', 'Dead end: the slots stop inside the piece', p.endStop === true) +
        '<fieldset class="border-apex-fields" data-end-stop' + (p.endStop === true ? '>' : ' hidden disabled>') +
        field('endStopGap', 'Road beyond the slot end', p.endStopGap ?? END_STOP_GAP.default, 'mm', {
          min: END_STOP_GAP.limits[0], max: END_STOP_GAP.limits[1],
        }) +
        '<p class="hint">For the last piece of a dead-end lane, such as a pit bay. The slots and braid stop short of end B. That end is closed: it has no connectors and nothing joins it.</p></fieldset>';
    else road += width;
    if (road) html = p.special ? html + details('Road', road, true) : details('Road', road, true) + html;
    if (p.kind !== 'import' || project.track.custom)
      html += details(
        'Lanes',
        '<div class="lane-diagram" data-lane-diagram></div>' +
          num(p, 'lanes', 'Number of lanes', '', { min: 1, step: 1 }) +
          '<p class="hint" data-centred-lane' + (p.kind === 'import' && p.slotPosition ? ' data-drawn-slot' : '') + (p.lanes === 1 && !p.slotPosition ? '' : ' hidden') +
          '>Main slot on the road centreline.</p>' +
          '<div data-lane-spacing-controls' + (p.lanes === 1 ? ' hidden' : '') + '>' +
          num(p, 'laneSpacing', 'Distance between lanes', 'mm', { min: 0.1, max: 1000 }) +
          (p.special || p.kind === 'import' ? '' : slotSpacingHint(p)) +
          (p.special ? '' : laneLayoutControls(p)) + '</div>' +
          // Plain straights and curves, a diamond and a pit: any
          // other special keeps its slots where its own shape puts them, and
          // a drawn path sets them in its drawing.
          (p.kind === 'import' || (p.special && !['diamond', 'pit'].includes(p.special.type))
            ? ''
            : slotPositionControls(p)),
        true, 'lanes',
      );
  } else if (tab === 'print') {
    const crossing =
      p.kind === 'import' ? project.track.plan?.flatCrossing : undefined;
    html += details(
      'Print plate',
      '<div class="print-fit" data-print-fit></div>' + full('plate', 'Print plate and fit…', 'plate'),
      true,
    );
    html += details(
      'Parts',
      num(
        p,
        'segments',
        crossing ? 'Cut the longest span into' : 'Cut the road into',
        '',
        { min: 1, max: 32, step: 1 },
      ) + (p.special?.type === 'diamond'
        ? '<p class="hint">One segment keeps the diamond whole. A setting of two produces one centre block and four arms. Each additional step divides all four arms again.</p>'
        : p.special?.type === 'pit' && p.lanes > 1
          ? '<p class="hint">One segment keeps the pit whole. Higher counts split the road lengthwise between the main slots as well as across its length. Seams clear the turnout and merge.</p>'
          : '') +
      (p.borderSide === 'none' ? '' :
        num(
          p,
          'borderSegments',
          p.kind === 'import' && project.track.plan?.flatCrossing
            ? 'Cut the longest border span into'
            : p.special?.type === 'diamond' ? 'Cut each border arm into' : 'Cut each border into',
          '',
          { min: 1, max: 32, step: 1 },
        )),
      true, 'segments',
    );
    html += details(
      'Check and export',
      full('view-underside', 'Look at the underside', 'layers') +
      full('export-menu', 'Export this piece…', 'export'),
      true,
    );
  } else if (tab === 'markings') {
    html +=
      roadLineFolder(p) +
      (p.borderSide !== 'none' ? borderLineFolder(p, false) : '') +
      kerbFolder(p, draft.kerbEdge) +
      // A texture is for plain straights and corners.
      (!p.special && p.kind !== 'import' ? textureFolder(p as unknown as Parameters<typeof textureFolder>[0]) : '') +
      (p.kind === 'straight' && !p.special ? startingGridControls(p) : '') +
      lineSizeFolder(p);
  } else if (tab === 'profile') {
    const raised = (draft.braidStyle ?? p.braidStyle) === 'raised';
    html += profileDiagram(p);
    html += details(
      'Road body',
      num(p, 'height', 'Height') +
      check('hollow', 'Hollow underneath', p.hollow) +
      num(p, 'deck', 'Top thickness') +
      num(p, 'wall', 'Side thickness') +
      '<fieldset class="border-apex-fields" data-underside-ribs' + (p.hollow ? '>' : ' hidden disabled>') +
        check('reinforcement', 'Ribs for strength', p.reinforcement) +
        '<fieldset class="border-apex-fields" data-rib-spacing' + (p.reinforcement ? '>' : ' hidden disabled>') +
        num(p, 'ribSpacing', 'Distance between ribs', 'mm', {
          min: TRACK_PROFILE_LIMITS.ribSpacing[0], max: TRACK_PROFILE_LIMITS.ribSpacing[1],
        }) +
        '<p class="hint">Ribs are as thick as the sides. They move aside for connectors and moving parts.</p></fieldset></fieldset>',
      true, 'body',
    );
    html += details(
      'Guide slot',
      num(p, 'slotWidth', 'Width') + num(p, 'slotDepth', 'Depth'),
      true, 'slot',
    );
    html += details(
      'Braid',
      choice('braidStyle', 'Where the braid lies', p.braidStyle, braidStyleChoices) +
        num(p, 'braidWidth', 'Strip width') +
        '<fieldset class="border-apex-fields" data-braid-style="recessed"' + (raised ? ' hidden disabled>' : '>') +
        num(p, 'braidDepth', 'Depth') +
        '</fieldset>' +
        '<fieldset class="border-apex-fields" data-braid-style="raised"' + (raised ? '>' : ' hidden disabled>') +
        num(p, 'braidRaise', 'Raised by', 'mm', {
          min: TRACK_PROFILE_LIMITS.braidRaise[0], max: TRACK_PROFILE_LIMITS.braidRaise[1],
        }) +
        '<p class="hint">Each strip gets a flat land that stands this far above the road, so adhesive copper tape sits proud of the surface. These pieces always export driving face up.</p></fieldset>' +
        num(p, 'braidGap', 'Distance from the slot') +
        '<p class="hint">Set the distance to 0 mm for strips that touch the slot.</p>' +
        braidFeedControls(p),
      true, 'braid',
    );
  } else if (tab === 'trackside') {
    html += tracksideControls(p, draft);
  } else if (tab === 'offroad') {
    html += offroadControls(p as unknown as Parameters<typeof offroadControls>[0]);
  } else if (tab === 'borders') {
    const activeSide = draft.borderSide ?? p.borderSide;
    const none = activeSide === 'none';
    html += details('Where', choice('borderSide', 'Which side of the road', p.borderSide, [
      ['none', 'None'],
      ['outer', 'Outside / left'],
      ['inner', 'Inside / right'],
      ['both', 'Both'],
    ]) + (none ? '<p class="hint">Choose a side to add a border. Its width and ends appear here.</p>' : ''), true);
    const drawing = p.special?.type === 'diamond'
      ? '<p class="hint">Set the widths and apex positions below. Each crossing arm uses this profile on the selected sides. Follow the outlines in the live model as you edit.</p>'
      : '<div id="border-handles"></div>';
    const apexFields = (widest: boolean) => (['outer', 'inner'] as const).map((side: BorderSide) => {
      const name = side === 'outer' ? 'Outside' : 'Inside';
      const active = activeSide === 'both' || activeSide === side;
      if (!widest)
        return '<fieldset class="border-apex-fields" aria-label="' + name + ' widest point"' + (active ? '>' : ' hidden disabled>') +
          field(side + 'ApexPercent', name + ' border, along the piece', Number((apexPositionFor(p, side) * 100).toPrecision(12)), '%', {
            min: 1, max: 99,
          }) + '</fieldset>';
      return (
        '<fieldset class="border-apex-fields" aria-label="' + name + ' widest point"' +
        (active ? '>' : ' hidden disabled>') +
        field(side + 'ApexWidth', name + ' border, at its widest', apexWidthFor(p, side), 'mm', {
          min: 0, max: 2000,
        }) +
        '</fieldset>'
      );
    }).join('');
    html += '<fieldset class="border-apex-fields"' + (none ? ' hidden>' : '>') + details(
      'Width',
      drawing + num(p, 'borderEntry', 'At the start') +
        apexFields(true) +
        num(p, 'borderExit', 'At the end') +
        more('Move the widest point', apexFields(false)) +
        (activeSide === 'both' ? '<p class="hint">The widths at the start and the end are for both borders.</p>' : ''),
      true, 'borderWidths',
    ) + '</fieldset>';
    html += borderEndControls(project.track, activeSide);
  } else {
    const placing = p.special?.type === 'diamond'
      ? '<p class="hint">Both roads share the settings of end A, between parts and end B. Side positions repeat along each border arm.</p>'
      : full('place-connectors', 'Place them by hand…', 'join');
    html += jointCountControls(p, jointPicker(p.borderSide !== 'none'), placing + connectionControls(p));
    html += jointFitControls(p);
    if (p.connectorOffset) html += details(
      'Tab offset',
      num(p, 'connectorOffset', 'Tab offset from centre') +
        '<p class="hint">This saved offset applies until you choose a road tab count.</p>',
      false, 'placement',
    );
    html += details(
      'Try it first',
      (p.kind === 'import' ? '' : full('test-joint', 'Print a test joint', 'kit')) +
        full('fit-samples', 'Print a set of gaps to compare', 'kit'),
      true,
    );
  }
  const [, title, glyph] = trackTasks.find(([id]) => id === tab)!; // tab is one of trackTasks
  return (
    '<h3 class="property-title">' + icon(glyph) + title + '</h3>' +
    settingsForm(html, pack ? 'Apply to this piece' : 'Apply changes', Boolean(pack), true)
  );
}

export function isFaceTool(tab: string) {
  return [
    'hollow',
    'text',
    'hole',
    'edge-finish',
    'hole-modify',
    'wall-modify',
    'heal-feature',
    'trim-face',
    'trim-top',
    'move-face',
    'shape',
    'cut-shape',
    'tilt',
  ].includes(tab);
}
export function surfaceNote(tab: string, region?: InspectedRegion | null, saved?: unknown) {
  if (region?.wallGroup) return 'Flat walls that face different ways';
  if (region?.faceCount! > 1)
    return region!.coplanar === false
      ? 'Faces at different heights'
      : 'Faces at the same height';
  if (region?.feature === 'post')
    return 'Outline follows the bore and inner wall';
  if (region)
    return (
      (region.planar ? 'Flat' : 'Curved') +
      ' · ' +
      region.triangleIndices.length +
      ' triangles'
    );
  if (tab === 'trim-top') return 'Cuts straight down';
  if (tab === 'trim-face' || tab === 'tilt' || tab === 'move-face')
    return saved ? 'As it was saved' : 'Click a flat face on the model';
  if (tab === 'select') return 'Click a face on the model to select it.';
  return saved
    ? 'Saved place. Click another face to move it there'
    : 'Click the model where you want it.';
}
function command(action: string, label: string, glyph: string) {
  return '<button type="button" class="secondary full" data-action="' + action + '">' + icon(glyph) + '<span>' + esc(label) + '</span></button>';
}

export function selectionTitle(tab: string, region?: InspectedRegion | null, part?: InspectedPart | null, saved?: unknown) {
  if (region?.faceCount! > 1) return region!.faceCount + ' faces chosen';
  if (region?.feature === 'post') return 'Screw post top';
  if (tab === 'trim-top') return 'Top of the part';
  if (region?.planar && part && region.normal[2] > 0.999999) {
    if (Math.abs(part.bounds.max[2] - region.origin[2]) < 0.0001) return 'Top face';
    return 'Face ' + fmt(region.origin[2] - part.bounds.min[2]) + ' mm above the bottom';
  }
  return region ? (region.planar ? 'Flat face' : 'Curved face') : saved ? 'The face it was made on' : 'No face chosen';
}

/** The top of the menu: what is being changed, the way back and the way out. */
function menuHead(title: string, note: string, { back = '', letGo = false, count = -1, id = '' } = {}) {
  return (
    '<div class="edit-head">' +
    (back ? '<button type="button" class="editor-back" ' + back + ' title="Back to the tools" aria-label="Back to the tools">‹</button>' : '') +
    '<div><h3' + (id ? ' id="' + id + '"' : '') + (count >= 0 ? ' data-count="' + count + '" aria-live="polite"' : '') + '>' + esc(title) + '</h3><div class="edit-note">' + note +
    (letGo ? '<button type="button" class="link" data-action="let-go" title="Choose nothing">Let go</button>' : '') +
    '</div></div></div>'
  );
}
const noteLine = (text: string, id = '') => '<p' + (id ? ' id="' + id + '"' : '') + '>' + esc(text) + '</p>';
/** Settings that need no Apply: the tools to choose from. */
const plainForm = (body: string) => '<form id="settings-form"><div class="property-scroll">' + body + '</div></form>';

function selectionText(tab: string, s: EditorInspectorState) {
  const saved = !s.selectionReplaced && (s.op?.frame || s.op?.faces?.length);
  const several = !s.region && s.selectionCount! > 1;
  return {
    title: several ? s.selectionCount + ' faces chosen' : selectionTitle(tab, s.region, s.part, saved),
    note: several ? 'Saved face outlines' : surfaceNote(tab, s.region, saved),
  };
}
/** How to choose more than one, and how far a curved face reaches. */
function chooseMore(s: EditorInspectorState, reach = false) {
  return details(
    'Choose more',
    '<div class="multi-selection"><button type="button" class="secondary full" data-action="multi-pick" aria-pressed="' + Boolean(s.extendPicks) + '">' +
      icon('plus') + 'Add with every click</button>' +
      (s.region?.feature === 'post' && s.selectionCount === 1 ? button('whole-face', 'Take the whole face', 'select', 'secondary full') : '') + '</div>' +
      (reach
        ? field('tolerance', 'Take in slopes up to', s.tolerance, '°', { min: 0, max: 85 }) +
          '<p class="hint">Higher takes in more of a curved face, past sharper bends.</p>'
        : '<p class="hint">Or hold Shift and click. Click one again to leave it out.</p>'),
  );
}

function sketchMenu(s: EditorInspectorState) {
  return (
    menuHead(s.activeSketch!.name ?? 'Sketch', noteLine('Sketch · ' + (s.activeSketch!.planeLabel ?? '')), { letGo: true }) +
    plainForm(
      sect('Make it solid', toolGrid(['extrude', 'revolve', 'sweep', 'loft'])) +
        sect('The drawing', command('edit-active-sketch', 'Change the drawing', 'sketch')) +
        '<p class="hint">Follow a path and Blend need a second sketch.</p>',
    )
  );
}
function facesMenu(s: EditorInspectorState) {
  const { region, part } = s;
  const edges = s.features?.edges ?? [];
  if (edges.length) {
    const holes = edges.every(isHoleRim);
    const label = holes ? edges.length + (edges.length === 1 ? ' hole' : ' holes') : edgeSelectionLabel(edges);
    return (
      menuHead(label + ' chosen', noteLine(holes ? 'The rim you clicked' : 'Click another edge to change your mind'), { letGo: true, count: edges.length, id: 'edge-selection-count' }) +
      plainForm(faceTools(region, edges) + chooseMore(s))
    );
  }
  if (s.activeSketch && !region) return sketchMenu(s);
  if (!part && !region)
    return (
      menuHead('Nothing here yet', noteLine('A design starts with one part')) +
      plainForm(sect('Start with', button('add-part', 'Add a part', 'plus', 'primary full') + '<p class="hint">A box, a tube, your own drawing, an STL or a part from your Library.</p>'))
    );
  if (!region)
    return (
      menuHead('Nothing chosen', noteLine('Click the model to choose where to work', 'surface-note'), { count: 0, id: 'selection-count' }) +
      plainForm(pickAdvice() + chooseMore(s))
    );
  const { title, note } = selectionText('select', s);
  return (
    menuHead(title, noteLine(note, 'surface-note'), { letGo: true, count: s.selectionCount ?? 0, id: 'selection-count' }) +
    plainForm('<div data-face-tools>' + faceTools(region) + '</div>' + chooseMore(s, !region.wallGroup))
  );
}
/** The tools of the open section as picture buttons, the chosen one marked. */
function sectionTools(s: EditorInspectorState, current?: ToolKey) {
  const { tools } = EDIT_SECTIONS.find((x) => x.id === s.section)!;
  const chosen = s.assemblyParts.length;
  if (s.section !== 'join') return sect('What to do', toolGrid(tools, current, s.partCount ? [] : ['smooth', 'fewer', 'loose']));
  if ((s.partCount ?? 0) < 2)
    return sect('Join parts', '<p class="hint">This needs a second part.</p>' + button('add-part', 'Add a part', 'plus', 'secondary full'));
  return sect(
    'What to do',
    toolGrid(tools, current, chosen < 2 ? tools : chosen > 2 ? ['align'] : []) +
      '<p class="hint">' +
      (chosen < 2 ? 'Tick the parts to join in the list on the left.' : chosen + ' parts are ticked in the list on the left.' + (chosen > 2 ? ' Line up takes two at a time.' : '')) +
      '</p>',
  );
}

export function editorInspector(tab: string, s: EditorInspectorState) {
  return '<div class="editor-inspector">' + editorMenu(tab, s) + '</div>';
}
function editorMenu(tab: string, s: EditorInspectorState) {
  const { region, art, op, part } = s;
  const p = op ?? {};
  const view = s.view ?? '';
  if (s.measuring)
    return (
      menuHead('Measure', '<p id="measurement-note">' + (s.distance != null ? fmt(s.distance) + ' mm from point to point' : 'Click two points on the same part.') + '</p>', { back: 'data-action="pick"' }) +
      plainForm(
        s.distance! > 0
          ? sect('Is that right?', '<p class="hint">If you know the real distance, the whole part can be made to match it.</p>' + full('calibrate', 'Make it the real size', 'measure'))
          : '',
      )
    );
  const own = Boolean(s.section) && s.section !== 'faces';
  if (tab === 'select')
    return own
      ? menuHead(part?.name ?? 'Nothing here yet', noteLine(s.section === 'join' ? 'Works on the parts you tick' : 'Changes the whole part')) + plainForm(sectionTools(s))
      : facesMenu(s);
  let html = '';
  if (isSolidTool(tab)) {
    const layout = Object.fromEntries(
      ['primitiveShape', 'creationResult', 'profileSketch', 'loftSketch']
        .filter((k) => k in s.creation.draft)
        .map((k) => [k, s.creation.draft[k]]),
    );
    html += createSolidControls(tab, { ...p, ...layout }, s.creation);
  } else if (tab === 'hole-modify') html += holeModifyControls(s.features);
  else if (tab === 'heal-feature' || tab === 'stretch-section') html += healStretchControls(tab, s.features);
  else if (isFeatureTool(tab)) html += featureControls(tab, s.features);
  else if (['text', 'hollow', 'simplify', 'reshape', 'mould', 'copies'].includes(tab)) {
    html += solidToolControls(tab, p, part, view);
    if (tab === 'text') html += separateAddition(p.separate ?? false);
  } else if (assemblyTab(tab)) html += assemblyControls(tab, s);
  else if (tab === 'trim-face' || tab === 'trim-top') {
    const mode = p.trimMode ?? 'remove';
    const finished = s.trimDimension ?? 'Height left';
    html += sect(
      'What to take off',
      choice('trimMode', 'Fill in', mode, [
        ['remove', 'Take off'],
        ['remaining', finished],
      ]) +
        field('trimAmount', mode === 'remove' ? 'Take off' : finished, p.amount ?? s.defaultTrimAmount, 'mm', { min: 0 }) +
        '<output id="trim-size" class="face-size-change"></output>' +
        '<p class="hint">Everything past the cut goes, across the whole part.' + (tab === 'trim-top' ? ' To cut along another face, click that face and choose Trim.' : '') + '</p>',
    );
  } else if (tab === 'move-face') {
    const mode = p.moveMode ?? 'offset';
    const distance = p.moveMode === 'offset' ? p.value : p.depth ? (p.type === 'cut' ? -p.depth : p.depth) : 0;
    html +=
      sect(
        'How far',
        choice('faceMoveMode', 'Fill in', mode, [
          ['offset', 'How far'],
          ['height', 'New height'],
        ]) +
          '<div data-offset-controls>' +
          field('faceDistance', 'Move by', distance) +
          '<div class="pick pick-words" role="group" aria-label="Which way">' +
          '<button type="button" data-move-sign="-1" aria-pressed="false"><span>In</span></button>' +
          '<button type="button" data-move-sign="1" aria-pressed="false"><span>Out</span></button></div>' +
          '<p class="hint">Or drag the arrow on the model. A minus goes in.</p></div>' +
          '<div data-height-controls>' +
          field('faceHeight', 'Height above the bottom', mode === 'height' ? p.value : s.defaultFaceHeight, 'mm', { min: 0 }) +
          '<p class="hint">Faces at different heights all come to this one.</p></div>' +
          '<div data-face-levels hidden></div>' +
          '<output id="face-size-change" class="face-size-change" hidden></output>',
      ) + separateAddition(p.separate ?? false);
  } else if (tab === 'shape' || tab === 'cut-shape') {
    const shapes: [string, string][] = [
      ['rectangle', 'Rectangle'],
      ['circle', 'Circle'],
      ['slot', 'Round ends'],
    ];
    if (region?.planar || p.profileKind === 'face') shapes.push(['face', 'The whole face']);
    if (art || p.profileKind === 'drawing') shapes.push(['drawing', art?.name ?? p.artName ?? 'Your drawing']);
    const kind = s.profileKind ?? p.profileKind ?? 'rectangle';
    let shape = '<input type="hidden" name="operation" value="' + (tab === 'shape' ? 'add' : 'cut') + '">' + choice('profileKind', 'Shape', kind, shapes);
    if (['rectangle', 'circle', 'slot'].includes(kind))
      shape += field('shapeWidth', ({ circle: 'Diameter', rectangle: 'Width', slot: 'Length' } as Record<string, string>)[kind], p.shapeWidth ?? 12);
    if (kind === 'rectangle') shape += field('shapeHeight', 'Length', p.shapeHeight ?? 8);
    if (kind === 'slot') shape += field('shapeHeight', 'Width', p.shapeHeight ?? 4);
    if (kind === 'drawing') shape += field('drawingScale', 'Size of the drawing', p.drawingScale ?? 1, '×');
    html += sect('Shape', shape + full('import-shape', 'Use an SVG or DXF', 'import'));
    const depth = field('depth', tab === 'shape' ? 'Stands out by' : 'Depth', p.depth ?? 2);
    html += sect(
      tab === 'shape' ? 'How high' : 'How deep',
      tab === 'cut-shape'
        ? choice('extent', 'Goes', p.extent ?? 'distance', [
            ['distance', 'Set a depth'],
            ['through', 'Right through'],
          ]) + '<div data-fixed-depth>' + depth + '</div>'
        : depth,
    );
    html += sect(
      'Place',
      field('dx', 'Along the face', p.userOffset?.[0] ?? 0) +
        field('dy', 'Across the face', p.userOffset?.[1] ?? 0) +
        field('rotation', 'Turn', p.rotation ?? 0, '°') +
        more('Lean over', field('tilt', 'Lean by', p.tilt ?? 0, '°') + field('azimuth', 'Which way', p.tiltAzimuth ?? 0, '°')),
    );
    if (tab === 'shape') html += separateAddition(p.separate ?? false);
  } else if (tab === 'split') {
    const split = s.splitKind ?? p.type ?? 'split';
    let where = choice('splitKind', 'Cut', split, [
      ['split', 'Straight'],
      ['radialSplit', 'Across a bend'],
    ]);
    if (split === 'split') {
      const axis = s.axis ?? p.axis ?? 'x',
        i = ['x', 'y', 'z'].indexOf(axis);
      const mid = part ? (part.bounds.min[i] + part.bounds.max[i]) / 2 : 0;
      const position = p.position ?? +mid.toFixed(3);
      where +=
        choice('axis', 'Which way', axis, [
          ['x', 'Left / right'],
          ['y', 'Front / back'],
          ['z', 'Up / down'],
        ]) +
        field('position', 'Cut at', position) +
        (part ? slider('position', 'Cut at', part.bounds.min[i], part.bounds.max[i], position) : '');
    } else {
      const start = p.startAngle ?? s.arc?.start ?? 0,
        end = p.endAngle ?? s.arc?.end ?? 30,
        angle = p.splitAngle ?? s.arc?.mid ?? 15;
      where +=
        field('splitAngle', 'Cut at', angle, '°') +
        slider('splitAngle', 'Cut at', start, end, angle, 0.1, ['start', 'end']) +
        (s.arc || op ? (body: string) => more('The bend', body) : (body: string) => body)(
          field('cx', 'Middle, left / right', p.center?.[0] ?? s.arc?.center?.[0] ?? 0) +
            field('cy', 'Middle, front / back', p.center?.[1] ?? s.arc?.center?.[1] ?? 0) +
            field('start', 'Starts at', start, '°') +
            field('end', 'Ends at', end, '°'),
        );
    }
    html +=
      sect('Where', where) +
      sect(
        'After the cut',
        choice('keep', 'Keep', p.keep ?? 'both', [
          ['both', 'Both'],
          ['low', 'First'],
          ['high', 'Second'],
        ]) +
          check('rebuild', 'Copy the ends onto the cut', p.rebuild ?? true) +
          (split === 'split' ? field('band', 'Length of an end', p.band ?? 11) : field('bandAngle', 'Length of an end', p.bandAngle ?? 3, '°')) +
          '<p class="hint">The joints at the ends of the part come back at the cut, so the pieces fit together again. Take in the whole joint.</p>',
      );
  } else if (tab === 'tilt') {
    html +=
      sect(
        'Tilt',
        field('faceAngle', 'Angle', p.angle ?? 10, '°') +
          choice('pivot', 'Hinge on', p.pivot ?? 'u-min', [
            ['u-min', sideName((region ?? p.frame)?.u, false)],
            ['u-max', sideName((region ?? p.frame)?.u, true)],
            ['v-min', sideName((region ?? p.frame)?.v, false)],
            ['v-max', sideName((region ?? p.frame)?.v, true)],
          ]) +
          '<p class="hint">The face goes up from the hinge. A minus takes it down.</p>' +
          more('Move the hinge', field('hingeRotation', 'Turn it', p.hingeRotation ?? 0, '°') + field('pivotOffset', 'Into the face', p.pivotOffset ?? 0)),
      ) + separateAddition(p.separate ?? false);
  } else {
    // One step can move, turn and size at once: a side that is in use shows with the one that is open.
    const has = { ...p, ...s.assemblyDraft } as SavedOp;
    const turned = [has.rx ?? p.rotate?.[0], has.ry ?? p.rotate?.[1], has.rz ?? p.rotate?.[2], has.mirror ? 1 : 0].some((v) => Number(v ?? 0) !== 0),
      shifted = [has.mx ?? p.move?.[0], has.my ?? p.move?.[1], has.mz ?? p.move?.[2]].some((v) => Number(v ?? 0) !== 0),
      sized = Number(has.scale ?? 1) !== 1;
    const side = (id: string, used: boolean, body: string) => '<div data-side="' + id + '"' + (view === id || used ? '' : ' hidden') + '>' + body + '</div>';
    html +=
      side('move', shifted, sect(
        'Move by',
        field('mx', 'Left / right', p.move?.[0] ?? 0) +
          field('my', 'Front / back', p.move?.[1] ?? 0) +
          field('mz', 'Up / down', p.move?.[2] ?? 0) +
          (p.layFlat ? '' : '<button type="button" class="secondary full" data-undo-position disabled>Undo move</button><p class="hint">Or drag it on the model: an arrow moves it one way, the middle moves it anywhere on the plate.</p>'),
      )) +
      side('turn', turned, sect(
        'Turn by',
        field('rz', 'Flat on the plate', p.rotate?.[2] ?? 0, '°') +
          '<div class="edit-quarters" role="group" aria-label="Turn flat on the plate">' + [-90, -45, 45, 90].map((n) => '<button type="button" class="secondary" data-turn-by="' + n + '">' + (n > 0 ? '+' : '−') + Math.abs(n) + '°</button>').join('') + '</div>' +
          field('rx', 'Tip forward', p.rotate?.[0] ?? 0, '°') +
          field('ry', 'Tip sideways', p.rotate?.[1] ?? 0, '°') +
          check('mirror', 'Mirror it left to right', p.mirror),
      )) +
      side('size', sized, sect(
        'Size',
        (p.layFlat
          ? ''
          : '<label class="field"><span>Go by</span><select data-size-axis aria-label="Go by"><option value="0">Width</option><option value="1">Length</option><option value="2">Height</option></select></label>' +
            '<label class="field"><span>Make that</span><span class="input-wrap"><input data-size-target type="number" step="any" min="0" aria-label="Make that"><small>mm</small></span></label>') +
          field('scale', 'Times', p.scale ?? 1, '×') +
          '<p class="hint">The whole part grows or shrinks with it. To make only one side longer, use Stretch.</p>',
      ));
  }
  if (isFaceTool(tab) && tab !== 'trim-top') {
    const reach = !['edge-finish', 'hole-modify', 'wall-modify', 'heal-feature'].includes(tab);
    if (reach || tab !== 'heal-feature') html += chooseMore(s, reach);
  }
  const key = toolKeyOf(tab, view);
  const current = isSolidTool(tab) ? undefined : key;
  const name = tab === 'primitive' ? 'Shape' : key ? editTool(key).name : '';
  const back = op ? 'data-action="cancel-op"' : 'data-return-tab="select"';
  const { title, note } = selectionText(tab, s);
  const face = isFaceTool(tab) && !['trim-top', 'edge-finish', 'hole-modify'].includes(tab);
  const head =
    own && !op
      ? menuHead(part?.name ?? '', noteLine(s.section === 'join' ? 'Works on the parts you tick' : 'Changes the whole part'))
      : menuHead(name, face ? '<p class="editor-selection"><strong id="selection-count" data-count="' + (s.selectionCount ?? 0) + '">' + esc(title) + '</strong> · <span id="surface-note">' + esc(note) + '</span></p>' : noteLine(part?.name ?? ''), { back });
  return head + editForm((own && !op ? sectionTools(s, current) : '') + html, op ? s.step : undefined);
}
/** The tool's settings, and the bar that keeps the change or leaves it. */
function editForm(body: string, step?: number) {
  return (
    '<form id="settings-form"><div class="property-scroll">' + body + '</div><div class="property-commit">' +
    (step ? '<p class="edit-step">Changing step ' + step + '</p>' : '') +
    '<div id="live-status" role="status" aria-live="polite" aria-atomic="true" tabindex="-1"></div><div class="form-actions">' +
    button('restore', 'Restore', 'reset', 'secondary') +
    '<button type="button" class="secondary" ' + (step ? 'data-action="cancel-op">Leave as it was' : 'data-return-tab="select">Cancel') + '</button>' +
    button('apply', step ? 'Change step' : 'Apply', '', 'primary') +
    '</div></div></form>'
  );
}
