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
//   twin    a gully with two logs in each lane; the slot crosses it on a beam
//   bridge, planks   a deck on a level top, with loose railings
//   arch    a humpback stone bridge, with loose low walls
//   crest   a rally crest: a longer way up than down
import type { Manifold, Ring, Vec2 } from '../types.ts';
import { laneOffsetAt } from '../lane-adjustment.ts';
import { isHill, OFFROAD_DEFAULTS, offroadSettings, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { offroadSite, type OffroadRoad } from './offroad-site.ts';
import { clamp, dice, ease, noise, offroadGround, offroadStrips, OFFROAD_SKIN, type OffroadSite } from './offroad-surface.ts';
import { SLOPE_MIN_RADIUS } from './slope.ts';
import type { SolidWorkshop } from './solids.ts';

const { min, max, abs, floor, ceil, round, hypot, sin, cos, PI } = Math;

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
  return DECKS.includes(type) ? length * 0.2 : type === 'twin' ? min(length * 0.2, 34) : 0;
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
export const hillLeast = (p: OffroadInput) => (curveOf(p).offroadType === 'twin' ? 100 : 50);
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
  borderSegments?: number;
  tracksideSide?: string;
  whiteLineRoad?: string;
  whiteLineBorder?: string;
  roadCentreLine?: string;
  roadKerbSide?: string;
  kerbEdge?: string;
}
const fmt = (v: number) => String(Number(v.toFixed(1)));
/** Down to here the road is bent square to its surface; below it goes straight down. */
const bentDepth = (p: HillPiece) => min(p.height, p.slotDepth + max(p.wall, 1));
const LOG_FLAT = 0.66; // of its radius, from the middle of a log down to its flat underside: no overhang past 42°
const LOG_PROUD = 0.8; // the top of the logs above the road, as high as the ground around them
const LOG_SEAT = 10; // each end lies this far on the bank
const GULLY_FLOOR = 2.5;
/** Half a beam under a slot: the braid, and a wall beside it. */
const beamHalf = (p: HillPiece) => offroadSite(p).gutter + 1.2;
const RAIL = 2.4;
const railed = (o: OffroadSettings) => o.offroadRails && [...DECKS, 'arch'].includes(o.offroadType);
const bordered = (p: HillPiece, side: number) => p.borderSide === 'both' || p.borderSide === (side > 0 ? 'outer' : 'inner');
/** How far a railing reaches in over the road: half of it hangs outside, unless a border is there. */
const railInset = (p: HillPiece, side: number) => (bordered(p, side) ? RAIL : RAIL / 2);

export function validateHill(p: HillPiece) {
  if (!isHill(p)) return;
  const o = offroadSettings(p), { length } = p, site = offroadSite(p), top = p.height + o.offroadHill, shortest = hillLeast(o);
  if (length < shortest) throw Error((o.offroadType === 'twin' ? 'Twin logs need' : 'A hill needs') + ' a road at least ' + shortest + ' mm long.');
  if ((p.tracksideSide ?? 'none') !== 'none')
    throw Error('A hill cannot have trackside accessories yet. Set Trackside → Which side of the road to None for this piece.');
  if ([p.whiteLineRoad, p.whiteLineBorder, p.roadCentreLine, p.roadKerbSide].some((v) => (v ?? 'none') !== 'none') ||
      ((p.borderSide ?? 'none') !== 'none' && (p.kerbEdge ?? 'none') !== 'none'))
    throw Error('A hill cannot have white lines or kerbstones. Switch them off under Markings for this piece.');
  if ((p.borderSide ?? 'none') !== 'none') {
    if ((p.borderMount ?? 'none') !== 'none')
      throw Error('A border beside a hill is glued on: tabs and clips would not slide into the curved road. Set Border to road to None.');
    if ((p.borderSegments ?? 1) !== 1) throw Error('A border beside a hill prints as one piece. Set the border Segments to 1.');
  }
  // Tighter than this, the road under the slot would fold into itself.
  const { crest } = hillBend(o, length), need = bentDepth(p) + 2;
  if (crest < need) {
    const lower = floor(((o.offroadHill * crest) / need) * 10) / 10;
    throw Error('The hill is too sharp for the slot to follow. ' + (lower >= 2 ? 'Make it at most ' + lower + ' mm high, or the' : 'Make the') + ' piece longer.');
  }
  if (o.offroadType === 'twin') {
    const thick = floor(((top + LOG_PROUD - GULLY_FLOOR - 0.5) / (1 + LOG_FLAT)) * 20) / 10;
    if (o.offroadSize > thick) throw Error('Logs this thick do not fit in the gully. Make them at most ' + fmt(thick) + ' mm thick, or the hill higher.');
    const near = 2 * (beamHalf(p) + 0.3 + 4) - o.offroadSize;
    if (o.offroadTrack < near) throw Error('The logs would lie against the slot. Set the distance between the wheels to at least ' + fmt(ceil(near)) + ' mm.');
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
/** An outline seen from the end (across the road, up), run along the road from x0 to x1. `move` shifts a point sideways. */
function fromEnd(work: SolidWorkshop, outline: Ring, x0: number, x1: number, move: (x: number, y: number, z: number) => Vec2, step = 2) {
  const face = work.own(new work.wasm.CrossSection([outline], 'NonZero'));
  return work.own(work.own(face.extrude(x1 - x0, max(1, ceil((x1 - x0) / step)))).warp((v) => {
    const x = x0 + v[2], [y, z] = move(x, v[0], v[1]);
    v[0] = x;
    v[1] = y;
    v[2] = z;
  }));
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
    if (part.role !== 'road') continue;
    const relief = reliefOn(work, p, o, flat, lay, planning);
    if (relief.length) part.solid = work.union([part.solid, ...relief]);
    if (type === 'twin') part.solid = twinLogs(work, p, o, part.solid, loose, planning);
    if (type === 'arch') part.solid = blindArch(work, p, o, part.solid);
    if (railed(o)) part.solid = railings(work, p, o, part.solid, (x) => height + lift(x)[0], loose);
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
  const site = offroadSite(p), ground = hillRelief(o, site), { length: L, half } = site, step = planning ? 1.6 : 0.8, n = ceil(L / step), out: Manifold[] = [];
  const limit = (v: number) => (railed(o) ? clamp(v, -half + railInset(p, -1) + 0.3, half - railInset(p, 1) - 0.3) : v);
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

/** The gully between two banks, a beam with the slot for each lane, and two logs beside it. */
function twinLogs(work: SolidWorkshop, p: HillPiece, o: OffroadSettings, road: Manifold, loose: HillResult[], planning: boolean) {
  const site = offroadSite(p), { length: L, half } = site, top = p.height + o.offroadHill, k = o.offroadSeed * 13;
  const edge = hillTop(o, L), gap = edge - LOG_SEAT - 2, r = o.offroadSize / 2, b = beamHalf(p);
  const lane = (i: number) => (x: number) => laneOffsetAt(p, i, clamp(x / L + 0.5, 0, 1)), lanes = Array.from({ length: p.lanes }, (_, i) => lane(i));
  const foot = max(gap * 0.5, gap - (top - GULLY_FLOOR) * 0.5);
  const gully = work.own(work.own(fromSide(work, [[[-foot, GULLY_FLOOR], [foot, GULLY_FLOOR], [gap, top], [gap, top + 6], [-gap, top + 6], [-gap, top]]], -half - 1, half + 1).refineToLength(2.5)).warp((v) => {
    const [x, y, z] = v;
    // Uneven banks, never undercut; and an uneven floor.
    v[0] = x - (x / gap) * 2 * noise(y / 9 + (x > 0 ? 50 : 0), z / 7, k);
    if (z < GULLY_FLOOR + 0.01) v[2] = z + 1.2 * noise(x / 4, y / 4, k + 1);
  }));
  // The beam: straight beside slot and braid, then narrower at 45° to a keel with a wider foot.
  const slot = top - p.slotDepth - max(p.wall, 1.6), keel = min(b, 2.5), waist = slot - (b - keel) / 0.95, flare = GULLY_FLOOR + 3;
  const side: Vec2[] = [[b, top + 9], [b, slot], [keel, waist]];
  if (waist > flare) side.push([keel, flare], [keel + 3, GULLY_FLOOR]);
  side.push([side.at(-1)![0], min(waist, 0) - 1]);
  const beam: Ring = [...side.map(([y, z]): Vec2 => [-y, z]), ...side.reverse()];
  const beams = lanes.map((at) => fromEnd(work, beam, -edge, edge, (x, y, z) => [y + at(x), z]));
  const clear = (extra: number) => lanes.map((at) => fromEnd(work, box(-b - extra, b + extra, -1, top + 9), -edge, edge, (x, y, z) => [y + at(x), z]));
  // The logs, each in a seat in both banks.
  const middle = top + LOG_PROUD - r, flatAt = middle - LOG_FLAT * r, turn = Math.asin(LOG_FLAT), reach = gap + LOG_SEAT;
  const outline: Ring = Array.from({ length: 41 }, (_, i) => { const a = -turn + ((PI + 2 * turn) * i) / 40; return [r * cos(a), r * sin(a)]; });
  const places = lanes.flatMap((at, i) => [-1, 1].map((q) => ({ at: (x: number) => at(x) + (q * o.offroadTrack) / 2, id: 2 * i + max(0, q) })));
  const logs = places.map(({ at, id }) => fromEnd(work, outline, -reach, reach, (x, y, z) => {
    let less = 0;
    if (z > -LOG_FLAT * r + 0.01) {
      const a = Math.atan2(z, y), rope = o.offroadRails ? min(...[-0.72, 0, 0.72].map((f) => abs(x - f * gap))) : 9;
      // Bark; and a lashing sunk into it, as high as the bark is.
      less = rope < 1.6 ? 0.12 + 0.12 * sin(a * 9 + x * 3) : rope < 2.3 ? 0.5 : 0.35 * noise(a * r * 0.9, x / 9, k + 5 + id);
    }
    const f = 1 - min(less, r * 0.15) / r;
    return [at(x) + y * f, middle + (less ? max(-LOG_FLAT * r, z * f) : z)];
  }, planning ? 2 : 0.7));
  const wide = places.map(({ at }) => ({ at, a: -r - 0.2, b: r + 0.2 })).sort((q, s) => q.at(0) - s.at(0));
  // Two seats with next to nothing between them become one.
  wide.forEach((q, i) => { const next = wide[i + 1], room = next && next.at(0) + next.a - q.at(0) - q.b; if (next && room > -0.05 && room < 1.2) { q.b += room / 2 + 0.05; next.a -= room / 2 + 0.05; } });
  const seats = wide.map(({ at, a, b: c }) => fromEnd(work, box(a, c, flatAt, top + 9), -reach - 0.2, reach + 0.2, (x, y, z) => [y + at(x), z]));
  const cleared = work.cut(road, [work.cut(gully, beams), work.cut(work.union(seats), clear(0))]);
  const wood = work.and(work.cut(work.union(logs), clear(0.3)), fromSide(work, [box(-L, L, -1, top + 9)], -half, half));
  wood.decompose().map((log) => work.own(log)).map((solid) => ({ solid, ...solid.boundingBox() }))
    .filter((log) => log.max[1] - log.min[1] >= min(3, r)).sort((q, s) => q.min[1] - s.min[1])
    .forEach(({ solid }, i) => loose.push({ id: 'offroad-log-' + (i + 1), name: 'Log ' + (i + 1), role: 'offroad', solid }));
  return cleared;
}

/** An arch in the side of a stone bridge, only drawn: 1.6 mm deep, with a sloped inside, so that it prints. */
function blindArch(work: SolidWorkshop, p: HillPiece, o: OffroadSettings, road: Manifold) {
  const { length: L } = p, half = p.width / 2, r = min(L * 0.24, p.height + o.offroadHill - 7), end = L / 2 - HILL_LEAD - 6 - r;
  if (r < 5 || end < 0) return road;
  const x = o.offroadHillPart === 'up' ? end : o.offroadHillPart === 'down' ? -end : 0, cuts: Manifold[] = [];
  const arch: Ring = [...Array.from({ length: 41 }, (_, i): Vec2 => [r * cos((PI * i) / 40), r * sin((PI * i) / 40)]), [-r, -1], [r, -1]];
  const tool = work.own(new work.wasm.CrossSection([arch], 'NonZero')), joint = work.own(work.wasm.Manifold.hull([
    // A joint between two stones: a groove that runs out at both ends, so nothing in it hangs over.
    [-2.4, 0, 0], [2.4, 0, 0], [-1.2, 0.45, 0], [1.2, 0.45, 0], [-1.2, -0.45, 0], [1.2, -0.45, 0], [-1.2, 0, 0.55], [1.2, 0, 0.55], [-1.2, 0, -0.55], [1.2, 0, -0.55],
  ]));
  for (const side of [-1, 1]) {
    if (bordered(p, side)) continue;
    // Drawn from outside in, and smaller inside.
    const q = work.own(work.own(tool.extrude(1.7, 0, 0, [1 - 1.8 / r, 1 - 1.8 / r])).rotate([90, 0, 0]));
    cuts.push(work.own((side > 0 ? q : work.own(q.mirror([0, 1, 0]))).translate([x, side * (half + 0.1), 0])));
    // The stones of the arch.
    const n = max(5, 2 * round((PI * r) / 10) + 1);
    for (let i = 0; i <= n; i++) {
      const a = (PI * i) / n;
      if (i && i < n) cuts.push(work.own(work.own(joint.rotate([0, (-a * 180) / PI, 0])).translate([x + (r + 3.2) * cos(a), side * half, (r + 3.2) * sin(a)])));
    }
  }
  return work.cut(road, cuts);
}

/** Railings of a deck, or the low walls of a stone bridge: flat parts whose feet drop into notches in the edge of the road. */
function railings(work: SolidWorkshop, p: HillPiece, o: OffroadSettings, road: Manifold, surface: (x: number) => number, loose: HillResult[]) {
  const { length: L } = p, half = p.width / 2, wall = o.offroadType === 'arch', k = o.offroadSeed * 7, cuts: Manifold[] = [];
  let a = -L * (wall ? 0.36 : 0.2) + 1, b = -a;
  // A bridge over two pieces: its walls run on to the raised joint.
  if (wall && o.offroadHillPart === 'up') b = L / 2 - 0.2;
  if (wall && o.offroadHillPart === 'down') a = -L / 2 + 0.2;
  const foot = wall ? 5 : 3.4, n = max(2, round((b - a) / (wall ? 32 : 24)) + 1), feet = Array.from({ length: n }, (_, i) => a + 3 + ((b - a - 6) * i) / (n - 1));
  const drop = (x: number) => min(wall ? 6 : 8, surface(x) - 1.5);
  const band = (at: Vec2[], h: number): Ring => [...at.map(([x, z]): Vec2 => [x, z - h]), ...at.slice().reverse().map(([x, z]): Vec2 => [x, z + h])];
  [-1, 1].forEach((side, number) => {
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
  return work.cut(road, cuts);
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
