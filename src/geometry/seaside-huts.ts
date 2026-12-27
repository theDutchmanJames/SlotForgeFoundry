// A row of beach huts, a kind made of settings (plain-kind.ts): small wooden
// houses with a gable to the front, striped or plain, each in a colour of its
// own, on a deck with a step, with a carved gable over a porch and a number.
// x along the row, y back from the front, z up. The huts print standing, their
// roofs on their ends, the porches flat.
import { valance } from './paddock-awning.ts';
import { cloth, dyed } from './paddock-awning.ts';
import { LETTERING, fitHeight, raisedText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, O, REAR, X, Y, Z, rect, thick } from './plain-shapes.ts';
import { clean } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export type BeachHuts = { kind: 'beachhuts'; huts: number; width: number; depth: number; high: number; rise: number; gap: number; base: number; porch: number; colour: string; stripes: string; edge: string; numbers: boolean; firstNumber: number; roof: string }
const KIND = 'Beach huts', MIXED = ['blue', 'red', 'green', 'yellow', 'orange'];
const COLOURS: [string, string][] = [['mixed', 'Each its own'], ['blue', 'Blue'], ['red', 'Red'], ['green', 'Green'], ['yellow', 'Yellow'], ['orange', 'Orange'], ['white', 'White'], ['wood', 'Bare wood']];
const plan = (t: BeachHuts) => { const k = detailScale(), wall = thick(1.8, 1.4), tr = thick(1.9, 1.4), side = 1.6 * k, slope = t.rise / (t.width / 2), len = Math.hypot(1, slope); return { k, wall, tr, side, slope, up: tr * len, tp: thick(1.8, 1.3), z1: t.base + t.high, step: t.width + t.gap, front: t.porch, tread: t.base > 4 * k ? 8 * k : 0 }; };

const doorHigh = (t: BeachHuts) => Math.min(t.high * 0.92, 48 * detailScale());
/** The middle of a number: over the door, on a plate that stays under the slopes of the roof. */
const numberAt = (t: BeachHuts, size: number) => t.porch ? t.base + t.high + size * 0.2 : t.base + doorHigh(t) + 1.2 * detailScale() + size * 0.8;
/** How high the number of a hut can be; 0 where there is no room for one. */
function numberSize(t: BeachHuts, i: number): number {
  const p = plan(t), text = String(t.firstNumber + i);
  for (let s = fitHeight(text, t.width * 0.5, Math.min(LETTERING.height[1], 9 * p.k)); s >= 2; s -= 0.2) if (numberAt(t, s) + s * 0.72 + 1 < p.z1 + t.rise - (s * 0.62 * text.length + 0.8 * p.k) * p.slope) return s;
  return 0;
}

function hut(t: BeachHuts, i: number): PlainPart[] {
  const p = plan(t), { k, wall, z1, slope } = p, x0 = p.side + i * p.step, x1 = x0 + t.width, xm = (x0 + x1) / 2, D = t.depth, of = t.huts > 1 ? ' ' + (i + 1) : '', id = t.huts > 1 ? '-' + (i + 1) : '', main = t.colour === 'mixed' ? MIXED[i % MIXED.length] : t.colour, other = main === 'white' ? 'blue' : 'white', base = t.base;
  const gable = (y0: number, y1: number, by = 0) => T0((T) => T.sweep([[x0 + by, Math.max(0, base - 0.4)], [x1 - by, Math.max(0, base - 0.4)], [x1 - by, z1 + by * slope], [xm, z1 + t.rise], [x0 + by, z1 + by * slope]], X, Z, O, Y, y0, y1));
  const list: PlainPart[] = [{
    id: 'hut' + id, name: 'Hut' + of, role: 'wall', pose: 'up', apart: [(i - (t.huts - 1) / 2) * 10, 0, 0],
    make: (T) => {
      const lean = z1 + Math.max(0.2, (wall - 0.95) * slope), shell = T.minus(gable(0, D)(T), T.box(x0 + wall, wall, base + Math.max(1.2, 1.6 * k), x1 - wall, D - wall, z1 + t.rise + 1), T.box(x0, -1, z1 + t.rise - Math.max(0.7, k), x1, D + 1, 1e3), T.box(x0 - 1, wall, lean, x0 + wall + 0.1, D - wall, 1e3), T.box(x1 - wall - 0.1, wall, lean, x1 + 1, D - wall, 1e3)), skin = 0.55, m = Math.max(4, 2 * Math.round(t.width / (2 * Math.max(2.8, 5 * k)))), w = t.width / m, md = Math.max(4, 2 * Math.round(D / (2 * w))), wd = D / md, joint = 0.22, stripes: Manifold[] = [], joints: Manifold[] = [];
      const lines = t.stripes === 'level' ? Math.max(3, Math.round((t.high + t.rise) / Math.max(2.8, 5 * k))) : 0, h = lines ? (t.high + t.rise) / lines : 0;
      if (lines) for (let j = 0; j < lines; j++) { const a = base + j * h; if (j) joints.push(...[[x0 - 1, -1, x1 + 1, skin * 0.7], [x0 - 1, D - skin * 0.7, x1 + 1, D + 1], [x0 - 1, -1, x0 + skin * 0.7, D + 1], [x1 - skin * 0.7, -1, x1 + 1, D + 1]].map(([a0, b0, a1, b1]) => T.own(T.wasm.Manifold.hull(slit(a0, b0, a1, b1, a, x0, x1, D))))); if (j % 2) stripes.push(T.box(x0 - 1, -1, a, x1 + 1, D + 1, a + h)); }
      else {
        for (let j = 1; j < m; j++) joints.push(T.box(x0 + j * w - joint, -1, base + 0.6, x0 + j * w + joint, 0.45, z1 + t.rise), T.box(x0 + j * w - joint, D - 0.45, base + 0.6, x0 + j * w + joint, D + 1, z1 + t.rise));
        for (let j = 1; j < md; j++) joints.push(T.box(x0 - 1, j * wd - joint, base + 0.6, x0 + 0.45, j * wd + joint, 1e3), T.box(x1 - 0.45, j * wd - joint, base + 0.6, x1 + 1, j * wd + joint, 1e3));
        if (t.stripes === 'upright') { for (let j = 0; j < m; j++) if (j % 2 === 0 ? j < m / 2 : j >= m / 2) { const q = j < m / 2 ? j : j; stripes.push(T.box(x0 + q * w, -1, 0, x0 + (q + 1) * w, skin, 1e3), T.box(x0 + q * w, D - skin, 0, x0 + (q + 1) * w, D + 1, 1e3)); } for (let j = 1; j < md; j += 2) stripes.push(T.box(x0 - 1, j * wd, 0, x0 + skin, (j + 1) * wd, 1e3), T.box(x1 - skin, j * wd, 0, x1 + 1, (j + 1) * wd, 1e3)); }
      }
      let body = cloth(T, shell, main);
      if (stripes.length) { const zone = T.minus(T.union(...stripes), T.box(x0 + skin, skin, -1, x1 - skin, D - skin, 1e3)), paint = T.own(shell.intersect(zone)); if (!paint.isEmpty()) body = T.union(T.minus(body, zone), dyed(T, paint, other)); }
      const bits: Manifold[] = [T.minus(body, ...joints)];
      // The deck it stands on goes on under the porch, with a step before it.
      if (base > 0.5) bits.push(dyed(T, T.box(x0, -p.front, 0, x1, D, base), 'wood'));
      if (p.tread) bits.push(dyed(T, T.box(xm - t.width * 0.26, -p.front - p.tread, 0, xm + t.width * 0.26, -p.front + 0.1, base * 0.5), 'wood'));
      // A double door with panels, standing out from the boards, its head a gable so that nothing hangs over.
      const dw = Math.min(t.width * 0.5, 27 * k), dh = doorHigh(t), o = Math.max(0.5, 0.7 * k), frame: Ring = [[xm - dw / 2 - 1.2 * k, base - 0.05], [xm + dw / 2 + 1.2 * k, base - 0.05], [xm + dw / 2 + 1.2 * k, base + dh], [xm - dw / 2 - 1.2 * k, base + dh]], face = T.poly(frame), leaves = [-1, 1].map((d) => T.poly(rect(xm + (d < 0 ? -dw / 2 : 0.3), base + 0.8 * k, xm + (d < 0 ? -0.3 : dw / 2), base + dh - 1.2 * k))), rim = T.own(face.subtract(T.own(T.wasm.CrossSection.union(leaves)))), raised = (cs: ReturnType<Tools['poly']>, y: number, tint: string) => bits.push(dyed(T, leanUp(T, cs, y), tint));
      raised(face, o * 0.6, main === 'wood' ? 'green' : other === 'white' && t.stripes !== 'none' ? main : other);
      raised(rim, o, 'white');
      if (t.numbers && !t.porch) { const text = String(t.firstNumber + i), size = numberSize(t, i); if (size) { const zt = numberAt(t, size); bits.push(dyed(T, leanUp(T, T.poly(rect(xm - size * 0.62 * text.length - 0.8 * k, zt - size * 0.72, xm + size * 0.62 * text.length + 0.8 * k, zt + size * 0.72)), 0.35), 'white'), dyed(T, T.own(T.own(raisedText(T.wasm, T.own, text, size, [xm, zt], -0.1, 0.45).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, -0.35, 0, 1])).warp(up)), 'black')); } }
      return clean(T, T.minus(T.union(...bits), T.box(x0 - 9, -99, -99, x1 + 9, 999, 0)));
    },
  }, {
    id: 'roof' + id, name: 'Roof' + of, role: 'roof', pose: REAR, apart: [(i - (t.huts - 1) / 2) * 10, 0, 26],
    make: (T) => {
      // Two slopes in one, drawn as they lie over the walls; a roll at the ridge, battens or boards along it.
      const a = t.width / 2 + p.side, low = (u: number) => z1 + t.rise - u * slope + 0.08, len = Math.hypot(1, slope), n: Vec2 = [slope / len, 1 / len], out: Ring = [], m = Math.max(2, Math.round((a * len) / Math.max(3, 6.5 * k)));
      out.push([xm + a, low(a)]);
      const top = (u: number, h: number): Vec2 => [u + n[0] * h * 0, low(u) + p.up + h * len];
      if (t.roof === 'boards') { for (let j = 0; j < m; j++) { const u1 = a - (j * a) / m, u0 = a - ((j + 1) * a) / m; out.push([xm + u1, top(u1, 0.5 * k + 0.15)[1]], [xm + u0 + 0.01, top(u0 + 0.01, 0)[1]]); } }
      else { const f = Math.max(0.9, 1 * k); out.push([xm + a, top(a, 0)[1]]); for (let j = 0; j < m; j++) { const u = a - ((j + 0.5) * a) / m; if (u > f * 1.5) out.push([xm + u + f / 2, top(u + f / 2, 0)[1]], [xm + u + f / 2, top(u + f / 2, 0.6 * k)[1]], [xm + u - f / 2, top(u - f / 2, 0.6 * k)[1]], [xm + u - f / 2, top(u - f / 2, 0)[1]]); } }
      const right = out, left = right.map(([x, z]): Vec2 => [2 * xm - x, z]).reverse(), roll = Math.max(1, 1.4 * k), ring: Ring = [...right, [xm + roll, top(roll, 0)[1]], [xm + roll * 0.6, top(0, 0.9 * k)[1]], [xm - roll * 0.6, top(0, 0.9 * k)[1]], [xm - roll, top(roll, 0)[1]], ...left, [xm, low(0)]];
      return T.sweep(ring, X, Z, O, Y, -p.front - (t.porch ? 0.2 : 1.4 * k), D + 1.4 * k);
    },
  }];
  if (t.porch) list.push({
    id: 'porch' + id, name: 'Porch' + of, role: 'frame', pose: FRONT, apart: [(i - (t.huts - 1) / 2) * 10, -20, 0],
    make: (T) => {
      // Posts, a beam, and a carved board up each slope of the gable, one flat frame under the front of the roof.
      const { CrossSection } = T.wasm, post = Math.max(1.8, 3.2 * k), y0 = -p.front + 0.1, low = (u: number) => z1 + t.rise - u * slope - 0.02, h = t.width / 2, deep = Math.max(3, 7 * k), beam = Math.max(1.6, 2.8 * k), shapes = [T.poly(rect(xm - h, base + 0.05, xm - h + post, low(h))), T.poly(rect(xm + h - post, base + 0.05, xm + h, low(h))), T.poly(rect(xm - h, low(h) - beam, xm + h, low(h)))], L = Math.hypot(h, t.rise), c = h / L, s = t.rise / L;
      for (const d of [-1, 1]) { const flat = t.edge === 'straight' ? T.poly(rect(-9, -deep, L + 9, 0)) : valance(T, t.edge, -L, 2 * L, 0, deep, L / Math.max(3, Math.round(L / (6 * k)))); shapes.push(T.own(T.own(flat.transform([d * c, -s, 0, d * -s * -1, c, 0, xm, low(0), 1])).intersect(T.poly([[xm, low(0)], [xm + d * h, low(h)], [xm + d * h, low(h) - beam], [xm, low(h) - beam]])))); }
      // Brackets in the corners, and a king post under the point.
      const q = Math.min(9 * k, h * 0.4); for (const d of [-1, 1]) shapes.push(T.poly([[xm + d * (h - post + 0.1), low(h) - beam + 0.1], [xm + d * (h - post - q), low(h) - beam + 0.1], [xm + d * (h - post + 0.1), low(h) - beam - q]]));
      shapes.push(T.poly(rect(xm - post * 0.45, low(h) - beam, xm + post * 0.45, low(0) - deep * 0.3)));
      // The number of the hut on a plate in the middle of the beam.
      const text = String(t.firstNumber + i), size = t.numbers ? numberSize(t, i) : 0, zt = low(h) - beam / 2 + size * 0.2, plate = size ? T.poly(rect(xm - size * 0.62 * text.length - 0.8 * k, zt - size * 0.72, xm + size * 0.62 * text.length + 0.8 * k, zt + size * 0.72)) : null;
      if (plate) shapes.push(plate);
      const roof = T.poly([[xm - h, 0], [xm + h, 0], [xm + h, low(h)], [xm, low(0)], [xm - h, low(h)]]), cs = T.own(T.own(CrossSection.union(shapes)).intersect(roof));
      const frame = cloth(T, T.sweep(cs, X, Z, O, Y, y0, y0 + p.tp), 'white');
      return plate ? T.union(frame, dyed(T, T.own(raisedText(T.wasm, T.own, text, size, [xm, zt], -0.1, 0.5).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, y0, 0, 1])), 'black')) : frame;
    },
  });
  return list;
}
/** Something drawn with the tools once they are there. */
const T0 = (f: (T: Tools) => Manifold) => f;
/** Raised from the front of a hut by `y`, its undersides sloped. */
const leanUp = (T: Tools, cs: ReturnType<Tools['poly']>, y: number) => T.own(T.sweep(cs, X, Z, O, FRONT, -0.3, y).warp(up));
const up = (q: Vec3) => { q[2] -= q[1] * 1.05; };
/** A slit round a hut between two boards that lie level, its upper side sloped. */
const slit = (a0: number, b0: number, a1: number, b1: number, z: number, x0: number, x1: number, D: number): Vec3[] => {
  const w = 0.22, d = 0.5, front = b1 < 1, back = b0 > D - 1, left = a1 < x0 + 1;
  const deep = (up: number): [number, number, number, number] => [left ? a0 : front || back ? a0 : a0 + up, front || left ? b0 : back ? b0 + up : b0, left ? a1 - up : a1, front ? b1 - up : b1];
  const [p0, q0, p1, q1] = deep(0), [r0, s0, r1, s1] = deep(d);
  void x1;
  return [...[[p0, q0], [p1, q0], [p1, q1], [p0, q1]].flatMap(([x, y]): Vec3[] => [[x, y, z - w], [x, y, z + w]]), ...[[r0, s0], [r1, s0], [r1, s1], [r0, s1]].map(([x, y]): Vec3 => [x, y, z + w + d])];
};

export const beachHuts = plainKind<BeachHuts>({
  kind: 'beachhuts', title: KIND, hint: 'A row of small wooden huts, striped, each in a colour of its own.',
  defaults: { kind: 'beachhuts', huts: 4, width: 54, depth: 62, high: 54, rise: 27, gap: 9, base: 7, porch: 18, colour: 'mixed', stripes: 'upright', edge: 'scallops', numbers: true, firstNumber: 7, roof: 'boards' },
  limits: { huts: [1, 12], width: [24, 120], depth: [20, 150], high: [24, 110], rise: [8, 80], gap: [4, 80], base: [0, 60], porch: [0, 60], firstNumber: [1, 990] }, counts: ['huts', 'firstNumber'],
  fields: [['huts', 'Huts in a row'], ['width', 'Each one wide'], ['depth', 'Deep'], ['high', 'Height of the walls'], ['rise', 'The roof rises'], ['gap', 'Between two huts'], ['base', 'Deck under them, high'], ['porch', 'Porch, deep (0: none)'], ['edge', 'Edge of the porch', [['straight', 'Straight'], ['scallops', 'Scalloped'], ['points', 'Pointed']]], ['colour', 'Colour', COLOURS], ['stripes', 'Boards', [['upright', 'Upright, striped'], ['level', 'Level, striped'], ['none', 'Upright, one colour']]], ['roof', 'Roof', [['boards', 'Boards'], ['battens', 'Felt with battens']]], ['numbers', 'Numbers over the doors'], ['firstNumber', 'The first number']],
  check: (t) => {
    const p = plan(t);
    if (t.gap < 2 * p.side + 0.4) throw Error(KIND + ': their roofs would touch: leave at least ' + Math.ceil((2 * p.side + 0.4) * 10) / 10 + ' mm between them.');
    if (t.rise > t.width * 1.2) throw Error(KIND + ': the roofs are too steep: let them rise at most ' + Math.floor(t.width * 1.2) + ' mm.');
    if (t.porch && t.porch < 3 * p.k + p.tp) throw Error(KIND + ': the porch is too shallow: at least ' + Math.ceil(3 * p.k + p.tp) + ' mm deep, or none (0).');
    if (t.porch && t.base < 0.8) throw Error(KIND + ': a porch needs a deck to stand on: at least 1 mm high.');
    if (t.numbers && Array.from({ length: t.huts }, (_, i) => numberSize(t, i)).some((s) => !s)) throw Error(KIND + ': there is no room for the numbers over the doors: let the roofs rise more, make the huts wider, or leave the numbers out.');
    if (t.depth + t.porch + p.tread > 186) throw Error(KIND + ': they are too deep for the plate: make them or their porches less deep.');
    if (p.step * t.huts > 1500 * Math.max(1, p.k)) throw Error(KIND + ': the row is too long for one kit: take fewer huts.');
  },
  parts: (t) => Array.from({ length: t.huts }, (_, i) => hut(t, i)).flat(),
  footprint: (t) => { const p = plan(t); return [0, -p.front - Math.max(p.tread, 1.6 * p.k), 2 * p.side + p.step * (t.huts - 1) + t.width, t.depth + 1.6 * p.k]; },
  feet: (t) => { const p = plan(t); return Array.from({ length: t.huts }, (_, i): Ring => {
    // Its deck, with the step before it.
    const x0 = p.side + i * p.step, x1 = x0 + t.width, y = -p.front, s0 = (x0 + x1) / 2 - t.width * 0.26, s1 = (x0 + x1) / 2 + t.width * 0.26;
    return [...(p.tread ? [[x0, y], [s0, y], [s0, y - p.tread], [s1, y - p.tread], [s1, y], [x1, y]] as Ring : [[x0, y], [x1, y]] as Ring), [x1, t.depth], [x0, t.depth]];
  }); },
  about: (t, fmt) => 'A row of ' + t.huts + ' beach hut' + (t.huts > 1 ? 's' : '') + ', each ' + fmt(t.width) + ' wide and ' + fmt(t.depth) + ' deep.',
  steps: (t) => [...(t.porch ? ['Stand the porch upright on the front edge of the deck.'] : []), 'Glue the roof on the walls' + (t.porch ? ' and the porch' : '') + '; leave it loose if you want to get inside.', 'Set the huts in a row, ' + (t.gap > 0 ? 'a little apart.' : 'side by side.')],
  printing: 'The huts stand as they are, open at the top; the roofs stand on their ends and the porches lie flat. Nothing needs supports.',
});
