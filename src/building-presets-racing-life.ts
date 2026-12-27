// Racing life of three kinds. An old banked oval: the ribbed concrete wall that
// stands behind its banking, a timing hut, the members' stand and a scoreboard
// turned by hand. A speedway and a drag strip: a steep stand, the lap pylon, a
// wall with a catch fence and the start with its lights. And a club's own
// meeting: a barn for a garage and a commentary shed on stilts.
type Opening = Record<string, unknown>;
const pane = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 2, up: 2, sash: 'casement', ledge: true, lintel: true, ...more });
const door = (wall: string, at: number, width: number, height: number, more: Opening = {}): Opening => ({ wall, type: 'door', at, width, height, frame: false, leaf: 'planks', lintel: true, ...more });

export const OVAL_PRESETS = [
  {
    id: 'oval-banking-wall', name: 'Ribbed wall behind a banking', note: 'The high concrete wall that holds up the outside of an old banked oval: tapered ribs along its whole back, a beam along the top; it follows the bend, and the Track Planner fits it to your corner',
    building: { kind: 'freewall', plan: 'curve', texture: 'plain', radius: 420, angle: 60, height: 62, thick: 7, top: 'flat', pillars: false, spacing: 160, ribs: 'tapered', ribSide: 'both', ribSpacing: 24, ribWidth: 5, ribOut: 9 },
  },
  {
    id: 'oval-timing-hut', name: 'Old timing hut', note: 'A small boarded hut on a brick foot beside the finish line: a wide band of small panes to the track with a counter for the watches, a tall tiled hip roof with a lantern, and a board for the lap times on its end',
    building: {
      width: 112, depth: 84, height: 82, baseHeight: 5, door: 'none', wallTexture: 'boards', lowerTexture: 'brick', lowerHeight: 22, plinth: 4, roof: 'hip', pitch: 38, roofTexture: 'tile', ridgeTiles: true, overhangFront: 6, overhangBack: 6, overhangLeft: 6, overhangRight: 6,
      openings: [pane('front', 56, 78, 28, 32, { across: 6, up: 2, sash: 'industrial', counter: true, ledge: false }), door('back', 34, 24, 60, { step: true }), pane('back', 80, 26, 26, 34), pane('left', 42, 32, 28, 34, { across: 3 })],
      extras: [{ type: 'numberboard', wall: 'right', at: 42, up: 14, text: 'LAP TIME', numbers: '1 23, 4 56', size: 16, hold: 'hooks', top: 'flat' }, { type: 'lantern', x: 56, y: 42, along: 'width', length: 24, width: 14, height: 10, panes: '3' }],
    },
  },
  {
    id: 'oval-members-stand', name: 'Members’ stand', note: 'The club’s own stand at an old oval: seven rows of benches with backs under a canopy with a scalloped awning along its edge, and its name on a board with a pediment',
    building: { kind: 'grandstand', length: 240, rows: 7, aisles: 2, rowDepth: 18, rowRise: 9, frontHeight: 16, benchStyle: 'wood', backrests: true, roof: 'canopy', seams: true, canopyEdge: 'scallops', title: 'MEMBERS', titleShape: 'pediment' },
  },
  {
    id: 'oval-scoreboard', name: 'Hand-turned scoreboard', note: 'A painted board on timber trestles with a walkway under the figures and a ladder up to it: every number is a loose plate on its own hook, with a crate of spare figures, so you keep the score as you race',
    building: { kind: 'numberboard' },
  },
  {
    id: 'oval-scoreboard-slots', name: 'Scoreboard with sliding plates', note: 'A smaller board with a rounded top, low beside the track: the figures slide into their rows from the side; write your own heading and numbers',
    building: { kind: 'numberboard', text: 'LAPS', numbers: '12, 08', size: 22, hold: 'slots', top: 'arch', legs: 14, walkway: false, spare: 'two' },
  },
];
export const SPEEDWAY_PRESETS = [
  {
    id: 'speedway-stand', name: 'Steep speedway stand', note: 'Eight steep rows of single seats close to the fence: three steps in an aisle for each row, and a catch fence with leaning posts and mesh in front of the first row',
    building: { kind: 'grandstand', length: 260, rows: 8, aisles: 2, rowDepth: 16, rowRise: 14, frontHeight: 14, benchStyle: 'seats', railings: true, aisleSteps: 3, fence: 'leaning' },
  },
  {
    id: 'speedway-pylon', name: 'Lap pylon', note: 'The tall post in the middle of a speedway: ten places down all four sides with your own numbers, the lap over them, steps at its foot and fins on top; it prints in sections',
    building: { kind: 'lappylon' },
  },
  {
    id: 'speedway-wall', name: 'Wall with a catch fence', note: 'A wall of concrete panels with ribs outside, a beam along the top and a high mesh fence on it that leans in over the track, its posts pushed into the wall; round a bend too',
    building: { kind: 'freewall', texture: 'panels', length: 320, height: 32, thick: 8, top: 'flat', pillars: false, ribs: 'straight', ribSide: 'back', ribSpacing: 32, fence: 'leaning', fenceHeight: 52 },
  },
  {
    id: 'dragstrip-start', name: 'Drag strip start', note: 'The start of a two-lane drag strip in flat tiles to lay on the table: waiting lanes with your own numbers, a water box to each lane with a drain, rubber on the concrete, the two lines at the start and a tree of start lights on the island',
    building: { kind: 'dragstart' },
  },
];
export const CLUB_PRESETS = [
  {
    id: 'club-barn-garage', name: 'Barn garage', note: 'An old barn a club races from: a high gambrel roof with a lantern to let the smoke out, two wide planked doors with a loading door and its hoist beam high over them, weathered boards on a stone foot and a lean-to at the side',
    building: {
      width: 150, depth: 170, height: 78, baseHeight: 5, door: 'none', wallTexture: 'weathered', lowerTexture: 'stone', lowerHeight: 16, roof: 'gambrel', ridge: 'depth', pitch: 24, lowerPitch: 58, roofTexture: 'shingle', ridgeTiles: true, overhangFront: 8, overhangBack: 6, overhangLeft: 5, overhangRight: 5,
      openings: [
        ...[42, 108].map((at) => door('front', at, 54, 58, { frame: true, lintel: false })), ...[40, 85, 130].map((at) => pane('left', at, 24, 24, 34, { sash: 'industrial', across: 3, up: 2 })),
        door('back', 38, 26, 58), pane('back', 100, 40, 28, 32, { sash: 'industrial', across: 4, up: 2 }), pane('right', 146, 22, 24, 34, { sash: 'industrial', across: 2, up: 2 }),
      ],
      extras: [{ type: 'hoist', wall: 'front', at: 75, sill: 78, width: 30, height: 30, reach: 18 }, { type: 'annex', wall: 'right', roof: 'lean', opening: 'door', at: 62, width: 90, depth: 44, height: 50 }, { type: 'lantern', x: 75, y: 85, along: 'depth', length: 62, width: 22, height: 13, panes: '6' }],
    },
  },
  {
    id: 'club-commentary-shed', name: 'Commentary shed on stilts', note: 'A garden shed on tall timber stilts with crossed braces, where the club commentator sits: a flap held up over the wide hatch and a counter to lean on, windows to both sides and a steep ladder up to the door at the back',
    building: {
      width: 100, depth: 76, height: 66, baseHeight: 4, door: 'none', wallTexture: 'planks', roof: 'gable', ridge: 'width', pitch: 24, roofTexture: 'shingle', overhangFront: 9, overhangBack: 5, overhangLeft: 5, overhangRight: 5,
      standType: 'frames', standHeight: 74, standLattice: 'cross', standMaterial: 'timber', access: 'ship', accessWall: 'back', accessAt: 28, accessTo: 'base',
      openings: [pane('front', 50, 72, 26, 26, { across: 1, up: 1, sash: 'none', flap: true, flapAngle: 0, counter: true, ledge: false, lintel: false, frame: true }), pane('right', 38, 34, 24, 28, { across: 3 }), pane('left', 38, 34, 24, 28, { across: 3 }), door('back', 28, 22, 52)],
    },
  },
];
export const RACING_LIFE_PRESETS = [...OVAL_PRESETS, ...SPEEDWAY_PRESETS, ...CLUB_PRESETS];
/** Walls (null: each in the colour of its own material), trim, roof and doors. */
export const RACING_LIFE_COLOURS: Record<string, [number | null, number, number, number]> = {
  'oval-banking-wall': [0xb9b5aa, 0xc9c5ba, 0x8a877f, 0x5a6068], 'oval-timing-hut': [0xe9e2cf, 0x2f4a3c, 0x8a4a38, 0x2f4a3c], 'oval-members-stand': [0xe4dcc8, 0xf4efe2, 0x2f4a3c, 0x2f4a3c],
  'oval-scoreboard': [0x2f4a3c, 0xf4efe2, 0x4d5862, 0x22352c], 'oval-scoreboard-slots': [0x23303f, 0xf4efe2, 0x4d5862, 0x23303f],
  'speedway-stand': [0xd2d0c8, 0xc8302f, 0x5b6167, 0x9c2f2a], 'speedway-pylon': [0xe6e4de, 0xf6f4ee, 0x9c2f2a, 0x23272e], 'speedway-wall': [0xdedcd6, 0xf1efe9, 0x8a877f, 0x9c2f2a], 'dragstrip-start': [0xb3b2ac, 0xf4f2ec, 0x5b6167, 0x23272e],
  'club-barn-garage': [0x8c4334, 0xeadfc8, 0x55504a, 0x5e3a2a], 'club-commentary-shed': [0x7d9178, 0xf1ead8, 0x4a4e50, 0x4d6150],
};
export const RACING_LIFE_IDS = RACING_LIFE_PRESETS.map((p) => p.id);
