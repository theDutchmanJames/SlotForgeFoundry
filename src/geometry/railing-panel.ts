// A railing as a flat panel: u along it, v up, w in from its outer face. It
// prints on its inner face, so all that is drawn on it reaches back to there:
// a handrail and posts the full depth, the infill between them set back.
import { ACCENT_MARK, tagged } from './building-texture.ts';
import { balusterRings, cutOuts } from './mountain-cutouts.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

export type RailingStyle = 'bars' | 'glass' | 'wires' | 'iron' | 'mesh' | 'lattice' | 'solid' | 'clay' | 'hearts' | 'diamonds' | 'clovers' | 'pines' | 'balusters' | 'rounds';
/** The styles, as the lists of the panel name them. */
export const RAILING_STYLES: readonly (readonly [RailingStyle, string])[] = Object.freeze([
  ['bars', 'Bars'],
  ['glass', 'Glass, a wooden handrail'],
  ['wires', 'Wires between posts'],
  ['iron', 'Wrought iron, a row of rings'],
  ['mesh', 'Mesh'],
  ['lattice', 'Lattice, an X between posts'],
  ['solid', 'Solid, a panelled parapet'],
  ['clay', 'Clay, a soft wavy edge'],
  ['hearts', 'Boards with hearts cut out'],
  ['diamonds', 'Boards with diamonds cut out'],
  ['clovers', 'Boards with clover leaves cut out'],
  ['pines', 'Boards with fir trees cut out'],
  ['balusters', 'Turned balusters'],
  ['rounds', 'Seafront, crosses with a ring'],
]);
export const isRailingStyle = (v: unknown): v is RailingStyle => RAILING_STYLES.some(([id]) => id === v);

export interface PanelSize {
  len: number;
  height: number;
  /** Its foot: a solid band this high. */
  band: number;
  thick: number;
  /** Its handrail and posts, about this wide. */
  post: number;
}

/** The panel, without its tabs, from (0, 0, 0) to (len, height, thick). */
export function railingPanel(wasm: Wasm, own: Own, style: RailingStyle, { len, height: H, band, thick: T, post }: PanelSize): Manifold {
  const { Manifold, CrossSection } = wasm;
  const poly = (pts: Ring) => own(new CrossSection([pts], 'Positive'));
  const rect = (u0: number, v0: number, u1: number, v1: number) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  const all = (cs: CrossSection[]) => own(CrossSection.union(cs));
  const bar = ([a, b]: Vec2, [c, d]: Vec2, w: number) => {
    const l = Math.hypot(c - a, d - b) || 1,
      x = (-(d - b) / l) * (w / 2),
      y = ((c - a) / l) * (w / 2);
    return poly([[a - x, b - y], [c - x, d - y], [c + x, d + y], [a + x, b + y]]);
  };
  // From `front` behind the outer face back to the plate.
  const layer = (cs: CrossSection, front: number) => own(own(cs.extrude(T - front)).translate([0, 0, front]));
  const k = post / 3,
    rail = 2.2 * k,
    slim = Math.max(0.8, 1.1 * k),
    back = T * 0.3;
  if (style === 'clay') {
    // One wall, its top in slow waves that end high, its edges softened towards the outside.
    const waves = Math.max(1, Math.round(len / (H * 2.4))), deep = Math.max(0, Math.min((H - band) * 0.32, H * 0.22)), n = Math.max(12, waves * 14);
    const face = poly([[0, 0], [len, 0], ...Array.from({ length: n + 1 }, (_, i): Vec2 => { const u = len * (1 - i / n); return [u, H - deep * (0.5 - 0.5 * Math.cos((2 * Math.PI * waves * u) / len))]; })]);
    const soft = [0.45, 0.2].map((d) => own(face.intersect(own(face.translate([0, -d])))));
    return own(Manifold.union([layer(face, T * 0.36), layer(soft[1], T * 0.16), layer(soft[0], 0)]));
  }
  const v0 = band,
    v1 = H - rail;
  // Posts, closer where the infill needs them.
  const pitch = style === 'lattice' ? 18 : style === 'iron' ? 40 : 32;
  const wide = Math.min(2.4 * k, len / 2),
    n = Math.max(1, Math.round(len / pitch));
  const posts = Array.from({ length: n + 1 }, (_, i) => (i * (len - wide)) / n);
  const frame = [rect(0, 0, len, band), rect(0, v1, len, H), ...posts.map((u) => rect(u, 0, u + wide, H))];
  const bays: Vec2[] = posts.slice(1).map((u, i) => [posts[i] + wide, u]);
  const front = layer(all(frame), 0);
  const high = v1 - v0;
  if (high < 3 || bays[0][1] - bays[0][0] < 3) return front;

  const infill: CrossSection[] = [];
  // Upright bars, evenly, the gaps between them about twice their width.
  const balusters = (from: number, to: number, gap = 2.3) => {
    for (const [a, b] of bays) {
      const m = Math.max(1, Math.round((b - a - gap) / (slim + gap))),
        space = (b - a - m * slim) / (m + 1);
      if (space < 0.8) continue;
      for (let i = 0; i < m; i++) {
        const u = a + space + i * (slim + space);
        infill.push(rect(u, from - 0.1, u + slim, to + 0.1));
      }
    }
  };
  switch (style) {
    case 'bars': {
      // A second rail under the handrail, daylight between them.
      const under = high > 9 ? v1 - 2.2 - slim : v1;
      if (under < v1) infill.push(rect(0, under, len, under + slim));
      balusters(v0, under);
      break;
    }
    case 'iron': {
      // A row of rings under the handrail, the bars under them with a collar.
      const R = Math.min(2.6, high * 0.2),
        low = v1 - 2 * R - slim;
      infill.push(rect(0, low, len, low + slim));
      for (const [a, b] of bays) {
        const m = Math.max(1, Math.floor((b - a) / (2 * R + 0.2))),
          step = (b - a) / m;
        for (let i = 0; i < m; i++) {
          const at: Vec2 = [a + (i + 0.5) * step, v1 - R];
          const disc = (r: number) => own(own(CrossSection.circle(r, 24)).translate(at));
          infill.push(own(disc(R + 0.2).subtract(disc(Math.max(0.5, R - slim * 0.8)))));
          if (step > 2 * R + 0.3) infill.push(rect(at[0] - step / 2 - 0.1, at[1] - slim / 2, at[0] - R + 0.2, at[1] + slim / 2), rect(at[0] + R - 0.2, at[1] - slim / 2, at[0] + step / 2 + 0.1, at[1] + slim / 2));
        }
      }
      balusters(v0, low, 2.8);
      infill.push(rect(0, v0 + (low - v0) * 0.52, len, v0 + (low - v0) * 0.52 + slim));
      break;
    }
    case 'wires': {
      const m = Math.max(2, Math.round(high / 4));
      for (let i = 1; i <= m; i++) {
        const v = v0 + (i * high) / (m + 1);
        infill.push(rect(0, v - slim / 2, len, v + slim / 2));
      }
      break;
    }
    case 'lattice':
      for (const [a, b] of bays) {
        const mid: Vec2 = [(a + b) / 2, (v0 + v1) / 2],
          w = 1.5 * k;
        const x = [bar([a, v0], [b, v1], w), bar([a, v1], [b, v0], w)];
        infill.push(own(all(x).intersect(rect(a - 0.2, v0 - 0.2, b + 0.2, v1 + 0.2))), own(own(CrossSection.circle(1.5 * k, 20)).translate(mid)));
      }
      break;
    case 'mesh':
      // Diagonal wires both ways, in a thin frame of their own.
      for (const [a, b] of bays) {
        const step = 3.6,
          wires: CrossSection[] = [];
        for (let u = a - high; u < b; u += step) wires.push(bar([u, v0], [u + high, v1], 0.9), bar([u, v1], [u + high, v0], 0.9));
        infill.push(own(all(wires).intersect(rect(a - 0.1, v0 - 0.1, b + 0.1, v1 + 0.1))));
      }
      break;
    case 'glass': {
      // Panes in clamps between the posts, daylight over and under them; the handrail of wood.
      const panes = bays.map(([a, b]) => rect(a - 0.1, v0 + 1.1, b + 0.1, v1 - 1.1));
      const steel = all([rect(0, 0, len, band), ...posts.map((u) => rect(u, 0, u + wide, v1 + 0.01))]);
      return own(Manifold.union([tagged(own, layer(steel, 0), 'steel', 0, 'frame'), tagged(own, layer(rect(0, v1, len, H), 0), 'timber', ACCENT_MARK, 'frame'), tagged(own, layer(all(panes), T * 0.5), 'glass', ACCENT_MARK, 'frame')]));
    }
    case 'hearts':
    case 'diamonds':
    case 'clovers':
    case 'pines': {
      // Boards side by side, half a shape sawn out of the edges of each two.
      const cut = bays.map((bay) => cutOuts(wasm, own, style, bay, [v0, v1], k)), holes = cut.flatMap((c) => c.holes), joints = cut.flatMap((c) => c.joints);
      const boards = own(rect(0, v0 - 0.1, len, v1 + 0.1).subtract(all([...holes, rect(-1, -1, 0, 0)])));
      return own(Manifold.union([front, own(layer(boards, back).subtract(own(Manifold.union(joints.map(([a, b]) => own(rect(a, v0, b, v1).extrude(back + 0.35)))))))]));
    }
    case 'balusters':
      for (const bay of bays) infill.push(...balusterRings(bay, [v0, v1], k).map(poly));
      break;
    case 'rounds':
      // A cross in each bay, a ring over its middle.
      for (const [a, b] of bays) {
        const m = Math.max(1, Math.round((b - a) / (high * 1.5))), step = (b - a) / m, w = Math.max(0.9, 1.1 * k), R = Math.min(high * 0.3, step * 0.36);
        for (let i = 0; i < m; i++) {
          const u0 = a + i * step, u1 = u0 + step, at: Vec2 = [(u0 + u1) / 2, (v0 + v1) / 2], disc = (r: number) => own(own(CrossSection.circle(r, 28)).translate(at));
          infill.push(own(own(all([bar([u0, v0], [u1, v1], w), bar([u0, v1], [u1, v0], w)]).intersect(rect(u0 - 0.2, v0 - 0.2, u1 + 0.2, v1 + 0.2))).subtract(disc(R - w * 0.5))), own(disc(R).subtract(disc(Math.max(0.4, R - w)))));
          if (i) infill.push(rect(u0 - w / 2, v0 - 0.1, u0 + w / 2, v1 + 0.1));
        }
      }
      break;
    case 'solid': {
      // A parapet: a panel sunk in each bay, a plain border round it.
      const field = layer(rect(0, v0 - 0.1, len, v1 + 0.1), 0.35),
        sunk = bays.filter(([a, b]) => b - a > 6 && high > 5).map(([a, b]) => own(own(rect(a + 1.6, v0 + 1.4, b - 1.6, v1 - 1.4).extrude(1.2)).translate([0, 0, -0.2])));
      return own(Manifold.union([front, sunk.length ? own(field.subtract(own(Manifold.union(sunk)))) : field]));
    }
  }
  return own(Manifold.union([front, layer(all(infill), back)]));
}

/**
 * The openings of a railing that is one with the side of a staircase, to be
 * cut out of that side in its own plane: the side lies on the plate, so they
 * go right through. `floor` is the line the railing follows (over the noses of
 * the steps, along a landing), left to right; H its height over it, `band` what
 * stays solid at its foot. Bars and posts stand upright, rails follow the line.
 * Glass and wrought iron are drawn as bars; a solid parapet has no openings.
 */
export function railingOpenings(wasm: Wasm, own: Own, style: RailingStyle, floor: readonly Vec2[], { height: H, band, post }: Omit<PanelSize, 'len' | 'thick'>): CrossSection | null {
  if (style === 'solid' || style === 'clay') return null;
  const { CrossSection } = wasm;
  const k = post / 3,
    rail = 2.2 * k,
    wide = 2.4 * k;
  const top = H - rail,
    high = top - band;
  if (high < 3) return null;
  const holes: Ring[] = [];
  for (let s = 0; s + 1 < floor.length; s++) {
    const [ua, za] = floor[s],
      [ub, zb] = floor[s + 1];
    if (ub - ua < 2 * wide + 3) continue;
    const tilt = (zb - za) / (ub - ua);
    // Up a slope a wire is thinner than it is high: two lines of a nozzle at least.
    const slim = Math.max(1.1 * k, 0.8 * Math.hypot(1, tilt));
    const at = (u: number, v: number): Vec2 => [u, za + ((zb - za) * (u - ua)) / (ub - ua) + v];
    const hole = (u0: number, v0: number, u1: number, v1: number) => holes.push([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]);
    const n = Math.max(1, Math.round((ub - ua) / (style === 'lattice' ? 18 : 32)));
    for (let i = 0; i < n; i++) {
      const a = ua + (i * (ub - ua - wide)) / n + wide,
        b = ua + ((i + 1) * (ub - ua - wide)) / n;
      if (b - a < 1.5) continue;
      if (style === 'wires') {
        const m = Math.max(2, Math.round(high / 4)),
          gap = (high - m * slim) / (m + 1);
        for (let j = 0; j <= m; j++) hole(a, band + j * (gap + slim), b, band + j * (gap + slim) + gap);
      } else if (style === 'mesh') {
        const nu = Math.max(1, Math.round((b - a + slim) / 3.2)),
          nv = Math.max(1, Math.round((high + slim) / 3.2)),
          du = (b - a + slim) / nu,
          dv = (high + slim) / nv;
        for (let p = 0; p < nu; p++) for (let q = 0; q < nv; q++) hole(a + p * du, band + q * dv, a + (p + 1) * du - slim, band + (q + 1) * dv - slim);
      } else if (style === 'lattice') {
        // Four triangles round an X.
        const c = (a + b) / 2,
          v = (band + top) / 2,
          // Half as wide as a brace; leaning with the steps the steeper of the two gets thinner.
          long = Math.hypot(b - a, high),
          w = Math.max(0.75 * k, (0.4 * Math.hypot(b - a, high + tilt * (b - a))) / long),
          dx = (w * long) / high,
          dy = (w * long) / (b - a);
        if (c - a <= dx || v - band <= dy) hole(a, band, b, top);
        else holes.push([at(a + dx, band), at(b - dx, band), at(c, v - dy)], [at(b, band + dy), at(b, top - dy), at(c + dx, v)], [at(b - dx, top), at(a + dx, top), at(c, v + dy)], [at(a, top - dy), at(a, band + dy), at(c - dx, v)]);
      } else {
        const under = high > 9 ? top - 2.2 - slim : top,
          m = Math.max(0, Math.round((b - a - 2.3) / (slim + 2.3))),
          gap = (b - a - m * slim) / (m + 1);
        if (under < top) hole(a, under + slim, b, top);
        for (let j = 0; j <= m; j++) hole(a + j * (gap + slim), band, a + j * (gap + slim) + gap, under);
      }
    }
  }
  return holes.length ? own(CrossSection.union(holes.map((r) => own(new CrossSection([r], 'NonZero'))))) : null;
}

/**
 * The lights between the braces of the wall under a stair's landing, to be
 * cut out of it: from `lo`, the side it lies on to print, to `hi`, and
 * from z0 to z1 up it. Each closes to a point at 45°, so nothing hangs in
 * the air. In (across, up); null where there is no room.
 */
export function braceLights(wasm: Wasm, own: Own, lo: number, hi: number, z0: number, z1: number, bar = 3): CrossSection | null {
  const wide = hi - lo, high = z1 - z0;
  if (wide < 6 || high < 8) return null;
  const n = Math.max(1, Math.round(high / (1.4 * wide))), h = (high + bar) / n - bar, side = hi - h / 2;
  if (h < 5) return null;
  const rings = Array.from({ length: n }, (_, k): Vec2[] => {
    const a = z0 + k * (h + bar), b = a + h, mid = a + h / 2;
    return side > lo + 0.5 ? [[lo, a], [side, a], [hi, mid], [side, b], [lo, b]] : [[lo, a], [Math.min(hi, lo + h / 2), mid], [lo, b]];
  });
  return own(new wasm.CrossSection(rings, 'Positive'));
}
