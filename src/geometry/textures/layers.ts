// The layers of a pattern as solids to cut, in the frame of the face they
// were drawn on: x along it, y up it, z into it, the face at z = 1 (they
// start a millimetre outside it, so nothing of the face is left over them).
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../../types.ts';
import type { Layer, LayerMark, Span, Wave } from './pattern.ts';
import { rect, turning } from './pattern.ts';

/** Where a face may be cut: most of it, and what runs on to its corners. */
export interface FaceClip {
  inner: CrossSection;
  corner: CrossSection;
}
export interface LayerCut {
  solid: Manifold;
  mark: LayerMark;
}
/** The deepest a layer goes, in joint depths. */
export const depthOf = (l: Layer) => ('waves' in l ? Math.max(0, ...l.waves.flatMap((w) => w.map((p) => p[1]))) : l.depth ?? 1);
/** Outlines all turning the same way, so two that overlap never cancel out. */
export const sameWay = (rings: readonly Ring[]) => rings.map((r): Ring => (turning(r) < 0 ? [...r].reverse() : r));

// A wave as closed outlines from outside the face down to it, left out where it lies in the face: cutting along the face itself leaves dust.
function waveRings(wave: Wave, deep: (share: number) => number) {
  const out: Ring[] = [];
  let run: Vec2[] = [];
  const close = () => {
    if (run.length > 1) out.push([[run[0][0], 0], ...run, [run[run.length - 1][0], 0]]);
    run = [];
  };
  wave.forEach(([at, share], i) => {
    const next = wave[i + 1];
    run.push([at, 1 + deep(share)]);
    if (!next || (share <= 0 && next[1] <= 0)) close();
  });
  return out;
}

/**
 * Layers as solids. `mm`: how deep a depth of 1 is; `most`: the deepest any
 * may go, all of them made shallower together where one would go deeper, so
 * their steps stay; `more`: joints this much deeper still (past uneven faces).
 */
export function layerSolids(wasm: Wasm, own: Own, layers: readonly Layer[], { x, y, mm, most, more = 0, clip = null }: { x: Span; y: Span; mm: number; most: number; more?: number; clip?: FaceClip | null }): LayerCut[] {
  const out: LayerCut[] = [];
  const extra = (l: Layer) => (more && (l.mark ?? 'joint') === 'joint' ? more : 0);
  const deepest = Math.max(0, ...layers.map((l) => depthOf(l) * mm + extra(l)));
  const f = deepest > most ? most / deepest : 1;
  for (const l of layers) {
    const deep = (share: number) => (Math.max(0, share) * mm + (share > 0 ? extra(l) : 0)) * f,
      d = deep(depthOf(l));
    // Less than a layer of filament: not worth a cut.
    if (d < 0.05) continue;
    let where = clip && (l.corner ? clip.corner : clip.inner);
    const stand = l.stand?.length ? own(new wasm.CrossSection(sameWay(l.stand), 'Positive')) : null;
    let solid: Manifold;
    if ('waves' in l) {
      const rings = sameWay(l.waves.flatMap((w) => waveRings(w, deep)));
      if (!rings.length) continue;
      const [from, to] = l.along === 'x' ? x : y;
      const run = own(own(own(new wasm.CrossSection(rings, 'Positive')).extrude(to - from + 2)).translate([0, 0, from - 1]));
      // The outline lies across the way it runs: (place, depth, run) into (x, y, z).
      solid = own(run.transform(l.along === 'x' ? [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1]));
      if (stand) where = own((where ?? own(new wasm.CrossSection([rect(x[0] - 1, y[0] - 1, x[1] + 1, y[1] + 1)], 'Positive'))).subtract(stand));
      if (where) {
        if (where.isEmpty()) continue;
        solid = own(solid.intersect(own(where.extrude(1 + d))));
      }
    } else {
      if (!l.rings.length) continue;
      let cs = own(new wasm.CrossSection(sameWay(l.rings), 'Positive'));
      if (stand) cs = own(cs.subtract(stand));
      if (where) cs = own(cs.intersect(where));
      if (cs.isEmpty()) continue;
      solid = own(cs.extrude(1 + d));
    }
    if (!solid.isEmpty()) out.push({ solid, mark: l.mark ?? 'joint' });
  }
  return out;
}
