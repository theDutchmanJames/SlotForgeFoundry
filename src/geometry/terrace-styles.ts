// The styles of a row of houses (terrace-maker.ts): what the houses of a
// canal street, a brick terrace, a village street, the seaside and an old town
// are made of, how high and wide they are, and colours that go together.
// All sizes in mm at 1:32.

/** Walls and what goes with them: a texture, its paint (null: as the material is), the woodwork and the shutters. */
export interface Look {
  walls: string;
  paint: number | null;
  trim: number;
  /** A paint by its name (wall-paints.ts). */
  shutters: string;
  /** A band of brick in another colour (brick-bands.ts), for walls of brick. */
  band?: string;
}
/** What stands over the front: a roof, and what is in front of it. */
export type TopForm = 'step' | 'neck' | 'bell' | 'point' | 'gable' | 'parapet' | 'crest' | 'eaves' | 'break' | 'flat';
export interface RowStyle {
  id: string;
  label: string;
  /** What it looks like, in a line. */
  note: string;
  looks: readonly Look[];
  doors: readonly number[];
  /** Roof textures, each with its colour. */
  roofs: readonly (readonly [texture: string, colour: number])[];
  tops: readonly TopForm[];
  pitch: readonly [number, number];
  /** Heights of the ground floor, the storeys above it and the top one. */
  heights: readonly [number, number, number];
  /** Widths to start with, and storeys. */
  widths: readonly [number, number];
  storeys: readonly [number, number];
  windows: readonly { sash: string; across: number; up: number; width: number; height: number; head?: string }[];
  leaves: readonly string[];
  base: number;
  /** How often, 0 to 1. */
  often: { shutters: number; boxes: number; bay: number; balcony: number; climber: number; chimney: number; dormers: number; quoins: number; bands: number; foot: number; cornice: number };
  /** The stone or brick at the foot of plastered walls. */
  foot: string;
  climbers: readonly string[];
}

const DOORS = { green: 0x2f5a41, blue: 0x2c4a6e, red: 0x8e2f2b, black: 0x2b2e33, brown: 0x5f4129, sage: 0x7d9a7d, teal: 0x3b6e74, sky: 0x86a9c0, ochre: 0xc4953c, wine: 0x5b2333, oak: 0x8a6237 };
const IVORY = 0xf1ead9, WHITE = 0xf4f1ea, STONE = 0xe0d6bf;

export const ROW_STYLES: readonly RowStyle[] = Object.freeze<RowStyle[]>([
  {
    id: 'canal', label: 'Canal street', note: 'Tall, narrow houses of brick, their gables to the street: stepped, curved, pointed or straight',
    looks: [
      { walls: 'brick', paint: 0x8a4534, trim: IVORY, shutters: 'green', band: 'paleBrick' },
      { walls: 'flemish', paint: 0x5d4239, trim: IVORY, shutters: 'red', band: 'buff' },
      { walls: 'english', paint: 0xa3573f, trim: WHITE, shutters: 'black', band: 'paleBrick' },
      { walls: 'brick', paint: 0x47413f, trim: STONE, shutters: 'green', band: 'redBrick' },
      { walls: 'flemish', paint: 0xb98d62, trim: WHITE, shutters: 'blue', band: 'burntBrick' },
      { walls: 'plain', paint: 0xe4dac3, trim: WHITE, shutters: 'green' },
      { walls: 'brick', paint: 0x70352c, trim: STONE, shutters: 'blue', band: 'buff' },
    ],
    doors: [DOORS.green, DOORS.black, DOORS.blue, DOORS.wine, DOORS.brown], roofs: [['pantiles', 0x9c4f36], ['pantiles', 0x565a5e], ['slates', 0x4f565e]],
    tops: ['step', 'neck', 'bell', 'crest', 'step', 'neck'], pitch: [40, 45], heights: [80, 70, 58], widths: [70, 90], storeys: [3, 4],
    windows: [{ sash: 'sash', across: 2, up: 4, width: 18, height: 42, head: 'bricks' }, { sash: 'sash', across: 3, up: 4, width: 20, height: 40, head: 'keystone' }, { sash: 'casement', across: 2, up: 3, width: 18, height: 40, head: 'block' }],
    leaves: ['fanlight', 'panels', 'six'], base: 0x63676b, foot: 'ashlar', climbers: ['wisteria', 'ivy'],
    often: { shutters: 0.2, boxes: 0.15, bay: 0, balcony: 0, climber: 0.12, chimney: 0.5, dormers: 0, quoins: 0.25, bands: 0.6, foot: 0.7, cornice: 0.5 },
  },
  {
    id: 'brick', label: 'Brick terrace', note: 'A terrace of brick under slates, with bay windows, rows of coloured brick and chimneys at the party walls',
    looks: [
      { walls: 'brick', paint: 0x9b4d38, trim: IVORY, shutters: 'white', band: 'buff' },
      { walls: 'english', paint: 0x874232, trim: WHITE, shutters: 'white', band: 'paleBrick' },
      { walls: 'flemish', paint: 0xc09a68, trim: WHITE, shutters: 'white', band: 'redBrick' },
      { walls: 'brick', paint: 0x7a4a3c, trim: STONE, shutters: 'white', band: 'buff' },
      { walls: 'flemish', paint: 0xa85f45, trim: IVORY, shutters: 'white', band: 'blueBrick' },
    ],
    doors: [DOORS.red, DOORS.blue, DOORS.green, DOORS.black, DOORS.ochre, DOORS.teal], roofs: [['slates', 0x4d545c], ['slates', 0x5a5653], ['tile', 0x8e4b36]],
    tops: ['eaves', 'eaves', 'eaves', 'gable', 'eaves'], pitch: [34, 40], heights: [78, 70, 60], widths: [76, 92], storeys: [2, 2],
    windows: [{ sash: 'sash', across: 2, up: 2, width: 22, height: 40, head: 'bricks' }, { sash: 'sash', across: 2, up: 4, width: 22, height: 40, head: 'block' }, { sash: 'sash', across: 1, up: 2, width: 20, height: 40, head: 'keystone' }],
    leaves: ['fanlight', 'glazed', 'panels', 'six'], base: 0x6b6f73, foot: 'stone', climbers: ['ivy', 'rose'],
    often: { shutters: 0, boxes: 0.2, bay: 0.6, balcony: 0, climber: 0.12, chimney: 1, dormers: 0.2, quoins: 0.2, bands: 0.85, foot: 0, cornice: 0 },
  },
  {
    id: 'village', label: 'Village street', note: 'Low, wide houses of plaster and stone under tiles, slates or thatch, with shutters, roses and flowers',
    looks: [
      { walls: 'plain', paint: 0xf0e9da, trim: 0x7a5a3c, shutters: 'green' },
      { walls: 'stone', paint: 0xb3a488, trim: IVORY, shutters: 'sage' },
      { walls: 'plain', paint: 0xe3c98f, trim: 0xf6f0e2, shutters: 'brown' },
      { walls: 'rubble', paint: 0xa79c88, trim: WHITE, shutters: 'blue' },
      { walls: 'plain', paint: 0xe2b99a, trim: 0xf6f0e2, shutters: 'green' },
      { walls: 'plain', paint: 0xf2eee5, trim: 0x55697a, shutters: 'blue' },
      { walls: 'oldbrick', paint: 0xa65c43, trim: IVORY, shutters: 'green', band: 'buff' },
    ],
    doors: [DOORS.oak, DOORS.green, DOORS.sage, DOORS.blue, DOORS.brown, DOORS.red], roofs: [['tile', 0xa1553c], ['slates', 0x5c6166], ['thatch', 0xa68a5a], ['tile', 0x7f4a38]],
    tops: ['eaves', 'eaves', 'eaves', 'gable'], pitch: [38, 44], heights: [74, 66, 58], widths: [92, 124], storeys: [1, 2],
    windows: [{ sash: 'casement', across: 2, up: 3, width: 22, height: 34, head: 'block' }, { sash: 'casement', across: 2, up: 2, width: 24, height: 32, head: 'block' }],
    leaves: ['planks', 'planks', 'glazed', 'panels'], base: 0x77726a, foot: 'stone', climbers: ['rose', 'ivy', 'wisteria'],
    often: { shutters: 0.6, boxes: 0.45, bay: 0, balcony: 0, climber: 0.4, chimney: 0.85, dormers: 0.4, quoins: 0.15, bands: 0.2, foot: 0.45, cornice: 0 },
  },
  {
    id: 'seaside', label: 'Seaside', note: 'Houses in soft colours with white woodwork, bay windows, iron balconies and boarded fronts',
    looks: [
      { walls: 'plain', paint: 0xc3d9dd, trim: WHITE, shutters: 'white' },
      { walls: 'clapboard', paint: 0xf0ddb0, trim: WHITE, shutters: 'blue' },
      { walls: 'plain', paint: 0xeccabd, trim: WHITE, shutters: 'white' },
      { walls: 'clapboard', paint: 0xf3f0e8, trim: 0x55788f, shutters: 'blue' },
      { walls: 'plain', paint: 0xcadbc4, trim: WHITE, shutters: 'white' },
      { walls: 'clapboard', paint: 0x9db9c6, trim: WHITE, shutters: 'white' },
      { walls: 'plain', paint: 0xf5efe0, trim: WHITE, shutters: 'sky' },
    ],
    doors: [DOORS.blue, DOORS.teal, DOORS.red, DOORS.ochre, DOORS.sage, DOORS.sky], roofs: [['slates', 0x59636b], ['fishscale', 0x6b8088], ['slates', 0x6b6a68]],
    tops: ['gable', 'parapet', 'eaves', 'bell', 'gable', 'crest'], pitch: [36, 44], heights: [80, 70, 60], widths: [76, 98], storeys: [2, 3],
    windows: [{ sash: 'sash', across: 2, up: 2, width: 22, height: 42, head: 'hood' }, { sash: 'sash', across: 1, up: 2, width: 20, height: 42, head: 'block' }, { sash: 'casement', across: 2, up: 3, width: 22, height: 40, head: 'pediment' }],
    leaves: ['glazed', 'fanlight', 'glazed'], base: 0x8a8d8d, foot: 'stone', climbers: ['wisteria'],
    often: { shutters: 0.25, boxes: 0.3, bay: 0.5, balcony: 0.6, climber: 0, chimney: 0.4, dormers: 0.2, quoins: 0.35, bands: 0.5, foot: 0, cornice: 0.5 },
  },
  {
    id: 'oldtown', label: 'Old town', note: 'Crooked old houses side by side: timber frames, warm plaster on stone, steep roofs, shutters and flower boxes',
    looks: [
      { walls: 'timber', paint: null, trim: 0x5a4030, shutters: 'red' },
      { walls: 'plain', paint: 0xd9a566, trim: 0xf3e9d3, shutters: 'green' },
      { walls: 'timber', paint: null, trim: 0x5a4030, shutters: 'green' },
      { walls: 'plain', paint: 0xc98468, trim: 0xf3e9d3, shutters: 'brown' },
      { walls: 'stone', paint: 0xb5a78c, trim: 0x6b4a30, shutters: 'red' },
      { walls: 'rubble', paint: 0xb9a78c, trim: 0x5a4030, shutters: 'blue' },
      { walls: 'plain', paint: 0xe9dcb9, trim: 0x6b4a30, shutters: 'red' },
    ],
    doors: [DOORS.oak, DOORS.brown, DOORS.green, DOORS.red, DOORS.blue], roofs: [['tile', 0x9a4f37], ['tile', 0x7c4435], ['fishscale', 0x8d5240], ['slates', 0x575b60]],
    tops: ['gable', 'gable', 'eaves', 'break', 'point', 'gable'], pitch: [42, 45], heights: [76, 66, 58], widths: [72, 100], storeys: [2, 3],
    windows: [{ sash: 'casement', across: 2, up: 3, width: 20, height: 36, head: 'block' }, { sash: 'casement', across: 2, up: 4, width: 18, height: 36, head: 'block' }],
    leaves: ['planks', 'panels', 'planks', 'glazed'], base: 0x6f6a62, foot: 'stone', climbers: ['ivy', 'creeper'],
    often: { shutters: 0.5, boxes: 0.5, bay: 0.15, balcony: 0, climber: 0.25, chimney: 0.6, dormers: 0.45, quoins: 0, bands: 0.15, foot: 0.7, cornice: 0 },
  },
]);
export const styleOf = (id: string) => ROW_STYLES.find((s) => s.id === id) ?? ROW_STYLES[0];
/** Words over a shop and on the board beside it, as on the standard buildings. */
export const SHOP_WORDS: readonly (readonly [front: string, blade: string])[] = Object.freeze([['CAFE', 'CAFE'], ['FRESH BREAD', 'OPEN'], ['DRINKS', 'CAFE'], ['SHOP', 'OPEN'], ['INN', 'INN'], ['BAKED HERE', 'OPEN'], ['DOUGHNUTS', 'CAFE'], ['PUB', 'PUB']]);
export const ROW_ADVERTS: readonly (readonly string[])[] = Object.freeze([['FRESH BREAD', 'BAKED HERE', 'EVERY DAY'], ['GARAGE', 'TYRES AND OIL']]);
