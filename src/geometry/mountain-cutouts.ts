// Boards with a shape cut out of them, as the railings of a chalet have, and
// turned balusters: drawn flat, u along, v up, for a railing of any building
// (railing-panel.ts) and for a timber balcony (mountain-balcony.ts).
import type { CrossSection, Own, Ring, Vec2, Wasm } from '../types.ts';

export type CutOut = 'hearts' | 'diamonds' | 'clovers' | 'pines';
export const CUT_OUTS: readonly (readonly [CutOut, string])[] = [['hearts', 'Boards with hearts cut out'], ['diamonds', 'Boards with diamonds cut out'], ['clovers', 'Boards with clover leaves cut out'], ['pines', 'Boards with fir trees cut out']];
export const isCutOut = (v: string): v is CutOut => CUT_OUTS.some(([id]) => id === v);

/** One shape, `high` high and its middle at a point. */
export function cutOut(wasm: Wasm, own: Own, kind: CutOut, [u, v]: Vec2, high: number): CrossSection {
  const { CrossSection } = wasm, h = high / 2, ring = (r: Ring) => own(new CrossSection([r.map(([x, y]): Vec2 => [u + x * h, v + y * h])], 'NonZero')), disc = (x: number, y: number, r: number) => own(own(CrossSection.circle(r * h, 20)).translate([u + x * h, v + y * h]));
  if (kind === 'diamonds') return ring([[0, -1], [0.62, 0], [0, 1], [-0.62, 0]]);
  if (kind === 'hearts') return own(CrossSection.union([ring([[0, -1], [0.93, 0.32], [0.5, 0.62], [-0.5, 0.62], [-0.93, 0.32]]), disc(0.47, 0.5, 0.5), disc(-0.47, 0.5, 0.5)]));
  if (kind === 'clovers') return own(CrossSection.union([disc(0, 0.52, 0.47), disc(0.48, -0.1, 0.47), disc(-0.48, -0.1, 0.47), ring([[-0.2, 0.2], [0.2, 0.2], [0.3, -1], [-0.3, -1]])]));
  return own(CrossSection.union([ring([[0, 1], [0.5, 0.2], [-0.5, 0.2]]), ring([[0, 0.55], [0.68, -0.3], [-0.68, -0.3]]), ring([[0, 0], [0.85, -0.75], [-0.85, -0.75]]), ring([[-0.2, -0.5], [0.2, -0.5], [0.2, -1], [-0.2, -1]])]));
}

/** What is cut right through a run of boards from a to b, v0 to v1, and the joints between them. `k`: mm for a mm at 1:32. */
export function cutOuts(wasm: Wasm, own: Own, kind: CutOut, [a, b]: Vec2, [v0, v1]: Vec2, k: number): { holes: CrossSection[]; joints: Vec2[] } {
  const high = v1 - v0, wide = Math.max(2.6, 4.2 * k), n = Math.max(2, 2 * Math.round((b - a) / (2 * wide))), step = (b - a) / n, size = Math.min(high * 0.56, 2 * step * 0.72, 9 * k), holes: CrossSection[] = [], joints: Vec2[] = [];
  // Half a shape in the edge of each of two boards, every other joint; the rest of each board stays whole.
  for (let j = 1; j < n; j++) { const u = a + j * step; joints.push([u - 0.25, u + 0.25]); if (j % 2 && size > 1.8) holes.push(cutOut(wasm, own, kind, [u, (v0 + v1) / 2], size)); }
  return { holes, joints };
}

/** Turned balusters between two rails: a vase on a foot and a neck over it. */
export function balusterRings([a, b]: Vec2, [v0, v1]: Vec2, k: number): Ring[] {
  const high = v1 - v0, r = Math.max(0.85, Math.min(1.5 * k, high * 0.14)), neck = Math.max(0.42, r * 0.5), n = Math.max(1, Math.round((b - a) / (2 * r + Math.max(0.9, 1.3 * k)))), step = (b - a) / n;
  const line: Vec2[] = [[r * 0.95, 0], [r * 0.95, 0.08], [neck, 0.14], [r * 0.8, 0.24], [r, 0.36], [r * 0.85, 0.5], [neck, 0.68], [neck, 0.82], [r * 0.8, 0.88], [r * 0.95, 0.93], [r * 0.95, 1]];
  return Array.from({ length: n }, (_, j): Ring => { const u = a + (j + 0.5) * step, at = ([x, q]: Vec2, s: number): Vec2 => [u + s * x, v0 - 0.1 + q * (high + 0.2)]; return [...line.map((p) => at(p, 1)), ...[...line].reverse().map((p) => at(p, -1))]; });
}
