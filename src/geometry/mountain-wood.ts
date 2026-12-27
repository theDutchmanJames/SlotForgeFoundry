// Painted or bare timber for the add-ons of mountain and seaside houses:
// the colours it comes in, boards standing against a wall, and shaped timbers
// that carry a balcony or show under the overhang of a roof.
import { ACCENT_MARK, painted, tagged } from './building-texture.ts';
import { paintKey } from './wall-paints.ts';
import { freeSpots } from './endurance-wall.ts';
import { pick, type Field } from './extra-fields.ts';
import { rect, thick } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, type OnWall, type Tools, type WallItem } from './wall-room.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
export const WOODS: [string, string][] = [['wood', 'Bare wood'], ['barrel', 'Dark wood'], ['trim', 'As the trim'], ['white', 'White'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue'], ['yellow', 'Yellow']];
export const woodPick = (key: string, label: string, of: string): Field => pick(key, label, of, ...WOODS);
type Own = Pick<Tools, 'own'>;
/** A whole part of timber in its colour. */
export const timber = (T: Own, s: Manifold, colour: string) => (colour === 'trim' ? painted(T.own, s, 'trim') : tagged(T.own, s, colour, 0, 'prop'));
/** What on a part has another colour. */
export const touch = (T: Own, s: Manifold, colour: string) => (s.isEmpty() ? s : colour === 'trim' ? painted(T.own, s, 'trim') : tagged(T.own, s, colour, ACCENT_MARK, 'prop'));
const ON_WALLS: Record<string, string> = { red: 'brightRed', blue: 'brightBlue', wood: 'bareWood', barrel: 'darkWood', gold: 'bronze', stone: 'grey' };
/** The same on a part whose own colour is that of the walls: there the paints of a wall show (wall-paints.ts). */
export const onWalls = (T: Own, s: Manifold, colour: string) => (s.isEmpty() ? s : painted(T.own, s, colour === 'trim' ? 'trim' : paintKey(ON_WALLS[colour] ?? colour)));
/** A flat shape (x along the wall, up from the table) standing before the wall, from `y0` out by `deep`. */
export const standing = (T: Tools, shape: Ring | CrossSection, y0: number, deep: number) => T.sweep(shape, X, Z, [0, -y0, 0], OUT, 0, deep);

export interface Carry {
  /** Where along the wall they may stand, and how many. */
  from: number; to: number; count: number;
  /** The underside of what they carry, at a place along the wall and as far out as they reach. */
  top: (u: number) => number;
  reach: number; low: number; holes: readonly OnWall[]; colour: string; name: string; else: string;
  /** Only the beam, or the beam with a curved brace under it. */
  braced: boolean;
  /** Places they should stand at. */
  at?: readonly number[];
}
/** Timbers that come out of a wall under a balcony or a roof: a beam with a shaped end, on a curved brace if there is room for one. They print on their side. */
export function carriers({ from, to, count, top, reach, low, holes, colour, name, else: instead, braced, at }: Carry): { items: WallItem[]; drop: number } {
  const k = detailScale(), wide = thick(2.8, 1.6), high = thick(3.4, 1.8), off = 0.8 * k + 0.3, deepest = Math.min(26 * k, reach * 0.95 + high), room = (u: number, drop: number) => { const z = Math.min(top(u - wide / 2), top(u + wide / 2)); return z - drop > low && !holes.some((q) => meets(q, [u - wide / 2 - off, z - drop, u + wide / 2 + off, z])); };
  const drops = braced ? [deepest, deepest * 0.75, deepest * 0.55, deepest * 0.38].filter((d) => d > high * 1.7) : [high];
  const spots = (drop: number) => (at ? at.filter((u) => u - wide / 2 >= from - 1e-6 && u + wide / 2 <= to + 1e-6 && room(u, drop)) : freeSpots(count, from + wide / 2, to - wide / 2, wide + 3 * k, (u) => room(u, drop)));
  const tries = drops.map((drop) => ({ drop, found: spots(drop) })), want = at ? at.length : count, best = tries.find((t) => t.found.length >= Math.max(2, Math.ceil(want * 0.7))) ?? tries.find((t) => t.found.length >= Math.min(2, want));
  if (!best) throw Error(name + ' has no room for its timbers between the windows and doors: ' + instead);
  return {
    drop: best.drop,
    items: best.found.map((u, i) => ({
      key: 'timber-' + (i + 1), name: ', timber ' + (i + 1), role: 'frame', up: X, apart: [0, -8, -12], clear: 'x',
      make: (T) => {
        // u out from the wall, v up.
        const z = Math.min(top(u - wide / 2), top(u + wide / 2)), v0 = z - high, n = Math.min(high * 0.55, (reach - GAP) * 0.35), drop = best.drop, beam: Ring = [[GAP, v0], [reach - 1.5 * n, v0], [reach - n, v0 + n * 0.25], [reach - n, v0 + n * 0.55], [reach, v0 + n], [reach, z], [GAP, z]], shapes = [T.poly(beam)];
        if (drop > high * 1.5) {
          const post = Math.max(1.4, high * 0.7), foot = z - drop, r0 = Math.min(reach * 0.78, drop - high + post), curve = (r: number, m: number): Vec2[] => Array.from({ length: 11 }, (_, j) => { const a = (j / 10) * (Math.PI / 2); return [GAP + post * 0.5 + (r0 - post * 0.5 + m) * Math.sin(a), foot + post * 0.8 + (v0 + 0.05 - foot - post * 0.8) * (1 - Math.cos(a)) * r + (1 - r) * (v0 + 0.05 - foot - post * 0.8) * (a / (Math.PI / 2))]; });
          shapes.push(T.poly(rect(GAP, foot + post * 0.4, GAP + post, v0 + 0.1)), T.poly([[GAP, foot], [GAP + post * 0.6, foot], [GAP + post * 1.3, foot + post * 0.7], [GAP + post, foot + post * 1.5], [GAP, foot + post * 1.5]]));
          const low = curve(0.75, 0), w = Math.max(1.3, high * 0.6);
          shapes.push(T.poly([...low, ...low.map(([p, q]): Vec2 => [p - w * 0.95, q + w * 0.75]).reverse()]));
        }
        const all = T.own(T.own(T.wasm.CrossSection.union(shapes)).intersect(T.poly(rect(GAP, z - drop, reach, z))));
        return timber(T, T.own(T.sweep(all, OUT, Z, O, X, u - wide / 2, u + wide / 2).simplify(2e-3)), colour);
      },
    })),
  };
}
