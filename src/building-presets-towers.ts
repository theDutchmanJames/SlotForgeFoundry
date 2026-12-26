// Buildings with a tower or with glass on the roof: a corner house with a round
// tower, a town hall with a clock tower, a market hall under glass, a villa
// with a turret and a school with a clock tower against its front.
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, lintel: true, ...more });
const way = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });
const EAVES = { overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4 };
const KEY = { head: 'keystone' };

export const TOWER_PRESETS = [
  {
    id: 'corner-house-tower', name: 'Corner house with a round tower', note: 'A brick house on a street corner, a round tower of three storeys at its corner under a pointed roof of slates; shop doors below, tall windows above',
    building: {
      width: 160, depth: 136, height: 86, baseHeight: 5, door: 'none', wallTexture: 'brick', plinth: 5, bands: true, roof: 'hip', pitch: 36, roofTexture: 'slates', ridgeTiles: true, ...EAVES,
      openings: [way('front', 64, 28, 66, { leaf: 'glazed' }), sash('front', 116, 48, 44, 20, { across: 4, up: 2 }), sash('left', 34, 22, 42, 26), sash('left', 76, 22, 42, 26), sash('right', 40, 22, 42, 26), way('right', 98, 28, 62), sash('back', 42, 24, 40, 28), sash('back', 116, 24, 40, 28)],
      upper: [{ height: 76, wallTexture: 'brick', openings: [...[62, 98, 134].map((at) => sash('front', at, 20, 42, 18)), ...[34, 76].map((at) => sash('left', at, 20, 42, 18)), ...[40, 98].map((at) => sash('right', at, 20, 42, 18)), ...[42, 116].map((at) => sash('back', at, 22, 40, 20))] }],
      extras: [{ type: 'cornertower', corner: 'frontleft', width: 58, height: 216, rows: '3', count: '3', windowWidth: 11, windowHeight: 32, roofHeight: 74, finial: 'ball' }],
    },
  },
  {
    id: 'town-hall-clock', name: 'Town hall with a clock tower', note: 'A stately hall of dressed stone, its door under an arch and tall windows on two floors; on the ridge a square tower with four clocks, a belfry with its bell and a roof of green copper',
    building: {
      width: 180, depth: 128, height: 84, baseHeight: 8, door: 'none', wallTexture: 'ashlar', plinth: 6, quoins: true, bands: true, cornice: 5, corniceStyle: 'moulded', roof: 'hip', pitch: 32, roofTexture: 'slates', ridgeTiles: true, ...EAVES,
      openings: [way('front', 90, 36, 70, { shape: 'arch', lintel: false }), ...[24, 54, 126, 156].map((at) => sash('front', at, 18, 44, 22, KEY)), ...[36, 92].map((at) => sash('left', at, 22, 44, 22, KEY)), ...[36, 92].map((at) => sash('right', at, 22, 44, 22, KEY)), ...[34, 78, 152].map((at) => sash('back', at, 22, 44, 22)), way('back', 116, 28, 62)],
      upper: [{ height: 74, wallTexture: 'ashlar', openings: [...[24, 54, 90, 126, 156].map((at) => sash('front', at, 18, 46, 16, KEY)), ...[36, 92].map((at) => sash('left', at, 22, 46, 16, KEY)), ...[36, 92].map((at) => sash('right', at, 22, 46, 16, KEY)), ...[34, 78, 116, 152].map((at) => sash('back', at, 22, 46, 16))] }],
      extras: [{ type: 'clocktower', wall: 'roof', x: 90, y: 64, width: 46, rise: 60, windows: 'none', clockWidth: 30, marks: 'numerals', hour: '3', minute: '40', belfry: 'bell', belfryHeight: 38, roof: 'bell', cover: 'seams', roofHeight: 46, finial: 'spike' }],
    },
  },
  {
    id: 'market-hall-glass', name: 'Market hall with a glass roof', note: 'A long hall of brick, open through five arches on each side, with a wide door at both ends; a strip of glass in each slope of its roof, so the stalls inside stand in daylight',
    building: {
      width: 220, depth: 132, height: 82, baseHeight: 5, door: 'none', wallTexture: 'brick', plinth: 5, quoins: true, cornice: 4, corniceStyle: 'dentils', roof: 'gable', ridge: 'width', pitch: 30, roofTexture: 'seam', gutters: true, overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4,
      openings: [...[30, 70, 110, 150, 190].map((at) => way('front', at, 28, 62, { shape: 'arch', lintel: false, leaf: 'open' })), ...[30, 70, 110, 150, 190].map((at) => way('back', at, 28, 62, { shape: 'arch', lintel: false, leaf: 'open' })), way('left', 66, 44, 68, { shape: 'arch', lintel: false }), way('right', 66, 44, 68, { shape: 'arch', lintel: false })],
      extras: [{ type: 'glassroof', sides: 'both', x: 110, y: 34, width: 164, depth: 32, panes: '14', rows: '2' }],
    },
  },
  {
    id: 'turret-villa', name: 'Villa with a turret', note: 'A plastered villa with an eight-sided turret at its corner that begins above the ground on a stepped foot, under a bell-shaped roof with a weather vane; blue shutters beside the front windows',
    building: {
      width: 146, depth: 124, height: 84, baseHeight: 6, door: 'none', wallTexture: 'plain', lowerTexture: 'stone', lowerHeight: 22, quoins: false, bands: false, roof: 'gable', ridge: 'width', pitch: 38, roofTexture: 'tile', ridgeTiles: true, ...EAVES,
      openings: [way('front', 104, 26, 62, { leaf: 'fanlight' }), sash('front', 42, 22, 38, 30, { shutters: true }), ...[36, 88].map((at) => sash('left', at, 22, 38, 30)), ...[44, 90].map((at) => sash('right', at, 22, 38, 30)), sash('back', 38, 24, 38, 30), way('back', 100, 26, 60)],
      upper: [{ height: 74, openings: [sash('front', 32, 18, 38, 20, { shutters: true }), sash('front', 84, 18, 38, 20, { shutters: true }), ...[36, 82].map((at) => sash('left', at, 22, 38, 20)), ...[44, 90].map((at) => sash('right', at, 22, 38, 20)), ...[38, 100].map((at) => sash('back', at, 24, 38, 20))] }],
      extras: [{ type: 'cornertower', corner: 'frontright', shape: 'eight', foot: 'steps', start: 92, width: 46, height: 226, rows: '2', count: '3', windowWidth: 10, windowHeight: 30, windows: 'square', roof: 'bell', cover: 'slates', roofHeight: 54, finial: 'vane' }],
    },
  },
  {
    id: 'school-clock-tower', name: 'School with a clock tower', note: 'A brick school with tall windows: a square clock tower with battlements against its front, and a long lantern on the ridge that lets light and air into the classrooms',
    building: {
      width: 218, depth: 126, height: 92, baseHeight: 5, door: 'none', wallTexture: 'oldbrick', plinth: 6, roof: 'gable', ridge: 'width', pitch: 34, roofTexture: 'slates', overhangFront: 4, overhangBack: 4, overhangLeft: 4, overhangRight: 4,
      openings: [...[24, 56, 88].map((at) => sash('front', at, 20, 54, 22, { up: 4 })), sash('front', 194, 20, 54, 22, { up: 4 }), ...[36, 90].map((at) => sash('left', at, 24, 54, 22, { up: 4 })), way('right', 63, 34, 66, { shape: 'arch', lintel: false }), ...[30, 70, 110, 150, 190].map((at) => sash('back', at, 22, 54, 22, { up: 4 }))],
      extras: [{ type: 'clocktower', wall: 'front', at: 146, width: 50, out: 'half', height: 186, rows: '3', count: '3', windowWidth: 11, windowHeight: 24, cornice: 'arches', roof: 'flat', clocks: '1', clockWidth: 28, hour: '8', minute: '30' }, { type: 'lantern', x: 66, y: 63, length: 84, width: 28, height: 13, panes: '8', roof: 'gable' }],
    },
  },
];
/** Walls, trim, roof and doors. */
export const TOWER_COLOURS: Record<string, [number, number, number, number]> = {
  'corner-house-tower': [0xa3553f, 0xe6dcc6, 0x4b5563, 0x2f4d46], 'town-hall-clock': [0xd8cbb0, 0xf2ecdd, 0x5f8f82, 0x35414a], 'market-hall-glass': [0xb06a4b, 0xe9e2cf, 0x6d7f86, 0x2f5d50],
  'turret-villa': [0xeadfc8, 0xf6f1e4, 0xa35a42, 0x3f5f7d], 'school-clock-tower': [0x96503d, 0xded3bb, 0x4b5058, 0x24507c],
};
export const TOWER_IDS = TOWER_PRESETS.map((p) => p.id);
