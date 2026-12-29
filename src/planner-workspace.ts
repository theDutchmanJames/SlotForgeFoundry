import { glazingSheets, glazingSvg } from './building-glazing.ts';
import { markingsOf } from './markings-controls.ts';
import {
  takesRoadTexture,
  textureSettings,
} from './geometry/road-texture.ts';
import { openTrackLibrary } from './library-store.ts';
import { trackWithProfile } from './library-profile.ts';
import { trackThumbnail } from './library-view.ts';
import { listenFriendlyControls, mountFriendlyControls, syncFriendlyControls } from './friendly-controls.ts';
import { offroadSettings, type OffroadSettings } from './geometry/offroad.ts';
import { carriesOffroad } from './offroad-list.ts';
import { fitOffroad, offroadReport, type OffroadFit } from './planner-offroad.ts';
import { barriersTab, bordersTab, btn, choose, heightTab, hint, liftShown, linesTab, num, offroadTab, readOffroad, sect, surfaceTab, TABS } from './planner-panel.ts';
import type { Shown, Tab } from './planner-panel.ts';
import type { DraftMarks } from './planner-view.ts';
import { marksSvg, roadEdges } from './planner-sides.ts';
import type { Marks, SideMarks } from './planner-sides.ts';
import { DIGITAL_BADGE, isDigitalSpecial, specialShelfType } from './special-pieces.ts';
import { END_STOP, packSpecialTrack, shelfSpecialsFor } from './pack-specials.ts';
import { TURNOUT_MODE_HINTS, TURNOUT_MODES, turnoutModeName } from './geometry/turnout-layout.ts';
import { openStore, cleanName } from './project.ts';
import { esc, icon } from './ui.ts';
import { createPlanView } from './planner-view.ts';
import { plateDrawing } from './plate-drawing.ts';
import { fitPlate } from './geometry/plate.ts';
import { bridgeKind, bridgePanel, bridgeStates, bridgeSteps, bridgeTyped, chainOf, liftChain, newBridgePanel, readBridge, tidyBridges, underTruss, type BridgeState, type Chain } from './planner-bridge.ts';
import { STONE_BRIDGE, TRUSS_DEFAULTS } from './geometry/truss-bridge.ts';
import {
  newLayout,
  endsOf,
  connectedRun,
  snapRun,
  placeSource,
  removeSection,
  reverseSection,
  setElevation,
  canRamp,
  surfaces,
  xyOf,
  crossings,
  drivenTop,
  supportRequests,
  supportStyleOf,
  applyBarriers,
  layoutPart,
  barrierOf,
  plainBarrier,
  isTurnout,
  turnoutChoice,
  applyTurnoutChoice,
  turnoutSideFor,
  returnCurveFor,
  addReturnCurve,
  gapAhead,
  pitLadder,
  ladderSpacing,
  pegSizeOf,
  totalLength,
  tally,
  sourcePartMap,
  validateLayout,
  blockedJoints,
  frameFor,
} from './planner-model.ts';
import { slotTitle } from './slot-position.ts';
import { zipSync, strToU8 } from 'fflate';
import { clipAttribution } from './geometry/clip-types.ts';
import { fitScrewClip, releaseScrewClip } from './clip-instructions.ts';
import { assemblyNotes, wiringDiagram } from './special-print.ts';
import './planner.css';
import './buildings.css'; // the pictures of the textures
import { helpPill } from './help-pill.ts';
import {
  printGroups,
  stlVolume,
  laneLengths,
  shoppingList,
  kitPieceNames,
  screwHardware,
} from './planner-kit.ts';
import { loadSettings, MATERIALS } from './settings.ts';
import { cacheKey, readPiece, storePiece } from './planner-cache.ts';
import { CAR_HEADROOM, MAX_BUILDINGS, SNAP, baseParts, carRoom, carsThrough, bayEnd, bayPose, bayRoom, joinOptions, joinWalkway, layoutBuilding, headroomOver, nearestRow, overGantry, overPose, overlap, pitGarage, placeParts, planShapes, shapeOf, sizeText, snapPose, straightAcross } from './planner-buildings.ts';
import { buildingLayout, BUILDING_LIMITS, validateBuilding } from './geometry/building.ts';
import { rowNotes } from './terrace-page.ts';
import { kitNotes } from './building-kit.ts';
import {
  applyBorderChange,
  BORDER_LAYOUT_KEYS,
  borderSidesFor,
  bordersOf,
  checkBorderWish,
  planBorders,
  pieceSideOf,
  roadSideOf,
  swapBorders,
  travelOf,
} from './planner-borders.ts';
import type { BorderMark, BorderWish, RoadSide } from './planner-borders.ts';
import { INFILL } from './geometry/bend-infill.ts';
import { infillStart, isInfillField, withInfill, type InfillSettings, type InfillTarget } from './planner-infill.ts';
import { fillingText, infillList, infillPanel, keptScale } from './planner-infill-panel.ts';
import type { TrackBend } from './planner-bends.ts';
import type { ThroughPassage } from './planner-buildings.ts';
import type { Barrier, Crossing, Defs, End, Layout, LayoutNode, LayoutSource, Network, PieceDef, PieceSection, Row, SourceMesh } from './planner-model.ts';
import { canBend, fitBend } from './planner-bends.ts';
import { type GroundTab, areaText, fenceFiles, fenceLines, fenceTint, keepSettings, groundList, groundMap, groundNotes, groundPanel, groundSite, groundTint, isGroundField, liftOf, newGround, usualGround, withField, type GroundLoop, type GroundPlan } from './planner-ground.ts';
import { withLook } from './ground-looks.ts';
import { holeAt, isPropField, newProp, onGround, peggedOf, poseAt, propRow, propTool, propUnder, withPropTool } from './planner-props.ts';
import { MISSES } from './geometry/ground-stands.ts';
import { type RockTab, isRockField, movedRock, newRock, otherPattern, rockList, rockMap, rockNotes, rockPanel, rockTint, smaller, withLevel, withRockField, withRockLook } from './planner-rocks.ts';
import './ground-pictures.ts';
import { MAX_ROCKS, checkRock, type Rock, type RockPlan } from './geometry/rocks.ts';
import { MAX_GROUNDS, checkGround, hasCorners, type Ground } from './geometry/ground.ts';
import { heatMap, hillTool, isHillField, radiusOf, reliefOf, touch, withTool, type HeatMap, type HillTool } from './planner-hills.ts';
import { isLevel } from './geometry/ground-hills.ts';
import { saveRelief, type Relief } from './geometry/relief.ts';
import { listenTextures, syncTextures } from './texture-picker.ts';
import { skippedText, type CircuitPieces } from './circuit-file.ts';
import type { Ring } from './types.ts';
import type { AnyBuilding, BuildingPose, LayoutBuilding } from './planner-buildings.ts';
import type { SavedBuilding, TrackPack } from './library-database.ts';
import type { LibraryTrack } from './library-profile.ts';
import type { Project } from './project.ts';
import type { TrackParams } from './track.ts';
import type { ViewPart } from './viewport.ts';
import type { KitPrint } from './planner-kit.ts';
import { GANTRY_DEFAULTS, type Gantry } from './geometry/gantry.ts';
import type { KitBuilding } from './building-kit.ts';
import type { SpecialPiece } from './special-pieces.ts';
import type { Walkway } from './geometry/walkway.ts';
import type { Vec2 } from './types.ts';

/** What the Planner reads of a building, whatever its kind: each kind has some of these. */
interface BuildingFacts {
  kind?: string;
  type?: string;
  width: number;
  depth: number;
  baseHeight: number;
  doorWidth: number;
  clearance: number;
  upper: unknown[];
  towers?: unknown;
}
/** A building of any kind, as the Planner reads it. */
type FactBuilding = AnyBuilding & BuildingFacts;
/** What an edit says when it leaves two ends touching with their slots out of line. */
type Fresh = ReturnType<typeof blockedJoints>[number] | undefined;
/** A part of a piece recipe with its outline on the print bed. */
type PlatePart = SourceMesh & { footprintXY: Vec2[] };

/** What the Planner needs of the page: its element, the geometry worker, downloads and the open project. */
interface PlannerOptions {
  host: HTMLElement;
  // any: a message back from the geometry worker
  call: (method: string, payload?: unknown, options?: { background?: boolean }) => Promise<any>;
  download: (name: string, data: string | Uint8Array, type: string) => void;
  current: () => Project;
  promote?: () => void;
  /** Opens a piece, a pack or a building where it is made, with a way back to the layout. */
  onEdit?: (job: PlannerEdit) => Promise<void>;
  /** The print plate, and how many parts of the layout are too big for it. */
  onPlate?: (plate: Plate, over: number) => void;
}
/** Something of the layout to change on another page. done puts it back in the layout. */
export type PlannerEdit =
  | { kind: 'pack' | 'rules'; collectionId: string }
  | { kind: 'piece'; collectionId: string; pieceId: string }
  | { kind: 'copy'; name: string; track: LibraryTrack; layout: string; done: (name: string, track: LibraryTrack) => Promise<void> }
  | { kind: 'buildings' }
  | { kind: 'building'; name: string; building: AnyBuilding; layout: string; done: (building: AnyBuilding) => Promise<void> };
/** Where a layout's piece came from in a pack, so it can follow the pack. */
interface PieceRef {
  collectionId: string;
  revision: number;
  pieceId?: string;
  special?: string;
}
/** A piece recipe as the Planner keeps it: linked to its pack, and the print bed it was checked against. */
interface PlannerSource extends LayoutSource {
  ref?: PieceRef;
  /** The piece it was copied from, once it was changed for this layout only: it no longer follows the pack. */
  from?: PieceRef;
  /** What was set in the layout, so it stays when the pack changes. A layout from before this was kept has none: all of it stays. */
  own?: Own[];
  bed?: string;
  /** Set once the layout gave this recipe its borders. */
  borders?: BorderMark;
}
/** What a layout can set for a section besides its borders. */
type Own = NonNullable<ReturnType<typeof layoutPart>>;
/** A print plate. */
interface Plate {
  width: number;
  depth: number;
  margin: number;
}
/** A layout as the Planner keeps it: its Library entry and, in a file, its print plate. */
interface PlannerLayout extends Layout {
  sources: Record<string, PlannerSource>;
  libraryId?: string;
  plate?: Plate;
}
/** A piece recipe as the worker builds it. */
type BuiltPiece = PieceDef & { warning?: string };
/** What is chosen: a section, the end to build from, or a building. */
interface Choice {
  selected?: string;
  /** The section is open in the right panel. Without it, the panel is about the whole layout. */
  picked?: boolean;
  end?: string | null;
  building?: string;
  ground?: string;
  /** A rock, and the level of it that is changed. */
  rock?: string;
  level?: number;
}
/** A piece to place: from a pack, a special made from its rules, or the open piece. */
interface Card {
  name: string;
  track: LibraryTrack;
  id?: string;
  index?: number;
  collection?: TrackPack;
  special?: string;
  chip?: boolean;
}
/** A bridge support the worker made. */
interface SupportBlock extends ViewPart {
  name: string;
  stl: Uint8Array;
  /** Where it stands on the plan. */
  footprint: Ring[];
}
/** A piece to build in the background, and what to do with it. */
interface WarmJob {
  track: LibraryTrack;
  autoFit: boolean;
  mirror?: boolean;
  then?: ((def: BuiltPiece) => void) | null;
}
/** A layout as it was, for Undo and Redo. */
interface Step {
  data: PlannerLayout;
  choice: Choice;
}
/** A pit bay: its end stop, where it ends, and its road. */
type Bay = NonNullable<ReturnType<typeof bayEnd>> & { n: LayoutNode; road: number; lifted: boolean };

const fmt = (n: number) => Number(n.toFixed(1)).toLocaleString();
// The window that asks for the print bed before a layout is cut. It is made
// when it opens and removed when it closes.
const SEGMENT_DIALOG =
    '<dialog class="pl-segment" aria-labelledby="pl-segment-title"><header><h2 id="pl-segment-title">Cut to fit your plate</h2></header>' +
    '<p>Is this your print bed? Every piece that does not fit is cut into the fewest equal segments that do.</p>' +
    '<div class="pl-segment-fields"><label>Width · mm<input type="number" min="10" max="5000" step="any" data-pl-field="bedWidth"></label>' +
    '<label>Depth · mm<input type="number" min="10" max="5000" step="any" data-pl-field="bedDepth"></label>' +
    '<label>Margin · mm<input type="number" min="0" step="any" data-pl-field="bedMargin"></label></div>' +
    '<p class="pl-segment-note" role="status"></p>' +
    '<div class="pl-segment-actions">' +
    btn('segment-cancel', 'Cancel', '', 'secondary') +
    btn('segment-confirm', 'Cut the layout', 'split', 'primary') +
    '</div></dialog>';

// The window that asks what to export: the print kit, or the whole track as one part.
const EXPORT_DIALOG =
    '<dialog class="pl-segment pl-export" aria-labelledby="pl-export-title"><header><h2 id="pl-export-title">Export the layout</h2></header>' +
    '<div class="pl-export-choice"><h3>Print kit</h3><p>Every part cut to fit your plate, with quantities, notes, buildings and ground.</p>' +
    btn('export-kit', 'Export print kit', 'export', 'primary') +
    '</div><div class="pl-export-choice"><h3>Whole track in one piece</h3><p>Road and borders as one STL, without joints or seams. For a large printer, or to work on in another program. Barriers, supports, loose off-road parts, buildings and ground are not in it: the print kit has them.</p>' +
    '<p class="pl-segment-note" role="status"></p>' +
    '<label class="check"><input type="checkbox" data-pl-field="wholeSolid"><span>Solid underneath</span></label>' +
    btn('export-whole', 'Export one STL', 'export', 'secondary') +
    '</div><div class="pl-segment-actions">' +
    btn('export-cancel', 'Cancel', '', 'secondary') +
    '</div></dialog>';

// The window that asks how a row of pit bays is laid out.
const LADDER_DIALOG =
    '<dialog class="pl-segment pl-ladder" aria-labelledby="pl-ladder-title"><header><h2 id="pl-ladder-title">Pit ladder</h2></header>' +
    '<p>A row of pit bays from the chosen build end: a turnout for each bay, its bay on the branch with an end stop, and building carries on along the main road.</p>' +
    '<div class="pl-segment-fields"><label>Bays<input type="number" min="1" max="12" step="1" data-pl-field="ladderBays"></label>' +
    '<label>Spacing · mm<input type="number" min="1" max="20000" step="any" data-pl-field="ladderSpacing"></label>' +
    '<label>Bay length · mm<input type="number" min="0" max="20000" step="any" data-pl-field="ladderBay"></label></div>' +
    '<label class="pl-ladder-parallel"><input type="checkbox" data-pl-field="ladderParallel"> Bring the bays back parallel to the main road</label>' +
    '<label class="pl-ladder-garage">Garage over each bay<select data-pl-field="ladderGarage"></select></label>' +
    '<p class="pl-segment-note" role="status"></p>' +
    '<div class="pl-segment-actions">' +
    btn('ladder-cancel', 'Cancel', '', 'secondary') +
    btn('ladder-confirm', 'Build ladder', 'plus', 'primary') +
    '</div></dialog>';

const checkedSelect = (val: unknown, current: unknown) => (val === current ? ' selected' : '');
// ' · slot 35-145 from left' for a piece with an off-centre slot ('slots
// 35/135 from left' for several lanes), nothing otherwise, and nothing after
// a name that already says it.
const slotNote = (p: TrackParams, name = '') => {
  const note = slotTitle(p);
  return note && !name.includes(note) ? ' · ' + note : '';
};
const jointKey = (j: { a: End; b: End }) => [j.a.key, j.b.key].sort().join('|');

const snapshot = (layout: PlannerLayout): PlannerLayout => {
  const live = new Set(layout.nodes.map((n) => n.source));
  return {
    ...layout,
    sources: Object.fromEntries(
      Object.entries(layout.sources).filter(([key]) => live.has(key)),
    ),
  };
};
const unopenedKey = 'planner-layout-unopened';
// Reads (value undefined), writes, or deletes (value null) a saved layout.
async function storage(value?: unknown, key = 'planner-layout') {
  const db = await openStore();
  try {
    // any: a saved layout read back from the device, checked by validateLayout()
    return await new Promise<any>((resolve, reject) => {
      const reading = value === undefined;
      const tx = db.transaction('workbench', reading ? 'readonly' : 'readwrite');
      const store = tx.objectStore('workbench'),
        req = reading
          ? store.get(key)
          : value === null
            ? store.delete(key)
            : store.put(value, key);
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () =>
        reject(tx.error || Error('Could not access the saved layout.'));
    });
  } finally {
    db.close();
  }
}
// Which settings of the right panel belong to which section button.
const TAB_FIELDS: Partial<Record<Tab, RegExp>> = {
  section: /^turnoutMode$/,
  height: /^(a|b|supports|style|pegAcross|pegAlong|br[A-Z].*)$/,
  borders: /^border/,
  barriers: /^(left|right)[A-Z]/,
  lines: /^(line|kerb)[A-Z]/,
  surface: /^tex/,
  offroad: /^off[A-Z]/,
  over: /^over/,
};
const APPLY_KEYS: Record<Tab, string> = { section: 'turnout-mode', height: 'elevate', borders: 'borders', barriers: 'barriers', lines: 'markings', surface: 'texture', offroad: 'offroad', over: 'over-one' };
const fixed = (n: number) => Number(n.toFixed(2));
const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const turned = (side: RoadSide): RoadSide => (side === 'left' ? 'right' : 'left');
/** None, left, right or both, as the two sides of the road that have something. */
const bothSides = (value: string): RoadSide[] => (value === 'both' ? ['left', 'right'] : value === 'left' || value === 'right' ? [value] : []);
const asChoice = (sides: readonly string[], none = 'none') => (sides.length > 1 ? 'both' : sides[0] ?? none);
export function createPlanner({ host, call, download, current, promote, onEdit, onPlate }: PlannerOptions) {
  host.innerHTML =
    '<aside class="pl-catalog" aria-label="Pieces and buildings to place"><div class="pl-pack"></div>' +
    '<div class="pl-shelf"><div class="pick pick-words" role="group" aria-label="What to place">' +
    btn('shelf-track', '<span>Track</span>') +
    btn('shelf-homes', '<span>Buildings</span>') +
    btn('shelf-ground', '<span>Ground</span>') +
    '</div></div>' +
    '<div class="pack-pieces pl-cards"></div><div class="pack-pieces pl-homes" hidden></div><div class="pack-pieces pl-grounds" hidden></div>' +
    '<div class="pack-foot pl-foot">' + btn('edit-pack', 'Edit this pack', 'pencil', 'secondary') + btn('make-building', 'Make a building', 'plus', 'secondary') + '</div>' +
    '</aside>' +
    '<section class="pl-centre"><header><label class="pl-title" title="Rename the layout"><input data-pl-field="name" aria-label="Layout name" maxlength="200">' + icon('pencil') + '</label>' +
    '<span class="pl-pill" data-pl-pill></span><div class="pl-tools">' +
    '<button type="button" data-pl="undo" class="pl-icon" title="Undo" aria-label="Undo">' + icon('undo') + '</button>' +
    '<button type="button" data-pl="redo" class="pl-icon" title="Redo" aria-label="Redo">' + icon('redo') + '</button>' +
    btn('new', 'New layout', 'plus', 'secondary') +
    btn('library-save', 'Save to Library', 'library', 'secondary') +
    helpPill('planner') +
    '</div></header>' +
    '<nav class="pl-sections" aria-label="What to change">' +
    TABS.map(([id, label, symbol]) => btn('tab-' + id, '<span>' + label + '</span>', symbol)).join('') +
    '</nav>' +
    '<div class="pl-stage"><svg class="planner-map" role="img" aria-label="Track layout and open ends"></svg><div class="planner-solid" hidden></div>' +
    '<div class="pl-view pick pick-words" role="group" aria-label="View">' + btn('plan', '<span>Plan</span>') + btn('solid', '<span>3D</span>') + '</div>' +
    '<div class="pl-empty"><b>Place your first track piece</b><span>Choose a piece on the left. The next one clicks onto its end.</span></div>' +
    '<div class="pl-message" role="status" hidden></div>' +
    '<div class="pl-build"><label>Building from <select data-pl-field="end" aria-label="Build from open end"></select></label>' +
    btn('other-end', 'Other end', '', 'secondary') +
    btn('fill-gap', 'Fit a straight', '', 'secondary') +
    btn('ladder', 'Pit ladder', '', 'secondary') +
    '</div>' +
    '<button type="button" data-pl="fit" class="pl-icon pl-fit" title="Fit view" aria-label="Fit view">' + icon('fit') + '</button>' +
    '</div><div class="pl-stats"></div></section>' +
    '<aside class="pl-inspector" aria-label="Settings"><div class="friendly pl-overview"><div class="pl-scope"><div class="pl-who"><h2>Whole layout</h2></div><p class="scope-state">Click a section or a building to change it.</p></div><div class="property-scroll">' +
    '<div class="pl-ready"></div><div class="pl-crossings"></div><div class="pl-join"></div>' +
    sect('What you need to print', '<div class="pl-tally"></div>', { cls: 'pl-inventory', note: '<span data-pl-sum="tally"></span>' }) +
    '<div class="pl-every">' +
    sect('Change every section', '<div class="pl-acts">' + btn('every-borders', 'Borders all the way round', 'move', 'secondary') + btn('every-lines', 'Lines and kerbs', 'markings', 'secondary') + btn('every-barriers', 'Barriers', 'trackside', 'secondary') + '</div>') +
    '</div>' +
    sect(
      'Print plate',
      '<div class="pl-plate-art"></div>' + num('width', 'Width', '', 'mm', { min: 10, max: 5000 }) + num('depth', 'Depth', '', 'mm', { min: 10, max: 5000 }) + num('margin', 'Margin', '', 'mm', { min: 0 }) +
        hint('Pieces are placed whole. Cut them to fit this plate when the layout is ready.'),
      { cls: 'pl-bed', open: false, note: '<span data-pl-sum="plate"></span>' },
    ) +
    '</div></div><form class="friendly pl-selection" novalidate hidden></form></aside>';
  let layout: PlannerLayout = newLayout(),
    defs: Defs = new Map(),
    cache = new Map<string, BuiltPiece>(),
    mirrors = new WeakMap<BuiltPiece, Map<string, SourceMesh>>(),
    inflight = new Map<string, Promise<BuiltPiece>>(),
    pairMemo = new Map<string, Crossing | null>(),
    packs: TrackPack[] = [],
    pack: string | undefined = '',
    hand = 'right',
    turnoutAs = 'split',
    viewMode = 'plan',
    choice: Choice = {},
    cards: Card[] = [],
    // Buildings saved in the Library, to place; and the parts of each building
    // in the layout for the 3D view, by its settings, made once.
    savedHomes: SavedBuilding[] = [],
    // any: a building's parts from the geometry worker
    homeParts = new Map<string, any[]>(),
    placedHomes = new Map<string, { key: string; parts: unknown; placed: ViewPart[] }>();
  let rows: Row[] = [],
    hits: Crossing[] = [],
    net: Network = { ends: [], open: [], joints: new Map() },
    misfits: ReturnType<typeof blockedJoints> = [],
    blocks: SupportBlock[] = [],
    spans: BridgeState[] = [],
    undo: Step[] = [],
    redo: Step[] = [],
    shelf: 'track' | 'homes' | 'ground' = 'track',
    // The ground: the loops the track closes, how each ground lies on the plan,
    // and its pieces for the 3D view, first plain and then with their texture.
    loops: GroundLoop[] = [],
    // The bends a building can fill, and the building being fitted in one.
    bends: TrackBend[] = [],
    filling: { name: string; target: InfillTarget; settings: InfillSettings; choice: string; now: { error?: string; size?: string } | null; turn: number } | null = null,
    plans = new Map<string, GroundPlan>(),
    // The rocks as they were made last: on the plan, and for the 3D view.
    rockMade = new Map<string, { plan: RockPlan; parts: ViewPart[] }>(),
    // The group of settings that is shown of a ground, and of a rock.
    groundTab: GroundTab = 'look',
    rockTab: RockTab = 'face',
    groundParts = new Map<string, { key: string; parts: ViewPart[]; dressed: boolean }>(),
    // Hills: what the brush does, and the map of heights of each ground.
    hill = hillTool(),
    // Props: what a click on a ground puts down.
    prop = propTool(),
    heats = new Map<string, { of: unknown[]; map: HeatMap | null }>(),
    // The right panel: which settings it shows, for which sections, and what
    // was changed there but not applied yet, by field.
    tab: Tab = 'section',
    scope: 'one' | 'alike' | 'all' = 'one',
    editHow: 'pack' | 'here' = 'pack',
    applied = '',
    busy = false,
    loaded = false,
    serial = 0;
  let saveChain = Promise.resolve(),
    plate: Plate = { width: 200, depth: 200, margin: 0 },
    plateSet = false;
  const draft = new Map<string, string | boolean>();
  const folds = new Map<string, boolean>();
  const plateFits = new WeakMap<PlatePart, { plate: Plate; fits: boolean }>();
  function fitsCurrentPlate(part: PlatePart) {
    const previous = plateFits.get(part);
    if (previous?.plate === plate) return previous.fits;
    const { fits } = fitPlate(
      part.footprintXY,
      plate.width,
      plate.depth,
      plate.margin,
    );
    plateFits.set(part, { plate, fits });
    return fits;
  }
  // Everything looked up is in the Planner's markup, or in a panel or dialog shown with it.
  const $ = <E extends HTMLElement = HTMLElement>(s: string) => host.querySelector<E>(s)!,
    field = (k: string) => $<HTMLInputElement>('[data-pl-field="' + k + '"]');
  const view = createPlanView(
    $('.pl-stage'),
    (id, end, extend) => {
      if (busy) return;
      if (!id) deselect();
      else if (end) buildFrom(end);
      else select(id, undefined, extend);
    },
    (id, delta) => {
      if (busy) return render();
      if (rockOf(id)) return void changeRock(id, (r) => movedRock(r, delta));
      run(() => moveBuilding(id, delta));
    },
    (points) => {
      const stone = rockNow();
      if (stone && !busy) return void changeRock(stone.id, (r) => checkRock({ ...r, levels: r.levels.map((l, i) => (i === levelNow() ? { ...l, points: points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]) } : l)) }));
      const id = choice.ground;
      if (busy || !id) return render();
      changeGround(id, (g) => checkGround({ ...g, points }));
    },
  );
  const groundOf = (id: string | undefined, data: PlannerLayout = layout) => (id ? data.grounds?.find((g) => g.id === id) : undefined);
  const rockOf = (id: string | undefined, data: PlannerLayout = layout) => (id ? data.rocks?.find((r) => r.id === id) : undefined);
  /** The rock in the right panel, and the level of it that is changed. */
  const rockNow = () => (homeOf(choice.building) || groundOf(choice.ground) ? undefined : rockOf(choice.rock));
  const levelNow = () => Math.min(choice.level ?? 0, (rockNow()?.levels.length ?? 1) - 1);
  const rockPlans = () => new Map([...rockMade].map(([id, m]) => [id, m.plan]));
  const homeOf = (id: string | undefined) => (layout.buildings ?? []).find((b) => b.id === id);
  const recipe = (n: LayoutNode) => defs.get(n.source)!;
  const selected = () => layout.nodes.find((n) => n.id === choice.selected);
  const picked = () => (choice.picked && !homeOf(choice.building) && !groundOf(choice.ground) && !rockOf(choice.rock) ? selected() : undefined);
  const message = (s: string, bad = false) => {
    const el = $('.pl-message');
    el.textContent = s;
    el.hidden = !s;
    el.classList.toggle('error', bad);
  };
  const activeBtn = (key: string, state: boolean) =>
    $('[data-pl="' + key + '"]').setAttribute('aria-pressed', String(state));
  // Sections picked with Ctrl-click, besides the selected one.
  let marked = new Set<string>();
  /** The sections a change goes to: the picked ones, every one like them, or all of them. */
  const chosenIds = (reach = scope) => {
    const first = picked();
    if (!first) return new Set<string>();
    if (reach === 'all') return new Set(layout.nodes.map((n) => n.id));
    const own = new Set([first.id, ...layout.nodes.filter((n) => marked.has(n.id)).map((n) => n.id)]);
    if (reach === 'one') return own;
    const names = new Set(layout.nodes.filter((n) => own.has(n.id)).map((n) => layout.sources[n.source].name));
    return new Set(layout.nodes.filter((n) => names.has(layout.sources[n.source].name)).map((n) => n.id));
  };
  const forget = () => {
    draft.clear();
    applied = '';
  };
  function select(id: string, end?: string, extend = false) {
    // A building is chosen on its own; the build end stays where it was.
    if (homeOf(id)) {
      marked = new Set();
      forget();
      choice = { ...choice, building: id, ground: undefined, rock: undefined };
      render();
      return;
    }
    if (groundOf(id)) {
      marked = new Set();
      forget();
      choice = { ...choice, building: undefined, ground: id, rock: undefined };
      render();
      return;
    }
    const stone = rockOf(id);
    if (stone) {
      marked = new Set();
      forget();
      choice = { ...choice, building: undefined, ground: undefined, rock: id, level: choice.rock === id ? choice.level : stone.levels.length - 1 };
      render();
      return;
    }
    if (extend && picked() && id !== choice.selected) {
      if (marked.has(id)) marked.delete(id);
      else marked.add(id);
    } else {
      marked = new Set();
      choice = { selected: id, picked: true, end: end ?? choice.end };
    }
    scope = 'one';
    forget();
    render();
  }
  function deselect() {
    if (!choice.picked && !choice.building && !choice.ground && !choice.rock) return;
    marked = new Set();
    scope = 'one';
    forget();
    choice = { selected: choice.selected, end: choice.end };
    render();
  }
  function buildFrom(key: string) {
    if (!net.open.some((e) => e.key === key)) return;
    choice = { ...choice, end: key };
    render();
  }
  const usablePlate = (p: Plate) =>
    Object.values(p).every(Number.isFinite) &&
    Math.min(p.width, p.depth) >= 10 &&
    Math.max(p.width, p.depth) <= 5000 &&
    p.margin >= 0 &&
    2 * p.margin < Math.min(p.width, p.depth);
  // How many printable parts of the layout are too large for the plate.
  const partsOverPlate = (quantities = tally(layout, defs)) =>
    quantities.reduce(
      (sum, g) =>
        sum +
        (fitsCurrentPlate(sourcePartMap(defs.get(g.source)!).get(g.id) as PlatePart) ? 0 : g.count),
      0,
    );
  // A piece recipe remembers the print bed it was checked against. A recipe
  // placed, changed or rebuilt since then, or another bed, needs the check again.
  const bedKey = () => [plate.width, plate.depth, plate.margin].join(' x ');
  const usedSources = (data: PlannerLayout = layout) => [...new Set(data.nodes.map((n) => n.source))];
  const uncheckedSources = () =>
    usedSources().filter((key) => layout.sources[key].bed !== bedKey());
  const markChecked = (data: PlannerLayout) => {
    for (const key of usedSources(data)) data.sources[key].bed = bedKey();
  };
  // Cut every piece that does not fit the plate. Nothing is cut when a piece
  // is placed: this runs when the user asks for it and has checked the plate.
  async function segmentLayout() {
    message('Cutting the pieces to fit the print plate…');
    const models = new Map(defs),
      additions: Record<string, PlannerSource> = {},
      swaps = new Map<string, string>(),
      warnings: string[] = [];
    for (const [key, entry] of Object.entries(layout.sources)) {
      if (!layout.nodes.some((n) => n.source === key)) continue;
      const def = await build(entry.track, true);
      if (def.warning) warnings.push(entry.name + ': ' + def.warning);
      // Only a piece that comes out in more parts was cut.
      const before = defs.get(key)!;
      if (
        JSON.stringify(def.track) === JSON.stringify(entry.track) ||
        (def.sections.length === before.sections.length &&
          def.meshes.length === before.meshes.length)
      )
        continue;
      const same = Object.entries({ ...layout.sources, ...additions }).find(
        ([, s]) =>
          s.name === entry.name &&
          JSON.stringify(s.track) === JSON.stringify(def.track),
      );
      const next = same?.[0] ?? 's' + ++serial;
      models.set(next, { ...def, name: entry.name });
      additions[next] = { ...entry, track: def.track };
      swaps.set(key, next);
    }
    const bed = plate.width + ' × ' + plate.depth + ' mm';
    if (!swaps.size) {
      // Nothing to cut, but the bed is confirmed for these pieces.
      if (uncheckedSources().length) await edit((next) => markChecked(next));
      const over = partsOverPlate();
      message(
        over
          ? [over + (over === 1 ? ' part does' : ' parts do') + ' not fit a ' + bed + ' plate and cannot be cut further.', ...warnings].join(' ')
          : 'Every part already fits a ' + bed + ' plate. Nothing was cut. The layout is ready to export.',
        Boolean(over),
      );
      return;
    }
    let cut = 0,
      left = 0;
    await edit((next) => {
      Object.assign(next.sources, additions);
      const samePose = (a: LayoutNode['pose'], b: LayoutNode['pose']) => a.x === b.x && a.y === b.y && a.a === b.a && a.flip === b.flip;
      const out: LayoutNode[] = [],
        done = new Set<LayoutNode>();
      let selected = choice.selected;
      for (const n of next.nodes) {
        if (done.has(n)) continue;
        const to = swaps.get(n.source);
        if (!to) {
          out.push(n);
          continue;
        }
        // The sections of one placed piece share its pose.
        const group = next.nodes.filter((m) => m.source === n.source && samePose(m.pose, n.pose));
        group.forEach((m) => done.add(m));
        const whole =
          group.length === defs.get(n.source)!.sections.length &&
          new Set(group.map((m) => m.index)).size === group.length;
        const level = group.every((m) => m.h[0] === n.h[0] && m.h[1] === n.h[0]);
        // A piece on a ramp, or with a section removed, keeps its own cuts.
        if (!whole || !level) {
          out.push(...group);
          left++;
          continue;
        }
        const made = models.get(to)!.sections.map((_, index) => ({
          id: crypto.randomUUID(),
          source: to,
          index,
          pose: { ...n.pose },
          h: [...n.h],
          supports: index === 0 ? Math.max(...group.map((m) => m.supports)) : 0,
          ...(n.supportStyle && { supportStyle: n.supportStyle }),
          ...(n.peg && { peg: [...n.peg] }),
        }));
        if (group.some((m) => m.id === selected)) selected = made.at(-1)!.id;
        out.push(...made);
        cut++;
      }
      next.nodes = out;
      markChecked(next);
      return { selected };
    }, models);
    const over = partsOverPlate();
    message(
      [
        cut + (cut === 1 ? ' piece was' : ' pieces were') + ' cut to fit a ' + bed + ' plate.',
        left ? left + (left === 1 ? ' piece on a ramp or with a section removed was' : ' pieces on a ramp or with a section removed were') + ' left as placed.' : '',
        over ? over + (over === 1 ? ' part still does' : ' parts still do') + ' not fit.' : 'The layout is ready to export.',
        ...warnings,
      ].filter(Boolean).join(' '),
      Boolean(over),
    );
  }
  // Barriers and markings belong to a piece recipe. A section that gets its
  // own moves to a copy of its recipe with that setting; unused copies are
  // dropped when the layout is saved.
  // A piece knows an outside and an inside. The panel says left and right,
  // seen along the track from the chosen section.
  interface Lie {
    flip: boolean;
    way: number;
  }
  const lies = () => travelOf(net, layout.nodes, choice.selected);
  const lieOf = (n: LayoutNode, ways = lies()): Lie => ({ flip: n.pose.flip, way: ways.get(n.id) ?? 1 });
  const onRoad = (value: string, { flip, way }: Lie) =>
    asChoice(value === 'both' ? ['outer', 'inner'] : value === 'outer' || value === 'inner' ? [roadSideOf(value, flip, way)] : []);
  const onPiece = (value: string, { flip, way }: Lie) => asChoice(bothSides(value).map((side) => pieceSideOf(side, flip, way)));
  // A row that starts at end A of the chosen section starts at end B of one laid the other way round.
  const endsFor = (side: Barrier, { way }: Lie): Barrier =>
    way < 0 && (side.ends === 'start' || side.ends === 'finish') ? { ...side, ends: side.ends === 'start' ? 'finish' : 'start' } : side;
  type RoadBarriers = Record<RoadSide, Barrier>;
  const barriersAt = (params: TrackParams, lie: Lie): RoadBarriers => {
    const b = barrierOf({ track: { params } } as Pick<PieceDef, 'track'>);
    return { left: endsFor(b[pieceSideOf('left', lie.flip, lie.way)], lie), right: endsFor(b[pieceSideOf('right', lie.flip, lie.way)], lie) };
  };
  const linesAt = (params: TrackParams, lie: Lie) => {
    const m = markingsOf(params as Partial<TrackParams>) as Record<string, string>;
    return { lineRoad: onRoad(m.whiteLineRoad, lie), lineBorder: onRoad(m.whiteLineBorder, lie), kerbRoad: onRoad(m.roadKerbSide, lie), kerbBorder: m.kerbEdge };
  };
  const has = (k: string) => Boolean(host.querySelector('.pl-selection [data-pl-field="' + k + '"]'));
  const readBarrierFields = (side: RoadSide) =>
    plainBarrier({
      kind: field(side + 'Kind').value,
      ends: field(side + 'Ends').value,
      shape: field(side + 'Shape').value,
      rise: field(side + 'Rise').valueAsNumber,
      angle: field(side + 'Angle').valueAsNumber,
      fence: field(side + 'Fence').checked,
      fenceHeight: field(side + 'FenceHeight').valueAsNumber,
      startPost: field(side + 'StartPost').checked,
    });
  // A turnout takes no barriers, lines or kerbs: a selection that includes
  // one changes the other sections and leaves it as it is.
  const notTurnout = (entry: PlannerSource) => !isTurnout(entry.track.params);
  const chosenThat = (takes: (entry: PlannerSource) => boolean) => {
    const ids = chosenIds();
    return layout.nodes.filter((n) => ids.has(n.id) && takes(layout.sources[n.source])).length;
  };
  const setBarriers = (wanted: RoadBarriers) => {
    const onPieceSides = (lie: Lie) => ({
      [pieceSideOf('left', lie.flip, lie.way)]: endsFor(wanted.left, lie),
      [pieceSideOf('right', lie.flip, lie.way)]: endsFor(wanted.right, lie),
    }) as { outer: Barrier; inner: Barrier };
    return changeSections(
      (params, lie) => applyBarriers(params, onPieceSides(lie)),
      (entry, lie) => {
        const now = barrierOf(entry as Pick<PieceDef, 'track'>),
          want = onPieceSides(lie);
        return JSON.stringify([now.outer, now.inner]) === JSON.stringify([want.outer, want.inner]);
      },
      notTurnout,
      'barriers',
    );
  };
  // The insert of the selected turnouts. The road is the same for every
  // insert, so nothing moves in the layout.
  const setTurnoutMode = (turnoutMode: string) =>
    changeSections(
      (params) => applyTurnoutChoice(params, { turnoutMode }),
      (entry) => turnoutChoice(entry.track.params).turnoutMode === turnoutMode,
      (entry) => isTurnout(entry.track.params),
    );
  // White lines and kerbstones for the selected sections.
  const setMarkings = (wanted: Record<'lineRoad' | 'lineBorder' | 'kerbRoad' | 'kerbBorder', string>) => {
    const own = (lie: Lie): Record<string, string> => ({
      whiteLineRoad: onPiece(wanted.lineRoad, lie),
      whiteLineBorder: onPiece(wanted.lineBorder, lie),
      roadKerbSide: onPiece(wanted.kerbRoad, lie),
      kerbEdge: wanted.kerbBorder,
    });
    return changeSections(
      (params, lie) => Object.assign(params, own(lie)),
      (entry, lie) => Object.entries(own(lie)).every(([key, value]) => markingsOf(entry.track.params as Partial<TrackParams>)[key] === value),
      notTurnout,
      'lines',
    );
  };
  // The road surface texture of the selected sections: plain straights and
  // corners take it, and special pieces in the selection keep a plain road.
  const setTexture = (wanted: Record<string, string | number>) =>
    changeSections(
      (params) => Object.assign(params, wanted),
      (entry) => Object.entries(wanted).every(([key, value]) => textureSettings(entry.track.params)[key as keyof ReturnType<typeof textureSettings>] === value),
      (entry) => takesRoadTexture(entry.track.params),
      'surface',
    );
  // The off-road surface of the selected sections. A section keeps the rest of
  // its own settings; a piece that cannot carry the surface stays as it is.
  // A way up seen along the track is a way down on a piece laid the other way.
  const offroadFor = (s: OffroadSettings, { way }: Lie): OffroadSettings =>
    way < 0 && s.offroadHillPart !== 'whole' ? { ...s, offroadHillPart: s.offroadHillPart === 'up' ? 'down' : 'up' } : s;
  // Gives what to tell about the pieces that did not get it as asked.
  const setOffroad = async (read: (now: OffroadSettings) => OffroadSettings) => {
    const shownAt = sample((entry) => carriesOffroad(entry.track.params, {}))!,
      wanted = read(offroadFor(offroadSettings(recipe(shownAt).track.params), lieOf(shownAt)));
    if (!chosenThat((entry) => carriesOffroad(entry.track.params, wanted)))
      throw Error('The road can only rise on a straight. Choose a straight on the map, or another surface.');
    // A way up is as steep as a way down, so what a piece takes does not depend on how it lies.
    const fits = new Map<PlannerSource, OffroadFit>(),
      fitOf = (entry: PlannerSource) => {
        if (!fits.has(entry)) fits.set(entry, fitOffroad(entry.track.params, read(offroadSettings(entry.track.params))));
        return fits.get(entry)!;
      },
      takes = (entry: PlannerSource) => Boolean(fitOf(entry).settings),
      own = (params: TrackParams, lie: Lie) => offroadFor(fitOffroad(params, read(offroadFor(offroadSettings(params), lie))).settings!, lie); // only where takes()
    const some = chosenThat(takes),
      report = offroadReport([...fits].map(([entry, fit]) => [entry.name, fit] as const));
    if (!some) throw Error(report);
    await changeSections(
      (params, lie) => Object.assign(params, own(params, lie)),
      (entry, lie) => JSON.stringify(own(entry.track.params, lie)) === JSON.stringify(offroadSettings(entry.track.params)),
      takes,
      'offroad',
    );
    return report;
  };
  // The borders of the panel: those of the selected section, or the ones
  // last applied when it has none.
  let lastBorders: BorderWish | null = null;
  const bordersAt = (n: LayoutNode) => {
    const way = travelOf(net, layout.nodes, choice.selected).get(n.id)!;
    return bordersOf(defs.get(n.source)!.track.params, n.pose.flip, way, layout.sources[n.source].borders);
  };
  // The borders of the chosen sections. A piece that cannot take them stays
  // as it was, and the message says why; the rest are worked out around it.
  async function setBorders(chosen: Set<string>, wish: BorderWish) {
    checkBorderWish(wish);
    if (wish.side !== 'none') lastBorders = wish;
    const keep = new Set<string>(),
      problems = new Map<string, string>();
    for (;;) {
      const { changes, ways } = planBorders({
        nodes: layout.nodes, defs, net, chosen, from: choice.selected, wish, keep,
        markOf: (n) => layout.sources[n.source].borders,
      });
      const models = new Map(defs),
        additions: Record<string, PlannerSource> = {},
        made = new Map<string, string>(),
        swaps = new Map<string, string>();
      let refused = false;
      for (const n of layout.nodes) {
        const change = changes.get(n.id);
        if (!change || keep.has(n.id)) continue;
        const entry = layout.sources[n.source],
          mark: BorderMark | undefined = chosen.has(n.id) ? { width: wish.width, middle: wish.middle, stop: wish.stop } : entry.borders;
        const recipe = JSON.stringify([n.source, mark, change, Object.keys(change)]);
        if (!made.has(recipe)) {
          const track = structuredClone(entry.track);
          applyBorderChange(track.params, change);
          let def: BuiltPiece;
          try {
            try {
              def = await build(track, false);
            } catch (err) {
              // Without the taper: some pieces have no room for one.
              if (!track.params.borderEnds || /cancelled|timed out|worker/i.test((err as Error).message)) throw err;
              delete track.params.borderEnds;
              def = await build(track, false);
            }
            if (def.sections.length !== defs.get(n.source)!.sections.length)
              throw Error('Borders alter how this piece is divided. Set them in Track Set instead.');
          } catch (err) {
            // Cancel stops all of it: it says nothing about this piece.
            if (/cancelled|timed out|worker/i.test((err as Error).message)) throw err;
            for (const m of layout.nodes)
              if (m.source === n.source && JSON.stringify(changes.get(m.id)) === JSON.stringify(change)) keep.add(m.id);
            if (chosen.has(n.id)) problems.set(entry.name, (err as Error).message);
            refused = true;
            continue;
          }
          const same = Object.entries({ ...layout.sources, ...additions }).find(
            ([, s]) => s.name === entry.name && JSON.stringify(s.borders) === JSON.stringify(mark) && JSON.stringify(s.track) === JSON.stringify(def.track),
          );
          const next = same?.[0] ?? 's' + ++serial;
          models.set(next, { ...def, name: entry.name });
          // Other parts than were checked against the print bed.
          if (!same) additions[next] = { ...entry, track: def.track, bed: undefined, borders: mark };
          made.set(recipe, next);
        }
        if (made.get(recipe) !== n.source) swaps.set(n.id, made.get(recipe)!);
      }
      if (refused) continue;
      const known = new Set(hits.filter((h) => !(h.clearance > 0)).map((h) => [h.a, h.b].sort().join()));
      if (swaps.size)
        await edit((next) => {
          Object.assign(next.sources, additions);
          for (const n of next.nodes) if (swaps.has(n.id)) n.source = swaps.get(n.id)!;
        }, models);
      const struck = hits.filter((h) => !(h.clearance > 0) && !known.has([h.a, h.b].sort().join())).length;
      const bare = wish.side === 'none' ? [] : layout.nodes.filter((n) => {
        if (!chosen.has(n.id) || keep.has(n.id)) return false;
        const p = defs.get(n.source)!.track.params;
        return p.borderSide === 'none' && borderSidesFor(p).length < 2 && ways.has(n.id);
      });
      message(
        [
          struck
            ? 'A border runs into other track in ' + (struck === 1 ? 'one place' : struck + ' places') + ': see Crossings. Make the borders narrower there, or take them off that side.'
            : '',
          ...[...problems].map(([name, why]) => name + ' kept its borders as they were: ' + why),
          bare.length
            ? bare.length + (bare.length === 1 ? ' section has' : ' sections have') + ' no room for a border on that side (a turnout, or the inside of an R0 Crossover).'
            : '',
        ].filter(Boolean).join(' '),
        Boolean(struck || problems.size),
      );
      return;
    }
  }
  // Give the selected sections a copy of their recipe with a change in it.
  async function changeSections(
    change: (params: TrackParams, lie: Lie) => void,
    unchanged: (entry: PlannerSource, lie: Lie) => boolean,
    applies: (entry: PlannerSource) => boolean = () => true,
    owns?: Own,
  ) {
    const ids = chosenIds(),
      ways = lies();
    const models = new Map(defs),
      additions: Record<string, PlannerSource> = {},
      swaps = new Map<string, string>(),
      seen = new Map<string, string | null>();
    for (const n of layout.nodes) {
      if (!ids.has(n.id)) continue;
      const entry = layout.sources[n.source],
        lie = lieOf(n, ways),
        group = n.source + '|' + (lie.flip !== lie.way < 0) + '|' + lie.way;
      if (!seen.has(group)) {
        seen.set(group, null);
        if (!applies(entry) || unchanged(entry, lie)) continue;
        const track = structuredClone(entry.track);
        change(track.params, lie);
        const def = await build(track, false);
        if (def.sections.length !== defs.get(n.source)!.sections.length)
          throw Error('This change alters how the piece is divided. Set it in Track Set instead.');
        const own = owns && entry.own && !entry.own.includes(owns) ? [...entry.own, owns] : entry.own;
        const same = Object.entries({ ...layout.sources, ...additions }).find(
          ([, s]) =>
            s.name === entry.name &&
            JSON.stringify([s.own, s.ref, s.from, s.borders]) === JSON.stringify([own, entry.ref, entry.from, entry.borders]) &&
            JSON.stringify(s.track) === JSON.stringify(def.track),
        );
        const next = same?.[0] ?? 's' + ++serial;
        models.set(next, { ...def, name: entry.name });
        // Other parts than were checked against the print bed.
        additions[next] = { ...entry, track: def.track, bed: undefined, ...(own && { own }) };
        seen.set(group, next);
      }
      const next = seen.get(group);
      if (next) swaps.set(n.id, next);
    }
    if (!swaps.size) return;
    await edit((next) => {
      Object.assign(next.sources, additions);
      for (const n of next.nodes) if (swaps.has(n.id)) n.source = swaps.get(n.id)!;
    }, models);
  }
  // A built piece comes from memory, then from this device's cache, then from
  // the geometry worker. A request for a piece that is already being built
  // (for instance while it is prepared in the background) waits for that build.
  let urgent = 0,
    idleWaiters: (() => void)[] = [];
  const urgentIdle = () =>
    urgent ? new Promise<void>((resolve) => idleWaiters.push(resolve)) : null;
  // In-memory pieces, least recently used first. Pieces the layout uses stay
  // in its definitions as well, so dropping one here only costs a device read.
  const MEMORY_PIECES = 80;
  function remember(key: string, value: BuiltPiece) {
    cache.delete(key);
    cache.set(key, value);
    while (cache.size > MEMORY_PIECES) cache.delete(cache.keys().next().value!);
  }
  async function build(
    track: LibraryTrack | PieceDef['track'],
    autoFit: boolean,
    { mirror = false, background = false } = {},
  ): Promise<BuiltPiece> {
    // The plate can change while this awaits; the piece belongs to this one.
    const bed = plate;
    const recipe = [track, bed, autoFit, mirror];
    const key = JSON.stringify(recipe);
    if (cache.has(key)) {
      const known = cache.get(key)!;
      remember(key, known);
      return known;
    }
    if (!background) urgent++;
    try {
      if (!inflight.has(key)) {
        const job = (async () => {
          const id = await cacheKey(recipe).catch(() => null);
          const stored = id && (await readPiece(id));
          if (stored) return stored as BuiltPiece;
          const result: BuiltPiece = await call(
            'plannerSource',
            { track, plate: bed, autoFit, ...(mirror && { mirrorPockets: true }) },
            { background },
          );
          if (id) storePiece(id, result);
          // A fitted piece is also the result of building its fitted recipe
          // as placed in a layout, so reopening that layout finds it too.
          if (autoFit && !mirror) {
            const placed = [result.track, bed, false, false];
            const alias = await cacheKey(placed).catch(() => null);
            if (alias && alias !== id) storePiece(alias, result);
          }
          return result;
        })();
        inflight.set(key, job);
        job
          .then(
            (result) => {
              remember(key, result);
              if (autoFit && !mirror)
                remember(JSON.stringify([result.track, bed, false, false]), result);
            },
            () => {},
          )
          .finally(() => inflight.delete(key));
      } else if (!background) {
        // Someone now waits for a piece the background started: show Cancel.
        promote?.();
      }
      return await inflight.get(key)!;
    } finally {
      if (!background && --urgent === 0) {
        idleWaiters.forEach((resolve) => resolve());
        idleWaiters = [];
      }
    }
  }
  // Preparing pieces in the background, one at a time so a click never waits
  // for more than the piece already being built. The layout's own variants go
  // first, then the open catalogue; left-hand variants of catalogue corners
  // only while the 3D view is open.
  let warmQueue: WarmJob[] = [],
    warming = false;
  function warmUp() {
    const jobs: WarmJob[] = [];
    for (const n of layout.nodes)
      if (n.pose.flip) {
        const def = defs.get(n.source);
        if (def) jobs.push({ track: def.track, autoFit: false, mirror: true });
      }
    for (const card of cards) {
      const track = card.collection
        ? trackWithProfile(card.track, card.collection.profile)
        : card.track;
      jobs.push({
        track,
        autoFit: false,
        then:
          viewMode === 'solid' && track.params.kind === 'curve'
            ? (def: BuiltPiece) =>
                warmQueue.push({
                  track: def.track,
                  autoFit: false,
                  mirror: true,
                })
            : null,
      });
    }
    const seen = new Set();
    warmQueue = jobs.filter((job) => {
      const key = JSON.stringify([job.track, job.autoFit, job.mirror]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    pump();
  }
  async function pump() {
    if (warming) return;
    warming = true;
    try {
      // Paused while the Planner is hidden, so Track Set and STL Edit keep the
      // worker to themselves; showing the Planner again resumes it.
      while (warmQueue.length && !host.hidden) {
        await urgentIdle();
        if (host.hidden) break;
        const job = warmQueue.shift()!;
        try {
          const def = await build(job.track, job.autoFit, {
            mirror: job.mirror,
            background: true,
          });
          job.then?.(def);
        } catch {
          // A piece that cannot be built shows its message when it is placed.
        }
      }
    } finally {
      warming = false;
    }
  }
  function persist() {
    const data = structuredClone({ ...snapshot(layout), plate });
    saveChain = saveChain
      .catch(() => {})
      .then(() => storage(data))
      .catch(() =>
        message(
          'Device storage is unavailable. Save a layout file to keep these changes.',
          true,
        ),
      );
  }
  async function rebuildLayout(data: PlannerLayout) {
    validateLayout(data);
    const rebuilt: Defs = new Map();
    for (const [key, entry] of Object.entries(data.sources)) {
      const existing = defs.get(key);
      const result =
        existing &&
        JSON.stringify(existing.track) === JSON.stringify(entry.track)
          ? existing
          : await build(entry.track, false);
      rebuilt.set(key, { ...result, name: entry.name });
    }
    for (const n of data.nodes)
      if (!rebuilt.get(n.source)?.sections[n.index])
        throw Error('The saved layout references a missing print section.');
    return rebuilt;
  }
  // The grounds as they were laid out last: a rock or a prop that moves leaves them alone.
  let ofGrounds: { key: string; plans: GroundPlan[] } = { key: '', plans: [] };
  // The supports as they were made last: a change elsewhere leaves a bridge as it is.
  let ofSupports: { key: string; blocks: SupportBlock[] } = { key: '', blocks: [] };
  let ofTrack: { key: string; loops?: GroundLoop[]; bends?: TrackBend[] } = { key: '' };
  async function calculate(next: PlannerLayout, models: Defs) {
    if (viewMode === 'solid') {
      await mirrorMeshes(next, models);
      await loadHomes(next);
    }
    const rows = surfaces(next, models),
      hits = crossings(rows, pairMemo),
      requests = supportRequests(rows),
      spans = bridgeStates(next, models, rows, plate),
      standing = spans.flatMap((b, i) => (b.run ? [{ id: 'bridge-' + (i + 1), run: b.run, settings: b.bridge.settings }] : []));
    const supportCall = { requests, bridges: standing, plate }, supportKey = JSON.stringify(supportCall);
    if (ofSupports.key !== supportKey) ofSupports = { key: supportKey, blocks: requests.length || standing.length ? await call('plannerSupports', supportCall) : [] };
    const blocks = ofSupports.blocks;
    const clear = hits.map((h) => underTruss(h, next));
    const net = endsOf(next, models);
    // Ends that touch but stay apart because their slots are out of line.
    const misfits = blockedJoints(net).filter((j) =>
      j.reason.startsWith('slot'),
    );
    const site = groundSite(rows, next.buildings, blocks),
      grounds = next.grounds ?? [];
    const asked = JSON.stringify([grounds, site, plate]);
    if (grounds.length && ofGrounds.key !== asked) ofGrounds = { key: asked, plans: await call('groundPlans', { grounds, site, plate }) };
    const plans = new Map<string, GroundPlan>(grounds.length ? ofGrounds.plans.map((p) => [p.id, p]) : []);
    // The loops and bends of a track stay as they are until the track itself changes.
    const same = JSON.stringify(site.track);
    if (ofTrack.key !== same) ofTrack = { key: same };
    const loops = shelf !== 'track' || grounds.length ? (ofTrack.loops ??= (await call('groundLoops', { track: site.track })) as GroundLoop[]) : [],
      bends = shelf === 'homes' ? (ofTrack.bends ??= (await call('infillBends', { track: site.track })) as TrackBend[]) : [];
    if (viewMode === 'solid') await loadGrounds(grounds, plans, site);
    const rockMade = await makeRocks(next.rocks ?? [], site.track, plans, viewMode === 'solid');
    return { rows, hits: clear, blocks, spans, net, misfits, plans, loops, bends, rockMade };
  }
  // The rocks, each made again only when it, the track beside it or what it stands on changed.
  const rockCache = new Map<string, { key: string; fine: boolean; plan: RockPlan; parts: ViewPart[] }>();
  async function makeRocks(rocks: readonly Rock[], track: readonly Ring[], plans: ReadonlyMap<string, GroundPlan>, fine: boolean) {
    const out = new Map<string, { plan: RockPlan; parts: ViewPart[] }>();
    for (const rock of rocks) {
      const all = rock.levels.flatMap((l) => l.points), far = rock.gap + 60, xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), [l, b, r, t] = [Math.min(...xs) - far, Math.min(...ys) - far, Math.max(...xs) + far, Math.max(...ys) + far];
      const near = track.filter((ring) => ring.some((p) => p[0] > l) && ring.some((p) => p[0] < r) && ring.some((p) => p[1] > b) && ring.some((p) => p[1] < t));
      // On the ground under it, or on the table.
      const lift = Math.max(0, ...[...plans.values()].filter((p) => !p.error && rock.levels[0].points.some((at) => onGround(p, at))).map((p) => p.top));
      const key = JSON.stringify([{ ...rock, name: '', stone: '' }, near, lift, plate]);
      let made = rockCache.get(rock.id);
      if (made?.key !== key || (fine && !made.fine)) {
        made = { key, fine, ...(await call('rockMade', { rock, track: near, plate, lift, plain: !fine, view: fine })) } as NonNullable<typeof made>;
        rockCache.set(rock.id, made);
      }
      out.set(rock.id, { plan: made.plan, parts: made.parts.map((p) => ({ ...p, tint: rockTint(rock, p.id.endsWith('/grass')) })) });
    }
    for (const id of rockCache.keys()) if (!out.has(id)) rockCache.delete(id);
    return out;
  }
  /* Drawing a rock, or the next level of one. */
  const changeRock = (id: string, change: (r: Rock) => Rock, level?: number) => run(() => alterRock(id, change, level));
  async function alterRock(id: string, change: (r: Rock) => Rock, level = levelNow()) {
    const now = rockOf(id);
    if (!now) return;
    let after: Rock;
    try {
      after = change(now);
    } catch (err) {
      render();
      throw err;
    }
    if (JSON.stringify(after) === JSON.stringify(now)) return render();
    await edit((next) => {
      next.rocks = next.rocks!.map((r) => (r.id === id ? after : r));
      return { ...choice, rock: id, level };
    });
  }
  let drawingRock = false;
  async function drawRock(id?: string) {
    if (view.sketching) return view.endSketch(false);
    if (!id && (layout.rocks?.length ?? 0) >= MAX_ROCKS) throw Error('A layout can have ' + MAX_ROCKS + ' rocks at most.');
    if (viewMode !== 'plan') await perform('plan');
    if (!id) deselect();
    view.sketchArea((points) => {
      groundShelf();
      $('.pl-empty').hidden = hasThings();
      message('');
      if (!points) return;
      if (id) return void changeRock(id, (r) => withLevel(r, points), rockOf(id)?.levels.length);
      void run(async () => {
        const rock = newRock(layout.rocks ?? [], points);
        rockTab = 'face';
        await edit((next) => {
          (next.rocks ??= []).push(rock);
          return { ...choice, building: undefined, ground: undefined, rock: rock.id, level: 0 };
        });
        const plan = rockMade.get(rock.id)?.plan;
        message(plan?.error ?? rock.name + ' was added. Choose what it is made of on the right.', !!plan?.error);
      });
    });
    drawingRock = true;
    groundShelf();
    $('.pl-empty').hidden = true;
    message((id ? 'Draw the next level on top: click each corner.' : 'Click each corner of the rock.') + ' Double-click, press Enter or click the first corner to close it.' + (id ? '' : ' It may run over the track: the rock keeps clear of it.'));
  }
  // The pieces of each ground for the 3D view, smooth at first: their texture
  // takes a moment more, and follows.
  const groundKey = (g: Ground, plan: GroundPlan) => JSON.stringify([{ ...g, name: '' }, plan, plate]);
  async function loadGrounds(grounds: readonly Ground[], plans: ReadonlyMap<string, GroundPlan>, site: ReturnType<typeof groundSite>) {
    for (const g of grounds) {
      const plan = plans.get(g.id)!;
      if (plan.error) {
        groundParts.delete(g.id);
        continue;
      }
      const key = groundKey(g, plan);
      if (groundParts.get(g.id)?.key === key) continue;
      const parts: ViewPart[] = await call('groundParts', { ground: g, site: { ...site, taken: plan.taken }, plate, plain: true });
      const fence: ViewPart[] = plan.fence.places.length ? await call('groundFence', { ground: g, fence: plan.fence, plate }) : [];
      groundParts.set(g.id, { key, parts: [...tinted(g, parts), ...fence.map((p) => ({ ...p, tint: fenceTint(g) }))], dressed: g.texture === 'plain' });
    }
    for (const id of groundParts.keys()) if (!grounds.some((g) => g.id === id)) groundParts.delete(id);
  }
  // The heights of a ground on the plan, drawn again only when something they depend on changed.
  function heatOf(g: Ground): HeatMap | null {
    const plan = plans.get(g.id);
    if (!plan || plan.error || (!g.hills && isLevel(plan.lie))) return null;
    const of = [g, plan], was = heats.get(g.id);
    if (was?.of.every((v, i) => v === of[i])) return was.map;
    const map = heatMap(g, reliefOf(g), plan);
    heats.set(g.id, { of, map });
    return map;
  }
  // The brush on the plan. What is painted is kept here until the layout has it,
  // so that the next stroke need not wait; each stroke is a step to undo.
  let work: { id: string; relief: Relief; waiting: number } | null = null,
    drawn = 0,
    saving = 0;
  function showWork() {
    const g = groundOf(work?.id), plan = g && plans.get(g.id);
    if (work && g && plan && !plan.error) view.showHeat(g.id, heatMap({ ...g, hills: saveRelief(work.relief) }, work.relief, plan));
  }
  /** One more, or one fewer, change that is still on its way into the layout. */
  function onItsWay(n: 1 | -1) {
    saving += n;
    host.toggleAttribute('data-keeping', saving > 0);
  }
  async function keepWork() {
    const at = work!;
    at.waiting++;
    onItsWay(1);
    const hills = saveRelief(at.relief);
    try {
      while (busy) await new Promise((done) => setTimeout(done, 20));
      if (groundOf(at.id)) await changeGround(at.id, (now) => checkGround({ ...now, hills }));
    } finally {
      at.waiting--;
      onItsWay(-1);
    }
    if (work !== at || at.waiting || view.painting) return;
    brushOn();
    showWork(); // as it is kept now, to a tenth of a millimetre
  }
  function brushOn() {
    const g = groundOf(choice.ground);
    if (g && prop.on && viewMode === 'plan' && !view.sketching) {
      work = null;
      let clicked: Vec2 | null = null;
      return view.setBrush({ radius: Math.max(4, g.plugSize), once: true, touch: (at) => (clicked = at), done: () => { if (clicked) void clickProp(clicked); } });
    }
    if (!g || !hill.tool || viewMode !== 'plan' || view.sketching) {
      work = null;
      return view.setBrush(null);
    }
    // Halfway a stroke the brush goes on with what it has.
    if (view.painting && work?.id === g.id) return showWork();
    if (work?.id !== g.id || !work.waiting) work = { id: g.id, relief: reliefOf(g), waiting: 0 };
    let touched = false;
    view.setBrush({
      radius: radiusOf(hill),
      once: hill.tool === 'shape',
      touch: (at, back) => {
        try {
          work!.relief = touch(work!.relief, hill, at, back);
        } catch (err) {
          return message((err as Error).message, true);
        }
        touched = true;
        drawn ||= requestAnimationFrame(() => {
          drawn = 0;
          showWork();
        });
      },
      done: () => {
        if (touched) void keepWork();
        touched = false;
      },
    });
    if (work.waiting) showWork();
  }
  /* Props on the plug holes of a ground. */
  const REACH = 12; // a click this near a plug hole means that hole, mm
  // A click while the last prop is still being put in waits its turn.
  async function clickProp(at: Vec2) {
    const id = choice.ground;
    onItsWay(1);
    try {
      while (busy) await new Promise((done) => setTimeout(done, 20));
      if (id && groundOf(id) && choice.ground === id) await run(() => putProp(id, at));
    } finally {
      onItsWay(-1);
    }
  }
  /** The props that stand in a ground, by name. */
  const propsOn = (plan: GroundPlan) => { const n = new Map<string, number>(); for (const s of plan.stands) { const name = homeOf(s.id)?.name ?? 'Prop'; n.set(name, (n.get(name) ?? 0) + 1); } return [...n].map(([name, count]) => ({ name, count })); };
  /** What is wrong with where a prop stands, in words. */
  const missOf = (id: string) => { for (const plan of plans.values()) { const m = plan.error ? undefined : plan.missed.find((x) => x.id === id); if (m) return MISSES[m.why]; } return ''; };
  async function putProp(id: string, at: Vec2) {
    const plan = plans.get(id)!, there = propUnder(layout.buildings ?? [], at);
    if (there) {
      await edit((next) => {
        next.buildings = next.buildings!.filter((b) => b.id !== there.id);
        return { ...choice };
      });
      return message(there.name + ' was taken off.');
    }
    if (plan.error) throw Error(plan.error);
    const hole = holeAt(plan, at, REACH);
    if (!hole && !onGround(plan, at)) throw Error('Click a plug hole, or a place on this ground.');
    if ((layout.buildings?.length ?? 0) >= MAX_BUILDINGS) throw Error('A layout can have ' + MAX_BUILDINGS + ' buildings and props at most.');
    const entry = newProp(prop, 'b-' + crypto.randomUUID());
    entry.pose = poseAt(entry, hole ?? at, plan.outline, groundSite(rows).track, prop.flip);
    await edit((next) => {
      (next.buildings ??= []).push(entry);
      return { ...choice };
    });
    const wrong = missOf(entry.id);
    message(wrong ? entry.name + ': ' + wrong : entry.name + ' was put on' + (hole ? ' the hole.' : ' the ground.'), !!wrong);
  }
  async function putRow(id: string) {
    const plan = plans.get(id)!;
    if (plan.error) throw Error(plan.error);
    const { props, left } = propRow(prop, plan, groundSite(rows).track, layout.buildings ?? [], () => 'b-' + crypto.randomUUID(), MAX_BUILDINGS - (layout.buildings?.length ?? 0));
    if (!props.length) throw Error('There is no room for one on any free hole.');
    await edit((next) => {
      (next.buildings ??= []).push(...props);
      return { ...choice };
    });
    message(plural(props.length, 'prop') + ' put on.' + (left ? ' ' + plural(left, 'hole') + ' left free: there is no room for one there.' : ''));
  }
  /** The filament that is set, and the infill the shopping list counts with. */
  const filamentNow = () => { const s = loadSettings(); return { density: MATERIALS.find((m) => m.id === s.material)?.density ?? 1.24, infill: s.infill }; };
  const tinted = (g: Ground, parts: ViewPart[]) => parts.map((p) => ({ ...p, tint: groundTint(g, (p as { joints?: { kind?: string; floors?: string[] } | null }).joints) }));
  let dressing = false;
  async function dressGrounds() {
    if (dressing) return;
    dressing = true;
    try {
      for (;;) {
        const g = viewMode === 'solid' ? (layout.grounds ?? []).find((o) => groundParts.get(o.id)?.dressed === false) : undefined;
        if (!g) return;
        $('.planner-solid').toggleAttribute('data-dressing', true);
        const at = groundParts.get(g.id)!,
          plan = plans.get(g.id),
          current = () => viewMode === 'solid' && groundParts.get(g.id) === at;
        if (!plan || plan.error || groundKey(g, plan) !== at.key) return;
        const site = { ...groundSite(rows, layout.buildings, blocks), taken: plan.taken },
          done: ViewPart[] = [];
        let shown = performance.now();
        for (const { n } of plan.pieces) {
          done.push(...tinted(g, await call('groundParts', { ground: g, site, plate, only: n }, { background: true })));
          if (!current()) break;
          // A large ground takes minutes: what is ready shows now and then.
          if (!busy && performance.now() - shown > 4000 && done.length < plan.pieces.length) {
            at.parts = [...done, ...at.parts.slice(done.length)];
            drawMap();
            shown = performance.now();
          }
        }
        if (!current()) continue;
        // The fence stays as it is.
        groundParts.set(g.id, { key: at.key, parts: [...done, ...at.parts.slice(plan.pieces.length)], dressed: true });
        if (!busy) drawMap();
      }
    } catch (err) {
      message('The texture of the ground could not be shown: ' + (err as Error).message, true);
      for (const at of groundParts.values()) at.dressed = true; // the smooth pieces stay
    } finally {
      dressing = false;
      $('.planner-solid').removeAttribute('data-dressing');
    }
  }
  // The parts of each building in a layout, whole, for the 3D view.
  async function loadHomes(data: PlannerLayout) {
    const wanted = new Set<string>();
    for (const entry of data.buildings ?? []) {
      const key = JSON.stringify(entry.building);
      wanted.add(key);
      if (!homeParts.has(key)) homeParts.set(key, await call('buildingParts', { building: entry.building, plate, whole: true }));
    }
    for (const key of homeParts.keys()) if (!wanted.has(key)) homeParts.delete(key);
  }
  // Each building's parts where it stands; the same objects while it stays put.
  function homes() {
    const live = new Set<string>();
    const out = (layout.buildings ?? []).flatMap((entry) => {
      const parts = homeParts.get(JSON.stringify(entry.building));
      if (!parts) return [];
      live.add(entry.id);
      const lift = liftOf(entry, layout.grounds ?? [], plans),
        key = JSON.stringify([entry, lift]);
      const hit = placedHomes.get(entry.id);
      if (hit?.key === key && hit.parts === parts) return hit.placed;
      const placed = placeParts(parts, entry, lift);
      placedHomes.set(entry.id, { key, parts, placed });
      return placed;
    });
    for (const id of placedHomes.keys()) if (!live.has(id)) placedHomes.delete(id);
    return out;
  }
  const trackLoops = () => rows.flatMap((r) => r.polys);
  // Puts a building from the Library in the middle of the plan in view, along
  // the track if it is near enough.
  async function addBuilding(saved: SavedBuilding | undefined) {
    const [x, y] = view.centre();
    const entry = layoutBuilding(saved, { x, y, a: 0 }, 'b-' + crypto.randomUUID());
    const snapped = snapPose(entry, trackLoops());
    if (snapped) entry.pose = snapped;
    await edit((next) => {
      (next.buildings ??= []).push(entry);
      return { ...choice, building: entry.id };
    });
    message(entry.name + ' was placed' + (snapped ? (headroomOver(entry, rows, drivenTop) ? ' over the track.' : ' along the track.') : '. Drag it next to the track: dropped near the border, it stands along it.'));
  }
  const middleOf = (points: readonly Vec2[]): Vec2 => [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];
  async function moveBuilding(id: string, [dx, dy]: Vec2) {
    if (homeOf(id)?.bay) {
      render();
      return message('This garage stands over a pit bay and moves with it. Delete it to place a building elsewhere.');
    }
    if (homeOf(id)?.over) {
      render();
      return message('This gantry spans a straight and moves with it. Delete it to place it elsewhere.');
    }
    let snapped: BuildingPose | null = null;
    await edit((next) => {
      const entry = next.buildings!.find((b) => b.id === id)!;
      entry.pose = { ...entry.pose, x: entry.pose.x + dx, y: entry.pose.y + dy };
      // A prop on pegs goes to the nearest plug hole of the ground it is dropped on, and keeps facing as it did.
      const pegs = peggedOf(entry), on = pegs && [...plans.values()].find((p) => !p.error && onGround(p, middleOf(pegs.pegs)));
      if (pegs && on) {
        const at = middleOf(pegs.pegs), was = entry.pose.a, turned = (flip: boolean) => poseAt(entry, holeAt(on, at, REACH) ?? at, on.outline, groundSite(rows).track, flip), pose = turned(false);
        entry.pose = Math.cos(pose.a - was) < 0 ? turned(true) : pose;
        return { ...choice, building: id };
      }
      snapped = snapPose(entry, trackLoops());
      if (snapped) entry.pose = snapped;
      return { ...choice, building: id };
    });
    message(snapped ? (headroomOver(homeOf(id)!, rows, drivenTop) ? 'Standing over the track, the road through its passage.' : 'Standing along the track, its front 1 mm from the border.') : missOf(id), !snapped && !!missOf(id));
  }
  // A pit bay: the closed end of its end stop, the track there, and the road's height.
  function bayOf(data: PlannerLayout, models: Defs, id: string | undefined): Bay | null {
    const n = data.nodes.find((m) => m.id === id),
      def = n && models.get(n.source);
    if (!def?.track.params.endStop) return null;
    // A recipe is found only for a section that is there.
    const polys = surfaces({ nodes: [n!] }, models)[0].polys;
    return { n: n!, ...bayEnd(frameFor(n!, def)[0], polys), road: Math.max(...n!.h) + def.track.params.height, lifted: Math.max(...n!.h) > 0 };
  }
  // A garage over a bay stands where the bay ends, wherever the track goes;
  // one whose bay was removed stays where it was.
  function followBays(data: PlannerLayout, models: Defs) {
    for (const entry of data.buildings ?? []) {
      // A gantry over a straight spans it, wherever it goes and however wide it is.
      if (entry.over) {
        const over = straightOf(data, models, entry.over);
        if (over) {
          entry.building = overGantry(entry.building as Gantry, over.width);
          entry.pose = overPose(entry.building as Gantry, over);
        } else delete entry.over;
        continue;
      }
      if (!entry.bay) continue;
      const bay = bayOf(data, models, entry.bay);
      if (bay) entry.pose = bayPose(entry.building as FactBuilding, bay);
      else delete entry.bay;
    }
  }
  // A straight: the middle of its road, the way it runs, and its width.
  function straightOf(data: PlannerLayout, models: Defs, id: string | undefined) {
    const n = data.nodes.find((m) => m.id === id),
      def = n && models.get(n.source);
    if (!def || def.track.params.kind !== 'straight') return null;
    const ends = frameFor(n, def);
    if (ends.length < 2) return null;
    return straightAcross(ends[0], ends[1], surfaces({ nodes: [n] }, models)[0].polys);
  }
  // A gantry or a footbridge over the chosen straights, in place of what is there.
  async function setOver() {
    const kind = field('overKind').value,
      ids = [...chosenIds()].filter((id) => isStraight(layout.sources[layout.nodes.find((n) => n.id === id)!.source]));
    const saved = kind === 'saved' ? savedHomes.find((h) => h.id === (has('overHome') ? field('overHome').value : '')) : undefined;
    if (kind === 'saved' && !saved) throw Error('Choose a gantry or a footbridge.');
    const entries = kind === 'none' ? [] : ids.map((id) => {
      const straight = straightOf(layout, defs, id);
      if (!straight) throw Error('Select a straight to put a gantry over.');
      const there = overOf(id),
        // The same kind keeps its style; only the room under it changes.
        base = saved ?? {
          name: kind === 'bridge' ? 'Footbridge' : 'Start gantry',
          building: { ...(overKindOf(there) === kind ? (there!.building as Gantry) : { ...GANTRY_DEFAULTS, type: kind }), clearance: Math.round((field('overRoom').valueAsNumber + roadTop(layout.nodes.find((n) => n.id === id)!)) * 10) / 10 },
        },
        building = overGantry(base.building as Gantry, straight.width);
      return { ...layoutBuilding({ ...base, name: !saved && overKindOf(there) === kind ? there!.name : base.name, building } as SavedBuilding, overPose(building as Gantry, straight), 'b-' + crypto.randomUUID()), over: id };
    });
    await edit((next) => {
      next.buildings = [...(next.buildings ?? []).filter((b) => !b.over || !ids.includes(b.over)), ...entries];
    });
    const made = entries[0];
    message(
      made
        ? made.name + ' spans the straight: ' + Math.round((made.building as Gantry).span) + ' mm between its ' + ((made.building as Gantry).type === 'bridge' ? 'staircases' : 'legs') + ', ' + fmt(roomUnder(made)) + ' mm above the road.'
        : '',
    );
  }
  // For a straight: a gantry over it.
  const overOf = (id: string | undefined, data: PlannerLayout = layout) => (data.buildings ?? []).find((b) => b.over === id);
  const isStraight = (entry: PlannerSource) => entry.track.params.kind === 'straight' && !entry.track.params.endStop;
  const overKindOf = (entry: LayoutBuilding | undefined) =>
    !entry ? 'none' : (entry.building as Gantry).type === 'bridge' ? 'bridge' : (entry.building as Gantry).type === 'start' ? 'start' : 'saved';
  // A gantry stands on the table; the room under it is counted from the road.
  const roadTop = (n: LayoutNode) => Math.max(...n.h) + recipe(n).track.params.height;
  const roomUnder = (entry: LayoutBuilding) => {
    const n = layout.nodes.find((m) => m.id === entry.over);
    return Math.round(((entry.building as Gantry).clearance - (n ? roadTop(n) : 0)) * 10) / 10;
  };
  function overPanel(n: LayoutNode) {
    const gantries = savedHomes.filter((h) => h.building.kind === 'gantry'),
      over = overOf(n.id),
      now = overKindOf(over),
      kind = shown('overKind', now);
    const kinds = [['none', 'Nothing'], ['start', 'Start gantry'], ['bridge', 'Footbridge'], ...(gantries.length || now === 'saved' ? [['saved', 'Your own']] : [])];
    return (
      sect(
        'Over this straight',
        choose('overKind', 'What stands here', kinds, kind, 'overKind') +
          (kind === 'none' ? hint('It is made to fit the width of this road, borders included.') : '') +
          (kind === 'saved' && gantries.length ? choose('overHome', 'From your Library', gantries.map((h) => [h.id, h.name]), shown('overHome', gantries[0].id)) : '') +
          (kind === 'start' || kind === 'bridge'
            ? num('overRoom', 'Room for the cars', shown('overRoom', now === kind ? Math.round(((over!.building as Gantry).clearance - roadTop(n)) * 10) / 10 : GANTRY_DEFAULTS.clearance - 10), 'mm', { min: 1 }) + hint('From the road to its underside. A 1:32 car needs ' + fmt(CAR_HEADROOM) + ' mm.')
            : ''),
        { cls: 'pl-over' },
      ) +
      (over
        ? sect(esc(over.name), overLow(over) + hint('It spans the straight, its legs or staircases beside it, and follows it when the track changes.') + btn('over-open', 'Open it', 'arrow', 'secondary wide'))
        : '')
    );
  }
  // Garages over the pit bays, from a building in the Library: over the
  // chosen bay, or over every bay that has none yet.
  // Garages over the given bays of a layout, from a building in the Library:
  // each made to fit its bay, wider or less deep if need be. Throws, saying
  // what is in the way, when one cannot stand.
  function planGarages(data: PlannerLayout, models: Defs, saved: SavedBuilding, ids: (string | undefined)[]) {
    const rowsOf = surfaces(data, models),
      loops = rowsOf.flatMap((r) => r.polys);
    const stops: (string | undefined)[] = data.nodes.filter((n) => models.get(n.source)!.track.params.endStop).map((n) => n.id);
    const taken = new Set((data.buildings ?? []).map((b) => b.bay).filter(Boolean));
    // Each id is an end stop of data: the callers take them from its end
    // stops, and Garage over this bay shows only for a selected end stop.
    const bays = ids.map((id) => bayOf(data, models, id)!);
    if (bays.some((bay) => bay.lifted))
      throw Error('A pit bay on a bridge cannot have a garage: its base stands on the table. Bring the bay down to the table first.');
    // The room across each bay, beside every other bay, with a garage or not.
    const others = [...taken].map((id) => bayOf(data, models, id)).filter(Boolean);
    const deep = (validateBuilding(saved.building) as FactBuilding).depth;
    const rooms = bayRoom([...bays, ...(others as Bay[])], deep);
    let shallower = false,
      trimmed = false;
    const fittings = (b: AnyBuilding) => (['openings', 'rooflights', 'lettering', 'patches', 'brickBands', 'trims', 'adverts', 'climbers'] as const).reduce((n, key) => n + ((b as Partial<Record<typeof key, unknown[]>>)[key]?.length ?? 0), 0);
    const entries = bays.map((bay, i) => {
      const number = stops.indexOf(ids[i]) + 1;
      // Its base stands beside the track, so the garage reaches no further
      // back than the bay runs straight: it is made less deep if need be.
      let problem: Error | null = null,
        last: LayoutBuilding | null = null;
      for (let depth = deep; depth >= BUILDING_LIMITS.depth[0]; depth -= 5) {
        let building: AnyBuilding;
        try {
          building = pitGarage({ ...saved.building, depth } as AnyBuilding, bay.width, bay.road, rooms[i]);
        } catch (err) {
          // Too close to the next bay is final; a storey or a window that no
          // longer fits a shallower garage is not.
          if (depth === deep && /too close together/.test((err as Error).message)) throw err;
          problem ??= err as Error;
          continue;
        }
        const entry = { ...layoutBuilding({ ...saved, name: saved.name + ' · bay ' + number, building }, bayPose(building as FactBuilding, bay), 'b-' + crypto.randomUUID()), bay: ids[i] };
        last = entry;
        if (overlap(entry, loops) > 0.5) continue;
        if (depth < deep) shallower = true;
        if (fittings(building) < fittings(saved.building)) trimmed = true;
        return entry;
      }
      // Even the shallowest garage stands on the track: say on what.
      const inWay = last ? [...new Set(rowsOf.filter((r) => r.polys.some((loop) => overlap(last, [loop]) > 0.5)).map((r) => r.def.name))] : [];
      throw Error(
        'There is no room for a garage over bay ' + number +
          (inWay.length
            ? ': even ' + (last!.building as FactBuilding).depth + ' mm deep its base would stand on the ' + inWay.join(' and the ') + ' beside it. Space the bays further apart, or make them longer: Spacing and Bay length in the Pit ladder window.'
            : problem
              ? ': ' + problem.message
              : '.'),
      );
    });
    return { entries, shallower, trimmed };
  }
  const garagesSaid = (count: number, shallower: boolean, trimmed: boolean) =>
    (count === 1
      ? 'A garage stands over the bay: the track runs in through its open door to the end stop.'
      : count + ' garages stand over the pit bays: the track runs into each through its open door.') +
    (shallower ? ' Made less deep than the building, to stand on the straight end of the bay.' : '') +
    (trimmed ? ' Windows and other fittings that no longer fit it are left out.' : '');
  async function addPitGarages(all: boolean) {
    const saved = savedHomes.find((h) => h.id === field('pitHome')?.value);
    if (!saved) throw Error('Choose a building for the pit garages.');
    const stops = layout.nodes.filter((n) => recipe(n).track.params.endStop).map((n) => n.id);
    const taken = new Set((layout.buildings ?? []).map((b) => b.bay).filter(Boolean));
    const ids = (all ? stops : [choice.selected]).filter((id) => !taken.has(id));
    if (!ids.length) throw Error(all ? 'Every pit bay has a garage already.' : 'This bay has a garage already.');
    const { entries, shallower, trimmed } = planGarages(layout, defs, saved, ids);
    await edit((next) => {
      (next.buildings ??= []).push(...entries);
      return { ...choice, building: entries.at(-1)!.id };
    });
    message(garagesSaid(entries.length, shallower, trimmed));
  }
  // For an end stop: a garage over its bay.
  function pitPanel(n: LayoutNode, def: PieceDef) {
    if (!def.track.params.endStop) return '';
    const over = (layout.buildings ?? []).find((b) => b.bay === n.id);
    const free = layout.nodes.filter((m) => recipe(m).track.params.endStop && !(layout.buildings ?? []).some((b) => b.bay === m.id)).length;
    const garages = savedHomes.filter((h) => !h.building.kind || h.building.kind === 'garage');
    return sect(
      'Pit garage',
      (garages.length
        ? choose('pitHome', 'Building', garages.map((h) => [h.id, h.name]), shown('pitHome', garages[0].id)) +
          (over ? '' : btn('pit-one', 'Garage over this bay', 'plus', 'secondary wide')) +
          (free > (over ? 0 : 1) ? btn('pit-all', 'Garages over every bay', 'plus', 'secondary wide') : '')
        : hint('Save a garage to the Library on the Buildings page first.')) +
        hint('The track runs in through its open door to the end stop. The door is made wide enough for the track, and the garage no wider than the room between two bays. It moves with the bay.'),
      { cls: 'pl-pit', note: over ? esc(over.name) : 'None' },
    );
  }
  // Changes one ground. Something wrong with it is said, and it stays as it was.
  const changeGround = (id: string, change: (g: Ground) => Ground) => run(() => alterGround(id, change));
  /** The same, for a button: that is already being worked out (run). */
  async function alterGround(id: string, change: (g: Ground) => Ground) {
    const now = groundOf(id);
    if (!now) return;
    let after: Ground;
    try {
      after = change(now);
    } catch (err) {
      render();
      throw err;
    }
    if (JSON.stringify(after) === JSON.stringify(now)) return render();
    await edit((next) => {
      next.grounds = next.grounds!.map((g) => (g.id === id ? after : g));
      return { ...choice };
    });
  }
  async function addGround(what: string) {
    const grounds = layout.grounds ?? [];
    if (grounds.length >= MAX_GROUNDS) throw Error('A layout can have ' + MAX_GROUNDS + ' pieces of ground at most.');
    if (what === 'area') {
      if (view.sketching) return view.endSketch(false);
      if (viewMode !== 'plan') await perform('plan');
      deselect();
      drawingRock = false;
      view.sketchArea((points) => {
        groundShelf();
        $('.pl-empty').hidden = hasThings();
        message('');
        if (points) run(() => placeGround(newGround(layout.grounds ?? [], 'Ground', { kind: 'area', points: points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]) })));
      });
      groundShelf();
      $('.pl-empty').hidden = true;
      return message('Click each corner of the area. Double-click, press Enter or click the first corner to close it. It may run over the track: the ground keeps clear of it.');
    }
    const loop = loops[Number(what)];
    if (what !== 'outside' && !loop) throw Error('The track has no closed loop to fill.');
    return placeGround(newGround(grounds, what === 'outside' ? 'Outside' : 'Infield', what === 'outside' ? { kind: 'outside' } : { kind: 'inside', at: loop.at }));
  }
  async function placeGround(g: Ground) {
    // A new one begins with how it looks.
    groundTab = 'look';
    hill = { ...hill, tool: null };
    prop = { ...prop, on: false };
    await edit((next) => {
      (next.grounds ??= []).push(g);
      return { ...choice, building: undefined, ground: g.id, rock: undefined };
    });
    const plan = plans.get(g.id);
    if (plan?.error) message(plan.error, true);
    else if (plan) message(g.name + ' was added: ' + areaText(plan.area) + ' in ' + plural(plan.pieces.length, 'piece') + '.');
  }
  /* A building fitted in a bend or a loop: its outline on the plan while its settings change. */
  const choiceNow = () => JSON.stringify([choice.building, choice.ground, choice.rock, choice.picked ? choice.selected : null, layout.nodes.length]);
  function stopFilling() {
    if (!filling) return;
    filling = null;
    view.plan(null);
    if (shelf === 'homes') homeList();
  }
  const fillJob = (f: NonNullable<typeof filling>) => ({ track: groundSite(rows).track, taken: (layout.buildings ?? []).flatMap((b) => baseParts(b) as Ring[]), target: f.target, settings: f.settings });
  async function startFilling(key: string) {
    const [kind, i] = key.split('-'), target: InfillTarget | null = kind === 'bend' ? (bends[Number(i)] ? { kind, bend: bends[Number(i)] } : null) : loops[Number(i)] ? { kind: 'loop', loop: loops[Number(i)] } : null;
    if (!target) throw Error('That bend is no longer there.');
    view.endSketch(false);
    if (viewMode !== 'plan') await perform('plan');
    // Nothing else is chosen meanwhile.
    choice = { selected: choice.selected, end: choice.end };
    const scale = filling?.settings.scale ?? keptScale();
    filling = { name: kind === 'bend' ? 'Building in bend ' + (Number(i) + 1) : loops.length > 1 ? 'Building in loop ' + (Number(i) + 1) : 'Building in the loop', target, settings: infillStart(target, scale), choice: '', now: null, turn: 0 };
    filling.choice = choiceNow();
    homeList();
    render();
    await planFilling();
  }
  // The bend a piece is in: the one most of its points lie on.
  async function fillHere(n: LayoutNode) {
    const track = groundSite(rows).track, points = rows.filter((r) => r.n.id === n.id).flatMap((r) => r.polys).flat();
    if (shelf !== 'homes') await perform('shelf-homes');
    else bends = await call('infillBends', { track });
    const on = bends.map((b) => points.filter((p) => Math.abs(Math.hypot(p[0] - b.centre[0], p[1] - b.centre[1]) - b.radius) < 1).length), i = on.indexOf(Math.max(...on));
    if (!(on[i] >= 3)) throw Error('The bend this piece is in turns less than ' + INFILL.bend + '° without a break: a building needs that much of one curve.');
    return startFilling('bend-' + i);
  }
  // Finds the outline again, once at a time: what was changed meanwhile is in the next go.
  async function planFilling() {
    const f = filling;
    if (!f) return;
    showFilling(null);
    if (f.turn++) return;
    let outline: Vec2[] | null = null, now: NonNullable<typeof f.now>, seen: number;
    do {
      seen = f.turn;
      try {
        const got = (await call('fillBend', fillJob(f))) as { building: AnyBuilding; outline: Vec2[] }, b = got.building as unknown as { width: number; depth: number };
        outline = got.outline;
        now = { size: Math.round(b.width) + ' × ' + Math.round(b.depth) + ' mm' };
      } catch (err) {
        outline = null;
        now = { error: (err as Error).message };
      }
    } while (filling === f && f.turn !== seen);
    f.turn = 0;
    if (filling !== f) return;
    view.plan(outline);
    showFilling(now);
  }
  // Only its own line of the panel: a field being typed in keeps its place.
  function showFilling(now: NonNullable<typeof filling>['now']) {
    filling!.now = now;
    const note = host.querySelector('[data-pl-infill]');
    if (!note) return;
    note.textContent = fillingText(now);
    note.classList.toggle('warn', !!now?.error);
  }
  function fillField(input: HTMLInputElement | HTMLSelectElement) {
    if (!filling) return;
    const next = withInfill(filling.settings, input.dataset.plField!, input.type === 'checkbox' ? (input as HTMLInputElement).checked : input.value);
    if (JSON.stringify(next) === JSON.stringify(filling.settings)) return;
    filling.settings = next;
    if (input.type !== 'number') panel();
    void planFilling();
  }
  async function placeFilling(open: boolean) {
    const f = filling!, got = (await call('fillBend', fillJob(f))) as { building: AnyBuilding; pose: BuildingPose };
    const entry = { ...layoutBuilding({ name: f.name, building: got.building } as SavedBuilding, got.pose, 'b-' + crypto.randomUUID()) };
    stopFilling();
    await edit((next) => {
      (next.buildings ??= []).push(entry);
      return { selected: choice.selected, end: choice.end, building: entry.id };
    });
    if (open) return perform('b-edit');
    message(entry.name + ' was placed, ' + fmt(f.settings.gap) + ' mm from the track. Edit it in Buildings for its doors, windows and roof.');
  }
  const hasThings = () => !!layout.nodes.length || !!layout.buildings?.length || !!layout.grounds?.length || !!layout.rocks?.length;
  function groundShelf() {
    $('.pl-grounds').innerHTML = groundList(loops, layout.grounds ?? [], plans, choice.ground, { track: !!layout.nodes.length, drawing: view.sketching && !drawingRock }) + rockList(layout.rocks ?? [], rockPlans(), rockNow()?.id, view.sketching && drawingRock);
  }
  // Changes the chosen building in the layout.
  function editHome(change: (entry: LayoutBuilding) => void) {
    const id = choice.building;
    return edit((next) => {
      const entry = next.buildings!.find((b) => b.id === id)!;
      change(entry);
      return { ...choice, building: id };
    });
  }
  // The road beside a building: how high it is, if a section is near its front.
  // The road of a row of track above the table: its highest point. Under a building the cars drive over what lies on it too.
  const roadOf = (row: Row) => Math.max(...row.n.h) + row.def.track.params.height;
  function roadBeside(entry: LayoutBuilding) {
    const near = nearestRow(entry, rows);
    if (!near || near.d > 60) return null;
    return roadOf(near.row);
  }
  async function mirrorMeshes(next: PlannerLayout, models: Defs) {
    for (const key of new Set(
      next.nodes.filter((n) => n.pose.flip).map((n) => n.source),
    )) {
      const def = models.get(key)!;
      if (!def.mirroredParts) {
        // Kept per recipe: the layout's piece entries are copied on every
        // edit, and a fresh mirror would rebuild every left-hand mesh.
        const variant = await build(def.track, false, { mirror: true });
        if (!mirrors.has(variant))
          mirrors.set(variant, new Map(variant.meshes.map((p) => [p.id, p])));
        def.mirroredParts = mirrors.get(variant);
      }
    }
  }
  function adopt(next: PlannerLayout, models: Defs, computed: Awaited<ReturnType<typeof calculate>>, selection: Choice = {}, fit = true) {
    layout = next;
    defs = models;
    ({ rows, hits, blocks, spans, net, misfits, plans, loops, bends, rockMade } = computed);
    if (shelf === 'homes') homeList();
    const end =
      net.open.find((e) => e.key === selection.end) ??
      net.open.findLast((e) => e.id === selection.selected) ??
      net.open.at(-1);
    choice = {
      selected: selection.selected ?? end?.id ?? layout.nodes.at(-1)?.id,
      end: end?.key,
      ...(selection.picked && { picked: true }),
      ...(homeOf(selection.building) && { building: selection.building }),
      ...(groundOf(selection.ground) && { ground: selection.ground }),
      ...(rockOf(selection.rock) && { rock: selection.rock, level: selection.level }),
    };
    const live = new Set(layout.nodes.map((n) => n.id));
    marked = new Set([...marked].filter((id) => live.has(id) && choice.picked));
    if (!picked()) scope = 'one';
    render(fit);
  }
  /** Whether the view moves to show it all: the track changed, or something new was put down. Any other change leaves it where you have it. */
  const showsAll = (next: PlannerLayout, to: Choice) =>
    JSON.stringify(next.nodes) !== JSON.stringify(layout.nodes) || (!!to.building && !homeOf(to.building)) || (!!to.ground && !groundOf(to.ground)) || (!!to.rock && !rockOf(to.rock));
  async function edit(mutator: (next: PlannerLayout) => Choice | void, models = defs) {
    const next = structuredClone(layout),
      selectedNext = mutator(next) ?? choice;
    followBays(next, models);
    tidyBridges(next);
    const computed = await calculate(next, models);
    undo.push({ data: layout, choice });
    if (undo.length > 60) undo.shift();
    redo = [];
    const known = new Set(misfits.map(jointKey));
    adopt(next, models, computed, selectedNext, showsAll(next, selectedNext));
    persist();
    // An edit that leaves two ends touching with their slots out of line
    // (closing a loop, say) is not refused, so say why they stay open.
    const fresh = misfits.find((j) => !known.has(jointKey(j)));
    if (fresh) message(fresh.text, true);
    return fresh;
  }
  async function travel(from: Step[], to: Step[]) {
    const prior = from.at(-1);
    if (!prior) return;
    const models = await rebuildLayout(prior.data),
      computed = await calculate(prior.data, models);
    to.push({ data: layout, choice });
    from.pop();
    forget();
    adopt(prior.data, models, computed, prior.choice, JSON.stringify(prior.data.nodes) !== JSON.stringify(layout.nodes));
    persist();
  }
  // Every piece of the pack, then the specials it does not have yet, made
  // from its rules.
  function listCards(): Card[] {
    const collection = packs.find((p) => p.id === pack);
    if (!collection) return [];
    const owned = new Set(collection.pieces.map((p) => specialShelfType(p.track.params.special)).filter(Boolean));
    return [
      ...collection.pieces.map((p, i) => ({ ...p, index: i, collection })),
      ...[...shelfSpecialsFor(collection.rules.lanes, collection), [END_STOP, 'End stop']]
        .filter(([type]) => !owned.has(type))
        .map(([type, name]) => ({
          name,
          collection,
          special: type,
          chip: true,
          track: packSpecialTrack(collection, type),
        })),
    ];
  }
  const packSize = (p: TrackPack) => p.rules.lanes + (p.rules.lanes === 1 ? ' lane · ' : ' lanes · ') + fmt(p.rules.width) + ' mm wide';
  const packTile = (name: string) =>
    '<span class="pack-tile" aria-hidden="true">' + esc(name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase()) + '</span>';
  const packText = (p: TrackPack) => packTile(p.name) + '<span class="pack-head-text"><b>' + esc(p.name) + '</b><small>' + esc(packSize(p)) + '</small></span>';
  function closePacks(focus = false) {
    const menu = host.querySelector('.pack-menu');
    if (!menu) return false;
    menu.remove();
    const head = $('[data-pl="pack-menu"]');
    head.setAttribute('aria-expanded', 'false');
    if (focus) head.focus();
    return true;
  }
  function openPacks() {
    if (closePacks(true)) return;
    const menu = document.createElement('div');
    menu.className = 'pack-menu';
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', 'Track packs');
    menu.innerHTML = '<div class="pack-menu-list">' + packs.map((p) => '<button type="button" data-pl-pack="' + esc(p.id) + '" aria-pressed="' + (p.id === pack) + '">' + packText(p) + '</button>').join('') + '</div>';
    $('.pl-catalog').append(menu);
    $('[data-pl="pack-menu"]').setAttribute('aria-expanded', 'true');
    (menu.querySelector<HTMLElement>('[aria-pressed="true"]') ?? menu.querySelector('button'))?.focus();
  }
  function catalog() {
    closePacks();
    const chosenPack = activePack(),
      list = $('.pl-cards'),
      y = list.dataset.pack === pack ? list.scrollTop : 0,
      focused = list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.pl : undefined;
    $('.pl-pack').innerHTML = chosenPack
      ? '<button type="button" class="pack-head" data-pl="pack-menu" aria-haspopup="true" aria-expanded="false" title="Choose a track pack">' + packText(chosenPack) + icon('down') + '</button>'
      : '';
    activeBtn('shelf-track', shelf === 'track');
    activeBtn('shelf-homes', shelf === 'homes');
    list.hidden = shelf !== 'track';
    $('.pl-homes').hidden = shelf !== 'homes';
    activeBtn('shelf-ground', shelf === 'ground');
    $('.pl-grounds').hidden = shelf !== 'ground';
    $('.pl-foot').hidden = shelf === 'ground';
    groundShelf();
    $('[data-pl="edit-pack"]').hidden = shelf !== 'track' || !chosenPack;
    $('[data-pl="make-building"]').hidden = shelf !== 'homes';
    cards = listCards();
    const row = (card: Card, i: number) => {
      const p = card.track.params;
      let image = '';
      try {
        image = trackThumbnail(card.track, card.collection?.profile);
      } catch {
        image = icon('track'); // the piece says what is wrong with it when it is placed
      }
      const meta =
        p.kind === 'curve'
          ? fmt(p.angle) + '° · R ' + fmt(p.radius) + ' mm'
          : p.kind === 'straight'
            ? fmt(p.length) + ' × ' + fmt(p.width) + ' mm'
            : 'Custom path';
      return (
        '<button type="button" class="pack-piece ' + (card.chip ? 'pl-made' : 'pl-card') + '" data-place="' + i + '" title="Add to the track">' + image +
        '<span><b>' + esc(card.name) + '</b><small>' + meta + esc(slotNote(p, card.name)) + '</small></span>' + (isDigitalSpecial(card.special) ? DIGITAL_BADGE : '') + icon('plus') + '</button>'
      );
    };
    const two = (label: string, keys: readonly (readonly [string, string, boolean])[]) =>
      '<span class="pick pick-words" role="group" aria-label="' + label + '">' + keys.map(([key, text, on]) => '<button type="button" data-pl="' + key + '" aria-pressed="' + on + '"><span>' + text + '</span></button>').join('') + '</span>';
    const hands = two('Corners and branches turn', [['left', 'Left', hand === 'left'], ['right', 'Right', hand === 'right']]),
      turnouts = chosenPack?.rules.lanes === 1
        ? '<div class="pl-turnout-as"><span>A turnout</span>' + two('A turnout', [['split', 'Splits the lane', turnoutAs === 'split'], ['merge', 'Joins two lanes', turnoutAs === 'merge']]) + '</div>'
        : '';
    const groups: [string, (c: Card) => boolean][] = [
      ['Straights', (c) => !c.chip && !c.track.params.special && c.track.params.kind === 'straight'],
      ['Corners', (c) => !c.chip && !c.track.params.special && c.track.params.kind === 'curve'],
      ['Drawn pieces', (c) => !c.chip && !c.track.params.special && !['straight', 'curve'].includes(c.track.params.kind)],
      ['Special pieces', (c) => Boolean(c.chip || c.track.params.special)],
    ];
    const open = current();
    list.dataset.pack = pack;
    list.innerHTML =
      groups
        .map(([title, takes]) => {
          const members = cards.map((card, i) => [card, i] as const).filter(([card]) => takes(card));
          // The way corners turn is chosen here, also for the branch of a turnout.
          const always = title === 'Corners' && cards.length > 0;
          return members.length || always
            ? '<div class="pack-group"><h3><span>' + title + '</span>' + (title === 'Corners' ? hands : '<span>' + members.length + '</span>') + '</h3>' +
                (title === 'Special pieces' ? turnouts : '') + members.map(([card, i]) => row(card, i)).join('') + '</div>'
            : '';
        })
        .join('') +
      (cards.length ? '' : '<p class="pl-note">This pack has no pieces yet.</p>') +
      (open.mode === 'track' && open.libraryPiece?.collectionId !== pack
        ? '<div class="pack-group"><h3><span>Open in Track Set</span></h3><button type="button" class="pack-piece" data-pl="current" title="Add to the track">' + icon('track') + '<span><b>' + esc(open.name) + '</b><small>The piece you have open there</small></span>' + icon('plus') + '</button></div>'
        : '');
    list.scrollTop = y;
    if (focused) list.querySelector<HTMLElement>('[data-pl="' + focused + '"]')?.focus({ preventScroll: true });
    warmUp();
  }
  async function place(card: Card | undefined) {
    if (!card) return;
    message('Placing ' + card.name + '…');
    let track = card.collection
      ? trackWithProfile(card.track, card.collection.profile)
      : card.track;
    // A turnout has its branch on the side chosen under Corner and branch
    // direction, as travel sees it; one that joins two lanes lies the other
    // way round.
    const merge = isTurnout(track.params) && turnoutAs === 'merge';
    if (isTurnout(track.params)) {
      track = structuredClone(track);
      applyTurnoutChoice(track.params, { side: turnoutSideFor(hand, merge) });
    }
    // Placed whole, with its preset cuts: Segment for printing fits it to the plate.
    const def = await build(track, false),
      same = Object.entries(layout.sources).find(
        ([, s]) =>
          s.name === card.name &&
          !s.from &&
          !s.borders &&
          JSON.stringify(s.track) === JSON.stringify(def.track),
      );
    const key = same?.[0] ?? 's' + ++serial,
      models =
        same && defs.has(same[0])
          ? defs
          : new Map(defs).set(key, { ...def, name: card.name });
    // A piece from a pack stays linked to it: when the pack's rules change,
    // the layout rebuilds this piece the next time it opens.
    const ref = !card.collection
      ? undefined
      : card.id
        ? {
            collectionId: card.collection.id,
            pieceId: card.id,
            revision: card.collection.revision,
          }
        : card.special
          ? {
              collectionId: card.collection.id,
              special: card.special,
              revision: card.collection.revision,
            }
          : undefined;
    const fresh = await edit((next) => {
      next.sources[key] = {
        name: card.name,
        track: def.track,
        ...(ref && { ref, own: [] }),
      };
      return placeSource(next, models, key, choice.end, hand, { merge });
    }, models);
    message(
      [def.warning, fresh?.text].filter(Boolean).join(' '),
      Boolean(fresh),
    );
  }
  // ---- Helpers for a pit lane built from turnouts ----
  const activePack = () => packs.find((p) => p.id === pack);
  const packRef = (collection: TrackPack, extra: { pieceId?: string; special?: string }): PieceRef => ({
    collectionId: collection.id,
    revision: collection.revision,
    ...extra,
  });
  // The piece recipes of one edit: each is built, and shared with a recipe
  // the layout already has.
  function recipeBook() {
    const models = new Map(defs),
      additions: Record<string, PlannerSource> = {};
    async function add(name: string, track: LibraryTrack, ref?: PieceRef) {
      const def = await build(track, false);
      const same = Object.entries({ ...layout.sources, ...additions }).find(
        ([, s]) => s.name === name && !s.from && !s.borders && JSON.stringify(s.track) === JSON.stringify(def.track),
      );
      const key = same?.[0] ?? 's' + ++serial;
      if (!models.has(key)) models.set(key, { ...def, name });
      if (!same) additions[key] = { name, track: def.track, ...(ref && { ref, own: [] }) };
      return key;
    }
    return { models, additions, add };
  }
  // The pack's plain straight, at a length of its own.
  function packStraight(collection: TrackPack | undefined, length: number) {
    const piece = collection?.pieces.find(
      ({ track }) => track.params.kind === 'straight' && !track.params.special && !track.params.endStop,
    );
    if (!piece)
      throw Error('The chosen pack has no plain straight to make to length. Add one in Track Set.');
    const track = structuredClone(trackWithProfile(piece.track, collection!.profile));
    Object.assign(track.params, { length, segments: 1, borderSegments: 1 });
    delete track.params.startingGrid;
    return { name: 'Straight ' + fmt(length) + ' mm', track };
  }
  function packReturnCurve(collection: TrackPack | undefined, turnout: TrackParams) {
    const found = collection && returnCurveFor(collection.pieces, turnout);
    if (!found)
      throw Error(
        'The chosen pack has no corner whose angle divides the branch angle of ' +
          fmt(turnout.special!.turnoutAngle!) +
          '°. Add one in Track Set, or change the Branch angle of the turnout.',
      );
    return found;
  }
  // A straight made to the length of the gap between the build end and the
  // open end that faces it.
  async function fillGap() {
    const gap = gapAhead(net, choice.end);
    if (!gap)
      throw Error(
        'No open end faces the chosen build end in a straight line. Choose another end under Building from; the two ends must be in line and at the same height.',
      );
    const { name, track } = packStraight(activePack(), gap.length);
    const book = recipeBook();
    const key = await book.add(name, track).catch((error: Error) => {
      throw Error(
        'The gap is ' + fmt(gap.length) + ' mm, and a straight of that length cannot be made. ' + error.message,
      );
    });
    const fresh = await edit((next) => {
      Object.assign(next.sources, book.additions);
      return placeSource(next, book.models, key, gap.from.key);
    }, book.models);
    const joined = !net.open.some((e) => e.key === gap.to.key);
    message(
      joined
        ? 'A straight of ' + fmt(gap.length) + ' mm closes the gap.'
        : 'A straight of ' + fmt(gap.length) + ' mm fills the gap, but its far end does not join. ' +
          (fresh?.text ?? 'The connectors of the two ends do not mate: both are the same end of their pieces. Use clips at these joints, or turn one run around.'),
      !joined,
    );
  }
  // The corners that bring the branch of the selected turnout back parallel.
  async function returnCurve() {
    const n = picked(),
      def = n && recipe(n);
    if (!def || !isTurnout(def.track.params)) throw Error('Select a turnout first.');
    const collection = activePack();
    const found = packReturnCurve(collection, def.track.params);
    // packReturnCurve() found a corner, so there is a pack.
    const book = recipeBook();
    const key = await book.add(
      found.piece.name,
      trackWithProfile(found.piece.track, collection!.profile),
      packRef(collection!, { pieceId: found.piece.id }),
    );
    await edit((next) => {
      Object.assign(next.sources, book.additions);
      return addReturnCurve(next, book.models, n.id, key, found.count);
    }, book.models);
    message(
      found.count + ' × ' + found.piece.name + ' ' + (found.count === 1 ? 'brings' : 'bring') +
        ' the branch back parallel to the main road.',
    );
  }
  // What a row of pit bays is made of in the chosen pack, before it is built.
  function ladderParts() {
    const collection = activePack();
    if (!collection || collection.rules.lanes !== 1)
      throw Error('A pit ladder is built from turnouts, which are single-lane pieces. Choose a single-lane pack.');
    const turnout = structuredClone(
      trackWithProfile(packSpecialTrack(collection, 'turnout'), collection.profile),
    );
    applyTurnoutChoice(turnout.params, { side: hand });
    const stop = trackWithProfile(packSpecialTrack(collection, END_STOP), collection.profile);
    return { collection, turnout, stop };
  }
  // The least spacing that keeps neighbouring bays apart.
  function leastSpacing({ collection, turnout, stop }: ReturnType<typeof ladderParts>, bayLength: number, parallel: boolean) {
    const corner = parallel && returnCurveFor(collection.pieces, turnout.params);
    return ladderSpacing(turnout.params, {
      bayLength,
      stopLength: stop.params.length,
      cornerRadius: corner ? corner.piece.track.params.radius : 0,
    });
  }
  async function ladder({ bays, spacing, bayLength, parallel, garage = '' }: { bays: number; spacing: number; bayLength: number; parallel: boolean; garage?: string }) {
    const parts = ladderParts(),
      { collection, turnout, stop } = parts;
    if (![bays, spacing, bayLength].every(Number.isFinite) || bayLength < 0)
      throw Error('Enter the number of bays, their spacing and the bay length.');
    const length = turnout.params.length;
    if (spacing < length)
      throw Error('The spacing is from one turnout to the next, so it must be at least the length of a turnout: ' + fmt(length) + ' mm.');
    const found = parallel ? packReturnCurve(collection, turnout.params) : null;
    const book = recipeBook();
    const keys: Parameters<typeof pitLadder>[2] = {
      turnout: await book.add('Turnout', turnout, packRef(collection, { special: 'turnout' })),
      stop: await book.add('End stop', stop, packRef(collection, { special: END_STOP })),
    };
    if (found)
      keys.curve = await book.add(
        found.piece.name,
        trackWithProfile(found.piece.track, collection.profile),
        packRef(collection, { pieceId: found.piece.id }),
      );
    const made = async (millimetres: number, what: string, instead: string) => {
      const { name, track } = packStraight(collection, millimetres);
      return book.add(name, track).catch((error: Error) => {
        throw Error(
          'The straight of ' + fmt(millimetres) + ' mm ' + what + ' cannot be made. ' + error.message + ' ' + instead,
        );
      });
    };
    if (bayLength > 0)
      keys.bay = await made(bayLength, 'in each bay', 'Use a longer bay, or a bay length of 0 for an end stop straight after the turnout.');
    const spaced = async (gap: number) => {
      delete keys.spacer;
      if (gap - length > 0.001)
        keys.spacer = await made(
          gap - length,
          'between two turnouts',
          'Use a spacing of ' + fmt(length) + ' mm, with no straight between the turnouts, or a larger one.',
        );
    };
    // The bays of a ladder: its end stops, new in the layout.
    const build = (next: PlannerLayout) => {
      const before = new Set(next.nodes.map((n) => n.id));
      Object.assign(next.sources, book.additions);
      const at = pitLadder(next, book.models, keys, { bays, end: choice.end!, curves: found?.count ?? 0 });
      return { at, stops: next.nodes.filter((n) => !before.has(n.id) && book.models.get(n.source)!.track.params.endStop).map((n) => n.id) };
    };
    // With a garage over each bay: the spacing grows until one fits.
    const home = garage && savedHomes.find((h) => h.id === garage);
    let gap = spacing,
      shallower = false,
      trimmed = false;
    if (home) {
      let fitted = false,
        problem: Error | null = null;
      for (; gap <= spacing + 1500; gap += 50) {
        await spaced(gap);
        try {
          const trial = structuredClone(layout);
          planGarages(trial, book.models, home, build(trial).stops);
          fitted = true;
          break;
        } catch (error) {
          problem = error as Error;
        }
      }
      if (!fitted)
        throw Error(
          'There is no room for a garage over each bay, even with the bays ' + fmt(spacing + 1500) + ' mm apart. ' +
            (problem!.message === 'ladder-overlap' ? 'The bays run into the layout.' : problem!.message),
        );
    } else await spaced(spacing);
    try {
      await edit((next) => {
        const { at, stops } = build(next);
        if (!home) return at;
        const planned = planGarages(next, book.models, home, stops);
        shallower = planned.shallower;
        trimmed = planned.trimmed;
        (next.buildings ??= []).push(...planned.entries);
        return at;
      }, book.models);
    } catch (error) {
      if ((error as Error).message !== 'ladder-overlap') throw error;
      throw Error(
        'The bays would run into each other or into the layout. Use a spacing of at least ' +
          fmt(leastSpacing(parts, bayLength, parallel)) +
          ' mm, shorter bays, or build from an end with more room beside it.',
      );
    }
    message(
      bays + (bays === 1 ? ' pit bay was' : ' pit bays were') + ' added' +
        (home && gap > spacing ? ', ' + fmt(gap) + ' mm apart to leave room for the garages' : '') +
        '. Every piece can still be changed or removed.' +
        (home ? ' ' + garagesSaid(bays, shallower, trimmed) : ''),
    );
  }
  function render(fit = false) {
    if (document.activeElement !== field('name'))
      field('name').value = layout.name;
    for (const k of ['width', 'depth', 'margin'] as const) field(k).value = plate[k] as unknown as string;
    const names = new Map(
      layout.nodes.map((n, i) => [n.id, i + 1 + ' · ' + recipe(n).name]),
    );
    field('end').innerHTML = net.open.length
      ? net.open
          .map(
            (e) =>
              '<option value="' +
              e.key +
              '"' +
              checkedSelect(e.key, choice.end) +
              '>' +
              esc(names.get(e.id)) +
              ' · ' +
              ['A', 'B', 'C', 'D'][e.i] +
              '</option>',
          )
          .join('')
      : '<option>' +
        (layout.nodes.length ? 'Closed layout' : 'First piece') +
        '</option>';
    field('end').disabled = !net.open.length;
    $('.pl-build').hidden = !layout.nodes.length;
    for (const key of ['fill-gap', 'ladder']) $('[data-pl="' + key + '"]').hidden = !net.open.length;
    $('[data-pl="other-end"]').hidden = net.open.length < 2;
    $('.pl-empty').hidden = hasThings() || view.sketching;
    groundShelf();
    activeBtn('plan', viewMode === 'plan');
    activeBtn('solid', viewMode === 'solid');
    $<HTMLButtonElement>('[data-pl="undo"]').disabled = !undo.length;
    $<HTMLButtonElement>('[data-pl="redo"]').disabled = !redo.length;
    const from = net.open.find((e) => e.key === choice.end),
      members = from && connectedRun(net, from.id);
    const others = members ? net.open.filter((e) => !members.has(e.id)) : [];
    $('.pl-join').innerHTML = others.length
      ? sect(
          'Loose pieces of track',
          hint('Moves the run you are building from to another open end.') +
            choose('mate', 'Move it to', others.map((e) => [e.key, names.get(e.id) + ' · ' + ['A', 'B', 'C', 'D'][e.i]]), others[0].key) +
            btn('join', 'Snap them together', 'join', 'secondary wide'),
        )
      : '';
    const quantities = tally(layout, defs),
      count = quantities.reduce((sum, g) => sum + g.count * (g.quantity ?? 1), blocks.length);
    const grouped = new Map<string, number>();
    for (const g of quantities) {
      const label =
        g.role === 'road'
          ? layout.sources[g.source].name +
            slotNote(layout.sources[g.source].track.params, layout.sources[g.source].name) +
            (layout.sources[g.source].track.params.kind === 'curve'
              ? ' · ' + (g.mirror ? 'L' : 'R')
              : isTurnout(layout.sources[g.source].track.params)
                ? ' · ' + (turnoutChoice(layout.sources[g.source].track.params).side === 'left' ? 'L' : 'R')
                : '')
          : g.name.replace(/\s+\d+$/, '');
      grouped.set(label, (grouped.get(label) ?? 0) + g.count * (g.quantity ?? 1));
    }
    // A building is counted as its parts, whole: export cuts them to fit the plate.
    let homeCount = 0;
    for (const entry of layout.buildings ?? []) {
      const parts = buildingLayout(entry.building).parts.length;
      homeCount += parts;
      const label = entry.name + (peggedOf(entry) ? ' · prop' : ' · building');
      grouped.set(label, (grouped.get(label) ?? 0) + parts);
    }
    for (const g of layout.grounds ?? []) {
      const plan = plans.get(g.id),
        pieces = (plan?.pieces?.length ?? 0) + (plan?.fence?.kinds ?? []).reduce((n, k) => n + k.count * fenceFiles(g, k).length, 0);
      homeCount += pieces;
      if (pieces) grouped.set(g.name + ' · ground', (grouped.get(g.name + ' · ground') ?? 0) + pieces);
    }
    for (const r of layout.rocks ?? []) {
      const pieces = rockMade.get(r.id)?.plan.pieces?.length ?? 0;
      homeCount += pieces;
      const called = /rock/i.test(r.name) ? r.name : r.name + ' · rock';
      if (pieces) grouped.set(called, (grouped.get(called) ?? 0) + pieces);
    }
    if (blocks.length)
      grouped.set(
        'Bridge supports',
        (grouped.get('Bridge supports') || 0) + blocks.length,
      );
    const parts = count + homeCount;
    $('[data-pl-sum="tally"]').textContent = parts ? parts + (parts === 1 ? ' part' : ' parts') : '';
    $('[data-pl-sum="plate"]').textContent = fmt(plate.width) + ' × ' + fmt(plate.depth) + ' mm';
    $('.pl-plate-art').innerHTML = plateDrawing(plate);
    $('.pl-tally').innerHTML =
      [...grouped]
        .map(
          ([k, v]) => '<div><span>' + esc(k) + '</span><b>×' + v + '</b></div>',
        )
        .join('') || '<p class="hint">Nothing yet.</p>';
    $('.pl-crossings').innerHTML = hits.length
      ? '<h3>Where track crosses</h3>' +
        hits
          .map(
            (h, i) =>
              '<button type="button" data-cross="' +
              i +
              '">' +
              icon('layers') +
              '<span>' +
              esc(names.get(h.a)) +
              ' / ' +
              esc(names.get(h.b)) +
              '<small>' +
              (h.clearance > 0
                ? fmt(h.clearance) + ' mm headroom'
                : 'Roads overlap at this height') +
              '</small></span></button>',
          )
          .join('')
      : '';
    if (misfits.length)
      $('.pl-crossings').insertAdjacentHTML(
        'beforeend',
        '<h3>Slots out of line</h3>' +
          misfits
            .map(
              (j, i) =>
                '<button type="button" data-misfit="' +
                i +
                '">' +
                icon('join') +
                '<span>' +
                esc(names.get(j.a.id)) +
                ' / ' +
                esc(names.get(j.b.id)) +
                '<small>' +
                esc(j.text) +
                '</small></span></button>',
            )
            .join(''),
      );
    const over = partsOverPlate(quantities);
    onPlate?.(plate, over);
    $('.pl-every').hidden = !layout.nodes.length;
    const low = hits.filter((h) => !(h.clearance > 0)).length;
    const check = (bad: boolean, title: string, text: string, action = '') =>
      '<div class="pl-check' + (bad ? ' warn' : '') + '">' + icon(bad ? 'warning' : 'check') + '<span><b>' + title + '</b><small>' + text + '</small></span>' + action + '</div>';
    $('.pl-ready').innerHTML = layout.nodes.length
      ? sect(
          'Ready to print?',
          (net.open.length
            ? check(true, plural(net.open.length, 'open end'), 'Fine for a test track. A circuit needs to close.', btn('show-ends', 'Show', '', 'secondary'))
            : check(false, 'The loop is closed', 'Every section is joined.')) +
            (misfits.length ? check(true, plural(misfits.length, 'joint') + ' out of line', 'The slots do not meet: see below.') : check(false, 'All slots line up', 'At every joint.')) +
            (low ? check(true, plural(low, 'crossing') + ' too low', 'Two roads run into each other: see below.') : '') +
            check(over > 0, over ? plural(over, 'part') + ' too big for your plate' : 'Every part fits your plate', fmt(plate.width) + ' × ' + fmt(plate.depth) + ' mm', btn('segment', over ? 'Cut them' : 'Check', '', 'secondary')),
        )
      : '';
    const chip = (text: string, warn = false) => '<span' + (warn ? ' class="warn"' : '') + '>' + esc(text) + '</span>';
    const openText = net.open.length
      ? net.open.length + (net.open.length === 1 ? ' open end' : ' open ends')
      : layout.nodes.length
        ? 'Closed layout'
        : '0 open ends';
    const props = (layout.buildings ?? []).filter((b) => peggedOf(b)).length, homes = (layout.buildings?.length ?? 0) - props;
    $('.pl-stats').innerHTML = [
      chip(plural(layout.nodes.length, 'section')),
      chip(count + homeCount + ' printable parts'),
      homes ? chip(plural(homes, 'building')) : '',
      props ? chip(plural(props, 'prop')) : '',
      chip(fmt(totalLength(layout, defs) / 1000) + ' m road'),
      chip(openText, net.open.length > 0),
      misfits.length
        ? chip(misfits.length + (misfits.length === 1 ? ' joint' : ' joints') + ' with slots out of line', true)
        : '',
      over ? chip(over + ' over plate', true) : '',
    ]
      .filter(Boolean)
      .join(' ');
    // The state of the layout, beside its name.
    const pill = $('[data-pl-pill]');
    const state = !layout.nodes.length
      ? ['Empty layout', '']
      : misfits.length || hits.some((h) => !(h.clearance > 0))
        ? ['Check the joints', 'warn']
        : net.open.length
          ? [openText, 'warn']
          : ['Closed loop', 'ok'];
    pill.textContent = state[0];
    pill.className = 'pl-pill ' + state[1];
    // The map after the panel: what it draws of a change starts from the fields.
    panel();
    drawMap(fit);
    void dressGrounds();
  }
  /* ---------- The right panel ---------- */
  // What each field shows without a draft, so a change put back is no change.
  const stands = new Map<string, string>();
  const shown: Shown = (key, now) => {
    stands.set(key, String(now));
    return (draft.get(key) ?? now) as typeof now;
  };
  const drafted = (t: Tab) => [...draft.keys()].filter((key) => TAB_FIELDS[t]?.test(key));
  const clearDraft = (t: Tab) => drafted(t).forEach((key) => draft.delete(key));
  /** The first of the chosen sections that takes these settings: the panel shows what it has. */
  const sample = (takes: (entry: PlannerSource) => boolean) => {
    const first = picked();
    if (first && takes(layout.sources[first.source])) return first;
    const ids = chosenIds();
    return layout.nodes.find((n) => ids.has(n.id) && takes(layout.sources[n.source]));
  };
  /** All sections of the placed pieces these sections belong to. */
  const wholePieces = (ids: Set<string>) => {
    const key = (n: LayoutNode) => JSON.stringify([n.source, n.pose]);
    const keys = new Set(layout.nodes.filter((n) => ids.has(n.id)).map(key));
    return layout.nodes.filter((n) => keys.has(key(n)));
  };
  const packPiece = (ref: PieceRef | undefined) => {
    const owner = packs.find((p) => p.id === ref?.collectionId);
    if (!ref || !owner) return null;
    try {
      const piece = ref.pieceId ? owner.pieces.find((p) => p.id === ref.pieceId) : ref.special ? { name: '', track: packSpecialTrack(owner, ref.special) } : null;
      return piece ? { owner, name: piece.name, track: trackWithProfile(piece.track, owner.profile) } : null;
    } catch {
      return null; // the pack cannot make this piece any more
    }
  };
  /** Whether a section has settings of its own, given in this layout. */
  const changedHere = (entry: PlannerSource) => {
    if (entry.from || entry.borders || entry.own?.length) return true;
    if (entry.own || !entry.ref) return false;
    // From before the layout kept a list: compared with the piece in the pack.
    const piece = packPiece(entry.ref);
    if (!piece) return false;
    const [mine, theirs] = [entry.track.params, piece.track.params] as unknown as Record<string, unknown>[];
    return Object.keys(mine).some((key) => layoutPart(key) && theirs[key] !== undefined && mine[key] !== theirs[key]);
  };
  const chosenText = (n = chosenIds().size) =>
    n === 1 ? 'this section' : scope === 'all' ? 'all ' + n + ' sections' : n + ' sections';
  function sectionTab(n: LayoutNode) {
    const def = recipe(n),
      entry = layout.sources[n.source],
      p = def.track.params,
      ref = entry.ref ?? entry.from,
      home = packPiece(ref),
      several = chosenIds('one').size,
      uses = new Set(layout.nodes.filter((m) => layout.sources[m.source].name === entry.name).map((m) => JSON.stringify([m.source, m.pose]))).size;
    const turn = p.kind === 'curve'
      ? '<div class="field pl-turn"><span>Turns</span><span class="pick pick-words" role="group" aria-label="Turns">' +
        ['left', 'right'].map((side) => '<button type="button" data-pl="turn-' + side + '" aria-pressed="' + (n.pose.flip === (side === 'left')) + '"><span>' + (side === 'left' ? 'Left' : 'Right') + '</span></button>').join('') +
        '</span></div>'
      : '';
    const facts = [
      def.sections.length > 1 ? 'Part ' + (n.index + 1) + ' of ' + def.sections.length : '',
      isTurnout(p) ? 'Branch to the ' + turnoutChoice(p).side + ' · ' + turnoutModeName(turnoutChoice(p).turnoutMode) : '',
      slotNote(p, def.name).replace(' · ', ''),
    ].filter(Boolean);
    const option = (key: 'pack' | 'here', title: string, text: string) =>
      '<button type="button" class="pl-option" data-pl="how-' + key + '" aria-pressed="' + (editHow === key) + '"><i></i><span>' + title + '<small>' + text + '</small></span></button>';
    const linked = Boolean(entry.ref && home);
    return (
      sect(
        'In this layout',
        (facts.length ? '<p class="pl-facts">' + esc(facts.join(' · ')) + '</p>' : '') +
          turn +
          '<div class="pl-acts two">' +
          (p.special?.type === 'chicane' ? btn('reverse', 'Reverse turn', 'reset', 'secondary') : '') +
          btn('duplicate', 'Duplicate', 'plus', 'secondary') +
          btn('remove', several > 1 ? 'Remove ' + several : 'Remove', 'close', 'secondary') +
          '</div>' +
          (p.kind === 'curve' ? btn('fill-here', 'Fit a building in this bend', 'building', 'secondary wide') : ''),
      ) +
      pitPanel(n, def) +
      (isTurnout(p)
        ? sect(
            'Turnout insert',
            choose('turnoutMode', 'Insert', TURNOUT_MODES, shown('turnoutMode', turnoutChoice(p).turnoutMode)) +
              hint(TURNOUT_MODE_HINTS[shown('turnoutMode', turnoutChoice(p).turnoutMode) as keyof typeof TURNOUT_MODE_HINTS] ?? '') +
              hint('The road is the same for all of them, so it can be swapped later. End C is the branch.') +
              (net.open.some((e) => e.key === n.id + ':2')
                ? btn('return-curve', 'Add return curve', 'reset', 'secondary wide') + hint('The branch is open. A return curve turns it back parallel to the main road.')
                : ''),
            { cls: 'pl-turnout' },
          )
        : '') +
      sect(
        'The piece itself',
        '<div class="pl-link"><b>' + esc(entry.name) + '</b><p>' +
          (entry.ref ? (home ? 'From ' + esc(home.owner.name) + '. ' : 'Its pack is no longer in the Library. ') : entry.from ? 'Changed for this layout only. ' : 'It belongs to this layout only. ') +
          'It is used ' + (uses === 1 ? 'once' : uses === 2 ? 'twice' : uses + ' times') + ' here.</p>' +
          (linked
            ? '<b class="pl-how">When I edit it, change it</b>' +
              option('pack', 'Everywhere', entry.ref!.special ? 'In the pack rules, for every piece of the pack.' : 'In the pack, and in every layout that uses it.') +
              option('here', 'Only in this layout', 'The pack stays as it is.')
            : '') +
          btn('edit-piece', 'Edit in Track Set', 'pencil', 'secondary wide') +
          '</div>' +
          (changedHere(entry) && home ? btn('follow', 'Follow the pack again', 'reset', 'secondary wide') : ''),
      )
    );
  }
  const bridgeAt = (id?: string) => spans.find((b) => id !== undefined && b.bridge.nodes.includes(id));
  const chainNow = (ids: readonly string[]): { chain: Chain | null; why: string } => { try { return { chain: chainOf(layout, defs, ids), why: '' }; } catch (e) { return { chain: null, why: (e as Error).message }; } };
  const headroomNote = (under: typeof hits) => (under.length ? sect('Where it crosses', under.map((h) => '<p class="pl-note' + (h.clearance > 0 ? '' : ' warn') + '">' + (h.clearance > 0 ? fmt(h.clearance) + ' mm headroom between the two roads.' : 'The two roads run into each other at this height.') + '</p>').join('')) : '');
  function settingsTab(n: LayoutNode): { html: string; none?: boolean } {
    const none = (text: string) => ({ html: '<p class="pl-note">' + text + '</p>', none: true });
    if (tab === 'section') return { html: sectionTab(n) };
    if (tab === 'height') {
      const under = hits.filter((h) => h.a === n.id || h.b === n.id), bridge = bridgeAt(n.id);
      if (bridge) return { html: bridgePanel(bridge, chainNow(bridge.bridge.nodes).chain, shown) + headroomNote(under) };
      const row = canRamp(n, recipe(n)) || chosenIds().size > 1 ? chainNow([...chosenIds()]) : null;
      return {
        html: heightTab(
          {
            a: n.h[0], b: n.h[1], supports: n.supports, style: supportStyleOf(n), peg: pegSizeOf(n), ramp: canRamp(n, recipe(n)), several: chosenIds().size > 1,
            headroom: headroomNote(under),
          },
          shown,
        ) + (row ? newBridgePanel(row.chain, row.why) : ''),
      };
    }
    if (tab === 'over') {
      const at = sample(isStraight);
      return at ? { html: overPanel(at) } : none('A gantry or a footbridge stands over a straight. Choose a straight on the map.');
    }
    if (tab === 'surface') {
      const at = sample((entry) => takesRoadTexture(entry.track.params));
      return at ? { html: surfaceTab(textureSettings(recipe(at).track.params), shown) } : none('This piece keeps a smooth road. Straights and corners take cobbles.');
    }
    if (tab === 'offroad') {
      const at = sample((entry) => carriesOffroad(entry.track.params, {}));
      return at
        ? { html: offroadTab(offroadFor(offroadSettings(recipe(at).track.params), lieOf(at)), shown) }
        : none('This piece keeps a plain road. Straights and corners take an off-road surface, but not a sloped piece, an end stop or a starting grid.');
    }
    const at = sample(notTurnout);
    if (!at) return none('A turnout takes no borders, barriers, lines or kerbs.');
    const p = recipe(at).track.params;
    if (tab === 'borders') {
      const now = bordersAt(at);
      return { html: bordersTab(now.side === 'none' ? { ...now, ...lastBorders, side: 'none' } : now, shown) };
    }
    if (tab === 'barriers') return { html: barriersTab(barriersAt(p, lieOf(at)), shown) };
    return { html: linesTab(linesAt(p, lieOf(at)), layout.nodes.some((m) => chosenIds().has(m.id) && (layout.sources[m.source].track.params.borderSide ?? 'none') !== 'none'), shown) };
  }
  let lastPanel = '';
  function panel() {
    const form = $<HTMLFormElement>('.pl-selection'),
      home = homeOf(choice.building),
      ground = groundOf(choice.ground),
      rock = rockNow(),
      n = picked();
    for (const [id] of TABS) {
      const button = $<HTMLButtonElement>('[data-pl="tab-' + id + '"]');
      button.disabled = !layout.nodes.length;
      button.setAttribute('aria-pressed', String(Boolean(n) && tab === id));
      button.toggleAttribute('data-draft', Boolean(n) && tab !== id && drafted(id).length > 0);
    }
    // Something else was chosen: the building being fitted is given up.
    if (filling && filling.choice !== choiceNow()) stopFilling();
    $('.pl-overview').hidden = Boolean(home || ground || rock || n || filling);
    form.hidden = !home && !ground && !rock && !n && !filling;
    const scroll = form.querySelector('.property-scroll')?.scrollTop ?? 0,
      active = form.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null,
      focus = active?.dataset.plField ? '[data-pl-field="' + active.dataset.plField + '"]' : active?.dataset.pl ? '[data-pl="' + active.dataset.pl + '"]' : '';
    stands.clear();
    if (filling) form.innerHTML = infillPanel(filling.name, filling.target, filling.settings, filling.now);
    else if (home) form.innerHTML = homePanel(home);
    else if (ground) form.innerHTML = groundPanel(ground, plans.get(ground.id), { hill, prop, filament: filamentNow(), nameOf: (id) => homeOf(id)?.name ?? 'A prop' }, heatOf(ground), groundTab);
    else if (rock) form.innerHTML = rockPanel(rock, levelNow(), rockMade.get(rock.id)?.plan, filamentNow(), rockTab);
    else if (n) {
      const count = chosenIds('one').size,
        entry = layout.sources[n.source],
        { html, none } = settingsTab(n),
        [, title, symbol] = TABS.find(([id]) => id === tab)!;
      const at = layout.nodes.indexOf(n) + 1,
        reach = (key: 'one' | 'alike' | 'all', label: string) => '<button type="button" data-pl="scope-' + key + '" aria-pressed="' + (scope === key) + '"><span>' + label + '</span></button>';
      form.innerHTML =
        '<div class="pl-scope"><div class="pl-who"><h2>' + esc(chosenIds().size > 1 ? chosenIds().size + ' sections' : at + '. ' + entry.name) + '</h2>' + btn('done', 'Done', '', 'secondary') + '</div>' +
        '<div class="pick pick-words" role="group" aria-label="Which sections change">' +
        reach('one', count > 1 ? 'These ' + count : 'This one') + reach('alike', 'All alike · ' + chosenIds('alike').size) + reach('all', 'All · ' + layout.nodes.length) + '</div>' +
        '<p class="scope-state">' +
        (scope !== 'one' || count > 1
          ? 'The blue sections will change.'
          : changedHere(entry)
            ? '<i class="np-dot"></i>Changed here' + (packPiece(entry.ref ?? entry.from) ? '<button type="button" class="link" data-pl="follow">Follow the pack</button>' : '')
            : (entry.ref ? 'Follows the pack. ' : '') + 'Ctrl-click to choose more.') +
        '</p></div><div class="property-title">' + icon(symbol) + title + '</div><div class="property-scroll">' + html + '</div>' +
        (none || (tab === 'section' && !isTurnout(entry.track.params))
          ? ''
          : '<div class="property-commit"><p class="pl-applied" role="status"></p><div class="form-actions">' +
            '<button type="button" class="secondary pl-undo-draft" data-pl="draft-undo" title="Undo changes" aria-label="Undo changes">' + icon('undo') + '</button>' +
            btn('apply', 'Apply to ' + chosenText(tab === 'section' ? chosenThat((s) => isTurnout(s.track.params)) : undefined), '', 'primary') + '</div></div>');
    } else form.innerHTML = '';
    if (!form.hidden) {
      mountFriendlyControls(form);
      syncTextures(form);
    }
    for (const box of $('.pl-inspector').querySelectorAll<HTMLDetailsElement>('details.sect, details.more')) {
      const open = folds.get(foldName(box));
      if (open !== undefined) box.open = open;
    }
    const subject = [home?.id, ground?.id, rock?.id, n?.id, tab, ground && groundTab, rock && rockTab, scope, filling?.name].join();
    const body = form.querySelector('.property-scroll');
    if (body) body.scrollTop = subject === lastPanel ? scroll : 0;
    if (focus && (subject === lastPanel || focus.includes('-tab-'))) {
      const again = form.querySelector<HTMLElement>(focus);
      const choices = again?.matches('select') ? again.closest('label')!.nextElementSibling : null;
      (choices?.matches('.pick') ? choices.querySelector<HTMLElement>('[aria-pressed="true"]') : again)?.focus({ preventScroll: true });
    }
    lastPanel = subject;
    commitBar();
  }
  const foldName = (box: HTMLElement) => (box.closest('.pl-selection') ? (filling ? 'filling' : homeOf(choice.building) ? 'home' : groundOf(choice.ground) ? 'ground-' + groundTab : rockNow() ? 'rock-' + rockTab : tab) : 'layout') + '/' + (box.querySelector('summary > span')?.textContent ?? '');
  function commitBar() {
    const apply = host.querySelector<HTMLButtonElement>('[data-pl="apply"]');
    if (!apply) return;
    const changed = drafted(tab).length > 0;
    // Several sections may differ from the one shown: they can all be made like it.
    apply.disabled = !changed && chosenIds().size < 2;
    $<HTMLButtonElement>('[data-pl="draft-undo"]').disabled = !changed;
    $('.pl-applied').innerHTML = applied && !changed ? icon('check') + esc(applied) : '';
  }
  /** A field of the right panel was changed: kept until it is applied, and shown on the map. */
  function keepDraft(input: HTMLInputElement | HTMLSelectElement) {
    const key = input.dataset.plField;
    if (!key || isGroundField(key) || isRockField(key) || isHillField(key) || isPropField(key) || !input.closest('.pl-selection') || !(TABS.some(([t]) => TAB_FIELDS[t]?.test(key)) || key === 'pitHome')) return false;
    const value = input.type === 'checkbox' ? (input as HTMLInputElement).checked : input.value;
    if (stands.get(key) === String(value)) draft.delete(key);
    else draft.set(key, value);
    applied = '';
    return true;
  }
  async function apply() {
    const before = layout,
      at = tab,
      text = chosenText(at === 'section' ? chosenThat((s) => isTurnout(s.track.params)) : undefined);
    await perform(APPLY_KEYS[at]);
    clearDraft(at);
    applied = layout === before ? 'It was like this already.' : 'Applied to ' + text + '.';
    render();
  }
  // What lies along each section on the map: its lines and kerbs, which are
  // paint, and for the chosen sections what the panel would make of them.
  const edgeCache = new Map<string, { key: string; edges: ReturnType<typeof roadEdges> }>();
  function drafts(): DraftMarks {
    const out: DraftMarks = new Map(),
      chosen = chosenIds(),
      ways = lies(),
      text = (key: string, now: string) => String(draft.get(key) ?? now),
      live = new Set<string>();
    const touched = { borders: drafted('borders').length > 0, barriers: drafted('barriers').length > 0 };
    for (const n of layout.nodes) {
      const def = recipe(n),
        p = def.track.params,
        lie = lieOf(n, ways),
        inHand = chosen.has(n.id) && notTurnout(layout.sources[n.source]);
      const lines = linesAt(p, lie),
        wide: Partial<Record<RoadSide, [number, number]>> = {},
        marks: Marks = {};
      live.add(n.id);
      const border = bordersOf(p, n.pose.flip, lie.way, layout.sources[n.source].borders);
      if (inHand && touched.borders) {
        const [width, middle] = ['borderWidth', 'borderMiddle'].map((key) => Number(draft.get(key) ?? stands.get(key) ?? border.width));
        if (width > 0 && middle > 0)
          for (const side of bothSides(text('borderSide', stands.get('borderSide') ?? border.side))) wide[side] = [width, p.kind === 'curve' && !p.special ? middle : width];
      } else for (const side of bothSides(border.side)) wide[side] = [border.width, border.middle];
      const line = bothSides(inHand ? text('lineRoad', lines.lineRoad) : lines.lineRoad),
        kerb = bothSides(inHand ? text('kerbRoad', lines.kerbRoad) : lines.kerbRoad);
      for (const side of ['left', 'right'] as const) {
        const m: SideMarks = {};
        if (inHand && touched.borders && wide[side]) m.border = wide[side];
        if (line.includes(side)) m.line = true;
        if (kerb.includes(side)) m.kerb = true;
        if (inHand && touched.barriers && text(side + 'Kind', stands.get(side + 'Kind') ?? 'none') !== 'none') m.barrier = (wide[side]?.[0] ?? 0) + 4;
        if (Object.keys(m).length) marks[lie.way < 0 ? turned(side) : side] = m;
      }
      const hides = (inHand && touched.borders ? ' new-borders' : '') + (inHand && touched.barriers ? ' new-barriers' : '');
      if (!Object.keys(marks).length && !hides) continue;
      const key = JSON.stringify([n.source, n.index, n.pose]);
      let known = edgeCache.get(n.id);
      if (known?.key !== key) edgeCache.set(n.id, (known = { key, edges: roadEdges(n, def) }));
      out.set(n.id, { hides, svg: known.edges ? marksSvg(known.edges, marks) : '' });
    }
    for (const id of edgeCache.keys()) if (!live.has(id)) edgeCache.delete(id);
    return out;
  }
  function drawMap(fit = false) {
    const n = picked();
    view.draw(
      {
        rows,
        ends: net.open,
        chosen: choice.end,
        selected: n?.id,
        defs,
        blocks,
        blocked: misfits,
        marked: new Set([...chosenIds()].filter((id) => id !== n?.id)),
        drafts: drafts(),
        buildings: layout.buildings ?? [],
        building: homeOf(choice.building)?.id ?? null,
        homes: viewMode === 'solid' ? homes() : [],
        grounds: (layout.grounds ?? []).map((g) => {
          const plan = plans.get(g.id),
            made = plan && !plan.error ? plan : { outline: [], pieces: [], plugs: [], ledge: [], wires: [], fence: undefined };
          return { id: g.id, name: g.name, outline: made.outline, pieces: made.pieces, plugs: made.plugs, ledge: made.ledge, wires: made.wires, hole: g.plugSize, fence: fenceLines(made.fence), heat: heatOf(g), ...(hasCorners(g) && { points: g.points, curved: g.curved, corner: g.corner }) };
        }),
        ground: groundOf(choice.ground)?.id ?? null,
        groundParts: viewMode === 'solid' ? [...(layout.grounds ?? []).flatMap((g) => groundParts.get(g.id)?.parts ?? []), ...[...rockMade.values()].flatMap((m) => m.parts)] : [],
        rocks: (layout.rocks ?? []).map((r) => ({ id: r.id, name: r.name, levels: rockMade.get(r.id)?.plan.levels ?? [], pieces: rockMade.get(r.id)?.plan.pieces ?? [] })),
        rock: rockNow()?.id ?? null,
        area: rockNow()?.levels[levelNow()] ?? null,
      },
      fit,
    );
    brushOn();
  }
  // Opens a section button's settings; with nothing chosen, for the whole layout.
  function openTab(next: Tab, everything = false) {
    if (!layout.nodes.length) return message('Place a track piece first.');
    if (everything || !picked()) {
      marked = new Set();
      forget();
      choice = { selected: selected()?.id ?? layout.nodes.at(-1)!.id, picked: true, end: choice.end };
      scope = everything || ['borders', 'barriers', 'lines', 'surface', 'offroad'].includes(next) ? 'all' : 'one';
    }
    tab = next;
    applied = '';
    render();
  }
  /* ---------- The link with Track Set and Buildings ---------- */
  async function editPiece() {
    const n = picked();
    if (!n) return;
    const entry = layout.sources[n.source];
    if (entry.ref && packPiece(entry.ref) && editHow === 'pack')
      return onEdit?.(entry.ref.pieceId ? { kind: 'piece', collectionId: entry.ref.collectionId, pieceId: entry.ref.pieceId } : { kind: 'rules', collectionId: entry.ref.collectionId });
    // A copy: these sections get it, those that are the same piece now.
    const ids = new Set(wholePieces(chosenIds()).filter((m) => m.source === n.source).map((m) => m.id));
    return onEdit?.({
      kind: 'copy',
      name: entry.ref ? entry.name + ' (this layout)' : entry.name,
      track: structuredClone(entry.track),
      layout: layout.name,
      done: (name, track) => run(() => takeCopy(ids, name, track)),
    });
  }
  async function takeCopy(ids: Set<string>, name: string, edited: LibraryTrack) {
    const nodes = layout.nodes.filter((n) => ids.has(n.id));
    if (!nodes.length) throw Error('The section you edited is no longer in this layout. The piece is still open in Track Set.');
    const entry = layout.sources[nodes[0].source],
      track = structuredClone(edited);
    // Its cuts stay as placed, so every section keeps its place.
    track.params.segments = entry.track.params.segments;
    track.params.borderSegments = entry.track.params.borderSegments;
    message('Putting the piece back in the layout…');
    const def = await build(track, false);
    if (JSON.stringify(def.track) === JSON.stringify(entry.track)) return message('The piece was not changed.');
    if (def.sections.length !== defs.get(nodes[0].source)!.sections.length) throw Error('The piece now has another number of parts, so it cannot take the place of the old one. It is still open in Track Set.');
    const key = 's' + ++serial,
      open = net.open.length,
      { ref, bed: _bed, borders, own: _own, ...rest } = entry,
      from = ref ?? entry.from;
    // Borders set in the layout keep their side of the road, unless they were changed in Track Set.
    const paramsNow = def.track.params as unknown as Record<string, unknown>,
      paramsWere = entry.track.params as unknown as Record<string, unknown>,
      kept = borders && BORDER_LAYOUT_KEYS.every((k) => JSON.stringify(paramsNow[k]) === JSON.stringify(paramsWere[k]));
    await edit((next) => {
      next.sources[key] = { ...rest, name, track: def.track, ...(from && { from }), ...(kept && { borders }) };
      for (const n of next.nodes) if (ids.has(n.id)) n.source = key;
    }, new Map(defs).set(key, { ...def, name }));
    const loose = net.open.length > open;
    message(
      'Your change is on ' + (new Set(nodes.map((n) => JSON.stringify(n.pose))).size === 1 ? 'this piece' : 'these pieces') + ', in this layout only.' +
        (loose ? ' It has another size or shape now, so it no longer meets the track beside it.' : ''),
      loose,
    );
  }
  // The pack's piece again, in place of what the layout made of it.
  async function followAgain() {
    const nodes = wholePieces(chosenIds()).filter((n) => changedHere(layout.sources[n.source]));
    const models = new Map(defs),
      additions: Record<string, PlannerSource> = {},
      swaps = new Map<string, string>();
    message('Following the pack…');
    for (const key of new Set(nodes.map((n) => n.source))) {
      const entry = layout.sources[key],
        ref = entry.ref ?? entry.from,
        piece = packPiece(ref);
      if (!ref || !piece) continue;
      const track = structuredClone(piece.track);
      if (isTurnout(track.params) && isTurnout(entry.track.params)) applyTurnoutChoice(track.params, turnoutChoice(entry.track.params));
      track.params.segments = entry.track.params.segments;
      track.params.borderSegments = entry.track.params.borderSegments;
      const def = await build(track, false);
      if (def.sections.length !== defs.get(key)!.sections.length) throw Error('The piece in the pack is divided in another way now. Remove this section and place the piece again.');
      const name = piece.name || entry.name.replace(/ \(this layout\)$/, ''),
        next = 's' + ++serial;
      models.set(next, { ...def, name });
      additions[next] = { name, track: def.track, ref: { ...ref, revision: piece.owner.revision }, own: [] };
      swaps.set(key, next);
    }
    if (!swaps.size) throw Error('This piece is no longer in its pack.');
    const ids = new Set(nodes.map((n) => n.id));
    forget();
    await edit((next) => {
      Object.assign(next.sources, additions);
      for (const n of next.nodes) if (ids.has(n.id) && swaps.has(n.source)) n.source = swaps.get(n.source)!;
    }, models);
    message('Following the pack again.');
  }
  // Under a gantry over a straight: a warning when the cars would not fit.
  function overLow(entry: LayoutBuilding) {
    const head = headroomOver(entry, rows, drivenTop);
    const car = carRoom(entry.building);
    return head && head.room < car.over
      ? '<p class="pl-note warn" data-pl-headroom>Too low for the cars: ' + fmt(Math.max(0, head.room)) + ' mm above the road; a 1:' + car.scale + ' car needs ' + fmt(car.over) + ' mm. Give it more room: click the straight, then Over the track.</p>'
      : '';
  }
  /** Every slot of the track on the plan. */
  const slotsOnPlan = () => rows.flatMap((r) => r.def.sections[r.n.index].lanes.map((line) => line.map((p) => xyOf(r.n.pose, p))));
  // How the cars get through the passage of a building over the track, and what to change where they do not.
  function throughNote(t: ThroughPassage, car: ReturnType<typeof carRoom>, low: boolean, narrow: boolean) {
    const p = (text: string, warn: boolean) => '<p class="pl-note' + (warn ? ' warn' : '') + '" data-pl-headroom>' + text + '</p>';
    if (!low && !narrow) return p('It spans the track, ' + fmt(t.over) + ' mm clear above the road over the cars, and ' + fmt(t.beside) + ' mm from the outside slot to the wall of its passage. A 1:' + car.scale + ' car needs ' + fmt(car.over) + ' and ' + fmt(car.beside) + ' mm.', false);
    return (
      (low ? p('Too low for the cars: ' + fmt(Math.max(0, t.over)) + ' mm above the road over the outside car; a 1:' + car.scale + ' car needs ' + fmt(car.over) + ' mm. Edit it in Buildings and make its passage at least ' + fmt(t.height) + ' mm high' + (narrow && !t.centred ? ' and ' + fmt(t.width) + ' mm wide' : '') + '.', true) : '') +
      (narrow ? p('Too narrow for the cars: ' + fmt(t.beside) + ' mm from the outside slot to the wall of its passage; a 1:' + car.scale + ' car needs ' + fmt(car.beside) + ' mm. ' + (t.centred ? 'The passage is wide enough: press Along the track to set the road in its middle.' : 'Edit it in Buildings and make its passage at least ' + fmt(t.width) + ' mm wide.'), true) : '')
    );
  }
  // The right panel for a building in the layout: where it stands, and its height.
  function homePanel(entry: LayoutBuilding) {
    const b = entry.building as AnyBuilding & BuildingFacts,
      pits = b.kind === 'pitmodule' || b.kind === 'pitbays',
      // Anything but a garage or a pit building: no storeys to count, no doorstep to level.
      stand = b.kind !== 'garage' && !pits,
      storeys = stand || pits ? 0 : b.upper.length + 1;
    const frame = (about: string, body: string) =>
      '<div class="pl-scope"><div class="pl-who"><h2>' + esc(entry.name) + '</h2>' + btn('done', 'Done', '', 'secondary') + '</div><p class="scope-state">Building · ' + about + '</p></div><div class="property-scroll">' + body +
      sect('Building', '<div class="pl-acts">' + btn('b-edit', 'Edit in Buildings', 'pencil', 'secondary') + btn('remove', 'Remove from the layout', 'close', 'secondary') + '</div>' + hint('Changes are for this layout only, not for the one in your Library.')) + '</div>';
    const note = (text: string, warn = false, extra = '') => '<p class="pl-note' + (warn ? ' warn' : '') + '"' + extra + '>' + text + '</p>';
    if (entry.over)
      return frame(
        esc(sizeText(b)) + ' · over a straight',
        sect('Place', note('It spans the straight, ' + fmt(roomUnder(entry)) + ' mm above the road, its ' + (b.type === 'bridge' ? 'staircases' : 'legs') + ' beside the track. It moves with the straight, and takes its width.') + overLow(entry), { cls: 'pl-home-place' }),
      );
    if (entry.bay)
      return frame(
        fmt(b.width) + ' × ' + fmt(b.depth) + ' mm · over a pit bay',
        sect(
          'Place',
          note('The track runs in through its open door, ' + fmt(b.doorWidth) + ' mm wide, to the end stop. It moves with the bay.') +
            (overlap(entry, trackLoops()) > 0.5 ? note('Its base now stands on the track: the bay runs straight for less than the depth of the garage. Remove it, or make the bay longer.', true) : ''),
          { cls: 'pl-home-place' },
        ),
      );
    const onTrack = overlap(entry, trackLoops()) > 0.5;
    const pegs = peggedOf(entry), stood = pegs && (layout.grounds ?? []).find((g) => plans.get(g.id)?.stands?.some((s) => s.id === entry.id));
    // Over the track on legs, towers or an arch: the headroom for the cars under it.
    const head = onTrack ? null : headroomOver(entry, rows, drivenTop);
    const car = carRoom(entry.building);
    // Through a passage: the room over and beside the cars themselves, not at the edge of the borders.
    const through = head && carsThrough(entry, slotsOnPlan(), head.road), narrow = through && through.beside < car.beside - 0.05;
    const low = through ? through.over < car.over - 0.05 : head && head.room < car.over;
    const road = roadBeside(entry);
    const level = stand || (road !== null && Math.abs(road - b.baseHeight) < 0.05);
    const [lo, hi] = BUILDING_LIMITS.baseHeight;
    const degrees = Math.round((((entry.pose.a * 180) / Math.PI) % 360 + 360) % 360 * 10) / 10;
    return frame(
      stand || pits ? esc(sizeText(b)) : fmt(b.width) + ' × ' + fmt(b.depth) + ' mm · ' + (storeys === 1 ? 'one storey' : storeys + ' storeys'),
      sect(
        'Place',
        (head
          ? through ? throughNote(through, car, Boolean(low), Boolean(narrow)) : note(
              low
                ? 'Too low for the cars: over the track its underside is only ' + fmt(Math.max(0, head.room)) + ' mm above the road; a 1:' + car.scale + ' car needs ' + fmt(car.over) + ' mm. Make it higher, or move it so the track runs where it is higher.'
                : 'It spans the track, ' + fmt(head.room) + ' mm clear above the road at its lowest over it; a 1:' + car.scale + ' car needs ' + fmt(car.over) + ' mm.',
              Boolean(low),
              ' data-pl-headroom',
            )
          : pegs
            ? note(stood ? 'It stands in ' + esc(stood.name) + ' on its pegs. The ground has the holes for them.' : missOf(entry.id) || 'It has pegs. Put it on a ground and that gets the holes for them.', !stood && !!missOf(entry.id), ' data-pl-pegs')
            : hint('Drag it on the map: near the track, it stands along the border. Or type where it goes.')) +
          num('homeX', 'Across', Math.round(entry.pose.x * 10) / 10) +
          num('homeY', 'Up', Math.round(entry.pose.y * 10) / 10) +
          num('homeA', 'Facing', degrees, '°') +
          btn('b-place', 'Put it there', 'check', 'secondary wide') +
          '<div class="pl-acts two">' + btn('b-turn', 'Turn 90°', 'reset', 'secondary') + btn('b-snap', 'Along the track', 'join', 'secondary') + '</div>',
        { cls: 'pl-home-place', note: onTrack ? 'On the track' : head ? (low ? 'Too low for the cars' : narrow ? 'Too narrow for the cars' : 'Over the track') : 'Clear of the track', warn: onTrack || Boolean(low || narrow) },
      ) +
        (b.kind === 'walkway' && !b.towers ? joinPanel() : '') +
        (canBend(entry.building) ? bendPanel(entry.building) : '') +
        (stand || head
          ? ''
          : sect(
              'Height',
              note(
                road === null
                  ? 'No track beside its front.'
                  : level
                    ? 'The doorstep is level with the road beside it, ' + fmt(road) + ' mm above the table.'
                    : 'The road beside it is ' + fmt(road) + ' mm above the table; the base is ' + fmt(b.baseHeight) + ' mm.',
              ) + (road !== null && !level && road >= lo && road <= hi ? btn('b-level', 'Level with the road', 'check', 'secondary wide') : ''),
              { cls: 'pl-home-height', note: 'Base ' + fmt(b.baseHeight) + ' mm', warn: road !== null && !level },
            )),
    );
  }
  // A building bent to the corner beside it.
  function bendPanel(b: AnyBuilding) {
    const curve = shapeOf(b).curve;
    return sect(
      'Bend',
      num('bendAngle', 'How much of the bend', '', '°', { min: 5, max: 180, placeholder: 'All' }) +
        btn('b-bend', 'Fit to this bend', 'join', 'secondary wide') +
        hint('Curves it round the bend beside its front, 1 mm from the border, on the outside or the inside.' + (b.kind === 'bench' ? ' It takes as many benches as there is room for, 8 at most.' : b.kind === 'rockgallery' ? ' Its rock runs along the border.' : '')),
      { cls: 'pl-home-bend', note: curve ? 'Curved, ' + fmt((curve.angle * 180) / Math.PI) + '°' : 'Straight' },
    );
  }
  // A walkway between two buildings of the layout: which two, at which floor.
  function joinPanel() {
    const options = joinOptions((layout.buildings ?? []).filter((e) => e.id !== choice.building));
    return sect(
      'Join two buildings',
      (options.length
        ? choose('join', 'Between', options.map((o) => [o.a + '|' + o.b + '|' + o.z, o.label]), '') + btn('b-join', 'Join them', 'join', 'secondary wide')
        : '') +
        hint(
          options.length
            ? 'The walkway runs straight from wall to wall, its deck at their floor, without legs. Give each building a door there on the Buildings page.'
            : 'Place two buildings with a floor at the same height: a storey above the ground floor, or the top of a base on a stand.',
        ),
      { cls: 'pl-home-join', note: options.length ? plural(options.length, 'way') : 'None' },
    );
  }
  // The buildings saved in the Library, to place in the layout.
  function homeList() {
    const picture = (h: SavedBuilding) => {
      try {
        const { base, storeys } = planShapes({ id: '', name: h.name, building: h.building, pose: { x: 0, y: 0, a: 0 } } as LayoutBuilding);
        const xs = base.map(([x]) => x),
          ys = base.map(([, y]) => -y),
          [x, y] = [Math.min(...xs), Math.min(...ys)],
          [w, d] = [Math.max(...xs) - x, Math.max(...ys) - y],
          pad = Math.max(w, d) * 0.06;
        const loop = (cls: string, points: readonly (readonly number[])[]) => '<polygon class="' + cls + '" points="' + points.map(([a, b]) => fixed(a) + ',' + fixed(-b)).join(' ') + '"/>';
        return '<svg class="pl-home-thumb" aria-hidden="true" viewBox="' + [x - pad, y - pad, w + 2 * pad, d + 2 * pad].map(fixed).join(' ') + '">' + loop('pm-building-base', base) + storeys.map((s) => loop('pm-building-storey', s)).join('') + '</svg>';
      } catch {
        return icon('building'); // it says what is wrong with it when it is placed
      }
    };
    $('.pl-homes').innerHTML = infillList(bends, loops, filling?.target ?? null, !!layout.nodes.length) + (savedHomes.length
      ? '<div class="pack-group"><h3><span>Saved in your Library</span><span>' + savedHomes.length + '</span></h3>' +
        savedHomes
          .map(
            (h) =>
              '<button type="button" class="pack-piece" data-home="' + esc(h.id) + '" title="Add to the layout">' + picture(h) +
              '<span><b>' + esc(h.name) + '</b><small>' + esc(sizeText(h.building)) + '</small></span>' + icon('plus') + '</button>',
          )
          .join('') +
        '</div>'
      : '<p class="pl-note">No buildings yet. Make one and save it to the Library: it appears here, ready to place beside the track.</p>');
  }
  // Rebuilds the linked pieces of a layout whose pack changed since they were
  // placed. Their print segments stay as placed, so every section keeps its
  // place in the layout.
  async function followPacks(data: PlannerLayout) {
    const linked = Object.values(data.sources).filter(
      (s) => s.ref?.pieceId || s.ref?.special,
    );
    if (!linked.length) return { data, changed: 0, missing: 0 };
    const list = packs.length ? packs : await (await openTrackLibrary()).list();
    const next = structuredClone(data);
    let changed = 0,
      missing = 0,
      failed = 0;
    for (const source of Object.values(next.sources)) {
      if (!source.ref?.pieceId && !source.ref?.special) continue;
      const owner = list.find((p) => p.id === source.ref!.collectionId);
      if (owner && owner.revision === source.ref.revision) continue;
      // A piece that cannot follow its pack (e.g. a two-lane hairpin after the
      // pack went to four lanes) keeps the layout's own copy; the rest follow.
      try {
        const piece = source.ref!.pieceId
          ? owner?.pieces.find((p) => p.id === source.ref!.pieceId)
          : owner && {
              name: source.name,
              track: packSpecialTrack(owner, source.ref!.special!),
            };
        if (!piece) {
          missing++;
          continue;
        }
        // A piece was found, so its pack was.
        const track = trackWithProfile(piece.track, owner!.profile);
        if (source.ref!.special && track.params.special)
          track.params.special = {
            ...track.params.special,
            ...source.track.params.special,
          };
        // A saved turnout follows its pack, but keeps the side and the
        // insert it was given in this layout.
        else if (isTurnout(track.params) && isTurnout(source.track.params))
          applyTurnoutChoice(track.params, turnoutChoice(source.track.params));
        track.params.segments = source.track.params.segments;
        track.params.borderSegments = source.track.params.borderSegments;
        // Borders set in the layout stay with it too, once they were set here.
        if (source.borders)
          applyBorderChange(
            track.params,
            Object.fromEntries(BORDER_LAYOUT_KEYS.map((name) => [name, (source.track.params as unknown as Record<string, unknown>)[name]])),
          );
        // Barriers and markings set in the layout stay with the layout.
        for (const key of Object.keys(source.track.params)) {
          const part = layoutPart(key);
          if (part && (source.own?.includes(part) ?? true)) (track.params as unknown as Record<string, unknown>)[key] = (source.track.params as unknown as Record<string, unknown>)[key];
        }
        const def = await build(track, false);
        source.track = def.track;
        delete source.bed;
        source.name = piece.name;
        source.ref = { ...source.ref!, revision: owner!.revision };
        changed++;
      } catch {
        failed++;
      }
    }
    return { data: next, changed, missing, failed };
  }
  // The pieces of a SlotForge Circuit track, each cut to the plate and laid
  // where Circuit has it. The layout that was open is one Undo away.
  async function openCircuit(name: string, pieces: CircuitPieces) {
    const before: Step | null = layout.nodes.length || layout.buildings?.length ? { data: layout, choice } : null;
    const next: PlannerLayout = { ...newLayout(), name },
      skipped = [...pieces.skipped],
      counts: number[] = [];
    const lost = new Map<string, string>();
    for (const [i, { name: title, track, borders, instead = [] }] of pieces.sources.entries()) {
      message('Fitting “' + title + '” to the print plate, ' + (i + 1) + ' of ' + pieces.sources.length + '…');
      try {
        let made: { piece: BuiltPiece; borders?: BorderMark } | undefined, why = '';
        // A piece that cannot be made with its borders or its crossover still gets its road.
        for (const { without, ...own } of [{ track, borders, without: '' }, ...instead]) {
          try {
            made = { piece: await build(own.track, true), borders: own.borders };
            if (without) lost.set(title, '“' + title + '”: ' + without + '. ' + why);
            break;
          } catch (err) {
            if (/cancelled|timed out|worker/i.test((err as Error).message)) throw err;
            why ||= (err as Error).message;
          }
        }
        if (!made) throw Error(why);
        next.sources['s' + (i + 1)] = { name: title, track: made.piece.track, ...(made.borders && { borders: made.borders }) };
        counts[i] = made.piece.sections.length;
      } catch (err) {
        skipped.push({ name: title + ': ' + (err as Error).message.replace(/\.$/, ''), count: pieces.placements.filter((p) => p.source === i).length });
      }
    }
    let placed = 0,
      bordered = 0;
    for (const { source, pose, h } of pieces.placements) {
      const count = counts[source];
      if (!count) continue;
      placed++;
      if (next.sources['s' + (source + 1)].borders) bordered++;
      for (let index = 0; index < count; index++) {
        const at = (k: number) => Number((h[0] + ((h[1] - h[0]) * k) / count).toFixed(4));
        const lift: [number, number] = [at(index), at(index + 1)];
        next.nodes.push({ id: crypto.randomUUID(), source: 's' + (source + 1), index, pose: { ...pose }, h: lift, supports: Math.max(...lift) > 0 ? 1 : 0 });
      }
    }
    if (!placed) throw Error('None of the pieces in this Circuit file could be made here: ' + skippedText(skipped) + '.');
    if (next.nodes.length > 1500) throw Error('Cut to this print plate, this track has more than the 1,500 parts a layout can hold. Set a larger plate, or bring the track in as two files.');
    let bare = false;
    try {
      await loadFile(next);
    } catch (err) {
      // A support may have no room beside the road below it: they can be set by hand.
      if (!next.nodes.some((n) => n.supports)) throw err;
      for (const n of next.nodes) n.supports = 0;
      bare = true;
      await loadFile(next);
    }
    if (before) undo = [before];
    render();
    message(
      [
        'Opened “' + name + '” from Circuit: ' + placed + (placed === 1 ? ' piece' : ' pieces') + (bordered ? ', ' + bordered + ' with borders.' : '.'),
        skipped.length ? 'Left out: ' + skippedText(skipped) + '.' : '',
        bare ? 'Its raised pieces have no supports yet.' : '',
        ...lost.values(),
        ...pieces.notes,
      ]
        .filter(Boolean)
        .join(' '),
    );
  }
  // any: a layout file, or the saved layout, checked by validateLayout()
  async function loadFile(data: any, remember = true, already: Awaited<ReturnType<typeof followPacks>> | null = null) {
    validateLayout(data);
    // show() may already have followed the packs; keep its counts for the message.
    const followed = already ?? (await followPacks(data));
    data = followed.data;
    const savedPlate = plate;
    if (data.plate) {
      const { width, depth, margin } = data.plate;
      if (
        ![width, depth, margin].every(Number.isFinite) ||
        Math.min(width, depth) <= 2 * margin ||
        margin < 0 ||
        width > 5000 ||
        depth > 5000
      )
        throw Error('Invalid layout print plate.');
      plate = { width, depth, margin };
    }
    try {
      const models = await rebuildLayout(data),
        computed = await calculate(data, models);
      undo = [];
      redo = [];
      forget();
      serial = Math.max(
        serial,
        0,
        ...Object.keys(data.sources).map((k) => Number(k.slice(1))),
      );
      adopt(data, models, computed);
      warmUp();
      if (remember || followed.changed) persist();
      if (followed.changed || followed.missing || followed.failed)
        message(
          [
            followed.changed
              ? 'The pack changed since this layout was planned: ' +
                followed.changed +
                (followed.changed === 1 ? ' piece was' : ' pieces were') +
                ' rebuilt with its current rules.'
              : '',
            followed.missing
              ? followed.missing +
                (followed.missing === 1 ? ' piece is' : ' pieces are') +
                ' no longer in the pack; the layout keeps its own copy.'
              : '',
            followed.failed
              ? followed.failed +
                (followed.failed === 1 ? ' piece does' : ' pieces do') +
                ' not fit the pack’s new rules; the layout keeps its own copy.'
              : '',
          ]
            .filter(Boolean)
            .join(' '),
        );
    } catch (err) {
      plate = savedPlate;
      throw err;
    }
  }
  async function show() {
    if (!plateSet) {
      plate = { ...current().plate };
      plateSet = true;
    }
    const library = await openTrackLibrary();
    packs = await library.list();
    if (!packs.some((p) => p.id === pack)) pack = packs[0]?.id;
    try {
      savedHomes = await library.buildings();
    } catch {
      savedHomes = [];
    }
    homeList();
    // Coming back after Apply to collection: follow the pack now.
    if (loaded && layout.nodes.length) {
      const followed = await followPacks(snapshot(layout));
      if (followed.changed) await loadFile(followed.data, true, followed);
    }
    catalog();
    if (!loaded) {
      // Opening the saved layout counts as busy, so a click on a piece waits
      // instead of building on the empty layout at the same time.
      busy = true;
      host.setAttribute('aria-busy', 'true');
      try {
        const prior = await storage();
        if (prior)
          try {
            await loadFile(prior, false);
          } catch (e) {
            // Keep the layout that did not open before an edit replaces it.
            await storage(prior, unopenedKey).catch(() => {});
            message(
              (e as Error).message +
                ' A copy of the saved layout is kept; the Planner opens it again the next time it starts with an empty layout.',
              true,
            );
          }
        loaded = true;
      } finally {
        busy = false;
        host.removeAttribute('aria-busy');
      }
    } else if (!layout.nodes.length) {
      // A layout kept after it failed to open: try it while nothing would be lost.
      const kept = await storage(undefined, unopenedKey).catch(() => null);
      if (kept)
        try {
          await loadFile(kept);
          await storage(null, unopenedKey);
        } catch {
          // Still not openable; it stays kept.
        }
    }
    render(true);
  }
  const save = () =>
    download(
      cleanName(layout.name) + '.slotplan',
      JSON.stringify({ ...snapshot(layout), plate }, null, 2),
      'application/json',
    );
  async function saveToLibrary() {
    if (!layout.nodes.length)
      throw Error('Place a track piece before saving the layout.');
    const store = await openTrackLibrary();
    const data = { ...snapshot(layout), plate };
    const ref = Object.values(data.sources).find((s) => s.ref)?.ref;
    const id = await store.saveLayout({
      id: layout.libraryId,
      name: layout.name.trim() || 'Untitled layout',
      collectionId: ref?.collectionId ?? pack ?? null,
      data,
    });
    layout.libraryId = id;
    persist();
    message('Layout saved to the Library.');
  }
  function exportDialog() {
    if (!layout.nodes.length) throw Error('Place a track piece before exporting.');
    host.insertAdjacentHTML('beforeend', EXPORT_DIALOG);
    const dialog = $<HTMLDialogElement>('.pl-export');
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    const all = rows.flatMap((r) => r.polys.flat()),
      span = (i: number) => Math.max(...rows.map((r) => r.bounds[i + 2])) - Math.min(...rows.map((r) => r.bounds[i])),
      note = dialog.querySelector('.pl-segment-note')!,
      { fits } = fitPlate(all, plate.width, plate.depth, plate.margin);
    note.textContent = fmt(span(0)) + ' × ' + fmt(span(1)) + ' mm. ' + (fits ? 'It fits' : 'It does not fit') + ' your ' + fmt(plate.width) + ' × ' + fmt(plate.depth) + ' mm plate.';
    note.classList.toggle('warn', !fits);
    dialog.showModal();
  }
  async function exportWhole(solid: boolean) {
    message('Making the whole track in one piece…');
    const { sources, nodes } = snapshot(layout),
      made: { bytes: Uint8Array; size: number[]; loose: number } = await call('plannerWhole', { sources, nodes, solid });
    download(cleanName(layout.name) + '-whole-track.stl', made.bytes, 'model/stl');
    message(
      'Exported the whole track: ' + made.size.map((v) => fmt(v)).join(' × ') + ' mm.' +
        (made.loose > 1 ? ' It has ' + made.loose + ' separate parts, because not all of the track joins up.' : ''),
    );
  }
  async function exportKit(): Promise<void | Fresh> {
    if (!layout.nodes.length)
      throw Error('Place a track piece before exporting.');
    // No print files until the print bed is confirmed for every piece.
    if (uncheckedSources().length)
      return perform(
        'segment',
        'Confirm your print bed before exporting. Nothing is exported until the layout has been segmented for it.',
      );
    message('Preparing layout print kit…');
    const files: Record<string, Uint8Array> = {},
      quantities = tally(layout, defs);
    const csv: (string | number)[][] = [['Part', 'Print file', 'Quantity', 'Used in']];
    const prints: KitPrint[] = [];
    const sources = snapshot(layout).sources,
      pieceNames = kitPieceNames(sources);
    for (const [key, { track }] of Object.entries(sources)) {
      const jobs = quantities.filter((g) => g.source === key),
        data: Uint8Array[] = await call('plannerPrint', { track, items: jobs });
      jobs.forEach((g, i) =>
        prints.push({
          piece: pieceNames[key],
          part: g.name,
          role: g.role,
          mirror: g.mirror,
          count: g.count,
          together: g.quantity,
          bytes: data[i],
        }),
      );
      if (track.params.special) {
        files['notes/' + key + '-assembly.txt'] = strToU8(
          assemblyNotes(track.params as SpecialPiece),
        );
        files['notes/' + key + '-conductors.svg'] = strToU8(
          wiringDiagram(track.params as SpecialPiece),
        );
      }
      const credit = clipAttribution(track.params);
      if (credit) files['notes/' + key + '-clip-credit.txt'] = strToU8(credit);
      if (track.params.clipType === 'side-screw' && jobs.some((g) => g.role === 'clip'))
        files['notes/' + key + '-kevan-sideclips.txt'] = strToU8(
          fitScrewClip(track.params) + '\r\n\r\n' + releaseScrewClip + '\r\n',
        );
    }
    const groups = printGroups(prints);
    for (const group of groups) {
      files[group.file] = group.bytes;
      csv.push([group.label, group.file, group.count, group.usedIn]);
    }
    // The keeper turning tool is printed once, like any other part of the kit.
    const tool: Uint8Array | null = quantities.some((g) => g.role === 'retainer')
      ? await call('keeperToolSTL')
      : null;
    if (tool) {
      files['tools/keeper-turning-tool.stl'] = tool;
      csv.push(['Keeper turning tool', 'tools/keeper-turning-tool.stl', 1, '']);
    }
    // Each building in a folder of its own: its parts cut to fit the plate,
    // and its notes on printing and putting it together.
    const homeGroups: { count: number; volume: number }[] = [],
      folders = new Set<string>();
    // Props on pegs come once, with how many of them there are: a row of barriers is one file.
    const alike = new Map<string, number>(), likeness = (e: LayoutBuilding) => (peggedOf(e) ? JSON.stringify([e.name, e.building, e.colours]) : e.id);
    for (const entry of layout.buildings ?? []) alike.set(likeness(entry), (alike.get(likeness(entry)) ?? 0) + 1);
    for (const entry of layout.buildings ?? []) {
      const like = likeness(entry), count = alike.get(like)!;
      if (!count) continue;
      alike.set(like, 0);
      const base = cleanName(entry.name);
      let folder = base;
      for (let k = 2; folders.has(folder); k++) folder = base + '-' + k;
      folders.add(folder);
      const kit: { id: string; name: string; bytes: Uint8Array }[] = await call('buildingKit', { building: entry.building, plate });
      kit.forEach((f, i) => {
        const file = 'buildings/' + folder + '/' + String(i + 1).padStart(2, '0') + ' ' + cleanName(f.name) + (count > 1 ? ' x' + count : '') + '.stl';
        files[file] = f.bytes;
        csv.push([f.name, file, count, entry.name]);
        homeGroups.push({ count, volume: stlVolume(f.bytes) });
      });
      files['buildings/' + folder + '/README.txt'] = strToU8((count > 1 ? 'Print every file ' + count + ' times: this layout has ' + count + ' of them.\r\n\r\n' : '') + kitNotes(entry.name, entry.building as KitBuilding, kit, {}));
      // A row of houses: how each of them goes together.
      for (const n of rowNotes(entry.name, entry.building, kit)) files['buildings/' + folder + '/' + n.file] = strToU8(n.text);
      const sheets = glazingSheets(entry.building);
      if (sheets.length) files['buildings/' + folder + '/glazing.svg'] = strToU8(glazingSvg(entry.name, sheets));
    }
    // Each ground in a folder of its own: its pieces, the map and the notes.
    for (const g of layout.grounds ?? []) {
      const plan = plans.get(g.id)!;
      if (plan.error) throw Error(g.name + ': ' + plan.error);
      const base = cleanName(g.name);
      let folder = base;
      for (let k = 2; folders.has('ground/' + folder); k++) folder = base + '-' + k;
      folders.add('ground/' + folder);
      const site = { ...groundSite(rows, layout.buildings, blocks), taken: plan.taken };
      for (const { n } of plan.pieces) {
        message('Making ' + g.name + ', piece ' + n + ' of ' + plan.pieces.length + '…');
        const bytes: Uint8Array = await call('groundSTL', { ground: g, site, plate, only: n }),
          file = 'ground/' + folder + '/' + String(n).padStart(2, '0') + '.stl';
        files[file] = bytes;
        csv.push([g.name + ' ' + n, file, 1, g.name]);
        homeGroups.push({ count: 1, volume: stlVolume(bytes) });
      }
      for (const kind of plan.fence.kinds) {
        message('Making the fence of ' + g.name + '…');
        const made: Uint8Array[] = await call('groundFenceSTL', { ground: g, fence: plan.fence, kind });
        fenceFiles(g, kind).forEach((name, i) => {
          const file = 'ground/' + folder + '/fence/' + name;
          files[file] = made[i];
          csv.push([g.name + ', ' + name.replace(/-x\d+\.stl$/, ''), file, kind.count, g.name]);
          homeGroups.push({ count: kind.count, volume: stlVolume(made[i]) });
        });
      }
      files['ground/' + folder + '/map.svg'] = strToU8(groundMap(g.name, plan));
      files['ground/' + folder + '/README.txt'] = strToU8(groundNotes(g, plan, propsOn(plan)));
    }
    for (const r of layout.rocks ?? []) {
      // As it prints: the plan on screen is made without the grain of the stone.
      const { plan } = (await call('rockMade', { rock: r, track: groundSite(rows).track, plate, view: false })) as { plan: RockPlan };
      if (plan.error) throw Error(r.name + ': ' + plan.error);
      const base = cleanName(r.name);
      let folder = base;
      for (let k = 2; folders.has('rocks/' + folder); k++) folder = base + '-' + k;
      folders.add('rocks/' + folder);
      for (const { n } of plan.pieces) {
        message('Making ' + r.name + ', piece ' + n + ' of ' + plan.pieces.length + '…');
        const bytes: Uint8Array = await call('rockSTL', { rock: r, track: groundSite(rows).track, plate, only: n }), file = 'rocks/' + folder + '/' + String(n).padStart(2, '0') + '.stl';
        files[file] = bytes;
        csv.push([r.name + ' ' + n, file, 1, r.name]);
        homeGroups.push({ count: 1, volume: stlVolume(bytes) });
      }
      files['rocks/' + folder + '/map.svg'] = strToU8(rockMap(r.name, plan));
      files['rocks/' + folder + '/README.txt'] = strToU8(rockNotes(r, plan));
    }
    const settings = loadSettings();
    files['shopping-list.txt'] = strToU8(
      shoppingList({
        name: layout.name,
        groups: [
          ...groups.map((g) => ({
            count: g.count,
            volume: stlVolume(g.bytes),
          })),
          ...blocks.map((b) => ({ count: 1, volume: stlVolume(b.stl) })),
          ...(tool ? [{ count: 1, volume: stlVolume(tool) }] : []),
          ...homeGroups,
        ],
        lanes: laneLengths(
          layout.nodes.map((n) => ({
            lanes: defs.get(n.source)!.sections[n.index].lanes,
            laneOf: (defs.get(n.source)!.sections[n.index] as PieceSection & { laneOf?: number[] | null }).laneOf,
            flip: n.pose.flip,
          })),
        ),
        settings,
        // loadSettings() keeps only a known material.
        material: MATERIALS.find((m) => m.id === settings.material)!,
        hardware: screwHardware(endsOf(layout, defs)),
      }),
    );
    spans.forEach((state, i) => {
      if (state.run) files['supports/bridge-' + (i + 1) + '.txt'] = strToU8(bridgeSteps(state, blocks.filter((b) => b.id.startsWith('bridge-' + (i + 1) + '-'))));
    });
    for (const block of blocks) {
      const file = 'supports/' + cleanName(block.id) + '-x1.stl';
      files[file] = block.stl;
      csv.push([block.name, file, 1, '']);
    }
    files['parts.csv'] = strToU8(
      csv
        .map((row) =>
          row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','),
        )
        .join('\r\n'),
    );
    files['layout.slotplan'] = strToU8(
      JSON.stringify({ ...snapshot(layout), plate }),
    );
    download(
      cleanName(layout.name) + '-print-kit.zip',
      zipSync(files, { level: 3 }),
      'application/zip',
    );
    message('');
  }
  async function run(fn: () => unknown) {
    if (busy) return;
    busy = true;
    host.setAttribute('aria-busy', 'true');
    try {
      message('');
      await fn();
    } catch (err) {
      message((err as Error).message, true);
    } finally {
      busy = false;
      host.removeAttribute('aria-busy');
    }
  }
  /** What a click on a card adds: it waits for what is still being worked out, such as the list just opened. Of several clicks meanwhile the last one counts. */
  let clicks = 0;
  async function add(fn: () => unknown) {
    const mine = ++clicks;
    while (busy) {
      await new Promise((done) => setTimeout(done, 20));
      if (mine !== clicks) return;
    }
    return run(fn);
  }
  /**
   * What a button or a key asks for. Undo, Redo, the brushes and
   * the buttons of a ground and a rock wait for what
   * is still being worked out, instead of being passed over: a value typed just
   * before is taken as the button is clicked, and that value, or a stroke of
   * the brush, kept after an undo would come back and leave nothing to redo.
   */
  async function start(key: string) {
    // The group chosen lights up at once.
    if (/^(ground|rock)-tab-/.test(key)) for (const b of host.querySelectorAll<HTMLElement>('.pl-groups button')) b.setAttribute('aria-pressed', String(b.dataset.pl === key));
    if (key === 'undo' || key === 'redo' || /^(hill|look|prop|ground|rock)-/.test(key)) while (busy || saving) await new Promise((done) => setTimeout(done, 20));
    return run(() => perform(key));
  }
  async function perform(key: string, reason = ''): Promise<void | Fresh> {
    if (key === 'undo' || key === 'redo')
      return travel(key === 'undo' ? undo : redo, key === 'undo' ? redo : undo);
    if (key === 'save') return save();
    if (key === 'library-save') return saveToLibrary();
    if (key === 'export-menu') return exportDialog();
    if (key === 'export-cancel' || key === 'export-kit' || key === 'export-whole') {
      const solid = field('wholeSolid').checked,
        dialog = $<HTMLDialogElement>('.pl-export');
      dialog.close();
      dialog.remove(); // at once: the next window may open before its close event
      if (key === 'export-cancel') return;
      return key === 'export-kit' ? exportKit() : exportWhole(solid);
    }
    if (key === 'remove' && homeOf(choice.building))
      return edit((next) => {
        next.buildings = next.buildings!.filter((b) => b.id !== choice.building);
        return { selected: choice.selected, end: choice.end };
      });
    if (key === 'remove' && groundOf(choice.ground))
      return edit((next) => {
        next.grounds = next.grounds!.filter((g) => g.id !== choice.ground);
        return { selected: choice.selected, end: choice.end };
      });
    if (key.startsWith('ground-tab-')) {
      groundTab = key.slice(11) as GroundTab;
      // A tool stops with the settings it belongs to: a click on the plan does what is in sight.
      if (groundTab !== 'shape') hill = { ...hill, tool: null };
      if (groundTab !== 'props') prop = { ...prop, on: false };
      return render();
    }
    if (key.startsWith('rock-tab-')) {
      rockTab = key.slice(9) as RockTab;
      return render();
    }
    const stone = rockNow();
    if (key === 'remove' && stone)
      return edit((next) => {
        next.rocks = next.rocks!.filter((r) => r.id !== stone.id);
        return { selected: choice.selected, end: choice.end };
      });
    if (stone && key.startsWith('rock-')) {
      const at = levelNow(), top = stone.levels.length;
      if (key === 'rock-next') return drawRock(stone.id);
      if (key === 'rock-smaller') return alterRock(stone.id, (r) => withLevel(r, smaller(r.levels.at(-1)!.points)), top);
      if (key === 'rock-drop') return alterRock(stone.id, (r) => checkRock({ ...r, levels: r.levels.filter((_, i) => i !== at) }), Math.max(0, at - 1));
      if (key === 'rock-dice') return alterRock(stone.id, (r) => otherPattern(r, at));
      if (key.startsWith('rock-look-')) return alterRock(stone.id, (r) => withRockLook(r, at, key.slice(10)));
      choice = { ...choice, level: Number(key.slice(11)) };
      return render();
    }
    if (key === 'remove') {
      const ids = [...chosenIds('one')];
      if (!ids.length) throw Error('Click the section or the building to remove first.');
      forget();
      return edit((next) => {
        let left: Choice = {};
        for (const id of ids) left = removeSection(next, defs, id);
        return { selected: left.selected, end: left.end };
      });
    }
    if (key === 'apply') return apply();
    if (key === 'draft-undo') {
      clearDraft(tab);
      return render();
    }
    if (key.startsWith('tab-')) return openTab(key.slice(4) as Tab);
    if (key === 'every-borders' || key === 'every-lines' || key === 'every-barriers') {
      openTab(key.slice(6) as Tab, true);
      if (key === 'every-borders' && stands.get('borderSide') !== 'both') draft.set('borderSide', 'both');
      return render();
    }
    if (key.startsWith('scope-')) {
      scope = key.slice(6) as typeof scope;
      applied = '';
      return render();
    }
    if (key === 'done') return deselect();
    if (key === 'how-pack' || key === 'how-here') {
      editHow = key === 'how-pack' ? 'pack' : 'here';
      return panel();
    }
    if (key === 'edit-piece') return editPiece();
    if (key === 'edit-pack') return pack ? onEdit?.({ kind: 'pack', collectionId: pack }) : undefined;
    if (key === 'make-building') return onEdit?.({ kind: 'buildings' });
    if (key === 'fill-here') return fillHere(picked()!);
    if (key === 'fill-cancel') return (stopFilling(), render());
    if (key === 'fill-make' || key === 'fill-edit') return placeFilling(key === 'fill-edit');
    if (key === 'b-edit') {
      const entry = homeOf(choice.building)!;
      return onEdit?.({
        kind: 'building',
        name: entry.name,
        building: structuredClone(entry.building),
        layout: layout.name,
        done: (building) =>
          run(async () => {
            if (!homeOf(entry.id)) throw Error('That building is no longer in this layout.');
            if (JSON.stringify(building) === JSON.stringify(homeOf(entry.id)!.building)) return message('The building was not changed.');
            await edit((next) => {
              next.buildings!.find((b) => b.id === entry.id)!.building = building;
              return { ...choice, building: entry.id };
            });
            message('Your change is on ' + entry.name + ', in this layout only.');
          }),
      });
    }
    if (key.startsWith('hill-')) {
      if (key === 'hill-flat') return alterGround(choice.ground!, (g) => checkGround({ ...g, hills: null }));
      const tool = key.slice(5) as HillTool['tool'] & string;
      hill = { ...hill, tool: key === 'hill-stop' || hill.tool === tool ? null : tool };
      if (hill.tool) prop = { ...prop, on: false };
      if (hill.tool && viewMode !== 'plan') await perform('plan');
      return render();
    }
    if (key.startsWith('look-')) {
      const id = choice.ground!, plan = plans.get(id), look = key.slice(5);
      await alterGround(id, (g) => withLook(g, look, plan?.error ? [] : plan?.outline));
      if (look === 'hillside' && !groundOf(id)?.hills) message('This ground is too narrow for hills: it has the grass and the rock, and stays flat.');
      return;
    }
    if (key === 'prop-tool') {
      prop = { ...prop, on: !prop.on };
      if (prop.on) hill = { ...hill, tool: null };
      if (prop.on && viewMode !== 'plan') await perform('plan');
      return render();
    }
    if (key === 'prop-row') return putRow(choice.ground!);
    if (key === 'prop-clear') {
      const plan = plans.get(choice.ground!)!, off = new Set(plan.stands.map((s) => s.id));
      await edit((next) => {
        next.buildings = next.buildings!.filter((b) => !off.has(b.id));
        return { ...choice };
      });
      return message(plural(off.size, 'prop') + ' taken off.');
    }
    if (key === 'ground-keep') {
      keepSettings(groundOf(choice.ground)!);
      return message('New ground starts with these settings from now on.');
    }
    if (key === 'ground-test') {
      const g = groundOf(choice.ground)!;
      const bytes: Uint8Array = await call('groundTest', { ground: g, site: { ...groundSite(rows, layout.buildings, blocks), taken: plans.get(g.id)!.taken } });
      download(cleanName(g.name) + '-gap-test-' + g.gap + 'mm.stl', bytes, 'model/stl');
      return message('Print it and lay it against the inside or outside of the sharpest bend.');
    }
    if (key === 'ground-usual') {
      const id = choice.ground;
      return edit((next) => {
        next.grounds = next.grounds!.map((g) => (g.id === id ? usualGround(g) : g));
        return { ...choice };
      });
    }
    if (key === 'follow') return followAgain();
    if (key === 'pack-menu') return openPacks();
    if (key === 'shelf-track' || key === 'shelf-homes' || key === 'shelf-ground') {
      view.endSketch(false);
      shelf = key === 'shelf-track' ? 'track' : key === 'shelf-homes' ? 'homes' : 'ground';
      if (shelf !== 'track') loops = await call('groundLoops', { track: groundSite(rows).track });
      if (shelf === 'homes') bends = await call('infillBends', { track: groundSite(rows).track });
      if (shelf === 'homes') homeList();
      return catalog();
    }
    if (key === 'turn-left' || key === 'turn-right') return picked()?.pose.flip === (key === 'turn-left') ? undefined : perform('reverse');
    if (key === 'duplicate') {
      const n = picked()!;
      const end = net.open.find((e) => e.id === n.id) ?? net.open.find((e) => e.key === choice.end) ?? net.open[0];
      if (!end) throw Error('The loop is closed. Remove a section first to build on.');
      return edit((next) => placeSource(next, defs, n.source, end.key, n.pose.flip ? 'left' : 'right'));
    }
    if (key === 'barriers-swap') {
      for (const name of ['Kind', 'Ends', 'Shape', 'Rise', 'Angle', 'Fence', 'FenceHeight', 'StartPost']) {
        const [left, right] = ['left', 'right'].map((side) => field(side + name)),
          value = (el: HTMLInputElement) => (el.type === 'checkbox' ? el.checked : el.value),
          [l, r] = [value(left), value(right)];
        for (const [k, v] of [['left' + name, r], ['right' + name, l]] as const)
          if (stands.get(k) === String(v)) draft.delete(k);
          else draft.set(k, v);
      }
      applied = '';
      return render();
    }
    if (key === 'other-end') {
      const at = net.open.findIndex((e) => e.key === choice.end);
      return net.open.length ? buildFrom(net.open[(at + 1) % net.open.length].key) : undefined;
    }
    if (key === 'show-ends') {
      view.fit();
      const stage = $('.pl-stage');
      stage.classList.remove('show-ends');
      void stage.offsetWidth; // the marks pulse again
      return stage.classList.add('show-ends');
    }
    if (key === 'over-open') {
      const over = overOf(sample(isStraight)?.id);
      return over ? select(over.id) : undefined;
    }
    if (key === 'plate') {
      deselect();
      const bed = $<HTMLDetailsElement>('.pl-bed');
      bed.open = true;
      return bed.scrollIntoView({ block: 'nearest' });
    }
    if (key === 'pit-one' || key === 'pit-all') return addPitGarages(key === 'pit-all');
    if (key === 'over-one') return setOver();
    if (key === 'b-turn') return editHome((entry) => (entry.pose = { ...entry.pose, a: entry.pose.a + Math.PI / 2 }));
    if (key === 'b-snap') {
      // Further than a drop snaps: to the nearest track in front of it.
      const snapped = snapPose(homeOf(choice.building)!, trackLoops(), SNAP * 8);
      if (!snapped) throw Error('There is no track within ' + SNAP * 8 + ' mm of the front of this building, or no room beside it. Drag it nearer, or turn it to face the track.');
      await editHome((entry) => (entry.pose = snapped));
      return message('Standing along the track, its front 1 mm from the border.');
    }
    if (key === 'b-bend') {
      const cover = field('bendAngle');
      if (cover.validity.badInput) throw Error('Enter how many degrees of the bend to cover, or leave it empty for all of it.');
      const fitted = fitBend(homeOf(choice.building)!, trackLoops(), SNAP * 8, cover.value === '' ? null : cover.valueAsNumber);
      await editHome((entry) => {
        entry.building = fitted.building;
        entry.pose = fitted.pose;
      });
      return message('Fitted to the bend: ' + fmt(fitted.radius) + ' mm radius at its front, ' + fmt(fitted.angle) + '°' + (fitted.whole ? ', all of it.' : ' of it.') + (fitted.clear ? '' : ' Part of it lies on the track: cover less of the bend.'));
    }
    if (key === 'b-place') {
      const pose = { x: field('homeX').valueAsNumber, y: field('homeY').valueAsNumber, a: (field('homeA').valueAsNumber * Math.PI) / 180 };
      if (![pose.x, pose.y, pose.a].every((v) => Number.isFinite(v) && Math.abs(v) < 1e7)) throw Error('Enter a place and a direction for the building.');
      return editHome((entry) => (entry.pose = pose));
    }
    if (key === 'b-join') {
      const [a, b, z] = field('join').value.split('|');
      const joined = joinWalkway(homeOf(choice.building)!.building as Walkway, homeOf(a)!, homeOf(b)!, Number(z));
      await editHome((entry) => {
        entry.building = joined.building;
        entry.pose = joined.pose;
      });
      return message('The walkway now joins ' + homeOf(a)!.name + ' and ' + homeOf(b)!.name + ', ' + (joined.building as Walkway).length + ' mm long.');
    }
    if (key === 'b-level') {
      const road = roadBeside(homeOf(choice.building)!);
      // The button shows only when there is a road beside it.
      return editHome((entry) => (entry.building = { ...entry.building, baseHeight: Math.round(road! * 100) / 100 } as AnyBuilding));
    }
    if (key === 'reverse') {
      const node = layout.nodes.find((n) => n.id === choice.selected),
        entry = node && layout.sources[node.source];
      // Borders set in the layout stay on their side of the road when the
      // piece turns over, so its outside and inside change places.
      const track = entry && structuredClone(entry.track);
      if (entry?.borders) applyBorderChange(track!.params, swapBorders(track!.params));
      if (!entry?.borders || JSON.stringify(track) === JSON.stringify(entry.track))
        return edit((n) => {
          reverseSection(n, defs, choice.selected!);
        });
      const def = await build(track!, false),
        next = 's' + ++serial;
      return edit((n) => {
        reverseSection(n, defs, choice.selected!);
        n.sources[next] = { ...entry, track: def.track, bed: undefined };
        n.nodes.find((m) => m.id === node!.id)!.source = next;
      }, new Map(defs).set(next, { ...def, name: entry.name }));
    }
    if (key === 'join')
      return edit((n) => snapRun(n, defs, choice.end!, field('mate').value));
    if (key === 'bridge-new') {
      const { chain, why } = chainNow([...chosenIds()]);
      if (!chain) throw Error(why);
      // A row on the table begins with a gentle climb, to see what it does.
      const flat = chain.a === 0 && chain.b === 0, b = flat ? Math.min(500, Math.round(chain.length * 0.14)) : chain.b;
      await edit((n) => {
        liftChain(n, defs, chain, chain.a, b);
        (n.bridges ??= []).push({ id: crypto.randomUUID(), nodes: chain.ids, settings: { ...TRUSS_DEFAULTS, ...STONE_BRIDGE } });
      });
      return message('The bridge stands. Set its height, its sides and its pillars here.');
    }
    if (key === 'bridge-turn') {
      const state = bridgeAt(choice.selected), { chain, why } = chainNow(state?.bridge.nodes ?? []);
      if (!chain) throw Error(why);
      return edit((n) => liftChain(n, defs, chain, chain.b, chain.a));
    }
    if (key === 'bridge-off') {
      const state = bridgeAt(choice.selected);
      if (!state) return;
      await edit((n) => { n.bridges = n.bridges!.filter((b) => b.id !== state.bridge.id); });
      return message('The bridge is gone. The road stays at its height.');
    }
    if (key === 'elevate' && has('brTruss')) {
      const state = bridgeAt(choice.selected)!, { chain, why } = chainNow(state.bridge.nodes), settings = readBridge(field as never), a = field('brA').valueAsNumber, b = field('brB').valueAsNumber;
      if (!chain) throw Error(why);
      await edit((n) => {
        if (Math.abs(a - chain.a) > 0.005 || Math.abs(b - chain.b) > 0.005) liftChain(n, defs, chain, a, b);
        n.bridges!.find((x) => x.id === state.bridge.id)!.settings = settings;
      });
      return;
    }
    if (key === 'elevate') {
      const a = field('a').valueAsNumber,
        b = has('b') ? field('b').valueAsNumber : a,
        count = field('supports').valueAsNumber,
        ids = [...chosenIds()];
      await edit((n) => {
        for (const id of ids)
          setElevation(n, defs, id, a, b, count, field('style').value, [field('pegAcross').valueAsNumber, field('pegAlong').valueAsNumber]);
      });
      return;
    }
    if (key === 'segment') {
      if (!layout.nodes.length) throw Error('Place a track piece before segmenting the layout.');
      host.insertAdjacentHTML('beforeend', SEGMENT_DIALOG);
      $('.pl-segment').addEventListener('close', (e) => (e.target as Element).remove(), { once: true });
      for (const [name, value] of [['bedWidth', plate.width], ['bedDepth', plate.depth], ['bedMargin', plate.margin]] as const)
        field(name).value = value as unknown as string;
      const over = partsOverPlate();
      $('.pl-segment-note').textContent =
        (reason ? reason + ' ' : '') +
        (over
          ? over + (over === 1 ? ' part does' : ' parts do') + ' not fit a ' + plate.width + ' × ' + plate.depth + ' mm plate now.'
          : 'Every part fits a ' + plate.width + ' × ' + plate.depth + ' mm plate now.');
      $<HTMLDialogElement>('.pl-segment').showModal();
      return;
    }
    if (key === 'segment-cancel') return $<HTMLDialogElement>('.pl-segment').close();
    if (key === 'segment-confirm') {
      const bed = {
        width: field('bedWidth').valueAsNumber,
        depth: field('bedDepth').valueAsNumber,
        margin: field('bedMargin').valueAsNumber,
      };
      if (!usablePlate(bed)) {
        $('.pl-segment-note').textContent = 'Enter a usable print plate between 10 and 5,000 mm.';
        return;
      }
      $<HTMLDialogElement>('.pl-segment').close();
      plate = bed;
      render();
      persist();
      return segmentLayout();
    }
    if (['split', 'merge'].includes(key)) {
      turnoutAs = key;
      catalog();
      return;
    }
    if (key === 'fill-gap') {
      message('Measuring the gap…');
      return fillGap();
    }
    if (key === 'return-curve') {
      message('Placing the return curve…');
      return returnCurve();
    }
    if (key === 'ladder') {
      const parts = ladderParts();
      host.insertAdjacentHTML('beforeend', LADDER_DIALOG);
      const dialog = $<HTMLDialogElement>('.pl-ladder');
      dialog.addEventListener('close', (e) => (e.target as Element).remove(), { once: true });
      field('ladderBays').value = 3 as unknown as string;
      field('ladderBay').value = 200 as unknown as string;
      field('ladderParallel').checked = true;
      field('ladderGarage').innerHTML =
        '<option value="">None</option>' + savedHomes.filter((h) => !h.building.kind || h.building.kind === 'garage').map((h) => '<option value="' + esc(h.id) + '">' + esc(h.name) + '</option>').join('');
      field('ladderGarage').disabled = !savedHomes.length;
      const suggest = () => {
        const least = leastSpacing(parts, field('ladderBay').valueAsNumber || 0, field('ladderParallel').checked);
        field('ladderSpacing').value = least as unknown as string;
        dialog.querySelector('.pl-segment-note')!.textContent =
          'The spacing is from one turnout to the next. ' + fmt(least) + ' mm keeps these bays apart. The branches leave to the ' + hand + ', as chosen beside Corners in the list.' +
          (field('ladderGarage').value ? ' With a garage over each bay, the bays are spaced further apart if the garage needs it.' : '');
      };
      suggest();
      field('ladderBay').addEventListener('change', suggest);
      field('ladderParallel').addEventListener('change', suggest);
      field('ladderGarage').addEventListener('change', suggest);
      dialog.showModal();
      return;
    }
    if (key === 'ladder-cancel') return $<HTMLDialogElement>('.pl-ladder').close();
    if (key === 'ladder-confirm') {
      const wanted = {
        bays: field('ladderBays').valueAsNumber,
        spacing: field('ladderSpacing').valueAsNumber,
        bayLength: field('ladderBay').valueAsNumber,
        parallel: field('ladderParallel').checked,
        garage: field('ladderGarage').value,
      };
      $<HTMLDialogElement>('.pl-ladder').close();
      message('Building the pit ladder…');
      return ladder(wanted);
    }
    if (key === 'turnout-mode') {
      message('Changing the insert…');
      await setTurnoutMode(field('turnoutMode').value);
      message('');
      return;
    }
    if (key === 'texture') {
      message('Laying the stones…');
      await setTexture({
        roadTexture: field('texKind').value,
        textureSize: field('texSize').value,
        textureScale: field('texScale').valueAsNumber,
        textureJoint: field('texJoint').valueAsNumber,
        textureDepth: field('texDepth').valueAsNumber,
        textureFit: field('texFit').value,
      });
      message('');
      return;
    }
    if (key === 'offroad') {
      message('Laying the off-road surface…');
      message(await setOffroad((now) => readOffroad(now, field)));
      return;
    }
    if (key === 'markings') {
      message('Painting the markings…');
      await setMarkings({
        lineRoad: field('lineRoad').value,
        lineBorder: field('lineBorder').value,
        kerbRoad: field('kerbRoad').value,
        kerbBorder: field('kerbBorder').value,
      });
      message('');
      return;
    }
    if (key === 'borders') {
      const wish: BorderWish = {
        side: field('borderSide').value as BorderWish['side'],
        width: field('borderWidth').valueAsNumber,
        middle: field('borderMiddle').valueAsNumber,
        mount: field('borderMount').value,
        joint: field('borderJoint').value,
        stop: field('borderStop').value as BorderWish['stop'],
      };
      message('Fitting the borders…');
      await setBorders(chosenIds(), wish);
      return;
    }
    if (key === 'barriers') {
      message('Fitting the barriers…');
      await setBarriers({
        left: readBarrierFields('left'),
        right: readBarrierFields('right'),
      });
      message('');
      return;
    }
    if (key === 'new')
      return edit((n) => {
        Object.assign(n, newLayout());
        // A new layout is not the Library layout that was open: Save to
        // Library would otherwise overwrite that layout.
        delete n.libraryId;
        // Nor do its buildings come along.
        delete n.buildings;
        delete n.grounds;
        delete n.rocks;
        delete n.bridges;
        return {};
      });
    if (key === 'current')
      return place({ name: current().name, track: current().track });
    if (key === 'fit') return view.fit();
    if (['left', 'right'].includes(key)) {
      hand = key;
      catalog();
      return;
    }
    if (['plan', 'solid'].includes(key)) {
      if (key === 'solid') {
        await mirrorMeshes(layout, defs);
        await loadHomes(layout);
        await loadGrounds(layout.grounds ?? [], plans, groundSite(rows, layout.buildings, blocks));
        rockMade = await makeRocks(layout.rocks ?? [], groundSite(rows).track, plans, true);
      }
      viewMode = key;
      view.setMode(key);
      render();
      warmUp();
      activeBtn('plan', key === 'plan');
      activeBtn('solid', key === 'solid');
      return;
    }
  }
  listenFriendlyControls($('.pl-selection'));
  listenTextures($('.pl-selection'));
  // A field of the ground changes it at once. A press on a button that leaves
  // the field goes first: the panel is not drawn again under the pointer.
  let pressed = false;
  host.addEventListener('pointerdown', () => (pressed = true), true);
  for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, () => (pressed = false), true);
  async function groundField(input: HTMLInputElement) {
    const id = isRockField(input.dataset.plField) ? rockNow()?.id : choice.ground,
      key = input.dataset.plField!,
      value = input.type === 'checkbox' ? input.checked : input.value;
    if (!id) return;
    if (isHillField(key) || isPropField(key)) {
      try {
        if (isPropField(key)) prop = withPropTool(prop, key, value);
        else hill = withTool(hill, key, String(value));
      } catch (err) {
        message((err as Error).message, true);
      }
      return render();
    }
    const wait = () => new Promise((done) => setTimeout(done, 20));
    onItsWay(1);
    try {
      while (pressed) await wait();
      await wait();
      while (busy) await wait();
      if (isRockField(key)) await changeRock(id, (r) => withRockField(r, levelNow(), key, value));
      else await changeGround(id, (g) => withField(g, key, value, plans.get(id)));
    } finally {
      onItsWay(-1);
    }
  }
  host.addEventListener('click', (e) => {
    const on = <T extends string>(name: T) => (e.target as Element).closest<HTMLElement>('[data-' + name + ']');
    const card = on('place'),
      saved = on('home'),
      fill = on('infill'),
      ground = on('ground'),
      more = on('ground-add'),
      stone = on('rock'),
      drawn = on('rock-add'),
      action = on('pl'),
      cross = on('cross'),
      misfit = on('misfit'),
      other = on('pl-pack');
    if (!(e.target as Element).closest('.pack-menu, .pack-head')) closePacks();
    if (other) {
      pack = other.dataset.plPack;
      catalog();
      $('[data-pl="pack-menu"]').focus();
    }
    if (card) void add(() => place(cards[Number(card.dataset.place)]));
    if (saved) void add(() => addBuilding(savedHomes.find((h) => h.id === saved.dataset.home)));
    if (fill) void add(() => startFilling(fill.dataset.infill!));
    if (ground && !busy) select(ground.dataset.ground!);
    if (more) void add(() => addGround(more.dataset.groundAdd!));
    if (stone && !busy) select(stone.dataset.rock!);
    if (drawn) void add(() => drawRock());
    if (action) void start(action.dataset.pl!);
    if (cross && !busy) {
      const h = hits[Number(cross.dataset.cross)];
      tab = 'height';
      select(h.a);
    }
    if (misfit && !busy) {
      const { a } = misfits[Number(misfit.dataset.misfit)];
      tab = 'section';
      select(a.id, a.key);
    }
  });
  host.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if (e.key === 'Enter' && (isGroundField(target.dataset.plField) || isRockField(target.dataset.plField) || isHillField(target.dataset.plField) || isPropField(target.dataset.plField))) {
      e.preventDefault();
      if (target.matches('input:not([type="checkbox"])')) void groundField(target as HTMLInputElement);
      return;
    }
    if (e.key === 'Escape' && !target.closest('dialog')) {
      if (closePacks(true)) e.preventDefault();
      return;
    }
    if (e.key !== 'Enter' || !target.matches('.pl-selection input')) return;
    e.preventDefault();
    if (keepDraft(target as HTMLInputElement)) commitBar();
    if (filling) return;
    const go = homeOf(choice.building) ? (/^home/.test(target.dataset.plField ?? '') ? 'b-place' : target.dataset.plField === 'bendAngle' ? 'b-bend' : '') : 'apply';
    if (go && !host.querySelector<HTMLButtonElement>('.pl-selection [data-pl="' + go + '"]')?.disabled) run(() => perform(go));
  });
  // While an area is drawn, wherever the focus is.
  document.addEventListener('keydown', (e) => {
    if (!view.sketching || !host.getClientRects().length || (e.target as HTMLElement).matches?.('input, select, textarea')) return;
    if (e.key === 'Enter') view.endSketch(true);
    else if (e.key === 'Backspace' || e.key === 'Delete') view.unsketch();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  $('.pl-selection').addEventListener('submit', (e) => e.preventDefault());
  $('.pl-inspector').addEventListener(
    'toggle',
    (e) => {
      const box = e.target as HTMLDetailsElement;
      if (box.isConnected && box.matches('details.sect, details.more')) folds.set(foldName(box), box.open);
    },
    true,
  );
  host.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    if (isInfillField(input.dataset.plField) && input.type === 'number') return fillField(input);
    if (input.type !== 'number' || !keepDraft(input)) return;
    syncFriendlyControls($('.pl-selection'));
    if (tab === 'height' && input.dataset.plField?.startsWith('br')) { const state = bridgeAt(choice.selected); bridgeTyped($('.pl-selection'), input, (state && chainNow(state.bridge.nodes).chain?.length) || 0); }
    else if (tab === 'height') liftShown($('.pl-selection'));
    commitBar();
    drawMap();
  });
  host.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (isInfillField(input.dataset.plField)) return fillField(input);
    if (isGroundField(input.dataset.plField) || isRockField(input.dataset.plField) || isHillField(input.dataset.plField) || isPropField(input.dataset.plField)) return void groundField(input);
    // The choices of the right panel decide which other settings there are.
    const kind = input.dataset.plField === 'brTruss' ? String(draft.get('brTruss') ?? bridgeAt(choice.selected)?.bridge.settings.truss) : '';
    if (input.type !== 'number' && keepDraft(input)) {
      if (kind) for (const el of bridgeKind($('.pl-selection'), input, kind)) keepDraft(el);
      panel();
      drawMap();
      return;
    }
    if (busy) return;
    const k = input.dataset.plField;
    if (k === 'end') buildFrom(field('end').value);
    if (k === 'name')
      run(() =>
        edit((n) => {
          n.name = field('name').value.trim() || 'Untitled layout';
        }),
      );
    if (['width', 'depth', 'margin'].includes(k!)) {
      const p = Object.fromEntries(
        ['width', 'depth', 'margin'].map((k) => [k, field(k).valueAsNumber]),
      );
      if (!usablePlate(p as unknown as Plate)) {
        render();
        message('Enter a usable print plate between 10 and 5,000 mm.', true);
        return;
      }
      plate = p as unknown as Plate;
      render();
      persist();
      message('Print plate updated. Under Ready to print, Cut them cuts the pieces to fit it.');
    }
  });
  return {
    show,
    openFile: loadFile,
    openCircuit,
    // Home opens the Planner on the pack you picked there.
    usePack(id: string) {
      if (!packs.some((p) => p.id === id)) return;
      pack = id;
      catalog();
    },
    action: (key: string) => start(key),
    /** Escape: closes the settings of a section or a building. */
    escape() {
      if (busy || closePacks(true)) return;
      if (view.sketching) return view.endSketch(false);
      deselect();
    },
    get busy() {
      return busy;
    },
  };
}
