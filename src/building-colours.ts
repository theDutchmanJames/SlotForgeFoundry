// The colours a building is shown in: by what its walls and roof are made
// of (bricks red, planks brown), or a set of colours chosen for it. The
// joints of a texture take a colour of their own, like mortar between
// bricks, and the grain of wood a shade darker. The kit carries them in its
// 3MF and a paint list; the parts print in whatever filament is loaded.

import { checkAged, type Aged } from './building-aged.ts';
import { ACCENT_MARK, DOOR_MARK, TRIM_MARK } from './geometry/building-texture.ts';
import { PATTERNS, patternsFor } from './geometry/textures/registry.ts';
import type { Place } from './geometry/textures/pattern.ts';
import { BRICK_PAINTS, FADED_PAINTS, BRIGHT_PAINTS, PAINTS, PLANT_PAINTS, paintKey } from './geometry/wall-paints.ts';

/** A colour as 0xRRGGBB, or null where a surface follows its texture. */
export type Colour = number | null;
/** A surface that takes a colour of its own. */
export type Surface = 'walls' | 'band' | 'roof' | 'trim' | 'doors' | 'base' | 'floor' | 'frames';
/** A building's colours as kept: a set by name and a colour for each surface. */
export interface Colours {
  set: string;
  walls: Colour;
  band: Colour;
  roof: Colour;
  trim: number;
  doors: number;
  base: number;
  floor: Colour;
  /** Open frames: lattice legs and girders, the frames under a stand, railings, ladders, legs; null: steel or timber, as they are. */
  frames: Colour;
  /** How old it was made in one go, and what that changed (building-age.ts). */
  aged?: Aged;
}
/** A texture's colour and its joints'. */
export interface Material {
  face: number;
  joint?: number;
}
/** What a part's surface is textured with. */
export interface PartJoints {
  surface: string;
  kind: string;
  /** A mark for each triangle (building-texture.ts). */
  marks?: Uint8Array;
  band?: { kind: string; below: number };
  /** The materials of the patches on a wall: marks from PATCH_MARK up. */
  patches?: string[];
  /** The other floors in a part with several: marks from FLOOR_MARK up. */
  floors?: string[];
  /** A prop's other colours, by name: marks from ACCENT_MARK up. */
  accents?: string[];
}
/** The part of a building that buildingPaint() and partColours() look at. */
export interface PaintedPart {
  id: string;
  role?: string;
  joints?: PartJoints | null;
  /** The colours of the house in a row this part is of (terrace.ts), its id with the house before it: 'h1-'. */
  of?: unknown;
}
/** A surface's colour, its joints' and its grain's. */
export interface Shade {
  face: number;
  joint: number | undefined;
  grain: number;
}
/** The paint of a part: its colour, and a floor texture's or a band's of its own. */
export interface PartPaint {
  face: number;
  joint?: number;
  grain?: number;
  floor?: Shade;
  /** The other floors on it, in the order of its joints' `floors`. */
  floors?: Shade[];
  /** What stands on it as trim, and a door in it. */
  trim?: number;
  door?: number;
  /** A prop's other colours, in the order of its joints' `accents`. */
  accents?: number[];
  lower?: Shade & { below: number };
  /** Patches of another material on a wall, in the order of its joints' `patches`. */
  patches?: Shade[];
}
/** A line of the paint list: a colour by its name, and its joints'. */
export interface ColourEntry {
  surface: string;
  kind: string | null;
  name: string;
  face: number;
  joint?: number | null;
}
/** A part's colours, as partColours() gives them. */
export interface PartColour extends ColourEntry {
  band?: ColourEntry;
  patches?: ColourEntry[];
  floor?: ColourEntry;
  floors?: ColourEntry[];
  /** Sills, cornices and corner stones on a wall, and a door in it. */
  trim?: ColourEntry;
  door?: ColourEntry;
  accents?: ColourEntry[];
}

/** The surfaces that take a colour of their own, in the order the panel lists them. */
export const SURFACES: ReadonlyArray<readonly [Surface, string]> = Object.freeze([
  ['walls', 'Walls'],
  ['band', 'Lower walls'],
  ['roof', 'Roof'],
  ['trim', 'Windows and trim'],
  ['doors', 'Doors'],
  ['base', 'Base and floors'],
  ['floor', 'Floor texture'],
  ['frames', 'Frames and railings'],
]);
// What open frames are made of (frame-material.ts).
export const FRAME_MATERIALS: Readonly<Record<string, Material>> = Object.freeze({
  steel: { face: 0x9aa3aa },
  timber: { face: 0x8f6a45 },
  glass: { face: 0x9fc6d6 },
  rubber: { face: 0x2c2e31 },
  white: { face: 0xeceeef },
  iron: { face: 0x565c62 },
  yellow: { face: 0xdfa92a },
  green: { face: 0x5f7f6c },
  lagging: { face: 0xd8d5cb },
  rust: { face: 0x9a5a34 },
  // A lit window, and what glass towers and desert joinery are painted.
  lamp: { face: 0xf6cf73 },
  bronze: { face: 0x9c7a4b },
  red: { face: 0xb93a2c },
  blue: { face: 0x2f5f97 },
  turquoise: { face: 0x3f9c97 },
});
// The patterns (geometry/textures/) bring their own colours and words.
const fromPatterns = <T>(places: readonly Place[], of: (p: (typeof PATTERNS)[number]) => T): Record<string, T> => Object.fromEntries(places.flatMap(patternsFor).map((p) => [p.id, of(p)]));
const wordsOf = (p: (typeof PATTERNS)[number]) => p.words ?? p.label.toLowerCase();
// What each wall texture is made of, its colour and its joints'.
export const WALL_MATERIALS: Readonly<Record<string, Material>> = Object.freeze({
  plain: { face: 0xd8d0bf },
  brick: { face: 0xa4533c, joint: 0xcdc6b8 },
  block: { face: 0xb0ada5, joint: 0x85827c },
  crack: { face: 0xb6b2a9, joint: 0x77746e },
  metal: { face: 0x8f9aa3, joint: 0x6c767e },
  planks: { face: 0x8f6a45, joint: 0x4a3524 },
  boards: { face: 0x7f5d3d, joint: 0x45321f },
  stone: { face: 0xa59c8b, joint: 0xd2ccc0 },
  ashlar: { face: 0xcfc4ab, joint: 0x8f8671 },
  timber: { face: 0xe9e2d2, joint: 0x4b3a2c },
  glazed: { face: 0xe4e6df, joint: 0x9aa5a3 },
  panels: { face: 0xc3c9cd, joint: 0x5d666d },
  weathered: { face: 0x9b9186, joint: 0x57504a },
  // A wall laid without mortar: grey stone, the gaps between them dark.
  drystone: { face: 0x9a958a, joint: 0x4f4c46 },
  ...fromPatterns(['wall', 'loose'], (p) => p.colours),
});
export const ROOF_MATERIALS: Readonly<Record<string, Material>> = Object.freeze({
  plain: { face: 0x585e66 },
  tile: { face: 0xa3553b, joint: 0x6a3424 },
  metal: { face: 0x8d969d, joint: 0x666e75 },
  shingle: { face: 0x6f5b49, joint: 0x3e3228 },
  seam: { face: 0x56636c, joint: 0x3b454c },
  felt: { face: 0x4d5259, joint: 0x32363b },
  ...fromPatterns(['roof'], (p) => p.colours),
});
// The top of a floor with a texture, inside the walls.
export const FLOOR_MATERIALS: Readonly<Record<string, Material>> = Object.freeze({
  tiles: { face: 0xd8d2c4, joint: 0x8c877d },
  boards: { face: 0x9a7048, joint: 0x4a3524 },
  flags: { face: 0x9e978a, joint: 0x6b665d },
  slabs: { face: 0xaaa8a2, joint: 0x77756f },
  brick: { face: 0x9c4f3a, joint: 0xc9c2b4 },
  ...fromPatterns(['floor'], (p) => p.colours),
});
/** A prop's own colours by their name (props-pit.ts and its neighbours): the part, what is marked as trim on it, and as a door; and what to call it. */
export const PROP_COLOURS: Readonly<Record<string, { name: string; face: number; trim: number; door: number }>> = Object.freeze({
  rubber: { name: 'black rubber', face: 0x2f3136, trim: 0xb9bec4, door: 0xe5484d },
  drum: { name: 'blue steel', face: 0x2f66a3, trim: 0xe6e8ea, door: 0x2f3136 },
  bottle: { name: 'gas bottles', face: 0x8b2f35, trim: 0xd9dcdf, door: 0xc39a3f },
  wood: { name: 'wood', face: 0xa87b4d, trim: 0x8d969d, door: 0xc8373b },
  chest: { name: 'red enamel', face: 0xc8373b, trim: 0xd3d7da, door: 0x2f3136 },
  bench: { name: 'grey steel', face: 0x56606a, trim: 0xb9bec4, door: 0xc8373b },
  orange: { name: 'orange plastic', face: 0xe8641b, trim: 0xf1efe9, door: 0x2f3136 },
  red: { name: 'red paint', face: 0xc8302f, trim: 0xf1efe9, door: 0x26292d },
  galvanised: { name: 'galvanised steel', face: 0x9aa3aa, trim: 0xc9ced2, door: 0xc8302f },
  podium: { name: 'podium blue', face: 0x2f5fa0, trim: 0xf1efe9, door: 0xc8302f },
  parasol: { name: 'parasol cloth', face: 0xc8302f, trim: 0xf1efe9, door: 0x9aa3aa },
  concrete: { name: 'concrete', face: 0xaeaaa1, trim: 0x6f7880, door: 0x9c4f3a },
  green: { name: 'green paint', face: 0x3f6b4a, trim: 0xa87b4d, door: 0x2f3136 },
  signboard: { name: 'white board', face: 0xf1efe9, trim: 0x26292d, door: 0xc8302f },
  chevrons: { name: 'red board', face: 0xc8302f, trim: 0xf1efe9, door: 0xf1efe9 },
  pitsign: { name: 'blue board', face: 0x2456a0, trim: 0x9aa3aa, door: 0xf1efe9 },
  pitboard: { name: 'black board', face: 0x2a2d32, trim: 0xb9bec4, door: 0xf2b91d },
  yellow: { name: 'yellow paint', face: 0xf0b41c, trim: 0x2a2d32, door: 0x8d969d },
  gold: { name: 'gold', face: 0xd9a832, trim: 0x4a3524, door: 0xd9a832 },
  army: { name: 'army green', face: 0x59663f, trim: 0xb9bec4, door: 0x2f3136 },
  tyrewall: { name: 'tyre wall', face: 0x2f3136, trim: 0xe9e6df, door: 0xc8302f },
  blue: { name: 'blue paint', face: 0x2f66a3, trim: 0xc9ced2, door: 0x2f3136 },
  aluminium: { name: 'aluminium', face: 0xb4bbc1, trim: 0x3a4047, door: 0xc8302f },
  black: { name: 'black iron', face: 0x3b4148, trim: 0xc9a24a, door: 0xffe3a1 },
  white: { name: 'white paint', face: 0xf1efe9, trim: 0x9aa3aa, door: 0x2f66a3 },
  stone: { name: 'stone', face: 0xc4b89e, trim: 0xa3967c, door: 0x5d5648 },
  bricks: { name: 'brick', face: 0x9c4f3a, trim: 0xd6cbb4, door: 0x2a2d32 },
  terracotta: { name: 'terracotta', face: 0xb9603c, trim: 0x4f7d3c, door: 0x5a4030 },
  chair: { name: 'varnished wood', face: 0xa26a3c, trim: 0xb23a35, door: 0x4a3524 },
  hearth: { name: 'brick hearth', face: 0x9c4f3a, trim: 0x4a3524, door: 0xf08a24 },
  poster: { name: 'poster paper', face: 0xf3e6c4, trim: 0xc8302f, door: 0x26292d },
  scifi: { name: 'sci-fi grey', face: 0x6d7681, trim: 0xaab3bd, door: 0x35d0e6 },
  barrel: { name: 'oak', face: 0x8a5a34, trim: 0x4b5157, door: 0x6d4526 },
  lab: { name: 'laboratory grey', face: 0xd5d9dc, trim: 0x4d9a57, door: 0x3a4047 },
});
// Joints in a colour chosen for the walls: mortar stays light round bricks
// and stones, every other joint is a shade of the colour.
const MORTAR = new Set<string | null>(['brick', 'stone', ...PATTERNS.filter((p) => p.mortar).map((p) => p.id)]);

/** The sets to start from; 'material' takes walls and roof from their textures. A band along the foot of the walls follows its texture in every set. */
export const COLOUR_SETS: ReadonlyArray<readonly [string, string, Partial<Record<Surface, Colour>>]> = Object.freeze([
  ['material', 'By material', { walls: null, roof: null, trim: 0xece7dc, doors: 0x3f6b4f, base: 0x6f757b }],
  ['redbrick', 'Red brick and slate', { walls: 0xa4533c, roof: 0x4b5058, trim: 0xf0ece2, doors: 0x2f4a6b, base: 0x6f757b }],
  ['yellowbrick', 'Yellow brick', { walls: 0xc9a86a, roof: 0x4b5058, trim: 0xf0ece2, doors: 0x6b2a2a, base: 0x6f757b }],
  ['whitewash', 'Whitewash and terracotta', { walls: 0xece7dc, roof: 0x9f5238, trim: 0x3c5a7a, doors: 0x3c5a7a, base: 0x7a746a }],
  ['timber', 'Weathered timber', { walls: 0x8b7a68, roof: 0x5b5048, trim: 0xcfc6b4, doors: 0x5a4a3a, base: 0x6a645c }],
  ['racing', 'Team colours', { walls: 0xe8e8e6, roof: 0x3a3f46, trim: 0xe5484d, doors: 0xe5484d, base: 0x4b5058 }],
  ['marshal', 'Marshal orange', { walls: 0xf0ece2, roof: 0xe2762f, trim: 0xe2762f, doors: 0xe2762f, base: 0x6f757b }],
  ['harbour', 'Harbour crane', { walls: 0xeeeeea, roof: 0x2f6fb5, trim: 0xd8452b, doors: 0x2f6fb5, base: 0x4b5058 }],
  ['industrial', 'Industrial', { walls: 0x8c97a0, roof: 0x6f7880, trim: 0xd9a441, doors: 0x4a5561, base: 0x5b626c }],
]);
export const COLOURS_DEFAULT: Readonly<Colours> = Object.freeze({ set: 'material', walls: null, band: null, roof: null, trim: 0xece7dc, doors: 0x3f6b4f, base: 0x6f757b, floor: null, frames: null });
// The surfaces that may follow their textures (null); the rest always have a colour.
export const BY_TEXTURE = new Set<string>(['walls', 'band', 'roof', 'floor', 'frames']);

const isHex = (v: number) => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
/** Colours as kept: a set by name and a colour for each surface; anything else is put right. */
// any: saved building colours, put right here
export function checkColours(input: any): Colours {
  const raw = input && typeof input === 'object' ? input : {};
  const set = COLOUR_SETS.some(([id]) => id === raw.set) || raw.set === 'custom' || raw.set === 'house' ? raw.set : COLOURS_DEFAULT.set;
  const base = (COLOUR_SETS.find(([id]) => id === set) ?? COLOUR_SETS[0])[2];
  const out = { set } as Colours;
  for (const [key] of SURFACES) {
    const v = raw[key];
    (out as unknown as Record<Surface, Colour>)[key] = isHex(v) ? v : v === null && BY_TEXTURE.has(key) ? null : key in base ? base[key]! : COLOURS_DEFAULT[key];
  }
  const aged = checkAged(raw.aged);
  if (aged) out.aged = aged;
  return out;
}
/** The colours of a set, to start from. */
export function setColours(id: string) {
  const found = COLOUR_SETS.find(([key]) => key === id);
  return checkColours(found ? { set: id, ...found[2] } : null);
}

const darker = (hex: number, k: number) => {
  const r = (hex >> 16) & 255,
    g = (hex >> 8) & 255,
    b = hex & 255;
  return (Math.round(r * k) << 16) | (Math.round(g * k) << 8) | Math.round(b * k);
};
// A surface's colour, its joints' and its grain's, for a texture of a kind.
// Half-timbering has its colour on the plaster, which lies sunk between beams of dark oak.
function surface(chosen: Colour, material: Material, kind: string): Shade {
  if (kind === 'timber') return { face: OAK, joint: chosen ?? material.face, grain: darker(OAK, 0.84) };
  if (chosen === null) return { face: material.face, joint: material.joint ?? darker(material.face, 0.7), grain: darker(material.face, 0.84) };
  const joint = MORTAR.has(kind) ? material.joint : darker(chosen, 0.62);
  return { face: chosen, joint, grain: darker(chosen, 0.84) };
}
const OAK = WALL_MATERIALS.timber.joint!;
/** A texture's colours as they are painted, the large areas first: of half-timbering the plaster, then its beams. */
const painted = (kind: string | null, s: Pick<PartPaint, 'face' | 'joint'>) => (kind === 'timber' ? { face: s.joint!, joint: s.face } : { face: s.face, joint: s.joint });
// Parts by what they are: the roles of a building's parts.
const TRIM = new Set<string | undefined>(['frame', 'brace']);
const BASE = new Set<string | undefined>(['buildingBase', 'floor', 'lip']);
// Walls with no texture of their own, built of what the walls are: rubble, a stepped gable, a dormer's.
const OF_THE_WALLS = /gable|dormer|^rubble-/;
// A part's texture: none when all that stands out on it is trim.
const textureJoints = (part: PaintedPart) => (part.joints && part.joints.surface !== 'trim' ? part.joints : null);
// A prop with colours of its own.
const propColours = (part: PaintedPart) => (part.joints?.surface === 'prop' ? PROP_COLOURS[part.joints.kind] : undefined);
/** Finishes of a building's walls that keep a colour of their own: a roof one with the wall, a deck of boards, glass. */
const FINISHES: Record<string, { word: string; surface: string; face: (c: { roof: Colour | null; trim: number }) => number }> = {
  roofing: { word: 'Roof, roofing felt', surface: 'roof', face: (c) => c.roof ?? 0x4a4f55 },
  decking: { word: 'Deck, boards', surface: 'floor', face: () => 0x9a7650 },
  moss: { word: 'Moss', surface: 'walls', face: () => 0x66753f },
  glass: { word: 'Glass', surface: 'walls', face: () => 0x55788a },
  checks: { word: 'Black checks', surface: 'walls', face: () => 0x2a2d32 },
  stripes: { word: 'Stripes', surface: 'roof', face: (c) => c.trim },
  // An empty building: boards over its windows, bricks in them, what shows through its roof.
  oldboard: { word: 'Old boards', surface: 'walls', face: () => 0xa3875f },
  oldboard2: { word: 'Old boards, greyer', surface: 'walls', face: () => 0x8f7d64 },
  olddark: { word: 'Nails and splits in old boards', surface: 'walls', face: () => 0x4a3a2b },
  behind: { word: 'Dark behind the boards', surface: 'walls', face: () => 0x25282c },
  fillbrick: { word: 'Bricks in a filled opening', surface: 'walls', face: () => 0x95523f },
  fillblock: { word: 'Blocks in a filled opening', surface: 'walls', face: () => 0xaaa79f },
  fillmortar: { word: 'Mortar in a filled opening', surface: 'walls', face: () => 0xc9c2b3 },
  brokenglass: { word: 'Broken glass', surface: 'trim', face: () => 0x8fb0ba },
  rafters: { word: 'Rafters and battens', surface: 'roof', face: () => 0xa9835a },
  roofboards: { word: 'Boards under the roof', surface: 'roof', face: () => 0x7a634c },
  // Beam ends on a strip of plaster (desert-beams.ts).
  beamtimber: { word: 'Beam ends', surface: 'walls', face: () => 0x7d5534 },
  beamiron: { word: 'Beam ends, dark grey', surface: 'walls', face: () => 0x4b5157 },
  beamwhite: { word: 'Beam ends, white', surface: 'walls', face: () => 0xeceeef },
  beamturquoise: { word: 'Beam ends, turquoise', surface: 'walls', face: () => 0x3f9c97 },
  // What dresses a wall in a paint of its own (wall-paints.ts).
  ...Object.fromEntries([...[...PAINTS, ...FADED_PAINTS, ...BRIGHT_PAINTS].map(([id, name, face]) => [id, name + ' paint', face] as const), ...BRICK_PAINTS, ...PLANT_PAINTS].map(([id, word, face]) => [paintKey(id), { word, surface: 'walls', face: () => face }])),
};
const finishesOf = (part: PaintedPart) => (part.joints?.accents ?? []).filter((k) => FINISHES[k]);
const accentsOf = (part: PaintedPart) => (part.joints?.accents ?? []).filter((k) => PROP_COLOURS[k]);
// An open frame's material: null for any other part.
const frameOf = (part: PaintedPart) => (part.joints?.surface === 'frame' ? FRAME_MATERIALS[part.joints.kind] ?? null : null);
const frameAccents = (part: PaintedPart) => (part.joints?.accents ?? []).filter((k) => FRAME_MATERIALS[k]);
// A dormer with a window of its own: joinery under a piece of roof.
const isJoinery = (part: PaintedPart) => /^dormer-\d+$/.test(part.id) && !!part.joints;
// What most walls are made of.
function wallsKind(parts: readonly PaintedPart[]) {
  const most = new Map<string, number>();
  for (const p of parts) if (p.role === 'wall' && p.joints?.surface === 'wall') most.set(p.joints.kind, (most.get(p.joints.kind) ?? 0) + 1);
  return [...most].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'plain';
}

// The houses of a row, each painted as the building it is: its parts by the ids they have there.
const houseOf = (id: string) => /^h\d+-/.exec(id)?.[0] ?? '';
const alone = ({ of: _, ...part }: PaintedPart): PaintedPart => ({ ...part, id: part.id.slice(houseOf(part.id).length) });
function housesOf(parts: readonly PaintedPart[]) {
  if (!parts.some((p) => p.of !== undefined)) return null;
  const out = new Map<string, { colours: unknown; parts: PaintedPart[] }>();
  for (const p of parts) {
    const key = houseOf(p.id);
    if (!out.has(key)) out.set(key, { colours: p.of, parts: [] });
    out.get(key)!.parts.push(alone(p));
  }
  return out;
}
/** Paving stones, whatever stands behind them. */
const PAVEMENT = 0x8f908d;

/**
 * The paint for a building's parts in these colours: a function giving a
 * part's { face, joint, grain }. A part's texture comes from its joints;
 * a wall with none is plain.
 */
export function buildingPaint(colours: unknown, parts: readonly PaintedPart[] = []): (part: PaintedPart) => PartPaint | null {
  const houses = housesOf(parts);
  if (houses) {
    const paints = new Map([...houses].map(([key, h]) => [key, buildingPaint(h.colours, h.parts)]));
    return (part) => paints.get(houseOf(part.id))?.(alone(part)) ?? null;
  }
  const c = checkColours(colours);
  // A stepped gable or a dormer has no joints of its own: it is built of what most walls are.
  const walls = wallsKind(parts);
  const roofs = parts.find((p) => p.joints?.surface === 'roof')?.joints?.kind ?? 'plain';
  return (part) => {
    const prop = propColours(part);
    if (prop) return { face: prop.face, trim: prop.trim, door: prop.door, accents: accentsOf(part).map((k) => PROP_COLOURS[k].face) };
    // A bay's number: in the colour of the trim on a white plaque.
    if (/^number-/.test(part.id)) return { face: 0xf2f2ef, trim: c.trim };
    // A tower's clock is white, its hands and marks dark; its bell of bronze, its weather vane of iron.
    const of = /^extra-\d+-(clock|bell|vane)(-\d+)?$/.exec(part.id)?.[1];
    if (of) return of === 'clock' ? { face: 0xf1efe9, trim: 0xf1efe9, door: readable(c.doors, 0xf1efe9) } : { face: of === 'bell' ? 0xa9803f : 0x35393f };
    const frame = frameOf(part);
    // A loose figure of a scoreboard is white, whatever the trim, what it says dark.
    if (/^(extra-\d+-)?digit-/.test(part.id)) return { face: 0xf1efe9, trim: 0xf1efe9, door: readable(c.doors, 0xf1efe9) };
    // The tiles of a drag strip are of concrete, painted, with rubber and water on them; its lights stand in a dark board.
    if (/^strip-/.test(part.id)) return { face: part.id === 'strip-tree' ? FRAME_MATERIALS.steel.face : c.base ?? 0xb3b2ac, trim: part.id === 'strip-tree' ? 0xc4281e : c.trim, door: c.doors, accents: frameAccents(part).map((k) => FRAME_MATERIALS[k].face) };
    if (frame) return { face: c.frames ?? frame.face, accents: frameAccents(part).map((k) => FRAME_MATERIALS[k].face) };
    if (isJoinery(part)) return { ...surface(c.roof, ROOF_MATERIALS[roofs] ?? ROOF_MATERIALS.plain, roofs), trim: c.trim };
    const j: PartJoints | null = textureJoints(part) ?? (OF_THE_WALLS.test(part.id) && part.role === 'wall' ? { surface: 'wall', kind: walls } : null);
    // A base or a floor with a texture: the part in the base's colour, its floor in the texture's.
    const laid = (kind: string) => surface(c.floor, FLOOR_MATERIALS[kind] ?? FLOOR_MATERIALS.tiles, kind);
    if (j?.surface === 'floor') return { face: c.base, trim: c.trim, floor: laid(j.kind), ...(j.floors && { floors: j.floors.map(laid) }) };
    if (part.role === 'roof' || j?.surface === 'roof') {
      const kind = j?.surface === 'roof' ? j.kind : 'plain';
      return { ...surface(c.roof, ROOF_MATERIALS[kind] ?? ROOF_MATERIALS.plain, kind), trim: c.trim, door: c.doors, accents: finishesOf(part).map((k) => FINISHES[k].face(c)) };
    }
    if (part.role === 'wall' || part.role === 'divider' || j) {
      const kind = j?.kind ?? 'plain';
      const own = surface(c.walls, WALL_MATERIALS[kind] ?? WALL_MATERIALS.plain, kind);
      // A band along its foot in its own colours, below the height it reaches up to.
      const b = j?.band;
      // A sign's board is in the doors' colour, its letters in the trim's: where those are one, the board is dark, to read it.
      const on = { trim: c.trim, door: c.doors === c.trim ? 0x2b2f36 : c.doors, accents: finishesOf(part).map((k) => FINISHES[k].face(c)) };
      // A shop front's or an upright sign's letters are light where the trim would not show on the board.
      if (/^(extra-\d+-(front|sign|scoreboard)|roofsign|standsign-|scoreboard|pylon-)/.test(part.id)) on.trim = readable(on.trim, on.door);
      const lower = b && { ...surface(c.band, WALL_MATERIALS[b.kind] ?? WALL_MATERIALS.plain, b.kind), below: b.below };
      // A patch in its material's colours, whatever the walls are painted; of the same as the walls or the band, in theirs.
      const patches = j?.patches?.map((k) => (k === kind ? own : k === b?.kind ? surface(c.band, WALL_MATERIALS[k] ?? WALL_MATERIALS.plain, k) : surface(null, WALL_MATERIALS[k] ?? WALL_MATERIALS.plain, k)));
      return { ...own, ...on, ...(lower && { lower }), ...(patches && { patches }) };
    }
    // Chimney pots are of clay, whatever the trim is painted.
    if (part.id === 'chimney-pots') return { face: 0xb4623f };
    if (/^pavement(-\d+)?$/.test(part.id)) return { face: PAVEMENT };
    // The letters on a start arch and the numbers on a podium.
    if (/^(arch|podium)$/.test(part.id)) return { face: c.doors, trim: readable(c.trim, c.doors) };
    if (part.role === 'door') return { face: c.doors, trim: c.trim };
    // A window with its panes broken: the glass left in it.
    if (TRIM.has(part.role)) return { face: c.trim, ...(part.joints?.accents?.includes('brokenglass') && { accents: finishesOf(part).map((k) => FINISHES[k].face(c)) }) };
    if (BASE.has(part.role)) return { face: c.base, trim: c.trim };
    // Anything else (a prop, a stand's seats) keeps the colour of its role.
    return null;
  };
}
// How light a colour looks, 0 to 1.
const lightness = (v: number) => (0.3 * ((v >> 16) & 255) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)) / 255;
// Letters in this colour, or light or dark ones where it would not show on the board.
const readable = (letters: number, board: number) => (Math.abs(lightness(letters) - lightness(board)) >= 0.3 ? letters : lightness(board) < 0.5 ? 0xf1efe9 : 0x2b2f36);
/** A colour as the colour input shows it, and back. */
export const hexText = (v: number) => '#' + (v >>> 0).toString(16).padStart(6, '0');
export const textHex = (s: string) => (/^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : null);

// The names of the textures, for the paint list.
const WALL_WORDS: Record<string, string> = { plain: 'smooth', brick: 'bricks', block: 'concrete blocks', crack: 'concrete', metal: 'corrugated metal', planks: 'planks', boards: 'boards', stone: 'stone', ashlar: 'dressed stone', timber: 'half-timbered', glazed: 'glazed tiles', panels: 'metal panels', weathered: 'weathered boards', drystone: 'dry stone', ...fromPatterns(['wall', 'loose'], wordsOf) };
const ROOF_WORDS: Record<string, string> = { plain: 'smooth', tile: 'tiles', metal: 'corrugated sheet', shingle: 'shingles', seam: 'standing seams', felt: 'roofing felt', ...fromPatterns(['roof'], wordsOf) };
const FLOOR_WORDS: Record<string, string> = { tiles: 'square tiles', boards: 'floorboards', flags: 'flagstones', slabs: 'concrete slabs', brick: 'brick paving', ...fromPatterns(['floor'], wordsOf) };
const FRAME_WORDS: Record<string, string> = { steel: 'steel', timber: 'timber', glass: 'glass', rubber: 'rubber', white: 'white', iron: 'dark iron', yellow: 'yellow paint', green: 'green paint', lagging: 'lagging', rust: 'rust', lamp: 'lit windows', bronze: 'bronze', red: 'red paint', blue: 'blue paint', turquoise: 'turquoise paint' };
const SURFACE_OF = (part: PaintedPart) => {
  if (frameOf(part)) return 'frames';
  if (isJoinery(part)) return 'roof';
  const j = textureJoints(part);
  if (j?.surface === 'floor') return 'base';
  if (part.role === 'roof' || j?.surface === 'roof') return 'roof';
  if (part.role === 'wall' || part.role === 'divider' || j) return 'walls';
  if (part.role === 'door') return 'doors';
  if (TRIM.has(part.role)) return 'trim';
  if (BASE.has(part.role)) return 'base';
  return null;
};
/**
 * Each part's colour, by its id: the surface it belongs to, a name for it
 * ('Walls, bricks'), its colour and its joints', and a wall's band
 * ({ name, kind, face, joint }). A part with no colour of its own (a prop)
 * is left out.
 */
export function partColours(colours: unknown, parts: readonly PaintedPart[]): Map<string, PartColour> {
  const houses = housesOf(parts);
  if (houses) return new Map([...houses].flatMap(([key, h]) => [...partColours(h.colours, h.parts)].map(([id, c]) => [key + id, c] as const)));
  const paint = buildingPaint(colours, parts);
  const walls = wallsKind(parts);
  const out = new Map<string, PartColour>();
  for (const p of parts) {
    const c = paint(p);
    const prop = propColours(p);
    if (prop) {
      const on = (mark: number, face: number) => (p.joints!.marks?.includes(mark) ? { surface: 'props', kind: null, name: 'Props, details', face, joint: null } : null);
      const trim = on(TRIM_MARK, prop.trim), door = on(DOOR_MARK, prop.door);
      const accents = accentsOf(p).map((k, i) => on(ACCENT_MARK + i, PROP_COLOURS[k].face)).filter((a) => a !== null);
      out.set(p.id, { surface: 'props', kind: null, name: 'Props, ' + prop.name, face: prop.face, joint: null, ...(trim && { trim }), ...(door && { door }), ...(accents.length && { accents }) });
      continue;
    }
    const surface = SURFACE_OF(p);
    if (!c || !surface) continue;
    const j = textureJoints(p) ?? (OF_THE_WALLS.test(p.id) && p.role === 'wall' ? { surface: 'wall', kind: walls } : null);
    const kind = surface === 'walls' ? j?.kind ?? 'plain' : surface === 'roof' ? (j?.surface === 'roof' ? j.kind : 'plain') : surface === 'frames' ? j!.kind : null;
    // kind is a string on walls and roofs; every surface SURFACE_OF() gives is in SURFACES.
    const words = surface === 'walls' ? WALL_WORDS[kind!] : surface === 'roof' ? ROOF_WORDS[kind!] : surface === 'frames' ? FRAME_WORDS[kind!] : null;
    const label = /^pavement(-\d+)?$/.test(p.id) ? 'Pavement' : SURFACES.find(([k]) => k === surface)![1];
    // A band or a floor in the paint comes from these same joints.
    const band = c.lower && { surface: 'band', kind: j!.band!.kind, name: 'Lower walls, ' + WALL_WORDS[j!.band!.kind], ...painted(j!.band!.kind, c.lower) };
    const patches = c.patches?.map((s, i) => { const k = j!.patches![i]; return { surface: 'walls', kind: k, name: 'Patches on the walls, ' + WALL_WORDS[k], ...painted(k, s), ...(k === 'plain' && { joint: null }) }; });
    const floorOf = (kind: string, s: Shade): ColourEntry => ({ surface: 'floor', kind, name: 'Floors, ' + (FLOOR_WORDS[kind] ?? kind), face: s.face, joint: s.joint });
    const floor = c.floor && floorOf(j!.kind, c.floor), floors = c.floors?.map((s, i) => floorOf(j!.floors![i], s));
    // What stands on it in another colour, for the paint list.
    const on = (mark: number, key: 'trim' | 'doors', face: number | undefined) => (face !== undefined && p.joints?.marks?.includes(mark) ? { surface: key, kind: null, name: SURFACES.find(([k]) => k === key)![1], face, joint: null } : null);
    const trim = on(TRIM_MARK, 'trim', c.trim),
      door = on(DOOR_MARK, 'doors', c.door);
    const accents = surface === 'frames' ? frameAccents(p).map((k) => ({ surface, kind: k, name: label + ', ' + FRAME_WORDS[k], face: FRAME_MATERIALS[k].face, joint: null })) : finishesOf(p).flatMap((k, i) => (c.accents?.[i] === undefined ? [] : [{ surface: FINISHES[k].surface, kind: null, name: FINISHES[k].word, face: c.accents[i], joint: null }]));
    out.set(p.id, { surface, kind, name: words && kind !== 'plain' ? label + ', ' + words : label, face: c.face, joint: kind && kind !== 'plain' ? c.joint ?? null : null, ...(surface === 'walls' && kind === 'timber' && painted(kind, c)), ...(band && { band }), ...(patches && { patches }), ...(floor && { floor }), ...(floors && { floors }), ...(trim && { trim }), ...(door && { door }), ...(accents.length && { accents }) });
  }
  return out;
}
const HEX = (v: number) => hexText(v).toUpperCase();
/** The paint list for the kit notes: each colour, the parts in it, and how to bring out its joints. */
export function paintList(colours: unknown, parts: readonly PaintedPart[]) {
  const groups = new Map<string, ColourEntry & { count: number }>();
  const count = (c: ColourEntry) => {
    const key = c.name + c.face + ':' + c.joint;
    const g = groups.get(key) ?? { ...c, count: 0 };
    g.count++;
    groups.set(key, g);
  };
  for (const c of partColours(colours, parts).values()) {
    count(c);
    if (c.band) count(c.band);
    c.patches?.forEach(count);
    if (c.trim) count(c.trim);
    if (c.door) count(c.door);
    c.accents?.forEach(count);
    if (c.floor) count(c.floor);
    c.floors?.forEach(count);
  }
  if (!groups.size) return [];
  const order: string[] = [...SURFACES.map(([k]) => k), 'props'];
  const lines = [...groups.values()]
    .sort((a, b) => order.indexOf(a.surface) - order.indexOf(b.surface))
    .map((g) => {
      const parts = g.count + (g.count > 1 ? ' parts' : ' part');
      if (!g.joint) return `- ${g.name}: ${HEX(g.face)} (${parts}).`;
      const second = PATTERNS.find((p) => p.id === g.kind && p.on.includes(g.surface === 'floor' ? 'floor' : g.surface === 'roof' ? 'roof' : 'wall'))?.second ?? (g.kind === 'timber' ? 'the beams' : undefined);
      const how = second
        ? 'paint them ' + HEX(g.face) + ', then ' + second + ' ' + HEX(g.joint)
        : MORTAR.has(g.kind) || lightness(g.joint) > lightness(g.face)
        ? 'paint them ' + HEX(g.face) + ', then work ' + HEX(g.joint) + ' into the joints and wipe the faces clean before it dries'
        : 'paint them ' + HEX(g.face) + ', then a thin wash of ' + HEX(g.joint) + ' settles in the joints and the grain';
      return `- ${g.name} (${parts}): ${how}.`;
    });
  const set = COLOUR_SETS.find(([id]) => id === checkColours(colours).set);
  return [
    'Colours' + (set ? ' (' + set[1] + ')' : checkColours(colours).set === 'house' ? ' (House colours)' : ''),
    ...lines,
    'Paint the parts before you glue them. Printing in colour: the 3MF gives each part its colour, to match to the filaments you have.',
  ];
}
