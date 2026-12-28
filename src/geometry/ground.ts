// The ground around the track: the infield, a strip round the outside, or an
// area drawn by hand. Its edge is the track's own edge, moved over by a gap;
// its top is level with the road and can carry any floor texture. It is cut
// to fit the print plate, its pieces joined with dovetail tabs, hollow under
// a thin top with ribs, and numbered underneath.
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';
import { FLOOR_CLEAR, FLOOR_TEXTURES, TEXTURE_DEFAULTS, TEXTURE_LIMITS, WEAR_LIMITS, checkFloor, floorFinish } from './building-texture.ts';
import { JOINT, plateRoom, seamRegion, tabPlaces } from './building-cuts.ts';
import type { PlateSize } from './drive-through.ts';
import { textShape, textWidth } from './lettering.ts';
import { FENCE_DEFAULTS, FENCE_LIMITS, FENCE_LISTS, NO_FENCE, fenceKinds, followed, layFence, type FencePlan, type GroundFence } from './ground-fence.ts';
import type { SlopedGround } from './slope-plinth.ts';
import { HILL_DEFAULTS, HILL_LIMITS, ROCKS, bend, hillsOver, isLevel, linesOf, lowestHill, markRock, steeperThan, terrain, type HillSettings, type Lie, type Line } from './ground-hills.ts';
import { EDGE_DEFAULTS, EDGE_LIMITS, EDGE_LISTS, areaOutline, besideRuns, faceJoints, outerRuns, paintFace, rimCut, runLines, type EdgeSettings, type Run } from './ground-edge.ts';
import { flatRelief, isFlat, loadRelief, type SavedRelief } from './relief.ts';
import { TABLE_DEFAULTS, TABLE_LIMITS, TABLE_LISTS, tableCorners, tableOutline, type TableSettings } from './ground-table.ts';
import { levelUnder, standProps, type GroundProp, type PropMiss, type PropStand } from './ground-stands.ts';

export const GROUND_KINDS = Object.freeze([
  ['inside', 'Inside the track'],
  ['outside', 'Around the outside'],
  ['area', 'An area you draw'],
] as const);
export type GroundKind = (typeof GROUND_KINDS)[number][0];
/** The floor textures ground can have: all but the bay lines, which are laid out over one whole room. */
export const GROUND_TEXTURES = Object.freeze(FLOOR_TEXTURES.filter(([id]) => id !== 'baylines'));
export const GROUND_EDGES = Object.freeze([
  ['none', 'None'],
  ['track', 'Beside the track'],
  ['outer', 'Along the outer edge'],
  ['all', 'Along every edge'],
] as const);

/** What is laid, and lies flat: on a steep slope it makes way for something that grows or lies loose. */
const LOOSE: readonly string[] = ['plain', 'gravel', 'lawn', 'earth'];
export const isPaving = (texture: string) => !LOOSE.includes(texture);
export const SLOPE_TEXTURES = Object.freeze(GROUND_TEXTURES.filter(([id]) => !isPaving(id)));

export interface Ground extends GroundFence, HillSettings, EdgeSettings, TableSettings {
  id: string;
  name: string;
  kind: GroundKind;
  /** Inside the track: a place in the loop it fills. */
  at: Vec2;
  /** An area you draw, or a table of your own shape: its corners. */
  points: Vec2[];
  /** Its outline flows through those corners, or has them rounded this much. */
  curved: boolean;
  corner: number;
  /** Round the outside: a strip this wide, or out to the edges of a table. */
  width: number;
  toTable: boolean;
  /** The table: its size, and its middle from the middle of the track. */
  tableWidth: number;
  tableDepth: number;
  tableX: number;
  tableY: number;
  gap: number;
  buildingGap: number;
  /** Leave room for the buildings of the layout; otherwise it runs on under them. */
  aroundBuildings: boolean;
  /** Its top level with the road beside it; otherwise `height` above the table. */
  levelWithRoad: boolean;
  height: number;
  /** Level with the road, but so much above or below it. */
  raise: number;
  /** Climbs along with a road that climbs, this much at most; 0: level all over. */
  climb: number;
  /** Outside the track: runs on under a road at least this far above it. */
  underBridges: boolean;
  bridgeRoom: number;
  texture: string;
  textureScale: number;
  textureJoint: number;
  textureDepth: number;
  /** Turns the texture, degrees. */
  textureAngle: number;
  wear: number;
  /** Paving goes up slopes to this many degrees (90: all of them); steeper ground has the other texture. */
  pavedTo: number;
  slopeTexture: string;
  /** A smooth kerb along the edges: how wide, and how far it stands up. */
  kerb: number;
  kerbHeight: number;
  hollow: boolean;
  skin: number;
  wall: number;
  ribs: number;
  ribEvery: number;
  joints: boolean;
  jointPlay: number;
  /** The largest piece either way; 0: as large as the plate takes. */
  maxPiece: number;
  /** Moves the cuts along and across the plan. */
  cutX: number;
  cutY: number;
  numbers: boolean;
  plugs: (typeof GROUND_EDGES)[number][0];
  plugSize: number;
  plugDepth: number;
  plugEvery: number;
  plugInset: number;
  /** Its holes go right through, for lamps; a channel for their wires runs from hole to hole underneath. */
  plugThrough: boolean;
  wires: boolean;
  wireWide: number;
  wireDeep: number;
  /** The heights and rock painted on it; null: flat. */
  hills: SavedRelief | null;
}
export const GROUND_DEFAULTS: Readonly<Omit<Ground, 'id' | 'name'>> = Object.freeze({
  kind: 'inside',
  at: [0, 0] as Vec2,
  points: [] as Vec2[],
  curved: false,
  corner: 0,
  width: 60,
  toTable: false,
  tableWidth: 2400,
  tableDepth: 1200,
  tableX: 0,
  tableY: 0,
  gap: 0.4,
  buildingGap: 0.5,
  aroundBuildings: true,
  levelWithRoad: true,
  height: 8,
  raise: 0,
  climb: 0,
  underBridges: false,
  bridgeRoom: 5,
  texture: 'gravel',
  textureScale: TEXTURE_DEFAULTS.textureScale,
  textureJoint: TEXTURE_DEFAULTS.textureJoint,
  textureDepth: TEXTURE_DEFAULTS.textureDepth,
  textureAngle: 0,
  wear: 0,
  pavedTo: 15,
  slopeTexture: 'lawn',
  kerb: 0,
  kerbHeight: 0,
  hollow: true,
  skin: 2.4,
  wall: 2,
  ribs: 1.6,
  ribEvery: 18,
  joints: true,
  jointPlay: JOINT.play,
  maxPiece: 0,
  cutX: 0,
  cutY: 0,
  numbers: true,
  plugs: 'none',
  plugSize: 3,
  plugDepth: 5,
  plugEvery: 40,
  plugInset: 6,
  plugThrough: false,
  wires: false,
  wireWide: 4,
  wireDeep: 3,
  ...TABLE_DEFAULTS,
  ...EDGE_DEFAULTS,
  ...FENCE_DEFAULTS,
  ...HILL_DEFAULTS,
  hills: null,
});
const [scale, joint, depth] = (['textureScale', 'textureJoint', 'textureDepth'] as const).map((k) => TEXTURE_LIMITS[k]);
/** What a number may be, its name and its unit: for the page and for a layout file. */
export const GROUND_LIMITS = Object.freeze({
  corner: [0, 300, 'Round the corners', 'mm'],
  width: [5, 1000, 'Width of the strip', 'mm'],
  tableWidth: [100, 10000, 'Table, left to right', 'mm'],
  tableDepth: [100, 10000, 'Table, front to back', 'mm'],
  tableX: [-5000, 5000, 'Move the table sideways', 'mm'],
  tableY: [-5000, 5000, 'Move the table up or down', 'mm'],
  gap: [0, 5, 'Gap to the track', 'mm'],
  buildingGap: [0, 20, 'Gap to buildings', 'mm'],
  height: [1.6, 100, 'Height', 'mm'],
  raise: [-50, 50, 'Above or below the road', 'mm'],
  climb: [0, 250, 'Climbs with the road, at most', 'mm'],
  bridgeRoom: [0, 100, 'Room under the bridge', 'mm'],
  textureScale: [scale[0], scale[1], 'Texture size', '%'],
  textureJoint: [joint[0], joint[1], 'Joint width', 'mm'],
  textureDepth: [depth[0], depth[1], 'Joint depth', 'mm'],
  textureAngle: [-90, 90, 'Turn the texture', '°'],
  wear: [WEAR_LIMITS[0], WEAR_LIMITS[1], 'Wear', '%'],
  pavedTo: [0, 90, 'Paving on slopes up to', '°'],
  kerb: [0, 20, 'Kerb width', 'mm'],
  kerbHeight: [0, 5, 'Kerb height', 'mm'],
  skin: [1.2, 20, 'Thickness of the top', 'mm'],
  wall: [0.8, 10, 'Thickness of the sides', 'mm'],
  ribs: [0.8, 10, 'Thickness of the ribs', 'mm'],
  ribEvery: [8, 60, 'Distance between ribs', 'mm'],
  jointPlay: [0, 0.6, 'Gap between pieces', 'mm'],
  maxPiece: [0, 1000, 'Largest piece', 'mm'],
  cutX: [-500, 500, 'Move the cuts sideways', 'mm'],
  cutY: [-500, 500, 'Move the cuts up or down', 'mm'],
  plugSize: [1, 20, 'Hole diameter', 'mm'],
  plugDepth: [1, 50, 'Hole depth', 'mm'],
  plugEvery: [5, 500, 'Distance between holes', 'mm'],
  plugInset: [2, 100, 'Distance from the edge', 'mm'],
  wireWide: [1, 10, 'Width of the wire channel', 'mm'],
  wireDeep: [1, 20, 'Depth of the wire channel', 'mm'],
  ...TABLE_LIMITS,
  ...EDGE_LIMITS,
  ...HILL_LIMITS,
  ...FENCE_LIMITS,
} as const satisfies Partial<Record<keyof Ground, readonly [number, number, string, string]>>);
export type { Ring };
export const MAX_GROUNDS = 30;
/** Ground smaller than this inside a loop is a gap between two roads, not an infield, mm². */
export const LEAST_GROUND = 400;
const LEAST_PIECE = 40; // a piece smaller than this is left out, mm²
const UNDER = 0.8; // left under a hole and a joint
const NUMBER = Object.freeze({ height: 7, deep: 0.6, pad: 2 });

/** Whether its outline has corners to drag: an area you draw, or a table of your own shape. */
export const hasCorners = (g: Pick<Ground, 'kind' | 'toTable' | 'tableShape'>) => g.kind === 'area' || (g.kind === 'outside' && g.toTable && g.tableShape === 'own');
/** One ground as a layout file has it, checked: what is missing has its usual value. */
// any: from a file or the page, checked here.
export function checkGround(input: any): Ground {
  if (!input || typeof input !== 'object' || !/^g-[\w-]{1,60}$/.test(input.id) || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120)
    throw Error('Invalid ground in the layout file.');
  const g: any = { id: input.id, name: input.name };
  for (const [key, usual] of Object.entries(GROUND_DEFAULTS)) {
    const v = input[key] === undefined ? usual : input[key];
    if (typeof usual === 'boolean' && typeof v !== 'boolean') throw Error('Invalid ground in the layout file.');
    g[key] = v;
  }
  for (const [key, [min, max, label, unit]] of Object.entries(GROUND_LIMITS))
    if (!Number.isFinite(g[key]) || g[key] < min || g[key] > max) throw Error(label + ' must be between ' + min + ' and ' + max + ' ' + unit + '.');
  if (!GROUND_KINDS.some(([id]) => id === g.kind)) throw Error('Choose where the ground goes from the list.');
  if (!GROUND_EDGES.some(([id]) => id === g.plugs)) throw Error('Choose where the holes go from the list.');
  for (const [key, list] of Object.entries(FENCE_LISTS)) if (!list.some(([id]) => id === g[key])) throw Error('Choose the fence from the list.');
  for (const [key, list] of Object.entries(EDGE_LISTS)) if (!list.some(([id]) => id === g[key])) throw Error('Choose the edge from the list.');
  for (const [key, list] of Object.entries(TABLE_LISTS)) if (!list.some(([id]) => id === g[key])) throw Error('Choose the table from the list.');
  if (!SLOPE_TEXTURES.some(([id]) => id === g.slopeTexture)) throw Error('Choose the texture for slopes from the list.');
  if (!Number.isInteger(g.fenceGates)) throw Error('Gates: a whole number.');
  if (!ROCKS.some(([id]) => id === g.rockKind)) throw Error('Choose the rock from the list.');
  loadRelief(g.hills);
  g.texture = checkFloor(g.texture);
  if (!GROUND_TEXTURES.some(([id]) => id === g.texture)) throw Error('Choose a ground texture from the list.');
  const place = (p: any) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6);
  if (!place(g.at) || !Array.isArray(g.points) || g.points.length > 500 || !g.points.every(place)) throw Error('Invalid ground in the layout file.');
  if (hasCorners(g) && g.points.length < 3) throw Error(g.kind === 'area' ? 'An area needs at least three corners.' : 'A table needs at least three corners.');
  if (g.maxPiece && g.maxPiece < 2 * JOINT.minPiece) throw Error('The largest piece is 0 for the whole plate, or at least ' + 2 * JOINT.minPiece + ' mm.');
  g.at = [...g.at];
  g.points = g.points.map((p: Vec2) => [...p]);
  return g;
}
export function validateGrounds(list: unknown) {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.length > MAX_GROUNDS) throw Error('Invalid ground in the layout file.');
  const ids = new Set(list.map((g) => checkGround(g).id));
  if (ids.size !== list.length) throw Error('Invalid ground in the layout file.');
}

/** What lies round the ground on the plan: the track's outlines, other things to stay clear of, and the buildings' bases. */
export interface GroundSite {
  track: Ring[];
  /** How high the road is above the table on each outline of the track, at its lowest. */
  tops?: number[];
  /** The same at every point of those outlines, and the underside of the road at its lowest. */
  highs?: number[][];
  lows?: number[];
  /** What holds up a road that the ground runs on under. */
  supports?: Ring[];
  /** Clips and supports that reach out past the road. */
  hardware?: Ring[];
  buildings?: Ring[];
  /** Buildings on sloping ground: it runs on under them, sloping as they ask. */
  slopes?: SlopedGround[];
  /** Props on pegs: the ground they stand on makes the holes for them. */
  props?: GroundProp[];
  /** The other grounds drawn before this one, each with its holes: it stays clear of them. */
  taken?: Ring[][];
}

const twice = (ring: readonly (readonly number[])[]) => ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0);
const within = ([x, y]: readonly number[], loop: readonly (readonly number[])[]) => {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i], [xj, yj] = loop[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const forward = (ring: Ring): Ring => (twice(ring) < 0 ? [...ring].reverse() : ring);
const SMOOTH = 96; // sides to a whole circle, where an edge goes round a corner

/** Everything the ground is drawn with, in one go; `own` keeps each shape until the work is done. */
function drawing(wasm: Wasm, own: Own) {
  const { CrossSection } = wasm;
  // An empty list crashes the kernel: nothing is null here.
  const joined = (rings: readonly Ring[] | undefined): CrossSection | null => {
    const good = (rings ?? []).filter((r) => r.length > 2 && Math.abs(twice(r)) > 1e-6);
    return good.length ? own(CrossSection.union(good.map((r) => own(new CrossSection([forward(r)], 'Positive'))))) : null;
  };
  const grown = (cs: CrossSection, by: number) => (Math.abs(by) < 1e-9 ? cs : own(cs.offset(by, 'Round', 2, SMOOTH)));
  /** Shapes that touch at a hair's breadth, as the ends of two track pieces do, closed; then moved out by `by`. */
  const closed = (cs: CrossSection, by: number) => grown(grown(cs, 0.1), by - 0.1);
  return { joined, grown, closed };
}

/** The outline of the whole track, its pieces joined where they meet: round it, and round each loop. */
export function trackOutline(wasm: Wasm, track: Ring[]): Ring[] {
  return withOwn((own) => {
    const { joined, closed } = drawing(wasm, own), road = joined(track);
    return road ? (closed(road, 0).toPolygons() as Ring[]) : [];
  });
}
/** The loops the track closes: the middle and the size of each, the largest first. */
export function trackLoops(wasm: Wasm, track: Ring[]) {
  return withOwn((own) => {
    const { joined, closed } = drawing(wasm, own);
    const road = joined(track);
    if (!road) return [];
    return closed(road, 0)
      .toPolygons()
      .filter((r) => twice(r) < 0)
      .map((ring) => ({ ring: ring as Ring, area: -twice(ring) / 2, at: placeInside(wasm, own, own(new wasm.CrossSection([[...ring].reverse()], 'Positive'))) }))
      .filter((l) => l.area >= LEAST_GROUND)
      .sort((a, b) => b.area - a.area);
  });
}
// A place well inside a shape: the last of it as it shrinks.
function placeInside(_wasm: Wasm, own: Own, shape: CrossSection, least = 0): Vec2 {
  let now = shape, lo = 0, hi = 0;
  const { min, max } = shape.bounds();
  hi = Math.min(max[0] - min[0], max[1] - min[1]) / 2 + 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2, next = own(shape.offset(-mid, 'Miter', 2));
    if (next.isEmpty()) hi = mid;
    else { lo = mid; now = next; }
  }
  if (lo < least) return [NaN, NaN];
  const ring = now.toPolygons().filter((r) => twice(r) > 0).sort((a, b) => twice(b) - twice(a))[0];
  const n = ring.length;
  return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n];
}
/** Runs `work` and drops every shape it made. */
export function withOwn<T>(work: (own: Own) => T): T {
  const made = new Set<{ delete(): void }>();
  try {
    return work((x) => (made.add(x), x));
  } finally {
    for (const x of made) x.delete();
  }
}

/** The table it fills, round the middle of the track unless it was moved. */
const tableOf = (g: Ground, whole: CrossSection): Ring => {
  const { min, max } = whole.bounds();
  return tableOutline(g, [(min[0] + max[0]) / 2 + g.tableX, (min[1] + max[1]) / 2 + g.tableY]);
};
/** Everything inside the outer edge of the track. */
const enclosed = (wasm: Wasm, own: Own, kept: CrossSection) => own(new wasm.CrossSection(kept.toPolygons().filter((r) => twice(r) > 0), 'Positive'));
/** The ground's own shape on the plan. Throws where there is no room for it. */
export function groundRegion(wasm: Wasm, own: Own, g: Ground, site: GroundSite): CrossSection {
  const { joined, grown, closed } = drawing(wasm, own),
    { CrossSection } = wasm;
  const road = joined(site.track);
  if (!road && g.kind !== 'area') throw Error('Lay some track first: the ground follows its edge.');
  const kept = road && closed(road, g.gap);
  let region: CrossSection;
  if (g.kind === 'inside') {
    const holes = kept!.toPolygons().filter((r) => twice(r) < 0 && -twice(r) / 2 >= LEAST_GROUND).sort((a, b) => twice(a) - twice(b)) as Ring[];
    const hole = holes.find((r) => within(g.at, r));
    if (!hole) throw Error(holes.length ? 'The loop this ground filled is no longer there. Choose Fill infield again.' : 'The track has no closed loop to fill. Close it first, or draw an area.');
    region = own(new CrossSection([[...hole].reverse()], 'Positive'));
  } else if (g.kind === 'outside') {
    // Round everything the track encloses.
    const whole = enclosed(wasm, own, kept!);
    if (g.toTable) {
      region = own(new CrossSection([tableOf(g, whole)], 'EvenOdd'));
      const r = g.tableShape === 'own' || g.tableShape === 'oval' ? 0 : g.tableRound;
      if (r) {
        const { min, max } = region.bounds(), by = Math.min(r, (max[0] - min[0]) / 2 - 1, (max[1] - min[1]) / 2 - 1), less = own(region.offset(-by, 'Miter', 2));
        if (less.isEmpty()) throw Error('The corners of the table are rounded too much for its shape: make that less.');
        region = grown(less, by);
      }
    } else region = grown(whole, g.width);
    region = own(region.subtract(whole));
  } else region = own(new CrossSection([areaOutline(g.points, g)], 'EvenOdd'));
  if (kept) region = own(region.subtract(kept));
  const less = (rings: Ring[] | undefined, by: number) => {
    const shape = joined(rings);
    if (shape) region = own(region.subtract(grown(shape, by)));
  };
  less(site.hardware, Math.max(0.3, g.gap));
  if (g.aroundBuildings) less(site.buildings, g.buildingGap);
  for (const rings of site.taken ?? []) if (rings.length) region = own(region.subtract(grown(own(new CrossSection(rings, 'Positive')), g.gap)));
  // Without slivers thinner than prints well: they go as the edge moves in and back out.
  region = own(own(own(region.offset(-0.6, 'Round', 2, SMOOTH)).offset(0.6, 'Round', 2, SMOOTH)).simplify(0.01));
  if (region.isEmpty() || region.area() < LEAST_PIECE) throw Error('There is no room for this ground here.');
  return region;
}

/**
 * What lies round it without the roads it runs on under: those stay where
 * they are and only their supports are in the way.
 */
export function clearSite(wasm: Wasm, own: Own, g: Ground, site: GroundSite): GroundSite {
  if (!g.underBridges || g.kind === 'inside' || !site.lows) return site;
  let top = g.height;
  try {
    top = groundTop(wasm, own, g, groundRegion(wasm, own, g, site), site);
  } catch {
    // Nothing is left of it beside this road: it may be all bridge.
    if (g.levelWithRoad) top = Math.min(...(site.tops ?? [g.height])) + g.raise;
  }
  const kept = site.track.map((_, i) => site.lows![i] < top + g.bridgeRoom);
  if (kept.every(Boolean)) return site;
  const some = <T>(list: readonly T[] | undefined) => list?.filter((_, i) => kept[i]);
  return { ...site, track: some(site.track)!, tops: some(site.tops), highs: some(site.highs), lows: some(site.lows), hardware: [...(site.hardware ?? []), ...(site.supports ?? [])] };
}

/** How high its top is: level with the lowest road beside it, or its own height. */
export function groundTop(wasm: Wasm, own: Own, g: Ground, region: CrossSection, site: GroundSite): number {
  if (!g.levelWithRoad || !site.tops) return g.height;
  const near = own(region.offset(g.gap + 1.5, 'Round', 2, SMOOTH));
  let top = Infinity;
  site.track.forEach((ring, i) => {
    if (site.tops![i] >= top || ring.length < 3) return;
    if (!own(near.intersect(own(new wasm.CrossSection([forward(ring)], 'Positive')))).isEmpty()) top = site.tops![i];
  });
  return Number.isFinite(top) ? top + g.raise : g.height;
}

/** Points along a ring, `every` mm apart, evenly from corner to corner of nothing: round and round. */
function along(ring: readonly (readonly number[])[], every: number): Vec2[] {
  const n = ring.length, sides = ring.map((p, i) => Math.hypot(ring[(i + 1) % n][0] - p[0], ring[(i + 1) % n][1] - p[1]));
  const total = sides.reduce((a, b) => a + b, 0), count = Math.max(1, Math.round(total / every)), step = total / count, out: Vec2[] = [];
  let i = 0, before = 0;
  for (let k = 0; k < count; k++) {
    const at = k * step;
    while (i < n - 1 && before + sides[i] < at) before += sides[i++];
    const t = sides[i] ? (at - before) / sides[i] : 0, a = ring[i], b = ring[(i + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
/** Lines this far in from its edges, and whether a place on them is beside the track. */
function edgeLines(wasm: Wasm, own: Own, g: Ground, region: CrossSection, site: GroundSite, inset: number) {
  const { joined, closed } = drawing(wasm, own);
  const inner = own(region.offset(-inset, 'Round', 2, SMOOTH));
  const road = joined(site.track), near = road && closed(road, g.gap + inset + 0.5).toPolygons();
  return {
    lines: inner.isEmpty() ? [] : inner.toPolygons().filter((r) => Math.abs(twice(r)) > 2),
    beside: (p: Vec2) => !!near && near.reduce((hit, ring) => hit !== within(p, ring), false),
  };
}
/** The places of its plug holes: in a row along the edges chosen, `plugInset` in from them, clear of those of its fence. */
export function plugPlaces(wasm: Wasm, own: Own, g: Ground, region: CrossSection, site: GroundSite, fence: FencePlan = NO_FENCE): Vec2[] {
  if (g.plugs === 'none') return [];
  const { lines, beside } = edgeLines(wasm, own, g, region, site, g.plugInset), clear = (g.plugSize + fence.hole) / 2 + 1.2;
  return lines
    .flatMap((r) => along(r, g.plugEvery))
    .filter((p) => (g.plugs === 'all' || beside(p) === (g.plugs === 'track')) && !fence.pegs.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < clear));
}
/** The fence on it, with the holes for its pegs. */
export function groundFence(wasm: Wasm, own: Own, g: Ground, region: CrossSection, site: GroundSite, top: number, plate: PlateSize | null): FencePlan {
  if (g.fence === 'none') return NO_FENCE;
  const { lines, beside } = edgeLines(wasm, own, g, region, site, g.fenceInset);
  // On a raised kerb where that is what it stands on.
  const base = top + (g.kerb > g.fenceInset ? g.kerbHeight : 0);
  return layFence(g, lines, (p) => g.fenceOn === 'all' || beside(p) === (g.fenceOn === 'track'), base, plate);
}

/** From this height up a ground moves as one where it has hills: below its joints and its holes. */
const movesFrom = (g: Ground, top: number, plugs: boolean, fence: FencePlan, props: readonly GroundProp[] = []) => Math.min(top - Math.min(1.5, top / 2), ...(plugs && !throughout(g) ? [top - Math.min(g.plugDepth, top - UNDER)] : []), ...(fence.pegs.length ? [fence.base - fence.deep] : []), ...props.map((p) => top - p.deep));
const throughout = (g: Ground) => g.plugThrough || g.wires;
/** What a ground with hills keeps to: the track, its fence and the buildings; and what it stays level under. */
export function staysLevel(site: GroundSite, fence: Pick<FencePlan, 'places'>, climbs?: (ring: number, point: number) => number, most = 0): Pick<Lie, 'lines' | 'under' | 'slopes'> {
  const around = fence.places.map((p): Line => { const t = (p.turn * Math.PI) / 180, z = p.z ?? 0; return [p.at[0], p.at[1], p.at[0] + p.len * Math.cos(t), p.at[1] + p.len * Math.sin(t), z, z + (p.rise ?? 0) * p.len]; });
  // From nothing to the most it may climb: a long side is split where it gets there.
  const held = (z: number) => Math.min(most, Math.max(0, z));
  const road = linesOf(site.track, climbs).flatMap((l): Line[] => {
    const [ax, ay, bx, by, a = 0, b = 0] = l;
    if (!climbs) return [l];
    const stops = [0, 1, ...(Math.abs(b - a) > 1e-9 ? [-a / (b - a), (most - a) / (b - a)].filter((t) => t > 1e-6 && t < 1 - 1e-6) : [])].sort((p, q) => p - q), at = (t: number) => [ax + (bx - ax) * t, ay + (by - ay) * t, held(a + (b - a) * t)];
    return stops.slice(1).map((t, i): Line => { const [x0, y0, z0] = at(stops[i]), [x1, y1, z1] = at(t); return [x0, y0, x1, y1, z0, z1]; });
  });
  return { lines: [...road, ...linesOf([...(site.hardware ?? []), ...(site.buildings ?? [])]), ...around], under: site.buildings ?? [], ...(site.slopes?.length && { slopes: site.slopes }) };
}
/** Its hills, a fence never up to its boards in one. */
export const hillsBy = (g: Ground, fence: Pick<FencePlan, 'places'>): Ground => (fence.places.length ? { ...g, hillFlat: Math.max(g.hillFlat, g.fencePost / 2 + 6) } : g);

/** Everything about a ground that all its pieces share. */
interface Laid {
  site: GroundSite;
  region: CrossSection;
  top: number;
  /** The part at that height: all of it, or what lies behind the slope or the step of its outer edge. */
  deck: CrossSection;
  /** A step: the lower part and its height. */
  ledge: CrossSection | null;
  foot: number;
  /** The outer edge, and with the sides towards other ground and buildings. */
  outer: Run[];
  sides: Run[];
  /** The front of a step, built as the outer edge is. */
  front: Run[];
  fence: FencePlan;
  stands: PropStand[];
  missed: PropMiss[];
  holes: Vec2[];
  wires: CrossSection | null;
  from: number;
  lie: Lie;
}
/** Whether a point lies in these outlines, for many points: their sides sorted by height, so that only a few are looked at. */
export function insideOf(rings: readonly Ring[]): (p: Vec2) => boolean {
  const STEP = 5, rows = new Map<number, [Vec2, Vec2][]>();
  for (const ring of rings)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      for (let k = Math.floor(Math.min(a[1], b[1]) / STEP); k <= Math.floor(Math.max(a[1], b[1]) / STEP); k++) { const row = rows.get(k); if (row) row.push([a, b]); else rows.set(k, [[a, b]]); }
    });
  return ([x, y]) => (rows.get(Math.floor(y / STEP)) ?? []).reduce((hit, [a, b]) => (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !hit : hit), false);
}
// The last few grounds as plain outlines: every piece is built on its own, from the same drawing.
type Kept = Omit<Laid, 'region' | 'deck' | 'ledge' | 'wires'> & Record<'region' | 'deck', Ring[]> & Record<'ledge' | 'wires', Ring[] | null>;
const LAID = new Map<string, Kept>();
function layOut(wasm: Wasm, own: Own, g: Ground, around: GroundSite, plate: PlateSize | null): Laid {
  const key = JSON.stringify([g, around, plate]), draw = (rings: Ring[]) => own(new wasm.CrossSection(rings, 'EvenOdd'));
  let kept = LAID.get(key);
  if (!kept) {
    const made = drawUp(wasm, own, g, around, plate), rings = (cs: CrossSection) => cs.toPolygons() as Ring[];
    LAID.set(key, (kept = { ...made, region: rings(made.region), deck: rings(made.deck), ledge: made.ledge && rings(made.ledge), wires: made.wires && rings(made.wires) }));
    if (LAID.size > 6) LAID.delete(LAID.keys().next().value!);
  }
  return { ...kept, region: draw(kept.region), deck: draw(kept.deck), ledge: kept.ledge && draw(kept.ledge), wires: kept.wires && draw(kept.wires) };
}
function drawUp(wasm: Wasm, own: Own, g: Ground, around: GroundSite, plate: PlateSize | null): Laid {
  const { joined, grown, closed } = drawing(wasm, own), { CrossSection } = wasm;
  const site = clearSite(wasm, own, g, around), region = groundRegion(wasm, own, g, site), top = groundTop(wasm, own, g, region, site);
  const inside = (cs: CrossSection | null) => insideOf((cs?.toPolygons() ?? []) as Ring[]);
  const road = joined(site.track), byRoad = inside(road && closed(road, g.gap + 0.9)), rings = region.toPolygons() as Ring[];
  // Not the edges round a building, a support or other ground.
  const things = joined([...(g.aroundBuildings ? site.buildings ?? [] : []), ...(site.hardware ?? [])]), byThing = inside(things && grown(things, Math.max(g.gap, g.buildingGap) + 0.9));
  const others = (site.taken ?? []).filter((r) => r.length).map((r) => inside(grown(own(new CrossSection(r, 'Positive')), g.gap + 0.9)));
  const sides = outerRuns(rings, (p) => !byRoad(p)), outer = outerRuns(rings, (p) => !byRoad(p) && !byThing(p) && !others.some((f) => f(p)));
  let deck = region, ledge: CrossSection | null = null, foot = top;
  const drops = g.outer !== 'straight' && outer.length > 0 && g.outerFoot < top - 0.4;
  if (drops) {
    const strip = besideRuns(wasm, own, outer, g.outerWide)!;
    // The step keeps off the track and the buildings; without slivers.
    let low = own(strip.intersect(region));
    const clear = [road && grown(road, g.gap + g.hillFlat), ...(site.buildings?.length ? [grown(joined(site.buildings) ?? strip, 2)] : [])];
    if (g.outer === 'step') for (const c of clear) if (c) low = own(low.subtract(c));
    const high = own(own(own(region.subtract(low)).offset(-1, 'Round', 2, SMOOTH)).offset(1, 'Round', 2, SMOOTH));
    if (g.outer === 'slope') { if (!high.isEmpty()) deck = high; }
    else {
      if (high.isEmpty()) throw Error('The step takes up all of this ground: make it narrower.');
      ledge = own(own(own(region.subtract(high)).offset(-0.6, 'Round', 2, SMOOTH)).offset(0.6, 'Round', 2, SMOOTH));
      if (ledge.isEmpty() || ledge.area() < LEAST_PIECE) ledge = null;
      else {
        // Along a curve a hair of the upper part stays behind on the outer edge: that would stand up as a lip.
        const rest = own(region.subtract(ledge)), sound = own(own(rest.offset(-0.4, 'Miter', 2)).offset(0.45, 'Miter', 2));
        deck = own(own(rest.intersect(sound)).subtract(own(ledge.offset(0.03, 'Miter', 2))));
        ledge = own(region.subtract(deck));
        foot = Math.max(g.outerFoot, GROUND_LIMITS.height[0]);
      }
    }
  }
  let fence = groundFence(wasm, own, g, deck, site, top, plate);
  const climbs = g.climb && site.highs ? (i: number, k: number) => site.highs![i][k] - top + (g.levelWithRoad ? g.raise : 0) : undefined;
  const relief = loadRelief(g.hills), box = region.bounds();
  // The fence goes up and down with the ground where that is asked, and always along a road it climbs with.
  if (fence.places.length && (climbs || (g.fenceFollows && !isFlat(relief)))) {
    const bare = staysLevel(site, NO_FENCE, climbs, g.climb), t = terrain(hillsBy({ ...g, rockRough: 0 }, fence), g.fenceFollows ? relief : flatRelief(), [box.min[0], box.min[1], box.max[0], box.max[1]], bare.lines, bare.under, lowestHill(movesFrom(g, top, false, fence)), null, bare.slopes);
    if (t) fence = { ...fence, places: followed(fence.places, t.height) };
  }
  let { stands, missed } = standProps(own, deck, site.props ?? [], top, UNDER, fence, insideOf);
  // No plug hole under a prop, or beside its own holes.
  const under = insideOf(stands.map((s) => s.ring)), clash = (p: Vec2) => under(p) || stands.some((s) => s.pegs.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < (g.plugSize + s.wide) / 2 + 1.2));
  const holes = plugPlaces(wasm, own, g, deck, site, fence).filter((p) => !clash(p)), from = movesFrom(g, top, holes.length > 0, fence, stands);
  const fall = drops && g.outer === 'slope' ? { lines: runLines(outer), region: rings, wide: g.outerWide, down: Math.min(top - g.outerFoot, -lowestHill(from)) } : null;
  const beyond = inside(ledge && own(ledge.offset(0.4, 'Miter', 2))), front = ledge ? outerRuns(deck.toPolygons() as Ring[], beyond) : [];
  let lie: Lie = { ...staysLevel(site, fence, climbs, g.climb), fall };
  // On a hill it is level under every prop, at the height the ground has there.
  if (stands.length && !(isFlat(relief) && isLevel(lie))) {
    const t = terrain(hillsBy({ ...g, rockRough: 0 }, fence), relief, [box.min[0], box.min[1], box.max[0], box.max[1]], lie.lines, lie.under, lowestHill(from), fall, lie.slopes);
    const up = (p: GroundProp) => (t ? t.height(p.pegs.reduce((s, q) => s + q[0], 0) / p.pegs.length, p.pegs.reduce((s, q) => s + q[1], 0) / p.pegs.length) : 0);
    stands = stands.map((s) => ({ ...s, z: top + up(s) }));
    lie = { ...lie, slopes: [...(lie.slopes ?? []), ...stands.map((s) => levelUnder(wasm, own, s, s.z - top))] };
  }
  return { site, region, top, deck, ledge, foot, outer, sides, front, fence, stands, missed, holes, wires: g.wires && holes.length ? wireChannel(wasm, own, g, region, deck, site, holes, outer) : null, from, lie };
}
/** The channel for wires under a row of holes, with a way out at the outer edge. */
function wireChannel(wasm: Wasm, own: Own, g: Ground, region: CrossSection, deck: CrossSection, site: GroundSite, holes: readonly Vec2[], outer: readonly Run[]): CrossSection {
  const { joined, closed } = drawing(wasm, own), r = g.wireWide / 2, line = (by: number) => own(deck.offset(-by, 'Round', 2, SMOOTH));
  let row = own(line(Math.max(0.01, g.plugInset - r)).subtract(line(g.plugInset + r)));
  const road = joined(site.track), near = road && closed(road, g.gap + g.plugInset + r + 0.5);
  if (near && g.plugs === 'track') row = own(row.intersect(near));
  if (near && g.plugs === 'outer') row = own(row.subtract(near));
  // Round every hole, or a hole at the end of the row might miss it.
  row = own(wasm.CrossSection.union([row, ...holes.map((p) => own(wasm.CrossSection.circle(Math.max(r, g.plugSize / 2), 32).translate(p)))]));
  let out: { far: number; p: Vec2; q: Vec2 } | null = null;
  for (const [ax, ay, bx, by] of runLines(outer)) for (const p of holes) { const q: Vec2 = [(ax + bx) / 2, (ay + by) / 2], far = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!out || far < out.far) out = { far, p, q }; }
  if (out && out.far > 0.1) {
    const { p, q, far } = out, x = (q[0] - p[0]) / far, y = (q[1] - p[1]) / far, e: Vec2 = [q[0] + 3 * x, q[1] + 3 * y];
    row = own(row.add(own(new wasm.CrossSection([[[p[0] + y * r, p[1] - x * r], [e[0] + y * r, e[1] - x * r], [e[0] - y * r, e[1] + x * r], [p[0] - y * r, p[1] + x * r]]], 'NonZero'))));
  }
  return own(row.intersect(own(region.offset(1, 'Miter', 2))));
}
export interface GroundCut {
  xs: number[];
  ys: number[];
  pieces: CrossSection[];
}
const spanAt = (from: number, to: number, room: number, shift: number) => {
  const cuts: number[] = [];
  for (let at = from + shift; at < to; at += room) if (at > from) cuts.push(at);
  return cuts;
};
// Where the cuts of the last few grounds came out: every piece is built on its own, and looking for them takes the longest.
const FOUND = new Map<string, { xs: number[]; ys: number[] }>();
export function cutGround(own: Own, wasm: Wasm, g: Ground, region: CrossSection, plate: PlateSize | null, plugs: readonly Vec2[] = [], wide = g.plugSize): GroundCut {
  const { CrossSection } = wasm;
  const { min, max } = region.bounds(), W = max[0] - min[0], D = max[1] - min[1];
  const box = (x0: number, y0: number, x1: number, y1: number) => own(new CrossSection([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive'));
  // The gaps along a seam at `u`: where the ground is not there on both sides of it, for a tab and its socket.
  const gapsAt = (u: number, across: boolean) => {
    const band = across ? box(min[0] - 1, u - 3, max[0] + 1, u + JOINT.length + 2.5) : box(u - 3, min[1] - 1, u + JOINT.length + 2.5, max[1] + 1);
    return own(band.subtract(region)).decompose().map((c) => { own(c); const b = c.bounds(), i = across ? 0 : 1; return [b.min[i], b.max[i]]; });
  };
  const seam = (u: number, across: boolean, other: readonly number[]) => {
    const [v0, v1] = across ? [min[0], max[0]] : [min[1], max[1]];
    // Clear of the seams across it, and of the holes beside it.
    const holes = plugs.filter((p) => Math.abs(p[across ? 1 : 0] - u - JOINT.length / 2) < JOINT.length + wide).map((p) => { const v = p[across ? 0 : 1], r = wide / 2 + 1.5; return [v - r, v + r]; });
    const tabs = g.joints ? tabPlaces([v0 - 9, v1 + 9], other, [...gapsAt(u, across), ...holes], JOINT.edge) : [];
    const low = own(new CrossSection(seamRegion(u, [v0, v1], tabs), 'NonZero'));
    return across ? own(low.transform([0, 1, 0, 1, 0, 0, 0, 0, 1])) : low;
  };
  const cells = (xs: number[], ys: number[]) => {
    const all = box(min[0] - 1, min[1] - 1, max[0] + 1, max[1] + 1);
    const strips = (cuts: number[], across: boolean, other: number[]) => {
      const lows = cuts.map((u) => seam(u, across, other));
      return [...lows, all].map((r, k) => (k ? own(r.subtract(g.jointPlay ? own(lows[k - 1].offset(g.jointPlay, 'Miter', 2)) : lows[k - 1])) : r));
    };
    const rows = strips(ys, true, xs), cols = strips(xs, false, ys), out: CrossSection[] = [];
    for (const row of rows) {
      const part = own(region.intersect(row));
      if (!part.isEmpty()) for (const col of cols) { const cell = own(part.intersect(col)); if (!cell.isEmpty()) out.push(...cell.decompose().map(own)); }
    }
    return out;
  };
  // Whole, when it fits.
  if (!plate) return { xs: [], ys: [], pieces: region.decompose().map(own) };
  const { long, short } = plateRoom(plate), least = (v: number) => (g.maxPiece ? Math.min(v, g.maxPiece) : v);
  if (short < JOINT.minPiece + JOINT.length) throw Error('The print plate is too small for ground.');
  // The way of lying on the plate and the place of the cuts that leave the
  // fewest pieces, no thin ends, and no holes on a seam.
  const key = JSON.stringify([region.toPolygons(), plugs, wide, long, short, g.maxPiece]), known = FOUND.get(key);
  let best: { score: number; xs: number[]; ys: number[] } | null = known ? { score: 0, ...known } : null;
  if (!known) for (const [rx, ry] of long === short ? [[long, short]] : [[long, short], [short, long]]) {
    const X = least(rx) - (W > least(rx) ? JOINT.length : 0), Y = least(ry) - (D > least(ry) ? JOINT.length : 0);
    // The pieces at both ends equal, or the cuts moved to and fro from there.
    const starts = (size: number, room: number) => {
      const n = Math.ceil(size / room - 1e-9);
      if (n < 2) return [size];
      const even = (size - (n - 2) * room) / 2;
      return [0, 0.25, -0.25, 0.5, -0.5].map((f) => Math.min(room, Math.max(Math.min(JOINT.minPiece, room), even + f * (room - even)))).filter((v, i, l) => l.indexOf(v) === i);
    };
    for (const sx of starts(W, X)) for (const sy of starts(D, Y)) {
      const xs = spanAt(min[0], max[0] - 1e-6, X, sx), ys = spanAt(min[1], max[1] - 1e-6, Y, sy);
      let score = 0;
      const lines = [min[0], ...xs, max[0]], levels = [min[1], ...ys, max[1]];
      for (let j = 1; j < levels.length; j++) {
        const row = own(region.intersect(box(min[0], levels[j - 1], max[0], levels[j])));
        for (let i = 1; i < lines.length; i++)
          for (const c of own(row.intersect(box(lines[i - 1], levels[j - 1], lines[i], levels[j]))).decompose()) { own(c); score += c.area() < 900 ? 4 : 1; }
      }
      for (const p of plugs) if (xs.some((u) => Math.abs(p[0] - u) < wide / 2 + 2) || ys.some((u) => Math.abs(p[1] - u) < wide / 2 + 2)) score += 0.4;
      if (!best || score < best.score - 1e-9) best = { score, xs, ys };
    }
  }
  const { xs, ys } = best!;
  if (!known) FOUND.set(key, { xs, ys });
  if (FOUND.size > 12) FOUND.delete(FOUND.keys().next().value!);
  // By hand: all the cuts one way together, as far as both ends still fit.
  const moved = (cuts: number[], by: number, from: number, to: number, room: number) => {
    if (!by || !cuts.length) return cuts;
    const back = -Math.min(cuts[0] - from - JOINT.minPiece, room - (to - cuts.at(-1)!)), on = Math.min(room - (cuts[0] - from), to - cuts.at(-1)! - JOINT.minPiece);
    return cuts.map((u) => u + Math.max(Math.min(0, back), Math.min(Math.max(0, on), by)));
  };
  const across = (cuts: number[], size: number) => (cuts.length > 1 ? cuts[1] - cuts[0] : least(Math.min(long, Math.max(size, short))) - JOINT.length);
  const X = moved(xs, g.cutX, min[0], max[0], across(xs, 0)), Y = moved(ys, g.cutY, min[1], max[1], across(ys, 0));
  // What is too small or too thin to print is left out.
  const pieces = cells(X, Y).filter((c) => c.area() >= LEAST_PIECE && !own(c.offset(-0.6, 'Miter', 2)).isEmpty());
  return { xs: X, ys: Y, pieces };
}

export interface GroundPiece {
  /** Its number, on its underside and on the map. */
  n: number;
  outline: Ring[];
  at: Vec2;
  solid: Manifold;
}
/**
 * The pieces of one ground, standing where they go: z 0 on the table. The
 * caller deletes their solids. plain: without the texture, for a quick look;
 * only: this piece and no other.
 */
export function buildGround(wasm: Wasm, g: Ground, around: GroundSite, plate: PlateSize | null, { plain = false, only }: { plain?: boolean; only?: number } = {}): GroundPiece[] {
  const { Manifold } = wasm;
  const out: GroundPiece[] = [];
  try {
    withOwn((own) => {
      const laid = layOut(wasm, own, g, around, plate), { site, region, top, deck, ledge, foot, sides, fence, stands, holes, wires, from, lie, front } = laid;
      if (!(top >= GROUND_LIMITS.height[0])) throw Error('The ground is too thin here: give it a height of its own, at least ' + GROUND_LIMITS.height[0] + ' mm.');
      const { pieces, xs, ys } = cutGround(own, wasm, g, region, plate, ...cutClear(laid, g));
      // A hole right on a seam would come out in two halves.
      const clear = (p: Vec2) => ![...xs.map((u) => p[0] - u), ...ys.map((u) => p[1] - u)].some((d) => d > -g.plugSize / 2 - 1 && d < g.plugSize / 2 + 1),
        plugs = holes.filter(clear);
      const deep = throughout(g) ? top + 1 : Math.min(g.plugDepth, top - UNDER);
      const relief = loadRelief(g.hills), level = isFlat(relief) && isLevel(lie) ? null : lie;
      const faces = g.face === 'plain' ? [] : g.faceTrack ? outerRuns(region.toPolygons() as Ring[], () => true) : sides;
      const bases = !g.aroundBuildings && site.buildings?.length ? drawing(wasm, own).joined(site.buildings) : null;
      const channel = wires && Math.min(g.wireDeep, top - 1.2);
      const skin = Math.min(g.skin, top), hollow = g.hollow && top - skin >= 1;
      const kerb = g.kerb > 0 ? own(deck.offset(-g.kerb, 'Round', 2, SMOOTH)) : null;
      const { min, max } = region.bounds();
      const bars: CrossSection[] = [];
      if (hollow) {
        const bar = (x0: number, y0: number, x1: number, y1: number) => bars.push(own(new wasm.CrossSection([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive')));
        const r = g.ribs / 2;
        for (let x = Math.ceil(min[0] / g.ribEvery) * g.ribEvery; x < max[0]; x += g.ribEvery) bar(x - r, min[1], x + r, max[1]);
        for (let y = Math.ceil(min[1] / g.ribEvery) * g.ribEvery; y < max[1]; y += g.ribEvery) bar(min[0], y - r, max[0], y + r);
      }
      const ribs = bars.length ? own(wasm.CrossSection.union(bars)) : null;
      const rings = (size: number, list: readonly Vec2[]) => list.map((p) => own(wasm.CrossSection.circle(size, 32).translate(p)));
      pieces.forEach((shape, i) => {
        const n = i + 1, box = shape.bounds();
        // Only the edges of this piece: those of the whole ground take far longer.
        const rim = g.rim === 'square' || !sides.length ? null : besideRuns(wasm, own, sides, g.rimSize + 1, box);
        if (only !== undefined && n !== only) return;
        const near = (r: number) => (p: Vec2) => p[0] > box.min[0] - r && p[0] < box.max[0] + r && p[1] > box.min[1] - r && p[1] < box.max[1] + r;
        const here = plugs.filter(near(0));
        // The fence needs every one of its holes: on a seam each piece has its half.
        const pegs = fence.pegs.filter(near(fence.hole));
        const sockets = stands.flatMap((s) => s.pegs.filter(near(s.wide)).map((at) => ({ at, wide: s.wide, deep: s.deep })));
        const low = ledge ? own(shape.intersect(ledge)) : null, high = low && !low.isEmpty() ? own(shape.intersect(deck)) : shape, stepped = high !== shape;
        let solid = stepped ? own(own(shape.extrude(foot)).add(own(high.extrude(top)))) : own(shape.extrude(top));
        const hills = level && hillsOver(wasm, own, hillsBy(g, fence), relief, [box.min[0], box.min[1], box.max[0], box.max[1]], level.lines, level.under, lowestHill(from), level.fall, level.slopes);
        // Its number where there is most room; none on a piece too small for it.
        const text = String(n), tall = NUMBER.height, wide = textWidth(text, tall);
        // Clear of the channel for the wires.
        const at = placeInside(wasm, own, wires && !own(shape.subtract(wires)).isEmpty() ? own(shape.subtract(wires)) : shape, 2);
        const number = g.numbers && Number.isFinite(at[0]) ? own(own(textShape(wasm, own, text, tall).translate([-wide / 2, -tall / 2])).mirror([1, 0])) : null;
        const pad = number && own(own(wasm.CrossSection.square([wide + 2 * NUMBER.pad, tall + 2 * NUMBER.pad], true)).translate(at));
        const numbered = !!pad && own(pad.subtract(shape)).isEmpty() && !(wires && !own(pad.intersect(wires)).isEmpty());
        // The room under it, up to so far below a top at this height.
        const empty = (part: CrossSection, height: number) => {
          let room = own(part.offset(-g.wall, 'Miter', 2));
          if (ribs && !room.isEmpty()) room = own(room.subtract(ribs));
          if (numbered && !room.isEmpty()) room = own(room.subtract(pad!));
          if (here.length && !room.isEmpty()) room = own(room.subtract(own(wasm.CrossSection.union(rings(Math.max(g.plugSize / 2 + 2, wires ? g.wireWide / 2 + 1.6 : 0), here)))));
          if (pegs.length && !room.isEmpty()) room = own(room.subtract(own(wasm.CrossSection.union(rings(fence.hole / 2 + 2, pegs)))));
          if (sockets.length && !room.isEmpty()) room = own(room.subtract(own(wasm.CrossSection.union(sockets.map((s) => rings(s.wide / 2 + 2, [s.at])[0])))));
          // A hill is solid: under a slope the top would have nothing to bridge to. The slicer's infill holds it.
          if (hills?.moved && !room.isEmpty()) room = own(room.subtract(own(hills.moved.offset(2, 'Miter', 2))));
          // Corners too small to matter stay filled.
          if (!room.isEmpty()) room = own(own(room.offset(-0.5, 'Miter', 2)).offset(0.5, 'Miter', 2));
          if (!room.isEmpty()) solid = own(solid.subtract(own(own(room.extrude(height - skin + 1)).translate([0, 0, -1]))));
        };
        if (hollow && !high.isEmpty()) empty(high, top);
        if (g.hollow && stepped && foot - skin >= 1) empty(low!, foot);
        if (g.texture !== 'plain' && !plain) {
          // To its very edge: the joints run on into the next piece. Turned by turning everything else the other way, and back again.
          const by = g.textureAngle, whole = own(shape.offset(FLOOR_CLEAR + 0.01, 'Miter', 2));
          const steep = hills && isPaving(g.texture) && g.pavedTo < 90 ? steeperThan(wasm, own, hills, g.pavedTo) : null;
          const finish = (part: CrossSection, height: number) => {
            let area = part;
            if (hills?.mask) area = own(area.subtract(hills.mask));
            // Smooth where a building or a wall stands on it, to glue it down.
            if (bases) area = own(area.subtract(bases));
            const lay = (area: CrossSection, texture: string) => {
              if (area.isEmpty()) return;
              const laid = by ? own(solid.rotate([0, 0, -by])) : solid, done = floorFinish(wasm, own, laid, by ? own(area.rotate(-by)) : area, height, g, texture, 1, { thick: Math.min(skin, height) });
              solid = by ? own(done.rotate([0, 0, by])) : done;
            };
            // Paving stops where it gets too steep for it.
            if (steep) lay(own(area.intersect(steep)), g.slopeTexture);
            lay(steep ? own(area.subtract(steep)) : area, g.texture);
          };
          const upper = stepped ? own(whole.subtract(ledge!)) : whole;
          finish(kerb ? own(upper.intersect(own(kerb.offset(FLOOR_CLEAR, 'Miter', 2)))) : upper, top);
          if (stepped) finish(own(whole.subtract(deck)), foot);
        }
        if (kerb && g.kerbHeight > 0) {
          const strip = own(high.subtract(kerb));
          if (!strip.isEmpty()) solid = own(solid.add(own(own(strip.extrude(g.kerbHeight + UNDER)).translate([0, 0, top - UNDER]))));
        }
        if (rim) {
          // Its top edges away from the track; the seams stay as they are.
          const near = own(own(rim.intersect(own(shape.offset(1, 'Miter', 2)))).extrude(top + g.kerbHeight + 5)), size = Math.min(g.rimSize, (stepped ? Math.min(foot, top - foot) : top) - 0.8);
          if (!near.isEmpty() && size > 0.2) {
            const far = g.rimSize + 4, [x0, y0, x1, y1] = [box.min[0] - far, box.min[1] - far, box.max[0] + far, box.max[1] + far], here = own(new wasm.CrossSection([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive'));
            const cuts = [rimCut(wasm, own, own(deck.intersect(here)), top + (kerb ? g.kerbHeight : 0), g.rim, size), stepped ? rimCut(wasm, own, own(region.intersect(here)), foot, g.rim, size) : null];
            // Along the front of the step too.
            const edge = stepped ? besideRuns(wasm, own, front, g.rimSize + 1, box) : null, step = edge && own(own(edge.intersect(own(shape.offset(1, 'Miter', 2)))).extrude(top + g.kerbHeight + 5));
            if (cuts[0]) { solid = own(solid.subtract(own(cuts[0].intersect(near)))); if (step && !step.isEmpty()) solid = own(solid.subtract(own(cuts[0].intersect(step)))); }
            if (cuts[1]) solid = own(solid.subtract(own(own(cuts[1].intersect(near)).subtract(own(deck.extrude(top + 20))))));
          }
        }
        if (channel) {
          const way = own(wires!.intersect(own(shape.offset(1, 'Miter', 2))));
          if (!way.isEmpty()) solid = own(solid.subtract(own(own(way.extrude(channel + 1)).translate([0, 0, -1]))));
        }
        if (here.length) solid = own(solid.subtract(own(own(own(wasm.CrossSection.union(rings(g.plugSize / 2, here))).extrude(deep + g.kerbHeight + 1)).translate([0, 0, top - deep]))));
        if (pegs.length) solid = own(solid.subtract(own(own(own(wasm.CrossSection.union(rings(fence.hole / 2, pegs))).extrude(fence.deep + 1 + top + g.kerbHeight - fence.base)).translate([0, 0, fence.base - fence.deep]))));
        // The kerb makes way for a prop: that stands flat on the ground.
        if (g.kerb && stands.length) {
          const feet = own(own(own(wasm.CrossSection.union(stands.map((s) => own(new wasm.CrossSection([s.ring], 'NonZero'))))).offset(0.4, 'Miter', 2)).intersect(own(shape.offset(1, 'Miter', 2))));
          if (!feet.isEmpty()) solid = own(solid.subtract(own(own(feet.extrude(g.kerbHeight + 1)).translate([0, 0, top]))));
        }
        for (const s of sockets) solid = own(solid.subtract(own(own(rings(s.wide / 2, [s.at])[0].extrude(s.deep + g.kerbHeight + 1)).translate([0, 0, top - s.deep]))));
        if (numbered) solid = own(solid.subtract(own(own(own(number!.translate(at)).extrude(NUMBER.deep + 1)).translate([0, 0, -1]))));
        if (hills) solid = bend(own, hills.mask ? markRock(own, solid, hills.mask, from) : solid, hills, from, plain);
        // The wall on its sides comes last: its rows lie level, also under a hill. The hollow behind stays shut.
        if (!plain && (faces.length || front.length)) {
          const most = hollow || g.hollow ? g.wall - UNDER : 1.2, all: [number, number, number, number] = [box.min[0], box.min[1], box.max[0], box.max[1]], tall = solid.boundingBox().max[2], near = own(shape.offset(1, 'Miter', 2));
          for (const [runs, z] of [[faces, 0], [front, foot]] as const) {
            const beside = runs.length ? besideRuns(wasm, own, runs, 0.8, box) : null, skin1 = beside && own(beside.intersect(near));
            if (!skin1 || skin1.isEmpty()) continue;
            solid = paintFace(own, solid, skin1, z, tall + 1);
            for (const c of faceJoints(wasm, own, runs, z, tall, g, most, all)) solid = own(solid.subtract(c));
          }
        }
        // A crumb a texture leaves at an edge is no part of it.
        const bodies = solid.decompose().map(own).filter((b) => b.volume() > 1);
        const kept = bodies.length === 1 ? bodies[0] : own(Manifold.union(bodies));
        out.push({ n, outline: shape.toPolygons() as Ring[], at: Number.isFinite(at[0]) ? at : placeInside(wasm, own, shape), solid: kept.translate([0, 0, 0]) });
      });
    });
    return out;
  } catch (e) {
    for (const p of out) p.solid.delete();
    throw e;
  }
}

/**
 * A small piece to try the gap with, flat on the plate: the part of the ground
 * along the sharpest bend of the track, `TEST.size` across. Null where it
 * touches no track.
 */
export const TEST = Object.freeze({ size: 90, thick: 3 });
export function fitTest(wasm: Wasm, g: Ground, site: GroundSite): Manifold | null {
  return withOwn((own) => {
    site = clearSite(wasm, own, g, site);
    const { joined, closed } = drawing(wasm, own), region = groundRegion(wasm, own, g, site), road = joined(site.track);
    if (!road) return null;
    const near = closed(road, g.gap + 0.3).toPolygons();
    const beside = (p: readonly number[]) => near.reduce((hit, ring) => hit !== within(p, ring), false);
    let best: { turn: number; at: Vec2 } | null = null;
    for (const ring of region.toPolygons()) {
      const walk = along(ring, 5), n = walk.length;
      if (n < 12) continue;
      const way = walk.map((p, i) => { const q = walk[(i + 1) % n]; return Math.atan2(q[1] - p[1], q[0] - p[0]); });
      walk.forEach((at, i) => {
        // How much it bends over the length of the test piece, where all of that lies along the track.
        let turn = 0;
        for (let k = -7; k <= 7; k++) {
          const j = (i + k + 2 * n) % n;
          if (!beside(walk[j])) return;
          const d = way[(j + 1) % n] - way[j];
          turn += Math.atan2(Math.sin(d), Math.cos(d));
        }
        if (!best || Math.abs(turn) > best.turn + 1e-3) best = { turn: Math.abs(turn), at };
      });
    }
    if (!best) return null;
    const { at } = best as { at: Vec2 };
    const part = own(region.intersect(own(wasm.CrossSection.circle(TEST.size / 2, 96).translate(at)))).decompose().map(own).sort((a, b) => b.area() - a.area())[0];
    if (!part) return null;
    const { min } = part.bounds();
    return own(part.extrude(TEST.thick)).translate([-min[0], -min[1], 0]);
  });
}

// What the cuts keep clear of: every hole, and how wide the widest is.
const cutClear = ({ holes, fence, stands }: Laid, g: Ground): [Vec2[], number] => [[...holes, ...fence.pegs, ...stands.flatMap((s) => s.pegs)], Math.max(g.plugSize, fence.hole, ...stands.map((s) => s.wide))];

/** How much material a ground takes, mm³: all of it, and the part that prints solid whatever the infill (its walls, top and bottom layers). */
export interface GroundBulk {
  volume: number;
  dense: number;
}
/** The top and bottom layers and the lines of a wall as slicers have them, mm. */
const PRINTED = Object.freeze({ layers: 1.8, lines: 0.9 });
/** Worked out from the plan, without building the pieces: its texture, its holes and the wall on its sides are left out. */
function bulkOf(own: Own, g: Ground, { region, deck, ledge, top, foot, fence, lie, from }: Laid, pieces: readonly CrossSection[]): GroundBulk {
  const relief = loadRelief(g.hills), box = region.bounds();
  let volume = 0, dense = 0;
  const t = isFlat(relief) && isLevel(lie) ? null : terrain(hillsBy({ ...g, rockRough: 0 }, fence), relief, [box.min[0], box.min[1], box.max[0], box.max[1]], lie.lines, lie.under, lowestHill(from), lie.fall, lie.slopes);
  const open = g.hollow ? (Math.max(0, g.ribEvery - g.ribs) / g.ribEvery) ** 2 : 0;
  // Which of the fine grid's cells are hills: those are solid.
  const cells: Vec2[] = [], CELLS = 4;
  if (t) { const { i0, j0, cols, moved } = t.grid; moved.forEach((v, k) => { if (v > 0.5) cells.push([((k % cols) + i0) * CELLS, (Math.floor(k / cols) + j0) * CELLS]); }); }
  const round = (part: CrossSection) => part.toPolygons().reduce((s, r) => s + r.reduce((l, p, i) => l + Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1]), 0), 0);
  for (const piece of pieces)
    for (const [part, height] of [[ledge ? own(piece.intersect(deck)) : piece, top], [ledge && own(piece.intersect(ledge)), foot]] as const) {
      if (!part || part.isEmpty()) continue;
      const area = part.area(), skin = Math.min(g.skin, height), hollow = g.hollow && height - skin >= 1, room = hollow ? own(part.offset(-g.wall, 'Miter', 2)) : null;
      const over = cells.length ? insideOf(part.toPolygons() as Ring[]) : null, hills = over ? cells.filter(over) : [], hill = Math.min(area, hills.length * CELLS * CELLS);
      const rooms = room ? Math.max(0, room.area() - hill) * open : 0, solid = area - hill - rooms;
      const rise = hills.reduce((s, [x, y]) => s + t!.height(x, y), 0) * CELLS * CELLS;
      volume += area * height - rooms * (height - skin) + rise;
      // Ribs and rims are lines from side to side; a hill, and ground that is not hollow, is filled.
      const layers = Math.min(height, PRINTED.layers), walls = round(part) * PRINTED.lines * (height - layers);
      dense += rooms * Math.min(skin, layers) + (hollow ? solid * height : solid * layers + walls) + hill * layers * 1.15;
    }
  return { volume, dense: Math.min(volume, dense) };
}

/** The plan of a ground: its pieces' outlines and numbers, without building them. */
export function planGround(wasm: Wasm, g: Ground, site: GroundSite, plate: PlateSize | null) {
  return withOwn((own) => {
    const laid = layOut(wasm, own, g, site, plate), { region, top, fence, holes, from, lie, ledge, wires, stands, missed } = laid, { pieces } = cutGround(own, wasm, g, region, plate, ...cutClear(laid, g));
    const road = g.kind === 'outside' && g.toTable ? drawing(wasm, own).joined(laid.site.track) : null, whole = road && enclosed(wasm, own, drawing(wasm, own).closed(road, g.gap)), table = whole ? tableOf(g, whole) : [];
    return { top, lowest: lowestHill(from), lie, stands: stands.map(({ id, z }) => ({ id, z })), missed, table: table.length ? { ...tableCorners(g, table), off: !own(own(whole!.subtract(own(new wasm.CrossSection([table], 'EvenOdd')))).offset(-0.5, 'Miter', 2)).isEmpty() } : null, bulk: bulkOf(own, g, laid, pieces), ledge: (ledge?.toPolygons() ?? []) as Ring[], wires: (wires?.toPolygons() ?? []) as Ring[], fence: { ...fence, kinds: fenceKinds(fence.places) }, outline: region.toPolygons() as Ring[], area: region.area(), plugs: holes, pieces: pieces.map((p, i) => ({ n: i + 1, outline: p.toPolygons() as Ring[], at: placeInside(wasm, own, p) })) };
  });
}
