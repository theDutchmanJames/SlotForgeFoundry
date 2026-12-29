// One big rise along a piece, as on the dune track of a drop-arm quad: a long
// way up with a low hump in it, one high top, and down again. What the ground
// is made of lies on it as a skin, so every natural ground can have it.
import type { OffroadSettings } from './offroad.ts';

const { min, max, abs, cos, sin, round, PI } = Math;
/** The grounds that can lie on a rise. */
export const RISE_KINDS: readonly string[] = Object.freeze(['dunes', 'rocky', 'sandy', 'wood', 'path', 'snow', 'mud']);
export const isRise = (o: Pick<OffroadSettings, 'offroadForm' | 'offroadKind' | 'offroadType'>) => o.offroadForm === 'rise' && RISE_KINDS.includes(o.offroadKind) && o.offroadType !== 'road';

/** Of the length of the piece, at each end, where the ground is still low. */
const LEAD = 0.05;
const smooth = (t: number) => { const x = max(0, min(1, t)); return 0.5 - 0.5 * cos(PI * x); };
const bump = (t: number) => (abs(t) < 1 ? cos((PI * t) / 2) ** 2 : 0);
/** Both, without a corner where the one takes over from the other. */
const higher = (a: number, b: number) => (a ** 4 + b ** 4) ** 0.25;

/**
 * How high the rise is, 0 to 1, at `t` along the piece (0 to 1). `turn` is 0
 * or 1 for the strips left and right of a slot: their tops lie apart, so the
 * car rocks. `q` is the place across a strip, 0 to 1, with `ridges` over it;
 * `wander` moves those aside a little.
 */
export function riseAt(o: Pick<OffroadSettings, 'offroadTop' | 'offroadHump'>, t: number, turn: number, apart: number, q: number, ridges: number, wander: number) {
  const x = (t - LEAD) / (1 - 2 * LEAD);
  if (x <= 0 || x >= 1) return 0;
  const top = max(0.2, min(0.8, o.offroadTop / 100 + (turn ? -1 : 1) * apart * 0.13)), hump = o.offroadHump / 100, up = x < top;
  // The way up is the longer it is, the more hollow; the way down has a shoulder.
  const main = smooth(up ? x / top : (1 - x) / (1 - top)) ** (up ? 1.45 : 1.2), first = top * 0.42, last = top + (1 - top) * 0.62;
  // On a short side it is lower, or it would be a step.
  const low = hump * max(min(1, top * 2) * bump((x - first) / (top * 0.4)), 0.7 * min(1, (1 - top) * 2) * bump((x - last) / ((1 - top) * 0.36)));
  const h = min(1, higher(main, low));
  if (!ridges) return h;
  // Ridges run along the piece: a sharp edge between two hollow sides.
  const crest = 1 - abs(sin(PI * ((q + wander) * ridges + 0.5)));
  return h * (0.74 + 0.26 * crest);
}
/** A narrow strip has fewer ridges than the one in the middle. */
export const ridgesOn = (ridges: number, wide: number, widest: number) => (ridges ? max(1, round((ridges * wide) / max(1, widest))) : 0);
