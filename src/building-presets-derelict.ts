// Empty buildings: windows boarded up, bricked up or broken, roofs with their tiles gone and their rafters bare.
type Opening = Record<string, unknown>;
/** Steel windows with small panes, or sliding sashes. */
const pane = (wall: string, at: number, width: number, height: number, sill: number, more: Opening = {}): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across: 4, up: 4, sash: 'industrial', ledge: true, lintel: true, ...more });

export const DERELICT_PRESETS = [
  {
    id: 'derelict-workshop', name: 'Boarded-up workshop', note: 'An empty brick workshop: its windows boarded up, bricked up or broken, slates gone from the roof and the back of it bare rafters, riveted trusses to see through them',
    building: {
      width: 186, depth: 150, height: 78, door: 'none', roof: 'gable', pitch: 32, wallTexture: 'brick', roofTexture: 'slates', ridgeTiles: true, plinth: 5, wear: 45,
      openings: [
        { wall: 'front', type: 'door', at: 93, width: 60, height: 58, leaf: 'planks', frame: false, lintel: true, head: 'bricks', state: 'boarded', statePattern: 4 },
        pane('front', 32, 34, 34, 28, { head: 'bricks', state: 'boarded' }), pane('front', 154, 34, 34, 28, { head: 'bricks', state: 'broken' }),
        pane('left', 38, 38, 34, 28, { head: 'bricks', state: 'broken', statePattern: 2 }), pane('left', 110, 38, 34, 28, { head: 'bricks', state: 'boarded', statePattern: 3 }),
        pane('right', 36, 38, 34, 28, { head: 'bricks', state: 'bricked' }), pane('right', 84, 30, 34, 28, { head: 'bricks', state: 'boarded', statePattern: 6 }), { wall: 'right', type: 'door', at: 124, width: 24, height: 54, frame: true, leaf: 'glazed', state: 'broken' },
        pane('back', 46, 40, 34, 28, { head: 'bricks', state: 'boarded', statePattern: 8 }), pane('back', 144, 40, 34, 28, { head: 'bricks', state: 'bricked', statePattern: 2 }),
      ],
      chimney: { x: 34, y: 34, width: 14, depth: 12, height: 22, brick: true, pots: 1 },
      steel: { spacing: 46, trussDeep: 12 },
      roofDamage: { missing: 20, bare: 36, bareFrom: 'back', pattern: 3 },
    },
  },
  {
    id: 'abandoned-garage', name: 'Abandoned roadside garage', note: 'A whitewashed roadside garage left to itself: a corner of its rusty roof has come down, the office windows are smashed, the side door is boarded up',
    building: {
      width: 214, depth: 120, height: 66, door: 'roller', doorWidth: 78, doorHeight: 46, roof: 'slope', rises: 'front', pitch: 12, wallTexture: 'block', lowerTexture: 'crack', lowerHeight: 14, roofTexture: 'rustysheets', wear: 65,
      openings: [
        { wall: 'front', type: 'door', at: 34, width: 24, height: 50, frame: true, leaf: 'glazed', state: 'broken', statePattern: 2 },
        pane('front', 182, 42, 30, 20, { sash: 'shop', across: 3, up: 1, ledge: true, lintel: false, frame: true, state: 'broken' }),
        pane('left', 40, 34, 28, 26, { across: 3, up: 3, state: 'boarded', statePattern: 2 }), { wall: 'left', type: 'door', at: 88, width: 24, height: 50, frame: true, leaf: 'plain', state: 'boarded' },
        pane('right', 36, 30, 28, 26, { across: 3, up: 3, state: 'broken', statePattern: 4 }), pane('right', 84, 34, 28, 26, { across: 3, up: 3, state: 'boarded', statePattern: 5 }),
        pane('back', 50, 38, 26, 28, { across: 4, up: 3, state: 'bricked', stateFill: 'brick' }), pane('back', 107, 38, 26, 28, { across: 4, up: 3, state: 'boarded', statePattern: 7 }), pane('back', 166, 38, 26, 28, { across: 4, up: 3, state: 'broken', statePattern: 3 }),
      ],
      lettering: [{ wall: 'front', text: 'GARAGE', at: 107, up: 58, height: 11, cut: false }],
      roofDamage: { missing: 16, corner: 'back-right', cornerSize: 44, bare: 0, pattern: 2 },
    },
  },
];
/** Walls, trim, roof and doors. */
export const DERELICT_COLOURS: Record<string, [number, number, number, number]> = {
  'derelict-workshop': [0x8f4c3a, 0xc9bfa8, 0x4b5058, 0x4d6058], 'abandoned-garage': [0xd6d1c2, 0xa9b3a6, 0x8a5a40, 0x5d7a74],
};
export const DERELICT_IDS = DERELICT_PRESETS.map((p) => p.id);
