// A stand put up for a weekend: frames of steel tube, each row a deck of boards
// and a plank to sit on, a railing at the back, the ends and the front, and
// steps up through it. x across, y away from the front, z up. The frames print
// on their side, the boards as they lie, the railings on their backs.
import { ACCENT_MARK, tagged } from './building-texture.ts';
import { cutAt } from './endurance-wall.ts';
import { barRing } from './lattice.ts';
import { LETTERING, checkText, fitHeight, raisedText } from './lettering.ts';
import { cloth, checkName } from './paddock-awning.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, REAR, RIGHT, X, Y, Z, half, rect, thick } from './plain-shapes.ts';
import { sheet, steelSheet, type Paint, type Sheet } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import type { CrossSection, Manifold, Ring, Vec2 } from '../types.ts';

type Stand = { kind: string; bays: number; bayWidth: number; rows: number; run: number; rise: number; first: number; seats: string; aisle: string; back: string; ends: boolean; front: boolean; frames: string; text: string };
function plan(s: Stand) {
  const k = detailScale(), m = thick(1.9, 1.4), f = thick(2, 1.5), tb = thick(1.3, 1), W = s.bays * s.bayWidth, sit = Math.max(2.2, s.rise * 0.82), guard = 18 * k;
  const lines = Array.from({ length: s.bays + 1 }, (_, i) => (i * (W - f)) / s.bays), deep = s.rows * s.run + m, ys = Array.from({ length: s.rows + 1 }, (_, i) => i * s.run), top = (i: number) => s.first + i * s.rise, seat = Math.min(6 * k, s.run * 0.36);
  const way = s.aisle === 'none' ? -1 : s.aisle === 'left' ? 0 : s.aisle === 'right' ? s.bays - 1 : Math.floor((s.bays - 1) / 2);
  return { nose: Math.max(1.4 * k, 1.2), k, m, f, tb, W, sit, guard, lines, deep, ys, top, seat, way };
}
/** A coupler where two tubes meet: a small plate over both, with its bolt. */
const joint = (s: Sheet, [u, v]: Vec2, m: number) => { const h = m * 0.85; s.full.push(rect(u - h, v - h, u + h, v + h)); };
/** Planks side by side as one part: a groove between each two, their ends a little apart in shade. */
function planks(T: Tools, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, joints: readonly number[]) {
  const { k } = T, n = Math.max(1, Math.round((y1 - y0) / (5.4 * k))), g = Math.max(0.4, 0.5 * k), d = Math.min(0.5, (z1 - z0) * 0.4);
  const cuts = [...Array.from({ length: n - 1 }, (_, j) => { const y = y0 + ((j + 1) * (y1 - y0)) / n; return T.box(x0 - 1, y - g / 2, z1 - d, x1 + 1, y + g / 2, z1 + 1); }), ...joints.filter((u) => u > x0 + 2 && u < x1 - 2).map((u) => T.box(u - 0.2, y0 - 1, z1 - d * 0.7, u + 0.2, y1 + 1, z1 + 1))];
  return tagged(T.own, T.minus(T.box(x0, y0, z0, x1, y1, z1), ...cuts), 'wood', 0, 'prop');
}
function standParts(s: Stand): PlainPart[] {
  const p = plan(s), { nose, k, m, f, tb, W, sit, guard, lines, deep, ys, top, seat, way } = p, parts: PlainPart[] = [], last = lines.length - 1, paint = s.frames as Paint, bar = m * 0.86, high = top(s.rows - 1) + guard;
  // Where the seats stop for the steps, each a bay.
  const open: Vec2 | null = way < 0 ? null : [lines[way] + (way ? f / 2 : 0), lines[way + 1] + (way + 1 < last ? f / 2 : f)];
  lines.forEach((u, i) => {
    const end = i === 0 || i === last;
    parts.push({
      id: 'frame-' + (i + 1), name: 'Frame ' + (i + 1), role: 'frame', pose: i === last ? RIGHT : LEFT, apart: [(i - last / 2) * 9, 0, 0],
      make: (T) => {
        const d = sheet(), at = (j: number) => ys[j] + m / 2, up = (j: number) => (j < s.rows ? top(j) - tb : high), foot = 2.2 * k;
        for (let j = 0; j <= s.rows; j++) { d.full.push(rect(ys[j], 0, ys[j] + m, end && s.ends && j < s.rows ? top(j) + (j % 2 && s.rows > 3 ? 0 : guard) : up(j))); d.full.push(rect(ys[j] - (j ? 0.9 * k : 0), 0, ys[j] + m + 0.9 * k, 1.2 * k)); }
        // A tube along the foot, one under every deck, an arm for each plank to sit on.
        d.full.push(rect(0.1, foot, deep - 0.1, foot + bar));
        for (let j = 0; j < s.rows; j++) {
          const z = top(j) - tb;
          d.full.push(rect(ys[j] + 0.1, z - bar, ys[j + 1] + m - 0.1, z), rect(ys[j + 1] - seat, top(j) + sit - tb - bar, ys[j + 1] + 0.1, top(j) + sit - tb));
          d.full.push(rect(ys[j + 1], 0, ys[j + 1] + m, Math.max(j + 1 < s.rows ? 0 : high, top(j) + sit - tb)));
          for (const [q, z1] of [[j, z - 0.7 * m], [j + 1, z - 0.7 * m], [j, foot + bar / 2]] as const) if (z1 > foot) joint(d, [at(q), z1], m * 0.8);
          // Braces, to and fro, wherever the bay under the deck is high enough.
          if (z - bar - foot - bar > 2.4 * m) d.bars.push(barRing(j % 2 ? [at(j), z - bar / 2] : [at(j), foot + bar / 2], j % 2 ? [at(j + 1), foot + bar / 2] : [at(j + 1), z - bar / 2], bar * 0.8));
        }
        if (end && s.ends) {
          // The handrail climbs with the rows, a second tube half way; where the rows are steep the seats are high, and it goes over them.
          const over = s.seats === 'none' ? 0 : sit + (s.seats === 'planks' ? 0 : 1.1 * k) + 0.15 + bar;
          for (const h of [guard, Math.max(guard * 0.62, over)]) d.full.push(barRing([at(0), top(0) + h - bar / 2], [at(s.rows - 1), top(s.rows - 1) + h - bar / 2], bar), barRing([at(s.rows - 1), top(s.rows - 1) + h - bar / 2], [at(s.rows), top(s.rows - 1) + h - bar / 2], bar));
        }
        return steelSheet(T, d, f, Y, Z, i === last ? [u, 0, 0] : [u + f, 0, 0], i === last ? X : LEFT, { paint, within: [-3 * k, 0, deep, high + 0.01] });
      },
    });
  });
  const middles = lines.slice(1, -1).map((u) => u + f / 2);
  for (let j = 0; j < s.rows; j++) {
    const z = top(j), y0 = ys[j] + (j ? 0 : -nose), y1 = ys[j + 1] - 0.15, spans = cutAt(0, W, middles);
    // The deck lies on the tubes, notched for the posts of the end frames.
    spans.forEach(([a, b], c) => parts.push({
      id: 'deck-' + (j + 1) + half(spans, c).id, name: 'Deck, row ' + (j + 1) + half(spans, c).name, role: 'floor', pose: 'up', apart: [(c - (spans.length - 1) / 2) * 8, 0, 8 + j * 4],
      make: (T) => {
        const plate = planks(T, a + (c ? 0.05 : 0), b - (c < spans.length - 1 ? 0.05 : 0), y0, y1, z - tb, z, middles), g = 0.2, notch = s.ends ? [lines[0], lines[last]].map((u) => T.box(u - 1, ys[j] - g, z - tb - 1, u + f + g + (u ? 1 : 0), ys[j] + m + g, z + 1)) : [];
        // At the front the board stands before the posts too.
        return notch.length ? T.own(T.minus(plate, ...notch).decompose().map(T.own).reduce((x, q) => (q.volume() > x.volume() ? q : x))) : plate;
      },
    }));
    // The plank to sit on, left out where the steps go up.
    if (s.seats !== 'none') {
      const ends: Vec2[] = open ? ([[0, open[0]], [open[1], W]] as Vec2[]).filter(([a, b]) => b - a > 8 * k) : [[0, W]];
      const bits = ends.flatMap(([a, b]) => cutAt(a, b, middles));
      bits.forEach(([a, b], c) => parts.push({
        id: 'seat-' + (j + 1) + (bits.length > 1 ? '-' + (c + 1) : ''), name: 'Seats, row ' + (j + 1) + (bits.length > 1 ? ', ' + (c + 1) + ' of ' + bits.length : ''), role: 'floor', pose: 'up', apart: [(c - (bits.length - 1) / 2) * 8, 0, 14 + j * 4],
        make: (T) => {
          const z1 = z + sit, a0 = a + 0.05, b0 = b - 0.05, y2 = ys[j + 1] - 0.15 - 0.2 * m, y3 = y2 - seat, plank = planks(T, a0, b0, y3, y2, z1 - tb, z1, middles);
          if (s.seats === 'planks') return plank;
          // Seats apart from each other: a shallow shell on the plank for each.
          const n = Math.max(1, Math.floor((b0 - a0) / (7.4 * k))), w = (b0 - a0) / n, shells = Array.from({ length: n }, (_, q) => { const u0 = a0 + q * w + 0.6 * k, u1 = a0 + (q + 1) * w - 0.6 * k; return T.minus(T.box(u0, y3 + 0.2, z1 - tb + 0.05, u1, y2 - 0.2, z1 + 1.1 * k), T.box(u0 + 0.9 * k, y3 - 1, z1 + 0.5 * k, u1 - 0.9 * k, y2 - 0.2 - Math.max(0.8, 0.9 * k), z1 + 5)); });
          return T.union(plank, ...shells.map((q) => tagged(T.own, q, s.seats, ACCENT_MARK, 'prop')));
        },
      }));
    }
  }
  // Steps up through the rows: a tread half way up to each next deck, and a flight to the first.
  if (open) {
    const w = Math.min(open[1] - open[0] - 2 * k, 20 * k), u = (open[0] + open[1]) / 2, tread = Math.min(6.5 * k, s.run * 0.4);
    for (let j = 0; j < s.rows - 1; j++) parts.push({
      id: 'step-' + (j + 1), name: 'Step, row ' + (j + 1), role: 'floor', pose: 'up', apart: [0, 0, 20 + j * 4],
      make: (T) => { const y1 = ys[j + 1] - 0.15, z0 = top(j) + 0.05, z1 = top(j) + s.rise / 2; return tagged(T.own, T.minus(T.box(u - w / 2, y1 - tread, z0, u + w / 2, y1, z1), T.box(u - w / 2 - 1, y1 - tread + 1.4 * k, z1 - 0.3, u + w / 2 + 1, y1 - tread + 1.4 * k + 0.5, z1 + 1)), 'wood', 0, 'prop'); },
    });
    const n = Math.max(1, Math.round(s.first / (5.6 * k))), rise = s.first / n, go = Math.max(5.6 * k, rise), y1 = -nose - 0.1;
    if (n > 1) parts.push({
      id: 'steps', name: 'Steps at the front', role: 'floor', pose: 'up', apart: [0, -20, 0],
      make: (T) => {
        const ring: Ring = [[y1, 0], [y1, (n - 1) * rise]];
        for (let q = n - 1; q > 0; q--) ring.push([y1 - (n - q) * go, q * rise], [y1 - (n - q) * go, (q - 1) * rise]);
        const flight = T.sweep(ring.filter((v, q) => !q || v[0] !== ring[q - 1][0] || v[1] !== ring[q - 1][1]), Y, Z, [0, 0, 0], X, u - w / 2, u + w / 2), nose = Array.from({ length: n - 1 }, (_, q) => T.box(u - w / 2 + 1 * k, y1 - (n - 1 - q) * go + 1.2 * k, (q + 1) * rise - 0.3, u + w / 2 - 1 * k, y1 - (n - 1 - q) * go + 1.2 * k + 0.5, (q + 1) * rise + 1));
        return tagged(T.own, T.minus(flight, ...nose), 'wood', 0, 'prop');
      },
    });
  }
  // The railing at the back, from the ground up: posts between tubes and long braces, netting or a banner on it.
  const railing = (id: string, name: string, y: number, dir: typeof FRONT, z0: number, z1: number, gaps: Vec2 | null, back: boolean) => {
    // Open where the steps come up: a length each side of them.
    const spans = (gaps ? ([[0, gaps[0]], [gaps[1], W]] as Vec2[]).filter(([a, b]) => b - a > 8 * k) : ([[0, W]] as Vec2[])).flatMap(([a, b]) => cutAt(a, b, middles));
    const on = Math.floor((spans.length - 1) / 2), size = back && s.back !== 'open' && spans.length ? fitHeight(s.text, spans[on][1] - (spans[on][1] < W ? 0.05 : 0) - spans[on][0] - (spans[on][0] > 0 ? 0.05 : 0) - 8 * k, Math.min(LETTERING.height[1], (z1 - top(s.rows - 1) - 0.8 * k) * 0.5)) : Infinity;
    checkName(s.text, size, 'the cloth of the stand');
    spans.forEach(([a, b], c) => {
      parts.push({
        id: id + half(spans, c).id, name: name + half(spans, c).name, role: 'frame', pose: dir, apart: [(c - (spans.length - 1) / 2) * 8, back ? 22 : -22, 0],
        make: (T) => {
          const d = sheet(), g0 = a + (a > 0 ? 0.05 : 0), g1 = b - (b < W ? 0.05 : 0), deck = top(s.rows - 1), posts = lines.flatMap((v, q) => (q < last ? [v, v + (lines[q + 1] - v) / 2] : [v + f - bar])).filter((v) => v >= a - 0.1 && v < b - 1.4 * bar);
          const rails = back ? [3 * k, deck - bar, deck + guard * 0.5, z1 - bar] : [z0 + 0.8 * k, z0 + (z1 - z0) * 0.55, z1 - bar];
          for (const z of rails) d.full.push(rect(g0, z, g1, z + bar));
          // A post at either end of its own too: beside the steps none of the frames is there.
          for (const v of [...(posts.some((q) => q < g0 + 1.4 * bar) ? [] : [g0]), ...posts, g1 - bar]) d.full.push(rect(Math.max(g0, v), back ? 0 : z0, Math.max(g0, v) + bar, z1));
          if (back && deck > 14 * k) for (let q = 0; q < last; q++) if (lines[q] >= a - 1 && lines[q + 1] <= b + 1) for (const [l, r] of [[lines[q], (lines[q] + lines[q + 1]) / 2], [(lines[q] + lines[q + 1]) / 2, lines[q + 1]]]) { d.bars.push(barRing([l + bar / 2, 3 * k + bar / 2], [r + bar / 2, deck - bar / 2], bar * 0.85), barRing([l + bar / 2, deck - bar / 2], [r + bar / 2, 3 * k + bar / 2], bar * 0.85)); }
          const solid = steelSheet(T, d, f * 0.9, X, Z, [0, y, 0], dir, { paint, within: [g0, 0, g1, 1e4] });
          if (!back || s.back === 'open') return solid;
          // Cloth over the railing at the back, laced to its tubes; on a banner the name.
          const tc = thick(0.9, 0.8), lay = (cs: CrossSection | Ring, from: number, to: number) => T.sweep(cs, X, Z, [0, y, 0], dir, from, to), low = deck + 0.8 * k, room = rect(g0 + 0.8 * k, low, g1 - 0.8 * k, z1 - 0.7 * k), bits: Manifold[] = [cloth(T, lay(room, 0, tc + f * 0.9 * 0.2), s.back)];
          if (s.text && c === on) {
            // Read from behind: turned round for whoever walks there.
            const t1 = f * 0.9 + 0.1;
            const words = T.own(raisedText(T.wasm, T.own, s.text, size, [0, 0], -0.01, LETTERING.depth).transform([-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, (g0 + g1) / 2, y + t1, (low + z1) / 2, 1])), pad = lay(rect((g0 + g1) / 2 - (g1 - g0) / 2 + 3 * k, low + 1.4 * k, (g0 + g1) / 2 + (g1 - g0) / 2 - 3 * k, z1 - 1.6 * k), 0, t1); bits.push(tagged(T.own, pad, s.back, ACCENT_MARK, 'prop'), tagged(T.own, words, s.back === 'white' || s.back === 'yellow' ? 'pitboard' : 'signboard', ACCENT_MARK, 'prop'));
          }
          // The cloth is the part's own colour; its tubes are painted over it, in theirs.
          return T.union(...bits, tagged(T.own, solid, ({ steel: 'galvanised', iron: 'black' } as Record<string, string>)[s.frames] ?? s.frames, ACCENT_MARK, 'prop'));
        },
      });
    });
  };
  railing('back', 'Railing and braces at the back', deep + 0.1, REAR, 0, high, null, true);
  if (s.front) railing('front', 'Railing at the front', -nose - 0.1, FRONT, Math.max(0, top(0) - tb), top(0) + guard * 0.8, open, false);
  return parts;
}
export const scaffoldStand = plainKind<Stand>({
  kind: 'scaffoldstand',
  title: 'Scaffold stand',
  hint: 'A simple stand for a campsite or a bank beside the track: frames of steel tube with boards to stand on and planks to sit on, a railing, and steps up through the rows. The frames and railings print flat, the boards as they lie.',
  defaults: { kind: 'scaffoldstand', bays: 3, bayWidth: 48, rows: 5, run: 19, rise: 8, first: 14, seats: 'planks', aisle: 'middle', back: 'blue', ends: true, front: true, frames: 'steel', text: '' },
  limits: { bays: [1, 10], bayWidth: [26, 90], rows: [1, 9], run: [15, 32], rise: [6, 16], first: [6, 60] },
  counts: ['bays', 'rows'],
  fields: [
    ['bays', 'Bays'], ['bayWidth', 'Width of a bay'], ['rows', 'Rows'], ['run', 'Depth of a row'], ['rise', 'Each row higher by'], ['first', 'Height of the lowest deck'],
    ['seats', 'To sit on', [['none', 'Nothing, to stand on'], ['planks', 'Planks'], ['red', 'Red seats'], ['blue', 'Blue seats'], ['yellow', 'Yellow seats'], ['green', 'Green seats']]],
    ['aisle', 'Steps up through it', [['none', 'None'], ['left', 'In the bay at the left'], ['middle', 'In the middle'], ['right', 'In the bay at the right']]],
    ['back', 'On the railing at the back', [['open', 'Nothing'], ['blue', 'Blue cloth'], ['green', 'Green cloth'], ['red', 'Red cloth'], ['white', 'White cloth'], ['yellow', 'Yellow cloth']]], ['text', 'Name on the cloth', null, ['back', 'blue', 'green', 'red', 'white', 'yellow']],
    ['ends', 'Handrails at both ends'], ['front', 'Railing at the front'], ['frames', 'Tubes', [['steel', 'Galvanised'], ['iron', 'Dark grey'], ['yellow', 'Yellow'], ['green', 'Green'], ['white', 'White']]],
  ],
  check: (s) => {
    checkText(s.text, 'The name');
    const p = plan(s), mm = (v: number) => String(Math.floor(v * 10) / 10), most = 184;
    if (p.deep > most) throw Error('The frames are too deep to print in one piece: at most ' + Math.floor((most - p.m) / s.run) + ' rows of this depth.');
    if (p.top(s.rows - 1) + p.guard > most) throw Error('The frames are too high to print in one piece: fewer rows, or the lowest deck ' + mm(most - p.top(s.rows - 1) - p.guard + s.first) + ' mm high at most.');
    if (s.first < p.tb + 2.2 * p.k + 3 * p.m) throw Error('The lowest deck is too low for the tubes under it: at least ' + String(Math.ceil((p.tb + 2.2 * p.k + 3 * p.m) * 10) / 10) + ' mm high.');
    standParts(s);
    if (s.aisle !== 'none' && s.bays === 1 && s.seats !== 'none') throw Error('With one bay the steps would take all the seats: add a bay, or leave the steps out.');
  },
  parts: standParts,
  footprint: (s) => { const { nose, k, W, deep, way } = plan(s), n = Math.max(1, Math.round(s.first / (5.6 * k))), go = way < 0 || n < 2 ? 0 : (n - 1) * Math.max(5.6 * k, s.first / n); return [-1, -go - nose - 3.1 * k - 0.5, W + 1, deep + 4 * k + 1]; },
  about: (s, fmt) => 'A scaffold stand of ' + s.rows + (s.rows > 1 ? ' rows, ' : ' row, ') + fmt(s.bays * s.bayWidth) + ' mm wide.',
  steps: (s) => ['Stand the frames on the table, evenly apart, and glue the railing at the back across them.', 'Lay the decks on the tubes and glue them, the lowest first' + (s.seats === 'none' ? '.' : '; then the seats on their arms.'), ...(s.aisle === 'none' ? [] : ['Glue the steps on the decks in the bay without seats.']), ...(s.front ? ['Glue the railing at the front against the lowest deck.'] : [])],
  printing: 'Everything prints without supports: the frames on their side, the railings on their back, the boards as they lie.',
});
