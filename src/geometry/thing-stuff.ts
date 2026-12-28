// The materials of the things on off-road ground. No imports: many files read it first.
/** What things are made of: the number, and up to 0.99 more for its lighter colour. */
export const THING_STUFF = Object.freeze({ bark: 60, sawn: 61, bone: 62, brick: 63, concrete: 64, rubber: 65, sack: 66, steel: 67, moss: 68, board: 69, stone: 70, wood: 71, earth: 72, sand: 73, pebble: 74, red: 75, white: 76, asphalt: 77, straw: 78, yellow: 79, green: 80, blue: 81, rope: 82, tar: 83 });
export const THING_COLOURS: Readonly<Record<number, readonly [number, number]>> = Object.freeze({
  60: [0x33261a, 0x8d7254], 61: [0xa9773f, 0xe2bd85], 62: [0xa98a5c, 0xefe7d2], 63: [0x6e3627, 0xab6248], 64: [0x6f6b64, 0xa8a398], 65: [0x222427, 0x55585c],
  66: [0x8a7a55, 0xcdbf97], 67: [0x6d4530, 0xb4bcc4], 68: [0x3d4a26, 0x737d45], 69: [0x9c4a18, 0xe07a2c], 70: [0x6a655c, 0xb3ab9d], 71: [0x4b3a2a, 0x9a7d5a], 72: [0x4d3a28, 0x93734f], 73: [0xb48a55, 0xdfbd85], 74: [0x57493a, 0xa09280],
  75: [0x7d1f1a, 0xc23a30], 76: [0x9b9a92, 0xefede4], 77: [0x2f3133, 0x76777a], 78: [0x8a6a2c, 0xe3c672], 79: [0x9a7616, 0xf0c02e], 80: [0x39422a, 0x76804f], 81: [0x1f3f5c, 0x4a7fa8], 82: [0x7a6238, 0xcdb27c], 83: [0x141516, 0x3b3d40],
});
