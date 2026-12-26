// Bridges over the track for spectators, in three styles: hung from cables
// between two towers, a covered timber bridge, and an iron bow with hangers.
// The sides are flat frames that carry all the detail; they stand along the
// deck on two brick piers, with a flight of steps at each end. x across the
// track from its edge, y along it, z up. Nothing needs supports.
import { WALL_TEXTURES, WEAR_LIMITS, painted } from './building-texture.ts';
import { barRing } from './lattice.ts';
import { checkText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { boxFaces, dressWalls } from './wall-finish.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, board, half, halves, rect, thick } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2 } from '../types.ts';

type TrackBridge = { kind: string; style: string; span: number; clearance: number; width: number; stairs: boolean; text: string; piers: string; sides: string; wear: number };
/** At 1:32: a pier's length, a step's rise and tread, the railing, the towers, the bow and the covered walls over the deck. */
const SIZE = { pier: 24, rise: 6, tread: 7, rail: 20, tower: 74, bow: 46, wall: 50 };
const steps = (t: TrackBridge) => Math.max(1, Math.ceil((t.clearance + thick(3)) / (SIZE.rise * detailScale())));
const run = (t: TrackBridge) => (t.stairs ? steps(t) * SIZE.tread * detailScale() + 0.2 : 0);
export const trackBridge = plainKind<TrackBridge>({
  kind: 'trackbridge',
  title: 'Track bridge',
  hint: 'A bridge over the track for spectators, in three styles: a suspension bridge, a covered timber bridge or an iron bow. The width between the piers is the clear width for the track and its borders. The sides print flat; one longer than the plate comes in two halves, cut in different places so that they hold each other.',
  defaults: { kind: 'trackbridge', style: 'suspension', span: 240, clearance: 90, width: 44, stairs: true, text: '', piers: 'brick', sides: 'boards', wear: 0 },
  limits: { span: [80, 290], clearance: [50, 130], width: [24, 90], wear: WEAR_LIMITS },
  fields: [['style', 'Style', [['suspension', 'Suspension bridge'], ['covered', 'Covered timber bridge'], ['bow', 'Iron bow']]], ['span', 'Width between the piers'], ['clearance', 'Height under the bridge'], ['width', 'Width of the bridge'], ['piers', 'Piers of', WALL_TEXTURES], ['sides', 'Sides of', WALL_TEXTURES, ['style', 'covered']], ['wear', 'Wear'], ['stairs', 'Steps at both ends'], ['text', 'Name on both sides']],
  check: (t) => checkText(t.text, 'The name'),
  footprint: (t) => { const p = SIZE.pier * detailScale() + run(t), e = 2.4 * detailScale() + 1; return [-p, -e - 3 * detailScale(), t.span + p, t.width + e + 3 * detailScale()]; },
  feet: (t) => { const p = SIZE.pier * detailScale() + run(t), e = 1.6 * detailScale(); return [rect(-p, -e, 0, t.width + e), rect(t.span, -e, t.span + p, t.width + e)]; },
  over: (t) => t.clearance,
  parts(t) {
    const k = detailScale(), S = t.span, W = t.width, C = t.clearance, P = SIZE.pier * k, d = thick(3), s = thick(3, 2), b = thick(1.8, 1.4), post = thick(2.6, 1.8), x0 = -P + 0.1, x1 = S + P - 0.1, zd = C + d, rail = zd + SIZE.rail * k, list: PlainPart[] = [];
    const covered = t.style === 'covered', role = covered ? 'wall' : 'frame', wall = zd + SIZE.wall * k;
    // The piers: brick courses, a stone cap; they and the steps print standing.
    for (const q of [0, 1]) {
      const a = q ? S : -P, c = a + P;
      list.push({
        id: 'pier-' + (q + 1), name: 'Bridge pier ' + (q + 1), role: 'wall', pose: 'up', apart: [q ? 14 : -14, 0, 0],
        make: (T) => {
          const cap = 4 * k, high = C - cap, course = 4 * k, cuts: Manifold[] = [], e = 0.4, f = q ? c : c - 0.2;
          for (let j = 1; j * course < high - 1; j++) cuts.push(T.minus(T.box(a - 1, -1, j * course - 0.25, c + 1, W + 1, j * course + 0.25), T.box(a + (q ? 0.2 : 0) + e, e, 0, f - e, W - e, C)));
          for (let j = 0; j * course < high - 1; j++) for (let x = a + (j % 2 ? 4 : 8) * k; x < c - 2 * k; x += 8 * k) cuts.push(T.box(x - 0.25, -1, j * course + 0.2, x + 0.25, e, Math.min(high, (j + 1) * course)), T.box(x - 0.25, W - e, j * course + 0.2, x + 0.25, W + 1, Math.min(high, (j + 1) * course)));
          const left = a + (q ? 0.2 : 0), pier = T.box(left, 0, 0, f, W, high + 0.01);
          return T.union(t.piers === 'brick' && !t.wear ? T.minus(pier, ...cuts) : dressWalls(T, pier, t.piers, { thick: Math.min(P, W) / 2, wear: t.wear }, boxFaces('pier-' + q, left, 0, f, W, [0, high])), painted(T.own, T.box(a + (q ? 0.2 : 0), 0, high, f, W, C), 'trim'));
        },
      });
      if (t.stairs)
        list.push({
          id: 'steps-' + (q + 1), name: 'Steps ' + (q + 1), role: 'buildingBase', pose: 'up', apart: [q ? 34 : -34, 0, 0],
          make: (T) => {
            // One outline: treads above, a pointed arch under them where there is room.
            const n = steps(t), rise = zd / n, tread = SIZE.tread * k, out: Ring = [[0, 0]], side = 2 * k, long = n * tread;
            for (let j = 0; j < n; j++) out.push([j * tread, zd - j * rise], [(j + 1) * tread, zd - j * rise]);
            out.push([long, 0]);
            const flat = T.poly(out.map(([u, v]): Vec2 => [q ? S + P + 0.1 + u : -P - 0.1 - u, v])), aw = long * 0.42, ah = Math.min(zd * 0.5, zd - aw / 2 - 12 * k), au = long * 0.1;
            const arch: Ring = [[au, -1], [au + aw, -1], [au + aw, ah - aw / 2], [au + aw / 2, ah], [au, ah - aw / 2]];
            const body = T.sweep(ah - aw / 2 > 2 ? T.own(flat.subtract(T.poly(arch.map(([u, v]): Vec2 => [q ? S + P + 0.1 + u : -P - 0.1 - u, v])))) : flat, X, Z, O, Y, 0.1, W - 0.1);
            // Low kerbs along both sides, stepped with the treads.
            const kerbs = Array.from({ length: n }, (_, j) => [0.1, W - side - 0.1].map((y) => { const u0 = j * tread, u1 = (j + 1) * tread; return q ? T.box(S + P + 0.1 + u0, y, 0.5 + (n - 1 - j) * rise, S + P + 0.1 + u1, y + side, zd - j * rise + 3 * k) : T.box(-P - 0.1 - u1, y, 0.5 + (n - 1 - j) * rise, -P - 0.1 - u0, y + side, zd - j * rise + 3 * k); })).flat();
            return T.union(body, painted(T.own, T.union(...kerbs), 'trim'));
          },
        });
    }
    const boards = halves(x0, x1);
    for (const [c, [a, e]] of boards.entries()) {
      const h = half(boards, c);
      list.push({
        id: 'deck' + h.id, name: 'Deck' + h.name, role: 'buildingBase', pose: 'up', apart: [c ? 6 : boards.length > 1 ? -6 : 0, 0, 12],
        make: (T) => { const cuts: Manifold[] = []; for (let x = a + 6 * k; x < e - 2 * k; x += 6 * k) cuts.push(T.box(x - 0.25, 0, zd - 0.4, x + 0.25, W, zd + 1)); return T.minus(T.box(a, s + 0.1, C + 0.05, e, W - s - 0.1, zd), ...cuts); },
      });
    }
    /** The outline of a side: x along the bridge, z up. */
    const side = (T: Tools, joins: number[]) => {
      const jamb = post * 1.8, rings: Ring[] = [], low = C + 0.05, chord = zd + 2 * k, L = x1 - x0, bar = (p: Vec2, q: Vec2, w = b) => rings.push(barRing(p, q, w));
      rings.push(rect(x0, low, x1, chord));
      // At a join a post twice as wide, to give both ends something to glue.
      for (const x of joins) rings.push(rect(x - jamb / 2, low, x + jamb / 2, covered ? wall : rail));
      if (covered) {
        // Posts, a boarded breast, open bays with a cross under the eaves beam.
        const n = Math.max(3, Math.round(L / (24 * k))), p = (L - post) / n, sill = zd + 17 * k;
        rings.push(rect(x0, low, x1, sill), rect(x0, wall - 4 * k, x1, wall));
        for (let j = 0; j <= n; j++) { const x = x0 + j * p; rings.push(rect(x, low, x + post, wall)); if (j < n) { bar([x + post / 2, sill], [x + p + post / 2, wall - 4 * k]); bar([x + p + post / 2, sill], [x + post / 2, wall - 4 * k]); } }
        return T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r))));
      }
      // The railing: a hand rail, posts with a cross between them.
      const n = Math.max(4, Math.round(L / (15 * k))), p = (L - post) / n;
      rings.push(rect(x0, rail - 2.4 * k, x1, rail));
      for (let j = 0; j <= n; j++) { const x = x0 + j * p; rings.push(rect(x, low, x + post, rail)); if (j < n) { bar([x + post / 2, chord], [x + p + post / 2, rail - 1.2 * k]); bar([x + p + post / 2, chord], [x + post / 2, rail - 1.2 * k]); } }
      const curve = (f: (u: number) => number, a: number, e: number, w: number) => { const N = 40, at = (j: number): Vec2 => { const u = j / N; return [a + (e - a) * u, f(u)]; }; for (let j = 0; j < N; j++) rings.push(barRing(at(j), at(j + 1), w), ...(j ? [[-1, 1, 1, -1].map((g, i): Vec2 => [at(j)[0] + (g * w) / 2.6, at(j)[1] + ((i < 2 ? -1 : 1) * w) / 2.6])] : [])); };
      if (t.style === 'bow') {
        // An arch in two ribs with a web, hangers down to the rail.
        const top = SIZE.bow * k + (S * 0.06), outer = (u: number) => chord + 4 * u * (1 - u) * top, inner = (u: number) => outer(u) - Math.min(8 * k, 4 * u * (1 - u) * 26 * k), a = x0 + 3 * k, e = x1 - 3 * k, m = Math.max(6, 2 * Math.round(L / (28 * k)));
        for (const x of joins) rings.push(rect(x - jamb / 2, rail - 1, x + jamb / 2, outer((x - a) / (e - a))));
        curve(outer, a, e, thick(2.8, 1.8)); curve(inner, a, e, b);
        for (let j = 1; j < m; j++) { const u = j / m, x = a + (e - a) * u, u1 = (j + 1) / m; if (inner(u) > rail) rings.push(rect(x - b / 2, rail - 1, x + b / 2, outer(u))); if (j < m - 1) bar([x, j % 2 ? inner(u) : outer(u)], [a + (e - a) * u1, j % 2 ? outer(u1) : inner(u1)]); }
      } else {
        // Two towers on the piers, the cable from top to top and down to both ends.
        const tw = 7 * k, high = zd + SIZE.tower * k, xs = [-P / 2, S + P / 2], sag = rail + 3 * k, cable = (u: number) => sag + (high - 5 * k - sag) * (2 * u - 1) ** 2, m = Math.max(6, 2 * Math.round(S / (26 * k)));
        for (const x of xs) rings.push(rect(x - tw / 2, low, x + tw / 2, high), rect(x - tw / 2 - 1.4 * k, high - 3 * k, x + tw / 2 + 1.4 * k, high));
        curve(cable, xs[0], xs[1], thick(2.2, 1.6));
        for (let j = 1; j < m; j++) { const u = j / m, x = xs[0] + (xs[1] - xs[0]) * u; rings.push(rect(x - b / 2, rail - 1, x + b / 2, cable(u))); }
        bar([xs[0], high - 5 * k], [x0 + b / 2, rail - 1], thick(2.2, 1.6)); bar([xs[1], high - 5 * k], [x1 - b / 2, rail - 1], thick(2.2, 1.6));
      }
      return T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r))));
    };
    for (const q of [0, 1]) {
      // Cut off the middle, the two sides in different places: the deck, cut in its middle, holds them together.
      const cuts = halves(x0, x1, q ? 0.45 : 0.55);
      for (const [c, [a, e]] of cuts.entries()) {
        const h = half(cuts, c);
        list.push({
          id: 'side-' + (q + 1) + h.id, name: 'Side ' + (q + 1) + (h.name && ',' + h.name), role, pose: q ? REAR : FRONT, apart: [c ? 8 : cuts.length > 1 ? -8 : 0, q ? 20 : -20, 14],
          make: (T) => {
            const cut = T.own(side(T, cuts.slice(1).map(([x]) => x)).intersect(T.poly(rect(a, 0, e, C + 300 * k)))), body = T.sweep(cut, X, Z, O, Y, q ? W - s : 0, q ? W : s);
            if (!covered) return body;
            if (t.sides !== 'boards' || t.wear) return dressWalls(T, body, t.sides, { thick: s, wear: t.wear }, [boxFaces('side', a, 0, e, W, [C + 0.05, zd + 17 * k])[q ? 2 : 0]]);
            const joints: Manifold[] = [];
            for (let x = a + 5 * k; x < e - k; x += 5 * k) joints.push(T.box(x - 0.25, q ? W - 0.4 : -1, C, x + 0.25, q ? W + 1 : 0.4, zd + 16 * k));
            return T.minus(body, ...joints);
          },
        });
      }
      if (t.text)
        list.push({
          id: 'name-' + (q + 1), name: 'Name board ' + (q + 1), role: 'door', pose: q ? REAR : FRONT, apart: [0, q ? 34 : -34, 20],
          make: (T) => { const wide = Math.min(S * 0.6, 120 * k), e = thick(1.6), plate = board(T, [-wide / 2, C + 0.5, wide / 2, C + d + 13 * k], 0, e, t.text, true); return T.own((q ? T.own(plate.rotate([0, 0, 180])) : plate).translate([S / 2, q ? W + 0.05 + e : -0.05 - e, 0])); },
        });
    }
    if (t.style === 'suspension')
      for (const q of [0, 1])
        list.push({
          id: 'portal-' + (q + 1), name: 'Between the towers ' + (q + 1), role: 'frame', pose: q ? RIGHT : LEFT, apart: [q ? 10 : -10, 0, 30],
          make: (T) => {
            const x = q ? S + P / 2 : -P / 2, high = zd + SIZE.tower * k, y0 = s + 0.1, y1 = W - s - 0.1, z0 = high - 22 * k, z1 = high - 3 * k, m = thick(2.6, 1.8), e = thick(4, 2.4);
            const rings = [rect(y0, z0, y1, z0 + m), rect(y0, z1 - m, y1, z1), rect(y0, z0, y0 + m, z1), rect(y1 - m, z0, y1, z1), barRing([y0 + m / 2, z0 + m / 2], [y1 - m / 2, z1 - m / 2], b), barRing([y1 - m / 2, z0 + m / 2], [y0 + m / 2, z1 - m / 2], b)];
            return T.sweep(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))), Y, Z, O, X, x - e / 2, x + e / 2);
          },
        });
    if (t.style === 'bow') {
      // Flat ties between the tops of the two bows.
      const top = zd + 2 * k + SIZE.bow * k + S * 0.06;
      for (const [j, u] of [0.4, 0.5, 0.6].entries())
        list.push({ id: 'tie-' + (j + 1), name: 'Tie between the bows ' + (j + 1), role: 'frame', pose: 'up', apart: [0, 0, 40], make: (T) => { const x = x0 + 3 * k + (x1 - x0 - 6 * k) * u, z = top + (4 * u * (1 - u) - 1) * (SIZE.bow * k + S * 0.06) - 2 * k; return T.box(x - 1.6 * k, s + 0.1, z, x + 1.6 * k, W - s - 0.1, z + thick(2.4)); } });
    }
    if (covered) {
      const cuts = halves(x0 - 3 * k, x1 + 3 * k), high = Math.min(W * 0.36, 26 * k), o = 2.4 * k;
      for (const [c, [a, e]] of cuts.entries()) {
        const h = half(cuts, c);
        list.push({
          id: 'roof' + h.id, name: 'Roof' + h.name, role: 'roof', pose: 'up', apart: [c ? 10 : cuts.length > 1 ? -10 : 0, 0, 44],
          make: (T) => {
            // Solid to the ridge with rows of shingles: each row a small step.
            const n = Math.max(3, Math.round(high / (3.4 * k))), z = wall + 0.05, eave = thick(1.2), prof: Ring = [[-o, z], [W + o, z]], half2 = W / 2 + o;
            for (let j = 0; j < n; j++) { const y = W + o - (half2 * j) / n; prof.push([y, z + eave + (high * j) / n], [y - half2 / n + 0.01, z + eave + (high * (j + 0.8)) / n]); }
            for (let j = n - 1; j >= 0; j--) { const y = -o + (half2 * j) / n; prof.push([y + half2 / n - 0.01, z + eave + (high * (j + 0.8)) / n], [y, z + eave + (high * j) / n]); }
            return T.sweep(prof, Y, Z, O, X, a + (c ? 0.05 : 0), e - (c || cuts.length < 2 ? 0 : 0.05));
          },
        });
      }
    }
    return list;
  },
  about: (t, fmt) => ({ suspension: 'A suspension bridge', covered: 'A covered timber bridge', bow: 'An iron bow bridge' })[t.style] + ', ' + fmt(t.span) + ' mm between its piers and ' + fmt(t.clearance) + ' mm clear under it.',
  printing: 'The sides print flat; the piers, steps, deck and roof as they stand; no supports.',
  steps: (t) => [
    'Set the piers ' + t.span + ' mm apart' + (t.stairs ? ' and glue the steps to their outer ends.' : '.'), ...(halves(0, t.span + 2 * SIZE.pier).length > 1 ? ['Lay the halves of the deck end to end between the sides and glue all of it flat on the table: the joints lie in different places.'] : ['Glue a side along each edge of the deck.']),
    ...(t.style === 'suspension' ? ['Glue the crossed frames between the tops of the towers.'] : t.style === 'bow' ? ['Glue the ties between the tops of the bows.'] : ['Glue the roof on the walls.']), 'Set the bridge on the piers.', ...(t.text ? ['Glue the name boards on.'] : []),
  ],
});
