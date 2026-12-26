// Buildings made to be used: a driver station with room for a power supply, a
// hut for a lap counter, and garages that show a collection of cars, a marked
// place for each. Their roofs lift off without glue. No brand names.
type Opening = Record<string, unknown>;
const pane = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 2, sash: 'casement', ledge: true, lintel: true, ...more });
const way = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'glazed', lintel: true, ...more });
const EAVES = { overhangFront: 6, overhangBack: 4, overhangLeft: 4, overhangRight: 4 };
const LOOSE = { roof: true, floors: false, play: 0.3, ties: 2 };

export const ROOM_PRESETS = [
  {
    id: 'driver-station', name: 'Driver station with a power supply', note: 'A brick control building with a wide window on the track; inside, a rim holds a power supply, the cables go out through a notch at the back, warm air through slots in the back wall and the flat roof, and the roof lifts off',
    building: {
      width: 182, depth: 108, height: 66, baseHeight: 5, door: 'none', braces: false, wallTexture: 'oldbrick', plinth: 5, roof: 'flat', felt: true, ...EAVES, lift: LOOSE,
      openings: [pane('front', 68, 92, 34, 20, { sash: 'shop', across: 4, up: 1 }), way('front', 149, 26, 54), pane('left', 54, 34, 28, 24), pane('right', 42, 34, 28, 24)],
      extras: [
        { type: 'device', storey: '1', x: 91, y: 54, deviceLong: 82, deviceWide: 44, deviceHigh: 28, held: 'rim', gap: 'back' },
        { type: 'cable', kind: 'notch', wall: 'back', at: 91, cableWide: 12, cableHigh: 8 },
        { type: 'vents', in: 'wall', wall: 'back', at: 144, above: 26, columns: 3, rows: 6, slotLong: 14, slotWide: 2, slotGap: 2.6 }, { type: 'vents', in: 'wall', wall: 'back', at: 38, above: 26, columns: 3, rows: 6, slotLong: 14, slotWide: 2, slotGap: 2.6 },
        { type: 'vents', in: 'roof', x: 91, y: 66, lie: 'upright', columns: 12, rows: 1, slotLong: 24, slotWide: 2.2, slotGap: 2.8 },
      ],
    },
  },
  {
    id: 'lap-counter-hut', name: 'Hut for a lap counter', note: 'A small timber hut beside the start line: an open window in front for the display of a lap counter, a rim that holds it, a cable exit in the side, air slots under the eaves and a sloped roof that lifts off',
    building: {
      width: 138, depth: 80, height: 56, baseHeight: 5, door: 'none', braces: false, wallTexture: 'boards', roof: 'slope', rises: 'front', pitch: 12, roofTexture: 'seam', overhangFront: 8, overhangBack: 4, overhangLeft: 4, overhangRight: 4, lift: LOOSE,
      openings: [pane('front', 69, 76, 26, 14, { sash: 'none', across: 1, up: 1 }), way('right', 50, 24, 46, { leaf: 'planks' })],
      extras: [
        { type: 'device', storey: '1', x: 69, y: 40, deviceLong: 60, deviceWide: 28, deviceHigh: 24, held: 'rim', gap: 'left' },
        { type: 'cable', kind: 'notch', wall: 'left', at: 50, cableWide: 9, cableHigh: 6 },
        { type: 'vents', in: 'wall', wall: 'back', at: 69, above: 24, columns: 4, rows: 4, slotLong: 14, slotWide: 2, slotGap: 2.8 },
      ],
    },
  },
  {
    id: 'display-garage', name: 'Display garage', note: 'A long garage that shows three cars behind glass, each on a marked and numbered place of its own; the flat roof lifts off to put the cars in',
    building: {
      width: 236, depth: 168, height: 68, baseHeight: 5, door: 'none', braces: false, wallTexture: 'plain', plinth: 4, cornice: 4, roof: 'flat', felt: true, ...EAVES, overhangFront: 8, lift: LOOSE,
      openings: [pane('left', 84, 44, 26, 28, { sash: 'industrial', across: 4, up: 2, ledge: false, lintel: false }), pane('right', 84, 44, 26, 28, { sash: 'industrial', across: 4, up: 2, ledge: false, lintel: false }), way('back', 60, 28, 54, { leaf: 'panels' })],
      extras: [{ type: 'cars', storey: '1', places: '3', levels: '1', faces: 'front', x: 118, y: 84, carLong: 156, carWide: 75, carHigh: 50, marks: 'raised', numbers: 'yes', front: 'glazed' }],
    },
  },
  {
    id: 'display-garage-two', name: 'Display garage, two storeys', note: 'A narrow brick garage for four cars, two on each floor behind glass; the upper storey lifts off with its floor, and the two-sided roof as well, to reach every car',
    building: {
      width: 162, depth: 168, height: 64, baseHeight: 5, door: 'none', braces: false, wallTexture: 'oldbrick', plinth: 5, roof: 'gable', ridge: 'depth', pitch: 24, roofTexture: 'seam', ...EAVES, lift: { ...LOOSE, floors: true, ties: 3 },
      openings: [pane('left', 84, 50, 24, 28, { sash: 'industrial', across: 4, up: 2 }), way('back', 81, 26, 52, { leaf: 'planks' })],
      upper: [{ height: 62, wallTexture: 'oldbrick', openings: [pane('left', 84, 50, 24, 26, { sash: 'industrial', across: 4, up: 2 }), pane('right', 84, 50, 24, 26, { sash: 'industrial', across: 4, up: 2 })] }],
      extras: ['1', '2'].map((storey) => ({ type: 'cars', storey, places: '2', levels: '1', faces: 'front', x: 81, y: 84, carLong: 156, carWide: 74, carHigh: 46, marks: 'raised', numbers: 'yes', front: 'glazed' })),
    },
  },
  {
    id: 'car-shelves', name: 'Car shelves', note: 'An open cabinet for six slot cars: three levels of two, each shelf with its number, on upright frames inside a plain hall with an open front; the roof lifts off',
    building: {
      width: 174, depth: 166, height: 178, baseHeight: 5, door: 'none', braces: false, wallTexture: 'panels', roof: 'flat', felt: true, ...EAVES, lift: LOOSE,
      openings: [],
      extras: [{ type: 'cars', storey: '1', places: '2', levels: '3', faces: 'front', x: 87, y: 83, carLong: 154, carWide: 74, carHigh: 50, marks: 'raised', numbers: 'yes', sides: 'open', front: 'open' }],
    },
  },
];
/** Walls, trim, roof and doors. */
export const ROOM_COLOURS: Record<string, [number, number, number, number]> = {
  'driver-station': [0xa9563f, 0xece6d8, 0x4b5058, 0x24507c], 'lap-counter-hut': [0xd8cfae, 0xf4f1e6, 0x5c6b5a, 0x3f5a46], 'display-garage': [0xe9e4d6, 0x3b4148, 0x4b5058, 0x8c2f28], 'display-garage-two': [0x9c5038, 0xe9dfc8, 0x4b5359, 0x2f5d50], 'car-shelves': [0xd8cfb8, 0x24507c, 0x4b5058, 0x24507c],
};
export const ROOM_IDS = ROOM_PRESETS.map((p) => p.id);
