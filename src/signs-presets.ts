// Buildings that show what signs do: a race office with its notice board and a
// sign on a frame over the roof, a shop for spares with a giant spark plug, a
// tea bar with a sign on its awning, and a stand with signs along its walls.
type Opening = Record<string, unknown>;
const pane = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width: 30, height: 30, sill: 24, frame: true, across: 2, up: 2, ledge: true, ...more });
const door = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width: 28, height: 52, frame: true, leaf: 'glazed', ...more });
const FLAT = { door: 'none', roof: 'flat', overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0, baseHeight: 5 };
/** A chequered flag on its pole, drawn for these buildings. */
const FLAG = (() => {
  const W = 560, H = 400, n = 5, m = 4, at = (i: number, j: number) => [160 + (i * W) / n, Math.round(520 + (j * H) / m - 34 * Math.sin((i / n) * Math.PI * 2))], cell = (i: number, j: number) => [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)].map((p) => p.join(',')).join(' ');
  const all = Array.from({ length: n * m }, (_, q): [number, number] => [q % n, Math.floor(q / n)]), edge = [...Array.from({ length: n + 1 }, (_, i) => at(i, 0)), ...Array.from({ length: n + 1 }, (_, i) => at(n - i, m))].map((p) => p.join(',')).join(' ');
  return '760 1000|white:' + edge + '|black:' + all.filter(([i, j]) => (i + j) % 2 === 0).map(([i, j]) => cell(i, j)).join(';') + '|black:100,40 160,40 160,1000 100,1000';
})();

export const SIGNS_PRESETS = [
  {
    id: 'signs-race-office', name: 'Race office with signs', note: 'Two storeys in white and green: a sign you can read from both sides on a frame over the roof, one on the railing, a notice board with the times of the day beside the door, and loudspeakers on the corners',
    building: {
      width: 170, depth: 110, height: 72, ...FLAT, wallTexture: 'plain', roofRailing: false, railingStyle: 'lattice', cornice: 3,
      openings: [door('front', 30), pane('front', 136, { width: 38, across: 3 }), pane('left', 55), pane('right', 55), pane('back', 50), pane('back', 120)],
      upper: [{ height: 60, depth: 88, y: 22, wallTexture: 'clapboard', balcony: 0, railing: true, cornice: 4, openings: [door('front', 85, { height: 46 }), pane('front', 38, { width: 44, across: 3, sill: 16 }), pane('front', 132, { width: 44, across: 3, sill: 16 }), pane('left', 44, { sill: 16 }), pane('right', 44, { sill: 16 }), pane('back', 50, { sill: 16 }), pane('back', 120, { sill: 16 })] }],
      extras: [
        { type: 'framesign', x: 85, y: 50, width: 128, height: 32, clear: 14, text: 'RACE OFFICE', board: 'doors', letters: 'trim', shape: 'rect', rim: 'double' },
        { type: 'signs', wall: 'front', place: 'rail', at: 85, foot: 82, count: 1, width: 76, height: 15, shape: 'round', text1: 'RACE CONTROL' },
        { type: 'noticeboard', wall: 'front', at: 80, foot: 16, width: 58, row: 8, rows: 4, heading: 'TODAY', row1: '9:00 START', row2: '11:30 HEATS', row3: '14:00 FINAL', row4: '16:00 CUPS' },
        { type: 'roofspeakers', size: 12, corners: 'front', kind: 'horn' },
      ],
    },
  },
  {
    id: 'signs-spares-shop', name: 'Spares shop with a giant spark plug', note: 'A low shop in yellow and black: three signs in a row over the window, a picture of a flag you can change for your own, floodlights over the door and a giant spark plug on the roof',
    building: {
      width: 160, depth: 100, height: 84, ...FLAT, wallTexture: 'brick', cornice: 4,
      openings: [door('front', 28, { width: 30 }), pane('front', 82, { width: 52, height: 36, sill: 18, across: 3 }), door('back', 80, { leaf: 'planks' }), pane('left', 50), pane('right', 50)],
      extras: [
        { type: 'signs', wall: 'front', at: 80, foot: 66, count: 3, width: 46, height: 14, gap: 4, shape: 'banner', text1: 'TYRES', text2: 'SPARES', text3: 'OIL' },
        { type: 'picturesign', wall: 'front', at: 134, foot: 20, width: 34, height: 40, picture: FLAG, text: '', board: 'yellow', shape: 'rect', rimColour: 'black' },
        { type: 'giant', shape: 'sparkplug', height: 74, x: 80, y: 50 },
      ],
    },
  },
  {
    id: 'signs-tea-bar', name: 'Tea bar with signs', note: 'A small wooden tea bar in red and cream: a sign on the edge of its striped awning, a price list with a rounded top, an oval sign at the side and two loudspeakers under the roof',
    building: {
      width: 130, depth: 80, height: 74, ...FLAT, wallTexture: 'clapboard', cornice: 4,
      openings: [pane('front', 46, { width: 54, height: 30, sill: 26, across: 3 }), door('right', 40, { leaf: 'planks' }), pane('left', 40)],
      extras: [
        { type: 'fabricawning', wall: 'front', at: 46, width: 78, high: 74, reach: 26, held: 'brackets', edge: 'straight', colour: 'red', second: 'white' },
        { type: 'signs', wall: 'front', place: 'edge', at: 46, count: 1, width: 60, height: 13, shape: 'round', text1: 'TEA BAR' },
        { type: 'noticeboard', wall: 'front', at: 108, foot: 18, width: 40, row: 8, rows: 3, top: 'arch', heading: 'PRICES', row1: 'TEA 2', row2: 'CAKE 3', row3: 'SOUP 4', columns: 'plain' },
        { type: 'speakers', wall: 'left', at: 40, foot: 68, count: 2, spacing: 60, size: 9 },
      ],
    },
  },
  { id: 'signs-stand', name: 'Stand with signs along its walls', note: 'An open stand of six rows in blue and white with signs on the wall in front of the first row and on the back wall: write your own, as many as fit', building: { kind: 'grandstand', length: 300, rows: 6, rowDepth: 18, rowRise: 9, frontHeight: 18, backHeight: 20, aisles: 2, seats: true, benchStyle: 'seats', railings: true, frontSigns: 'TICKETS / CLUB STAND / PADDOCK', backSigns: 'GATE A / GATE B', signWide: 66, signHigh: 14, signShape: 'round' } },
];
export const SIGNS_IDS = SIGNS_PRESETS.map((p) => p.id);
/** Walls, trim, roof, doors. */
export const SIGNS_COLOURS: Record<string, [number | null, number, number, number]> = {
  'signs-race-office': [0xf1efe7, 0xffffff, 0x5a6168, 0x1f7a3d], 'signs-spares-shop': [0xd8d4c8, 0x23272b, 0x4b5058, 0xe3b21c], 'signs-tea-bar': [0xf3ead6, 0xfffaf0, 0x7c4038, 0xb3262b], 'signs-stand': [0xd4d3cd, 0xffffff, 0x5b6167, 0x1f4f8a],
};
