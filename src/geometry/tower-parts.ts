// What a tower on a building (towers.ts) is dressed with: its roof with slates
// or seams and a finial, windows with their frames and bars, clock faces, an
// open belfry and its bell. All round an upright axis at `c`, angles from the
// front to the right as in tall-shapes.ts. A roof, a belfry and a section of
// the walls stand to print; clock faces and a weather vane lie flat.
import { painted } from './building-texture.ts';
import { raisedText } from './lettering.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { O, X, Y, Z, rect, thick } from './plain-shapes.ts';
import { LEAN, clean, groove, outOf, ridge, turned, wallOf, type Shape } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const TOWER_ROOFS: [string, string][] = [['cone', 'Pointed'], ['dome', 'Dome'], ['bell', 'Bell-shaped'], ['flat', 'Flat with battlements']];
export const COVERS: [string, string][] = [['slates', 'Slates'], ['seams', 'Metal with seams'], ['plain', 'Smooth']];
export const FINIALS: [string, string][] = [['ball', 'A ball'], ['spike', 'A spike'], ['vane', 'A weather vane'], ['none', 'None']];
export const WINDOW_SHAPES: [string, string][] = [['round', 'Round-headed'], ['square', 'Square'], ['pointed', 'Pointed'], ['slit', 'Narrow slits'], ['none', 'None']];
export const CLOCK_MARKS: [string, string][] = [['marks', 'Marks'], ['numerals', 'Numbers']];
export const HOURS = Array.from({ length: 12 }, (_, i): [string, string] => [String(i + 1), String(i + 1)]);
export const MINUTES = Array.from({ length: 12 }, (_, i): [string, string] => [String(i * 5), String(i * 5).padStart(2, '0')]);

/** The head of an opening: how high it is over where its sides end, for its width. Its sides never lean over by more than 45 degrees, but for a short flat top. */
export function headOf(shape: string, wide: number): Vec2[] {
  const h = wide / 2;
  if (shape === 'square') return [[h, 0], [-h, 0]];
  if (shape === 'slit') return [[h, 0], [0, h * 1.12], [-h, 0]];
  // Round up to 45 degrees, then straight on and cut off flat; pointed: each side round the foot of the other.
  const pointed = shape === 'pointed', r = pointed ? wide : h, c = pointed ? -h : 0, arc = Array.from({ length: 9 }, (_, j): Vec2 => { const a = (j / 8) * (Math.PI / 4.2); return [c + r * Math.cos(a), r * Math.sin(a)]; }), [x, z] = arc[8];
  const flat = pointed ? 0 : Math.min(h * 0.32, 1.7), side: Vec2[] = [...arc, [flat, z + (x - flat) * 1.1]];
  return [...side, ...side.map(([u, v]): Vec2 => [-u, v]).reverse().slice(flat ? 0 : 1)];
}
export const headHigh = (shape: string, wide: number) => Math.max(...headOf(shape, wide).map(([, v]) => v));
/** An opening's outline, its middle at u = 0, from z0 up to z1. */
export const openingRing = (shape: string, wide: number, z0: number, z1: number): Ring => { const s = z1 - headHigh(shape, wide); return [[-wide / 2, z0], [wide / 2, z0], ...headOf(shape, wide).map(([u, v]): Vec2 => [u, s + v])]; };

/** Something drawn on a side of the tower: swept from r0 out to r1 at an angle, leaning up as it comes out, so that its undersides print. */
export function onSide(T: Tools, c: Vec2, angle: number, shape: Ring | ReturnType<Tools['poly']>, r0: number, r1: number, lean = true): Manifold {
  let s = T.sweep(shape, X, Z, O, [0, -1, 0], r0, r1);
  if (lean) s = T.own(s.warp((p) => { p[2] -= (r1 + p[1]) * 1.08; }));
  return T.own(T.own(s.rotate([0, 0, angle])).translate([c[0], c[1], 0]));
}

export interface TowerWindow { angle: number; wide: number; z0: number; z1: number; shape: string }
/** How far a window's frame reaches past its opening, and stands out from the wall. */
export const surround = () => { const k = detailScale(); return { band: Math.max(1, 1.5 * k), out: Math.max(0.5, 0.8 * k) }; };
/** A window through a wall that is `wall` thick, `a` from the axis: what is cut out, its frame, and its bars. */
export function windowParts(T: Tools, c: Vec2, a: number, wall: number, w: TowerWindow): { cut: Manifold; frame: Manifold; bars: Manifold[] } {
  const { k } = T, { band, out } = surround(), ring = openingRing(w.shape, w.wide, w.z0, w.z1), cs = T.poly(ring), bar = Math.max(0.85, 1.05 * k), inner = a - wall;
  const outer = T.own(cs.offset(band, 'Miter', 2)), frame = painted(T.own, onSide(T, c, w.angle, T.own(outer.subtract(cs)), inner + 0.2, a + out), 'trim');
  // A sill under it, standing out a little further: level on top, its underside sloped.
  const s0 = inner + 0.2, s1 = a + out + 0.7 * k, long = w.wide / 2 + band + 1.1 * k, low = w.z0 - band, along = T.sweep([[s0, low - (s1 - s0) * 1.08], [s1, low], [s1, w.z0], [s0, w.z0]], [0, -1, 0], Z, O, X, -long, long);
  const sill = painted(T.own, T.own(T.own(along.rotate([0, 0, w.angle])).translate([c[0], c[1], 0])), 'trim');
  // Bars across bridge from one upright to the next, a few mm.
  const bars: Manifold[] = [], at = (r: Ring) => painted(T.own, onSide(T, c, w.angle, T.own(T.poly(r).intersect(T.own(cs.offset(0.3, 'Miter', 2)))), inner + 0.1, a - 0.45 * k, false), 'trim');
  if (w.shape !== 'slit') {
    const n = Math.max(2, Math.ceil(w.wide / Math.max(4.6, 7 * k))), m = Math.max(1, Math.round((w.z1 - w.z0) / (w.wide * 0.85)));
    for (let j = 1; j < n; j++) { const u = -w.wide / 2 + (j * w.wide) / n; bars.push(at(rect(u - bar / 2, w.z0 - 0.3, u + bar / 2, w.z1 + 0.3))); }
    if (w.wide / n > 2.6) for (let j = 1; j < m; j++) { const z = w.z0 + (j * (w.z1 - w.z0)) / m; bars.push(at(rect(-w.wide, z - bar / 2, w.wide, z + bar / 2))); }
  }
  return { cut: onSide(T, c, w.angle, ring, inner - 0.8 * wall, a + 9, false), frame: T.union(frame, sill), bars };
}

/** The seat of a clock face on a tower's wall, its front `out` from the axis: a round block, its underside sloped. */
export function clockSeat(T: Tools, c: Vec2, angle: number, z: number, a: number, from: number, out: number): Manifold {
  const pts: Vec3[] = [];
  for (let j = 0; j < 64; j++) { const q = (j * Math.PI) / 32, u = a * Math.cos(q), v = z + a * Math.sin(q); pts.push([u, -out, v], [u, -from, v - (out - from) * 1.08], [u, -from, v]); }
  return T.own(T.own(T.own(T.wasm.Manifold.hull(pts)).rotate([0, 0, angle])).translate([c[0], c[1], 0]));
}
/** How thick a clock face is, and how high its marks stand on it. */
export const clockThick = () => { const k = detailScale(); return { plate: Math.max(1.2, 1.4 * k), up: Math.max(0.5, 0.6 * k) }; };
/** A clock face `2 a` across, its back `r` from the axis at height z: a rim, marks or numbers and two hands. It lies flat. */
export function clockFace(T: Tools, c: Vec2, angle: number, z: number, a: number, r: number, { hour, minute, marks }: { hour: number; minute: number; marks: string }): Manifold {
  const { k, own } = T, { plate, up } = clockThick(), t = Math.max(0.8, a * 0.075), bits: Manifold[] = [], disc = (q: number, z0: number, z1: number) => own(T.wasm.Manifold.cylinder(z1 - z0, q, q, 96).translate([0, 0, z0]));
  // Drawn on the table: u across, v up, w out of it.
  const bar = (turn: number, from: number, to: number, wide: number, tip: number, high: number) => own(T.sweep([[-wide / 2, from], [wide / 2, from], [tip / 2, to], [-tip / 2, to]], X, Y, O, Z, plate - 0.02, plate + high).rotate([0, 0, -turn]));
  const size = a * 0.27, numbers = marks === 'numerals';
  for (let j = 0; j < 12; j++) {
    // All the numbers where they come out large enough, else every third.
    const n = j || 12, q = (j * Math.PI) / 6;
    if (numbers && size >= 1.9 && (size >= 2.9 || j % 3 === 0)) { const s = j % 3 ? size * 0.86 : size, d = a - t - 0.62 * size - 0.4; bits.push(raisedText(T.wasm, own, String(n), s, [d * Math.sin(q), d * Math.cos(q)], plate - 0.02, plate + up)); }
    else { const w = Math.max(0.8, a * (j % 3 ? 0.05 : 0.09)); bits.push(bar(j * 30, a - t - a * (j % 3 ? 0.17 : 0.26), a - t + 0.2, w, w, up)); }
  }
  const hand = Math.max(1, a * 0.1), m = minute * 6, h = ((hour % 12) + minute / 60) * 30;
  bits.push(bar(h, -a * 0.12, a * 0.5, hand * 1.25, Math.max(0.8, hand * 0.7), up), bar(m, -a * 0.16, a * 0.76, hand, Math.max(0.8, hand * 0.55), up), disc(hand * 0.95, plate - 0.02, plate + up + 0.3 * k));
  const rim = T.minus(disc(a, plate - 0.02, plate + up + 0.2 * k), disc(a - t, 0, 99));
  const flat = T.union(painted(own, disc(a, 0, plate), 'trim'), painted(own, T.union(...bits), 'door'), painted(own, rim, 'door'));
  // Up on the wall: v to z, w out of it.
  return own(own(own(flat.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, -r, z, 1])).rotate([0, 0, angle])).translate([c[0], c[1], 0]));
}

export interface TowerRoof { roof: string; high: number; cover: string; finial: string }
/** What a finial adds on top, and how thick the tip is it stands on. */
const finialOf = (finial: string) => { const k = detailScale(), ball = Math.max(1.5, 2.3 * k); return { ball, tip: finial === 'vane' ? Math.max(2, 1.8 * k) : finial === 'none' ? Math.max(0.6, 0.6 * k) : Math.max(1, 1.1 * k), neck: Math.max(1, 1.5 * k), needle: 10 * k }; };
/** The battlements: how far they stand out, where their deck is and how high they are. */
const battlement = () => { const k = detailScale(), foot = Math.max(0.9, 1.1 * k), out = foot + 1.6 * k; return { foot, out, deck: out / LEAN + 1.6 * k, high: 8.5 * k, wall: thick(2.4, 1.6) }; };
export const roofHigh = (t: TowerRoof) => { const f = finialOf(t.finial), k = detailScale(); return t.roof === 'flat' ? battlement().deck + battlement().high : t.high + (t.finial === 'ball' || t.finial === 'spike' ? f.neck + f.ball * 1.75 : 0) + (t.finial === 'spike' ? f.needle : 0) + (t.finial === 'vane' ? 15 * k : 0); };
export const roofOver = (t: TowerRoof, r: number) => (t.roof === 'flat' ? r + battlement().out : r + Math.max(1.5, 3.2 * detailScale()));

/** The line of a roof from its eave up to its tip, out from the axis and up. */
function lineOf(kind: string, R: number, tip: number, h: number): Vec2[] {
  if (kind === 'cone') return [[R, 0], [tip, h]];
  if (kind === 'dome') { const a1 = Math.acos(Math.min(0.999, tip / R)); return Array.from({ length: 29 }, (_, j): Vec2 => { const a = (j / 28) * a1; return [R * Math.cos(a), (h * Math.sin(a)) / Math.sin(a1)]; }); }
  // Flared at its eaves, then full, then drawn in to the tip.
  const at: Vec2[] = [[1, 0], [0.86, 0.06], [0.76, 0.15], [0.715, 0.27], [0.67, 0.41], [0.565, 0.56], [0.395, 0.7], [0.2, 0.82], [0.07, 0.92], [0, 1]], out: Vec2[] = [];
  for (let i = 0; i + 1 < at.length; i++) for (let j = 0; j < 4; j++) {
    const q = j / 4, p = [Math.max(0, i - 1), i, i + 1, Math.min(at.length - 1, i + 2)].map((n) => at[n]);
    const v = [0, 1].map((n) => 0.5 * (2 * p[1][n] + (p[2][n] - p[0][n]) * q + (2 * p[0][n] - 5 * p[1][n] + 4 * p[2][n] - p[3][n]) * q * q + (3 * p[1][n] - p[0][n] - 3 * p[2][n] + p[3][n]) * q * q * q));
    out.push([tip + (R - tip) * v[0], h * v[1]]);
  }
  return [...out, [tip, h]];
}
/** Places along the sides of a shape, `pitch` apart at `a` from the axis: the angle each faces and how far off its middle. */
export function alongSides(shape: Shape, a: number, pitch: number): { angle: number; off: number }[] {
  if (shape === 'round') { const n = Math.max(8, 2 * Math.round((Math.PI * a) / pitch)); return Array.from({ length: n }, (_, j) => ({ angle: (j * 360) / n, off: 0 })); }
  const sides = shape === 'square' ? 4 : 8, wide = 2 * a * Math.tan(Math.PI / sides), m = Math.max(1, Math.round(wide / pitch));
  return Array.from({ length: sides }, (_, s) => s).flatMap((s) => Array.from({ length: m }, (_, j) => ({ angle: (s * 360) / sides, off: ((j + 0.5) / m - 0.5) * wide })));
}

/** The roof of a tower, standing on `z` round `c`: one solid piece, flat underneath but for the groove that locates it. */
export function roofPart(T: Tools, c: Vec2, shape: Shape, r: number, z: number, t: TowerRoof): Manifold {
  const { k, own } = T, wall = wallOf(r), R = roofOver(t, r), up = (a: number, h: number): Vec2 => [a, z + h];
  const under = groove(T, c, r, wall, z, shape);
  if (t.roof === 'flat') {
    const b = battlement(), top = b.deck + b.high, cap = 1.1 * k, crenel = b.deck + b.high * 0.42;
    const body = turned(T, c, shape, [up(0, 0), up(r + b.foot, 0), up(R, (b.out - b.foot) / LEAN), up(R, top), up(R - b.wall, top), up(R - b.wall, b.deck), up(0, b.deck)]), on = painted(own, turned(T, c, shape, [up(R - b.wall, top - cap), up(R, top - cap), up(R, top), up(R - b.wall, top)]), 'trim');
    const pitch = Math.max(6, 9 * k), gaps = alongSides(shape, R, pitch).map(({ angle, off }) => { const n = shape === 'round' ? pitch * 0.42 : Math.min(pitch, (2 * R * Math.tan(Math.PI / (shape === 'square' ? 4 : 8))) / Math.max(1, Math.round((2 * R * Math.tan(Math.PI / (shape === 'square' ? 4 : 8))) / pitch))) * 0.42; return onSide(T, c, angle, rect(off - n / 2, z + crenel, off + n / 2, z + top + 1), R - b.wall * 2.2, R + 2, false); });
    return clean(T, T.minus(T.union(body, on), ...gaps, under));
  }
  const f = finialOf(t.finial), edge = Math.max(0.8, 1.1 * k), line = lineOf(t.roof, R, f.tip, t.high - edge).map(([a, h]): Vec2 => [a, h + edge]), top = t.high;
  const smooth = (more: number): Ring => [up(0, 0), up(R + more, 0), ...line.map(([a, h]) => up(a + more, h)), up(0, top)];
  let solid: Manifold;
  if (t.cover === 'slates') {
    // Courses, each standing out over the one below it, its lower edge sloped; a joint between each two slates.
    const d = Math.max(0.4, 0.55 * k), course = Math.max(2.4, 5 * k), long = line.slice(1).map((q, j) => Math.hypot(q[0] - line[j][0], q[1] - line[j][1])), all = long.reduce((m, v) => m + v, 0), n = Math.max(3, Math.round(all / course));
    const at = (s: number): Vec2 => { let left = Math.max(0, Math.min(all, s)); for (let j = 0; j < long.length; j++) { if (left <= long[j] || j === long.length - 1) { const q = Math.min(1, left / long[j]); return [line[j][0] + (line[j + 1][0] - line[j][0]) * q, line[j][1] + (line[j + 1][1] - line[j][1]) * q]; } left -= long[j]; } return line.at(-1)!; };
    const off = (s: number, o: number): Vec2 => { const [p, q] = [at(s - 0.05), at(s + 0.05)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = at(s); return up(m[0] + ((q[1] - p[1]) / l) * o, m[1] - ((q[0] - p[0]) / l) * o); };
    const outside: Vec2[] = [], step = all / n;
    // Near the tip they run out: no step there is wider than what is left of it.
    const deep = (s: number) => Math.min(d, at(s)[0] * 0.3);
    for (let j = 0; j < n; j++) { const s = j * step, e = Math.min(s + step - 1.15 * d, s + step * 0.86); outside.push(j ? off(s, deep(s)) : up(R + d, edge)); for (const q of [0.25, 0.5, 0.75]) outside.push(off(s + (e - s) * q, deep(s) * (1 - 0.85 * q))); outside.push(off(e, deep(s) * 0.15)); }
    // On a steep side a course never comes out faster than it rises.
    outside.forEach((q, j) => { const p = outside[j - 1]; if (p && q[0] > p[0]) q[1] = Math.max(q[1], p[1] + (q[0] - p[0]) / LEAN); });
    solid = turned(T, c, shape, [up(0, 0), up(R + d, 0), ...outside, up(f.tip, top), up(0, top)]);
    const joints: Manifold[] = [], w = Math.max(0.45, 0.5 * k), slate = Math.max(3, 5 * k), count = shape === 'round' ? 0 : 1;
    for (let j = 0; j < n; j++) {
      const s = j * step, [a, h] = at(s), [a1, h1] = at(Math.min(s + step - 1.15 * d, s + step * 0.86));
      if (a1 < 2.4 * f.tip || a < slate) continue;
      // On a round roof as many all the way up the first half, then half as many: they stay in line.
      const spots = count ? alongSides(shape, a, slate) : (() => { const full = 2 * Math.round((Math.PI * R) / slate), m = a > R * 0.55 ? full : Math.round(full / 2); return Array.from({ length: m }, (_, i) => ({ angle: ((i + (j % 2) / 2) * 360) / m, off: 0 })); })();
      const shift = count && j % 2 ? slate / 2 : 0, room = a1 * (shape === 'square' ? 1 : 0.414) - 0.8;
      for (const { angle, off: u } of spots) if (!count || Math.abs(u + shift) < room) joints.push(onSide(T, c, angle, rect(u + shift - w / 2, z + h + 0.05, u + shift + w / 2, z + h1), 0.5, R + 3, false));
    }
    if (joints.length) { const core = turned(T, c, shape, [up(0, -1), up(R + d * 0.3, -1), ...line.map((_, j) => off(long.slice(0, j).reduce((m, v) => m + v, 0), d * 0.3)), up(0, top + 1)]); solid = T.minus(solid, T.minus(T.union(...joints), core)); }
  } else solid = turned(T, c, shape, smooth(0));
  if (t.cover === 'seams') {
    const e = Math.max(0.6, 0.8 * k), w = Math.max(0.9, 1 * k), ribs = alongSides(shape, R, Math.max(5, 9 * k)).map(({ angle, off }) => onSide(T, c, angle, rect(off - w / 2, z, off + w / 2, z + top), 0, R + 9, false));
    solid = T.union(solid, T.own(turned(T, c, shape, smooth(e)).intersect(T.union(...ribs))));
  }
  // A band round its foot, in the colour of the trim.
  const rim = Math.max(0.9, 1.15 * k), extra: Manifold[] = [painted(own, turned(T, c, shape, [up(0, 0), up(R + rim, 0), up(R + rim, edge * 0.8), up(R - 0.2, edge * 0.8 + rim), up(0, edge * 0.8 + rim)]), 'trim')], cuts = [under];
  if (t.finial === 'ball' || t.finial === 'spike') {
    const b = f.ball, zb = top + f.neck + b * 0.72, arc = Array.from({ length: 17 }, (_, j): Vec2 => { const a = -Math.PI / 4.1 + (j / 16) * (Math.PI * 0.5 + Math.PI / 4.1); return up(b * Math.cos(a), zb + b * Math.sin(a)); });
    const [a0, h0] = arc[0], foot: Vec2[] = [up(0, top - 1), up(f.tip, top - 1), up(f.tip, Math.max(top, h0 - z - (a0 - f.tip) * 1.08)), ...arc.slice(0, t.finial === 'spike' ? 14 : 16)];
    extra.push(painted(own, turned(T, c, 'round', t.finial === 'spike' ? [...foot, up(Math.max(0.6, 0.75 * k), zb + b * 1.02), up(Math.max(0.45, 0.45 * k), zb + b + f.needle), up(0, zb + b + f.needle)] : [...foot, up(0, zb + b)]), 'trim'));
  }
  // A square hole for the pin of the weather vane, down its axis.
  if (t.finial === 'vane') { const p = vanePin() / 2 + 0.15; cuts.push(T.box(c[0] - p, c[1] - p, z + top - 5 * Math.max(0.8, k), c[0] + p, c[1] + p, z + top + 1)); }
  return clean(T, T.minus(T.union(solid, ...extra), ...cuts));
}
const vanePin = () => Math.max(1.2, 1.3 * detailScale());
/** An arrow on a pin, for the tip of a roof at height z; it lies flat. */
export function vane(T: Tools, c: Vec2, z: number): Manifold {
  const { k } = T, p = vanePin(), deep = 5 * Math.max(0.8, k) - 0.3, h = 11 * k, s = 9 * k, b = Math.max(1, 1.2 * k) / 2;
  const cs = T.own(T.wasm.CrossSection.union([
    T.poly([[-p / 2, -deep], [p / 2, -deep], [p / 2, h + 2 * k], [0, h + 4 * k], [-p / 2, h + 2 * k]]), T.poly(rect(-s, h - b, s, h + b)),
    T.poly([[s - 3 * k, h - 2.6 * k], [s + 2.5 * k, h], [s - 3 * k, h + 2.6 * k]]), T.poly([[-s, h - 2.2 * k], [-s + 3.4 * k, h - 2.2 * k], [-s + 5 * k, h], [-s + 3.4 * k, h + 2.2 * k], [-s, h + 2.2 * k], [-s + 1.6 * k, h]]),
    T.poly(rect(-3.4 * k, h * 0.42 - b, 3.4 * k, h * 0.42 + b)),
  ]));
  return painted(T.own, T.own(T.sweep(cs, X, Z, O, Y, -p / 2, p / 2).translate([c[0], c[1], z])), 'door');
}

/** How thick the floor of a belfry is, and how much of it is parapet and head over its arches. */
export const belfrySizes = () => { const k = detailScale(); return { slab: Math.max(2.6, 3 * k), sill: 6 * k, head: Math.max(2.4, 4 * k) }; };
const belfryWall = (r: number) => Math.min(Math.max(2, 2.8 * detailScale()), 0.42 * r);
/** The arches of a belfry: the angle of each, and how wide they are. */
export function belfryArches(shape: Shape, r: number) {
  const n = shape === 'square' ? 4 : 8, face = shape === 'square' ? 2 * (r - belfryWall(r)) : 2 * r * Math.sin(Math.PI / 8), count = shape === 'eight' || r > 17 * detailScale() || shape === 'square' ? n : 4;
  return { angles: Array.from({ length: count }, (_, j) => (j * 360) / count), wide: shape === 'square' ? Math.min(face * 0.72, face - 3) : (count === 4 ? r * 0.95 : face * 0.62) };
}
/** An open stage with arches all round, standing on `z`: a floor, a parapet, piers and a band over them. */
export function belfryPart(T: Tools, c: Vec2, shape: Shape, r: number, z: number, high: number, pointed: boolean): Manifold {
  const { k, own } = T, { slab, sill, head } = belfrySizes(), wall = belfryWall(r), z1 = z + high, zs = z + slab + sill, zh = z1 - head, { angles, wide } = belfryArches(shape, r), o = Math.max(0.9, 1.1 * k), kind = pointed ? 'pointed' : 'round';
  const shell = T.minus(turned(T, c, shape, [[0, z], [r, z], [r, z1], [0, z1]]), turned(T, c, shape, [[0, z + slab], [r - wall, z + slab], [r - wall, z1 + 1], [0, z1 + 1]]));
  const band = (h: number, up: number) => turned(T, c, shape, [[r - wall / 2, h - o / LEAN], [r - 0.05, h - o / LEAN], [r + o, h], [r + o, h + up], [r - wall / 2, h + up]]);
  const cuts = angles.map((a) => onSide(T, c, a, openingRing(kind, wide, zs, zh), r - 2.4 * wall, r + 9, false));
  const low = painted(own, turned(T, c, shape, [[r - wall / 2, z], [r + o, z], [r + o, z + 1.4 * k], [r - 0.05, z + 1.4 * k + o], [r - wall / 2, z + 1.4 * k + o]]), 'trim');
  return clean(T, T.union(T.minus(T.union(shell, low, painted(own, band(zs - 1.8 * k, 1.8 * k), 'trim'), painted(own, band(z1 - 2 * k, 2 * k), 'trim')), ...cuts, groove(T, c, r, wallOf(r), z, shape)), ridge(T, c, r, wallOf(r), z1, shape)));
}
/** A bell on a short post, standing on the floor of the belfry, low enough to be seen from above. It prints standing on its crown. */
export function bellPart(T: Tools, c: Vec2, r: number, z: number, high: number): Manifold {
  const { k } = T, b = Math.min(r * 0.5, high * 0.27), post = Math.max(1.1, 1.3 * k), z0 = z + high * 0.42, h = b * 1.75;
  return painted(T.own, turned(T, c, 'round', [[0, z], [post * 1.6, z], [post * 1.6, z + k], [post, z + k + post * 0.6], [post, z0], [b, z0], [b, z0 + 0.12 * h], [b * 0.78, z0 + 0.36 * h], [b * 0.66, z0 + 0.7 * h], [b * 0.5, z0 + 0.92 * h], [b * 0.4, z0 + h], [0, z0 + h]]), 'trim');
}

/** The part of a clock face, listed with its name. */
export const clockItem = (i: number, n: number, angle: number, make: (T: Tools) => Manifold): PlainPart => { const out = outOf(angle); return { id: 'clock-' + (i + 1), name: 'Clock face' + (n > 1 ? ' ' + (i + 1) : ''), role: 'frame', pose: out, apart: [out[0] * 14, out[1] * 14, 0], make }; };
