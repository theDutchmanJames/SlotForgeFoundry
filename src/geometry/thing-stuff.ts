// The materials of the things on off-road ground. No imports: many files read it first.
/** What things are made of: the number, and up to 0.99 more for its lighter colour. */
export const THING_STUFF = Object.freeze({ bark: 20, sawn: 21, bone: 22, brick: 23, concrete: 24, rubber: 25, sack: 26, steel: 27, moss: 28, board: 29, stone: 30, wood: 31, earth: 32, sand: 33, pebble: 34, red: 35, white: 36, asphalt: 37, straw: 38, yellow: 39, green: 40, blue: 41, rope: 42, tar: 43 });
export const THING_COLOURS: Readonly<Record<number, readonly [number, number]>> = Object.freeze({
  20: [0x33261a, 0x8d7254], 21: [0xa9773f, 0xe2bd85], 22: [0xa98a5c, 0xefe7d2], 23: [0x6e3627, 0xab6248], 24: [0x6f6b64, 0xa8a398], 25: [0x222427, 0x55585c],
  26: [0x8a7a55, 0xcdbf97], 27: [0x6d4530, 0xb4bcc4], 28: [0x3d4a26, 0x737d45], 29: [0x9c4a18, 0xe07a2c], 30: [0x6a655c, 0xb3ab9d], 31: [0x4b3a2a, 0x9a7d5a], 32: [0x4d3a28, 0x93734f], 33: [0xb48a55, 0xdfbd85], 34: [0x57493a, 0xa09280],
  35: [0x7d1f1a, 0xc23a30], 36: [0x9b9a92, 0xefede4], 37: [0x2f3133, 0x76777a], 38: [0x8a6a2c, 0xe3c672], 39: [0x9a7616, 0xf0c02e], 40: [0x39422a, 0x76804f], 41: [0x1f3f5c, 0x4a7fa8], 42: [0x7a6238, 0xcdb27c], 43: [0x141516, 0x3b3d40],
});
