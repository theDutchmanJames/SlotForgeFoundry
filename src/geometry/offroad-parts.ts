// The loose off-road surfaces as solids: pads that lie on the road beside the
// slots, side pieces from the edge of the road down to the table, and what
// holds them (offroad-pins.ts). The shape of the ground is in
// offroad-surface.ts. Hills lift the road itself and are made elsewhere.
import { DECK_TYPES, hasHoles, hasPads, isFused, isMix, OFFROAD_LEAST_BANK, offroadBankOn, offroadBankRoom, offroadSettings, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { clamp, ease, noise, offroadGround, offroadSpan, offroadStrips, deckGroove, deckOf, offroadTop, OFFROAD_SKIN, slotTaper, standsOnSide, type Ground, type OffroadSite } from './offroad-surface.ts';
import { logLines, logSolids } from './offroad-logs.ts';
import { onEnd, onLongSide } from './offroad-print.ts';
import { insertAt, placeInserts, readInserts, type PlacedInsert } from './offroad-inserts.ts';
import { railed, railings, type HillPiece } from './offroad-hill.ts';
import { offroadPlace, offroadPoint, offroadSite, type OffroadRoad } from './offroad-site.ts';
import {
  bossRadius, capSolid, choosePins, holeFromBelow, holePattern, holeRadius, holeTool, inside, pinSolid, roadHoleDepth, validateOffroadHoles,
  type HoleSpot, type PinnedPad,
} from './offroad-pins.ts';
import type { SolidWorkshop, WorkPart } from './solids.ts';
import type { Manifold, Vec2 } from '../types.ts';

export { validateOffroadHoles } from './offroad-pins.ts';

/** How fine the ground is made, mm: for the print, and for a plan. */
export const OFFROAD_MESH = Object.freeze({ draft: 0.8, fine: 0.4, extra: 0.25, plan: 4 });
export const meshOf = (p: OffroadInput) => OFFROAD_MESH[offroadSettings(p).offroadDetail as 'fine'] ?? OFFROAD_MESH.fine;
/** Left open at each end of a pad or side piece at a joint, and between a side piece and the road, mm. */
export const OFFROAD_GAP = 0.1;
const BESIDE = 0.15;
/** Lowest a side piece gets: its foot on the table. */
const FOOT = 0.8;
const { min, max, abs, ceil, cos, PI } = Math;

/** A piece as its off-road parts read it. */
export type OffroadTrack = OffroadRoad & Partial<OffroadSettings> & { height: number; segments: number; borderSide?: string; tracksideSide?: string };
/** A loose off-road part. The caller owns its solid. */
export interface OffroadPart {
  id: string;
  name: string;
  role: 'offroad';
  solid: Manifold;
  /** How many to print, where it is not one. */
  quantity?: number;
  /** How many pins hold a pad. */
  pins?: number;
  /** What the user has to know about this part. */
  note?: string;
  /** Its outline on the plan, only while planning. */
  outline?: Vec2[][];
  /** How it lies on the printer, where that is not as it lies on the road. */
  printPose?: <T>(callback: (solid: Manifold) => T, sideDown?: boolean) => T;
}

// ---- a sheet of ground as a solid ----
interface Sheet {
  site: OffroadSite;
  /** Along the road, and at each of those places its two edges across it. */
  s: number[];
  edges: Vec2[];
  step: number;
  low: number;
  top: (s: number, v: number) => number;
}
/** The ground between two edges as a closed solid with a flat underside. */
export function sheetSolid(work: SolidWorkshop, { site, s, edges, step, low, top }: Sheet) {
  const n = s.length - 1, w = max(2, ceil(max(...edges.map(([a, b]) => b - a)) / step)), row = w + 1, upper = (n + 1) * row;
  const xyz = new Float32Array((upper + 2 * (n + 1)) * 3), tri = new Uint32Array(3 * (2 * n * w + 6 * n + 2 * w + 2 * w));
  let t = 0;
  const face = (a: number, b: number, c: number) => { tri[t++] = a; tri[t++] = b; tri[t++] = c; };
  for (let i = 0; i <= n; i++) {
    const [a, b] = edges[i];
    for (let j = 0; j <= w; j++) {
      const v = a + ((b - a) * j) / w, q = (i * row + j) * 3, [x, y] = offroadPoint(site, s[i], v);
      xyz[q] = x; xyz[q + 1] = y; xyz[q + 2] = top(s[i], v);
    }
    xyz.set([...offroadPoint(site, s[i], a), low, ...offroadPoint(site, s[i], b), low], (upper + 2 * i) * 3);
  }
  const z = (i: number) => xyz[i * 3 + 2];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < w; j++) {
      const a = i * row + j, b = a + row, c = b + 1, d = a + 1;
      // The flatter of the two diagonals keeps ridges and edges sharp.
      if (abs(z(a) - z(c)) <= abs(z(b) - z(d))) { face(a, b, c); face(a, c, d); }
      else { face(a, b, d); face(b, c, d); }
    }
    const a = i * row, c = a + w, p = upper + 2 * i;
    // Its two sides and its underside.
    face(a, p, p + 2); face(a, p + 2, a + row);
    face(c, p + 3, p + 1); face(c, c + row, p + 3);
    face(p, p + 1, p + 3); face(p, p + 3, p + 2);
  }
  for (const [a, p, first] of [[0, upper, true], [n * row, upper + 2 * n, false]] as const) {
    // Each end: a fan from one lower corner over the whole ridge, then the other corner.
    for (let j = 0; j < w; j++) if (first) face(p, a + j, a + j + 1); else face(p, a + j + 1, a + j);
    if (first) face(p, a + w, p + 1); else face(p, p + 1, a + w);
  }
  const { Mesh, Manifold: Solid } = work.wasm;
  return work.own(new Solid(new Mesh({ numProp: 3, vertProperties: xyz, triVerts: tri.subarray(0, t) })));
}
const stationsOf = (from: number, to: number, step: number) => { const n = max(2, ceil((to - from) / step)); return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n); };
const outlineOf = (site: OffroadSite, s: number[], edges: Vec2[]): Vec2[] => [
  ...s.map((x, i) => offroadPoint(site, x, edges[i][0])), ...s.map((x, i) => offroadPoint(site, x, edges[i][1])).reverse(),
];

// ---- pads ----
/** Where one pad lies: a strip of the road on one road segment. */
export interface PadPlace { s: number[]; edges: Vec2[]; segment: number }
/** The pads of a piece, clear of its slots, also where its lanes move sideways. */
export function padPlaces(p: OffroadInput, site: OffroadSite, segments: number, step: number): PadPlace[] {
  const [from, to] = offroadSpan(p, site.length), L = site.length, out: PadPlace[] = [];
  for (let i = 0; i < segments; i++) {
    const a = -L / 2 + (L * i) / segments + OFFROAD_GAP, b = -L / 2 + (L * (i + 1)) / segments - OFFROAD_GAP, lo = max(a, from), hi = min(b, to);
    if (hi - lo < 3) continue;
    const open = new Map<string, PadPlace>();
    for (const s of stationsOf(lo, hi, step)) {
      const seen = new Set<string>(), lanes = site.lanes(s);
      for (const x of offroadStrips(p, site, s)) {
        const key = x.lanes.join() + (x.lanes.length > 1 ? '' : x.from >= lanes[x.lanes[0]] ? '+' : '-');
        seen.add(key);
        let run = open.get(key);
        if (!run) { open.set(key, (run = { s: [], edges: [], segment: i })); out.push(run); }
        run.s.push(s);
        run.edges.push([x.from, x.to]);
      }
      // Two strips that grow into one, or one that gets too narrow, end here.
      for (const key of open.keys()) if (!seen.has(key)) open.delete(key);
    }
  }
  return out.filter((x) => x.s.length > 2 && x.s.at(-1)! - x.s[0] >= 3);
}
const edgesAt = ({ s, edges }: PadPlace) => (at: number): Vec2 => {
  const t = clamp(((at - s[0]) / (s.at(-1)! - s[0])) * (s.length - 1), 0, s.length - 1), i = min(s.length - 2, Math.floor(t)), f = t - i;
  return [edges[i][0] + (edges[i + 1][0] - edges[i][0]) * f, edges[i][1] + (edges[i + 1][1] - edges[i][1]) * f];
};

// ---- side pieces ----
/** Surfaces of which only the ground beside them goes on down the side: a railway or a row of logs ends at the road. */
const ENDS_AT_ROAD = ['rails', 'grid', 'tray', 'steps', 'tyres', 'sacks', 'boards', 'bones', 'logs', 'humps'];
const bankWidth = (p: OffroadInput, side: 'outer' | 'inner') => min(offroadSettings(p).offroadBankWidth, offroadBankRoom(p, side));
const SIDES = [['outer', 1], ['inner', -1]] as const;
function bankSheet(p: OffroadTrack, site: OffroadSite, ground: Ground, sign: number, from: number, to: number, step: number): Sheet {
  const o = offroadSettings(p), { length: L, half } = site, wide = bankWidth(p, sign > 0 ? 'outer' : 'inner'), seed = o.offroadSeed + 70, plain = ENDS_AT_ROAD.includes(o.offroadType);
  // At a joint every side piece is as wide as asked, so that they run on.
  const free = (s: number) => ease((L / 2 - abs(s)) / min(24, L / 3));
  const width = (s: number) => wide * (1 + free(s) * (0.4 * noise(s / 34, sign + 2, seed) - 0.25));
  const rim = (s: number) => ground(s, sign * half)[0], level = new Map<number, number>();
  const mean = (s: number) => {
    let sum = level.get(s);
    if (sum === undefined) { sum = 0; for (let i = -3; i < 4; i++) sum += rim(clamp(s + i * 5, -L / 2, L / 2)) / 7; level.set(s, sum); }
    return sum;
  };
  const top = (s: number, v: number) => {
    const t = clamp((abs(v) - half - BESIDE) / width(s), 0, 1);
    if (t < 1e-6) return p.height + rim(s);
    const e = plain ? rim(s) + (mean(s) - rim(s)) * ease(t * 9) : ground(s, v)[0], b = 4 * t * (1 - t);
    const y = (p.height + e) * (0.5 + 0.5 * cos(PI * t ** 0.9));
    return max(FOOT, y + b * (free(s) * (noise(s / 15, v / 12, seed) - 0.5) * 3 + (plain ? (o.offroadRough / 100) * 0.8 * noise(s / 2.2, v / 2.2, seed) : 0)));
  };
  const s = stationsOf(from, to, step), a = half + BESIDE;
  return { site, s, step, low: 0, top, edges: s.map((x): Vec2 => (sign > 0 ? [a, a + width(x)] : [-a - width(x), -a])) };
}

// ---- what is checked and said before anything is built ----
/** Refuses what cannot be made. */
export function validateOffroadParts(p: OffroadTrack) {
  if (isMix(p)) readInserts(p.offroadInserts);
  if (hasPads(p) && !isMix(p) && !padPlaces(p, offroadSite(p), p.segments, OFFROAD_MESH.plan).length)
    throw Error('There is no room for an off-road surface beside the slots. Use a wider road, less room beside the braid or other lanes.');
  validateOffroadHoles(p);
}
/** What of the settings is left out on this piece, and why, in plain words. */
export function offroadNotes(p: OffroadTrack): string[] {
  const o = offroadSettings(p), out: string[] = [];
  if (!hasPads(p)) return out;
  for (const [side] of SIDES) {
    if (o.offroadBanks !== 'both' && o.offroadBanks !== side) continue;
    const where = p.kind === 'curve' ? (side === 'outer' ? 'outside' : 'inside') : side === 'outer' ? 'left' : 'right';
    if (o.offroadRun !== 'piece' || o.offroadWidth !== 'road') { out.push('Side pieces need a surface over the whole piece and the whole road.'); break; }
    if ([side, 'both'].includes(p.borderSide ?? 'none')) out.push(`No side piece on the ${where}: the border is there. The surface slopes down to it.`);
    else if ([side, 'both'].includes(p.tracksideSide ?? 'none')) out.push(`No side piece on the ${where}: the barrier is there. The surface slopes down to it.`);
    else {
      const wide = bankWidth(p, side);
      if (wide < OFFROAD_LEAST_BANK) out.push(`No side piece on the ${where}: the bend is too tight for it.`);
      else if (wide < o.offroadBankWidth) out.push(`The side piece on the ${where} is ${wide.toFixed(0)} mm wide: the bend is too tight for more.`);
    }
  }
  return out;
}

// ---- obstacles placed one by one ----
/** Its outline on the drawing of the piece. */
const ringOf = (q: PlacedInsert): Vec2[] => q.shape.outline.map(([x, y]) => [q.x + x * q.c - y * q.d, q.y + y * q.c + x * q.d]);
/** One of them as a solid with a flat underside at `low`, cut off at its strip. */
export function insertSolid(work: SolidWorkshop, site: OffroadSite, q: PlacedInsert, step: number, low: number, sink = 0) {
  const xs = q.shape.outline.map((v) => v[0]), ys = q.shape.outline.map((v) => v[1]), x0 = min(...xs) - step / 2, x1 = max(...xs) + step / 2, y0 = min(...ys) - step / 2, y1 = max(...ys) + step / 2;
  const nx = max(2, ceil((x1 - x0) / step)), flat: OffroadSite = { length: 0, half: 0, radius: 0, lanes: () => [], gutter: 0 };
  let last = 0.4;
  const block = sheetSolid(work, {
    site: flat, s: Array.from({ length: nx + 1 }, (_, i) => x0 + ((x1 - x0) * i) / nx), edges: Array.from({ length: nx + 1 }, (): Vec2 => [y0, y1]), step, low: -sink,
    // Just beside it the last height goes on, so that its outline is cut clean.
    top: (x, y) => { const wx = q.x + x * q.c - y * q.d, wy = q.y + y * q.c + x * q.d, v = offroadPlace(site, wx, wy)[1], [h] = insertAt(q, wx, wy, min(q.to, max(q.from, v))); if (h >= 0) last = max(0.4, h); return last; },
  });
  const at = q.s, reach = q.r + 2, along = stationsOf(at - reach, at + reach, site.radius ? 1 : reach), strip: Vec2[] = outlineOf(site, along, along.map((): Vec2 => [q.from, q.to]));
  const ring = work.own(work.own(new work.wasm.CrossSection([ringOf(q)], 'NonZero')).intersect(work.own(new work.wasm.CrossSection([strip], 'NonZero'))));
  const turned = work.own(work.own(block.rotate([0, 0, (Math.atan2(q.d, q.c) * 180) / PI])).translate([q.x, q.y, low]));
  return { solid: work.own(turned.intersect(work.own(work.own(ring.extrude(200)).translate([0, 0, low - 50])))), rings: ring.toPolygons() as Vec2[][] };
}
/** The edges across the road that a pin has to stay between, over the whole thing. */
const insertPad = (q: PlacedInsert): PinnedPad => ({ from: q.s - q.r, to: q.s + q.r, edges: () => [max(q.from, q.v - q.r), min(q.to, q.v + q.r)] });

// ---- all of it, on a piece of track ----
/** A road part while it is built, with what else of it a hole keeps clear of. */
type RoadPart = WorkPart & { drawKeyGuards?: Manifold[]; screwReliefs?: { sign: number; solid: Manifold }[] };
export interface OffroadWork {
  /** Pads and side pieces. */
  loose: OffroadPart[];
  /** Pins and caps: small parts that are made flat, whatever the road does. */
  small: OffroadPart[];
  /** Cuts the holes in the finished road parts, which carry their markings by then. */
  drill(roads: { solid: Manifold }[]): void;
}
/** Which places of the pattern are clear on one road part: of slots, joints, feeds, seams and edges. */
function clearSpots(work: SolidWorkshop, p: OffroadTrack, site: OffroadSite, road: RoadPart, spots: HoleSpot[]) {
  const r = holeRadius(p), tools = [...road.cuts, ...(road.drawKeyGuards ?? [])].map((x) => work.own(x.project()));
  let area = work.own(road.section.offset(-(bossRadius(p) + 0.4), 'Miter'));
  if (tools.length) area = work.own(area.subtract(work.own(work.own(work.wasm.CrossSection.union(tools)).offset(r + 1, 'Round', 2, 16))));
  const rings = area.toPolygons() as Vec2[][];
  return spots.filter(({ s, v }) => inside(rings, offroadPoint(site, s, v)));
}
/**
 * The off-road parts of a plain straight or corner, over its finished road
 * parts: it adds the bosses for the holes to them. Nothing for a hill.
 * `others` are all parts of the piece so far, to lay the small parts clear of.
 */
export function addOffroadParts(work: SolidWorkshop & { planning?: boolean }, p: OffroadTrack, roads: RoadPart[], others: { pieces: WorkPart[]; loose: { solid: Manifold }[] }): OffroadWork {
  const o = offroadSettings(p), plain = offroadSite(p), loose: OffroadPart[] = [], small: OffroadPart[] = [], step = work.planning ? OFFROAD_MESH.plan : meshOf(o);
  // The ground asks for the slots at every place: once for each row is enough.
  let last = NaN, lanes: number[] = [];
  const site: OffroadSite = { ...plain, lanes: (s) => { if (s !== last) { last = s; lanes = plain.lanes(s); } return lanes; } };
  const mix = isMix(p), pads = hasPads(p) && !mix ? padPlaces(p, site, p.segments, step) : [], ground = offroadGround(p, site), top = offroadTop(p, site), side = standsOnSide(p, site), fused = isFused(p);
  const [spanFrom, spanTo] = offroadSpan(p, site.length), middle = (spanFrom + spanTo) / 2, near: OffroadSite = { ...site, length: spanTo - spanFrom };
  const lines = pads.length && o.offroadType === 'twin' ? logLines(p, near, top) : null, bare = lines ? offroadGround(p, site, undefined, true) : ground;
  // Under a deck it is open from side to side. That prints only on its side.
  const deck = pads.length && DECK_TYPES.includes(o.offroadType) ? deckOf(o, near.length).half : 0;
  const under0 = deck && side && !fused && o.offroadOpen === 'open' ? OFFROAD_SKIN + (top - OFFROAD_SKIN) * (1 - deckGroove(o, top - OFFROAD_SKIN)) * 0.94 - 1.5 : 0, high = under0 >= 1 && deck > 6 ? under0 : 0;
  const solidGround: Ground = (s, v) => (high && abs(s - middle) < deck - 1 ? [0, 0] : bare(s, v));
  const spots = hasHoles(p) ? holePattern(p, site) : [], free = roads.map((road) => (spots.length ? clearSpots(work, p, site, road, spots) : []));
  // A thing that runs over a seam of the road would hold two parts together: it goes to the part its middle is on.
  const things = mix ? placeInserts(p, site, top) : [];
  const pinned = o.offroadHold === 'pins' && pads.length + things.length > 0;
  const pins = pinned
    ? choosePins(p, solidGround, pads.map((x): PinnedPad => ({ from: x.s[0], to: x.s.at(-1)!, edges: edgesAt(x) })).concat(things.map(insertPad)), free.flat(),
      (list) => roads.flatMap((road) => clearSpots(work, p, site, road, list)))
    : null;
  const r = holeRadius(p), used = pins?.chosen.flat() ?? [];
  const under = ({ s, v }: HoleSpot) => (mix ? ground(s, v)[0] > 0 : false) || pads.some((x) => { const [a, b] = edgesAt(x)(s); return s > x.s[0] && s < x.s.at(-1)! && v > a && v < b; });
  const logs = lines ? logSolids(work, o, near, lines, p.height, work.planning ? 2 : step) : [], tools = logs.map((q) => work.own(q.seat.translate([middle, 0, 0])));
  // From the outside in, up to where the deck comes down to its slot.
  if (high) for (const sign of [-1, 1]) {
    const slots = site.lanes(0).map((v) => v * sign), inner = max(...slots) + site.gutter + o.offroadFree + slotTaper(p, site, top).wide + 2, deep = p.width / 2 + 2 - inner;
    if (deep < 6) continue;
    const face = work.own(new work.wasm.CrossSection([[[middle - deck + 2, -1], [middle + deck - 2, -1], [middle + deck - 2 - high / 2, high], [middle - deck + 2 + high / 2, high]]], 'NonZero'));
    tools.push(work.own(work.own(work.own(face.extrude(deep)).rotate([90, 0, 0])).translate([0, sign > 0 ? p.width / 2 + 2 : -inner, p.height])));
  }
  // Railings beside a level deck, where the surface reaches the edge of the road.
  const rails: OffroadPart[] = [];
  if (deck && railed(o) && p.kind === 'straight') {
    const at = (sign: number) => pads.some((x) => { const [a, b] = edgesAt(x)(middle); return middle > x.s[0] && middle < x.s.at(-1)! && (sign > 0 ? b : -a) > site.half - 0.2; });
    const sides = [-1, 1].filter((sign) => at(sign) && !['both', sign > 0 ? 'outer' : 'inner'].includes(p.tracksideSide ?? 'none'));
    tools.push(...railings(work, p as unknown as HillPiece, o, () => p.height + top, rails as never, { floor: p.height, sides }));
  }
  pads.forEach((x, i) => {
    let solid = sheetSolid(work, { site, ...x, step, low: p.height - (fused ? 0.3 : 0), top: (s, v) => p.height + bare(s, v)[0] });
    if (tools.length) solid = work.cut(solid, tools);
    const mine = pins?.chosen[i] ?? [];
    if (mine.length) {
      const tool = holeFromBelow(work, r, pins!.depth);
      solid = work.cut(solid, mine.map(({ s, v }) => work.own(tool.translate([...offroadPoint(site, s, v), p.height]))));
    }
    const note = !pinned || mine.length > 1 ? undefined
      : mine.length ? 'Only one pin fits under this part, so glue or tape it as well.' : 'This part is too thin or too small for pins: glue or tape it.';
    if (fused) { roads[x.segment].additions.push(solid); return; }
    // It stands on its edge along the slot.
    const stand = <P extends OffroadPart>(part: P) => (side ? onLongSide(part, x.edges[0][0] < min(...site.lanes(0)) ? -1 : 1) : part);
    loose.push(stand({
      id: 'offroad-pad-' + (i + 1), name: 'Loose surface ' + (i + 1), role: 'offroad', solid,
      ...(pinned && { pins: mine.length }), ...(note && { note }), ...(work.planning && { outline: [outlineOf(site, x.s, x.edges)] }),
    }));
  });
  const made: Manifold[] = [], per = p.segments;
  things.forEach((q, i) => {
    const { solid: whole, rings } = insertSolid(work, site, q, step, p.height, fused ? 0.3 : 0), hit = made.filter((x) => { const a = x.boundingBox(), b = whole.boundingBox(); return a.min[0] < b.max[0] && b.min[0] < a.max[0] && a.min[1] < b.max[1] && b.min[1] < a.max[1]; });
    // Two that lie over each other: the later one goes round the earlier.
    let solid = !fused && hit.length ? work.cut(whole, hit) : whole;
    if (solid.isEmpty()) return;
    made.push(solid);
    if (fused) { roads[min(per - 1, max(0, Math.floor((q.s / site.length + 0.5) * per)))].additions.push(solid); return; }
    const mine = pins?.chosen[pads.length + i] ?? [];
    if (mine.length) { const tool = holeFromBelow(work, r, pins!.depth); solid = work.cut(solid, mine.map(({ s, v }) => work.own(tool.translate([...offroadPoint(site, s, v), p.height])))); }
    const note = !pinned || mine.length > 1 ? undefined : mine.length ? 'One pin holds it. Add a drop of glue if it turns.' : 'Too low or too small for a pin: glue or tape it.';
    const part: OffroadPart = { id: `offroad-insert-${q.entry + 1}-${i + 1}`, name: q.model.name + ' ' + (i + 1), role: 'offroad', solid, ...(pinned && { pins: mine.length }), ...(note && { note }), ...(work.planning && { outline: rings }) };
    // A log stands on the end that is not cut for a slot.
    loose.push(q.model.onEnd && o.offroadPrint === 'side' && !site.radius && q.c > 0.999 && q.slots[0] !== q.slots[1] ? onLongSide(part, q.slots[0] ? -1 : 1) : part);
  });
  loose.push(...rails);
  logs.forEach(({ log }, i) => {
    const part: OffroadPart = { id: 'offroad-log-' + (i + 1), name: 'Log ' + (i + 1), role: 'offroad', solid: work.own(log.translate([middle, 0, 0])) };
    loose.push(o.offroadPrint === 'side' && !site.radius ? onEnd(part) : part);
  });
  if (pads.length)
    for (const [side, sign] of SIDES) {
      if (!offroadBankOn(p, side)) continue;
      const L = site.length, reliefs = roads.flatMap((road) => road.screwReliefs ?? []).filter((x) => x.sign === sign);
      for (let i = 0; i < p.segments; i++) {
        const sheet = bankSheet(p, site, ground, sign, -L / 2 + (L * i) / p.segments + OFFROAD_GAP, -L / 2 + (L * (i + 1)) / p.segments - OFFROAD_GAP, step);
        const stand = <P extends OffroadPart>(part: P) => (o.offroadPrint === 'side' && !site.radius ? onLongSide(part, sign) : part);
        loose.push(stand({
          id: `offroad-bank-${side}-${i + 1}`, name: (side === 'outer' ? 'Outer' : 'Inner') + ' side piece ' + (i + 1), role: 'offroad',
          solid: work.cut(sheetSolid(work, sheet), reliefs.map((x) => x.solid)), ...(work.planning && { outline: [outlineOf(site, sheet.s, sheet.edges)] }),
        }));
      }
    }
  // The holes in the road: all of the pattern, or only those with a pin.
  const holes = roads.map((road, i) => (o.offroadHoles === 'grid' ? free[i] : used.length ? clearSpots(work, p, site, road, used) : []));
  const depth = roadHoleDepth(p), place = (solid: Manifold, { s, v }: HoleSpot, z: number) => work.own(solid.translate([...offroadPoint(site, s, v), z]));
  if (p.hollow && holes.some((x) => x.length)) {
    // A post from the table up to the deck: closed below, and nothing hangs in the air whichever way up the road prints.
    const post = work.own(work.wasm.Manifold.cylinder(p.height - 0.1, bossRadius(p), bossRadius(p), 32));
    roads.forEach((road, i) => road.additions.push(...holes[i].map((at) => place(post, at, 0))));
  }
  // The small parts lie on the table beside the piece.
  const beside = min(...others.pieces.map((x) => x.section.bounds().min[1]), ...[...others.loose, ...loose].map((x) => x.solid.boundingBox().min[1])) - 8;
  const lay = (id: string, name: string, solid: Manifold, x: number, quantity: number) => small.push({ id, name, role: 'offroad', solid: work.own(solid.translate([x, beside, 0])), quantity });
  if (used.length) lay('offroad-pin', 'Loose pin', pinSolid(work, p, pins!.length), -pins!.length - 3, used.length + o.offroadSpare);
  const open = holes.flat().filter((at) => !under(at)).length;
  if (o.offroadCaps && open) lay('offroad-cap', 'Hole cap', capSolid(work, p), 3, open);
  return {
    loose, small,
    drill(made) {
      if (!holes.some((x) => x.length)) return;
      const tool = holeTool(work, r, depth);
      made.forEach((road, i) => { road.solid = work.cut(road.solid, holes[i].map((at) => place(tool, at, p.height))); });
    },
  };
}
