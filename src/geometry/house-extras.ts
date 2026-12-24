// A small balcony at an upstairs door and a bay window: the parts of two
// extras (extras.ts), made against a wall along y = 0, the building behind it
// at y > 0, z up from the table. The balcony's slab and the bay's foot print
// upside down, the bay stands up as it is, railings lie flat: no supports.
import { painted } from './building-texture.ts';
import { kitShapes } from './kit-shapes.ts';
import type { RailingStyle } from './railing-panel.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

/** How far a balcony's brackets reach down under its slab, and its slab, mm at 1:32. */
export const BALCONY = { drop: 7, slab: 2.8, rail: 20 };
export interface HousePart { key: string; solid: Manifold; pose: 'up' | 'down' | 'flat'; outward?: Vec3; apart: Vec3 }

/** A balcony whose floor is at z. */
export function balcony(wasm: Wasm, own: Own, e: { at: number; width: number; reach: number; railing: string }, z: number): HousePart[] {
  const { box, sweep, railing } = kitShapes(wasm, own), k = detailScale();
  const x0 = e.at - e.width / 2, x1 = e.at + e.width / 2, P = Math.max(2.4, BALCONY.slab * k), drop = BALCONY.drop * k, w = Math.max(1.4, 2.4 * k);
  // Curved brackets: one near each end, and between them about every 40 mm.
  const n = Math.max(2, Math.round(e.width / (40 * k)) + 1), a = 2 * k, out = e.reach * 0.8, foot = Math.max(1.5, 1.8 * k);
  const curve: Vec2[] = Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * (Math.PI / 2); return [-foot - (out - foot) * (1 - Math.sin(t)), z - P - drop * (1 - Math.cos(t))]; });
  const side: Ring = [[0, z - P + 0.01], [-out, z - P + 0.01], ...curve, [0, z - P - drop]];
  const brackets = Array.from({ length: n }, (_, i) => { const x = x0 + a + (i * (e.width - 2 * a - w)) / (n - 1); return sweep(side, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x, x + w); });
  let slab = own(wasm.Manifold.union([box(x0, -e.reach, z - P, x1, 0, z), ...brackets]));
  const thick = Math.max(1.4, 2 * k), inset = Math.max(1.1, 1.2 * k), spec = { band: 1.6 * k, thick, height: BALCONY.rail * k, post: 2.6 * k, tab: 1.2, style: e.railing as RailingStyle };
  const long = e.reach - inset - thick - 0.6;
  const panels = [
    { key: 'rail-1', p: railing({ from: [x1 - inset, -e.reach], dir: [-1, 0], len: e.width - 2 * inset, inward: [0, 1], z, inset, spec }), outward: [0, -1, 0] as Vec3 },
    { key: 'rail-2', p: railing({ from: [x0, -e.reach + inset + thick + 0.2], dir: [0, 1], len: long, inward: [1, 0], z, inset, spec }), outward: [-1, 0, 0] as Vec3 },
    { key: 'rail-3', p: railing({ from: [x1, -0.4], dir: [0, -1], len: long, inward: [-1, 0], z, inset, spec }), outward: [1, 0, 0] as Vec3 },
  ];
  slab = own(slab.subtract(own(wasm.Manifold.union(panels.flatMap((q) => q.p.pockets)))));
  return [
    { key: 'slab', solid: slab, pose: 'down', apart: [0, -20, 0] },
    ...panels.map((q): HousePart => ({ key: q.key, solid: q.p.panel, pose: 'flat', outward: q.outward, apart: [q.outward[0] * 12, -20 + q.outward[1] * 12, 8] })),
  ];
}

/** A bay's corners on the plan, from left to right; short straight returns join it to the wall, where a sharp corner would be too thin to print. */
export function bayOutline(e: { at: number; width: number; reach: number; shape: string }): Vec2[] {
  const x0 = e.at - e.width / 2, x1 = e.at + e.width / 2, back = -Math.max(1.4, 1.8 * detailScale()), run = e.shape === 'square' ? 0 : Math.min(e.reach + back, e.width / 4);
  return [[x0, back], [x0 + run, -e.reach], [x1 - run, -e.reach], [x1, back]];
}

/** A bay window from z up; on the table when `grounded`, otherwise on a corbel. */
export function bay(wasm: Wasm, own: Own, e: { at: number; width: number; reach: number; height: number; shape: string }, z: number, grounded: boolean): HousePart[] {
  const { Manifold, CrossSection } = wasm, { poly, sweep } = kitShapes(wasm, own), k = detailScale();
  const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
  const line = bayOutline(e), plan = poly([[line[0][0], 0], ...line, [line[3][0], 0]]), t = Math.max(1.6, 2.2 * k), top = z + e.height;
  // Grown on its three outer sides only; flush with the wall.
  const front = poly([[e.at - e.width, -3 * e.reach - 20], [e.at + e.width, -3 * e.reach - 20], [e.at + e.width, 0], [e.at - e.width, 0]]);
  const grown = (d: number) => own(own(plan.offset(d, 'Miter', 3)).intersect(front));
  const up = (cs: ReturnType<typeof poly>, a: number, b: number) => sweep(cs, X, Y, O, Z, a, b);
  const deep = own(new CrossSection([[[e.at - e.width, -0.01], [e.at + e.width, -0.01], [e.at + e.width, 50], [e.at - e.width, 50]]], 'Positive'));
  const hollow = own(own(CrossSection.union([plan, deep])).offset(-t, 'Miter', 3));
  let body = own(up(plan, z, top).subtract(up(hollow, z - 1, top + 1)));
  // A band round it from a to b, sloped where it starts to stand out as it prints: from under (d -1) or from over it (d 1).
  const points = (cs: ReturnType<typeof poly>, z: number) => cs.toPolygons().flatMap((q) => (q as Vec2[]).map(([x, y]): Vec3 => [x, y, z]));
  const band = (a: number, b: number, d: number) => own(Manifold.hull([...points(grown(0.8 * k), a), ...points(grown(0.8 * k), b), ...points(plan, d < 0 ? a - 0.9 * k : b + 0.9 * k)]));
  const foot = 2.4 * k, head = 3 * k, bar = Math.max(1, 1.3 * k), post = Math.max(1.4, 2 * k);
  // The posts against the building, a glue gap taken off them.
  const side = Math.max(2.8, 1.3 * t), holes: Manifold[] = [];
  for (let i = 0; i < 3; i++) {
    const [p, q] = [line[i], line[i + 1]], len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec3 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len, 0], nIn: Vec3 = [-d[1], d[0], 0];
    // At a corner the wall behind it takes some of the face; at the building it is whole.
    const a = i ? post : side, c = i < 2 ? post : side, wide = len - a - c, m = Math.max(1, Math.round(wide / (13 * k))), w = (wide - (m - 1) * bar) / m;
    if (w < 1.5) continue;
    // A row of small panes over the tall ones.
    const v0 = z + foot + 1.6 * k, v1 = top - head - 1.6 * k, split = v0 + (v1 - v0) * 0.72;
    for (let j = 0; j < m; j++) {
      const u = a + j * (w + bar);
      for (const [g, h] of [[v0, split - bar / 2], [split + bar / 2, v1]]) if (h - g > 1.5) holes.push(sweep([[u, g], [u + w, g], [u + w, h], [u, h]], d, Z, [p[0], p[1], 0], nIn, -2 * k - 1, t + 0.6));
    }
  }
  body = own(own(Manifold.union([body, own(own(Manifold.union([band(z, z + foot, 1), band(top - head + 0.9 * k, top, -1)])).subtract(up(hollow, z - 1, top + 1)))])).subtract(own(Manifold.union(holes))));
  body = painted(own, body, 'trim');
  // The roof slopes up to the wall, its eaves past the bay.
  const eave = grown(2 * k).toPolygons()[0] as Vec2[], lip = 1.4 * k, rise = Math.max(4 * k, e.reach * 0.6), run = line[1][0] - line[0][0];
  const roof = own(Manifold.hull([...eave.flatMap(([x, y]): Vec3[] => [[x, y, top], [x, y, top + lip]]), ...[line[0][0] + run * 0.6, line[3][0] - run * 0.6].flatMap((x): Vec3[] => [[x, 0, top + lip + rise], [x, -1.2 * k, top + lip + rise]])]));
  let base: Manifold;
  if (grounded) {
    // Down to the table, a sunk panel in its front, a band at its foot.
    const p = line[1], q = line[2], sunk = (d: number, y: number): Vec3[] => [p[0] + 3 * k + d, q[0] - 3 * k - d].flatMap((x): Vec3[] => [[x, y, 5 * k + d], [x, y, z - 3 * k - d]]);
    base = own(Manifold.union([up(plan, 0, z), band(0, 2.2 * k, 1)]));
    if (z > 11 * k && q[0] - p[0] > 9 * k) base = own(base.subtract(own(Manifold.hull([...sunk(-0.1 * k, -e.reach - 0.1 * k), ...sunk(0.7 * k, -e.reach + 0.7 * k)]))));
  } else {
    // A corbel: three steps in towards the wall, each sloped so that it prints upside down.
    const h = Math.max(6 * k, e.reach * 0.9), ring = grown(0.8 * k).toPolygons()[0] as Vec2[], lipB = 1.4 * k;
    const tail = [line[0][0] + e.width * 0.2, line[3][0] - e.width * 0.2].flatMap((x): Vec3[] => [[x, 0, z - lipB - h], [x, -1.2 * k, z - lipB - h]]);
    base = own(Manifold.hull([...ring.flatMap(([x, y]): Vec3[] => [[x, y, z], [x, y, z - lipB]]), ...tail]));
  }
  return [
    { key: 'foot', solid: base, pose: 'down', apart: [0, -16, -6] },
    { key: 'bay', solid: body, pose: 'up', apart: [0, -24, 0] },
    { key: 'cap', solid: roof, pose: 'up', apart: [0, -24, 14] },
  ];
}
