// Glass on a roof, extras of a box building (extras.ts): a raised lantern with
// glazing bars under a small roof of its own, on a flat or a sloped roof, and a
// strip of glass set in the roof, an opening with a frame of glazing bars that
// lies over it. The sides of a lantern stand to print, in one piece; what sits
// over a slope prints upside down, a frame of bars lies flat.
import { painted } from './building-texture.ts';
import { pick, num, type Field } from './extra-fields.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { O, X, Y, Z, half, rect } from './plain-shapes.ts';
import { clean, largest } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import { highest, steepUnder, underRoof } from './towers.ts';
import { mm, type WallPlace } from './wall-room.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const upTo = (n: number, from = 1): [string, string][] => Array.from({ length: n - from + 1 }, (_, i): [string, string] => [String(i + from), String(i + from)]);
export const LANTERN_FIELDS: readonly Field[] = [
  num('x', 'Its middle from the left', 90, 0, 1500), num('y', 'Its middle from the front', 60, 0, 1500), pick('along', 'Runs', 'width', ['width', 'Left to right'], ['depth', 'Front to back']),
  num('length', 'Length', 80, 16, 180), num('width', 'Width', 30, 10, 130), num('height', 'Height of the glass', 16, 5, 90), pick('panes', 'Panes along it', '7', ...upTo(20, 2)),
  pick('roof', 'Its own roof', 'hip', ['hip', 'Sloped on four sides'], ['gable', 'Two slopes'], ['glass', 'Glass, two slopes'], ['flat', 'Flat']),
];
export const GLASS_ROOF_FIELDS: readonly Field[] = [
  pick('sides', 'Glass', 'one', ['one', 'In one slope'], ['both', 'In both slopes']), num('x', 'Its middle from the left', 90, 0, 1500), num('y', 'Its middle from the front', 30, 0, 1500),
  num('width', 'Width, left to right', 80, 8, 600), num('depth', 'Depth on the plan, front to back', 26, 8, 600), pick('panes', 'Panes side by side', '6', ...upTo(30)), pick('rows', 'Panes up the slope', '2', ...upTo(8)),
];
export interface LanternSettings { x: number; y: number; along: string; length: number; width: number; height: number; panes: string; roof: string }
export interface GlassSettings { sides: string; x: number; y: number; width: number; depth: number; panes: string; rows: string }

export function lanternPlan(e: LanternSettings, P: WallPlace, name = 'Roof lantern') {
  const k = detailScale(), top = P.levels.at(-1)!, across = e.along === 'depth', L = e.length, w = e.width, over = 1.8 * k, out = 0.9 * k, up = (v: number) => mm(Math.ceil(v * 10) / 10), down = (v: number) => mm(Math.floor(v * 10) / 10);
  if (!P.plain) throw Error(name + ' stands on a flat, sloped, two-sided, hip, gambrel or mansard roof: choose another roof.');
  if (w > L + 0.01) throw Error(name + ' is wider than it is long: make it at most ' + down(L) + ' mm wide, or let it run the other way.');
  const [hx, hy] = (across ? [w / 2, L / 2] : [L / 2, w / 2]).map((v) => v + over), m = (P.rail ? 6 : 1.5) * k;
  for (const [v, h, long, from] of [[e.x, hx, top.width, 'left'], [e.y, hy, top.depth, 'front']] as const) if (v < h + m - 0.01 || v > long - h - m + 0.01) throw Error(name + ' stands over the edge of the roof: ' + (2 * (h + m) > long ? 'make it smaller.' : 'its middle at ' + up(h + m) + ' to ' + down(long - h - m) + ' mm from the ' + from + '.'));
  const high = highest(P, [e.x, e.y], hx - over + out, hy - over + out);
  steepUnder(P, [[e.x - hx, e.y - hy], [e.x + hx, e.y - hy], [e.x + hx, e.y + hy], [e.x - hx, e.y + hy]], name);
  const z0 = P.flat ? top.eave + P.roof : high + 2.4 * k, wall = Math.max(1.6, 2.2 * k), post = Math.max(2, 2.6 * k), bar = Math.max(1, 1.2 * k), kerb = 3.2 * k, rail = Math.max(1.6, 2.2 * k), n = Number(e.panes), pane = (L - 2 * post - (n - 1) * bar) / n;
  if (pane < 1.6) throw Error(name + ' has no room for so many panes: at most ' + Math.floor((L - 2 * post + bar) / (1.6 + bar)) + '.');
  // Their heads drawn in at 45 degrees to a flat top of a few mm.
  const most = 4 + (e.height * 0.6 * 2) / 1.1;
  if (pane > most) throw Error(name + ' has panes too wide for their height: take at least ' + Math.ceil((L - 2 * post + bar) / (most + bar)) + ', or make the glass higher.');
  const inner = w - 2 * post, m2 = Math.max(1, Math.round((inner + bar) / (pane + bar))), end = (inner - (m2 - 1) * bar) / m2;
  if (inner < 1.6 || end > most) throw Error(name + (inner < 1.6 ? ' is too narrow: at least ' + up(1.6 + 2 * post) + ' mm wide.' : ' is too wide for panes this low: make the glass higher.'));
  const zt = z0 + kerb + e.height + rail, tilt = e.roof === 'glass' ? Math.PI / 6 : (35 * Math.PI) / 180, long = L + 2 * over;
  if (long > 184) throw Error(name + ' is too long for the plate: at most ' + down(184 - 2 * over) + ' mm.');
  return { k, e, across, L, w, over, out, z0, zt, wall, post, bar, kerb, rail, n, pane, m2, end, tilt, hx, hy, high, flat: P.flat, eave: top.eave, planes: P.planes, roofThick: P.roof, topAt: [top.ox, top.oy] as Vec2, origin: [top.ox + e.x, top.oy + e.y] as Vec2 };
}
export type LanternPlan = ReturnType<typeof lanternPlan>;
/** A row of panes from -at: each with its head drawn in. */
const paneRings = (n: number, wide: number, bar: number, z0: number, z1: number): Ring[] => Array.from({ length: n }, (_, j) => {
  const a = -(n * wide + (n - 1) * bar) / 2 + j * (wide + bar), c = Math.max(0.28 * wide, (wide - 4) / 2);
  return [[a, z0], [a + wide, z0], [a + wide, z1 - c * 1.1], [a + wide - c, z1], [a + c, z1], [a, z1 - c * 1.1]];
});
/** The parts of a lantern, its long side along x round 0, 0; `others`: what of the building may stand up under it. */
export function lanternItems(p: LanternPlan, others: readonly Manifold[] = []): PlainPart[] {
  const { L, w, k, z0, zt, over, out, wall, e } = p, h = w / 2, rise = Math.tan(p.tilt), list: PlainPart[] = [], glass = e.roof === 'glass';
  const boxed = (T: Tools, by: number, a: number, b: number) => T.box(-L / 2 - by, -h - by, a, L / 2 + by, h + by, b);
  if (!p.flat) list.push({
    id: 'kerb', name: 'Kerb', role: 'frame', pose: 'down', apart: [0, 0, 14],
    make: (T) => {
      const turnBack = (s: Manifold) => { const at = T.own(s.translate([-p.origin[0], -p.origin[1], 0])); return p.across ? T.own(at.rotate([0, 0, -90])) : at; };
      return largest(T, T.minus(boxed(T, out, p.eave, z0), turnBack(underRoof(T, p.planes, p.eave, p.roofThick, p.topAt)), ...others.flatMap((o) => [o, T.own(o.translate([0, 0, 0.05]))]).map(turnBack)));
    },
  });
  list.push({
    id: 'sides', name: 'Glazed sides', role: 'frame', pose: 'up', apart: [0, 0, 26],
    make: (T) => {
      const s0 = z0 + p.kerb, s1 = zt - p.rail, bits = [boxed(T, 0, z0, zt), T.box(-L / 2 - out, -h - out, z0, L / 2 + out, h + out, z0 + p.kerb * 0.6)];
      // Its ends go up into the gables under a roof of glass.
      if (glass) bits.push(T.sweep([[-h, zt - 0.01], [h, zt - 0.01], [h, zt], [0, zt + h * rise - 0.05], [-h, zt]], Y, Z, O, X, -L / 2, L / 2));
      return clean(T, T.minus(T.union(...bits), T.box(-L / 2 + wall, -h + wall, z0 - 1, L / 2 - wall, h - wall, zt + h + 1), ...paneRings(p.n, p.pane, p.bar, s0, s1).map((r) => T.sweep(r, X, Z, O, Y, -h - 9, h + 9)), ...paneRings(p.m2, p.end, p.bar, s0, s1).map((r) => T.sweep(r, Y, Z, O, X, -L / 2 - 9, L / 2 + 9))));
    },
  });
  if (glass) {
    const slope = (h + over) / Math.cos(p.tilt), deep = Math.max(1.4, 1.6 * k), b = Math.max(1.6, 2 * k), len = L + 2 * over;
    for (const side of [1, -1]) {
      const n: Vec3 = [0, -side * Math.sin(p.tilt), Math.cos(p.tilt)];
      list.push({
        id: 'glass-' + (side > 0 ? 1 : 2), name: 'Glass roof, ' + (side > 0 ? 'one' : 'other') + ' slope', role: 'frame', pose: n, apart: [0, -side * 12, 44],
        make: (T) => {
          // Drawn flat, u along it, v up the slope from its eave.
          const cells = p.n, pitch = (len - 2 * b + p.bar) / cells, holes = Array.from({ length: cells }, (_, j) => [0, 1].map((q) => { const v0 = b + (q * (slope - 2 * b + p.bar)) / 2, v1 = b + ((q + 1) * (slope - 2 * b + p.bar)) / 2 - p.bar; return rect(-len / 2 + b + j * pitch, v0, -len / 2 + b + (j + 1) * pitch - p.bar, v1); })).flat();
          const cs = T.own(T.poly(rect(-len / 2, 0, len / 2, slope)).subtract(T.own(T.wasm.CrossSection.union(holes.map(T.poly))))), edge: Vec3 = [0, -side * (h + over), zt - over * rise];
          const s = T.sweep(cs, [side, 0, 0], [0, side * Math.cos(p.tilt), Math.sin(p.tilt)], edge, n, 0.03, deep);
          return clean(T, T.own(s.trimByPlane([0, -side, 0], 0.05)));
        },
      });
    }
    return list;
  }
  list.push({
    id: 'roof', name: 'Small roof', role: 'roof', pose: 'up', apart: [0, 0, 44],
    make: (T) => {
      const a = L / 2 + over, b = h + over, edge = Math.max(0.8, 1 * k), up = (by: number): Manifold => {
        if (e.roof === 'flat') return T.box(-a, -b, zt, a, b, zt + 2 * k + by);
        const z = zt + edge + by, top = z + b * rise, d = e.roof === 'hip' ? b : 0;
        return T.own(T.wasm.Manifold.hull([[-a, -b, zt], [a, -b, zt], [a, b, zt], [-a, b, zt], [-a, -b, z], [a, -b, z], [a, b, z], [-a, b, z], [-a + d, 0, top], [a - d, 0, top]]));
      };
      const bits = [up(0), painted(T.own, T.box(-a - 0.5 * k, -b - 0.5 * k, zt, a + 0.5 * k, b + 0.5 * k, zt + edge * 0.8), 'trim')];
      if (e.roof === 'flat') bits.push(T.box(-a + 2 * k, -b + 2 * k, zt, a - 2 * k, b - 2 * k, zt + 3 * k));
      else {
        // Seams down the two long slopes, a roll along the ridge.
        const seam = Math.max(0.9, 0.9 * k), room = a - (e.roof === 'hip' ? b : seam / 2), n = Math.max(1, Math.round((2 * room) / (8 * k))), long = room - (e.roof === 'hip' ? 0 : 0.1);
        bits.push(T.own(up(0.7 * k).intersect(T.union(...Array.from({ length: n + 1 }, (_, j) => { const x = -long + (j * 2 * long) / n; return T.box(x - seam / 2, -b, zt, x + seam / 2, b, zt + 99 * k); })))));
        bits.push(T.sweep([[-1.3 * k, 0], [1.3 * k, 0], [0.9 * k, 1.7 * k], [-0.9 * k, 1.7 * k]].map(([y, z]): Vec2 => [y, zt + edge + b * rise - 1 * k + z]), Y, Z, O, X, -room, room));
      }
      return clean(T, T.union(...bits));
    },
  });
  return list;
}
export const placeLantern = (T: Tools, p: LanternPlan, s: Manifold) => T.own((p.across ? T.own(s.rotate([0, 0, 90])) : s).translate([p.origin[0], p.origin[1], 0]));

type Plane = WallPlace['planes'][number];
/** The slope over a point of the top storey: the lowest there; none on a flat roof. */
const planeAt = (P: WallPlace, x: number, y: number): Plane | null => P.panelAt(x, y);
/** The openings of a strip of glass, as rooflights of that size: one, or one in the slope across from it too. */
export function glassLights(e: GlassSettings, P: Pick<WallPlace, 'levels' | 'panelAt'>): { x: number; y: number; width: number; depth: number }[] {
  const top = P.levels.at(-1)!, one = { x: e.x, y: e.y, width: e.width, depth: e.depth }, dir = P.panelAt(e.x, e.y)?.dir ?? [0, 1];
  return e.sides === 'both' ? [one, dir[0] ? { ...one, x: top.width - e.x } : { ...one, y: top.depth - e.y }] : [one];
}
export function glassPlan(e: GlassSettings, P: WallPlace, name = 'Glass roof') {
  const k = detailScale(), top = P.levels.at(-1)!, f = Math.max(1, P.light.frame), bar = Math.max(1, 1.2 * k), n = Number(e.panes), rows = Number(e.rows), lights = glassLights(e, P), [one, two] = lights.map((l) => P.panelAt(l.x, l.y));
  if (e.sides === 'both' && (!one || !two || one.dir[0] * two.dir[0] + one.dir[1] * two.dir[1] > -0.5)) throw Error(name + ' has two slopes only on a roof that slopes both ways, like a two-sided or a hip roof: choose one slope.');
  const strips = lights.map((l, i) => {
    const plane = planeAt(P, l.x, l.y), dir = plane?.dir ?? ([0, 1] as Vec2), t = plane?.t ?? 0, s0 = plane?.s0 ?? 0, len = Math.hypot(1, t), S: Vec3 = [dir[0] / len, dir[1] / len, t / len], N: Vec3 = [(-t * dir[0]) / len, (-t * dir[1]) / len, 1 / len], U: Vec3 = [dir[1], -dir[0], 0];
    const long = dir[0] ? l.depth : l.width, deep = (dir[0] ? l.width : l.depth) * len, u = l.x * U[0] + l.y * U[1], v = (l.x * dir[0] + l.y * dir[1] - s0) * len;
    // In pieces that fit the plate, cut down the middle of a bar twice as wide.
    const pieces = Math.ceil((long + 2 * f) / 184), cuts = Array.from({ length: pieces - 1 }, (_, j) => Math.round(((j + 1) * n) / pieces)), pane = (long - (n - 1 + cuts.length) * bar) / n, left = Array.from({ length: n }, (_, c) => -long / 2 + c * (pane + bar) + bar * cuts.filter((q) => q <= c).length), tall = (deep - (rows - 1) * bar) / rows;
    if (!i && (pane < 1.6 || tall < 1.6)) throw Error(name + ' has no room for so many panes: at most ' + Math.max(1, Math.floor(((pane < 1.6 ? long : deep) + bar) / (1.6 + bar))) + (pane < 1.6 ? ' side by side.' : ' up the slope.'));
    if (deep + 2 * f > 184) throw Error(name + ' is too long up the slope for the plate: at most ' + mm(Math.floor((184 - 2 * f) / len)) + ' mm on the plan.');
    const at = [-long / 2 - f, ...cuts.map((c) => (left[c] ?? NaN) - bar), long / 2 + f];
    if (at.some((q, j) => j && !(q - at[j - 1] <= 185 && q - at[j - 1] >= 3))) throw Error(name + ' is cut at its bars to fit the plate: take more panes, or make it shorter.');
    return { u, v, long, deep, pane, tall, left, U, S, N, origin: [top.ox + dir[0] * s0, top.oy + dir[1] * s0, top.eave] as Vec3, at };
  });
  return { k, e, n, rows, bar, f, base: P.roof + P.light.up + 0.05, strips, lights };
}
export type GlassPlan = ReturnType<typeof glassPlan>;
/** The frames of glazing bars, each where it lies on the roof. */
export function glassItems(p: GlassPlan): PlainPart[] {
  const { k, f, bar, n, rows, base } = p, deep = Math.max(1.4, 1.7 * k), up = Math.max(0.5, 0.8 * k), many = p.strips.length > 1;
  return p.strips.flatMap((s, i) => s.at.slice(1).map((_, j): PlainPart => {
    const cuts = s.at.slice(1).map((q, m): Vec2 => [s.at[m], q]), piece = half(cuts, j);
    return {
      id: 'glass' + (many ? '-' + (i + 1) : '') + piece.id, name: 'Glazing bars' + (many ? (i ? ', other slope' : ', one slope') : '') + (piece.name && ',' + piece.name), role: 'frame', pose: s.N.map((q) => (Math.abs(q) < 1e-9 ? 0 : q)) as Vec3, apart: [(j - (cuts.length - 1) / 2) * 8, 0, 60],
      make: (T) => {
        const a = s.long / 2, b = s.deep / 2, holes = Array.from({ length: n }, (_, c) => Array.from({ length: rows }, (_, r) => { const x = s.left[c], y = -b + r * (s.tall + bar); return rect(x, y, x + s.pane, y + s.tall); })).flat();
        const sheet = T.own(T.poly(rect(-a - f, -b - f, a + f, b + f)).subtract(T.own(T.wasm.CrossSection.union(holes.map(T.poly))))), ribs = T.own(T.wasm.CrossSection.union([T.own(T.poly(rect(-a - f, -b - f, a + f, b + f)).subtract(T.poly(rect(-a, -b, a, b)))), ...Array.from({ length: n - 1 }, (_, c) => { return T.poly(rect(s.left[c] + s.pane, -b - f, s.left[c + 1], b + f)); })]));
        const o = s.origin.map((q, m) => q + s.U[m] * s.u + s.S[m] * s.v) as Vec3, [c0, c1] = cuts[j], room = T.poly(rect(c0 + (j ? 0.04 : -1), -b - f - 1, c1 - (j < cuts.length - 1 ? 0.04 : -1), b + f + 1));
        const lay = (cs: ReturnType<Tools['poly']>, w0: number, w1: number) => T.sweep(T.own(cs.intersect(room)), s.U, s.S, o, s.N, base + w0, base + w1);
        return clean(T, T.union(lay(sheet, 0, deep), lay(ribs, deep - 0.02, deep + up)));
      },
    };
  }));
}
