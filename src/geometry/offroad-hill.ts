// Hills: the road rises together with its slot and braid. Contract; see offroad.ts.
import { isHill, offroadSettings, type OffroadInput } from './offroad.ts';

/** How far the road surface is lifted at d along a piece of this length, mm. Not a hill: 0. */
export function hillAt(p: OffroadInput, length: number, d: number): number {
  if (!isHill(p)) return 0;
  const o = offroadSettings(p), t = Math.max(0, Math.min(1, d / length));
  if (o.offroadHillPart === 'up') return o.offroadHill * (0.5 - 0.5 * Math.cos(Math.PI * t));
  if (o.offroadHillPart === 'down') return o.offroadHill * (0.5 + 0.5 * Math.cos(Math.PI * t));
  return o.offroadHill * Math.sin(Math.PI * t) ** 2;
}
