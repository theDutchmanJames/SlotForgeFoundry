// Steelwork: halls on steel frames, bridges for pipes over the track, overhead cranes, and works with
// steel stairs up the outside.
type Opening = Record<string, unknown>;
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
/** Steel windows with small panes, and a steel door. */
const pane = (wall: string, at: number, width: number, height: number, sill: number, across = 4, up = 4): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across, up, sash: 'industrial', ledge: true, lintel: true });
const door = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width: 24, height: 56, frame: true, leaf: 'glazed', ...more });

export const STEEL_PRESETS = [
  {
    id: 'steel-hall-bare', name: 'Bare steel hall', note: 'The frame of a hall still being built: four I-beam frames with riveted trusses on a concrete floor, crosses and eaves beams between them, no walls and no roof yet',
    building: { width: 170, depth: 200, height: 80, door: 'none', roof: 'gable', pitch: 22, leaveOut: ['roof', 'front', 'back', 'left', 'right'], floorTexture: 'slabs', steel: { spacing: 48, trussDeep: 15 } },
  },
  {
    id: 'steel-hall-half', name: 'Half-clad steel hall', note: 'A hall being clad: corrugated sheets on the back and one side, the zigzag trusses open to the sky',
    building: { width: 190, depth: 210, height: 84, door: 'none', roof: 'gable', pitch: 18, leaveOut: ['roof', 'front', 'right'], wallTexture: 'metal', floorTexture: 'slabs', steel: { spacing: 50, top: 'warren', trussDeep: 16 } },
  },
  {
    id: 'steel-workshop', name: 'Steel-framed workshop', note: 'A brick workshop with I-beam columns along both sides, steel windows between them and riveted trusses inside, seen when the roof is lifted off',
    building: {
      width: 190, depth: 170, height: 84, door: 'roller', doorWidth: 92, doorHeight: 62, roof: 'gable', pitch: 14, wallTexture: 'brick', gutters: true, plinth: 6,
      openings: ['left', 'right'].flatMap((wall) => [24, 64.5, 105.5, 146].map((at) => pane(wall, at, 26, 34, 28, 3, 3))),
      steel: { spacing: 45, outside: ['left', 'right'] },
    },
  },
  { id: 'pipe-bridge', name: 'Pipe bridge', note: 'Three pipes over the track on lattice trestles, one of them lagged, turned down to the ground at both ends; a walkway along the front with a ladder', building: { kind: 'pipebridge' } },
  { id: 'pipe-bridge-old', name: 'Old steam main', note: 'One thick pipe over the track between two I-beams on plain portals, bolted plates at its ends and rust all over', building: { kind: 'pipebridge', pipes: 1, bore: 27, trestles: 'beam', girders: 'beam', ends: 'shut', walkway: false, wear: 70 } },
  { id: 'overhead-crane', name: 'Overhead crane', note: 'A ten-tonne travelling crane on two rows of I-beam columns: riveted girders, a trolley with a rope drum, a hook block and a cab', building: { kind: 'overheadcrane' } },
  { id: 'overhead-crane-yard', name: 'Yard crane', note: 'A long crane for a steel yard, its runways on lattice columns with raking struts behind them, the hook lowered almost to the ground', building: { kind: 'overheadcrane', length: 380, span: 190, height: 128, columns: 'zigzag', along: 35, across: 65, lowered: 80, text: '25 T', wear: 25 } },
  {
    id: 'works-fire-escape', name: 'Works with a fire escape', note: 'A brick works of three storeys with steel windows, a roller door and a loading door; a fire escape zigzags up its side, a caged ladder at the back goes on to the roof',
    building: {
      width: 214, depth: 172, height: 84, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 5, felt: true, bands: true, roof: 'flat', cornice: 5, corniceStyle: 'moulded', ...FLAT,
      openings: [
        { wall: 'front', type: 'door', at: 60, width: 74, height: 66, leaf: 'planks', frame: false, lintel: true }, pane('front', 130, 34, 42, 28), pane('front', 182, 34, 42, 28),
        ...[40, 107, 174].map((at) => pane('left', at * 0.8, 38, 42, 28)), ...[52, 162].map((at) => pane('back', at, 40, 42, 28)), pane('right', 60, 34, 34, 30, 4, 3),
      ],
      upper: [
        { height: 72, wallTexture: 'brick', openings: [...[34, 82, 132, 182].map((at) => pane('front', at, 34, 40, 18)), ...[32, 86, 140].map((at) => pane('left', at, 38, 40, 18)), ...[52, 162].map((at) => pane('back', at, 40, 40, 18)), door('right', 42), pane('right', 96, 34, 40, 18)] },
        { height: 68, wallTexture: 'brick', openings: [...[34, 82, 132, 182].map((at) => pane('front', at, 34, 36, 18)), ...[32, 86, 140].map((at) => pane('left', at, 38, 36, 18)), ...[52, 162].map((at) => pane('back', at, 40, 36, 18)), door('right', 146), pane('right', 40, 34, 36, 18), pane('right', 92, 34, 36, 18)] },
      ],
      extras: [
        { type: 'steelstair', wall: 'right', shape: 'zigzag', to: '3', at: 146, railing: 'bars' },
        { type: 'steelstair', wall: 'back', shape: 'ladder', to: 'roof', at: 107 },
        { type: 'unit', kind: 'tank', x: 60, y: 110 }, { type: 'unit', kind: 'pipes', x: 150, y: 60 },
      ],
    },
  },
  {
    id: 'works-office', name: 'Stores with an upstairs office', note: 'A ribbed metal store on a brick foot, an office with a band of windows over it and a straight flight of steel stairs up the front to its door',
    building: {
      width: 236, depth: 124, height: 78, baseHeight: 6, door: 'none', wallTexture: 'metal', lowerTexture: 'brick', lowerHeight: 22, roof: 'flat', felt: true, ...FLAT,
      openings: [{ wall: 'front', type: 'door', at: 186, width: 76, height: 62, leaf: 'planks', frame: false, lintel: true }, pane('left', 62, 56, 34, 30, 5, 3), pane('right', 62, 56, 34, 30, 5, 3), ...[60, 176].map((at) => pane('back', at, 64, 34, 30, 6, 3))],
      upper: [{ height: 66, wallTexture: 'metal', openings: [door('front', 118), pane('front', 48, 72, 32, 20, 6, 2), pane('front', 186, 72, 32, 20, 6, 2), ...['left', 'right'].map((w) => pane(w, 62, 70, 32, 20, 6, 2)), ...[60, 176].map((at) => pane('back', at, 64, 32, 20, 6, 2))] }],
      extras: [{ type: 'steelstair', wall: 'front', shape: 'straight', to: '2', at: 118, steps: 'chequer', railing: 'lattice' }, { type: 'unit', kind: 'cooler', x: 60, y: 60 }],
    },
  },
];
/** Walls, trim, roof and doors; the steel keeps its own colours. */
export const STEEL_COLOURS: Record<string, [number, number, number, number]> = {
  'steel-hall-bare': [0xb9b6ab, 0xe8e6df, 0x5a5f66, 0x3b5a4c], 'steel-hall-half': [0x8fa3a8, 0xe4e2d8, 0x5a5f66, 0x2f5868], 'steel-workshop': [0x9a4f3b, 0xd9cfb8, 0x4b5058, 0x2f4d46],
  'pipe-bridge': [0xb9b6ab, 0xe8e6df, 0x5a5f66, 0x3b5a4c], 'pipe-bridge-old': [0xb9b6ab, 0xe8e6df, 0x5a5f66, 0x3b5a4c], 'overhead-crane': [0xb9b6ab, 0xe8e6df, 0x5a5f66, 0x3b5a4c], 'overhead-crane-yard': [0xb9b6ab, 0xe8e6df, 0x5a5f66, 0x3b5a4c],
  'works-fire-escape': [0x9a4f3b, 0xd9cfb8, 0x4b5058, 0x2f4d46], 'works-office': [0x7f98a0, 0xe4e2d8, 0x4b5058, 0x2f5868],
};
export const STEEL_GROUP = ['Steel and works', STEEL_PRESETS.map((p) => p.id)] as const;
