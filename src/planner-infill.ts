// A building that fills the inside of a bend or of a loop of the track: the
// bends the track has, the settings, and the building made of the outline that
// geometry/bend-infill.ts finds. Its walls are straight and its corners at most
// square, as any building on a drawn outline, so it opens in Buildings as one.
import { INFILL, bendInfill, mostWalls, type Infill } from './geometry/bend-infill.ts';
import { validateBuilding } from './geometry/building.ts';
import { trackOutline } from './geometry/ground.ts';
import { scaleBuilding, type ModelScale } from './geometry/model-scale.ts';
import { withBuilding } from './geometry/thickness.ts';
import { bendBeside, type TrackBend } from './planner-bends.ts';
import { toPlan, type AnyBuilding, type BuildingPose, type PlacedBuilding } from './planner-buildings.ts';
import type { Ring, Vec2, Wasm } from './types.ts';

export interface InfillLoop { ring: Ring; area: number; at: Vec2 }
/** What can be filled: a bend, by its place among the bends, or a loop. */
export type InfillTarget = { kind: 'bend'; bend: TrackBend } | { kind: 'loop'; loop: InfillLoop };
export interface InfillSettings {
  gap: number; deep: number; width: number; walls: number;
  storeys: number; height: number; roof: 'flat' | 'hip' | 'sawtooth' | 'dome'; pitch: number; texture: string; windows: boolean; door: boolean; scale: ModelScale;
}
export const INFILL_ROOFS = Object.freeze([['flat', 'Flat'], ['hip', 'Sloping up from every wall'], ['sawtooth', 'Sawtooth'], ['dome', 'Dome']] as const);
/** The ranges of the settings; lengths are of the table, whatever the scale. */
export const INFILL_LIMITS = Object.freeze({ gap: [0, 200], deep: [20, INFILL.most], width: [0, INFILL.most], walls: [2, 32], pitch: [10, 45] } as const);
/** How far the base of a drawn building stands out past its walls, mm at every scale; and the shortest wall made, mm at 1:32. */
const LEDGE = 3, SHORTEST = 12;
export const STOREY = Object.freeze([30, 180] as const);
const deg = (r: number) => (r * 180) / Math.PI;
const mm = (v: number) => String(Math.round(v * 10) / 10);

/** The bends of the track to put a building in, the widest turn first: the inside of each that turns far enough. In the engine, with the outline of the whole track. */
export function trackBends(rings: readonly Ring[], outside = false): TrackBend[] {
  const found: TrackBend[] = [];
  // One ring at a time; round a loop the track is on the other side of the edge.
  for (const ring of rings) { const hole = ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0; ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], at = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05 || found.some((b) => on(b, at))) return;
    const seen = bendBeside(at, [ring], 0.3, true), bend = seen && { ...seen, outside: seen.outside !== hole };
    if (bend && !found.some((b) => Math.hypot(b.centre[0] - bend.centre[0], b.centre[1] - bend.centre[1]) < 1 && Math.abs(b.radius - bend.radius) < 1 && Math.abs(b.from - bend.from) < 0.05)) found.push(bend);
  }); }
  return found.filter((b) => outside || (!b.outside && deg(b.to - b.from) >= INFILL.bend)).sort((a, b) => b.to - b.from - (a.to - a.from));
}
const on = (b: TrackBend, at: readonly number[]) => {
  if (Math.abs(Math.hypot(at[0] - b.centre[0], at[1] - b.centre[1]) - b.radius) > 0.6) return false;
  const t = Math.atan2(at[1] - b.centre[1], at[0] - b.centre[0]);
  return [t - 4 * Math.PI, t - 2 * Math.PI, t, t + 2 * Math.PI, t + 4 * Math.PI].some((q) => q > b.from - 0.01 && q < b.to + 0.01);
};
/** The bends of a layout, for the list. In the engine. */
export const infillBends = (wasm: Wasm, track: Ring[]) => trackBends(trackOutline(wasm, track));

/** How large a target is, in words. */
export const targetText = (t: InfillTarget) => t.kind === 'bend' ? Math.round(deg(t.bend.to - t.bend.from)) + '°, ' + Math.round(t.bend.radius) + ' mm radius inside' : boxText(t.loop.ring);
const boxText = (r: Ring) => { const span = (k: 0 | 1) => Math.round(Math.max(...r.map((p) => p[k])) - Math.min(...r.map((p) => p[k]))); return span(0) + ' × ' + span(1) + ' mm inside'; };
/** The settings to begin with. */
export function infillStart(t: InfillTarget, scale: ModelScale = 32): InfillSettings {
  const k = 32 / scale, gap = Math.round(10 * k), radius = t.kind === 'bend' ? t.bend.radius - gap - LEDGE : 200;
  return {
    gap, deep: Math.max(20, Math.round(Math.min(radius, 130 * k))), width: 0, walls: Math.max(2, Math.min(10, mostWalls(radius, 40 * k))),
    storeys: 2, height: Math.max(STOREY[0], Math.round(56 * k)), roof: 'flat', pitch: 25, texture: 'brick', windows: true, door: true, scale,
  };
}
export const isInfillField = (key: string | undefined) => !!key && key.startsWith('fill-');
export function withInfill(s: InfillSettings, key: string, value: string | boolean): InfillSettings {
  const name = key.slice(5) as keyof InfillSettings, next = { ...s, [name]: ['roof', 'texture'].includes(name) || typeof value === 'boolean' ? value : value === '' ? (name === 'width' ? 0 : NaN) : Number(value) };
  // Another scale: the heights and distances go with it; the depth and the width are of the table.
  if (name === 'scale') for (const q of ['gap', 'height'] as const) next[q] = Math.max(q === 'height' ? STOREY[0] : 0, Math.round((s[q] * s.scale) / next.scale));
  return next;
}
function checkInfill(s: InfillSettings, t: InfillTarget) {
  const k = 32 / s.scale, within = (key: keyof typeof INFILL_LIMITS, name: string, unit = ' mm') => { const [a, b] = INFILL_LIMITS[key]; if (!(s[key] >= a && s[key] <= b)) throw Error(name + ' is ' + a + ' to ' + b + unit + '.'); };
  within('gap', 'The gap to the track');
  if (t.kind === 'bend') { within('deep', 'How far it goes into the bend'); within('width', 'The width', ' mm, or 0 for all the room there is'); if (s.width && s.width < 20) throw Error('The width is at least 20 mm, or 0 for all the room there is.'); }
  if (!Number.isInteger(s.walls)) throw Error('Choose a whole number of walls in a half turn.');
  within('walls', 'The number of walls in a half turn', '');
  if (!Number.isInteger(s.storeys) || s.storeys < 1 || s.storeys > 4) throw Error('The building has 1 to 4 storeys.');
  // A drawn building's storeys have the same range at every scale.
  if (!(s.height >= STOREY[0] && s.height <= STOREY[1])) throw Error('A storey is ' + STOREY[0] + ' to ' + STOREY[1] + ' mm high.');
  if (s.roof !== 'flat' && s.roof !== 'dome') within('pitch', 'The slope of the roof', '°');
  const radius = t.kind === 'bend' ? t.bend.radius - s.gap - LEDGE : Infinity, most = mostWalls(radius, SHORTEST * k);
  if (s.walls > most && most >= INFILL_LIMITS.walls[0]) throw Error('In this bend the walls would be shorter than ' + mm(SHORTEST * k) + ' mm: choose at most ' + most + ' in a half turn.');
}
/** The building and its place on the plan. In the engine. Throws what cannot be, with what to change. */
export function fillBend(wasm: Wasm, { track, taken, target, settings: s }: { track: Ring[]; taken: Ring[]; target: InfillTarget; settings: InfillSettings }): { building: AnyBuilding; pose: BuildingPose; outline: Vec2[] } {
  checkInfill(s, target);
  const k = 32 / s.scale, bends = trackBends(trackOutline(wasm, track), true);
  let bend: number | undefined;
  if (target.kind === 'bend') {
    const b = target.bend;
    bend = bends.findIndex((q) => !q.outside && Math.hypot(q.centre[0] - b.centre[0], q.centre[1] - b.centre[1]) < 2 && Math.abs(q.radius - b.radius) < 2);
    if (bend < 0) throw Error('This bend is no longer there. Choose another one.');
  }
  const got = bendInfill(wasm, { track, taken, bends, bend, at: target.kind === 'loop' ? target.loop.at : undefined, gap: s.gap, ledge: LEDGE, deep: s.deep, width: s.width, walls: s.walls, least: SHORTEST * k });
  const building = infillBuilding(got, s), pose = poseOf(got, building);
  return { building, pose, outline: got.points.map((p) => at(got, p)) };
}
const at = (f: Infill, [x, y]: readonly number[]): Vec2 => [f.x + x * Math.cos(f.a) - y * Math.sin(f.a), f.y + x * Math.sin(f.a) + y * Math.cos(f.a)];
/** The place that puts the outline just where it was found. */
function poseOf(f: Infill, building: AnyBuilding): BuildingPose {
  const zero: PlacedBuilding = { id: '', name: '', building, pose: { x: 0, y: 0, a: 0 } } as unknown as PlacedBuilding, first = withBuilding(building as never, () => toPlan(zero, (building as unknown as { points: Vec2[] }).points[0]));
  const [x, y] = at(f, [f.points[0][0] - first[0], f.points[0][1] - first[1]]);
  return { x, y, a: f.a };
}
function infillBuilding(f: Infill, s: InfillSettings): AnyBuilding {
  const k = 32 / s.scale;
  const plain = scaleBuilding(validateBuilding({ kind: 'footprint', shape: 'rectangle', width: 200, depth: 150 }), s.scale);
  const upper = Array.from({ length: s.storeys - 1 }, () => ({ height: s.height, wallTexture: s.texture }));
  const bare = { ...plain, shape: 'custom', points: f.points, height: s.height, upper, wallTexture: s.texture, roofShape: s.roof, ...(['hip', 'sawtooth'].includes(s.roof) && { pitch: s.pitch }), ...(s.roof === 'dome' && { domeRise: Math.round(18 * k) }), openings: [] };
  const checked = validateBuilding(bare) as unknown as AnyBuilding & { points: Vec2[] };
  const walls = checked.points.map((p, i) => { const q = checked.points[(i + 1) % checked.points.length]; return { id: 'edge-' + (i + 1), l: Math.hypot(q[0] - p[0], q[1] - p[1]), back: (p[1] + q[1]) / 2 }; });
  // The door in the longest wall away from the track; windows as evenly as they go in the rest.
  const door = s.door && [...walls].filter((w) => w.l >= 40 * k).sort((p, q) => q.l - p.l)[0], high = Math.min(24 * k, s.height - 30 * k), sill = Math.min(16 * k, (s.height - high) / 2);
  const holes = (ground: boolean, apart: number) => walls.flatMap((w): object[] => {
    const n = Math.floor((w.l - 14 * k) / (apart * k)), out: object[] = [], doors = ground && door && w.id === door.id;
    const round = (v: number) => Math.round(v * 100) / 100, step = n ? (w.l - 14 * k) / n : 0;
    if (doors) out.push({ wall: w.id, type: 'door', at: round(w.l / 2), width: round(18 * k), height: round(Math.min(44 * k, s.height - 12 * k)), frame: false, leaf: 'planks' });
    if (s.windows && high >= 10 * k) for (let i = 0; i < n; i++) {
      const x = 7 * k + (i + 0.5) * step;
      if (doors && Math.abs(x - w.l / 2) < 24 * k) continue;
      out.push({ wall: w.id, type: 'window', at: round(x), width: round(14 * k), height: round(high), sill: round(sill), across: 2, up: 2, frame: false, sash: 'casement' });
    }
    return out;
  });
  // At most 64 openings a storey: further apart until they are.
  const spread = (ground: boolean) => { let apart = 26; while (holes(ground, apart).length > 64) apart += 4; return holes(ground, apart); };
  return validateBuilding({ ...checked, openings: spread(true), upper: (checked as unknown as { upper: object[] }).upper.map((u) => ({ ...u, openings: spread(false) })) }) as unknown as AnyBuilding;
}
