// The paddock and a race of a day and a night: a hospitality building with a
// roof terrace, tents full of tyres, a pit building with a glass gallery over
// its boxes, a tower of position boards, a stand of scaffolding and a campsite.
type Opening = Record<string, unknown>;
const glass = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 3, up: 1, sash: 'casement', ...more });
const pane = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'glazed', ...more });
const box = (at: number, more: Opening = {}): Opening => ({ wall: 'front', type: 'door', at, width: 50, height: 52, frame: false, leaf: 'open', ...more });
const BOXES = [38, 100, 162, 224, 286];
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const board = (wall: string, at: number, foot: number, more: Opening = {}): Opening => ({ type: 'positions', wall, at, foot, ...more });
const FIELD = { row1: '1 27', row2: '2 4', row3: '3 61', row4: '4 18', row5: '5 33', row6: '6 7', row7: '7 90', row8: '8 12', row9: '9 55', row10: '10 71', row11: '11 23', row12: '12 88' };

export const ENDURANCE_PRESETS = [
  {
    id: 'paddock-hospitality', name: 'Paddock hospitality, two storeys', note: 'Where the guests of a team eat and watch: a front of glass on both floors, a balcony with a glass railing, striped awnings over the balcony and, on posts, along the side, and steel stairs up the side to a terrace on the roof',
    building: {
      width: 186, depth: 112, height: 72, baseHeight: 5, door: 'none', wallTexture: 'panels', roof: 'flat', roofRailing: true, railingStyle: 'glass', cornice: 4, ...FLAT,
      openings: [
        glass('front', 41, 62, 58, 5, { across: 4 }), pane('front', 93, 28, 60), glass('front', 145, 62, 58, 5, { across: 4 }),
        glass('left', 34, 40, 44, 14), glass('left', 82, 40, 44, 14), pane('back', 40, 22, 52, { leaf: 'plain' }), glass('back', 112, 60, 22, 34, { across: 4 }),
      ],
      upper: [{
        height: 66, wallTexture: 'panels', balcony: 20, railing: true, cornice: 4,
        openings: [glass('front', 41, 58, 46, 5, { across: 4 }), pane('front', 93, 22, 48), glass('front', 145, 58, 46, 5, { across: 4 }), glass('left', 34, 40, 36, 12), glass('left', 82, 40, 36, 12), glass('back', 48, 60, 20, 28, { across: 4 }), glass('back', 138, 60, 20, 28, { across: 4 })],
      }],
      extras: [
        { type: 'fabricawning', wall: 'left', at: 58, width: 100, reach: 48, high: 72, fall: 12, colour: 'blue', second: 'white', text: 'PADDOCK CLUB', apart: 48 },
        { type: 'fabricawning', wall: 'front', at: 95, width: 178, reach: 24, high: 140, fall: 8, held: 'brackets', colour: 'blue', second: 'white', edge: 'straight' },
        { type: 'steelstair', wall: 'right', at: 84, to: 'roof', shape: 'tower' }, { type: 'unit', kind: 'cooler', x: 150, y: 88 }, { type: 'unit', kind: 'fan', x: 40, y: 90 },
      ],
    },
  },
  {
    id: 'tyre-tent', name: 'Tyre tent, open', note: 'A red and white tent of three bays, open at the front and both ends, with racks of tyres along its closed back; the tyres and their racks are one fixed shape for each bay',
    building: { kind: 'paddocktent' },
  },
  {
    id: 'tyre-tent-closed', name: 'Tyre tent, closed', note: 'A long service tent with a curved roof: windows in its sides, the cloth at the front rolled up, a floor of chequer plate and racks of wheels along the back and both ends',
    building: { kind: 'paddocktent', bays: 4, bayWidth: 54, depth: 112, height: 68, roofRise: 26, roofShape: 'curve', roofColour: 'white', stripes: 'narrow', second: 'blue', hem: 'straight', text: 'TYRE SERVICE', wallColour: 'white', frontSide: 'rolled', backSide: 'window', leftSide: 'window', rightSide: 'window', ground: 'chequer', racks: 'both', shown: 'side', tiers: 2, paint: 'blue' },
  },
  {
    id: 'endurance-pits', name: 'Endurance pits with a glass gallery', note: 'Five open pit boxes under a gallery of glass that leans out over the pit lane, held on steel brackets, with race control at one end of the roof, a terrace beside it and a board with the positions on the end wall',
    building: {
      width: 324, depth: 116, height: 68, baseHeight: 5, door: 'none', wallTexture: 'panels', plinth: 6, roof: 'flat', felt: true, roofRailing: false, ...FLAT,
      openings: [...BOXES.map((at) => box(at)), ...BOXES.map((at) => ({ wall: 'back', type: 'door', at, width: 34, height: 48, frame: false, leaf: 'panels' }))],
      upper: [
        { height: 58, wallTexture: 'panels', openings: [...BOXES.map((at) => pane('front', at, 30, 40)), ...BOXES.map((at) => glass('back', at, 46, 24, 20)), glass('right', 58, 60, 24, 20, { across: 4 })] },
        { height: 48, width: 120, depth: 92, x: 0, y: 24, balcony: 0, railing: true, wallTexture: 'panels', openings: [glass('front', 60, 100, 28, 12, { across: 6 }), glass('right', 46, 64, 28, 12, { across: 4 }), glass('back', 60, 90, 20, 18, { across: 6 })] },
      ],
      extras: [
        { type: 'gallery', wall: 'front', storey: '2', at: 162, width: 312, reach: 28, height: 46, pane: 15.6, rows: '1', foot: 'panels', ends: 'glass', text: 'RACE CONTROL' },
        board('left', 58, 22, { width: 56, row: 9, rows: 8, heading: 'LAP 214', ...FIELD }),
        { type: 'unit', kind: 'cooler', x: 60, y: 70 }, { type: 'unit', kind: 'fan', x: 24, y: 70 },
      ],
    },
  },
  {
    id: 'score-tower', name: 'Scoreboard tower', note: 'A slim tower with a board on three of its sides: twelve rows, each with a place on a yellow square and the number of the car in it, in your own figures, under a heading for the laps; lamps over the boards, windows on three sides at the top for the timekeepers and a caged ladder up the back',
    building: {
      width: 66, depth: 60, height: 62, baseHeight: 6, door: 'none', wallTexture: 'panels', plinth: 6, roof: 'flat', felt: true, roofRailing: true, ...FLAT,
      openings: [{ wall: 'left', type: 'door', at: 30, width: 20, height: 46, frame: false, leaf: 'plain', step: false }],
      upper: [
        { height: 60, wallTexture: 'panels', openings: [] }, { height: 60, wallTexture: 'panels', openings: [] },
        { height: 44, wallTexture: 'panels', openings: ['front', 'left', 'right'].map((wall) => glass(wall, wall === 'front' ? 33 : 30, 40, 22, 13, { across: 4 })) },
      ],
      extras: [
        board('front', 33, 38, { width: 54, row: 10, rows: 12, heading: 'LAP 214', ...FIELD }), board('right', 30, 38, { width: 50, row: 10, rows: 12, heading: 'LAP 214', ...FIELD }), board('left', 30, 70, { width: 50, row: 10, rows: 9, heading: '18:42', ...FIELD }),
        { type: 'steelstair', wall: 'back', at: 33, to: 'roof', shape: 'ladder' },
      ],
    },
  },
  {
    id: 'scaffold-stand', name: 'Scaffold stand', note: 'Five rows of planks on frames of galvanised tube, put up for the weekend: boards underfoot, steps up the middle, handrails at the ends, long braces and blue cloth across the back',
    building: { kind: 'scaffoldstand', back: 'blue' },
  },
  {
    id: 'campsite', name: 'Campsite', note: 'Six tents on grass, pitched by hand in two rows with a path between them: ridge, dome, tunnel and bell tents in colours of their own, with groundsheets, pegs and ropes, and a camp fire',
    building: { kind: 'campsite' },
  },
];
/** Walls (null: each in the colour of its own material), trim, roof and doors. */
export const ENDURANCE_COLOURS: Record<string, [number | null, number, number, number]> = {
  'paddock-hospitality': [0xeef0ef, 0x2c4f7c, 0x6a727a, 0x3f73ad], 'tyre-tent': [null, 0xeceae4, 0xc8302f, 0x3b4148], 'tyre-tent-closed': [null, 0xeceae4, 0xf1efe9, 0x2f66a3],
  'endurance-pits': [0xe4e7e6, 0xc8302f, 0x59626a, 0x3b4148], 'score-tower': [0x39424b, 0xf2b91d, 0x4a525a, 0x9aa3aa], 'scaffold-stand': [null, 0x9aa3aa, 0xa87b4d, 0x2f66a3], campsite: [null, 0xeceae4, 0x3f6b4a, 0x3b4148],
};
export const ENDURANCE_IDS = ENDURANCE_PRESETS.map((p) => p.id);
