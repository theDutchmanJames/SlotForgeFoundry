// Industry: warehouses with loading docks, works with pipes and ducts up their
// walls, and conveyors that carry coal and gravel over the track.
type Opening = Record<string, unknown>;
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
/** Steel windows with small panes, a loading door of planks, and a steel door. */
const pane = (wall: string, at: number, width: number, height: number, sill: number, across = 4, up = 3): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across, up, sash: 'industrial', ledge: true, lintel: true });
const bay = (wall: string, at: number, width = 40, height = 52): Opening => ({ wall, type: 'door', at, width, height, leaf: 'planks', frame: false, lintel: true });
const door = (wall: string, at: number): Opening => ({ wall, type: 'door', at, width: 24, height: 54, frame: true, leaf: 'glazed' });

export const DOCK_PRESETS = [
  {
    id: 'goods-warehouse', name: 'Goods warehouse', note: 'A brick warehouse with three plank doors on a loading dock: a bolted steel edge with bumpers, steps at one end and a ramp at the other, and a sloping canopy with a name board',
    building: {
      width: 236, depth: 150, height: 88, baseHeight: 16, door: 'none', wallTexture: 'brick', roof: 'gable', pitch: 24, roofTexture: 'shingle', bands: true,
      openings: [bay('front', 46), bay('front', 118), bay('front', 190), ...[50, 118, 186].map((at) => pane('back', at, 40, 34, 34)), ...['left', 'right'].map((w) => pane(w, 75, 44, 38, 30))],
      extras: [{ type: 'dock', wall: 'front', at: 118, length: 194, depth: 40, left: 'steps', right: 'ramp', canopy: 'slope', headroom: 60, text: 'GOODS IN' }],
    },
  },
  {
    id: 'cold-store', name: 'Cold store', note: 'A ribbed metal store on a concrete foot: a dock with a rubber edge, chequer plate and a flat canopy on posts, steps and a ramp with handrails, and a ventilation duct up its side',
    building: {
      width: 210, depth: 160, height: 92, baseHeight: 14, door: 'none', wallTexture: 'metal', lowerTexture: 'block', lowerHeight: 16, roof: 'flat', felt: true, ...FLAT,
      openings: [bay('front', 60, 44, 54), bay('front', 150, 44, 54), door('back', 60), pane('back', 140, 60, 28, 40, 5, 2), pane('left', 80, 70, 28, 40, 6, 2)],
      extras: [
        { type: 'dock', wall: 'front', at: 105, length: 176, depth: 42, surface: 'chequer', front: 'bays', edge: 'rubber', bumpers: 'even', left: 'steps', right: 'ramp', canopy: 'flat', held: 'posts', headroom: 62, text: 'COLD STORE' },
        { type: 'pipes', wall: 'right', kind: 'duct', size: 20, run: 'up', to: 'over', at: 48, end: 'cowl' }, { type: 'pipes', wall: 'right', kind: 'round', count: '2', size: 7, run: 'up', to: 'roof', at: 112, end: 'wall' },
        { type: 'unit', kind: 'cooler', x: 60, y: 90 }, { type: 'unit', kind: 'cooler', x: 140, y: 90 },
      ],
    },
  },
  {
    id: 'process-works', name: 'Works with pipes and ducts', note: 'A two-storey works with its insides on the outside: three pipes up the front that turn along the wall, a square duct over the roof edge, swan necks and valves with handwheels',
    building: {
      width: 230, depth: 150, height: 82, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 5, bands: true, roof: 'flat', felt: true, cornice: 0, ...FLAT,
      openings: [bay('front', 182, 60, 60), pane('front', 86, 52, 34, 26, 5, 3), door('back', 40), pane('back', 164, 64, 36, 28, 6, 3), pane('left', 98, 60, 36, 28, 6, 3)],
      upper: [{ height: 66, wallTexture: 'brick', openings: [pane('front', 74, 64, 26, 32, 6, 2), pane('front', 188, 50, 26, 32, 5, 2), pane('back', 60, 60, 34, 18, 6, 3), pane('back', 150, 60, 34, 18, 6, 3), pane('left', 98, 60, 34, 18, 6, 3)] }],
      extras: [
        { type: 'pipes', wall: 'front', count: '3', size: 9, run: 'both', at: 24, height: 97, length: 186, end: 'wall' },
        { type: 'pipes', wall: 'left', kind: 'duct', size: 24, run: 'up', to: 'over', at: 34, end: 'cowl' },
        { type: 'pipes', wall: 'right', count: '4', size: 10, run: 'up', to: 'over', at: 51, end: 'hood' }, { type: 'pipes', wall: 'right', kind: 'duct', size: 22, run: 'up', low: 40, to: 'roof', at: 124, end: 'hood' },
        { type: 'unit', kind: 'tank', x: 60, y: 80 }, { type: 'unit', kind: 'pipes', x: 160, y: 70 },
      ],
    },
  },
  { id: 'coal-conveyor', name: 'Coal conveyor over the track', note: 'A belt that climbs out of a hopper of coal and over the track in a gallery of ribbed sheets, on three lattice trestles, to a chute at its head; a walkway along it with a ladder', building: { kind: 'conveyor' } },
  { id: 'gravel-conveyor', name: 'Gravel conveyor', note: 'An open belt on rollers, heaped with gravel, that climbs from a hopper over the track on I-beam trestles', building: { kind: 'conveyor', length: 300, low: 24, high: 100, cover: 'open', trestles: 'beam', girders: 'truss', trestleCount: 2, load: 'gravel', text: 'GRAVEL', wear: 30 } },
  { id: 'works-conveyor', name: 'Conveyor between two works', note: 'A level belt under round hoods, high over the track on three trestles, open at both ends to go from one building to the next', building: { kind: 'conveyor', length: 440, low: 96, high: 96, cover: 'hoods', trestles: 'single', girders: 'beam', trestleCount: 3, foot: 'open', head: 'open', railing: 'mesh', load: 'none', text: 'WORKS 2' } },
];
/** Walls, trim, roof and doors; steel, pipes and loads keep their own colours. */
export const DOCK_COLOURS: Record<string, [number, number, number, number]> = {
  'goods-warehouse': [0x9a4f3b, 0xd9cfb8, 0x4b5058, 0x2f5b47], 'cold-store': [0xb9c6c9, 0xe8e6df, 0x4b5058, 0x2f5868], 'process-works': [0xa8674a, 0xe0d6bf, 0x4b5058, 0x2f4d46],
  'coal-conveyor': [0x7f98a0, 0xe8e6df, 0x5a5f66, 0x2f4d46], 'gravel-conveyor': [0xb9b6ab, 0xe8e6df, 0x5a5f66, 0x2f4d46], 'works-conveyor': [0xb9b6ab, 0xe8e6df, 0x6b8a7a, 0x2f4d46],
};
export const DOCK_IDS = DOCK_PRESETS.map((p) => p.id);
