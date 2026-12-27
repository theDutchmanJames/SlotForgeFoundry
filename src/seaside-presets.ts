// The seaside: a promenade, a pier on the beach and one over the track, a
// lighthouse, boathouses with slipways and a row of beach huts.
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width: 26, height: 28, sill: 28, frame: false, across: 2, up: 2, sash: 'casement', ledge: true, ...more });

export const SEASIDE_PRESETS = [
  { id: 'seaside-promenade', name: 'Promenade', note: 'A paved walk on a sea wall of stone with arches and blue doors in it, steps down to the beach, a white railing and lamp posts with two globes', building: { kind: 'promenade' } },
  { id: 'seaside-pier', name: 'Pier with a pavilion', note: 'A deck of planks on rows of braced piles out over the beach, with white railings, lamps, a sign over the entrance and an open pavilion at the end', building: { kind: 'pier' } },
  { id: 'seaside-pier-track', name: 'Pier over the track', note: 'An iron pier the track runs under: two lattice girders carry its deck from one row of piles to the next', building: { kind: 'pier', under: 'track', length: 440, trackAt: 190, piles: 'iron', head: 'platform', headLength: 90, headWidth: 110, railing: 'iron', paint: 'green', lamp: 'hook', text: 'GRAND PIER' } },
  { id: 'seaside-lighthouse', name: 'Lighthouse', note: 'A white tower with red bands and small windows, a door under a gable, a railing round the lamp room and diamond panes round the lamp', building: { kind: 'lighthouse' } },
  { id: 'seaside-lighthouse-stripe', name: 'Lighthouse with a winding stripe', note: 'A slim tower with a wide curved foot and a black stripe that winds round it, under a pointed roof', building: { kind: 'lighthouse', height: 280, foot: 96, head: 48, profile: 'curved', pattern: 'spiral', bandCount: 3, colour: 'black', roof: 'cone', panes: 'upright', rail: 'iron', windowRows: 0 } },
  {
    id: 'seaside-boathouse', name: 'Boathouse with a slipway', note: 'A boarded boathouse with wide doors, and a slipway of planks with rails and rollers from them down to the water',
    building: {
      width: 104, depth: 140, height: 66, baseHeight: 14, door: 'none', wallTexture: 'clapboard', roof: 'gable', ridge: 'depth', pitch: 38, roofTexture: 'shingle', overhangFront: 14, overhangBack: 5, overhangLeft: 7, overhangRight: 7,
      openings: [{ wall: 'front', type: 'door', at: 52, width: 62, height: 54, frame: false, leaf: 'planks' }, sash('left', 40), sash('left', 100), sash('right', 40), sash('right', 100), sash('back', 52)],
      extras: [{ type: 'slipway', wall: 'front', at: 52, width: 62, reach: 100, made: 'planks', rails: 'keel', gauge: 28, kerb: 'both' }, { type: 'eaves', wall: 'front', deep: 9, edge: 'scallops', cut: 'none', finial: 'spike', timbers: 'none', colour: 'white' }],
    },
  },
  {
    id: 'seaside-boat-club', name: 'Boat club', note: 'Boats below, the club above: two pairs of doors with a stone slipway, a long balcony over them to watch the races from, and a lamp room on the flat roof',
    building: {
      width: 170, depth: 116, height: 68, baseHeight: 12, door: 'none', wallTexture: 'rubble', roof: 'flat', roofRailing: true, railingStyle: 'rounds', cornice: 4, overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0,
      openings: [...[46, 124].map((at) => ({ wall: 'front', type: 'door', at, width: 54, height: 54, frame: false, leaf: 'planks' })), sash('left', 58), sash('right', 58), sash('back', 40), sash('back', 130)],
      upper: [{ height: 62, wallTexture: 'clapboard', cornice: 4, openings: [{ wall: 'front', type: 'door', at: 85, width: 30, height: 46, frame: false, leaf: 'glazed' }, sash('front', 38, { width: 46, across: 4, sill: 16 }), sash('front', 132, { width: 46, across: 4, sill: 16 }), sash('left', 36, { sill: 16 }), sash('left', 82, { sill: 16 }), sash('right', 36, { sill: 16 }), sash('right', 82, { sill: 16 }), sash('back', 50, { sill: 16 }), sash('back', 120, { sill: 16 })] }],
      extras: [
        { type: 'longbalcony', wall: 'front', storey: '2', at: 85, width: 160, reach: 26, high: 20, railing: 'rounds', flowers: 'none', held: 'braced', colour: 'white', second: 'wood' },
        { type: 'slipway', wall: 'front', at: 46, width: 58, reach: 84, made: 'stones', rails: 'two', gauge: 28, kerb: 'both' }, { type: 'lightroom', x: 85, y: 62, width: 40, height: 24, panes: 'upright', roof: 'bell', tip: 'spike', walk: 0, paint: 'white' },
      ],
    },
  },
  { id: 'seaside-beach-huts', name: 'Beach huts', note: 'Four small wooden huts in a row, each striped in a colour of its own, with a carved gable over the porch and a number over the door', building: { kind: 'beachhuts' } },
  { id: 'seaside-beach-huts-plain', name: 'Beach huts, plain boards', note: 'Three deeper huts of bare boards without a porch, their doors painted, with felt on the roofs', building: { kind: 'beachhuts', huts: 3, depth: 80, porch: 0, colour: 'wood', stripes: 'none', roof: 'battens', firstNumber: 21 } },
];
export const SEASIDE_IDS = SEASIDE_PRESETS.map((p) => p.id);
/** Walls, trim, roof, doors. */
export const SEASIDE_COLOURS: Record<string, [number | null, number, number, number]> = {
  'seaside-promenade': [0xc9bda3, 0xe2d9c4, 0xd6ccb6, 0x2f6187], 'seaside-pier': [0xf4f2ea, 0xffffff, 0x5d8a86, 0x2f6187], 'seaside-pier-track': [0xf4f2ea, 0xffffff, 0x5d8a86, 0x2f5d50], 'seaside-lighthouse': [0xf5f3ec, 0xffffff, 0xb3262b, 0xb3262b], 'seaside-lighthouse-stripe': [0xf5f3ec, 0xffffff, 0x2b2e31, 0x2b2e31],
  'seaside-boathouse': [0x6f94a3, 0xf6f4ec, 0x5b5f63, 0xf0ece0], 'seaside-boat-club': [0xeff0ea, 0xffffff, 0x5a6f7a, 0x2f6187], 'seaside-beach-huts': [0xf4f2ea, 0xffffff, 0x8a9096, 0x2f6187], 'seaside-beach-huts-plain': [0xc4a273, 0xf4f2ea, 0x55595c, 0x2f5d50],
};
