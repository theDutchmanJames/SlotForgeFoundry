// What the detailed props are drawn with. A prop that prints lying down is
// built as a relief: every piece reaches from its own front all the way to
// the face on the plate, so nothing hangs over air however deep the steps.
// The colours of a part: its own (`main`) with its `trim` and `door`, and the
// first of any other by name (`accent`): PROP_COLOURS in building-colours.ts.

import { ACCENT_MARK, painted, tagged } from './building-texture.ts';
import { raisedText } from './lettering.ts';
import type { PropContext } from './props-more.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Vec2, Vec3 } from '../types.ts';

export type PropTools = ReturnType<typeof propTools>;

export const rect = (x0: number, z0: number, x1: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** A circle as a polygon: centre, radius. */
export const circle = (u: number, v: number, r: number, n = 40): Vec2[] => Array.from({ length: n }, (_, k): Vec2 => [u + r * Math.cos((2 * Math.PI * k) / n), v + r * Math.sin((2 * Math.PI * k) / n)]);
/** A rectangle with round corners. */
export const soft = (x0: number, z0: number, x1: number, z1: number, r: number): Vec2[] =>
  ([[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]] as Vec3[]).flatMap(([x, z, q]) => Array.from({ length: 7 }, (_, k): Vec2 => [x + r * Math.cos(((q + k / 6) * Math.PI) / 2), z + r * Math.sin(((q + k / 6) * Math.PI) / 2)]));
/**
 * The width to draw a bar with that stands free: as given at 1:32 and larger,
 * and below that no thinner than two lines of a nozzle once the prop is scaled.
 */
export const stout = (w: number) => { const f = detailScale(); return f < 1 ? Math.max(w, 0.8 / f) : w; };
/** A bar from one point to another, w wide. */
export const bar = ([a, b]: Vec2, [c, d]: Vec2, w: number): Vec2[] => {
  const l = Math.hypot(c - a, d - b),
    u = (-(d - b) / l) * (w / 2),
    v = ((c - a) / l) * (w / 2);
  return [[a - u, b - v], [c - u, d - v], [c + u, d + v], [a + u, b + v]];
};
/** The four sides of a frame, w wide. */
export const frame = (x0: number, z0: number, x1: number, z1: number, w: number) => [rect(x0, z0, x1, z0 + w), rect(x0, z1 - w, x1, z1), rect(x0, z0, x0 + w, z1), rect(x1 - w, z0, x1, z1)];
/** n numbers, evenly from a to b. */
export const evenly = (n: number, a: number, b: number) => Array.from({ length: n }, (_, k) => (n > 1 ? a + ((b - a) * k) / (n - 1) : (a + b) / 2));

export function propTools(ctx: PropContext) {
  const { W, D, H, box, sweep, turned, minus, union, own, wasm } = ctx;
  const { Manifold } = wasm;
  const main = (kind: string, ...solids: Manifold[]) => tagged(own, union(...solids), kind, 0, 'prop');
  const trim = (...solids: Manifold[]) => painted(own, union(...solids), 'trim');
  const door = (...solids: Manifold[]) => painted(own, union(...solids), 'door');
  const accent = (kind: string, ...solids: Manifold[]) => tagged(own, union(...solids), kind, ACCENT_MARK, 'prop');
  /** Outlines seen from the front [x, z], from depth y0 to y1. */
  const slab = (y0: number, y1: number, ...outlines: Vec2[][]) => union(...outlines.map((o) => sweep(o, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y0, y1)));
  /** Relief: outlines from y0 to the back, which lies on the plate. */
  const F = (y0: number, ...outlines: Vec2[][]) => slab(y0, D, ...outlines);
  /** Cut from the front down to y1. */
  const cut = (y1: number, ...outlines: Vec2[][]) => slab(-2, y1, ...outlines);
  /** Outlines seen from the side [y, z], from x0 to x1. */
  const across = (x0: number, x1: number, ...outlines: Vec2[][]) => union(...outlines.map((o) => sweep(o, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0, x1)));
  /** Relief for a prop lying on its left side: outlines from there up to x1. */
  const S = (x1: number, ...outlines: Vec2[][]) => across(0, x1, ...outlines);
  /** An upright round thing, axis at (cx, cy), in a part lying on its back: filled behind to the plate. `profile` is [radius, z] going up. */
  const upright = (cx: number, cy: number, profile: Vec2[]) => {
    const last = profile.length - 1;
    // Cut off flat at the plate, where it is rounder than the part is deep.
    const round = own(turned([[0, profile[0][1]], ...profile, [0, profile[last][1]]], cx, cy).intersect(box(cx - 50, cy - 50, -1, cx + 50, D, H + 50)));
    return union(round, slab(cy, D, [...profile.map(([r, z]): Vec2 => [cx + r, z]), ...[...profile].reverse().map(([r, z]): Vec2 => [cx - r, z])]));
  };
  /** A round bar across, in a part lying on its back. */
  const rod = (z: number, cy: number, r: number, x0: number, x1: number) => union(across(x0, x1, circle(cy, z, r, 24)), box(x0, cy, z - r, x1, D, z + r));
  /** Something turned about an axis along x through (y, z): `profile` is [radius, x]. */
  const axle = (y: number, z: number, profile: Vec2[]) => own(own(turned(profile, 0, 0).rotate([0, 90, 0])).translate([0, y, z]));
  /** Letters raised on a face that looks to the front at depth y, their middle at (x, z). */
  const text = (s: string, x: number, z: number, h: number, y: number, high = 0.6) => own(raisedText(wasm, own, s, h, [0, 0], -0.1, high).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, x, y, z, 1]));
  /** `piece` in a colour of its own, flush in `body`. */
  const inlay = (body: Manifold, ...pieces: Manifold[]) => union(minus(body, ...pieces), ...pieces);
  /** Slanted stripes in a rectangle, from y0 to y1. */
  const hazard = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, pitch = 3) => {
    const h = z1 - z0,
      bars: Vec2[][] = [];
    for (let x = x0 - h; x < x1; x += pitch) bars.push([[x, z0], [x + pitch / 2, z0], [x + pitch / 2 + h, z1], [x + h, z1]]);
    return own(slab(y0, y1, ...bars).intersect(box(x0, y0 - 1, z0, x1, y1 + 1, z1)));
  };
  /** Upright grooves round something turned: r at their bottom, sloping out at both ends. */
  const flutes = (n: number, r: number, w: number, z0: number, z1: number, cx = W / 2, cy = D / 2, off = 0) => {
    const e = 1.5;
    const one = own(Manifold.hull(([[r, z0], [r, z1], [r + e, z1 + e], [r + e, z0 - e]] as Vec2[]).flatMap(([x, z]): Vec3[] => [[x, -w / 2, z], [x, w / 2, z]])));
    return Array.from({ length: n }, (_, k) => own(own(one.rotate([0, 0, ((k + off) * 360) / n])).translate([cx, cy, 0])));
  };
  /** A groove round an upright block at height z, its sides at 45 degrees. */
  const course = (z: number, x0: number, y0: number, x1: number, y1: number, d = 0.35) => {
    const v = (a: Vec2, b: Vec2, [nx, ny]: Vec2) => own(Manifold.hull([a, b].flatMap(([x, y]): Vec3[] => [[x + nx * d, y + ny * d, z], [x - nx * 0.1, y - ny * 0.1, z - d - 0.1], [x - nx * 0.1, y - ny * 0.1, z + d + 0.1]])));
    return [v([x0 - 1, y0], [x1 + 1, y0], [0, 1]), v([x0 - 1, y1], [x1 + 1, y1], [0, -1]), v([x0, y0 - 1], [x0, y1 + 1], [1, 0]), v([x1, y0 - 1], [x1, y1 + 1], [-1, 0])];
  };
  /** A block with its top edges taken off. */
  const block = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c = 0.6) =>
    own(Manifold.hull([[0, z0], [0, z1 - c], [c, z1]].flatMap(([e, z]): Vec3[] => [[x0 + e, y0 + e, z], [x1 - e, y0 + e, z], [x1 - e, y1 - e, z], [x0 + e, y1 - e, z]])));
  /** A cylinder standing on z0. */
  const cyl = (x: number, y: number, z0: number, z1: number, r: number, r1 = r, n = 32) => own(own(Manifold.cylinder(z1 - z0, r, r1, n)).translate([x, y, z0]));
  /** A foot with a socket for a post pw by pd (right through it when it is thin), bolted down at its corners. */
  const foot = (kind: string, fw: number, fd: number, fh: number, pw: number, pd: number, cx = W / 2, cy = D / 2) => {
    const bolts = [-1, 1].flatMap((i) => [-1, 1].map((j) => cyl(cx + i * (fw / 2 - 1.5), cy + j * (fd / 2 - 1.1), fh - 0.51, fh + 0.4, 0.6, 0.6, 6)));
    const socket = box(cx - pw / 2 - 0.2, cy - pd / 2 - 0.2, fh > 2 ? 1 : -1, cx + pw / 2 + 0.2, cy + pd / 2 + 0.2, fh + 1);
    return union(main(kind, minus(block(cx - fw / 2, cy - fd / 2, 0, cx + fw / 2, cy + fd / 2, fh, 0.6), socket)), trim(...bolts));
  };
  return { main, trim, door, accent, slab, F, cut, across, S, upright, rod, axle, text, inlay, hazard, flutes, course, block, cyl, foot, W, D, H };
}
