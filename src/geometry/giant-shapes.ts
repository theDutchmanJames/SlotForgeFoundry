// Giant shapes for the roof of a stall or a diner: a doughnut, an ice cream, a
// bottle, a cup with a straw and a burger. Each is half round with a flat back,
// so that it prints lying on that back without supports, and stands on a foot
// of its own. Made round x = 0 with the back at y = 0, facing -y, up from z = 0.
import { painted } from './building-texture.ts';
import { RACING_GIANTS, RACING_SHARE, racingGiant, type RacingGiant } from './signs-giants.ts';
import { paintKey } from './wall-paints.ts';
import { kitShapes } from './kit-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

export const GIANTS = Object.freeze([['doughnut', 'Doughnut'], ['icecream', 'Ice cream'], ['bottle', 'Bottle'], ['cup', 'Cup with a straw'], ['burger', 'Burger'], ...RACING_GIANTS] as const);
export type Giant = (typeof GIANTS)[number][0];
/** Width and depth of each as a share of its height. */
const SHARE: Readonly<Record<Giant, Vec2>> = Object.freeze({ doughnut: [1.02, 0.2], icecream: [0.6, 0.3], bottle: [0.36, 0.18], cup: [0.56, 0.26], burger: [1.3, 0.62], ...RACING_SHARE });
/** What one takes on the roof: wide and deep, mm. */
export const giantSize = (kind: Giant, high: number): Vec2 => { const [w, d] = SHARE[kind], k = detailScale(); return [Math.max(w * high, 14 * k), d * high + 1.5 * k]; };

export function giantShape(wasm: Wasm, own: Own, kind: Giant, H: number): Manifold {
  const { Manifold } = wasm, { box, sweep } = kitShapes(wasm, own), k = detailScale();
  const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0], Y: Vec3 = [0, 1, 0];
  const union = (...s: Manifold[]) => own(Manifold.union(s));
  const foot = 2.4 * k, h = H - foot + 0.6 * k, z0 = foot - 0.6 * k;
  const front = (s: Manifold) => own(s.trimByPlane([0, -1, 0], 0));
  /** Turned round the upright axis: [radius, height] from the foot up, as shares of h. */
  const turned = (pts: Ring, n = 64) => front(own(Manifold.revolve([pts.map(([r, z]): Vec2 => [r * h, z * h])], n).translate([0, 0, z0])));
  const ball = (x: number, z: number, r: number, squash = 1) => front(own(own(Manifold.sphere(r * h, 48).scale([1, 1, squash])).translate([x * h, 0, z0 + z * h])));
  const door = (s: Manifold) => painted(own, s, 'door'), trim = (s: Manifold) => painted(own, s, 'trim');
  const parts: Manifold[] = [], racing = RACING_GIANTS.some(([id]) => id === kind);
  if (racing) parts.push(...racingGiant(kind as RacingGiant, {
    h, z0, k, turned, door, trim, union: (...s) => (s.length === 1 ? s[0] : union(...s)), dark: (s) => painted(own, s, paintKey('black')), steel: (s) => painted(own, s, paintKey('grey')),
    flat: (r, from, to) => sweep(r.map(([x, z]): Vec2 => [x * h, z0 + z * h]), X, Z, O, [0, -1, 0], from * h, to * h), minus: (a, ...cuts) => own(a.subtract(cuts.length === 1 ? cuts[0] : union(...cuts))), both: (a, b) => own(a.intersect(b)),
  }));
  else if (kind === 'doughnut') {
    // Half of a ring, and icing with a wavy edge a little further out.
    const R = 0.33, r = 0.165, ring = (grow: number) => front(own(own(Manifold.revolve([Array.from({ length: 32 }, (_, i): Vec2 => { const a = (i * Math.PI) / 16; return [R * h + (r * h + grow) * Math.cos(a), (r * h + grow) * Math.sin(a)]; })], 96).rotate([90, 0, 0])).translate([0, 0, z0 + h / 2])));
    const wave: Ring = Array.from({ length: 96 }, (_, i): Vec2 => { const a = (i * Math.PI) / 48, q = (R + r * (0.62 + 0.16 * Math.sin(a * 9))) * h; return [q * Math.cos(a), z0 + h / 2 + q * Math.sin(a)]; }), hole: Ring = Array.from({ length: 96 }, (_, i): Vec2 => { const a = (i * Math.PI) / 48, q = (R - r * (0.66 + 0.12 * Math.sin(a * 7))) * h; return [q * Math.cos(a), z0 + h / 2 + q * Math.sin(a)]; });
    const icing = own(own(ring(0.7 * k).intersect(sweep(wave, X, Z, O, Y, -h, -0.35 * r * h))).subtract(sweep(hole, X, Z, O, Y, -h - 1, 1)));
    parts.push(ring(0), door(icing));
    // Sprinkles, each lying another way.
    const sprinkles: Manifold[] = [];
    for (let i = 0; i < 22; i++) {
      const a = i * 2.399, q = (R + 0.075 * Math.sin(i * 1.7)) * h, deep = Math.sqrt(Math.max(0, (r * h + 0.7 * k) ** 2 - (q - R * h) ** 2)), w = Math.max(0.45, Math.min(0.6 * k, 0.014 * h)), long = Math.min(2 * k, 0.045 * h);
      sprinkles.push(own(own(box(-long, -deep - 0.5 * k, -w, long, -deep + 0.9 * k, w).rotate([0, (i * 71) % 180, 0])).translate([q * Math.cos(a), 0, z0 + h / 2 + q * Math.sin(a)])));
    }
    parts.push(trim(union(...sprinkles)));
  } else if (kind === 'icecream') {
    // A waffle cone with crossed grooves, three scoops and a cherry.
    const cone = turned([[0, 0], [0.055, 0], [0.22, 0.5], [0.255, 0.5], [0.255, 0.56], [0, 0.56]]), lines: Manifold[] = [];
    for (let i = -7; i <= 7; i++) for (const q of [-1, 1]) lines.push(sweep([[(i * 0.075 - 0.4) * h, z0 - 0.2 * h], [(i * 0.075 - 0.4) * h + 0.5, z0 - 0.2 * h], [(i * 0.075 + 0.4) * h + 0.5, z0 + 0.62 * h], [(i * 0.075 + 0.4) * h, z0 + 0.62 * h]].map(([u, v]): Vec2 => [q * u, v]), X, Z, O, Y, -h, 1));
    const inner = turned([[0, 0], [0.055 - 0.4 / h, 0], [0.22 - 0.4 / h, 0.5], [0, 0.5]]), cuts = own(own(union(...lines).intersect(box(-h, -h, z0 + 0.03 * h, h, -0.6, z0 + 0.49 * h))).subtract(inner));
    parts.push(own(cone.subtract(cuts)), door(ball(-0.12, 0.62, 0.155)), trim(ball(0.12, 0.62, 0.155)), trim(ball(0, 0.79, 0.15)), door(ball(0, 0.955, 0.045)));
  } else if (kind === 'bottle') {
    const body: Ring = [[0, 0], [0.155, 0], [0.17, 0.02], [0.17, 0.2], [0.155, 0.28], [0.155, 0.4], [0.17, 0.5], [0.15, 0.6], [0.07, 0.76], [0.06, 0.9], [0, 0.9]];
    parts.push(door(turned(body)), trim(turned([[0, 0.22], [0.165, 0.22], [0.165, 0.46], [0, 0.46]])), trim(turned([[0, 0.89], [0.075, 0.89], [0.075, 0.99], [0.06, 1], [0, 1]])));
  } else if (kind === 'cup') {
    const at = (z: number) => 0.17 + 0.08 * (z / 0.7);
    parts.push(turned([[0, 0], [at(0), 0], [at(0.7), 0.7], [0, 0.7]]), door(turned([[0, 0.2], [at(0.2) + 0.012, 0.2], [at(0.5) + 0.012, 0.5], [0, 0.5]])), trim(turned([[0, 0.69], [0.275, 0.69], [0.275, 0.73], [0.24, 0.76], [0, 0.78]])));
    // The straw leans: a flat-backed bar, bent over at the top.
    const w = Math.max(0.028 * h, 0.9 * k), bar: Ring = [[0.03 * h - w, z0 + 0.74 * h], [0.03 * h + w, z0 + 0.74 * h], [0.1 * h + w, z0 + 0.93 * h], [0.23 * h, z0 + 0.96 * h], [0.23 * h, z0 + 0.96 * h + 2 * w], [0.1 * h - w, z0 + 0.96 * h + 1.4 * w]];
    parts.push(door(sweep(bar, X, Z, O, Y, -1.6 * w, 0)));
  } else {
    // Buns with a patty, cheese and lettuce between them.
    parts.push(turned([[0, 0], [0.56, 0], [0.6, 0.06], [0.6, 0.2], [0.56, 0.24], [0, 0.24]]), door(turned([[0, 0.23], [0.61, 0.23], [0.625, 0.27], [0.625, 0.36], [0.61, 0.4], [0, 0.4]])), trim(turned([[0, 0.39], [0.63, 0.39], [0.63, 0.45], [0, 0.45]])));
    parts.push(turned([[0, 0.44], [0.6, 0.44], [0.6, 0.55], ...Array.from({ length: 12 }, (_, i): Vec2 => { const a = ((i + 1) * Math.PI) / 24; return [0.6 * Math.cos(a), 0.55 + 0.44 * Math.sin(a)]; })]));
    const seeds: Manifold[] = [];
    for (let i = 0; i < 16; i++) {
      const a = 0.35 + ((i * 0.618) % 1) * 0.75, b = Math.PI * (0.2 + (0.6 * (i + 0.5)) / 16), r = 0.6 * Math.cos(a) * h;
      seeds.push(front(own(own(Manifold.sphere(0.03 * h, 16).scale([0.8, 0.8, 1.3])).translate([-r * Math.cos(b), -r * Math.sin(b), z0 + (0.55 + 0.44 * Math.sin(a)) * h]))));
    }
    parts.push(trim(union(...seeds)));
  }
  const [w, d] = giantSize(kind, H);
  return union(box(-Math.min(w * 0.42, 0.4 * h), -d + 0.5 * k, 0, Math.min(w * 0.42, 0.4 * h), 0, foot), ...parts);
}
