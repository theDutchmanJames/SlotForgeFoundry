// The paddock and what goes over the track: car shelters, a curved hangar, a
// round tower, a carousel platform, a three-sided billboard, three footbridges
// and a pavilion of two storeys.
export const PADDOCK_PRESETS = [
  { id: 'car-shelters', name: 'Timber car shelters', note: 'Three open shelters for cars: braced timber frames, a boarded back and a seamed roof that falls to the back', building: { kind: 'carshelter' } },
  { id: 'curved-hangar', name: 'Curved hangar', note: 'A hangar under one curve from ground to ground, sliding doors with a braced lower half on a rail, windows in the back', building: { kind: 'hangar' } },
  { id: 'round-tower', name: 'Round glazed tower', note: 'Two storeys of tall pointed windows between pilasters, a deck with a railing all round and a glazed lookout under a ribbed roof', building: { kind: 'roundtower' } },
  { id: 'carousel-platform', name: 'Carousel platform', note: 'A round viewing platform dressed as a carousel: a ring of pointed arches with a balustrade under a striped tent roof with a scalloped edge', building: { kind: 'carousel' } },
  { id: 'triple-billboard', name: 'Three-sided billboard', note: 'Three boards round one column, for a hairpin that is seen from every side', building: { kind: 'tripleboard' } },
  { id: 'bridge-suspension', name: 'Suspension bridge', note: 'A footbridge over the track hung from two cables between towers, crossed railings, brick piers with steps', building: { kind: 'trackbridge' } },
  { id: 'bridge-covered', name: 'Covered bridge', note: 'A timber bridge with boarded sides, crossed openings and a shingled roof over the whole length, on brick piers with steps', building: { kind: 'trackbridge', style: 'covered', width: 50 } },
  { id: 'bridge-bow', name: 'Iron bow bridge', note: 'Two iron bows with hangers and a web carry the deck over the track, crossed railings, brick piers with steps', building: { kind: 'trackbridge', style: 'bow' } },
  {
    id: 'paddock-pavilion',
    name: 'Two-storey pavilion',
    note: 'A white boarded pavilion: glazed doors under a long balcony with a crossed railing, sash windows, a tiled hipped roof',
    building: {
      width: 176, depth: 104, height: 58, baseHeight: 6, door: 'none', wallTexture: 'planks', cornice: 4, corniceStyle: 'moulded', roof: 'hip', pitch: 28, roofTexture: 'tile', railingStyle: 'lattice', overhangFront: 6, overhangBack: 6, overhangLeft: 6, overhangRight: 6,
      openings: [
        ...[34, 88, 142].map((at) => ({ wall: 'front', type: 'door', at, width: 28, height: 46, frame: true, leaf: 'glazed', lintel: true })),
        ...[44, 132].map((at) => ({ wall: 'back', type: 'window', at, width: 26, height: 30, sill: 14, frame: true, across: 2, up: 2, sash: 'sash', ledge: true })),
        ...['left', 'right'].map((wall) => ({ wall, type: 'window', at: 52, width: 26, height: 30, sill: 14, frame: true, across: 2, up: 2, sash: 'sash', ledge: true })),
      ],
      upper: [{
        width: 176, depth: 80, x: 0, y: 24, height: 52, balcony: 24, railing: true, wallTexture: 'planks',
        openings: [
          { wall: 'front', type: 'door', at: 88, width: 28, height: 40, frame: true, leaf: 'glazed' },
          ...[34, 142].map((at) => ({ wall: 'front', type: 'window', at, width: 26, height: 28, sill: 14, frame: true, across: 2, up: 2, sash: 'sash', ledge: true })),
          ...[44, 132].map((at) => ({ wall: 'back', type: 'window', at, width: 26, height: 28, sill: 14, frame: true, across: 2, up: 2, sash: 'sash', ledge: true })),
          ...['left', 'right'].map((wall) => ({ wall, type: 'window', at: 40, width: 26, height: 28, sill: 14, frame: true, across: 2, up: 2, sash: 'sash', ledge: true })),
        ],
      }],
    },
  },
];
