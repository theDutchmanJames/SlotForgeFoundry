// A race through the streets of a town: a hotel with balconies, an arcade of
// shops under glass, shops boarded up for the race, a stand that fills a gap in
// a row of houses, and a street house the track runs under.
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, ...more });
const way = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });
const shop = (wall: string, at: number, width: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height: 42, sill: 16, frame: false, across: 3, up: 1, sash: 'shop', ledge: true, ...more });
const NO_EAVES = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const BOARDED = { state: 'boarded' };
const balconies = (storey: string, places: number[]) => places.map((at) => ({ type: 'balcony', wall: 'front', storey, at, width: 36, reach: 14, railing: 'iron' }));
/** A floor of hotel rooms: glazed doors to the balconies at the front, on the top floor windows. */
const rooms = (n: number) => ({
  height: 66, wallTexture: 'plain',
  openings: [
    ...[28, 70, 112, 154].map((at) => (n === 4 ? sash('front', at, 22, 38, 16, { head: 'keystone', lintel: true }) : way('front', at, 20, 50, { leaf: 'glazed', head: 'keystone' }))), ...['left', 'right'].flatMap((w) => [36, 90].map((at) => sash(w, at, 20, 36, 18))),
    ...[36, 91, 146].map((at) => sash('back', at, 22, 36, 18)),
  ],
  ...(n === 4 ? { cornice: 6 } : {}),
});

export const CITY_PRESETS = [
  {
    id: 'city-hotel', name: 'Grand hotel', note: 'A white hotel on the main street: awnings over the tall windows and a stone front on the ground floor, a wrought-iron balcony for every front room on the two floors above, its name down the corner and a roof terrace with a railing to watch the race from',
    building: {
      width: 182, depth: 126, height: 88, baseHeight: 5, door: 'none', wallTexture: 'ashlar', plinth: 6, quoins: true, bands: true, roof: 'flat', felt: true, roofRailing: true, railingStyle: 'iron', ...NO_EAVES,
      openings: [
        ...[36, 146].map((at) => shop('front', at, 44, { awning: 18, awningShape: 'round' })), way('front', 91, 30, 68, { leaf: 'fanlight', step: true, head: 'keystone' }),
        ...['left', 'right'].flatMap((w) => [36, 90].map((at) => sash(w, at, 22, 40, 26))), way('back', 91, 26, 60), ...[36, 146].map((at) => sash('back', at, 24, 40, 26)),
      ],
      upper: [rooms(2), rooms(3), rooms(4)],
      extras: [...balconies('2', [28, 70, 112, 154]), ...balconies('3', [28, 70, 112, 154]), { type: 'blade', wall: 'right', at: 7, up: 104, height: 64, reach: 16, text: 'HOTEL', shape: 'round' }],
    },
  },
  {
    id: 'city-arcade', name: 'Shopping arcade', note: 'An arcade of shops: a tall round archway goes right through the building, paved from street to street, with shop windows under striped awnings on both sides of it and a long roof of glass over the middle',
    building: {
      width: 184, depth: 126, height: 92, baseHeight: 5, door: 'none', wallTexture: 'brick', plinth: 6, quoins: true, bands: true, roof: 'gable', ridge: 'depth', pitch: 26, roofTexture: 'slates', ridgeTiles: true, overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      openings: [
        ...['front', 'back'].flatMap((w) => [32, 152].map((at) => shop(w, at, 38, { awning: 16 }))),
        ...['left', 'right'].flatMap((w) => [way(w, 63, 26, 62, { leaf: 'glazed' }), ...[28, 98].map((at) => sash(w, at, 22, 40, 26, { head: 'bricks', lintel: true }))]),
      ],
      brickBands: [{ wall: 'all', style: 'colour', from: 14, rows: 1, every: 6, colour: 'buff' }],
      upper: [{
        height: 64, wallTexture: 'brick', brickBands: [{ wall: 'all', style: 'tooth', from: 56, rows: 1, every: 0, colour: 'buff' }],
        openings: [...['front', 'back'].flatMap((w) => [30, 72, 112, 154].map((at) => sash(w, at, 22, 34, 14, { head: 'keystone', lintel: true }))), ...['left', 'right'].flatMap((w) => [28, 98].map((at) => sash(w, at, 22, 32, 14)))],
      }],
      extras: [
        { type: 'passage', way: 'front', at: 92, width: 50, height: 76, top: 'arch', edge: 'stones', edgeWide: 7 },
        { type: 'glassroof', sides: 'both', x: 48, y: 63, width: 44, depth: 92, panes: '9', rows: '3' },
      ],
    },
  },
  {
    id: 'city-shops-boarded', name: 'Shops boarded up for the race', note: 'Three shops in one brick block on a fast corner: rough boards over every shop window and door so nothing breaks, while upstairs the windows are open for the best view in town; the end wall has a faded painted advert',
    building: {
      width: 214, depth: 112, height: 82, baseHeight: 5, door: 'none', wallTexture: 'oldbrick', plinth: 5, bands: true, ridgeTiles: true, roof: 'gable', ridge: 'width', pitch: 34, roofTexture: 'slates', overhangFront: 5, overhangBack: 5, overhangLeft: 3, overhangRight: 3,
      openings: [
        ...[31, 95, 159].map((at, i) => shop('front', at, 26, { ...BOARDED, statePattern: 3 + i })), ...[63, 127, 191].map((at, i) => way('front', at, 16, 60, { ...BOARDED, statePattern: 7 + i })),
        sash('left', 56, 26, 38, 26), ...[40, 166].map((at) => way('back', at, 24, 58)), sash('back', 103, 24, 38, 26),
      ],
      upper: [{
        height: 70, wallTexture: 'oldbrick',
        openings: [...[27, 67, 107, 147, 187].map((at) => sash('front', at, 20, 36, 20, { boxed: true, flowers: 'red' })), sash('left', 56, 24, 36, 20), ...[40, 103, 166].map((at) => sash('back', at, 24, 36, 20))],
        adverts: [{ wall: 'right', start: 12, end: 100, from: 10, to: 60, lines: ['TYRES', 'AND OIL'], ground: 'cream', ink: 'fadedRed', border: 'line', wear: 25, number: 6, cut: false }],
      }],
      chimney: { x: 180, y: 78, width: 18, depth: 14, height: 24, brick: true, pots: 2 },
    },
  },
  {
    id: 'city-gap-stand', name: 'Stand between two houses', note: 'A narrow stand for a gap in a row of houses: six rows of single seats raised over a wall, one aisle up the middle, straight ends that close against the houses and a roof over it all; give it the length of your own gap',
    building: { kind: 'grandstand', length: 124, rows: 6, aisles: 1, rowDepth: 18, rowRise: 10, frontHeight: 18, backHeight: 15, benchStyle: 'seats', roof: 'canopy', seams: true, roofHeight: 52, sectionLength: 130 },
  },
  {
    id: 'city-house-over-track', name: 'Street house over the track', note: 'The track goes from one street to the next right under this house: a wide flat arch of stone with an open base, two floors of homes over it, both ends flat to stand between the houses of a row, and notches to lift it off by; plates on the table keep its place',
    building: {
      width: 300, depth: 112, height: 96, baseHeight: 10, door: 'none', wallTexture: 'brick', plinth: 5, bands: true, ridgeTiles: true, joined: ['left', 'right'], roof: 'gable', ridge: 'width', pitch: 32, roofTexture: 'slates', overhangFront: 5, overhangBack: 5, overhangLeft: 0, overhangRight: 0,
      openings: [way('front', 22, 17, 58, { leaf: 'fanlight' }), way('back', 278, 17, 58)],
      upper: [68, 62].map((height, i) => ({
        height, wallTexture: 'brick', ...(i ? { brickBands: [{ wall: 'all', style: 'tooth', from: 54, rows: 1, every: 0, colour: 'buff' }] } : {}),
        openings: ['front', 'back'].flatMap((w) => [30, 78, 126, 174, 222, 270].map((at) => sash(w, at, 22, 36, 14, { head: 'keystone', lintel: true }))),
      })),
      extras: [{ type: 'passage', way: 'front', at: 150, width: 214, height: 82, top: 'segment', track: 'yes', edge: 'stones', edgeWide: 7, seat: 'plates', grip: 'notches' }],
      chimney: { x: 60, y: 78, width: 20, depth: 14, height: 24, brick: true, pots: 2 },
    },
  },
];
/** Walls (null: each in the colour of its own material), trim, roof and doors. */
export const CITY_COLOURS: Record<string, [number | null, number, number, number]> = {
  'city-hotel': [0xefe6d4, 0xfaf5e9, 0x5b6167, 0x2f4a3c], 'city-arcade': [0xa4553f, 0xeadfc8, 0x515a63, 0x24507c], 'city-shops-boarded': [null, 0xe6dcc6, 0x4d5862, 0x6b4a33],
  'city-gap-stand': [0xc9c4b8, 0xe6e1d6, 0x8c2f2a, 0x5a6068], 'city-house-over-track': [0x9d5743, 0xeadfc8, 0x4d5862, 0x24507c],
};
export const CITY_IDS = CITY_PRESETS.map((p) => p.id);
