// Standard buildings: good starting settings for what slot-racing layouts
// most often have beside the track. Each is an ordinary building, so every
// setting can be changed afterwards. Toy proportions for 1:32.
import { setColours } from './building-colours.ts';
import { RALLY_COLOURS, RALLY_GROUP, RALLY_PRESETS } from './building-presets-rally.ts';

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

const PRESETS: BuildingPreset[] = [
  {
    id: 'connected', name: 'Connected halls and wings', note: 'A brick hall with a gabled roof and a planked lean-to wing: attach more sections, each with its own height and roof',
    building: { kind: 'sections', sections: [
      { id: 's1', name: 'Main hall', parent: null, side: 'back', offset: 0, width: 220, depth: 120, height: 80, roofType: 'gable', pitch: 25, ridge: 'width', rises: 'back', overhang: 4,
        wallTexture: 'brick', lowerTexture: 'block', lowerHeight: 14,
        openings: [shell('front', 'window', 45, 32, 28, 30, 2, 2), shell('front', 'door', 110, 28, 50, 0), shell('front', 'window', 175, 32, 28, 30, 2, 2), shell('left', 'window', 60, 32, 28, 30, 2, 2)] },
      { id: 's2', name: 'Wing', parent: 's1', side: 'back', offset: 0, width: 100, depth: 100, height: 60, roofType: 'slope', pitch: 25, ridge: 'width', rises: 'front', overhang: 4,
        wallTexture: 'planks', openings: [shell('back', 'window', 50, 30, 22, 20, 2, 1), shell('left', 'door', 60, 28, 46, 0)] },
    ] },
  },
  {
    id: 'footprint-court', name: 'Building round a courtyard', note: 'Brick on a band of blocks round an open courtyard, windows looking out and into it, a door through to it',
    building: { kind: 'footprint', shape: 'rectangle', width: 230, depth: 190, height: 75, wallTexture: 'brick', lowerTexture: 'block', lowerHeight: 14,
      courtyards: [{ x: 70, y: 60, width: 90, depth: 70 }],
      openings: [shell('edge-1', 'door', 115, 28, 50, 0), shell('edge-1', 'window', 50, 30, 28, 30, 2, 2), shell('edge-1', 'window', 180, 30, 28, 30, 2, 2), shell('edge-2', 'window', 95, 30, 28, 30, 2, 2), shell('edge-4', 'window', 95, 30, 28, 30, 2, 2),
        shell('court-1-4', 'door', 45, 24, 50, 0), shell('court-1-2', 'window', 45, 30, 26, 30, 2, 2), shell('court-1-1', 'window', 35, 24, 26, 30, 1, 2), shell('court-1-3', 'window', 35, 24, 26, 30, 1, 2)] },
  },
  {
    id: 'footprint-l', name: 'L-shaped building', note: 'Brick on a band of blocks, framed windows: drag its walls, add a bay or cut a corner in Draw',
    building: { kind: 'footprint', shape: 'L', wallTexture: 'brick', lowerTexture: 'block', lowerHeight: 14,
      openings: [shell('edge-1', 'door', 30, 28, 50, 0), shell('edge-1', 'window', 85, 32, 26, 28, 2, 2), shell('edge-1', 'window', 135, 32, 26, 28, 2, 2), shell('edge-3', 'window', 40, 32, 26, 28, 2, 2), shell('edge-6', 'window', 90, 32, 26, 28, 2, 2)] },
  },
  {
    id: 'footprint-u', name: 'U-shaped building', note: 'Two planked wings round a courtyard on a brick band: framed windows on the courtyard',
    building: { kind: 'footprint', shape: 'U', wallTexture: 'planks', lowerTexture: 'brick', lowerHeight: 16,
      openings: [shell('edge-1', 'window', 40, 30, 26, 28, 2, 1), shell('edge-1', 'door', 110, 28, 50, 0), shell('edge-1', 'window', 180, 30, 26, 28, 2, 1), shell('edge-4', 'window', 50, 30, 26, 28, 2, 1), shell('edge-5', 'door', 30, 28, 50, 0), shell('edge-6', 'window', 50, 30, 26, 28, 2, 1)] },
  },
  {
    id: 'footprint-t', name: 'T-shaped building', note: 'Concrete blocks with a brick front, a central extension behind: framed windows all round',
    building: { kind: 'footprint', shape: 'T', wallTexture: 'block', wallTextures: { 'edge-1': 'brick' },
      openings: [shell('edge-1', 'window', 40, 34, 26, 28, 2, 2), shell('edge-1', 'door', 110, 30, 50, 0), shell('edge-1', 'window', 180, 34, 26, 28, 2, 2), shell('edge-4', 'window', 50, 30, 26, 28, 2, 1), shell('edge-5', 'door', 40, 28, 50, 0), shell('edge-6', 'window', 50, 30, 26, 28, 2, 1)] },
  },
  {
    id: 'garage',
    name: 'Pit garage',
    note: 'One bay, roller door',
    building: { overhangFront: 10 },
  },
  {
    id: 'pitrow',
    name: 'Pit row',
    note: 'Bays side by side; add as many as you like under Rooms',
    building: pitRow(4),
  },
  {
    id: 'pit-modern',
    name: 'Modern pit building',
    note: 'Up-and-over doors with bay numbers, a glazed lounge over a balcony, a roof terrace',
    building: modernPits(3, 160),
  },
  {
    id: 'pit-building',
    name: 'Pit building',
    note: 'Doors set back between columns, a balcony, glazing that leans out, a visor',
    building: { kind: 'pitmodule', bays: 3 },
  },
  {
    id: 'pit-row-modern',
    name: 'Modern pit lane',
    note: 'Bays of three kinds: single storey, corporate boxes, a podium',
    building: { kind: 'pitbays', types: ['single', 'box', 'box', 'podium', 'box', 'single'] },
  },
  {
    id: 'pit-boxes',
    name: 'Pit garages with corporate boxes',
    note: 'Glazing set deep in a frame, a balcony over the lane',
    building: { kind: 'pitbays', types: ['box', 'box', 'box'] },
  },
  {
    id: 'tower',
    name: 'Control tower',
    note: 'Three storeys, a glazed cab on top leaning out',
    building: {
      width: 120,
      depth: 120,
      height: 70,
      door: 'none',
      wallTexture: 'block',
      openings: [door('front', 60), window('left', 60, 40, 25, 30)],
      upper: [
        { width: 110, depth: 110, x: 5, y: 5, height: 55, openings: [window('front', 55, 70, 25, 18), window('back', 55, 70, 25, 18)] },
        {
          width: 100,
          depth: 100,
          x: 5,
          y: 5,
          height: 50,
          open: true,
          waist: 14,
          panes: 3,
          lean: 15,
        },
      ],
      overhangFront: 10,
      overhangBack: 10,
      overhangLeft: 10,
      overhangRight: 10,
    },
  },
  {
    id: 'pit-tower',
    name: 'Pit tower',
    note: 'An open brick pit box below, a brick storey, a glazed cab leaning out on top, a staircase up the side',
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
      upper: [
        { width: 80, depth: 80, x: 0, y: 0, height: 40, wallTexture: 'brick', openings: [{ ...window('front', 40, 40, 14, 16), ledge: true, lintel: true }] },
        { width: 80, depth: 80, x: 0, y: 0, height: 40, wallTexture: 'planks', open: true, waist: 14, panes: 3, lean: 15 },
      ],
      access: 'stairs',
      accessWall: 'left',
      accessAt: -70,
      accessTo: '3',
      overhangFront: 8,
      overhangBack: 8,
      overhangLeft: 8,
      overhangRight: 8,
    },
  },
  {
    id: 'race-control',
    name: 'Race control tower',
    note: 'Four tiers on a small square: brick below, a balcony all round with lattice railings, an open cab on top',
    building: {
      width: 130,
      depth: 140,
      height: 62,
      baseHeight: 6,
      door: 'none',
      wallTexture: 'brick',
      openings: [door('front', 45), window('front', 92, 40, 28, 18), window('left', 70, 50, 28, 18)],
      upper: [
        { width: 130, depth: 140, x: 0, y: 0, height: 62, wallTexture: 'planks', openings: [window('front', 65, 80, 30, 18), window('left', 70, 80, 30, 18), window('right', 70, 80, 30, 18)] },
        { width: 130, depth: 140, x: 0, y: 0, height: 62, wallTexture: 'planks', balcony: 30, balconyAll: true, railing: true, open: true, waist: 18, panes: 2 },
        { width: 130, depth: 140, x: 0, y: 0, height: 48, wallTexture: 'planks', open: true, waist: 14, panes: 3, lean: 15 },
      ],
      railingStyle: 'lattice',
      overhangFront: 12,
      overhangBack: 12,
      overhangLeft: 12,
      overhangRight: 12,
    },
  },
  {
    id: 'race-hq', name: 'Race headquarters',
    note: 'A brick operations hall, terrace, setback viewing cab and side access stair',
    building: {
      width: 220, depth: 160, height: 65, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 5, cornice: 3,
      openings: [{...door('front',110),step:true}, panes('front',48,46,28,24,2,1), panes('front',172,46,28,24,2,1),
        panes('left',80,90,28,24,3,1), panes('back',110,150,28,24,5,1)],
      upper: [
        {width:190,depth:140,x:15,y:10,height:55,balcony:22,railing:true,plinth:4,cornice:3,
          openings:[panes('front',95,150,32,14,5,1),panes('left',70,100,32,14,3,1),door('right',110),panes('back',95,140,32,14,5,1)]},
        {width:140,depth:110,x:30,y:20,height:45,open:true,waist:12,panes:3,lean:10},
      ],
      railingStyle:'lattice',access:'stairs',accessWall:'right',accessAt:20,accessTo:'2',
      overhangFront:14,overhangBack:10,overhangLeft:12,overhangRight:12,
    },
  },
  {
    id: 'vip', name: 'VIP and hospitality',
    note: 'Three numbered pits, a panoramic lounge, front terrace and a side stair',
    building: {
      ...pitRow(3), depth: 160, height: 72, baseHeight: 6, door: 'panel', numbers: true, wallTexture: 'plain', plinth: 5,
      upper: [{ width: 330, depth: 130, x: 0, y: 30, height: 58, balcony: 25, railing: true, cornice: 4,
        openings: [55, 165, 275].map(at => panes('front', at, 88, 36, 12, 3, 1)).concat([
          panes('left', 65, 88, 36, 12, 3, 1), panes('back', 90, 110, 32, 16, 4, 1), panes('back', 240, 110, 32, 16, 4, 1), door('right', 100),
        ]),
      }],
      railingStyle: 'bars', access: 'stairs', accessWall: 'right', accessAt: 20, accessTo: '2',
      overhangFront: 16, overhangBack: 6, overhangLeft: 8, overhangRight: 8,
    },
  },
  {
    id: 'marshal', name: 'Marshal hut',
    note: 'Three-sided observation windows, a stepped entrance and a seamed shelter roof',
    building: {
      width: 120, depth: 100, height: 70, baseHeight: 6, door: 'none', wallTexture: 'boards', plinth: 4,
      roof: 'slope', rises: 'back', pitch: 12, roofTexture: 'seam',
      overhangFront: 16, overhangBack: 5, overhangLeft: 8, overhangRight: 8,
      openings: [{...door('front', 30),step:true}, panes('front', 84, 42, 30, 24, 2, 1),
        panes('left', 50, 68, 30, 24, 3, 1), panes('right', 50, 68, 30, 24, 3, 1), window('back', 50, 40, 24, 28)],
    },
  },
  {
    id: 'marshal-low',
    name: 'Low marshal post',
    note: 'A slatted cabin on legs, a ladder at the back, a slatted pergola roof on posts',
    building: { kind: 'marshalpost', roof: 'pergola' },
  },
  {
    id: 'marshal-shelter',
    name: 'Marshal shelter',
    note: 'A boarded waist wall on the ground, a tin roof on posts',
    building: { kind: 'marshalpost', width: 75, depth: 72, deckHeight: 0, wallHeight: 24, roomHeight: 55, walls: 'boards', ladder: false, numbers: false },
  },
  {
    id: 'marshal-tall',
    name: 'Tall marshal post',
    note: 'A cabin high on legs, a board all round for a sign, a ladder',
    building: { kind: 'marshalpost', width: 72, depth: 65, deckHeight: 120, wallHeight: 26, roomHeight: 48, fall: 6, walls: 'plain', roof: 'flat', number: 5 },
  },
  {
    id: 'hut-brick',
    name: 'Brick hut',
    note: 'Bricks, windows of small panes with sills and lintels, a panelled door with a step, a chimney, gutters and a downpipe',
    building: {
      width: 110,
      depth: 80,
      height: 56,
      baseHeight: 6,
      door: 'none',
      wallTexture: 'brick',
      roof: 'gable',
      ridge: 'depth',
      pitch: 30,
      roofTexture: 'shingle',
      overhangFront: 5,
      overhangBack: 5,
      overhangLeft: 4,
      overhangRight: 4,
      openings: [{ ...door('front', 24), step: true, leaf: 'panels' }, trims(panes('front', 72, 44, 28, 10, 4, 2)), trims(panes('left', 40, 44, 28, 10, 4, 2)), trims(panes('right', 40, 44, 28, 10, 4, 2))],
      chimney: { x: 55, y: 62, width: 10, depth: 8, height: 12 }, gutters: true, downpipes: 'left',
    },
  },
  {
    id: 'hut-first-aid',
    name: 'First aid hut',
    note: 'A small brick hut, a standing-seam roof, a step at the door',
    building: {
      width: 85,
      depth: 70,
      height: 54,
      baseHeight: 6,
      door: 'none',
      wallTexture: 'brick',
      roof: 'gable',
      ridge: 'width',
      pitch: 30,
      roofTexture: 'seam',
      overhangFront: 4,
      overhangBack: 4,
      overhangLeft: 5,
      overhangRight: 5,
      openings: [{ ...door('front', 24), step: true, leaf: 'panels' }, trims(panes('front', 60, 26, 24, 16, 2, 3)), trims(panes('right', 35, 30, 24, 16, 2, 3))],
    },
  },
  {
    id: 'hut-large',
    name: 'Large marshal hut',
    note: 'Wooden planks, a band of windows onto the track, a seamed roof falling to the front',
    building: {
      width: 130,
      depth: 95,
      height: 55,
      baseHeight: 6,
      door: 'none',
      wallTexture: 'planks',
      roof: 'slope',
      rises: 'back',
      pitch: 10,
      roofTexture: 'seam',
      overhangFront: 8,
      overhangBack: 4,
      overhangLeft: 4,
      overhangRight: 4,
      openings: [panes('front', 26, 30, 26, 18, 1, 2), panes('front', 62, 30, 26, 18, 1, 2), panes('front', 98, 30, 26, 18, 1, 2), panes('left', 30, 30, 26, 18, 1, 2), { ...door('right', 25), step: true }, panes('right', 66, 30, 26, 18, 2, 2)],
    },
  },
  {
    id: 'hut-legs',
    name: 'Marshal hut on legs',
    note: 'A cabin on knee-braced legs, windows of small panes, a staircase up the side',
    building: {
      width: 80,
      depth: 70,
      height: 48,
      baseHeight: 5,
      door: 'none',
      roof: 'slope',
      rises: 'back',
      pitch: 10,
      overhangFront: 8,
      overhangBack: 3,
      overhangLeft: 4,
      overhangRight: 4,
      standType: 'legs',
      standSize: 8,
      standHeight: 60,
      standBraces: true,
      access: 'stairs',
      accessWall: 'right',
      accessAt: -40,
      accessTo: 'base',
      openings: [panes('front', 40, 60, 18, 24, 6, 2), panes('left', 35, 50, 18, 24, 4, 2), { ...door('right', 47), height: 40 }],
    },
  },
  {
    id: 'hut-frames',
    name: 'Marshal hut on frames',
    note: 'An open cabin on braced frames, a curved roof, a staircase up the side',
    building: {
      width: 75,
      depth: 70,
      height: 50,
      baseHeight: 5,
      door: 'none',
      wallTexture: 'planks',
      open: true,
      waist: 24,
      panes: 2,
      arch: 6,
      ridge: 'width',
      overhangFront: 6,
      overhangBack: 6,
      overhangLeft: 4,
      overhangRight: 4,
      standType: 'frames',
      standHeight: 70,
      access: 'stairs',
      accessWall: 'left',
      accessAt: -44,
      accessTo: 'base',
    },
  },
  {
    id: 'post-box',
    name: 'Marshal post on a frame',
    note: 'A closed box on braced frames, a glazed cab on top at the back',
    building: {
      width: 110,
      depth: 80,
      height: 32,
      baseHeight: 5,
      door: 'none',
      standType: 'frames',
      standHeight: 45,
      upper: [{ width: 64, depth: 60, x: 40, y: 20, height: 40, open: true, waist: 10, panes: 3 }],
      overhangFront: 4,
      overhangBack: 4,
      overhangLeft: 4,
      overhangRight: 4,
    },
  },
  {
    id: 'hut-tower',
    name: 'Brick marshal tower',
    note: 'A brick tower, an open cab on top with a parapet in front, a roof falling to the back',
    building: {
      width: 60,
      depth: 60,
      height: 80,
      baseHeight: 6,
      door: 'none',
      wallTexture: 'brick',
      openings: [door('back', 30), window('front', 30, 20, 16, 50)],
      upper: [{ width: 60, depth: 60, x: 0, y: 0, height: 42, balcony: 16, railing: true, open: true, waist: 10, panes: 2 }],
      railingStyle: 'solid',
      roof: 'slope',
      rises: 'back',
      pitch: 12,
      overhangFront: 22,
      overhangBack: 4,
      overhangLeft: 4,
      overhangRight: 4,
    },
  },
  {
    id: 'container-crane',
    name: 'Container crane',
    note: 'A ship-to-shore crane straddling the track: legs on bogies, a portal beam over the road, a long trussed boom out over the water, a machinery house, a trolley and cab with the spreader on its ropes, an A-frame with stays',
    building: { kind: 'containercrane' },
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
    note: 'Steps up to a landing, handrails each side, a board on the front rail',
    building: { kind: 'flagpost' },
  },
  {
    id: 'tower-pyramid',
    name: 'Tower with a pyramid roof',
    note: 'Two storeys, windows all round, a tiled pyramid roof',
    building: {
      width: 80,
      depth: 80,
      height: 60,
      baseHeight: 6,
      door: 'none',
      openings: [door('front', 25), window('front', 58, 20, 26, 22), window('left', 40, 30, 22, 26), window('right', 40, 30, 22, 26)],
      upper: [{ height: 45, cornice: 4, pilasters: 40, openings: [window('front', 40, 46, 24, 12), window('back', 40, 46, 24, 12), window('left', 40, 46, 24, 12), window('right', 40, 46, 24, 12)] }],
      plinth: 6,
      cornice: 5,
      pilasters: 40,
      roof: 'hip',
      pitch: 35,
      roofTexture: 'tile',
      overhangFront: 6,
      overhangBack: 6,
      overhangLeft: 6,
      overhangRight: 6,
    },
  },
  {
    id: 'booth-column',
    name: 'Booth on a column',
    note: 'An open cabin high on a tapered column, a tin roof',
    building: { width: 75, depth: 70, height: 48, baseHeight: 6, door: 'none', open: true, waist: 22, standType: 'column', standHeight: 100, standSize: 24, standTaper: 70, access: 'ladder', accessWall: 'right', accessAt: 35, accessTo: 'base', roof: 'slope', rises: 'back', pitch: 12, overhangFront: 10, overhangLeft: 4, overhangRight: 4, roofTexture: 'metal' },
  },
  {
    id: 'camera-tower',
    name: 'Camera tower',
    note: 'An open platform on a braced tower',
    building: { width: 90, depth: 90, height: 40, baseHeight: 5, door: 'none', open: true, waist: 18, standType: 'tower', standHeight: 110, standSize: 70, access: 'ladder', accessWall: 'back', accessAt: 45, accessTo: 'base', overhangFront: 5, overhangBack: 5, overhangLeft: 5, overhangRight: 5 },
  },
  {
    id: 'press-tower',
    name: 'Press tower',
    note: 'An open room on a round column, a flat roof reaching out',
    building: { width: 100, depth: 90, height: 50, baseHeight: 6, door: 'none', open: true, waist: 24, standType: 'column', standShape: 'round', standHeight: 80, standSize: 40, standTaper: 20, access: 'stairs', accessWall: 'right', accessAt: -42, accessTo: 'base', overhangFront: 8, overhangBack: 8, overhangLeft: 8, overhangRight: 8 },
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
    note: 'Two hatches side by side, a two-sided roof, a billboard over it',
    building: {
      width: 290,
      depth: 80,
      height: 100,
      baseHeight: 4,
      door: 'none',
      roof: 'gable',
      ridge: 'width',
      pitch: 20,
      wallTexture: 'planks',
      openings: [hatch('front', 75, 90, 34, 34, true), hatch('front', 215, 90, 34, 34, true), door('back', 145, false)],
      overhangFront: 6,
      overhangBack: 4,
      sign: 'billboard',
      signWidth: 180,
      signHeight: 40,
    },
  },
  {
    id: 'stall-kiosk', name: 'Refreshment kiosk',
    note: 'Two serving faces with counters, propped awnings, boarded walls, a framed side window, a roof falling to the back and a sign on it',
    building: {
      width: 150, depth: 110, height: 82, baseHeight: 4, door: 'none',
      roof: 'slope', rises: 'front', pitch: 12, roofTexture: 'seam', wallTexture: 'boards', plinth: 5,
      openings: [hatch('front', 75, 108, 30, 32), hatch('left', 55, 58, 30, 32), {...panes('right', 55, 30, 28, 34, 2, 2), ledge: true}, {...door('back', 75), step: true, leaf: 'planks'}],
      overhangFront: 10, overhangBack: 5, overhangLeft: 6, overhangRight: 6, sign: 'billboard', signWidth: 120, signHeight: 24,
    },
  },
  {
    id: 'stall-tickets',
    name: 'Ticket office',
    note: 'Two small hatches with flaps, a flat roof with a billboard on it, a planked door; print two for a pair',
    building: {
      width: 95,
      depth: 85,
      height: 76,
      baseHeight: 4,
      door: 'none',
      wallTexture: 'planks',
      openings: [hatch('front', 28, 30, 24, 30), hatch('front', 67, 30, 24, 30), { ...door('back', 47.5, false), leaf: 'planks' }],
      overhangFront: 8,
      overhangBack: 4,
      overhangLeft: 4,
      overhangRight: 4,
      sign: 'billboard',
      signWidth: 64,
      signHeight: 32,
    },
  },
  {
    id: 'timing', name: 'Timing box',
    note: 'A panoramic officials’ cabin on braced supports, with access stairs and a roof sign',
    building: {
      width: 145, depth: 105, height: 62, baseHeight: 6, door: 'none', wallTexture: 'planks', plinth: 4, cornice: 4,
      standType: 'frames', standHeight: 40, standSize: 10, access: 'stairs', accessWall: 'back', accessAt: 30, accessTo: 'base',
      openings: [panes('front', 72.5, 112, 30, 20, 4, 1), panes('left', 52.5, 72, 30, 20, 3, 1),
        panes('right', 52.5, 72, 30, 20, 3, 1), door('back', 96)],
      overhangFront: 14, overhangBack: 5, overhangLeft: 8, overhangRight: 8, sign: 'billboard', signWidth: 110, signHeight: 18,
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
    note: 'Six rows of benches, an aisle, open to the sky',
    building: { kind: 'grandstand', length: 240, rows: 6, aisles: 1 },
  },
  {
    id: 'stand-covered',
    name: 'Covered grandstand',
    note: 'Eight rows under a canopy on posts',
    building: { kind: 'grandstand', length: 320, rows: 8, aisles: 2, roof: 'canopy' },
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
    note: 'Steel lattice legs and beam, a board on top',
    building: { kind: 'gantry', type: 'start', members: 'lattice', lights: 0, boardHeight: 22 },
  },
  {
    id: 'gantry-timber',
    name: 'Start gantry, timber',
    note: 'Open legs and girders of chunky beams, a board of planks',
    building: { kind: 'gantry', type: 'start', members: 'timber', lights: 0, boardHeight: 22 },
  },
  {
    id: 'gantry-half',
    name: 'Half gantry',
    note: 'One leg, a beam with a board reaching out over the road',
    building: { kind: 'gantry', type: 'half' },
  },
  {
    id: 'gantry-sign',
    name: 'Half gantry, box sign',
    note: 'A lattice tower, a box sign on top reaching out over the road',
    building: { kind: 'gantry', type: 'half', members: 'lattice', sign: true, boardHeight: 40, reach: 140, clearance: 90 },
  },
  {
    id: 'footbridge',
    name: 'Footbridge',
    note: 'A walkway over the track, a staircase at each side',
    building: { kind: 'gantry', type: 'bridge' },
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
    note: 'A tall shaft, a band of glazing leaning out at the top, an open terrace over it',
    building: {
      width: 70,
      depth: 70,
      height: 150,
      baseHeight: 6,
      door: 'none',
      wallTexture: 'block',
      openings: [door('front', 35), window('left', 35, 16, 22, 30, false), window('left', 35, 16, 22, 70, false), window('left', 35, 16, 22, 110, false), window('back', 35, 16, 22, 110, false)],
      upper: [
        { width: 70, depth: 70, x: 0, y: 0, height: 30, wallTexture: 'block', open: true, waist: 8, panes: 4, lean: 20 },
        { width: 70, depth: 70, x: 0, y: 0, height: 34, wallTexture: 'block', open: true, waist: 14, panes: 1 },
      ],
      overhangFront: 8,
      overhangBack: 8,
      overhangLeft: 8,
      overhangRight: 8,
    },
  },
  {
    id: 'walkway-towers',
    name: 'Towers with a walkway',
    note: 'Two towers with pyramid roofs, a glazed walkway between them',
    building: { kind: 'walkway', length: 120, towers: true, towerHeight: 120, clearance: 75, panes: 4 },
  },
  {
    id: 'crosswalk',
    name: 'Control tower and crosswalk',
    note: 'A crosswalk high over the track between two towers, a control cab on the right one',
    building: { kind: 'walkway', length: 180, width: 34, height: 26, waist: 6, panes: 8, clearance: 150, towers: true, towerWidth: 64, towerDepth: 64, towerHeight: 190, towerRoof: 'flat', towerCab: 'right' },
  },
  {
    id: 'stand-curved',
    name: 'Curved grandstand',
    note: 'Round the outside of a bend, facing into it',
    building: { kind: 'grandstand', rows: 5, aisles: 2, curve: { radius: 450, angle: 45, facing: 'in' } },
  },
  // Circuit buildings after the Scaleform library's racing templates, at 1:32.
  {
    id: 'scrutineering',
    name: 'Scrutineering bay',
    note: 'A drive-through bay under a sawtooth roof, concrete blocks, an inspection desk and a tool chest',
    building: {
      width: 147, depth: 188, height: 105, baseHeight: 6, door: 'none', wallTexture: 'block',
      roof: 'sawtooth', rises: 'back', teeth: 2, pitch: 12, roofTexture: 'seam',
      overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      openings: [
        { wall: 'front', type: 'door', at: 73.5, width: 99, height: 85, sill: 0, frame: true },
        { wall: 'back', type: 'door', at: 73.5, width: 99, height: 85, sill: 0, frame: true },
        { ...panes('left', 68, 66, 28, 46, 2, 1), ledge: true },
        { ...door('right', 41), height: 62, leaf: 'panels' },
        { ...panes('right', 126, 55, 29, 45, 2, 1), ledge: true },
      ],
      sign: 'fascia', signWidth: 110, signHeight: 12, signText: 'SCRUTINEERING',
      props: [{ type: 'tool-chest', x: 8, y: 80, rotation: 90, storey: 0 }, { type: 'counter', x: 126, y: 112, rotation: 90, storey: 0 }],
    },
  },
  {
    id: 'tyre-depot',
    name: 'Tyre service depot',
    note: 'A fitting bay and a door under a three-tooth sawtooth roof, corrugated walls, tyre stacks and a balancing bench',
    building: {
      width: 181, depth: 142, height: 105, baseHeight: 6, door: 'none', wallTexture: 'metal',
      roof: 'sawtooth', rises: 'back', teeth: 3, pitch: 20, roofTexture: 'seam',
      overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      openings: [
        { wall: 'front', type: 'door', at: 61.5, width: 90, height: 83, sill: 0, frame: true },
        { ...door('front', 148), height: 62, leaf: 'plain' },
        panes('back', 83, 81, 25, 47, 3, 1),
        panes('right', 82, 52, 25, 47, 2, 1),
      ],
      sign: 'fascia', signWidth: 92, signHeight: 12, signText: 'TYRES',
      props: [
        { type: 'tyre-stack', x: 150, y: 30, storey: 0 }, { type: 'tyre-stack', x: 150, y: 70, storey: 0 },
        { type: 'workbench', x: 20, y: 118, storey: 0 }, { type: 'tyre-stack', x: 192, y: 20, storey: -1 },
      ],
    },
  },
  {
    id: 'briefing-hall',
    name: 'Drivers’ briefing hall',
    note: 'A brick hall under a corrugated barrel vault, a double door, paired windows down both sides and rows of tables',
    building: {
      width: 161, depth: 188, height: 98, baseHeight: 6, door: 'none', wallTexture: 'brick',
      roof: 'vault', ridge: 'depth', rise: 32, roofTexture: 'metal',
      overhangFront: 5, overhangBack: 5, overhangLeft: 3, overhangRight: 3,
      openings: [
        { ...door('front', 80.5), width: 42, height: 69, leaf: 'panels', lintel: true },
        ...['left', 'right'].flatMap((w) => [49, 135].map((at) => ({ ...panes(w, at, 56, 34, 36, 2, 2), ledge: true, lintel: true }))),
      ],
      sign: 'fascia', signWidth: 90, signHeight: 12, signText: 'BRIEFING',
      props: [46, 86, 126].flatMap((y) => [{ type: 'table', x: 25, y, storey: 0 }, { type: 'table', x: 106, y, storey: 0 }]),
    },
  },
  {
    id: 'recovery-garage',
    name: 'Recovery garage',
    note: 'A tall corrugated garage for the recovery truck: a wide bay, a side door, high windows, a tool chest and a crate',
    building: {
      width: 177, depth: 191, height: 131, baseHeight: 6, door: 'none', wallTexture: 'metal',
      roof: 'gable', ridge: 'depth', pitch: 22, roofTexture: 'metal',
      overhangFront: 6, overhangBack: 6, overhangLeft: 5, overhangRight: 5,
      openings: [
        { wall: 'front', type: 'door', at: 74, width: 113, height: 105, sill: 0, frame: true },
        { ...door('front', 152), width: 27, height: 68, leaf: 'plain' },
        panes('left', 103, 81, 27, 80, 3, 1),
        panes('right', 103, 81, 27, 80, 3, 1),
      ],
      sign: 'fascia', signWidth: 115, signHeight: 13, signText: 'RESCUE',
      gutters: true, downpipes: 'right',
      props: [{ type: 'tool-chest', x: 20, y: 160, storey: 0 }, { type: 'crate', x: 135, y: 160, storey: 0 }],
    },
  },
  {
    id: 'paddock-club',
    name: 'Paddock clubhouse',
    note: 'Brick, arched windows and an arched panelled door, a tiled roof, a chimney, gutters and a downpipe',
    building: {
      width: 188, depth: 119, height: 94, baseHeight: 6, door: 'none', wallTexture: 'brick',
      roof: 'gable', ridge: 'width', pitch: 36, roofTexture: 'tile',
      overhangFront: 7, overhangBack: 7, overhangLeft: 6, overhangRight: 6,
      openings: [
        { ...panes('front', 41, 42, 45, 24, 2, 2), shape: 'arch', ledge: true, lintel: true },
        { ...panes('front', 147, 42, 45, 24, 2, 2), shape: 'arch', ledge: true, lintel: true },
        { ...door('front', 94), width: 33, height: 66, shape: 'arch', leaf: 'panels', lintel: true, step: true },
        { ...panes('left', 59.5, 43, 39, 25, 2, 2), ledge: true },
        { ...panes('right', 59.5, 43, 39, 25, 2, 2), ledge: true },
        { ...door('back', 143), leaf: 'planks' },
        { ...panes('back', 68, 45, 36, 27, 2, 2), ledge: true },
      ],
      chimney: { x: 150, y: 59.5, width: 14, depth: 10, height: 16 }, gutters: true, downpipes: 'left',
    },
  },
  {
    id: 'podium-pavilion',
    name: 'Podium pavilion',
    note: 'An open pavilion of concrete blocks under a corrugated lean-to roof, the winners’ podium inside',
    building: {
      width: 186, depth: 102, height: 105, baseHeight: 6, door: 'none', wallTexture: 'block',
      roof: 'slope', rises: 'back', pitch: 10, roofTexture: 'metal',
      overhangFront: 10, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      openings: [
        { wall: 'front', type: 'door', at: 93, width: 166, height: 86, sill: 0, frame: false },
        window('left', 51, 75, 52, 23, false),
        window('right', 51, 75, 52, 23, false),
      ],
      sign: 'fascia', signWidth: 97, signHeight: 11, signText: 'PODIUM',
      props: [{ type: 'podium', x: 72, y: 40, storey: 0 }],
    },
  },
  {
    id: 'parc-ferme',
    name: 'Parc fermé checkpoint',
    note: 'A small planked checkpoint under a shingled roof, crowd barriers and a pit board beside it',
    building: {
      width: 83, depth: 72, height: 86, baseHeight: 6, door: 'none', wallTexture: 'planks',
      roof: 'gable', ridge: 'width', pitch: 32, roofTexture: 'shingle',
      overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4,
      openings: [
        { ...panes('front', 41.5, 53, 34, 32, 2, 1), ledge: true },
        { ...door('right', 44), width: 27, height: 62, leaf: 'planks' },
        panes('left', 36, 36, 31, 33, 1, 1),
      ],
      sign: 'fascia', signWidth: 60, signHeight: 10, signText: 'PARC FERME',
      props: [
        { type: 'barrier', x: 93, y: 0, rotation: 90, storey: -1 },
        { type: 'barrier', x: 93, y: 44, rotation: 90, storey: -1 },
        { type: 'pit-board', x: 108, y: 30, storey: -1 },
      ],
    },
  },
  {
    id: 'paddock-diner',
    name: 'Paddock diner',
    note: 'An eight-sided diner of corrugated metal, a window in every side but its door, a flat roof',
    building: {
      kind: 'footprint', shape: 'octagon', width: 153, depth: 133, height: 91, baseHeight: 6, overhang: 5, wallTexture: 'metal',
      openings: [
        shell('edge-1', 'window', 37.5, 48, 32, 32, 2, 1),
        ...[2, 4, 6, 8].map((k) => shell('edge-' + k, 'window', 27.5, 30, 32, 32, 1, 1)),
        shell('edge-3', 'door', 27.5, 30, 67, 0),
        shell('edge-5', 'window', 37.5, 48, 32, 32, 2, 1),
        shell('edge-7', 'window', 27.5, 30, 32, 32, 1, 1),
      ],
    },
  },
  {
    id: 'timing-rotunda',
    name: 'Timing rotunda',
    note: 'An eight-sided brick tower of three storeys, arched windows all round, a cone roof',
    building: {
      kind: 'footprint', shape: 'octagon', width: 169, depth: 169, height: 86, baseHeight: 6, overhang: 6, wallTexture: 'brick', roofShape: 'hip', pitch: 35,
      openings: [
        { ...shell('edge-1', 'door', 35, 30, 66, 0), shape: 'arch', leaf: 'panels' },
        ...[3, 5, 7].map((k) => ({ ...shell('edge-' + k, 'window', 35, 30, 44, 22, 2, 2), shape: 'arch', ledge: true })),
      ],
      upper: [74, 74].map(() => ({ height: 74, wallTexture: 'brick', openings: [1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ ...shell('edge-' + k, 'window', 35, 30, 40, 20, 2, 2), shape: 'arch', ledge: true })) })),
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
    note: 'Five rows of benches with backs on the table and five more on an upper tier behind them, raised on braced frames, a staircase up each end, railings',
    building: { kind: 'grandstand', length: 360, rows: 5, upperTier: 5, aisles: 2, backHeight: 12, backrests: true, stairs: 'both', railings: true },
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
    note: 'Three planked bays side by side, each open at the front under its own gable',
    building: {
      kind: 'sections',
      sections: ['s1', 's2', 's3'].map((id, i) => ({
        id, name: ['West bay', 'Centre bay', 'East bay'][i], parent: i ? ['s1', 's2'][i - 1] : null, side: 'right', offset: 0,
        width: 147, depth: 123, height: 80, roofType: 'gable', pitch: 32, ridge: 'depth', rises: 'back', overhang: 6,
        wallTexture: 'planks',
        openings: [shell('front', 'door', 73.5, 117, 66, 0)],
      })),
    },
  },
  {
    id: 'score-beacon',
    name: 'Lap-scoring beacon',
    note: 'A slim concrete tower of four storeys, the first three places lettered up its front, a ladder up the back',
    building: {
      width: 97, depth: 74, height: 89, baseHeight: 6, door: 'none', wallTexture: 'block',
      overhangFront: 7, overhangBack: 7, overhangLeft: 7, overhangRight: 7,
      openings: [{ ...door('left', 37) }, panes('front', 48.5, 52, 27, 28, 2, 1), window('right', 37, 24, 28, 32)],
      sign: 'fascia', signWidth: 70, signHeight: 13, signText: 'LAPS',
      upper: [['P3', '28'], ['P2', '16'], ['P1', '07']].map(([p, n]) => ({
        height: 81, wallTexture: 'plain',
        lettering: [{ wall: 'front', text: p + ' ' + n, at: 48.5, up: 40, height: 18 }],
        openings: [window('right', 37, 18, 26, 34), ...(p === 'P3' ? [{ ...door('back', 40), leaf: 'plain' }] : [])],
      })),
      access: 'ladder', accessWall: 'back', accessAt: 75, accessTo: '2',
    },
  },
  // More after the Scaleform library's racing templates and circuit packs.
  {
    id: 'commentary-booth',
    name: 'Commentary booth',
    note: 'A metal cabin on braced frames, wide windows to the track, a broadcast desk inside, a staircase up the back',
    building: {
      width: 150, depth: 78, height: 70, baseHeight: 5, door: 'none', wallTexture: 'metal',
      roof: 'slope', rises: 'back', pitch: 10, roofTexture: 'metal',
      overhangFront: 10, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      standType: 'frames', standHeight: 45, standSize: 10,
      openings: [
        panes('front', 40, 62, 26, 34, 3, 1),
        panes('front', 110, 62, 26, 34, 3, 1),
        panes('left', 39, 46, 26, 34, 2, 1),
        { ...door('right', 39), leaf: 'plain' },
      ],
      access: 'stairs', accessWall: 'back', accessAt: 20, accessTo: 'base',
      props: [{ type: 'counter', x: 75, y: 18, storey: 0 }],
    },
  },
  {
    id: 'ticket-office',
    name: 'Circuit ticket office',
    note: 'A brick office under a tiled hip roof, two ticket hatches with counters, a sign over them, a queue barrier',
    building: {
      width: 150, depth: 86, height: 86, baseHeight: 6, door: 'none', wallTexture: 'brick',
      roof: 'hip', pitch: 30, roofTexture: 'tile',
      overhangFront: 6, overhangBack: 6, overhangLeft: 6, overhangRight: 6,
      openings: [
        { ...hatch('front', 39, 35, 30, 30), flap: false },
        { ...hatch('front', 111, 35, 30, 30), flap: false },
        { ...door('right', 43), leaf: 'panels' },
        { ...panes('left', 43, 30, 34, 30, 2, 2), ledge: true },
        { ...panes('back', 75, 30, 34, 30, 2, 2), ledge: true },
      ],
      sign: 'fascia', signWidth: 100, signHeight: 12, signText: 'TICKETS',
      props: [{ type: 'barrier', x: 45, y: -40, storey: -1 }],
    },
  },
  {
    id: 'starter-tower',
    name: 'Flag starter’s tower',
    note: 'Three plastered storeys, the top one open to the track behind a balcony, START lettered under it',
    building: {
      width: 112, depth: 94, height: 84, baseHeight: 6, door: 'none',
      overhangFront: 6, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      openings: [{ ...door('left', 55), leaf: 'panels' }, panes('front', 56, 62, 35, 32, 2, 1), window('right', 47, 38, 36, 30)],
      upper: [
        { height: 84, lettering: [{ wall: 'front', text: 'START', at: 56, up: 63, height: 18 }], openings: [panes('front', 56, 66, 26, 20, 2, 1), window('left', 47, 38, 32, 30)] },
        { height: 72, balcony: 30, railing: true, open: true, waist: 26, panes: 3 },
      ],
    },
  },
  {
    id: 'marshal-lookout',
    name: 'Corner marshal lookout',
    note: 'A marshal cabin high on its post at a corner, a tin roof, sector number 4, a ladder up',
    building: { kind: 'marshalpost', width: 108, depth: 83, deckHeight: 145, wallHeight: 26, roomHeight: 60, fall: 8, walls: 'boards', roof: 'tin', number: 4 },
  },
  {
    id: 'press-gallery',
    name: 'Pit-lane press gallery',
    note: 'A long gallery on four legs over the pit lane, three-pane windows along the track, PRESS and RADIO lettered, a staircase up the back',
    building: {
      width: 325, depth: 92, height: 78, baseHeight: 5, door: 'none', wallTexture: 'metal',
      roof: 'flat', roofTexture: 'seam',
      overhangFront: 12, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      standType: 'legs', standHeight: 110, standSize: 14,
      openings: [
        panes('front', 81, 130, 25, 34, 3, 1),
        panes('front', 244, 130, 25, 34, 3, 1),
        panes('left', 46, 60, 25, 34, 1, 1),
        panes('right', 46, 60, 25, 34, 1, 1),
        { ...door('back', 280), leaf: 'plain' },
        panes('back', 120, 92, 32, 32, 2, 1),
      ],
      lettering: [{ wall: 'front', text: 'PRESS', at: 81, up: 68, height: 10 }, { wall: 'front', text: 'RADIO', at: 244, up: 68, height: 10 }],
      access: 'stairs', accessWall: 'back', accessAt: 60, accessTo: 'base',
    },
  },
  {
    id: 'finish-bridge',
    name: 'Finish-line bridge',
    note: 'The timekeepers’ cabin on four legs over the track, FINISH along its front, windows down both sides, a ladder up an end',
    building: {
      width: 300, depth: 66, height: 70, baseHeight: 6, door: 'none',
      overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      standType: 'legs', standHeight: 139, standSize: 14,
      openings: [
        ...[75, 225].map((at) => panes('front', at, 65, 24, 28, 2, 1)),
        ...[75, 225].map((at) => panes('back', at, 65, 24, 28, 2, 1)),
        { ...door('left', 33), leaf: 'plain' },
        window('right', 33, 36, 24, 28),
      ],
      sign: 'fascia', signWidth: 110, signHeight: 13, signText: 'FINISH',
      access: 'ladder', accessWall: 'left', accessAt: 33, accessTo: 'base',
    },
  },
  // Scaleform town and car buildings: begin
  {
    id: 'corner-shop',
    name: 'Corner shop',
    note: 'Two brick storeys, big shop windows on two sides, the sign over them, windows above',
    building: {'width': 262.5, 'depth': 212.5, 'height': 97.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'brick', 'roof': 'flat', 'roofRailing': true, 'railingStyle': 'solid', 'openings': [{'wall': 'front', 'type': 'window', 'at': 110.0, 'width': 131.0, 'height': 64.0, 'sill': 14.0, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'front', 'type': 'door', 'at': 231.0, 'width': 37.5, 'height': 78.0, 'sill': 0, 'frame': true, 'leaf': 'panels'}, {'wall': 'right', 'type': 'window', 'at': 106.0, 'width': 106.0, 'height': 64.0, 'sill': 14.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'door', 'at': 52.5, 'width': 29.0, 'height': 65.5, 'sill': 0, 'frame': true, 'leaf': 'planks'}], 'sign': 'fascia', 'signWidth': 175.0, 'signHeight': 13, 'signText': 'CORNER STORES', 'upper': [{'height': 90.5, 'wallTexture': 'brick', 'openings': [{'wall': 'front', 'type': 'window', 'at': 63.0, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'front', 'type': 'window', 'at': 199.5, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'right', 'type': 'window', 'at': 49.0, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'right', 'type': 'window', 'at': 163.5, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'back', 'type': 'window', 'at': 65.5, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'back', 'type': 'window', 'at': 131.0, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'back', 'type': 'window', 'at': 197.0, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'left', 'type': 'window', 'at': 59.5, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'left', 'type': 'window', 'at': 153.0, 'width': 35.0, 'height': 46.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}]}]},
  },
  {
    id: 'village-station',
    name: 'Village station',
    note: 'A long brick station under a tiled gable, arched windows and door, a chimney, a bench on the platform side',
    building: {'width': 375.0, 'depth': 156.0, 'height': 103.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'brick', 'roof': 'gable', 'ridge': 'width', 'pitch': 31, 'roofTexture': 'tile', 'overhangFront': 6, 'overhangBack': 6, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'front', 'type': 'window', 'at': 47.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch', 'ledge': true}, {'wall': 'front', 'type': 'window', 'at': 140.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch', 'ledge': true}, {'wall': 'front', 'type': 'window', 'at': 328.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch', 'ledge': true}, {'wall': 'front', 'type': 'door', 'at': 234.5, 'width': 35.0, 'height': 69.0, 'sill': 0, 'frame': true, 'shape': 'arch', 'leaf': 'panels'}, {'wall': 'right', 'type': 'window', 'at': 78.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch'}, {'wall': 'left', 'type': 'window', 'at': 78.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch'}, {'wall': 'back', 'type': 'window', 'at': 47.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch'}, {'wall': 'back', 'type': 'window', 'at': 140.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch'}, {'wall': 'back', 'type': 'window', 'at': 234.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch'}, {'wall': 'back', 'type': 'window', 'at': 328.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shape': 'arch'}], 'chimney': {'x': 281.0, 'y': 78.0, 'width': 14, 'depth': 12, 'height': 18}, 'gutters': true, 'downpipes': 'left', 'props': [{'type': 'table', 'x': 40, 'y': -40, 'storey': -1}]},
  },
  {
    id: 'canal-house',
    name: 'Canal house',
    note: 'A tall narrow brick house of three storeys, its stepped gable to the front, windows on every side',
    building: {'width': 169.0, 'depth': 250.0, 'height': 97.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'brick', 'roof': 'gable', 'ridge': 'depth', 'pitch': 45, 'roofTexture': 'tile', 'overhangFront': 0, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'gableFront': 'stepped', 'gableSteps': 3, 'openings': [{'wall': 'front', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'front', 'type': 'door', 'at': 127.0, 'width': 35.0, 'height': 69.0, 'sill': 0, 'frame': true, 'leaf': 'panels'}, {'wall': 'right', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'right', 'type': 'window', 'at': 187.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 127.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 187.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}], 'upper': [{'height': 84.5, 'wallTexture': 'brick', 'openings': [{'wall': 'front', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'front', 'type': 'window', 'at': 127.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'right', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'right', 'type': 'window', 'at': 187.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 127.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 187.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}]}, {'height': 81.0, 'wallTexture': 'brick', 'openings': [{'wall': 'front', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'front', 'type': 'window', 'at': 127.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'right', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'right', 'type': 'window', 'at': 187.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 127.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 187.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}]}], 'chimney': {'x': 84.5, 'y': 203.0, 'width': 12, 'depth': 10, 'height': 16}},
  },
  {
    id: 'engineering-works',
    name: 'Engineering works',
    note: 'An L-shaped corrugated works under a sawtooth roof, a wide door and windows all round',
    building: {'kind': 'footprint', 'shape': 'custom', 'points': [[0.0, 0.0], [437.5, 0.0], [437.5, 137.5], [210.0, 137.5], [210.0, 312.5], [0.0, 312.5]], 'height': 131.0, 'baseHeight': 6, 'overhang': 4, 'wallTexture': 'metal', 'roofShape': 'sawtooth', 'teeth': 3, 'pitch': 20, 'openings': [{'wall': 'edge-1', 'type': 'window', 'at': 44.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-1', 'type': 'window', 'at': 131.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-1', 'type': 'window', 'at': 306.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-1', 'type': 'window', 'at': 394.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-1', 'type': 'door', 'at': 219.0, 'width': 81.0, 'height': 100.0, 'sill': 0, 'frame': true}, {'wall': 'edge-2', 'type': 'window', 'at': 69.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-3', 'type': 'window', 'at': 57.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-3', 'type': 'window', 'at': 170.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-4', 'type': 'window', 'at': 44.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-4', 'type': 'window', 'at': 131.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-5', 'type': 'window', 'at': 52.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-5', 'type': 'window', 'at': 157.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-6', 'type': 'window', 'at': 52.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-6', 'type': 'window', 'at': 156.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-6', 'type': 'window', 'at': 260.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}]},
  },
  {
    id: 'watchtower',
    name: 'Watchtower',
    note: 'A round stone tower of three storeys under a cone roof, an arched door, narrow windows up it',
    building: {'kind': 'footprint', 'shape': 'round', 'sides': 12, 'width': 187.5, 'depth': 187.5, 'height': 94.0, 'baseHeight': 6, 'overhang': 6, 'wallTexture': 'stone', 'roofShape': 'hip', 'pitch': 42, 'openings': [{'wall': 'edge-1', 'type': 'door', 'at': 24, 'width': 22, 'height': 56, 'sill': 0, 'frame': true, 'shape': 'arch'}], 'upper': [{'height': 87.5, 'wallTexture': 'stone', 'openings': [{'wall': 'edge-1', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}, {'wall': 'edge-4', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}, {'wall': 'edge-7', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}, {'wall': 'edge-10', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}]}, {'height': 84.5, 'wallTexture': 'stone', 'openings': [{'wall': 'edge-1', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}, {'wall': 'edge-4', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}, {'wall': 'edge-7', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}, {'wall': 'edge-10', 'type': 'window', 'at': 24, 'width': 12, 'height': 28, 'sill': 26, 'frame': false, 'shape': 'arch'}]}]},
  },
  {
    id: 'trackside-garage',
    name: 'Trackside garage',
    note: 'A corrugated garage under a lean-to roof, a wide door and windows all round',
    building: {'width': 250.0, 'depth': 187.5, 'height': 119.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'metal', 'roof': 'slope', 'rises': 'front', 'pitch': 12, 'roofTexture': 'metal', 'overhangFront': 6, 'overhangBack': 6, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'front', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'front', 'type': 'door', 'at': 175.0, 'width': 106.0, 'height': 81.0, 'sill': 0, 'frame': true}, {'wall': 'right', 'type': 'window', 'at': 47.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'right', 'type': 'window', 'at': 140.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 62.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 187.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 47.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 140.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}]},
  },
  {
    id: 'research-habitat',
    name: 'Research habitat',
    note: 'An eight-sided concrete habitat under a dome, a window in every side but its door',
    building: {'kind': 'footprint', 'shape': 'octagon', 'width': 181.0, 'depth': 181.0, 'height': 100.0, 'baseHeight': 6, 'overhang': 3, 'wallTexture': 'block', 'roofShape': 'dome', 'domeRise': 47.0, 'openings': [{'wall': 'edge-1', 'type': 'door', 'at': 42.0, 'width': 35.0, 'height': 69.0, 'sill': 0, 'frame': true}, {'wall': 'edge-2', 'type': 'window', 'at': 34.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-3', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-4', 'type': 'window', 'at': 34.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-5', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-6', 'type': 'window', 'at': 34.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-7', 'type': 'window', 'at': 42.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-8', 'type': 'window', 'at': 34.5, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}]},
  },
  {
    id: 'timber-cottage',
    name: 'Timber cottage',
    note: 'A planked cottage under a shingled gable, a chimney, windows with shutters',
    building: {'width': 219.0, 'depth': 156.0, 'height': 84.5, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'planks', 'roof': 'gable', 'ridge': 'width', 'pitch': 40, 'roofTexture': 'shingle', 'overhangFront': 6, 'overhangBack': 6, 'overhangLeft': 6, 'overhangRight': 6, 'openings': [{'wall': 'front', 'type': 'window', 'at': 55.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'shutters': true}, {'wall': 'front', 'type': 'door', 'at': 164.0, 'width': 35.0, 'height': 69.0, 'sill': 0, 'frame': true, 'leaf': 'planks'}, {'wall': 'right', 'type': 'window', 'at': 78.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 78.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 55.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 164.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}], 'chimney': {'x': 37.5, 'y': 78.0, 'width': 14, 'depth': 12, 'height': 16}},
  },
  {
    id: 'townhouse',
    name: 'Terraced townhouse',
    note: 'Three plastered storeys under a shingled mansard with dormers, a cornice, windows front and back',
    building: {'width': 181.0, 'depth': 172.0, 'height': 100.0, 'baseHeight': 6, 'door': 'none', 'cornice': 4, 'roof': 'mansard', 'pitch': 30, 'lowerPitch': 70, 'roofTexture': 'shingle', 'overhangFront': 3, 'overhangBack': 3, 'overhangLeft': 3, 'overhangRight': 3, 'openings': [{'wall': 'front', 'type': 'window', 'at': 45.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'front', 'type': 'door', 'at': 136.0, 'width': 35.0, 'height': 69.0, 'sill': 0, 'frame': true, 'leaf': 'panels', 'step': true}, {'wall': 'right', 'type': 'window', 'at': 43.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'right', 'type': 'window', 'at': 129.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 45.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 136.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 43.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 129.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}], 'upper': [{'height': 90.5, 'openings': [{'wall': 'front', 'type': 'window', 'at': 45.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'front', 'type': 'window', 'at': 136.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'right', 'type': 'window', 'at': 43.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'right', 'type': 'window', 'at': 129.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'back', 'type': 'window', 'at': 45.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'back', 'type': 'window', 'at': 136.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'left', 'type': 'window', 'at': 43.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'left', 'type': 'window', 'at': 129.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}]}, {'height': 84.5, 'openings': [{'wall': 'front', 'type': 'window', 'at': 45.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'front', 'type': 'window', 'at': 136.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'right', 'type': 'window', 'at': 43.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'right', 'type': 'window', 'at': 129.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'back', 'type': 'window', 'at': 45.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'back', 'type': 'window', 'at': 136.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'left', 'type': 'window', 'at': 43.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}, {'wall': 'left', 'type': 'window', 'at': 129.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2, 'ledge': true}]}], 'dormers': [{'x': 90.5, 'y': 10, 'width': 26, 'height': 16}]},
  },
  {
    id: 'drag-timing-booth',
    name: 'Drag strip timing booth',
    note: 'The timing booth at a drag strip start: windows to the lanes, a door at the side, DRAG TIMING along its front',
    building: {'width': 108.0, 'depth': 83.0, 'height': 82.5, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'metal', 'roof': 'flat', 'overhangFront': 5, 'overhangBack': 5, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'front', 'type': 'window', 'at': 53.0, 'width': 79.0, 'height': 31.0, 'sill': 31.0, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 41.5, 'width': 59.0, 'height': 31.0, 'sill': 31.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'right', 'type': 'door', 'at': 45.0, 'width': 27.0, 'height': 64.0, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'back', 'type': 'window', 'at': 38.0, 'width': 37.0, 'height': 24.0, 'sill': 37.5, 'frame': true, 'across': 2, 'up': 1}], 'sign': 'fascia', 'signWidth': 79.0, 'signHeight': 11, 'signText': 'DRAG TIMING'},
  },
  {
    id: 'hillclimb-lodge',
    name: 'Hillclimb start lodge',
    note: 'A planked start lodge under a shingled gable, shuttered windows, HILLCLIMB over them',
    building: {'width': 137.0, 'depth': 102.0, 'height': 82.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'planks', 'roof': 'gable', 'ridge': 'width', 'pitch': 36, 'roofTexture': 'shingle', 'overhangFront': 8, 'overhangBack': 8, 'overhangLeft': 8, 'overhangRight': 8, 'openings': [{'wall': 'front', 'type': 'window', 'at': 57.5, 'width': 81.0, 'height': 29.5, 'sill': 31.0, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 49.0, 'width': 64.0, 'height': 31.0, 'sill': 31.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'right', 'type': 'door', 'at': 51.0, 'width': 28.0, 'height': 64.0, 'sill': 0, 'frame': true, 'leaf': 'planks'}, {'wall': 'back', 'type': 'window', 'at': 56.0, 'width': 38.0, 'height': 27.0, 'sill': 37.5, 'frame': true, 'across': 2, 'up': 1}], 'sign': 'fascia', 'signWidth': 72.5, 'signHeight': 10, 'signText': 'HILLCLIMB'},
  },
  {
    id: 'crash-test-hall',
    name: 'Vehicle impact laboratory',
    note: 'A long concrete hall under a lean-to roof, a wide door for the cars, a viewing window, IMPACT on its front',
    building: {'width': 384.5, 'depth': 170.5, 'height': 125.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'block', 'roof': 'slope', 'rises': 'front', 'pitch': 10, 'roofTexture': 'seam', 'overhangFront': 5, 'overhangBack': 5, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'left', 'type': 'door', 'at': 68.0, 'width': 100.5, 'height': 86.0, 'sill': 0, 'frame': false}, {'wall': 'front', 'type': 'door', 'at': 46.0, 'width': 29.5, 'height': 65.5, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'front', 'type': 'window', 'at': 288.5, 'width': 152.0, 'height': 47.0, 'sill': 28.0, 'frame': true, 'across': 4, 'up': 1}, {'wall': 'right', 'type': 'window', 'at': 51.0, 'width': 50.5, 'height': 42.0, 'sill': 29.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 115.5, 'width': 75.0, 'height': 30.5, 'sill': 57.0, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 269.0, 'width': 75.0, 'height': 30.5, 'sill': 57.0, 'frame': true, 'across': 3, 'up': 1}], 'sign': 'fascia', 'signWidth': 83.5, 'signHeight': 12, 'signText': 'IMPACT', 'props': [{'type': 'impact-block', 'x': 330, 'y': 70, 'rotation': 90}]},
  },
  {
    id: 'paint-body-shop',
    name: 'Paint and body shop',
    note: 'A plastered workshop, a wide open bay for the cars, a side door and windows, COLOUR over the bay',
    building: {'width': 272.0, 'depth': 220.5, 'height': 119.0, 'baseHeight': 6, 'door': 'none', 'roof': 'flat', 'overhangFront': 5, 'overhangBack': 5, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'front', 'type': 'door', 'at': 90.0, 'width': 109.0, 'height': 91.0, 'sill': 0, 'frame': false}, {'wall': 'front', 'type': 'door', 'at': 204.0, 'width': 27.0, 'height': 67.0, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'front', 'type': 'window', 'at': 245.0, 'width': 31.0, 'height': 35.0, 'sill': 33.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'right', 'type': 'window', 'at': 99.0, 'width': 72.5, 'height': 35.0, 'sill': 32.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 97.0, 'width': 90.0, 'height': 30.5, 'sill': 55.5, 'frame': true, 'across': 3, 'up': 1}], 'sign': 'fascia', 'signWidth': 94.0, 'signHeight': 13, 'signText': 'COLOUR', 'props': [{'type': 'spray-arch', 'x': 60, 'y': 130, 'rotation': 0}, {'type': 'workbench', 'x': 231.0, 'y': 69.0, 'rotation': 90, 'storey': 0}]},
  },
  {
    id: 'car-assembly-hall',
    name: 'Car assembly hall',
    note: 'A corrugated hall under a three-tooth sawtooth roof, open at both ends for the line, big windows, BODY WORKS on its front',
    building: {'width': 392.0, 'depth': 195.5, 'height': 155.5, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'metal', 'roof': 'sawtooth', 'rises': 'back', 'teeth': 3, 'pitch': 20, 'roofTexture': 'seam', 'overhangFront': 5, 'overhangBack': 5, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'right', 'type': 'door', 'at': 98.0, 'width': 109.0, 'height': 131.0, 'sill': 0, 'frame': false}, {'wall': 'left', 'type': 'door', 'at': 98.0, 'width': 109.0, 'height': 127.0, 'sill': 0, 'frame': false}, {'wall': 'front', 'type': 'window', 'at': 62.5, 'width': 96.0, 'height': 69.0, 'sill': 21.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 184.0, 'width': 96.0, 'height': 69.0, 'sill': 21.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 309.5, 'width': 96.0, 'height': 69.0, 'sill': 21.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'back', 'type': 'door', 'at': 39.0, 'width': 30.5, 'height': 68.5, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'back', 'type': 'window', 'at': 145.0, 'width': 90.5, 'height': 41.0, 'sill': 41.0, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 278.5, 'width': 90.5, 'height': 41.0, 'sill': 41.0, 'frame': true, 'across': 3, 'up': 1}], 'sign': 'fascia', 'signWidth': 98.0, 'signHeight': 13, 'signText': 'BODY WORKS', 'props': [{'type': 'monorail', 'x': 150, 'y': 110, 'rotation': 0}]},
  },
  {
    id: 'drive-in-box-office',
    name: 'Drive-in box office',
    note: 'The box office of a drive-in cinema: a door and a ticket window in front, projection ports at the back, DRIVE IN over them',
    building: {'width': 119.0, 'depth': 97.0, 'height': 82.0, 'baseHeight': 6, 'door': 'none', 'roof': 'flat', 'overhangFront': 5, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'front', 'type': 'door', 'at': 28.5, 'width': 26.0, 'height': 62.5, 'sill': 0, 'frame': true, 'leaf': 'panels'}, {'wall': 'front', 'type': 'window', 'at': 79.5, 'width': 41.0, 'height': 28.0, 'sill': 34.5, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'right', 'type': 'window', 'at': 50.5, 'width': 34.5, 'height': 24.0, 'sill': 37.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 37.0, 'width': 18.0, 'height': 13.5, 'sill': 49.0, 'frame': false}, {'wall': 'back', 'type': 'window', 'at': 82.0, 'width': 18.0, 'height': 13.5, 'sill': 49.0, 'frame': false}], 'sign': 'fascia', 'signWidth': 83.0, 'signHeight': 10, 'signText': 'DRIVE IN'},
  },
  {
    id: 'motor-court',
    name: 'Motor court',
    note: 'Three guest rooms in a row, each with its door, window and number, MOTEL along the front',
    building: {'width': 281.0, 'depth': 134.0, 'height': 90.0, 'baseHeight': 6, 'door': 'none', 'roof': 'flat', 'overhangFront': 8, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'rooms': {'along': 'width', 'sizes': [94.0, 94.0, 93.0]}, 'openings': [{'wall': 'front', 'type': 'door', 'at': 27, 'width': 27.0, 'height': 65.0, 'sill': 0, 'frame': true, 'leaf': 'panels'}, {'wall': 'front', 'type': 'door', 'at': 121, 'width': 27.0, 'height': 65.0, 'sill': 0, 'frame': true, 'leaf': 'panels'}, {'wall': 'front', 'type': 'door', 'at': 211, 'width': 27.0, 'height': 65.0, 'sill': 0, 'frame': true, 'leaf': 'panels'}, {'wall': 'front', 'type': 'window', 'at': 68, 'width': 28, 'height': 31.5, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 162, 'width': 28, 'height': 31.5, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 253, 'width': 28, 'height': 31.5, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 47.0, 'width': 32.0, 'height': 24.5, 'sill': 41.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 140.5, 'width': 32.0, 'height': 24.5, 'sill': 41.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 234.0, 'width': 32.0, 'height': 24.5, 'sill': 41.0, 'frame': true, 'across': 1, 'up': 1}], 'lettering': [{'wall': 'front', 'text': '01', 'at': 27, 'up': 76.5, 'height': 7}, {'wall': 'front', 'text': '02', 'at': 121, 'up': 76.5, 'height': 7}, {'wall': 'front', 'text': '03', 'at': 211, 'up': 76.5, 'height': 7}]},
  },
  {
    id: 'toll-booth',
    name: 'Toll booth',
    note: 'A small metal toll booth between two lanes, windows to both, a door at the back',
    building: {'width': 60, 'depth': 90.5, 'height': 76.5, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'metal', 'roof': 'flat', 'overhangFront': 6, 'overhangBack': 6, 'overhangLeft': 6, 'overhangRight': 6, 'openings': [{'wall': 'front', 'type': 'window', 'at': 30, 'width': 30, 'height': 32, 'sill': 29, 'frame': true}, {'wall': 'back', 'type': 'door', 'at': 30, 'width': 26, 'height': 62, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'right', 'type': 'window', 'at': 47.0, 'width': 58.5, 'height': 31.0, 'sill': 29.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 47.0, 'width': 58.5, 'height': 31.0, 'sill': 29.0, 'frame': true, 'across': 2, 'up': 1}]},
  },
  {
    id: 'auto-parts-store',
    name: 'Auto parts store',
    note: 'A plastered store, a glazed door between two shop windows, a loading bay at the back, AUTO PARTS across its front',
    building: {'width': 197.5, 'depth': 170.5, 'height': 110.0, 'baseHeight': 6, 'door': 'none', 'roof': 'flat', 'overhangFront': 3, 'overhangBack': 3, 'overhangLeft': 3, 'overhangRight': 3, 'openings': [{'wall': 'front', 'type': 'door', 'at': 95.0, 'width': 30.5, 'height': 65.5, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'front', 'type': 'window', 'at': 40.5, 'width': 55.5, 'height': 47.0, 'sill': 19.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 151.0, 'width': 55.5, 'height': 47.0, 'sill': 19.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 78.5, 'width': 70.5, 'height': 34.5, 'sill': 34.5, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'right', 'type': 'window', 'at': 58.0, 'width': 43.0, 'height': 29.5, 'sill': 42.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'back', 'type': 'door', 'at': 162.0, 'width': 27.0, 'height': 63.0, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'back', 'type': 'door', 'at': 79.0, 'width': 86.0, 'height': 81.5, 'sill': 0, 'frame': false}], 'sign': 'fascia', 'signWidth': 154.5, 'signHeight': 16, 'signText': 'AUTO PARTS', 'props': [{'type': 'counter', 'x': 156.0, 'y': 44.0, 'rotation': 90, 'storey': 0}, {'type': 'tyre-stack', 'x': 12, 'y': 106.0, 'storey': 0}]},
  },
  {
    id: 'auction-hall',
    name: 'Classic car auction hall',
    note: 'A plastered hall under a barrel vault, tall windows and a glazed door in front, wide doors at the sides for the cars, MOTOR AUCTION over them',
    building: {'width': 356.0, 'depth': 175.0, 'height': 137.5, 'baseHeight': 6, 'door': 'none', 'roof': 'vault', 'ridge': 'width', 'rise': 33.0, 'roofTexture': 'metal', 'overhangFront': 4, 'overhangBack': 4, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'left', 'type': 'door', 'at': 87.5, 'width': 100.5, 'height': 95.5, 'sill': 0, 'frame': false}, {'wall': 'right', 'type': 'door', 'at': 87.5, 'width': 100.5, 'height': 95.5, 'sill': 0, 'frame': false}, {'wall': 'front', 'type': 'window', 'at': 50.0, 'width': 54.5, 'height': 56.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'front', 'type': 'window', 'at': 114.0, 'width': 54.5, 'height': 56.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'front', 'type': 'window', 'at': 242.0, 'width': 54.5, 'height': 56.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'front', 'type': 'window', 'at': 306.0, 'width': 54.5, 'height': 56.0, 'sill': 21.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'front', 'type': 'door', 'at': 178.0, 'width': 44.5, 'height': 77.0, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'back', 'type': 'door', 'at': 64.0, 'width': 29.0, 'height': 62.5, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'back', 'type': 'window', 'at': 185.0, 'width': 99.5, 'height': 29.0, 'sill': 79.0, 'frame': true, 'across': 3, 'up': 1}], 'lettering': [{'wall': 'front', 'text': 'MOTOR AUCTION', 'at': 178.0, 'up': 106.0, 'height': 14}], 'props': [{'type': 'podium', 'x': 140.5, 'y': 112.5, 'storey': 0}]},
  },
  {
    id: 'salvage-yard',
    name: 'Auto salvage shed',
    note: 'A corrugated shed under a lean-to roof, a wide open bay, AUTO SALVAGE over it, a workbench and tyres',
    building: {'width': 173.5, 'depth': 140.5, 'height': 110.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'metal', 'roof': 'slope', 'rises': 'front', 'pitch': 14, 'roofTexture': 'metal', 'overhangFront': 6, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'front', 'type': 'door', 'at': 81.5, 'width': 103.0, 'height': 81.0, 'sill': 0, 'frame': false}, {'wall': 'right', 'type': 'window', 'at': 71.5, 'width': 48.5, 'height': 29.5, 'sill': 40.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'door', 'at': 41.5, 'width': 29.0, 'height': 62.5, 'sill': 0, 'frame': true, 'leaf': 'plain'}], 'sign': 'fascia', 'signWidth': 115.0, 'signHeight': 12, 'signText': 'AUTO SALVAGE', 'props': [{'type': 'gantry-crane', 'x': 60, 'y': 70, 'rotation': 0}, {'type': 'workbench', 'x': 62.5, 'y': 112.5, 'storey': 0}, {'type': 'tyre-stack', 'x': -40, 'y': 10, 'storey': -1}, {'type': 'drum', 'x': -40, 'y': 60, 'storey': -1}]},
  },
  {
    id: 'hot-rod-shop',
    name: 'Hot rod shop',
    note: 'A brick workshop under a gable, its whole front open, SPEED SHOP over it, a tool chest and a workbench inside',
    building: {'width': 209.5, 'depth': 185.0, 'height': 107.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'brick', 'roof': 'gable', 'ridge': 'depth', 'pitch': 20, 'roofTexture': 'seam', 'overhangFront': 5, 'overhangBack': 5, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'front', 'type': 'door', 'at': 105.0, 'width': 175.0, 'height': 79.5, 'sill': 0, 'frame': false}, {'wall': 'right', 'type': 'window', 'at': 96.0, 'width': 63.0, 'height': 36.0, 'sill': 34.5, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 89.0, 'width': 63.0, 'height': 36.0, 'sill': 34.5, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'door', 'at': 42.0, 'width': 29.0, 'height': 62.5, 'sill': 0, 'frame': true, 'leaf': 'planks'}], 'sign': 'fascia', 'signWidth': 128.0, 'signHeight': 14, 'signText': 'SPEED SHOP', 'props': [{'type': 'tool-chest', 'x': 12, 'y': 115.5, 'rotation': 90, 'storey': 0}, {'type': 'workbench', 'x': 112.5, 'y': 156.0, 'storey': 0}]},
  },
  {
    id: 'car-wash',
    name: 'Drive-through car wash',
    note: 'A long plastered hall open at both ends for the cars, windows along the front, WASH over them',
    building: {'width': 350.0, 'depth': 175.0, 'height': 117.0, 'baseHeight': 6, 'door': 'none', 'roof': 'flat', 'overhangFront': 5, 'overhangBack': 5, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'right', 'type': 'door', 'at': 87.5, 'width': 118.0, 'height': 98.5, 'sill': 0, 'frame': false}, {'wall': 'left', 'type': 'door', 'at': 87.5, 'width': 118.0, 'height': 98.5, 'sill': 0, 'frame': false}, {'wall': 'front', 'type': 'window', 'at': 52.5, 'width': 51.5, 'height': 34.5, 'sill': 35.5, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 122.5, 'width': 51.5, 'height': 34.5, 'sill': 35.5, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 227.5, 'width': 51.5, 'height': 34.5, 'sill': 35.5, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 297.5, 'width': 51.5, 'height': 34.5, 'sill': 35.5, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'back', 'type': 'door', 'at': 234.5, 'width': 27.0, 'height': 64.5, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'back', 'type': 'window', 'at': 311.5, 'width': 51.5, 'height': 22.5, 'sill': 54.5, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 70.0, 'width': 51.5, 'height': 22.5, 'sill': 54.5, 'frame': true, 'across': 1, 'up': 1}], 'sign': 'fascia', 'signWidth': 97.0, 'signHeight': 15, 'signText': 'WASH', 'props': [{'type': 'wash-gantry', 'x': 150, 'y': 67, 'rotation': 90}, {'type': 'wash-gantry', 'x': 200, 'y': 67, 'rotation': 90}]},
  },
  {
    id: 'transporter-depot',
    name: 'Car transporter depot',
    note: 'A long corrugated depot open at both ends for the transporters, an upper loading door in front, AUTO over it',
    building: {'width': 450.0, 'depth': 225.0, 'height': 139.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'metal', 'roof': 'flat', 'roofTexture': 'metal', 'overhangFront': 4, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'right', 'type': 'door', 'at': 128.0, 'width': 108.0, 'height': 108.0, 'sill': 0, 'frame': false}, {'wall': 'left', 'type': 'door', 'at': 97.0, 'width': 108.0, 'height': 108.0, 'sill': 0, 'frame': false}, {'wall': 'back', 'type': 'window', 'at': 81.0, 'width': 58.0, 'height': 32.0, 'sill': 47.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 202.5, 'width': 58.0, 'height': 32.0, 'sill': 47.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 324.0, 'width': 58.0, 'height': 32.0, 'sill': 47.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'front', 'type': 'door', 'at': 58.5, 'width': 29.5, 'height': 66.0, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'front', 'type': 'window', 'at': 319.5, 'width': 75.0, 'height': 45.5, 'sill': 76.5, 'frame': false}, {'wall': 'front', 'type': 'window', 'at': 157.5, 'width': 43.0, 'height': 26.5, 'sill': 46.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'front', 'type': 'window', 'at': 405.0, 'width': 43.0, 'height': 26.5, 'sill': 46.0, 'frame': true, 'across': 1, 'up': 1}], 'sign': 'fascia', 'signWidth': 123.5, 'signHeight': 16, 'signText': 'AUTO'},
  },
  {
    id: 'weighbridge-office',
    name: 'Scrutineering weighbridge office',
    note: 'The office beside a weighbridge: a wide window to the scales, a door at the side, a lean-to roof',
    building: {'width': 137.5, 'depth': 90.5, 'height': 89.0, 'baseHeight': 6, 'door': 'none', 'roof': 'slope', 'rises': 'front', 'pitch': 10, 'roofTexture': 'seam', 'overhangFront': 8, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'front', 'type': 'window', 'at': 69.0, 'width': 92.0, 'height': 35.5, 'sill': 30.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'right', 'type': 'window', 'at': 50.0, 'width': 43.0, 'height': 29.5, 'sill': 33.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'left', 'type': 'door', 'at': 47.0, 'width': 29.0, 'height': 65.0, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'back', 'type': 'window', 'at': 75.5, 'width': 51.5, 'height': 25.5, 'sill': 43.0, 'frame': true, 'across': 2, 'up': 1}], 'props': [{'type': 'pit-board', 'x': 115.5, 'y': -30, 'storey': -1}]},
  },
  {
    id: 'motor-showroom',
    name: 'Streamline motor showroom',
    note: 'A plastered showroom, its front corner curved, tall glazing round it, a wide door at the back for the cars',
    building: {'kind': 'footprint', 'shape': 'custom', 'points': [[0.0, 0.0], [270.5, 0.0], [304.0, 9.0], [328.5, 33.5], [337.5, 67.0], [337.5, 191.0], [0.0, 191.0]], 'height': 116.0, 'baseHeight': 6, 'overhang': 9, 'openings': [{'wall': 'edge-1', 'type': 'door', 'at': 32.5, 'width': 31.0, 'height': 76.0, 'sill': 0, 'frame': true}, {'wall': 'edge-1', 'type': 'window', 'at': 97.5, 'width': 62.5, 'height': 68.0, 'sill': 12.5, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'edge-1', 'type': 'window', 'at': 197.5, 'width': 112.5, 'height': 68.0, 'sill': 12.5, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-2', 'type': 'window', 'at': 17.5, 'width': 15.5, 'height': 68.0, 'sill': 12.5, 'frame': false, 'across': 1, 'up': 1}, {'wall': 'edge-3', 'type': 'window', 'at': 17.5, 'width': 15.5, 'height': 68.0, 'sill': 12.5, 'frame': false, 'across': 1, 'up': 1}, {'wall': 'edge-4', 'type': 'window', 'at': 17.5, 'width': 15.5, 'height': 68.0, 'sill': 12.5, 'frame': false, 'across': 1, 'up': 1}, {'wall': 'edge-5', 'type': 'window', 'at': 61.0, 'width': 93.5, 'height': 68.0, 'sill': 12.5, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-6', 'type': 'door', 'at': 84.5, 'width': 101.5, 'height': 79.5, 'sill': 0, 'frame': false}, {'wall': 'edge-6', 'type': 'window', 'at': 236.0, 'width': 65.5, 'height': 27.0, 'sill': 47.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-7', 'type': 'window', 'at': 88.0, 'width': 66.0, 'height': 39.0, 'sill': 30.5, 'frame': true, 'across': 2, 'up': 1}], 'props': [{'type': 'turntable', 'x': 140, 'y': 80, 'rotation': 0}]},
  },
  {
    id: 'inspection-lane',
    name: 'Vehicle inspection lane',
    note: 'A corrugated hall under a sawtooth roof, the lane through it from front to back, high windows down both sides, TEST over the way in',
    building: {'width': 253.0, 'depth': 372.0, 'height': 115.5, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'metal', 'roof': 'sawtooth', 'rises': 'left', 'teeth': 3, 'pitch': 18, 'roofTexture': 'seam', 'overhangFront': 5, 'overhangBack': 5, 'overhangLeft': 5, 'overhangRight': 5, 'openings': [{'wall': 'front', 'type': 'door', 'at': 78.0, 'width': 105.5, 'height': 94.0, 'sill': 0, 'frame': false}, {'wall': 'back', 'type': 'door', 'at': 175.0, 'width': 105.5, 'height': 94.0, 'sill': 0, 'frame': false}, {'wall': 'front', 'type': 'window', 'at': 177.0, 'width': 44.0, 'height': 31.0, 'sill': 29.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'front', 'type': 'door', 'at': 230.0, 'width': 25.5, 'height': 65.0, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'right', 'type': 'window', 'at': 93.0, 'width': 101.0, 'height': 32.5, 'sill': 52.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'right', 'type': 'window', 'at': 279.0, 'width': 101.0, 'height': 32.5, 'sill': 52.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 93.0, 'width': 101.0, 'height': 32.5, 'sill': 52.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 279.0, 'width': 101.0, 'height': 32.5, 'sill': 52.5, 'frame': true, 'across': 3, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 60.5, 'width': 66.0, 'height': 34.5, 'sill': 35.5, 'frame': true, 'across': 2, 'up': 1}], 'sign': 'fascia', 'signWidth': 87.0, 'signHeight': 11, 'signText': 'TEST', 'props': [{'type': 'roller-bed', 'x': 110, 'y': 170, 'rotation': 0}]},
  },
  {
    id: 'car-storage-tower',
    name: 'Car storage tower',
    note: 'A concrete tower of open parking floors, wide openings on three sides, a machine room on top, PARK over the way in',
    building: {'width': 265.5, 'depth': 194.0, 'height': 89.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'block', 'roof': 'flat', 'overhangFront': 4, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'front', 'type': 'door', 'at': 72.0, 'width': 104.5, 'height': 69.0, 'sill': 0, 'frame': false}, {'wall': 'right', 'type': 'door', 'at': 116.5, 'width': 28.0, 'height': 65.5, 'sill': 0, 'frame': true, 'leaf': 'plain'}, {'wall': 'left', 'type': 'window', 'at': 103.0, 'width': 72.0, 'height': 29.0, 'sill': 39.0, 'frame': true, 'across': 2, 'up': 1}], 'sign': 'fascia', 'signWidth': 75.5, 'signHeight': 11, 'signText': 'PARK', 'upper': [{'height': 83.0, 'wallTexture': 'block', 'openings': [{'wall': 'front', 'type': 'window', 'at': 70.5, 'width': 95.5, 'height': 55.5, 'sill': 16.0, 'frame': false}, {'wall': 'front', 'type': 'window', 'at': 196.0, 'width': 95.5, 'height': 55.5, 'sill': 16.0, 'frame': false}, {'wall': 'right', 'type': 'window', 'at': 97.0, 'width': 117.5, 'height': 43.0, 'sill': 22.5, 'frame': false}, {'wall': 'left', 'type': 'window', 'at': 97.0, 'width': 117.5, 'height': 43.0, 'sill': 22.5, 'frame': false}, {'wall': 'back', 'type': 'window', 'at': 69.0, 'width': 54.0, 'height': 27.0, 'sill': 34.0, 'frame': true, 'across': 1, 'up': 1}]}, {'height': 83.0, 'wallTexture': 'block', 'openings': [{'wall': 'front', 'type': 'window', 'at': 70.5, 'width': 95.5, 'height': 55.5, 'sill': 16.0, 'frame': false}, {'wall': 'front', 'type': 'window', 'at': 196.0, 'width': 95.5, 'height': 55.5, 'sill': 16.0, 'frame': false}, {'wall': 'right', 'type': 'window', 'at': 97.0, 'width': 117.5, 'height': 43.0, 'sill': 22.5, 'frame': false}, {'wall': 'left', 'type': 'window', 'at': 97.0, 'width': 117.5, 'height': 43.0, 'sill': 22.5, 'frame': false}, {'wall': 'back', 'type': 'window', 'at': 69.0, 'width': 54.0, 'height': 27.0, 'sill': 34.0, 'frame': true, 'across': 1, 'up': 1}]}, {'width': 124.5, 'depth': 178.0, 'x': 8.0, 'y': 8.0, 'height': 57.0, 'wallTexture': 'metal', 'openings': [{'wall': 'front', 'type': 'window', 'at': 65, 'width': 49.0, 'height': 20.0, 'sill': 10, 'frame': true}]}]},
  },
  {
    id: 'carhop-diner',
    name: 'Drive-in carhop diner',
    note: 'A small diner with its corners cut, two serving hatches to the cars in front, windows at the sides, a door at the back',
    building: {'kind': 'footprint', 'shape': 'custom', 'points': [[13.0, 0.0], [137.0, 0.0], [150.0, 13.0], [150.0, 85.5], [137.0, 98.5], [13.0, 98.5], [0.0, 85.5], [0.0, 13.0]], 'height': 84.5, 'baseHeight': 6, 'overhang': 6, 'wallTexture': 'metal', 'openings': [{'wall': 'edge-1', 'type': 'window', 'at': 33.5, 'width': 39.5, 'height': 33.0, 'sill': 32.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'edge-1', 'type': 'window', 'at': 90.5, 'width': 39.5, 'height': 33.0, 'sill': 32.0, 'frame': true, 'across': 1, 'up': 1}, {'wall': 'edge-3', 'type': 'window', 'at': 36.0, 'width': 41.0, 'height': 29.0, 'sill': 32.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-7', 'type': 'window', 'at': 36.0, 'width': 41.0, 'height': 29.0, 'sill': 32.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'edge-5', 'type': 'door', 'at': 38.5, 'width': 27.5, 'height': 62.5, 'sill': 0, 'frame': true}, {'wall': 'edge-5', 'type': 'window', 'at': 93.0, 'width': 31.0, 'height': 24.0, 'sill': 38.0, 'frame': true, 'across': 1, 'up': 1}]},
  },
  {
    id: 'ruined-townhouse',
    name: 'Ruined townhouse',
    note: 'Two plastered storeys open to the sky, the top of the front wall broken away, rubble before it',
    building: {'width': 219.0, 'depth': 156.0, 'height': 97.0, 'baseHeight': 6, 'door': 'none', 'roofLip': 'none', 'openings': [{'wall': 'front', 'type': 'window', 'at': 55.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'front', 'type': 'door', 'at': 164.0, 'width': 35.0, 'height': 69.0, 'sill': 0, 'frame': true, 'leaf': 'planks'}, {'wall': 'right', 'type': 'window', 'at': 78.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'left', 'type': 'window', 'at': 78.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 55.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 164.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}], 'upper': [{'height': 87.5, 'openings': [{'wall': 'front', 'type': 'window', 'at': 55.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'right', 'type': 'window', 'at': 78.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 55.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}, {'wall': 'back', 'type': 'window', 'at': 164.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 2}]}], 'leaveOut': ['roof'], 'damage': [{'wall': 'front', 'at': 149, 'width': 80, 'depth': 60}, {'wall': 'left', 'at': 60, 'width': 50, 'depth': 30}], 'props': [{'type': 'rubble', 'x': 120, 'y': -40, 'storey': -1}, {'type': 'rubble', 'x': 150, 'y': 100, 'rotation': 90, 'storey': 0}]},
  },
  {
    id: 'filling-station',
    name: 'Filling station shop',
    note: 'The shop of a filling station: concrete blocks, a door and windows, SHOP over them, a flat roof',
    building: {'width': 231.0, 'depth': 150.0, 'height': 94.0, 'baseHeight': 6, 'door': 'none', 'wallTexture': 'block', 'roof': 'flat', 'overhangFront': 5, 'overhangBack': 4, 'overhangLeft': 4, 'overhangRight': 4, 'openings': [{'wall': 'front', 'type': 'window', 'at': 58.0, 'width': 69.0, 'height': 42.0, 'sill': 22.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'front', 'type': 'door', 'at': 166.5, 'width': 35.0, 'height': 69.0, 'sill': 0, 'frame': true, 'leaf': 'glazed'}, {'wall': 'right', 'type': 'window', 'at': 75.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'left', 'type': 'window', 'at': 75.0, 'width': 40.0, 'height': 42.0, 'sill': 27.0, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 58.0, 'width': 40.0, 'height': 31.0, 'sill': 37.5, 'frame': true, 'across': 2, 'up': 1}, {'wall': 'back', 'type': 'window', 'at': 173.0, 'width': 40.0, 'height': 31.0, 'sill': 37.5, 'frame': true, 'across': 2, 'up': 1}], 'sign': 'fascia', 'signWidth': 110, 'signHeight': 12, 'signText': 'SHOP'},
  },
  {
    id: 'forecourt-canopy',
    name: 'Filling station forecourt',
    note: 'The canopy over a filling station forecourt on six posts, FUEL along its front, two fuel pumps under it',
    building: {'kind': 'canopy', 'width': 231.0, 'depth': 144.0, 'height': 115.5, 'bays': 2, 'roof': 'flat', 'overhang': 6, 'text': 'FUEL', 'props': [{'type': 'fuel-pump', 'x': 53, 'y': 66, 'rotation': 0}, {'type': 'fuel-pump', 'x': 176, 'y': 66, 'rotation': 0}]},
  },
  {
    id: 'rally-service-tent',
    name: 'Rally service tent',
    note: 'A two-bay tent for a rally team: screened ends, RALLY 01 along its front, a workbench, tyres and a tool chest under it',
    building: {'kind': 'canopy', 'width': 265.5, 'depth': 156.0, 'height': 82.5, 'bays': 2, 'roof': 'tent', 'pitch': 25, 'overhang': 6, 'screens': 'ends', 'text': 'RALLY 01', 'props': [{'type': 'workbench', 'x': 16, 'y': 50, 'rotation': 90}, {'type': 'tyre-stack', 'x': 110, 'y': 110}, {'type': 'tyre-stack', 'x': 140, 'y': 110}, {'type': 'tool-chest', 'x': 235, 'y': 20, 'rotation': 90}]},
  },
  {
    id: 'rally-start-ramp',
    name: 'Rally start ramp',
    note: 'A ceremonial start ramp: a deck with a ramp up to each end and a portal over it, RALLY START along its header',
    building: {'kind': 'stage', 'width': 137.5, 'depth': 152.5, 'height': 20, 'ramps': 'ends', 'rampLength': 160, 'portal': true, 'portalHeight': 90, 'text': 'RALLY START'},
  },
  {
    id: 'victory-lane',
    name: 'Victory Lane podium',
    note: 'A low presentation deck for the winning car, a ramp up to each end, a checked backdrop behind, WINNER on its middle panel',
    building: {'kind': 'stage', 'width': 162.0, 'depth': 104.0, 'height': 13, 'ramps': 'ends', 'rampLength': 100, 'backdrop': true, 'backdropHeight': 75, 'backdropText': 'WINNER'},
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
    name: 'Shapes and scale',
    note: 'A block, a cylinder, a cone, a dome, a vault and a wedge to build with; a figure and a car at 1:32, a trophy and a jerry can',
    building: { kind: 'props', items: [{ type: 'shape-block', count: 1 }, { type: 'shape-cylinder', count: 1 }, { type: 'shape-cone', count: 1 }, { type: 'shape-dome', count: 1 }, { type: 'shape-vault', count: 1 }, { type: 'shape-wedge', count: 1 }, { type: 'figure', count: 2 }, { type: 'car-block', count: 1 }, { type: 'trophy', count: 1 }, { type: 'jerry-can', count: 2 }] },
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
    building: { kind: 'canopy', width: 84, depth: 170, height: 64, bays: 1, roof: 'flat', overhang: 6, props: [{ type: 'wheel-stop', x: 14, y: 150, rotation: 0 }] },
  },
  {
    id: 'carport-twin',
    name: 'Twin carport',
    note: 'A tent roof on six posts over two cars, a screen along the back, wheel stops',
    building: { kind: 'canopy', width: 160, depth: 170, height: 64, bays: 2, roof: 'tent', pitch: 20, overhang: 6, screens: 'back', props: [{ type: 'wheel-stop', x: 12, y: 148, rotation: 0 }, { type: 'wheel-stop', x: 92, y: 148, rotation: 0 }] },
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
  'race-control': { storey: 3, lettering: [{ wall: 'front', text: 'RACE CONTROL', at: 65, up: 8, height: 10 }] },
  'race-hq': { storey: 0, lettering: [{ wall: 'front', text: 'RACE HQ', at: 165, up: 14, height: 12 }] },
  // A cross over the words on its one plain wall.
  'hut-first-aid': { storey: 0, lettering: [{ wall: 'left', text: '+', at: 35, up: 36, height: 18 }, { wall: 'left', text: 'FIRST AID', at: 35, up: 15, height: 8 }] },
  'press-tower': { storey: 0, lettering: [{ wall: 'front', text: 'PRESS', at: 50, up: 17, height: 12 }] },
  vip: { storey: 0, lettering: [{ wall: 'left', text: 'VIP', at: 80, up: 38, height: 24 }] },
  'crosswalk-tower': { storey: 2, lettering: [{ wall: 'front', text: 'CONTROL', at: 35, up: 9, height: 8 }] },
  marshal: { storey: 0, lettering: [{ wall: 'front', text: 'POST 1', at: 84, up: 12, height: 10 }] },
  'hut-brick': { storey: 0, lettering: [{ wall: 'front', text: 'POST 2', at: 63.25, up: 50, height: 8 }] },
  'hut-large': { storey: 0, lettering: [{ wall: 'front', text: 'POST 3', at: 65, up: 8, height: 12 }] },
  'hut-legs': { storey: 0, lettering: [{ wall: 'front', text: 'POST 4', at: 40, up: 14, height: 12 }] },
  'hut-frames': { storey: 0, lettering: [{ wall: 'front', text: 'POST 5', at: 37.5, up: 17, height: 12 }] },
  'hut-tower': { storey: 0, lettering: [{ wall: 'front', text: 'POST 6', at: 30, up: 41, height: 10 }] },
  timing: { signText: 'TIMING' },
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
  racing: ['pitrow', 'pit-modern', 'pit-building', 'pit-row-modern', 'pit-boxes', 'starter-tower', 'vip', 'camera-tower', 'press-tower', 'tower-pyramid', 'booth-column',
    'stand', 'stand-covered', 'stand-raised', 'stand-mini', 'stand-curved', 'stand-bleachers', 'stand-terrace', 'stand-double', 'platform', 'platform-both', 'platform-plain',
    'finish-bridge', 'gantry-lattice', 'gantry-half', 'gantry-sign', 'footbridge', 'tyre-bridge', 'walkway-towers', 'crosswalk', 'stairs-switchback', 'banner-bridge',
    'billboard', 'hoarding', 'forecourt-canopy', 'rally-service-tent', 'rally-start-ramp', 'victory-lane', ...RALLY_COLOURS.racing],
  marshal: ['marshal-lookout', 'marshal-low', 'marshal-shelter', 'marshal-tall', 'hut-legs', 'post-box', 'flag-post'],
  timber: ['picnic-pergola', 'benches', 'picnic', 'gantry-timber', 'carport', 'carport-twin', ...RALLY_COLOURS.timber],
  whitewash: ['townhouse', 'motor-court', 'drive-in-box-office', 'car-wash', 'motor-showroom', ...RALLY_COLOURS.whitewash],
  yellowbrick: ['ruined-townhouse'],
  harbour: ['container-crane'],
  industrial: ['paint-body-shop', 'auction-hall', 'weighbridge-office', 'auto-parts-store', 'drive-in-screen'],
};
const COLOURS_OF = new Map(Object.entries(COLOURED).flatMap(([set, ids]) => ids.map((id) => [id, set])));
/** The colours a standard building starts in. */
export const presetColours = (id: string) => setColours(COLOURS_OF.get(id) ?? 'material');
export const BUILDING_PRESETS = Object.freeze([...PRESETS, ...RALLY_PRESETS].map(lettered));
/** Home's Draw a shape: not a standard building but a plain one to draw, its
 * walls plain, no doors or windows yet, opened in Draw on its plan. */
export const DRAW_A_SHAPE = 'draw';
export const BLANK_SHAPE = Object.freeze({ kind: 'footprint', shape: 'rectangle', width: 160, depth: 120 });

/** The standard buildings in groups, for the Start from list: every preset in one. */
export const PRESET_GROUPS = Object.freeze([
  ['Start shapes', ['garage', 'connected', 'footprint-l', 'footprint-u', 'footprint-t', 'footprint-court', 'classic', 'shed', 'container', 'fit-test']],
  ['Pit buildings', ['pitrow', 'pit-modern', 'pit-building', 'pit-row-modern', 'pit-boxes', 'pit-tower']],
  ['Towers and offices', ['tower', 'commentary-booth', 'starter-tower', 'press-gallery', 'race-control', 'race-hq', 'vip', 'timing', 'tower-pyramid', 'booth-column', 'camera-tower', 'press-tower', 'crosswalk-tower']],
  ['Marshal posts', ['marshal', 'marshal-lookout', 'marshal-low', 'marshal-shelter', 'marshal-tall', 'hut-brick', 'hut-first-aid', 'hut-large', 'hut-legs', 'hut-frames', 'post-box', 'hut-tower', 'flag-post']],
  ['Stands and spectators', ['stand', 'stand-covered', 'stand-raised', 'stand-mini', 'stand-curved', 'stand-bleachers', 'stand-terrace', 'stand-double', 'picnic-pergola', 'benches', 'picnic', 'platform', 'platform-both', 'platform-plain']],
  ['Over the track', ['finish-bridge', 'gantry-lattice', 'gantry-timber', 'gantry-half', 'gantry-sign', 'footbridge', 'tyre-bridge', 'walkway-towers', 'crosswalk', 'stairs-switchback', 'banner-bridge']],
  ['Stalls and signs', ['stall-container', 'stall-twin', 'stall-kiosk', 'stall-tickets', 'billboard', 'hoarding']],
  ['Circuit buildings', ['scrutineering', 'tyre-depot', 'briefing-hall', 'recovery-garage', 'paddock-club', 'podium-pavilion', 'parc-ferme', 'paddock-diner', 'timing-rotunda', 'timber-pavilion', 'score-beacon', 'ticket-office']],
  // Scaleform town and car groups
  ['Town buildings', ['corner-shop', 'village-station', 'canal-house', 'engineering-works', 'watchtower', 'trackside-garage', 'research-habitat', 'timber-cottage', 'townhouse', 'ruined-townhouse']],
  ['Car buildings', ['drag-timing-booth', 'hillclimb-lodge', 'crash-test-hall', 'paint-body-shop', 'car-assembly-hall', 'drive-in-box-office', 'motor-court', 'toll-booth', 'auto-parts-store', 'auction-hall', 'salvage-yard', 'hot-rod-shop', 'car-wash', 'transporter-depot', 'weighbridge-office', 'motor-showroom', 'inspection-lane', 'car-storage-tower', 'carhop-diner', 'filling-station', 'forecourt-canopy', 'victory-lane', 'drive-in-screen', 'carport', 'carport-twin']],
  RALLY_GROUP,
  ['Harbour', ['container-crane']],
  ['Props', ['props-pit', 'props-trackside', 'props-paddock', 'props-braking', 'props-garage', 'props-pitcrew', 'props-grid', 'props-scrutineering', 'props-slotcars', 'props-circuit', 'props-interiors', 'props-architecture', 'props-street', 'props-shapes', 'props-moving', 'props-machinery']],
]);
