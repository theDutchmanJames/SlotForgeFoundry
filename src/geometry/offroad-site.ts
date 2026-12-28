// The road of a plain straight or corner as the off-road ground reads it.
import { laneOffsetAt } from '../lane-adjustment.ts';
import type { Vec2 } from '../types.ts';
import type { OffroadSite } from './offroad-surface.ts';

/** What of a piece says where its road and its slots are. */
export interface OffroadRoad {
  kind: string;
  length: number;
  radius: number;
  angle: number;
  width: number;
  lanes: number;
  laneSpacing: number;
  slotWidth: number;
  braidWidth: number;
  braidGap: number;
}
export function offroadSite(p: OffroadRoad): OffroadSite {
  const curve = p.kind === 'curve', length = curve ? (p.radius * p.angle * Math.PI) / 180 : p.length;
  return {
    length,
    half: p.width / 2,
    radius: curve ? p.radius : 0,
    lanes: (s) => Array.from({ length: p.lanes }, (_, i) => laneOffsetAt(p as Parameters<typeof laneOffsetAt>[0], i, Math.max(0, Math.min(1, s / length + 0.5)))),
    gutter: p.slotWidth / 2 + (p.braidWidth > 0 ? p.braidGap + p.braidWidth : 0),
  };
}
/** A place on the ground (along the road, across it) on the drawing of the piece. */
export function offroadPoint(site: OffroadSite, s: number, v: number): Vec2 {
  if (!site.radius) return [s, v];
  const a = s / site.radius;
  return [(site.radius + v) * Math.sin(a), (site.radius + v) * Math.cos(a) - site.radius];
}
/** And back: how far along the road from its middle, and across it. */
export function offroadPlace(site: OffroadSite, x: number, y: number): Vec2 {
  if (!site.radius) return [x, y];
  return [Math.atan2(x, y + site.radius) * site.radius, Math.hypot(x, y + site.radius) - site.radius];
}
