// A conveyor bridge, a kit made of settings: a belt on rollers between two
// girders, level or climbing, open, under hoods or in a gallery of ribbed sheets
// with windows; on trestles, with a hopper at its foot, a chute at its head and
// a walkway beside it. Everything on the slope is drawn lying level, u along the
// belt and w up from the foot of its girders, and then turned. Frames, girders,
// walls and ends print on their backs, the rest as it lies.
import { WEAR_LIMITS } from './building-texture.ts';
import { barRing } from './lattice.ts';
import { LETTERING, checkText, fitHeight, textWidth } from './lettering.ts';
import { plainKind, type PlainPart, type Pose, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, board, half, halves, rect, thick } from './plain-shapes.ts';
import { RAILING_STYLES, railingPanel, type RailingStyle } from './railing-panel.ts';
import { FRAMES, circle, girder, trestle } from './steel-kinds.ts';
import { accent, chances, coat, gusset, rivet, section, sheet, steelSheet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Conveyor = { kind: string; length: number; low: number; high: number; width: number; cover: string; windows: boolean; trestles: string; trestleCount: number; girders: string; walkway: boolean; railing: string; foot: string; head: string; load: string; text: string; wear: number };
const TITLE = 'Conveyor bridge';
/** The steepest a belt climbs, in degrees. */
const STEEPEST = 30;
const LOADS: Record<string, Paint> = { coal: 'iron', gravel: 'lagging', sand: 'yellow' };

function plan(t: Conveyor) {
  const k = detailScale(), W = t.width, f = thick(4, 2.4), R = rivet(), tan = (t.high - t.low) / t.length, a = Math.atan(tan), sin = Math.sin(a), cos = Math.cos(a), Ls = t.length / cos;
  const bed = thick(2.4, 1.6), belt = thick(1.4, 1), hb = W / 2 - 1.2 * k, fb = hb * 0.62, lip = (hb - fb) * 1.05, wb = bed + 2.2 * k;
  const g = Math.max(13 * k, wb + lip + belt + 3 * k), sheets = t.cover === 'gallery', high = sheets ? 21 * k : 0, tw = thick(2, 1.4), over = 1.8 * k;
  const rise = sheets ? (W + 2 * f) * 0.26 : t.cover === 'hoods' ? W * 0.42 : 0, top = g + high + rise + (rise ? 1.8 * k : 0);
  const zu = (x: number) => t.low + x * tan;
  // The hopper over its foot: how long at the top, its mouth, its frames beside the girders.
  const ff = thick(3.4, 2.2), side = f + 0.4, hop = t.foot === 'hopper' ? hopper() : null;
  function hopper() {
    const long = 40 * k, x0 = -4 * k, x1 = x0 + long, xm = (x0 + x1) / 2, mouth: Vec2 = [10 * k, fb * 2], wide = W + 2 * side - 0.4, run = Math.max((long - 2 * k - mouth[0]) / 2, (wide - mouth[1]) / 2), hh = Math.max(14 * k, run * 1.1) + 4 * k, zb = zu(xm + mouth[0] / 2) + (g + 1 * k) / cos, rim = Math.min(2 * k, thick(2, 1.4));
    return { x0, x1, xm, mouth, wide, hh, zb, rim, zr: zb + hh - rim };
  }
  const end = hop ? hop.x1 : 0, from = (w: number) => (hop ? (end + 1.2 * k + w * sin) / cos : 0), u0 = from(top);
  const deep = 19 * k, foot = 4 * k, first = (hop ? end + 1 * k : 0) + deep / 2 + 3 * k, last = t.length - deep / 2 - 3 * k, n = t.trestleCount;
  const at = Array.from({ length: n }, (_, j) => first + (j * (last - first)) / (n - 1));
  const drum = Math.min(5 * k, (wb + belt) / 2 + 1 * k), walk = 16 * k, deck = thick(2, 1.4), ww = Math.min(g - 2 * k, 10 * k), rail = 18 * k, w0 = from(ww + rail) + 1 * k, lad = 11 * k;
  const drop = Math.min(16 * k, t.high * 0.5), out = 14 * k;
  return { k, W, f, R, tan, a, sin, cos, Ls, bed, belt, hb, fb, lip, wb, g, sheets, high, tw, over, rise, top, zu, ff, side, hop, u0, deep, foot, at, drum, walk, deck, ww, rail, w0, lad, drop, out, first, last };
}
type Plan = ReturnType<typeof plan>;
/** Where the walkway's ladder stands: along the bridge. */
const ladderAt = (p: Plan): Vec2 => { const x = p.w0 * p.cos - p.ww * p.sin + 0.6 * p.k; return [x, x + p.lad]; };
const padWide = (p: Plan): Vec2 => [-p.f - 3 * p.k, p.W + p.f + 3 * p.k];

export const conveyorBridge = plainKind<Conveyor>({
  kind: 'conveyor',
  title: TITLE,
  hint: 'A belt on rollers that carries coal, gravel or sand over the track, level or climbing: under a gallery of ribbed sheets, under hoods or open. It stands on two to five trestles, and the track goes through between them. The two heights are those under the girders, at the left and at the right end. Long parts come in pieces.',
  defaults: { kind: 'conveyor', length: 340, low: 34, high: 118, width: 26, cover: 'gallery', windows: true, trestles: 'cross', trestleCount: 3, girders: 'truss', walkway: true, railing: 'bars', foot: 'hopper', head: 'chute', load: 'coal', text: '', wear: 0 },
  limits: { length: [110, 480], low: [12, 125], high: [12, 125], width: [16, 44], trestleCount: [2, 5], wear: WEAR_LIMITS },
  counts: ['trestleCount'],
  fields: [
    ['length', 'Length'], ['low', 'Height under its left end'], ['high', 'Height under its right end'], ['width', 'Width between the girders'],
    ['cover', 'Over the belt', [['gallery', 'A gallery of ribbed sheets'], ['hoods', 'Round hoods'], ['open', 'Nothing, open rollers']]], ['windows', 'Windows', null, ['cover', 'gallery']],
    ['trestles', 'Trestles', FRAMES], ['trestleCount', 'Number of trestles'], ['girders', 'Girders', [['truss', 'Lattice'], ['beam', 'I-beams']]],
    ['walkway', 'A walkway and a ladder'], ['railing', 'Railing', RAILING_STYLES.map(([id, label]) => [id, label] as const), ['walkway', 'true']],
    ['foot', 'At the left end', [['hopper', 'A hopper over the belt'], ['open', 'Open']]], ['head', 'At the right end', [['chute', 'A chute down'], ['open', 'Open']]],
    ['load', 'On the belt', [['none', 'Nothing'], ['coal', 'Coal'], ['gravel', 'Gravel'], ['sand', 'Sand']]], ['text', 'Name'], ['wear', 'Rust'],
  ],
  check: (t) => {
    checkText(t.text, TITLE);
    if (t.high < t.low - 0.001) throw Error(TITLE + ': it climbs to the right. Make its right end at least as high as its left end, and turn it on the table.');
    const p = plan(t);
    if ((p.a * 180) / Math.PI > STEEPEST + 0.01) throw Error(TITLE + ' climbs too steeply: at most ' + STEEPEST + ' degrees. Make it at least ' + Math.ceil((t.high - t.low) / Math.tan((STEEPEST * Math.PI) / 180)) + ' mm long, or its right end lower.');
    if (p.hop && t.low > 62 * p.k + 0.01) throw Error(TITLE + ': a hopper stands at its foot, so the left end is at most ' + Math.floor(62 * p.k) + ' mm high with one.');
    if ((p.last - p.first) / (t.trestleCount - 1) < p.deep + 16 * p.k) throw Error(TITLE + ' has no room for ' + t.trestleCount + ' trestles: take fewer, or make it longer.');
  },
  footprint: (t) => {
    const p = plan(t), y = Math.max(3 * p.k, p.side + p.ff + 1.5 * p.k - p.f, p.over);
    return [Math.min(-p.top * p.sin - p.over, p.hop ? p.hop.x0 - 3 * p.k : 0) - 1 * p.k, -p.f - (t.walkway ? p.walk + 6 * p.k : y + 1 * p.k), t.length + (t.head === 'chute' ? p.out : p.over) + 1.5 * p.k, p.W + p.f + Math.max(y, 8 * p.k) + 1 * p.k];
  },
  feet: (t) => {
    const p = plan(t), [y0, y1] = padWide(p);
    return [...p.at.map((x) => rect(x - p.deep / 2, y0, x + p.deep / 2, y1)), ...(p.hop ? [rect(p.hop.x0 - 2 * p.k, -p.side - p.ff - 1 * p.k, p.hop.x1 + 2 * p.k, p.W + p.side + p.ff + 1 * p.k)] : []), ...(t.walkway ? [((x) => rect(x[0], -p.f - p.walk - 5 * p.k, x[1], -p.f - p.walk + 1 * p.k))(ladderAt(p))] : [])];
  },
  over: (t) => { const p = plan(t); return p.zu(p.at.at(-2)! + p.deep / 2); },
  underAt: (t, x) => { const p = plan(t); return x > t.length ? (t.head === 'chute' ? t.high - p.drop : t.high) : p.zu(Math.max(0, x)); },
  way: (t) => { const p = plan(t); return (p.at.at(-2)! + p.at.at(-1)!) / 2; },
  parts(t) {
    const p = plan(t), { k, W, f, R, sin, cos, Ls, bed, belt, hb, fb, lip, wb, g, zu, foot, deep } = p, list: PlainPart[] = [], deg = (p.a * 180) / Math.PI, post = thick(4.4, 2.6), edge = thick(1.1, 0.8), slot = 1.4 * k, y0 = -f, y1 = W + f, worn = (seed: number) => ({ wear: t.wear, seed });
    const N: Pose = deg > 1e-6 ? [-sin, 0, cos] : 'up', DOWNHILL: Pose = deg > 1e-6 ? [-cos, 0, -sin] : LEFT, UPHILL: Pose = deg > 1e-6 ? [cos, 0, sin] : RIGHT;
    /** From lying level to the slope. */
    const tilt = (T: Tools, m: Manifold) => T.own((deg ? T.own(m.rotate([0, -deg, 0])) : m).translate([0, 0, t.low]));
    const bolt = (T: Tools, [u, v]: Vec2, a: Vec3, b: Vec3, o: Vec3, dir: Vec3, from: number, to: number) => T.sweep(circle([u, v], R.r * 1.3, 4), a, b, o, dir, from, to);
    const lumps = (T: Tools, at: Vec3[], r: number, seed: number) => { const next = chances(seed); return at.map((c) => T.own(T.own(T.own(T.wasm.Manifold.sphere(r * (0.7 + 0.5 * next()), 6)).rotate([360 * next(), 360 * next(), 0])).translate([c[0] + (next() - 0.5) * r, c[1] + (next() - 0.5) * r * 0.6, c[2]]))); };

    // The trestles: two frames in the slots of a foundation, held apart by braces; where it is low, a pier.
    p.at.forEach((x, j) => {
      const a = x - deep / 2, b = x + deep / 2, n = ' ' + (j + 1), e = 3 * k, c = 1.2 * k, xs = [a + 2 * k, b - 2 * k - f], apart = (j - (p.at.length - 1) / 2) * 16, tops = xs.map((v) => zu(v) - 0.05);
      if (tops[0] - foot < 20 * k) {
        list.push({
          id: 'pier-' + (j + 1), name: 'Pier' + n, role: 'buildingBase', pose: 'up', apart: [apart, 0, -10],
          make: (T) => T.union(T.box(a, y0 - e, 0, b, y1 + e, Math.min(foot, zu(a) - 1 * k)), T.sweep([[a + 2 * k, 0], [b - 2 * k, 0], [b - 2 * k, zu(b - 2 * k) - 0.05], [a + 2 * k, zu(a + 2 * k) - 0.05]], X, Z, O, Y, y0 - 1 * k, y1 + 1 * k)),
        });
        return;
      }
      list.push({
        id: 'pad-' + (j + 1), name: 'Foundation' + n, role: 'buildingBase', pose: 'up', apart: [apart, 0, -10],
        make: (T) => {
          const at = (d: number, z: number): Vec3[] => [[a + d, y0 - e + d, z], [b - d, y0 - e + d, z], [b - d, y1 + e - d, z], [a + d, y1 + e - d, z]];
          return T.minus(T.own(T.wasm.Manifold.hull([...at(0, 0), ...at(0, foot - c), ...at(c, foot)])), ...xs.map((v) => T.box(v - 0.15, y0 - 1.7 * k, foot - slot, v + f + 0.15, y1 + 1.7 * k, foot + 1)));
        },
      });
      xs.forEach((v, i) => list.push({
        id: 'trestle-' + (j + 1) + '-' + (i + 1), name: 'Trestle' + n + ', ' + (i ? 'right' : 'left') + ' frame', role: 'frame', pose: i ? RIGHT : LEFT, apart: [apart + (i ? 6 : -6), 0, 0],
        make: (T) => { const s = sheet(); trestle(s, y0, y1, foot - slot + 0.05, tops[i], t.trestles, post, edge); return steelSheet(T, s, f - R.high - 0.05, Y, Z, [i ? v : v + f, 0, 0], i ? RIGHT : LEFT, worn(j * 2 + i + 1)); },
      }));
      for (const q of [0, 1])
        list.push({
          id: 'tie-' + (j + 1) + '-' + (q + 1), name: 'Trestle' + n + ', ' + (q ? 'back' : 'front') + ' brace', role: 'frame', pose: q ? REAR : FRONT, apart: [apart, q ? 14 : -14, 0],
          make: (T) => {
            const s = sheet(), a0 = xs[0] + f + 0.1, a1 = xs[1] - 0.1, v0 = foot + 0.1, v1 = tops[0] - 0.1, m = thick(2, 1.3), n2 = Math.max(1, Math.round((v1 - v0) / ((a1 - a0) * 1.05))), h = (v1 - v0 - m) / n2;
            s.full.push(rect(a0, v0, a0 + m, v1), rect(a1 - m, v0, a1, v1));
            for (let i = 0; i <= n2; i++) { const v = v0 + m / 2 + i * h; s.full.push(rect(a0, v - m / 2, a1, v + m / 2)); if (i < n2) { const z = i % 2; s.bars.push(barRing([z ? a1 - m / 2 : a0 + m / 2, v], [z ? a0 + m / 2 : a1 - m / 2, v + h], m)); for (const [u, du] of [[a0 + m, 1], [a1 - m, -1]] as const) gusset(s, [u - du * 0.05, v + m / 2 - 0.05], du, 1, (a1 - a0) * 0.24); } }
            return steelSheet(T, s, f * 0.75, X, Z, [0, q ? y1 - f : y0 + f, 0], q ? REAR : FRONT, worn(40 + j * 2 + q));
          },
        });
    });

    // The two girders, cut in different places, brackets for the walkway kept free of rivets.
    const walkTo = Ls - 0.5 * k, walkN = Math.max(2, Math.round((walkTo - p.w0) / (44 * k))), brackets = Array.from({ length: walkN + 1 }, (_, j) => p.w0 + 4 * k + (j * (walkTo - p.w0 - 8 * k)) / walkN), yb = -f - 0.05, yo = yb - p.walk;
    for (const q of [0, 1]) {
      const cuts = halves(0, Ls, q ? 0.44 : 0.56), s = sheet();
      girder(s, 0, Ls, 0.05, g, t.girders === 'truss', cuts.slice(0, -1).map((c) => c[1]), t.walkway && !q ? brackets : []);
      if (t.walkway && !q) s.rivets = s.rivets.filter(([, v]) => Math.abs(v - p.ww + p.deck / 2) > p.deck / 2 + R.r + 0.1);
      cuts.forEach(([a, b], c) => list.push({
        id: 'girder-' + (q + 1) + half(cuts, c).id, name: (q ? 'Back' : 'Front') + ' girder' + half(cuts, c).name, role: 'frame', pose: q ? REAR : FRONT, apart: [c * 8, q ? 20 : -20, 12],
        make: (T) => tilt(T, steelSheet(T, s, f - R.high, X, Z, [0, q ? W : 0, 0], q ? REAR : FRONT, { within: [a, 0, b, g + 1], ...worn(60 + q) })),
      }));
    }

    // The bed with the frames of its rollers, the belt in them, and a drum at each end.
    const d0 = 2 * p.drum + 1.6 * k, beds = halves(d0, Ls - d0, 0.5), belts = halves(d0, Ls - d0, 0.46), nr = Math.max(4, Math.round((Ls - 2 * d0) / (15 * k))), pitch = (Ls - 2 * d0 - 5 * k) / nr, rollers = Array.from({ length: nr + 1 }, (_, j) => d0 + 2.5 * k + j * pitch), ho = hb * 0.88, mid = W / 2;
    beds.forEach(([a, b], c) => list.push({
      id: 'bed' + half(beds, c).id, name: 'Bed' + half(beds, c).name, role: 'frame', pose: N, apart: [c * 8, 0, 10],
      make: (T) => {
        const m = thick(2.4, 1.6), rings: Ring[] = [rect(a, 0.1, b, 0.1 + 1.4 * m), rect(a, W - 0.1 - 1.4 * m, b, W - 0.1), rect(a, 0.1, a + m, W - 0.1), rect(b - m, 0.1, b, W - 0.1)], bits: Manifold[] = [];
        for (let j = 0; j < nr; j++) rings.push(barRing([rollers[j], j % 2 ? W - m : m], [rollers[j + 1], j % 2 ? m : W - m], m));
        for (const u of rollers) rings.push(rect(u - 2 * k, 0.1, u + 2 * k, W - 0.1));
        const flat = T.own(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))).intersect(T.poly(rect(a, 0, b, W))));
        for (const u of rollers) {
          const u1 = Math.max(a, u - 1.3 * k), u2 = Math.min(b, u + 1.3 * k);
          if (u2 - u1 < Math.max(1.2 * k, 0.9)) continue;
          // Three rollers in a trough, their brackets at both sides.
          const z = wb - 0.06;
          bits.push(accent(T.own, T.sweep([[mid - ho, bed - 0.1], [mid + ho, bed - 0.1], [mid + ho, z + (ho - fb) * 1.05], [mid + fb, z], [mid - fb, z], [mid - ho, z + (ho - fb) * 1.05]], Y, Z, O, X, u1, u2), 'iron'));
          for (const d of [-1, 1]) bits.push(T.sweep(rect(...(d < 0 ? [mid - ho - Math.max(0.85, 0.9 * k), bed - 0.1, mid - ho + 0.1, z + (ho - fb) * 1.05 - 0.15] : [mid + ho - 0.1, bed - 0.1, mid + ho + Math.max(0.85, 0.9 * k), z + (ho - fb) * 1.05 - 0.15]) as [number, number, number, number]), Y, Z, O, X, u1, u2));
        }
        return tilt(T, T.union(coat(T.own, T.sweep(flat, X, Y, O, Z, 0.05, bed)), ...bits.map((q, j) => (j % 3 ? coat(T.own, q) : q))));
      },
    }));
    belts.forEach(([a, b], c) => list.push({
      id: 'belt' + half(belts, c).id, name: 'Belt' + half(belts, c).name, role: 'frame', pose: N, apart: [c * 8, 0, 24],
      make: (T) => {
        const s = 1.05, up = belt * Math.hypot(1, s), z = wb, body = T.sweep([[mid - hb, z + lip], [mid - fb, z], [mid + fb, z], [mid + hb, z + lip], [mid + hb - belt * 0.8, z + lip + belt * 0.5], [mid + fb - belt * 0.4, z + up * 0.9], [mid - fb + belt * 0.4, z + up * 0.9], [mid - hb + belt * 0.8, z + lip + belt * 0.5]], Y, Z, O, X, a + (c ? 0.05 : 0), b - (c < belts.length - 1 ? 0.05 : 0));
        const bits = [coat(T.own, body, 'rubber')];
        if (t.load !== 'none') {
          // A low heap along it, with lumps in it.
          const w = fb + lip * 0.45, z1 = z + up * 0.9 + lip * 0.55, a1 = a + (c ? 0.05 : 5 * k), b1 = b - (c < belts.length - 1 ? 0.05 : 3 * k), next = chances(11 + c), at: Vec3[] = [];
          const heap = T.sweep([[mid - fb * 0.9, z + 0.2], [mid + fb * 0.9, z + 0.2], [mid + w * 0.8, z + up * 0.9 + lip * 0.2], [mid + fb * 0.35, z1], [mid - fb * 0.35, z1], [mid - w * 0.8, z + up * 0.9 + lip * 0.2]], Y, Z, O, X, a1, b1);
          if (t.load !== 'sand') for (let u = a1 + 3 * k; u < b1 - 3 * k; u += 2.6 * k) at.push([u, mid + (next() - 0.5) * fb * 1.1, z1 - 0.6 * k - 0.15]);
          bits.push(accent(T.own, T.union(heap, ...lumps(T, at, 1.7 * k, 5 + c)), LOADS[t.load]));
        }
        return tilt(T, T.union(...bits));
      },
    }));
    [p.drum + 0.8 * k, Ls - p.drum - 0.8 * k].forEach((u, i) => list.push({
      id: 'drum-' + (i + 1), name: 'Drum, ' + (i ? 'right' : 'left') + ' end', role: 'frame', pose: FRONT, apart: [i ? 24 : -24, 0, 10],
      make: (T) => {
        // Slats round it; its ends glued between the girders.
        const r = p.drum, c: Vec2 = [u, r + 0.6 * k], n = 12, slats = Array.from({ length: n }, (_, j) => { const q = (j * 2 * Math.PI) / n; return T.poly(barRing([c[0] + r * 0.4 * Math.cos(q), c[1] + r * 0.4 * Math.sin(q)], [c[0] + r * Math.cos(q), c[1] + r * Math.sin(q)], Math.max(0.9, 1.1 * k))); });
        return tilt(T, coat(T.own, T.sweep(T.own(T.wasm.CrossSection.union([T.poly(circle(c, r * 0.84)), ...slats])), X, Z, O, Y, 0.1, W - 0.1), 'iron'));
      },
    }));
    // The motor and its gears, on the outside of the back girder at the head.
    list.push({
      id: 'drive', name: 'Motor', role: 'frame', pose: REAR, apart: [16, 30, 12],
      make: (T) => {
        const o: Vec3 = [0, y1 + 0.05, 0], u = Ls - p.drum - 0.8 * k, m = g / 2, r = 3.4 * k, cq = r * Math.SQRT1_2, lay = (ro: number, a: number, b: number) => T.sweep(T.own(T.poly(circle([cq, m], ro)).intersect(T.poly(rect(0, -1e3, 1e3, 1e3)))), Y, Z, o, X, a, b);
        const box = T.sweep([[u - 5 * k, m - 4.6 * k], [u + 3.4 * k, m - 4.6 * k], [u + 4.4 * k, m - 3.6 * k], [u + 4.4 * k, m + 3.6 * k], [u + 3.4 * k, m + 4.6 * k], [u - 5 * k, m + 4.6 * k]], X, Z, o, Y, 0, 5.4 * k), cap = T.sweep(circle([u, m], 2.6 * k), X, Z, o, Y, 5.3 * k, 6.4 * k);
        const ribs = Array.from({ length: 5 }, (_, j) => lay(r + 0.7 * k, u - 8 * k - j * 2 * k, u - 7.1 * k - j * 2 * k));
        return tilt(T, coat(T.own, T.union(box, cap, lay(r, u - 18 * k, u - 4.9 * k), ...ribs, ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bolt(T, [u - 0.4 * k + a * 3.5 * k, m + b * 3.4 * k], X, Z, o, Y, 5.3 * k, 5.4 * k + R.high)))), 'green'));
      },
    });

    if (p.sheets) gallery();
    else if (t.cover === 'hoods') {
      // Round hoods side by side on the girders, a hatch in every other one.
      const yh = f * 0.3, hoods = halves(p.u0, Ls, 0.46);
      hoods.forEach(([a, b], c) => list.push({ id: 'hood' + half(hoods, c).id, name: 'Hoods' + half(hoods, c).name, role: 'roof', pose: N, apart: [c * 8, 0, 40], make: (T) => tilt(T, vault(T, -yh, W + yh, g + 0.05, 1.2 * k, p.rise, a + (c ? 0.05 : 0), b, 15 * k, true)) }));
    }
    if (t.head === 'chute') chute();
    if (p.hop) hopper(p.hop);
    if (t.walkway) walkway();
    else if (t.text && !p.sheets) sign((p.u0 + Ls) / 2, -f, g + 0.05, f * 0.7 - 0.6 * k - 0.1, Ls - p.u0);
    return list;

    /** A curved top on a flat underside, a hoop over every joint of its sheets; `hatch`: a bolted lid on every other one. */
    function vault(T: Tools, a: number, b: number, z: number, eave: number, rise: number, u1: number, u2: number, step: number, hatch: boolean) {
      const w = b - a, m = (a + b) / 2, arc = (more: number): Ring => [[a - more, z], [b + more, z], ...Array.from({ length: 25 }, (_, j): Vec2 => { const q = (j * Math.PI) / 24; return [m + (w / 2 + more) * Math.cos(q), z + eave + (rise + more) * Math.sin(q)]; })];
      const n = Math.max(1, Math.round((u2 - u1) / step)), l = (u2 - u1) / n, rib = Math.max(0.8, 1.1 * k), more = 0.6 * k, bits = [T.sweep(arc(0), Y, Z, O, X, u1, u2)];
      for (let j = 0; j <= n; j++) { const u = Math.min(u2 - rib, Math.max(u1, u1 + j * l - rib / 2)); bits.push(T.sweep(arc(more), Y, Z, O, X, u, u + rib)); }
      if (hatch) for (let j = 0; j < n; j += 2) bits.push(T.box(u1 + j * l + 3 * k, m - w * 0.16, z + eave, u1 + (j + 1) * l - 3 * k, m + w * 0.16, z + eave + rise + 0.9 * k), T.box(u1 + (j + 0.5) * l - 1.6 * k, m - 0.6 * k, z + eave, u1 + (j + 0.5) * l + 1.6 * k, m + 0.6 * k, z + eave + rise + 1.9 * k));
      return T.union(...bits);
    }
    function sign(u: number, y: number, z: number, deep: number, room: number) {
      const size = fitHeight(t.text, Math.min(room, 180) - 8 * k, Math.min(LETTERING.height[1], 7 * k)), long = Math.min(room, 180, textWidth(t.text, size) + 9 * k);
      list.push({ id: 'sign', name: 'Name board', role: 'wall', pose: FRONT, apart: [0, -34, 26], make: (T) => tilt(T, board(T, [u - long / 2, z, u + long / 2, z + size / 0.6], y, deep, t.text, true)) });
      return long;
    }
    /** Ribbed sheets on both girders with windows between their posts, a round roof with a vent now and then, and ends. */
    function gallery() {
      const z0 = g + 0.05, z1 = g + p.high, tw = p.tw, nw = Math.max(2, Math.round((Ls - p.u0) / (34 * k))), bay = (Ls - p.u0) / nw, half0 = Math.min(bay / 2 - 5 * k, 8 * k), s0 = z0 + 7 * k, s1 = z1 - 4.5 * k, bar = thick(1.3, 0.9), wantsSign = !!t.text;
      const size = wantsSign ? fitHeight(t.text, Math.min(Ls - p.u0, 176) - 10 * k, Math.min(LETTERING.height[1], 8 * k)) : 0, long = wantsSign ? Math.min(Ls - p.u0 - 4 * k, 176, textWidth(t.text, size) + 9 * k) : 0, um = (p.u0 + Ls) / 2;
      for (const q of [0, 1]) {
        const cuts = halves(p.u0, Ls, q ? 0.53 : 0.47), n = q ? REAR : FRONT, o: Vec3 = [0, q ? y1 - tw : y0 + tw, 0], lay = (T: Tools, r: Ring, a: number, b: number) => T.sweep(r, X, Z, o, n, a, b);
        // Windows clear of the joints and of the name.
        const panes = t.windows ? Array.from({ length: nw }, (_, j) => p.u0 + (j + 0.5) * bay).filter((u) => half0 > 3 * k && cuts.slice(1).every(([v]) => Math.abs(v - u) > half0 + 3 * k) && (q || !wantsSign || Math.abs(u - um) > half0 + long / 2 + 2 * k)) : [];
        cuts.forEach(([a0, b0], c) => list.push({
          id: 'wall-' + (q + 1) + half(cuts, c).id, name: (q ? 'Back' : 'Front') + ' wall' + half(cuts, c).name, role: 'wall', pose: n, apart: [c * 8, q ? 30 : -30, 28],
          make: (T) => {
            const a = a0 + (c ? 0.05 : 0), b = b0 - (c < cuts.length - 1 ? 0.05 : 0), rib = Math.max(0.8, 1 * k), count = Math.max(4, Math.round((b - a) / (2.9 * k))), step = (b - a - rib) / count, mine = panes.filter((u) => u > a && u < b), high = Math.max(0.45, 0.6 * k), frame = 1.5 * k;
            const near = (u: number) => mine.some((v) => Math.abs(u + rib / 2 - v) < half0 + frame + rib / 2 + 0.3);
            const rings: Ring[] = [];
            for (let j = 0; j <= count; j++) { const u = a + j * step; if (near(u)) rings.push(rect(u, z0, u + rib, s0 - frame - 0.3), rect(u, s1 + frame + 0.3, u + rib, z1)); else rings.push(rect(u, z0, u + rib, z1)); }
            const wall = [lay(T, rect(a, z0, b, z1), 0, tw), lay(T, rect(a, z0, b, z0 + 1.4 * k), tw - 0.1, tw + high + 0.15 * k), ...rings.map((r) => lay(T, r, tw - 0.1, tw + high))];
            const trim = mine.flatMap((u) => [lay(T, rect(u - half0 - frame, s0 - frame, u + half0 + frame, s1 + frame), 0.1, tw + high + 0.2 * k)]), holes = mine.map((u) => lay(T, rect(u - half0, s0, u + half0, s1), -1, tw + 5));
            const bars = mine.flatMap((u) => [rect(u - half0 - 0.1, (s0 + s1) / 2 - bar / 2, u + half0 + 0.1, (s0 + s1) / 2 + bar / 2), ...[-1, 1].map((d) => rect(u + (d * half0) / 3 - bar / 2, s0 - 0.1, u + (d * half0) / 3 + bar / 2, s1 + 0.1))].map((r) => lay(T, r, 0, tw * 0.7)));
            const body = T.union(...wall, ...trim);
            return tilt(T, mine.length ? T.union(T.minus(body, ...holes), ...bars) : body);
          },
        }));
      }
      if (wantsSign) sign(um, -f - Math.max(0.45, 0.6 * k) - 0.2 * k - 0.1 - thick(1.6, 1.2), (z0 + z1) / 2 - size / 1.2 + 0.4 * k, thick(1.6, 1.2), Ls - p.u0 - 4 * k);
      const roofs = halves(p.u0 - p.over, Ls + (t.head === 'chute' ? 0 : p.over), 0.56);
      roofs.forEach(([a, b], c) => list.push({
        id: 'galleryroof' + half(roofs, c).id, name: 'Roof' + half(roofs, c).name, role: 'roof', pose: N, apart: [c * 8, 0, 54],
        make: (T) => {
          const u1 = a + (c ? 0.05 : 0), solid = vault(T, y0 - p.over, y1 + p.over, z1 + 0.05, 1.2 * k, p.rise, u1, b, 11 * k, false), top = z1 + 0.05 + 1.2 * k + p.rise, vents: Manifold[] = [], nv = Math.max(1, Math.round((b - u1) / (62 * k)));
          for (let j = 0; j < nv; j++) { const u = u1 + ((j + 0.5) * (b - u1)) / nv, l = 5 * k, h = 3.4 * k; vents.push(T.sweep([[mid - h, top - 2 * k], [mid + h, top - 2 * k], [mid + h, top + 1.6 * k], [mid, top + 4 * k], [mid - h, top + 1.6 * k]], Y, Z, O, X, u - l, u + l)); }
          return tilt(T, T.union(solid, ...vents));
        },
      }));
      for (const q of t.head === 'chute' ? [0] : [0, 1])
        list.push({
          id: 'galleryend-' + (q + 1), name: (q ? 'Right' : 'Left') + ' end of the gallery', role: 'wall', pose: q ? UPHILL : DOWNHILL, apart: [q ? 26 : -26, 0, 28],
          make: (T) => {
            const te = thick(2, 1.4), u = q ? Ls - te : p.u0 + te, dir: Vec3 = [q ? 1 : -1, 0, 0], a = y0 + tw + 0.1, b = y1 - tw - 0.1, h = Math.max(0.45, 0.6 * k), lay = (r: Ring, v0: number, v1: number) => T.sweep(r, Y, Z, [u, 0, 0], dir, v0, v1), rib = Math.max(0.8, 1 * k), n2 = Math.max(4, Math.round((b - a) / (2.9 * k))), dw = Math.min(6 * k, (b - a) / 2 - 3 * k), dh = z1 - 3 * k;
            const ribs = Array.from({ length: n2 + 1 }, (_, j) => a + (j * (b - a - rib)) / n2).map((v) => (Math.abs(v + rib / 2 - mid) < dw + 1.2 * k + rib ? rect(v, dh + 1 * k, v + rib, z1) : rect(v, z0, v + rib, z1)));
            // A door in it: a sunk leaf with two hinges and a handle.
            const body = T.union(lay(rect(a, z0, b, z1), 0, te), ...ribs.map((r) => lay(r, te - 0.1, te + h)), lay(rect(mid - dw - 1 * k, z0, mid + dw + 1 * k, dh + 1 * k), te - 0.1, te + h));
            return tilt(T, T.union(T.minus(body, lay(rect(mid - dw, z0 - 1, mid + dw, dh), te - 0.05, te + 5)), ...[0.25, 0.75].map((v) => lay(rect(mid - dw - 0.1, z0 + (dh - z0) * v - 0.5 * k, mid - dw + 3 * k, z0 + (dh - z0) * v + 0.5 * k), te - 0.1, te + 0.45 * k)), lay(rect(mid + dw - 2.2 * k, z0 + (dh - z0) * 0.45, mid + dw - 1.2 * k, z0 + (dh - z0) * 0.6), te - 0.1, te + 0.5 * k)));
          },
        });
    }
    /** The head: a box over the drum with its hatch, and a spout under it. */
    function chute() {
      const L = t.length, zh = t.high, h = p.sheets ? g + p.high : t.cover === 'hoods' ? g + p.rise * 0.8 : g + 6 * k, back = L + 0.08, o = p.out, zc = zh - p.drop, zt = zh + h * cos, my = Math.max(9 * k, W + 2 * f - 1.7 * p.drop), mx = 8 * k;
      list.push({
        id: 'chute', name: 'Chute', role: 'frame', pose: 'up', apart: [30, 0, 14],
        make: (T) => {
          const up = zh + 1 * k, side = (q: number, z: number): Vec3[] => [[back, q ? y1 : y0, z], [back + o, q ? y1 : y0, z]], mouth = (d: number, z: number): Vec3[] => [[back + 1.6 * k + d, mid - my / 2 + d, z], [back + 1.6 * k + mx - d, mid - my / 2 + d, z], [back + 1.6 * k + mx - d, mid + my / 2 - d, z], [back + 1.6 * k + d, mid + my / 2 - d, z]];
          const body = T.sweep([[back, zh], [back + o, zh], [back + o, zt - 5 * k], [back + 2.5 * k - (zt - zh) * p.tan, zt], [back - (zt - zh) * p.tan, zt]], X, Z, O, Y, y0, y1), spout = T.own(T.wasm.Manifold.hull([...mouth(0, zc), ...mouth(0, zc + 1 * k), ...side(0, zh), ...side(1, zh), ...side(0, up), ...side(1, up)]));
          const plate = (r: [number, number, number, number], a: number) => { const d = 0.6 * k, [v0, z0, v1, z1] = r; return T.own(T.wasm.Manifold.hull([[v0, z0 - d * 1.4], [v1, z0 - d * 1.4], [v1, z1], [v0, z1]].map(([v, z]): Vec3 => [a - 0.1, v, z]).concat([[v0, z0], [v1, z0], [v1, z1], [v0, z1]].map(([v, z]): Vec3 => [a + d, v, z])))); };
          const face = back + o, lid = [y0 + 3.5 * k, zh + 3.5 * k, y1 - 3.5 * k, zt - 7.5 * k] as [number, number, number, number], bits = [body, spout], bolts: Vec2[] = [];
          if (lid[3] - lid[1] > 5 * k) { bits.push(plate(lid, face)); for (const v of [lid[0] + 1.3 * k, (lid[0] + lid[2]) / 2, lid[2] - 1.3 * k]) for (const z of [lid[1] + 1.3 * k, lid[3] - 1.3 * k]) bolts.push([v, z]); }
          // Straps down its corners.
          for (const v of [y0, y1 - 1.6 * k]) bits.push(plate([v, zh + 1.2 * k, v + 1.6 * k, zt - 5 * k], face));
          const hollow = T.own(T.wasm.Manifold.hull([...mouth(thick(1.3, 0.95), zc - 1), ...mouth(thick(1.3, 0.95), zc + 0.1), ...[-1, 1].map((d): Vec3 => [back + 1.6 * k + mx / 2, mid + d * Math.max(0.05, my / 2 - mx / 2), zc + mx * 0.6])]));
          return coat(T.own, T.minus(T.union(...bits, ...bolts.map((c) => bolt(T, c, Y, Z, [face, 0, 0], X, 0.1, 0.6 * k + R.high))), hollow), t.wear >= 40 ? 'rust' : 'steel');
        },
      });
    }
    /** The hopper over the foot: a ribbed funnel with its rim on two frames, and what lies in it. */
    function hopper(h: NonNullable<Plan['hop']>) {
      const wall = thick(1.8, 1.3), ym = mid, zt = h.zr + h.rim, long = h.x1 - h.x0 - 2 * k, ring = (l: number, w: number, z: number): Vec3[] => [[h.xm - l / 2, ym - w / 2, z], [h.xm + l / 2, ym - w / 2, z], [h.xm + l / 2, ym + w / 2, z], [h.xm - l / 2, ym + w / 2, z]], hull = (T: Tools, ...r: Vec3[][]) => T.own(T.wasm.Manifold.hull(r.flat())), [ml, mw] = h.mouth, neck = 2 * k;
      const sides = [-p.side - p.ff, W + p.side];
      sides.forEach((y, q) => list.push({
        id: 'hopperframe-' + (q + 1), name: 'Hopper, ' + (q ? 'back' : 'front') + ' frame', role: 'frame', pose: q ? REAR : FRONT, apart: [-30, q ? 16 : -16, 0],
        make: (T) => { const s = sheet(); trestle(s, h.x0 + 1.5 * k, h.x1 - 1.5 * k, 0, h.zr - 0.05, t.trestles, thick(3.6, 2.2), thick(1, 0.8)); return steelSheet(T, s, p.ff - R.high - 0.05, X, Z, [0, q ? y : y + p.ff, 0], q ? REAR : FRONT, worn(80 + q)); },
      }));
      const v1 = zu(h.x0 + 1.5 * k) - 1.5 * k;
      if (v1 > 14 * k)
        list.push({
          id: 'hoppertie', name: 'Hopper, brace', role: 'frame', pose: LEFT, apart: [-44, 0, 0],
          make: (T) => { const s = sheet(), a = -p.side + 0.1, b = W + p.side - 0.1, m = thick(2.2, 1.4), v0 = 3 * k; for (const v of [v0, v1 - m]) s.full.push(rect(a, v, b, v + m)); s.full.push(rect(a, v0, a + m, v1), rect(b - m, v0, b, v1)); s.bars.push(barRing([a + m / 2, v0 + m / 2], [b - m / 2, v1 - m / 2], m), barRing([a + m / 2, v1 - m / 2], [b - m / 2, v0 + m / 2], m)); return steelSheet(T, s, p.ff * 0.8, Y, Z, [h.x0 + 1.5 * k + p.ff * 0.8, 0, 0], LEFT, worn(83)); },
        });
      list.push({
        id: 'hopper', name: 'Hopper', role: 'frame', pose: 'down', apart: [-30, 0, 30],
        make: (T) => {
          const outer = T.union(hull(T, ring(ml, mw, h.zb + neck), ring(long, h.wide, h.zr)), T.box(h.xm - ml / 2, ym - mw / 2, h.zb, h.xm + ml / 2, ym + mw / 2, h.zb + neck + 0.1)), rim = T.box(h.x0, -p.side - p.ff, h.zr, h.x1, W + p.side + p.ff, zt), d = 2 * wall * 1.25;
          const inner = T.union(hull(T, ring(ml - d, mw - d, h.zb + neck), ring(long - d, h.wide - d, h.zr), ring(long - d, h.wide - d, zt + 1)), T.box(h.xm - (ml - d) / 2, ym - (mw - d) / 2, h.zb - 1, h.xm + (ml - d) / 2, ym + (mw - d) / 2, h.zb + neck + 0.1));
          // Ribs down its sides, and a band half way.
          const e = 0.9 * k, b = Math.max(0.9, 1.1 * k), fins: Manifold[] = [], at = (s: number) => [ml + (long - ml) * s, mw + (h.wide - mw) * s];
          for (const s of [-0.5, 0, 0.5]) {
            const fin = (d2: 1 | -1, along: boolean) => { const r = (l: number, w: number, z: number, more: number): Vec3[] => [-b / 2, b / 2].map((v) => (along ? [h.xm + s * l * 0.8 + v, ym + d2 * (w / 2 + more), z] : [h.xm + d2 * (l / 2 + more), ym + s * w * 0.8 + v, z])); return T.own(T.wasm.Manifold.hull([...r(ml, mw, h.zb + neck, -0.4), ...r(long, h.wide, h.zr + 0.1, -0.4), ...r(ml, mw, h.zb + neck + 0.5 * k, 0.05), ...r(...at(0.12) as [number, number], h.zb + neck + (h.zr - h.zb - neck) * 0.12, e), ...r(...at(0.9) as [number, number], h.zb + neck + (h.zr - h.zb - neck) * 0.9, e), ...r(long, h.wide, h.zr + 0.1, 0.05)])); };
            for (const d2 of [-1, 1] as const) fins.push(fin(d2, true), fin(d2, false));
          }
          const keep = T.box(h.x0, -p.side + 0.05, h.zb, h.x1, W + p.side - 0.05, h.zr + 0.1), body = T.union(outer, rim, ...fins.map((m) => T.own(m.intersect(keep))));
          return coat(T.own, T.minus(body, inner), t.wear >= 40 ? 'rust' : 'steel');
        },
      });
      if (t.load !== 'none')
        list.push({
          id: 'hopperload', name: 'Load in the hopper', role: 'frame', pose: 'up', apart: [-30, 0, 48],
          make: (T) => {
            const d = 2 * wall * 1.25 + 0.6, s = 0.55, z = h.zb + neck + (h.zr - h.zb - neck) * s, l = ml + (long - ml) * s - d, w = mw + (h.wide - mw) * s - d, L2 = long - d, W2 = h.wide - d, top = zt + 5 * k, next = chances(3), at: Vec3[] = [];
            const heap = hull(T, ring(l, w, z), ring(L2, W2, h.zr), ring(L2 * 0.35, W2 * 0.35, top));
            if (t.load !== 'sand') for (let j = 0; j < 26; j++) { const a = next() * 2 * Math.PI, q = Math.sqrt(next()) * 0.6, m = Math.max(0, Math.min(1, (q - 0.35) / 0.65)); at.push([h.xm + (Math.cos(a) * q * L2) / 2, ym + (Math.sin(a) * q * W2) / 2, top - (top - h.zr) * m * 1.05 - 0.5 * k]); }
            // Each lump goes straight down into the heap: a narrow hopper has a steep one, and there it would hang over.
            const over = T.box(h.xm - L2 / 2, ym - W2 / 2, h.zr, h.xm + L2 / 2, ym + W2 / 2, top + 9 * k), sunk = lumps(T, at, 1.9 * k, 9).map((m) => T.own(T.own(T.wasm.Manifold.hull([m, T.own(m.translate([0, 0, h.zr - top - 5 * k]))])).intersect(over)));
            return coat(T.own, T.union(heap, ...sunk), LOADS[t.load]);
          },
        });
    }
    /** A grating on brackets along the front girder, its railing, and a ladder up to it. */
    function walkway() {
      const { ww, deck, rail } = p, tb = thick(2.4, 1.5), thin = thick(2, 1.4), decks = halves(p.w0, walkTo, 0.52), [l0, l1] = ladderAt(p), r0 = p.w0 + (p.lad + 1.2 * k + (rail + deck) * sin) / cos + 0.6 * k, rails = halves(r0, walkTo, 0.45), yr = yo - 0.05 - thin;
      brackets.forEach((u, i) => list.push({
        id: 'walkbracket-' + (i + 1), name: 'Walkway bracket ' + (i + 1), role: 'frame', pose: UPHILL, apart: [0, -30, 8],
        make: (T) => { const s = sheet(), w = thick(2, 1.3), zt = ww - deck - 0.05, zb = 0.6, far = -yo - 1.5 * k; section(s, [-yb, zt - w / 2], [far, zt - w / 2], w, w / 2); s.full.push(rect(-yb, zb, -yb + w, zt), barRing([-yb + w / 2, zb + w / 2], [far - w / 2, zt - w / 2], w)); return tilt(T, steelSheet(T, s, tb, [0, -1, 0], Z, [u - tb / 2, 0, 0], X, { within: [-yb, zb, far, zt] })); },
      }));
      decks.forEach(([a, b], c) => list.push({
        id: 'walkway' + half(decks, c).id, name: 'Walkway' + half(decks, c).name, role: 'floor', pose: N, apart: [c * 8, -36, 14],
        make: (T) => {
          const bar = Math.max(0.9, 1.1 * k), side = 1.6 * k, slots: Manifold[] = [], nx = Math.max(1, Math.round((b - a - 2 * side) / (3 * k))), px = (b - a - 2 * side + bar) / nx, ny = Math.max(1, Math.round((p.walk - 2 * side) / (7 * k))), py = (p.walk - 2 * side + bar) / ny;
          for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) slots.push(T.box(a + side + i * px, yo + side + j * py, ww - deck - 1, a + side + i * px + px - bar, yo + side + (j + 1) * py - bar, ww + 1));
          return tilt(T, coat(T.own, T.minus(T.box(a, yo, ww - deck, b, yb, ww), ...slots)));
        },
      }));
      rails.forEach(([a, b], c) => list.push({
        id: 'walkrail' + half(rails, c).id, name: 'Walkway railing' + half(rails, c).name, role: 'frame', pose: FRONT, apart: [c * 8, -50, 14],
        make: (T) => { const style = t.railing as RailingStyle, m = T.own(railingPanel(T.wasm, T.own, style, { len: b - a - (c < rails.length - 1 ? 0.1 : 0), height: rail + deck, band: 2 * k, thick: thin, post: Math.max(2.4 * k, style === 'lattice' ? 1.75 : 0) }).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, a, yr, ww - deck, 1])); return tilt(T, style === 'glass' ? m : coat(T.own, m, 'yellow')); },
      }));
      if (t.text && !p.sheets) sign((r0 + walkTo) / 2, yr - 0.05 - thick(1.6, 1.2), ww + rail * 0.12, thick(1.6, 1.2), walkTo - r0);
      // The ladder: up the outer edge at the low end, its stiles on past the walkway.
      const zd = zu(0) + (l0 * sin) / cos + ww / cos, top = zd + rail + p.lad * p.tan, cuts = halves(0, top), lt = thick(2.4, 1.5);
      cuts.forEach(([a, b], c) => list.push({
        id: 'ladder' + half(cuts, c).id, name: 'Ladder' + half(cuts, c).name, role: 'frame', pose: FRONT, apart: [-20, -56, c * 8],
        make: (T) => { const st = thick(2, 1.4), rung = thick(1.6, 1.1), n = Math.max(1, Math.round(zd / (7 * k))), rings: Ring[] = [rect(l0, 0, l0 + st, top), rect(l1 - st, 0, l1, top)]; for (let j = 1; j <= n; j++) { const z = (j * zd) / n; rings.push(rect(l0, z - rung, l1, z)); } for (const [, v] of cuts.slice(0, -1)) rings.push(rect(l0, v - rung, l1, v + rung)); return coat(T.own, T.sweep(T.own(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))).intersect(T.poly(rect(-1e3, a + (c ? 0.05 : 0), 1e4, b)))), X, Z, [0, yo - 0.05, 0], FRONT, 0, lt), 'yellow'); },
      }));
    }
  },
  about: (t, fmt) => 'A belt ' + fmt(t.length) + ' mm long on ' + t.trestleCount + ' trestles, ' + (t.high - t.low < 0.1 ? 'level, ' + fmt(t.low) + ' mm over the ground' : 'climbing from ' + fmt(t.low) + ' to ' + fmt(t.high) + ' mm') + ({ gallery: ', in a gallery of ribbed sheets', hoods: ', under round hoods', open: ', open' } as Record<string, string>)[t.cover] + (t.foot === 'hopper' ? ', a hopper at its foot' : '') + (t.head === 'chute' ? ', a chute at its head' : '') + '.',
  steps: (t) => [
    'Stand the two frames of each trestle in the slots of its foundation, rivets outwards, the lower one to the left, and glue the two braces between them. A low trestle is a pier in one piece.',
    'Glue the pieces of the bed end to end, then the girders along both sides, their feet level with the bed, and a drum between their ends.', 'Lay the belt in its rollers, and glue the motor to the outside of the back girder, over the drum at the right end.',
    ...(t.cover === 'gallery' ? ['Glue the two walls on the girders, the end between them, and the roof on top.'] : t.cover === 'hoods' ? ['Glue the hoods on the girders.'] : []),
    ...(t.walkway ? ['Glue the walkway brackets to the front girder where it has no rivets, the walkway on them, and its railing along the outer edge.'] : []),
    'Glue the whole on its trestles' + (t.head === 'chute' ? ', and the chute against the right end.' : '.'), ...(t.foot === 'hopper' ? ['Stand the two frames of the hopper beside the left end, lay the hopper on them' + (t.load === 'none' ? '.' : ' and its load in it.')] : []), ...(t.walkway ? ['Glue the ladder to the outer edge of the walkway, at the end of the railing.'] : []),
  ],
  printing: 'Every part prints as it is in its file, without supports: frames, girders, walls and ends on their backs, the hopper upside down, the rest as it lies.',
});
