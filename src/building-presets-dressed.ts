// Houses and shops with dressed walls: shutters and window boxes, a painted
// advert on a blank gable, banded brickwork, ivy and roses up the walls.
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, ...more });
const way = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });
const shop = (wall: string, at: number, width: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height: 42, sill: 16, frame: false, across: 3, up: 1, sash: 'shop', ledge: true, ...more });
const EAVES = { overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4 };

export const DRESSED_PRESETS = [
  {
    id: 'shutter-cafe',
    name: 'Café with window boxes',
    note: 'A plastered café with rounded awnings over its shop windows; upstairs every window has panelled shutters and a box of flowers',
    building: {
      width: 182, depth: 116, height: 84, baseHeight: 5, door: 'none', wallTexture: 'plain', plinth: 6, bands: true, quoins: true, ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 28, roofTexture: 'tile', ...EAVES,
      openings: [
        ...[42, 140].map((at) => shop('front', at, 44, { awning: 18, awningShape: 'round' })), way('front', 91, 26, 62, { leaf: 'glazed' }),
        ...['left', 'right'].map((w) => sash(w, 58, 24, 36, 28, { shutters: true, shutterStyle: 'panels', boxed: true, flowers: 'red' })), way('back', 50, 26, 60), sash('back', 120, 24, 36, 28),
      ],
      upper: [{
        height: 74,
        openings: [...[37, 91, 145].map((at) => sash('front', at, 20, 36, 24, { shutters: true, shutterStyle: 'panels', boxed: true, flowers: 'red' })), ...['left', 'right'].map((w) => sash(w, 58, 22, 36, 24, { shutters: true, shutterStyle: 'panels', shut: w === 'right' })), ...[50, 120].map((at) => sash('back', at, 24, 34, 24))],
      }],
    },
  },
  {
    id: 'advert-shop',
    name: 'Shop with a painted wall',
    note: 'A brick shop on a corner, its blank end wall painted long ago with a bread advert that has faded and flaked; a dog-tooth row and brick bands run round it',
    building: {
      width: 132, depth: 126, height: 84, baseHeight: 5, door: 'none', wallTexture: 'brick', ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 32, roofTexture: 'slates', ...EAVES, overhangLeft: 3, overhangRight: 3,
      openings: [shop('front', 42, 54, { awning: 18 }), way('front', 100, 26, 62, { leaf: 'glazed' }), sash('left', 62, 26, 36, 28, { head: 'bricks', lintel: true }), way('back', 40, 26, 60), sash('back', 96, 26, 36, 28)],
      brickBands: [{ wall: 'all', style: 'tooth', from: 77, rows: 1, every: 0, colour: 'buff' }],
      upper: [{
        height: 74, wallTexture: 'brick',
        openings: [...[34, 98].map((at) => sash('front', at, 24, 36, 22, { head: 'keystone', lintel: true })), sash('left', 62, 24, 36, 22, { head: 'bricks', lintel: true }), ...[40, 96].map((at) => sash('back', at, 24, 34, 24))],
        brickBands: [{ wall: 'all', style: 'proud', from: 5, rows: 1, every: 0, colour: 'buff' }],
        adverts: [{ wall: 'right', start: 12, end: 114, from: 12, to: 68, lines: ['FRESH BREAD', 'BAKED HERE', 'EVERY DAY'], ground: 'cream', ink: 'fadedBlue', border: 'double', wear: 22, number: 4, cut: false }],
      }],
      chimney: { x: 104, y: 84, width: 18, depth: 14, height: 24, brick: true, pots: 2 },
    },
  },
  {
    id: 'ivy-cottage',
    name: 'Ivy cottage',
    note: 'A low stone cottage half under ivy, with a climbing rose on the end wall, boarded shutters and boxes of flowers under the windows',
    building: {
      width: 166, depth: 104, height: 66, baseHeight: 5, door: 'none', wallTexture: 'stone', ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 42, roofTexture: 'tile', ...EAVES,
      openings: [
        way('front', 83, 26, 54, { head: 'block' }), sash('front', 132, 22, 28, 26, { up: 2, shutters: true, shutterStyle: 'boards', shutterColour: 'sage', boxed: true, flowers: 'mixed' }), sash('front', 34, 22, 28, 26, { up: 2, shutters: true, shutterStyle: 'boards', shutterColour: 'sage', boxed: true, flowers: 'mixed' }),
        sash('left', 34, 22, 28, 26, { up: 2 }), sash('right', 52, 22, 28, 26, { up: 2, shutters: true, shutterStyle: 'boards', shutterColour: 'sage' }), way('back', 44, 26, 54), sash('back', 104, 22, 28, 26, { up: 2 }),
      ],
      climbers: [
        { wall: 'left', kind: 'ivy', root: 'right', at: 0, width: 92, height: 64, coverage: 80, number: 5 }, { wall: 'front', kind: 'ivy', root: 'left', at: 0, width: 58, height: 64, coverage: 85, number: 3 },
        { wall: 'right', kind: 'rose', root: 'ground', at: 22, width: 60, height: 62, coverage: 70, number: 2 },
      ],
      chimney: { x: 24, y: 70, width: 20, depth: 16, height: 26, brick: false, pots: 1 },
    },
  },
  {
    id: 'banded-townhouse',
    name: 'Banded brick house',
    note: 'A tall town house in brick with a pale row every few courses, upright bricks between the storeys, a dog-tooth row under the eaves and window boxes on the first floor',
    building: {
      width: 116, depth: 112, height: 84, baseHeight: 5, door: 'none', wallTexture: 'brick', plinth: 6, ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 38, roofTexture: 'slates', ...EAVES,
      openings: [way('front', 86, 28, 64, { leaf: 'fanlight', head: 'keystone', step: true }), sash('front', 34, 30, 40, 26, { head: 'keystone', lintel: true }), ...['left', 'right'].map((w) => sash(w, 56, 24, 36, 28)), way('back', 34, 26, 60), sash('back', 82, 24, 36, 28)],
      brickBands: [{ wall: 'all', style: 'colour', from: 16, rows: 1, every: 6, colour: 'buff' }, { wall: 'all', style: 'soldier', from: 74, rows: 2, every: 0, colour: 'redBrick' }],
      upper: [
        {
          height: 72, wallTexture: 'brick',
          openings: [...[31, 85].map((at) => sash('front', at, 24, 36, 24, { boxed: true, flowers: 'pink', boxColour: 'white' })), ...['left', 'right'].map((w) => sash(w, 56, 24, 34, 24)), ...[34, 82].map((at) => sash('back', at, 24, 34, 24))],
          brickBands: [{ wall: 'all', style: 'colour', from: 12, rows: 1, every: 6, colour: 'buff' }, { wall: 'all', style: 'tooth', from: 65, rows: 1, every: 0, colour: 'buff' }],
        },
      ],
      chimney: { x: 20, y: 74, width: 18, depth: 14, height: 24, brick: true, pots: 2 },
    },
  },
  {
    id: 'painted-garage',
    name: 'Old garage with a painted wall',
    note: 'A one-car brick garage for the roadside: its name on the long wall in big worn letters, a red creeper up the corner and rows of dark brick',
    building: {
      width: 124, depth: 168, height: 78, doorWidth: 84, doorHeight: 54, baseHeight: 5, door: 'roller', wallTexture: 'brick',
      roof: 'gable', ridge: 'depth', pitch: 28, roofTexture: 'metal', ...EAVES,
      openings: [sash('left', 40, 26, 30, 30, { up: 2 }), sash('left', 120, 26, 30, 30, { up: 2 }), way('back', 88, 26, 58)],
      brickBands: [{ wall: 'all', style: 'colour', from: 6, rows: 2, every: 0, colour: 'burntBrick' }, { wall: 'all', style: 'dentil', from: 70, rows: 1, every: 0, colour: 'same' }],
      adverts: [{ wall: 'right', start: 14, end: 124, from: 16, to: 66, lines: ['GARAGE', 'TYRES AND OIL'], ground: 'fadedGreen', ink: 'cream', border: 'line', wear: 25, number: 7, cut: false }],
      climbers: [{ wall: 'right', kind: 'creeper', root: 'right', at: 0, width: 48, height: 74, coverage: 65, number: 6 }, { wall: 'back', kind: 'creeper', root: 'left', at: 0, width: 60, height: 74, coverage: 70, number: 2 }],
    },
  },
];
export const DRESSED_IDS = DRESSED_PRESETS.map((p) => p.id);
/** The colours they start in: walls, trim, roof, doors; null for walls in the colour of their material. */
export const DRESSED_COLOURS: Record<string, [number | null, number, number, number]> = {
  'shutter-cafe': [0xf0dfb8, 0xf6f0e2, 0xa9573a, 0x3f6f8c],
  'advert-shop': [null, 0xefe6d2, 0x59616a, 0x2f5d50],
  'ivy-cottage': [0xb9a88c, 0xe0d5be, 0x9c5038, 0x6f8a72],
  'banded-townhouse': [null, 0xefe6d2, 0x545b63, 0x233a5a],
  'painted-garage': [null, 0xe6ddc8, 0x7d858a, 0x46624f],
};
