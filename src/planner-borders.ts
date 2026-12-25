// Borders in a layout: which side of the road they are on as the track runs,
// how wide they are where two pieces meet, and how a row of them stops.
//
// A piece knows an outside and an inside border. On a layout those change
// sides: a left-hand corner is a mirrored right-hand one, and a piece can be
// placed by either end. So a layout sets borders as left and right, seen
// along the track, and this file works out what each piece needs for that.
import { borderWidth } from './geometry/border-profile.ts';
import { isTurnout } from './planner-model.ts';
import type { BorderSide } from './geometry/placements.ts';
import type { Defs, LayoutNode, Network } from './planner-model.ts';
import type { TrackParams } from './track.ts';

export type RoadSide = 'left' | 'right';
/** The borders asked for on the chosen sections of a layout. */
export interface BorderWish {
  side: 'none' | RoadSide | 'both';
  /** At the ends of every piece, and all along a straight. */
  width: number;
  /** In the middle of a corner. */
  middle: number;
  /** How a border holds on to the road, and to the next border. */
  mount: string;
  joint: string;
  /** How a row of borders stops: cut square, or tapered into the road. */
  stop: 'square' | 'taper';
}
/** What a layout remembers of the borders it gave a piece, besides the piece's own settings. */
export type BorderMark = Pick<BorderWish, 'width' | 'middle' | 'stop'>;
/** The part of a piece's settings that describes its borders. */
export type BorderChange = Partial<TrackParams>;

export const BORDER_WISH: Readonly<BorderWish> = Object.freeze({
  side: 'none',
  width: 22,
  middle: 22,
  mount: 'none',
  joint: 'none',
  stop: 'taper',
});
export const ROAD_SIDES = [
  ['none', 'None'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['both', 'Both sides'],
] as const;
export const BORDER_STOPS = [
  ['taper', 'Taper into the road'],
  ['square', 'Cut square'],
] as const;
// The settings a layout keeps for a section whose borders it has set.
const BORDER_KEYS = [
  'borderSide', 'borderEntry', 'borderExit', 'borderApex', 'apexPosition',
  'innerApexWidth', 'outerApexWidth', 'innerApexPosition', 'outerApexPosition',
  'borderMount', 'borderJoint', 'borderEnds',
] as const;

export function checkBorderWish(wish: BorderWish) {
  if (wish.side === 'none') return wish;
  for (const [value, name] of [
    [wish.width, 'Border width'],
    [wish.middle, 'Width in the middle of corners'],
  ] as const)
    if (!Number.isFinite(value) || value < 1 || value > 500)
      throw Error(name + ' must be between 1 and 500 mm.');
  return wish;
}

/**
 * Which way every section is travelled, 1 from its end A to its end B and -1
 * the other way, going along the track from one section. A run that is not
 * joined to it goes by its own first section.
 */
export function travelOf(net: Pick<Network, 'ends' | 'joints'>, nodes: Pick<LayoutNode, 'id'>[], from?: string) {
  const ways = new Map<string, 1 | -1>(),
    ends = new Map<string, Network['ends']>();
  for (const e of net.ends) {
    const own = ends.get(e.id);
    if (own) own.push(e);
    else ends.set(e.id, [e]);
  }
  const start = nodes.find((n) => n.id === from);
  for (const first of start ? [start, ...nodes] : nodes) {
    if (ways.has(first.id)) continue;
    ways.set(first.id, 1);
    const queue = [first.id];
    for (let id = queue.shift(); id !== undefined; id = queue.shift())
      for (const e of ends.get(id) ?? []) {
        const mate = net.joints.get(e.key);
        if (!mate || ways.has(mate.id)) continue;
        // Out of one piece and into the next is the same way.
        ways.set(mate.id, (ways.get(id)! * (e.out === mate.out ? -1 : 1)) as 1 | -1);
        queue.push(mate.id);
      }
  }
  return ways;
}
const other = (side: RoadSide): RoadSide => (side === 'left' ? 'right' : 'left');
/** Where the outside border of a placed section is, seen along the track. */
const outside = (flip: boolean, way: number): RoadSide => (flip !== (way < 0) ? 'right' : 'left');
export const roadSideOf = (side: BorderSide, flip: boolean, way: number) =>
  side === 'outer' ? outside(flip, way) : other(outside(flip, way));
export const pieceSideOf = (side: RoadSide, flip: boolean, way: number): BorderSide =>
  side === outside(flip, way) ? 'outer' : 'inner';
const isCorner = (p: TrackParams) => p.kind === 'curve' && !p.special;
const pieceSides = (setting: string | undefined): BorderSide[] =>
  setting === 'both' ? ['outer', 'inner'] : setting === 'outer' || setting === 'inner' ? [setting] : [];

/** The sides of a piece a border fits on: a turnout has none, and an R0 Crossover is filled inside its turn. */
export const borderSidesFor = (params: TrackParams): BorderSide[] =>
  isTurnout(params) ? [] : params.special?.type === 'r0Crossover' ? ['outer'] : ['outer', 'inner'];

/** The borders a placed section has now, as the Borders panel shows them. */
export function bordersOf(params: TrackParams, flip: boolean, way: number, mark?: BorderMark): BorderWish {
  const sides = pieceSides(params.borderSide);
  if (!sides.length) return { ...BORDER_WISH };
  return {
    side: sides.length === 2 ? 'both' : roadSideOf(sides[0], flip, way),
    width: mark?.width ?? params.borderEntry,
    middle: mark?.middle ?? (params.kind === 'curve' && !params.special ? borderWidth(params, 0.5, sides[0]) : params.borderEntry),
    mount: params.borderMount ?? 'none',
    joint: params.borderJoint ?? 'none',
    stop: mark?.stop ?? 'taper',
  };
}

// The sections of one placed piece lie at the same place and have the same
// shape. Its borders run on through its own cuts.
const pieceKey = (n: LayoutNode, defs: Defs) => {
  const def = defs.get(n.source)!,
    p = def.track.params;
  return JSON.stringify([n.pose, def.sections.length, p.kind, p.length, p.radius, p.angle, p.special?.type]);
};
// How long the tapered end of a border may be on this piece: twice the
// border's width, once if there is little room, or no taper at all.
function taperLength(p: TrackParams, side: BorderSide, width: number, tips: number) {
  const edge = p.kind === 'curve'
    ? ((p.radius + ((side === 'outer' ? 1 : -1) * p.width) / 2) * p.angle * Math.PI) / 180
    : p.length;
  // Within one print segment: a cut through a taper leaves a thin loose tip.
  const room = 0.9 * (p.segments > 1 ? edge / p.segments : edge / tips);
  return 2 * width <= room ? 'long' : width <= room ? 'short' : null;
}

/**
 * The border settings of every section that changes when the chosen sections
 * get these borders. Sections beside them that the layout gave borders before
 * follow: their taper goes when the row now runs on, and comes when it stops.
 * keep: sections that cannot take the borders, and stay as they are.
 */
export function planBorders(
  { nodes, defs, net, chosen, from, wish, markOf, keep = new Set() }: {
    nodes: LayoutNode[];
    defs: Defs;
    net: Pick<Network, 'ends' | 'joints'>;
    chosen: Set<string>;
    from?: string;
    wish: BorderWish;
    /** What the layout remembers of the borders it gave a section; undefined when it gave none. */
    markOf: (n: LayoutNode) => BorderMark | undefined;
    keep?: Set<string>;
  },
) {
  const ways = travelOf(net, nodes, from),
    byId = new Map(nodes.map((n) => [n.id, n])),
    paramsOf = (n: LayoutNode) => defs.get(n.source)!.track.params;
  const taken = new Set(
    nodes.filter((n) => chosen.has(n.id) && !keep.has(n.id) && borderSidesFor(paramsOf(n)).length).map((n) => n.id),
  );
  const wished: RoadSide[] = wish.side === 'both' ? ['left', 'right'] : wish.side === 'none' ? [] : [wish.side];
  const wishedFor = (n: LayoutNode) =>
    wished.filter((side) => borderSidesFor(paramsOf(n)).includes(pieceSideOf(side, n.pose.flip, ways.get(n.id)!)));
  const sidesOf = (n: LayoutNode) =>
    taken.has(n.id)
      ? wishedFor(n)
      : pieceSides(paramsOf(n).borderSide).map((s) => roadSideOf(s, n.pose.flip, ways.get(n.id)!));
  const ends = new Map(net.ends.map((e) => [e.key, e]));
  // The section joined to a section's end A or B, with the end that meets it.
  const beyond = (n: LayoutNode, last: boolean) => {
    const own = [...ends.values()].find((e) => e.id === n.id && e.out === last && !e.branch);
    const mate = own && net.joints.get(own.key);
    return mate && { node: byId.get(mate.id)!, end: mate };
  };
  // How wide a border that stays as it is comes to a joint.
  const widthAt = (n: LayoutNode, last: boolean, side: RoadSide) => {
    const p = paramsOf(n),
      count = defs.get(n.source)!.sections.length;
    return borderWidth(p, (n.index + (last ? 1 : 0)) / count, pieceSideOf(side, n.pose.flip, ways.get(n.id)!));
  };
  const stops = (n: LayoutNode, last: boolean, side: RoadSide) => {
    // Two roads cross in a diamond: it has no single way out to taper at.
    if (defs.get(n.source)!.sections[n.index].ports.length > 2) return false;
    const next = beyond(n, last);
    // An open end of the track is where the next piece goes: no taper there.
    return Boolean(next && !sidesOf(next.node).includes(side));
  };
  const tip = (p: TrackParams, side: BorderSide, last: boolean, width: number, tips: number) => {
    const length = taperLength(p, side, width, tips);
    return length && { shape: 'tapered', length, at: last ? 1 : 0 };
  };
  const pieces = new Map<string, LayoutNode[]>();
  for (const n of nodes) {
    if (!taken.has(n.id)) continue;
    const key = pieceKey(n, defs);
    if (pieces.has(key)) pieces.get(key)!.push(n);
    else pieces.set(key, [n]);
  }
  const changes = new Map<string, BorderChange>();
  for (const members of pieces.values()) {
    const [n] = members,
      p = paramsOf(n),
      count = defs.get(n.source)!.sections.length,
      way = ways.get(n.id)!;
    const sides = wishedFor(n).map((road) => ({ road, side: pieceSideOf(road, n.pose.flip, way) }));
    const change: Record<string, unknown> = Object.fromEntries(BORDER_KEYS.map((key) => [key, undefined]));
    if (!sides.length) {
      Object.assign(change, { borderSide: 'none', borderEntry: p.borderEntry, borderExit: p.borderExit, borderApex: p.borderApex, borderMount: p.borderMount, borderJoint: p.borderJoint });
      for (const m of members) changes.set(m.id, change as BorderChange);
      continue;
    }
    const first = members.find((m) => m.index === 0),
      final = members.find((m) => m.index === count - 1);
    // A border that stays as it is beside the chosen ones sets the width
    // where they meet. Both borders of a piece share that width.
    const meet = (at: LayoutNode | undefined, last: boolean) => {
      const next = at && beyond(at, last);
      if (!next) return wish.width;
      // Corners that turn the same way are one bend: the border stays wide
      // from the first to the last instead of narrowing at every joint.
      if (taken.has(next.node.id))
        return isCorner(p) && isCorner(paramsOf(next.node)) &&
          outside(n.pose.flip, way) === outside(next.node.pose.flip, ways.get(next.node.id)!)
          ? wish.middle
          : wish.width;
      const shared = wishedFor(at!).find((side) => sidesOf(next.node).includes(side));
      const width = shared ? widthAt(next.node, next.end.out, shared) : 0;
      return width > 0 ? width : wish.width;
    };
    const entry = meet(first, false),
      exit = meet(final, true);
    const tapers: Record<string, unknown> = {};
    if (wish.stop === 'taper')
      for (const { road, side } of sides) {
        const start = first && stops(first, false, road),
          finish = final && stops(final, true, road),
          tips = Number(Boolean(start)) + Number(Boolean(finish));
        const a = start && tip(p, side, false, entry, tips),
          b = finish && tip(p, side, true, exit, tips);
        if (a || b) tapers[side] = { ...(a && { start: a }), ...(b && { finish: b }) };
      }
    Object.assign(change, {
      borderSide: sides.length === 2 ? 'both' : sides[0].side,
      borderEntry: entry,
      borderExit: exit,
      borderApex: p.kind === 'curve' && !p.special ? wish.middle : wish.width,
      apexPosition: 0.5,
      borderMount: wish.mount,
      borderJoint: wish.joint,
      borderEnds: Object.keys(tapers).length ? tapers : undefined,
    });
    for (const m of members) changes.set(m.id, change as BorderChange);
  }
  // Sections beside the chosen ones, with borders this layout gave them.
  for (const n of nodes) {
    if (taken.has(n.id) || markOf(n)?.stop !== 'taper') continue;
    const p = paramsOf(n),
      sides = pieceSides(p.borderSide),
      count = defs.get(n.source)!.sections.length;
    if (!sides.length) continue;
    const now = (p.borderEnds ?? {}) as Partial<Record<BorderSide, { start?: object; finish?: object }>>;
    const next = structuredClone(now);
    let touched = false;
    for (const last of [false, true]) {
      if (n.index !== (last ? count - 1 : 0)) continue;
      const mate = beyond(n, last);
      if (!mate || !taken.has(mate.node.id)) continue;
      for (const side of sides) {
        const road = roadSideOf(side, n.pose.flip, ways.get(n.id)!),
          name = last ? 'finish' : 'start',
          far = last ? 'start' : 'finish';
        const wanted = stops(n, last, road)
          ? tip(p, side, last, last ? p.borderExit : p.borderEntry, next[side]?.[far] ? 2 : 1)
          : null;
        if (Boolean(wanted) === Boolean(next[side]?.[name])) continue;
        touched = true;
        next[side] = { ...next[side] };
        if (wanted) next[side][name] = wanted;
        else delete next[side][name];
        if (!Object.keys(next[side]).length) delete next[side];
      }
    }
    if (touched) changes.set(n.id, { borderEnds: Object.keys(next).length ? next : undefined } as BorderChange);
  }
  return { changes, ways };
}

/** Writes a change into a piece's settings. */
export function applyBorderChange(params: TrackParams, change: BorderChange) {
  for (const [key, value] of Object.entries(change))
    if (value === undefined) delete (params as unknown as Record<string, unknown>)[key];
    else (params as unknown as Record<string, unknown>)[key] = structuredClone(value);
  return params;
}
/** The same borders with left and right exchanged, for a piece that is turned over. */
export function swapBorders(params: TrackParams): BorderChange {
  const p = params as unknown as Record<string, unknown>,
    ends = params.borderEnds as Partial<Record<BorderSide, object>> | undefined;
  const side = params.borderSide;
  return {
    borderSide: side === 'outer' ? 'inner' : side === 'inner' ? 'outer' : side,
    borderEnds: ends && { ...(ends.inner && { outer: ends.inner }), ...(ends.outer && { inner: ends.outer }) },
    innerApexWidth: p.outerApexWidth,
    outerApexWidth: p.innerApexWidth,
    innerApexPosition: p.outerApexPosition,
    outerApexPosition: p.innerApexPosition,
  } as BorderChange;
}
export const BORDER_LAYOUT_KEYS: readonly string[] = BORDER_KEYS;
