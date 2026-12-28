// A building as a kit: a base plate as high as the track, four walls that
// drop into a groove in it and meet at mitred corners, a roof, a door
// insert, and windows and doors cut into any wall, with frames if wanted.
// Up to two more storeys stand on top, each a building of its own size on a
// floor slab: its own height, windows, doors and wall texture. The roof sits
// on the top storey. Every part prints flat without supports. Sizes are toy
// proportions for 1:32 by default: a one-car garage is about 120 × 180 mm
// and 75 mm high and takes practically any slot car.

import { isRailingStyle, braceLights, railingOpenings, railingPanel, type RailingStyle } from './railing-panel.ts';
import { markFrames } from './frame-material.ts';
import { isLattice, latticePanel, type LatticeStyle } from './lattice.ts';
import { WAY_KINDS, buildWay, checkWay, isWay, wayExtent, wayParts } from './way-up.ts';
import { isLaid, patternOf } from './textures/registry.ts';
import { floorsMoved, roomsWithin, type FloorRoom, type PlanRect } from './floor-rooms.ts';
import { cutDepth, jointPolygons, DRAWN, FINISH_DEFAULTS, ROOF_TEXTURES, TEXTURE_DEFAULTS, TEXTURE_LIMITS, bandTop, checkFinish, checkFloor, checkPatches, checkRelief, checkWear, faceCuts, finishJoints, floorFinish, isCut, patchBoxes, patchFaces, isTextured, roofSink, roomIn, sinkOf, painted, roofJoints, tagged, textureOf } from './building-texture.ts';
import { dusted } from './wall-finish.ts';
import { JOINT, planCuts, plateRoom, seamRegion, tabPlaces, validateCuts } from './building-cuts.ts';
import { buildGrandstand, grandstandLayout, validateGrandstand } from './grandstand.ts';
import { buildGantry, gantryLayout, validateGantry } from './gantry.ts';
import { buildPitModule, pitModuleLayout, validatePitModule } from './pit-module.ts';
import { buildMarshalPost, marshalPostLayout, validateMarshalPost } from './marshal-post.ts';
import { buildFlagPost, flagPostLayout, validateFlagPost } from './flag-post.ts';
import { billboardLayout, buildBillboard, validateBillboard } from './billboard.ts';
import { glassLights } from './roof-lantern.ts';
import { buildExtras, buildSlope, checkExtras, cutForExtras, extraFeet, extraMounts, extraName, extraParts, firstCar, hasShopFront, isHigh, onItsWall, roofExtras, scaffoldsOf, shopFrontGlue } from './extras.ts';
import { isPaddock } from './paddock-extras.ts';
import type { Extra } from './extras.ts';
import type { Mount } from './signs-place.ts';
import { PATCHES, type WallPatch } from './wall-patches.ts';
import { BREAK_EDGES, BREAK_KEYS, BREAK_KINDS, BREAK_LIMITS, barePaint, behindJoints, breakOutline, brickTag, materialAt, isOldBreak, rubbleHeap, skinDepth, unitsOn, type BreakMore, type BreakWall } from './wall-breaks.ts';
import { asBuilt, checkUnfinished, lowestOf, shortWalls, unbuilt, wallLine, type ShortWall, type Unfinished } from './half-built.ts';
import type { OnWall, WallPlace } from './wall-room.ts';
import { buildCanopy, canopyLayout, validateCanopy } from './canopy.ts';
import { buildStage, stageLayout, validateStage } from './stage.ts';
import { buildSwitchback, switchbackLayout, validateSwitchback } from './switchback.ts';
import { benchLayout, buildBench, validateBench } from './bench.ts';
import { RALLY_KINDS } from './rally-kinds.ts';
import { buildTyreBridge, tyreBridgeLayout, validateTyreBridge } from './tyre-bridge.ts';
import { buildPicnic, picnicLayout, validatePicnic } from './picnic.ts';
import { buildPlatform, platformLayout, validatePlatform } from './viewing-platform.ts';
import { buildWalkway, validateWalkway, walkwayLayout } from './walkway.ts';
import { buildPitBays, pitBaysLayout, validatePitBays } from './pit-bays.ts';
import { buildSteel, checkSteel, columnPlaces, steelIds } from './steel-frame.ts';
import type { Steel, SteelRoom, SteelStorey } from './steel-frame.ts';
import { checkContainer, containerRoof, containerScale, containerWall } from './container-details.ts';
import { kitShapes } from './kit-shapes.ts';
import { LEAST, checkThickness, detailScale, thicknessOf, thicknessRoles, thicknessTable, withBuilding } from './thickness.ts';
import type { Thickness } from './thickness.ts';
import { checkScale, limitsAt } from './model-scale.ts';
import { DETAIL } from './detail-sizes.ts';
import { HEAD, TRIM, checkOpeningShape, openingShapes, outlineOf, overOf, sashLayers, sideOf, underOf } from './opening-shapes.ts';
import { PROP_GAP, checkPropList, placeProp, propFootprint, propOf, propPartIds } from './props.ts';
export { propPartIds };
import { buildPropsKit, propsLayout, validatePropsKit } from './props-kit.ts';
import { buildFitTest, fitTestLayout, validateFitTest } from './fit-test.ts';
import { LETTERING, checkText, fitHeight, letterDepth, raisedText, textShape, textWidth } from './lettering.ts';
import { validateConnected, connectedLayout, buildConnected } from './connected-building.ts';
import { validateFootprint, footprintLayout, buildFootprint } from './footprint-building.ts';
import type { CrossSection, Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import type { PlateSize } from './drive-through.ts';
import type { CutFlat, CutPlan, CutWall, SeamStep } from './building-cuts.ts';
import { roundRims } from './rounded-rims.ts';
import { checkAgainstBackdrop, checkBackdrop, ledgeAt, setAgainst, type Backdrop } from './backdrop.ts';
import { checkAgainstNeighbour, checkJoined, ledgesOf, trimJoined, type JoinedSide } from './party-walls.ts';
import { checkDropBack, gripCut, gripsOf, liftOf } from './drop-back.ts';
import { isOpen, openStrips, passageMouths, passageStrip, passagesOf, withStones, type PassageSettings } from './passage.ts';
import { floorHoles, roofVents, slotSection, wallHoles, withRim, type WallHole } from './wall-holes.ts';
import { carFronts, carRoom, deviceRoom, type CarSettings, type DeviceSettings } from './floor-places.ts';
import { checkHole, checkPlace, type Thing } from './inside-room.ts';
import { slopeLift } from './slope-plinth.ts';
import { checkLift, checkTies, leadIn, tieParts, type LiftOff, type TieRoom } from './lift-off.ts';
import { facing, toolsOf } from './plain-kind.ts';
import type { KeepOut, TextureSettings } from './building-texture.ts';
import type { Opening as OutlinedOpening, Relief } from './opening-shapes.ts';
import { checkRoofDamage, cutFrame, damagedRoof, inCorner } from './roof-damage.ts';
import type { DamagedRoof, DamagePlace, OnRoof, RoofDamage } from './roof-damage.ts';
import { MOST_STEPS, checkHandle } from './trim-doors.ts';
import { checkGroup } from './trim-windows.ts';
import { ROOF_TRIM_KEYS, buildStepRoofs, checkRoofEdge, checkStepSettings, edgedRoof, stepRoofDeep, stepRoofLayout, stepRoofsOf, type RoofTrim } from './trim-roof.ts';
import { checkFlatFinish, clearKerbs, feltOn, freeTop, hiddenTabs, hidesSeams, kerbOn, kerbWide, skinOf, type Kerb } from './trim-flat.ts';
import { checkTrims, trimStrips, trimsOut, type TrimStrip } from './trim-strips.ts';
import { bandsOut, brickBands, checkBrickBands, courseOf, isBrick, type BrickBand } from './brick-bands.ts';
import { advertCoats, checkAdverts, type Advert } from './painted-adverts.ts';
import { checkClimbers, climberFoliage, climberOut, type Climber } from './climbers.ts';
import { BOX, DRESSING_KEYS, checkDressing } from './window-dressing.ts';
import type { Dressing } from './window-dressing.ts';
import { boardedUp, brickedUp, brokenLight, brokenWindow, checkOpeningState, hasSurround, insertOf } from './opening-state.ts';

/** A wall of a storey, as you look at the building from outside. */
export type Wall = 'front' | 'left' | 'back' | 'right';
/** A box on the plan [x0, y0, x1, y1], or a rectangle [u0, z0, u1, z1] in a wall's plane. */
export type Rect = [number, number, number, number];
/** A plane that keeps what is on its side of it: its normal and offset, as trimByPlane takes them. */
export type Keep = [Vec3, number];

/** A window or door as checked, in a wall; an open storey's band of panes has only some of it. */
export interface BuildingOpening extends Dressing {
  wall: Wall;
  type: string;
  at: number;
  width: number;
  height: number;
  sill: number;
  frame: boolean;
  /** A window's panes across and up. */
  across?: number;
  up?: number;
  /** A door's step in front of it. */
  step?: boolean;
  /** A serving hatch: a counter under the window, a flap over it at its angle. */
  counter?: boolean;
  flap?: boolean;
  flapAngle?: number;
  shape?: string;
  ledge?: boolean;
  lintel?: boolean;
  shutters?: boolean;
  leaf?: string;
  swing?: boolean;
  /** A set-back window, what stands over a lintelled opening, a door's pilasters (opening-shapes.ts); not there when not chosen. */
  sash?: string;
  head?: string;
  jambs?: boolean;
  /** What its door is opened by, and how many steps are in front of it when more than one (trim-doors.ts). */
  handle?: string;
  steps?: number;
  /** How many windows are in its one frame (trim-windows.ts); not there for one. */
  group?: number;
  /** A striped awning over a window or a door: how far it reaches out, mm. Not there when 0. */
  awning?: number;
  /** 'round' for one that bows out and down; not there when it slopes. */
  awningShape?: string;
  /** Boarded up, bricked up or broken (opening-state.ts); not there when as new. */
  state?: string;
  statePattern?: number;
  stateFill?: string;
  /** A pane of the open band of an open storey. */
  open?: boolean;
  /** Where a passage comes out (passage.ts): its settings, and how wide the stones round it are. */
  mouth?: PassageSettings;
  edge?: number;
  /** Made by an add-on, a cable exit, air slots or places for cars: that add-on, and the slots cut instead of the whole. */
  by?: object;
  slots?: number[][];
}
/** A line of lettering on a wall: its middle at `at` along it and `up` above the floor. */
export interface Lettering {
  wall: Wall;
  text: string;
  at: number;
  up: number;
  height: number;
  cut: boolean;
}
/** What a storey is built from: the ground floor (the building itself) or a storey above. */
export interface StoreySettings {
  width: number;
  depth: number;
  height: number;
  lettering: Lettering[];
  wallTexture: string;
  wallTextures: Record<string, string>;
  lowerTexture: string;
  lowerHeight: number;
  /** Parts of its walls in another material. */
  patches: WallPatch[];
  /** Rows of brick in another colour or standing out, and signs painted on its walls. */
  brickBands: BrickBand[];
  adverts: Advert[];
  /** Trim strips and raised panels; not there without any. */
  trims?: TrimStrip[];
  openings: BuildingOpening[];
  open: boolean;
  waist: number;
  panes: number;
  lean: number;
  plinth: number;
  cornice: number;
  pilasters: number;
  panels: boolean;
  wallStyle: string;
  /** The floors of its rooms, by number ({ '2': 'tiles' }), and of its balcony ('balcony'); the others have the storey's. */
  floorTextures: Record<string, string>;
  x?: number;
  y?: number;
  balcony?: number;
  balconyAll?: boolean;
  railing?: boolean;
}
/** A storey above the ground floor, as checked: its place on the storey below, its balcony and railing. */
export interface UpperStorey extends StoreySettings {
  x: number;
  y: number;
  balcony: number;
  balconyAll: boolean;
  railing: boolean;
  /** Its floor, or '' for the same as the rest of the building. */
  floorTexture: string;
}
/** A garage door in the front wall: its room's inside from `from` to `to` along the wall. */
export interface GarageDoor {
  x: number;
  width: number;
  height: number;
  from: number;
  to: number;
  room: number;
}
export interface Chimney {
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  /** Built of bricks, stepping out at its top; and so many clay pots on it. */
  brick?: boolean;
  pots?: number;
}
export interface Rooflight {
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Glazing bars across it, from its low side to its high side; not there when 0. */
  bars?: number;
}
export interface Dormer {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Its window, a flat insert, as in a wall. */
  sash?: string;
}
export interface Prop {
  type: string;
  x: number;
  y: number;
  rotation: number;
  storey: number;
}
export interface Breach extends BreakMore {
  wall: Wall;
  at: number;
  width: number;
  depth: number;
}
export interface Partition {
  storey: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  door: { at: number; width: number; height: number } | null;
}
export interface Flight {
  storey: number;
  x: number;
  y: number;
  rotation: number;
}
/** A garage or building as validateBuilding keeps it: every setting there and checked. */
export interface Building extends TextureSettings, StoreySettings, RoofTrim {
  kind: string;
  /** The thicknesses its maker set, by role; the rest keep the kit's own. */
  thickness?: Thickness;
  /** The scale it is made for (model-scale.ts): 1:32 when it has none. */
  scale?: number;
  container: string;
  baseHeight: number;
  doorWidth: number;
  doorHeight: number;
  door: string;
  roof: string;
  pitch: number;
  teeth: number;
  rise: number;
  lowerPitch: number;
  breakAt: number;
  chimney: Chimney | null;
  rooflights: Rooflight[];
  dormers: Dormer[];
  props: Prop[];
  leaveOut: string[];
  damage: Breach[];
  partitions: Partition[];
  stairs: Flight[];
  gableFront: string;
  gableSteps: number;
  gutters: boolean;
  downpipes: string;
  quoins: boolean;
  bands: boolean;
  corniceStyle: string;
  ridgeTiles: boolean;
  /** A stepped gable in the texture of its wall, a stone on each step, a hatch in it; roofing felt in strips on a flat roof. */
  gableStones: boolean;
  felt: boolean;
  /** A shop front, porches, side buildings, set-back entrances, roof units and upright signs (extras.ts). */
  extras: Extra[];
  /** Plants up its walls. */
  climbers: Climber[];
  /** Steel frames inside and steel columns outside (steel-frame.ts). */
  steel: Steel | null;
  /** Tiles gone, bare rafters, a corner down (roof-damage.ts); null for a whole roof. */
  roofDamage: RoofDamage | null;
  /** Still going up: what is not there yet (half-built.ts). */
  unfinished: Unfinished | null;
  /** Whether the roof and the floors lift off without glue (lift-off.ts); null where all is glued. */
  lift: LiftOff | null;
  ridge: string;
  rises: Wall;
  overhangFront: number;
  overhangBack: number;
  overhangLeft: number;
  overhangRight: number;
  /** The sides that stand against a neighbour (party-walls.ts); not there when it stands free. */
  joined?: JoinedSide[];
  /** The side flat against a wall or a board behind the table (backdrop.ts); not there when it has none. */
  backdrop?: Backdrop | null;
  roofTexture: string;
  floorTexture: string;
  play: number;
  upper: UpperStorey[];
  lane: { width: number } | null;
  braces: boolean;
  roofLip: string;
  arch: number;
  roofRailing: boolean;
  numbers: boolean;
  firstNumber: number;
  sign: string;
  signText: string;
  signCut: boolean;
  signWidth: number;
  signHeight: number;
  standType: string;
  standHeight: number;
  standSize: number;
  standShape: string;
  standTaper: number;
  standBraces: boolean;
  /** How a tower or braced frames are filled: one of LATTICES. */
  standLattice: LatticeStyle;
  /** A tower or braced frames: how far each side leans out at its foot, mm. */
  standSpread: number;
  /** What a stand of legs, a tower or frames is made of. */
  standMaterial: 'steel' | 'timber';
  /** A staircase open at its side, a stringer and a post in place of a wall under the steps. */
  openStairs: boolean;
  railingStyle: string;
  access: string;
  accessWall: Wall;
  accessAt: number;
  accessTo: string;
  rooms: { along: 'width' | 'depth'; sizes: number[] } | null;
  cuts: Record<string, number[]>;
}
/** A storey as storeyStack makes it: where it stands on the ground floor, its floor and eaves, and its part ids. */
export interface Storey {
  n: number;
  width: number;
  depth: number;
  ox: number;
  oy: number;
  floor: number;
  eave: number;
  height: number;
  wallTexture: string;
  wallTextures: Record<string, string>;
  lowerTexture: string;
  lowerHeight: number;
  patches: WallPatch[];
  brickBands: BrickBand[];
  adverts: Advert[];
  trims?: TrimStrip[];
  lettering: Lettering[];
  openings: BuildingOpening[];
  open: boolean;
  lean: number;
  /** `bricks`: how far its rows of brick stand out. */
  relief: { plinth: number; cornice: number; pilasters: number; panels: boolean; bricks: number };
  wallStyle: string;
  /** Its floor, the building's when it has none of its own, and those of its rooms and balcony. */
  floorTexture: string;
  floorTextures: Record<string, string>;
  garage: boolean;
  top: boolean;
  suffix: string;
  label: string;
}
/** A panel of a sloped roof: it rises at slope t along dir from the line dir · p = s0. */
export interface RoofPanel {
  dir: Vec2;
  s0: number;
  t: number;
  id: string;
  name: string;
  /** The half-planes (on the plan) it keeps to, against the panels beside it. */
  keeps?: Keep[];
  /** How far it comes off in the exploded view. */
  apart?: Vec3;
}
/** How the roof stands on the top storey: see roofShape. */
export interface RoofShape {
  t: number;
  panels: RoofPanel[];
  rise: number;
  mitred?: boolean;
  saw?: { dir: Vec2; s0: number; run: number; n: number; w: number };
  vault?: { along: boolean; span: number; c: number; R: number; below: number };
}
/** A part of the kit, without geometry. */
export interface LayoutPart {
  id: string;
  name: string;
  role: string;
}
/** The kit of a building: its parts, storeys and garage doors, without geometry. */
export interface BuildingLayout {
  building: Building;
  storeys: Storey[];
  parts: LayoutPart[];
  doors: GarageDoor[];
}
/**
 * A part of the kit as made: its solid where it stands, and how it prints
 * (turned by `turn`, laid by `lie`, flipped, or its `outward` face up) and
 * comes apart in the exploded view.
 */
export interface KitPart extends LayoutPart {
  solid: Manifold;
  apart: Vec3;
  outward?: Vec3;
  lie?: Vec3;
  turn?: number[];
  flip?: boolean;
  /** A part made in its own shape, not leaned with walls that lean out. */
  shaped?: boolean;
  /** A door's leaf: leaned with its wall all the way down. */
  through?: boolean;
  /** How far in from the face of the wall it lies, for its lean. */
  inset?: number;
  /** Cut to fit the plate: by this key, this long, in this frame [along, across, origin]. */
  cutKey?: string;
  length?: number;
  cutFrame?: [Vec3, Vec3, Vec3];
}
/** A part as printPose turns it. */
export type PosedPart = Pick<KitPart, 'solid' | 'turn' | 'lie' | 'flip' | 'outward'>;
/** A railing along an open edge of a deck: see railingRuns. */
export interface RailingRun {
  id: string;
  name: string;
  from: Vec2;
  d: Vec2;
  out: Vec2;
  length: number;
  z: number;
  storey: Storey;
}
/** A spot for a tab of a frame: see tabSpots. */
export interface TabSpot {
  side: string;
  d: Vec2;
  at: (u: number, v: number) => Vec2;
  u: number;
  p: Vec2;
}
/** Something on the plan with a name, to say what is in the way. */
interface Named {
  name: string;
  box: Rect;
}

export const WALLS: readonly Wall[] = Object.freeze(['front', 'left', 'back', 'right']);
export const WALL_NAMES = Object.freeze({ front: 'Front', back: 'Back', left: 'Left', right: 'Right' });
export const ROOFS = Object.freeze([
  ['flat', 'Flat'],
  ['slope', 'Single slope'],
  ['gable', 'Two-sided'],
  ['hip', 'Hip'],
  ['gambrel', 'Gambrel'],
  ['mansard', 'Mansard'],
  ['sawtooth', 'Sawtooth'],
  ['vault', 'Barrel vault'],
]);
// Fittings: a chimney's cap reaches out this far and is this high, its size
// and height within these; a rooflight's size, its frame's width and height,
// and how close it comes to a wall, a ridge or another fitting; a gutter's
// width, height and walls; a downpipe's side.
export const FITTINGS = thicknessTable({
  cap: 1, capHigh: 2, size: [LEAST, 40], high: [LEAST, 60],
  light: [LEAST, 80], lightFrame: 1.5, lightUp: 1.5, lightsMost: 6, lightBars: 8, lightBar: 1.6, clear: 3, apart: 2,
  gutter: 6, gutterHigh: 4, gutterWall: 1, pipe: 3,
  dormerWide: [LEAST, 80], dormerHigh: [LEAST, 60], dormersMost: 4, dormerPitch: 40, dormerRoof: 2, dormerSill: 2,
}, {}, {
  // The sides of a gutter print at every scale: two lines of a nozzle at least, the channel between them as wide as drawn.
  gutterWall: () => Math.max(detailScale(), 0.8), gutter: () => 4 * detailScale() + 2 * Math.max(detailScale(), 0.8),
}, { except: ['size', 'high', 'light', 'dormerWide', 'dormerHigh', 'lightsMost', 'dormersMost', 'dormerPitch'] });
/**
 * A dormer's shape on its panel p: d along the slope from the panel's line,
 * a across it, front at df, middle at ac; its eave and ridge over the top of
 * the roof at its front, and where they meet the roof going back.
 */
export function dormerShape(shape: RoofShape, d: Dormer, roofThick: number = KIT.roof) {
  const p = roofPanelAt(shape, d.x, d.y);
  if (!p) return null;
  const [dx, dy] = p.dir,
    A: Vec2 = [-dy, dx];
  const df = dx * d.x + dy * d.y - p.s0,
    ac = A[0] * d.x + A[1] * d.y;
  const k = Math.tan((FITTINGS.dormerPitch * Math.PI) / 180),
    hw = d.width / 2;
  // Over the top of the roof at its front: the eave, the ridge.
  const eave = d.height,
    ridge = d.height + k * hw;
  const back = df + ridge / p.t,
    valley = df + eave / p.t;
  // A box on the plan from (a0, d0) to (a1, d1) in its frame.
  const plan = (a0: number, d0: number, a1: number, d1: number): Rect => {
    const pts = [[a0, d0], [a1, d1]].map(([a, dd]) => (dx ? [dx * (dd + p.s0), dx * a] : [-dy * a, dy * (dd + p.s0)]));
    return [Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][0], pts[1][0]), Math.max(pts[0][1], pts[1][1])];
  };
  return { p, A, df, ac, k, hw, eave, ridge, back, valley, plan, foot: plan(ac - hw, df, ac + hw, back), thick: roofThick };
}
/** The window of a dormer as an opening, its sill over the roof at its front; null when there is no room for one. */
export function dormerWindow(d: Dormer) {
  const F = FITTINGS,
    k = Math.tan((F.dormerPitch * Math.PI) / 180);
  const width = d.width - 2 * KIT.wall - 2 * F.dormerSill,
    sill = F.dormerSill + 1,
    height = Math.min(d.height - F.dormerSill, d.height - F.dormerRoof * Math.hypot(k, 1) + k * KIT.wall - 1) - sill;
  if (width <= 2 || height <= 2) return null;
  return { type: 'window', width, height, sill, shape: 'square', ledge: false, lintel: false, shutters: false, leaf: 'open', sash: d.sash ?? 'none', across: width > 14 * detailScale() ? 2 : 1, up: 2 };
}
// A sawtooth roof: each tooth at least this wide along its slope, and its
// glazed face this high, for windows in its north light.
export const SAWTOOTH = Object.freeze({ least: 1, face: 1, pane: 18, bar: 2, edge: 2 });
export const BUILDING_DEFAULTS = Object.freeze({
  kind: 'garage',
  container: 'none', // none, frame, left or right: shipping-container shell and cargo-door end
  width: 120, // outside of the walls, across the door
  depth: 180, // outside of the walls, front to back
  height: 75, // walls, from the top of the base to the eaves
  baseHeight: 10, // as high as the track, so the doorstep is level with the road
  doorWidth: 90,
  doorHeight: 55,
  door: 'roller', // 'roller', 'panel' (up and over), 'open' (an opening without a door) or 'none' (no garage door)
  roof: 'flat', // 'flat', 'slope', 'gable', 'hip' (four sides at one pitch), 'sawtooth' or 'vault'
  pitch: 30, // degrees, for a sloped or two-sided roof
  // A sawtooth roof: so many single slopes side by side, each rising towards
  // `rises`, a glazed north light standing between one and the next.
  teeth: 3,
  // A barrel vault: a half-round or flatter arch, its axis along the ridge, this high over the eaves.
  rise: 40,
  // A gambrel (two sides) or a mansard (four): steep at lowerPitch from the
  // eaves to a break breakAt in from the outside of the walls, then at pitch.
  lowerPitch: 65,
  breakAt: 25,
  // Fittings on the roof. A chimney: { x, y } its middle on the plan of the
  // top storey, from its left and front walls, its size, and how high it
  // stands over the highest point of the roof under it. Rooflights: each
  // { x, y, width, depth } on the plan, a hole through one roof panel with a
  // raised frame round it. Gutters along the eaves of a sloped, two-sided or
  // hip roof, and a downpipe from each at its 'left' or 'right' end as you
  // look at the wall under it, or 'none'.
  chimney: null,
  rooflights: Object.freeze([]),
  // Dormers: each { x, y } the middle of the foot of its front wall on the
  // plan of the top storey, its width, and the height of its front wall over
  // the roof; on a sloped panel, facing down it.
  dormers: Object.freeze([]),
  // Props: each { type, x, y } its footprint's corner nearest the left front,
  // on the plan of the ground floor, turned by `rotation`, standing on the
  // floor of `storey` (0 the ground floor), or on the table outside (-1).
  props: Object.freeze([]),
  // Parts left out of the kit: 'roof' (open to the sky, like a ruin or a
  // room box) and any of the walls, 'front', 'back', 'left' or 'right', on
  // every storey (open on that side), with their corner braces.
  leaveOut: Object.freeze([]),
  // Breaches in the walls of the top storey, the roof left out: each { wall,
  // at, width, depth } a ragged gap down from the top of the wall, `at` its
  // middle along the wall (as for a window), `depth` how far down it reaches.
  damage: Object.freeze([]),
  // Inside: partitions, each { storey, x0, y0, x1, y1, door } a thin wall standing
  // on the floor from (x0, y0) to (x1, y1), along x or y on the plan of the ground
  // floor, a doorway in it { at, width, height } or none; and stairs, each
  // { storey, x, y, rotation } a flight from the storey's floor up to the next,
  // (x, y) the corner of its footprint nearest the left front, rising to the
  // back (turned by rotation), through a stairwell cut in the floor above.
  partitions: Object.freeze([]),
  stairs: Object.freeze([]),
  // A stepped gable: a board glued on the front wall of the top storey, rising
  // above a two-sided roof whose gable faces the front in so many steps a side.
  gableFront: 'none', // 'none' or 'stepped'
  gableSteps: 3,
  gutters: false,
  downpipes: 'none',
  ridge: 'depth', // two-sided: the ridge runs front to back ('depth') or side to side ('width')
  rises: 'back', // single slope: the side the roof rises towards
  overhangFront: 3,
  overhangBack: 3,
  overhangLeft: 3,
  overhangRight: 3,
  openings: Object.freeze([]),
  ...TEXTURE_DEFAULTS,
  // A texture of its own on any wall ({ front: 'brick' }), and a band along the foot of the walls.
  wallTextures: FINISH_DEFAULTS.wallTextures,
  lowerTexture: 'none',
  lowerHeight: 20,
  // Parts of a wall in another material (wall-patches.ts): [{ wall, texture, start, end, from, to, strip }].
  patches: Object.freeze([]),
  // Rows of brick in another colour or standing out (brick-bands.ts), and signs painted on the walls (painted-adverts.ts), a list for each storey.
  brickBands: Object.freeze([]),
  adverts: Object.freeze([]),
  // Ivy and other plants up the walls, over as many storeys as they are high (climbers.ts).
  climbers: Object.freeze([]),
  // Joints in the top of the base inside the walls and of each floor: tiles, floorboards, flagstones.
  // A storey above can have a floor of its own (its floorTexture), and any
  // room of a storey ({ '2': 'tiles' }, numbered as in floor-rooms.ts).
  floorTexture: 'plain',
  floorTextures: Object.freeze({}),
  // Clearance each side of a wall in its groove, and round the frame under the roof: more for a printer that prints wide.
  play: 0.2,
  upper: Object.freeze([]), // the storeys above the ground floor, at most two
  lane: null, // a garage over a pit bay: { width } of the track that runs in through its door
  braces: true, // a corner brace in each inside corner, holding the walls square
  roofLip: 'frame', // under the roof a frame held by tabs, as under every floor; or 'none'
  // A flat roof arched on top, this much higher in the middle than at its
  // edges, the crown along the ridge ('depth' or 'width'): a curved hut roof.
  // Its underside stays flat, so it prints flat and sits on its frame.
  arch: 0,
  roofRailing: false, // a railing round a flat roof, for a roof terrace
  numbers: false, // a number plaque above each garage door
  firstNumber: 1,
  // A board for a sign at the front: 'none'; 'fascia', along the top of the
  // front wall under the eaves; 'billboard', standing up on the roof at its
  // front edge. signWidth along the front, in the middle; signHeight its
  // height, a billboard's above the roof.
  sign: 'none',
  signText: '', // lettered on the sign, raised
  signCut: false, // the sign's letters cut in, not raised
  // Lettering on the walls of the ground floor: { wall, text, at (its middle along the wall), up (its middle above the floor), height, cut }.
  lettering: Object.freeze([]),
  signWidth: 80,
  signHeight: 14,
  // What the building stands on: 'none' (the table), 'legs' (one at each
  // corner), 'column' (one in the middle, square or round, wider at its foot
  // by standTaper %), 'tower' (a braced tower of four frames) or 'frames'
  // (four braced frames round the edges of the base). Legs can have knee
  // braces (standBraces) up into the base. standSize:
  // a leg, the column at its top, the tower's side. The base sits on top,
  // the supports' pins up in pockets under it.
  standType: 'none',
  standHeight: 60,
  standSize: 12,
  standShape: 'square',
  standTaper: 0,
  standBraces: false,
  standLattice: 'classic',
  standSpread: 0,
  standMaterial: 'steel',
  openStairs: false, // a staircase open under its steps, not walled in
  // The ground floor open above a waist wall: corner posts and a beam at the
  // top, the band split into panes by mullions.
  open: false,
  waist: 25,
  panes: 1,
  // The walls of the top storey leaning out at the top, in degrees: a control-tower cab.
  lean: 0,
  // Relief on the outside of the walls: a plinth at the foot and a cornice
  // under the eaves (their heights, 0 for none), pilasters at the corners and
  // every so far along (0 for none), recessed panels between them.
  plinth: 0,
  cornice: 0,
  pilasters: 0,
  panels: false,
  // On every storey: stones up the corners, a moulded band round each floor
  // between storeys; how a cornice is made (CORNICES); tiles along the ridge and the hips.
  quoins: false,
  bands: false,
  corniceStyle: 'plain',
  ridgeTiles: false,
  gableStones: false,
  // A shop front, porches, side buildings, set-back entrances, roof units and upright signs: extras.ts.
  extras: Object.freeze([]),
  // Steel frames inside and steel columns outside: steel-frame.ts. None: null.
  steel: null,
  roofDamage: null, // tiles gone, bare rafters, a corner that came down: roof-damage.ts
  unfinished: null, // walls that stop short, empty windows, bare timbers or no roof yet: half-built.ts
  lift: null, // a roof, or floors, that come off without glue: lift-off.ts
  felt: false,
  // The walls of the ground floor as a steel frame: 'solid', 'braced' (an
  // X in each bay between posts) or 'lattice' (a diamond grid).
  wallStyle: 'solid',
  // The railings: 'bars' (posts between a band and a rail), 'mesh',
  // 'lattice' (an X between each two posts) or 'solid' (a parapet wall).
  railingStyle: 'bars',
  // A way up the outside: 'none', 'ladder' or 'stairs', against a wall,
  // starting accessAt along it (from its left end as you look at it); up to
  // 'base' (the top of the base, on a stand), '2', '3' or '4' (a storey's
  // floor) or 'roof' (a flat roof).
  access: 'none',
  accessWall: 'right',
  accessAt: 20,
  accessTo: 'roof',
  // Rooms side by side ('width') or front to back ('depth'), each its size
  // outside to outside, to the middle of the dividing wall: they add up to
  // the width or the depth of the building.
  rooms: null, // { along, sizes: [mm, ...] }
  cuts: Object.freeze({}), // where the parts are cut to fit the plate; left out, they are set evenly
});
// No size has a minimum of its own (LEAST): a building can be as small as
// its maker wants, down to a miniature. What stops it is only what does not
// fit (an opening wider than its wall, walls thicker than the room inside).
export { LEAST };
export const BUILDING_LIMITS = limitsAt({
  width: [LEAST, 1500], // a long building, a pit row of many bays, is cut to fit the plate
  depth: [LEAST, 1500],
  height: [LEAST, 200],
  // As high as the highest house of a row that goes up a hill stands (terrace.ts).
  baseHeight: [0.5, 100],
  doorWidth: [LEAST, 380],
  doorHeight: [LEAST, 190],
  pitch: [10, 45],
  overhangFront: [0, 30],
  overhangBack: [0, 30],
  overhangLeft: [0, 30],
  overhangRight: [0, 30],
  signWidth: [LEAST, 180],
  signHeight: [LEAST, 60],
  standHeight: [LEAST, 190],
  standSize: [LEAST, 200],
  standTaper: [0, 100],
  standSpread: [0, 60],
  arch: [0, 30],
  teeth: [2, 8],
  rise: [LEAST, 150],
  lowerPitch: [45, 80],
  breakAt: [LEAST, 100],
  play: [0.1, 0.5],
  ...TEXTURE_LIMITS,
});
// A storey above: its size, its place on the storey below (from that
// storey's left and front walls), its height, wall texture and openings.
// balcony: how far its floor reaches out in front of the storey below, over the garage front, or all round (balconyAll); railing: round the open edges of its floor.
export const UPPER_DEFAULTS = Object.freeze({ width: null, depth: null, x: 0, y: 0, height: 65, lettering: Object.freeze([]), wallTexture: 'plain', wallTextures: FINISH_DEFAULTS.wallTextures, lowerTexture: 'none', lowerHeight: 20, patches: Object.freeze([]), brickBands: Object.freeze([]), adverts: Object.freeze([]), openings: Object.freeze([]), balcony: 0, balconyAll: false, railing: false, open: false, waist: 25, panes: 1, lean: 0, plinth: 0, cornice: 0, pilasters: 0, panels: false, wallStyle: 'solid', floorTexture: '', floorTextures: Object.freeze({}) });
export const MAX_UPPER = 3;
/** Walls that lean out: how far out at the top, and the factor everything of the storey widens by there. */
export function leanGrow(s: Pick<StoreySettings, 'lean' | 'height' | 'width' | 'depth'>) {
  if (!s.lean) return { k: 0, f: 0 };
  const k = s.height * Math.tan((s.lean * Math.PI) / 180);
  return { k, f: k / ((s.width / 2 + s.depth / 2) / 2) };
}
// A new window or door, in toy proportions for 1:32.
export const OPENING_DEFAULTS = Object.freeze({
  // A framed window: its frame splits it into panes, across and up (2 × 2: a cross).
  window: Object.freeze({ type: 'window', width: 40, height: 30, sill: 25, frame: false, across: 2, up: 2, counter: false, flap: false, flapAngle: 15 }),
  // A door on the ground floor can have a step in front of it.
  door: Object.freeze({ type: 'door', width: 28, height: 48, sill: 0, frame: false, step: false }),
});
export const MAX_OPENINGS = 16;
export const MAX_ROOMS = 24;
export const MIN_ROOM = LEAST;
/** Where the dividing walls stand: their middles, from the left or the front wall, outside. */
export const dividers = (b: Pick<Building, 'rooms'>): number[] =>
  b.rooms ? b.rooms.sizes.slice(0, -1).map((_, i) => b.rooms!.sizes.slice(0, i + 1).reduce((a, v) => a + v, 0)) : [];
/**
 * The garage doors in the front wall: one in the middle, or with rooms side
 * by side one in the middle of each room. from, to: the room's inside, along the front wall.
 */
export function garageDoors(b: Pick<Building, 'door' | 'rooms' | 'width' | 'doorWidth' | 'doorHeight'>): GarageDoor[] {
  const t = KIT.wall;
  if (b.door === 'none') return [];
  if (b.rooms?.along !== 'width') return [{ x: (b.width - b.doorWidth) / 2, width: b.doorWidth, height: b.doorHeight, from: t, to: b.width - t, room: 1 }];
  const walls = dividers(b),
    edges = [0, ...walls, b.width];
  return b.rooms.sizes.map((_, i) => {
    const from = i ? edges[i] + t / 2 : t,
      to = i < walls.length ? edges[i + 1] - t / 2 : b.width - t;
    return { x: (from + to) / 2 - b.doorWidth / 2, width: b.doorWidth, height: b.doorHeight, from, to, room: i + 1 };
  });
}
// A serving hatch: the counter under a window (out, thick), the flap over
// it (thick, its angle below level), their fins (thick, how far down the
// wall for their length), the window high enough for a counter (its fins hang
// 7.9 mm below the sill, clear of the floor), the room a
// flap takes over a window; the sign's board, thick.
export const HATCH = thicknessTable({ counter: [10, 2.5], flap: 2, flapAngle: [0, 60], fin: 2, finDrop: 0.6, counterSill: 8, flapClear: 6, sign: 3, longest: 180, billboard: { fin: [12, 10, 3], inset: 1, dip: 0.3 } }, {}, {}, { except: ['flapAngle', 'finDrop', 'longest'] });
/** An awning over an opening: its reach (least, most), its slope, how far its front edge hangs down and how thick that is, its scallops, a stripe (about), how deep the line between two is. */
export const AWNING = thicknessTable({ reach: [8, 40], usual: 20, slope: 25, hang: 4, edge: 1.6, scallop: 2, stripe: 9, deep: 0.4 }, {}, {}, { except: ['slope', 'deep'] });
export const AWNING_SHAPES = Object.freeze([['sloping', 'Sloping'], ['round', 'Rounded']] as const);
/** The room over an opening that a flap or an awning takes on the wall. */
const propOver = (o: Pick<BuildingOpening, 'flap' | 'awning'>) => (o.flap || o.awning ? HATCH.flapClear : 0);
const propName = (o: Pick<BuildingOpening, 'flap' | 'awning'>) => (o.awning ? 'awning' : 'flap');
// The stand under a building: its types; a foot (thick, reaching out past a
// leg or the column); the pins on top (square, high) in pockets under the
// base; a tower's frames (thick, their legs and chords, braces, the longest
// bay, their tabs); how far the building lifts off it in the exploded view.
export const STAND = thicknessTable({
  types: Object.freeze([
    ['none', 'On the table'],
    ['legs', 'Four legs'],
    ['column', 'A column'],
    ['tower', 'A braced tower'],
    ['frames', 'Braced frames all round'],
  ]),
  knee: { reach: 22, angle: 55, thick: 0.7 }, // a knee brace: out along the wall, steepness, as thick as a leg × this
  foot: [3, 6],
  pin: [5, 1.5],
  frame: 4,
  member: 6,
  brace: 4,
  bay: 45,
  tab: [8, 1.5],
  play: 0.15,
  apart: 25,
  // A lattice in tiers: its corner posts, chords, bars, braces and joint plates, and how thick the light ones are.
  lattice: { post: 5, chord: 4, bar: 2.4, brace: 1.8, plate: 5, light: 2.4 },
}, {}, {}, ['knee', 'foot', 'pin', 'frame', 'member', 'brace', 'bay', 'lattice']);
/** How far a pin or a tab of the stand reaches up into the base: as set, or less, clear of the walls in their grooves. */
const plugHigh = (high: number) => { const room = KIT.deck - KIT.groove; return Math.min(high, Math.max(0.6 * room, room - 0.4)); };
// A hip roof's panels print whole: the roof at most this wide or deep with its overhangs.
export const HIP_ACROSS = 190;
// An open storey: its corner posts along each wall, the beam over the open band.
export const OPEN = thicknessTable({ post: 9, beam: 6, mullion: 3, panes: 8 }, { post: 'post' }, {}, ['beam', 'mullion']);
// Relief: how far it stands out, a pilaster's width, a panel's recess and its margin.
export const RELIEF = thicknessTable({ depth: 1.5, pilaster: 6, recess: 0.8, margin: 3, band: [0, 20], spacing: [LEAST, 300] }, {}, {}, ['depth', 'pilaster', 'recess', 'margin']);
export { DETAIL };
/** How far out from a wall a cut to the plate reaches, mm: past all that stands out of it at any scale. */
const PROUD = 10;
export const CORNICES = Object.freeze([
  ['plain', 'A plain band'],
  ['moulded', 'Moulded, in steps'],
  ['dentils', 'Moulded, with blocks'],
]);
/** How far a door's step reaches out from the base, and past the door at each side: past its pilasters too. */
export const stepOf = (o: Pick<BuildingOpening, 'shutters' | 'width' | 'ledge' | 'lintel' | 'jambs' | 'steps'>): Vec2 => [KIT.step[0] * (o.steps ?? 1), KIT.step[1] + (o.jambs ? sideOf(o) : 0)];
/** How far the relief on the walls stands out, at most: on one storey, or on all of them. */
export function reliefOut(b: Pick<Building, 'quoins' | 'bands' | 'corniceStyle' | 'upper'>, relief: Pick<StoreySettings, 'plinth' | 'cornice' | 'pilasters'> & { panels?: boolean; bricks?: number }) {
  return Math.max(
    relief.bricks ?? 0,
    relief.plinth || relief.cornice || relief.pilasters ? RELIEF.depth : 0,
    relief.cornice && b.corniceStyle !== 'plain' ? DETAIL.cornice : 0,
    b.quoins ? DETAIL.quoinOut : 0,
    b.bands && b.upper.length ? DETAIL.band : 0,
  );
}
// Frame walls: their styles; posts at the corners and between bays, a chord
// at the foot and a beam at the top, braces, the longest bay; a lattice's
// bars and their spacing. A mesh railing: its holes and bars.
export const FRAME_WALL = thicknessTable({
  styles: Object.freeze([
    ['solid', 'Solid'],
    ['braced', 'Braced frame'],
    ['lattice', 'Lattice'],
  ]),
  post: 9,
  member: 6,
  chord: 6,
  brace: 4,
  bay: 45,
  bar: 2.5,
  pitch: 12,
}, {}, {}, { except: ['styles'] });
// The way up: a ladder (wide, its rails, rungs, their pitch, thick, its
// angle, how far it reaches above the top); a staircase (wide, a step at
// most so high, its tread, the landing, the slab under the steps, the post
// under the landing, the outer wall: thick and above the steps; at most
// this long, to print).
export const ACCESS = thicknessTable({
  kinds: Object.freeze([
    ['none', 'None'],
    ['ladder', 'A ladder'],
    ['stairs', 'A staircase'],
    ...WAY_KINDS,
  ]),
  levels: Object.freeze([
    ['base', 'The base, on a stand'],
    ['2', 'Storey 2'],
    ['3', 'Storey 3'],
    ['4', 'Storey 4'],
    ['roof', 'The roof'],
  ]),
  ladder: { width: 16, rail: 4.5, rung: 3, pitch: 9, thick: 3, angle: 75, above: 8 },
  stairs: { width: 26, rise: 7, tread: 9, landing: 24, slab: 6, post: 6, parapet: [3, 20], longest: 180, stringer: 2.5 },
}, {}, {}, ['ladder', 'stairs']);
// Walls that lean out: at most this many degrees, and only so far out over the storey below.
export const LEAN = Object.freeze({ most: 30, reach: 25 });
export const SIGNS = Object.freeze([
  ['none', 'No sign'],
  ['fascia', 'Along the top of the front wall'],
  ['billboard', 'A billboard on the roof'],
]);
// Sizes of the kit, in mm. The thicknesses follow the building's own
// (thickness.ts); the groove and the tabs' pockets follow those.
export const KIT = thicknessTable({
  wall: 3, // wall thickness
  ledge: 3, // base beyond the walls
  groove: 2, // depth of the wall groove in the base and in a floor
  play: 0.2, // clearance each side of a wall in its groove, and around a lip
  shell: 2, // the base's side walls, it is hollow underneath
  deck: 4, // the base's top, under the groove too
  slab: 4, // a floor between two storeys
  roof: 3, // roof thickness
  lip: 2, // the frame under a roof or a floor, its width
  lipDepth: 3, // and how far it reaches down between the walls
  tabLength: 6, // a tab on the frame, along the wall
  tabThick: 1.8, // and across it
  tabIn: 2.4, // in from the outside of the frame, so its slot keeps clear of the groove above
  tabRoof: 1.2, // how far a tab reaches into the roof, in a pocket 0.2 mm deeper: well clear of its texture
  tabPlay: 0.15, // round a tab in its slot or pocket, each side
  frame: 6, // wall kept beside and above an opening, and between two
  insert: 2, // door insert plate
  rib: 1, // its ribs stand out this far
  ribPitch: 5,
  margin: 3, // door insert beyond the opening on each side and above
  trim: 3, // a window or door frame: its width around the opening
  trimDepth: 2, // how far a frame stands out from the wall
  bar: 2, // the cross in a window frame
  brace: 2, // a corner brace: its legs are this thick
  braceLeg: 5.5, // and reach this far along each wall, clear of a window or a door
  braceHeight: 60, // at most this tall, from the floor: the lip above holds the tops
  railHeight: 22, // a railing: its height above the deck
  railThick: 3, // and thick, as it prints flat
  railBand: 2.5, // a solid band along its foot
  railPost: 3, // its posts and its top rail, square
  step: [8, 3], // a step in front of a door: out from the base, wider than the door each side
  railInset: 1, // in from the edge of the deck
  railTab: 1.2, // its two tabs, down into pockets in the deck
  plaque: [18, 10, 1.5], // a bay number plaque: wide, high, thick
  laneClear: 2, // a garage door beyond the track through it, each side
  lanePlay: 0.5, // the base beside the track through it, each side
}, {
  // The base's sides half its top; the garage door's plate as a door leaf (1.2) is to 2.
  wall: 'wall', slab: 'floor', roof: 'roof', deck: 'base', shell: { role: 'base', scale: 0.5 }, insert: { role: 'door', scale: 2 / 1.2 },
  trimDepth: 'frame', railThick: 'rail', railPost: 'rail', plaque: ['sign', 2], brace: 'brace',
}, {
  // Wall kept beside and above an opening: twice the wall's thickness, at most 6 mm.
  frame: (k) => Math.min(6, Math.max(1, 2 * k.wall)),
  // The groove never goes more than half through the base's top or a floor.
  groove: (k) => Math.min(2, k.deck / 2, k.slab / 2),
  // A tab's pocket in the roof, 0.2 mm deeper than it reaches, stays inside a thin roof.
  tabRoof: (k) => Math.min(1.2, Math.max(0.1, k.roof / 2 - 0.2)),
}, { except: ['play', 'lip', 'lipDepth', 'tabLength', 'tabThick', 'tabIn', 'tabPlay', 'laneClear', 'lanePlay', 'railTab', 'railInset'] });
// The exploded view: how far each part comes off, in mm, fully apart. A
// wall moves out and up out of its groove, a floor lifts off the walls
// below, each storey lifts above the one below, the roof comes off the top,
// the door slides in from behind its opening, and a frame comes off its wall.
export const APART = Object.freeze({ out: 20, up: 12, storey: 45, roof: 30, door: 25, frame: 15, ridge: 8, piece: 6 });
const add3 = (a: Vec3, b: Vec3) => a.map((v, i) => v + b[i]) as Vec3;
const scale3 = (a: Vec3, k: number) => a.map((v) => v * k) as Vec3;
const LABELS: Record<string, string> = {
  width: 'Width',
  depth: 'Depth',
  height: 'Wall height',
  baseHeight: 'Base height',
  doorWidth: 'Door width',
  doorHeight: 'Door height',
  pitch: 'Roof pitch',
  overhangFront: 'Overhang at the front',
  overhangBack: 'Overhang at the back',
  overhangLeft: 'Overhang on the left',
  overhangRight: 'Overhang on the right',
  signWidth: 'Sign width',
  signHeight: 'Sign height',
  standHeight: 'Height of the stand',
  standSize: 'Size of the stand',
  standTaper: 'Taper',
  standSpread: 'How far the stand spreads',
  arch: 'Arch',
  teeth: 'Teeth',
  rise: 'Rise of the vault',
  lowerPitch: 'Lower pitch',
  breakAt: 'Break',
  play: 'Joint clearance',
  waist: 'Waist wall',
  textureScale: 'Texture size',
  textureJoint: 'Joint width',
  textureDepth: 'Joint depth',
  textureRelief: 'Uneven faces',
  edgeRound: 'Rounded edges',
  wear: 'Wear',
};
const UNITS: Record<string, string> = { pitch: '°', lowerPitch: '°', textureScale: ' %', wear: ' %', standTaper: ' %', teeth: '' };
const OPENING_KEYS = ['wall', 'type', 'at', 'width', 'height', 'sill', 'frame', 'across', 'up', 'step', 'counter', 'flap', 'flapAngle', 'shape', 'ledge', 'lintel', 'shutters', 'leaf', 'swing', 'sash', 'head', 'jambs', 'awning', 'awningShape', 'handle', 'steps', 'group', 'state', 'statePattern', 'stateFill', ...DRESSING_KEYS];
/** A door that swings: its leaf a part of its own, as far clear of its doorway all round; its pins square and long. */
export const SWING = Object.freeze({ play: 0.3, pin: 1.2, length: 2, above: 4 });
// Panes in a framed window, at most so many each way and at least so big.
export const PANES = Object.freeze({ most: 6, least: 1 });
const UPPER_KEYS = [...Object.keys(UPPER_DEFAULTS), 'trims'];
const STOREY_SUFFIX = ['', ', ground floor', ', storey 2', ', storey 3', ', storey 4'];
/** What a message adds to say which storey it is about. */
export const storeySuffix = (b: { upper?: readonly unknown[] }, k: number) => (b.upper?.length ? STOREY_SUFFIX[k + 1] : '');

/** The length of a wall along its outside face, on a storey of this size. */
export const wallLength = (dims: Pick<StoreySettings, 'width' | 'depth'>, wall: string) => (wall === 'front' || wall === 'back' ? dims.width : dims.depth);
const fmtMm = (v: number) => String(Math.round(v * 10) / 10);
/** Where a wall of a storey starts, seen from outside, along the same line for every storey. */
const wallStart = (q: { ox: number; oy: number; width: number; depth: number }, wall: Wall) => ({ front: q.ox, back: -(q.ox + q.width), left: -(q.oy + q.depth), right: q.oy })[wall];
// A building's sizes, remade for another scale, are rounded to a hundredth of a
// millimetre (model-scale.ts): a fit checked to the millimetre allows that much.
const ROUNDED = 0.011;
const openingName = (o: BuildingOpening, all: readonly BuildingOpening[]) => {
  const same = all.filter((x) => x.wall === o.wall && x.type === o.type);
  return WALL_NAMES[o.wall] + ' ' + o.type + (same.length > 1 ? ' ' + (same.indexOf(o) + 1) : '');
};

// any: an opening from saved building data, checked here.
function checkOpening(o: any, i: number, dims: Pick<StoreySettings, 'width' | 'depth' | 'height'>, where: string): BuildingOpening {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw Error('Opening ' + (i + 1) + where + ' is not a window or a door.');
  for (const key of Object.keys(o))
    if (!OPENING_KEYS.includes(key)) throw Error('Opening ' + (i + 1) + where + ' has an unknown setting: ' + key + '.');
  const kind = o.type === 'window' || o.type === 'door' ? o.type : null;
  if (!kind) throw Error('Opening ' + (i + 1) + where + ' must be a window or a door.');
  // any: the opening as saved over its defaults, checked below.
  const full: any = { ...OPENING_DEFAULTS[kind as 'window' | 'door'], ...o, sill: kind === 'door' ? 0 : (o.sill ?? OPENING_DEFAULTS.window.sill) };
  if (!WALLS.includes(full.wall)) throw Error('Choose a wall for opening ' + (i + 1) + where + '.');
  if (typeof full.frame !== 'boolean') throw Error('Choose whether opening ' + (i + 1) + where + ' has a frame.');
  if (kind === 'door' && (o.counter || o.flap || o.flapAngle !== undefined)) throw Error('A door has no counter or flap: those are for a serving hatch, a window.');
  if (kind === 'door' && (o.across !== undefined || o.up !== undefined)) throw Error('A door has no panes: those are for a window.');
  if (kind === 'window' && o.step !== undefined) throw Error('A window has no step: that is for a door.');
  if (kind === 'door' && typeof full.step !== 'boolean') throw Error('Choose whether door ' + (i + 1) + where + ' has a step.');
  if (kind === 'window')
    for (const key of ['across', 'up'])
      if (!Number.isInteger(full[key]) || full[key] < 1 || full[key] > PANES.most) throw Error('Window ' + (i + 1) + where + ': 1 to ' + PANES.most + ' panes ' + key + '.');
  if (kind === 'window' && (typeof full.counter !== 'boolean' || typeof full.flap !== 'boolean')) throw Error('Choose whether window ' + (i + 1) + where + ' has a counter and a flap.');
  const [lo, hi] = HATCH.flapAngle;
  if (kind === 'window' && (!Number.isFinite(full.flapAngle) || full.flapAngle < lo || full.flapAngle > hi))
    throw Error('The flap of window ' + (i + 1) + where + ' leans out between ' + lo + '° (level) and ' + hi + '°.');
  const L = wallLength(dims, full.wall);
  if (full.at === undefined) full.at = L / 2;
  // Its shape and what goes round it: a round window as high as it is wide.
  Object.assign(full, checkOpeningShape(full, 'The ' + kind + ' on the ' + full.wall + ' wall' + where));
  // Kept only when chosen, so a building without them is saved as it always was.
  if (full.sash === 'none') delete full.sash;
  if (full.head === 'block') delete full.head;
  if (full.jambs === false) delete full.jambs;
  if (full.awning === 0) delete full.awning;
  checkHandle(full, 'The ' + kind + ' on the ' + full.wall + ' wall' + where);
  if (full.steps !== undefined && (!Number.isInteger(full.steps) || full.steps < 1 || full.steps > MOST_STEPS)) throw Error('The ' + kind + ' on the ' + full.wall + ' wall' + where + ' has 1 to ' + MOST_STEPS + ' steps in front of it.');
  if (!full.step || full.steps === 1) delete full.steps;
  if (!AWNING_SHAPES.some(([id]) => id === (full.awningShape ?? 'sloping'))) throw Error('The ' + kind + ' on the ' + full.wall + ' wall' + where + ': choose a sloping or a rounded awning.');
  if (full.awning === undefined || full.awningShape === 'sloping') delete full.awningShape;
  if (full.awning !== undefined) {
    const name = 'The ' + kind + ' on the ' + full.wall + ' wall' + where, [near, far] = AWNING.reach;
    if (!Number.isFinite(full.awning) || full.awning < near - ROUNDED || full.awning > far + ROUNDED) throw Error(name + ': an awning reaches out ' + fmtMm(near) + ' to ' + fmtMm(far) + ' mm.');
    if (full.shape !== 'square' || full.shutters || full.lintel || full.jambs || full.flap) throw Error(name + ': an awning goes over a square opening without a lintel, shutters, pilasters or a flap.');
  }
  // A door that swings on pins in the wall over it and the floor under it.
  full.swing = full.swing ?? false;
  if (typeof full.swing !== 'boolean') throw Error('Choose whether the ' + kind + ' on the ' + full.wall + ' wall' + where + ' swings.');
  if (full.swing && (full.type !== 'door' || full.leaf === 'open' || full.shape !== 'square')) throw Error('The ' + kind + ' on the ' + full.wall + ' wall' + where + ': a door that swings is a square door with a leaf in it.');
  if (full.swing && full.sill + full.height > dims.height - SWING.above) throw Error('The ' + kind + ' on the ' + full.wall + ' wall' + where + ' swings on a pin in the wall over it: keep it ' + SWING.above + ' mm under the top of the wall.');
  checkOpeningState(full, 'The ' + kind + ' on the ' + full.wall + ' wall' + where);
  checkGroup(full, 'The ' + kind + ' on the ' + full.wall + ' wall' + where);
  checkDressing(full, 'The ' + kind + ' on the ' + full.wall + ' wall' + where);
  if ((full.counter || full.flap) && (full.shape !== 'square' || full.shutters)) throw Error('A serving hatch, with its counter or flap, is a square window without shutters.');
  for (const [key, min, max] of [
    ['width', LEAST, L],
    ['height', LEAST, dims.height],
    ['sill', 0, dims.height],
    ['at', 0, L],
  ] as const)
    if (!Number.isFinite(full[key]) || full[key] < min || full[key] > max)
      throw Error('The ' + kind + ' on the ' + full.wall + ' wall' + where + ': ' + key + ' must be between ' + min + ' and ' + fmtMm(max) + ' mm.');
  return full;
}

// The windows and doors of one storey: each keeps wall beside it, at the
// corners, above it, and between it and the next one, the garage door included.
/** Something in a wall an opening keeps clear of: a garage door, or where a dividing wall meets it. */
interface WallBlock {
  wall: string;
  at: number;
  width: number;
  name: string;
  sill?: number;
  height?: number;
  frame?: boolean;
  lintel?: boolean;
  ledge?: boolean;
  shutters?: boolean;
  shut?: boolean;
  boxed?: boolean;
  awning?: number;
}
/** A storey has room inside its walls: what is left between them, as thick as set, and their clearance. */
function roomInside(b: Pick<Building, 'play'>, s: Pick<StoreySettings, 'width' | 'depth'>, where: string) {
  const least = Math.round((2 * (KIT.wall + b.play) + LEAST) * 100) / 100;
  if (Math.min(s.width, s.depth) < least) throw Error('The walls' + where + ' leave no room inside: with walls ' + fmtMm(KIT.wall) + ' mm thick the building is at least ' + fmtMm(least) + ' mm wide and deep. Make it larger, or its walls thinner under Thickness.');
}
function checkOpenings(list: unknown, dims: Pick<StoreySettings, 'width' | 'depth' | 'height'>, blocks: readonly WallBlock[], where: string) {
  if (!Array.isArray(list)) throw Error('The windows and doors' + where + ' are not a list.');
  if (list.length > MAX_OPENINGS) throw Error('A storey has at most ' + MAX_OPENINGS + ' windows and doors.');
  const openings = list.map((o, i) => checkOpening(o, i, dims, where));
  const named = openings.map((o) => ({ ...o, name: openingName(o, openings) + where }));
  for (const o of named) {
    const L = wallLength(dims, o.wall);
    const edge = Math.round((KIT.wall + KIT.frame) * 100) / 100;
    const side = sideOf(o);
    if (o.at - o.width / 2 - side < edge || o.at + o.width / 2 + side > L - edge)
      throw Error('The ' + o.name.toLowerCase() + (side ? ' with its ' + (o.shutters && !o.shut ? 'shutters' : o.jambs ? 'pilasters' : o.boxed ? 'window box' : 'sill and lintel') : '') + ' reaches into a corner: keep it ' + edge + ' mm from both ends of the ' + fmtMm(L) + ' mm wall.');
    if (o.sill + o.height > dims.height - KIT.frame)
      throw Error('The ' + o.name.toLowerCase() + ' reaches too high: its top can be at most ' + (dims.height - KIT.frame) + ' mm above the floor.');
    // A lintel over it, on its frame: under the top of the wall.
    // 2 mm of wall over it at 1:32, in proportion at another scale.
    const over = 2 * detailScale();
    if (o.lintel && o.sill + o.height + (o.frame ? KIT.trim : 0) + overOf(o) > dims.height - over + ROUNDED)
      throw Error('The lintel over the ' + o.name.toLowerCase() + ' reaches too high: its top can be at most ' + fmtMm(dims.height - over - overOf(o) - (o.frame ? KIT.trim : 0)) + ' mm above the floor.');
    if (o.boxed && o.sill < (o.frame ? KIT.trim : 0) + underOf(o) + 1 - ROUNDED)
      throw Error('The window box under the ' + o.name.toLowerCase() + ' needs the window at least ' + fmtMm(Math.ceil(((o.frame ? KIT.trim : 0) + underOf(o) + 1) * 10) / 10) + ' mm up from the floor.');
    if (o.ledge && o.sill < (o.frame ? KIT.trim : 0) + TRIM.ledge + 1)
      throw Error('The sill under the ' + o.name.toLowerCase() + ' needs the window at least ' + ((o.frame ? KIT.trim : 0) + TRIM.ledge + 1) + ' mm up from the floor.');
    // A window has its panes.
    if (o.type === 'window' && o.frame && (o.width / o.across! < PANES.least + KIT.bar || o.height / o.up! < PANES.least + KIT.bar))
      throw Error('The panes of the ' + o.name.toLowerCase() + ' are too small: each at least ' + PANES.least + ' mm.');
    if (o.awning && o.sill + o.height + (o.frame ? KIT.trim : 0) + HATCH.flapClear > dims.height + ROUNDED)
      throw Error('The awning over the ' + o.name.toLowerCase() + ' needs wall above it: the top of the opening can be at most ' + fmtMm(dims.height - HATCH.flapClear - (o.frame ? KIT.trim : 0)) + ' mm above the floor.');
    if ((o.counter || o.flap || o.awning) && o.width > HATCH.longest)
      throw Error('The ' + o.name.toLowerCase() + ' is too wide for a counter, a flap or an awning in one piece: at most ' + HATCH.longest + ' mm.');
    if (o.counter && o.sill < HATCH.counterSill + (o.frame ? KIT.trim : 0))
      throw Error('The counter under the ' + o.name.toLowerCase() + ' needs the window at least ' + (HATCH.counterSill + (o.frame ? KIT.trim : 0)) + ' mm up from the floor.');
  }
  for (const [i, a] of named.entries())
    for (const c of [...named.slice(i + 1), ...blocks]) {
      if (a.wall !== c.wall) continue;
      // One above the other, with wall (and room for their frames) between them.
      if (Number.isFinite(a.sill) && Number.isFinite(c.sill) && a.height && c.height) {
        // Both have a sill and a height: just checked.
        const [lo, hi] = a.sill < c.sill! ? [a, c] : [c, a];
        if (hi.sill! - (lo.sill! + lo.height!) >= KIT.frame + (lo.frame ? KIT.trim : 0) + (hi.frame ? KIT.trim : 0) + overOf(lo) + (lo.awning ? HATCH.flapClear : 0) + underOf(hi)) continue;
      }
      // Two awnings side by side reach past their openings: they keep apart too.
      if ('awning' in a && 'awning' in c && a.awning && c.awning && Math.abs(a.at - c.at) - (a.width + c.width) / 2 < 2 * KIT.trim + 0.5)
        throw Error('The awnings over the ' + a.name.toLowerCase() + ' and the ' + c.name.toLowerCase() + ' touch: move them ' + fmtMm(2 * KIT.trim + 0.5) + ' mm apart, or make them one.');
      if (Math.abs(a.at - c.at) - (a.width + c.width) / 2 - sideOf(a) - sideOf(c) < KIT.frame)
        throw Error('The ' + a.name.toLowerCase() + ' is too close to the ' + c.name.toLowerCase() + ': keep at least ' + KIT.frame + ' mm of wall between them.');
    }
  return openings;
}

/** A building's thicknesses and scale, and the rest of its settings: each kind checks only its own. */
// any: the building as saved.
function ownThickness(input: any): [{ thickness?: Thickness; scale?: number } | undefined, any] {
  if (!input || typeof input !== 'object' || !('thickness' in input || 'scale' in input)) return [undefined, input];
  const { thickness, scale, ...rest } = input;
  return [{ thickness, scale }, rest];
}
/** The building as it is kept: known settings only, each checked, with the thicknesses it sets. */
// any: the building as saved, checked here setting by setting.
export function validateBuilding(input: any) {
  if (!input || typeof input !== 'object' || !('thickness' in input || 'scale' in input)) return validateBuildingAs(input);
  const { thickness, scale, ...rest } = input;
  const t = checkThickness(thickness, thicknessRoles(rest.kind)),
    m = checkScale(scale);
  const b = withBuilding({ thickness: t, scale: m }, () => validateBuildingAs(rest));
  return { ...b, ...(t && { thickness: t }), ...(m && { scale: m }) };
}
function validateBuildingAs(input: any) {
  if (input?.kind === 'sections') return validateConnected(input);
  if (input?.kind === 'footprint') return validateFootprint(input);
  if (input?.kind === 'grandstand') return validateGrandstand(input);
  if (input?.kind === 'gantry') return validateGantry(input);
  if (input?.kind === 'pitmodule') return validatePitModule(input);
  if (input?.kind === 'marshalpost') return validateMarshalPost(input);
  if (input?.kind === 'flagpost') return validateFlagPost(input);
  if (input?.kind === 'billboard') return validateBillboard(input);
  if (input?.kind === 'canopy') return validateCanopy(input);
  if (input?.kind === 'stage') return validateStage(input);
  if (input?.kind === 'switchback') return validateSwitchback(input);
  if (input?.kind === 'bench') return validateBench(input);
  if (Object.hasOwn(RALLY_KINDS, input?.kind ?? '')) return RALLY_KINDS[input.kind as keyof typeof RALLY_KINDS].validate(input);
  if (input?.kind === 'tyrebridge') return validateTyreBridge(input);
  if (input?.kind === 'picnic') return validatePicnic(input);
  if (input?.kind === 'platform') return validatePlatform(input);
  if (input?.kind === 'walkway') return validateWalkway(input);
  if (input?.kind === 'pitbays') return validatePitBays(input);
  if (input?.kind === 'props') return validatePropsKit(input);
  if (input?.kind === 'fittest') return validateFitTest(input);
  const raw = input && typeof input === 'object' ? input : {};
  // any: the saved settings over the defaults, checked one by one below.
  const b: any = { ...BUILDING_DEFAULTS, ...raw };
  for (const key of Object.keys(b))
    if (!Object.hasOwn(BUILDING_DEFAULTS, key) && key !== 'joined' && key !== 'backdrop' && key !== 'trims' && !(ROOF_TRIM_KEYS as readonly string[]).includes(key)) throw Error('The building has an unknown setting: ' + key + '.');
  if (b.kind !== 'garage') throw Error('Choose a building type from the list.');
  checkRoofEdge(b);
  checkStepSettings(b);
  checkFlatFinish(b);
  if (!['roller', 'panel', 'open', 'none'].includes(b.door)) throw Error('Choose a door from the list.');
  if (typeof b.roofRailing !== 'boolean' || typeof b.numbers !== 'boolean') throw Error('Choose whether the roof has a railing and the doors their numbers.');
  if (!Number.isInteger(b.firstNumber) || b.firstNumber < 0 || b.firstNumber > 99 - 23) throw Error('The first bay number must be a whole number from 0 to 76.');
  if (!ROOFS.some(([id]) => id === b.roof)) throw Error('Choose a roof from the list.');
  b.joined = checkJoined(b);
  b.backdrop = checkBackdrop(b);
  if (!['depth', 'width'].includes(b.ridge)) throw Error('Choose which way the ridge runs.');
  if (!WALLS.includes(b.rises)) throw Error('Choose the side the roof rises towards.');
  Object.assign(b, checkFinish(b, WALLS, b.height));
  if (typeof b.braces !== 'boolean') throw Error('Choose whether the corners get braces.');
  if (!['frame', 'none'].includes(b.roofLip)) throw Error('Choose a frame under the roof, or none.');
  if (!ROOF_TEXTURES.some(([id]) => id === b.roofTexture)) throw Error('Choose a roof texture from the list.');
  b.floorTexture = checkFloor(b.floorTexture);
  // Rooms: their sizes make the width or the depth of the building.
  if (b.rooms !== null) {
    const r = b.rooms;
    if (
      !r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).some((k) => !['along', 'sizes'].includes(k)) ||
      !['width', 'depth'].includes(r.along) || !Array.isArray(r.sizes) || r.sizes.length < 2 || r.sizes.length > MAX_ROOMS
    )
      throw Error('Rooms are 2 to ' + MAX_ROOMS + ' sizes, side by side or front to back.');
    // any: a room's size as saved, checked here.
    r.sizes.forEach((v: any, i: number) => {
      if (!Number.isFinite(v) || v < MIN_ROOM || v > 400) throw Error('Room ' + (i + 1) + ' must be between ' + MIN_ROOM + ' and 400 mm.');
    });
    const sum = Math.round(r.sizes.reduce((a: number, v: number) => a + v, 0) * 10) / 10;
    if (sum > BUILDING_LIMITS[r.along as 'width' | 'depth'][1]) throw Error('The rooms add up to ' + fmtMm(sum) + ' mm, more than the ' + BUILDING_LIMITS[r.along as 'width' | 'depth'][1] + ' mm a building can be.');
    b[r.along] = sum;
    b.rooms = { along: r.along, sizes: [...r.sizes] };
  }
  for (const [key, [min, max]] of Object.entries(BUILDING_LIMITS))
    if (!Number.isFinite(b[key]) || b[key] < min || b[key] > max)
      throw Error(LABELS[key] + ' must be between ' + min + ' and ' + max + (UNITS[key] ?? ' mm') + '.');
  b.patches = storeyPatches(b, b, b.upper?.length ? STOREY_SUFFIX[1] : '');
  if ([b, ...(Array.isArray(b.upper) ? b.upper : [])].some((s) => s && isTextured({ ...s, patches: Array.isArray(s.patches) ? s.patches.filter(Boolean) : [] }))) checkRelief(b, KIT.wall);
  checkWear(b, KIT.wall);
  const doors = garageDoors(b);
  for (const d of doors)
    if (d.width > d.to - d.from - 2 * KIT.frame + 1e-9)
      throw Error(
        doors.length > 1
          ? 'The door is too wide for room ' + d.room + ': at most ' + fmtMm(d.to - d.from - 2 * KIT.frame) + ' mm.'
          : 'The door is too wide for this building: at most ' + fmtMm(d.to - d.from - 2 * KIT.frame) + ' mm at ' + b.width + ' mm wide.',
      );
  const tall = b.height - KIT.frame;
  if (b.door !== 'none' && b.doorHeight > tall)
    throw Error('The door is too high for these walls: at most ' + tall + ' mm at ' + b.height + ' mm high.');
  // A garage over a pit bay: the track runs in through an open door, as wide as the track and more.
  if (b.lane !== null) {
    if (b.rooms) throw Error('A garage over a pit bay has one room.');
    if (!b.lane || typeof b.lane !== 'object' || Array.isArray(b.lane) || Object.keys(b.lane).some((k) => k !== 'width') || !Number.isFinite(b.lane.width) || b.lane.width < LEAST || b.lane.width > 380)
      throw Error('The track through the garage must be ' + LEAST + ' to 380 mm wide.');
    if (b.door !== 'open') throw Error('A garage over a track has an open door: a roller door would have no floor to stand on behind it.');
    const least = b.lane.width + 2 * KIT.laneClear;
    if (b.doorWidth < least - 1e-9) throw Error('The garage door is narrower than the track through it: make it at least ' + fmtMm(least) + ' mm wide.');
  }
  if (!Array.isArray(b.upper)) throw Error('The storeys above the ground floor are a list, empty for none.');
  if (b.upper.length > MAX_UPPER) throw Error('A building has at most ' + MAX_UPPER + ' storeys above the ground floor.');
  const several = b.upper.length > 0;
  // Windows and doors keep wall beside the garage doors, and beside each
  // dividing wall where it meets an outside wall.
  const blocks = [
    ...doors.map((d) => ({ wall: 'front', at: d.x + d.width / 2, width: d.width, name: doors.length > 1 ? 'garage door of room ' + d.room : 'garage door' })),
    ...dividers(b).flatMap((at) =>
      (b.rooms.along === 'width'
        ? [{ wall: 'front', at }, { wall: 'back', at: b.width - at }]
        : [{ wall: 'right', at }, { wall: 'left', at: b.depth - at }]
      ).map((j) => ({ ...j, width: KIT.wall, name: 'dividing wall' })),
    ),
  ];
  roomInside(b, b, several ? STOREY_SUFFIX[1] : '');
  const openings = checkOpenings(b.openings, b, blocks, several ? STOREY_SUFFIX[1] : '');
  checkOpen(b, openings, STOREY_SUFFIX[several ? 1 : 0] || '', b.door !== 'none');
  // The stand: its supports reach up inside the hollow of the base.
  if (!STAND.types.some(([id]) => id === b.standType)) throw Error('Choose what the building stands on from the list.');
  if (!['square', 'round'].includes(b.standShape)) throw Error('Choose a square or a round column.');
  if (b.standType !== 'none') {
    if (b.lane) throw Error('A garage over a pit bay stands on the table.');
    const inner = Math.floor((standInside(b)[2] - standInside(b)[0]) * 10) / 10;
    const room = Math.min(inner, Math.floor((standInside(b)[3] - standInside(b)[1]) * 10) / 10);
    const [lo, hi] = { legs: [LEAST, 20], column: [LEAST, room], tower: [LEAST, room], frames: [0, Infinity] }[b.standType as 'legs' | 'column' | 'tower' | 'frames'];
    if (b.standSize < lo || b.standSize > hi)
      throw Error({ legs: 'A leg', column: 'The column', tower: 'The tower' }[b.standType as 'legs' | 'column' | 'tower'] + ' must be ' + lo + ' to ' + fmtMm(hi) + ' mm' + (b.standType === 'legs' ? ' square.' : ' across, inside the base.'));
  }
  if (b.arch) {
    if (b.roof !== 'flat') throw Error('An arched roof is a flat roof with an arch on top: choose a flat roof.');
    if (b.roofRailing || b.sign === 'billboard' || b.accessTo === 'roof' && b.access !== 'none') throw Error('An arched roof has no railing, billboard or way up onto it.');
  }
  if (typeof b.openStairs !== 'boolean') throw Error('Choose whether the staircase is open under its steps.');
  if (typeof b.standBraces !== 'boolean') throw Error('Choose whether the legs have knee braces.');
  if (b.standBraces && b.standType !== 'legs') throw Error('Knee braces are for legs.');
  if (b.standBraces && b.standHeight < STAND.knee.reach * Math.tan((STAND.knee.angle * Math.PI) / 180) + STAND.foot[0] + 5 * detailScale()) throw Error('Legs with knee braces need a stand at least ' + Math.ceil(STAND.knee.reach * Math.tan((STAND.knee.angle * Math.PI) / 180) + STAND.foot[0] + 5 * detailScale()) + ' mm high.');
  if (!isLattice(b.standLattice)) throw Error('Choose a lattice for the stand from the list.');
  if (!['steel', 'timber'].includes(b.standMaterial)) throw Error('Choose steel or timber for the stand.');
  if (standSpreads(b)) {
    if (b.standLattice === 'classic') throw Error('A stand that spreads needs another lattice than tall crosses.');
    if (b.standSpread > b.standHeight * 0.4) throw Error('A stand ' + fmtMm(b.standHeight) + ' mm high spreads at most ' + fmtMm(Math.floor(b.standHeight * 4) / 10) + ' mm a side.');
    const wide = Math.max(...towerFrames(b).map((f) => f.len)) + 2 * b.standSpread;
    if (wide > 190) throw Error('The foot of the stand would be ' + fmtMm(wide) + ' mm wide: at most 190, to print each frame in one piece.');
    // The way up stands against the base: the stand's foot stays under it on that side.
    const across = ['front', 'back'].includes(b.accessWall) ? b.depth : b.width;
    if (b.access !== 'none' && (b.standType === 'frames' || b.standSize / 2 + b.standSpread > across / 2)) throw Error('The stand would spread into the way up: ' + (b.standType === 'frames' ? 'stand it on a braced tower, or let the frames stand straight.' : 'let it spread at most ' + fmtMm(Math.max(0, Math.floor((across - b.standSize) * 5) / 10)) + ' mm a side.'));
  }
  // A sign along the top of the front wall: everything in the front wall stays under it.
  if (!isRailingStyle(b.railingStyle)) throw Error('Choose a style of railing from the list: bars, glass, wires, wrought iron, mesh, a lattice or a solid parapet; turned balusters, rings, or boards with a pattern cut out.');
  if (!SIGNS.some(([id]) => id === b.sign)) throw Error('Choose a sign from the list.');
  if (b.sign !== 'none' && b.signWidth > b.width) throw Error('The sign is wider than the building: at most ' + b.width + ' mm.');
  if (b.sign === 'billboard') {
    // It stands on the roof where the roof is level along the front.
    const level = ['flat', 'hip'].includes(b.roof) || (b.roof === 'slope' && ['front', 'back'].includes(b.rises)) || (b.roof === 'gable' && b.ridge === 'width');
    if (!level) throw Error('A billboard stands on a roof that is level along the front: a flat or a hip roof, a single slope rising to the front or the back, or a two-sided roof with its ridge side to side.');
    if (b.roofRailing && b.roof === 'flat') throw Error('The billboard stands where the roof railing runs along the front: choose one.');
  }
  if (b.sign === 'fascia' && b.cornice) throw Error('The sign and the cornice both run along the top of the front wall: choose one.');
  if (b.numbers && (b.cornice || b.pilasters || b.panels)) throw Error('The bay numbers sit on the wall above the doors, where the relief would be: choose one.');
  if (b.sign === 'fascia') {
    // A barrel vault with its ridge side to side comes down past the top of the front wall, where the sign would be.
    if (b.roof === 'vault' && b.ridge === 'width' && !b.upper.length) throw Error('A barrel vault with its ridge side to side comes down over the front wall, where the sign goes: turn its ridge front to back, or letter the wall instead.');
    const under = signUnder(b);
    if (b.numbers && doors.length) throw Error('The sign and the bay numbers both go above the garage doors: choose one.');
    if (b.door !== 'none' && b.doorHeight > under - 1) throw Error('The garage door reaches up under the sign: at most ' + fmtMm(under - 1) + ' mm high with a sign of ' + b.signHeight + ' mm.');
    for (const o of openings.filter((q) => q.wall === 'front')) {
      // Its frame, its lintel and the room its flap takes, all under the sign.
      const extra = (o.frame ? KIT.trim : 0) + overOf(o) + propOver(o);
      if (o.sill + o.height + extra > under) throw Error('The ' + openingName(o, openings).toLowerCase() + (o.lintel ? ' with its lintel' : '') + ' reaches up under the sign: its top can be at most ' + fmtMm(under - extra) + ' mm above the floor.');
    }
  }
  for (const [key, name] of [['quoins', 'corner stones'], ['bands', 'a band between its storeys'], ['ridgeTiles', 'ridge tiles'], ['gableStones', 'a stepped gable with stones on its steps'], ['felt', 'roofing felt on a flat roof']] as const)
    if (typeof b[key] !== 'boolean') throw Error('Choose whether the building has ' + name + '.');
  if (!CORNICES.some(([id]) => id === b.corniceStyle)) throw Error('Choose a kind of cornice from the list.');
  // Each storey above stands on the one below, inside its walls.
  let below = { width: b.width, depth: b.depth };
  // any: a storey as saved, checked here.
  const upper: UpperStorey[] = b.upper.map((u: any, i: number) => {
    const n = i + 2,
      where = STOREY_SUFFIX[n];
    if (!u || typeof u !== 'object' || Array.isArray(u)) throw Error('Storey ' + n + ' is not readable.');
    for (const key of Object.keys(u)) if (!UPPER_KEYS.includes(key)) throw Error('Storey ' + n + ' has an unknown setting: ' + key + '.');
    const s = { ...UPPER_DEFAULTS, ...u };
    s.width ??= below.width - s.x;
    s.depth ??= below.depth - s.y;
    for (const [key, name, min, max] of [
      ['x', 'its place from the left', 0, below.width],
      ['y', 'its place from the front', 0, below.depth],
      ['width', 'Width', LEAST, below.width],
      ['depth', 'Depth', LEAST, below.depth],
      ['height', 'Wall height', LEAST, 200],
    ] as const)
      if (!Number.isFinite(s[key]) || s[key] < min || s[key] > max)
        throw Error('Storey ' + n + ': ' + name + ' must be between ' + min + ' and ' + fmtMm(max) + ' mm.');
    if (s.x + s.width > below.width + 1e-9 || s.y + s.depth > below.depth + 1e-9)
      throw Error('Storey ' + n + ' reaches past the storey below: it is ' + fmtMm(s.width) + ' × ' + fmtMm(s.depth) + ' mm at ' + fmtMm(s.x) + ', ' + fmtMm(s.y) + ' mm on a storey of ' + fmtMm(below.width) + ' × ' + fmtMm(below.depth) + ' mm.');
    Object.assign(s, checkFinish(s, WALLS, s.height, ' for storey ' + n));
    s.patches = storeyPatches(b, s, where);
    if (s.floorTexture !== '') s.floorTexture = checkFloor(s.floorTexture);
    roomInside(b, s, where);
    s.openings = checkOpenings(s.openings, s, [], where);
    checkOpen(s, s.openings, where, false);
    if (!Number.isFinite(s.balcony) || s.balcony < 0 || s.balcony > 40) throw Error('Storey ' + n + ': the balcony must reach out 0 to 40 mm.');
    if (typeof s.railing !== 'boolean') throw Error('Choose whether storey ' + n + ' has a railing.');
    if (typeof s.balconyAll !== 'boolean') throw Error('Choose whether the balcony of storey ' + n + ' runs all round.');
    below = s;
    return s;
  });
  // A hip or mansard roof prints in whole panels: the top storey, its size now known, with its overhangs.
  if (b.roof === 'hip' || b.roof === 'mansard') {
    const top = upper.at(-1) ?? b;
    const across = Math.max(top.width + b.overhangLeft + b.overhangRight, top.depth + b.overhangFront + b.overhangBack);
    if (across > HIP_ACROSS) throw Error('A ' + (b.roof === 'hip' ? 'hip' : 'mansard') + ' roof is not cut to fit the plate: the top storey with its overhangs can be at most ' + HIP_ACROSS + ' mm across, not ' + fmtMm(across) + '.');
  }
  checkAccess(b, [{ ...b, openings }, ...upper]);
  // A step in front of a door: on the ground floor, the building on the table.
  if (upper.some((s) => s.openings.some((o) => o.step))) throw Error('A step is for a door on the ground floor.');
  if (b.standType !== 'none' && openings.some((o) => o.step)) throw Error('A door on a stand has no step: the base is off the table.');
  // Leaning walls: the top storey only, under a flat roof, its walls plain of doors and hatches.
  const all = [b, ...upper];
  all.forEach((s, i) => {
    if (!s.lean) return;
    const where = several ? STOREY_SUFFIX[i + 1] : '';
    // Under a storey above: its floor as wide as the tops of the walls, no balcony on it.
    const over = all[i + 1];
    if (over && (over.balcony || over.railing)) throw Error('Over walls that lean out' + where + ', the floor has no balcony or railing.');
    if (over && b.access !== 'none' && (b.accessTo === 'roof' || Number(b.accessTo) >= i + 2))
      throw Error('A way up cannot climb past walls that lean out' + where + '.');
    if (!over && b.roof !== 'flat') throw Error('Walls that lean out carry a flat roof.');
    if (!i && (b.door !== 'none' || b.rooms)) throw Error('A ground floor with walls that lean out has no garage door and one room.');
    if ((i ? s.openings : openings).some((o: BuildingOpening) => o.counter || o.flap || o.awning)) throw Error('Walls that lean out' + where + ' have no counters, flaps or awnings.');
    if (s.height * Math.tan((s.lean * Math.PI) / 180) > LEAN.reach) throw Error('The walls' + where + ' lean out too far: at most ' + LEAN.reach + ' mm at the top.');
  });
  checkContainer(b, openings);
  b.signText = checkText(b.signText, 'The sign text');
  if (typeof b.signCut !== 'boolean') throw Error('Choose raised or cut letters for the sign.');
  if (b.signText && b.sign !== 'none') {
    // As high as the board leaves room for, 2 mm clear all round; on a roof billboard, of the part above the roof.
    const h = fitHeight(b.signText, b.signWidth - 4, b.signHeight - 4);
    if (h < LETTERING.height[0]) throw Error('The sign is too small for “' + b.signText + '”: make it wider or higher, or the text shorter.');
  }
  const lettering = checkLettering(b.lettering, { ...b, openings }, doors, b.sign === 'fascia' ? signUnder(b) : Infinity, '');
  upper.forEach((u, i) => (u.lettering = checkLettering(u.lettering, u, [], Infinity, STOREY_SUFFIX[i + 2])));
  const out: Building = { ...b, openings, lettering, upper, cuts: validateCuts(b.cuts) };
  [out, ...out.upper].forEach((s, i) => (s.brickBands = storeyBands(out, s, several ? STOREY_SUFFIX[i + 1] : '')));
  checkRoof(out);
  out.props = checkProps(out);
  checkScaffolds(out);
  out.steel = checkSteel(out.steel);
  out.leaveOut = checkLeaveOut(out);
  out.damage = checkDamage(out);
  out.roofDamage = checkRoofDamage(out.roofDamage, damagedOf(out));
  checkGableFront(out);
  out.partitions = checkPartitions(out);
  [out, ...out.upper].forEach((s, k) => (s.floorTextures = checkRoomFloors(s.floorTextures, floorRooms(out, k).length, k > 0 && out.upper[k - 1].balcony > 0)));
  out.stairs = checkStairs(out);
  checkInsideClash(out);
  checkInsideExtras(out);
  checkDressedWalls(out);
  out.lift = checkLiftOff(out);
  checkAgainstNeighbour(out);
  checkAgainstBackdrop(out);
  const lift = liftOf(out);
  if (lift) checkDropBack(lift, out, stairPlace(out).base, besideBase(out), openStrips(out).length - 1, 'Passage');
  // Kept only where it has any, so a building without is as it was saved.
  if (!out.joined?.length) delete out.joined;
  if (!out.backdrop) delete out.backdrop;
  out.unfinished = checkUnfinished(out.unfinished, out as never);
  if (out.unfinished) checkBuiltSoFar(asBuilt(out as never) as Building);
  return out;
}
/** A building still going up: what stands of it is held to the same rules, and its short walls to theirs. */
function checkBuiltSoFar(b: Building) {
  if (b.leaveOut.includes('roof')) { checkLeaveOut(b); checkShopFront(b); } else b.roofDamage = checkRoofDamage(b.roofDamage, damagedOf(b));
  const short = shortWalls(b as never), all = storeyStack(b), s = all.at(-1)!, place = stairPlace(b, all), k = detailScale();
  if (!short.length) return;
  if (!b.leaveOut.includes('roof')) throw Error('The walls carry the roof: choose no roof yet, or let every wall go up to the eaves (0 mm).');
  if (s.open || s.wallStyle !== 'solid' || s.lean) throw Error('Only solid, upright walls stop short of the eaves: make the walls' + s.label + ' solid and upright, or let them go up to the eaves (0 mm).');
  for (const wall of short) {
    if (b.leaveOut.includes(wall)) throw Error('The ' + wall + ' wall is left out: put it back, or let it stop at 0 mm.');
    const w = shortWall(b, s, wall), line = wallLine(b.unfinished!, w), most = s.height - Math.min(DAMAGE.keep * Math.min(1, k), s.height / 4), name = 'The ' + wall + ' wall';
    if (w.down > most + 0.011) throw Error(name + ' stops too low: at most ' + fmtMm(Math.floor(most * 10) / 10) + ' mm under the eaves.');
    /** What has to stay under the edge: `high` over the floor. */
    const keep = (what: string, from: number, to: number, high: number, or: string) => {
      if (lowestOf(line, Math.max(0, from), Math.min(w.length, to)) >= s.floor + high - 0.01) return;
      const room = Math.floor((s.height - high) * 10) / 10;
      throw Error(name + ' stops under the top of ' + what + ': ' + (room > 0 ? 'at most ' + fmtMm(room) + ' mm under the eaves' : 'let it go up to the eaves (0 mm)') + or + '.');
    };
    for (const o of s.openings) if (o.wall === wall && (o.type !== 'window' || !b.unfinished!.empty)) keep('the ' + openingName(o, s.openings).toLowerCase(), o.at - o.width / 2 - 1, o.at + o.width / 2 + 1, o.sill + o.height + 4 * k, o.type === 'window' ? ', or leave the windows empty' : ', or make the door lower');
    if (s.garage && wall === 'front') for (const d of garageDoors(b)) keep('the garage door', d.x, d.x + d.width, d.height + 4 * k, ', or make the door lower');
    const bare = { ...b, door: 'none' } as Building;
    for (const q of [...wallTaken(bare, { ...s, openings: [] }, wall, place).filter((q) => q.name !== 'a steel column'), ...s.adverts.filter((a) => a.wall === wall).map((a) => ({ name: 'a painted advert', box: [a.start, a.from, a.end, a.to] })), ...b.climbers.filter((c) => c.wall === wall).map((c) => ({ name: 'a climbing plant', box: [0, 0, w.length, all[0].floor + c.height - s.floor] }))])
      if (q.box[3] > 0) keep(q.name, q.box[0], q.box[2], q.box[3], ', or take that off');
    for (const [i, d] of b.damage.entries()) {
      if (d.wall !== wall || ((d.kind ?? 'top') !== 'top' && d.storey !== s.n - 1)) continue;
      if ((d.kind ?? 'top') === 'top') throw Error('Broken piece ' + (i + 1) + ' is out of the top of the ' + wall + ' wall, which is not finished: choose a hole, or another wall.');
      keep('broken piece ' + (i + 1), d.at - d.width / 2, d.at + d.width / 2, (d.above ?? 0) + d.depth + 2 * k, ', or move that down');
    }
  }
}
const shortWall = (b: Building, s: Storey, wall: Wall): ShortWall => ({ wall, length: wallLength(s, wall), thick: KIT.wall, floor: s.floor, eave: s.eave, over: s.eave + (b.roof === 'flat' ? 0 : roofShape(b).rise) + 2, down: b.unfinished![wall] });
/** What is on a wall of a storey already, [u0, z0, u1, z1] from its floor, each with its name: what is painted, laid or grows on it keeps clear of them. */
function wallTaken(b: Building, s: Storey, wall: Wall, place: WallPlace): { name: string; box: Rect }[] {
  const out: { name: string; box: Rect }[] = [], L = wallLength(s, wall), H = s.height, ds = detailScale();
  for (const o of s.openings) {
    if (o.wall !== wall) continue;
    const k = o.frame ? KIT.trim : 0, side = Math.max(sideOf(o) + k, o.counter || o.flap || o.awning ? KIT.trim : 0);
    out.push({ name: 'the ' + openingName(o, s.openings).toLowerCase(), box: [o.at - o.width / 2 - side, o.sill - (o.type === 'window' ? k : 0) - underOf(o) - (o.counter ? HATCH.counter[1] + HATCH.counter[0] : 0), o.at + o.width / 2 + side, o.sill + o.height + k + overOf(o) + propOver(o)] });
  }
  if (s.garage && wall === 'front') {
    for (const d of garageDoors(b)) out.push({ name: 'a garage door', box: [d.x, 0, d.x + d.width, d.height] });
    const [pw, ph] = KIT.plaque;
    for (const q of plaquePlaces(b, garageDoors(b), s)) if (!((b.upper[0]?.balcony ?? 0) > 0)) out.push({ name: 'a bay number', box: [q.x, q.z - s.floor, q.x + pw, q.z - s.floor + ph] });
    if (b.sign === 'fascia') out.push({ name: 'the sign', box: [(L - b.signWidth) / 2, signUnder(b), (L + b.signWidth) / 2, H] });
  }
  for (const l of s.lettering) if (l.wall === wall) { const w = textWidth(l.text, l.height) / 2; out.push({ name: 'the lettering “' + l.text + '”', box: [l.at - w, l.up - l.height / 2, l.at + w, l.up + l.height / 2] }); }
  if (s.top && wall === 'front' && b.gableFront === 'stepped') out.push({ name: 'the foot of the stepped gable', box: [-9, H - GABLE_FRONT.glue, L + 9, H + 400] });
  if (s.top && wall === 'front' && hasShopFront(b)) out.push({ name: 'the foot of the shop front', box: [-9, H - shopFrontGlue(), L + 9, H + 400] });
  // The ground floor's wall, seen from this storey's left end and floor.
  const shift = wallStart(s, wall) - wallStart(place.levels[0], wall);
  const steel = place.columns(wall);
  if (steel.deep) for (const u of steel.at) out.push({ name: 'a steel column', box: [u - steel.half - shift, -s.floor, u + steel.half - shift, H + 400] });
  if (b.downpipes !== 'none' && hangsGutter(b, roofShape(b), wall)) {
    const near = 2 + FITTINGS.pipe / 2, u = b.downpipes === 'left' ? near : L - near;
    out.push({ name: 'the downpipe', box: [u - FITTINGS.pipe / 2 - 0.8 * ds, -s.floor, u + FITTINGS.pipe / 2 + 0.8 * ds, H + 400] });
  }
  b.extras.forEach((e, i) => {
    for (const q of onItsWall(e, place)) if (q.wall === wall && q.box[1] < s.eave && q.box[3] > s.floor) out.push({ name: 'the ' + extraName(b.extras, i).toLowerCase(), box: [q.box[0] - shift, q.box[1] - s.floor, q.box[2] - shift, Math.min(q.box[3], 1e4) - s.floor] });
  });
  return out;
}
/** The corner stones and the bands along a wall: an advert goes between them. */
function wallEdges(b: Building, s: Storey, wall: Wall): { name: string; box: Rect }[] {
  const ends = b.quoins ? DETAIL.quoinLong : 0, H = s.height, L = wallLength(s, wall), foot = Math.max(s.relief.plinth, b.bands && s.n > 1 ? DETAIL.bandFoot : 0);
  return [
    ...(ends ? [{ name: 'the corner stones', box: [-9, 0, ends, H] as Rect }, { name: 'the corner stones', box: [L - ends, 0, L + 9, H] as Rect }] : []),
    ...(foot ? [{ name: 'the band along the foot of the wall', box: [-9, 0, L + 9, foot] as Rect }] : []),
    ...(s.relief.cornice ? [{ name: 'the cornice', box: [-9, H - s.relief.cornice, L + 9, H] as Rect }] : []),
  ];
}
/** A wall of a storey for what goes on it: how long and high, and what is there already, in a building already checked. */
export function wallSpots(input: any, k: number, wall: string): { length: number; height: number; taken: Rect[] } {
  const [t, rest] = ownThickness(input);
  return withBuilding(t, () => {
    const b = rest as Building, all = storeyStack(b), s = all[k];
    return { length: wallLength(s, wall), height: s.height, taken: [...wallTaken(b, s, wall as Wall, stairPlace(b, all)), ...wallEdges(b, s, wall as Wall)].map((q) => q.box).concat(s.adverts.filter((a) => a.wall === wall).map((a): Rect => [a.start, a.from, a.end, a.to])) };
  });
}
/** The rows of brick of a storey, checked. */
function storeyBands(b: Building, s: StoreySettings, where: string): BrickBand[] {
  const list = checkBrickBands(s.brickBands, s, WALLS, b, where);
  if (list.length && (s.open || s.wallStyle !== 'solid')) throw Error('Brick bands' + where + ' need solid walls: remove them, or make the walls solid again.');
  if (list.length && b.container !== 'none') throw Error('The steel walls of a container have no rows of brick: remove the brick bands, or choose no container.');
  return list;
}
/** The painted adverts of every storey and the climbing plants: they need the rest of the building checked first. */
function checkDressedWalls(b: Building) {
  checkTrimmedWalls(b);
  checkStepRoofs(b);
  if (!b.climbers?.length && ![b, ...b.upper].some((s) => s.adverts?.length)) {
    for (const s of [b, ...b.upper]) s.adverts = [];
    b.climbers = [];
    return;
  }
  const all = storeyStack(b), place = stairPlace(b, all), several = all.length > 1;
  [b, ...b.upper].forEach((u, i) => {
    const s = all[i], where = several ? STOREY_SUFFIX[i + 1] : '';
    if (u.adverts?.length) {
      if (b.container !== 'none') throw Error('The ribbed walls of a container take no painted advert: remove it, or choose no container.');
      if (s.open || s.wallStyle !== 'solid') throw Error('A painted advert' + where + ' needs a solid wall: remove it, or make the walls solid again.');
      if (s.relief.pilasters || s.relief.panels) throw Error('A painted advert' + where + ' needs a flat wall: take the pilasters and the sunk panels off, or remove the advert.');
    }
    u.adverts = checkAdverts(u.adverts, WALLS.filter((w) => !b.leaveOut.includes(w)), (w) => wallLength(s, w), s.height, (w) => [...wallTaken(b, s, w as Wall, place), ...wallEdges(b, s, w as Wall)], where);
  });
  b.climbers = checkClimbers(b.climbers, WALLS, (w, name) => climbedWall(b, all, w as Wall, name));
}
/** The roofs on the steps of a building that gets narrower upwards. */
const stepRoofs = (b: Building, s: Storey, above: Storey | undefined) => (above ? stepRoofsOf(b, s, above, reliefOut(b, above.relief)) : []);
function checkStepRoofs(b: Building) {
  if (!b.stepRoof) return;
  const all = storeyStack(b), place = stairPlace(b, all);
  let any = false;
  all.slice(1).forEach((s, i) => {
    const under = all[i], u = b.upper[i], roofs = stepRoofs(b, under, s);
    if (!roofs.length) return;
    any = true;
    const which = 'the roof on the step round storey ' + s.n;
    if (u.balcony || u.railing) throw Error('Storey ' + s.n + ' has a balcony or a railing where its step would have a roof: take that off, or choose None for the roof on the steps.');
    if (under.lean || s.open || b.container !== 'none') throw Error('A roof on the steps needs straight, closed storeys: choose None for the roof on the steps, or change the storeys.');
    for (const r of roofs) {
      const wall = r.side as Wall, high = Math.max(...r.high), hit = wallTaken(b, s, wall, place).find((q) => q.box[1] < high + 0.4 && q.box[3] > 0) ?? wallTaken(b, under, wall, place).find((q) => q.box[3] > under.height + 0.5);
      if (hit) throw Error(hit.name[0].toUpperCase() + hit.name.slice(1) + ' on the ' + wall + ' of storey ' + s.n + ' is where ' + which + ' would lie: move it' + (b.stepRoof === 'slope' ? ', make the pitch of that roof less' : '') + ', or choose None for the roof on the steps.');
      if (stepRoofDeep(r) > 186) throw Error('The step in front of storey ' + s.n + ' is too deep for a roof in one piece: at most 186 mm with what it reaches out.');
    }
  });
  if (!any) throw Error('A roof on the steps needs a storey that stands back from the one below: make an upper storey narrower or less deep, or choose None.');
}
/** The trim strips of every storey: they too go round what is on the walls. */
function checkTrimmedWalls(b: Building) {
  const list = [b, ...b.upper];
  if (list.every((s) => s.trims === undefined)) return;
  const all = storeyStack(b), place = stairPlace(b, all);
  list.forEach((u, i) => {
    const s = all[i], where = all.length > 1 ? STOREY_SUFFIX[i + 1] : '';
    if (u.trims?.length && (s.open || s.wallStyle !== 'solid' || b.container !== 'none')) throw Error('Trim strips' + where + ' need solid, flat walls: remove them, or make the walls solid again.');
    const trims = checkTrims(u.trims, () => WALLS.filter((w) => !b.leaveOut.includes(w)).map((wall) => {
      const taken = [...wallTaken(b, s, wall, place), ...(s.adverts ?? []).filter((a) => a.wall === wall).map((a) => ({ name: 'a painted advert', box: [a.start, a.from, a.end, a.to] as Rect }))];
      return { wall, name: wall + ' wall', length: wallLength(s, wall), height: s.height, windows: windowBoxes(s, wall), taken };
    }), where);
    if (trims) u.trims = trims;
    else delete u.trims;
  });
}
/** The windows of a wall with all that is round them, from the storey's floor. */
const windowBoxes = (s: Storey, wall: Wall): Rect[] => s.openings.filter((o) => o.wall === wall && o.type === 'window' && !o.by && !o.mouth && !o.open).map((o) => {
  const k = o.frame ? KIT.trim : 0, side = Math.max(sideOf(o) + k, o.counter ? KIT.trim : 0);
  return [o.at - o.width / 2 - side, o.sill - k - underOf(o) - (o.counter ? HATCH.counter[1] + HATCH.counter[0] : 0), o.at + o.width / 2 + side, o.sill + o.height + k + overOf(o)];
});
/** How high a plant can climb a wall: over every storey that stands flush with the one below. */
function climbedWall(b: Building, all: readonly Storey[], wall: Wall, name: string) {
  if (b.leaveOut.includes(wall)) throw Error(name + ' grows on the ' + wall + ' wall, which is left out: choose another wall.');
  if (b.container !== 'none') throw Error(name + ' needs a wall to hold on to: nothing climbs the steel walls of a container.');
  const ground = all[0], plane = (l: Storey) => ({ front: l.oy, back: -(l.oy + l.depth), left: l.ox, right: -(l.ox + l.width) })[wall], solid = (l: Storey) => !l.open && l.wallStyle === 'solid';
  if (!solid(ground)) throw Error(name + ' needs a solid wall to climb: make the walls of the ground floor solid, or remove the plant.');
  let high = ground.eave, why = 'as high as its wall';
  for (const s of all.slice(1)) {
    if (ground.lean || s.lean || Math.abs(plane(s) - plane(ground)) > 0.01) { why = 'the storey over it does not stand flush with it'; break; }
    if (!solid(s)) { why = 'the storey over it has no solid walls'; break; }
    high = s.eave;
  }
  return { length: wallLength(ground, wall), high: high - ground.floor, why };
}
/** What stands on the roof, on the plan of the top storey: its damage stays clear of it. */
function onRoof(b: Building): OnRoof[] {
  // There is always the ground floor.
  const top = storeyStack(b).at(-1)!, shape = roofShape(b), F = FITTINGS, c = b.chimney;
  return [
    ...(c ? [{ name: 'the chimney', box: [c.x - c.width / 2 - F.cap, c.y - c.depth / 2 - F.cap, c.x + c.width / 2 + F.cap, c.y + c.depth / 2 + F.cap] }] : []),
    ...b.rooflights.map((l, i) => ({ name: 'rooflight ' + (i + 1), box: [l.x - l.width / 2 - F.lightFrame, l.y - l.depth / 2 - F.lightFrame, l.x + l.width / 2 + F.lightFrame, l.y + l.depth / 2 + F.lightFrame] })),
    // Each dormer is on a sloped panel: checked.
    ...b.dormers.map((d, i) => ({ name: 'dormer ' + (i + 1), box: dormerShape(shape, d)!.foot })),
    ...roofExtras(b.extras, top, (x, y) => roofAt(shape, x, y), stairPlace(b)),
  ];
}
function damagedOf(b: Building): DamagedRoof {
  const top = storeyStack(b).at(-1)!, { saw } = roofShape(b);
  const wayUp = (b.access !== 'none' && b.accessTo === 'roof') || b.extras.some((e) => e.type === 'steelstair' && e.to === 'roof');
  return { ...b, width: top.width, depth: top.depth, wayUp, shopFront: hasShopFront(b), tooth: saw ? saw.w : null, things: onRoof(b) };
}
/** On each storey a partition, a flight of stairs and a prop keep clear of each other, on the plan. */
function checkInsideClash(b: Building) {
  const h = INSIDE.thick / 2;
  const things = [
    ...b.partitions.map((q, i) => ({ storey: q.storey, name: 'Partition ' + (i + 1), box: [Math.min(q.x0, q.x1) - h, Math.min(q.y0, q.y1) - h, Math.max(q.x0, q.x1) + h, Math.max(q.y0, q.y1) + h] })),
    ...b.stairs.map((q, i) => ({ storey: q.storey, name: 'Stairs ' + (i + 1), box: flightOf(b, q).box })),
    ...b.props.filter((p) => p.storey >= 0).map((p, _i) => {
      const [fw, fd] = propFootprint(p.type, p.rotation);
      return { storey: p.storey, name: 'prop ' + (b.props.indexOf(p) + 1), box: [p.x, p.y, p.x + fw, p.y + fd] };
    }),
  ];
  const meets = (a: readonly number[], c: readonly number[]) => a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3];
  const named = (t: { name: string }) => t.name[0].toUpperCase() + t.name.slice(1);
  for (const [i, a] of things.entries())
    for (const c of things.slice(i + 1))
      if (a.storey === c.storey && meets(a.box, c.box))
        if (!(a.name.startsWith('Partition') && c.name.startsWith('Partition'))) throw Error(a.name + ' stands on ' + c.name.toLowerCase() + ': move one of them.');
  // Each flight's stairwell, cut in the floor above as buildGarage cuts it: nothing stands over it.
  const g = INSIDE.stair.well;
  b.stairs.forEach((q, k) => {
    const [x0, y0, x1, y1] = flightOf(b, q).box,
      well = [x0 - g, y0 - g, x1 + g, y1 + g];
    for (const t of things) if (t.storey === q.storey + 1 && meets(t.box, well)) throw Error(named(t) + ' stands over the stairwell of stairs ' + (k + 1) + ': move one of them.');
  });
  // Over a pit bay the track runs through the base, as wide as the cut through it: nothing on the ground floor stands over it.
  if (b.lane) {
    const half = b.lane.width / 2 + KIT.lanePlay,
      lane = [b.width / 2 - half, -Infinity, b.width / 2 + half, b.depth - KIT.wall - b.play];
    for (const t of things)
      if (t.storey === 0 && meets(t.box, lane))
        throw Error(named(t) + ' stands over the track through the garage: keep it out of the ' + fmtMm(2 * half) + ' mm in the middle of the floor.');
  }
  for (const e of passagesOf(b)) {
    const [x0, y0, x1, y1] = passageStrip(e, b), side = e.way === 'side';
    for (const t of things)
      if (t.storey === 0 && meets(t.box, [x0, y0, x1, y1]))
        throw Error(named(t) + ' stands in the passage: keep the floor free from ' + fmtMm(side ? y0 : x0) + ' to ' + fmtMm(side ? y1 : x1) + ' mm from the ' + (side ? 'front' : 'left') + ', or move the passage.');
  }
}

/**
 * Partitions and stairs: a partition thick, at least so long, its top this far
 * under the ceiling (clear of the frame under the floor above), its doorway at
 * least this far from its ends; a flight of stairs wide, its steps at most this
 * high and this deep, kept this far inside the walls, clear of the frames under
 * the floor above, its stairwell this much bigger all round.
 */
export const INSIDE = thicknessTable({ thick: 2.4, least: LEAST, under: 1, doorEdge: 4, stair: { width: 22, rise: 8, tread: 9, slab: 4, keep: 10, well: 1 } }, { thick: 'inner' }, {
  // A partition's doorway from its ends: twice the partition, at most 4 mm.
  doorEdge: (k) => Math.min(4, Math.max(LEAST, 2 * k.thick)),
}, ['stair']);
// The storey a partition or a flight stands on, and its room on the plan of the ground floor.
function storeyRoom(b: Building, k: number, name: string) {
  const all = storeyStack(b);
  if (!Number.isInteger(k) || k < 0 || k >= all.length) throw Error(name + ' stands on a storey the building has not got.');
  const s = all[k];
  return { s, all, x0: s.ox + KIT.wall + b.play, y0: s.oy + KIT.wall + b.play, x1: s.ox + s.width - KIT.wall - b.play, y1: s.oy + s.depth - KIT.wall - b.play };
}
function checkPartitions(b: Building): Partition[] {
  // any: the partitions as saved, checked here.
  const list: any = b.partitions ?? [];
  if (!Array.isArray(list) || list.length > 24) throw Error('A building has at most 24 partitions.');
  return list.map((q: any, i: number) => {
    const name = 'Partition ' + (i + 1);
    if (!q || typeof q !== 'object' || Object.keys(q).some((k) => !['storey', 'x0', 'y0', 'x1', 'y1', 'door'].includes(k))) throw Error(name + ' has a storey, two ends and a doorway or none.');
    const p = { storey: q.storey ?? 0, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, door: q.door ?? null };
    if (![p.x0, p.y0, p.x1, p.y1].every(Number.isFinite)) throw Error(name + ' has two ends.');
    if (Math.abs(p.x0 - p.x1) > 1e-9 && Math.abs(p.y0 - p.y1) > 1e-9) throw Error(name + ' runs along the width or the depth, not across.');
    const L = Math.hypot(p.x1 - p.x0, p.y1 - p.y0);
    if (L < INSIDE.least) throw Error(name + ' is at least ' + INSIDE.least + ' mm long.');
    const r = storeyRoom(b, p.storey, name), h = INSIDE.thick / 2;
    const along = Math.abs(p.y0 - p.y1) < 1e-9;
    const [lo, hi] = [Math.min(along ? p.x0 : p.y0, along ? p.x1 : p.y1), Math.max(along ? p.x0 : p.y0, along ? p.x1 : p.y1)];
    const ok = along ? lo >= r.x0 - 1e-6 && hi <= r.x1 + 1e-6 && p.y0 - h >= r.y0 && p.y0 + h <= r.y1 : lo >= r.y0 - 1e-6 && hi <= r.y1 + 1e-6 && p.x0 - h >= r.x0 && p.x0 + h <= r.x1;
    if (!ok) throw Error(name + ' stands inside ' + (p.storey ? 'storey ' + (p.storey + 1) : 'the ground floor') + ', between its walls.');
    if (p.door !== null) {
      const d = p.door;
      if (typeof d !== 'object' || Object.keys(d).some((k) => !['at', 'width', 'height'].includes(k)) || ![d.at, d.width, d.height].every(Number.isFinite)) throw Error(name + ': its doorway has a place, a width and a height.');
      if (d.width < LEAST || d.at - d.width / 2 < INSIDE.doorEdge || d.at + d.width / 2 > L - INSIDE.doorEdge) throw Error(name + ': its doorway keeps ' + INSIDE.doorEdge + ' mm from each end.');
      // Partition kept over its doorway: 6 mm, or 2.5 times a thinner partition.
      const over = Math.min(6, 2.5 * INSIDE.thick);
      if (d.height < LEAST || d.height > r.s.height - KIT.lipDepth - INSIDE.under - over) throw Error(name + ': its doorway is ' + LEAST + ' to ' + fmtMm(r.s.height - KIT.lipDepth - INSIDE.under - over) + ' mm high, under the top of the partition.');
      p.door = { at: d.at, width: d.width, height: d.height };
    }
    return p;
  });
}
/** The rooms of a storey, on the plan of the ground floor: what its partitions, and on the ground floor its dividing walls, part. */
export function floorRooms(b: Building, k: number): FloorRoom[] {
  const { s, x0, y0, x1, y1 } = storeyRoom(b, k, 'A floor');
  const t = KIT.wall / 2 + b.play,
    h = INSIDE.thick / 2;
  const walls = k ? [] : dividers(b).map((at): PlanRect => (b.rooms!.along === 'width' ? [at - t, 0, at + t, s.depth] : [0, at - t, s.width, at + t]));
  for (const q of b.partitions) {
    if (q.storey !== k) continue;
    const along = Math.abs(q.y0 - q.y1) < 1e-9;
    walls.push(along ? [Math.min(q.x0, q.x1), q.y0 - h, Math.max(q.x0, q.x1), q.y0 + h] : [q.x0 - h, Math.min(q.y0, q.y1), q.x0 + h, Math.max(q.y0, q.y1)]);
  }
  return roomsWithin([x0, y0, x1, y1], walls);
}
/**
 * A changed building, its rooms' floors where they were: a partition that
 * comes or goes numbers the rooms afresh, and where only one room is left its
 * floor is the storey's. The ground floor's is the building's too: the storeys
 * and balconies that followed it keep what they had. `before` is as checked; `after`
 * need not be, and stays as it is while it cannot be built.
 */
// any: the changed settings, as the page has them.
export function keepFloors(before: Building, after: any): any {
  const parts = (b: any) => [b, ...(b?.upper ?? [])];
  if (!parts(after).some((s) => Object.keys(s?.floorTextures ?? {}).length)) return after;
  try {
    const next = validateBuilding(after) as Building;
    const rooms = (b: Building) => withBuilding(b, () => storeyStack(b).map((_, k) => floorRooms(b, k)));
    const was = rooms(before),
      now = rooms(next);
    let first = after.floorTexture;
    const [ground, ...upper] = parts(after).map((s, k) => {
      if (!was[k] || !now[k]) return s;
      const { floors, whole } = floorsMoved(s.floorTextures ?? {}, was[k], now[k]), own = (k && s.floorTexture) || after.floorTexture;
      if (!whole) return { ...s, floorTextures: floors };
      if (!k) first = whole;
      return { ...s, floorTexture: whole, floorTextures: k && s.balcony > 0 ? { balcony: own, ...floors } : floors };
    });
    if (first !== after.floorTexture) for (const s of upper) s.floorTexture ||= after.floorTexture;
    return { ...ground, upper };
  } catch {
    return after;
  }
}
// The floors of a storey's rooms, checked. A room or a balcony that is no longer there takes its floor with it.
function checkRoomFloors(floors: unknown, rooms: number, balcony: boolean): Record<string, string> {
  if (!floors || typeof floors !== 'object' || Array.isArray(floors)) throw Error('The floors of the rooms are not readable.');
  const out: Record<string, string> = {};
  for (const [key, t] of Object.entries(floors)) {
    if (key !== 'balcony' && !/^[1-9]\d?\d?$/.test(key)) throw Error('A floor is for a room or a balcony, not for ' + key + '.');
    const kind = checkFloor(t);
    if (key === 'balcony' ? balcony : rooms > 1 && Number(key) <= rooms) out[key] = kind;
  }
  return out;
}
/** A flight of stairs: how many steps, how high, its run and its footprint on the plan [x0, y0, x1, y1]. */
export function flightOf(b: Building, q: Flight) {
  const all = storeyStack(b), s = all[q.storey], next = all[q.storey + 1];
  const S = INSIDE.stair;
  const rise = next.floor - s.floor;
  const steps = Math.max(2, Math.ceil(rise / S.rise - 1e-9));
  const run = steps * S.tread;
  const [w, d] = q.rotation % 180 ? [run, S.width] : [S.width, run];
  return { steps, rise: rise / steps, run, box: [q.x, q.y, q.x + w, q.y + d], floor: s.floor, top: next.floor };
}
function checkStairs(b: Building): Flight[] {
  // any: the stairs as saved, checked here.
  const list: any = b.stairs ?? [];
  if (!Array.isArray(list) || list.length > 8) throw Error('A building has at most 8 flights of stairs.');
  const all = storeyStack(b);
  const placed: { storey: number; box: number[]; name: string }[] = [];
  return list.map((q: any, i: number) => {
    const name = 'Stairs ' + (i + 1);
    if (!q || typeof q !== 'object' || Object.keys(q).some((k) => !['storey', 'x', 'y', 'rotation'].includes(k))) throw Error(name + ' has a storey, a place and a turn.');
    const p = { storey: q.storey ?? 0, x: q.x, y: q.y, rotation: q.rotation ?? 0 };
    if (![p.x, p.y].every(Number.isFinite) || ![0, 90, 180, 270].includes(p.rotation)) throw Error(name + ' has a place and a turn of 0, 90, 180 or 270\u00b0.');
    if (!Number.isInteger(p.storey) || p.storey < 0 || p.storey >= all.length - 1) throw Error(name + ' climbs to a storey above: put it on a storey with one over it.');
    const { box } = flightOf(b, p);
    // Inside the storey's walls and those of the one above, clear of the frames under the floor.
    for (const st of [all[p.storey], all[p.storey + 1]]) {
      const k = INSIDE.stair.keep;
      if (box[0] < st.ox + k || box[1] < st.oy + k || box[2] > st.ox + st.width - k || box[3] > st.oy + st.depth - k)
        throw Error(name + ' stands ' + k + ' mm inside the walls of ' + (p.storey ? 'storey ' + (p.storey + 1) : 'the ground floor') + ' and of the storey above, clear of the frame under its floor.');
    }
    for (const o of placed) if (o.storey === p.storey && box[0] < o.box[2] && o.box[0] < box[2] && box[1] < o.box[3] && o.box[1] < box[3]) throw Error(name + ' stands on ' + o.name + '.');
    placed.push({ storey: p.storey, box, name: name.toLowerCase() });
    return p;
  });
}

/** The stepped gable: its board thick, glued this far down the wall, clear of the roof by this much. */
export const GABLE_FRONT = thicknessTable({ thick: 2.5, glue: 8, clear: 4, crown: 4 }, { thick: { role: 'wall', scale: 2.5 / 3 } }, {}, ['glue', 'clear', 'crown']);
function checkGableFront(b: Building) {
  if (!['none', 'stepped'].includes(b.gableFront)) throw Error('Choose a stepped gable, or none.');
  if (b.gableFront === 'none') return;
  if (!Number.isInteger(b.gableSteps) || b.gableSteps < 1 || b.gableSteps > 6) throw Error('A stepped gable has 1 to 6 steps a side.');
  if (b.roof !== 'gable' || b.ridge !== 'depth') throw Error('A stepped gable stands on a two-sided roof whose gable faces the front: its ridge front to back.');
  if (b.overhangFront > 0) throw Error('The stepped gable stands where the roof would overhang the front: set the overhang at the front to 0.');
  if (b.leaveOut.includes('roof') || b.leaveOut.includes('front')) throw Error('A stepped gable needs the roof and the front wall.');
  if (b.sign === 'fascia' || b.cornice) throw Error('The stepped gable covers the top of the front wall, where the sign or the cornice would be: choose one.');
  const all = storeyStack(b),
    top = all[all.length - 1];
  // Under the board: each front opening with its frame, lintel and flap, and the lettering.
  const under = top.height - GABLE_FRONT.glue - detailScale();
  for (const o of top.openings.filter((o) => o.wall === 'front'))
    if (o.sill + o.height + (o.frame ? KIT.trim : 0) + overOf(o) + propOver(o) > under + ROUNDED)
      throw Error('The stepped gable is glued over the top ' + GABLE_FRONT.glue + ' mm of the front wall: keep the ' + openingName(o, top.openings).toLowerCase() + (o.lintel ? ', its lintel' : '') + (propOver(o) ? ', its ' + propName(o) : '') + ' under it.');
  top.lettering.forEach((l, i) => {
    if (l.wall === 'front' && l.up + l.height / 2 > under - 1)
      throw Error('The stepped gable is glued over the top ' + GABLE_FRONT.glue + ' mm of the front wall: keep lettering ' + (i + 1) + top.label + ' under it, its middle at most ' + fmtMm(under - 1 - l.height / 2) + ' mm up.');
  });
}
/** The stepped gable's outline in the plane of the front wall: u along it, z up; each step clear of the roof over it. */
export function gableFrontOutline(b: Building) {
  const all = storeyStack(b),
    top = all[all.length - 1],
    shape = roofShape(b);
  const W = top.width,
    n = b.gableSteps,
    sw = W / (2 * n + 1);
  const thick = KIT.roof * Math.hypot(shape.panels[0]?.t ?? 0, 1);
  const over = (u: number) => top.eave + roofAt(shape, u, 0) + thick;
  const tops = Array.from({ length: 2 * n + 1 }, (_, k) => Math.max(over(k * sw), over((k + 1) * sw), over(Math.min(Math.max(W / 2, k * sw), (k + 1) * sw))) + GABLE_FRONT.clear + (k === n ? GABLE_FRONT.crown : 0));
  const zb = top.eave - GABLE_FRONT.glue;
  const pts: Vec2[] = [[0, zb], [W, zb]];
  for (let k = 2 * n; k >= 0; k--) pts.push([(k + 1) * sw, tops[k]], [k * sw, tops[k]]);
  return pts;
}

/** The patches of a storey, checked: on solid walls. */
// any: a storey as saved, its size and its finish checked.
function storeyPatches(b: any, s: any, where: string): WallPatch[] {
  const k = detailScale(),
    list = checkPatches(s.patches, WALLS, (w) => wallLength(s, w), s.height, Math.round(PATCHES.least * Math.min(1, k) * 100) / 100, Math.ceil(PATCHES.strip[1] * k), where);
  if (list.length && b.container !== 'none') throw Error('The steel walls of a container have no patches of another material: remove them, or choose no container.');
  if (list.length && s.wallStyle !== 'solid') throw Error('Patches' + where + ' need solid walls: remove them, or make the walls solid again.');
  return list;
}

/** Breaches: at most so many; each at least `least` wide and deep, and `keep` of the wall left under it. */
export const DAMAGE = Object.freeze({ most: 6, least: 1, keep: 10 });
/**
 * The breaches, checked: in a wall of the top storey that is there, with the
 * roof left out, inside the wall clear of its corners, not as low as the
 * floor, clear of the windows and doors.
 */
function checkDamage(b: Building): Breach[] {
  // any: the breaches as saved, checked here.
  const list: any = b.damage ?? [];
  if (!Array.isArray(list) || list.length > DAMAGE.most) throw Error('A building has at most ' + DAMAGE.most + ' broken pieces.');
  if (list.some((d: any) => (d?.kind ?? 'top') === 'top') && !b.leaveOut.includes('roof')) throw Error('The top of a wall breaks off only with the roof left out: leave the roof out first, or choose a hole.');
  const all = storeyStack(b),
    top = all[all.length - 1];
  return list.map((d: any, i: number) => {
    const name = 'Broken piece ' + (i + 1);
    if (d && typeof d === 'object' && !isOldBreak(d)) return checkBreak(b, all, d, name);
    if (!d || typeof d !== 'object' || Object.keys(d).some((k) => !['wall', 'at', 'width', 'depth'].includes(k))) throw Error(name + ' has a wall, a place, a width and a depth.');
    if (!['front', 'back', 'left', 'right'].includes(d.wall)) throw Error(name + ': choose the front, back, left or right wall.');
    if (b.leaveOut.includes(d.wall)) throw Error(name + ' is in a wall that is left out.');
    const L = d.wall === 'front' || d.wall === 'back' ? top.width : top.depth;
    const q = { wall: d.wall, at: d.at, width: d.width, depth: d.depth };
    if (![q.at, q.width, q.depth].every(Number.isFinite)) throw Error(name + ' has a place, a width and a depth.');
    if (q.width < DAMAGE.least || q.depth < DAMAGE.least) throw Error(name + ' is at least ' + DAMAGE.least + ' mm wide and deep.');
    const edge = Math.round((KIT.wall + KIT.frame) * 100) / 100;
    if (q.at - q.width / 2 < edge || q.at + q.width / 2 > L - edge) throw Error(name + ' reaches into a corner: keep it ' + edge + ' mm from both ends of the ' + fmtMm(L) + ' mm wall.');
    // Wall left under a breach: 10 mm, or a quarter of a low wall.
    const keep = Math.min(DAMAGE.keep * Math.min(1, detailScale()), top.height / 4);
    if (q.depth > top.height - keep) throw Error(name + ' reaches too far down: at most ' + fmtMm(top.height - keep) + ' mm, leaving ' + fmtMm(keep) + ' mm of wall.');
    for (const o of top.openings.filter((o) => o.wall === d.wall)) {
      const across = Math.abs(o.at - q.at) < o.width / 2 + q.width / 2 + KIT.trim + 2;
      if (across && o.sill + o.height + KIT.trim + 2 > top.height - q.depth) throw Error(name + ' reaches into the ' + openingName(o, top.openings).toLowerCase() + ' under it: make it shallower or move it along.');
    }
    return q;
  });
}
/** A wall of a storey as a break sees it. */
function breakWall(b: Building, s: Storey, w: Wall): BreakWall {
  const sides = s.garage && w === 'front' ? garageDoors(b).map((q) => [q.x, s.floor, q.x + q.width, s.floor + q.height] as const) : [];
  const room = KIT.trim + 2;
  const holes = s.openings.filter((o) => o.wall === w).map((o) => [o.at - o.width / 2, s.floor + o.sill, o.at + o.width / 2, s.floor + o.sill + o.height] as const);
  const words = s.lettering.filter((l) => l.wall === w).map((l) => { const h = textWidth(l.text, l.height) / 2; return [l.at - h, s.floor + l.up - l.height / 2, l.at + h, s.floor + l.up + l.height / 2] as const; });
  return {
    wall: w, length: wallLength(s, w), floor: s.floor, eave: s.eave, over: s.eave + (s.top && b.roof !== 'flat' ? roofShape(b).rise : 0) + 2, thick: KIT.wall,
    main: textureOf(s, w), lower: s.lowerTexture, split: bandTop(s, s.floor), patches: patchBoxes(s, w, wallLength(s, w), s.floor, s.eave),
    side: KIT.wall + KIT.frame, low: 2, high: KIT.lipDepth + 2,
    clear: [...sides, ...holes, ...words].map(([a, c, e, f]) => [a - room, c - room, e + room, f + room]),
  };
}
/** A break with settings of its own: what is broken, on which storey, along the bricks, with rubble. */
// any: a breach as saved, checked here.
function checkBreak(b: Building, all: Storey[], d: any, name: string): Breach {
  const known = ['wall', 'at', 'width', 'depth', ...BREAK_KEYS];
  if (Object.keys(d).some((k) => !known.includes(k))) throw Error(name + ' has a setting this version does not know.');
  const kind = d.kind ?? 'top', edge = d.edge ?? 'bricks', number = d.number ?? 1, skin = d.skin ?? 0, rubble = d.rubble ?? 0, storey = kind === 'top' ? all.length - 1 : d.storey ?? 0;
  if (!BREAK_KINDS.some(([id]) => id === kind)) throw Error(name + ': choose the top of the wall, a hole right through or only the outer layer.');
  if (!BREAK_EDGES.some(([id]) => id === edge)) throw Error(name + ': choose an edge along the bricks or a ragged one.');
  if (!WALLS.includes(d.wall)) throw Error(name + ': choose the front, back, left or right wall.');
  if (b.leaveOut.includes(d.wall)) throw Error(name + ' is in a wall that is left out.');
  const s = all[storey];
  if (!Number.isInteger(storey) || !s) throw Error(name + ' is on a storey the building does not have.');
  if (s.open || s.wallStyle !== 'solid') throw Error(name + ' needs a solid wall: this storey has open or framed walls.');
  if (b.container !== 'none') throw Error('The steel walls of a container do not break.');
  const above = kind === 'top' ? 0 : d.above ?? 10;
  if (![d.at, d.width, d.depth, above].every(Number.isFinite)) throw Error(name + ' has a place, a width and a height.');
  if (!Number.isInteger(number) || number < BREAK_LIMITS.number[0] || number > BREAK_LIMITS.number[1]) throw Error(name + ': its pattern is a whole number from 1 to 99.');
  const most = (v: unknown, [lo, hi]: readonly number[], what: string) => { const top = Math.ceil(hi * detailScale()); if (!Number.isFinite(v) || (v as number) < lo || (v as number) > top) throw Error(name + ': ' + what + ' from ' + lo + ' to ' + top + ' mm.'); };
  most(skin, BREAK_LIMITS.skin, 'the outer layer comes off round it');
  most(rubble, BREAK_LIMITS.rubble, 'the rubble reaches out');
  if (d.width < DAMAGE.least || d.depth < DAMAGE.least) throw Error(name + ' is at least ' + DAMAGE.least + ' mm wide and high.');
  const w = breakWall(b, s, d.wall as Wall), edgeAt = Math.round(w.side * 100) / 100;
  if (d.at - d.width / 2 < edgeAt - 0.03 || d.at + d.width / 2 > w.length - edgeAt + 0.03) throw Error(name + ' reaches into a corner: keep it ' + edgeAt + ' mm from both ends of the ' + fmtMm(w.length) + ' mm wall.');
  if (kind === 'top') {
    const keep = Math.min(DAMAGE.keep * Math.min(1, detailScale()), s.height / 4);
    if (d.depth > s.height - keep + 0.03) throw Error(name + ' reaches too far down: at most ' + fmtMm(s.height - keep) + ' mm, leaving ' + fmtMm(keep) + ' mm of wall.');
  } else if (above < 0 || above + d.depth > s.height + 0.03) throw Error(name + ' is higher than its wall: ' + fmtMm(s.height) + ' mm from the floor at most.');
  if ((kind === 'skin' || skin > 0) && !skinDepth(KIT.wall, cutDepth(b))) throw Error(name + ': walls ' + fmtMm(KIT.wall) + ' mm thick are too thin to lose only their outer layer.');
  return { wall: d.wall, at: d.at, width: d.width, depth: d.depth, kind, ...(kind !== 'top' && { storey, above }), edge, skin, rubble, number };
}
/** The breaches with rubble at the foot of their wall, numbered. */
const heapsOf = (b: Building) => b.damage.flatMap((d, i) => ((d.rubble ?? 0) > 0 ? [{ d, id: 'rubble-' + (i + 1), name: 'Rubble ' + (i + 1) }] : []));
/** Where a heap lies on the table: its middle along the wall and its size, against the base. */
export function heapPlace(b: Building, d: Breach) {
  const all = storeyStack(b), s = all[(d.kind ?? 'top') === 'top' ? all.length - 1 : d.storey ?? 0], g = all[0], k = detailScale();
  // Along the ground floor's wall, right under the breach.
  const along: Record<Wall, number> = { front: s.ox + d.at, back: g.width - (s.ox + s.width - d.at), left: g.depth - (s.oy + s.depth - d.at), right: s.oy + d.at };
  const out = d.rubble!, width = Math.min(Math.max(d.width * 1.15, out * 1.2), 150 * k, wallLength(g, d.wall)),
    at = Math.min(Math.max(along[d.wall], width / 2), wallLength(g, d.wall) - width / 2);
  return { at, width, out, from: KIT.ledge + 0.3 };
}
/** The heaps on the plan, [x0, y0, x1, y1]. */
export const heapFeet = (b: Building): [number, number, number, number][] => heapsOf(b).map(({ d }) => {
  const { at, width, out, from } = heapPlace(b, d), a = at - width / 2, c = at + width / 2, W = b.width, D = b.depth;
  return d.wall === 'front' ? [a, -from - out, c, -from] : d.wall === 'back' ? [W - c, D + from, W - a, D + from + out] : d.wall === 'left' ? [-from - out, D - c, -from, D - a] : [W + from, a, W + from + out, c];
});
/**
 * A breach's ragged gap, in the plane of its wall: u along the wall from its
 * left end as seen from outside, z up; from above the top down, its foot
 * jagged, the same every time for the same breach.
 */
export function breachOutline(d: Breach, zTop: number) {
  const u0 = d.at - d.width / 2,
    u1 = d.at + d.width / 2,
    n = Math.max(3, Math.round(d.width / 7));
  // A steady, uneven run of depths: from the size and the place, no randomness.
  const jag = (k: number) => 0.62 + 0.38 * Math.abs(Math.sin(k * 12.9898 + d.at * 0.7 + d.width * 0.31));
  const foot: Vec2[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    // Shallower at its sides, deepest in its middle, ragged all along.
    const shape = Math.sin(Math.PI * (0.15 + 0.7 * t));
    foot.push([u0 + (u1 - u0) * t, zTop - d.depth * (k === 0 || k === n ? 0.25 : shape * jag(k))]);
  }
  return [[u0, zTop + 1], ...foot, [u1, zTop + 1]].reverse();
}

const LEAVE_OUT = ['roof', 'front', 'back', 'left', 'right'];
/**
 * What is left out, checked: the roof, with nothing on it or up to it; walls,
 * at most three, with no window, door, sign, number, lettering or way up on
 * them on any storey, and on the front no garage door.
 */
function checkLeaveOut(b: Building) {
  const list = b.leaveOut ?? [];
  if (!Array.isArray(list) || list.some((k) => !LEAVE_OUT.includes(k)) || new Set(list).size !== list.length) throw Error('Leave out the roof or a wall, each once.');
  const walls = list.filter((k) => k !== 'roof');
  if (walls.length > 3 && !b.steel?.inside) throw Error('Keep at least one wall, or put steel frames inside.');
  if (list.includes('roof')) {
    if (b.chimney || b.dormers.length || b.rooflights?.length || b.gutters || b.roofRailing || b.sign === 'billboard' || (b.access !== 'none' && b.accessTo === 'roof'))
      throw Error('With the roof left out there is nothing for a chimney, dormers, rooflights, gutters, a roof railing, a billboard or a way up onto the roof.');
  }
  for (const w of walls) {
    const name = WALL_NAMES[w as Wall].toLowerCase() + ' wall';
    const storeys = [b, ...b.upper];
    if (storeys.some((st) => st.openings.some((o) => o.wall === w))) throw Error('The ' + name + ' is left out: take its windows and doors off first.');
    if (storeys.some((st) => (st.lettering ?? []).some((l) => l.wall === w))) throw Error('The ' + name + ' is left out: take the lettering off it first.');
    if (b.access !== 'none' && b.accessWall === w) throw Error('The ' + name + ' is left out: the way up climbs another wall.');
    if (w === 'front' && (b.door !== 'none' || b.sign === 'fascia' || b.numbers)) throw Error('The front wall is left out: it has no garage door, sign or bay numbers.');
  }
  return [...list];
}
/** Whether a part of the kit is kept, or left out with the roof or its wall. */
export function keptPart(b: Pick<Building, 'leaveOut'>, id: string) {
  const out = b.leaveOut ?? [];
  if (!out.length) return true;
  if (out.includes('roof') && /^(roof|light-)/.test(id)) return false;
  const corners: Record<string, string[]> = { front: ['fl', 'fr'], back: ['bl', 'br'], left: ['fl', 'bl'], right: ['fr', 'br'] };
  for (const w of out) {
    if (w === 'roof') continue;
    if (new RegExp('^' + w + '\\d?(-\\d+)?$').test(id)) return false;
    if (new RegExp('^brace\\d?-(' + corners[w].join('|') + ')$').test(id)) return false;
  }
  return true;
}

/**
 * The props of a building: each inside a storey, clear of its walls and
 * under its ceiling, or outside on the table, clear of the base; none on
 * another. Whatever else they meet inside is checked when the building is made.
 */
function checkProps(b: Building): Prop[] {
  const props: Prop[] = checkPropList(b.props);
  const all = storeyStack(b);
  const inner = KIT.wall + b.play + PROP_GAP;
  const outside = props.some((p) => p.storey < 0) ? tableParts(b) : [];
  const placed: { storey: number; box: number[]; name: string }[] = [];
  props.forEach((p, i) => {
    // Each prop is of a known type: checkPropList checked it.
    const name = 'Prop ' + (i + 1) + ', the ' + propOf(p.type)!.name.toLowerCase();
    const [fw, fd] = propFootprint(p.type, p.rotation);
    const box = [p.x, p.y, p.x + fw, p.y + fd];
    if (p.storey >= all.length) throw Error(name + ' stands on a storey the building has not got.');
    if (p.storey >= 0) {
      const s = all[p.storey];
      // On the plan of the ground floor: a storey above sits at its own place on it.
      const [x0, y0] = [s.ox ?? 0, s.oy ?? 0];
      if (box[0] < x0 + inner || box[1] < y0 + inner || box[2] > x0 + s.width - inner || box[3] > y0 + s.depth - inner)
        throw Error(name + ' stands inside ' + (p.storey ? 'storey ' + (p.storey + 1) : 'the ground floor') + ', ' + PROP_GAP + ' mm clear of its walls.');
      if (propOf(p.type)!.size[2] > s.height - KIT.lipDepth - 1) throw Error(name + ' is too tall for ' + (p.storey ? 'storey ' + (p.storey + 1) : 'the ground floor') + ': ' + propOf(p.type)!.size[2] + ' mm under a ceiling ' + s.height + ' mm high.');
    } else {
      const m = KIT.ledge + PROP_GAP;
      if (box[0] < b.width + m && box[2] > -m && box[1] < b.depth + m && box[3] > -m) throw Error(name + ' stands on the table outside: keep it ' + PROP_GAP + ' mm clear of the base.');
      if (box[0] < -150 || box[1] < -150 || box[2] > b.width + 150 || box[3] > b.depth + 150) throw Error(name + ' stands at most 150 mm from the building.');
      for (const t of outside)
        if (box[0] < t.box[2] + PROP_GAP && t.box[0] < box[2] + PROP_GAP && box[1] < t.box[3] + PROP_GAP && t.box[1] < box[3] + PROP_GAP)
          throw Error(name + ' stands on the table where ' + t.name + ' is: keep it ' + PROP_GAP + ' mm clear.');
    }
    for (const q of placed)
      if (q.storey === p.storey && box[0] < q.box[2] + PROP_GAP && q.box[0] < box[2] + PROP_GAP && box[1] < q.box[3] + PROP_GAP && q.box[1] < box[3] + PROP_GAP)
        throw Error(name + ' stands on ' + q.name + ': keep them ' + PROP_GAP + ' mm apart.');
    placed.push({ storey: p.storey, box, name: q0(i, p) });
  });
  return props;
}
const q0 = (i: number, p: Prop) => 'prop ' + (i + 1) + ', the ' + propOf(p.type)!.name.toLowerCase();
/**
 * What stands on the table round the base, on the plan of the ground floor
 * as buildGarage makes it: the steps in front of doors, the feet of the
 * stand, and the way up the outside. Each { name, box: [x0, y0, x1, y1] }.
 */
function tableParts(b: Building) {
  const W = b.width,
    D = b.depth,
    m = KIT.ledge;
  const out: Named[] = [];
  // A point u along a wall, n out from its face, on a storey of W × D at (ox, oy).
  const at = (wall: Wall, u: number, n: number, w = W, d = D, ox = 0, oy = 0) =>
    ({ front: [ox + u, oy - n], back: [ox + w - u, oy + d + n], left: [ox - n, oy + d - u], right: [ox + w + n, oy + u] })[wall];
  const span = (wall: Wall, u0: number, u1: number, n0: number, n1: number, ...s: [w?: number, d?: number, ox?: number, oy?: number]): Rect => {
    const [a, c] = [at(wall, u0, n0, ...s), at(wall, u1, n1, ...s)];
    return [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])];
  };
  for (const o of b.openings) {
    if (!o.step) continue;
    const [reach, wider] = stepOf(o);
    out.push({ name: 'the step of the ' + openingName(o, b.openings).toLowerCase(), box: span(o.wall, o.at - o.width / 2 - wider, o.at + o.width / 2 + wider, m, m + reach) });
  }
  for (const e of passagesOf(b)) out.push({ name: 'the way ' + (isOpen(e) ? 'of the track ' : '') + 'through the passage', box: passageStrip(e, b, isOpen(e) ? 160 : 30 * detailScale(), 0) });
  const pad = STAND.foot[1];
  // Legs: their feet are there.
  if (b.standType === 'legs') standFeet(b)!.forEach((box, i) => out.push({ name: 'the foot of the ' + LEG_NAMES[i] + ' leg', box }));
  if (b.standType === 'frames') {
    const [x0, y0, x1, y1] = standInside(b);
    const s = standSpreads(b) + pad;
    out.push({ name: 'the foot frame of the stand', box: [x0 - s, y0 - s, x1 + s, y1 + s] });
  }
  if (b.standType === 'tower' || b.standType === 'column') {
    const r = standFootSize(b) / 2 + pad;
    out.push({ name: 'the foot of the ' + b.standType, box: [W / 2 - r, D / 2 - r, W / 2 + r, D / 2 + r] });
  }
  if (b.access !== 'none') {
    const { against: s, rise, out: extra } = accessPlace(b, [b, ...b.upper]);
    const relief = s.relief ? reliefOut(b, s.relief) : 0;
    const off = Math.max(KIT.ledge, extra, relief) + 0.2;
    const where: [number, number, number, number] = [s.width, s.depth, s.ox, s.oy];
    if (b.access === 'ladder') {
      // From the wall out to its foot, and the thickness of its rails beyond.
      const Q = ACCESS.ladder,
        a = (Q.angle * Math.PI) / 180;
      out.push({ name: 'the ladder', box: span(b.accessWall, b.accessAt - Q.width / 2, b.accessAt + Q.width / 2, off, off + rise / Math.tan(a) + Q.thick / Math.sin(a), ...where) });
    } else if (isWay(b.access)) {
      const e = wayExtent(b.access, rise);
      out.push({ name: wayParts(b.access, rise)[0].name.toLowerCase().replace(/^zigzag stair.*/, 'zigzag stair').replace(/^/, 'the '), box: span(b.accessWall, b.accessAt + e.from, b.accessAt + e.to, off, off + e.deep, ...where) });
    } else out.push({ name: 'the staircase', box: span(b.accessWall, b.accessAt, b.accessAt + stairsOf(rise).run, off, off + ACCESS.stairs.width, ...where) });
  }
  return out;
}

/**
 * The chimney, the rooflights, the gutters and the downpipes: each over the
 * top storey, a rooflight inside the walls on one panel of the roof, clear of
 * its ridge, its hips and each other; gutters along the eaves of a sloped
 * roof, the downpipes down walls that stand one above the other.
 */
function checkFittings(b: Building) {
  const F = FITTINGS;
  // There is always the ground floor.
  const top = storeyStack(b).at(-1)!;
  const W = top.width,
    D = top.depth;
  const plain = b.container === 'none' && !b.arch;
  const num = (v: unknown) => Number.isFinite(v);
  const boxes: Named[] = [];
  if (b.chimney !== null) {
    // any: the chimney as saved, checked here.
    const c: any = b.chimney;
    if (!c || typeof c !== 'object' || Object.keys(c).some((k) => !['x', 'y', 'width', 'depth', 'height', 'brick', 'pots'].includes(k)) || !['x', 'y', 'width', 'depth', 'height'].every((k) => num(c[k])))
      throw Error('A chimney has a place, a width, a depth and a height.');
    if (c.brick !== undefined && typeof c.brick !== 'boolean') throw Error('Choose whether the chimney is built of bricks.');
    if (c.pots !== undefined && (!Number.isInteger(c.pots) || c.pots < 0 || c.pots > DETAIL.potsMost)) throw Error('A chimney has 0 to ' + DETAIL.potsMost + ' pots.');
    if (!plain) throw Error('A chimney stands on a roof of its own: not on an arched roof or a container.');
    for (const k of ['width', 'depth']) if (c[k] < F.size[0] || c[k] > F.size[1]) throw Error('The chimney is ' + F.size[0] + ' to ' + F.size[1] + ' mm ' + (k === 'width' ? 'wide' : 'deep') + '.');
    if (c.height < F.high[0] || c.height > F.high[1]) throw Error('The chimney stands ' + F.high[0] + ' to ' + F.high[1] + ' mm over the roof.');
    const edge = KIT.wall + (b.roofRailing && b.roof === 'flat' ? KIT.railInset + KIT.railThick + 2 : 0);
    if (c.x - c.width / 2 < edge || c.x + c.width / 2 > W - edge || c.y - c.depth / 2 < edge || c.y + c.depth / 2 > D - edge)
      throw Error('The chimney stands over the top storey, ' + fmtMm(edge) + ' mm in from its outside' + (edge > KIT.wall ? ', inside the roof railing' : '') + '.');
    boxes.push({ name: 'the chimney', box: [c.x - c.width / 2, c.y - c.depth / 2, c.x + c.width / 2, c.y + c.depth / 2] });
  }
  if (!Array.isArray(b.rooflights) || b.rooflights.length > F.lightsMost) throw Error('A roof has at most ' + F.lightsMost + ' rooflights.');
  if (b.rooflights.length) {
    if (!plain || b.roof === 'vault') throw Error('Rooflights go in a flat, sloped, two-sided, hip or sawtooth roof, not an arched roof or a container.');
    const shape = roofShape(b);
    const inner = KIT.wall + b.play + KIT.lip + 4 * Math.min(1, detailScale());
    // any: a rooflight as saved, checked here.
    b.rooflights = b.rooflights.map((l: any, i) => {
      const name = 'Rooflight ' + (i + 1);
      if (!l || typeof l !== 'object' || Object.keys(l).some((k) => !['x', 'y', 'width', 'depth', 'bars'].includes(k)) || !['x', 'y', 'width', 'depth'].every((k) => num(l[k])))
        throw Error(name + ' has a place, a width and a depth.');
      if (l.bars != null && (!Number.isInteger(l.bars) || l.bars < 0 || l.bars > F.lightBars)) throw Error(name + ' has 0 to ' + F.lightBars + ' bars.');
      if (l.bars && l.width / (l.bars + 1) < 2 * F.lightBar) throw Error(name + ' is too narrow for ' + l.bars + ' bars.');
      for (const k of ['width', 'depth']) if (l[k] < F.light[0] || l[k] > F.light[1]) throw Error(name + ' is ' + F.light[0] + ' to ' + F.light[1] + ' mm ' + (k === 'width' ? 'wide' : 'deep') + '.');
      const box: Rect = [l.x - l.width / 2, l.y - l.depth / 2, l.x + l.width / 2, l.y + l.depth / 2];
      if (box[0] < inner || box[1] < inner || box[2] > W - inner || box[3] > D - inner) throw Error(name + ' keeps ' + fmtMm(inner) + ' mm inside the outside of the walls, clear of the frame under the roof.');
      // On one panel, clear of where it meets the next.
      const p = roofPanelAt(shape, l.x, l.y);
      if (p) {
        const corners = [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]];
        const keeps = [...(p.keeps ?? [])];
        // Under a sawtooth, also clear of the north light at the top of the tooth.
        for (const [n, off] of keeps) {
          const room = F.clear + (shape.saw && n[0] * shape.saw.dir[0] + n[1] * shape.saw.dir[1] < 0 ? KIT.wall : 0);
          if (corners.some(([x, y]) => n[0] * x + n[1] * y - off < room)) throw Error(name + ' reaches over the ' + (shape.saw ? 'top of its tooth' : b.roof === 'hip' ? 'hip or the ridge' : 'ridge') + ': keep it ' + room + ' mm clear, on one side of the roof.');
        }
        // A gambrel or a mansard: on one panel, clear of its break, its hips and its ridge.
        if (shape.mitred && !onePanel(shape, p, box, F.clear)) throw Error(name + ' reaches over the break, a hip or the ridge: keep it ' + F.clear + ' mm clear, on one panel of the roof.');
      }
      for (const q of boxes)
        if (box[0] < q.box[2] + F.apart && q.box[0] < box[2] + F.apart && box[1] < q.box[3] + F.apart && q.box[1] < box[3] + F.apart) throw Error(name + ' runs into ' + q.name + ': keep them ' + F.apart + ' mm apart.');
      boxes.push({ name: name.toLowerCase(), box });
      return { x: l.x, y: l.y, width: l.width, depth: l.depth, ...(l.bars && { bars: l.bars }) };
    });
  }
  if (!Array.isArray(b.dormers) || b.dormers.length > F.dormersMost) throw Error('A roof has at most ' + F.dormersMost + ' dormers.');
  if (b.dormers.length) {
    if (!plain || !['slope', 'gable', 'hip', 'gambrel', 'mansard'].includes(b.roof)) throw Error('Dormers stand on a sloped, two-sided, hip, gambrel or mansard roof.');
    const shape = roofShape(b);
    const inner = KIT.wall + b.play + KIT.lip + 4 * Math.min(1, detailScale());
    // any: a dormer as saved, checked here.
    b.dormers = b.dormers.map((d: any, i) => {
      const name = 'Dormer ' + (i + 1);
      if (!d || typeof d !== 'object' || Object.keys(d).some((k) => !['x', 'y', 'width', 'height', 'sash'].includes(k)) || !['x', 'y', 'width', 'height'].every((k) => num(d[k])))
        throw Error(name + ' has a place, a width and a height.');
      if (d.width < F.dormerWide[0] || d.width > F.dormerWide[1]) throw Error(name + ' is ' + F.dormerWide[0] + ' to ' + F.dormerWide[1] + ' mm wide.');
      if (d.height < F.dormerHigh[0] || d.height > F.dormerHigh[1]) throw Error('The front of ' + name.toLowerCase() + ' is ' + F.dormerHigh[0] + ' to ' + F.dormerHigh[1] + ' mm high over the roof.');
      const g = dormerShape(shape, d);
      if (!g) throw Error(name + ' stands on a sloped panel of the roof.');
      if (d.sash !== undefined && d.sash !== 'none') {
        const w = dormerWindow(d);
        if (!w) throw Error(name + ' is too small for a window: make it larger, or leave its window open.');
        checkOpeningShape(w, name);
      }
      // The opening under it, inside the walls and clear of the frame under the roof.
      const hole = g.plan(g.ac - g.hw + KIT.wall, g.df + KIT.wall, g.ac + g.hw - KIT.wall, Math.max(g.df + KIT.wall, g.valley - 1));
      if (hole[0] < inner || hole[1] < inner || hole[2] > W - inner || hole[3] > D - inner) throw Error(name + ' opens into the roof ' + fmtMm(inner) + ' mm inside the outside of the walls, clear of the frame under the roof: move it up the roof or in from the end.');
      if (!onePanel(shape, g.p, g.foot, F.clear)) throw Error(name + ' reaches over a ridge, a hip or a break of the roof: make it lower or narrower, or move it down the roof.');
      // A single slope has no ridge: it ends at the high wall.
      if (g.foot[0] < 0 || g.foot[1] < 0 || g.foot[2] > W || g.foot[3] > D) throw Error(name + ' reaches back past the top of the roof: make it lower, or move it down the roof.');
      for (const q of boxes)
        if (g.foot[0] < q.box[2] + F.apart && q.box[0] < g.foot[2] + F.apart && g.foot[1] < q.box[3] + F.apart && q.box[1] < g.foot[3] + F.apart) throw Error(name + ' runs into ' + q.name + ': keep them ' + F.apart + ' mm apart.');
      boxes.push({ name: name.toLowerCase(), box: g.foot });
      return { x: d.x, y: d.y, width: d.width, height: d.height, ...(d.sash && d.sash !== 'none' && { sash: d.sash }) };
    });
  }
  if (typeof b.gutters !== 'boolean') throw Error('Choose whether the roof has gutters.');
  if (!['none', 'left', 'right'].includes(b.downpipes)) throw Error('Choose where the downpipes go: none, at the left or at the right end.');
  if (b.gutters && !['slope', 'gable', 'hip'].includes(b.roof)) throw Error('Gutters run along the eaves of a sloped, two-sided or hip roof.');
  // Round a hip roof they meet at the corners: the eaves all at one height.
  if (b.gutters && b.roof === 'hip' && new Set([b.overhangFront, b.overhangBack, b.overhangLeft, b.overhangRight]).size > 1)
    throw Error('Gutters round a hip roof meet at its corners: give it the same overhang on every side.');
  if (b.downpipes !== 'none') {
    if (!b.gutters) throw Error('A downpipe comes down from a gutter: choose gutters too.');
    // In line: each storey's place on the plan (ox, oy), as storeyStack adds them up. (A storey as big as the
    // one below cannot move today; this keeps the check right if it ever can.)
    const all = storeyStack(b);
    if (all.some((s) => s.width !== W || s.depth !== D || s.ox || s.oy || s.lean) || b.upper.some((u) => u.balcony))
      throw Error('A downpipe runs down walls that stand one above the other: every storey as big as the one below, in line with it, without a balcony.');
    if (b.standType !== 'none') throw Error('A downpipe comes down to the base: not on a building on a stand.');
  }
}

/** Whether a box on the plan, and a margin round it, lies all on one panel p of the roof. */
function onePanel(shape: RoofShape, p: RoofPanel, [x0, y0, x1, y1]: readonly number[], margin: number) {
  const N = 8;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      if (i && j && i < N && j < N) continue;
      const x = x0 - margin + ((x1 - x0 + 2 * margin) * i) / N,
        y = y0 - margin + ((y1 - y0 + 2 * margin) * j) / N;
      if (roofPanelAt(shape, x, y) !== p) return false;
    }
  return true;
}


/** The eaves a gutter runs along: the wall under the low edge of a panel of a sloped, two-sided or hip roof. */
const eaveOf = (p: RoofPanel) => ({ '1,0': 'left', '-1,0': 'right', '0,1': 'front', '0,-1': 'back' } as Record<string, Wall>)[p.dir.join(',')];

/** The panel of a sloped roof over a point of the top storey: the lowest there, or under a sawtooth the tooth. */
function roofPanelAt(shape: RoofShape, x: number, y: number) {
  if (shape.saw) {
    const { dir, s0, n, w } = shape.saw;
    return shape.panels[Math.min(n - 1, Math.max(0, Math.floor((dir[0] * x + dir[1] * y - s0) / w)))];
  }
  let best: { p: RoofPanel; z: number } | null = null;
  for (const p of shape.panels) {
    const z = p.t * (p.dir[0] * x + p.dir[1] * y - p.s0);
    if (!best || z < best.z) best = { p, z };
  }
  return best?.p ?? null;
}

/** What steel stairs, a loading dock or pipes against an outside wall need to know of the building. */
export const stairPlace = (b: Building, levels = storeyStack(b)): WallPlace => ({
  levels,
  holes: (wall, i) => { const s = levels[i], { along, up } = wallOpenings(s, garageDoors(b)); return along[wall].map(([x0, x1], j): OnWall => [x0, s.floor - KIT.groove + up[wall][j][0], x1, s.floor - KIT.groove + up[wall][j][1]]); },
  // Only as far out as the roof reaches; a gutter hangs a little under its edge.
  under: (wall, x, out) => {
    const s = levels.at(-1)!, shape = roofShape(b), over = { front: b.overhangFront, back: b.overhangBack, left: b.overhangLeft, right: b.overhangRight }[wall], at = (w: number) => s.eave + roofAt(shape, ...overWall(s, wall, x, w));
    return Math.min(at(0), at(Math.min(out, over))) - (hangsGutter(b, shape, wall) ? FITTINGS.gutterHigh + 0.5 : 0);
  },
  edge: (wall, x) => { const s = levels.at(-1)!; return s.eave + Math.max(0, roofAt(roofShape(b), ...overWall(s, wall, x, 0))) + KIT.roof; },
  gutter: (wall) => hangsGutter(b, roofShape(b), wall),
  over: (wall) => ({ front: b.overhangFront, back: b.overhangBack, left: b.overhangLeft, right: b.overhangRight })[wall],
  columns: (wall) => {
    if (!b.steel?.outside.includes(wall)) return { deep: 0, at: [], half: 0 };
    const at = columnPlaces(b.steel, steelRoom(b, levels, garageDoors(b)).storeys[0], wall), long = wallLength(levels[0], wall);
    return { deep: b.steel.beam, at: wall === 'back' || wall === 'left' ? at.map((u) => long - u) : at, half: b.steel.flange / 2 };
  },
  // The roof's shape once for all the places asked about.
  roofAt: ((shape?: RoofShape) => (x: number, y: number) => Math.max(0, roofAt((shape ??= roofShape(b)), x, y)))(),
  planes: roofShape(b).panels,
  panelAt: ((shape?: RoofShape) => (x: number, y: number) => ((shape ??= roofShape(b)).panels.length ? roofPanelAt(shape, x, y) : null))(),
  light: { frame: FITTINGS.lightFrame, up: FITTINGS.lightUp },
  flat: b.roof === 'flat' && !b.arch,
  plain: !b.arch && !['sawtooth', 'vault'].includes(b.roof) && !b.leaveOut.includes('roof'),
  rail: b.roofRailing && b.roof === 'flat',
  relief: Math.max(0, ...levels.map((s) => (s.relief ? reliefOut(b, s.relief) : 0))),
  balcony: b.upper.some((u) => u.balcony),
  lettered: (wall) => levels.flatMap((s) => s.lettering.filter((l) => l.wall === wall).map((l): OnWall => { const w = textWidth(l.text, l.height) / 2, z = s.floor + l.up; return [l.at - w, z - l.height / 2, l.at + w, z + l.height / 2]; })),
  juts: (wall) => jutsOf(b, levels, wall),
  firstCar: (e) => firstCar(b.extras, e),
  mounts: (wall, list = b.extras) => [...railMounts(b, levels, wall), ...extraMounts(list as Extra[], stairPlace(b, levels), wall)],
  open: b.leaveOut.includes('roof') || b.unfinished?.roof === 'none',
  roof: KIT.roof,
  inside: { wall: KIT.wall, play: b.play, corner: KIT.wall + b.play + (b.braces ? KIT.braceLeg : 0) + 0.3, hangs: KIT.lipDepth, between: KIT.frame },
  base: { ledge: KIT.ledge, hollow: baseFaceUp(b) || b.baseHeight - KIT.deck <= 0.1 ? 0 : b.baseHeight - KIT.deck, rim: KIT.shell, plate: KIT.wall, deck: KIT.deck, sides: ledgesOf(b, KIT.ledge), back: ledgeAt(b, 'back', KIT.ledge), solid: baseFaceUp(b) },
  grips: () => { const e = liftOf(b); return e ? gripsOf(e, b, stairPlace(b, levels).base, besideBase(b)) : []; },
  down: () => besideBase(b),
  wayUp: () => (b.accessTo === 'base' ? [] : tableParts({ ...b, openings: [], extras: [] }).filter((q) => !q.name.startsWith('the foot'))),
  out: (wall, roof) => Math.max(KIT.ledge, ...levels.map((s) => (s.relief ? reliefOut(b, s.relief) : 0)), roof ? { front: b.overhangFront, back: b.overhangBack, left: b.overhangLeft, right: b.overhangRight }[wall] : 0),
});

/** The railings of the building itself before a wall, for a sign on them. */
function railMounts(b: Building, levels: readonly Storey[], wall: Wall): Mount[] {
  const g = levels[0], side = { front: '0,-1', back: '0,1', left: '-1,0', right: '1,0' }[wall];
  const at = ([x, y]: Vec2): Vec2 => (wall === 'front' ? [x - g.ox, y - g.oy] : wall === 'back' ? [g.ox + g.width - x, g.oy + g.depth - y] : wall === 'left' ? [g.oy + g.depth - y, x - g.ox] : [y - g.oy, g.ox + g.width - x]);
  return railingRuns(b, levels).filter((r) => r.out.join() === side).map((r): Mount => {
    const p: Vec2 = [r.storey.ox + r.from[0], r.storey.oy + r.from[1]], [u, y] = at(p), [v] = at([p[0] + r.d[0] * r.length, p[1] + r.d[1] * r.length]);
    return { rail: true, name: 'the ' + r.name.toLowerCase().split(',')[0], x0: Math.min(u, v), x1: Math.max(u, v), y: y + KIT.railInset, z0: r.z, z1: r.z + KIT.railHeight };
  });
}
/** What stands on the table beside the base, where fingers could not get at it. */
function besideBase(b: Building): Named[] {
  return [...floorHoles(b).map((h) => ({ name: 'a cable exit in the floor', box: [h.x - h.r, h.y - h.r, h.x + h.r, h.y + h.r] as Rect })), ...tableParts(b).filter((q) => !q.name.startsWith('the way')), ...b.extras.flatMap((e, i) => extraFeet({ ...b, extras: [e] }, stairPlace(b)).map((box) => ({ name: extraName(b.extras, i).toLowerCase(), box }))), ...heapFeet(b).map((box) => ({ name: 'a heap of rubble', box })), ...b.props.flatMap((p, i) => { const [w, d] = propFootprint(p.type, p.rotation); return p.storey < 0 ? [{ name: q0(i, p), box: [p.x, p.y, p.x + w, p.y + d] as Rect }] : []; })];
}
/** What stands out from a wall, for scaffolding in front of it: storeys that reach over it, balconies, what is on its windows and doors, signs, steel, pipes and plants. */
function jutsOf(b: Building, levels: readonly Storey[], wall: Wall): { name: string; box: OnWall; out: number }[] {
  const out: { name: string; box: OnWall; out: number }[] = [], ground = levels[0], k = detailScale();
  const plane = (l: Storey) => ({ front: l.oy, back: -(l.oy + l.depth), left: l.ox, right: -(l.ox + l.width) })[wall];
  levels.forEach((s, i) => {
    const a = wallStart(s, wall) - wallStart(ground, wall), L = wallLength(s, wall), over = plane(ground) - plane(s), rim = i ? b.upper[i - 1].balcony : 0;
    const put = (name: string, [u0, z0, u1, z1]: OnWall, far: number) => { if (over + far > 0.05) out.push({ name, box: [u0 + a, s.floor + z0, u1 + a, s.floor + z1], out: over + far }); };
    if (i || s.lean) put('storey ' + s.n + (s.lean ? ', which leans out' : ''), [0, 0, L, s.height], leanGrow(s).k);
    if (rim && (wall === 'front' || b.upper[i - 1].balconyAll)) put('the balcony of storey ' + s.n, [-rim, -KIT.slab, L + rim, KIT.railHeight + 2], rim);
    for (const o of s.openings) {
      if (o.wall !== wall) continue;
      const frame = o.frame ? KIT.trimDepth : 0, name = openingName(o, s.openings).toLowerCase(), side = sideOf(o) + KIT.trim + 2 * k;
      const far = ([
        [o.boxed, 'the window box under ', BOX.out * 1.5 + 0.5], [o.awning, 'the awning over ', frame + (o.awning ?? 0) + HATCH.flap], [o.flap, 'the flap over ', frame + (o.height + 2 * KIT.trim) * Math.cos(((o.flapAngle ?? 0) * Math.PI) / 180) + HATCH.flap],
        [o.counter, 'the counter under ', HATCH.counter[0]], [o.shutters, 'the shutters of ', TRIM.shutter + 1], [o.lintel, 'the lintel over ', HEAD.out + 0.5], [o.ledge || o.jambs, 'the sill of ', TRIM.out + 0.5], [o.frame, 'the frame of ', frame],
      ] as const).filter(([on]) => on).sort((p, q) => q[2] - p[2])[0];
      if (far) put(far[1] + 'the ' + name, [o.at - o.width / 2 - side, o.sill - underOf(o) - 8 * k, o.at + o.width / 2 + side, o.sill + o.height + overOf(o) + propOver(o) + 4 * k], far[2]);
    }
    if (s.garage && wall === 'front' && b.sign === 'fascia') put('the sign', [(L - b.signWidth) / 2, signUnder(b), (L + b.signWidth) / 2, s.height + 2], HATCH.sign);
    if (s.garage && wall === 'front' && b.numbers) put('the bay numbers', [0, 0, L, s.height], 2.5 * k);
    if (s.lettering.some((l) => l.wall === wall && !l.cut)) put('the lettering', [0, 0, L, s.height], LETTERING.depth);
  });
  const long = wallLength(ground, wall), all: OnWall = [0, 0, long, 1e4];
  if (b.steel?.outside.includes(wall)) out.push({ name: 'the steel columns', box: all, out: b.steel.beam });
  if (b.downpipes !== 'none' && hangsGutter(b, roofShape(b), wall)) { const u = b.downpipes === 'left' ? 0 : long - 8 * k; out.push({ name: 'the downpipe', box: [u, 0, u + 8 * k, 1e4], out: FITTINGS.pipe + 1.5 * k }); }
  if (b.climbers?.some((c) => c.wall === wall)) out.push({ name: 'the climbing plant', box: all, out: climberOut() });
  return out;
}
/** Scaffolding keeps clear of what else stands on the table: steps, a stand, the way up, and props. */
function checkScaffolds(b: Building) {
  const feet = scaffoldsOf(b, stairPlace(b));
  if (!feet.length) return;
  const others: Named[] = [...tableParts(b), ...b.props.flatMap((p, i) => { const [w, d] = propFootprint(p.type, p.rotation); return p.storey < 0 ? [{ name: q0(i, p), box: [p.x, p.y, p.x + w, p.y + d] as Rect }] : []; })];
  for (const { name, box } of feet) for (const q of others) if (box[0] < q.box[2] && q.box[0] < box[2] && box[1] < q.box[3] && q.box[1] < box[3]) throw Error(name + ' stands on ' + q.name + ': move one of them.');
}
/** A point over a wall of the top storey, on its own plan: x along the wall as you look at it, `out` from it. */
const overWall = (s: Pick<Storey, 'width' | 'depth'>, wall: Wall, x: number, out: number): Vec2 => ({ front: [x, -out], back: [s.width - x, s.depth + out], left: [-out, s.depth - x], right: [s.width + out, x] } as Record<Wall, Vec2>)[wall];
const hangsGutter = (b: Building, shape: RoofShape, wall: Wall) => b.gutters && shape.panels.some((p) => eaveOf(p) === wall);

/** The openings of the glass roofs, as rooflights without bars: their bars lie over them. */
const glassOf = (b: Building): Rooflight[] => b.extras.filter((e) => e.type === 'glassroof').flatMap((e) => glassLights(e as never, stairPlace(b)));
/** Air slots in the roof keep inside the walls, clear of the frame under it, on one panel. */
function checkRoofVents(b: Building, shape: RoofShape, top: Storey) {
  for (const v of roofVents(b)) {
    if (b.leaveOut.includes('roof')) throw Error('Air slots in the roof need the roof: put it back, or choose A wall.');
    if (b.arch || b.roof === 'vault' || b.container !== 'none') throw Error('Air slots go in a flat, sloped, two-sided, hip or sawtooth roof, not in an arched one: choose another roof, or A wall.');
    const inner = KIT.wall + b.play + KIT.tabIn + KIT.tabThick + 0.4 + (v.rim ? v.rim.wide : 0) + 0.8, w = v.width / 2, d = v.depth / 2, p = roofPanelAt(shape, v.x, v.y);
    if (v.width > top.width - 2 * inner + ROUNDED || v.depth > top.depth - 2 * inner + ROUNDED) throw Error('The air slots are too large for this roof: at most ' + fmtMm(Math.max(0, Math.floor(top.width - 2 * inner))) + ' mm from side to side and ' + fmtMm(Math.max(0, Math.floor(top.depth - 2 * inner))) + ' mm from front to back.');
    if (v.x - w < inner - ROUNDED || v.y - d < inner - ROUNDED || v.x + w > top.width - inner + ROUNDED || v.y + d > top.depth - inner + ROUNDED)
      throw Error('The air slots in the roof reach over the walls: put their middle ' + fmtMm(Math.ceil((inner + w) * 10) / 10) + ' to ' + fmtMm(Math.floor((top.width - inner - w) * 10) / 10) + ' mm from the left and ' + fmtMm(Math.ceil((inner + d) * 10) / 10) + ' to ' + fmtMm(Math.floor((top.depth - inner - d) * 10) / 10) + ' mm from the front.');
    if (p && !onePanel(shape, p, [v.x - w, v.y - d, v.x + w, v.y + d], FITTINGS.clear + (v.rim ? v.rim.wide : 0) + (shape.saw ? KIT.wall : 0))) throw Error('The air slots reach over a ridge, a hip or an edge of the slope: make them smaller, or move them to the middle of one slope.');
  }
}
/** What stands on a storey's floor, or in it, on the plan of the ground floor; `but`: not what this add-on is. */
function onFloor(b: Building, k: number, but?: object): Thing[] {
  const all = storeyStack(b), s = all[k], h = INSIDE.thick / 2, out: Thing[] = [], shift = (q: readonly number[]) => [q[0] + s.ox, q[1] + s.oy, q[2] + s.ox, q[3] + s.oy];
  if (!k) for (const at of dividers(b)) out.push({ name: 'the wall between two rooms', box: b.rooms!.along === 'width' ? [at - KIT.wall / 2 - b.play, 0, at + KIT.wall / 2 + b.play, b.depth] : [0, at - KIT.wall / 2 - b.play, b.width, at + KIT.wall / 2 + b.play] });
  b.partitions.forEach((q, i) => { if (q.storey === k) out.push({ name: 'partition ' + (i + 1), box: [Math.min(q.x0, q.x1) - h, Math.min(q.y0, q.y1) - h, Math.max(q.x0, q.x1) + h, Math.max(q.y0, q.y1) + h] }); });
  b.stairs.forEach((q, i) => { const g = INSIDE.stair.well, [x0, y0, x1, y1] = flightOf(b, q).box; if (q.storey === k) out.push({ name: 'stairs ' + (i + 1), box: [x0, y0, x1, y1] }); if (q.storey === k - 1) out.push({ name: 'the stairwell of stairs ' + (i + 1), box: [x0 - g, y0 - g, x1 + g, y1 + g] }); });
  b.props.forEach((p, i) => { if (p.storey !== k) return; const [w, d] = propFootprint(p.type, p.rotation); out.push({ name: 'prop ' + (i + 1), box: [p.x, p.y, p.x + w, p.y + d] }); });
  if (!k && b.lane) { const half = b.lane.width / 2 + KIT.lanePlay; out.push({ name: 'the track through the garage', box: [b.width / 2 - half, 0, b.width / 2 + half, b.depth - KIT.wall - b.play] }); }
  if (!k) for (const e of passagesOf(b)) out.push({ name: 'the passage', box: passageStrip(e, b) });
  for (const q of braceCorners(b, s, garageDoors(b))) out.push({ name: 'a corner brace (turn Corner braces off to have the corners free)', box: shift([q.x[0], q.y[0], q.x[1], q.y[1]]) });
  if (!k && (b.door === 'roller' || b.door === 'panel')) for (const d of garageDoors(b)) out.push({ name: 'the garage door', box: [d.x - KIT.margin, 0, d.x + d.width + KIT.margin, KIT.wall + KIT.insert] });
  b.extras.forEach((e, i) => {
    const name = extraName(b.extras, i).toLowerCase();
    if (e === but) return;
    if (e.type === 'recess' && !k) {
      const o = b.openings.find((q) => q.wall === e.wall && q.type === 'door' && Math.abs(q.at - e.at) <= q.width / 2);
      if (o) { const w = o.width / 2 + 2.4, deep = KIT.wall + e.depth + 2.4; out.push({ name, box: ({ front: [o.at - w, 0, o.at + w, deep], back: [b.width - o.at - w, b.depth - deep, b.width - o.at + w, b.depth], left: [0, b.depth - o.at - w, deep, b.depth - o.at + w], right: [b.width - deep, o.at - w, b.width, o.at + w] } as Record<string, number[]>)[e.wall] }); }
    }
    if (e.type === 'device' && Number(e.storey) - 1 === k) out.push({ name, box: deviceRoom(e as unknown as DeviceSettings).box });
    if (e.type === 'cars' && Number(e.storey) - 1 === k) out.push({ name, box: carRoom(e as unknown as CarSettings).box });
    if (e.type === 'cable' && e.kind === 'floor' && !k) { const r = e.cableWide / 2; out.push({ name, box: [e.x - r, e.y - r, e.x + r, e.y + r] }); }
  });
  return out;
}
/** What the add-ons put inside, and the holes they make in the walls and the floor: each in its place, clear of all that is there. */
function checkInsideExtras(b: Building) {
  if (!b.extras.some((e) => ['cars', 'device', 'cable', 'vents'].includes(e.type))) return;
  const all = storeyStack(b), place = stairPlace(b, all), k = detailScale(), upper = (e: { storey: string }, name: string) => { if (!all[Number(e.storey) - 1]) throw Error(name + ': this is on storey ' + e.storey + ': the building has ' + all.length + '.'); return Number(e.storey) - 1; };
  b.extras.forEach((e, i) => {
    const name = extraName(b.extras, i);
    if (e.type === 'device' || e.type === 'cars') {
      const n = upper(e as never, name), r = storeyRoom(b, n, name), of: { box: Rect; high: number } = e.type === 'cars' ? carRoom(e as unknown as CarSettings) : deviceRoom(e as unknown as DeviceSettings), free = 0.2, high = r.s.height - KIT.lipDepth - 0.5;
      if (of.high > high + ROUNDED) throw Error(name + ': this takes ' + fmtMm(Math.ceil(of.high * 10) / 10) + ' mm under the ceiling, and there is ' + fmtMm(Math.floor(high * 10) / 10) + ': make the walls of that storey at least ' + fmtMm(Math.ceil((of.high + KIT.lipDepth + 0.5) * 10) / 10) + ' mm high' + (e.type === 'cars' && e.levels !== '1' ? ', choose fewer levels' : '') + ' or the room for ' + (e.type === 'cars' ? 'a car' : 'it') + ' lower.');
      checkPlace(name, of.box, [r.x0 + free, r.y0 + free, r.x1 - free, r.y1 - free], onFloor(b, n, e), 2 * (KIT.wall + b.play + free), e.type === 'cars' ? 'choose fewer places or less room for each car' : 'make it smaller');
      return;
    }
    if (e.type === 'cable' && e.kind === 'floor') {
      const r = e.cableWide / 2, room = storeyRoom(b, 0, name), by = 1;
      if (b.extras.some((q) => q.type === 'slope')) throw Error(name + ': this goes down through the base into the plinth of the sloping ground: choose A notch at the foot of a wall instead.');
      // Clear of the pins of a stand, that come up under it.
      const pins = standPins(b).map((box): Thing => ({ name: 'a pin of the stand', box }));
      checkPlace(name, [e.x - r - by, e.y - r - by, e.x + r + by, e.y + r + by], [room.x0, room.y0, room.x1, room.y1], [...onFloor(b, 0, e).filter((t) => !t.name.startsWith('places for cars') && !t.name.startsWith('place for a device')), ...pins], 2 * (KIT.wall + b.play), 'make it narrower');
      return;
    }
    if (e.type === 'vents' && e.in === 'roof') return;
    if (e.type === 'vents') upper(e as never, name);
    if ((e.type !== 'cable' && e.type !== 'vents') || !b.leaveOut.includes(e.wall)) return;
    throw Error(name + ': this needs the ' + e.wall + ' wall, which is left out: choose another wall.');
  });
  all.forEach((s, n) => {
    const u = n ? b.upper[n - 1] : b, made = s.openings.filter((o) => o.by);
    if (u.open || (u.wallStyle ?? 'solid') !== 'solid') { const e = b.extras.find((q) => (q.type === 'cable' && !n && q.kind !== 'floor') || (q.type === 'vents' && q.in !== 'roof' && Number(q.storey) - 1 === n) || (q.type === 'cars' && Number(q.storey) - 1 === n && q.front !== 'wall' && (q.faces === 'front' || q.faces === 'back'))); if (e) throw Error(extraName(b.extras, b.extras.indexOf(e)) + ': this needs solid walls' + s.label + (e.type === 'cars' ? '. Choose As it is for the front wall, or make them solid.' : '. Make them solid, or take it off.')); }
    made.forEach((o) => {
      const e = b.extras.find((q) => q === o.by)!, name = (e.type === 'cars' ? 'The open' + (e.front === 'open' ? '' : 'ing for the glass') + ' front of ' + extraName(b.extras, b.extras.indexOf(e)).toLowerCase() : extraName(b.extras, b.extras.indexOf(e))), long = wallLength(s, o.wall), hole = isHole(o);
      if (e.type === 'cars' && b.leaveOut.includes('front')) throw Error(name + ' needs the front wall, which is left out: choose As it is for the front wall.');
      if (e.type === 'cars' && (o.width < LEAST * 3 || o.height < LEAST * 3)) throw Error(name + ' leaves no opening at a place: give each car more room, or choose As it is for the front wall.');
      const things: Thing[] = wallTaken({ ...b, extras: b.extras }, { ...s, openings: s.openings.filter((q) => q.by !== o.by) }, o.wall, place);
      // What broke off the wall, and the glue of what stands inside against it.
      b.damage.forEach((d, i) => { const top = (d.kind ?? 'top') === 'top', at = top ? all.length - 1 : d.storey ?? 0; if (at === n && d.wall === o.wall) things.push({ name: 'broken piece ' + (i + 1), box: [d.at - d.width / 2, top ? s.height - d.depth : d.above ?? 0, d.at + d.width / 2, top ? 1e4 : (d.above ?? 0) + d.depth] }); });
      const near = KIT.wall + b.play + 3, along = (q: readonly number[]): Vec2 | null => {
        const [x0, y0, x1, y1] = [q[0] - s.ox, q[1] - s.oy, q[2] - s.ox, q[3] - s.oy];
        return o.wall === 'front' ? (y0 < near ? [x0, x1] : null) : o.wall === 'back' ? (y1 > s.depth - near ? [s.width - x1, s.width - x0] : null) : o.wall === 'left' ? (x0 < near ? [s.depth - y1, s.depth - y0] : null) : x1 > s.width - near ? [y0, y1] : null;
      };
      for (const t of onFloor(b, n, e)) if (/^(the wall between|partition|a corner brace|the garage door)/.test(t.name)) { const a = along(t.box); if (a) things.push({ name: t.name, box: [a[0], -9, a[1], 1e4] }); }
      if (b.unfinished && b.unfinished[o.wall] > 0 && s.top) { const line = wallLine(b.unfinished, shortWall(b, s, o.wall)), low = lowestOf(line, Math.max(0, o.at - o.width / 2 - 2), Math.min(long, o.at + o.width / 2 + 2)) - s.floor; if (o.sill + o.height + (o.edge ?? 0) + 1 > low) throw Error(name + ': this is higher than the ' + o.wall + ' wall stands so far: let that wall stop higher under the eaves, or put it lower.'); }
      checkHole(name, { ...o, edge: o.edge ?? 0 }, { long, high: s.height, end: hole ? KIT.wall + b.play + 0.5 : KIT.wall + KIT.frame - ROUNDED, top: hole ? Math.max(KIT.lipDepth + 0.5, 2) : KIT.frame, foot: e.type === 'vents' ? Math.max(1, s.relief.plinth, b.bands && n ? DETAIL.bandFoot : 0) : e.type === 'cable' && e.kind === 'hole' ? 1 : 0, gap: hole ? Math.max(1.2, 2 * k) : KIT.frame }, things);
    });
  });
}
/** A glass roof keeps inside the walls, on one panel of the roof. */
function checkGlass(b: Building, shape: RoofShape, top: Storey) {
  const inner = KIT.wall + b.play + KIT.lip + 4 * detailScale();
  for (const l of glassOf(b)) {
    if (b.arch || b.roof === 'vault' || b.container !== 'none') throw Error('Glass roof goes in a flat, sloped, two-sided, hip or sawtooth roof, not an arched roof or a container.');
    const box: Rect = [l.x - l.width / 2, l.y - l.depth / 2, l.x + l.width / 2, l.y + l.depth / 2], p = roofPanelAt(shape, l.x, l.y), room = FITTINGS.clear + (shape.saw ? KIT.wall : 0);
    const away = 'keep it ' + fmtMm(inner) + ' mm inside the outside of the walls: ';
    if (l.width > top.width - 2 * inner + ROUNDED || l.depth > top.depth - 2 * inner + ROUNDED) throw Error('Glass roof, ' + away + 'at most ' + fmtMm(Math.floor(top.width - 2 * inner)) + ' mm wide and ' + fmtMm(Math.floor(top.depth - 2 * inner)) + ' mm deep.');
    if (box[0] < inner - ROUNDED || box[1] < inner - ROUNDED || box[2] > top.width - inner + ROUNDED || box[3] > top.depth - inner + ROUNDED) throw Error('Glass roof, ' + away + 'its middle ' + fmtMm(Math.ceil(inner + l.width / 2)) + ' to ' + fmtMm(Math.floor(top.width - inner - l.width / 2)) + ' mm from the left and ' + fmtMm(Math.ceil(inner + l.depth / 2)) + ' to ' + fmtMm(Math.floor(top.depth - inner - l.depth / 2)) + ' mm from the front.');
    if (p && !onePanel(shape, p, box, room)) throw Error('Glass roof reaches over a ridge, a hip or an edge of the slope: make it smaller, or move it to the middle of one slope.');
  }
}
function checkShopFront(b: Building) {
  const levels = storeyStack(b), top = levels.at(-1)!;
  const shape = roofShape(b);
  b.extras = checkExtras(b, top, levels, (x, y) => roofAt(shape, x, y), stairPlace(b, levels), garageDoors(b), (list) => (list.some(isHigh) ? onRoof({ ...b, extras: [] }) : []));
  checkGlass(b, shape, top);
  checkRoofVents(b, shape, top);
  if (!hasShopFront(b)) return;
  // It is glued over the top of the front wall, like a stepped gable: what is in the wall stays under it.
  const glue = shopFrontGlue(), under = top.height - glue - detailScale();
  for (const o of top.openings)
    if (o.wall === 'front' && o.sill + o.height + (o.frame ? KIT.trim : 0) + overOf(o) + propOver(o) > under + ROUNDED)
      throw Error('The shop front is glued over the top ' + fmtMm(glue) + ' mm of the front wall: keep the ' + openingName(o, top.openings).toLowerCase() + (o.lintel ? ', its lintel' : '') + (propOver(o) ? ', its ' + propName(o) : '') + ' under it.');
  top.lettering.forEach((l, i) => {
    if (l.wall === 'front' && l.up + l.height / 2 > under - 1) throw Error('The shop front is glued over the top ' + fmtMm(glue) + ' mm of the front wall: keep lettering ' + (i + 1) + top.label + ' under it.');
  });
}
function checkRoof(b: Building) {
  if (!Number.isInteger(b.teeth)) throw Error('The teeth must be a whole number from 2 to 8.');
  checkFittings(b);
  checkShopFront(b);
  if (!['sawtooth', 'vault', 'gambrel', 'mansard'].includes(b.roof)) return;
  // There is always the ground floor.
  const top = storeyStack(b).at(-1)!;
  if (b.roof === 'gambrel' || b.roof === 'mansard') {
    if (b.pitch > b.lowerPitch - 10) throw Error('The upper pitch of a ' + b.roof + ' is at least 10° shallower than the lower: at most ' + (b.lowerPitch - 10) + '°.');
    const half = (b.roof === 'mansard' ? Math.min(top.width, top.depth) : b.ridge === 'depth' ? top.width : top.depth) / 2;
    // Short of the ridge by 10 mm, or a quarter of the half on a small roof.
    const gap = Math.min(10, half / 4);
    if (b.breakAt > half - gap) throw Error('The break of the ' + b.roof + ' is at most ' + fmtMm(half - gap) + ' mm in from the walls, ' + fmtMm(gap) + ' mm short of the ridge.');
  }
  if (b.roof === 'sawtooth') {
    const run = ['front', 'back'].includes(b.rises) ? top.depth : top.width;
    const w = run / b.teeth,
      face = w * Math.tan((b.pitch * Math.PI) / 180);
    if (w < SAWTOOTH.least) throw Error('Each tooth of the sawtooth is only ' + fmtMm(w) + ' mm wide: at least ' + SAWTOOTH.least + ' mm. Choose fewer teeth.');
    if (face < SAWTOOTH.face) throw Error('Each tooth rises only ' + fmtMm(face) + ' mm, too low for its north light: at least ' + SAWTOOTH.face + ' mm. Make the pitch steeper or the teeth fewer.');
  }
  if (b.roof === 'vault') {
    const span = b.ridge === 'depth' ? top.width : top.depth;
    if (b.rise > span / 2) throw Error('The vault rises at most half its span, a half round: ' + fmtMm(span / 2) + ' mm.');
    if (!['plain', 'metal'].includes(b.roofTexture)) throw Error('A barrel vault is plain or corrugated.');
  }
}

// An open storey: no windows or doors of its own, a waist wall low enough to leave a band open.
function checkOpen(s: StoreySettings, openings: readonly BuildingOpening[], where: string, door: boolean) {
  if (typeof s.open !== 'boolean') throw Error('Choose whether the storey' + where + ' is open above a waist wall.');
  if (!Number.isFinite(s.lean) || s.lean < 0 || s.lean > LEAN.most) throw Error('The walls' + where + ' lean out 0 to ' + LEAN.most + '°.');
  const [b0, b1] = RELIEF.band,
    [p0, p1] = RELIEF.spacing;
  for (const [key, name] of [['plinth', 'The plinth'], ['cornice', 'The cornice']] as const)
    if (!Number.isFinite(s[key]) || s[key] < b0 || s[key] > b1) throw Error(name + where + ' must be ' + b0 + ' to ' + b1 + ' mm high.');
  if (s.plinth + s.cornice > s.height - LEAST) throw Error('The plinth and the cornice' + where + ' leave too little wall: together at most ' + fmtMm(s.height - LEAST) + ' mm.');
  if (!Number.isFinite(s.pilasters) || (s.pilasters !== 0 && (s.pilasters < p0 || s.pilasters > p1))) throw Error('Pilasters' + where + ' stand ' + p0 + ' to ' + p1 + ' mm apart, or 0 for none.');
  if (typeof s.panels !== 'boolean') throw Error('Choose whether the walls' + where + ' have recessed panels.');
  if (!FRAME_WALL.styles.some(([id]) => id === s.wallStyle)) throw Error('Choose solid, braced or lattice walls' + where + '.');
  if (s.wallStyle !== 'solid') {
    if (s.open) throw Error('A storey' + where + ' is open or framed, not both.');
    if (openings.length || door) throw Error('Framed walls' + where + ' have no windows or doors: they are open between their members.');
    if (s.plinth || s.cornice || s.pilasters || s.panels) throw Error('Framed walls' + where + ' have no relief.');
  }
  if (!Number.isInteger(s.panes) || s.panes < 1 || s.panes > OPEN.panes) throw Error('An open storey' + where + ' has 1 to ' + OPEN.panes + ' panes along each wall.');
  if (!s.open) return;
  // Room above the waist wall for the panes and the beam: 20 mm, or half a low storey.
  const over = Math.min(20, s.height / 2);
  if (!Number.isFinite(s.waist) || s.waist < LEAST || s.waist > s.height - over) throw Error('The waist wall' + where + ' must be ' + LEAST + ' to ' + fmtMm(s.height - over) + ' mm high.');
  const narrow = Math.min(s.width, s.depth) - 2 * OPEN.post;
  if ((narrow - (s.panes - 1) * OPEN.mullion) / s.panes < LEAST) throw Error('Too many panes' + where + ': each would be narrower than ' + LEAST + ' mm.');
  if (openings.length || door) throw Error('An open storey' + where + ' has no windows or doors: its walls are open above the waist wall.');
}
// The open band of an open storey, as an opening in each wall: corner posts and the beam over it left.
function openBand(s: Pick<StoreySettings, 'panes' | 'width' | 'depth' | 'height' | 'waist'>): BuildingOpening[] {
  const n = s.panes ?? 1;
  return WALLS.flatMap((wall) => {
    const L = wallLength(s, wall);
    const band = L - 2 * OPEN.post,
      pane = (band - (n - 1) * OPEN.mullion) / n;
    return Array.from({ length: n }, (_, k) => ({ wall, type: 'window', at: OPEN.post + pane / 2 + k * (pane + OPEN.mullion), width: pane, height: s.height - s.waist - OPEN.beam, sill: s.waist, frame: false, counter: false, flap: false, flapAngle: 0, open: true }));
  });
}
// The hollow inside the base, where the stand's supports reach up: [x0, y0, x1, y1].
function standInside(b: Pick<Building, 'play' | 'width' | 'depth'>): Rect {
  const lo = -KIT.ledge + KIT.shell + b.play;
  return [lo, lo, b.width - lo, b.depth - lo];
}
const LEG_NAMES = ['front left', 'front right', 'back left', 'back right'];
// The middles of the four legs, in the corners of the hollow.
function standLegs(b: Building): Vec2[] {
  const [x0, y0, x1, y1] = standInside(b),
    h = b.standSize / 2;
  return [[x0 + h, y0 + h], [x1 - h, y0 + h], [x0 + h, y1 - h], [x1 - h, y1 - h]];
}
// The four frames of a braced tower, square round the middle; or, braced
// frames all round, just inside the edges of the base: where each starts, along and in.
/** A braced frame of a stand: where it starts on the plan, along and in. */
interface StandFrame {
  id: string;
  name: string;
  from: Vec2;
  dir: Vec3;
  inward: Vec3;
  len: number;
}
function towerFrames(b: Building): StandFrame[] {
  const all = b.standType === 'frames';
  const [x0, y0, x1, y1] = standInside(b);
  // Frames that lean out start a little further in, to pass the rim of the base.
  const i = all && b.standSpread ? (b.standSpread / (b.standHeight - STAND.foot[0])) * b.baseHeight + 0.2 : 0;
  const Tw = all ? x1 - x0 - 2 * i : b.standSize,
    Td = all ? y1 - y0 - 2 * i : b.standSize,
    F = STAND.frame,
    cx = all ? x0 + i : b.width / 2 - Tw / 2,
    cy = all ? y0 + i : b.depth / 2 - Td / 2;
  const [key, name] = all ? ['stand', 'Frame'] : ['tower', 'Tower frame'];
  return [
    { id: key + '-front', name: name + ', front', from: [cx, cy], dir: [1, 0, 0], inward: [0, 1, 0], len: Tw },
    { id: key + '-back', name: name + ', back', from: [cx, cy + Td], dir: [1, 0, 0], inward: [0, -1, 0], len: Tw },
    { id: key + '-left', name: name + ', left', from: [cx, cy + F], dir: [0, 1, 0], inward: [1, 0, 0], len: Td - 2 * F },
    { id: key + '-right', name: name + ', right', from: [cx + Tw, cy + F], dir: [0, 1, 0], inward: [-1, 0, 0], len: Td - 2 * F },
  ];
}
/**
 * Whether the base prints as it stands, solid, instead of upside down: under
 * a floor whose stones or tiles lie at differing depths, which would start
 * in mid-air on the plate. A stand reaches up inside the base, so on one it
 * stays hollow and such a floor is cut to one depth.
 */
export const baseFaceUp = (b: Pick<Building, 'standType' | 'floorTexture' | 'floorTextures'>) => b.standType === 'none' && [b.floorTexture, ...Object.values(b.floorTextures ?? {})].some((t) => patternOf('floor', t));
/** How far a tower or braced frames lean out at the foot, a side; 0 for any other stand. */
export const standSpreads = (b: Pick<Building, 'standType' | 'standSpread'>) => (b.standType === 'tower' || b.standType === 'frames' ? b.standSpread : 0);
/** How wide a tower or a column stands on its foot. */
/** The size of a stand of another kind: the one it had where that suits, else one that does. Legs are thin; a tower needs room between its frames. */
export function standSizeFor(b: Building, type: string): number {
  const [x0, y0, x1, y1] = standInside(b), room = Math.floor(Math.min(x1 - x0, y1 - y0) * 10) / 10, k = 32 / (b.scale ?? 32), size = b.standSize;
  if (type === 'legs') return size > 20 ? Math.min(20, 12 * k) : size;
  if (type === 'tower') return size < 30 * k || size > room ? Math.round(Math.min(room, Math.max(30 * k, room * 0.6)) * 10) / 10 : size;
  return type === 'column' ? Math.min(size, room) : size;
}
export const standFootSize = (b: Pick<Building, 'standType' | 'standSize' | 'standTaper' | 'standSpread'>) => (b.standType === 'tower' ? b.standSize + 2 * b.standSpread : b.standSize * (1 + b.standTaper / 100));
/** Where a stand of legs meets the table, as [x0, y0, x1, y1]: each leg's foot. Null for any other stand. */
export function standFeet(b: Building): Rect[] | null {
  if (b.standType !== 'legs') return null;
  const r = b.standSize / 2 + STAND.foot[1];
  return standLegs(b).map(([x, y]): Rect => [x - r, y - r, x + r, y + r]);
}
/** The pins on top of the stand, as [x0, y0, x1, y1]: each goes up into a pocket under the base. */
export function standPins(b: Building): Rect[] {
  const p = STAND.pin[0] / 2;
  if (b.standType === 'legs') {
    const q = Math.min(p, b.standSize / 2 - 1.5);
    return standLegs(b).map(([x, y]): Rect => [x - q, y - q, x + q, y + q]);
  }
  if (b.standType === 'column') {
    const q = Math.min(3, b.standSize / 2 - 2);
    return [[b.width / 2 - q, b.depth / 2 - q, b.width / 2 + q, b.depth / 2 + q]];
  }
  if (b.standType === 'tower' || b.standType === 'frames') {
    const [tl] = STAND.tab,
      F = STAND.frame;
    return towerFrames(b).flatMap((f) =>
      [0.25 * f.len, 0.75 * f.len].map((u): Rect => {
        const a = [f.from[0] + f.dir[0] * (u - tl / 2), f.from[1] + f.dir[1] * (u - tl / 2)],
          // A frame that leans in carries its tab on a little further in.
          G = F + (standSpreads(b) ? STAND.tab[1] * 0.45 : 0),
          c = [f.from[0] + f.dir[0] * (u + tl / 2) + f.inward[0] * G, f.from[1] + f.dir[1] * (u + tl / 2) + f.inward[1] * G];
        return [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])];
      }),
    );
  }
  return [];
}
// The way up the outside: where it reaches, and room for it along its wall.
function checkAccess(b: Building, all: readonly StoreySettings[]) {
  if (!ACCESS.kinds.some(([id]) => id === b.access)) throw Error('Choose a ladder, a staircase or no way up.'); // or one of WAY_KINDS
  if (b.access === 'none') return;
  if (!WALLS.includes(b.accessWall)) throw Error('Choose the wall the way up stands against.');
  if (!ACCESS.levels.some(([id]) => id === b.accessTo)) throw Error('Choose where the way up goes.');
  if (b.accessTo === 'base' && b.standType === 'none') throw Error('The base is on the table: a way up to it needs a stand.');
  if (b.accessTo === 'roof' && b.roof !== 'flat') throw Error('A way up onto the roof needs a flat roof.');
  if (['2', '3', '4'].includes(b.accessTo) && Number(b.accessTo) > all.length) throw Error('There is no storey ' + b.accessTo + ' to go up to.');
  // It cannot climb through a balcony on its wall, under the level it goes to.
  const level = b.accessTo === 'roof' ? all.length + 1 : Number(b.accessTo);
  for (let k = 2; k < level; k++) {
    const u = all[k - 1];
    if (u.balcony && (b.accessWall === 'front' || u.balconyAll)) throw Error('The way up would climb through the balcony of storey ' + k + ' on the ' + b.accessWall + ' wall.');
  }
  const { against, rise } = accessPlace(b, all);
  const L = wallLength(against, b.accessWall);
  // A staircase goes up close along the wall: no window box in its way. A ladder leans clear of one.
  const clearOfBoxes = (from: number, to: number) => {
    const stack = storeyStack({ ...b, openings: all[0].openings, upper: all.slice(1) as UpperStorey[] });
    stack.slice(0, b.accessTo === 'base' ? 0 : level - 1).forEach((s, k) => {
      const shift = wallStart(s, b.accessWall as Wall) - wallStart(against, b.accessWall as Wall);
      const o = s.openings.find((q) => q.boxed && q.wall === b.accessWall && q.at + shift - q.width / 2 - 3 * KIT.trim < to && q.at + shift + q.width / 2 + 3 * KIT.trim > from);
      if (o) throw Error('The way up runs into the window box under the ' + openingName(o, s.openings).toLowerCase() + (all.length > 1 ? STOREY_SUFFIX[k + 1] : '') + ': take the box off, or move the way up.');
    });
  };
  if (isWay(b.access)) {
    checkWay(b.access, rise);
    const { from, to, top } = wayExtent(b.access, rise);
    if (!Number.isFinite(b.accessAt) || b.accessAt + top[0] < -ROUNDED || b.accessAt + top[1] > L + ROUNDED)
      throw Error('The ' + wayParts(b.access, rise)[0].name.toLowerCase().replace(/:.*/, '') + ', ' + fmtMm(Math.round((to - from) * 10) / 10) + ' mm wide, does not fit along the ' + fmtMm(L) + ' mm ' + b.accessWall + ' wall at ' + fmtMm(b.accessAt) + ' mm.');
    clearOfBoxes(b.accessAt + from, b.accessAt + to);
    return;
  }
  const from = b.access === 'ladder' ? b.accessAt - ACCESS.ladder.width / 2 : b.accessAt,
    to = b.access === 'ladder' ? b.accessAt + ACCESS.ladder.width / 2 : b.accessAt + stairsOf(rise).run;
  if (b.access === 'stairs' && stairsOf(rise).run > ACCESS.stairs.longest) throw Error('A staircase that high is too long to print in one piece: take a ladder.');
  // A ladder stands along the wall; a staircase may start beyond its end, its landing at the top along it.
  const least = b.access === 'ladder' ? from : to - ACCESS.stairs.landing;
  if (!Number.isFinite(b.accessAt) || least < -ROUNDED || to > L + ROUNDED)
    throw Error((b.access === 'ladder' ? 'The ladder' : 'The staircase, ' + fmtMm(to - from) + ' mm long,') + ' does not fit along the ' + fmtMm(L) + ' mm ' + b.accessWall + ' wall at ' + fmtMm(b.accessAt) + ' mm.');
  if (b.access === 'stairs') clearOfBoxes(from, to);
}
// Where the way up stands: the storey whose wall it is against, how high it climbs (from the table) and how far out from that wall it stands.
function accessPlace(b: Building, all: readonly StoreySettings[]) {
  const stack = storeyStack({ ...b, openings: all[0].openings, upper: all.slice(1) as UpperStorey[] });
  const H = b.standType === 'none' ? 0 : b.standHeight;
  const w = b.accessWall;
  if (b.accessTo === 'base') return { against: stack[0], rise: H + b.baseHeight, out: 0 };
  if (b.accessTo === 'roof') {
    // There is always the ground floor.
    const top = stack.at(-1)!;
    const over = { front: b.overhangFront, back: b.overhangBack, left: b.overhangLeft, right: b.overhangRight }[w];
    // Out past a roof railing too: the ladder's top reaches above the roof.
    return { against: top, rise: H + top.eave + KIT.roof, out: over + (b.roofRailing ? KIT.railInset + KIT.railThick + b.play : 0) };
  }
  const k = Number(b.accessTo);
  const s = stack[k - 1];
  const balcony = w === 'front' || all[k - 1].balconyAll ? all[k - 1].balcony ?? 0 : 0;
  return { against: stack[k - 2], rise: H + s.floor, out: balcony };
}
// A staircase up so far: its steps, each one's rise, its length along the wall.
function stairsOf(rise: number) {
  const S = ACCESS.stairs;
  // As many steps as the rise takes, allowing for sizes rounded when the building's scale changed.
  const steps = Math.max(2, Math.ceil(rise / S.rise - ROUNDED));
  return { steps, rise: rise / steps, run: (steps - 1) * S.tread + S.landing };
}

/** The parts of the stand, without geometry. */
function standParts(b: Building): LayoutPart[] {
  if (b.standType === 'legs') return LEG_NAMES.map((n, i) => ({ id: 'leg-' + (i + 1), name: 'Leg, ' + n, role: 'frame' }));
  if (b.standType === 'column') return [{ id: 'column', name: b.standShape === 'round' ? 'Round column' : 'Column', role: 'frame' }];
  if (b.standType === 'tower') return [...towerFrames(b).map((f) => ({ id: f.id, name: f.name, role: 'frame' })), { id: 'tower-foot', name: 'Tower foot', role: 'buildingBase' }];
  if (b.standType === 'frames') return [...towerFrames(b).map((f) => ({ id: f.id, name: f.name, role: 'frame' })), { id: 'stand-foot', name: 'Foot frame', role: 'buildingBase' }];
  return [];
}

/** The windows and doors of a storey, and after them the openings its add-ons make: a passage, a cable exit, air slots, a front open or glazed before cars. */
function madeOpenings(b: Building, i: number, s: { ox: number; width: number; height: number }, own: BuildingOpening[]): BuildingOpening[] {
  const fronts = carFronts(b, i, s, { wall: KIT.wall, between: KIT.frame }) as BuildingOpening[];
  // Still going up, with the windows still empty: holes.
  const made: BuildingOpening[] = [...(i ? [] : passageMouths(b)), ...wallHoles(b, i), ...(b.unfinished?.empty ? fronts.map(({ sash: _, ...o }) => o) : fronts)];
  return made.length ? [...own, ...made] : own;
}
/** A hole for a cable or for air: no window or door, and no passage. */
const isHole = (o: { by?: object; type?: string }) => !!o.by && o.type !== 'window' && o.type !== 'door';
/**
 * The storeys of a building from the ground up: each with its size, where
 * it stands (ox, oy from the ground floor's left and front walls), the
 * height of its floor (the top of the base, or of the slab under it) and
 * of its eaves, its wall texture and openings, and its part ids.
 */
export function storeyStack(b: Building): Storey[] {
  const several = b.upper.length > 0;
  const out: Storey[] = [];
  let z = b.baseHeight;
  let ox = 0,
    oy = 0;
  const all = [{ width: b.width, depth: b.depth, x: 0, y: 0, height: b.height, lettering: b.lettering, wallTexture: b.wallTexture, wallTextures: b.wallTextures, lowerTexture: b.lowerTexture, lowerHeight: b.lowerHeight, patches: b.patches, brickBands: b.brickBands, trims: b.trims, adverts: b.adverts, openings: b.openings, open: b.open, waist: b.waist, panes: b.panes, lean: b.lean, plinth: b.plinth, cornice: b.cornice, pilasters: b.pilasters, panels: b.panels, wallStyle: b.wallStyle, floorTexture: b.floorTexture, floorTextures: b.floorTextures }, ...b.upper];
  all.forEach((s, i) => {
    const n = i + 1;
    if (i) z += KIT.slab;
    ox += s.x;
    oy += s.y;
    out.push({
      n,
      width: s.width,
      depth: s.depth,
      ox,
      oy,
      floor: z,
      eave: z + s.height,
      height: s.height,
      wallTexture: s.wallTexture,
      wallTextures: s.wallTextures ?? {},
      lowerTexture: s.lowerTexture ?? 'none',
      lowerHeight: s.lowerHeight ?? 20,
      patches: s.patches ?? [],
      brickBands: s.brickBands ?? [],
      trims: s.trims,
      adverts: s.adverts ?? [],
      lettering: s.lettering ?? [],
      openings: s.open ? openBand(s) : madeOpenings(b, i, { ox, width: s.width, height: s.height }, s.openings),
      open: !!s.open,
      lean: s.lean ?? 0,
      relief: { plinth: s.plinth ?? 0, cornice: s.cornice ?? 0, pilasters: s.pilasters ?? 0, panels: !!s.panels, bricks: Math.max(bandsOut(s.brickBands ?? []), trimsOut(s.trims)) },
      wallStyle: s.wallStyle ?? 'solid',
      floorTexture: s.floorTexture || b.floorTexture,
      floorTextures: s.floorTextures ?? {},
      garage: i === 0,
      top: i === all.length - 1,
      suffix: n > 1 ? String(n) : '',
      label: several ? STOREY_SUFFIX[n] : '',
    });
    z += s.height;
  });
  return out;
}

// How high a wall reaches under the fascia sign along the top of the front wall.
function signUnder(b: Building) {
  const dip = b.upper.length === 0 && b.roof !== 'flat' ? HATCH.sign * Math.tan((b.pitch * Math.PI) / 180) : 0;
  return Math.floor((b.height - b.signHeight - dip) * 10) / 10;
}
const LETTER_KEYS = ['wall', 'text', 'at', 'up', 'height', 'cut'];
/**
 * A storey's lettering, checked: each clear of the ends of its wall, its
 * foot and its top, the openings and their frames, the garage doors, the
 * sign, the relief bands and the container rails, and of each other.
 */
/** A storey lettering goes on: the ground floor (the building) or a storey above. */
type LetteredStorey = StoreySettings & Partial<Pick<Building, 'container' | 'numbers' | 'upper'>>;
// any: the lettering as saved, checked here.
function checkLettering(list: any, s: LetteredStorey, doors: readonly GarageDoor[], under: number, where: string): Lettering[] {
  if (!Array.isArray(list) || list.length > 8) throw Error('A storey' + where + ' has at most 8 lines of lettering.');
  const boxes: { wall: string; box: Rect; i: number }[] = [];
  return list.map((item, i) => {
    const name = 'Lettering ' + (i + 1) + where;
    if (!item || typeof item !== 'object' || Object.keys(item).some((k) => !LETTER_KEYS.includes(k))) throw Error(name + ' has an unknown setting.');
    const l = { cut: false, ...item };
    if (!WALLS.includes(l.wall)) throw Error(name + ': choose a wall.');
    l.text = checkText(l.text, name);
    if (!l.text) throw Error(name + ' has no text.');
    if (typeof l.cut !== 'boolean') throw Error(name + ': choose raised or cut letters.');
    const [lo, hi] = LETTERING.height;
    if (!Number.isFinite(l.height) || l.height < lo || l.height > hi) throw Error(name + ': letters ' + lo + ' to ' + hi + ' mm high.');
    if (!Number.isFinite(l.at) || !Number.isFinite(l.up)) throw Error(name + ': give its place on the wall.');
    // Letters stand on a solid wall: not on a braced or lattice frame, nor in the open band of an open storey.
    if ((s.wallStyle ?? 'solid') !== 'solid') throw Error(name + ': lettering needs solid walls, not a braced or lattice frame.');
    const L = wallLength(s, l.wall), w = textWidth(l.text, l.height);
    const u0 = l.at - w / 2, u1 = l.at + w / 2, z0 = l.up - l.height / 2, z1 = l.up + l.height / 2;
    const rail = (s.container ?? 'none') !== 'none';
    // Its margins drawn for 1:32, at the building's scale.
    const d = detailScale();
    const end = (rail ? 8 : 4) * d, foot = Math.max(2 * d, s.plinth ?? 0, rail ? 6 * d : 0), head = Math.min(s.height - 2 * d - (s.cornice ?? 0) - (rail ? 5 * d : 0), l.wall === 'front' ? under - d : Infinity, s.open ? s.waist - d : Infinity);
    if (u0 < end - ROUNDED || u1 > L - end + ROUNDED) throw Error(name + ' (' + fmtMm(w) + ' mm long) does not fit along the ' + l.wall + ' wall there: keep it ' + fmtMm(end) + ' mm from each end.');
    if (z0 < foot - ROUNDED || z1 > head + ROUNDED) throw Error(name + ' is too low or too high on the wall: its middle between ' + fmtMm(foot + l.height / 2) + ' and ' + fmtMm(head - l.height / 2) + ' mm up.');
    const e = ROUNDED,
      hits = (a0: number, c0: number, a1: number, c1: number) => u0 < a1 + d - e && u1 > a0 - d + e && z0 < c1 + d - e && z1 > c0 - d + e;
    for (const o of s.openings.filter((q) => q.wall === l.wall)) {
      // Its frame, and beyond it its shutters, its sill ledge and its lintel.
      const k = o.frame ? KIT.trim : 0, side = sideOf(o);
      if (hits(o.at - o.width / 2 - k - side, o.sill - (o.type === 'window' ? k : 0) - underOf(o), o.at + o.width / 2 + k + side, o.sill + o.height + k + overOf(o))) throw Error(name + ' runs over the ' + openingName(o, s.openings).toLowerCase() + '.');
    }
    if (l.wall === 'front') for (const d of doors) if (hits(d.x, 0, d.x + d.width, d.height)) throw Error(name + ' runs over a garage door.');
    // The bay numbers' plaques, on the wall above the doors (under a balcony they hang from its edge instead).
    // No storey above has no balcony: the plaques are then on the wall.
    if (l.wall === 'front' && s.numbers && doors.length && !((s.upper?.[0]?.balcony ?? 0) > 0)) {
      const [pw, ph] = KIT.plaque, room = s.height - doors[0].height;
      for (const d of doors) if (room >= ph + 2 && hits(d.x + d.width / 2 - pw / 2, d.height + (room - ph) / 2, d.x + d.width / 2 + pw / 2, d.height + (room + ph) / 2)) throw Error(name + ' runs over a bay number.');
    }
    for (const q of boxes) if (q.wall === l.wall && hits(...q.box)) throw Error(name + ' runs over lettering ' + (q.i + 1) + '.');
    boxes.push({ wall: l.wall, box: [u0, z0, u1, z1], i });
    return l;
  });
}

/** How the roof stands on the top storey: the slope of each panel, and how high it rises. */
export function roofShape(b: Building): RoofShape {
  // There is always the ground floor.
  const top = storeyStack(b).at(-1)!;
  const W = top.width,
    D = top.depth;
  const t = Math.tan((b.pitch * Math.PI) / 180);
  if (b.roof === 'slope') {
    const dir = { back: [0, 1], front: [0, -1], right: [1, 0], left: [-1, 0] }[b.rises] as Vec2;
    const run = dir[1] ? D : W;
    return { t, panels: [{ dir, s0: dir[0] < 0 ? -W : dir[1] < 0 ? -D : 0, t, id: 'roof', name: 'Roof panel' }], rise: run * t };
  }
  if (b.roof === 'gable') {
    const half = (b.ridge === 'depth' ? W : D) / 2;
    const panels: Omit<RoofPanel, 't'>[] =
      b.ridge === 'depth'
        ? [
            { dir: [1, 0], s0: 0, keeps: [[[-1, 0, 0], -W / 2]], id: 'roof-left', name: 'Roof panel, left' },
            { dir: [-1, 0], s0: -W, keeps: [[[1, 0, 0], W / 2]], id: 'roof-right', name: 'Roof panel, right' },
          ]
        : [
            { dir: [0, 1], s0: 0, keeps: [[[0, -1, 0], -D / 2]], id: 'roof-front', name: 'Roof panel, front' },
            { dir: [0, -1], s0: -D, keeps: [[[0, 1, 0], D / 2]], id: 'roof-back', name: 'Roof panel, back' },
          ];
    return { t, panels: panels.map((p) => ({ ...p, t })), rise: half * t };
  }
  if (b.roof === 'hip') {
    // Four panels at one pitch, each kept to its side of the hips (where it
    // meets the panels beside it) and of the ridge: a pyramid on a square.
    const r = Math.SQRT1_2;
    const panels: Omit<RoofPanel, 't'>[] = [
      { dir: [0, 1], s0: 0, keeps: [[[r, -r, 0], 0], [[-r, -r, 0], -W * r], [[0, -1, 0], -D / 2]], id: 'roof-front', name: 'Roof panel, front' },
      { dir: [0, -1], s0: -D, keeps: [[[r, r, 0], D * r], [[-r, r, 0], (D - W) * r], [[0, 1, 0], D / 2]], id: 'roof-back', name: 'Roof panel, back' },
      { dir: [1, 0], s0: 0, keeps: [[[-r, r, 0], 0], [[-r, -r, 0], -D * r], [[-1, 0, 0], -W / 2]], id: 'roof-left', name: 'Roof panel, left' },
      { dir: [-1, 0], s0: -W, keeps: [[[r, r, 0], W * r], [[r, -r, 0], (W - D) * r], [[1, 0, 0], W / 2]], id: 'roof-right', name: 'Roof panel, right' },
    ];
    return { t, panels: panels.map((p) => ({ ...p, t })), rise: (Math.min(W, D) / 2) * t };
  }
  if (b.roof === 'gambrel' || b.roof === 'mansard') {
    // On each side two panels: a steep one from the eaves up to the break,
    // breakAt in from the outside of the wall, then a shallower one; on two
    // sides about a ridge (a gambrel), or on all four (a mansard).
    const tL = Math.tan((b.lowerPitch * Math.PI) / 180),
      k = b.breakAt;
    const sides: Wall[] = b.roof === 'mansard' ? ['front', 'back', 'left', 'right'] : b.ridge === 'depth' ? ['left', 'right'] : ['front', 'back'];
    const DIRS: Record<Wall, Vec2> = { left: [1, 0], right: [-1, 0], front: [0, 1], back: [0, -1] },
      S0 = { left: 0, right: -W, front: 0, back: -D };
    // The upper panel's plane meets the lower one's at the break.
    const sigma = k - (tL * k) / t;
    const panels = sides.flatMap((side): RoofPanel[] => [
      // Apart in the exploded view: the lower panel out, the upper one up.
      { dir: DIRS[side], s0: S0[side], t: tL, id: 'roof-' + side + '-lower', name: 'Roof panel, ' + side + ', lower', apart: [-DIRS[side][0] * APART.ridge, -DIRS[side][1] * APART.ridge, 0] },
      { dir: DIRS[side], s0: S0[side] + sigma, t, id: 'roof-' + side + '-upper', name: 'Roof panel, ' + side + ', upper', apart: [-DIRS[side][0] * APART.ridge / 2, -DIRS[side][1] * APART.ridge / 2, APART.ridge] },
    ]);
    const half = (b.roof === 'mansard' ? Math.min(W, D) : b.ridge === 'depth' ? W : D) / 2;
    return { t, panels, rise: tL * k + t * (half - k), mitred: true };
  }
  if (b.roof === 'sawtooth') {
    // Single slopes side by side along `dir`, each over a strip w wide; d
    // runs from the low wall, a tooth's plane z = eave + t (d - k w).
    const dir = { back: [0, 1], front: [0, -1], right: [1, 0], left: [-1, 0] }[b.rises] as Vec2;
    const s0 = dir[0] < 0 ? -W : dir[1] < 0 ? -D : 0;
    const run = dir[1] ? D : W,
      n = b.teeth,
      w = run / n;
    const panels = Array.from({ length: n }, (_, k): RoofPanel => ({
      dir,
      t,
      s0: s0 + k * w,
      keeps: [...(k ? [[[dir[0], dir[1], 0], s0 + k * w] as Keep] : []), ...(k < n - 1 ? [[[-dir[0], -dir[1], 0], -(s0 + (k + 1) * w)] as Keep] : [])],
      id: 'roof-' + (k + 1),
      name: 'Roof panel ' + (k + 1),
      apart: [dir[0] * k * APART.ridge, dir[1] * k * APART.ridge, 0],
    }));
    return { t, panels, rise: w * t, saw: { dir, s0, run, n, w } };
  }
  if (b.roof === 'vault') {
    // A circular arc across the span, through the tops of the outsides of
    // the side walls at the eaves, b.rise higher at the crown.
    const along = b.ridge === 'depth';
    const span = along ? W : D,
      c = span / 2,
      h = b.rise,
      R = (c * c + h * h) / (2 * h);
    return { t: 0, panels: [], rise: h, vault: { along, span, c, R, below: R - h } };
  }
  return { t: 0, panels: [], rise: 0 };
}

/**
 * How far the underside of the roof is above the eaves over a point of the
 * top storey (x from its left wall, y from its front wall): the lowest of the
 * panels, under a sawtooth the tooth over it, under a vault its arch.
 */
export function roofAt(shape: RoofShape, x: number, y: number) {
  if (shape.saw) {
    const { dir, s0, n, w } = shape.saw;
    const d = dir[0] * x + dir[1] * y - s0;
    const k = Math.min(n - 1, Math.max(0, Math.floor(d / w)));
    return shape.t * (d - k * w);
  }
  if (shape.vault) {
    const { along, c, R, below } = shape.vault;
    const u = (along ? x : y) - c;
    return Math.abs(u) >= R ? 0 : Math.max(0, Math.sqrt(R * R - u * u) - below);
  }
  if (!shape.panels.length) return 0;
  return Math.min(...shape.panels.map((p) => p.t * (p.dir[0] * x + p.dir[1] * y - p.s0)));
}

/**
 * The inside corners of a storey that take a corner brace: an L that stands
 * on the floor against both walls, up to just under the lip of the roof or
 * the floor above, at most braceHeight. Not where the track runs through a garage, nor where a
 * roller door stands behind its opening. x, y: where each leg reaches.
 */
export function braceCorners(b: Building, s: Storey, doors: readonly GarageDoor[]) {
  if (!b.braces || s.open || s.lean || (s.wallStyle && s.wallStyle !== 'solid') || s.height - KIT.lipDepth - 1 < 10) return [];
  const lo = KIT.wall + b.play,
    leg = KIT.braceLeg,
    W = s.width,
    D = s.depth;
  const corners = [
    { key: 'fl', name: 'front left', x: [lo, lo + leg], y: [lo, lo + leg], sx: 1, sy: 1 },
    { key: 'fr', name: 'front right', x: [W - lo - leg, W - lo], y: [lo, lo + leg], sx: -1, sy: 1 },
    { key: 'bl', name: 'back left', x: [lo, lo + leg], y: [D - lo - leg, D - lo], sx: 1, sy: -1 },
    { key: 'br', name: 'back right', x: [W - lo - leg, W - lo], y: [D - lo - leg, D - lo], sx: -1, sy: -1 },
  ];
  return corners.filter((q) => {
    if (s.garage && b.lane) {
      const half = b.lane.width / 2 + KIT.lanePlay;
      if (q.x[1] > W / 2 - half && q.x[0] < W / 2 + half) return false;
    }
    if (s.garage && (b.door === 'roller' || b.door === 'panel') && q.sy > 0 && doors.some((door) => q.x[1] > door.x - KIT.margin && q.x[0] < door.x + door.width + KIT.margin)) return false;
    return true;
  });
}

/**
 * Where the tabs of a frame stand: two on each side, a quarter of the way
 * in from each end, or nearby where something is in the way. p: the middle
 * of the tab on the plan; d: along the wall; out: how to measure in from the
 * wall's outside face; side: which wall.
 */
export function tabSpots(W: number, D: number, avoid: (q: TabSpot) => boolean = () => false, play: number = KIT.play) {
  const centre = KIT.wall + play + KIT.tabIn + KIT.tabThick / 2;
  const sides: { side: string; len: number; d: Vec2; at: (u: number, v: number) => Vec2 }[] = [
    { side: 'front', len: W, d: [1, 0], at: (u, v) => [u, v] },
    { side: 'back', len: W, d: [1, 0], at: (u, v) => [u, D - v] },
    { side: 'left', len: D, d: [0, 1], at: (u, v) => [v, u] },
    { side: 'right', len: D, d: [0, 1], at: (u, v) => [W - v, u] },
  ];
  const out: TabSpot[] = [];
  for (const sd of sides)
    for (const pair of [[0.25, 0.75], [0.2, 0.8], [0.32, 0.68], [0.15, 0.85], [0.4, 0.6]]) {
      const spots = pair.map((f) => ({ side: sd.side, d: sd.d, at: sd.at, u: sd.len * f, p: sd.at(sd.len * f, centre) }));
      if (spots.every((q) => !avoid(q))) {
        out.push(...spots);
        break;
      }
    }
  return out;
}
/** How wide the rim of the frame under a storey's ceiling is: a third of the room inside on a small one. */
const rimWide = (W: number, D: number, play: number) => Math.min(KIT.lip, (Math.min(W, D) - 2 * (KIT.wall + play)) / 3);
/** What the ties under the ridge of a two-sided roof that lifts off go between, and what is in their way. */
function tieRoom(b: Building, storeys: readonly Storey[]): TieRoom {
  // There is always the ground floor.
  const top = storeys.at(-1)!, { width: W, depth: D } = top, shape = roofShape(b), over = { front: b.overhangFront, back: b.overhangBack, left: b.overhangLeft, right: b.overhangRight }, h = KIT.wall / 2 + 1;
  const blocked: Named[] = onRoof({ ...b, chimney: null }).map(({ name, box }) => ({ name, box: box as Rect }));
  // The walls between rooms go up to the roof.
  if (!b.upper.length) dividers(b).forEach((at) => blocked.push({ name: 'the wall between two rooms', box: b.rooms!.along === 'width' ? [at - h, 0, at + h, D] : [0, at - h, W, at + h] }));
  // A corner of the roof that came down: nothing to hold there.
  if (b.roofDamage && b.roofDamage.corner !== 'none') for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const x = ((i + 0.5) * W) / 24, y = ((j + 0.5) * D) / 24; if (inCorner(b.roofDamage, { W, D, over }, [x, y], 2)) blocked.push({ name: 'the corner that came down', box: [x - W / 48, y - D / 48, x + W / 48, y + D / 48] }); }
  if (b.steel?.inside) blocked.push({ name: 'the steel frames inside', box: [0, 0, W, D] });
  return { W, D, ridge: b.ridge, t: shape.t, inner: KIT.wall + b.play + KIT.tabIn + KIT.tabThick + 0.4, drop: KIT.lipDepth, blocked };
}
/** Whether the roof has ties: a two-sided one that lifts off. */
const tied = (b: Building) => !!b.lift?.roof && b.roof === 'gable' && !b.leaveOut.includes('roof');
/** Checks what lifts off, the rest of the building checked before it. */
function checkLiftOff(b: Building): LiftOff | null {
  if (b.lift == null) return null;
  const all = storeyStack(b), top = all.at(-1)!, place = stairPlace(b, all);
  const under = [...(b.lift.roof ? [top] : []), ...(b.lift.floors ? all.slice(0, -1) : [])];
  // How far up what is glued to a wall goes, from the table; the brackets of steel stairs end under the floor they go up to.
  const glued = (e: Extra): Vec2[] => {
    if (e.type === 'pipes') return [[e.run === 'along' ? e.height - 1 : e.low, e.run === 'up' && e.to !== 'height' ? Infinity : e.height]];
    if (e.type === 'steelstair') return [[0, e.to === 'roof' ? Infinity : e.to === 'height' ? e.height : (all[Number(e.to) - 1]?.floor ?? 0) - KIT.slab]];
    if (e.type === 'buttress' || e.type === 'shores') return [[0, e.height]];
    return e.type === 'blade' || e.type === 'numberboard' || e.type === 'hoist' || e.type === 'annex' || e.type === 'porch' || (isPaddock(e) && e.type !== 'eaves') ? onItsWall(e, place).filter((q) => !q.close).map(({ box }): Vec2 => [box[1], box[3]]) : [];
  };
  const across = b.extras.flatMap((e, i) => (glued(e).some(([lo, hi]) => all.slice(1).some((s) => lo < s.floor - KIT.slab && hi > s.floor + ROUNDED)) ? [extraName(b.extras, i)] : []));
  // A ladder or a staircase of the building's own is glued to what it goes up to.
  if (b.access !== 'none' && b.accessTo !== 'base' && (b.accessTo === 'roof' ? b.lift.roof || (b.lift.floors && b.upper.length) : b.lift.floors))
    throw Error('The way up on the ' + b.accessWall + ' wall is glued to the ' + (b.accessTo === 'roof' ? 'roof' : 'floor of storey ' + b.accessTo) + ' and would hold it down: take the way up off, or choose Fixed with glue for the ' + (b.accessTo === 'roof' && b.lift.roof ? 'roof' : 'floors') + '.');
  const lift = checkLift(b, { wide: Math.min(KIT.lip, ...under.map((s) => rimWide(s.width, s.depth, b.play))), play: b.play }, (i) => extraName(b.extras, i), across);
  if (lift && tied({ ...b, lift })) checkTies(lift.ties, tieRoom(b, all));
  return lift;
}
const frameIds = (b: Building, storeys: readonly Storey[]) => {
  const out: LayoutPart[] = [];
  if (b.roofLip === 'none' || ['sawtooth', 'vault', 'gambrel', 'mansard'].includes(b.roof)) return out;
  if (b.roof === 'flat') out.push({ id: 'roof-frame', name: 'Roof frame', role: 'lip' });
  else for (const p of roofShape(b).panels) out.push({ id: p.id + '-frame', name: p.name.replace('Roof panel', 'Roof frame'), role: 'lip' });
  if (tied(b)) out.push(...tieParts(b.lift!.ties, tieRoom(b, storeys), 0).map(({ id, name, role }) => ({ id, name, role })));
  return out;
};
/**
 * The railings of a building, as runs along the open edges of a deck: a
 * balcony or terrace on the floor under a storey, and round a flat roof.
 * Each is { id, name, from: [x, y] in its storey's frame, d: along, out:
 * outward, length, z: the deck's top, storey }. Railings stand RAIL inset
 * from the edge; side runs start behind the front one.
 */
export function railingRuns(b: Building, storeys: readonly Storey[]) {
  const runs: RailingRun[] = [];
  const inset = KIT.railInset,
    back = inset + KIT.railThick + b.play;
  storeys.forEach((s, i) => {
    const above = storeys[i + 1];
    if (above && b.upper[above.n - 2].railing) {
      const u = b.upper[above.n - 2];
      const bal = u.balcony,
        W = s.width,
        D = s.depth,
        z = s.eave + KIT.slab;
      const label = ', storey ' + above.n;
      // A balcony all round: a railing along each edge of the floor, the sides between the front and the back.
      if (u.balconyAll) {
        const x0 = -bal,
          x1 = W + bal,
          y0 = -bal,
          y1 = D + bal;
        runs.push({ id: 'railing' + above.n + '-front', name: 'Railing' + label + ', front', from: [x0, y0], d: [1, 0], out: [0, -1], length: x1 - x0, z, storey: s });
        runs.push({ id: 'railing' + above.n + '-back', name: 'Railing' + label + ', back', from: [x0, y1], d: [1, 0], out: [0, 1], length: x1 - x0, z, storey: s });
        runs.push({ id: 'railing' + above.n + '-left', name: 'Railing' + label + ', left', from: [x0, y0 + back], d: [0, 1], out: [-1, 0], length: y1 - y0 - 2 * back, z, storey: s });
        runs.push({ id: 'railing' + above.n + '-right', name: 'Railing' + label + ', right', from: [x1, y0 + back], d: [0, 1], out: [1, 0], length: y1 - y0 - 2 * back, z, storey: s });
        return;
      }
      const ax = above.ox - s.ox,
        ay = above.oy - s.oy;
      // Along the front of the floor, and back along each side to the storey above, or all the way where it stands in from that side.
      runs.push({ id: 'railing' + above.n + '-front', name: 'Railing' + label + ', front', from: [0, -bal], d: [1, 0], out: [0, -1], length: W, z, storey: s });
      const sideTo = (inFrom: number) => (inFrom > 3 ? D : ay);
      const left = sideTo(ax),
        right = sideTo(W - ax - above.width);
      if (left + bal - back > 20) runs.push({ id: 'railing' + above.n + '-left', name: 'Railing' + label + ', left', from: [0, -bal + back], d: [0, 1], out: [-1, 0], length: left + bal - back, z, storey: s });
      if (right + bal - back > 20) runs.push({ id: 'railing' + above.n + '-right', name: 'Railing' + label + ', right', from: [W, -bal + back], d: [0, 1], out: [1, 0], length: right + bal - back, z, storey: s });
    }
    if (!above && b.roofRailing && b.roof === 'flat') {
      const W = s.width,
        D = s.depth,
        z = s.eave + KIT.roof;
      const x0 = -b.overhangLeft,
        x1 = W + b.overhangRight,
        y0 = -b.overhangFront,
        y1 = D + b.overhangBack;
      runs.push({ id: 'roofrail-front', name: 'Roof railing, front', from: [x0, y0], d: [1, 0], out: [0, -1], length: x1 - x0, z, storey: s });
      runs.push({ id: 'roofrail-back', name: 'Roof railing, back', from: [x0, y1], d: [1, 0], out: [0, 1], length: x1 - x0, z, storey: s });
      runs.push({ id: 'roofrail-left', name: 'Roof railing, left', from: [x0, y0 + back], d: [0, 1], out: [-1, 0], length: y1 - y0 - 2 * back, z, storey: s });
      runs.push({ id: 'roofrail-right', name: 'Roof railing, right', from: [x1, y0 + back], d: [0, 1], out: [1, 0], length: y1 - y0 - 2 * back, z, storey: s });
    }
  });
  return runs;
}
/** A run of railing in pieces no longer than the plate allows, each with its two tabs. */
/** A piece of a run of railing, from a to b along it. */
export type RailingPiece = RailingRun & { a: number; b: number };
export function railingPieces(run: RailingRun, plate: PlateSize | null | undefined): RailingPiece[] {
  const room = plate ? Math.max(plate.width, plate.depth) - 2 * (plate.margin ?? 0) - 4 : Infinity;
  const n = Math.max(1, Math.ceil(run.length / room - 1e-9));
  return Array.from({ length: n }, (_, k) => ({
    ...run,
    id: n > 1 ? run.id + '-' + (k + 1) : run.id,
    name: n > 1 ? run.name + ' ' + (k + 1) + ' of ' + n : run.name,
    a: (run.length * k) / n + (k ? 0.1 : 0),
    b: (run.length * (k + 1)) / n - (k < n - 1 ? 0.1 : 0),
  }));
}
// Seven segments, as a racing number: which of a b c d e f g each digit lights.
const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
/**
 * The bay number plaques: one over each garage door. Under a balcony they
 * hang from its front edge, as pit boards do, where they are seen from
 * above; without one, on the wall above the door, where there is room.
 */
export function plaquePlaces(b: Building, doors: readonly GarageDoor[], s: Storey) {
  if (!b.numbers || !s.garage) return [];
  const [pw, ph, pt] = KIT.plaque;
  const balcony = b.upper[0]?.balcony ?? 0;
  const room = s.height - (doors[0]?.height ?? s.height);
  if (!balcony && room < ph + 2) return [];
  return doors.map((d, i) => ({
    id: 'number-' + (i + 1),
    name: 'Bay number ' + (b.firstNumber + i),
    number: b.firstNumber + i,
    x: d.x + d.width / 2 - pw / 2,
    z: balcony ? s.eave + KIT.slab - ph : s.floor + d.height + (room - ph) / 2,
    y: balcony ? -balcony - pt : -pt,
  }));
}
const doorPart = (d: GarageDoor, doors: readonly GarageDoor[], b: Building): LayoutPart => {
  const kind = b?.door === 'panel' ? 'Up-and-over door' : 'Roller door';
  return doors.length > 1 ? { id: 'door' + d.room, name: kind + ', room ' + d.room, role: 'door' } : { id: 'door', name: kind, role: 'door' };
};
const dividerParts = (b: Building): LayoutPart[] =>
  dividers(b).map((_, i, all) => ({ id: 'divide' + (i + 1), name: 'Dividing wall' + (all.length > 1 ? ' ' + (i + 1) : ''), role: 'divider' }));
/** How high the ceiling is over a point of a storey: the floor above or the roof, under a sloped roof its underside. */
function ceilingAt(b: Building, s: Pick<Storey, 'top' | 'eave'>, shape: RoofShape, x: number, y: number) {
  if (!s.top || b.roof === 'flat') return s.eave;
  return s.eave + roofAt(shape, x, y);
}

/** The parts of the kit, without geometry: their ids, names and roles. */
// any: the building as saved, checked by validateBuilding.
// any: the building as saved; laid out with its own thicknesses.
export function buildingLayout(input: any) {
  const [t, rest] = ownThickness(input);
  return withBuilding(t, () => buildingLayoutAs(rest));
}
function buildingLayoutAs(input: any) {
  if (input?.kind === 'sections') return connectedLayout(input);
  if (input?.kind === 'footprint') return footprintLayout(input);
  if (input?.kind === 'grandstand') return { ...grandstandLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'gantry') return { ...gantryLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'pitmodule') return { ...pitModuleLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'marshalpost') return { ...marshalPostLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'flagpost') return { ...flagPostLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'billboard') return { ...billboardLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'canopy') return { ...canopyLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'stage') return { ...stageLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'switchback') return { ...switchbackLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'bench') return { ...benchLayout(input), storeys: [], doors: [] };
  if (Object.hasOwn(RALLY_KINDS, input?.kind ?? '')) return { ...RALLY_KINDS[input.kind as keyof typeof RALLY_KINDS].layout(input), storeys: [], doors: [] };
  if (input?.kind === 'tyrebridge') return { ...tyreBridgeLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'picnic') return { ...picnicLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'platform') return { ...platformLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'walkway') return { ...walkwayLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'pitbays') return { ...pitBaysLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'props') return { ...propsLayout(input), storeys: [], doors: [] };
  if (input?.kind === 'fittest') return { ...fitTestLayout(input), storeys: [], doors: [] };
  const b = asBuilt(validateBuilding(input) as never) as Building;
  const storeys = storeyStack(b);
  // Open for a track right through, the base is a plate either side of it.
  const plates = openStrips(b).length + 1;
  const parts: LayoutPart[] = [...Array.from({ length: plates }, (_, i) => ({ id: 'base' + (plates > 1 ? '-' + (i + 1) : ''), name: 'Base plate' + (plates > 1 ? ' ' + (i + 1) + ' of ' + plates : ''), role: 'buildingBase' })), ...standParts(b)];
  if (isWay(b.access)) parts.push(...wayParts(b.access, accessPlace(b, [b, ...b.upper]).rise));
  else if (b.access !== 'none') parts.push({ id: 'access', name: b.access === 'ladder' ? 'Ladder' : 'Staircase', role: 'frame' });
  const doors = garageDoors(b);
  for (const s of storeys) {
    if (s.n > 1) parts.push({ id: 'floor' + s.n, name: 'Floor of storey ' + s.n, role: 'floor' }, ...stepRoofLayout(stepRoofs(b, storeys[s.n - 2], s)), { id: 'floor' + s.n + '-frame', name: 'Floor frame, storey ' + s.n, role: 'lip' });
    for (const w of ['front', 'back', 'left', 'right'] as const) parts.push({ id: w + s.suffix, name: WALL_NAMES[w] + ' wall' + s.label, role: 'wall' });
    if (s.garage) parts.push(...dividerParts(b));
  }
  if (b.roof === 'flat') parts.push({ id: 'roof', name: 'Flat roof', role: 'roof' });
  else if (b.roof === 'vault') parts.push({ id: 'roof', name: 'Barrel vault', role: 'roof' });
  else for (const p of roofShape(b).panels) parts.push({ id: p.id, name: p.name, role: 'roof' });
  for (let k = 1; b.roof === 'sawtooth' && k < b.teeth; k++) parts.push({ id: 'light-' + k, name: 'North light ' + k, role: 'wall' });
  if (b.chimney) parts.push({ id: 'chimney', name: 'Chimney', role: 'frame' });
  if (b.chimney?.pots) parts.push({ id: 'chimney-pots', name: 'Chimney pots', role: 'frame' });
  if (b.gableFront === 'stepped') parts.push({ id: 'gable-front', name: 'Stepped gable', role: 'wall' });
  b.partitions.forEach((_, i) => parts.push({ id: 'partition-' + (i + 1), name: 'Partition ' + (i + 1), role: 'divider' }));
  b.stairs.forEach((_, i) => parts.push({ id: 'stairs-' + (i + 1), name: 'Stairs ' + (i + 1), role: 'floor' }));
  b.dormers.forEach((d, i) => {
    parts.push({ id: 'dormer-' + (i + 1), name: 'Dormer ' + (i + 1), role: 'wall' });
    if (d.sash && d.sash !== 'none') parts.push({ id: 'dormer-' + (i + 1) + '-window', name: 'Dormer ' + (i + 1) + ' window', role: 'frame' });
  });
  parts.push(...extraParts(b.extras, stairPlace(b, storeys)));
  if (b.steel) parts.push(...steelIds(b.steel, steelRoom(b, storeys, doors)));
  parts.push(...heapsOf(b).map(({ id, name }) => ({ id, name, role: 'wall' })));
  parts.push(...propPartIds(b.props));
  if (b.gutters)
    for (const p of roofShape(b).panels) {
      const side = eaveOf(p);
      parts.push({ id: 'gutter-' + side, name: 'Gutter, ' + side, role: 'frame' });
      if (b.downpipes !== 'none') parts.push({ id: 'downpipe-' + side, name: 'Downpipe, ' + side, role: 'frame' });
    }
  parts.push(...frameIds(b, storeys));
  if (b.door === 'roller' || b.door === 'panel') parts.push(...doors.map((d) => doorPart(d, doors, b)));
  for (const run of railingRuns(b, storeys)) parts.push({ id: run.id, name: run.name, role: 'frame' });
  for (const q of plaquePlaces(b, doors, storeys[0])) parts.push({ id: q.id, name: q.name, role: 'frame' });
  for (const s of storeys)
    for (const q of braceCorners(b, s, doors)) parts.push({ id: 'brace' + s.suffix + '-' + q.key, name: 'Corner brace, ' + q.name + s.label, role: 'brace' });
  for (const s of storeys)
    s.openings.forEach((o, i) => {
      const insert = insertOf(o);
      if (insert === 'sash') parts.push({ id: 'sash' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' sash' + s.label, role: 'frame' });
      else if (insert) parts.push({ id: 'frame' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' frame' + s.label, role: 'frame' });
      if (o.swing) parts.push({ id: 'leaf' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' leaf' + s.label, role: 'door' });
    });
  for (const s of storeys)
    s.openings.forEach((o, i) => {
      if (o.counter) parts.push({ id: 'counter' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' counter' + s.label, role: 'frame' });
      if (o.flap) parts.push({ id: 'flap' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' flap' + s.label, role: 'door' });
      if (o.awning) parts.push({ id: 'awning' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' awning' + s.label, role: 'door' });
      if (o.step) parts.push({ id: 'step-' + (i + 1), name: openingName(o, s.openings) + ' step', role: 'buildingBase' });
    });
  if (b.sign !== 'none') parts.push({ id: 'sign', name: b.sign === 'billboard' ? 'Billboard' : 'Sign', role: 'wall' });
  if (b.sign === 'billboard') parts.push({ id: 'sign-fin-1', name: 'Billboard fin 1', role: 'frame' }, { id: 'sign-fin-2', name: 'Billboard fin 2', role: 'frame' });
  // What is left out: the roof, or a wall and its corner braces.
  for (let i = parts.length - 1; i >= 0; i--) if (!keptPart(b, parts[i].id)) parts.splice(i, 1);
  return { building: b, storeys, parts, doors } satisfies BuildingLayout;
}

/** Whether a part of this print size fits the plate, turned if need be. */
export function fitsPlate([x, y]: readonly number[], plate: PlateSize) {
  const w = plate.width - 2 * (plate.margin ?? 0),
    d = plate.depth - 2 * (plate.margin ?? 0);
  return (x <= w && y <= d) || (x <= d && y <= w);
}

// The openings of a storey along each wall, as [from, to], frames included;
// and across the height of the wall, measured from its foot in the groove.
function wallOpenings(s: Storey, doors: readonly GarageDoor[]) {
  const along: Record<Wall, Vec2[]> = { front: [], back: [], left: [], right: [] },
    up: Record<Wall, Vec2[]> = { front: [], back: [], left: [], right: [] };
  if (s.garage)
    for (const door of doors) {
      along.front.push([door.x, door.x + door.width]);
      up.front.push([KIT.groove, KIT.groove + door.height]);
    }
  for (const o of s.openings) {
    const extra = o.frame ? KIT.trim : 0;
    along[o.wall].push([o.at - o.width / 2 - extra - sideOf(o), o.at + o.width / 2 + extra + sideOf(o)]);
    up[o.wall].push([KIT.groove + o.sill - (o.type === 'window' ? extra : 0) - underOf(o), KIT.groove + o.sill + o.height + extra + overOf(o)]);
  }
  return { along, up };
}

/** Where a steel frame cannot stand on a storey: along the depth for one that spans the width, and along the width for one that spans the depth. */
function blockedFrames(b: Building, s: Storey, doors: readonly GarageDoor[]) {
  const out: { width: Vec2[]; depth: Vec2[] } = { width: [], depth: [] };
  // The dividing walls, and the partitions that run the way a frame does.
  if (s.garage && b.rooms) for (const at of dividers(b)) out[b.rooms.along === 'depth' ? 'width' : 'depth'].push([at - KIT.wall / 2, at + KIT.wall / 2]);
  for (const q of b.partitions) {
    if (q.storey !== s.n - 1) continue;
    const h = INSIDE.thick / 2;
    if (Math.abs(q.y0 - q.y1) < 1e-9) out.width.push([q.y0 - h - s.oy, q.y0 + h - s.oy]);
    else out.depth.push([q.x0 - h - s.ox, q.x0 + h - s.ox]);
  }
  // A north light stands on the low side of each joint between two teeth, its foot below the eaves.
  if (b.roof === 'sawtooth' && s.top) {
    const deep = b.rises === 'front' || b.rises === 'back',
      run = deep ? s.depth : s.width;
    for (let k = 1; k < b.teeth; k++) {
      const at = (k * run) / b.teeth;
      out[deep ? 'width' : 'depth'].push(b.rises === 'back' || b.rises === 'right' ? [at - KIT.wall, at] : [run - at, run - at + KIT.wall]);
    }
  }
  // Doors: no column stands in one. A garage door's plate is wider than its opening.
  if (s.garage) for (const d of doors) out.depth.push([d.x - KIT.margin, d.x + d.width + KIT.margin]);
  for (const o of s.openings) {
    if (o.type === 'window') continue;
    const L = wallLength(s, o.wall),
      at = o.wall === 'back' || o.wall === 'left' ? L - o.at : o.at;
    out[o.wall === 'left' || o.wall === 'right' ? 'width' : 'depth'].push([at - o.width / 2, at + o.width / 2]);
  }
  // Props in the way of a column, just inside the walls.
  const near = KIT.wall + b.play + 12 * detailScale();
  for (const p of b.props) {
    if (p.storey !== s.n - 1) continue;
    const [fw, fd] = propFootprint(p.type, p.rotation),
      x = p.x - s.ox,
      y = p.y - s.oy;
    if (x < near || x + fw > s.width - near) out.width.push([y, y + fd]);
    if (y < near || y + fd > s.depth - near) out.depth.push([x, x + fw]);
  }
  return out;
}
/** The building as its steelwork stands in it: the storeys, their ceilings, and what is in the way on each wall. */
function steelRoom(b: Building, storeys: readonly Storey[], doors: readonly GarageDoor[]): SteelRoom {
  const shape = roofShape(b);
  const byWidth = (yes: boolean) => (yes ? 'width' : 'depth');
  // A frame spans the way the roof falls; under a sawtooth along its teeth, under a flat or a hip roof the shorter way.
  const falls = b.rooms
    ? byWidth(b.rooms.along === 'depth')
    : b.roof === 'slope' || b.roof === 'sawtooth'
      ? byWidth((b.rises === 'left' || b.rises === 'right') === (b.roof === 'slope'))
      : b.roof === 'gable' || b.roof === 'gambrel' || b.roof === 'vault'
        ? byWidth(b.ridge === 'depth')
        : byWidth(b.width <= b.depth);
  const block = KIT.tabIn + KIT.tabThick + 0.4;
  return {
    falls,
    wall: KIT.wall + b.play,
    lip: { deep: KIT.lipDepth, in: Math.max(KIT.lip, block) },
    corner: Math.max(KIT.braceLeg, block + 0.5),
    leaveOut: b.leaveOut ?? [],
    // Under a sawtooth the frames stay level, clear of its north lights.
    ceiling: (s, x, y) => (b.roof === 'sawtooth' ? s.eave : ceilingAt(b, { top: s.n === storeys.length, eave: s.eave }, shape, x, y)),
    storeys: storeys.map((s): SteelStorey => {
      const { along } = wallOpenings(s, doors);
      // Lettering, and the way up against its wall, take their places too.
      for (const l of s.lettering) along[l.wall as Wall].push([l.at - textWidth(l.text, l.height) / 2 - 1, l.at + textWidth(l.text, l.height) / 2 + 1]);
      // On the plan, from the left and from the front: seen from outside, the back and the left wall run the other way.
      const flip = (w: Wall, list: Vec2[]) => (w === 'back' || w === 'left' ? list.map(([a, c]): Vec2 => [wallLength(s, w) - c, wallLength(s, w) - a]) : list);
      return {
        n: s.n, ox: s.ox, oy: s.oy, width: s.width, depth: s.depth, floor: s.floor, eave: s.eave, label: s.label,
        bareOutside: s.open || s.lean > 0 || s.wallStyle !== 'solid' || b.container !== 'none',
        taken: { front: flip('front', along.front), back: flip('back', along.back), left: flip('left', along.left), right: flip('right', along.right) },
        blocked: blockedFrames(b, s, doors),
      };
    }),
  };
}
// How far the band round the floor under storey u reaches out: none on one with a balcony, or over walls that lean out or a container's.
const bandOf = (b: Pick<Building, 'bands' | 'container'>, u: Pick<UpperStorey, 'balcony'>, under: Pick<StoreySettings, 'lean'>) => (b.bands && !u.balcony && !under.lean && b.container === 'none' ? DETAIL.band : 0);
// A partition stands on its floor up to under the frame of the ceiling.
const partitionHeight = (s: Pick<Storey, 'height'>) => s.height - KIT.lipDepth - INSIDE.under;

/**
 * Where a building is cut to fit a plate: for each part that is too long,
 * its cuts and the range each may move in. Without a plate, nothing is cut.
 */
// any: the building as saved, checked by validateBuilding.
// any: the building as saved; cut with its own thicknesses.
export function buildingCuts(input: any, plate: PlateSize): Record<string, CutPlan> {
  const [t, rest] = ownThickness(input);
  return withBuilding(t, () => buildingCutsAs(rest, plate));
}
function buildingCutsAs(input: any, plate: PlateSize): Record<string, CutPlan> {
  if (input?.kind === 'sections') return {};
  if (input?.kind === 'footprint') return {};
  // A grandstand comes in sections already, each no longer than set; a pit building in bays; a marshal post is small.
  if (['grandstand', 'gantry', 'pitmodule', 'marshalpost', 'flagpost', 'billboard', 'switchback', 'bench', 'tyrebridge', 'picnic', 'platform', 'walkway', 'pitbays', 'props', 'fittest', 'canopy', 'stage', ...Object.keys(RALLY_KINDS)].includes(input?.kind)) return {};
  const { building: b, storeys, doors } = buildingLayout(input) as BuildingLayout;
  const shape = roofShape(b);
  const rise = shape.rise;
  const walls: CutWall[] = [];
  // A dividing wall: as long as the building is across it, as tall as the ceiling over it.
  const ground = storeys[0];
  dividers(b).forEach((at, i) => {
    // There are dividing walls: there are rooms.
    const across = b.rooms!.along === 'width',
      L = across ? b.depth : b.width;
    let high = 0;
    for (let k = 0; k <= 40; k++) {
      const u = (k / 40) * L;
      high = Math.max(high, ceilingAt(b, ground, shape, across ? at : u, across ? u : at) - ground.floor);
    }
    walls.push({ key: 'divide' + (i + 1), length: L, height: high + KIT.groove, keepOut: [], keepOutUp: [[-1, KIT.groove + JOINT.edge]] });
  });
  for (const s of storeys) {
    const { along, up } = wallOpenings(s, doors);
    for (const w of ['front', 'back', 'left', 'right'] as const) {
      // A brick or block wall is cut along its joints: the seam steps half a brick either way.
      const tex = textureOf(s, w);
      const step = ['brick', 'block'].includes(tex) ? (DRAWN[tex as 'brick' | 'block'].length * b.textureScale) / 200 : 0;
      const aside = JOINT.aside + step;
      // Across the height a brick seam moves onto the nearest course line: up to half a course.
      const asideUp = JOINT.aside + (step ? (DRAWN[tex as 'brick' | 'block'].course * b.textureScale) / 200 : 0);
      // A wall prints as tall as it stands, its foot in the groove included.
      // Under a sloped roof, up to where it is highest along the outside of the wall.
      let high = s.height;
      if (s.top && b.roof !== 'flat') {
        const L = w === 'front' || w === 'back' ? s.width : s.depth;
        let most = 0;
        for (let k = 0; k <= 80; k++) {
          const u = (k / 80) * L;
          const [x, y] = { front: [u, 0], back: [u, s.depth], left: [0, u], right: [s.width, u] }[w];
          most = Math.max(most, roofAt(shape, x, y));
        }
        // A sawtooth peaks just short of where the next tooth starts.
        high += b.roof === 'sawtooth' && most > 0 ? rise : Math.min(most, rise);
      }
      // Walls that lean out are longer at the top by (1 + f), and slant: their top as far out as it is from the middle × f.
      const { f } = leanGrow(s);
      const out = ((w === 'front' || w === 'back' ? s.depth : s.width) / 2) * f;
      walls.push({
        key: w + s.suffix,
        length: wallLength(s, w),
        padding: b.container === 'none' ? 0 : 4, // corner posts extend 2 mm beyond each end
        scale: 1 + f,
        height: Math.hypot(high, out) + KIT.groove,
        stands: high + KIT.groove,
        // A cut may run through an opening, not along its side; across the
        // height, not along its top or bottom, nor through the foot of the wall.
        // Beside a passage, not through its arch, unless that is most of a plate wide.
        keepOut: [...along[w].flatMap(([a, c]): Vec2[] => [[a - aside, a + aside], [c - aside, c + aside]]), ...s.openings.flatMap((o): Vec2[] => { const h = o.width / 2 + (o.edge ?? 0) + aside; return (o.mouth || isHole(o)) && o.wall === w && h < 65 ? [[o.at - h, o.at + h]] : []; }),
          // The narrow piece of wall between two places for cars is too narrow for a joint: through the opening instead.
          ...s.openings.flatMap((o): Vec2[] => (o.by && !isHole(o) && o.wall === w ? [[o.at - o.width / 2 - KIT.frame, o.at - o.width / 2 + aside], [o.at + o.width / 2 - aside, o.at + o.width / 2 + KIT.frame]] : []))],
        keepOutUp: [...s.openings.flatMap((o): Vec2[] => (isHole(o) && o.wall === w ? [[KIT.groove + o.sill - (o.edge ?? 0) - asideUp, KIT.groove + o.sill + o.height + (o.edge ?? 0) + asideUp]] : [])), [-1, KIT.groove + JOINT.edge], ...up[w].flatMap(([a, c]): Vec2[] => [[a - asideUp, a + asideUp], [c - asideUp, c + asideUp]])],
      });
    }
  }
  // A partition: as long as it is, as tall as it stands on its floor; a cut keeps off the sides and the top of its doorway.
  b.partitions.forEach((q, i) => {
    const s = storeys[q.storey],
      d = q.door,
      aside = JOINT.aside;
    walls.push({
      key: 'partition' + (i + 1),
      length: Math.hypot(q.x1 - q.x0, q.y1 - q.y0),
      height: partitionHeight(s),
      keepOut: d ? [[d.at - d.width / 2 - aside, d.at - d.width / 2 + aside], [d.at + d.width / 2 - aside, d.at + d.width / 2 + aside]] : [],
      keepOutUp: d ? [[d.height - aside, d.height + aside]] : [],
    });
  });
  // There is always the ground floor.
  const top = storeys.at(-1)!;
  const ov = [b.overhangLeft + b.overhangRight, b.overhangFront + b.overhangBack];
  const slope = Math.hypot(1, shape.t);
  // A two-sided roof is cut along its ridge only; a slope prints longer than its plan.
  const roofExtent: Vec2 = [top.width + ov[0], top.depth + ov[1]];
  let scale: Vec2 = [1, 1];
  if (b.roof === 'slope') scale = b.rises === 'left' || b.rises === 'right' ? [slope, 1] : [1, slope];
  if (b.roof === 'gable' || b.roof === 'gambrel') roofExtent[b.ridge === 'depth' ? 0 : 1] = 0;
  // A hip roof's panels are not cut: the building is checked to be small enough.
  // A vault is cut across its axis by itself, each piece standing on its end.
  if (b.roof === 'hip' || b.roof === 'mansard' || b.roof === 'vault') roofExtent.fill(0);
  // A sawtooth's panels and north lights are cut along their length only.
  if (b.roof === 'sawtooth') roofExtent[['front', 'back'].includes(b.rises) ? 1 : 0] = 0;
  // On walls that lean out the roof and its frame are as wide as the tops of the walls.
  const { f: topGrow } = leanGrow(top);
  scale = scale.map((v) => v * (1 + topGrow)) as Vec2;
  return planCuts(b, plate, {
    walls,
    flats: [
      { name: 'base', extent: [b.width + 2 * KIT.ledge, b.depth + 2 * KIT.ledge], scale: [1, 1], keepOut: baseKeepOut(b) },
      // A floor covers the storey below it.
      ...storeys.slice(1).map((s, i): CutFlat => {
        const u = b.upper[i],
          side = u.balconyAll ? u.balcony : bandOf(b, u, storeys[i]),
          front = u.balcony || side,
          { f } = leanGrow(storeys[i]);
        return { name: 'floor' + s.n, extent: [storeys[i].width * (1 + f) + 2 * side, storeys[i].depth * (1 + f) + front + side], scale: [1, 1] };
      }),
      { name: 'roof', extent: roofExtent, scale, rather: besideLights(b), ...(roofVents(b).length && { keepOut: [roofVents(b).map((v): Vec2 => [v.x - v.width / 2 - 8 + b.overhangLeft, v.x + v.width / 2 + 8 + b.overhangLeft]), roofVents(b).map((v): Vec2 => [v.y - v.depth / 2 - 8 + b.overhangFront, v.y + v.depth / 2 + 8 + b.overhangFront])] as [Vec2[], Vec2[]] }) },
    ],
  });
}

/** Along the sides of the rooflights and the glass in the roof: a cut there would leave a strip too narrow to print. Through one is fine. */
const besideLights = (b: Building): [Vec2[], Vec2[]] => {
  const lights = [...b.rooflights, ...glassOf(b)] as Rooflight[],
    sides = (at: number, size: number) => [at - size / 2, at + size / 2].map((v): Vec2 => [v - 2.5, v + 2.5]);
  return [lights.flatMap((l) => sides(l.x + b.overhangLeft, l.width)), lights.flatMap((l) => sides(l.y + b.overhangFront, l.depth))];
};
// Beside a track right through the base no cut runs along it: a joint's tab would hang in the air.
const baseKeepOut = (b: Building): [Vec2[], Vec2[]] => {
  const at = (side: boolean) => openStrips(b).filter((q) => q.side === side).flatMap(({ box: q }): Vec2[] => { const [a, c] = side ? [q[1], q[3]] : [q[0], q[2]], m = KIT.ledge; return [[a + m - JOINT.length - 3, a + m + 2], [c + m - JOINT.length - 1, c + m + 3]]; });
  // Nor through a hole for a cable, nor close beside one.
  const holes = (axis: 'x' | 'y') => floorHoles(b).map((h): Vec2 => [h[axis] - h.r - 8 + KIT.ledge, h[axis] + h.r + 8 + KIT.ledge]);
  return [[...at(false), ...holes('x')], [...at(true), ...holes('y')]];
};
/** What a vault's arch is: see roofShape. */
type Vault = NonNullable<RoofShape['vault']>;
/** The overhangs of the roof past each wall. */
type Overhangs = Record<Wall, number>;
/** A box from its corners, as buildGarage makes it. */
/** An opening, as cutWall needs it: where it is in which wall. */
interface CutOpening {
  wall: string;
  at: number;
  width: number;
  sill: number;
  height: number;
}
/** A storey, a dividing wall or a partition as cutWall cuts it. */
type CutStorey = Pick<Storey, 'garage' | 'width' | 'depth' | 'wallTexture' | 'wallTextures' | 'lowerTexture' | 'lowerHeight' | 'patches'> & { openings: readonly CutOpening[] };

// any: the building as saved, checked by validateBuilding.
// any: the building as saved; built with its own thicknesses.
export function buildGarage(wasm: Wasm, input: any, plate: PlateSize | null = null) {
  const [t, rest] = ownThickness(input);
  const parts = withBuilding(t, () => buildGarageAs(wasm, rest, plate)) as { name: string; solid: Manifold }[];
  // A part too small for what is cut out of it comes out as nothing: said so, not left out of the kit.
  const empty = parts.find((p) => p.solid.isEmpty());
  if (empty) {
    for (const p of parts) p.solid.delete();
    throw Error(empty.name + ' comes out empty at these sizes: make it larger, or what is cut into it smaller.');
  }
  if (input?.joined?.length && (input.kind ?? 'garage') === 'garage') trimJoined(parts as KitPart[], validateBuilding(input) as Building);
  if (input?.backdrop && (input.kind ?? 'garage') === 'garage') withBuilding(t, () => { const b = validateBuilding(rest) as Building; setAgainst(wasm, parts as KitPart[], b, storeyStack(b), KIT.wall); });
  const gone = parts.find((p) => p.solid.isEmpty());
  if (gone) {
    for (const p of parts) p.solid.delete();
    throw Error(gone.name + ' stands wholly past the side against the ' + (input?.backdrop ? 'backdrop' : 'neighbour') + ': move it, or take it off.');
  }
  if (input?.edgeRound > 0 && [undefined, 'garage', 'footprint', 'sections'].includes(input.kind)) {
    try {
      roundRims(wasm, parts as KitPart[], input.edgeRound);
    } catch (e) {
      for (const p of parts) p.solid.delete();
      throw e;
    }
  }
  markFrames(input ?? {}, parts as KitPart[]);
  return parts as ReturnType<typeof buildGarageAs>;
}
function buildGarageAs(wasm: Wasm, input: any, plate: PlateSize | null = null) {
  if (input?.kind === 'sections') return buildConnected(wasm, input, plate);
  if (input?.kind === 'footprint') return buildFootprint(wasm, input, plate);
  if (input?.kind === 'grandstand') return buildGrandstand(wasm, input);
  if (input?.kind === 'gantry') return buildGantry(wasm, input, plate);
  if (input?.kind === 'pitmodule') return buildPitModule(wasm, input);
  if (input?.kind === 'marshalpost') return buildMarshalPost(wasm, input);
  if (input?.kind === 'flagpost') return buildFlagPost(wasm, input);
  if (input?.kind === 'billboard') return buildBillboard(wasm, input);
  if (input?.kind === 'canopy') return buildCanopy(wasm, input);
  if (input?.kind === 'stage') return buildStage(wasm, input);
  if (input?.kind === 'switchback') return buildSwitchback(wasm, input);
  if (input?.kind === 'bench') return buildBench(wasm, input);
  if (Object.hasOwn(RALLY_KINDS, input?.kind ?? '')) return RALLY_KINDS[input.kind as keyof typeof RALLY_KINDS].build(wasm, input, plate);
  if (input?.kind === 'tyrebridge') return buildTyreBridge(wasm, input);
  if (input?.kind === 'picnic') return buildPicnic(wasm, input);
  if (input?.kind === 'platform') return buildPlatform(wasm, input);
  if (input?.kind === 'walkway') return buildWalkway(wasm, input);
  if (input?.kind === 'pitbays') return buildPitBays(wasm, input);
  if (input?.kind === 'props') return buildPropsKit(wasm, input);
  if (input?.kind === 'fittest') return buildFitTest(wasm, input);
  const { Manifold, CrossSection } = wasm;
  const { building: b, storeys, doors } = buildingLayout(input) as BuildingLayout;
  const { wall: t, groove: g, ledge: m, shell, deck, roof: rt } = KIT;
  const c = b.play;
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
    own(Manifold.cube([Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)]).translate([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)]));
  const minus = (a: Manifold, ...cuts: Manifold[]) => (cuts.length ? own(a.subtract(own(Manifold.union(cuts)))) : a);
  const trim = (s: Manifold, n: Vec3, offset: number) => own(s.trimByPlane(n, offset));
  const { sweep } = kitShapes(wasm, own);
  // The floor inside walls standing in a groove: a rectangle [x0, y0, x1, y1] on
  // the plan, less any strips where a dividing wall stands, its texture cut into its top;
  // a room with a floor of its own is left out of it, and finished by itself. The plan
  // has its corner at the storey's own, or at the ground floor's for `from` [0, 0].
  const rectCs = ([x0, y0, x1, y1]: readonly number[]) => own(new CrossSection([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive'));
  const floored = (solid: Manifold, inside: readonly number[], strips: (readonly number[])[], zTop: number, on: Storey, from: Readonly<Vec2>, under: Parameters<typeof floorFinish>[8]) => {
    const others = Object.values(on.floorTextures).some((t) => t !== on.floorTexture)
      ? floorRooms(b, on.n - 1).filter((r) => (on.floorTextures[r.n] ?? on.floorTexture) !== on.floorTexture)
      : [];
    if (on.floorTexture !== 'plain') {
      // The rest stops at the far side of a partition: nothing is cut under a wall between two floors.
      const past = INSIDE.thick,
        out = [...strips, ...others.flatMap((r) => r.rects.map(([x0, y0, x1, y1]) => [x0 - from[0] - past, y0 - from[1] - past, x1 - from[0] + past, y1 - from[1] + past]))];
      let area = rectCs(inside);
      if (out.length) area = own(area.subtract(own(CrossSection.union(out.map(rectCs)))));
      if (!area.isEmpty()) solid = floorFinish(wasm, own, solid, area, zTop, b, on.floorTexture, 1, under);
    }
    for (const r of others) {
      const area = own(CrossSection.union(r.rects.map(([x0, y0, x1, y1]) => rectCs([x0 - from[0], y0 - from[1], x1 - from[0], y1 - from[1]]))));
      solid = floorFinish(wasm, own, solid, area, zTop, b, on.floorTextures[r.n], 10 + r.n, under);
    }
    return solid;
  };
  // A part after its texture is cut: where a grain line meets a joint or a
  // step it can leave a speck of nothing loose. Only the part itself is kept.
  const whole = (solid: Manifold) => {
    const bodies = solid.decompose();
    if (bodies.length === 1) {
      bodies[0].delete();
      return solid;
    }
    const kept = bodies.filter((body) => body.volume() > 1);
    for (const body of bodies) if (!kept.includes(body)) body.delete();
    kept.forEach(own);
    return kept.length === 1 ? kept[0] : own(Manifold.union(kept));
  };
  const shape = roofShape(b);
  // A vault's arch as a solid: a cylinder of radius r about its axis, the top storey W wide, its eaves at z1.
  const vaultDrum = ({ along, c: half, below }: Vault, _W: number, z1: number, r: number) => {
    const drum = own(Manifold.cylinder(4000, r, r, 256));
    return along ? own(own(drum.rotate([-90, 0, 0])).translate([half, -2000, z1 - below])) : own(own(drum.rotate([0, 90, 0])).translate([-2000, half, z1 - below]));
  };
  /**
   * Where a panel is kept against the others. Between two panels of a
   * gambrel or a mansard the joint is mitred: the plane through the line
   * where their undersides meet and the line where their tops meet, so a
   * steep panel and a shallow one each end square enough to print. Others
   * keep the half-planes of their roof.
   */
  function keepsOf(p: RoofPanel, z1: number): Keep[] {
    if (!shape.mitred) return p.keeps ?? [];
    const plane = (q: RoofPanel) => [q.t * q.dir[0], q.t * q.dir[1], z1 - q.t * q.s0];
    const thick = (q: RoofPanel) => rt * Math.hypot(q.t, 1);
    const [ap, bp, cp] = plane(p),
      hp = thick(p);
    const out: Keep[] = [];
    for (const q of shape.panels) {
      if (q === p) continue;
      const [aq, bq, cq] = plane(q),
        hq = thick(q);
      // hq (z - plane p) - hp (z - plane q) >= 0 on p's side.
      const n = [-hq * ap + hp * aq, -hq * bp + hp * bq, hq - hp],
        len = Math.hypot(...n);
      if (len < 1e-9) continue;
      out.push([n.map((v) => v / len) as Vec3, (hq * cp - hp * cq) / len]);
    }
    return out;
  }
  // The part of a solid between d0 and d1 along a sawtooth's slopes (null: no end).
  const sawStrip = (solid: Manifold, { dir: [dx, dy], s0 }: { dir: Vec2; s0: number }, d0: number | null, d1: number | null) => {
    let q = solid;
    if (d0 !== null) q = trim(q, [dx, dy, 0], s0 + d0);
    if (d1 !== null) q = trim(q, [-dx, -dy, 0], -(s0 + d1));
    return q;
  };
  /**
   * A sawtooth's north lights: between one tooth and the next a glazed wall
   * as long as the building is across, standing on the walls at its ends,
   * its foot a roof's thickness under the eaves, the next tooth's low edge
   * against it and the high edge of its own tooth on top. A row of panes
   * through it above the next tooth. It prints flat, its glazed face up.
   */
  function northLights(W: number, D: number, z1: number, apart: Vec3) {
    // Only under a sawtooth.
    const { dir: [dx, dy], s0, n, w } = shape.saw!,
      T = shape.t,
      len = Math.hypot(T, 1);
    const along = dx !== 0; // the slopes run along x, the lights across y
    const L = along ? D : W;
    const at = (d: number) => (dx || dy) * (d + s0);
    const out: KitPart[] = [];
    for (let k = 1; k < n; k++) {
      const [p0, p1] = [at(k * w - t), at(k * w)].sort((a, e) => a - e);
      let light = along ? box(p0, 0, z1 - rt, p1, L, z1 + shape.rise + 1) : box(0, p0, z1 - rt, L, p1, z1 + shape.rise + 1);
      // Under the tooth before it.
      light = trim(light, [T * dx, T * dy, -1], -(z1 - T * (s0 + (k - 1) * w)) / len);
      // The panes: over the next tooth's edge, under the sloping top, clear of the walls at its ends.
      const { pane, bar, edge } = SAWTOOTH;
      const v0 = z1 + rt * len + edge,
        v1 = z1 + shape.rise - t * T - edge,
        u0 = t + c + edge,
        u1 = L - t - c - edge;
      const m = Math.max(1, Math.floor((u1 - u0 + bar) / (pane + bar))),
        pw = (u1 - u0 - (m - 1) * bar) / m;
      const holes: Manifold[] = [];
      // A low tooth has no room for panes: its north light stays closed.
      if (v1 - v0 >= LEAST && pw >= LEAST)
        for (let i = 0; i < m; i++) {
          const a = u0 + i * (pw + bar);
          holes.push(along ? box(p0 - 1, a, v0, p1 + 1, a + pw, v1) : box(a, p0 - 1, v0, a + pw, p1 + 1, v1));
        }
      light = minus(light, ...holes);
      out.push({ id: 'light-' + k, name: 'North light ' + k, role: 'wall', solid: light, outward: [dx, dy, 0], apart: add3(apart, [dx * k * APART.ridge, dy * k * APART.ridge, -APART.roof / 2]) });
    }
    return out;
  }
  /**
   * A barrel vault: the arch as thick as a roof, its eaves past the side
   * walls, flat where it bears on their tops; the end walls rise into it. It
   * prints standing on its end, every face upright; cut across its axis where
   * it is longer than the plate is wide, the pieces glued end to end. A
   * corrugated vault has grooves round it.
   */
  function barrelVault(W: number, D: number, z1: number, ov: Overhangs, apart: Vec3) {
    const { CrossSection } = wasm;
    // Only for a vault.
    const { along, span, c: half, R, below } = shape.vault!;
    const zc = z1 - below;
    const [a0, a1] = along ? [-ov.left, W + ov.right] : [-ov.front, D + ov.back];
    const [l0, l1] = along ? [-ov.front, D + ov.back] : [-ov.left, W + ov.right];
    const circle = (r: number) => own(CrossSection.circle(r, 256).translate([half, zc]));
    const rect = (u0: number, v0: number, u1: number, v1: number) => own(new CrossSection([[[u0, v0], [u1, v0], [u1, v1], [u0, v1]]], 'Positive'));
    const top = z1 + shape.rise + rt + 1;
    let profile = own(own(circle(R + rt).subtract(circle(R))).intersect(rect(a0, Math.max(zc, z1 - 40), a1, top)));
    // Below the eaves the arch is only past the walls: its many-sided circle,
    // a hair inside the true one, would otherwise cut into the tops of the walls it bears on.
    profile = own(profile.subtract(rect(0, z1 - 41, span, z1)));
    const bear = own(own(rect(0, z1, t + c, top).add(rect(span - t - c, z1, span, top))).intersect(circle(R + 0.01)));
    profile = own(profile.add(bear));
    const length = l1 - l0;
    let solid = own(profile.extrude(length));
    if (b.roofTexture === 'metal') {
      const k = b.textureScale / 100,
        pitch = DRAWN.metal.pitch * k,
        depth = Math.min(b.textureDepth, rt - 1.2);
      // Each groove a V round the arch, its sides steeper than 45° as the vault stands to print.
      const r0 = R + rt - depth,
        r1 = R + rt + 1,
        reach = 1.25 * (r1 - r0);
      const vee = own(new CrossSection([[[r1, -reach], [r1, reach], [r0, 0]]], 'Positive'));
      const ring = own(Manifold.revolve(vee, 256));
      const grooves: Manifold[] = [];
      for (let e = pitch / 2; e < length - pitch / 4; e += pitch) grooves.push(own(ring.translate([half, zc, e])));
      const cut = grooves.filter((q) => !q.isEmpty());
      if (cut.length) solid = whole(own(solid.subtract(own(Manifold.union(cut)))));
    }
    // Across the axis into pieces no longer than the plate is wide.
    const room = plate ? plateRoom(plate).short : Infinity;
    const pieces = Math.max(1, Math.ceil(length / room - 1e-9));
    const parts: KitPart[] = [];
    for (let i = 0; i < pieces; i++) {
      let piece = solid;
      if (i) piece = trim(piece, [0, 0, 1], (i * length) / pieces);
      if (i < pieces - 1) piece = trim(piece, [0, 0, -1], -((i + 1) * length) / pieces);
      // Into place: across the span u, up v, along the axis e.
      const placed = own(piece.transform(along ? [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, l1, 0, 1] : [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, l0, 0, 0, 1]));
      const id = 'roof' + (pieces > 1 ? '-' + (i + 1) : ''),
        name = 'Barrel vault' + (pieces > 1 ? ' ' + (i + 1) + ' of ' + pieces : '');
      parts.push({ id, name, role: 'roof', solid: placed, lie: along ? [90, 0, 0] : [0, 90, 0], apart: add3(apart, along ? [0, (i - (pieces - 1) / 2) * APART.piece, 0] : [(i - (pieces - 1) / 2) * APART.piece, 0, 0]) });
    }
    return parts;
  }
  /** How high the top of the roof is over the eaves at a point of the top storey. */
  const roofTopAt = (x: number, y: number) => {
    if (b.roof === 'flat') return rt;
    if (shape.vault) {
      const { along, c: half, R, below } = shape.vault;
      const u = (along ? x : y) - half;
      return Math.abs(u) >= R + rt ? 0 : Math.sqrt((R + rt) ** 2 - u * u) - below;
    }
    if (shape.saw) return roofAt(shape, x, y) + rt * Math.hypot(shape.t, 1);
    // The lowest of the panels' tops, each as thick as the roof square to it.
    return Math.min(...shape.panels.map((p) => p.t * (p.dir[0] * x + p.dir[1] * y - p.s0) + rt * Math.hypot(p.t, 1)));
  };
  /**
   * A dormer: a front wall with a window, two cheeks and a two-sided roof
   * over them, one hollow piece standing on the roof, open underneath over
   * an opening in the panel; going back, its cheeks and roof end on the roof.
   * It prints standing on its front, so every face is upright or faces up.
   */
  function dormerPart(d: Dormer, i: number, z1: number, apart: Vec3): KitPart[] {
    const F = FITTINGS;
    // On a sloped panel: checked by validateBuilding.
    const g = dormerShape(shape, d)!;
    const { p, A, df, ac, k, hw } = g;
    const [dx, dy] = p.dir,
      T = p.t,
      len = Math.hypot(T, 1);
    const top = (dd: number) => z1 + T * dd + rt * len; // the top of the roof, d along the slope
    const zf = top(df),
      ze = zf + g.eave;
    const slab = (a0: number, d0: number, a1: number, d1: number, za: number, zb: number) => {
      const r = g.plan(a0, d0, a1, d1);
      return box(r[0], r[1], za, r[2], r[3], zb);
    };
    const norm = (n: number[], off: number): Keep => {
      const l = Math.hypot(...n);
      return [n.map((v) => v / l) as Vec3, off / l];
    };
    // Above the top of the roof, by `by`.
    const above = (by: number) => norm([-T * dx, -T * dy, 1], z1 - T * p.s0 + rt * len + by);
    // Under its two-sided roof: eave at e, the planes sloping down from the middle.
    const under = (e: number) => [norm([-k * A[0], -k * A[1], -1], -(e + k * hw) - k * ac), norm([k * A[0], k * A[1], -1], -(e + k * hw) + k * ac)];
    const zTop = ze + k * hw + 1;
    let outer = slab(ac - hw, df, ac + hw, g.back + 2, zf - 40, zTop);
    for (const [n, off] of [above(0), ...under(ze)]) outer = trim(outer, n, off);
    const roofIn = F.dormerRoof * Math.hypot(k, 1);
    let inner = slab(ac - hw + t, df + t, ac + hw - t, g.back + 10, zf - 60, zTop);
    for (const [n, off] of [above(-5), ...under(ze - roofIn)]) inner = trim(inner, n, off);
    // The window in its front, over the roof and under the ceiling at the cheeks.
    const ww = d.width - 2 * t - 2 * F.dormerSill,
      w0 = zf + F.dormerSill + 1,
      w1 = Math.min(ze - F.dormerSill, ze - roofIn + k * t - 1);
    const pane = slab(ac - ww / 2, df - 1, ac + ww / 2, df + t + 1, w0, w1);
    // With a window of its own the front and the cheeks are joinery, painted as trim, under a roof of the roof's colour.
    if (d.sash) {
      let body = outer;
      for (const [n, off] of under(ze - roofIn)) body = trim(body, n, off);
      outer = own(outer.subtract(body).add(painted(own, body, 'trim')));
    }
    const solid = whole(minus(outer, inner, ...(w1 - w0 > 2 ? [pane] : [])));
    const out: KitPart[] = [{ id: 'dormer-' + (i + 1), name: 'Dormer ' + (i + 1), role: 'wall', solid, outward: [dx, dy, 0], apart: add3(apart, [-dx * 12, -dy * 12, 15]) }];
    // Its window: a flat insert, pushed in from behind, its back flush with the inside of the front.
    const win = d.sash && d.sash !== 'none' ? dormerWindow(d) : null;
    if (win) {
      const layers = sashLayers(wasm, own, win, { u: -ac, z0: w0, wall: t }).map((q) => sweep(q.section, [-A[0], -A[1], 0], [0, 0, 1], [dx * (df + p.s0), dy * (df + p.s0), 0], [dx, dy, 0], t - q.high, t));
      out.push({ id: 'dormer-' + (i + 1) + '-window', name: 'Dormer ' + (i + 1) + ' window', role: 'frame', solid: whole(own(Manifold.union(layers))), outward: [-dx, -dy, 0], apart: add3(apart, [-dx * 24, -dy * 24, 15]) });
    }
    return out;
  }
  /** Everything up to the top of the roof, for a fitting to stand on it. */
  function roofBody(W: number, D: number, z1: number, ov: Overhangs) {
    const big = () => box(-ov.left - 60, -ov.front - 60, z1 - 300, W + ov.right + 60, D + ov.back + 60, z1 + shape.rise + 300);
    if (b.roof === 'flat') return trim(big(), [0, 0, -1], -(z1 + rt));
    if (shape.vault) return own(Manifold.union([trim(big(), [0, 0, -1], -z1), vaultDrum(shape.vault, W, z1, shape.vault.R + rt)]));
    return own(
      Manifold.union(
        shape.panels.map((p) => {
          const [dx, dy] = p.dir;
          const len = Math.hypot(p.t, 1);
          let q = trim(big(), [p.t * dx, p.t * dy, -1], -(z1 - p.t * p.s0 + rt * len) / len);
          for (const [n, off] of keepsOf(p, z1)) q = trim(q, n, off);
          return q;
        }),
      ),
    );
  }
  /**
   * The rooflights on a panel (null: the flat roof): a hole square through
   * it, a frame standing round it on its top. Each is a hole in the plan,
   * through the panel at right angles to it, so its sides stand upright as
   * the panel prints.
   */
  function withRooflights(panel: Manifold, p: RoofPanel | null, z1: number) {
    const F = FITTINGS;
    const mine = [...b.rooflights, ...glassOf(b)].filter((l: Rooflight) => (p ? roofPanelAt(shape, l.x, l.y) === p : true));
    // Each dormer is on a sloped panel: checked by validateBuilding.
    const dormers = p ? b.dormers.map((d) => dormerShape(shape, d)!).filter((g) => g.p === p) : [];
    const vents = roofVents(b).filter((v) => (p ? roofPanelAt(shape, v.x, v.y) === p : true));
    if (!mine.length && !dormers.length && !vents.length) return panel;
    const T = p ? p.t : 0,
      [dx, dy] = p ? p.dir : [0, 0],
      s0 = p ? p.s0 : 0;
    const len = Math.hypot(T, 1),
      N = [(-T * dx) / len, (-T * dy) / len, 1 / len];
    const under = (x: number, y: number) => z1 + T * (dx * x + dy * y - s0);
    const prism = ([x0, y0, x1, y1]: readonly number[], from: number, to: number) =>
      own(Manifold.hull([[x0, y0], [x1, y0], [x0, y1], [x1, y1]].flatMap(([x, y]) => [from, to].map((k): Vec3 => [x + N[0] * k, y + N[1] * k, under(x, y) + N[2] * k]))));
    const frames: Manifold[] = [],
      holes: Manifold[] = [];
    for (const l of mine) {
      const r = [l.x - l.width / 2, l.y - l.depth / 2, l.x + l.width / 2, l.y + l.depth / 2];
      const f = F.lightFrame;
      // Its panes between the bars, which reach up from the underside of the roof, on the plate as it prints.
      const n = l.bars ?? 0, step = (l.width + F.lightBar) / (n + 1);
      for (let k = 0; k <= n; k++) holes.push(prism([r[0] + k * step, r[1], r[0] + (k + 1) * step - F.lightBar, r[3]], -1, rt + F.lightUp + 1));
      // Its foot down through any tiles or corrugations, filling their joints under it.
      const sink = roofSink(b, b.roofTexture, rt, 0.2);
      frames.push(prism([r[0] - f, r[1] - f, r[2] + f, r[3] + f], rt - sink, rt + F.lightUp));
    }
    // Air slots, a raised rim round them.
    for (const v of vents) {
      for (const [[a0, c0], [a1, c1]] of v.slots) holes.push(prism([a0, c0, a1, c1], -1, rt + (v.rim ? v.rim.out : 0) + 1));
      if (!v.rim) continue;
      const [w, d, r, sink] = [v.width / 2, v.depth / 2, v.rim.wide, roofSink(b, b.roofTexture, rt, 0.2)], plate = (by: number, from: number, to: number) => prism([v.x - w - by, v.y - d - by, v.x + w + by, v.y + d + by], from, to);
      // Smooth between the slots, whatever the tiles round them.
      frames.push(plate(0.01, rt - sink, rt), painted(own, minus(plate(r, rt - sink, rt + v.rim.out), plate(0, -1, rt + v.rim.out + 1)), 'trim'));
    }
    // Under a dormer, an opening as wide as the inside of its cheeks, to where its eaves meet the roof.
    for (const g of dormers) if (g.valley - 1 > g.df + t + 0.5) holes.push(prism(g.plan(g.ac - g.hw + t + 0.5, g.df + t + 0.5, g.ac + g.hw - t - 0.5, g.valley - 1), -1, rt + 1));
    return whole(frames.length ? minus(own(Manifold.union([panel, ...frames])), ...holes) : minus(panel, ...holes));
  }
  /** The frame of a panel of the roof (null: the flat roof) for its damage, and what that keeps clear of. */
  function damagePlace(p: RoofPanel | null, index: number, W: number, D: number, z1: number, over: Overhangs): DamagePlace {
    // The rafters of a flat roof lie the short way.
    const T = p ? p.t : 0, [dx, dy] = p ? p.dir : W < D ? [1, 0] : [0, 1], len = Math.hypot(T, 1), s0 = p ? p.s0 : 0;
    const lip = b.roofLip !== 'none' && !shape.saw && !shape.mitred;
    return {
      U: [dy, -dx, 0], S: [dx / len, dy / len, T / len], N: [(-T * dx) / len, (-T * dy) / len, 1 / len], O: [dx * s0, dy * s0, z1],
      steep: T, thick: rt, pocket: lip ? KIT.tabRoof + 0.2 : 0, W, D, over,
      inner: t + c + (lip ? KIT.tabIn + KIT.tabThick + 1.2 : 1), edge: (shape.saw ? t + 1.5 : 2.4 * detailScale()) + (rt * T) / 2,
      rim: !p && b.roofRailing ? KIT.railInset + KIT.railThick + 2 : 0, eaves: b.gutters ? 3.5 * detailScale() : 0,
      things: onRoof(b), seams: plan ? [plan.roofX.cuts.map((v) => v - over.left), plan.roofY.cuts.map((v) => v - over.front)] : [[], []], index,
    };
  }
  /**
   * Ridge and hip tiles: a strip standing on a panel along each edge where it
   * meets another, cut across every tile, clear of a chimney or a dormer. It
   * is part of the panel, so it prints on top of it.
   */
  function ridged(panel: Manifold, p: RoofPanel, z1: number, W: number, D: number, ov: Overhangs) {
    const { ridge: down, ridgeUp: up, ridgeLong } = DETAIL;
    const [dx, dy] = p.dir,
      T = p.t,
      len = Math.hypot(T, 1),
      N: Vec3 = [(-T * dx) / len, (-T * dy) / len, 1 / len];
    // The top of the panel as a plane; its joints filled under the strip.
    const off = (z1 - T * p.s0) / len + rt,
      sink = roofSink(b, b.roofTexture, rt);
    let layer = box(-ov.left, -ov.front, z1 - 60 - 6 * BUILDING_LIMITS.overhangFront[1], W + ov.right, D + ov.back, z1 + shape.rise + 60);
    layer = trim(trim(layer, N, off - sink), N.map((v) => -v) as Vec3, -(off + up));
    const keeps = keepsOf(p, z1);
    for (const [n, o] of keeps) layer = trim(layer, n, o);
    const strips: Manifold[] = [];
    for (const [n, o] of keeps) {
      const nn = [n[0], n[1], n[2] ?? 0];
      // Down the roof from the edge, measured along the panel.
      const c0 = nn[0] * N[0] + nn[1] * N[1] + nn[2] * N[2],
        flat = Math.sqrt(Math.max(1e-9, 1 - c0 * c0));
      const strip = trim(layer, nn.map((v) => -v) as Vec3, -(o + down * flat));
      // A corner another edge already covers is no edge of its own.
      if (strip.isEmpty() || strip.volume() < 1) continue;
      const M = nn.map((v, i) => (v - c0 * N[i]) / flat) as Vec3,
        E: Vec3 = [M[1] * N[2] - M[2] * N[1], M[2] * N[0] - M[0] * N[2], M[0] * N[1] - M[1] * N[0]];
      const mesh = strip.getMesh();
      let e0 = Infinity, e1 = -Infinity, m0 = Infinity, m1 = -Infinity;
      for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp) {
        const v = mesh.vertProperties.subarray(i, i + 3);
        const e = v[0] * E[0] + v[1] * E[1] + v[2] * E[2],
          q = v[0] * M[0] + v[1] * M[1] + v[2] * M[2];
        e0 = Math.min(e0, e), e1 = Math.max(e1, e), m0 = Math.min(m0, q), m1 = Math.max(m1, q);
      }
      const n2 = Math.max(1, Math.round((e1 - e0) / ridgeLong)),
        gap = 0.5;
      const cuts: Manifold[] = [];
      for (let k = 1; k < n2; k++) {
        const e = e0 + (k * (e1 - e0)) / n2;
        const at = [0, 1, 2].map((i) => E[i] * (e - gap / 2) + M[i] * (m0 - 1) + N[i] * (off + up * 0.4)) as Vec3;
        // E, M and N at right angles, either way round.
        cuts.push(own(own(Manifold.cube([gap, m1 - m0 + 2, up + 1])).transform([...E, 0, ...M, 0, ...N, 0, ...at, 1] as Parameters<Manifold['transform']>[0])));
      }
      strips.push(cuts.length ? minus(strip, ...cuts) : strip);
    }
    if (!strips.length) return whole(panel);
    const clear: Manifold[] = [];
    const column = ([x0, y0, x1, y1]: readonly number[], by: number) => clear.push(box(x0 - by, y0 - by, z1 - 200, x1 + by, y1 + by, z1 + shape.rise + 200));
    // As far off as a tile is wide: closer to an edge than that, no sliver of a tile is left between.
    if (b.chimney) column([b.chimney.x - b.chimney.width / 2, b.chimney.y - b.chimney.depth / 2, b.chimney.x + b.chimney.width / 2, b.chimney.y + b.chimney.depth / 2], down);
    for (const d of b.dormers) column(dormerShape(shape, d)!.foot, down);
    let tiles = own(Manifold.union(strips));
    if (clear.length) tiles = minus(tiles, ...clear);
    return whole(tiles.isEmpty() ? panel : own(panel.add(tiles)));
  }
  /**
   * A chimney: a stack with a cap round its top, its foot following the roof
   * under it, a flue down into its top as a pointed pocket. It prints upside
   * down, standing on its cap, its foot up.
   */
  function chimneyPart(W: number, D: number, z1: number, ov: Overhangs, apart: Vec3): KitPart[] {
    const F = FITTINGS;
    // Only with a chimney.
    const { x, y, width: cw, depth: cd, height } = b.chimney!;
    const [x0, y0, x1, y1] = [x - cw / 2, y - cd / 2, x + cw / 2, y + cd / 2];
    let high = 0, low = Infinity;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const up = roofTopAt(x0 + (i / 4) * cw, y0 + (j / 4) * cd); high = Math.max(high, up); low = Math.min(low, up); }
    const zTop = z1 + high + height;
    let stack = own(Manifold.union([box(x0, y0, z1 - 20, x1, y1, zTop - F.capHigh), box(x0 - F.cap, y0 - F.cap, zTop - F.capHigh, x1 + F.cap, y1 + F.cap, zTop)]));
    if (b.chimney!.brick) {
      // Bricks in courses, two of them stepping out under the top one: standing on its top as it prints, each step lies on a wider one.
      const { corbel: e, corbelHigh: ch } = DETAIL,
        kb = b.textureScale / 100,
        course = DRAWN.brick.course * kb * detailScale(),
        length = DRAWN.brick.length * kb * detailScale(),
        w = b.textureJoint / 2,
        deep = Math.min(0.5, b.textureDepth);
      const ring = (by: number, za: number, zb: number) => box(x0 - by, y0 - by, za, x1 + by, y1 + by, zb);
      stack = own(Manifold.union([ring(0, z1 - 20, zTop), ring(e, zTop - 3 * ch, zTop), ring(2 * e, zTop - 2 * ch, zTop)]));
      const joints: Manifold[] = [];
      const foot = zTop - 3 * ch - 2 * w;
      // On a slope the foot ends in a wedge. A joint through its thin end would leave that end with nothing under it as it prints:
      // the last joint is over it, and the upright ones under that run on down through the foot.
      const wedge = z1 + low + (deep + 0.8) * Math.max(0, ...shape.panels.map((p) => p.t));
      const jointed = (z: number) => low === high || z - w - deep >= wedge;
      for (let row = 0, zb = foot; zb > z1; row++, zb -= course) {
        // Its lower edge at 45°: upside down that is its ceiling.
        if (!jointed(zb)) break;
        const slope = own(Manifold.hull([[0, zb - w - deep], [-deep, zb - w]].flatMap(([by, z]) => [[x0 - by, y0 - by, z], [x1 + by, y0 - by, z], [x1 + by, y1 + by, z], [x0 - by, y1 + by, z]] as Vec3[])));
        joints.push(minus(ring(1, zb - w - deep, zb + w), ring(-deep, zb - w - deep - 1, zb + w + 1), slope));
        // The upright joints of the course under it, staggered.
        const shift = row % 2 ? length / 2 : 0;
        const until = jointed(zb - course) ? zb - course : z1 - 20;
        for (let v = shift; v < cw; v += length) if (v > 1 && v < cw - 1) for (const [ya, yb] of [[y0 - 1, y0 + deep], [y1 - deep, y1 + 1]]) joints.push(box(x0 + v - w, ya, until, x0 + v + w, yb, zb));
        for (let v = shift ? 0 : length / 2; v < cd; v += length) if (v > 1 && v < cd - 1) for (const [xa, xb] of [[x0 - 1, x0 + deep], [x1 - deep, x1 + 1]]) joints.push(box(xa, y0 + v - w, until, xb, y0 + v + w, zb));
      }
      if (joints.length) stack = minus(stack, tagged(own, own(Manifold.union(joints)), 'brick', 1));
    }
    stack = minus(stack, roofBody(W, D, z1, ov));
    // The flue: a rectangle 2 mm in from the sides, its sides steeper than 45°, to a ridge.
    const a = Math.min(cw, cd) - 4,
      l = Math.max(cw, cd) - 4,
      deep = 0.75 * a,
      wide = cw >= cd;
    const rim = [[-l / 2, -a / 2], [l / 2, -a / 2], [-l / 2, a / 2], [l / 2, a / 2]].map(([u, v]): Vec3 => (wide ? [x + u, y + v, zTop + 1] : [x + v, y + u, zTop + 1]));
    const ridge = [-(l - a) / 2, (l - a) / 2].map((u): Vec3 => (wide ? [x + u, y, zTop - deep] : [x, y + u, zTop - deep]));
    // Up past the top by 1 mm, its sides on the same slope.
    const lift = (pt: Vec3) => pt.map((v, i) => (i < 2 ? v + (v - (i ? y : x)) * (1 / deep) : v)) as Vec3;
    stack = minus(stack, own(Manifold.hull([...rim.map(lift), ...ridge])));
    const out: KitPart[] = [{ id: 'chimney', name: 'Chimney', role: 'frame', solid: whole(stack), flip: true, apart: add3(apart, [0, 0, 20]) }];
    const pots = b.chimney!.pots ?? 0;
    if (pots) {
      // Clay pots on a plate over the flue, in a row along the longer side: narrower towards the top, a rim round it.
      const { pot, potHigh: ph, potPlate: pp } = DETAIL,
        long = Math.max(cw, cd),
        pitch = (long - 1) / pots,
        rf = Math.min(pot / 2, pitch * 0.42, Math.min(cw, cd) * 0.42),
        rt2 = rf * 0.78;
      const bits = [box(x0 + 0.5, y0 + 0.5, zTop, x1 - 0.5, y1 - 0.5, zTop + pp)],
        bores: Manifold[] = [];
      for (let k = 0; k < pots; k++) {
        const v = -((pots - 1) * pitch) / 2 + k * pitch,
          at: Vec2 = wide ? [x + v, y] : [x, y + v];
        const turned = (za: number, zb: number, ra: number, rb: number) => own(own(Manifold.cylinder(zb - za, ra, rb, 40)).translate([at[0], at[1], za]));
        const zp = zTop + pp - 0.01,
          rim = rf * 0.12;
        bits.push(turned(zp, zp + ph * 0.78, rf, rt2), turned(zp + ph * 0.7, zp + ph * 0.8, rt2 * 0.98, rt2 + rim), turned(zp + ph * 0.8 - 0.01, zp + ph, rt2 + rim, rt2 + rim));
        // Hollow at the top only, its wall wide enough to print.
        if (rt2 > 1.2) bores.push(turned(zp + ph * 0.5, zp + ph + 1, rt2 - 0.8, rt2 - 0.8));
      }
      out.push({ id: 'chimney-pots', name: 'Chimney pots', role: 'frame', solid: minus(own(Manifold.union(bits)), ...bores), lie: [0, 0, 0], apart: add3(apart, [0, 0, 32]) });
    }
    return out;
  }
  /**
   * Gutters: an open channel along each eave, against its edge, its top a
   * little under the top of the roof there; closed at its ends, or round a
   * hip roof mitred to the next at the corners. They print as they hang,
   * open side up. A downpipe from each, at the end chosen: square, its top in
   * a hole in the floor of the gutter, a swan neck in to the wall, down the
   * wall to the base. It prints on its side, the swan neck flat on the plate.
   */
  function gutterParts(W: number, D: number, z1: number, ov: Overhangs, apart: Vec3) {
    const F = FITTINGS,
      G = F.gutter,
      H = F.gutterHigh,
      gw = F.gutterWall,
      P = F.pipe;
    const hip = b.roof === 'hip';
    const relief = Math.max(...storeys.map((s) => Math.max(s.relief.panels ? RELIEF.depth : 0, reliefOut(b, s.relief))));
    const out: KitPart[] = [];
    for (const p of shape.panels) {
      const side = eaveOf(p);
      const o = ov[side];
      const zTop = z1 - p.t * o + rt * Math.hypot(p.t, 1) - 0.5,
        zBot = zTop - H;
      // In the frame of the eave: u along the wall (x for front and back, y for the sides), w out from the wall's outside.
      const alongX = side === 'front' || side === 'back';
      const [a0, a1] = alongX ? [-ov.left, W + ov.right] : [-ov.front, D + ov.back];
      const ext = hip ? o + G + 1 : 0;
      const place = (u0: number, w0: number, za: number, u1: number, w1: number, zb: number) => {
        const [p0, p1] = { front: [-w0, -w1], back: [D + w0, D + w1], left: [-w0, -w1], right: [W + w0, W + w1] }[side];
        return alongX ? box(u0, p0, za, u1, p1, zb) : box(p0, u0, za, p1, u1, zb);
      };
      let gutter = place(a0 - ext, o, zBot, a1 + ext, o + G, zTop);
      const inner = place(a0 - ext + (hip ? 0 : gw), o + gw, zBot + gw, a1 + ext - (hip ? 0 : gw), o + G - gw, zTop + 1);
      gutter = minus(gutter, inner);
      // Round a hip roof, mitred where the hips come down.
      // A hip roof's panels keep to their hips.
      if (hip) for (const [n, off] of p.keeps!.filter(([n]) => n[0] && n[1])) gutter = trim(gutter, n, off);
      // The downpipe: where along the wall, as you look at it from outside.
      let pipe: Manifold | null = null;
      if (b.downpipes !== 'none') {
        const L = alongX ? W : D;
        const near = 2 + P / 2;
        // Looking at it: the front's left is x = 0, the back's x = W; the left wall's left is its back, the right wall's its front.
        const leftEnd = { front: near, back: L - near, left: L - near, right: near }[side];
        const u = b.downpipes === 'left' ? leftEnd : L - leftEnd;
        const wg = o + G / 2,
          wp = relief + P / 2;
        // The hole in the floor of the gutter, the pipe's top in it.
        // Across the channel no wider than it, so its sides stay whole.
        gutter = minus(gutter, place(u - P / 2 - c, o + gw, zBot - 1, u + P / 2 + c, o + G - gw, zBot + gw + 0.01));
        const zNeck = zBot - 2,
          drop = Math.max(0, wg - wp);
        const path: Vec2[] = [[wg, zBot + gw], [wg, zNeck], [wp, zNeck - drop], [wp, b.baseHeight]];
        const { CrossSection } = wasm;
        const bits: CrossSection[] = [];
        for (let i = 0; i + 1 < path.length; i++) {
          const [[w0, z0], [w1, z1b]] = [path[i], path[i + 1]];
          const d = [w1 - w0, z1b - z0],
            l = Math.hypot(...d);
          if (l < 1e-6) continue;
          const nrm = [(-d[1] / l) * (P / 2), (d[0] / l) * (P / 2)];
          bits.push(own(new CrossSection([[[w0 + nrm[0], z0 + nrm[1]], [w0 - nrm[0], z0 - nrm[1]], [w1 - nrm[0], z1b - nrm[1]], [w1 + nrm[0], z1b + nrm[1]]]], 'Positive')));
        }
        // Square joints at the bends, so the pipe keeps its width round them.
        for (const [w0, z0] of path.slice(1, -1)) bits.push(own(new CrossSection([[[w0 - P / 2, z0 - P / 2], [w0 + P / 2, z0 - P / 2], [w0 + P / 2, z0 + P / 2], [w0 - P / 2, z0 + P / 2]]], 'Positive')));
        // Its foot flat on the base, its top flat in the gutter.
        let profile = own(CrossSection.union(bits));
        profile = own(profile.intersect(own(new CrossSection([[[-50, b.baseHeight], [200, b.baseHeight], [200, zBot + gw], [-50, zBot + gw]]], 'Positive'))));
        const prism = own(profile.extrude(P));
        // (w, z, e) into place: w out from the wall, e along it from u - P / 2.
        const outV = OUTWARD[side],
          alongV: Vec3 = alongX ? [1, 0, 0] : [0, 1, 0];
        const base = { front: [u - P / 2, 0], back: [u - P / 2, D], left: [0, u - P / 2], right: [W, u - P / 2] }[side];
        // Right-handed: out × up · along must be +1, else run e the other way.
        const cross = [outV[1], -outV[0], 0];
        const sign = cross[0] * alongV[0] + cross[1] * alongV[1] > 0 ? 1 : -1;
        const e = alongV.map((v) => v * sign) as Vec3;
        const origin: Vec3 = [base[0] + (sign < 0 ? alongV[0] * P : 0), base[1] + (sign < 0 ? alongV[1] * P : 0), 0];
        pipe = own(prism.transform([...outV, 0, 0, 0, 1, 0, ...e, 0, ...origin, 1]));
      }
      // Longer than the plate: in lengths that fit it, glued end to end.
      gutter = whole(gutter);
      const { min, max } = gutter.boundingBox();
      const k = alongX ? 0 : 1,
        long = max[k] - min[k],
        room = plate ? plateRoom(plate).long : Infinity,
        n = Math.max(1, Math.ceil(long / room - 1e-9));
      const axis: Vec3 = alongX ? [1, 0, 0] : [0, 1, 0];
      for (let i = 0; i < n; i++) {
        let piece = gutter;
        if (i) piece = trim(piece, axis, min[k] + (i * long) / n);
        if (i < n - 1) piece = trim(piece, axis.map((v) => -v) as Vec3, -(min[k] + ((i + 1) * long) / n));
        out.push({ id: 'gutter-' + side + (n > 1 ? '-' + (i + 1) : ''), name: 'Gutter, ' + side + (n > 1 ? ', ' + (i + 1) + ' of ' + n : ''), role: 'frame', solid: piece, lie: [0, 0, 0], apart: add3(apart, add3(scale3(OUTWARD[side], 15), scale3(axis, (i - (n - 1) / 2) * APART.piece))) });
      }
      if (pipe) out.push({ id: 'downpipe-' + side, name: 'Downpipe, ' + side, role: 'frame', solid: pipe, lie: alongX ? [0, 90, 0] : [90, 0, 0], apart: add3(apart, add3(scale3(OUTWARD[side], 25), [0, 0, -APART.roof])) });
    }
    return out;
  }
  const OUTWARD: Record<Wall, Vec3> = { front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] };
  const plan = plate ? buildingCuts(b, plate) : null;
  const runs = railingRuns(b, storeys);
  /**
   * A railing piece where it stands, and the pockets for its tabs: a flat
   * panel, a solid band along its foot, posts and a top rail, two tabs
   * below. u along the run, v up from the deck, w in from the edge.
   */
  function railing(piece: RailingPiece) {
    const { railHeight: h, railThick: th, railBand: band, railPost: post, railInset: inset, railTab: tab, play } = KIT;
    const len = piece.b - piece.a;
    const inward: Vec3 = [-piece.out[0], -piece.out[1], 0],
      O: Vec3 = [piece.from[0] + piece.d[0] * piece.a + inward[0] * inset, piece.from[1] + piece.d[1] * piece.a + inward[1] * inset, piece.z];
    const place = (solid: Manifold) => own(solid.transform([piece.d[0], piece.d[1], 0, 0, 0, 0, 1, 0, ...inward, 0, ...O, 1]));
    const B = (u0: number, v0: number, w0: number, u1: number, v1: number, w1: number) => own(Manifold.cube([u1 - u0, v1 - v0, w1 - w0]).translate([u0, v0, w0]));
    const bits = [railingPanel(wasm, own, b.railingStyle as RailingStyle, { len, height: h, band, thick: th, post })];
    const tabs = [0.2, 0.8].map((f) => len * f);
    for (const u of tabs) bits.push(B(u - 3, -tab, 0, u + 3, 0.01, th));
    const panel = place(own(Manifold.union(bits)));
    const pockets = tabs.map((u) => place(B(u - 3 - play, -tab - 0.2, -play, u + 3 + play, 0.5, th + play)));
    return { panel, pockets };
  }
  const railingsOf = (s: Storey) => runs.filter((r) => r.storey === s).flatMap((run) => railingPieces(run, plate).map(railing).map((made, i) => ({ ...made, piece: railingPieces(run, plate)[i] })));
  /**
   * The frame under a ceiling of a storey W × D: a ring just inside the
   * walls, lipDepth deep, with a block on its inside at each tab and the tabs
   * standing up from it, square to the ceiling. ceil: the plane of the
   * ceiling, z = z1 + T (dir · p - s0); keeps: for a panel of a two-sided or a hip
   * roof, the half it covers. high: how far the tabs reach up, through: the
   * holes go right through. Returns the frame and the holes for its tabs.
   */
  function lipFrame(
    W: number,
    D: number,
    { z1, T = 0, dir: [dx, dy] = [0, 0], s0 = 0 }: { z1: number; T?: number; dir?: Vec2; s0?: number },
    { keeps = [], avoid, high, through = false, lift = false }: { keeps?: Keep[]; avoid: (q: TabSpot) => boolean; high: number; through?: boolean; lift?: boolean },
  ) {
    // Its rim 2 mm wide, or a third of the room inside on a small storey, so the ring stays a ring.
    const lo = t + c,
      li = lo + rimWide(W, D, c),
      L = KIT.tabLength,
      th = KIT.tabThick,
      pl = KIT.tabPlay;
    const N = [-T * dx, -T * dy, 1],
      len = Math.hypot(...N),
      n = N.map((v) => v / len) as Vec3;
    const under = z1 - T * s0;
    const at = (x: number, y: number) => z1 + T * (dx * x + dy * y - s0);
    const zs = [at(0, 0), at(W, 0), at(0, D), at(W, D)];
    const z0 = Math.min(...zs) - KIT.lipDepth - 2,
      zHigh = Math.max(...zs) + 2;
    const inside = (q: Vec2) => keeps.every(([n, off]) => n[0] * q[0] + n[1] * q[1] >= off + L);
    // A tab only where the wall has room for it, inside the rim at both ends, and short of the middle.
    const deep = lo + KIT.tabIn + th + 0.4;
    const spots = tabSpots(W, D, avoid, c).filter((q) => {
      const len = q.side === 'front' || q.side === 'back' ? W : D;
      return inside(q.p) && q.u - L / 2 - 1 >= li && q.u + L / 2 + 1 <= len - li && deep < Math.min(W, D) / 2 - 0.5;
    });
    // The ring and the blocks under the tabs, then cut to between the ceiling and lipDepth below it.
    const blockAt = (q: TabSpot) => {
      const [a0, b0] = q.at(q.u - L / 2 - 1, lo),
        [a1, b1] = q.at(q.u + L / 2 + 1, lo + KIT.tabIn + th + 0.4);
      return box(a0, b0, z0, a1, b1, zHigh);
    };
    const out = lift ? t + b.lift!.play : lo;
    let ring = minus(box(out, out, z0, W - out, D - out, zHigh), box(li, li, z0 - 1, W - li, D - li, zHigh + 1));
    if (spots.length) ring = own(Manifold.union([ring, ...spots.map(blockAt)]));
    ring = trim(ring, [T * dx, T * dy, -1], -under / len);
    ring = trim(ring, [-T * dx, -T * dy, 1], (under - KIT.lipDepth) / len);
    // One that lifts off: smaller all round, by its own play, with a lead-in along its foot.
    if (lift) ring = own(ring.intersect(own(Manifold.hull(leadIn(W, D, out, li - out, KIT.lipDepth, at)))));
    for (const [n, off] of keeps) ring = trim(ring, n, off);
    // A box square to the ceiling, its middle on the ceiling at q.
    const square = (q: TabSpot, along: number, across: number, zFrom: number, zTo: number) => {
      const a0 = [q.d[0], q.d[1], T * (dx * q.d[0] + dy * q.d[1])],
        al = Math.hypot(...a0),
        a = a0.map((v) => v / al) as Vec3;
      const bb: Vec3 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
      const C: Vec3 = [q.p[0], q.p[1], at(q.p[0], q.p[1])];
      return own(own(Manifold.cube([along, across, zTo - zFrom]).translate([-along / 2, -across / 2, zFrom])).transform([...a, 0, ...bb, 0, ...n, 0, ...C, 1]));
    };
    const tabs = spots.map((q) => square(q, L, th, -0.5, high));
    const frame = tabs.length ? own(Manifold.union([ring, ...tabs])) : ring;
    const holes = spots.map((q) => square(q, L + 2 * pl, th + 2 * pl, -1, high + (through ? 1 : 0.2)));
    return { frame, holes };
  }
  // A tab keeps clear of a dividing wall where it meets the frame.
  const clearOfDividers = (s: Storey) => (q: TabSpot) =>
    s.garage &&
    dividers(b).some((at) => {
      // There are dividing walls: there are rooms.
      const across = b.rooms!.along === 'width';
      const meets = across ? q.side === 'front' || q.side === 'back' : q.side === 'left' || q.side === 'right';
      return meets && Math.abs((across ? q.p[0] : q.p[1]) - at) < KIT.tabLength / 2 + 1 + t / 2 + 2;
    });
  const parts: KitPart[] = [];
  try {
    // Base: a hollow tray as high as the track, with the wall groove on top.
    {
      const W = b.width,
        D = b.depth,
        top = b.baseHeight;
      // Against a neighbour it ends at the wall.
      const [mL, mR] = ledgesOf(b, m), mB = ledgeAt(b, 'back', m);
      const outer = box(-mL, -m, 0, W + mR, D + mB, top);
      // Hollow underneath, inside its sides and under its top: none where a thick
      // base on a small building leaves no room (box() would turn it inside out).
      // Under a floor of the newer textures it is solid: that prints face up, its lower stones and tiles on the plate's side of it.
      const up = baseFaceUp(b);
      let hollow = !up && W + mL + mR - 2 * shell > 0.1 && D + m + mB - 2 * shell > 0.1 && top - deck > 0.1 ? box(-mL + shell, -m + shell, -1, W + mR - shell, D + mB - shell, top - deck) : null;
      const groove = minus(box(-c, -c, top - g, W + c, D + c, top + 1), box(t + c, t + c, top - g - 1, W - t - c, D - t - c, top + 2));
      // Over a pit bay the base is open from the front to the back wall for
      // the track, and closed along the track by a shell of its own.
      const cuts = hollow ? [hollow, groove] : [groove];
      // Pockets under the deck for the pins on top of the stand.
      const pinned = standPins(b).map(([x0, y0, x1, y1]): Rect => [x0 - STAND.play, y0 - STAND.play, x1 + STAND.play, y1 + STAND.play]),
        pinDeep = plugHigh(b.standType === 'tower' || b.standType === 'frames' ? STAND.tab[1] : STAND.pin[1]) + 0.2;
      for (const [x0, y0, x1, y1] of pinned) cuts.push(box(x0, y0, top - deck - 0.01, x1, y1, top - deck + pinDeep));
      // A groove for each dividing wall too, joining the one round the walls.
      // There are dividing walls: there are rooms.
      for (const at of dividers(b))
        cuts.push(b.rooms!.along === 'width' ? box(at - t / 2 - c, t, top - g, at + t / 2 + c, D - t, top + 1) : box(t, at - t / 2 - c, top - g, W - t, at + t / 2 + c, top + 1));
      if (b.lane) {
        const half = b.lane.width / 2 + KIT.lanePlay,
          end = D - t - c;
        if (hollow) cuts[0] = hollow = minus(hollow, box(W / 2 - half - shell, -m - 1, -2, W / 2 + half + shell, end + shell, top + 2));
        cuts.push(box(W / 2 - half, -m - 1, -1, W / 2 + half, end, top + 1));
      }
      // Open for a track right through, closed along it by shells of its own.
      const ways = openStrips(b).map((q) => q.box);
      for (const [x0, y0, x1, y1] of ways) {
        if (hollow) cuts[0] = hollow = minus(hollow, box(x0 - shell, y0 - shell, -2, x1 + shell, y1 + shell, top + 2));
        cuts.push(box(x0, y0, -1, x1, y1, top + 1));
      }
      // Holes for cables, through the top of the base.
      for (const h of floorHoles(b)) cuts.push(own(Manifold.cylinder(top + 3, h.r, h.r, 48).translate([h.x, h.y, -1.5])));
      // Under its edge, room for the fingers that lift it off.
      if (hollow) for (const q of stairPlace(b, storeys).grips()) cuts.push(box(...gripCut(q, b, stairPlace(b, storeys).base)));
      // A floor texture inside the walls, clear of the dividing walls' grooves.
      const strips = dividers(b).map((at) => (b.rooms!.along === 'width' ? [at - t / 2 - c, 0, at + t / 2 + c, D] : [0, at - t / 2 - c, W, at + t / 2 + c]));
      const solid = floored(minus(outer, ...cuts), [t + c, t + c, W - t - c, D - t - c], strips, top, storeys[0], [0, 0], { thick: hollow ? Math.min(deck, top) : top, keep: hollow ? pinned : [], level: !up });
      const base: KitPart = { id: 'base', name: 'Base plate', role: 'buildingBase', solid, ...(up ? { lie: [0, 0, 0] as Vec3 } : { flip: true }), apart: [0, 0, 0] };
      const clear = baseKeepOut(b).map((list) => list.map(([a, z]): Vec2 => [a - m, z - m])), plates = cutFlat(base, plan && [plan.baseX, plan.baseY], [-m, -m], clear);
      parts.push(...(ways.length && plates.length === 1 ? named(base, bodies(solid)) : plates));
    }

    // Where the pins of the doors that swing go down through the floor or the base: cut once all is made.
    const kerbs: Kerb[] = [], kerbed = Boolean(b.roofKerb) && b.roof === 'flat' && !b.roofRailing && !b.arch && b.container === 'none';
    const swingHoles: { n: number; ox: number; oy: number; solid: Manifold }[] = [];
    // The climbing plants, each drawn whole over the storeys it climbs.
    const foliage = new Map(b.climbers.map((c) => {
      const w = c.wall as Wall, ground = storeys[0], place = stairPlace(b, storeys);
      const clear = storeys.flatMap((s) => {
        const shift = wallStart(s, w) - wallStart(ground, w), L = wallLength(s, w), foot = s.n > 1 && b.upper[s.n - 2].railing ? KIT.railHeight + 1 : 0, gap = 0.6 * detailScale();
        return [...wallTaken(b, s, w, place).map((q) => q.box), ...s.adverts.filter((a) => a.wall === w).map((a): Rect => [a.start, a.from, a.end, a.to]), ...(foot ? [[-9, 0, L + 9, foot] as Rect] : [])]
          .map(([a, c0, e, f]): Rect => [a + shift - gap, s.floor + c0 - gap, e + shift + gap, s.floor + f + gap]);
      });
      return [c, climberFoliage(wasm, own, c, { length: wallLength(ground, w), floor: ground.floor, clear })] as const;
    }));
    // Each storey is made where it stands on the storey below, in its own
    // frame (x from its left wall, y from its front wall), and moved into place.
    for (const s of storeys) {
      const W = s.width,
        D = s.depth,
        top = s.floor,
        z1 = s.eave;
      const own2: KitPart[] = [];
      // Walls that lean out: everything of this storey widens with the height
      // above its floor, by one factor in x and y about its middle.
      const { f: grow } = leanGrow(s);
      const leanBy = (most: number) => (v: Vec3) => {
        const dz = Math.min(Math.max(v[2] - top, 0), most) / s.height;
        v[0] = W / 2 + (v[0] - W / 2) * (1 + grow * dz);
        v[1] = D / 2 + (v[1] - D / 2) * (1 + grow * dz);
      };
      // Up to the tops of the walls, and no further: a roof on them is as wide as they are.
      const leanAt = leanBy(s.height);
      // A part leaning with the walls: split at the floor, under which
      // nothing moves; above it the walls lean from the floor up. The floor
      // over them, its frame and the holes for the frame's tabs lean on,
      // straight, past the tops of the walls, so the tabs meet their holes.
      const LEAN_EDGE = 5;
      const warpWith = (fn: (v: Vec3) => void) => (solid: Manifold) => {
        // The part under the floor reaches a hair over it, so the two fuse even where a texture only touches across the split.
        const lower = trim(solid, [0, 0, -1], -(top + 0.02)),
          upper = trim(solid, [0, 0, 1], top);
        if (upper.isEmpty()) return solid;
        // The widening bends a long edge: split first, so a long thin triangle (along a seam) does not turn over.
        const moved = own(own(upper.refineToLength(LEAN_EDGE)).warp(fn));
        return lower.isEmpty() ? moved : own(Manifold.union([lower, moved]));
      };
      const warped = warpWith(leanAt),
        warpedOn = warpWith(leanBy(Infinity));
      // A door's leaf leans with its wall all the way down: its pin under the floor on along the line of its hinge, into a hole leaning the same way.
      const leanOn = (v: Vec3) => {
        const dz = Math.min(v[2] - top, s.height) / s.height;
        v[0] = W / 2 + (v[0] - W / 2) * (1 + grow * dz);
        v[1] = D / 2 + (v[1] - D / 2) * (1 + grow * dz);
      };
      const warpedThrough = (solid: Manifold) => own(own(solid.refineToLength(LEAN_EDGE)).warp(leanOn));
      // How far this storey lifts in the exploded view, and its walls with it.
      const lift = (s.n - 1) * APART.storey;
      const wallApart = (w: Wall) => add3(scale3(OUTWARD[w], APART.out), [0, 0, APART.up + lift]);
      const local = (...ps: KitPart[]) => own2.push(...ps.map((p) => (b.roofEdge && !kerbed && s.top && p.role === 'roof' && /^roof/.test(p.id) ? { ...p, solid: edgedRoof(own, p.solid, rectCs([-b.overhangLeft, -b.overhangFront, W + b.overhangRight, D + b.overhangBack]), b.roofEdge) } : p)));
      // Letters on a wall of this storey: `text`, `height` high, its middle at u along the wall and z,
      // from n0 to n1 out from the face (into the wall where negative).
      const lettersOn = (wall: Wall, text: string, height: number, u: number, z: number, n0: number, n1: number) => {
        const frame = { front: [[0, 0], [1, 0, 0]], back: [[W, D], [-1, 0, 0]], left: [[0, D], [0, -1, 0]], right: [[W, 0], [0, 1, 0]] }[wall] as [Vec2, Vec3];
        const shape = own(textShape(wasm, own, text, height).translate([u - textWidth(text, height) / 2, z - height / 2]));
        return sweep(shape, frame[1], [0, 0, 1], [...frame[0], 0], OUTWARD[wall].map((v) => -v) as Vec3, -n1, -n0);
      };
      // A cross-section drawn in a wall's plane (u along it as seen from outside, z up), from n0 to n1 out from its face.
      const onWallShape = (wall: Wall, section: CrossSection, n0: number, n1: number) => {
        const frame = { front: [[0, 0], [1, 0, 0]], back: [[W, D], [-1, 0, 0]], left: [[0, D], [0, -1, 0]], right: [[W, 0], [0, 1, 0]] }[wall] as [Vec2, Vec3];
        return sweep(section, frame[1], [0, 0, 1], [...frame[0], 0], OUTWARD[wall].map((v) => -v) as Vec3, -n1, -n0);
      };
      // An opening's shapes: its hole, frame, trims and leaf.
      const shapesOf = (o: BuildingOpening, sink = 0.1) => openingShapes(wasm, own, o as OutlinedOpening, { u: o.at, z0: top + o.sill, wall: t, k: KIT.trim, depth: KIT.trimDepth, bar: KIT.bar, sink });
      const onWall = (wall: string, u0: number, u1: number, n0: number, n1: number, za: number, zb: number) => {
        if (wall === 'front') return box(u0, -n0, za, u1, -n1, zb);
        if (wall === 'back') return box(W - u0, D + n0, za, W - u1, D + n1, zb);
        if (wall === 'left') return box(-n0, D - u0, za, -n1, D - u1, zb);
        return box(W + n0, u0, za, W + n1, u1, zb);
      };
      // Walls: each from the bottom of its groove up to the floor above or
      // the roof, mitred at 45° so a corner has no seam on the outside.
      // Under a sloped or two-sided roof the top storey's walls follow it.
      const z0 = top - g,
        sloped = s.top && b.roof !== 'flat',
        zTop = sloped ? z1 + shape.rise + 1 : z1;
      const r = Math.SQRT1_2;
      const underRoof = (solid: Manifold) => {
        if (!sloped) return solid;
        if (shape.vault) {
          // Below the eaves, and up into the arch a clearance inside it.
          const low = trim(solid, [0, 0, -1], -z1);
          // Clear of where the vault bears flat on the tops of the side walls.
          const { along, span } = shape.vault,
            u: Vec3 = along ? [1, 0, 0] : [0, 1, 0];
          const high = trim(trim(own(solid.intersect(vaultDrum(shape.vault, W, z1, shape.vault.R - c))), u, t + 2 * c), u.map((v) => -v) as Vec3, -(span - t - 2 * c));
          // An empty part in a union can empty the lot: only what is there.
          const kept = [low, high].filter((q) => !q.isEmpty());
          return kept.length === 2 ? own(Manifold.union(kept)) : kept[0] ?? low;
        }
        if (shape.saw) {
          // Under each tooth its own plane; under a north light, up to its foot.
          const { dir: [dx, dy], s0, n, w } = shape.saw,
            len = Math.hypot(shape.t, 1);
          const pieces: Manifold[] = [];
          for (let k = 0; k < n; k++) {
            const last = k === n - 1;
            pieces.push(trim(sawStrip(solid, shape.saw, k ? k * w : null, last ? null : (k + 1) * w - t), [shape.t * dx, shape.t * dy, -1], -(z1 - shape.t * (s0 + k * w)) / len));
            // A hair into the teeth on either side, lower than both, so the wall stays one body.
            if (!last) pieces.push(trim(sawStrip(solid, shape.saw, (k + 1) * w - t - 0.01, (k + 1) * w + 0.01), [0, 0, -1], -(z1 - rt)));
          }
          const kept = pieces.filter((q) => !q.isEmpty());
          return kept.length ? own(Manifold.union(kept)) : solid;
        }
        for (const p of shape.panels) {
          const [dx, dy] = p.dir;
          const len = Math.hypot(p.t * dx, p.t * dy, 1);
          solid = trim(solid, [p.t * dx, p.t * dy, -1], -(z1 - p.t * p.s0) / len);
        }
        return solid;
      };
      const walls = {
        front: trim(trim(box(0, 0, z0, W, t, zTop), [1, -1, 0], 0), [-1, -1, 0], -W * r),
        back: trim(trim(box(0, D - t, z0, W, D, zTop), [1, 1, 0], D * r), [-1, 1, 0], (D - W) * r),
        left: trim(trim(box(0, 0, z0, t, D, zTop), [-1, 1, 0], 0), [-1, -1, 0], -D * r),
        right: trim(trim(box(W - t, 0, z0, W, D, zTop), [1, 1, 0], W * r), [1, -1, 0], (W - D) * r),
      };
      for (const w of WALLS) walls[w] = underRoof(walls[w]);
      // The garage door on the ground floor: open from the top of the base, so the doorstep is level.
      // Over a pit bay the door reaches down through the foot of the wall, so nothing crosses the track.
      const holes: Record<Wall, Manifold[]> = { front: s.garage ? doors.map((door) => box(door.x, -1, b.lane ? z0 - 1 : top, door.x + door.width, t + 1, top + door.height)) : [], back: [], left: [], right: [] };
      for (const o of s.openings)
        if (o.mouth && isOpen(o.mouth)) holes[o.wall].push(onWall(o.wall, o.at - o.width / 2, o.at + o.width / 2, -t - 1, 1, z0 - 1, top + 0.01));
      for (const o of s.openings)
        holes[o.wall].push(o.slots ? onWallShape(o.wall, slotSection(toolsOf(wasm, own), o, top), -t - 1, 1) : o.shape === 'square' ? onWall(o.wall, o.at - o.width / 2, o.at + o.width / 2, -t - 1, 1, top + o.sill, top + o.sill + o.height) : onWallShape(o.wall, shapesOf(o).hole, -t - 1, 1));
      // Frame walls: open between posts at the corners and between bays, a
      // chord at the foot and a beam under the eaves; in each bay an X of
      // braces, or a diamond lattice. Holes straight through a flat wall.
      if (s.wallStyle !== 'solid') {
        const { sweep, poly } = kitShapes(wasm, own);
        const F = FRAME_WALL;
        const ALONG3: Record<Wall, [Vec2, Vec3]> = { front: [[0, 0], [1, 0, 0]], back: [[W, D], [-1, 0, 0]], left: [[0, D], [0, -1, 0]], right: [[W, 0], [0, 1, 0]] };
        const rect = (u0: number, v0: number, u1: number, v1: number) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
        const bar = (a: Vec2, c2: Vec2, wide: number) => {
          const dd = [c2[0] - a[0], c2[1] - a[1]],
            l = Math.hypot(...dd),
            n = [(-dd[1] / l) * (wide / 2), (dd[0] / l) * (wide / 2)];
          return poly([[a[0] - n[0], a[1] - n[1]], [c2[0] - n[0], c2[1] - n[1]], [c2[0] + n[0], c2[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]);
        };
        for (const w of WALLS) {
          const L = wallLength(s, w);
          const v0 = top + F.chord,
            v1 = z1 - F.chord;
          const span = L - 2 * F.post;
          const bays = Math.max(1, Math.ceil(span / F.bay));
          const cuts: CrossSection[] = [];
          for (let k = 0; k < bays; k++) {
            const u0 = F.post + (k * (span + F.member)) / bays,
              u1 = F.post + ((k + 1) * (span + F.member)) / bays - F.member;
            const bayOpen = rect(u0, v0, u1, v1);
            const members: CrossSection[] = [];
            if (s.wallStyle === 'braced') members.push(bar([u0, v0], [u1, v1], F.brace), bar([u0, v1], [u1, v0], F.brace));
            else {
              const reach = u1 - u0 + v1 - v0;
              for (let q = -reach; q <= reach; q += F.pitch) members.push(bar([u0 + q, v0], [u0 + q + (v1 - v0), v1], F.bar), bar([u0 + q, v1], [u0 + q + (v1 - v0), v0], F.bar));
            }
            cuts.push(own(bayOpen.subtract(own(wasm.CrossSection.union(members)))));
          }
          const [[ox, oy], dir] = ALONG3[w];
          const inward = OUTWARD[w].map((v) => -v) as Vec3;
          holes[w].push(sweep(own(wasm.CrossSection.union(cuts)), dir, [0, 0, 1], [ox, oy, 0], inward, -1, t + 1));
        }
      }
      for (const w of WALLS) walls[w] = minus(walls[w], ...holes[w]);
      // The face of a part in another material, for the view.
      if (s.patches.length) for (const w of WALLS) walls[w] = patchFaces(wasm, own, w, walls[w], { W, D, length: wallLength(s, w), bottom: top, top: zTop }, s);
      // A wall texture: joints in the outside face, clear of every opening
      // and of the frame around it, and of the wall's foot in the groove.
      if (isCut(s, b)) {
        const keepOut: Record<Wall, KeepOut[]> = { front: s.garage ? doors.map((door) => [door.x, top, door.x + door.width, top + door.height]) : [], back: [], left: [], right: [] };
        for (const o of s.openings) {
          const extra = o.frame ? KIT.trim : 0;
          // An arch keeps its own shape clear, and its frame round it.
          if (o.shape !== 'square') keepOut[o.wall].push({ poly: outlineOf(o).map(([a, c]): Vec2 => [o.at + a, top + o.sill + c]), grow: extra });
          else keepOut[o.wall].push([o.at - o.width / 2 - extra, top + o.sill - (o.type === 'window' ? extra : 0), o.at + o.width / 2 + extra, top + o.sill + o.height + extra]);
        }
        // Behind lettering the wall is smooth, like a painted panel, so the letters read.
        for (const l of s.lettering) {
          const half = textWidth(l.text, l.height) / 2;
          keepOut[l.wall].push([l.at - half - 1, top + l.up - l.height / 2 - 1, l.at + half + 1, top + l.up + l.height / 2 + 1]);
        }
        for (const w of WALLS) {
          const joints = finishJoints(wasm, own, w, { W, D, length: wallLength(s, w), bottom: top, top: zTop, thick: t }, keepOut[w], b, s);
          if (joints) walls[w] = whole(own(walls[w].subtract(joints)));
        }
      }
      // Relief: bands, pilasters and panels on the outside, after the texture,
      // smooth like stone trim; clear of every opening, its frame, its
      // counter and its flap. Each piece reaches past the ends of its wall and
      // is mitred like it, so a band runs on round a corner without a seam.
      const R = s.relief;
      const quoins = b.quoins && s.wallStyle === 'solid' && b.container === 'none';
      // Over a band between the storeys, a strip of the same stone along the foot of the wall: one string course.
      const u = s.n > 1 ? b.upper[s.n - 2] : null,
        course = !!u && !s.lean && !u.open && s.wallStyle === 'solid' && bandOf(b, u, storeys[s.n - 2]) > 0,
        foot = Math.max(R.plinth, course ? DETAIL.bandFoot : 0);
      // What stands out of a wall, cut to its mitred ends and under the roof.
      const mitred = (w: Wall, solid: Manifold) => {
        const r2 = Math.SQRT1_2;
        const planes: Keep[] = {
          front: [[[1, -1, 0], 0], [[-1, -1, 0], -W * r2]],
          back: [[[1, 1, 0], D * r2], [[-1, 1, 0], (D - W) * r2]],
          left: [[[-1, 1, 0], 0], [[-1, -1, 0], -D * r2]],
          right: [[[1, 1, 0], W * r2], [[1, -1, 0], (W - D) * r2]],
        }[w] as Keep[];
        for (const [n, off] of planes) solid = trim(solid, n, off);
        solid = underRoof(solid);
        // A flat arch comes down a little past the walls it stands on: clear of it.
        if (s.top && shape.vault && !solid.isEmpty()) solid = minus(solid, trim(minus(vaultDrum(shape.vault, W, z1, shape.vault.R + rt + c), vaultDrum(shape.vault, W, z1, shape.vault.R - c)), [0, 0, 1], z1 - 40));
        return solid;
      };
      if (foot || R.cornice || R.pilasters || R.panels || quoins || b.container !== 'none') {
        const d = RELIEF.depth,
          P = RELIEF.pilaster;
        // From the bottom of the texture's joints, so the relief fills them under it.
        const sink = sinkOf(b, s, t);
        const mitre = mitred;
        const zWall = sloped ? zTop : z1;
        for (const w of WALLS) {
          const L = wallLength(s, w);
          // Where the relief keeps off: openings with their frames, counters and flaps; the garage doors.
          const clear: Rect[] = [];
          for (const o of s.openings) {
            if (o.wall !== w) continue;
            const k = o.frame ? KIT.trim : 0;
            clear.push([o.at - o.width / 2 - KIT.trim - sideOf(o), top + o.sill - (o.type === 'window' ? k : 0) - underOf(o) - (o.counter ? HATCH.counter[1] + HATCH.counter[0] : 0), o.at + o.width / 2 + KIT.trim + sideOf(o), top + o.sill + o.height + k + overOf(o) + propOver(o)]);
          }
          // Behind the foot of a stepped gable, glued flat on the wall.
          if (s.top && w === 'front' && b.gableFront === 'stepped') clear.push([-9, z1 - GABLE_FRONT.glue, L + 9, zTop + 9]);
          if (s.top && w === 'front' && hasShopFront(b)) clear.push([-9, z1 - shopFrontGlue(), L + 9, zTop + 9]);
          if (s.garage && w === 'front') for (const door of doors) clear.push([door.x - KIT.trim, top - 1, door.x + door.width + KIT.trim, top + door.height + KIT.trim]);
          const meets = (u0: number, z0b: number, u1: number, z1b: number) => clear.some(([a0, c0, a1, c1]) => u0 < a1 && a0 < u1 && z0b < c1 && c0 < z1b);
          const raised: Manifold[] = [];
          if (foot) raised.push(onWall(w, -d, L + d, -sink, d, top, top + foot));
          // A band all along the wall, out to n: its ends as far past the corners, to be mitred.
          const along = (n: number, za: number, zb: number) => raised.push(onWall(w, -n, L + n, -sink, n, za, zb));
          if (R.cornice && b.corniceStyle === 'plain') along(d, z1 - R.cornice, z1);
          else if (R.cornice) {
            // In steps, each within the one behind it, so it prints face up; blocks in the hollow under the top step.
            const H = R.cornice,
              out = DETAIL.cornice,
              zc = z1 - H,
              blocks = b.corniceStyle === 'dentils';
            along(out * 0.3, zc, z1);
            if (!blocks) along(out * 0.65, zc + H * 0.35, z1);
            along(out, zc + H * 0.65, z1);
            if (blocks) {
              const { dentil: dw, dentilGap: dg } = DETAIL;
              const n = Math.max(1, Math.floor((L - dg) / (dw + dg))),
                pitch = L / n;
              for (let k = 0; k < n; k++) raised.push(onWall(w, (k + 0.5) * pitch - dw / 2, (k + 0.5) * pitch + dw / 2, -sink, out * 0.7, zc + H * 0.25, zc + H * 0.65 + 0.01));
            }
          }
          // Corner stones between the plinth and the cornice, long and short in turn, the other way round on the next wall.
          if (quoins) {
            const { quoinLong, quoinShort, quoinHigh, quoinGap, quoinOut: q } = DETAIL;
            // Over a terrace the railings end against the wall: the stones start above them.
            const rails = s.n > 1 && b.upper[s.n - 2].railing ? KIT.railHeight + 1 : 0,
              za = top + Math.max(foot, rails),
              zb = z1 - R.cornice,
              n = Math.max(1, Math.round((zb - za) / quoinHigh)),
              h = (zb - za) / n;
            for (let k = 0; k < n; k++) {
              const wide = (k % 2 === 0) === (w === 'front' || w === 'back') ? quoinLong : quoinShort;
              // Under the frame of an opening near the corner, no wider than the wall beside it.
              const c0 = za + k * h + (k || foot ? quoinGap / 2 : 0),
                c1 = za + (k + 1) * h - (k < n - 1 || R.cornice ? quoinGap / 2 : 0);
              for (const [u0, u1] of [[-q, wide], [L - wide, L + q]]) if (!meets(u0, c0, u1, c1)) raised.push(onWall(w, u0, u1, -sink, q, c0, c1));
                else {
                  const least = u0 < 0 ? [u0, quoinShort] : [L - quoinShort, u1];
                  if (!meets(least[0], c0, least[1], c1)) raised.push(onWall(w, least[0], least[1], -sink, q, c0, c1));
                }
            }
          }
          // Pilasters: at the corners, and between them as near the spacing as fits.
          const posts: Vec2[] = [];
          if (R.pilasters) {
            posts.push([-d, P], [L - P, L + d]);
            const n = Math.max(1, Math.round(L / R.pilasters));
            for (let k = 1; k < n; k++) {
              const u = (k * L) / n;
              // None behind the sign along the top of the front wall either: its board lies flat on the wall.
              const signed = s.n === 1 && w === 'front' && b.sign === 'fascia' && Math.abs(u - L / 2) < (b.signWidth + P) / 2;
              if (!signed && !meets(u - P / 2, top, u + P / 2, zWall)) posts.push([u - P / 2, u + P / 2]);
            }
            for (const [u0, u1] of posts) raised.push(onWall(w, u0, u1, -sink, d, top, zWall));
          }
          if (raised.length) {
            let relief = mitre(w, own(Manifold.union(raised)));
            if (clear.length) relief = minus(relief, ...clear.map(([a0, c0, a1, c1]) => onWall(w, a0, a1, -sink - 1, Math.max(d, DETAIL.cornice) + 1, c0, c1)));
            // Smooth stone, in the colour of the trim.
            walls[w] = own(walls[w].add(painted(own, relief, 'trim')));
          }
          if (b.container !== 'none') {
            const detail = containerWall({ wall: w, length: L, bottom: top, top: z1, cargo: b.container === w, sink, k: containerScale(b) }, { onWall, own, Manifold, minus });
            let relief = mitre(w, detail);
            if (clear.length) relief = minus(relief, ...clear.map(([a0, c0, a1, c1]) => onWall(w, a0, a1, -2, 3, c0, c1)));
            walls[w] = own(walls[w].add(relief));
          }
          // Panels: sunk between the pilasters (or the ends), above the plinth and under the cornice.
          if (R.panels) {
            const m = RELIEF.margin;
            const edges = [...(posts.length ? posts : [[-d, KIT.wall + KIT.frame - m], [L - KIT.wall - KIT.frame + m, L + d]])].sort((a, c) => a[0] - c[0]);
            const zp0 = top + R.plinth + m,
              zp1 = z1 - R.cornice - m;
            const sunk: Manifold[] = [];
            for (let k = 0; k + 1 < edges.length; k++) {
              const u0 = edges[k][1] + m,
                u1 = edges[k + 1][0] - m;
              if (u1 - u0 >= 8 && zp1 - zp0 >= 8 && !meets(u0, zp0, u1, zp1)) sunk.push(onWall(w, u0, u1, -RELIEF.recess, 0.5, zp0, zp1));
            }
            if (sunk.length) walls[w] = minus(walls[w], ...sunk);
          }
        }
      }
      // Rows of brick that stand out, or in a colour of their own; painted adverts.
      const place = stairPlace(b, storeys);
      if (s.brickBands.length) {
        const sink = sinkOf(b, s, t);
        for (const w of WALLS) {
          const L = wallLength(s, w), [nx, ny] = OUTWARD[w];
          const clear = [...wallTaken(b, s, w, place).map((q) => q.box), ...s.adverts.filter((a) => a.wall === w).map((a): Rect => [a.start, a.from, a.end, a.to])].map(([a, c0, e, f]): Rect => [a - 1, top + c0 - 1, e + 1, top + f + 1]);
          const posts = s.relief.pilasters || s.relief.panels ? RELIEF.pilaster : 0, foot = Math.max(s.relief.plinth, s.n > 1 && b.bands ? DETAIL.bandFoot : 0);
          if (foot) clear.push([-9, top - 9, L + 9, top + foot]);
          if (s.relief.cornice) clear.push([-9, z1 - s.relief.cornice, L + 9, z1]);
          const [[ox, oy], dir] = ({ front: [[0, 0], [1, 0, 0]], back: [[W, D], [-1, 0, 0]], left: [[0, D], [0, -1, 0]], right: [[W, 0], [0, 1, 0]] } as Record<Wall, [Vec2, Vec3]>)[w];
          walls[w] = brickBands(wasm, own, walls[w], s.brickBands, s, {
            wall: w, length: L, floor: top, top: sloped ? zTop : z1, eave: z1, sink, clear, ends: Math.max(posts, quoins ? DETAIL.quoinLong + 0.6 : 0),
            place: (section, n0, n1) => onWallShape(w, section, n0, n1),
            upright: (ring, za, zb) => sweep(ring, dir, [nx, ny, 0], [ox, oy, 0], [0, 0, 1], za, zb),
            // Stretched out from a plane `deep` behind the face.
            raise: (solid, deep, out) => {
              const at = [nx > 0 ? W - deep : nx < 0 ? deep : 0, ny > 0 ? D - deep : ny < 0 ? deep : 0, 0] as Vec3, f = (deep + out) / deep;
              return own(own(own(solid.translate([-at[0], -at[1], 0])).scale([nx ? f : 1, ny ? f : 1, 1])).translate(at));
            },
            mitre: (solid) => mitred(w, solid),
          }, b);
        }
      }
      if (s.trims) {
        const sink = sinkOf(b, s, t), ends = Math.max(R.pilasters || R.panels ? RELIEF.pilaster : 0, quoins ? DETAIL.quoinLong + 0.4 : 0);
        for (const w of WALLS) {
          const L = wallLength(s, w), clear = [...wallTaken(b, s, w, place).map((q) => q.box), ...s.adverts.filter((a) => a.wall === w).map((a): Rect => [a.start - 0.5, a.from - 0.5, a.end + 0.5, a.to + 0.5])];
          // Where the railings beside a balcony meet the wall.
          if (s.n > 1 && w === 'front' && b.upper[s.n - 2].balcony && !b.upper[s.n - 2].balconyAll) { const r = KIT.railInset + KIT.railThick + 0.5; clear.push([-9, -9, r, KIT.railHeight + 2.5], [L - r, -9, L + 9, KIT.railHeight + 2.5]); }
          walls[w] = trimStrips(wasm, own, walls[w], s.trims, {
            wall: w, length: L, height: s.height, windows: windowBoxes(s, w), clear, foot, head: s.height - R.cornice, ends: [ends, ends], floor: top, sink,
            place: (section, n0, n1) => onWallShape(w, section, n0, n1), mitre: (solid) => mitred(w, solid),
          });
        }
      }
      for (const a of s.adverts) {
        const main = textureOf(s, a.wall), origin = bandTop(s, top);
        const coats = advertCoats(wasm, own, a, { bottom: top, sink: sinkOf(b, s, t), brick: isBrick(main) ? { course: courseOf(main, b), origin } : null });
        if (coats.length) walls[a.wall as Wall] = own(walls[a.wall as Wall].add(mitred(a.wall as Wall, own(Manifold.union(coats.map((q) => painted(own, onWallShape(a.wall as Wall, q.section, q.from, q.to), q.paint)))))));
      }
      // Lettering: raised from the face, its foot in the joints of the texture, or cut into it.
      {
        const sink = sinkOf(b, s, t);
        for (const l of s.lettering) {
          // In the colour of the trim, so it reads on the wall.
          const letters = painted(own, l.cut ? lettersOn(l.wall, l.text, l.height, l.at, top + l.up, -LETTERING.depth, 1) : lettersOn(l.wall, l.text, l.height, l.at, top + l.up, -sink, LETTERING.depth), 'trim');
          walls[l.wall] = own(l.cut ? walls[l.wall].subtract(letters) : walls[l.wall].add(letters));
        }
      }
      // The stones round the ends of a passage.
      for (const o of s.openings) if (o.slots) walls[o.wall] = withRim(toolsOf(wasm, own), walls[o.wall], o as WallHole, sinkOf(b, s, t), (section, from, to) => onWallShape(o.wall, own(section.translate([o.at, top + o.sill])), from, to));
      for (const o of s.openings) if (o.mouth) walls[o.wall] = withStones(toolsOf(wasm, own), walls[o.wall], o.mouth, sinkOf(b, s, t), (section, from, to) => onWallShape(o.wall, own(section.translate([o.at, top])), from, to));
      // Sills, lintels and shutters standing out of the face; a door's leaf in the back of its doorway.
      {
        const sink = sinkOf(b, s, t);
        for (const o of s.openings) {
          const surround = hasSurround(o);
          if (!o.state && !o.ledge && !o.lintel && !o.shutters && !o.boxed && !o.jambs && !surround && (o.type !== 'door' || o.leaf === 'open')) continue;
          const shapes = shapesOf(o, sink);
          const placed = (r: Relief) => {
            const q = onWallShape(o.wall, r.section, r.from, r.to);
            // Joints between bricks standing over an opening: mortar, as in the wall.
            return r.cut && !r.paint ? tagged(own, q, 'brick', 1) : painted(own, q, r.paint);
          };
          const add = shapes.relief.filter((r) => !r.cut).map(placed);
          const cut = shapes.relief.filter((r) => r.cut).map(placed);
          // Round a set-back window the frame is part of the wall: a moulding in two steps.
          if (surround) {
            // Round the opening only: its bars are the insert's.
            const section = own(shapes.frame!.section.subtract(shapes.hole));
            const inner = own(shapes.hole.offset(KIT.trim * 0.55, o.shape === 'square' ? 'Miter' : 'Round', 2, 64));
            add.push(painted(own, onWallShape(o.wall, section, -sink, TRIM.out * 0.6), 'trim'), painted(own, onWallShape(o.wall, own(section.subtract(inner)), -sink, TRIM.out), 'trim'));
          }
          if (shapes.leaf && o.swing) {
            // A leaf of its own, clear of its doorway all round, a pin up into the wall over it and one down
            // through the floor at its hinge side; it lies flat to print, its face up.
            const L = shapes.leaf,
              { play: pl, pin, length: len } = SWING;
            const CS = wasm.CrossSection;
            const rect2 = (a0: number, b0: number, a1: number, b1: number) => own(new CS([[[a0, b0], [a1, b0], [a1, b1], [a0, b1]]], 'Positive'));
            const zb = top + o.sill,
              zt = zb + o.height,
              hinge = o.at - o.width / 2 + pl + pin / 2;
            const section = own(CS.union([own(L.section.offset(-pl, 'Miter', 2)), rect2(hinge - pin / 2, zb + pl - len, hinge + pin / 2, zb + pl + 0.1), rect2(hinge - pin / 2, zt - pl - 0.1, hinge + pin / 2, zt - pl + len)]));
            let leaf = onWallShape(o.wall, section, L.from, L.to);
            const leafCuts = L.cuts.map((c) => onWallShape(o.wall, c, L.to - TRIM.deep, L.to + 0.5));
            if (L.glass) leafCuts.push(onWallShape(o.wall, L.glass, L.from - 0.5, L.to + 0.5));
            if (L.adds) leaf = own(leaf.add(own(Manifold.union(L.adds.map((q) => painted(own, onWallShape(o.wall, q.section, L.to - 0.1, q.to), q.paint))))));
            if (leafCuts.length) leaf = minus(leaf, ...leafCuts);
            const k = s.openings.indexOf(o) + 1;
            local({ id: 'leaf' + s.suffix + '-' + k, name: openingName(o, s.openings) + ' leaf' + s.label, role: 'door', solid: leaf, outward: OUTWARD[o.wall], apart: wallApart(o.wall), through: true, inset: -L.from });
            // Its slot over the doorway, through the wall so it prints with nothing over air (under the
            // door's frame, if it has one); its hole through the floor.
            cut.push(onWallShape(o.wall, rect2(hinge - pin / 2 - pl, zt - 0.5, hinge + pin / 2 + pl, zt - pl + len + pl), -t - 1, 1));
            // The wall's foot carries on under the doorway down into the groove: notched there for the pin, through it.
            // Under walls that lean out, the pin leans on below the floor: the notch as much wider.
            const below = len + pl + 2,
              slack = (grow * (Math.max(W, D) / 2) * below) / s.height;
            cut.push(onWallShape(o.wall, rect2(hinge - pin / 2 - pl - slack, zb - below, hinge + pin / 2 + pl + slack, zb + 0.5), -t - 1, 1));
            const hole = onWallShape(o.wall, rect2(hinge - pin / 2 - pl, zb - below, hinge + pin / 2 + pl, zb + 0.5), L.from - pl, L.to + pl);
            swingHoles.push({ n: s.n, ox: s.ox, oy: s.oy, solid: grow ? warpedThrough(hole) : hole });
          } else if (shapes.leaf && o.state !== 'bricked') {
            const L = shapes.leaf;
            const door = (q: Manifold) => painted(own, q, 'door');
            add.push(door(onWallShape(o.wall, L.section, L.from, L.to)));
            // Panels and planks sunk into its front; glass through its top.
            for (const c of L.cuts) cut.push(door(onWallShape(o.wall, c, L.to - TRIM.deep, L.to + 0.5)));
            if (L.glass) cut.push(door(onWallShape(o.wall, L.glass, L.from - 0.5, L.to + 0.5)));
            for (const q of L.adds ?? []) add.push(painted(own, onWallShape(o.wall, q.section, L.to - 0.1, q.to), q.paint));
          }
          if (add.length) walls[o.wall] = own(walls[o.wall].add(own(Manifold.union(add))));
          // At a few sizes a leaf that only touches its doorway comes out loose from the wall: there it goes a hair into it.
          if (shapes.leaf && !o.swing && o.state !== 'bricked') {
            const bodies = walls[o.wall].decompose();
            bodies.forEach((q) => q.delete());
            if (bodies.length > 1) walls[o.wall] = own(walls[o.wall].add(painted(own, onWallShape(o.wall, own(shapes.leaf.section.offset(0.02, 'Miter', 2)), shapes.leaf.from, shapes.leaf.to), 'door')));
          }
          if (cut.length) walls[o.wall] = minus(walls[o.wall], ...cut);
          // Boarded up, bricked up, or the glass of its door broken.
          const seat = { u: o.at, z0: top + o.sill, wall: t, k: KIT.trim, room: KIT.frame - KIT.trim - 0.3, place: (q: CrossSection, n0: number, n1: number) => onWallShape(o.wall, q, n0, n1) };
          if (o.state === 'boarded') {
            const boards = boardedUp(wasm, own, o as OutlinedOpening, seat);
            walls[o.wall] = own(walls[o.wall].add(own(Manifold.union(boards.add))));
            if (boards.cut.length) walls[o.wall] = minus(walls[o.wall], ...boards.cut);
            if (boards.on.length) walls[o.wall] = own(walls[o.wall].add(own(Manifold.union(boards.on))));
          } else if (o.state === 'bricked') {
            const [start, dir] = { front: [[0, 0], [1, 0]], back: [[W, D], [-1, 0]], left: [[0, D], [0, -1]], right: [[W, 0], [0, 1]] }[o.wall] as [Vec2, Vec2];
            const filled = brickedUp(wasm, own, o as OutlinedOpening, seat, { start, dir, inward: [-OUTWARD[o.wall][0], -OUTWARD[o.wall][1]], floor: top, kind: textureOf(s, o.wall), id: o.wall, settings: b });
            walls[o.wall] = own(walls[o.wall].add(filled));
          } else if (o.state === 'broken' && shapes.leaf?.glass) {
            const glass = brokenLight(wasm, own, o as OutlinedOpening, seat, shapes.leaf.glass);
            if (glass.length) walls[o.wall] = own(walls[o.wall].add(own(Manifold.union(glass))));
          }
          if (shapes.key) walls[o.wall] = own(walls[o.wall].add(placed(shapes.key)));
        }
      }
      // Plants up the walls: each storey's part of them, round all that is on its wall.
      for (const c of b.climbers) {
        const w = c.wall as Wall, layers = foliage.get(c)!, ground = storeys[0], sink = sinkOf(b, s, t);
        const shift = wallStart(s, w) - wallStart(ground, w);
        if (top - ground.floor >= c.height) continue;
        const part = own(new wasm.CrossSection([[[0, top], [wallLength(s, w), top], [wallLength(s, w), z1], [0, z1]]], 'Positive'));
        // The plant as one, then onto the wall: much quicker than leaf by leaf.
        const grown = layers.map((q) => ({ q, section: own(own(q.section.translate([-shift, 0])).intersect(part)) })).filter(({ section }) => !section.isEmpty())
          .map(({ q, section }) => painted(own, onWallShape(w, section, -sink, q.to), q.paint));
        if (grown.length) walls[w] = own(walls[w].add(mitred(w, own(Manifold.union(grown)))));
      }
      for (const w of ['front', 'back', 'left', 'right'] as const)
        local(...cutWall({ id: w + s.suffix, name: WALL_NAMES[w] + ' wall' + s.label, role: 'wall', solid: dusted(own, wasm, walls[w]), outward: OUTWARD[w], apart: wallApart(w) }, w, s, { W, D, z0, zTop, top, z1 }));
      // Dividing walls on the ground floor: each from its groove in the base up
      // to the ceiling, between the walls, notched at its ends where the lip
      // of the roof or the floor above passes over them.
      if (s.garage)
        dividers(b).forEach((at, i) => {
          // There are dividing walls: there are rooms.
          const across = b.rooms!.along === 'width',
            lo = t + c,
            reach = lo + KIT.lip + c,
            far = (across ? D : W) - reach;
          let wall = underRoof(across ? box(at - t / 2, lo, z0, at + t / 2, D - lo, zTop) : box(lo, at - t / 2, z0, W - lo, at + t / 2, zTop));
          // The ceiling over a point along the wall, on either face of it: under a
          // roof that slopes across the wall, the lip on its low face is lower.
          const ceiling = (u: number, v: number) => ceilingAt(b, s, shape, across ? v : u, across ? u : v);
          const notch = (u0: number, u1: number) => {
            const faces = [at - t / 2 - 1, at + t / 2 + 1];
            const z = Math.min(...[u0, u1].flatMap((u) => faces.map((v) => ceiling(u, v)))) - KIT.lipDepth - c;
            return across ? box(at - t / 2 - 1, u0, z, at + t / 2 + 1, u1, zTop + 1) : box(u0, at - t / 2 - 1, z, u1, at + t / 2 + 1, zTop + 1);
          };
          if (storeys[s.n] || frameIds(b, storeys).length) wall = minus(wall, notch(lo - 1, reach), notch(far, (across ? D : W) - lo + 1));
          const part = dividerParts(b)[i];
          local(
            ...cutWall(
              {
                ...part,
                solid: wall,
                outward: across ? [1, 0, 0] : [0, 1, 0],
                apart: [0, 0, lift + APART.up],
                length: across ? D : W,
                cutFrame: across ? [[0, 1, 0], [1, 0, 0], [at - t / 2 - 2, 0, 0]] : [[1, 0, 0], [0, 1, 0], [0, at - t / 2 - 2, 0]],
              },
              'divide',
              { ...s, wallTexture: 'plain', wallTextures: {}, lowerTexture: 'none', openings: [], garage: false },
              { W, D, z0, zTop, top, z1 },
            ),
          );
        });
      const roofApart: Vec3 = [0, 0, lift + APART.up + APART.roof];

      // The roof, on the top storey.
      if (s.top) {
        const ov = { front: b.overhangFront, back: b.overhangBack, left: b.overhangLeft, right: b.overhangRight };
        if (b.roof === 'flat') {
          // A plate with its overhangs. Under it a frame drops between the
          // walls and keeps them square; its tabs go into pockets in the
          // underside of the roof, so nothing shows on top.
          let roofPlate = box(-ov.left, -ov.front, z1, W + ov.right, D + ov.back, z1 + rt);
          if (b.container !== 'none') roofPlate = own(roofPlate.add(containerRoof(W, D, z1 + rt, b.sign, { box, own, Manifold }, containerScale(b))));
          // Arched: the top a circular arc across it, the crown along the ridge, as thick as a flat roof at its edges.
          if (b.arch) {
            const along = b.ridge === 'depth';
            const [a0, a1] = along ? [-ov.left, W + ov.right] : [-ov.front, D + ov.back];
            const [l0, l1] = along ? [-ov.front - 1, D + ov.back + 1] : [-ov.left - 1, W + ov.right + 1];
            const c = (a1 - a0) / 2,
              h = b.arch,
              R = (c * c + h * h) / (2 * h);
            const mid = (a0 + a1) / 2,
              zc = z1 + rt + h - R;
            let drum = own(Manifold.cylinder(l1 - l0, R, R, 256));
            // The cylinder's axis along the ridge, its top at the crown.
            drum = along ? own(own(drum.rotate([-90, 0, 0])).translate([mid, l0, zc])) : own(own(drum.rotate([0, 90, 0])).translate([l0, mid, zc]));
            roofPlate = own(box(-ov.left, -ov.front, z1, W + ov.right, D + ov.back, z1 + rt + h).intersect(drum));
          }
          // A roof terrace: its railing in pockets in the top of the roof.
          for (const { panel, pockets, piece } of railingsOf(s).filter((r) => r.piece.id.startsWith('roofrail'))) {
            roofPlate = minus(roofPlate, ...pockets);
            local({ id: piece.id, name: piece.name, role: 'frame', solid: panel, outward: [...piece.out, 0], apart: [piece.out[0] * 10, piece.out[1] * 10, lift + APART.up + APART.roof + 15] });
          }
          if (b.roofLip !== 'none') {
            const { frame, holes } = lipFrame(W, D, { z1 }, { avoid: (q) => clearOfDividers(s)(q) || inCorner(b.roofDamage, { W, D, over: ov }, q.p, KIT.tabLength), high: KIT.tabRoof, lift: b.lift?.roof });
            roofPlate = minus(roofPlate, ...holes);
            const part: KitPart = { id: 'roof-frame', name: 'Roof frame', role: 'lip', solid: cutFrame(wasm, own, frame, b.roofDamage, damagePlace(null, 0, W, D, z1, ov)), lie: [0, 0, 0], apart: [0, 0, lift + APART.up + APART.roof / 2] };
            local(...cutFlat(part, plan && [plan.roofX, plan.roofY], [-ov.left, -ov.front]));
          }
          // It prints the right way up, its top on the plate side up.
          // Roofing felt in strips up to the back, each lapped in lengths: fine lines in the top.
          const rim = [-ov.left, -ov.front, W + ov.right, D + ov.back], finished = b.flatFinish && !b.arch && b.container === 'none';
          if (finished) {
            const seams = plan ? [plan.roofX.cuts.map((v) => v - ov.left), plan.roofY.cuts.map((v) => v - ov.front)] : [];
            roofPlate = feltOn(toolsOf(wasm, own), roofPlate, freeTop(toolsOf(wasm, own), rim, [], kerbed ? kerbWide() + 0.2 : 0), rim, z1 + rt, rt, seams, b);
          } else if (b.felt && !b.arch && b.container === 'none') {
            const w = b.textureJoint, zt = z1 + rt, deep = Math.min(b.textureDepth, rt / 3);
            const wide = DETAIL.felt, x0 = -ov.left, x1 = W + ov.right, y0 = -ov.front, y1 = D + ov.back;
            const n = Math.max(1, Math.round((x1 - x0) / wide)), step = (x1 - x0) / n, lap = 4 * wide;
            const lines: Manifold[] = [];
            for (let i = 0; i < n; i++) {
              if (i) lines.push(box(x0 + i * step - w / 2, y0 - 1, zt - deep, x0 + i * step + w / 2, y1 + 1, zt + 1));
              for (let y = y0 + lap * (i % 2 ? 0.5 : 0.85); y < y1 - 5; y += lap) lines.push(box(x0 + i * step, y - w / 2, zt - deep, x0 + (i + 1) * step, y + w / 2, zt + 1));
            }
            if (lines.length) roofPlate = minus(roofPlate, tagged(own, own(Manifold.union(lines)), 'felt', 1, 'roof'));
          }
          if (kerbed) {
            roofPlate = kerbOn(toolsOf(wasm, own), roofPlate, rim, [], z1 + rt, b.roofKerb!, b.roofEdge);
            kerbs.push({ test: /^roof(-\d+)?$/, top: z1 + rt, high: b.roofKerb!, outer: [rim[0] + s.ox, rim[1] + s.oy, rim[2] + s.ox, rim[3] + s.oy] });
          }
          roofPlate = withRooflights(roofPlate, null, z1);
          if (b.roofDamage) roofPlate = damagedRoof(wasm, own, roofPlate, b.roofDamage, damagePlace(null, 0, W, D, z1, ov), b, 'plain', b.unfinished?.roof === 'bare');
          const roof: KitPart = { id: 'roof', name: 'Flat roof', role: 'roof', solid: roofPlate, lie: [0, 0, 0], apart: roofApart };
          local(...cutFlat(roof, plan && [plan.roofX, plan.roofY], [-ov.left, -ov.front], undefined, finished ? { top: z1 + rt, thick: rt } : undefined));
        } else if (shape.vault) {
          local(...barrelVault(W, D, z1, ov, roofApart));
        } else {
          // Each panel lies on the walls at the pitch, as thick as the roof, and
          // reaches past the walls by the overhang of each side.
          for (const p of shape.panels) {
            const [dx, dy] = p.dir;
            const T = p.t,
              cosA = 1 / Math.hypot(T, 1);
            const len = Math.hypot(T * dx, T * dy, 1);
            // Low enough for a steep panel's overhang.
            let panel = box(-ov.left, -ov.front, z1 - 60 - 6 * BUILDING_LIMITS.overhangFront[1], W + ov.right, D + ov.back, z1 + shape.rise + 60);
            panel = trim(panel, [-T * dx, -T * dy, 1], (z1 - T * p.s0) / len);
            panel = trim(panel, [T * dx, T * dy, -1], -(z1 - T * p.s0 + rt / cosA) / len);
            for (const [n, off] of keepsOf(p, z1)) panel = trim(panel, n, off);
            // Tiles or corrugations in its top, starting at the eave.
            if (b.roofTexture !== 'plain') {
              const joints = roofJoints(
                wasm,
                own,
                panel,
                {
                  dir: p.dir,
                  t: T,
                  eave: [dx * p.s0, dy * p.s0],
                  topAt: (x, y) => z1 + T * (dx * x + dy * y - p.s0) + rt / cosA,
                  bounds: panel.boundingBox(),
                  thick: rt,
                },
                b,
                b.roofTexture,
              );
              // With ridge tiles the panel is made whole once they are on it: once is enough.
              if (joints) panel = b.ridgeTiles ? own(panel.subtract(joints)) : whole(own(panel.subtract(joints)));
            }
            if (b.ridgeTiles) panel = ridged(panel, p, z1, W, D, ov);
            const deg = (Math.atan(T) * 180) / Math.PI;
            // The two panels of a two-sided roof also part at the ridge.
            const ridge: Vec3 = p.apart ?? (p.keeps ? [-dx * APART.ridge, -dy * APART.ridge, 0] : [0, 0, 0]);
            const lie: Vec3 = [-deg * dy, deg * dx, 0];
            // Under it a frame, as under a flat roof, following the pitch: its
            // tabs stand square to the panel, in pockets in its underside.
            if (b.roofLip !== 'none' && !shape.saw && !shape.mitred) {
              const { frame, holes } = lipFrame(W, D, { z1, T, dir: p.dir, s0: p.s0 }, { keeps: p.keeps, avoid: (q) => clearOfDividers(s)(q) || inCorner(b.roofDamage, { W, D, over: ov }, q.p, KIT.tabLength), high: KIT.tabRoof, lift: b.lift?.roof });
              panel = minus(panel, ...holes);
              const part: KitPart = { id: p.id + '-frame', name: p.name.replace('Roof panel', 'Roof frame'), role: 'lip', solid: cutFrame(wasm, own, frame, b.roofDamage, damagePlace(p, shape.panels.indexOf(p), W, D, z1, ov)), lie, apart: add3([0, 0, lift + APART.up + APART.roof / 2], ridge) };
              local(...cutFlat(part, plan && [plan.roofX, plan.roofY], [-ov.left, -ov.front]));
            }
            panel = withRooflights(panel, p, z1);
            if (b.roofDamage) panel = damagedRoof(wasm, own, panel, b.roofDamage, damagePlace(p, shape.panels.indexOf(p), W, D, z1, ov), b, b.roofTexture, b.unfinished?.roof === 'bare');
            // Laid flat on its underside: it prints top up, the texture crisp.
            const roof: KitPart = { id: p.id, name: p.name, role: 'roof', solid: panel, lie, apart: add3(roofApart, ridge) };
            local(...cutFlat(roof, plan && [plan.roofX, plan.roofY], [-ov.left, -ov.front]));
          }
          // One that lifts off is held together by frames under its ridge.
          if (tied(b)) for (const p of tieParts(b.lift!.ties, tieRoom(b, storeys), z1)) local({ id: p.id, name: p.name, role: 'lip', solid: p.make(toolsOf(wasm, own)), ...facing(p.pose as Vec3), apart: [0, 0, lift + APART.up + APART.roof / 4] });
          if (shape.saw) for (const light of northLights(W, D, z1, roofApart)) local(...cutFlat(light, plan && [plan.roofX, plan.roofY], [-ov.left, -ov.front]));
        }
        if (b.chimney) local(...chimneyPart(W, D, z1, ov, roofApart));
        b.dormers.forEach((d, i) => local(...dormerPart(d, i, z1, roofApart)));
        if (b.gutters) local(...gutterParts(W, D, z1, ov, roofApart));
      }

      // The floor of the storey above: it covers this storey like a flat
      // roof, a lip under it inside these walls, and a groove on top where
      // the walls of the next storey stand.
      const above = storeys[s.n];
      if (above) {
        const slabTop = z1 + KIT.slab;
        // A balcony: the floor reaches out in front, over the garage front; or all round.
        const bal = b.upper[above.n - 2].balcony,
          band = bandOf(b, b.upper[above.n - 2], s),
          side = b.upper[above.n - 2].balconyAll ? bal : band;
        let slab = box(b.upper[above.n - 2].balconyAll ? -bal : 0, -bal, z1, W + (band ? 0 : side), D + (band ? 0 : side), slabTop);
        // A band round it, hiding the seam between the storeys: from the plate up it widens at 45°, then stands upright: one clean face, not a stack of thin lines.
        if (band) {
          const h = KIT.slab,
            e = Math.min(band, h * 0.45),
            ring = (by: number, za: number, zb: number) => box(-by, -by, za, W + by, D + by, zb);
          const foot = own(Manifold.hull([[0, z1], [e, z1 + e]].flatMap(([by, z]) => [[-by, -by, z], [W + by, -by, z], [W + by, D + by, z], [-by, D + by, z]] as Vec3[])));
          const body = own(Manifold.union([foot, ring(e, z1 + e - 0.01, slabTop)]));
          slab = own(slab.add(painted(own, minus(body, box(0.2, 0.2, z1 - 1, W - 0.2, D - 0.2, slabTop + 1)), 'trim')));
        }
        if (grow) slab = warpedOn(slab);
        for (const { panel, pockets, piece } of railingsOf(s).filter((r) => r.piece.id.startsWith('railing'))) {
          slab = minus(slab, ...pockets);
          local({ id: piece.id, name: piece.name, role: 'frame', solid: panel, outward: [...piece.out, 0], apart: [piece.out[0] * 10, piece.out[1] * 10, lift + APART.storey + 10] });
        }
        const ax = above.ox - s.ox,
          ay = above.oy - s.oy;
        // The frame under the floor: its tabs go through slots in the floor,
        // flush with its top, clear of the groove for the walls above.
        // Over walls that lean out the tabs lean on with the frame: where they come through the top of the floor is widened from the middle.
        const atTop = 1 + grow * (1 + KIT.slab / s.height);
        const groovedAt = (q: TabSpot) => {
          const r = KIT.tabLength / 2 + KIT.tabPlay + 1,
            w = KIT.tabThick / 2 + KIT.tabPlay + 1;
          const [hx, hy] = q.d[0] ? [r, w] : [w, r];
          const [x0, y0, x1, y1] = [W / 2 + (q.p[0] - hx - W / 2) * atTop, D / 2 + (q.p[1] - hy - D / 2) * atTop, W / 2 + (q.p[0] + hx - W / 2) * atTop, D / 2 + (q.p[1] + hy - D / 2) * atTop];
          const out = [ax - c, ay - c, ax + above.width + c, ay + above.depth + c],
            inn = [ax + t + c, ay + t + c, ax + above.width - t - c, ay + above.depth - t - c];
          const meets = x0 < out[2] && x1 > out[0] && y0 < out[3] && y1 > out[1];
          const within = x0 >= inn[0] && x1 <= inn[2] && y0 >= inn[1] && y1 <= inn[3];
          return meets && !within;
        };
        const lipped = lipFrame(W, D, { z1 }, { avoid: (q) => groovedAt(q) || clearOfDividers(s)(q), high: KIT.slab, through: true, lift: b.lift?.floors });
        // The step in front of the storey above, finished as a flat roof: nothing of the frame shows on it.
        const reach = band ? Math.min(band, KIT.slab * 0.45) : 0, edge = [-reach, -reach, W + reach, D + reach], T = toolsOf(wasm, own);
        const step = b.flatFinish && !grow && !bal && !b.stepRoof && Math.max(ax, ay, W - ax - above.width, D - ay - above.depth) >= 3;
        const hidden = step ? hiddenTabs(T, edge, [ax, ay, ax + above.width, ay + above.depth], slabTop, KIT.slab, lipped.holes, lipped.frame) : lipped;
        const frame = hidden.frame,
          holes = grow ? hidden.holes.map(warpedOn) : hidden.holes;
        const groove = minus(
          box(ax - c, ay - c, slabTop - g, ax + above.width + c, ay + above.depth + c, slabTop + 1),
          box(ax + t + c, ay + t + c, slabTop - g - 1, ax + above.width - t - c, ay + above.depth - t - c, slabTop + 2),
        );
        // Exploded, it hangs between the walls below and the walls above.
        const floorApart: Vec3 = [0, 0, lift + APART.storey - APART.up];
        // It prints the right way up, the groove open on top, the slots straight through.
        // Over walls that lean out it is made in its shape: it does not lean with them.
        // Its texture inside the walls above; a floor that leans with walls leaning out stays plain.
        const inside = [ax + t + c, ay + t + c, ax + above.width - t - c, ay + above.depth - t - c];
        let solid = grow ? minus(slab, groove, ...holes) : floored(minus(slab, groove, ...holes), inside, [], slabTop, above, [s.ox, s.oy], { thick: KIT.slab });
        // The balcony has the same floor, or its own: from behind its railing up to the walls above, and past their ends.
        const outside = above.floorTextures.balcony ?? above.floorTexture;
        if (bal && !grow && outside !== 'plain') {
          const edge = KIT.railInset + KIT.railThick + 1, all = b.upper[above.n - 2].balconyAll;
          const out = all ? [-bal + edge, -bal + edge, W + bal - edge, D + bal - edge] : [edge, -bal + edge, W - edge, Math.max(ay - c, -bal + edge)];
          const area = own(rectCs(out).subtract(rectCs([ax - c, ay - c, ax + above.width + c, ay + above.depth + c])));
          if (out[3] - out[1] > 4 && !area.isEmpty()) solid = floorFinish(wasm, own, solid, area, slabTop, b, outside, 2, { thick: KIT.slab });
        }
        const floorPlan = plan && [plan['floor' + above.n + 'X'], plan['floor' + above.n + 'Y']];
        const from: Vec2 = [-side - (W / 2) * grow, -(bal || side) - (D / 2) * grow];
        if (step) {
          const clear = reliefOut(b, above.relief) + 0.6, taken = [[ax - clear, ay - clear, ax + above.width + clear, ay + above.depth + clear]];
          solid = feltOn(T, solid, freeTop(T, edge, taken, b.roofKerb ? kerbWide() + 0.2 : reach), edge, slabTop, KIT.slab, floorPlan ? floorPlan.map((q, i) => q.cuts.map((v) => v + from[i])) : [], b);
          if (b.roofKerb && !railingsOf(s).length) {
            solid = kerbOn(T, solid, edge, taken, slabTop, b.roofKerb, b.roofEdge);
            kerbs.push({ test: new RegExp('^floor' + above.n + '(-\\d+)?$'), top: slabTop, high: b.roofKerb, outer: [edge[0] + s.ox, edge[1] + s.oy, edge[2] + s.ox, edge[3] + s.oy] });
          }
        }
        const floor: KitPart = { id: 'floor' + above.n, name: 'Floor of storey ' + above.n, role: 'floor', solid, lie: [0, 0, 0], apart: floorApart, ...(grow && { shaped: true }) };
        local(...cutFlat(floor, floorPlan, from, undefined, step ? { top: slabTop, thick: KIT.slab } : undefined));
        local(...buildStepRoofs(toolsOf(wasm, own), b, stepRoofs(b, s, above), slabTop, lift + APART.storey + 8));
        local(...cutFlat({ id: 'floor' + above.n + '-frame', name: 'Floor frame, storey ' + above.n, role: 'lip', solid: grow ? warpedOn(frame) : frame, lie: [0, 0, 0], apart: [0, 0, lift + APART.storey - APART.up - 10], ...(grow && { shaped: true }) }, floorPlan, [0, 0]));
      }

      // Corner braces: an L in each inside corner, on the floor against both
      // walls. Each prints lying on the leg along the front or back wall.
      for (const q of braceCorners(b, s, doors)) {
        const k = KIT.brace,
          lo = t + c;
        const alongX = q.sy > 0 ? [lo, lo + k] : [D - lo - k, D - lo],
          alongY = q.sx > 0 ? [lo, lo + k] : [W - lo - k, W - lo];
        const zb = top + Math.min(s.height - KIT.lipDepth - 1, KIT.braceHeight);
        const brace = own(Manifold.union([box(q.x[0], alongX[0], top, q.x[1], alongX[1], zb), box(alongY[0], q.y[0], top, alongY[1], q.y[1], zb)]));
        local({ id: 'brace' + s.suffix + '-' + q.key, name: 'Corner brace, ' + q.name + s.label, role: 'brace', solid: brace, lie: [q.sy > 0 ? 90 : -90, 0, 0], apart: [0, 0, lift + APART.up] });
      }

      if (s.garage && (b.door === 'roller' || b.door === 'panel'))
        for (const door of doors) {
          // A plate behind the opening, standing on the floor inside: with ribs
          // facing out through the opening like the slats of a roller door, or
          // in panels with shallow grooves between them, as an up-and-over door.
          const x0 = door.x - KIT.margin,
            x1 = door.x + door.width + KIT.margin;
          let insert = box(x0, t, top, x1, t + KIT.insert, top + door.height + KIT.margin);
          if (b.door === 'roller') {
            const ribs: Manifold[] = [];
            for (let z = top + KIT.ribPitch / 2; z + 1.6 <= top + door.height; z += KIT.ribPitch)
              ribs.push(box(door.x + 0.5, t - KIT.rib, z, door.x + door.width - 0.5, t, z + 1.6));
            if (ribs.length) insert = own(insert.add(own(Manifold.union(ribs))));
          } else {
            // A face proud of the plate through the opening, four panels high.
            let face = box(door.x + 0.5, t - KIT.rib, top, door.x + door.width - 0.5, t + 0.01, top + door.height - 0.5);
            const grooves = [1, 2, 3].map((k) => box(door.x - 1, t - KIT.rib - 1, top + (k * door.height) / 4 - 0.5, door.x + door.width + 1, t - KIT.rib + 0.6, top + (k * door.height) / 4 + 0.5));
            face = minus(face, ...grooves);
            insert = own(insert.add(face));
          }
          local({ ...doorPart(door, doors, b), solid: insert, outward: [0, -1, 0], apart: [0, APART.door, 0] });
        }
      // Bay numbers: a plaque above each garage door, its number raised in
      // seven segments like the numbers on a pit wall. Glued to the wall.
      for (const q of plaquePlaces(b, doors, s)) {
        const [pw, ph, pt] = KIT.plaque;
        let plaque = box(q.x, q.y, q.z, q.x + pw, q.y + pt, q.z + ph);
        const digits = String(q.number).split('');
        const dw = 5,
          dh = 7,
          st = 1,
          gap = 1.6,
          raise = 0.8;
        const total = digits.length * dw + (digits.length - 1) * gap;
        const segs: Manifold[] = [];
        digits.forEach((ch, k) => {
          const x = q.x + pw / 2 - total / 2 + k * (dw + gap),
            z = q.z + (ph - dh) / 2;
          const seg = {
            a: [x, z + dh - st, x + dw, z + dh],
            g: [x, z + dh / 2 - st / 2, x + dw, z + dh / 2 + st / 2],
            d: [x, z, x + dw, z + st],
            f: [x, z + dh / 2, x + st, z + dh],
            b: [x + dw - st, z + dh / 2, x + dw, z + dh],
            e: [x, z, x + st, z + dh / 2],
            c: [x + dw - st, z, x + dw, z + dh / 2],
          };
          for (const name of SEGMENTS[Number(ch)]) {
            const [u0, v0, u1, v1] = seg[name as keyof typeof seg];
            segs.push(box(u0, q.y - raise, v0, u1, q.y + 0.01, v1));
          }
        });
        if (segs.length) plaque = own(plaque.add(painted(own, own(Manifold.union(segs)), 'trim')));
        local({ id: q.id, name: q.name, role: 'frame', solid: plaque, outward: [0, -1, 0], apart: [0, -APART.out - 10, 0] });
      }
      // Frames: a band around the opening on the outside of the wall, open at
      // the bottom for a door; a window gets bars between its panes, a cross
      // for 2 × 2.
      const { trim: k, trimDepth: fd, bar } = KIT;
      s.openings.forEach((o, i) => {
        if (insertOf(o) === 'sash') {
          // Set back in the wall: an insert lying in the hole, its back flush with the inside.
          const layers = sashLayers(wasm, own, o as OutlinedOpening, { u: o.at, z0: top + o.sill, wall: t }).map((q) => onWallShape(o.wall, q.section, -t, -t + q.high));
          local({ id: 'sash' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' sash' + s.label, role: 'frame', solid: o.state ? brokenWindow(wasm, own, o as OutlinedOpening, { u: o.at, z0: top + o.sill, wall: t, k: KIT.trim, room: 0, place: (q, n0, n1) => onWallShape(o.wall, q, n0, n1) }) : whole(own(Manifold.union(layers))), outward: OUTWARD[o.wall], apart: add3(wallApart(o.wall), scale3(OUTWARD[o.wall], -APART.frame)), through: true, inset: t });
          return;
        }
        if (!insertOf(o)) return;
        const u0 = o.at - o.width / 2,
          u1 = o.at + o.width / 2,
          za = top + o.sill,
          zb = za + o.height;
        const bottom = o.type === 'window' ? za - k : za;
        // A framed opening has its frame drawn; a window has its panes.
        const grouped = o.group ? shapesOf(o).frame! : null;
        let frame = grouped ? (grouped.over ? own(onWallShape(o.wall, grouped.section, 0, fd).add(onWallShape(o.wall, grouped.over.section, 0, grouped.over.to))) : onWallShape(o.wall, grouped.section, 0, fd)) : o.shape === 'square' ? minus(onWall(o.wall, u0 - k, u1 + k, 0, fd, bottom, zb + k), onWall(o.wall, u0, u1, -1, fd + 1, za, zb)) : onWallShape(o.wall, shapesOf(o).frame!.section, 0, fd);
        if (!grouped && o.shape === 'square' && o.type === 'window' && o.across! * o.up! > 1) {
          const bars: Manifold[] = [];
          for (let j = 1; j < o.across!; j++) {
            const u = u0 + (j * (u1 - u0)) / o.across!;
            bars.push(onWall(o.wall, u - bar / 2, u + bar / 2, 0, fd, za, zb));
          }
          for (let j = 1; j < o.up!; j++) {
            const z = za + (j * (zb - za)) / o.up!;
            bars.push(onWall(o.wall, u0, u1, 0, fd, z - bar / 2, z + bar / 2));
          }
          frame = own(frame.add(own(Manifold.union(bars))));
        }
        local({ id: 'frame' + s.suffix + '-' + (i + 1), name: openingName(o, s.openings) + ' frame' + s.label, role: 'frame', solid: frame, outward: OUTWARD[o.wall], apart: add3(wallApart(o.wall), scale3(OUTWARD[o.wall], APART.frame)) });
      });
      // A step in front of a door: a block against the side of the base, half
      // as high or as thick as set, a little wider than the door. It prints as it stands.
      if (s.n === 1)
        s.openings.forEach((o, i) => {
          if (!o.step) return;
          const [reach, wider] = stepOf(o);
          const n = o.steps ?? 1, high = Math.min(top, n * (thicknessOf('step') ?? top / (n + 1)));
          let solid = onWall(o.wall, o.at - o.width / 2 - wider, o.at + o.width / 2 + wider, m + reach, m, 0, high / n);
          // More steps: each over the one below, a tread further in, all one block.
          for (let k = 1; k < n; k++) solid = own(solid.add(onWall(o.wall, o.at - o.width / 2 - wider, o.at + o.width / 2 + wider, m + (reach * (n - k)) / n, m, 0, (high * (k + 1)) / n)));
          local({ id: 'step-' + (i + 1), name: openingName(o, s.openings) + ' step', role: 'buildingBase', solid, lie: [0, 0, 0], apart: scale3(OUTWARD[o.wall], APART.out) });
        });
      // A serving hatch: a counter under the window, a flap propped open over
      // it. Each is a plate on small fins: the fins' back edge lies on the
      // wall (or the window's frame) and sets the plate's angle, so it is
      // glued on square. Each prints flat, its top on the plate, the fins up.
      const ALONG = { front: [[0, 0], [1, 0]], back: [[W, D], [-1, 0]], left: [[0, D], [0, -1]], right: [[W, 0], [0, 1]] };
      const TURN = { front: 0, back: 180, left: 90, right: -90 };
      const hatchPlate = (o: BuildingOpening, { at, n0, deg, length, thick, fins: fl }: { at: number; n0: number; deg: number; length: number; thick: number; fins: number }) => {
        const [[ox, oy], [dx, dy]] = ALONG[o.wall];
        const out = OUTWARD[o.wall];
        const a = (deg * Math.PI) / 180,
          ca = Math.cos(a),
          sa = Math.sin(a);
        // In the wall's section: n out from the wall, z up. The plate's underside from the hinge out and down.
        const tip: Vec2 = [n0 + length * ca, at - length * sa];
        const plate: Ring = [[n0, at], tip, [tip[0] + thick * sa, tip[1] + thick * ca], [n0, at + thick / ca]];
        // Each fin reaches a little up into the plate, so the two are one body.
        const into = 0.4;
        const fin: Ring = [[n0, at + into], [n0 + fl * length * ca, at - fl * length * sa + into], [n0, at - HATCH.finDrop * fl * length]];
        const u0 = o.at - o.width / 2 - KIT.trim,
          u1 = o.at + o.width / 2 + KIT.trim;
        const origin: Vec3 = [ox, oy, 0],
          dir: Vec3 = [dx, dy, 0];
        const bits = [sweep(plate, out, [0, 0, 1], origin, dir, u0, u1)];
        // The fins beside the opening: on the frame's sides, or on the wall.
        const f = HATCH.fin;
        for (const [v0, v1] of [[u0 + 0.5, u0 + 0.5 + f], [u1 - 0.5 - f, u1 - 0.5]]) bits.push(sweep(fin, out, [0, 0, 1], origin, dir, v0, v1));
        return { solid: own(Manifold.union(bits)), turn: [TURN[o.wall], 180 - deg] };
      };
      s.openings.forEach((o, i) => {
        const za = top + o.sill,
          zb = za + o.height;
        const where = openingName(o, s.openings);
        const apart = add3(wallApart(o.wall), scale3(OUTWARD[o.wall], APART.frame + 8));
        if (o.counter) {
          const { solid, turn } = hatchPlate(o, { at: (o.frame ? za - k : za) - HATCH.counter[1], n0: 0, deg: 0, length: HATCH.counter[0], thick: HATCH.counter[1], fins: 0.9 });
          local({ id: 'counter' + s.suffix + '-' + (i + 1), name: where + ' counter' + s.label, role: 'frame', solid, turn, apart });
        }
        if (o.flap) {
          // A flap is a window's, which has its angle.
          const { solid, turn } = hatchPlate(o, { at: o.frame ? zb + k : zb + 1, n0: o.frame ? fd : 0, deg: o.flapAngle!, length: o.height + 2 * (o.frame ? k : 1), thick: HATCH.flap, fins: 0.8 });
          local({ id: 'flap' + s.suffix + '-' + (i + 1), name: where + ' flap' + s.label, role: 'door', solid, turn, apart: add3(apart, [0, 0, 8]) });
        }
        if (o.awning && o.awningShape === 'round') {
          // A rounded awning: a quarter round between two cheeks, hollow under a slope of 45° or less, so it prints
          // on its back without supports; its lower edge scalloped, every other stripe in the colour of the trim.
          const thick = HATCH.flap, A = o.awning, B = Math.min(A, Math.max(0.55 * o.height, 3 * thick)), n0 = o.frame ? fd : 0;
          const zt = o.frame ? zb + k : zb + 1 + thick, foot = zt - B, u0 = o.at - o.width / 2 - KIT.trim, wide = o.width + 2 * KIT.trim;
          const n = Math.max(3, 2 * Math.round((wide / AWNING.stripe - 1) / 2) + 1), w1 = wide / n, dip = Math.min(AWNING.scallop, w1 / 2, B / 4);
          const [[ox, oy], [dx, dy]] = ALONG[o.wall], out = OUTWARD[o.wall];
          const bow = own(new wasm.CrossSection([[[0, 0], ...Array.from({ length: 25 }, (_, q): Vec2 => [A * Math.cos((Math.PI * q) / 48), B * Math.sin((Math.PI * q) / 48)])]], 'Positive'));
          const run = (section: CrossSection, a: number, c: number) => sweep(own(section.translate([n0, foot])), out, [0, 0, 1], [ox, oy, 0], [dx, dy, 0], a, c);
          const under = own(new wasm.CrossSection([[[-1, -1], [A - thick, -1], [A - thick, 0], [0, B - thick], [-1, B - thick]]], 'Positive'));
          const line = own(own(bow.offset(1, 'Miter', 2, 64)).subtract(own(bow.offset(-AWNING.deep, 'Miter', 2, 64)))), half = Math.max(0.4, 0.5 * detailScale()) / 2;
          // Between two scallops, up from the lower edge, in front only.
          const nicks = Array.from({ length: n }, (_, j): Ring => {
            const a = u0 + j * w1;
            return [[a - 0.01, foot - 1], [a + w1 + 0.01, foot - 1], [a + w1 + 0.01, foot + dip], ...Array.from({ length: 11 }, (_, q): Vec2 => [a + w1 - (w1 * (q + 1)) / 12, foot + dip - dip * Math.sin((Math.PI * (q + 1)) / 12)]), [a - 0.01, foot + dip]];
          });
          const body = minus(run(bow, u0, u0 + wide), run(under, u0 + HATCH.fin, u0 + wide - HATCH.fin),
            ...Array.from({ length: n - 1 }, (_, j) => run(own(line.intersect(own(new wasm.CrossSection([[[0.5, -1], [A + 1, -1], [A + 1, B + 1], [0.5, B + 1]]], 'Positive')))), u0 + (j + 1) * w1 - half, u0 + (j + 1) * w1 + half)),
            onWallShape(o.wall, own(new wasm.CrossSection(nicks, 'NonZero')), n0 + A / 2, n0 + A + 1));
          const second = own(Manifold.union(Array.from({ length: (n - 1) / 2 }, (_, j) => onWall(o.wall, u0 + (2 * j + 1) * w1, u0 + (2 * j + 2) * w1, n0 - 1, n0 + A + 5, foot - 5, zt + 5))));
          const solid = dusted(own, wasm, own(own(body.subtract(second)).add(painted(own, own(body.intersect(second)), 'trim'))));
          local({ id: 'awning' + s.suffix + '-' + (i + 1), name: where + ' awning' + s.label, role: 'door', solid, outward: OUTWARD[o.wall], apart: add3(apart, [0, 0, 8]) });
        } else if (o.awning) {
          // An awning: a sloping plate on two fins, its front edge hanging down in
          // scallops, every other stripe in the colour of the trim. It prints on its
          // smooth top: the fins and the front edge stand up from it.
          const deg = AWNING.slope, ca = Math.cos((deg * Math.PI) / 180), sa = Math.sin((deg * Math.PI) / 180), thick = HATCH.flap;
          const n0 = o.frame ? fd : 0, at = o.frame ? zb + k : zb + 1, length = o.awning / ca;
          const { solid: plate, turn } = hatchPlate(o, { at, n0, deg, length, thick, fins: 0.8 });
          const u0 = o.at - o.width / 2 - KIT.trim, wide = o.width + 2 * KIT.trim;
          const n = Math.max(3, 2 * Math.round((wide / AWNING.stripe - 1) / 2) + 1), w1 = wide / n;
          const out = n0 + o.awning + thick * sa, zt = at - o.awning * (sa / ca) + thick * ca, foot = at - o.awning * (sa / ca) - AWNING.hang;
          const dip = Math.min(AWNING.scallop, w1 / 2);
          const edges = Array.from({ length: n }, (_, j): Ring => {
            const a = u0 + j * w1;
            return [[a, zt], [a, foot + dip], ...Array.from({ length: 11 }, (_, q): Vec2 => [a + (w1 * (q + 1)) / 12, foot + dip - dip * Math.sin((Math.PI * (q + 1)) / 12)]), [a + w1, foot + dip], [a + w1, zt]];
          });
          const hang = onWallShape(o.wall, own(wasm.CrossSection.ofPolygons(edges, 'NonZero')), out - AWNING.edge, out);
          // A line between two stripes, cut into the top along the slope: a groove with sides at 45°, so it prints on the plate without a bridge.
          const [[ox, oy], [dx, dy]] = ALONG[o.wall], [nx, ny] = OUTWARD[o.wall], deep = AWNING.deep;
          const vee: Ring = [[0, -deep], [deep + 1, 1], [-deep - 1, 1]];
          const lines = Array.from({ length: n - 1 }, (_, j) => {
            const u = u0 + (j + 1) * w1;
            return sweep(vee, [dx, dy, 0], [nx * sa, ny * sa, ca], [ox + dx * u + nx * out, oy + dy * u + ny * out, zt], [nx * ca, ny * ca, -sa], -length - 3 * thick, 2);
          });
          const whole2 = minus(own(plate.add(hang)), ...lines);
          const second = own(Manifold.union(Array.from({ length: (n - 1) / 2 }, (_, j) => onWall(o.wall, u0 + (2 * j + 1) * w1, u0 + (2 * j + 2) * w1, -5, out + 5, foot - 20, at + 20))));
          const solid = own(own(whole2.subtract(second)).add(painted(own, own(whole2.intersect(second)), 'trim')));
          local({ id: 'awning' + s.suffix + '-' + (i + 1), name: where + ' awning' + s.label, role: 'door', solid, turn, apart: add3(apart, [0, 0, 8]) });
        }
      });
      // The sign: a board along the top of the front wall of the ground floor, under the eaves, in the middle.
      if (s.n === 1 && b.sign === 'fascia') {
        const sx0 = (W - b.signWidth) / 2,
          sx1 = (W + b.signWidth) / 2;
        // Under a sloped roof that reaches down past the wall, the sign stops under its underside.
        const cap = Math.min(z1, ...[sx0, sx1].flatMap((x) => [0, -HATCH.sign].map((y) => ceilingAt(b, s, shape, x, y)))) - 0.01;
        // The board in the colour of the doors, its letters in the trim's.
        let sign = painted(own, onWall('front', sx0, sx1, 0, HATCH.sign, cap - b.signHeight, cap), 'door');
        // Its text raised on its face, or cut into it: the face prints up.
        if (b.signText) {
          const h = fitHeight(b.signText, b.signWidth - 4, b.signHeight - 4), z = cap - b.signHeight / 2;
          const letters = painted(own, lettersOn('front', b.signText, h, W / 2, z, HATCH.sign - (b.signCut ? LETTERING.depth : 0.01), HATCH.sign + (b.signCut ? 1 : LETTERING.depth)), 'trim');
          sign = own(b.signCut ? sign.subtract(letters) : sign.add(letters));
        }
        local({ id: 'sign', name: 'Sign', role: 'wall', solid: sign, outward: [0, -1, 0], apart: add3(wallApart('front'), [0, -APART.frame, 0]) });
      }
      // Walls that lean out: everything of this storey widens with the height
      // above its floor, the same way for every part, so they still meet;
      // its roof and frame above the eaves as wide as the tops of the walls.
      if (s.lean) {
        // Widening by one factor in x and y keeps every flat face flat, so the
        // parts still meet; a wall leans out as far as it is from the middle.
        const cx = W / 2,
          cy = D / 2,
          f = grow;
        // Its outside leans out by (its distance from the middle) × f over
        // the height, its inside a little less. A wall lies on its inside, a
        // frame or a sign on its back against the wall's outside, a door's leaf on its back as far in.
        const angle = (w: Wall, inset: number) => (Math.atan(((w === 'front' || w === 'back' ? cy : cx) - inset) * f / s.height) * 180) / Math.PI;
        const LIE = { front: (a: number): Vec3 => [-90 - a, 0, 0], back: (a: number): Vec3 => [90 + a, 0, 0], left: (a: number): Vec3 => [0, 90 + a, 0], right: (a: number): Vec3 => [0, -90 - a, 0] };
        const wallOf = (out: Vec3) => WALLS.find((w) => OUTWARD[w].every((v, i) => v === out[i]));
        for (let i = 0; i < own2.length; i++) {
          const part = own2[i];
          if (part.shaped) continue;
          const w = part.outward && !part.lie && !part.turn ? wallOf(part.outward) : null;
          own2[i] = { ...part, solid: part.through ? warpedThrough(part.solid) : warped(part.solid), ...(w && { lie: LIE[w](angle(w, part.inset ?? (part.role === 'wall' ? t : 0))) }) };
        }
      }
      // Into place on the storey below.
      for (const part of own2) parts.push(s.ox || s.oy ? { ...part, solid: own(part.solid.translate([s.ox, s.oy, 0])) } : part);
    }
    // The stepped gable's face: the bricks or stones of its wall, a stone along the top of each step, a planked hatch under the highest.
    const dressedGable = (board: Manifold, pts: readonly Vec2[], top: (typeof storeys)[number]) => {
      const T = GABLE_FRONT.thick, [ox, oy] = [top.ox, top.oy], out = DETAIL.quoinOut, high = DETAIL.gableStone;
      const steps = Array.from({ length: (pts.length - 2) / 2 }, (_, k): [number, number, number] => [pts[3 + 2 * k][0], pts[2 + 2 * k][0], pts[2 + 2 * k][1]]);
      const face = (ring: Ring, n0: number, n1: number) => sweep(ring, [1, 0, 0], [0, 0, 1], [ox, oy - T, 0], [0, -1, 0], n0, n1);
      const rect = (u0: number, v0: number, u1: number, v1: number): Ring => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      const kind = textureOf(top, 'front'), foot = pts[0][1], W = pts[1][0], peak = Math.max(...steps.map((q) => q[2]));
      let solid = board;
      const deep = Math.min(b.textureDepth, T / 3),
        rows0 = top.floor + (b.standType === 'none' ? 0 : b.standHeight);
      if (['brick', 'block', 'stone', 'ashlar'].includes(kind)) {
        const joints = jointPolygons(kind, [0, W], [foot, peak], b, 1, rows0);
        const cut = own(own(new wasm.CrossSection(joints, 'Positive')).extrude(deep + 1));
        solid = minus(solid, tagged(own, own(cut.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, ox, oy - T + deep, 0, 1])), kind, 1));
      }
      // A pattern laid in mortar, and wear; a gable on a wall of boards or sheet stays smooth, as it is.
      if (['brick', 'block', 'stone', 'ashlar', 'plain'].includes(kind) || isLaid(kind))
        solid = minus(solid, ...faceCuts(wasm, own, kind, { ...b, textureDepth: deep, textureRelief: 0 }, { place: 'wall', x: [0, W], y: [foot, peak], yOrigin: rows0, seed: 1, most: roomIn(T, b), at: (q) => own(q.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, ox, oy - T - 1, 0, 1])) }));
      const on: Manifold[] = steps.map(([u0, u1, z]) => face(rect(u0, z - high, u1, z), -T / 2, out));
      // The hatch, where the highest step has room for it.
      const [m0, m1] = steps[(steps.length - 1) / 2], mid = (m0 + m1) / 2, w = Math.min(DETAIL.gableHatch, 0.8 * (m1 - m0)), h = w * 1.35;
      const z0 = foot + GABLE_FRONT.glue + 2 * high;
      const doors: Manifold[] = [];
      if (w > 2.5 * high && z0 + h + 2 * high < Math.min(...steps.filter(([a, c]) => a < mid + w / 2 + high && c > mid - w / 2 - high).map((q) => q[2]))) {
        const edge = high * 0.6;
        on.push(minus(face(rect(mid - w / 2 - edge, z0 - edge, mid + w / 2 + edge, z0 + h + edge), -T / 2, out), face(rect(mid - w / 2, z0, mid + w / 2, z0 + h), -T, out + 1)));
        const planks = Math.max(2, Math.round(w / 4));
        doors.push(minus(face(rect(mid - w / 2, z0, mid + w / 2, z0 + h), -T / 2, out / 2), ...Array.from({ length: planks - 1 }, (_, i) => { const u = mid - w / 2 + ((i + 1) * w) / planks; return face(rect(u - 0.3, z0 - 1, u + 0.3, z0 + h + 1), 0, out); })));
      }
      if (doors.length) solid = own(solid.add(painted(own, own(Manifold.union(doors)), 'door')));
      return own(solid.add(painted(own, own(Manifold.union(on)), 'trim')));
    };
    // A billboard: a board standing on the roof just inside its front edge,
    // over the middle of the top storey, its foot following the roof; two
    // fins behind it rest on the roof and hold it upright. The board prints on
    // its back, its face up; the fins are parts of their own, lying on their
    // side, each glued flat against the back of the board, 3 mm in from its end
    // (a groove there would open onto the plate and print over air).
    if (b.sign === 'billboard') {
      // There is always the ground floor.
      const tops = storeys.at(-1)!;
      const roofs = own(Manifold.union(parts.filter((p) => p.role === 'roof').map((p) => p.solid)));
      const { fin: [fl, fh, fw], inset, dip } = HATCH.billboard;
      const x0 = tops.ox + (tops.width - b.signWidth) / 2,
        x1 = x0 + b.signWidth;
      // The top of the roof across the board at y: the roof is level along the front.
      const topAt = (y: number) => {
        const probe = box(x0, y - 0.05, 0, x1, y + 0.05, 1e4);
        const hit = own(roofs.intersect(probe));
        return hit.isEmpty() ? null : hit.boundingBox().max[2];
      };
      const yf = tops.oy - b.overhangFront + inset,
        yb = yf + HATCH.sign;
      const zf = topAt(yf),
        zb = topAt(yb),
        zc = topAt(yb + fl);
      if (zf === null || zb === null || zc === null) throw Error('There is no roof under the billboard.');
      // The roof's surface there, a plane through its top at the front of the
      // board and behind the fins (a texture is only cut into it): the
      // board and the fins stand on that plane.
      const k = (zc - zf) / (yb + fl - yf),
        n = Math.hypot(k, 1);
      const foot = Math.min(zf, zb, zc) - dip;
      const top = Math.max(zf, zb) + b.signHeight;
      let board = painted(own, box(x0, yf, foot, x1, yb, top), 'door');
      // The fins: against the back of the board, no higher than it.
      const finTop = Math.min(zb + fh, top - 1.5);
      const finAt = [x0 + 3, x1 - 3 - fw];
      // Its text, raised on its face or cut into it: the face prints up. The text's frame: x along, y up, z out of the face.
      if (b.signText) {
        const h = fitHeight(b.signText, b.signWidth - 4, b.signHeight - 4);
        const letters = painted(own, own(raisedText(wasm, own, b.signText, h, [0, 0], ...letterDepth(b.signCut)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, (x0 + x1) / 2, yf, Math.max(zf, zb) + b.signHeight / 2, 1])), 'trim');
        board = own(b.signCut ? board.subtract(letters) : board.add(letters));
      }
      // The board and the fins stand on the roof's plane.
      const onRoof = (solid: Manifold) => trim(solid, [0, -k / n, 1 / n], (zf - k * yf) / n);
      parts.push({ id: 'sign', name: 'Billboard', role: 'wall', solid: onRoof(board), outward: [0, -1, 0], apart: [0, 0, APART.roof + 25] });
      finAt.forEach((fx, i) => {
        const fin = sweep([[yb, zb - dip], [yb, finTop], [yb + fl, zc - dip]], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], fx, fx + fw);
        parts.push({ id: 'sign-fin-' + (i + 1), name: 'Billboard fin ' + (i + 1), role: 'frame', solid: onRoof(fin), outward: [1, 0, 0], apart: [i ? 8 : -8, 12, APART.roof + 25] });
      });
    }
    // Props: inside on a storey's floor, or on the table outside.
    const propParts = (where: string) =>
      b.props.flatMap((p, i) => {
        if ((p.storey < 0) !== (where === 'table')) return [];
        const z = p.storey < 0 ? 0 : storeys[p.storey].floor;
        const ids = propPartIds([p]).map((q) => ({ ...q, id: q.id.replace(/^prop-1/, 'prop-' + (i + 1)), name: q.name.replace(/^Prop 1/, 'Prop ' + (i + 1)) }));
        return placeProp(wasm, own, p, z).map((q, k): KitPart => ({ ...ids[k], solid: q.solid, turn: q.pose, apart: [0, 0, p.storey < 0 ? 0 : (p.storey) * APART.storey + 6] }));
      });
    parts.push(...propParts('inside'));
    if (b.extras.length) {
      cutForExtras(wasm, own, b, parts, stairPlace(b, storeys));
      // The outside walls of the ground floor, whole or in pieces, to cut porches and side buildings clear of what stands out on them.
      const walls = Object.fromEntries(WALLS.map((w) => {
        const pieces = parts.filter((q) => q.role === 'wall' && new RegExp('^' + w + '(-\\d+)?$').test(q.id)).map((q) => q.solid);
        return [w, pieces.length ? own(Manifold.union(pieces)) : undefined];
      }));
      const plateRoom = plate ? Math.max(plate.width, plate.depth) - 2 * (plate.margin ?? 0) : null;
      parts.push(...buildExtras(wasm, own, b, storeys.at(-1)!, { floor: b.baseHeight, roof: rt, wall: t, walls, plateRoom, levels: storeys, others: parts.map((q) => q.solid), rises: (x, y) => roofAt(shape, x, y), stairs: stairPlace(b, storeys) }));
    }
    // A fitting or a prop runs into nothing: it says what it meets.
    for (const f of parts.filter((q) => /^(chimney|gutter|downpipe|dormer|prop|extra)/.test(q.id)))
      for (const q of parts) {
        if (q === f || /^(chimney|gutter|downpipe|dormer|prop|extra)/.test(q.id) && q.id <= f.id) continue;
        const both = f.solid.intersect(q.solid);
        const v = both.volume();
        both.delete();
        if (v > 0.01) throw Error('The ' + f.name.toLowerCase() + ' runs into the ' + q.name.toLowerCase() + (f.id.startsWith('downpipe') ? ': put the downpipes at the other end, or move what is in the way.' : f.id.startsWith('prop') ? ': move it.' : '.'));
      }
    if (b.standType !== 'none') {
      const H = b.standHeight;
      for (let i = 0; i < parts.length; i++) parts[i] = { ...parts[i], solid: own(parts[i].solid.translate([0, 0, H])), apart: add3(parts[i].apart ?? [0, 0, 0], [0, 0, STAND.apart]) };
      for (const q of kerbs) q.top += H;
      parts.push(...buildStand(H + b.baseHeight - deck));
    }
    if (b.access !== 'none') parts.push(...buildAccess());
    // Props on the table stay on it, whatever the building stands on.
    parts.push(...propParts('table'));
    // What is left out goes: the roof, or a wall and its corner braces.
    for (let i = parts.length - 1; i >= 0; i--) if (!keptPart(b, parts[i].id)) parts.splice(i, 1);
    // The stepped gable: a board on the front wall of the top storey, rising over the roof in steps; it prints on its back.
    if (b.gableFront === 'stepped') {
      const top = storeys[storeys.length - 1],
        lift = b.standType === 'none' ? 0 : b.standHeight;
      const pts = gableFrontOutline(b).map(([u, z]): Vec2 => [u, z + lift]);
      const board = sweep(pts, [1, 0, 0], [0, 0, 1], [top.ox, top.oy, 0], [0, 1, 0], -GABLE_FRONT.thick, 0);
      parts.push({ id: 'gable-front', name: 'Stepped gable', role: 'wall', solid: b.gableStones ? dressedGable(board, pts, top) : board, outward: [0, -1, 0], apart: [0, -20, 10] });
    }
    // Inside: the partitions and the stairs, standing on their floors; each stairwell cut in the floor above.
    if (b.partitions.length || b.stairs.length) {
      const lift = b.standType === 'none' ? 0 : b.standHeight;
      const all = storeyStack(b),
        inside: KitPart[] = [];
      b.partitions.forEach((q, i) => {
        const s = all[q.storey],
          h = INSIDE.thick / 2,
          zb = s.floor + lift,
          zt = zb + partitionHeight(s);
        const along = Math.abs(q.y0 - q.y1) < 1e-9;
        const [u0, u1] = along ? [Math.min(q.x0, q.x1), Math.max(q.x0, q.x1)] : [Math.min(q.y0, q.y1), Math.max(q.y0, q.y1)];
        let wall = along ? box(u0, q.y0 - h, zb, u1, q.y0 + h, zt) : box(q.x0 - h, u0, zb, q.x0 + h, u1, zt);
        if (q.door) {
          const a = u0 + q.door.at - q.door.width / 2, c = a + q.door.width, z1 = zb + q.door.height;
          wall = minus(wall, along ? box(a, q.y0 - h - 1, zb - 1, c, q.y0 + h + 1, z1) : box(q.x0 - h - 1, a, zb - 1, q.x0 + h + 1, c, z1));
        }
        const part: KitPart = { id: 'partition-' + (i + 1), name: 'Partition ' + (i + 1), role: 'divider', solid: wall, outward: along ? [0, -1, 0] : [-1, 0, 0], apart: [0, 0, APART.up] };
        // Longer than the plate, it is cut like a wall, from its end at u0, its doorway an opening in it.
        const plain = { ...s, wallTexture: 'plain', wallTextures: {}, lowerTexture: 'none', garage: false, openings: q.door ? [{ wall: 'partition', at: q.door.at, width: q.door.width, sill: 0, height: q.door.height }] : [] };
        const cutFrame: [Vec3, Vec3, Vec3] = along ? [[1, 0, 0], [0, 1, 0], [u0, q.y0 - h - 2, 0]] : [[0, 1, 0], [1, 0, 0], [q.x0 - h - 2, u0, 0]];
        inside.push(...cutWall({ ...part, cutKey: 'partition' + (i + 1), length: u1 - u0, cutFrame }, 'partition', plain, { W: 0, D: 0, z0: zb, zTop: zt, top: zb, z1: zt }));
      });
      b.stairs.forEach((q, i) => {
        const f = flightOf(b, q),
          S = INSIDE.stair;
        // The flight in its own frame, seen from its side (v along its run, z up): its steps up from
        // the floor, the top one level with the floor above, on a slab parallel to them; printed on its side.
        const T = S.tread, r = f.rise, n = f.steps;
        const slope = r / T, drop = S.slab * Math.hypot(1, slope);
        const shape: Ring = [[0, 0]];
        for (let k = 1; k <= n; k++) shape.push([(k - 1) * T, k * r], [k * T, k * r]);
        shape.push([n * T, n * r - drop], [drop / slope, 0]);
        const flight = sweep(shape, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], 0, S.width);
        // Turned about its middle, then its footprint's corner to (x, y), on its floor.
        const W0 = S.width, D0 = f.run;
        const turned = own(own(own(flight.translate([-W0 / 2, -D0 / 2, 0])).rotate([0, 0, q.rotation])).translate([(f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2, f.floor + lift]));
        const out = { 0: [-1, 0, 0], 90: [0, -1, 0], 180: [1, 0, 0], 270: [0, 1, 0] }[q.rotation as 0 | 90 | 180 | 270] as Vec3;
        inside.push({ id: 'stairs-' + (i + 1), name: 'Stairs ' + (i + 1), role: 'floor', solid: turned, outward: out, apart: [0, 0, APART.up] });
        // The stairwell: through the floor above, over the flight.
        const g = S.well,
          next = q.storey + 2;
        const well = box(f.box[0] - g, f.box[1] - g, f.top - KIT.slab - 1 + lift, f.box[2] + g, f.box[3] + g, f.top + 1 + lift);
        const mine = new RegExp('^floor' + next + '(-\\d+)?$');
        for (const [k, p] of parts.entries()) if (mine.test(p.id)) parts[k] = { ...p, solid: own(p.solid.subtract(well)) };
      });
      // Each runs into nothing else.
      for (const q of inside)
        for (const p of [...parts, ...inside]) {
          if (p === q || (inside.includes(p) && inside.indexOf(p) < inside.indexOf(q))) continue;
          const both = q.solid.intersect(p.solid), v = both.volume();
          both.delete();
          if (v > 0.01) throw Error(q.name + ' runs into the ' + p.name.toLowerCase() + ': move it.');
        }
      parts.push(...inside);
    }
    // The steelwork: frames inside, columns against the walls outside.
    if (b.steel) {
      const lift = b.standType === 'none' ? 0 : b.standHeight;
      const wallsOf = (s: SteelStorey, w: Wall) => {
        const mine = new RegExp('^' + w + (s.n > 1 ? s.n : '') + '(-\\d+)?$');
        return parts.filter((q) => q.role === 'wall' && mine.test(q.id)).map((q) => (lift ? own(q.solid.translate([0, 0, -lift])) : q.solid));
      };
      const room = plate ? Math.max(plate.width, plate.depth) - 2 * (plate.margin ?? 0) : null;
      const steel = buildSteel(wasm, own, { poly: kitShapes(wasm, own).poly, sweep }, b.steel, steelRoom(b, storeys, doors), { wallsOf, plateRoom: room, storeyApart: APART.storey }).map((q): KitPart => (lift ? { ...q, solid: own(q.solid.translate([0, 0, lift])), apart: add3(q.apart, [0, 0, STAND.apart]) } : q));
      const clear = steel.filter((q) => {
        for (const p of parts) {
          const both = q.solid.intersect(p.solid), v = both.volume();
          both.delete();
          if (v <= 0.05) continue;
          // A column outside stops just under a gutter.
          if (/-column-/.test(q.id) && p.id.startsWith('gutter')) {
            q.solid = own(q.solid.trimByPlane([0, 0, -1], -(p.solid.boundingBox().min[2] - 0.2)));
            continue;
          }
          // On a loading dock it stands on the platform, and stops under the canopy.
          const dock = /-column-/.test(q.id) ? /^extra-\d+-(platform|canopy|ledger)/.exec(p.id) : null;
          if (dock) {
            const { min, max } = p.solid.boundingBox();
            q.solid = own(dock[1] === 'platform' ? q.solid.trimByPlane([0, 0, 1], max[2] + 0.05) : q.solid.trimByPlane([0, 0, -1], -(min[2] - 0.2)));
            continue;
          }
          // A column outside that would stand in something, a downpipe or a side building, is left out, as at a window.
          if (/-column-/.test(q.id)) return false;
          throw Error(q.name + ' runs into the ' + p.name.toLowerCase() + ': set the steel frames closer or further apart, let them span the other way, or move what is in the way.');
        }
        return true;
      });
      parts.push(...clear);
    }
    // The holes for the pins of the doors that swing, through the base or the floor under them.
    if (swingHoles.length) {
      const lift = b.standType === 'none' ? 0 : b.standHeight;
      for (const h of swingHoles) {
        const hole = own(h.solid.translate([h.ox, h.oy, lift]));
        const under = new RegExp((h.n === 1 ? '^base' : '^floor' + h.n) + String.raw`(-\d+)?$`);
        for (const [k, p] of parts.entries()) if (under.test(p.id)) parts[k] = { ...p, solid: own(p.solid.subtract(hole)) };
      }
    }
    // Walls that stop short: whole bricks off their tops, the braces in their corners and the dividing walls no higher.
    if (shortWalls(b as never).length) {
      const s = storeys.at(-1)!, lift = b.standType === 'none' ? 0 : b.standHeight, lines = {} as Record<Wall, (x: number) => number>;
      for (const wall of WALLS) {
        const w = shortWall(b, s, wall), line = (lines[wall] = wallLine(b.unfinished!, w));
        if (!w.down) continue;
        const holes = s.openings.filter((o) => o.wall === wall && o.type === 'window' && lowestOf(line, o.at - o.width / 2 - 1, o.at + o.width / 2 + 1) < s.floor + o.sill + o.height + 4 * detailScale()).map((o) => [o.at - o.width / 2, s.floor + o.sill, o.at + o.width / 2, s.floor + o.sill + o.height]);
        const gone = unbuilt(wasm, own, w, line, unitsOn(breakWall(b, s, wall), b.textureScale), holes);
        const [[x0, y0], dir] = ({ front: [[0, 0], [1, 0]], back: [[s.width, s.depth], [-1, 0]], left: [[0, s.depth], [0, -1]], right: [[s.width, 0], [0, 1]] } as Record<Wall, [Vec2, Vec2]>)[wall];
        const cutter = own(sweep(gone, [...dir, 0], [0, 0, 1], [x0 + s.ox, y0 + s.oy, lift], [-OUTWARD[wall][0], -OUTWARD[wall][1], 0], -PROUD, KIT.wall + 1));
        const mine = new RegExp('^' + wall + s.suffix + '(-\\d+)?$'), none: KitPart[] = [];
        for (const [i, q] of parts.entries()) {
          if (!mine.test(q.id)) continue;
          const bodies = own(q.solid.subtract(cutter)).decompose().map(own), biggest = Math.max(...bodies.map((x) => x.volume())), kept = bodies.filter((x) => x.volume() > 0.05 * biggest);
          // A piece of a wall cut to fit the plate that was all above the edge is not there yet.
          if (!kept.length || biggest < 0.02 * q.solid.volume()) { none.push(q); continue; }
          if (kept.length !== 1) throw Error('The ' + wall + ' wall would stand in pieces: let it stop higher under the eaves, or choose another pattern of its edge.');
          parts[i] = { ...q, solid: kept[0] };
        }
        if (none.length) {
          for (const q of none) parts.splice(parts.indexOf(q), 1);
          const left = parts.filter((q) => mine.test(q.id));
          left.forEach((q, i) => (parts[parts.indexOf(q)] = { ...q, id: wall + s.suffix + (left.length > 1 ? '-' + (i + 1) : ''), name: q.name.replace(/ \d+ of \d+$/, '') + (left.length > 1 ? ' ' + (i + 1) + ' of ' + left.length : '') }));
        }
      }
      const low = (from: Wall, x: number) => lowestOf(lines[from], Math.max(0, x - KIT.braceLeg - 2 * KIT.wall), Math.min(wallLength(s, from), x + KIT.braceLeg + 2 * KIT.wall));
      const corner: Record<string, number> = { fl: Math.min(low('front', 0), low('left', s.depth)), fr: Math.min(low('front', s.width), low('right', 0)), bl: Math.min(low('back', s.width), low('left', 0)), br: Math.min(low('back', 0), low('right', s.depth)) };
      const flat = Math.min(...WALLS.filter((w) => !b.leaveOut.includes(w)).map((w) => lowestOf(lines[w], 0, wallLength(s, w))));
      for (const [i, q] of parts.entries()) {
        const key = new RegExp('^brace' + s.suffix + '-(\\w\\w)$').exec(q.id)?.[1], z = key ? corner[key] - 1 : s.garage && /^divide\d/.test(q.id) ? flat : null;
        if (z !== null && q.solid.boundingBox().max[2] > z + lift) parts[i] = { ...q, solid: own(q.solid.trimByPlane([0, 0, -1], -(z + lift))) };
      }
    }
    // The breaches: each a ragged gap cut down from the top of its wall on the top storey.
    if (b.damage.length) {
      for (const [i, d] of b.damage.entries()) {
      const top = storeys[(d.kind ?? 'top') === 'top' ? storeys.length - 1 : d.storey ?? 0],
        lift = b.standType === 'none' ? 0 : b.standHeight;
      const t = KIT.wall,
        Wt = top.width,
        Dt = top.depth;
      const ALONG: Record<Wall, [Vec2, Vec2]> = { front: [[0, 0], [1, 0]], back: [[Wt, Dt], [-1, 0]], left: [[0, Dt], [0, -1]], right: [[Wt, 0], [0, 1]] };
      // Under a sloped roof the walls reach up past the eaves to it: the gap is cut from over their tops.
      const over = top.eave + (b.roof === 'flat' || !top.top ? 0 : shape.rise) + 2;
      // Walls that lean out: the gap leans with them, the way the storey was widened.
      const { f: grow } = leanGrow(top);
      const leanOut = (v: Vec3) => {
        const dz = Math.min(Math.max(v[2] - top.floor, 0), top.height) / top.height;
        v[0] = Wt / 2 + (v[0] - Wt / 2) * (1 + grow * dz);
        v[1] = Dt / 2 + (v[1] - Dt / 2) * (1 + grow * dz);
      };
      {
        const [[x0, y0], dir] = ALONG[d.wall],
          inward = OUTWARD[d.wall].map((v) => -v);
        // Its depth from the eaves; its top over the walls. From out past the relief on the wall (bands, pilasters, ribs) through to inside.
        const outline = breachOutline(d, top.eave).map(([u, z], k, all): Vec2 => [u, k === 0 || k === all.length - 1 ? over : z]);
        const through = (shape: Vec2[] | CrossSection, from: number, to: number) => sweep(shape, [...dir, 0], [0, 0, 1], [x0, y0, 0], [inward[0], inward[1], 0], from, to);
        let cutter: Manifold;
        if (isOldBreak(d)) cutter = through(outline, -(RELIEF.depth + 4), t + 1);
        else {
          const wall = breakWall(b, top, d.wall),
            { through: gone, skin } = breakOutline(wasm, own, d, wall, b.textureScale);
          if (!gone && !skin) throw Error('Broken piece ' + (i + 1) + ' takes nothing out: make it larger, or move it clear of the windows and doors.');
          const cuts: Manifold[] = [];
          if (gone) cuts.push(through(gone, -(RELIEF.depth + 4), t + 1));
          if (skin) {
            const { deep, joint } = skinDepth(t, cutDepth(b))!, paint = barePaint(own, wall, d);
            cuts.push(paint.face(through(skin, -(RELIEF.depth + 4), deep)));
            const joints = behindJoints(wasm, own, wall, d, skin, b);
            if (joints) cuts.push(paint.joint(through(joints, -1, deep + joint)));
          }
          cutter = cuts.length > 1 ? own(Manifold.union(cuts)) : cuts[0];
        }
        // Refined first, so it bends where the lean stops at the tops of the walls.
        if (grow) cutter = own(own(cutter.refineToLength(2)).warp(leanOut));
        cutter = own(cutter.translate([top.ox, top.oy, lift]));
        const mine = new RegExp('^' + d.wall + (top.n > 1 ? top.n : '') + '(-\\d+)?$');
        for (const [i, q] of parts.entries()) {
          if (!mine.test(q.id)) continue;
          let solid = own(q.solid.subtract(cutter));
          // Crumbs left where a breach meets a cut between two pieces are broken away with it; a piece broken in two is not kept.
          const bodies = solid.decompose().map(own);
          if (bodies.length > 1) {
            const biggest = Math.max(...bodies.map((x) => x.volume()));
            const kept = bodies.filter((x) => x.volume() > 0.05 * biggest);
            if (kept.length > 1) throw Error('A broken piece in the ' + d.wall + ' wall breaks ' + q.name.toLowerCase() + ' in two: move it along the wall, or make it shallower.');
            solid = kept[0];
          }
          parts[i] = { ...q, solid };
        }
      }
      }
      // What fell out, in a heap against the base: cut clear of all that stands there.
      for (const { d, id, name } of heapsOf(b)) {
        const { at, width, out, from } = heapPlace(b, d), k = detailScale(), z = Math.min(out * 0.5, 22 * k) * Math.min(1, d.depth / (12 * k)),
          kind = materialAt(breakWall(b, storeys[(d.kind ?? 'top') === 'top' ? storeys.length - 1 : d.storey ?? 0], d.wall), d).kind,
          size = DRAWN[kind === 'block' ? 'block' : 'brick'], f = b.textureScale / 100;
        let heap = rubbleHeap(wasm, own, { width, out, high: Math.max(2 * k, z), brick: { long: size.length * f, course: Math.min(size.course, 5) * f }, seed: (d.number ?? 1) * 3331 + Math.round(d.at) });
        const W0 = storeys[0].width, D0 = storeys[0].depth,
          [turn, ox, oy] = ({ front: [180, at, -from], back: [0, W0 - at, D0 + from], left: [90, -from, D0 - at], right: [270, W0 + from, at] } as Record<Wall, Vec3>)[d.wall];
        // Its underside carries the texture of the wall it fell from, so the view gives it that wall's colour.
        heap = own(own(heap.subtract(brickTag(own, box(-width * 2, -1, -1, width * 2, out * 3, 0.02), kind))).translate([0, 0, -0.02]));
        heap = own(own(heap.rotate([0, 0, turn])).translate([ox, oy, 0]));
        const { min, max } = heap.boundingBox(), zone = box(min[0] - 1, min[1] - 1, 0.002, max[0] + 1, max[1] + 1, max[2]);
        // A tower is hollow, its walls in halves: the ground inside them is taken as well.
        const hollow = new Map<string, CrossSection[]>();
        for (const q of parts) {
          const near = own(q.solid.intersect(zone));
          if (near.isEmpty() || near.volume() < 1e-3) continue;
          const seen = own(near.project()), of = /^(extra-\d+-walls)(-\d+)?$/.exec(q.id)?.[1];
          if (of) hollow.set(of, [...(hollow.get(of) ?? []), own(own(q.solid.trimByPlane([0, 0, -1], -max[2])).project())]);
          heap = own(heap.subtract(own(own(own(seen.offset(0.4, 'Miter'))).extrude(max[2] + 2)).translate([0, 0, -1])));
        }
        for (const seen of hollow.values()) heap = own(heap.subtract(own(own(own(own(wasm.CrossSection.hull(seen)).offset(0.4, 'Miter'))).extrude(max[2] + 2)).translate([0, 0, -1])));
        const bodies = heap.decompose().map(own);
        if (!bodies.length) throw Error(name + ' has no room at the foot of the ' + d.wall + ' wall: move the broken piece, or leave its rubble out.');
        const solid = bodies.reduce((m, q) => (q.volume() > m.volume() ? q : m));
        parts.push({ id, name, role: 'wall', solid, apart: [OUTWARD[d.wall][0] * 40, OUTWARD[d.wall][1] * 40, 0], turn: [0, 0] });
      }
    }
    // What stands on a roof makes room for itself in the raised edge.
    clearKerbs(toolsOf(wasm, own), parts, kerbs);
    // On sloping ground all of it stands on a plinth, made where it goes.
    const up = slopeLift(b);
    if (up) {
      for (const [i, p] of parts.entries()) parts[i] = { ...p, solid: own(p.solid.translate([0, 0, up])) };
      parts.push(...buildSlope(wasm, own, b, stairPlace(b, storeys)));
    }
    // Keep the parts in the order of the kit; free everything else.
    const order = buildingLayout(b).parts.map((p: LayoutPart) => p.id);
    const rank = (id: string) => order.indexOf(order.includes(id) ? id : id.replace(/-\d+$/, ''));
    parts.sort((a, p) => rank(a.id) - rank(p.id));
    const keep: Set<Deletable> = new Set(parts.map((p) => p.solid));
    for (const s of new Set(temp)) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of new Set(temp)) s.delete();
    throw e;
  }


  /* ---------- The way up ---------- */

  // A ladder leaning on the wall, or a staircase along it with a wall on its
  // outer side, from the table up to the level it goes to. It stands clear
  // of the base's ledge, the relief, a balcony or the roof's overhang.
  function buildAccess(): KitPart[] {
    const { sweep, poly } = kitShapes(wasm, own);
    const all = [b, ...b.upper];
    const { against: s, rise, out: extra } = accessPlace(b, all);
    const w = b.accessWall;
    const W = s.width,
      D = s.depth;
    const ALONG: Record<Wall, [Vec2, Vec3]> = { front: [[0, 0], [1, 0, 0]], back: [[W, D], [-1, 0, 0]], left: [[0, D], [0, -1, 0]], right: [[W, 0], [0, 1, 0]] };
    const [[fx, fy], a] = ALONG[w];
    const outward = OUTWARD[w];
    const relief = s.relief ? reliefOut(b, s.relief) : 0;
    // Against the base, the relief, a balcony or the roof's overhang; where
    // the stand's feet reach out past the walls on the table, the way up is
    // notched round them, so it still stands against the building.
    const off = Math.max(KIT.ledge, extra, relief) + 0.2;
    const [ft, pad] = STAND.foot,
      g = 0.3;
    const feet: Manifold[] = [];
    if (b.standType === 'legs') for (const [cx, cy] of standLegs(b)) feet.push(box(cx - b.standSize / 2 - pad - g, cy - b.standSize / 2 - pad - g, -1, cx + b.standSize / 2 + pad + g, cy + b.standSize / 2 + pad + g, ft + g));
    if (b.standType === 'frames') {
      const [x0, y0, x1, y1] = standInside(b);
      // Frames that spread have no way up beside them.
      feet.push(box(x0 - pad - g, y0 - pad - g, -1, x1 + pad + g, y1 + pad + g, ft + g));
    }
    if (b.standType === 'tower' || b.standType === 'column') {
      const r = standFootSize(b) / 2 + pad + g;
      feet.push(box(b.width / 2 - r, b.depth / 2 - r, -1, b.width / 2 + r, b.depth / 2 + r, ft + g));
    }
    const clearOfFeet = (solid: Manifold) => (feet.length ? minus(solid, ...feet) : solid);
    // A point u along the wall, n out from its face, at height z.
    const P = (u: number, n: number, z: number): Vec3 => [s.ox + fx + a[0] * u + outward[0] * n, s.oy + fy + a[1] * u + outward[1] * n, z];
    if (isWay(b.access)) {
      // Made against a wall along x, then turned round to this one: along the wall, into the building, up.
      const [ox, oy] = P(0, 0, 0);
      const turned = ([x, y, z]: Vec3): Vec3 => [a[0] * x - outward[0] * y, a[1] * x - outward[1] * y, z];
      return buildWay(wasm, own, b.access, { rise, at: b.accessAt, off, railingStyle: b.railingStyle as RailingStyle }).map(({ up, stand, solid, apart, ...p }): KitPart => {
        const placed = clearOfFeet(own(solid.transform([a[0], a[1], 0, 0, -outward[0], -outward[1], 0, 0, 0, 0, 1, 0, ox, oy, 0, 1])));
        const n = up && turned(up);
        const pose = stand ? { lie: [0, 0, 0] as Vec3 } : n && n[2] ? { lie: (Math.abs(n[0]) > Math.abs(n[1]) ? [0, (-Math.atan2(n[0], n[2]) * 180) / Math.PI, 0] : [(Math.atan2(n[1], n[2]) * 180) / Math.PI, 0, 0]) as Vec3 } : n ? { outward: n } : {};
        return { ...p, solid: placed, ...pose, apart: turned(apart) };
      });
    }
    if (b.access === 'ladder') {
      const Q = ACCESS.ladder;
      const run = rise / Math.tan((Q.angle * Math.PI) / 180),
        ll = Math.hypot(rise, run);
      // Up the ladder, out of its face, across it.
      const t: Vec3 = [-outward[0] * (run / ll), -outward[1] * (run / ll), rise / ll],
        nrm: Vec3 = [outward[0] * (rise / ll), outward[1] * (rise / ll), run / ll];
      const across: Vec3 = [t[1] * nrm[2] - t[2] * nrm[1], t[2] * nrm[0] - t[0] * nrm[2], t[0] * nrm[1] - t[1] * nrm[0]];
      const total = ll + Q.above / t[2] + 4;
      const B = (u0: number, v0: number, w0: number, u1: number, v1: number, w1: number) => own(Manifold.cube([u1 - u0, v1 - v0, w1 - w0]).translate([u0, v0, w0]));
      const bits = [B(0, -4, 0, Q.rail, total, Q.thick), B(Q.width - Q.rail, -4, 0, Q.width, total, Q.thick)];
      for (let v = Q.pitch; v <= ll - 2; v += Q.pitch) bits.push(B(Q.rail - 0.01, v - Q.rung / 2, 0, Q.width - Q.rail + 0.01, v + Q.rung / 2, Q.thick));
      // Its foot on the table, its inside face against the level at the top.
      const foot = P(b.accessAt, off + run, 0);
      // Across it from one rail to the other, centred on accessAt.
      const origin = foot.map((v, i) => v - across[i] * (Q.width / 2)) as Vec3;
      let ladder = own(own(Manifold.union(bits)).transform([...across, 0, ...t, 0, ...nrm, 0, ...origin, 1]));
      ladder = clearOfFeet(trim(trim(ladder, [0, 0, 1], 0), [0, 0, -1], -(rise + Q.above)));
      const lie: Vec3 = outward[0] ? [0, (-Math.atan2(nrm[0], nrm[2]) * 180) / Math.PI, 0] : [(Math.atan2(nrm[1], nrm[2]) * 180) / Math.PI, 0, 0];
      return [{ id: 'access', name: 'Ladder', role: 'frame', solid: ladder, lie, apart: [outward[0] * 20, outward[1] * 20, 0] }];
    }
    // A staircase along the wall, rising with u: steps on a slab, a post
    // under the landing at the top, a wall on its outer side.
    const S = ACCESS.stairs;
    const { steps, rise: r, run } = stairsOf(rise);
    const tr = S.tread;
    const outline: Ring = [[run, rise], [(steps - 1) * tr, rise]];
    for (let k = steps - 1; k >= 1; k--) outline.push([k * tr, k * r], [(k - 1) * tr, k * r]);
    const slope = r / tr,
      drop = S.slab * Math.hypot(1, slope);
    const zLanding = rise - S.slab,
      sPost = run - S.post;
    const meet = Math.min((zLanding + drop) / slope, sPost);
    outline.push([0, 0], [drop / slope, 0], [meet, zLanding], [sPost, zLanding], [sPost, 0], [run, 0]);
    const [pt, ph] = S.parapet;
    const wallOut = poly([[0, 0], [run, 0], [run, rise + ph], [(steps - 1) * tr, rise + ph], [0, r + ph]]);
    const origin = P(b.accessAt, 0, 0);
    const steps3 = sweep(poly(outline), a, [0, 0, 1], origin, outward, off, off + S.width - pt + 0.01);
    // Its railing follows the noses of the steps, then the landing.
    const open = railingOpenings(wasm, own, b.railingStyle as RailingStyle, [[0, r], [(steps - 1) * tr, rise], [run, rise]], { height: ph, band: 2, post: KIT.railPost });
    let side = sweep(open ? own(wallOut.subtract(open)) : wallOut, a, [0, 0, 1], origin, outward, off + S.width - pt, off + S.width);
    // Open at the side: the wall cut away under the steps, a stringer, a post and a foot left standing.
    if (b.openStairs) {
      const opening = own(poly([[drop / slope, 0], [meet, zLanding], [sPost, zLanding], [sPost, 0]]).offset(-S.stringer, 'Miter'));
      if (opening.area() > 40) side = own(side.subtract(sweep(opening, a, [0, 0, 1], origin, outward, off + S.width - pt - 1, off + S.width + 1)));
    }
    // And the wall under the end of its landing, between braces.
    const lights = b.openStairs ? braceLights(wasm, own, -(off + S.width - pt - 1), -(off + S.stringer), S.stringer, zLanding - S.stringer) : null;
    const flight = lights ? own(steps3.subtract(sweep(own(lights.mirror([1, 0])), outward, [0, 0, 1], origin, a, sPost - 1, run + 1))) : steps3;
    const solid = clearOfFeet(own(Manifold.union([flight, side])));
    // It prints lying on its outer wall.
    return [{ id: 'access', name: 'Staircase', role: 'frame', solid, outward: outward.map((v) => -v) as Vec3, apart: [outward[0] * 20, outward[1] * 20, 0] }];
  }

  /* ---------- The stand ---------- */

  // The supports, from the table up to the underside of the base's deck at zTop.
  function buildStand(zTop: number) {
    const { sweep, truss, poly } = kitShapes(wasm, own);
    const [ft, pad] = STAND.foot,
      ph = plugHigh(STAND.pin[1]);
    const pins = standPins(b).map(([x0, y0, x1, y1]) => box(x0, y0, zTop - 0.01, x1, y1, zTop + ph));
    const S = b.standSize;
    const out: KitPart[] = [];
    if (b.standType === 'legs') {
      standLegs(b).forEach(([cx, cy], i) => {
        const bits = [box(cx - S / 2 - pad, cy - S / 2 - pad, 0, cx + S / 2 + pad, cy + S / 2 + pad, ft), box(cx - S / 2, cy - S / 2, ft - 0.01, cx + S / 2, cy + S / 2, zTop), pins[i]];
        // Knee braces: from the leg up and out along each wall towards the
        // middle, ending under the deck; steeper than 45°, so they print.
        if (b.standBraces) {
          const { reach, angle, thick } = STAND.knee;
          const rise = reach * Math.tan((angle * Math.PI) / 180),
            k = (S * thick) / 2;
          const sx = cx < b.width / 2 ? 1 : -1,
            sy = cy < b.depth / 2 ? 1 : -1;
          // In the plane along x (or y) through the leg: a bar from the leg's
          // inner face, its bottom end square to the leg, its top level under the deck.
          const tan = Math.tan((angle * Math.PI) / 180),
            d = k / Math.cos((angle * Math.PI) / 180),
            s0 = S / 2 - 0.3,
            zA = zTop - rise;
          const outline = [[s0, zA - d], [s0 + (rise + d) / tan, zTop], [s0 + (rise - d) / tan, zTop], [s0, zA + d]];
          const strut = (along: string) => {
            const sg = along === 'x' ? sx : sy;
            const pts = outline.map(([u, z]): Vec2 => [u * sg, z]);
            return along === 'x' ? sweep(pts, [1, 0, 0], [0, 0, 1], [cx, cy, 0], [0, 1, 0], -k, k) : sweep(pts, [0, 1, 0], [0, 0, 1], [cx, cy, 0], [1, 0, 0], -k, k);
          };
          bits.push(strut('x'), strut('y'));
        }
        const solid = own(Manifold.union(bits));
        out.push({ id: 'leg-' + (i + 1), name: 'Leg, ' + LEG_NAMES[i], role: 'frame', solid, lie: [0, 0, 0], apart: [0, 0, 0] });
      });
    } else if (b.standType === 'column') {
      const [cx, cy] = [b.width / 2, b.depth / 2];
      const foot = S * (1 + b.standTaper / 100);
      const h = zTop - ft + 0.01;
      const round = b.standShape === 'round';
      const column = round
        ? own(Manifold.cylinder(h, foot / 2, S / 2, 64)).translate([cx, cy, ft - 0.01])
        : own(own(wasm.CrossSection.square([foot, foot], true)).extrude(h, 0, 0, [S / foot, S / foot])).translate([cx, cy, ft - 0.01]);
      const plate = round ? own(own(Manifold.cylinder(ft, foot / 2 + pad, foot / 2 + pad, 64)).translate([cx, cy, 0])) : box(cx - foot / 2 - pad, cy - foot / 2 - pad, 0, cx + foot / 2 + pad, cy + foot / 2 + pad, ft);
      out.push({ id: 'column', name: round ? 'Round column' : 'Column', role: 'frame', solid: own(Manifold.union([own(column), plate, ...pins])), lie: [0, 0, 0], apart: [0, 0, 0] });
    } else {
      // Four braced frames on a foot plate, the front and the back outside the ends.
      const F = STAND.frame,
        [tl] = STAND.tab,
        th = plugHigh(STAND.tab[1]),
        g = STAND.play;
      const high = zTop - ft;
      const pockets: Manifold[] = [];
      const spread = standSpreads(b),
        slant = Math.hypot(high, spread),
        lean = spread / high,
        thick = (F * slant) / high; // a leaning frame, measured level
      for (const f of b.standLattice === 'classic' ? [] : towerFrames(b)) {
        // Drawn flat, its middle at 0, then leaned in from the foot. The two at the
        // sides fit between the front and the back, cut along their inner faces.
        const side = /-(left|right)$/.test(f.id);
        const wide = f.len - (side ? 2 * (thick - F) : 0);
        const L = STAND.lattice;
        // A little longer than its slope, so its inner face reaches the top too.
        const more = F * lean;
        const { heavy, light } = latticePanel(wasm, own, poly, b.standLattice, { low: wide + 2 * spread, top: wide - (2 * spread * more) / slant, high: slant + more }, L, {
          top: [-0.25 * f.len, 0.25 * f.len], foot: [-0.25 * f.len, 0.25 * f.len], wide: tl, high: (th * slant) / high + 0.5,
        });
        const m = [f.from[0] + (f.dir[0] * f.len) / 2 - f.inward[0] * spread, f.from[1] + (f.dir[1] * f.len) / 2 - f.inward[1] * spread];
        const up: Vec3 = [(f.inward[0] * spread) / slant, (f.inward[1] * spread) / slant, high / slant],
          into: Vec3 = [(f.inward[0] * high) / slant, (f.inward[1] * high) / slant, -spread / slant];
        // Its inner foot edge on the foot plate: the leaning slab is trimmed level there and at the top.
        const at: Vec3 = [m[0], m[1], ft];
        const slab = own(Manifold.union([sweep(heavy, f.dir, up, at, into, 0, F), ...(light.isEmpty() ? [] : [sweep(light, f.dir, up, at, into, F - Math.min(L.light, F), F)])]));
        // Level at the foot and the top, but for its tabs.
        const g0 = b.width + b.depth + 4 * spread + 400;
        const tabsAt = (z0: number, z1: number) => [-0.25 * f.len, 0.25 * f.len].map((u) => {
          const p = [m[0] + f.dir[0] * (u - tl / 2) - f.inward[0] * 2 * F, m[1] + f.dir[1] * (u - tl / 2) - f.inward[1] * 2 * F],
            q = [m[0] + f.dir[0] * (u + tl / 2) + f.inward[0] * (spread + 3 * F), m[1] + f.dir[1] * (u + tl / 2) + f.inward[1] * (spread + 3 * F)];
          return box(Math.min(p[0], q[0]), Math.min(p[1], q[1]), z0, Math.max(p[0], q[0]), Math.max(p[1], q[1]), z1);
        });
        let solid = own(slab.intersect(own(Manifold.union([box(-g0, -g0, ft, g0, g0, zTop), ...tabsAt(ft - th, ft + 0.01), ...tabsAt(zTop - 0.01, zTop + th)]))));
        if (side) for (const e of [-1, 1]) {
          // The front's or the back's inner face, seen from between them.
          const n: Vec3 = [(-e * f.dir[0] * high) / slant, (-e * f.dir[1] * high) / slant, -spread / slant];
          const q = [m[0] + e * f.dir[0] * (f.len / 2 + F + spread), m[1] + e * f.dir[1] * (f.len / 2 + F + spread), ft];
          solid = own(solid.trimByPlane(n, n[0] * q[0] + n[1] * q[1] + n[2] * q[2] + F + 0.02));
        }
        for (const e of [-0.25 * f.len, 0.25 * f.len]) {
          const p = [m[0] + f.dir[0] * (e - tl / 2 - g) - f.inward[0] * (g + th * lean), m[1] + f.dir[1] * (e - tl / 2 - g) - f.inward[1] * (g + th * lean)],
            q = [m[0] + f.dir[0] * (e + tl / 2 + g) + f.inward[0] * (thick + g), m[1] + f.dir[1] * (e + tl / 2 + g) + f.inward[1] * (thick + g)];
          pockets.push(box(Math.min(p[0], q[0]), Math.min(p[1], q[1]), ft - th - 0.2, Math.max(p[0], q[0]), Math.max(p[1], q[1]), ft + 1));
        }
        const out3 = f.inward.map((v) => -v) as Vec3;
        // On its inner face, its posts proud on top.
        const lie: Vec3 = out3[0] ? [0, (-Math.atan2(-into[0], -into[2]) * 180) / Math.PI, 0] : [(Math.atan2(-into[1], -into[2]) * 180) / Math.PI, 0, 0];
        out.push({ id: f.id, name: f.name, role: 'frame', solid, lie, apart: [out3[0] * 10, out3[1] * 10, 0] });
      }
      for (const f of b.standLattice === 'classic' ? towerFrames(b) : []) {
        const { shape } = truss(f.len, high, { member: STAND.member, brace: STAND.brace, bay: STAND.bay, tab: [tl, th], foot: true });
        const solid = sweep(shape, f.dir, [0, 0, 1], [f.from[0], f.from[1], ft], f.inward, 0, F);
        for (const u of [0.25 * f.len, 0.75 * f.len]) {
          const a = [f.from[0] + f.dir[0] * (u - tl / 2 - g) - f.inward[0] * g, f.from[1] + f.dir[1] * (u - tl / 2 - g) - f.inward[1] * g],
            c = [f.from[0] + f.dir[0] * (u + tl / 2 + g) + f.inward[0] * (F + g), f.from[1] + f.dir[1] * (u + tl / 2 + g) + f.inward[1] * (F + g)];
          pockets.push(box(Math.min(a[0], c[0]), Math.min(a[1], c[1]), ft - th - 0.2, Math.max(a[0], c[0]), Math.max(a[1], c[1]), ft + 1));
        }
        const out3 = f.inward.map((v) => -v) as Vec3;
        out.push({ id: f.id, name: f.name, role: 'frame', solid, outward: out3, apart: [out3[0] * 10, out3[1] * 10, 0] });
      }
      if (b.standType === 'frames') {
        // A ring under the frames, as wide as their feet reach.
        const [x0, y0, x1, y1] = standInside(b),
          w = F + 2 * pad;
        const e = pad + spread;
        const ring = minus(box(x0 - e, y0 - e, 0, x1 + e, y1 + e, ft), box(x0 - e + w, y0 - e + w, -1, x1 + e - w, y1 + e - w, ft + 1));
        out.push({ id: 'stand-foot', name: 'Foot frame', role: 'buildingBase', solid: minus(ring, ...pockets), lie: [0, 0, 0], apart: [0, 0, -10] });
      } else {
        const [cx, cy] = [b.width / 2, b.depth / 2];
        const r = S / 2 + spread + pad;
        out.push({ id: 'tower-foot', name: 'Tower foot', role: 'buildingBase', solid: minus(box(cx - r, cy - r, 0, cx + r, cy + r, ft), ...pockets), lie: [0, 0, 0], apart: [0, 0, -10] });
      }
    }
    return out;
  }

  /* ---------- Cutting to fit the plate ---------- */

  function cs(polys: Vec2[][]) {
    return own(new wasm.CrossSection(polys, 'NonZero'));
  }
  // The pieces between the seams of one part, in its own 2D frame (u along
  // it, v across): each the region on the low side of its seam, less the
  // region on the low side of the seam before it, grown by the play.
  function strips(cuts: readonly number[], [v0, v1]: readonly number[], tabsOf: (at: number) => readonly number[], stepsOf: ((at: number) => SeamStep[]) | null = null) {
    const far = 1e4;
    const lefts = cuts.map((at) => cs(seamRegion(at, [v0, v1], tabsOf(at), stepsOf ? stepsOf(at) : null)));
    return [...lefts, cs([[[-far, v0 - far], [far, v0 - far], [far, v1 + far], [-far, v1 + far]]])].map((region, k) =>
      k ? own(region.subtract(own(lefts[k - 1].offset(JOINT.play, 'Miter', 2)))) : region,
    );
  }
  // Seams the other way: drawn with u along v, then turned.
  function turned(regions: CrossSection[]) {
    return regions.map((region) => own(region.transform([0, 1, 0, 1, 0, 0, 0, 0, 1])));
  }
  // The pieces of a cut part, numbered. Exploded, they also part at their
  // seams: each moves away from the middle of the part, so the tabs show.
  // A piece in one body or more: a base open for a pit bay, cut across its
  // arms, falls apart into a piece for each arm.
  function bodies(solid: Manifold) {
    if (solid.isEmpty()) return [];
    const all = solid.decompose().map(own);
    return all.filter((body) => body.volume() > 1);
  }
  function named(part: KitPart, pieces: Manifold[]): KitPart[] {
    if (pieces.length < 2) return pieces.length ? [{ ...part, solid: pieces[0] }] : [part];
    const box = part.solid.boundingBox();
    const mid = box.min.map((v, i) => (v + box.max[i]) / 2);
    return pieces.map((solid, k) => {
      const { min, max } = solid.boundingBox();
      const away = min.map((v, i) => {
        const d = (v + max[i]) / 2 - mid[i];
        return Math.abs(d) > 1 ? Math.sign(d) * APART.piece : 0;
      }) as Vec3;
      return { ...part, id: part.id + '-' + (k + 1), name: part.name + ' ' + (k + 1) + ' of ' + pieces.length, solid, apart: add3(part.apart, away) };
    });
  }
  // The base, a floor or the roof: cut both ways in the plan. origin: where
  // the cut places are counted from.
  // clear: where the seams across x, and those across y, have no tabs in their own way.
  function cutFlat(part: KitPart, planned: CutPlan[] | null, [x0, y0]: Vec2, clear: readonly Vec2[][] = [[], []], hide?: { top: number; thick: number }) {
    if (!planned || (!planned[0].cuts.length && !planned[1].cuts.length)) return [part];
    const xCuts = planned[0].cuts.map((v) => v + x0),
      yCuts = planned[1].cuts.map((v) => v + y0);
    const { min, max } = part.solid.boundingBox();
    // Seams across x run along y, with their tabs between the y seams; and the other way.
    const xs = strips(xCuts, [min[1], max[1]], () => tabPlaces([min[1], max[1]], yCuts, clear[1]));
    const ys = turned(strips(yCuts, [min[0], max[0]], () => tabPlaces([min[0], max[0]], xCuts, clear[0])));
    const pieces: Manifold[] = [];
    // hide: the seam runs straight over the tabs, which stay under the top. A piece is lowered onto the one before it.
    const under = hide && hidesSeams(hide.thick) ? hide.top - skinOf(hide.thick) : null;
    const straight = under === null ? null : [strips(xCuts, [min[1], max[1]], () => []), turned(strips(yCuts, [min[0], max[0]], () => []))];
    const layer = (q: CrossSection, z0: number, z1: number) => own(own(q.extrude(z1 - z0)).translate([0, 0, z0]));
    for (const [i, xr] of xs.entries())
      for (const [j, yr] of ys.entries()) {
        const cell = own(xr.intersect(yr));
        if (cell.isEmpty()) continue;
        const over = straight && own(straight[0][i].intersect(straight[1][j]));
        const prism = over ? own(Manifold.union([layer(cell, min[2] - 2, under! - 0.2), layer(own(cell.intersect(over)), under! - 0.21, under! + 0.01), layer(over, under!, max[2] + 2)])) : layer(cell, min[2] - 2, max[2] + 2);
        pieces.push(...bodies(own(part.solid.intersect(prism))));
      }
    return named(part, withoutCrumbs(part.solid, pieces, [1, 0, 0], [0, 1, 0]));
  }
  // A wall: cut along its length, and across its height when it is taller
  // than the plate. A brick or block wall is cut along its joints: along its
  // length the seam steps from course to course, across its height it runs
  // along a course, so either seam is one more joint.
  function cutWall(part: KitPart, wall: string, s: CutStorey, { W, D, z0, zTop, top, z1 }: { W: number; D: number; z0: number; zTop: number; top: number; z1: number }) {
    const key = part.cutKey ?? part.id;
    const along = plan?.[key]?.cuts ?? [],
      up = plan?.[key + 'Z']?.cuts ?? [];
    if (!along.length && !up.length) return [part];
    const tex = textureOf(s, wall);
    const stepped = ['brick', 'block'].includes(tex);
    const k = b.textureScale / 100;
    const rowH = stepped ? DRAWN[tex as 'brick' | 'block'].course * k : 0,
      brick = stepped ? DRAWN[tex as 'brick' | 'block'].length * k : 0;
    // The rows of bricks start above a band along the foot of the wall.
    const rows0 = bandTop(s, top);
    const L = part.length ?? wallLength(s, wall);
    // Across the height: measured from the foot of the wall, on a course line for bricks.
    const ups = up.map((v) => (stepped ? rows0 + Math.round((z0 + v - rows0) / rowH) * rowH : z0 + v));
    const openingsAt = (u: number) => [
      ...(s.garage && wall === 'front' ? doors.filter((door) => u > door.x && u < door.x + door.width).map((door) => [top, top + door.height]) : []),
      ...s.openings.filter((o) => o.wall === wall && Math.abs(u - o.at) < o.width / 2).map((o) => [top + o.sill, top + o.sill + o.height]),
    ];
    const brickSteps = (at: number) => {
      const rows: SeamStep[] = [];
      // Through a patch of another material it runs straight.
      const others = s.patches.filter((p) => p.wall === wall && p.texture !== tex && at > p.start - brick && at < p.end + brick);
      for (let r = -1; rows0 + r * rowH < zTop + rowH; r++) {
        const shift = ((((r % 2) + 2) % 2) * brick) / 2,
          v = rows0 + r * rowH;
        rows.push({ v, top: v + rowH, at: others.some((p) => v < top + p.to && v + rowH > top + p.from) ? at : Math.round((at - shift) / brick) * brick + shift });
      }
      rows[0].v = z0 - 1;
      return rows;
    };
    const lengthWise = strips(along, [z0, zTop], (at) => (stepped ? [] : tabPlaces([z0, zTop], [top, z1, ...ups], openingsAt(at), 3)), stepped ? brickSteps : null);
    // Openings the seam across the height runs through, along the wall.
    const gapsAt = (v: number) => [
      ...(s.garage && wall === 'front' ? doors.filter((door) => v > top && v < top + door.height).map((door) => [door.x, door.x + door.width]) : []),
      ...s.openings.filter((o) => o.wall === wall && v > top + o.sill && v < top + o.sill + o.height).map((o) => [o.at - o.width / 2, o.at + o.width / 2]),
    ];
    const heightWise = turned(strips(ups, [-1, L + 1], (v) => (stepped ? [] : tabPlaces([0, L], along, gapsAt(v), 3))));
    const frame = part.cutFrame ?? {
      // u along the wall, from 2 mm outside it through to 2 mm inside.
      front: [[1, 0, 0], [0, 1, 0], [0, -2, 0]],
      back: [[-1, 0, 0], [0, -1, 0], [W, D + 2, 0]],
      left: [[0, -1, 0], [1, 0, 0], [-2, D, 0]],
      right: [[0, 1, 0], [-1, 0, 0], [W + 2, 0, 0]],
    }[wall as Wall] as [Vec3, Vec3, Vec3];
    const [U, N, O] = frame;
    const pieces: Manifold[] = [];
    for (const a of lengthWise)
      for (const h of heightWise) {
        const cell = own(a.intersect(h));
        if (cell.isEmpty()) continue;
        // Past all that stands out of the wall: keystones, pediments, a moulded cornice.
        const prism = own(own(own(cell.extrude(t + 4 + 2 * PROUD)).translate([0, 0, -PROUD])).transform([...U, 0, 0, 0, 1, 0, ...N, 0, ...O, 1]));
        pieces.push(...bodies(own(part.solid.intersect(prism))));
      }
    return named(part, withoutCrumbs(part.solid, pieces, U, [0, 0, 1]));
  }
  // Where a seam grazes a window, a door or a pane in a roof it can cut off a crumb that hangs on nothing of its own
  // piece: it goes to the piece on the other side of the seam, the play between them filled.
  function withoutCrumbs(wall: Manifold, pieces: Manifold[], along: Vec3, across: Vec3) {
    if (pieces.length < 2) return pieces;
    const most = Math.max(...pieces.map((p) => p.volume()));
    const narrow = (p: Manifold) => { const { min, max } = p.boundingBox(), d = min.map((v, i) => max[i] - v), size = (way: Vec3) => Math.hypot(...way.map((w, i) => w * d[i])); return Math.min(size(along), size(across)); };
    const isCrumb = (p: Manifold) => p.volume() < most / 100 && narrow(p) < 4;
    const kept = pieces.filter((p) => !isCrumb(p));
    for (const crumb of pieces.filter(isCrumb)) {
      const by = JOINT.play + 0.15, ways: Vec3[] = [along, scale3(along, -1), across, scale3(across, -1)];
      const given = ways.some((way) => {
        const bridge = own(own(Manifold.hull([crumb, own(crumb.translate(scale3(way, by)))])).intersect(wall));
        const met = kept.flatMap((p, i) => (own(p.intersect(bridge)).volume() > 1e-4 ? [i] : []));
        if (met.length !== 1) return false;
        const one = own(kept[met[0]].add(bridge)), n = one.decompose().map(own).length;
        if (n === 1) kept[met[0]] = one;
        return n === 1;
      });
      // Next to no other piece: a part of its own, unless it is next to nothing.
      if (!given && crumb.volume() > 10) kept.push(crumb);
    }
    return kept;
  }
}

/**
 * A part turned to how it prints, on the plate at the origin: a wall, a
 * frame or the door with its outside face up, the base, a floor and the
 * flat roof upside down, a roof panel lying on its underside.
 */
export function printPose(part: PosedPart) {
  const s = part.solid;
  let turned;
  if (part.turn) {
    // Round z first, then over on its side: a curved grandstand section stood on its end.
    const round = s.rotate([0, 0, part.turn[0]]);
    turned = round.rotate([part.turn[1], 0, 0]);
    round.delete();
  } else if (part.lie) {
    turned = s.rotate(part.lie);
    if (part.flip) {
      const over = turned.rotate([180, 0, 0]);
      turned.delete();
      turned = over;
    }
  } else if (part.flip) turned = s.rotate([180, 0, 0]);
  else {
    // A part that is not turned, laid or flipped prints with its outward face up.
    const [x, y] = part.outward!;
    if (Math.abs(x) > 1e-6 && Math.abs(y) > 1e-6) {
      // One that faces aslant, a podium's side railing: first round to the front, or it would lie tilted.
      const square = s.rotate([0, 0, -90 - (Math.atan2(y, x) * 180) / Math.PI]);
      turned = square.rotate([-90, 0, 0]);
      square.delete();
    } else turned = y < 0 ? s.rotate([-90, 0, 0]) : y > 0 ? s.rotate([90, 0, 0]) : x < 0 ? s.rotate([0, 90, 0]) : s.rotate([0, -90, 0]);
  }
  const { min } = turned.boundingBox();
  const placed = turned.translate([-min[0], -min[1], -min[2]]);
  turned.delete();
  return placed;
}

/** The size of a part as it lies on the plate. */
export function printSize(part: PosedPart) {
  const printed = printPose(part);
  try {
    return printed.boundingBox().max.map((v) => Math.round(v * 10) / 10);
  } finally {
    printed.delete();
  }
}
