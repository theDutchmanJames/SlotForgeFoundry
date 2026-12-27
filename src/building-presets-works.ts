// Works beside the track: a factory left empty and the ruin of one, steelworks, an old brewery, a power station.
type Opening = Record<string, unknown>;
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
/** Steel windows with small panes under a lintel. */
const pane = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 4, up: 4, sash: 'industrial', ledge: true, lintel: true, ...more });
const gate = (at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall: 'front', type: 'door', at, width, height, leaf: 'planks', frame: false, lintel: true, ...more });
/** A tall arched window. */
const arched = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => pane(wall, at, width, height, sill, { shape: 'arch', head: 'keystone', up: 6, ...more });

/** The windows of the empty factory: smashed, boarded up, bricked up, or nothing left in them. */
const FACTORY = [
  gate(56, 52, 62, { leaf: 'open' }),
  pane('front', 112, 34, 46, 26, { state: 'broken' }), pane('front', 252, 30, 46, 26, { sash: 'none' }),
  pane('right', 34, 36, 46, 26, { state: 'broken', statePattern: 5 }), pane('right', 95, 36, 46, 26, { sash: 'none' }), pane('right', 156, 36, 46, 26, { state: 'boarded', statePattern: 2 }),
  pane('left', 34, 36, 46, 26, { state: 'boarded', statePattern: 3 }), pane('left', 95, 36, 46, 26, { state: 'broken', statePattern: 7 }), pane('left', 156, 36, 46, 26, { state: 'bricked', stateFill: 'block' }),
  pane('back', 42, 36, 46, 26, { state: 'broken', statePattern: 9 }), pane('back', 112, 36, 46, 26, { state: 'boarded', statePattern: 4 }), pane('back', 182, 36, 46, 26, { sash: 'none' }), pane('back', 250, 36, 46, 26, { state: 'broken', statePattern: 11 }),
];
const FACTORY_HALL = { width: 280, depth: 186, height: 92, baseHeight: 6, door: 'none', wallTexture: 'brick', wear: 45, plinth: 6, floorTexture: 'slabs', ...FLAT, openings: FACTORY, steel: { spacing: 60, top: 'warren' } };

export const WORKS_PRESETS = [
  {
    id: 'abandoned-factory', name: 'Abandoned factory', note: 'An empty brick factory under a sawtooth roof that is losing its slates: smashed, boarded and bricked-up windows, a hole right through the front with the bricks in a heap below it, steel frames inside, and a square chimney that has lost its top',
    building: {
      ...FACTORY_HALL, roof: 'sawtooth', teeth: 3, roofTexture: 'slates', pilasters: 56, roofDamage: { missing: 25, pattern: 3 },
      extras: [{ type: 'factorychimney', wall: 'back', at: 78, shape: 'square', height: 290, foot: 44, mouth: 28, plinthHeight: 40, crown: 'broken', bands: '9', ladder: 'none' }],
      damage: [
        { wall: 'front', at: 186, width: 78, depth: 62, kind: 'hole', storey: 0, above: 8, edge: 'bricks', skin: 8, rubble: 38, number: 3 },
        { wall: 'right', at: 125, width: 26, depth: 26, kind: 'skin', storey: 0, above: 4, edge: 'bricks', number: 5 },
      ],
    },
  },
  {
    id: 'factory-ruin', name: 'Factory ruin', note: 'What is left of a brick factory: no roof, riveted steel trusses against the sky, half the front wall down with the bricks in a heap below it',
    building: {
      ...FACTORY_HALL, roof: 'gable', pitch: 20, leaveOut: ['roof'], wear: 60,
      damage: [
        { wall: 'front', at: 190, width: 110, depth: 74, kind: 'top', edge: 'bricks', skin: 8, rubble: 42, number: 3 },
        { wall: 'right', at: 125, width: 26, depth: 40, kind: 'top', edge: 'bricks', skin: 4, number: 5 },
      ],
    },
  },
  {
    id: 'steelworks', name: 'Steelworks', note: 'A great shed of rusty sheets on a brick foot between I-beam columns: a gate high enough for a crane, and a raised roof with windows along both sides to let the heat out',
    building: {
      width: 230, depth: 310, height: 120, baseHeight: 6, door: 'none', wallTexture: 'metal', lowerTexture: 'brick', lowerHeight: 28, wear: 30, roof: 'gable', pitch: 18, roofTexture: 'rustysheets', floorTexture: 'slabs', ...FLAT,
      openings: [
        gate(115, 96, 98, { leaf: 'open' }), ...[34, 196].map((at) => pane('front', at, 34, 52, 40)), ...[40, 115, 190].map((at) => pane('back', at, 40, 52, 40)),
        ...['left', 'right'].flatMap((w) => [35.5, 95.3, 155, 214.8, 274.5].map((at) => pane(w, at, 38, 52, 40))),
      ],
      upper: [{ width: 110, depth: 270, x: 60, y: 20, height: 50, wallTexture: 'metal', openings: [...['left', 'right'].flatMap((w) => [40, 103, 167, 230].map((at) => pane(w, at, 48, 24, 14, { across: 6, up: 2 }))), pane('front', 55, 50, 24, 14, { across: 6, up: 2 })] }],
      steel: { spacing: 60, outside: ['left', 'right'] },
      extras: [{ type: 'pipes', wall: 'back', count: '2', size: 6, run: 'up', to: 'height', height: 100, at: 77, end: 'wall' }, { type: 'pipes', wall: 'back', kind: 'duct', size: 18, run: 'up', to: 'height', height: 104, at: 152, end: 'wall' }],
    },
  },
  {
    id: 'old-brewery', name: 'Old brewery', note: 'A brick brewery of the old kind: two storeys of arched windows with the brewhouse tower rising out of them, stone bands, a dentil cornice and a slate roof, a dock for the barrels at its gate, an eight-sided chimney at its side, BREWERY across the front',
    building: {
      width: 250, depth: 170, height: 86, baseHeight: 14, door: 'none', wallTexture: 'brick', plinth: 6, bands: true, quoins: true, roof: 'hip', pitch: 35, roofTexture: 'slates', ridgeTiles: true, corniceStyle: 'dentils', cornice: 5, ...FLAT,
      extras: [{ type: 'dock', wall: 'front', at: 62, length: 92, depth: 36, front: 'brick', left: 'steps', right: 'ramp' }, { type: 'factorychimney', wall: 'right', at: 122, shape: 'eight', height: 330, foot: 44, mouth: 27, plinth: 'panels', plinthHeight: 46, crown: 'corbel', bands: '6', ladder: 'plain' }],
      openings: [
        gate(62, 50, 62, { shape: 'arch', head: 'keystone' }), ...[128, 172, 216].map((at) => arched('front', at, 26, 44, 24)), ...[35, 80, 125, 170, 215].map((at) => arched('back', at, 26, 44, 24)),
        ...['left', 'right'].flatMap((w) => [42, 85, 128].map((at) => arched(w, at, 26, 44, 24))),
      ],
      upper: [
        { height: 86, wallTexture: 'brick', lettering: [{ wall: 'front', text: 'BREWERY', at: 172, up: 72, height: 9, cut: false }], openings: [...[128, 172, 216].map((at) => arched('front', at, 26, 40, 14)), arched('front', 62, 34, 40, 14), ...[35, 80, 125, 170, 215].map((at) => arched('back', at, 26, 44, 18)), ...['left', 'right'].flatMap((w) => [42, 85, 128].map((at) => arched(w, at, 26, 44, 18)))] },
        { width: 124, depth: 126, x: 0, y: 0, height: 80, wallTexture: 'brick', openings: [...[34, 90].map((at) => arched('front', at, 28, 48, 16)), ...[34, 90].map((at) => arched('back', at, 28, 48, 16)), ...['left', 'right'].flatMap((w) => [36, 90].map((at) => arched(w, at, 28, 48, 16)))] },
      ],
    },
  },
  {
    id: 'power-station', name: 'Power station', note: 'A turbine hall in brick and pale stone: tall arched windows between piers, a stone cornice, the boiler house stepping up behind it, a felt roof, and two tall chimneys beside it',
    building: {
      width: 300, depth: 220, height: 150, baseHeight: 8, door: 'none', wallTexture: 'brick', lowerTexture: 'ashlar', lowerHeight: 26, plinth: 6, pilasters: 60, cornice: 8, corniceStyle: 'moulded', bands: true, roof: 'flat', felt: true, ...FLAT,
      openings: [
        gate(150, 40, 60), arched('front', 150, 34, 42, 84, { up: 3 }), ...[30, 90, 210, 270].map((at) => arched('front', at, 34, 92, 34)), ...[30, 90, 210, 270].map((at) => arched('back', at, 34, 92, 34)),
        ...['left', 'right'].flatMap((w) => [55, 110, 165].map((at) => arched(w, at, 34, 92, 34))),
      ],
      upper: [{ width: 260, depth: 110, x: 20, y: 90, height: 74, wallTexture: 'brick', openings: [...['front', 'back'].flatMap((w) => [32, 81, 130, 179, 228].map((at) => pane(w, at, 34, 40, 18))), ...['left', 'right'].flatMap((w) => [30, 80].map((at) => pane(w, at, 30, 40, 18)))] }],
      extras: [{ type: 'unit', kind: 'fan', x: 60, y: 55 }, { type: 'unit', kind: 'fan', x: 200, y: 55 }, { type: 'pipes', wall: 'back', kind: 'duct', size: 28, run: 'up', to: 'height', height: 128, at: 150, end: 'wall' }, ...[50, 170].map((at) => ({ type: 'factorychimney', wall: 'right', at, height: 440, foot: 54, mouth: 32, plinthHeight: 52, crown: 'flare', bands: '9', ladder: 'cage' }))],
    },
  },
];
/** Walls, trim, roof and doors; the steel keeps its own colours. */
export const WORKS_COLOURS: Record<string, [number, number, number, number]> = {
  'abandoned-factory': [0x8f4c3a, 0xb9b2a0, 0x4b5058, 0x4d6058], 'factory-ruin': [0x8f4c3a, 0xb9b2a0, 0x4b5058, 0x4d6058], steelworks: [0x8d6f5c, 0xcfc8b8, 0x6b4a3a, 0x3f5560],
  'old-brewery': [0xa4553d, 0xe2d6ba, 0x4b5058, 0x27493c], 'power-station': [0x9c5a41, 0xddd2b8, 0x55595e, 0x2f4d46],
};
export const WORKS_IDS = WORKS_PRESETS.map((p) => p.id);
