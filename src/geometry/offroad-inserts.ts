// Inserts: single obstacles placed one by one on a piece, standing loose in
// the holes of the road. A row of them is one entry in a list; every entry has
// its own place, size and wheels. Their heights are parts of one height, so
// that a whole stage goes lower or higher for another car.
import { offroadSettings, type OffroadInput } from './offroad.ts';
import { insertModel, INSERT_MODELS, type InsertModel, type ModelShape } from './offroad-models.ts';
import { offroadPoint } from './offroad-site.ts';
import { offroadStrips, type Ground, type OffroadSite } from './offroad-surface.ts';
import type { Vec2 } from '../types.ts';

const { min, max, abs, cos, sin, hypot, PI } = Math;
export interface Insert {
  model: string;
  /** The middle of the row along the road, mm from the middle of the piece. */
  at: number;
  /** How many in a row, and from middle to middle, mm. */
  count: number;
  pitch: number;
  /** Height as a part of the height of the stage, and size of the model, %. */
  high: number;
  size: number;
  /** Turned on the road, degrees. */
  turn: number;
  /** both, outer, inner, or turns: one side after the other. */
  wheels: string;
  lanes: string;
  seed: number;
  /** The first and the last of a row are lower. */
  lead: boolean;
}
export const INSERT_DEFAULTS: Readonly<Insert> = Object.freeze({ model: 'log', at: 0, count: 1, pitch: 25, high: 100, size: 100, turn: 0, wheels: 'both', lanes: 'all', seed: 1, lead: true });
export const INSERT_LIMITS = Object.freeze({
  at: [-1000, 1000, 'The place of an obstacle', ' mm'], count: [1, 20, 'The number in a row', ''], pitch: [5, 300, 'The distance in a row', ' mm'],
  high: [10, 200, 'The height of an obstacle', ' %'], size: [40, 250, 'The size of an obstacle', ' %'], turn: [-90, 90, 'The turn of an obstacle', '°'], seed: [1, 9999, 'The shape number', ''],
} as const);
export const INSERT_WHEELS = Object.freeze([['both', 'Both wheels'], ['outer', 'Outside / left'], ['inner', 'Inside / right'], ['turns', 'Taking turns']] as const);
export const MAX_INSERTS = 24;

/** The list is kept as text in the settings of a piece. Anything it does not know is refused. */
export function readInserts(text: unknown): Insert[] {
  if (text === '' || text === undefined || text === null) return [];
  let list: unknown;
  try { list = JSON.parse(String(text)); } catch { throw Error('The list of obstacles cannot be read.'); }
  if (!Array.isArray(list) || list.length > MAX_INSERTS) throw Error(`A piece takes at most ${MAX_INSERTS} obstacles or rows of them.`);
  return list.map((raw) => {
    const x = { ...INSERT_DEFAULTS, ...(raw as Partial<Insert>) };
    if (!insertModel(x.model)) throw Error('Unknown obstacle.');
    for (const [key, [low, high, name, unit]] of Object.entries(INSERT_LIMITS) as [keyof typeof INSERT_LIMITS, readonly [number, number, string, string]][])
      if (!Number.isFinite(x[key]) || x[key] < low || x[key] > high) throw Error(`${name} must be between ${low} and ${high}${unit}.`);
    if (!Number.isInteger(x.count) || !Number.isInteger(x.seed)) throw Error('The number in a row must be a whole number.');
    if (!INSERT_WHEELS.some(([id]) => id === x.wheels) || typeof x.lead !== 'boolean' || !/^(all|[1-8](,[1-8])*)$/.test(x.lanes)) throw Error('Unknown setting of an obstacle.');
    return Object.fromEntries(Object.keys(INSERT_DEFAULTS).map((key) => [key, x[key as keyof Insert]])) as unknown as Insert;
  });
}
/** As short as it can be: only what differs from the usual. */
export const writeInserts = (list: readonly Insert[]) =>
  list.length ? JSON.stringify(list.map((x) => Object.fromEntries((Object.keys(INSERT_DEFAULTS) as (keyof Insert)[]).filter((key) => key === 'model' || x[key] !== INSERT_DEFAULTS[key]).map((key) => [key, x[key]])))) : '';

/** How far from the middle of the piece one of these, or a whole row, can stand, mm; below 0 where it is too long for the piece. */
export const roomFor = (q: Insert, length: number) => length / 2 - (insertModel(q.model)!.long * q.size) / 200 - 1 - ((q.count - 1) * q.pitch) / 2;
/** One thing on the road. */
export interface PlacedInsert {
  /** Its number in the list, and which of the row it is. */
  entry: number;
  nth: number;
  model: InsertModel;
  shape: ModelShape;
  /** Its middle along and across the road, and the strip it stays on. */
  s: number;
  v: number;
  from: number;
  to: number;
  /** Which edges of that strip lie along a slot. */
  slots: [boolean, boolean];
  /** Its middle and its turn on the drawing of the piece. */
  x: number;
  y: number;
  c: number;
  d: number;
  r: number;
}
const SLOT_LIP = 0.8, SLOT_SLOPE = 1.2;
/** Every single thing of a piece, `top` mm high at 100 %. What does not fit on the piece is left out. */
export function placeInserts(p: OffroadInput, site: OffroadSite, top: number): PlacedInsert[] {
  const o = offroadSettings(p), out: PlacedInsert[] = [], L = site.length;
  readInserts(o.offroadInserts).forEach((q, entry) => {
    const model = insertModel(q.model)!, size = q.size / 100;
    for (let nth = 0; nth < q.count; nth++) {
      const s = q.at + (nth - (q.count - 1) / 2) * q.pitch, half = (model.long * size) / 2 + 1;
      if (abs(s) > L / 2 - half) continue;
      const wheels = q.wheels === 'turns' ? (nth % 2 ? 'inner' : 'outer') : q.wheels, end = q.lead && q.count > 2 && (!nth || nth === q.count - 1);
      const high = max(1, top * (q.high / 100) * (model.high ?? 1) * (end ? 0.65 : 1));
      offroadStrips({ ...o, offroadLanes: q.lanes, offroadWheels: wheels, offroadWidth: 'road' }, site, s).forEach(({ from, to, lanes }, strip) => {
        const slots: [boolean, boolean] = [from > -site.half + 0.01 && site.lanes(s).some((v) => v < from && from - v < site.gutter + o.offroadFree + 0.1), site.lanes(s).some((v) => v > to && v - to < site.gutter + o.offroadFree + 0.1)];
        // Under the wheel; between two lanes in the middle, for the wheels of both.
        let v = (from + to) / 2;
        if (!model.across && lanes.length === 1) {
          const lane = site.lanes(s)[lanes[0]], sign = v > lane ? 1 : -1, reach = min((to - from) / 2, model.long * 0.5 * size);
          v = min(to - reach, max(from + reach, lane + (sign * o.offroadTrack) / 2));
        }
        const a = (q.turn * PI) / 180, free = (model.across ? 0.4 : 0.2), edges: Vec2 = [from - v + (slots[0] ? 0 : free), to - v - (slots[1] ? 0 : free)], near = min(-edges[0], edges[1]);
        // A stone lies round its middle, so it has as much room on both sides.
        const room: Vec2 = model.across ? edges : [-near, near];
        // Turned, a log still reaches from slot to edge: it is cut off there.
        const long = model.across && a ? 1 / max(0.3, cos(a)) + 0.4 * abs(sin(a)) : 1;
        const shape = model.shape({ high, size, room: [room[0] * long, room[1] * long], seed: q.seed * 31 + nth * 7 + strip * 3, rough: o.offroadRough / 100 });
        const [x, y] = offroadPoint(site, s, v), turn = -a - (site.radius ? s / site.radius : 0);
        out.push({ entry, nth, model, shape, s, v, from, to, slots, x, y, c: cos(turn), d: sin(turn), r: max(...shape.outline.map(([i, j]) => hypot(i, j))) });
      });
    }
  });
  return out;
}
/** How high one of them is at a place of the piece, and what it is made of; below 0 beside it. */
export function insertAt(q: PlacedInsert, x: number, y: number, v: number): readonly [number, number] {
  const dx = x - q.x, dy = y - q.y;
  if (dx * dx + dy * dy > q.r * q.r || v < q.from || v > q.to) return [-1, 0];
  const [h, stuff] = q.shape.up(dx * q.c + dy * q.d, dy * q.c - dx * q.d);
  if (h < 0) return [-1, 0];
  // Down to the slot on the side that faces it.
  const beside = min(q.slots[0] ? v - q.from : Infinity, q.slots[1] ? q.to - v : Infinity);
  return [min(h, SLOT_LIP + beside * SLOT_SLOPE), stuff];
}
/** The road with its inserts, as every other ground: 0 where there is none. */
export function insertsGround(p: OffroadInput, site: OffroadSite, top: number): Ground {
  const all = placeInserts(p, site, top), side = 12, squares = new Map<number, PlacedInsert[]>();
  for (const q of all) for (let i = Math.floor((q.s - q.r) / side); i <= Math.floor((q.s + q.r) / side); i++) { const here = squares.get(i); if (here) here.push(q); else squares.set(i, [q]); }
  return (s, v) => {
    let best = 0, made = 0;
    const [x, y] = offroadPoint(site, s, v);
    for (const q of squares.get(Math.floor(s / side)) ?? []) { const [h, stuff] = insertAt(q, x, y, v); if (h > best) { best = h; made = stuff; } }
    return [best, made];
  };
}
export { INSERT_MODELS };
