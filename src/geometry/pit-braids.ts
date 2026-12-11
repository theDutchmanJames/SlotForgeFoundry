import { pitLayout, pitOpen } from './special-junction-paths.ts';
import { measuredLane } from './import-track.ts';
import { pitDriveLayout } from './pit-drive.ts';
import { interpolateStation } from './braid-feeds.ts';
import type { FeedLane } from './braid-feeds.ts';
import type { JunctionPiece } from './special-junction-paths.ts';
import type { SolidWorkshop, WorkPart } from './solids.ts';
import type { Ring, Vec2 } from '../types.ts';

/** A lane measured along its length, as measuredLane() gives it. */
export type MeasuredLane = FeedLane & { at(t: number): Vec2 };
/** What of a piece's settings the pit braids read. */
export interface PitBraidSettings {
  length: number;
  width: number;
  lanes: number;
  height: number;
  deck: number;
  wall: number;
  hollow: boolean;
  slotWidth: number;
  slotDepth: number;
  braidWidth: number;
  braidGap: number;
  braidDepth: number;
  // any: a piece's special settings, from saved data.
  special: any;
}
/** A hole or a slot through the road for a braid contact. */
export interface BraidOpening {
  kind: string;
  outline: Ring;
  length?: number;
}
/** A wire under the road from an island strip to the outside strip of the same polarity. */
export interface Jumper {
  driver: number;
  side: string;
  from: Vec2;
  to: Vec2;
  viaRadius: number;
  openings: BraidOpening[];
  tailPocket?: Ring;
  wireWidth: number;
  wireDepth: number;
}
/** One braid strip: see makeRail. */
export type Rail = ReturnType<typeof makeRail>;
/** The braid strips and jumpers of a pit lane. */
export interface PitBraidLayout {
  conductors: Rail[];
  jumpers: Jumper[];
  protectedEndX: number;
  driveSpan?: { min: number; max: number };
}

export const PIT_CONTACT_DEFAULTS = Object.freeze({ pitContactMode: 'wire', pitContactLength: 1.2 });

// Where the braid strips on a flipper's island start after its toe, and end
// before its slots join again: braidStart and braidEnd, in mm. Left out, a
// strip goes as close as it fits; a distance nearer than that is refused.
export const BRAID_DISTANCE_LIMITS = Object.freeze([0, 2000]);
const BRAID_DISTANCE_NAMES = Object.freeze({ braidStart: 'Braid start after the flipper', braidEnd: 'Braid end before the slots join' });
/** A strip end's distance as set, or undefined to go as close as it fits. */
// any: a piece's special settings, from saved data; validateBraidDistances checks them.
export const braidDistance = (special: any, key: 'braidStart' | 'braidEnd'): number | undefined =>
  special?.[key] === undefined || special?.[key] === null ? undefined : special[key];
// any: a piece's special settings, from saved data.
export function validateBraidDistances(special: any) {
  for (const key of ['braidStart', 'braidEnd'] as const) {
    const value = braidDistance(special, key);
    if (value === undefined) continue;
    const [min, max] = BRAID_DISTANCE_LIMITS;
    if (!(Number.isFinite(value) && value >= min && value <= max))
      throw Error(`${BRAID_DISTANCE_NAMES[key]} must be between ${min} and ${max} mm, or empty to go as close as it fits.`);
  }
}
/**
 * The distance a strip end is placed at: the user's (special[key]), or the
 * closest it fits (closest) when that is not set. A user's distance nearer
 * than that is refused.
 */
// any: a piece's special settings, from saved data.
export function braidEndDistance(special: any, key: 'braidStart' | 'braidEnd', closest: number) {
  const wanted = braidDistance(special, key);
  if (wanted === undefined) return closest;
  if (wanted < closest - 0.05)
    throw Error(`${BRAID_DISTANCE_NAMES[key]} must be at least ${Math.ceil(closest)} mm on this piece, or empty to go as close as it fits.`);
  return wanted;
}
// Folded braid tails need a printable guide wall beside the full-width opening.
export function pitBraidLandingShift(p: Pick<PitBraidSettings, 'braidWidth' | 'braidGap' | 'special'>) {
  return p.braidWidth > 0 && p.special.pitContactMode === 'braid' ? Math.max(0, 0.8 - p.braidGap) : 0;
}

// any: a piece's special settings, from saved data; checked here.
export function validatePitContacts(s: any) {
  if (s.pitContactMode !== undefined && !['wire', 'braid'].includes(s.pitContactMode))
    throw Error('Choose round wire holes or braid pass-throughs for the pit contacts.');
  if (s.pitContactMode === 'braid' && s.pitContactLength !== undefined &&
      !(Number.isFinite(s.pitContactLength) && s.pitContactLength >= 0.3 && s.pitContactLength <= 50))
    throw Error('Set the pit braid opening length between 0.3 and 50 mm.');
}

export function wireOpening(xy: Vec2, radius: number) {
  return { kind: 'hole', outline: Array.from({length: 32}, (_, i): Vec2 => [
    xy[0] + radius * Math.cos(2 * Math.PI * i / 32),
    xy[1] + radius * Math.sin(2 * Math.PI * i / 32),
  ]) };
}

// Sample the exact mitered offsets used for the physical shelves. The two
// outside conductors bound a fork. Its inside island needs separate L and R
// pickup surfaces fed from below, as four continuous paired strips on top
// would cross one another and run over the open branch slot.
export function xStation(line: Pick<FeedLane, 'atOffset'>, offset: number, x: number) {
  let lo = 0,
    hi = 1;
  for (let n = 0; n < 35; n++) {
    const t = (lo + hi) / 2;
    if (line.atOffset(t, offset)[0] < x) lo = t;
    else hi = t;
  }
  return (lo + hi) / 2;
}
export function makeRail(p: Pick<PitBraidSettings, 'slotWidth' | 'braidGap' | 'braidWidth'>, line: MeasuredLane, driver: number, sign: number, route: string, from = 0, to = 1) {
  const near = p.slotWidth / 2 + p.braidGap,
    far = near + p.braidWidth;
  const mid = (sign * (near + far)) / 2;
  const ts = [from, ...line.ts.filter((t) => t > from && t < to), to];
  const edge = (d: number) => ts.map((t) => line.atOffset(t, d));
  const centre = edge(mid),
    nearEdge = edge(sign * near),
    farEdge = edge(sign * far);
  return {
    driver,
    side: sign > 0 ? 'L' : 'R',
    route,
    points: centre,
    polygon: [...nearEdge, ...farEdge.slice().reverse()],
    turnoutCover: [...edge(0), ...farEdge.slice().reverse()],
    line,
    mid,
    from,
    to,
  };
}

// At each end the braid folds through its own recess and back under the
// same island. Measure the slit length on the braid, including at a bend.
// A pit island is cut at both ends. A turnout's island strip starts at the
// split and runs on to the end of the piece: startOnly folds its first end only.
export function slottedIsland(p: Pick<PitBraidSettings, 'braidWidth'>, rail: Rail, sign: number, slitLength: number, shift: number, { startOnly = false, tooShort }: { startOnly?: boolean; tooShort?: string } = {}) {
  const { line, from, to, mid } = rail;
  const knots = [from, ...line.ts.filter(t => t > from && t < to), to];
  const endLine = measuredLane(knots.map(t => line.atOffset(t, mid + sign * shift)));
  const length = endLine.total;
  const tail = Math.max(4, p.braidWidth + 1);
  const landing = slitLength + tail;
  const lead = shift > 0 ? Math.max(5, shift * 8) : 0;
  if (length < (startOnly ? 1 : 2) * (landing + lead) + 1)
    throw Error(tooShort ?? 'The pit island is too short for its braid pass-throughs and folded tails. Shorten the pit opening length or lengthen the pit.');
  // Move away from the slot only where a full-width aperture would break
  // its vertical wall. Blend back to the original rail with level tangents.
  const stations = new Set(endLine.ts.map(t => t * length));
  for (const d of [slitLength, landing]) {
    stations.add(d);
    if (!startOnly) stations.add(length - d);
  }
  if (lead) for (let i = 1; i <= 6; i++) {
    stations.add(landing + lead * i / 6);
    if (!startOnly) stations.add(length - landing - lead * i / 6);
  }
  const ordered = [...stations].sort((a, b) => a - b);
  function point(d: number, side: number, guide = false) {
    const fromEnd = startOnly ? d : Math.min(d, length - d);
    const u = lead ? Math.max(0, Math.min(1, (fromEnd - landing) / lead)) : 1;
    const offset = guide ? 0 : mid + sign * (shift * (1 - u * u * (3 - 2 * u)) + side);
    return interpolateStation(endLine.ts, d / length, i => line.atOffset(knots[i], offset));
  }
  const half = p.braidWidth / 2;
  function band(a: number, b: number, halfWidth: number) {
    const ds = [a, ...ordered.filter(d => d > a && d < b), b];
    return [...ds.map(d => point(d, -halfWidth)), ...ds.reverse().map(d => point(d, halfWidth))];
  }
  const ends = [[0, slitLength, landing], [length, length - slitLength, length - landing]]
    .slice(0, startOnly ? 1 : 2);
  rail.points = ordered.map(d => point(d, 0));
  rail.polygon = band(0, length, half);
  rail.turnoutCover = [...ordered.map(d => point(d, 0, true)), ...ordered.map(d => point(d, half)).reverse()];
  return ends.map(([tip, fold, tailEnd]) => ({
    xy: point((tip + fold) / 2, 0),
    opening: { kind: 'slot', length: slitLength, outline: band(Math.min(tip, fold), Math.max(tip, fold), half) },
    tailPocket: band(Math.min(tip, tailEnd), Math.max(tip, tailEnd), half + 0.15),
  }));
}

export function pitBraidLayout(p: PitBraidSettings & JunctionPiece, geometry = pitLayout(p)) {
  const conductors: Rail[] = [], jumpers: Jumper[] = [];
  const result: PitBraidLayout = { conductors, jumpers, protectedEndX: -Infinity };
  const { lanePaths, branches, forks } = geometry;
  // A motor drives each flipper with a slider in its island. Print seams and
  // the island braids keep clear of it, with or without braid.
  const drives = p.special.motorMount
    ? forks.map((fork, i) => pitDriveLayout(p, fork, lanePaths[p.lanes + i] as Vec2[]))
    : [];
  if (drives.length)
    result.driveSpan = {
      min: Math.min(...drives.map((drive) => drive.start)),
      max: Math.max(...drives.map((drive) => drive.end)),
    };
  if (!p.braidWidth) return result;
  const port = p.length / 2 + 0.05;
  const lines = lanePaths.slice(0, p.lanes).map((points) =>
    measuredLane([
      [-port, points[0][1]],
      [port, points.at(-1)![1]],
    ]),
  );
  const outer = p.slotWidth / 2 + p.braidGap + p.braidWidth,
    mid = outer - p.braidWidth / 2;
  const viaRadius = Math.min(0.9, 0.24 * p.braidWidth),
    slotted = p.special.pitContactMode === 'braid',
    feedLength = slotted ? p.special.pitContactLength ?? PIT_CONTACT_DEFAULTS.pitContactLength : Math.max(1.2, 2 * (viaRadius + 0.4));
  const shift = pitBraidLandingShift(p);
  const wireWidth = Math.min(1.8, 0.75 * p.braidWidth);
  const wireDepth = Math.min(1.5, (p.height - p.slotDepth) * 0.55);
  for (let i = 0; i < lines.length; i++) {
    const main = lines[i],
      driver = i + 1;
    const forkIndex = branches.findIndex(
      (sign) => i === (sign > 0 ? p.lanes - 1 : 0),
    );
    if (forkIndex < 0) {
      for (const side of [-1, 1])
        conductors.push(makeRail(p, main, driver, side, 'main'));
      continue;
    }
    const sign = branches[forkIndex],
      fork = forks[forkIndex];
    const pts = lanePaths[p.lanes + forkIndex] as Vec2[],
      y = pts[0][1];
    // An open pit lane ends out at its offset, not back in its lane.
    const open = pitOpen(p.special);
    const pit = measuredLane([[-port, y], ...pts, [port, pts.at(-1)![1]]]);
    const mainOutside = makeRail(p, main, driver, -sign, 'main');
    const pitOutside = makeRail(p, pit, driver, sign, 'pit');
    conductors.push(mainOutside, pitOutside);
    // At the first feasible X the full-width facing conductors have at
    // least 1 mm between them. Allow extra room for their skew cut ends
    // and for the full sweep of the moving blade at its heel.
    let lo = pts[0][0],
      hi = 0;
    for (let n = 0; n < 30; n++) {
      const x = (lo + hi) / 2;
      const landingEdge = outer + shift;
      const t = xStation(pit, -sign * landingEdge, x);
      const gap = sign * (pit.atOffset(t, -sign * landingEdge)[1] - y) - landingEdge;
      if (gap >= 1) hi = x;
      else lo = x;
    }
    const minX = Math.max(
      hi + p.braidWidth / 2 + 1,
      fork.guardEndX + 1 + p.braidWidth / 2,
    );
    // Stagger the jumper pairs so wires running across the underside do not
    // cross, even when a single shallow channel is all the guide floor allows.
    const stagger = feedLength + wireWidth + 1;
    // With a motor the two island strips start where the slider leaves
    // them room, and their entry contacts lie behind the motor. A folded
    // braid tail is its strip's own end, so that strip starts there too.
    const drive = drives[forkIndex];
    const behind = drive ? drive.end + wireWidth / 2 + 1 : -Infinity;
    let mainStart = Math.max(minX, drive?.mainStripStart ?? -Infinity),
      pitStart = Math.max(minX + stagger, drive?.stripStart ?? -Infinity);
    // The user can set both island strips further from the flipper's toe,
    // and from where the pit joins its lane again, as far out as the toe.
    const toe = fork.mainToe[0];
    const startAt = braidEndDistance(p.special, 'braidStart', Math.max(mainStart, pitStart) - toe);
    if (braidDistance(p.special, 'braidStart') !== undefined) mainStart = pitStart = toe + startAt;
    const endAt = braidEndDistance(p.special, 'braidEnd', minX + stagger - toe);
    const ownEnd = braidDistance(p.special, 'braidEnd') !== undefined;
    const mainContact = Math.max(mainStart, behind),
      pitContact = Math.max(pitStart, mainContact + (drive ? stagger : 0));
    for (const [line, polarity, route, opposite, x, start, contactX] of [
      [main, sign, 'main island', pitOutside, minX, mainStart, mainContact],
      [pit, -sign, 'pit island', mainOutside, minX + stagger, pitStart, pitContact],
    ] as [MeasuredLane, number, string, Rail, number, number, number][]) {
      const centreOffset = polarity * mid;
      // An open pit lane's island strips run on out of the far end, into the
      // next pieces: they are fed only at the flipper end.
      const from = xStation(line, centreOffset, slotted ? contactX : start),
        to = open ? 1 : xStation(line, centreOffset, ownEnd ? -toe - endAt : -x);
      const half = feedLength / (2 * line.total);
      if (to - from <= 4 * half + 1 / line.total)
        throw Error(
          'The pit is too short for its insulated island conductors and terminals. Lengthen it or increase the pit offset.',
        );
      const island = makeRail(p, line, driver, polarity, route, from, to);
      conductors.push(island);
      const first = xStation(line, centreOffset, contactX) + half;
      if (first + 2 * half >= to - half)
        throw Error('The pit motor leaves too little room for both braid feeds. Lengthen the pit or reduce motor width or stroke.');
      const ends: { xy: Vec2; opening: BraidOpening; tailPocket?: Ring }[] = slotted ? slottedIsland(p, island, polarity, feedLength, shift, { startOnly: open }) :
        (open ? [first] : [first, to - half]).map(station => {
          const xy = line.atOffset(station, centreOffset);
          return { xy, opening: wireOpening(xy, viaRadius) };
        });
      for (const {xy, opening, tailPocket} of ends) {
        const padAt = xStation(opposite.line, opposite.mid, xy[0]);
        const via = opposite.line.atOffset(padAt, opposite.mid);
        jumpers.push({
          driver,
          side: island.side,
          from: xy,
          to: via,
          viaRadius,
          openings: [opening, wireOpening(via, viaRadius)],
          tailPocket,
          wireWidth,
          wireDepth,
        });
      }
      const terminalX = line.atOffset(first + half, centreOffset)[0];
      result.protectedEndX = Math.max(
        result.protectedEndX,
        terminalX + p.wall + outer + 1,
      );
      if (slotted)
        for (const { tailPocket } of ends)
          // A folded braid's ends all have a tail pocket.
          for (const [x] of tailPocket!)
            result.protectedEndX = Math.max(result.protectedEndX, -Math.abs(x) + p.wall + 1);
    }
  }
  return result;
}

export function pitBraidSections(work: SolidWorkshop, p: Pick<PitBraidSettings, 'braidGap' | 'special'>, layout: { conductors: Rail[] }) {
  if (!layout.conductors.length) return { recess: null, cover: null };
  const union = (outline: (rail: Rail) => Ring) => work.own(work.wasm.CrossSection.union(
    layout.conductors.map(rail => work.section([outline(rail)])),
  ));
  // The flipper swings beneath the fixed shoulder and braid. Cutting only
  // the braid polygon leaves a full-height land above that same pocket.
  const cover = union(rail => rail.turnoutCover);
  const recess = p.braidGap > 0 || p.special.pitContactMode === 'braid'
    ? union(rail => p.braidGap > 0 || rail.route.endsWith('island') ? rail.polygon : rail.turnoutCover)
    : cover;
  return { recess, cover };
}

export function cutPitBraidFeeds(work: SolidWorkshop, p: Pick<PitBraidSettings, 'height' | 'braidDepth' | 'hollow' | 'deck'>, roads: WorkPart[], layout: { jumpers: Jumper[] }) {
  const userFeeds = new Map(roads.map(road => [road, road.feedCuts.slice()]));
  for (const { from, to, openings, tailPocket, wireWidth, wireDepth } of layout.jumpers) {
    const x = to[0];
    const road = roads.find((part) => {
      const bounds = part.section.bounds();
      return x >= bounds.min[0] && x <= bounds.max[0];
    });
    for (const { outline } of openings) {
      const via = work.section([outline]);
      if (!road || work.own(via.subtract(road.section)).area() > 0.00001)
        throw Error('A pit contact falls on a print seam. Change the road segment count.');
      const cut = work.prism(via, -1, p.height + 1);
      if (road.feedCuts.some(other => work.and(cut, other).volume() > 0.001))
        throw Error('A pit contact overlaps another braid pass-through. Move the manual feed or shorten its opening.');
      road.feedCuts.push(cut);
      road.cuts.push(cut);
    }
    // Every jumper has openings, and the loop above throws when one has no road.
    if (tailPocket) {
      const seat = work.section([tailPocket]);
      if (work.own(seat.subtract(road!.section)).area() > 0.00001)
        throw Error('A folded pit braid reaches a road seam. Shorten the opening or use fewer segments.');
      const depth = Math.max(wireDepth, p.braidDepth + 0.2);
      if (depth + p.braidDepth + 0.6 > p.height)
        throw Error('The folded pit braid needs more room below its recess. Increase track height or reduce braid depth.');
      const tailCut = work.prism(seat, -1, depth);
      if (userFeeds.get(road!)!.some(cut => work.and(tailCut, cut).volume() > 0.001))
        throw Error('A manual braid feed enters the pit braid tail pocket. Move the manual feed away from the pit contact.');
      road!.cuts.push(tailCut);
      // Give the folded tail a backing surface at the same height on a
      // hollow print as on a solid one. All guide and pocket cuts still apply.
      if (p.hollow) {
        const backing = work.own(seat.offset(0.35, 'Round'));
        road!.additions.push(work.prism(backing, depth, p.height - p.deck / 2));
      }
    }
    const [y0, y1] = [from[1], to[1]].sort((a, b) => a - b);
    const h = wireWidth / 2;
    const trench = work.section([
      [
        [x - h, y0 - h],
        [x + h, y0 - h],
        [x + h, y1 + h],
        [x - h, y1 + h],
      ],
    ]);
    const wireCut = work.prism(trench, -1, wireDepth);
    if (tailPocket && userFeeds.get(road!)!.some(cut => work.and(wireCut, cut).volume() > 0.001))
      throw Error('A manual braid feed enters the pit jumper channel. Move the manual feed away from the pit contact.');
    road!.cuts.push(wireCut);
  }
}
