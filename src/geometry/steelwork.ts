// Steelwork as flat sheets: columns, girders and braces drawn in the plane they
// stand in, u along it and v up it, and printed on their back. Flanges, gussets
// and angles each stand up from the back as far as they would from the next, the
// webs lie between them, rivets on top: nothing hangs over the plate.
import { ACCENT_MARK, tagged } from './building-texture.ts';
import type { KitShapes } from './kit-shapes.ts';
import { barRing } from './lattice.ts';
import { rect } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

interface Tools extends Pick<KitShapes, 'poly' | 'sweep'> { wasm: Wasm; own: Own }
/** What steelwork is painted: bare steel, dark iron, crane yellow (building-colours.ts, FRAME_MATERIALS). */
export type Paint = 'steel' | 'rubber' | 'iron' | 'yellow' | 'rust' | 'lagging' | 'green' | 'white' | 'glass' | 'timber' | 'lamp' | 'bronze' | 'red' | 'blue' | 'turquoise';
export const coat = (own: Own, s: Manifold, paint: Paint = 'steel') => tagged(own, s, paint, 0, 'frame');
/** A piece of a coated part in another paint. */
export const accent = (own: Own, s: Manifold, paint: Paint) => (s.isEmpty() ? s : tagged(own, s, paint, ACCENT_MARK, 'frame'));

/** How far up from the back each layer reaches, as a share of the sheet's thickness. */
const WEB = 0.6, GUSSET = 0.8;
/** The rivets: their radius and how proud they stand. */
export const rivet = () => ({ r: Math.max(0.5, 0.6 * detailScale()), high: Math.max(0.3, 0.4 * detailScale()) });

/** Everything drawn on one sheet of steelwork. */
export interface Sheet {
  /** Members the full thickness of the sheet, and the webs sunk in them. */
  full: Ring[];
  webs: Ring[];
  /** Angles and bars, set back; gussets and splice plates over them. */
  bars: Ring[];
  plates: Ring[];
  rivets: Vec2[];
}
export const sheet = (): Sheet => ({ full: [], webs: [], bars: [], plates: [], rivets: [] });
/** An I-section from a to c: its flanges `edge` wide, its web between them, `end` short of its ends. */
export function section(s: Sheet, a: Vec2, c: Vec2, wide: number, edge: number, end = edge) {
  s.full.push(barRing(a, c, wide));
  const l = Math.hypot(c[0] - a[0], c[1] - a[1]), d = [(c[0] - a[0]) / l, (c[1] - a[1]) / l];
  if (wide - 2 * edge > 0.6 && l > 2 * end + 0.6) s.webs.push(barRing([a[0] + d[0] * end, a[1] + d[1] * end], [c[0] - d[0] * end, c[1] - d[1] * end], wide - 2 * edge));
}
/** Rivets in a row, about `pitch` apart, the first and the last at its ends. */
export function rivetRow(s: Sheet, a: Vec2, c: Vec2, pitch: number) {
  const n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / pitch));
  for (let j = 0; j <= n; j++) s.rivets.push([a[0] + ((c[0] - a[0]) * j) / n, a[1] + ((c[1] - a[1]) * j) / n]);
}
/** A three-cornered gusset in the corner at p, `size` along both members, `du` and `dv` the way into the bay. */
export function gusset(s: Sheet, [u, v]: Vec2, du: number, dv: number, size: number) {
  const cut = size * 0.3, r = rivet().r;
  s.plates.push([[u, v], [u + du * size, v], [u + du * size, v + dv * cut], [u + du * cut, v + dv * size], [u, v + dv * size]]);
  if (size > 5.5 * r) s.rivets.push([u + du * (size - 1.6 * r), v + dv * 1.5 * r], [u + du * 1.5 * r, v + dv * (size - 1.6 * r)], [u + du * 1.5 * r, v + dv * 1.5 * r]);
}

/** A run of numbers from 0 to 1, always the same for the same seed. */
export function chances(seed: number) {
  let s = (seed * 7919 + 104729) % 2147483647;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
/** Rust that has eaten into a sheet: blots, more and larger the more it is worn. */
export function blots([u0, v0, u1, v1]: readonly number[], wear: number, seed: number): Ring[] {
  const k = detailScale(), next = chances(seed), n = Math.round(((u1 - u0) * (v1 - v0) * wear) / (9000 * k * k));
  return Array.from({ length: Math.min(240, n) }, () => {
    const c: Vec2 = [u0 + next() * (u1 - u0), v0 + next() * (v1 - v0)], r = (0.7 + next() * (1 + wear / 35)) * k, long = 1 + next();
    return Array.from({ length: 9 }, (_, j): Vec2 => { const q = r * (0.65 + next() * 0.6), a = (j * 2 * Math.PI) / 9; return [c[0] + q * Math.cos(a), c[1] + q * long * Math.sin(a)]; });
  });
}

const all = (T: Tools, rings: readonly Ring[]): CrossSection => T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r))));
/**
 * A sheet made `thick`: u along a, v along b from `origin`, its back in that
 * plane and its face out along `dir`. `within`: what is outside it is cut off,
 * for a sheet in pieces.
 */
export function steelSheet(T: Tools, s: Sheet, thick: number, a: Vec3, b: Vec3, origin: Vec3, dir: Vec3, { within, wear = 0, seed = 1, holes = [], paint }: { within?: readonly number[]; wear?: number; seed?: number; holes?: readonly Ring[]; paint?: Paint } = {}): Manifold {
  const { own } = T, { Manifold } = T.wasm, R = rivet();
  const room = within && T.poly(rect(within[0], within[1], within[2], within[3])), kept = (cs: CrossSection) => (room ? own(cs.intersect(room)) : cs);
  const up = (cs: CrossSection, from: number, to: number) => T.sweep(cs, a, b, origin, dir, from, to);
  const full = kept(all(T, s.full)), out: Manifold[] = [];
  let body = up(full, 0, thick);
  if (s.webs.length) body = own(body.subtract(up(all(T, s.webs), thick * WEB, thick + 1)));
  out.push(body);
  let area = full;
  for (const [rings, high] of [[s.bars, WEB], [s.plates, GUSSET]] as const) {
    if (!rings.length) continue;
    const cs = kept(all(T, rings));
    if (cs.isEmpty()) continue;
    out.push(up(cs, 0, thick * high));
    area = own(area.add(cs));
  }
  let solid = own(Manifold.union(out));
  if (s.rivets.length) {
    // Only those wholly on it: over an edge a rivet would hang in the air.
    const inner = own(area.offset(-R.r - 0.05, 'Miter', 2)), dots = s.rivets.map(([u, v]) => own(own(T.wasm.CrossSection.circle(R.r, 12)).translate([u, v])));
    const on = own(T.wasm.CrossSection.union(dots)).decompose().map(own).filter((d) => own(d.intersect(inner)).area() > d.area() * 0.3 && own(d.subtract(area)).area() < 1e-4);
    // Down to the back, so that they stand on whatever is under them.
    if (on.length) solid = own(solid.add(up(own(T.wasm.CrossSection.union(on)), 0.05, thick + R.high - 0.1)));
  }
  if (holes.length) solid = own(solid.subtract(up(all(T, holes), -1, thick + 2)));
  solid = coat(own, solid, paint);
  if (wear > 0) {
    const { min, max } = full.bounds(), rust = blots([min[0], min[1], max[0], max[1]], wear, seed), deep = Math.min(0.35, thick * 0.15);
    if (rust.length) solid = own(solid.subtract(accent(own, up(all(T, rust), thick - deep, thick + 2), 'rust')));
    // In the webs too, clear of all that stands on them.
    if (s.webs.length) {
      const taken = [...s.bars, ...s.plates], web = own(kept(all(T, s.webs)).offset(-0.25, 'Miter', 2)), open = taken.length ? own(web.subtract(own(all(T, taken).offset(0.25, 'Miter', 2)))) : web;
      const spots = blots([min[0], min[1], max[0], max[1]], wear * 1.3, seed + 7), dots = s.rivets.map(([u, v]) => T.poly(rect(u - R.r - 0.1, v - R.r - 0.1, u + R.r + 0.1, v + R.r + 0.1)));
      const eaten = own(all(T, spots).intersect(dots.length ? own(open.subtract(own(T.wasm.CrossSection.union(dots)))) : open));
      if (!eaten.isEmpty()) solid = own(solid.subtract(accent(own, up(eaten, thick * WEB - deep, thick * WEB + 0.2), 'rust')));
    }
  }
  return solid;
}
