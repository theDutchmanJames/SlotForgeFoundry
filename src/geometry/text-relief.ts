import type { CrossSection, Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';
import { vdbOf } from '../native/manifold.ts';

/** Under the letters, more triangles than this: a scan or a fine mesh, lettered through the distance field. */
export const FIELD_TEXT_TRIANGLES = 300;

/** A picked flat face's frame: u along it, v up it, normal out of it, from its location. */
export interface SurfaceFrame {
  u: Vec3;
  v: Vec3;
  normal: Vec3;
  location: Vec3;
}
/** A mesh's triangles as corner ids, three to a triangle, and the point of each id. */
export interface MeshIndex {
  ids: ArrayLike<number>;
  point(id: number): Vec3;
}

/**
 * Lettering on a detailed surface (a scan, a fine mesh) through its distance field, on the native engine: the
 * letters as one prism along the face's normal, cut to the part grown by the depth (raised) or to what lies
 * within the depth under its surface (engraved). One boolean instead of one per triangle, and the letters' tops
 * and floors follow the surface the depth away from it, measured square to it. Null where the facet way suits
 * (few triangles, or no native engine).
 */
export function fieldTextTool(
  wasm: Wasm,
  profile: CrossSection,
  op: { type: string; depth: number },
  frame: SurfaceFrame,
  index: MeshIndex,
  triangles: Iterable<number>,
  source: Manifold,
  own: Own,
) {
  const vdb = vdbOf(wasm);
  if (!vdb) return null;
  const { normal, u, v, location } = frame;
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const { min, max } = profile.bounds();
  // The triangles under the letters, and how far the surface there rises and falls from the face's plane.
  let under = 0,
    low = Infinity,
    high = -Infinity;
  const facing: Vec2[][] = [];
  for (const t of triangles) {
    const pts = [0, 1, 2].map((k) => {
      const p = index.point(index.ids[3 * t + k]).map((x, i) => x - location[i]) as Vec3;
      return [dot(p, u), dot(p, v), dot(p, normal)];
    });
    if ([0, 1].some((k) => Math.max(...pts.map((p) => p[k])) < min[k] || Math.min(...pts.map((p) => p[k])) > max[k])) continue;
    // Only those facing the way the face does, seen along its normal: the far side of a round part lies
    // under the letters too.
    if ((pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[2][0] - pts[0][0]) * (pts[1][1] - pts[0][1]) <= 0) continue;
    under++;
    for (const p of pts) (low = Math.min(low, p[2])), (high = Math.max(high, p[2]));
    facing.push(pts.map((p) => [p[0], p[1]] as Vec2));
  }
  if (under <= FIELD_TEXT_TRIANGLES) return null;
  // The whole label on the picked surface, as the facet way asks: its triangles, seen along the normal, cover it.
  const seen = own(new wasm.CrossSection(facing, 'NonZero'));
  if (own(profile.subtract(seen)).area() > Math.max(1e-8, profile.area() * 1e-4))
    throw Error('The full text must fit on one visible surface. Reduce the letter size, reposition the label, or adjust the boundary angle.');
  const box = source.boundingBox();
  const size = Math.max(...box.max.map((x, i) => x - box.min[i]));
  const voxel = Math.max(Math.min(op.depth / 3, Math.min(max[0] - min[0], max[1] - min[1]) / 40), size / 3000);
  // The prism reaches past the surface's rise and fall under the letters by the depth and a voxel each way.
  const reach = op.depth + voxel;
  const prism = own(
    own(own(profile.extrude(high - low + 2 * reach)).translate([0, 0, low - reach])).transform([...u, 0, ...v, 0, ...normal, 0, ...location, 1]),
  );
  // Only the part round the letters is grown or shrunk: a block a few depths wider than the prism every way,
  // so the block's cut faces, grown by the depth too, stay clear of the letters.
  const margin = 2 * reach + voxel;
  const block = own(
    own(
      own(wasm.Manifold.cube([max[0] - min[0] + 2 * margin, max[1] - min[1] + 2 * margin, high - low + 2 * (reach + margin)])).translate([
        min[0] - margin,
        min[1] - margin,
        low - reach - margin,
      ]),
    ).transform([...u, 0, ...v, 0, ...normal, 0, ...location, 1]),
  );
  const near = own(source.intersect(block));
  if (op.type === 'add') return own(prism.intersect(own(vdb.offset(near, op.depth, voxel))));
  return own(prism.subtract(own(vdb.offset(near, -op.depth, voxel))));
}

// Clip the letter outlines to each visible facet of a picked curved patch and
// lift each clipped footprint to its actual triangle plane. The complete relief
// follows the mesh and stays attached even where the original tangent falls away.
export function curvedTextTool(
  wasm: Wasm,
  profile: CrossSection,
  op: { type: string; depth: number },
  frame: SurfaceFrame,
  index: MeshIndex,
  triangles: Iterable<number>,
  overlap: number,
  own: Own,
) {
  const { normal, u, v, location } = frame;
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const local = (id: number): Vec3 => {
    const p = index.point(id).map((x, i) => x - location[i]) as Vec3;
    return [dot(p, u), dot(p, v), dot(p, normal)];
  };
  const { min, max } = profile.bounds();
  const pieces: Manifold[] = [],
    raised = op.type === 'add';
  const extrusion = op.depth + overlap;
  const zOffset = raised ? -overlap : -op.depth;
  let covered = 0;
  for (const t of triangles) {
    const a = local(index.ids[3 * t]),
      b = local(index.ids[3 * t + 1]),
      c = local(index.ids[3 * t + 2]);
    if (
      [0, 1].some(
        (k) =>
          Math.max(a[k], b[k], c[k]) < min[k] ||
          Math.min(a[k], b[k], c[k]) > max[k],
      )
    )
      continue;
    const ab = b.map((x, i) => x - a[i]) as Vec3,
      ac = c.map((x, i) => x - a[i]) as Vec3;
    const area = ab[0] * ac[1] - ab[1] * ac[0];
    if (area <= 0) continue;
    const outline = own(
      new wasm.CrossSection([[a.slice(0, 2) as Vec2, b.slice(0, 2) as Vec2, c.slice(0, 2) as Vec2]]),
    );
    const piece = own(outline.intersect(profile));
    if (piece.isEmpty()) continue;
    const dx = (ab[2] * ac[1] - ac[2] * ab[1]) / area;
    const dy = (ab[0] * ac[2] - ac[0] * ab[2]) / area;
    const z = a[2] - a[0] * dx - a[1] * dy + zOffset;
    const volume = own(piece.extrude(extrusion));
    pieces.push(
      own(volume.transform([1, 0, dx, 0, 0, 1, dy, 0, 0, 0, 1, 0, 0, 0, z, 1])),
    );
    covered += piece.area();
  }
  if (
    !pieces.length ||
    Math.abs(covered - profile.area()) > Math.max(1e-8, profile.area() * 1e-4)
  )
    throw Error(
      'The full text must fit on one visible surface. Reduce the letter size, reposition the label, or adjust the boundary angle.',
    );
  const combined =
    pieces.length === 1 ? pieces[0] : own(wasm.Manifold.union(pieces));
  return own(
    combined.transform([...u, 0, ...v, 0, ...normal, 0, ...location, 1]),
  );
}
