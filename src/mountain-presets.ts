// The mountain pass: a chalet, a viaduct of stone arches that crosses the
// track or carries it, avalanche galleries, a chapel, a cable car station and
// the hotel at the summit.
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width: 21, height: 30, sill: 26, frame: false, across: 2, up: 3, sash: 'casement', shutters: true, ...more });
const door = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width: 26, height: 54, frame: false, leaf: 'planks', ...more });

export const MOUNTAIN_PRESETS = [
  {
    id: 'mountain-chalet', name: 'Mountain chalet', note: 'A stone ground floor with a storey of logs over it, under a wide low roof with carved boards and braced timbers; a balcony with hearts cut out of its boards and flowers along it',
    building: {
      width: 160, depth: 124, height: 68, baseHeight: 6, door: 'none', wallTexture: 'rubble', roof: 'gable', ridge: 'depth', pitch: 24, roofTexture: 'shingle', overhangFront: 24, overhangBack: 12, overhangLeft: 18, overhangRight: 18, chimney: { x: 118, y: 84, width: 16, depth: 14, height: 18, brick: false, pots: 1 },
      openings: [door('front', 80, { step: true }), sash('front', 34), sash('front', 126), sash('left', 34), sash('left', 90), sash('right', 62), door('back', 50), sash('back', 112)],
      upper: [{ height: 60, wallTexture: 'logs', openings: [door('front', 80, { height: 48, leaf: 'glazed' }), sash('front', 36, { sill: 16 }), sash('front', 124, { sill: 16 }), sash('left', 62, { sill: 16 }), sash('right', 62, { sill: 16 }), sash('back', 50, { sill: 16 }), sash('back', 110, { sill: 16 })] }],
      extras: [
        { type: 'longbalcony', wall: 'front', storey: '2', at: 80, width: 144, reach: 22, high: 20, railing: 'hearts', flowers: 'boxes', held: 'braced', colour: 'wood', second: 'barrel' },
        { type: 'eaves', wall: 'front', deep: 10, edge: 'scallops', cut: 'hearts', repeat: 9, finial: 'spike', timbers: 'braced', apart: 40, colour: 'barrel', second: 'barrel' },
        { type: 'eaves', wall: 'back', deep: 8, edge: 'scallops', cut: 'none', finial: 'none', timbers: 'beams', apart: 40, colour: 'barrel', second: 'barrel' },
      ],
    },
  },
  { id: 'mountain-viaduct', name: 'Stone viaduct over the track', note: 'A road on stone arches: the track runs through the wide one, a lower arch on each side of it, buttresses up the piers and a stone wall along the road', building: { kind: 'viaduct' } },
  { id: 'mountain-viaduct-track', name: 'Viaduct that carries the track', note: 'Six tall arches in a row with a flat top between low kerbs, for a track that climbs to a pass and crosses a valley', building: { kind: 'viaduct', span: 66, side: 66, clearance: 84, archesLeft: 2, archesRight: 3, pier: 16, width: 160, top: 'track', edge: 'battlements', edgeHigh: 12, walls: 'ashlar' } },
  { id: 'mountain-avalanche-gallery', name: 'Avalanche gallery', note: 'A sloping concrete roof over the road that lets the snow slide past: pillars on the side of the valley, a wall on the side of the mountain, snow on top', building: { kind: 'snowgallery' } },
  { id: 'mountain-gallery-bend', name: 'Avalanche gallery round a bend', note: 'The same shelter round a curve of the pass, with arches between its pillars and grass on its roof', building: { kind: 'snowgallery', bend: 'in', radius: 520, angle: 40, pillars: 'arches', roof: 'grass', walls: 'rubble' } },
  {
    id: 'mountain-chapel', name: 'Mountain chapel', note: 'A small white chapel with a stone foot, a steep roof of shingles, pointed windows, and a bell hanging in a gable over the door',
    building: {
      width: 84, depth: 132, height: 66, baseHeight: 6, door: 'none', wallTexture: 'plain', plinth: 8, quoins: true, roof: 'gable', ridge: 'depth', pitch: 45, roofTexture: 'shingle', ridgeTiles: true, overhangFront: 0, overhangBack: 5, overhangLeft: 6, overhangRight: 6,
      openings: [door('front', 42, { width: 26, height: 50, shape: 'arch', step: true }), ...[34, 68, 102].flatMap((at) => ['left', 'right'].map((w) => sash(w, at, { width: 13, height: 34, sill: 20, shape: 'arch', shutters: false, across: 2, up: 3, sash: 'none', ledge: true }))), sash('back', 42, { width: 16, height: 30, sill: 28, shape: 'arch', shutters: false, sash: 'none', ledge: true })],
      extras: [{ type: 'bellgable', wall: 'front', at: 42, width: 34, rise: 40, foot: 14, bells: '1', top: 'curved', finial: 'cross', metal: 'gold', walls: 'plain' }],
    },
  },
  {
    id: 'mountain-cable-station', name: 'Cable car station', note: 'The station at the end of a cable car: a hall on a foot of rough stone with timber above, a steel platform out over the slope, and the cabin hanging in it, fixed to its frame and wheel',
    building: {
      width: 150, depth: 116, height: 64, baseHeight: 6, door: 'none', wallTexture: 'rubble', roof: 'gable', ridge: 'width', pitch: 22, roofTexture: 'seam', overhangFront: 14, overhangBack: 10, overhangLeft: 12, overhangRight: 6,
      openings: [door('front', 34, { step: true }), sash('front', 78, { shutters: false }), sash('front', 116, { shutters: false }), sash('left', 58, { shutters: false }), sash('back', 44, { shutters: false }), sash('back', 106, { shutters: false })],
      upper: [{ height: 92, wallTexture: 'planks', openings: [sash('front', 42, { width: 50, height: 40, sill: 22, across: 4, up: 2, shutters: false }), sash('front', 108, { width: 50, height: 40, sill: 22, across: 4, up: 2, shutters: false }), sash('left', 58, { width: 60, height: 40, sill: 22, across: 5, up: 2, shutters: false }), door('right', 58, { height: 46, width: 30, leaf: 'glazed' })] }],
      extras: [
        { type: 'cabledock', wall: 'right', storey: '2', at: 58, width: 104, reach: 64, high: 60, cabin: 'red', text: '7', railing: 'bars', paint: 'green' },
        { type: 'eaves', wall: 'left', deep: 9, edge: 'points', cut: 'none', finial: 'none', timbers: 'beams', apart: 38, colour: 'barrel', second: 'barrel' },
      ],
    },
  },
  {
    id: 'mountain-summit-hotel', name: 'Summit hotel', note: 'A big white hotel at the top of the pass: three storeys with green shutters under a deep slate roof with carved white boards and a dormer, two long balconies with turned rails and flowers all along the upper one',
    building: {
      width: 172, depth: 116, height: 70, baseHeight: 6, door: 'none', wallTexture: 'plain', plinth: 8, quoins: true, roof: 'gable', ridge: 'width', pitch: 40, roofTexture: 'slates', ridgeTiles: true, overhangFront: 9, overhangBack: 9, overhangLeft: 9, overhangRight: 9, dormers: [{ x: 86, y: 20, width: 28, height: 14 }],
      openings: [door('front', 86, { width: 34, leaf: 'fanlight', height: 54 }), sash('front', 35), sash('front', 137), sash('left', 33), sash('left', 83), sash('right', 33), sash('right', 83), door('back', 86), sash('back', 38), sash('back', 134)],
      upper: [1, 2].map(() => ({ height: 58, openings: [door('front', 86, { height: 46, leaf: 'glazed' }), ...[35, 137].map((at) => sash('front', at, { sill: 15 })), ...[33, 83].flatMap((at) => [sash('left', at, { sill: 15 }), sash('right', at, { sill: 15 })]), ...[35, 86, 137].map((at) => sash('back', at, { sill: 15 }))] })),
      extras: [
        { type: 'longbalcony', wall: 'front', storey: '2', at: 86, width: 56, reach: 24, high: 20, railing: 'balusters', flowers: 'boxes', held: 'braced', colour: 'white', second: 'barrel' },
        { type: 'longbalcony', wall: 'front', storey: '3', at: 86, width: 160, reach: 18, high: 20, railing: 'balusters', flowers: 'full', held: 'braced', colour: 'white', second: 'barrel' },
        ...['left', 'right'].map((wall) => ({ type: 'eaves', wall, deep: 9, edge: 'scallops', cut: 'holes', repeat: 8, finial: 'spike', timbers: 'none', colour: 'white', second: 'green' })),
      ],
    },
  },
];
export const MOUNTAIN_IDS = MOUNTAIN_PRESETS.map((p) => p.id);
/** Walls, trim, roof, doors. */
export const MOUNTAIN_COLOURS: Record<string, [number | null, number, number, number]> = {
  'mountain-chalet': [0xa9774a, 0xe9dfc8, 0x5b4a3e, 0x5c3a24], 'mountain-viaduct': [0xa59d8e, 0xc4bcab, 0x6f7276, 0x4b5359], 'mountain-viaduct-track': [0x9a9284, 0xbdb5a4, 0x8b8d8c, 0x4b5359], 'mountain-avalanche-gallery': [0xa5a39b, 0xc9c7bf, 0xb6b4ac, 0x4b5359], 'mountain-gallery-bend': [0x97907f, 0xc3bfb2, 0xb6b4ac, 0x4b5359],
  'mountain-chapel': [0xf3efe4, 0xcfc6b2, 0x5a4b40, 0x5c3a24], 'mountain-cable-station': [0xa47a50, 0xe4dccb, 0x5d6b70, 0x2f5d50], 'mountain-summit-hotel': [0xf1ebdc, 0xd9ccb0, 0x4c555c, 0x2f5d44],
};
