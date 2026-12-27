// A catch fence: steel posts, upright or cranked over towards the track at
// the top, and mesh on their track side. It stands on a wall, its pegs in the
// wall's top, or against the front of a stand, its posts down to the table.
// Every part prints flat: a post on its side, a mesh on its back. Round a
// bend each mesh is a flat chord from post to post, the leaning ones a little
// shorter or longer at the top, so that nothing has to be bent.
import { tagged } from './building-texture.ts';
import { facing, type Tools } from './plain-kind.ts';
import { detailScale } from './thickness.ts';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const CATCH_FENCES = Object.freeze([['none', 'None'], ['straight', 'Upright'], ['leaning', 'Leaning over the track']] as const);
/** The settings of a catch fence, wherever it stands. */
export interface CatchFence {
  fence: (typeof CATCH_FENCES)[number][0];
  /** From what it stands on to its top. */
  fenceHeight: number;
  /** How far its top leans over, in degrees. */
  lean: number;
  /** Its posts at most this far apart. */
  fenceSpacing: number;
}
export const CATCH_FENCE = Object.freeze({ fence: 'none', fenceHeight: 46, lean: 30, fenceSpacing: 40 } as const);
export const CATCH_FENCE_LIMITS = Object.freeze({ fenceHeight: [14, 120], lean: [10, 50], fenceSpacing: [20, 120] } as const);

/** Its sizes at the scale of the building being made. */
export function fenceSizes(f: CatchFence) {
  const k = detailScale(), leaning = f.fence === 'leaning', a = leaning ? (f.lean * Math.PI) / 180 : 0;
  const deep = Math.max(2, 3 * k), knee = leaning ? f.fenceHeight * 0.62 : f.fenceHeight, up = leaning ? (f.fenceHeight - knee) / Math.cos(a) : 0, mesh = Math.max(1, 1.1 * k), cable = Math.max(0.4, 0.5 * k);
  return {
    k, a, leaning, knee, up, mesh, cable, deep,
    wide: Math.max(1.6, 2.4 * k), // a post, along the fence
    peg: { deep: Math.max(1.4, 2 * k), long: Math.max(3, 5 * k), play: 0.15 },
    /** How far its track side comes from the middle of its posts. */
    reach: deep / 2 + up * Math.sin(a) + mesh + cable + 0.4,
  };
}
/** What a wall needs to take the pegs of its posts. */
export const pegRoom = (f: CatchFence) => { const { peg } = fenceSizes(f); return peg.deep + 2 * peg.play + 2 * Math.max(0.85, 1.1 * detailScale()); };

/** A post on the plan: where it stands, which way the fence runs there (radians; the track is to the right of it), and what it stands on. */
export interface FencePost { at: Vec2; way: number; z: number }
/** A mesh runs over as many bays as lie in one line and on the plate. */
const LONGEST = 182;
/** A way straight along x or y is exactly so: a part then goes on the plate by its side. */
const exact = (v: number) => Math.round(v * 1e9) / 1e9;
const turned = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
function bays(run: readonly FencePost[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < run.length; ) {
    let j = i + 1;
    while (j + 1 < run.length && turned(run[j + 1].way - run[i].way) < 1e-6 && Math.hypot(run[j + 1].at[0] - run[i].at[0], run[j + 1].at[1] - run[i].at[1]) <= LONGEST) j++;
    out.push([i, j]);
    i = j;
  }
  // The last piece no stub beside a long one: two even ones.
  if (out.length > 1) {
    const [[i, j], [m, n]] = out.slice(-2);
    if (j === m && turned(run[n].way - run[i].way) < 1e-6 && n - m < j - i - 1) { const mid = Math.floor((i + n) / 2); out.splice(-2, 2, [i, mid], [mid, n]); }
  }
  return out;
}
/** The parts of a fence, without geometry. */
export function fenceLayout(f: CatchFence, runs: readonly (readonly FencePost[])[]): KitPartInfo[] {
  if (f.fence === 'none') return [];
  const out: KitPartInfo[] = [], meshes = runs.reduce((n, r) => n + bays(r).length, 0), posts = runs.reduce((n, r) => n + r.length, 0);
  for (let i = 1; i <= posts; i++) out.push({ id: 'catch-post-' + i, name: 'Catch fence, post ' + i, role: 'frame' });
  for (let i = 1; i <= meshes; i++) {
    out.push({ id: 'catch-mesh-' + i, name: 'Catch fence, mesh ' + i, role: 'frame' });
    if (f.fence === 'leaning') out.push({ id: 'catch-top-' + i, name: 'Catch fence, leaning mesh ' + i, role: 'frame' });
  }
  return out;
}

/** A post in its own frame: u along the fence, the track towards -y, standing on z 0; a peg below, or down to `foot`. */
function post(T: Tools, f: CatchFence, foot: number, behind: number): Manifold {
  const s = fenceSizes(f), h = s.deep / 2, [sin, cos] = [Math.sin(s.a), Math.cos(s.a)], out = h * Math.tan(s.a / 2);
  const ring: Ring = [[-h, foot], [h, foot]];
  // A stiffening plate behind its foot, as far as the wall is wide; a small one at the crank.
  const plate = Math.min(2.4 * s.k, behind - h - 0.2);
  if (!foot && plate > 0.7) ring.push([h + plate, 0], [h + plate, 0.9 * s.k], [h, 1.2 * s.k + 2 * plate]);
  if (s.leaning) ring.push([h, s.knee + out], [h * cos - s.up * sin, s.knee + h * sin + s.up * cos], [-h * cos - s.up * sin, s.knee - h * sin + s.up * cos], [-h, s.knee - out]);
  else ring.push([h, s.knee], [-h, s.knee]);
  const body = T.sweep(ring, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -s.wide / 2, s.wide / 2);
  if (foot) return body;
  return T.union(body, T.box(-s.wide / 2, -s.peg.deep / 2, -s.peg.long, s.wide / 2, s.peg.deep / 2, 0.01));
}
/** The hole for a post's peg in the top of a wall, in the post's frame. */
export function pegHole(T: Tools, f: CatchFence): Manifold {
  const { wide, peg } = fenceSizes(f), p = peg.play;
  return T.box(-wide / 2 - p, -peg.deep / 2 - p, -peg.long - 0.3, wide / 2 + p, peg.deep / 2 + p, 20);
}
/** A mesh within an outline (counter-clockwise, its foot along v 0): an edge all round, wires crosswise, a cable or two raised on its face. */
function meshOf(T: Tools, outline: Ring, s: ReturnType<typeof fenceSizes>): Manifold {
  const { own, wasm: { CrossSection } } = T, all = T.poly(outline), edge = Math.max(1, 1.2 * s.k), wire = Math.max(0.8, 0.8 * s.k), pitch = Math.max(4.4, 6 * s.k);
  const x0 = Math.min(...outline.map((p) => p[0])), x1 = Math.max(...outline.map((p) => p[0])), y0 = Math.min(...outline.map((p) => p[1])), y1 = Math.max(...outline.map((p) => p[1])), H = y1 - y0;
  const inner = own(all.offset(-edge, 'Miter', 3)), bits: CrossSection[] = [own(all.subtract(inner))];
  const slope = 1.15, dx = (wire / 2) * Math.hypot(1, 1 / slope), run = H / slope;
  // Diamonds, higher than wide, from one side to the other.
  for (let x = x0 - run - pitch + ((x1 - x0) % pitch) / 2; x < x1 + pitch; x += pitch)
    for (const [a, b] of [[x, x + run], [x + run, x]]) bits.push(T.poly([[a - dx, y0], [a + dx, y0], [b + dx, y1], [b - dx, y1]]));
  const flat = own(own(CrossSection.union(bits)).intersect(all)), wires = [T.own(flat.extrude(s.mesh))];
  const n = H > 26 * s.k ? 2 : 1, high = Math.max(0.9, 1 * s.k);
  const cables = own(CrossSection.union([...Array.from({ length: n }, (_, i) => y0 + (H * (i + 1)) / (n + 1)), y1 - edge / 2].map((y) => T.poly([[x0, y - high / 2], [x1, y - high / 2], [x1, y + high / 2], [x0, y + high / 2]]))));
  wires.push(own(own(cables.intersect(all)).extrude(s.mesh + s.cable)));
  return T.union(...wires);
}

/** The parts of a fence where it stands. `foot`: how far down its posts go (0: a peg); `behind`: how much there is behind the middle of a post to stand on. */
export function buildFence(T: Tools, f: CatchFence, runs: readonly (readonly FencePost[])[], { foot = 0, behind = 0 } = {}): KitPart[] {
  if (f.fence === 'none') return [];
  const s = fenceSizes(f), { own } = T, solids: Omit<KitPart, 'id' | 'name' | 'role'>[] = [], meshes: typeof solids = [];
  const steel = (m: Manifold) => tagged(own, m, 'steel', 0, 'frame');
  for (const run of runs) {
    for (const p of run) {
      const deg = (p.way * 180) / Math.PI;
      solids.push({ solid: steel(own(own(post(T, f, -foot, behind).rotate([0, 0, deg])).translate([p.at[0], p.at[1], p.z]))), ...facing([exact(Math.cos(p.way)), exact(Math.sin(p.way)), 0]), apart: [16 * Math.sin(p.way), -16 * Math.cos(p.way), 10] });
    }
    for (const [i, j] of bays(run)) {
      const [p, q] = [run[i], run[j]], front = ({ way }: FencePost): Vec2 => [exact(Math.sin(way)), -exact(Math.cos(way))], [fp, fq] = [front(p), front(q)], h = s.deep / 2;
      const A: Vec2 = [p.at[0] + fp[0] * h, p.at[1] + fp[1] * h], B: Vec2 = [q.at[0] + fq[0] * h, q.at[1] + fq[1] * h], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const d: Vec2 = [exact((B[0] - A[0]) / len), exact((B[1] - A[1]) / len)], n: Vec2 = [d[1], -d[0]], dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
      // Clear of the nearer edge of posts that stand at a slant to it, and of the next mesh round the bend.
      const slant = Math.max(Math.abs(dot(fp, d)), Math.abs(dot(fq, d))), off = 0.03 + (s.wide / 2) * slant, thick = s.mesh + s.cable, short = 0.1 + (off + thick) * slant * 1.05;
      const from = i ? short : -s.wide / 2, to = j < run.length - 1 ? len - short : len + s.wide / 2, fold = s.leaning ? (off + thick) * Math.tan(s.a / 2) + 0.1 : 0, crank = s.knee - h * Math.tan(s.a / 2);
      const place = (m: Manifold, v: Vec3, out: Vec3, z: number) => steel(own(m.transform([d[0], d[1], 0, 0, ...v, 0, ...out, 0, A[0] + out[0] * off, A[1] + out[1] * off, z + out[2] * off, 1])));
      meshes.push({ solid: place(meshOf(T, [[from, 0.2], [to, 0.2], [to, crank - fold], [from, crank - fold]], s), [0, 0, 1], [n[0], n[1], 0], p.z), ...facing([n[0], n[1], 0]), apart: [n[0] * 30, n[1] * 30, 10] });
      if (!s.leaning) continue;
      // Up along the leaning part of the two posts, which draw together or apart round a bend.
      const [sin, cos] = [Math.sin(s.a), Math.cos(s.a)], ahead = dot(fp, n) * sin, rise = Math.hypot(ahead, cos), up: Vec3 = [(n[0] * ahead) / rise, (n[1] * ahead) / rise, cos / rise], out: Vec3 = [(n[0] * cos) / rise, (n[1] * cos) / rise, -ahead / rise];
      const drift = (g: Vec2, v: number) => ((v / rise) * sin) * dot(g, d), v0 = fold, v1 = s.up * rise;
      const outline: Ring = [[from + drift(fp, v0), v0], [to + drift(fq, v0), v0], [to + drift(fq, v1), v1], [from + drift(fp, v1), v1]];
      meshes.push({ solid: place(meshOf(T, outline, s), up, out, p.z + crank), ...facing(out), apart: [n[0] * 34, n[1] * 34, 26] });
    }
  }
  return fenceLayout(f, runs).map((info, i) => ({ ...info, ...[...solids, ...meshes][i] }));
}
/** How it goes together, for the notes of what it stands on. */
export const fenceSteps = (f: CatchFence, pegs: boolean) => (f.fence === 'none' ? [] : [
  (pegs ? 'Push the posts of the catch fence into the holes in the top of the wall' : 'Glue the posts of the catch fence to the front of the stand, their feet on the table') + (f.fence === 'leaning' ? ', leaning towards the track' : '') + ', then glue the meshes to their track side, end to end on a post, the raised cables towards the track' + (f.fence === 'leaning' ? '; the leaning ones last.' : '.'),
]);
