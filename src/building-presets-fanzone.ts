// The fanzone, with its food stalls, rides and floodlights, and the farm along
// a country stage.
type Opening = Record<string, unknown>;
const hatch = (wall: string, at: number, width: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height: 34, sill: 30, counter: true, awning: 20, ...more });
const back = (at: number, more: Opening = {}): Opening => ({ wall: 'back', type: 'door', at, width: 26, height: 60, frame: true, leaf: 'planks', step: true, ...more });
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
const sash = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 2, sash: 'casement', ledge: true, ...more });

export const FANZONE_PRESETS = [
  {
    id: 'doughnut-stall', name: 'Doughnut stall', note: 'A stall with a giant iced doughnut on its flat roof, a long counter under a striped awning and a scalloped shop front',
    building: {
      width: 124, depth: 88, height: 82, baseHeight: 5, door: 'none', wallTexture: 'boards', plinth: 5, felt: true, roof: 'flat', ...FLAT,
      openings: [hatch('front', 62, 88), hatch('right', 44, 44), back(62), sash('left', 44, 24, 28, 34)],
      extras: [{ type: 'front', shape: 'flat', face: 'sign', rise: 10, text: 'DOUGHNUTS' }, { type: 'giant', shape: 'doughnut', faces: 'front', height: 64, x: 62, y: 40 }],
    },
  },
  {
    id: 'ice-cream-stall', name: 'Ice cream kiosk', note: 'A square kiosk open on three sides, each with a counter and an awning, and an ice cream cone of three scoops standing on the roof',
    building: {
      width: 92, depth: 92, height: 80, baseHeight: 5, door: 'none', wallTexture: 'planks', plinth: 5, felt: true, roof: 'flat', cornice: 5, corniceStyle: 'moulded', ...FLAT,
      openings: [hatch('front', 46, 62), hatch('left', 46, 58), hatch('right', 46, 58), back(46)],
      extras: [{ type: 'giant', shape: 'icecream', faces: 'front', height: 74, x: 46, y: 44 }],
    },
  },
  {
    id: 'burger-bar', name: 'Burger bar', note: 'A roadside burger bar: a wide serving hatch, a glazed corner, a stepped shop front with its name and a burger over it as wide as a car',
    building: {
      width: 156, depth: 100, height: 84, baseHeight: 5, door: 'none', wallTexture: 'brick', plinth: 5, felt: true, roof: 'flat', ...FLAT,
      openings: [hatch('front', 50, 72), { wall: 'front', type: 'door', at: 124, width: 28, height: 62, frame: true, leaf: 'glazed' }, { wall: 'right', type: 'window', at: 50, width: 60, height: 38, sill: 20, frame: false, across: 3, up: 1, sash: 'shop', ledge: true, awning: 18 }, back(100), sash('back', 44, 26, 28, 34)],
      extras: [{ type: 'front', shape: 'flat', face: 'sign', rise: 12, text: 'BURGER BAR' }, { type: 'giant', shape: 'burger', faces: 'front', height: 46, x: 78, y: 52 }],
    },
  },
  {
    id: 'drinks-stall', name: 'Drinks stall', note: 'A boarded bar under a pitched roof with its name in big letters across the slope, a counter along the front and one at the side',
    building: {
      width: 140, depth: 92, height: 74, baseHeight: 5, door: 'none', wallTexture: 'boards', plinth: 5, roof: 'gable', ridge: 'width', pitch: 32, roofTexture: 'seam', overhangFront: 8, overhangBack: 5, overhangLeft: 5, overhangRight: 5,
      openings: [hatch('front', 70, 100, { awning: 0 }), hatch('left', 46, 48, { awning: 0 }), back(70)],
      extras: [{ type: 'roofsign', wall: 'front', at: 70, up: 14, width: 112, height: 26, text: 'DRINKS' }],
    },
  },
  { id: 'container-bar', name: 'Stacked container bar', note: 'Four shipping containers, two deep and two high, each its own part to paint, with a deck and a railing on top for the crowd', building: { kind: 'containerstack' } },
  { id: 'ferris-wheel', name: 'Ferris wheel', note: 'A big wheel on two pairs of braced legs, twelve striped gondolas that swing on their pins; it turns if you leave the axle free', building: { kind: 'ferriswheel' } },
  { id: 'dodgems', name: 'Dodgems', note: 'A dodgem ride: arcades round a floor with a kerb, a low roof, lettered boards with bulbs round its edge and six cars', building: { kind: 'dodgems' } },
  { id: 'toilet-cabins', name: 'Toilet cabins', note: 'A row of four portable cabins with ribbed walls, doors with a latch, round roofs and vent pipes', building: { kind: 'toilets' } },
  { id: 'floodlight-tower', name: 'Floodlight tower', note: 'A square lattice mast with fifteen lamps at the top, a platform under them and a ladder up the back; a model without wiring', building: { kind: 'floodtower' } },
];
export const FARM_PRESETS = [
  {
    id: 'farmhouse', name: 'Farmhouse', note: 'A long stone farmhouse under a steep tiled roof with a chimney at the end: a porch over the plank door, shuttered windows and a lean-to at the side',
    building: {
      width: 174, depth: 108, height: 78, baseHeight: 5, door: 'none', wallTexture: 'stone', ridgeTiles: true, roof: 'gable', ridge: 'width', pitch: 42, roofTexture: 'tile', overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4,
      openings: [{ wall: 'front', type: 'door', at: 87, width: 28, height: 58, frame: false, leaf: 'planks', lintel: true }, ...[36, 138].map((at) => sash('front', at, 24, 32, 26, { shutters: true })), ...[44, 126].map((at) => sash('back', at, 24, 32, 26)), { wall: 'back', type: 'door', at: 85, width: 26, height: 56, frame: false, leaf: 'planks', lintel: true }, sash('left', 54, 24, 32, 26)],
      extras: [{ type: 'porch', wall: 'front', at: 87, width: 46, reach: 22, height: 68, roof: 'flat' }, { type: 'annex', wall: 'right', at: 54, width: 84, depth: 44, height: 56, roof: 'lean', opening: 'window' }],
      chimney: { x: 24, y: 72, width: 18, depth: 14, height: 24, brick: true, pots: 2 },
    },
  },
  {
    id: 'stable', name: 'Stable', note: 'A boarded stable of three boxes on a brick foot, a plank door with a window beside it for each, under a long tiled roof that reaches out over the yard',
    building: {
      width: 188, depth: 84, height: 66, baseHeight: 5, door: 'none', wallTexture: 'planks', lowerTexture: 'brick', lowerHeight: 18, ridgeTiles: true, roof: 'gable', ridge: 'width', pitch: 28, roofTexture: 'tile', overhangFront: 12, overhangBack: 4, overhangLeft: 3, overhangRight: 3,
      openings: [...[24, 82, 139].flatMap((at) => [{ wall: 'front', type: 'door', at, width: 24, height: 52, frame: true, leaf: 'planks' }, sash('front', at + 28, 13, 18, 30, { across: 1, up: 1, sash: 'sash' })]), ...['left', 'right'].map((wall) => sash(wall, 42, 24, 20, 30, { up: 1 })), ...[40, 142].map((at) => sash('back', at, 24, 18, 32, { up: 1 }))],
    },
  },
  { id: 'farm-fence', name: 'Farm fence and gate', note: 'Two sections of three-rail fence with a five-bar gate between heavy posts, wide enough for a cart; as many sections as you need', building: { kind: 'farmfence' } },
];
/** Fences and gates, each a straight row with a gate to match. */
export const FENCE_PRESETS = [
  { id: 'picket-fence', name: 'White picket fence', note: 'Pointed pickets that dip between posts with a ball on top, and a garden gate', building: { kind: 'gardenfence', line: 'scallop', cap: 'ball', height: 26 } },
  { id: 'garden-fence', name: 'Garden fence with trellis', note: 'Closed boards with a trellis on top between capped posts, and a boarded gate', building: { kind: 'gardenfence', style: 'boards', height: 54, trellis: true, cap: 'flat', post: 3.6, gateWidth: 40 } },
  { id: 'woven-fence', name: 'Woven garden fence', note: 'Woven panels between capped posts, without a gate', building: { kind: 'gardenfence', style: 'woven', height: 50, cap: 'flat', count: 3, length: 60, postEvery: 60, gate: 'none' } },
  { id: 'slat-fence', name: 'Modern slat fence', note: 'Horizontal slats with light between them, and a sliding gate for a drive', building: { kind: 'gardenfence', style: 'slats', height: 48, gate: 'slide', gateState: 'ajar', gateWidth: 110 } },
  { id: 'iron-railings', name: 'Wrought iron railings', note: 'Spear-topped railings with a band of rings, and a drive gate in two leaves', building: { kind: 'gardenfence', style: 'iron', height: 46, cap: 'ball', gate: 'double', gateState: 'ajar', gateWidth: 100 } },
  { id: 'palisade-fence', name: 'Palisade fence', note: 'Steel pales with three points round a yard or a paddock, and a gate wide enough for a lorry', building: { kind: 'gardenfence', style: 'palisade', height: 66, gate: 'double', gateWidth: 130 } },
  { id: 'chain-link-fence', name: 'Chain-link fence', note: 'Diamond mesh between steel posts, and a gate in a frame', building: { kind: 'gardenfence', style: 'chain', height: 60, post: 2.4 } },
  { id: 'crowd-barriers', name: 'Crowd barriers', note: 'Four loose barriers in a row, to keep the crowd off the road', building: { kind: 'gardenfence', style: 'barrier', height: 35, count: 4, length: 66, postEvery: 66, post: 2, gate: 'none' } },
];
export const FANZONE_COLOURS: Record<string, [number, number, number, number]> = {
  'doughnut-stall': [0xf0dcb8, 0xf7f2e6, 0x5a5f66, 0xd1568a], 'ice-cream-stall': [0xe9c58a, 0xf9f1df, 0x5a5f66, 0xe07f9d], 'burger-bar': [0xd49a50, 0xf3d25a, 0x4b5058, 0x8c2f22], 'drinks-stall': [0x9a6b3f, 0xf4ecd8, 0x36505c, 0x1f4a3b],
  'container-bar': [0x2f6187, 0xe8e6df, 0x23282d, 0xc2572b], 'ferris-wheel': [0xf0c23c, 0xf6f3ea, 0x3b4148, 0xb3262b], dodgems: [0x2f6187, 0xf3d25a, 0x24507c, 0xb3262b], 'toilet-cabins': [0x2f7f8c, 0xf1f3f2, 0xdfe5e4, 0x3b93a0], 'floodlight-tower': [0xc9cdc9, 0xf7f3d6, 0x8d9a94, 0x3b4148],
  farmhouse: [0xb9a88c, 0xe5dcc6, 0x9c5038, 0x4a6b4c], stable: [0x7a4b30, 0xefe6d2, 0x6a4a3c, 0x3d5a43], 'farm-fence': [0x8f8a7c, 0xd8ccb4, 0x5b5148, 0xe8e4d8],
  ...Object.fromEntries(['picket-fence', 'garden-fence', 'woven-fence', 'slat-fence', 'iron-railings', 'palisade-fence', 'chain-link-fence', 'crowd-barriers'].map((id): [string, [number, number, number, number]] => [id, [0x8f8a7c, 0xf1eee6, 0x5b5148, 0x8a6440]])),
};
export const FANZONE_GROUP = ['Fanzone', FANZONE_PRESETS.map((p) => p.id)] as const, FARM_GROUP = ['Farm', FARM_PRESETS.map((p) => p.id)] as const, FENCE_GROUP = ['Fences and gates', FENCE_PRESETS.map((p) => p.id)] as const;
