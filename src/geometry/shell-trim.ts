// The finer details of shaped and connected buildings, at any wall angle:
// corner stones, a cornice, tiles and other textures on their roofs, ridge
// and hip tiles, roofing felt. All of it is part of a wall or a roof panel
// and stands up from the face that prints upwards.
import { DETAIL } from './detail-sizes.ts';
import { overOf, sideOf, underOf } from './opening-shapes.ts';
import { ROOF_TEXTURES, cutDepth, isTextured, painted, roofJoints, roofSink, sinkOf, tagged } from './building-texture.ts';
import { trimOf } from './shell-details.ts';
import { checkRoofEdge } from './trim-roof.ts';
import type { Finish, TextureSettings } from './building-texture.ts';
import type { ShellOpening, ShellWall } from './shell-details.ts';
import type { Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

/** The finer details a shaped or a connected building can have. */
export interface ShellDetail {
  /** The colour of a thin edge round the roof; not there without one. */
  roofEdge?: string;
  roofTexture: string;
  quoins: boolean;
  ridgeTiles: boolean;
  felt: boolean;
}
export const SHELL_DETAIL_DEFAULTS = Object.freeze({ roofTexture: 'plain', quoins: false, ridgeTiles: false, felt: false });
/** The cornices of a shaped building, on its top storey. */
export const SHELL_CORNICES = Object.freeze([['none', 'None'], ['plain', 'A plain band'], ['moulded', 'Moulded, in steps'], ['dentils', 'Moulded, with blocks']]);
/** A corner turning less than this, degrees, is one of a round wall: no stones on it. */
const QUOIN_TURN = 35;

export function checkShellDetail(b: ShellDetail) {
  checkRoofEdge(b);
  if (!ROOF_TEXTURES.some(([id]) => id === b.roofTexture)) throw Error('Choose a roof texture from the list.');
  for (const [key, name] of [['quoins', 'corner stones'], ['ridgeTiles', 'ridge tiles'], ['felt', 'roofing felt on a flat roof']] as const) if (typeof b[key] !== 'boolean') throw Error('Choose whether the building has ' + name + '.');
}

/** What an opening and all round it takes up on its wall: [from, foot, to, top], from the floor up. */
export const taken = (o: ShellOpening) => {
  const t = trimOf(o), side = sideOf(o);
  return [o.at - o.width / 2 - t - side, o.sill - (o.type === 'window' ? t : 0) - underOf(o), o.at + o.width / 2 + t + side, o.sill + o.height + t + overOf(o)];
};
/** Whether a storey this high has room for a cornice over its openings. */
export const corniceFits = (openings: readonly ShellOpening[], height: number) => openings.every((o) => taken(o)[3] <= height - DETAIL.corniceHigh - 0.5);

/**
 * Corner stones up a wall's ends and a cornice along its top, mitred with the
 * next walls' at any angle. turns: how much the outline turns at the wall's
 * start and end, degrees (an inside corner negative), null where no corner is
 * free. index: its number round the building, so stones long on one wall are
 * short on the next.
 */
export function shellStones(wasm: Wasm, own: Own, solid: Manifold, w: ShellWall, { floor, top, wall, openings, turns, quoins, cornice = 'none' }: { floor: number; top: number; wall: number; openings: readonly ShellOpening[]; turns: readonly (number | null)[]; quoins: boolean; cornice?: string }, settings: TextureSettings, finish: Finish): Manifold {
  const L = w.length, sink = sinkOf(settings, finish, wall, 0.05);
  const lean = turns.map((t) => (t === null ? 0 : Math.tan((t * Math.PI) / 360)));
  const add: Manifold[] = [];
  // A block from u0 to u1 along the wall, standing `out` of it; null for an end that follows its corner's mitre.
  const block = (u0: number | null, u1: number | null, out: number, z0: number, z1: number, deep = sink) => {
    const at = (u: number | null, n: number, end: number): Vec2 => {
      const v = u ?? (end ? L + n * lean[1] : -n * lean[0]);
      return [w.a[0] + w.dir[0] * v - w.inward[0] * n, w.a[1] + w.dir[1] * v - w.inward[1] * n];
    };
    // Outward lies to the right of the wall's direction: counter-clockwise from the outside in.
    const ring: Ring = [at(u0, out, 0), at(u1, out, 1), at(u1, -deep, 1), at(u0, -deep, 0)];
    add.push(own(own(own(new wasm.CrossSection([ring], 'Positive')).extrude(z1 - z0)).translate([0, 0, z0])));
  };
  const H = cornice === 'none' ? 0 : DETAIL.corniceHigh, zc = top - H;
  if (H) {
    const out = DETAIL.cornice;
    if (cornice === 'plain') block(null, null, out * 0.5, zc, top);
    else {
      // In steps, each within the one behind it, so it prints face up; blocks in the hollow under the top step.
      const blocks = cornice === 'dentils';
      block(null, null, out * 0.3, zc, top);
      if (!blocks) block(null, null, out * 0.65, zc + H * 0.35, top);
      block(null, null, out, zc + H * 0.65, top);
      if (blocks) {
        const { dentil: dw, dentilGap: dg } = DETAIL, n = Math.max(1, Math.floor((L - dg) / (dw + dg))), pitch = L / n;
        // They stand on the step behind them; sunk as deep as that is under wear, the end ones would reach into the next wall.
        const shallow = Math.min(sink, isTextured(finish) ? cutDepth(settings) + 0.1 : 0.05);
        // At an inside corner the next wall's cornice takes the first of them.
        for (let k = 0; k < n; k++) if ((k + 0.5) * pitch - dw / 2 > -Math.min(0, lean[0]) * out && (k + 0.5) * pitch + dw / 2 < L + Math.min(0, lean[1]) * out) block((k + 0.5) * pitch - dw / 2, (k + 0.5) * pitch + dw / 2, out * 0.7, zc + H * 0.25, zc + H * 0.65 + 0.01, shallow);
      }
    }
  }
  if (quoins) {
    const { quoinLong, quoinShort, quoinHigh, quoinGap, quoinOut: q } = DETAIL;
    const n = Math.max(1, Math.round((zc - floor) / quoinHigh)), h = (zc - floor) / n;
    const clear = openings.map(taken);
    const free = (u0: number, z0: number, u1: number, z1: number) => !clear.some(([a0, c0, a1, c1]) => u0 < a1 && a0 < u1 && z0 - floor < c1 && c0 < z1 - floor);
    for (const end of [0, 1]) {
      const t = turns[end];
      if (t === null || t < QUOIN_TURN) continue;
      for (let k = 0; k < n; k++) {
        const z0 = floor + k * h + (k ? quoinGap / 2 : 0), z1 = floor + (k + 1) * h - (k < n - 1 || H ? quoinGap / 2 : 0);
        const first = (k % 2 === 0) === (end === 0) ? quoinLong : quoinShort;
        for (const wide of new Set([first, quoinShort])) {
          // Never past the middle of a short wall, nor over an opening.
          if (2 * wide + 1 > L || !free(end ? L - wide : 0, z0, end ? L : wide, z1)) continue;
          if (end) block(L - wide, null, q, z0, z1);
          else block(null, wide, q, z0, z1);
          break;
        }
      }
    }
  }
  return add.length ? own(solid.add(painted(own, own(wasm.Manifold.union(add)), 'trim'))) : solid;
}

/** The roof plane z = ax + cy + k. */
type Plane = readonly [number, number, number];
/** An edge where a panel meets the next at a ridge or a hip: two points on the plan and the way into the panel. */
export interface RoofEdge {
  p: Vec2;
  q: Vec2;
  inward: Vec2;
}
// Without the crumbs a joint can leave at an edge.
const whole = (own: Own, wasm: Wasm, solid: Manifold) => {
  const bodies = solid.decompose().map(own);
  const kept = bodies.filter((q) => q.volume() > 1);
  return kept.length === bodies.length || !kept.length ? solid : kept.length === 1 ? kept[0] : own(wasm.Manifold.union(kept));
};

/** A sloped panel with its texture cut into its top, tiles along its ridges and hips. eave: a point on its lower edge. */
export function dressPanel(wasm: Wasm, own: Own, panel: Manifold, { top, eave, edges, thick }: { top: Plane; eave: Vec2; edges: readonly RoofEdge[]; thick: number }, b: TextureSettings & ShellDetail): Manifold {
  const [a, c, k] = top, t = Math.hypot(a, c), len = Math.hypot(t, 1), smooth = panel;
  if (b.roofTexture !== 'plain' && t > 1e-6) {
    const joints = roofJoints(wasm, own, panel, { dir: [a / t, c / t], t, eave, topAt: (x, y) => a * x + c * y + k, bounds: panel.boundingBox(), thick }, b, b.roofTexture);
    if (joints) panel = whole(own, wasm, own(panel.subtract(joints)));
  }
  if (!b.ridgeTiles || !edges.length) return panel;
  const { ridge: down, ridgeUp: up, ridgeLong } = DETAIL, gap = 0.5;
  const sink = roofSink(b, b.roofTexture, thick);
  const over = (s: Manifold, z: number) => own(s.trimByPlane([-a / len, -c / len, 1 / len], (k + z * len) / len));
  const { min, max } = panel.boundingBox();
  // From just inside its top to the height of the tiles, over the panel's own plan.
  // Of the panel before its texture: smooth tiles, and many times quicker to cut.
  const layer = over(own(smooth.translate([0, 0, up * len])), -sink);
  const strips: Manifold[] = [];
  const prism = (o: Vec2, e: Vec2, m: Vec2, e0: number, e1: number, m0: number, m1: number) => {
    const at = (u: number, v: number): Vec2 => [o[0] + e[0] * u + m[0] * v, o[1] + e[1] * u + m[1] * v];
    const ring: Ring = [at(e0, m0), at(e1, m0), at(e1, m1), at(e0, m1)];
    if (e[0] * m[1] - e[1] * m[0] < 0) ring.reverse();
    return own(own(own(new wasm.CrossSection([ring], 'Positive')).extrude(max[2] - min[2] + 40)).translate([0, 0, min[2] - 20]));
  };
  for (const { p, q, inward } of edges) {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 1) continue;
    const e: Vec2 = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
    const strip = own(layer.intersect(prism(p, e, inward, 0, long, -1, down)));
    if (strip.isEmpty() || strip.volume() < 1) continue;
    // Its own length on the panel, which an edge drawn long runs past.
    const mesh = strip.getMesh();
    let e0 = Infinity, e1 = -Infinity;
    for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp) {
      const v = (mesh.vertProperties[i] - p[0]) * e[0] + (mesh.vertProperties[i + 1] - p[1]) * e[1];
      e0 = Math.min(e0, v), e1 = Math.max(e1, v);
    }
    const n = Math.max(1, Math.round((e1 - e0) / ridgeLong)), cuts: Manifold[] = [];
    for (let i = 1; i < n; i++) {
      const u = e0 + (i * (e1 - e0)) / n;
      cuts.push(prism(p, e, inward, u - gap / 2, u + gap / 2, -2, down + 1));
    }
    strips.push(cuts.length ? own(strip.subtract(over(own(wasm.Manifold.union(cuts)), up * 0.4))) : strip);
  }
  return strips.length ? whole(own, wasm, own(panel.add(own(wasm.Manifold.union(strips))))) : panel;
}

/** A flat roof laid with felt in strips, each lapped in lengths: fine lines in its top. */
export function feltRoof(wasm: Wasm, own: Own, roof: Manifold, thick: number, b: TextureSettings): Manifold {
  const { min, max } = roof.boundingBox(), top = max[2], w = b.textureJoint!, deep = Math.min(b.textureDepth!, thick / 3), wide = DETAIL.felt, lap = 4 * wide;
  const [x0, x1] = [min[0], max[0]], n = Math.max(1, Math.round((x1 - x0) / wide)), step = (x1 - x0) / n;
  const lines: Manifold[] = [];
  const bar = (a0: number, c0: number, a1: number, c1: number) => lines.push(own(own(wasm.Manifold.cube([a1 - a0, c1 - c0, deep + 1])).translate([a0, c0, top - deep] as Vec3)));
  for (let i = 0; i < n; i++) {
    if (i) bar(x0 + i * step - w / 2, min[1] - 1, x0 + i * step + w / 2, max[1] + 1);
    for (let y = min[1] + lap * (i % 2 ? 0.5 : 0.85); y < max[1] - 5; y += lap) bar(x0 + i * step, y - w / 2, x0 + (i + 1) * step, y + w / 2);
  }
  return lines.length ? whole(own, wasm, own(roof.subtract(tagged(own, own(wasm.Manifold.union(lines)), 'felt', 1, 'roof')))) : roof;
}
