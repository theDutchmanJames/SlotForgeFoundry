// Buildings in one strong colour: trim strips, windows in one frame, doors
// with a small window, roofs with a coloured edge on every step, a link bridge
// to the building beside it, and a grandstand with open trusses.
type Opening = Record<string, unknown>;
const row = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width: 50, height: 26, sill: 24, frame: true, group: 4, across: 1, up: 1, ...more });
const pane = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width: 20, height: 26, sill: 24, frame: true, across: 2, up: 2, ...more });
const door = (wall: string, at: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width: 23, height: 46, frame: true, leaf: 'small', handle: 'knob', ...more });
const strip = (place: string, high: number, more: Record<string, unknown> = {}) => ({ place, high, colour: 'trim', ...more });
const panel = (wall: string, start: number, end: number, from: number, to: number, more: Record<string, unknown> = {}) => strip('panel', 1.8, { wall, start, end, from, to, field: 'white', ...more });

export const TRIM_PRESETS = [
  {
    id: 'trim-clubhouse', name: 'Clubhouse with a link bridge', note: 'Two storeys in white with one strong colour everywhere: strips under the windows, windows in one frame, doors with a small window, a roof on the step, and a bridge across to the next building with a name on it',
    building: {
      width: 177, depth: 126, height: 62, baseHeight: 6, door: 'none', wallTexture: 'plain', roof: 'flat', overhangFront: 9, overhangBack: 9, overhangLeft: 9, overhangRight: 9, roofEdge: 'trim', stepRoof: 'slope', stepOver: 7, stepPitch: 20, railingStyle: 'lattice',
      openings: [door('front', 88, { step: true, steps: 2, width: 26 }), row('front', 40), row('front', 136), row('left', 62), pane('right', 34), pane('right', 90), door('back', 40), row('back', 116)],
      trims: [strip('row', 2.6), strip('floor', 4)],
      upper: [{ width: 177, depth: 99, y: 27, height: 62, openings: [row('front', 40, { sill: 20 }), pane('front', 88, { sill: 20 }), row('front', 136, { sill: 20 }), pane('left', 49, { sill: 20 }), door('right', 49, { width: 20, height: 42 }), row('back', 50, { sill: 20 }), row('back', 126, { sill: 20 })], trims: [strip('row', 2.6), strip('top', 3)] }],
      extras: [{ type: 'linkbridge', wall: 'right', storey: '2', at: 76, width: 32, long: 110, far: 'wall', high: 18, railing: 'lattice', text: 'CLUBHOUSE', board: 12, top: 'flat', head: 47, paint: 'trim' }],
    },
  },
  {
    id: 'trim-race-office', name: 'Race office with a clock', note: 'A small office of boards with a clock in a raised panel over the door, a row of small windows in one frame, steps up to a panelled door and a coloured edge round its roof',
    building: {
      width: 124, depth: 92, height: 84, baseHeight: 6, door: 'none', wallTexture: 'planks', roof: 'gable', ridge: 'width', pitch: 28, roofTexture: 'shingle', overhangFront: 9, overhangBack: 9, overhangLeft: 8, overhangRight: 8, roofEdge: 'trim',
      openings: [door('front', 90, { step: true, steps: 3 }), row('front', 40, { width: 56, sill: 26 }), pane('left', 46), pane('right', 46), door('back', 34), pane('back', 86)],
      trims: [strip('under', 3), strip('floor', 4), panel('front', 78, 102, 54, 78, { clock: 18 })],
    },
  },
  {
    id: 'trim-stepped-tower', name: 'Stepped race tower', note: 'Three storeys, each smaller than the one below, with a flat roof reaching out over every step and a thin coloured edge round them all',
    building: {
      width: 150, depth: 117, height: 57, baseHeight: 6, door: 'none', wallTexture: 'plain', roof: 'flat', overhangFront: 10, overhangBack: 10, overhangLeft: 10, overhangRight: 10, roofEdge: 'trim', stepRoof: 'flat', stepOver: 8,
      openings: [door('front', 75, { step: true, handle: 'bar', leaf: 'glazed' }), row('front', 32, { width: 42, group: 3 }), row('front', 118, { width: 42, group: 3 }), row('left', 58), row('right', 58), row('back', 40, { width: 42, group: 3 }), row('back', 110, { width: 42, group: 3 })],
      trims: [strip('row', 2.4), strip('floor', 4)],
      upper: [
        { width: 111, depth: 84, x: 18, y: 15, height: 54, openings: [row('front', 56, { width: 84, group: 5, sill: 18, height: 26 }), row('left', 42, { sill: 18 }), row('right', 42, { sill: 18 }), row('back', 56, { width: 66, sill: 18 })], trims: [strip('row', 2.4), strip('top', 2.6)] },
        { width: 75, depth: 57, x: 18, y: 12, height: 48, openings: [row('front', 38, { width: 52, sill: 14, height: 26 }), row('left', 28, { width: 32, group: 3, sill: 14 }), row('right', 28, { width: 32, group: 3, sill: 14 }), row('back', 38, { width: 52, sill: 14 })], trims: [strip('row', 2.4)] },
      ],
    },
  },
  {
    id: 'trim-grandstand', name: 'Grandstand with open trusses', note: 'Benches of boards on blocks, steps up through the middle, a boarded back wall, and a roof on slim posts and open trusses with a scalloped edge in the colour of the trim',
    building: { kind: 'grandstand', length: 260, rows: 5, roof: 'canopy', roofHeight: 56, trusses: 'open', backWall: 'boards', benchStyle: 'blocks', canopyEdge: 'trim', aisles: 1, aisleSteps: 2, seams: true },
  },
];
export const TRIM_IDS = TRIM_PRESETS.map((p) => p.id);
/** Walls, trim, roof, doors: the doors in another shade, or letters on a board in that colour would not show. */
export const TRIM_COLOURS: Record<string, [number | null, number, number, number]> = {
  'trim-clubhouse': [0xf1efe8, 0xb3262b, 0x4b5058, 0x2f353c], 'trim-race-office': [0xefe6cf, 0x2f5d50, 0x5b5f58, 0x24483e], 'trim-stepped-tower': [0xf3f1ea, 0x24507c, 0x5a626b, 0x1b3c5e], 'trim-grandstand': [0xf1efe8, 0xb3262b, 0x4b5058, 0x7d1d22],
};
