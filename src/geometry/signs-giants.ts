// Giant shapes from racing for a roof, the makers' own way to say what they
// sell: a spark plug, a tyre, a piston, a helmet, an oil can and a trophy. As the
// others (giant-shapes.ts) each is half round with a flat back at y = 0, facing
// -y, and prints lying on it. Sizes are shares of its height h over its foot.
import type { Manifold, Ring, Vec2 } from '../types.ts';

export const RACING_GIANTS = [['sparkplug', 'Spark plug'], ['tyre', 'Tyre'], ['piston', 'Piston'], ['helmet', 'Helmet'], ['oilcan', 'Oil can'], ['trophy', 'Trophy']] as const;
export type RacingGiant = (typeof RACING_GIANTS)[number][0];
/** Width and depth as a share of the height. */
export const RACING_SHARE: Readonly<Record<RacingGiant, Vec2>> = { sparkplug: [0.4, 0.2], tyre: [1.02, 0.3], piston: [0.74, 0.37], helmet: [1.02, 0.42], oilcan: [0.96, 0.3], trophy: [0.84, 0.28] };
export interface GiantTools {
  h: number; z0: number; k: number;
  /** Turned round the upright axis: [radius, height], as shares of h. */
  turned: (pts: Ring, n?: number) => Manifold;
  /** An outline in x and z, shares of h, out from the back from one share to another. */
  flat: (r: Ring, from: number, to: number) => Manifold;
  door: (s: Manifold) => Manifold; trim: (s: Manifold) => Manifold; dark: (s: Manifold) => Manifold; steel: (s: Manifold) => Manifold;
  union: (...s: Manifold[]) => Manifold; minus: (a: Manifold, ...cuts: Manifold[]) => Manifold; both: (a: Manifold, b: Manifold) => Manifold;
}
const round = (x: number, z: number, r: number, n = 48, squash = 1): Ring => Array.from({ length: n }, (_, i): Vec2 => { const a = (i * 2 * Math.PI) / n; return [x + r * Math.cos(a), z + r * squash * Math.sin(a)]; });

export function racingGiant(kind: RacingGiant, G: GiantTools): Manifold[] {
  const { h, turned, flat, door, trim, dark, steel, union, minus } = G, line = Math.max(0.9 / h, 0.014);
  if (kind === 'sparkplug') {
    // Standing on its thread: a threaded end, a hexagon, a ribbed insulator with a coloured band, and its cap.
    const ribs: Ring = [[0, 0.44]], thread: Ring = [[0, 0]];
    const turns = Math.max(3, Math.min(9, Math.floor((0.2 * h) / 1.7)));
    for (let i = 0; i < turns; i++) { const z = 0.02 + (0.2 * i) / turns, p = 0.2 / turns; thread.push([0.1, z], [0.122, z + p * 0.3], [0.122, z + p * 0.6], [0.1, z + p * 0.9]); }
    thread.push([0.1, 0.24], [0, 0.24]);
    for (let i = 0; i < 4; i++) { const z = 0.68 + i * 0.055; if (!i) ribs.push([0.13, 0.44], [0.12, 0.68]); ribs.push([0.085, z + 0.012], [0.112, z + 0.024], [0.112, z + 0.04], [0.085, z + 0.052]); }
    ribs.push([0.075, 0.905], [0, 0.905]);
    return [steel(turned(thread)), steel(turned([[0, 0.225], [0.15, 0.225], [0.165, 0.245], [0.165, 0.27], [0, 0.27]])), steel(G.both(turned([[0, 0.265], [0.2, 0.265], [0.2, 0.4], [0.17, 0.42], [0, 0.42]], 6), turned([[0, 0.26], [0.19, 0.26], [0.2, 0.285], [0.2, 0.38], [0.18, 0.43], [0, 0.43]]))), steel(turned([[0, 0.41], [0.15, 0.41], [0.14, 0.455], [0, 0.455]])), trim(turned(ribs)), door(turned([[0, 0.5], [0.1375, 0.5], [0.1335, 0.61], [0, 0.61]])), steel(turned([[0, 0.89], [0.055, 0.89], [0.055, 0.915], [0.07, 0.93], [0.07, 0.985], [0.055, 1], [0, 1]]))];
  }
  if (kind === 'tyre') {
    // Facing you: a broad tyre with blocks cut into its edge, a line round its side, and a wheel of five spokes.
    const c = 0.5, blocks = Math.max(14, Math.min(36, Math.floor((Math.PI * h) / 5))), R = 0.5, ring = (a: number, b: number, d0: number, d1: number, n = 96) => minus(flat(round(0, c, a, n), d0, d1), flat(round(0, c, b, n), d0 - 0.1, d1 + 0.1));
    const cuts = Array.from({ length: blocks }, (_, i) => { const a = (i * 2 * Math.PI) / blocks, w = Math.max(0.5 / h, 0.011), p = (r: number, u: number): Vec2 => [r * Math.cos(a) - u * Math.sin(a), c + r * Math.sin(a) + u * Math.cos(a)]; return flat([p(R - 0.035, -w), p(R + 0.05, -w), p(R + 0.05, w), p(R - 0.035, w)], 0.05, 0.4); });
    const body = union(ring(R, 0.27, 0, 0.17), ring(R - 0.025, 0.27, 0.1, 0.205), ring(R - 0.06, 0.29, 0.1, 0.225));
    const spokes = Array.from({ length: 5 }, (_, i) => { const a = Math.PI / 2 + (i * 2 * Math.PI) / 5, p = (r: number, u: number): Vec2 => [r * Math.cos(a) - u * Math.sin(a), c + r * Math.sin(a) + u * Math.cos(a)]; return flat([p(0.02, -0.05), p(0.265, -0.032), p(0.265, 0.032), p(0.02, 0.05)], 0.02, 0.13); });
    return [dark(minus(body, ...cuts)), trim(ring(0.375 + line, 0.375 - line, 0.2, 0.225 + Math.max(0.5 / h, 0.01))), dark(flat(round(0, c, 0.28), 0, 0.05)), door(union(ring(0.285, 0.235, 0, 0.165), flat(round(0, c, 0.085), 0, 0.15), ...spokes)), steel(flat(round(0, c, 0.04, 6), 0.1, 0.15 + Math.max(0.6 / h, 0.02)))];
  }
  if (kind === 'piston') {
    // A crown with three rings in their grooves, the skirt with the pin through it, and the rod below.
    const crown = turned([[0, 0.5], [0.35, 0.5], [0.35, 0.985], [0.335, 1], [0, 1]]), groove = [0.9, 0.82, 0.74], g = Math.max(0.024, 0.9 / h);
    const cut = groove.map((z) => minus(turned([[0, z - g], [0.5, z - g], [0.5, z], [0, z]]), turned([[0, z - 0.2], [0.318, z - 0.2], [0.318, z + 0.2], [0, z + 0.2]])));
    const skirt = minus(crown, ...cut, flat([[-0.13, 0.49], [0.13, 0.49], [0.075, 0.58], [-0.075, 0.58]], 0.2, 1));
    const rod: Ring = [[-0.075, 0.6], [0.075, 0.6], [0.095, 0.2], [-0.095, 0.2]], big = round(0, 0.17, 0.165);
    return [steel(skirt), ...groove.map((z) => door(turned([[0, z - g - 0.001], [0.33, z - g - 0.001], [0.33, z + 0.001], [0, z + 0.001]]))), trim(union(minus(flat(rod, 0, 0.13), flat([[-0.04, 0.5], [0.04, 0.5], [0.052, 0.36], [-0.052, 0.36]], 0.075, 0.5)), flat(big, 0, 0.16), flat(round(0, 0.62, 0.1), 0, 0.352))), steel(union(minus(flat(round(0, 0.62, 0.075), 0.1, 0.37), flat(round(0, 0.62, 0.04), 0.33, 1)), minus(flat(round(0, 0.17, 0.09), 0.1, 0.185), flat(round(0, 0.17, 0.05), 0.12, 1)))), door(union(...[-1, 1].map((q) => flat([[q * 0.15 - 0.04, 0.1], [q * 0.15 + 0.04, 0.1], [q * 0.15 + 0.04, 0.23], [q * 0.15 - 0.04, 0.23]], 0, 0.1))))];
  }
  if (kind === 'helmet') {
    // From the side, looking to the right: a round shell, a stripe over it, the visor with its hinge, and a peak-less chin.
    const shell: Ring = [...Array.from({ length: 41 }, (_, i): Vec2 => { const a = Math.PI * 1.16 - (i * Math.PI * 1.12) / 40; return [0.47 * Math.cos(a), 0.52 + 0.48 * Math.sin(a)]; }), [0.49, 0.36], [0.485, 0.17], [0.44, 0.08], [0.2, 0.02], [-0.3, 0], [-0.41, 0.04], [-0.42, 0.2]];
    // Domed: layers that step in, each a little smaller, make a round side that prints without support.
    const inside = (r: Ring, s: number): Ring => r.map(([x, z]) => [x * s + 0.005 * (1 - s), 0.47 + (z - 0.47) * s]), steps = 16, dome = (r: Ring, deep: number, from = 0) => union(...Array.from({ length: steps }, (_, i) => { const u = (i + 1) / steps; return flat(inside(r, Math.sqrt(1 - (i / steps) ** 2 * 0.93)), from, deep * u); }));
    const all = dome(shell, 0.36), over = (r: Ring, up: number) => { const d = 1 + up; return G.both(dome(inside(shell, d), 0.36 + up), flat(r, 0, 1)); }, up = Math.max(0.45 / h, 0.016);
    const visor: Ring = [[0.02, 0.63], [0.6, 0.67], [0.6, 0.38], [0.09, 0.35], [0, 0.42]], strip: Ring = [[-0.6, 0.5], [-0.05, 0.71], [0.6, 0.8], [0.6, 0.91], [-0.08, 0.83], [-0.6, 0.62]], low: Ring = [[-0.6, 0.12], [0.6, 0.2], [0.6, 0.2 + 2.2 * line], [-0.6, 0.12 + 2.2 * line]];
    return [door(all), trim(over(strip, up)), trim(over(low, up)), dark(over(visor, up * 1.5)), steel(G.both(dome(inside(shell, 1 + up * 3), 0.36 + up * 3), flat(round(0.04, 0.5, 0.05), 0, 1)))];
  }
  if (kind === 'oilcan') {
    // A round can with a long spout and a handle, and a drop on its label.
    const spout: Ring = [[0.14, 0.6], [0.2, 0.52], [0.42, 0.86], [0.505, 0.9], [0.49, 0.94], [0.38, 0.92]], handle = minus(flat(round(-0.245, 0.42, 0.2, 48, 1.1), 0, 0.075), flat(round(-0.25, 0.42, 0.13, 48, 1.15), -0.1, 1));
    const drop: Ring = [[0, 0.52], ...Array.from({ length: 25 }, (_, i): Vec2 => { const a = 0.52 - (i * (Math.PI + 1.04)) / 24; return [0.082 * Math.cos(a), 0.31 + 0.082 * Math.sin(a)]; })];
    return [door(union(turned([[0, 0], [0.27, 0], [0.27, 0.55], [0.1, 0.76], [0.1, 0.86], [0, 0.86]]), handle)), door(flat(spout, 0, 0.07)), trim(turned([[0, 0], [0.284, 0], [0.284, 0.04], [0, 0.04]])), trim(turned([[0, 0.51], [0.284, 0.51], [0.284, 0.55], [0, 0.57]])), steel(turned([[0, 0.85], [0.12, 0.85], [0.12, 0.93], [0.1, 0.95], [0, 0.95]])), trim(G.both(turned([[0, 0.1], [0.284, 0.1], [0.284, 0.5], [0, 0.5]]), flat(drop, 0.05, 1)))];
  }
  // A cup on a stem with two handles, on a round foot over a dark block with a plate.
  const cup: Ring = [[0, 0.44], [0.06, 0.45], [0.16, 0.53], [0.22, 0.66], [0.25, 0.93], [0.275, 0.95], [0.275, 0.985], [0.25, 1], [0, 1]], grip = [-1, 1].map((q) => minus(flat(round(q * 0.265, 0.76, 0.15, 48, 1.05), 0, 0.07), flat(round(q * 0.265, 0.76, 0.092, 48, 1.1), -0.1, 1)));
  return [door(union(turned(cup), ...grip, turned([[0, 0.23], [0.17, 0.23], [0.17, 0.265], [0.08, 0.31], [0.05, 0.36], [0.075, 0.39], [0.075, 0.415], [0.05, 0.445], [0, 0.46]]))), dark(turned([[0, 0], [0.24, 0], [0.24, 0.04], [0.215, 0.05], [0.215, 0.22], [0.225, 0.235], [0, 0.235]])), trim(G.both(turned([[0, 0.07], [0.232, 0.07], [0.232, 0.19], [0, 0.19]]), flat([[-0.12, 0.07], [0.12, 0.07], [0.12, 0.19], [-0.12, 0.19]], 0.05, 1))), trim(turned([[0, 0.69], [0.24, 0.69], [0.246, 0.74], [0, 0.74]]))];
}
