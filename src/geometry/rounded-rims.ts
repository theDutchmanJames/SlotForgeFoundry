// Rounded edges on a building: the outside top edge of its base plate and
// of a flat roof, where the kit shows a plain sharp slab. The walls, the
// sloped roofs and the trims meet other parts edge to edge and stay sharp.
// A part that prints upside down has its edge on the plate, where a round
// would hang over nothing: it is bevelled at 45° instead.
// A slab cut to fit the plate is rounded round its whole outline, not along
// the seams between its pieces.
import { offsetPoints } from './footprint-building.ts';
import type { Deletable, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';
import { kitShapes } from './kit-shapes.ts';

/** A part of a kit as its rim is rounded. */
interface Slab {
  id: string;
  role: string;
  solid: Manifold;
  lie?: readonly number[];
  flip?: boolean;
}
const STEPS = 4; // facets round the edge
const RIM = 0.3; // the strip along the outline that shows how high its edge is
const WELD = 0.1; // pieces of one slab closer than this are joined

/** The slabs of a kit: its parts by what they are cut from, bases and flat roofs only. */
function slabs<T extends Slab>(parts: readonly T[]) {
  const out = new Map<string, T[]>();
  for (const p of parts) {
    // As it stands, or upside down; not a sloped panel, turned to lie flat, nor a door's step.
    if (!['base', 'buildingBase', 'roof'].includes(p.role) || /^step/.test(p.id) || (p.lie ? p.lie.some((v) => v) : !p.flip)) continue;
    const key = p.id.replace(/-\d+$/, '');
    out.set(key, [...(out.get(key) ?? []), p]);
  }
  return [...out.values()];
}
const area = (r: readonly Vec2[]) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2;

/** Rounds the outside top edges of the bases and flat roofs of a kit, by `radius` mm: each part's solid is replaced. */
export function roundRims<T extends Slab>(wasm: Wasm, parts: readonly T[], radius: number) {
  for (const group of slabs(parts)) {
    const temp: Deletable[] = [];
    const own: Own = (s) => (temp.push(s), s);
    const { sweep } = kitShapes(wasm, own);
    try {
      const boxes = group.map((p) => p.solid.boundingBox());
      const low = Math.min(...boxes.map((b) => b.min[2])), high = Math.max(...boxes.map((b) => b.max[2]));
      const sliceAt = (z: number) => own(own(wasm.CrossSection.union(group.map((p) => own(p.solid.slice(z))))).offset(WELD, 'Miter', 4));
      const whole = own(own(wasm.CrossSection.union(group.map((p) => own(p.solid.project())))).offset(WELD, 'Miter', 4));
      // The outline as drawn again, clear of the arithmetic's dust.
      const outline = own(own(whole.offset(-WELD, 'Miter', 4)).simplify(1e-3));
      const strip = own(outline.subtract(own(outline.offset(-RIM, 'Miter', 4))));
      const full = strip.area();
      if (!(full > 0)) continue;
      // How high the edge is: the highest level nearly all of the strip along it reaches (a railing's posts or a rooflight stand past it).
      const reaches = (z: number) => own(sliceAt(z).intersect(strip)).area() > 0.9 * full;
      const heights = [...new Set(group.flatMap((p) => {
        const m = p.solid.getMesh();
        const zs: number[] = [];
        for (let i = 2; i < m.vertProperties.length; i += m.numProp) zs.push(Math.round(m.vertProperties[i] * 1e3) / 1e3);
        return [...new Set(zs)];
      }))].filter((z) => z > low + 0.1 && z <= high + 1e-3).sort((a, b) => b - a);
      const rim = heights.find((z) => reaches(z - 0.02));
      if (rim === undefined) continue;
      const r = Math.min(radius, 0.5 * (rim - low));
      // Upright under the edge as far as it is rounded: a dome or a slope has no such edge.
      if (!reaches(rim - r) || r < 0.05) continue;
      const profile: Vec2[] = [[-0.5, rim - r]];
      const steps = group.some((p) => p.flip) ? 1 : STEPS;
      for (let k = 0; k <= steps; k++) {
        const a = (Math.PI / 2) * (k / steps);
        profile.push([r - r * Math.cos(a), rim - r + r * Math.sin(a)]);
      }
      profile.push([r, rim + 0.02], [-0.5, rim + 0.02]);
      const cuts: Manifold[] = [];
      for (const ring of outline.toPolygons() as Ring[]) {
        // Walked with the slab on its left: the outline, and round any courtyard.
        const n = ring.length, inner = offsetPoints(ring, -r - 1);
        if (Math.abs(area(ring)) < 1) continue;
        ring.forEach((a, i) => {
          const b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const d: Vec2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], inward: Vec2 = [-d[1], d[0]];
          // Along this edge between the mitres at its two corners, so the next edge's rounding meets it.
          let cut = sweep(profile, [...inward, 0], [0, 0, 1], [...a, 0], [...d, 0], -2 * r - 2, l + 2 * r + 2);
          for (const [p, q, keep] of [[a, inner[i], 1], [b, inner[(i + 1) % n], -1]] as [Vec2, Vec2, 1 | -1][]) {
            const m = Math.hypot(q[0] - p[0], q[1] - p[1]);
            // Square to the mitre, towards the middle of this edge.
            const s: Vec2 = [((q[1] - p[1]) / m) * keep, (-(q[0] - p[0]) / m) * keep];
            cut = own(cut.trimByPlane([s[0], s[1], 0], s[0] * p[0] + s[1] * p[1] - 1e-4));
          }
          if (!cut.isEmpty()) cuts.push(cut);
        });
      }
      if (!cuts.length) continue;
      const cutter = own(wasm.Manifold.union(cuts));
      for (const p of group) {
        const next = p.solid.subtract(cutter);
        p.solid.delete();
        p.solid = next;
      }
    } finally {
      for (const s of temp) s.delete();
    }
  }
}
