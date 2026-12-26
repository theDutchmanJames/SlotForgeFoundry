// Buildings for the back of the table, cut to a part of their depth: one side
// stands flat against the wall or a backdrop board.
type Opening = Record<string, unknown>;
const pane = (at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall: 'front', type: 'window', at, width, height, sill, frame: false, across: 4, up: 1, sash: 'casement', ...more });
const works = (at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall: 'front', type: 'window', at, width, height, sill, frame: false, across: 3, up: 4, sash: 'casement', ledge: true, lintel: true, head: 'bricks', ...more });
const door = (at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall: 'front', type: 'door', at, width, height, frame: false, leaf: 'planks', ...more });
const HOLES = { side: 'back', holes: true };

export const BEHIND_PRESETS = [
  {
    id: 'pit-building-behind', name: 'Pit building, half depth', note: 'A pit building for the back of the table, 54 mm deep: five garage bays, two of them shut, a floor of wide windows over them and a balcony all along the front; its flat back hangs on two screws in the board behind it',
    building: {
      width: 340, depth: 54, height: 68, baseHeight: 5, door: 'none', wallTexture: 'panels', roof: 'flat', felt: true, roofRailing: false, overhangFront: 8, overhangBack: 0, overhangLeft: 2, overhangRight: 2, wallTextures: { back: 'plain' }, backdrop: HOLES,
      openings: [38, 104, 170, 236, 302].map((at, i) => door(at, 50, 52, { leaf: i % 2 ? 'panels' : 'open' })),
      upper: [{ height: 54, wallTexture: 'panels', wallTextures: { back: 'plain' }, balcony: 18, railing: true, openings: [38, 104, 170, 236, 302].map((at) => pane(at, 52, 28, 14)) }],
    },
  },
  {
    id: 'warehouse-row-behind', name: 'Row of warehouses, half depth', note: 'Brick warehouses in one long block for the back of the table, only 48 mm deep: loading doors above each other in the middle, small-paned windows left and right of them, and a roof that rises to the back; the back is flat, with holes for two screws',
    building: {
      width: 330, depth: 48, height: 72, baseHeight: 5, door: 'none', wallTexture: 'oldbrick', plinth: 6, bands: true, roof: 'slope', rises: 'back', pitch: 24, roofTexture: 'slates', overhangFront: 4, overhangBack: 0, overhangLeft: 3, overhangRight: 3, wallTextures: { back: 'plain' }, backdrop: HOLES,
      openings: [works(34, 28, 40, 18), door(76, 28, 54, { lintel: true, head: 'bricks' }), door(142, 32, 56, { lintel: true, head: 'bricks' }), door(188, 32, 56, { lintel: true, head: 'bricks' }), door(254, 28, 54, { lintel: true, head: 'bricks' }), works(296, 28, 40, 18)],
      upper: [0, 1].map((i) => ({
        height: i ? 56 : 62, wallTexture: 'oldbrick', wallTextures: { back: 'plain' },
        openings: [works(34, 28, 32, 12), works(76, 28, 32, 12), door(165, 34, 44, { lintel: true, head: 'bricks' }), works(126, 20, 32, 12, { across: 2 }), works(204, 20, 32, 12, { across: 2 }), works(254, 28, 32, 12), works(296, 28, 32, 12)],
      })),
    },
  },
];
/** Walls (null: each in the colour of its own material), trim, roof and doors. */
export const BEHIND_COLOURS: Record<string, [number | null, number, number, number]> = {
  'pit-building-behind': [0xe9ebe8, 0xf7f7f2, 0x596068, 0x1f4f86], 'warehouse-row-behind': [null, 0xe4d6bb, 0x4c555e, 0x39584a],
};
export const BEHIND_IDS = BEHIND_PRESETS.map((p) => p.id);
