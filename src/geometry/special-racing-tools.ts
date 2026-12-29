import { attachBraidFeeds } from './braid-feeds.ts';
import type { BraidFeedPiece, FeedLane } from './braid-feeds.ts';
import type { SolidWorkshop, WorkPart } from './solids.ts';
import type { CrossSection } from '../types.ts';

/** A hairpin: its road seams, braids and the insulated crossing. */
export interface HairpinPiece extends BraidFeedPiece {
  segments: number;
  special: { isolation: number; crossingAt: number };
}
/** A hairpin's path: its lanes measured, and the insulated stretches of each lane (from, to). */
export interface HairpinPath {
  protectedStations: [number, number][];
  measuredLanes: FeedLane[];
  sites: [number, number][][];
  /** Where the lanes cross: twice on a hairpin, once on the other crossovers. */
  crossings: number[];
}

export function insulatedHairpinShelves(work: SolidWorkshop, p: HairpinPiece, path: HairpinPath, tools: CrossSection[][]) {
  for (const [a, b] of path.protectedStations) {
    for (let i = 1; i < p.segments; i++) {
      if (i / p.segments >= a && i / p.segments <= b)
        throw Error(
          'Road seam ' +
            i +
            ' passes through the crossing of the lanes or its braid terminals. Choose a different road segment count, move the crossing, or use Fit to plate.',
        );
    }
  }
  if (!p.braidWidth) return;
  tools.forEach((entry, i) => {
    const lane = path.measuredLanes[i];
    // Larger than the cut shelf. The first and last cross-sections give all
    // four braid ends a square shoulder following the actual slot tangent.
    const half = p.slotWidth / 2 + p.braidGap + p.braidWidth + 1;
    const masks = path.sites[i].map(([a, b]) => {
      const ts = [a, ...lane.ts.filter((t) => t > a && t < b), b];
      return work.section([
        [
          ...ts.map((t) => lane.atOffset(t, -half)),
          ...ts.reverse().map((t) => lane.atOffset(t, half)),
        ],
      ]);
    });
    entry[2] = work.own(
      entry[2].subtract(work.own(work.wasm.CrossSection.union(masks))),
    );
  });
  const first = work.own(tools[0][2].offset(p.special.isolation / 2));
  const second = work.own(tools[1][2].offset(p.special.isolation / 2));
  if (work.own(first.intersect(second)).area() > 0.0001)
    throw Error(
      'The insulated braid ends are too close together. Increase lane spacing or steepen the crossing.',
    );
}

export function hairpinWireProfile(p: Pick<HairpinPiece, 'height' | 'slotDepth' | 'braidWidth'>) {
  const deep = Math.min(3, p.height - p.slotDepth - 0.45);
  const shallow = deep / 2,
    width = Math.min(2.4, p.braidWidth * 0.8);
  const maxDiameter =
    Math.floor(10 * Math.min(shallow - 0.12, width - 0.15)) / 10;
  return { deep, shallow, width, maxDiameter };
}

export function hairpinFeeds(work: SolidWorkshop, p: HairpinPiece, path: HairpinPath, roads: WorkPart[]) {
  if (!p.braidWidth) return;
  const wires = hairpinWireProfile(p);
  if (wires.maxDiameter < 0.3)
    throw Error(
      'The crossing needs room under the guide floor for two insulated jumper wires. Increase track height or braid width, or reduce guide depth.',
    );
  path.measuredLanes.forEach((lane, i) => {
    const feedLength = p.braidFeedLength;
    const half = feedLength / (2 * lane.total);
    if (
      p.braidFeedSide !== 'none' &&
      (!p.braidFeedLane || p.braidFeedLane === i + 1) &&
      p.braidFeedStations.some((t) =>
        path.sites[i].some(([a, b]) => t + half >= a && t - half <= b),
      )
    )
      throw Error(
        'A manual braid pass-through falls in the insulated crossing. Move it along the powered part of the lane.',
      );
    const braidFeedStations = path.sites[i].flatMap(([a, b]) => [
      a - half,
      b + half,
    ]);
    attachBraidFeeds(
      work,
      { ...p, braidFeedSide: 'both', braidFeedLane: 0, braidFeedStations },
      roads,
      [lane],
    );
    // Seat lane 1 deep and lane 2 shallow. At a crossing their insulated
    // wires stack within the road envelope. The slot floor retains a roof.
    path.sites[i].forEach(([a, b], j) => {
      const start = a - half,
        finish = b + half;
      const stations = [
        start,
        ...lane.ts.filter((t) => t > start && t < finish),
        finish,
      ];
      const crossing = path.crossings[j];
      const road = roads[Math.min(p.segments - 1, Math.floor(crossing * p.segments))];
      for (const sign of [-1, 1]) {
        const mid = sign * (p.slotWidth / 2 + p.braidGap + p.braidWidth / 2);
        const boundary = (d: number) => stations.map((t) => lane.atOffset(t, mid + d));
        const trench = work.section([
          [
            ...boundary(-wires.width / 2),
            ...boundary(wires.width / 2).reverse(),
          ],
        ]);
        if (work.own(trench.subtract(road.section)).area() > 0.00001)
          throw Error(
            'A wire channel of the crossing reaches a road seam. Move the crossing or choose a different road segment count.',
          );
        road.cuts.push(
          work.prism(trench, -1, i === 0 ? wires.deep : wires.shallow),
        );
      }
    });
  });
}
