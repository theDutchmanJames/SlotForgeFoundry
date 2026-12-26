// Steelwork of a works yard, each kit made of settings: a bridge that carries
// pipes over the track, and an overhead crane on two rows of columns. Frames
// and girders are flat sheets (steelwork.ts) that print on their backs; pipes
// have a flat under them, where their curve would lean out too far to print.
import { WEAR_LIMITS } from './building-texture.ts';
import { LATTICES, archBracket, barRing, braceLines, type LatticeStyle } from './lattice.ts';
import { checkText, fitHeight, raisedText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, half, halves, rect, thick } from './plain-shapes.ts';
import { railingPanel, type RailingStyle } from './railing-panel.ts';
import { accent, coat, gusset, rivet, rivetRow, section, sheet, steelSheet, type Paint, type Sheet } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

/** How a trestle or a column is made: plain I-beams, or one of the lattices. */
export const FRAMES: readonly (readonly [string, string])[] = [['beam', 'I-beams'], ...LATTICES];
export const circle = ([u, v]: Vec2, r: number, n = 40): Ring => Array.from({ length: n }, (_, j): Vec2 => [u + r * Math.cos((j * 2 * Math.PI) / n), v + r * Math.sin((j * 2 * Math.PI) / n)]);

/** Two legs with what holds them apart, from u0 to u1 and from the foot to the top. */
export function trestle(s: Sheet, u0: number, u1: number, v0: number, v1: number, style: string, post: number, edge: number) {
  const k = detailScale(), bar = thick(1.8, 1.2), l = u0 + post / 2, r = u1 - post / 2, wide = u1 - u0 - 2 * post, size = Math.min(wide * 0.32, 7 * k), foot = 1.8 * k;
  for (const u of [l, r]) { section(s, [u, v0], [u, v1], post, edge); s.full.push(rect(u - post / 2 - 1.5 * k, v0, u + post / 2 + 1.5 * k, v0 + foot)); }
  // The beam across their heads.
  section(s, [u0, v1 - post * 0.6], [u1, v1 - post * 0.6], post * 1.2, edge);
  const top = v1 - post * 1.2, low = v0 + foot;
  if (style === 'beam') {
    const mid = v0 + (v1 - v0) * 0.45;
    section(s, [l, mid], [r, mid], post * 0.8, edge);
    for (const [u, du] of [[u0 + post, 1], [u1 - post, -1]] as const) { gusset(s, [u - du * 0.05, top + 0.05], du, -1, size * 1.4); gusset(s, [u - du * 0.05, mid - post * 0.4 + 0.05], du, -1, size * 0.8); gusset(s, [u - du * 0.05, mid + post * 0.4 - 0.05], du, 1, size * 0.8); }
    return;
  }
  const n = style === 'classic' ? 1 : Math.max(1, Math.round((top - low) / (Math.max(wide, 14 * k) * 1.05))), h = (top - low) / n;
  for (let j = 0; j < n; j++) {
    const a = low + j * h, b = a + h, e = post * 0.3, cell: [Vec2, Vec2, Vec2, Vec2] = [[u0 + post - e, a], [u1 - post + e, a], [u1 - post + e, b], [u0 + post - e, b]];
    for (const [p, q] of braceLines(style as LatticeStyle, cell, j)) s.bars.push(barRing(p, q, bar));
    if (style === 'arch') s.bars.push(...archBracket([[u0 + post, a], [u1 - post, a], [u1 - post, b], [u0 + post, b]], bar * 1.3));
    if (j) section(s, [l, a], [r, a], bar * 1.5, bar);
    if (style === 'cross' || style === 'classic') { const c: Vec2 = [(u0 + u1) / 2, a + h / 2], z = bar * 1.7; s.plates.push([[c[0] - z, c[1]], [c[0], c[1] - z], [c[0] + z, c[1]], [c[0], c[1] + z]]); s.rivets.push(c); }
    if (style !== 'arch') for (const [u, du] of [[u0 + post, 1], [u1 - post, -1]] as const) { if (j) gusset(s, [u - du * 0.05, a - 0.05], du, 1, size * 0.8); gusset(s, [u - du * 0.05, b + 0.05], du, -1, size); }
  }
}
/** A girder: a trussed one, or an I-beam with stiffeners and rivets along its flanges. `posts` get none. */
export function girder(s: Sheet, u0: number, u1: number, v0: number, v1: number, truss: boolean, joints: readonly number[], keep: readonly number[]) {
  const k = detailScale(), edge = thick(1.2, 0.8), high = v1 - v0, chord = truss ? Math.max(high * 0.2, thick(3.4, 2.2)) : high, bar = thick(2, 1.3);
  const n = Math.max(2, Math.round((u1 - u0 - bar) / (high * (truss ? 1.05 : 0.85)))), step = (u1 - u0 - bar) / n, at = (j: number) => u0 + bar / 2 + j * step;
  if (truss) {
    for (const v of [v0 + chord / 2, v1 - chord / 2]) { section(s, [u0, v], [u1, v], chord, edge); }
    for (let j = 0; j <= n; j++) {
      s.full.push(rect(at(j) - bar / 2, v0, at(j) + bar / 2, v1));
      if (j < n) s.bars.push(j < n / 2 ? barRing([at(j), v1 - chord * 0.7], [at(j + 1), v0 + chord * 0.7], bar) : barRing([at(j), v0 + chord * 0.7], [at(j + 1), v1 - chord * 0.7], bar));
      const g = high * 0.22;
      for (const [v, dv] of [[v0 + chord - 0.05, 1], [v1 - chord + 0.05, -1]] as const) s.plates.push([[Math.max(u0, at(j) - g), v], [Math.min(u1, at(j) + g), v], [Math.min(u1, at(j) + g * 0.45), v + dv * g], [Math.max(u0, at(j) - g * 0.45), v + dv * g]]);
      for (const v of [v0 + chord / 2, v1 - chord / 2]) for (const d of [-1, 1]) s.rivets.push([at(j) + d * (bar * 0.5 + rivet().r * 1.8), v]);
    }
  } else {
    section(s, [u0, v0 + high / 2], [u1, v0 + high / 2], high, edge);
    for (let j = 0; j <= n; j++) s.plates.push(rect(at(j) - bar * 0.45, v0, at(j) + bar * 0.45, v1));
    for (const v of [v0 + edge + 1.2 * rivet().r + 0.2, v1 - edge - 1.2 * rivet().r - 0.2]) rivetRow(s, [u0 + 1.5 * k, v], [u1 - 1.5 * k, v], 3.6 * k);
  }
  // A plate over each joint.
  for (const u of joints) { s.plates.push(rect(u - 5 * k, v0, u + 5 * k, v1)); for (const d of [-3.4, -1.4, 1.4, 3.4]) rivetRow(s, [u + d * k, v0 + 1.6 * k], [u + d * k, v1 - 1.6 * k], 3 * k); }
  s.rivets = s.rivets.filter(([u]) => !keep.some((q) => Math.abs(q - u) < thick(2.4, 1.5) / 2 + rivet().r + 0.1));
}

type PipeBridge = { kind: string; span: number; clearance: number; pipes: number; bore: number; trestles: string; girders: string; ends: string; walkway: boolean; wear: number };
/** Each pipe's share of the thickest, and what it is painted. */
const PIPES: readonly (readonly [number, Paint])[] = [[1, 'lagging'], [0.62, 'green'], [0.8, 'steel'], [0.42, 'yellow'], [0.7, 'iron'], [0.5, 'lagging']];
function pipePlan(t: PipeBridge) {
  const k = detailScale(), f = thick(4, 2.4), gap = 3.4 * k, list = PIPES.slice(0, t.pipes).map(([share, paint]) => ({ r: Math.max(1.4, (t.bore / 2) * share), paint, y: 0 }));
  const flange = (r: number) => r * 1.22 + 1.1 * k;
  let y = gap;
  for (const p of list) { p.y = y + flange(p.r); y += 2 * flange(p.r) + gap; }
  const wide = Math.max(y, 26 * k), off = (wide - y) / 2;
  for (const p of list) p.y += off;
  const deep = 26 * k, foot = 4 * k, bed = thick(2.8, 1.8), out = 11 * k, x0 = -deep - 2 * k, x1 = t.span + deep + 2 * k, high = t.girders === 'beam' ? 14 * k : Math.max(20 * k, t.bore * 0.9 + 8 * k), walk = 17 * k, zw = t.clearance + Math.min(high * 0.62, 13 * k), deck = thick(2, 1.4);
  return { k, f, list, flange, wide, deep, foot, bed, out, x0, x1, high, walk, zw, deck };
}
export const pipeBridge = plainKind<PipeBridge>({
  kind: 'pipebridge',
  title: 'Pipe bridge',
  hint: 'Pipes over the track, as between two works: a trestle at each side, two girders and a braced bed with saddles for one to six pipes of different thickness. The width between the trestles is the clear width for the track and its borders. Frames and girders print flat; pipes lie on a flat along their underside. What is longer than the plate comes in pieces, joined under a plate or at a flange.',
  defaults: { kind: 'pipebridge', span: 240, clearance: 90, pipes: 3, bore: 17, trestles: 'cross', girders: 'truss', ends: 'down', walkway: true, wear: 0 },
  limits: { span: [80, 290], clearance: [50, 135], pipes: [1, 6], bore: [6, 32], wear: WEAR_LIMITS },
  counts: ['pipes'],
  fields: [['span', 'Width between the trestles'], ['clearance', 'Height under the bridge'], ['pipes', 'Pipes'], ['bore', 'The thickest pipe'], ['trestles', 'Trestles', FRAMES], ['girders', 'Girders', [['truss', 'Lattice'], ['beam', 'I-beams']]], ['ends', 'Pipes at the ends', [['down', 'Turn down to the ground'], ['shut', 'Closed with a plate']]], ['walkway', 'A walkway and a ladder'], ['wear', 'Rust']],
  check: (t) => { const p = pipePlan(t); if (p.wide + 2 * p.f + 6 * p.k > 188) throw Error('Pipe bridge: ' + t.pipes + ' pipes of this thickness make a trestle wider than the plate. Take fewer, or thinner ones.'); },
  footprint: (t) => { const p = pipePlan(t), e = t.ends === 'down' ? p.out + Math.max(...p.list.map((q) => q.r * 2.2 + p.flange(q.r))) + 2 * p.k : p.out; return [p.x0 - e, -p.f - (t.walkway ? p.walk + 4 * p.k : 3 * p.k), p.x1 + e, p.wide + p.f + 3 * p.k]; },
  feet: (t) => {
    const p = pipePlan(t), e = (t.ends === 'down' ? p.out + Math.max(...p.list.map((q) => q.r * 2.2 + p.flange(q.r))) : 0) + 2 * p.k, y0 = -p.f - 3 * p.k, y1 = p.wide + p.f + 3 * p.k;
    return [rect(p.x0 - e, y0, 0, y1), rect(t.span, y0, p.x1 + e, y1), ...(t.walkway ? [rect(p.x0 - e, -p.f - p.walk - 4 * p.k, p.x0 + 4 * p.k, y0)] : [])];
  },
  over: (t) => t.clearance,
  parts(t) {
    const p = pipePlan(t), { k, f, wide: W, foot, bed, x0, x1, high } = p, S = t.span, C = t.clearance, list: PlainPart[] = [], post = thick(4.6, 2.6), edge = thick(1.1, 0.8), slot = 1.4 * k, y0 = -f, y1 = W + f, worn = (seed: number) => ({ wear: t.wear, seed });
    for (const q of [0, 1]) {
      const a = q ? S : x0, b = q ? x1 : 0, n = ' ' + (q + 1), xs = [a + 2 * k, b - 2 * k - f], apart = q ? 26 : -26;
      list.push({
        id: 'pad-' + (q + 1), name: 'Foundation' + n, role: 'buildingBase', pose: 'up', apart: [apart, 0, -10],
        make: (T) => {
          const e = 3 * k, c = 1.2 * k, body = T.own(T.wasm.Manifold.hull([[a, y0 - e, 0], [b, y0 - e, 0], [b, y1 + e, 0], [a, y1 + e, 0], [a, y0 - e, foot - c], [b, y0 - e, foot - c], [b, y1 + e, foot - c], [a, y1 + e, foot - c], [a + c, y0 - e + c, foot], [b - c, y0 - e + c, foot], [b - c, y1 + e - c, foot], [a + c, y1 + e - c, foot]]));
          // A slot for each frame.
          return T.minus(body, ...xs.map((x) => T.box(x - 0.15, y0 - 1.7 * k, foot - slot, x + f + 0.15, y1 + 1.7 * k, foot + 1)));
        },
      });
      xs.forEach((x, i) => list.push({
        id: 'trestle-' + (q + 1) + '-' + (i + 1), name: 'Trestle' + n + ', ' + (i ? 'right' : 'left') + ' frame', role: 'frame', pose: i ? RIGHT : LEFT, apart: [apart + (i ? 10 : -10), 0, 0],
        make: (T) => { const s = sheet(); trestle(s, y0, y1, foot - slot + 0.05, C, t.trestles, post, edge); return steelSheet(T, s, f - rivet().high - 0.05, Y, Z, [i ? x : x + f, 0, 0], i ? RIGHT : LEFT, worn(q * 2 + i + 1)); },
      }));
      // What holds the two apart, at the front and the back.
      for (const side of [0, 1])
        list.push({
          id: 'tie-' + (q + 1) + '-' + (side + 1), name: 'Trestle' + n + ', ' + (side ? 'back' : 'front') + ' brace', role: 'frame', pose: side ? REAR : FRONT, apart: [apart, side ? 14 : -14, 0],
          make: (T) => {
            const s = sheet(), u0 = xs[0] + f + 0.1, u1 = xs[1] - 0.1, v0 = foot + 0.1, v1 = C - 0.1, m = thick(2, 1.3), n2 = Math.max(1, Math.round((v1 - v0) / ((u1 - u0) * 1.05))), h = (v1 - v0 - m) / n2;
            s.full.push(rect(u0, v0, u0 + m, v1), rect(u1 - m, v0, u1, v1));
            for (let j = 0; j <= n2; j++) { const v = v0 + m / 2 + j * h; s.full.push(rect(u0, v - m / 2, u1, v + m / 2)); if (j < n2) { const z = j % 2; s.bars.push(barRing([z ? u1 - m / 2 : u0 + m / 2, v], [z ? u0 + m / 2 : u1 - m / 2, v + h], m)); for (const [u, du] of [[u0 + m, 1], [u1 - m, -1]] as const) gusset(s, [u - du * 0.05, v + m / 2 - 0.05], du, 1, (u1 - u0) * 0.24); } }
            return steelSheet(T, s, f * 0.75, X, Z, [0, side ? y1 - f : y0 + f, 0], side ? REAR : FRONT, worn(20 + q * 2 + side));
          },
        });
    }
    // The bed: edge strips, cross beams with crossed braces between them, and the saddles.
    const L = x1 - x0, n = Math.max(4, Math.round(L / (30 * k))), pitch = (L - 5 * k) / n, beams = Array.from({ length: n + 1 }, (_, j) => x0 + 2.5 * k + j * pitch), zs = C + bed + 3 * k, beds = halves(x0, x1);
    beds.forEach(([a, b], c) => list.push({
      id: 'bed' + half(beds, c).id, name: 'Bed' + half(beds, c).name, role: 'frame', pose: 'up', apart: [c * 8, 0, 10],
      make: (T) => {
        const m = thick(2.4, 1.6), rings: Ring[] = [rect(a, 0.1, b, 0.1 + 1.4 * m), rect(a, W - 0.1 - 1.4 * m, b, W - 0.1)], joints = [...(c ? [a + 1.5 * k] : []), ...(c < beds.length - 1 ? [b - 1.5 * k] : [])];
        for (const x of beams) rings.push(rect(x - 2.5 * k, 0.1, x + 2.5 * k, W - 0.1));
        for (let j = 0; j < n; j++) rings.push(barRing([beams[j], m], [beams[j + 1], W - m], m), barRing([beams[j], W - m], [beams[j + 1], m], m));
        for (const x of joints) rings.push(rect(x - 1.5 * k, 0.1, x + 1.5 * k, W - 0.1));
        const flat = T.own(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))).intersect(T.poly(rect(a, 0, b, W)))), solid = [T.sweep(flat, X, Y, O, Z, C + 0.05, C + bed)];
        for (const x of beams) {
          if (x - 2 * k < a || x + 2 * k > b) continue;
          for (const q of p.list) {
            const r = q.r, z = zs + r * Math.SQRT1_2, w = r + 1.4 * k + 0.4, block = T.poly([[q.y - w - 1.2 * k, C + bed - 0.05], [q.y + w + 1.2 * k, C + bed - 0.05], [q.y + w, z], [q.y - w, z]]);
            solid.push(T.sweep(T.own(block.subtract(pipeOutline(T, q.y, z, r + 0.12, zs - 0.05))), Y, Z, O, X, x - 1.8 * k, x + 1.8 * k));
          }
        }
        return coat(T.own, T.union(...solid));
      },
    }));
    // The girders outside it, cut in different places.
    const walkAt = Math.max(3, Math.round(L / (52 * k))), brackets = Array.from({ length: walkAt + 1 }, (_, j) => x0 + 5 * k + (j * (L - 10 * k)) / walkAt);
    for (const side of [0, 1]) {
      const cuts = halves(x0, x1, side ? 0.44 : 0.56), s = sheet();
      girder(s, x0, x1, C + 0.05, C + high, t.girders === 'truss', cuts.slice(0, -1).map((q) => q[1]), t.walkway && !side ? brackets : []);
      if (t.walkway && !side) s.rivets = s.rivets.filter(([, v]) => Math.abs(v - p.zw + p.deck / 2) > p.deck / 2 + rivet().r + 0.1);
      cuts.forEach(([a, b], c) => list.push({
        id: 'girder-' + (side + 1) + half(cuts, c).id, name: (side ? 'Back' : 'Front') + ' girder' + half(cuts, c).name, role: 'frame', pose: side ? REAR : FRONT, apart: [c * 8, side ? 22 : -22, 14],
        make: (T) => steelSheet(T, s, f - rivet().high, X, Z, [0, side ? W : 0, 0], side ? REAR : FRONT, { within: [a, C, b, C + high + 1], ...worn(30 + side) }),
      }));
    }
    if (t.walkway) {
      const yb = y0 + rivet().high - 0.05, yo = yb - p.walk, { zw, deck } = p, tb = thick(2.4, 1.5), rail = 18 * k, decks = halves(x0, x1, 0.47), post2 = 2.4 * k, thin = thick(2, 1.4);
      brackets.forEach((x, i) => list.push({
        id: 'walkbracket-' + (i + 1), name: 'Walkway bracket ' + (i + 1), role: 'frame', pose: RIGHT, apart: [0, -30, 8],
        make: (T) => { const s = sheet(), w = thick(2, 1.3), zt = zw - deck - 0.05, zb = C + 0.6, far = -yo - 1.5 * k; section(s, [-yb, zt - w / 2], [far, zt - w / 2], w, w / 2); s.full.push(rect(-yb, zb, -yb + w, zt), barRing([-yb + w / 2, zb + w / 2], [far - w / 2, zt - w / 2], w)); return steelSheet(T, s, tb, [0, -1, 0], Z, [x - tb / 2, 0, 0], X, { within: [-yb, zb, far, zt] }); },
      }));
      decks.forEach(([a, b], c) => list.push({
        id: 'walkway' + half(decks, c).id, name: 'Walkway' + half(decks, c).name, role: 'floor', pose: 'up', apart: [c * 8, -36, 14],
        make: (T) => {
          const bar = Math.max(0.9, 1.1 * k), side = 1.6 * k, slots: Manifold[] = [], nx = Math.max(1, Math.round((b - a - 2 * side) / (3 * k))), px = (b - a - 2 * side + bar) / nx, ny = Math.max(1, Math.round((p.walk - 2 * side) / (8 * k))), py = (p.walk - 2 * side + bar) / ny;
          for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) slots.push(T.box(a + side + i * px, yo + side + j * py, zw - deck - 1, a + side + i * px + px - bar, yo + side + (j + 1) * py - bar, zw + 1));
          return coat(T.own, T.minus(T.box(a, yo, zw - deck, b, yb, zw), ...slots));
        },
      }));
      decks.forEach(([a, b], c) => list.push({
        id: 'walkrail' + half(decks, c).id, name: 'Walkway railing' + half(decks, c).name, role: 'frame', pose: FRONT, apart: [c * 8, -50, 14],
        make: (T) => coat(T.own, T.own(railingPanel(T.wasm, T.own, 'bars' as RailingStyle, { len: b - a, height: rail + deck, band: 2 * k, thick: thin, post: post2 }).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, a, yo - 0.05 - thin, zw - deck, 1])), 'yellow'),
      }));
      // The ladder up to its left end.
      const lt = thick(2.4, 1.5), top = zw + rail, cuts = halves(0, top);
      cuts.forEach(([a, b], c) => list.push({
        id: 'ladder' + half(cuts, c).id, name: 'Ladder' + half(cuts, c).name, role: 'frame', pose: LEFT, apart: [-34, -20, c * 8],
        make: (T) => { const w = Math.min(p.walk - 3 * k, 14 * k), m = (yo + yb) / 2, st = thick(2, 1.4), rung = thick(1.6, 1.1), n2 = Math.round(zw / (7 * k)), rings: Ring[] = [rect(m - w / 2, 0, m - w / 2 + st, top), rect(m + w / 2 - st, 0, m + w / 2, top)]; for (let j = 1; j <= n2; j++) { const z = (j * zw) / n2; rings.push(rect(m - w / 2, z - rung, m + w / 2, z)); } for (const [, v] of cuts.slice(0, -1)) rings.push(rect(m - w / 2, v - rung, m + w / 2, v + rung)); return coat(T.own, T.sweep(T.own(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))).intersect(T.poly(rect(-1e3, a, 1e3, b)))), Y, Z, [x0 - 0.05, 0, 0], LEFT, 0, lt), 'yellow'); },
      }));
    }
    // The pipes, cut at a flange, each in its own place.
    p.list.forEach((q, i) => {
      const r = q.r, z = zs + r * Math.SQRT1_2, a = x0 - p.out, b = x1 + p.out, R = p.flange(r), ft = thick(1.8, 1.2), cuts = clearOf(a, b, [0.53, 0.46, 0.54, 0.47, 0.52, 0.45][i], beams, 1.8 * k + ft + 0.3, 4 * k), n1 = p.list.length > 1 ? ' ' + (i + 1) : '';
      const paint = (T: Tools, s: Manifold) => coat(T.own, s, q.paint);
      cuts.forEach(([u0, u1], c) => list.push({
        id: 'pipe-' + (i + 1) + half(cuts, c).id, name: 'Pipe' + n1 + half(cuts, c).name, role: 'frame', pose: 'up', apart: [c * 8, 0, 30],
        make: (T) => {
          const lay = (ro: number, from: number, to: number) => T.sweep(pipeOutline(T, q.y, z, ro, zs), Y, Z, O, X, from, to), a1 = u0 + (c ? 0.05 : 0), b1 = u1 - (c < cuts.length - 1 ? 0.05 : 0), rings = [lay(R, a1, a1 + ft), lay(R, b1 - ft, b1)], straps: Manifold[] = [];
          // A pair of flanges on the way, clear of the saddles.
          for (let j = 0; j < n; j += 3) { const m = (beams[j + 1] + beams[j]) / 2; if (m - 3 * ft > a1 + ft && m + 3 * ft < b1 - ft) rings.push(lay(R, m - ft - 0.35, m - 0.35), lay(R, m + 0.35, m + 0.35 + ft)); }
          // Straps round lagging.
          if (q.paint === 'lagging') for (const [j, x] of beams.entries()) for (const d of [0.25, 0.75]) { const m = x + d * pitch; if (j < n && m - k > a1 + ft && m + k < b1 - ft) straps.push(lay(r + 0.35, m - 0.6 * k, m + 0.6 * k)); }
          const body = T.union(paint(T, lay(r, a1 + ft / 2, b1 - ft / 2)), ...straps.map((s) => paint(T, s)), ...rings.map((s) => (t.wear >= 40 ? accent(T.own, s, 'rust') : q.paint === 'lagging' ? accent(T.own, s, 'steel') : paint(T, s))));
          return T.minus(body, ...boltHoles(T, r, R).flatMap(([dy, dz]) => [[a1 - 1, a1 + 0.5 * (c || t.ends === 'down' ? 0 : 1)], [b1 - 0.5 * (c < cuts.length - 1 || t.ends === 'down' ? 0 : 1), b1 + 1]].filter(([v0, v1]) => v1 - v0 > 1.2).map(([v0, v1]) => T.sweep(circle([q.y + dy, z + dz], rivet().r * 1.2, 4), Y, Z, O, X, v0, v1))));
        },
      }));
      if (t.ends === 'down')
        for (const e of [0, 1]) {
          const bend = r * 1.1 + 1.6 * k + r, xe = e ? b : a, d = e ? 1 : -1, tall = z + R > 185, down = z - bend - ft, mid = -down * 0.5;
          list.push({
            id: 'bend-' + (i + 1) + '-' + (e + 1), name: 'Pipe' + n1 + (e ? ', right' : ', left') + ' bend', role: 'frame', pose: FRONT, apart: [d * 22, 0, 24],
            make: (T) => {
              // Drawn lying on its flat back: out along x, down along y; then stood up.
              const cut = (ro: number, at: number) => T.own(pipeOutline(T, 0, 0, ro, -r * Math.SQRT1_2).translate([at, 0])), straight = (ro: number, from: number, to: number) => T.sweep(cut(ro, 0), X, Z, O, Y, from, to);
              const elbow = T.own(cut(r, bend).revolve(64, 90)), along = (ro: number, from: number, to: number) => T.own(straight(ro, from, to).translate([bend, 0, 0]));
              const parts = [elbow, along(r, tall ? mid + 0.05 : -down - ft, 0.01), tall ? along(R, mid + 0.05, mid + ft) : along(R, -down - ft, -down), T.own(T.own(straight(R, 0, ft).rotate([0, 0, 90])).translate([ft, bend, 0]))];
              if (down > 26 * k && !tall) parts.push(along(R, mid, mid + ft), along(R, mid + ft + 0.7, mid + 2 * ft + 0.7));
              const lying = T.union(...parts);
              // Its mouth at x = 0 and its foot at y = -down - ft: up to z, against the pipe's end.
              const stood = T.own(lying.transform([d, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, xe + d * 0.05, q.y, z - bend, 1]));
              return paint(T, stood);
            },
          });
          // Taller than the plate, its foot is a part of its own.
          if (tall)
            list.push({
              id: 'riser-' + (i + 1) + '-' + (e + 1), name: 'Pipe' + n1 + (e ? ', right' : ', left') + ' foot', role: 'frame', pose: FRONT, apart: [d * 22, 0, 0],
              make: (T) => {
                const up = (ro: number, from: number, to: number) => T.sweep(T.own(pipeOutline(T, 0, 0, ro, -r * Math.SQRT1_2).translate([xe + d * (bend + 0.05), 0])), X, FRONT, [0, q.y, 0], Z, from, to), at = z - bend + mid - 0.05;
                return paint(T, T.union(up(r, 0, at), up(R, 0, ft), up(R, at - ft, at)));
              },
            });
        }
    });
    return list;
  },
  about: (t, fmt) => t.pipes + (t.pipes === 1 ? ' pipe' : ' pipes') + ' on a braced bed between two girders, on trestles ' + fmt(t.span) + ' mm apart, ' + fmt(t.clearance) + ' mm over the track' + (t.walkway ? ', a walkway along the front' : '') + '.',
  steps: (t) => ['Stand the two frames of each trestle in the slots of its foundation, rivets outwards, and glue the two braces between them, flush with their sides.', 'Glue the pieces of the bed end to end, then the girders along both sides, their joints beside those of the bed, and lay it on the trestles.', ...(t.walkway ? ['Glue the walkway brackets to the front girder where it has no rivets, the walkway on them, its railing along the outer edge and the ladder at its left end.'] : []), 'Lay the pipes in their saddles, flat side down, and glue their flanges together.', ...(t.ends === 'down' ? ['Glue a bend to each end of a pipe, its foot on the ground.'] : [])],
  printing: 'Every part prints as it is in its file, without supports: frames, girders and bends on their backs, the bed, the pipes and the walkway as they stand.',
});
/** A pipe's pieces, no joint within `room` of a saddle. */
function clearOf(a: number, b: number, share: number, saddles: readonly number[], room: number, spare: number): Vec2[] {
  const cuts = halves(a - spare, b + spare, share), joints = cuts.slice(1).map(([u]) => { const x = saddles.reduce((m, q) => (Math.abs(q - u) < Math.abs(m - u) ? q : m)); return Math.abs(x - u) < room ? x + (u < x ? -room : room) : u; });
  if (b - a <= 185) return [[a, b]];
  return cuts.map((_, i): Vec2 => [i ? joints[i - 1] : a, i < joints.length ? joints[i] : b]);
}
/** A pipe seen from its end, flat below z0. */
function pipeOutline(T: Tools, y: number, z: number, r: number, z0: number) {
  return T.own(T.poly(circle([y, z], r, 64)).intersect(T.poly(rect(y - 2 * r, z0, y + 2 * r, z + 2 * r))));
}
/** Where the bolts of a flange go, round the pipe and clear of the flat. */
const boltHoles = (_: Tools, r: number, R: number): Vec2[] => Array.from({ length: 6 }, (_v, j): Vec2 => { const a = (-20 + j * 44) * (Math.PI / 180), q = (r + R) / 2; return [q * Math.cos(a), q * Math.sin(a)]; });

type OverheadCrane = { kind: string; length: number; span: number; height: number; columns: string; along: number; across: number; lowered: number; cab: boolean; text: string; wear: number };
function cranePlan(t: OverheadCrane) {
  const k = detailScale(), f = thick(5, 2.8), beam = 11 * k, rail = 1.8 * k, wheel = 3.2 * k, carriage = 8 * k, gauge = 17 * k, g = thick(3.2, 2), foot = 4 * k;
  const bays = Math.max(1, Math.round(t.length / (72 * k))), post = 7 * k, step = (t.length - post) / bays, top = t.height + rail + carriage, reach = 17 * k;
  const half2 = gauge / 2 + g + 9 * k, lo = 4 * k + half2, bx = lo + ((t.length - 2 * lo) * t.along) / 100;
  // The trolley stays clear of both runways.
  const long = 22 * k, t0 = long / 2 + 3 * k, ty = t0 + ((t.span - 2 * t0) * t.across) / 100;
  const base = foot - 1.4 * k + 0.05, over = t.height + rail + 5 * k, mid = (base + over) / 2, tiers: Vec2[] = over - base > 185 ? [[base, mid], [mid, over]] : [[base, over]];
  return { k, f, tiers, beam, rail, wheel, carriage, gauge, g, foot, bays, post, step, top, reach, half: half2, bx, ty, long, xs: Array.from({ length: bays + 1 }, (_, j) => post / 2 + j * step) };
}
export const overheadCrane = plainKind<OverheadCrane>({
  kind: 'overheadcrane',
  title: 'Overhead crane',
  hint: 'A travelling crane on two rows of columns: runway beams with a rail, a bridge on wheels between them, and a trolley with ropes, a hook block and a driver’s cab. Small enough it stands inside a workshop without its roof; larger it works in a yard. Set where the bridge and the trolley stand, and how far the hook hangs down. Without glue under its wheels the bridge rolls.',
  defaults: { kind: 'overheadcrane', length: 230, span: 150, height: 96, columns: 'beam', along: 60, across: 40, lowered: 45, cab: true, text: '10 T', wear: 0 },
  limits: { length: [90, 700], span: [60, 280], height: [40, 180], along: [0, 100], across: [0, 100], lowered: [0, 100], wear: WEAR_LIMITS },
  counts: ['along', 'across', 'lowered'],
  fields: [['length', 'Length of the runway'], ['span', 'Width between the columns'], ['height', 'Height of the rails'], ['columns', 'Columns', FRAMES], ['along', 'Bridge along the rails'], ['across', 'Trolley across the bridge'], ['lowered', 'Hook lowered'], ['cab', 'A driver’s cab'], ['text', 'On the bridge'], ['wear', 'Rust']],
  check: (t) => { checkText(t.text, 'The lettering'); const p = cranePlan(t); if (t.length < 2 * p.half + 8 * p.k) throw Error('Overhead crane: the runway is too short for the bridge.'); },
  footprint: (t) => { const p = cranePlan(t); return [-3 * p.k, -p.f - p.reach - 3 * p.k, t.length + 3 * p.k, t.span + p.f + p.reach + 3 * p.k]; },
  feet: (t) => { const p = cranePlan(t), e = 3 * p.k; return [rect(-e, -p.f - p.reach - e, t.length + e, e), rect(-e, t.span - e, t.length + e, t.span + p.f + p.reach + e)]; },
  parts(t) {
    const p = cranePlan(t), { k, f, xs, post, foot, top } = p, L = t.length, S = t.span, H = t.height, list: PlainPart[] = [], edge = thick(1.3, 0.8), slot = 1.4 * k, bar = thick(2, 1.3), worn = (seed: number) => ({ wear: t.wear, seed });
    for (const q of [0, 1]) {
      const cuts = halves(0, L), out: Vec3 = q ? REAR : FRONT, face = q ? S : 0, s = sheet(), side = q ? 'Back' : 'Front', low = H - p.beam, tiers = p.tiers;
      // Columns under a runway beam with its rail, crossed braces in the first and the last bay.
      section(s, [0, H - p.beam / 2], [L, H - p.beam / 2], p.beam, edge);
      s.bars.push(rect(0, H - 0.05, L, H + p.rail));
      for (const x of [0, L - 2.6 * k]) s.full.push(rect(x, H - 0.05, x + 2.6 * k, H + p.rail + 5 * k));
      const ribs = Math.max(2, Math.round(p.step / (13 * k)));
      xs.forEach((x, j) => {
        const v0 = foot - slot + 0.05;
        if (t.columns === 'beam') section(s, [x, v0], [x, low + 0.05], post, edge);
        else trussColumn(s, x, v0, low + 0.05, post, t.columns, edge);
        s.full.push(rect(x - post / 2 - (j ? 2 * k : 0), v0, x + post / 2 + (j < p.bays ? 2 * k : 0), foot + 1.6 * k));
        for (const d of [-1, 1]) if ((d < 0 && j) || (d > 0 && j < p.bays)) { gusset(s, [x + d * (post / 2 - 0.05), low + 0.05], d, -1, 9 * k); gusset(s, [x + d * (post / 2 - 0.05), foot + 1.55 * k], d, 1, 4 * k); }
        for (const d of [-1, 1]) s.plates.push(rect(x + d * post * 0.35 - bar * 0.45, low, x + d * post * 0.35 + bar * 0.45, H));
        if (j < p.bays) for (let i = 1; i < ribs; i++) s.plates.push(rect(x + (i * p.step) / ribs - bar * 0.45, low, x + (i * p.step) / ribs + bar * 0.45, H));
      });
      // Taller than the plate, it is cut along a beam half way up.
      for (const [, v] of tiers.slice(0, -1)) section(s, [0, v], [L, v], 9 * k, edge);
      for (const j of p.bays > 2 ? [0, p.bays - 1] : [0]) {
        const a = xs[j] + post / 2 - 1.5 * k, b = xs[j + 1] - post / 2 + 1.5 * k, v0 = foot + 5 * k, v1 = low - 6 * k, m: Vec2 = [(a + b) / 2, (v0 + v1) / 2], z = 4 * k;
        if (v1 - v0 < 12 * k) continue;
        s.bars.push(barRing([a, v0], [b, v1], bar * 1.2), barRing([b, v0], [a, v1], bar * 1.2));
        s.plates.push(rect(m[0] - z, m[1] - z * 0.7, m[0] + z, m[1] + z * 0.7));
        s.rivets.push([m[0] - z * 0.55, m[1]], [m[0] + z * 0.55, m[1]], m);
      }
      for (const v of [low + edge + rivet().r * 1.2 + 0.2, H - edge - rivet().r * 1.2 - 0.2]) rivetRow(s, [2 * k, v], [L - 2 * k, v], 4 * k);
      for (const [, u] of cuts.slice(0, -1)) { s.plates.push(rect(u - 5 * k, low, u + 5 * k, H)); for (const d of [-3.2, -1.3, 1.3, 3.2]) rivetRow(s, [u + d * k, low + 2 * k], [u + d * k, H - 2 * k], 3 * k); }
      // Not where a strut is glued on.
      const strut = thick(3, 1.8);
      s.rivets = s.rivets.filter(([u]) => !xs.some((x) => Math.abs(u - x) < strut / 2 + rivet().r + 0.1));
      tiers.forEach(([v0, v1], h) => cuts.forEach(([a, b], c) => list.push({
        id: 'runway-' + (q + 1) + half(cuts, c).id + (tiers.length > 1 ? (h ? '-top' : '-foot') : ''), name: side + (tiers.length > 1 ? (h ? ' runway' : ' columns') : ' runway') + half(cuts, c).name, role: 'frame', pose: out, apart: [c * 10, q ? 22 : -22, h * 12],
        make: (T) => steelSheet(T, s, f, X, Z, [0, face, 0], out, { within: [a, v0, b, v1], paint: 'green', ...worn(40 + q) }),
      })));
      xs.forEach((x, j) => {
        const n = ' ' + (j + 1), sy = (v: number) => (q ? S + f + v : -f - v), e = 3 * k;
        list.push({
          id: 'pad-' + (q + 1) + '-' + (j + 1), name: side + ' foundation' + n, role: 'buildingBase', pose: 'up', apart: [0, q ? 40 : -40, -10],
          make: (T) => {
            const ya = q ? S - e : -f - p.reach - e, yb = q ? S + f + p.reach + e : e, x0 = Math.max(-e, x - post / 2 - 3.5 * k), x1 = Math.min(L + e, x + post / 2 + 3.5 * k), c = 1.2 * k;
            const body = T.own(T.wasm.Manifold.hull([0, foot - c].flatMap((z): Vec3[] => [[x0, ya, z], [x1, ya, z], [x1, yb, z], [x0, yb, z]]).concat([[x0 + c, ya + c, foot], [x1 - c, ya + c, foot], [x1 - c, yb - c, foot], [x0 + c, yb - c, foot]])));
            return T.minus(body, T.box(x - post / 2 - 2.2 * k, Math.min(face, sy(0)) - 0.15, foot - slot, x + post / 2 + 2.2 * k, Math.max(face, sy(0)) + 0.15, foot + 1));
          },
        });
        // A raking strut behind each column keeps it upright.
        const v0 = foot + 0.05, v1 = low - 3 * k, parts2: Vec2[] = v1 - v0 > 185 ? [[v0, v0 + (v1 - v0) * 0.4], [v0 + (v1 - v0) * 0.4, v1]] : [[v0, v1]];
        parts2.forEach(([from, to], h) => list.push({
          id: 'strut-' + (q + 1) + '-' + (j + 1) + half(parts2, h).id, name: side + ' strut' + n + (parts2.length > 1 ? (h ? ', top' : ', foot') : ''), role: 'frame', pose: RIGHT, apart: [0, q ? 34 : -34, h * 12],
          make: (T) => {
            const g = sheet(), w = thick(3.4, 2.2), a = 0.05, far = p.reach;
            section(g, [a + w / 2, v0], [a + w / 2, v1], w, edge * 0.8); g.full.push(rect(a, v0, far, v0 + 1.8 * k), [[a, v1], [a + w, v1], [far, v0 + 4 * k], [far, v0], [far - w * 1.25, v0]]);
            const n2 = Math.max(2, Math.round((v1 - v0) / (15 * k)));
            for (let i = 1; i < n2; i++) { const v = v0 + ((v1 - v0) * i) / n2, u = far - ((far - w) * (v - v0)) / (v1 - v0); g.bars.push(rect(a + w / 2, v - bar / 2, u, v + bar / 2)); const v2 = v0 + ((v1 - v0) * (i - 1)) / n2, u2 = far - ((far - w) * (v2 - v0)) / (v1 - v0); g.bars.push(barRing([a + w / 2, v], [u2 - w / 2, v2 + bar / 2], bar)); }
            gusset(g, [a + w - 0.05, v0 + 1.75 * k], 1, 1, 5 * k);
            if (h || parts2.length > 1) { const cut = parts2[0][1]; g.full.push(rect(a, cut - 3 * k, far - ((far - w) * (cut - v0)) / (v1 - v0), cut + 3 * k)); }
            return steelSheet(T, g, strut, [0, q ? 1 : -1, 0], Z, [x - strut / 2, q ? S + f : -f, 0], X, { within: [0, from, far, to], paint: 'green', ...worn(60 + q * 20 + j) });
          },
        }));
      });
    }
    // The bridge: two carriages on the rails, two girders deeper in their middle.
    const bx = p.bx, zr = H + p.rail + 0.05, gx = [bx - p.gauge / 2 - p.g, bx + p.gauge / 2], yellow = (T: Tools, s: Manifold) => coat(T.own, s, 'yellow');
    for (const q of [0, 1])
      list.push({
        id: 'carriage-' + (q + 1), name: (q ? 'Back' : 'Front') + ' carriage', role: 'frame', pose: q ? REAR : FRONT, apart: [0, q ? 16 : -16, 34],
        make: (T) => {
          const s = sheet(), z0 = zr + p.wheel * 0.45, h2 = p.half - 1 * k, z1 = top - 0.05;
          section(s, [bx - h2, (z0 + z1) / 2], [bx + h2, (z0 + z1) / 2], z1 - z0, edge);
          s.full.push(rect(bx - h2 - 1.4 * k, z0 + 1.5 * k, bx - h2 + 0.1, z1 - 1.5 * k), rect(bx + h2 - 0.1, z0 + 1.5 * k, bx + h2 + 1.4 * k, z1 - 1.5 * k));
          const body = steelSheet(T, s, f, X, Z, [0, q ? S : 0, 0], q ? REAR : FRONT, { paint: 'yellow', ...worn(70 + q) });
          const up = (r: number, x: number, a: number, b: number) => T.sweep(T.poly(circle([x, zr + p.wheel], r, 36)), X, Z, [0, q ? S : 0, 0], q ? REAR : FRONT, a, b);
          const wheels = [-1, 1].flatMap((d) => [up(p.wheel, bx + d * (h2 - p.wheel - 1.2 * k), 0, f + 0.5 * k), up(p.wheel * 0.4, bx + d * (h2 - p.wheel - 1.2 * k), 0, f + 1.1 * k)]);
          return T.union(body, ...wheels.map((w) => accent(T.own, w, 'iron')));
        },
      });
    const a = -f, b = S + f, plain = 24 * k, belly = S > 2 * plain + 30 * k ? 5 * k : 0, deep = 9 * k, crown = top + deep;
    gx.forEach((x, q) => {
      const cuts = halves(a, b, q ? 0.45 : 0.55), out = q ? RIGHT : LEFT, s = sheet(), low = (v: number) => top - belly * Math.min(1, Math.max(0, Math.min(v - plain, S - plain - v) / (14 * k)));
      const under = [a, plain, plain + 14 * k, S - plain - 14 * k, S - plain, b].filter((_v, i) => belly || i === 0 || i === 5).map((v): Vec2 => [v, low(v)]);
      s.full.push([...under, [b, crown], [a, crown]]);
      const n = Math.max(3, Math.round((b - a) / (12 * k))), st = (b - a - bar) / n;
      for (let j = 0; j < n; j++) { const v0 = a + bar + j * st, v1 = a + (j + 1) * st, vs = [v0, ...under.map((u) => u[0]).filter((u) => u > v0 + 0.1 && u < v1 - 0.1), v1]; s.webs.push([...vs.map((v): Vec2 => [v, low(v) + edge]), [v1, crown - edge], [v0, crown - edge]]); }
      for (const v of [crown - edge - rivet().r * 1.2 - 0.2]) rivetRow(s, [a + 2 * k, v], [b - 2 * k, v], 4 * k);
      for (const [, u] of cuts.slice(0, -1)) { s.plates.push(rect(u - 5 * k, low(u), u + 5 * k, crown)); for (const d of [-3.2, -1.3, 1.3, 3.2]) rivetRow(s, [u + d * k, low(u) + 2 * k], [u + d * k, crown - 2 * k], 3 * k); }
      const high = t.text ? fitHeight(t.text, S * 0.5, deep * 0.62) : 0, letters = high >= 2;
      cuts.forEach(([v0, v1], c) => list.push({
        id: 'bridge-' + (q + 1) + half(cuts, c).id, name: (q ? 'Right' : 'Left') + ' girder' + half(cuts, c).name, role: 'frame', pose: out, apart: [q ? 14 : -14, c * 8, 44],
        make: (T) => {
          const body = steelSheet(T, s, p.g, Y, Z, [q ? x : x + p.g, 0, 0], out, { within: [v0, 0, v1, crown + 1], paint: 'yellow', ...worn(80 + q) });
          if (!letters || cuts.length > 1 && c !== (q ? cuts.length - 1 : 0)) return body;
          // Its load on a plate, on the longest piece.
          const m = (Math.max(v0, 0) + Math.min(v1, S)) / 2, w = (raisedWidth(T, t.text, high) + 5 * k) / 2, d = q ? 1 : -1;
          const plate = accent(T.own, T.sweep(rect(m - w, top + edge, m + w, crown - edge), Y, Z, [q ? x : x + p.g, 0, 0], out, 0.1, p.g + 0.35), 'white');
          const text = accent(T.own, T.own(raisedText(T.wasm, T.own, t.text, high, [0, 0], -0.3, 0.5).transform([0, d, 0, 0, 0, 0, 1, 0, d, 0, 0, 0, (q ? x + p.g : x) + d * 0.35, m, (top + crown) / 2, 1])), 'iron');
          return T.union(body, plate, text);
        },
      }));
    });
    // The trolley: a frame across both girders with a rope drum, a motor and a gearbox.
    const y0 = p.ty - p.long / 2, y1 = p.ty + p.long / 2, tx0 = gx[0] - 1 * k, tx1 = gx[1] + p.g + 1 * k, zt = crown + 0.05, plate = thick(2.6, 1.7), slotW = p.gauge * 0.62;
    list.push({
      id: 'trolley', name: 'Trolley', role: 'frame', pose: 'up', apart: [0, 0, 66],
      make: (T) => {
        const zp = zt + plate, lying = (y: number, r: number, x0: number, x1: number, z = zp) => T.sweep(T.poly([[y - r, z - 0.05], [y + r, z - 0.05], ...Array.from({ length: 25 }, (_, j): Vec2 => [y + r * Math.cos((j * Math.PI) / 24), z + r * 0.55 + r * Math.sin((j * Math.PI) / 24)])]), Y, Z, O, X, x0, x1);
        const drumY = p.ty + 1.2 * k, dr = 4.4 * k, d0 = tx0 + 5.5 * k, d1 = tx1 - 5.5 * k, bits: Manifold[] = [];
        for (let x = d0 + 0.6 * k; x + 1.1 * k < d1; x += 2 * k) bits.push(lying(drumY, dr, x, x + 1.1 * k));
        const iron = [lying(drumY, dr - 0.45 * k, d0, d1), ...bits];
        const green = [lying(drumY, dr + 0.9 * k, tx0 + 1.5 * k, tx0 + 5.6 * k), lying(drumY, dr + 0.9 * k, tx1 - 5.6 * k, tx1 - 1.5 * k), lying(p.ty - 6.4 * k, 2.6 * k, tx0 + 7 * k, tx1 - 7 * k), ...Array.from({ length: 5 }, (_, j) => lying(p.ty - 6.4 * k, 3 * k, tx0 + (8 + j * 1.7) * k, tx0 + (8.8 + j * 1.7) * k))];
        const edges = [T.box(tx0, y0, zp - 0.05, tx1, y0 + 1.4 * k, zp + 1.6 * k), T.box(tx0, y1 - 1.4 * k, zp - 0.05, tx1, y1, zp + 1.6 * k)];
        return T.union(yellow(T, T.union(T.box(tx0, y0, zt, tx1, y1, zp), ...edges)), accent(T.own, T.union(...iron), 'iron'), accent(T.own, T.union(...green), 'green'));
      },
    });
    // The ropes with the hook block, between the girders.
    const ht = thick(3, 1.8), hangs = Math.min(185, zt - 8 * k), least = 32 * k + (crown - top) + belly, drop = least + Math.max(0, hangs - least) * (t.lowered / 100);
    list.push({
      id: 'hook', name: 'Hook block', role: 'frame', pose: FRONT, apart: [0, -10, 50],
      make: (T) => {
        const zh = zt - 0.05 - drop, y = p.ty + ht / 2, up = (rings: Ring[], from: number, to: number) => T.sweep(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))), X, Z, [0, y, 0], FRONT, from * ht, to * ht);
        const rope = thick(1.3, 0.9), w = slotW / 2, zb = zh + 12 * k, ropes = [-0.8, -0.27, 0.27, 0.8].map((u) => rect(bx + u * w - rope / 2, zb + 4 * k, bx + u * w + rope / 2, zt - 0.05));
        const cheek: Ring = [[bx - w, zb + 3 * k], [bx - w * 0.6, zb], [bx + w * 0.6, zb], [bx + w, zb + 3 * k], [bx + w, zb + 8 * k], [bx + w * 0.7, zb + 11 * k], [bx - w * 0.7, zb + 11 * k], [bx - w, zb + 8 * k]];
        // A hook that thickens at its back, from its shank round to its point.
        const c: Vec2 = [bx, zh + 4.6 * k], arc = Array.from({ length: 23 }, (_, j) => { const u = j / 22, ang = ((90 - u * 265) * Math.PI) / 180, wide = (1.1 + 1.5 * Math.sin(Math.PI * Math.min(1, u * 1.25))) * k; return { ang, wide }; });
        const hook: Ring = [...arc.map(({ ang, wide }): Vec2 => [c[0] + (3 * k + wide * 0.62) * Math.cos(ang), c[1] + (3 * k + wide * 0.62) * Math.sin(ang)]), ...arc.reverse().map(({ ang, wide }): Vec2 => [c[0] + (3 * k - wide * 0.62) * Math.cos(ang), c[1] + (3 * k - wide * 0.62) * Math.sin(ang)])];
        const iron = T.union(up([...ropes, rect(bx - 0.9 * w, zt - 0.05 - 2 * k, bx + 0.9 * w, zt - 0.05)], 0, 0.6), up([hook, rect(bx - 1.3 * k, c[1] + 2.2 * k, bx + 1.3 * k, zb + 1)], 0, 0.8));
        const block = T.union(up([cheek], 0, 1), up([circle([bx, zb + 5.6 * k], 2 * k, 24)], 0, 1.18));
        return T.union(coat(T.own, iron, 'iron'), accent(T.own, block, 'yellow'));
      },
    });
    if (t.cab)
      list.push({
        id: 'cab', name: 'Driver’s cab', role: 'frame', pose: 'up', apart: [-16, 0, 24],
        make: (T) => {
          const w = 15 * k, d = 16 * k, h = 19 * k, x1 = gx[0] + p.g, x0 = x1 - w, ya = 3 * k, z1 = top - 0.05, z0 = z1 - h, deep2 = 0.7, m = 1.5 * k, sill = z0 + h * 0.4, head = z1 - 2.4 * k;
          // Panes sunk into its sides, each with a sloped head so that it prints standing.
          const pane = (o: Vec3, u: Vec3, n: Vec3, a0: number, a1: number, low = sill) => { const at = (s: number, z: number, i: number): Vec3 => [o[0] + u[0] * s + n[0] * i, o[1] + u[1] * s + n[1] * i, z]; return T.own(T.wasm.Manifold.hull([[a0, low, deep2], [a1, low, deep2], [a1, head - deep2 * 1.05, deep2], [a0, head - deep2 * 1.05, deep2], [a0, low, -0.1], [a1, low, -0.1], [a1, head + 0.1, -0.1], [a0, head + 0.1, -0.1]].map(([s, z, i]) => at(s, z, i)))); };
          const two = (o: Vec3, u: Vec3, n: Vec3, long: number) => [pane(o, u, n, m, long / 2 - 0.5 * k), pane(o, u, n, long / 2 + 0.5 * k, long - m)];
          const glass = [...two([x0, ya, 0], X, Y, w), ...two([x0, ya, 0], Y, X, d), ...two([x1, ya, 0], Y, LEFT, d), pane([x0, ya + d, 0], X, FRONT, m, w * 0.42), pane([x0, ya + d, 0], X, FRONT, w * 0.52, w - m, z0 + 2 * k)];
          return T.minus(coat(T.own, T.union(T.box(x0, ya, z0, x1, ya + d, z1), T.box(x0 - 0.8 * k, ya - 0.8 * k, z0, x1 + 0.4 * k, ya + d + 0.8 * k, z0 + 1.4 * k)), 'yellow'), ...glass.map((g) => accent(T.own, g, 'glass')));
        },
      });
    return list;
  },
  about: (t, fmt) => 'A travelling crane on two rows of columns, ' + fmt(t.span) + ' mm between them, its rails ' + fmt(t.length) + ' mm long and ' + fmt(t.height) + ' mm up.',
  steps: (t) => ['Stand each runway in the slots of its foundations, its rivets outwards, and glue a strut behind every column.', 'Glue the two girders on top of the two carriages, one flush with each pair of wheels between them, and set the bridge on the rails.', 'Glue the ropes of the hook block under the trolley, between the girders, and the trolley on top of them.', ...(t.cab ? ['Glue the cab under the left girder, beside the front runway.'] : [])],
  printing: 'Every part prints as it is in its file, without supports: runways, struts, girders and the hook block on their backs, the trolley, the cab and the foundations as they stand.',
});
/** A column of two channels with a lattice between them. */
function trussColumn(s: Sheet, x: number, v0: number, v1: number, post: number, style: string, edge: number) {
  const k = detailScale(), m = Math.max(edge * 1.3, 1.6 * k), bar = thick(1.3, 0.9);
  for (const d of [-1, 1]) s.full.push(rect(x + (d * (post - m)) / 2 - m / 2, v0, x + (d * (post - m)) / 2 + m / 2, v1));
  const n = style === 'classic' ? Math.max(2, Math.round((v1 - v0) / (post * 1.8))) : Math.max(2, Math.round((v1 - v0) / (post * 0.95))), h = (v1 - v0) / n;
  for (let j = 0; j < n; j++) {
    const a = v0 + j * h, cell: [Vec2, Vec2, Vec2, Vec2] = [[x - post / 2 + m / 2, a], [x + post / 2 - m / 2, a], [x + post / 2 - m / 2, a + h], [x - post / 2 + m / 2, a + h]];
    if (style === 'arch') s.bars.push(...archBracket(cell, bar));
    for (const [p, q] of braceLines(style as LatticeStyle, cell, j)) s.bars.push(barRing(p, q, bar));
    if (j) s.bars.push(rect(x - post / 2 + m / 2, a - bar / 2, x + post / 2 - m / 2, a + bar / 2));
  }
}
const raisedWidth = (T: Tools, text: string, high: number) => { const b = raisedText(T.wasm, T.own, text, high, [0, 0], 0, 1).boundingBox(); return b.max[0] - b.min[0]; };
