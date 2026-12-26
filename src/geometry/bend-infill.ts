// The outline of a building that fills the inside of a bend or of a loop of the
// track, at a distance from the track all along it: round the bend in straight
// walls, which print flat, and straight along the rest. The outline comes in the
// frame of the building: its front to the outside of the bend, x along its back.
import type { CrossSection, Ring, Vec2, Wasm } from '../types.ts';
import { cornerTurns } from './footprint-building.ts';
import { trackOutline, withOwn } from './ground.ts';

/** An edge of the track that runs round a circle, and the side the track is on. */
export interface InfillBend { centre: readonly number[]; radius: number; from: number; to: number; outside: boolean }
export interface InfillJob {
  /** The outlines of the track, and of what stands beside it. */
  track: Ring[];
  taken: Ring[];
  bends: readonly InfillBend[];
  /** The bend to fill, by its place in the list; or a place inside the loop to fill. */
  bend?: number;
  at?: readonly number[];
  /** From the track to the base of the building, and how far the base stands out past the walls, mm. */
  gap: number;
  ledge: number;
  /** How far into the bend, and how wide at most (0: as wide as there is room), mm. */
  deep: number;
  width: number;
  /** Straight walls in half a turn. */
  walls: number;
  /** The shortest wall, mm. */
  least: number;
}
export interface Infill { points: Vec2[]; /** The plan: a point p of the outline is at x + p turned by a. */ x: number; y: number; a: number }
export const INFILL = Object.freeze({ most: 1200, corners: 48, turn: 90, bend: 60 });
const TAU = 2 * Math.PI;
const area = (r: readonly (readonly number[])[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const dist = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const inside = ([x, y]: readonly number[], ring: readonly (readonly number[])[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) hit = !hit;
  return hit;
};
const mm = (v: number) => String(Math.round(v * 10) / 10);

/** The most straight walls in half a turn of this radius, each as long as a wall must be. */
export const mostWalls = (radius: number, least: number) => Math.floor(Math.PI / (2 * Math.asin(Math.min(1, least / 2 / Math.max(radius, least / 2)))));

/** Throws what cannot be, with what to change. */
export function bendInfill(wasm: Wasm, job: InfillJob): Infill {
  return withOwn((own) => {
    const { CrossSection } = wasm, reach = job.gap + job.ledge, bend = job.bend === undefined ? null : job.bends[job.bend];
    const poly = (r: readonly (readonly number[])[]) => own(new CrossSection([area(r) > 0 ? [...r] : [...r].reverse()] as Vec2[][], 'Positive'));
    const track = own(new CrossSection(trackOutline(wasm, job.track) as Vec2[][], 'EvenOdd'));
    // The outside of the bend is the front of the building.
    const mid = bend ? (bend.from + bend.to) / 2 : 0, a = bend ? mid + Math.PI / 2 : 0, c = Math.cos(a), s = Math.sin(a);
    const [x, y] = bend ? bend.centre : job.at!;
    const local = ([px, py]: readonly number[]): Vec2 => [c * (px - x) + s * (py - y), -s * (px - x) + c * (py - y)];
    if (bend && bend.radius - reach < job.least) throw Error('This bend is too tight for a building ' + mm(job.gap) + ' mm from the track: ' + (bend.radius - job.ledge - job.least >= 1 ? 'a gap of at most ' + Math.floor(bend.radius - job.ledge - job.least) + ' mm.' : 'choose a wider bend.'));
    // The free ground: clear of the track and of what stands there, in short straight steps round a corner.
    let free = grown(track, reach);
    if (job.taken.length) free = own(free.add(grown(own(CrossSection.union(job.taken.map(poly))), reach)));
    // Round each bend it follows, straight walls of one length: chords on the inside of a bend, tangents round the outside of one.
    const bands = job.bends.flatMap((b) => {
      const span = Math.min(TAU, b.to - b.from), n = Math.max(1, Math.round((span / Math.PI) * job.walls)), step = span / n;
      const r = b.outside ? (b.radius + reach + 0.1) / Math.cos(step / 2) : b.radius - reach - 0.1;
      if (r < job.least) return [];
      const at = (q: number, t: number): Vec2 => [b.centre[0] + q * Math.cos(t), b.centre[1] + q * Math.sin(t)];
      const line = b.outside ? [at(b.radius + reach + 0.1, b.from), ...Array.from({ length: n }, (_, i) => at(r, b.from + (i + 0.5) * step)), at(b.radius + reach + 0.1, b.to)] : Array.from({ length: n + 1 }, (_, i) => at(r, b.from + i * step));
      // Back along the edge of the track itself, one piece of the band at a time.
      const fine = Math.max(2, Math.ceil(span / 0.1)), edge = Array.from({ length: fine + 1 }, (_, i) => at(b.radius, b.to - (i * span) / fine));
      return [poly([...line, ...edge])];
    });
    if (bands.length) free = own(free.add(own(CrossSection.union(bands))));
    // What is asked for: from the bend inwards, or the whole loop.
    let window: CrossSection;
    if (bend) {
      const front = -bend.radius, w = (job.width || 2 * INFILL.most) / 2, turned = own(free.transform([c, -s, 0, s, c, 0, -(c * x + s * y), s * x - c * y, 1] as never));
      free = turned;
      window = own(own(CrossSection.square([2 * w, reach + job.deep + 0.1])).translate(-w, front));
    } else {
      const loop = track.toPolygons().filter((r) => area(r) < 0 && inside(job.at!, r)).sort((p, q) => area(q) - area(p))[0];
      if (!loop) throw Error('This loop is no longer closed. Close the track, or choose a bend.');
      const ring = loop.map(local).reverse();
      free = own(free.translate(-x, -y));
      window = poly(ring);
    }
    const room = own(window.subtract(free)), pieces = own(room.offset(-0.01, 'Miter', 2)).decompose().map((q) => own(q));
    // The piece in the bend itself; in a loop the largest.
    const half = bend ? (bend.to - bend.from) / Math.max(1, Math.round(((bend.to - bend.from) / Math.PI) * job.walls)) / 2 : 0;
    const seed: Vec2 | null = bend ? [0, -(bend.radius - reach) * Math.cos(half) + 1] : null;
    const rings = pieces.map((q) => q.toPolygons()).sort((p, q) => own(new CrossSection(q, 'EvenOdd')).area() - own(new CrossSection(p, 'EvenOdd')).area());
    const got = (seed && rings.find((q) => q.reduce((hit, r) => hit !== inside(seed, r), false))) ?? (seed ? undefined : rings[0]);
    if (!got) throw Error(bend ? 'Something stands in this bend already: move it, or choose a smaller gap.' : 'There is no room in this loop ' + mm(job.gap) + ' mm from the track. Choose a smaller gap.');
    if (got.length > 1) throw Error('Something stands in the middle of this place, a building or more track. Move it' + (bend ? ', or go less deep into the bend.' : ', or fill a bend instead.'));
    const allowed = own(new CrossSection(got, 'EvenOdd').offset(0.35, 'Miter', 2));
    let why = '';
    for (const slack of [0.12, 0.6, 1.5, 3, 6]) {
      const from = slack < 0.5 ? got : own(new CrossSection(got, 'EvenOdd').offset(-slack, 'Miter', 2)).toPolygons();
      const ring = from.filter((r) => area(r) > 0).sort((p, q) => area(q) - area(p))[0];
      if (!ring) continue;
      const pts = tidy(simplify(ring as Vec2[], slack), job.least);
      if (!pts) { why = 'too narrow'; continue; }
      const past = own(poly(pts).subtract(allowed)).area();
      if (past > 0.5) { why = 'too narrow'; continue; }
      if (pts.length > INFILL.corners) { why = 'corners'; continue; }
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      if (size > INFILL.most) throw Error('That building would be ' + Math.round(size) + ' mm across, and one is at most ' + INFILL.most + ' mm. ' + (bend ? 'Choose a width of at most ' + INFILL.most + ' mm, or go less deep.' : 'Fill one of its bends instead.'));
      return { points: pts, x, y, a };
    }
    throw Error(why === 'corners' ? 'The outline would have more than ' + INFILL.corners + ' walls. Choose fewer walls in a half turn.' : 'There is too little room here for walls of ' + mm(job.least) + ' mm. Go deeper into the bend, choose a smaller gap, or fewer walls in a half turn.');

    function grown(shape: CrossSection, by: number) {
      return own(shape.offset(by, 'Round', 2, 48));
    }
  });
}
/** Points that leave the line by less than `off` left out (Douglas and Peucker), from the corner that stands out most. */
function simplify(ring: Vec2[], off: number): Vec2[] {
  const n = ring.length, turns = cornerTurns(ring as Ring), start = turns.reduce((best, t, i) => (Math.abs(t) > Math.abs(turns[best]) ? i : best), 0);
  const line = [...Array.from({ length: n }, (_, i) => ring[(start + i) % n]), ring[start]], keep = new Set([0, n]);
  const far = (i: number, j: number) => {
    let most = 0, at = -1;
    const [ax, ay] = line[i], dx = line[j][0] - ax, dy = line[j][1] - ay, l = Math.hypot(dx, dy);
    for (let k = i + 1; k < j; k++) { const d = l < 1e-6 ? dist(line[k], line[i]) : Math.abs(dx * (line[k][1] - ay) - dy * (line[k][0] - ax)) / l; if (d > most) { most = d; at = k; } }
    if (most > off) { keep.add(at); far(i, at); far(at, j); }
  };
  far(0, n);
  // To a hundredth, so walls that meet square stay square.
  return [...keep].sort((p, q) => p - q).slice(0, -1).map((i) => [Math.round(line[i][0] * 100) / 100, Math.round(line[i][1] * 100) / 100]);
}
/** No wall too short, none that runs on in the line of the one before, and no corner sharper than square. Null when nothing is left. */
function tidy(ring: Vec2[], least: number): Vec2[] | null {
  let pts = ring;
  const wrap = (i: number) => (i + pts.length) % pts.length, without = (...gone: number[]) => { const all = new Set(gone.map(wrap)); pts = pts.filter((_, i) => !all.has(i)); };
  for (let turn = 0; turn < 300; turn++) {
    if (pts.length < 3 || area(pts) <= 0) return null;
    const turns = cornerTurns(pts as Ring), flat = turns.findIndex((t) => Math.abs(t) < 3.5);
    if (flat >= 0) { without(flat); continue; }
    const short = pts.map((p, i) => ({ i, l: dist(p, pts[wrap(i + 1)]) })).filter((q) => q.l < least).sort((p, q) => p.l - q.l)[0];
    if (short) {
      // Whichever end takes least away, or puts least on.
      const cost = (i: number) => Math.abs(area([pts[wrap(i - 1)], pts[wrap(i)], pts[wrap(i + 1)]]));
      without(cost(short.i) <= cost(short.i + 1) ? short.i : short.i + 1);
      continue;
    }
    const sharp = turns.findIndex((t) => t > INFILL.turn);
    if (sharp < 0) return turns.some((t) => t < -INFILL.turn) ? null : pts;
    // A sharp end is cut off square to the longer of its walls, as far back as a wall needs.
    const v = pts[sharp], next = dist(v, pts[wrap(sharp + 1)]) >= dist(v, pts[wrap(sharp - 1)]) ? 1 : -1, end = pts[wrap(sharp + next)], l = dist(v, end), d = [(end[0] - v[0]) / l, (end[1] - v[1]) / l];
    let done = false;
    for (let k = 1; k < pts.length - 2 && !done; k++) {
      // An end wall little longer than the shortest where the wall beside it is long enough to leave one: the building goes that much further into the corner.
      const near = pts[wrap(sharp - next * (k - 1))], far = pts[wrap(sharp - next * k)], away = (p: Vec2) => Math.abs((p[0] - v[0]) * d[1] - (p[1] - v[1]) * d[0]), part = (1.25 * least - away(near)) / (away(far) - away(near) || 1), split = part > 0 && part < 1 && dist(near, far) * (1 - part) >= least + 0.05;
      const from: Vec2 = split ? [Math.round((near[0] + (far[0] - near[0]) * part) * 100) / 100, Math.round((near[1] + (far[1] - near[1]) * part) * 100) / 100] : far, along = (from[0] - v[0]) * d[0] + (from[1] - v[1]) * d[1], off = Math.abs((from[0] - v[0]) * d[1] - (from[1] - v[1]) * d[0]);
      if (along > l - least) break;
      if (off < least) continue;
      // A hair past square where the long wall is not level, so rounding never makes it sharper.
      const at = along + (Math.abs(d[0]) > 0.999999 || Math.abs(d[1]) > 0.999999 ? 0 : off * 0.001), foot: Vec2 = [v[0] + d[0] * at, v[1] + d[1] * at], cut = Array.from({ length: k - 1 }, (_, q) => sharp - next * (q + 1)), keep = pts[wrap(sharp)];
      const gone = new Set(cut.map((q) => pts[wrap(q)]));
      pts = pts.flatMap((p) => (p === keep ? (!split ? [foot] : next > 0 ? [from, foot] : [foot, from]) : gone.has(p) ? [] : [p]));
      done = true;
    }
    if (!done) without(sharp);
  }
  return null;
}
