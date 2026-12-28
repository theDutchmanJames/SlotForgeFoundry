// Shapes the building kits share: boxes, outlines swept along an axis, and
// railing panels that print flat and push into pockets along an edge. Each
// solid made is handed to `own`, which keeps it for cleaning up.
import { railingPanel, type RailingStyle } from './railing-panel.ts';
import type { Mat4 } from 'manifold-3d';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

/** A railing panel's sizes, in mm: see `railing` in kitShapes. */
export interface RailingSpec {
  band: number;
  thick: number;
  height: number;
  post: number;
  tab: number;
  /** How it is drawn between its posts (railing-panel.ts); bars if left out. */
  style?: RailingStyle;
}
/** Where a railing panel stands: see `railing` in kitShapes. */
export interface RailingPlace {
  from: Vec2;
  dir: Vec2;
  len: number;
  inward: Vec2;
  z: number;
  inset: number;
  spec: RailingSpec;
}
/** A braced frame's sizes, in mm: see `truss` in kitShapes. */
export interface TrussSpec {
  member: number;
  brace: number;
  bay: number;
  tab: Vec2;
  foot?: boolean;
}
/** The shapes kitShapes makes. */
export type KitShapes = ReturnType<typeof kitShapes>;

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function kitShapes(wasm: Wasm, own: Own) {
  const { Manifold, CrossSection } = wasm;
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => own(Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]));
  /** An outline, whichever way round it is written: counter-clockwise, or it would be empty. */
  const poly = (pts: Ring) => {
    let twice = 0;
    for (let i = 0; i < pts.length; i++) twice += pts[i][0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * pts[i][1];
    return own(new CrossSection([twice < 0 ? [...pts].reverse() : pts], 'Positive'));
  };
  /** An outline (or a cross-section) in the plane of a and b from `origin`, swept along `dir` from `from` to `to`. */
  const sweep = (shape: Ring | CrossSection, a: Vec3, b: Vec3, origin: Vec3, dir: Vec3, from: number, to: number) => {
    const cs = Array.isArray(shape) ? poly(shape) : shape;
    const c = cross(a, b),
      ahead = c[0] * dir[0] + c[1] * dir[1] + c[2] * dir[2] > 0;
    const o = origin.map((v, i) => v + dir[i] * (ahead ? from : to)) as Vec3;
    return own(own(cs.extrude(to - from)).transform([...a, 0, ...b, 0, ...c, 0, ...o, 1]));
  };
  /**
   * A railing panel standing along an edge, in the style of `spec`, two tabs
   * down into pockets; its outer face is on the far side from `inward`.
   * It runs from `from` along `dir` for `len`, `inset` in from the edge
   * towards `inward`, standing on `z`. Returns the panel and its pockets.
   */
  const railing = ({ from, dir, len, inward, z, inset, spec: R }: RailingPlace) => {
    const B = (u0: number, v0: number, w0: number, u1: number, v1: number, w1: number) => own(Manifold.cube([u1 - u0, v1 - v0, w1 - w0]).translate([u0, v0, w0]));
    const bits = [railingPanel(wasm, own, R.style ?? 'bars', { len, height: R.height, band: R.band, thick: R.thick, post: R.post })];
    // Its two tabs, a fifth of the way in from each end, wholly under the panel; shorter
    // under a short one, so their pockets leave the deck's edge in one piece.
    const half = Math.min(3, len / 6),
      // At least 1 mm of the deck stays beside a pocket's end, where the panel is long enough.
      in0 = Math.max(Math.min(3, len / 4), 0.2 * len, Math.min(half + 1.2, len / 2 - half - 0.8)),
      at = [in0, len - in0];
    for (const u of at) bits.push(B(u - half, -R.tab, 0, u + half, 0.01, R.thick));
    // u along the edge, v up, w in from it.
    const frame: Mat4 = [dir[0], dir[1], 0, 0, 0, 0, 1, 0, inward[0], inward[1], 0, 0, from[0] + inward[0] * inset, from[1] + inward[1] * inset, z, 1];
    const place = (solid: Manifold) => own(solid.transform(frame));
    const panel = place(own(Manifold.union(bits)));
    const pockets = at.map((u) => place(B(u - half - 0.2, -R.tab - 0.2, -0.2, u + half + 0.2, 0.5, R.thick + 0.2)));
    return { panel, pockets };
  };
  /**
   * A braced frame in its own plane (u along it, v up), as an outline: legs
   * at its ends and between its bays, a chord at the foot and at the top, an
   * X of braces in each bay; tabs on top (and under it, if `foot`), a
   * quarter of the way in from each end. Returns the outline and where the tabs are.
   */
  const truss = (len: number, high: number, { member: M, brace, bay, tab: [tl, th], foot = false }: TrussSpec) => {
    const bays = Math.max(1, Math.ceil((len - M) / bay));
    const legs = Array.from({ length: bays + 1 }, (_, k) => (k * (len - M)) / bays);
    const bits = [poly([[0, 0], [len, 0], [len, M], [0, M]]), poly([[0, high - M], [len, high - M], [len, high], [0, high]])];
    for (const u of legs) bits.push(poly([[u, 0], [u + M, 0], [u + M, high], [u, high]]));
    const b = brace / 2;
    const bar = (a: Vec2, c: Vec2) => {
      const d: Vec2 = [c[0] - a[0], c[1] - a[1]],
        l = Math.hypot(...d),
        n = [(-d[1] / l) * b, (d[0] / l) * b];
      return poly([[a[0] - n[0], a[1] - n[1]], [c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]);
    };
    for (let k = 0; k < bays; k++) {
      const u0 = legs[k] + M,
        u1 = legs[k + 1],
        v0 = M,
        v1 = high - M;
      const inside = poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
      bits.push(own(own(CrossSection.union([bar([u0, v0], [u1, v1]), bar([u0, v1], [u1, v0])])).intersect(inside)));
    }
    const tabs = [0.25 * len, 0.75 * len];
    for (const u of tabs) {
      bits.push(poly([[u - tl / 2, high - 0.01], [u + tl / 2, high - 0.01], [u + tl / 2, high + th], [u - tl / 2, high + th]]));
      if (foot) bits.push(poly([[u - tl / 2, -th], [u + tl / 2, -th], [u + tl / 2, 0.01], [u - tl / 2, 0.01]]));
    }
    return { shape: own(CrossSection.union(bits)), tabs };
  };
  return { box, poly, sweep, railing, truss };
}
