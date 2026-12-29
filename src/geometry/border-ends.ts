import { borderWidth } from './border-profile.ts';
import { interpolateStation } from './braid-feeds.ts';
import type { BorderProfile } from './border-profile.ts';
import type { BorderSide } from './placements.ts';
import type { Vec2 } from '../types.ts';

/** How one end of a border is finished: its shape, short or long, and where its tip is (0 to 1). */
export interface BorderEnd {
  shape: string;
  length: string;
  at: number;
}
/** The finished ends of one border. */
export interface BorderEnds {
  start?: BorderEnd;
  finish?: BorderEnd;
}
/** What a border's end finish reads of its piece. */
export interface BorderEndSettings extends BorderProfile {
  borderEnds?: Partial<Record<BorderSide, BorderEnds>> | null;
  kind: string;
  width: number;
  length: number;
  radius: number;
  angle: number;
  borderSegments: number;
  whiteLineBorder: string;
  whiteLineRoad: string;
  whiteLineWidth: number;
}
/** A road's drawing path as the border ends read it. */
export interface BorderEndPath {
  stations: number[];
  point(t: number, offset: number): Vec2;
  edgeLength?: (sign: number) => number;
}
/** An end being shaped: its finish, which way it runs and how far, in stations and mm. */
type Tip = Omit<BorderEnd, 'length'> & { dir: number; span: number; heel: number; length: number };

export const borderEndShapes = ['rounded', 'tapered', 's-curve', 'square'];
const sideName = (side: string) =>
  side === 'outer' ? 'Outside border' : 'Inside border';

// any: saved border ends, checked here
export function validateBorderEnds(ends: any) {
  if (ends === undefined) return;
  const record = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v);
  if (
    !record(ends) ||
    Object.keys(ends).some((s) => !['inner', 'outer'].includes(s))
  )
    throw Error('Choose an inside or outside border for the end finish.');
  for (const [side, options] of Object.entries<any>(ends)) {
    if (
      !record(options) ||
      Object.keys(options).some((k) => !['start', 'finish'].includes(k))
    )
      throw Error(sideName(side) + ' needs a start or finish end.');
    for (const [name, end] of Object.entries<any>(options)) {
      if (
        !record(end) ||
        !borderEndShapes.includes(end.shape) ||
        !['short', 'long'].includes(end.length) ||
        !Number.isFinite(end.at) ||
        end.at < 0 ||
        end.at > 1
      )
        throw Error(
          sideName(side) +
            ' ' +
            name +
            ' needs a finish shape, a length and a tip between 0% and 100%.',
        );
    }
    if ((options.start?.at ?? 0) >= (options.finish?.at ?? 1))
      throw Error(
        sideName(side) + ' start tip must come before its finish tip.',
      );
  }
}

// All stations stay in road coordinates, including the seams of a shortened
// border. This keeps its side hardware attached to the correct road segment.
export function borderEndProfile<P extends BorderEndPath>(
  path: P,
  p: BorderEndSettings,
  side: BorderSide,
  baseWidth: (p: BorderEndSettings, t: number, side: BorderSide) => number = borderWidth,
) {
  const ends = p.borderEnds?.[side];
  const start = ends?.start?.at ?? 0,
    finish = ends?.finish?.at ?? 1;
  const width = (t: number) => baseWidth(p, t, side);
  if (!ends?.start && !ends?.finish)
    return { start, finish, stations: path.stations, path, widthAt: width };
  const sign = side === 'outer' ? 1 : -1,
    edge = (sign * p.width) / 2;
  const edgeLength =
    path.edgeLength?.(sign) ??
    (p.kind === 'straight'
      ? p.length
      : ((p.radius + edge) * p.angle * Math.PI) / 180);
  const tips: Tip[] = [];
  const breaks = new Set([start, finish]);
  for (const [name, dir] of [
    ['start', 1],
    ['finish', -1],
  ] as const) {
    const end = ends![name]; // the return above leaves a piece with ends
    if (!end) continue;
    const w = width(end.at);
    if (!(w > 0))
      throw Error(
        sideName(side) +
          ' ' +
          name +
          ' needs a positive border width for the selected finish.',
      );
    // Cut square, a border stops at its full width: there is no tip to shape.
    if (end.shape === 'square') continue;
    const length = w * (end.length === 'long' ? 2 : 1);
    const span = length / edgeLength,
      heel = end.at + dir * span;
    tips.push({ ...end, dir, span, heel, length });
    breaks.add(heel);
    // Angular samples keep the nearly vertical end of a rounded nose smooth.
    const steps = Math.max(
      12,
      Math.ceil(Math.PI / (4 * Math.acos(1 - 0.025 / Math.max(1, length)))),
    );
    for (let i = 1; i < steps; i++) {
      const u = 1 - Math.cos(((i / steps) * Math.PI) / 2);
      breaks.add(end.at + dir * span * u);
    }
  }
  const heelStart = tips.find((e) => e.dir === 1)?.heel ?? start;
  const heelEnd = tips.find((e) => e.dir === -1)?.heel ?? finish;
  if (heelStart > heelEnd - 1e-9)
    throw Error(
      sideName(side) +
        ' has too little length for the selected finish. Move the tips farther apart or choose Short.',
    );
  const widthAt = (t: number) => {
    if (t < start || t > finish) return 0;
    const full = width(t);
    for (const end of tips) {
      const u = ((t - end.at) * end.dir) / end.span;
      if (u >= 1) continue;
      if (u <= 0) return 0;
      const round = (x: number) => Math.sqrt(x * (2 - x));
      if (end.shape === 'rounded') return full * round(u);
      const r = Math.min(1.5, full * 0.25, end.length * 0.25);
      const nose = r / end.length;
      if (u < nose) return r * round(u / nose);
      const x = (u - nose) / (1 - nose);
      const fraction = end.shape === 's-curve' ? x * x * (3 - 2 * x) : x;
      return r + (full - r) * fraction;
    }
    return full;
  };
  const seams = Array.from({ length: p.borderSegments + 1 }, (_, i) =>
    i === p.borderSegments
      ? finish
      : start + ((finish - start) * i) / p.borderSegments,
  );
  const stations = [
    ...new Set([
      ...breaks,
      ...seams,
      ...path.stations.filter((t) => t >= start && t <= finish),
    ]),
  ].sort((a, b) => a - b);
  // Sample where the outer paint band reaches the free edge. The rest of a
  // shared line transfers to the road from this point to the end of the tip.
  const paintsSide = (setting: string) => setting === side || setting === 'both';
  if (paintsSide(p.whiteLineBorder)) {
    const target = p.whiteLineWidth / (paintsSide(p.whiteLineRoad) ? 2 : 1);
    const extra = [];
    for (let i = 1; i < stations.length; i++) {
      let a = stations[i - 1],
        b = stations[i];
      const below = widthAt(a) < target;
      const endBelow = widthAt(b) < target;
      if (below === endBelow) continue;
      for (let k = 0; k < 28; k++) {
        const mid = (a + b) / 2;
        const midBelow = widthAt(mid) < target;
        if (midBelow === below) a = mid;
        else b = mid;
      }
      if (b - stations[i - 1] > 1e-9 && stations[i] - a > 1e-9)
        extra.push((a + b) / 2);
    }
    stations.push(...extra);
    stations.sort((a, b) => a - b);
  }
  const original = new Set(path.stations);
  const shaped = {
    ...path,
    stations,
    borderSeams: seams,
    borderStock: [heelStart, heelEnd],
    borderTipStart: Boolean(ends!.start),
    borderTipFinish: Boolean(ends!.finish),
    point(t: number, d: number) {
      // The road shoulder must follow the existing mesh chord when a new
      // border station subdivides it.
      return original.has(t)
        ? path.point(t, d)
        : interpolateStation(path.stations, t, (i) =>
            path.point(path.stations[i], d),
          );
    },
  };
  return { start, finish, stations, path: shaped, widthAt };
}

export const borderSeam = (path: { borderSeams?: number[] }, p: { borderSegments: number }, i: number) =>
  path.borderSeams?.[i] ?? i / p.borderSegments;

export function insideBorderStock(
  path: { borderStock?: number[] | null },
  t: number,
  edgeLength: number,
  before: number,
  after: number,
) {
  if (!path.borderStock) return true;
  const [start, finish] = path.borderStock;
  return (
    (t - start) * edgeLength >= before - 1e-7 &&
    (finish - t) * edgeLength >= after - 1e-7
  );
}
