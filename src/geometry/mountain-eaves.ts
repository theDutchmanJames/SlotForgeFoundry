// Carved boards along the edge of a roof, an add-on (extras.ts): along the two
// slopes of a gable they meet under a finial, along the eaves they hang as a
// valance. Their lower edge is cut to a pattern, shapes are sawn out of them,
// and shaped timbers show under the overhang. Every part prints flat.
import { cutOut, isCutOut } from './mountain-cutouts.ts';
import { checkJuts, cutAt } from './endurance-wall.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { carriers, standing, timber, touch, woodPick } from './mountain-wood.ts';
import { valance } from './paddock-awning.ts';
import { half, rect, thick } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, mm, type OnWall, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Vec2 } from '../types.ts';

export const EAVES_FIELDS: readonly Field[] = [
  onWallPick('front'), num('deep', 'Height of the boards', 10, 4, 40),
  pick('edge', 'Lower edge', 'scallops', ['straight', 'Straight'], ['scallops', 'Scalloped'], ['points', 'Pointed']),
  pick('cut', 'Cut out of them', 'none', ['none', 'Nothing'], ['holes', 'Round holes'], ['hearts', 'Hearts'], ['diamonds', 'Diamonds'], ['clovers', 'Clover leaves'], ['pines', 'Fir trees']), num('repeat', 'One pattern every', 7, 3, 40),
  pick('finial', 'On the point of a gable', 'spike', ['none', 'Nothing'], ['spike', 'A spike'], ['ball', 'A ball'], ['cross', 'A cross']),
  pick('timbers', 'Timbers under the roof', 'braced', ['none', 'None'], ['beams', 'Ends of beams'], ['braced', 'Beams on braces']), num('apart', 'Timbers about apart', 34, 8, 200),
  woodPick('colour', 'Boards', 'wood'), woodPick('second', 'Strip along the top', 'white'), woodPick('beams', 'Timbers', 'barrel'),
];
export interface EavesSettings { wall: Side; deep: number; edge: string; cut: string; repeat: number; finial: string; timbers: string; apart: number; colour: string; second: string; beams: string }
export const idleEaves = (e: { [key: string]: unknown }) => [...(e.timbers === 'none' ? ['apart', 'beams'] : []), ...(e.edge === 'straight' && e.cut === 'none' ? ['repeat'] : [])];

/** The underside of the roof along its edge over a wall: the points where it turns, from the left end of the roof to the right. */
export function roofLine(P: WallPlace, wall: Side): Vec2[] {
  const top = P.levels.at(-1)!, side = wall === 'front' || wall === 'back', long = side ? top.width : top.depth, over = P.over(wall);
  const ends = ({ front: ['left', 'right'], back: ['right', 'left'], left: ['back', 'front'], right: ['front', 'back'] } as const)[wall], a = -P.over(ends[0]), b = long + P.over(ends[1]), at = (x: number) => P.under(wall, x, over);
  // Straight runs, found by their slope; where two meet is worked out from both.
  const N = 240, step = (b - a) / N, runs: { x: number; s: number; z: number }[] = [];
  for (let j = 0; j < N; j++) { const x0 = a + (j + 0.2) * step, x1 = a + (j + 0.8) * step, s = (at(x1) - at(x0)) / (x1 - x0), last = runs.at(-1); if (!last || (Math.abs(last.s - s) > 1e-3 && Math.abs(last.z + last.s * (x1 - last.x) - at(x1)) > 1e-3)) runs.push({ x: x0, s, z: at(x0) }); }
  // A run no longer than one step lies across a turn.
  const real = runs.filter((r, i) => i === runs.length - 1 || runs[i + 1].x - r.x > 1.5 * step);
  const out: Vec2[] = [[a, real[0].z + real[0].s * (a - real[0].x)]];
  for (let i = 0; i + 1 < real.length; i++) { const p = real[i], q = real[i + 1], x = (q.z - q.s * q.x - p.z + p.s * p.x) / (p.s - q.s); if (Number.isFinite(x) && x > a && x < b) out.push([x, p.z + p.s * (x - p.x)]); }
  const e = real.at(-1)!;
  return [...out, [b, e.z + e.s * (b - e.x)]];
}

export function eavesPlan(e: EavesSettings, P: WallPlace, name = 'Carved eaves'): WallPlan {
  const k = detailScale(), top = P.levels.at(-1)!, ground = P.levels[0], over = P.over(e.wall), t = thick(1.8, 1.2), up = Math.max(0.4, 0.5 * k), cap = P.roof + 0.4 * k;
  if (P.open) throw Error(name + ' needs the roof: put it back, or take the boards off.');
  if (!P.plain) throw Error(name + ' goes along a flat, sloped, two-sided, hip, gambrel or mansard roof: choose another roof.');
  if (P.gutter(e.wall)) throw Error(name + ' hangs where the gutter over the ' + e.wall + ' wall is: take the gutters off, or choose another wall.');
  if (top.lean) throw Error(name + ' needs a top storey with upright walls.');
  if (over < P.relief + 1.2 * k + 0.4) throw Error(name + ' hangs from the edge of the roof: let the roof reach out at least ' + mm(Math.ceil((P.relief + 1.2 * k + 0.4) * 2) / 2) + ' mm over the ' + e.wall + ' wall.');
  if (e.deep < cap + 2 * k) throw Error(name + ' would not reach below the roof: make the boards at least ' + mm(Math.ceil((cap + 2 * k) * 10) / 10) + ' mm high.');
  const plane = (l: typeof top) => ({ front: l.oy, back: -(l.oy + l.depth), left: l.ox, right: -(l.ox + l.width) })[e.wall], start = (l: typeof top) => ({ front: l.ox, back: -(l.ox + l.width), left: -(l.oy + l.depth), right: l.oy })[e.wall];
  // From the wall of the ground floor, against which it is drawn: the top storey may stand out or lie back.
  const dx = start(top) - start(ground), dy = plane(top) - plane(ground), line = roofLine(P, e.wall).map(([x, z]): Vec2 => [x + dx, z]), y0 = over - dy + GAP, items: WallItem[] = [], on: OnWall[] = [], hang = e.deep - cap;
  const n = line.length - 1;
  for (let i = 0; i < n; i++) {
    const [p, q] = [line[i], line[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), c = (q[0] - p[0]) / L, s = (q[1] - p[1]) / L;
    if (L < 6 * k) continue;
    // u along the slope, v square to it, from the underside of the roof; a whole number of patterns, going on past both ends.
    const count = Math.max(1, Math.round(L / e.repeat)), step = L / count, more = Math.ceil((e.deep * 1.6) / step) + 1, at = ([u, v]: Vec2): Vec2 => [p[0] + u * c - v * s, p[1] + u * s + v * c];
    const pieces = cutAt(0, L, Array.from({ length: count - 1 }, (_, j) => (j + 1) * step), 180), which = n > 1 ? ', ' + (n === 2 ? ['left', 'right'][i] : 'length ' + (i + 1)) : '';
    pieces.forEach(([a, b], j) => items.push({
      key: 'board-' + (i + 1) + half(pieces, j).id, name: which + ' board' + half(pieces, j).name, role: 'frame', up: OUT, apart: [((i + (a + b) / 2 / L) / n - 0.5) * 24, -22, 6],
      make: (T) => {
        const { CrossSection } = T.wasm, high = e.deep, full = hang - (e.edge === 'straight' ? 0 : Math.min(high, step) * 0.45), size = Math.min(step * 0.62, full * 0.7), mid = -full * 0.5, holes = [];
        if (e.cut !== 'none' && size > 1.3) for (let m = -more; m < count + more; m++) { const u = (m + 0.5) * step; holes.push(isCutOut(e.cut) ? cutOut(T.wasm, T.own, e.cut, [u, mid], size * 1.15) : T.own(T.own(CrossSection.circle(size * 0.4, 20)).translate([u, mid]))); }
        // Where a pattern would not leave enough round a shape, there is none: the ends of the board stay whole.
        const shape = valance(T, e.edge, -more * step, L + more * step, cap, high, step), room = T.poly([[a ? a + 0.05 : -1e3, -1e3], [b < L ? b - 0.05 : 1e3, -1e3], [b < L ? b - 0.05 : 1e3, 1e3], [a ? a + 0.05 : -1e3, 1e3]]);
        const ends = T.poly(rect(p[0] + (i ? 0.05 : 0), -1e4, q[0] - (i < n - 1 ? 0.05 : 0), 1e4)), open = (cs: ReturnType<typeof T.poly>) => T.own(T.own(cs.offset(-0.43, 'Miter', 2)).offset(0.43, 'Miter', 2)), lay = (cs: ReturnType<typeof T.poly>) => open(T.own(T.own(cs.transform([c, s, 0, -s, c, 0, p[0], p[1], 1])).intersect(ends)));
        const clear = T.own(ends.offset(-1.1 * Math.max(0.8, k), 'Miter', 2)), cuts = holes.map((h) => T.own(T.own(h.transform([c, s, 0, -s, c, 0, p[0], p[1], 1])))).filter((h) => T.own(h.subtract(clear)).isEmpty() && T.own(h.intersect(T.own(T.own(room.transform([c, s, 0, -s, c, 0, p[0], p[1], 1])).offset(-0.9, 'Miter', 2)))).area() > h.area() * 0.999);
        const board = lay(T.own(shape.intersect(room))).decompose().map((q) => T.own(q)).sort((q, r) => r.area() - q.area())[0], face = cuts.length ? T.own(board.subtract(T.own(CrossSection.union(cuts)))) : board, strip = lay(T.own(T.poly(rect(-more * step, cap - Math.min(1.9 * k + 0.2, e.deep * 0.3), L + more * step, cap)).intersect(room)));
        return T.union(timber(T, standing(T, face, y0, t), e.colour), touch(T, standing(T, strip, y0 + t - 0.05, up + 0.05), e.second));
      },
    }));
    // What it covers of the wall, in steps along the slope.
    const parts = Math.abs(s) > 0.02 ? 6 : 1;
    for (let j = 0; j < parts; j++) { const [u0, u1] = [j, j + 1].map((v) => (v * L) / parts), z = [at([u0, 0])[1], at([u1, 0])[1]]; on.push([at([u0, 0])[0], Math.min(...z) - hang / Math.max(0.3, c), at([u1, 0])[0], Math.max(...z) + cap / Math.max(0.3, c)]); }
  }
  if (!items.length) throw Error(name + ' has no edge long enough for it over the ' + e.wall + ' wall.');
  const point = line.slice(1, -1).reduce<Vec2 | null>((m, p) => (!m || p[1] > m[1] ? p : m), null), gable = point && n === 2 && point[1] > line[0][1] + 2 && point[1] > line[2][1] + 2 ? point : null;
  let deep = y0 + t + up;
  if (gable && e.finial !== 'none') {
    const [x, z] = gable, w = thick(2.6, 1.6), f = thick(1.6, 1.2), s = Math.abs((gable[1] - line[0][1]) / (gable[0] - line[0][0])), foot = z - hang * Math.hypot(1, s) - 3 * k, tip = z + cap * Math.hypot(1, s), h = e.finial === 'spike' ? 15 * k : e.finial === 'cross' ? 13 * k : 7 * k;
    items.push({
      key: 'finial', name: ', finial', role: 'frame', up: OUT, apart: [0, -30, 16],
      make: (T) => {
        const disc = (v: number, r: number) => T.own(T.own(T.wasm.CrossSection.circle(r, 32)).translate([x, v])), stem = T.poly(rect(x - w / 2, foot, x + w / 2, tip + (e.finial === 'ball' ? 2 * k : h * 0.5))), bits = [stem, T.poly([[x - w * 0.8, foot], [x, foot - w * 1.1], [x + w * 0.8, foot], [x, foot + w * 1.1]])], r = Math.max(1.5, 2.1 * k);
        if (e.finial === 'ball') bits.push(disc(tip + 2 * k + r * 0.8, r * 1.25), T.poly(rect(x - w * 0.85, tip + 1.2 * k, x + w * 0.85, tip + 2.2 * k)));
        else if (e.finial === 'cross') { const a = Math.max(1.4, 1.7 * k); bits.push(T.poly(rect(x - a / 2, tip, x + a / 2, tip + h)), T.poly(rect(x - h * 0.3, tip + h * 0.62 - a / 2, x + h * 0.3, tip + h * 0.62 + a / 2))); }
        else bits.push(disc(tip + h * 0.34, r), T.poly([[x - w * 0.45, tip + h * 0.4], [x + w * 0.45, tip + h * 0.4], [x + 0.45, tip + h], [x - 0.45, tip + h]]));
        const all = T.own(T.wasm.CrossSection.union(bits));
        return timber(T, standing(T, all, y0 + t + up + 0.1, f), e.second);
      },
    });
    deep += f + 0.1;
    on.push([x - 4 * k, foot - w, x + 4 * k, tip + h]);
  }
  if (e.timbers !== 'none') {
    const room = Math.max(5 * k, 3.6);
    if (over < room) throw Error(name + ' has no room for timbers under a roof that reaches out ' + mm(over) + ' mm: let it reach out at least ' + mm(Math.ceil(room * 10) / 10) + ' mm, or choose None for the timbers.');
    const side = e.wall === 'front' || e.wall === 'back', long = side ? top.width : top.depth, holes = P.holes(e.wall, P.levels.length - 1).map(([x0, z0, x1, z1]): OnWall => [x0 + dx, z0, x1 + dx, z1]), m = 3 * k, reach = over - 0.5;
    const turns = line.slice(1, -1).map(([x]) => x).filter((x) => x > dx + 8 * k && x < dx + long - 8 * k), stops = [dx + m, ...turns, dx + long - m];
    const at = stops.flatMap((x, i) => { const next = stops[i + 1]; if (next === undefined) return [x]; const q = Math.max(1, Math.round((next - x) / e.apart)); return Array.from({ length: q }, (_, j) => x + (j * (next - x)) / q); });
    const wall = carriers({ from: dx, to: dx + long, count: at.length, at, top: (u) => Math.min(P.under(e.wall, u - dx, 0), P.under(e.wall, u - dx, over)) - 0.3, reach, low: top.floor + 2 * k, holes, colour: e.beams, name, braced: e.timbers === 'braced', else: 'choose Ends of beams or None for the timbers.' });
    for (const p of wall.items) { const make = p.make; items.push(dy ? { ...p, make: (T) => T.own(make(T).translate([0, dy, 0])) } : p); }
  }
  for (const box of on) checkJuts(name, P, e.wall, box, y0 - 0.3);
  return { items, from: line[0][0], to: line.at(-1)![0], deep: deep + 0.1, mirrored: false, at: 0, high: [Math.min(...on.map((q) => q[1])), Math.max(...on.map((q) => q[3]))], on };
}
