// A block of glass fronts, for the towers and the hotel of a night race: an
// outline on the plan with straight sides, a front of glass on each, their
// edges cut to meet at the corners, cut to the plate where they are long; the
// floor plates between two blocks; and what ends one at the top.
import { glassFront, glassSizes, type GlassLook } from './nightcity-glass.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { X, Y, Z, O, half, halves, thick } from './plain-shapes.ts';
import { coat, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

/** The outline moved in by d on every side; null where nothing is left. */
export function inset(ring: Ring, d: number): Ring | null {
  const n = ring.length, line = ring.map((p, i) => { const q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), t: Vec2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { p: [p[0] - t[1] * d, p[1] + t[0] * d] as Vec2, t }; });
  const out = line.map((b, i): Vec2 => { const a = line[(i + n - 1) % n], cross = a.t[0] * b.t[1] - a.t[1] * b.t[0], s = ((b.p[0] - a.p[0]) * b.t[1] - (b.p[1] - a.p[1]) * b.t[0]) / cross; return [a.p[0] + a.t[0] * s, a.p[1] + a.t[1] * s]; });
  // Every side still runs the way it did.
  return out.every((p, i) => { const q = out[(i + 1) % n]; return (q[0] - p[0]) * line[i].t[0] + (q[1] - p[1]) * line[i].t[1] > 1; }) ? out : null;
}
// A side that faces straight left faces exactly so: what prints flat is turned by it.
const exact = (v: number) => (Math.abs(v) < 1e-9 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-9 ? Math.sign(v) : v);
export const sidesOf = (ring: Ring) => ring.map((a, i) => { const b = ring[(i + 1) % ring.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), t: Vec3 = [exact((b[0] - a[0]) / long), exact((b[1] - a[1]) / long), 0]; return { a, b, long, t, out: [t[1], -t[0], 0] as Vec3 }; });
/** The side that faces the front: the longest of those that do. */
export const frontSide = (ring: Ring) => { const s = sidesOf(ring); return s.reduce((m, q, i) => (q.out[1] < -0.99 && q.long > (s[m].out[1] < -0.99 ? s[m].long : 0) ? i : m), 0); };
export const boxOf = (ring: Ring): [number, number, number, number] => [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];
/** Where a side faces, in a word. */
const FACES = ['front', 'right front', 'right', 'right back', 'back', 'left back', 'left', 'left front'];
export const faceOf = (out: Vec3) => FACES[Math.round(((Math.atan2(out[0], -out[1]) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4)) % 8];
/** Those words, told apart where two sides face much the same way. */
export function facesOf(ring: Ring): string[] {
  const all = sidesOf(ring).map((s) => faceOf(s.out));
  return all.map((f, i) => (all.filter((q) => q === f).length > 1 ? f + ' ' + (all.slice(0, i + 1).filter((q) => q === f).length) : f));
}
const spaced = (s: string) => s.replace(/ /g, '-');

export interface Block {
  /** Before the ids and the names of its parts. */
  id: string; name: string;
  ring: Ring; z0: number; z1: number; floors: readonly number[]; look: GlassLook; pane: number; seed: number;
  /** Where a long side is cut, as a share (halves, plain-shapes.ts). */
  share?: (side: number) => number;
  /** A pair of doors in this side; fins that begin over a name board on it. */
  doors?: { side: number; size: Vec2 }; board?: { side: number; upto: number };
  /** The height of its top over a place on the plan, where it slopes. */
  topAt?: (p: Vec2) => number;
  lift: number;
}
const GAP = 0.05;
/** Without the specks of nothing that cutting along a slanting top can leave at a corner. */
const oneBody = (T: Tools, m: Manifold): Manifold => {
  const all = T.own(m).decompose().map((q) => T.own(q)), real = all.filter((q) => q.volume() > 0.01);
  return all.length > 1 && real.length === 1 ? real[0] : m;
};
/** The glass fronts round a block. */
export function blockParts(b: Block): PlainPart[] {
  const S = glassSizes(), inner = inset(b.ring, S.thick);
  if (!inner) throw Error('It is too small for its glass: make it wider or deeper.');
  const back = sidesOf(inner), faces = facesOf(b.ring);
  return sidesOf(b.ring).flatMap((s, i) => {
    // A little play in the corner; the fins stand out from it.
    const cuts = halves(0, s.long, b.share?.(i) ?? 0.5), columns = Math.max(1, Math.round(s.long / b.pane)), step = s.long / columns, joints = cuts.map(([, e], j) => (j === cuts.length - 1 ? s.long : Math.min(s.long - step, Math.max(step, Math.round(e / step) * step))));
    const pieces: Vec2[] = cuts.length > 1 && columns >= cuts.length && joints.every((v, j) => v > (j ? joints[j - 1] : 0) + 1 && v - (j ? joints[j - 1] : 0) < 186) ? joints.map((v, j) => [j ? joints[j - 1] : 0, v]) : cuts;
    return pieces.map(([u0, u1], j): PlainPart => {
      const c = half(pieces, j), face = faces[i];
      return {
        id: b.id + spaced(face) + c.id, name: b.name + ', ' + face + c.name, role: 'frame', pose: s.out, apart: [s.out[0] * 26 + (j - (pieces.length - 1) / 2) * 8 * s.t[0], s.out[1] * 26 + (j - (pieces.length - 1) / 2) * 8 * s.t[1], b.lift],
        make: (T) => {
          const origin: Vec3 = [s.a[0] - s.out[0] * S.thick, s.a[1] - s.out[1] * S.thick, 0], q = Math.max(1, Math.round((u1 - u0) / step)), at = (u: number) => b.topAt!([s.a[0] + s.t[0] * u, s.a[1] + s.t[1] * u]);
          const { panel, fins } = glassFront(T, b.look, { u0, u1, z0: b.z0, z1: b.topAt ? Math.max(at(u0), at(u1)) : b.z1, columns: q, from: Math.round(u0 / step), floors: b.floors, seed: b.seed * 31 + i, ...(b.topAt && { outline: [[u0, b.z0], [u1, b.z0], [u1, at(u1)], [u0, at(u0)]] }), ...(b.doors?.side === i && pieces.length === 1 && { doors: b.doors.size }), ...(b.board?.side === i && { finsFrom: b.board.upto }) }, s.t, origin, s.out);
          // Its room on the plan: from corner to corner, outside and inside.
          const at2 = (p: Vec2, d: number): Vec2 => [p[0] + s.t[0] * d, p[1] + s.t[1] * d], o = back[i], far = 3 + b.look.finReach / S.thick, first = j === 0, last = j === pieces.length - 1;
          const slope = (p: Vec2, r: Vec2): Vec2 => [p[0] + (p[0] - r[0]) * far, p[1] + (p[1] - r[1]) * far], cutA = at2(s.a, u0 + GAP), cutB = at2(s.a, u1 - GAP), deepA = at2([s.a[0] - s.out[0] * S.thick, s.a[1] - s.out[1] * S.thick], u0 + GAP), deepB = at2([s.a[0] - s.out[0] * S.thick, s.a[1] - s.out[1] * S.thick], u1 - GAP);
          const A = first ? at2(s.a, GAP) : cutA, A1 = first ? at2(o.a, GAP) : deepA, B = last ? at2(s.b, -GAP) : cutB, B1 = last ? at2(o.b, -GAP) : deepB, a = first ? slope(A, A1) : A, e = last ? slope(B, B1) : B;
          // Beyond the inner face too, where only the panel is.
          const down = (p: Vec2): Vec2 => [p[0] - s.out[0] * 0.5, p[1] - s.out[1] * 0.5];
          const room = T.sweep([a, A, A1, down(A1), down(B1), B1, B, e].filter((p, m, all) => !m || Math.hypot(p[0] - all[m - 1][0], p[1] - all[m - 1][1]) > 1e-6), X, Y, O, Z, b.z0 - 1, 1e4);
          // Fins within the length of the piece.
          return oneBody(T, (fins ? T.own(panel.add(T.own(fins.intersect(T.sweep([[u0 + GAP + 0.1, -1], [u1 - GAP - 0.1, -1], [u1 - GAP - 0.1, 1e3], [u0 + GAP + 0.1, 1e3]], s.t, s.out, origin, Z, b.z0, 1e4))))) : panel).intersect(room));
        },
      };
    });
  });
}
/** A plate on the plan, with a ring on it that holds the block above in its place. */
export function plate(T: Tools, ring: Ring, z0: number, z1: number, above: Ring | null, rise = 2.4 * T.k): Manifold {
  const slab = T.sweep(ring, X, Y, O, Z, z0, z1), S = glassSizes(), o = above && inset(above, S.thick + 0.15), i = o && inset(o, Math.max(1.4, 1.8 * T.k));
  return o && i ? T.union(slab, T.minus(T.sweep(o, X, Y, O, Z, z1 - 0.1, z1 + rise), T.sweep(i, X, Y, O, Z, z1 - 1, z1 + rise + 1))) : slab;
}

export const CROWNS = [['flat', 'A low edge and a plant room'], ['slope', 'Glass that slopes up'], ['fins', 'A crown of fins'], ['spire', 'A spire']] as const;
const levels = (z: number, high: number, n: number) => Array.from({ length: n + 1 }, (_, i) => z + (i * high) / n);
/** What stands on the top plate: `ring` its outline, z the top of that plate. */
export function crownParts(kind: string, high: number, ring: Ring, z: number, look: GlassLook, pane: number, lift: number, id = '', name = 'Crown'): PlainPart[] {
  const k = detailScale(), S = glassSizes(), [x0, y0, x1, y1] = boxOf(ring), paint = look.frames as Paint, mid: Vec2 = [(x0 + x1) / 2, (y0 + y1) / 2], low = 5 * k, out: PlainPart[] = [];
  const edge = (upto: number, more: Partial<Block> = {}) => blockParts({ id: id + 'edge-', name: name + ', edge', ring, z0: z, z1: z + upto, floors: [z, z + upto], look: { ...look, grid: 'tall', band: 'none', fins: 'none', lit: 'none', panes: 'solid' }, pane, seed: 5, lift, ...more });
  if (kind === 'slope') return edge(high, { topAt: (p) => z + low + (high - low) * ((p[1] - y0) / (y1 - y0)), look: { ...look, band: 'none', fins: 'none', lit: 'none' }, floors: levels(z, high, Math.max(1, Math.round(high / (12 * k)))) });
  if (kind === 'fins')
    // Combs: a rail at the foot and one a little up, uprights to a rounded line.
    return sidesOf(ring).map((s, i): PlainPart => {
      const n = Math.max(2, Math.round(s.long / Math.max(pane / 2, S.fin + 2.4 * k))), face = facesOf(ring)[i], a = S.thick + Math.max(S.fin, S.edge * 0.8) / 2;
      return {
        id: id + 'edge-' + spaced(face), name: name + ', fins, ' + face, role: 'frame', pose: s.out, apart: [s.out[0] * 26, s.out[1] * 26, lift],
        make: (T) => {
          const w = Math.max(S.fin, S.edge * 0.8) / 2, inner = inset(ring, S.thick)!, o = sidesOf(inner)[i], at = (p: Vec2, d: number): Vec2 => [p[0] + s.t[0] * d, p[1] + s.t[1] * d], origin: Vec3 = [s.a[0] - s.out[0] * S.thick, s.a[1] - s.out[1] * S.thick, 0];
          const tops = (u: number) => z + high * (0.62 + 0.38 * Math.sin((Math.PI * u) / s.long)), us = Array.from({ length: n + 1 }, (_, j) => a + (j * (s.long - 2 * a)) / n);
          const up: Ring[] = [...us.map((u): Ring => [[u - w, z], [u + w, z], [u + w, tops(u)], [u - w, tops(u)]]), [[0, z], [s.long, z], [s.long, z + low * 0.55], [0, z + low * 0.55]], [[0, z + high * 0.45], [s.long, z + high * 0.45], [s.long, z + high * 0.45 + S.bar], [0, z + high * 0.45 + S.bar]]];
          const flat = T.sweep(T.own(T.wasm.CrossSection.union(up.map((r) => T.poly(r)))), s.t, Z, origin, s.out, 0, S.thick);
          return coat(T.own, T.own(flat.intersect(T.sweep([at(s.a, GAP), at(o.a, GAP), at(o.b, -GAP), at(s.b, -GAP)], X, Y, O, Z, z - 1, z + high + 1))), paint);
        },
      };
    });
  out.push(...edge(low));
  // What stands in the middle keeps clear of the ring, whatever the outline.
  const free = inset(ring, S.thick + 0.15 + Math.max(1.4, 1.8 * k) + 0.8 * k), inside = (p: Vec2) => !!free && sidesOf(free).every((s) => (p[0] - s.a[0]) * s.out[0] + (p[1] - s.a[1]) * s.out[1] < 0), room = Math.min(x1 - x0, y1 - y0);
  const fit = (a: number, b: number) => { let q = 1; while (q > 0.15 && ![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([m, n]) => inside([mid[0] + m * a * q, mid[1] + n * b * q]))) q *= 0.94; return q; };
  const w0 = Math.min(room * 0.5, 34 * k), d0 = Math.min(room * 0.36, 24 * k), q0 = fit(w0, d0), w = w0 * q0, d = d0 * q0;
  if (kind === 'spire') {
    const r1 = Math.max(2.2, Math.min(room * 0.16, 9 * k)), r = r1 * fit(r1 * 1.7, r1 * 1.7), tip = Math.max(0.7, 0.9 * k), block = Math.min(high * 0.16, 10 * k);
    out.push({ id: id + 'spire', name: name + ', spire', role: 'frame', pose: 'up', apart: [0, 0, lift + 24], make: (T) => {
      const step = (a: number, h0: number, h1: number) => T.box(mid[0] - a, mid[1] - a, z + h0, mid[0] + a, mid[1] + a, z + h1), cone = T.own(T.own(T.wasm.Manifold.cylinder(high - block, r, tip, 8).rotate([0, 0, 22.5])).translate([mid[0], mid[1], z + block - 0.05]));
      const rings = [0.3, 0.55, 0.76].map((q) => { const v = r + (tip - r) * q, zc = z + block + (high - block) * q, h = Math.max(0.8, 1 * T.k); return T.own(T.own(T.wasm.Manifold.cylinder(h * 2, v * 0.9, v + h * 0.8, 8).rotate([0, 0, 22.5])).translate([mid[0], mid[1], zc])); });
      return coat(T.own, T.union(step(r * 1.7, 0, block * 0.55), step(r * 1.3, block * 0.5, block), cone, ...rings), paint);
    } });
  } else if (w > 9 * k && d > 6 * k)
    // Cooling units in a box of louvres.
    out.push({ id: id + 'plant', name: name + ', plant room', role: 'frame', pose: 'up', apart: [0, 0, lift + 18], make: (T) => {
      const h = 9 * k, body = T.box(mid[0] - w, mid[1] - d, z, mid[0] + w, mid[1] + d, z + h), n = Math.max(2, Math.round(w / (2.2 * k))), step = (2 * w) / n, g = Math.max(0.5, 0.6 * k);
      const slots = Array.from({ length: n - 1 }, (_, j) => mid[0] - w + (j + 1) * step).flatMap((x) => [T.box(x - g / 2 - 0.1, mid[1] - d - 1, z + 1.4 * k, x + g / 2 + 0.1, mid[1] - d + g, z + h + 1), T.box(x - g / 2 - 0.1, mid[1] + d - g, z + 1.4 * k, x + g / 2 + 0.1, mid[1] + d + 1, z + h + 1)]);
      const fans = [-0.5, 0.5].map((q) => T.own(T.wasm.Manifold.cylinder(1.4 * k, Math.min(d, w * 0.5) * 0.72, Math.min(d, w * 0.5) * 0.66, 32).translate([mid[0] + q * w, mid[1], z + h - 0.1])));
      return coat(T.own, T.union(T.minus(body, ...slots), ...fans), 'steel');
    } });
  return out;
}
/** Storeys spread over blocks that fit the plate. */
export function stacked(storeys: number, high: number, most = 176): number[] {
  const per = Math.max(1, Math.floor(most / high)), n = Math.ceil(storeys / per);
  return Array.from({ length: n }, (_, i) => Math.round(((i + 1) * storeys) / n) - Math.round((i * storeys) / n));
}
/** How thick a floor plate is. */
export const plateThick = () => thick(1.8, 1.3);
