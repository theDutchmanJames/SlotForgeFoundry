// The texture of a wall or a roof a kind lets you choose, cut into a part it
// has made: straight walls, a round wall and a flat slope. Sizes follow the
// scale; the patterns are those of building-texture.ts.
import { grainPolygons, jointPolygons, roofJoints, tagged, wallJoints, type KeepOut, type RoofFrame } from './building-texture.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

/** A straight wall's outside: from `a` along `dir` as seen from in front of it, from z[0] up to z[1]; nothing is cut in `keep`, [u0, z0, u1, z1] each. */
export interface Face { id: string; a: Vec2; dir: Vec2; inward: Vec2; length: number; z: readonly [number, number]; keep?: readonly KeepOut[] }
interface Cutter { wasm: Wasm; own: Own; minus: (a: Manifold, ...cuts: Manifold[]) => Manifold }
export const finishSettings = () => ({ textureScale: 100 * detailScale(), textureJoint: 0.5, textureDepth: 0.4 });

/** A part without the dust that cutting a texture leaves at an edge: specks and bubbles under a tenth of a cubic mm. */
export function dusted(own: Own, wasm: Wasm, solid: Manifold) {
  const bodies = solid.decompose().map(own), kept = bodies.filter((b) => b.volume() > 0.1);
  return kept.length === bodies.length || !kept.length ? solid : kept.length === 1 ? kept[0] : own(wasm.Manifold.union(kept));
}
/** The four outsides of a box on the plan, seen from in front of each. */
export const boxFaces = (id: string, x0: number, y0: number, x1: number, y1: number, z: readonly [number, number]): Face[] => [
  { id: id + '-front', a: [x0, y0], dir: [1, 0], inward: [0, 1], length: x1 - x0, z },
  { id: id + '-right', a: [x1, y0], dir: [0, 1], inward: [-1, 0], length: y1 - y0, z },
  { id: id + '-back', a: [x1, y1], dir: [-1, 0], inward: [0, -1], length: x1 - x0, z },
  { id: id + '-left', a: [x0, y1], dir: [0, -1], inward: [1, 0], length: y1 - y0, z },
];
export function dressWalls(T: Cutter, solid: Manifold, kind: string, faces: readonly Face[]) {
  if (kind === 'plain') return solid;
  const cuts = faces.flatMap((f) => wallJoints(T.wasm, T.own, f.id, { length: f.length, bottom: f.z[0], top: f.z[1], ceil: f.z[1], frame: { a: f.a, dir: f.dir, inward: f.inward } }, f.keep ?? [], finishSettings(), kind) ?? []);
  return dusted(T.own, T.wasm, T.minus(solid, ...cuts));
}
export function dressRoof(T: Cutter, solid: Manifold, kind: string, frame: Omit<RoofFrame, 'bounds'>) {
  if (kind === 'plain') return solid;
  const cut = roofJoints(T.wasm, T.own, solid, { ...frame, bounds: solid.boundingBox() }, finishSettings(), kind);
  return cut ? dusted(T.own, T.wasm, T.minus(solid, cut)) : solid;
}
/** A round wall's outside; `keep`: openings at an angle in degrees from the front, `wide` across. The pattern meets itself at the back. */
export function dressRound(T: Cutter, solid: Manifold, kind: string, [cx, cy]: Vec2, R: number, [z0, z1]: readonly [number, number], keep: readonly { angle: number; wide: number; z: readonly [number, number] }[]) {
  if (kind === 'plain') return solid;
  const s = finishSettings(), round = 2 * Math.PI * R, k = detailScale();
  const box = (a: number, b: number, c: number, d: number): Ring => [[a, b], [c, b], [c, d], [a, d]];
  const joints = [...jointPolygons(kind, [0, round], [z0, z1], s, 11)];
  // Planks lie flat on a round wall: a groove between each two, not a lap.
  if (kind === 'planks') for (let z = z0 + 4 * k; z < z1 - 1; z += 4 * k) joints.push(box(-1, z - s.textureJoint / 2, round + 1, z + s.textureJoint / 2));
  const room = T.own(T.own(new T.wasm.CrossSection([box(0.3, z0 + 0.3, round - 0.3, z1 - 0.3)], 'NonZero')).subtract(T.own(new T.wasm.CrossSection(keep.map(({ angle, wide, z }) => {
    const u = ((((angle - 180) % 360) + 360) % 360) * (Math.PI / 180) * R, h = wide / 2 + 0.8;
    return box(u - h, z[0] - 0.8, u + h, z[1] + 0.8);
  }), 'NonZero'))));
  const cuts: Manifold[] = [];
  for (const [rings, deep, mark] of [[joints, s.textureDepth, 1], [grainPolygons(kind, [0, round], [z0, z1], s, 11), s.textureDepth / 3, 2]] as const) {
    if (!rings.length) continue;
    const cs = T.own(T.own(new T.wasm.CrossSection([...rings], 'NonZero')).intersect(room));
    if (cs.isEmpty()) continue;
    // Drawn flat, then bent round: u along the wall, z up it, w out of it.
    const bent = T.own(T.own(T.own(cs.extrude(deep + 1)).refineToLength(Math.max(1.5, R / 9))).warp((p) => {
      const a = Math.PI + p[0] / R, r = R - deep + p[2], z = p[1];
      p[0] = cx + r * Math.sin(a);
      p[1] = cy - r * Math.cos(a);
      p[2] = z;
    }));
    cuts.push(tagged(T.own, bent, kind, mark, 'wall'));
  }
  return dusted(T.own, T.wasm, T.minus(solid, ...cuts));
}
