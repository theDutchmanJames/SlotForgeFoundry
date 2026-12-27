// The start of a drag strip, flat tiles to lay on the table: waiting lanes with
// arrows and their numbers, a water box to each lane with a drain, the lanes to
// the start with rubber on them, the two lines a car stands on and the boxes
// that see it, an island between the lanes and a low wall along both sides. On
// the island, or beside the lanes, a tree of start lights in hoods.
import { painted } from './building-texture.ts';
import { checkText, fitHeight, raisedText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, X, Y, Z, O, half, halves, rect, thick, words } from './plain-shapes.ts';
import { accent, coat } from './steelwork.ts';
import { bevelled, circleOf } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2 } from '../types.ts';

type DragStart = { kind: 'dragstart'; lanes: number; laneWide: number; numbers: string; waiting: number; water: number; staging: number; tree: string; treeHigh: number; barrier: boolean };
const TREES = [['between', 'Between the lanes'], ['beside', 'Beside the lanes'], ['none', 'None']] as const;
const GAP = 0.2;

function plan(d: DragStart) {
  const k = detailScale(), h = thick(2.4, 1.6), island = d.tree === 'between' ? Math.max(13, 18 * k) : 0, left = d.tree === 'between' ? Math.max(1, Math.floor(d.lanes / 2)) : d.lanes;
  const wide = d.lanes * d.laneWide + island, x0 = -wide / 2, long = d.waiting + d.water + d.staging, y0 = -long / 2;
  const lanes = Array.from({ length: d.lanes }, (_, i) => { const a = x0 + i * d.laneWide + (i >= left ? island : 0); return { a: a + GAP / 2, b: a + d.laneWide - GAP / 2, m: a + d.laneWide / 2, name: checkText(words(d.numbers)[i] ?? String(i + 1), 'A number') }; });
  const island0 = x0 + left * d.laneWide, start = y0 + d.waiting + d.water + d.staging * 0.6, wall = { half: Math.max(1.8, 3 * k), high: 13 * k };
  const side = wide / 2 + (d.barrier ? 2 * wall.half + 0.4 : 0), foot = { a: d.tree === 'between' ? island / 2 - 3 * k - 0.35 : 11 * k, high: Math.max(4, 6 * k) };
  const treeX = d.tree === 'between' ? island0 + island / 2 : side + 3 * k + foot.a, treeY = start + foot.a + 6 * k;
  // The lights: two columns, seven rows, the pairs that tell a car it stands right on top.
  const high = d.treeHigh, box = high * 0.62, pitch = (box - 2.4 * k) / 7, r = Math.min(2.1 * k, pitch * 0.36), half2 = 2 * r + Math.max(2.1, 2.6 * k);
  return { k, h, island, island0, lanes, wide, long, y0, start, wall, side, foot, treeX, treeY, high, box, pitch, r, half2, rise: 0.35 };
}
type Plan = ReturnType<typeof plan>;
const flat = (T: Tools, ring: Ring, z0: number, z1: number) => T.own(T.own(T.poly(ring).extrude(z1 - z0)).translate([0, 0, z0]));
const paint = (T: Tools, p: Plan, ring: Ring) => painted(T.own, flat(T, ring, p.h - 0.1, p.h + p.rise), 'trim');
/** Concrete with an edge line along both sides. */
function slab(T: Tools, p: Plan, lane: Plan['lanes'][number], a: number, b: number): Manifold {
  const line = Math.max(0.9, 1.3 * p.k), edge = 1.6 * p.k;
  return T.union(T.box(lane.a, a, 0, lane.b, b, p.h), ...[lane.a + edge, lane.b - edge - line].map((x) => paint(T, p, rect(x, a, x + line, b))));
}
/** A joint across it every so far, through the paint too: paint over a joint would hang. */
function jointed(T: Tools, p: Plan, lane: Plan['lanes'][number], [a, b]: Vec2, m: Manifold, busy: readonly Vec2[] = []): Manifold {
  const n = Math.max(1, Math.round((b - a) / (34 * p.k))), at = Array.from({ length: n - 1 }, (_, i) => a + ((i + 1) * (b - a)) / n).filter((y) => busy.every(([u, v]) => y < u - 1 || y > v + 1));
  return at.length ? T.minus(m, ...at.map((y) => T.box(lane.a - 1, y - 0.3, p.h - 0.4, lane.b + 1, y + 0.3, p.h + 0.5))) : m;
}
function waiting(T: Tools, p: Plan, d: DragStart, lane: Plan['lanes'][number], [a, b]: Vec2, end: number): Manifold {
  const room = d.laneWide * 0.55, bits = [slab(T, p, lane, a, b)], long = b - a, size = Math.min(...p.lanes.map((l) => fitHeight(l.name, room, Math.min(long * 0.36, d.laneWide * 0.5))).filter((v) => v > 0));
  // The number towards the water, an arrow behind it: read by who drives in.
  bits.push(painted(T.own, raisedText(T.wasm, T.own, lane.name, size, [lane.m, b - long * 0.1 - size / 2], p.h - 0.05, p.h + p.rise), 'trim'));
  const y = a + long * 0.08, up = Math.min(long * 0.4, 34 * p.k), w = Math.min(d.laneWide * 0.17, up * 0.4), s = Math.max(0.5, w * 0.24);
  bits.push(paint(T, p, [[lane.m - s, y], [lane.m + s, y], [lane.m + s, y + up * 0.55], [lane.m + w, y + up * 0.55], [lane.m, y + up], [lane.m - w, y + up * 0.55], [lane.m - s, y + up * 0.55]]));
  // Where the waiting ends: a line of dashes.
  if (b >= end - 1e-6) { const n = 5, step = (d.laneWide - 8 * p.k) / (2 * n - 1); for (let i = 0; i < n; i++) { const x = lane.a + 4 * p.k + 2 * i * step; bits.push(paint(T, p, rect(x, b - 2.6 * p.k, x + step, b - 1 * p.k))); } }
  return jointed(T, p, lane, [a, b], T.union(...bits));
}
/** A shallow basin: a painted rim, water with rings in it, a grating it drains through at the far end. */
function waterBox(T: Tools, p: Plan, lane: Plan['lanes'][number], a: number, b: number): Manifold {
  const { k, h } = p, rim = 5 * k, deep = Math.min(h - 1, Math.max(0.6, 1.1 * k)), x0 = lane.a + rim, x1 = lane.b - rim, y0 = a + rim, gutter = Math.max(4, 6 * k), y1 = b - rim - gutter, low = h - deep, e = Math.max(0.5, 0.8 * k);
  const basin = T.own(T.wasm.Manifold.hull([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].flatMap(([x, y]) => { const sx = x === x0 ? e : -e, sy = y === y0 ? e : -e; return [[x + sx, y + sy, low], [x, y, h + 0.01], [x, y, h + 2]] as [number, number, number][]; })));
  const bar = Math.max(0.9, 1 * k), slot = Math.max(0.8, 1 * k), n = Math.max(3, Math.floor((x1 - x0) / (bar + slot))), step = (x1 - x0 + bar) / n, slots = Array.from({ length: n }, (_, i) => T.box(x0 + i * step, b - rim - gutter + 1.4 * k, low, x0 + (i + 1) * step - bar, b - rim, h + 9));
  const body = T.minus(T.box(lane.a, a, 0, lane.b, b, h), basin, ...slots), bits = [body], inside = T.own(T.poly(rect(x0 + e, y0 + e, x1 - e, y1 - e))), W = x1 - x0, L = y1 - y0;
  // Still water with rings where drops fall, drawn as low ridges.
  const wave = Math.max(0.5, 0.7 * k), rings = ([[0.32, 0.6, 0.42], [0.72, 0.36, 0.34], [0.8, 0.82, 0.2]] as const).flatMap(([u, v, s]) => [1, 0.66, 0.34].map((f) => ({ c: [x0 + u * W, y0 + v * L] as Vec2, r: (f * s * Math.min(W, L)) }))).filter((q) => q.r > 1.4 * wave);
  const drawn = T.own(T.wasm.CrossSection.union(rings.map(({ c, r }) => T.own(T.poly(circleOf(c, r)).subtract(T.poly(circleOf(c, r - wave)))))));
  bits.push(accent(T.own, T.own(T.own(inside.extrude(0.25)).translate([0, 0, low - 0.05])), 'glass'), accent(T.own, T.own(T.own(T.own(drawn.intersect(inside)).extrude(0.35)).translate([0, 0, low + 0.15])), 'glass'));
  // Slanting stripes along its two sides.
  const s = Math.max(2, 3.4 * k), m = Math.floor((b - a - 2 * k) / (2 * s));
  for (const [u0, u1] of [[lane.a + 0.8 * k, x0 - 0.8 * k], [x1 + 0.8 * k, lane.b - 0.8 * k]]) for (let i = 0; i < m; i++) { const y = a + (b - a - 2 * s * m) / 2 + (2 * i + 0.25) * s, over = Math.min(s * 0.5, u1 - u0); bits.push(paint(T, p, [[u0, y], [u1, y + over], [u1, y + over + s], [u0, y + s]])); }
  return T.union(...bits);
}
function staging(T: Tools, p: Plan, d: DragStart, lane: Plan['lanes'][number], a: number, b: number): Manifold {
  const { k, h } = p, bits = [slab(T, p, lane, a, b)], tread = Math.min(d.laneWide * 0.13, 10 * k), out = d.laneWide * 0.2;
  const within = (y0: number, y1: number, make: (c: number, e: number) => Manifold) => { const c = Math.max(a, y0), e = Math.min(b, y1); if (e - c > 0.6) bits.push(make(c, e)); };
  // Rubber laid down by spinning wheels: broad at first, a little apart in bands further on.
  const from = p.y0 + d.waiting + d.water;
  for (const x of [lane.m - out, lane.m + out]) for (const [u, v, w] of [[0, 0.52, 1], [0.7, 0.96, 0.72]]) within(from + u * d.staging, from + v * d.staging, (c, e) => accent(T.own, flat(T, rect(x - (tread * w) / 2, c, x + (tread * w) / 2, e), h - 0.1, h + 0.22), 'rubber'));
  // The two lines a car stands on, a box at each end that sees its wheel; then the start itself in squares.
  const line = Math.max(0.8, 1 * k), box = Math.max(1.8, 3 * k), x0 = lane.a + 3.4 * k, x1 = lane.b - 3.4 * k, sq = Math.max(1.6, 3 * k);
  for (const y of [p.start - 9 * k, p.start - 4 * k]) {
    within(y - line / 2, y + line / 2, (c, e) => paint(T, p, rect(x0, c, x1, e)));
    if (y - box / 2 > a && y + box / 2 < b) for (const x of [x0, x1 - box]) bits.push(painted(T.own, T.box(x, y - box / 2, h - 0.1, x + box, y + box / 2, h + 3.4 * k), 'door'));
  }
  const n = Math.max(2, Math.floor((x1 - x0) / sq)), w = (x1 - x0) / n;
  for (let r = 0; r < 2; r++) for (let i = r; i < n; i += 2) within(p.start + r * sq, p.start + (r + 1) * sq - (r ? 0 : 0.01), (c, e) => paint(T, p, rect(x0 + i * w, c, x0 + (i + 1) * w, e)));
  return jointed(T, p, lane, [a, b], T.union(...bits), [[p.start - 9 * k - box, p.start + 2 * sq]]);
}
function island(T: Tools, p: Plan, a: number, b: number): Manifold {
  const { k, h } = p, x0 = p.island0 + GAP / 2, x1 = p.island0 + p.island - GAP / 2, top = h + Math.max(1.2, 2.2 * k), e = Math.max(0.5, 0.8 * k), n = Math.max(2, Math.round((b - a) / (13 * k)));
  const kerb = T.sweep([[x0, 0], [x1, 0], [x1, top - e], [x1 - e, top], [x0 + e, top], [x0, top - e]], X, Z, O, Y, a, b), joints = Array.from({ length: n - 1 }, (_, i) => a + ((i + 1) * (b - a)) / n).map((y) => T.minus(T.box(x0 - 1, y - 0.3, h, x1 + 1, y + 0.3, top + 1), T.box(x0 + 3 * k, y - 1, 0, x1 - 3 * k, y + 1, top + 2)));
  // Kerb stones round a bed that lies a little lower, where the tree stands.
  return T.minus(kerb, ...joints, T.box(x0 + 3 * k, a - 1, top - 0.5, x1 - 3 * k, b + 1, top + 1));
}
const islandTop = (p: Plan) => p.h + Math.max(1.2, 2.2 * p.k) - 0.5;
function barrier(T: Tools, p: Plan, x: number, a: number, b: number): Manifold {
  const { half: w, high: H } = p.wall, { k } = p, t = Math.max(0.8, w * 0.42), ring: Ring = [[-w, 0], [w, 0], [w, 1.8 * k], [t * 1.35, H * 0.42], [t, H], [-t, H], [-t * 1.35, H * 0.42], [-w, 1.8 * k]], body = T.sweep(ring.map(([u, z]): Vec2 => [x + u, z]), X, Z, O, Y, a, b), n = Math.max(1, Math.round((b - a) / (30 * k))), step = (b - a) / n, cuts: Manifold[] = [], bands: Manifold[] = [];
  // Blocks end to end: a joint between each two, every other one painted along its top.
  for (let i = 0; i < n; i++) { if (i) cuts.push(T.minus(T.box(x - w - 1, a + i * step - 0.35, -1, x + w + 1, a + i * step + 0.35, H + 1), T.box(x - t * 0.55, a, -2, x + t * 0.55, b, H - 0.5))); if (i % 2 === 0) bands.push(T.box(x - w - 1, a + i * step, H * 0.66, x + w + 1, a + (i + 1) * step, H + 1)); }
  const top = T.union(...bands), stripe = painted(T.own, T.own(body.intersect(top)), 'trim');
  return T.minus(T.union(T.minus(body, top), stripe), ...cuts);
}
const post = () => ({ wide: thick(3.4, 2), deep: thick(3, 1.8) });
function tree(T: Tools, p: Plan, z: number): Manifold {
  const { k, r, half2: h, pitch, box, treeX: x, treeY: y } = p, s = post(), top = z + p.high, foot = top - box, face = y - s.deep / 2, back = y + s.deep / 2, wall = Math.max(0.85, 0.8 * k), hood = Math.max(1.2, 2.2 * k);
  const upright = (ring: Ring, a: number, b: number) => T.sweep(ring, X, Z, O, Y, a, b), bits = [coat(T.own, T.box(x - s.wide / 2, face, z + 1, x + s.wide / 2, back, top - 1)), painted(T.own, upright([[x - h + k, foot], [x + h - k, foot], [x + h, foot + k], [x + h, top - k], [x + h - k, top], [x - h + k, top], [x - h, top - k], [x - h, foot + k]], face, back), 'door')];
  // A rail down its middle, between the two lanes' lights.
  bits.push(coat(T.own, T.box(x - Math.max(0.4, 0.5 * k), face - 0.8 * k, foot + k, x + Math.max(0.4, 0.5 * k), face + 0.1, top - k)));
  const PAINTS = ['white', 'white', 'yellow', 'yellow', 'yellow', 'green', 'red'] as const;
  PAINTS.forEach((colour, row) => {
    const v = top - 1.2 * k - (row + 0.5) * pitch;
    for (const side of [-1, 1]) {
      const u = x + side * (h / 2 + 0.2 * k);
      // The first two rows are pairs of small bulbs, the others one lamp in a hood.
      const lamps: [number, number][] = row < 2 && r > 1.5 ? [[-r * 0.62, r * 0.46], [r * 0.62, r * 0.46]] : [[0, r * (row < 2 ? 0.7 : 0.86)]];
      for (const [du, q] of lamps) { const lamp = upright(circleOf([u + du, v], q, 24), face - Math.max(0.5, 0.7 * k), face + 0.1); bits.push(colour === 'red' ? painted(T.own, lamp, 'trim') : accent(T.own, lamp, colour)); }
      if (row < 2) continue;
      // The hood: over the lamp and down both its sides.
      const arc = (q: number, turn: 1 | -1) => Array.from({ length: 17 }, (_, i): Vec2 => { const a = ((-20 + (220 * (turn > 0 ? i : 16 - i)) / 16) * Math.PI) / 180; return [u + q * Math.cos(a), v + q * Math.sin(a)]; });
      bits.push(coat(T.own, upright([...arc(r * 0.86 + wall + 0.1, 1), ...arc(r * 0.86 + 0.1, -1)], face - hood, face + 0.1), 'iron'));
    }
  });
  return T.union(...bits);
}
function treeFoot(T: Tools, p: Plan, z: number): Manifold {
  const { foot: { a, high }, treeX: x, treeY: y } = p, s = post(), e = high * 0.25;
  return T.minus(T.union(bevelled(T, x - a, y - a, x + a, y + a, z, z + high * 0.5, e * 0.6), bevelled(T, x - a * 0.72, y - a * 0.72, x + a * 0.72, y + a * 0.72, z + high * 0.4, z + high, e)), T.box(x - s.wide / 2 - 0.15, y - s.deep / 2 - 0.15, z + 1, x + s.wide / 2 + 0.15, y + s.deep / 2 + 0.15, z + high + 1));
}

export const dragStart = plainKind<DragStart>({
  kind: 'dragstart',
  title: 'Drag strip start',
  hint: 'Flat tiles to lay on the table, or beside the track: the lanes where they wait, a water box to spin the wheels in, and the start with the two lines a car stands on. Between the lanes or beside them stands a tree of start lights. A length of 0 leaves that piece out; every tile fits the plate, long lanes are cut into pieces.',
  defaults: { kind: 'dragstart', lanes: 2, laneWide: 72, numbers: '1, 2', waiting: 110, water: 70, staging: 130, tree: 'between', treeHigh: 100, barrier: true },
  limits: { lanes: [1, 4], laneWide: [36, 136], waiting: [0, 600], water: [0, 136], staging: [60, 600], treeHigh: [60, 136] },
  counts: ['lanes'],
  fields: [['lanes', 'Lanes'], ['laneWide', 'Width of a lane'], ['numbers', 'Numbers on the lanes, a comma between'], ['waiting', 'Waiting lanes, length'], ['water', 'Water box, length'], ['staging', 'Lanes at the start, length'], ['tree', 'Tree of start lights', TREES], ['treeHigh', 'Height of the tree'], ['barrier', 'A low wall along both sides']],
  check: (d) => {
    const k = detailScale();
    if (words(d.numbers).length > d.lanes) throw Error('There are more numbers than lanes: take fewer numbers, or more lanes.');
    for (const [v, least, name] of [[d.waiting, 40, 'The waiting lanes'], [d.water, 30, 'The water box']] as const) if (v && v < least * k) throw Error(name + ' must be at least ' + Math.ceil(least * k) + ' mm long, or 0 to leave ' + (least === 40 ? 'them' : 'it') + ' out.');
    const p = plan(d);
    if (d.tree !== 'none' && p.r < 0.95) throw Error('The lamps of a tree this low are too small to print: make it at least ' + Math.ceil(d.treeHigh * (1.02 * 0.95) / p.r) + ' mm high, or leave the tree out.');
  },
  parts: (d) => {
    const p = plan(d), list: PlainPart[] = [], y1 = p.y0 + d.waiting, y2 = y1 + d.water, y3 = p.y0 + p.long;
    const tiles = (id: string, name: string, [a, b]: Vec2, dy: number, make: (T: Tools, u: Vec2) => Manifold, dx = 0) => { const cuts = halves(a, b); cuts.forEach((u, i) => { const q = half(cuts, i); list.push({ id: id + q.id, name: name + q.name, role: 'buildingBase', pose: 'up', apart: [dx, dy + (i - (cuts.length - 1) / 2) * 8, 0], make: (T) => make(T, [u[0] + (i ? GAP / 2 : 0), u[1] - (i < cuts.length - 1 ? GAP / 2 : 0)]) }); }); };
    p.lanes.forEach((lane, i) => {
      const n = ', lane ' + (i + 1), dx = (i - (d.lanes - 1) / 2) * 10;
      if (d.waiting) tiles('strip-waiting-' + (i + 1), 'Waiting lane' + n, [p.y0, y1 - GAP], -14, (T, u) => waiting(T, p, d, lane, u, y1 - GAP), dx);
      if (d.water) list.push({ id: 'strip-water-' + (i + 1), name: 'Water box' + n, role: 'buildingBase', pose: 'up', apart: [dx, 0, 0], make: (T) => waterBox(T, p, lane, y1, y2 - GAP) });
      tiles('strip-start-' + (i + 1), 'Start' + n, [y2, y3], 14, (T, u) => staging(T, p, d, lane, ...u), dx);
    });
    if (p.island) tiles('strip-island', 'Island between the lanes', [p.y0, y3], 0, (T, u) => island(T, p, ...u));
    if (d.barrier) for (const [q, side] of [[-1, 'left'], [1, 'right']] as const) tiles('strip-wall-' + side, 'Low wall, ' + side, [p.y0, y3], 0, (T, u) => barrier(T, p, q * (p.wide / 2 + 0.2 + p.wall.half), ...u), q * 16);
    if (d.tree !== 'none') {
      const z = d.tree === 'between' ? islandTop(p) : 0;
      list.push({ id: 'strip-tree-foot', name: 'Foot of the start lights', role: 'frame', pose: 'up', apart: [0, 0, 12], make: (T) => treeFoot(T, p, z + (z ? 0.05 : 0)) }, { id: 'strip-tree', name: 'Start lights', role: 'frame', pose: FRONT, apart: [0, 0, 30], make: (T) => tree(T, p, z + 0.1) });
    }
    return list;
  },
  footprint: (d) => { const p = plan(d), far = d.tree === 'beside' ? p.treeX + p.foot.a : p.side; return [-p.side, p.y0, far, Math.max(p.y0 + p.long, d.tree === 'none' ? -1e9 : p.treeY + p.foot.a)]; },
  about: (d, fmt) => { const p = plan(d); return 'The start of a drag strip with ' + d.lanes + (d.lanes > 1 ? ' lanes' : ' lane') + ' of ' + fmt(d.laneWide) + ' mm, ' + fmt(p.long) + ' mm long.'; },
  steps: (d) => [
    'Lay the tiles on the table in their order: ' + [...(d.waiting ? ['the waiting lanes'] : []), ...(d.water ? ['the water boxes'] : []), 'the start'].join(', ') + '. Double-sided tape under them keeps them in place.',
    ...(d.tree === 'between' ? ['Lay the island between the lanes.'] : []), ...(d.barrier ? ['Stand the low walls along both sides.'] : []),
    ...(d.tree !== 'none' ? ['Glue the start lights in their foot, the lamps towards the cars, and stand them ' + (d.tree === 'between' ? 'on the island, just past the start line.' : 'beside the lanes, just past the start line.')] : []),
  ],
  printing: 'Every tile lies as it is used, its paint up; the low walls stand on their feet; the start lights lie on their back, the hoods up. No supports.',
});
