// A viaduct of stone arches, a kind made of settings (plain-kind.ts): one wide
// arch the track runs through and lower or taller ones beside it, with a road,
// rails or a plain deck on top that a slot track can lie on. x runs along it,
// y across it from its front, z up; the cars drive through along y. Its two
// faces print flat in lengths that meet over the piers, the round of each arch
// stands on its end, the deck lies flat between the faces.
import { FLOOR_TEXTURES, WALL_TEXTURES, WEAR_LIMITS, floorFinish } from './building-texture.ts';
import { archOutline } from './drive-through.ts';
import { cutAt } from './endurance-wall.ts';
import { touch } from './mountain-wood.ts';
import { cloth, dyed } from './paddock-awning.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, half, halves, rect, thick } from './plain-shapes.ts';
import { RAILING_STYLES, railingPanel, type RailingStyle } from './railing-panel.ts';
import { paved } from './seaside-parts.ts';
import { clean, slabs } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import { dressWalls, finishSettings } from './wall-finish.ts';
import type { Manifold, Ring, Vec2 } from '../types.ts';

export type Viaduct = { kind: 'viaduct'; span: number; clearance: number; archesLeft: number; archesRight: number; side: number; width: number; pier: number; arches: string; top: string; edge: string; edgeHigh: number; walls: string; wear: number }
const TOPS: [string, string][] = [['road', 'A road'], ['cobbles', 'A cobbled road'], ['rails', 'A railway line'], ['track', 'Flat, for a slot track']];
const EDGES: [string, string][] = [['stone', 'A stone wall'], ['battlements', 'A stone wall with gaps'], ['none', 'Only a kerb'], ...RAILING_STYLES.filter(([id]) => id !== 'solid').map(([id, label]): [string, string] => [id, label])];

/** What everything is measured from. */
function plan(t: Viaduct) {
  const k = detailScale(), tf = thick(4, 2.6), tl = thick(2.4, 1.7), td = thick(2.6, 1.8), out = Math.max(0.5, 0.8 * k), end = Math.max(t.pier, tf + tl + 2.5), W = t.width + 2 * tf, zc = t.clearance + tl + 0.1, deck = zc + td, solid = t.edge === 'stone' || t.edge === 'battlements', high = deck + (solid ? t.edgeHigh : Math.max(1.2, 1.6 * k));
  const widths = [...Array(t.archesLeft).fill(t.side), t.span, ...Array(t.archesRight).fill(t.side)] as number[], arches: { a: number; b: number; rise: number; main: boolean }[] = [];
  let x = end;
  widths.forEach((w, i) => { const share = t.arches === 'low' ? 0.42 : 1; arches.push({ a: x, b: x + w, rise: Math.min((w / 2) * share, t.clearance * (t.arches === 'low' ? 0.4 : i === t.archesLeft ? 0.66 : 0.72)), main: i === t.archesLeft }); x += w + (i < widths.length - 1 ? t.pier : 0); });
  const L = x + end, piers = arches.slice(1).map((q, i) => (arches[i].b + q.a) / 2);
  return { k, tf, tl, td, out, end, W, zc, deck, solid, high, arches, L, piers, y0: tf + 0.1, y1: W - tf - 0.1 };
}
const mainOf = (t: Viaduct) => plan(t).arches[t.archesLeft];
/** How high the opening is at x: that of the arch there. */
const roomAt = (t: Viaduct, x: number) => { const q = plan(t).arches.find((c) => x > c.a && x < c.b); if (!q) return t.clearance; const u = (2 * (x - q.a)) / (q.b - q.a) - 1; return t.clearance - q.rise + q.rise * Math.sqrt(Math.max(0, 1 - u * u)); };

/** One of its faces, as you look at it: the whole of it, before it is cut into lengths. `turned` is the back one, its arches from the other end. */
function face(T: Tools, t: Viaduct, turned: boolean, [from, to]: Vec2): Manifold {
  const p = plan(t), { k, L, tf, out } = p, at = (x: number) => (turned ? L - x : x), arches = p.arches.map((q) => { const [a, b] = turned ? [at(q.b), at(q.a)] : [q.a, q.b]; return { ...q, a, b }; }).filter((q) => q.b > from - 20 && q.a < to + 20), piers = p.piers.map(at).filter((x) => x > from - t.pier && x < to + t.pier), ring = Math.max(2, 4.6 * k), wide = t.pier * 0.62;
  const { CrossSection } = T.wasm, cut = (cs: ReturnType<Tools['poly']>) => T.own(cs.intersect(T.poly(rect(from + (from > 0.1 ? 0.05 : 0), 0, to - (to < L - 0.1 ? 0.05 : 0), 1e3)))), opening = (q: typeof arches[number], by = 0) => T.poly(archOutline(q.a - by, q.b + by, t.clearance - q.rise, q.rise + by));
  let body = T.poly(rect(0, 0, L, p.high));
  if (t.edge === 'battlements') { const step = 9 * k, n = Math.max(2, Math.round(L / step)), s = L / n; body = T.own(body.subtract(T.own(CrossSection.union(Array.from({ length: n }, (_, j) => { let u0 = (j + 0.28) * s, u1 = (j + 0.72) * s; for (const c of [from, to]) { if (c > u1 && c - u1 < 2 && c < u1 + 0.56 * s) u1 = c === to ? c + 1 : u1; if (c < u0 && u0 - c < 2 && c > u0 - 0.56 * s) u0 = c === from ? c - 1 : u0; } return T.poly(rect(u0, p.deck + t.edgeHigh * 0.5, u1, 1e3)); }))))); }
  const open = T.own(CrossSection.union(arches.map((q) => opening(q)))), shape = cut(T.own(body.subtract(open))), lay = (cs: typeof shape, y0: number, y1: number) => T.sweep(cs, X, Z, O, Y, y0, y1);
  const bands: [number, number][] = [[p.deck - 1.4 * k, p.deck + 0.9 * k], ...(p.solid && t.edge === 'stone' ? [[p.high - Math.max(1.2, 1.7 * k), p.high] as [number, number]] : [])], posts = [...piers.map((x): Vec2 => [x - wide / 2, x + wide / 2]), ...(from < 1 ? [[0, wide] as Vec2] : []), ...(to > L - 1 ? [[L - wide, L] as Vec2] : [])];
  const keep = [...arches.map((q) => ({ poly: archOutline(q.a - ring, q.b + ring, t.clearance - q.rise, q.rise + ring) })), ...posts.map(([a, b]): [number, number, number, number] => [a - 0.4, 0, b + 0.4, p.deck])];
  const wall = dressWalls(T, lay(shape, 0, tf), t.walls, { thick: tf, wear: t.wear }, [{ id: turned ? 'back' : 'front', a: [0, 0], dir: [1, 0], inward: [0, 1], length: L, z: [0, p.high], keep }]);
  // Round each arch its stones, a keystone in the middle; a buttress up each pier; bands along the deck and the top.
  const bits: Manifold[] = [wall], stones: ReturnType<Tools['poly']>[] = [];
  const lap = (cs: typeof shape, far: number) => { const s = cut(cs); if (!s.isEmpty()) bits.push(touch(T, lay(s, -far, tf - 0.05), 'trim')); };
  for (const q of arches) {
    const c = (q.a + q.b) / 2, spring = t.clearance - q.rise, A = (q.b - q.a) / 2, n = Math.max(5, Math.round((Math.PI * (A + q.rise)) / 2 / (6.4 * k)) | 1), band = T.own(T.own(opening(q, ring).subtract(opening(q))).intersect(T.poly(rect(q.a - ring - 1, spring, q.b + ring + 1, 1e3)))), joints = Array.from({ length: n - 1 }, (_, j) => { const g = ((j + 1) * Math.PI) / n, nx = Math.cos(g) / A, nz = Math.sin(g) / q.rise, l = Math.hypot(nx, nz), x0 = c + A * Math.cos(g), z0 = spring + q.rise * Math.sin(g), dx = nx / l, dz = nz / l, w = 0.25; return T.poly([[x0 - dx - dz * w, z0 - dz + dx * w], [x0 - dx + dz * w, z0 - dz - dx * w], [x0 + dx * (ring + 1) + dz * w, z0 + dz * (ring + 1) - dx * w], [x0 + dx * (ring + 1) - dz * w, z0 + dz * (ring + 1) + dx * w]]); });
    stones.push(T.own(band.subtract(T.own(CrossSection.union(joints)))));
    const kw = Math.max(1.6, 2.6 * k); lap(T.poly([[c - kw * 0.8, t.clearance], [c + kw * 0.8, t.clearance], [c + kw * 1.15, t.clearance + ring * 1.25], [c - kw * 1.15, t.clearance + ring * 1.25]]), out * 1.7);
  }
  lap(T.own(CrossSection.union(stones)), out);
  for (const [a, b] of posts) {
    const foot = 7 * k, top = p.deck - 1.4 * k, w = b - a, s = cut(T.poly(rect(a, 0, b, top)));
    if (s.isEmpty()) continue;
    // Stepped: broad below, narrower and flatter above.
    lap(T.poly(rect(a - (a > 0.1 ? 0.8 * k : 0), 0, b + (b < L - 0.1 ? 0.8 * k : 0), foot)), out * 2.2);
    lap(T.poly(rect(a, foot - 0.1, b, top * 0.62)), out * 1.5);
    lap(T.poly(rect(a + w * 0.08, top * 0.62 - 0.1, b - w * 0.08, top + 0.1)), out * 0.8);
  }
  for (const [a, b] of bands) lap(T.poly(rect(0, a, L, b)), out * 1.9);
  const all = T.union(...bits), crisp = clean(T, T.minus(all, T.sweep(open, X, Z, O, Y, -9, tf + 9)));
  return turned ? T.own(T.own(crisp.rotate([0, 0, 180])).translate([L, p.W, 0])) : crisp;
}

function parts(t: Viaduct): PlainPart[] {
  const p = plan(t), { k, L, W, tf, tl } = p, list: PlainPart[] = [];
  for (const back of [false, true]) {
    // Cut over a pier or the crown of an arch; a very wide arch also beside its crown, or a piece would not fit the plate.
    const flip = (x: number) => (back ? L - x : x), cuts = cutAt(0, L, [...p.piers.map(flip), ...p.arches.flatMap((q) => ((q.b - q.a) / 2 + Math.max(t.pier / 2, p.end) > 184 ? [0.3, 0.5, 0.7] : [0.5]).map((u) => flip(q.a + u * (q.b - q.a))))]);
    cuts.forEach((c, i) => list.push({ id: (back ? 'back' : 'front') + half(cuts, i).id, name: (back ? 'Back' : 'Front') + half(cuts, i).name, role: 'wall', pose: back ? REAR : FRONT, apart: [(back ? -1 : 1) * ((c[0] + c[1]) / 2 / L - 0.5) * 30, back ? 30 : -30, 0], make: (T) => face(T, t, back, c) }));
  }
  // The round of every arch between the two faces, down to the table on both sides.
  const runs = halves(p.y0, p.y1);
  p.arches.forEach((q, i) => {
    const w = q.b - q.a, count = Math.ceil(w + 2 * tl > 150 ? Math.max(2, (w + 2 * tl) / 186) : 1), sides = Array.from({ length: count }, (_, s): Vec2 => [s ? q.a + (s * w) / count + 0.05 : q.a - 99, s < count - 1 ? q.a + ((s + 1) * w) / count - 0.05 : q.b + 99]);
    sides.forEach(([a, b], s) => runs.forEach(([y0, y1], r) => list.push({
      id: 'arch-' + (i + 1) + (sides.length > 1 ? 'abc'[s] : '') + half(runs, r).id, name: 'Round of arch ' + (i + 1) + (sides.length > 1 ? ', ' + (s ? (s === sides.length - 1 ? 'right' : 'middle') : 'left') : '') + (runs.length > 1 ? ',' + half(runs, r).name : ''), role: 'wall', pose: REAR, apart: [(s - (sides.length - 1) / 2) * 14, 0, -16],
      make: (T) => {
        const inner = T.poly(archOutline(q.a, q.b, t.clearance - q.rise, q.rise, -40)), outer = T.own(inner.offset(tl, 'Round', 2, 32)), ring = T.own(T.own(outer.subtract(inner)).intersect(T.poly(rect(a, 0, b, p.zc - 0.1))));
        return T.sweep(ring, X, Z, O, Y, y0 + (r ? 0.05 : 0), y1 - (r < runs.length - 1 ? 0.05 : 0));
      },
    })));
  });
  // Both ends closed.
  for (const right of [false, true]) runs.forEach(([y0, y1], r) => list.push({ id: (right ? 'end-2' : 'end-1') + half(runs, r).id, name: (right ? 'Right end' : 'Left end') + half(runs, r).name, role: 'wall', pose: right ? RIGHT : LEFT, apart: [right ? 26 : -26, 0, 0], make: (T) => { const x0 = right ? L - tf : 0, a = y0 + (r ? 0.05 : 0), b = y1 - (r < runs.length - 1 ? 0.05 : 0); return dressWalls(T, T.box(x0, a, 0, x0 + tf, b, p.zc - 0.1), t.walls, { thick: tf, wear: t.wear }, [right ? { id: 'right', a: [L, a], dir: [0, 1], inward: [-1, 0], length: b - a, z: [0, p.zc - 0.1] } : { id: 'left', a: [0, b], dir: [0, -1], inward: [1, 0], length: b - a, z: [0, p.zc - 0.1] }]); } }));
  // The deck, in as many pieces as it takes.
  const mid = W / 2;
  slabs([0, p.y0, L, p.y1], 0.62).forEach((s) => list.push({
    id: 'deck' + s.id, name: 'Deck' + s.name, role: 'floor', pose: 'up', apart: [s.apart[0], s.apart[1], 34],
    make: (T) => {
      const z0 = p.zc, z1 = p.deck, base = T.box(0, p.y0, z0, L, p.y1, z1), piece = s.cut(T, base), { min, max } = piece.boundingBox(), area = (by: number) => T.poly(rect(min[0] + by, min[1] + by, max[0] - by, max[1] - by)), bits: Manifold[] = [];
      if (t.top === 'cobbles') return paved(T, floorFinish(T.wasm, T.own, piece, area(0.8), z1, finishSettings(t.wear) as never, FLOOR_TEXTURES.some(([id]) => id === 'cobbles') ? 'cobbles' : 'brick', 3, { thick: p.td }));
      if (t.top === 'road') {
        // A white line down the middle, and one along each side.
        const line = Math.max(0.9, 1.1 * k), dash = 13 * k, n = Math.max(1, Math.round(L / (2 * dash))), sd = L / n;
        const paint = [...(t.width > 26 * k ? Array.from({ length: n }, (_, j) => T.box((j + 0.25) * sd, mid - line / 2, z1 - 0.4, (j + 0.75) * sd, mid + line / 2, z1)) : []), ...[p.y0 + 3 * k, p.y1 - 3 * k - line].map((y) => T.box(-1, y, z1 - 0.4, L + 1, y + line, z1))], mine = T.own(T.union(...paint).intersect(piece));
        const road = cloth(T, T.minus(piece, T.union(...paint)), 'concrete');
        return mine.isEmpty() ? road : T.union(road, dyed(T, mine, 'white'));
      }
      if (t.top === 'rails') {
        // Sleepers with two rails on them, one line or two.
        const lines = t.width > 62 * k ? [mid - 15 * k, mid + 15 * k] : [mid], gauge = 9 * k, sw = Math.max(1.4, 2.4 * k), step = 7 * k, n = Math.max(2, Math.round(L / step)), s1 = L / n, rail = Math.max(0.9, 1.1 * k), up = Math.max(0.8, 1.2 * k), sleep: Manifold[] = [], rails: Manifold[] = [];
        for (const y of lines) { for (let j = 0; j < n; j++) { const u0 = Math.max(min[0], (j + 0.5) * s1 - sw / 2), u1 = Math.min(max[0], (j + 0.5) * s1 + sw / 2); if (u1 - u0 > 1.2) sleep.push(T.box(u0, y - gauge * 0.95, z1 - 0.2, u1, y + gauge * 0.95, z1 + up)); } for (const d of [-1, 1]) rails.push(T.box(0, y + (d * gauge) / 2 - rail / 2, z1 - 0.2, L, y + (d * gauge) / 2 + rail / 2, z1 + up * 2)); }
        const own = (list0: Manifold[]) => T.own(T.union(...list0).intersect(T.box(min[0], min[1], z0, max[0], max[1], 1e3)));
        bits.push(cloth(T, piece, 'stone'));
        const [w, r] = [own(sleep), own(rails)];
        if (!w.isEmpty()) bits.push(dyed(T, w, 'barrel'));
        if (!r.isEmpty()) bits.push(dyed(T, r, 'galvanised'));
        return T.union(...bits);
      }
      return cloth(T, piece, 'concrete');
    },
  }));
  if (!p.solid && t.edge !== 'none') for (const back of [false, true]) {
    const cuts = halves(0, L, 0.42), tr = thick(1.9, 1.4);
    cuts.forEach(([a, b], i) => list.push({
      id: (back ? 'railing-2' : 'railing-1') + half(cuts, i).id, name: (back ? 'Back railing' : 'Front railing') + half(cuts, i).name, role: 'frame', pose: back ? REAR : FRONT, apart: [((a + b) / 2 / L - 0.5) * 24, back ? 34 : -34, 26],
      make: (T) => { const u0 = a + (i ? 0.05 : 0), u1 = b - (i < cuts.length - 1 ? 0.05 : 0), y = (tf - tr) / 2, m = railingPanel(T.wasm, T.own, t.edge as RailingStyle, { len: u1 - u0, height: t.edgeHigh, band: Math.max(1.2, 1.8 * k), thick: tr, post: Math.max(2.4, 3 * k) }), s = clean(T, T.own(m.transform([-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, u1, y, p.high + 0.05, 1]))); return ['hearts', 'diamonds', 'clovers', 'pines', 'balusters'].includes(t.edge) ? cloth(T, back ? T.own(T.own(s.rotate([0, 0, 180])).translate([u0 + u1, W, 0])) : s, 'wood') : cloth(T, back ? T.own(T.own(s.rotate([0, 0, 180])).translate([u0 + u1, W, 0])) : s, 'black'); },
    }));
  }
  return list;
}

export const viaduct = plainKind<Viaduct>({
  partByPart: true,
  kind: 'viaduct', title: 'Stone viaduct', hint: 'Stone arches over the track, with a road, rails or another track on top.',
  defaults: { kind: 'viaduct', span: 220, clearance: 80, archesLeft: 1, archesRight: 1, side: 62, width: 80, pier: 20, arches: 'full', top: 'road', edge: 'stone', edgeHigh: 15, walls: 'stone', wear: 0 },
  limits: { span: [30, 300], clearance: [20, 130], archesLeft: [0, 8], archesRight: [0, 8], side: [16, 200], width: [12, 360], pier: [8, 60], edgeHigh: [3, 30], wear: WEAR_LIMITS }, counts: ['archesLeft', 'archesRight'],
  fields: [['span', 'Wide arch over the track, wide'], ['clearance', 'Height under the arches'], ['archesLeft', 'Arches to the left of it'], ['archesRight', 'Arches to the right of it'], ['side', 'Those arches, wide'], ['pier', 'Piers between them, wide'], ['arches', 'Shape of the arches', [['full', 'High and round'], ['low', 'Low and flat']]], ['width', 'Width on top, between its edges'], ['top', 'On top', TOPS], ['edge', 'Along its edges', EDGES], ['edgeHigh', 'Height of the edges'], ['walls', 'Built of', WALL_TEXTURES], ['wear', 'Wear, %']],
  check: (t) => {
    const p = plan(t);
    if (t.pier < 2 * p.tl + 0.6) throw Error('Stone viaduct: the piers are too thin for the arches on both sides: at least ' + Math.ceil(2 * p.tl + 0.6) + ' mm wide.');
    if (p.high > 188) throw Error('Stone viaduct: it is too high for its faces to lie flat on the plate: make the arches or the edges lower.');
    if (p.L > 1500 * Math.max(1, p.k)) throw Error('Stone viaduct: it is ' + Math.round(p.L) + ' mm long, more than one kit makes: take fewer arches, or narrower ones.');
    if (t.top === 'rails' && t.width < 20 * p.k) throw Error('Stone viaduct: there is no room for rails on top: make it at least ' + Math.ceil(20 * p.k) + ' mm wide there.');
  },
  parts, footprint: (t) => { const p = plan(t), o = p.out * 2.2 + 0.1; return [0, -o, p.L, p.W + o]; },
  feet: (t) => { const p = plan(t), o = p.out * 2.2, xs = [0, ...p.arches.flatMap((q) => [q.a, q.b]), p.L]; return Array.from({ length: xs.length / 2 }, (_, i): Ring => rect(xs[2 * i], -o, xs[2 * i + 1], p.W + o)); },
  over: (t) => t.clearance, underAt: roomAt, way: (t) => { const q = mainOf(t); return (q.a + q.b) / 2; },
  about: (t, fmt) => 'A viaduct of ' + (t.archesLeft + t.archesRight + 1) + ' arches; the wide one is ' + fmt(t.span) + ' wide and ' + fmt(t.clearance) + ' high, and the cars drive through it.' + (t.top === 'track' ? ' Its top is flat, ' + fmt(t.width) + ' wide between the edges, for a slot track ' + fmt(plan(t).deck) + ' above the table.' : ''),
  steps: (t) => ['Glue the lengths of the front face together on a flat table, face down, and those of the back face too.', 'Glue the rounds of the arches upright against the back of the front face, each round its opening.', 'Set the back face on them and glue the two ends in between.', 'Lay the deck between the faces, on top of the arches.', ...(!plan(t).solid && t.edge !== 'none' ? ['Glue the railings on top of both faces.'] : []), ...(t.top === 'track' ? ['Lead the slot track up to it on supports of the same height at both ends.'] : [])],
  printing: 'The faces lie on their flat backs; the rounds of the arches stand on their ends; the deck lies flat. Nothing needs supports.',
});
