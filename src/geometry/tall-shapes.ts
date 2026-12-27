// What the tall things of a works share (chimneys, silos, tanks, towers):
// shafts that are round, square or eight-sided and may taper, printed standing
// in sections that locate into each other; iron bands and mouldings with their
// undersides sloped; ladders with or without a cage that lie flat; lettering
// bent round a shaft, its strokes leaning up so that nothing hangs in the air.
import { painted } from './building-texture.ts';
import { barRing } from './lattice.ts';
import { textShape, textWidth } from './lettering.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { O, X, Y, Z, half, halves, rect, thick } from './plain-shapes.ts';
import { coat, gusset, section, sheet, type Paint, type Sheet } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { dressRound, dressWalls, dusted, type Face } from './wall-finish.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export type Shape = 'round' | 'square' | 'eight';
export const SHAPES: [string, string][] = [['round', 'Round'], ['square', 'Square'], ['eight', 'Eight-sided']];
/** The longest a part stands on the plate, with what locates it. */
const TALLEST = 185;
/** How far out an underside may reach for each mm it rises, a little steeper than 45 degrees. */
export const LEAN = 0.92;

const sidesOf = (shape: Shape) => (shape === 'square' ? 4 : shape === 'eight' ? 8 : 96);
/** A point round a centre: `angle` in degrees from the front, to the right. */
export const about = ([cx, cy]: Vec2, angle: number, r: number): Vec2 => [cx + r * Math.sin((angle * Math.PI) / 180), cy - r * Math.cos((angle * Math.PI) / 180)];
export const outOf = (angle: number): Vec3 => { const [x, y] = about([0, 0], angle, 1); return [Math.abs(x) < 1e-9 ? 0 : x, Math.abs(y) < 1e-9 ? 0 : y, 0]; };

/** A profile turned round an upright axis: [out from it, up], out being half the width across the flats of a square or an eight-sided one. */
export function turned(T: Tools, [cx, cy]: Vec2, shape: Shape, profile: Ring): Manifold {
  const n = sidesOf(shape), f = shape === 'round' ? 1 : 1 / Math.cos(Math.PI / n);
  const cs = T.poly(profile.map(([a, z]): Vec2 => [Math.max(0, a) * f, z]));
  return T.own(T.own(T.own(cs.revolve(n)).rotate([0, 0, shape === 'round' ? 0 : 180 / n])).translate([cx, cy, 0]));
}

/** How a shaft is dressed: a wall texture, its wear, and what stands on it, with nothing cut round that: at an angle, `wide` across. */
export interface Dress { kind: string; wear: number; keep?: readonly { angle: number; wide: number; z: readonly [number, number] }[]; settings?: object; /** The texture stops here, below what stands out above it. */ upto?: number }
type At = (z: number) => number;
/** A shaft's outside from z0 to z1, solid: its texture is drawn on a straight one and then drawn in to its taper. */
export function dressed(T: Tools, c: Vec2, shape: Shape, at: At, [z0, z1]: Vec2, thickAt: number, dress: Dress, zs: readonly number[] = []): Manifold {
  if (dress.kind === 'plain' && !dress.wear) return turned(T, c, shape, [[0, z0], ...[z0, ...zs, z1].map((z): Vec2 => [at(z), z]), [0, z1]]);
  const r = at((z0 + z1) / 2), straight = turned(T, c, shape, [[0, z0], [r, z0], [r, z1], [0, z1]]), keep = dress.keep ?? [], top = Math.min(z1, dress.upto ?? z1), how = { thick: Math.min(thickAt, 1 + (thickAt - 1) * (r / at(z0))) - 0.12, wear: dress.wear, settings: dress.settings };
  let solid: Manifold;
  if (shape === 'round') solid = dressRound(T, straight, dress.kind, how, c, r, [z0, top], [...keep]);
  else {
    const n = sidesOf(shape), h = r * Math.tan(Math.PI / n);
    solid = dressWalls(T, straight, dress.kind, how, Array.from({ length: n }, (_, j): Face => {
      const angle = (j * 360) / n, out = outOf(angle), dir: Vec2 = [-out[1], out[0]], m = about(c, angle, r);
      return { id: 'shaft-' + j, a: [m[0] - dir[0] * h, m[1] - dir[1] * h], dir, inward: [-out[0], -out[1]], length: 2 * h, z: [z0, top], keep: keep.filter((q) => Math.abs(q.angle - angle) < 1).map((q) => [Math.max(0, h - q.wide / 2), q.z[0], Math.min(2 * h, h + q.wide / 2), q.z[1]] as [number, number, number, number]) };
    }));
  }
  if (Math.abs(at(z0) - at(z1)) < 1e-6 && !zs.length) return solid;
  const fine = zs.length ? T.own(solid.refineToLength(Math.max(2, (z1 - z0) / 12))) : solid;
  return T.own(fine.warp((p) => { const f = at(p[2]) / r; p[0] = c[0] + (p[0] - c[0]) * f; p[1] = c[1] + (p[1] - c[1]) * f; }));
}

/** How thick the wall of a hollow shaft is where it is this far from its axis: a thin one is not all wall. */
export const wallOf = (a: number, at = 2.4) => Math.min(thick(at, 2.1), 0.42 * a);
/** How far a section reaches up into the next. */
export const lipOf = () => Math.max(2.4, 4 * detailScale());
/** A ring, or a plug where there is no room for one, standing up on `z` into a hollow shaft of the same taper. */
export function spigot(T: Tools, c: Vec2, shape: Shape, at: At, z: number, wall = 2.4): Manifold {
  const lip = lipOf(), low = at(z) - wallOf(at(z), wall) - 0.2, top = Math.min(low, at(z + lip) - wallOf(at(z + lip), wall) - 0.2), edge = Math.min(0.5, top * 0.3), bore = boreAt(at, z, wall);
  const outer = turned(T, c, shape, [[0, z - 0.6], [low, z - 0.6], [low, z], [top, z + lip - edge], [top - edge, z + lip], [0, z + lip]]);
  return bore ? T.minus(outer, turned(T, c, shape, [[0, z - 1], [bore, z - 1], [bore, z + lip + 1], [0, z + lip + 1]])) : outer;
}
/** How wide that ring is open, and with it what draws in under it. */
export function boreAt(at: At, z: number, wall = 2.4) {
  const b = Math.min(at(z + lipOf()) - wallOf(at(z + lipOf()), wall) - 0.2, at(z) - wallOf(at(z), wall) - 0.2) - Math.max(1.1, thick(1.6, 1.1));
  return b < 1 ? 0 : b;
}
/** The hollow of a shaft's section: open below; above it stays open, or draws in to carry the ring that locates the next. */
export function hollow(T: Tools, c: Vec2, shape: Shape, at: At, [z0, z1]: Vec2, joined: boolean, wall = 2.4, zs: readonly number[] = []): Manifold {
  const inner = (z: number) => at(z) - wallOf(at(z), wall), low: Vec2[] = [[0, z0 - 1], [inner(z0), z0 - 1], [inner(z0), z0]];
  if (!joined) return turned(T, c, shape, [...low, ...zs.map((z): Vec2 => [inner(z), z]), [inner(z1), z1], [inner(z1), z1 + 1], [0, z1 + 1]]);
  const b = boreAt(at, z1, wall);
  // Where it starts to draw in the shaft is wider than at its top: that far it has to come.
  let rise = (inner(z1) - b) / LEAN, turn = z1;
  for (let j = 0; j < 6; j++) { turn = Math.max(z0 + 0.5, z1 - (b ? 0.75 : 1) - rise); rise = (inner(turn) - b) / LEAN; }
  rise = Math.min(rise, z1 - 0.3 - turn);
  return turned(T, c, shape, [...low, ...zs.filter((z) => z < turn - 0.1).map((z): Vec2 => [inner(z), z]), [inner(turn), turn], ...(b ? [[b, turn + rise], [b, z1 + 1], [0, z1 + 1]] as Vec2[] : [[0, turn + rise]] as Vec2[])]);
}
/** The sections of a shaft from z0 to z1: as few as stand on the plate. */
export const storeysOf = (z0: number, z1: number): Vec2[] => { const n = Math.max(1, Math.ceil((z1 - z0) / (TALLEST - lipOf()))); return Array.from({ length: n }, (_, j) => [z0 + ((z1 - z0) * j) / n, z0 + ((z1 - z0) * (j + 1)) / n]); };

/** A band round a shaft, its underside sloped; at the foot of a section it stands on the plate. */
export function hoop(T: Tools, c: Vec2, shape: Shape, at: At, z: number, high: number, out: number, onPlate = false): Manifold {
  const low = z - (out + Math.max(0, at(z) - at(z - (2 * out) / LEAN))) / LEAN, e = Math.min(out * 0.4, high * 0.3);
  return turned(T, c, shape, [[0, onPlate ? z : low], ...(onPlate ? [] : [[at(low), low] as Vec2]), [at(z) + out, z], [at(z + high) + out, z + high - e], [at(z + high) + out - e, z + high], [0, z + high]]);
}
/** Letters standing out from a shaft, their middle at `z` and at `angle` from the front, bent round it if it is round. */
export function lettersOn(T: Tools, c: Vec2, shape: Shape, at: At, text: string, high: number, z: number, angle: number, deep = 0.6): Manifold {
  const flat = T.own(T.own(textShape(T.wasm, T.own, text, high)).translate([-textWidth(text, high) / 2, -high / 2])), sink = wallOf(at(z)) * 0.4;
  const slab = T.own(T.own(flat.extrude(deep + sink)).translate([0, 0, -sink])), fine = shape === 'round' ? T.own(slab.refineToLength(Math.max(1, at(z) / 8))) : slab, a0 = (angle * Math.PI) / 180;
  return T.own(fine.warp((p) => {
    // Its strokes lean up as they come out: their undersides print.
    const [u, v, w] = p, h = z + v + (w * 1.08), r = at(h) + w, a = shape === 'round' ? a0 + u / at(z) : a0, off = shape === 'round' ? 0 : u;
    p[0] = c[0] + r * Math.sin(a) + off * Math.cos(a);
    p[1] = c[1] - r * Math.cos(a) + off * Math.sin(a);
    p[2] = h;
  }));
}
/** A zone of a shaft in the colour of the trim. */
export function paintedZones(T: Tools, solid: Manifold, zones: readonly Vec2[]) {
  let out = solid;
  for (const [a, b] of zones) {
    const { min, max } = out.boundingBox();
    if (b <= min[2] || a >= max[2]) continue;
    const zone = T.box(min[0] - 1, min[1] - 1, Math.max(a, min[2] - 1), max[0] + 1, max[1] + 1, Math.min(b, max[2] + 1)), piece = T.own(out.intersect(zone));
    if (!piece.isEmpty()) out = T.union(T.minus(out, zone), painted(T.own, piece, 'trim'));
  }
  return out;
}

export const LADDERS: [string, string][] = [['cage', 'With a cage'], ['plain', 'Plain'], ['none', 'None']];
/** How far a ladder reaches out from what it leans on, and how wide it is. */
export const ladderSize = (style: string) => { const k = detailScale(), deep = thick(3, 1.8); return { wide: 12 * k, deep, out: style === 'cage' ? deep + 11 * k : deep, stile: thick(2.2, 1.4), rung: thick(1.7, 1.1), pitch: 6.6 * k }; };
/** Where a ladder's hoops and joints go, up it from its foot. */
function ladderPlan(style: string, L: number) {
  const k = detailScale(), S = ladderSize(style), n = Math.max(2, Math.round(L / S.pitch)), pitch = L / n, rungs = Array.from({ length: n - 1 }, (_, j) => (j + 1) * pitch), hoops: number[] = [];
  const first = Math.max(1, Math.round((26 * k) / pitch));
  if (style === 'cage') { for (let j = first; (j + 0.5) * pitch < L - 0.5 * pitch; j += 2) hoops.push((j + 0.5) * pitch); if (hoops.length) hoops.push(L - S.stile); }
  const pieces = Math.max(1, Math.ceil(L / TALLEST)), cuts = [0, ...Array.from({ length: pieces - 1 }, (_, i) => { const j = Math.round((L * (i + 1)) / pieces / pitch - 0.5); return (Math.max(0, first + 1 + 2 * Math.round((j - first - 1) / 2)) + 0.5) * pitch; }), L];
  return { ...S, pitch, rungs, hoops, pieces, cuts };
}
/**
 * A ladder standing against something: its back at `foot`, going up from there
 * for `long`, its front to `angle`, its top leaning in by `lean` radians.
 * Printed on its back; longer than the plate it is in pieces.
 */
export function ladderParts(style: string, { foot, angle, lean = 0, long, id = 'ladder', apart = 18 }: { foot: Vec3; angle: number; lean?: number; long: number; id?: string; apart?: number }): PlainPart[] {
  if (style === 'none') return [];
  const P = ladderPlan(style, long), out = outOf(angle), pose: Vec3 = [out[0] * Math.cos(lean), out[1] * Math.cos(lean), Math.sin(lean)], caged = P.hoops.length > 0;
  return Array.from({ length: P.pieces }, (_, i): PlainPart => ({
    id: id + (P.pieces > 1 ? '-' + (i + 1) : ''), name: (caged ? 'Caged ladder' : 'Ladder') + (P.pieces > 1 ? ' ' + (i + 1) + ' of ' + P.pieces : ''), role: 'frame', pose, apart: [out[0] * apart, out[1] * apart, i * 10],
    make: (T) => {
      // Lying against y = 0, its front at y < 0.
      const { own } = T, h = P.wide / 2, { stile, deep, rung } = P, band = Math.max(1.2, 1.8 * T.k), wire = thick(1.6, 1), bits: Manifold[] = [T.box(-h, -deep, 0, -h + stile, 0, long), T.box(h - stile, -deep, 0, h, 0, long)];
      for (const z of P.rungs) bits.push(T.box(-h + stile - 0.01, -deep * 0.72, z - rung / 2, h - stile + 0.01, 0, z + rung / 2));
      if (caged) {
        // Hoops bent in straight lengths, their corners at 45 degrees, straps up them.
        const bend = P.wide * 0.34, ring0 = (i0: number): Ring => { const l = -h + i0, r = h - i0, d = -P.out + i0, b = bend - i0 * 0.4, y = i0 ? 1 : -deep + 0.6; return [[l, y], [l, d + b], [l + b, d], [r - b, d], [r, d + b], [r, y]]; };
        const ring = own(T.poly(ring0(0)).subtract(T.poly(ring0(wire))));
        for (const z of P.hoops) bits.push(own(own(ring.extrude(band)).translate([0, 0, Math.min(z - band / 2, long - band)])));
        const strap = (u: number, v: number) => T.poly(rect(u - wire * 1.05, v - wire * 0.75, u + wire * 1.05, v + wire * 0.75)), yd = -P.out;
        const straps = own(ring.intersect(own(T.wasm.CrossSection.union([strap(-h, yd + bend + wire), strap(h, yd + bend + wire), strap(0, yd), strap(-h + bend * 0.6, yd + bend * 0.4), strap(h - bend * 0.6, yd + bend * 0.4)]))));
        bits.push(own(own(straps.extrude(long - P.hoops[0])).translate([0, 0, P.hoops[0]])));
      }
      let whole = own(T.wasm.Manifold.union(bits));
      if (P.pieces > 1) whole = own(whole.intersect(T.box(-1e3, -1e3, P.cuts[i] + (i ? 0.03 : 0), 1e3, 1e3, P.cuts[i + 1] - (i < P.pieces - 1 ? 0.03 : 0))));
      const at = own(own(own(whole.rotate([(-lean * 180) / Math.PI, 0, 0])).rotate([0, 0, angle])).translate(foot));
      return coat(own, at);
    },
  }));
}
/** How far under its top a block's sloped underside begins. */
const lugFoot = (a: number, wide: number, out: number) => Math.max(a - lugRoot(a, wide) + out, wide / 2 - a * 0.6) / LEAN;
/** How far from the axis its foot begins, just under the surface. */
const lugRoot = (a: number, wide: number) => Math.sqrt(a * a - Math.min(wide / 2, a * 0.6) ** 2) - Math.min(0.5, a * 0.05);
/** A block on a shaft that a ladder is glued to, `wide` across and reaching `out` from it, its underside sloped. */
export function lug(T: Tools, c: Vec2, at: At, angle: number, z: number, wide: number, out: number, high: number): Manifold {
  const a = at(z), foot = lugFoot(a, wide, out), w = wide / 2, n = Math.min(w, a * 0.6), r0 = lugRoot(a, wide), pts: Vec3[] = [];
  for (const q of [-1, 1]) for (const [u, r, h] of [[n, r0, z - foot], [w, r0, z], [w, a + out, z], [w, at(z + high) + out, z + high], [w, r0, z + high]] as const) pts.push([q * u, -r, h]);
  return T.own(T.own(T.own(T.wasm.Manifold.hull(pts)).rotate([0, 0, angle])).translate([c[0], c[1], 0]));
}
/** Heights for such blocks from z0 to z1, about 40 mm apart, each wholly on one section of the shaft. */
export function lugsAt(at: At, z0: number, z1: number, wide: number, out: number, high: number, joints: readonly number[]): number[] {
  const n = Math.max(1, Math.round((z1 - z0) / (40 * detailScale())));
  return Array.from({ length: n + 1 }, (_, j) => z0 + ((z1 - high - z0) * j) / n).map((z) => { const foot = lugFoot(at(z), wide, out), cut = joints.find((q) => q > z - foot - 0.3 && q < z + high + 0.3); return cut === undefined ? z : cut + foot + 0.5; }).filter((z) => z + high <= z1 + 0.01);
}

/** A ridge along the top of a tube of any shape, for a roof with a groove of the same line under it. */
export function ridge(T: Tools, c: Vec2, a: number, wall: number, z: number, shape: Shape = 'round'): Manifold {
  const m = a - wall / 2, h = Math.max(0.5, wall / 2 - 0.3), t = Math.min(0.45, h * 0.6);
  return T.minus(turned(T, c, shape, [[0, z - 0.4], [m + h, z - 0.4], [m + h, z], [m + t, z + h - t], [0, z + h - t]]), turned(T, c, shape, [[0, z - 1], [m - h, z - 1], [m - h, z], [m - t, z + h - t], [m - t, z + h + 1], [0, z + h + 1]]));
}
/** The groove for it, its two sides meeting at the top: it prints over nothing. */
export function groove(T: Tools, c: Vec2, a: number, wall: number, z: number, shape: Shape = 'round'): Manifold {
  const m = a - wall / 2, h = Math.max(0.5, wall / 2 - 0.3) + 0.25, line: Ring = [[m - h, z - 1], [m + h, z - 1], [m + h, z], [m, z + h * 1.06], [m - h, z]];
  if (shape !== 'round') return turned(T, c, shape, line);
  const cs = T.poly(line);
  return T.own(T.own(cs.revolve(96)).translate([c[0], c[1], 0]));
}

/** The rings of a round railing between its foot and its handrail, as shares of its height: wires, mesh and the like are too fine to stand up. */
const ROUND_RAILS: Readonly<Record<string, readonly number[]>> = { wires: [0.38, 0.62], iron: [0.72], lattice: [0.5], mesh: [0.3, 0.5, 0.7] };
/** A round railing of steel standing on `z`: hoops, posts and bars, open where a stair or a bridge comes to it, [angle, how wide in mm] each. */
export function roundRailing(T: Tools, c: Vec2, r: number, z: number, high: number, gaps: readonly Vec2[] = [], style = 'bars', paint: Paint = 'steel'): Manifold {
  const { k } = T, t = thick(1.9, 1.4), ri = r - t, round = 2 * Math.PI * r, n = Math.max(12, Math.round(round / Math.max(4.4, 5.6 * k))), every = 5, bar = Math.max(1, 1.15 * k), post = thick(2.2, 1.6), step = 360 / n;
  const wide = gaps.map(([a, w]): Vec2 => [a, (2 * Math.asin(Math.min(1, w / 2 / r)) * 180) / Math.PI]), clear = (a: number, e = 0) => wide.every(([g, w]) => Math.abs(((a - g + 540) % 360) - 180) > w / 2 + e);
  const tube = (a: number, b: number) => T.minus(turned(T, c, 'round', [[0, a], [r, a], [r, b], [0, b]]), turned(T, c, 'round', [[0, a - 1], [ri, a - 1], [ri, b + 1], [0, b + 1]]));
  const upright = (a: number, w: number, z1: number) => T.own(T.own(T.box(-w / 2, -r + 0.04, z + 0.2, w / 2, -ri - 0.04, z1).rotate([0, 0, a])).translate([c[0], c[1], 0]));
  const wedge = ([a, w]: Vec2) => T.sweep([c, ...[-0.5, -0.25, 0, 0.25, 0.5].map((q) => about(c, a + q * w, r * 1.6))], X, Y, O, Z, z - 1, z + high + 1), cuts = wide.map(wedge);
  // What fills it between the foot and the handrail: rings from bar to bar, or a panel all the way round.
  const low = 0.45 * k + 0.45, full = style === 'solid' || style === 'clay' ? 1 : style === 'glass' ? 0.8 : 0, mid = (ROUND_RAILS[style] ?? []).map((q) => tube(z + high * q - low / 2, z + high * q + low / 2));
  if (full) mid.push(T.minus(turned(T, c, 'round', [[0, z + 0.2], [r - 0.3 * k, z + 0.2], [r - 0.3 * k, z + high * full - 0.2], [0, z + high * full - 0.2]]), turned(T, c, 'round', [[0, z], [ri + 0.02, z], [ri + 0.02, z + high], [0, z + high]])));
  const rings = [tube(z, z + 2.4 * k), tube(z + high - 2.2 * k, z + high), ...mid], e = ((post / 2 / r) * 180) / Math.PI;
  const bars = Array.from({ length: n }, (_, j) => (j + 0.5) * step).filter((a) => clear(a, e)).map((a, j) => upright(a, j % every ? bar : post, z + high - 0.3));
  const ends = wide.flatMap(([a, w]) => [-1, 1].map((q) => upright(a + q * (w / 2 + e), post, z + high)));
  return coat(T.own, T.union(...rings.map((q) => (cuts.length ? T.minus(q, ...cuts) : q)), ...bars, ...ends), paint);
}

/** What holds two frames apart: a sheet with a post at each side, crossed bars and gussets, from u0 to u1 and v0 to v1. */
export function tieSheet(u0: number, u1: number, v0: number, v1: number, style = 'zigzag'): Sheet {
  const s = sheet(), m = thick(2, 1.3), n = Math.max(1, Math.round((v1 - v0) / ((u1 - u0) * 1.05))), h = (v1 - v0 - m) / n;
  s.full.push(rect(u0, v0, u0 + m, v1), rect(u1 - m, v0, u1, v1));
  for (let j = 0; j <= n; j++) {
    const v = v0 + m / 2 + j * h;
    s.full.push(rect(u0, v - m / 2, u1, v + m / 2));
    if (j === n) continue;
    const up: [Vec2, Vec2][] = [[[u0 + m / 2, v], [u1 - m / 2, v + h]], [[u1 - m / 2, v], [u0 + m / 2, v + h]]];
    for (const [a, b] of style === 'zigzag' ? [up[j % 2]] : up) s.bars.push(barRing(a, b, m));
    for (const [u, du] of [[u0 + m, 1], [u1 - m, -1]] as const) gusset(s, [u - du * 0.05, v + m / 2 - 0.05], du, 1, Math.min(h, u1 - u0) * 0.24);
  }
  return s;
}
/** A length in as few pieces as fit the plate, cut only at the places given; none if that cannot be. */
function cutsAt(from: number, to: number, places: readonly number[]): Vec2[] | null {
  if (!places.length || to - from <= TALLEST) return null;
  for (let n = Math.ceil((to - from) / TALLEST); n <= places.length + 1; n++) {
    const at = [from, ...Array.from({ length: n - 1 }, (_, j) => { const want = from + ((j + 1) * (to - from)) / n; return places.reduce((m, q) => (Math.abs(q - want) < Math.abs(m - want) ? q : m)); }), to];
    if (at.every((q, j) => !j || (q > at[j - 1] + 10 && q - at[j - 1] <= TALLEST))) return at.slice(1).map((q, j): Vec2 => [at[j], q]);
  }
  return null;
}
/** A slab from x0, y0 to x1, y1 in pieces that fit the plate: how each is cut out of it. */
export function slabs([x0, y0, x1, y1]: readonly number[], share = 0.5, places: readonly number[] = []) {
  const xs = cutsAt(x0, x1, places) ?? halves(x0, x1, share), ys = halves(y0, y1, share), many = xs.length * ys.length;
  return xs.flatMap(([a, b], i) => ys.map(([c, d], j) => {
    const n = i * ys.length + j, room = [i ? a + 0.05 : a - 99, j ? c + 0.05 : c - 99, i < xs.length - 1 ? b - 0.05 : b + 99, j < ys.length - 1 ? d - 0.05 : d + 99] as const;
    return { id: many > 1 ? '-' + (n + 1) : '', name: many > 1 ? ', piece ' + (n + 1) + ' of ' + many : '', apart: [(i - (xs.length - 1) / 2) * 12, (j - (ys.length - 1) / 2) * 12, -12] as Vec3, cut: (T: Tools, s: Manifold) => (many > 1 ? T.own(s.intersect(T.box(room[0], room[1], -99, room[2], room[3], 999))) : s) };
  }));
}
/** A concrete slab, its top edge bevelled. */
export const bevelled = (T: Tools, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, e: number) =>
  T.own(T.wasm.Manifold.hull([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].flatMap(([x, y]): Vec3[] => { const a = x === x0 ? e : -e, b = y === y0 ? e : -e; return [[x, y, z0], [x, y, z1 - e], [x + a, y + b, z1]]; })));

/** A flat deck of bar grating, cut to pieces along x: its slots go right through. */
export function gratingDeck(T: Tools, [x0, y0, x1, y1]: readonly number[], z0: number, z1: number): Manifold {
  const { k } = T, bar = Math.max(0.9, 1.1 * k), side = Math.max(1.4, 1.8 * k), nx = Math.max(1, Math.round((x1 - x0 - 2 * side) / (3.2 * k + 0.4))), px = (x1 - x0 - 2 * side + bar) / nx, ny = Math.max(1, Math.round((y1 - y0 - 2 * side) / (8 * k))), py = (y1 - y0 - 2 * side + bar) / ny, slots: Manifold[] = [];
  if (px - bar > 0.6) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) slots.push(T.box(x0 + side + i * px, y0 + side + j * py, z0 - 1, x0 + side + (i + 1) * px - bar, y0 + side + (j + 1) * py - bar, z1 + 1));
  return coat(T.own, T.minus(T.box(x0, y0, z0, x1, y1, z1), ...slots));
}
/** A ring of a plan, flat, from ro to ri. */
export const ringOf = (T: Tools, c: Vec2, ro: number, ri: number, n = 96): CrossSection => T.own(T.poly(circleOf(c, ro, n)).subtract(T.poly(circleOf(c, ri, n))));
export const circleOf = ([x, y]: Vec2, r: number, n = 48): Ring => Array.from({ length: n }, (_, j): Vec2 => [x + r * Math.cos((j * 2 * Math.PI) / n), y + r * Math.sin((j * 2 * Math.PI) / n)]);
/** Only its largest piece: what a cut along something uneven leaves beside it is crumbs. */
export function largest(T: Tools, s: Manifold): Manifold { return s.decompose().map(T.own).sort((a, b) => b.volume() - a.volume())[0] ?? s; }
/** A part whole again, without the specks its cuts and textures leave. */
export const clean = (T: Tools, s: Manifold) => dusted(T.own, T.wasm, s);
export { dusted, half, halves, section };
