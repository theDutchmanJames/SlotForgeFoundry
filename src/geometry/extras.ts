// What makes one building differ from the next in outline: a shop front that
// rises over the roof, a porch, a side building, an entrance set back into the
// building, balconies and bay windows, steel stairs, loading docks, pipes and ducts,
// buttresses, a factory chimney, corner and clock towers, lanterns and glass in
// the roof, units and giant shapes on a flat roof,
// lettering on a sloped one and an upright sign. Each is a list entry on
// a garage-kind building and made of parts of its own, glued on. A part on a
// wall is made against a wall along y = 0 (x along the wall as you look at it,
// the building behind it at y > 0, z up from the table) and turned round to its
// own wall. Everything prints without supports.
import { WALL_TEXTURES, faceCuts, tagged, painted, jointPolygons, roomIn } from './building-texture.ts';
import type { TextureSettings } from './building-texture.ts';
import { CROWNS, PLINTHS, STACK_LIMITS, STACK_PAINT, checkStack, stackParts, stackPlan, type StackSettings } from './chimney-stack.ts';
import { kitShapes } from './kit-shapes.ts';
import { LETTERING, checkText, fitHeight, raisedText, textShape, textWidth } from './lettering.ts';
import { facing, toolsOf, type PlainPart, type Tools } from './plain-kind.ts';
import { RAILING_STYLES } from './railing-panel.ts';
import { BALCONY, balcony, bay } from './house-extras.ts';
import { GIANTS, giantShape, giantSize, type Giant } from './giant-shapes.ts';
import { STAIR_SHAPES, STAIR_TO, buildStairs, stairPlan, type StairPart, type StairSettings } from './steel-stairs.ts';
import { DOCK_FIELDS, dockPlan, type DockSettings } from './loading-dock.ts';
import { PIPE_FIELDS, pipePlan, type PipeSettings } from './wall-pipes.ts';
import { BUTTRESS_FIELDS, buttressPlan, type ButtressSettings } from './buttress.ts';
import { buildWallPlan, type WallPlace, type WallPlan } from './wall-room.ts';
import { num, pick, words, type Field } from './extra-fields.ts';
import { CLOCK_TOWER_FIELDS, CORNER_TOWER_FIELDS, cutForTowers, idleTower, isTower, placeTower, towerBox, towerItems, towerOnGround, towerOnRoof, onWalls, towerPlan, type TowerDress, type TowerSettings } from './towers.ts';
import { GLASS_ROOF_FIELDS, LANTERN_FIELDS, glassItems, glassPlan, lanternItems, lanternPlan, placeLantern, type GlassSettings, type LanternSettings } from './roof-lantern.ts';
import { SCAFFOLD_FIELDS, idleScaffold, scaffoldFeet, scaffoldItems, scaffoldPlan, type ScaffoldSettings } from './scaffold.ts';
import { SHORE_FIELDS, shorePlan, type ShoreSettings } from './shores.ts';
import { HOIST_FIELDS, hoistHigh, hoistPlan, idleHoist, type HoistDoor } from './club-hoist-door.ts';
import { BOARD_FIELDS, boardHigh, wallBoardPlan, type BoardOnWall } from './oval-number-board.ts';
import { LADDERS, SHAPES } from './tall-shapes.ts';
import { PASSAGE_FIELDS, checkPassage, liningParts, type InTheWay, type PassageSettings } from './passage.ts';
import { idleLift, seatParts, type LiftSettings } from './drop-back.ts';
import { SLOPE_FIELDS, checkSlope, slopeFeet, slopeIdle, slopeOf, slopeParts, type SlopeSettings } from './slope-plinth.ts';
import { CABLE_FIELDS, VENT_FIELDS, checkVentSizes, idleCable, idleVent, ventBox, type VentSettings } from './wall-holes.ts';
import { CAR_FIELDS, DEVICE_FIELDS, carParts, carRoom, checkCarSizes, deviceParts, idleCars, idleDevice, placeCars, type CarSettings, type DeviceSettings } from './floor-places.ts';
import { LIGHT_ROOM_FIELDS, idleLightRoom, lightRoomPlan, type LightRoomSettings } from './seaside-lightroom.ts';
import { PADDOCK_FIELDS, PADDOCK_TYPES, checkPaddock, isPaddock, paddockIdle, paddockOnTable, paddockPlan } from './paddock-extras.ts';
import { ROOF_SIGN_FIELDS, ROOF_SIGN_TYPES, isRoofSign, roofSignIdle, roofSignPlan } from './signs-extras.ts';
import { checkPicture } from './signs-picture.ts';
import { checkMounted, type Mount } from './signs-place.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

type Wall = 'front' | 'left' | 'back' | 'right';
export const EXTRA_TYPES = Object.freeze([
  ['front', 'Shop front'],
  ['porch', 'Porch'],
  ['annex', 'Side building'],
  ['recess', 'Set-back entrance'],
  ['balcony', 'Balcony'],
  ['bay', 'Bay window'],
  ['steelstair', 'Steel stairs'],
  ['dock', 'Loading dock'],
  ['pipes', 'Pipes and ducts'],
  ['buttress', 'Buttresses'],
  ['scaffold', 'Scaffolding'],
  ['shores', 'Timber props'],
  ['factorychimney', 'Factory chimney'],
  ['cornertower', 'Corner tower'],
  ['clocktower', 'Clock tower'],
  ['lantern', 'Roof lantern'],
  ['glassroof', 'Glass roof'],
  ['lightroom', 'Lamp room of a lighthouse'],
  ['unit', 'Roof unit'],
  ['giant', 'Giant shape'],
  ['roofsign', 'Roof lettering'],
  ['blade', 'Upright sign'],
  ['numberboard', 'Number board'],
  ['hoist', 'Loading door'],
  ['passage', 'Passage'],
  ['slope', 'Sloping ground'],
  ['cars', 'Places for cars'],
  ['device', 'Place for a device'],
  ['cable', 'Cable exit'],
  ['vents', 'Air slots'],
  ...PADDOCK_TYPES,
  ...ROOF_SIGN_TYPES,
] as const);
export type ExtraType = (typeof EXTRA_TYPES)[number][0];
/** An entry of a building's list: which settings it has depends on its type (EXTRA_FIELDS). */
export interface Extra {
  type: ExtraType;
  // any: numbers, choices and texts by name, checked by checkExtras.
  [key: string]: any;
}
const wallPick = (of: Wall) => pick('wall', 'Against', of, ['front', 'Front wall'], ['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']);
/** The settings of each type: numbers in mm at 1:32, choices and texts, each with what it starts as. */
export const EXTRA_FIELDS: Readonly<Record<ExtraType, readonly Field[]>> = Object.freeze({
  front: [
    pick('shape', 'Top', 'step', ['flat', 'Straight'], ['step', 'Stepped'], ['arch', 'Arched'], ['peak', 'Pointed'], ['curve', 'Curved']),
    pick('face', 'Face', 'wall', ['wall', 'Like the walls'], ['sign', 'Painted']),
    num('rise', 'Above the walls', 26, 8, 80), words('text', 'Name on it'),
  ],
  porch: [
    wallPick('front'), pick('roof', 'Roof', 'gable', ['flat', 'Flat'], ['gable', 'Pointed'], ['curved', 'Round']),
    num('at', 'From the left end', 60, 0, 1500), num('width', 'Width', 44, 20, 180), num('reach', 'Reaches out', 28, 12, 120), num('height', 'Height', 74, 30, 160),
  ],
  annex: [
    wallPick('right'), pick('roof', 'Roof', 'lean', ['lean', 'Sloping'], ['flat', 'Flat']),
    pick('opening', 'In its wall', 'window', ['window', 'A window'], ['door', 'A door'], ['shutter', 'A roller shutter'], ['none', 'Nothing']),
    num('at', 'From the left end', 60, 0, 1500), num('width', 'Width', 80, 30, 180), num('depth', 'Reaches out', 50, 20, 150), num('height', 'Height', 62, 30, 160),
  ],
  recess: [wallPick('front'), num('at', 'From the left end', 60, 0, 1500), num('depth', 'Set back', 16, 6, 60)],
  balcony: [
    wallPick('front'), pick('storey', 'On storey', '2', ['2', 'Storey 2'], ['3', 'Storey 3'], ['4', 'Storey 4']),
    pick('railing', 'Railing', 'iron', ...RAILING_STYLES.map(([id, label]): [string, string] => [id, label])),
    num('at', 'From the left end', 60, 0, 1500), num('width', 'Width', 50, 24, 180), num('reach', 'Reaches out', 16, 9, 50),
  ],
  bay: [
    wallPick('front'), pick('storey', 'On storey', '1', ['1', 'Ground floor'], ['2', 'Storey 2'], ['3', 'Storey 3'], ['4', 'Storey 4']),
    pick('shape', 'Sides', 'angled', ['angled', 'At an angle'], ['square', 'Square']),
    num('at', 'From the left end', 60, 0, 1500), num('width', 'Width', 54, 26, 170), num('reach', 'Reaches out', 14, 7, 40), num('height', 'Height', 46, 20, 120), num('sill', 'Above the floor', 18, 0, 100),
  ],
  steelstair: [
    wallPick('back'), pick('shape', 'Kind', 'zigzag', ...STAIR_SHAPES), pick('to', 'Up to', '2', ...STAIR_TO), num('height', 'Its own height', 90, 20, 700),
    pick('from', 'Comes up from', 'left', ['left', 'The left'], ['right', 'The right']), pick('steps', 'Steps', 'open', ['open', 'Open grating'], ['chequer', 'Chequer plate']),
    pick('railing', 'Railing', 'bars', ...RAILING_STYLES.map(([id, label]): [string, string] => [id, label])),
    num('at', 'Top landing from the left end', 60, 0, 1500), num('width', 'Width', 18, 10, 40),
  ],
  passage: PASSAGE_FIELDS,
  slope: SLOPE_FIELDS,
  cars: CAR_FIELDS,
  device: DEVICE_FIELDS,
  cable: CABLE_FIELDS,
  vents: VENT_FIELDS,
  ...PADDOCK_FIELDS,
  ...ROOF_SIGN_FIELDS,
  dock: DOCK_FIELDS,
  pipes: PIPE_FIELDS,
  buttress: BUTTRESS_FIELDS,
  scaffold: SCAFFOLD_FIELDS,
  shores: SHORE_FIELDS,
  numberboard: BOARD_FIELDS,
  hoist: HOIST_FIELDS,
  cornertower: CORNER_TOWER_FIELDS,
  clocktower: CLOCK_TOWER_FIELDS,
  lantern: LANTERN_FIELDS,
  glassroof: GLASS_ROOF_FIELDS,
  lightroom: LIGHT_ROOM_FIELDS,
  factorychimney: [
    wallPick('back'), num('at', 'Its middle from the left end', 60, 0, 1500), num('gap', 'Away from the wall', 0, 0, 300),
    pick('shape', 'Shape', 'round', ...SHAPES), num('height', 'Height', 230, ...STACK_LIMITS.height), num('foot', 'Width at the foot', 36, ...STACK_LIMITS.foot), num('mouth', 'Width at the top', 22, ...STACK_LIMITS.mouth),
    pick('crown', 'Top', 'corbel', ...CROWNS), pick('plinth', 'Stands on', 'block', ...PLINTHS), num('plinthHeight', 'Height of the block', 34, ...STACK_LIMITS.plinthHeight),
    pick('bands', 'Iron bands', '6', ['0', 'None'], ['3', 'Three'], ['6', 'Six'], ['9', 'Nine'], ['12', 'Twelve']), pick('ladder', 'Ladder', 'plain', ...LADDERS),
    pick('walls', 'Built of', 'same', ['same', 'The same as the building'], ...WALL_TEXTURES.map(([id, label]): [string, string] => [id, label])), pick('paint', 'Painted', 'none', ...STACK_PAINT), words('text', 'Lettering down the front', ''),
  ],
  unit: [
    pick('kind', 'Unit', 'cooler', ['cooler', 'Cooling unit'], ['fan', 'Extractor'], ['pipes', 'Vent pipes'], ['hatch', 'Roof hatch'], ['tank', 'Water tank'], ['duct', 'Air duct']),
    pick('rotation', 'Turned', '0', ['0', 'Not'], ['90', 'A quarter']), num('x', 'From the left', 40, 0, 1500), num('y', 'From the front', 40, 0, 1500),
  ],
  giant: [
    pick('shape', 'Shape', 'doughnut', ...GIANTS.map(([id, label]): [string, string] => [id, label])), pick('faces', 'Faces', 'front', ['front', 'The front'], ['back', 'The back'], ['left', 'The left'], ['right', 'The right']),
    num('height', 'Height', 44, 20, 110), num('x', 'From the left', 40, 0, 1500), num('y', 'From the front', 40, 0, 1500),
  ],
  roofsign: [
    pick('wall', 'On the slope over', 'front', ['front', 'The front wall'], ['back', 'The back wall'], ['left', 'The left wall'], ['right', 'The right wall']),
    num('at', 'From the left end', 60, 0, 1500), num('up', 'Up the slope', 10, 0, 300), num('width', 'Width', 80, 30, 180), num('height', 'Height', 18, 9, 80), words('text', 'Letters', 'CAFE'),
  ],
  blade: [
    wallPick('front'), pick('shape', 'Ends', 'round', ['square', 'Square'], ['round', 'Rounded'], ['arrow', 'Pointing down']),
    num('at', 'From the left end', 20, 0, 1500), num('up', 'Up the wall', 40, 0, 300), num('reach', 'Reaches out', 17, 9, 40), num('height', 'Height', 60, 20, 180), words('text', 'Letters', 'OPEN'),
  ],
});
export const EXTRAS_MOST = 12;
/** Board and glue of a shop front, plates and members of the rest, mm at 1:32. */
const SIZE = { board: 2.5, glue: 8, plate: 2.4, post: 3.5, gap: 0.2, rim: 2.2, out: 0.8, slope: 14 };
/** Sizes of the roof units, along and across, and high. */
const UNITS: Readonly<Record<string, Vec3>> = Object.freeze({ cooler: [20, 14, 10], fan: [14, 14, 12], pipes: [18, 7, 14], hatch: [15, 15, 5], tank: [20, 20, 24], duct: [46, 9, 11] });

interface House { width: number; depth: number; height: number; baseHeight: number; roof: string; overhangFront: number; standType: string; sign: string; cornice: number; gableFront: string; arch: number; container: string; roofRailing: boolean; roofTexture: string; extras: Extra[]; leaveOut: string[]; lane: unknown; openings: { wall: string; type: string; at: number; width: number; height: number; sill?: number; frame?: boolean; leaf?: string; swing?: unknown; sash?: string }[]; upper: unknown[]; wallTexture: string; wallTextures?: Record<string, string>; textureScale: number; textureJoint: number; textureDepth: number; wear?: number; gutters: boolean; downpipes?: string }
interface Top { width: number; depth: number; ox: number; oy: number; eave: number }
/** A storey, as far as a balcony or a bay on it needs. */
interface Level extends Top { floor: number; lean: number; openings: { wall: string; type: string; at: number; width: number; height: number; sill?: number; frame?: boolean }[] }
const nameOf = (e: Extra) => EXTRA_TYPES.find(([id]) => id === e.type)![1];
/** What an entry is called: its type, numbered where there are more. */
export const extraName = (list: readonly Extra[], i: number) => (list.filter((e) => e.type === list[i].type).length > 1 ? nameOf(list[i]) + ' ' + (list.slice(0, i + 1).filter((e) => e.type === list[i].type).length) : nameOf(list[i]));
const mm = (v: number) => String(Math.round(v * 10) / 10);
const along = (b: House, wall: string) => (wall === 'front' || wall === 'back' ? b.width : b.depth);
export const hasShopFront = (b: { extras?: readonly Extra[] }) => !!b.extras?.some((e) => e.type === 'front');
export const shopFrontGlue = () => SIZE.glue * detailScale();
/** The door opening an entrance is set back behind. */
const doorway = (b: House, e: Extra) => b.openings.find((o) => o.wall === e.wall && o.type === 'door' && Math.abs(o.at - e.at) <= o.width / 2);

/** How far the underside of the roof is above the eaves over a point of the top storey. */
type Rises = (x: number, y: number) => number;
/** A point of the top storey's own plan, from one along a wall of it and one in from it. */
const onTop = (top: Top, wall: Wall, x: number, y: number): Vec2 => (wall === 'front' ? [x, y] : wall === 'back' ? [top.width - x, top.depth - y] : wall === 'left' ? [y, top.depth - x] : [top.width - y, x]);
/** How steep the slope over a wall is where a letter board lies on it; null where that is not one flat slope. */
function slopeUnder(top: Top, e: Extra, rises: Rises): number | null {
  const at = (x: number, y: number) => rises(...onTop(top, e.wall, x, y)), y0 = 1, d = (at(e.at, y0 + 2) - at(e.at, y0)) / 2, tilt = 1 / Math.hypot(1, d), zero = at(e.at, y0) - d * y0;
  // A single slope ends at the wall across from it.
  if (d < 0.12 || (e.up + e.height) * tilt > (e.wall === 'front' || e.wall === 'back' ? top.depth : top.width)) return null;
  for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const v of [0, 0.5, 1]) { const y = (e.up + v * e.height) * tilt; if (Math.abs(at(e.at + u * e.width, y) - zero - d * y) > 0.02) return null; }
  return d;
}

/** Checks a building's extras: known settings, within reach, and only where they can stand. */
export function checkExtras(b: House, top: Top, levels: readonly Level[] = [], rises: Rises = () => 0, stairs?: WallPlace, garage: readonly { x: number; width: number }[] = [], onIt: (list: readonly Extra[]) => readonly { name: string; box: readonly number[] }[] = () => []): Extra[] {
  if (!Array.isArray(b.extras) || b.extras.length > EXTRAS_MOST) throw Error('A building has at most ' + EXTRAS_MOST + ' extras.');
  const k = detailScale();
  // any: an extra as saved, checked here.
  const list = b.extras.map((raw: any, i): Extra => {
    const type = raw && typeof raw === 'object' ? (raw.type as ExtraType) : null;
    if (!type || !Object.hasOwn(EXTRA_FIELDS, type)) throw Error('Extra ' + (i + 1) + ' is of an unknown type.');
    const fields = EXTRA_FIELDS[type];
    if (Object.keys(raw).some((key) => key !== 'type' && !fields.some((f) => f.key === key))) throw Error('Extra ' + (i + 1) + ' has an unknown setting.');
    const out: Extra = { type };
    for (const f of fields) {
      // What is real, or a number of things, is the same at every scale.
      const by = 'range' in f && f.real ? 1 : k, v = raw[f.key] ?? ('range' in f ? f.of * by : f.of);
      if ('range' in f) {
        const lo = f.range[0] * by, hi = f.range[1] * by;
        if (!Number.isFinite(v) || v < lo - 0.011 || v > hi + 0.011 || (f.whole && !Number.isInteger(v))) throw Error(nameOf(out) + ', ' + f.label.toLowerCase().replace(', whatever the scale', '') + ': ' + (f.whole ? 'a whole number from ' : '') + mm(lo) + ' to ' + mm(hi) + (f.whole ? '.' : ' mm.'));
        out[f.key] = v;
      } else if ('choices' in f) {
        if (!f.choices.some(([id]) => id === String(v))) throw Error(nameOf(out) + ': choose ' + f.label.toLowerCase() + ' from the list.');
        out[f.key] = String(v);
      } else if ('picture' in f) out[f.key] = checkPicture(v, nameOf(out));
      else out[f.key] = checkText(v, nameOf(out));
    }
    return out;
  });
  // What a sign can go on, by the add-ons as they are now: the building has them as they came.
  if (stairs?.mounts) { const { mounts } = stairs; stairs = { ...stairs, mounts: (wall) => mounts(wall, list) }; }
  if (list.filter((e) => e.type === 'front').length > 1) throw Error('A building has one shop front.');
  if (list.length && (b.container !== 'none')) throw Error('A container has none of these extras.');
  const names = list.map((_, i) => extraName(list, i));
  checkWays(b, list, names, levels, garage, stairs);
  list.forEach((e, i) => {
    const name = names[i];
    // What is cut into the walls and stands on the floors is checked with the rest of the inside (building.ts).
    if (e.type === 'passage' || e.type === 'slope' || e.type === 'cable' || e.type === 'device') return;
    if (e.type === 'vents') return checkVentSizes(e as unknown as VentSettings, name);
    if (e.type === 'cars') return checkCarSizes(e as unknown as CarSettings, name);
    if (e.type === 'front') {
      if (b.overhangFront > 0) throw Error('The shop front stands where the roof would overhang the front: set the overhang at the front to 0.');
      if (b.gableFront !== 'none' || b.cornice || b.sign === 'fascia') throw Error('The shop front covers the top of the front wall, where a sign, a cornice or a stepped gable would be: choose one.');
      if (b.leaveOut.includes('roof') || b.leaveOut.includes('front')) throw Error('A shop front needs the roof and the front wall.');
      if (b.roofRailing && b.roof === 'flat') throw Error('The shop front stands where the roof railing would be: choose one.');
      return;
    }
    if (e.type === 'roofsign') {
      if (b.roof === 'flat' || b.arch) throw Error(name + ' lies on a sloped roof.');
      if (b.leaveOut.includes('roof')) throw Error(name + ' needs the roof.');
      const long = e.wall === 'front' || e.wall === 'back' ? top.width : top.depth;
      if (e.at - e.width / 2 < -0.011 || e.at + e.width / 2 > long + 0.011) throw Error(name + ' reaches past the end of the roof: its middle at ' + mm(e.width / 2) + ' to ' + mm(long - e.width / 2) + ' mm.');
      if (slopeUnder(top, e, rises) == null) throw Error(name + ' needs one flat slope under all of it, rising from the ' + e.wall + ' wall: choose the slope over another wall, or make it smaller.');
      return;
    }
    if (e.type === 'unit' || e.type === 'giant') {
      if (b.roof !== 'flat' || b.arch) throw Error(name + ' stands on a flat roof.');
      if (b.leaveOut.includes('roof')) throw Error(name + ' needs the roof.');
      const [x0, y0, x1, y1] = unitBox(e);
      const edge = (b.roofRailing ? 6 : 2) * k;
      if (x0 < edge || y0 < edge || x1 > top.width - edge || y1 > top.depth - edge) throw Error(name + ' stands over the edge of the roof: keep it ' + mm(edge) + ' mm in.');
      return;
    }
    if (HIGH.has(e.type)) return checkHigh(b, e, name, stairs);
    const long = along(b, e.wall);
    if (b.leaveOut.includes(e.wall)) throw Error(name + ' needs the ' + e.wall + ' wall.');
    if (e.type === 'recess') {
      const o = doorway(b, e);
      if (!o) throw Error(name + ' goes behind a door in the ' + e.wall + ' wall: put a door there first.');
      if ((o.leaf && o.leaf !== 'open') || o.swing || o.sash) throw Error(name + ' has the door in it: leave the door in the wall itself open, without a leaf.');
      return;
    }
    if (e.type === 'blade') {
      if (e.at < 2 * k || e.at > long - 2 * k) throw Error(name + ' hangs past the end of the wall.');
      return;
    }
    if (e.type === 'balcony' || e.type === 'bay') return checkUpstairs(b, e, name, levels);
    if (onWallHigh(e)) {
      if (!stairs) return;
      const { from, to } = wallPlan(e, stairs, name), z0 = stairs.levels[0].floor + footOf(e), z1 = z0 + highOf(e), j = list.findIndex((o, n) => n !== i && onItsWall(o, stairs).some(({ wall, box: q }) => wall === e.wall && from < q[2] && q[0] < to && z0 < q[3] && q[1] < z1));
      if (j >= 0) throw Error(name + ' runs into ' + names[j].toLowerCase() + ': move one of them.');
      return;
    }
    // Pipes that begin up the wall can go on a building on a stand too.
    if ((e.type === 'pipes' && !onTable(e)) || (isPaddock(e) && !paddockOnTable(e))) { if (stairs) wallPlan(e, stairs, name); return; }
    // Steel stairs, a loading dock, pipes, a porch or a side building stand on the table, beside the base.
    if (b.standType !== 'none') throw Error(name + ' stands on the table: not beside a building on a stand.');
    if (b.lane && e.wall === 'front') throw Error(name + ' would stand on the track into this garage.');
    if (e.type === 'factorychimney') {
      checkStack(stackOf(e, b), name);
      const [from, to] = groundBox(b, { ...e, wall: 'front' }, stairs).filter((_, q) => q % 2 === 0);
      if (from > long || to < 0) throw Error(name + ' stands past the end of the wall: put it at ' + mm(long) + ' mm at most.');
      const doors = [...b.openings.filter((q) => q.wall === e.wall && q.type !== 'window').map((q) => ({ x: q.at - q.width / 2, width: q.width })), ...(e.wall === 'front' ? garage : [])], o = e.gap < 40 * k && doors.some((q) => q.x < to && q.x + q.width > from);
      if (o) throw Error(name + ' would stand in front of a door: move one of them.');
      return;
    }
    if (e.type === 'steelstair') {
      if (e.to === 'roof' && (b.roof !== 'flat' || b.arch || b.leaveOut.includes('roof'))) throw Error(name + ' ends on a flat roof: this one has none.');
      if (stairs) stairPlan(e as unknown as StairSettings, stairs, name);
      return;
    }
    if (e.type === 'scaffold') {
      if (b.lane && scaffoldTurns(e) === 'front') throw Error(name + ' would stand on the track into this garage: choose another wall, or do not take it round that corner.');
      if (stairs) scaffoldOf(e, stairs, name);
      return;
    }
    if (planned(e)) { if (stairs) wallPlan(e, stairs, name); return; }
    if (e.at - e.width / 2 < -0.011 || e.at + e.width / 2 > long + 0.011) throw Error(name + ' reaches past the end of the wall: its middle at ' + mm(e.width / 2) + ' to ' + mm(long - e.width / 2) + ' mm.');
    if (e.type === 'annex' && e.opening !== 'none' && (e.width < 36 * k || e.height < 44 * k)) throw Error(name + ' is too small for ' + { window: 'a window', door: 'a door', shutter: 'a roller shutter' }[e.opening as 'window'] + ': make it at least ' + mm(36 * k) + ' mm wide and ' + mm(44 * k) + ' mm high.');
    // Beside the windows, not over them; a porch's roof above the door it is for.
    for (const o of b.openings) {
      if (o.wall !== e.wall || Math.abs(o.at - e.at) >= (o.width + e.width) / 2 + (o.frame ? 3 * k : 0)) continue;
      const low = b.baseHeight + (o.sill ?? 0), high = low + o.height + (o.frame ? 3 * k : 0);
      // A porch is as high as it stands on the floor of the house, however high its base is.
      if (e.type === 'porch' && !(low - b.baseHeight < e.height + 4 * k && high - b.baseHeight > e.height - k)) continue;
      if (e.type === 'annex' ? o.type === 'window' && low < e.height + 14 * k : low < e.height + 4 * k && high > e.height - k) throw Error(name + (e.type === 'annex' ? ' would cover a window: move one of them.' : ' has its roof across the ' + o.type + ': make it higher than ' + mm(high - b.baseHeight + k) + ' mm, or move it.'));
    }
  });
  if (stairs) { scaffoldClash(b, list, names, stairs); checkPaddock(list, names, (i) => onItsWall(list[i], stairs)); checkMounted(list, names, (e) => wallPlan(e as Extra, stairs)); }
  // On the ground and on the roof they keep clear of each other.
  const boxes = list.map((e) => (onRoof(e) ? unitBox(e) : onGround(e) ? groundBox(b, e, stairs) : null));
  boxes.forEach((p, i) =>
    boxes.forEach((q, j) => {
      if (j <= i || !p || !q || onRoof(list[i]) !== onRoof(list[j])) return;
      if (p[0] < q[2] + k && q[0] < p[2] + k && p[1] < q[3] + k && q[1] < p[3] + k) throw Error(names[i] + ' runs into ' + names[j].toLowerCase() + ': move one of them.');
    }),
  );
  // What stands on the roof or comes up through it keeps clear of the rest there.
  const up = stairs ? onIt(list).map((q) => ({ ...q, i: -1 })) : [];
  if (stairs) list.forEach((e, i) => { for (const box of overRoof(e, stairs, top)) up.push({ name: names[i].toLowerCase(), box, i }); });
  up.forEach((p, i) => up.slice(i + 1).forEach((q) => {
    if (p.i === q.i || (p.i < 0 ? !isHigh(list[q.i]) : !isHigh(list[p.i]) && !isHigh(list[q.i]))) return;
    if (p.box[0] < q.box[2] + k && q.box[0] < p.box[2] + k && p.box[1] < q.box[3] + k && q.box[1] < p.box[3] + k) throw Error(q.name[0].toUpperCase() + q.name.slice(1) + ' runs into ' + p.name + ' on the roof: move one of them.');
  }));
  return list;
}
/** A passage and sloping ground, against the building and all its other add-ons. */
function checkWays(b: House, list: readonly Extra[], names: readonly string[], levels: readonly Level[], garage: readonly { x: number; width: number }[], stairs?: WallPlace) {
  if (!stairs || !list.some((e) => e.type === 'passage' || e.type === 'slope')) return;
  const k = detailScale(), house = { ...b, extras: list }, others = list.map((e, i) => ({ e, name: names[i] }));
  const near = others.flatMap(({ e, name }): InTheWay[] => {
    const of = name.toLowerCase(), on = (u0: number, z0: number, u1: number, z1: number): InTheWay[] => [{ name: of, wall: e.wall as Wall, on: [u0, z0, u1, z1] }];
    if (e.type === 'front' && levels.length === 1) return [{ name: of, wall: 'front', on: [-1, levels[0].eave - levels[0].floor - SIZE.glue * k, b.width + 1, 1e4] }];
    if (e.type === 'blade') return on(e.at - 3 * k, e.up - 2 * k, e.at + 3 * k, e.up + e.height + 2 * k);
    if (onWallHigh(e)) { const { from, to } = wallPlan(e, stairs); return on(from, footOf(e), to, footOf(e) + highOf(e)); }
    if (e.type === 'balcony' && e.storey === '2' && levels[1]) return on(e.at - e.width / 2, levels[1].floor - levels[0].floor - (BALCONY.slab + BALCONY.drop) * k, e.at + e.width / 2, 1e4);
    if (isPaddock(e) && !paddockOnTable(e)) { try { return onItsWall(e, stairs).map((q) => ({ name: of, wall: q.wall, on: [q.box[0], q.box[1] - levels[0].floor, q.box[2], q.box[3] - levels[0].floor] })); } catch { return []; } }
    if (e.type === 'bay' && e.storey === '1') return on(e.at - e.width / 2 - 2 * k, grounded(e) ? 0 : e.sill - e.reach - 3 * k, e.at + e.width / 2 + 2 * k, e.sill + e.height + e.reach + 2 * k);
    return [];
  });
  others.forEach(({ e, name }) => {
    if (e.type === 'passage') {
      // A plan that does not fit its wall is refused under its own name, further on.
      const feet = others.flatMap((o): InTheWay[] => { if (o.e.type === 'scaffold') return scaffoldBoxes(b, o.e, stairs).map((box) => ({ name: o.name.toLowerCase(), box })); if (!onGround(o.e)) return []; try { return [{ name: o.name.toLowerCase(), box: groundBox(b, o.e, stairs) }]; } catch { return []; } });
      checkPassage(house, e as unknown as PassageSettings, name, stairs.inside, garage, [...near, ...feet], others.filter((o) => o.e.type === 'passage' && o.e !== e).map((o) => ({ e: o.e as unknown as PassageSettings, name: o.name })));
    } else if (e.type === 'slope') {
      if (list.filter((q) => q.type === 'slope').length > 1) throw Error('The ground slopes one way: take one Sloping ground off.');
      const instead = (q: Extra) => (q.type === 'bay' ? 'put it more than ' + mm(24 * k) + ' mm above the floor.' : q.type === 'pipes' ? 'let them begin up the wall.' : q.type === 'cornertower' ? 'let it begin up the wall.' : q.type === 'clocktower' ? 'put it on the roof.' : 'take one of the two off.');
      checkSlope(house, e as unknown as SlopeSettings, name, stairs.base, others.filter((o) => onGround(o.e) || o.e.type === 'scaffold').map((o) => ({ name: o.name, instead: instead(o.e) })));
    }
  });
}
/** The plinth of a building on sloping ground, made where it stands. */
export function buildSlope(wasm: Wasm, own: Own, b: House & TextureSettings & { lowerTexture?: string }, P: WallPlace): ExtraPart[] {
  const i = b.extras.findIndex((e) => e.type === 'slope'), ids = idsOf(b.extras, i, P), T = toolsOf(wasm, own), foot = (w: Wall) => (b.lowerTexture && b.lowerTexture !== 'none' ? b.lowerTexture : b.wallTextures?.[w] ?? b.wallTexture);
  return slopeParts(slopeOf(b)!, b, P.base, { walls: { front: foot('front'), back: foot('back'), left: foot('left'), right: foot('right') }, texture: b }).map((p, j) => ({ ...ids[j], solid: p.make(T), apart: p.apart, ...facing(p.pose as Vec3) }));
}
const scaffoldOf = (e: Extra, P: WallPlace, name?: string) => scaffoldPlan(e as unknown as ScaffoldSettings, P, name);
/** The wall scaffolding goes on along, round its corner. */
const scaffoldTurns = (e: Extra) => (e.corner === 'none' ? null : ({ front: ['left', 'right'], right: ['front', 'back'], back: ['right', 'left'], left: ['back', 'front'] } as const)[e.wall as Wall][e.corner === 'left' ? 0 : 1]);
/** Every scaffolding on the plan: its name and what it takes on the table. */
export const scaffoldsOf = (b: { extras: Extra[] }, P: WallPlace) => b.extras.flatMap((e, i) => (e.type === 'scaffold' ? scaffoldBoxes(b as House, e, P).map((box) => ({ name: extraName(b.extras, i), box })) : []));
const scaffoldBoxes = (b: House, e: Extra, P: WallPlace) => scaffoldFeet(scaffoldOf(e, P)).map(({ wall, box: [x0, y0, x1, y1] }): [number, number, number, number] => {
  const p = placeOn(b, wall, x0, y0), q = placeOn(b, wall, x1, y1);
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
});
/** Scaffolding keeps clear of every other add-on on its walls and on the ground. */
function scaffoldClash(b: House, list: readonly Extra[], names: readonly string[], P: WallPlace) {
  const k = detailScale();
  list.forEach((e, i) => {
    if (e.type !== 'scaffold') return;
    const p = scaffoldOf(e, P), mine = scaffoldBoxes(b, e, P);
    list.forEach((o, j) => {
      if (j === i || onRoof(o) || (o.type === 'scaffold' && j < i)) return;
      const its = o.type === 'scaffold' ? scaffoldBoxes(b, o, P) : onGround(o) ? [groundBox(b, o, P)] : [];
      if (mine.some((m) => its.some((q) => m[0] < q[2] + k && q[0] < m[2] + k && m[1] < q[3] + k && q[1] < m[3] + k))) throw Error(names[i] + ' runs into ' + names[j].toLowerCase() + ': move one of them.');
      if (its.length || o.type === 'scaffold') return;
      // Up the wall: how far out it reaches, where that is known.
      const out = planned(o) ? planOf(o, P).deep : o.reach !== undefined ? o.reach + 2 * k : Infinity;
      if (p.gap > out + 0.5) return;
      for (const q of p.runs) for (const w of onItsWall(o, P)) if (w.wall === q.wall && w.box[0] < q.x1 && w.box[2] > q.x0 && w.box[1] < p.top + 1)
        throw Error(names[i] + ' runs into ' + names[j].toLowerCase() + ': ' + (out < 78 * k ? 'put it at least ' + mm(Math.ceil((out + 0.6) * 10) / 10) + ' mm away from the wall, or ' : '') + 'move one of them.');
    });
  });
}
/** The add-ons that are towers, or glass on the roof. */
const HIGH = new Set<string>(['cornertower', 'clocktower', 'lantern', 'glassroof', 'lightroom', ...ROOF_SIGN_TYPES.map(([id]) => id)]);
/** Whether it is one of them, or air slots in the roof. */
export const isHigh = (e: Extra) => HIGH.has(e.type) || (e.type === 'vents' && e.in === 'roof');
const towerOf = (e: Extra, P: WallPlace, name?: string) => towerPlan(e as unknown as TowerSettings, P, name);
const lanternOf = (e: Extra, P: WallPlace, name?: string) => lanternPlan(e as unknown as LanternSettings, P, name);
const glassOf = (e: Extra, P: WallPlace, name?: string) => glassPlan(e as unknown as GlassSettings, P, name);
const lightOf = (e: Extra, P: WallPlace, name?: string) => lightRoomPlan(e as unknown as LightRoomSettings, P, name);
/** What an add-on covers of the roof, on the plan of the top storey. */
function overRoof(e: Extra, P: WallPlace, top: Top): number[][] {
  const at = (q: readonly number[]) => [q[0] - top.ox, q[1] - top.oy, q[2] - top.ox, q[3] - top.oy], k = detailScale();
  if (onRoof(e)) return [unitBox(e)];
  if (e.type === 'vents') return e.in === 'roof' ? [ventBox(e as unknown as VentSettings)] : [];
  if (isTower(e)) { const p = towerOf(e, P); return p.onRoof || p.whole ? [at(towerBox(p))] : []; }
  if (e.type === 'lantern') { const p = lanternOf(e, P); return [[e.x - p.hx, e.y - p.hy, e.x + p.hx, e.y + p.hy]]; }
  if (isRoofSign(e)) return roofSignPlan(e, P).boxes;
  if (e.type === 'lightroom') { const { R } = lightOf(e, P); return [[e.x - R, e.y - R, e.x + R, e.y + R]]; }
  if (e.type === 'glassroof') return glassOf(e, P).lights.map((l) => [l.x - l.width / 2 - P.light.frame - k, l.y - l.depth / 2 - P.light.frame - k, l.x + l.width / 2 + P.light.frame + k, l.y + l.depth / 2 + P.light.frame + k]);
  return [];
}
/** Towers and glass on the roof: where they can be, beyond what their plans say. */
function checkHigh(b: House, e: Extra, name: string, stairs?: WallPlace) {
  if (b.leaveOut.includes('roof')) throw Error(name + ' needs the roof.');
  if (isRoofSign(e)) { if (stairs) roofSignPlan(e, stairs, name); return; }
  if (e.type === 'lightroom') { if (stairs) lightOf(e, stairs, name); return; }
  if (e.type === 'lantern' || e.type === 'glassroof') { if (stairs) { if (e.type === 'lantern') lanternOf(e, stairs, name); else glassOf(e, stairs, name); } return; }
  const walls = towerOnRoof(e) ? [] : e.type === 'clocktower' ? [e.wall as Wall] : CORNER_WALLS[e.corner as string], front = walls.includes('front');
  for (const w of walls) if (b.leaveOut.includes(w)) throw Error(name + ' needs the ' + w + ' wall.');
  if (towerOnGround(e) && b.standType !== 'none') throw Error(name + ' stands on the table: not beside a building on a stand. ' + (e.type === 'cornertower' ? 'Let it begin up the wall.' : 'Put it on the roof.'));
  if (e.type === 'clocktower' && front && b.lane) throw Error(name + ' would stand on the track into this garage.');
  if (front && (b.extras.some((q) => q.type === 'front') || b.gableFront !== 'none')) throw Error(name + ' stands where the shop front or the stepped gable is: choose the back, or take that off.');
  if (front && (b.sign === 'fascia' || b.sign === 'billboard')) throw Error(name + ' stands where the name board is: choose the back, or take the board off.');
  if (stairs) {
    const p = towerOf(e, stairs, name), hung = walls.find((w) => stairs.gutter(w));
    if (e.type === 'clocktower' && p.whole && hung) throw Error(name + ' would cut the gutter over the ' + hung + ' wall in two: choose another wall, or take the gutters off.');
    if (e.type === 'clocktower' && p.whole && stairs.rail) throw Error(name + ' would cut the roof railing in two: put it on the roof or take the railing off.');
    // The downpipe of a gutter comes down at one end of its wall.
    const [here, past] = walls, pipe = e.type === 'cornertower' && ((stairs.gutter(here) && b.downpipes === 'left') || (stairs.gutter(past) && b.downpipes === 'right'));
    if (pipe) throw Error(name + ' stands where a downpipe comes down: put the downpipes at the other end.');
  }
}
/** The two walls that meet at a corner: the one that begins there as you look at it, then the one that ends there. */
const CORNER_WALLS: Readonly<Record<string, Wall[]>> = { frontleft: ['front', 'left'], frontright: ['right', 'front'], backright: ['back', 'right'], backleft: ['left', 'back'] };
/** Cuts a building clear of its towers, before the add-ons are made. */
export function cutForExtras(wasm: Wasm, own: Own, b: House, parts: { id: string; name: string; role: string; solid: Manifold }[], P: WallPlace) {
  const plans = b.extras.map((e, i) => (isTower(e) ? towerOf(e, P, extraName(b.extras, i)) : null)).filter((p) => p !== null);
  if (plans.length) cutForTowers(toolsOf(wasm, own), plans, parts);
}
/** Whether a bay window stands on the table: low on the ground floor. */
const grounded = (e: Extra) => e.type === 'bay' && e.storey === '1' && e.sill <= 24 * detailScale();
const onGround = (e: Extra) => e.type === 'porch' || e.type === 'annex' || e.type === 'steelstair' || e.type === 'dock' || e.type === 'buttress' || e.type === 'shores' || e.type === 'factorychimney' || (e.type === 'pipes' && onTable(e)) || (isTower(e) && towerOnGround(e)) || grounded(e) || (isPaddock(e) && paddockOnTable(e));
/** Whether pipes come up from the table: not where they begin up the wall, or only run along it. */
const onTable = (e: Extra) => e.low <= 0.01 && e.run !== 'along';
const wallPlan = (e: Extra, P: WallPlace, name?: string): WallPlan => (isPaddock(e) ? paddockPlan(e, P, name) : e.type === 'hoist' ? hoistPlan(e as unknown as HoistDoor, P, name) : e.type === 'numberboard' ? wallBoardPlan(e as unknown as BoardOnWall, P, name) : e.type === 'shores' ? shorePlan(e as unknown as ShoreSettings, P, name) : e.type === 'dock' ? dockPlan(e as unknown as DockSettings, P, name) : e.type === 'buttress' ? buttressPlan(e as unknown as ButtressSettings, P, name) : pipePlan(e as unknown as PipeSettings, P, name));
/** The extras that are made to a plan of their own: which parts they have depends on their settings. */
const planned = (e: Extra) => e.type === 'steelstair' || e.type === 'dock' || e.type === 'pipes' || e.type === 'buttress' || e.type === 'shores' || onWallHigh(e) || isPaddock(e);
/** The ones that hang on a wall without reaching the table, as high as their plan makes them. */
const onWallHigh = (e: Extra) => e.type === 'numberboard' || e.type === 'hoist';
const footOf = (e: Extra): number => (e.type === 'hoist' ? e.sill : e.up);
const highOf = (e: Extra) => (e.type === 'hoist' ? hoistHigh(e as unknown as HoistDoor) : boardHigh(e as unknown as BoardOnWall));
/** The settings that say nothing as the others stand: their fields stay away. */
export function idleFields(e: { type: string; [key: string]: unknown }): string[] {
  if (e.type === 'steelstair') return [...(e.to === 'height' ? [] : ['height']), ...(e.shape === 'ladder' ? ['from', 'steps', 'railing'] : [])];
  if (e.type === 'dock') return [...(e.level === 'own' ? [] : ['height']), ...(e.railing === 'none' ? ['rails'] : []), ...(e.canopy === 'none' ? ['held', 'headroom', 'text'] : [])];
  if (isPaddock(e)) return paddockIdle(e);
  if (isRoofSign(e)) return roofSignIdle(e);
  if (e.type === 'lightroom') return idleLightRoom(e);
  if (isTower(e)) return idleTower(e);
  if (e.type === 'passage') return [...(e.edge === 'none' ? ['edgeWide'] : []), ...idleLift(e)];
  if (e.type === 'slope') return slopeIdle(e);
  if (e.type === 'hoist') return idleHoist(e as { beam?: unknown });
  if (e.type === 'cable') return idleCable(e);
  if (e.type === 'vents') return idleVent(e);
  if (e.type === 'device') return idleDevice(e);
  if (e.type === 'cars') return idleCars(e);
  if (e.type === 'factorychimney') return ['block', 'panels'].includes(e.plinth as string) ? [] : ['plinthHeight'];
  if (e.type === 'buttress' || e.type === 'shores') return e.count === '1' ? ['spacing'] : [];
  if (e.type === 'scaffold') return idleScaffold(e);
  if (e.type === 'pipes') return [...(e.kind === 'duct' ? ['count', 'valve'] : []), ...(e.run === 'up' ? ['length', 'side', ...(e.to === 'height' ? [] : ['height'])] : ['to']), ...(e.run === 'along' ? ['low'] : [])];
  return [];
}
const planOf = (e: Extra, P: WallPlace) => (e.type === 'steelstair' ? stairPlan(e as unknown as StairSettings, P) : wallPlan(e, P));
/** The chimney an entry asks for, of what its building is made of unless it says otherwise. */
const stackOf = (e: Extra, b?: House): StackSettings => ({
  shape: e.shape, height: e.height, foot: e.foot, mouth: e.mouth, plinth: e.plinth, plinthHeight: e.plinthHeight, crown: e.crown, bands: Number(e.bands), ladder: e.ladder, paint: e.paint, text: e.text,
  walls: e.walls !== 'same' ? e.walls : b?.wallTextures?.[e.wall] ?? b?.wallTexture ?? 'plain', wear: b?.wear ?? 0, texture: b && { textureScale: b.textureScale, textureJoint: b.textureJoint, textureDepth: b.textureDepth },
});
/** Where the middle of a chimney stands before its wall: clear of what stands out there, and of the roof where its shaft passes it. */
function stackSpot(b: House, e: Extra, stairs?: WallPlace): Vec2 {
  const p = stackPlan(stackOf(e)), k = detailScale(), eave = stairs?.levels.at(-1)?.eave ?? 0, over = stairs ? stairs.out(e.wall as Wall, true) : 0, wall = stairs ? stairs.out(e.wall as Wall, false) : 0;
  // Up at the eaves it is narrower, but for its crown.
  const roof = p.H < eave - 12 * k ? 0 : over + (over > wall || b.gutters ? (b.gutters ? 8 * k : 0) + (p.zc < eave + 20 * k ? p.reach : p.at(Math.max(p.zp, eave - 12 * k)) + p.band.out + k) : 0);
  return [e.at, -(Math.max(wall + p.reach, roof) + e.gap + 0.4)];
}
/** A balcony goes at a door upstairs; a bay window round a window or on a plain wall. */
function checkUpstairs(b: House, e: Extra, name: string, levels: readonly Level[]) {
  const k = detailScale(), i = Number(e.storey) - 1, s = levels[i], under = levels[i - 1], lo = e.at - e.width / 2, hi = e.at + e.width / 2;
  if (!s) throw Error(name + ' is on storey ' + e.storey + ': the building has ' + levels.length + '.');
  const long = e.wall === 'front' || e.wall === 'back' ? s.width : s.depth;
  if (lo < -0.011 || hi > long + 0.011) throw Error(name + ' reaches past the end of the wall: its middle at ' + mm(e.width / 2) + ' to ' + mm(long - e.width / 2) + ' mm.');
  if (s.lean) throw Error(name + ' needs an upright wall: storey ' + e.storey + ' leans out.');
  const plane = (l: Level) => ({ front: l.oy, back: l.oy + l.depth, left: l.ox, right: l.ox + l.width })[e.wall as Wall];
  const start = (l: Level) => ({ front: l.ox, back: -(l.ox + l.width), left: -(l.oy + l.depth), right: l.oy })[e.wall as Wall];
  const meets = (l: Level, o: Level['openings'][number]) => { const at = o.at + start(l) - start(s); return o.wall === e.wall && Math.abs(at - e.at) < (o.width + e.width) / 2; };
  const topOf = (o: Level['openings'][number]) => (o.sill ?? 0) + o.height + (o.frame ? 3 * k : 0);
  if (e.type === 'balcony') {
    if (Math.abs(plane(s) - plane(under)) > 0.01) throw Error(name + ' is glued to the wall under it: the storey below has to stand flush with it.');
    const low = s.floor - (BALCONY.slab + BALCONY.drop) * k;
    if (under.openings.some((o) => meets(under, o) && under.floor + topOf(o) > low)) throw Error(name + ' has its brackets across a window or a door of the storey below: keep the top of that at most ' + mm(low - under.floor) + ' mm above its floor.');
    for (const o of s.openings) if (meets(s, o) && (o.sill ?? 0) < 0.01 && (o.at - o.width / 2 < lo - 0.01 || o.at + o.width / 2 > hi + 0.01)) throw Error(name + ' is narrower than the door it is at, or stands beside it: put its middle at ' + mm(o.at) + ' mm.');
    return;
  }
  if (b.lane && e.wall === 'front' && i === 0) throw Error(name + ' would stand on the track into this garage.');
  if (b.standType !== 'none' && grounded(e)) throw Error(name + ' stands on the table: not beside a building on a stand.');
  const high = e.sill + e.height + Math.max(4 * k, e.reach * 0.6) + 1.4 * k, wall = s.eave - s.floor;
  if (high > wall) throw Error(name + ' and its roof reach past the top of the wall: at most ' + mm(Math.max(0, wall - high + e.height)) + ' mm high here.');
  if (!grounded(e) && e.sill < Math.max(6 * k, e.reach * 0.9) + 1.4 * k && (i === 0 || !under || Math.abs(plane(s) - plane(under)) > 0.01 || under.openings.some((o) => meets(under, o) && under.floor + topOf(o) > s.floor + e.sill - e.reach - 3 * k))) throw Error(name + ' has no room for its foot: raise it, or let it reach out less.');
  for (const o of s.openings) {
    if (!meets(s, o)) continue;
    const t = 2.2 * k + 0.5;
    if (o.frame || o.type === 'door' || o.at - o.width / 2 < lo + t || o.at + o.width / 2 > hi - t || (o.sill ?? 0) < e.sill - 0.01 || (o.sill ?? 0) + o.height > e.sill + e.height + 0.01) throw Error(name + ' covers part of a window or a door: keep clear of it, or have a plain window without a frame wholly behind it.');
  }
}
/** What stands on a flat roof. */
const onRoof = (e: Extra) => e.type === 'unit' || e.type === 'giant';
const unitBox = (e: Extra): number[] => {
  if (e.type === 'giant') { const [a, c] = giantSize(e.shape as Giant, e.height), [w, d] = e.faces === 'left' || e.faces === 'right' ? [c, a] : [a, c]; return [e.x - w / 2, e.y - d / 2, e.x + w / 2, e.y + d / 2]; }
  const k = detailScale(), [a, c] = UNITS[e.kind as string], [w, d] = e.rotation === '90' ? [c, a] : [a, c];
  return [e.x - (w * k) / 2, e.y - (d * k) / 2, e.x + (w * k) / 2, e.y + (d * k) / 2];
};
/** What the extras cover of the roof, on the plan of the top storey: units and giants on a flat one, lettering on a slope. */
export function roofExtras(list: readonly Extra[], top: Pick<Top, 'width' | 'depth'>, rises: (x: number, y: number) => number, stairs?: WallPlace): { name: string; box: number[] }[] {
  return list.flatMap((e, i) => {
    const name = 'the ' + extraName(list, i).toLowerCase();
    if (onRoof(e)) return [{ name, box: unitBox(e) }];
    if (stairs && isHigh(e)) return overRoof(e, stairs, stairs.levels.at(-1) as Level).map((box) => ({ name, box }));
    if (e.type !== 'roofsign') return [];
    // Its board lies on the slope: as deep on the plan as that makes it, from its foot up.
    const at = (v: number, d: number): Vec2 => (e.wall === 'front' ? [v, d] : e.wall === 'back' ? [top.width - v, top.depth - d] : e.wall === 'left' ? [d, top.depth - v] : [top.width - d, v]);
    const steep = rises(...at(e.at, 1)) - rises(...at(e.at, 0)), k = Math.hypot(1, steep), [a, b] = [at(e.at - e.width / 2, e.up / k - steep * 4), at(e.at + e.width / 2, (e.up + e.height) / k)];
    return [{ name, box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] }];
  });
}
const TURN: Readonly<Record<Wall, number>> = { front: 0, right: 90, back: 180, left: -90 };
/** A point of a wall's own frame, on the plan. */
const placeOn = (b: House, wall: Wall, x: number, y: number): Vec2 => (wall === 'front' ? [x, y] : wall === 'back' ? [b.width - x, b.depth - y] : wall === 'left' ? [y, b.depth - x] : [b.width - y, x]);
const LEDGE = 3;
function groundBox(b: House, e: Extra, stairs?: WallPlace): number[] {
  if (isTower(e)) return stairs ? towerBox(towerOf(e, stairs)) : [0, 0, 0, 0];
  if (e.type === 'factorychimney') {
    const s = stackPlan(stackOf(e)), [x, y] = stackSpot(b, e, stairs), [p, q] = [placeOn(b, e.wall, x - s.reach, y - s.reach - 2.6 * s.k), placeOn(b, e.wall, x + s.right, y + s.reach)];
    return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  }
  if (planned(e)) {
    if (!stairs) return [0, 0, 0, 0];
    const s = planOf(e, stairs), [p, q] = [placeOn(b, e.wall, s.from, -s.deep), placeOn(b, e.wall, s.to, 0)];
    return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  }
  const k = detailScale(), out = Math.max(e.type === 'annex' ? e.depth + LEDGE * k : e.reach + 2 * k, 0), side = (e.type === 'annex' ? LEDGE : 2) * k;
  const [p, q] = [placeOn(b, e.wall, e.at - e.width / 2 - side, -out), placeOn(b, e.wall, e.at + e.width / 2 + side, 0)];
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
}
/**
 * What an extra takes up of the wall it is against, for what is put on that
 * wall besides: along the ground floor's wall and up from the table, roughly;
 * nothing for one that is against no wall, or stands clear of it. A tower at a
 * corner is on two.
 */
export function onItsWall(e: Extra, P: WallPlace): { wall: Wall; box: [number, number, number, number]; close?: boolean }[] {
  if (isTower(e)) return onWalls(towerOf(e, P), P);
  const k = detailScale();
  if (!e.wall || onRoof(e) || e.type === 'scaffold' || e.type === 'front' || e.type === 'recess' || e.type === 'roofsign' || e.type === 'cable' || e.type === 'vents') return [];
  const box = (u0: number, z0: number, u1: number, z1: number) => [{ wall: e.wall as Wall, box: [u0, z0, u1, z1] as [number, number, number, number] }];
  const base = P.levels[0].floor;
  if (onWallHigh(e)) { const s = planOf(e, P); return box(s.from, base + footOf(e), s.to, base + footOf(e) + highOf(e)); }
  if (planned(e)) { const s = planOf(e, P); if ('on' in s && s.on) return s.on.map((q) => ({ wall: e.wall as Wall, box: [...q] as [number, number, number, number] })); return 'high' in s && s.high ? [...box(s.from, s.high[0], s.to, s.high[1]), ...(s.close ?? []).flatMap((q) => box(...q).map((w) => ({ ...w, close: true })))] : box(s.from, 0, s.to, e.type === 'buttress' || e.type === 'shores' ? e.height + 3 * k : e.type === 'dock' ? P.levels[0].eave : Infinity); }
  if (e.type === 'factorychimney') { const s = stackPlan(stackOf(e)); return e.gap > 3 * k ? [] : box(e.at - s.reach - k, 0, e.at + s.right + k, Infinity); }
  if (e.type === 'blade') return box(e.at - 4 * k, base + e.up - k, e.at + 4 * k, base + e.up + e.height + k);
  const half = (e.width ?? 0) / 2 + 4 * k, on = P.levels[Number(e.storey ?? 1) - 1]?.floor ?? base;
  if (e.type === 'balcony') return box(e.at - half, on - 12 * k, e.at + half, on + 30 * k);
  if (e.type === 'bay') return box(e.at - half, grounded(e) ? 0 : on + e.sill - 16 * k, e.at + half, on + e.sill + e.height + 14 * k);
  return box(e.at - half, 0, e.at + half, e.height + (e.roof === 'gable' || e.roof === 'curved' ? half : 16 * k) + 4 * k);
}
/** What the extras of a building take on the table, as rectangles on the plan. */
export const extraFeet = (b: { extras?: Extra[] }, stairs?: WallPlace) => [...(b.extras ?? []).filter(onGround).map((e) => groundBox(b as House, e, stairs) as [number, number, number, number]), ...(stairs ? [...slopeFeet(b as House, stairs.base), ...scaffoldsOf({ extras: b.extras ?? [], ...b }, stairs).map((q) => q.box)] : [])];

/** The railings and front edges of the add-ons before a wall, that a sign goes on: along the ground floor's wall, up from the table. */
export function extraMounts(list: readonly Extra[], P: WallPlace, wall: string): Mount[] {
  const k = detailScale();
  return list.flatMap((e, i): Mount[] => {
    if (e.wall !== wall) return [];
    const name = 'the ' + extraName(list, i).toLowerCase(), here = { name, x0: e.at - e.width / 2, x1: e.at + e.width / 2 };
    if (e.type === 'balcony') { const z0 = P.levels[Number(e.storey) - 1]?.floor; return z0 === undefined ? [] : [{ ...here, rail: true, y: -e.reach + Math.max(1.1, 1.2 * k), z0, z1: z0 + BALCONY.rail * k }]; }
    if (e.type === 'porch') { const o = 2.5 * k, z = P.levels[0].floor + e.height; return e.roof === 'flat' ? [{ rail: false, name, x0: here.x0 - o, x1: here.x1 + o, y: -e.reach - o, z0: z - 4 * k, z1: z + P.roof }] : []; }
    if (!['dock', 'fabricawning', 'coveredwalk'].includes(e.type)) return [];
    const { edge } = wallPlan(e, P, extraName(list, i));
    return edge ? [{ ...edge, rail: false, name, x0: e.at + edge.x0, x1: e.at + edge.x1 }] : [];
  });
}

type Id = { id: string; name: string; role: string };
const PARTS: Readonly<Record<ExtraType, readonly (readonly [string, string, string])[]>> = {
  front: [['front', '', 'wall']],
  porch: [['floor', ', floor', 'buildingBase'], ['frame', ', posts', 'frame'], ['roof', ', roof', 'roof']],
  annex: [['floor', ', floor', 'buildingBase'], ['wall', ', long wall', 'wall'], ['end-1', ', left end', 'wall'], ['end-2', ', right end', 'wall'], ['roof', ', roof', 'roof']],
  recess: [['entrance', '', 'wall']],
  balcony: [['slab', '', 'buildingBase'], ['rail-1', ', front railing', 'frame'], ['rail-2', ', left railing', 'frame'], ['rail-3', ', right railing', 'frame']],
  bay: [['foot', ', foot', 'wall'], ['bay', '', 'wall'], ['cap', ', roof', 'roof']],
  // Made of what its plan says: idsOf.
  steelstair: [],
  dock: [],
  pipes: [],
  buttress: [],
  scaffold: [],
  shores: [],
  numberboard: [],
  hoist: [],
  factorychimney: [],
  cornertower: [],
  clocktower: [],
  lantern: [],
  glassroof: [],
  unit: [['unit', '', 'frame']],
  giant: [['shape', '', 'wall']],
  roofsign: [['board', '', 'door']],
  blade: [['sign', '', 'wall']],
  passage: [],
  slope: [],
  cars: [],
  device: [],
  // Cut into the building, no parts of their own.
  cable: [],
  vents: [],
  gallery: [],
  positions: [],
  fabricawning: [],
  tyrerack: [],
  coveredwalk: [],
  roofbeams: [],
  glassfront: [],
  eaves: [],
  longbalcony: [],
  bellgable: [],
  cabledock: [],
  slipway: [],
  lightroom: [],
  linkbridge: [],
  noticeboard: [],
  signs: [],
  picturesign: [],
  speakers: [],
  framesign: [],
  roofspeakers: [],
};
const DRESS: TowerDress = { walls: 'plain', wear: 0 };
/** The parts of a tower or of glass on the roof, and what brings each to its place. */
function highItems(e: Extra, P: WallPlace, dress = DRESS, others: readonly Manifold[] = []): { items: PlainPart[]; turn: number; place: (T: Tools, s: Manifold) => Manifold } {
  if (isTower(e)) { const p = towerOf(e, P); return { items: towerItems(p, dress, others), turn: p.turn, place: (T, s) => placeTower(T, p, s) }; }
  if (e.type === 'scaffold') {
    // Drawn against the wall of the ground floor.
    const wall = e.wall as Wall, turn = TURN[wall], g = P.levels[0], [x, y] = placeOn({ width: g.width, depth: g.depth } as House, wall, 0, 0);
    return { items: scaffoldItems(scaffoldOf(e, P)), turn, place: (T, s) => T.own(T.own(s.rotate([0, 0, turn])).translate([x, y, 0])) };
  }
  if (e.type === 'lantern') { const p = lanternOf(e, P); return { items: lanternItems(p, others), turn: p.across ? 90 : 0, place: (T, s) => placeLantern(T, p, s) }; }
  if (isRoofSign(e)) return { items: roofSignPlan(e, P).items(), turn: 0, place: (_, s) => s };
  if (e.type === 'lightroom') return { items: lightOf(e, P).items(), turn: 0, place: (_, s) => s };
  if (e.type === 'passage' || e.type === 'slope') {
    const { width, depth, floor: baseHeight, openings } = P.levels[0] as Level, house = { width, depth, baseHeight, openings, extras: [e] };
    return { items: e.type === 'passage' ? [...liningParts(e as unknown as PassageSettings, house, P.inside), ...seatParts(e as unknown as LiftSettings, house, P.base, P.grips, P.down)] : slopeParts(e as unknown as SlopeSettings, house, P.base, null), turn: 0, place: (_, s) => s };
  }
  if (e.type === 'device') return { items: deviceParts(e as unknown as DeviceSettings, floorOf(e, P)), turn: 0, place: (_, s) => s };
  if (e.type === 'cars') return { items: carParts(e as unknown as CarSettings, P.firstCar?.(e)), ...placeCars(e as unknown as CarSettings, floorOf(e, P)) };
  return { items: glassItems(glassOf(e, P)), turn: 0, place: (_, s) => s };
}
const floorOf = (e: Extra, P: WallPlace) => (P.levels[Number(e.storey) - 1] ?? P.levels[0]).floor;
/** The number of the first place of an entry: on from the places before it in the list. */
export const firstCar = (list: readonly Extra[], e: object) => list.slice(0, Math.max(0, list.indexOf(e as Extra))).reduce((n, q) => (q.type === 'cars' ? n + carRoom(q as unknown as CarSettings).n * Number(q.levels) : n), 1);
/** The add-ons made as parts of their own, turned and brought to their place. */
const ofParts = (e: Extra) => HIGH.has(e.type) || e.type === 'scaffold' || e.type === 'passage' || e.type === 'slope' || e.type === 'cars' || e.type === 'device';
const idsOf = (list: readonly Extra[], i: number, stairs?: WallPlace): Id[] => (planned(list[i]) && stairs ? planOf(list[i], stairs).items.map((p): [string, string, string] => [p.key, p.name, p.role]) : list[i].type === 'factorychimney' ? stackParts(stackOf(list[i]), [0, 0]).map((p): [string, string, string] => [p.id, ', ' + p.name.toLowerCase(), p.role]) : ofParts(list[i]) && stairs ? highItems(list[i], stairs).items.map((p): [string, string, string] => [p.id, ', ' + p.name.toLowerCase(), p.role]) : PARTS[list[i].type]).map(([key, more, role]) => ({ id: 'extra-' + (i + 1) + '-' + key, name: (list[i].type === 'unit' ? unitName(list, i) : extraName(list, i)) + more, role }));
const unitName = (list: readonly Extra[], i: number) => {
  const f = EXTRA_FIELDS.unit[0] as { choices: readonly (readonly [string, string])[] }, kind = list[i].kind, same = list.filter((e) => e.type === 'unit' && e.kind === kind).length;
  return f.choices.find(([id]) => id === kind)![1] + (same > 1 ? ' ' + list.slice(0, i + 1).filter((e) => e.type === 'unit' && e.kind === kind).length : '');
};
/** The parts the extras are made of, without geometry. */
export const extraParts = (list: readonly Extra[], stairs?: WallPlace): Id[] => list.flatMap((_, i) => idsOf(list, i, stairs));

/** A shop front's top edge at u (0 to 1 along it), as a share of its rise. */
export function frontTop(shape: string, u: number) {
  const m = Math.abs(2 * u - 1); // 0 in the middle, 1 at the ends
  if (shape === 'step') return m < 0.45 ? 1 : m < 0.75 ? 0.72 : 0.45;
  if (shape === 'arch') return m > 0.7 ? 0.5 : 0.5 + 0.5 * Math.sqrt(1 - (m / 0.7) ** 2);
  if (shape === 'peak') return 0.45 + 0.55 * (1 - m);
  if (shape === 'curve') return 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(Math.PI * m));
  return 1;
}
function frontOutline(shape: string, W: number, foot: number, eave: number, rise: number): Ring {
  const us = shape === 'step' ? [0, 0.125, 0.275, 0.725, 0.875, 1] : shape === 'peak' ? [0, 0.5, 1] : shape === 'flat' ? [0, 1] : Array.from({ length: 65 }, (_, i) => i / 64);
  const line: Vec2[] = [];
  if (shape === 'step') for (let i = 0; i < us.length - 1; i++) { const z = eave + rise * frontTop(shape, (us[i] + us[i + 1]) / 2); line.push([us[i] * W, z], [us[i + 1] * W, z]); }
  else if (shape === 'arch') line.push([0, eave + rise * 0.5], ...Array.from({ length: 49 }, (_, i): Vec2 => { const m = -0.7 * Math.cos((Math.PI * i) / 48); return [((1 + m) / 2) * W, eave + rise * (0.5 + 0.5 * Math.sin((Math.PI * i) / 48))]; }), [W, eave + rise * 0.5]);
  else for (const u of us) line.push([u * W, eave + rise * frontTop(shape, u)]);
  return [[0, foot], [W, foot], ...line.reverse()];
}

export interface ExtraPart extends Id { solid: Manifold; apart: Vec3; outward?: Vec3; turn?: [number, number]; flip?: boolean }
/**
 * Makes the extras of a building. `floor` is the top of its base, `walls` its
 * outside walls as made: a part against them is cut clear of what stands out on
 * them. `plateRoom`: the longest piece that fits the plate, null for any.
 */
export function buildExtras(wasm: Wasm, own: Own, b: House & TextureSettings, top: Top, { floor, roof, wall: t, walls, plateRoom, levels, others, rises, stairs }: { stairs: WallPlace; rises: Rises; floor: number; roof: number; wall: number; walls: Partial<Record<Wall, Manifold>>; plateRoom: number | null; levels: readonly Level[]; others: readonly Manifold[] }): ExtraPart[] {
  const { Manifold, CrossSection } = wasm;
  const { box, poly, sweep } = kitShapes(wasm, own);
  const k = detailScale();
  const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
  const union = (...s: Manifold[]) => (s.length === 1 ? s[0] : own(Manifold.union(s)));
  const minus = (a: Manifold, ...cuts: Manifold[]) => (cuts.length ? own(a.subtract(own(Manifold.union(cuts)))) : a);
  const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const texture = (kind: string, [x0, x1]: Vec2, [z0, z1]: Vec2, y: number, keep: Ring[], thick: number) => {
    // The joints of a wall facing -y at y, clear of the outlines in keep and of its edges.
    const joints = jointPolygons(kind, [x0, x1], [z0, z1], b, 5, floor);
    let room = poly(rect(x0 + 0.8, z0 + 0.4, x1 - 0.8, z1 - 0.4));
    if (keep.length) room = own(room.subtract(own(own(CrossSection.union(keep.map(poly))).offset(0.8, 'Miter', 2))));
    // A pattern, or wear on any texture.
    const cuts = room.isEmpty() ? [] : faceCuts(wasm, own, kind, { ...b, textureRelief: 0 }, { place: 'wall', x: [x0, x1], y: [z0, z1], yOrigin: floor, seed: 5, most: roomIn(thick, b), clip: { inner: room, corner: room }, at: (q) => own(q.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, y - 1, 0, 1])) });
    if (joints.length) {
      let cs = own(own(new CrossSection(joints, 'Positive')).intersect(poly(rect(x0 + 0.8, z0 + 0.4, x1 - 0.8, z1 - 0.4))));
      if (keep.length) cs = own(cs.subtract(own(own(CrossSection.union(keep.map(poly))).offset(0.8, 'Miter', 2))));
      if (!cs.isEmpty()) cuts.push(tagged(own, sweep(cs, X, Z, [0, y, 0], [0, 1, 0], -1, b.textureDepth), kind, 1));
    }
    return cuts.length ? union(...cuts) : null;
  };
  /** Letters as an outline, their middle at a point. */
  const raised = (text: string, high: number, [u, v]: Vec2) => own(own(textShape(wasm, own, text, high)).translate([u - textWidth(text, high) / 2, v - high / 2]));
  const names = b.extras.map((_, i) => idsOf(b.extras, i, stairs));
  const out: ExtraPart[] = [];
  b.extras.forEach((e, i) => {
    const ids = names[i];
    if (e.type === 'front') {
      const T = SIZE.board * k, W = top.width, foot = top.eave - SIZE.glue * k, ring = frontOutline(e.shape, W, foot, top.eave, e.rise);
      let board = sweep(ring, X, Z, O, Y, -T, 0);
      const face = poly(ring), inner = own(face.offset(-SIZE.rim * k, 'Miter', 2));
      const rim = own(face.subtract(inner));
      const on: Manifold[] = [painted(own, sweep(rim, X, Z, O, Y, -T - SIZE.out * k, -T + 0.01), 'trim')];
      // The name, on a board of its own where the face is as the walls are.
      // As large as fits under the outline of the top, over the name's whole width.
      const z0 = foot + 1.7 * SIZE.rim * k, long = (size: number) => Math.max(e.face === 'wall' ? W * 0.4 : 0, textWidth(e.text, size) + 8 * k);
      const under = (wide: number) => top.eave + e.rise * frontTop(e.shape, Math.max(0, 0.5 - wide / W / 2)) - 1.7 * SIZE.rim * k;
      let size = e.text ? Math.min(28 * k, LETTERING.height[1]) : 0;
      while (size > 2.5 * k && (long(size) > W - 4 * SIZE.rim * k || z0 + size + 4 * k > under(long(size)))) size -= 0.25 * k;
      const z1 = under(long(size));
      const letters: Manifold[] = [], keep: Ring[] = [];
      if (size > 2.5 * k) {
        const zc = (z0 + z1) / 2, plaque = e.face === 'wall' ? SIZE.out * k : 0;
        if (plaque) {
          const pw = long(size);
          const plate = rect(W / 2 - pw / 2, zc - size / 2 - 2 * k, W / 2 + pw / 2, zc + size / 2 + 2 * k);
          keep.push(plate);
          on.push(painted(own, sweep(own(poly(plate).intersect(inner)), X, Z, O, Y, -T - plaque, -T + 0.01), 'door'));
        }
        const text = raisedText(wasm, own, e.text, size, [W / 2, zc], -0.01, LETTERING.depth);
        letters.push(painted(own, own(text.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, -T - plaque, 0, 1])), 'trim'));
      }
      if (e.face === 'sign') board = painted(own, board, 'door');
      else if (b.wallTexture !== 'plain' || b.wear) {
        const cs = texture(b.wallTexture, [0, W], [foot, top.eave + e.rise], -T, keep, T);
        if (cs) board = own(board.subtract(own(cs.intersect(sweep(inner, X, Z, O, Y, -T - 2, 0)))));
      }
      board = own(union(board, ...on, ...letters).translate([top.ox, top.oy, 0]));
      // Longer than the plate, it is cut straight across and glued end to end on the wall.
      const n = plateRoom ? Math.max(1, Math.ceil((W - 0.01) / plateRoom)) : 1;
      for (let j = 0; j < n; j++) {
        const solid = n === 1 ? board : own(board.intersect(box(top.ox + (j * W) / n - (j ? 0 : 5), top.oy - 50, 0, top.ox + ((j + 1) * W) / n + (j === n - 1 ? 5 : 0), top.oy + 50, 1e4)));
        out.push({ ...ids[0], ...(n > 1 && { id: ids[0].id + '-' + (j + 1), name: ids[0].name + ' ' + (j + 1) + ' of ' + n }), solid, outward: [0, -1, 0], apart: [(j - (n - 1) / 2) * 6, -25, 10] });
      }
      return;
    }
    if (e.type === 'unit') {
      const solid = own(own(unit(e.kind).rotate([0, 0, e.rotation === '90' ? 90 : 0])).translate([top.ox + e.x, top.oy + e.y, top.eave + roof]));
      // Standing up, as it stands on the roof.
      out.push({ ...ids[0], solid: tagged(own, solid, 'galvanised', 0, 'prop'), turn: [0, 0], apart: [0, 0, 50] });
      return;
    }
    if (e.type === 'giant') {
      const deep = giantSize(e.shape as Giant, e.height)[1], a = TURN[e.faces as Wall], [x, y] = ({ front: [0, -1], right: [1, 0], back: [0, 1], left: [-1, 0] } as const)[e.faces as Wall];
      const solid = own(own(own(giantShape(wasm, own, e.shape as Giant, e.height).translate([0, deep / 2, 0])).rotate([0, 0, a])).translate([top.ox + e.x, top.oy + e.y, top.eave + roof + 0.05]));
      // On its flat back to print.
      out.push({ ...ids[0], solid, outward: [x, y, 0], apart: [0, 0, 60] });
      return;
    }
    if (e.type === 'roofsign') {
      const d = slopeUnder(top, e, rises)!, angle = (Math.atan(d) * 180) / Math.PI, a = TURN[e.wall as Wall], thick = 2 * k < 1.4 ? 1.4 : 2 * k, high = fitHeight(e.text, e.width - 6 * k, e.height - 5 * k);
      const [ox, oy] = onTop(top, e.wall, e.at, 0), zero = rises(...onTop(top, e.wall, e.at, 1)) - d + roof * Math.hypot(1, d);
      /** From the board lying flat, its middle at the eaves, to its place on the slope. */
      const place = (s: Manifold) => own(own(own(s.rotate([angle, 0, 0])).rotate([0, 0, a])).translate([top.ox + ox, top.oy + oy, top.eave + zero]));
      const back = (s: Manifold) => own(own(own(s.translate([-top.ox - ox, -top.oy - oy, -top.eave - zero])).rotate([0, 0, -a])).rotate([-angle, 0, 0]));
      // It lies on the highest of what the slope has on it: tiles, battens.
      const room = place(box(-e.width / 2, e.up, 0.02, e.width / 2, e.up + e.height, 40 * k)), under = others.map((o) => own(o.intersect(room))).filter((o) => !o.isEmpty()).map(back), lift = Math.max(0, ...under.map((o) => o.boundingBox().max[2])) + 0.05;
      if (lift > 4 * k) throw Error(extraName(b.extras, i) + ' runs into something on the roof: move one of them.');
      const m = 1.4 * k, whole = [box(-e.width / 2, e.up, lift, e.width / 2, e.up + e.height, lift + thick), painted(own, minus(box(-e.width / 2, e.up, lift + thick - 0.05, e.width / 2, e.up + e.height, lift + thick + 0.6 * k + 0.2), box(-e.width / 2 + m, e.up + m, 0, e.width / 2 - m, e.up + e.height - m, 99)), 'trim')];
      if (e.text) whole.push(painted(own, sweep(raised(e.text, high, [0, e.up + e.height / 2]), X, Y, O, Z, lift + thick - 0.05, lift + thick + 0.6 * k + 0.2), 'trim'));
      out.push({ ...ids[0], solid: place(union(...whole)), turn: [-a, -angle], apart: [0, 0, 60] });
      return;
    }
    if (e.type === 'balcony' || e.type === 'bay') {
      const s = levels[Number(e.storey) - 1], side = e.wall as Wall, turned = TURN[side], c = Math.round(Math.cos((turned * Math.PI) / 180)), n = Math.round(Math.sin((turned * Math.PI) / 180));
      const [px, py] = placeOn({ ...b, width: s.width, depth: s.depth }, side, 0, 0), about = ([x, y, z]: Vec3): Vec3 => [x * c - y * n, x * n + y * c, z];
      const made = e.type === 'balcony' ? balcony(wasm, own, e as never, s.floor) : bay(wasm, own, e as never, s.floor + e.sill, grounded(e));
      for (const p of made) {
        // Flat at the back, a glue gap off the wall, so that nothing of it follows the joints of the bricks.
        let solid = own(own(own(p.solid.trimByPlane([0, -1, 0], SIZE.gap + 0.005)).rotate([0, 0, turned])).translate([s.ox + px, s.oy + py, 0]));
        // Clear of all that stands out on the wall, by the glue gap.
        const box = solid.boundingBox(), off = about([0, -SIZE.gap, 0]);
        const hit = others.filter((q) => { const o = q.boundingBox(); return [0, 1, 2].every((a) => o.min[a] < box.max[a] + 1 && o.max[a] > box.min[a] - 1); });
        if (hit.length) {
          const cuts = [...hit, ...hit.map((q) => own(q.translate(off)))];
          if (p.key === 'slab') {
            // A band across the back of the slab: cut its whole thickness, or what is left would print over air.
            const low = s.floor - Math.max(2.4, BALCONY.slab * k), zone = own(Manifold.cube([box.max[0] - box.min[0] + 2, box.max[1] - box.min[1] + 2, s.floor - low - 0.02]).translate([box.min[0] - 1, box.min[1] - 1, low + 0.01]));
            const across = own(own(union(...cuts).intersect(zone)).project());
            if (!across.isEmpty()) cuts.push(own(own(across.extrude(s.floor - low + 1)).translate([0, 0, low])));
          }
          solid = own(solid.subtract(union(...cuts)));
          const bodies = solid.decompose(), kept = bodies.reduce((a, q) => (q.volume() > a.volume() ? q : a));
          bodies.forEach((q) => (q === kept ? own(q) : q.delete()));
          solid = kept;
        }
        const id = ids.find((q) => q.id.endsWith('-' + p.key))!;
        out.push({ ...id, solid, apart: about(p.apart), ...(p.pose === 'flat' ? { outward: about(p.outward!) } : { turn: [-turned, p.pose === 'down' ? 180 : 0] as [number, number] }) });
      }
      return;
    }
    // The plinth is made last of all, under the whole building: buildSlope.
    if (e.type === 'slope' || e.type === 'cable' || e.type === 'vents') return;
    if (ofParts(e)) {
      const T = toolsOf(wasm, own), of = e.type === 'cornertower' ? CORNER_WALLS[e.corner as string][0] : e.wall, dress: TowerDress = { walls: e.walls !== 'same' ? e.walls : b.wallTextures?.[of] ?? b.wallTexture, wear: b.wear ?? 0, texture: { textureScale: b.textureScale, textureJoint: b.textureJoint, textureDepth: b.textureDepth } };
      // Only what stands up from the roof itself is cut out of a foot over it.
      const near = others.filter((o) => { const q = o.boundingBox(); return q.max[2] > top.eave + 0.1; }), { items, turn, place } = highItems(e, stairs, dress, near), a = (turn * Math.PI) / 180, about = ([x, y, z]: Vec3): Vec3 => [x * Math.round(Math.cos(a)) - y * Math.round(Math.sin(a)), x * Math.round(Math.sin(a)) + y * Math.round(Math.cos(a)), z];
      items.forEach((p, j) => out.push({ ...ids[j], solid: place(T, p.make(T)), apart: about(p.apart), ...(p.pose === 'up' ? { turn: [-turn, 0] as [number, number] } : p.pose === 'down' ? { turn: [-turn, 180] as [number, number] } : facing(about(p.pose as Vec3))) }));
      return;
    }
    if (e.type === 'factorychimney') {
      const side = e.wall as Wall, turned = TURN[side], a = (turned * Math.PI) / 180, c = Math.round(Math.cos(a)), n = Math.round(Math.sin(a)), [px, py] = placeOn(b, side, 0, 0), T = toolsOf(wasm, own);
      const about = ([x, y, z]: Vec3): Vec3 => [x * c - y * n, x * n + y * c, z];
      stackParts(stackOf(e, b), stackSpot(b, e, stairs)).forEach((p, j) =>
        out.push({ ...ids[j], solid: own(own(p.make(T).rotate([0, 0, turned])).translate([px, py, 0])), apart: about([p.apart[0], p.apart[1] - 30, p.apart[2]]), ...(p.pose === 'up' ? { turn: [-turned, 0] as [number, number] } : facing(about(p.pose as Vec3))) }),
      );
      return;
    }
    if (planned(e)) {
      const side = e.wall as Wall, turned = TURN[side], a = (turned * Math.PI) / 180, c = Math.round(Math.cos(a)), n = Math.round(Math.sin(a)), [px, py] = placeOn(b, side, 0, 0);
      const about = ([x, y, z]: Vec3): Vec3 => [x * c - y * n, x * n + y * c, z];
      const made: StairPart[] = e.type === 'steelstair' ? buildStairs(wasm, own, stairPlan(e as unknown as StairSettings, stairs), e.at) : buildWallPlan(wasm, own, wallPlan(e, stairs));
      made.forEach((p, j) => {
        let solid = p.solid;
        // Cut clear of what stands out on the wall, right through: what is left prints flat.
        if (p.clear) {
          const { min, max } = solid.boundingBox(), zone = box(min[0] - 1, min[1] - 1, Math.max(min[2], p.above ?? 0) + 0.0004, max[0] + 1, max[1] + 1, max[2] - 0.0004), cuts: Manifold[] = [];
          for (const o of others) {
            const near = own(own(own(o.translate([-px, -py, 0])).rotate([0, 0, -turned])).intersect(zone));
            if (near.isEmpty()) continue;
            // Its back made level in front of it: it lies flat on the plate.
            if (p.clear === 'y') { solid = own(solid.trimByPlane([0, -1, 0], SIZE.gap - near.boundingBox().min[1])); if (solid.isEmpty()) throw Error(ids[j].name.split(',')[0] + ' reaches up into the roof: make it a little lower.'); continue; }
            const flat = own(p.clear === 'z' ? near.project() : own(near.transform([0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1])).project());
            const through = p.clear === 'z' ? sweep(flat, X, Y, O, Z, min[2] - 1, max[2] + 1) : sweep(flat, Y, Z, O, X, min[0] - 1, max[0] + 1);
            cuts.push(through, own(through.translate([0, -SIZE.gap, 0])));
          }
          if (cuts.length) {
            const bodies = own(solid.subtract(union(...cuts))).decompose();
            solid = bodies.reduce((m, q) => (q.volume() > m.volume() ? q : m));
            bodies.forEach((q) => (q === solid ? own(q) : q.delete()));
          }
        }
        const [ux, uy, uz] = p.up;
        // A flight lies on the back of its steps, a landing as it stands, the rest on its side.
        const pose = ux && uz ? { turn: [-turned + (ux < 0 ? 90 : -90), -45] as [number, number] } : uz ? { turn: [-turned, (Math.atan2(uy, uz) * 180) / Math.PI] as [number, number] } : { outward: about(p.up) };
        out.push({ ...ids[j], solid: own(own(solid.rotate([0, 0, turned])).translate([px, py, 0])), apart: about(p.apart), ...pose });
      });
      return;
    }
    // Against a wall: made along y = 0, then turned round to it.
    const wall = e.wall as Wall, rot = TURN[wall], [wx, wy] = placeOn(b, wall, 0, 0);
    const put = (id: Id, solid: Manifold, tilt: number, apart: Vec3, cut = false) => {
      let s = own(own(solid.rotate([0, 0, rot])).translate([wx, wy, 0]));
      const a = (rot * Math.PI) / 180, turn = ([x, y, z]: Vec3): Vec3 => [Math.round(x * Math.cos(a) - y * Math.sin(a)), Math.round(x * Math.sin(a) + y * Math.cos(a)), z];
      if (cut && walls[wall]) {
        // Clear of what stands out on the wall, by the glue gap.
        const o = turn([0, -SIZE.gap, 0].map((v) => v * 10) as Vec3).map((v) => v / 10) as Vec3;
        s = own(s.subtract(union(walls[wall]!, own(walls[wall]!.translate(o)))));
        const bodies = s.decompose();
        if (bodies.length > 1) {
          const kept = bodies.reduce((p, q) => (q.volume() > p.volume() ? q : p));
          bodies.forEach((q) => (q === kept ? own(q) : q.delete()));
          s = kept;
        } else bodies.forEach((q) => q.delete());
      }
      out.push({ ...id, solid: s, turn: [-rot, tilt], apart: turn(apart) });
    };
    const FACE = -90, BACK = 90; // the outside face up; the outside face down
    if (e.type === 'blade') {
      const h = (1.4 * k), y1 = -4 * k, y0 = -e.reach, z0 = floor + e.up, z1 = z0 + e.height, w = y1 - y0;
      const ends: Ring = e.shape === 'arrow' ? [[y0, z0 + w / 2], [(y0 + y1) / 2, z0], [y1, z0 + w / 2], [y1, z1], [y0, z1]] : rect(y0, z0, y1, z1);
      let cs = poly(ends);
      if (e.shape === 'round') { const r = Math.min(w, e.height) * 0.42; cs = own(own(cs.offset(-r, 'Round', 2, 48)).offset(r, 'Round', 2, 48)); }
      const arm = (z: number) => poly(rect(y1 - w * 0.3, z - 1.2 * k, 0, z + 1.2 * k));
      const board = sweep(cs, Y, Z, O, X, e.at - h, e.at + h);
      let solid = own(painted(own, board, 'door').add(union(...[0.2, 0.8].map((f) => sweep(arm(z0 + e.height * f), Y, Z, O, X, e.at - h, e.at + h)))));
      // Its letters one under the other, cut into both sides.
      const letters = [...String(e.text)].filter((c) => c !== ' '), low = z0 + (e.shape === 'arrow' ? w / 2 : 2 * k), cell = (z1 - 2 * k - low) / Math.max(1, letters.length);
      const deep = Math.min(0.5, h / 2), cuts: Manifold[] = [];
      letters.forEach((c, j) => {
        const size = fitHeight(c, w - 3 * k, cell * 0.8), z = z1 - 2 * k - (j + 0.5) * cell;
        if (size < 1.5) return;
        const text = raisedText(wasm, own, c, size, [0, 0], -deep, 1), m = (y0 + y1) / 2;
        cuts.push(own(text.transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, e.at + h, m, z, 1])), own(text.transform([0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, e.at - h, m, z, 1])));
      });
      if (cuts.length) solid = own(solid.subtract(painted(own, union(...cuts), 'trim')));
      const placed = own(own(solid.rotate([0, 0, rot])).translate([wx, wy, 0]));
      const side = ({ front: [1, 0, 0], back: [-1, 0, 0], left: [0, -1, 0], right: [0, 1, 0] } as Record<Wall, Vec3>)[wall], off = ({ front: [0, -20, 0], back: [0, 20, 0], left: [-20, 0, 0], right: [20, 0, 0] } as Record<Wall, Vec3>)[wall];
      let s = placed;
      // Clear of every storey it hangs along: corner stones and bands stand out there too.
      const q = placed.boundingBox(), hit = others.filter((o) => { const r = o.boundingBox(); return [0, 1, 2].every((i) => r.min[i] < q.max[i] && r.max[i] > q.min[i]); });
      if (hit.length) {
        const bodies = own(placed.subtract(union(...hit))).decompose();
        s = bodies.reduce((m, o) => (o.volume() > m.volume() ? o : m));
        bodies.forEach((o) => (o === s ? own(o) : o.delete()));
      }
      out.push({ ...ids[0], solid: s, outward: side, apart: off });
      return;
    }
    if (e.type === 'recess') {
      const o = doorway(b, e)!, T = Math.max(1.2, 1.6 * k), g = SIZE.gap, y0 = t + g, y1 = t + g + e.depth;
      const [a, c, zt] = [o.at - o.width / 2, o.at + o.width / 2, floor + o.height], z0 = floor + g;
      // The sides close in towards the door; the ceiling is level.
      const s = Math.min(e.depth * 0.5, o.width * 0.16);
      const shell = sweep([[a - T, y0], [c + T, y0], [c + T - s, y1 + T], [a - T + s, y1 + T]], X, Y, O, Z, z0, zt + T);
      const hollow = sweep([[a, y0 - 1], [c, y0 - 1], [c, y0], [c - s, y1], [a + s, y1], [a, y0]], X, Y, O, Z, z0 - 1, zt);
      // The door in its back, its panes and a fanlight over it.
      const dw = Math.min(26 * k, c - a - 2 * s - 5 * k), dh = Math.min(62 * k, zt - floor - 6 * k), m = o.at, bits: Manifold[] = [];
      const facing = (r: Ring, n0: number, n1: number) => sweep(r, X, Z, [0, y1, 0], [0, -1, 0], n0, n1);
      const edge = 1.8 * k;
      if (dw > 8 * k) {
        bits.push(painted(own, facing(rect(m - dw / 2 - edge, z0, m + dw / 2 + edge, z0 + dh + edge), -0.01, 1.1 * k), 'trim'));
        bits.push(painted(own, minus(facing(rect(m - dw / 2, z0, m + dw / 2, z0 + dh), -0.01, 1.5 * k), facing(rect(m - dw / 2 + 2.5 * k, z0 + dh * 0.42, m + dw / 2 - 2.5 * k, z0 + dh - 3 * k), 0.7 * k, 3 * k), facing(rect(m - dw / 2 + 2.5 * k, z0 + 3 * k, m + dw / 2 - 2.5 * k, z0 + dh * 0.34), 1 * k, 3 * k)), 'door'));
      }
      put(ids[0], union(minus(shell, hollow), ...bits), FACE, [0, 25, 0]);
      return;
    }
    const x0 = e.at - e.width / 2, x1 = e.at + e.width / 2, P = SIZE.plate * k;
    if (e.type === 'porch') {
      const m = SIZE.post * k, zt = floor + e.height, yo = -e.reach;
      put(ids[0], minus(box(x0 - 2 * k, yo - 2 * k, 0, x1 + 2 * k, -LEDGE * k - SIZE.gap, floor), ...Array.from({ length: Math.max(0, Math.floor(e.width / (12 * k))) }, (_, j) => { const x = x0 + ((j + 1) * e.width) / (Math.floor(e.width / (12 * k)) + 1); return box(x - 0.3, yo - 3 * k, floor - 0.4, x + 0.3, 0, floor + 1); })), 0, [0, -30, 0]);
      // Posts with a foot and a head, a beam between them, a curved bracket in each corner.
      const n = Math.max(2, Math.round(e.width / (60 * k)) + 1), at = Array.from({ length: n }, (_, j) => x0 + m / 2 + (j * (e.width - m)) / (n - 1));
      const flat: Manifold[] = [], prism = (r: Ring, a: number, c: number) => sweep(r, X, Z, [0, yo, 0], Y, a, c);
      flat.push(prism(rect(x0, zt - m, x1, zt), 0, m));
      const r = Math.min(10 * k, (at[1] - at[0]) / 3, e.height / 4);
      at.forEach((x, j) => {
        flat.push(prism(rect(x - m / 2, floor, x + m / 2, zt), 0, m));
        // Foot and head stand out in front.
        const lo = Math.max(x0 - 0.8 * k, x - m / 2 - 0.8 * k), hi = Math.min(x1 + 0.8 * k, x + m / 2 + 0.8 * k);
        flat.push(prism(rect(lo, floor, hi, floor + 5 * k), 0, m), prism(rect(lo, zt - m - 2 * k, hi, zt - m), 0, m));
        for (const d of [-1, 1]) {
          if ((j === 0 && d < 0) || (j === n - 1 && d > 0)) continue;
          const cx = x + d * (m / 2 + r), cz = zt - m - r;
          const arc: Vec2[] = Array.from({ length: 13 }, (_, q) => { const a = (q / 12) * (Math.PI / 2); return [cx - d * r * Math.cos(a), cz + r * Math.sin(a)]; });
          flat.push(minus(prism([[x + d * (m / 2 - 0.01), zt - m + 0.01], [x + d * (m / 2 - 0.01), cz], ...arc, [cx, zt - m + 0.01]], m * 0.2, m)));
        }
      });
      put(ids[1], union(...flat), FACE, [0, -20, 0]);
      const o = 2.5 * k, a = x0 - o, c = x1 + o, front = yo - o;
      if (e.roof === 'flat') {
        const drop = 4 * k;
        const slab = box(a, front, zt, c, 0, zt + P);
        const fascia = minus(box(a, front, zt - drop, c, -0.01, zt + 0.01), box(a + 1.6 * k, front + 1.6 * k, zt - drop - 1, c - 1.6 * k, 1, zt));
        put(ids[2], union(slab, fascia), 180, [0, -10, 25], true);
      } else {
        // An arch or a gable, its front closed; it prints on its front.
        const half = (c - a) / 2, mid = (a + c) / 2, rise = half * (e.roof === 'gable' ? Math.tan((28 * Math.PI) / 180) : 0.6);
        const curve = (h: number, hh: number): Vec2[] => (e.roof === 'gable' ? [[mid - h, zt], [mid, zt + hh], [mid + h, zt]] : Array.from({ length: 33 }, (_, j): Vec2 => [mid - h * Math.cos((Math.PI * j) / 32), zt + hh * Math.sin((Math.PI * j) / 32)]));
        const lift = P / Math.cos((28 * Math.PI) / 180);
        const outer = curve(half, rise + lift).map(([x, z]): Vec2 => [x, z + 0.8 * k]), under = curve(half - (e.roof === 'gable' ? 0.8 * k : P), rise - (e.roof === 'gable' ? 0.4 * k : 0));
        const profile = poly([[c, zt], ...outer.reverse(), [a, zt]]);
        const hollow = poly(under);
        const shell = sweep(own(profile.subtract(hollow)), X, Z, O, Y, front, 0);
        const close = sweep(profile, X, Z, O, Y, front, front + P);
        put(ids[2], union(shell, close), BACK, [0, -10, 25], true);
      }
      return;
    }
    // A side building: a floor, a long wall, two ends and its roof.
    const yo = -e.depth, zt = floor + e.height, L = LEDGE * k, g = SIZE.gap, lean = e.roof === 'lean' ? Math.tan((SIZE.slope * Math.PI) / 180) : 0;
    const zAt = (y: number) => zt + lean * (y - yo);
    // A ridge round the inside of the walls holds them in place.
    const rim = 1.5 * k;
    const sill = minus(box(x0 + t + g, yo + t + g, floor - 0.01, x1 - t - g, -L - g, floor + rim), box(x0 + t + g + rim, yo + t + g + rim, floor - 1, x1 - t - g - rim, 1, floor + rim + 1));
    put(ids[0], union(box(x0 - L, yo - L, 0, x1 + L, -L - g, floor), sill), 0, [0, -30, 0]);
    // The long wall, its opening and what stands in it.
    const keep: Ring[] = [], mid = e.at;
    let wallSolid = box(x0, yo, floor, x1, yo + t, zt);
    // Its top slopes with the roof.
    if (lean) wallSolid = own(wallSolid.add(sweep([[yo, zt - 0.01], [yo + t, zt - 0.01], [yo + t, zAt(yo + t)], [yo, zt]], Y, Z, O, X, x0, x1)));
    const trims: Manifold[] = [], leaves: Manifold[] = [];
    if (e.opening !== 'none') {
      const door = e.opening !== 'window';
      const ow = e.opening === 'door' ? Math.min(26 * k, e.width - 12 * k) : Math.min(e.opening === 'shutter' ? 90 * k : 70 * k, e.width - 16 * k), oz = floor + (door ? 0 : Math.max(8 * k, e.height * 0.36)), oh = Math.min(zt - 8 * k, e.opening === 'door' ? floor + 62 * k : zt - 9 * k);
      const hole = rect(mid - ow / 2, oz, mid + ow / 2, oh), f = 2.4 * k, frame = rect(mid - ow / 2 - f, door ? floor : oz - f, mid + ow / 2 + f, oh + f);
      keep.push(frame);
      const facing = (r: Ring, a: number, c: number) => sweep(r, X, Z, [0, yo, 0], [0, -1, 0], a, c);
      // A window is open, its bars through the wall; a door or a shutter is closed.
      wallSolid = minus(wallSolid, door ? sweep(hole, X, Z, O, Y, yo - 1, yo + 0.8 * k) : sweep(hole, X, Z, O, Y, yo - 1, yo + t + 1));
      trims.push(minus(facing(frame, -0.01, 1 * k), facing(hole, -1, 3 * k)));
      if (!door) {
        const n = Math.max(2, Math.round(ow / (16 * k)));
        for (let j = 1; j < n; j++) { const x = mid - ow / 2 + (j * ow) / n; trims.push(sweep(rect(x - 0.7 * k, oz - 0.01, x + 0.7 * k, oh + 0.01), X, Z, O, Y, yo, yo + t)); }
        trims.push(facing(rect(mid - ow / 2 - f - k, oz - f - 0.6 * k, mid + ow / 2 + f + k, oz - f + 1.4 * k), -0.01, 2 * k));
      } else if (e.opening === 'shutter') {
        const n = Math.max(3, Math.round((oh - oz) / (4 * k))), h = (oh - oz) / n;
        for (let j = 0; j < n; j++) leaves.push(facing(rect(mid - ow / 2, oz + j * h + 0.6 * k, mid + ow / 2, oz + (j + 1) * h), -0.8 * k - 0.01, -0.1 * k));
      } else {
        const inset = 3 * k, half = (oz + oh) / 2;
        leaves.push(minus(facing(hole, -0.8 * k - 0.01, 0), facing(rect(mid - ow / 2 + inset, half, mid + ow / 2 - inset, oh - inset), -0.6 * k, 2), facing(rect(mid - ow / 2 + inset, oz + inset, mid + ow / 2 - inset, half - inset), -0.4 * k, 2)));
      }
    }
    const kind = b.wallTexture;
    if (kind !== 'plain' || b.wear) { const cs = texture(kind, [x0, x1], [floor, zt], yo, keep, t); if (cs) wallSolid = own(wallSolid.subtract(cs)); }
    put(ids[1], union(wallSolid, ...trims.map((s) => painted(own, s, 'trim')), ...leaves.map((s) => painted(own, s, 'door'))), FACE, [0, -45, 0]);
    // The ends, between the long wall and the building. Made facing -y, along u = 0 .. depth, then turned.
    for (const side of [0, 1]) {
      const D = e.depth - t - g, pr = (u: number) => (side ? yo + t + g + u : -u); // u from the left as you look at it
      const zu = (u: number) => zAt(pr(u));
      let end = sweep([[0, floor], [D, floor], [D, zu(D)], [0, zu(0)]], X, Z, O, Y, 0, t);
      if (kind !== 'plain' || b.wear) { const cs = texture(kind, [0, D], [floor, Math.min(zu(0), zu(D))], 0, [], t); if (cs) end = own(end.subtract(cs)); }
      // The left end faces -x, the right end +x.
      const placed = side ? own(own(end.rotate([0, 0, 90])).translate([x1, yo + t + g, 0])) : own(own(end.rotate([0, 0, -90])).translate([x0, 0, 0]));
      const before = out.length;
      put(ids[2 + side], placed, 0, [side ? 25 : -25, 0, 0], true);
      // Its outside face up.
      const p = out[before];
      p.turn = [-rot + (side ? -90 : 90), FACE];
    }
    // The roof: a plate with seams on it, past the walls at the front and the sides.
    const o = 3 * k, cosA = 1 / Math.hypot(1, lean), thick = P / cosA;
    const plate = sweep([[yo - o, zAt(yo - o)], [0, zAt(0)], [0, zAt(0) + thick], [yo - o, zAt(yo - o) + thick]], Y, Z, O, X, x0 - o, x1 + o);
    const n = Math.max(2, Math.round((e.width + 2 * o) / (11 * k))), seams = Array.from({ length: n + 1 }, (_, j) => {
      const x = x0 - o + 0.6 * k + (j * (e.width + 2 * o - 1.2 * k)) / n;
      return sweep([[yo - o, zAt(yo - o) + thick - 0.01], [0, zAt(0) + thick - 0.01], [0, zAt(0) + thick + 0.8 * k], [yo - o, zAt(yo - o) + thick + 0.8 * k]], Y, Z, O, X, x - 0.6 * k, x + 0.6 * k);
    });
    put(ids[4], union(plate, ...seams), -(Math.atan(lean) * 180) / Math.PI, [0, -10, 25], true);
  });
  return out;

  // A unit on the roof, standing on z = 0 round the middle of its place.
  function unit(kind: string): Manifold {
    const [w, d, h] = UNITS[kind].map((v) => v * k);
    const drum = (r0: number, r1: number, z0: number, z1: number, x = 0, y = 0) => own(Manifold.cylinder(z1 - z0, r0, r1, 48).translate([x, y, z0]));
    const dark = (s: Manifold) => painted(own, s, 'door');
    if (kind === 'cooler') {
      // A box with louvres down its sides and a fan under a grille on top.
      const slots = Array.from({ length: 5 }, (_, j) => { const z = h * (0.2 + 0.13 * j); return union(box(-w / 2 + 2 * k, -d / 2 - 1, z, w / 2 - 2 * k, -d / 2 + 0.6 * k, z + 0.6 * k), box(-w / 2 + 2 * k, d / 2 - 0.6 * k, z, w / 2 - 2 * k, d / 2 + 1, z + 0.6 * k)); });
      const r = d * 0.38, well = drum(r, r, h - 1 * k, h + 1);
      const grille = [0, 45, 90, 135].map((a) => own(box(-r, -0.45 * k, h - 1.01 * k, r, 0.45 * k, h).rotate([0, 0, a])));
      return union(minus(box(-w / 2, -d / 2, 0, w / 2, d / 2, h), dark(union(...slots)), dark(well)), ...grille, drum(r * 0.3, r * 0.3, h - 1.01 * k, h));
    }
    if (kind === 'fan') return union(box(-w / 2, -d / 2, 0, w / 2, d / 2, 2 * k), drum(w * 0.3, w * 0.3, 1.9 * k, h * 0.45), drum(w * 0.3, w * 0.5, h * 0.4, h * 0.65), drum(w * 0.5, w * 0.5, h * 0.64, h * 0.7), drum(w * 0.5, w * 0.16, h * 0.69, h));
    if (kind === 'pipes')
      return union(box(-w / 2, -d / 2, 0, w / 2, d / 2, 1.6 * k), ...[-1, 0, 1].flatMap((j) => { const x = j * w * 0.32, z = h * (j ? 0.72 : 0.95), r = 1.5 * k; return [drum(r, r, 1.5 * k, z, x), drum(r, 2 * r, z - 0.01, z + r - 0.01, x), drum(2 * r, 0.6 * r, z + r - 0.02, z + 2 * r, x)]; }));
    if (kind === 'hatch') {
      const a = 1.2 * k;
      return union(box(-w / 2 + a, -d / 2 + a, 0, w / 2 - a, d / 2 - a, h * 0.5), sweep([[-w / 2 + a, h * 0.35], [w / 2 - a, h * 0.35], [w / 2, h * 0.35 + a], [w / 2, h * 0.8], [-w / 2, h * 0.8], [-w / 2, h * 0.35 + a]], X, Z, O, Y, -d / 2 + a, d / 2 - a), box(-2.5 * k, d * 0.18, h * 0.79, 2.5 * k, d * 0.18 + 1.2 * k, h));
    }
    if (kind === 'tank') {
      // Staves held by hoops, under a cone, on a stand of crossed beams.
      const r = w * 0.44, z0 = 4 * k, z1 = h * 0.78;
      const beams = [-0.6, 0, 0.6].map((q) => box(-Math.sqrt(1 - q * q) * r, q * r - 1.2 * k, 0, Math.sqrt(1 - q * q) * r, q * r + 1.2 * k, z0));
      const staves = Array.from({ length: 20 }, (_, j) => own(box(r - 0.4 * k, -0.25 * k, z0 + 1 * k, r + 1, 0.25 * k, z1).rotate([0, 0, j * 18])));
      const hoops = [0.2, 0.5, 0.8].map((q) => { const z = z0 + (z1 - z0) * q; return union(drum(r - 0.4 * k, r + 0.35 * k, z - 0.75 * k, z), drum(r + 0.35 * k, r + 0.35 * k, z - 0.01, z + 0.7 * k)); });
      return union(...beams, minus(drum(r, r, z0 - 0.01, z1), dark(union(...staves))), ...hoops, drum(r, r + 0.9 * k, z1 - 0.9 * k, z1), drum(r + 0.9 * k, 0.8 * k, z1 - 0.01, h));
    }
    // A duct along the roof with its flanges, its far end sloped down into it.
    const y = d / 2, low = 0;
    const tube = sweep([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2 + 3 * k, h], [-w / 2, h - 3 * k]], X, Z, O, Y, -y + 0.8 * k, y - 0.8 * k);
    const rings = [0.02, 0.35, 0.68, 0.96].map((q) => { const x = -w / 2 + d + low + q * (w - d - low - 2 * k); return box(x, -y, 0, x + 1.4 * k, y, h + 0.6 * k); });
    return union(tube, ...rings);
  }
}
