// A link bridge from an upper floor across to the next building, an add-on
// (extras.ts): a floor of planks between two sides, each side a board with a
// name on it, a railing in the style of the buildings' own and, under a roof,
// posts, all in one flat piece; strips on both walls carry it, or at its far
// end its own legs. A long one comes in pieces that meet over a trestle.
import { checkEnds, checkJuts } from './endurance-wall.ts';
import { num, onWallPick, pick, railingChoices, words, type Field } from './extra-fields.ts';
import { barRing } from './lattice.ts';
import { LETTERING, checkText, fitHeight, raisedText } from './lettering.ts';
import { painted } from './building-texture.ts';
import { rect, thick } from './plain-shapes.ts';
import { railingPanel, type RailingStyle } from './railing-panel.ts';
import { accent, coat, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { edgedRoof } from './trim-roof.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
export const LINK_BRIDGE_FIELDS: readonly Field[] = [
  onWallPick('right'), pick('storey', 'At storey', '2', ...[2, 3, 4, 5, 6].map((n): [string, string] => [String(n), String(n)])), num('at', 'Middle from the left end', 55, 0, 1500), num('width', 'Width of its floor', 30, 14, 120), num('long', 'Length, to the next building', 80, 20, 540),
  pick('far', 'Its far end', 'wall', ['wall', 'On the next building'], ['legs', 'On its own legs']), num('high', 'Height of the railing', 20, 8, 40), pick('railing', 'Railing', 'bars', ...railingChoices), words('text', 'Name on its sides'), num('board', 'Boards along its sides, high', 11, 6, 30),
  pick('top', 'Its roof', 'flat', ['none', 'None'], ['flat', 'Flat'], ['gable', 'Pointed']), num('head', 'Height under its roof', 47, 26, 90),
  pick('paint', 'Sides and legs in', 'trim', ['trim', 'As the trim'], ['timber', 'Wood'], ['white', 'White'], ['iron', 'Dark grey'], ['steel', 'Bare metal'], ['red', 'Red']),
];
export interface LinkBridgeSettings { wall: Side; storey: string; at: number; width: number; long: number; far: string; high: number; railing: string; text: string; board: number; top: string; head: number; paint: string }
export const idleLinkBridge = (e: { [key: string]: unknown }) => (e.top === 'none' ? ['head'] : []);
/** The longest piece of it. */
const LONG = 184;
/** In how many pieces it comes: an odd number with a name, which goes on the middle one. */
const piecesOf = (e: { long?: unknown; text?: unknown }) => { const n = Math.max(1, Math.ceil(Number(e.long) / LONG - 1e-9)); return e.text && n % 2 === 0 ? n + 1 : n; };
/** Whether any of it stands on the table. */
export const linkBridgeOnTable = (e: { [key: string]: unknown }) => e.far === 'legs' || piecesOf(e) > 1;

export function linkBridgePlan(e: LinkBridgeSettings, P: WallPlace, name = 'Link bridge'): WallPlan {
  const k = detailScale(), s = P.levels[Number(e.storey) - 1], L = e.long, slab = thick(2.6, 1.6), t = thick(2, 1.4), proud = Math.max(0.5, 0.7 * k), curb = 1.4 * k, hi = e.width / 2, h = hi + t + proud, text = checkText(e.text, 'The name on the link bridge'), roofed = e.top !== 'none';
  if (P.levels.length < 2) throw Error(name + ' goes to an upper floor: add a storey first.');
  if (!s) throw Error(name + ' is on storey ' + e.storey + ': the building has ' + P.levels.length + '.');
  const F = s.floor - 0.1, z0 = F - slab, ledge = Math.min(4 * k, 5), board = Math.max(e.board, slab + curb + 0.4), zb = F + curb - board, low = Math.min(zb, z0 - ledge - 0.05), beam = 2.6 * k, eave = F + e.head, lid = thick(2.2, 1.5), over = 2.2 * k, rise = e.top === 'gable' ? h * 0.45 : 0, top = roofed ? eave + lid + rise : F + curb + e.high;
  if (F + curb + e.high > eave - beam - 4 * k && roofed) throw Error(name + ' has its roof too low over the railing: at least ' + mm(Math.ceil(e.high + curb + beam + 4 * k)) + ' mm, or a lower railing.');
  if (Math.max(top, F + curb + e.high) - zb > 186 || 2 * (h + over) > 186) throw Error(name + ' is too large for the plate: make it narrower or its roof lower.');
  const { span, holes } = wallRoom(P, e.wall, top, name), wide = roofed ? h + over : h;
  checkEnds(name, e.at, wide, span, e.width);
  const mine = holes.map(([a, b, c, d]): OnWall => [a - e.at, b, c - e.at, d]);
  if (mine.some((q) => meets(q, [-h, low, h, F - 0.3], 0.1))) throw Error(name + ' has its floor across a window or a door: make the ones of the storey below lower, or move it.');
  const above = roofed ? mine.filter((q) => meets(q, [-wide, eave - 0.2, wide, top], 0.1)) : [];
  if (above.length) throw Error(name + ' has its roof across a window or a door: make the height under its roof at least ' + mm(Math.ceil(Math.max(...above.map((q) => q[3])) - F + 0.4)) + ' mm, or move it.');
  // Its sides do not end in front of a window or a door.
  for (const q of mine) if (q[1] < (roofed ? eave : F + e.high) && q[3] > F) for (const d of [-1, 1]) if (q[0] < Math.max(d * hi, d * h) + 0.3 && q[2] > Math.min(d * hi, d * h) - 0.3) throw Error(name + ' ends in front of a window or a door: make it wider or narrower, or move it.');
  const eaves = P.open ? P.levels.at(-1)!.eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * wide), L)));
  if (top > eaves - 0.3) throw Error(name + ' reaches up into the roof of the building: make ' + (roofed ? 'its roof' : 'the railing') + ' lower, or the storey higher.');
  if (P.columns(e.wall).deep) throw Error(name + ' cannot go on a wall with steel columns outside: take those off, or choose another wall.');
  // Its floor, its sides and its roof meet the wall, not what is between them. Frames, sills and lintels are in the holes above, to their own size.
  const sides = roofed ? eave : F + curb + e.high, bare = { ...P, juts: (w: Side) => P.juts(w).filter((j) => !/^the (frame|sill|lintel) /.test(j.name)) }, boxes: OnWall[] = [[-h, low, h, F - 0.05], [-h - 0.3, low, 0.3 - hi, sides], [hi - 0.3, low, h + 0.3, sides], ...(roofed ? [[-wide, eave, wide, top] as OnWall] : [])];
  for (const box of boxes) checkJuts(name, bare, e.wall, [e.at + box[0], box[1], e.at + box[2], box[3]], 0.6 * k);
  // Clear of the way up the outside: its box on the plan of the ground floor, and the bridge's.
  const { width: W, depth: D } = P.levels[0], along: OnWall = [e.at - wide, 0, e.at + wide, L], plan = ({ front: [along[0], -L, along[2], 0], back: [W - along[2], D, W - along[0], D + L], left: [-L, D - along[2], 0, D - along[0]], right: [W, along[0], W + L, along[2]] } satisfies Record<Side, OnWall>)[e.wall];
  for (const q of P.down()) if (/^the (.* )?(ladder|stair|staircase)$/.test(q.name) && meets(plan, q.box as unknown as OnWall)) throw Error(name + ' runs into ' + q.name + ': move one of them.');
  const near = Math.max(GAP, P.relief + GAP), n = piecesOf(e), y0 = near, y1 = L - near, cut = Array.from({ length: n + 1 }, (_, i) => y0 + ((y1 - y0) * i) / n), middle = (n - 1) / 2, legs = e.far === 'legs', tl = Math.max(2.4, 3.6 * k);
  const base = P.out(e.wall, false), feet = [...cut.slice(1, -1).map((y): Vec2 => [y - tl / 2, y + tl / 2]), ...(legs ? [[y1 - tl - 1.5 * k, y1 - 1.5 * k] as Vec2] : [])];
  if (y1 - y0 < 8 * k) throw Error(name + ' is too short: at least ' + mm(Math.ceil(8 * k + 2 * near)) + ' mm here.');
  if (feet.length && feet[0][0] < base + 1) throw Error(name + ' has its legs on the base of the building: make it at least ' + mm(Math.ceil(L + base + 1 - feet[0][0])) + ' mm long.');
  if (feet.length && z0 > 186) throw Error(name + ' is too high for legs in one piece: put it on a lower storey, or make it at most ' + LONG + ' mm long and rest it on the next building.');
  const size = text ? fitHeight(text, (y1 - y0) / n - 6 * k, Math.min(LETTERING.height[1], board - 2.6 * k)) : 0;
  if (text && size < 2.2) throw Error(name + ' has no room for “' + text + '” on its sides: make the boards higher or the bridge longer, or the name shorter.');
  const colour = (T: Tools, m: Manifold) => (e.paint === 'trim' ? painted(T.own, m, 'trim') : coat(T.own, m, e.paint as Paint)), tag = (i: number) => (n > 1 ? '-' + (i + 1) : ''), of = (i: number) => (n > 1 ? ' ' + (i + 1) + ' of ' + n : ''), items: WallItem[] = [];
  const ends = (i: number): Vec2 => [cut[i] + (i ? 0.05 : 0), cut[i + 1] - (i < n - 1 ? 0.05 : 0)];
  for (let i = 0; i < n; i++) {
    const [a, b] = ends(i), away = (i - (n - 1) / 2) * -8;
    items.push({
      key: 'floor' + tag(i), name: ', floor' + of(i), role: 'floor', up: Z, apart: [0, away, 0],
      make: (T) => { const planks = Math.max(1, Math.round((b - a) / (4.5 * k))), g = Math.max(0.4, 0.5 * k); return T.minus(T.box(-hi + 0.1, -b, z0, hi - 0.1, -a, F), ...Array.from({ length: planks - 1 }, (_, j) => { const y = -a - ((j + 1) * (b - a)) / planks; return T.box(-hi, y - g / 2, F - 0.4, hi, y + g / 2, F + 1); })); },
    });
    for (const d of [-1, 1] as const) items.push({
      key: (d < 0 ? 'left' : 'right') + tag(i), name: ', ' + (d < 0 ? 'left' : 'right') + ' side' + of(i), role: text && e.paint === 'trim' ? 'wall' : 'frame', up: [d, 0, 0], apart: [d * 18, away, 6],
      make: (T) => {
        // Seen from the side: along the bridge, and up. Its inside is flat, the board stands out of it.
        const run = (r: Ring, q0: number, q1: number) => T.sweep(r, OUT, Z, O, X, d < 0 ? -hi - q1 : hi + q0, d < 0 ? -hi - q0 : hi + q1), len = b - a, foot = F + curb - 0.05;
        const rail = railingPanel(T.wasm, T.own, e.railing as RailingStyle, { len, height: e.high, band: Math.max(1.2, 1.8 * k), thick: t, post: Math.max(2.2, 2.8 * k) });
        const bits = [d < 0 ? T.own(rail.transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, -hi - t, -b, foot, 1])) : T.own(rail.transform([0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, hi + t, -a, foot, 1]))];
        const line = Math.max(0.6, 0.8 * k);
        bits.push(run(rect(a, zb, b, F + curb), 0, t + proud - 0.4), run(rect(a, zb, b, zb + line), 0, t + proud), run(rect(a, F + curb - line, b, F + curb), 0, t + proud));
        if (roofed) {
          const pw = Math.max(1.8, 2.6 * k), posts = Math.max(1, Math.round((len - pw) / (38 * k))), brace = Math.min(7 * k, ((len - pw) / posts) * 0.35, e.head - e.high - curb - beam - 1);
          bits.push(run(rect(a, eave - beam, b, eave), 0, t));
          for (let j = 0; j <= posts; j++) {
            const u = a + (j * (len - pw)) / posts;
            bits.push(run(rect(u, F, u + pw, eave - 0.1), 0, t));
            // A small brace each side up to the beam.
            if (brace > 1.5 * k) for (const q of [-1, 1]) if ((q < 0 && j) || (q > 0 && j < posts)) { const c = q < 0 ? u : u + pw, w = Math.max(1, 1.2 * k), v = eave - beam; bits.push(run([[c - q * 0.2, v - brace], [c - q * 0.2, v - brace - w * 1.4], [c + q * (brace + w * 1.4), v + 0.1], [c + q * brace, v + 0.1]], 0, t)); }
          }
        }
        let body = colour(T, T.union(...bits));
        if (text) {
          const field = T.own(run(rect(a + line, zb + line, b - line, F + curb - line), t + proud - 0.9, t + proud - 0.39).intersect(body)), mid = -(a + b) / 2;
          body = T.union(T.minus(body, field), e.paint === 'trim' ? painted(T.own, field, 'door') : accent(T.own, field, e.paint === 'iron' ? 'white' : 'iron'));
          if (i === middle) { const letters = T.own(raisedText(T.wasm, T.own, text, size, [0, (zb + F + curb) / 2], -0.1, 0.4 + 0.25).transform(d < 0 ? [0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, -hi - t - proud + 0.4, mid, 0, 1] : [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, hi + t + proud - 0.4, mid, 0, 1])); body = T.union(body, e.paint === 'trim' ? painted(T.own, letters, 'trim') : accent(T.own, letters, e.paint === 'iron' ? 'iron' : 'white')); }
        }
        return body;
      },
    });
    if (roofed) items.push({
      key: 'roof' + tag(i), name: ', roof' + of(i), role: 'roof', up: Z, apart: [0, away, 26],
      make: (T) => {
        const w = h + over, z = eave + 0.05, ring: Ring = rise ? [[-w, z], [w, z], [w, z + lid], [0, z + lid + rise], [-w, z + lid]] : rect(-w, z, w, z + lid);
        return edgedRoof(T.own, T.sweep(ring, X, Z, O, [0, 1, 0], -b, -a), T.poly(rect(-w, -y1, w, -y0)), 'trim');
      },
    });
  }
  const strip = (key: string, what: string, up: Vec3, a: number, b: number, apart: Vec3): WallItem => ({ key, name: what, role: 'frame', up, apart, ...(key === 'strip' && { clear: 'y' as const }), make: (T) => colour(T, T.box(-hi + 0.1, -b, z0 - ledge - 0.05, hi - 0.1, -a, z0 - 0.05)) });
  const deep = Math.max(2, 3 * k) + P.relief;
  items.push(strip('strip', ', strip on the wall', OUT, GAP, GAP + deep, [0, -4, -12]));
  if (!legs) items.push(strip('strip-far', ', strip on the next building', [0, 1, 0], L - GAP - deep, L - GAP, [0, -30, -12]));
  feet.forEach(([a, b], j) => items.push({
    key: 'legs' + (feet.length > 1 ? '-' + (j + 1) : ''), name: ', legs' + (feet.length > 1 ? ' ' + (j + 1) : ''), role: 'frame', up: OUT, apart: [0, -12, -20],
    make: (T) => {
      const w = hi - 0.1, m = Math.max(2, 3.2 * k), zt = z0 - 0.05, bays = Math.max(1, Math.round((zt - m) / (2 * w))), step = (zt - m) / bays, rings: Ring[] = [rect(-w, 0, -w + m, zt), rect(w - m, 0, w, zt)], bar = Math.max(1.2, 1.8 * k);
      for (let q = 0; q <= bays; q++) rings.push(rect(-w, q * step, w, q * step + m));
      for (let q = 0; q < bays; q++) for (const d of [-1, 1]) rings.push(barRing([d * (w - m / 2), q * step + m / 2], [-d * (w - m / 2), (q + 1) * step + m / 2], bar));
      return colour(T, T.sweep(T.own(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))).intersect(T.poly(rect(-w, 0, w, zt)))), X, Z, O, [0, 1, 0], -b, -a));
    },
  }));
  return { items, from: e.at - wide - 0.1, to: e.at + wide + 0.1, deep: L, mirrored: false, at: e.at, high: [low, top + 0.2] };
}
