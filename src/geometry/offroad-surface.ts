// The off-road ground as a height at every place of a piece: s along the road
// from its middle, v across it (outside / left is positive), both in mm.
// Everything is drawn from noise with the shape number of the piece, so the
// same settings always give the same ground.
import { insertsGround } from './offroad-inserts.ts';
import { DECK_TYPES, isFused, isHill, isMix, OFFROAD_START, offroadBankOn, offroadLanes, offroadSettings, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { gullyOf, inSeat, logHeight, logLines, logStuff, LOG_PROUD } from './offroad-logs.ts';
import { groundShapes } from './offroad-ground-shapes.ts';
import { isRise, ridgesOn, riseAt } from './offroad-rise.ts';
import { barkAt, barkStuff, isThing, soilRelief, THING_COLOURS, THING_STUFF, thingsGround } from './offroad-things.ts';

/** The road the ground lies on. */
export interface OffroadSite {
  /** Length along the middle of the road, its half width, and the radius of its middle; 0 on a straight. */
  length: number;
  half: number;
  radius: number;
  /** Where the slots are across the road, at s. */
  lanes: (s: number) => number[];
  /** From the middle of a slot to the edge of its braid. */
  gutter: number;
}
/**
 * What the ground is made of: 0 the ground itself up to 1 its second colour, or one of these.
 * From 20 on the part after the point is its shade: 20 the darkest, 20.99 the lightest.
 */
export const OFFROAD_STUFF = Object.freeze({
  dark: -1, sack: 2, board: 3, grass: 4, brick: 5, bone: 6, rubber: 7, steel: 8, water: 9,
  stone: 20, wetstone: 21, soil: 22, wet: 23, moss: 24, blade: 25, bark: 26, leaf: 27, rust: 28, ochre: 29, fresh: 30, ice: 31, deep: 32, pond: 33, shallow: 34, puddle: 35, snow: 36, sandstone: 37, slate: 38, sand: 39, basalt: 40,
});
/** Water lies at one height, whatever the ground does beside it. */
const isWater = (stuff: number) => stuff === OFFROAD_STUFF.water || stuff >= OFFROAD_STUFF.pond && stuff < OFFROAD_STUFF.puddle + 1;
/** Thinnest a pad gets, so that it still prints and lifts off in one piece. */
export const OFFROAD_SKIN = 0.8;
/** Height above the road and what it is made of. Height 0: no pad here. */
export type Ground = (s: number, v: number) => [number, number];

const { min, max, abs, floor, sqrt, hypot } = Math;
export const clamp = (x: number, a: number, b: number) => max(a, min(b, x));
export const ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const wrap = (x: number) => x - floor(x);
/** Dice with a fixed throw for every place. */
export function dice(i: number, j: number, k: number) {
  let a = (Math.imul(i + 7919, 2654435761) ^ Math.imul(j + 104729, 1597334677) ^ Math.imul(k + 15485863, 2246822519)) >>> 0;
  a = Math.imul(a ^ (a >>> 15), 2246822519) >>> 0;
  a = Math.imul(a ^ (a >>> 13), 3266489917) >>> 0;
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, k: number) {
  const i = floor(x), j = floor(y), a = ease(x - i), b = ease(y - j), mix = (p: number, q: number, t: number) => p + (q - p) * t;
  return mix(mix(dice(i, j, k), dice(i + 1, j, k), a), mix(dice(i, j + 1, k), dice(i + 1, j + 1, k), a), b);
}
/** The nearest stone and the next: distances f and g, dice of its own, and where we are on it. */
function cell(x: number, y: number, k: number) {
  const i = floor(x), j = floor(y);
  let f = 9, g = 9, id = 0, dx = 0, dy = 0;
  for (let q = -1; q < 2; q++)
    for (let p = -1; p < 2; p++) {
      const a = i + p + 0.15 + 0.7 * dice(i + p, j + q, k), b = j + q + 0.15 + 0.7 * dice(i + p, j + q, k + 1), d = hypot(a - x, b - y);
      if (d < f) { g = f; f = d; id = dice(i + p, j + q, k + 2); dx = x - a; dy = y - b; }
      else if (d < g) g = d;
    }
  return { f, g, id, dx, dy };
}

/** Where the rows of logs lie along the road: their middles, from the first to the last. */
export function logRows(p: OffroadInput, length: number): { s: number; r: number }[] {
  const o = offroadSettings(p), n = o.offroadCount, gap = max(o.offroadSpacing, o.offroadSize), mid = o.offroadRun === 'patch' ? patchMiddle(o, length) : 0;
  // With three or more, the first and the last are thinner: they lead the wheels up and down.
  return Array.from({ length: n }, (_, i) => ({ s: mid + (i - (n - 1) / 2) * gap, r: (o.offroadSize / 2) * (n > 2 && (i === 0 || i === n - 1) ? 0.75 : 1) }));
}
const patchMiddle = (o: OffroadSettings, length: number) => { const half = min(o.offroadLength, length) / 2; return clamp((o.offroadAt / 100 - 0.5) * length, half - length / 2, length / 2 - half); };
/** From where to where along the road the pads run. A patch is moved in if it would reach over an end. */
export function offroadSpan(p: OffroadInput, length: number): [number, number] {
  const o = offroadSettings(p);
  if (o.offroadRun !== 'patch') return [-length / 2, length / 2];
  const half = min(o.offroadLength, length) / 2, mid = patchMiddle(o, length);
  return [mid - half, mid + half];
}

/**
 * The strips of road the pads cover at s, from the inside of the road out:
 * between the slots and out to both edges, clear of slot, braid and margin.
 * `lanes` are the lanes each strip belongs to.
 */
export function offroadStrips(p: OffroadInput, site: OffroadSite, s = 0): { from: number; to: number; lanes: number[] }[] {
  const o = offroadSettings(p), at = site.lanes(s), order = at.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const on = new Set(offroadLanes(o, at.length)), clear = site.gutter + o.offroadFree, out: { from: number; to: number; lanes: number[] }[] = [];
  const add = (from: number, to: number, lanes: number[]) => { if (to - from > 1.2) out.push({ from, to, lanes }); };
  const outer = o.offroadWheels !== 'inner', inner = o.offroadWheels !== 'outer';
  for (let g = 0; g <= order.length; g++) {
    const below = order[g - 1], above = order[g];
    const from = below ? below.v + clear : -site.half, to = above ? above.v - clear : site.half;
    // Below a slot is its inside, above it its outside.
    const a = !!below && on.has(below.i) && outer, b = !!above && on.has(above.i) && inner;
    if (!a && !b) continue;
    if (o.offroadWidth === 'strip') {
      const w = o.offroadStrip;
      if (a && b && 2 * w >= to - from - 2) add(from, to, [below.i, above.i]);
      else { if (a) add(from, min(to, from + w), [below.i]); if (b) add(max(from, to - w), to, [above.i]); }
      continue;
    }
    // One lane only: up to half way to the next lane.
    const half = below && above ? (below.v + above.v) / 2 : 0;
    add(a || !below ? from : half, b || !above ? to : half, [...(a ? [below.i] : []), ...(b ? [above.i] : [])]);
  }
  return out;
}

/** Where a place is: along the road, and across it as seen from its nearest slot. */
export interface Spot { s: number; v: number; e: number; u: number; turn: number; right: boolean; strip: number }
type Shape = [number, number, number];

/** The large shape of the ground from 0 to 1, fine relief on it in mm, and what it is made of. */
function shape(o: OffroadSettings, site: OffroadSite, { s, v, e, u }: Pick<Spot, 's' | 'v' | 'e' | 'u'>): Shape {
  const L = site.length, k = o.offroadSeed * 17, g = o.offroadRough / 100;
  const soil = g * 0.6 * noise(e / 2.2, v / 2.2, k);
  switch (o.offroadKind) {
    case 'cross': return crossing(o, L, { s, v, e, u }, k, g);
    default: break;
  }
  // Obstacles, the railway and the cattle grid are things that lie on the ground: offroad-things.ts.
  return [0.5, soil, 0];
}

const dome = (d: number, r: number) => (d < r ? sqrt(1 - (d / r) ** 2) : 0);
/** Half the length of a deck: whole logs or planks on about the middle 40 % of the road; and how wide each is. */
export function deckOf(o: Pick<OffroadSettings, 'offroadType' | 'offroadSize'>, length: number) {
  const each = o.offroadType === 'planks' ? o.offroadSize * 0.8 : o.offroadSize;
  return { each, half: (max(1, floor((length * 0.4) / each)) * each) / 2 };
}
/** How deep the joints of a deck go, as a part of the height above the thinnest pad. */
export const deckGroove = (o: Pick<OffroadSettings, 'offroadType' | 'offroadSize'>, body: number) => (o.offroadType === 'planks' ? min(0.4, 1.3 / body) : min(0.4, (o.offroadSize * 0.36) / body));

/** What crosses the road. The bridges give only their deck here: offroad-hill.ts lifts the road under it. */
function crossing(o: OffroadSettings, L: number, { s, v, e, u }: Pick<Spot, 's' | 'v' | 'e' | 'u'>, k: number, g: number): Shape {
  const type = o.offroadType, size = o.offroadSize, rip = g * 0.6 * noise(e / 2.2, v / 2.2, k), wood = deckOf(o, L), deck = abs(s) < wood.half ? 1 : 0;
  // A deck with a level slot: up a bank, over the deck and down again. On a hill the road itself goes up.
  const loose = !isHill(o), body = max(1, o.offroadHeight - OFFROAD_SKIN), bank = loose ? ease((L / 2 - abs(s)) / max(4, L / 2 - wood.half - 3)) : 0;
  const [clod, earth] = loose ? soilRelief(e, v, k, type === 'twin' ? 0.3 : 0.16) : [0, 0], soil = g * 1.1 * clod;
  // A round log of a deck: how far the bark lies below it, and its colour. Every log has bark of its own.
  const barked = (q: number, id: number): Shape => { const r = size / 2, a = Math.asin(clamp(q, -1, 1)), deep = barkAt(v + id * 900, a, r, k + 3); return [0, g * 0.75 * max(0, 1 - deep), abs(q) > 0.93 ? OFFROAD_STUFF.dark : barkStuff(v + id * 900, a, r, k + 3)]; };
  switch (type) {
    case 'twin': {
      // Two banks with broken edges, and stones on the floor of the gully between them.
      const { gap } = gullyOf(L, o.offroadGap), d = abs(s) - gap - 2.2 * (noise(v / 8, s > 0 ? 3 : 7, k) - 0.35), c = cell(e / 5, v / 5, k + 2), stone = d < 1 && c.id > 0.35 ? dome(c.f, 0.44) * c.id : 0;
      return [max(ease((d + 3.5) / 4.5) * (0.9 + 0.1 * noise(e / 14, v / 11, k + 1)), 0.03 + min(0.32, 1.6 / body) * stone), stone ? g * 0.5 * noise(e / 1.3, v / 1.3, k) : soil * (d > 0 ? 1 : 0.6), stone ? THING_STUFF.pebble + 0.3 + 0.6 * c.id * stone : d < -1 ? THING_STUFF.earth + 0.12 : earth];
    }
    case 'bridge': {
      const at = (s + wood.half) / size, q = wrap(at) * 2 - 1, id = dice(floor(at), 3, k);
      if (loose) {
        const deep = deckGroove(o, body), log = 1 - deep + deep * sqrt(max(0, 1 - q * q * 0.95)) * (0.88 + 0.12 * id);
        if (deck < 0.5) return [bank * (1 - deep * 0.35), soil, earth];
        const [, fine, made] = barked(q, id);
        return [log, fine, made];
      }
      return [0.3 + deck * 0.7 * sqrt(max(0, 1 - q * q * 0.95)) * (0.85 + 0.15 * id), deck > 0.5 ? g * 0.3 * noise(s / 0.9, v / 9, k) : rip, deck > 0.5 ? 0.55 + 0.45 * id : 0];
    }
    case 'planks': {
      const w = wood.each, at = (s + wood.half) / w, q = wrap(at), id = dice(floor(at), 3, k), nail = min(hypot((q - 0.3) * w, u - 12), hypot((q - 0.78) * w, u - 12), hypot((q - 0.3) * w, u - 24), hypot((q - 0.78) * w, u - 24)) < 0.55;
      if (loose) {
        const deep = deckGroove(o, body);
        // Sawn wood: long grain that wanders, with a crack here and there.
        const line = s + 1.4 * noise(v / 17, s / 4, k + 5) + id * 40, ring = 0.5 + 0.5 * Math.sin(line * 4.4), split = Math.abs(noise(v / 19 + id * 9, s / 1.3, k + 6) - 0.5) < 0.03 ? 1 : 0, board = clamp(0.35 + 0.65 * ring - split, 0, 1);
        if (deck > 0.5 && nail) return [1 - deep * 0.75, 0, OFFROAD_STUFF.steel];
        return deck > 0.5 ? [q < 0.09 ? 1 - deep : 1 - deep * 0.3 * id, q < 0.09 ? 0 : g * 0.7 * board, q < 0.09 ? OFFROAD_STUFF.dark : THING_STUFF.wood + clamp(0.25 + 0.4 * id + 0.4 * board, 0, 0.99)] : [bank * (1 - deep * 0.5), soil, earth];
      }
      return [0.3 + deck * (q < 0.1 ? 0.1 : 0.55 + 0.15 * id), deck > 0.5 ? g * 0.35 * noise(s / 0.6, v / 11, k) : rip, deck > 0.5 ? (q < 0.1 ? 0 : 0.5 + 0.5 * id) : 0];
    }
    case 'arch': {
      const c = cell((e / size) * 1.1, (v / size) * 1.1, k), a = ease((c.g - c.f) * 5);
      return [0.35 + 0.65 * a * (0.7 + 0.3 * c.id), g * 0.3 * noise(e / 1.4, v / 1.4, k) * a, a > 0.4 ? 0.35 + 0.65 * c.id : 0];
    }
    default: return [0.5, rip, 0];
  }
}

/** Highest the pads of this piece get: lower in a bend, where a car rolls over sooner. */
export function offroadTop(p: OffroadInput, site: OffroadSite, height = offroadSettings(p).offroadHeight) {
  if (isHill(p)) return 1.8;
  return max(1, site.radius ? height * (1 - offroadSettings(p).offroadBend / 100) : height);
}

/**
 * The ground of a piece. On a hill it is the relief on the risen road,
 * measured from the road surface; else the pads on the flat road. `bare`: a
 * log crossing without its loose logs, as low as the seat where one lies.
 */
export function offroadGround(p: OffroadInput, site: OffroadSite, height?: number, bare = false): Ground {
  const o = offroadSettings(p), { length: L, half } = site, patch = o.offroadRun === 'patch', [from, to] = offroadSpan(o, L), run = to - from, middle = (from + to) / 2;
  if (isMix(p)) return insertsGround(p, site, offroadTop(o, site, height));
  if (isThing(o.offroadType)) return thingsGround(p, site, offroadTop(o, site, height));
  const top = offroadTop(o, site, height), clear = site.gutter + o.offroadFree;
  const outerBank = offroadBankOn(p, 'outer'), innerBank = offroadBankOn(p, 'inner');
  const logs = o.offroadType === 'logs', tray = o.offroadType === 'tray';
  const near = patch ? { ...site, length: run } : site, lines = o.offroadType === 'twin' ? logLines(p, near, top) : null;
  const wood = DECK_TYPES.includes(o.offroadType) && !isHill(p) ? deckOf(o, near.length).half : 0;
  const dry = o.offroadWater === 'empty';
  const { foot, wide: slotSlope, fused } = slotTaper(p, site, top);
  // A shape in the middle of a piece is in the middle of its patch, and is drawn to fit its length.
  const fixed = lanesFixed(site), order = fixed ? [...site.lanes(0)].sort((a, b) => a - b) : null;
  const spot = (s: number, v: number): Spot => {
    const at = order ?? [...site.lanes(s)].sort((a, b) => a - b);
    let u = Infinity, strip = 0, right = false;
    for (const lane of at) { if (v > lane) strip++; const d = abs(v - lane); if (d < u) { u = d; right = v > lane; } }
    const q = logs ? s : s - middle;
    return { s: q, v, e: site.radius ? q * (1 + v / site.radius) : q, u, turn: strip % 2, right, strip };
  };
  const body = top - OFFROAD_SKIN, between = o.offroadBetween / 100;
  let grain = min(body * 0.5, (o.offroadRough / 100) * 1.2);
  // On one big rise the ground itself is a skin, as thick as it is by itself on a flat piece.
  const rise = isRise(o), skin = rise ? min(body * 0.45, o.offroadKind === 'dunes' ? 1.4 : (OFFROAD_START[o.offroadKind].offroadHeight ?? 4) - OFFROAD_SKIN) : body, swell = body - skin;
  const natural = groundShapes(rise ? { ...o, offroadWave: 110 } : o, near, skin, min(grain, skin * 0.5), middle), draw = natural ?? ((at: Spot) => shape(o, near, at));
  // Its lowest and highest place, so that the height asked for is the height made.
  let lowest = 9, highest = 0.01;
  const drawn: [number, number, Spot, Shape][] = [];
  const strips = offroadStrips(o, site);
  for (const { from: a, to: b } of strips)
    for (let v = a + 1; v < b; v += 2.5)
      for (let s = from + min(6, run / 4); s <= to - min(6, run / 4); s += 2) {
        const at = spot(s, v), q = draw(at), w = q[0];
        if (natural) drawn.push([s, v, at, q]);
        if (w > highest) highest = w;
        if (w < lowest) lowest = w;
      }
  lowest = min(lowest, highest - 0.05);
  let gain = 1;
  if (rise) grain = min(grain, skin * 0.5);
  /** The lane the wheel tracks lie on: from here to there, measured from the slot. */
  const tracks = hasTracks(o) && !isHill(p), inner = o.offroadTrack / 2 - LANE, outer = o.offroadTrack / 2 + LANE;
  /** How far the rise lifts the ground there, 0 to 1. */
  const lifted = (s: number, v: number, at: Spot) => {
    const slots = order ?? [...site.lanes(s)].sort((a, b) => a - b), edges = [-half, ...slots, half], left = edges[at.strip], wide = edges[at.strip + 1] - left, widest = max(...edges.slice(1).map((x, i) => x - edges[i]));
    // Under wheel tracks it is level across, with shoulders beside them in place of ridges.
    const shoulder = tracks ? 1 - 0.24 * ease((abs(at.u - o.offroadTrack / 2) - LANE) / 11) : 1;
    return shoulder * riseAt(o, (s - from) / run, at.turn, (o.offroadDiff / 100) * (site.radius ? 0.5 : 1), (v - left) / wide, tracks ? 0 : ridgesOn(o.offroadRidges, wide, widest), 0.34 * (noise(s / 85, at.strip * 4.3 + 0.5, o.offroadSeed + 70) - 0.5));
  };
  const finish = (s: number, v: number, at: Spot, [w, relief, lies]: Shape): [number, number] => {
    const { u } = at, lift = rise ? lifted(s, v, at) : 0;
    // Water does not stay on a slope: a puddle there is wet ground.
    const stuff = rise && isWater(lies) ? OFFROAD_STUFF.wet + 0.3 : lies;
    const begin = s - from, rest = to - s;
    if (tray) {
      const edge = min(u - clear, half - abs(v), begin, rest);
      return edge < 2 ? [top, 0] : [OFFROAD_SKIN, stuff];
    }
    const outside = at.strip === 0 || at.strip === (order ?? site.lanes(s)).length;
    const across = (between + (1 - between) * ease((u - clear) / (tracks ? clamp(inner - clear, 1, 11) : 11))) * (outside ? 1 - (o.offroadFall / 100) * (tracks ? ease((u - outer) / 14) : ease((u - clear) / 32)) : 1);
    let h = (clamp((w - lowest) / (highest - lowest), 0, 1) * (skin - grain) + lift * swell) * gain * across, fade = 1;
    const joint = (o.offroadJoin / 100) * skin * across;
    // Along the road: to the height all pieces share at a joint, or down to nothing.
    for (const [d, how] of [[begin, o.offroadStart], [rest, o.offroadEnd]] as const) {
      if (how === 'on' && !patch) h = joint + (h - joint) * ease(d / min(22, run / 4));
      else if (how === 'out') fade = min(fade, ease(d / min(o.offroadOut, run / 2)));
    }
    // Across: down to the slot, and to the outside of the road where no side piece stands.
    const ragged = 0.6 + 0.8 * noise(s / 17, v > 0 ? 3 : 8, o.offroadSeed + 60), uneven = tracks ? min(1, ragged) : ragged;
    let side = 1;
    // The outer logs of a crossing lie near the edge: the slope there stays beside them.
    const rim = lines ? min(o.offroadRimWidth, max(1.5, half - max(...lines.at(0).map(abs), 0) - lines.r)) : tracks ? clamp(half - abs(at.v) + u - outer, 1, o.offroadRimWidth) : o.offroadRimWidth;
    if (o.offroadWidth === 'strip') side = ease((clear + o.offroadStrip - u) / min(o.offroadStrip / 2, max(0.1, o.offroadRimWidth * 0.6 * uneven)));
    else if (o.offroadRim === 'slope' && outside && !(v > 0 ? outerBank : innerBank)) side = ease((half - abs(v)) / max(0.1, rim * uneven));
    // Both sides of a slot come down to it alike. A loose part stands on one of them, and is thicker there.
    const least = at.strip === 0 || at.right ? foot : 0.2;
    const slope = fused ? ease(((u - clear) / slotSlope) * (0.9 + 0.1 * noise(s / 9, 5, o.offroadSeed + 61))) : slotSlope ? ease(least + ((1 - least) * (u - clear)) / (slotSlope * (0.7 + (tracks ? 0.3 : 0.6) * noise(s / 9, at.right ? 5 : 2, o.offroadSeed + 61)))) : 1;
    // A deck keeps its height to its sides, and ends there.
    if (abs(at.s) < wood) { h = clamp((w - lowest) / (highest - lowest), 0, 1) * (body - grain); fade = side = 1; }
    const fine = max(0, min(relief, body * 0.5));
    if (dry && isWater(stuff)) {
      // A bottom to pour resin on, or to model a puddle on: closed off from the slot and from the edge of the road.
      const dam = min(u - clear, half - abs(v), begin, rest);
      return [OFFROAD_SKIN + (dam < 1.6 ? max(1.2, body * 0.6) : 0.25 * noise(s / 2.6, v / 2.6, o.offroadSeed)), OFFROAD_STUFF.dark];
    }
    let high = isWater(stuff) ? OFFROAD_SKIN + fine * fade * side * slope : min(top, OFFROAD_SKIN + (h + fine) * fade * side * slope);
    if (lines) {
      // The banks stay a little under the logs that lie on them.
      high = OFFROAD_SKIN + max(0, high - OFFROAD_SKIN) * (1 - LOG_PROUD / max(1, body));
      if (bare) return [inSeat(lines, at.s, v) ? min(high, lines.belly) : high, stuff];
      const log = logHeight(lines, at.s, v);
      if (log > high) return [log, logStuff(lines, at.s, v, o.offroadSeed * 13)];
    }
    return [high, stuff];
  };
  // The natural grounds have single stones and roots for their highest place, and those may lie where the road falls off: then it all gets higher.
  let made = 0;
  for (const [s, v, at, q] of drawn) made = max(made, finish(s, v, at, q)[0] - OFFROAD_SKIN);
  if (made) gain = clamp(body / made, 1, 1.5);
  return (s, v) => { const at = spot(s, v); return finish(s, v, at, draw(at)); };
}
/**
 * How the ground comes down to a slot: over how wide, and to which part of its
 * height. Printed on its side, a loose part stands on that edge, so it is thick
 * enough to stand and nothing leans out too far above it.
 */
export function slotTaper(p: OffroadInput, site: OffroadSite, top: number) {
  const o = offroadSettings(p), stands = standsOnSide(p, site) && !isHill(p), fused = stands && isFused(p), body = max(0.1, top - OFFROAD_SKIN);
  const foot = footOf(body, !stands || fused), wide = stands ? max(o.offroadSlotSlope, 1.25 * (1 - foot) * body) : o.offroadSlotSlope;
  return { foot, fused, wide: hasTracks(o) && !isHill(p) ? min(wide, besideLane(o, site)) : wide };
}
/** Grounds with the tracks of wheels in them. Those lie on a level lane on top: every slope begins beside it. */
const TRACKED: readonly string[] = ['ruts', 'gravel', 'wash', 'holes', 'tracks', 'mruts', 'tread'];
export const hasTracks = (o: Pick<OffroadSettings, 'offroadType'>) => TRACKED.includes(o.offroadType);
/** Half the width of that lane, and how much room there is between it and the slot for the slope down. */
const LANE = 8.5;
const besideLane = (o: OffroadSettings, site: OffroadSite) => max(1.5, o.offroadTrack / 2 - LANE - site.gutter - o.offroadFree);
const lanesFixed = (site: OffroadSite) => { const a = site.lanes(-site.length / 2), b = site.lanes(0), c = site.lanes(site.length / 2); return a.every((v, i) => abs(v - b[i]) < 1e-9 && abs(v - c[i]) < 1e-9); };

/**
 * Whether the loose parts of this piece print standing on their side: only where
 * they are straight, so that the edge they stand on is.
 */
export const standsOnSide = (p: OffroadInput, site: OffroadSite) => !isMix(p) && offroadSettings(p).offroadPrint === 'side' && !site.radius && lanesFixed(site) && !tooHighToStand(p, site);
/** With wheel tracks, a high surface has no room for the slope it would need to stand on its side: it lies flat. */
export function tooHighToStand(p: OffroadInput, site: OffroadSite) {
  const o = offroadSettings(p);
  if (!hasTracks(o) || isHill(p)) return false;
  const body = offroadTop(p, site) - OFFROAD_SKIN;
  return body * (1 - footOf(body, isFused(p))) > besideLane(o, site);
}
/** The share of its height that a loose part keeps beside the slot, to stand on. */
const footOf = (body: number, fused: boolean) => (fused ? 0.2 : clamp((2.4 - OFFROAD_SKIN) / max(0.1, body), 0.2, 0.7));

/** The two colours of a surface, and those of what lies on it. */
export const OFFROAD_COLOURS: Readonly<Record<string, readonly [number, number]>> = Object.freeze({
  dunes: [0xc09058, 0xd6ae78], rocky: [0x7b6f60, 0xa19b92], sandy: [0xcfb27e, 0xe0c998], wood: [0x54432f, 0x8a6745], path: [0x8c7355, 0xa69c8c],
  snow: [0xe9eef3, 0xa9c6d6], mud: [0x5d4630, 0x8a6e50], cross: [0xa98458, 0x8a6038], obst: [0xa58a62, 0x8a6038],
  pool: [0xb98d56, 0x9a9286], ford: [0x8c7a55, 0x9a9286], arch: [0x6f695f, 0xa9a294], crest: [0x8c7355, 0xa69c8c], twin: [0x6b4c30, 0x94703f], steps: [0x6d6456, 0xa79f90],
  rails: [0x77706a, 0x84603c], bones: [0xcfa873, 0xcfa873], boards: [0xd0a468, 0xd0a468], bricks: [0x8d8478, 0x8d8478], sacks: [0x7d6c4c, 0x7d6c4c], tray: [0x7a6a50, 0x7a6a50],
  mix: [0x6b4f33, 0xa07c50],
  humps: [0x6b4c30, 0xb48d5c], logs: [0x6b4f33, 0x9a7146],
});
export const STUFF_COLOURS: Readonly<Record<number, number>> = Object.freeze({ [-1]: 0x43372a, 2: 0xb8ab85, 3: 0xc9702c, 4: 0x5f7f3a, 5: 0xa0523a, 6: 0xe4dcc4, 7: 0x34373b, 8: 0x929aa2, 9: 0x3f93a8,
  20: 0xa39d92, 21: 0x6f6d66, 22: 0x5f5343, 23: 0x46382a, 24: 0x66683a, 25: 0x7f8450, 26: 0x86674a, 27: 0x76502f, 28: 0x8f5230, 29: 0xa5834a, 30: 0x77764a, 31: 0xa4cbdc, 32: 0x4f8aa6,
  33: 0x47727a, 34: 0x6c8f8c, 35: 0x76837c, 36: 0xdfe6ec, 37: 0xb98e62, 38: 0x68707a, 39: 0xcaa671, 40: 0x5c5a5a,
});
export const offroadColours = (p: OffroadInput) => { const o = offroadSettings(p); return OFFROAD_COLOURS[o.offroadType] ?? OFFROAD_COLOURS[o.offroadKind] ?? OFFROAD_COLOURS.dunes; };
/** The colour of a place, as red, green and blue from 0 to 1. */
export function offroadColour(p: OffroadInput, stuff: number, light = 1): [number, number, number] {
  const [a, b] = offroadColours(p), pair = THING_COLOURS[floor(stuff)], own = STUFF_COLOURS[stuff >= 20 ? floor(stuff) : stuff], t = clamp(stuff, 0, 1);
  if (pair) return [16, 8, 0].map((sh) => { const x = (pair[0] >> sh) & 255, y = (pair[1] >> sh) & 255; return clamp(((x + (y - x) * (stuff - floor(stuff))) / 255) * light, 0, 1); }) as [number, number, number];
  if (stuff >= 20) light *= 0.72 + 0.5 * (stuff - floor(stuff));
  return [16, 8, 0].map((sh) => { const x = (own ?? a) >> sh & 255, y = (own ?? b) >> sh & 255; return clamp(((x + (own === undefined ? (y - x) * t : 0)) / 255) * light, 0, 1); }) as [number, number, number];
}
