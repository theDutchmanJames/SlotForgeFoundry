// A flat roof finished as one: roofing felt also on the steps of a stepped
// building, the slots of the frame and the tabs of a seam hidden under its
// top, the strips of felt laid out from the seams, and a raised edge round it.
import { tagged, painted, type TextureSettings } from './building-texture.ts';
import { DETAIL } from './detail-sizes.ts';
import { detailScale } from './thickness.ts';
import type { Tools } from './plain-kind.ts';
import type { CrossSection, Manifold, Vec3 } from '../types.ts';

/** How high the raised edge can be, mm at 1:32, and what a new one is. */
export const KERB = Object.freeze({ least: 1, most: 12, usual: 2.5 });
export interface FlatFinish { flatFinish?: true; roofKerb?: number }
export const FLAT_FINISH_KEYS = ['flatFinish', 'roofKerb'] as const;
type Box = readonly number[];

// any: a building as saved, checked here. Nothing is kept of what it does not have.
export function checkFlatFinish(b: any) {
  if (!b.flatFinish) delete b.flatFinish;
  else if (b.flatFinish !== true) throw Error('Choose whether flat roofs are finished.');
  if (b.roofKerb === undefined || b.roofKerb === null || b.roofKerb === 0) { delete b.roofKerb; return; }
  const k = detailScale(), least = Math.floor(KERB.least * k * 10) / 10, most = Math.ceil(KERB.most * k * 10) / 10;
  if (!Number.isFinite(b.roofKerb) || b.roofKerb < least || b.roofKerb > most) throw Error('The raised edge of a flat roof can be ' + least + ' to ' + most + ' mm high, or 0 for none.');
}
/** The part of a plate over what is hidden in it: 1 mm, or a third of a thin one. */
export const skinOf = (thick: number) => Math.min(1, thick / 3);
/** Whether a plate is thick enough to hide the tabs of a seam: at least 1 mm of tab stays under its top. */
export const hidesSeams = (thick: number) => thick - skinOf(thick) - 0.2 >= 1;
export const kerbWide = () => Math.max(1.2, 2.2 * detailScale());

const plan = (T: Tools, [x0, y0, x1, y1]: Box) => T.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const column = (T: Tools, cs: CrossSection, z0: number, z1: number) => T.own(T.own(cs.extrude(z1 - z0)).translate([0, 0, z0] as Vec3));

/**
 * Felt in strips front to back over `area`, each lapped in lengths, as lines cut in the top.
 * A seam of the plate always runs along the edge of a strip or a lap, so it reads as one more.
 */
export function feltOn(T: Tools, solid: Manifold, area: CrossSection, [x0, y0, x1, y1]: Box, top: number, thick: number, cuts: readonly (readonly number[])[], b: TextureSettings): Manifold {
  if (area.isEmpty()) return solid;
  const w = b.textureJoint!, deep = Math.min(b.textureDepth!, thick / 3, skinOf(thick) - 0.3), lap = 4 * DETAIL.felt, lines: CrossSection[] = [];
  if (deep < 0.1) return solid;
  const inside = (list: readonly number[], a: number, z: number) => [a, ...list.filter((v) => v > a + 0.5 && v < z - 0.5).sort((p, q) => p - q), z];
  const xs = inside(cuts[0] ?? [], x0, x1), ys = inside(cuts[1] ?? [], y0, y1);
  let strip = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    const n = Math.max(1, Math.round((xs[i + 1] - xs[i]) / DETAIL.felt)), wide = (xs[i + 1] - xs[i]) / n;
    for (let k = 0; k < n; k++, strip++) {
      const a = xs[i] + k * wide;
      // The seam itself is the line there.
      if (k) lines.push(plan(T, [a - w / 2, y0, a + w / 2, y1]));
      for (let j = 0; j + 1 < ys.length; j++)
        for (let y = ys[j] + lap * (strip % 2 ? 0.5 : 0.85); y < ys[j + 1] - 5; y += lap) lines.push(plan(T, [a, y - w / 2, a + wide, y + w / 2]));
    }
  }
  if (!lines.length) return solid;
  const drawn = T.own(T.own(T.wasm.CrossSection.union(lines)).intersect(area));
  if (drawn.isEmpty()) return solid;
  return T.own(solid.subtract(tagged(T.own, column(T, drawn, top - deep, top + 1), 'felt', 1, 'roof')));
}

/** What is free of a flat top: `outer` less what stands on it. */
export const freeTop = (T: Tools, outer: Box, taken: readonly Box[], inset = 0) => {
  const [x0, y0, x1, y1] = outer, area = plan(T, [x0 + inset, y0 + inset, x1 - inset, y1 - inset]);
  return taken.length ? T.own(area.subtract(T.own(T.wasm.CrossSection.union(taken.map((q) => plan(T, q)))))) : area;
};
/** The raised edge round a flat top, open where something stands: upright, so it prints with the plate. */
export function kerbOn(T: Tools, solid: Manifold, outer: Box, taken: readonly Box[], top: number, high: number, paint = 'trim'): Manifold {
  const wide = kerbWide(), ring = T.own(freeTop(T, outer, taken).subtract(freeTop(T, outer, [], wide)));
  // Without the slivers beside a wall that stands nearly at the edge, or a stub too short to be a piece of one.
  const thin = wide * 0.45, whole = T.own(T.own(ring.offset(-thin, 'Miter', 2)).offset(thin, 'Miter', 2));
  if (whole.isEmpty()) return solid;
  const pieces = whole.decompose().map(T.own).filter((q) => q.area() > wide * wide * 2);
  if (!pieces.length) return solid;
  return T.own(solid.add(painted(T.own, column(T, T.own(T.wasm.CrossSection.union(pieces)), top - 0.3, top + high), paint)));
}
/** The frame's tabs under the open part of a step, kept under its top: holes and frame cut off there. */
export function hiddenTabs(T: Tools, outer: Box, covered: Box, top: number, thick: number, holes: readonly Manifold[], frame: Manifold): { holes: Manifold[]; frame: Manifold } {
  const area = freeTop(T, [outer[0] - 1, outer[1] - 1, outer[2] + 1, outer[3] + 1], [covered]);
  if (area.isEmpty()) return { holes: [...holes], frame };
  const under = top - skinOf(thick), over = column(T, area, under, top + 5);
  return { holes: holes.map((h) => T.own(h.subtract(over))), frame: T.own(frame.subtract(column(T, area, under - 0.2, top + 5))) };
}
/** A raised edge as made: the parts it is on, the top of the plate under it, how high it stands and the plan of its outside. */
export interface Kerb { test: RegExp; top: number; high: number; outer: number[] }
/**
 * What stands on a roof makes room for itself in the raised edge: `parts` with
 * the edge gone, over its full width, where another part runs into it.
 */
export function clearKerbs<P extends { id: string; solid: Manifold }>(T: Tools, parts: P[], kerbs: readonly Kerb[]) {
  const wide = kerbWide(), r = 0.4;
  for (const { test, top, high, outer } of kerbs) {
    const [x0, y0, x1, y1] = outer, rim = T.minus(T.box(x0 - 1, y0 - 1, top, x1 + 1, y1 + 1, top + high + 1), T.box(x0 + wide, y0 + wide, top - 1, x1 - wide, y1 - wide, top + high + 2));
    for (const [i, p] of parts.entries()) {
      if (!test.test(p.id)) continue;
      const edge = T.own(T.own(p.solid.trimByPlane([0, 0, 1], top + 0.02)).intersect(rim)), at = edge.boundingBox(), over: Manifold[] = [];
      if (edge.isEmpty()) continue;
      for (const q of parts) {
        if (q === p) continue;
        const { min, max } = q.solid.boundingBox();
        if (min[2] >= top + high || max[2] <= top + 0.02 || min[0] >= at.max[0] || max[0] <= at.min[0] || min[1] >= at.max[1] || max[1] <= at.min[1]) continue;
        const there = T.own(edge.intersect(q.solid));
        if (there.volume() < 0.001) continue;
        for (const bit of there.decompose().map(T.own)) {
          const { min: a, max: z } = bit.boundingBox();
          // Across the edge all of it, along the edge as much as this part takes up.
          const box = [a[0] - r, a[1] - r, z[0] + r, z[1] + r];
          if (a[0] < x0 + wide) box[0] = x0 - 1, box[2] = Math.max(box[2], x0 + wide);
          if (z[0] > x1 - wide) box[2] = x1 + 1, box[0] = Math.min(box[0], x1 - wide);
          if (a[1] < y0 + wide) box[1] = y0 - 1, box[3] = Math.max(box[3], y0 + wide);
          if (z[1] > y1 - wide) box[3] = y1 + 1, box[1] = Math.min(box[1], y1 - wide);
          over.push(T.box(box[0], box[1], top, box[2], box[3], top + high + 2));
        }
      }
      if (!over.length) continue;
      const kept = T.own(p.solid.subtract(T.own(T.own(T.wasm.Manifold.union(over)).intersect(rim)))).decompose().map(T.own);
      parts[i] = { ...p, solid: kept.reduce((a, q) => (q.volume() > a.volume() ? q : a)) };
    }
  }
}
