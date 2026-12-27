// What the promenade and the pier share: lamp posts that print flat, planks,
// and a railing along any side of a deck.
import { clean } from './tall-shapes.ts';
import { cloth, dyed } from './paddock-awning.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { rect, thick } from './plain-shapes.ts';
import { RAILING_STYLES, railingPanel, type RailingStyle } from './railing-panel.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const LAMPS: [string, string][] = [['two', 'With two globes'], ['one', 'With one globe'], ['hook', 'Curved, a lamp each side']];
export const DECK_RAILS: [string, string][] = [['none', 'None'], ...RAILING_STYLES.map(([id, label]): [string, string] => [id, label])];
export const PAINTS: [string, string][] = [['white', 'White'], ['black', 'Black iron'], ['green', 'Green'], ['blue', 'Blue'], ['red', 'Red'], ['wood', 'Bare wood']];
/** How tall a lamp post is. */
export const lampHigh = () => 104 * detailScale();
/** A lamp post in outline, standing at `at` and facing the front (or, turned, a side); it lies flat to print. */
export function lampPost(T: Tools, [x, y]: Vec2, z: number, kind: string, paint: string, across = false): Manifold {
  const k = T.k * 1.9, { CrossSection } = T.wasm, H = lampHigh(), w = Math.max(1.6, 1.5 * k), t = Math.max(1.8, 1.5 * k), r = Math.max(2, 2.7 * k), disc = (u: number, v: number, q: number) => T.own(T.own(CrossSection.circle(q, 28)).translate([u, v]));
  const arc = (c: Vec2, q: number, a0: number, a1: number, m: number): Ring => { const n = 14, at = (s: number, j: number): Vec2 => { const a = ((a0 + ((a1 - a0) * j) / n) * Math.PI) / 180; return [c[0] + s * Math.cos(a), c[1] + s * Math.sin(a)]; }; return [...Array.from({ length: n + 1 }, (_, j) => at(q + m / 2, j)), ...Array.from({ length: n + 1 }, (_, j) => at(q - m / 2, n - j))]; };
  const iron = [rect(-2.6 * k - 0.4, 0, 2.6 * k + 0.4, 1.6 * k), rect(-1.8 * k, 0, 1.8 * k, 7 * k), rect(-1.4 * k, 7 * k - 0.1, 1.4 * k, 8.4 * k), rect(-w / 2, 0, w / 2, H * (kind === 'one' ? 0.82 : 0.86)), rect(-w * 0.9, H * 0.45, w * 0.9, H * 0.45 + 1.4 * k)].map(T.poly), globes: ReturnType<Tools['poly']>[] = [];
  if (kind === 'one') { iron.push(T.poly([[-w * 0.5, H * 0.8], [w * 0.5, H * 0.8], [r * 0.9, H * 0.86], [-r * 0.9, H * 0.86]]), T.poly(rect(-0.5, H * 0.86 + r * 1.5, 0.5, H * 0.86 + r * 2.7))); globes.push(disc(0, H * 0.86 + r * 0.9, r)); }
  else for (const d of [-1, 1]) {
    const u = d * 6.4 * k;
    if (kind === 'two') { iron.push(T.poly(arc([0, H * 0.84], 6.4 * k, d < 0 ? 180 : 0, d < 0 ? 270 : -90, w * 0.8)), T.poly(rect(u - w * 0.6, H * 0.83, u + w * 0.6, H * 0.85))); globes.push(disc(u, H * 0.85 + r * 0.9, r)); }
    else { iron.push(T.poly(arc([d * 3.6 * k, H * 0.85], 3.6 * k, 0, 180, w * 0.8)), T.poly([[d * 7.2 * k - w * 0.5, H * 0.86], [d * 7.2 * k + w * 0.5, H * 0.86], [d * 7.2 * k + r, H * 0.8], [d * 7.2 * k - r, H * 0.8]])); globes.push(T.own(disc(d * 7.2 * k, H * 0.8, r * 0.85).intersect(T.poly(rect(-99, 0, 99, H * 0.8 + 0.05))))); }
  }
  if (kind !== 'one') iron.push(T.poly([[-w * 0.7, H * 0.85], [w * 0.7, H * 0.85], [0.45, H * 0.95], [-0.45, H * 0.95]]));
  const lay = (cs: ReturnType<Tools['poly']>) => { const s = T.own(T.own(cs.extrude(t)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, t / 2, 0, 1])); return T.own((across ? T.own(s.rotate([0, 0, 90])) : s).translate([x, y, z])); };
  const glass = T.own(CrossSection.union(globes));
  // The globes reach a hair into the iron: what only touches may come apart.
  return T.union(cloth(T, lay(T.own(T.own(CrossSection.union(iron)).subtract(T.own(glass.offset(-0.06, 'Miter', 2))))), paint), dyed(T, lay(glass), paint === 'white' ? 'yellow' : 'white'));
}

/** How thick a railing on a deck is. */
export const railThick = () => thick(1.9, 1.4);
/** A length of railing on a deck: from `a` along x or y, its outside to the front, back, left or right. */
export function railRun(id: string, name: string, side: 'front' | 'back' | 'left' | 'right', [x, y]: Vec2, len: number, z: number, high: number, style: string, paint: string, apart: Vec3): PlainPart {
  const out = ({ front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] } as Record<string, Vec3>)[side];
  return {
    id, name, role: 'frame', pose: out, apart,
    make: (T) => {
      const { k } = T, m = railingPanel(T.wasm, T.own, style as RailingStyle, { len, height: high, band: Math.max(1.2, 1.8 * k), thick: railThick(), post: Math.max(2.4, 3 * k) }), at = z + 0.05;
      // Its outer face lies on the line given, the rest behind it.
      const s = side === 'front' ? m.transform([-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, x + len, y, at, 1]) : side === 'back' ? m.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, x, y, at, 1]) : side === 'left' ? m.transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x, y, at, 1]) : m.transform([0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, x, y + len, at, 1]);
      return cloth(T, clean(T, T.own(s)), paint);
    },
  };
}
/** Joints between planks across a deck along x, or along it. */
export function plankJoints(T: Tools, [x0, y0, x1, y1]: readonly number[], z: number, along: 'x' | 'y' = 'x'): Manifold[] {
  const wide = Math.max(2.6, 6 * T.k), long = along === 'x' ? x1 - x0 : y1 - y0, n = Math.max(1, Math.round(long / wide));
  return Array.from({ length: n - 1 }, (_, j) => { const u = (along === 'x' ? x0 : y0) + ((j + 1) * long) / n; return along === 'x' ? T.box(u - 0.25, y0 - 1, z - 0.45, u + 0.25, y1 + 1, z + 1) : T.box(x0 - 1, u - 0.25, z - 0.45, x1 + 1, u + 0.25, z + 1); });
}
/** A paved slab without the flakes its pattern leaves lying loose on it: its largest body. */
export function paved(T: Tools, s: Manifold): Manifold {
  const bodies = s.decompose().map(T.own);
  return bodies.length < 2 ? s : bodies.reduce((a, b) => (b.volume() > a.volume() ? b : a));
}
