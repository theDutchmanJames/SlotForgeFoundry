// Buildings with the builders in: a brick house going up behind scaffolding, a
// finished house whose roof is being renewed, and a pit building that is
// getting a piece added at its end.
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, lintel: true, ...more });
const way = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });
const EAVES = { overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4 };

export const SITE_PRESETS = [
  {
    id: 'house-going-up', name: 'House going up', note: 'A brick house half built: the ground floor stands, the walls above stop in steps of whole bricks, its windows are empty holes and there is no roof yet; scaffolding with a ladder round the corner, and timber props against the side',
    building: {
      width: 150, depth: 112, height: 76, baseHeight: 5, door: 'none', wallTexture: 'brick', plinth: 5, roof: 'gable', ridge: 'width', pitch: 38, roofTexture: 'pantiles', ...EAVES,
      openings: [way('front', 104, 26, 60), sash('front', 42, 30, 38, 22), sash('left', 56, 26, 38, 22), sash('right', 56, 26, 38, 22), sash('back', 44, 26, 38, 22), way('back', 106, 26, 60)],
      upper: [{ height: 68, wallTexture: 'brick', openings: [sash('front', 42, 24, 36, 16), sash('front', 104, 24, 36, 16), sash('left', 56, 24, 36, 16), sash('right', 56, 24, 36, 16), sash('back', 44, 24, 36, 16), sash('back', 106, 24, 36, 16)] }],
      unfinished: { front: 34, back: 10, left: 26, right: 40, edge: 'corners', uneven: 24, number: 3, empty: true, roof: 'none', bare: 100, bareFrom: 'back' },
      extras: [
        { type: 'scaffold', wall: 'front', corner: 'right', from: 0, to: 150, next: 74, levels: '2', rise: 58, gap: 10, foot: 'striped', ladder: 'left', sheet: 'none' },
        { type: 'shores', wall: 'left', count: '2', at: 56, spacing: 72, height: 66, reach: 36 },
      ],
    },
  },
  {
    id: 'house-new-roof', name: 'House getting a new roof', note: 'A finished house of old bricks with green shutters with the tiles off the front of its roof, the bare timbers showing; scaffolding of three decks along the front, half of it behind green netting',
    building: {
      width: 176, depth: 116, height: 78, baseHeight: 5, door: 'none', wallTexture: 'oldbrick', plinth: 5, quoins: true, roof: 'gable', ridge: 'width', pitch: 40, roofTexture: 'pantiles', overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4,
      openings: [way('front', 88, 28, 62, { leaf: 'fanlight' }), sash('front', 38, 20, 40, 24, { shutters: true }), sash('front', 138, 20, 40, 24, { shutters: true }), sash('left', 58, 24, 40, 24), sash('right', 58, 24, 40, 24), sash('back', 42, 26, 40, 24), way('back', 88, 26, 60), sash('back', 134, 26, 40, 24)],
      upper: [{ height: 66, wallTexture: 'oldbrick', openings: [...[38, 88, 138].map((at) => sash('front', at, 20, 36, 16, { shutters: at !== 88 })), sash('left', 58, 22, 36, 16), sash('right', 58, 22, 36, 16), ...[42, 88, 134].map((at) => sash('back', at, 22, 36, 16))] }],
      unfinished: { front: 0, back: 0, left: 0, right: 0, edge: 'corners', uneven: 14, number: 1, empty: false, roof: 'bare', bare: 50, bareFrom: 'front' },
      extras: [{ type: 'scaffold', wall: 'front', from: 0, to: 176, levels: '3', rise: 46, gap: 14, ladder: 'right', sheet: 'net', sheetOn: 'left', sheetPaint: 'green', foot: 'plain' }],
    },
  },
  {
    id: 'pit-building-extended', name: 'Pit building getting a storey', note: 'A pit building with three garage bays below and a new storey going up on top: its block walls stop at different heights, the wide windows are still open holes and the roof is not on; scaffolding along the back and round its end, behind sheets, with warning stripes at the foot',
    building: {
      width: 210, depth: 110, height: 70, baseHeight: 5, door: 'none', wallTexture: 'block', plinth: 0, roof: 'flat', roofTexture: 'plain', overhangFront: 6, overhangBack: 3, overhangLeft: 3, overhangRight: 3,
      openings: [...[38, 105, 172].map((at) => way('front', at, 48, 54, { lintel: false, leaf: 'open' })), ...[50, 160].map((at) => sash('back', at, 30, 24, 34)), way('back', 105, 26, 58), sash('left', 55, 30, 24, 34)],
      upper: [{ height: 60, wallTexture: 'block', openings: [...[38, 105, 172].map((at) => sash('front', at, 44, 28, 18, { across: 4, up: 1 })), ...[50, 105, 160].map((at) => sash('back', at, 26, 28, 18)), sash('left', 55, 40, 28, 18, { across: 4, up: 1 })] }],
      unfinished: { front: 6, back: 22, left: 6, right: 34, edge: 'left', uneven: 26, number: 5, empty: true, roof: 'none', bare: 100, bareFrom: 'back' },
      extras: [{ type: 'scaffold', wall: 'back', corner: 'left', from: 0, to: 210, next: 100, levels: '2', rise: 56, gap: 10, deck: 'metal', foot: 'striped', ladder: 'right', sheet: 'sheet', sheetOn: 'left', sheetPaint: 'white', braces: 'ends' }],
    },
  },
];
/** Walls, trim, roof and doors. */
export const SITE_COLOURS: Record<string, [number, number, number, number]> = {
  'house-going-up': [0xb25c42, 0xd9cfbc, 0xb8905c, 0x6b4a33], 'house-new-roof': [0x9a5a45, 0xece2cc, 0xa9573a, 0x3f6650], 'pit-building-extended': [0xb9bab4, 0xe4e2da, 0x8a8f94, 0x24507c],
};
export const SITE_IDS = SITE_PRESETS.map((p) => p.id);
