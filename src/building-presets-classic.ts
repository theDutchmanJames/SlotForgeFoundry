// Classic pits: open boxes with name boards and flags, boxes under a viewing
// deck, a pit wall in sections, and a timing tower in steps.
type Opening = Record<string, unknown>;
const band = (wall: string, at: number, width: number, across: number): Opening => ({ wall, type: 'window', at, width, height: 24, sill: 16, frame: false, across, up: 1, sash: 'casement', ledge: true });
const level = (width: number, depth: number, x: number, more: object = {}) => ({ width, depth, x, y: 8, height: 50, wallTexture: 'planks', railing: true, ...more });

export const CLASSIC_PRESETS = [
  { id: 'open-pits', name: 'Classic open pits', note: 'Four open pit boxes with a workbench and a counter in each, name boards along the roof and flags behind them', building: { kind: 'openpits' } },
  { id: 'open-pits-deck', name: 'Open pits with a viewing deck', note: 'Three deeper pit boxes under a deck for spectators with a cross-braced railing all round, small name boards along its edge', building: { kind: 'openpits', bays: 3, bayWidth: 84, depth: 84, height: 60, top: 'deck', railing: 'lattice', flags: false, text: 'PITS 1-4, PITS 5-8, PITS 9-12' } },
  { id: 'pit-wall', name: 'Pit wall set', note: 'A pit wall with a fence in six sections: a timing platform with screens, a flag marshal’s cage, a half gantry over the track and a round podium on a column', building: { kind: 'pitwall' } },
  {
    id: 'stepped-tower',
    name: 'Stepped timing tower',
    note: 'A planked tower that steps back as it rises, a terrace with a railing on every step, long windows for the timekeepers and a clock-high lookout on top',
    building: {
      width: 190, depth: 112, height: 58, baseHeight: 5, door: 'none', wallTexture: 'planks', felt: true, roof: 'flat', roofRailing: true, railingStyle: 'lattice',
      overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0,
      openings: [{ wall: 'front', type: 'door', at: 30, width: 26, height: 46, frame: false, leaf: 'planks', lintel: true }, band('front', 112, 110, 6), band('left', 56, 60, 5), band('back', 95, 110, 6), band('right', 56, 60, 5)],
      upper: [
        level(150, 96, 40, { openings: [band('front', 75, 110, 6), { wall: 'left', type: 'door', at: 48, width: 24, height: 42, frame: false, leaf: 'glazed' }, band('back', 75, 90, 6), band('right', 48, 56, 4)] }),
        level(110, 80, 40, { openings: [band('front', 55, 80, 6), { wall: 'left', type: 'door', at: 40, width: 24, height: 42, frame: false, leaf: 'glazed' }, band('back', 55, 70, 5), band('right', 40, 46, 4)] }),
        level(68, 62, 42, { height: 62, openings: [band('front', 34, 46, 4), { wall: 'left', type: 'door', at: 31, width: 24, height: 42, frame: false, leaf: 'glazed' }, band('back', 34, 40, 3), band('right', 31, 40, 3)] }),
      ],
    },
  },
];
