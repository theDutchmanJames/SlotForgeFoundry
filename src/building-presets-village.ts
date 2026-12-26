// A village along the road: stone and plastered houses with balconies, a café
// by the harbour and a pub with bay windows; one of them in low relief too.
import { DRESSED_IDS } from './building-presets-dressed.ts';
type Opening = Record<string, unknown>;
const sash = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 3, sash: 'casement', ledge: true, ...more });
const way = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });
const shut = { shutters: true };
/** A door out onto a balcony. */
const out = (wall: string, at: number): Opening => way(wall, at, 26, 58, { leaf: 'glazed' });
/** A plain window behind a bay. */
const behind = (at: number, width: number, height: number, sill: number): Opening => ({ wall: 'front', type: 'window', at, width, height, sill, frame: false });
const EAVES = { overhangFront: 5, overhangBack: 5, overhangLeft: 4, overhangRight: 4 };

export const VILLAGE_PRESETS = [
  {
    id: 'village-stone-house',
    name: 'Stone village house',
    note: 'Two storeys of rough stone under a low tiled roof: an arched plank door, shuttered windows, and a door upstairs onto an iron balcony',
    building: {
      width: 136, depth: 112, height: 86, baseHeight: 5, door: 'none', wallTexture: 'stone', ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 24, roofTexture: 'tile', ...EAVES,
      openings: [way('front', 40, 30, 62, { shape: 'arch', lintel: false }), sash('front', 100, 22, 34, 28, shut), sash('left', 56, 24, 32, 30), sash('right', 56, 24, 32, 30), sash('back', 38, 24, 32, 30), way('back', 96, 26, 60)],
      upper: [{ height: 78, wallTexture: 'stone', openings: [out('front', 40), sash('front', 100, 22, 36, 22, shut), sash('left', 56, 24, 34, 24), sash('right', 56, 24, 34, 24), sash('back', 38, 24, 34, 24), sash('back', 96, 24, 34, 24)] }],
      extras: [{ type: 'balcony', wall: 'front', storey: '2', at: 40, width: 50, reach: 16, railing: 'iron' }],
    },
  },
  {
    id: 'village-tall-house',
    name: 'Tall street house',
    note: 'Three storeys of plaster over a stone foot, narrow on the street: corner stones, floor bands, shutters, and a balcony on each upper floor, the lower one the full width',
    building: {
      width: 124, depth: 118, height: 90, baseHeight: 5, door: 'none', wallTexture: 'plain', lowerTexture: 'stone', lowerHeight: 26, quoins: true, bands: true, ridgeTiles: true,
      roof: 'hip', pitch: 24, roofTexture: 'tile', ...EAVES,
      openings: [way('front', 88, 32, 68, { leaf: 'fanlight', head: 'keystone' }), sash('front', 38, 26, 36, 32, { head: 'keystone' }), sash('left', 59, 24, 34, 32), sash('right', 59, 24, 34, 32), way('back', 62, 26, 60)],
      upper: [
        { height: 82, openings: [out('front', 36), out('front', 88), sash('left', 59, 24, 38, 24, shut), sash('right', 59, 24, 38, 24, shut), sash('back', 62, 24, 38, 24)] },
        { height: 74, openings: [sash('front', 34, 22, 36, 22, shut), out('front', 88), sash('left', 59, 24, 34, 22), sash('right', 59, 24, 34, 22), sash('back', 62, 24, 34, 22)] },
      ],
      extras: [
        { type: 'balcony', wall: 'front', storey: '2', at: 62, width: 104, reach: 17, railing: 'iron' },
        { type: 'balcony', wall: 'front', storey: '3', at: 88, width: 44, reach: 14, railing: 'iron' },
      ],
    },
  },
  {
    id: 'village-corner-house',
    name: 'Corner house on the square',
    note: 'A big plastered house for a corner of the course: arched shop doors on two sides, tall balcony doors above them, dressed stone corners and a low hipped roof of tiles',
    building: {
      width: 176, depth: 146, height: 92, baseHeight: 5, door: 'none', wallTexture: 'plain', plinth: 6, quoins: true, bands: true, ridgeTiles: true,
      roof: 'hip', pitch: 22, roofTexture: 'tile', ...EAVES,
      openings: [
        ...[38, 88, 138].map((at) => way('front', at, 32, 70, { shape: 'arch', lintel: false })), way('right', 46, 32, 70, { shape: 'arch', lintel: false }), sash('right', 104, 22, 38, 30, shut),
        ...[46, 104].map((at) => sash('left', at, 22, 38, 30, shut)), sash('back', 50, 26, 36, 30), way('back', 126, 28, 62),
      ],
      upper: [{
        height: 84,
        openings: [...[38, 138].map((at) => sash('front', at, 22, 42, 22, shut)), out('front', 88), out('right', 46), sash('right', 104, 22, 42, 22, shut), ...[46, 104].map((at) => sash('left', at, 22, 42, 22, shut)), ...[50, 126].map((at) => sash('back', at, 26, 38, 24))],
      }],
      extras: [
        { type: 'balcony', wall: 'front', storey: '2', at: 88, width: 56, reach: 18, railing: 'iron' },
        { type: 'balcony', wall: 'right', storey: '2', at: 46, width: 50, reach: 18, railing: 'iron' },
      ],
    },
  },
  {
    id: 'harbour-cafe',
    name: 'Harbour café',
    note: 'A café on the bend above the harbour: wide windows under striped awnings, a glazed dining room over them behind a long balcony, and a roof terrace with a railing',
    building: {
      width: 180, depth: 130, height: 86, baseHeight: 5, door: 'none', wallTexture: 'plain', plinth: 6, felt: true, quoins: true,
      roof: 'flat', roofRailing: true, railingStyle: 'iron', overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0,
      openings: [
        ...[39, 141].map((at) => ({ wall: 'front', type: 'window', at, width: 52, height: 44, sill: 14, frame: false, across: 3, up: 1, sash: 'shop', ledge: true, awning: 20 })),
        way('front', 90, 26, 62, { leaf: 'glazed' }), ...[36, 94].map((at) => sash('left', at, 22, 38, 26, shut)), ...[36, 94].map((at) => sash('right', at, 22, 38, 26, shut)), way('back', 60, 26, 60), sash('back', 124, 26, 36, 28),
      ],
      upper: [{
        height: 76, cornice: 5,
        openings: [...[34, 146].map((at) => ({ wall: 'front', type: 'window', at, width: 44, height: 40, sill: 18, frame: false, across: 4, up: 2, sash: 'casement', ledge: true })), out('front', 90), ...['left', 'right'].flatMap((w) => [36, 94].map((at) => sash(w, at, 22, 36, 22, shut))), ...[60, 124].map((at) => sash('back', at, 26, 36, 22))],
      }],
      extras: [
        { type: 'balcony', wall: 'front', storey: '2', at: 90, width: 148, reach: 18, railing: 'iron' },
        { type: 'blade', wall: 'right', at: 6, up: 96, height: 56, reach: 15, text: 'CAFE', shape: 'round' },
      ],
    },
  },
  {
    id: 'village-pub',
    name: 'Village pub',
    note: 'Brick below and half-timbered above, under a steep tiled roof with two chimney pots: a bay window either side of the door, a third one upstairs and a hanging sign',
    building: {
      width: 172, depth: 122, height: 88, baseHeight: 5, door: 'none', wallTexture: 'brick', plinth: 5, ridgeTiles: true,
      roof: 'gable', ridge: 'width', pitch: 42, roofTexture: 'tile', ...EAVES,
      openings: [behind(38, 40, 36, 22), behind(134, 40, 36, 22), way('front', 86, 30, 66, { head: 'hood', step: true }), ...['left', 'right'].map((w) => sash(w, 61, 28, 38, 28, { head: 'bricks' })), way('back', 50, 28, 62), sash('back', 118, 28, 38, 28)],
      upper: [{ height: 76, wallTexture: 'timber', openings: [behind(86, 34, 30, 28), ...[32, 140].map((at) => sash('front', at, 26, 34, 24)), ...['left', 'right'].map((w) => sash(w, 61, 26, 34, 24)), ...[50, 118].map((at) => sash('back', at, 26, 34, 24))] }],
      extras: [
        { type: 'bay', wall: 'front', storey: '1', at: 38, width: 58, reach: 14, height: 44, sill: 18, shape: 'angled' },
        { type: 'bay', wall: 'front', storey: '1', at: 134, width: 58, reach: 14, height: 44, sill: 18, shape: 'angled' },
        { type: 'bay', wall: 'front', storey: '2', at: 86, width: 50, reach: 11, height: 38, sill: 24, shape: 'square' },
        { type: 'blade', wall: 'front', at: 5, up: 98, height: 44, reach: 17, text: 'PUB', shape: 'square' },
      ],
      chimney: { x: 28, y: 78, width: 18, depth: 14, height: 26, brick: true, pots: 2 },
    },
  },
  {
    id: 'village-front',
    name: 'Street front, low relief',
    note: 'The front of a tall street house only 45 mm deep, its back open, to stand against a wall or a backdrop: balconies, shutters and half a tiled roof',
    building: {
      width: 124, depth: 45, height: 90, baseHeight: 5, door: 'none', wallTexture: 'plain', lowerTexture: 'stone', lowerHeight: 26, quoins: true, bands: true, leaveOut: ['back'],
      roof: 'slope', rises: 'back', pitch: 24, roofTexture: 'tile', overhangFront: 5, overhangBack: 0, overhangLeft: 0, overhangRight: 0,
      openings: [way('front', 88, 32, 68, { leaf: 'fanlight', head: 'keystone' }), sash('front', 38, 26, 36, 32, { head: 'keystone' })],
      upper: [{ height: 82, openings: [out('front', 36), sash('front', 90, 22, 42, 22, shut)] }, { height: 74, openings: [sash('front', 34, 22, 36, 22, shut), sash('front', 90, 22, 36, 22, shut)] }],
      extras: [{ type: 'balcony', wall: 'front', storey: '2', at: 36, width: 48, reach: 15, railing: 'iron' }],
    },
  },
];
export const VILLAGE_GROUP = ['Village', [...VILLAGE_PRESETS.map((p) => p.id), ...DRESSED_IDS]] as const;
