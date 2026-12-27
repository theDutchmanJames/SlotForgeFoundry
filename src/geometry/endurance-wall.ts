// What the gallery, the fabric awning and the position board (extras.ts) share:
// a long part cut where it can be, brackets on a wall beside its windows, a row
// of posts from the table, and what they must keep clear of. Drawn against a
// wall along y = 0 as wall-room.ts says; every part prints on its back or side.
import { barRing } from './lattice.ts';
import { half, halves, rect, thick } from './plain-shapes.ts';
import { gusset, rivet, rivetRow, section, sheet, steelSheet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, type OnWall, type Side, type WallItem, type WallPlace } from './wall-room.ts';
import type { Ring, Vec2, Vec3 } from '../types.ts';

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
/** The longest piece of a part that is cut. */
export const LONGEST = 185;

/** A length in as few pieces as fit the plate, each cut at one of `places`. */
export function cutAt(from: number, to: number, places: readonly number[], longest = LONGEST): Vec2[] {
  const out: Vec2[] = [], sorted = [...places].filter((p) => p > from + 1 && p < to - 1).sort((a, b) => a - b);
  const n = Math.max(1, Math.ceil((to - from) / longest - 1e-9));
  if (n === 1 || !sorted.length) return [[from, to]];
  let at = from;
  for (let j = 1; at < to - 1e-9; j++) {
    if (to - at <= longest) { out.push([at, to]); break; }
    const want = from + (j * (to - from)) / n, near = sorted.filter((p) => p > at + 1 && p - at <= longest);
    if (!near.length) return halves(from, to);
    // The one nearest to equal pieces that leaves the rest room enough.
    const next = near.reduce((m, p) => (Math.abs(p - want) < Math.abs(m - want) ? p : m));
    out.push([at, next]);
    at = next;
  }
  return out;
}

/** Refuses what reaches past the end of its wall, `h` either side of `at`. */
export function checkEnds(name: string, at: number, h: number, span: Vec2, long: number) {
  if (at - h < span[0] - 0.011 || at + h > span[1] + 0.011)
    throw Error(name + ' reaches past the end of the wall: ' + (2 * h > span[1] - span[0] ? 'at most ' + mm(Math.floor((long - (2 * h - (span[1] - span[0]))) * 10) / 10) + ' mm wide here.' : 'its middle at ' + mm(Math.ceil((span[0] + h) * 10) / 10) + ' to ' + mm(Math.floor((span[1] - h) * 10) / 10) + ' mm.'));
}
/** Refuses what covers the lettering or a sign, or runs into what stands out from the wall further than `most`. */
export function checkJuts(name: string, P: WallPlace, wall: Side, box: OnWall, most: number) {
  for (const q of P.lettered(wall)) if (meets(q, box)) throw Error(name + ' would cover the lettering on this wall: move one of them.');
  for (const j of P.juts(wall)) if (j.name !== 'the lettering' && meets(j.box, box) && (j.out > most || j.name === 'the sign')) throw Error(name + ' runs into ' + j.name + ': move one of them, or take that off.');
}

/** Places for a row of things `half` each side, about evenly from u0 to u1, each moved clear of what is taken. */
export function freeSpots(count: number, u0: number, u1: number, apart: number, free: (u: number) => boolean): number[] {
  const found: number[] = [], step = 0.7 * detailScale();
  for (let j = 0; j < count; j++) {
    const want = count > 1 ? u0 + (j * (u1 - u0)) / (count - 1) : (u0 + u1) / 2, far = (u1 - u0) / Math.max(1, count - 1) / 2 + step;
    for (let q = 0; q * step <= far; q++) {
      const u = [want + q * step, want - q * step].find((v) => v >= u0 - 1e-6 && v <= u1 + 1e-6 && free(v) && found.every((o) => Math.abs(o - v) > apart));
      if (u !== undefined) { found.push(u); break; }
    }
  }
  return found.sort((a, b) => a - b);
}

interface Held { x0: number; x1: number; /** The underside of what they carry, y out from the wall. */ top: (y: number) => number; reach: number; /** Nothing goes lower than this. */ low: number; holes: readonly OnWall[]; paint: Paint; name: string; else: string; /** How far apart, about. */ pitch?: number }
/** Brackets under something on a wall, between the windows and doors; and how far down they go. */
export function brackets({ x0, x1, top, reach, low, holes, paint, name, else: instead, pitch = 40 }: Held): { items: WallItem[]; drop: number; /** Where along the wall each stands. */ at: number[] } {
  const k = detailScale(), tb = thick(2.4, 1.5), m = thick(2.4, 1.5), bar = thick(1.7, 1.1), z1 = top(GAP), dip = z1 - top(reach), count = Math.max(2, Math.round((x1 - x0) / (pitch * k)) + 1);
  const off = Math.min(1.6, Math.max(0.9, 1.6 * k)), free = (u: number, drop: number) => !holes.some((q) => meets(q, [u - tb / 2 - off, z1 - drop, u + tb / 2 + off, z1 + 0.2]));
  const tries = [26, 20, 16, 12, 9, 7].map((v) => Math.min(v * k, reach * 0.9) + Math.max(0, dip)).filter((v) => z1 - v > low && v > dip + 2.5 * m)
    .map((drop) => ({ drop, found: freeSpots(count, x0 + tb / 2 + k, x1 - tb / 2 - k, tb + 5 * k, (u) => free(u, drop)) }));
  const best = tries.find((t) => t.found.length >= Math.max(2, Math.ceil(count * 0.7))) ?? tries.find((t) => t.found.length >= 2);
  if (!best) throw Error(name + ' has no room for its brackets between the windows and doors: ' + instead);
  return {
    drop: best.drop,
    at: best.found,
    items: best.found.map((u, i) => ({
      key: 'bracket-' + (i + 1), name: ', bracket ' + (i + 1), role: 'frame', up: X, apart: [0, -8, -12], clear: 'x',
      make: (T) => {
        const s = sheet(), foot = z1 - best.drop, v = (y: number) => top(y) - 0.05, edge = thick(0.9, 0.8);
        section(s, [GAP - 1, v(GAP - 1) - m / 2], [reach, v(reach) - m / 2], m, edge);
        s.full.push(rect(GAP, foot, GAP + m, v(GAP + m) - 0.1));
        s.full.push(barRing([GAP + m * 0.6, foot + m * 0.6], [reach - m * 0.6, v(reach) - m * 0.6], bar * 1.25));
        if (best.drop - dip > 11 * k) {
          const f = 0.45, c: Vec2 = [reach * f, v(reach * f) - m * 0.5];
          s.bars.push(barRing(c, [GAP + reach * f, foot + (v(reach) - foot) * f], bar));
          gusset(s, [GAP + m - 0.05, v(GAP + m) - m + 0.1], 1, -1, best.drop * 0.3);
        }
        const room: Ring = [[GAP, foot - 1], [reach, foot - 1], [reach, v(reach)], [GAP, v(GAP)]];
        const solid = steelSheet(T, s, tb, OUT, Z, [u - tb / 2, 0, 0], X, { within: [GAP, foot, reach, 1e4], paint });
        return T.own(T.own(solid.intersect(T.sweep(room, OUT, Z, O, X, u - tb, u + tb))).simplify(2e-3));
      },
    })),
  };
}

interface Posts { x0: number; x1: number; /** Its front face, and where it stands and ends. */ front: number; foot: number; top: number; holes: readonly OnWall[]; floor: number; apart: number; paint: Paint; name: string; high: string }
/** A row of posts under a beam, a flat frame from the table up; no post in front of a door. */
export function postRow({ x0, x1, front, foot: z0, top: z1, holes, floor, apart, paint, name, high }: Posts): { items: WallItem[]; thick: number } {
  const k = detailScale(), post = thick(3.4, 2), f = thick(2.4, 1.6), edge = thick(1, 0.85), bar = thick(1.7, 1.1), beam = 4.4 * k, R = rivet(), u0 = x0 + post / 2 + 0.6 * k, u1 = x1 - post / 2 - 0.6 * k;
  if (z1 - z0 > 190) throw Error(name + ' stands too high for posts in one piece: ' + high);
  if (z1 - z0 < beam + 8 * k) throw Error(name + ' is too low for posts under it: raise it, or hold it on brackets.');
  const doors = holes.filter((q) => q[1] < floor + 0.2 && q[2] > x0 && q[0] < x1), free = (u: number) => doors.every((q) => u + post / 2 + k < q[0] || u - post / 2 - k > q[2]);
  const count = Math.max(2, Math.ceil((u1 - u0) / apart - 1e-6) + 1), at = freeSpots(count, u0, u1, post + 6 * k, free);
  if (at.length < 2) throw Error(name + ' has its posts in front of a door: make it wider, or hold it on brackets.');
  // Joined in the middle between two posts.
  const middles = at.slice(1).map((v, i) => (v + at[i]) / 2), pieces = cutAt(x0, x1, middles), joints = pieces.slice(1).map(([v]) => v);
  return {
    thick: f,
    items: pieces.map(([a, b], c) => ({
      key: 'posts' + half(pieces, c).id, name: ', posts' + half(pieces, c).name, role: 'frame', up: OUT, apart: [c * 8 - (pieces.length - 1) * 4, -30, -6],
      make: (T) => {
        const s = sheet();
        section(s, [x0, z1 - beam / 2], [x1, z1 - beam / 2], beam, edge);
        for (const u of at) {
          section(s, [u, z0], [u, z1], post, edge);
          s.full.push(rect(u - post / 2 - 0.6 * k, z0, u + post / 2 + 0.6 * k, z0 + 1.5 * k));
          for (const du of [-1, 1]) {
            const next = at.filter((v) => (v - u) * du > 0).reduce((n, v) => Math.min(n, Math.abs(v - u)), Infinity), r = Math.min(9 * k, next / 3, (z1 - z0) / 4);
            if (!Number.isFinite(next)) continue;
            // A curved brace to the beam, with a gusset in its corner.
            const c0: Vec2 = [u + du * (post / 2 + r), z1 - beam - r], arc = (q: number) => Array.from({ length: 9 }, (_, i): Vec2 => { const g = (i * Math.PI) / 16; return [c0[0] - du * q * Math.cos(g), c0[1] + q * Math.sin(g)]; });
            s.bars.push([...arc(r + bar * 0.5), ...arc(r - bar * 0.5).reverse()]);
            gusset(s, [u + du * (post / 2 - 0.05), z1 - beam + 0.05], du, -1, r * 0.55);
          }
        }
        for (const v of joints) { s.plates.push(rect(v - 4 * k, z1 - beam, v + 4 * k, z1)); for (const d of [-2.6, -1.2, 1.2, 2.6]) rivetRow(s, [v + d * k, z1 - beam + 1.2 * k], [v + d * k, z1 - 1.2 * k], 2.4 * k); }
        rivetRow(s, [u0, z1 - beam + edge + R.r * 1.4], [u1, z1 - beam + edge + R.r * 1.4], 4 * k);
        return steelSheet(T, s, f, X, Z, [0, front + f, 0], OUT, { within: [a + (c ? 0.05 : 0), z0, b - (c < pieces.length - 1 ? 0.05 : 0), z1], paint });
      },
    })),
  };
}
