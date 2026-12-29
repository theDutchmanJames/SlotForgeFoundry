import './theme.css';
import './style.css';
import './editor-tools.css';
import './property-panel.css';
import { replacePropertyPanel, syncPropertyReadouts } from './property-panel.ts';
import { listenFriendlyControls, mountFriendlyControls, showJointOf, syncFriendlyControls } from './friendly-controls.ts';
import { version as appVersion } from '../package.json';
import EngineWorker from './engine.worker.ts?worker&inline';
import { NativeEngineWorker, engineKind, nativeEngineOffered, type EngineWorkerLike } from './native/engine-client.ts';
import { Viewport, setPartColours } from './viewport.ts';
import { profileWarnings } from './import-profile.ts';
import { mountSectionView } from './section-control.ts';
import { mountThicknessView } from './thickness-control.ts';
import { applyOffroadChoice, listenOffroad, restoredWith, showOffroad } from './offroad-controls.ts';
import { liftsOff, type OffroadLook } from './offroad-look.ts';
import type { OffroadFile } from './offroad-links.ts';
import { mountScaleCar } from './scale-car-control.ts';
import { mountViewSelector } from './view-selector.ts';
import { mountGridControls } from './workplane-grid-controls.ts';
import {
  pickedGridSurface,
  savedGridSurface,
  gridCameraFrame,
} from './workplane-grid.ts';
import { defaultSketchGrid } from './sketch-grid.ts';
import { assemblyTab } from './assembly-controls.ts';
import {
  newProject,
  checkProject,
  cleanName,
  isFlatCrossingProject,
  printsFaceUp,
  toBase64,
  autosave,
  recover,
  activeOps,
  keepUnopened,
  readUnopened,
} from './project.ts';
import {
  shell,
  setupProjectPanel,
  setupTopBar,
  button,
  tool,
  icon,
  esc,
  fmt,
  field,
  navigationHint,
  slideField,
} from './ui.ts';
import {
  trackInspector,
  sectionForField,
  syncPitAssemblyNotes,
  trackNavigation,
  editorInspector,
  selectionTitle,
  isFaceTool,
  syncFaceLevels,
  syncOperationControls,
  surfaceNote,
} from './inspector.ts';
import { plateDiagram } from './plate-preview.ts';
import { clipChoices, jointFitDiagram, jointsClipDiagram } from './joint-controls.ts';
import { KEEPER_TOOL_FILENAME } from './keeper-tool-stl.ts';
import { resolveJointFit } from './geometry/joint-fit.ts';
import { clipTypeFromSTL } from './geometry/fork-clip.ts';
import { SCREW_SIDE_FIELDS } from './geometry/screw-clip.ts';
import { fitPlate } from './geometry/plate.ts';
import { customTrackPlan } from './custom-track.ts';
import { createTyresPage } from './tyres-page.ts';
import { isCircuitFile, readCircuitFile, type CircuitBezier } from './circuit-file.ts';
import { defaultTrack, jointSampleChoices } from './track.ts';
import { openCustomTrackEditor } from './custom-track-editor.ts';
import { openTrackPieceCreator } from './track-piece-creator.ts';
import type { PieceCreatorOptions } from './track-piece-creator.ts';
import {
  applyThemeState,
  loadTheme,
  paletteOf,
  read as readTheme,
  saveTheme,
  STORAGE_KEY as THEME_STORAGE_KEY,
} from './app-theme.ts';
import { islandRuns } from './special-pieces.ts';
import type { SpecialPiece } from './special-pieces.ts';
import { islandRunText, pitBendText } from './special-piece-controls.ts';
import { borderRunLength, readTrackShapeFields, suggestedSpacing, syncTrackShapeControls } from './track-shape-controls.ts';
import {
  applySlotLanes,
  applySlotMode,
  packApplyNotice,
  packRuleSlotNote,
  showSlotAdvice,
  slotFieldDependencies,
  slotFieldToFocus,
  slotPositionAllowedFor,
  slotRestoreValues,
  snapSlotField,
} from './slot-position-controls.ts';
import { normaliseSlotPosition } from './slot-position.ts';
import { gridRestoreValues, gridFieldDependencies, fitUneditedPitGrid } from './starting-grid-controls.ts';
import { showFlatImport } from './flat-import-dialog.ts';
import { refreshCustomTrack } from './custom-track.ts';
import { renderBridgeProfiles } from './bridge-view.ts';
import {
  groupTrackParts,
  toggleGroupVisibility,
  trackPartsMarkup,
} from './track-parts.ts';
import './track-parts.css';
import { openTrackLibrary } from './library-store.ts';
import { createHome } from './home.ts';
import { askUser, createLibraryPage } from './library-page.ts';
import { createBuildingsPage } from './buildings-page.ts';
import {
  loadSettings,
  MATERIALS,
  saveSettings,
  renderSettings,
  syncSettingsRail,
  readSettingsForm,
  roleColours,
  PART_COLOURS,
  syncThemeSettings,
} from './settings.ts';
import './settings.css';
import { createPlanner, type PlannerEdit } from './planner-workspace.ts';
import type { PackPanel } from './library-dialog.ts';
import { showTrackLibrary } from './library-dialog.ts';
import {
  SHARED_PROFILE_FIELDS,
  profileFromTrack,
  starterPack,
  trackWithProfile,
} from './library-profile.ts';
import { COLLECTION_RULE_FIELDS, packRuleSlotChanges } from './library-database.ts';
import { pieceDetail, sharedLabels, trackThumbnail } from './library-view.ts';
import {
  changedPackSections,
  packDifferences,
  packSectionFrom,
  packOffroadParams,
  PACK_SECTION_TAB,
  takesPackSection,
  withPackSections,
} from './track-pack-rules.ts';
import { changeJointCount, parseConnectionControls, syncJointCountControls } from './connection-controls.ts';
import { editConnectorPlacement } from './connector-placement.ts';
import { createWorkerClient } from './worker-client.ts';
import { editSurface, reviewSTL } from './mesh-workbench.ts';
import { mountBorderHandles } from './border-handles.ts';
import { braidStyleChoices, profileDiagram } from './connection-controls.ts';
import { sharedPaintFields, syncCentreSlotNote, syncPaintControls } from './paint-controls.ts';
import { createLivePreview } from './live-preview.ts';
import { createModelGuides } from './model-guides.ts';
import { bindSizeControls } from './resize-part.ts';
import { faceTrimMetrics } from './face-trim.ts';
import { shapeOutline } from './geometry/shape-profile.ts';
import { solidToolOperation, updateSilhouette } from './solid-tool-controls.ts';
import { editSketch } from './create-sketch.ts';
import { importSketchDrawing } from './create-sketch-data.ts';
import { readArt } from './drawings/art-read.ts';
import { openArtStudio, type ArtStudio } from './art-studio.ts';
// Layered drawing to 3D, while it is open in the view.
let studio: ArtStudio | null = null;
import { createSolidOperation } from './create-solid-controls.ts';
import {
  isHoleRim,
  holeModifyOperation,
  updateHoleModifyControls,
} from './hole-modify.ts';
import {
  healStretchOperation,
  updateHealStretchControls,
} from './heal-stretch.ts';
import { sameFinishEdge } from './geometry/wall-edge-modify.ts';
import { edgesForScope } from './wall-edge-modify-controls.ts';
import {
  edgeNearHit,
  mountPickHint,
  toggleMember,
} from './modify-selection.ts';
import {
  featureOperation,
  updateFeatureControls,
} from './create-feature-controls.ts';
import {
  isSolidTool,
  isFeatureTool,
  featureTab,
  workplane,
  workplaneLabels,
  materializeSketch,
  sketchLines,
} from './design.ts';
import { extrusionGuide } from './design-guides.ts';
import { defaultHolePlacement, dot3 } from './geometry/feature-selection.ts';
import {
  composeFaceSelection,
  updateFaceSelection,
  sameSelectedFace,
  matchesSavedFaceOutline,
  faceProfiles,
  planFaceHeights,
} from './face-selection.ts';
import './workbench.css';
// The SlotForge update check (desktop app only; nothing happens in a browser).
import './update-basics.css';
import './update-window.css';
// The redesign: after every other stylesheet.
import './redesign.css';
import './help.css';
import './track-set.css';
import './stl-edit.css';
import { openAddPage } from './edit-add-page.ts';
import { createPartPictures } from './part-pictures.ts';
import { createSolidControls } from './create-solid-controls.ts';
import { designMenu, EDIT_SECTIONS, editTool, faceTools, partRows, railFoot, railHead, sectionNav, sectionOf, stepRows, toolKeyOf, viewOfStep } from './edit-menus.ts';
import { createHelp } from './help.ts';
import { helpPill } from './help-pill.ts';
import './update-ui.ts';
import type { EditOp, EditorSource, Project, ProjectPlate } from './project.ts';
import type { Frame } from './design.ts';
import type { SlotControl } from './slot-position-controls.ts';
import type { GuideContext } from './model-guides.ts';
import type { TrackParams } from './track.ts';
import type { LayoutSummary, PackPiece, TrackPack } from './library-database.ts';
import type { TrackLibrary } from './library-store.ts';
import type { LibraryTrack } from './library-profile.ts';
import type { PlacementMemory } from './connector-placement.ts';
import type { SurfaceEdit } from './mesh-sculpt.ts';
import type { EditSketchOptions } from './create-sketch.ts';
import type { LibraryHandler, LibraryShelves } from './library-page.ts';
import type { Vec3 } from './types.ts';
import type { ThemeState } from './app-theme.ts';
import type { EditorInspectorState } from './inspector.ts';
import { estimateArc, type EstimatedArc } from './arc-estimate.ts';

// any: a part as the geometry worker sends it: its mesh, bounds, name and facts
type Part = any;
// any: a picked face, edge or hole rim, or a pick seed, as the geometry worker sends it
type Picked = any;
/** The project just before the edit being revised, and its parts, kept in the worker under id. */
interface HistoryInput {
  id: string;
  project: Project;
  parts: Part[];
}
/** Where a face pick started: the part, triangle and point clicked, and what it was picked on. */
interface Seed {
  id: string;
  triangle: number | null | undefined;
  point: number[];
  source: HistoryInput | null;
  project: Project;
  whole?: boolean;
}
/** Why a connector does not fit, as the geometry worker reports it. */
interface LiveWarning {
  location: string;
  reason: string;
  advice: string;
  setting?: { label: string; field: string; tab: string } | null; // connectorWarning() takes a WarningSetting, tab and all
}
/** An error from the geometry worker; a connector that does not fit also sends its warning. */
type DraftError = Error & { warning?: LiveWarning };
/** A field of the settings form: an input, a select or a text area, read as an input. */
type Field = HTMLInputElement;
/** A field of a form whose fields are reached by name. */
type InspectorField = Field & { readonly form: FieldForm };
/** A form whose fields are reached by name. */
interface FieldForm extends HTMLFormElement {
  readonly elements: Iterable<Field> & { namedItem(name: string): Field | null } & HTMLFormControlsCollection & Record<string, Field>;
}
/** The model STL Edit starts from; a drawn arc keeps its centre and angles. */
type Source = EditorSource & { arc?: EditorInspectorState['arc'] };
// any: form values read from the settings form, by field name
type Values = Record<string, any>;
/** A live preview job: the project it would make and what it shows. */
interface Trial {
  next: Project;
  selectId?: string;
  op?: EditOp | null;
}

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s);
$('#app')!.innerHTML = shell();
setupProjectPanel();
setupTopBar();
let cancelTimer: ReturnType<typeof setTimeout> | undefined, unmountHandles: ReturnType<typeof mountBorderHandles> | null | undefined;
const { call, stop, promote } = createWorkerClient(
  () => {
    // In the desktop app the native engine, with the WebAssembly worker to fall back on; elsewhere that worker.
    const wasmWorker = () => new EngineWorker() as unknown as EngineWorkerLike;
    const worker = nativeEngineOffered() ? new NativeEngineWorker(wasmWorker) : wasmWorker();
    worker.postMessage({ type: 'viewport', webgl: Boolean(stage.renderer) });
    return worker as unknown as Worker;
  },
  () => project,
  (count) => {
    clearTimeout(cancelTimer);
    if (!count) $('#cancel-work')!.hidden = true;
    else
      cancelTimer = setTimeout(() => {
        $('#cancel-work')!.hidden = false;
      }, 1200);
  },
);
$('#cancel-work')!.onclick = () => stop();

// A new project starts with the print plate chosen in Settings.
const freshProject = () => ({ ...newProject(), plate: { ...loadSettings().plate } }) as Project;
let project: Project = freshProject(),
  parts: Part[] = [],
  selected = '',
  region: Picked = null,
  art: { name?: string; loops?: number[][][] } | null = null,
  history: Project[] = [],
  future: Project[] = [],
  hidden = new Set<string>();
const expandedPartGroups = new Set<string>();
let trackPartGroups: ReturnType<typeof groupTrackParts> = [];
// The 3D guides were drawn per old tab. Markings and Print borrow the guides
// of the tab their setting came from.
const BORDER_FIELDS = /^(whiteLineBorder|borderLineGroove|kerbEdge|kerbSide|borderSegments)$/;
const SHARED_KERB_FIELDS = /^(kerbWidth|kerbLength|kerbGroove|grooveWidth|grooveDepth)$/;
function guideTab(tab: string, field: string | null | undefined, p: { kerbEdge?: string } | null | undefined) {
  if (tab === 'markings' || tab === 'print') {
    if (BORDER_FIELDS.test(field ?? '')) return 'borders';
    // Kerb sizes are shared: show the guides of the border kerbs when the
    // borders carry kerbs, otherwise those of the road.
    if (SHARED_KERB_FIELDS.test(field ?? '') && (p?.kerbEdge ?? 'none') !== 'none')
      return 'borders';
    return 'geometry';
  }
  return tab;
}
let trackTab = 'geometry',
  editorTab = 'select',
  // The section of STL Edit over the model, and which button opened the tool (Move, Turn round and Size are one tool).
  editorSection = 'faces',
  toolView = '',
  formKind: string | null = null,
  splitKind = 'split',
  axis = 'x',
  editing: string | null = null,
  tolerance = 8;
let busy = false,
  pickMode = 'select',
  measurePoints: number[][] = [],
  fileIntent = '',
  noticeTimer: ReturnType<typeof setTimeout> | undefined,
  saveChain = Promise.resolve(),
  pickGeneration = 0;
let inAction = false,
  starting = true,
    formDrafts = new Map<string, Values>(),
  measurePart = '';
let shownDraft: { trial: Trial; result: Part[] } | null = null,
  activeTrial: Trial | null = null,
  toolArmed = false,
  newEditId: string | null | undefined;
let historyInput: HistoryInput | null = null,
  displayedHistory: HistoryInput | null = null;
let pickSeed: Picked = null,
  selectedFaces: Picked[] = [],
  extendPicks = false,
  selectionReplaced = false,
  selectionQueue = Promise.resolve(),
  queuedRepick: { angle: number; token: number; version: number } | null = null,
  angleGeneration = 0,
  repickTimer: ReturnType<typeof setTimeout> | undefined,
  repickError: unknown = null;
let formBaselines: Values = {},
  trackFields = new Map<string, Values>(),
  trackBaselines = new Map<string, Values>(),
  previousTrackFields = new Map<string, Values>();
let focusedField = '',
  liveState = 'idle',
  activeWarning: LiveWarning | null = null;
let dialogPlate: ProjectPlate | null = null,
  dialogPlateFit: ReturnType<typeof fitPlate> | null = null;
let savedState = 'Local workspace';
let activeSketchId: string | null | undefined = null,
  finishEdge: Picked = null,
  pickedEdges: Picked[] = [],
  previewFitId: string | null = null;
const creationDefaults = new Map<string, Values>();
/** A sketch step as the tools show it: its outline, its plane's name and its target. */
type SketchRecord = ReturnType<typeof materializeSketch> & { planeLabel: string; target?: string; partId?: string };
const sketchCache = new WeakMap<EditOp, SketchRecord>();
let sketchPlacements = new Map<string, Frame>();
function sketchRecord(op: EditOp): SketchRecord {
  if (!sketchCache.has(op))
    sketchCache.set(op, {
      ...materializeSketch(op as unknown as Parameters<typeof materializeSketch>[0]),
      planeLabel: workplaneLabels[op.plane as keyof typeof workplaneLabels],
      target: op.target,
      // The part a sketch was drawn on a face of: extruding it joins that part.
      partId: (op.attachment as { partId?: string } | undefined)?.partId,
    });
  const sketch = sketchCache.get(op)!; // set above
  return sketchPlacements.has(op.id)
    ? { ...sketch, frame: sketchPlacements.get(op.id)! }
    : sketch;
}
// Earlier steps a new or revised step can build on. Switched-off steps are not
// replayed, so their sketches and features are not offered.
function availableOps() {
  const ops = project.editor.ops;
  const earlier = editing
    ? ops.slice(
        0,
        ops.findIndex((op) => op.id === editing),
      )
    : ops;
  return activeOps({ ...project.editor, ops: earlier });
}
function creationContext() {
  const ops = availableOps(),
    sketches = ops.filter((op) => op.type === 'sketch').map(sketchRecord);
  return {
    sketches,
    parts: historyInput?.parts ?? parts,
    selectedId: selected,
    sketchId:
      sketches.find((s) => s.id === activeSketchId)?.id ?? sketches.at(-1)?.id,
  };
}
function featureContext(op?: EditOp | null) {
  const saved =
    selectionReplaced &&
    op &&
    ['edge-finish', 'hole-modify', 'wall-modify'].includes(editorTab)
      ? { ...op, edge: null, edges: [], rims: [], walls: [] }
      : op;
  return {
    region,
    part: toolPart(),
    op: saved,
    ops: availableOps(),
    edge: finishEdge,
    edges: pickedEdges,
    rims: pickedEdges.filter(isHoleRim),
    regions: selectedFaces,
    point: pickSeed?.point,
    selectedId: selected,
  };
}
function syncFeatureForm(form: FieldForm, op?: EditOp | null) {
  if (editorTab === 'hole-modify') updateHoleModifyControls(form);
  else if (editorTab === 'stretch-section' || editorTab === 'heal-feature')
    updateHealStretchControls(form, featureContext(op) as Parameters<typeof updateHealStretchControls>[1]);
  else updateFeatureControls(form, featureContext(op) as Parameters<typeof updateFeatureControls>[1]);
}
function activeEdgeScope() {
  return $<HTMLInputElement>('#settings-form [name="edgeScope"]')?.value ?? 'corner';
}
async function nearFinishEdge(part: Part, seed: { triangle: number; point: number[] }, pixels = 18) {
  if (!part) return null;
  const tolerance =
    (pixels * stage.span) / (stage.camera.zoom * Math.max(1, stage.cssHeight));
  if (!edgeNearHit(part, seed.triangle, seed.point, tolerance)) return null;
  return call('pickEdge', {
    id: part.id,
    historyId: historyInput?.id,
    triangle: seed.triangle,
    point: seed.point,
    tolerance,
  });
}
let assemblyPeers = new Set<string>(),
  assemblyFaces = new Map<string, Picked>(),
  pendingMate: string | null = null;
const selectedParts = () => {
  const source = historyInput?.parts ?? parts;
  return [selected, ...assemblyPeers]
    .map((id) => source.find((p) => p.id === id))
    .filter(Boolean);
};
const stage = new Viewport($('#viewport')!, picked);
mountPickHint(
  stage,
  () =>
    project.mode === 'editor' &&
    pickMode === 'select' &&
    !busy &&
    !inAction &&
    (historyInput?.parts ?? parts).reduce(
      (count, p) => count + (hidden.has(p.id) ? 0 : p.indices.length),
      0,
    ) <= 300000 &&
    [
      'select',
      'hole-modify',
      'edge-finish',
      'wall-modify',
      'heal-feature',
    ].includes(editorTab),
  async (id, triangle, point) => {
    if (editorTab === 'wall-modify' || editorTab === 'heal-feature')
      return 'Face';
    const part = (historyInput?.parts ?? parts).find((p) => p.id === id);
    const edge = await nearFinishEdge(
      part,
      { triangle: triangle!, point }, // a hit on a part has a triangle
      editorTab === 'select' ? 5 : 18,
    );
    return edge
      ? isHoleRim(edge)
        ? 'Hole rim'
        : edge.circle
          ? 'Circular edge'
          : edge.corner && activeEdgeScope() === 'corner'
            ? 'Rounded corner'
            : 'Edge'
      : 'Face';
  },
);
const scaleCar = mountScaleCar(stage, $('#canvas-wrap')!, syncPickTools);
// The section view and the wall thickness view each close the other: both colour or cut the parts shown.
let thicknessView: ReturnType<typeof mountThicknessView> | null = null;
const sectionView = mountSectionView(stage as unknown as Parameters<typeof mountSectionView>[0], call, $('#view-tools')!, $('#canvas-wrap')!, () => {
  scaleCar.close();
  thicknessView?.close();
});
thicknessView = mountThicknessView(stage as unknown as Parameters<typeof mountThicknessView>[0], call, $('#view-tools')!, $('#canvas-wrap')!, () => {
  scaleCar.close();
  sectionView.close();
});
const surfaceCache = new WeakMap<object, ReturnType<typeof pickedGridSurface>>();
let activeGrid: ReturnType<typeof pickedGridSurface> | null | undefined = null;
const viewSelector = mountViewSelector(stage as unknown as Parameters<typeof mountViewSelector>[0], $('#canvas-wrap')!, () =>
  gridCameraFrame(activeGrid) as ReturnType<NonNullable<Parameters<typeof mountViewSelector>[2]>>,
);
function updateGridView() {
  stage.setFaceGrid(
    activeGrid,
    activeGrid?.config.visible ? activeGrid.resolved : null,
  );
  viewSelector.refresh();
}
const gridControls = mountGridControls(
  $('#view-tools')!,
  $('#canvas-wrap')!,
  updateGridView,
);
function refreshWorkplane() {
  const editor = project.mode === 'editor';
  const face =
    editor &&
    !editing &&
    !hidden.has(selected) &&
    selectedFaces.length === 1 &&
    selectedFaces[0].planar &&
    selectedFaces[0].seed &&
    selectedFaces[0].loops?.length
      ? selectedFaces[0]
      : null;
  const record =
    editor && !face && activeSketchId
      ? project.editor.ops.find(
          (op) => op.id === activeSketchId && op.type === 'sketch',
        )
      : null;
  if (face) {
    if (!surfaceCache.has(face))
      surfaceCache.set(face, pickedGridSurface(face));
    activeGrid = surfaceCache.get(face);
  } else if (record) {
    const sketch = sketchRecord(record);
    if (surfaceCache.get(record)?.frame !== sketch.frame)
      surfaceCache.set(record, savedGridSurface(record as Parameters<typeof savedGridSurface>[0], sketch));
    activeGrid = surfaceCache.get(record);
  } else activeGrid = null;
  gridControls(activeGrid, record as Parameters<typeof gridControls>[1], editor);
  updateGridView();
}
const setGuides = createModelGuides($('#viewport')!, stage, (changed) => {
  // A plane drag updates X and Y together. Store both fields and schedule a
  // single live model rebuild through the normal inspector input handler.
  for (const field of changed.slice(0, -1)) storeField(field);
  changed.at(-1)?.dispatchEvent(new Event('input', { bubbles: true }));
});
/** Off-road parts take the colours of their ground, and get a button that lifts them off the road. */
function lookOffroad(shown: Project, list: Part[]) {
  stage.offroad = shown.mode === 'track' ? (shown.track.params as unknown as OffroadLook) : null;
  const button = $('[data-action="offroad-lift"]')!; // in shell()
  button.hidden = !list.some(liftsOff);
  if (button.hidden) stage.offroadLifted = false;
  button.setAttribute('aria-pressed', String(Boolean(stage.offroadLifted)));
}
const live = createLivePreview({
  build: (trial: Trial): Promise<Part[]> => call('preview', trial.next),
  show(trial: Trial, result: Part[]) {
    // A special's one-braid runs follow the settings being tried.
    const runs = document.querySelector('[data-island-runs]');
    const tried = trial.next?.track?.params;
    if (runs && tried?.special) runs.textContent = islandRunText(islandRuns(tried as SpecialPiece));
    // And so does a pit lane's tightest bend.
    const bend = document.querySelector('[data-pit-bend]');
    if (bend && tried?.special?.type === 'pit') bend.textContent = pitBendText(tried as SpecialPiece);
    if (
      project.mode === 'track' &&
      result.length &&
      !result.some((p) => p.id === trial.selectId)
    ) {
      selected = result[0].id;
      trial = { ...trial, selectId: selected };
    }
    shownDraft = { trial, result };
    const frameFirst =
      trial.op?.type === 'createSolid' &&
      !(historyInput?.parts ?? parts).length &&
      previewFitId !== trial.op.id;
    lookOffroad(trial.next, result);
    stage.setParts(result, frameFirst, hidden);
    if (frameFirst) previewFitId = trial.op!.id; // frameFirst needs an op
    stage.select(trial.selectId, hidden);
    if (project.mode === 'editor' && isFaceTool(editorTab)) {
      stage.setPickSource(
        toolPart(),
        historyInput ? [] : parts.map((p) => p.id),
      );
      if (focusedField === 'tolerance' && region)
        stage.highlightRegions(selected, selectedFaces);
    }
    renderParts(result, trial.selectId);
    livePartCount(result.length);
    updateGuides();
  },
  fail: showDraftError,
});
async function exportOffroad(file: OffroadFile, ending: string, done: string) {
  const { next } = candidate();
  download(cleanName(next.name) + ending, await call('offroadSTL', { params: next.track.params, file }), 'model/stl');
  status(done);
}
const current = () => parts.find((p) => p.id === selected);
// While revising an operation, its numerical frame and triangle IDs belong
// to the project immediately before that operation.
function toolPart() {
  return historyInput?.parts.find((part) => part.id === selected) ?? current();
}
// The arc a curved part was made on, for the radial split's first settings; null for a straight one.
const arcs = new WeakMap<object, EstimatedArc | null>();
function partArc(part: ReturnType<typeof toolPart>) {
  if (!part?.positions || !part.indices) return null;
  if (!arcs.has(part.positions)) arcs.set(part.positions, estimateArc(part.positions, part.indices));
  return arcs.get(part.positions) ?? null;
}
function moveProfiles(saved?: EditOp | null) {
  if (!selectionReplaced && saved?.faces) return saved.faces;
  if (region?.planar) return faceProfiles(region);
  if (!selectionReplaced && saved?.frame && saved?.loops)
    return [{ frame: saved.frame, loops: saved.loops }];
  return [];
}
function movePlan(profiles: ReturnType<typeof faceProfiles>, mode: string, value: number) {
  const part = toolPart();
  return part && profiles.length
    ? planFaceHeights(part.positions, profiles, mode, value)
    : null;
}
function faceMoveState(form: FieldForm | null, saved?: EditOp | null) {
  const mode = form?.elements.faceMoveMode?.value;
  if (!mode) return {};
  const profiles = moveProfiles(saved);
  const value = (
    mode === 'height' ? form.elements.faceHeight : form.elements.faceDistance
  ).valueAsNumber;
  return { profiles, mode, value, plan: movePlan(profiles, mode, value) };
}
function trimFrame(part: Part, saved?: EditOp | null) {
  if (editorTab !== 'trim-top') return region ?? saved?.frame;
  if (!part) return null;
  const { min, max } = part.bounds;
  return {
    origin: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, max[2]],
    normal: [0, 0, 1],
    u: [1, 0, 0],
    v: [0, 1, 0],
  };
}
/** The section STL Edit shows: the one of the open tool, or of what is chosen on the model. */
const openSection = () => {
  if (pickMode === 'measure') return 'faces';
  if (editorTab !== 'select') return sectionOf(editorTab);
  return region || pickedEdges.length || activeSketchId || (!parts.length && editorSection !== 'repair') ? 'faces' : editorSection;
};
// Undo keeps up to 30 projects. The embedded source STL (often megabytes of
// base64) is never changed in place (a new source is a new object), so every
// copy shares it instead of duplicating it.
const clone = (p: Project): Project => {
  const source = p.editor?.source;
  if (!source) return structuredClone(p);
  const copy = structuredClone({ ...p, editor: { ...p.editor, source: null } }) as unknown as Project;
  copy.editor.source = source;
  return copy;
};
// STL parts saved to the Library, by the model source they were saved from.
/** An STL part's link to the Library: the part, what it is based on, its name and whether it is an upload. */
type StlLink = NonNullable<Project['stlPart']> & { name?: string; original?: boolean };
const savedStlParts = new WeakMap<EditorSource, StlLink>();
const uid = () =>
  globalThis.crypto.randomUUID?.() ??
  Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
function notice(message: string) {
  const el = $('#notice')!;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    el.hidden = true;
  }, 12000);
}
function reportActionError(error: unknown) {
  if ((error as DraftError).warning && (error as DraftError).warning === activeWarning) {
    $('#live-status')?.focus();
    return;
  }
  notice((error as DraftError).message ?? String(error));
}
$('#notice')!.onclick = () => {
  $('#notice')!.hidden = true;
};
function status(message: string) {
  $('#status')!.textContent = message;
}
function clearPick() {
  finishEdge = null;
  pickedEdges = [];
  region = null;
  selectedFaces = [];
  extendPicks = false;
  selectionReplaced = false;
  pickSeed = null;
  repickError = null;
  queuedRepick = null;
  clearTimeout(repickTimer);
  pickGeneration++;
  stage.clearHighlight();
  measurePoints = [];
  $('#model-info')!.textContent = '';
}
const draftKey = () =>
  [
    project.mode,
    project.mode === 'track' ? trackTab : editorTab,
    project.mode === 'track'
      ? ''
      : (editing ??
        (assemblyTab(editorTab)
          ? [selected, ...[...assemblyPeers].sort()].join(',')
          : isSolidTool(editorTab)
            ? [selected, activeSketchId].join(',')
            : selected)),
  ].join('|');
// An action is running: other clicks and shortcuts wait their turn. The
// attribute lets tests (and assistive tools) see that Foundry is not idle.
function acting(v: boolean) {
  inAction = v;
  document.getElementById('app')?.toggleAttribute('data-acting', v);
}
function lock(v: boolean) {
  busy = v;
  $('#app')!.setAttribute('aria-busy', String(v));
  $('#inspector')!.inert = v;
  if (v) status('Updating geometry…');
}
function persist() {
  const snapshot = project;
  saveChain = saveChain
    .then(() => autosave(snapshot))
    .then(() => {
      savedState = 'Saved on this device';
      if (!busy) status(savedState);
    })
    .catch(() => {
      savedState = 'Use Save to keep a project file';
      if (!busy) status(savedState);
    });
}
async function rebuild(
  next: Project,
  {
    record = true,
    fit = false,
    selectId,
    save = true,
    onError,
  }: { record?: boolean; fit?: boolean; selectId?: string; save?: boolean; onError?: (e: unknown) => void } = {},
) {
  if (busy) return false;
  cancelLive();
  lock(true);
  pickGeneration++;
  try {
    const result: Part[] = await call('build', next);
    sketchPlacements =
      next.mode === 'editor' && next.editor.ops.some((op) => op.attachment)
        ? new Map(await call('sketchPlacements'))
        : new Map();
    if (record) {
      history.push(project);
      if (history.length > 30) history.shift();
      future = [];
    }
    if (fit) {
      hidden.clear();
      expandedPartGroups.clear();
    }
    formDrafts.clear();
    creationDefaults.clear();
    trackFields.clear();
    trackBaselines.clear();
    previousTrackFields.clear();
    toolArmed = false;
    newEditId = null;
    previewFitId = null;
    project = next;
    // Another piece than the one opened for a layout: nothing to bring back.
    if (layoutEdit?.job.kind === 'copy' && next.layoutCopy !== layoutEdit.token) showLayoutReturn(null);
    if (project.mode === 'editor') {
      editorTab = 'select';
      pickMode = 'select';
      art = null;
      formKind = null;
      editing = null;
    }
    parts = result;
    if (!next.editor.ops.some((op) => op.id === activeSketchId) || parts.length)
      activeSketchId = null;
    if (!parts.length && !activeSketchId)
      activeSketchId = next.editor.ops
        .filter((op) => op.type === 'sketch')
        .at(-1)?.id;
    assemblyPeers.clear();
    assemblyFaces.clear();
    pendingMate = null;
    selected = result.some((p) => p.id === (selectId ?? selected))
      ? (selectId ?? selected)
      : result[0]?.id;
    hidden = new Set(
      [...hidden].filter((id) => parts.some((p) => p.id === id)),
    );
    clearPick();
    if (!record || !editing || !next.editor.ops.some((op) => op.id === editing))
      editing = null;
    const drawing = next.editor.ops.find((op) => op.id === activeSketchId);
    stage.setDesignBounds(
      next.mode !== 'editor'
        ? []
        : drawing
          ? sketchLines(sketchRecord(drawing))
          : [
              [
                [-25, -25, 0],
                [25, 25, 0],
              ],
            ],
    );
    lookOffroad(project, parts);
    stage.setParts(parts, fit, hidden);
    stage.select(selected, hidden);
    render();
    if (save) persist();
    return true;
  } catch (e) {
    if (onError) onError(e);
    else notice((e as Error).message);
    return false;
  } finally {
    lock(false);
    status(savedState);
  }
}
// The parts are folded away under a pack's pieces, and open everywhere else.
// Each of the two keeps how it was left.
const partsOpen = { pack: false, other: true };
let partsView: 'pack' | 'other' = 'other';
function showPartsBox(inPack: boolean) {
  const box = $<HTMLDetailsElement>('#parts-box')!; // in shell()
  const view = inPack ? 'pack' : 'other';
  if (view === partsView) return;
  partsOpen[partsView] = box.open;
  partsView = view;
  box.open = partsOpen[view];
}
function renderInspector() {
  $('#move-selected')!.hidden = !(
    project.mode === 'editor' &&
    editorTab === 'select' &&
    pickMode === 'select' &&
    !activeSketchId &&
    !hidden.has(selected) &&
    toolPart()
  );
  if (
    pendingMate &&
    (project.mode !== 'editor' ||
      editorTab !== 'align-parts' ||
      pickMode === 'measure')
  ) {
    pendingMate = null;
    stage.select(selected, hidden, assemblyPeers);
  }
  if (
    historyInput &&
    (historyInput.project !== project || historyInput.id !== editing)
  ) {
    const oldId = historyInput.id;
    clearPick();
    historyInput = null;
    // A successful build already releases its prefix. On a plain tool switch
    // release it here as well so a large mesh stays live only while editing it.
    void call('forgetHistory', oldId).catch(() => {});
    showCommitted();
  }
  unmountHandles?.();
  unmountHandles = null;
  const op = project.editor.ops.find((o) => o.id === editing);
  const draft = inspectorDraft(formDrafts);
  let defaultTrimAmount, trimDimension, defaultFaceHeight;
  if (project.mode === 'editor') {
    $('#track-sections')!.innerHTML = sectionNav(openSection(), !!(historyInput?.parts ?? parts).length);
    if (editorTab === 'move-face') {
      const plan = movePlan(moveProfiles(op), 'offset', 0);
      const start = plan?.changes[0]?.start;
      if (Number.isFinite(start)) defaultFaceHeight = Number(start!.toFixed(6)); // finite
    } else if (editorTab === 'trim-top' || editorTab === 'trim-face') {
      const part = toolPart(),
        frame = trimFrame(part, op);
      if (part && frame) {
        const { face, min } = faceTrimMetrics(
          part.positions,
          frame,
          'remove',
          0,
        );
        defaultTrimAmount = +Math.min(2, (face - min) / 2).toPrecision(6);
        trimDimension =
          Math.abs(frame.normal[2]) > 0.999999
            ? 'Height left'
            : 'Thickness left';
      }
    }
  }
  refreshWorkplane();
  const display =
    project.mode === 'track' && draft.kind
      ? {
          ...project,
          track: {
            ...project.track,
            params: { ...project.track.params, kind: draft.kind },
          },
        }
      : project;
  // The sections where a pack piece has settings of its own.
  const ownTabs = new Set<string>(
    project.mode === 'track' && project.libraryPiece && currentPack?.id === project.libraryPiece.collectionId
      ? [...packDifferences(project.track.params, currentPack.rules)].map((s) => PACK_SECTION_TAB[s])
      : [],
  );
  if (project.mode === 'track')
    $('#track-sections')!.innerHTML = trackNavigation(trackTab, ownTabs);
  renderScope();
  replacePropertyPanel(
    $('#inspector')!,
    project.mode === 'track'
      ? 'track/' + trackTab + '/' + (project.libraryPiece?.pieceId ?? '')
      : 'editor/' + (pickMode === 'measure' ? 'measure' : editorTab + '/' + (editorTab === 'select' ? openSection() : toolView)),
    (project.mode === 'track'
      ? trackInspector(display, trackTab, draft, project.libraryPiece ? { own: ownTabs.has(trackTab) } : null)
      : editorInspector(editorTab, {
          creation: { ...creationContext(), draft },
          features: { ...featureContext(op), draft } as EditorInspectorState['features'],
          activeSketch:
            activeSketchId &&
            project.editor.ops.some((op) => op.id === activeSketchId)
              ? sketchRecord(
                  project.editor.ops.find((op) => op.id === activeSketchId)!,
                )
              : null,
          assemblyParts: selectedParts(),
          assemblyFaces,
          pendingMate,
          assemblyDraft: draft,
          section: openSection(),
          view: toolView,
          step: op ? project.editor.ops.indexOf(op) + 1 : undefined,
          partCount: parts.length,
          part: toolPart(),
          region,
          selectionCount:
            selectedFaces.length ||
            (!selectionReplaced && op?.tool === 'move-face'
              ? (op.faceCount ?? 1)
              : 0),
          selectionReplaced,
          extendPicks,
          art,
          op,
          profileKind: draft.profileKind ?? formKind,
          defaultTrimAmount,
          defaultFaceHeight,
          trimDimension,
          splitKind: draft.splitKind ?? splitKind,
          axis: draft.axis ?? axis,
          tolerance: selectedFaces[0]?.boundaryAngle ?? tolerance,
          measuring: pickMode === 'measure',
          distance: distanceMeasured(),
          // A road sent from a curve knows its arc; any other piece has it read from its mesh.
          arc: (project.editor.source as Source).arc ?? (editorTab === 'split' ? partArc(toolPart()) : null),
        })) + helpPill(project.mode === 'track' ? 'track/' + trackTab : 'editor/' + (pickMode === 'measure' ? 'measure' : editorTab)),
  );
  const form = $<FieldForm>('#settings-form');
  formBaselines = {};
  renderBridgeProfiles($('[data-bridge-profile]'), shownDraft?.result ?? parts);
  const creationKey = draftKey();
  if (isSolidTool(editorTab) && !creationDefaults.has(creationKey))
    creationDefaults.set(creationKey, {});
  for (const el of form?.elements ?? []) {
    if (!el.name) continue;
    formBaselines[el.name] = baselineValue(el, op);
    if (project.mode === 'editor' && isSolidTool(editorTab)) {
      const original = creationDefaults.get(creationKey)!; // set above
      original[el.name] ??= formBaselines[el.name];
      formBaselines[el.name] = original[el.name];
    }
    if (el.name && el.name in draft) {
      if (el.type === 'checkbox') el.checked = draft[el.name];
      else el.value = draft[el.name];
    }
  }
  syncOperationControls(form, faceMoveState(form, op).plan);
  syncTrackShapeControls(form);
  if (isFeatureTool(editorTab) && form) syncFeatureForm(form, op);
  if (form?.elements.trimMode)
    form.dataset.trimMode = form.elements.trimMode.value;
  if (project.mode === 'editor' && editorTab === 'transform')
    bindSizeControls(form, toolPart());
  addRestoreControls(form);
  if (form) mountFriendlyControls(form);
  if (project.mode === 'track') renderPrintFit();
  if (project.mode === 'track' && formDrafts.has(draftKey())) {
    trackFields.set(draftKey(), values(form!, false)); // a track page has its form
    trackBaselines.set(draftKey(), {
      ...trackBaselines.get(draftKey()),
      ...formBaselines,
    });
  }
  if ($('#border-handles')) {
    const form = $<FieldForm>('#settings-form')!, // the border handles are in it
      p = { ...project.track.params };
    for (const el of form.elements) {
      if (el.type === 'number' && Number.isFinite(el.valueAsNumber))
        (p as Record<string, unknown>)[el.name] = el.valueAsNumber;
    }
    for (const side of ['outer', 'inner']) {
      const percent = p[(side + 'ApexPercent') as keyof typeof p] as number;
      if (Number.isFinite(percent)) (p as Record<string, unknown>)[side + 'ApexPosition'] = percent / 100;
    }
    p.borderSide = form.elements.borderSide.value;
    const lengths: Record<string, number> = {};
    for (const side of ['outer','inner'] as const)
      lengths[side] = borderRunLength(project.track,side);
    try { readTrackShapeFields(values(form,false),{ ...project.track,params:p }); } catch { /* The draft status shows incomplete fields. */ }
    unmountHandles = mountBorderHandles($('#border-handles')!, p, (changes) => {
      for (const [k, v] of Object.entries(changes)) {
        const el = form.elements[k];
        if (!el) continue;
        el.value = v as unknown as string;
        storeField(el);
        focusedField = k;
      }
      updateRestoreControls();
      refreshLive();
    }, lengths);
  }
  refreshLive();
}
function render() {
  const track = project.mode === 'track';
  $('.workspace')!.dataset.mode = project.mode;
  $('#creation-label')!.textContent = track
    ? project.libraryPiece
      ? 'Track pack'
      : 'Create track'
    : 'Parts and steps';
  renderPackRail(track);
  renderScope(false);
  // STL Edit: Save to Library, and what this part is based on.
  $('.stage-head [data-action="save-stl-part"]')!.hidden = track;
  const stlLink = $('#stl-link')!;
  const linkLabel = track
    ? ''
    : project.stlPart?.source?.label
      ? 'Based on ' + project.stlPart.source.label
      : project.stlPart?.basedOn
        ? 'Edited copy of a Library part'
        : '';
  stlLink.hidden = !linkLabel;
  stlLink.textContent = linkLabel;
  $('#parts-heading')!.textContent = track ? 'Parts of this piece' : 'Parts';
  showPartsBox(track && Boolean(project.libraryPiece));
  if (!track) $<HTMLDetailsElement>('#parts-box')!.open = true; // a plain list there
  $('[data-action="new-custom"]')!.hidden = !track;
  $('#edit-head')!.hidden = $('#edit-foot')!.hidden = track;
  $('.track-selection')!.hidden = !track;
  $('#editor-selection-meta')!.hidden = track;
  const nameSlot = track ? $('#track-name-slot')! : $('#editor-selection-meta')!;
  const selectedName = $('#selected-name')!;
  if (selectedName.parentElement !== nameSlot) nameSlot.append(selectedName);
  // Home and the Planner cover the workspace; only one tab is the current one.
  const inWorkspace = !homeOpen && !planning && !libraryOpen && !settingsOpen;
  $('[data-action="mode-track"]')!.setAttribute('aria-pressed', String(track && inWorkspace));
  $('[data-action="mode-editor"]')!.setAttribute('aria-pressed', String(!track && inWorkspace));
  $('#project-name')!.textContent = project.name;
  $('#model-title')!.textContent = track
    ? !project.libraryPiece &&
      project.track.sourceName &&
      project.track.params.kind === 'import'
      ? project.track.sourceName
      : project.name
    : project.editor.source.empty
      ? project.name
      : project.editor.source.label;
  const rename = $('#rename-project')!;
  rename.classList.toggle('name-repeated', $('#model-title')!.textContent === project.name);
  rename.setAttribute('aria-label', 'Rename project ' + project.name);
  $('.creation-actions [data-action="import-context"]')!.title = 'Import a Circuit drawing';
  $('[data-action="mode-track"]')!.classList.toggle('active', track && inWorkspace);
  $('[data-action="mode-editor"]')!.classList.toggle('active', !track && inWorkspace);
  $<HTMLButtonElement>('[data-action="undo"]')!.disabled = !history.length;
  $<HTMLButtonElement>('[data-action="redo"]')!.disabled = !future.length;
  const names = new Map(parts.map((p) => [p.id, p.name]));
  $('#history')!.innerHTML = track ? '' : stepRows(project.editor.ops, project.editor.off, (id) => names.get(id), editing);
  $('#plate-size')!.textContent =
    fmt(project.plate.width) + ' × ' + fmt(project.plate.depth) + ' mm';
  syncPickTools();
  renderParts(
    shownDraft?.result ?? historyInput?.parts ?? parts,
    shownDraft?.trial.selectId ?? selected,
  );
  renderInspector();
}
function syncPickTools() {
  const modes: [string, boolean][] = [
    ['pick', pickMode === 'select' && !scaleCar.active],
    ['measure', pickMode === 'measure'],
  ];
  for (const [action, active] of modes) {
    const button = $('[data-action="' + action + '"]')!;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}
// Small pictures of the parts, kept with the mesh each was drawn from.
const partArt = new WeakMap<Float32Array, string>();
let designArt = '',
  railHeadDrawn = '',
  partArtist: ReturnType<typeof createPartPictures> | undefined,
  partArtTimer: ReturnType<typeof setTimeout> | undefined;
function drawPartArt(list: Part[]) {
  clearTimeout(partArtTimer);
  partArtTimer = setTimeout(() => {
    if (project.mode !== 'editor') return;
    // A scan of millions of triangles is not worth the wait.
    const light = list.filter((p) => p.indices.length < 900_000);
    partArtist ??= createPartPictures();
    if (!partArtist) return;
    const grey = () => 0xa9adb3;
    for (const p of light) {
      if (!partArt.has(p.positions)) partArt.set(p.positions, partArtist.draw([p], grey));
      const box = $('[data-part-picture="' + CSS.escape(p.id) + '"]');
      if (box) box.innerHTML = '<img src="' + partArt.get(p.positions) + '" alt="">';
    }
    designArt = light.length === 1 ? partArt.get(light[0].positions)! : light.length ? partArtist.draw(light, grey) : '';
    const whole = $('#edit-head [data-part-picture]');
    if (whole && designArt) whole.innerHTML = '<img src="' + designArt + '" alt="">';
  }, 200);
}
function renderParts(displayParts: Part[] = parts, displayId: string | undefined = selected) {
  // Follow the last successful build, even while another live edit is pending.
  const displayedTrack = project.mode === 'track'
    ? (shownDraft?.trial.next.track ?? project.track)
    : null;
  scaleCar.update(displayedTrack, displayParts, hidden);
  renderBridgeProfiles($('[data-bridge-profile]'), displayParts);
  const isEditor = project.mode === 'editor';
  const rows =
    isEditor && assemblyTab(editorTab)
      ? (historyInput?.parts ?? parts)
      : displayParts;
  $('#part-count')!.textContent = rows.length as unknown as string;
  if (!isEditor) {
    const list = $('#parts')!;
    const focused =
      list.contains(document.activeElement) && document.activeElement!.id; // inside the list
    trackPartGroups = groupTrackParts(rows);
    list.innerHTML = trackPartsMarkup(
      trackPartGroups,
      expandedPartGroups,
      hidden,
      displayId,
    );
    if (focused)
      document.getElementById(focused)?.focus({ preventScroll: true });
  } else {
    const sizeOf = ({ bounds: { min, max } }: Part) => max.map((n: number, i: number) => fmt(n - min[i])).join(' × ') + ' mm';
    const chosen = assemblyTab(editorTab) ? selected : displayId;
    $('#parts')!.innerHTML = partRows({
      parts: rows.map((p) => ({ id: p.id, name: p.name, size: sizeOf(p), picture: partArt.get(p.positions) })),
      selected: new Set([...(chosen ? [chosen] : []), ...assemblyPeers]),
      hidden,
      joining: openSection() === 'join',
    });
    if (!rows.length) designArt = '';
    const head = railHead(project.editor.source.empty ? project.name : project.editor.source.label, rows.length, designArt);
    // Redrawn only when it differs: its menu can be open.
    if (head !== railHeadDrawn) $('#edit-head')!.innerHTML = railHeadDrawn = head;
    drawPartArt(rows);
    const sketches = availableOps().filter((op) => op.type === 'sketch');
    if (sketches.length)
      $('#parts')!.insertAdjacentHTML(
        'beforeend',
        '<h3 class="edit-heading">Sketches<span>' + sketches.length + '</span></h3>' +
          sketches
            .map(
              (op) =>
                '<button type="button" class="sketch-row' +
                (op.id === activeSketchId ? ' active' : '') +
                '" data-sketch="' +
                esc(op.id) +
                '">' +
                icon('sketch') +
                esc(op.name) +
                '</button>',
            )
            .join(''),
      );
  }
  const part = displayParts.find((p) => p.id === displayId) ?? displayParts[0],
    b = part?.bounds;
  const selectedRow =
    part && !isEditor ? document.getElementById('assembly-select-' + part.id) : null;
  $('#selected-name')!.textContent = selectedRow?.title ?? part?.name ?? '—';
  $('#selected-size')!.textContent = b
    ? b.max.map((n: number, i: number) => fmt(n - b.min[i])).join(' × ') + ' mm'
    : '—';
  const fit = $('#fit-result')!,
    bad = displayParts.filter((p) => !p.fit.fits);
  const fitLabel =
    bad.length && bad.length < displayParts.length && part?.fit.fits
      ? bad.length + ' other over plate'
      : bad.length + ' over plate';
  fit.innerHTML =
    icon(bad.length ? 'warning' : 'check') +
    (bad.length ? fitLabel : 'Fits plate');
  fit.title = bad.length
    ? 'Exceeds the print plate: ' + bad.map((p) => p.name).join(', ')
    : 'Check print plate and segmentation';
  fit.classList.toggle('warn', !!bad.length);
  fit.hidden = !displayParts.length;
  const plateFit = $('#plate-fit')!;
  plateFit.hidden = !bad.length;
  plateFit.textContent = bad.length === 1 ? '1 part too big' : bad.length + ' parts too big';
  tooBig = displayParts.length ? bad : null;
  if (isEditor) $('#edit-foot')!.innerHTML = railFoot(bad.length, project.plate, displayParts.length);
  renderPrintFit();
  $<HTMLButtonElement>('[data-action="export-menu"]')!.disabled = !displayParts.length;
  $<HTMLButtonElement>('[data-action="edit-part"]')!.disabled = !part;
  $<HTMLButtonElement>('[data-action="reveal-selected"]')!.disabled = !part;
  $('#mesh-info')!.textContent =
    displayParts.length +
    (displayParts.length === 1 ? ' part · ' : ' parts · ') +
    fmt(displayParts.reduce((n, p) => n + p.indices.length / 3, 0)) +
    ' triangles';
}

function selectableParts() {
  return (
    (project.mode === 'track' ? shownDraft?.result : historyInput?.parts) ??
    parts
  );
}

function setPartGroupOpen(id: string, open: boolean) {
  const toggle = $('#parts [data-toggle-part-group="' + CSS.escape(id) + '"]');
  if (!toggle) return;
  if (open) expandedPartGroups.add(id);
  else expandedPartGroups.delete(id);
  toggle.setAttribute('aria-expanded', String(open));
  document.getElementById(toggle.getAttribute('aria-controls')!)!.hidden = !open; // a group toggle controls its list
}

function revealTrackPart(id: string | undefined, focus = false) {
  if (project.mode !== 'track' || !id) return;
  const row = $('#parts [data-part="' + CSS.escape(id) + '"]');
  if (!row) return;
  const panelToggle = $('#project-toggle')!;
  const drawer = panelToggle.getClientRects().length > 0;
  if (focus && drawer && panelToggle.getAttribute('aria-expanded') !== 'true')
    panelToggle.click();
  if (focus) $<HTMLDetailsElement>('#parts-box')!.open = true;
  setPartGroupOpen(row.closest<HTMLElement>('[data-part-group]')!.dataset.partGroup!, true); // every part row is in a group
  if (focus) row.focus({ preventScroll: true });
  if (!drawer || panelToggle.getAttribute('aria-expanded') === 'true')
    row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function startMatePick(moving: boolean) {
  const target = $<FieldForm>('#settings-form')!.elements.assemblyTarget.value;
  const id = moving ? target : selectedParts().find((p) => p.id !== target)?.id;
  if (!id) return;
  cancelLive();
  pendingMate = id;
  pickGeneration++;
  stage.clearHighlight();
  const onlyChosenPart = new Set(
    (historyInput?.parts ?? parts).filter((p) => p.id !== id).map((p) => p.id),
  );
  stage.select(id, onlyChosenPart);
  renderInspector();
}
function toggleAssemblyMember(id: string) {
  if (!parts.some((p) => p.id === id) || historyInput) {
    notice('Finish changing this step first, then choose the parts.');
    return;
  }
  cancelLive();
  clearPick();
  editing = null;
  pickMode = 'select';
  editorTab = 'select';
  editorSection = 'join';
  toolArmed = false;
  pendingMate = null;
  activeSketchId = null;
  assemblyFaces.clear();
  if (id === selected) {
    if (assemblyPeers.size) {
      selected = [...assemblyPeers][0];
      assemblyPeers.delete(selected);
    }
  } else if (!assemblyPeers.delete(id)) assemblyPeers.add(id);
  stage.select(selected, hidden, assemblyPeers);
  render();
}
function choosePart(id: string, { keepSurface = false } = {}) {
  activeSketchId = null;
  assemblyPeers.clear();
  assemblyFaces.clear();
  pendingMate = null;
  selected = id;
  if (project.mode === 'track') {
    const role = selectableParts().find((part) => part.id === id)?.role;
    if (shownDraft)
      shownDraft = {
        ...shownDraft,
        trial: { ...shownDraft.trial, selectId: id },
      };
    // Selecting a part opens its own section, unless a section that covers
    // every part (Cross-section, Markings, Print) is already open.
    const keep = ['profile', 'markings', 'print'].includes(trackTab);
    if (role === 'border' && !['markings', 'print'].includes(trackTab)) trackTab = 'borders';
    if (role === 'clip' || role === 'retainer') trackTab = 'joints';
    if (role === 'barrier' || role === 'fence') trackTab = 'trackside';
    if (role === 'offroad') trackTab = 'offroad';
    if (['support', 'turnout', 'turnoutArm', 'turnoutBearing', 'turnoutInsert', 'turnoutSlider', 'turnoutShuttle', 'motorMount', 'driveTemplate'].includes(role)) trackTab = 'geometry';
    if (role === 'road' && !keep) trackTab = 'geometry';
    focusedField = '';
  }
  if (!keepSurface) {
    clearPick();
    editing = null;
  }
  stage.select(id, hidden);
  render();
}
async function picked(id: string, triangle: number | null | undefined, point: number[], { shiftKey = false } = {}) {
  // The drawing being shaped takes the clicks on its shapes.
  if (studio) {
    studio.pick(id, shiftKey);
    return;
  }
  if (busy || inAction) return;
  if (
    project.mode === 'editor' &&
    editorTab === 'align-parts' &&
    pickMode !== 'measure'
  ) {
    if (!pendingMate) {
      notice('Choose Pick moving face or Pick reference face first.');
      return;
    }
    if (pendingMate !== id) {
      notice(
        'Pick a face on ' +
          (selectedParts().find((p) => p.id === pendingMate)?.name ??
            'the requested part') +
          '.',
      );
      return;
    }
    const token = pickGeneration,
      wanted = pendingMate;
    let face: Picked;
    try {
      face = await call('pick', {
        id,
        triangle,
        point,
        tolerance: 1,
        historyId: historyInput?.id,
      });
    } catch (err) {
      if (token === pickGeneration && pendingMate === wanted)
        notice((err as Error).message);
      return;
    }
    if (
      token !== pickGeneration ||
      editorTab !== 'align-parts' ||
      pendingMate !== wanted
    )
      return;
    if (!face.planar) {
      notice('Pick a flat face to mate these parts.');
      return;
    }
    assemblyFaces.set(id, { point, normal: face.normal });
    pendingMate = null;
    stage.select(selected, hidden, assemblyPeers);
    stage.highlightFaces(id, face.triangleIndices);
    toolArmed = true;
    renderInspector();
    return;
  }
  if (pickMode === 'measure') {
    if (measurePoints.length === 2 || measurePart !== id) measurePoints = [];
    measurePart = id;
    measurePoints.push(point);
    const d = distanceMeasured();
    $('#model-info')!.textContent =
      d != null ? fmt(d) + ' mm · point to point' : 'Pick the second point';
    if (project.mode === 'editor') {
      selected = id;
      stage.select(id, hidden);
      renderParts();
      renderInspector();
      if (d != null) status('Measured ' + fmt(d) + ' mm');
    }
    updateGuides();
    return;
  }
  const pickSource = historyInput;
  if (
    !selectableParts().some((p) => p.id === id) ||
    (pickSource && id !== selected) ||
    (shownDraft && project.mode === 'editor' && !isFaceTool(editorTab))
  ) {
    notice('Apply or cancel this change first, then click the model.');
    return;
  }
  if (project.mode === 'track') {
    if (scaleCar.place(selectableParts().find((p: Part) => p.id === id), point as Vec3)) return;
    choosePart(id);
    revealTrackPart(id);
    return;
  }
  if (!assemblyTab(editorTab) && assemblyPeers.size) {
    assemblyPeers.clear();
    assemblyFaces.clear();
    renderParts();
  }
  const canGroup = [
    'select',
    'move-face',
    'edge-finish',
    'hole-modify',
    'wall-modify',
    'hollow',
  ].includes(editorTab);
  if (shiftKey && !canGroup) {
    notice('This tool works on one face. Go back to choose several.');
    return;
  }
  const extend = (shiftKey || extendPicks) && canGroup;
  const seed: Seed = { id, triangle, point, source: pickSource, project };
  return enqueueSurface(seed, extend);
}

function enqueueSurface(seed: Seed, extend: boolean, whole = false) {
  repickError = null;
  // Existing members must use the latest boundary angle before deciding
  // whether the new member overlaps one of them.
  if (extend) queueRegroup();
  const fieldAngle = $<HTMLInputElement>('#settings-form [name="tolerance"]')?.valueAsNumber;
  const angle = Number.isFinite(fieldAngle) ? (fieldAngle as number) : tolerance;
  // A replace supersedes earlier picks. Every additive toggle runs in click
  // order, including when a large mesh takes longer than the next Shift-click.
  const token = extend ? pickGeneration : ++pickGeneration;
  const valid = () =>
    token === pickGeneration &&
    seed.source === historyInput &&
    seed.project === project &&
    !busy &&
    pickMode === 'select';
  const run = async () => {
    if (!valid()) return;
    if (
      extend &&
      editing &&
      !selectedFaces.length &&
      !pickedEdges.length &&
      !selectionReplaced
    )
      throw Error(
        'Click a face to replace the saved selection, then Shift-click to add faces.',
      );
    if (
      extend &&
      (selectedFaces.length || pickedEdges.length) &&
      seed.id !== selected
    )
      throw Error(
        'Choose faces on the same part. Click without Shift to select a different part.',
      );
    const edgeTool = editorTab === 'edge-finish' || editorTab === 'hole-modify';
    const tryEdge =
      !whole &&
      (edgeTool ||
        (editorTab === 'select' &&
          (!extend || pickedEdges.length || !selectedFaces.length)));
    const edge = tryEdge
      ? await nearFinishEdge(
          (historyInput?.parts ?? parts).find((p) => p.id === seed.id),
          seed as { triangle: number; point: number[] }, // a pick on a part has a triangle
          edgeTool ? 18 : 5,
        )
      : null;
    if (editorTab === 'hole-modify' && !isHoleRim(edge))
      throw Error(
        'Click the circular lip where an existing bore opens onto a flat surface.',
      );
    if (editorTab === 'edge-finish' && !edge)
      throw Error('Click closer to the edge, rounded corner or hole rim.');
    if (extend && pickedEdges.length > 1 && !edge && editorTab === 'select')
      throw Error(
        'Shift-click another edge, or click a face without Shift to start a new selection.',
      );
    const info = await resolveSurface(
      { ...seed, whole: whole || editorTab === 'wall-modify' },
      angle,
    );
    if (!valid()) return;
    const scope = activeEdgeScope();
    const nextEdges = edge
      ? toggleMember(edgesForScope(pickedEdges, scope), edge, extend, (a: Picked, b: Picked) =>
          sameFinishEdge(a, b, undefined, scope),
        )
      : [];
    let nextFaces: Picked[], nextRegion: Picked;
    if (edge) {
      nextFaces =
        nextEdges.length === 1 && (!extend || !pickedEdges.length)
          ? [info]
          : [];
      nextRegion = nextFaces[0] ?? null;
    } else if (
      editorTab === 'wall-modify' ||
      // A shell's openings: Shift-click adds a flat face facing any way.
      (editorTab === 'hollow' && extend && info.planar && !info.feature && selectedFaces.every((face) => face.planar && !face.feature)) ||
      (editorTab === 'select' &&
        extend &&
        info.planar &&
        !info.feature &&
        selectedFaces.every((face) => face.planar && !face.feature) &&
        (region?.wallGroup ||
          selectedFaces.some(
            (face) => dot3(info.normal, face.normal) < 0.99999,
          )))
    ) {
      if (!info.planar)
        throw Error(
          'Pick a flat wall, then Shift-click any other walls to include.',
        );
      nextFaces = toggleMember(selectedFaces, info, extend, sameSelectedFace);
      nextRegion = wallRegion(nextFaces);
    } else {
      nextFaces = updateFaceSelection(selectedFaces, info, extend);
      nextRegion = composeFaceSelection(nextFaces);
    }
    cancelLive();
    repickError = null;
    if (
      editing &&
      project.editor.ops.find((x) => x.id === editing)?.target !== seed.id
    )
      editing = null;
    selectedFaces = nextFaces;
    pickedEdges = nextEdges;
    region = nextRegion;
    selectionReplaced = true;
    pickSeed = selectedFaces.at(-1)?.seed ?? (nextEdges.length ? seed : null);
    activeSketchId = null;
    finishEdge = pickedEdges.at(-1) ?? null;
    const previousTrim =
      editorTab === 'trim-top' ? formDrafts.get(draftKey()) : null;
    if (isFaceTool(editorTab)) {
      toolArmed = Boolean(region || pickedEdges.length);
      if (editorTab === 'trim-top') {
        formDrafts.delete(draftKey());
        editorTab = 'trim-face';
      }
    }
    selected = seed.id;
    if (previousTrim) formDrafts.set(draftKey(), previousTrim);
    // A click on the model leaves a tool for the whole part.
    if (!isFaceTool(editorTab) && !isSolidTool(editorTab) && editorTab !== 'stretch-section') {
      editorTab = 'select';
      toolArmed = false;
    }
    stage.select(selected, hidden);
    stage.highlightRegions(selected, pickedEdges.length ? [] : selectedFaces);
    render();
  };
  selectionQueue = selectionQueue.then(run).catch((error) => {
    if (valid()) notice((error as Error).message);
  });
  return selectionQueue;
}

async function resolveSurface(seed: Seed, angle: number) {
  const { id, triangle, point, source } = seed;
  const info: Picked = await call('pick', {
    id,
    triangle,
    point,
    tolerance: angle,
    historyId: source?.id,
    preferPost: !seed.whole,
  });
  const delta = point.map((v, i) => v - info.origin[i]);
  const dot = (axis: number[]) => axis.reduce((n, v, i) => n + v * delta[i], 0);
  return {
    ...info,
    partId: id,
    seed,
    anchor: [dot(info.u), dot(info.v)],
    boundaryAngle: angle,
  };
}
function wallRegion(members: Picked[]) {
  const last = members.at(-1);
  if (members.length < 2) return last ?? null;
  if (members.every((face) => dot3(last.normal, face.normal) >= 0.99999))
    return composeFaceSelection(members);
  return { ...last, wallGroup: true, faceCount: members.length };
}

async function regroupSurfaces({ angle, token, version }: { angle: number; token: number; version: number }) {
  const valid = () =>
    token === pickGeneration &&
    version === angleGeneration &&
    !busy &&
    pickMode === 'select';
  if (!valid()) return;
  try {
    let members: Picked[] = [];
    for (const previous of selectedFaces) {
      const face = await resolveSurface(previous.seed, angle);
      if (!valid()) return;
      if (!members.some((member) => sameSelectedFace(member, face)))
        members = updateFaceSelection(members, face, true);
    }
    if (!members.length) return;
    const grouped = composeFaceSelection(members);
    cancelLive();
    selectedFaces = members;
    region = grouped;
    selectionReplaced = true;
    pickSeed = members.at(-1)?.seed ?? null;
    stage.highlightRegions(selected, selectedFaces);
    const note = $('#surface-note');
    if (note) note.textContent = surfaceNote(editorTab, region);
    const count = $('#selection-count');
    if (count) {
      count.textContent = selectionTitle(editorTab, region, toolPart());
      count.dataset.count = String(members.length);
    }
    refreshWorkplane();
    const tools = $('[data-face-tools]');
    if (tools) {
      tools.innerHTML = faceTools(region);
      for (const box of tools.querySelectorAll('details')) box.classList.add('sect');
    }
    refreshLive();
  } catch (error) {
    if (!valid()) return;
    repickError = error;
    cancelLive();
    showDraftError(error);
    const apply = $<HTMLButtonElement>('#settings-form [data-action="apply"]');
    if (apply) apply.disabled = true;
  }
}
// Pointer picks and boundary changes share one ordered queue. Intermediate
// angle requests can expire, while every Shift-click toggle runs once.
function queueRegroup() {
  clearTimeout(repickTimer);
  if (queuedRepick) {
    const request = queuedRepick;
    queuedRepick = null;
    selectionQueue = selectionQueue.then(() => regroupSurfaces(request));
  }
  return selectionQueue;
}
function updateBoundaryAngle(input: HTMLInputElement) {
  repickError = null;
  clearTimeout(repickTimer);
  queuedRepick = null;
  const version = ++angleGeneration;
  if (!input.validity.valid || pickMode !== 'select') {
    refreshLive();
    return;
  }
  live.cancel();
  liveStatus('updating', 'Updating selected surface…');
  queuedRepick = { angle: input.valueAsNumber, token: pickGeneration, version };
  repickTimer = setTimeout(queueRegroup, 130);
}
function distanceMeasured() {
  return measurePoints.length === 2
    ? Math.hypot(...measurePoints[1].map((n, i) => n - measurePoints[0][i]))
    : null;
}
function showDialog(title: string, body: string) {
  $('#dialog-content')!.innerHTML =
    '<header><h2>' +
    esc(title) +
    '</h2>' +
    tool('close-dialog', 'Close dialog', 'close') +
    '</header>' +
    body;
  if (!$<HTMLDialogElement>('#dialog')!.open) $<HTMLDialogElement>('#dialog')!.showModal();
  updateGuides();
}
function closeDialog() {
  $<HTMLDialogElement>('#dialog')!.close();
  dialogPlate = null;
  dialogPlateFit = null;
  updateGuides();
}
const row = (act: string, title: string, desc: string, ic: string) =>
  '<button class="choice-row" data-action="' +
  act +
  '">' +
  icon(ic) +
  '<span>' +
  esc(title) +
  '<small>' +
  esc(desc) +
  '</small></span>' +
  icon('arrow') +
  '</button>';
// What Open takes, everywhere it is offered. Circuit's track files end in
// .slotforge or .slotforge.json.
const CIRCUIT_FILES = '.slotforge,.json,.svg,.dxf';
const OPEN_FILES = '.slotfab,.slotplan,.stl,' + CIRCUIT_FILES;
function filePick(intent: string, accept: string) {
  fileIntent = intent;
  const input = $<HTMLInputElement>('#file')!;
  input.value = '';
  input.accept = accept;
  input.click();
}
function download(name: string, bytes: string | Uint8Array, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const actions: Record<string, () => unknown> = {};
// The SlotForge app theme, remembered on this device. index.html applies it
// before the first paint; this keeps the switches, Settings and the drawings
// in step with it.
let themeState = loadTheme();
// The Settings page: whether it is open, the settings and the group shown.
let settingsOpen = false,
  settings = loadSettings(),
  settingsGroup: string | undefined = 'look',
  // The part colours changed while Settings was open: the view draws its parts again on leaving.
  coloursChanged = false;
// Parts in the colours of your own (Settings → Part colours).
setPartColours(roleColours(settings));
function syncTheme() {
  applyThemeState(themeState);
  for (const b of document.querySelectorAll<HTMLElement>('[data-action^="theme-"]'))
    b.setAttribute('aria-pressed', String(b.dataset.action === 'theme-' + themeState.theme));
  for (const b of document.querySelectorAll<HTMLElement>('[data-pick-theme]'))
    b.setAttribute('aria-pressed', String(b.dataset.pickTheme === themeState.theme));
  syncThemeSettings($('#settings-page'), themeState);
  if (settingsOpen) settingsGroup = syncSettingsRail($('#settings-page'), settings, themeState, settingsGroup);
  document.dispatchEvent(new CustomEvent('foundry-theme', { detail: themeState.theme }));
}
function chooseTheme(theme: string, customColors?: ThemeState['customColors']) {
  if (customColors) themeState = { theme: 'custom', customColors };
  else if (theme === 'custom' && !themeState.customColors)
    themeState = { theme, customColors: { ...paletteOf(themeState) } };
  else themeState = { ...themeState, theme };
  saveTheme(themeState);
  syncTheme();
}
syncTheme();
// Another SlotForge app (or window) changed the shared theme.
window.addEventListener('storage', (e) => {
  if (e.key !== THEME_STORAGE_KEY || !e.newValue) return;
  themeState = readTheme(e.newValue);
  syncTheme();
});
actions['theme-light'] = () => chooseTheme('light');
actions['theme-dark'] = () => chooseTheme('dark');
let planner: ReturnType<typeof createPlanner> | undefined, planning = false;
let home: ReturnType<typeof createHome> | undefined, homeOpen = false;
function markNav(key: string) {
  for (const k of ['mode-home', 'mode-library', 'mode-settings', 'mode-track', 'mode-editor', 'mode-planner', 'mode-buildings', 'mode-tyres']) {
    const b = $('[data-action="' + k + '"]')!;
    b.classList.toggle('active', k === key);
    b.setAttribute('aria-pressed', String(k === key));
  }
}
// Home covers the workspace like the Planner does. The project underneath
// stays as it was, so Track Set and STL Edit reopen where they were left.
async function showHome() {
  leavePlanner();
  leaveLibraryPage();
  if (!homeOpen) {
    homeOpen = true;
    $('.workspace')!.hidden = true;
    $('.statusbar')!.classList.add('brand-only');
    $('#home')!.hidden = false;
    document.body.classList.add('at-home');
  }
  markNav('mode-home');
  home ??= createHome({
    host: $('#home')!,
    load: async () => {
      const store = await openTrackLibrary();
      const [packs, layouts, stlParts, buildings] = await Promise.all([
        store.list(),
        store.layouts(),
        store.stlParts(),
        store.buildings(),
      ]);
      return { packs, layouts, stlParts, buildings, plate: project.plate };
    },
    handlers: homeHandlers,
    onError: (err) => notice((err as Error).message),
  });
  await home.show();
}
function leaveHome() {
  if (!homeOpen) return;
  homeOpen = false;
  $('#home')!.hidden = true;
  $('.workspace')!.hidden = false;
  $('.statusbar')!.classList.remove('brand-only');
  document.body.classList.remove('at-home');
  const nav = $('[data-action="mode-home"]')!;
  nav.classList.remove('active');
  nav.setAttribute('aria-pressed', 'false');
  render();
}
actions['mode-home'] = showHome;

// The Library page covers the workspace like Home does.
let libraryPage: ReturnType<typeof createLibraryPage> | undefined,
  libraryOpen = false;
async function showLibraryPage() {
  leavePlanner();
  leaveHome();
  leaveSettingsPage();
  // Straight from Buildings: its page goes, or it stays above the Library.
  leaveBuildingsPage();
  if (!libraryOpen) {
    libraryOpen = true;
    $('.workspace')!.hidden = true;
    $('.statusbar')!.classList.add('brand-only');
    $('#library-page')!.hidden = false;
    document.body.classList.add('at-home');
  }
  markNav('mode-library');
  libraryPage ??= createLibraryPage({
    host: $('#library-page')!,
    store: openTrackLibrary,
    handlers: libraryHandlers as Record<string, LibraryHandler>, // every card carries its id
    onError: (err) => notice((err as Error).message),
  });
  await libraryPage.show();
}
function leaveLibraryPage() {
  leaveSettingsPage();
  leaveBuildingsPage();
  if (!libraryOpen) return;
  libraryOpen = false;
  $('#library-page')!.hidden = true;
  $('.workspace')!.hidden = false;
  $('.statusbar')!.classList.remove('brand-only');
  document.body.classList.remove('at-home');
  const nav = $('[data-action="mode-library"]')!;
  nav.classList.remove('active');
  nav.setAttribute('aria-pressed', 'false');
  render();
}
actions['mode-library'] = showLibraryPage;

// Buildings covers the workspace like the Library does: a building is a kit
// of its own, not a track piece. It is drawn once and kept while away.
let buildingsPage: ReturnType<typeof createBuildingsPage> | undefined,
  buildingsOpen = false;
async function showBuildingsPage(savedId?: string, presetId?: string) {
  leavePlanner();
  leaveHome();
  leaveLibraryPage();
  if (!buildingsOpen) {
    buildingsOpen = true;
    $('.workspace')!.hidden = true;
    $('.statusbar')!.classList.add('brand-only');
    $('#buildings-page')!.hidden = false;
    document.body.classList.add('at-home');
  }
  markNav('mode-buildings');
  buildingsPage ??= createBuildingsPage({
    host: $('#buildings-page')!,
    call,
    store: openTrackLibrary,
    download,
    notice,
    plate: () => loadSettings().plate,
    // Grams per cm³ as printed: the filament's density at the fill set under Settings → Shopping list.
    density: () => {
      const s = loadSettings();
      return ((MATERIALS.find((m) => m.id === s.material)?.density ?? 1.24) * s.infill) / 100;
    },
  });
  if (typeof savedId === 'string') await buildingsPage.open(savedId);
  else if (typeof presetId === 'string') await buildingsPage.start(presetId);
  else await buildingsPage.show();
}
function leaveBuildingsPage() {
  leaveTyresPage();
  if (!buildingsOpen) return;
  buildingsOpen = false;
  $('#buildings-page')!.hidden = true;
  $('.workspace')!.hidden = false;
  $('.statusbar')!.classList.remove('brand-only');
  document.body.classList.remove('at-home');
  const nav = $('[data-action="mode-buildings"]')!;
  nav.classList.remove('active');
  nav.setAttribute('aria-pressed', 'false');
  render();
}
actions['mode-buildings'] = () => showBuildingsPage();

// Tyres covers the workspace as Buildings does: a tyre and the mould to cast it in.
let tyresPage: ReturnType<typeof createTyresPage> | undefined,
  tyresOpen = false;
async function showTyresPage(savedId?: string) {
  leavePlanner();
  leaveHome();
  leaveLibraryPage();
  if (!tyresOpen) {
    tyresOpen = true;
    $('.workspace')!.hidden = true;
    $('.statusbar')!.classList.add('brand-only');
    $('#tyres-page')!.hidden = false;
    document.body.classList.add('at-home');
  }
  markNav('mode-tyres');
  tyresPage ??= createTyresPage({ host: $('#tyres-page')!, call, store: openTrackLibrary, download, notice, plate: () => loadSettings().plate });
  if (typeof savedId === 'string') await tyresPage.open(savedId);
  else await tyresPage.show();
}
function leaveTyresPage() {
  if (!tyresOpen) return;
  tyresOpen = false;
  $('#tyres-page')!.hidden = true;
  $('.workspace')!.hidden = false;
  $('.statusbar')!.classList.remove('brand-only');
  document.body.classList.remove('at-home');
  const nav = $('[data-action="mode-tyres"]')!;
  nav.classList.remove('active');
  nav.setAttribute('aria-pressed', 'false');
  render();
}
actions['mode-tyres'] = () => showTyresPage();

// Settings covers the workspace too. Changes save as they are made.
function showSettingsPage() {
  leavePlanner();
  leaveHome();
  leaveLibraryPage();
  settingsOpen = true;
  $('.workspace')!.hidden = true;
  $('.statusbar')!.classList.add('brand-only');
  const host = $('#settings-page')!;
  host.hidden = false;
  document.body.classList.add('at-home');
  markNav('mode-settings');
  settings = loadSettings();
  host.innerHTML = renderSettings(settings, themeState);
  if (desktopUpdates) host.querySelector('.st-panel')!.append(updatesHolder); // renderSettings draws it
  syncThemeSettings(host, themeState);
  const rail = () => (settingsGroup = syncSettingsRail(host, settings, themeState, settingsGroup));
  rail();
  readUnopened()
    .then((kept) => {
      const box = host.querySelector<HTMLElement>('[data-unopened]');
      if (box) box.hidden = !kept;
      rail();
    })
    .catch(() => {});
  host.addEventListener('click', (e) => {
    const go = (e.target as Element).closest<HTMLElement>('[data-st-go]');
    if (!go) return;
    settingsGroup = go.dataset.stGo;
    rail();
  });
  // Look: theme tiles, your own colours and "start from".
  host.addEventListener('click', (e) => {
    const pick = (e.target as Element).closest<HTMLElement>('[data-pick-theme]');
    if (pick) chooseTheme(pick.dataset.pickTheme!); // the selector asks for it
    else if ((e.target as Element).closest('[data-colour-default]')) {
      // A part colour back to the shipped one.
      const key = (e.target as Element).closest<HTMLElement>('[data-colour-default]')!.dataset.colourDefault!;
      const input = host.querySelector<HTMLInputElement>(`[name="colour-${key}"]`)!;
      input.value = PART_COLOURS.find(([k]) => k === key)![4];
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else if ((e.target as Element).closest('[data-theme-copy]'))
      chooseTheme('custom', { ...paletteOf(themeState, host.querySelector<HTMLSelectElement>('[data-theme-from]')!.value) }); // drawn with the copy button
  });
  host.addEventListener('input', (e) => {
    const key = (e.target as HTMLInputElement).dataset?.themeColor;
    if (!key) return;
    const own = { ...paletteOf(themeState, themeState.customColors ? 'custom' : themeState.theme) };
    own[key] = (e.target as HTMLInputElement).value;
    chooseTheme('custom', own);
  });
  host.querySelector('form')!.addEventListener('change', (e) => { // renderSettings draws it
    if ((e.target as Element).closest('[data-look], [data-updates]')) return;
    const form = e.currentTarget as FieldForm;
    settings = saveSettings(readSettingsForm(form, settings, (e.target as HTMLInputElement).name));
    form.elements.printer.value = settings.printer;
    for (const k of ['width', 'depth', 'margin'] as const) form.elements[k].value = settings.plate[k] as unknown as string;
    if ((e.target as HTMLInputElement).name.startsWith('colour-')) {
      setPartColours(roleColours(settings));
      coloursChanged = true;
      for (const b of host.querySelectorAll<HTMLButtonElement>('[data-colour-default]')) b.disabled = !settings.colours[b.dataset.colourDefault!];
    }
    rail();
  });
}
function leaveSettingsPage() {
  if (!settingsOpen) return;
  settingsOpen = false;
  $('#settings-page')!.hidden = true;
  $('#settings-page')!.replaceChildren();
  $('.workspace')!.hidden = false;
  $('.statusbar')!.classList.remove('brand-only');
  document.body.classList.remove('at-home');
  const nav = $('[data-action="mode-settings"]')!;
  nav.classList.remove('active');
  nav.setAttribute('aria-pressed', 'false');
  if (coloursChanged) {
    coloursChanged = false;
    stage.setParts(parts, false, hidden);
    stage.select(selected, hidden);
  }
  render();
}
actions['mode-settings'] = showSettingsPage;
// Settings → Updates (desktop app). The card lives in this holder, which is
// put back each time the Settings page is drawn.
const updatesHolder = document.createElement('div');
updatesHolder.className = 'st-updates';
updatesHolder.dataset.updates = '';
updatesHolder.dataset.stGroup = 'updates';
const desktopUpdates = Boolean(globalThis.slotforgeDesktop?.updateCheck);
globalThis.UpdateUI?.start({
  settings: updatesHolder,
  say: (message) => notice(message),
  appName: 'Foundry',
  keeps: 'your packs, layouts and STL parts stay where they are',
});
actions['download-unopened'] = async () => {
  const kept = await readUnopened();
  if (!kept) throw Error('There is no unopened project on this device.');
  download(
    cleanName(kept.name || 'Recovered project') + '.slotfab',
    JSON.stringify(kept, null, 2),
    'application/json',
  );
};
actions['settings-plate-to-project'] = async () => {
  await applyForOutput();
  const next = clone(project);
  next.plate = { ...settings.plate };
  let failure: unknown = null;
  if (await rebuild(next, { onError: (e) => (failure = e) }))
    notice('The open project now uses the ' + settings.plate.width + ' × ' + settings.plate.depth + ' mm plate.');
  else
    notice((failure as Error | null)?.message ?? 'Another calculation is still running. Try again when it has finished.');
};
actions['packs-dialog'] = () => openLibrary();
// A second click while the Planner is still opening joins that opening.
let openingPlanner: Promise<void> | null = null;
function showPlanner() {
  openingPlanner ??= openPlanner().finally(() => (openingPlanner = null));
  return openingPlanner;
}
// An edit still open in Track Set goes into the pack as well, so the layout
// has it: with Apply it would have gone there too.
async function applyForPlanner() {
  await queueRegroup();
  if (!hasLiveEdit() || project.mode !== 'track' || !project.libraryPiece) return applyForOutput();
  const shared = packRuleChanges().length > 0;
  // A setting the whole pack shares changes every piece: only when the layout asked for that.
  if (layoutEdit && shared) {
    await applyToCollectionAction();
    if (hasLiveEdit()) throw Error('This change could not go into the pack. Change it, or use Restore, then go back.');
    return;
  }
  await applyForOutput();
  if (!shared) await savePieceToPack();
}
async function openPlanner() {
  leaveHome();
  leaveLibraryPage();
  if (!planning) {
    await applyForPlanner();
    planner ??= createPlanner({
      host:$('#track-planner')!,call,download,current:()=>project,promote,
      onEdit: (job) => editForLayout(job).catch((err) => { showLayoutReturn(null); notice((err as Error).message); }),
      onPlate: showLayoutPlate,
    });
    planning = true;
    $('.workspace')!.hidden = true;
    $('.statusbar')!.classList.add('brand-only');
    $('#track-planner')!.hidden = false;
    markNav('mode-planner');
    const output=$<HTMLButtonElement>('[data-action="export-menu"]')!;
    output.disabled=false;output.title='Export the layout: a print kit, or the whole track in one piece';
    $('[data-action="save"]')!.setAttribute('aria-label','Save layout');
    try {await planner.show();} catch(err){leavePlanner();throw err;}
    await finishLayoutEdit();
  }
}
// The print plate at the top of the window, for the layout.
function showLayoutPlate(plate: { width: number; depth: number }, over: number) {
  if (!planning) return;
  $('#plate-size')!.textContent = fmt(plate.width) + ' × ' + fmt(plate.depth) + ' mm';
  const fit = $('#plate-fit')!;
  fit.hidden = !over;
  fit.textContent = over === 1 ? '1 part too big' : over + ' parts too big';
}
// A piece, a pack or a building opened from the layout, to change it where it is
// made. A bar under the top bar leads back; a change meant for the layout only is
// put in it on the way.
let layoutEdit: { job: PlannerEdit; token: string } | null = null;
function showLayoutReturn(edit: typeof layoutEdit) {
  layoutEdit = edit;
  const bar = $('#layout-return')!;
  bar.hidden = !edit;
  if (!edit) return;
  const { job } = edit;
  bar.querySelector('span')!.textContent =
    job.kind === 'copy' ? 'You are changing this piece in the layout “' + job.layout + '” only. The pack stays as it is.'
    : job.kind === 'building' ? 'You are changing this building in the layout “' + job.layout + '” only. The one in your Library stays as it is.'
    : job.kind === 'buildings' ? 'Save a building to the Library, and it is in the Planner’s list when you go back.'
    : job.kind === 'piece' ? 'Changes to this piece go into the pack, and into every layout that uses it.'
    : 'Changes here go into the pack, and into every layout that uses it.';
}
async function editForLayout(job: PlannerEdit) {
  const token = crypto.randomUUID();
  if (job.kind === 'buildings') await showBuildingsPage();
  else if (job.kind === 'building') {
    await showBuildingsPage();
    await buildingsPage!.borrow(job.name, job.building);
  } else if (job.kind === 'copy') {
    leavePlanner();
    await applyForOutput();
    const { libraryPiece: _pack, ...rest } = project;
    trackTab = 'geometry';
    if (!(await rebuild({ ...rest, mode: 'track', name: job.name, track: job.track, layoutCopy: token } as Project, { fit: true, selectId: 'road-1', onError: (e) => { throw e; } })))
      throw Error('The piece could not be opened.');
  } else {
    const found = (await (await openTrackLibrary()).list()).find((p) => p.id === job.collectionId);
    if (!found) throw Error('This pack is no longer in the Library.');
    const piece = job.kind === 'piece' ? found.pieces.find((p) => p.id === job.pieceId) : found.pieces[0];
    if (!piece && job.kind !== 'piece') return openLibrary({ collectionId: found.id });
    await openPackPiece(found, piece);
    if (job.kind === 'rules') await setPackScope(true);
  }
  showLayoutReturn({ job, token });
}
// Back in the Planner: puts the changed piece or building in the layout.
async function finishLayoutEdit() {
  const edit = layoutEdit;
  if (!edit) return;
  showLayoutReturn(null);
  const { job, token } = edit;
  if (packPanel?.dirty()) notice('The pack rules you changed are not applied yet. They wait for you in Track Set, under Pack rules.');
  // Another piece or building may have been opened meanwhile: then there is nothing to bring back.
  if (job.kind === 'copy' && project.mode === 'track' && project.layoutCopy === token) await job.done(project.name, project.track as LibraryTrack);
  if (job.kind === 'building') {
    const building = await buildingsPage!.borrowed();
    if (building) await job.done(building);
  }
}
actions['back-to-layout'] = showPlanner;
function leavePlanner() {
  if (!planning) return;
  planning=false;
  $('#track-planner')!.hidden=true;
  $('.workspace')!.hidden=false;
  $('.statusbar')!.classList.remove('brand-only');
  const nav=$('[data-action="mode-planner"]')!;
  nav.classList.remove('active');nav.setAttribute('aria-pressed','false');
  render();
}
actions['mode-planner']=showPlanner;
actions['view-underside'] = () => stage.view('bottom');
actions['reveal-selected'] = () =>
  revealTrackPart(shownDraft?.trial.selectId ?? selected, true);
async function openLibrary({ collectionId, screen }: { collectionId?: string; screen?: string } = {}) {
  packPanel = null; // the window can change the same rules
  const canSavePiece = !planning && !homeOpen && project.mode === 'track';
  const current = () => ({
    track: project.track,
    name: project.name,
    link: canSavePiece ? project.libraryPiece : null,
  });
  const store = await openTrackLibrary();
  await showTrackLibrary({
    store,
    current,
    collectionId,
    screen,
    prepare: applyForOutput,
    canSavePiece,
    download,
    validateTrack: (track) => call('validateLibraryTrack', track),
    createPiece: (collection, save) => drawTrack(false, collection, save),
    openPiece: openPackPiece,
  });
}
actions['track-library'] = openLibrary;

// Opens a piece of a pack in Track Set, linked to that pack.
// keep: the settings column stays where it is, on the pack rules.
async function openPackPiece(collection: TrackPack, piece: PackPiece | undefined, keep = false) {
  // Every caller finds the piece in the pack it passes (a card, a saved piece,
  // the first piece of a pack with pieces); this says so if one ever does not.
  if (!piece) throw Error('This piece is no longer in the pack. Open the Library and choose it again.');
  leaveLibraryPage();
  if (!keep) packScope = false;
  currentPack = collection;
  openTrackLibrary()
    .then((store) => store.layouts())
    .then((layouts) => {
      packLayouts = layouts;
      render();
    })
    .catch(() => {});
  leaveHome();
  leavePlanner();
  await applyForOutput();
  const next = {
    ...project,
    layoutCopy: undefined,
    mode: 'track',
    name: piece.name,
    track: trackWithProfile(piece.track, collection.profile),
    libraryPiece: {
      collectionId: collection.id,
      pieceId: piece.id,
      revision: collection.revision,
    },
  };
  if (!keep) trackTab = 'geometry';
  if (!(await rebuild(next, { fit: !keep, selectId: 'road-1', onError: (e) => { throw e; } })))
    throw Error('The piece could not be opened.');
}
function uniqueName(name: string, taken: string[]) {
  let candidate = name;
  for (let i = 2; taken.includes(candidate); i++) candidate = name + ' ' + i;
  return candidate;
}
// The Library page's shelves. A handler returns true when the shelf
// should be redrawn.
// "Original changed": rebuild an STL part on the current version of the
// pack piece it came from, then replay its edits. Nothing is saved when an
// edit no longer finds its face on the new piece.
// STL Edit history: switch a step off (kept, not replayed) or delete it.
// When later steps need it, the rebuild fails and the model stays as it was.
// Rebuilds a history change. Refused only because of the geometry when the
// build reports why; otherwise another calculation was still running.
async function rebuildHistory(next: Project, refused: string) {
  let failure: unknown = null;
  if (await rebuild(next, { onError: (e) => (failure = e) })) return;
  notice(
    failure
      ? refused + ': a later step depends on it. ' + (failure as Error).message
      : 'Another calculation is still running. Try again when it has finished.',
  );
}
async function toggleStep(id: string) {
  // Apply a pending tool edit first; a rebuild would otherwise drop it.
  await applyForOutput();
  const next = clone(project);
  const off = new Set(next.editor.off ?? []);
  if (off.has(id)) off.delete(id);
  else off.add(id);
  next.editor.off = [...off];
  if (!next.editor.off.length) delete next.editor.off;
  await rebuildHistory(next, 'This step cannot be switched ' + (off.has(id) ? 'off' : 'on'));
}
async function deleteStep(id: string) {
  const op = project.editor.ops.find((o) => o.id === id);
  if (!op) return;
  const ok = await askUser({
    eyebrow: 'Delete step',
    title: op.label!,
    text: '"' + op.label + '" is removed from the history. Undo brings it back.',
    confirm: 'Delete step',
    danger: true,
  });
  if (!ok) return;
  await applyForOutput();
  const next = clone(project);
  next.editor.ops = next.editor.ops.filter((o) => o.id !== id);
  if (next.editor.off) {
    next.editor.off = next.editor.off.filter((o) => o !== id);
    if (!next.editor.off.length) delete next.editor.off;
  }
  await rebuildHistory(next, 'This step cannot be deleted');
}
async function rebuildStlPart(id: string) {
  const store = await openTrackLibrary();
  const saved = await store.stlPart(id);
  const src = saved.source;
  if (!src) throw Error('This part is not linked to a pack piece.');
  const pack = (await store.list()).find((p) => p.id === src.collectionId);
  const piece = pack?.pieces.find((p) => p.id === src.pieceId);
  if (!piece) throw Error('The piece this part came from is no longer in the Library.');
  // Building the part means opening its pack piece. If that fails, the
  // project that was open comes back, with its undo history as it was.
  const before = project;
  const giveBack = async (message: string) => {
    if (history.at(-1) === before) history.pop();
    await rebuild(before, { record: false, fit: true });
    throw Error(message);
  };
  await openPackPiece(pack!, piece); // the piece is in it
  const part = parts.find((p) => p.id === src.part);
  if (!part) return giveBack('The piece no longer has the part "' + src.part + '".');
  const bytes = await call('export', { mode: 'part', id: part.id });
  const source = { ...src, revision: pack!.revision };
  const next = {
    ...saved.project,
    mode: 'editor',
    editor: {
      ...saved.project.editor,
      source: { ...saved.project.editor.source, data: toBase64(bytes) },
    },
    stlPart: { id: saved.id, name: saved.name, basedOn: saved.basedOn, source },
  };
  let failure: unknown = null;
  const ok = await rebuild(next, { fit: true, onError: (e) => (failure = e) });
  if (!ok)
    return giveBack(
      'Some edits no longer fit the changed piece, so the part was kept as it was.' +
        (failure ? ' ' + (failure as Error).message : ''),
    );
  await store.saveStlPart({
    id: saved.id,
    name: saved.name,
    basedOn: saved.basedOn,
    source,
    project: { ...next, stlPart: undefined },
  });
  notice(
    'Rebuilt "' + saved.name + '" on the current piece with its ' +
      next.editor.ops.length + (next.editor.ops.length === 1 ? ' edit.' : ' edits.'),
  );
  return false;
}
const libraryHandlers = {
  async 'edit-pack'(id: string, { packs }: LibraryShelves) {
    const pack = packs.find((p) => p.id === id);
    if (pack?.pieces.length) await openPackPiece(pack, pack.pieces[0]);
    else await openLibrary({ collectionId: id });
  },
  async 'plan-pack'(id: string) {
    await showPlanner();
    planner!.usePack(id); // made by showPlanner()
  },
  'manage-pack': (id: string) => openLibrary({ collectionId: id }),
  async 'rename-pack'(id: string, { packs }: LibraryShelves) {
    const pack = packs.find((p) => p.id === id)!; // its card was drawn from the list
    const name = await askUser({ eyebrow: 'Rename track pack', title: pack.name, value: pack.name, confirm: 'Rename' });
    if (!name) return false;
    await (await openTrackLibrary()).renamePack(id, name as string);
    if (currentPack?.id === id) currentPack = null;
    return true;
  },
  async 'duplicate-pack'(id: string) {
    await (await openTrackLibrary()).duplicatePack(id);
    return true;
  },
  async 'delete-pack'(id: string, { packs }: LibraryShelves) {
    const pack = packs.find((p) => p.id === id)!; // its card was drawn from the list
    const ok = await askUser({
      eyebrow: 'Delete track pack',
      title: pack.name,
      text:
        'Its ' +
        pack.pieces.length +
        ' pieces are deleted with it. Layouts planned with this pack keep their own copies. This cannot be undone.',
      confirm: 'Delete pack',
      danger: true,
    });
    if (!ok) return false;
    await (await openTrackLibrary()).deletePack(id);
    if (project.libraryPiece?.collectionId === id) {
      // Save the unlinked project, so a reload does not bring the link back.
      const { libraryPiece: _gone, ...rest } = project;
      project = rest;
      currentPack = null;
      persist();
    }
    return true;
  },
  'open-layout': (id: string) => homeHandlers.layout({ id }),
  async 'rename-layout'(id: string) {
    const store = await openTrackLibrary();
    const saved = await store.layout(id);
    const name = await askUser({ eyebrow: 'Rename layout', title: saved.name, value: saved.name, confirm: 'Rename' });
    if (!name) return false;
    await store.renameLayout(id, name as string);
    return true;
  },
  async 'delete-layout'(id: string, { layouts }: LibraryShelves) {
    const layout = layouts.find((l) => l.id === id)!; // its card was drawn from the list
    const ok = await askUser({
      eyebrow: 'Delete layout',
      title: layout.name,
      text: 'The layout is removed from the Library. Files you saved or exported stay where they are. This cannot be undone.',
      confirm: 'Delete layout',
      danger: true,
    });
    if (!ok) return false;
    await (await openTrackLibrary()).deleteLayout(id);
    return true;
  },
  'open-part': (id: string) => homeHandlers.part({ id }),
  'rebuild-part': (id: string) => rebuildStlPart(id),
  async 'rename-part'(id: string, { parts }: LibraryShelves) {
    const part = parts.find((p) => p.id === id)!; // its card was drawn from the list
    const name = await askUser({ eyebrow: 'Rename STL part', title: part.name, value: part.name, confirm: 'Rename' });
    if (!name) return false;
    await (await openTrackLibrary()).renameStlPart(id, name as string);
    return true;
  },
  async 'delete-part'(id: string, { parts }: LibraryShelves) {
    const part = parts.find((p) => p.id === id)!; // its card was drawn from the list
    const ok = await askUser({
      eyebrow: 'Delete STL part',
      title: part.name,
      text: 'Parts based on it keep their own model. This cannot be undone.',
      confirm: 'Delete part',
      danger: true,
    });
    if (!ok) return false;
    await (await openTrackLibrary()).deleteStlPart(id);
    return true;
  },
  'open-building': (id: string) => showBuildingsPage(id),
  async 'rename-building'(id: string, { buildings }: LibraryShelves) {
    const building = buildings.find((b) => b.id === id)!; // its card was drawn from the list
    const name = await askUser({ eyebrow: 'Rename building', title: building.name, value: building.name, confirm: 'Rename' });
    if (!name) return false;
    await (await openTrackLibrary()).renameBuilding(id, name as string);
    return true;
  },
  async 'delete-building'(id: string, { buildings }: LibraryShelves) {
    const building = buildings.find((b) => b.id === id)!; // its card was drawn from the list
    const ok = await askUser({
      eyebrow: 'Delete building',
      title: building.name,
      text: 'Kits you exported stay where they are. This cannot be undone.',
      confirm: 'Delete building',
      danger: true,
    });
    if (!ok) return false;
    await (await openTrackLibrary()).deleteBuilding(id);
    return true;
  },
  'open-tyre': (id: string) => showTyresPage(id),
  async 'rename-tyre'(id: string, { tyres }: LibraryShelves) {
    const tyre = tyres.find((t) => t.id === id)!; // its card was drawn from the list
    const name = await askUser({ eyebrow: 'Rename tyre', title: tyre.name, value: tyre.name, confirm: 'Rename' });
    if (!name) return false;
    await (await openTrackLibrary()).renameTyre(id, name as string);
    return true;
  },
  async 'delete-tyre'(id: string, { tyres }: LibraryShelves) {
    const tyre = tyres.find((t) => t.id === id)!; // its card was drawn from the list
    const ok = await askUser({ eyebrow: 'Delete tyre', title: tyre.name, text: 'Moulds you exported stay where they are. This cannot be undone.', confirm: 'Delete tyre', danger: true });
    if (!ok) return false;
    await (await openTrackLibrary()).deleteTyre(id);
    return true;
  },
};
const homeHandlers = {
  tyres: () => showTyresPage(),
  // A new building from a standard one, all of them, or one saved in the Library.
  async building({ preset }: DOMStringMap) {
    await showBuildingsPage(undefined, preset);
  },
  async buildings() {
    await showBuildingsPage();
  },
  async 'open-building'({ id }: DOMStringMap) {
    await showBuildingsPage(id);
  },
  async edit({ pack }: DOMStringMap) {
    const store = await openTrackLibrary();
    const collection = (await store.list()).find((c) => c.id === pack);
    if (!collection) throw Error('This pack is no longer in the library.');
    if (collection.pieces.length) await openPackPiece(collection, collection.pieces[0]);
    else await openLibrary({ collectionId: pack });
  },
  async plan({ pack }: DOMStringMap) {
    await showPlanner();
    planner!.usePack(pack!); // made by showPlanner(); the button carries its pack
  },
  library: () => showLibraryPage(),
  'open-file': () => filePick('open', OPEN_FILES),
  async starter({ lanes }: DOMStringMap) {
    const store = await openTrackLibrary();
    const packs = await store.list();
    const pack = starterPack(Number(lanes));
    const id = await store.createCollection(
      uniqueName(pack.name, packs.map((p) => p.name)),
      pack.profile,
      pack.pieces,
      pack.rules,
    );
    const created = (await store.list()).find((c) => c.id === id)!; // just made
    await openPackPiece(created, created.pieces[0]);
    notice('New pack "' + created.name + '" added to the Library.');
  },
  scratch: () => openLibrary({ screen: 'new' }),
  circuit: () => filePick('circuit', CIRCUIT_FILES),
  'open-stl': () => filePick('stl', '.stl'),
  'new-design': async () => {
    leaveHome();
    await actions['new-design']();
  },
  async layout({ id }: DOMStringMap) {
    const saved = await (await openTrackLibrary()).layout(id!); // the button carries its id
    await showPlanner();
    await planner!.openFile({ ...saved.data, libraryId: saved.id });
  },
  async part({ id }: DOMStringMap) {
    const saved = await (await openTrackLibrary()).stlPart(id!); // the button carries its id
    // Opened from Home or from the Library page: either covers the workspace.
    leaveHome();
    leaveLibraryPage();
    await rebuild(
      {
        ...saved.project,
        stlPart: {
          id: saved.id,
          name: saved.name,
          basedOn: saved.basedOn,
          source: saved.source,
          original: !saved.basedOn && !saved.source && !saved.project.editor.ops.length,
        },
      } as Project,
      { fit: true },
    );
  },
  plate: () => actions.plate(),
  'fit-samples': () => actions['fit-samples'](),
  'rebuild-part': ({ id }: DOMStringMap) => rebuildStlPart(id!), // the button carries its id
};
async function drawTrack(
  editingPath: boolean,
  collection?: TrackPack,
  saveToCollection?: (recipe: LibraryTrack) => Promise<boolean>,
  page: Pick<PieceCreatorOptions, 'pieces' | 'onDrawn' | 'onClose'> = {},
) {
  if (editingPath) await applyForOutput();
  const source =
    collection && project.libraryPiece?.collectionId !== collection.id
      ? (collection.pieces[0]?.track ?? project.track)
      : project.track;
  const { width, lanes, laneSpacing } = source.params;
  const seamClips = collection?.pieces[0]?.track.params.connectorCounts?.seamClips;
  const initial = editingPath
    ? {
        ...source,
        sourceName: project.libraryPiece ? project.name : source.sourceName,
      }
    : {
        sourceName: '',
        plan: null,
        params: {
          ...defaultTrack(),
          ...profileFromTrack(source),
          ...collection?.profile,
          // The trackside accessories and the markings of the pack, for every new piece.
          ...collection?.rules.trackside,
          ...collection?.rules.markings,
          ...collection?.rules.texture,
          ...(collection?.rules.offroad && packOffroadParams(collection.rules.offroad, { kind: 'straight' })),
          ...(collection?.rules.lanes === 1 && seamClips != null && {
            connectorCounts: { seamClips },
          }),
          kind: 'straight',
          width,
          lanes,
          laneSpacing,
        },
      };
  const creator = editingPath ? openCustomTrackEditor : openTrackPieceCreator;
  const familyKey =
    'foundry.curve-family.' +
    (collection?.id ?? project.libraryPiece?.collectionId ?? 'workspace');
  let familyDefaults;
  try {
    familyDefaults = JSON.parse(localStorage.getItem(familyKey) as string); // JSON.parse(null) is null
  } catch {
    /* Storage can be disabled for offline files. */
  }
  const grid = collection?.pieces.find(
    (piece) => piece.track.params.curveGridRadius,
  )?.track.params.curveGridRadius;
  return creator({
    ...page,
    track: initial,
    collectionName: collection?.name,
    packRules: collection?.rules,
    familyDefaults: {
      ...(source.curveFamily && { ...source.curveFamily, matched: true }),
      ...familyDefaults,
      ...(grid && { gridRadius: grid }),
    },
    onFamilyApplied(settings: unknown) {
      try {
        localStorage.setItem(familyKey, JSON.stringify(settings));
      } catch {
        /* Optional drawing preferences. */
      }
    },
    onApply:
      saveToCollection ??
      (async (track: LibraryTrack) => {
        const next = {
          ...project,
          name: track.sourceName,
          mode: 'track',
          track,
        };
        if (!editingPath) {
          delete next.libraryPiece;
          delete next.layoutCopy;
        }
        trackTab = 'geometry';
        return rebuild(next as Project, {
          fit: true,
          selectId: 'road-1',
          onError: (e) => {
            throw e;
          },
        });
      }),
  });
}
actions['new-custom'] = openLibrary;
actions['edit-custom'] = () => drawTrack(true);
const connectorPickerState: PlacementMemory = {};
actions['place-connectors'] = async () => {
  const form = $<FieldForm>('#settings-form')!; // the button is in it
  const apply = await editConnectorPlacement({
    previous: connectorPickerState,
    getTrack: () => trackFields.size ? candidate(false).next.track : project.track,
    getLive: () => {
      const dirty = trackFields.size > 0;
      let generatedParts: Part[] | undefined;
      if (!dirty && (liveState === 'idle' || liveState === 'ready')) generatedParts = parts;
      else if (liveState === 'ready' && activeTrial && shownDraft?.trial.next === activeTrial.next)
        generatedParts = shownDraft.result;
      return {
        state: liveState,
        dirty,
        parts: generatedParts,
        message: $('#live-status')?.textContent,
      };
    },
    writeFields: (changes) => {
      for (const [key, value] of Object.entries(changes)) {
        const input = form.elements.namedItem(key);
        if (!input)
          throw Error('Cannot update the connector setting ' + key + '.');
        input.value = value as string;
      }
      for (const key of Object.keys(changes))
        storeField(form.elements.namedItem(key)!); // checked above
      updateRestoreControls();
      refreshLive();
    },
  });
  if (apply) await applyForm();
};
function selectSketch(id: string, fit = false) {
  const record = project.editor.ops.find(
    (op) => op.type === 'sketch' && op.id === id,
  );
  if (!record) return;
  cancelLive();
  editing = null;
  newEditId = null;
  toolArmed = false;
  editorTab = 'select';
  pickMode = 'select';
  clearPick();
  activeSketchId = id;
  stage.setDesignBounds(sketchLines(sketchRecord(record)));
  if (fit && !parts.length) stage.fit();
  render();
}
async function openSketch(
  saved: EditOp | null | undefined = null,
  importFirst = false,
  imported?: { drawing: ReturnType<typeof importSketchDrawing>; name: string },
) {
  const picked =
    !saved && !editing && region?.planar && selectedFaces.length === 1
      ? region
      : null;
  const face =
    saved?.plane === 'face'
      ? workplane('face', -saved.offset, sketchRecord(saved).frame)
      : picked
        ? (activeGrid?.frame ?? {
            ...workplane('face', 0, picked),
            origin: pickSeed.point,
          })
        : null;
  const referenceLoops =
    saved?.referenceLoops ??
    (picked && activeGrid ? activeGrid.loops : null) ??
    (picked?.loops ?? []).map((loop: number[][]) =>
      loop.map(([x, y]) => [x - picked.anchor[0], y - picked.anchor[1]]),
    );
  const attachment =
    saved?.attachment ??
    (picked
      ? { ...defaultHolePlacement(picked, toolPart()), partId: selected }
      : null);
  const number =
    project.editor.ops.filter((op) => op.type === 'sketch').length + 1;
  const recordId = saved?.id ?? uid();
  let settings: EditSketchOptions = {
    sketch: saved?.sketch ?? (imported?.drawing as EditSketchOptions['sketch']),
    name: saved?.name ?? imported?.name ?? 'Sketch ' + number,
    plane: saved?.plane ?? (face ? 'face' : 'xy'),
    offset: saved?.offset ?? 0,
    hasFace: !!face,
    grid: saved
      ? (surfaceCache.get(saved)?.config ?? saved.grid ?? defaultSketchGrid())
      : picked
        ? activeGrid?.config
        : undefined,
    referenceLoops,
    importFirst,
  };
  // Drawn in place, over the 3D view, which looks straight at the workplane while it is; then back to where it was.
  const camera = stage.cameraState();
  // The face shows as it is, not filled in as chosen, while it is drawn on.
  stage.clearHighlight();
  // On a narrow window the tool column is not beside the view: the sketch keeps its own window there.
  const inPlace: EditSketchOptions['inPlace'] = matchMedia('(max-width: 830px)').matches ? undefined : {
    panel: $('.inspector')!,
    view: $('#canvas-wrap')!,
    follow(plane, offset, scale, centre, at) {
      if (plane === 'face' && !face) return;
      stage.alignToPlane(workplane(plane, offset, face as Frame | undefined), centre, scale, at);
    },
  };
  while (true) {
    const drawing = await editSketch({ ...settings, inPlace });
    stage.restoreCamera(camera);
    if (!drawing) {
      render();
      return;
    }
    const { plane, offset, name, entities, grid } = drawing;
    const record: EditOp = {
      id: recordId,
      type: 'sketch',
      label: name,
      name,
      plane,
      offset,
      frame: workplane(plane!, offset, face as Frame | undefined), // the sketch editor gives its plane; workplane() reads face only on a face
      sketch: { entities },
      grid,
    };
    if (plane === 'face') {
      record.referenceLoops = referenceLoops;
      if (attachment) record.attachment = attachment;
    }
    const ops = saved
      ? project.editor.ops.map((op) => (op.id === saved.id ? record : op))
      : [...project.editor.ops, record];
    let failure: string | undefined;
    if (
      await rebuild(
        { ...project, editor: { ...project.editor, ops } },
        {
          onError: (err) => {
            failure = (err as Error).message;
          },
        },
      )
    ) {
      selectSketch(recordId, true);
      return;
    }
    if (!failure) return;
    // Keep the entered dimensions available when a dependent feature cannot rebuild.
    settings = {
      ...settings,
      sketch: { entities },
      grid,
      name,
      plane,
      offset,
      importFirst: false,
      error: failure,
    };
    notice(failure);
  }
}
actions['new-sketch'] = () => openSketch();
actions['import-outline'] = () => openSketch(null, true);
actions['import-art'] = () => filePick('art-3d', '.svg,.dxf,.ai,.pdf');

/** A layered drawing (SVG, DXF, Illustrator, PDF) to extrude: its window, then the parts into STL Edit. */
async function importArt(file: File) {
  const drawing = await readArt(file.name, new Uint8Array(await file.arrayBuffer()));
  // Foundry's own font stands in for one a drawing names that is not installed: load it before drawing text.
  await document.fonts.load('bold 160px "SF Barlow Condensed"').catch(() => {});
  // Shaped live in STL Edit's view.
  await switchMode('editor');
  studio?.cancel();
  const openDesign = project.mode === 'editor' && parts.length > 0;
  studio = openArtStudio({
    stage,
    panelHost: $('.inspector')!,
    viewHost: $('#canvas-wrap')!,
    art: drawing,
    name: file.name,
    preview: (pieces) => call('artPreview', { pieces }),
    build: (input) => call('artSTL', input),
    openDesign,
    async done(made, name, addToOpen) {
      const draft = addToOpen && project.mode === 'editor' && parts.length ? (hasLiveEdit() ? candidate().next : clone(project)) : null;
      const addOps = (list: typeof made) =>
        list.map((p) => ({ type: 'addModel', id: uid(), name: made.length > 1 ? name + ' · ' + p.name : name, data: toBase64(p.bytes), label: 'Add ' + name + (made.length > 1 ? ' ' + p.name.toLowerCase() : '') }));
      if (draft) {
        // Into the design that is open, as added models.
        draft.editor.ops.push(...addOps(made));
        await rebuild(draft, { fit: true });
        return;
      }
      const next = clone(project);
      next.mode = 'editor';
      next.name = name;
      delete next.stlPart;
      next.editor = { source: { label: name + '.stl', data: toBase64(made[0].bytes) }, ops: addOps(made.slice(1)) };
      if (await rebuild(next, { fit: true })) {
        editing = null;
        art = null;
        formKind = null;
        render();
      }
    },
    closed() {
      studio = null;
      // The design as it was, in its own colours.
      stage.setParts(parts, true, hidden);
      stage.select(selected, hidden);
      render();
    },
  });
}
actions['edit-active-sketch'] = () =>
  openSketch(project.editor.ops.find((op) => op.id === activeSketchId));
actions['sketch-on-grid'] = () =>
  activeSketchId ? actions['edit-active-sketch']() : openSketch();
actions['new-design'] = async () => {
  closeDialog();
  const name = 'Untitled design';
  // A new model is not the Library part that was open: drop that link, or
  // Save to Library would overwrite the part with the new model.
  const { stlPart: _openPart, ...rest } = project;
  await rebuild(
    {
      ...rest,
      mode: 'editor',
      name,
      editor: { source: { empty: true, label: name }, ops: [] },
    },
    { fit: true },
  );
};
actions['inspect-stl'] = () => filePick('inspect-stl', '.stl');
async function openSurfaceBrush(saved: EditOp | null) {
  cancelLive();
  const target = saved?.target ?? selected;
  const source = saved
    ? (await call('historySource', saved.id)).find((part: Part) => part.id === target)
    : parts.find((part) => part.id === target);
  if (!source) throw Error('Select a part to edit its surface.');
  const id = saved?.id ?? uid();
  function proposed(edit: SurfaceEdit) {
    const op = {
      ...edit,
      id,
      target,
      label: edit.method === 'smooth' ? 'Smooth surface' : edit.method === 'round' ? 'Round edges ' + edit.radius + ' mm' : 'Remove and patch',
    } as unknown as EditOp; // editSurface's edit carries its type
    const ops = saved
      ? project.editor.ops.map((o) => (o.id === id ? op : o))
      : [...project.editor.ops, op];
    return { ...project, editor: { ...project.editor, ops } };
  }
  try {
    await editSurface(
      source,
      saved as SurfaceEdit | null,
      async (edit) => {
        const next = proposed(edit);
        if (saved) {
          next.editor = {
            ...next.editor,
            ops: next.editor.ops.slice(
              0,
              next.editor.ops.findIndex((o) => o.id === id) + 1,
            ),
          };
          // Switched-off steps after the cut are no longer in the history.
          const kept = new Set(next.editor.ops.map((o) => o.id));
          const off = next.editor.off?.filter((o) => kept.has(o));
          if (off?.length) next.editor.off = off;
          else delete next.editor.off;
        }
        return (await call('preview', next)).find((p: Part) => p.id === target);
      },
      (edit) => rebuild(proposed(edit), { selectId: target }),
      call,
    );
  } finally {
    if (saved) await call('forgetHistory', id);
  }
}
actions['surface-brush'] = () => openSurfaceBrush(null);
async function importFile(file: File | null | undefined, intent: string) {
  if (!file || busy) return;
  const ext = file.name.split('.').at(-1)!.toLowerCase(); // split gives one part at least
  if(ext==='slotplan') {
    if(file.size>64*1024*1024)throw Error('Choose a layout smaller than 64 MB.');
    const data=JSON.parse(await file.text());
    await showPlanner();await planner!.openFile(data);return;
  }
  // any: a parsed JSON file, a Circuit track or a Foundry project
  let saved: any;
  if (ext === 'slotforge' && file.size > 64 * 1024 * 1024) throw Error('Choose a Circuit track file smaller than 64 MB.');
  if (['json', 'slotforge'].includes(ext) && file.size <= 64 * 1024 * 1024) {
    try {
      saved = JSON.parse(await file.text());
    } catch {
      throw Error('“' + file.name + '” cannot be read. It is damaged or not a SlotForge file.');
    }
    if (isCircuitFile(saved)) return openCircuitFile(saved, file.name);
    if (ext === 'slotforge') throw Error('“' + file.name + '” is not a track. In Circuit, export the track itself and open that file.');
  }
  leavePlanner();
  const limit = ['slotfab', 'json'].includes(ext)
    ? 256
    : ext === 'stl' || ext === 'ai' || ext === 'pdf'
      ? 96
      : 16;
  if (file.size > limit * 1024 * 1024)
    throw Error(
      'Choose a ' + ext.toUpperCase() + ' file smaller than ' + limit + ' MB.',
    );
  // A layered drawing to extrude: asked for, or an Illustrator or PDF file (nothing else reads those).
  if (intent === 'art-3d' || ext === 'ai' || ext === 'pdf') {
    await importArt(file);
    return;
  }
  const next = clone(project);
  if (ext === 'slotfab' || ext === 'json') {
    const loaded = checkProject(saved ?? JSON.parse(await file.text()));
    if (await rebuild(loaded, { fit: true })) {
      editing = null;
      art = null;
      formKind = null;
      render();
    }
  } else if (ext === 'stl') {
    const sourceBytes = new Uint8Array(await file.arrayBuffer());
    const clipType = clipTypeFromSTL(sourceBytes);
    const bytes = await reviewSTL(sourceBytes, call, {
      inspect: intent === 'inspect-stl',
      append: intent === 'add-model',
    });
    if (!bytes) return;
    const data = toBase64(bytes as Uint8Array); // reviewSTL gives back the Uint8Array it was given, or its own
    if (intent === 'add-model') {
      const draft = hasLiveEdit() ? candidate() : null;
      const model = draft?.next ?? next;
      const id = uid();
      model.mode = 'editor';
      model.editor.ops.push({
        type: 'addModel',
        id,
        name: file.name,
        data,
        clipType,
        label: 'Add ' + file.name,
      });
      await rebuild(model, { fit: true, selectId: id });
      return;
    }
    next.mode = 'editor';
    next.name = file.name.replace(/\.stl$/i, '');
    // A newly opened STL is not linked to the Library part that was open.
    delete next.stlPart;
    next.editor = {
      source: {
        label: file.name,
        data,
        clipType,
      },
      ops: [],
    };
    if (await rebuild(next, { fit: true })) {
      editing = null;
      art = null;
      formKind = null;
      render();
    }
  } else if (['dxf', 'svg'].includes(ext)) {
    if (
      project.mode === 'editor' &&
      intent !== 'art' &&
      intent !== 'circuit' &&
      (!parts.length || activeSketchId || isSolidTool(editorTab))
    ) {
      const drawing = importSketchDrawing(await file.text(), ext);
      await openSketch(null, false, {
        drawing,
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 120),
      });
      if (drawing.warnings.length) notice(drawing.warnings.join(' '));
      return;
    }
    const drawing = await call('parse', { text: await file.text(), ext });
    if (
      intent === 'art' ||
      (intent !== 'circuit' && project.mode === 'editor')
    ) {
      if (!drawing.shapes.length)
        throw Error('The artwork needs at least one closed outline.');
      const flat = drawing.shapes.flat();
      const b = flat.reduce(
        (b: number[], [x, y]: number[]) => [
          Math.min(b[0], x),
          Math.min(b[1], y),
          Math.max(b[2], x),
          Math.max(b[3], y),
        ],
        [Infinity, Infinity, -Infinity, -Infinity],
      );
      const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      art = {
        name: file.name,
        loops: drawing.shapes.map((loop: number[][]) =>
          loop.map(([x, y]) => [x - mid[0], y - mid[1]]),
        ),
      };
      if (editorTab !== 'cut-shape') editorTab = 'shape';
      formKind = 'drawing';
      const existing = formDrafts.get(draftKey());
      if (existing) delete existing.profileKind;
      toolArmed =
        !!region || !!project.editor.ops.find((op) => op.id === editing)?.frame;
      renderInspector();
      status(
        'Artwork loaded · ' +
          fmt(b[2] - b[0]) +
          ' × ' +
          fmt(b[3] - b[1]) +
          ' mm. Select a surface.',
      );
    } else {
      await openCircuitDrawing(drawing, file.name);
    }
    if (drawing.warnings?.length) notice(drawing.warnings.join(' '));
  } else throw Error('Choose an STL, SVG, DXF, .slotfab project, .slotplan layout or Circuit track (.slotforge).');
}
// A track file from SlotForge Circuit: a FreeForm circuit opens as road on
// Track Set, a layout of pieces in the Track Planner.
// any: a parsed JSON file, checked by readCircuitFile()
async function openCircuitFile(data: any, name: string) {
  const file = readCircuitFile(data);
  if (file.kind === 'pieces') {
    await showPlanner();
    await planner!.openCircuit(file.title, file.pieces);
    return;
  }
  leavePlanner();
  await openCircuitDrawing(file.drawing, name.replace(/(\.slotforge)?(\.json)?$/i, ''), file.bezier, true);
  if (file.drawing.warnings.length) notice(file.drawing.warnings.join(' '));
}
// The road of a Circuit drawing, or of a FreeForm circuit's own file.
// any: a drawing as the worker parsed it, or as readCircuitFile() gives it
async function openCircuitDrawing(drawing: any, name: string, bezier: CircuitBezier | null = null, own = false) {
  const next = clone(project);
  if (!drawing.lanes.length)
    throw Error(
      'Export the SLOT_CENTRES layer from Circuit to identify the lanes.',
    );
  drawing.warnings = [
    ...(drawing.warnings || []),
    ...profileWarnings(drawing, next.track.params),
  ];
  const profile = { ...next.track.params, ...drawing.inferredWidths };
  const inspect = (width: number, options = {}) =>
    call('flatImport', {
      lanes: drawing.lanes,
      heights: drawing.heights,
      width,
      profile,
      ...options,
    });
  // A FreeForm file gives no road width of its own: from the least there is,
  // the check goes to one that suits the lanes.
  const asked = own ? 2 : profile.width;
  let road = own,
    crossing = await inspect(asked, { road, widen: true });
  const singleLane = drawing.lanes.length === 1 ? drawing.lanes[0] : null;
  const openLane =
    singleLane &&
    Math.hypot(
      singleLane[0][0] - singleLane.at(-1)[0],
      singleLane[0][1] - singleLane.at(-1)[1],
    ) > 1e-5;
  if (!crossing && !drawing.outlines.length && !openLane) {
    // Lanes without road edges, as Circuit draws a FreeForm loop. A single
    // open lane is a piece of its own, at the width set for it.
    const loop = await inspect(asked, { road: true, widen: true });
    if (loop?.flatCrossing) {
      road = true;
      crossing = loop;
    }
  }
  if (crossing) {
    showFlatImport({
      showDialog,
      closeDialog,
      inspect: (width) => inspect(width, { road }),
      width: crossing.width ?? profile.width,
      note:
        !own && crossing.width
          ? 'At ' + fmt(profile.width) + ' mm this drawing leaves no road beside the outer braid, so the road is ' + fmt(crossing.width) + ' mm wide here.'
          : '',
      reshape: bezier && crossing.flatCrossing
        ? (width) => installPath(bezier, name, { ...drawing.inferredWidths, width }, crossing.flatCrossing.crossings)
        : null,
      initial: crossing,
      hasDeck: drawing.outlines.length || drawing.tables.length || (openLane && !own),
      original: () =>
        installPlan(
          {
            ...drawing,
            outlines: drawing.outlines.length
              ? drawing.outlines
              : drawing.tables,
          },
          name,
        ),
      apply: (flatCrossing, width) =>
        installPlan(
          {
            ...drawing,
            flatCrossing,
            outlines: flatCrossing.sections.flatMap(
              (section) => section.outlines,
            ),
          },
          name,
          {
            width,
            lanes: Math.max(
              ...flatCrossing.sections.map((s) => (s as typeof s & { lanes: unknown[] }).lanes.length),
            ),
            bridgeSupportCount: 0,
          },
        ),
      onError: reportActionError,
    });
  } else if (!drawing.outlines.length && drawing.tables.length) {
    showDialog(
      'Use the table outline?',
      '<p class="hint">This drawing contains a table boundary and no separate road outline. Use it as the deck for this import?</p>' +
        button('accept-table', 'Use table as deck', 'check', 'primary'),
    );
    actions['accept-table'] = async () => {
      closeDialog();
      drawing.outlines = drawing.tables;
      await installPlan(drawing, name);
    };
  } else await installPlan(drawing, name);
}
// A FreeForm circuit as a Bezier path, to reshape in the path editor.
async function installPath(bezier: CircuitBezier, name: string, sizes: Partial<TrackParams>, crossings: { upperPass: string }[]) {
  const next = clone(project);
  delete next.libraryPiece;
  delete next.layoutCopy;
  const params: TrackParams = {
    ...next.track.params,
    ...sizes,
    kind: 'import',
    lanes: bezier.lanes,
    laneSpacing: bezier.laneSpacing,
    segments: 1,
    borderSegments: 1,
    borderSide: 'none',
    borderMount: 'none',
    borderJoint: 'none',
  };
  delete params.borderEnds;
  delete params.special;
  delete params.startingGrid;
  delete params.laneAdjustment;
  delete params.slotPosition;
  const custom = {
    ...bezier.recipe,
    ...(crossings.length && {
      crossingMode: 'flat-pieces' as const,
      upperPasses: crossings.map((c) => c.upperPass),
    }),
  };
  next.mode = 'track';
  next.name = name;
  next.track = { params, custom, plan: customTrackPlan(custom, params), sourceName: next.name };
  if (await rebuild(next, { fit: true })) {
    trackTab = 'geometry';
    renderInspector();
    await drawTrack(true);
  }
}
// any: a Circuit drawing as the worker parsed it from the file
async function installPlan(drawing: any, name: string, dimensions = {}) {
  // Import-time details (spot heights, where sizes came from) stay out of the
  // saved project; the plan keeps only the geometry it builds from.
  const { heights, profileSource, ...plan } = drawing;
  const next = clone(project);
  delete next.libraryPiece;
  delete next.layoutCopy;
  next.mode = 'track';
  next.name = name.replace(/\.(svg|dxf)$/i, '');
  next.track = {
    plan,
    sourceName: name,
    params: {
      ...next.track.params,
      ...plan.inferredWidths,
      ...dimensions,
      kind: 'import',
      segments: 1,
      borderSegments: 1,
      borderSide: 'none',
      whiteLineRoad: 'none',
      roadCentreLine: 'none',
      roadKerbSide: 'none',
      whiteLineBorder: 'none',
      joint: 'none',
      jointStart: 'none',
      jointEnd: 'none',
      borderMount: 'none',
      borderJoint: 'none',
    },
  };
  delete next.track.params.borderEnds;
  delete next.track.params.special;
  delete next.track.params.startingGrid;
  delete next.track.params.laneAdjustment;
  delete next.track.params.slotPosition;
  if (await rebuild(next, { fit: true })) {
    trackTab = 'geometry';
    renderInspector();
  }
}
async function openFile(file: File | null | undefined, intent: string) {
  if (starting || busy || inAction) {
    notice('Finish the current operation before opening another file.');
    return;
  }
  acting(true);
  leaveHome();
  leaveLibraryPage();
  try {
    await importFile(file, intent);
  } catch (e) {
    notice((e as Error).message);
  } finally {
    acting(false);
  }
}
$('#file')!.addEventListener('change', () =>
  openFile($<HTMLInputElement>('#file')!.files![0], fileIntent), // a file input has its list
);
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  if (e.dataTransfer!.files.length) openFile(e.dataTransfer!.files[0], 'open'); // a drop carries one
});

function validateForm(form: FieldForm, report: boolean) {
  if (form.checkValidity()) return;
  const field = form.querySelector<HTMLInputElement>(
    'input:invalid, select:invalid, textarea:invalid',
  );
  if (report && field) {
    // A setting in a collapsed group is opened, so the browser can point
    // at it. A form behind another page (Settings, the Library) cannot
    // take focus; the notice below names the setting instead.
    for (let el = field.parentElement; el && el !== form; el = el.parentElement)
      if (el.tagName === 'DETAILS' && !(el as HTMLDetailsElement).open) (el as HTMLDetailsElement).open = true;
    // An open modal dialog (the Library, say) makes the page behind inert.
    const modal = document.querySelector('dialog:modal');
    if (field.offsetParent !== null && (!modal || modal.contains(field)))
      form.reportValidity();
  }
  const label = field?.labels?.[0]?.firstElementChild?.textContent!.trim(); // an element has text
  throw Error(
    [label, field?.validationMessage].filter(Boolean).join(' — ') ||
      'Check the highlighted setting.',
  );
}
function values(form: FieldForm, report = true): Values {
  if (report) validateForm(form, true);
  const result: Values = {};
  for (const input of form.elements) {
    if (!input.name) continue;
    // A half-typed apex value can remain in the draft while its side is off.
    // Preserve its applied setting if the user saves with that side hidden.
    if (
      input.type === 'number' && input.closest('.border-apex-fields:disabled')
    ) {
      const value = input.valueAsNumber;
      if (!Number.isFinite(value) || value < Number(input.min) || value > Number(input.max))
        continue;
    }
    result[input.name] =
      input.type === 'checkbox'
        ? input.checked
        : input.type === 'number'
          ? input.valueAsNumber
          : input.value;
  }
  return result;
}
// any: form values read from the settings form; each tool reads its own fields
function opFromForm(f: any): EditOp {
  const old = project.editor.ops.find((o) => o.id === editing);
  const base: { id: string; target: string; curveVersion?: number; frame?: Frame } = {
    id: old?.id ?? (newEditId ??= uid()),
    target: old?.target ?? selected,
  };
  if (['primitive', 'revolve', 'edge-finish'].includes(editorTab)) {
    if (!old) base.curveVersion = 2;
    else if (old.curveVersion != null) base.curveVersion = old.curveVersion;
  }
  if (isSolidTool(editorTab)) {
    if (editorTab === 'primitive') {
      base.frame =
        old?.frame ?? workplane(region?.planar ? 'face' : 'xy', 0, region);
      if (!old && region?.planar && pickSeed?.point)
        base.frame!.origin = pickSeed.point.slice(); // set above
    }
    return createSolidOperation(editorTab, f, base) as EditOp;
  }
  if (editorTab === 'hole-modify')
    return holeModifyOperation(f, base, featureContext(old) as Parameters<typeof holeModifyOperation>[2]) as unknown as EditOp; // base gives it its id and target
  if (editorTab === 'stretch-section' || editorTab === 'heal-feature')
    return healStretchOperation(editorTab, f, base, featureContext(old) as Parameters<typeof healStretchOperation>[3]) as unknown as EditOp; // base gives it its id and target
  if (isFeatureTool(editorTab))
    return featureOperation(editorTab, f, base, featureContext(old) as Parameters<typeof featureOperation>[3]) as unknown as EditOp; // base gives it its id and target
  if (['hollow', 'simplify', 'reshape', 'mould', 'copies', 'text'].includes(editorTab))
    return solidToolOperation(editorTab, f, base, region, old, selectionReplaced ? selectedFaces : []) as unknown as EditOp; // base gives it its id and target
  if (assemblyTab(editorTab)) {
    const members = selectedParts();
    const target = f.assemblyTarget;
    const others = members.filter((p) => p.id !== target);
    if (members.length < 2 || !members.some((p) => p.id === target))
      throw Error('Tick two or more parts in the list on the left.');
    if (editorTab === 'combine-parts')
      return {
        ...base,
        target,
        type: 'combineParts',
        method: f.combineMethod,
        tools: others.map((p) => p.id),
        label:
          { join: 'Join', subtract: 'Subtract', intersect: 'Intersect' }[
            f.combineMethod as 'join' | 'subtract' | 'intersect'
          ] +
          ' ' +
          members.length +
          ' parts',
      };
    if (members.length !== 2) throw Error('Choose exactly two parts to align.');
    const reference = others[0].id;
    const op: EditOp = {
      ...base,
      target,
      reference,
      type: 'alignParts',
      alignment: f.alignment,
      gap: f.partGap ?? 0,
      label: 'Align parts',
    };
    if (f.alignment === 'faces') {
      op.sourceFace = assemblyFaces.get(target);
      op.destinationFace = assemblyFaces.get(reference);
      if (!op.sourceFace || !op.destinationFace)
        throw Error('Pick a face on each part to see the alignment.');
    }
    return op;
  }
  if (editorTab === 'trim-face' || editorTab === 'trim-top') {
    const part = toolPart();
    const frame = trimFrame(part, old);
    if (
      !part ||
      !frame ||
      (editorTab === 'trim-face' && region && !region.planar)
    )
      throw Error('Select a flat face to set the cut direction.');
    const measure = faceTrimMetrics(
      part.positions,
      frame,
      f.trimMode,
      f.trimAmount,
    );
    if (!measure.valid) throw Error(measure.issue);
    return {
      ...base,
      type: 'trimFace',
      label: editorTab === 'trim-top' ? 'Cut off top' : 'Trim from face',
      reference: editorTab === 'trim-top' ? 'top' : 'face',
      frame: {
        origin: frame.origin,
        normal: frame.normal,
        u: frame.u,
        v: frame.v,
      },
      trimMode: f.trimMode,
      amount: f.trimAmount,
    };
  }
  if (editorTab === 'move-face') {
    const profiles = moveProfiles(old);
    if (!profiles.length) throw Error('Select a flat face to move.');
    const mode = f.faceMoveMode;
    const value = mode === 'height' ? f.faceHeight : f.faceDistance;
    const plan = movePlan(profiles, mode, value);
    if (!plan?.valid) throw Error(plan?.issue || 'Select a flat face to move.');
    const faceCount = selectedFaces.length || old?.faceCount || profiles.length;
    const refs = selectedFaces.length
      ? selectedFaces.map(({ seed, boundaryAngle, feature }) => ({
          triangle: seed.triangle,
          point: seed.point,
          whole: !!seed.whole,
          tolerance: boundaryAngle,
          ...(feature === 'post' ? { feature } : {}),
        }))
      : old?.faceRefs;
    const common = {
      ...base,
      tool: 'move-face',
      label: faceCount > 1 ? 'Move ' + faceCount + ' faces' : 'Move face',
      faceCount,
      ...(refs ? { faceRefs: refs } : {}),
      separate: !!f.separate && plan.changes.every(({ delta }) => delta >= 0),
    };
    if (
      mode === 'height' ||
      region?.coplanar === false ||
      (!selectionReplaced && old?.type === 'moveFaces')
    ) {
      const op: EditOp = {
        ...common,
        type: 'moveFaces',
        moveMode: mode,
        value,
        faces: profiles,
      };
      // A legacy edit can have one saved outline for a group whose pick hints
      // no longer resolve. Its entire outline still moves from one known plane.
      if (profiles.length !== faceCount) {
        op.faceCount = profiles.length;
        delete op.faceRefs;
      }
      return op;
    }
    const frame = !selectionReplaced && old?.frame ? old.frame : region;
    return {
      ...common,
      type: value < 0 ? 'cut' : 'add',
      profileKind: 'face',
      depth: Math.abs(value),
      frame: {
        origin: frame.origin,
        normal: frame.normal,
        u: frame.u,
        v: frame.v,
      },
      loops: !selectionReplaced && old?.loops ? old.loops : region.loops,
    };
  }
  if (editorTab === 'split')
    return {
      ...base,
      type: f.splitKind,
      axis: f.axis,
      position: f.position,
      keep: f.keep,
      rebuild: f.rebuild,
      band: f.band,
      center: [f.cx, f.cy],
      startAngle: f.start,
      endAngle: f.end,
      splitAngle: f.splitAngle,
      bandAngle: f.bandAngle,
      label: f.rebuild ? 'Split and rebuild' : 'Split',
    };
  if (editorTab === 'transform')
    return {
      ...old,
      ...base,
      type: 'transform',
      move: [f.mx, f.my, f.mz],
      rotate: [f.rx, f.ry, f.rz],
      scale: f.scale,
      mirror: f.mirror,
      label: old?.label ?? 'Transform',
    };
  if (editorTab === 'tilt') {
    const face = region ?? old?.frame;
    if (!face || (region && !region.planar))
      throw Error('Select a flat face with a straight boundary to tilt.');
    return {
      ...base,
      type: 'tiltFace',
      label: 'Tilt face',
      frame: { origin: face.origin, normal: face.normal, u: face.u, v: face.v },
      loops: region?.loops ?? old?.loops,
      pivot: f.pivot,
      angle: f.faceAngle,
      hingeRotation: f.hingeRotation,
      pivotOffset: f.pivotOffset,
      separate: f.faceAngle > 0 && !!f.separate,
    };
  }
  const frame = region ?? old?.frame;
  if (!frame) throw Error('Click a surface in the viewport first.');
  let loops: number[][][] | undefined;
  if (f.profileKind === 'face') {
    if (region && !region.planar)
      throw Error(
        'This selection is curved. Choose a flat face or place a drawn shape on the tangent plane.',
      );
    loops = region?.loops ?? old?.loops;
  } else if (f.profileKind === 'drawing') {
    loops = art?.loops ?? old?.loops;
  } else {
    loops = [shapeOutline(f.profileKind, f.shapeWidth, f.shapeHeight)];
  }
  const baseOffset =
    f.profileKind === 'face'
      ? [0, 0]
      : (region?.anchor ?? old?.baseOffset ?? [0, 0]);
  return {
    ...base,
    type: f.operation,
    label:
      (f.operation === 'cut' ? 'Cut ' : 'Add ') +
      (f.profileKind === 'drawing'
        ? (art?.name ?? old?.artName ?? 'artwork')
        : f.profileKind),
    frame: {
      origin: frame.origin,
      normal: frame.normal,
      u: frame.u,
      v: frame.v,
    },
    loops,
    profileKind: f.profileKind,
    artName: art?.name ?? old?.artName,
    ...(f.operation === 'cut' && f.extent === 'through'
      ? { extent: 'through' }
      : { depth: f.depth }),
    tilt: f.tilt,
    tiltAzimuth: f.azimuth,
    rotation: f.rotation,
    shapeWidth: f.shapeWidth,
    shapeHeight: f.shapeHeight,
    scale: f.drawingScale ?? 1,
    drawingScale: f.drawingScale,
    baseOffset,
    userOffset: [f.dx, f.dy],
    offset: [baseOffset[0] + f.dx, baseOffset[1] + f.dy],
    separate: f.operation === 'add' && f.separate,
  };
}
function candidate(report = true): Trial {
  const form = $<FieldForm>('#settings-form');
  // No settings shown (a new design not started yet, say): nothing is being
  // edited. Home's Download fit samples asks all the same.
  if (!form) return { next: clone(project), selectId: selected };
  validateForm(form, report);
  const fields = values(form, false);
  if (project.mode === 'track') {
    // Settings are written by form field name.
    const params: TrackParams & Record<string, unknown> = { ...project.track.params };
    let nextTrack = project.track;
    const pages = new Map(trackFields);
    // Visiting a clean component must not add its untouched default fields
    // to another component's pending edit, including in older projects.
    if (!pages.size || pages.has(draftKey())) pages.set(draftKey(), fields);
    for (const [pageKey, page] of pages) {
      for (const [key, value] of Object.entries(
        parseConnectionControls(readTrackShapeFields(page, { ...nextTrack, params }), params, formDrafts.get(pageKey)),
      )) {
        // Both Road and Borders display these dimensions. Only the page
        // holding the edit may replace the applied value.
        if (
          sharedPaintFields.includes(key) &&
          !(key in (formDrafts.get(pageKey) ?? {}))
        )
          continue;
        if (/^crossingUpper\d+$/.test(key)) {
          const index = Number(key.slice('crossingUpper'.length));
          const layout = nextTrack.plan?.flatCrossing;
          if (
            layout?.crossings[index] &&
            layout.crossings[index].upperPass !== value
          ) {
            const crossings = layout.crossings.map((c: { upperPass?: unknown }, i: number) =>
              i === index ? { ...c, upperPass: value } : c,
            );
            nextTrack = {
              ...nextTrack,
              plan: {
                ...nextTrack.plan,
                flatCrossing: { ...layout, crossings },
              },
            };
            if (nextTrack.custom)
              nextTrack.custom = {
                ...nextTrack.custom,
                upperPasses: crossings.map((c: { upperPass?: unknown }) => c.upperPass),
              };
          }
        } else if (/^(inner|outer)Apex(Width|Percent)$/.test(key)) {
          // Keep inherited values in older projects until this side is edited.
          if (key in (formDrafts.get(pageKey) ?? {})) {
            if (key.endsWith('Percent'))
              params[key.replace('Percent', 'Position')] = value / 100;
            else params[key] = value;
          }
        } else if (key === 'jointFitVersion') {
          if (Number(value) === 2 || params.jointFitVersion != null)
            params.jointFitVersion = Number(value);
        } else if (
          ((key === 'tabThickness' || key === 'screwLength') && !Number.isFinite(value)) ||
          (key === 'mutedPlacements' && !value.length) ||
          (value === '' && ['jointStart', 'jointEnd', 'clipType', ...Object.keys(SCREW_SIDE_FIELDS)].includes(key))
        )
          delete params[key];
        else params[key] = value;
      }
    }
    if (params.jointFitVersion === 1) {
      for (const key of [
        'tabClearance',
        'tabWidth',
        'tabLength',
        'tabThickness',
        'clipType',
      ])
        delete params[key];
    }
    if (params.kind === 'import' && !nextTrack.custom)
      delete params.laneAdjustment;
    // Paths through points, imported drawings and most special pieces keep
    // a centred slot, whichever page changed the piece (a flowing curve, a
    // Bezier path, a diamond and a pit may move it). Slots that
    // a new width or spacing puts where a centred piece has them are
    // centred too.
    if (!slotPositionAllowedFor({ params, custom: nextTrack.custom })) delete params.slotPosition;
    else if (params.slotPosition) {
      const slot = normaliseSlotPosition(params);
      if (slot) params.slotPosition = slot;
      else delete params.slotPosition;
    }
    if (nextTrack.curveFamily) {
      const family = nextTrack.curveFamily;
      if (
        params.kind !== 'curve' ||
        Math.abs(
          params.radius -
            (family.r1InnerRadius! + (family.index! - 0.5) * params.width), // a family has both
        ) > 1e-6
      ) {
        nextTrack = { ...nextTrack };
        delete nextTrack.curveFamily;
      }
    }
    return {
      next: {
        ...project,
        track: refreshCustomTrack({ ...nextTrack, params }),
      },
      selectId: selected,
    };
  }
  const op = opFromForm(fields);
  const ops = editing
    ? project.editor.ops.map((item) => (item.id === editing ? op : item))
    : [...project.editor.ops, op];
  return {
    next: { ...project, editor: { ...project.editor, ops } },
    op,
    selectId:
      op.separate || (op.type === 'createSolid' && op.result === 'new')
        ? op.id
        : op.target,
  };
}
async function applyForm() {
  await queueRegroup();
  if (repickError && project.mode === 'editor' && isFaceTool(editorTab))
    throw repickError;
  const appliedAngle = $<HTMLInputElement>('#settings-form [name="tolerance"]')?.valueAsNumber;
  const { next, selectId } = candidate();
  const previous = new Map<string, Values>();
  if (project.mode === 'track') {
    for (const [key, draft] of formDrafts) {
      const baselines = trackBaselines.get(key);
      if (!baselines) continue;
      const old = Object.fromEntries(
        Object.keys(draft).map((name) => [name, baselines[name]]),
      );
      if ('jointFitVersion' in draft) {
        const fit = resolveJointFit(project.track.params);
        old.clipClearance = fit.clipClearance;
        if (fit.version === 2) old.tabClearance = fit.tabClearance;
      }
      Object.assign(old, gridRestoreValues(project.track.params, next.track.params, draft));
      if ('slotEdge' in baselines)
        Object.assign(old, slotRestoreValues(project.track.params, next.track.params, draft));
      previous.set(key, old);
    }
  }
  if (
    await rebuild(next, {
      selectId,
      fit: !parts.length,
      onError: reportDraftFailure,
    })
  ) {
    if (Number.isFinite(appliedAngle)) tolerance = appliedAngle as number;
    previousTrackFields = previous;
    editing = null;
    renderInspector();
    return true;
  }
  return false;
}
function hasLiveEdit() {
  return (
    pickMode !== 'measure' &&
    (project.mode === 'track'
      ? trackFields.size > 0
      : editorTab !== 'select' &&
        liveState !== 'unchanged' &&
        toolArmed &&
        (activeTrial || formDrafts.has(draftKey())))
  );
}
async function applyForOutput() {
  await queueRegroup();
  if (hasLiveEdit() && !(await applyForm()))
    throw Error('Fix the live edit or use Restore before exporting or saving.');
}
function livePartCount(count: number) {
  liveStatus('ready', 'Live · ' + count + (count === 1 ? ' part' : ' parts'));
}
function liveStatus(state: string, message: string, warning: LiveWarning | null = null) {
  liveState = state;
  activeWarning = warning;
  const el = $('#live-status');
  if (el) {
    el.dataset.state = state;
    el.toggleAttribute('data-connector-warning', Boolean(warning));
    if (warning) {
      el.innerHTML =
        '<strong>' +
        esc(warning.location) +
        '</strong><p>' +
        esc(warning.reason) +
        '</p><p>' +
        esc(warning.advice) +
        '</p>' +
        (warning.setting
          ? button(
              'show-warning-setting',
              warning.setting.label,
              'arrow',
              'secondary',
            )
          : '');
    } else el.textContent = message;
  }
  const draftKind = activeTrial?.next.track.params.kind;
  const shapeNames = {
    straight: 'straight',
    curve: 'corner',
    import: 'drawn road',
  };
  const failedShapeChange =
    state === 'error' &&
    project.mode === 'track' &&
    draftKind &&
    draftKind !== project.track.params.kind;
  $('#view-model-state')!.textContent = failedShapeChange
    ? 'Showing applied ' +
      shapeNames[project.track.params.kind as keyof typeof shapeNames] +
      ' · ' +
      shapeNames[draftKind as keyof typeof shapeNames] +
      ' could not build'
    : warning
      ? 'Showing last applied model'
      : 'Solid view';
  $('[data-action="view-fit-warning"]')!.hidden = !warning;
  const saving = $('[data-action="save"] span');
  const pending = hasLiveEdit();
  if (saving) saving.textContent = pending ? 'Apply & save' : 'Save';
  $('[data-action="save"]')!.setAttribute('aria-label', pending ? 'Apply changes and save project' : 'Save project');
  const exportMenuButton = $('[data-action="export-menu"]')!;
  exportMenuButton.title = pending ? 'Choose an export and apply the live edit' : 'Choose STL or print kit';
}
function showCommitted() {
  if (
    project.mode === 'track' &&
    !trackFields.size &&
    !current() &&
    parts.length
  )
    selected = parts[0].id;
  if (!shownDraft && displayedHistory === historyInput) return;
  shownDraft = null;
  displayedHistory = historyInput;
  const sourceParts = historyInput?.parts ?? parts;
  stage.setPickSource(null);
  lookOffroad(project, sourceParts);
  stage.setParts(sourceParts, false, hidden);
  stage.select(selected, hidden);
  if (region && !pickedEdges.length)
    stage.highlightRegions(selected, selectedFaces);
  renderParts(sourceParts);
}
function cancelLive() {
  live.cancel();
  activeTrial = null;
  showCommitted();
}
function updateGuides() {
  if (editorTab === 'simplify' && project.mode === 'editor')
    void updateSilhouette(
      $<FieldForm>('#settings-form'),
      toolPart(),
      shownDraft?.result.find((p) => p.id === selected),
    );
  const savedFace = project.editor.ops.find((op) => op.id === editing);
  const form = $<FieldForm>('#settings-form');
  const move = faceMoveState(form, savedFace);
  const face =
    region ??
    (!selectionReplaced
      ? (savedFace?.frame ?? savedFace?.faces?.[0]?.frame)
      : null);
  syncFaceLevels(form, move.plan);
  const trimSize = $('#trim-size');
  if (trimSize) {
    const form = $<FieldForm>('#settings-form')!, // the trim size is in it
      part = toolPart(),
      frame = trimFrame(part, savedFace);
    const mode = form.elements.trimMode.value;
    const amount = form.elements.trimAmount;
    amount.labels![0].firstElementChild!.textContent = // the trim fields are labelled
      (form.elements.trimMode as unknown as HTMLSelectElement).selectedOptions[0].textContent;
    if (part && frame) {
      const m = faceTrimMetrics(
        part.positions,
        frame,
        mode,
        amount.valueAsNumber,
      );
      const result =
        shownDraft && shownDraft.trial === activeTrial
          ? shownDraft.result.find((item) => item.id === selected)
          : null;
      const remaining = result
        ? faceTrimMetrics(result.positions, frame, mode, amount.valueAsNumber)
            .height
        : m.remaining;
      trimSize.textContent =
        (Math.abs(m.normal[2]) > 0.999999
          ? 'Part height'
          : 'Thickness along face normal') +
        ' · ' +
        fmt(m.height) +
        (m.valid ? ' → ' + fmt(remaining) : '') +
        ' mm';
    }
  }
  const sizeChange = $('#face-size-change');
  if (sizeChange) {
    const axis = face?.normal.findIndex((n: number) => Math.abs(n) > 0.999999) as number; // undefined >= 0 is false
    const original = toolPart();
    sizeChange.hidden = !(axis >= 0 && original);
    if (!sizeChange.hidden) {
      const result =
        shownDraft?.result.find((part) => part.id === original.id) ?? original;
      const extent = (part: Part) =>
        fmt(part.bounds.max[axis] - part.bounds.min[axis]);
      const before = extent(original),
        after = extent(result);
      sizeChange.textContent =
        ['Part width', 'Part depth', 'Part height'][axis] +
        ' · ' +
        (before === after ? before : before + ' → ' + after) +
        ' mm';
    }
  }
  const creationOp = activeTrial?.op;
  const findSketch = (id: string | null | undefined) => {
    if (!id || project.mode !== 'editor') return null;
    const record = project.editor.ops.find(
      (o) => o.id === id && o.type === 'sketch',
    );
    return record && sketchRecord(record);
  };
  const designSketch = findSketch(creationOp?.sketchId ?? activeSketchId);
  setGuides({
    designSketch,
    shownMoveOp: shownDraft?.trial.op as GuideContext['shownMoveOp'],
    rigidMoveAllowed: !editing || editing === project.editor.ops.at(-1)?.id,
    designSecondary: findSketch(creationOp?.pathId ?? creationOp?.sectionId),
    extrusion: extrusionGuide(designSketch, creationOp as Parameters<typeof extrusionGuide>[1]),
    blank: project.mode === 'editor' && !parts.length,
    mode: project.mode,
    tab:
      project.mode === 'track'
        ? guideTab(
            trackTab,
            focusedField,
            (activeTrial ?? shownDraft?.trial)?.next.track.params ?? project.track.params,
          )
        : editorTab,
    part: hidden.has(selected) ? null : toolPart(),
    resultPart: shownDraft?.result.find(
      (p) => p.id === shownDraft!.trial.selectId, // found in it
    ),
    parts: (shownDraft?.result ?? historyInput?.parts ?? parts).filter(
      (p) => !hidden.has(p.id),
    ),
    track:
      liveState === 'error'
        ? project.track
        : (activeTrial?.next.track ?? project.track),
    op: (activeTrial?.op ?? null) as GuideContext['op'],
    pickedEdges,
    edgeScope: form?.elements.edgeScope?.value ?? 'corner',
    modifyError: liveState === 'error' ? $('#live-status')?.textContent : '',
    region,
    face,
    facePoint: pickSeed?.point,
    faceDistance: $<HTMLInputElement>('#settings-form [name="faceDistance"]')?.valueAsNumber,
    faceProfiles: move.profiles,
    facePlan: move.plan as GuideContext['facePlan'],
    faceMoveMode: move.mode,
    faceHeight: form?.elements.faceHeight?.valueAsNumber,
    measurePoints,
    measuring: pickMode === 'measure',
    field: focusedField,
    plate: dialogPlate ?? project.plate,
    plateFit: dialogPlateFit,
    plateVisible: $<FieldForm>('#plate-form') != null && $<HTMLDialogElement>('#dialog')!.open,
  } as GuideContext);
}
function showDraftError(error: unknown) {
  showCommitted();
  liveStatus('error', (error as DraftError).message, (error as DraftError).warning);
  const apply = $<HTMLButtonElement>('#settings-form [data-action="apply"]');
  if (project.mode === 'editor' && apply) apply.disabled = true;
  updateGuides();
}
function reportDraftFailure(error: unknown) {
  if ((error as DraftError).warning) showDraftError(error);
  throw error;
}
function refreshLive() {
  const form = $<FieldForm>('#settings-form');
  const isTrack = project.mode === 'track';
  if (!isTrack && (editorTab === 'select' || pickMode === 'measure')) {
    cancelLive();
    liveStatus('idle', '');
    updateGuides();
    return;
  }
  if (!form || (!parts.length && !isSolidTool(editorTab))) return;
  const wantsSolid =
    pickMode !== 'measure' && (isTrack ? trackFields.size > 0 : toolArmed);
  live.cancel();
  activeTrial = null;
  try {
    if (
      !isTrack &&
      editorTab === 'align-parts' &&
      form.elements.alignment?.value === 'faces' &&
      (pendingMate || !selectedParts().every((p) => assemblyFaces.has(p.id)))
    ) {
      showCommitted();
      liveStatus(
        'idle',
        pendingMate
          ? 'Click a flat face on the visible part.'
          : 'Pick a face on each part.',
      );
      form.querySelector<HTMLButtonElement>('[data-action="apply"]')!.disabled = true; // every tool form has Apply
      updateGuides();
      return;
    }
    const move = faceMoveState(
      form,
      project.editor.ops.find((op) => op.id === editing),
    );
    if (move.mode) syncOperationControls(form, move.plan);
    if (!isTrack && isFaceTool(editorTab) && repickError) throw repickError;
    if (
      !isTrack &&
      region &&
      !region.planar &&
      ['trim-face', 'move-face', 'tilt', 'hollow'].includes(editorTab)
    )
      throw Error(
        'Choose a flat face for this tool. Add profile and Cut profile also work on a curved surface.',
      );
    const atCommonHeight =
      move.mode === 'height' &&
      move.value >= 0 &&
      move.plan?.changes.length &&
      move.plan.changes.every(({ delta }) => delta === 0);
    const zeroMove = move.mode === 'offset' && move.value === 0;
    if (
      !zeroMove &&
      !atCommonHeight &&
      (isTrack ||
        editorTab === 'split' ||
        editorTab === 'trim-top' ||
        editorTab === 'transform' ||
        editorTab === 'simplify' ||
        editorTab === 'reshape' ||
        editorTab === 'mould' ||
        editorTab === 'copies' ||
        isSolidTool(editorTab) ||
        isFeatureTool(editorTab) ||
        assemblyTab(editorTab) ||
        region ||
        editing)
    )
      activeTrial = candidate(false);
    if (isTrack && trackTab === 'geometry' && activeTrial) {
      fitUneditedPitGrid(form, activeTrial.next.track.params);
      syncPitAssemblyNotes(form, activeTrial.next.track.params);
      showSlotAdvice(form, activeTrial.next.track.params);
    }
    if (isTrack && trackTab === 'offroad' && activeTrial) showOffroad(form, activeTrial.next.track.params as unknown as Values);
    if (isTrack && trackTab === 'profile' && activeTrial) {
      const figure = form.querySelector('figure');
      if (figure) {
        const markup = profileDiagram(activeTrial.next.track.params);
        if (markup) figure.outerHTML = markup;
      }
    }
    if (isTrack && trackTab === 'borders' && activeTrial)
      unmountHandles?.update?.(activeTrial.next.track.params);
    if (isTrack && ['geometry', 'borders', 'markings'].includes(trackTab) && activeTrial) {
      syncPaintControls(form, activeTrial.next.track.params);
      // The hint under Centre line follows a slot position still being edited.
      syncCentreSlotNote(form, activeTrial.next.track.params);
    }
    if (isTrack && trackTab === 'joints' && activeTrial) {
      const figure = form.querySelector('[data-joint-fit]');
      if (figure)
        figure.outerHTML = jointFitDiagram(activeTrial.next.track.params);
      const clip = form.querySelector('[data-clip-diagram]');
      if (clip) {
        const showInstructions = clip.querySelector<HTMLDetailsElement>('.retainer-help')?.open;
        clip.outerHTML = jointsClipDiagram(activeTrial.next.track.params);
        if (showInstructions) form.querySelector<HTMLDetailsElement>('.retainer-help')!.open = true; // the new diagram has it too
      }
    }
    // Component navigation can change the inspector while the printable geometry
    // and plate stay identical. Compare just the small parameter record. Imported
    // drawing paths and the current plate retain their identity through a draft.
    const displayed = shownDraft?.trial.next;
    if (
      isTrack &&
      wantsSolid &&
      activeTrial &&
      displayed &&
      displayed.plate === activeTrial.next.plate &&
      displayed.track.plan === activeTrial.next.track.plan &&
      JSON.stringify(displayed.track.params) ===
        JSON.stringify(activeTrial.next.track.params)
    ) {
      shownDraft!.trial = activeTrial; // displayed came from it
      livePartCount(shownDraft!.result.length);
    } else if (wantsSolid && activeTrial) {
      liveStatus('updating', 'Updating live geometry…');
      live.schedule(activeTrial);
    } else {
      showCommitted();
      const pickFace =
        !isTrack &&
        !region &&
        !editing &&
        isFaceTool(editorTab) &&
        editorTab !== 'trim-top';
      liveStatus(
        atCommonHeight || zeroMove ? 'unchanged' : 'idle',
        historyInput
          ? 'This is how it was before this step'
          : pickFace
            ? 'Click a surface to place this edit.'
            : atCommonHeight
              ? 'The selected faces are already at this height.'
              : zeroMove
                ? 'Drag the arrow or enter a distance.'
                : isTrack
                  ? 'Live view'
                  : 'You see it on the model first.',
      );
    }
  } catch (error) {
    showCommitted();
    liveStatus('error', (error as DraftError).message, (error as DraftError).warning);
  }
  if (!isTrack && form.querySelector('[data-action="apply"]'))
    form.querySelector<HTMLButtonElement>('[data-action="apply"]')!.disabled =
      !activeTrial || liveState === 'error';
  syncPackApply(form);
  updateGuides();
}

/* ---------- The pack rail (Track Set) ---------- */

// The pack of the piece being edited, kept for the rail.
let currentPack: TrackPack | null = null,
  packLayouts: LayoutSummary[] = [],
  packLoading: Promise<void> | null = null,
  // A pack the open piece links to but the Library no longer has (deleted
  // here or in another window). Remembered so the rail stops looking for it.
  missingPack: string | null = null;
async function loadCurrentPack(): Promise<null | void> {
  const id = project.libraryPiece?.collectionId;
  if (!id) return (currentPack = null);
  packLoading ??= openTrackLibrary()
    .then((store) => Promise.all([store.list(), store.layouts()]))
    .then(([packs, layouts]) => {
      currentPack = packs.find((c) => c.id === id) ?? null;
      missingPack = currentPack ? null : id;
      packLayouts = layouts;
    })
    .finally(() => {
      packLoading = null;
    });
  await packLoading;
  render();
}
function renderPackRail(track: boolean) {
  const rail = $('#pack-rail')!;
  const link = track ? project.libraryPiece : null;
  const actionsBox = $('.creation-actions')!;
  rail.hidden = !link;
  actionsBox.hidden = Boolean(link);
  if (!link) return;
  if (missingPack === link.collectionId) {
    rail.innerHTML =
      '<p class="hint">This piece’s pack is no longer in the Library. Apply keeps your changes in this project only.</p>';
    return;
  }
  if (currentPack?.id !== link.collectionId) {
    if (!packLoading) loadCurrentPack().catch(reportActionError);
    rail.innerHTML = '<p class="hint">Opening the pack…</p>';
    return;
  }
  const pack = currentPack,
    r = pack.rules ?? {};
  // The open piece as it is now, the others as the pack has them.
  const paramsOf = (p: PackPiece) => (p.id === link.pieceId ? project.track.params : p.track.params);
  const own = (p: PackPiece) => packDifferences(paramsOf(p), r).size > 0;
  const row = (p: PackPiece) =>
    '<button type="button" class="pack-piece' +
    (p.id === link.pieceId ? ' active' : '') +
    '" data-pack-piece="' +
    esc(p.id) +
    '"' +
    (p.id === link.pieceId ? ' aria-current="true"' : '') +
    '>' +
    trackThumbnail(p.track, pack.profile) +
    '<span class="pack-piece-text"><b>' +
    esc(p.name) +
    '</b><small>' +
    esc(pieceDetail(p.track)) +
    '</small>' +
    usedInNote(p.id) +
    '</span>' +
    (own(p) ? '<span class="np-dot" role="img" aria-label="Has settings of its own" title="Has settings of its own"></span>' : '') +
    '</button>';
  const pieces = PACK_GROUPS.map(([title, takes]) => {
    const members = pack.pieces.filter(takes);
    return members.length
      ? '<div class="pack-group" role="group" aria-label="' + esc(title) + '"><h3>' + esc(title) + '<span>' + members.length + '</span></h3>' +
          members.map(row).join('') + '</div>'
      : '';
  }).join('');
  // The list is drawn again after every edit: it keeps its place.
  const list = rail.querySelector('.pack-pieces');
  const y = rail.dataset.pack === pack.id ? (list?.scrollTop ?? 0) : -1;
  const focused = rail.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
  const focusPiece = focused?.dataset.packPiece,
    focusAction = focused?.dataset.action;
  rail.dataset.pack = pack.id;
  rail.innerHTML =
    '<button type="button" class="pack-head" data-action="pack-menu" aria-haspopup="true" aria-expanded="false" title="Choose a track pack">' +
    packTile(pack.name) +
    '<span class="pack-head-text"><b>' +
    esc(pack.name) +
    '</b><small>' +
    esc(packSize(r)) +
    '</small></span>' +
    icon('down') +
    '</button><div class="pack-pieces">' +
    pieces +
    '</div><div class="pack-foot">' +
    button('pack-add-piece', 'Add pieces', 'plus', 'pack-add') +
    button('pack-rules', 'Pack rules', 'settings', 'secondary') +
    '</div>';
  const shown = rail.querySelector('.pack-pieces')!;
  if (y >= 0) shown.scrollTop = y;
  else shown.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  if (focusPiece) rail.querySelector<HTMLElement>('[data-pack-piece="' + CSS.escape(focusPiece) + '"]')?.focus({ preventScroll: true });
  else if (focusAction) rail.querySelector<HTMLElement>('[data-action="' + focusAction + '"]')?.focus({ preventScroll: true });
}
const PACK_GROUPS: [string, (p: PackPiece) => boolean][] = [
  ['Straights', (p) => !p.track.params.special && p.track.params.kind === 'straight'],
  ['Corners', (p) => !p.track.params.special && p.track.params.kind === 'curve'],
  ['Drawn pieces', (p) => !p.track.params.special && !['straight', 'curve'].includes(p.track.params.kind)],
  ['Special pieces', (p) => Boolean(p.track.params.special)],
];
const packTile = (name: string) =>
  '<span class="pack-tile" aria-hidden="true">' +
  esc(name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase()) +
  '</span>';
const packSize = (r: Partial<TrackPack['rules']>) =>
  (r.lanes ?? 2) + ((r.lanes ?? 2) === 1 ? ' lane · ' : ' lanes · ') + fmt(r.width ?? 0) + ' mm wide';
// The menu under the pack's name: the other packs, a new one, the Library.
function closePackMenu(returnFocus = false) {
  const menu = document.getElementById('pack-menu');
  if (!menu) return;
  const head = menu.previousElementSibling as HTMLElement | null; // the button it hangs under
  menu.remove();
  head?.setAttribute('aria-expanded', 'false');
  if (returnFocus) head?.focus();
}
// The menu under the design's name in STL Edit.
actions['design-menu'] = () => {
  if (document.getElementById('pack-menu')) return closePackMenu(true);
  const head = $('[data-action="design-menu"]')!;
  const menu = document.createElement('div');
  menu.id = 'pack-menu';
  menu.className = 'pack-menu';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'This design');
  menu.innerHTML = designMenu();
  menu.addEventListener('click', () => closePackMenu());
  head.after(menu);
  head.setAttribute('aria-expanded', 'true');
  menu.querySelector('button')!.focus(); // it has four
};
actions['let-go'] = () => {
  clearPick();
  activeSketchId = null;
  stage.select(selected, hidden);
  render();
};
actions['add-part'] = () => {
  const context = creationContext();
  openAddPage({
    sizes: (id, filled) => createSolidControls('primitive', { ...filled, primitiveShape: id }, context),
    onShape(id, filled) {
      openTab('primitive').then(() => {
        const draft: Values = { ...filled, primitiveShape: id };
        // Beside what is there, not in the middle of it.
        if (parts.length && filled.creationResult === 'new' && !region?.planar) {
          const right = Math.max(...parts.map((p) => p.bounds.max[0])),
            low = Math.min(...parts.map((p) => p.bounds.min[1])),
            high = Math.max(...parts.map((p) => p.bounds.max[1]));
          draft.shapeX = Number((right + 5 + Number(filled.shapeWidth ?? filled.shapeDiameter) / 2).toFixed(2));
          draft.shapeY = Number(((low + high) / 2).toFixed(2));
        }
        formDrafts.set(draftKey(), draft);
        renderInspector();
      }).catch(reportActionError);
    },
  });
};
actions['pack-menu'] = async () => {
  if (document.getElementById('pack-menu')) return closePackMenu(true);
  const store = await openTrackLibrary();
  const packs = (await store.list()).filter((c) => c.id !== currentPack?.id);
  const head = $('[data-action="pack-menu"]');
  if (!head) return;
  const menu = document.createElement('div');
  menu.id = 'pack-menu';
  menu.className = 'pack-menu';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'Track packs');
  menu.innerHTML =
    '<div class="pack-menu-list">' +
    packs
      .map(
        (c) =>
          '<button type="button" data-open-pack="' + esc(c.id) + '">' + packTile(c.name) + '<span class="pack-head-text"><b>' +
          esc(c.name) + '</b><small>' +
          esc(c.pieces.length ? packSize(c.rules ?? {}) : 'No pieces yet') + '</small></span></button>',
      )
      .join('') +
    '</div>' +
    button('new-pack', 'New track pack', 'plus') +
    button('track-library', 'Manage packs in the Library', 'library');
  head.after(menu);
  head.setAttribute('aria-expanded', 'true');
  menu.querySelector('button')!.focus(); // two buttons are always there
};
document.addEventListener('pointerdown', (e) => {
  if (!(e.target as Element).closest?.('#pack-menu, [data-action="pack-menu"], [data-action="design-menu"]')) closePackMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !document.getElementById('pack-menu')) return;
  closePackMenu(true);
  e.stopPropagation();
}, true);
actions['new-pack'] = () => openLibrary({ screen: 'new' });
// Opens another pack at its first piece; one without pieces opens where they are added.
async function openPackById(id: string) {
  closePackMenu();
  await applyForOutput();
  const pack = (await (await openTrackLibrary()).list()).find((c) => c.id === id);
  if (!pack) throw Error('This pack is no longer in the Library.');
  if (pack.pieces.length) await openPackPiece(pack, pack.pieces[0]);
  else await openLibrary({ collectionId: id });
}
// "Used in": how many saved layouts place this piece.
function usedInNote(pieceId: string) {
  const n = packLayouts.filter((l) => l.pieceIds?.includes(pieceId)).length;
  return n ? '<small class="used-in">Used in ' + n + (n === 1 ? ' layout' : ' layouts') + '</small>' : '';
}
async function openPackPieceById(pieceId: string | undefined) {
  const id = currentPack?.id;
  if (packScope) await setPackScope(false);
  if (!id || pieceId === project.libraryPiece?.pieceId) return;
  // Save the piece that is open, then read the pack as it is stored now: the
  // copy kept for the rail dates from when the pack was opened, and would
  // bring back every piece as it was before its edits.
  await applyForOutput();
  const store = await openTrackLibrary();
  const pack = (await store.list()).find((c) => c.id === id);
  const piece = pack?.pieces.find((p) => p.id === pieceId);
  if (!piece) return;
  await openPackPiece(pack!, piece); // the piece is in it
}
/* ---------- This piece or the whole pack ---------- */

// Whether the settings column changes the pack rules instead of the piece.
let packScope = false;
let packPanel: PackPanel | null = null;
const linkedPack = () =>
  project.mode === 'track' && project.libraryPiece && currentPack?.id === project.libraryPiece.collectionId
    ? currentPack
    : null;
async function openPackPanel(pack: TrackPack) {
  // Rules being changed stay as they are; otherwise the pack is read again.
  if (packPanel?.id === pack.id && (packPanel.dirty() || packPanel.revision === pack.revision)) return;
  packPanel = null;
  packPanel =
    (await showTrackLibrary({
      store: await openTrackLibrary(),
      current: () => ({ track: project.track, name: project.name, link: project.libraryPiece }),
      collectionId: pack.id,
      screen: 'rules',
      prepare: applyForOutput,
      download,
      validateTrack: (track) => call('validateLibraryTrack', track),
      // The open piece is opened again under the new rules; the column stays on the pack.
      async openPiece(collection, piece) {
        await openPackPiece(collection, piece, true);
      },
      panel: {
        host: $('#pack-panel')!,
        tab: trackTab,
        onChange: () => renderScope(false),
        onTab(tab) {
          trackTab = tab;
          renderInspector();
        },
      },
    })) ?? null;
}
async function setPackScope(on: boolean) {
  const pack = linkedPack();
  if (on && pack) await openPackPanel(pack);
  packScope = on && Boolean(pack);
  renderInspector();
}
actions['scope-pack'] = actions['pack-rules'] = () => setPackScope(true);
actions['scope-piece'] = () => setPackScope(false);
function renderScope(show = true) {
  const pack = linkedPack();
  if (!pack) packScope = false;
  const box = $('#scope-switch')!;
  box.hidden = !pack;
  $('.inspector')!.classList.toggle('pack-scope', packScope);
  $('#inspector')!.hidden = packScope;
  $('#pack-panel')!.hidden = !packScope;
  const overview = $('#pack-overview')!;
  overview.hidden = !packScope;
  if (!pack) return;
  const n = pack.pieces.length;
  const own = packDifferences(project.track.params, pack.rules).size > 0;
  const others = pack.pieces.filter((p) => packDifferences(p.track.params, pack.rules).size).length;
  const choose = (action: string, label: string, on: boolean) =>
    '<button type="button" data-action="' + action + '" aria-pressed="' + on + '"><span>' + label + '</span></button>';
  const html =
    '<b id="scope-title">Change settings for</b><div class="pick pick-words" role="group" aria-labelledby="scope-title">' +
    choose('scope-piece', 'This piece', !packScope) +
    choose('scope-pack', 'Whole pack', packScope) +
    '</div><p class="scope-state">' +
    (packScope
      ? packPanel?.dirty()
        ? '<span class="np-dot" aria-hidden="true"></span>Changed, not applied yet.'
        : 'These are the pack rules. ' +
          (others
            ? others + ' of ' + n + (others === 1 ? ' pieces has settings of its own.' : ' pieces have settings of their own.')
            : n === 1 ? 'The one piece follows them.' : 'All ' + n + ' pieces follow them.')
      : own
        ? '<span class="np-dot" aria-hidden="true"></span>This piece has its own settings' + button('use-pack-section', 'Follow the pack', '', 'link')
        : 'This piece follows the pack.') +
    '</p>';
  if (box.dataset.drawn !== html) {
    const focused = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.action : null;
    box.innerHTML = box.dataset.drawn = html;
    if (focused) box.querySelector<HTMLElement>('[data-action="' + focused + '"]')?.focus({ preventScroll: true });
  }
  if (!packScope) return;
  if (show) packPanel?.show(trackTab);
  const cards =
    '<h2>' + esc(pack.name) + '</h2><p class="hint">Every piece of this pack. Click one to change only that piece.</p><div class="overview-cards">' +
    pack.pieces
      .map(
        (p) =>
          '<button type="button" data-pack-piece="' + esc(p.id) + '">' + trackThumbnail(p.track, pack.profile) + '<b>' + esc(p.name) + '</b></button>',
      )
      .join('') +
    '</div>';
  if (overview.dataset.drawn !== cards) overview.innerHTML = overview.dataset.drawn = cards;
}
// Add pieces: a full page over Track Set. It stays open while pieces go into the
// pack, and the last one added is open when you come back.
actions['pack-add-piece'] = async () => {
  const id = project.libraryPiece?.collectionId;
  if (!id) return;
  await applyForOutput();
  const store = await openTrackLibrary();
  const read = async () => {
    const found = (await store.list()).find((c) => c.id === id);
    if (!found) throw Error('This piece’s pack is no longer in the Library.');
    return found;
  };
  let pack = await read(),
    last: string | null = null;
  const add = async (recipe: LibraryTrack) => {
    pack = await read();
    const track = trackWithProfile(recipe, pack.profile);
    await call('validateLibraryTrack', track);
    const name = uniqueName(track.sourceName ?? '', pack.pieces.map((p) => p.name));
    last = await store.savePiece(id, { name, track }, { expectedRevision: pack.revision });
    pack = await read();
    // The open piece and the list on the left follow the pack.
    if (project.libraryPiece?.collectionId === id) {
      savedPackRevisions.set(id, pack.revision);
      project = { ...project, libraryPiece: { ...project.libraryPiece, revision: pack.revision } };
      currentPack = pack;
      persist();
      render();
    }
    return true;
  };
  const show = async () => {
    const piece = pack.pieces.find((p) => p.id === last);
    if (piece) await openPackPiece(pack, piece);
  };
  await drawTrack(false, pack, add, {
    pieces: () => pack.pieces,
    onDrawn: async (recipe) => {
      await add(recipe as LibraryTrack);
      await show();
      return true;
    },
    onClose: () => {
      if (last) show().catch(reportActionError);
    },
  });
};

/* ---------- Pack rules and Apply to collection ---------- */

const PACK_RULE_FIELDS = [...SHARED_PROFILE_FIELDS, ...COLLECTION_RULE_FIELDS];
const PACK_RULE_LABELS: Record<string, string> = {
  ...sharedLabels,
  width: 'Road width',
  lanes: 'Number of lanes',
  laneSpacing: 'Distance between lanes',
};
// A pack rule's value as people read it: the clip's name, not its id.
function packRuleValue(key: string, value: unknown) {
  if (key === 'clipType')
    return new Map(clipChoices() as [string, string][]).get(value as string) ?? String(value ?? 'off');
  if (key === 'braidStyle') return new Map(braidStyleChoices as [string, string][]).get(value as string) ?? String(value);
  return String(value ?? 'off');
}
// The pack rules a pending edit of a pack piece would change.
function packRuleChanges() {
  if (project.mode !== 'track' || !project.libraryPiece || !activeTrial) return [];
  const before = project.track.params,
    after = activeTrial.next.track.params;
  return PACK_RULE_FIELDS.filter(
    (k) =>
      JSON.stringify(before[k as keyof TrackParams] ?? null) !==
      JSON.stringify(after[k as keyof TrackParams] ?? null),
  );
}
// The parts of the pack rules a piece may set its own way (borders, lines,
// texture, trackside) that a pending edit changes.
function packSectionChanges() {
  if (project.mode !== 'track' || !project.libraryPiece || !activeTrial) return [];
  const after = activeTrial.next.track.params;
  return changedPackSections(
    project.track.params as unknown as Parameters<typeof changedPackSections>[0],
    after as unknown as Parameters<typeof changedPackSections>[1],
  ).filter((s) =>
    takesPackSection(s, after as unknown as Parameters<typeof takesPackSection>[1]),
  );
}
// The parts the print plate cannot take, for Print; null before there are parts.
let tooBig: Part[] | null = null;
function renderPrintFit() {
  const box = $('[data-print-fit]');
  if (!box) return;
  const n = tooBig?.length ?? 0;
  const cuts = ($<FieldForm>('#settings-form')?.elements.namedItem('segments') as HTMLInputElement | null)?.valueAsNumber ?? NaN;
  // Cutting the road helps only when a part of the road is too long.
  const cut = tooBig?.some((p) => p.role === 'road') && cuts < 32;
  box.classList.toggle('warn', n > 0);
  const html = tooBig
    ? '<p>' + icon(n ? 'warning' : 'check') + '<b>' +
      (n ? n + (n === 1 ? ' part is' : ' parts are') + ' too big for your plate' : 'Every part fits your plate') + '</b><span>' +
      esc($('#plate-size')?.textContent ?? '') + '</span></p>' +
      (cut ? '<button type="button" class="secondary full" data-cut-road="' + (cuts + 1) + '">Cut the road into ' + (cuts + 1) + ' parts</button>' : '')
    : '';
  if (box.innerHTML !== html) box.innerHTML = html;
}
function syncPackApply(form = $<FieldForm>('#settings-form')) {
  const commit = form?.querySelector('.property-commit');
  const box = form?.querySelector<HTMLElement>('[data-pack-apply]');
  if (!commit || !box) return;
  const changed = liveState === 'error' ? [] : packRuleChanges();
  // A pack rule goes to the pack only; borders, lines, texture and trackside
  // go to this piece, or to the pack rules as well; the rest is this piece's.
  commit.classList.toggle('pack-rule', changed.length > 0);
  const toPack = commit.querySelector<HTMLButtonElement>('[data-action="apply-collection"]');
  if (!toPack) return; // a piece that is in no pack
  const own = currentPack && packDifferences(project.track.params, currentPack.rules).size > 0;
  toPack.disabled =
    liveState === 'error' || !(changed.length || packSectionChanges().length || (own && !formDrafts.size));
  toPack.title = toPack.disabled
    ? 'For borders, markings, trackside and the settings every piece shares'
    : 'Give this to every piece of the pack';
  box.hidden = !changed.length;
  if (!changed.length) return;
  const p = activeTrial!.next.track.params; // packRuleChanges() found some
  const pieces = currentPack?.pieces.length ?? 0;
  const said = changed.map((k) => '<b>' + esc(PACK_RULE_LABELS[k] ?? k) + '</b> (' + esc(packRuleValue(k, p[k as keyof TrackParams])) + ')');
  box.innerHTML =
    '<p>' + said.join(', ') + (said.length === 1 ? ' is' : ' are') + ' the same for the whole pack. Applying changes ' +
    (pieces > 1 ? 'all ' + pieces + ' pieces' : 'the pack') + ', and the layouts planned with it.</p>' +
    offCentreLoss(changed, p);
}
// The pieces a new road width, lane count or spacing centres, counted by the
// same test Apply to collection uses, with the rule values it sends.
function offCentreLoss(changed: string[], p: TrackParams) {
  if (!changed.some((k) => (COLLECTION_RULE_FIELDS as readonly string[]).includes(k))) return '';
  const open = project.libraryPiece?.pieceId;
  const pieces = (currentPack?.pieces ?? []).map((piece) => (piece.id === open ? p : piece.track.params));
  const values = Object.fromEntries(
    COLLECTION_RULE_FIELDS.filter((k) => p[k] !== undefined).map((k) => [k, p[k]]),
  );
  return packRuleSlotNote(packRuleSlotChanges(pieces, values));
}
const PACK_SECTION_SETTERS = {
  borders: ['setBorders', 'borders'],
  markings: ['setMarkings', 'lines and kerbs'],
  texture: ['setTexture', 'road surface'],
  trackside: ['setTrackside', 'trackside'],
  offroad: ['setOffroad', 'off-road surface'],
} as const;
// Applies the edit to this piece, then makes it the pack's: the shared
// profile and dimensions it changed, and its borders, lines, texture or
// trackside as the pack rules for every piece. The library checks all pieces
// first.
async function applyToCollectionAction(): Promise<boolean | void> {
  const link = project.libraryPiece;
  if (!link) return applyForm();
  const linked = packRuleChanges().length > 0;
  const edited = packSectionChanges();
  // An edit for the pack: its shared settings, or its borders, lines,
  // texture or trackside. With none, the parts in which this piece has
  // settings of its own become the pack rules.
  const pending = linked || edited.length > 0;
  const sections = pending
    ? edited
    : currentPack?.id === link.collectionId
      ? [...packDifferences(project.track.params, currentPack.rules)]
      : [];
  // An edit that is for this piece only is applied to it all the same.
  const pieceOnly =
    !pending &&
    Boolean(activeTrial) &&
    JSON.stringify(activeTrial!.next.track.params) !== JSON.stringify(project.track.params); // checked just above
  if (!sections.length && !pending) {
    notice(
      pieceOnly
        ? 'This edit is for this piece only, not a pack rule: use Apply to this piece.'
        : 'This piece already follows the pack rules. Change its borders, lines, road surface, trackside or a shared setting, then apply it to the pack rules.',
    );
    return;
  }
  packPanel = null; // it shows the rules as they were
  const previous = project;
  if ((pending || pieceOnly) && !(await applyForm())) return;
  const store = await openTrackLibrary();
  let result: Awaited<ReturnType<TrackLibrary['applyToCollection']>> | null = null;
  if (linked) {
    const values = Object.fromEntries(
      COLLECTION_RULE_FIELDS.map((k) => [k, project.track.params[k]]),
    );
    try {
      result = await store.applyToCollection(
        link.collectionId,
        {
          profile: profileFromTrack(project.track),
          values,
          piece: { id: link.pieceId, track: project.track },
        },
        {
          expectedRevision: Math.max(
            link.revision,
            savedPackRevisions.get(link.collectionId) ?? -Infinity,
          ),
        },
      );
    } catch (err) {
      // The pack refused the rules (another piece cannot take them): this piece
      // goes back too, so it never disagrees with its pack.
      if (history.at(-1) === previous) history.pop();
      await rebuild(previous, { record: false });
      throw err;
    }
    savedPackRevisions.set(link.collectionId, result.revision);
    project = { ...project, libraryPiece: { ...link, revision: result.revision } };
  }
  if (pending || pieceOnly) await savePieceToPack();
  if (sections.length) {
    // The pack as the Library has it now: another window can delete it meanwhile.
    const packNow = async () => {
      const pack = (await store.list()).find((c) => c.id === link.collectionId);
      if (!pack) throw Error('This piece’s pack is no longer in the Library. The edit stays in this project only.');
      return pack;
    };
    // This piece keeps the edit even when another piece refuses it.
    try {
      for (const section of sections) {
        const pack = await packNow();
        const { revision } = await store[PACK_SECTION_SETTERS[section][0]](
          pack.id,
          packSectionFrom(section, project.track.params, pack.rules),
          { expectedRevision: pack.revision },
        );
        savedPackRevisions.set(pack.id, revision);
      }
    } finally {
      currentPack = null;
      render();
    }
    // The pack rules can tidy this piece (one border width at both ends, say):
    // it shows what the pack now holds.
    const pack = await packNow();
    const stored = pack.pieces.find((p) => p.id === link.pieceId);
    project = { ...project, libraryPiece: { ...project.libraryPiece!, revision: pack.revision } }; // still linked
    if (stored && JSON.stringify(stored.track.params) !== JSON.stringify(project.track.params))
      await rebuild({ ...project, track: stored.track }, { record: false });
    persist();
  }
  currentPack = null;
  render();
  const names = sections.map((s) => PACK_SECTION_SETTERS[s][1]);
  notice(
    result
      ? packApplyNotice(result) + (names.length ? ' Pack rules for ' + names.join(', ') + ' too.' : '')
      : 'Pack rules for ' + names.join(', ') + ' now come from this piece. Every piece of the pack follows them.',
  );
}
// Gives this piece its pack's rules again, in every section where it had its own.
async function usePackSection() {
  const link = project.libraryPiece;
  if (!link || currentPack?.id !== link.collectionId) return;
  const sections = [...packDifferences(project.track.params, currentPack.rules)];
  const params = withPackSections(project.track.params, currentPack.rules, sections);
  let failure: unknown = null;
  if (!(await rebuild({ ...project, track: { ...project.track, params } }, { onError: (e) => (failure = e) }))) {
    if (failure) throw failure;
    return;
  }
  await savePieceToPack();
  render();
  notice('This piece follows the pack rules again.');
}
// A pack piece is saved into its pack whenever an edit is applied.
// The latest pack revision this window saved. Undo and reload can bring back a
// project whose link still names an older revision of a pack saved since.
const savedPackRevisions = new Map<string, number>();
async function savePieceToPack() {
  const link = project.libraryPiece;
  if (project.mode !== 'track' || !link) return;
  if (missingPack === link.collectionId) {
    // The pack is gone: the change stays in this project, now unlinked.
    const { libraryPiece: _gone, ...rest } = project;
    project = rest;
    persist();
    render();
    return;
  }
  const expected = Math.max(link.revision, savedPackRevisions.get(link.collectionId) ?? -Infinity);
  const store = await openTrackLibrary();
  await store.savePiece(
    link.collectionId,
    { id: link.pieceId, name: project.name, track: project.track },
    { expectedRevision: expected },
  );
  savedPackRevisions.set(link.collectionId, expected + 1);
  project = { ...project, libraryPiece: { ...link, revision: expected + 1 } };
  // The copy of the pack kept for the rail follows the saved piece.
  if (currentPack?.id === link.collectionId)
    currentPack = {
      ...currentPack,
      revision: expected + 1,
      pieces: currentPack.pieces.map((piece) =>
        piece.id === link.pieceId
          ? { ...piece, name: project.name, track: structuredClone(project.track) }
          : piece,
      ),
    };
  persist();
  savedState = 'Saved in the pack';
}
const controlValue = (el: Field) => (el.type === 'checkbox' ? el.checked : el.value);
function baselineValue(el: Field, op?: EditOp | null) {
  if (el.name === 'assemblyTarget') return op?.target ?? selected;
  if (el.name === 'combineMethod') return op?.method ?? 'join';
  if (el.name === 'alignment') return op?.alignment ?? 'stack';
  if (el.name === 'kind') return project.track.params.kind;
  if (el.name === 'profileKind')
    return formKind ?? op?.profileKind ?? 'rectangle';
  if (el.name === 'splitKind') return splitKind ?? 'split';
  if (el.name === 'axis') return axis ?? 'x';
  return controlValue(el);
}
function equalValue(el: Field, a: unknown, b: unknown) {
  return el.type === 'number' && a !== '' && b !== ''
    ? Number(a) === Number(b)
    : a === b;
}
function inspectorDraft(records: Map<string, Values>): Values {
  const local = records.get(draftKey()) ?? {};
  if (project.mode !== 'track' || !['geometry', 'borders', 'markings'].includes(trackTab))
    return local;
  const result = { ...local };
  for (const record of records.values()) {
    for (const name of sharedPaintFields) {
      if (name in record) result[name] = record[name];
    }
  }
  return result;
}
function addRestoreControls(form: FieldForm | null) {
  for (const el of [...(form?.elements ?? [])]) {
    if (!el.name) continue;
    const label = el.closest('label');
    if (!label) continue;
    const wrap = document.createElement('div');
    wrap.className = 'restorable-field';
    label.before(wrap);
    wrap.append(label);
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'restore-field';
    reset.dataset.restoreField = el.name;
    const name =
      label.firstElementChild?.tagName === 'SPAN'
        ? label.firstElementChild.textContent
        : label.textContent;
    reset.setAttribute('aria-label', 'Restore ' + name!.trim()); // a label has text
    reset.innerHTML = icon('reset');
    wrap.append(reset);
  }
  updateRestoreControls();
}
function updateRestoreControls() {
  syncJointCountControls($<FieldForm>('#settings-form') as Parameters<typeof syncJointCountControls>[0]);
  syncPropertyReadouts($<FieldForm>('#settings-form'));
  syncFriendlyControls($<FieldForm>('#settings-form'));
  const prev = inspectorDraft(previousTrackFields);
  const draft = inspectorDraft(formDrafts);
  for (const btn of $<FieldForm>('#settings-form')?.querySelectorAll<HTMLButtonElement>(
    '[data-restore-field]',
  ) ?? []) {
    const name = btn.dataset.restoreField!; // the selector asks for it
    btn.disabled = !(name in draft || name in prev);
    const value = name in draft ? formBaselines[name] : prev[name];
    btn.title = btn.disabled
      ? 'At the applied value'
      : 'Restore ' + name + ' to ' + value;
  }
  const restore = $<HTMLButtonElement>('[data-action="restore"]');
  if (restore)
    restore.disabled = !(
      toolArmed ||
      trackFields.size ||
      Object.keys(draft).length ||
      Object.keys(prev).length
    );
}
function storeField(el: Field) {
  const key = draftKey(),
    draft = formDrafts.get(key) ?? {},
    val = controlValue(el);
  if (project.mode === 'track' && sharedPaintFields.includes(el.name)) {
    for (const [otherKey, other] of formDrafts) {
      if (otherKey === key || !(el.name in other)) continue;
      delete other[el.name];
      if (!Object.keys(other).length) {
        formDrafts.delete(otherKey);
        trackFields.delete(otherKey);
        trackBaselines.delete(otherKey);
      }
    }
  }
  if (equalValue(el, val, formBaselines[el.name])) delete draft[el.name];
  else draft[el.name] = val;
  if (Object.keys(draft).length) formDrafts.set(key, draft);
  else formDrafts.delete(key);
  if (project.mode === 'track') {
    if (formDrafts.has(key)) {
      trackFields.set(key, values(el.form as FieldForm, false));
      trackBaselines.set(key, { ...trackBaselines.get(key), ...formBaselines });
    } else {
      trackFields.delete(key);
      trackBaselines.delete(key);
    }
  }
}
function restoreField(name: string) {
  const el = $<FieldForm>('#settings-form')?.elements.namedItem(name);
  if (!el) return;
  const draft = inspectorDraft(formDrafts);
  const previous = inspectorDraft(previousTrackFields);
  const target = name in draft ? formBaselines[name] : previous[name];
  if (target == null) return;
  // An off-road surface goes back together with the settings it brought.
  const together = restoredWith(name);
  for (const key of together) {
    const input = el.form!.elements.namedItem(key) as Field | null, // el is a field of it
      value = key === name ? target : key in draft ? formBaselines[key] : name in draft ? undefined : previous[key];
    if (!input || value === undefined) continue;
    if (input.type === 'checkbox') input.checked = value;
    else input.value = value;
    storeField(input);
  }
  if (project.mode === 'track' && !(name in draft)) {
    const previousFields = previous;
    const related = {
      ...gridFieldDependencies(name, project.track.params, previousFields),
      ...slotFieldDependencies(name, previousFields),
    };
    if (Object.keys(related).length)
      formDrafts.set(draftKey(), { ...related, ...formDrafts.get(draftKey()) });
  }
  if (project.mode === 'editor')
    toolArmed =
      formDrafts.has(draftKey()) ||
      (isFaceTool(editorTab) && Boolean(region || editing));
  if (name === 'tolerance') {
    updateRestoreControls();
    updateBoundaryAngle(el);
    return;
  }
  renderInspector();
}
async function restoreForm() {
  await queueRegroup();
  cancelLive();
  const savedEdit = project.editor.ops.find((op) => op.id === editing);
  if (assemblyTab(editorTab)) {
    pendingMate = null;
    assemblyFaces.clear();
    if (savedEdit?.sourceFace) {
      assemblyFaces.set(savedEdit.target!, savedEdit.sourceFace); // an alignment has its target
      assemblyFaces.set(savedEdit.reference, savedEdit.destinationFace);
    }
    stage.select(selected, hidden, assemblyPeers);
  }
  if (
    savedEdit &&
    (['add', 'cut', 'moveFaces', 'tiltFace', 'trimFace', 'hollow'].includes(
      savedEdit.type,
    ) ||
      featureTab(savedEdit.type))
  ) {
    clearPick();
    await loadSavedEdges(savedEdit);
    art = null;
    formKind = savedEdit.profileKind ?? null;
    await recoverFacePicks(savedEdit);
  }
  const restoreSurface =
    project.mode === 'editor' &&
    !savedEdit &&
    pickSeed &&
    'tolerance' in (formDrafts.get(draftKey()) ?? {});
  const key = draftKey(),
    previous = inspectorDraft(previousTrackFields);
  if (!formDrafts.size && !toolArmed && Object.keys(previous).length) {
    formDrafts.set(key, { ...previous });
  } else if (project.mode === 'track') {
    formDrafts.clear();
    trackFields.clear();
    trackBaselines.clear();
    if (!current() && parts.length) {
      selected = parts[0].id;
      stage.select(selected, hidden);
      renderParts();
    }
  } else formDrafts.delete(key);
  if (savedEdit?.type === 'trimFace')
    editorTab = savedEdit.reference === 'top' ? 'trim-top' : 'trim-face';
  toolArmed = false;
  renderInspector();
  if (restoreSurface) {
    const angle = $<HTMLInputElement>('#settings-form [name="tolerance"]')!; // the face tools show it
    angle.value = tolerance as unknown as string;
    updateBoundaryAngle(angle);
  }
}

function focusTrackSetting(target: { field: string; tab: string } | null | undefined) {
  if (!target || project.mode !== 'track') return;
  packScope = false;
  // A warning names the old tab; markings and segments now have sections.
  const section = sectionForField(target.field) ?? target.tab;
  if (trackTab !== section) {
    trackTab = section;
    renderInspector();
  }
  const form = $<FieldForm>('#settings-form');
  // A slot warning names slot 1 of one lane mode; the other may be shown.
  const control = form?.elements.namedItem(slotFieldToFocus(form, target.field));
  if (!control) return;
  for (
    let section: HTMLDetailsElement | null | undefined = control.closest('details');
    section;
    section = section.parentElement?.closest('details')
  )
    section.open = true;
  showJointOf(control);
  control.focus();
  if (
    control instanceof HTMLInputElement &&
    ['number', 'text'].includes(control.type)
  )
    control.select();
}
function exportMenu() {
  const visibleModel = shownDraft?.result ?? parts;
  const part = visibleModel.find(
    (p) => p.id === (shownDraft?.trial.selectId ?? selected),
  );
  const borders = visibleModel.filter((p) => p.role === 'border');
  const supports = visibleModel.filter((p) => p.role === 'support');
  const offroad = visibleModel.filter((p) => p.role === 'offroad');
  const barriers = visibleModel.filter((p) => p.role === 'barrier' || p.role === 'fence');
  const track = project.mode === 'track';
  const hasKeepers = track && visibleModel.some((p) => p.role === 'retainer');
  const flatCrossing = isFlatCrossingProject(shownDraft?.trial.next ?? project);
  const marked = track && visibleModel.some((p) => p.kerbMarkings?.length);
  const faceUp = printsFaceUp(shownDraft?.trial.next ?? project);
  const faceUpNote = faceUp
    ? '<p class="hint">Road and border STLs lie underside-down on the print bed, so the raised lands for copper tape print on top.</p>'
    : '';
  const otherOutputs = flatCrossing
    ? (faceUp ? '<p class="hint">Raised lands for copper tape print on top, so road and border STLs lie underside-down on the print bed.'
      : '<p class="hint">Road and border STLs lie surface-down on the print bed.') +
      ' Print both passages separately and assemble the upper passage on bridge supports.</p>'
    : '<details class="export-other"><summary>Other STL outputs' +
      icon('down') +
      '</summary>' +
      row(
        'export-assembly',
        'Assembled model · STL',
        'One file with the parts in their assembled positions.',
        'layers',
      ) +
      (track
        ? ''
        : row(
            'export-additions',
            'Additions only · STL',
            'Material outside the original STL.',
            'plus',
          ) +
          row(
            'export-base',
            'Modified base · STL',
            'Omit detachable additions.',
            'box',
          )) +
      '</details>';
  showDialog(
    'Export STLs',
    (hasLiveEdit()
      ? '<p class="export-note">Exporting project parts will apply the current edit.</p>'
      : '') +
      '<div class="print-choices">' +
      row(
        'export-part',
        'Selected part · STL',
        (part?.name ?? 'Current part') + ' on the print plane.',
        'part',
      ) +
      (track && borders.length
        ? row(
            'export-borders',
            'Borders only · ZIP',
            borders.length +
              (borders.length === 1 ? ' border segment' : ' border segments') +
              ', each in its own STL.',
            'layers',
          )
        : '') +
      (track && barriers.length
        ? row(
            'export-barriers',
            'Barriers and fences only · ZIP',
            barriers.length +
              (barriers.length === 1 ? ' part' : ' parts') +
              ', each in its own STL.',
            'layers',
          )
        : '') +
      (track && offroad.length
        ? row(
            'export-offroad',
            'Off-road parts only · ZIP',
            offroad.length +
              (offroad.length === 1 ? ' part' : ' parts') +
              ', each in its own STL.',
            'layers',
          )
        : '') +
      (track && supports.length
        ? row(
            'export-supports',
            'Bridge supports only · ZIP',
            supports.length +
              (supports.length === 1 ? ' support' : ' supports') +
              ', each in its own STL.',
            'layers',
          )
        : '') +
      row(
        'export-kit',
        'All printable parts · ZIP',
        hasKeepers
          ? 'Part STLs, keeper tool, print quantities, assembly map and editable project.'
          : 'Separate STLs, print quantities, assembly map and editable project.',
        'kit',
      ) +
      (hasKeepers
        ? row('export-keeper-tool', 'Keeper tool · STL',
          'An angled key for turning the retaining clips from underneath.', 'export')
        : '') +
      '</div>' +
      otherOutputs +
      (flatCrossing ? '' : faceUpNote) +
      (marked
        ? '<p class="hint">STLs carry the shape and any enabled paint grooves. The colours shown on the model are a painting guide.</p>'
        : ''),
  );
}
function plateMenu() {
  const part =
      shownDraft?.result.find((x) => x.id === shownDraft!.trial.selectId) ?? // found in it
      current(),
    p = project.plate;
  const bedParts = shownDraft?.result ?? parts;
  const bad = bedParts.filter((x) => !x.fit.fits);
  showDialog(
    'Print plate',
    '<div id="plate-drawing">' +
      (part ? plateDiagram(part, p) : '') +
      '</div>' +
      '<form id="plate-form">' +
      field('width', 'Plate width', p.width) +
      field('depth', 'Plate depth', p.depth) +
      field('margin', 'Margin per edge', p.margin) +
      '</form>' +
      (part
        ? '<p id="plate-readout" class="selection-note">' +
          esc(part.name) +
          ' · ' +
          (part.fit.fits ? 'Fits' : 'Exceeds plate') +
          ' at ' +
          fmt(part.fit.angle) +
          '°<br>' +
          fmt(part.fit.width) +
          ' × ' +
          fmt(part.fit.depth) +
          ' mm footprint</p>'
        : '') +
      '<p class="hint" id="plate-overflow">' +
      (bad.length
        ? 'Oversized parts: ' + esc(bad.map((x) => x.name).join(', '))
        : '') +
      '</p>' +
      button(
        'apply-plate',
        hasLiveEdit() ? 'Apply edit and save plate' : 'Save plate',
        'check',
        'primary',
      ) +
      (project.mode === 'track'
        ? button('suggest', 'Suggest segments', 'split', 'secondary')
        : ''),
  );
  const suggest = $('#dialog [data-action="suggest"]');
  if (suggest)
    suggest.hidden = !bad.some((p) => p.role === 'road' || p.role === 'border');
  const footprints = bedParts.map((item) => [item, item.footprintXY]);
  $<FieldForm>('#plate-form')!.addEventListener('input', (e) => {
    const bed = values(e.currentTarget as FieldForm, false) as ProjectPlate;
    try {
      const fits = footprints.map(([item, hull]) => ({
        item,
        fit: fitPlate(hull, bed.width, bed.depth, bed.margin),
      }));
      const { fit } = fits.find((x) => x.item === part) ?? {};
      if (!fit) return;
      dialogPlate = bed;
      dialogPlateFit = fit;
      $('#plate-drawing')!.innerHTML = plateDiagram(part, bed);
      $('#plate-readout')!.textContent =
        part.name +
        ' · ' +
        (fit.fits ? 'Fits' : 'Exceeds plate') +
        ' at ' +
        fmt(fit.angle) +
        '° · ' +
        fmt(fit.width) +
        ' × ' +
        fmt(fit.depth) +
        ' mm';
      const over = fits.filter((x) => !x.fit.fits);
      if (suggest)
        suggest.hidden = !over.some(
          ({ item }) => item.role === 'road' || item.role === 'border',
        );
      $('#plate-overflow')!.textContent = over.length
        ? 'Oversized parts: ' + over.map((x) => x.item.name).join(', ')
        : '';
    } catch (error) {
      dialogPlate = null;
      dialogPlateFit = null;
      if (suggest) suggest.hidden = true;
      $('#plate-drawing')!.replaceChildren();
      // With no part selected there is no readout; show the reason below.
      const readout = $('#plate-readout');
      if (readout) readout.textContent = (error as Error).message;
      $('#plate-overflow')!.textContent = readout ? '' : (error as Error).message;
    }
    updateGuides();
  });
}
function openMenu() {
  showDialog(
    'Open or create',
    row(
      'browse',
      'Open project or model',
      'Foundry project or layout, Circuit track, STL, SVG or DXF',
      'open',
    ) +
      row(
        'new-design',
        'New design',
        'Start with an empty STL workspace.',
        'sketch',
      ) +
      row(
        'fresh',
        'New project',
        'Start with a bend and an example enclosure.',
        'plus',
      ) +
      row(
        'about',
        'About Foundry',
        'Version, geometry engine and component credits.',
        'info',
      ),
  );
}
Object.assign(actions, {
  'add-model': () => filePick('add-model', '.stl'),
  'pick-moving-face': () => startMatePick(true),
  'pick-reference-face': () => startMatePick(false),
  'close-dialog': closeDialog,
  open: openMenu,
  'export-menu': exportMenu,
  plate: plateMenu,
  browse: () => {
    closeDialog();
    filePick('open', OPEN_FILES);
  },
  about: () =>
    showDialog(
      'About Foundry',
      '<p>Press <b>F1</b> on any page for help with it, or choose <b>Help</b> in the top bar for every guide.</p><p class="hint">SlotForge Foundry ' +
        appVersion +
        (engineKind ? ' · ' + (engineKind === 'native' ? 'native geometry engine' : 'WebAssembly geometry engine') : '') +
        '</p>' +
        ($('#component-notices')
          ? '<details><summary>Component credits</summary><pre style="white-space:pre-wrap;font-size:10px">' +
            esc($<HTMLTemplateElement>('#component-notices')!.content.textContent) +
            '</pre></details>'
          : ''),
    ),
  fresh: async () => {
    closeDialog();
    art = null;
    editing = null;
    formKind = null;
    await rebuild(freshProject(), { fit: true });
  },
  'import-context': () =>
    project.mode === 'track'
      ? filePick('circuit', CIRCUIT_FILES)
      : filePick('stl', '.stl'),
  'import-shape': () => filePick('art', '.svg,.dxf'),
  save: async () => {
    await applyForOutput();
    download(
      cleanName(project.name) + '.slotfab',
      JSON.stringify(project),
      'application/json',
    );
    status('Project file saved');
  },
  rename: () =>
    showDialog(
      'Rename project',
      '<input id="new-name" class="text" aria-label="Project name" maxlength="100" value="' +
        esc(project.name) +
        '">' +
        button('apply-name', 'Rename', null, 'primary full'),
    ),
  'apply-name': async () => {
    const name = $<HTMLInputElement>('#new-name')!.value.trim() || project.name;
    closeDialog();
    // A rebuild clears pending edits: apply them before renaming.
    await applyForOutput();
    const next = clone(project);
    next.name = name;
    await rebuild(next);
  },
  'apply-plate': async () => {
    const fromDraft = hasLiveEdit();
    const next = fromDraft ? candidate().next : clone(project);
    next.plate = values($<FieldForm>('#plate-form')!) as ProjectPlate; // the plate dialog is open
    checkProject(next);
    closeDialog();
    await rebuild(next, {
      onError: fromDraft ? reportDraftFailure : undefined,
    });
  },
  suggest: async () => {
    const next = hasLiveEdit() ? candidate().next : clone(project);
    next.plate = values($<FieldForm>('#plate-form')!) as ProjectPlate; // the plate dialog is open
    checkProject(next);
    const bed = next.plate;
    const shown = shownDraft?.result ?? parts;
    const oversized = shown.filter(
      (part) =>
        !fitPlate(part.footprintXY, bed.width, bed.depth, bed.margin).fits,
    );
    const divisible = oversized.filter(
      (part) => part.role === 'road' || part.role === 'border',
    );
    const bad = divisible.find((part) => part.id === selected) ?? divisible[0];
    if (!bad) return;
    const answer = await call('suggest', {
      id: bad.id,
      params: next.track.params,
      plate: bed,
      plan: next.track.plan,
    });
    if (!answer.fits) {
      notice(answer.reason);
      $('#plate-overflow')!.textContent = answer.reason;
      return;
    }
    const diamond = next.track.params.special?.type === 'diamond';
    const setting = diamond
      ? answer.key === 'segments'
        ? answer.count === 1 ? 'one whole crossing' : 'one centre block and ' + (answer.count - 1) + ' section' + (answer.count === 2 ? '' : 's') + ' on each arm'
        : answer.count + ' border segment' + (answer.count === 1 ? '' : 's') + ' per arm'
      : answer.count + ' segments';
    showDialog(
      'Split to fit',
      '<p>' +
        esc(bad.name) +
        ' fits the ' +
        fmt(bed.width) +
        ' × ' +
        fmt(bed.depth) +
        ' mm plate with ' + esc(setting) + ', including its connectors.</p>' +
        button(
          'apply-suggestion',
          diamond ? 'Apply plate and segmentation' : 'Apply plate and ' + answer.count + ' segments',
          'split',
          'primary',
        ),
    );
    actions['apply-suggestion'] = async () => {
      closeDialog();
      (next.track.params as unknown as Record<string, unknown>)[answer.key] = answer.count;
      await rebuild(next, { fit: true });
    };
  },
  'mode-track': () => switchMode('track'),
  'mode-editor': () => switchMode('editor'),
  'scale-car': () => {
    if (scaleCar.active) { scaleCar.close(); return; }
    if (pickMode === 'measure') {
      pickMode = 'select';
      clearPick();
      render();
      $('#view-hint')!.textContent = navigationHint;
    }
    scaleCar.open();
  },
  fit: () => stage.fitView(true),
  pick: () => {
    scaleCar.close();
    pickMode = 'select';
    if (project.mode === 'editor') {
      cancelLive();
      editing = null;
      editorTab = 'select';
      toolArmed = false;
    }
    clearPick();
    render();
    $('#view-hint')!.textContent = navigationHint;
  },
  measure: () => {
    scaleCar.close();
    cancelLive();
    if (project.mode === 'editor') {
      editing = null;
      editorTab = 'select';
      toolArmed = false;
    }
    pickMode = 'measure';
    clearPick();
    render();
    $('#view-hint')!.textContent = 'Click two points on the model';
  },
  'multi-pick': () => {
    extendPicks = !extendPicks;
    const control = $('[data-action="multi-pick"]');
    control?.setAttribute('aria-pressed', String(extendPicks));
  },
  'whole-face': () => pickSeed && enqueueSurface(pickSeed, false, true),
  'use-adjacent-face': () => {
    pickedEdges = [];
    finishEdge = null;
    stage.highlightRegions(selected, selectedFaces);
    renderInspector();
  },
  // In Track Set an applied edit of a pack piece is saved into its pack.
  apply: async () => {
    const pieceOnly = project.mode === 'track' && project.libraryPiece && !packRuleChanges().length;
    if ((await applyForm()) && pieceOnly) await savePieceToPack();
  },
  'apply-collection': applyToCollectionAction,
  'use-pack-section': usePackSection,
  'view-fit-warning': () => $('#live-status')?.focus(),
  'show-warning-setting': () => focusTrackSetting(activeWarning?.setting),
  'line-dimensions': () =>
    focusTrackSetting({ tab: 'geometry', field: 'whiteLineWidth' }),
  restore: restoreForm,
  'cancel-op': () => {
    cancelLive();
    formDrafts.delete(draftKey());
    editing = null;
    assemblyPeers.clear();
    assemblyFaces.clear();
    editorTab = 'select';
    toolArmed = false;
    clearPick();
    art = null;
    formKind = null;
    renderInspector();
  },
  calibrate: () => {
    const dist = distanceMeasured() as number; // null > 0 is false
    if (!(dist > 0) || measurePart !== selected)
      throw Error(
        'Choose Measure in the viewport and pick two points on the selected part.',
      );
    showDialog(
      'Calibrate scale',
      '<p class="hint">Measured distance: ' +
        fmt(dist) +
        ' mm</p><form id="scale-form">' +
        field('known', 'Actual distance', +dist.toFixed(3)) +
        '</form><p id="calibration-result" class="selection-note" role="status">Scale × 1</p>' +
        button('apply-calibration', 'Scale selected part', 'check', 'primary'),
    );
    const calibrationForm = $<FieldForm>('#scale-form')!; // just drawn
    calibrationForm.addEventListener('input', () => {
      live.cancel();
      const scale = calibrationForm.elements.known.valueAsNumber / dist;
      if (!(scale > 0 && Number.isFinite(scale))) {
        showCommitted();
        $('#calibration-result')!.textContent = 'Enter a positive distance.';
        return;
      }
      const op = {
        type: 'transform',
        id: (newEditId ??= uid()),
        target: selected,
        scale,
        rotate: [0, 0, 0],
        move: [0, 0, 0],
        label: 'Calibrate size',
      };
      const next = {
        ...project,
        editor: { ...project.editor, ops: [...project.editor.ops, op] },
      };
      activeTrial = { next, op, selectId: selected };
      $('#calibration-result')!.textContent =
        'Scale × ' +
        fmt(scale) +
        ' · ' +
        current()
          .bounds.max.map((v: number, i: number) => fmt((v - current().bounds.min[i]) * scale))
          .join(' × ') +
        ' mm';
      live.schedule(activeTrial);
    });
    $('#dialog')!.addEventListener(
      'close',
      () => {
        if (!busy && $<FieldForm>('#scale-form') === calibrationForm) {
          cancelLive();
          refreshLive();
        }
      },
      { once: true },
    );
    actions['apply-calibration'] = async () => {
      const n = values($<FieldForm>('#scale-form')!).known; // the dialog is open
      if (!(n > 0)) throw Error('Enter a positive distance.');
      closeDialog();
      await transformPart({ scale: n / dist, label: 'Calibrate size' });
    };
  },
  'lay-flat': async () => {
    if (!region?.planar)
      throw Error('Select a flat face to rest on the plate.');
    await transformPart({ layFlat: region.normal, label: 'Lay face on plate' });
  },
  undo: async () => {
    if (!history.length) return;
    const prev = history.at(-1)!, // checked above
      old = project;
    if (
      await rebuild(prev, { record: false, fit: prev.mode !== project.mode })
    ) {
      history.pop();
      future.push(old);
      render();
    }
  },
  redo: async () => {
    if (!future.length) return;
    const next = future.at(-1)!, // checked above
      old = project;
    if (
      await rebuild(next, { record: false, fit: next.mode !== project.mode })
    ) {
      future.pop();
      history.push(old);
      render();
    }
  },
  'edit-part': async () => {
    await applyForOutput();
    const part = current();
    if (!part) return;
    const bytes = await call('export', { mode: 'part', id: part.id });
    const next = clone(project),
      p = next.track.params;
    next.mode = 'editor';
    next.editor = {
      source: { label: part.name, data: toBase64(bytes) },
      ops: [],
    };
    // A part of a pack piece stays linked to it in the Library.
    const link = project.libraryPiece;
    next.stlPart = link
      ? {
          source: {
            collectionId: link.collectionId,
            pieceId: link.pieceId,
            part: part.id,
            revision: link.revision,
            label: project.name + ' · ' + part.name,
          },
        }
      : {};
    if (part.role === 'clip') {
      const sourceType = clipTypeFromSTL(bytes);
      if (sourceType) next.editor.source.clipType = sourceType;
    }
    if (p.kind === 'curve' && !p.special && part.role === 'road') {
      const idx = Number(part.id.split('-').at(-1)) - 1,
        step = p.angle / p.segments,
        start = 90 + p.angle / 2 - step * (idx + 1);
      (next.editor.source as Source).arc = {
        center: [0, -p.radius],
        start,
        end: start + step,
        mid: start + step / 2,
      };
    }
    if (await rebuild(next, { fit: true })) {
      editing = null;
      formKind = null;
      art = null;
      renderInspector();
    }
  },
  // STL Edit: keep this model in the Library as an STL part. The first save
  // makes it; later saves update it. An edited copy of a Library part keeps a
  // link to the part it was based on.
  'save-stl-part': async () => {
    if (project.mode !== 'editor' || !parts.length)
      throw Error('Open or create a model before saving it to the Library.');
    await applyForOutput();
    const store = await openTrackLibrary();
    // Undo steps share the model's source object, so a part saved from this
    // model is found again even when Undo restored a project without its link.
    let link: StlLink = project.stlPart ?? savedStlParts.get(project.editor.source) ?? {};
    const edited = project.editor.ops.length > 0;
    // An original (an uploaded STL) is never overwritten: its edits become a
    // new part based on it.
    if (link.id && link.original && edited)
      link = { basedOn: link.id, name: link.name + ' (edited)' };
    const name =
      link.name ??
      (project.editor.source.empty ? project.name : project.editor.source.label) +
        (link.source && edited ? ' (edited)' : '');
    const original = !edited && !link.source && !link.basedOn;
    const id = await store.saveStlPart({
      id: link.id ?? undefined,
      name,
      basedOn: link.basedOn ?? null,
      source: link.source ?? null,
      project: { ...project, stlPart: undefined },
    });
    const stlPart = { ...link, id, name, original };
    project = { ...project, stlPart };
    savedStlParts.set(project.editor.source, stlPart);
    persist();
    notice('Saved to the Library as "' + name + '".');
  },
  'export-kit': async () => {
    closeDialog();
    await applyForOutput();
    download(
      cleanName(project.name) + '-kit.zip',
      await call('kit', null),
      'application/zip',
    );
    status('Printable parts exported');
  },
  'export-borders': async () => {
    closeDialog();
    await applyForOutput();
    download(
      cleanName(project.name) + '-borders.zip',
      await call('borderSTLs', null),
      'application/zip',
    );
    status('Border STLs exported');
  },
  'export-barriers': async () => {
    closeDialog();
    await applyForOutput();
    download(
      cleanName(project.name) + '-barriers.zip',
      await call('barrierSTLs', null),
      'application/zip',
    );
    status('Barrier STLs exported');
  },
  'export-offroad': async () => {
    closeDialog();
    await applyForOutput();
    download(
      cleanName(project.name) + '-off-road.zip',
      await call('offroadSTLs', null),
      'application/zip',
    );
    status('Off-road STLs exported');
  },
  'export-supports': async () => {
    closeDialog();
    await applyForOutput();
    download(
      cleanName(project.name) + '-bridge-supports.zip',
      await call('supportSTLs', null),
      'application/zip',
    );
    status('Bridge support STLs exported');
  },
  'export-keeper-tool': async () => {
    if ($<HTMLDialogElement>('#dialog')!.open) closeDialog();
    download(KEEPER_TOOL_FILENAME, await call('keeperToolSTL', null), 'model/stl');
    status('Keeper tool STL exported');
  },
  'fit-samples': async () => {
    const { next } = candidate();
    download(
      cleanName(project.name) + '-fit-samples.zip',
      await call('fitSamples', next.track.params),
      'application/zip',
    );
    status('Connector fit samples exported');
  },
  'offroad-lift': () => {
    const button = $('[data-action="offroad-lift"]')!;
    stage.liftOffroad(button.getAttribute('aria-pressed') !== 'true');
    button.setAttribute('aria-pressed', String(Boolean(stage.offroadLifted)));
  },
  'offroad-other': () => exportOffroad('other', '-for-other-tracks.stl', 'Off-road parts for other tracks exported'),
  'offroad-test': () => exportOffroad('test', '-off-road-test-strip.stl', 'Off-road test strip exported'),
  'export-crossing-sample': async () => {
    const { next } = candidate();
    download(cleanName(next.name) + '-crossing-test.stl',
      await call('crossingSample',next.track.params),'model/stl');
    status('Crossing test STL exported');
  },
  'test-joint': () => {
    const { next } = candidate(),
      p = next.track.params;
    if (p.kind === 'import')
      throw Error(
        'Joint samples currently use a generated straight or circular bend.',
      );
    const options = jointSampleChoices(p);
    if (!options.length) throw Error('Choose tabs or clips for a joint first.');
    showDialog(
      'Export a test joint',
      '<p class="hint">Print short mating sections with the current clearance and connector positions.</p>' +
        options
          .map(([key, type, name]: string[]) => row('coupon-' + key, name, type, 'join'))
          .join(''),
    );
    for (const [key] of options)
      actions['coupon-' + key] = async () => {
        closeDialog();
        download(
          cleanName(project.name) + '-test-' + key + '.zip',
          await call('testJoint', { params: p, which: key }),
          'application/zip',
        );
      };
  },
  duplicate: async () => {
    const next = clone(project),
      part = current(),
      id = uid();
    next.editor.ops.push({
      id,
      target: selected,
      type: 'duplicate',
      label: 'Duplicate part',
      move: [part.bounds.max[0] - part.bounds.min[0] + 5, 0, 0],
    });
    await rebuild(next, { fit: true, selectId: id });
  },
  'separate-shells': async () => {
    const next = clone(project);
    next.editor.ops.push({
      id: uid(),
      target: selected,
      type: 'separate',
      label: 'Separate shells',
    });
    await rebuild(next);
  },
});
async function transformPart(extra: Record<string, unknown>) {
  const next = clone(project);
  next.editor.ops.push({
    type: 'transform',
    id: uid(),
    target: selected,
    scale: 1,
    rotate: [0, 0, 0],
    move: [0, 0, 0],
    ...extra,
  });
  await rebuild(next, { fit: true });
}
for (const mode of ['part', 'assembly', 'additions', 'base'])
  actions['export-' + mode] = async () => {
    if ($<HTMLDialogElement>('#dialog')!.open) closeDialog();
    await applyForOutput();
    const data = await call('export', {
      mode: mode === 'part' ? 'printPart' : mode,
      id: selected,
    });
    download(
      cleanName(mode === 'part' ? current().name : project.name + '-' + mode) +
        '.stl',
      data,
      'model/stl',
    );
    status('Exported ' + mode + ' STL');
  };
async function switchMode(mode: string) {
  leaveHome();
  leaveLibraryPage();
  leavePlanner();
  if (project.mode === mode) return;
  const next = { ...project, mode };
  if (await rebuild(next, { fit: true })) {
    art = null;
    formKind = null;
    editing = null;
    renderInspector();
  }
}
// Stored loops define the edit even if an earlier edit changes triangle IDs.
// Reuse pick hints for Shift-click only after matching the actual saved outline.
async function recoverFacePicks(op: EditOp) {
  const walls = op.type === 'wallModify';
  if (
    !historyInput ||
    (!walls && (op.tool !== 'move-face' || !op.faceRefs?.length))
  )
    return;
  const token = pickGeneration;
  try {
    const members: Picked[] = [];
    const refs = walls
      ? await call('wallPicks', {
          id: op.target,
          historyId: op.id,
          walls: op.walls,
        })
      : op.faceRefs;
    for (const ref of refs) {
      const seed: Seed = {
        id: op.target!, // a face edit has its target
        triangle: ref.triangle,
        point: ref.point,
        whole: walls || ref.whole,
        source: historyInput,
        project,
      };
      const member = await resolveSurface(
        seed,
        walls ? 0 : (ref.tolerance ?? tolerance),
      );
      if (token !== pickGeneration) return;
      members.push(member);
    }
    const result = walls ? wallRegion(members) : composeFaceSelection(members);
    const matches =
      walls ||
      (op.faces
        ? op.faces.length === members.length &&
          op.faces.every(({ frame, loops }: { frame: Frame; loops: number[][][] }, i: number) =>
            matchesSavedFaceOutline(members[i], frame, loops),
          )
        : matchesSavedFaceOutline(result, op.frame, op.loops));
    if (!matches) return;
    selectedFaces = members;
    region = result;
    // One member per ref: a face edit has faceRefs (checked above), and
    // validateWallEdgeModify() refuses a wall edit without walls.
    pickSeed = members.at(-1)!.seed;
    stage.highlightRegions(selected, selectedFaces);
  } catch {
    // The numerical edit remains available on its original saved geometry.
  }
}
async function loadSavedEdges(op: EditOp) {
  const refs = op.rims ?? op.edges ?? (op.edge ? [op.edge] : []);
  pickedEdges = refs;
  if (refs.length) {
    const token = pickGeneration;
    try {
      const resolved = await call('restoredEdges', {
        id: op.target,
        historyId: op.id,
        edges: refs,
      });
      if (token !== pickGeneration) return;
      pickedEdges = resolved;
    } catch {
      // Retain the saved references so a changed input can be corrected.
    }
  }
  finishEdge = pickedEdges.at(-1) ?? null;
}
async function fromHistory(id: string) {
  const op = project.editor.ops.find((o) => o.id === id);
  if (!op) return;
  if (op.type === 'sketch') return openSketch(op);
  if (op.type === 'surfaceEdit') return openSurfaceBrush(op);
  if (
    ![
      'transform',
      'combineParts',
      'alignParts',
      'split',
      'radialSplit',
      'cut',
      'add',
      'tiltFace',
      'trimFace',
      'moveFaces',
      'hollow',
      'simplify',
      'reshape',
      'mould',
      'copies',
      'createSolid',
      'hole',
      'edgeFinish',
      'featurePattern',
    ].includes(op.type) &&
    !featureTab(op.type)
  ) {
    notice('This step has no settings. The bin beside it removes it.');
    return;
  }
  clearPick();
  cancelLive();
  const token = pickGeneration,
    applied = project;
  const sourceParts =
    historyInput?.id === id && historyInput.project === applied
      ? historyInput.parts
      : await call('historySource', id);
  if (project !== applied || pickGeneration !== token) {
    void call('forgetHistory', id).catch(() => {});
    return;
  }
  historyInput = { id, project: applied, parts: sourceParts };
  toolArmed = false;
  editing = id;
  selected = op.target ?? sourceParts[0]?.id;
  activeSketchId = op.sketchId ?? null;
  await loadSavedEdges(op);
  assemblyPeers = new Set(op.tools ?? (op.reference ? [op.reference] : []));
  assemblyFaces.clear();
  pendingMate = null;
  if (op.sourceFace) {
    assemblyFaces.set(op.target!, op.sourceFace); // an alignment has its target
    assemblyFaces.set(op.reference, op.destinationFace);
  }
  art = null;
  formKind = op.profileKind;
  if (['split', 'radialSplit'].includes(op.type)) {
    splitKind = op.type;
    axis = op.axis ?? 'x';
  }
  editorTab =
    op.type === 'createSolid'
      ? op.kind
      : (featureTab(op.type) ??
        (['hollow', 'simplify', 'reshape', 'mould', 'copies'].includes(op.type)
          ? op.type
          : op.tool === 'text'
            ? 'text'
            : op.type === 'combineParts'
              ? 'combine-parts'
              : op.type === 'alignParts'
                ? 'align-parts'
                : op.type === 'trimFace'
                  ? op.reference === 'top'
                    ? 'trim-top'
                    : 'trim-face'
                  : op.tool === 'move-face'
                    ? 'move-face'
                    : ['split', 'radialSplit'].includes(op.type)
                      ? 'split'
                      : op.type === 'tiltFace'
                        ? 'tilt'
                        : op.type === 'transform'
                          ? 'transform'
                          : op.type === 'cut'
                            ? 'cut-shape'
                            : 'shape'));
  toolView = viewOfStep(op);
  editorSection = sectionOf(editorTab) || 'faces';
  stage.select(selected, hidden);
  showCommitted();
  await recoverFacePicks(op);
  if (token !== pickGeneration || historyInput?.id !== id) return;
  render();
}
const lastViews = new Map<string, string>();
/** Opens a section of Track Set, or a tool of STL Edit; `view` is which button of the tool was used. */
async function openTab(nextTab: string, { view = '', moving = false } = {}) {
  if (project.mode === 'editor') cancelLive();
  pendingMate = null;
  stage.select(selected, hidden, assemblyPeers);
  if (assemblyTab(nextTab)) {
    clearPick();
    assemblyFaces.clear();
  }
  // A click on a dense mesh can still be resolving when the user chooses
  // a face tool. The pending pick belongs to the same committed surface.
  if (project.mode !== 'editor' || !isFaceTool(nextTab)) pickGeneration++;
  newEditId = null;
  focusedField = moving ? 'mx' : '';
  if (project.mode === 'editor' && nextTab === 'select') {
    formDrafts.delete(draftKey());
    formKind = null;
    art = null;
  }
  editing = null;
  if (project.mode === 'track') trackTab = nextTab;
  else {
    // Back from a tool for the whole part: its section stays open.
    if (nextTab === 'select' && editorTab !== 'select' && sectionOf(editorTab) !== 'faces' && !isSolidTool(editorTab)) clearPick();
    if (nextTab !== 'select') editorSection = sectionOf(nextTab) || 'faces';
    toolView = view || (nextTab === 'select' ? '' : (editTool(toolKeyOf(nextTab)!).view ?? ''));
    editorTab = nextTab;
    // The buttons of these tools share fields that mean something else on each.
    if (['reshape', 'copies'].includes(editorTab)) {
      if (lastViews.get(editorTab) !== toolView) formDrafts.delete(draftKey());
      lastViews.set(editorTab, toolView);
    }
    if (!['select', 'edge-finish', 'hole-modify'].includes(editorTab)) {
      pickedEdges = [];
      finishEdge = null;
    }
    if (!isSolidTool(editorTab)) activeSketchId = null;
    if (editorTab === 'edge-finish' && !pickedEdges.length && pickSeed) {
      try {
        finishEdge = await nearFinishEdge(toolPart(), pickSeed);
        pickedEdges = finishEdge ? [finishEdge] : [];
      } catch (err) {
        finishEdge = null;
        notice((err as Error).message);
      }
    }
    if (editorTab === 'trim-top') clearPick();
    toolArmed =
      editorTab !== 'select' &&
      (editorTab === 'split' ||
        isSolidTool(editorTab) ||
        isFeatureTool(editorTab) ||
        editorTab === 'simplify' ||
        editorTab === 'reshape' ||
        editorTab === 'mould' ||
        editorTab === 'copies' ||
        assemblyTab(editorTab) ||
        editorTab === 'trim-top' ||
        formDrafts.has(draftKey()) ||
        (isFaceTool(editorTab) && !!region));
    if (pickMode === 'measure') {
      pickMode = 'select';
      measurePoints = [];
      $('[data-action="pick"]')!.classList.add('active');
      $('[data-action="measure"]')!.classList.remove('active');
      $('#view-hint')!.textContent = navigationHint;
    }
  }
  renderInspector();
  if (project.mode === 'editor') {
    ($('.property-scroll') ?? $('.inspector')!).scrollTop = 0;
    const distance = $<HTMLInputElement>(
      '#settings-form [name="trimAmount"], #settings-form [name="faceDistance"]:enabled, #settings-form [name="faceHeight"]:enabled',
    );
    if (distance && window.matchMedia('(pointer: fine)').matches) {
      distance.focus({ preventScroll: true });
      distance.select();
    }
  }
}
async function openEditSection(id: string) {
  const first = EDIT_SECTIONS.find((s) => s.id === id)?.first;
  editorSection = id;
  if (first) return openTab(editTool(first).tab!, { view: editTool(first).view });
  clearPick();
  activeSketchId = null;
  // Two parts are the two to join.
  if (id === 'join' && parts.length === 2) assemblyPeers = new Set(parts.map((p) => p.id).filter((p) => p !== selected));
  await openTab('select');
  render();
}
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (
    !busy &&
    !inAction &&
    (e.target as HTMLElement).id === 'settings-form' &&
    (project.mode === 'track' || editorTab !== 'select')
  )
    // Enter does what the visible Apply button does.
    Promise.resolve(
      packRuleChanges().length ? applyToCollectionAction() : actions.apply(),
    ).catch(reportActionError);
});
document.addEventListener('click', async (e) => {
  const el = (e.target as Element).closest('button');
  if(el?.closest('#track-planner') || (planning && planner!.busy))return; // planning: made
  if (!el || el.disabled || busy || inAction || starting) return;
  const nextTab = el.dataset.tab ?? el.dataset.returnTab ?? el.dataset.openTool;
  acting(true);
  try {
    if (el.dataset.togglePartGroup) {
      setPartGroupOpen(
        el.dataset.togglePartGroup,
        el.getAttribute('aria-expanded') !== 'true',
      );
    } else if (el.dataset.visibleGroup) {
      const group = trackPartGroups.find(
        ({ id }) => id === el.dataset.visibleGroup,
      );
      if (project.mode === 'track' && group) {
        toggleGroupVisibility(group, hidden);
        stage.select(selected, hidden);
        renderParts(selectableParts(), shownDraft?.trial.selectId ?? selected);
        updateGuides();
      }
    } else if (el.dataset.sketch) {
      selectSketch(el.dataset.sketch);
    } else if (el.dataset.moveSign) {
      const distance = (el.form as FieldForm).elements.faceDistance;
      distance.value =
        (Number(el.dataset.moveSign) * (Math.abs(distance.valueAsNumber) || 1)) as unknown as string;
      distance.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (
      el.dataset.includePart ||
      (el.dataset.part && e.shiftKey && project.mode === 'editor')
    ) {
      toggleAssemblyMember((el.dataset.includePart ?? el.dataset.part)!); // checked above
    } else if (el.dataset.restoreField) restoreField(el.dataset.restoreField);
    else if (planning && ['save','export-menu','plate'].includes(el.dataset.action!)) await planner!.action(el.dataset.action!); // one of the three
    else if (planning && el.dataset.action==='open') filePick('open',OPEN_FILES);
    else if (el.dataset.packPiece) await openPackPieceById(el.dataset.packPiece);
    else if (el.dataset.openPack) await openPackById(el.dataset.openPack);
    else if (el.dataset.action) await actions[el.dataset.action]?.();
    else if (el.dataset.section && project.mode === 'editor') await openEditSection(el.dataset.section);
    else if (el.dataset.turnBy) {
      const turn = (el.form as FieldForm).elements.rz;
      turn.value = String((Number.isFinite(turn.valueAsNumber) ? turn.valueAsNumber : 0) + Number(el.dataset.turnBy));
      turn.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (nextTab) await openTab(nextTab, { view: el.dataset.view, moving: el.dataset.openTool === 'transform' });
    else if (el.dataset.part) {
      if (
        (project.mode === 'track' ? selectableParts() : parts).some(
          (p) => p.id === el.dataset.part,
        )
      ) {
        if (project.mode === 'editor') cancelLive();
        toolArmed = false;
        if (project.mode === 'editor') {
          editorTab = 'select';
          pickMode = 'select';
        }
        choosePart(el.dataset.part);
      } else notice('Apply this edit to select the new part.');
    } else if (el.dataset.visible) {
      const id = el.dataset.visible;
      hidden.has(id) ? hidden.delete(id) : hidden.add(id);
      if (id === selected) {
        clearPick();
      }
      stage.select(selected, hidden);
      if (project.mode === 'track') {
        renderParts(selectableParts(), shownDraft?.trial.selectId ?? selected);
        updateGuides();
      } else render();
    } else if (el.dataset.opToggle) await toggleStep(el.dataset.opToggle);
    else if (el.dataset.opDelete) await deleteStep(el.dataset.opDelete);
    else if (el.dataset.op) await fromHistory(el.dataset.op);
  } catch (err) {
    reportActionError(err);
  } finally {
    acting(false);
  }
});
$('#inspector')!.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>('[data-auto-count]');
  if (!button || busy) return;
  const select = (button.form as FieldForm).elements.namedItem('count_' + button.dataset.autoCount)!; // the count beside it
  changeJointCount(select, storeField as (field: unknown) => void, true);
  updateRestoreControls();
  refreshLive();
});
listenFriendlyControls($('#inspector')!);
listenOffroad($('#inspector')!, (field) => focusTrackSetting({ field, tab: 'geometry' }));
$('#inspector')!.addEventListener('input', (e) => {
  if (busy) return;
  // A slider has no name either: it sets its number field, which goes on as typed.
  const slid = slideField(e.target as HTMLInputElement);
  // The Centred / Off-centre switch has no name: it sets the edge field.
  const el = (slid ?? applySlotMode(e.target as SlotControl) ?? e.target) as InspectorField;
  if (!el.name) return;
  // The Lanes choice of Slot position carries the distances into the other
  // mode; those fields are part of the edit.
  for (const filled of applySlotLanes(el, (el.form.elements.namedItem('laneSpacing') as Field | null)?.valueAsNumber as number))
    storeField(filled as Field);
  changeJointCount(el, storeField as (field: unknown) => void);
  if (/^place_(inner|outer)/.test(el.name)) {
    const mutes = el.form.elements.placementMutes;
    if (mutes?.value) {
      mutes.value = mutes.value
        .split(',')
        .filter((key: string) => key !== el.name.slice(6))
        .join(',');
      storeField(mutes);
    }
  }
  if (el.name === 'trimMode') {
    const part = toolPart(),
      saved = project.editor.ops.find((op) => op.id === editing);
    const frame = trimFrame(part, saved),
      amount = el.form.elements.trimAmount;
    if (part && frame && Number.isFinite(amount.valueAsNumber)) {
      const m = faceTrimMetrics(
        part.positions,
        frame,
        el.form.dataset.trimMode!, // set by renderInspector()
        amount.valueAsNumber,
      );
      const converted = el.value === 'remaining' ? m.remaining : m.face - m.cut;
      amount.value = converted > 0 ? String(+converted.toPrecision(10)) : '';
      storeField(amount);
    }
    el.form.dataset.trimMode = el.value;
  }
  focusedField = el.name;
  if (el.name === 'laneMode' && el.value !== 'uniform') {
    const middle = el.form.elements.laneMiddle;
    const spacing = el.form.elements.laneSpacing.valueAsNumber;
    if (
      el.value === 'spread'
        ? middle.valueAsNumber <= spacing
        : middle.valueAsNumber >= spacing
    ) {
      middle.value = suggestedSpacing(spacing, el.value) as unknown as string;
      storeField(middle);
    }
  }
  // A chosen off-road surface brings its own starting values.
  for (const filled of applyOffroadChoice(el)) storeField(filled as Field);
  syncTrackShapeControls(el.form);
  storeField(el);
  if (el.name === 'tolerance') {
    updateRestoreControls();
    updateBoundaryAngle(el);
    return;
  }
  if (
    project.mode === 'editor' &&
    editorTab !== 'select' &&
    el.name !== 'tolerance'
  )
    toolArmed = true;
  if (!el.form.elements.faceMoveMode) syncOperationControls(el.form);
  if (isFeatureTool(editorTab))
    syncFeatureForm(
      el.form,
      project.editor.ops.find((op) => op.id === editing),
    );
  updateRestoreControls();
  refreshLive();
});
$('#inspector')!.addEventListener('focusin', (e) => {
  if ((e.target as Field).name) {
    focusedField = (e.target as Field).name;
    if (shownDraft && region) {
      if (focusedField === 'tolerance')
        stage.highlightRegions(selected, selectedFaces);
      else stage.clearHighlight();
    }
    updateGuides();
  }
});
$('#inspector')!.addEventListener('change', (e) => {
  if ((e.target as Element).matches('[data-silhouette-view]')) {
    updateGuides();
    return;
  }
  const name = (e.target as Field).name;
  // A committed slot distance shows the half millimetre it is stored at.
  if (project.mode === 'track' && !busy && snapSlotField(e.target as Field)) {
    storeField(e.target as Field);
    updateRestoreControls();
    // The snap can undo the edit, so the status and Save label follow it.
    refreshLive();
  }
  if (
    isSolidTool(editorTab) &&
    [
      'primitiveShape',
      'creationResult',
      'profileSketch',
      'loftSketch',
    ].includes(name)
  ) {
    renderInspector();
    return;
  }
  if (['assemblyTarget', 'alignment', 'combineMethod'].includes(name)) {
    pendingMate = null;
    stage.select(selected, hidden, assemblyPeers);
    renderInspector();
    return;
  }
  if (['kind', 'profileKind', 'splitKind', 'axis'].includes(name))
    renderInspector();
  if (
    trackTab === 'borders' &&
    project.mode === 'track' &&
    name === 'borderSide'
  )
    renderInspector();
});
// Help & Guides (help.ts): the window, and the drawer with the article for the page in use. The pill on
// screen says which page that is: the one in the window in front, else the last one that shows.
const helpTool = () => {
  const front = [...document.querySelectorAll('dialog[open]:not(.help-dialog)')].at(-1);
  const shown = (el: ParentNode) => [...el.querySelectorAll<HTMLElement>('.help-pill')].filter((b) => b.checkVisibility()).at(-1);
  return ((front && shown(front)) ?? shown(document))?.dataset.helpHere ?? '';
};
async function openHelpTool(tool: string) {
  if (busy || inAction || starting) {
    notice('Foundry is still working. Try again in a moment.');
    return;
  }
  const [mode, tab] = tool.split('/');
  acting(true);
  try {
    await actions['mode-' + mode]();
  } catch (err) {
    reportActionError(err);
    return;
  } finally {
    acting(false);
  }
  if (!tab || project.mode !== mode) return;
  if (mode === 'editor' && tab === 'add') return void actions['add-part']();
  if (mode === 'track') return void $(`#track-sections [data-tab="${tab}"]`)?.click();
  if (!parts.length && !isSolidTool(tab)) return notice('Add a part first: this tool works on a part.');
  await openTab(tab).catch(reportActionError);
  render();
}
const help = createHelp({
  openTool: openHelpTool,
  here: helpTool,
  place: () => {
    const shown = (selector: string) => [...document.querySelectorAll(selector)].filter((el) => el.checkVisibility()).map((el) => el.getBoundingClientRect());
    const bar = shown('.appbar')[0].bottom;
    const left = shown('.inspector, .pl-inspector, .bd-panel')[0]?.left ?? 0;
    // Beside the settings it explains, where there is room for both, and below the buttons over the
    // model (sections, face tools, the Planner's bar), so they stay in reach.
    if (innerWidth < 1100 || left < innerWidth / 2) return { top: bar, right: 0 };
    const bars = shown('.stage-head, #track-sections, .pl-sections, .bd-centre > header');
    return { top: Math.min(innerHeight / 3, Math.max(bar, ...bars.map((r) => r.bottom))), right: innerWidth - left };
  },
});
// Before the pages and windows see them: Help works in all of them, also while a calculation runs.
window.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-help-here], [data-help-open]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  if (b.dataset.helpHere) help.openDrawer(b.dataset.helpHere);
  else help.open();
}, true);
window.addEventListener('keydown', (e) => {
  if (help.windowOpen) {
    if (e.key === 'F1') e.preventDefault();
    return;
  }
  if (e.key === 'F1') help.toggleDrawer();
  else if (e.key === 'Escape' && help.drawerOpen) help.closeDrawer();
  else return;
  e.preventDefault();
  e.stopPropagation();
}, true);
document.addEventListener('keydown', (e) => {
  if (buildingsOpen) { buildingsPage?.keydown(e); return; }
  if (busy || inAction || starting || document.querySelector('dialog[open]'))
    return;
  if(planning) {
    if(e.defaultPrevented)return;
    if((e.target as Element).matches('input,textarea,select')){if(e.key==='Escape')(e.target as HTMLElement).blur();return;}
    if(e.key==='Escape'){planner!.escape();return;} // planning: made
    const command=e.ctrlKey||e.metaKey;
    const key=command ? ({s:'save',o:'open',z:e.shiftKey?'redo':'undo',y:'redo'} as Record<string, string>)[e.key.toLowerCase()]
      : e.key==='Delete'?'remove':null;
    if(key){e.preventDefault();if(key==='open')filePick('open',OPEN_FILES);else planner!.action(key);} // planning: made
    return;
  }
  if (e.key === 'Escape' && scaleCar.active && !(e.target as Element).matches('select')) {
    scaleCar.close();
    $('[data-action="scale-car"]')!.focus();
    e.preventDefault();
    return;
  }
  if (e.key === 'Escape' && project.mode === 'editor') {
    // Escape in a field only leaves the field; the next one closes the tool.
    if ((e.target as Element).matches('input,textarea,select')) {
      (e.target as HTMLElement).blur();
      e.preventDefault();
      return;
    }
    if (editorTab !== 'select' || pickMode === 'measure')
      $('.editor-back, .form-actions [data-return-tab]')?.click();
    else if (region) {
      clearPick();
      render();
    }
    e.preventDefault();
    return;
  }
  if ((e.target as Element).matches('input,textarea,select')) return;
  if (e.key === 'Escape' && (shownDraft || liveState === 'updating')) {
    Promise.resolve()
      .then(restoreForm)
      .catch(reportActionError);
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase(),
      action =
        key === 's'
          ? 'save'
          : key === 'o'
            ? 'open'
            : key === 'z'
              ? e.shiftKey
                ? 'redo'
                : 'undo'
              : key === 'y'
                ? 'redo'
                : null;
    if (action) {
      e.preventDefault();
      // The same guard as a click: no other action runs alongside.
      acting(true);
      Promise.resolve()
        .then(() => actions[action]())
        .catch(reportActionError)
        .finally(() => acting(false));
    }
  }
});
$('#dialog')!.addEventListener('click', (e) => {
  if (e.target === $('#dialog')) {
    const r = $('#dialog')!.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeDialog();
  }
});
$('#dialog')!.addEventListener('close', () => {
  dialogPlate = null;
  dialogPlateFit = null;
  updateGuides();
});

async function start() {
  let restored = null,
    unopened = false;
  try {
    restored = await recover();
  } catch {
    savedState = 'Use Save to keep a project file';
    unopened = true;
  }
  if (
    restored &&
    (await rebuild(restored, { record: false, fit: true, save: false }))
  )
    return;
  if (restored) unopened = true;
  // Keep the project that did not open before the next autosave replaces it.
  if (unopened && (await keepUnopened().catch(() => false)))
    notice(
      'Your last project could not be reopened. A copy is kept on this device: Settings → Download the last project.',
    );
  await rebuild(freshProject(), { record: false, fit: true, save: false });
}
// Foundry opens on Home. A link ending in #track, #editor or #planner opens
// that workspace directly (used by bookmarks and the browser tests).
start()
  .then((): Promise<void> | void => {
    const open = location.hash.slice(1);
    if (open === 'planner') return showPlanner();
    if (open !== 'track' && open !== 'editor') return showHome();
  })
  .catch(reportActionError)
  .finally(() => {
    starting = false;
  });
