// Textures for a building: joints cut into the outside face of its walls
// (bricks, concrete blocks, cracked concrete, corrugated metal, wooden
// planks or boards) and into the top of a sloped roof (tiles, corrugated
// sheet, wooden shingles). Planks and shingles also slope a little from
// row to row, so the lower edge of each stands proud of the one below it,
// as wood laid in overlapping rows does. The faces print up,
// so the joints come out crisp. Sizes are as drawn for 1:32 toy proportions
// and can be scaled; the joint keeps its own width and depth.
// Textures added since are patterns, each an entry in a list of its own
// (textures/): the lists below take them in, and faceCuts() cuts them.
import { asLabelled, idsOf } from './solid-memory.ts';
import type { Box, Mat4, Mesh } from 'manifold-3d';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import { LEAST } from './thickness.ts';
import { layerSolids, type FaceClip } from './textures/layers.ts';
import { band, chance, drawnAt, rect, seeded, type Layer, type LayerMark, type PatternArea, type Place } from './textures/pattern.ts';
import { patternMenu, patternOf } from './textures/registry.ts';
import { WORN_BEHIND, wearLayers, wornDepth } from './textures/wear.ts';
import { PATCHES, PATCH_KEYS, noThin, patchBox, patchRegions, type WallPatch } from './wall-patches.ts';

/** A texture's size (% of the drawn size), and its joints' width and depth in mm. */
export interface TextureSettings {
  textureScale: number;
  textureJoint: number;
  textureDepth: number;
  /** How far bricks, blocks and stones are set back at most, each by its own amount, mm; 0 all level. */
  textureRelief?: number;
  /** The outside top edge of the base and of a flat roof rounded by this much, mm; 0 sharp. */
  edgeRound?: number;
  /** How worn it is, 0 (new) to 100: missing and chipped bricks, stones or tiles, cracks, worn edges. */
  wear?: number;
}
/** A range [from, to] along one axis. */
export type Span = readonly [number, number];
/** A rectangle [u0, z0, u1, z1] in a wall's frame. */
export type WallRect = [number, number, number, number];
/** Kept clear of joints: a rectangle, or an outline { poly, grow } (an arch and its frame). */
export type KeepOut = WallRect | { poly: Ring; grow?: number };
/** A straight wall: its start, its direction along it and inward, in the plan. */
export interface WallFrame {
  a: Vec2;
  dir: Vec2;
  inward: Vec2;
}
/**
 * Where a wall's joints go: its length, foot and top, and its frame (any straight
 * wall) or, for a wall of a rectangular storey, the storey's size W × D.
 */
export interface WallGeom {
  W?: number;
  D?: number;
  length: number;
  bottom: number;
  top: number;
  frame?: WallFrame | null;
  ceil?: number;
  below?: number | null;
  /** How thick the wall is: what is cut deeper than a joint leaves 0.8 mm of it. Not given: nothing much deeper than a joint. */
  thick?: number;
  /** Over a band: this much of its foot stays smooth, a strip between the two. A pattern or wear else starts at the very foot, leaving no thin lip there. */
  strip?: number;
  /** Where its rows start; its foot unless given. */
  origin?: number;
  /** Cut only here, on its outside: beside a patch of another material, or in one. */
  only?: CrossSection;
  /** It is a patch: marked as one for the view. */
  patch?: boolean;
}
/** A wall finish: the texture of the walls, of any wall apart, of a band along their foot, and of parts of a wall. */
export interface Finish {
  wallTexture: string;
  wallTextures?: Readonly<Record<string, string>>;
  lowerTexture?: string;
  lowerHeight: number;
  patches?: readonly WallPatch[];
}
/** What a joint's cutting solid is listed as, for the view. */
export interface JointTag {
  kind: string;
  /** 1 joint, 2 grain, 0 the face of a material without joints (carved rock). */
  mark: number;
  surface: string;
  below?: number;
}

export const WALL_TEXTURES = Object.freeze<[string, string][]>([
  ['plain', 'Plain'],
  ['brick', 'Bricks'],
  ['block', 'Concrete blocks'],
  ['crack', 'Cracked concrete'],
  ['metal', 'Corrugated metal'],
  ['planks', 'Wooden planks'],
  ['boards', 'Upright boards'],
  ['stone', 'Stone'],
  ['ashlar', 'Dressed stone blocks'],
  ['timber', 'Half-timbered'],
  ['glazed', 'Glazed tiles'],
  ['panels', 'Metal panels'],
  ['weathered', 'Weathered boards'],
  ...patternMenu('wall'),
]);
export const ROOF_TEXTURES = Object.freeze<[string, string][]>([
  ['plain', 'Plain'],
  ['tile', 'Tiles'],
  ['metal', 'Corrugated'],
  ['shingle', 'Wooden shingles'],
  ['seam', 'Standing seams'],
  ...patternMenu('roof'),
]);
export const TEXTURE_DEFAULTS = Object.freeze({
  wallTexture: 'plain',
  roofTexture: 'plain',
  textureScale: 100, // % of the drawn size
  textureJoint: 0.6, // mm wide
  textureDepth: 0.5, // mm deep
  textureRelief: 0, // mm the faces differ
  edgeRound: 0, // mm
  wear: 0, // %: as new
});
export const TEXTURE_LIMITS = Object.freeze({
  textureScale: [50, 200],
  textureJoint: [0.4, 1.5],
  textureDepth: [0.3, 1],
  textureRelief: [0, 1],
  edgeRound: [0, 1.5],
  wear: [0, 100],
});
// The drawn sizes, in mm at 100 %.
export const DRAWN = {
  brick: { course: 3.4, length: 8 },
  block: { course: 8, length: 16 },
  metal: { pitch: 4 },
  tile: { course: 6, length: 8 },
  crack: { cell: [40, 30] },
  planks: { course: 4, length: [28, 64] }, // a plank shows 4 mm; its ends are 28 to 64 mm apart
  boards: { width: 6 },
  ashlar: { course: 10, length: 24 }, // large smooth blocks, their joints wider
  stone: { course: [4, 6, 8], length: [7, 15] }, // rows of these heights, stones of these lengths
  timber: { bay: 16, beam: 2.4, rail: 22 }, // posts this far apart, beams this wide, a rail this far up from each
  shingle: { course: 5, length: [4, 8] },
  glazed: { course: 5, length: 5 }, // square tiles, their joints in line
  panels: { course: 17, length: 26 }, // large sheets, their joints in line
  weathered: { width: [4, 8.5], length: [30, 80] }, // boards of these widths, butted end to end here and there
  seam: { pitch: 14, ridge: 1.4 }, // sheets between raised seams running down the roof
};
// Rows of wood that overlap, each sloping from its lower edge to its top.
export const LAPPED = Object.freeze(['planks', 'shingle']);
/** The textures whose faces can stand uneven: each brick, block or stone at a depth of its own. */
export const UNEVEN = Object.freeze(['brick', 'block', 'stone']);
const RELIEF_STEPS = 3; // the depths a face can be set back to, besides level
/** Wall left behind the deepest joint of uneven faces, mm. */
export const BEHIND = 1;
/** How deep the joints of a texture go: past the faces set furthest back. */
export const cutDepth = (s: Pick<TextureSettings, 'textureDepth' | 'textureRelief'>, kind?: string) =>
  s.textureDepth + (kind === undefined || UNEVEN.includes(kind) ? s.textureRelief ?? 0 : 0);
/** Uneven faces leave wall behind them; checked where the texture is. */
export function checkRelief(b: Pick<TextureSettings, 'textureDepth' | 'textureRelief'>, wall: number) {
  const room = Math.floor((wall - b.textureDepth - BEHIND) * 100 + 1e-6) / 100;
  if ((b.textureRelief ?? 0) > 0 && b.textureRelief! > room + 1e-9)
    throw Error(room > 0
      ? 'Uneven faces can be at most ' + room + ' mm in walls ' + wall + ' mm thick with joints ' + b.textureDepth + ' mm deep.'
      : 'Walls ' + wall + ' mm thick are too thin for uneven faces: make them thicker, or the joints shallower.');
}
/** A worn wall is thick enough to leave some of it behind the damage; checked where the wear is. */
export function checkWear(b: Pick<TextureSettings, 'wear'>, wall: number) {
  if ((b.wear ?? 0) > 0 && wall < WORN_LEAST - 1e-9) throw Error('Walls ' + wall + ' mm thick are too thin for wear: make them at least ' + WORN_LEAST + ' mm, or set the wear to 0.');
}
const WORN_LEAST = WORN_BEHIND + 0.4;
/** How worn a kit with walls of its own is: 0 to 100 %. Too thin a wall simply takes less of it. */
export const WEAR_LIMITS = Object.freeze([0, 100] as const);
export function checkWorn(wear: unknown) {
  if (!Number.isFinite(wear) || (wear as number) < WEAR_LIMITS[0] || (wear as number) > WEAR_LIMITS[1]) throw Error('Wear must be between 0 and 100 %.');
}
const isWorn = (s: Pick<TextureSettings, 'wear'>) => (s.wear ?? 0) > 0;
/** How deep a texture goes in all: its joints, a pattern's deepest layer, and the holes of its wear. */
export function deepest(s: TextureSettings, kind: string, place: Place = 'wall') {
  const p = patternOf(place, kind);
  const own = kind === 'plain' || kind === 'none' ? (isWorn(s) ? s.textureDepth : 0) : p ? s.textureDepth * (p.deep ?? 1) + (p.uneven ? s.textureRelief ?? 0 : 0) : cutDepth(s, kind);
  return isWorn(s) ? wornDepth(own) : own;
}
/** The deepest a face this thick may be cut by a pattern or by wear, mm. */
export const roomIn = (thick: number | undefined, s: Pick<TextureSettings, 'textureDepth'>) => (thick === undefined ? Math.max(1, s.textureDepth) : Math.max(0, thick - WORN_BEHIND));
/** How far what stands on a wall reaches into it, so it fills whatever is cut under it; `smooth` on a smooth wall. */
export function sinkOf(s: TextureSettings, finish: Finish, thick: number, smooth = 0.01) {
  const kinds = [finish.wallTexture, ...Object.values(finish.wallTextures ?? {}), finish.lowerTexture ?? 'none', ...(finish.patches ?? []).map((p) => p.texture)];
  const plain = isTextured(finish) ? cutDepth(s) + 0.1 : smooth;
  if (!isWorn(s) && !kinds.some((k) => patternOf('wall', k))) return plain;
  return Math.max(plain, Math.min(roomIn(thick, s), Math.max(...kinds.map((k) => deepest(s, k)))) + 0.1);
}
/** The same for a ridge tile or a rooflight on a sloped roof. */
export function roofSink(s: TextureSettings, kind: string, thick: number, smooth = 0.05) {
  if (kind === 'plain') return smooth;
  const plain = Math.min(thick - 0.6, 1.5 * s.textureDepth + 0.3);
  return isWorn(s) || patternOf('roof', kind) ? Math.max(plain, Math.min(roomIn(thick, s), deepest(s, kind, 'roof')) + 0.1) : plain;
}
const UNDER = 0.02; // a cut at the very foot of a wall goes this far past it, or a film of nothing is left where the wall steps back there
const CLEAR = 1; // joints keep this far from an opening and from a frame

// The faces a joint or a grain line cuts keep the id of the solid that cut
// them, so the 3D view can find them in a part and shade them darker, like
// mortar between bricks. Each cutting solid is listed here by its id; the
// list keeps only the most recent, it is for the view and nothing else.
// A band along the foot of the walls is tagged with the height it reaches up to (below).
export const JOINT_TAGS = new Map<number, JointTag>(); // id → { kind, mark: 1 joint | 2 grain, surface: 'wall' | 'roof', below? }
/** A cutting solid that was made again has a new id: its mark goes with it. */
export const passTag = (old: number, now: number) => {
  const tag = JOINT_TAGS.get(old);
  if (tag) JOINT_TAGS.set(now, tag);
};
/** Marks for what stands on a wall in a colour of its own: trim, and a door or a shutter. */
export const TRIM_MARK = 6, DOOR_MARK = 7;
/** On a prop, from here up: other colours by name, in the order of the mesh's `accents` (props-tools.ts). */
export const ACCENT_MARK = 8;
/** From here up: the face, joints and grain (three marks each) of every material of the patches on a wall. */
export const PATCH_MARK = 140;
/** From here up: the top, joints and grain (three marks each) of every floor texture of a part after its first. */
export const FLOOR_MARK = 200;
const MOST_FLOORS = 18;
const MOST_TAGS = 20000;
/** A solid whose faces show as trim, in the colour of the doors, or in a paint by its name. */
export const painted = (own: Own, solid: Manifold, as: string | undefined) => (as && !solid.isEmpty() ? tagged(own, solid, as, as === 'door' ? DOOR_MARK : as === 'trim' ? TRIM_MARK : ACCENT_MARK) : solid);
export function tagged(own: Own, solid: Manifold, kind: string, mark: number, surface = 'wall', below: number | null = null) {
  const s = own(asLabelled(solid, [kind, mark, surface, below].join('|')));
  for (const id of idsOf(s)) {
    JOINT_TAGS.delete(id); // set again, it is the most recent
    JOINT_TAGS.set(id, { kind, mark, surface, ...(below !== null && { below }) });
  }
  // The map holds more than MOST_TAGS, so it has a first key.
  while (JOINT_TAGS.size > MOST_TAGS) JOINT_TAGS.delete(JOINT_TAGS.keys().next().value!);
  return s;
}
/**
 * The joints of a part's mesh: a mark for each triangle (0 face, 1 joint,
 * 2 grain) and the texture most of its joints belong to, or null when no
 * joint was cut into it. A wall with a band along its foot also gives the
 * band: { kind, below }, below the height it reaches up to, and one with
 * patches their materials, in the order of their marks; a base with a
 * floor of its own in some rooms the other floors, in the order of their marks.
 */
export function jointMarks(mesh: Mesh): { marks: Uint8Array; surface: string; kind: string; floors?: string[]; accents?: string[]; band?: { kind: string; below: number }; patches?: string[] } | null {
  const ids = mesh.runOriginalID,
    runs = mesh.runIndex;
  if (!ids?.length || !JOINT_TAGS.size) return null;
  let marks: Uint8Array | null = null;
  const accents: string[] = [],
    patches: string[] = [];
  const count = new Map<string, number>(),
    bands = new Map<string, number>(),
    floors = new Map<string, number>(),
    laid: { kind: string; mark: number; a: number; z: number }[] = [];
  for (let r = 0; r < ids.length; r++) {
    const tag = JOINT_TAGS.get(ids[r]);
    if (!tag) continue;
    const a = runs[r] / 3,
      z = runs[r + 1] / 3;
    if (z <= a) continue;
    marks ??= new Uint8Array(mesh.triVerts.length / 3);
    // A prop's piece in a colour of another name.
    if (tag.mark === ACCENT_MARK) {
      if (!accents.includes(tag.kind)) accents.push(tag.kind);
      marks.fill(ACCENT_MARK + accents.indexOf(tag.kind), a, z);
      continue;
    }
    // Trim or a door on the wall: a colour of its own, no texture.
    if (tag.mark >= TRIM_MARK) {
      marks.fill(tag.mark, a, z);
      continue;
    }
    // A patch of another material on a wall: its face, joints and grain apart from the wall's.
    if (tag.surface === 'patch') {
      if (!patches.includes(tag.kind)) patches.push(tag.kind);
      marks.fill(PATCH_MARK + 3 * patches.indexOf(tag.kind) + tag.mark, a, z);
      continue;
    }
    // A floor's top, joints and grain: 3, 4 and 5, apart from the part's own.
    const floor = tag.surface === 'floor';
    marks.fill(tag.mark + (floor ? 3 : 0), a, z);
    const weight = (z - a) * (tag.mark === 1 ? 1 : 0.25);
    if (floor) {
      floors.set(tag.kind, (floors.get(tag.kind) ?? 0) + weight);
      laid.push({ kind: tag.kind, mark: tag.mark, a, z });
      continue;
    }
    if (tag.below !== undefined) {
      const key = tag.kind + ':' + tag.below;
      bands.set(key, (bands.get(key) ?? 0) + weight);
      continue;
    }
    const key = tag.surface + ':' + tag.kind;
    count.set(key, (count.get(key) ?? 0) + weight);
  }
  if (!marks) return null;
  const own = { ...(accents.length && { accents }), ...(patches.length && { patches }) };
  const byWeight = (m: Map<string, number>) => [...m].sort((p, q) => q[1] - p[1]).map(([key]) => key);
  const most = (m: Map<string, number>) => byWeight(m)[0];
  // A base or a floor between storeys: its floor's texture, the rest of it smooth.
  if (!count.size && !bands.size && floors.size) {
    const [kind, ...rest] = byWeight(floors).slice(0, MOST_FLOORS + 1);
    for (const f of laid) if (rest.includes(f.kind)) marks.fill(FLOOR_MARK + 3 * rest.indexOf(f.kind) + f.mark, f.a, f.z);
    return { marks, surface: 'floor', kind, ...(rest.length && { floors: rest }), ...own };
  }
  // Nothing but trim or a door on it: the part itself is what it always is.
  if (!count.size && !bands.size && !patches.length) return { marks, surface: 'trim', kind: 'plain', ...own };
  // Joints only in the band or in a patch: the rest of the wall is plain.
  const [surface, kind] = (most(count) ?? 'wall:plain').split(':');
  const band = most(bands);
  if (!band) return { marks, surface, kind, ...own };
  const [bandKind, below] = band.split(':');
  return { marks, surface, kind, ...own, band: { kind: bandKind, below: Number(below) } };
}

// The courses of coursed stone: each row's foot and height, and where its stones meet along it (the first at or before x0).
function* stoneCourses([x0, x1]: Span, [y0, y1]: Span, k: number, seed: number, yOrigin: number) {
  const { course, length: [lo, hi] } = DRAWN.stone;
  for (let yb = yOrigin, row = 0; yb < y1; row++) {
    const random = seeded(seed * 6151 + row * 92821 + 3);
    const c = course[Math.floor(random() * course.length)] * k;
    if (yb + c > y0) {
      const ends: number[] = [];
      for (let x = x0 - random() * hi * k; x < x1; x += (lo + random() * (hi - lo)) * k) ends.push(x);
      yield { yb, c, row, ends };
    }
    yb += c;
  }
}
/**
 * The faces between the joints of bricks, blocks or stones, each with how
 * far it is set back as a share of the relief (0 level, 1 furthest): the
 * same face the same every time. The spans are those the joints are drawn
 * over. Faces within `margin` of x0 or x1 stay level, so the corners of the
 * building stay straight.
 */
export function faceCells(kind: string, [x0, x1]: Span, [y0, y1]: Span, textureScale: number, seed = 1, yOrigin = y0, margin = 0): { ring: Ring; back: number }[] {
  if (!UNEVEN.includes(kind)) return [];
  const k = textureScale / 100,
    out: { ring: Ring; back: number }[] = [];
  const add = (row: number, col: number, a: number, b: number, lo: number, hi: number) => {
    if (a < x0 + margin || b > x1 - margin || hi <= y0 || lo >= y1) return;
    const back = Math.floor(seeded(seed * 3571 + row * 50021 + col * 977 + 41)() * (RELIEF_STEPS + 1)) / RELIEF_STEPS;
    if (back) out.push({ ring: rect(a, Math.max(lo, y0), b, Math.min(hi, y1)), back });
  };
  if (kind === 'stone') {
    for (const { yb, c, row, ends } of stoneCourses([x0, x1], [y0, y1], k, seed, yOrigin))
      for (let i = 0; i + 1 < ends.length; i++) add(row, i, ends[i], ends[i + 1], yb, yb + c);
    return out;
  }
  const { course, length } = DRAWN[kind as 'brick' | 'block'];
  const c = course * k,
    b = length * k;
  for (let row = Math.floor((y0 - yOrigin) / c); yOrigin + row * c < y1; row++) {
    const shift = (((row % 2) + 2) % 2) * (b / 2);
    for (let col = Math.floor((x0 - shift) / b); col * b + shift < x1; col++) add(row, col, col * b + shift, (col + 1) * b + shift, yOrigin + row * c, yOrigin + (row + 1) * c);
  }
  return out;
}

/**
 * The bricks, stones, tiles or boards between the joints of one of these
 * textures, out to the middle of the joints: what wear chips and knocks out.
 * None for a texture without any. Drawn over the same spans as its joints.
 */
export function unitsOf(kind: string, place: Place, [x0, x1]: Span, [y0, y1]: Span, textureScale: number, seed = 1, yOrigin = y0): Ring[] {
  const k = textureScale / 100,
    out: Ring[] = [];
  const between = (ends: readonly number[], lo: number, hi: number) => {
    for (let i = 0; i + 1 < ends.length; i++) out.push(rect(ends[i], lo, ends[i + 1], hi));
  };
  if (place === 'floor') {
    if (kind === 'tiles' || kind === 'slabs') {
      const s = FLOOR_DRAWN[kind].size * k;
      for (let y = Math.floor(y0 / s); y * s < y1; y++) for (let x = Math.floor(x0 / s); x * s < x1; x++) out.push(rect(x * s, y * s, (x + 1) * s, (y + 1) * s));
      return out;
    }
    if (kind === 'boards' || kind === 'flags') {
      for (const { yb, c, ends } of floorRows(kind, [x0, x1], [y0, y1], k, seed)) between(ends, yb, yb + c);
      return out;
    }
    if (kind === 'brick') yOrigin = Math.floor(y0 / 100) * 100;
  }
  if (kind === 'brick' || kind === 'block' || kind === 'tile' || kind === 'ashlar') {
    const c = DRAWN[kind].course * k,
      b = DRAWN[kind].length * k;
    for (let row = Math.floor((y0 - yOrigin) / c); yOrigin + row * c < y1; row++) {
      const shift = (((row % 2) + 2) % 2) * (b / 2);
      for (let x = Math.floor((x0 - shift) / b) * b + shift; x < x1; x += b) out.push(rect(x, yOrigin + row * c, x + b, yOrigin + (row + 1) * c));
    }
  } else if (kind === 'glazed' || kind === 'panels') {
    const c = DRAWN[kind].course * k,
      n = Math.max(1, Math.round((x1 - x0) / (DRAWN[kind].length * k))),
      ends = Array.from({ length: n + 1 }, (_, i) => x0 + (i * (x1 - x0)) / n);
    for (let row = Math.floor((y0 - yOrigin) / c); yOrigin + row * c < y1; row++) between(ends, yOrigin + row * c, yOrigin + (row + 1) * c);
  } else if (kind === 'stone') {
    for (const { yb, c, ends } of stoneCourses([x0, x1], [y0, y1], k, seed, yOrigin)) between(ends, yb, yb + c);
  } else if (kind === 'planks' || kind === 'shingle') {
    const c = DRAWN[kind].course * k;
    for (let row = Math.floor((y0 - yOrigin) / c); yOrigin + row * c < y1; row++) between(lappedEnds(kind, row, [x0, x1], k, seed), yOrigin + row * c, yOrigin + (row + 1) * c);
  } else if (kind === 'boards') {
    // Upright boards are as long as the wall is high: a length of one breaks out.
    const bw = DRAWN.boards.width * k,
      long = 22 * k;
    let n = 0;
    for (let x = Math.floor(x0 / bw) * bw; x < x1; x += bw, n++) for (let y = y0 - chance(seed, n) * long; y < y1; y += long) out.push(rect(x, y, x + bw, y + long));
  }
  return out;
}
// Where the planks or shingles of a row meet along it, the last one past the end.
function lappedEnds(kind: 'planks' | 'shingle', row: number, [x0, x1]: Span, k: number, seed: number) {
  const [lo, hi] = DRAWN[kind].length,
    random = seeded(seed * 7919 + row * 104729 + 17),
    ends: number[] = [];
  let x = x0 - random() * hi * k;
  for (; x < x1; x += (lo + random() * (hi - lo)) * k) ends.push(x);
  return [...ends, x];
}

/**
 * The joints of a pattern over a region of a face, as polygons in the
 * face's 2D frame (x along, y up the face). Rows of bricks, blocks or tiles
 * start at yOrigin (the floor of a wall, the eave of a roof), whatever part
 * of the face is drawn.
 */
const ASHLAR_JOINT = 1.6; // the joints between dressed blocks, wider than between bricks
export function jointPolygons(kind: string, [x0, x1]: Span, [y0, y1]: Span, { textureScale, textureJoint: w }: Pick<TextureSettings, 'textureScale' | 'textureJoint'>, seed = 1, yOrigin = y0) {
  const k = textureScale / 100;
  const out: Ring[] = [];
  if (kind === 'brick' || kind === 'block' || kind === 'tile' || kind === 'ashlar') {
    const { course, length } = DRAWN[kind];
    if (kind === 'ashlar') w *= ASHLAR_JOINT;
    const c = course * k,
      b = length * k;
    for (let row = Math.floor((y0 - yOrigin) / c); yOrigin + row * c < y1; row++) {
      const yb = yOrigin + row * c;
      if (yb > y0) out.push(rect(x0 - 1, yb - w / 2, x1 + 1, yb + w / 2));
      const shift = (((row % 2) + 2) % 2) * (b / 2);
      for (let x = Math.floor((x0 - shift) / b) * b + shift; x < x1 + b; x += b)
        if (x > x0 && x < x1) out.push(rect(x - w / 2, Math.max(yb, y0), x + w / 2, Math.min(yb + c, y1)));
    }
  } else if (kind === 'glazed' || kind === 'panels') {
    // A plain grid: rows from yOrigin up, columns from the start of the wall.
    const { course, length } = DRAWN[kind], c = course * k, b = length * k, n = Math.max(1, Math.round((x1 - x0) / b));
    for (let yb = yOrigin + Math.floor((y0 - yOrigin) / c) * c; yb < y1; yb += c) if (yb > y0) out.push(rect(x0 - 1, yb - w / 2, x1 + 1, yb + w / 2));
    for (let i = 1; i < n; i++) { const x = x0 + (i * (x1 - x0)) / n; out.push(rect(x - w / 2, y0 - 1, x + w / 2, y1 + 1)); }
  } else if (kind === 'weathered') {
    // Boards of differing widths, some gaps wider, some boards made up of two.
    const { width: [lo, hi], length: [short, long] } = DRAWN.weathered, random = seeded(seed * 523 + 9);
    for (let x = x0; x < x1; ) {
      const next = x + (lo + random() * (hi - lo)) * k, gap = w * (random() < 0.3 ? 1.8 : 1);
      if (next < x1) out.push(rect(next - gap / 2, y0 - 1, next + gap / 2, y1 + 1));
      for (let y = yOrigin + random() * long * k; y < y1; y += (short + random() * (long - short)) * k) if (y > y0 + 2 && random() < 0.7) out.push(rect(x, y - w / 2, Math.min(next, x1), y + w / 2));
      x = next;
    }
  } else if (kind === 'metal') {
    const p = DRAWN.metal.pitch * k,
      gw = Math.min(p / 2, w * 1.6);
    for (let x = Math.floor(x0 / p) * p + p / 2; x < x1; x += p) out.push(rect(x - gw / 2, y0 - 1, x + gw / 2, y1 + 1));
  } else if (kind === 'planks' || kind === 'shingle') {
    // The ends of each plank or shingle, at random lengths, row by row; the
    // rows themselves are the steps of lappedRows.
    const c = DRAWN[kind].course * k;
    for (let row = Math.floor((y0 - yOrigin) / c); yOrigin + row * c < y1; row++) {
      const yb = yOrigin + row * c;
      for (const x of lappedEnds(kind, row, [x0, x1], k, seed))
        if (x > x0 && x < x1) out.push(rect(x - w / 2, Math.max(yb, y0), x + w / 2, Math.min(yb + c, y1)));
    }
  } else if (kind === 'seam') {
    // The sheets cut down between the seams, so each seam stands proud.
    const { pitch, ridge } = DRAWN.seam;
    const p = pitch * k,
      r = ridge * k;
    for (let x = Math.floor(x0 / p) * p; x < x1; x += p) out.push(rect(x + r / 2, y0 - 1, x + p - r / 2, y1 + 1));
  } else if (kind === 'boards') {
    const bw = DRAWN.boards.width * k;
    for (let x = Math.floor(x0 / bw) * bw; x < x1; x += bw) if (x > x0) out.push(rect(x - w / 2, y0 - 1, x + w / 2, y1 + 1));
  } else if (kind === 'stone') {
    // Coursed stone: rows of differing heights, the stones in each of differing lengths, the joints staggered.
    for (const { yb, c, ends } of stoneCourses([x0, x1], [y0, y1], k, seed, yOrigin)) {
      if (yb > y0) out.push(rect(x0 - 1, yb - w / 2, x1 + 1, yb + w / 2));
      for (const x of ends) if (x > x0) out.push(rect(x - w / 2, Math.max(yb, y0), x + w / 2, Math.min(yb + c, y1)));
    }
  } else if (kind === 'timber') {
    // Half-timbering: the panels between the posts and rails sunk, the timbers standing proud;
    // in every other panel a brace from corner to corner stays proud too.
    const { bay, beam, rail } = DRAWN.timber;
    const p = bay * k,
      bw = beam * k,
      r = rail * k;
    const rows: Vec2[] = [];
    for (let yb = yOrigin; yb < y1; yb += r) rows.push([yb + bw / 2, Math.min(yb + r, y1) - bw / 2]);
    let col = 0;
    for (let x = Math.floor(x0 / p) * p; x < x1; x += p, col++) {
      const a0 = x + bw / 2,
        a1 = x + p - bw / 2;
      rows.forEach(([b0, b1], j) => {
        if (b1 - b0 < 2 * bw || a1 - a0 < 2 * bw) return;
        if ((col + j) % 2) {
          out.push(rect(a0, b0, a1, b1));
          return;
        }
        // Two triangles, one each side of the brace.
        const d = bw * Math.hypot(a1 - a0, b1 - b0) / Math.min(a1 - a0, b1 - b0) / 2;
        out.push([[a0 + d, b0], [a1, b0], [a1, b1 - d]], [[a0, b0 + d], [a1 - d, b1], [a0, b1]]);
      });
    }
  } else if (kind === 'crack') {
    const [cw, ch] = DRAWN.crack.cell.map((v) => v * k);
    const random = seeded(seed);
    for (let cx = Math.floor(x0 / cw) * cw; cx < x1; cx += cw)
      for (let cy = y0; cy < y1; cy += ch) {
        if (random() < 0.35) continue;
        let p = [cx + random() * cw, cy + random() * ch];
        let angle = random() * Math.PI * 2;
        const steps = 4 + Math.floor(random() * 4);
        for (let s = 0; s < steps; s++) {
          angle += (random() - 0.5) * 1.4;
          const len = (2.5 + random() * 4.5) * k;
          const q = [p[0] + Math.cos(angle) * len, p[1] + Math.sin(angle) * len];
          out.push(band(p, q, w));
          p = q;
        }
      }
  }
  return out;
}

/**
 * The grain of wood: a few long, fine lines along each plank, board or
 * shingle, a third as wide as a joint. Cut a third as deep.
 */
export function grainPolygons(kind: string, [x0, x1]: Span, [y0, y1]: Span, { textureScale, textureJoint: w }: Pick<TextureSettings, 'textureScale' | 'textureJoint'>, seed = 1): Ring[] {
  if (!['planks', 'boards', 'shingle', 'weathered'].includes(kind)) return [];
  const k = textureScale / 100,
    random = seeded(seed * 31 + 5),
    out: Ring[] = [];
  const across = kind === 'boards' || kind === 'weathered';
  const area = (x1 - x0) * (y1 - y0);
  // A few long, fine lines: grain, not scratches.
  const count = Math.min(1500, Math.round(area / ((kind === 'weathered' ? 120 : 260) * k * k)));
  for (let i = 0; i < count; i++) {
    const x = x0 + random() * (x1 - x0),
      y = y0 + random() * (y1 - y0),
      len = (8 + random() * 14) * k;
    out.push(across ? band([x, y], [x + (random() - 0.5) * 0.3, y + len], w / 3) : band([x, y], [x + len, y + (random() - 0.5) * 0.3], w / 3));
  }
  return out;
}

/**
 * The rows of overlapping wood, as cross sections across them (v up the
 * face from yOrigin, w into it, the face at w = 1): each row cut from
 * nothing at its lower edge to the depth set at its top, so the next row
 * stands proud of it.
 */
export function lappedRows(kind: string, [y0, y1]: Span, { textureScale, textureDepth: d }: Pick<TextureSettings, 'textureScale' | 'textureDepth'>, yOrigin = y0) {
  // Called only for the LAPPED kinds.
  const c = DRAWN[kind as 'planks' | 'shingle'].course * (textureScale / 100);
  const out: Ring[] = [];
  for (let row = Math.floor((y0 - yOrigin) / c); yOrigin + row * c < y1; row++) {
    const yb = yOrigin + row * c;
    out.push([
      [yb, 0],
      [yb + c, 0],
      [yb + c, 1 + d],
      [yb, 1],
    ]);
  }
  return out;
}

/** Only the joints between the rows of bricks or blocks, from the floor up. */
export function courseJoints(kind: string, [x0, x1]: Span, [y0, y1]: Span, { textureScale, textureJoint: w }: Pick<TextureSettings, 'textureScale' | 'textureJoint'>) {
  // Called only for bricks and blocks.
  if (kind === 'ashlar') w *= ASHLAR_JOINT;
  const c = DRAWN[kind as 'brick' | 'block' | 'ashlar' | 'glazed' | 'panels'].course * (textureScale / 100);
  const out: Ring[] = [];
  for (let yb = y0 + c; yb < y1; yb += c) out.push(rect(x0 - 1, yb - w / 2, x1 + 1, yb + w / 2));
  return out;
}

const DIRS: Record<string, { U: Vec3; N: Vec3; origin: (W: number, D: number) => Vec3 }> = {
  front: { U: [1, 0, 0], N: [0, 1, 0], origin: (_W, _D) => [0, -1, 0] },
  back: { U: [-1, 0, 0], N: [0, -1, 0], origin: (W, D) => [W, D + 1, 0] },
  left: { U: [0, -1, 0], N: [1, 0, 0], origin: (_W, D) => [-1, D, 0] },
  right: { U: [0, 1, 0], N: [-1, 0, 0], origin: (W, _D) => [W + 1, 0, 0] },
};
const matrix = (X: Vec3, Y: Vec3, Z: Vec3, O: Vec3) => [...X, 0, ...Y, 0, ...Z, 0, ...O, 1] as Mat4;

const MARKS: Readonly<Record<LayerMark, number>> = { face: 0, joint: 1, grain: 2 };
/** A face to cut a pattern or wear into. */
export interface CutFace {
  place: Place;
  x: Span;
  y: Span;
  /** Where the rows start; y[0] unless given. */
  yOrigin?: number;
  seed: number;
  /** It prints standing, not face up. */
  standing?: boolean;
  /** The deepest it may be cut, mm. */
  most: number;
  /** Where it may be cut; anywhere unless given. */
  clip?: FaceClip | null;
  /** Where it may wear, if that is less: wear goes deeper, and keeps further from a mitred end. */
  wornClip?: FaceClip;
  /** Units nearer than this to the top of the face stay whole: a roof thins to nothing at its ridge. */
  topMargin?: number;
  /** The edges of it that wear. */
  edges?: { top?: boolean; start?: boolean; end?: boolean };
  /** Puts a solid drawn on the face (x along it, y up it, z into it, the face at z = 1) where the face is. */
  at: (solid: Manifold) => Manifold;
  below?: number | null;
  /** The texture its marks go by, where that is another (dry stone, drawn as stone). */
  as?: string;
  /** What its marks are listed under, where that is not its place: a patch on a wall. */
  surface?: string;
  /** Its bricks or stones, where they are not the texture's own. */
  units?: readonly Ring[];
  /** It prints face down: all of a pattern to one depth, or what lies a little lower would start in mid-air. */
  level?: boolean;
}
/**
 * What the texture of a face cuts beyond the textures drawn in this file: all
 * of a pattern, and the wear of any texture, each solid marked for the view.
 * Nothing for one of this file's textures without wear.
 */
export function faceCuts(wasm: Wasm, own: Own, kind: string, settings: TextureSettings, face: CutFace): Manifold[] {
  const pattern = patternOf(face.place, kind),
    worn = isWorn(settings);
  if ((!pattern && !worn) || face.most < 0.1) return [];
  const { x, y, seed, clip = null, standing = false } = face,
    d = settings.textureDepth;
  const area: PatternArea = { x, y, yOrigin: face.yOrigin ?? y[0], k: pattern ? drawnAt(pattern, settings.textureScale) : settings.textureScale / 100, joint: settings.textureJoint, depth: d, seed, place: face.place, standing };
  const surface = face.surface ?? (face.place === 'loose' ? 'wall' : face.place);
  const mark = (solid: Manifold, m: LayerMark) => tagged(own, face.at(solid), face.as ?? kind, MARKS[m], surface, face.below ?? null);
  const cuts: Manifold[] = [];
  const relief = pattern?.uneven ? settings.textureRelief ?? 0 : 0,
    deep = d * (face.level ? 1 : pattern?.deep ?? 1) + relief;
  const units = face.units ?? (worn || relief ? pattern ? pattern.units?.(area) ?? [] : unitsOf(kind, face.place, x, y, settings.textureScale, seed, area.yOrigin) : []);
  // Nearer the end of a wall it thins to nothing: whole bricks stay in there.
  const margin = Math.min(face.most, deepest(settings, kind, face.place)) + 0.5;
  let slopes = LAPPED.includes(kind) && face.place !== 'loose';
  if (pattern) {
    const layers = face.level ? levelled(pattern.draw(area)) : pattern.draw(area);
    slopes = layers.some((l) => 'waves' in l);
    for (const c of layerSolids(wasm, own, layers, { x, y, mm: d, most: Math.min(face.most, deep), more: relief, clip })) cuts.push(mark(c.solid, c.mark));
    // Uneven faces, in the same steps as bricks'.
    for (let step = 1; relief > 0 && step <= RELIEF_STEPS; step++) {
      const rings = units.filter((r, i) => Math.floor(chance(seed + 3, i) * (RELIEF_STEPS + 1)) === step && Math.min(...r.map((p) => p[0])) >= x[0] + margin && Math.max(...r.map((p) => p[0])) <= x[1] - margin);
      for (const c of layerSolids(wasm, own, [{ rings, depth: (relief * step) / RELIEF_STEPS, mark: 'face' }], { x, y, mm: 1, most: face.most, clip })) cuts.push(mark(c.solid, c.mark));
    }
  }
  if (worn) {
    const base = pattern ? d + relief : kind === 'plain' ? d : cutDepth(settings, kind);
    // A chip in a sloping row reaches past the deep end of the slope, or it would end in its face.
    const layers = wearLayers({ x, y, wear: settings.wear!, seed, units, k: area.k, joint: settings.textureJoint, depth: base + (slopes ? 0.2 : 0), deepest: Math.max(base, deep), most: face.most, margin, topMargin: face.topMargin ?? 0, cracks: pattern ? pattern.cracks !== false : !UNCRACKED.includes(kind), edges: face.edges ?? {}, standing });
    for (const c of layerSolids(wasm, own, layers, { x, y, mm: 1, most: face.most, clip: face.wornClip ?? clip })) cuts.push(mark(c.solid, c.mark));
  }
  return cuts;
}
/** A pattern's layers all as deep as a joint; without those that only set a tile or a stone a little lower, for a second tone. */
const levelled = (layers: readonly Layer[]): Layer[] => layers.flatMap((l) => ('waves' in l || (l.mark === 'grain' && !l.stand && (l.depth ?? 1) < 1) ? [] : [{ ...l, depth: 1 }]));
/** Sheet and wood: they lose pieces, they do not crack. */
const UNCRACKED: readonly string[] = ['metal', 'panels', 'seam', 'planks', 'boards', 'weathered', 'shingle'];

// A wall of a rectangular storey, or any straight wall: its start, its
// direction along it and inward, and the face 1 mm outside it.
const wallAxes = (wall: string, W?: number, D?: number, frame?: WallFrame | null): { U: Vec3; N: Vec3; O: Vec3 } =>
  frame
    ? { U: [frame.dir[0], frame.dir[1], 0], N: [frame.inward[0], frame.inward[1], 0], O: [frame.a[0] - frame.inward[0], frame.a[1] - frame.inward[1], 0] }
    : // Safe: every caller without a frame is a rectangular storey's (building.ts), looping WALLS and passing its W and D.
      { ...DIRS[wall], O: DIRS[wall].origin(W!, D!) };

/**
 * The joints of a wall as a solid to cut from it: from just outside its
 * face to the depth set, kept clear of the openings in it (keepOut, as
 * rectangles [u0, z0, u1, z1] in the wall's frame) and of the part of the
 * wall that stands in the groove of the base.
 */
export function wallJoints(wasm: Wasm, own: Own, wall: string, { W, D, length, bottom, top: zTop, frame = null, ceil = zTop + 1, below = null, thick, strip = 0, origin = bottom, only, patch = false }: WallGeom, keepOut: readonly KeepOut[], settings: TextureSettings, kind: string): Manifold | null {
  const seed = wallSeed(wall);
  const polys = jointPolygons(kind, [0, length], [bottom, zTop], settings, seed, origin);
  const surface = patch ? 'patch' : 'wall';
  // A pattern, or wear on any texture: cut by faceCuts, below.
  const more = isWorn(settings) || !!patternOf('wall', kind);
  if (!polys.length && !more) return null;
  // The mitred end of a wall thins to nothing at its outside edge: a joint
  // near it would cut a sliver loose. Joints keep away from the ends; only
  // the rows of bricks or blocks run on to the corner, to meet the next wall.
  const depth = cutDepth(settings, kind);
  const end = depth + 0.5;
  // A pattern has none of its own here: an empty outline, not a list of none, which the kernel refuses.
  let section = polys.length ? own(new wasm.CrossSection(polys, 'Positive')) : own(wasm.CrossSection.square([0, 0]));
  section = own(section.intersect(own(new wasm.CrossSection([rect(end, bottom + 0.3, length - end, ceil)], 'Positive'))));
  if (['brick', 'block', 'ashlar', 'glazed', 'panels'].includes(kind)) {
    // Rows that start higher up run on down to the foot.
    const c = (DRAWN[kind as 'brick'].course * settings.textureScale) / 100,
      rows = courseJoints(kind, [0, length], [origin === bottom ? bottom : origin - Math.ceil((origin - bottom) / c) * c, zTop], settings);
    if (rows.length)
      section = own(section.add(own(own(new wasm.CrossSection(rows, 'Positive')).intersect(
        own(new wasm.CrossSection([rect(-1, bottom + 0.3, length + 1, ceil)], 'Positive')),
      ))));
  }
  // Each kept clear: a rectangle [u0, z0, u1, z1], or an outline { poly, grow } (an arch and its frame).
  const clearOf = (e: KeepOut) =>
    Array.isArray(e)
      ? own(new wasm.CrossSection([rect(e[0] - CLEAR, e[1] - CLEAR, e[2] + CLEAR, e[3] + CLEAR)], 'Positive'))
      : own(own(new wasm.CrossSection([e.poly], 'Positive')).offset(CLEAR + (e.grow ?? 0), 'Round', 2, 64));
  const clear = keepOut.length ? own(wasm.CrossSection.union(keepOut.map(clearOf))) : null;
  if (clear) section = own(section.subtract(clear));
  if (only) section = noThin(own, own(section.intersect(only)));
  const { U, N, O } = wallAxes(wall, W, D, frame);
  const place = (solid: Manifold) => own(solid.transform(matrix(U, [0, 0, 1], N, O)));
  const cuts: Manifold[] = [];
  if (!section.isEmpty()) cuts.push(tagged(own, place(own(section.extrude(depth + 1))), kind, 1, surface, below));
  // Uneven faces: the bricks or stones set back by each step, together. Untagged: they are faces, not joints; a patch's are its own.
  const face = (solid: Manifold) => (patch ? tagged(own, solid, kind, 0, surface) : solid);
  const relief = settings.textureRelief ?? 0;
  if (relief > 0) {
    const cells = faceCells(kind, [0, length], [bottom, zTop], settings.textureScale, seed, origin, end);
    for (let step = 1; step <= RELIEF_STEPS; step++) {
      const rings = cells.filter((q) => Math.round(q.back * RELIEF_STEPS) === step).map((q) => q.ring);
      if (!rings.length) continue;
      let set = own(own(new wasm.CrossSection(rings, 'Positive')).intersect(own(new wasm.CrossSection([rect(end, bottom + 0.3, length - end, ceil)], 'Positive'))));
      if (clear) set = own(set.subtract(clear));
      if (only) set = noThin(own, own(set.intersect(only)));
      if (!set.isEmpty()) cuts.push(face(place(own(set.extrude(1 + (relief * step) / RELIEF_STEPS)))));
    }
  }
  // The grain, a third as deep, clear of the ends and the openings like the joints.
  const grain = grainPolygons(kind, [0, length], [bottom, zTop], settings, seed);
  if (grain.length) {
    let g = own(own(new wasm.CrossSection(grain, 'NonZero')).intersect(own(new wasm.CrossSection([rect(end, bottom + 0.3, length - end, ceil)], 'Positive'))));
    if (clear) g = own(g.subtract(clear));
    if (only) g = own(g.intersect(only));
    if (!g.isEmpty()) cuts.push(tagged(own, place(own(g.extrude(1 + settings.textureDepth / 3))), kind, 2, surface, below));
  }
  // Planks: each row slopes into the wall, the rows running on round the corner.
  if (LAPPED.includes(kind)) {
    const rows = lappedRows(kind, [bottom, ceil], settings, origin);
    // Across the rows (v, w), run along the wall (u): turned into the wall's frame.
    const run = own(own(own(new wasm.CrossSection(rows, 'Positive')).extrude(length + 2)).translate([0, 0, -1]));
    const across = own(run.transform(matrix([0, 0, 1], N, U, O)));
    let allowed = own(new wasm.CrossSection([rect(-1, bottom + 0.3, length + 1, ceil)], 'Positive'));
    if (clear) allowed = own(allowed.subtract(clear));
    if (only) allowed = noThin(own, own(allowed.intersect(only)));
    const within = place(own(allowed.extrude(settings.textureDepth + 1)));
    // With the whole wall kept clear nothing is left to cut: an empty cut would empty the wall.
    const planks = own(across.intersect(within));
    if (!planks.isEmpty()) cuts.push(face(planks));
  }
  if (more) {
    const most = roomIn(thick, settings),
      reach = (s: TextureSettings) => Math.min(most, deepest(s, kind)) + 0.5,
      edge = reach({ ...settings, wear: 0 }),
      wornEdge = reach(settings);
    const within = (a: number, b: number) => {
      let all = own(new wasm.CrossSection([rect(a, strip ? bottom + strip : bottom - UNDER, b, ceil)], 'Positive'));
      if (only) all = noThin(own, own(all.intersect(only)));
      return clear ? own(all.subtract(clear)) : all;
    };
    const corner = within(-1, length + 1),
      inner = (e: number) => (length > 2 * e ? within(e, length - e) : own(wasm.CrossSection.square([0, 0])));
    cuts.push(...faceCuts(wasm, own, kind, settings, { place: 'wall', x: [0, length], y: [bottom, zTop], yOrigin: origin, seed, most, surface, clip: { inner: inner(edge), corner }, wornClip: { inner: inner(wornEdge), corner }, edges: { top: ceil >= zTop && below === null }, at: place, below }));
  }
  if (!cuts.length) return null;
  return cuts.length > 1 ? own(wasm.Manifold.union(cuts)) : cuts[0];
}
const WALLS_SEED: Readonly<Record<string, number>> = { front: 11, back: 23, left: 37, right: 53 };
// Any other wall (a section's, a footprint edge): a seed from its name, the same every time.
export const wallSeed = (wall: string) => WALLS_SEED[wall] ?? [...String(wall)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** A sloped roof panel's frame: rising along dir at slope t from the eave line, its top on z = topAt(x, y). */
export interface RoofFrame {
  dir: Vec2;
  t: number;
  eave: Vec2;
  topAt: (x: number, y: number) => number;
  bounds: Box;
  /** How thick the panel is, square to its top (WallGeom's thick). */
  thick?: number;
}

/**
 * The joints of a sloped roof panel, cut into its top: the panel rises
 * along dir at slope t, its top face lies on z = topAt(x, y). The pattern
 * starts at the eave line (x0, y0) and runs up the slope.
 */
export function roofJoints(wasm: Wasm, own: Own, _panel: Manifold, { dir: [dx, dy], t, eave: [ex, ey], topAt, bounds, thick }: RoofFrame, settings: TextureSettings, kind: string): Manifold | null {
  const cos = 1 / Math.hypot(1, t);
  const S: Vec3 = [dx * cos, dy * cos, t * cos],
    A: Vec3 = [-dy, dx, 0],
    Nin: Vec3 = [dx * t * cos, dy * t * cos, -cos];
  const O: Vec3 = [ex - Nin[0], ey - Nin[1], topAt(ex, ey) - Nin[2]];
  // The panel's corners in the pattern's frame, to know how far to draw it.
  const along: number[] = [],
    up: number[] = [];
  for (const x of [bounds.min[0], bounds.max[0]])
    for (const y of [bounds.min[1], bounds.max[1]])
      for (const z of [bounds.min[2], bounds.max[2]]) {
        const d = [x - O[0], y - O[1], z - O[2]];
        along.push(d[0] * A[0] + d[1] * A[1] + d[2] * A[2]);
        up.push(d[0] * S[0] + d[1] * S[1] + d[2] * S[2]);
      }
  // Corrugations run down the slope, tiles across it.
  const polys = jointPolygons(
    kind,
    [Math.min(...along) - 2, Math.max(...along) + 2],
    [Math.min(...up) - 2, Math.max(...up) + 2],
    settings,
    1,
    0,
  );
  const alongR: Span = [Math.min(...along) - 2, Math.max(...along) + 2],
    upR: Span = [Math.min(...up) - 2, Math.max(...up) + 2];
  const cuts: Manifold[] = [];
  if (polys.length) cuts.push(tagged(own, own(own(own(new wasm.CrossSection(polys, 'Positive')).extrude(settings.textureDepth + 1)).transform(matrix(A, S, Nin, O))), kind, 1, 'roof'));
  const grain = grainPolygons(kind === 'shingle' ? 'boards' : kind, alongR, upR, settings, 3);
  if (grain.length) cuts.push(tagged(own, own(own(own(new wasm.CrossSection(grain, 'NonZero')).extrude(1 + settings.textureDepth / 3)).transform(matrix(A, S, Nin, O))), kind, 2, 'roof'));
  // Shingles: each row slopes into the roof from its lower edge, so the row
  // above lies proud of it, its lower edge facing down the slope.
  if (LAPPED.includes(kind)) {
    const rows = lappedRows(kind, upR, settings, 0);
    const run = own(own(own(new wasm.CrossSection(rows, 'Positive')).extrude(alongR[1] - alongR[0])).translate([0, 0, alongR[0]]));
    cuts.push(own(run.transform(matrix(S, Nin, A, O))));
  }
  cuts.push(...faceCuts(wasm, own, kind, settings, { place: 'roof', x: alongR, y: upR, yOrigin: 0, seed: 1, most: roomIn(thick, settings), topMargin: 2 + 0.8 + deepest(settings, kind, 'roof') * t, at: (solid) => own(solid.transform(matrix(A, S, Nin, O))) }));
  if (!cuts.length) return null;
  return cuts.length > 1 ? own(wasm.Manifold.union(cuts)) : cuts[0];
}

/** The tiles, slates or shingles of a sloped roof, each an outline in the frame its joints are drawn in; none for sheet, felt or thatch. */
export function roofUnits(settings: TextureSettings, kind: string, x: Span, y: Span): Ring[] {
  const pattern = patternOf('roof', kind);
  if (!pattern) return unitsOf(kind, 'roof', x, y, settings.textureScale, 1, 0);
  return pattern.units?.({ x, y, yOrigin: 0, k: drawnAt(pattern, settings.textureScale), joint: settings.textureJoint, depth: settings.textureDepth, seed: 1, place: 'roof', standing: false }) ?? [];
}

/**
 * Floors: joints cut into the top of the base inside the walls, and into
 * the top of each floor between storeys. One texture for all the floors of
 * a building. Sizes as drawn at 1:32, scaled with the walls' texture.
 */
export const FLOOR_TEXTURES = Object.freeze<[string, string][]>([
  ['plain', 'Plain'],
  ['tiles', 'Square tiles'],
  ['boards', 'Floorboards'],
  ['flags', 'Flagstones'],
  ['slabs', 'Concrete slabs'],
  ['brick', 'Brick paving'],
  ...patternMenu('floor'),
]);
export const FLOOR_DRAWN = Object.freeze({
  tiles: { size: 8 }, // 25 cm tiles
  slabs: { size: 20 }, // 60 cm slabs
  boards: { course: 5, length: [30, 70] }, // boards 5 mm wide, their ends 30 to 70 mm apart
  flags: { course: [8, 11, 14], length: [10, 22] },
});
export const FLOOR_CLEAR = 1.5; // the joints keep this far inside the walls' groove
export const isFloorTexture = (t: unknown): t is string => FLOOR_TEXTURES.some(([id]) => id === t);
/** Checks a building's floor texture: plain when it has none. */
export function checkFloor(t: unknown = 'plain') {
  if (!isFloorTexture(t)) throw Error('Choose a floor texture from the list.');
  return t;
}
// Rows across y of a height or one of several, each with where its boards or flags meet along x, the ends staggered.
function* floorRows(kind: 'boards' | 'flags', [x0, x1]: Span, [y0, y1]: Span, k: number, seed: number) {
  const courses: readonly number[] = [FLOOR_DRAWN[kind].course].flat(),
    [lo, hi] = FLOOR_DRAWN[kind].length;
  let yb = Math.floor(y0 / 100) * 100,
    row = 0;
  while (yb < y1) {
    const random = seeded(seed * 6151 + row * 92821 + 3);
    const c = courses[Math.floor(random() * courses.length)] * k;
    if (yb + c > y0) {
      const ends: number[] = [];
      for (let x = x0 - random() * hi * k; x < x1; x += (lo + random() * (hi - lo)) * k) ends.push(x);
      yield { yb, c, ends };
    }
    yb += c;
    row++;
  }
}
// The joints of those rows.
function rowsOf(kind: 'boards' | 'flags', [x0, x1]: Span, [y0, y1]: Span, k: number, w: number, seed: number) {
  const out: Ring[] = [];
  for (const { yb, c, ends } of floorRows(kind, [x0, x1], [y0, y1], k, seed)) {
    if (yb > y0) out.push(rect(x0 - 1, yb - w / 2, x1 + 1, yb + w / 2));
    for (const x of ends) if (x > x0) out.push(rect(x - w / 2, Math.max(yb, y0), x + w / 2, Math.min(yb + c, y1)));
  }
  return out;
}
/** The joints of a floor over a region of the plan, as polygons in x, y. */
export function floorPolygons(kind: string, [x0, x1]: Span, [y0, y1]: Span, { textureScale, textureJoint: w }: Pick<TextureSettings, 'textureScale' | 'textureJoint'>, seed = 1): Ring[] {
  const k = textureScale / 100;
  if (kind === 'tiles' || kind === 'slabs') {
    const s = FLOOR_DRAWN[kind].size * k,
      out: Ring[] = [];
    for (let x = Math.ceil(x0 / s) * s; x < x1; x += s) out.push(rect(x - w / 2, y0 - 1, x + w / 2, y1 + 1));
    for (let y = Math.ceil(y0 / s) * s; y < y1; y += s) out.push(rect(x0 - 1, y - w / 2, x1 + 1, y + w / 2));
    return out;
  }
  if (kind === 'boards' || kind === 'flags') return rowsOf(kind, [x0, x1], [y0, y1], k, w, seed);
  if (kind === 'brick') return jointPolygons('brick', [x0, x1], [y0, y1], { textureScale, textureJoint: w }, seed, Math.floor(y0 / 100) * 100);
  return [];
}
/**
 * A part with a textured floor: its top inside `area` (a CrossSection of
 * the plan where nothing stands on it), at height zTop, keeps an id of its
 * own, so the view can colour the floor apart from the rest of the part;
 * the joints are cut into it, and floorboards get a grain. Returns the
 * solid as it is when the floor is plain or there is no room. `thick`: the
 * floor's own thickness, where the solid reaches lower than its underside;
 * `keep`: where it is thinner still, so a pattern and wear leave it alone.
 */
export function floorFinish(wasm: Wasm, own: Own, solid: Manifold, area: CrossSection, zTop: number, settings: TextureSettings, kind: string, seed = 1, { thick, keep = [], level = false }: { thick?: number; keep?: readonly WallRect[]; level?: boolean } = {}) {
  if (!kind || kind === 'plain') return solid;
  const inside = own(area.offset(-FLOOR_CLEAR, 'Miter', 2));
  if (inside.isEmpty()) return solid;
  const d = settings.textureDepth;
  // A pattern or wear goes deeper than a joint only as far as the floor is thick.
  const more = isWorn(settings) || !!patternOf('floor', kind),
    most = more ? Math.min(2.5, roomIn(thick ?? zTop - solid.boundingBox().min[2], settings)) : d;
  // The floor's top, a skin a little deeper than its joints, given its own id.
  const s = (more ? Math.max(d, Math.min(most, deepest(settings, kind, 'floor'))) : d) + 0.3;
  const skin = own(own(inside.extrude(s)).translate([0, 0, zTop - s]));
  const top = own(solid.intersect(skin));
  if (top.isEmpty()) return solid;
  let out = own(own(solid.subtract(skin)).add(tagged(own, top, kind, 0, 'floor')));
  const { min, max } = inside.bounds();
  const cuts: Manifold[] = [];
  const polys = floorPolygons(kind, [min[0], max[0]], [min[1], max[1]], settings, seed);
  if (polys.length) {
    const joints = own(own(new wasm.CrossSection(polys, 'Positive')).intersect(inside));
    if (!joints.isEmpty()) cuts.push(tagged(own, own(own(joints.extrude(d + 1)).translate([0, 0, zTop - d])), kind, 1, 'floor'));
  }
  if (kind === 'boards') {
    const grain = own(own(new wasm.CrossSection(grainPolygons('planks', [min[0], max[0]], [min[1], max[1]], settings, seed), 'NonZero')).intersect(inside));
    if (!grain.isEmpty()) cuts.push(tagged(own, own(own(grain.extrude(d / 3 + 1)).translate([0, 0, zTop - d / 3])), kind, 2, 'floor'));
  }
  const room = more && keep.length ? own(inside.subtract(own(new wasm.CrossSection(keep.map(([x0, y0, x1, y1]) => rect(x0 - WORN_BEHIND, y0 - WORN_BEHIND, x1 + WORN_BEHIND, y1 + WORN_BEHIND)), 'Positive')))) : inside;
  cuts.push(...faceCuts(wasm, own, kind, settings, { place: 'floor', x: [min[0], max[0]], y: [min[1], max[1]], seed, most, level, clip: { inner: room, corner: room }, at: (q) => own(q.transform(matrix([1, 0, 0], [0, 1, 0], [0, 0, -1], [0, 0, zTop + 1]))) }));
  // The layers of a pattern lie over each other: cut one by one they take half the time of uniting them first.
  if (more) for (const c of cuts) out = own(out.subtract(c));
  else if (cuts.length) out = own(out.subtract(cuts.length > 1 ? own(wasm.Manifold.union(cuts)) : cuts[0]));
  return out;
}

/**
 * A wall finish: the storey's texture, a different one on any wall, and a
 * band of another texture along the foot of the walls (brick below, boards
 * above). Shared by ordinary storeys, connected sections and shaped
 * footprints; walls are named by their own ids.
 */
export const FINISH_DEFAULTS = Object.freeze({ wallTexture: 'plain', wallTextures: Object.freeze({}), lowerTexture: 'none', lowerHeight: 20 });
export const LOWER = Object.freeze({ least: LEAST, above: LEAST }); // the band's height, and wall kept above it
/** The texture of one wall. */
export const textureOf = (s: Finish, wall: string) => s.wallTextures?.[wall] ?? s.wallTexture;
/** Whether any wall of it has joints cut. */
export const isTextured = (s: Finish) => [s.wallTexture, ...Object.values(s.wallTextures ?? {}), s.lowerTexture ?? 'none', ...(s.patches ?? []).map((p) => p.texture)].some((t) => t !== 'plain' && t !== 'none');
/** Whether anything is cut into its walls: a texture, or wear, which shows on a smooth wall too. */
export const isCut = (s: Finish, settings: TextureSettings) => isWorn(settings) || isTextured(s);
/** Where the upper texture's rows begin, above the band. */
export const bandTop = (s: Finish, floor: number) => floor + ((s.lowerTexture ?? 'none') === 'none' ? 0 : s.lowerHeight);
const isTexture = (t: unknown): t is string => WALL_TEXTURES.some(([id]) => id === t);
/** Checks a finish; walls are the ids its walls go by. Returns it with only the walls it has. */
// any: a finish from saved building settings, checked here
export function checkFinish(s: any, walls: readonly string[], height: number, where = ''): Finish & { wallTextures: Record<string, string>; lowerTexture: string } {
  if (!isTexture(s.wallTexture)) throw Error('Choose a wall texture from the list' + where + '.');
  const per = s.wallTextures ?? {};
  if (!per || typeof per !== 'object' || Array.isArray(per)) throw Error('Choose a texture for each wall' + where + ' from the list.');
  const own: Record<string, string> = {};
  for (const [w, t] of Object.entries(per)) {
    if (!isTexture(t)) throw Error('Choose a texture for the ' + w + ' wall' + where + ' from the list.');
    // A wall that is gone (a shape with fewer sides) keeps no texture of its own.
    if (walls.includes(w) && t !== s.wallTexture) own[w] = t;
  }
  const lower = s.lowerTexture ?? 'none';
  if (lower !== 'none' && !isTexture(lower)) throw Error('Choose a texture for the lower walls' + where + ' from the list.');
  const h = s.lowerHeight ?? FINISH_DEFAULTS.lowerHeight;
  if (lower !== 'none' && (!Number.isFinite(h) || h < LOWER.least || h > height - LOWER.above))
    throw Error('The lower walls' + where + ' reach ' + LOWER.least + ' to ' + Math.max(LOWER.least, height - LOWER.above) + ' mm up.');
  return { wallTexture: s.wallTexture, wallTextures: own, lowerTexture: lower, lowerHeight: h };
}
/** Checks the patches of a storey: each inside its wall, clear of the others. `size` gives a wall's length. */
// any: the patches as saved, checked here.
export function checkPatches(list: any, walls: readonly string[], size: (wall: string) => number, height: number, least: number, mostStrip: number, where = ''): WallPatch[] {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > PATCHES.most) throw Error('A storey has at most ' + PATCHES.most + ' patches' + where + '.');
  const mm = (v: number) => String(Math.round(v * 10) / 10),
    // A size rounded when the scale changed still fits.
    slack = 0.03;
  const out: WallPatch[] = [];
  list.forEach((p, i) => {
    const name = 'Patch ' + (i + 1) + where;
    if (!p || typeof p !== 'object' || Object.keys(p).some((k) => !(PATCH_KEYS as readonly string[]).includes(k))) throw Error(name + ' has a setting this version does not know.');
    if (!walls.includes(p.wall)) throw Error(name + ': choose the front, back, left or right wall.');
    if (!isTexture(p.texture)) throw Error(name + ': choose a material from the list.');
    const { start, end, from, to, strip = 0 } = p,
      L = size(p.wall);
    if (![start, end, from, to].every(Number.isFinite)) throw Error(name + ' has a start and an end along the wall, and a foot and a top.');
    if (start < 0 || end > L + slack) throw Error(name + ' reaches past the end of the ' + p.wall + ' wall: keep it from 0 to ' + mm(L) + ' mm.');
    if (from < 0 || to > height + slack) throw Error(name + ' is higher than its wall: keep it from 0 to ' + mm(height) + ' mm above the floor.');
    if (end <= start) throw Error(name + ' ends before it starts: make its end larger than ' + mm(start) + ' mm.');
    if (to <= from) throw Error(name + ' has its top under its foot: make its top larger than ' + mm(from) + ' mm.');
    if (end - start < least - slack || to - from < least - slack) throw Error(name + ' is at least ' + least + ' mm wide and high.');
    if (!Number.isFinite(strip) || strip < 0 || strip > mostStrip) throw Error(name + ': the strip round it is 0 to ' + mostStrip + ' mm wide.');
    const over = out.findIndex((q) => q.wall === p.wall && start < q.end - slack && end > q.start + slack && from < q.to - slack && to > q.from + slack);
    if (over >= 0) throw Error(name + ' lies over patch ' + (over + 1) + ' on the ' + p.wall + ' wall: move one of them, or end it where the other starts.');
    out.push({ wall: p.wall, texture: p.texture, start, end, from, to, ...(strip > 0 && { strip }) });
  });
  return out;
}
const patchesOn = (s: Finish, wall: string) => (s.patches ?? []).filter((p) => p.wall === wall);
/** The patches of a wall with their boxes in its frame, for what else looks at its bricks. */
export const patchBoxes = (s: Finish & { height: number }, wall: string, length: number, bottom: number, top: number) => patchesOn(s, wall).map((p) => ({ texture: p.texture, box: patchBox(p, { length, bottom, height: s.height, top }), ...patchRows(p, s, bottom) }));
/**
 * A wall with the face of each of its patches under an id of its own, so the
 * view gives it its material's colour, and a wide strip round it the trim's.
 * The wall keeps its shape.
 */
export function patchFaces(wasm: Wasm, own: Own, wall: string, solid: Manifold, { W, D, length, bottom, top, frame = null }: WallGeom, s: Finish & { height: number }): Manifold {
  const patches = patchesOn(s, wall);
  if (!patches.length) return solid;
  const w = { length, bottom, height: s.height, top },
    { U, N, O } = wallAxes(wall, W, D, frame),
    { strips } = patchRegions(wasm, own, patches, w);
  const lay = (area: CrossSection, kind: string, mark: number, surface: string) => {
    const skin = own(own(area.extrude(1 + PATCH_SKIN)).transform(matrix(U, [0, 0, 1], N, O))),
      on = own(solid.intersect(skin));
    if (!on.isEmpty()) solid = own(own(solid.subtract(skin)).add(tagged(own, on, kind, mark, surface)));
  };
  for (const p of patches) {
    const [u0, z0, u1, z1] = patchBox(p, w);
    lay(own(new wasm.CrossSection([rect(u0, z0, u1, z1)], 'Positive')), p.texture, 0, 'patch');
  }
  if (strips && !strips.isEmpty()) lay(strips, 'trim', TRIM_MARK, 'wall');
  return solid;
}
const PATCH_SKIN = 0.3;
/** Textures whose rows run on alike whatever height they are drawn from: a patch of the wall's own runs on over the band in line with it. */
const RUNS_ON: readonly string[] = ['brick', 'block', 'ashlar', 'glazed', 'panels', 'planks'];
/** Where a patch is drawn from and its rows start: with the wall's over the band, else at the floor. */
function patchRows(p: WallPatch, s: Finish, floor: number): { bottom: number; origin: number } {
  const split = bandTop(s, floor),
    bottom = p.from > split - floor - 1e-6 ? split : floor;
  return { bottom, origin: p.texture === textureOf(s, p.wall) && RUNS_ON.includes(p.texture) ? split : bottom };
}
/**
 * The joints of one wall with its finish, as one solid to cut, or null.
 * Between the band and the texture above it a strip 0.6 mm high stays smooth,
 * and as wide a line round each patch.
 */
export function finishJoints(wasm: Wasm, own: Own, wall: string, geom: WallGeom, keepOut: readonly KeepOut[], settings: TextureSettings, s: Finish & { height?: number }) {
  const main = textureOf(s, wall),
    lower = s.lowerTexture ?? 'none',
    cuts: Manifold[] = [];
  const add = (g: WallGeom, kind: string) => {
    if (kind === 'none' || (kind === 'plain' && !isWorn(settings))) return;
    const j = wallJoints(wasm, own, wall, g, keepOut, settings, kind);
    if (j) cuts.push(j);
  };
  const patches = patchesOn(s, wall),
    // A finish with patches is a storey's: it has a height.
    parts = patches.length ? patchRegions(wasm, own, patches, { length: geom.length, bottom: geom.bottom, height: s.height!, top: geom.top }) : null,
    rest = parts && { only: parts.rest };
  if (lower === 'none') add({ ...geom, ...rest }, main);
  else {
    const split = geom.bottom + s.lowerHeight;
    add({ ...geom, top: split, ceil: split - 0.3, below: split, ...rest }, lower);
    add({ ...geom, bottom: split, strip: 0.3, ...rest }, main);
  }
  // Drawn over the whole wall and kept to its own part of it: the rows of a patch are in line with those beside it.
  patches.forEach((p, i) => add({ ...geom, ...patchRows(p, s, geom.bottom), only: parts!.of[i], patch: true }, p.texture));
  if (!cuts.length) return null;
  return cuts.length > 1 ? own(wasm.Manifold.union(cuts)) : cuts[0];
}
