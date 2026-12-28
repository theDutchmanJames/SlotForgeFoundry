// The log crossing: two banks of soil with a gully between them, and a log
// from bank to bank under each wheel. The slot stays level with the track, so
// the guide of a car hangs down on its arm while the wheels run over the logs.
import { offroadLanes, offroadSettings, type OffroadInput, type OffroadSettings } from './offroad.ts';
import { offroadPoint } from './offroad-site.ts';
import { barkAt, barkStuff } from './offroad-things.ts';
import { OFFROAD_SKIN, type OffroadSite } from './offroad-surface.ts';
import type { SolidWorkshop } from './solids.ts';
import type { Manifold, Ring, Vec2 } from '../types.ts';

const { min, max, abs, ceil, sin, cos, sqrt, PI } = Math;
/** A log is flat below, this far under its middle as a part of its radius: no overhang past 42 degrees. */
const FLAT = 0.66;
/** The logs stand this far above the ground on the banks, mm. */
export const LOG_PROUD = 0.8;
/** Each end lies this far on its bank, mm. */
const SEAT = 10;

/** Half the open length of the gully, and half the length of a log. */
export const gullyOf = (length: number, open: number) => { const gap = min(length * 0.3, open / 2); return { gap, reach: gap + min(SEAT, length * 0.06) }; };

export interface LogLines {
  /** Radius of the logs, and the height of their flat underside above the road, mm. */
  r: number;
  belly: number;
  gap: number;
  reach: number;
  /** Where the middles of the logs are across the road, at s. */
  at: (s: number) => number[];
}
/** The logs of a piece whose surface is `top` high: under the wheels, clear of every slot and of each other. */
export function logLines(p: OffroadInput, site: OffroadSite, top: number): LogLines {
  const o = offroadSettings(p), many = min(3, o.offroadCount), clear = site.gutter + o.offroadFree + 0.4;
  const r = max(0.8, min(o.offroadSize / 2, (top - OFFROAD_SKIN - 0.4) / (1 + FLAT))), apart = 2 * r + 0.5;
  // On a strip beside the slot the logs stay on the strip.
  const furthest = o.offroadWidth === 'strip' ? clear + o.offroadStrip - (many * apart) / 2 - 1 : Infinity;
  const on = offroadLanes(o, site.lanes(0).length);
  const place = (s: number) => {
    const lanes = site.lanes(s), out: number[] = [];
    for (const i of on)
      for (const q of [-1, 1]) {
        if (o.offroadWheels === (q > 0 ? 'inner' : 'outer')) continue;
        const middle = min(furthest, max(o.offroadTrack / 2, clear + (many * apart) / 2));
        for (let j = 0; j < many; j++) out.push(lanes[i] + q * (middle + (j - (many - 1) / 2) * apart));
      }
    return { lanes, out };
  };
  // Which logs there are is settled in the middle of the piece; lanes that shift take their logs along.
  const { lanes: middle, out: all } = place(0), edge = site.half - r - 0.4;
  const order = all.map((v, i) => ({ v: max(-edge, min(edge, v)), i })).sort((a, b) => a.v - b.v), logs: { v: number; i: number }[] = [];
  for (const q of order) {
    const last = logs.at(-1);
    // Two wheels of neighbouring lanes share a log where there is no room for two.
    if (last && q.v - last.v < apart) {
      const between = middle.filter((lane) => lane > last.v && lane < q.v).length;
      if (!between && q.v - last.v > apart * 0.6) { const d = (apart - q.v + last.v) / 2; last.v -= d; logs.push({ v: q.v + d, i: q.i }); }
      else last.v = (last.v + q.v) / 2;
      continue;
    }
    logs.push({ ...q });
  }
  const free = logs.filter(({ v }) => middle.every((lane) => abs(v - lane) > clear + r - 0.2) && abs(v) <= edge + 0.01);
  const kept = free.map(({ v, i }) => ({ v, i, shift: v - all[i] }));
  let last = NaN, now: number[] = [];
  const at = (s: number) => { if (s !== last) { const all = place(s).out; last = s; now = kept.map(({ i, shift }) => all[i] + shift); } return now; };
  return { r, belly: top - r * (1 + FLAT), ...gullyOf(site.length, o.offroadGap), at };
}
/** How high a log is at this place above the road, mm; 0 beside the logs. */
export function logHeight({ r, belly, reach, at }: LogLines, s: number, v: number) {
  if (abs(s) > reach) return 0;
  let high = 0;
  for (const x of at(s)) { const d = abs(v - x); if (d < r) high = max(high, belly + r * (FLAT + sqrt(1 - (d / r) ** 2))); }
  return high;
}
/** The colour of the bark there. */
export function logStuff({ r, at }: LogLines, s: number, v: number, seed: number) {
  const all = at(s);
  let i = 0;
  all.forEach((x, j) => { if (abs(v - x) < abs(v - all[i])) i = j; });
  return barkStuff(s, Math.asin(max(-1, min(1, (v - all[i]) / r))), r, seed + i);
}
/** Whether a log lies here: the bank is cut out for it. */
export const inSeat = ({ r, reach, at }: LogLines, s: number, v: number) => abs(s) < reach + 0.4 && at(s).some((x) => abs(v - x) < r + 0.4);

/** An outline seen from the end (across the road, up), run along the road from x0 to x1. `move` shifts a point sideways. */
export function fromEnd(work: SolidWorkshop, outline: Ring, x0: number, x1: number, move: (x: number, y: number, z: number) => Vec2, step = 2) {
  const face = work.own(new work.wasm.CrossSection([outline], 'NonZero'));
  return work.own(work.own(face.extrude(x1 - x0, max(1, ceil((x1 - x0) / step)))).warp((v) => {
    const x = x0 + v[2], [y, z] = move(x, v[0], v[1]);
    v[0] = x;
    v[1] = y;
    v[2] = z;
  }));
}
const bend = (work: SolidWorkshop, site: OffroadSite, solid: Manifold, base: number) =>
  work.own(solid.warp((q) => { const [x, y] = offroadPoint(site, q[0], q[1]); q[0] = x; q[1] = y; q[2] += base; }));

/** How far the bark lies under the round log, mm: x along it, a round it. */
type Bark = (x: number, a: number, r: number, seed: number) => number;
const realBark: Bark = (x, a, r, seed) => barkAt(x, a > -PI / 2 ? a - PI / 2 : a + (3 * PI) / 2, r, seed);

/** The logs as loose parts, and what to cut out of the banks for them. */
export function logSolids(work: SolidWorkshop, o: OffroadSettings, site: OffroadSite, lines: LogLines, base: number, step: number, bark: Bark = realBark) {
  const { r, belly, reach, gap } = lines, turn = Math.asin(FLAT), round = max(16, ceil(((PI + 2 * turn) * r) / step)), middle = belly + FLAT * r;
  const outline: Ring = Array.from({ length: round + 1 }, (_, i) => { const a = -turn + ((PI + 2 * turn) * i) / round; return [r * cos(a), r * sin(a)]; });
  const seat: Ring = [[-r - 0.2, belly], [r + 0.2, belly], [r + 0.2, belly + 60], [-r - 0.2, belly + 60]];
  return lines.at(0).map((_, i) => {
    const mid = (x: number) => lines.at(x)[i];
    const log = fromEnd(work, outline, -reach, reach, (x, y, z) => {
      const under = z <= -FLAT * r + 0.01, a = Math.atan2(z, y);
      const rope = o.offroadRails ? min(...[-0.72, 0, 0.72].map((f) => abs(x - f * gap))) : 9;
      // A lashing lies in the bark, as high as the bark is.
      const less = under ? 0 : rope < 1.7 ? 0.1 + 0.16 * sin(a * r * 2.4 + x * 3) : rope < 2.3 ? 0.55 : bark(x, a, r, o.offroadSeed * 13 + i);
      const f = 1 - min(less, r * 0.3) / r;
      return [mid(x) + y * f, middle + (under ? z : max(-FLAT * r, z * f))];
    }, step);
    const cut = fromEnd(work, seat, -reach - 0.2, reach + 0.2, (x, y, z) => [y + mid(x), z]);
    return { log: bend(work, site, log, base), seat: bend(work, site, cut, base) };
  });
}
