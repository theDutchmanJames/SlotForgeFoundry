// An avalanche gallery, a kind made of settings (plain-kind.ts): a concrete
// roof that slopes over the road so that snow slides off it, a wall on the
// mountain side and pillars on the valley side, straight or round a bend.
// x along the road, y across it: the road from 0 to its width, the pillars at
// negative y, the wall behind it; z up. It stands in runs that fit the plate;
// round a bend each is set at an angle to the next (facets.ts). Each run has a
// flat frame of pillars, a flat wall, ribs across the road under every pillar
// and a roof in two lengths over the joints of the ribs.
import { WALL_TEXTURES, WEAR_LIMITS } from './building-texture.ts';
import { facetCount, facets, type Facets } from './facets.ts';
import { cloth, dyed } from './paddock-awning.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { O, X, Y, Z, rect, thick } from './plain-shapes.ts';
import { ROCK_BENDS, noise } from './rock-gallery.ts';
import { clean } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import { dressWalls } from './wall-finish.ts';
import type { PlanCurve } from './rally-kinds.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export type SnowGallery = { kind: 'snowgallery'; length: number; span: number; clearance: number; roofSlope: number; pillars: string; apart: number; bend: string; radius: number; angle: number; roof: string; walls: string; wear: number }
const KIND = 'Avalanche gallery', LONG = 184;

function plan(t: SnowGallery) {
  const k = detailScale(), S = t.span, tan = Math.tan((t.roofSlope * Math.PI) / 180), pd = thick(7, 3.4), tw = thick(5, 2.8), rib = thick(3.4, 2), hr = Math.max(3, 6 * k), slab = thick(3, 2), over = 3 * k, back = 2 * k, kerb = 5 * k;
  /** The underside of the roof. */
  const under = (y: number) => t.clearance + hr + y * tan;
  return { k, S, tan, cos: Math.cos((t.roofSlope * Math.PI) / 180), pd, tw, rib, hr, slab, over, back, kerb, under, y0: -pd - over, y1: S + tw + back };
}
/** Its runs: each with how wide it is, where it is brought to, and which way that turns it. */
interface Run { wide: (y: number) => number; least: number; turn: number; place: (T: Tools, s: Manifold) => Manifold }
function bent(t: SnowGallery): Facets {
  const p = plan(t), inward = t.bend === 'in', c = { radius: t.radius, angle: t.angle, facing: t.bend };
  const n = facetCount(inward ? c : { ...c, radius: t.radius + p.S - p.y0 }, LONG, p.tw + p.back);
  return facets(c, n, { centre: [0, inward ? p.S - t.radius : p.S + t.radius], mid: inward ? Math.PI / 2 : -Math.PI / 2 }, -p.S);
}
/** The middle run of an odd number is not turned: exactly 0, or its parts would be laid on the plate by a hair of a turn. */
function runs(t: SnowGallery): Run[] {
  const p = plan(t);
  if (t.bend === 'none') { const n = Math.max(1, Math.ceil(t.length / LONG - 1e-9)), w = t.length / n; return Array.from({ length: n }, (_, i) => ({ wide: () => w, least: w, turn: 0, place: (T, s) => T.own(s.translate([(i + 0.5) * w, 0, 0])) })); }
  const F = bent(t);
  return Array.from({ length: F.n }, (_, i) => ({ wide: F.width, least: F.least(p.y0, p.y1), turn: Math.abs(F.section(i).way) < 1e-9 ? 0 : F.section(i).way, place: (T, s) => F.onSection(T.own, F.mitred(T.own, s), i) }));
}

/** Snow or grass on the roof: a skin with soft humps, thicker towards the mountain. Drawn level; the roof tilts it.
 * `along`: how far a point is along the whole gallery, so that it runs on from one run into the next. */
function skin(T: Tools, kind: string, x0: number, x1: number, v0: number, v1: number, z: number, long: number, along: (x: number, v: number) => number, edge: boolean): Manifold {
  const { k } = T, flat = T.own(T.box(x0, v0, z - 0.3, x1, v1, z + 1).refineToLength(Math.max(2.4, 5 * k))), wave = (x: number) => (4.5 * Math.sin(x / (13 * k)) + 2.5 * Math.sin(x / (5.3 * k) + 2)) * k, high = (x: number, v: number) => { const u = along(x, v) / k, w = v / k, share = Math.min(1, Math.max(0, v / long)); return kind === 'snow' ? (1.6 + 5 * share ** 1.2 + 7 * noise(u / 30, w / 24, 3) * (0.35 + share) + 0.7 * noise(u / 12, w / 11, 7)) * k : (0.7 + 1.5 * noise(u / 9, w / 9, 5) + 1.2 * share) * k; };
  return dyed(T, T.own(flat.warp((q) => { if (q[2] > z + 0.99) q[2] = z + Math.max(0.6, high(q[0], q[1])); const near = 1 - (q[1] - v0) / (26 * k); if (edge && near > 0) q[1] += near * (wave(along(q[0], q[1])) + 2 * k); })), kind === 'snow' ? 'white' : 'green');
}

function parts(t: SnowGallery): PlainPart[] {
  const p = plan(t), { k, S, pd, tw, rib, hr, slab, kerb } = p, all = runs(t), list: PlainPart[] = [], many = all.length > 1;
  const spin = (v: Vec3, a: number): Vec3 => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
  all.forEach((run, i) => {
    const id = many ? '-' + (i + 1) : '', of = many ? ' ' + (i + 1) + ' of ' + all.length : '', w = run.least, m = Math.max(1, Math.round(w / t.apart)), step = w / m, at = Array.from({ length: m }, (_, j) => -w / 2 + (j + 0.5) * step), e = many || t.bend !== 'none' ? 0.05 : 0;
    const put = (part: Omit<PlainPart, 'make'> & { make: (T: Tools) => Manifold }) => { const turned = Array.isArray(part.pose) ? spin(part.pose as Vec3, run.turn) : part.pose, make = part.make; list.push({ ...part, pose: turned, spin: (-run.turn * 180) / Math.PI, apart: spin(part.apart, run.turn), make: (T) => clean(T, run.place(T, make(T))) }); };
    // Longer than its run where the joints cut it.
    const hx = (y: number) => run.wide(y) / 2 - (t.bend === 'none' ? (i ? e : 0) : 0) + (t.bend === 'none' ? 0 : 6), left = (y: number) => -(t.bend === 'none' ? run.wide(y) / 2 - (i ? e : 0) : hx(y)), right = (y: number) => (t.bend === 'none' ? run.wide(y) / 2 - (i < all.length - 1 ? e : 0) : hx(y)), xa = Math.min(left(p.y0), left(p.y1)), xb = Math.max(right(p.y0), right(p.y1));
    const beamLow = t.clearance - 5 * k, top = p.under(-pd) - 0.05, pw = Math.max(3, 7 * k);
    put({
      id: 'pillars' + id, name: 'Pillars' + of, role: 'wall', pose: [0, -1, 0], apart: [0, -26, 0],
      make: (T) => {
        const { CrossSection } = T.wasm, shapes = [T.poly(rect(xa, 0, xb, kerb)), T.poly(rect(xa, beamLow, xb, top))], h = beamLow - kerb;
        for (const x of at) {
          if (t.pillars === 'vee') { const f = pw * 0.55, s = Math.min(step * 0.36, h * 0.6); for (const d of [-1, 1]) shapes.push(T.poly([[x - f, kerb - 0.1], [x + f, kerb - 0.1], [x + d * s + f, beamLow + 0.1], [x + d * s - f, beamLow + 0.1]])); shapes.push(T.poly(rect(x - pw, kerb - 0.1, x + pw, kerb + 2.4 * k))); }
          else {
            shapes.push(T.poly(rect(x - pw / 2, kerb - 0.1, x + pw / 2, beamLow + 0.1)));
            // Splayed at the head, or an arch from one to the next.
            const r = t.pillars === 'arches' ? (step - pw) / 2 : Math.min(step * 0.2, 8 * k), rise = t.pillars === 'arches' ? Math.min(r, h * 0.45) : r;
            for (const d of [-1, 1]) { const ux = x + d * (pw / 2 - 0.05), arc: Ring = t.pillars === 'arches' ? Array.from({ length: 13 }, (_, j): Vec2 => { const a = (j / 12) * (Math.PI / 2); return [ux + d * r * (1 - Math.cos(a)), beamLow - rise * (1 - Math.sin(a))]; }) : [[ux, beamLow - rise], [ux + d * r, beamLow]]; shapes.push(T.poly([...arc, [ux, beamLow + 0.1]])); }
          }
        }
        const cs = T.own(T.own(CrossSection.union(shapes)).intersect(T.poly(rect(xa, 0, xb, top)))), body = T.sweep(cs, X, Z, O, Y, -pd, 0), up = Math.max(0.5, 0.8 * k), on = [rect(xa, beamLow + 1.6 * k, xb, beamLow + 2.8 * k)].map((r) => cloth(T, T.sweep(r, X, Z, O, Y, -pd - up, -pd + 0.5), 'concrete'));
        return T.union(cloth(T, body, 'concrete'), ...on, ...(t.pillars === 'vee' ? [] : at.map((x) => cloth(T, T.box(x - pw * 0.26, -pd - up, kerb, x + pw * 0.26, -pd + 0.5, beamLow), 'concrete'))));
      },
    });
    const zw = p.under(S) - 0.1;
    put({
      id: 'wall' + id, name: 'Wall' + of, role: 'wall', pose: [0, -1, 0], apart: [0, 26, 0],
      make: (T) => { const half0 = Math.max(-xa, xb); return dressWalls(T, T.box(xa, S, 0, xb, S + tw, zw), t.walls, { thick: tw, wear: t.wear }, [{ id: 'front' + i, a: [xa, S], dir: [1, 0], inward: [0, 1], length: Math.min(xb - xa, 2 * half0), z: [0, zw] }]); },
    });
    // A rib across the road at every pillar, in two lengths that meet off the middle, deeper at the wall.
    const lengths = (whole: number, two: number, three: readonly number[]) => { const n = Math.ceil(whole / LONG), at = n < 2 ? [] : n === 2 ? [two] : n === 3 ? [...three] : Array.from({ length: n - 1 }, (_, j) => (j + 1) / n); return [0, ...at, 1].slice(0, -1).map((a, j): Vec2 => [a, [...at, 1][j]]); }, side = (h: number, of0: number) => (of0 < 2 ? '' : h === 0 ? ', valley side' : h === of0 - 1 ? ', mountain side' : ', in the middle'), ribs = lengths(S / p.cos + 6 * k, Math.max(0.42, 1 - (LONG + 2) / (S / p.cos + 6 * k)), [0.31, 0.65]), haunch = (y: number) => { const far = Math.min(24 * k, S * 0.3); return y > S - far ? Math.min(16 * k, S * p.tan + 6 * k) * ((y - (S - far)) / far) ** 2 : 0; };
    at.forEach((x, j) => ribs.map(([a, b]): Vec2 => [Math.max(0.1, a * S + 0.05), Math.min(S - 0.1, b * S - 0.05)]).forEach(([a, b], h) => put({
      id: 'rib' + id + '-' + (j + 1) + (ribs.length > 1 ? 'abcde'[h] : ''), name: 'Rib ' + (many ? i + 1 + '.' : '') + (j + 1) + side(h, ribs.length), role: 'frame', pose: [1, 0, 0], apart: [0, (h - (ribs.length - 1) / 2) * 20, 14],
      make: (T) => { const ys = Array.from({ length: 25 }, (_, q) => a + (q * (b - a)) / 24), ring: Ring = [...ys.map((y): Vec2 => [y, p.under(y) - hr - haunch(y)]), [b, p.under(b) - 0.05], [a, p.under(a) - 0.05]]; return cloth(T, T.sweep(ring, Y, Z, O, X, x - rib / 2, x + rib / 2), 'concrete'); },
    })));
    // The roof: its low edge over the valley, its joint away from that of the ribs.
    const n: Vec3 = [0, -Math.sin((t.roofSlope * Math.PI) / 180), p.cos], whole = (p.y1 - p.y0) / p.cos, cuts: Vec2[] = lengths(whole, Math.min(0.55, 183 / whole), [0.36, 0.7]).map(([a, b]) => [a * whole, b * whole]);
    cuts.forEach(([a, b], h) => put({
      id: 'roof' + id + (cuts.length > 1 ? 'abcde'[h] : ''), name: 'Roof' + of + side(h, cuts.length), role: 'roof', pose: n, apart: [0, cuts.length < 2 ? 6 : (h - (cuts.length - 1) / 2) * 16, 36],
      make: (T) => {
        const a0 = a + (h ? 0.05 : 0), b0 = b - (h < cuts.length - 1 ? 0.05 : 0), plate = T.box(xa, a0, 0, xb, b0, slab), up = Math.max(0.9, 1.6 * k), low = Math.max(1.6, 2.4 * k), bits: Manifold[] = [], joints = Math.max(1, Math.round((b0 - a0) / (40 * k)));
        const cutsAcross = Array.from({ length: joints - 1 }, (_, j) => T.box(xa - 1, a0 + ((j + 1) * (b0 - a0)) / joints - 0.3, slab - 0.45, xb + 1, a0 + ((j + 1) * (b0 - a0)) / joints + 0.3, slab + 1));
        bits.push(cloth(T, t.roof === 'bare' && cutsAcross.length ? T.minus(plate, ...cutsAcross) : plate, 'concrete'));
        // An upstand along the low edge; snow slides over it.
        if (!h) bits.push(cloth(T, T.box(xa, a0, slab - 0.1, xb, a0 + low, slab + up), 'concrete'));
        if (t.roof !== 'bare') bits.push(skin(T, t.roof, xa, xb, (h ? a0 : a0 + low + (t.roof === 'snow' ? 7.5 * k : 3 * k)), b0, slab, whole, (x, v) => i * run.wide(p.y0 + v * p.cos) + x, !h && t.roof === 'snow'));
        const level = T.union(...bits);
        return T.own(T.own(level.rotate([t.roofSlope, 0, 0])).translate([0, p.y0, p.under(p.y0) + 0.02]));
      },
    }));
  });
  return list;
}
/** How far the roof comes out past its low edge: it stands square to its slope, so more on a steeper one, with its snow or grass. */
const reachOf = (t: SnowGallery) => { const k = detailScale(); return 1.5 * k + (thick(3, 2) + (t.roof === 'snow' ? 7 : t.roof === 'grass' ? 3 : 0) * k) * Math.sin((t.roofSlope * Math.PI) / 180); };
const ringOf = (t: SnowGallery): Ring | null => { const p = plan(t); return t.bend === 'none' ? null : bent(t).outline(p.y0 - reachOf(t), p.y1 + 0.5 * p.k); };

const table = plainKind<SnowGallery>({
  kind: 'snowgallery', title: KIND, hint: 'A sloping concrete roof on pillars over the road, that lets snow slide past.',
  defaults: { kind: 'snowgallery', length: 240, span: 220, clearance: 80, roofSlope: 10, pillars: 'straight', apart: 46, bend: 'none', radius: 450, angle: 30, roof: 'snow', walls: 'block', wear: 0 },
  limits: { length: [40, 1000], span: [40, 300], clearance: [20, 130], roofSlope: [2, 25], apart: [16, 120], radius: [60, 3000], angle: [5, 180], wear: WEAR_LIMITS },
  fields: [['bend', 'Along the road', ROCK_BENDS.map(([id]): [string, string] => [id, { none: 'Straight', in: 'Round a bend, the wall on its outside', out: 'Round a bend, the wall on its inside' }[id]])], ['length', 'Length', null, ['bend', 'none']], ['radius', 'Radius of the wall', null, ['bend', 'in', 'out']], ['angle', 'Angle, °', null, ['bend', 'in', 'out']], ['span', 'Width of the road'], ['clearance', 'Height over the road, at the pillars'], ['roofSlope', 'Slope of the roof, °'], ['pillars', 'Pillars', [['straight', 'Straight, splayed at the top'], ['arches', 'With arches between them'], ['vee', 'In the shape of a V']]], ['apart', 'Pillars about apart'], ['roof', 'On the roof', [['snow', 'Snow'], ['grass', 'Grass'], ['bare', 'Nothing']]], ['walls', 'Wall on the mountain side', WALL_TEXTURES], ['wear', 'Wear, %']],
  check: (t) => {
    const p = plan(t);
    if (p.under(p.S) > 188) throw Error(KIND + ': its wall is too high to lie on the plate: make the roof less steep, or the road narrower.');
    if (t.bend !== 'none') {
      const along = (t.radius * t.angle * Math.PI) / 180;
      if (along > 1000 * Math.max(1, p.k)) throw Error(KIND + ': along this bend it is ' + Math.round(along) + ' mm long, more than one kit makes: take a smaller radius or angle.');
      if ((t.bend === 'in' ? t.radius + p.y0 - p.S : t.radius - p.tw - p.back) < 24 * p.k || bent(t).least(p.y0, p.y1) < 18 * p.k) throw Error(KIND + ': the bend is too tight for this road: give it a larger radius.');
    }
  },
  parts,
  footprint: (t) => { const p = plan(t), ring = ringOf(t); if (!ring) return [0, p.y0 - reachOf(t), t.length, p.y1 + 0.5 * p.k]; const u = ring.map((q) => q[0]), v = ring.map((q) => q[1]); return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)]; },
  feet: (t) => { const p = plan(t), strips: Vec2[] = [[-p.pd, 0], [p.S, p.S + p.tw]]; if (t.bend === 'none') return strips.map(([a, b]) => rect(0, a, t.length, b)); const F = bent(t); return strips.map(([a, b]) => F.outline(a, b)); },
  about: (t, fmt) => 'A gallery over a road ' + fmt(t.span) + ' wide, ' + fmt(t.clearance) + ' high at the pillars and higher towards the mountain' + (t.bend === 'none' ? ', ' + fmt(t.length) + ' long.' : ', round a bend of ' + fmt(t.radius) + '.'),
  steps: () => ['Glue the two lengths of each rib together.', 'Stand the pillars and the wall of the first run upright on a flat table, the road between them, and glue a rib from each pillar to the wall.', 'Glue the roof on the ribs, the valley side first: its joint does not lie over that of the ribs.', 'Set the next run against it and go on the same way.'],
  printing: 'Pillars, walls and ribs lie flat; the roof lies on its underside, with its snow up. Nothing needs supports.',
});
/** With its outline and its curve on the plan. */
export const snowGallery = {
  ...table,
  outline: (t: never) => ringOf(t as SnowGallery),
  curve: (t: never): PlanCurve | null => {
    const g = t as SnowGallery;
    if (g.bend === 'none') return null;
    const F = bent(g), S = g.span;
    return { centre: [0, F.inward ? S - g.radius : S + g.radius], dir: [0, F.side], near: g.radius, angle: (g.angle * Math.PI) / 180, inward: F.inward };
  },
};
