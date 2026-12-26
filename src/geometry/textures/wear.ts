// Wear on any texture: units knocked out, corners chipped off, cracks and
// worn edges, more of all of it from 0 to 100. It only takes away, never
// deeper than it is told, and what shows at one setting still shows at a
// higher one, with more beside it.
import type { Ring, Vec2 } from '../../types.ts';
import type { FlatLayer, Span } from './pattern.ts';
import { band, boundsOf, chance, clipRing, ngon, seeded } from './pattern.ts';

/** Wall left behind the deepest worn place, mm. */
export const WORN_BEHIND = 0.8;
/** How much further back a missing brick is than the joints round it, mm. */
const MISSING = 0.7;
/** The bigger a unit the less it falls out whole: past this, mm at 100 %, it only chips. */
const LOOSE = 8.6;
/** A chip smaller than this does not show in print, mm. */
const LEAST_CHIP = 0.6;

export interface WornFace {
  x: Span;
  y: Span;
  /** 0 to 100. */
  wear: number;
  seed: number;
  /** Its bricks, stones, tiles: convex outlines; none for a face in one piece. */
  units: readonly Ring[];
  k: number;
  joint: number;
  /** How deep its joints are and so its chips, its deepest layer, and the deepest wear may go, mm. */
  depth: number;
  deepest: number;
  most: number;
  /** Units reaching nearer than this to the ends of the face stay in, mm. */
  margin: number;
  /** The same for its top. */
  topMargin?: number;
  cracks: boolean;
  /** Which edges of the face wear too: its top, its start, its end. */
  edges: { top?: boolean; start?: boolean; end?: boolean };
  standing: boolean;
}
/** The deepest wear goes in a face whose joints (or layers) are `depth` deep. */
export const wornDepth = (depth: number) => depth + MISSING;

/** Wear as layers, their depths in mm. Chips show as the face, the holes of missing units and cracks a shade darker. */
export function wearLayers({ x, y, wear, seed, units, k, joint, depth, deepest, most, margin, topMargin = 0, cracks, edges, standing }: WornFace): FlatLayer[] {
  const w = Math.min(1, Math.max(0, wear / 100));
  if (!w || most < 0.2) return [];
  const gone: Ring[] = [],
    hollow: Ring[] = [],
    chips: Ring[] = [],
    lines: Ring[] = [],
    holes: Ring[] = [],
    spalls: Ring[] = [];
  // Damage comes in patches: each part of the face takes it more or less than the next.
  const patch = (cx: number, cy: number) => 0.25 + 1.75 * chance(seed + 5, Math.floor(cx / (24 * k)), Math.floor(cy / (18 * k))) ** 1.5;
  const near = (r: readonly number[]) => r[2] > x[0] && r[0] < x[1] && r[3] > y[0] && r[1] < y[1];
  units.forEach((unit, i) => {
    const b = boundsOf(unit);
    if (!near(b)) return;
    const wide = b[2] - b[0],
      high = b[3] - b[1],
      small = Math.min(wide, high),
      soft = patch((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
    if (small <= LOOSE * k + 1e-6 && chance(seed, i, 1) < 0.11 * w ** 1.3 * soft && b[0] >= x[0] + margin && b[2] <= x[1] - margin && b[1] >= y[0] - 1e-6 && (!topMargin || b[3] <= y[1] - topMargin)) {
      const hole = clipRing(unit, [x[0], y[0], x[1], y[1]]);
      if (hole.length) {
        gone.push(hole);
        // Standing, the hole steps back at its top, so no ledge hangs further out than a joint's.
        const back = standing ? clipRing(hole, [b[0], b[1], b[2], b[3] - Math.max(0.5, MISSING)]) : hole;
        if (back.length && (!standing || high > 1.6)) hollow.push(back);
        return;
      }
    }
    if (small < 2 * LEAST_CHIP) return;
    // Corners knocked off: across the corner, a little ragged. Cut out to the middle of the joints, so no sliver is left beside them.
    unit.forEach((p, c) => {
      if (chance(seed, i, 10 + c) >= 0.2 * w * soft) return;
      const leg = (n: number) => Math.min(0.62 * small, Math.max(LEAST_CHIP + joint / 2, (0.25 + 0.45 * chance(seed, i, 30 + 2 * c + n)) * Math.min(small, 5 * k)));
      const along = (q: Vec2, l: number): Vec2 => {
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [p[0] + ((q[0] - p[0]) / d) * Math.min(l, 0.8 * d), p[1] + ((q[1] - p[1]) / d) * Math.min(l, 0.8 * d)];
      };
      const a = along(unit[(c + unit.length - 1) % unit.length], leg(0)),
        z = along(unit[(c + 1) % unit.length], leg(1)),
        bulge = 0.62 + 0.3 * chance(seed, i, 50 + c);
      chips.push([a, p, z, [p[0] + (a[0] - p[0] + z[0] - p[0]) * bulge, p[1] + (a[1] - p[1] + z[1] - p[1]) * bulge]]);
    });
  });
  // Places in a grid over the face, the same ones whatever the wear.
  function* spots(step: number, salt: number, share: number): Generator<{ at: Vec2; random: () => number }> {
    let n = 0;
    for (let cy = y[0]; cy < y[1]; cy += step)
      for (let cx = x[0]; cx < x[1]; cx += step) {
        const random = seeded(seed * 3079 + salt * 7577 + n++ * 6151);
        const at: Vec2 = [cx + random() * step, cy + random() * step];
        if (random() < share * patch(at[0], at[1]) && at[0] < x[1] && at[1] < y[1]) yield { at, random };
      }
  }
  // A ragged round bite.
  const bite = ([cx, cy]: Vec2, r: number, random: () => number): Ring => ngon([cx, cy], 1, 8, random() * 6).map(([px, py]): Vec2 => {
    const q = r * (0.7 + 0.5 * random());
    return [cx + (px - cx) * q * 1.2, cy + (py - cy) * q];
  });
  // A face in one piece, or of large ones: pieces broken out of its surface, darker there, or they would not show on a smooth wall.
  if (!units.length || units.every((u) => { const b = boundsOf(u); return Math.min(b[2] - b[0], b[3] - b[1]) > LOOSE * k; }))
    for (const { at, random } of spots(13 * k, 1, 0.6 * w)) (deepest > depth ? holes : spalls).push(bite(at, Math.max(LEAST_CHIP, (0.9 + 2.4 * random() ** 2) * k), random));
  if (cracks && w > 0.1) {
    const wide = Math.max(0.4, joint * 0.75);
    for (const { at, random } of spots(34 * k, 2, 0.55 * (w - 0.1))) {
      let p = at,
        turn = -Math.PI / 2 + (random() - 0.5) * 1.6;
      for (let s = 0, steps = 4 + Math.floor(random() * 5); s < steps; s++) {
        const way = turn + (s % 2 ? 0.7 : -0.7) * random(),
          len = (2 + random() * 3.5) * k,
          q: Vec2 = [p[0] + Math.cos(way) * len, p[1] + Math.sin(way) * len];
        lines.push(band(p, q, wide), ngon(q, wide / 2, 8));
        p = q;
        turn += (random() - 0.5) * 0.5;
      }
    }
  }
  // Bites out of the edges that stand free.
  const edge = (from: number, to: number, salt: number, at: (v: number) => Vec2) => {
    for (let v = from, n = 0; v < to; v += 7 * k, n++) {
      const random = seeded(seed * 4337 + salt * 9973 + n * 7919);
      if (random() < 0.6 * w) chips.push(bite(at(v + random() * 7 * k), Math.max(LEAST_CHIP, (0.7 + 1.5 * random()) * k), random));
    }
  };
  if (edges.top) edge(x[0], x[1], 3, (v) => [v, y[1]]);
  if (edges.start) edge(y[0] + 2 * k, y[1], 4, (v) => [x[0], v]);
  if (edges.end) edge(y[0] + 2 * k, y[1], 5, (v) => [x[1], v]);
  const at = Math.min(most, depth),
    back = Math.min(most, wornDepth(deepest));
  // What stands on the foot of the face goes a hair past it, or it leaves a film there; the caller clips it.
  const foot = (rings: Ring[]) => rings.map((r) => r.map((p): Vec2 => (Math.abs(p[1] - y[0]) < 0.01 ? [p[0], y[0] - 0.05] : p)));
  return [
    { rings: chips, depth: at, mark: 'face' as const },
    { rings: [...lines, ...spalls], depth: at, mark: 'grain' as const },
    // In a sheet with ribs a hole goes through the ribs and the sheet between them.
    { rings: holes, depth: Math.min(most, standing ? at + 0.5 : deepest + 0.2), mark: 'grain' as const },
    { rings: gone, depth: standing ? at : back, mark: 'grain' as const },
    ...(standing && back > at ? [{ rings: hollow, depth: Math.min(back, at + 0.5), mark: 'grain' as const }] : []),
  ].filter((l) => l.rings.length).map((l) => ({ ...l, rings: foot(l.rings) }));
}
