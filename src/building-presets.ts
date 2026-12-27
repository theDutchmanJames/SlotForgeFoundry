// Standard buildings: good starting settings for what slot-racing layouts
// most often have beside the track. Each is an ordinary building, so every
// setting can be changed afterwards. Toy proportions for 1:32.
import { KERB } from './geometry/trim-flat.ts';
import { setColours } from './building-colours.ts';
import { RALLY_COLOURS, RALLY_GROUP, RALLY_PRESETS, WALL_GROUP, WALL_PRESETS } from './building-presets-rally.ts';
import { PADDOCK_PRESETS } from './building-presets-paddock.ts';
import { DERELICT_COLOURS, DERELICT_IDS, DERELICT_PRESETS } from './building-presets-derelict.ts';
import { BEHIND_COLOURS, BEHIND_IDS, BEHIND_PRESETS } from './building-presets-behind.ts';
import { ENDURANCE_COLOURS, ENDURANCE_IDS, ENDURANCE_PRESETS } from './building-presets-endurance.ts';
import { CITY_COLOURS, CITY_IDS, CITY_PRESETS } from './building-presets-city.ts';
import { DESERT_COLOURS, DESERT_GROUP, DESERT_PRESETS } from './building-presets-desert.ts';
import { NIGHTCITY_COLOURS, NIGHTCITY_GROUP, NIGHTCITY_PRESETS } from './building-presets-nightcity.ts';
import { MOUNTAIN_COLOURS, MOUNTAIN_IDS, MOUNTAIN_PRESETS } from './mountain-presets.ts';
import { SIGNS_COLOURS, SIGNS_IDS, SIGNS_PRESETS } from './signs-presets.ts';
import { SEASIDE_COLOURS, SEASIDE_IDS, SEASIDE_PRESETS } from './seaside-presets.ts';
import { TRIM_COLOURS, TRIM_IDS, TRIM_PRESETS } from './trim-presets.ts';
import { RACING_LIFE_COLOURS, RACING_LIFE_IDS, RACING_LIFE_PRESETS } from './building-presets-racing-life.ts';
import { ROOM_COLOURS, ROOM_IDS, ROOM_PRESETS } from './building-presets-rooms.ts';
import { SITE_COLOURS, SITE_IDS, SITE_PRESETS } from './building-presets-site.ts';
import { INDUSTRY_COLOURS, INDUSTRY_IDS, INDUSTRY_PRESETS } from './building-presets-industry.ts';
import { PASSAGE_COLOURS, PASSAGE_IDS, PASSAGE_PRESETS } from './building-presets-passages.ts';
import { TOWER_COLOURS, TOWER_IDS, TOWER_PRESETS } from './building-presets-towers.ts';
import { TERRACE_IDS, TERRACE_PRESETS } from './building-presets-terrace.ts';
import { STEEL_COLOURS, STEEL_GROUP, STEEL_PRESETS } from './building-presets-steel.ts';
import { WORKS_COLOURS, WORKS_IDS, WORKS_PRESETS } from './building-presets-works.ts';
import { DOCK_COLOURS, DOCK_IDS, DOCK_PRESETS } from './building-presets-docks.ts';
import { FANZONE_COLOURS, FANZONE_GROUP, FANZONE_PRESETS, FARM_GROUP, FARM_PRESETS, FENCE_GROUP, FENCE_PRESETS } from './building-presets-fanzone.ts';
import { AIRFIELD_COLOURS, AIRFIELD_GROUP, AIRFIELD_PRESETS } from './building-presets-airfield.ts';
import { CLASSIC_PRESETS } from './building-presets-classic.ts';
import { VILLAGE_GROUP, VILLAGE_PRESETS } from './building-presets-village.ts';
import { DRESSED_COLOURS, DRESSED_PRESETS } from './building-presets-dressed.ts';

/** A door or window in a wall, as the presets write them. */
export interface PresetOpening {
  wall: string;
  type: string;
  at: number;
  width: number;
  height: number;
  sill?: number;
  frame: boolean;
  across?: number;
  up?: number;
  ledge?: boolean;
  lintel?: boolean;
  counter?: boolean;
  flap?: boolean;
  leaf?: string;
  step?: boolean;
  sash?: string;
  head?: string;
  jambs?: boolean;
  awning?: number;
  shape?: string;
}
/** A building's settings in a preset: whatever its kind takes, checked when it is built. */
export interface PresetBuilding {
  [setting: string]: unknown;
  upper?: { [setting: string]: unknown }[];
}
/** A standard building: its id, name, a note on what it is, and its settings. */
export interface BuildingPreset {
  id: string;
  name: string;
  note: string;
  building: PresetBuilding;
}
/** Lettering on a wall, by storey, or the words of a sign. */
interface PresetWords {
  storey?: number;
  lettering?: { wall: string; text: string; at: number; up: number; height: number }[];
  signText?: string;
  set?: { text: string };
}

const window = (wall: string, at: number, width: number, height: number, sill: number, frame = true): PresetOpening => ({ wall, type: 'window', at, width, height, sill, frame });
const door = (wall: string, at: number, frame = true): PresetOpening => ({ wall, type: 'door', at, width: 28, height: 48, frame });
// A serving hatch: a window with a counter under it and a flap propped open over it.
// A window of panes: its frame split across and up.
const panes = (wall: string, at: number, width: number, height: number, sill: number, across: number, up: number): PresetOpening => ({ ...window(wall, at, width, height, sill), across, up });
// An opening of a connected section or a shaped building: framed, a window with its panes.
const shell = (wall: string, type: string, at: number, width: number, height: number, sill: number, across = 1, up = 1): PresetOpening => ({ wall, type, at, width, height, sill, frame: true, ...(type === 'window' && { across, up }) });
// A window with a sill ledge under it and a lintel over it.
const trims = (o: PresetOpening): PresetOpening => ({ ...o, ledge: true, lintel: true });
// A sash window set back in its wall, with a stone sill and something over it.
const sashed = (wall: string, at: number, width: number, height: number, sill: number, more: Partial<PresetOpening> = {}): PresetOpening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 2, sash: 'sash', ledge: true, lintel: true, ...more });
// A panelled door in its opening, something over it.
const way = (wall: string, at: number, more: Partial<PresetOpening> = {}): PresetOpening => ({ ...door(wall, at, false), leaf: 'six', lintel: true, ...more });
// A steel window of small panes, set back in its wall.
const steel = (wall: string, at: number, width: number, height: number, sill: number, across: number, up: number): PresetOpening => ({ ...window(wall, at, width, height, sill, false), across, up, sash: 'industrial', ledge: true });
const hatch = (wall: string, at: number, width: number, height: number, sill: number, frame = false): PresetOpening => ({ ...window(wall, at, width, height, sill, frame), counter: true, flap: true });

/** A row of pit garages side by side, one bay each, as many as wanted. */
export function pitRow(bays = 4) {
  return {
    rooms: { along: 'width', sizes: Array.from({ length: bays }, () => 110) },
    depth: 180,
    height: 75,
    doorWidth: 80,
    doorHeight: 55,
    overhangFront: 12,
  };
}

/** A modern pit building: garages below, a glazed lounge above them on a balcony over the pit lane, a roof terrace. */
export function modernPits(bays = 3, depth = 160) {
  const width = bays * 110;
  return {
    ...pitRow(bays),
    depth,
    door: 'panel',
    doorHeight: 52,
    numbers: true,
    wallTexture: 'plain',
    roofRailing: true,
    overhangFront: 2,
    overhangBack: 2,
    overhangLeft: 2,
    overhangRight: 2,
    upper: [
      {
        width,
        depth: depth - 20,
        x: 0,
        y: 0,
        height: 55,
        balcony: 25,
        railing: true,
        openings: Array.from({ length: bays }, (_, i) => window('front', 55 + i * 110, 86, 32, 12)),
      },
    ],
  };
}

/** An opening of a shaped or connected wall with more set on it: a set-back window, what stands over it, a door's leaf. */
const fine = (o: ReturnType<typeof shell>, more: Record<string, unknown>) => ({ ...o, frame: false, ...more });
const SASHED = { sash: 'sash', ledge: true, lintel: true, head: 'bricks' }, KEYED = { sash: 'sash', ledge: true, lintel: true, head: 'keystone' };
const WAY_IN = { leaf: 'six', lintel: true, head: 'pediment', jambs: true };

const PRESETS: BuildingPreset[] = [
  {
    id: 'connected', name: 'Connected halls and wings', note: 'A brick hall with corner stones, sash windows and a tiled gable roof, and a planked lean-to wing: attach more sections, each with its own height and roof',
    building: { kind: 'sections', quoins: true, ridgeTiles: true, roofTexture: 'tile', sections: [
      { id: 's1', name: 'Main hall', parent: null, side: 'back', offset: 0, width: 220, depth: 120, height: 80, roofType: 'gable', pitch: 32, ridge: 'width', rises: 'back', overhang: 4,
        wallTexture: 'brick', lowerTexture: 'ashlar', lowerHeight: 14,
        openings: [fine(shell('front', 'window', 34, 20, 34, 24, 2, 2), SASHED), fine(shell('front', 'window', 70, 20, 34, 24, 2, 2), SASHED), fine(shell('front', 'door', 110, 26, 48, 0), WAY_IN), fine(shell('front', 'window', 150, 20, 34, 24, 2, 2), SASHED), fine(shell('front', 'window', 186, 20, 34, 24, 2, 2), SASHED), fine(shell('left', 'window', 40, 22, 34, 24, 2, 2), SASHED), fine(shell('left', 'window', 80, 22, 34, 24, 2, 2), SASHED)] },
      { id: 's2', name: 'Wing', parent: 's1', side: 'back', offset: 0, width: 110, depth: 70, height: 56, roofType: 'slope', pitch: 14, ridge: 'width', rises: 'front', overhang: 4,
        wallTexture: 'planks', openings: [fine(shell('back', 'window', 31, 32, 22, 20, 3, 1), { sash: 'casement', ledge: true, lintel: true }), fine(shell('back', 'window', 79, 32, 22, 20, 3, 1), { sash: 'casement', ledge: true, lintel: true }), fine(shell('left', 'door', 38, 26, 42, 0), { leaf: 'planks', lintel: true })] },
    ] },
  },
  {
    id: 'footprint-court', name: 'Building round a courtyard', note: 'Brick on a base of dressed stone round an open courtyard, sash windows looking out and into it, a tiled hip roof all the way round over a cornice with blocks',
    building: { kind: 'footprint', shape: 'rectangle', width: 230, depth: 190, height: 78, wallTexture: 'brick', lowerTexture: 'ashlar', lowerHeight: 14, quoins: true, cornice: 'dentils', roofShape: 'hip', pitch: 32, roofTexture: 'tile', ridgeTiles: true,
      courtyards: [{ x: 70, y: 60, width: 90, depth: 70 }],
      openings: [fine(shell('edge-1', 'door', 115, 28, 48, 0), WAY_IN), ...[32, 70, 160, 198].map((at) => fine(shell('edge-1', 'window', at, 22, 34, 24, 2, 2), SASHED)), ...['edge-2', 'edge-4'].flatMap((w) => [35, 75, 115, 155].map((at) => fine(shell(w, 'window', at, 22, 34, 24, 2, 2), SASHED))), ...[35, 75, 115, 155, 195].map((at) => fine(shell('edge-3', 'window', at, 22, 34, 24, 2, 2), SASHED)),
        fine(shell('court-1-4', 'door', 45, 24, 48, 0), { leaf: 'glazed', lintel: true, head: 'bricks' }), fine(shell('court-1-2', 'window', 45, 30, 34, 24, 2, 2), SASHED), fine(shell('court-1-1', 'window', 35, 22, 34, 24, 2, 2), SASHED), fine(shell('court-1-3', 'window', 35, 22, 34, 24, 2, 2), SASHED)] },
  },
  {
    id: 'footprint-l', name: 'L-shaped building', note: 'A brick house with corner stones and sash windows under a tiled hip roof, its valley over the inside corner: drag its walls, add a bay or cut a corner in Draw',
    building: { kind: 'footprint', shape: 'L', width: 168, depth: 160, wing: 68, height: 76, wallTexture: 'brick', lowerTexture: 'ashlar', lowerHeight: 12, roofShape: 'hip', pitch: 35, overhang: 5, roofTexture: 'tile', quoins: true, ridgeTiles: true,
      openings: [fine(shell('edge-1', 'door', 38, 26, 48, 0), WAY_IN), ...[88, 132].map((at) => fine(shell('edge-1', 'window', at, 22, 34, 22, 2, 2), SASHED)), fine(shell('edge-2', 'window', 35, 26, 34, 22, 2, 2), SASHED), fine(shell('edge-3', 'window', 30, 22, 34, 22, 2, 2), SASHED), fine(shell('edge-3', 'window', 70, 22, 34, 22, 2, 2), SASHED), fine(shell('edge-5', 'window', 35, 26, 34, 22, 2, 2), SASHED), ...[32, 80, 128].map((at) => fine(shell('edge-6', 'window', at, 22, 34, 22, 2, 2), SASHED))] },
  },
  {
    id: 'footprint-u', name: 'U-shaped building', note: 'Two planked wings round a yard on a brick base: wide casement windows, plank doors and a shingled hip roof',
    building: { kind: 'footprint', shape: 'U', width: 166, depth: 140, wing: 55, height: 70, wallTexture: 'planks', lowerTexture: 'brick', lowerHeight: 16, roofShape: 'hip', pitch: 30, overhang: 6, roofTexture: 'shingle', ridgeTiles: true,
      openings: [...[36, 130].map((at) => fine(shell('edge-1', 'window', at, 32, 26, 26, 3, 1), { sash: 'casement', ledge: true, lintel: true })), fine(shell('edge-1', 'door', 83, 26, 48, 0), { leaf: 'planks', lintel: true, jambs: true, head: 'hood' }), ...['edge-2', 'edge-8'].flatMap((w) => [40, 100].map((at) => fine(shell(w, 'window', at, 34, 26, 26, 2, 1), { sash: 'casement', ledge: true, lintel: true }))), ...['edge-4', 'edge-6'].map((w) => fine(shell(w, 'window', 42, 32, 26, 26, 2, 1), { sash: 'casement', ledge: true, lintel: true })), fine(shell('edge-5', 'door', 28, 24, 48, 0), { leaf: 'planks', lintel: true })] },
  },
  {
    id: 'footprint-t', name: 'T-shaped building', note: 'A school of dressed stone with a rendered hall behind: tall windows under keystones, a pediment over its door and a slated hip roof',
    building: { kind: 'footprint', shape: 'T', width: 168, depth: 150, wing: 66, height: 82, wallTexture: 'plain', wallTextures: { 'edge-1': 'ashlar' }, lowerTexture: 'ashlar', lowerHeight: 12, roofShape: 'hip', pitch: 32, overhang: 5, roofTexture: 'shingle', quoins: true, ridgeTiles: true,
      openings: [fine(shell('edge-1', 'door', 84, 28, 50, 0), WAY_IN), ...[36, 132].map((at) => fine(shell('edge-1', 'window', at, 28, 40, 20, 3, 3), KEYED)), ...['edge-2', 'edge-8'].map((w) => fine(shell(w, 'window', 33, 24, 40, 20, 2, 3), KEYED)), ...['edge-4', 'edge-6'].map((w) => fine(shell(w, 'window', 45, 30, 40, 20, 3, 3), KEYED)), fine(shell('edge-5', 'window', 33, 30, 40, 20, 3, 3), KEYED)] },
  },
  {
    id: 'garage',
    name: 'Pit garage',
    note: 'One bay of brick on a foot of dressed stone, a roller door with a row of windows, a lettered board over it, windows down the sides, a door at the back, rooflights in a felt roof',
    building: {
      wallTexture: 'brick', lowerTexture: 'ashlar', lowerHeight: 14, quoins: true, cornice: 5, corniceStyle: 'dentils', felt: true, floorTexture: 'slabs', overhangFront: 10, overhangBack: 5, overhangLeft: 5, overhangRight: 5,
      openings: [
        ...['left', 'right'].flatMap((w) => [45, 90, 135].map((at) => sashed(w, at, 26, 24, 30, { sash: 'casement', across: 2, up: 2, head: 'bricks' }))),
        { ...door('back', 34, false), leaf: 'six', lintel: true, head: 'bricks' }, sashed('back', 82, 34, 24, 30, { sash: 'casement', across: 3, up: 2, head: 'bricks' }),
      ],
      lettering: [{ wall: 'front', text: 'PIT 1', at: 60, up: 60, height: 7 }],
      rooflights: [60, 120].map((y) => ({ x: 60, y, width: 34, bars: 3, depth: 24 })),
    },
  },
  {
    id: 'pitrow',
    name: 'Pit row',
    note: 'Four numbered brick bays under one felt roof, a door and a steel window on the back of each; add as many as you like under Rooms',
    building: {
      ...pitRow(4), wallTexture: 'brick', quoins: true, felt: true, plinth: 5, numbers: true,
      openings: [...['left', 'right'].flatMap((w) => [55, 125].map((at) => ({ ...steel(w, at, 40, 26, 26, 4, 2), lintel: true, head: 'bricks' }))), ...[0, 1, 2, 3].flatMap((i) => [
        { ...door('back', 32 + i * 110, false), height: 50, leaf: 'six', lintel: true, head: 'bricks' },
        { ...steel('back', 76 + i * 110, 34, 24, 26, 3, 2), lintel: true, head: 'bricks' },
      ])],
    },
  },
  {
    id: 'pit-modern',
    name: 'Modern pit building',
    note: 'Up-and-over doors with bay numbers, brick on a foot of dressed stone, a lounge of shop glazing over a balcony behind glass, a moulded cornice round a felt roof terrace, doors and windows on the back',
    building: (() => {
      const b = modernPits(3, 160), [lounge] = b.upper;
      return {
        ...b, bands: true, corniceStyle: 'moulded', felt: true, wallTexture: 'brick', lowerTexture: 'ashlar', lowerHeight: 14, quoins: true, floorTexture: 'slabs', railingStyle: 'glass',
        openings: [0, 1, 2].flatMap((i) => [{ ...door('back', 32 + i * 110, false), leaf: 'six', lintel: true, head: 'keystone' }, sashed('back', 76 + i * 110, 34, 24, 26, { sash: 'casement', across: 3, up: 1, head: 'keystone' })]).concat(['left', 'right'].map((w) => sashed(w, 80, 60, 26, 24, { sash: 'casement', across: 4, up: 1, head: 'keystone' }))),
        upper: [{
          ...lounge, cornice: 6, wallTexture: 'brick',
          openings: [
            ...[0, 1, 2].map((i) => ({ ...window('front', 55 + i * 110, 88, 36, 9, false), sash: 'shop', across: 4, up: 2 })),
            ...[0, 1, 2].map((i) => sashed('back', 55 + i * 110, 60, 26, 16, { sash: 'casement', across: 4, up: 1 })),
            ...['left', 'right'].map((w) => sashed(w, 70, 70, 26, 16, { sash: 'casement', across: 4, up: 1 })),
          ],
        }],
      };
    })(),
  },
  {
    id: 'pit-building',
    name: 'Pit building',
    note: 'Doors with a row of windows between columns with a foot and a cap, a deep fascia, a balcony, a glazed lounge that leans out under a visor; doors and windows on the back, cooling units on the roof',
    building: { kind: 'pitmodule', bays: 3, door: 'windows', panes: 4, transom: true, lines: true, felt: true, ends: true, rear: true, units: true, wallTexture: 'ashlar', columns: true, deepen: 6 },
  },
  {
    id: 'pit-row-modern',
    name: 'Modern pit lane',
    note: 'Bays of three kinds: single storey, corporate boxes, a podium',
    building: { kind: 'pitbays', types: ['single', 'box', 'box', 'podium', 'box', 'single'], door: 'windows', panes: 4, transom: true, lines: true, felt: true, ends: true, rear: true, units: true, wallTexture: 'block' },
  },
  {
    id: 'pit-boxes',
    name: 'Pit garages with corporate boxes',
    note: 'Glazing set deep in a frame, a balcony over the lane',
    building: { kind: 'pitbays', types: ['box', 'box', 'box'], door: 'panel', panes: 6, transom: false, lines: true, felt: true, ends: true, rear: true, units: true, wallTexture: 'brick' },
  },
  {
    id: 'tower',
    name: 'Control tower',
    note: 'Three storeys: a block base with corner stones, steel windows of small panes, a glazed cab on top leaning out under a felt roof with a rooflight',
    building: {
      width: 120, depth: 120, height: 70, door: 'none', wallTexture: 'block', plinth: 5, quoins: true, bands: true, felt: true,
      openings: [way('front', 60, { head: 'keystone', jambs: true, step: true }), ...['left', 'right', 'back'].map((w) => ({ ...steel(w, 60, 46, 28, 26, 4, 2), lintel: true, head: 'keystone' }))],
      upper: [
        { width: 110, depth: 110, x: 5, y: 5, height: 55, cornice: 4, pilasters: 110, openings: ['front', 'back', 'left', 'right'].map((w) => steel(w, 55, 72, 28, 14, 6, 2)) },
        { width: 100, depth: 100, x: 5, y: 5, height: 50, open: true, waist: 14, panes: 4, lean: 15 },
      ],
      rooflights: [{ x: 30, y: 62, width: 26, bars: 2, depth: 26 }],
      overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
    },
  },
  {
    id: 'pit-tower',
    name: 'Pit tower',
    note: 'An open brick pit box below, a brick storey with corner stones and set-back windows, a glazed cab leaning out on top under a felt roof, a staircase up the side',
    building: {
      width: 80,
      depth: 80,
      height: 46,
      baseHeight: 6,
      door: 'none',
      open: true,
      waist: 10,
      panes: 1,
      wallTexture: 'brick',
      quoins: true,
      bands: true,
      felt: true,
      upper: [
        { width: 80, depth: 80, x: 0, y: 0, height: 40, wallTexture: 'brick', cornice: 4, openings: [sashed('front', 40, 40, 20, 10, { sash: 'casement', across: 4, up: 1, head: 'bricks' }), ...['back', 'right'].map((w) => sashed(w, 40, 26, 20, 10, { sash: 'casement', across: 2, up: 1, head: 'bricks' }))] },
        { width: 80, depth: 80, x: 0, y: 0, height: 40, wallTexture: 'planks', open: true, waist: 14, panes: 3, lean: 15 },
      ],
      access: 'stairs', openStairs: true,
      accessWall: 'left',
      accessAt: -70,
      accessTo: '3',
      overhangFront: 4,
      overhangBack: 4,
      overhangLeft: 4,
      overhangRight: 4,
    },
  },
  {
    id: 'race-control',
    name: 'Race control tower',
    note: 'Four tiers on a small square: brick below with corner stones, planks above, a balcony all round with lattice railings, a cab leaning out on top',
    building: {
      width: 130, depth: 140, height: 62, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 5, quoins: true, bands: true, felt: true,
      openings: [
        way('front', 38, { head: 'pediment', jambs: true, step: true }), sashed('front', 92, 40, 30, 18, { across: 3, head: 'bricks' }),
        ...['left', 'right'].flatMap((w) => [40, 100].map((at) => sashed(w, at, 30, 32, 16, { head: 'bricks' }))), sashed('back', 65, 50, 30, 18, { sash: 'casement', across: 4, up: 1, head: 'bricks' }),
      ],
      upper: [
        { width: 130, depth: 140, x: 0, y: 0, height: 62, wallTexture: 'planks', openings: [...['front', 'back'].map((w) => sashed(w, 65, 86, 30, 16, { sash: 'casement', across: 6, up: 1, frame: true, lintel: false })), ...['left', 'right'].map((w) => sashed(w, 70, 86, 30, 16, { sash: 'casement', across: 6, up: 1, frame: true, lintel: false }))] },
        { width: 130, depth: 140, x: 0, y: 0, height: 62, wallTexture: 'planks', balcony: 30, balconyAll: true, railing: true, open: true, waist: 18, panes: 3 },
        { width: 130, depth: 140, x: 0, y: 0, height: 48, wallTexture: 'planks', open: true, waist: 14, panes: 4, lean: 15, lettering: [{ wall: 'front', text: 'RACE CONTROL', at: 65, up: 8, height: 10 }] },
      ],
      rooflights: [{ x: 65, y: 78, width: 34, bars: 3, depth: 26 }],
      railingStyle: 'lattice', overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5,
    },
  },
  {
    id: 'race-hq', name: 'Race headquarters',
    note: 'A brick operations hall with corner stones and a pedimented door, a terrace with lattice railings, a panoramic middle storey and a viewing cab, a staircase up the side',
    building: {
      width: 220, depth: 160, height: 65, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 5, cornice: 4, corniceStyle: 'moulded', quoins: true, bands: true, felt: true,
      openings: [
        way('front', 110, { head: 'pediment', jambs: true, step: true }), sashed('front', 48, 46, 30, 26, { sash: 'casement', across: 4, up: 1, head: 'bricks' }), sashed('front', 172, 46, 30, 26, { sash: 'casement', across: 4, up: 1, head: 'bricks' }),
        ...[45, 115].map((at) => sashed('left', at, 46, 30, 20, { sash: 'casement', across: 4, up: 1, head: 'bricks' })), ...[45, 110, 175].map((at) => sashed('back', at, 46, 30, 20, { sash: 'casement', across: 4, up: 1, head: 'bricks' })),
      ],
      upper: [
        {
          width: 184, depth: 140, x: 18, y: 10, height: 55, balcony: 22, railing: true, plinth: 4, cornice: 4,
          openings: [...[49, 135].map((at) => ({ ...window('front', at, 78, 34, 8, false), sash: 'shop', across: 4, up: 2 })), sashed('left', 70, 96, 30, 12, { sash: 'casement', across: 6, up: 1 }), { ...door('right', 110, false), leaf: 'six' }, ...[49, 135].map((at) => sashed('back', at, 70, 30, 12, { sash: 'casement', across: 5, up: 1 }))],
        },
        { width: 140, depth: 110, x: 30, y: 20, height: 45, open: true, waist: 14, panes: 5, lean: 10, lettering: [{ wall: 'front', text: 'RACE HQ', at: 70, up: 8, height: 9 }] },
      ],
      rooflights: [40, 100].map((x) => ({ x, y: 60, width: 28, bars: 2, depth: 28 })),
      railingStyle: 'lattice', access: 'stairs', openStairs: true, accessWall: 'right', accessAt: 20, accessTo: '2',
      overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
    },
  },
  {
    id: 'vip', name: 'VIP and hospitality',
    note: 'Three numbered pits, a panoramic lounge of shop glazing behind a boarded terrace with a glass railing, rooflights in a felt roof, a side stair, doors and windows on the back',
    building: {
      ...pitRow(3), depth: 160, height: 72, baseHeight: 6, door: 'panel', numbers: true, wallTexture: 'ashlar', quoins: true, bands: true, corniceStyle: 'moulded', felt: true, floorTexture: 'boards',
      openings: [...[0, 1, 2].flatMap((i) => [way('back', 32 + i * 110, { head: 'keystone' }), sashed('back', 76 + i * 110, 34, 24, 26, { sash: 'casement', across: 3, up: 1, head: 'keystone' })])],
      upper: [{
        width: 330, depth: 130, x: 0, y: 30, height: 58, balcony: 25, railing: true, cornice: 5, wallTexture: 'ashlar',
        openings: [
          ...[55, 165, 275].map((at) => ({ ...window('front', at, 86, 38, 8, false), sash: 'shop', across: 4, up: 2 })),
          sashed('left', 65, 70, 28, 14, { sash: 'casement', across: 5, up: 1 }), ...[55, 165, 275].map((at) => sashed('back', at, 60, 28, 14, { sash: 'casement', across: 4, up: 1 })), { ...door('right', 100, false), leaf: 'six' },
        ],
      }],
      rooflights: [55, 165, 275].map((x) => ({ x, y: 75, width: 34, bars: 3, depth: 26 })),
      railingStyle: 'glass', access: 'stairs', openStairs: true, accessWall: 'right', accessAt: 20, accessTo: '2',
      overhangFront: 16, overhangBack: 6, overhangLeft: 8, overhangRight: 8,
      lettering: [{ wall: 'left', text: 'VIP', at: 80, up: 38, height: 24 }],
    },
  },
  {
    id: 'marshal', name: 'Marshal hut',
    note: 'Upright boards with corner posts, casement windows on three sides, a panelled door with a step, a seamed roof with a gutter',
    building: {
      width: 120, depth: 100, height: 70, baseHeight: 6, door: 'none', wallTexture: 'boards', plinth: 4, pilasters: 120,
      roof: 'slope', rises: 'back', pitch: 12, roofTexture: 'seam', gutters: true, downpipes: 'right', overhangFront: 16, overhangBack: 5, overhangLeft: 8, overhangRight: 8,
      openings: [
        { ...door('front', 30), leaf: 'six', step: true }, sashed('front', 82, 42, 30, 26, { sash: 'casement', across: 3, up: 1, frame: true, lintel: false }),
        ...['left', 'right'].map((w) => sashed(w, 50, 64, 30, 24, { sash: 'casement', across: 5, up: 1, frame: true, lintel: false })), sashed('back', 60, 36, 28, 26, { sash: 'casement', across: 3, up: 1, frame: true, lintel: false }),
      ],
      lettering: [{ wall: 'front', text: 'POST 1', at: 82, up: 13, height: 10 }],
    },
  },
  {
    id: 'marshal-low',
    name: 'Low marshal post',
    note: 'A slatted cabin on legs, a ladder at the back, a slatted pergola roof on posts',
    building: { kind: 'marshalpost', roof: 'pergola', braces: true, handrail: true, planks: true },
  },
  {
    id: 'marshal-shelter',
    name: 'Marshal shelter',
    note: 'A boarded waist wall on the ground, a tin roof on posts',
    building: { kind: 'marshalpost', width: 75, depth: 72, deckHeight: 0, wallHeight: 24, roomHeight: 55, walls: 'boards', ladder: false, numbers: false, handrail: true, planks: true },
  },
  {
    id: 'marshal-tall',
    name: 'Tall marshal post',
    note: 'A cabin high on legs, a board all round for a sign, a ladder',
    building: { kind: 'marshalpost', width: 72, depth: 65, deckHeight: 120, wallHeight: 26, roomHeight: 48, fall: 6, walls: 'plain', roof: 'flat', number: 5, braces: true, handrail: true, planks: true },
  },
  {
    id: 'hut-brick',
    name: 'Brick hut',
    note: 'Bricks with corner stones, sash windows under brick arches, a panelled door with a step, a shingle roof with ridge tiles, a brick chimney, gutters and a downpipe',
    building: {
      width: 110, depth: 80, height: 58, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 4, quoins: true,
      roof: 'gable', ridge: 'depth', pitch: 30, roofTexture: 'shingle', ridgeTiles: true, overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4,
      openings: [way('front', 28, { head: 'bricks', step: true }), sashed('front', 74, 38, 27, 13, { across: 4, head: 'bricks' }), ...['left', 'right'].map((w) => sashed(w, 40, 40, 30, 13, { across: 4, head: 'bricks' })), sashed('back', 55, 40, 30, 13, { across: 4, head: 'bricks' })],
      chimney: { x: 55, y: 60, width: 14, depth: 11, height: 14, brick: true, pots: 1 }, gutters: true, downpipes: 'left',
      lettering: [{ wall: 'front', text: 'POST 2', at: 81, up: 53, height: 5 }],
    },
  },
  {
    id: 'hut-first-aid',
    name: 'First aid hut',
    note: 'A small brick hut with corner stones, sash windows, a cross on the wall, a standing-seam roof and a step at the door',
    building: {
      width: 85, depth: 70, height: 56, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 4, quoins: true,
      roof: 'gable', ridge: 'width', pitch: 30, roofTexture: 'seam', ridgeTiles: true, gutters: true, downpipes: 'right', overhangFront: 4, overhangBack: 4, overhangLeft: 5, overhangRight: 5,
      openings: [way('front', 26, { height: 45, lintel: false, step: true }), sashed('front', 62, 20, 26, 15, { head: 'bricks' }), sashed('right', 35, 26, 28, 15, { head: 'bricks' }), sashed('back', 42, 26, 28, 15, { head: 'bricks' })],
      lettering: [{ wall: 'left', text: '+', at: 35, up: 40, height: 18 }, { wall: 'left', text: 'FIRST AID', at: 35, up: 19, height: 6 }],
    },
  },
  {
    id: 'hut-large',
    name: 'Large marshal hut',
    note: 'Wooden planks with corner posts, a band of casement windows onto the track, a panelled door, a seamed roof with a rooflight falling to the front',
    building: {
      width: 130, depth: 95, height: 55, baseHeight: 6, door: 'none', wallTexture: 'planks', plinth: 4, pilasters: 130,
      roof: 'slope', rises: 'back', pitch: 10, roofTexture: 'seam', gutters: true, downpipes: 'left', overhangFront: 8, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      openings: [
        ...[26, 65, 104].map((at) => sashed('front', at, 26, 23, 22, { sash: 'casement', across: 2, up: 1, frame: true, lintel: false })), ...[28, 67].map((at) => sashed('left', at, 26, 26, 19, { sash: 'casement', across: 2, up: 1, frame: true, lintel: false })),
        { ...door('right', 27), leaf: 'six', step: true }, sashed('right', 66, 26, 26, 19, { sash: 'casement', across: 2, up: 1, frame: true, lintel: false }), sashed('back', 65, 50, 26, 19, { sash: 'casement', across: 4, up: 1, frame: true, lintel: false }),
      ],
      rooflights: [{ x: 65, y: 55, width: 36, bars: 3, depth: 24 }],
      lettering: [{ wall: 'front', text: 'POST 3', at: 65, up: 10, height: 7 }],
    },
  },
  {
    id: 'hut-legs',
    name: 'Marshal hut on legs',
    note: 'A boarded cabin on four timber posts with arched brackets, a band of small panes, a seamed roof with a gutter, a steep ship’s ladder to its door',
    building: {
      width: 80, depth: 70, height: 48, baseHeight: 5, door: 'none', wallTexture: 'boards', plinth: 3,
      roof: 'slope', rises: 'back', pitch: 10, roofTexture: 'seam', gutters: true, overhangFront: 8, overhangBack: 3, overhangLeft: 4, overhangRight: 4,
      standType: 'frames', standHeight: 60, standLattice: 'arch', standMaterial: 'timber', access: 'ship', accessWall: 'right', accessAt: 47, accessTo: 'base',
      openings: [steel('front', 40, 54, 18, 24, 6, 2), steel('left', 35, 46, 18, 24, 5, 2), steel('back', 40, 54, 18, 24, 6, 2), { ...door('right', 47), height: 40, leaf: 'panels' }],
      lettering: [{ wall: 'front', text: 'POST 4', at: 40, up: 13, height: 10 }],
    },
  },
  {
    id: 'hut-frames',
    name: 'Marshal hut on frames',
    note: 'An open planked cabin on K-braced steel frames, three panes a side, a curved felt roof, a zigzag stair at the side',
    building: {
      width: 75, depth: 70, height: 50, baseHeight: 5, door: 'none', wallTexture: 'planks', open: true, waist: 24, panes: 3, plinth: 4, arch: 6, ridge: 'width',
      overhangFront: 6, overhangBack: 6, overhangLeft: 4, overhangRight: 4, standType: 'frames', standHeight: 70, standLattice: 'k',
      access: 'zigzag', railingStyle: 'bars', accessWall: 'right', accessAt: 2, accessTo: 'base', lettering: [{ wall: 'front', text: 'POST 5', at: 37.5, up: 15, height: 10 }],
    },
  },
  {
    id: 'post-box',
    name: 'Marshal post on a frame',
    note: 'A boarded store on spreading diamond-braced frames with steel windows and a door, a glazed cab on top at the back, a terrace round it',
    building: {
      width: 110, depth: 80, height: 46, baseHeight: 5, door: 'none', wallTexture: 'boards', plinth: 3, felt: true, standType: 'frames', standHeight: 45, standLattice: 'diamond', standSpread: 9,
      openings: [steel('front', 32, 34, 16, 20, 4, 1), steel('front', 78, 34, 16, 20, 4, 1), steel('left', 40, 40, 16, 20, 4, 1), { ...door('right', 40), height: 38, leaf: 'panels' }],
      upper: [{ width: 64, depth: 60, x: 40, y: 18, height: 40, wallTexture: 'boards', open: true, waist: 12, panes: 3, railing: true }],
      railingStyle: 'bars', overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
    },
  },
  {
    id: 'hut-tower',
    name: 'Brick marshal tower',
    note: 'A brick tower with corner stones, sash windows and a panelled door, an open cab on top with a parapet in front, a seamed roof falling to the back',
    building: {
      width: 60, depth: 60, height: 80, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 5, quoins: true, bands: true,
      openings: [way('back', 30, { head: 'bricks', step: true }), sashed('front', 30, 22, 22, 47, { head: 'bricks' }), ...['left', 'right'].map((w) => sashed(w, 30, 20, 30, 28, { head: 'bricks' }))],
      upper: [{ width: 60, depth: 60, x: 0, y: 0, height: 42, wallTexture: 'planks', balcony: 16, railing: true, open: true, waist: 10, panes: 2 }],
      railingStyle: 'solid', roof: 'slope', rises: 'back', pitch: 12, roofTexture: 'seam', overhangFront: 22, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      lettering: [{ wall: 'front', text: 'POST 6', at: 30, up: 24, height: 7 }],
    },
  },
  {
    id: 'container-crane',
    name: 'Container crane',
    note: 'A ship-to-shore crane straddling the track: legs on bogies, a portal beam over the road, a long trussed boom out over the water, a machinery house, a trolley and cab with a container on the spreader, handrails along the boom, an A-frame with stays',
    building: { kind: 'containercrane', details: true, load: true },
  },
  {
    id: 'billboard',
    name: 'Billboard',
    note: 'A board on two posts for a poster, struts behind',
    building: { kind: 'billboard' },
  },
  {
    id: 'hoarding',
    name: 'Hoarding',
    note: 'A long low board along the track on posts, in pieces',
    building: { kind: 'billboard', style: 'hoarding', length: 400, height: 18, clearance: 3 },
  },
  {
    id: 'tyre-bridge',
    name: 'Tyre bridge',
    note: 'A footbridge like half a tyre over the track, stairs up its arch',
    building: { kind: 'tyrebridge' },
  },
  {
    id: 'fit-test',
    name: 'Fit test',
    note: 'Print this first: three grooves round your joint clearance and a strip of wall to try in them',
    building: { kind: 'fittest' },
  },
  {
    id: 'props-pit',
    name: 'Pit props',
    note: 'Tyre stacks, a tool chest, a workbench, gas bottles and oil drums for a pit garage',
    building: { kind: 'props', items: [{ type: 'tyre-stack', count: 3 }, { type: 'tool-chest', count: 1 }, { type: 'workbench', count: 1 }, { type: 'gas-bottle', count: 2 }, { type: 'drum', count: 2 }] },
  },
  {
    id: 'props-trackside',
    name: 'Trackside props',
    note: 'Cones, crowd barriers, a pit board, fire extinguishers and a podium',
    building: { kind: 'props', items: [{ type: 'cone', count: 6 }, { type: 'barrier', count: 3 }, { type: 'pit-board', count: 1 }, { type: 'extinguisher', count: 2 }, { type: 'podium', count: 1 }] },
  },
  {
    id: 'props-braking',
    name: 'Braking boards',
    note: 'Braking boards 150, 100 and 50 for both sides, chevrons each way, and pit in and out signs',
    building: { kind: 'props', items: [{ type: 'brake-150', count: 2 }, { type: 'brake-100', count: 2 }, { type: 'brake-50', count: 2 }, { type: 'chevron-left', count: 1 }, { type: 'chevron-right', count: 1 }, { type: 'pit-in', count: 1 }, { type: 'pit-out', count: 1 }] },
  },
  {
    id: 'props-paddock',
    name: 'Paddock props',
    note: 'A parasol, tables, a counter and crates for a paddock café',
    building: { kind: 'props', items: [{ type: 'parasol', count: 2 }, { type: 'table', count: 2 }, { type: 'counter', count: 1 }, { type: 'crate', count: 3 }] },
  },
  {
    id: 'benches',
    name: 'Benches',
    note: 'A row of three spectator benches with backs',
    building: { kind: 'bench' },
  },
  {
    id: 'picnic',
    name: 'Picnic table',
    note: 'A top and two seats of planks on A-frame ends',
    building: { kind: 'picnic' },
  },
  {
    id: 'stairs-switchback',
    name: 'Switchback stairs',
    note: 'Two flights against the back of a building, a landing on posts between them, mesh railings',
    building: { kind: 'switchback' },
  },
  {
    id: 'flag-post',
    name: "Flag waver's post",
    note: 'An open steel flight between braced frames up to a landing under a tin roof, a numbered board on the front rail',
    building: { kind: 'flagpost', build: 'frame', roof: true, height: 36, steps: 6, tread: 8, landing: 22 },
  },
  {
    id: 'tower-pyramid',
    name: 'Tower with a pyramid roof',
    note: 'Two storeys with corner pilasters, sash windows all round and a door under a pediment, a tiled pyramid roof with ridge tiles',
    building: {
      width: 80, depth: 80, height: 60, baseHeight: 6, door: 'none', plinth: 6, cornice: 5, corniceStyle: 'moulded', pilasters: 80, bands: true,
      openings: [way('front', 26, { head: 'hood', step: true }), sashed('front', 60, 17, 28, 20), ...['left', 'right', 'back'].map((w) => sashed(w, 40, 28, 30, 18, { head: 'keystone' }))],
      upper: [{ height: 45, cornice: 5, pilasters: 80, openings: ['front', 'back', 'left', 'right'].map((w) => sashed(w, 40, 46, 24, 10, { sash: 'casement', across: 4, up: 1, lintel: false })) }],
      roof: 'hip', pitch: 35, roofTexture: 'tile', ridgeTiles: true, overhangFront: 6, overhangBack: 6, overhangLeft: 6, overhangRight: 6,
    },
  },
  {
    id: 'booth-column',
    name: 'Booth on a column',
    note: 'A planked open cabin high on a round column, wide at its foot, a seamed tin roof with a gutter, a caged ladder',
    building: {
      width: 75, depth: 70, height: 48, baseHeight: 6, door: 'none', open: true, waist: 22, panes: 2, wallTexture: 'boards', plinth: 4,
      standType: 'column', standShape: 'round', standHeight: 100, standSize: 24, standTaper: 90, access: 'caged', accessWall: 'right', accessAt: 35, accessTo: 'base',
      roof: 'slope', rises: 'back', pitch: 12, roofTexture: 'seam', gutters: true, overhangFront: 10, overhangLeft: 4, overhangRight: 4,
      lettering: [{ wall: 'front', text: 'TIMING', at: 37.5, up: 14, height: 8 }],
    },
  },
  {
    id: 'camera-tower',
    name: 'Camera tower',
    note: 'An open planked cabin with a railed roof platform for the cameras, on a steel lattice tower that spreads at its foot, a caged ladder up the back',
    building: {
      width: 90, depth: 90, height: 40, baseHeight: 5, door: 'none', open: true, waist: 18, panes: 2, wallTexture: 'planks', felt: true,
      roofRailing: true, railingStyle: 'bars', standType: 'tower', standHeight: 120, standSize: 46, standLattice: 'zigzag', standSpread: 20,
      access: 'caged', accessWall: 'back', accessAt: 45, accessTo: 'base', overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5,
      lettering: [{ wall: 'front', text: 'TV 1', at: 45, up: 10, height: 9 }],
    },
  },
  {
    id: 'press-tower',
    name: 'Press tower',
    note: 'An open room with corner pilasters on a round column, a railed felt roof reaching out, PRESS lettered in front, a spiral stair at the side',
    building: {
      width: 100, depth: 90, height: 50, baseHeight: 6, door: 'none', open: true, waist: 24, panes: 3, plinth: 4, felt: true, roofRailing: true, railingStyle: 'bars',
      standType: 'column', standShape: 'round', standHeight: 80, standSize: 40, standTaper: 20,
      access: 'spiral', accessWall: 'right', accessAt: 45, accessTo: 'base', overhangFront: 8, overhangBack: 8, overhangLeft: 8, overhangRight: 8,
      lettering: [{ wall: 'front', text: 'PRESS', at: 50, up: 14, height: 11 }],
    },
  },
  {
    id: 'stall-container',
    name: 'Container café',
    note: 'A long converted container: serving awnings on the front and the side, cargo doors, a roof sign and a bin',
    building: {
      width: 190, depth: 76, height: 80, baseHeight: 4, door: 'none', wallTexture: 'metal', container: 'right',
      openings: [{...hatch('front', 95, 128, 32, 32, true), flapAngle: 20},
        {...window('left', 38, 36, 25, 35), counter: true, flap: true, flapAngle: 20}, {...door('back', 50), height: 56, leaf: 'plain'}],
      overhangFront: 2, overhangBack: 2, overhangLeft: 2, overhangRight: 2,
      sign: 'billboard', signWidth: 130, signHeight: 16,
      props: [{ type: 'drum', x: -26, y: -20, storey: -1 }],
    },
  },
  {
    id: 'stall-twin',
    name: 'Twin kiosk',
    note: 'Two hatches side by side under striped awnings, corner posts, a standing-seam roof with ridge tiles, a billboard over it',
    building: {
      kind: 'garage', width: 290, depth: 80, height: 100, baseHeight: 4, door: 'none', roof: 'gable', pitch: 20, gutters: true, ridge: 'width', overhangFront: 6, overhangBack: 4, wallTexture: 'planks', roofTexture: 'seam', sign: 'billboard', signText: 'FOOD & DRINK', signWidth: 180, signHeight: 40, plinth: 5, pilasters: 145, corniceStyle: 'moulded', ridgeTiles: true,
      openings: [
        { type: 'window', width: 90, height: 34, sill: 34, frame: true, counter: true, wall: 'front', at: 75, awning: 22 },
        { type: 'window', width: 90, height: 34, sill: 34, frame: true, counter: true, wall: 'front', at: 215, awning: 22 },
        { type: 'door', wall: 'back' },
      ],
    },
  },
  {
    id: 'stall-kiosk', name: 'Refreshment kiosk',
    note: 'Two serving faces with counters under striped awnings, boarded walls with corner posts, a framed side window, a seamed roof falling to the back with a gutter and a sign on it',
    building: {
      kind: 'garage', width: 150, depth: 110, height: 82, baseHeight: 4, door: 'none', roof: 'slope', pitch: 12, gutters: true, downpipes: 'right', rises: 'front', overhangFront: 10, overhangBack: 5, overhangLeft: 6, overhangRight: 6, wallTexture: 'boards', roofTexture: 'seam', sign: 'billboard', signText: 'SNACKS', signWidth: 120, signHeight: 24, plinth: 5, pilasters: 150, corniceStyle: 'moulded',
      openings: [
        { type: 'window', width: 108, sill: 32, counter: true, wall: 'front', awning: 22 },
        { type: 'window', width: 58, sill: 32, counter: true, wall: 'left', awning: 22 },
        { type: 'window', width: 30, height: 28, sill: 34, frame: true, wall: 'right', ledge: true, sash: 'sash' },
        { type: 'door', frame: true, step: true, wall: 'back', leaf: 'planks' },
      ],
    },
  },
  {
    id: 'stall-tickets',
    name: 'Ticket office',
    note: 'Two small hatches with propped flaps, corner posts, a felt roof with a billboard on it, a planked door; print two for a pair',
    building: {
      kind: 'garage', width: 95, depth: 85, height: 76, baseHeight: 4, door: 'none', overhangFront: 8, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'planks', sign: 'billboard', signText: 'TICKETS', signWidth: 64, signHeight: 32, plinth: 4, pilasters: 95, corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'window', width: 30, height: 24, sill: 30, counter: true, flap: true, wall: 'front', at: 28 },
        { type: 'window', width: 30, height: 24, sill: 30, counter: true, flap: true, wall: 'front', at: 67 },
        { type: 'door', step: true, wall: 'back', leaf: 'planks' },
      ],
    },
  },
  {
    id: 'timing', name: 'Timing box',
    note: 'A planked officials’ cabin with a band of casement windows on braced supports, a felt roof with rooflights, access stairs and a roof sign',
    building: {
      width: 145, depth: 105, height: 62, baseHeight: 6, door: 'none', wallTexture: 'planks', plinth: 4, cornice: 4, corniceStyle: 'moulded', pilasters: 145, felt: true,
      standType: 'frames', standHeight: 40, standSize: 10, access: 'stairs', openStairs: true, accessWall: 'back', accessAt: 30, accessTo: 'base',
      openings: [
        sashed('front', 72.5, 108, 30, 18, { sash: 'casement', across: 6, up: 1, frame: true, lintel: false }), ...['left', 'right'].map((w) => sashed(w, 52.5, 68, 30, 18, { sash: 'casement', across: 5, up: 1, frame: true, lintel: false })),
        { ...door('back', 96), leaf: 'six' }, sashed('back', 40, 36, 28, 20, { sash: 'casement', across: 3, up: 1, frame: true, lintel: false }),
      ],
      rooflights: [42, 103].map((x) => ({ x, y: 66, width: 26, bars: 2, depth: 26 })),
      overhangFront: 14, overhangBack: 5, overhangLeft: 8, overhangRight: 8, sign: 'billboard', signWidth: 110, signHeight: 18, signText: 'TIMING',
    },
  },
  {
    id: 'container', name: 'Container office',
    note: 'A framed steel container: cargo-door end, ribbed roof, paired windows and a staff entrance',
    building: {
      width: 190, depth: 76, height: 80, baseHeight: 6, door: 'none', wallTexture: 'metal', container: 'left',
      openings: [{...door('front', 31),height:56,step:true}, panes('front', 88, 44, 28, 32, 2, 1), panes('front', 146, 44, 28, 32, 2, 1),
        panes('right', 38, 42, 28, 32, 2, 1), window('back', 95, 62, 24, 34)],
      overhangFront: 2, overhangBack: 2, overhangLeft: 2, overhangRight: 2,
    },
  },
  {
    id: 'classic', name: 'Classic garage',
    note: 'A heritage brick workshop: tiled gables, a chimney, gutters and downpipes, masonry trim, divided windows with sills and lintels, a rear service door',
    building: {
      roof: 'gable', ridge: 'depth', pitch: 35, wallTexture: 'brick', roofTexture: 'tile', plinth: 6, cornice: 4, pilasters: 60,
      overhangFront: 8, overhangBack: 8, overhangLeft: 6, overhangRight: 6,
      openings: [trims(panes('left', 50, 38, 28, 26, 2, 2)), trims(panes('left', 125, 38, 28, 26, 2, 2)),
        trims(panes('right', 50, 38, 28, 26, 2, 2)), trims(panes('right', 125, 38, 28, 26, 2, 2)), {...door('back', 60), step: true, leaf: 'panels', lintel: true}],
      chimney: { x: 60, y: 150, width: 14, depth: 10, height: 14 }, gutters: true, downpipes: 'right',
    },
  },
  {
    id: 'shed',
    name: 'Wooden shed',
    note: 'Planks and shingles, a planked door, a window with shutters',
    building: {
      width: 100,
      depth: 120,
      height: 62,
      door: 'none',
      roof: 'gable',
      ridge: 'depth',
      pitch: 32,
      wallTexture: 'planks',
      roofTexture: 'shingle',
      overhangFront: 8,
      overhangBack: 8,
      overhangLeft: 6,
      overhangRight: 6,
      openings: [{ ...door('front', 50), leaf: 'planks' }, { ...window('left', 60, 24, 24, 22), shutters: true }],
    },
  },
  {
    id: 'stand',
    name: 'Grandstand',
    note: 'Six rows of single seats, an aisle, open to the sky, railings round the sides and the back',
    building: { kind: 'grandstand', length: 240, rows: 6, aisles: 1, benchStyle: 'seats', railings: true },
  },
  {
    id: 'stand-covered',
    name: 'Covered grandstand',
    note: 'Eight rows of single seats under a canopy on braced posts',
    building: { kind: 'grandstand', length: 320, rows: 8, aisles: 2, roof: 'canopy', seams: true, benchStyle: 'seats' },
  },
  {
    id: 'stand-raised',
    name: "Spectators' stand",
    note: 'Five rows raised on braced frames, a staircase up the side, railings round it',
    building: { kind: 'grandstand', length: 200, rows: 5, aisles: 0, rowDepth: 18, rowRise: 9, frontHeight: 10, backHeight: 12, raised: 35, stairs: 'left', railings: true, benchStyle: 'wood', backrests: true },
  },
  {
    id: 'stand-mini',
    name: 'Mini stand',
    note: 'Two decks of wooden benches with backs, the back one raised on X-braced frames, steps between them',
    building: { kind: 'grandstand', build: 'frames', length: 120, rows: 2, aisles: 1, rowDepth: 20, rowRise: 14, frontHeight: 8, backrests: true, benchStyle: 'wood', parapet: false },
  },
  {
    id: 'gantry-lattice',
    name: 'Start gantry, lattice',
    note: 'Zigzag steel legs and beam, a framed board with an arched top, start lights in it, floodlights along the beam',
    building: { kind: 'gantry', type: 'start', members: 'lattice', lattice: 'zigzag', lights: 5, boardHeight: 34, boardShape: 'arch', floods: 6 },
  },
  {
    id: 'gantry-timber',
    name: 'Start gantry, timber',
    note: 'Open legs and girders of chunky beams, light crosses between them, a pointed board of planks',
    building: { kind: 'gantry', type: 'start', members: 'timber', lattice: 'cross', lights: 0, boardHeight: 28, boardShape: 'peak' },
  },
  {
    id: 'gantry-half',
    name: 'Half gantry',
    note: 'One K-braced leg, a beam with a framed board reaching out over the road, floodlights on top',
    building: { kind: 'gantry', type: 'half', members: 'lattice', lattice: 'k', boardShape: 'framed', floods: 4 },
  },
  {
    id: 'gantry-sign',
    name: 'Half gantry, box sign',
    note: 'A diamond-braced tower, a lettered box sign on top reaching out over the road',
    building: { kind: 'gantry', type: 'half', members: 'lattice', lattice: 'diamond', sign: true, boardHeight: 40, reach: 140, clearance: 90, text: 'PIT LANE' },
  },
  {
    id: 'footbridge',
    name: 'Footbridge',
    note: 'A planked walkway over the track between railings, an open staircase on a trestle at each side',
    building: { kind: 'gantry', type: 'bridge', members: 'lattice' },
  },
  {
    id: 'platform',
    name: 'Viewing platform',
    note: 'A planked deck on braced frames, railings all round, a staircase and a board',
    building: { kind: 'platform' },
  },
  {
    id: 'platform-both',
    name: 'Viewing platform, stairs both ends',
    note: 'The same platform, a staircase up each end',
    building: { kind: 'platform', stair: 'both' },
  },
  {
    id: 'platform-plain',
    name: 'Viewing platform, no stairs',
    note: 'The deck, frames and railings alone',
    building: { kind: 'platform', stair: 'none' },
  },
  {
    id: 'crosswalk-tower',
    name: 'Crosswalk control tower',
    note: 'A tall block shaft with corner stones and slit windows, a band of glazing leaning out at the top, an open terrace over it',
    building: {
      width: 70, depth: 70, height: 150, baseHeight: 6, door: 'none', wallTexture: 'block', plinth: 6, quoins: true, bands: true, felt: true,
      openings: [
        way('front', 35, { head: 'hood', step: true }), ...[78, 114].map((sill) => steel('front', 35, 18, 24, sill, 2, 3)),
        ...['left', 'right', 'back'].flatMap((w) => [30, 72, 114].map((sill) => steel(w, 35, 18, 24, sill, 2, 3))),
      ],
      upper: [
        { width: 70, depth: 70, x: 0, y: 0, height: 30, open: true, waist: 8, panes: 4, lean: 15 },
        { width: 70, depth: 70, x: 0, y: 0, height: 34, wallTexture: 'block', open: true, waist: 14, panes: 2, lettering: [{ wall: 'front', text: 'CONTROL', at: 35, up: 7, height: 8 }] },
      ],
      overhangFront: 8, overhangBack: 8, overhangLeft: 8, overhangRight: 8,
    },
  },
  {
    id: 'walkway-towers',
    name: 'Towers with a walkway',
    note: 'Two towers with pyramid roofs, a glazed walkway between them',
    building: { kind: 'walkway', length: 120, towers: true, towerHeight: 120, clearance: 75, panes: 4, towerTexture: 'brick', details: true },
  },
  {
    id: 'crosswalk',
    name: 'Control tower and crosswalk',
    note: 'A crosswalk high over the track between two towers, a control cab on the right one',
    building: { kind: 'walkway', length: 180, width: 34, height: 26, waist: 6, panes: 8, clearance: 150, towers: true, towerWidth: 64, towerDepth: 64, towerHeight: 187, towerRoof: 'flat', towerCab: 'right', towerTexture: 'block', details: true },
  },
  {
    id: 'stand-curved',
    name: 'Curved grandstand',
    note: 'Round the outside of a bend, facing into it',
    building: { kind: 'grandstand', rows: 5, aisles: 2, benchStyle: 'seats', curve: { radius: 450, angle: 45, facing: 'in' } },
  },
  // Circuit buildings after the Scaleform library's racing templates, at 1:32.
  {
    id: 'scrutineering',
    name: 'Scrutineering bay',
    note: 'A drive-through bay under a sawtooth roof with rooflights: concrete blocks with corner stones, steel windows, an inspection desk and a tool chest',
    building: {
      kind: 'garage', width: 147, depth: 186, height: 105, baseHeight: 6, door: 'none', roof: 'sawtooth', pitch: 12, teeth: 2, overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'block', roofTexture: 'seam', sign: 'fascia', signText: 'SCRUTINEERING', signWidth: 110, signHeight: 12, plinth: 5, quoins: true, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 99, height: 85, frame: true, wall: 'front' },
        { type: 'door', width: 99, height: 85, frame: true, wall: 'back', lintel: true, head: 'keystone' },
        { type: 'window', width: 66, height: 28, sill: 46, frame: true, up: 1, wall: 'left', at: 68, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
        { type: 'door', height: 62, frame: true, step: true, wall: 'right', at: 41, leaf: 'six', lintel: true, head: 'keystone' },
        { type: 'window', width: 55, height: 29, sill: 45, frame: true, up: 1, wall: 'right', at: 126, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
      ],
      rooflights: [{ x: 40, y: 48, width: 30, depth: 26, bars: 2 }, { x: 107, y: 48, width: 30, depth: 26, bars: 2 }, { x: 40, y: 141, width: 30, depth: 26, bars: 2 }, { x: 107, y: 141, width: 30, depth: 26, bars: 2 }],
      props: [{ type: 'tool-chest', x: 8, y: 80, rotation: 90 }, { type: 'counter', x: 126, y: 112, rotation: 90 }],
    },
  },
  {
    id: 'tyre-depot',
    name: 'Tyre service depot',
    note: 'A fitting bay and a door under a three-tooth sawtooth roof with rooflights, corrugated walls and steel windows, tyre stacks and a balancing bench',
    building: {
      kind: 'garage', width: 181, depth: 142, height: 105, baseHeight: 6, door: 'none', roof: 'sawtooth', pitch: 20, overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'metal', roofTexture: 'seam', sign: 'fascia', signText: 'TYRES', signWidth: 92, signHeight: 12, plinth: 5, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 90, height: 83, frame: true, wall: 'front', at: 61.5 },
        { type: 'door', height: 62, frame: true, step: true, wall: 'front', at: 148, leaf: 'plain' },
        { type: 'window', width: 81, height: 25, sill: 47, frame: true, across: 6, up: 3, wall: 'back', at: 83, sash: 'industrial' },
        { type: 'window', width: 52, height: 25, sill: 47, frame: true, across: 5, up: 3, wall: 'right', at: 82, sash: 'industrial' },
      ],
      rooflights: [{ x: 50, y: 70, width: 30, depth: 18, bars: 2 }, { x: 131, y: 70, width: 30, depth: 18, bars: 2 }, { x: 50, y: 115, width: 30, depth: 18, bars: 2 }, { x: 131, y: 115, width: 30, depth: 18, bars: 2 }],
      props: [{ type: 'tyre-stack', x: 150, y: 30 }, { type: 'tyre-stack', x: 150, y: 70 }, { type: 'workbench', x: 20, y: 118 }, { type: 'tyre-stack', x: 192, y: 20, storey: -1 }],
    },
  },
  {
    id: 'briefing-hall',
    name: 'Drivers’ briefing hall',
    note: 'A brick hall with corner stones under a corrugated barrel vault: arched windows down both sides, a double door under a pediment, rows of tables',
    building: {
      kind: 'garage', width: 161, depth: 186, height: 98, baseHeight: 6, door: 'none', roof: 'vault', rise: 32, overhangFront: 5, overhangBack: 5, wallTexture: 'brick', roofTexture: 'metal', sign: 'fascia', signText: 'BRIEFING', signWidth: 90, signHeight: 12, plinth: 6, quoins: true, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 42, height: 69, frame: true, step: true, wall: 'front', leaf: 'six', lintel: true, head: 'bricks' },
        { type: 'window', width: 56, height: 40, sill: 36, across: 4, wall: 'left', at: 49, ledge: true, lintel: true, shape: 'arch', sash: 'sash', head: 'keystone' },
        { type: 'window', width: 56, height: 40, sill: 36, across: 4, wall: 'left', at: 137, ledge: true, lintel: true, shape: 'arch', sash: 'sash', head: 'keystone' },
        { type: 'window', width: 56, height: 40, sill: 36, across: 4, wall: 'right', at: 49, ledge: true, lintel: true, shape: 'arch', sash: 'sash', head: 'keystone' },
        { type: 'window', width: 56, height: 40, sill: 36, across: 4, wall: 'right', at: 137, ledge: true, lintel: true, shape: 'arch', sash: 'sash', head: 'keystone' },
      ],
      props: [{ type: 'table', x: 25, y: 46 }, { type: 'table', x: 106, y: 46 }, { type: 'table', x: 25, y: 86 }, { type: 'table', x: 106, y: 86 }, { type: 'table', x: 25, y: 126 }, { type: 'table', x: 106, y: 126 }],
    },
  },
  {
    id: 'recovery-garage',
    name: 'Recovery garage',
    note: 'A tall corrugated garage for the recovery truck: a wide bay, a side door, high steel windows, rooflights, a tool chest and a crate',
    building: {
      kind: 'garage', width: 177, depth: 191, height: 131, baseHeight: 6, door: 'none', roof: 'gable', pitch: 22, gutters: true, downpipes: 'right', overhangFront: 6, overhangBack: 6, overhangLeft: 5, overhangRight: 5, wallTexture: 'metal', roofTexture: 'metal', sign: 'fascia', signText: 'RESCUE', signWidth: 115, signHeight: 13, plinth: 6, corniceStyle: 'moulded', ridgeTiles: true,
      openings: [
        { type: 'door', width: 113, height: 105, frame: true, wall: 'front', at: 74 },
        { type: 'door', width: 27, height: 68, frame: true, step: true, wall: 'front', at: 152, leaf: 'plain' },
        { type: 'window', width: 81, height: 27, sill: 80, frame: true, across: 6, up: 3, wall: 'left', at: 103, sash: 'industrial' },
        { type: 'window', width: 81, height: 27, sill: 80, frame: true, across: 6, up: 3, wall: 'right', at: 103, sash: 'industrial' },
      ],
      rooflights: [{ x: 40, y: 60, width: 26, depth: 34, bars: 2 }, { x: 137, y: 60, width: 26, depth: 34, bars: 2 }, { x: 40, y: 130, width: 26, depth: 34, bars: 2 }, { x: 137, y: 130, width: 26, depth: 34, bars: 2 }],
      props: [{ type: 'tool-chest', x: 20, y: 160 }, { type: 'crate', x: 135, y: 160 }],
    },
  },
  {
    id: 'paddock-club',
    name: 'Paddock clubhouse',
    note: 'Brick with corner stones, arched windows and an arched door under keystones, a tiled roof with two dormers and ridge tiles, a brick chimney, gutters and a downpipe',
    building: {
      kind: 'garage', width: 186, depth: 119, height: 94, baseHeight: 6, door: 'none', roof: 'gable', pitch: 36, chimney: { x: 150, y: 59.5, width: 14, depth: 10, height: 16, brick: true, pots: 1 }, dormers: [{ x: 50, y: 18, width: 24, height: 12 }, { x: 110, y: 18, width: 24, height: 12 }], gutters: true, downpipes: 'left', ridge: 'width', overhangFront: 7, overhangBack: 7, overhangLeft: 6, overhangRight: 6, wallTexture: 'brick', roofTexture: 'tile', plinth: 6, quoins: true, corniceStyle: 'moulded', ridgeTiles: true,
      openings: [
        { type: 'window', width: 42, height: 45, sill: 24, across: 4, up: 3, wall: 'front', at: 41, shape: 'arch', ledge: true, lintel: true, sash: 'sash', head: 'keystone' },
        { type: 'window', width: 42, height: 45, sill: 24, across: 4, up: 3, wall: 'front', at: 145, shape: 'arch', ledge: true, lintel: true, sash: 'sash', head: 'keystone' },
        { type: 'door', width: 33, height: 66, step: true, wall: 'front', shape: 'arch', leaf: 'six', lintel: true, head: 'keystone' },
        { type: 'window', width: 43, height: 39, wall: 'left', ledge: true, lintel: true, sash: 'sash', head: 'bricks' },
        { type: 'window', width: 43, height: 39, wall: 'right', ledge: true, lintel: true, sash: 'sash', head: 'bricks' },
        { type: 'door', frame: true, wall: 'back', at: 143, leaf: 'planks', lintel: true, head: 'bricks' },
        { type: 'window', width: 45, height: 36, sill: 27, wall: 'back', at: 68, ledge: true, lintel: true, sash: 'sash', head: 'bricks' },
      ],
    },
  },
  {
    id: 'podium-pavilion',
    name: 'Podium pavilion',
    note: 'An open arcade in glazed tiles for the prize giving: three tall arches along its front, PODIUM on a curved board over them, an arch in each side, roof units behind the board, the winners’ steps and barriers inside',
    building: {
      kind: 'garage', width: 186, depth: 102, height: 98, baseHeight: 6, door: 'none', felt: true, overhangFront: 0, overhangBack: 5, overhangLeft: 5, overhangRight: 5, wallTexture: 'glazed', lowerTexture: 'ashlar', lowerHeight: 14, floorTexture: 'tiles',
      openings: [
        ...[37, 93, 149].map((at) => ({ type: 'door', shape: 'arch', width: 46, height: 82, wall: 'front', at, lintel: true })),
        ...['left', 'right'].map((wall) => ({ type: 'door', shape: 'arch', width: 56, height: 82, wall, at: 51, lintel: true })),
        ...[46, 140].map((at) => ({ type: 'window', shape: 'round', width: 26, height: 26, sill: 44, wall: 'back', at, frame: true })),
      ],
      extras: [
        { type: 'front', shape: 'curve', face: 'sign', rise: 34, text: 'PODIUM' },
        { type: 'unit', kind: 'hatch', x: 50, y: 66 },
        { type: 'unit', kind: 'duct', x: 128, y: 66 },
      ],
      props: [{ type: 'podium', x: 72, y: 46 }],
    },
  },
  {
    id: 'parc-ferme',
    name: 'Parc fermé checkpoint',
    note: 'A small planked checkpoint with corner posts under a shingled roof with ridge tiles, crowd barriers and a pit board beside it',
    building: {
      kind: 'garage', width: 83, depth: 72, height: 86, baseHeight: 6, door: 'none', roof: 'gable', pitch: 32, gutters: true, downpipes: 'left', ridge: 'width', overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4, wallTexture: 'planks', roofTexture: 'shingle', sign: 'fascia', signText: 'PARC FERME', signWidth: 60, signHeight: 10, plinth: 4, pilasters: 83, corniceStyle: 'moulded', ridgeTiles: true,
      openings: [
        { type: 'window', width: 53, height: 34, sill: 32, frame: true, up: 1, wall: 'front', ledge: true, sash: 'casement' },
        { type: 'door', width: 27, height: 62, frame: true, wall: 'right', at: 44, leaf: 'planks' },
        { type: 'window', width: 36, height: 31, sill: 33, frame: true, across: 1, up: 1, wall: 'left', ledge: true, sash: 'sash' },
      ],
      props: [{ type: 'barrier', x: 93, rotation: 90, storey: -1 }, { type: 'barrier', x: 93, y: 44, rotation: 90, storey: -1 }, { type: 'pit-board', x: 108, y: 30, storey: -1 }],
    },
  },
  {
    id: 'paddock-diner',
    name: 'Paddock diner',
    note: 'An eight-sided diner in glazed tiles over a brick foot, a shop window in every side but its door, a stepped crown on its flat roof with DINER standing on top',
    building: {
      kind: 'footprint', shape: 'octagon', width: 168, depth: 140, height: 72, baseHeight: 6, overhang: 9, wallTexture: 'glazed', lowerTexture: 'brick', lowerHeight: 18, felt: true, crown: true, roofText: 'DINER',
      openings: [
        ...['edge-1', 'edge-5'].map((w) => fine(shell(w, 'window', 43, 58, 38, 22, 4, 1), { sash: 'shop', ledge: true })),
        ...[2, 4, 6, 7, 8].map((k) => fine(shell('edge-' + k, 'window', 29, 32, 38, 22, 2, 1), { sash: 'shop', ledge: true })),
        fine(shell('edge-3', 'door', 29, 26, 58, 0), { leaf: 'glazed', lintel: true, head: 'hood' }),
      ],
    },
  },
  {
    id: 'timing-rotunda',
    name: 'Timing rotunda',
    note: 'An eight-sided brick tower of three storeys: corner stones, stone bands and a cornice, arched sash windows under keystones, a tiled cone roof',
    building: {
      kind: 'footprint', shape: 'octagon', width: 169, depth: 169, height: 86, baseHeight: 6, overhang: 6, wallTexture: 'brick', lowerTexture: 'ashlar', lowerHeight: 14, roofShape: 'hip', pitch: 35, roofTexture: 'tile', quoins: true, bands: true, cornice: 'moulded', ridgeTiles: true,
      openings: [
        { ...fine(shell('edge-1', 'door', 35, 28, 62, 0), { leaf: 'fanlight', lintel: true, head: 'keystone' }), shape: 'arch' },
        ...[3, 5, 7].map((k) => ({ ...fine(shell('edge-' + k, 'window', 35, 28, 44, 22, 2, 2), KEYED), shape: 'arch' })),
      ],
      upper: [74, 74].map(() => ({ height: 74, wallTexture: 'brick', openings: [1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ ...fine(shell('edge-' + k, 'window', 35, 28, 38, 18, 2, 2), KEYED), shape: 'arch' })) })),
    },
  },
  // Stands and towers after the Scaleform library's circuit packs, at 1:32.
  {
    id: 'stand-bleachers',
    name: 'Back straight bleachers',
    note: 'Six rows of wooden benches on X-braced frames along the straight, open underneath, an aisle up the middle',
    building: { kind: 'grandstand', build: 'frames', length: 600, rows: 6, rowDepth: 21, rowRise: 10, frontHeight: 8, aisles: 1, benchStyle: 'wood', parapet: false },
  },
  {
    id: 'stand-terrace',
    name: 'Hairpin fan terrace',
    note: 'Six concrete steps to stand on round the outside of a hairpin, four aisles, a wall at the back',
    building: { kind: 'grandstand', rows: 6, rowDepth: 20, rowRise: 9, frontHeight: 8, seats: false, aisles: 4, backHeight: 14, curve: { radius: 600, angle: 70, facing: 'in' } },
  },
  {
    id: 'stand-double',
    name: 'Double-deck circuit stand',
    note: 'Five rows of single seats on the table and five more on an upper tier behind them, raised on braced frames, a staircase up each end, railings',
    building: { kind: 'grandstand', length: 360, rows: 5, upperTier: 5, aisles: 2, backHeight: 12, benchStyle: 'seats', stairs: 'both', railings: true },
  },
  {
    id: 'picnic-pergola',
    name: 'Spectator picnic pergola',
    note: 'Two picnic tables under a timber pergola: posts under a beam each side, a roof of slats across',
    building: { kind: 'picnic', count: 2, length: 60, gap: 30, pergola: true },
  },
  {
    id: 'timber-pavilion',
    name: 'Triple-gabled timber pavilion',
    note: 'Three planked bays side by side under their own shingled gables, open at the front, a band of casement windows along the back',
    building: {
      kind: 'sections', roofTexture: 'shingle', ridgeTiles: true,
      sections: [{ name: 'West bay', side: 'right', width: 147, depth: 123, pitch: 32, ridge: 'depth', overhang: 6, wallTexture: 'planks', openings: [{ frame: true, wall: 'front', type: 'door', at: 73.5, width: 117, height: 66 }, { frame: true, across: 6, wall: 'back', type: 'window', at: 73.5, width: 84, height: 28, sill: 30, sash: 'casement', ledge: true }] }, { id: 's2', name: 'Centre bay', parent: 's1', side: 'right', width: 147, depth: 123, pitch: 32, ridge: 'depth', overhang: 6, wallTexture: 'planks', openings: [{ frame: true, wall: 'front', type: 'door', at: 73.5, width: 117, height: 66 }, { frame: true, across: 6, wall: 'back', type: 'window', at: 73.5, width: 84, height: 28, sill: 30, sash: 'casement', ledge: true }] }, { id: 's3', name: 'East bay', parent: 's2', side: 'right', width: 147, depth: 123, pitch: 32, ridge: 'depth', overhang: 6, wallTexture: 'planks', openings: [{ frame: true, wall: 'front', type: 'door', at: 73.5, width: 117, height: 66 }, { frame: true, across: 6, wall: 'back', type: 'window', at: 73.5, width: 84, height: 28, sill: 30, sash: 'casement', ledge: true }] }],
    },
  },
  {
    id: 'score-beacon',
    name: 'Lap-scoring beacon',
    note: 'A lap board up on a steel lattice tower that spreads at its foot: a dark panelled cabin with the first three places lettered on its front, LAPS on an arched board over them, a spiral stair up the back',
    building: {
      kind: 'garage', width: 100, depth: 62, height: 96, baseHeight: 5, door: 'none', felt: true, wallTexture: 'panels', plinth: 4, overhangFront: 0, overhangBack: 5, overhangLeft: 5, overhangRight: 5,
      standType: 'tower', standHeight: 118, standSize: 48, standLattice: 'diamond', standSpread: 7, access: 'spiral', accessWall: 'back', accessAt: 50, accessTo: 'base',
      lettering: [['P1 07', 70], ['P2 16', 44], ['P3 28', 18]].map(([text, up]) => ({ wall: 'front', text, at: 50, up, height: 17 })),
      openings: [
        { ...door('back', 50), leaf: 'plain' },
        ...['left', 'right'].map((wall) => ({ type: 'window', width: 34, height: 34, sill: 34, frame: true, across: 3, up: 3, wall, at: 31, sash: 'industrial' })),
      ],
      extras: [{ type: 'front', shape: 'arch', face: 'sign', rise: 30, text: 'LAPS' }],
    },
  },
  // More after the Scaleform library's racing templates and circuit packs.
  {
    id: 'commentary-booth',
    name: 'Commentary booth',
    note: 'A corrugated cabin on braced frames, wide shop glazing to the track, COMMENTARY lettered under it, a desk inside, a staircase up the back',
    building: {
      width: 150, depth: 78, height: 70, baseHeight: 5, door: 'none', wallTexture: 'metal', plinth: 4,
      roof: 'slope', rises: 'back', pitch: 10, roofTexture: 'seam', overhangFront: 14, overhangBack: 4, overhangLeft: 6, overhangRight: 6, gutters: true,
      standType: 'frames', standHeight: 45, standSize: 10,
      openings: [
        ...[42, 108].map((at) => ({ ...window('front', at, 54, 30, 30, false), sash: 'shop', across: 3, up: 2, ledge: true })),
        ...['left', 'back'].map((w) => steel(w, w === 'left' ? 39 : 98, 46, 26, 32, 4, 2)),
        { ...door('right', 39), leaf: 'six' },
      ],
      lettering: [{ wall: 'front', text: 'COMMENTARY', at: 75, up: 15, height: 10 }],
      access: 'stairs', openStairs: true, accessWall: 'back', accessAt: 20, accessTo: 'base', props: [{ type: 'counter', x: 75, y: 18, storey: 0 }],
    },
  },
  {
    id: 'ticket-office',
    name: 'Circuit ticket office',
    note: 'A brick office with corner stones under a tiled hip roof, two ticket hatches under striped awnings, a sign over them, a brick chimney, a queue barrier',
    building: {
      kind: 'garage', width: 150, depth: 86, height: 86, baseHeight: 6, door: 'none', roof: 'hip', chimney: { x: 118, y: 43, width: 14, depth: 11, height: 14, brick: true, pots: 1 }, gutters: true, downpipes: 'right', overhangFront: 6, overhangBack: 6, overhangLeft: 6, overhangRight: 6, wallTexture: 'brick', roofTexture: 'tile', sign: 'fascia', signText: 'TICKETS', signWidth: 100, signHeight: 12, plinth: 5, quoins: true, corniceStyle: 'moulded', ridgeTiles: true,
      openings: [
        { type: 'window', width: 35, sill: 30, counter: true, wall: 'front', at: 39, awning: 14 },
        { type: 'window', width: 35, sill: 30, counter: true, wall: 'front', at: 111, awning: 14 },
        { type: 'door', frame: true, step: true, wall: 'right', leaf: 'six', lintel: true, head: 'bricks' },
        { type: 'window', width: 30, height: 34, sill: 30, wall: 'left', ledge: true, lintel: true, sash: 'sash', head: 'bricks' },
        { type: 'window', width: 30, height: 34, sill: 30, wall: 'back', ledge: true, lintel: true, sash: 'sash', head: 'bricks' },
      ],
      props: [{ type: 'barrier', x: 45, y: -40, storey: -1 }],
    },
  },
  {
    id: 'starter-tower',
    name: 'Flag starter’s tower',
    note: 'Three plastered storeys with corner pilasters and bands, set-back windows, the top one open to the track behind a balcony, START lettered under it',
    building: {
      width: 112, depth: 94, height: 84, baseHeight: 6, door: 'none', plinth: 5, bands: true, pilasters: 112, felt: true,
      overhangFront: 8, overhangBack: 6, overhangLeft: 6, overhangRight: 6,
      openings: [
        way('left', 47, { head: 'pediment', jambs: true, step: true }),
        sashed('front', 56, 58, 34, 30, { sash: 'casement', across: 4, up: 1, head: 'keystone' }),
        sashed('right', 47, 36, 36, 28, { head: 'keystone' }), sashed('back', 56, 36, 36, 28, { head: 'keystone' }),
      ],
      upper: [
        {
          height: 84, pilasters: 112, lettering: [{ wall: 'front', text: 'START', at: 56, up: 65, height: 15 }],
          openings: [sashed('front', 56, 58, 28, 18, { sash: 'casement', across: 4, up: 1 }), ...['left', 'right', 'back'].map((w) => sashed(w, w === 'back' ? 56 : 47, 34, 34, 26, { head: 'keystone' }))],
        },
        { height: 72, balcony: 30, railing: true, open: true, waist: 26, panes: 3 },
      ],
      railingStyle: 'bars',
    },
  },
  {
    id: 'marshal-lookout',
    name: 'Corner marshal lookout',
    note: 'A marshal cabin high on its post at a corner, a tin roof, sector number 4, a ladder up',
    building: { kind: 'marshalpost', width: 108, depth: 83, deckHeight: 145, wallHeight: 26, roomHeight: 60, fall: 8, walls: 'boards', roof: 'tin', number: 4, braces: true, handrail: true, planks: true },
  },
  {
    id: 'press-gallery',
    name: 'Pit-lane press gallery',
    note: 'A long corrugated gallery on four braced legs over the pit lane, steel windows along the track, PRESS and RADIO lettered, rooflights in a felt roof, a staircase up the back',
    building: {
      width: 325, depth: 92, height: 78, baseHeight: 5, door: 'none', wallTexture: 'metal', plinth: 5, felt: true,
      overhangFront: 12, overhangBack: 4, overhangLeft: 4, overhangRight: 4, standType: 'legs', standHeight: 110, standSize: 14, standBraces: true,
      openings: [
        ...[81, 244].map((at) => steel('front', at, 130, 28, 32, 6, 2)),
        ...['left', 'right'].map((w) => steel(w, 46, 60, 28, 32, 4, 2)),
        { ...door('back', 280), leaf: 'six' }, steel('back', 120, 92, 28, 32, 6, 2), steel('back', 220, 46, 28, 32, 3, 2),
      ],
      rooflights: [60, 130, 210, 275].map((x) => ({ x, y: 46, width: 28, bars: 2, depth: 22 })),
      lettering: [{ wall: 'front', text: 'PRESS', at: 81, up: 18, height: 12 }, { wall: 'front', text: 'RADIO', at: 244, up: 18, height: 12 }],
      access: 'stairs', openStairs: true, accessWall: 'back', accessAt: 60, accessTo: 'base',
    },
  },
  {
    id: 'finish-bridge',
    name: 'Finish-line bridge',
    note: 'The timekeepers’ cabin on four legs over the track: FINISH along its front, bands of casement windows down both sides, rooflights in a felt roof, a ladder up an end',
    building: {
      kind: 'garage', width: 300, depth: 66, height: 70, baseHeight: 6, door: 'none', overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4, sign: 'fascia', signText: 'FINISH', signWidth: 110, signHeight: 13, standType: 'legs', standHeight: 139, standSize: 14, plinth: 4, quoins: true, corniceStyle: 'moulded', felt: true, access: 'ladder', accessWall: 'left', accessAt: 33, accessTo: 'base',
      openings: [
        { type: 'window', width: 65, height: 24, sill: 28, frame: true, across: 5, up: 1, wall: 'front', at: 75, sash: 'casement', ledge: true },
        { type: 'window', width: 65, height: 24, sill: 28, frame: true, across: 5, up: 1, wall: 'front', at: 225, sash: 'casement', ledge: true },
        { type: 'window', width: 65, height: 24, sill: 28, frame: true, across: 5, up: 1, wall: 'back', at: 75, sash: 'casement', ledge: true, lintel: true, head: 'keystone' },
        { type: 'window', width: 65, height: 24, sill: 28, frame: true, across: 5, up: 1, wall: 'back', at: 225, sash: 'casement', ledge: true, lintel: true, head: 'keystone' },
        { type: 'door', frame: true, wall: 'left', leaf: 'plain', lintel: true, head: 'keystone' },
        { type: 'window', width: 36, height: 24, sill: 28, frame: true, wall: 'right', ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
      ],
      rooflights: [{ x: 75, y: 33, width: 34, depth: 22, bars: 3 }, { x: 225, y: 33, width: 34, depth: 22, bars: 3 }],
    },
  },
  // Scaleform town and car buildings: begin
  {
    id: 'corner-shop',
    name: 'Corner shop',
    note: 'Shop windows under striped awnings on two sides of a dressed stone ground floor, the name over them; brick above with sash windows, corner stones and a dentil cornice under the parapet',
    building: {
      width: 262, depth: 212, height: 97, baseHeight: 6, door: 'none',
      wallTexture: 'ashlar', plinth: 6, felt: true, roof: 'flat', roofRailing: true, railingStyle: 'solid',
      quoins: true, bands: true, corniceStyle: 'dentils',
      sign: 'fascia', signWidth: 180, signHeight: 13, signText: 'CORNER STORES',
      openings: [
        { ...window('front', 94, 132, 56, 14, false), across: 4, up: 1, sash: 'shop', ledge: true, awning: 24 },
        { ...door('front', 206, false), width: 34, height: 74, leaf: 'glazed', step: true, lintel: true, head: 'keystone' },
        { ...window('right', 76, 98, 56, 14, false), across: 3, up: 1, sash: 'shop', ledge: true, awning: 24 },
        sashed('right', 166, 30, 46, 24, { head: 'keystone' }),
        { ...door('back', 52, false), width: 29, height: 66, leaf: 'six', step: true, lintel: true, head: 'keystone' },
        ...[131, 205].map((at) => sashed('back', at, 30, 46, 24, { head: 'keystone' })),
        ...[62, 150].map((at) => sashed('left', at, 30, 46, 24, { head: 'keystone' })),
      ],
      upper: [{
        height: 90, wallTexture: 'brick', cornice: 9,
        openings: [
          ...[42, 101, 161, 220].map((at) => sashed('front', at, 30, 48, 20, { head: 'keystone' })),
          ...[48, 106, 164].map((at) => sashed('right', at, 30, 48, 20, { head: 'keystone' })),
          ...[52, 131, 210].map((at) => sashed('back', at, 30, 44, 22, { head: 'bricks' })),
          ...[62, 150].map((at) => sashed('left', at, 30, 44, 22, { head: 'bricks' })),
        ],
      }],
      chimney: { x: 60, y: 160, width: 26, depth: 13, height: 26, brick: true, pots: 2 },
      extras: [
        { type: 'blade', wall: 'right', shape: 'round', at: 24, up: 112, reach: 18, height: 62, text: 'STORES' },
        { type: 'unit', kind: 'pipes', x: 190, y: 150 },
        { type: 'unit', kind: 'hatch', x: 130, y: 110 },
      ],
    },
  },
  {
    id: 'village-station',
    name: 'Village station',
    note: 'A long brick station on a plinth: tall arched windows with wedge stones over them, corner stones, its name over the door, a tiled gable with ridge tiles, a brick chimney and gutters',
    building: {
      width: 375, depth: 156, height: 103, baseHeight: 6, door: 'none',
      wallTexture: 'brick', plinth: 9, quoins: true, ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 35, roofTexture: 'tile',
      overhangFront: 8, overhangBack: 8, overhangLeft: 6, overhangRight: 6,
      openings: [
        ...[40, 88, 287, 335].map((at) => sashed('front', at, 28, 54, 20, { shape: 'arch', head: 'keystone' })),
        ...[136, 239].map((at) => ({ ...door('front', at, false), width: 30, height: 70, shape: 'arch', leaf: 'planks', step: true, lintel: true, head: 'keystone' })),
        sashed('front', 187.5, 44, 40, 26, { across: 4, sash: 'casement', head: 'keystone' }),
        ...[48, 108].flatMap((at) => ['left', 'right'].map((w) => sashed(w, at, 28, 54, 20, { shape: 'arch', head: 'keystone' }))),
        ...[45, 116, 187.5, 259, 330].map((at) => sashed('back', at, 28, 54, 20, { shape: 'arch', head: 'bricks' })),
      ],
      lettering: [{ wall: 'front', text: 'STATION', at: 187.5, up: 88, height: 9 }],
      chimney: { x: 281, y: 78, width: 28, depth: 13, height: 24, brick: true, pots: 3 },
      gutters: true, downpipes: 'left',
      props: [{ type: 'table', x: 40, y: -40, storey: -1 }],
    },
  },
  {
    id: 'canal-house',
    name: 'Canal house',
    note: 'A tall narrow brick house, its windows lower on every storey up to a stepped gable: sashes under wedge stones, stone bands and corner stones, a panelled door with a light over it, a chimney on the ridge',
    building: {
      width: 169, depth: 250, height: 100, baseHeight: 6, door: 'none',
      wallTexture: 'brick', plinth: 7, quoins: true, bands: true, ridgeTiles: true,
      roof: 'gable', ridge: 'depth', pitch: 45, roofTexture: 'tile',
      overhangFront: 0, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      gableFront: 'stepped', gableSteps: 4, gableStones: true,
      openings: [
        ...[36, 84.5].map((at) => sashed('front', at, 28, 56, 20, { up: 4, head: 'keystone' })),
        { ...door('front', 133, false), width: 28, height: 76, leaf: 'fanlight', step: true, lintel: true, head: 'hood' },
        ...[50, 125, 200].flatMap((at) => ['left', 'right'].map((w) => sashed(w, at, 28, 50, 22, { head: 'bricks' }))),
        ...[36, 84.5].map((at) => sashed('back', at, 28, 50, 22, { head: 'bricks' })),
        { ...door('back', 133, false), width: 28, height: 66, leaf: 'planks', step: true, lintel: true, head: 'bricks' },
      ],
      upper: [
        {
          height: 88, wallTexture: 'brick',
          openings: [
            ...[36, 84.5, 133].map((at) => sashed('front', at, 28, 54, 16, { up: 4, head: 'keystone' })),
            ...[36, 84.5, 133].map((at) => sashed('back', at, 28, 46, 20, { head: 'bricks' })),
            ...[50, 125, 200].flatMap((at) => ['left', 'right'].map((w) => sashed(w, at, 28, 46, 20, { head: 'bricks' }))),
          ],
        },
        {
          height: 80, wallTexture: 'brick',
          openings: [
            ...[36, 84.5, 133].map((at) => sashed('front', at, 28, 38, 15, { head: 'keystone' })),
            ...[36, 84.5, 133].map((at) => sashed('back', at, 28, 36, 18, { head: 'bricks' })),
            ...[50, 125, 200].flatMap((at) => ['left', 'right'].map((w) => sashed(w, at, 28, 36, 18, { head: 'bricks' }))),
          ],
        },
      ],
      chimney: { x: 84.5, y: 170, width: 26, depth: 14, height: 22, brick: true, pots: 2 },
    },
  },
  {
    id: 'engineering-works',
    name: 'Engineering works',
    note: 'An L-shaped works of ribbed metal on a brick foot under a sawtooth roof: rows of steel windows with small panes, a wide pair of plank doors',
    building: {
      kind: 'footprint', shape: 'custom', points: [[0, 0], [437.5, 0], [437.5, 137.5], [210, 137.5], [210, 312.5], [0, 312.5]], height: 131, baseHeight: 6, overhang: 4,
      wallTexture: 'metal', lowerTexture: 'brick', lowerHeight: 26, roofShape: 'sawtooth', teeth: 3, pitch: 20, roofTexture: 'metal',
      openings: [
        fine(shell('edge-1', 'door', 219, 81, 96, 0), { leaf: 'planks', lintel: true }),
        ...([['edge-1', 50], ['edge-1', 127], ['edge-1', 311], ['edge-1', 388], ['edge-2', 69], ['edge-3', 57], ['edge-3', 170.5], ['edge-4', 50], ['edge-4', 125], ['edge-5', 52.5], ['edge-5', 157.5], ['edge-6', 52], ['edge-6', 156], ['edge-6', 260.5]] as const).map(([w, at]) => fine(shell(w, 'window', at, 58, 52, 34, 5, 5), { sash: 'industrial', ledge: true, lintel: true })),
      ],
    },
  },
  {
    id: 'watchtower',
    name: 'Watchtower',
    note: 'A round stone tower of three storeys: a dressed foot, bands between the storeys, narrow arched windows under keystones and a tiled cone roof',
    building: {
      kind: 'footprint', shape: 'round', sides: 12, width: 187.5, depth: 187.5, height: 94, baseHeight: 6, overhang: 6, wallTexture: 'stone', lowerTexture: 'ashlar', lowerHeight: 18, roofShape: 'hip', pitch: 42, roofTexture: 'tile', ridgeTiles: true, bands: true, cornice: 'moulded',
      openings: [{ ...fine(shell('edge-1', 'door', 24, 22, 56, 0), { leaf: 'planks', lintel: true, head: 'keystone' }), shape: 'arch' }, ...[4, 7, 10].map((k) => ({ ...fine(shell('edge-' + k, 'window', 24, 12, 28, 34), { ledge: true, lintel: true, head: 'keystone' }), shape: 'arch' }))],
      upper: [87.5, 84.5].map((height, i) => ({ height, wallTexture: 'stone', openings: (i ? [1, 3, 5, 7, 9, 11] : [1, 4, 7, 10]).map((k) => ({ ...fine(shell('edge-' + k, 'window', 24, i ? 16 : 12, 32, 24), { ledge: true, lintel: true, head: 'keystone' }), shape: 'arch' })) })),
    },
  },
  {
    id: 'trackside-garage',
    name: 'Trackside garage',
    note: 'A corrugated workshop on a brick foot, its lean-to roof rising to the front: a roller door between steel windows of small panes, GARAGE over it, a side door and gutters',
    building: {
      width: 250, depth: 188, height: 119, baseHeight: 6,
      door: 'roller', doorWidth: 96, doorHeight: 82,
      wallTexture: 'metal', lowerTexture: 'brick', lowerHeight: 24,
      roof: 'slope', rises: 'front', pitch: 12, roofTexture: 'metal',
      overhangFront: 8, overhangBack: 6, overhangLeft: 4, overhangRight: 4,
      sign: 'fascia', signWidth: 150, signHeight: 17, signText: 'GARAGE',
      openings: [
        ...[41, 209].map((at) => steel('front', at, 46, 44, 32, 4, 4)),
        steel('right', 52, 56, 44, 32, 5, 4),
        { ...door('right', 140), width: 32, height: 70, leaf: 'glazed', step: true },
        ...[62, 188].map((at) => steel('back', at, 74, 34, 40, 6, 3)),
        ...[52, 136].map((at) => steel('left', at, 56, 44, 32, 5, 4)),
      ],
      gutters: true, downpipes: 'left',
    },
  },
  {
    id: 'research-habitat',
    name: 'Research habitat',
    note: 'An eight-sided habitat of metal panels under a panelled dome: ribs and rings up to a glazed lantern on top, portholes all round, a glazed door',
    building: {
      kind: 'footprint', shape: 'octagon', width: 181, depth: 181, height: 74, baseHeight: 6, overhang: 3, wallTexture: 'panels', lowerTexture: 'metal', lowerHeight: 14, roofShape: 'dome', domeRise: 64, domeStyle: 'panels', lantern: true,
      openings: [fine(shell('edge-1', 'door', 37.5, 30, 60, 0), { leaf: 'glazed' }), ...[2, 3, 4, 5, 6, 7, 8].map((k) => fine(shell('edge-' + k, 'window', 37.5, 34, 34, 26, 2, 2), { shape: 'round', frame: true }))],
    },
  },
  {
    id: 'timber-cottage',
    name: 'Timber cottage',
    note: 'A planked cottage on a stone foot: casements of small panes between shutters, a planked door under a hood, two dormers in a steep shingled roof, and a brick chimney at its end',
    building: {
      width: 219, depth: 156, height: 84, baseHeight: 6, door: 'none',
      wallTexture: 'planks', lowerTexture: 'stone', lowerHeight: 16, ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 45, roofTexture: 'shingle',
      overhangFront: 8, overhangBack: 8, overhangLeft: 6, overhangRight: 6,
      openings: [
        ...[45, 174].map((at) => ({ ...window('front', at, 30, 34, 28, false), across: 4, up: 3, sash: 'casement', ledge: true, shutters: true })),
        { ...door('front', 109.5, false), width: 30, height: 62, leaf: 'planks', step: true, lintel: true, head: 'hood' },
        ...['left', 'right'].map((w) => ({ ...window(w, 78, 36, 34, 28, false), across: 4, up: 3, sash: 'casement', ledge: true, shutters: true })),
        ...[50, 169].map((at) => ({ ...window('back', at, 30, 34, 28, false), across: 4, up: 3, sash: 'casement', ledge: true, shutters: true })),
        { ...door('back', 109.5, false), width: 28, height: 60, leaf: 'glazed', step: true },
      ],
      dormers: [60, 159].map((x) => ({ x, y: 16, width: 28, height: 20, sash: 'casement' })),
      chimney: { x: 26, y: 100, width: 16, depth: 24, height: 25, brick: true, pots: 2 },
    },
  },
  {
    id: 'townhouse',
    name: 'Terraced townhouse',
    note: 'Three storeys of brick over a dressed stone ground floor: sash windows set back in the walls, a panelled door under a pediment, corner stones, a dentil cornice, two dormers and a brick chimney',
    building: {
      width: 181, depth: 172, height: 100, baseHeight: 6, door: 'none',
      wallTexture: 'ashlar', plinth: 6,
      quoins: true, bands: true, corniceStyle: 'dentils', ridgeTiles: true,
      roof: 'mansard', pitch: 30, lowerPitch: 70, roofTexture: 'shingle',
      overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0,
      openings: [
        sashed('front', 36, 33, 46, 27, { head: 'keystone' }),
        sashed('front', 88, 33, 46, 27, { head: 'keystone' }),
        { ...door('front', 144, false), width: 30, height: 76, leaf: 'fanlight', step: true, lintel: true, head: 'pediment', jambs: true },
        ...[36, 90.5, 145].map((at) => sashed('back', at, 33, 46, 27)),
        ...['left', 'right'].map((w) => sashed(w, 86, 33, 46, 27)),
      ],
      upper: [
        {
          height: 90.5, wallTexture: 'brick',
          openings: [
            sashed('front', 36, 33, 50, 20, { head: 'hood', frame: true }),
            sashed('front', 90.5, 33, 50, 20, { head: 'pediment', frame: true }),
            sashed('front', 145, 33, 50, 20, { head: 'hood', frame: true }),
            ...[36, 90.5, 145].map((at) => sashed('back', at, 33, 46, 24, { head: 'bricks' })),
            ...['left', 'right'].map((w) => sashed(w, 86, 33, 46, 24, { head: 'bricks' })),
          ],
        },
        {
          height: 84.5, wallTexture: 'brick', cornice: 9,
          openings: [
            ...[36, 90.5, 145].flatMap((at) => ['front', 'back'].map((w) => sashed(w, at, 33, 38, 20, { head: 'bricks' }))),
            ...['left', 'right'].map((w) => sashed(w, 86, 33, 38, 20, { head: 'bricks' })),
          ],
        },
      ],
      dormers: [52, 129].map((x) => ({ x, y: 9, width: 30, height: 22, sash: 'sash' })),
      chimney: { x: 90.5, y: 128, width: 30, depth: 14, height: 24, brick: true, pots: 3 },
    },
  },
  {
    id: 'drag-timing-booth',
    name: 'Drag strip timing booth',
    note: 'The timing booth at a drag strip start: a steel window band to the lanes, a rooflight in a felt roof, DRAG TIMING along its front',
    building: {
      kind: 'garage', width: 108, depth: 83, height: 82.5, baseHeight: 6, door: 'none', overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5, wallTexture: 'metal', sign: 'fascia', signText: 'DRAG TIMING', signWidth: 79, signHeight: 11, plinth: 5, corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'window', width: 79, height: 31, sill: 31, frame: true, across: 6, up: 3, wall: 'front', at: 53, sash: 'industrial' },
        { type: 'window', width: 59, height: 31, sill: 31, frame: true, across: 5, up: 3, wall: 'left', sash: 'industrial' },
        { type: 'door', width: 27, height: 64, frame: true, step: true, wall: 'right', at: 45, leaf: 'plain' },
        { type: 'window', width: 37, height: 24, sill: 37.5, frame: true, across: 3, wall: 'back', at: 38, sash: 'industrial' },
      ],
      rooflights: [{ x: 54, y: 44, width: 34, depth: 24, bars: 3 }],
    },
  },
  {
    id: 'hillclimb-lodge',
    name: 'Hillclimb start lodge',
    note: 'A planked start lodge with corner posts under a shingled gable with ridge tiles, a brick chimney, gutters, HILLCLIMB over its windows',
    building: {
      kind: 'garage', width: 137, depth: 102, height: 82, baseHeight: 6, door: 'none', roof: 'gable', pitch: 36, chimney: { x: 108, y: 51, width: 16, depth: 13, height: 16, brick: true, pots: 2 }, gutters: true, downpipes: 'left', ridge: 'width', overhangFront: 8, overhangBack: 8, overhangLeft: 8, overhangRight: 8, wallTexture: 'planks', roofTexture: 'shingle', sign: 'fascia', signText: 'HILLCLIMB', signWidth: 72.5, signHeight: 10, plinth: 5, pilasters: 137, corniceStyle: 'moulded', ridgeTiles: true,
      openings: [
        { type: 'window', width: 81, height: 29.5, sill: 31, frame: true, across: 3, up: 1, wall: 'front', at: 57.5, ledge: true, sash: 'shop' },
        { type: 'window', width: 64, height: 31, sill: 31, frame: true, up: 1, wall: 'left', at: 49, ledge: true, sash: 'shop' },
        { type: 'door', height: 64, frame: true, step: true, wall: 'right', leaf: 'planks' },
        { type: 'window', width: 38, height: 27, sill: 37.5, frame: true, up: 1, wall: 'back', at: 56, ledge: true, sash: 'casement' },
      ],
    },
  },
  {
    id: 'crash-test-hall',
    name: 'Vehicle impact laboratory',
    note: 'A long concrete hall with corner stones under a lean-to roof with rooflights, a wide door for the cars, a viewing window, a door under a flat porch, a lean-to workshop at the end, IMPACT on its front',
    building: {
      kind: 'garage', width: 380, depth: 170.5, height: 125, baseHeight: 6, door: 'none', roof: 'slope', pitch: 10, gutters: true, downpipes: 'left', rises: 'front', overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5, wallTexture: 'block', roofTexture: 'seam', sign: 'fascia', signText: 'IMPACT', signWidth: 83.5, signHeight: 12, plinth: 7, quoins: true, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 100.5, height: 86, wall: 'left', at: 68, lintel: true, head: 'keystone' },
        { type: 'door', width: 29.5, height: 65.5, frame: true, wall: 'front', at: 46, leaf: 'plain' },
        { type: 'window', width: 152, height: 47, sill: 28, frame: true, across: 4, up: 1, wall: 'front', at: 288.5, sash: 'shop', ledge: true, lintel: true, head: 'keystone' },
        { type: 'window', width: 50.5, height: 42, sill: 29, frame: true, up: 1, wall: 'right', at: 51, ledge: true, lintel: true, sash: 'sash', head: 'keystone' },
        { type: 'window', width: 75, height: 30.5, sill: 57, frame: true, across: 3, up: 1, wall: 'back', at: 115.5, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
        { type: 'window', width: 75, height: 30.5, sill: 57, frame: true, across: 3, up: 1, wall: 'back', at: 269, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
      ],
      rooflights: [{ x: 60, y: 85, width: 44, depth: 44, bars: 4 }, { x: 150, y: 85, width: 44, depth: 44, bars: 4 }, { x: 235, y: 85, width: 44, depth: 44, bars: 4 }, { x: 325, y: 85, width: 44, depth: 44, bars: 4 }],
      props: [{ type: 'impact-block', x: 330, y: 70, rotation: 90 }],
      extras: [
        { type: 'porch', wall: 'front', roof: 'flat', at: 46, width: 52, reach: 30, height: 78 },
        { type: 'annex', wall: 'right', roof: 'lean', opening: 'shutter', at: 125, width: 80, depth: 54, height: 80 },
      ],
    },
  },
  {
    id: 'paint-body-shop',
    name: 'Paint and body shop',
    note: 'A workshop of metal panels behind a curved front with COLOUR on it, a wide open bay for the cars, a small flat-roofed office at the side, extractors, a duct and rooflights on the roof',
    building: {
      kind: 'garage', width: 272, depth: 220.5, height: 119, baseHeight: 6, door: 'none', overhangFront: 0, overhangBack: 5, overhangLeft: 5, overhangRight: 5, plinth: 6, wallTexture: 'panels', corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'door', width: 109, height: 91, wall: 'front', at: 90 },
        { type: 'door', width: 27, height: 67, frame: true, step: true, wall: 'front', at: 204, leaf: 'plain', lintel: true, head: 'pediment', jambs: true },
        { type: 'window', width: 31, height: 35, sill: 33, frame: true, across: 1, up: 1, wall: 'front', at: 245, sash: 'sash' },
        { type: 'window', width: 72.5, height: 35, sill: 32, frame: true, up: 1, wall: 'right', at: 99, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
        { type: 'window', width: 90, height: 30.5, sill: 55.5, frame: true, across: 3, up: 1, wall: 'left', at: 97, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
      ],
      rooflights: [{ x: 60, y: 60, width: 44, depth: 34, bars: 4 }, { x: 212, y: 60, width: 44, depth: 34, bars: 4 }, { x: 60, y: 160, width: 44, depth: 34, bars: 4 }, { x: 212, y: 160, width: 44, depth: 34, bars: 4 }],
      props: [{ type: 'spray-arch', x: 60, y: 130 }, { type: 'workbench', x: 231, y: 69, rotation: 90 }],
      extras: [
        { type: 'front', shape: 'curve', face: 'sign', rise: 34, text: 'COLOUR' },
        { type: 'annex', wall: 'right', roof: 'flat', opening: 'door', at: 180, width: 66, depth: 48, height: 74 },
        { type: 'unit', kind: 'fan', x: 136, y: 60 },
        { type: 'unit', kind: 'fan', x: 136, y: 90 },
        { type: 'unit', kind: 'duct', x: 136, y: 160 },
      ],
    },
  },
  {
    id: 'car-assembly-hall',
    name: 'Car assembly hall',
    note: 'A hall of metal panels under a three-tooth sawtooth roof with rooflights, open at both ends for the line, big steel windows, an office built on behind, BODY WORKS on its front',
    building: {
      kind: 'garage', width: 392, depth: 195.5, height: 155.5, baseHeight: 6, door: 'none', roof: 'sawtooth', pitch: 20, overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5, wallTexture: 'panels', roofTexture: 'seam', sign: 'fascia', signText: 'BODY WORKS', signWidth: 98, signHeight: 13, plinth: 7, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 109, height: 131, wall: 'right', at: 98 },
        { type: 'door', width: 109, height: 127, wall: 'left', at: 98 },
        { type: 'window', width: 96, height: 69, sill: 21.5, frame: true, across: 6, up: 5, wall: 'front', at: 62.5, sash: 'industrial' },
        { type: 'window', width: 96, height: 69, sill: 21.5, frame: true, across: 6, up: 5, wall: 'front', at: 184, sash: 'industrial' },
        { type: 'window', width: 96, height: 69, sill: 21.5, frame: true, across: 6, up: 5, wall: 'front', at: 309.5, sash: 'industrial' },
        { type: 'door', width: 30.5, height: 68.5, frame: true, step: true, wall: 'back', at: 39, leaf: 'plain' },
        { type: 'window', width: 90.5, height: 41, sill: 41, frame: true, across: 6, up: 4, wall: 'back', at: 145, sash: 'industrial' },
        { type: 'window', width: 90.5, height: 41, sill: 41, frame: true, across: 6, up: 4, wall: 'back', at: 278.5, sash: 'industrial' },
      ],
      rooflights: [{ x: 80, y: 35, width: 60, depth: 24, bars: 4 }, { x: 312, y: 35, width: 60, depth: 24, bars: 4 }, { x: 80, y: 98, width: 60, depth: 24, bars: 4 }, { x: 312, y: 98, width: 60, depth: 24, bars: 4 }, { x: 80, y: 162, width: 60, depth: 24, bars: 4 }, { x: 312, y: 162, width: 60, depth: 24, bars: 4 }],
      props: [{ type: 'monorail', x: 150, y: 110 }],
      extras: [
        { type: 'annex', wall: 'back', roof: 'flat', opening: 'door', at: 358, width: 56, depth: 50, height: 80 },
      ],
    },
  },
  {
    id: 'drive-in-box-office',
    name: 'Drive-in box office',
    note: 'The box office of a drive-in cinema in glazed tiles behind a round-topped front with DRIVE IN on it, a ticket window under a striped awning, an arrow sign at the side, projection ports at the back',
    building: {
      kind: 'garage', width: 119, depth: 97, height: 82, baseHeight: 6, door: 'none', overhangFront: 0, overhangBack: 4, overhangLeft: 4, overhangRight: 4, plinth: 5, wallTexture: 'glazed', corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'door', width: 26, height: 62.5, frame: true, step: true, wall: 'front', at: 28.5, leaf: 'six' },
        { type: 'window', width: 41, height: 24, sill: 34.5, frame: true, up: 1, wall: 'front', at: 79.5, awning: 12, ledge: true, sash: 'casement' },
        { type: 'window', width: 34.5, height: 24, sill: 37, frame: true, across: 1, up: 1, wall: 'right', at: 50.5, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
        { type: 'window', width: 18, height: 13.5, sill: 49, wall: 'back', at: 37, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
        { type: 'window', width: 18, height: 13.5, sill: 49, wall: 'back', at: 82, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
      ],
      extras: [
        { type: 'front', shape: 'arch', face: 'sign', rise: 34, text: 'DRIVE IN' },
        { type: 'blade', wall: 'right', shape: 'arrow', at: 14, up: 18, reach: 17, height: 58, text: 'FILMS' },
        { type: 'unit', kind: 'cooler', x: 80, y: 62 },
      ],
    },
  },
  {
    id: 'motor-court',
    name: 'Motor court',
    note: 'Three guest rooms in a row, each with its door, step and number and a window under a striped awning, a moulded cornice, a felt roof with rooflights',
    building: {
      kind: 'garage', depth: 134, height: 90, baseHeight: 6, door: 'none', overhangFront: 8, overhangBack: 4, overhangLeft: 4, overhangRight: 4, plinth: 5, cornice: 5, quoins: true, corniceStyle: 'moulded', felt: true, rooms: { along: 'width', sizes: [94, 94, 93] },
      openings: [
        { type: 'door', width: 27, height: 65, frame: true, step: true, wall: 'front', at: 27, leaf: 'six' },
        { type: 'door', width: 27, height: 65, frame: true, step: true, wall: 'front', at: 121, leaf: 'six' },
        { type: 'door', width: 27, height: 65, frame: true, step: true, wall: 'front', at: 211, leaf: 'six' },
        { type: 'window', width: 28, height: 31.5, sill: 27, frame: true, up: 1, wall: 'front', at: 68, awning: 12, ledge: true, sash: 'sash' },
        { type: 'window', width: 28, height: 31.5, sill: 27, frame: true, up: 1, wall: 'front', at: 162, awning: 12, ledge: true, sash: 'sash' },
        { type: 'window', width: 28, height: 31.5, sill: 27, frame: true, up: 1, wall: 'front', at: 253, awning: 12, ledge: true, sash: 'sash' },
        { type: 'window', width: 32, height: 24.5, sill: 41, frame: true, across: 1, up: 1, wall: 'back', at: 47, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
        { type: 'window', width: 32, height: 24.5, sill: 41, frame: true, across: 1, up: 1, wall: 'back', ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
        { type: 'window', width: 32, height: 24.5, sill: 41, frame: true, across: 1, up: 1, wall: 'back', at: 234, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
      ],
      rooflights: [{ x: 47, y: 90, width: 26, depth: 26, bars: 2 }, { x: 140, y: 90, width: 26, depth: 26, bars: 2 }, { x: 234, y: 90, width: 26, depth: 26, bars: 2 }],
      lettering: [{ wall: 'front', text: '01', at: 27, up: 76.5, height: 7 }, { wall: 'front', text: '02', at: 121, up: 76.5, height: 7 }, { wall: 'front', text: '03', at: 211, up: 76.5, height: 7 }],
      extras: [
        { type: 'blade', wall: 'right', shape: 'arrow', at: 14, up: 16, reach: 18, height: 60, text: 'MOTEL' },
      ],
    },
  },
  {
    id: 'toll-booth',
    name: 'Toll booth',
    note: 'A small toll booth of metal panels, steel windows to both lanes, a flat-roofed porch on posts at the side, a cooling unit and a rooflight on its roof, a door with a step at the back',
    building: {
      kind: 'garage', width: 60, depth: 90.5, height: 76.5, baseHeight: 6, door: 'none', overhangFront: 6, overhangBack: 6, overhangLeft: 6, overhangRight: 6, wallTexture: 'panels', plinth: 5, corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'window', width: 30, height: 32, sill: 29, frame: true, across: 3, up: 3, wall: 'front', sash: 'industrial' },
        { type: 'door', width: 26, height: 62, frame: true, step: true, wall: 'back', leaf: 'plain' },
        { type: 'window', width: 58.5, height: 31, sill: 29, frame: true, across: 5, up: 3, wall: 'right', at: 47, sash: 'industrial' },
        { type: 'window', width: 58.5, height: 31, sill: 29, frame: true, across: 5, up: 3, wall: 'left', at: 47, sash: 'industrial' },
      ],
      rooflights: [{ x: 30, y: 45, width: 24, depth: 28, bars: 2 }],
      extras: [
        { type: 'porch', wall: 'right', roof: 'flat', at: 45, width: 78, reach: 42, height: 72 },
        { type: 'unit', kind: 'cooler', x: 30, y: 74 },
      ],
    },
  },
  {
    id: 'auto-parts-store',
    name: 'Auto parts store',
    note: 'A brick store behind a stepped front with AUTO PARTS on it: a glazed door between two shop windows under striped awnings, a lean-to store with a roller shutter at the side, a loading bay at the back',
    building: {
      kind: 'garage', width: 194, depth: 170.5, height: 110, baseHeight: 6, door: 'none', overhangFront: 0, plinth: 5, wallTexture: 'brick', quoins: true, felt: true,
      openings: [
        { type: 'door', width: 30.5, height: 65.5, frame: true, step: true, wall: 'front', at: 95, leaf: 'glazed', lintel: true, head: 'keystone' },
        { type: 'window', width: 55.5, height: 47, sill: 19, frame: true, across: 3, wall: 'front', at: 40.5, sash: 'shop', awning: 18, ledge: true },
        { type: 'window', width: 55.5, height: 47, sill: 19, frame: true, across: 3, wall: 'front', at: 151, sash: 'shop', awning: 18, ledge: true },
        { type: 'window', width: 70.5, height: 34.5, sill: 34.5, frame: true, up: 1, wall: 'left', at: 78.5, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
        { type: 'window', width: 43, height: 29.5, sill: 42, frame: true, across: 1, up: 1, wall: 'right', at: 58, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
        { type: 'door', width: 27, height: 63, frame: true, step: true, wall: 'back', at: 162, leaf: 'plain', lintel: true, head: 'keystone' },
        { type: 'door', width: 86, height: 81.5, wall: 'back', at: 79, lintel: true, head: 'keystone' },
      ],
      rooflights: [{ x: 50, y: 85, width: 34, depth: 34, bars: 3 }, { x: 148, y: 85, width: 34, depth: 34, bars: 3 }],
      props: [{ type: 'counter', x: 156, y: 44, rotation: 90 }, { type: 'tyre-stack', x: 12, y: 106 }],
      extras: [
        { type: 'front', shape: 'step', face: 'wall', rise: 30, text: 'AUTO PARTS' },
        { type: 'annex', wall: 'left', roof: 'lean', opening: 'shutter', at: 139.5, width: 40, depth: 46, height: 72 },
        { type: 'unit', kind: 'cooler', x: 98, y: 70 },
        { type: 'unit', kind: 'pipes', x: 98, y: 120 },
      ],
    },
  },
  {
    id: 'auction-hall',
    name: 'Classic car auction hall',
    note: 'A plastered hall under a barrel vault, an arched front with MOTOR AUCTION on it: tall arched windows, a glazed door under a porch on posts, wide doors at the sides for the cars',
    building: {
      kind: 'garage', width: 356, depth: 175, height: 137.5, baseHeight: 6, door: 'none', roof: 'vault', rise: 33, ridge: 'width', overhangFront: 0, overhangBack: 4, overhangLeft: 5, overhangRight: 5, roofTexture: 'metal', plinth: 7, quoins: true, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 100.5, height: 95.5, wall: 'left', lintel: true, head: 'keystone' },
        { type: 'door', width: 100.5, height: 95.5, wall: 'right', lintel: true, head: 'keystone' },
        { type: 'window', width: 48, height: 56, sill: 21, across: 4, up: 4, wall: 'front', at: 50, shape: 'arch', sash: 'sash', head: 'keystone', ledge: true, lintel: true },
        { type: 'window', width: 48, height: 56, sill: 21, across: 4, up: 4, wall: 'front', at: 114, shape: 'arch', sash: 'sash', head: 'keystone', ledge: true, lintel: true },
        { type: 'window', width: 48, height: 56, sill: 21, across: 4, up: 4, wall: 'front', at: 242, shape: 'arch', sash: 'sash', head: 'keystone', ledge: true, lintel: true },
        { type: 'window', width: 48, height: 56, sill: 21, across: 4, up: 4, wall: 'front', at: 306, shape: 'arch', sash: 'sash', head: 'keystone', ledge: true, lintel: true },
        { type: 'door', width: 44.5, height: 77, frame: true, wall: 'front', leaf: 'glazed' },
        { type: 'door', width: 29, height: 62.5, frame: true, step: true, wall: 'back', at: 64, leaf: 'plain', lintel: true, head: 'keystone' },
        { type: 'window', width: 99.5, height: 29, sill: 79, frame: true, across: 3, up: 1, wall: 'back', at: 185, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
      ],
      props: [{ type: 'podium', x: 140.5, y: 112.5 }],
      extras: [
        { type: 'front', shape: 'arch', face: 'wall', rise: 34, text: 'MOTOR AUCTION' },
        { type: 'porch', wall: 'front', roof: 'flat', at: 178, width: 66, reach: 34, height: 92 },
      ],
    },
  },
  {
    id: 'salvage-yard',
    name: 'Auto salvage shed',
    note: 'A shed of weathered boards under a lean-to roof with rooflights, a wide open bay, AUTO SALVAGE over it, a lean-to store behind, a gantry crane, a workbench and tyres',
    building: {
      kind: 'garage', width: 173.5, depth: 140.5, height: 110, baseHeight: 6, door: 'none', roof: 'slope', pitch: 14, gutters: true, downpipes: 'left', rises: 'front', overhangFront: 6, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'weathered', roofTexture: 'metal', sign: 'fascia', signText: 'AUTO SALVAGE', signWidth: 115, signHeight: 12, plinth: 5, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 103, height: 81, wall: 'front', at: 81.5 },
        { type: 'window', width: 48.5, height: 29.5, sill: 40, frame: true, across: 4, up: 3, wall: 'right', at: 71.5, sash: 'industrial' },
        { type: 'door', width: 29, height: 62.5, frame: true, step: true, wall: 'back', at: 41.5, leaf: 'plain' },
      ],
      rooflights: [{ x: 45, y: 70, width: 28, depth: 40, bars: 2 }, { x: 128, y: 70, width: 28, depth: 40, bars: 2 }],
      props: [{ type: 'gantry-crane', x: 60, y: 70 }, { type: 'workbench', x: 62.5, y: 112.5 }, { type: 'tyre-stack', x: -40, y: 10, storey: -1 }, { type: 'drum', x: -40, y: 60, storey: -1 }],
      extras: [
        { type: 'annex', wall: 'back', roof: 'lean', opening: 'shutter', at: 112, width: 90, depth: 50, height: 66 },
        { type: 'blade', wall: 'right', shape: 'square', at: 14, up: 26, reach: 17, height: 58, text: 'SCRAP' },
      ],
    },
  },
  {
    id: 'hot-rod-shop',
    name: 'Hot rod shop',
    note: 'A brick workshop with a gable roof hidden behind a tall stepped front, SPEED SHOP painted on it, its whole front open, a lean-to office at the side, a brick chimney, a tool chest and a workbench inside',
    building: {
      kind: 'garage', width: 209.5, depth: 185, height: 107, baseHeight: 6, door: 'none', roof: 'gable', pitch: 20, chimney: { x: 78, y: 165, width: 16, depth: 14, height: 14, brick: true, pots: 2 }, gutters: true, downpipes: 'right', overhangFront: 0, overhangBack: 5, overhangLeft: 4, overhangRight: 4, wallTexture: 'brick', roofTexture: 'seam', plinth: 5, quoins: true, corniceStyle: 'moulded', ridgeTiles: true,
      openings: [
        { type: 'door', width: 175, height: 79.5, wall: 'front', at: 105, lintel: true, head: 'bricks' },
        { type: 'window', width: 63, height: 36, sill: 34.5, up: 1, wall: 'right', at: 96, ledge: true, lintel: true, sash: 'shop', head: 'bricks' },
        { type: 'window', width: 63, height: 36, sill: 34.5, up: 1, wall: 'left', at: 89, ledge: true, lintel: true, sash: 'shop', head: 'bricks' },
        { type: 'door', width: 29, height: 62.5, frame: true, step: true, wall: 'back', at: 42, leaf: 'planks', lintel: true, head: 'bricks' },
      ],
      rooflights: [{ x: 50, y: 60, width: 30, depth: 34, bars: 2 }, { x: 160, y: 60, width: 30, depth: 34, bars: 2 }, { x: 50, y: 130, width: 30, depth: 34, bars: 2 }, { x: 160, y: 130, width: 30, depth: 34, bars: 2 }],
      props: [{ type: 'tool-chest', x: 12, y: 115.5, rotation: 90 }, { type: 'workbench', x: 112.5, y: 156 }],
      extras: [
        { type: 'front', shape: 'step', face: 'sign', rise: 48, text: 'SPEED SHOP' },
        { type: 'annex', wall: 'left', roof: 'lean', opening: 'door', at: 29, width: 46, depth: 44, height: 72 },
      ],
    },
  },
  {
    id: 'car-wash',
    name: 'Drive-through car wash',
    note: 'A long hall in glazed tiles open at both ends for the cars, a pointed front with WASH on it, bands of panes along it, water tanks and rooflights on the roof, a pump house behind',
    building: {
      kind: 'garage', width: 350, depth: 175, height: 117, baseHeight: 6, door: 'none', overhangFront: 0, overhangBack: 5, overhangLeft: 5, overhangRight: 5, plinth: 6, wallTexture: 'glazed', corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'door', width: 118, height: 98.5, wall: 'right', lintel: true, head: 'keystone' },
        { type: 'door', width: 118, height: 98.5, wall: 'left', lintel: true, head: 'keystone' },
        { type: 'window', width: 51.5, height: 34.5, sill: 35.5, frame: true, across: 4, up: 3, wall: 'front', at: 52.5, sash: 'industrial', ledge: true, lintel: true, head: 'keystone' },
        { type: 'window', width: 51.5, height: 34.5, sill: 35.5, frame: true, across: 4, up: 3, wall: 'front', at: 122.5, sash: 'industrial', ledge: true, lintel: true, head: 'keystone' },
        { type: 'window', width: 51.5, height: 34.5, sill: 35.5, frame: true, across: 4, up: 3, wall: 'front', at: 227.5, sash: 'industrial', ledge: true, lintel: true, head: 'keystone' },
        { type: 'window', width: 51.5, height: 34.5, sill: 35.5, frame: true, across: 4, up: 3, wall: 'front', at: 297.5, sash: 'industrial', ledge: true, lintel: true, head: 'keystone' },
        { type: 'door', width: 27, height: 64.5, frame: true, step: true, wall: 'back', at: 234.5, leaf: 'plain', lintel: true, head: 'keystone' },
        { type: 'window', width: 51.5, height: 22.5, sill: 54.5, frame: true, across: 1, up: 1, wall: 'back', at: 311.5, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
        { type: 'window', width: 51.5, height: 22.5, sill: 54.5, frame: true, across: 1, up: 1, wall: 'back', at: 70, ledge: true, lintel: true, sash: 'casement', head: 'keystone' },
      ],
      rooflights: [{ x: 60, y: 60, width: 50, depth: 26, bars: 4 }, { x: 175, y: 60, width: 50, depth: 26, bars: 4 }, { x: 290, y: 60, width: 50, depth: 26, bars: 4 }, { x: 60, y: 118, width: 50, depth: 26, bars: 4 }, { x: 175, y: 118, width: 50, depth: 26, bars: 4 }, { x: 290, y: 118, width: 50, depth: 26, bars: 4 }],
      props: [{ type: 'wash-gantry', x: 150, y: 67, rotation: 90 }, { type: 'wash-gantry', x: 200, y: 67, rotation: 90 }],
      extras: [
        { type: 'front', shape: 'peak', face: 'sign', rise: 40, text: 'WASH' },
        { type: 'annex', wall: 'back', roof: 'flat', opening: 'shutter', at: 152, width: 84, depth: 46, height: 76 },
        { type: 'unit', kind: 'tank', x: 117, y: 148 },
        { type: 'unit', kind: 'tank', x: 233, y: 148 },
        { type: 'unit', kind: 'pipes', x: 117, y: 60 },
      ],
    },
  },
  {
    id: 'transporter-depot',
    name: 'Car transporter depot',
    note: 'A long depot of metal panels behind a stepped front with AUTO on it, open at both ends for the transporters, an office built on in front, an upper loading door, cooling units and rooflights on the roof',
    building: {
      kind: 'garage', width: 450, depth: 225, height: 139, baseHeight: 6, door: 'none', overhangFront: 0, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'panels', plinth: 7, corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'door', width: 108, height: 108, wall: 'right', at: 128 },
        { type: 'door', width: 108, height: 108, wall: 'left', at: 97 },
        { type: 'window', width: 58, height: 32, sill: 47, frame: true, across: 5, up: 3, wall: 'back', at: 81, sash: 'industrial' },
        { type: 'window', width: 58, height: 32, sill: 47, frame: true, across: 5, up: 3, wall: 'back', at: 202.5, sash: 'industrial' },
        { type: 'window', width: 58, height: 32, sill: 47, frame: true, across: 5, up: 3, wall: 'back', at: 324, sash: 'industrial' },
        { type: 'door', width: 29.5, height: 66, frame: true, step: true, wall: 'front', at: 58.5, leaf: 'plain' },
        { type: 'window', width: 75, height: 45.5, sill: 76.5, across: 6, up: 5, wall: 'front', at: 319.5, sash: 'industrial' },
        { type: 'window', width: 43, height: 26.5, sill: 46, frame: true, across: 4, up: 3, wall: 'front', at: 157.5, sash: 'industrial' },
        { type: 'window', width: 43, height: 26.5, sill: 46, frame: true, across: 4, up: 3, wall: 'front', at: 405, sash: 'industrial' },
      ],
      rooflights: [{ x: 75, y: 65, width: 60, depth: 34, bars: 4 }, { x: 225, y: 65, width: 60, depth: 34, bars: 4 }, { x: 375, y: 65, width: 60, depth: 34, bars: 4 }, { x: 75, y: 160, width: 60, depth: 34, bars: 4 }, { x: 225, y: 160, width: 60, depth: 34, bars: 4 }, { x: 375, y: 160, width: 60, depth: 34, bars: 4 }],
      extras: [
        { type: 'front', shape: 'step', face: 'sign', rise: 36, text: 'AUTO' },
        { type: 'annex', wall: 'front', roof: 'flat', opening: 'window', at: 230, width: 84, depth: 50, height: 78 },
        { type: 'unit', kind: 'cooler', x: 150, y: 65 },
        { type: 'unit', kind: 'cooler', x: 300, y: 65 },
        { type: 'unit', kind: 'duct', x: 150, y: 160 },
      ],
    },
  },
  {
    id: 'weighbridge-office',
    name: 'Scrutineering weighbridge office',
    note: 'The office beside a weighbridge: concrete blocks with corner stones, a wide window to the scales, a door with a step at the side, a lean-to roof with a gutter',
    building: {
      kind: 'garage', width: 137.5, depth: 90.5, height: 89, baseHeight: 6, door: 'none', roof: 'slope', pitch: 10, gutters: true, rises: 'front', overhangFront: 8, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'block', roofTexture: 'seam', plinth: 5, quoins: true, corniceStyle: 'moulded',
      openings: [
        { type: 'window', width: 92, height: 35.5, sill: 30.5, frame: true, across: 6, up: 1, wall: 'front', at: 69, sash: 'casement', ledge: true, lintel: true, head: 'keystone' },
        { type: 'window', width: 43, height: 29.5, sill: 33, frame: true, across: 1, up: 1, wall: 'right', at: 50, sash: 'casement', ledge: true, lintel: true, head: 'keystone' },
        { type: 'door', width: 29, height: 65, frame: true, step: true, wall: 'left', at: 47, leaf: 'plain', lintel: true, head: 'keystone' },
        { type: 'window', width: 51.5, height: 25.5, sill: 43, frame: true, up: 1, wall: 'back', at: 75.5, sash: 'casement', ledge: true, lintel: true, head: 'keystone' },
      ],
      props: [{ type: 'pit-board', x: 115.5, y: -30, storey: -1 }],
    },
  },
  {
    id: 'motor-showroom',
    name: 'Streamline motor showroom',
    note: 'A plastered showroom with its front corner curved: tall set-back glazing in slim bars all round it, a deep moulded cornice, a felt roof, a wide door at the back for the cars',
    building: {
      kind: 'footprint', shape: 'custom', points: [[0, 0], [270.5, 0], [304, 9], [328.5, 33.5], [337.5, 67], [337.5, 191], [0, 191]], height: 116, baseHeight: 6, overhang: 9, lowerTexture: 'glazed', lowerHeight: 11, cornice: 'moulded', felt: true,
      openings: [
        fine(shell('edge-1', 'door', 32.5, 30, 74, 0), { leaf: 'glazed', lintel: true, head: 'hood', jambs: true }),
        fine(shell('edge-1', 'window', 97.5, 62.5, 72, 14, 3, 3), { sash: 'shop', ledge: true }), fine(shell('edge-1', 'window', 197.5, 112.5, 72, 14, 5, 3), { sash: 'shop', ledge: true }),
        ...[2, 3, 4].map((k) => fine(shell('edge-' + k, 'window', 17.5, 14, 72, 14, 1, 3), { sash: 'shop' })),
        fine(shell('edge-5', 'window', 61, 93.5, 72, 14, 4, 3), { sash: 'shop', ledge: true }),
        fine(shell('edge-6', 'door', 84.5, 101.5, 79.5, 0), { lintel: true }),
        fine(shell('edge-6', 'window', 236, 65.5, 30, 47, 4, 2), { sash: 'industrial', ledge: true, lintel: true }), fine(shell('edge-7', 'window', 88, 66, 42, 34, 4, 3), { sash: 'industrial', ledge: true, lintel: true }),
      ],
      props: [{ type: 'turntable', x: 140, y: 80, rotation: 0 }],
    },
  },
  {
    id: 'inspection-lane',
    name: 'Vehicle inspection lane',
    note: 'A hall of metal panels under a sawtooth roof, the lane through it from front to back, high steel windows down both sides, an office built on at the side, TEST over the way in',
    building: {
      kind: 'garage', width: 253, depth: 372, height: 115.5, baseHeight: 6, door: 'none', roof: 'sawtooth', pitch: 18, rises: 'left', overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5, wallTexture: 'panels', roofTexture: 'seam', sign: 'fascia', signText: 'TEST', signWidth: 87, signHeight: 11, plinth: 7, corniceStyle: 'moulded',
      openings: [
        { type: 'door', width: 105.5, height: 94, wall: 'front', at: 78 },
        { type: 'door', width: 105.5, height: 94, wall: 'back', at: 175 },
        { type: 'window', width: 44, height: 31, sill: 29, frame: true, across: 4, up: 3, wall: 'front', at: 177, sash: 'industrial' },
        { type: 'door', width: 25.5, height: 65, frame: true, step: true, wall: 'front', at: 230, leaf: 'plain' },
        { type: 'window', width: 101, height: 32.5, sill: 52.5, frame: true, across: 6, up: 3, wall: 'right', at: 93, sash: 'industrial' },
        { type: 'window', width: 101, height: 32.5, sill: 52.5, frame: true, across: 6, up: 3, wall: 'right', at: 279, sash: 'industrial' },
        { type: 'window', width: 101, height: 32.5, sill: 52.5, frame: true, across: 6, up: 3, wall: 'left', at: 93, sash: 'industrial' },
        { type: 'window', width: 101, height: 32.5, sill: 52.5, frame: true, across: 6, up: 3, wall: 'left', at: 279, sash: 'industrial' },
        { type: 'window', width: 66, height: 34.5, sill: 35.5, frame: true, across: 6, up: 3, wall: 'back', at: 60.5, sash: 'industrial' },
      ],
      rooflights: [{ x: 42, y: 100, width: 34, depth: 44, bars: 3 }, { x: 126, y: 100, width: 34, depth: 44, bars: 3 }, { x: 210, y: 100, width: 34, depth: 44, bars: 3 }, { x: 42, y: 270, width: 34, depth: 44, bars: 3 }, { x: 126, y: 270, width: 34, depth: 44, bars: 3 }, { x: 210, y: 270, width: 34, depth: 44, bars: 3 }],
      props: [{ type: 'roller-bed', x: 110, y: 170 }],
      extras: [
        { type: 'annex', wall: 'right', roof: 'flat', opening: 'window', at: 186, width: 76, depth: 52, height: 76 },
      ],
    },
  },
  {
    id: 'car-storage-tower',
    name: 'Car storage tower',
    note: 'A concrete tower of open parking floors with corner stones and bands, wide openings on three sides, a railed roof round the machine room, PARK over the way in',
    building: {
      kind: 'garage', width: 265.5, depth: 194, height: 89, baseHeight: 6, door: 'none', overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'block', sign: 'fascia', signText: 'PARK', signWidth: 75.5, signHeight: 11, plinth: 6, bands: true, corniceStyle: 'moulded', felt: true,
      openings: [
        { type: 'door', width: 104.5, height: 69, wall: 'front', at: 72, lintel: true, head: 'keystone' },
        { type: 'door', height: 65.5, frame: true, step: true, wall: 'right', at: 116.5, leaf: 'plain', lintel: true, head: 'keystone' },
        { type: 'window', width: 72, height: 29, sill: 39, frame: true, up: 1, wall: 'left', at: 103, ledge: true, lintel: true, sash: 'shop', head: 'keystone' },
      ],
      upper: [
        { height: 83, wallTexture: 'block', openings: [{ type: 'window', width: 95.5, height: 55.5, sill: 16, wall: 'front', at: 70.5, ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 95.5, height: 55.5, sill: 16, wall: 'front', at: 196, ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 117.5, height: 43, sill: 22.5, wall: 'right', ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 117.5, height: 43, sill: 22.5, wall: 'left', ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 54, height: 27, sill: 34, frame: true, across: 1, up: 1, wall: 'back', at: 69, ledge: true, lintel: true, sash: 'casement', head: 'keystone' }] },
        { height: 83, wallTexture: 'block', openings: [{ type: 'window', width: 95.5, height: 55.5, sill: 16, wall: 'front', at: 70.5, ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 95.5, height: 55.5, sill: 16, wall: 'front', at: 196, ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 117.5, height: 43, sill: 22.5, wall: 'right', ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 117.5, height: 43, sill: 22.5, wall: 'left', ledge: true, lintel: true, sash: 'shop', head: 'keystone' }, { type: 'window', width: 54, height: 27, sill: 34, frame: true, across: 1, up: 1, wall: 'back', at: 69, ledge: true, lintel: true, sash: 'casement', head: 'keystone' }] },
        { width: 124.5, depth: 178, x: 8, y: 8, height: 57, wallTexture: 'metal', openings: [{ type: 'window', width: 49, height: 20, sill: 10, frame: true, across: 4, wall: 'front', at: 65, sash: 'industrial' }], railing: true },
      ],
      rooflights: [{ x: 70, y: 95, width: 40, depth: 40, bars: 3 }],
    },
  },
  {
    id: 'carhop-diner',
    name: 'Drive-in carhop diner',
    note: 'A small diner of ribbed metal on a brick foot, its corners cut: two serving hatches to the cars in front, shop windows at the sides, a moulded cornice and a felt roof',
    building: {
      kind: 'footprint', shape: 'custom', points: [[13, 0], [137, 0], [150, 13], [150, 85.5], [137, 98.5], [13, 98.5], [0, 85.5], [0, 13]], height: 84.5, baseHeight: 6, overhang: 6, wallTexture: 'metal', lowerTexture: 'brick', lowerHeight: 22, cornice: 'moulded', felt: true,
      openings: [
        ...[33.5, 90.5].map((at) => fine(shell('edge-1', 'window', at, 39.5, 33, 32), { ledge: true, lintel: true, head: 'hood' })),
        ...['edge-3', 'edge-7'].map((w) => fine(shell(w, 'window', 36, 44, 36, 30, 3, 2), { sash: 'shop', ledge: true })),
        fine(shell('edge-5', 'door', 38.5, 27.5, 60, 0), { leaf: 'glazed', lintel: true, head: 'hood', jambs: true }), fine(shell('edge-5', 'window', 93, 34, 24, 40, 3, 1), { sash: 'casement', ledge: true, lintel: true }),
      ],
    },
  },
  {
    id: 'ruined-townhouse',
    name: 'Ruined townhouse',
    note: 'What is left of a townhouse: a dressed stone ground floor and brick above, open to the sky, the front wall broken away, some windows gone and others still in, rubble before it',
    building: {
      width: 219, depth: 156, height: 97, baseHeight: 6, door: 'none', roofLip: 'none',
      wallTexture: 'ashlar', plinth: 6, quoins: true, bands: true, floorTexture: 'boards',
      openings: [
        ...[40, 92].map((at) => sashed('front', at, 32, 46, 25, { head: 'keystone' })),
        { ...door('front', 160, false), width: 32, height: 70, leaf: 'open', step: true, lintel: true, head: 'keystone' },
        ...[45, 111].flatMap((at) => ['left', 'right'].map((w) => sashed(w, at, 30, 44, 25, { head: 'keystone' }))),
        ...[45, 109, 174].map((at) => sashed('back', at, 30, 44, 25, { head: 'bricks' })),
      ],
      upper: [{
        height: 87, wallTexture: 'brick',
        openings: [
          sashed('front', 40, 32, 46, 18, { head: 'keystone' }),
          { ...sashed('right', 45, 30, 44, 20, { head: 'bricks' }) }, { ...sashed('right', 111, 30, 44, 20, { head: 'bricks' }), sash: 'none' },
          ...[45, 109, 174].map((at, i) => sashed('back', at, 30, 44, 20, { head: 'bricks', sash: i === 1 ? 'none' : 'sash' })),
        ],
      }],
      leaveOut: ['roof'],
      damage: [{ wall: 'front', at: 149, width: 96, depth: 66, kind: 'top', edge: 'bricks', skin: 6, rubble: 34, number: 2 }, { wall: 'left', at: 78, width: 66, depth: 34, kind: 'top', edge: 'bricks', skin: 5, rubble: 0, number: 4 }],
      props: [{ type: 'rubble', x: 150, y: 100, rotation: 90, storey: 0 }],
    },
  },
  {
    id: 'filling-station',
    name: 'Filling station shop',
    note: 'The shop of a filling station in glazed tiles behind a straight painted front with SHOP on it: a shop window under a striped awning, a glazed door under a flat porch, an upright FUEL sign, cooling units on the roof',
    building: {
      kind: 'garage', width: 231, depth: 150, height: 94, baseHeight: 6, door: 'none', overhangFront: 0, overhangBack: 4, overhangLeft: 4, overhangRight: 4, wallTexture: 'glazed', plinth: 5, felt: true,
      openings: [
        { type: 'window', width: 69, height: 38, sill: 22, frame: true, across: 4, wall: 'front', at: 58, sash: 'shop', awning: 16, ledge: true },
        { type: 'door', width: 35, height: 69, frame: true, wall: 'front', at: 166.5, leaf: 'glazed' },
        { type: 'window', height: 42, sill: 27, frame: true, up: 1, wall: 'right', ledge: true, lintel: true, sash: 'sash', head: 'keystone' },
        { type: 'window', height: 42, sill: 27, frame: true, up: 1, wall: 'left', ledge: true, lintel: true, sash: 'sash', head: 'keystone' },
        { type: 'window', height: 31, sill: 37.5, frame: true, up: 1, wall: 'back', at: 58, ledge: true, lintel: true, sash: 'sash', head: 'keystone' },
        { type: 'window', height: 31, sill: 37.5, frame: true, up: 1, wall: 'back', at: 173, ledge: true, lintel: true, sash: 'sash', head: 'keystone' },
      ],
      rooflights: [{ x: 60, y: 80, width: 34, depth: 34, bars: 3 }, { x: 170, y: 80, width: 34, depth: 34, bars: 3 }],
      extras: [
        { type: 'front', shape: 'flat', face: 'sign', rise: 22, text: 'SHOP' },
        { type: 'porch', wall: 'front', roof: 'flat', at: 166.5, width: 62, reach: 30, height: 80 },
        { type: 'blade', wall: 'front', shape: 'round', at: 216, up: 22, reach: 18, height: 56, text: 'FUEL' },
        { type: 'unit', kind: 'cooler', x: 115, y: 70 },
        { type: 'unit', kind: 'duct', x: 115, y: 110 },
      ],
    },
  },
  {
    id: 'forecourt-canopy',
    name: 'Filling station forecourt',
    note: 'The canopy over a filling station forecourt on six posts, FUEL along its front, two fuel pumps under it',
    building: {'kind': 'canopy', 'width': 231.0, 'depth': 144.0, 'height': 115.5, 'bays': 2, 'roof': 'flat', 'overhang': 6, 'text': 'FUEL', 'details': true, 'props': [{'type': 'fuel-pump', 'x': 53, 'y': 66, 'rotation': 0}, {'type': 'fuel-pump', 'x': 176, 'y': 66, 'rotation': 0}]},
  },
  {
    id: 'rally-service-tent',
    name: 'Rally service tent',
    note: 'A two-bay service tent with a striped roof drawn up to a point over each bay, a scalloped edge with RALLY 01 along its front, curved brackets on its posts, a screen at the back, a workbench, tyres and a tool chest under it',
    building: { kind: 'canopy', width: 265.5, depth: 156, height: 82.5, bays: 2, roof: 'peaks', peak: 58, stripes: true, valance: true, brackets: true, overhang: 6, screens: 'back', text: 'RALLY 01', details: true, props: [{ type: 'workbench', x: 16, y: 50, rotation: 90 }, { type: 'tyre-stack', x: 110, y: 110 }, { type: 'tyre-stack', x: 140, y: 110 }, { type: 'tool-chest', x: 235, y: 20, rotation: 90 }] },
  },
  {
    id: 'rally-start-ramp',
    name: 'Rally start ramp',
    note: 'A ceremonial start ramp: a planked deck with a chequered edge and a ramp up to each end, an inflatable arch over it with RALLY START along the top, a chequered flag at each corner behind',
    building: { kind: 'stage', planks: true, width: 172, depth: 152.5, height: 20, ramps: 'ends', rampLength: 160, portal: true, portalStyle: 'arch', portalHeight: 105, text: 'RALLY START', edge: true, flags: true },
  },
  {
    id: 'victory-lane',
    name: 'Victory Lane podium',
    note: 'A low presentation deck for the winning car with a chequered edge, a ramp up to each end, the winners’ steps at the back before a curved chequered backdrop with WINNER on it, a flag at each side',
    building: { kind: 'stage', planks: true, width: 172, depth: 116, height: 13, ramps: 'ends', rampLength: 100, backdrop: true, backdropTop: 'arch', backdropHeight: 72, backdropText: 'WINNER', podium: true, flags: true, edge: true },
  },
  // Scaleform town and car buildings: end
  // Props kits for the second set of props.
  {
    id: 'props-garage',
    name: 'Garage props',
    note: 'A bench vise, an oil drain, an engine on its stand, an air compressor, a wheel balancer, a hydraulic press and a two-post lift',
    building: { kind: 'props', items: [{ type: 'vise', count: 1 }, { type: 'oil-drain', count: 1 }, { type: 'engine-stand', count: 1 }, { type: 'compressor', count: 1 }, { type: 'balancer', count: 1 }, { type: 'press', count: 1 }, { type: 'car-lift', count: 1 }] },
  },
  {
    id: 'props-pitcrew',
    name: 'Pit crew kit',
    note: 'Quick jacks, a bottle cart, a cooling fan, a hose reel, tyres in their warmers, wheel guns, a tyre rack and a pit wall stand',
    building: { kind: 'props', items: [{ type: 'quick-jack', count: 2 }, { type: 'bottle-cart', count: 1 }, { type: 'cooling-fan', count: 1 }, { type: 'hose-reel', count: 1 }, { type: 'tyre-warmer', count: 4 }, { type: 'wheel-gun', count: 2 }, { type: 'tyre-rack', count: 1 }, { type: 'pit-perch', count: 1 }] },
  },
  {
    id: 'props-grid',
    name: 'Grid and marshals',
    note: 'A lollipop board, the starter’s rostrum, spare wings, helmets, a marshal light panel, a TV camera, a tow dolly and a spill kit',
    building: { kind: 'props', items: [{ type: 'lollipop', count: 1 }, { type: 'starter-stand', count: 1 }, { type: 'wing-stand', count: 1 }, { type: 'helmet', count: 2 }, { type: 'light-panel', count: 1 }, { type: 'tv-camera', count: 1 }, { type: 'tow-dolly', count: 1 }, { type: 'spill-bin', count: 1 }] },
  },
  {
    id: 'props-scrutineering',
    name: 'Scrutineering kit',
    note: 'A width gauge arch, a ride height sled, a pyrometer case, a fuel sample bench and a wheel alignment stand',
    building: { kind: 'props', items: [{ type: 'width-arch', count: 1 }, { type: 'height-sled', count: 1 }, { type: 'pyrometer', count: 1 }, { type: 'sample-bench', count: 1 }, { type: 'alignment', count: 2 }] },
  },
  {
    id: 'props-slotcars',
    name: 'Slot car racing kit',
    note: 'Hand controllers, a power supply, a tyre truer, a setup board, a pinion puller and a pit box',
    building: { kind: 'props', items: [{ type: 'controllers', count: 2 }, { type: 'power-supply', count: 1 }, { type: 'tyre-truer', count: 1 }, { type: 'setup-board', count: 1 }, { type: 'pinion-puller', count: 1 }, { type: 'pit-case', count: 2 }] },
  },
  {
    id: 'props-circuit',
    name: 'Circuit furniture',
    note: 'Crash barriers, a tyre wall, a catch fence, a pit wall section, a position pylon, a circuit clock, a flag rack, a PA speaker, a trestle, a ladder and steps',
    building: { kind: 'props', items: [{ type: 'crash-barrier', count: 2 }, { type: 'tyre-wall', count: 1 }, { type: 'catch-fence', count: 1 }, { type: 'pit-wall', count: 1 }, { type: 'pylon', count: 1 }, { type: 'circuit-clock', count: 1 }, { type: 'flag-rack', count: 1 }, { type: 'pa-speaker', count: 1 }, { type: 'trestle', count: 1 }, { type: 'ladder', count: 1 }, { type: 'steps', count: 1 }, { type: 'sign-board', count: 1 }] },
  },
  {
    id: 'props-interiors',
    name: 'Furniture',
    note: 'Chairs, shelves, a fireplace, bench seats, tables and a counter to furnish a building',
    building: { kind: 'props', items: [{ type: 'chair', count: 4 }, { type: 'shelves', count: 1 }, { type: 'fireplace', count: 1 }, { type: 'seat', count: 2 }, { type: 'table', count: 2 }, { type: 'counter', count: 1 }] },
  },
  {
    id: 'props-architecture',
    name: 'Architectural details',
    note: 'Columns, stepped buttresses, an arch, chimney pots, a battlement, roof vents, a water tank and sci-fi pillars',
    building: { kind: 'props', items: [{ type: 'column', count: 2 }, { type: 'buttress', count: 2 }, { type: 'arch', count: 1 }, { type: 'chimney-pot', count: 3 }, { type: 'battlement', count: 1 }, { type: 'roof-vent', count: 2 }, { type: 'water-tank', count: 1 }, { type: 'scifi-pillar', count: 1 }] },
  },
  {
    id: 'props-street',
    name: 'Street furniture',
    note: 'A picket fence, a retaining wall, a railing, a gate, street lamps, barrels, a planter, a ruined wall and a name plate',
    building: { kind: 'props', items: [{ type: 'picket-fence', count: 1 }, { type: 'retaining-wall', count: 1 }, { type: 'railing', count: 1 }, { type: 'gate', count: 1 }, { type: 'street-lamp', count: 2 }, { type: 'barrel', count: 2 }, { type: 'planter', count: 1 }, { type: 'ruined-wall', count: 1 }, { type: 'nameplate', count: 1 }] },
  },
  {
    id: 'props-shapes',
    name: 'Shapes',
    note: 'A block, a cylinder, a cone, a dome, a vault and a wedge to build with; a trophy and jerry cans',
    building: { kind: 'props', items: [{ type: 'shape-block', count: 1 }, { type: 'shape-cylinder', count: 1 }, { type: 'shape-cone', count: 1 }, { type: 'shape-dome', count: 1 }, { type: 'shape-vault', count: 1 }, { type: 'shape-wedge', count: 1 }, { type: 'trophy', count: 1 }, { type: 'jerry-can', count: 2 }] },
  },
  // The moving parts, machinery and scenery after Scaleform.
  {
    id: 'drive-in-screen',
    name: 'Drive-in screen',
    note: 'The big screen of a drive-in cinema, high on a row of posts, in pieces',
    building: { kind: 'billboard', style: 'hoarding', length: 360, height: 110, clearance: 40, border: true },
  },
  {
    id: 'carport',
    name: 'Carport',
    note: 'A flat roof on four posts over one car, a wheel stop at the back',
    building: { kind: 'canopy', width: 84, depth: 170, height: 64, bays: 1, roof: 'flat', overhang: 6, details: true, props: [{ type: 'wheel-stop', x: 14, y: 150, rotation: 0 }] },
  },
  {
    id: 'carport-twin',
    name: 'Twin carport',
    note: 'A tent roof on six posts over two cars, a screen along the back, wheel stops',
    building: { kind: 'canopy', width: 160, depth: 170, height: 64, bays: 2, roof: 'tent', pitch: 20, overhang: 6, screens: 'back', details: true, props: [{ type: 'wheel-stop', x: 12, y: 148, rotation: 0 }, { type: 'wheel-stop', x: 92, y: 148, rotation: 0 }] },
  },
  {
    id: 'banner-bridge',
    name: 'Banner bridge',
    note: 'A lattice truss on its legs over the track, 121 mm clear, a deep board along it for a banner',
    building: { kind: 'gantry', type: 'start', members: 'lattice', span: 261, clearance: 121, lights: 0, boardHeight: 34 },
  },
  {
    id: 'props-moving',
    name: 'Moving parts',
    note: 'A boom gate on its pin, drag strip start lights with holes for LEDs, and a poster frame with an insert to swap',
    building: { kind: 'props', items: [{ type: 'boom-gate', count: 1 }, { type: 'drag-tree', count: 1 }, { type: 'poster-frame', count: 2 }] },
  },
  {
    id: 'props-machinery',
    name: 'Machinery',
    note: 'A wind tunnel fan, a gantry crane, a turntable, car wash brushes, an assembly line, a crash block, a spray booth arch, speaker posts, wheel stops and brake rollers',
    building: { kind: 'props', items: [{ type: 'tunnel-fan', count: 1 }, { type: 'gantry-crane', count: 1 }, { type: 'turntable', count: 1 }, { type: 'wash-gantry', count: 1 }, { type: 'monorail', count: 1 }, { type: 'impact-block', count: 1 }, { type: 'spray-arch', count: 1 }, { type: 'speaker-post', count: 4 }, { type: 'wheel-stop', count: 2 }, { type: 'roller-bed', count: 1 }] },
  },
];

// The words on them: plain names of what they are, as a circuit letters its
// buildings, no brands. Wall lettering by storey (0 the ground floor), and the text of a sign.
const WORDS: Record<string, PresetWords> = {
  'stall-tickets': { signText: 'TICKETS' },
  'stall-kiosk': { signText: 'SNACKS' },
  'stall-container': { signText: 'CAFE' },
  'stall-twin': { signText: 'FOOD & DRINK' },
  // The start gantry's banner (016 comes with lettering for it), the flag waver's board.
  'gantry-lattice': { set: { text: 'FINISH' } },
  'gantry-timber': { set: { text: 'START' } },
  'gantry-half': { set: { text: 'FINISH' } },
  'flag-post': { set: { text: '3' } },
};
function lettered(p: BuildingPreset): BuildingPreset {
  const w = WORDS[p.id];
  if (!w) return p;
  let b: PresetBuilding = { ...p.building, ...(w.signText && { signText: w.signText }), ...w.set };
  // A preset lettered above the ground floor has its upper storeys.
  if (w.lettering) b = w.storey ? { ...b, upper: b.upper!.map((u, i) => (i === w.storey! - 1 ? { ...u, lettering: w.lettering } : u)) } : { ...b, lettering: w.lettering };
  return { ...p, building: b };
}
// The colours each starts in, by the name of a set: those with brick, planks
// or stone show what they are made of (by material, the default); plain
// walls take the colours of what they are, a team's pits, a marshal's post.
export const COLOURED = {
  racing: ['pit-modern', 'pit-building', 'pit-row-modern', 'pit-boxes', 'starter-tower', 'vip', 'camera-tower', 'press-tower', 'tower-pyramid', 'booth-column',
    'stand', 'stand-covered', 'stand-raised', 'stand-mini', 'stand-curved', 'stand-bleachers', 'stand-terrace', 'stand-double', 'platform', 'platform-both', 'platform-plain',
    'finish-bridge', 'gantry-lattice', 'gantry-half', 'gantry-sign', 'footbridge', 'tyre-bridge', 'stairs-switchback', 'banner-bridge',
    'billboard', 'hoarding', 'forecourt-canopy', 'rally-service-tent', 'rally-start-ramp', 'victory-lane', ...RALLY_COLOURS.racing],
  marshal: ['marshal-lookout', 'marshal-low', 'marshal-shelter', 'marshal-tall', 'hut-legs', 'post-box', 'flag-post'],
  timber: ['picnic-pergola', 'benches', 'picnic', 'gantry-timber', 'carport', 'carport-twin', ...RALLY_COLOURS.timber],
  whitewash: ['podium-pavilion', 'paddock-diner', 'motor-court', 'drive-in-box-office', 'car-wash', 'motor-showroom', ...RALLY_COLOURS.whitewash],
  yellowbrick: ['ruined-townhouse'],
  harbour: ['container-crane'],
  industrial: ['paint-body-shop', 'auction-hall', 'weighbridge-office', 'drive-in-screen'],
};
const COLOURS_OF = new Map(Object.entries(COLOURED).flatMap(([set, ids]) => ids.map((id) => [id, set])));
/** The colours a standard building starts in. */
export const presetColours = (id: string) => {
  const colours = setColours(COLOURS_OF.get(id) ?? 'material');
  // A dark lap board with yellow letters; a white tent with red stripes; a white dome.
  if (id === 'score-beacon') return { ...colours, set: 'custom', walls: 0x2f343b, trim: 0xf0c02e, doors: 0x4a5561 };
  // Warm plaster with green shutters, bare stone, a white café with blue, a pub with black timbers.
  if (id === 'village-tall-house' || id === 'village-front') return { ...colours, set: 'custom', walls: 0xe3c08f, trim: 0xf1e9d8, roof: 0xa9573a, doors: 0x46624f };
  if (id === 'village-corner-house') return { ...colours, set: 'custom', walls: 0xd99a78, trim: 0xf1e9d8, roof: 0x9c5038, doors: 0x4d6272 };
  if (id === 'village-stone-house') return { ...colours, set: 'custom', walls: 0xb9a88c, trim: 0xd8ccb4, roof: 0xa9573a, doors: 0x6b4a33 };
  if (id === 'harbour-cafe') return { ...colours, set: 'custom', walls: 0xf1ede2, trim: 0xd9d2c2, roof: 0x5a5f66, doors: 0x2f6187 };
  if (id === 'village-pub') return { ...colours, set: 'custom', walls: null, trim: 0xefe6d2, roof: 0x5e4a40, doors: 0x233a30 };
  if (DRESSED_COLOURS[id]) { const [walls, trim, roof, doors] = DRESSED_COLOURS[id]; return { ...colours, set: 'custom', walls, trim, roof, doors }; }
  if (id === 'open-pits') return { ...colours, set: 'custom', walls: 0xe4e2da, trim: 0xf6f3ea, roof: 0x8a8f94, doors: 0x24507c };
  if (id === 'open-pits-deck' || id === 'stepped-tower') return { ...colours, set: 'custom', walls: 0xb98a55, trim: 0xf1ead8, roof: 0x5b5148, doors: 0x7a2f28 };
  if (id === 'pit-wall') return { ...colours, set: 'custom', walls: 0xdadbd8, trim: 0xf4f4f0, roof: 0xb3262b, doors: 0xb3262b };
  const own: Record<string, [number | null, number, number, number]> = {
    ...FANZONE_COLOURS, ...STEEL_COLOURS, ...DERELICT_COLOURS, ...WORKS_COLOURS, ...DOCK_COLOURS, ...INDUSTRY_COLOURS, ...TOWER_COLOURS, ...PASSAGE_COLOURS, ...SITE_COLOURS, ...CITY_COLOURS, ...ROOM_COLOURS, ...BEHIND_COLOURS, ...ENDURANCE_COLOURS, ...RACING_LIFE_COLOURS, ...DESERT_COLOURS, ...NIGHTCITY_COLOURS, ...MOUNTAIN_COLOURS, ...SEASIDE_COLOURS, ...SIGNS_COLOURS, ...TRIM_COLOURS,
    ...AIRFIELD_COLOURS,
    'car-shelters': [0x9a6b3f, 0xe9dfc8, 0x5c6b5a, 0x3f5a46], 'curved-hangar': [0xc9cdc9, 0xeef0ec, 0x8d9a94, 0x2f5d50], 'round-tower': [0xefece2, 0xc8a24a, 0x3c5f66, 0x24434a], 'carousel-platform': [0xf3ead6, 0xd8a93a, 0xf3ead6, 0xb3262b],
    'triple-billboard': [0xe8e6df, 0xf4f1e6, 0x3b4148, 0x1f3f6e], 'bridge-suspension': [0x9c4a34, 0xd9d4c6, 0x4b5359, 0x24507c], 'bridge-covered': [0x8a3b2a, 0xe6dcc6, 0x4d443c, 0x3d2a20], 'bridge-bow': [0x9c4a34, 0xd9d4c6, 0x4b5359, 0x2f5d50], 'paddock-pavilion': [0xf1efe6, 0xffffff, 0x51606b, 0x2f5d50],
  };
  if (own[id]) return { ...colours, set: 'custom', walls: own[id][0], trim: own[id][1], roof: own[id][2], doors: own[id][3] };
  if (id === 'rally-service-tent') return { ...colours, set: 'custom', roof: 0xf0efea };
  if (id === 'research-habitat') return { ...colours, set: 'custom', roof: 0xdfe3e6, trim: 0xd9772b, doors: 0x3a5f7d };
  // Whitewashed, but their flat roofs are of felt, not terracotta tiles.
  return ['podium-pavilion', 'paddock-diner', 'motor-showroom', 'motor-court', 'drive-in-box-office', 'car-wash'].includes(id) ? { ...colours, set: 'custom', roof: 0x4b5058 } : colours;
};
// A box building with felt on its flat roof has it finished: felt on its steps too, the joints hidden, a raised
// edge where no railing stands.
const finished = (p: BuildingPreset): BuildingPreset => {
  const b = p.building as PresetBuilding & { felt?: boolean; roofRailing?: boolean; arch?: number; container?: string; joined?: unknown };
  if ((b.kind && b.kind !== 'garage') || (b.roof ?? 'flat') !== 'flat' || !b.felt || b.arch || (b.container ?? 'none') !== 'none') return p;
  return { ...p, building: { ...b, flatFinish: true, ...(!b.roofRailing && { roofKerb: KERB.usual }) } };
};
export const BUILDING_PRESETS = Object.freeze([...PRESETS, ...VILLAGE_PRESETS, ...DRESSED_PRESETS, ...CLASSIC_PRESETS, ...PADDOCK_PRESETS, ...FANZONE_PRESETS, ...FARM_PRESETS, ...FENCE_PRESETS, ...RALLY_PRESETS, ...WALL_PRESETS, ...AIRFIELD_PRESETS, ...STEEL_PRESETS, ...DERELICT_PRESETS, ...WORKS_PRESETS, ...DOCK_PRESETS, ...INDUSTRY_PRESETS, ...TOWER_PRESETS, ...PASSAGE_PRESETS, ...SITE_PRESETS, ...TERRACE_PRESETS, ...CITY_PRESETS, ...ROOM_PRESETS, ...BEHIND_PRESETS, ...ENDURANCE_PRESETS, ...RACING_LIFE_PRESETS, ...DESERT_PRESETS, ...NIGHTCITY_PRESETS, ...MOUNTAIN_PRESETS, ...SEASIDE_PRESETS, ...SIGNS_PRESETS, ...TRIM_PRESETS].map(lettered).map(finished));
/** Home's Draw a shape: not a standard building but a plain one to draw, its
 * walls plain, no doors or windows yet, opened in Draw on its plan. */
export const DRAW_A_SHAPE = 'draw';
export const BLANK_SHAPE = Object.freeze({ kind: 'footprint', shape: 'rectangle', width: 160, depth: 120 });

/** The standard buildings in groups, for the Start from list: every preset in one. */
export const PRESET_GROUPS = Object.freeze([
  ['Start shapes', ['garage', 'connected', 'footprint-l', 'footprint-u', 'footprint-t', 'footprint-court', 'classic', 'shed', 'container', 'fit-test']],
  ['Pit buildings', ['pitrow', 'pit-modern', 'pit-building', 'pit-row-modern', 'pit-boxes', 'pit-tower', 'open-pits', 'open-pits-deck', 'pit-wall', 'stepped-tower', BEHIND_IDS[0]]],
  ['Towers and offices', ['tower', 'commentary-booth', 'starter-tower', 'press-gallery', 'race-control', 'race-hq', 'vip', 'timing', 'tower-pyramid', 'booth-column', 'camera-tower', 'press-tower', 'crosswalk-tower', 'round-tower']],
  ['Marshal posts', ['marshal', 'marshal-lookout', 'marshal-low', 'marshal-shelter', 'marshal-tall', 'hut-brick', 'hut-first-aid', 'hut-large', 'hut-legs', 'hut-frames', 'post-box', 'hut-tower', 'flag-post']],
  ['Stands and spectators', ['stand', 'stand-covered', 'stand-raised', 'stand-mini', 'stand-curved', 'stand-bleachers', 'stand-terrace', 'stand-double', 'picnic-pergola', 'benches', 'picnic', 'platform', 'platform-both', 'platform-plain', 'carousel-platform', SIGNS_IDS[3]]],
  ['Over the track', ['finish-bridge', 'gantry-lattice', 'gantry-timber', 'gantry-half', 'gantry-sign', 'footbridge', 'tyre-bridge', 'walkway-towers', 'crosswalk', 'stairs-switchback', 'banner-bridge', 'bridge-suspension', 'bridge-covered', 'bridge-bow']],
  ['Stalls and signs', ['stall-container', 'stall-twin', 'stall-kiosk', 'stall-tickets', 'billboard', 'triple-billboard', 'hoarding']],
  ['Circuit buildings', ['scrutineering', 'tyre-depot', 'briefing-hall', 'recovery-garage', 'paddock-club', 'podium-pavilion', 'parc-ferme', 'paddock-diner', 'timing-rotunda', 'timber-pavilion', 'score-beacon', 'ticket-office', 'paddock-pavilion', 'car-shelters', 'curved-hangar', ROOM_IDS[0], ROOM_IDS[1], ...SIGNS_IDS.slice(0, 3)]],
  ['Paddock and endurance', ENDURANCE_IDS],
  ['Ovals, drag strips and club racing', RACING_LIFE_IDS],
  NIGHTCITY_GROUP,
  DESERT_GROUP,
  ['Mountain pass', MOUNTAIN_IDS],
  ['Seaside', SEASIDE_IDS],
  ['In one strong colour', TRIM_IDS],
  // Scaleform town and car groups
  ['Town buildings', ['corner-shop', 'village-station', 'canal-house', 'engineering-works', 'watchtower', 'trackside-garage', 'research-habitat', 'timber-cottage', 'townhouse', 'ruined-townhouse', DERELICT_IDS[0], ...TOWER_IDS, ...PASSAGE_IDS, ...SITE_IDS, ...TERRACE_IDS, ...CITY_IDS]],
  AIRFIELD_GROUP,
  VILLAGE_GROUP,
  FARM_GROUP,
  FENCE_GROUP,
  FANZONE_GROUP,
  ['Car buildings', ['drag-timing-booth', 'hillclimb-lodge', 'crash-test-hall', 'paint-body-shop', 'car-assembly-hall', 'drive-in-box-office', 'motor-court', 'toll-booth', 'auto-parts-store', 'auction-hall', 'salvage-yard', 'hot-rod-shop', 'car-wash', 'transporter-depot', 'weighbridge-office', 'motor-showroom', 'inspection-lane', 'car-storage-tower', 'carhop-diner', 'filling-station', 'forecourt-canopy', 'victory-lane', 'drive-in-screen', 'carport', 'carport-twin', DERELICT_IDS[1], ...ROOM_IDS.slice(2)]],
  STEEL_GROUP,
  ['Industry', [...WORKS_IDS, ...DOCK_IDS, ...INDUSTRY_IDS, BEHIND_IDS[1]]],
  WALL_GROUP,
  RALLY_GROUP,
  ['Harbour', ['container-crane']],
  ['Props', ['props-pit', 'props-trackside', 'props-paddock', 'props-braking', 'props-garage', 'props-pitcrew', 'props-grid', 'props-scrutineering', 'props-slotcars', 'props-circuit', 'props-interiors', 'props-architecture', 'props-street', 'props-shapes', 'props-moving', 'props-machinery']],
]);
