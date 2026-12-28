// Road surface textures: a repeatable tile of stones laid over the road, with
// the joints between the stones cut into the surface.
//
// The tile is laid in road coordinates: along the centre line and across the
// road. So it bends with a corner, and every copy of a piece is the same
// print. The stones keep their drawn shape; the joint has a width of its own,
// because a joint scaled down with small stones would be too thin to print.
import type { CrossSection, Manifold, Vec2 } from '../types.ts';
import type { SolidWorkshop } from './solids.ts';
import cobbles from '../textures/cobbles.js';
import { PAVING, type RoadTexture } from '../textures/paving.ts';

export type { RoadTexture };
/** The stones laid over a road: each one's outline in the frame of the piece, and how far to grow it for the joint that was set. */
export interface LaidStones {
  loops: { ring: Vec2[]; box: [number, number, number, number] }[];
  grow: number;
  /** The size of a stone, mm. */
  stone: number;
}
/** A piece's road texture settings. */
export interface TextureSettings {
  roadTexture: string;
  textureSize: string;
  textureScale: number;
  textureJoint: number;
  textureDepth: number;
  textureFit: string;
}
/** A piece's settings, as the texture reads its own from them: typed, or not yet checked. */
export type TextureInput = Partial<TextureSettings> | { readonly [key: string]: unknown };
/** What of a piece's settings the texture checks read besides its own. */
export type TexturePiece = TextureInput & { hollow?: boolean; deck: number; height: number; special?: unknown; kind?: string };
/** A finished part as cutRoadTexture reads it: its outline, its stones, and what the joints keep clear of. */
export interface TexturedPart {
  section: CrossSection;
  textureStones?: LaidStones | null;
  laneKeepout?: CrossSection | null;
  paintSections?: { section: CrossSection }[];
  grooveSections?: CrossSection[];
  drawKeyGuards?: Manifold[];
}

export const ROAD_TEXTURES = Object.freeze(Object.fromEntries([cobbles as RoadTexture, ...PAVING].map((t) => [t.id, t])));
export const TEXTURE_CHOICES = Object.freeze([
  ['none', 'None'],
  ...Object.values(ROAD_TEXTURES).map((texture) => [texture.id, texture.name]),
]);
// Stone sizes: as drawn, for a model scale, or a percentage of your own.
export const TEXTURE_SIZES = Object.freeze([
  ['full', 'As drawn'],
  ['24', 'Scale 1:24'],
  ['32', 'Scale 1:32'],
  ['43', 'Scale 1:43'],
  ['64', 'Scale 1:64'],
  ['custom', 'Custom'],
]);
export const TEXTURE_FITS = Object.freeze([
  ['fixed', 'Same size everywhere'],
  ['piece', 'Fit to each piece'],
]);
export const TEXTURE_DEFAULTS = Object.freeze({
  roadTexture: 'none',
  textureSize: '32',
  textureScale: 100,
  textureJoint: 0.6,
  textureDepth: 0.5,
  textureFit: 'fixed',
});
export const TEXTURE_KEYS = Object.freeze(Object.keys(TEXTURE_DEFAULTS) as (keyof TextureSettings)[]);
export const TEXTURE_LIMITS = Object.freeze({
  textureScale: [5, 500],
  textureJoint: [0.3, 5],
  textureDepth: [0.1, 3],
});
// A corner of a stone that lies less than this off a straight line, in print, is left out.
const UNSEEN = 0.08;
// Material left under a joint, and road left between a joint and a slot or braid.
const ROOF = 0.2,
  SLOT_MARGIN = 0.8,
  PAINT_MARGIN = 0.3,
  LAP = 0.01; // how far two patches of joints overlap

export function textureSettings(p: TextureInput) {
  return Object.fromEntries(TEXTURE_KEYS.map((key) => [key, p[key] ?? TEXTURE_DEFAULTS[key]])) as unknown as TextureSettings;
}
export const hasRoadTexture = (p: TextureInput) => (p.roadTexture ?? 'none') !== 'none';
// The pieces a texture can be laid on: plain straights and corners.
export const takesRoadTexture = (p: { special?: unknown; kind?: unknown }) => !p.special && (p.kind === 'straight' || p.kind === 'curve');

/** How large the stones are, as a factor of the drawn tile. */
export function textureScale(p: TextureInput) {
  const s = textureSettings(p),
    texture = ROAD_TEXTURES[s.roadTexture];
  if (s.textureSize === 'full') return 1;
  if (s.textureSize === 'custom') return s.textureScale / 100;
  return texture.real / Number(s.textureSize) / texture.stone;
}
/** The size of a stone on the road, in mm, for the hints. */
export function textureStoneSize(p: TextureInput) {
  return ROAD_TEXTURES[textureSettings(p).roadTexture].stone * textureScale(p);
}

/** What the stones are called: 'Stones', 'Bricks', 'Boards'. */
export const textureUnit = (p: TextureInput) => ROAD_TEXTURES[textureSettings(p).roadTexture]?.unit ?? 'Stones';

// The points of a line without those that lie within `near` of it.
function straighter(line: Vec2[], near: number): Vec2[] {
  const a = line[0],
    b = line[line.length - 1],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let most = 0,
    at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const [x, y] = line[i],
      off = l < 1e-9 ? Math.hypot(x - a[0], y - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / l;
    if (off > most) [most, at] = [off, i];
  }
  return most <= near ? [a, b] : [...straighter(line.slice(0, at + 1), near).slice(0, -1), ...straighter(line.slice(at), near)];
}
/** A stone with fewer corners: what is left out is too small to see in the print. */
export function lighter(ring: Vec2[], near = UNSEEN): Vec2[] {
  if (ring.length < 5) return ring;
  let far = 0,
    at = 0;
  ring.forEach(([x, y], i) => {
    const d = Math.hypot(x - ring[0][0], y - ring[0][1]);
    if (d > far) [far, at] = [d, i];
  });
  const out = [...straighter(ring.slice(0, at + 1), near).slice(0, -1), ...straighter([...ring.slice(at), ring[0]], near).slice(0, -1)];
  return out.length < 3 ? ring : out;
}

const fmt = (value: number) => String(Number(value.toFixed(2)));

export function validateRoadTexture(p: TexturePiece) {
  const s = textureSettings(p);
  if (s.roadTexture === 'none') return;
  if (!ROAD_TEXTURES[s.roadTexture]) throw Error('Choose a road surface texture from the list.');
  if (!TEXTURE_SIZES.some(([id]) => id === s.textureSize))
    throw Error('Choose a size for the road surface texture.');
  if (!TEXTURE_FITS.some(([id]) => id === s.textureFit))
    throw Error('Choose Same size everywhere or Fit to each piece for the road surface texture.');
  for (const [key, name, unit] of [
    ['textureScale', 'The texture size', ' %'],
    ['textureJoint', 'The joint width', ' mm'],
    ['textureDepth', 'The joint depth', ' mm'],
  ] as [keyof typeof TEXTURE_LIMITS, string, string][]) {
    const [low, high] = TEXTURE_LIMITS[key];
    if (key === 'textureScale' && s.textureSize !== 'custom') continue;
    if (!Number.isFinite(s[key]) || s[key] < low || s[key] > high)
      throw Error(name + ' must be between ' + low + ' and ' + high + unit + '.');
  }
  if (!takesRoadTexture(p))
    throw Error('A road surface texture is for plain straights and corners. Set Road surface texture to None for this piece.');
  const stone = textureStoneSize(p);
  if (s.textureJoint > 0.45 * stone)
    throw Error(
      'The ' + textureUnit(p).toLowerCase() + ' are ' + fmt(stone) + ' mm across at this size, too small for a ' + fmt(s.textureJoint) +
        ' mm joint. Use a joint of at most ' + fmt(Math.floor(45 * stone) / 100) + ' mm, or a larger size.',
    );
  const room = (p.hollow ? p.deck : p.height) - ROOF;
  if (s.textureDepth > room + 1e-9)
    throw Error(
      'A joint ' + fmt(s.textureDepth) + ' mm deep leaves less than ' + ROOF + ' mm of road under it. Set the joint depth to ' +
        fmt(Math.floor(room * 100) / 100) + ' mm or less' + (p.hollow ? ', or use a thicker deck.' : '.'),
    );
}

/**
 * How the tile is laid along a road of this length: how many times it
 * repeats, and how long one repeat is. Fitted, a whole number of repeats
 * takes up the length, so the joints line up from piece to piece.
 */
export function textureRepeat(p: TextureInput, length: number): { period: number; along: number; stretch: number; count?: number } {
  const texture = ROAD_TEXTURES[textureSettings(p).roadTexture];
  const period = texture.size * textureScale(p);
  if (textureSettings(p).textureFit !== 'piece') return { period, along: period, stretch: 1 };
  const count = Math.max(1, Math.round(length / period));
  return { period, along: length / count, stretch: length / count / period, count };
}

/**
 * The stones over a whole road, in the frame of the piece. path.point(t, v) places a point at t along the centre line and v
 * across; length is the length of that centre line and width the road width.
 */
export function roadStones(p: TextureInput, path: { point(t: number, v: number): Vec2 }, length: number, width: number): LaidStones | null {
  const s = textureSettings(p),
    texture = ROAD_TEXTURES[s.roadTexture];
  const scale = textureScale(p),
    { period, along, stretch } = textureRepeat(p, length);
  const half = width / 2,
    reach = texture.stone * scale * 2;
  const loops: LaidStones['loops'] = [];
  const first = -1,
    last = Math.ceil(length / along);
  const rows = Math.ceil((half + reach) / period);
  for (const stone of texture.stones) {
    // The stone in tile coordinates, scaled; its box decides where it is needed.
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < stone.length; k += 2) {
      x0 = Math.min(x0, stone[k]); x1 = Math.max(x1, stone[k]);
      y0 = Math.min(y0, stone[k + 1]); y1 = Math.max(y1, stone[k + 1]);
    }
    for (let i = first; i <= last; i++) {
      const u0 = (i * texture.size + x0) * scale * stretch,
        u1 = (i * texture.size + x1) * scale * stretch;
      if (u1 < -0.5 || u0 > length + 0.5) continue;
      for (let j = -rows; j < rows; j++) {
        const v0 = (j * texture.size + y0) * scale,
          v1 = (j * texture.size + y1) * scale;
        if (v1 < -half - 0.5 || v0 > half + 0.5) continue;
        let loop: Vec2[] = [];
        for (let k = 0; k < stone.length; k += 2) {
          const u = (i * texture.size + stone[k]) * scale * stretch,
            v = (j * texture.size + stone[k + 1]) * scale;
          loop.push(path.point(u / length, v));
        }
        loop = lighter(loop);
        // Laid on the road a stone may come out mirrored: wind it one way.
        let area = 0;
        for (let k = 0; k < loop.length; k++) {
          const a = loop[k], b = loop[(k + 1) % loop.length];
          area += a[0] * b[1] - b[0] * a[1];
        }
        if (area < 0) loop.reverse();
        const xs = loop.map((q) => q[0]),
          ys = loop.map((q) => q[1]);
        loops.push({ ring: loop, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
      }
    }
  }
  if (!loops.length) return null;
  // The stones are drawn a joint apart at their own scale. Grow or shrink
  // them so that the joint between two stones is the width that was set.
  return { loops, grow: (texture.joint * scale - s.textureJoint) / 2, stone: texture.stone * scale };
}

/**
 * Cut the joints of a texture into one finished part. Joints keep clear of
 * the guide slots and braid, of painted lines and their grooves, and of
 * everything that lies under the surface: over a connector pocket the road
 * stays plain rather than being cut through.
 */
export function cutRoadTexture(work: SolidWorkshop, part: TexturedPart, result: { solid: Manifold; textureJoints?: number }, p: TextureInput & { height: number }) {
  if (!part.textureStones) return;
  const { textureDepth: depth } = textureSettings(p);
  const top = p.height;
  const surface = work.own(result.solid.slice(top - 0.0001));
  // Solid all the way down to the roof under the joint.
  const backed = work.own(result.solid.slice(top - depth - ROOF + 0.0005));
  let open = work.own(work.own(part.section.intersect(surface)).intersect(backed));
  const keep: CrossSection[] = [];
  if (part.laneKeepout) keep.push(work.own(part.laneKeepout.offset(SLOT_MARGIN, 'Round', 2, 24)));
  for (const { section } of part.paintSections ?? []) keep.push(work.own(section.offset(PAINT_MARGIN, 'Miter', 2)));
  for (const section of part.grooveSections ?? []) keep.push(work.own(section.offset(PAINT_MARGIN, 'Miter', 2)));
  for (const guard of part.drawKeyGuards ?? []) keep.push(work.own(guard.project()));
  if (keep.length) open = work.own(open.subtract(work.own(work.wasm.CrossSection.union(keep))));
  if (open.isEmpty()) return;
  // The joints of a whole road are one net with thousands of holes, slow to
  // make a solid of. In patches of a few dozen stones it takes a fraction of
  // the time. The patches overlap a hair, so nothing is left between them.
  const { loops, grow, stone } = part.textureStones;
  const { min, max } = open.bounds();
  const across = Math.max(1, Math.round((max[0] - min[0]) / Math.max(25, 8 * stone))),
    up = Math.max(1, Math.round((max[1] - min[1]) / Math.max(25, 8 * stone))),
    w = (max[0] - min[0]) / across,
    h = (max[1] - min[1]) / up;
  const cuts: Manifold[] = [];
  let area = 0;
  for (let i = 0; i < across; i++)
    for (let j = 0; j < up; j++) {
      const x0 = min[0] + i * w,
        y0 = min[1] + j * h,
        square = (more: number): Vec2[] => [[x0 - more, y0 - more], [x0 + w + more, y0 - more], [x0 + w + more, y0 + h + more], [x0 - more, y0 + h + more]];
      const here = work.own(open.intersect(work.own(new work.wasm.CrossSection([square(LAP)], 'Positive'))));
      if (here.isEmpty()) continue;
      const reach = Math.max(0, 2 * grow) + 1,
        near = loops.filter(({ box }) => box[0] < x0 + w + reach && box[2] > x0 - reach && box[1] < y0 + h + reach && box[3] > y0 - reach).map((l) => l.ring);
      let joints = here;
      if (near.length) {
        const drawn = work.own(new work.wasm.CrossSection(near, 'Positive'));
        joints = work.own(here.subtract(Math.abs(grow) < 1e-6 ? drawn : work.own(drawn.offset(grow, 'Miter', 2))));
      }
      if (joints.isEmpty()) continue;
      cuts.push(work.prism(joints, top - depth, top + 1));
      area += work.own(joints.intersect(work.own(new work.wasm.CrossSection([square(0)], 'Positive')))).area();
    }
  if (!cuts.length) return;
  result.solid = work.cut(result.solid, cuts);
  // Where two joints meet to a hair, a needle without any volume can stay
  // behind, loose from the road. A slicer would warn of it.
  const bodies = result.solid.decompose().map((body) => work.own(body)),
    real = bodies.filter((body) => body.volume() > 1e-6);
  if (real.length && real.length < bodies.length) result.solid = work.union(real);
  result.textureJoints = area;
}
