// The texture of a wall or a roof a kind lets you choose, cut into a part it
// has made: straight walls, a round wall and a flat slope. Sizes follow the
// scale; the patterns are those of building-texture.ts.
import { faceCuts, grainPolygons, jointPolygons, roofJoints, roomIn, tagged, wallJoints, type KeepOut, type RoofFrame } from './building-texture.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

/** A straight wall's outside: from `a` along `dir` as seen from in front of it, from z[0] up to z[1]; nothing is cut in `keep`, [u0, z0, u1, z1] each. */
export interface Face { id: string; a: Vec2; dir: Vec2; inward: Vec2; length: number; z: readonly [number, number]; keep?: readonly KeepOut[] }
interface Cutter { wasm: Wasm; own: Own; minus: (a: Manifold, ...cuts: Manifold[]) => Manifold }
/** How thick what is dressed is, so that a deep texture leaves enough of it, and how worn it is, 0 to 100. */
interface Dressing { thick: number; wear?: number; /** A building's own texture settings, for what is added to it. */ settings?: object }
export const finishSettings = (wear = 0) => ({ textureScale: 100 * detailScale(), textureJoint: 0.5, textureDepth: 0.4, wear });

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
export function dressWalls(T: Cutter, solid: Manifold, kind: string, { thick, wear, settings }: Dressing, faces: readonly Face[]) {
  if (kind === 'plain' && !wear) return solid;
  const how = { ...finishSettings(wear), ...settings }, cuts = faces.flatMap((f) => wallJoints(T.wasm, T.own, f.id, { length: f.length, bottom: f.z[0], top: f.z[1], ceil: f.z[1], frame: { a: f.a, dir: f.dir, inward: f.inward }, thick }, f.keep ?? [], how, kind) ?? []);
  return dusted(T.own, T.wasm, T.minus(solid, ...cuts));
}
export function dressRoof(T: Cutter, solid: Manifold, kind: string, { thick, wear }: Dressing, frame: Omit<RoofFrame, 'bounds' | 'thick'>) {
  if (kind === 'plain') return solid;
  const cut = roofJoints(T.wasm, T.own, solid, { ...frame, thick, bounds: solid.boundingBox() }, finishSettings(wear), kind);
  return cut ? dusted(T.own, T.wasm, T.minus(solid, cut)) : solid;
}
/** A round wall's outside; `keep`: openings at an angle in degrees from the front, `wide` across. The pattern meets itself at the back. */
export function dressRound(T: Cutter, solid: Manifold, kind: string, { thick, wear, settings }: Dressing, [cx, cy]: Vec2, R: number, [z0, z1]: readonly [number, number], keep: readonly { angle: number; wide: number; z: readonly [number, number] }[]) {
  if (kind === 'plain' && !wear) return solid;
  const s = { ...finishSettings(wear), ...settings }, round = 2 * Math.PI * R, k = detailScale();
  const box = (a: number, b: number, c: number, d: number): Ring => [[a, b], [c, b], [c, d], [a, d]];
  const joints = [...jointPolygons(kind, [0, round], [z0, z1], s, 11)];
  // Planks lie flat on a round wall: a groove between each two, not a lap.
  if (kind === 'planks') for (let z = z0 + 4 * k; z < z1 - 1; z += 4 * k) joints.push(box(-1, z - s.textureJoint / 2, round + 1, z + s.textureJoint / 2));
  const whole = T.own(new T.wasm.CrossSection([box(0.3, z0 + 0.3, round - 0.3, z1 - 0.3)], 'NonZero')), room = keep.length ? T.own(whole.subtract(T.own(new T.wasm.CrossSection(keep.map(({ angle, wide, z }) => {
    const u = ((((angle - 180) % 360) + 360) % 360) * (Math.PI / 180) * R, h = wide / 2 + 0.8;
    return box(u - h, z[0] - 0.8, u + h, z[1] + 0.8);
  }), 'NonZero')))) : whole;
  const cuts: Manifold[] = [];
  const bent = (flat: Manifold, from: number) => T.own(T.own(flat.refineToLength(Math.max(1.5, R / 9))).warp((p) => {
    const a = Math.PI + p[0] / R, r = from + p[2], z = p[1];
    p[0] = cx + r * Math.sin(a);
    p[1] = cy - r * Math.cos(a);
    p[2] = z;
  }));
  for (const [rings, deep, mark] of [[joints, s.textureDepth, 1], [grainPolygons(kind, [0, round], [z0, z1], s, 11), s.textureDepth / 3, 2]] as const) {
    if (!rings.length) continue;
    const cs = T.own(T.own(new T.wasm.CrossSection([...rings], 'NonZero')).intersect(room));
    if (cs.isEmpty()) continue;
    // Drawn flat, then bent round: u along the wall, z up it, w out of it.
    cuts.push(tagged(T.own, bent(T.own(cs.extrude(deep + 1)), R - deep), kind, mark, 'wall'));
  }
  // A pattern is drawn into the wall: turned to face out of it first.
  cuts.push(...faceCuts(T.wasm, T.own, kind, s, { place: 'wall', x: [0, round], y: [z0, z1], seed: 11, standing: true, most: roomIn(thick, s), clip: { inner: room, corner: room }, at: (q) => bent(T.own(q.transform([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 1, 1])), R) }));
  return dusted(T.own, T.wasm, T.minus(solid, ...cuts));
}
