// A large curved roof over a grandstand: ribs that rise from the table behind
// it and reach out over every row, without a post in front of anyone, and a
// skin on them that curves up from the back and over to the front. The ribs
// print flat, in lengths that overlap where they are long; the skin stands on
// its end, so that its curve is smooth. Round a bend a rib stands at every
// joint between two sections, a straight piece of skin from one to the next.
import { painted } from './building-texture.ts';
import { frontWall, standDepth, standHeight, STAND, type Grandstand } from './grandstand.ts';
import { standFacets } from './bent-stand.ts';
import { detailScale } from './thickness.ts';
import type { BendCurve } from './facets.ts';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { Tools } from './plain-kind.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const COVERS = Object.freeze([['none', 'None'], ['arc', 'A curve over the rows'], ['wing', 'A wing that rises to the front'], ['wave', 'A wave']] as const);
export interface StandCover {
  cover: (typeof COVERS)[number][0];
  /** How far it rises over the back wall, reaches out past the first row, and its ribs at most apart. */
  coverHigh: number; coverOut: number; coverBay: number;
}
export const STAND_COVER = Object.freeze({ cover: 'none', coverHigh: 58, coverOut: 12, coverBay: 60 } as const);
export const STAND_COVER_LIMITS = Object.freeze({ coverHigh: [20, 160], coverOut: [0, 80], coverBay: [20, 170] } as const);

const N = 56;
const curved = (g: Grandstand) => g as Grandstand & { curve: BendCurve };
function sizes(g: Grandstand) {
  const k = detailScale(), D = g.upperTier ? standDepth(g) + standDepth({ ...g, rows: g.upperTier }) : standDepth(g), H = standHeight(g), rib = Math.max(2.4, 3 * k), F = g.curve ? standFacets(curved(g)) : null;
  // Clear of the back wall, of its corners round a bend, of a railing along it, and at a small scale of the tabs that come through it a little.
  const yi = D + 0.3 + Math.max(g.railings ? STAND.rail.bar + 0.1 : 0, (STAND.tab[0] - STAND.shell) / 2) + (F ? Math.abs(F.dip(rib / 2)) : 0), w = Math.max(4, 7 * k), yo = yi + w, h = g.coverHigh, out = g.coverOut, lift = H + (g.railings ? STAND.rail.height : 0) + 2 * k;
  const P: Vec2[] = g.cover === 'wing' ? [[yo, lift], [yo, H + h * 0.72], [D * 0.5, H + h * 0.5], [-out, H + h]] : g.cover === 'wave' ? [[yo, lift], [yo, H + h * 1.3], [D * 0.3, H + h * 0.4], [-out, H + h]] : [[yo, lift], [yo, H + h * 1.25], [D * 0.35, H + h * 1.2], [-out, H + h * 0.72]];
  const at = (t: number): Vec2 => { const s = 1 - t, b = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; return [P.reduce((q, p, i) => q + p[0] * b[i], 0), P.reduce((q, p, i) => q + p[1] * b[i], 0)]; };
  const line = Array.from({ length: N + 1 }, (_, i) => at(i / N)), normal = line.map((_, i): Vec2 => { const a = line[Math.max(0, i - 1)], b = line[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return i ? [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] : [1, 0]; });
  const tip = Math.max(2.4, w * 0.36), deep = (i: number) => w + (tip - w) * (i / N) ** 0.8, slack = 0.2 + (F ? Math.tan(F.half) * rib * 0.6 : 0), skin = Math.max(1.4, 1.7 * k), lip = Math.max(1.4, 1.6 * k), front = line[N], edge = 5 * k;
  const off = (i: number, d: number): Vec2 => [line[i][0] + normal[i][0] * d, line[i][1] + normal[i][1] * d], top = Math.max(...line.map((_, i) => off(i, skin + 0.6)[1]));
  return { k, D, H, F, rib, yi, yo, w, line, normal, off, deep, slack, skin, lip, front, edge, top, out, lap: 8 * k + 2 };
}
type Sizes = ReturnType<typeof sizes>;
/** The front edge of the roof: its face, its foot and its top. */
export const coverEdge = (g: Grandstand) => { const s = sizes(g); return { y: -s.out - s.lip, z0: s.front[1] - s.edge, z1: s.front[1] + s.skin }; };
/** How far it reaches out past the front and the back of the stand, the feet of its ribs too. */
export const coverReach = (g: Grandstand): Vec2 => { const s = sizes(g); return [s.out + s.lip, s.yo + Math.max(s.skin + 0.7, 3 * s.k + (s.F ? 0.1 + 2 * Math.tan(s.F.half) * (s.rib + 0.6) : 0)) - s.D]; };

/** The lengths a rib comes in. */
const ribPieces = (s: Sizes): ('whole' | 'post' | 'arm')[] => (s.top <= 186 ? ['whole'] : ['post', 'arm']);
export function checkCover(g: Grandstand) {
  if (!COVERS.some(([id]) => id === g.cover)) throw Error('Choose the large curved roof from the list.');
  if (g.cover === 'none') return;
  if (g.roof === 'canopy') throw Error('The stand has a canopy on posts already: choose None, open to the sky for Roof, or no large curved roof.');
  if (g.build === 'frames') throw Error('A large curved roof needs the back wall of a stepped shell: choose that for the stand, or no curved roof.');
  const s = sizes(g), { k } = s, up = (v: number) => Math.ceil(v);
  if (s.F && s.F.least(-s.out - s.lip, s.yo + s.skin) < 14 * k) throw Error('This bend is too tight for the large curved roof: give it a larger radius, or let the roof reach out less.');
  // Over the back railing it curves up and in, never down onto it.
  const onRail = (high: number) => { const q = sizes({ ...g, coverHigh: high }), top = q.H + STAND.rail.height + 0.3; return q.line.some((_, n) => { const [y, z] = q.off(n, -q.deep(n)); return y < q.yi - 0.15 && y > q.D - 1 && z < top; }); };
  if (g.railings && onRail(g.coverHigh)) {
    let need = Math.ceil(g.coverHigh);
    while (need < 400 && onRail(need)) need++;
    throw Error('The large curved roof comes down on the back railing: let it rise at least ' + need + ' mm, or take the railings off.');
  }
  // Room for the people under it: over the last row, and a catch fence in front.
  s.line.forEach((_, i) => {
    const [y, z] = s.off(i, -s.deep(i) - s.slack);
    if (y > s.D - 1) return;
    if (z < s.H + 1.5 * k) throw Error('The large curved roof comes down on the back wall: let it rise at least ' + up(g.coverHigh + s.H + 1.5 * k - z + 4 * k) + ' mm.');
    if (y < STAND.shell && g.fence !== 'none' && z < g.raised + frontWall(g) + g.fenceHeight + 2) throw Error('The catch fence reaches up into the large curved roof: make the fence lower, or let the roof rise higher.');
  });
  const long = s.yo + s.skin + 0.6 + s.out + s.lip;
  if (long > 189) throw Error('The large curved roof would be ' + up(long) + ' mm from back to front: at most 189 mm. Take fewer or shallower rows, or let it reach out less.');
  if (s.F) {
    // Standing on its slanting end, a piece leans a little: how far it reaches over the plate.
    const F = s.F, ys = [-s.out - s.lip, s.yo + s.skin + 0.6], reach = [-1, 1].map((q) => { const v = ys.flatMap((y) => [-1, 1].map((m) => ((m * F.width(y)) / 2) * q * Math.sin(F.half) + y * Math.cos(F.half))); return Math.max(...v) - Math.min(...v); });
    if (Math.max(...reach) > 189.5) throw Error('The pieces of the large curved roof would not fit the plate on this bend: take fewer or shallower rows, let it reach out less, or make the longest section shorter.');
  }
  if (ribPieces(s).length > 1) {
    if (s.H > 186) throw Error('The stand is too high for the ribs of a large curved roof: at most 186 mm to the top of its back wall.');
    if (s.H < s.lap + 6 * k) throw Error('The stand is too low to join the ribs of so large a roof: let it rise less, or make the stand higher.');
  }
  if (s.top - s.H + s.lap > 186) throw Error('The ribs of the large curved roof would not fit the plate: let it rise less.');
  if (s.F && Math.max(s.F.width(s.yo + s.skin), s.F.width(-s.out - s.lip)) > 188) throw Error('The pieces of the large curved roof would not fit the plate: make the longest section shorter.');
}

/** A solid of the rib from x to x: all of it, cut to its pieces after. */
function rib(T: Tools, s: Sizes, what: string, x: number): Manifold {
  const quads: Ring[] = [[[s.yi, 0], [s.yo - s.slack, 0], [s.yo - s.slack, s.line[0][1] + 0.1], [s.yi, s.line[0][1] + 0.1]], [[s.yi, 0], [s.yo + 3 * s.k, 0], [s.yo + 3 * s.k, 1.6 * s.k], [s.yi, 1.6 * s.k]]];
  for (let i = 0; i < N; i++) {
    // In triangles: where the curve turns sharply a piece of it folds over itself.
    const a = s.off(i, -s.slack), b = s.off(i + 1, -s.slack), c = s.off(i + 1, -s.deep(i + 1)), d = s.off(i, -s.deep(i));
    quads.push([a, b, c], [a, c, d]);
  }
  const cs = T.own(T.own(T.wasm.CrossSection.union(quads.map((r) => T.poly(area(r) < 0 ? [...r].reverse() : r)))).intersect(T.poly([[-s.out + 0.25, -1], [1e3, -1], [1e3, 1e3], [-s.out + 0.25, 1e3]]))), h = s.rib / 2, run = (x0: number, x1: number) => T.sweep(cs, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x + x0, x + x1);
  if (what === 'whole') return run(-h, h);
  const zj = s.H - s.lap, big = 1e3;
  // Its own reach, and at an overlap one half of its thickness: the arm the right half, what it joins the left.
  const box = (y0: number, z0: number, y1: number, z1: number, x0 = -h, x1 = h) => T.box(x + x0, y0, z0, x + x1, y1, z1);
  const room = what === 'post' ? [box(-big, -1, big, zj), box(-big, zj - 0.01, big, s.H - 0.05, -h, -0.05)] : [box(-big, zj + 0.05, big, s.H + 0.01, 0.05, h), box(-big, s.H, big, big)];
  return T.own(run(-h, h).intersect(T.union(...room)));
}
const area = (r: Ring) => r.reduce((n, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return n + x * v - u * y; }, 0);
/** The skin from x to x: its curve, raised seams along it and the board at its front edge. */
function skin(T: Tools, s: Sizes, x0: number, x1: number): Manifold {
  const run = (rings: Ring[]) => T.sweep(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(area(r) < 0 ? [...r].reverse() : r)))), [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0, x1), quads = (a: number, b: number, d0: number, d1: number) => Array.from({ length: b - a }, (_, j): Ring => [s.off(a + j, d0), s.off(a + j + 1, d0), s.off(a + j + 1, d1), s.off(a + j, d1)]);
  const [y, z] = s.front, seams: Ring[] = [];
  let run0 = 0;
  for (let i = 1; i < N - 2; i++) { run0 += Math.hypot(s.line[i][0] - s.line[i - 1][0], s.line[i][1] - s.line[i - 1][1]); if (run0 > 11 * s.k + 1) { run0 = 0; const w = 0.45, [a, b] = s.off(i, 0), [n, m] = s.normal[i], t: Vec2 = [-m, n], p = (u: number, v: number): Vec2 => [a + t[0] * u + n * v, b + t[1] * u + m * v]; seams.push([p(-w, s.skin - 0.2), p(w, s.skin - 0.2), p(w, s.skin + 0.5), p(-w, s.skin + 0.5)]); } }
  const body = run([...quads(0, N, 0, s.skin), ...seams]), join = Math.max(0.2, s.normal[N][0] * s.skin + 0.4), lip = run([[[y - 0.1, z - 0.1], [y + join, z - 0.1], [y + join, z + s.skin], [y - 0.1, z + s.skin]], [[y - s.lip, z - s.edge], [y, z - s.edge], [y, z + s.skin], [y - s.lip, z + s.skin]]]);
  return T.union(body, painted(T.own, lip, 'door'));
}

/** Where its ribs stand along a straight stand, and the pieces of its skin between them. */
function bays(g: Grandstand, s: Sizes): { ribs: number[]; skins: Vec2[] } {
  const a = Math.max(s.rib / 2 + 0.5, 5 * s.k), long = g.length - 2 * a, n = Math.max(1, Math.ceil(long / g.coverBay - 1e-9)), ribs = Array.from({ length: n + 1 }, (_, i) => a + (i * long) / n), skins: Vec2[] = [];
  let from = 0;
  while (from < g.length - 0.01) {
    // To the last rib within the plate; all the rest once that fits.
    const ends = [...ribs.slice(1, -1).filter((v) => v > from + 1 && v - from <= 186), ...(g.length - from <= 186 ? [g.length] : [])], left = Math.ceil((g.length - from) / 186 - 1e-9), want = from + (g.length - from) / left, to = ends.length ? ends.reduce((m, v) => (Math.abs(v - want) < Math.abs(m - want) ? v : m)) : Math.min(g.length, from + 186);
    skins.push([from, to]); from = to;
  }
  return { ribs, skins };
}
const NAMES = { whole: '', post: ', foot', arm: ', arm' };
export const coverLayout = (g: Grandstand): KitPartInfo[] => {
  if (g.cover === 'none') return [];
  const s = sizes(g), pieces = ribPieces(s), n = s.F ? s.F.n + 1 : bays(g, s).ribs.length, m = s.F ? s.F.n : bays(g, s).skins.length;
  return [...Array.from({ length: n }, (_, i) => pieces.map((p): KitPartInfo => ({ id: 'bigrib-' + (i + 1) + (p === 'whole' ? '' : '-' + p), name: 'Roof rib ' + (i + 1) + NAMES[p], role: 'frame' }))).flat(), ...Array.from({ length: m }, (_, i): KitPartInfo => ({ id: 'bigroof-' + (i + 1), name: 'Curved roof' + (m > 1 ? ' ' + (i + 1) + ' of ' + m : ''), role: 'roof' }))];
};
type Piece = Omit<KitPart, 'id' | 'name' | 'role'>;
export function buildCover(T: Tools, g: Grandstand): Piece[] {
  if (g.cover === 'none') return [];
  const s = sizes(g), F = s.F, pieces = ribPieces(s), out: Piece[] = [], face = (p: string): Vec3 => [p === 'arm' ? -1 : 1, 0, 0];
  if (!F) {
    const { ribs, skins } = bays(g, s);
    ribs.forEach((x) => pieces.forEach((p) => out.push({ solid: rib(T, s, p, x), outward: face(p), apart: [0, p === 'post' ? 20 : 10, p === 'post' ? 0 : 26] })));
    skins.forEach(([a, b], i) => out.push({ solid: skin(T, s, a + (i ? 0.05 : 0), b - (i < skins.length - 1 ? 0.05 : 0)), outward: [1, 0, 0], apart: [(i - (skins.length - 1) / 2) * 10, 6, 60] }));
    return out;
  }
  for (let j = 0; j <= F.n; j++) {
    // At an end wholly within the last section.
    const x = j === 0 ? s.rib / 2 + 0.6 : j === F.n ? -s.rib / 2 - 0.6 : 0;
    for (const p of pieces) { const m = rib(T, s, p, x), dip = x ? F.dip(Math.abs(x)) : 0; out.push(F.jointPart(T.own, { solid: dip ? T.own(m.translate([0, dip, 0])) : m, outward: face(p), apart: [0, p === 'post' ? 20 : 10, p === 'post' ? 0 : 26] }, j)); }
  }
  for (let k = 0; k < F.n; k++) {
    const M = F.beyond(-s.out - s.lip, s.yo + s.skin + 1), whole = skin(T, s, -M, M), [n0, d0] = F.leftPlane(0.05), [n1, d1] = F.rightPlane(0.05), cut = T.own(T.own(whole.trimByPlane(n0, d0)).trimByPlane(n1, d1));
    out.push({ solid: F.onSection(T.own, cut, k), ...F.standing(k), apart: [0, 6, 60] });
  }
  return out;
}
export const coverSteps = (g: Grandstand) => (g.cover === 'none' ? [] : [
  'Large curved roof: ' + (ribPieces(sizes(g)).length > 1 ? 'glue the lengths of each rib together at their overlaps, flat on a table. ' : '') + 'Stand the ribs against the back of the stand, ' + (g.curve ? 'one at every joint and one at each end' : 'evenly along it') + ', and glue them there.',
  'Lay the curved roof on the ribs, its pieces end to end over a rib, and glue it. Print these pieces standing on their end with a brim.',
]);
