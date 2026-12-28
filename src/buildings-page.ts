// The Buildings page: a building as a kit of parts, made from a few sizes.
// The parts are listed on the left, the model is in the middle (or every
// part on its plate), and the settings are cards on the right. Every change
// rebuilds the model; Save keeps the building in the Library and Export kit
// downloads its STL files with notes on printing and putting it together.
import { aisleStepsField, awningField, backWallField, coverFields, drawStandExtras, edgeField, fillStandExtras, readStandExtras, standExtraOf, standExtrasCard } from './speedway-stand-fields.ts';
import { EXTRA_FIELDS, EXTRA_TYPES, extraName, idleFields } from './geometry/extras.ts';
import { lowRelief } from './geometry/low-relief.ts';
import type { Extra, ExtraType } from './geometry/extras.ts';
import { PIT_WALLS } from './geometry/pit-details.ts';
import { RAILING_STYLES } from './geometry/railing-panel.ts';
import './buildings.css';
import { helpPill } from './help-pill.ts';
import { BUILDING_PICKS, CHECK, DAMAGE_ART, EYE, EYE_OFF, ROOF_ART, SASH_ART, STATE_ART, TABS, glyph, type Tab } from './building-panel.ts';
import { PICKS, listenFriendlyControls, mountFriendlyControls, syncFriendlyControls } from './friendly-controls.ts';
import { groupOf, partGroups, rowGroups } from './building-parts-list.ts';
import { createPartPictures } from './part-pictures.ts';
import { createBuildingBrowse } from './building-browse.ts';
import type { FoundBuilding } from './building-find.ts';
import { canResize, droppedText, resizeToTable, tableSize, type TableSize } from './building-resize.ts';
import { JOINED_SIDES } from './geometry/party-walls.ts';
import { createBuildingHistory, editWalls } from './building-edit.ts';
import { createBuildingCanvas } from './building-canvas.ts';
import { addSection, removeSection } from './geometry/connected-building.ts';
import { sectionFields, readSectionFields } from './building-sections.ts';
import { COURTYARD, DOME_STYLES, FLOORS, FOOTPRINT_DEFAULTS, FOOTPRINT_UPPER, JETTY, footprintWalls } from './geometry/footprint-building.ts';
import { zipSync, strToU8 } from 'fflate';
import { esc, fmt, icon } from './ui.ts';
import { Viewport } from './viewport.ts';
import { fileSafe, kitNotes, kitStlName } from './building-kit.ts';
import { createVaryPanel, varyCards } from './building-vary-page.ts';
import { A_ROW, createRowBuilder, createRowPanel, rowKit } from './terrace-page.ts';
import { putHouse, rowFrom, whyNoStreet } from './geometry/terrace.ts';
import { checkNotes, checkSentences } from './building-check.ts';
import { savedThinnest, saveThinnest } from './thickness-control.ts';
import type { PartCheck } from './geometry/kit-check.ts';
import { glazingSheets, glazingSvg } from './building-glazing.ts';
import { listenPictures, pictureField } from './building-picture-field.ts';
import { footprintSheets, kit3mf, stlMesh } from './kit-extras.ts';
import { plateColoursCard, plateCount, savePlateColours, savedPlateColours } from './plate-colours.ts';
import { footprint as tableFootprint, shapeOf } from './planner-buildings.ts';
import { canDetail, detailed, simple } from './building-detail.ts';
import { addShellBreak, damageOf, readShellBreaks, withDamage } from './break-fields.ts';
import type { ShellBreak } from './geometry/shell-breaks.ts';
import { ROOF_CORNERS, ROOF_DAMAGE_DEFAULTS, ROOF_DAMAGE_LIMITS } from './geometry/roof-damage.ts';
import { OPENING_STATES, PATTERN_LIMITS, STATE_FILLS } from './geometry/opening-state.ts';
import { HEADS, SASHES } from './geometry/opening-shapes.ts';
import { BLANK_SHAPE, BUILDING_PRESETS, DRAW_A_SHAPE, PRESET_GROUPS, presetColours } from './building-presets.ts';
import { GRANDSTAND_LIMITS, standDepth, standExtent } from './geometry/grandstand.ts';
import { LATTICES } from './geometry/lattice.ts';
import { STEEL_DEFAULTS, STEEL_LIMITS, STEEL_SPANS, STEEL_TOPS } from './geometry/steel-frame.ts';
import { BOARD_SHAPES, GANTRY_LIMITS, GANTRY_TYPES, LEG_MOST, footOf, gantrySize, legOf } from './geometry/gantry.ts';
import { PIT_MODULE_LIMITS, pitLevels } from './geometry/pit-module.ts';
import { MARSHAL_POST_LIMITS, marshalLevels } from './geometry/marshal-post.ts';
import { FLAG_POST_LIMITS, flagDepth } from './geometry/flag-post.ts';
import { BILLBOARD_LIMITS, billboardPieces, billboardPosts } from './geometry/billboard.ts';
import { SWITCHBACK_LIMITS, switchbackPlan } from './geometry/switchback.ts';
import { BENCH_LIMITS } from './geometry/bench.ts';
import { RALLY_KINDS, isRallyKind } from './geometry/rally-kinds.ts';
import { PROPS, propOf } from './geometry/props.ts';
import { PROPS_KIT } from './geometry/props-kit.ts';
import { PEG_DEFAULTS, PEG_LIMITS, PEG_NUMBERS, pegWords } from './geometry/prop-pegs.ts';
import { LEAST, THICKNESS_RANGE, THICKNESS_ROLES, thicknessDefaults, thicknessRoles, withBuilding } from './geometry/thickness.ts';
import { BASE_SCALE, SCALES, scaleBuilding } from './geometry/model-scale.ts';
import type { ModelScale } from './geometry/model-scale.ts';
import type { Thickness } from './geometry/thickness.ts';
import { FIT_LIMITS, fitClearances } from './geometry/fit-test.ts';
import { TYRE_BRIDGE_LIMITS, tyreOpening } from './geometry/tyre-bridge.ts';
import { PERGOLA, PICNIC_LIMITS } from './geometry/picnic.ts';
import { CANOPY_DEFAULTS, CANOPY_LIMITS } from './geometry/canopy.ts';
import { PORTAL_STYLES, STAGE_LIMITS } from './geometry/stage.ts';
import { PLATFORM_LIMITS, platformFacets, platformStair } from './geometry/viewing-platform.ts';
import { CURVE_LIMITS } from './geometry/facets.ts';
import { TOWER_TEXTURES, WALKWAY_LIMITS } from './geometry/walkway.ts';
import { BAYS as BAY_KIT, BAY_TYPES, PIT_BAYS_LIMITS } from './geometry/pit-bays.ts';
import {
  BUILDING_LIMITS,
  AWNING,
  HATCH,
  KIT,
  SIGNS,
  STAND,
  OPEN,
  LEAN,
  RELIEF,
  FRAME_WALL,
  ACCESS,
  MAX_ROOMS,
  MAX_UPPER,
  PANES,
  MIN_ROOM,
  OPENING_DEFAULTS,
  UPPER_DEFAULTS,
  ROOFS,
  FITTINGS,
  CORNICES,
  DETAIL,
  WALLS,
  WALL_NAMES,
  buildingCuts,
  buildingLayout,
  floorRooms,
  keepFloors,
  garageDoors,
  fitsPlate,
  validateBuilding,
  wallLength, standSizeFor
} from './geometry/building.ts';
import { PATCHES, PATCH_PLACES, patchPlace } from './geometry/wall-patches.ts';
import { AWNING_SHAPES } from './geometry/building.ts';
import { BOX_FLOWERS, DRESSING_DEFAULTS, SHUTTER_STYLES } from './geometry/window-dressing.ts';
import { PAINTS, paintMenu } from './geometry/wall-paints.ts';
import { DRESSINGS, addAdvert, addBrickBand, addClimber, dressWindows, wallsFrom } from './building-dress.ts';
import { backdropCard, fillBackdrop, readBackdrop, showBackdrop } from './building-backdrop-form.ts';
import { fillSite, readSite, showSite, siteCard, startSite } from './building-site-form.ts';
import { fillLift, liftCard, readLift, showLift } from './building-lift-form.ts';
import { roomTries } from './building-room-tries.ts';
import { HANDLES, MOST_STEPS } from './geometry/trim-doors.ts';
import { GROUP } from './geometry/trim-windows.ts';
import { fillRoofTrim, readRoofTrim, roofTrimFields, showRoofTrim } from './trim-roof-fields.ts';
import { trimsLeft } from './geometry/trim-strips.ts';
import { addTrim, readTrims, trimRows, trimSignature, trimsOf, withTrims } from './trim-fields.ts';
import { REDRAWS, advertRows, brickBandRows, climberRows, readAdverts, readBrickBands, readClimbers } from './wall-dress-fields.ts';
import { BREAK_EDGES, BREAK_KINDS, BREAK_LIMITS, NEW_BREAK, isOldBreak, skinDepth } from './geometry/wall-breaks.ts';
import { FLOOR_TEXTURES, ROOF_TEXTURES, WALL_TEXTURES, isTextured } from './geometry/building-texture.ts';
import { listenTextures, openTextures, syncTextures, textureAttr, textureTiles } from './texture-picker.ts';
import { SHELL_CORNICES } from './geometry/shell-trim.ts';
import { PIT_DOORS } from './geometry/pit-details.ts';
import { LETTERING, textWidth } from './geometry/lettering.ts';
import { finishFields, fillFinish, readFinish, showBands, showWear, wearField } from './building-finish.ts';
import { CUT_KEYS, cutLabel } from './geometry/building-cuts.ts';
import { BY_TEXTURE, COLOUR_SETS, FLOOR_MATERIALS, FRAME_MATERIALS, SURFACES, WALL_MATERIALS, buildingPaint, checkColours, hexText, paintList, partColours, setColours, textHex } from './building-colours.ts';
import type { PaintedPart } from './building-colours.ts';
import { houseCard, houseColours, readHouse, workHouseCard } from './house-colours.ts';
import { buildingSet, setPaintOf } from './building-sets.ts';
import type { RallyField, RallyKind } from './geometry/rally-kinds.ts';
import type { PlateSize } from './geometry/drive-through.ts';
import type { Paint, ViewPart } from './viewport.ts';
import type { TrackLibrary } from './library-store.ts';
import type { AnyBuilding } from './planner-buildings.ts';

// any: the building being edited, of whichever kind: loaded from this browser's storage, the Library or a
// preset, or read off the form; validateBuilding() checks it on every rebuild, and its fields are read by its kind.
type Edited = any;
/** freeDormer() keeps the reason the last place it tried was refused. */
type Why = { why?: string };
/** The settings form: its fields by name, each an input, a select or a checkbox. */
type SettingsForm = HTMLFormElement & { elements: HTMLFormControlsCollection & Record<string, HTMLInputElement> };
/** A part as the geometry worker builds it: its mesh, its name and role, its size on the plate and its volume in mm³. */
type BuiltPart = ViewPart & PaintedPart & { name: string; role: string; print: number[]; volume: number };
/** A file of a kit, as the geometry worker makes it: the part's STL. */
interface KitStl {
  id: string;
  name: string;
  bytes: Uint8Array;
}
/** What the Buildings page needs: its element, the geometry worker, the Library, downloads, notices, the plate and the filament. */
interface BuildingsPageOptions {
  host: HTMLElement;
  // any: a message back from the geometry worker
  call: (method: string, payload?: unknown) => Promise<any>;
  store: () => Promise<TrackLibrary>;
  download: (name: string, data: string | Uint8Array, type: string) => void;
  notice: (text: string) => void;
  plate: () => PlateSize;
  /** Grams per cm³ as printed. */
  density: () => number;
}

const KEY = 'foundry.building';
const RAILING_OPTIONS = RAILING_STYLES.map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
// Whether the model shows its colours or each part by its role, remembered in this browser.
const PAINT = 'foundry.buildings.paint';
// The fields of a wall finish: the walls' texture, a wall of its own, the lower walls (any storey, section or shape).
const WALL_FINISH = /-(wallTexture|lowerTexture)$|-wall-[a-z]/; // not br-wall-0, the wall a breach is in
const paintShown = () => {
  try {
    return localStorage.getItem(PAINT) !== 'parts';
  } catch {
    return true;
  }
};
// The scale new buildings are made for, remembered in this browser: the standard buildings open at it.
const SCALE = 'foundry.buildings.scale';
const chosenScale = (): ModelScale => {
  try {
    const v = Number(localStorage.getItem(SCALE));
    return (SCALES as readonly number[]).includes(v) ? (v as ModelScale) : BASE_SCALE;
  } catch {
    return BASE_SCALE;
  }
};
const keepScale = (v: ModelScale) => {
  try {
    localStorage.setItem(SCALE, String(v));
  } catch {
    // Storage can be off: new buildings open at 1:32 next time.
  }
};
// Which groups of the parts list are shut, remembered in this browser.
const FOLDS = 'foundry.buildings.folds';
const shutFolds = () => {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(FOLDS) ?? '[]'));
  } catch {
    return new Set<string>();
  }
};
const keepFolds = (shut: Set<string>) => {
  try {
    localStorage.setItem(FOLDS, JSON.stringify([...shut]));
  } catch {
    // Storage can be off: the folds are as they are until the page is left.
  }
};
// The four walls of a storey, for the finish of each.
const FOUR = WALLS.map((id) => ({ id, name: WALL_NAMES[id] }));
// The size of a texture, the width and depth of its joints.
const textureSize = (prefix: string, b: { textureScale: number; textureJoint: number; textureDepth: number; textureRelief: number; edgeRound: number; wear?: number }) =>
  `<div class="bd-sub">Texture size</div>${field(prefix + 'textureScale', 'Size', b.textureScale, BUILDING_LIMITS.textureScale, '%')}
  <label class="bd-row field"><span>Joint width</span><span class="bd-input input-wrap"><input type="number" name="${prefix}textureJoint" value="${b.textureJoint}" min="${BUILDING_LIMITS.textureJoint[0]}" max="${BUILDING_LIMITS.textureJoint[1]}" step="0.05"><small>mm</small></span></label>
  <label class="bd-row field"><span>Joint depth</span><span class="bd-input input-wrap"><input type="number" name="${prefix}textureDepth" value="${b.textureDepth}" min="${BUILDING_LIMITS.textureDepth[0]}" max="${BUILDING_LIMITS.textureDepth[1]}" step="0.05"><small>mm</small></span></label>
  <label class="bd-row field" title="Bricks, blocks and stones set back by differing amounts, up to this much"><span>Uneven faces</span><span class="bd-input input-wrap"><input type="number" name="${prefix}textureRelief" value="${b.textureRelief}" min="${BUILDING_LIMITS.textureRelief[0]}" max="${BUILDING_LIMITS.textureRelief[1]}" step="0.05"><small>mm</small></span></label>
  ${wearField(prefix + 'wear', b.wear ?? 0)}
  <label class="bd-row field" title="The outside top edge of the base plate and of a flat roof, rounded by this much"><span>Rounded edges</span><span class="bd-input input-wrap"><input type="number" name="${prefix}edgeRound" value="${b.edgeRound}" min="${BUILDING_LIMITS.edgeRound[0]}" max="${BUILDING_LIMITS.edgeRound[1]}" step="0.05"><small>mm</small></span></label>`;
const field = (name: string, label: string, value: unknown, [min, max]: readonly unknown[], unit = 'mm', extra = '') =>
  `<label class="bd-row field"${extra}><span>${esc(label)}</span><span class="bd-input input-wrap"><input type="number" name="${name}" value="${esc(String(value))}" min="${min}" max="${max}" step="any"><small>${unit}</small></span></label>`;
/** What a field another one waits for is set to; of a switch, 'true' or 'false'. */
const valueOf = (e: HTMLInputElement) => (e.type === 'checkbox' ? String(e.checked) : e.value);
// The card of a rally kind, from the fields it lists.
const rallyCard = (kind: string, r: { title: string; fields: readonly RallyField[]; hint: string }) =>
  `<section class="bd-box" data-bd-card="rally-${kind}" data-bd-rally="${kind}" hidden><h3>${esc(r.title)}</h3>${r.fields.map(([key, label, type, limits]) => {
    const name = 'rk-' + kind + '-' + key;
    if (key === 'wear') return wearField(name, 0);
    if (type === 'number') return field(name, label, 0, limits as readonly number[], key === 'angle' || key === 'lean' ? '°' : ['pipes', 'trestleCount', 'lanes', 'places'].includes(key) || (kind === 'terrace' && ['count', 'number', 'storeysFrom', 'storeysTo'].includes(key)) ? '' : ['along', 'across', 'lowered', 'risen', 'legsWider', 'tentSize'].includes(key) ? '%' : undefined);
    if (type === 'check') return `<label class="bd-check check"><input type="checkbox" name="${name}"><span>${esc(label)}</span></label>`;
    if (type === 'text') return `<label class="bd-row field"><span>${esc(label)}</span><input name="${name}" maxlength="${LETTERING.longest}" placeholder="None"></label>`;
    return `<label class="bd-row field"><span>${esc(label)}</span><select name="${name}"${textureAttr(type)}>${type.map(([id, text]) => `<option value="${id}">${esc(text)}</option>`).join('')}</select></label>`;
  }).join('')}<p class="bd-hint hint">${esc(r.hint)}</p></section>`;
/** The colours of shutters: as the doors, or a paint. */
const SHUTTER_PAINTS = [['doors', 'As the doors'] as const, ...paintMenu(PAINTS)];
const dressSelect = (name: string, label: string, list: readonly (readonly string[])[], value: string, uses: string) =>
  `<label class="bd-row field" data-bd-dress-for="${uses}"><span>${label}</span><select name="${name}">${list.map(([id, text]) => `<option value="${id}"${id === value ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
const SIDES: [keyof typeof BUILDING_LIMITS, string][] = [
  ['overhangFront', 'Front'],
  ['overhangBack', 'Back'],
  ['overhangLeft', 'Left'],
  ['overhangRight', 'Right'],
];

/** A storey of a building: 0 is the ground floor, its settings at the top level. */
export const storeyOf = (b: Edited, k: number): Edited => (k ? b.upper[k - 1] : b);
/** The building with a storey's settings changed. */
export function withStorey(b: Edited, k: number, patch: object): Edited {
  if (!k) return { ...b, ...patch };
  return { ...b, upper: b.upper.map((u: Edited, i: number) => (i === k - 1 ? { ...u, ...patch } : u)) };
}

/** A place on a wall of a storey where a new window or door fits, or null. */
export function freePlace(building: Edited, wall: string, opening: { width: number }, k = 0) {
  const s = storeyOf(building, k);
  const L = wallLength(s, wall);
  for (let at = opening.width / 2; at <= L - opening.width / 2; at += 1) {
    try {
      validateBuilding(withStorey(building, k, { openings: [...s.openings, { ...opening, wall, at }] }));
      return at;
    } catch {
      // Not here: try further along.
    }
  }
  return null;
}

export function createBuildingsPage({ host, call, store, download, notice, plate, density }: BuildingsPageOptions) {
  let building = load(),
    name = building.name ?? 'Garage',
    savedId = building.savedId ?? null,
    lent = false,
    parts: BuiltPart[] = [],
    sizes: Record<string, number[]> = {},
    view = 'model',
    wall = 'front',
    storey = 0,
    // The section of the settings shown; whether Walls is about every wall, or the one chosen.
    tab: Tab = 'size',
    allWalls = true,
    // The window or door whose settings are open.
    openOp: number | null = null,
    // The part chosen, and those chosen with it from the list.
    selected: string | null = null,
    peers: string[] = [],
    // The standard or saved building this one was opened from.
    openedFrom = '',
    viewport: Viewport | null = null,
    // The view's own state: parts hidden, a measurement being made.
    hiddenParts = new Set<string>(),
    measuring = false,
    measured: number[][] = [],
    serial = 0,
    timer: ReturnType<typeof setTimeout> | number = 0,
    apart = 0,
    fitted = false;
  let colours = checkColours(building.colours),
    painted = paintShown();
  delete building.name;
  delete building.savedId;
  delete building.colours;
  building = safe(building);
  // A step back brings the colours along. Each building opened here has a number of its own, so a step
  // back over the opening of another one knows where the first is saved.
  let doc = 0;
  const places = new Map<number, { savedId: typeof savedId; openedFrom: string }>();
  const step = () => ({ building, name, colours, doc });
  const history = createBuildingHistory(step());
  let accepted = structuredClone(building), buildingBusy = false, invalid = false;
  // The last print check: for which building, plate and thinnest wall, and what it found.
  let checked: { key: string; thinnest: number; found: PartCheck[] } | null = null, checking = false;
  // Which fittings the roof card's fields were last drawn for.
  let fitted2 = '';

  // any: the building as this browser saved it, checked by safe(); none saved parses as null.
  function load(): any {
    try {
      return JSON.parse(localStorage.getItem(KEY) as string) ?? {};
    } catch {
      return {};
    }
  }
  function safe(b: Edited): Edited {
    try {
      return validateBuilding(b);
    } catch {
      return validateBuilding({});
    }
  }
  function remember() {
    try {
      localStorage.setItem(KEY, JSON.stringify(inRow ? { ...rowNow(), name: inRow.name, savedId: inRow.savedId } : { ...accepted, name, savedId, colours }));
    } catch {
      // Storage can be off; the building is still on the page.
    }
  }
  // Each element looked for is in the page drawn below.
  const $ = <E extends Element = HTMLElement>(s: string) => host.querySelector<E>(s)!;
  // The folds shut.
  let shut = shutFolds();

  host.innerHTML = `<div class="bd">
<aside class="bd-col" aria-label="The building and its parts">
  <button type="button" class="pack-head bd-current" data-bd-browse><span class="bd-current-pic" data-bd-current></span><span class="pack-head-text"><b data-bd-name></b><small data-bd-size></small></span>${icon('down')}</button>
  <div class="bd-lh"><span>Parts <small data-bd-part-count></small></span><button type="button" data-bd-showall>Show all</button></div>
  <div class="bd-parts pack-pieces"></div>
  <div class="bd-foot"><button type="button" class="bd-chk" data-bd-go-print>${glyph(CHECK)}<span><b data-bd-chk></b><small data-bd-chips></small></span></button>
    <div class="pack-foot"><button type="button" class="pack-add" data-bd-browse>${icon('building')}Browse buildings</button></div></div>
</aside>
<section class="bd-centre">
  <header><label class="pl-title bd-title" title="Rename this building">${icon('pencil')}<input name="buildingName" aria-label="Building name" maxlength="120"></label>
    <span class="bd-pill" data-bd-fit></span>
    <div class="pl-tools"><button type="button" class="pl-icon" data-bd="undo" title="Undo building edit (Ctrl+Z)" aria-label="Undo">${icon('undo')}</button><button type="button" class="pl-icon" data-bd="redo" title="Redo building edit (Ctrl+Shift+Z)" aria-label="Redo">${icon('redo')}</button>
    <button type="button" class="sf-btn" data-bd="save">${icon('library')}Save to Library</button>
    <button type="button" class="sf-btn primary" data-bd="export">${icon('export')}Export kit</button>
    ${helpPill('buildings')}</div>
  </header>
  <div class="row-bar" data-row-bar hidden><button type="button" class="sf-btn" data-row-back>← Back to the row</button><span data-row-of></span><button type="button" class="sf-btn" data-row-alone title="A copy in the Library, apart from the row">Save on its own</button></div>
  <nav class="pl-sections bd-tabs" aria-label="Settings of the building">${TABS.map(([id, label, path]) => `<button type="button" data-bd-go="${id}">${glyph(path)}<span>${label}</span></button>`).join('')}</nav>
  <div class="bd-stage"><div class="bd-model"></div><div class="bd-canvas" hidden></div><div class="bd-plates" hidden></div>
    <div class="bd-views pick pick-words" role="group" aria-label="View"><button type="button" data-bd-view="model">Together</button><button type="button" data-bd-view="apart">Apart</button><button type="button" data-bd-view="plate">On the plate</button><button type="button" data-bd-view="draw">Draw</button></div>
    <div class="bd-viewbar" data-bd-viewbar>
      <div class="bd-seg" role="group" aria-label="Look from">${[['iso', 'Iso'], ['front', 'Front'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['top', 'Top']].map(([v, label]) => `<button type="button" data-bd-look="${v}">${label}</button>`).join('')}</div>
      <label class="bd-apart" title="How far apart the parts are"><span>Spread</span><input type="range" name="apart" min="0" max="100" step="1" value="0" aria-label="Exploded view: how far apart the parts are"></label>
    </div>
    <div class="bd-viewtools" data-bd-viewtools>
      <label class="bd-cutaway" title="Cut away everything above this height, to look inside"><span>Look inside</span><input type="range" name="cutaway" min="0" max="100" step="1" value="100" aria-label="Cut away above: 100 keeps it all"></label>
      <button type="button" data-bd-paint aria-pressed="${painted}" title="Show the building in its colours, or each part in the colour of what it is">Colours</button>
      <button type="button" data-bd-measure aria-pressed="false" title="Click two points on the model to measure between them">Measure</button>
      <button type="button" data-bd-zoom title="Show the whole building">Fit</button>
      <span class="bd-measured" data-bd-measured role="status"></span>
    </div>
    <p class="bd-help" data-bd-help>Click a wall, the roof or a door to change it</p>
    <div class="bd-tip" data-bd-tip hidden></div>
    <div class="bd-message" role="status" hidden></div></div>
  <footer><span data-bd-table></span><span class="bd-grow"></span>
    <label class="bd-scale" title="The scale the building is made for: changing it makes the whole building smaller or larger, its thicknesses too"><span>Scale</span><select name="modelScale" data-bd-scale aria-label="Scale">${SCALES.map((n) => `<option value="${n}">1:${n}</option>`).join('')}</select></label></footer>
</section>
<aside class="bd-panel" aria-label="Settings">
  <div class="bd-who"><div class="bd-who-name"><h2 data-bd-chosen></h2><button type="button" data-bd-only title="Show only this part">Only this</button><button type="button" data-bd-done title="Back to the whole building">Done</button></div><small data-bd-chosen-size></small>
    <div data-bd-walls-row></div>
    <div class="pick pick-words bd-storeys" role="group" aria-label="Storey" data-bd-storeys></div>
    <div class="pick pick-words bd-storeys" role="group" aria-label="Storey" data-bd-fp-storeys></div>
    <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-storey>${icon('plus')}Add a storey</button><button type="button" class="bd-add" data-bd-fp-add-storey>${icon('plus')}Add a storey</button></div></div>
  <form class="bd-form" autocomplete="off"><div class="property-scroll">
  <h3 class="bd-tab-title" data-bd-tab-title></h3>
    <p class="bd-error" role="alert" hidden></p>
    <section class="bd-box" data-bd-card="sections" data-bd-sections hidden></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="footprint" data-bd-footprint hidden><h3>Shape</h3>
      <label class="bd-row field"><span>Shape</span><select name="fpShape"><option value="rectangle">Rectangle</option><option value="L">L-shaped</option><option value="U">U-shaped</option><option value="T">T-shaped</option><option value="octagon">Octagon</option><option value="round">Round</option><option value="custom" disabled>Drawn outline</option></select></label>
      ${([['width','Width',LEAST,1200],['depth','Depth',LEAST,1200],['wing','Wing width',LEAST,500],['sides','Sides',6,32],['height','Wall height',LEAST,180]] as [keyof typeof FOOTPRINT_DEFAULTS, string, number, number][]).map(([key,label,min,max]) => field('fp-' + key,label,FOOTPRINT_DEFAULTS[key],[min,max],key === 'sides' ? '' : 'mm')).join('')}
      <p class="bd-hint hint">Choose Draw to drag the handles of the shape and to add windows or doors to any wall. An octagon has eight equal sides on a square; a round building so many sides round its width and depth. Each corner turns at most 90°, so its mitre prints without supports.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="fpStoreys" data-bd-footprint hidden><h3>Storeys</h3>
      <div data-bd-fp-storey></div>
      <p class="bd-hint hint">A shaped building has up to three storeys above the ground floor, each on a floor of its own. Choose a storey at the top of this menu.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="fpCourts" data-bd-footprint hidden><h3>Courtyards</h3>
      <div data-bd-fp-courts></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-fp-add-court>${icon('plus')}Courtyard</button></div>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="fpBase" data-bd-footprint hidden><h3>Base</h3>
      ${([['baseHeight','Base height',THICKNESS_RANGE[0],20]] as [keyof typeof FOOTPRINT_DEFAULTS, string, number, number][]).map(([key,label,min,max]) => field('fp-' + key,label,FOOTPRINT_DEFAULTS[key],[min,max],key === 'sides' ? '' : 'mm')).join('')}
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="fpFloors" data-bd-footprint hidden><h3>Floors</h3>
      <label class="bd-row field"><span>Whole building</span><select name="fpFloorTexture" data-texture="floor">${FLOOR_TEXTURES.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select></label>
      <div data-bd-fp-floors></div>
      <p class="bd-hint hint">Cut into the top of the base and of each floor between storeys, inside the walls. For a storey with a floor of its own, choose it at the top of this menu.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="size"><h3>On the table</h3>
      ${field('width', 'Width', building.width, BUILDING_LIMITS.width)}
      ${field('depth', 'Depth', building.depth, BUILDING_LIMITS.depth)}
      ${field('height', 'Wall height', building.height, BUILDING_LIMITS.height)}
      <div data-bd-joined><div class="bd-sub">Stands against a neighbour</div><div class="bd-checks">${JOINED_SIDES.map(([k, label]) => `<label class="bd-check check" title="No edge at the base, no roof past the wall and no windows on this side"><input type="checkbox" name="joined-${k}"><span>${label}</span></label>`).join('')}</div></div>
      <p class="bd-hint hint">The ground floor, outside the walls, up to the eaves. A one-car garage of 120 × 180 mm and 75 mm high takes practically any 1:32 slot car.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="storeys"><h3>Storeys</h3>
      <div class="bd-storey"></div>
      <p class="bd-hint hint">Each storey stands on a floor laid on the one below, its walls in a groove of the floor. It can be smaller than the storey below and set back, leaving a terrace. Windows and doors and the wall texture are set for the storey chosen here; the roof sits on the top storey.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="rooms"><h3>Rooms</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Rooms"><button type="button" data-bd-rooms="">One room</button><button type="button" data-bd-rooms="width">Side by side</button><button type="button" data-bd-rooms="depth">Front to back</button></div>
      <div class="bd-rooms"></div>
      <p class="bd-hint hint">Rooms are measured outside to outside, each to the middle of a dividing wall; a garage door goes in front of each when they stand side by side.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="inside"><h3>Inside</h3>
      <div class="bd-partitions"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-partition>${icon('plus')}Partition</button><button type="button" class="bd-add" data-bd-add-stairs>${icon('plus')}Stairs</button></div>
      <p class="bd-hint hint">A partition is a thin wall standing on a storey's floor, along the width or the depth, from one end to the other on the plan of the ground floor, up to just under the floor or the roof above; it can have a doorway in its middle. Stairs climb from a storey's floor to the next, rising to the back (or as they are turned) from the corner of their footprint, through a stairwell cut in the floor above. Each prints flat or on its side, and is glued in where it stands.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="steel"><h3>Steelwork</h3>
      <label class="bd-check check"><input type="checkbox" name="steelInside"><span>Steel frames inside</span></label>
      <div data-bd-steel-inside>
      <label class="bd-row field"><span>From column to column</span><select name="steelTop">${STEEL_TOPS.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label class="bd-row field"><span>They span</span><select name="steelAcross">${STEEL_SPANS.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      ${field('steelTrussDeep', 'Truss, deep at the columns', STEEL_DEFAULTS.trussDeep, STEEL_LIMITS.trussDeep)}
      <label class="bd-check check"><input type="checkbox" name="steelRivets"><span>Joint plates with rivets</span></label>
      </div>
      <span class="bd-label">Columns outside, on the</span>
      <div class="bd-checks">${[['front', 'Front wall'], ['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']].map(([k, label]) => `<label class="bd-check check"><input type="checkbox" name="steel-${k}"><span>${label}</span></label>`).join('')}</div>
      <div data-bd-steel-size>
      ${field('steelSpacing', 'One about every', STEEL_DEFAULTS.spacing, STEEL_LIMITS.spacing)}
      ${field('steelBeam', 'Beams, deep', STEEL_DEFAULTS.beam, STEEL_LIMITS.beam)}
      ${field('steelFlange', 'Beams, wide', STEEL_DEFAULTS.flange, STEEL_LIMITS.flange)}
      </div>
      <p class="bd-hint hint">I-beam frames that stand on the floor, right under the roof or the floor above. Leave the roof or walls out to show them: all four walls for a bare steel building, or some for one still being clad. A column outside is left out where a window, a door or lettering is.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="floors"><h3>Floors</h3>
      <label class="bd-row field"><span>Whole building</span><select name="floorTexture" data-texture="floor">${FLOOR_TEXTURES.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select></label>
      <div data-bd-floors></div>
      <p class="bd-hint hint">Cut into the top of the base and of each floor between storeys, inside the walls. A storey, a balcony and a room can each have a floor of its own: choose the storey at the top of this menu. Rooms are what the dividing walls and the partitions part from each other.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="base"><h3>Base</h3>
      ${field('baseHeight', 'Height', building.baseHeight, BUILDING_LIMITS.baseHeight)}
      <label class="bd-row field" title="The outside top edge of the base plate and of a flat roof, rounded by this much"><span>Rounded edges</span><span class="bd-input input-wrap"><input type="number" name="edgeRound" value="${building.edgeRound ?? 0}" min="${BUILDING_LIMITS.edgeRound[0]}" max="${BUILDING_LIMITS.edgeRound[1]}" step="0.05"><small>mm</small></span></label>
      <p class="bd-hint hint">Make it as high as your track, so the doorstep is level with the road. It stands on the table, hollow underneath, or solid under a floor of uneven stones or tiles.</p>
    </section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="pits" data-bd-pits hidden><h3>Pit building</h3>
      ${field('pBays', 'Bays', 3, PIT_MODULE_LIMITS.bays, '')}
      ${field('pBayWidth', 'Bay width', 110, PIT_MODULE_LIMITS.bayWidth)}
      ${field('pDepth', 'Depth', 150, PIT_MODULE_LIMITS.depth)}
      ${field('pBase', 'Base height', 10, PIT_MODULE_LIMITS.baseHeight)}
      <p class="bd-hint hint" data-bd-pits-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="bays" data-bd-bays hidden><h3>Pit building</h3>
      <div class="bd-bay-list"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-bay-add>${icon('plus')}Bay</button></div>
      ${field('bBayWidth', 'Bay width', 110, PIT_BAYS_LIMITS.bayWidth)}
      ${field('bDepth', 'Depth', 150, PIT_BAYS_LIMITS.depth)}
      ${field('bBase', 'Base height', 10, PIT_BAYS_LIMITS.baseHeight)}
      <p class="bd-hint hint" data-bd-bays-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="walkway" data-bd-walkway hidden><h3>Walkway</h3>
      ${field('wLength', 'Length', 150, WALKWAY_LIMITS.length)}
      ${field('wWidth', 'Width', 32, WALKWAY_LIMITS.width)}
      ${field('wHeight', 'Wall height', 30, WALKWAY_LIMITS.height)}
      ${field('wClearance', 'Deck above the table', 70, WALKWAY_LIMITS.clearance)}
      ${field('wWaist', 'Wall under the windows', 8, WALKWAY_LIMITS.waist)}
      ${field('wPanes', 'Panes along each side', 4, WALKWAY_LIMITS.panes, '')}
      <label class="bd-check check"><input type="checkbox" name="wDetails"><span>Finer details: a sill and roof lines; on the towers sashes, corner stones, a door and a tiled or felt roof</span></label>
      <label class="bd-check check" data-bd-walkway-legs><input type="checkbox" name="wLegs"><span>On legs at its ends</span></label>
      <label class="bd-check check"><input type="checkbox" name="wTowers"><span>A tower at each end</span></label>
      <div data-bd-towers>
      ${field('wTowerWidth', 'Tower width', 60, WALKWAY_LIMITS.towerWidth)}
      ${field('wTowerDepth', 'Tower depth', 60, WALKWAY_LIMITS.towerDepth)}
      ${field('wTowerHeight', 'Tower height', 110, WALKWAY_LIMITS.towerHeight)}
      <label class="bd-row field"><span>Tower roof</span><select name="wTowerRoof"><option value="hip">Pyramid</option><option value="flat">Flat</option></select></label>
      <label class="bd-check check"><input type="checkbox" name="wTowerWindows"><span>Windows up each tower's front and back</span></label>
      <label class="bd-row field"><span>Walls of</span><select name="wTowerTexture">${TOWER_TEXTURES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label class="bd-row field"><span>Control cab on top</span><select name="wTowerCab"><option value="none">None</option><option value="left">On the left tower</option><option value="right">On the right tower</option><option value="both">On both towers</option></select></label>
      </div>
      <p class="bd-hint hint">A covered walkway between two buildings, open at its ends where it meets them. Set its length to the gap between them and the deck as high as the floors it joins: the top of a base on a stand, or a storey's floor. Each side stands in a groove along the deck, a band of windows in panes; the roof's rails hold them apart. Without legs it rests on the buildings, glued to them. With a tower at each end it is a whole piece: each tower a building of its own, a doorway in its wall where the walkway joins it at the height of its deck.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="platform" data-bd-platform hidden><h3>Viewing platform</h3>
      ${field('vWidth', 'Width', 150, PLATFORM_LIMITS.width)}
      ${field('vDepth', 'Depth', 110, PLATFORM_LIMITS.depth)}
      ${field('vHeight', 'Deck height', 65, PLATFORM_LIMITS.height)}
      <label class="bd-check check"><input type="checkbox" name="vPlanks"><span>Planks on the deck</span></label>
      <p class="bd-hint hint" data-bd-platform-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="marshal" data-bd-marshal hidden><h3>Marshal post</h3>
      ${field('mWidth', 'Width', 80, MARSHAL_POST_LIMITS.width)}
      ${field('mDepth', 'Depth', 72, MARSHAL_POST_LIMITS.depth)}
      ${field('mDeck', 'Floor above the table', 40, MARSHAL_POST_LIMITS.deckHeight)}
      <label class="bd-check check" data-bd-raised><input type="checkbox" name="mLadder"><span>A ladder up to the back</span></label>
      <label class="bd-check check" data-bd-raised><input type="checkbox" name="mBraces"><span>Braces between the legs</span></label>
      <label class="bd-check check"><input type="checkbox" name="mPlanks"><span>Planks in the floor, felt lines on a flat roof</span></label>
      <p class="bd-hint hint" data-bd-marshal-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="flag" data-bd-flag hidden><h3>Flag waver's post</h3>
      ${field('fWidth', 'Width', 40, FLAG_POST_LIMITS.width)}
      ${field('fHeight', 'Landing above the table', 30, FLAG_POST_LIMITS.height)}
      ${field('fSteps', 'Steps', 5, FLAG_POST_LIMITS.steps, '')}
      ${field('fTread', 'Tread', 9, FLAG_POST_LIMITS.tread)}
      ${field('fLanding', 'Landing, front to back', 16, FLAG_POST_LIMITS.landing)}
      ${field('fRail', 'Handrail height', 18, FLAG_POST_LIMITS.railHeight)}
      <label class="bd-check check"><input type="checkbox" name="fBoard"><span>A board on the front rail</span></label>
      ${field('fBoardHeight', 'Board height', 9, FLAG_POST_LIMITS.boardHeight)}
      <label class="bd-row field"><span>Board text</span><input name="fText" maxlength="${LETTERING.longest}" placeholder="None, or its number"></label>
      <label class="bd-check check"><input type="checkbox" name="fTextCut"><span>Cut in, not raised</span></label>
      <label class="bd-row field"><span>Built</span><select name="fBuild"><option value="block">Solid steps and cheeks</option><option value="frame">Open, of steel</option></select></label>
      <label class="bd-check check" data-bd-flag-roof><input type="checkbox" name="fRoof"><span>A tin roof over the landing</span></label>
      <p class="bd-hint hint" data-bd-flag-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="picnic" data-bd-picnic hidden><h3>Picnic tables</h3>
      ${field('qCount', 'Tables in the row', 1, PICNIC_LIMITS.count, '')}
      ${field('qLength', 'Length of each', 60, PICNIC_LIMITS.length)}
      ${field('qGap', 'Gap between them', 15, PICNIC_LIMITS.gap)}
      <label class="bd-check check"><input type="checkbox" name="qPergola"><span>A pergola over them</span></label>
      <p class="bd-hint hint">A top and a seat each side, of planks with gaps between them, joined by cleats underneath, on two A-frame ends set in from the ends. The top and the seats print upside down, their planks on the plate; the ends print flat. A pergola stands over the row: a frame of posts under a beam along each side and a roof of slats across them, in bays of at most ${PERGOLA.longest} mm, all printing flat.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="canopy" data-bd-canopy hidden><h3>Canopy</h3>
      ${field('cWidth', 'Width', 160, CANOPY_LIMITS.width)}
      ${field('cDepth', 'Depth', 110, CANOPY_LIMITS.depth)}
      ${field('cHeight', 'Height to the roof', 100, CANOPY_LIMITS.height)}
      ${field('cBays', 'Bays', 1, CANOPY_LIMITS.bays, '')}
      <label class="bd-row field"><span>Roof</span><select name="cRoof"><option value="flat">Flat</option><option value="tent">A tent, two slopes</option><option value="peaks">Tents, a point over each bay</option></select></label>
      ${field('cPitch', 'Tent pitch', 25, CANOPY_LIMITS.pitch, '°')}
      ${field('cPeak', 'Points above the eaves', CANOPY_DEFAULTS.peak, CANOPY_LIMITS.peak)}
      <label class="bd-check check"><input type="checkbox" name="cStripes"><span>A striped roof</span></label>
      ${field('cOverhang', 'Overhang', 8, CANOPY_LIMITS.overhang)}
      <label class="bd-row field"><span>Screens</span><select name="cScreens"><option value="none">None, open all round</option><option value="ends">Across the ends</option><option value="back">Along the back</option><option value="three">The ends and the back</option></select></label>
      <label class="bd-row field"><span>Sign</span><input name="cText" maxlength="${LETTERING.longest}" placeholder="None"></label>
      <label class="bd-check check"><input type="checkbox" name="cValance"><span>A scalloped edge along the front</span></label>
      <label class="bd-check check"><input type="checkbox" name="cBrackets"><span>Curved brackets on the posts</span></label>
      <label class="bd-check check"><input type="checkbox" name="cDetails"><span>Finer details: paving, collars on the posts, roof lines, boards on the screens</span></label>
      <label class="bd-check check"><input type="checkbox" name="cBase"><span>A slab under it</span></label>
      <p class="bd-hint hint">A roof on posts, a post at each end of every bay along the front and the back. The posts stand in sockets in the slab and push a pin up into the roof: a deep flat plate, or a tent of two slopes on a rail along the front and one along the back. Screens close the ends or the back; a sign hangs along the front. Everything prints flat; a long slab, roof or rail is cut at the middle of a bay.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="deck" data-bd-deck hidden><h3>Stage</h3>
      ${field('sgWidth', 'Width', 150, STAGE_LIMITS.width)}
      ${field('sgDepth', 'Depth', 100, STAGE_LIMITS.depth)}
      ${field('sgHeight', 'Deck height', 14, STAGE_LIMITS.height)}
      <label class="bd-row field"><span>Ramps</span><select name="sgRamps"><option value="ends">Up to each end</option><option value="none">None</option></select></label>
      ${field('sgRamp', 'Ramp length', 70, STAGE_LIMITS.rampLength)}
      <label class="bd-check check"><input type="checkbox" name="sgPlanks"><span>Planks on the deck and the ramps</span></label>
      <label class="bd-check check"><input type="checkbox" name="sgEdge"><span>A chequered edge along the deck</span></label>
      <label class="bd-check check"><input type="checkbox" name="sgPodium"><span>The winners’ steps at the back</span></label>
      <label class="bd-check check"><input type="checkbox" name="sgFlags"><span>A chequered flag at each side</span></label>
      <label class="bd-check check"><input type="checkbox" name="sgPortal"><span>A portal over it</span></label>
      <label class="bd-row field"><span>Portal</span><select name="sgPortalStyle">${PORTAL_STYLES.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select></label>
      ${field('sgPortalHeight', 'Portal height', 100, STAGE_LIMITS.portalHeight)}
      <label class="bd-row field"><span>Portal text</span><input name="sgText" maxlength="${LETTERING.longest}" placeholder="None"></label>
      <label class="bd-check check"><input type="checkbox" name="sgBackdrop"><span>A backdrop behind it</span></label>
      ${field('sgBackdropHeight', 'Backdrop height', 60, STAGE_LIMITS.backdropHeight)}
      <label class="bd-row field"><span>Backdrop top</span><select name="sgBackdropTop"><option value="flat">Flat</option><option value="arch">Curved, with a rim</option></select></label>
      <label class="bd-row field"><span>Backdrop text</span><input name="sgBackdropText" maxlength="${LETTERING.longest}" placeholder="None"></label>
      <p class="bd-hint hint">A deck for the cars, a ramp up to each end at most one in three. A portal is two piers and a header lettered along its front; a backdrop is three panels of raised checks behind the deck, the middle one lettered, each standing in a foot. The deck prints upside down, the ramps on their side, the rest flat.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="tyre" data-bd-tyre hidden><h3>Tyre bridge</h3>
      ${field('ySpan', 'Span at the table', 340, TYRE_BRIDGE_LIMITS.span)}
      ${field('yHeight', 'Height', 130, TYRE_BRIDGE_LIMITS.height)}
      ${field('yWidth', 'Width along the track', 53, TYRE_BRIDGE_LIMITS.width)}
      <label class="bd-row field"><span>Text on the tyre</span><input name="yText" maxlength="${LETTERING.longest}" placeholder="None"></label>
      <label class="bd-check check"><input type="checkbox" name="yTread"><span>Tread round the rim</span></label>
      <label class="bd-check check"><input type="checkbox" name="yCanopy"><span>A lattice frame over the top</span></label>
      <p class="bd-hint hint" data-bd-tyre-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="bench" data-bd-bench hidden><h3>Benches</h3>
      <label class="bd-row field"><span>Made of</span><select name="eStyle"><option value="planks">Planks, like wood</option><option value="plain">Plain</option></select></label>
      ${field('eCount', 'Benches in the row', 3, BENCH_LIMITS.count, '')}
      ${field('eLength', 'Length of each', 60, BENCH_LIMITS.length)}
      ${field('eGap', 'Gap between them', 12, BENCH_LIMITS.gap)}
      ${field('eSeat', 'Seat height', 14, BENCH_LIMITS.seatHeight)}
      <label class="bd-check check"><input type="checkbox" name="eBack"><span>A back on each bench</span></label>
      <p class="bd-hint hint">Planked, the seat and the back are planks with gaps between them, joined by cleats behind, on two end frames set in from the ends: their legs joined by a stretcher, the back leg rising to carry the back. The seat prints upside down, its planks on the plate; the back face down; the end frames flat. Plain, the seat and back are one piece between the end frames, lying on the back.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="bend" data-bd-kinds="bench billboard platform" hidden><h3>Shape</h3>
      <label class="bd-row field"><span>Runs</span><select name="cvFacing"><option value="">Straight</option><option value="in">Outside a bend</option><option value="out">Inside a bend</option></select></label>
      ${field('cvRadius', 'Radius at the front', 450, CURVE_LIMITS.radius)}
      ${field('cvAngle', 'Angle', 45, CURVE_LIMITS.angle, '°')}
      <p class="bd-hint hint">Round a bend it stands in straight sections set at an angle to each other, so every part prints as flat as before. In the Track Planner, Fit to this bend takes the radius and the angle from the track.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="fitTest" data-bd-fittest hidden><h3>Fit test</h3>
      <label class="bd-row field"><span>Joint clearance</span><span class="bd-input input-wrap"><input type="number" name="ftPlay" value="0.2" min="${FIT_LIMITS.play[0]}" max="${FIT_LIMITS.play[1]}" step="0.05"><small>mm</small></span></label>
      <p class="bd-hint hint" data-bd-fit-tries></p>
      <p class="bd-hint hint">Print this before a big kit, with the settings you will print the kit with. Push the wall strip into each groove from the back: the one it slides into with a little push, and stays in, gives the clearance to set as Joint clearance on your buildings. Too tight in all three, or too loose: print it again around a larger or a smaller number.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="propsKit" data-bd-props hidden><h3>Props</h3>
      <div class="bd-props-items"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-item>${icon('plus')}Prop</button></div>
      <label class="bd-check check"><input type="checkbox" name="pk-pegs"><span>Pegs, for a ground with holes</span></label>
      <div data-bd-pegs hidden>${PEG_NUMBERS.map((key) => field('pk-' + key, PEG_LIMITS[key][2], PEG_DEFAULTS[key], PEG_LIMITS[key])).join('')}
      <p class="bd-hint hint" data-bd-peg-words></p></div>
      <p class="bd-hint hint">So many of each prop, laid in a row on the table. Every part prints as it lies, without supports: round things stand on their bases, a chest or a counter lies on its back, a table or a workbench comes as a top and two end frames, and a shelf, to glue together; a pit board and a parasol stand in a foot.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="switchback" data-bd-switchback hidden><h3>Switchback stairs</h3>
      ${field('sHeight', 'Height of the top landing', 70, SWITCHBACK_LIMITS.height)}
      ${field('sWidth', 'Flight width', 24, SWITCHBACK_LIMITS.width)}
      ${field('sRail', 'Railing height', 14, SWITCHBACK_LIMITS.railHeight)}
      <label class="bd-row field"><span>Railings</span><select name="sStyle">${RAILING_OPTIONS}</select></label>
      <p class="bd-hint hint" data-bd-switchback-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="billboard" data-bd-billboard hidden><h3>Billboard</h3>
      <label class="bd-row field"><span>Kind</span><select name="kStyle"><option value="board">A billboard on two posts</option><option value="hoarding">A hoarding along the track</option></select></label>
      ${field('kLength', 'Length', 120, BILLBOARD_LIMITS.length)}
      ${field('kHeight', 'Board height', 40, BILLBOARD_LIMITS.height)}
      ${field('kClearance', 'Above the table', 45, BILLBOARD_LIMITS.clearance)}
      <label class="bd-check check"><input type="checkbox" name="kBorder"><span>A raised border round the face</span></label>
      <label class="bd-row field"><span>Text</span><input name="kText" maxlength="${LETTERING.longest}" placeholder="None"></label>
      <label class="bd-check check"><input type="checkbox" name="kTextCut"><span>Cut in, not raised</span></label>
      <p class="bd-hint hint" data-bd-billboard-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="gantry" data-bd-gantry hidden><h3>Over the track</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Type">${GANTRY_TYPES.map(([id, label]) => `<button type="button" data-bd-gantry-type="${id}">${label}</button>`).join('')}</div>
      ${field('tSpan', 'Span', 220, GANTRY_LIMITS.span)}
      ${field('tClearance', 'Clearance', 70, GANTRY_LIMITS.clearance)}
      <label class="bd-row field"><span>Members</span><select name="tMembers"><option value="solid">Solid</option><option value="lattice">Lattice, like steel</option><option value="timber">Timber, like wood</option></select></label>
      <label class="bd-row field" data-bd-gantry-lattice><span>Lattice</span><select name="tLattice">${LATTICES.map(([id, label]) => `<option value="${id}">${id === 'classic' ? 'Heavy crosses' : id === 'cross' ? 'Light crosses' : label}</option>`).join('')}</select></label>
      ${field('tLeg', 'Leg width', '', [10, LEG_MOST], 'mm', ' data-bd-leg')}
      <div data-bd-screw><label class="bd-check check"><input type="checkbox" name="tScrew"><span>A countersunk screw hole in each foot</span></label>
      ${field('tScrewD', 'Screw hole', 3.5, GANTRY_LIMITS.screwDiameter, 'mm', ' data-bd-screw-size')}
      ${field('tScrewHead', 'Screw head', 7, GANTRY_LIMITS.screwHead, 'mm', ' data-bd-screw-size')}</div>
      <p class="bd-hint hint" data-bd-gantry-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="gantryBridge" data-bd-gantry data-bd-bridge hidden><h3>Walkway</h3>
      ${field('tDeck', 'Width', 30, GANTRY_LIMITS.deckWidth)}
      ${field('tWalls', 'Railing height', 22, GANTRY_LIMITS.wallHeight)}
      <label class="bd-row field"><span>Railings</span><select name="tRailing">${RAILING_OPTIONS}</select></label>
      <p class="bd-hint hint">The walkway of planks lies on the landings of the two staircases. Its railings print flat and push into pockets along its edges; each staircase prints on its side. The members choose steel or timber.</p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="stand" data-bd-stand hidden><h3>Grandstand</h3>
      ${field('gLength', 'Length', 240, GRANDSTAND_LIMITS.length)}
      ${field('gRows', 'Rows', 6, GRANDSTAND_LIMITS.rows, '')}
      ${field('gRowDepth', 'Row depth', 18, GRANDSTAND_LIMITS.rowDepth)}
      ${field('gRowRise', 'Row rise', 9, GRANDSTAND_LIMITS.rowRise)}
      ${field('gFront', 'Front row height', 12, GRANDSTAND_LIMITS.frontHeight)}
      ${field('gBack', 'Back wall above the last row', 15, GRANDSTAND_LIMITS.backHeight)}
      ${field('gAisles', 'Aisles', 1, GRANDSTAND_LIMITS.aisles, '')}
      ${aisleStepsField(field)}
      <label class="bd-check check"><input type="checkbox" name="gSeats"><span>A bench on each row</span></label>
      <label class="bd-check check"><input type="checkbox" name="gBackrests"><span>Benches with backs</span></label>
      <label class="bd-check check"><input type="checkbox" name="gParapet"><span>A parapet in front of the first row</span></label>
      <label class="bd-row field"><span>Built of</span><select name="gBuild"><option value="shell">A stepped shell</option><option value="frames">Decks on braced frames</option></select></label>
      <label class="bd-row field"><span>Benches</span><select name="gBenchStyle"><option value="block">Moulded into the rows</option><option value="seats">Single seats with backs</option><option value="wood">Wooden, of planks</option><option value="blocks">Boards on blocks</option></select></label>
      ${backWallField()}
      <p class="bd-hint hint" data-bd-grandstand-size></p></section>
    <section class="bd-box" data-bd-tab="size" data-bd-card="standShape" data-bd-stand hidden><h3>Shape</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Shape"><button type="button" data-bd-stand-shape="straight">Straight</button><button type="button" data-bd-stand-shape="curved">Curved</button></div>
      <div data-bd-curve>
      ${field('gRadius', 'Radius at the front', 450, [100, 3000])}
      ${field('gAngle', 'Angle', 45, [10, 180], '°')}
      <label class="bd-row field"><span>Faces</span><select name="gFacing"><option value="in">Into the curve</option><option value="out">Out of the curve</option></select></label>
      </div>
      <p class="bd-hint hint">Curved, the rows follow an arc round a corner: facing into the curve for the outside of a bend, out of it for the inside. Its length is then along the front, from the radius and the angle.</p></section>
    ${Object.entries(RALLY_KINDS).map(([kind, r]) => rallyCard(kind, r)).join('')}
    <section class="bd-box" data-bd-tab="walls" data-bd-card="material" data-bd-kinds="garage footprint sections"><h3>Material</h3>
      ${textureTiles([['', 'Same as the rest'], ...WALL_TEXTURES], 'wall', 'data-bd-wall-texture')}
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="surface"><h3>Foot of the walls</h3>
      <div data-bd-finish>${finishFields('fw', building, FOUR)}</div>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="fpFinish" data-bd-footprint hidden><h3>Foot of the walls</h3>
      <div data-bd-fp-finish></div>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="detail" data-bd-kinds="garage footprint sections"><h3>Finish</h3>
      <label class="bd-check check" data-bd-detail-for="garage footprint sections"><input type="checkbox" name="quoins"><span>Corner stones</span></label>
      <label class="bd-check check" data-bd-detail-for="garage footprint"><input type="checkbox" name="bands"><span>A band between the storeys</span></label>
      <label class="bd-row field" data-bd-detail-for="footprint"><span>Cornice</span><select name="shellCornice">${SHELL_CORNICES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label class="bd-row field" data-bd-detail-for="garage"><span>Cornices</span><select name="corniceStyle">${CORNICES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <p class="bd-hint hint">Corner stones, bands and mouldings are part of their walls and print flat with them. A cornice shows once a storey has one, under Shape and relief.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="wallShape"><h3>Shape and relief</h3>
      <div class="bd-storey-walls"></div>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="texture"><h3>Joints and wear</h3>
      <div data-bd-texture-size>
      ${field('textureScale', 'Size', building.textureScale, BUILDING_LIMITS.textureScale, '%')}
      <label class="bd-row field"><span>Joint width</span><span class="bd-input input-wrap"><input type="number" name="textureJoint" value="${building.textureJoint}" min="${BUILDING_LIMITS.textureJoint[0]}" max="${BUILDING_LIMITS.textureJoint[1]}" step="0.05"><small>mm</small></span></label>
      <label class="bd-row field"><span>Joint depth</span><span class="bd-input input-wrap"><input type="number" name="textureDepth" value="${building.textureDepth}" min="${BUILDING_LIMITS.textureDepth[0]}" max="${BUILDING_LIMITS.textureDepth[1]}" step="0.05"><small>mm</small></span></label>
      <label class="bd-row field" title="Bricks, blocks and stones set back by differing amounts, up to this much"><span>Uneven faces</span><span class="bd-input input-wrap"><input type="number" name="textureRelief" value="${building.textureRelief ?? 0}" min="${BUILDING_LIMITS.textureRelief[0]}" max="${BUILDING_LIMITS.textureRelief[1]}" step="0.05"><small>mm</small></span></label>
      </div>
      ${wearField('wear', building.wear ?? 0)}
      <p class="bd-hint hint">Joints are cut into the outside of the walls and the top of a sloped roof, which print face up. They keep clear of windows, doors and frames; the rows of bricks run on round the corners. A flat roof stays plain. A pattern too fine to print at the building's scale is drawn larger. Wear chips, cracks and knocks out pieces of the walls, the floors and the roof; a smooth floor or roof stays as it is.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="patches"><h3>Patches</h3>
      <div class="bd-patches"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-patch>${icon('plus')}Patch of another material</button></div>
      <p class="bd-hint hint">Another material on a part of a wall: half of it in boards, a rendered bay between bricks, a piece mended with blocks. Set for the storey chosen at the top. Its place is measured from the left end of the wall as you look at it from outside, and up from the floor. A patch up to the eaves runs on into the gable. The wall stays one flat piece.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="trims" data-bd-kinds="garage footprint sections"><h3>Trim strips</h3>
      <div class="bd-trims"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-trim>${icon('plus')}Trim strip</button></div>
      <p class="bd-hint hint">Strips that stand out of the walls in the colour of the trim, or another: under the windows, along the top, round the floor. A raised panel goes round a row of small windows, or has a clock in it. They run on round the corners and keep clear of doors, windows and what else is on the wall. Set for the storey or the part chosen.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="brickBands"><h3>Brick bands</h3>
      <div class="bd-brick-bands"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-dress="brickBands">${icon('plus')}Brick band</button></div>
      <p class="bd-hint hint">Rows of a brick wall in another colour, standing out, set upright, every other brick out, or a dog-tooth row; once, or again every so many rows. They follow the rows of the bricks and go round the windows. Set for the storey chosen at the top.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="adverts"><h3>Painted adverts</h3>
      <div class="bd-adverts"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-dress="adverts">${icon('plus')}Painted advert</button></div>
      <p class="bd-hint hint">A large sign painted on a wall long ago, in your own words. Its background and its letters are two layers of filament each, to print in colours of their own or to paint. Worn away, the wall shows through. It needs a part of the wall without windows. Set for the storey chosen at the top.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="climbers"><h3>Climbing plants</h3>
      <div class="bd-climbers"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-dress="climbers">${icon('plus')}Climbing plant</button></div>
      <p class="bd-hint hint">Ivy and other plants, from the ground or up from a corner, over as many storeys as they climb. The leaves keep clear of windows, doors, signs and what else is on the wall. They are part of the wall and print with it, in colours of their own.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="broken" data-bd-kinds="garage footprint sections"><h3>Broken walls</h3>
      <div class="bd-breaches"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-breach>${icon('plus')}Broken piece</button></div>
      <p class="bd-hint hint">A hole anywhere in a wall, right through or only its outer layer, along the bricks, blocks or stones of the wall. It keeps clear of windows, doors and lettering.<span data-bd-boxonly> The top of a wall breaks off with the roof left out.</span><span data-bd-shaped> These are the walls of the storey or the section chosen at the top.</span> The rubble is a part of its own, to glue at the foot of the wall.</p>
    </section>
    ${siteCard(field)}
    ${backdropCard(field)}
    <section class="bd-box" data-bd-tab="walls" data-bd-card="fpTexture" data-bd-footprint hidden><h3>Joints and wear</h3>
      ${textureSize('fp-', FOOTPRINT_DEFAULTS)}
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="container"><h3>Shipping container</h3>
      <label class="bd-row field"><span>Details</span><select name="container"><option value="none">None</option><option value="frame">Frame and ribbed roof</option><option value="left">Cargo doors on left</option><option value="right">Cargo doors on right</option></select></label>
      <p class="bd-hint hint">Corner posts and rails for a single-storey, flat-roof container. Cargo doors are closed relief; keep that end free of openings. Start with Container café or Container office.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="pitDetail" data-bd-kinds="pitmodule pitbays"><h3>Walls and windows</h3>
      <label class="bd-row field"><span>Walls</span><select name="dWalls" data-texture="wall">${PIT_WALLS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
      ${wearField('dWear', 0)}
      ${field('dPanes', 'Panes a bay', 2, [1, 8], '')}
      <label class="bd-check check"><input type="checkbox" name="dTransom"><span>A bar across the panes</span></label>
      <label class="bd-check check"><input type="checkbox" name="dLines"><span>Lines along the walls</span></label>
      <label class="bd-check check"><input type="checkbox" name="dFelt"><span>Roofing felt</span></label>
      <label class="bd-check check"><input type="checkbox" name="dEnds"><span>Windows in both ends</span></label>
      <label class="bd-check check"><input type="checkbox" name="dRear"><span>Doors and windows on the back</span></label>
      <label class="bd-check check"><input type="checkbox" name="dUnits"><span>A cooling unit and a rooflight on each roof</span></label>
      <label class="bd-check check" data-bd-detail-for="pitmodule"><input type="checkbox" name="dColumns"><span>Columns with a foot and a cap</span></label>
      ${field('dDeepen', 'Fascia deeper by', 0, PIT_MODULE_LIMITS.deepen, 'mm', ' data-bd-detail-for="pitmodule"')}
      <p class="bd-hint hint">Detailed gives every bay finer glazing, lines and felt that print with it, a roller door with a row of windows, windows in the ends, and doors, windows, cooling units and rooflights to glue on. Simple takes that off again, for a quicker print. Nothing needs supports.</p>
    </section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="pitsUpper" data-bd-pits hidden><h3>Balcony and lounge</h3>
      ${field('pGround', 'Ground floor height', 65, PIT_MODULE_LIMITS.groundHeight)}
      ${field('pBalcony', 'Balcony', 25, PIT_MODULE_LIMITS.balcony)}
      ${field('pLounge', 'Lounge height', 50, PIT_MODULE_LIMITS.loungeHeight)}
      ${field('pLean', 'Glazing lean', 15, PIT_MODULE_LIMITS.lean, '°')}
      ${field('pVisor', 'Visor', 12, PIT_MODULE_LIMITS.visor)}
      <label class="bd-check check"><input type="checkbox" name="pRailing"><span>Railing along the balcony</span></label>
      <label class="bd-check check"><input type="checkbox" name="pRoofRailing"><span>Railing round the roof</span></label>
      <p class="bd-hint hint">The balcony reaches out over the pit lane, its front an angled fascia. Above it the lounge's glazing leans out towards the roof, and the roof's visor reaches out beyond it.</p></section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="baysUpper" data-bd-bays hidden><h3>Boxes and podiums</h3>
      ${field('bGround', 'Ground floor height', 65, PIT_BAYS_LIMITS.groundHeight)}
      ${field('bUpper', 'Upper storey height', 50, PIT_BAYS_LIMITS.upperHeight)}
      ${field('bJut', 'Roof reaches out', 24, PIT_BAYS_LIMITS.jut)}
      ${field('bSetBack', 'Glazing set back', 16, PIT_BAYS_LIMITS.setBack)}
      ${field('bLean', 'Glazing leans out', 12, PIT_BAYS_LIMITS.lean, '°')}
      ${field('bBalcony', 'Balcony reaches out', 24, PIT_BAYS_LIMITS.balcony)}
      <label class="bd-check check"><input type="checkbox" name="bBalconyRailing"><span>A railing along each balcony</span></label>
      <label class="bd-check check"><input type="checkbox" name="bRoofRailing"><span>A truss railing round each roof</span></label>
      <label class="bd-check check"><input type="checkbox" name="bPillars"><span>Pillars between the garages</span></label>
      <p class="bd-hint hint">A corporate box stands over its garage: its glazing leaning out at the top, set back between tapering fins under a roof that reaches out over the lane, a balcony slab in front with a railing of bars. A podium is a box whose balcony reaches out further as a platform with angled sides, the podium on it. Every roof has a solid upstand along its front and a truss railing round the rest. Each bay prints standing on its end; the closed side at its start is the wall between two garages, its pillar and the fin of a frame.</p></section>
    <section class="bd-box" data-bd-tab="walls" data-bd-card="marshalWalls" data-bd-marshal hidden><h3>Wall</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Wall"><button type="button" data-bd-marshal-walls="slats">Slats</button><button type="button" data-bd-marshal-walls="boards">Boards</button><button type="button" data-bd-marshal-walls="plain">Plain</button></div>
      ${field('mWall', 'Wall height', 22, MARSHAL_POST_LIMITS.wallHeight)}
      ${field('mEntrance', 'Opening at the back', 24, MARSHAL_POST_LIMITS.entrance)}
      <label class="bd-check check"><input type="checkbox" name="mHandrail"><span>A handrail round the top</span></label>
      <label class="bd-check check"><input type="checkbox" name="mNumbers"><span>A number disc on the front</span></label>
      ${field('mNumber', 'Number', 3, MARSHAL_POST_LIMITS.number, '')}
      <p class="bd-hint hint">A waist-high wall all round the cabin. Slats have upright gaps that close in a point at the top, so they print; boards have V-grooves that run on round the corners; a plain wall takes a sign. An opening of 0 closes the back.</p></section>
    <section class="bd-box" data-bd-tab="open" data-bd-card="openings"><h3><span data-bd-openings-of>On this wall</span></h3>
      <div class="bd-elev" data-bd-elev></div>
      <p class="bd-hint hint" data-bd-holes-note hidden>Empty holes while the building is under construction: frames, shutters and doors come back when it is finished.</p>
      <div class="bd-openings"></div>
      <div class="bd-adds bd-addg"><button type="button" class="bd-add" data-bd-add="window">${icon('plus')}Window</button><button type="button" class="bd-add" data-bd-add="door">${icon('plus')}Door</button><button type="button" class="bd-add" data-bd-add="hatch">${icon('plus')}Serving hatch</button><button type="button" class="bd-add" data-bd-add-letters>${icon('plus')}Lettering</button></div>
      <div class="bd-letters"></div>
      <p class="bd-hint hint">Place is the middle of the opening, measured from the left end of the wall as you look at it from outside. A serving hatch is a window with a counter under it and a flap propped open over it, each printing flat.</p>
    </section>
    <section class="bd-box" data-bd-tab="open" data-bd-card="openDraw" data-bd-kinds="footprint sections"><h3>In the drawing</h3>
      <button type="button" class="sf-btn bd-wide-btn" data-bd-go-draw>${icon('pencil')}Place them in Draw</button>
      <p class="bd-hint hint">On a building of this shape, windows and doors are placed on a drawing of the wall: choose a wall there, then add, drag or resize.</p>
    </section>
    <section class="bd-box" data-bd-tab="open" data-bd-card="windowStyle" data-bd-kinds="garage footprint"><h3>Every window</h3>
      <div class="pick pick-pictures" style="--across: 3" role="group" aria-label="Style of every window">${SASHES.map(([id, label]) => `<button type="button" data-bd-all-sash="${id}">${SASH_ART[id] ?? ''}<span>${label}</span></button>`).join('')}</div>
      <p class="bd-hint hint">Sets the style of all the windows of this building at once.</p>
      <div data-bd-detail-for="garage"><div class="bd-sub">State of every window</div>
      <div class="pick pick-pictures" style="--across: 4" role="group" aria-label="State of every window">${OPENING_STATES.map(([id, label]) => `<button type="button" data-bd-all-state="${id}">${STATE_ART[id]}<span>${label}</span></button>`).join('')}</div>
      <p class="bd-hint hint">For an empty building. As new clears them all. A window with a counter, a flap or closed shutters stays as it is; a door has its own state, in its settings.</p>
      <div class="bd-sub">Dress the windows</div>
      <div class="bd-dress">
      <label class="bd-row field"><span>Give them</span><select name="dsWhat">${DRESSINGS.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label class="bd-row field"><span>On</span><select name="dsWhere"><option value="all">The whole building</option><option value="storey">This storey</option><option value="wall">This wall of this storey</option></select></label>
      ${dressSelect('dsStyle', 'Shutters', SHUTTER_STYLES, 'louvred', 'open closed')}
      ${dressSelect('dsColour', 'Colour', SHUTTER_PAINTS, 'green', 'open closed')}
      ${dressSelect('dsFlowers', 'Plants', BOX_FLOWERS, 'red', 'box')}
      ${dressSelect('dsBox', 'Colour of the box', paintMenu(PAINTS), 'brown', 'box')}
      <div data-bd-dress-for="sloping round">${field('dsReach', 'Awning reaches out', AWNING.usual, AWNING.reach)}</div>
      <button type="button" class="sf-btn bd-wide-btn" data-bd-dress>${icon('check')}Dress the windows</button>
      </div>
      <p class="bd-hint hint">A window without room for it stays as it is. An awning takes the place of a lintel, and goes on a window without shutters. Each window can be changed again in its own settings.</p></div>
    </section>
    <section class="bd-box" data-bd-tab="open" data-bd-card="garage"><h3>Garage door</h3>
      ${field('doorWidth', 'Width', building.doorWidth, BUILDING_LIMITS.doorWidth)}
      ${field('doorHeight', 'Height', building.doorHeight, BUILDING_LIMITS.doorHeight)}
      <label class="bd-row field"><span>Door</span><select name="door"><option value="roller">Roller door</option><option value="panel">Up-and-over door</option><option value="open">Open, no door</option><option value="none">No garage door</option></select></label>
      <label class="bd-check check"><input type="checkbox" name="numbers"><span>Bay numbers above the doors</span></label>
      ${field('firstNumber', 'First number', 1, [0, 76], '')}
      <p class="bd-hint hint">The opening starts at the top of the base, so a car rolls straight in from the road. An up-and-over door is a panel door in four parts. A bay number is a plaque with its number raised in seven segments, like on a pit wall, glued above its door; the bays count on from the first number.</p></section>
    <section class="bd-box" data-bd-tab="open" data-bd-card="pitsDoors" data-bd-pits hidden><h3>Garage doors</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Door">${PIT_DOORS.map(([id, label]) => `<button type="button" data-bd-pits-door="${id}">${label}</button>`).join('')}</div>
      ${field('pDoorWidth', 'Door width', 82, PIT_MODULE_LIMITS.doorWidth)}
      ${field('pDoorHeight', 'Door height', 52, PIT_MODULE_LIMITS.doorHeight)}
      ${field('pRecess', 'Set back', 8, PIT_MODULE_LIMITS.recess)}
      <label class="bd-check check"><input type="checkbox" name="pNumbers"><span>Bay numbers on the balcony</span></label>
      ${field('pFirst', 'First number', 1, PIT_MODULE_LIMITS.firstNumber, '')}
      <label class="bd-row field"><span>Name board</span><input name="pText" maxlength="${LETTERING.longest}" placeholder="None: untick the bay numbers first"></label>
      <label class="bd-check check"><input type="checkbox" name="pTextCut"><span>Cut in, not raised</span></label>
      <p class="bd-hint hint">Each door stands back in a reveal between two columns, its sides at 45°: wider at the front than at the door, so the bays print standing without supports.</p></section>
    <section class="bd-box" data-bd-tab="open" data-bd-card="baysDoors" data-bd-bays hidden><h3>Garage doors</h3>
      <label class="bd-row field"><span>Door</span><select name="bDoor">${PIT_DOORS.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      ${field('bDoorWidth', 'Door width', 82, PIT_BAYS_LIMITS.doorWidth)}
      ${field('bDoorHeight', 'Door height', 52, PIT_BAYS_LIMITS.doorHeight)}
      ${field('bRecess', 'Set back', 4, PIT_BAYS_LIMITS.recess)}
      <label class="bd-check check"><input type="checkbox" name="bNumbers"><span>Bay numbers over the doors</span></label>
      ${field('bFirst', 'First number', 1, PIT_BAYS_LIMITS.firstNumber, '')}
      <label class="bd-row field"><span>Name board</span><input name="bText" maxlength="${LETTERING.longest}" placeholder="None: untick the bay numbers first"></label>
      <label class="bd-check check"><input type="checkbox" name="bTextCut"><span>Cut in, not raised</span></label>
      </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="roof"><h3>Shape</h3>
      <p class="bd-hint hint" data-bd-roof-note hidden></p>
      <div class="pick pick-pictures bd-roofs" role="group" aria-label="Roof">${ROOFS.map(([id, label]) => `<button type="button" data-bd-roof="${id}">${ROOF_ART[id] ?? ''}<span>${label}</span></button>`).join('')}</div>
      ${field('pitch', 'Pitch', building.pitch, BUILDING_LIMITS.pitch, '°', ' data-bd-for="slope gable hip sawtooth gambrel mansard"')}
      ${field('lowerPitch', 'Lower pitch', building.lowerPitch, BUILDING_LIMITS.lowerPitch, '°', ' data-bd-for="gambrel mansard"')}
      ${field('breakAt', 'Break, in from the walls', building.breakAt, BUILDING_LIMITS.breakAt, 'mm', ' data-bd-for="gambrel mansard"')}
      ${field('teeth', 'Teeth', building.teeth, BUILDING_LIMITS.teeth, '', ' data-bd-for="sawtooth"')}
      ${field('rise', 'Rise over the eaves', building.rise, BUILDING_LIMITS.rise, 'mm', ' data-bd-for="vault"')}
      ${field('arch', 'Arched, higher in the middle', building.arch, BUILDING_LIMITS.arch, 'mm', ' data-bd-for="flat"')}
      <label class="bd-row field" data-bd-for="gable flat vault gambrel"><span>Ridge runs</span><select name="ridge"><option value="depth">Front to back</option><option value="width">Side to side</option></select></label>
      <label class="bd-row field" data-bd-for="slope sawtooth"><span>Rises towards</span><select name="rises">${WALLS.map((w) => `<option value="${w}">The ${w}</option>`).join('')}</select></label>
      <label class="bd-check check" data-bd-for="gable"><input type="checkbox" name="gableStepped"><span>A stepped gable at the front</span></label>
      ${field('gableSteps', 'Steps a side', building.gableSteps ?? 3, [1, 6], '', ' data-bd-for="gable"')}
      <label class="bd-check check" data-bd-for="gable"><input type="checkbox" name="gableStones"><span>Stones on the stepped gable</span></label>
      <p class="bd-hint hint">A gambrel has two panels a side, steep from the eaves to the break and shallower above it; a mansard has them on all four sides. Their panels meet mitred, and lie on the walls without a frame. A dormer stands on a sloped panel, facing down it: a front wall with a window, two cheeks and a two-sided roof, one hollow piece over an opening in the panel; it prints standing on its front. A chimney stands on the roof, its foot following it, and prints upside down; it is placed by its middle, from the left and front walls of the top storey. A rooflight is a hole through a roof panel with a frame round it, square to the panel; glue clear sheet under it. Gutters hang along the eaves, open side up, and a downpipe comes down from each to the base, at the end you choose as you look at the wall. How far the roof reaches past each wall. A sloped or two-sided roof lies on the walls, which follow it. A sawtooth is a row of single slopes, a glazed north light standing between each two; it lies on its end walls and the lights, with no frame under it. A barrel vault prints standing on its end and is cut into lengths that fit the plate; its end walls rise into the arch. Under the roof a frame drops inside the walls and holds them square; small tabs on it push into pockets in the roof's underside, so the roof prints the right way up with its texture on top. With nothing under it, the roof is glued along the tops of the walls.</p>
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="fpRoof" data-bd-footprint hidden><h3>Shape</h3>
      <label class="bd-row field"><span>Roof</span><select name="fpRoofShape"><option value="flat">Flat</option><option value="hip">Hip, a cone on a round plan</option><option value="dome">A dome</option><option value="sawtooth">Sawtooth</option></select></label>
      ${field('fp-pitch', 'Roof pitch', FOOTPRINT_DEFAULTS.pitch, [10, 45], '°')}
      <label class="bd-check check" title="Over wings of different widths the wider wings slope a little less, so every ridge stands as high and every hip runs corner to corner; the roof pitch is the narrowest wing’s"><input type="checkbox" name="fpLevelRidges"><span>Level the ridges</span></label>
      ${field('fp-domeRise', 'Dome rise', FOOTPRINT_DEFAULTS.domeRise, [LEAST, 300])}
      <label class="bd-row field"><span>Dome finish</span><select name="fpDomeStyle">${DOME_STYLES.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select></label>
      <label class="bd-check check"><input type="checkbox" name="fpLantern"><span>A lantern on top</span></label>
      ${field('fp-teeth', 'Teeth', FOOTPRINT_DEFAULTS.teeth, [1, 8], '')}
      ${([['overhang','Roof overhang',0,12]] as [keyof typeof FOOTPRINT_DEFAULTS, string, number, number][]).map(([key,label,min,max]) => field('fp-' + key,label,FOOTPRINT_DEFAULTS[key],[min,max],key === 'sides' ? '' : 'mm')).join('')}
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="roofSurface" data-bd-kinds="garage footprint sections"><h3>Surface</h3>
      <div data-bd-roof-texture-box data-bd-detail-for="garage">
      ${textureTiles(ROOF_TEXTURES, 'roof', 'data-bd-roof-texture')}</div>
      <label class="bd-row field" data-bd-detail-for="footprint sections"><span>Roof texture</span><select name="shellRoofTexture" data-texture="roof">${ROOF_TEXTURES.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select></label>
      <label class="bd-check check" data-bd-for="flat"><input type="checkbox" name="felt"><span>Roofing felt on the flat roof</span></label>
      <label class="bd-check check" data-bd-for="gable hip gambrel mansard"><input type="checkbox" name="ridgeTiles"><span>Ridge and hip tiles</span></label>
      <label class="bd-check check" data-bd-for="flat" data-bd-detail-for="garage"><input type="checkbox" name="roofRailing"><span>A railing round the roof, for a terrace</span></label>
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="roofTop"><h3>On the roof</h3>
      <label class="bd-check check"><input type="checkbox" name="hasChimney"><span>A chimney</span></label>
      <div class="bd-chimney"></div>
      <div class="bd-lights"></div>
      <div class="bd-dormers"></div>
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="fpRoofTop" data-bd-footprint hidden><h3>On the roof</h3>
      <label class="bd-check check"><input type="checkbox" name="fpCrown"><span>A stepped crown on the roof</span></label>
      <label class="bd-row field"><span>Sign on the roof</span><input name="fpRoofText" maxlength="${LETTERING.longest}" placeholder="None"></label>
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="roofEdges"><h3>Edges</h3>
      <label class="bd-check check" data-bd-for="slope gable hip"><input type="checkbox" name="gutters"><span>Gutters along the eaves</span></label>
      <label class="bd-row field" data-bd-pipes><span>Downpipes</span><select name="downpipes"><option value="none">None</option><option value="left">At the left end</option><option value="right">At the right end</option></select></label>
      <details class="more"><summary><span>Overhang</span></summary><div class="details-body">
      <div class="bd-sides">${SIDES.map(([k, label]) => field(k, label, building[k], BUILDING_LIMITS[k])).join('')}</div>
      </div></details>
      <details class="more"><summary><span>Railings and what holds the roof</span></summary><div class="details-body">
      <label class="bd-row field"><span>Railings</span><select name="railingStyle">${RAILING_OPTIONS}</select></label>
      <label class="bd-row field"><span>Under the roof</span><select name="roofLip"><option value="frame">Frame with tabs</option><option value="none">Nothing</option></select></label>
      </div></details>
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="roofTrim" data-bd-kinds="garage footprint sections"><h3>Coloured edge and steps</h3>
      ${roofTrimFields(field)}
    </section>
    ${liftCard(field)}
    <section class="bd-box" data-bd-tab="roof" data-bd-card="roofDamage"><h3>Damage</h3>
      <div data-bd-for="flat slope gable hip gambrel mansard sawtooth">
      <div class="pick pick-pictures" style="--across: 3" role="group" aria-label="Damage to the roof">${([['missing', 'Missing tiles'], ['bare', 'Bare rafters'], ['corner', 'A collapsed corner']] as const).map(([id, label]) => `<button type="button" data-bd-roof-damage="${id}">${DAMAGE_ART[id]}<span>${label}</span></button>`).join('')}</div>
      <div data-bd-rd="missing">${field('rdMissing', 'Tiles gone', 0, ROOF_DAMAGE_LIMITS.missing, '%')}</div>
      <div data-bd-rd="bare">${field('rdBare', 'Rafters bare', 0, ROOF_DAMAGE_LIMITS.bare, '%')}
      <label class="bd-row field"><span>Starting from</span><select name="rdBareFrom">${WALLS.map((w) => `<option value="${w}">The ${w}</option>`).join('')}</select></label></div>
      <div data-bd-rd="corner"><label class="bd-row field"><span>Corner</span><select name="rdCorner">${ROOF_CORNERS.filter(([id]) => id !== 'none').map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      ${field('rdCornerSize', 'Along the edges', ROOF_DAMAGE_DEFAULTS.cornerSize, [1, 700])}</div>
      <div data-bd-rd="any">${field('rdPattern', 'Another pattern', 1, ROOF_DAMAGE_LIMITS.pattern, '')}
      <button type="button" class="sf-btn bd-wide-btn" data-bd-roof-damage="none">Mend the roof</button></div>
      <p class="bd-hint hint">Press more than one to have them together. Where tiles or sheets are gone the boards and battens show; bare rafters let you look in. The tiles stay round a chimney, a dormer and a rooflight.</p>
      </div>
      <p class="bd-hint hint" data-bd-for="vault">A barrel vault prints standing on its end, so it has no damage: choose another roof.</p>
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="openRoof"><h3>Open building</h3>
      <label class="bd-check check"><input type="checkbox" name="leave-roof"><span>Leave the roof off</span></label>
      <p class="bd-hint hint">For a ruin, or to look in from above. Walls are left out under Printing.</p>
    </section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="marshalRoof" data-bd-marshal hidden><h3>Roof</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Roof"><button type="button" data-bd-marshal-roof="tin">Tin</button><button type="button" data-bd-marshal-roof="flat">Flat</button><button type="button" data-bd-marshal-roof="pergola">Pergola</button></div>
      ${field('mRoom', 'Height at the front', 62, MARSHAL_POST_LIMITS.roomHeight)}
      ${field('mFall', 'Lower at the back by', 8, MARSHAL_POST_LIMITS.fall)}
      ${field('mOverhang', 'Overhang at the front', 10, MARSHAL_POST_LIMITS.overhang)}
      <p class="bd-hint hint">The roof stands on a post at each corner, its height measured from the floor, and falls to the back. A pin on top of each post goes up through a hole in the roof, which prints lying on its underside, the corrugations of a tin roof on top.</p></section>
    <section class="bd-box" data-bd-tab="roof" data-bd-card="standRoof" data-bd-stand hidden><h3>Roof</h3>
      <label class="bd-row field"><span>Roof</span><select name="gRoof"><option value="none">None, open to the sky</option><option value="canopy">A canopy on posts</option></select></label>
      ${field('gRoofHeight', 'Canopy above the last row', 50, GRANDSTAND_LIMITS.roofHeight, 'mm', ' data-bd-over-stand')}
      <label class="bd-check check" data-bd-over-stand><input type="checkbox" name="gSeams"><span>Seams down the canopy</span></label>
      ${awningField()}
      ${coverFields(field)}
      ${edgeField()}
      <p class="bd-hint hint">The canopy rests on the back wall and on posts in front of the parapet. It and its posts print flat. Open trusses go from every post back to the back wall, with a lattice girder along the front between the posts.</p></section>
    <section class="bd-box" data-bd-tab="add" data-bd-card="extras" data-bd-kinds="garage"><h3>Shop front and extras</h3>
      <div class="bd-extras"></div>
      <div class="bd-adds">${EXTRA_TYPES.map(([id, label]) => `<button type="button" class="bd-add" data-bd-add-extra="${id}">${icon('plus')}${label}</button>`).join('')}</div>
      <p class="bd-hint hint">What gives a building an outline of its own. Signs, notice boards and a picture of your own go on a wall, a railing or an awning; loudspeakers, floodlights and a sign on a frame on the roof too. A shop front is a board on the front wall that rises over the roof, with a name on it. A porch and a side building stand on the table against a wall. A set-back entrance goes behind an open door in a wall. Roof units stand on a flat roof. Steel stairs go up the outside: a straight flight, a fire escape, a stair tower or a ladder in a cage. A loading dock is a platform in front of the doors: raise the base plate for a high one. Pipes and ducts go up a wall or along it, clear of its windows. Scaffolding stands on the table in front of a wall or round a corner, its frames and decks slotted together; timber props hold a wall up. A factory chimney stands on the table against a wall or away from it. A corner tower stands at a corner, or begins up the wall; a clock tower goes on the roof or against a wall. A roof lantern and a glass roof let light in from above. An upright sign stands out from a wall, its letters one under the other. A passage goes right through the ground floor, from wall to wall; with Track runs through on, the base is open there and the road lies on the table, so make it wider than your track and leave 50 mm above the road at 1:32. Sloping ground sets the building level on a plinth, with steps from every door. To match it, put the building on a ground with a top on the Track Planner: the ground then rises under it by just as much, towards the same side. Places for cars mark a bay on the floor for each car, with shelves over them where there are more levels. A place for a device keeps room free for a power supply or a lap counter; its sizes, and those of a cable exit, are real ones and stay the same at every scale. Each prints without supports.</p></section>
    <section class="bd-box" data-bd-tab="add" data-bd-card="sign"><h3>Name board</h3>
      <label class="bd-row field"><span>Sign</span><select name="sign">${SIGNS.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <div data-bd-sign-size>
      ${field('signWidth', 'Sign width', 80, BUILDING_LIMITS.signWidth)}
      ${field('signHeight', 'Sign height', 14, BUILDING_LIMITS.signHeight)}
      <label class="bd-row field"><span>Sign text</span><input name="signText" maxlength="${LETTERING.longest}" placeholder="None"></label>
      <label class="bd-check check" data-bd-sign-cut><input type="checkbox" name="signCut"><span>Cut in, not raised</span></label>
      </div>
      <p class="bd-hint hint">A board for the name of a stall, in the middle of the front: along the top of the front wall under the eaves, or a billboard standing up on the roof at its front edge.</p>
    </section>
    <section class="bd-box" data-bd-tab="add" data-bd-card="buildingProps" data-bd-kinds="garage footprint"><h3>Props</h3>
      <div class="bd-bprops"></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-add-prop>${icon('plus')}Prop</button></div>
      <p class="bd-hint hint">Props stand on the floor of a storey, or on the table outside: tyres, a tool chest, a workbench, cones, a counter. Each is placed by the corner of its footprint nearest the left front, on the plan of the ground floor, and turns by a quarter. They print with the kit, each part flat without supports, and are glued where they stand; one that runs into a wall, a brace or anything else says so.</p></section>
    <section class="bd-box" data-bd-tab="add" data-bd-card="gantryBeam" data-bd-gantry data-bd-beam hidden><h3>Beam</h3>
      ${field('tLights', 'Start lights', 5, GANTRY_LIMITS.lights, '', ' data-bd-lights')}
      ${field('tReach', 'Reach over the road', 140, GANTRY_LIMITS.reach, 'mm', ' data-bd-reach')}
      <label class="bd-check check"><input type="checkbox" name="tBoard"><span>An advertising board on top</span></label>
      <label class="bd-check check" data-bd-half-extras><input type="checkbox" name="tSign"><span>A box sign on top of the leg instead of a beam</span></label>
      ${field('tBoardHeight', 'Board height', 20, GANTRY_LIMITS.boardHeight)}
      <div data-bd-open-beam><label class="bd-row field"><span>Board shape</span><select name="tShape">${BOARD_SHAPES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      ${field('tFloods', 'Floodlights', 0, GANTRY_LIMITS.floods, '')}</div>
      <div data-bd-board-text><label class="bd-row field"><span>Board text</span><input name="tText" maxlength="${LETTERING.longest}" placeholder="None, or START, FINISH"></label>
      <label class="bd-check check"><input type="checkbox" name="tTextCut"><span>Cut in, not raised</span></label></div>
      <p class="bd-hint hint">The beam drops onto a pin on top of each leg. It prints on its back: the board flat on the plate, the start lights facing up. Legs stand on their foot plates to print. A half gantry can carry a box sign on top of its leg instead, as high as the board height, a panel sunk in each face for a poster; it prints standing.</p></section>
    <section class="bd-box" data-bd-tab="add" data-bd-card="platformRail" data-bd-platform hidden><h3>Railing and board</h3>
      <label class="bd-check check"><input type="checkbox" name="vRailing"><span>A railing round the deck</span></label>
      ${field('vRailingHeight', 'Railing height', 26, PLATFORM_LIMITS.railingHeight, 'mm', ' data-bd-railing-height')}
      <label class="bd-row field"><span>Railing</span><select name="vRailingStyle">${RAILING_OPTIONS}</select></label>
      <label class="bd-check check"><input type="checkbox" name="vBoard"><span>A board for a sign along the front</span></label>
      ${field('vBoardHeight', 'Board height', 18, PLATFORM_LIMITS.boardHeight, 'mm', ' data-bd-board-height')}
      <p class="bd-hint hint">The railings print flat and push into pockets along the edges of the deck, open at the top of the staircase. The board is glued on the front frame under the deck, flush with its edge.</p></section>
    <section class="bd-box" data-bd-tab="stand" data-bd-card="support"><h3>Stands on</h3>
      <label class="bd-row field"><span>Stands on</span><select name="standType">${STAND.types.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <div data-bd-stand-size>
      ${field('standHeight', 'Height', building.standHeight, BUILDING_LIMITS.standHeight)}
      <div data-bd-stand-sized>${field('standSize', 'Size', building.standSize, BUILDING_LIMITS.standSize)}</div>
      <label class="bd-check check" data-bd-legs><input type="checkbox" name="standBraces"><span>Knee braces up into the base</span></label>
      <div data-bd-lattice>
      <label class="bd-row field"><span>Lattice</span><select name="standLattice">${LATTICES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <div data-bd-spread>${field('standSpread', 'Spreads at its foot', building.standSpread, BUILDING_LIMITS.standSpread)}</div>
      </div>
      <label class="bd-row field" data-bd-stand-made><span>Made of</span><select name="standMaterial"><option value="steel">Steel</option><option value="timber">Timber</option></select></label>
      <div data-bd-column>
      <label class="bd-row field"><span>Column</span><select name="standShape"><option value="square">Square</option><option value="round">Round</option></select></label>
      ${field('standTaper', 'Wider at its foot', building.standTaper, BUILDING_LIMITS.standTaper, '%')}
      </div></div>
      <p class="bd-hint hint">Raise the building off the table: on four legs in the corners of its base (with knee braces if you like), on one column in the middle (square or round, wider at its foot), on a braced tower of four frames, or on braced frames all round, just inside the edges of the base. Size is a leg's side, the column's top or the tower's side; the building may reach out past it all round. A lattice in tiers has heavy posts, thin braces and a plate at each joint, and its sides can lean out towards the foot: Spreads is how far, on each side. Each support has pins on top that push up into pockets under the base. Legs and the column print standing up; the frames print flat and stand in their foot.</p></section>
    <section class="bd-box" data-bd-tab="stand" data-bd-card="access"><h3>Way up</h3>
      <label class="bd-row field"><span>Way up</span><select name="access">${ACCESS.kinds.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <div data-bd-access>
      <label class="bd-row field"><span>Against</span><select name="accessWall">${WALLS.map((w) => `<option value="${w}">The ${w} wall</option>`).join('')}</select></label>
      ${field('accessAt', 'From the left end', building.accessAt, [-200, 1500])}
      <label class="bd-row field"><span>Up to</span><select name="accessTo">${ACCESS.levels.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label class="bd-check check" data-bd-open-stairs><input type="checkbox" name="openStairs"><span>Open under the steps</span></label>
      </div>
      <p class="bd-hint hint">A ladder leans on a wall from the table up to the base on a stand, the floor of a storey or a flat roof; a staircase runs along the wall to a landing there, a wall on its outer side, and may start beyond the end of the wall. From the left end is where its foot is, measured along the wall as you look at it from outside. A caged ladder goes straight up inside hoops, a ship’s ladder is a steep open stair with handrails, a zigzag stair turns at a landing half way, and a spiral stair winds round a pole: good where a staircase would be too long. For a zigzag stair, From the left end is where its left side is; for the others, their middle. It stands clear of the base, the relief, a balcony and the roof. A ladder prints flat on its back, a staircase on its outer wall, a spiral standing.</p></section>
    <section class="bd-box" data-bd-tab="stand" data-bd-card="platformStair" data-bd-platform hidden><h3>Staircase</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Staircase"><button type="button" data-bd-platform-stair="left">Left</button><button type="button" data-bd-platform-stair="right">Right</button><button type="button" data-bd-platform-stair="both">Both</button><button type="button" data-bd-platform-stair="none">None</button></div>
      ${field('vStairWidth', 'Width', 30, PLATFORM_LIMITS.stairWidth, 'mm', ' data-bd-stair-width')}
      <p class="bd-hint hint">A staircase runs up an end of the platform, or both ends, to a landing level with the deck at the back, a wall on its outer side. It prints lying on that wall, the steps rising straight up.</p></section>
    <section class="bd-box" data-bd-tab="stand" data-bd-card="standFrame" data-bd-stand hidden><h3>Frame, stairs and railings</h3>
      <div>
      ${field('gRaised', 'Raised on frames', 0, GRANDSTAND_LIMITS.raised)}
      ${field('gUpper', 'Upper tier rows', 0, GRANDSTAND_LIMITS.upperTier, '')}
      <label class="bd-row field"><span>Staircase</span><select name="gStairs"><option value="none">None</option><option value="left">At the left end</option><option value="right">At the right end</option><option value="both">At both ends</option></select></label>
      <label class="bd-check check"><input type="checkbox" name="gRailings"><span>Railings round the sides and the back</span></label>
      </div>
      <p class="bd-hint hint" data-bd-stand-frame-hint></p></section>
    ${standExtrasCard(field)}
    <section class="bd-box" data-bd-tab="colours" data-bd-card="colours" data-bd-colours><h3>Colour set</h3>
      <label class="bd-row field"><span>Colour set</span><select name="col-set">${COLOUR_SETS.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}<option value="house">House colours</option><option value="custom">Your own</option></select></label>
      ${SURFACES.map(([key, label]) => `<label class="bd-row field"><span>${esc(label)}</span><span class="bd-input input-wrap">${BY_TEXTURE.has(key) ? `<small data-bd-col-auto="${key}">${key === 'frames' ? 'by material' : 'by texture'}</small>` : ''}<input type="color" name="col-${key}" class="bd-colour"></span></label>`).join('')}
      <label class="bd-check check"><input type="checkbox" name="col-auto"><span>Walls, roof and floors by their textures</span></label>
      <p class="bd-hint hint">Bricks red with light mortar, planks brown, tiles terracotta, floorboards brown; or pick a colour of your own for each. A floor texture colours the floors inside the walls; the rest of the base keeps its own colour. The kit carries them in its 3MF, for a printer with several filaments, and as a paint list in its notes.</p></section>
    ${houseCard()}
${varyCards()}
    <section class="bd-box" data-bd-tab="print" data-bd-card="check" data-bd-always><h3>Check</h3><p class="bd-fits" data-bd-fits></p><div class="bd-pcheck">
    <p class="bd-later" data-bd-check-status role="status"></p><div class="bd-pcheck-list" data-bd-check-list></div>
    <div class="bd-pcheck-row"><label class="bd-pcheck-thin">Thinnest wall <input type="number" name="checkThinnest" data-bd-thinnest min="0.05" max="20" step="0.05" aria-label="Thinnest wall to print in millimetres"> mm</label>
    <button type="button" class="sf-btn" data-bd-check>Check for printing</button></div></div></section>
    ${plateColoursCard()}
    <section class="bd-box" data-bd-tab="print" data-bd-card="howMuch" data-bd-kinds="garage footprint sections pitmodule pitbays"><h3>How much detail</h3>
      <div class="bd-seg bd-wide pick pick-words" role="group" aria-label="Detail"><button type="button" data-bd-detail="simple">Simple</button><button type="button" data-bd-detail="detailed">Detailed</button></div>
      <p class="bd-hint hint">Simple leaves out the set-back windows, corner stones and bands, for a quicker print. Detailed puts them in wherever there is room. Neither needs supports.</p>
    </section>
    <section class="bd-box" data-bd-tab="print" data-bd-card="thickness" data-bd-thickness><h3>Thickness</h3>
      <div data-bd-thickness-fields></div>
      <p class="bd-hint hint">How thick each part prints, from ${THICKNESS_RANGE[0]} mm. An empty field keeps the kit's own, shown in grey.</p>
    </section>
    <section class="bd-box" data-bd-tab="print" data-bd-card="standPrint" data-bd-stand hidden><h3>Printing</h3>
      ${field('gSection', 'Longest section', 120, GRANDSTAND_LIMITS.sectionLength)}
      <p class="bd-hint hint">The grandstand is a hollow stepped shell, 3 mm thick, in sections that each print standing on their end: the stepped side lies on the plate and the rows rise straight up, so nothing overhangs. Set the longest section to what your printer can print in height. The sections join end to end with two small tabs, in the back wall and in the parapet; a cut is made where each aisle begins, so its half steps print standing on the plate, and none runs through one.</p></section>
    <section class="bd-box" data-bd-tab="print" data-bd-card="fpPrint" data-bd-footprint hidden><h3>Fit and joining</h3>
      ${([['wall','Wall thickness',...THICKNESS_RANGE],['roof','Roof thickness',...THICKNESS_RANGE],['play','Joint clearance',0.1,0.5]] as [keyof typeof FOOTPRINT_DEFAULTS, string, number, number][]).map(([key,label,min,max]) => field('fp-' + key,label,FOOTPRINT_DEFAULTS[key],[min,max],key === 'sides' ? '' : 'mm')).join('')}
    </section>
    <section class="bd-box" data-bd-tab="print" data-bd-card="walls"><h3>Fit and joining</h3>
      <label class="bd-row field"><span>Joint clearance</span><span class="bd-input input-wrap"><input type="number" name="play" value="${building.play}" min="${BUILDING_LIMITS.play[0]}" max="${BUILDING_LIMITS.play[1]}" step="0.05"><small>mm</small></span></label>
      <label class="bd-check check"><input type="checkbox" name="braces"><span>Corner braces</span></label>
      <p class="bd-hint hint">Walls ${KIT.wall} mm thick unless set in Thickness, mitred at the corners so the outside has no seam, standing in a groove of the base, with the joint clearance on each side; make it more if the walls are tight in their grooves on your printer, less if they are loose. A corner brace is a small L glued into each inside corner, on the floor against both walls: it holds the corner square while the glue sets. Under the roof and every floor a frame drops inside the walls and holds their tops.</p>
    </section>
    <section class="bd-box" data-bd-tab="print" data-bd-fitting hidden><h3>Fitting the plate</h3>
      <div class="bd-cuts"></div>
      <p class="bd-hint hint">A part longer than your plate is cut into pieces that join like a puzzle: dovetail tabs, or along the joints of a brick or block wall so the seam is one more joint. Move a cut anywhere in its range: both pieces still fit the plate, with the tab. A cut may run through a window or a door, not along its side.</p></section>
    <section class="bd-box" data-bd-tab="print" data-bd-card="leaveOut"><h3>Leave walls out</h3>
      <div class="bd-checks" data-bd-leave-out>${[['front', 'Front wall'], ['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']].map(([k, label]) => `<label class="bd-check check"><input type="checkbox" name="leave-${k}"><span>${label}</span></label>`).join('')}</div>
      <div class="bd-adds"><button type="button" class="bd-add" data-bd-low-relief title="A shallow front with an open back, to stand against a wall">Make it low relief</button></div>
      <p class="bd-hint hint">An open side, or a shallow front against a backdrop. Walls are broken under Walls.</p>
    </section>
  </div></form>
  <div class="bd-live"><span>Changes show on the building at once.</span><button type="button" class="sf-btn" data-bd-back>${icon('undo')}Undo</button></div>
</aside></div>`;

  const form = $<SettingsForm>('.bd-form');
  form.elements['fp-play'].step = '0.05';
  form.elements['fp-wall'].step = '0.1';
  form.elements['fp-roof'].step = '0.1';

  const isStand = () => building.kind === 'grandstand';
  const isGantry = () => building.kind === 'gantry';
  const isPits = () => building.kind === 'pitmodule';
  const isMarshal = () => building.kind === 'marshalpost';
  const isFlag = () => building.kind === 'flagpost';
  const isBillboard = () => building.kind === 'billboard';
  const isSwitchback = () => building.kind === 'switchback';
  const isBench = () => building.kind === 'bench';
  const isProps = () => building.kind === 'props';
  const isFitTest = () => building.kind === 'fittest';
  const isTyre = () => building.kind === 'tyrebridge';
  const isPicnic = () => building.kind === 'picnic';
  const isCanopy = () => building.kind === 'canopy';
  const isDeck = () => building.kind === 'stage';
  const isPlatform = () => building.kind === 'platform';
  const isWalkway = () => building.kind === 'walkway';
  const isBays = () => building.kind === 'pitbays';
  const isRally = () => isRallyKind(building.kind);
  const isRow = () => building.kind === 'terrace';
  // The house of a row that is open, and the row (any: as saved); its panel and its parts, built house by house.
  let inRow: { row: Edited; i: number; name: string; savedId: typeof savedId; openedFrom: string; was: string } | null = null;
  const rowBuilder = createRowBuilder(call as never);
  const rowPanel = createRowPanel({ card: $('[data-bd-rally="terrace"]'), form, row: () => building, open: (i) => openHouse(i).catch((err) => notice((err as Error).message)), set: async (next) => { await rebuild(next); } });
  const vary = createVaryPanel({
    form,
    now: () => (clearTimeout(timer), validateBuilding(rowFrom(withThicknessOf(readForm()), building))),
    colours: () => colours,
    name: () => name || 'Building',
    error: showError,
    put: (made, sound) => dress(made.building, made.colours, sound),
    inRow: () => !!inRow,
    sound: () => call('buildingParts', { building: accepted, plate: plate(), sound: true }).then(() => true, () => false),
    async street(row, title) {
      const was = { name, savedId, openedFrom, colours };
      asNew();
      name = title;
      const done = await dress(row, null);
      if (done) { tab = 'size'; fitted = false; show(); sync(); }
      else ({ name, savedId, openedFrom, colours } = was);
      return done;
    },
  });
  /** What is open from here on is another building than the one saved before. */
  function asNew() {
    places.set(doc, { savedId, openedFrom });
    doc = Math.max(doc, ...places.keys()) + 1;
    savedId = null;
  }
  /** Another look for the whole building, as one step back; false when it cannot be built, and then all is as it was. */
  async function dress(next: Edited, paint: unknown, sound = false) {
    const was = colours;
    colours = checkColours(paint);
    const done = await rebuild(next, { quiet: true, sound });
    if (!done) { colours = was; return done; }
    storey = Math.min(storey, building.upper?.length ?? 0);
    selected = null;
    peers = [];
    openOp = null;
    fill(building);
    fillColours();
    sync();
    return done;
  }
  let section = 0;
  const isSections = () => building.kind === 'sections';
  const fillSections = () => { section = Math.min(section, building.sections.length - 1); $('[data-bd-sections]').innerHTML = sectionFields(building, section); syncTabs(); };
  const isFootprint = () => building.kind === 'footprint';
  const isGarage = () => building.kind === 'garage';
  const canvas = createBuildingCanvas($('.bd-canvas'), {
    getState: () => ({ building, level: isSections() ? section : isGarage() || isFootprint() ? storey : 0, wall }),
    error: text => showError(text),
    onSection: async value => { clearTimeout(timer); await rebuild(); if (invalid) return; section = value; fillSections(); sync(); },
    onWall: value => { wall = value as string; if (isGarage()) drawOpenings(); },
    commit: async next => { clearTimeout(timer); building = next; fill(next); await rebuild(next); },
  });
  const fpWalls = (b: Edited) => footprintWalls(b).map((w) => ({ id: w.id, name: w.name }));
  // The Detail card's settings as a shaped or a connected building has them.
  // The damage to the roof: which of the three it has is in its values, 0 or no corner for none.
  let corner = 'none';
  function readRoofDamage() {
    const e = form.elements, num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    // With the roof left off its damage waits in the fields, and is there again when the roof is.
    if (e['leave-roof'].checked) return null;
    return { missing: num(e.rdMissing), bare: num(e.rdBare), bareFrom: e.rdBareFrom.value, corner: corner === 'none' ? 'none' : e.rdCorner.value, cornerSize: num(e.rdCornerSize), pattern: num(e.rdPattern) };
  }
  function fillRoofDamage(rd: Edited) {
    const e = form.elements, d = rd ?? { ...ROOF_DAMAGE_DEFAULTS, cornerSize: Math.round((ROOF_DAMAGE_DEFAULTS.cornerSize * 32) / (building.scale ?? 32)) };
    corner = d.corner;
    e.rdMissing.value = d.missing;
    e.rdBare.value = d.bare;
    e.rdBareFrom.value = d.bareFrom;
    if (d.corner !== 'none') e.rdCorner.value = d.corner;
    e.rdCornerSize.value = d.cornerSize;
    e.rdPattern.value = d.pattern;
  }
  const damageOn = (id: string | undefined) => !!building.roofDamage && (id === 'any' || (id === 'corner' ? building.roofDamage.corner !== 'none' : id !== 'none' && building.roofDamage[id!] > 0));
  // One of the three put on, with amounts to start from, or taken off again.
  async function switchRoofDamage(id: string) {
    const base = readForm(), now = base.roofDamage;
    if (id === 'none') await rebuild({ ...base, roofDamage: null });
    else if (id === 'corner' && !damageOn('corner')) {
      // The first corner that has nothing in its way, as large as fits.
      const top = topOf(building), size = Math.min(Math.round((ROOF_DAMAGE_DEFAULTS.cornerSize * 32) / (building.scale ?? 32)), Math.floor(Math.min(top.width, top.depth) * 0.4), ...(base.roof === 'sawtooth' ? [Math.floor(((['front', 'back'].includes(base.rises) ? top.depth : top.width) / base.teeth) * 0.75)] : []));
      const all = [1, 0.6].flatMap((f) => ['front-right', 'front-left', 'back-right', 'back-left'].map((c) => ({ ...base, roofDamage: { ...now, corner: c, cornerSize: Math.max(1, Math.round(size * f)) } })));
      await rebuild(all.find((q) => { try { return !!validateBuilding(q); } catch { return false; } }) ?? all[0]);
    } else await rebuild({ ...base, roofDamage: { ...now, ...(id === 'missing' ? { missing: damageOn(id) ? 0 : 25 } : id === 'bare' ? { bare: damageOn(id) ? 0 : 35 } : { corner: 'none' }) } });
    if (!invalid) fillRoofDamage(building.roofDamage);
    sync();
  }
  // The steelwork: its sizes stay in their fields while it is off, and count again when it is on.
  /** The size of the stand; one that suits it, shown in its field too, when another kind was just chosen. */
  function readStandSize(size: number) {
    const e = form.elements;
    if (e.standType.value === building.standType || !Number.isFinite(size)) return size;
    const fit = standSizeFor({ ...building, standSize: size }, e.standType.value);
    if (fit !== size) e.standSize.value = String(fit);
    return fit;
  }
  const readSteel = () => {
    const e = form.elements, num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const outside = ['front', 'back', 'left', 'right'].filter((k) => e['steel-' + k].checked);
    if (!e.steelInside.checked && !outside.length) return null;
    return { inside: e.steelInside.checked, across: e.steelAcross.value, spacing: num(e.steelSpacing), beam: num(e.steelBeam), flange: num(e.steelFlange), top: e.steelTop.value, trussDeep: num(e.steelTrussDeep), rivets: e.steelRivets.checked, outside };
  };
  const fillSteel = (st: Edited | null) => {
    const e = form.elements, s = { ...STEEL_DEFAULTS, ...st }, f = 32 / (building.scale ?? 32);
    e.steelInside.checked = !!st && s.inside;
    e.steelTop.value = s.top;
    e.steelAcross.value = s.across;
    e.steelRivets.checked = s.rivets;
    // None yet: the usual sizes, at the building's scale.
    for (const [name, key] of [['steelSpacing', 'spacing'], ['steelBeam', 'beam'], ['steelFlange', 'flange'], ['steelTrussDeep', 'trussDeep']] as const) e[name].value = st ? s[key] : Math.round(STEEL_DEFAULTS[key] * f * 10) / 10;
    for (const k of ['front', 'back', 'left', 'right'] as const) e['steel-' + k].checked = !!st && s.outside.includes(k);
  };
  const readShellDetail = () => ({ ...readRoofTrim(form.elements), quoins: form.elements.quoins.checked, ridgeTiles: form.elements.ridgeTiles.checked, felt: form.elements.felt.checked, roofTexture: form.elements.shellRoofTexture.value, ...(isFootprint() && { bands: form.elements.bands.checked, cornice: form.elements.shellCornice.value }) });
  function fillShellDetail(b: Edited) {
    for (const k of ['quoins', 'ridgeTiles', 'felt', 'bands']) form.elements[k].checked = !!b[k];
    fillRoofTrim(form, b);
    form.elements.shellRoofTexture.value = b.roofTexture ?? 'plain';
    form.elements.shellCornice.value = b.cornice ?? 'none';
  }
  function fillFpRoof(b: Edited) {
    const e = form.elements;
    e.fpDomeStyle.value = b.domeStyle ?? 'smooth';
    e.fpLantern.checked = !!b.lantern;
    e.fpCrown.checked = !!b.crown;
    e.fpRoofText.value = b.roofText ?? '';
  }
  function readFootprint() {
    const finish = readFinish(form, 'ff', storeyOf(building, storey), fpWalls(building));
    const next = { ...building, ...readShellDetail(), shape: form.elements.fpShape.value, roofShape: form.elements.fpRoofShape.value, domeStyle: form.elements.fpDomeStyle.value, lantern: form.elements.fpLantern.checked, crown: form.elements.fpCrown.checked, roofText: form.elements.fpRoofText.value, levelRidges: form.elements.fpLevelRidges.checked, floorTexture: form.elements.fpFloorTexture.value, ...(storey ? {} : finish), props: readBuildingProps(), courtyards: readCourtyards() };
    for (const key of Object.keys(FOOTPRINT_DEFAULTS)) if (form.elements['fp-' + key]) {
      const value = form.elements['fp-' + key].value;
      next[key] = value === '' ? NaN : Number(value);
    }
    // The storey chosen above the ground floor: its height and its finish.
    if (storey) {
      const el = form.elements['fp-st-height'],
        jet = form.elements['fp-st-jetty'];
      next.upper = building.upper.map((u: Edited, i: number) => (i === storey - 1 ? { ...u, ...finish, height: el && el.value !== '' ? Number(el.value) : NaN, ...(jet && { jetty: jet.value === '' ? NaN : Number(jet.value) }), ...(form.elements['fp-st-floor'] && { floorTexture: form.elements['fp-st-floor'].value }) } : u));
    }
    return next;
  }
  // A shaped building's courtyards as the form has them.
  function readCourtyards() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return (building.courtyards ?? []).map((c: Edited, k: number) => {
      const shape = e['fc-shape-' + k]?.value ?? c.shape;
      // A drawn courtyard is changed in Draw; chosen as another shape, it takes that shape over its size.
      if (!e['fc-x-' + k] || (shape === 'custom' && c.shape === 'custom')) return c;
      return { shape, x: num(e['fc-x-' + k]), y: num(e['fc-y-' + k]), width: num(e['fc-w-' + k]), depth: num(e['fc-d-' + k]), ...(shape === 'round' && { sides: e['fc-sides-' + k] ? num(e['fc-sides-' + k]) : c.sides ?? 16 }) };
    });
  }
  // Its courtyards: a row for each, where it is and how big.
  // What the courtyard rows are drawn for: a new shape or count draws them afresh.
  let courtRows = '';
  const courtSignature = (b: Edited) => JSON.stringify((b.courtyards ?? []).map((c: Edited) => c.shape));
  function drawFpCourts() {
    const box = $('[data-bd-fp-courts]');
    if (!box) return;
    const list = building.courtyards ?? [];
    courtRows = courtSignature(building);
    box.innerHTML = list
      .map((c: Edited, k: number) => {
        const drawn = c.shape === 'custom';
        const shapes = [['rectangle', 'Rectangle'], ['octagon', 'Octagon'], ['round', 'Round'], ['custom', 'Drawn in Draw']].map(([v, label]) => `<option value="${v}"${v === (c.shape ?? 'rectangle') ? ' selected' : ''}${v === 'custom' && !drawn ? ' disabled' : ''}>${label}</option>`).join('');
        const sizes = field('fc-x-' + k, 'From the left', Math.round(c.x * 10) / 10, [0, 1200]) + field('fc-y-' + k, 'From the front', Math.round(c.y * 10) / 10, [0, 1200]) + field('fc-w-' + k, 'Width', Math.round(c.width * 10) / 10, [COURTYARD.least, 1200]) + field('fc-d-' + k, 'Depth', Math.round(c.depth * 10) / 10, [COURTYARD.least, 1200]);
        return `<div class="bd-sub">Courtyard ${k + 1}<button type="button" class="bd-remove" data-bd-fp-remove-court="${k}" title="Remove" aria-label="Remove courtyard ${k + 1}">${icon('close')}</button></div><label class="bd-row field"><span>Shape</span><select name="fc-shape-${k}">${shapes}</select></label>${c.shape === 'round' ? field('fc-sides-' + k, 'Sides', c.sides ?? 16, [6, 32], '') : ''}<div class="bd-sides"${drawn ? ' data-bd-court-drawn' : ''}>${sizes}</div>${drawn ? '<p class="bd-hint hint">Drawn: change its walls and corners in Draw → Footprint, or choose another shape to start again over its size.</p>' : ''}`;
      })
      .join('');
    for (const el of box.querySelectorAll<HTMLInputElement>('[data-bd-court-drawn] input')) el.disabled = true;
    $('[data-bd-fp-add-court]').hidden = list.length >= COURTYARD.most;
  }
  // The roof a building keeps as a courtyard goes in: a hip roof stays, any other but flat becomes flat.
  const courtRoof = (b: Edited) => (b.roofShape === 'hip' ? 'hip' : 'flat');
  // A courtyard where one fits: in the middle of the building, as big as fits up to half of it.
  function freeCourtyard(b: Edited) {
    for (const share of [0.5, 0.4, 0.3, 0.2, 0.12])
      for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7], [0.3, 0.3], [0.7, 0.7], [0.3, 0.7], [0.7, 0.3]]) {
        const width = Math.max(COURTYARD.least, Math.round(b.width * share)),
          depth = Math.max(COURTYARD.least, Math.round(b.depth * share));
        const c = { x: Math.round(b.width * fx - width / 2), y: Math.round(b.depth * fy - depth / 2), width, depth };
        try {
          // Round a courtyard the roof is flat or hip: any other is made flat as the courtyard goes in.
          validateBuilding({ ...b, roofShape: courtRoof(b), courtyards: [...(b.courtyards ?? []), c] });
          return c;
        } catch {
          // Not here: the next place.
        }
      }
    return null;
  }
  // The storeys of a shaped building to choose from, the chosen one's height, its walls' finish.
  function drawFpStoreys() {
    const count = building.upper.length + 1;
    storey = Math.min(storey, count - 1);
    $('[data-bd-fp-storeys]').innerHTML = Array.from({ length: count }, (_, k) => `<button type="button" data-bd-fp-storey="${k}" aria-pressed="${k === storey}">${k ? 'Storey ' + (k + 1) : 'Ground floor'}</button>`).join('');
    $('[data-bd-fp-add-storey]').hidden = building.upper.length >= FLOORS.most;
    const s = storeyOf(building, storey);
    $('[data-bd-fp-storey=""]').innerHTML = storey
      ? `<div class="bd-op-head">${icon('building')}<b>Storey ${storey + 1}</b><span class="bd-grow"></span><button type="button" class="bd-remove" data-bd-fp-remove-storey title="Remove this storey and every storey above it" aria-label="Remove storey ${storey + 1} and every storey above it">${icon('close')}</button></div>${field('fp-st-height', 'Wall height', s.height, [30, 180])}${field('fp-st-jetty', 'Stands out past the walls below', s.jetty ?? 0, [0, JETTY])}`
      : '';
    $('[data-bd-fp-floors]').innerHTML = storey ? `<label class="bd-row field"><span>Storey ${storey + 1}</span><select name="fp-st-floor" data-texture="floor">${[['', 'Same as the rest'], ...FLOOR_TEXTURES].map(([id, label]) => `<option value="${id}"${id === s.floorTexture ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></label>` : '';
    $('[data-bd-fp-finish]').innerHTML = finishFields('ff', s, fpWalls(building), { main: true });
  }
  // A garage's cards, a grandstand's, a gantry's or a pit building's.
  function showKind() {
    const kind = isSections() ? 'sections' : isFootprint() ? 'footprint' : isStand() ? 'stand' : isGantry() ? 'gantry' : isPits() ? 'pits' : isMarshal() ? 'marshal' : isFlag() ? 'flag' : isBillboard() ? 'billboard' : isSwitchback() ? 'switchback' : isBench() ? 'bench' : isProps() ? 'props' : isFitTest() ? 'fittest' : isTyre() ? 'tyre' : isPicnic() ? 'picnic' : isCanopy() ? 'canopy' : isDeck() ? 'deck' : isPlatform() ? 'platform' : isWalkway() ? 'walkway' : isBays() ? 'bays' : isRally() ? 'rally' : 'garage';
    for (const box of form.querySelectorAll<HTMLElement>('section.bd-box')) {
      // Fittings show as the roof has them; colours for every kind.
      if (box.hasAttribute('data-bd-fitting') || box.hasAttribute('data-bd-colours') || box.hasAttribute('data-bd-thickness') || box.hasAttribute('data-bd-always') || box.hasAttribute('data-bd-vary')) continue;
      // A rally kind's card, for that kind only.
      if (box.dataset.bdRally) {
        box.hidden = box.dataset.bdRally !== building.kind;
        continue;
      }
      // A card for more than one kind.
      if (box.dataset.bdKinds) {
        box.hidden = !box.dataset.bdKinds.split(' ').includes(building.kind ?? 'garage');
        continue;
      }
      const own = ['sections', 'footprint', 'stand', 'gantry', 'pits', 'marshal', 'flag', 'billboard', 'switchback', 'bench', 'props', 'fittest', 'tyre', 'picnic', 'canopy', 'deck', 'platform', 'walkway', 'bays'].find((k) => box.hasAttribute('data-bd-' + k)) ?? 'garage';
      box.hidden = own !== kind;
    }
    if (!isGarage()) $('[data-bd-fitting]').hidden = true;
    if (isGantry()) drawGantry();
    if (isPits()) drawPits();
    if (isMarshal()) drawMarshal();
    if (isFlag()) drawFlag();
    if (isBillboard()) drawBillboard();
    if (isSwitchback()) drawSwitchback();
    if (isPlatform()) drawPlatform();
    drawBend();
    syncTabs();
  }
  // The settings of a rally kind's card that its others leave without a use are hidden.
  function drawRally(kind = building.kind) {
    for (const [key, , , , when] of (RALLY_KINDS[kind as keyof typeof RALLY_KINDS] as RallyKind).fields)
      if (when) form.elements['rk-' + kind + '-' + key].closest('label')!.hidden = !when.slice(1).includes(valueOf(form.elements['rk-' + kind + '-' + when[0]]));
  }
  // A rally kind's card: each of its fields as the building has it, and read back.
  function fillRally(b: Edited) {
    const e = form.elements;
    for (const [key, , type] of (RALLY_KINDS[b.kind as keyof typeof RALLY_KINDS] as RallyKind).fields) {
      const el = e['rk-' + b.kind + '-' + key];
      if (type === 'check') el.checked = b[key];
      else el.value = b[key];
    }
    drawRally(b.kind);
  }
  function readRally() {
    const e = form.elements;
    const k: Edited = { kind: building.kind };
    for (const [key, , type] of (RALLY_KINDS[building.kind as keyof typeof RALLY_KINDS] as RallyKind).fields) {
      const el = e['rk-' + building.kind + '-' + key];
      k[key] = type === 'check' ? el.checked : type === 'number' ? (el.value === '' ? NaN : Number(el.value)) : el.value;
    }
    return k;
  }
  const PICNIC_FIELDS = [['qCount', 'count'], ['qLength', 'length'], ['qGap', 'gap']];
  const CANOPY_FIELDS = [['cWidth', 'width'], ['cDepth', 'depth'], ['cHeight', 'height'], ['cBays', 'bays'], ['cPitch', 'pitch'], ['cPeak', 'peak'], ['cOverhang', 'overhang']];
  function fillCanopy(k: Edited) {
    const e = form.elements;
    for (const [n, key] of CANOPY_FIELDS) e[n].value = k[key];
    e.cRoof.value = k.roof;
    e.cScreens.value = k.screens;
    e.cText.value = k.text;
    e.cBase.checked = k.base;
    e.cDetails.checked = k.details;
    e.cStripes.checked = k.stripes;
    e.cValance.checked = k.valance;
    e.cBrackets.checked = k.brackets;
    drawCanopy();
  }
  function drawCanopy() {
    form.elements.cPitch.closest('label')!.hidden = building.roof !== 'tent';
    form.elements.cPeak.closest('label')!.hidden = building.roof !== 'peaks';
    form.elements.cStripes.closest('label')!.hidden = building.roof === 'flat';
  }
  function readCanopy() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const k: Edited = { kind: 'canopy', roof: e.cRoof.value, screens: e.cScreens.value, text: e.cText.value, base: e.cBase.checked, details: e.cDetails.checked, stripes: e.cStripes.checked, valance: e.cValance.checked, brackets: e.cBrackets.checked, props: building.props ?? [] };
    for (const [n, key] of CANOPY_FIELDS) k[key] = num(e[n]);
    return k;
  }
  const DECK_FIELDS = [['sgWidth', 'width'], ['sgDepth', 'depth'], ['sgHeight', 'height'], ['sgRamp', 'rampLength'], ['sgPortalHeight', 'portalHeight'], ['sgBackdropHeight', 'backdropHeight']];
  function fillDeck(k: Edited) {
    const e = form.elements;
    for (const [n, key] of DECK_FIELDS) e[n].value = k[key];
    e.sgRamps.value = k.ramps;
    e.sgPortal.checked = k.portal;
    e.sgPlanks.checked = k.planks;
    e.sgText.value = k.text;
    e.sgBackdrop.checked = k.backdrop;
    e.sgBackdropText.value = k.backdropText;
    e.sgPortalStyle.value = k.portalStyle;
    e.sgBackdropTop.value = k.backdropTop;
    e.sgEdge.checked = k.edge;
    e.sgPodium.checked = k.podium;
    e.sgFlags.checked = k.flags;
    drawDeck();
  }
  function drawDeck() {
    const e = form.elements;
    e.sgRamp.closest('label')!.hidden = building.ramps !== 'ends';
    for (const n of ['sgPortalStyle', 'sgPortalHeight', 'sgText']) e[n].closest('label')!.hidden = !building.portal;
    for (const n of ['sgBackdropHeight', 'sgBackdropTop', 'sgBackdropText']) e[n].closest('label')!.hidden = !building.backdrop;
  }
  function readDeck() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    // Text goes with what carries it: a portal's or a backdrop's taken away goes too.
    const k: Edited = { kind: 'stage', ramps: e.sgRamps.value, planks: e.sgPlanks.checked, portal: e.sgPortal.checked, text: e.sgPortal.checked ? e.sgText.value : '', backdrop: e.sgBackdrop.checked, backdropText: e.sgBackdrop.checked ? e.sgBackdropText.value : '', portalStyle: e.sgPortalStyle.value, backdropTop: e.sgBackdropTop.value, edge: e.sgEdge.checked, podium: e.sgPodium.checked, flags: e.sgFlags.checked };
    for (const [n, key] of DECK_FIELDS) k[key] = num(e[n]);
    return k;
  }
  function fillPicnic(k: Edited) {
    const e = form.elements;
    for (const [n, key] of PICNIC_FIELDS) e[n].value = k[key];
    e.qPergola.checked = k.pergola;
  }
  function readPicnic() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const k: Edited = { kind: 'picnic', pergola: e.qPergola.checked };
    for (const [n, key] of PICNIC_FIELDS) k[key] = num(e[n]);
    return k;
  }
  const TYRE_FIELDS = [['ySpan', 'span'], ['yHeight', 'height'], ['yWidth', 'width']];
  function fillTyre(k: Edited) {
    const e = form.elements;
    for (const [n, key] of TYRE_FIELDS) e[n].value = k[key];
    e.yText.value = k.text;
    e.yTread.checked = k.tread;
    e.yCanopy.checked = k.canopy;
    drawTyre();
  }
  // Its sizes as the building has its thicknesses.
  function drawTyre() {
    withBuilding(building, drawTyreAs);
  }
  function drawTyreAs() {
    const o = tyreOpening(building);
    $('[data-bd-tyre-size]').textContent =
      'Under it ' + fmt(Math.round(o.width)) + ' mm clear at the table and ' + fmt(Math.round(o.height)) + ' mm high in the middle. Stairs climb the arch from both feet to a flat top, set down inside the tyre. The sidewalls and the stairs come in halves that join at the middle; the sidewalls print flat, the stairs on their side. Turn it so the track runs under the arch.';
  }
  function readTyre() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const k: Edited = { kind: 'tyrebridge', text: e.yText.value, tread: e.yTread.checked, canopy: e.yCanopy.checked };
    for (const [n, key] of TYRE_FIELDS) k[key] = num(e[n]);
    return k;
  }
  const BENCH_FIELDS = [['eCount', 'count'], ['eLength', 'length'], ['eGap', 'gap'], ['eSeat', 'seatHeight']];
  function fillBench(k: Edited) {
    const e = form.elements;
    for (const [n, key] of BENCH_FIELDS) e[n].value = k[key];
    e.eBack.checked = k.backrest;
    e.eStyle.value = k.style;
    fillBend(k);
  }
  // The props kit: a row for each kind of prop, how many.
  // The props to choose from, in their groups.
  const propOptions = (chosen: string) =>
    [...new Set(PROPS.map((p) => p.group))]
      .map((g) => `<optgroup label="${g}">${PROPS.filter((p) => p.group === g).map((p) => `<option value="${p.id}"${p.id === chosen ? ' selected' : ''}>${p.name}</option>`).join('')}</optgroup>`)
      .join('');
  function fillProps(k: Edited) {
    $('.bd-props-items').innerHTML = k.items
      .map((it: Edited, i: number) => `<div class="bd-room"><label class="bd-row field"><span>Prop</span><select name="pk-type-${i}">${propOptions(it.type)}</select></label>${field('pk-count-' + i, 'How many', it.count, [1, PROPS_KIT.most], '')}${k.items.length > 1 ? `<button type="button" class="bd-remove" data-bd-remove-item="${i}" title="Remove" aria-label="Remove prop ${i + 1}">${icon('close')}</button>` : ''}</div>`)
      .join('');
    $('[data-bd-add-item]').hidden = k.items.length >= PROPS_KIT.kinds;
    form.elements['pk-pegs'].checked = k.pegs;
    for (const key of PEG_NUMBERS) form.elements['pk-' + key].value = k[key];
    drawPegs();
  }
  // Which props get pegs, how far apart, and the holes for them.
  function drawPegs() {
    const k = building;
    $('[data-bd-pegs]').hidden = !k.pegs;
    if (!k.pegs) return;
    const w = withBuilding(k, () => pegWords(k.items.map((it: Edited) => it.type), (type) => propOf(type)!.name, k));
    $('[data-bd-peg-words]').innerHTML = [
      ...(w.with.length ? [w.hole, ...w.with.map((s) => s + '.')] : ['None of these props can stand on pegs.']),
      ...(w.small.length ? ['Foot too small for a peg: ' + w.small.join(', ') + '.'] : []),
      ...(w.none.length && w.with.length ? ['No pegs: ' + w.none.join(', ') + '.'] : []),
    ].map(esc).join('<br>');
  }
  function readProps() {
    const e = form.elements;
    return { kind: 'props', pegs: e['pk-pegs'].checked, ...Object.fromEntries(PEG_NUMBERS.map((key) => [key, e['pk-' + key].value === '' ? NaN : Number(e['pk-' + key].value)])), items: building.items.map((it: Edited, i: number) => ({ type: e['pk-type-' + i]?.value ?? it.type, count: e['pk-count-' + i] ? (e['pk-count-' + i].value === '' ? NaN : Number(e['pk-count-' + i].value)) : it.count })) };
  }
  // The patches of another material on the walls of the chosen storey: a row for each.
  function drawPatches() {
    const s = storeyOf(building, storey),
      k = 32 / (building.scale ?? 32);
    $('.bd-patches').innerHTML = (s.patches ?? [])
      .map((p: Edited, i: number) => {
        const L = wallLength(s, p.wall);
        return `<div class="bd-sub">Patch ${i + 1}<button type="button" class="bd-remove" data-bd-remove-patch="${i}" title="Remove" aria-label="Remove patch ${i + 1}">${icon('close')}</button></div>` +
          `<label class="bd-row field"><span>On the</span><select name="pa-wall-${i}">${WALLS.map((w) => `<option value="${w}"${w === p.wall ? ' selected' : ''}>${WALL_NAMES[w]} wall</option>`).join('')}</select></label>` +
          `<label class="bd-row field"><span>Material</span><select name="pa-texture-${i}" data-texture="wall">${WALL_TEXTURES.map(([id, label]) => `<option value="${id}"${id === p.texture ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></label>` +
          `<div class="pick pick-words bd-patch-places" role="group" aria-label="Place of patch ${i + 1}">${PATCH_PLACES.map(([id, label]) => `<button type="button" data-bd-patch-place="${i}:${id}">${label}</button>`).join('')}</div>` +
          `<div class="bd-sides">${field('pa-start-' + i, 'From the left end', p.start, [0, L])}${field('pa-end-' + i, 'As far as', p.end, [0, L])}${field('pa-from-' + i, 'Up from the floor', p.from, [0, s.height])}${field('pa-to-' + i, 'Up to', p.to, [0, s.height])}</div>` +
          field('pa-strip-' + i, 'Smooth strip round it', p.strip ?? 0, [0, Math.ceil(PATCHES.strip[1] * k)]);
      })
      .join('');
    markPatches();
  }
  // Rows of brick, painted adverts and climbing plants: a row for each.
  const fieldHelp = { field, icon, esc };
  function drawDress() {
    const s = storeyOf(building, storey), along = (w: string) => wallLength(s, w);
    $('.bd-brick-bands').innerHTML = brickBandRows(fieldHelp, s.brickBands ?? [], s.height);
    $('.bd-adverts').innerHTML = advertRows(fieldHelp, s.adverts ?? [], along, s.height);
    $('.bd-climbers').innerHTML = climberRows(fieldHelp, building.climbers ?? [], (w) => wallLength(building, w), [building, ...building.upper].reduce((h: number, q: Edited) => h + q.height, 0));
  }
  // The kinds of dressing have settings of their own: only those of the one chosen.
  function showDressFields() {
    const what = form.elements.dsWhat.value;
    for (const el of form.querySelectorAll<HTMLElement>('[data-bd-dress-for]')) el.hidden = !el.dataset.bdDressFor!.split(' ').includes(what);
  }
  // Something new on the walls, where it fits: on the wall chosen, or any when all are.
  async function addDress(key: string) {
    const base = readForm(), walls = wallsFrom(wall, allWalls);
    try {
      const next = key === 'brickBands' ? addBrickBand(base, storey) : key === 'adverts' ? addAdvert(validateBuilding(base), storey, walls) : addClimber(validateBuilding(base), walls);
      building = next;
    } catch (err) {
      showError((err as Error).message);
      return;
    }
    drawDress();
    await rebuild(building);
  }
  async function removeDress(key: string, i: number) {
    const next = readForm(), without = (b: Edited) => (key === 'climbers' ? { ...b, climbers: b.climbers.filter((_: Edited, j: number) => j !== i) } : withStorey(b, storey, { [key]: storeyOf(b, storey)[key].filter((_: Edited, j: number) => j !== i) }));
    building = without(building);
    drawDress();
    await rebuild(without(next));
  }
  async function dressAll() {
    const e = form.elements, where = e.dsWhere.value;
    let made;
    try {
      made = dressWindows(readForm(), where === 'all' ? {} : { storey, ...(where === 'wall' && { wall }) }, e.dsWhat.value, { shutterStyle: e.dsStyle.value, shutterColour: e.dsColour.value, flowers: e.dsFlowers.value, boxColour: e.dsBox.value, reach: Number(e.dsReach.value) });
    } catch (err) {
      showError((err as Error).message);
      return;
    }
    if (!made.done) {
      showError(made.left ? 'None of the windows has room for it: ' + made.why : 'There are no windows there.');
      return;
    }
    building = made.building;
    drawOpenings();
    await rebuild(building);
    if (made.left) notice(made.left + (made.left === 1 ? ' window has' : ' windows have') + ' no room for it and stayed as before: ' + made.why);
  }
  // Which of the places offered each patch has.
  function markPatches() {
    const s = storeyOf(building, storey);
    for (const b of form.querySelectorAll<HTMLElement>('[data-bd-patch-place]')) {
      const [i, id] = b.dataset.bdPatchPlace!.split(':'),
        p = s?.patches?.[Number(i)];
      b.setAttribute('aria-pressed', String(!!p && Object.entries(patchPlace(id, wallLength(s, p.wall), s.height)).every(([key, v]) => Math.abs(p[key] - v) < 0.06)));
    }
  }
  function readPatches() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return (storeyOf(building, storey).patches ?? []).map((p: Edited, i: number) => {
      if (!e['pa-wall-' + i]) return p;
      const strip = num(e['pa-strip-' + i]);
      return { wall: e['pa-wall-' + i].value, texture: e['pa-texture-' + i].value, start: num(e['pa-start-' + i]), end: num(e['pa-end-' + i]), from: num(e['pa-from-' + i]), to: num(e['pa-to-' + i]), ...(strip !== 0 && { strip }) };
    });
  }
  // A patch where one fits: on the wall chosen, or the next with room; boards on masonry, bricks on the rest.
  async function addPatch() {
    const base = readForm(), s = storeyOf(base, storey);
    let why = '';
    for (const w of [wall, ...(allWalls ? WALLS.filter((q) => q !== wall) : [])])
      for (const id of ['right', 'left', 'middle', 'upper', 'lower', 'bay']) {
        const texture = ['brick', 'block', 'stone', 'ashlar'].includes(s.wallTextures?.[w] ?? s.wallTexture) ? 'boards' : 'brick';
        const next = withStorey(base, storey, { patches: [...(s.patches ?? []), { wall: w, texture, ...patchPlace(id, wallLength(s, w), s.height) }] });
        try {
          building = validateBuilding(next);
        } catch (err) {
          why = (err as Error).message;
          continue;
        }
        drawPatches();
        await rebuild(building);
        return;
      }
    showError(/lies over/.test(why) ? 'There is no room for another patch on ' + (allWalls ? 'the walls' : 'the ' + wall + ' wall') + ': make one there smaller first.' : why);
  }
  // A shaped or a connected building keeps its broken pieces with their storey or section.
  const isShaped = () => isFootprint() || isSections();
  const breaksNow = (): Edited[] => (isShaped() ? damageOf(building, trimLevel()) : building.damage ?? []);
  let breaksFor = '';
  // The broken pieces: a row for each, its wall, place and size.
  function drawBreaches() {
    const shaped = isShaped();
    const box = $('.bd-breaches');
    if (!box) return;
    breaksFor = building.kind + trimLevel();
    form.querySelector<HTMLElement>('[data-bd-boxonly]')!.hidden = shaped;
    form.querySelector<HTMLElement>('[data-bd-shaped]')!.hidden = !shaped;
    const named = shaped ? editWalls(building, trimLevel()).map((w) => [w.id, w.name]) : ['front', 'back', 'left', 'right'].map((w) => [w, w[0].toUpperCase() + w.slice(1) + ' wall']);
    const walls = (sel: string) => named.map(([w, name]) => `<option value="${w}"${w === sel ? ' selected' : ''}>${name}</option>`).join('');
    box.innerHTML = breaksNow()
      .map((d: Edited, i: number) => {
        const old = isOldBreak(d), kind = d.kind ?? 'top', hole = kind !== 'top', off = (no: boolean) => (no ? ' hidden' : '');
        const pick = (name: string, label: string, options: readonly (readonly [string, string])[], sel: string, hide = '') => `<label class="bd-row field"${hide}><span>${label}</span><select name="${name}-${i}">${options.map(([v, text]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
        const k = 32 / (building.scale ?? 32);
        return `<div class="bd-sub">Broken piece ${i + 1}<button type="button" class="bd-remove" data-bd-remove-breach="${i}" title="Remove" aria-label="Remove broken piece ${i + 1}">${icon('close')}</button></div>` +
          pick('br-kind', 'What is gone', shaped ? BREAK_KINDS.filter(([id]) => id !== 'top') : BREAK_KINDS, kind) +
          `<label class="bd-row field"><span>In the</span><select name="br-wall-${i}">${walls(d.wall)}</select></label>` +
          pick('br-storey', 'On the', [['0', 'Ground floor'], ...(shaped ? [] : building.upper).map((_: Edited, n: number): [string, string] => [String(n + 1), 'Storey ' + (n + 2)])], String(d.storey ?? 0), off(shaped || !hole || !building.upper.length)) +
          `<div class="bd-sides">${field('br-at-' + i, 'Middle along it', d.at, [0, 1500])}${field('br-w-' + i, 'Width', d.width, [1, 1500])}${field('br-d-' + i, hole ? 'Height' : 'Down from the top', d.depth, [1, 400])}${field('br-above-' + i, 'Up from the floor', d.above ?? 10, [0, 400], 'mm', off(!hole))}</div>` +
          pick('br-edge', 'Edge', old ? [['old', 'Ragged, as saved'], ...BREAK_EDGES] : BREAK_EDGES, old ? 'old' : d.edge ?? 'bricks') +
          `<div class="bd-sides">${field('br-skin-' + i, 'Outer layer off round it', d.skin ?? 0, [0, Math.ceil(BREAK_LIMITS.skin[1] * k)], 'mm', off(old))}${field('br-rubble-' + i, 'Rubble reaches out', d.rubble ?? 0, [0, Math.ceil(BREAK_LIMITS.rubble[1] * k)], 'mm', off(old))}${field('br-number-' + i, 'Another pattern', d.number ?? 1, BREAK_LIMITS.number, '', off(old))}</div>`;
      })
      .join('');
    drawnBreaks = breaksDrawn();
  }
  // What the rows of the broken pieces show depends on these.
  let drawnBreaks = '';
  const breaksDrawn = () => JSON.stringify([building.kind, isShaped() && [trimLevel(), editWalls(building, trimLevel()).map((w) => w.name)], building.upper?.length, building.scale, breaksNow().map((d: Edited) => [isOldBreak(d), d.kind])]);
  // A broken piece where one fits: along each wall still there, a third of its length wide and of its height, then smaller. The top of a wall with the roof left out, else a hole.
  function freeBreach(b: Edited) {
    const open = b.leaveOut.includes('roof'), s = open ? b.upper.at(-1) ?? b : b, k = 32 / (b.scale ?? 32), room = 6 * k;
    // What is in each wall, [from, to, foot, head]: its windows and doors, and the garage doors.
    const taken = (wall: string): number[][] => [
      ...s.openings.filter((o: Edited) => o.wall === wall).map((o: Edited) => [o.at - o.width / 2, o.at + o.width / 2, o.sill, o.sill + o.height]),
      ...(s === b && wall === 'front' && b.door !== 'none' ? garageDoors(b).map((d) => [d.x, d.x + d.width, 0, d.height]) : []),
    ];
    for (const share of [0.45, 1 / 3, 1 / 5])
      for (const wall of ['front', 'back', 'left', 'right'].filter((w) => !b.leaveOut.includes(w))) {
        const L = wall === 'front' || wall === 'back' ? s.width ?? b.width : s.depth ?? b.depth;
        for (const f of [0.5, 0.3, 0.7, 0.2, 0.8]) {
          const width = Math.round(Math.min(90 * k, Math.max(10, L * share))), depth = Math.max(10, Math.round(s.height * share * 1.2)), at = Math.round(L * f),
            above = open ? s.height - depth : Math.round(s.height * 0.15);
          if (taken(wall).some(([x0, x1, z0, z1]) => x0 - room < at + width / 2 && x1 + room > at - width / 2 && z0 - room < above + depth && z1 + room > above)) continue;
          const d = { wall, at, width, depth, kind: open ? 'top' : 'hole', ...(!open && { storey: 0, above }), ...NEW_BREAK, skin: skinDepth(b.thickness?.wall ?? KIT.wall, b.textureDepth + (b.textureRelief ?? 0)) ? Math.round(NEW_BREAK.skin * k) : 0 };
          try {
            validateBuilding({ ...b, damage: [...(b.damage ?? []), d] });
            return d;
          } catch {
            // Not here: the next place.
          }
        }
      }
    return null;
  }
  // Inside: the partitions and the stairs as the form has them, and their rows.
  const storeyChoices = (sel: number, upTo?: number) => [[0, 'Ground floor'], ...building.upper.map((_: Edited, i: number) => [i + 1, 'Storey ' + (i + 2)])].slice(0, upTo).map(([v, label]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${label}</option>`).join('');
  function readPartitions() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return (building.partitions ?? []).map((q: Edited, i: number) => {
      if (!e['pt-x0-' + i]) return q;
      const p: { storey: number; x0: number; y0: number; x1: number; y1: number; door?: { at: number; width: number; height: number } | null } = { storey: Number(e['pt-storey-' + i].value), x0: num(e['pt-x0-' + i]), y0: num(e['pt-y0-' + i]), x1: num(e['pt-x1-' + i]), y1: num(e['pt-y1-' + i]) };
      const dw = num(e['pt-dw-' + i]);
      // A doorway in its middle, or none at 0.
      p.door = dw > 0 ? { at: Math.hypot(p.x1 - p.x0, p.y1 - p.y0) / 2, width: dw, height: num(e['pt-dh-' + i]) } : null;
      return p;
    });
  }
  function readStairs() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return (building.stairs ?? []).map((q: Edited, i: number) => (e['st-x-' + i] ? { storey: Number(e['st-storey-' + i].value), x: num(e['st-x-' + i]), y: num(e['st-y-' + i]), rotation: Number(e['st-rot-' + i].value) } : q));
  }
  function drawInside() {
    const box = $('.bd-partitions');
    if (!box) return;
    const parts = (building.partitions ?? []).map((q: Edited, i: number) => `<div class="bd-sub">Partition ${i + 1}<button type="button" class="bd-remove" data-bd-remove-partition="${i}" title="Remove" aria-label="Remove partition ${i + 1}">${icon('close')}</button></div><label class="bd-row field"><span>Stands on</span><select name="pt-storey-${i}">${storeyChoices(q.storey)}</select></label><div class="bd-sides">${field('pt-x0-' + i, 'From, left', q.x0, [0, 1500])}${field('pt-y0-' + i, 'From, front', q.y0, [0, 1500])}${field('pt-x1-' + i, 'To, left', q.x1, [0, 1500])}${field('pt-y1-' + i, 'To, front', q.y1, [0, 1500])}${field('pt-dw-' + i, 'Doorway width', q.door?.width ?? 0, [0, 200])}${field('pt-dh-' + i, 'Doorway height', q.door?.height ?? 45, [15, 200])}</div>`);
    const flights = (building.stairs ?? []).map((q: Edited, i: number) => `<div class="bd-sub">Stairs ${i + 1}<button type="button" class="bd-remove" data-bd-remove-stairs="${i}" title="Remove" aria-label="Remove stairs ${i + 1}">${icon('close')}</button></div><label class="bd-row field"><span>From</span><select name="st-storey-${i}">${storeyChoices(q.storey, building.upper.length)}</select></label><div class="bd-sides">${field('st-x-' + i, 'From the left', q.x, [0, 1500])}${field('st-y-' + i, 'From the front', q.y, [0, 1500])}</div><label class="bd-row field"><span>Turned</span><select name="st-rot-${i}">${[0, 90, 180, 270].map((r) => `<option value="${r}"${r === q.rotation ? ' selected' : ''}>${r}°</option>`).join('')}</select></label>`);
    box.innerHTML = [...parts, ...flights].join('');
    $('[data-bd-add-stairs]').hidden = !building.upper?.length;
  }
  // A partition across the ground floor where one fits: across its middle, along the width, then the depth.
  function freePartition(b: Edited) {
    const t = 3.5;
    for (const [x0, y0, x1, y1] of [[t, b.depth / 2, b.width - t, b.depth / 2], [b.width / 2, t, b.width / 2, b.depth - t], [t, b.depth / 3, b.width - t, b.depth / 3]]) {
      const p = { storey: 0, x0: Math.round(x0 * 10) / 10, y0: Math.round(y0 * 10) / 10, x1: Math.round(x1 * 10) / 10, y1: Math.round(y1 * 10) / 10, door: null };
      try {
        validateBuilding({ ...b, partitions: [...(b.partitions ?? []), p] });
        return p;
      } catch {
        // Not there: the next place.
      }
    }
    return null;
  }
  // Stairs where they fit on the ground floor: from the back right corner inward, each way round.
  function freeStairs(b: Edited) {
    for (const rotation of [0, 90, 180, 270])
      for (let y = 12; y < b.depth - 12; y += 6)
        for (let x = b.width - 40; x >= 12; x -= 6) {
          const q = { storey: 0, x, y, rotation };
          try {
            validateBuilding({ ...b, stairs: [...(b.stairs ?? []), q] });
            return q;
          } catch {
            // Not there: the next place.
          }
        }
    return null;
  }
  // A building's props as the form has them.
  function readBuildingProps() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return (building.props ?? []).map((p: Edited, i: number) =>
      e['bp-type-' + i] ? { type: e['bp-type-' + i].value, storey: Number(e['bp-storey-' + i].value), x: num(e['bp-x-' + i]), y: num(e['bp-y-' + i]), rotation: Number(e['bp-rot-' + i].value) } : p,
    );
  }
  // A building's props: a row for each, where it stands and how it turns.
  function drawBuildingProps() {
    const box = $('.bd-bprops');
    if (!box) return;
    const where = (sel: number) => [[-1, building.courtyards?.length ? 'Outside, or in a courtyard' : 'Outside, on the table'], [0, 'Ground floor'], ...building.upper.map((_: Edited, i: number) => [i + 1, 'Storey ' + (i + 2)])].map(([v, label]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${label}</option>`).join('');
    box.innerHTML = (building.props ?? [])
      .map(
        (p: Edited, i: number) =>
          `<div class="bd-sub">Prop ${i + 1}<button type="button" class="bd-remove" data-bd-remove-prop="${i}" title="Remove" aria-label="Remove prop ${i + 1}">${icon('close')}</button></div><label class="bd-row field"><span>Prop</span><select name="bp-type-${i}">${propOptions(p.type)}</select></label><label class="bd-row field"><span>Stands</span><select name="bp-storey-${i}">${where(p.storey)}</select></label><div class="bd-sides">${field('bp-x-' + i, 'From the left', p.x, [-150, 1500])}${field('bp-y-' + i, 'From the front', p.y, [-150, 1500])}</div><label class="bd-row field"><span>Turned</span><select name="bp-rot-${i}">${[0, 90, 180, 270].map((r) => `<option value="${r}"${r === p.rotation ? ' selected' : ''}>${r}°</option>`).join('')}</select></label>`,
      )
      .join('');
  }
  // A prop where one fits on the ground floor: from the back of the room, the first place that passes the checks.
  function freeProp(b: Edited, type: string) {
    // One of the props of the list.
    const [w, d] = propOf(type)!.size;
    for (let y = b.depth - 6 - d; y >= 6; y -= 4)
      for (let x = Math.round((b.width - w) / 2), k = 0; k < 40; k++, x += (k % 2 ? 1 : -1) * k * 4) {
        const p = { type, x, y, rotation: 0, storey: 0 };
        try {
          validateBuilding({ ...b, props: [...b.props, p] });
          return p;
        } catch {
          // Not here: the next place.
        }
      }
    return null;
  }
  // Round a bend: benches, a hoarding and a viewing platform.
  function fillBend(b: Edited) {
    const e = form.elements;
    e.cvFacing.value = b.curve?.facing ?? '';
    if (b.curve) {
      e.cvRadius.value = b.curve.radius;
      e.cvAngle.value = b.curve.angle;
    }
    drawBend();
  }
  // What follows from the curve is hidden: the length, the width, the gap between the benches. A billboard on two posts has no curve.
  function drawBend() {
    if (!isBench() && !isBillboard() && !isPlatform()) return;
    const e = form.elements,
      board = isBillboard() && e.kStyle.value === 'board',
      bent = !board && e.cvFacing.value !== '';
    $('[data-bd-card="bend"]').hidden = board;
    for (const name of ['cvRadius', 'cvAngle']) e[name].closest('label')!.hidden = !bent;
    for (const name of ['kLength', 'vWidth', 'eGap']) e[name].closest('label')!.hidden = bent;
  }
  function readBend() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return e.cvFacing.value === '' ? null : { radius: num(e.cvRadius), angle: num(e.cvAngle), facing: e.cvFacing.value };
  }
  function readBench() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const k: Edited = { kind: 'bench', style: e.eStyle.value, backrest: e.eBack.checked, curve: readBend() };
    for (const [n, key] of BENCH_FIELDS) k[key] = num(e[n]);
    return k;
  }
  const SWITCHBACK_FIELDS = [['sHeight', 'height'], ['sWidth', 'width'], ['sRail', 'railHeight']];
  function fillSwitchback(k: Edited) {
    const e = form.elements;
    for (const [n, key] of SWITCHBACK_FIELDS) e[n].value = k[key];
    e.sStyle.value = k.railingStyle;
    drawSwitchback();
  }
  // Its sizes as the building has its thicknesses.
  function drawSwitchback() {
    withBuilding(building, drawSwitchbackAs);
  }
  function drawSwitchbackAs() {
    const k = building,
      p = switchbackPlan(k);
    $('[data-bd-switchback-size]').textContent =
      p.n + ' steps of ' + fmt(Math.round(p.r * 10) / 10) + ' mm: ' + (p.n1 - 1) + ' up to the landing in the middle, ' + fmt(Math.round(p.h1 * 10) / 10) + ' mm up, ' + (p.n2 - 1) + ' more back above them to the top. ' +
      'It stands against the back of a building, ' + fmt(2 * k.width) + ' mm out from it. Each flight prints on its side, the landings upside down, the railings flat.';
  }
  function readSwitchback() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const k: Edited = { kind: 'switchback', railingStyle: e.sStyle.value };
    for (const [n, key] of SWITCHBACK_FIELDS) k[key] = num(e[n]);
    return k;
  }
  const BILLBOARD_FIELDS = [['kLength', 'length'], ['kHeight', 'height'], ['kClearance', 'clearance']];
  function fillBillboard(k: Edited) {
    const e = form.elements;
    for (const [n, key] of BILLBOARD_FIELDS) e[n].value = k[key];
    e.kStyle.value = k.style;
    e.kBorder.checked = k.border;
    e.kText.value = k.text;
    e.kTextCut.checked = k.textCut;
    fillBend(k);
    drawBillboard();
  }
  // Its sizes as the building has its thicknesses.
  function drawBillboard() {
    withBuilding(building, drawBillboardAs);
  }
  function drawBillboardAs() {
    const k = building;
    const posts = billboardPosts(k).length,
      pieces = billboardPieces(k).length;
    $('[data-bd-billboard-size]').textContent =
      (k.style === 'board' ? 'A board on two posts' : 'A hoarding ' + fmt(k.length) + ' mm long on ' + posts + ' posts, in ' + pieces + (pieces === 1 ? ' piece' : ' pieces')) +
      ', a strut behind each post. Each board prints on its back, its face up, the struts flat. Paint the face or glue a poster on it.';
  }
  function readBillboard() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const k: Edited = { kind: 'billboard', style: e.kStyle.value, border: e.kBorder.checked, text: e.kText.value, textCut: e.kTextCut.checked, curve: e.kStyle.value === 'hoarding' ? readBend() : null };
    for (const [n, key] of BILLBOARD_FIELDS) k[key] = num(e[n]);
    return k;
  }
  const FLAG_FIELDS = [['fWidth', 'width'], ['fHeight', 'height'], ['fSteps', 'steps'], ['fTread', 'tread'], ['fLanding', 'landing'], ['fRail', 'railHeight'], ['fBoardHeight', 'boardHeight']];
  function fillFlag(f: Edited) {
    const e = form.elements;
    for (const [k, key] of FLAG_FIELDS) e[k].value = f[key];
    e.fBoard.checked = f.board;
    e.fText.value = f.text;
    e.fTextCut.checked = f.textCut;
    e.fBuild.value = f.build;
    e.fRoof.checked = f.roof;
    drawFlag();
  }
  // Its sizes as the building has its thicknesses.
  function drawFlag() {
    withBuilding(building, drawFlagAs);
  }
  function drawFlagAs() {
    const f = building;
    form.elements.fBoardHeight.closest('label')!.hidden = !f.board;
    $('[data-bd-flag-roof]').hidden = f.build !== 'frame';
    $('[data-bd-flag-size]').textContent =
      f.steps + ' steps of ' + fmt(Math.round((f.height / f.steps) * 10) / 10) + ' mm up to the landing, ' + fmt(flagDepth(f)) + ' mm deep in all. ' + (f.build === 'frame' ? 'A folded flight of steps between two braced frames, which carry the handrails' + (f.roof ? ' and a tin roof over the landing' : '') : 'A cheek up each side carries the handrail') + '; the front rail stands on the front of the landing. The steps print on their side, everything else flat.';
  }
  function readFlag() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const f: Edited = { kind: 'flagpost', board: e.fBoard.checked, text: e.fText.value, textCut: e.fTextCut.checked, build: e.fBuild.value, roof: e.fRoof.checked };
    for (const [k, key] of FLAG_FIELDS) f[key] = num(e[k]);
    return f;
  }
  // The Detail card's settings as either kind of pit building has them.
  const PIT_DETAIL_CHECKS = [['dTransom', 'transom'], ['dLines', 'lines'], ['dFelt', 'felt'], ['dEnds', 'ends'], ['dRear', 'rear'], ['dUnits', 'units']];
  function fillPitDetail(m: Edited) {
    form.elements.dPanes.value = m.panes;
    form.elements.dWalls.value = m.wallTexture;
    form.elements.dWear.value = m.wear ?? 0;
    for (const [k, key] of PIT_DETAIL_CHECKS) form.elements[k].checked = m[key];
    form.elements.dColumns.checked = !!m.columns;
    form.elements.dDeepen.value = m.deepen ?? 0;
  }
  function readPitDetail() {
    const e = form.elements, m: Edited = { wallTexture: e.dWalls.value, wear: Number(e.dWear.value), panes: e.dPanes.value === '' ? NaN : Number(e.dPanes.value) };
    for (const [k, key] of PIT_DETAIL_CHECKS) m[key] = e[k].checked;
    return m;
  }
  const BAYS_FIELDS = [['bBayWidth', 'bayWidth'], ['bDepth', 'depth'], ['bBase', 'baseHeight'], ['bDoorWidth', 'doorWidth'], ['bDoorHeight', 'doorHeight'], ['bRecess', 'recess'], ['bFirst', 'firstNumber'], ['bGround', 'groundHeight'], ['bUpper', 'upperHeight'], ['bJut', 'jut'], ['bSetBack', 'setBack'], ['bLean', 'lean'], ['bBalcony', 'balcony']];
  const BAYS_CHECKS = [['bNumbers', 'numbers'], ['bBalconyRailing', 'balconyRailing'], ['bRoofRailing', 'roofRailing'], ['bPillars', 'pillars']];
  function fillBays(m: Edited) {
    const e = form.elements;
    for (const [k, key] of BAYS_FIELDS) e[k].value = m[key];
    for (const [k, key] of BAYS_CHECKS) e[k].checked = m[key];
    e.bDoor.value = m.door;
    e.bText.value = m.text;
    e.bTextCut.checked = m.textCut;
    fillPitDetail(m);
    drawBays();
  }
  // Each bay a row: its type, and a button to take it out.
  // Its sizes as the building has its thicknesses.
  function drawBays() {
    withBuilding(building, drawBaysAs);
  }
  function drawBaysAs() {
    const m = building;
    $('.bd-bay-list').innerHTML = m.types
      .map(
        (t: Edited, i: number) =>
          `<label class="bd-row field"><span>Bay ${i + 1}</span><select name="bType-${i}">${BAY_TYPES.map(([id, label]) => `<option value="${id}"${id === t ? ' selected' : ''}>${label}</option>`).join('')}</select>${m.types.length > 1 ? `<button type="button" class="bd-remove" data-bd-bay-remove="${i}" title="Remove" aria-label="Remove bay ${i + 1}">${icon('close')}</button>` : ''}</label>`,
      )
      .join('');
    form.elements.bFirst.closest('label')!.hidden = !m.numbers;
    $('[data-bd-bays-size]').textContent = m.types.length + (m.types.length === 1 ? ' bay, ' : ' bays, ') + fmt(m.types.length * m.bayWidth + BAY_KIT.side) + ' mm long and ' + fmt(m.depth) + ' mm deep on the table. Each bay prints standing on its end and joins the next with tabs in the back wall.';
  }
  function readBays() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const m: Edited = { kind: 'pitbays', types: building.types.map((t: Edited, i: number) => e['bType-' + i]?.value ?? t), door: e.bDoor.value, text: e.bText.value, textCut: e.bTextCut.checked, ...readPitDetail() };
    for (const [k, key] of BAYS_FIELDS) m[key] = num(e[k]);
    for (const [k, key] of BAYS_CHECKS) m[key] = e[k].checked;
    return m;
  }
  const WALKWAY_FIELDS = [['wLength', 'length'], ['wWidth', 'width'], ['wHeight', 'height'], ['wClearance', 'clearance'], ['wWaist', 'waist'], ['wPanes', 'panes'], ['wTowerWidth', 'towerWidth'], ['wTowerDepth', 'towerDepth'], ['wTowerHeight', 'towerHeight']];
  function fillWalkway(w: Edited) {
    const e = form.elements;
    for (const [k, key] of WALKWAY_FIELDS) e[k].value = w[key];
    e.wLegs.checked = w.legs;
    e.wTowers.checked = w.towers;
    e.wTowerWindows.checked = w.towerWindows;
    e.wTowerRoof.value = w.towerRoof;
    e.wTowerCab.value = w.towerCab;
    e.wTowerTexture.value = w.towerTexture;
    e.wDetails.checked = w.details;
    drawWalkway();
  }
  // Only what shows: the values stay as typed, a half-typed one too.
  function drawWalkway() {
    const towers = form.elements.wTowers.checked;
    $('[data-bd-towers]').hidden = !towers;
    $('[data-bd-walkway-legs]').hidden = towers;
  }
  function readWalkway() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const w: Edited = { kind: 'walkway', legs: e.wLegs.checked, towers: e.wTowers.checked, towerWindows: e.wTowerWindows.checked, towerRoof: e.wTowerRoof.value, towerCab: e.wTowers.checked ? e.wTowerCab.value : 'none', towerTexture: e.wTowerTexture.value, details: e.wDetails.checked };
    for (const [k, key] of WALKWAY_FIELDS) w[key] = num(e[k]);
    return w;
  }
  const PLATFORM_FIELDS = [['vWidth', 'width'], ['vDepth', 'depth'], ['vHeight', 'height'], ['vStairWidth', 'stairWidth'], ['vRailingHeight', 'railingHeight'], ['vBoardHeight', 'boardHeight']];
  const PLATFORM_CHECKS = [['vPlanks', 'planks'], ['vRailing', 'railing'], ['vBoard', 'board']];
  function fillPlatform(p: Edited) {
    const e = form.elements;
    for (const [k, key] of PLATFORM_FIELDS) e[k].value = p[key];
    // Round a bend its width follows; made straight again it is as wide as one deck can be.
    if (p.curve) e.vWidth.value = String(withBuilding(p, () => Math.min(p.width, PLATFORM_LIMITS.width[1])));
    fillBend(p);
    for (const [k, key] of PLATFORM_CHECKS) e[k].checked = p[key];
    e.vRailingStyle.value = p.railingStyle;
    drawPlatform();
  }
  // Its sizes as the building has its thicknesses.
  function drawPlatform() {
    withBuilding(building, drawPlatformAs);
  }
  function drawPlatformAs() {
    const p = building;
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-platform-stair]')) b.setAttribute('aria-pressed', String(b.dataset.bdPlatformStair === p.stair));
    $('[data-bd-stair-width]').hidden = p.stair === 'none';
    $('[data-bd-railing-height]').hidden = !p.railing;
    $('[data-bd-board-height]').hidden = !p.board;
    const [x0, y0, x1, y1] = shapeOf(p).box;
    const { steps } = platformStair(p);
    $('[data-bd-platform-size]').textContent =
      'A deck ' + fmt(p.width) + ' × ' + fmt(p.depth) + ' mm, ' + fmt(p.height) + ' mm above the table' + (p.stair === 'none' ? ', no staircase' : ', ' + steps + ' steps up' + (p.stair === 'both' ? ' at each end' : '')) + '. On the table it takes ' + fmt(x1 - x0) + ' × ' + fmt(y1 - y0) + ' mm. ' + (p.curve ? 'It stands in ' + platformFacets(p).n + ' sections side by side, four braced frames under each' : 'Four braced frames stand under it') + ', their tabs up into pockets in its underside.';
  }
  function readPlatform() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const p: Edited = { kind: 'platform', stair: building.stair, railingStyle: form.elements.vRailingStyle.value, curve: readBend() };
    for (const [k, key] of PLATFORM_FIELDS) p[key] = num(e[k]);
    for (const [k, key] of PLATFORM_CHECKS) p[key] = e[k].checked;
    return p;
  }
  const MARSHAL_FIELDS = [['mWidth', 'width'], ['mDepth', 'depth'], ['mDeck', 'deckHeight'], ['mWall', 'wallHeight'], ['mEntrance', 'entrance'], ['mNumber', 'number'], ['mRoom', 'roomHeight'], ['mFall', 'fall'], ['mOverhang', 'overhang']];
  const MARSHAL_CHECKS = [['mLadder', 'ladder'], ['mNumbers', 'numbers'], ['mBraces', 'braces'], ['mPlanks', 'planks'], ['mHandrail', 'handrail']];
  function fillMarshal(m: Edited) {
    const e = form.elements;
    for (const [k, key] of MARSHAL_FIELDS) e[k].value = m[key];
    for (const [k, key] of MARSHAL_CHECKS) e[k].checked = m[key];
    drawMarshal();
  }
  // Its sizes as the building has its thicknesses.
  function drawMarshal() {
    withBuilding(building, drawMarshalAs);
  }
  function drawMarshalAs() {
    const m = building;
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-marshal-walls]')) b.setAttribute('aria-pressed', String(b.dataset.bdMarshalWalls === m.walls));
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-marshal-roof]')) b.setAttribute('aria-pressed', String(b.dataset.bdMarshalRoof === m.roof));
    form.elements.mNumber.closest('label')!.hidden = !m.numbers;
    const L = marshalLevels(m);
    host.querySelectorAll<HTMLElement>('[data-bd-raised]').forEach((el) => (el.hidden = !L.raised));
    $('[data-bd-marshal-size]').textContent =
      (L.raised ? 'A cabin on four legs, its floor ' + fmt(m.deckHeight) + ' mm above the table, on a base plate' + (L.ladder ? ' that reaches back under the ladder' : '') : 'A shelter on the ground') +
      '; about ' + fmt(Math.round(L.high)) + ' mm high to the top of the roof. A floor of 0 puts it on the ground. The cabin prints the right way up, its floor on the plate.';
  }
  function readMarshal() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const m: Edited = { kind: 'marshalpost', walls: building.walls, roof: building.roof };
    for (const [k, key] of MARSHAL_FIELDS) m[key] = num(e[k]);
    for (const [k, key] of MARSHAL_CHECKS) m[key] = e[k].checked;
    return m;
  }
  const PIT_FIELDS = [['pBays', 'bays'], ['pBayWidth', 'bayWidth'], ['pDepth', 'depth'], ['pBase', 'baseHeight'], ['pDoorWidth', 'doorWidth'], ['pDoorHeight', 'doorHeight'], ['pRecess', 'recess'], ['pFirst', 'firstNumber'], ['pGround', 'groundHeight'], ['pBalcony', 'balcony'], ['pLounge', 'loungeHeight'], ['pLean', 'lean'], ['pVisor', 'visor']];
  const PIT_CHECKS = [['pNumbers', 'numbers'], ['pRailing', 'railing'], ['pRoofRailing', 'roofRailing']];
  function fillPits(m: Edited) {
    const e = form.elements;
    for (const [k, key] of PIT_FIELDS) e[k].value = m[key];
    for (const [k, key] of PIT_CHECKS) e[k].checked = m[key];
    e.pText.value = m.text;
    e.pTextCut.checked = m.textCut;
    fillPitDetail(m);
    drawPits();
  }
  // Its sizes as the building has its thicknesses.
  function drawPits() {
    withBuilding(building, drawPitsAs);
  }
  function drawPitsAs() {
    const m = building;
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-pits-door]')) b.setAttribute('aria-pressed', String(b.dataset.bdPitsDoor === m.door));
    form.elements.pFirst.closest('label')!.hidden = !m.numbers;
    const L = pitLevels(m);
    $('[data-bd-pits-size]').textContent =
      m.bays + (m.bays === 1 ? ' bay, ' : ' bays, ') + fmt(m.bays * m.bayWidth + 3) + ' mm long and ' + fmt(m.depth) + ' mm deep on the table, ' + fmt(L.roof1) + ' mm high; the balcony and the visor reach ' + fmt(-L.front) + ' mm out over the pit lane. Each bay prints standing on its end and joins the next with two tabs.';
  }
  function readPits() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const m: Edited = { kind: 'pitmodule', door: building.door, text: e.pText.value, textCut: e.pTextCut.checked, ...readPitDetail(), columns: e.dColumns.checked, deepen: num(e.dDeepen) };
    for (const [k, key] of PIT_FIELDS) m[key] = num(e[k]);
    for (const [k, key] of PIT_CHECKS) m[key] = e[k].checked;
    return m;
  }
  function fillGantry(g: Edited) {
    const e = form.elements;
    for (const [k, v] of [['tSpan', g.span], ['tClearance', g.clearance], ['tLights', g.lights], ['tReach', g.reach], ['tBoardHeight', g.boardHeight], ['tDeck', g.deckWidth], ['tWalls', g.wallHeight]]) e[k as string].value = v;
    e.tBoard.checked = g.board;
    e.tSign.checked = g.sign;
    e.tMembers.value = g.members;
    e.tRailing.value = g.railingStyle;
    e.tLeg.value = g.legWidth ? g.legWidth : '';
    e.tScrew.checked = g.footScrew;
    e.tScrewD.value = g.screwDiameter;
    e.tScrewHead.value = g.screwHead;
    e.tText.value = g.text;
    e.tLattice.value = g.lattice;
    e.tShape.value = g.boardShape;
    e.tFloods.value = g.floods;
    e.tTextCut.checked = g.textCut;
    drawGantry();
  }
  // Its sizes as the building has its thicknesses.
  function drawGantry() {
    withBuilding(building, drawGantryAs);
  }
  function drawGantryAs() {
    const g = building;
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-gantry-type]')) b.setAttribute('aria-pressed', String(b.dataset.bdGantryType === g.type));
    host.querySelector<HTMLElement>('[data-bd-beam]')!.hidden = g.type === 'bridge';
    host.querySelector<HTMLElement>('[data-bd-bridge]')!.hidden = g.type !== 'bridge';
    host.querySelector<HTMLElement>('[data-bd-lights]')!.hidden = g.type !== 'start';
    host.querySelector<HTMLElement>('[data-bd-reach]')!.hidden = g.type !== 'half';
    host.querySelector<HTMLElement>('[data-bd-half-extras]')!.hidden = g.type !== 'half';
    // The text goes on the board: hidden (and kept) while there is none.
    host.querySelector<HTMLElement>('[data-bd-board-text]')!.hidden = !g.board && !g.sign;
    // A lattice or timber leg's width: empty keeps the kit's own, shown in grey.
    const legRow = host.querySelector<HTMLElement>('[data-bd-leg]')!;
    legRow.hidden = g.type === 'bridge' || g.members === 'solid';
    host.querySelector<HTMLElement>('[data-bd-gantry-lattice]')!.hidden = legRow.hidden;
    host.querySelector<HTMLElement>('[data-bd-open-beam]')!.hidden = legRow.hidden || g.sign;
    // A screw hole in each foot: an open leg's, its middle clear inside the panels.
    host.querySelector<HTMLElement>('[data-bd-screw]')!.hidden = legRow.hidden;
    for (const row of host.querySelectorAll<HTMLElement>('[data-bd-screw-size]')) row.hidden = !g.footScrew;
    legRow.querySelector('input')!.placeholder = String(legOf({ ...g, legWidth: 0 }));
    // Posts and beams: the solid leg's side, or the lattice or timber members' thickness.
    const post = form.elements.namedItem('th-post') as HTMLInputElement | null;
    if (post) post.placeholder = thicknessDefaults('gantry', g).post ?? '';
    const [w, d] = gantrySize(g);
    $('[data-bd-gantry-size]').textContent =
      (g.type === 'half' ? 'Its beam reaches ' + fmt(g.reach) + ' mm out over the road' : 'Span is the clear width between the ' + (g.type === 'bridge' ? 'staircases' : 'legs') + ': the track with its borders') +
      ', ' + fmt(g.clearance) + ' mm clear underneath.' + (g.type !== 'bridge' && g.members !== 'solid' ? ' Each leg is ' + fmt(legOf(g)) + ' mm square on a foot plate of ' + fmt(footOf(g)) + ' mm.' : '') + ' On the table it takes ' + fmt(w) + ' × ' + fmt(d) + ' mm. In the Track Planner, a gantry over a straight takes the straight\'s width as its span.' +
      (g.members === 'timber' ? ' Timber: open legs and girders like the lattice, their members chunkier, like beams of wood; the board of planks.' : '') +
      (g.members === 'lattice' ? ' Lattice: each leg an open box of four corner posts with an X in every panel, printing standing; the beam two flat lattice girders between the legs, in their faces, and a lattice top over the legs and the girders, a board on the front for a sign, the start lights in it. Posts and beams sets how thick its members are.' : '');
  }
  function readGantry() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return {
      kind: 'gantry',
      type: building.type,
      members: e.tMembers.value,
      legWidth: e.tLeg.value === '' ? 0 : Number(e.tLeg.value),
      footScrew: e.tScrew.checked,
      screwDiameter: num(e.tScrewD),
      screwHead: num(e.tScrewHead),
      span: num(e.tSpan),
      clearance: num(e.tClearance),
      lights: num(e.tLights),
      reach: num(e.tReach),
      board: e.tBoard.checked,
      sign: e.tSign.checked && building.type === 'half',
      boardHeight: num(e.tBoardHeight),
      deckWidth: num(e.tDeck),
      wallHeight: num(e.tWalls),
      railingStyle: e.tRailing.value,
      text: e.tText.value,
      textCut: e.tTextCut.checked,
      lattice: e.tLattice.value,
      boardShape: e.tShape.value,
      floods: num(e.tFloods),
    };
  }
  function fillStand(g: Edited) {
    const e = form.elements;
    for (const [k, v] of [['gLength', g.length], ['gRows', g.rows], ['gRowDepth', g.rowDepth], ['gRowRise', g.rowRise], ['gFront', g.frontHeight], ['gBack', g.backHeight], ['gAisles', g.aisles], ['gRoofHeight', g.roofHeight], ['gSection', g.sectionLength]])
      e[k as string].value = v;
    e.gSeats.checked = g.seats;
    e.gSeams.checked = g.seams;
    e.gBackrests.checked = g.backrests;
    e.gBenchStyle.value = g.benchStyle;
    e.gParapet.checked = g.parapet;
    e.gBuild.value = g.build;
    e.gRaised.value = g.raised;
    e.gUpper.value = g.upperTier;
    e.gStairs.value = g.stairs;
    e.gRailings.checked = g.railings;
    e.gRoof.value = g.roof;
    fillStandExtras(e, g);
    if (g.curve) {
      e.gRadius.value = g.curve.radius;
      e.gAngle.value = g.curve.angle;
      e.gFacing.value = g.curve.facing;
    }
    drawStand();
  }
  // Its sizes as the building has its thicknesses.
  function drawStand() {
    withBuilding(building, drawStandAs);
  }
  function drawStandAs() {
    const g = building;
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-stand-shape]')) b.setAttribute('aria-pressed', String(b.dataset.bdStandShape === (g.curve ? 'curved' : 'straight')));
    $('[data-bd-curve]').hidden = !g.curve;
    form.elements.gLength.disabled = !!g.curve;
    // Curved, its length follows from the radius and angle; straight, it stays as typed.
    if (g.curve) form.elements.gLength.value = g.length;
    host.querySelectorAll<HTMLElement>('[data-bd-over-stand]').forEach((el) => (el.hidden = g.roof !== 'canopy'));
    drawStandExtras(host, g);
    $('[data-bd-stand-frame-hint]').textContent =
      (g.curve ? 'Round a bend, a stand with any of these, built of frames or with wooden benches stands in straight sections set at an angle to each other. ' : '') +
      'Raised, the stand stands on braced frames: one along the front and one along the back under each section, and one across at each end and each joint, its top pushed up into the hollow of the shell, which holds it square. They print flat. A staircase climbs an end from the table to the last row and prints on its side. The side railings are part of the end panels; the back railing is glued on the back of the back wall, a panel for each section, printing flat. An upper tier stands behind the stand on frames of its own, its first row level with the top of the back wall in front of it; the staircases and railings are then the upper tier’s.';
    $('[data-bd-grandstand-size]').textContent =
      g.rows + ' rows' + (g.upperTier ? ' and ' + g.upperTier + ' more on an upper tier behind' : '') + ', ' + fmt(g.length) + ' mm long and ' + fmt(g.upperTier ? standExtent(g)[3] : standDepth(g)) + ' mm deep. The front row is ' + fmt(g.frontHeight) + ' mm up' + (g.parapet ? ', behind a parapet' : ', open in front') + '; each row is ' + fmt(g.rowRise) + ' mm higher.';
  }
  function readStand() {
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    return {
      kind: 'grandstand',
      length: num(e.gLength),
      rows: num(e.gRows),
      rowDepth: num(e.gRowDepth),
      rowRise: num(e.gRowRise),
      frontHeight: num(e.gFront),
      backHeight: num(e.gBack),
      aisles: num(e.gAisles),
      seats: e.gSeats.checked,
      backrests: e.gSeats.checked && e.gBackrests.checked,
      benchStyle: !e.gSeats.checked ? 'block' : e.gBenchStyle.value,
      parapet: e.gParapet.checked,
      build: e.gBuild.value,
      raised: num(e.gRaised),
      upperTier: num(e.gUpper),
      stairs: e.gStairs.value,
      railings: e.gRailings.checked,
      roof: e.gRoof.value,
      roofHeight: num(e.gRoofHeight),
      seams: e.gSeams.checked,
      sectionLength: num(e.gSection),
      ...readStandExtras(e),
      curve: building.curve ? { radius: num(e.gRadius), angle: num(e.gAngle), facing: e.gFacing.value } : null,
    };
  }
  // The rooms: their sizes, and the width or depth they make.
  function drawRooms() {
    const r = building.rooms;
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-rooms]')) b.setAttribute('aria-pressed', String(b.dataset.bdRooms === (r?.along ?? '')));
    for (const k of ['width', 'depth']) {
      const el = form.elements[k];
      el.disabled = r?.along === k;
      el.title = r?.along === k ? 'Set by the rooms' : '';
    }
    $('.bd-rooms').innerHTML = r
      ? r.sizes
          .map(
            (v: Edited, i: number) =>
              `<div class="bd-room">${field('room-' + i, 'Room ' + (i + 1), v, [MIN_ROOM, 400])}${r.sizes.length > 2 ? `<button type="button" class="bd-remove" data-bd-remove-room="${i}" title="Remove" aria-label="Remove room ${i + 1}">${icon('close')}</button>` : ''}</div>`,
          )
          .join('') +
        (r.sizes.length < MAX_ROOMS ? `<div class="bd-adds"><button type="button" class="bd-add" data-bd-add-room>${icon('plus')}Room</button></div>` : '') +
        `<p class="bd-hint hint">${r.sizes.map((v: Edited) => fmt(v)).join(' + ')} = ${fmt(building[r.along])} mm ${r.along === 'width' ? 'wide' : 'deep'}.</p>`
      : '';
  }
  // Rooms of these sizes, with the garage doors narrowed to fit if need be.
  function withRooms(b: Edited, rooms: { along: string; sizes: number[] } | null) {
    return withBuilding(b, () => withRoomsAs(b, rooms));
  }
  function withRoomsAs(b: Edited, rooms: { along: string; sizes: number[] } | null) {
    const next = { ...b, rooms };
    if (rooms?.along === 'width') {
      const t = KIT.wall,
        n = rooms.sizes.length;
      const inside = Math.min(...rooms.sizes.map((v: Edited, i: number) => v - (i === 0 || i === n - 1 ? t + t / 2 : t)));
      next.doorWidth = Math.max(BUILDING_LIMITS.doorWidth[0], Math.min(b.doorWidth, Math.floor(inside - 2 * KIT.frame)));
    }
    return next;
  }
  // The floors of the storey chosen: its own, its balcony's and its rooms', on a plan with their numbers.
  // Drawn afresh when a room comes or goes, not while another field is typed in.
  let floorsDrawn = '';
  function drawFloors() {
    const s = storeyOf(building, storey),
      rooms = withBuilding(building, () => floorRooms(building, storey)),
      own = s.floorTextures ?? {};
    const values: Record<string, string> = {};
    const pick = (field: string, label: string, same: string, value: string) => {
      values[field] = value;
      return `<label class="bd-row field"><span>${esc(label)}</span><select name="${field}" data-texture="floor">${[['', same], ...FLOOR_TEXTURES].map(([id, text]) => `<option value="${id}">${esc(text)}</option>`).join('')}</select></label>`;
    };
    // The plan is seen from above, the front of the building at the bottom.
    const { ox, oy } = rooms.length > 1 ? cornerOf(storey) : { ox: 0, oy: 0 };
    const y = (v: number) => oy + s.depth - v,
      size = Math.max(5, Math.min(s.width / 9, s.depth / 5));
    const plan =
      rooms.length > 1
        ? `<svg class="bd-floorplan" viewBox="-2 -2 ${s.width + 4} ${s.depth + 4}" aria-hidden="true"><rect class="out" width="${s.width}" height="${s.depth}"/>${rooms
            .map((r) => `<g data-bd-room-floor="${r.n}"><path d="${r.rects.map(([x0, y0, x1, y1]) => `M${x0 - ox} ${y(y1)}H${x1 - ox}V${y(y0)}H${x0 - ox}z`).join('')}"/><text x="${r.at[0] - ox}" y="${y(r.at[1])}" font-size="${size}">${r.n}</text></g>`)
            .join('')}</svg>`
        : '';
    const html =
      (storey ? pick('flStorey', 'Storey ' + (storey + 1), 'Same as the rest', s.floorTexture) + (s.balcony > 0 ? pick('flBalcony', 'Balcony', 'Same as the storey', own.balcony ?? '') : '') : '') +
      plan +
      (rooms.length > 1 ? rooms.map((r) => pick('flRoom-' + r.n, 'Room ' + r.n, storey ? 'Same as the storey' : 'Same as the rest', own[r.n] ?? '')).join('') : '');
    const box = $('[data-bd-floors]');
    if (html !== floorsDrawn) {
      floorsDrawn = html;
      box.innerHTML = html;
    }
    for (const el of box.querySelectorAll('select')) el.value = values[el.name];
    for (const el of box.querySelectorAll<SVGElement>('[data-bd-room-floor]')) el.classList.toggle('on', !!own[el.dataset.bdRoomFloor!]);
  }
  const cornerOf = (k: number) => building.upper.slice(0, k).reduce((at: { ox: number; oy: number }, u: Edited) => ({ ox: at.ox + u.x, oy: at.oy + u.y }), { ox: 0, oy: 0 });
  // The same as the form has them, the rooms numbered as the building has them.
  function readFloors() {
    const e = form.elements,
      s = storeyOf(building, storey),
      floorTextures = { ...s.floorTextures };
    for (const el of $('[data-bd-floors]').querySelectorAll('select')) {
      const key = el.name === 'flBalcony' ? 'balcony' : /^flRoom-(\d+)$/.exec(el.name)?.[1];
      if (!key) continue;
      if (el.value) floorTextures[key] = el.value;
      else delete floorTextures[key];
    }
    return { ...(storey && e.flStorey && { floorTexture: e.flStorey.value }), floorTextures };
  }
  // The storeys, and the size and place of the one chosen.
  function drawStoreys() {
    const count = building.upper.length + 1;
    storey = Math.min(storey, count - 1);
    $('[data-bd-storeys]').innerHTML = Array.from(
      { length: count },
      (_, k) => `<button type="button" data-bd-storey="${k}" aria-pressed="${k === storey}">${k ? 'Storey ' + (k + 1) : 'Ground floor'}</button>`,
    ).join('');
    $('[data-bd-add-storey]').hidden = building.upper.length >= MAX_UPPER;
    const s = storeyOf(building, storey);
    const below = storeyOf(building, storey - 1);
    $('.bd-storey').innerHTML = storey
      ? `<div class="bd-op-head"><b>Storey ${storey + 1}</b><span class="bd-grow"></span>
    <button type="button" class="bd-remove" data-bd-remove-storey title="Remove this storey and every storey above it" aria-label="Remove storey ${storey + 1} and every storey above it">${icon('close')}</button></div>
    ${storey < building.upper.length ? '<p class="bd-hint hint">Removing this storey also removes those above it. Undo restores them together.</p>' : ''}
  ${field('upWidth', 'Width', s.width, [60, below.width])}
  ${field('upDepth', 'Depth', s.depth, [60, below.depth])}
  ${field('upHeight', 'Wall height', s.height, BUILDING_LIMITS.height)}
  ${field('upX', 'From the left', s.x, [0, below.width])}
  ${field('upY', 'From the front', s.y, [0, below.depth])}
  ${field('upBalcony', 'Balcony in front', s.balcony, [0, 40])}
  <label class="bd-check check"><input type="checkbox" name="upBalconyAll"${s.balconyAll ? ' checked' : ''}><span>The balcony runs all round</span></label>
  <label class="bd-check check"><input type="checkbox" name="upRailing"${s.railing ? ' checked' : ''}><span>A railing round its floor</span></label>
  <p class="bd-hint hint">Its place is from the left and front walls of the storey below, outside to outside. A balcony is its floor reaching out in front, over the garage doors and the pit lane, or all round it. The railing runs along the open edges of its floor: the balcony, and a terrace where it is set back.</p>`
      : '';
    $('.bd-storey-walls').innerHTML = `<label class="bd-row field"><span>Made as</span><select name="stWallStyle">${FRAME_WALL.styles.map(([id, label]) => `<option value="${id}"${s.wallStyle === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
  <label class="bd-check check"><input type="checkbox" name="stOpen"${s.open ? ' checked' : ''}><span>Open above a waist wall</span></label>
  ${s.open ? field('stWaist', 'Waist wall', s.waist, [LEAST, s.height - Math.min(20, s.height / 2)]) + field('stPanes', 'Panes along each wall', s.panes, [1, OPEN.panes], '') : ''}
  ${field('stLean', 'Walls lean out at the top', s.lean, [0, LEAN.most], '°')}
  ${field('stPlinth', 'Plinth at the foot', s.plinth, RELIEF.band)}
  ${field('stCornice', 'Cornice at the top', s.cornice, RELIEF.band)}
  ${field('stPilasters', 'Pilasters apart', s.pilasters, [0, RELIEF.spacing[1]])}
  <label class="bd-check check"><input type="checkbox" name="stPanels"${s.panels ? ' checked' : ''}><span>Recessed panels</span></label>
  <p class="bd-hint hint">Set for the storey chosen above. Open, a storey has a waist wall all round and corner posts up to a beam under its ceiling, like a marshal's or a judge's box: no windows or doors. The top storey's walls can lean out at the top, like a control-tower cab, under a flat roof. Relief stands out of the walls and keeps clear of every opening; 0 leaves it off.</p>`;
    // The finish of this storey's walls.
    fillFinish(form, 'fw', s, FOUR);
    drawPatches();
    drawDress();
    drawFloors();
  }
  // The finish fields of a garage's chosen storey, as built; not while a value is being typed, or refused.
  function fillWallFinish() {
    if (!isGarage() || invalid) return;
    // The field in use keeps what is in it: it may be being typed already.
    const active = document.activeElement as HTMLInputElement | null;
    const typing = active?.tagName === 'INPUT' && form.contains(active) && /^fw-/.test(active.name) ? active.value : null;
    fillFinish(form, 'fw', storeyOf(building, storey), FOUR);
    if (typing !== null) active!.value = typing;
  }
  // The windows and doors of the chosen wall on the chosen storey, each a small card.
  // The lettering of the chosen wall on the chosen storey, each a small card.
  function drawLetters() {
    const s = storeyOf(building, storey);
    const rows = (s.lettering ?? [])
      .map((l: Edited, i: number) => [l, i])
      .filter(([l]: [Edited, number]) => l.wall === wall)
      .map(
        ([l, i]: [Edited, number]) => `<div class="bd-opening" data-lt="${i}">
  <div class="bd-op-head">${icon('pencil')}<b>Lettering</b><span class="bd-grow"></span>
    <button type="button" class="bd-remove" data-bd-remove-letters="${i}" title="Remove" aria-label="Remove this lettering">${icon('close')}</button></div>
  <label class="bd-row field"><span>Text</span><input name="ltText" maxlength="${LETTERING.longest}" value="${esc(l.text)}"></label>
  ${field('ltHeight', 'Letters high', l.height, LETTERING.height)}
  ${field('ltAt', 'Place', l.at, [0, wallLength(s, l.wall)])}
  ${field('ltUp', 'Up from the floor', l.up, [0, s.height])}
  <label class="bd-check check"><input type="checkbox" name="ltCut"${l.cut ? ' checked' : ''}><span>Cut in, not raised</span></label>
  <p class="bd-hint hint">${fmt(textWidth(l.text, l.height))} mm long. Place and up are its middle.</p>
</div>`,
      );
    $('.bd-letters').innerHTML = rows.join('');
  }
  const choice = (name: string, label: string, list: readonly (readonly string[])[], value: string) => `<label class="bd-row field"><span>${label}</span><select name="${name}">${list.map(([id, text]) => `<option value="${id}"${id === value ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
  function drawOpenings() {
    drawLetters();
    const s = storeyOf(building, storey);
    const rows = s.openings
      .map((o: Edited, i: number) => [o, i])
      .filter(([o]: [Edited, number]) => o.wall === wall)
      .map(
        ([o, i]: [Edited, number], n: number, list: unknown[]) => `<details class="more bd-opening" data-bd-hole="${i}"${i === openOp || list.length === 1 ? ' open' : ''}>
  <summary><span class="bd-op-name"><b>${o.type === 'door' ? 'Door' : o.counter ? 'Serving hatch' : 'Window'}${list.length > 1 ? ' ' + (n + 1) : ''}</b> <small>${fmt(o.width)} × ${fmt(o.height)} mm</small></span>${icon('down')}</summary>
  <div class="details-body">
  ${field('at', 'Place', o.at, [0, wallLength(s, o.wall)])}
  ${field('opWidth', 'Width', o.width, [8, wallLength(s, o.wall)])}
  ${field('opHeight', 'Height', o.height, [8, s.height])}
  ${o.type === 'window' ? field('sill', 'Up from the floor', o.sill, [0, s.height]) : ''}
  <label class="bd-check check"><input type="checkbox" name="frame"${o.frame ? ' checked' : ''}><span>Frame</span></label>
  ${o.type === 'window' ? choice('opSash', 'Set back', SASHES, o.sash ?? 'none') : ''}
  ${o.type === 'window' && (o.frame || o.sash) ? field('across', 'Panes across', o.across, [1, PANES.most], '') + field('up', 'Panes up', o.up, [1, PANES.most], '') : ''}
  ${o.type === 'window' && (o.frame || o.sash) && (o.shape ?? 'square') === 'square' ? field('opGroup', 'Windows in one frame', o.group ?? 1, [1, GROUP.most], '') : ''}
  ${o.type === 'door' && (o.leaf ?? 'open') !== 'open' ? choice('opHandle', 'Handle', HANDLES, o.handle ?? 'none') : ''}
  ${choice('opState', 'State', OPENING_STATES, o.state ?? 'none')}
  ${o.state === 'bricked' ? choice('opFill', 'Filled with', STATE_FILLS, o.stateFill ?? 'wall') : ''}
  ${o.state ? field('opPattern', 'Another pattern', o.statePattern ?? 1, PATTERN_LIMITS, '') : ''}
  ${o.lintel ? choice('opHead', 'Over it', HEADS.filter(([id]) => (o.shape ?? 'square') === 'square' || (id !== 'hood' && id !== 'pediment')), o.head ?? 'block') : ''}
  ${o.type === 'window' && (o.shape ?? 'square') === 'square' ? `<label class="bd-check check"><input type="checkbox" name="opShutters"${o.shutters ? ' checked' : ''}><span>Shutters</span></label>` : ''}
  ${o.shutters ? `<label class="bd-check check"><input type="checkbox" name="opShut"${o.shut ? ' checked' : ''}><span>Shutters closed</span></label>` + choice('opShutterStyle', 'Shutters', SHUTTER_STYLES, o.shutterStyle ?? DRESSING_DEFAULTS.shutterStyle) + choice('opShutterColour', 'Colour of the shutters', SHUTTER_PAINTS, o.shutterColour ?? DRESSING_DEFAULTS.shutterColour) : ''}
  ${o.type === 'window' ? `<label class="bd-check check"><input type="checkbox" name="opBoxed"${o.boxed ? ' checked' : ''}><span>Window box</span></label>` : ''}
  ${o.boxed ? choice('opFlowers', 'Plants', BOX_FLOWERS, o.flowers ?? DRESSING_DEFAULTS.flowers) + choice('opBoxColour', 'Colour of the box', paintMenu(PAINTS), o.boxColour ?? DRESSING_DEFAULTS.boxColour) : ''}
  ${o.type === 'door' && !storey ? `<label class="bd-check check"><input type="checkbox" name="step"${o.step ? ' checked' : ''}><span>A step in front</span></label>${o.step ? field('opSteps', 'Steps', o.steps ?? 1, [1, MOST_STEPS], '') : ''}` : ''}
  ${o.type === 'window' ? `<label class="bd-check check"><input type="checkbox" name="counter"${o.counter ? ' checked' : ''}><span>Counter under it</span></label>
  <label class="bd-check check"><input type="checkbox" name="flap"${o.flap ? ' checked' : ''}><span>Flap propped open over it</span></label>
  ${o.flap ? field('flapAngle', 'Flap angle, down from level', o.flapAngle, HATCH.flapAngle, '°') : ''}` : ''}
  <label class="bd-check check"><input type="checkbox" name="opAwning"${o.awning ? ' checked' : ''}><span>Awning over it</span></label>
  ${o.awning ? field('awningOut', 'Awning reaches out', o.awning, AWNING.reach) + choice('awningShape', 'Awning', AWNING_SHAPES, o.awningShape ?? 'sloping') : ''}
  <button type="button" class="sf-btn bd-wide-btn" data-bd-remove="${i}" aria-label="Remove this ${o.type}">${icon('close')}Remove this ${o.type}</button>
</div></details>`,
      );
    const where = building.upper.length ? (storey ? ' of storey ' + (storey + 1) : ' of the ground floor') : '';
    $('.bd-openings').innerHTML = rows.join('') || '<p class="bd-hint hint">No windows or doors in the ' + wall + ' wall' + where + '.</p>';
    drawElevation();
  }
  // The chosen wall as it is seen from outside, its windows and doors to click.
  function drawElevation() {
    if (!isGarage()) return;
    const s = storeyOf(building, storey),
      L = wallLength(s, wall),
      H = s.height;
    const box = (x: number, up: number, w: number, h: number, more: string, title: string) => `<rect ${more} x="${x}" y="${H - up - h}" width="${w}" height="${h}"><title>${title}</title></rect>`;
    const doors = wall === 'front' && !storey ? garageDoors(building).map((d) => box(d.x, 0, d.width, d.height, 'class="door"', 'The garage door')) : [];
    const holes = s.openings
      .map((o: Edited, i: number) => [o, i])
      .filter(([o]: [Edited, number]) => o.wall === wall)
      .map(([o, i]: [Edited, number]) => box(o.at - o.width / 2, o.type === 'door' ? 0 : o.sill, o.width, o.height, `class="o${i === openOp ? ' on' : ''}" data-bd-op="${i}"`, (o.type === 'door' ? 'Door' : 'Window') + ' ' + fmt(o.width) + ' × ' + fmt(o.height) + ' mm'));
    $('[data-bd-elev]').innerHTML = `<svg viewBox="-2 -2 ${L + 4} ${H + 4}" role="img" aria-label="The ${wall} wall from outside"><rect class="wall" width="${L}" height="${H}"/>${doors.join('')}${holes.join('')}</svg>`;
  }
  // One window's or door's settings open at a time.
  function openOpening(i: number | null) {
    openOp = i;
    for (const d of form.querySelectorAll<HTMLDetailsElement>('[data-bd-hole]')) d.open = Number(d.dataset.bdHole) === i;
    drawElevation();
  }
  // Whether the chosen storey is open, and its waist wall.
  function openOf() {
    const e = form.elements;
    const s = storeyOf(building, storey);
    const num = (el: HTMLInputElement | undefined, was: number) => (el ? (el.value === '' ? NaN : Number(el.value)) : was);
    return {
      open: e.stOpen ? e.stOpen.checked : s.open,
      waist: num(e.stWaist, s.waist),
      panes: num(e.stPanes, s.panes),
      lean: num(e.stLean, s.lean),
      plinth: num(e.stPlinth, s.plinth),
      cornice: num(e.stCornice, s.cornice),
      pilasters: num(e.stPilasters, s.pilasters),
      panels: e.stPanels ? e.stPanels.checked : s.panels,
      wallStyle: e.stWallStyle ? e.stWallStyle.value : s.wallStyle,
      ...readFinish(form, 'fw', s, FOUR),
      patches: readPatches(),
      brickBands: readBrickBands(e, s.brickBands ?? []),
      adverts: readAdverts(e, s.adverts ?? []),
    };
  }
  function readForm(): Edited {
    return withThicknessOf(readKindForm());
  }
  // The strips are of the storey or the part chosen, in every kind of building with walls.
  const trimLevel = () => (isSections() ? section : storey);
  let trimsDrawn = '', trimsFor = -1, trimsPlaced = '';
  function drawTrims() {
    if (!isGarage() && !isFootprint() && !isSections()) return;
    const now = trimSignature(building, trimLevel());
    if (now === trimsDrawn) return;
    // Only typed into: the fields say it already, and keep the cursor.
    const list = trimsOf(building, trimLevel()), placed = [building.kind, trimLevel(), ...list.map((q) => q.place)].join();
    trimsDrawn = now;
    if (placed === trimsPlaced && JSON.stringify(readTrims(form.elements, list)) === JSON.stringify(list)) return;
    trimsPlaced = placed;
    trimsFor = trimLevel();
    const held = document.activeElement?.closest('.bd-trims') ? (document.activeElement as HTMLInputElement).name : '';
    $('.bd-trims').innerHTML = trimRows(fieldHelp, building, trimLevel());
    if (held) form.elements[held]?.focus();
  }
  function readKindForm(): Edited {
    let next = readOwnForm();
    if (isShaped() && breaksFor === building.kind + trimLevel() && breaksNow().length) next = withDamage(next, trimLevel(), readShellBreaks(form.elements, breaksNow() as ShellBreak[]));
    return trimsFor === trimLevel() && (isGarage() || isFootprint() || isSections()) && trimsOf(building, trimsFor).length ? withTrims(next, trimsFor, readTrims(form.elements, trimsOf(building, trimsFor))) : next;
  }
  async function changeTrims(change: (b: Edited) => Edited) {
    try {
      building = change(readForm());
    } catch (err) {
      showError((err as Error).message);
      return;
    }
    drawTrims();
    await rebuild(building);
  }
  function readOwnForm(): Edited {
    if (isSections()) return { ...readSectionFields(form, building, section), ...readShellDetail() };
    if (isFootprint()) return readFootprint();
    if (isStand()) return readStand();
    if (isGantry()) return readGantry();
    if (isPits()) return readPits();
    if (isMarshal()) return readMarshal();
    if (isFlag()) return readFlag();
    if (isBillboard()) return readBillboard();
    if (isSwitchback()) return readSwitchback();
    if (isBench()) return readBench();
    if (isProps()) return readProps();
    if (isFitTest()) return { kind: 'fittest', play: form.elements.ftPlay.value === '' ? NaN : Number(form.elements.ftPlay.value) };
    if (isTyre()) return readTyre();
    if (isPicnic()) return readPicnic();
    if (isCanopy()) return readCanopy();
    if (isDeck()) return readDeck();
    if (isPlatform()) return readPlatform();
    if (isWalkway()) return readWalkway();
    if (isBays()) return readBays();
    if (isRally()) return readRally();
    const e = form.elements;
    const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
    const openings = storeyOf(building, storey).openings.map((o: Edited, i: number) => {
      const row = form.querySelector('[data-bd-hole="' + i + '"]');
      if (!row) return o;
      // A field of the row: one it may not have is looked for first.
      const get = (n: string) => row.querySelector('[name="' + n + '"]') as HTMLInputElement;
      return {
        ...o,
        at: num(get('at')),
        width: num(get('opWidth')),
        height: num(get('opHeight')),
        ...(o.type === 'window' && { sill: num(get('sill')), counter: get('counter').checked, flap: get('flap').checked, ...(get('flapAngle') && { flapAngle: num(get('flapAngle')) }), ...(get('across') && { across: num(get('across')), up: num(get('up')) }) }),
        ...(o.type === 'door' && get('step') && { step: get('step').checked }),
        ...(get('opSteps') && { steps: num(get('opSteps')) }),
        ...(get('opHandle') && { handle: get('opHandle').value }),
        // Without a frame, or a window set back, there is nothing for several to stand in.
        ...(get('opGroup') && { group: get('frame').checked || (get('opSash') && get('opSash').value !== 'none') ? num(get('opGroup')) : 1 }),
        frame: get('frame').checked,
        awning: get('opAwning').checked ? (get('awningOut') ? num(get('awningOut')) : AWNING.usual) : 0,
        ...(get('awningShape') && { awningShape: get('awningShape').value }),
        ...(get('opShutters') && { shutters: get('opShutters').checked, shut: get('opShutters').checked && !!get('opShut')?.checked }),
        ...(get('opShutterStyle') && { shutterStyle: get('opShutterStyle').value, shutterColour: get('opShutterColour').value }),
        ...(get('opBoxed') && { boxed: get('opBoxed').checked }),
        ...(get('opFlowers') && { flowers: get('opFlowers').value, boxColour: get('opBoxColour').value }),
        ...(get('opSash') && { sash: get('opSash').value }),
        ...(get('opHead') && { head: get('opHead').value }),
        state: get('opState').value,
        ...(get('opFill') && { stateFill: get('opFill').value }),
        ...(get('opPattern') && { statePattern: num(get('opPattern')) }),
      };
    });
    const lettering = (storeyOf(building, storey).lettering ?? []).map((l: Edited, i: number) => {
      const row = form.querySelector('[data-lt="' + i + '"]');
      if (!row) return l;
      const get = (n: string) => row.querySelector('[name="' + n + '"]') as HTMLInputElement;
      return { ...l, text: get('ltText').value, height: num(get('ltHeight')), at: num(get('ltAt')), up: num(get('ltUp')), cut: get('ltCut').checked };
    });
    const upper = storey
      ? { ...readFloors(), width: num(e.upWidth), depth: num(e.upDepth), x: num(e.upX), y: num(e.upY), height: num(e.upHeight), balcony: num(e.upBalcony), balconyAll: e.upBalconyAll.checked, railing: e.upRailing.checked, openings, lettering, ...openOf() }
      : { ...readFloors(), openings, lettering, ...openOf() };
    const rooms = building.rooms && { along: building.rooms.along, sizes: building.rooms.sizes.map((_: Edited, i: number) => num(e['room-' + i])) };
    return keepFloors(building, {
      ...withStorey(building, storey, upper),
      rooms,
      width: num(e.width),
      depth: num(e.depth),
      height: num(e.height),
      doorWidth: num(e.doorWidth),
      doorHeight: num(e.doorHeight),
      baseHeight: num(e.baseHeight),
      pitch: num(e.pitch),
      teeth: num(e.teeth),
      rise: num(e.rise),
      lowerPitch: num(e.lowerPitch),
      breakAt: num(e.breakAt),
      props: readBuildingProps(),
      leaveOut: ['roof', 'front', 'back', 'left', 'right'].filter((k) => e['leave-' + k]?.checked),
      joined: JOINED_SIDES.map(([k]) => k).filter((k) => e['joined-' + k].checked),
      climbers: readClimbers(e, building.climbers ?? []),
      steel: readSteel(),
      roofDamage: readRoofDamage(),
      unfinished: readSite(e),
      lift: readLift(e),
      backdrop: building.backdrop ?? null,
      partitions: readPartitions(),
      stairs: readStairs(),
      gableFront: e.gableStepped?.checked ? 'stepped' : 'none',
      gableSteps: num(e.gableSteps),
      damage: (building.damage ?? []).map((d: Edited, i: number) => {
        if (!e['br-wall-' + i]) return d;
        const size = { wall: e['br-wall-' + i].value, at: num(e['br-at-' + i]), width: num(e['br-w-' + i]), depth: num(e['br-d-' + i]) },
          kind = e['br-kind-' + i].value, edge = e['br-edge-' + i].value;
        if (edge === 'old' && kind === 'top') return size;
        return { ...size, kind, ...(kind !== 'top' && { storey: Number(e['br-storey-' + i].value), above: num(e['br-above-' + i]) }), edge: edge === 'old' ? 'ragged' : edge, skin: num(e['br-skin-' + i]), rubble: num(e['br-rubble-' + i]), number: num(e['br-number-' + i]) };
      }),
      extras: (building.extras ?? []).map((x: Edited, i: number) => (e['ex-' + i + '-type'] ? { type: x.type, ...Object.fromEntries(EXTRA_FIELDS[x.type as ExtraType].map((f) => [f.key, 'range' in f ? num(e['ex-' + i + '-' + f.key]) : e['ex-' + i + '-' + f.key].value])) } : x)),
      dormers: (building.dormers ?? []).map((d: Edited, i: number) => (e['dormer-x-' + i] ? { x: num(e['dormer-x-' + i]), y: num(e['dormer-y-' + i]), width: num(e['dormer-w-' + i]), height: num(e['dormer-h-' + i]), sash: e['dormer-s-' + i].value } : d)),
      overhangFront: num(e.overhangFront),
      overhangBack: num(e.overhangBack),
      overhangLeft: num(e.overhangLeft),
      overhangRight: num(e.overhangRight),
      textureScale: num(e.textureScale),
      textureJoint: num(e.textureJoint),
      textureDepth: num(e.textureDepth),
      textureRelief: num(e.textureRelief),
      edgeRound: num(e.edgeRound),
      play: num(e.play),
      door: e.door.value,
      container: e.container.value,
      ridge: e.ridge.value,
      rises: e.rises.value,
      braces: e.braces.checked,
      roofLip: e.roofLip.value,
      floorTexture: e.floorTexture.value,
      wear: num(e.wear),
      roofRailing: e.roofRailing.checked,
      numbers: e.numbers.checked,
      firstNumber: num(e.firstNumber),
      sign: e.sign.value,
      railingStyle: e.railingStyle.value,
      access: e.access.value,
      accessWall: e.accessWall.value,
      accessAt: num(e.accessAt),
      accessTo: e.accessTo.value,
      openStairs: e.openStairs.checked,
      standType: e.standType.value,
      standHeight: num(e.standHeight),
      standSize: readStandSize(num(e.standSize)),
      standShape: e.standShape.value,
      standTaper: num(e.standTaper),
      standLattice: e.standLattice.value,
      standSpread: ['tower', 'frames'].includes(e.standType.value) && e.standLattice.value !== 'classic' ? num(e.standSpread) : 0,
      standMaterial: e.standMaterial.value,
      standBraces: e.standType.value === 'legs' && e.standBraces.checked,
      arch: building.roof === 'flat' ? num(e.arch) : 0,
      chimney: e.hasChimney.checked
        ? building.chimney && e.chimneyX
          ? { x: num(e.chimneyX), y: num(e.chimneyY), width: num(e.chimneyWidth), depth: num(e.chimneyDepth), height: num(e.chimneyHeight), ...(e.chimneyBrick.checked && { brick: true }), ...(num(e.chimneyPots) !== 0 && { pots: num(e.chimneyPots) }) }
          : { x: Math.round(topOf(building).width * 0.7), y: Math.round(topOf(building).depth * 0.6), width: 12, depth: 10, height: 15 }
        : null,
      rooflights: (building.rooflights ?? []).map((l: Edited, i: number) => (e['light-x-' + i] ? { x: num(e['light-x-' + i]), y: num(e['light-y-' + i]), width: num(e['light-w-' + i]), depth: num(e['light-d-' + i]), bars: num(e['light-b-' + i]) } : l)),
      gutters: e.gutters.checked,
      quoins: e.quoins.checked,
      bands: e.bands.checked,
      ridgeTiles: e.ridgeTiles.checked,
      gableStones: e.gableStones.checked,
      felt: e.felt.checked,
      corniceStyle: e.corniceStyle.value,
      downpipes: e.gutters.checked ? e.downpipes.value : 'none',
      signWidth: num(e.signWidth),
      signHeight: num(e.signHeight),
      signText: e.signText.value,
      signCut: e.signCut.checked,
      cuts: readCuts(building),
      ...readRoofTrim(e, building.upper.length > 0),
    });
  }
  function message(text?: string | null) {
    const box = $('.bd-message');
    box.textContent = text ?? '';
    box.hidden = !text;
  }
  function showError(text?: string | null) {
    const box = $('.bd-error');
    box.textContent = text ?? '';
    box.hidden = !text;
  }
  // How many plates the kit takes with the colours sorted, worked out again when something of it changes.
  let platesFor: unknown[] = [];
  function countPlates() {
    const most = savedPlateColours(), bed = plate(), now = [parts, sizes, JSON.stringify([colours, bed, most])];
    if (now.every((v, i) => v === platesFor[i])) return;
    platesFor = now;
    const tints = partColours(colours, parts);
    // A row has a kit for each house, with plates of its own.
    $('[data-bd-plate-count]').textContent = isRow() ? '' : plateCount(parts.filter((p) => sizes[p.id]).map((p) => ({ size: sizes[p.id], colour: tints.get(p.id) })), bed, most);
  }
  function sync() {
    if (tab === 'print') countPlates();
    $<HTMLButtonElement>('[data-bd="undo"]').disabled = !history.canUndo;
    $<HTMLButtonElement>('[data-bd="redo"]').disabled = !history.canRedo;
    $<HTMLButtonElement>('[data-bd="save"]').disabled = buildingBusy || invalid;
    $<HTMLButtonElement>('[data-bd="export"]').disabled = buildingBusy || invalid;
    $('[data-bd-view="draw"]').hidden = !isGarage() && !isFootprint() && !isSections();
    if (view === 'draw' && !isGarage() && !isFootprint() && !isSections()) view = 'model';
    if (isGarage() || isFootprint() || isSections()) {
      const walls = editWalls(building, isSections() ? section : isGarage() ? storey : 0);
      if (!walls.some(w => w.id === wall)) wall = walls[0].id;
      canvas.render();
      drawTrims();
      if (isShaped() && breaksDrawn() !== drawnBreaks) drawBreaches();
    }
    $('.bd-canvas').hidden = view !== 'draw';
    if (isGarage() || isFootprint() || isSections() || isPits() || isBays()) {
      // Each kind its own details, and those its roof can have.
      showRoofTrim(form, building);
      for (const el of host.querySelectorAll<HTMLElement>('[data-bd-detail-for]')) el.hidden = !el.dataset.bdDetailFor!.split(' ').includes(building.kind ?? 'garage');
      if (isPits() || isBays()) for (const key of ['ridgeTiles', 'gableStones', 'felt']) form.elements[key].closest('label')!.hidden = true;
      else if (!isGarage()) {
        const roofs: string[] = isSections() ? building.sections.map((s: Edited) => s.roofType) : [building.roofShape];
        const row = (key: string) => form.elements[key].closest('label') as HTMLElement;
        row('gableStones').hidden = true;
        row('ridgeTiles').hidden = !roofs.some((r) => r === 'hip' || r === 'gable');
        row('felt').hidden = !roofs.includes('flat');
        row('shellRoofTexture').hidden = roofs.every((r) => r === 'flat' || r === 'dome');
      }
    }
    $('[data-bd-name]').textContent = name || 'Building';
    $('[data-bd-colours]').hidden = isRow(); // each house has its own
    $('[data-row-bar]').hidden = !inRow;
    if (inRow) $('[data-row-of]').textContent = 'House ' + (inRow.i + 1) + ' of ' + inRow.row.houses.length + ' in ' + inRow.name;
    $<HTMLSelectElement>('[data-bd-scale]').disabled = !!inRow;
    // Its place in the row says where its neighbours are; a side against one has no overhang.
    $('[data-bd-joined]').hidden = !!inRow;
    for (const [k, over] of [['left', 'overhangLeft'], ['right', 'overhangRight'], ['back', 'overhangBack']]) form.elements[over].closest('label')!.hidden = isGarage() && (!!building.joined?.includes(k) || building.backdrop?.side === k);
    // The houses of a row are made shallow all together, with Fronts only.
    $('[data-bd-card="backdrop"]').classList.toggle('bd-in-row', !!inRow);
    showView();
    if (isSections()) {
      for (const button of host.querySelectorAll<HTMLElement>('[data-bd-section]')) button.textContent = building.sections[Number(button.dataset.bdSection)]?.name ?? '';
      const roof = building.sections[section].roofType;
      for (const [key, visible] of [['pitch', roof !== 'flat'], ['ridge', roof === 'gable'], ['rises', roof === 'slope']]) form.elements['cs-' + key].closest('label')!.hidden = !visible;
    }
    else if (isFootprint()) {
      // Its walls follow its shape: a new shape, their fields drawn afresh.
      const walls = fpWalls(building);
      if (form.querySelectorAll('[name^="ff-wall-"]').length !== walls.length || $('[data-bd-fp-storeys]').children.length !== building.upper.length + 1) drawFpStoreys();
      if (courtSignature(building) !== courtRows) drawFpCourts();
      for (const key of ['width', 'depth', 'wing']) form.elements['fp-' + key].disabled = building.shape === 'custom';
      form.elements['fp-wing'].closest('label')!.hidden = !['L', 'U', 'T'].includes(building.shape);
      form.elements['fp-sides'].closest('label')!.hidden = building.shape !== 'round';
      form.elements['fp-pitch'].closest('label')!.hidden = !['hip', 'sawtooth'].includes(building.roofShape);
      form.elements.fpLevelRidges.closest('label')!.hidden = building.roofShape !== 'hip';
      form.elements.fpLevelRidges.checked = building.levelRidges !== false;
      form.elements['fp-teeth'].closest('label')!.hidden = building.roofShape !== 'sawtooth';
      form.elements['fp-domeRise'].closest('label')!.hidden = building.roofShape !== 'dome';
      for (const n of ['fpDomeStyle', 'fpLantern']) form.elements[n].closest('label')!.hidden = building.roofShape !== 'dome';
      for (const n of ['fpCrown', 'fpRoofText']) form.elements[n].closest('label')!.hidden = building.roofShape !== 'flat';
      fillFpRoof(building);
      form.elements.fpRoofShape.value = building.roofShape;
      form.elements.fpShape.value = building.shape;
      if (building.shape === 'custom') for (const key of ['width', 'depth']) form.elements['fp-' + key].value = building[key];
    }
    else if (isStand()) drawStand();
    else if (isGantry()) drawGantry();
    else if (isPits()) drawPits();
    else if (isMarshal()) drawMarshal();
    else if (isFlag()) drawFlag();
    else if (isBillboard()) drawBillboard();
    else if (isSwitchback()) drawSwitchback();
    else if (isTyre()) drawTyre();
    else if (isProps()) drawPegs();
    else if (isPicnic()) {
      // Nothing of its own to redraw: its card is all fields.
    }
    else if (isCanopy()) drawCanopy();
    else if (isDeck()) drawDeck();
    else if (isBench()) {
      // Nothing of its own to redraw: its card is all fields.
    }
    else if (isProps()) {
      // Its rows are drawn when it is filled, and when a prop comes or goes.
    }
    else if (isFitTest()) $('[data-bd-fit-tries]').textContent = 'Its three grooves: ' + fitClearances(building).join(', ') + ' mm each side.';
    else if (isPlatform()) drawPlatform();
    else if (isWalkway()) drawWalkway();
    else if (isBays()) drawBays();
    else if (isRow()) rowPanel.draw();
    else if (isRally()) {
      // Nothing of its own to redraw: its card is all fields.
    }
    else {
      for (const b of host.querySelectorAll<HTMLElement>('[data-bd-roof]')) b.setAttribute('aria-pressed', String(b.dataset.bdRoof === building.roof));
      // The fittings' fields as the building has them: redrawn only when one comes or goes, not while typing.
      const fits = [!!building.chimney, building.rooflights?.length ?? 0, building.dormers?.length ?? 0, building.gutters, building.roof, building.extras?.map((x: Extra) => [x.type, ...idleFields(x)])].join();
      if (fits !== fitted2) {
        fitted2 = fits;
        drawFittings();
      }
      $('[data-bd-steel-inside]').hidden = !building.steel?.inside;
      $('[data-bd-steel-size]').hidden = !building.steel;
      for (const el of form.querySelectorAll<HTMLElement>('[data-bd-rd]')) el.hidden = !damageOn(el.dataset.bdRd);
      showSite(form, building);
      showLift(form, building);
      showBackdrop(form, building);
      for (const b of form.querySelectorAll<HTMLElement>('[data-bd-roof-damage]')) if (b.dataset.bdRoofDamage !== 'none') b.setAttribute('aria-pressed', String(damageOn(b.dataset.bdRoofDamage)));
      $('[data-bd-sign-size]').hidden = building.sign === 'none';
      $('[data-bd-stand-size]').hidden = building.standType === 'none';
      $('[data-bd-column]').hidden = building.standType !== 'column';
      $('[data-bd-legs]').hidden = building.standType !== 'legs';
      $('[data-bd-lattice]').hidden = building.standType !== 'tower' && building.standType !== 'frames';
      $('[data-bd-spread]').hidden = building.standLattice === 'classic';
      $('[data-bd-stand-made]').hidden = building.standType === 'column';
      $('[data-bd-stand-sized]').hidden = building.standType === 'frames';
      $('[data-bd-access]').hidden = building.access === 'none';
      $('[data-bd-open-stairs]').hidden = building.access !== 'stairs';
      // Open or closed, the storey's panel shows its waist wall or not.
      if (!!form.elements.stWaist !== !!storeyOf(building, storey)?.open) drawStoreys();
      for (const el of host.querySelectorAll<HTMLElement>('[data-bd-for]')) el.hidden = !el.dataset.bdFor!.split(' ').includes(building.roof);
      drawElevation();
      // The finish fields are filled with the storey (drawStoreys), not while typing.
      if (breaksDrawn() !== drawnBreaks) drawBreaches();
      markPatches();
      for (const b of host.querySelectorAll<HTMLElement>('[data-bd-roof-texture]')) b.setAttribute('aria-pressed', String(b.dataset.bdRoofTexture === building.roofTexture));
      $('[data-bd-roof-texture-box]').hidden = building.roof === 'flat';
      for (const b of host.querySelectorAll<HTMLElement>('[data-bd-roof-texture]')) b.hidden = building.roof === 'vault' && !['plain', 'metal'].includes(b.dataset.bdRoofTexture!);
      if (!invalid) drawFloors();
      const textured = [building, ...building.upper].some((s: Edited) => isTextured(s) || !['', 'plain'].includes(s.floorTexture) || Object.values(s.floorTextures).some((t) => t !== 'plain'));
      $('[data-bd-texture-size]').hidden = !textured && (building.roof === 'flat' || building.roofTexture === 'plain');
    }
    // The parts as built (a part cut to fit the plate is in pieces), or as
    // planned while the first build is under way.
    const list = parts.length ? parts.map(({ id, name, role }) => ({ id, name, role })) : buildingLayout(building).parts;
    const bed = plate();
    const fits = (p: Edited) => !sizes[p.id] || fitsPlate(sizes[p.id], bed);
    const big = list.filter((p) => !fits(p));
    const pill = $('[data-bd-fit]'),
      over = big.length + (big.length === 1 ? ' part is' : ' parts are') + ' larger than your plate';
    pill.textContent = big.length ? over : 'Fits your plate';
    pill.title = 'Your plate is ' + fmt(bed.width) + ' × ' + fmt(bed.depth) + ' mm';
    pill.classList.toggle('warn', big.length > 0);
    $('[data-bd-chk]').textContent = pill.textContent;
    $('.bd-chk').classList.toggle('warn', big.length > 0);
    $('[data-bd-fits]').textContent = big.length ? over + ' of ' + fmt(bed.width) + ' × ' + fmt(bed.depth) + ' mm: ' + big.map((p) => p.name).join(', ') + '.' : 'Every part fits your plate of ' + fmt(bed.width) + ' × ' + fmt(bed.depth) + ' mm.';
    $('[data-bd-part-count]').textContent = String(list.length);
    drawParts(list, new Set(big.map((p) => p.id)));
    const grams = (parts.reduce((sum, p) => sum + p.volume, 0) / 1000) * density();
    $('[data-bd-chips]').textContent = list.length + (list.length === 1 ? ' part' : ' parts') + ' · no supports' + (parts.length ? ' · about ' + Math.round(grams) + ' g' : '');
    const size = tableText();
    $('[data-bd-size]').textContent = '1:' + (building.scale ?? BASE_SCALE) + (size && ' · ' + size);
    const top = parts.length ? Math.round(Math.max(...parts.map((p) => p.bounds?.max[2] ?? 0))) : 0;
    $('[data-bd-table]').innerHTML = (size && '<b>' + size + '</b> on the table') + (top ? '<span>' + top + ' mm high</span>' : '');
    syncTabs();
    syncFriendlyControls(form);
    syncTextures(form);
    showWear(form);
    drawPlates(list, bed);
    drawCheck(list);
  }
  const tableText = () => {
    try {
      const { width, depth } = tableSize(building);
      return fmt(Math.round(width)) + ' × ' + fmt(Math.round(depth)) + ' mm';
    } catch {
      return ''; // not a whole building yet
    }
  };
  // The model, its parts on the plate or the drawing, and what each has over it.
  function showView() {
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-view]')) b.setAttribute('aria-pressed', String(b.dataset.bdView === (view === 'model' && apart ? 'apart' : view)));
    $('.bd-model').hidden = $('[data-bd-viewbar]').hidden = $('[data-bd-viewtools]').hidden = $('[data-bd-help]').hidden = view !== 'model';
    $('.bd-plates').hidden = view !== 'plate';
    $('.bd-apart').hidden = !apart;
    $<HTMLInputElement>('[name="apart"]').value = String(Math.round(apart * 100));
    $('[data-bd-help]').textContent = apart || !(isGarage() || isFootprint() || isSections()) ? 'Click any part to change it' : 'Click a wall, the roof or a door to change it';
    if (view !== 'model') $('[data-bd-tip]').hidden = true;
  }
  // The parts in their groups, those the same on one line, each with its picture.
  let partsDrawn = '';
  const pictures = new Map<string, string>();
  const partSize = (id: string) => (sizes[id] ? sizes[id].map((v) => fmt(v)).join(' × ') + ' mm' : '…');
  // A props kit is one group: every part of it is a prop's.
  const linesOf = (list: { id: string; name: string; role?: string }[]) => isRow() ? rowGroups(list, partSize) : partGroups(list, partSize, building.kind === 'props' ? 'Props' : undefined);
  function drawParts(list: { id: string; name: string; role: string }[], big: Set<string>) {
    const eye = (ids: string[], what: string) => {
      const off = ids.every((id) => hiddenParts.has(id));
      return `<button type="button" class="bd-eye${off ? ' off' : ''}" data-bd-eye="${esc(ids.join(' '))}" aria-pressed="${off}" title="${off ? 'Show' : 'Hide'}" aria-label="${off ? 'Show' : 'Hide'} ${esc(what)}">${glyph(off ? EYE_OFF : EYE)}</button>`;
    };
    const flagged = new Set((checked && checked.key === checkKey() ? checked.found : []).map((p) => p.id));
    const chosen = new Set([selected, ...peers]);
    const html = linesOf(list)
      .map(({ title, lines }) => {
        const ids = lines.flatMap((l) => l.ids),
          closed = shut.has('parts:' + title);
        return `<section class="bd-group"><h3><button type="button" data-bd-group="${esc(title)}" aria-expanded="${!closed}">${icon('down')}${esc(title)} <small>${ids.length}</small></button>${eye(ids, title.toLowerCase())}</h3>${
          closed
            ? ''
            : lines
                .map(
                  (l) => `<div class="bd-line${l.ids.some((id) => chosen.has(id)) ? ' active' : ''}${l.ids.every((id) => hiddenParts.has(id)) ? ' off' : ''}"><button type="button" class="bd-part${l.ids.some((id) => big.has(id)) ? ' big' : ''}${l.ids.some((id) => flagged.has(id)) ? ' flagged' : ''}" data-bd-part="${esc(l.ids[0])}" data-bd-ids="${esc(l.ids.join(' '))}"${l.ids.length > 1 ? ` title="${esc(l.ids.map((id) => list.find((p) => p.id === id)!.name).join('\n'))}"` : ''}><span class="bd-pic" data-bd-pic="${esc(l.ids[0])}">${pictureOf(l.ids[0])}</span><span><b>${esc(l.name)}${l.ids.length > 1 ? ' <small>× ' + l.ids.length + '</small>' : ''}</b><small>${partSize(l.ids[0])}</small></span></button>${eye(l.ids, l.name)}</div>`,
                )
                .join('')
        }</section>`;
      })
      .join('');
    $('[data-bd-showall]').hidden = !hiddenParts.size;
    if (html === partsDrawn) return;
    partsDrawn = html;
    const box = $('.bd-parts'),
      was = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : null;
    box.innerHTML = html;
    if (was) for (const b of box.querySelectorAll<HTMLElement>('button')) if ((was.bdEye && b.dataset.bdEye === was.bdEye) || (was.bdPart && b.dataset.bdPart === was.bdPart) || (was.bdGroup && b.dataset.bdGroup === was.bdGroup)) b.focus({ preventScroll: true });
  }
  const pictureOf = (id: string) => (pictures.has(id) ? `<img src="${pictures.get(id)}" alt="">` : '');
  // The pictures of the list, drawn a few at a time once the parts are built.
  let artist: ReturnType<typeof createPartPictures> | undefined,
    drawing = 0;
  function drawPictures() {
    artist ??= createPartPictures();
    const mine = ++drawing,
      kit = parts,
      colour = buildingPaint(colours, kit);
    if (!artist || !kit.length) return;
    const tone = (id: string) => colour(kit.find((p) => p.id === id)!)?.face ?? 0xa9adb3;
    const lines = linesOf(kit).flatMap((g) => g.lines.map((l) => l.ids[0]));
    const byId = new Map(kit.map((p) => [p.id, p]));
    let whole = false;
    const next = () => {
      if (mine !== drawing) return;
      if (!whole) $('[data-bd-current]').innerHTML = '<img src="' + artist!.draw(kit, tone) + '" alt="">';
      whole = true;
      const until = performance.now() + 12;
      while (lines.length && performance.now() < until) {
        const p = byId.get(lines.shift()!)!;
        pictures.set(p.id, artist!.draw([p], tone, { left: /(^|-)left/.test(p.id), back: /(^|-)back/.test(p.id) }));
        const box = host.querySelector<HTMLElement>('[data-bd-pic="' + CSS.escape(p.id) + '"]');
        if (box) box.innerHTML = pictureOf(p.id);
      }
      if (lines.length) return void requestAnimationFrame(next);
      partsDrawn = ''; // the list as last drawn has older pictures
    };
    requestAnimationFrame(next);
  }
  // The sections: each setting is on one of them, and only those with something for this building are offered.
  function syncTabs() {
    vary.draw(building);
    const live = new Set<string>();
    for (const box of form.querySelectorAll<HTMLElement>('[data-bd-tab]')) {
      const used = box.hasAttribute('data-bd-always') || [...box.querySelectorAll('input, select, button')].some((el) => !el.closest('[hidden], [data-pick-for]'));
      box.classList.toggle('bd-empty', !used);
      if (used) live.add(box.dataset.bdTab!);
    }
    if (!live.has(tab)) tab = TABS.find(([id]) => live.has(id))?.[0] ?? 'size';
    for (const box of form.querySelectorAll<HTMLElement>('[data-bd-tab]')) box.classList.toggle('bd-elsewhere', box.dataset.bdTab !== tab);
    for (const b of host.querySelectorAll<HTMLElement>('[data-bd-go]')) {
      b.hidden = !live.has(b.dataset.bdGo!);
      b.setAttribute('aria-pressed', String(b.dataset.bdGo === tab));
    }
    // Only what has walls and floors has storeys.
    const plain = !(isGarage() || isFootprint());
    const [, full, path] = TABS.find(([id]) => id === tab)!,
      size = isRow() ? 'The row' : 'Size',
      title = tab === 'size' && plain ? size : full;
    host.querySelector('[data-bd-go="size"] span')!.textContent = plain ? size : TABS[0][1];
    if ($('[data-bd-tab-title]').textContent !== title) $('[data-bd-tab-title]').innerHTML = glyph(path) + title;
    // What the settings are about: the part chosen, a wall, a storey.
    const part = selected && parts.find((p) => p.id === selected),
      n = peers.length + 1;
    $('[data-bd-chosen]').textContent = part ? (peers.length ? partGroups(parts.filter((p) => p.id === selected || peers.includes(p.id)), () => '')[0].lines[0].name : part.name) : 'Whole building';
    $('[data-bd-chosen-size]').textContent = part ? (n > 1 ? n + ' parts, ' : '') + partSize(part.id) : 'Click a part to go straight to its settings.';
    $('[data-bd-done]').hidden = $('[data-bd-only]').hidden = !part;
    const walls = isGarage() && (tab === 'walls' || tab === 'open');
    const row = $('[data-bd-walls-row]');
    row.hidden = !walls;
    if (walls) {
      const now = tab === 'walls' && allWalls ? 'all' : wall;
      row.innerHTML = `<div class="pick pick-words" role="group" aria-label="Wall">${[...(tab === 'walls' ? [['all', 'All walls']] : []), ...['front', 'right', 'back', 'left'].map((w) => [w, WALL_NAMES[w as keyof typeof WALL_NAMES]])].map(([id, label]) => `<button type="button" data-bd-wall="${id}" aria-pressed="${id === now}">${label}</button>`).join('')}</div>`;
    }
    const byStorey = ['size', 'walls', 'open'].includes(tab);
    const many = !!building.upper?.length;
    $('[data-bd-storeys]').hidden = !(isGarage() && byStorey && many);
    $('[data-bd-fp-storeys]').hidden = !(isFootprint() && byStorey && many);
    $('[data-bd-add-storey]').hidden = !(isGarage() && byStorey && building.upper.length < MAX_UPPER);
    $('[data-bd-fp-add-storey]').hidden = !(isFootprint() && byStorey && building.upper.length < FLOORS.most);
    // The walls' material: of them all, or of the wall chosen.
    const own = !allWalls && isGarage(),
      made = isSections() ? building.sections[section] : building.upper ? storeyOf(building, storey) : building;
    for (const b of form.querySelectorAll<HTMLElement>('[data-bd-wall-texture]')) {
      const id = b.dataset.bdWallTexture!;
      b.hidden = !id && !own;
      b.setAttribute('aria-pressed', String(id === (own ? made?.wallTextures?.[wall] ?? '' : made?.wallTexture)));
    }
    const sashes = new Set(windowsOf(building).map((o) => o.sash ?? 'none'));
    for (const b of form.querySelectorAll<HTMLElement>('[data-bd-all-sash]')) b.setAttribute('aria-pressed', String(sashes.size === 1 && sashes.has(b.dataset.bdAllSash)));
    const states = new Set(windowsOf(building).map((o) => o.state ?? 'none'));
    for (const b of form.querySelectorAll<HTMLElement>('[data-bd-all-state]')) b.setAttribute('aria-pressed', String(states.size === 1 && states.has(b.dataset.bdAllState)));
    const styled = form.querySelector<HTMLElement>('[data-bd-card="windowStyle"]')!;
    styled.hidden = !sashes.size || !(isGarage() || isFootprint());
  }
  const windowsOf = (b: Edited): Edited[] => [b, ...(b.upper ?? [])].flatMap((s: Edited) => s.openings ?? []).filter((o: Edited) => o.type === 'window');
  // What the kit is checked for: the building, the plate, the thinnest wall.
  const checkKey = (thinnest = savedThinnest()) => JSON.stringify([building, plate(), thinnest]);
  // The Print check fold: what the last check of this very kit found, or how to run one.
  function drawCheck(list: { id: string; name: string }[]) {
    const thin = $<HTMLInputElement>('[data-bd-thinnest]');
    if (document.activeElement !== thin) thin.value = String(savedThinnest());
    const current = checked && checked.key === checkKey() ? checked : null;
    const names = new Map(list.map((p) => [p.id, p.name]));
    const status = $('[data-bd-check-status]');
    const button = $<HTMLButtonElement>('[data-bd-check]');
    button.disabled = checking || buildingBusy || invalid;
    button.textContent = checking ? 'Checking…' : current ? 'Check again' : 'Check for printing';
    status.textContent = checking
      ? 'Checking each part in layers, as it lies on the plate…'
      : !current
        ? 'Looks for bits narrower than the thinnest wall, islands that start in mid-air, and parts that run into each other.'
        : current.found.length
          ? current.found.length + (current.found.length === 1 ? ' part needs' : ' parts need') + ' a look:'
          : 'Every part should print: nothing narrower than ' + fmt(current.thinnest) + ' mm, nothing that starts in mid-air, no parts that run into each other.';
    status.classList.toggle('warn', !!current?.found.length);
    $('[data-bd-check-list]').innerHTML = (current?.found ?? [])
      .map((p) => '<button type="button" class="bd-pcheck-item" data-bd-part="' + esc(p.id) + '"><b>' + esc(p.name) + '</b><small>' + esc(checkSentences(p, names, current!.thinnest).join(' ')) + '</small></button>')
      .join('');
  }
  async function runCheck() {
    clearTimeout(timer);
    await rebuild(readForm());
    if (buildingBusy || invalid || checking) return;
    const thinnest = savedThinnest(), key = checkKey(thinnest);
    checking = true;
    sync();
    try {
      const found: PartCheck[] = await call('buildingCheck', { building, plate: plate(), thinnest });
      checked = { key, thinnest, found };
    } finally {
      checking = false;
      sync();
    }
  }
  // Every part on a plate of its own, as it lies when printed.
  function drawPlates(list: { id: string; name: string }[], bed: PlateSize) {
    const s = 0.9;
    $('.bd-plates').innerHTML = list
      .filter((p: Edited) => sizes[p.id])
      .map((p: Edited) => {
        const size = sizes[p.id];
        const [x, y] = size[0] <= bed.width - 2 * (bed.margin ?? 0) ? size : [size[1], size[0]];
        const fits = fitsPlate(size, bed);
        return (
          '<button type="button" class="bd-plate' + (fits ? '' : ' big') + (p.id === selected || peers.includes(p.id) ? ' active' : '') + '" data-bd-plate="' + esc(p.id) + '"><svg viewBox="0 0 ' + bed.width * s + ' ' + bed.depth * s +
          '" role="img" aria-label="' + esc(p.name) + ' on the plate"><rect class="bd-bed" width="' + bed.width * s + '" height="' + bed.depth * s + '" rx="6"/>' +
          '<rect class="bd-piece" x="' + ((bed.width - Math.min(x, bed.width)) / 2) * s + '" y="' + ((bed.depth - Math.min(y, bed.depth)) / 2) * s +
          '" width="' + Math.min(x, bed.width) * s + '" height="' + Math.min(y, bed.depth) * s + '" rx="2"/></svg><span><b>' + esc(p.name) +
          '</b><small>' + size.map((v) => fmt(v)).join(' × ') + ' mm' + (fits ? '' : ' · larger than the plate') + '</small></span></button>'
        );
      })
      .join('');
  }
  // The cuts that fit the parts to the plate, each with its range.
  function drawCuts(): Error | null {
    let plan;
    try {
      plan = buildingCuts(building, plate());
    } catch (err) {
      return err as Error;
    }
    const rows = CUT_KEYS.filter((k) => plan[k]?.cuts.length).map((k) => {
      const part = plan[k];
      return `<div class="bd-cut" data-cut-key="${k}"><div class="bd-op-head"><b>${esc(cutLabel(k))}</b><small>${part.cuts.length + 1} pieces</small><span class="bd-grow"></span>${
        building.cuts?.[k] ? `<button type="button" class="bd-link" data-bd-even="${k}">Spread evenly</button>` : ''
      }</div>${part.cuts
        .map(
          (c, i) =>
            `<label class="bd-row field"><span>Cut ${i + 1}<small> ${part.ranges[i][0]}–${part.ranges[i][1]} mm</small></span><span class="bd-input input-wrap"><input type="number" name="cut-${k}-${i}" value="${Math.round(c * 10) / 10}" min="${part.ranges[i][0]}" max="${part.ranges[i][1]}" step="0.5"><small>mm</small></span></label>`,
        )
        .join('')}</div>`;
    });
    $('[data-bd-fitting]').hidden = !rows.length;
    // The same parts with the same number of cuts: set the fields in place,
    // so the one being typed in keeps its cursor.
    const shape = CUT_KEYS.filter((k) => plan[k]?.cuts.length).map((k) => k + plan[k].cuts.length).join();
    const box = $('.bd-cuts');
    if (box.dataset.shape !== shape) {
      box.dataset.shape = shape;
      box.innerHTML = rows.join('');
      return null;
    }
    for (const k of CUT_KEYS)
      plan[k]?.cuts.forEach((c, i) => {
        const el = box.querySelector<HTMLInputElement>('[name="cut-' + k + '-' + i + '"]')!;
        const value = String(Math.round(c * 10) / 10);
        el.defaultValue = value;
        if (document.activeElement !== el) el.value = value;
        el.min = plan[k].ranges[i][0] as unknown as string;
        el.max = plan[k].ranges[i][1] as unknown as string;
        el.closest('label')!.querySelector('span small')!.textContent = ' ' + plan[k].ranges[i][0] + '–' + plan[k].ranges[i][1] + ' mm';
      });
    for (const k of CUT_KEYS) {
      const head = box.querySelector('[data-cut-key="' + k + '"] .bd-op-head');
      if (!head) continue;
      const even = head.querySelector('[data-bd-even]');
      if (building.cuts?.[k] && !even) head.insertAdjacentHTML('beforeend', `<button type="button" class="bd-link" data-bd-even="${k}">Spread evenly</button>`);
      if (!building.cuts?.[k] && even) even.remove();
    }
    return null;
  }
  // The cuts as the form has them: only the parts whose cuts were moved are kept.
  function readCuts(next: Edited) {
    const cuts = { ...(next.cuts ?? {}) };
    for (const box of form.querySelectorAll<HTMLElement>('[data-cut-key]')) {
      const key = box.dataset.cutKey!;
      const values = [...box.querySelectorAll('input')].map((el) => (el.value === '' ? NaN : Number(el.value)));
      const moved = values.some((v, i) => Math.abs(v - Number(box.querySelectorAll('input')[i].defaultValue)) > 1e-9);
      if (moved || cuts[key]) cuts[key] = values;
    }
    return cuts;
  }
  // Takes a building as the page now has it, and builds it.
  // Answers whether it was built; undefined when something newer took its place. Quiet: says nothing when it cannot be.
  async function rebuild(next = readForm(), { record = true, quiet = false, sound = false } = {}): Promise<boolean | undefined> {
    const mine = ++serial;
    // An edit read by a kind's own reader keeps the Thickness card's thicknesses.
    if (next !== building && !('thickness' in next) && next.kind === building.kind) next = withThicknessOf(next);
    invalid = false;
    try {
      next = validateBuilding(rowFrom(next, building));
    } catch (err) {
      if (quiet) return false;
      invalid = true;
      buildingBusy = false;
      message('');
      showError((err as Error).message);
      sync();
      return false;
    }
    const before = building;
    building = next;
    const problem = drawCuts();
    if (problem) {
      building = before;
      if (quiet) return drawCuts(), false;
      invalid = true;
      buildingBusy = false;
      message('');
      showError(problem.message);
      sync();
      return false;
    }
    showError('');
    // The width or depth the rooms make, without redrawing the room fields.
    if (isGarage() && building.rooms) {
      const along = building.rooms.along;
      form.elements[along as string].value = building[along];
      const sum = $('.bd-rooms .bd-hint');
      if (sum) sum.textContent = building.rooms.sizes.map((v: Edited) => fmt(v)).join(' + ') + ' = ' + fmt(building[along]) + ' mm ' + (along === 'width' ? 'wide' : 'deep') + '.';
    }
    buildingBusy = true;
    sync();
    message('Building the parts…');
    try {
      const first = !fitted;
      const made = isRow() ? await rowBuilder.parts(building, plate(), () => mine === serial, (soon, ready) => {
        parts = soon;
        message('Building house ' + (ready + 1) + ' of ' + building.houses.length + '…');
        if (view === 'model' && soon.length) show();
        if (first) fitted = false;
      }) : await call('buildingParts', { building, plate: plate(), ...(sound && { sound }) });
      if (mine !== serial || !made) return undefined;
      buildingBusy = false;
      parts = made;
      sizes = Object.fromEntries(made.map((p: Edited) => [p.id, p.print]));
      message('');
      accepted = structuredClone(building);
      if (record) history.commit(step());
      remember();
      if (view === 'model') show();
      sync();
      drawPictures();
      return true;
    } catch (err) {
      if (mine === serial && quiet) { buildingBusy = false; building = structuredClone(accepted); message(''); return false; }
      if (mine === serial) { buildingBusy = false; invalid = true; building = structuredClone(accepted); fill(building); showError((err as Error).message); message(''); sync(); return false; }
      return undefined;
    }
  }
  function show() {
    if (!viewport) {
      viewport = new Viewport($('.bd-model'), (id, _face, point) => (measuring ? measureAt(point) : choose(id ? [id] : [])));
      viewport.showShadows();
    }
    viewport.resize();
    // New parts are drawn by setParts, in the paint for them.
    // The view's parts are the parts as built, which the paint reads.
    viewport.setPaint(paint() as Paint | null, false);
    viewport.setParts(parts, !fitted);
    fitted = true;
    viewport.setApart(apart);
    // Hidden parts that are no longer in the kit are forgotten.
    const ids = new Set(parts.map((p) => p.id));
    for (const id of hiddenParts) if (!ids.has(id)) hiddenParts.delete(id);
    if (selected && !ids.has(selected)) selected = null;
    peers = selected ? peers.filter((id) => ids.has(id)) : [];
    mark();
    cutaway();
  }
  const mark = () => viewport?.select(selected ?? undefined, hiddenParts, selected ? new Set([selected, ...peers]) : null);
  // The paint the view uses: the building's colours, or none for the role colours.
  let paintFor: ReturnType<typeof buildingPaint> | null = null,
    paintKey = '',
    paintParts: BuiltPart[] | null = null;
  // A new paint for new colours or new parts, so the view draws them again; the same one otherwise.
  function paint() {
    if (!painted) return null;
    const key = JSON.stringify(colours);
    if (key !== paintKey || parts !== paintParts) {
      paintKey = key;
      paintParts = parts;
      paintFor = buildingPaint(colours, parts);
    }
    return paintFor;
  }
  // The Colours card as the colours are.
  function fillColours() {
    const e = form.elements;
    e['col-set'].value = colours.set;
    const auto = colours.walls === null && colours.roof === null;
    e['col-auto'].checked = auto;
    for (const [key] of SURFACES) {
      const v = colours[key];
      const input = e['col-' + key];
      const byTexture = v === null;
      input.hidden = byTexture;
      if (!byTexture) input.value = hexText(v);
      const note = host.querySelector<HTMLElement>(`[data-bd-col-auto="${key}"]`);
      if (note) note.hidden = !byTexture;
    }
  }
  // A wall texture just chosen shows in its own colours: walls and band painted one colour
  // by a set (the white of a pit building) take their textures' instead.
  function showTextures() {
    if (colours.walls === null && colours.band === null) return;
    // One step with the texture, which has just been built.
    setPaint({ ...colours, set: 'custom', walls: null, band: null }, false);
    history.amend(step(), (now) => JSON.stringify(now.building) === JSON.stringify(building));
  }
  /** `record`: as a step of its own to go back to. */
  function setPaint(next: unknown, record = true) {
    // How old it was made is known whatever it is painted.
    colours = checkColours({ ...(next as object), aged: colours.aged });
    if (record) history.commit({ ...step(), building: accepted });
    fillColours();
    sync();
    remember();
    // Drawn again in the new colours, the part chosen and the cut-away as they were.
    if (viewport && view === 'model') show();
    drawPictures();
  }
  // The cut-away slider, as a height between the lowest and the highest point shown.
  function cutaway() {
    const v = Number($<HTMLInputElement>('[name="cutaway"]').value);
    const range = viewport?.heightRange();
    viewport?.setCutaway(v >= 100 || !range ? null : range[0] + ((range[1] - range[0]) * v) / 100);
  }
  // A point picked while measuring: the first, then the second and the distance between them.
  function measureAt(point: number[]) {
    if (!point) return;
    measured = measured.length === 1 ? [measured[0], point] : [point];
    viewport?.setMeasure(measured);
    const out = $('[data-bd-measured]');
    if (measured.length < 2) out.textContent = 'Click a second point';
    else {
      const [a, b] = measured,
        d = [0, 1, 2].map((k) => b[k] - a[k]);
      const r = (v: Edited) => fmt(Math.round(Math.abs(v) * 10) / 10);
      out.textContent = r(Math.hypot(...d)) + ' mm · across ' + r(d[0]) + ', back ' + r(d[1]) + ', up ' + r(d[2]);
    }
  }
  function setMeasuring(on: boolean) {
    measuring = on;
    measured = [];
    viewport?.setMeasure([]);
    $('[data-bd-measure]').setAttribute('aria-pressed', String(on));
    $('[data-bd-measured]').textContent = on ? 'Click a point on the model' : '';
  }
  function showHidden() {
    mark();
    cutaway();
    sync();
  }
  // Chooses parts, or with the same ones again none; their settings open on the right.
  function choose(ids: string[]) {
    const again = !ids.length || (selected === ids[0] && peers.length === ids.length - 1);
    selected = again ? null : ids[0];
    peers = again ? [] : ids.slice(1);
    if (!selected) allWalls = true;
    mark();
    if (selected) focusPart(selected);
    sync();
  }
  // The parts a wall of the chosen storey is made of.
  const wallParts = (w: string) => parts.filter((p) => new RegExp('^' + w + (storey ? storey + 1 : '') + '(-\\d+)?$').test(p.id)).map((p) => p.id);
  // The settings of a part, on the right: its storey and wall chosen, its card in view.
  function focusPart(id: string) {
    if (isRow()) {
      rowPanel.focus(id);
      goTo('size');
      return;
    }
    if (isSections()) {
      const hit = /^(s\d+)-(front|back|left|right|roof)/.exec(id);
      if (hit) { section = building.sections.findIndex((s: Edited) => s.id === hit[1]); if (hit[2] !== 'roof') wall = hit[2]; fillSections(); }
      goTo(tabOf(id));
      return;
    }
    if (isFootprint()) {
      const edge = /^(edge-\d+)/.exec(id);
      if (edge) wall = edge[1];
      goTo(/^prop-/.test(id) ? 'add' : tabOf(id));
      return;
    }
    const wallOf = /^(front|back|left|right)(\d?)(?:-\d+)?$/.exec(id),
      frameOf = /^(?:frame|sash|glazing|counter|flap|awning)(\d?)-(\d+)$/.exec(id),
      storeyOfPart = /^(?:floor|brace|divide)(\d?)/.exec(id);
    let card = null,
      k = storey,
      w = wall,
      opening = null;
    if (isStand()) card = standExtraOf(id) ?? (/^canopy|^post/.test(id) ? 'standRoof' : 'stand');
    else if (isGantry()) card = /^beam/.test(id) ? 'gantryBeam' : /^deck/.test(id) ? 'gantryBridge' : 'gantry';
    else if (isPits()) card = /^(door|number)/.test(id) ? 'pitsDoors' : /rail|roofback/.test(id) ? 'pitsUpper' : 'pits';
    else if (isMarshal()) card = id === 'roof' ? 'marshalRoof' : id === 'number' ? 'marshalWalls' : 'marshal';
    else if (isFlag()) card = 'flag';
    else if (isBillboard()) card = 'billboard';
    else if (isSwitchback()) card = 'switchback';
    else if (isBench()) card = 'bench';
    else if (isProps()) card = 'propsKit';
    else if (isFitTest()) card = 'fitTest';
    else if (isCanopy()) card = 'canopy';
    else if (isDeck()) card = 'deck';
    else if (/^(partition|stairs)-/.test(id)) card = 'inside';
    else if (/^steel\d*-/.test(id)) card = 'steel';
    else if (/^prop-/.test(id)) card = 'buildingProps';
    else if (/^extra-/.test(id)) card = 'extras';
    else if (isTyre()) card = 'tyre';
    else if (isPicnic()) card = 'picnic';
    else if (isWalkway()) card = 'walkway';
    else if (isBays()) card = /^(door|number)/.test(id) ? 'baysDoors' : /rail|roof|podium/.test(id) ? 'baysUpper' : 'bays';
    else if (isPlatform()) card = /^stair/.test(id) ? 'platformStair' : /^rail|^board/.test(id) ? 'platformRail' : 'platform';
    else if (isRally()) card = 'rally-' + building.kind;
    else if (wallOf) {
      k = wallOf[2] ? Number(wallOf[2]) - 1 : 0;
      w = wallOf[1];
      card = 'material';
      allWalls = false;
    } else if (frameOf) {
      k = frameOf[1] ? Number(frameOf[1]) - 1 : 0;
      opening = Number(frameOf[2]) - 1;
      w = storeyOf(building, k)?.openings[opening]?.wall ?? wall;
      card = 'openings';
    } else if (id === 'sign') {
      card = 'sign';
    } else if (/^floor/.test(id)) {
      // Every floor part is 'floor' + its storey's number (2 or more), so the digit is there.
      k = Number(/^floor(\d)/.exec(id)![1]) - 1;
      card = 'storeys';
    } else if (/^steproof/.test(id)) card = 'roofTrim';
    else if (/^roof/.test(id)) card = 'roof';
    else if (/^base/.test(id)) card = 'base';
    else if (/^(leg|column|tower)/.test(id)) card = 'support';
    else if (/^access(-|$)/.test(id)) card = 'access';
    else if (/^door/.test(id)) card = 'garage';
    else if (/^divide/.test(id)) card = 'rooms';
    else if (/^(chimney|dormer)/.test(id)) card = 'roofTop';
    else if (/^(gutter|downpipe|rail|roofrail)/.test(id)) card = 'roofEdges';
    else if (/^brace/.test(id)) {
      // A brace's id matches it.
      k = storeyOfPart![1] ? Number(storeyOfPart![1]) - 1 : 0;
      card = 'walls';
    }
    if (!card) return goTo(tabOf(id));
    if (opening !== null) openOp = opening;
    if (isGarage() && (k !== storey || w !== wall)) {
      // Keep what is typed, as the storey and wall buttons do.
      try {
        building = validateBuilding(readForm());
      } catch {
        // The last good building stays; the error stays in view.
      }
      storey = Math.min(k, building.upper.length);
      wall = w;
      drawStoreys();
      drawOpenings();
    } else if (opening !== null) openOpening(opening);
    // Every card named above is on the page.
    const box = host.querySelector<HTMLElement>('[data-bd-card="' + card + '"]')!;
    const target = (opening !== null && box.querySelector<HTMLElement>('[data-bd-hole="' + opening + '"]')) || box;
    goTo((box.dataset.bdTab as Tab | undefined) ?? tab);
    target.scrollIntoView({ block: 'nearest' });
    for (const el of host.querySelectorAll('.bd-flash')) el.classList.remove('bd-flash');
    void target.offsetWidth;
    target.classList.add('bd-flash');
  }
  // The section a part of a shaped or connected building is set in.
  const tabOf = (id: string): Tab => {
    const p = parts.find((q) => q.id === id);
    const by: Record<string, Tab> = { Walls: 'walls', 'Doors and windows': 'open', Roof: 'roof', Railings: 'roof', 'Stairs and ladders': 'stand', 'Stand and frame': 'stand', 'Add-ons': 'add', Props: 'add', 'Joining pieces': 'print' };
    return (p && by[groupOf(p)]) ?? 'size';
  };
  function goTo(next: Tab) {
    if (tab !== next) $('.bd-form > .property-scroll').scrollTop = 0;
    tab = next;
    syncTabs();
  }
  // Thickness: a field for each part the kind has, empty for the kit's own.
  function fillThickness(b: Edited) {
    const roles = thicknessRoles(b.kind),
      defaults = thicknessDefaults(b.kind, b);
    const [lo, hi] = THICKNESS_RANGE;
    $('[data-bd-thickness]').hidden = !roles.length;
    $('[data-bd-thickness-fields]').innerHTML = roles
      .map(
        (role) =>
          `<label class="bd-row field"><span>${esc(THICKNESS_ROLES[role])}</span><span class="bd-input input-wrap"><input type="number" name="th-${role}" value="${b.thickness?.[role] ?? ''}" placeholder="${esc(defaults[role] ?? '')}" min="${lo}" max="${hi}" step="0.1"><small>mm</small></span></label>`,
      )
      .join('');
  }
  /** The thicknesses set in the Thickness card, or null when every field is empty. */
  function readThickness(kind: string | undefined): Thickness | null {
    const t: Edited = {};
    for (const role of thicknessRoles(kind)) {
      const el = form.elements['th-' + role] as HTMLInputElement | undefined;
      if (el && el.value !== '') t[role] = Number(el.value);
    }
    return Object.keys(t).length ? t : null;
  }
  /** A building with the Thickness card's thicknesses, or none when it has none set, and its scale. */
  function withThicknessOf(next: Edited): Edited {
    const { thickness: _, scale: __, ...rest } = next;
    const t = readThickness(next.kind);
    return { ...rest, ...(t && { thickness: t }), ...(building.scale && { scale: building.scale }) };
  }
  function fillScale(b: Edited) {
    const n = b.scale ?? BASE_SCALE;
    $<HTMLSelectElement>('[data-bd-scale]').value = String(n);
  }
  function fill(b: Edited) {
    fillScale(b);
    fillThickness(b);
    fillKind(b);
  }
  function fillKind(b: Edited) {
    showKind();
    $<HTMLInputElement>('[name="buildingName"]').value = name;
    if (b.kind === 'sections' || b.kind === 'footprint') fillShellDetail(b);
    if (b.kind === 'sections') return fillSections();
    if (b.kind === 'footprint') {
      form.elements.fpShape.value = b.shape;
      for (const key of Object.keys(FOOTPRINT_DEFAULTS)) if (form.elements['fp-' + key]) form.elements['fp-' + key].value = b[key];
      // A drawn outline sets its own width and depth, and has no wing: its walls are drawn in Draw.
      for (const key of ['width', 'depth', 'wing']) form.elements['fp-' + key].disabled = b.shape === 'custom';
      form.elements.fpRoofShape.value = b.roofShape;
      fillFpRoof(b);
      form.elements.fpFloorTexture.value = b.floorTexture ?? 'plain';
      // Its walls change with its shape: their fields are drawn afresh, for the storey chosen.
      drawFpStoreys();
      drawFpCourts();
      drawBuildingProps();
      return;
    }
    if (b.kind === 'grandstand') return fillStand(b);
    if (b.kind === 'gantry') return fillGantry(b);
    if (b.kind === 'pitmodule') return fillPits(b);
    if (b.kind === 'marshalpost') return fillMarshal(b);
    if (b.kind === 'flagpost') return fillFlag(b);
    if (b.kind === 'billboard') return fillBillboard(b);
    if (b.kind === 'switchback') return fillSwitchback(b);
    if (b.kind === 'bench') return fillBench(b);
    if (b.kind === 'props') return fillProps(b);
    if (b.kind === 'fittest') {
      form.elements.ftPlay.value = b.play;
      return;
    }
    if (b.kind === 'tyrebridge') return fillTyre(b);
    if (b.kind === 'picnic') return fillPicnic(b);
    if (b.kind === 'canopy') return fillCanopy(b);
    if (b.kind === 'stage') return fillDeck(b);
    if (isRallyKind(b.kind)) return fillRally(b);
    if (b.kind === 'platform') return fillPlatform(b);
    if (b.kind === 'walkway') return fillWalkway(b);
    if (b.kind === 'pitbays') return fillBays(b);
    for (const k of ['width', 'depth', 'height', 'doorWidth', 'doorHeight', 'baseHeight', 'pitch', 'overhangFront', 'overhangBack', 'overhangLeft', 'overhangRight', 'textureScale', 'textureJoint', 'textureDepth', 'textureRelief', 'edgeRound', 'wear', 'play'])
      form.elements[k].value = b[k];
    for (const k of ['door', 'ridge', 'rises', 'roofLip', 'container', 'floorTexture']) form.elements[k].value = b[k];
    form.elements.braces.checked = b.braces;
    form.elements.roofRailing.checked = b.roofRailing;
    form.elements.numbers.checked = b.numbers;
    form.elements.firstNumber.value = b.firstNumber;
    form.elements.sign.value = b.sign;
    form.elements.railingStyle.value = b.railingStyle;
    for (const k of ['quoins', 'bands', 'ridgeTiles', 'gableStones', 'felt']) form.elements[k].checked = b[k];
    form.elements.corniceStyle.value = b.corniceStyle;
    for (const k of ['access', 'accessWall', 'accessAt', 'accessTo']) form.elements[k].value = b[k];
    for (const k of ['standType', 'standShape', 'standLattice', 'standMaterial']) form.elements[k].value = b[k];
    for (const k of ['standHeight', 'standSize', 'standTaper', 'standSpread', 'arch', 'teeth', 'rise', 'lowerPitch', 'breakAt']) form.elements[k].value = b[k];
    form.elements.standBraces.checked = b.standBraces;
    form.elements.openStairs.checked = b.openStairs;
    form.elements.signWidth.value = b.signWidth;
    form.elements.signHeight.value = b.signHeight;
    form.elements.signText.value = b.signText;
    form.elements.signCut.checked = b.signCut;
    for (const k of ['roof', 'front', 'back', 'left', 'right']) form.elements['leave-' + k].checked = (b.leaveOut ?? []).includes(k);
    for (const [k] of JOINED_SIDES) form.elements['joined-' + k].checked = (b.joined ?? []).includes(k);
    fillSteel(b.steel);
    fillRoofDamage(b.roofDamage);
    fillSite(form.elements, b);
    fillLift(form.elements, b);
    fillBackdrop(form.elements, b);
    form.elements.gableStepped.checked = b.gableFront === 'stepped';
    form.elements.gableSteps.value = b.gableSteps;
    drawBreaches();
    drawInside();
    $<HTMLInputElement>('[name="buildingName"]').value = name;
    drawRooms();
    drawStoreys();
    drawOpenings();
    drawFittings();
    drawBuildingProps();
  }
  // The chimney's place and size, and a row for each rooflight.
  function drawFittings() {
    const b = building;
    fitted2 = [!!b.chimney, b.rooflights?.length ?? 0, b.dormers?.length ?? 0, b.gutters, b.roof, b.extras?.map((x: Extra) => [x.type, ...idleFields(x)])].join();
    drawExtras();
    if (!form.elements.hasChimney) return;
    const F = FITTINGS;
    form.elements.hasChimney.checked = !!b.chimney;
    const c = b.chimney;
    $('.bd-chimney').innerHTML = c
      ? `<div class="bd-sides">${field('chimneyX', 'From the left', c.x, [0, 1500])}${field('chimneyY', 'From the front', c.y, [0, 1500])}${field('chimneyWidth', 'Width', c.width, F.size)}${field('chimneyDepth', 'Depth', c.depth, F.size)}</div>${field('chimneyHeight', 'Over the roof', c.height, F.high)}<label class="bd-check check"><input type="checkbox" name="chimneyBrick"${c.brick ? ' checked' : ''}><span>Built of bricks</span></label>${field('chimneyPots', 'Chimney pots', c.pots ?? 0, [0, DETAIL.potsMost], '')}`
      : '';
    const lights = b.rooflights ?? [];
    $('.bd-lights').innerHTML =
      lights
        .map(
          (l: Edited, i: number) =>
            `<div class="bd-sub">Rooflight ${i + 1}<button type="button" class="bd-remove" data-bd-remove-light="${i}" title="Remove" aria-label="Remove rooflight ${i + 1}">${icon('close')}</button></div><div class="bd-sides">${field('light-x-' + i, 'From the left', l.x, [0, 1500])}${field('light-y-' + i, 'From the front', l.y, [0, 1500])}${field('light-w-' + i, 'Width', l.width, F.light)}${field('light-d-' + i, 'Depth', l.depth, F.light)}${field('light-b-' + i, 'Bars', l.bars ?? 0, [0, F.lightBars], '')}</div>`,
        )
        .join('') + (lights.length < F.lightsMost && b.roof !== 'vault' ? `<div class="bd-adds"><button type="button" class="bd-add" data-bd-add-light>${icon('plus')}Rooflight</button></div>` : '');
    const dormers = b.dormers ?? [];
    const sloped = ['slope', 'gable', 'hip', 'gambrel', 'mansard'].includes(b.roof);
    $('.bd-dormers').innerHTML =
      dormers
        .map(
          (d: Edited, i: number) =>
            `<div class="bd-sub">Dormer ${i + 1}<button type="button" class="bd-remove" data-bd-remove-dormer="${i}" title="Remove" aria-label="Remove dormer ${i + 1}">${icon('close')}</button></div><div class="bd-sides">${field('dormer-x-' + i, 'From the left', d.x, [0, 1500])}${field('dormer-y-' + i, 'From the front', d.y, [0, 1500])}${field('dormer-w-' + i, 'Width', d.width, F.dormerWide)}${field('dormer-h-' + i, 'Front, over the roof', d.height, F.dormerHigh)}</div>${choice('dormer-s-' + i, 'Window', SASHES.map(([id, label]) => (id === 'none' ? [id, 'An open hole'] : [id, label])), d.sash ?? 'none')}`,
        )
        .join('') + (dormers.length < F.dormersMost && sloped ? `<div class="bd-adds"><button type="button" class="bd-add" data-bd-add-dormer>${icon('plus')}Dormer</button></div>` : '');
    form.elements.gutters.checked = b.gutters;
    form.elements.downpipes.value = b.downpipes;
    fillRoofTrim(form, b);
    $('[data-bd-pipes]').hidden = !b.gutters || !['slope', 'gable', 'hip'].includes(b.roof);
  }
  // The shop front, porches and the rest: a row of fields for each, as its type has them.
  function drawExtras() {
    const box = host.querySelector<HTMLElement>('.bd-extras');
    if (!box) return;
    const list: Extra[] = building.extras ?? [];
    box.innerHTML = list
      .map((x, i) => {
        const name = extraName(list, i), idle = idleFields(x);
        return `<div class="bd-sub">${esc(name)}<button type="button" class="bd-remove" data-bd-remove-extra="${i}" title="Remove" aria-label="Remove ${esc(name.toLowerCase())}">${icon('close')}</button></div><input type="hidden" name="ex-${i}-type" value="${x.type}">${EXTRA_FIELDS[x.type]
          .map((f) => {
            const id = 'ex-' + i + '-' + f.key, v = x[f.key];
            const off = idle.includes(f.key) ? ' hidden' : '';
            if ('range' in f) return field(id, f.label, v, [f.whole ? f.range[0] : 0, f.real ? f.range[1] : Math.ceil(f.range[1] * 32 / (building.scale ?? 32))], f.whole ? '' : 'mm', off);
            if ('picture' in f) return pictureField(id, f.label, String(v), off);
            if ('choices' in f) return `<label class="bd-row field"${off}><span>${f.label}</span><select name="${id}">${f.choices.map(([c, text]) => `<option value="${c}"${c === String(v) ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
            return `<label class="bd-row field"${off}><span>${f.label}</span><input type="text" name="${id}" value="${esc(String(v))}" maxlength="${LETTERING.longest}"></label>`;
          })
          .join('')}`;
      })
      .join('');
  }
  // A new extra where it fits: against the wall it starts with, then the others; on the roof, over a grid of it.
  function freeExtra(b: Edited, type: ExtraType) {
    const k = 32 / (b.scale ?? 32), { width: W, depth: D } = topOf(b);
    const tries: Edited[] = [];
    tries.push(...roomTries(b, type));
    if (type === 'front') tries.push({ type, text: b.signText || '' });
    else if (type === 'unit') for (const y of [0.5, 0.3, 0.7]) for (const x of [0.5, 0.25, 0.75, 0.15, 0.85]) for (const kind of ['cooler', 'fan', 'pipes']) tries.push({ type, kind, x: Math.round(W * x), y: Math.round(D * y) });
    else if (type === 'giant') for (const height of [44, 30, 20]) for (const y of [0.5, 0.25, 0.75]) for (const x of [0.5, 0.25, 0.75]) tries.push({ type, height: height * k, x: Math.round(W * x), y: Math.round(D * y) });
    else if (type === 'roofsign') for (const wall of ['front', 'left', 'right', 'back']) for (const wide of [0.6, 0.4, 0.25]) for (const up of [14, 6, 2]) { const long = wall === 'front' || wall === 'back' ? W : D; tries.push({ type, wall, at: Math.round(long / 2), up: Math.round(up * k), width: Math.round(Math.min(150 * k, Math.max(30 * k, long * wide))), text: b.signText || 'CAFE' }); }
    else if (type === 'recess') for (const o of b.openings) if (o.type === 'door') tries.push({ type, wall: o.wall, at: o.at });
    if (type === 'balcony' || type === 'bay')
      for (const wall of ['front', 'back', 'left', 'right'])
        for (let n = type === 'bay' ? 1 : 2; n <= b.upper.length + 1; n++) {
          // A balcony at a door first, then anywhere it fits; a bay at a plain window, or on a bare piece of wall.
          const level = n > 1 ? b.upper[n - 2] : b, long = wall === 'front' || wall === 'back' ? level.width ?? b.width : level.depth ?? b.depth;
          const here = level.openings.filter((o: Edited) => o.wall === wall), doors = here.filter((o: Edited) => o.type === 'door');
          const at = type === 'balcony' ? doors.map((o: Edited) => [o.at, o.width + 20 * k]) : here.filter((o: Edited) => o.type === 'window' && !o.frame).map((o: Edited) => [o.at, o.width + 12 * k]);
          for (const q of [0.5, 0.25, 0.75]) for (const wide of [54, 36]) at.push([long * q, wide * k]);
          for (const [x, width] of at) tries.push({ type, wall, storey: String(n), at: Math.round(x), width: Math.round(width) });
        }
    if (type === 'steelstair') {
      // At a door upstairs first, then up to any storey; without one, a ladder to the roof.
      const spots: Edited[] = [];
      for (let n = b.upper.length + 1; n > 1; n--) for (const o of b.upper[n - 2].openings) if (o.type === 'door') spots.push({ wall: o.wall, to: String(n), at: o.at });
      for (const wall of ['back', 'right', 'left', 'front']) {
        const long = wall === 'front' || wall === 'back' ? b.width : b.depth;
        for (const q of [0.8, 0.9, 0.7]) for (let n = b.upper.length + 1; n > 1; n--) spots.push({ wall, to: String(n), at: Math.round(long * q) });
        for (const q of [0.5, 0.25, 0.75]) { spots.push({ wall, to: 'roof', shape: 'ladder', at: Math.round(long * q) }); spots.push({ wall, to: 'height', height: Math.floor(b.height * 0.8), shape: 'ladder', at: Math.round(long * q) }); }
      }
      for (const s of spots) for (const from of ['left', 'right']) for (const shape of s.shape ? [s.shape] : ['zigzag', 'straight', 'tower', 'ladder']) tries.push({ type, ...s, shape, from });
    }
    if (type === 'dock')
      // In front of all the doors of a wall, else along the wall; as long as fits.
      for (const wall of ['front', 'back', 'right', 'left']) {
        const long = wall === 'front' || wall === 'back' ? b.width : b.depth, doors = b.openings.filter((o: Edited) => o.wall === wall && o.type === 'door');
        const from = Math.min(...doors.map((o: Edited) => o.at - o.width / 2 - 8 * k)), to = Math.max(...doors.map((o: Edited) => o.at + o.width / 2 + 8 * k));
        for (const [at, length] of [...(doors.length ? [[(from + to) / 2, to - from]] : []), [long / 2, long * 0.9], [long / 2, long * 0.5], [long / 4, long * 0.4], [(3 * long) / 4, long * 0.4]])
          for (const level of doors.length ? ['floor'] : ['floor', 'own']) for (const left of ['steps', 'none']) tries.push({ type, wall, at: Math.round(at), length: Math.max(Math.ceil(24 * k), Math.floor(Math.min(length, long))), level, height: Math.round(12 * k), left });
      }
    if (type === 'pipes')
      // From the ground, else (on a stand) from a little above the floor.
      for (const low of [0, Math.ceil((b.baseHeight ?? 10) + (b.standType && b.standType !== 'none' ? b.standHeight : 0) + 12 * k)])
        for (const count of ['2', '1'])
          for (const wall of ['right', 'left', 'back', 'front']) {
            const long = wall === 'front' || wall === 'back' ? b.width : b.depth;
            for (const at of [0.5, 0.25, 0.75, 0.1, 0.9, 0.35, 0.65, 0.15, 0.85].map((q) => Math.round(long * q))) for (const to of ['over', 'roof']) tries.push({ type, wall, count, to, low, at, ...(to === 'roof' && { end: 'wall' }) });
          }
    if (type === 'passage')
      // As large as looks right, else smaller, wherever the walls are free.
      for (const size of [1, 0.75, 0.55, 0.4]) for (const way of ['front', 'side']) for (const q of [0.5, ...Array.from({ length: 17 }, (_, i) => 0.1 + i * 0.05)]) for (const height of [54, 44, 34])
        tries.push({ type, way, at: Math.round((way === 'front' ? b.width : b.depth) * q), width: Math.round(42 * size * k), height: Math.round(Math.min(height * k, b.height - 12 * k)), top: height > 26 * size + 4 ? 'arch' : 'segment' });
    if (type === 'slope')
      // Not under garage doors; as steep as a small building allows.
      for (const low of b.door === 'none' ? ['front', 'left', 'right', 'back'] : ['back']) for (const fall of [24, 14, 6]) tries.push({ type, low, fall: Math.round(fall * k), over: Math.round(10 * k) });
    if (type === 'buttress')
      // As many as fit between the windows of a wall, nearly up to its eaves.
      for (const count of [4, 3, 2, 1])
        for (const wall of ['right', 'left', 'back', 'front']) {
          const long = wall === 'front' || wall === 'back' ? b.width : b.depth, width = Math.round(10 * k);
          for (const q of [0.92, 0.7, 0.5]) for (const at of count > 1 ? [0.5] : [0.5, 0.25, 0.75, 0.1, 0.9]) for (const high of [0.8, 0.55])
            tries.push({ type, wall, count: String(count), at: Math.round(long * at), spacing: Math.max(width + 2, Math.floor((long * q - width) / Math.max(1, count - 1))), width, height: Math.floor((b.baseHeight ?? 10) + b.height * high) });
        }
    if (type === 'scaffold') {
      // Nearly up to the eaves of a whole wall, clear of what stands out on it; else along a part of it.
      const eave = (b.baseHeight ?? 10) + b.height + b.upper.reduce((n: number, u: Edited) => n + u.height + 4 * k, 0), levels = Math.max(1, Math.min(6, Math.round((eave - 18 * k) / (54 * k)))), rise = Math.floor((eave - 12 * k) / levels);
      for (const wall of ['front', 'back', 'right', 'left']) {
        const long = wall === 'front' || wall === 'back' ? b.width : b.depth;
        for (const [from, to] of [[0, long], [0, Math.floor(long * 0.6)], [Math.ceil(long * 0.4), long]]) for (const gap of [8, 12, 18, 26, 40]) for (const ladder of ['left', 'none']) for (const high of [rise, Math.floor(rise * 0.8), Math.floor(rise * 0.6)])
          tries.push({ type, wall, from, to, gap: gap * k, levels: String(levels), rise: Math.max(24 * k, Math.min(120 * k, high)), ladder });
      }
    }
    if (type === 'shores')
      for (const count of [2, 1])
        for (const wall of ['right', 'left', 'back', 'front']) {
          const long = wall === 'front' || wall === 'back' ? b.width : b.depth;
          for (const high of [0.75, 0.5]) for (const q of [0.5, 0.25, 0.75, 0.1, 0.9]) tries.push({ type, wall, count: String(count), at: Math.round(long * q), spacing: Math.round(Math.max(8 * k, long * 0.4)), height: Math.floor((b.baseHeight ?? 10) + b.height * high), reach: Math.round(Math.max(24 * k, b.height * 0.42)) });
        }
    if (type === 'factorychimney')
      for (const wall of ['back', 'right', 'left', 'front']) {
        const long = wall === 'front' || wall === 'back' ? b.width : b.depth;
        for (const q of [0.75, 0.5, 0.25]) for (const wide of [36, 26, 20]) tries.push({ type, wall, at: Math.round(long * q), height: Math.round(Math.max(150 * k, Math.min(400 * k, b.height * 2.6))), foot: Math.round(wide * k), mouth: Math.round(wide * 0.62 * k), plinthHeight: Math.round(wide * 0.95 * k) });
      }
    if (type === 'cornertower' || type === 'clocktower') {
      // As wide as fits, well over the eaves, with as many rows of windows as there is room for.
      const eave = (b.baseHeight ?? 10) + (b.standType && b.standType !== 'none' ? b.standHeight : 0) + b.height + b.upper.reduce((n: number, u: Edited) => n + u.height, 0), rows = Math.min(6, b.upper.length + 2);
      const looks = (wide: number, n: number) => ({ rows: String(Math.max(1, n)), windows: n ? 'round' : 'none', windowWidth: Math.round(wide * 0.2 * k), windowHeight: Math.round(wide * 0.46 * k), clockWidth: Math.floor(wide * 0.6 * k), roofHeight: Math.round(wide * 1.12 * k) });
      if (type === 'cornertower') for (const foot of ['ground', 'cone']) for (const corner of ['frontleft', 'frontright', 'backright', 'backleft']) for (const wide of [50, 38, 28, 20]) for (const n of [rows, rows - 1, 1, 0]) for (const over of [30, 60, 110]) tries.push({ type, corner, foot, start: Math.round(eave - b.height * 0.45), width: Math.round(wide * k), height: Math.round(eave + over * k), ...looks(wide, foot === 'ground' ? n : Math.min(n, 1)) });
      else {
        for (const wide of [42, 32, 24, 18]) for (const y of [0.5, 0.3, 0.7]) for (const x of [0.5, 0.3, 0.7]) for (const n of [1, 0]) tries.push({ type, wall: 'roof', x: Math.round(W * x), y: Math.round(D * y), width: Math.round(wide * k), rise: Math.round(wide * 1.75 * k), ...looks(wide, n) });
        for (const wall of ['front', 'right', 'left', 'back']) for (const at of [0.5, 0.25, 0.75]) for (const wide of [44, 32, 24]) for (const n of [rows, 1, 0]) for (const over of [60, 110]) tries.push({ type, wall, clocks: '1', at: Math.round((wall === 'front' || wall === 'back' ? b.width : b.depth) * at), width: Math.round(wide * k), height: Math.round(eave + over * k), ...looks(wide, n) });
      }
    }
    if (type === 'lantern' || type === 'glassroof')
      // Along the ridge or in the middle of a slope, smaller until it fits.
      for (const size of [0.5, 0.35, 0.2]) for (const y of [0.5, 0.27, 0.73]) for (const x of [0.5, 0.27, 0.73]) for (const turned of b.ridge === 'depth' && !['flat', 'hip', 'mansard'].includes(b.roof) ? [true, false] : [false, true]) {
        const at = { type, x: Math.round(W * x), y: Math.round(D * y) }, long = Math.round(Math.min((turned ? D : W) * size, 150 * k));
        if (type === 'lantern') tries.push({ ...at, along: turned ? 'depth' : 'width', length: long, width: Math.round(long * 0.36), height: Math.round(Math.max(8 * k, Math.min(16 * k, long * 0.2))), panes: String(Math.max(2, Math.min(20, Math.round(long / (11 * k))))) });
        else { const cut = Math.round(long * 0.32), wide = turned ? cut : long; // Its panes are counted along the eaves, up the slope from there.
          const deep = turned ? long : cut, side = b.roof === 'gable' && b.ridge === 'depth', of = (v: number, each: number, most: number) => String(Math.max(1, Math.min(most, Math.round(v / (each * k)))));
          tries.push({ ...at, width: wide, depth: deep, panes: of(side ? deep : wide, 11, 30), rows: of(side ? wide : deep, 15, 8) }); }
      }
    if (['porch', 'annex', 'blade'].includes(type))
      for (const wall of type === 'annex' ? ['right', 'left', 'back', 'front'] : ['front', 'right', 'left', 'back']) {
        const long = wall === 'front' || wall === 'back' ? b.width : b.depth, doorAt = b.openings.find((o: Edited) => o.wall === wall && o.type === 'door')?.at;
        for (const at of [...(type === 'porch' && doorAt ? [doorAt] : []), long / 2, long / 4, (3 * long) / 4])
          for (const size of [1, 0.7, 0.45])
            tries.push({ type, wall, at: Math.round(at), ...(type === 'blade' && { height: Math.floor(Math.min(60 * k, b.height - 16 * k)), up: Math.floor(Math.max(4 * k, (b.height - 8 * k - Math.min(60 * k, b.height - 16 * k)) / 2)) }), ...(type === 'annex' && { width: Math.round(Math.min(80 * k, long * 0.8) * size), height: Math.floor(Math.min(62 * k, b.height * 0.75, b.height - 20 * k)) }), ...(type === 'porch' && { roof: 'flat', width: Math.round(Math.min(44 * k, long * 0.8) * size), height: Math.floor(Math.min(74 * k, b.height * 0.85, b.height - 14 * k)) }) });
      }
    if (type === 'hoist')
      // High up, in a gable first where there is one.
      for (const wall of b.ridge === 'depth' ? ['front', 'back', 'right', 'left'] : ['right', 'left', 'front', 'back']) for (const at of [0.5, 0.25, 0.75]) for (const up of [0.95, 0.75, 0.55, 0.35, 0.15]) for (const size of [1, 0.75])
        tries.push({ type, wall, at: Math.round((wall === 'front' || wall === 'back' ? b.width : b.depth) * at), sill: Math.round(b.height * up), width: Math.round(26 * k * size), height: Math.round(32 * k * size) });
    if (type === 'numberboard')
      // Two rows under a heading as large as there is room for, beside, over or between the windows and doors; else less on it.
      for (const [numbers, text] of [['7 24, 12 23', 'LEADERS'], ['7 24', 'LEADERS'], ['7 24', ''], ['24', 'LAP'], ['7', '']]) for (const [size, hold] of [[18, 'hooks'], [15, 'hooks'], [12, 'slots']] as const) for (const wall of ['front', 'right', 'left', 'back']) for (const at of [0.5, 0.25, 0.75, 0.13, 0.87]) for (const up of [0.3, 0.18, 0.06, 0.45, 0.6, 0.75])
        tries.push({ type, wall, at: Math.round((wall === 'front' || wall === 'back' ? b.width : b.depth) * at), up: Math.round(b.height * up), size: Math.max(Math.ceil(size * k), 8), hold, numbers, text });
    let why = type === 'recess' ? 'Put a door in a wall first, and leave it open.' : '';
    // Too small for its window, a side building has none.
    if (type === 'annex') tries.push(...tries.map((x) => ({ ...x, opening: 'none' })));
    // Clear of what stands against that wall already.
    const half = (x: Edited) => (x.type === 'blade' ? 5 * k : x.type === 'pipes' ? 16 * k : (x.type === 'dock' ? x.length : x.type === 'buttress' || x.type === 'shores' ? (Number(x.count) - 1) * x.spacing + (x.width ?? 4 * k) : x.width ?? x.foot) / 2 + 4 * k), against = (x: Edited) => ['porch', 'annex', 'blade', 'balcony', 'bay', 'steelstair', 'dock', 'pipes', 'buttress', 'shores', 'factorychimney', 'tyrerack'].includes(x.type);
    const taken = (x: Edited) => against(x) && b.extras.some((o: Edited) => against(o) && o.wall === x.wall && Math.abs(o.at - x.at) < half(o) + half(x));
    for (const x of tries) {
      if (taken(x)) continue;
      try {
        return (validateBuilding({ ...b, extras: [...b.extras, x] }) as Edited).extras.at(-1);
      } catch (err) {
        why ||= 'There is no room for it. ' + (err as Error).message;
      }
    }
    showError(why || 'There is no room for it: every wall has something against it already.');
    return null;
  }
  // The top storey's size, where the fittings stand.
  const topOf = (b: Edited) => {
    const u = b.upper.at(-1);
    return { width: u?.width ?? b.width, depth: u?.depth ?? b.depth };
  };
  // A dormer where one fits: down a sloped panel, the first place that passes the checks.
  function freeDormer(b: Edited) {
    const { width: W, depth: D } = topOf(b);
    // Up the middle of each face of the roof, from its eaves: front, left, back, right.
    const spots = [];
    for (let v = 0; v <= D / 2; v++) spots.push([W / 2, v], [W / 2, D - v]);
    for (let u = 0; u <= W / 2; u++) spots.push([u, D / 2], [W - u, D / 2]);
    for (const [width, height] of [[28, 18], [22, 14], [20, 12]])
      for (const [x, y] of spots) {
          const d = { x: Math.round(x), y: Math.round(y), width, height };
          try {
            validateBuilding({ ...b, dormers: [...b.dormers, d] });
            return d;
          } catch (err) {
            // Not here: the next place. The reason at the last place tried is told if none fits.
            (freeDormer as Why).why = (err as Error).message;
          }
        }
    return null;
  }
  // A rooflight where one fits: the first place on a grid of the top storey that passes the checks.
  function freeRooflight(b: Edited) {
    const { width: W, depth: D } = topOf(b);
    for (const fy of [0.5, 0.3, 0.7, 0.2, 0.8])
      for (const fx of [0.5, 0.25, 0.75, 0.35, 0.65])
        for (const size of [20, 14, 10]) {
          const l = { x: Math.round(W * fx), y: Math.round(D * fy), width: size, depth: size };
          try {
            validateBuilding({ ...b, rooflights: [...b.rooflights, l] });
            return l;
          } catch {
            // Not here: the next place.
          }
        }
    return null;
  }
  async function exportKit() {
    clearTimeout(timer);
    await rebuild(readForm());
    if (buildingBusy || invalid) return;
    if (isRow()) {
      const made = await rowKit(call, name || 'Row of houses', building, plate(), parts, sizes, tableFootprint({ building, pose: { x: 0, y: 0, a: 0 } }), message);
      message('');
      download(fileSafe(name) + ' kit.zip', made.bytes, 'application/zip');
      notice('Kit downloaded: a folder for each of the ' + building.houses.length + ' houses, ' + made.count + ' STL files in all, the same as 3MF files on ' + made.plates + ' plates, and the notes for printing and putting the row together.');
      return;
    }
    const files: KitStl[] = await call('buildingKit', { building, plate: plate() });
    // The colours of the parts as the view shows them, for the 3MF and the paint list.
    const tints = partColours(colours, parts);
    const paints = paintList(colours, parts);
    // The print check, when the last one was of this very kit.
    const check = checked && checked.key === checkKey() ? '\n\n' + checkNotes(checked.found, new Map(files.map((f) => [f.id, f.name])), checked.thinnest) : '';
    const notes = kitNotes(name, building, files, sizes) + (paints.length ? '\n\n' + paints.join('\n') : '') + check;
    const zip: Record<string, Uint8Array> = { 'README.txt': strToU8(notes) };
    // The clear sheet behind each window, full size, to cut.
    const sheets = glazingSheets(building);
    if (sheets.length) zip['glazing.svg'] = strToU8(glazingSvg(name || 'Building', sheets));
    files.forEach((f, i) => (zip[kitStlName(i, f.name)] = f.bytes));
    const file = fileSafe(name);
    // The whole kit as one 3MF, laid out on plates, for a slicer.
    const { bytes: threeMf, plates, lines } = kit3mf(name || 'Building', files.map((f: Edited) => ({ name: f.name, mesh: stlMesh(f.bytes), colour: tints.get(f.id) })), plate(), savedPlateColours());
    zip[file + '.3mf'] = threeMf;
    // Where it stands on the table, full size, on A4 sheets.
    let sheets2: ReturnType<typeof footprintSheets> = [];
    try {
      sheets2 = footprintSheets(name || 'Building', tableFootprint({ building, pose: { x: 0, y: 0, a: 0 } }));
    } catch {
      // A kit with no footprint on the table of its own: no sheets.
    }
    for (const s2 of sheets2) zip[s2.name] = strToU8(s2.svg);
    // The README says what else is in the kit.
    zip['README.txt'] = strToU8(
      notes +
        '\n\nAlso in the kit\n- ' + file + '.3mf: every part as it prints, laid out on ' + plates + ' plate' + (plates > 1 ? 's' : '') + ' of ' + plate().width + ' × ' + plate().depth + ' mm, to open in a slicer instead of the STL files.' +
        (tints.size ? '\n' + lines.map((l) => '  ' + l).join('\n') : '') +
        (sheets2.length ? '\n- footprint 1.svg' + (sheets2.length > 1 ? ' to footprint ' + sheets2.length + '.svg' : '') + ': where it stands on the table, full size, on A4. Print at 100 %, check the 10 mm bar, and tape the sheets together where their crosses meet.' : ''),
    );
    download(file + ' kit.zip', zipSync(zip, { level: 6 }), 'application/zip');
    notice('Kit downloaded: ' + files.length + ' STL files, the same as one 3MF on ' + plates + (plates > 1 ? ' plates' : ' plate') + ', ' + (sheets2.length ? 'the footprint on ' + sheets2.length + ' A4 ' + (sheets2.length > 1 ? 'sheets' : 'sheet') + ', ' : '') + 'and the notes for printing and putting it together.');
  }
  async function save() {
    clearTimeout(timer);
    await rebuild(readForm());
    if (buildingBusy || invalid) return;
    const s = await store();
    if (inRow) {
      inRow.savedId = await s.saveBuilding({ id: inRow.savedId ?? undefined, name: inRow.name, building: rowNow(), colours: checkColours(null), updated: Date.now() });
      remember();
      return notice('Saved in the Library: ' + inRow.name + ', with ' + name + ' as it is now.');
    }
    savedId = await s.saveBuilding({ id: savedId ?? undefined, name: name || 'Building', building, colours, updated: Date.now() });
    remember();
    notice('Saved in the Library: ' + (name || 'Building') + '.');
  }
  async function addOpening(type: string) {
    const current = readForm();
    const opening: { type: string; width: number; height: number; sill: number } = { ...OPENING_DEFAULTS[type as keyof typeof OPENING_DEFAULTS] };
    let base;
    try {
      base = validateBuilding(current);
    } catch (err) {
      showError((err as Error).message);
      return;
    }
    const s = storeyOf(base, storey);
    // A storey above has lower walls: a window starts lower in them.
    const kept = withBuilding((base as Edited), () => KIT.frame);
    if (type === 'window' && opening.sill + opening.height > s.height - kept) opening.sill = Math.max(0, s.height - kept - opening.height - 10);
    const at = freePlace(base, wall, opening, storey);
    if (at === null) {
      showError('There is no room for a ' + type + ' of ' + opening.width + ' mm in the ' + wall + ' wall. Make the wall longer, or the other openings smaller.');
      return;
    }
    building = withStorey(base, storey, { openings: [...s.openings, { ...opening, wall, at }] });
    openOp = s.openings.length;
    drawOpenings();
    await rebuild(building);
  }
  // New lettering on the chosen wall: the first place, from the top of the wall down, where it fits.
  async function addLetters() {
    const base = readForm(), s = storeyOf(base, storey), L = wallLength(s, wall);
    const text = storey ? 'OFFICE' : 'PIT', height = Math.min(10, Math.max(LETTERING.height[0], Math.floor(s.height / 6)));
    for (let up = s.height - height; up >= height; up -= 2)
      for (const at of [L / 2, L / 4, (3 * L) / 4]) {
        const next = withStorey(base, storey, { lettering: [...(s.lettering ?? []), { wall, text, at, up, height, cut: false }] });
        try {
          validateBuilding(next);
        } catch {
          continue;
        }
        building = next;
        drawOpenings();
        await rebuild(building);
        return;
      }
    showError('There is no room for lettering ' + height + ' mm high on the ' + wall + ' wall: move a window or the sign, or make the wall higher.');
  }

  form.addEventListener('input', () => {
    showWear(form);
    if (isRally()) drawRally();
    drawBend();
    clearTimeout(timer);
    timer = setTimeout(() => rebuild(), 250);
  });
  // The building a scale was changed from, and what it became: changed back unedited, it is that building again.
  let scaledFrom: { at: string; was: Edited } | null = null;
  // Another scale: the whole building smaller or larger, its thicknesses too; new buildings open at it.
  $<HTMLSelectElement>('[data-bd-scale]').addEventListener('change', async (e) => {
    const select = e.target as HTMLSelectElement,
      to = Number(select.value) as ModelScale;
    clearTimeout(timer);
    let next: Edited;
    try {
      const now = validateBuilding(readForm());
      // Back to the scale it came from, unchanged since: the building it was, not one rounded twice.
      const undone = scaledFrom && scaledFrom.at === JSON.stringify(now) && (scaledFrom.was.scale ?? BASE_SCALE) === to;
      next = undone ? scaledFrom!.was : validateBuilding(scaleBuilding(now, to));
      scaledFrom = undone ? null : { at: JSON.stringify(next), was: now };
    } catch (err) {
      select.value = String(building.scale ?? BASE_SCALE);
      notice('At 1:' + to + ' it does not fit: ' + (err as Error).message);
      return;
    }
    keepScale(to);
    building = next;
    fill(next);
    await rebuild(next);
  });
  form.addEventListener('change', async (e) => {
    clearTimeout(timer);
    showBands(form);
    const changed = (e.target as HTMLSelectElement).name ?? '';
    // Begun on for the first time: walls that stop short where they can.
    if (changed === 'siteOn' && form.elements.siteOn.checked && !building.unfinished) {
      const next = startSite({ ...readForm(), unfinished: null });
      fillSite(form.elements, next);
      await rebuild(next);
    } else if (/^hd(Side|Deep|Back)$/.test(changed)) {
      // Checked before anything changes; one step back with Undo.
      try {
        const was = validateBuilding(readForm()) as Parameters<typeof readBackdrop>[1], { building: cut, dropped } = readBackdrop(form.elements, was);
        await rebuild(cut);
        fill(building);
        if (dropped.length) message('Left out: ' + dropped.join(', ') + '. Undo brings it back.');
      } catch (err) {
        fillBackdrop(form.elements, building);
        showError((err as Error).message);
      }
    } else await rebuild();
    if (!invalid && WALL_FINISH.test(changed)) showTextures();
    // An awning or a flap has a field of its own, shown once it is there.
    if (!invalid && ['opAwning', 'flap', 'opState', 'opShutters', 'opBoxed'].includes(changed)) drawOpenings();
    if (changed === 'dsWhat') showDressFields();
    if (!invalid && REDRAWS.test(changed)) drawDress();
    // A value done with (not one being typed): the wall finish as the building took it.
    fillWallFinish();
  });
  $<HTMLInputElement>('[name="apart"]').addEventListener('input', (e) => {
    apart = Number((e.target as HTMLInputElement).value) / 100;
    viewport?.setApart(apart);
    showView();
    cutaway();
  });
  // The Colours card: its fields change the colours, not the building.
  const colourCard = $('[data-bd-colours]');
  const onColours = (e: Event) => {
    e.stopPropagation();
    // While a colour is being picked it shows; the one it ends on is the step to go back over.
    const t = e.target as HTMLInputElement, done = e.type === 'change';
    if (t.name === 'col-set') setPaint(t.value === 'custom' ? { ...colours, set: 'custom' } : t.value === 'house' ? houseColours(readHouse()) : setColours(t.value), done);
    else if (t.name === 'col-auto') {
      const base = setColours(['custom', 'house'].includes(colours.set) ? 'redbrick' : colours.set);
      // Unticked, each takes a colour to change: the band and the floors their textures' own.
      const band = WALL_MATERIALS[building.lowerTexture]?.face ?? WALL_MATERIALS.stone.face,
        floor = FLOOR_MATERIALS[building.floorTexture]?.face ?? FLOOR_MATERIALS.tiles.face;
      setPaint(t.checked ? { ...colours, ...(colours.set === 'house' && { set: 'custom' }), walls: null, band: null, roof: null, floor: null, frames: null } : { ...colours, set: 'custom', walls: colours.walls ?? base.walls ?? 0xa4533c, roof: colours.roof ?? base.roof ?? 0x4b5058, band: colours.band ?? band, floor: colours.floor ?? floor, frames: colours.frames ?? FRAME_MATERIALS[parts.find((p: Edited) => p.joints?.surface === 'frame')?.joints?.kind ?? 'steel'].face }, done);
    } else if (t.name?.startsWith('col-')) {
      const v = textHex(t.value);
      if (v !== null) setPaint({ ...colours, set: 'custom', [t.name.slice(4)]: v }, done);
    }
  };
  colourCard.addEventListener('input', onColours);
  colourCard.addEventListener('change', onColours);
  workHouseCard($('[data-bd-house]'), setPaint, () => colours.set === 'house');
  fillColours();
  // The view bar: look from a side, cut away, measure, hide and show parts.
  $<HTMLInputElement>('[name="cutaway"]').addEventListener('input', cutaway);
  $('.bd-stage').addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    if (b.dataset.bdLook) viewport?.view(b.dataset.bdLook);
    else if (b.hasAttribute('data-bd-paint')) {
      painted = !painted;
      b.setAttribute('aria-pressed', String(painted));
      try {
        localStorage.setItem(PAINT, painted ? 'colours' : 'parts');
      } catch {
        // Storage can be off: the view keeps it until the page is left.
      }
      if (viewport && view === 'model') show();
    }
    else if (b.hasAttribute('data-bd-measure')) setMeasuring(!measuring);
    else if (b.hasAttribute('data-bd-zoom')) viewport?.fitView();
  });
  // The part under the pointer: its name and size.
  let pointed = 0;
  $('.bd-model').addEventListener('pointermove', (e) => {
    cancelAnimationFrame(pointed);
    pointed = requestAnimationFrame(() => {
      const tip = $('[data-bd-tip]'),
        box = $('.bd-model').getBoundingClientRect();
      const hit = !e.buttons && !measuring && viewport?.intersectionAt({ x: ((e.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((e.clientY - box.top) / box.height) * 2 });
      const p = hit && parts.find((q) => q.id === hit.object.userData.id);
      tip.hidden = !p;
      if (!p) return;
      tip.innerHTML = esc(p.name) + '<small>' + partSize(p.id) + '</small>';
      tip.style.left = Math.min(e.clientX - box.left, box.width - tip.offsetWidth - 24) + 'px';
      tip.style.top = Math.min(e.clientY - box.top, box.height - tip.offsetHeight - 24) + 'px';
    });
  });
  $('.bd-model').addEventListener('pointerleave', () => {
    cancelAnimationFrame(pointed);
    $('[data-bd-tip]').hidden = true;
  });
  $<HTMLInputElement>('[name="buildingName"]').addEventListener('input', (e) => {
    name = (e.target as HTMLInputElement).value.trim();
    remember();
    $('[data-bd-name]').textContent = name || 'Building';
  });
  // The settings as switches, buttons and pictures; dressed again whenever some are drawn anew.
  Object.assign(PICKS, BUILDING_PICKS);
  listenFriendlyControls(form);
  mountFriendlyControls(form);
  listenTextures(form);
  listenPictures(form, notice);
  // A room on the plan of the floors opens its textures.
  $('[data-bd-floors]').addEventListener('click', (e) => {
    const room = (e.target as Element).closest<SVGElement>('[data-bd-room-floor]');
    if (!room) return;
    const field = 'flRoom-' + room.dataset.bdRoomFloor;
    openTextures(form, field);
    $('[data-tx-for="' + field + '"]').scrollIntoView({ block: 'nearest' });
  });
  syncTextures(form);
  new MutationObserver(() => {
    mountFriendlyControls(form);
    syncTextures(form);
  }).observe(form, { childList: true, subtree: true });
  // A window's settings opened by hand: the others shut, and it is marked on the wall.
  form.addEventListener('click', (e) => {
    const target = e.target as Element,
      summary = target.closest('[data-bd-hole] > summary'),
      drawn = target.closest<SVGElement>('[data-bd-op]');
    if (summary) {
      e.preventDefault();
      const d = summary.parentElement as HTMLDetailsElement;
      openOpening(d.open ? null : Number(d.dataset.bdHole));
    } else if (drawn) {
      openOpening(Number(drawn.dataset.bdOp));
      form.querySelector('[data-bd-hole="' + drawn.dataset.bdOp + '"]')?.scrollIntoView({ block: 'nearest' });
    }
  });
  // Browse: every building there is, at the scale new ones open at.
  let listed: { scale: number; all: FoundBuilding[] } | null = null;
  const facts = (id: string, title: string, note: string, group: string, b: Edited): FoundBuilding => ({ id, name: title, note, group, size: tableSize(b), parts: buildingLayout(b).parts.length, resize: canResize(b), street: () => !whyNoStreet(b) });
  const browse = createBuildingBrowse({
    host,
    current: () => ({ id: openedFrom, name }),
    async list() {
      const at = chosenScale();
      if (listed?.scale !== at)
        listed = { scale: at, all: (PRESET_GROUPS as readonly (readonly [string, readonly string[]])[]).flatMap(([group, ids]) => ids.flatMap((id: string) => {
          const p = BUILDING_PRESETS.find((q) => q.id === id);
          return p ? [facts(p.id, p.name, p.note, group, atScale(p.building, at).building)] : [];
        })) };
      let saved: FoundBuilding[] = [];
      try {
        saved = (await (await store()).buildings()).flatMap((b) => {
          try {
            return [{ ...facts(b.id, b.name, 'Saved in the Library', 'My buildings', validateBuilding(b.building)), saved: true }];
          } catch (err) {
            // One that cannot be read must not hide the others.
            notice(b.name + ' cannot be opened: ' + (err as Error).message);
            return [];
          }
        });
      } catch (err) {
        notice((err as Error).message);
      }
      return [...saved, ...listed.all];
    },
    open: (b, size) => (b.saved ? open(b.id, size) : startFrom(b.id, size)),
    draw: () => startFrom(DRAW_A_SHAPE),
    row: () => startFrom(A_ROW),
    async saveSet(id, own) {
      const set = buildingSet(id)!, s = await store(), at = chosenScale(), paint = own ? houseColours(readHouse()) : setPaintOf(set), why: string[] = [];
      for (const one of set.buildings) {
        const p = BUILDING_PRESETS.find((q) => q.id === one)!, made = atScale(p.building, at);
        if (made.why) why.push(p.name + ': ' + made.why);
        await s.saveBuilding({ name: p.name, building: made.building, colours: paint, updated: Date.now() });
      }
      notice(why.length ? why.join(' ') : 'Saved in the Library: the ' + set.buildings.length + ' buildings of ' + set.name + '.');
    },
    async openFromSet(id, one, own) {
      await startFrom(one);
      setPaint(own ? houseColours(readHouse()) : setPaintOf(buildingSet(id)!), false);
      history.reset(step());
    },
    async street(b, size) {
      await (b.saved ? open(b.id, size) : startFrom(b.id, size));
      await vary.make(false);
    },
  });
  const plateColours = $<HTMLSelectElement>('[data-bd-plate-colours]');
  plateColours.value = String(savedPlateColours());
  plateColours.addEventListener('input', (e) => e.stopPropagation());
  plateColours.addEventListener('change', (e) => {
    e.stopPropagation();
    savePlateColours(Number(plateColours.value));
    countPlates();
  });
  // The thinnest wall to print, kept for next time and shared with the Wall thickness view.
  $<HTMLInputElement>('[data-bd-thinnest]').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (input.validity.valid && input.valueAsNumber > 0) saveThinnest(input.valueAsNumber);
    sync();
  });
  host.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    try {
      const d = b.dataset;
      if (d.rowBack !== undefined) await backToRow();
      else if (d.rowAlone !== undefined) {
        clearTimeout(timer);
        await rebuild(readForm());
        if (invalid) return;
        await (await store()).saveBuilding({ name, building, colours, updated: Date.now() });
        notice('Saved in the Library: ' + name + ', as a building of its own.');
      } else if (d.bdBrowse !== undefined) await browse.show();
      else if (d.bdGo) {
        // The wall chosen stays chosen from Walls to Doors and windows and back.
        const kept = selected && (d.bdGo === 'walls' || d.bdGo === 'open') && wallParts(wall).includes(selected);
        if (!kept) {
          selected = null;
          peers = [];
          allWalls = true;
          mark();
        } else allWalls = false;
        goTo(d.bdGo as Tab);
        sync();
      } else if (d.bdGoPrint !== undefined) goTo('print');
      else if (d.bdGoDraw !== undefined) {
        view = 'draw';
        canvas.setMode('wall');
        sync();
      } else if (d.bdDone !== undefined) choose([]);
      else if (d.bdOnly !== undefined) {
        const keep = new Set([selected, ...peers]);
        hiddenParts = new Set(parts.map((p) => p.id).filter((id) => !keep.has(id)));
        showHidden();
      } else if (d.bdShowall !== undefined) {
        hiddenParts = new Set();
        showHidden();
      } else if (d.bdEye) {
        const ids = d.bdEye.split(' '),
          off = ids.every((id) => hiddenParts.has(id));
        for (const id of ids) if (off) hiddenParts.delete(id); else hiddenParts.add(id);
        showHidden();
      } else if (d.bdGroup) {
        const key = 'parts:' + d.bdGroup;
        if (!shut.delete(key)) shut.add(key);
        keepFolds(shut);
        sync();
      } else if (d.bdPlate) choose([d.bdPlate]);
      else if (d.bdBack !== undefined) await travel('undo');
      else if (d.bdAllSash) {
        const styled = (s: Edited) => ({ ...s, openings: s.openings.map((o: Edited) => (o.type === 'window' ? { ...o, sash: d.bdAllSash } : o)) });
        const base = readForm();
        await rebuild({ ...styled(base), ...(base.upper && { upper: base.upper.map(styled) }) });
        if (!invalid && isGarage()) drawOpenings();
      } else if (d.bdAllState) {
        const put = (s: Edited) => ({ ...s, openings: s.openings.map((o: Edited) => (o.type === 'window' && !o.counter && !o.flap && !o.shut ? { ...o, state: d.bdAllState } : o)) });
        const base = readForm();
        await rebuild({ ...put(base), ...(base.upper && { upper: base.upper.map(put) }) });
        if (!invalid) drawOpenings();
      } else if (b.dataset.bd === 'undo' || b.dataset.bd === 'redo') await travel(b.dataset.bd);
      else if (b.dataset.bdSection !== undefined) {
        clearTimeout(timer); await rebuild(); if (invalid) return;
        section = Number(b.dataset.bdSection); fillSections(); sync();
      } else if (b.dataset.bdSectionAdd) {
        clearTimeout(timer); const next = addSection(readForm(), section, b.dataset.bdSectionAdd);
        section = next.sections.length - 1; building = next; fillSections(); await rebuild(next);
      } else if (b.hasAttribute('data-bd-section-remove')) {
        clearTimeout(timer); const next = removeSection(readForm(), section); section = 0; building = next; fillSections(); await rebuild(next);
      }
      else if (b.dataset.bdView) {
        const pulled = b.dataset.bdView === 'apart',
          before = apart;
        view = pulled ? 'model' : b.dataset.bdView;
        if (view === 'model') apart = pulled ? apart || 0.7 : 0;
        sync();
        if (view === 'model' && parts.length) {
          show();
          if (before !== apart) viewport!.fitView();
        }
      } else if (d.bdRoofDamage) await switchRoofDamage(d.bdRoofDamage);
      else if (b.dataset.bdRoof) {
        const next = { ...readForm(), roof: b.dataset.bdRoof };
        // Only a flat roof is arched.
        if (next.roof !== 'flat') next.arch = 0;
        // Gutters only along eaves; no rooflights in a vault.
        if (!['slope', 'gable', 'hip'].includes(next.roof)) Object.assign(next, { gutters: false, downpipes: 'none' });
        if (next.roof === 'vault') Object.assign(next, { rooflights: [], roofDamage: null });
        // Dormers stand on sloped panels only.
        if (!['slope', 'gable', 'hip', 'gambrel', 'mansard'].includes(next.roof)) next.dormers = [];
        // A gambrel or mansard: the upper pitch shallower than the lower.
        if (['gambrel', 'mansard'].includes(next.roof)) next.pitch = Math.min(next.pitch, next.lowerPitch - 10);
        // A vault is plain or corrugated, and at most a half round over its span.
        if (next.roof === 'vault') {
          if (!['plain', 'metal'].includes(next.roofTexture)) next.roofTexture = 'plain';
          const top = next.upper.at(-1) ?? next;
          const span = next.ridge === 'depth' ? top.width ?? next.width : top.depth ?? next.depth;
          next.rise = Math.max(BUILDING_LIMITS.rise[0], Math.min(next.rise, Math.floor(span / 2)));
        }
        fitted = false;
        await rebuild(next);
        if (!invalid) fillRoofDamage(building.roofDamage);
        // The rise, pitch and arch as the new roof has them, or the next edit reads the old ones back.
        if (!invalid) for (const k of ['rise', 'pitch', 'arch']) form.elements[k].value = building[k];
      } else if (b.dataset.bdEven) {
        const cuts = { ...building.cuts };
        delete cuts[b.dataset.bdEven];
        await rebuild({ ...readForm(), cuts });
      } else if (b.dataset.bdWallTexture !== undefined) {
        // The list this stands for takes it, as if chosen there.
        const field = isSections() ? 'cs-wallTexture' : isFootprint() ? 'ff-wallTexture' : 'fw-wall-' + wall;
        if (isGarage() && allWalls) await rebuild(withStorey(readForm(), storey, { wallTexture: b.dataset.bdWallTexture, wallTextures: {} }));
        else {
          form.elements[field].value = b.dataset.bdWallTexture;
          await rebuild();
        }
        if (!invalid) showTextures();
        // A wall of its own the same as all of them is no longer its own.
        fillWallFinish();
      }
      else if (b.dataset.bdRoofTexture) await rebuild({ ...readForm(), roofTexture: b.dataset.bdRoofTexture });
      else if (b.dataset.bdStorey !== undefined) {
        const next = readForm();
        try {
          building = validateBuilding(next);
        } catch {
          // Keep the last good building; the error stays in view.
        }
        storey = Number(b.dataset.bdStorey);
        openOp = null;
        // The same wall on this storey, if a wall was chosen.
        if (!allWalls) {
          const lit = wallParts(wall);
          selected = lit[0] ?? null;
          peers = lit.slice(1);
          mark();
        }
        drawStoreys();
        drawOpenings();
        sync();
      } else if (b.dataset.bdBayAdd !== undefined) {
        const m = readBays();
        await rebuild({ ...m, types: [...m.types, m.types.at(-1)] });
        drawBays();
      } else if (b.dataset.bdBayRemove !== undefined) {
        const m = readBays();
        await rebuild({ ...m, types: m.types.filter((_: Edited, i: number) => i !== Number(b.dataset.bdBayRemove)) });
        drawBays();
      } else if (b.dataset.bdPlatformStair) {
        await rebuild({ ...readPlatform(), stair: b.dataset.bdPlatformStair });
        drawPlatform();
      } else if (b.dataset.bdMarshalWalls) {
        await rebuild({ ...readMarshal(), walls: b.dataset.bdMarshalWalls });
        drawMarshal();
      } else if (b.dataset.bdMarshalRoof) {
        await rebuild({ ...readMarshal(), roof: b.dataset.bdMarshalRoof });
        drawMarshal();
      } else if (b.dataset.bdPitsDoor) {
        await rebuild({ ...readPits(), door: b.dataset.bdPitsDoor });
        drawPits();
      } else if (b.dataset.bdGantryType) {
        fitted = false;
        const type = b.dataset.bdGantryType;
        // A box sign belongs to a half gantry only; a footbridge has no board, so no text.
        await rebuild({ ...readGantry(), type, ...(type !== 'half' && { sign: false }), ...(type === 'bridge' && { text: '' }) });
        // Its fields as built: no box sign ticked off a half gantry, no text on a footbridge.
        // Refused, the fields stay as typed, the error in view.
        if (invalid) drawGantry();
        else fillGantry(building);
      } else if (b.dataset.bdStandShape) {
        const next = readStand();
        next.curve = b.dataset.bdStandShape === 'curved' ? { radius: Number(form.elements.gRadius.value) || 450, angle: Number(form.elements.gAngle.value) || 45, facing: form.elements.gFacing.value || 'in' } : null;
        fitted = false;
        await rebuild(next);
        // Its fields as built.
        // Refused, the fields stay as typed, the error in view.
        if (invalid) drawStand();
        else fillStand(building);
      } else if (b.dataset.bdRooms !== undefined) {
        // One room, or two of half the width or depth each.
        const base = readForm();
        const along = b.dataset.bdRooms;
        const half = along && Math.round(base[along] / 2);
        const next = withRooms(base, along ? { along, sizes: base.rooms?.along === along ? base.rooms.sizes : [half, base[along] - (half as number)] } : null);
        fitted = false;
        await rebuild(keepFloors(building, next));
        drawRooms();
        form.elements.doorWidth.value = building.doorWidth;
      } else if (b.dataset.bdFpStorey !== undefined) {
        storey = Number(b.dataset.bdFpStorey);
        drawFpStoreys();
        canvas?.render?.();
      } else if (b.dataset.bdFpAddStorey !== undefined) {
        const base = readForm();
        fitted = false;
        storey = base.upper.length + 1;
        await rebuild({ ...base, upper: [...base.upper, { ...FOOTPRINT_UPPER, openings: [] }] });
        drawFpStoreys();
      } else if (b.dataset.bdFpAddCourt !== undefined) {
        const base = readForm();
        const court = freeCourtyard(base);
        if (!court) showError('There is no room for a courtyard: it needs ' + COURTYARD.least + ' mm across inside its walls, ' + COURTYARD.clear + ' mm clear of the walls round it.');
        else {
          fitted = false;
          await rebuild({ ...base, roofShape: courtRoof(base), courtyards: [...(base.courtyards ?? []), court] });
          form.elements.fpRoofShape.value = building.roofShape;
          drawFpCourts();
          drawFpStoreys();
        }
      } else if (b.dataset.bdFpRemoveCourt !== undefined) {
        const base = readForm();
        const k = Number(b.dataset.bdFpRemoveCourt);
        const gone = new RegExp('^court-' + (k + 1) + '-');
        // Its walls' windows and doors go with it; the courtyards after it are numbered on.
        const renumber = (wall: string) => wall.replace(/^court-(\d+)-/, (m: string, n: string) => (Number(n) > k + 1 ? 'court-' + (Number(n) - 1) + '-' : m));
        const keep = (st: Edited) => ({ ...st, openings: st.openings.filter((o: Edited) => !gone.test(o.wall)).map((o: Edited) => ({ ...o, wall: renumber(o.wall) })), wallTextures: Object.fromEntries(Object.entries(st.wallTextures ?? {}).filter(([w]) => !gone.test(w)).map(([w, t]) => [renumber(w), t])), ...(st.damage && { damage: st.damage.filter((d: Edited) => !gone.test(d.wall)).map((d: Edited) => ({ ...d, wall: renumber(d.wall) })) }), ...(st.trims && { trims: trimsLeft({ ...st, openings: st.openings.filter((o: Edited) => !gone.test(o.wall)) }, (wall) => gone.test(wall)).map((t) => ({ ...t, wall: renumber(t.wall) })) }) });
        fitted = false;
        await rebuild({ ...base, ...keep(base), upper: base.upper.map(keep), courtyards: base.courtyards.filter((_: Edited, i: number) => i !== k) });
        drawFpCourts();
        drawFpStoreys();
      } else if (b.dataset.bdFpRemoveStorey !== undefined) {
        const base = readForm();
        const keep = storey - 1;
        fitted = false;
        storey = keep;
        await rebuild({ ...base, upper: base.upper.slice(0, keep) });
        drawFpStoreys();
      } else if (b.dataset.bdAddItem !== undefined) {
        const base = readForm();
        const type = PROPS.find((p) => !base.items.some((it: Edited) => it.type === p.id))?.id;
        if (type) {
          await rebuild({ ...base, items: [...base.items, { type, count: 1 }] });
          fillProps(building);
        }
      } else if (b.dataset.bdRemoveItem !== undefined) {
        const base = readForm();
        await rebuild({ ...base, items: base.items.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveItem)) });
        fillProps(building);
      } else if (b.dataset.bdAddProp !== undefined) {
        const base = readForm();
        const prop = freeProp(base, 'tyre-stack') ?? freeProp(base, 'cone');
        if (!prop) showError('There is no room for a prop on the ground floor: put one outside, on the table.');
        else {
          await rebuild({ ...base, props: [...base.props, prop] });
          drawBuildingProps();
        }
      } else if (b.dataset.bdAddPartition !== undefined) {
        const base = readForm();
        const p = freePartition(base);
        if (!p) showError('There is no room for a partition across the ground floor: set one where it goes.');
        else {
          await rebuild(keepFloors(building, { ...base, partitions: [...(base.partitions ?? []), p] }));
          drawInside();
        }
      } else if (b.dataset.bdAddStairs !== undefined) {
        const base = readForm();
        const q = freeStairs(base);
        if (!q) showError('There is no room for stairs on the ground floor, clear of its walls and the frame under the floor above.');
        else {
          await rebuild({ ...base, stairs: [...(base.stairs ?? []), q] });
          drawInside();
        }
      } else if (b.dataset.bdRemovePartition !== undefined) {
        const base = readForm();
        await rebuild(keepFloors(building, { ...base, partitions: base.partitions.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemovePartition)) }));
        drawInside();
      } else if (b.dataset.bdRemoveStairs !== undefined) {
        const base = readForm();
        await rebuild({ ...base, stairs: base.stairs.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveStairs)) });
        drawInside();
      } else if (b.dataset.bdAddBreach !== undefined) {
        const base = readForm();
        if (isShaped()) {
          try {
            const next = addShellBreak(base, trimLevel());
            if (!next) throw Error('There is no room for a broken piece here: its walls have windows or doors everywhere.');
            building = next;
            drawBreaches();
            await rebuild(next);
          } catch (err) {
            showError((err as Error).message);
          }
          return;
        }
        const breach = freeBreach(base);
        if (!breach) showError('There is no room for a broken piece: its walls have windows or doors everywhere.');
        else {
          await rebuild({ ...base, damage: [...(base.damage ?? []), breach] });
          drawBreaches();
        }
      } else if (b.dataset.bdDress !== undefined) await dressAll();
      else if (b.hasAttribute('data-bd-add-trim')) await changeTrims((q) => addTrim(validateBuilding(q), trimLevel()));
      else if (b.dataset.bdRemoveTrim) await changeTrims((q) => withTrims(q, trimLevel(), trimsOf(q, trimLevel()).filter((_, i) => i !== Number(b.dataset.bdRemoveTrim))));
      else if (b.dataset.bdAddDress) await addDress(b.dataset.bdAddDress);
      else if (b.dataset.bdRemoveDress) {
        const [key, i] = b.dataset.bdRemoveDress.split(':');
        await removeDress(key, Number(i));
      } else if (b.dataset.bdAddPatch !== undefined) await addPatch();
      else if (b.dataset.bdPatchPlace !== undefined) {
        const [i, id] = b.dataset.bdPatchPlace.split(':'), s = storeyOf(readForm(), storey);
        for (const [key, v] of Object.entries(patchPlace(id, wallLength(s, form.elements['pa-wall-' + i].value), s.height))) form.elements['pa-' + key + '-' + i].value = String(v);
        await rebuild();
      } else if (b.dataset.bdRemovePatch !== undefined) {
        const next = readForm(),
          patches = storeyOf(next, storey).patches.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemovePatch));
        building = withStorey(building, storey, { patches });
        drawPatches();
        await rebuild(withStorey(next, storey, { patches }));
      } else if (b.dataset.bdRemoveBreach !== undefined) {
        const base = readForm();
        if (isShaped()) {
          building = withDamage(base, trimLevel(), damageOf(base, trimLevel()).filter((_, i) => i !== Number(b.dataset.bdRemoveBreach)));
          drawBreaches();
          await rebuild(building);
          return;
        }
        await rebuild({ ...base, damage: base.damage.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveBreach)) });
        drawBreaches();
      } else if (b.dataset.bdRemoveProp !== undefined) {
        const base = readForm();
        await rebuild({ ...base, props: base.props.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveProp)) });
        drawBuildingProps();
      } else if (b.dataset.bdDetail) {
        const base = readForm();
        if (!canDetail(base)) showError('A container has its own details: choose no container first.');
        else {
          const next = b.dataset.bdDetail === 'simple' ? simple(base) : detailed(base);
          await rebuild(next);
          fill(building);
        }
      } else if (b.dataset.bdAddDormer !== undefined) {
        const base = readForm();
        const dormer = freeDormer(base);
        if (!dormer) showError('There is no room for a dormer on this roof. ' + ((freeDormer as Why).why ?? ''));
        else {
          await rebuild({ ...base, dormers: [...base.dormers, dormer] });
          drawFittings();
        }
      } else if (b.dataset.bdRemoveDormer !== undefined) {
        const base = readForm();
        await rebuild({ ...base, dormers: base.dormers.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveDormer)) });
        drawFittings();
      } else if (b.dataset.bdLowRelief !== undefined) {
        // Checked before anything changes; one step back with Undo.
        const { building: shallow, dropped } = lowRelief(validateBuilding(readForm()) as Parameters<typeof lowRelief>[0]);
        await rebuild(shallow);
        fill(building);
        message('In low relief: ' + shallow.depth + ' mm deep, its back open.' + (dropped.length ? ' Left out: ' + dropped.join(', ') + '.' : '') + ' Undo brings it back.');
      } else if (b.dataset.bdAddExtra !== undefined) {
        const type = b.dataset.bdAddExtra as ExtraType;
        // A shop front takes the place of the roof's overhang there.
        const base = type === 'front' ? { ...readForm(), overhangFront: 0 } : readForm();
        const extra = freeExtra(base, type);
        if (extra) {
          if (type === 'front') host.querySelector<HTMLInputElement>('[name="overhangFront"]')!.value = '0';
          await rebuild({ ...base, extras: [...base.extras, extra] });
          drawFittings();
        }
      } else if (b.dataset.bdRemoveExtra !== undefined) {
        const base = readForm();
        await rebuild({ ...base, extras: base.extras.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveExtra)) });
        drawFittings();
      } else if (b.dataset.bdAddLight !== undefined) {
        const base = readForm();
        const light = freeRooflight(base);
        if (!light) showError('There is no room for another rooflight on this roof.');
        else {
          await rebuild({ ...base, rooflights: [...base.rooflights, light] });
          drawFittings();
        }
      } else if (b.dataset.bdRemoveLight !== undefined) {
        const base = readForm();
        await rebuild({ ...base, rooflights: base.rooflights.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveLight)) });
        drawFittings();
      } else if (b.dataset.bdAddRoom !== undefined) {
        const base = readForm();
        const sizes = [...base.rooms.sizes, base.rooms.sizes.at(-1)];
        fitted = false;
        await rebuild(keepFloors(building, withRooms(base, { ...base.rooms, sizes })));
        drawRooms();
        form.elements.doorWidth.value = building.doorWidth;
      } else if (b.dataset.bdRemoveRoom !== undefined) {
        const base = readForm();
        const gone = Number(b.dataset.bdRemoveRoom),
          sizes = base.rooms.sizes.filter((_: Edited, i: number) => i !== gone);
        // The rooms after it are numbered on, each with its own floor; with partitions as well, they are found by their place.
        const plain = !(base.partitions ?? []).some((q: Edited) => q.storey === 0);
        const floorTextures = Object.fromEntries(Object.entries(base.floorTextures ?? {}).flatMap(([k, t]) => (Number(k) === gone + 1 ? [] : [[Number(k) > gone + 1 ? String(Number(k) - 1) : k, t]])));
        const next = { ...base, rooms: { ...base.rooms, sizes } };
        fitted = false;
        await rebuild(plain ? { ...next, floorTextures } : keepFloors(building, next));
        drawRooms();
      } else if (b.dataset.bdAddStorey !== undefined) {
        const base: Edited = validateBuilding(readForm());
        const top = storeyOf(base, base.upper.length);
        const next = { ...base, upper: [...base.upper, { ...UPPER_DEFAULTS, width: top.width, depth: top.depth, openings: [] }] };
        fitted = false;
        storey = next.upper.length;
        building = validateBuilding(next);
        drawStoreys();
        drawOpenings();
        await rebuild(building);
      } else if (b.dataset.bdRemoveStorey !== undefined) {
        const base = readForm();
        // A storey above the one removed goes with it: it stood on it.
        const next = { ...base, upper: base.upper.slice(0, storey - 1), damage: (base.damage ?? []).filter((d: Edited) => (d.storey ?? 0) < storey) };
        fitted = false;
        storey -= 1;
        building = { ...building, upper: next.upper, damage: next.damage };
        drawStoreys();
        drawOpenings();
        await rebuild(next);
      } else if (b.dataset.bdWall) {
        const next = readForm();
        allWalls = b.dataset.bdWall === 'all';
        if (!allWalls) wall = b.dataset.bdWall;
        openOp = null;
        // Its parts light up on the model.
        const lit = allWalls ? [] : wallParts(wall);
        selected = lit[0] ?? null;
        peers = lit.slice(1);
        mark();
        try {
          building = validateBuilding(next);
        } catch {
          // Keep the last good building; the error stays in view.
        }
        drawOpenings();
        sync();
      } else if (b.dataset.bdAdd) await addOpening(b.dataset.bdAdd);
      else if (b.dataset.bdAddLetters !== undefined) await addLetters();
      else if (b.dataset.bdRemoveLetters !== undefined) {
        const next = readForm();
        const lettering = storeyOf(next, storey).lettering.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemoveLetters));
        building = withStorey(building, storey, { lettering });
        drawOpenings();
        await rebuild(withStorey(next, storey, { lettering }));
      }
      else if (b.dataset.bdRemove !== undefined) {
        const next = readForm();
        const openings = storeyOf(next, storey).openings.filter((_: Edited, i: number) => i !== Number(b.dataset.bdRemove));
        building = withStorey(building, storey, { openings });
        drawOpenings();
        await rebuild(withStorey(next, storey, { openings }));
      } else if (b.dataset.bdPart) choose(b.dataset.bdIds?.split(' ') ?? [b.dataset.bdPart]);
      else if (b.hasAttribute('data-bd-check')) await runCheck();
      else if (b.dataset.bd === 'export') await exportKit();
      else if (b.dataset.bd === 'save') await save();
    } catch (err) {
      notice((err as Error).message);
    }
  });
  // A new building: the plain garage, one of the standard buildings, or a
  // plain shape to draw (Home's Draw a shape), opened in Draw on its plan.
  async function startFrom(id?: string, size: TableSize | null = null) {
    const drawing = id === DRAW_A_SHAPE;
    const preset = drawing ? null : BUILDING_PRESETS.find((p) => p.id === id);
    // At the scale chosen last; one that does not fit it there opens at 1:32 and says why.
    const scaled = atScale(drawing ? BLANK_SHAPE : id === A_ROW ? { kind: 'terrace', number: 1 + Math.floor(Math.random() * 999) } : preset?.building ?? {}, chosenScale());
    // In a size of your own: refused before anything changes.
    const made = size ? resizeToTable(scaled.building, size) : { building: scaled.building, dropped: [] };
    if (scaled.why) notice(scaled.why);
    clearTimeout(timer);
    building = made.building;
    name = drawing ? 'Building' : id === A_ROW ? 'Row of houses' : preset?.name ?? 'Garage';
    if (drawing) view = 'draw';
    else if (view === 'draw') view = 'model';
    asNew();
    openedFrom = preset?.id ?? '';
    lent = false;
    // A standard building starts in its own colours; New building by material.
    // No preset: by material.
    const house = readHouse();
    colours = house.every && preset ? houseColours(house) : presetColours(preset?.id as string);
    fillColours();
    afresh();
    await rebuild(building);
    // Its walls known, the drawing on its plan.
    if (drawing) canvas.setMode('plan');
    sayDropped(made.dropped);
  }
  // A building at a scale, or at 1:32 where it does not fit it.
  function atScale(b: unknown, at: ModelScale): { building: Edited; why?: string } {
    const own = validateBuilding(b as Edited);
    if (at === BASE_SCALE) return { building: own };
    try {
      return { building: validateBuilding(scaleBuilding(own, at)) };
    } catch (err) {
      return { building: own, why: 'At 1:' + at + ' it would not fit, so it opens at 1:32: ' + (err as Error).message };
    }
  }
  // A house of a row opened by itself, with the row it goes back to.
  async function openHouse(i: number) {
    clearTimeout(timer);
    // any: the row with its settings as they are in the form.
    const row: Edited = validateBuilding(rowFrom(readForm(), building)), house = row.houses[i], back = { row, i, name: name || 'the row', savedId, openedFrom };
    building = validateBuilding(house.building);
    name = house.name;
    colours = checkColours(house.colours);
    fillColours();
    history.reset(step());
    if (view === 'draw') view = 'model';
    afresh();
    inRow = { ...back, was: houseText(building) };
    accepted = structuredClone(building);
    await rebuild(building);
  }
  const houseText = (b: Edited) => JSON.stringify([b, name, colours]);
  /** The row, with the house that is open as it is now. */
  const rowNow = (): Edited => {
    const { row, i, was } = inRow!;
    return houseText(accepted) === was ? row : withBuilding(row, () => putHouse(row, i, { name: name || 'House ' + (i + 1), building: accepted as never, colours, own: true }));
  };
  async function backToRow() {
    clearTimeout(timer);
    await rebuild(readForm());
    if (!inRow || invalid) return;
    const { row, i, name: called, savedId: id, openedFrom: from } = inRow, next = rowNow();
    building = row;
    name = called;
    savedId = id;
    openedFrom = from;
    colours = checkColours(null);
    fillColours();
    history.reset(step());
    afresh();
    rowPanel.focus('h' + (i + 1) + '-');
    await rebuild(next);
  }
  // Another building: nothing of the last one chosen, hidden or open.
  function afresh() {
    inRow = null;
    storey = 0;
    selected = null;
    peers = [];
    allWalls = true;
    openOp = null;
    hiddenParts = new Set();
    pictures.clear();
    $('[data-bd-current]').innerHTML = '';
    tab = 'size';
    fitted = false;
    fill(building);
    $('.bd-parts').scrollTop = 0;
  }
  const sayDropped = (dropped: string[]) => {
    if (dropped.length) notice('It is the size you asked for. Left out, for want of room: ' + droppedText(dropped) + '.');
  };
  async function open(id: string, size: TableSize | null = null) {
    // While it loads, the settings shown are the last building's: no edits to them, they would be lost.
    host.dataset.bdOpening = id;
    form.inert = true;
    let saved, made;
    try {
      saved = await (await store()).building(id);
      made = size ? resizeToTable(saved.building, size) : null;
    } finally {
      form.inert = false;
      delete host.dataset.bdOpening;
    }
    clearTimeout(timer);
    building = made?.building ?? saved.building;
    lent = false;
    name = saved.name;
    // In another size it is a new building: the saved one stays as it is.
    savedId = made ? null : saved.id;
    openedFrom = saved.id;
    // Saved before it had colours: by material.
    colours = checkColours(saved.colours ?? null);
    history.reset(step());
    fillColours();
    afresh();
    await rebuild(building);
    sayDropped(made?.dropped ?? []);
  }

  // A building of a layout, changed here and given back: not one of the Library.
  // The building that was open here is put back afterwards.
  let before: { building: typeof building; name: string; savedId: typeof savedId; colours: typeof colours } | null = null;
  async function showOther(title: string, wanted: AnyBuilding, id: typeof savedId) {
    building = validateBuilding(wanted);
    name = title;
    history.reset(step());
    savedId = id;
    openedFrom = id ?? '';
    afresh();
    await rebuild(building);
  }
  async function borrow(title: string, borrowed: AnyBuilding) {
    if (inRow) await backToRow();
    clearTimeout(timer);
    if (!lent) before = { building: validateBuilding(readForm()), name, savedId, colours };
    lent = true;
    colours = checkColours({ ...colours, aged: undefined });
    await showOther(title, borrowed, null);
  }
  return {
    borrow,
    /** The lent building as it is now, or null when another was opened since. */
    async borrowed(): Promise<AnyBuilding | null> {
      if (!lent) return null;
      if (inRow) await backToRow();
      lent = false;
      clearTimeout(timer);
      await rebuild(readForm());
      const made = structuredClone(building);
      if (before) {
        colours = before.colours;
        fillColours();
        await showOther(before.name, before.building, before.savedId);
        before = null;
      }
      return made;
    },
    keydown(e: KeyboardEvent) {
      if (browse.shown) return;
      if (e.key === 'Escape' && selected && !(e.target as Element).matches('input,textarea,select')) return choose([]);
      if (!(e.ctrlKey || e.metaKey) || (e.target as Element).matches('input,textarea,select')) return;
      const action = e.key.toLowerCase() === 'z' ? (e.shiftKey ? 'redo' : 'undo') : e.key.toLowerCase() === 'y' ? 'redo' : e.key.toLowerCase() === 's' ? 'save' : null;
      if (action) { e.preventDefault(); (action === 'save' ? save() : travel(action)).catch(err => notice((err as Error).message)); }
    },
    async show() {
      browse.close();
      fill(building);
      await rebuild(building);
    },
    open,
    start: startFrom,
    resize: () => viewport?.resize(),
  };
  async function travel(direction: 'undo' | 'redo') {
    clearTimeout(timer);
    const snapshot = history[direction]();
    building = snapshot.building; name = snapshot.name; colours = snapshot.colours;
    if (snapshot.doc !== doc) {
      places.set(doc, { savedId, openedFrom });
      doc = snapshot.doc;
      ({ savedId, openedFrom } = places.get(doc) ?? { savedId: null, openedFrom: '' });
    }
    fillColours();
    storey = Math.min(storey, building.upper?.length ?? 0);
    selected = null;
    peers = [];
    openOp = null;
    fill(building);
    await rebuild(building, { record: false });
  }
}
