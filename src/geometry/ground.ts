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
import { FENCE_DEFAULTS, FENCE_LIMITS, FENCE_LISTS, NO_FENCE, fenceKinds, layFence, type FencePlan, type GroundFence } from './ground-fence.ts';
import { HILL_DEFAULTS, HILL_LIMITS, ROCKS, bend, hillsOver, linesOf, lowestHill, markRock, type HillSettings } from './ground-hills.ts';
import { isFlat, loadRelief, type SavedRelief } from './relief.ts';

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

export interface Ground extends GroundFence, HillSettings {
  id: string;
  name: string;
  kind: GroundKind;
  /** Inside the track: a place in the loop it fills. */
  at: Vec2;
  /** An area you draw: its corners. */
  points: Vec2[];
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
  texture: string;
  textureScale: number;
  textureJoint: number;
  textureDepth: number;
  /** Turns the texture, degrees. */
  textureAngle: number;
  wear: number;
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
  /** The heights and rock painted on it; null: flat. */
  hills: SavedRelief | null;
}
export const GROUND_DEFAULTS: Readonly<Omit<Ground, 'id' | 'name'>> = Object.freeze({
  kind: 'inside',
  at: [0, 0] as Vec2,
  points: [] as Vec2[],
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
  texture: 'gravel',
  textureScale: TEXTURE_DEFAULTS.textureScale,
  textureJoint: TEXTURE_DEFAULTS.textureJoint,
  textureDepth: TEXTURE_DEFAULTS.textureDepth,
  textureAngle: 0,
  wear: 0,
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
  ...FENCE_DEFAULTS,
  ...HILL_DEFAULTS,
  hills: null,
});
const [scale, joint, depth] = (['textureScale', 'textureJoint', 'textureDepth'] as const).map((k) => TEXTURE_LIMITS[k]);
/** What a number may be, its name and its unit: for the page and for a layout file. */
export const GROUND_LIMITS = Object.freeze({
  width: [5, 1000, 'Width of the strip', 'mm'],
  tableWidth: [100, 10000, 'Table, left to right', 'mm'],
  tableDepth: [100, 10000, 'Table, front to back', 'mm'],
  tableX: [-5000, 5000, 'Move the table sideways', 'mm'],
  tableY: [-5000, 5000, 'Move the table up or down', 'mm'],
  gap: [0, 5, 'Gap to the track', 'mm'],
  buildingGap: [0, 20, 'Gap to buildings', 'mm'],
  height: [1.6, 100, 'Height', 'mm'],
  textureScale: [scale[0], scale[1], 'Texture size', '%'],
  textureJoint: [joint[0], joint[1], 'Joint width', 'mm'],
  textureDepth: [depth[0], depth[1], 'Joint depth', 'mm'],
  textureAngle: [-90, 90, 'Turn the texture', '°'],
  wear: [WEAR_LIMITS[0], WEAR_LIMITS[1], 'Wear', '%'],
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
  if (!Number.isInteger(g.fenceGates)) throw Error('Gates: a whole number.');
  if (!ROCKS.some(([id]) => id === g.rockKind)) throw Error('Choose the rock from the list.');
  loadRelief(g.hills);
  g.texture = checkFloor(g.texture);
  if (!GROUND_TEXTURES.some(([id]) => id === g.texture)) throw Error('Choose a ground texture from the list.');
  const place = (p: any) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6);
  if (!place(g.at) || !Array.isArray(g.points) || g.points.length > 500 || !g.points.every(place)) throw Error('Invalid ground in the layout file.');
  if (g.kind === 'area' && g.points.length < 3) throw Error('An area needs at least three corners.');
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
  /** Clips and supports that reach out past the road. */
  hardware?: Ring[];
  buildings?: Ring[];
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
    const whole = own(new CrossSection(kept!.toPolygons().filter((r) => twice(r) > 0), 'Positive'));
    if (g.toTable) {
      const { min, max } = whole.bounds(),
        x = (min[0] + max[0]) / 2 + g.tableX, y = (min[1] + max[1]) / 2 + g.tableY, w = g.tableWidth / 2, d = g.tableDepth / 2;
      region = own(new CrossSection([[[x - w, y - d], [x + w, y - d], [x + w, y + d], [x - w, y + d]]], 'Positive'));
    } else region = grown(whole, g.width);
    region = own(region.subtract(whole));
  } else region = own(new CrossSection([g.points], 'EvenOdd'));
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

/** How high its top is: level with the lowest road beside it, or its own height. */
export function groundTop(wasm: Wasm, own: Own, g: Ground, region: CrossSection, site: GroundSite): number {
  if (!g.levelWithRoad || !site.tops) return g.height;
  const near = own(region.offset(g.gap + 1.5, 'Round', 2, SMOOTH));
  let top = Infinity;
  site.track.forEach((ring, i) => {
    if (site.tops![i] >= top || ring.length < 3) return;
    if (!own(near.intersect(own(new wasm.CrossSection([forward(ring)], 'Positive')))).isEmpty()) top = site.tops![i];
  });
  return Number.isFinite(top) ? top : g.height;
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

/** Where the ground is cut, and its pieces on the plan, numbered from the bottom left, row by row. */
/** From this height up a ground moves as one where it has hills: below its joints and its holes. */
const movesFrom = (g: Ground, top: number, plugs: boolean, fence: FencePlan) => Math.min(top - Math.min(1.5, top / 2), ...(plugs ? [top - Math.min(g.plugDepth, top - UNDER)] : []), ...(fence.pegs.length ? [fence.base - fence.deep] : []));
/** What a ground with hills stays level along: the track, its fence and the buildings; and under what. */
export function staysLevel(site: GroundSite, fence: Pick<FencePlan, 'places'>) {
  const around = fence.places.map((p): [number, number, number, number] => { const t = (p.turn * Math.PI) / 180; return [p.at[0], p.at[1], p.at[0] + p.len * Math.cos(t), p.at[1] + p.len * Math.sin(t)]; });
  return { lines: [...linesOf([...site.track, ...(site.hardware ?? []), ...(site.buildings ?? [])]), ...around], under: site.buildings ?? [] };
}
/** Its hills, a fence never up to its boards in one. */
export const hillsBy = (g: Ground, fence: Pick<FencePlan, 'places'>): Ground => (fence.places.length ? { ...g, hillFlat: Math.max(g.hillFlat, g.fencePost / 2 + 6) } : g);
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
  let best: { score: number; xs: number[]; ys: number[] } | null = null;
  for (const [rx, ry] of long === short ? [[long, short]] : [[long, short], [short, long]]) {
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
export function buildGround(wasm: Wasm, g: Ground, site: GroundSite, plate: PlateSize | null, { plain = false, only }: { plain?: boolean; only?: number } = {}): GroundPiece[] {
  const { Manifold } = wasm;
  const out: GroundPiece[] = [];
  try {
    withOwn((own) => {
      const region = groundRegion(wasm, own, g, site),
        top = groundTop(wasm, own, g, region, site);
      if (!(top >= GROUND_LIMITS.height[0])) throw Error('The ground is too thin here: give it a height of its own, at least ' + GROUND_LIMITS.height[0] + ' mm.');
      const fence = groundFence(wasm, own, g, region, site, top, plate),
        holes = plugPlaces(wasm, own, g, region, site, fence),
        { pieces, xs, ys } = cutGround(own, wasm, g, region, plate, [...holes, ...fence.pegs], Math.max(g.plugSize, fence.hole));
      // A hole right on a seam would come out in two halves.
      const clear = (p: Vec2) => ![...xs.map((u) => p[0] - u), ...ys.map((u) => p[1] - u)].some((d) => d > -g.plugSize / 2 - 1 && d < g.plugSize / 2 + 1),
        plugs = holes.filter(clear);
      const deep = Math.min(g.plugDepth, top - UNDER);
      const relief = loadRelief(g.hills), level = isFlat(relief) ? null : staysLevel(site, fence), from = movesFrom(g, top, plugs.length > 0, fence);
      const skin = Math.min(g.skin, top), hollow = g.hollow && top - skin >= 1;
      const kerb = g.kerb > 0 ? own(region.offset(-g.kerb, 'Round', 2, SMOOTH)) : null;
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
        if (only !== undefined && n !== only) return;
        const near = (r: number) => (p: Vec2) => p[0] > box.min[0] - r && p[0] < box.max[0] + r && p[1] > box.min[1] - r && p[1] < box.max[1] + r;
        const here = plugs.filter(near(0));
        // The fence needs every one of its holes: on a seam each piece has its half.
        const pegs = fence.pegs.filter(near(fence.hole));
        let solid = own(shape.extrude(top));
        const hills = level && hillsOver(wasm, own, hillsBy(g, fence), relief, [box.min[0], box.min[1], box.max[0], box.max[1]], level.lines, level.under, lowestHill(from));
        // Its number where there is most room; none on a piece too small for it.
        const text = String(n), high = NUMBER.height, wide = textWidth(text, high);
        const at = placeInside(wasm, own, shape, 2);
        const number = g.numbers && Number.isFinite(at[0]) ? own(own(textShape(wasm, own, text, high).translate([-wide / 2, -high / 2])).mirror([1, 0])) : null;
        const pad = number && own(own(wasm.CrossSection.square([wide + 2 * NUMBER.pad, high + 2 * NUMBER.pad], true)).translate(at));
        const numbered = !!pad && own(pad.subtract(shape)).isEmpty();
        if (hollow) {
          let room = own(shape.offset(-g.wall, 'Miter', 2));
          if (ribs && !room.isEmpty()) room = own(room.subtract(ribs));
          if (numbered && !room.isEmpty()) room = own(room.subtract(pad!));
          if (here.length && !room.isEmpty()) room = own(room.subtract(own(wasm.CrossSection.union(rings(g.plugSize / 2 + 2, here)))));
          if (pegs.length && !room.isEmpty()) room = own(room.subtract(own(wasm.CrossSection.union(rings(fence.hole / 2 + 2, pegs)))));
          // A hill is solid: under a slope the top would have nothing to bridge to. The slicer's infill holds it.
          if (hills?.moved && !room.isEmpty()) room = own(room.subtract(own(hills.moved.offset(2, 'Miter', 2))));
          // Corners too small to matter stay filled.
          if (!room.isEmpty()) room = own(own(room.offset(-0.5, 'Miter', 2)).offset(0.5, 'Miter', 2));
          if (!room.isEmpty()) solid = own(solid.subtract(own(own(room.extrude(top - skin + 1)).translate([0, 0, -1]))));
        }
        if (g.texture !== 'plain' && !plain) {
          // To its very edge: the joints run on into the next piece.
          let area = own(shape.offset(FLOOR_CLEAR + 0.01, 'Miter', 2));
          if (kerb) area = own(area.intersect(own(kerb.offset(FLOOR_CLEAR, 'Miter', 2))));
          if (hills?.mask) area = own(area.subtract(hills.mask));
          if (!area.isEmpty()) {
            // Turned by turning everything else the other way, and back again.
            const by = g.textureAngle, laid = by ? own(solid.rotate([0, 0, -by])) : solid;
            const done = floorFinish(wasm, own, laid, by ? own(area.rotate(-by)) : area, top, g, g.texture, 1, { thick: skin });
            solid = by ? own(done.rotate([0, 0, by])) : done;
          }
        }
        if (kerb && g.kerbHeight > 0) {
          const strip = own(shape.subtract(kerb));
          if (!strip.isEmpty()) solid = own(solid.add(own(own(strip.extrude(g.kerbHeight + UNDER)).translate([0, 0, top - UNDER]))));
        }
        if (here.length) solid = own(solid.subtract(own(own(own(wasm.CrossSection.union(rings(g.plugSize / 2, here))).extrude(deep + g.kerbHeight + 1)).translate([0, 0, top - deep]))));
        if (pegs.length) solid = own(solid.subtract(own(own(own(wasm.CrossSection.union(rings(fence.hole / 2, pegs))).extrude(fence.deep + 1 + top + g.kerbHeight - fence.base)).translate([0, 0, fence.base - fence.deep]))));
        if (numbered) solid = own(solid.subtract(own(own(own(number!.translate(at)).extrude(NUMBER.deep + 1)).translate([0, 0, -1]))));
        if (hills) solid = bend(own, hills.mask ? markRock(own, solid, hills.mask, from) : solid, hills, from, plain);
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

/** The plan of a ground: its pieces' outlines and numbers, without building them. */
export function planGround(wasm: Wasm, g: Ground, site: GroundSite, plate: PlateSize | null) {
  return withOwn((own) => {
    const region = groundRegion(wasm, own, g, site), top = groundTop(wasm, own, g, region, site), fence = groundFence(wasm, own, g, region, site, top, plate), holes = plugPlaces(wasm, own, g, region, site, fence), { pieces } = cutGround(own, wasm, g, region, plate, [...holes, ...fence.pegs], Math.max(g.plugSize, fence.hole));
    return { top, lowest: lowestHill(movesFrom(g, top, holes.length > 0, fence)), fence: { ...fence, kinds: fenceKinds(fence.places) }, outline: region.toPolygons() as Ring[], area: region.area(), plugs: holes, pieces: pieces.map((p, i) => ({ n: i + 1, outline: p.toPolygons() as Ring[], at: placeInside(wasm, own, p) })) };
  });
}
