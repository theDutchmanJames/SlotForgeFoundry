// A race in the desert: clay houses with soft corners and the ends of their roof
// beams, a motel with its rooms in a row behind a covered walkway, a diner under a
// tall sign, a water tower and a fuel stop with nothing else for miles.
type Opening = Record<string, unknown>;
const pane = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 2, sash: 'casement', ledge: true, lintel: true, ...more });
const door = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });
const EAVES = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
/** Rooms in a row: a door with its number and a window for each. */
const rooms = (n: number, wide: number, wall: string, high: number, frame: boolean, more: Opening = {}) => Array.from({ length: n }, (_, i) => [door(wall, i * wide + wide * 0.5 - 16.5, 25, high, { frame, leaf: 'six', ...more }), pane(wall, i * wide + wide * 0.5 + 18.5, 20, 25, 28, { frame, across: 2, up: 1, sash: 'sash' })]).flat();

export const DESERT_PRESETS = [
  {
    id: 'desert-clay-house', name: 'Clay house', note: 'A house of clay with soft corners and a wavy top edge: the upper storey steps back to leave a terrace, the ends of the roof beams stick out, a ladder leans on the first roof, and a low wall goes round a yard with an oven',
    building: { kind: 'clayhouse' },
  },
  {
    id: 'desert-clay-tower', name: 'Clay house with a dome', note: 'Three storeys of clay, each smaller than the one under it, with raised corners, round-topped windows and a dome on top',
    building: { kind: 'clayhouse', width: 134, depth: 124, storeys: 3, storeyHigh: 60, stepIn: 13, side: 'middle', edge: 'horns', opening: 'arch', joinery: 'timber', beams: 'front', top: 'dome', yard: 'none', ladder: false, windows: 2 },
  },
  {
    id: 'desert-clay-garage', name: 'Clay garage', note: 'A garage of clay beside the stage: a wide door of planks, beam ends in a row over it, water spouts at the side and a soft wavy edge round its flat roof',
    building: {
      width: 146, depth: 124, height: 84, baseHeight: 4, door: 'panel', doorWidth: 78, doorHeight: 56, wallTexture: 'plain', roof: 'flat', felt: true, roofRailing: true, railingStyle: 'clay', ...EAVES,
      openings: [door('right', 34, 26, 58), pane('right', 84, 26, 26, 30), pane('left', 62, 28, 26, 30), pane('back', 73, 34, 26, 30, { across: 3 })],
      extras: [{ type: 'roofbeams', wall: 'front', at: 73, width: 132, above: 73, size: 5, reach: 10, spacing: 15 }, { type: 'roofbeams', wall: 'left', at: 62, width: 100, above: 73, size: 5, reach: 12, spacing: 32, shape: 'spout' }],
    },
  },
  {
    id: 'desert-motel', name: 'Motel, rooms in a row', note: 'Four guest rooms side by side, each with its door, number and window, behind a covered walkway on posts with a board along its edge; write your own name on it',
    building: {
      width: 312, depth: 100, height: 90, baseHeight: 6, door: 'none', wallTexture: 'block', lowerTexture: 'roman', lowerHeight: 22, roof: 'flat', felt: true, ...EAVES, overhangFront: 4,
      openings: [...rooms(4, 77, 'front', 60, true).map((o) => ({ ...o, at: (o.at as number) + 2 })), ...[0, 1, 2, 3].map((i) => pane('back', 39 + i * 78, 24, 18, 42, { up: 1 }))],
      lettering: [1, 2, 3, 4].map((n) => ({ wall: 'front', text: String(n), at: (n - 1) * 77 + 59, up: 67, height: 6.5 })),
      extras: [{ type: 'coveredwalk', wall: 'front', at: 156, width: 304, reach: 38, high: 88, apart: 74, posts: 'plain', paint: 'turquoise', text: 'MOTEL', edge: 12, floor: 'slab' }, { type: 'unit', kind: 'cooler', x: 70, y: 56 }, { type: 'unit', kind: 'cooler', x: 240, y: 56 }],
    },
  },
  {
    id: 'desert-motel-two', name: 'Motel of two storeys', note: 'Six rooms on two storeys: the upper ones open on a gallery with railings, with steel stairs up to it at the end',
    building: {
      width: 240, depth: 100, height: 78, baseHeight: 6, door: 'none', wallTexture: 'block', bands: true, roof: 'flat', felt: true, railingStyle: 'iron', ...EAVES, overhangFront: 28,
      openings: [...rooms(3, 80, 'front', 58, false), ...[0, 1, 2].map((i) => pane('back', 40 + i * 80, 26, 20, 40, { up: 1 }))],
      upper: [{ height: 66, balcony: 26, railing: true, wallTexture: 'block', openings: [...rooms(3, 80, 'front', 50, false).map((o) => (o.type === 'window' ? { ...o, height: 24, sill: 22 } : o)), ...[0, 1, 2].map((i) => pane('back', 40 + i * 80, 26, 20, 32, { up: 1 }))] }],
      extras: [{ type: 'steelstair', wall: 'right', shape: 'straight', to: '2', from: 'right', at: 22, railing: 'bars' }, { type: 'unit', kind: 'cooler', x: 60, y: 60 }, { type: 'unit', kind: 'cooler', x: 180, y: 60 }],
    },
  },
  {
    id: 'desert-diner', name: 'Roadside diner', note: 'A long low diner in bright metal: a wide band of windows, a covered walkway on slanting posts, and a high front with its name; put the tall roadside sign beside it',
    building: {
      width: 216, depth: 104, height: 84, baseHeight: 6, door: 'none', wallTexture: 'panels', lowerTexture: 'glazed', lowerHeight: 24, roof: 'flat', felt: true, ...EAVES,
      openings: [pane('front', 48, 64, 30, 28, { frame: true, across: 4, up: 1, sash: 'shop' }), pane('front', 168, 64, 30, 28, { frame: true, across: 4, up: 1, sash: 'shop' }), door('front', 108, 27, 60, { frame: true, leaf: 'glazed' }), pane('left', 52, 70, 30, 28, { across: 4, up: 1, sash: 'shop' }), pane('right', 52, 70, 30, 28, { across: 4, up: 1, sash: 'shop' }), door('back', 60, 26, 58), pane('back', 140, 40, 22, 38, { across: 3, up: 1 })],
      extras: [{ type: 'front', shape: 'flat', face: 'sign', rise: 30, text: 'DINER' }, { type: 'coveredwalk', wall: 'front', at: 108, width: 208, reach: 34, high: 81, apart: 70, posts: 'vee', paint: 'red', top: 'ribs', edge: 6, floor: 'none' }, { type: 'unit', kind: 'fan', x: 60, y: 60 }, { type: 'unit', kind: 'cooler', x: 150, y: 60 }],
    },
  },
  {
    id: 'desert-sign', name: 'Tall roadside sign', note: 'A sign to be seen from miles away: your own words on boards of three colours on two tall poles, with bulbs round the edge, a star on top and an arrow to the door',
    building: { kind: 'roadsign' },
  },
  {
    id: 'desert-water-tower', name: 'Desert water tower', note: 'An old wooden tank with hoops and a pointed roof, high on timber legs that spread at the foot, a ladder up its side',
    building: { kind: 'watertower', height: 130, width: 70, tank: 62, legsWider: 45, frames: 'cross', bottom: 'cone', roof: 'cone', bands: 6, railing: 'none', ladder: 'plain', riser: true, walls: 'boards', text: '', wear: 0 },
  },
  {
    id: 'desert-fuel-stop', name: 'Lone fuel stop', note: 'A small shop with a high front and a wide roof on posts over two old pumps with a globe on top; the last fuel for a long way',
    building: {
      width: 140, depth: 88, height: 90, baseHeight: 4, door: 'none', wallTexture: 'clapboard', roof: 'flat', felt: true, ...EAVES,
      openings: [door('front', 70, 27, 60, { frame: true, leaf: 'glazed' }), pane('front', 29, 30, 30, 27, { frame: true, across: 3, up: 2 }), pane('front', 111, 30, 30, 27, { frame: true, across: 3, up: 2 }), pane('left', 44, 30, 28, 28), pane('right', 44, 30, 28, 28), door('back', 34, 24, 58), pane('back', 98, 28, 20, 36, { up: 1 })],
      extras: [{ type: 'front', shape: 'step', face: 'sign', rise: 32, text: 'FUEL' }, { type: 'coveredwalk', wall: 'front', at: 70, width: 128, reach: 92, high: 84, fall: 6, apart: 130, posts: 'carved', paint: 'timber', edge: 8, floor: 'none', pumps: '2' }],
    },
  },
];
export const DESERT_COLOURS: Record<string, [number | null, number, number, number]> = {
  'desert-clay-house': [0xc98a5b, 0xe2b98a, 0xb87a4e, 0x2f8f8a], 'desert-clay-tower': [0xd7a26e, 0xecca9c, 0xc48c5a, 0x6b4a33], 'desert-clay-garage': [0xc98a5b, 0xb87a4e, 0xb98660, 0x2f8f8a],
  'desert-motel': [0xf0d2b4, 0xf6efe0, 0x8a7a6c, 0xd0573e], 'desert-motel-two': [0xf2c3a7, 0xf6efe0, 0x8a7a6c, 0x2f8f8a], 'desert-diner': [0xc9d6d8, 0xf4efe2, 0x5a6268, 0xb3262b],
  'desert-sign': [0xb3262b, 0xf4efe2, 0xb3262b, 0xb3262b], 'desert-water-tower': [0x9a6b45, 0xcdb48e, 0x6b4a33, 0x6b4a33], 'desert-fuel-stop': [0x9fc4bb, 0xf4efe2, 0x7d6a58, 0xb3262b],
};
export const DESERT_IDS = DESERT_PRESETS.map((p) => p.id);
export const DESERT_GROUP = ['Desert', DESERT_IDS] as const;
