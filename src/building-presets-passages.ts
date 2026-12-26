// Buildings with a way right through them, and one on sloping ground: a town
// gate between two towers, a coaching inn with an archway to its yard, a
// clubhouse the track runs under and a house on a hillside.
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, lintel: true, ...more });
const way = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });
const EAVES = { overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4 };

export const PASSAGE_PRESETS = [
  {
    id: 'town-gate-house', name: 'Town gate house', note: 'An old gate of the town: a pointed archway of stone right through it, a round tower with battlements at both front corners, and the room of the gatekeeper above',
    building: {
      width: 172, depth: 104, height: 92, baseHeight: 5, door: 'none', wallTexture: 'stone', roof: 'gable', ridge: 'width', pitch: 38, roofTexture: 'slates', ridgeTiles: true, ...EAVES,
      openings: [way('left', 30, 24, 56), way('right', 74, 24, 56)],
      upper: [{ height: 66, wallTexture: 'stone', openings: [sash('front', 70, 16, 34, 18), sash('front', 102, 16, 34, 18), ...[40, 86, 132].map((at) => sash('back', at, 18, 34, 18)), sash('left', 30, 18, 34, 18), sash('right', 74, 18, 34, 18)] }],
      extras: [{ type: 'passage', way: 'front', at: 86, width: 46, height: 70, top: 'pointed', edge: 'stones', edgeWide: 7 }, ...['frontleft', 'frontright'].map((corner) => ({ type: 'cornertower', corner, width: 46, height: 212, rows: '3', count: '3', windows: 'slit', windowWidth: 5, windowHeight: 24, roof: 'flat', cornice: 'arches' }))],
    },
  },
  {
    id: 'coaching-inn', name: 'Inn with a coach passage', note: 'A long inn, stone below and timber-framed above; beside its door a flat archway, lined with boards, lets the coaches through to the yard at the back',
    building: {
      width: 184, depth: 112, height: 82, baseHeight: 5, door: 'none', wallTexture: 'stone', plinth: 5, roof: 'gable', ridge: 'width', pitch: 40, roofTexture: 'tile', ridgeTiles: true, ...EAVES, chimney: { x: 26, y: 56, width: 18, depth: 14, height: 26 },
      openings: [sash('front', 28, 24, 38, 24), way('front', 70, 26, 60, { leaf: 'fanlight' }), ...[36, 78].map((at) => sash('left', at, 22, 38, 24)), way('right', 56, 24, 58), sash('back', 112, 24, 38, 24), way('back', 154, 24, 58)],
      upper: [{ height: 76, wallTexture: 'timber', openings: [...[36, 92, 148].map((at) => sash('front', at, 26, 34, 24)), sash('left', 56, 26, 34, 24), sash('right', 56, 26, 34, 24), ...[36, 92, 148].map((at) => sash('back', at, 26, 34, 24))] }],
      extras: [{ type: 'passage', way: 'front', at: 128, width: 46, height: 64, top: 'square', edge: 'stones', edgeWide: 6, inside: 'boards' }, { type: 'blade', wall: 'front', at: 92, up: 44, height: 40, text: 'INN' }],
    },
  },
  {
    id: 'clubhouse-over-track', name: 'Clubhouse over the track', note: 'The track runs right under this clubhouse of dressed stone, through a wide flat arch: the base is open there, so the road lies on the table and a two-lane track has room. It lifts off to reach a car, with notches for your fingers, and drops back over plates that stay on the table',
    building: {
      width: 316, depth: 124, height: 96, baseHeight: 10, door: 'none', wallTexture: 'ashlar', quoins: true, bands: true, cornice: 5, roof: 'flat', roofRailing: true, railingStyle: 'bars',
      openings: [way('left', 32, 24, 58), way('right', 92, 24, 58), sash('left', 88, 22, 40, 26), sash('right', 36, 22, 40, 26)],
      upper: [{ height: 72, wallTexture: 'ashlar', openings: [...[42, 106, 210, 274].map((at) => sash('front', at, 24, 42, 16)), ...[42, 106, 210, 274].map((at) => sash('back', at, 24, 42, 16)), ...[36, 88].map((at) => sash('left', at, 24, 42, 16)), ...[36, 88].map((at) => sash('right', at, 24, 42, 16))] }],
      extras: [{ type: 'passage', way: 'front', at: 158, width: 214, height: 84, top: 'segment', track: 'yes', edge: 'stones', edgeWide: 7, seat: 'plates', grip: 'notches' }],
    },
  },
  {
    id: 'hillside-house', name: 'House on a hillside', note: 'A house on a slope: its walls stand upright on a stone plinth that goes down the hill in steps, with a flight of steps from every door to the ground. On the Track Planner the ground rises under it by itself',
    building: {
      width: 150, depth: 116, height: 80, baseHeight: 6, door: 'none', wallTexture: 'boards', roof: 'gable', ridge: 'width', pitch: 38, roofTexture: 'tile', ridgeTiles: true, ...EAVES, chimney: { x: 116, y: 58, width: 18, depth: 14, height: 26 },
      openings: [way('front', 108, 26, 60, { leaf: 'fanlight' }), sash('front', 34, 24, 38, 24), sash('front', 68, 24, 38, 24), sash('left', 36, 22, 38, 24), sash('left', 80, 22, 38, 24), way('right', 78, 24, 58), sash('right', 32, 22, 38, 24), sash('back', 40, 24, 38, 24), sash('back', 110, 24, 38, 24)],
      extras: [{ type: 'slope', low: 'left', fall: 34, over: 8, shape: 'steps', steps: '5', face: 'stone' }],
    },
  },
];
/** Walls (null: each in the colour of its own material), trim, roof and doors. */
export const PASSAGE_COLOURS: Record<string, [number | null, number, number, number]> = {
  'town-gate-house': [0xb8ab92, 0xddd2ba, 0x4a525c, 0x5a3f2c], 'coaching-inn': [null, 0xeadfc8, 0x8c4a35, 0x2f4a3c],
  'clubhouse-over-track': [0xd9ccb2, 0xf4eddd, 0x5b6167, 0x8c2f2a], 'hillside-house': [0x6f8a86, 0xf1ead9, 0x7a4334, 0x8a3b2c],
};
export const PASSAGE_IDS = PASSAGE_PRESETS.map((p) => p.id);
