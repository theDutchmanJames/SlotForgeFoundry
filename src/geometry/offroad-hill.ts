// Hills: the road rises together with its slot and braid, so that the guide
// stays in and an ordinary car can follow.
//
// As with a sloped piece (slope.ts), the piece is first built flat and then
// bent: a point keeps its depth below the road, measured square to it, down
// to under the slot. Two things differ. A hill keeps its length on the table,
// so a layout closes as it does with a flat piece; and it is level at both
// ends, so connectors there are only lifted, never turned. It stands on a
// solid base and prints as it lies, without supports.
//
//   road    rolling road: one wave, or more on a long piece
//   bridge, planks   a deck on a level top, open below, with loose railings
//   arch    a humpback stone bridge with one or more arches, and loose low walls
//   crest   a rally crest: a longer way up than down
import type { Manifold, Ring, Vec2 } from '../types.ts';
import { isHill, offroadBankOn, OFFROAD_DEFAULTS, offroadSettings, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { offroadSite, type OffroadRoad } from './offroad-site.ts';
import { clamp, deckOf, dice, ease, noise, offroadGround, offroadSpan, offroadStrips, OFFROAD_SKIN, type OffroadSite } from './offroad-surface.ts';
import { onLongSide } from './offroad-print.ts';
import { SLOPE_MIN_RADIUS } from './slope.ts';
import type { SolidWorkshop } from './solids.ts';

const { min, max, abs, floor, ceil, round, hypot, sin, cos, sqrt, PI } = Math;
/** How fine the relief on a hill is drawn, mm. */
const OFFROAD_MESH_STEP: Readonly<Record<string, number>> = Object.freeze({ draft: 0.8, fine: 0.4, extra: 0.3 });

// ---- the curve of the road ----

/** Level at each end, for the connectors, mm. */
export const HILL_LEAD = 15;
/** The tightest curve in height a guide and a chassis follow well, over a top and in a dip. */
export const HILL_MIN_RADIUS = SLOPE_MIN_RADIUS;
const DECKS = ['bridge', 'planks'];
type Curve = Pick<OffroadSettings, 'offroadType' | 'offroadHill' | 'offroadHillPart' | 'offroadWave'>;
/** The few settings the curve reads: it is asked for at many places. */
const curveOf = (p: OffroadInput): Curve => {
  const { offroadType, offroadHill, offroadHillPart, offroadWave } = p as Partial<Curve>, d = OFFROAD_DEFAULTS;
  return {
    offroadType: offroadType ?? d.offroadType, offroadHill: offroadHill ?? d.offroadHill,
    offroadHillPart: offroadHillPart ?? d.offroadHillPart, offroadWave: offroadWave ?? d.offroadWave,
  };
};

/** Half the length of the level top, mm. The deck of a bridge is drawn on the middle 40 % (offroad-surface.ts). */
export function hillTop(p: OffroadInput, length: number) {
  const type = curveOf(p).offroadType;
  return DECKS.includes(type) ? length * 0.2 : 0;
}
/** From 0 to 1 on two arcs that meet half way: the widest curve for the dip and the top alike. And how steep it is there. */
function arcs(t: number): Vec2 {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? [2 * x * x, 4 * x] : [1 - 2 * (1 - x) ** 2, 4 * (1 - x)];
}
/** The lift of the road at d, mm, and its rise over run there. */
function hillCurve(o: Curve, length: number, d: number): Vec2 {
  if (o.offroadHillPart === 'down') {
    const [z, rate] = hillCurve({ ...o, offroadHillPart: 'up' }, length, length - d);
    return [z, -rate || 0];
  }
  const lead = min(HILL_LEAD, length * 0.3), top = hillTop(o, length), room = length - 2 * lead;
  let from = lead, to = length - lead, middle = length / 2;
  if (o.offroadHillPart === 'up') middle = top ? length / 2 : to;
  else if (o.offroadType === 'crest') middle = length * 0.54;
  else if (o.offroadType === 'road') {
    const run = room / max(1, round(room / o.offroadWave)), i = clamp(floor((d - lead) / run), 0, round(room / run) - 1);
    from = lead + i * run;
    to = from + run;
    middle = from + run / 2;
  }
  const H = o.offroadHill, up = max(0.01, middle - top - from), down = max(0.01, to - middle - top);
  if (d < middle - top) {
    const [z, rate] = arcs((d - from) / up);
    return [H * z, d <= from ? 0 : (H * rate) / up];
  }
  if (o.offroadHillPart === 'up' || d <= middle + top) return [H, 0];
  const [z, rate] = arcs((to - d) / down);
  return [H * z, d >= to ? 0 : (-H * rate) / down];
}

/** How far the road surface is lifted at d along a piece of this length, mm. Not a hill: 0. */
export function hillAt(p: OffroadInput, length: number, d: number): number {
  return isHill(p) ? hillCurve(curveOf(p), length, clamp(d, 0, length))[0] : 0;
}
/** The smallest radius of the road over a top and in a dip, mm (Infinity: none), and its steepest place in degrees. */
export function hillBend(p: OffroadInput, length: number): { crest: number; dip: number; steepest: number } {
  let over = 0, under = 0, steep = 0;
  if (isHill(p)) {
    const o = curveOf(p), n = 2000, step = length / n;
    let before = hillCurve(o, length, 0)[1];
    for (let i = 1; i <= n; i++) {
      const rate = hillCurve(o, length, i * step)[1], bend = (rate - before) / step / hypot(1, (rate + before) / 2) ** 3;
      over = max(over, -bend);
      under = max(under, bend);
      steep = max(steep, abs(rate));
      before = rate;
    }
  }
  return { crest: over ? 1 / over : Infinity, dip: under ? 1 / under : Infinity, steepest: (Math.atan(steep) * 180) / PI };
}
/** Why a car may not follow this hill, with what would do; null when its curves are wide enough. A warning, never a refusal. */
export function hillWarning(p: OffroadInput, length: number): string | null {
  const { crest, dip } = hillBend(p, length), radius = min(crest, dip);
  if (radius >= HILL_MIN_RADIUS - 0.5) return null;
  const lower = floor(((curveOf(p).offroadHill * radius) / HILL_MIN_RADIUS) * 10) / 10;
  return 'The road bends on a radius of ' + round(radius) + ' mm ' + (crest <= dip ? 'over the top' : 'in the dip') +
    '; a car follows ' + HILL_MIN_RADIUS + ' mm and wider well. Use a longer piece' + (lower >= 2 ? ', or a hill of at most ' + lower + ' mm.' : '.');
}
/**
 * The relief on the risen road, mm above its surface. Fused with the road it
 * needs no skin of its own, as a pad does. It runs on over a raised joint; at
 * the table it ends level with the road, where a plain piece may follow.
 */
export function hillRelief(p: OffroadInput, site: OffroadSite): (s: number, v: number) => number {
  const ground = offroadGround(p, site), part = curveOf(p).offroadHillPart, half = site.length / 2;
  return (s, v) => max(0, ground(s, v)[0] - OFFROAD_SKIN) * ease(min(part === 'down' ? 9 : s + half, part === 'up' ? 9 : half - s) / 9);
}

// ---- what cannot be made ----

/** The shortest road a hill of this type fits on, mm. */
export const hillLeast = (_p: OffroadInput) => 50;
/** The tightest top a hill gets on a short piece that only follows the rule of its pack. */
const SHORT_RADIUS = 40;
/** The hill of a pack on a road of this length, mm: lower on a short one, and 0 where even the lowest is too sharp. */
export function hillFor(p: OffroadInput, length: number) {
  const { offroadHill } = curveOf(p), high = floor(((offroadHill * min(SHORT_RADIUS, hillBend(p, length).crest)) / SHORT_RADIUS) * 10) / 10;
  return length < hillLeast(p) || high < 2 ? 0 : high;
}
export interface HillPiece extends OffroadRoad, Partial<OffroadSettings> {
  height: number;
  slotDepth: number;
  borderSide?: string;
  borderMount?: string;
  tracksideSide?: string;
  whiteLineRoad?: string;
  whiteLineBorder?: string;
  roadCentreLine?: string;
  roadKerbSide?: string;
  kerbEdge?: string;
}
/** Down to here the road is bent square to its surface; below it goes straight down. */
const bentDepth = (p: HillPiece) => min(p.height, p.slotDepth + max(p.wall, 1));
/** Half a beam under a slot: the braid, and a wall beside it. */
const RAIL = 2.4;
export const railed = (o: OffroadSettings) => o.offroadRails && [...DECKS, 'arch'].includes(o.offroadType);
const bordered = (p: HillPiece, side: number) => p.borderSide === 'both' || p.borderSide === (side > 0 ? 'outer' : 'inner');
/** How far a railing reaches in over the road: half of it hangs outside, unless a border is there. */
const railInset = (p: HillPiece, side: number) => (bordered(p, side) || offroadBankOn(p, side > 0 ? 'outer' : 'inner') ? RAIL : RAIL / 2);

export function validateHill(p: HillPiece) {
  if (!isHill(p)) return;
  const o = offroadSettings(p), { length } = p, site = offroadSite(p), shortest = hillLeast(o);
  if (length < shortest) throw Error('A hill needs a road at least ' + shortest + ' mm long.');
  if ((p.tracksideSide ?? 'none') !== 'none')
    throw Error('A hill cannot have trackside accessories yet. Set Trackside → Which side of the road to None for this piece.');
  if ([p.whiteLineRoad, p.whiteLineBorder, p.roadCentreLine, p.roadKerbSide].some((v) => (v ?? 'none') !== 'none') ||
      ((p.borderSide ?? 'none') !== 'none' && (p.kerbEdge ?? 'none') !== 'none'))
    throw Error('A hill cannot have white lines or kerbstones. Switch them off under Markings for this piece.');
  if ((p.borderSide ?? 'none') !== 'none') {
    if ((p.borderMount ?? 'none') !== 'none')
      throw Error('A border beside a hill is glued on: tabs and clips would not slide into the curved road. Set Border to road to None.');
  }
  // Tighter than this, the road under the slot would fold into itself.
  const { crest } = hillBend(o, length), need = bentDepth(p) + 2;
  if (crest < need) {
    const lower = floor(((o.offroadHill * crest) / need) * 10) / 10;
    throw Error('The hill is too sharp for the slot to follow. ' + (lower >= 2 ? 'Make it at most ' + lower + ' mm high, or the' : 'Make the') + ' piece longer.');
  }
  if (railed(o)) {
    const lanes = [0, 0.25, 0.5, 0.75, 1].flatMap((t) => site.lanes((t - 0.5) * length));
    for (const side of [-1, 1])
      if (min(...lanes.map((v) => site.half - side * v)) - site.gutter < railInset(p, side) + 0.9)
        throw Error('There is no room beside the slot for the railings. Switch them off, or make the road wider.');
  }
}

// ---- the solids ----

/** A finished part of the piece, as buildTrack has it. */
interface HillResult {
  id: string;
  name: string;
  role: string;
  solid: Manifold;
  plannerStrip?: { ports: { baseZ?: number }[] };
  printPose?: <T>(callback: (solid: Manifold) => T, sideDown?: boolean) => T;
}

/** An outline seen from the side (along the road, up), as a solid from y0 to y1 across the road. */
function fromSide(work: SolidWorkshop, outline: Ring[], y0: number, y1: number) {
  const face = work.own(new work.wasm.CrossSection(outline, 'NonZero'));
  return work.own(work.own(work.own(face.extrude(y1 - y0)).rotate([90, 0, 0])).translate([0, y1, 0]));
}
const box = (x0: number, x1: number, z0: number, z1: number): Ring => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Lift every part of the flat piece along the hill, fill it down to the table, and add what lies on it. */
export function raiseHill<R extends HillResult>(work: SolidWorkshop, p: HillPiece, results: R[], planning = false) {
  const o = offroadSettings(p), { length: L, height } = p, deep = bentDepth(p), type = o.offroadType;
  const lift = (x: number) => hillCurve(o, L, clamp(x + L / 2, 0, L));
  /** Where a point of the flat piece goes. */
  const lay = (x: number, z: number): Vec2 => {
    const [up, rate] = lift(x), depth = height - z, square = min(depth, deep), k = hypot(1, rate);
    return [x + (square * rate) / k, height + up - square / k - (depth - square)];
  };
  const bend = hillBend(o, L), fine = clamp(min(bend.crest, bend.dip) / 60, 1.2, 3);
  // Under the risen road, from the end of the level lead to the level lead at the other end.
  const from = o.offroadHillPart === 'down' ? -Infinity : -L / 2 + HILL_LEAD, to = o.offroadHillPart === 'up' ? Infinity : L / 2 - HILL_LEAD;
  const loose: HillResult[] = [];
  for (const part of results) {
    const flat = part.solid;
    part.solid = work.own(work.own(flat.refineToLength(fine)).warp((v) => { [v[0], v[2]] = lay(v[0], v[2]); }));
    if (part.role !== 'road' && part.role !== 'border') continue;
    // The underside goes straight down to the table, with its openings: a
    // clip at a raised end is still put in from below.
    const { min: low, max: high } = flat.boundingBox();
    const under = work.own(work.own(flat.slice(0.02)).intersect(work.section([box(max(from, low[0] - 1), min(to, high[0] + 1), low[1] - 1, high[1] + 1)])));
    const base = work.own(work.own(work.own(under.extrude(1)).refineToLength(fine)).warp((v) => {
      const [x, z] = lay(v[0], 0);
      v[0] = x;
      v[2] *= z + 0.2;
    }));
    part.solid = work.union([part.solid, base]);
    if (o.offroadPrint === 'side') onLongSide(part);
    if (part.role !== 'road') { part.solid = openUnder(work, p, part.solid, 2 * p.width); continue; }
    const relief = reliefOn(work, p, o, flat, lay, planning);
    if (relief.length) part.solid = work.union([part.solid, ...relief]);
    const surface = (x: number) => height + lift(x)[0];
    part.solid = openUnder(work, p, part.solid, p.width);
    if (type === 'arch') part.solid = stoneSides(work, p, o, part.solid, surface);
    if (railed(o)) part.solid = work.cut(part.solid, railings(work, p, o, surface, loose));
    // On the plan it is as long as a flat piece; a raised end is higher by the hill.
    if (part.plannerStrip && o.offroadHillPart !== 'whole') {
      const port = part.plannerStrip.ports[o.offroadHillPart === 'up' ? 1 : 0];
      if (port) port.baseZ = o.offroadHill;
    }
  }
  results.push(...(loose as R[]));
}

/** The relief as a sheet on the risen road, between the slots: rooted 0.35 mm in it. */
function reliefOn(work: SolidWorkshop, p: HillPiece, o: OffroadSettings, flat: Manifold, lay: (x: number, z: number) => Vec2, planning: boolean) {
  const site = offroadSite(p), ground = hillRelief(o, site), { length: L, half } = site, step = planning ? 1.6 : OFFROAD_MESH_STEP[o.offroadDetail] ?? 0.4, n = ceil(L / step), out: Manifold[] = [];
  const [low, high] = railed(o) ? [-half + railInset(p, -1) + 0.3, half - railInset(p, 1) - 0.3] : [-half, half], limit = (v: number) => clamp(v, low, high);
  const rows = Array.from({ length: n + 1 }, (_, i) => { const s = L * (i / n - 0.5); return { s, strips: offroadStrips(o, site, s) }; });
  // Where lanes shift, a strip can become too narrow and end: each run with the same strips is a sheet of its own.
  for (let a = 0; a < n; ) {
    let b = a;
    while (b < n && rows[b + 1].strips.length === rows[a].strips.length) b++;
    if (b === a) { a++; continue; }
    const run = rows.slice(a, b + 1);
    rows[a].strips.forEach((_, k) => {
      const m = ceil(max(...run.map(({ strips }) => strips[k].to - strips[k].from)) / step), w = m + 1, at: number[] = [], tri: number[] = [];
      const under = run.length * w;
      for (const root of [false, true])
        for (const { s, strips } of run)
          for (let j = 0; j <= m; j++) {
            const v = limit(strips[k].from) + ((limit(strips[k].to) - limit(strips[k].from)) * j) / m, h = root ? 0 : ground(s, v);
            const [x, z] = lay(s, p.height + (root ? -0.35 : h < 0.06 ? -0.15 : h));
            at.push(x, v, z);
          }
      const quad = (q: number, r: number, s: number, t: number) => tri.push(q, r, s, q, s, t);
      for (let i = 0; i < run.length - 1; i++) {
        const row = i * w;
        for (let j = 0; j < m; j++) {
          const c = row + j;
          quad(c, c + w, c + w + 1, c + 1);
          quad(under + c, under + c + 1, under + c + w + 1, under + c + w);
        }
        quad(row, under + row, under + row + w, row + w);
        quad(row + m, row + w + m, under + row + w + m, under + row + m);
      }
      const last = (run.length - 1) * w;
      for (let j = 0; j < m; j++) {
        quad(j, j + 1, under + j + 1, under + j);
        quad(last + j, under + last + j, under + last + j + 1, last + j + 1);
      }
      out.push(work.own(work.wasm.Manifold.ofMesh(new work.wasm.Mesh({ numProp: 3, vertProperties: Float32Array.from(at), triVerts: Uint32Array.from(tri) }))));
    });
    a = b + 1;
  }
  // Only where there is road: a socket at an end stays open from above.
  const road = work.prism(work.own(flat.slice(p.height - 0.2)), 0, p.height + o.offroadHill + 10);
  return out.map((sheet) => work.and(sheet, road));
}

/** An opening under a bridge: its middle along the road, half its width, and its height in the middle. */
export interface Opening { x: number; half: number; high: number; arch: boolean }
/**
 * The openings under a bridge, from side to side: arches under stone, and one
 * wide opening under a deck. They stay under the slot and its floor. Printed
 * flat, an opening is never wider than a round arch, which holds itself up.
 */
export function bridgeOpenings(p: HillPiece): Opening[] {
  const o = offroadSettings(p), { length: L } = p, deck = DECKS.includes(o.offroadType);
  if (!isHill(p) || o.offroadOpen !== 'open' || !(deck || o.offroadType === 'arch')) return [];
  const roof = p.slotDepth + max(p.wall, 1.6) + 0.4, lift = (x: number) => hillCurve(o, L, clamp(x + L / 2, 0, L))[0], room = (x: number) => p.height + lift(x) - roof;
  const lead = L / 2 - HILL_LEAD - 4, reach = deck ? min(L * 0.2 - 3, lead) : min(L * 0.3, lead);
  const from = o.offroadHillPart === 'down' ? -lead : -reach, to = o.offroadHillPart === 'up' ? lead : reach, side = o.offroadPrint === 'side';
  const wide = to - from, most = side ? (deck ? 1 : o.offroadArches) : max(o.offroadArches, deck ? floor(wide / 26) : 1), n = min(most, max(1, floor((wide + 4) / 14)));
  return Array.from({ length: n }, (_, i): Opening => {
    const pitch = wide / n, x = from + (i + 0.5) * pitch, arch = !(deck && side);
    let half = (pitch - (n > 1 ? 5 : 0)) / 2;
    if (arch) half = min(half, side ? 24 : max(0, room(x)));
    let high = min(room(x), arch ? half * 1.15 : 99);
    // The road slopes: the opening keeps clear of the slot all along.
    for (let t = -1; t <= 1; t += 0.1) { const shape = arch ? sqrt(max(0, 1 - t * t)) : 1; if (shape > 0.1) high = min(high, room(x + t * half) / shape); }
    return { x, half, high, arch };
  }).filter(({ half, high }) => half >= 4 && high >= 3);
}
const openingRing = ({ x, half, high, arch }: Opening, more = 0): Ring => arch
  ? [...Array.from({ length: 49 }, (_, i): Vec2 => [x + (half + more) * cos((PI * i) / 48), (high + more) * sin((PI * i) / 48)]), [x - half - more, -1], [x + half + more, -1]]
  : [[x - half - more, -1], [x + half + more, -1], [x + half + more - min(3, high / 2), high + more], [x - half - more + min(3, high / 2), high + more]];
/** The openings under a bridge, right through the road and its borders. */
const openUnder = (work: SolidWorkshop, p: HillPiece, solid: Manifold, reach: number) =>
  work.cut(solid, bridgeOpenings(p).map((q) => fromSide(work, [openingRing(q)], -reach, reach)));

/** The sides of a stone bridge: rows of cut stone, and a ring of wedge stones round every arch. */
function stoneSides(work: SolidWorkshop, p: HillPiece, o: OffroadSettings, road: Manifold, surface: (x: number) => number) {
  const { length: L } = p, half = p.width / 2, open = bridgeOpenings(p), k = o.offroadSeed * 11, wide = 0.55, row = 4.6, ring = 4.4, deep = 0.7, lines: Ring[] = [];
  const own = <T extends { delete(): void }>(x: T) => work.own(x), flat = (rings: Ring[]) => own(new work.wasm.CrossSection(rings, 'NonZero'));
  const top = surface(0) + p.height;
  for (let j = 0; j * row < top; j++) {
    const z = j * row + 1.2 + 0.5 * dice(j, 1, k);
    lines.push(box(-L / 2 + 3, L / 2 - 3, z, z + wide));
    for (let x = -L / 2 + 4 + 5 * dice(j, 2, k), i = 0; x < L / 2 - 4; i++, x += 7 + 6 * dice(j, 3 + i, k)) lines.push(box(x, x + wide, z, z + row + 0.4));
  }
  // Nothing of it right under the road, at the ends, or in the rings.
  const under: Ring = [...Array.from({ length: 61 }, (_, i): Vec2 => { const x = (L / 2 - 3) * (i / 30 - 1); return [x, surface(x) - 1.6]; }), [L / 2 - 3, 0.6], [-L / 2 + 3, 0.6]];
  let drawn = own(flat(lines).intersect(flat([under])));
  if (open.length) {
    drawn = own(drawn.subtract(flat(open.map((q) => openingRing(q, ring)))));
    const wedges = open.flatMap((q) => { const n = max(7, 2 * round((PI * (q.half + q.high)) / 2 / 9) + 1); return Array.from({ length: n - 1 }, (_, i): Ring => {
      const a = (PI * (i + 1)) / n, c = cos(a), s = sin(a), w = wide / 2, at = (m: number, side: number): Vec2 => [q.x + (q.half + m) * c - side * w * s, (q.high + m) * s + side * w * c];
      return [at(-0.5, -1), at(ring, -1), at(ring, 1), at(-0.5, 1)];
    }); });
    const outside = flat(open.map((q) => openingRing(q, ring + wide))), inside = flat(open.map((q) => openingRing(q, ring)));
    drawn = own(work.wasm.CrossSection.union([drawn, flat(wedges), own(own(outside.subtract(inside)).intersect(flat([under])))]));
  }
  const tool = own(own(drawn.extrude(deep + 0.5)).rotate([90, 0, 0])), cuts: Manifold[] = [];
  for (const side of [-1, 1]) if (!bordered(p, side)) cuts.push(own(tool.translate([0, side > 0 ? half + 0.5 : -half + deep, 0])));
  return work.cut(road, cuts);
}

/** Railings of a deck, or the low walls of a stone bridge: flat parts whose feet drop into notches in the edge of the road. */
export function railings(work: SolidWorkshop, p: HillPiece, o: OffroadSettings, surface: (x: number) => number, loose: HillResult[], { floor = 0, sides = [-1, 1] }: { floor?: number; sides?: readonly number[] } = {}) {
  const { length: L } = p, half = p.width / 2, wall = o.offroadType === 'arch', k = o.offroadSeed * 7, cuts: Manifold[] = [];
  let a = wall ? 1 - L * 0.36 : 1 - deckOf(o, offroadSpan(p, L)[1] - offroadSpan(p, L)[0]).half, b = -a;
  const middle = wall || isHill(p) ? 0 : (offroadSpan(p, L)[0] + offroadSpan(p, L)[1]) / 2;
  a += middle;
  b += middle;
  // A bridge over two pieces: its walls run on to the raised joint.
  if (wall && o.offroadHillPart === 'up') b = L / 2 - 0.2;
  if (wall && o.offroadHillPart === 'down') a = -L / 2 + 0.2;
  const foot = wall ? 5 : 3.4, n = max(2, round((b - a) / (wall ? 32 : 24)) + 1), feet = Array.from({ length: n }, (_, i) => a + 3 + ((b - a - 6) * i) / (n - 1));
  const drop = (x: number) => min(wall ? 6 : 8, surface(x) - floor - 1.5);
  const band = (at: Vec2[], h: number): Ring => [...at.map(([x, z]): Vec2 => [x, z - h]), ...at.slice().reverse().map(([x, z]): Vec2 => [x, z + h])];
  sides.forEach((side) => {
    const number = side > 0 ? 1 : 0;
    const inner = half - railInset(p, side), y0 = min(side * inner, side * (inner + RAIL)), y1 = y0 + RAIL;
    const shape: Ring[] = feet.map((x) => box(x - foot / 2, x + foot / 2, surface(x) - drop(x), surface(x) + (wall ? 3 : 15)));
    const joints: Manifold[] = [];
    if (wall) {
      const stones = max(2, round((b - a) / 9)), w = (b - a) / stones, line = (x: number, up: number): Vec2 => [x, surface(x) + up];
      const face = inner + RAIL - 0.4;
      // Between the stones, on the outside only: that side lies up in print.
      const groove = (line: Ring) => joints.push(fromSide(work, [line], side > 0 ? face : -face - 1.4, side > 0 ? face + 1.4 : -face));
      for (let i = 0; i < stones; i++) {
        const x = a + i * w, h = 6.4 + 1.5 * dice(i, number, k), s = [0, 0.25, 0.5, 0.75, 1].map((f) => x + f * w);
        // Rounded a little at its corners.
        shape.push([...s.map((q) => line(q, 0.1)), line(x + w, h - 0.7), line(x + w - 0.8, h), line(x + w / 2, h + 0.2), line(x + 0.8, h), line(x, h - 0.7)]);
        if (i) groove(box(x - 0.35, x + 0.35, surface(x) + 3.4, surface(x) + 9));
        groove(box(x + w / 2 - 0.35, x + w / 2 + 0.35, surface(x + w / 2) - 0.5, surface(x + w / 2) + 3.4));
      }
      groove(band(Array.from({ length: 4 * stones + 1 }, (_, i) => line(a + ((b - a) * i) / (4 * stones), 3.4)), 0.35));
    } else
      for (const [row, up] of [6.5, 12].entries())
        for (let i = 1; i < n; i++) {
          const x0 = feet[i - 1], run = feet[i] - x0, over = 2.4;
          // Straight rails on a log deck; ropes that sag between the posts of a plank bridge.
          shape.push(band(Array.from({ length: 13 }, (_, j) => {
            const t = j / 12, x = o.offroadType === 'planks' ? x0 + run * t : x0 - over + (run + 2 * over) * t;
            return [x, surface(x0) + up + (o.offroadType === 'planks' ? -8 * t * (1 - t) : 0.5 * (noise(x / 9, row * 5 + number * 9, k) - 0.5))];
          }), o.offroadType === 'planks' ? 0.9 : 1.2));
        }
    const whole = work.cut(fromSide(work, shape, y0, y1), joints);
    for (const x of feet) cuts.push(fromSide(work, [box(x - foot / 2 - 0.15, x + foot / 2 + 0.15, surface(x) - drop(x) - 0.1, surface(x) + 20)],
      side > 0 ? inner - 0.1 : -half - 1, side > 0 ? half + 1 : -inner + 0.1));
    loose.push(lyingDown({ id: 'offroad-rail-' + (number + 1), name: (wall ? 'Low wall ' : o.offroadType === 'planks' ? 'Rope railing ' : 'Railing ') + (number + 1), role: 'offroad', solid: whole }, side));
  });
  return cuts;
}
/** A railing prints on its flat inner side, however the piece itself lies. */
function lyingDown(part: HillResult, side: number): HillResult {
  part.printPose = function printPose<T>(this: HillResult, callback: (solid: Manifold) => T): T {
    const turned = this.solid.rotate([side * 90, 0, 0]), placed = turned.translate([0, 0, -turned.boundingBox().min[2]]);
    try {
      return callback(placed);
    } finally {
      turned.delete();
      placed.delete();
    }
  };
  return part;
}
