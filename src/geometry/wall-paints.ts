// Paints by name for what dresses a wall in a colour of its own: shutters,
// window boxes, rows of bricks, painted adverts and climbing plants. A
// building's settings keep the name; the colour itself is the view's, the
// kit's and the paint list's (building-colours.ts).

/** A paint: its name in a saved building, on screen, and its colour. */
export type Paint = readonly [id: string, name: string, face: number];

export const PAINTS: readonly Paint[] = Object.freeze([
  ['white', 'White', 0xf1efe9],
  ['cream', 'Cream', 0xe6d9b8],
  ['ochre', 'Ochre', 0xc4953c],
  ['red', 'Dark red', 0x8e2f2b],
  ['brown', 'Brown', 0x6b4a30],
  ['green', 'Dark green', 0x2f5a41],
  ['sage', 'Sage green', 0x8aa287],
  ['blue', 'Dark blue', 0x2c4a6e],
  ['sky', 'Light blue', 0x86a9c0],
  ['grey', 'Grey', 0x7c848a],
  ['black', 'Black', 0x2b2e33],
] as const);
/** Paint that has stood in the sun for years, for a sign on a wall. */
export const FADED_PAINTS: readonly Paint[] = Object.freeze([
  ['fadedRed', 'Faded red', 0xb0705f],
  ['fadedBlue', 'Faded blue', 0x66809a],
  ['fadedGreen', 'Faded green', 0x7d957a],
] as const);
/** Brighter paint, bare wood and bronze: a lighthouse's bands, doors in a sea wall, bells. */
export const BRIGHT_PAINTS: readonly Paint[] = Object.freeze([
  ['brightRed', 'Red', 0xb3302a],
  ['orange', 'Orange', 0xcf7a2e],
  ['yellow', 'Yellow', 0xdbae35],
  ['brightBlue', 'Blue', 0x2f6187],
  ['bareWood', 'Bare wood', 0x9a6f45],
  ['darkWood', 'Dark wood', 0x5c3f29],
  ['bronze', 'Bronze', 0xa9803f],
] as const);
/** Bricks of another firing. */
export const BRICK_PAINTS: readonly Paint[] = Object.freeze([
  ['buff', 'Buff bricks', 0xcfae78],
  ['paleBrick', 'Cream bricks', 0xe0d3ae],
  ['redBrick', 'Red bricks', 0xa4533c],
  ['burntBrick', 'Dark red bricks', 0x6e3428],
  ['blueBrick', 'Blue bricks', 0x4d5763],
  ['blackBrick', 'Black bricks', 0x34363a],
] as const);
/** Leaves and flowers. */
export const PLANT_PAINTS: readonly Paint[] = Object.freeze([
  ['leaf', 'Leaves', 0x4c7038],
  ['leafLight', 'Leaves, lighter', 0x7a994c],
  ['leafRed', 'Leaves, autumn red', 0x9a3f2c],
  ['leafOrange', 'Leaves, autumn orange', 0xc4732f],
  ['petalRed', 'Red flowers', 0xc7332f],
  ['petalPink', 'Pink flowers', 0xdf8fa6],
  ['petalWhite', 'White flowers', 0xf4f1ea],
  ['petalYellow', 'Yellow flowers', 0xeabf3a],
  ['petalPurple', 'Purple flowers', 0x8b6bb0],
] as const);

/** What a paint is called among the finishes of a wall. */
export const paintKey = (id: string) => 'paint-' + id;
export const isPaint = (list: readonly Paint[], id: unknown) => list.some(([key]) => key === id);
/** Its choices for a menu. */
export const paintMenu = (list: readonly Paint[]) => list.map(([id, name]): [string, string] => [id, name]);
