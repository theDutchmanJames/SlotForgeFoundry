// Standard buildings for a rally stage, each of a kind of its own: the
// timekeepers' caravan, a dry-stone wall with its gate, a forest lookout.
export const RALLY_PRESETS = [
  {
    id: 'rally-timing-caravan',
    name: 'Timing caravan',
    note: 'The timekeepers’ caravan at a stage start or finish: a serving hatch with a counter and a flap propped over it, TIMING above, a drawbar, corner steadies and an aerial',
    building: { kind: 'caravan' },
  },
  {
    id: 'rally-stone-wall',
    name: 'Dry-stone wall and gate',
    note: 'A wall of stones laid without mortar along a stage, a row of stones on end along its top, a five-bar gate between two gateposts in its middle',
    building: { kind: 'stonewall', length: 300 },
  },
  {
    id: 'rally-hunting-tower',
    name: 'Forest hunting tower',
    note: 'The lookout of a forest stage: a planked cabin on four braced legs spreading to their feet, a ladder up to its door, a roof falling to the back',
    building: { kind: 'huntingtower' },
  },
  {
    id: 'rally-arch-house',
    name: 'Arch house',
    note: 'A white town house over the road, the stage running through an arch in its ground floor: stone piers, shuttered windows on two storeys, a balcony over the arch, a flat roof',
    building: { kind: 'archhouse' },
  },
  {
    id: 'rally-tunnel-portal',
    name: 'Tunnel portal',
    note: 'The mouth of a road tunnel through a headland: a stone headwall, voussoirs and a keystone round its arch, a lined tunnel behind, a small house against its side',
    building: { kind: 'tunnelportal' },
  },
  {
    id: 'rally-rock-gallery',
    name: 'Rock gallery',
    note: 'A half tunnel on a mountain stage: the rock face on one side, a row of arched pillars open to the valley on the other, boulders and rubble on its roof',
    building: { kind: 'rockgallery', relief: 8, top: 'rock' },
  },
  {
    id: 'rally-rock-cutting',
    name: 'Rock cutting',
    note: 'A rock face beside a mountain stage, carved into crags and ledges, a bank of loose earth at its foot: as long and as high as you like',
    building: { kind: 'rockgallery', shelter: false, relief: 10, length: 300, clearance: 60 },
  },
  {
    id: 'rally-level-crossing',
    name: 'Level crossing',
    note: 'A railway across the stage: the line up to the track each side over its sleepers, cross signs, half barriers with their booms raised, the keeper’s brick cottage',
    building: { kind: 'levelcrossing' },
  },
];
/** Walls to start from, all of one kind: each a different stone, top and plan. */
export const WALL_PRESETS = [
  {
    id: 'wall-dry-stone',
    name: 'Dry-stone field wall',
    note: 'A field wall of stones laid without mortar, stones on end along its top, stepping down a slope, a five-bar gate between two pillars',
    building: { kind: 'freewall', texture: 'drystone', top: 'upright', length: 300, height: 26, pillars: false, opening: 'farm', gateWidth: 52, steps: 2, drop: 5 },
  },
  {
    id: 'wall-brick',
    name: 'Brick garden wall',
    note: 'A brick wall round a corner under a row of bricks on end, pillars with stone caps, a wrought-iron gate',
    building: { kind: 'freewall', plan: 'corner', texture: 'brick', length: 240, side: 130, height: 34, opening: 'iron', gateWidth: 36, spacing: 70 },
  },
  {
    id: 'wall-bend',
    name: 'Stone wall round a bend',
    note: 'A curved wall of stone and mortar for the outside of a bend, coping stones along it, a pillar at each end; the Track Planner fits it to your corner',
    building: { kind: 'freewall', plan: 'curve', texture: 'stone', radius: 450, angle: 60, height: 30, spacing: 160 },
  },
  {
    id: 'wall-yard',
    name: 'Walled yard',
    note: 'A closed yard behind a wall of dressed stone, coping stones along it, a boarded gate in its front',
    building: { kind: 'freewall', plan: 'yard', texture: 'ashlar', length: 260, side: 190, height: 40, opening: 'boarded', gateWidth: 60, spacing: 100 },
  },
  {
    id: 'wall-concrete',
    name: 'Concrete panel wall',
    note: 'A wall of concrete panels stacked between slim posts, as round a depot or along a street circuit',
    building: { kind: 'freewall', texture: 'panels', top: 'flat', length: 300, height: 33, thick: 6, pillars: false },
  },
  {
    id: 'wall-boards',
    name: 'Boarded fence with pillars',
    note: 'Upright boards between pillars round three sides of a plot, open at the back, a gap to drive in',
    building: { kind: 'freewall', plan: 'three', texture: 'boards', top: 'flat', length: 220, side: 120, height: 30, thick: 6, opening: 'gap', gateWidth: 56, spacing: 60 },
  },
  {
    id: 'wall-rock',
    name: 'Rock wall',
    note: 'A ridge of rock beside a mountain stage, carved on both faces, its crest uneven',
    building: { kind: 'freewall', texture: 'rock', top: 'flat', length: 260, height: 44, thick: 16, pillars: false, steps: 2, drop: 7 },
  },
  {
    id: 'wall-ruined',
    name: 'Ruined wall',
    note: 'What is left of an old stone wall: courses gone, more in some places than in others',
    building: { kind: 'freewall', texture: 'stone', top: 'ruined', length: 240, height: 42, pillars: false },
  },
];
export const WALL_GROUP = ['Walls', WALL_PRESETS.map((p) => p.id)] as const;
/** Their group in the Start from list, with the service tent and the start ramp. */
export const RALLY_GROUP = ['Rally', ['rally-timing-caravan', 'rally-hunting-tower', 'rally-stone-wall', 'rally-arch-house', 'rally-tunnel-portal', 'rally-rock-gallery', 'rally-rock-cutting', 'rally-level-crossing', 'rally-start-ramp', 'rally-service-tent']];
export const RALLY_COLOURS = { racing: ['rally-timing-caravan'], timber: ['rally-hunting-tower'], whitewash: ['rally-arch-house'] };
