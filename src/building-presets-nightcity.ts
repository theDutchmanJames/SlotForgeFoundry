// A night race through a modern city: glass towers beside the track, a hotel that
// spans it, a pit building behind glass and stands under large curved roofs.
type Opening = Record<string, unknown>;
const pane = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 4, up: 1, sash: 'shop', ...more });
const door = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'six', lintel: true, ...more });

export const NIGHTCITY_PRESETS = [
  {
    id: 'night-tower', name: 'Glass tower', note: 'A tower of glass with cut corners over a high lobby: warm light in some of its windows, a canopy at the door and your own name over it; every side of a block prints flat',
    building: { kind: 'glasstower' },
  },
  {
    id: 'night-tower-slim', name: 'Slim tower with fins', note: 'A slim tower with rounded sides that steps back twice, upright fins up its whole height and a crown of fins on top',
    building: { kind: 'glasstower', shape: 'bow', width: 88, depth: 78, storeys: 15, storeyHigh: 20, steps: 2, stepIn: 7, grid: 'tall', frames: 'bronze', fins: 'upright', finShape: 'taper', crown: 'fins', text: 'APEX' },
  },
  {
    id: 'night-hotel-bridge', name: 'Hotel over the track', note: 'Two towers with three storeys of rooms between them, high over the track: cars drive through under it, and its name runs along the front',
    building: { kind: 'trackhotel' },
  },
  {
    id: 'night-stand', name: 'Stand with a curved roof', note: 'Seven rows of seats under one large curved roof on ribs from behind, so that no post stands in front of anyone',
    building: { kind: 'grandstand', length: 300, rows: 7, aisles: 2, rowDepth: 14, rowRise: 8, benchStyle: 'seats', cover: 'arc', coverHigh: 56, coverOut: 14, coverBay: 60, title: 'WEST STAND' },
  },
  {
    id: 'night-stand-bend', name: 'Curved roof round a bend', note: 'The same stand round the outside of a bend, its large roof rising to the front like a wing; the Track Planner fits it to your corner',
    building: { kind: 'grandstand', rows: 6, aisles: 1, rowDepth: 14, rowRise: 8, benchStyle: 'seats', cover: 'wing', coverHigh: 60, coverOut: 14, curve: { radius: 420, angle: 60, facing: 'in' } },
  },
  {
    id: 'night-pit-building', name: 'Glass pit building', note: 'Three pit boxes with a lounge over them behind one long front of glass, its fins in a wave, tall glass at both ends and a railing round the roof, from where guests watch the race',
    building: {
      rooms: { along: 'width', sizes: [100, 100, 100] }, depth: 130, height: 74, doorWidth: 78, doorHeight: 52, door: 'panel', numbers: true, wallTexture: 'panels', roof: 'flat', felt: true, overhangFront: 2, overhangBack: 2, overhangLeft: 2, overhangRight: 2, railingStyle: 'glass',
      openings: [0, 1, 2].map((i) => door('back', 34 + i * 100, 27, 56)).concat([0, 1, 2].map((i) => pane('back', 74 + i * 100, 32, 22, 32, { across: 3, sash: 'casement' }))),
      roofRailing: true,
      upper: [{ height: 62, wallTexture: 'panels', openings: [50, 150, 250].map((x) => pane('back', x, 56, 26, 20, { sash: 'casement', ledge: true })) }],
      extras: [
        { type: 'glassfront', wall: 'front', at: 150, width: 290, foot: 78, height: 54, grid: 'grid', pane: 12, frames: 'white', lit: 'many', fins: 'upright', finShape: 'wave', finReach: 7 },
        ...['left', 'right'].map((wall) => ({ type: 'glassfront', wall, at: 65, width: 116, foot: 8, height: 124, grid: 'diamonds', frames: 'white', pane: 14 })),
      ],
    },
  },
];
export const NIGHTCITY_COLOURS: Record<string, [number | null, number, number, number]> = {
  'night-tower': [0xe6e9ea, 0xf0c25a, 0x3a4650, 0x24507c], 'night-tower-slim': [0x33404a, 0xd9a24a, 0x2b343c, 0x8a5a2a], 'night-hotel-bridge': [0xeceae4, 0xf0c25a, 0x46525c, 0x7a2f4a],
  'night-stand': [0xc9ced2, 0x5fa8dc, 0xf1f2f0, 0x1f3f6e], 'night-stand-bend': [0xc9ced2, 0xb884cc, 0xf1f2f0, 0x5a2f6e], 'night-pit-building': [0xeceeee, 0x2f5f9a, 0x46525c, 0x2f5f9a],
};
export const NIGHTCITY_IDS = NIGHTCITY_PRESETS.map((p) => p.id);
export const NIGHTCITY_GROUP = ['Night race in the city', NIGHTCITY_IDS] as const;
