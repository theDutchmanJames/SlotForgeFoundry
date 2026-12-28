// How the loose off-road surfaces are held: closed holes in the road, the
// same holes from below in the pads, loose pins between them, and caps for
// the holes nothing stands on.
//
// The holes lie in one pattern that only depends on the road, so a surface
// also fits the holes of another piece of the same size. A hole in the road is
// always as deep, whatever stands on it: the pin takes up the difference.
import { offroadSettings, hasHoles, type OffroadInput } from './offroad.ts';
import { offroadStrips, type Ground, type OffroadSite } from './offroad-surface.ts';
import { formatMm } from './connector-warning.ts';
import type { SolidWorkshop } from './solids.ts';
import type { Manifold, Vec2 } from '../types.ts';

export const PINNING = Object.freeze({
  /** Of a boss round a hole, and the road left under a hole, mm. */
  wall: 1.2,
  floor: 1,
  /** Shallowest hole in the road and in a pad that still holds a pin. */
  road: 2,
  pad: 1.2,
  /** Deepest hole a pad gets. */
  deepest: 3,
  /** Of pad above a hole and beside it. */
  roof: 0.8,
  /** A pin is this much shorter than its two holes, so the pad lies flat on the road. */
  slack: 0.3,
  /** From the edge of a strip to the edge of its first hole: beyond the slope towards the slot. */
  edge: 4,
  /** About how far apart the holes are across the road, and the pins along a pad. */
  across: 16,
  along: 70,
  /** A wider mouth, for the first layer a printer squeezes out. */
  mouth: 0.3,
});
const { min, max, ceil, floor, round, hypot, cos, sin, PI } = Math;

export const holeRadius = (p: OffroadInput) => { const o = offroadSettings(p); return (o.offroadPin + o.offroadPinFit) / 2; };
/** Of a hole in the road, mm. */
export const roadHoleDepth = (p: OffroadInput & { height: number }) => min(offroadSettings(p).offroadPinLength - 1.5, p.height - PINNING.floor);
export function validateOffroadHoles(p: OffroadInput & { height: number }) {
  if (!hasHoles(p) || roadHoleDepth(p) >= PINNING.road) return;
  throw Error(
    'The road is ' + formatMm(p.height) + ' high, too low for holes with pins. They need at least ' + formatMm(PINNING.road + PINNING.floor) +
      '. Make the road higher, or hold the surface with glue or tape and set the holes to Only where used.',
  );
}

/** A place for a hole: along the road and across it. */
export interface HoleSpot { s: number; v: number }
/** Every place of the pattern on this road, also where a joint or a wire is in the way. */
export function holePattern(p: OffroadInput, site: OffroadSite): HoleSpot[] {
  const o = offroadSettings(p), r = holeRadius(p), L = site.length;
  const whole = { ...o, offroadLanes: 'all', offroadWheels: 'both', offroadWidth: 'road' };
  const rows = max(1, floor((L - 2 * (r + PINNING.wall)) / o.offroadPitch) + 1), out: HoleSpot[] = [];
  const at = Array.from({ length: rows }, (_, i) => (i - (rows - 1) / 2) * o.offroadPitch);
  // The strips between the slots, by their lanes: a squeeze can make one too narrow on its way.
  const strips = at.map((s) => new Map(offroadStrips(whole, site, s).map((x) => [x.lanes.join() + (x.from <= -site.half ? '-' : x.to >= site.half ? '+' : ''), x])));
  for (const key of new Set(strips.flatMap((m) => [...m.keys()]))) {
    const width = min(...strips.map((m) => m.get(key)).filter((x) => x).map((x) => x!.to - x!.from)), edge = r + PINNING.edge, room = width - 2 * edge;
    const n = room < 6 ? 1 : max(2, round(room / PINNING.across) + 1);
    if (width < 2 * (r + PINNING.roof)) continue;
    strips.forEach((m, i) => {
      const x = m.get(key);
      if (!x) return;
      for (let k = 0; k < n; k++) out.push({ s: at[i], v: n === 1 ? (x.from + x.to) / 2 : x.from + edge + ((x.to - x.from - 2 * edge) * k) / (n - 1) });
    });
  }
  return out;
}

/** A pad as its pins see it: where it lies, and its edges across the road. */
export interface PinnedPad { from: number; to: number; edges: (s: number) => Vec2 }
/** The deepest hole a pad can take here; 0 for none. */
function padRoom(ground: Ground, pad: PinnedPad, { s, v }: HoleSpot, r: number) {
  const beside = r + PINNING.roof;
  if (s - beside < pad.from || s + beside > pad.to) return 0;
  for (const d of [-beside, 0, beside]) { const [a, b] = pad.edges(s + d); if (v - beside < a || v + beside > b) return 0; }
  // The lowest place above it, and as far round it as the triangles over it reach.
  let low = Infinity;
  for (let k = 0; k <= 4; k++) {
    const q = ((r + 0.8) * k) / 4, n = k ? 6 * k : 1;
    for (let i = 0; i < n; i++) low = min(low, ground(s + q * cos((2 * PI * i) / n), v + q * sin((2 * PI * i) / n))[0]);
  }
  return max(0, low - PINNING.roof);
}
const LEVELS = [PINNING.deepest, 2.5, 2, 1.5, PINNING.pad];
/** Places all over a pad, for where its thickest parts miss the rows of the pattern. */
const allOver = ({ from, to, edges }: PinnedPad) => {
  const out: HoleSpot[] = [];
  for (let s = from + 2; s < to; s += 4) { const [a, b] = edges(s); for (let v = a + 2.5; v < b; v += 3) out.push({ s, v }); }
  return out;
};
/**
 * The pins of every pad: which holes they use, how deep all the pads are
 * drilled, and how long a pin is. `clear` keeps the places where the road can
 * take a hole. Holes that are only made where they are used may leave the
 * pattern for a pad that it does not hold: between two logs it is too thin.
 */
export function choosePins(p: OffroadInput & { height: number }, ground: Ground, pads: PinnedPad[], pattern: HoleSpot[], clear: (spots: HoleSpot[]) => HoleSpot[]) {
  const o = offroadSettings(p), r = holeRadius(p), rooms = (pad: PinnedPad, list: HoleSpot[]) => list.map((at) => padRoom(ground, pad, at, r));
  const spots = pads.map(() => pattern), room = pads.map((pad) => rooms(pad, pattern));
  if (o.offroadHoles === 'needed')
    pads.forEach((pad, i) => {
      if (room[i].filter((d) => d >= PINNING.pad).length > 1) return;
      const all = allOver(pad), deep = rooms(pad, all);
      spots[i] = clear(all.filter((_, k) => deep[k] >= PINNING.pad));
      room[i] = rooms(pad, spots[i]);
    });
  // As deep as the thinnest pad allows with two holes well apart; one shallow hole is the least.
  const level = pads.map((pad, i) => {
    const apart = (d: number) => { const on = spots[i].filter((_, k) => room[i][k] >= d); return on.length < 2 ? 0 : max(...on.map((x) => max(...on.map((y) => hypot(x.s - y.s, x.v - y.v))))); };
    const want = min(40, (pad.to - pad.from) * 0.4);
    return LEVELS.find((d) => apart(d) >= want) ?? (room[i].some((d) => d >= PINNING.pad) ? PINNING.pad : 0);
  });
  const held = level.filter((d) => d > 0), depth = held.length ? min(...held) : 0;
  const chosen = pads.map((pad, i) => {
    if (!level[i]) return [];
    const fit = spots[i].filter((_, k) => room[i][k] >= depth - 1e-9), n = max(2, ceil((pad.to - pad.from) / PINNING.along));
    // First the one nearest the start of the pad, then each time the one farthest from those there are.
    const out = [fit.reduce((a, b) => (b.s < a.s - 1e-6 ? b : a))];
    while (out.length < min(n, fit.length)) {
      const gap = (x: HoleSpot) => min(...out.map((y) => hypot(x.s - y.s, x.v - y.v)));
      const next = fit.reduce((a, b) => (gap(b) > gap(a) + 1e-6 ? b : a));
      if (gap(next) < 2 * (r + PINNING.wall)) break;
      out.push(next);
    }
    return out;
  });
  return { chosen, depth, length: min(o.offroadPinLength, roadHoleDepth(p) + depth - PINNING.slack) };
}

const lathe = (work: SolidWorkshop, line: Vec2[]) => work.own(work.section([line]).revolve(32));
/** What cuts a hole that goes down from height 0. */
export function holeTool(work: SolidWorkshop, r: number, depth: number) {
  const m = PINNING.mouth;
  return lathe(work, [[0, -depth], [r, -depth], [r, -m], [r + m, 0], [r + m, 0.5], [0, 0.5]]);
}
/** The same hole up into a flat underside at height 0. */
export const holeFromBelow = (work: SolidWorkshop, r: number, depth: number) => work.own(holeTool(work, r, depth).mirror([0, 0, 1]));

/** Lying down along x from 0, on a flat of its own on the bed. */
function lying(work: SolidWorkshop, thick: number, length: number, flat: number, tip: number) {
  const r = thick / 2, e = min(0.4, r / 3);
  const upright = lathe(work, [[0, 0], [r - e, 0], [r, e], [r, length - tip], [r - tip, length], [0, length]]);
  const down = work.own(upright.rotate([0, 90, 0]));
  return work.own(work.own(down.trimByPlane([0, 0, 1], flat - r)).translate([0, 0, r - flat]));
}
/** A loose pin: the layers run along it, so that it does not snap. */
export const pinSolid = (work: SolidWorkshop, p: OffroadInput, length: number) => { const { offroadPin: d } = offroadSettings(p); return lying(work, d, length, d * 0.115, min(0.4, d / 6)); };
/**
 * A cap stands on the floor of its hole and ends level with the road. Its flat
 * leaves room for a needle, and the notch in it is what the needle lifts.
 */
export function capSolid(work: SolidWorkshop, p: OffroadInput & { height: number }): Manifold {
  const { offroadPin: d } = offroadSettings(p), length = roadHoleDepth(p) - 0.05, a = 0.8, b = min(2, length - 0.4);
  const cap = lying(work, d, length, d * 0.19, 0.15);
  const notch = work.own(work.own(work.wasm.Manifold.cube([b - a, d + 1, d * 0.27 + 1])).translate([length - b, -d / 2 - 0.5, -1]));
  return work.cut(cap, [notch]);
}
/** Whether a place is inside an outline of one or more rings. */
export function inside(rings: readonly (readonly Vec2[])[], [x, y]: Vec2) {
  let hit = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
    }
  return hit;
}
/** The outside half width of the boss round a hole. */
export const bossRadius = (p: OffroadInput) => holeRadius(p) + PINNING.wall;
