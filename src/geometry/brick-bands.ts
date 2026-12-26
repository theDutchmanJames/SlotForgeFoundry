// Rows of brick across the walls: in another colour, standing out, set
// upright, every other brick out, or a dog-tooth row; once, or again every so
// many rows. They lie in the rows of the wall's own bricks. In another colour
// the bricks themselves are painted, their joints left as they are; the rest
// stands on a wall that prints outside face up, each piece straight up or with
// sides at 45 degrees, so nothing hangs.
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';
import { DRAWN, bandTop, painted, textureOf } from './building-texture.ts';
import type { Finish, TextureSettings } from './building-texture.ts';
import { BRICK_COURSES, courseAt } from './textures/masonry.ts';
import { PRINTS, drawnAt, rect } from './textures/pattern.ts';
import { patternOf } from './textures/registry.ts';
import { detailScale, thicknessTable } from './thickness.ts';
import { BRICK_PAINTS, PAINTS, isPaint, paintKey } from './wall-paints.ts';

export const BAND_STYLES = Object.freeze([
  ['colour', 'In another colour'],
  ['proud', 'Standing out'],
  ['soldier', 'Upright bricks'],
  ['dentil', 'Every other brick out'],
  ['tooth', 'Dog-tooth'],
] as const);
/** The colours of a band: bricks of another firing, or painted. */
export const BAND_PAINTS = Object.freeze([...BRICK_PAINTS, ...PAINTS]);

/** Rows of brick on the walls of a storey. */
export interface BrickBand {
  /** 'all', or one wall. */
  wall: string;
  style: string;
  /** The foot of the first of them above the floor, mm: it goes to the nearest row. */
  from: number;
  /** How many rows together. */
  rows: number;
  /** Again every so many rows; 0 only once. */
  every: number;
  /** 'same' as the wall, or BAND_PAINTS. */
  colour: string;
}
export const BAND_KEYS = Object.freeze(['wall', 'style', 'from', 'rows', 'every', 'colour'] as const);
export const BRICK_BANDS = Object.freeze({ most: 6, rows: [1, 12], every: [2, 60] } as const);
/** How far each style stands out at 1:32. */
const OUT = thicknessTable({ colour: 0, proud: 0.6, soldier: 0.6, dentil: 1, tooth: 1.4 } as Record<string, number>, {}, {}, { except: [] });
/** How far the rows of a storey stand out at most. */
export const bandsOut = (list: readonly BrickBand[]) => Math.max(0, ...list.map((q) => OUT[q.style]));

/** Whether a texture is laid in level rows of brick. */
export const isBrick = (kind: string) => kind === 'brick' || kind in BRICK_COURSES;
/** How high a row of bricks is. */
export function courseOf(kind: string, s: Pick<TextureSettings, 'textureScale' | 'textureJoint'>) {
  if (kind === 'brick') return (DRAWN.brick.course * s.textureScale) / 100;
  return courseAt(kind, drawnAt(patternOf('wall', kind)!, s.textureScale), s.textureJoint);
}

type Bricked = Finish & { height: number };
/** Where on a wall there are bricks, from the bottom up: from and to, where the rows start and how high one is. */
function brickZones(s: Bricked, wall: string, floor: number, top: number, settings: TextureSettings) {
  const split = bandTop(s, floor), main = textureOf(s, wall), out: Zone[] = [];
  if (split > floor && isBrick(s.lowerTexture!)) out.push({ y0: floor, y1: split, origin: floor, course: courseOf(s.lowerTexture!, settings), deep: jointDeep(s.lowerTexture!, settings) });
  if (isBrick(main)) out.push({ y0: split, y1: top, origin: split, course: courseOf(main, settings), deep: jointDeep(main, settings) });
  return out;
}
interface Zone { y0: number; y1: number; origin: number; course: number; deep: number }
/** A hair short of the floor of its joints: what of a wall stands above that is the bricks, one by one. */
const jointDeep = (kind: string, s: TextureSettings) => Math.max(0.1, s.textureDepth + (kind === 'brick' || patternOf('wall', kind)?.uneven ? s.textureRelief ?? 0 : 0) - 0.02);
/** The rows of a band at one height on a wall. */
export interface BandRow { from: number; to: number; course: number; deep: number }
const onWall = (q: BrickBand, wall: string) => q.wall === 'all' || q.wall === wall;

const mm = (v: number) => String(Math.round(v * 10) / 10);
/** Checks the rows of brick of a storey. */
// any: the rows as saved, checked here.
export function checkBrickBands(list: any, s: Bricked, walls: readonly string[], settings: TextureSettings, where = ''): BrickBand[] {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > BRICK_BANDS.most) throw Error('A storey has at most ' + BRICK_BANDS.most + ' brick bands' + where + '.');
  // any: a band as saved.
  return list.map((raw: any, i) => {
    const name = 'Brick band ' + (i + 1) + where;
    if (!raw || typeof raw !== 'object' || Object.keys(raw).some((k) => !(BAND_KEYS as readonly string[]).includes(k))) throw Error(name + ' has a setting this version does not know.');
    const q: BrickBand = { wall: 'all', rows: 1, every: 0, colour: 'same', ...raw };
    if (q.wall !== 'all' && !walls.includes(q.wall)) throw Error(name + ': choose all walls, or the front, back, left or right wall.');
    if (!BAND_STYLES.some(([id]) => id === q.style)) throw Error(name + ': choose from the list how it is laid.');
    if (q.colour !== 'same' && !isPaint(BAND_PAINTS, q.colour)) throw Error(name + ': choose a colour from the list.');
    if (q.style === 'colour' && q.colour === 'same') throw Error(name + ' would not show: choose a colour other than the wall’s, or let its bricks stand out.');
    const [least, most] = BRICK_BANDS.rows, [near, far] = BRICK_BANDS.every;
    if (!Number.isInteger(q.rows) || q.rows < least || q.rows > most) throw Error(name + ' is ' + least + ' to ' + most + ' rows high.');
    if (q.every !== 0 && (!Number.isInteger(q.every) || q.every < near || q.every > far)) throw Error(name + ' comes again every ' + near + ' to ' + far + ' rows, or 0 for once.');
    if (q.every !== 0 && q.every <= q.rows) throw Error(name + ' is ' + q.rows + ' rows high: let it come again every ' + (q.rows + 1) + ' rows or more.');
    const mine = walls.filter((w) => onWall(q, w)), laid = mine.flatMap((w) => brickZones(s, w, 0, s.height, settings));
    if (!laid.length) throw Error(name + ' needs bricks: choose bricks for ' + (q.wall === 'all' ? 'the walls' : 'the ' + q.wall + ' wall') + where + ' under Texture, or remove the band.');
    const highest = Math.max(...laid.map((z) => z.y1 - q.rows * z.course));
    if (!Number.isFinite(q.from) || q.from < 0 || q.from > highest + laid[0].course) throw Error(name + ' starts 0 to ' + mm(Math.max(0, highest)) + ' mm above the floor.');
    if (!mine.some((w) => bandRows(q, s, w, 0, s.height, settings).length)) throw Error(name + ' has no room there: ' + q.rows + (q.rows === 1 ? ' row' : ' rows') + ' of bricks fit from 0 to ' + mm(Math.max(0, highest)) + ' mm above the floor.');
    return { wall: q.wall, style: q.style, from: q.from, rows: q.rows, every: q.every, colour: q.colour };
  });
}

/** The places of a band on a wall: the foot and top of each, how high one row is. */
export function bandRows(q: BrickBand, s: Bricked, wall: string, floor: number, top: number, settings: TextureSettings): BandRow[] {
  const out: BandRow[] = [];
  for (const { y0, y1, origin, course, deep } of brickZones(s, wall, floor, top, settings)) {
    const seen = new Set<number>();
    for (let k = 0; k < (q.every ? 1000 : 1); k++) {
      const z = floor + q.from + k * q.every * course;
      if (z > y1) break;
      if (z < y0 - course / 2) continue;
      const row = Math.max(0, Math.round((z - origin) / course));
      if (seen.has(row) || origin + (row + q.rows) * course > y1 + 0.05) continue;
      seen.add(row);
      out.push({ from: origin + row * course, to: origin + (row + q.rows) * course, course, deep });
    }
  }
  return out;
}

export interface BandedWall {
  wall: string;
  length: number;
  floor: number;
  /** How far up its solid reaches, and up to where it is no gable. */
  top: number;
  eave: number;
  /** How deep what stands out reaches into the face. */
  sink: number;
  /** Kept free of what stands out, [u0, z0, u1, z1]. */
  clear: readonly (readonly number[])[];
  /** Kept free at each end by what stands out: corner stones. */
  ends: number;
  /** A cross-section in the plane of the wall, from n0 to n1 out from its face. */
  place: (section: CrossSection, n0: number, n1: number) => Manifold;
  /** An outline [u, n], n out from the wall, run up from z0 to z1. */
  upright: (ring: Ring, z0: number, z1: number) => Manifold;
  /** Moves what of the wall lies over depth `deep` so that its face stands `out` of it. */
  raise: (solid: Manifold, deep: number, out: number) => Manifold;
  /** Cut to the wall's own ends, and under its roof. */
  mitre: (solid: Manifold) => Manifold;
}
/** A wall with its brick bands, after the joints of its texture are cut. */
export function brickBands(wasm: Wasm, own: Own, solid: Manifold, bands: readonly BrickBand[], s: Bricked, w: BandedWall, settings: TextureSettings): Manifold {
  const { Manifold } = wasm, L = w.length, ds = detailScale();
  const cs = (rings: Ring[]) => own(new wasm.CrossSection(rings, 'NonZero'));
  const meets = (u0: number, z0: number, u1: number, z1: number) => w.clear.some(([a, c, e, f]) => u0 < e && u1 > a && z0 < f && z1 > c);
  // Patches of another material keep their own face.
  const patched = (s.patches ?? []).filter((p) => p.wall === w.wall && !isBrick(p.texture)).map((p) => [p.start, w.floor + p.from, p.end, w.floor + p.to] as const);
  const joint = settings.textureJoint;
  for (const q of bands) {
    if (!onWall(q, w.wall)) continue;
    const rows = bandRows(q, s, w.wall, w.floor, w.top, settings);
    if (!rows.length) continue;
    const paint = q.colour === 'same' ? undefined : paintKey(q.colour), out = OUT[q.style];
    if (q.style === 'colour' || q.style === 'proud') {
      const bits: Manifold[] = [];
      // The band along the foot of the walls can have deeper joints than the bricks over it.
      for (const deep of new Set(rows.map((r) => r.deep))) {
        let area = cs(rows.filter((r) => r.deep === deep).map((r) => rect(-20, r.from, L + 20, r.to)));
        if (patched.length) area = own(area.subtract(cs(patched.map(([a, c, e, f]) => rect(a, c, e, f)))));
        const slab = w.place(area, -deep, 5), bricks = own(solid.intersect(slab));
        if (bricks.isEmpty()) continue;
        if (q.style === 'colour') { solid = own(own(solid.subtract(slab)).add(painted(own, bricks, paint))); continue; }
        let raised = w.raise(bricks, deep, out);
        if (w.clear.length) raised = own(raised.subtract(w.place(cs(w.clear.map(([a, c, e, f]) => rect(a, c, e, f))), -5, 5)));
        if (w.ends) raised = own(raised.intersect(w.place(cs([rect(w.ends, w.floor - 20, L - w.ends, w.top + 20)]), -5, 5)));
        bits.push(raised);
      }
      if (q.style === 'colour') continue;
      // Round the corner: the last brick of each row runs on past the end of the wall, to be mitred like it.
      if (!w.ends)
        for (const r of rows)
          for (let z = r.from; z < r.to - 0.01; z += r.course)
            for (const [u0, u1] of [[-out, 2 * ds], [L - 2 * ds, L + out]])
              if (z + joint / 2 >= w.floor && !meets(u0, z, u1, z + r.course)) bits.push(w.mitre(w.place(cs([rect(u0, z + joint / 2, u1, z + r.course - joint / 2)]), -w.sink, out)));
      // Whole bricks and pieces worth printing, not the slivers beside a window.
      const kept = bits.filter((x) => !x.isEmpty()).flatMap((x) => x.decompose().map(own)).filter((x) => { const { min, max } = x.boundingBox(), long = Math.max(max[0] - min[0], max[1] - min[1]); return long >= 1.2 && max[2] - min[2] >= 0.7; });
      if (kept.length) solid = own(solid.add(painted(own, own(Manifold.union(kept)), paint)));
      continue;
    }
    // Bricks laid another way: pieces of their own over the rows, none over a window or a sign, nor past the ends.
    const pieces: Manifold[] = [];
    for (const { from, to, course } of rows) {
      const c0 = from + joint / 2, c1 = to - joint / 2;
      if (c1 > w.eave + 0.01 && w.top > w.eave + 0.01 && q.every === 0) continue;
      const pitch = q.style === 'soldier' ? Math.max(course, joint + PRINTS) : q.style === 'dentil' ? 2 * Math.max(course * 1.18, joint + PRINTS) : Math.max(2 * out + PRINTS, course * 1.15);
      const edge = Math.max(w.ends, 0.8), n = Math.floor((L - 2 * edge) / pitch), start = (L - n * pitch) / 2;
      for (let k = 0; k < n; k++) {
        const a = start + k * pitch, b = a + pitch;
        const [u0, u1] = q.style === 'soldier' ? [a + joint / 2, b - joint / 2] : q.style === 'dentil' ? [a + pitch / 4, b - pitch / 4] : [a, b];
        if (meets(u0, c0, u1, c1) || patched.some(([p0, z0, p1, z1]) => u0 < p1 && u1 > p0 && c0 < z1 && c1 > z0)) continue;
        // A tooth: its two faces at 45 degrees, a narrow flat between them.
        const ring: Ring = q.style === 'tooth' ? [[u0, 0], [u0 + out, out], [u1 - out, out], [u1, 0], [u1, -w.sink], [u0, -w.sink]].reverse() as Vec2[] : [[u0, -w.sink], [u1, -w.sink], [u1, out], [u0, out]];
        pieces.push(w.upright(ring, c0, c1));
      }
    }
    if (!pieces.length) continue;
    const laid = w.mitre(own(Manifold.union(pieces)));
    if (!laid.isEmpty()) solid = own(solid.add(painted(own, laid, paint)));
  }
  return solid;
}
