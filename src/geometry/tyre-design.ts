// A slot car tyre to cast: its size on the rim, the rim, its tread, the
// rubber and the mould. This file holds the settings, their limits and the
// sums; tyre-tread.ts makes the tread and tyre-mould.ts the parts to print.
//
// Sizes are those of the tyre on its rim, as you measure them on a car. Most
// rims have a ridge round their middle, and the tyre a channel inside that
// drops over it. The cast tyre is a little smaller inside than the rim.
// Stretched over it, its wall gets thinner and its outside grows, so it is
// cast to another size.
import { checkTread, SLICK, type Tread } from './tyre-tread.ts';
import type { Vec2 } from '../types.ts';

export interface TyreRim {
  /**
   * ridge: raised round its middle, as most are. air: that ridge with a trough
   * in it, so two rings carry the tyre. edges: raised at both edges. flat: neither.
   */
  kind: 'ridge' | 'air' | 'edges' | 'flat';
  /** Over the ridge, as makers give it, mm. */
  diameter: number;
  width: number;
  /** How wide the ridge is; with two, each of them. */
  ridgeWidth: number;
  /** How far it stands out above the rest of the rim. */
  ridgeHeight: number;
  /** How far the ridge lies from the middle, to the outside of the car. */
  ridgeOff: number;
  /** The trough of an air rim: its width at the top, its depth below the ridge, how far its walls lean, degrees. */
  airWidth: number;
  airDepth: number;
  airSlope: number;
  axle: number;
}
export interface TyreRubber {
  kind: 'urethane' | 'silicone';
  /** Shore A. */
  hardness: number;
  /** How much it shrinks as it sets, %. */
  shrink: number;
  /** g/ml. */
  density: number;
  /** Parts by weight of the second bottle to 100 of the first. */
  ratio: number;
}
export interface TyreMould {
  /** Cast in the print itself, or in silicone poured round a printed tyre. */
  way: 'print' | 'silicone';
  /** What stands in the middle: a printed core, or the rim itself. */
  middle: 'core' | 'rim';
  count: number;
  /** The block with the road face, in one piece or two halves. */
  split: 'auto' | 'one' | 'two';
  /** Rubber to sand off, all round, mm. */
  truing: number;
  /** Rubber above the tyre, to cut off, mm. */
  cut: number;
  wall: number;
  /** Between parts that fit into each other, mm. */
  play: number;
  /** The width of a printed line, mm. */
  line: number;
  /** One core a little smaller and one a little larger. */
  spares: boolean;
  hub: boolean;
  /** The screw or axle through the sanding hub, mm. */
  hubBore: number;
}
export interface TyreDesign {
  version: 1;
  diameter: number;
  width: number;
  /** How much lower the road face is at its edges than in the middle, mm. */
  crown: number;
  /** The rounding of its edges, mm. */
  shoulder: number;
  /** How far the sidewall you see bulges out, mm; the other one is flat. */
  bulge: number;
  rim: TyreRim;
  /** How much smaller the tyre is inside than the rim, %. */
  grip: number;
  /** Air rim: how much of the trough a rib in the tyre fills, %. At 100 it stands on the floor. */
  fill: number;
  tread: Tread;
  rubber: TyreRubber;
  mould: TyreMould;
}

/** Least, most and step of every number, in mm unless it says otherwise. */
export const TYRE_LIMITS = {
  diameter: [6, 80, 0.1], width: [2, 50, 0.1], crown: [0, 3, 0.1], shoulder: [0, 8, 0.1], bulge: [0, 2.5, 0.1], grip: [0, 15, 0.5],
  'rim.diameter': [3, 70, 0.1], 'rim.width': [1.5, 50, 0.1], 'rim.ridgeWidth': [0.5, 40, 0.1], 'rim.ridgeHeight': [0.2, 4, 0.05], 'rim.ridgeOff': [-15, 15, 0.1], 'rim.airWidth': [0.6, 40, 0.1], 'rim.airDepth': [0.2, 10, 0.1], 'rim.airSlope': [0, 60, 1], fill: [0, 100, 5], 'rim.axle': [1, 6, 0.01],
  'rubber.hardness': [10, 80, 1], 'rubber.shrink': [0, 5, 0.1], 'rubber.density': [0.8, 1.6, 0.01], 'rubber.ratio': [1, 200, 1],
  'mould.count': [1, 8, 1], 'mould.truing': [0, 2, 0.1], 'mould.cut': [0, 5, 0.1], 'mould.wall': [2.5, 15, 0.5], 'mould.play': [0, 0.6, 0.05], 'mould.line': [0.1, 1, 0.05], 'mould.hubBore': [1.5, 6, 0.1],
} as const satisfies Record<string, readonly [number, number, number]>;
export type TyreKey = keyof typeof TYRE_LIMITS;
/** What each number is called on the page and in messages. */
export const TYRE_NAMES: Record<TyreKey, string> = {
  diameter: 'Diameter', width: 'Width', crown: 'Crown', shoulder: 'Rounded edges', bulge: 'Bulge of the sidewall', grip: 'Grip',
  'rim.diameter': 'Rim diameter', 'rim.width': 'Rim width', 'rim.ridgeWidth': 'Ridge width', 'rim.ridgeHeight': 'Ridge height', 'rim.ridgeOff': 'Ridge off the middle', 'rim.airWidth': 'Trough width', 'rim.airDepth': 'Trough depth', 'rim.airSlope': 'Slope of its walls', fill: 'Rib fills the trough', 'rim.axle': 'Axle',
  'rubber.hardness': 'Hardness', 'rubber.shrink': 'Shrinks by', 'rubber.density': 'Weight per ml', 'rubber.ratio': 'Part B to 100 of part A',
  'mould.count': 'Tyres at once', 'mould.truing': 'Extra to sand off', 'mould.cut': 'Extra to cut off', 'mould.wall': 'Wall', 'mould.play': 'Play between parts', 'mould.line': 'Printed line', 'mould.hubBore': 'Hole in the sanding hub',
};

/** What the two rubbers start with; the bottle has the last word. */
export const RUBBERS: Record<TyreRubber['kind'], TyreRubber> = {
  urethane: { kind: 'urethane', hardness: 40, shrink: 0.1, density: 1.04, ratio: 100 },
  silicone: { kind: 'silicone', hardness: 30, shrink: 0.3, density: 1.12, ratio: 100 },
};
export const TYRE_DEFAULTS: TyreDesign = {
  version: 1, diameter: 20, width: 10.5, crown: 0, shoulder: 0.5, bulge: 0.5,
  rim: { kind: 'ridge', diameter: 16.5, width: 8.2, ridgeWidth: 5, ridgeHeight: 1.1, ridgeOff: 0, airWidth: 3.6, airDepth: 2, airSlope: 20, axle: 2.38 },
  grip: 4, fill: 100, tread: SLICK, rubber: RUBBERS.urethane,
  mould: { way: 'print', middle: 'core', count: 4, split: 'auto', truing: 0.3, cut: 1.5, wall: 4, play: 0.2, line: 0.4, spares: true, hub: true, hubBore: 3 },
};

const get = (d: unknown, key: string) => key.split('.').reduce((o, k) => (o as Record<string, unknown>)?.[k], d);
const mm = (v: number) => String(Number(v.toFixed(2)));

/** Checks a design as saved or typed, fills in what an older one lacks, and says in words what is wrong. */
// any: a saved design, checked here
export function checkTyre(raw: any): TyreDesign {
  const d: TyreDesign = {
    ...structuredClone(TYRE_DEFAULTS), ...raw, version: 1,
    rim: { ...TYRE_DEFAULTS.rim, ...raw?.rim }, rubber: { ...(RUBBERS[raw?.rubber?.kind as 'urethane'] ?? TYRE_DEFAULTS.rubber), ...raw?.rubber }, mould: { ...TYRE_DEFAULTS.mould, ...raw?.mould },
    tread: checkTread(raw?.tread ?? TYRE_DEFAULTS.tread),
  };
  for (const [key, [min, max]] of Object.entries(TYRE_LIMITS)) {
    const v = get(d, key);
    if (typeof v !== 'number' || !(v >= min && v <= max)) throw Error(TYRE_NAMES[key as TyreKey] + ' must be between ' + min + ' and ' + max + '.');
  }
  if (!Number.isInteger(d.mould.count)) throw Error('Choose a whole number of tyres at once.');
  const one = (v: unknown, list: readonly string[], what: string) => { if (!list.includes(v as string)) throw Error('Choose ' + what + '.'); };
  one(d.rubber.kind, ['urethane', 'silicone'], 'urethane or silicone');
  one(d.mould.way, ['print', 'silicone'], 'a mould that is printed, or one of silicone');
  one(d.mould.middle, ['core', 'rim'], 'a printed core or your own rim');
  one(d.mould.split, ['auto', 'one', 'two'], 'one piece or two halves');
  one(d.rim.kind, ['ridge', 'air', 'edges', 'flat'], 'the shape of the rim');
  for (const on of [d.mould.spares, d.mould.hub]) if (typeof on !== 'boolean') throw Error('This tyre has a setting that is neither on nor off.');
  const wall = (d.diameter - d.rim.diameter) / 2, treadless = wall - depthOf(d);
  if (wall < 0.8) throw Error('The tyre is ' + mm(Math.max(0, wall)) + ' mm thick on this rim. Make it at least 0.8 mm: a larger tyre or a smaller rim.');
  if (treadless < 0.6) throw Error('Only ' + mm(Math.max(0, treadless)) + ' mm of rubber is left under the grooves. Make them less deep, or the tyre larger.');
  if (d.crown + d.shoulder > wall - 0.3) throw Error('Crown and rounded edges take away more than the tyre is thick. Make them smaller.');
  const body = d.width - d.bulge, r = d.rim, ridges = r.kind === 'edges' ? 2 * r.ridgeWidth : r.ridgeWidth;
  if (body < 1.5) throw Error('The sidewall bulges out more than the tyre is wide. Make it less.');
  if (d.bulge > 0.6 * wall + 0.4) throw Error('The sidewall bulges out too far for a tyre ' + mm(wall) + ' mm thick. Make it at most ' + mm(Math.floor((0.6 * wall + 0.4) * 10) / 10) + ' mm.');
  if (2 * d.shoulder > body - 0.5) throw Error('The rounded edges are wider than the tyre. Make them smaller.');
  if (r.kind !== 'flat') {
    if (ridges > Math.min(r.width, body) - 0.8) throw Error((r.kind === 'edges' ? 'The two ridges are' : 'The ridge is') + ' as wide as the rim or the tyre. Make ' + (r.kind === 'edges' ? 'them' : 'it') + ' narrower, or choose a flat rim.');
    if (r.ridgeHeight > r.diameter / 2 - r.axle / 2 - 1) throw Error('The ridge is higher than the rim is thick. Measure it again: most are about 1.1 mm high.');
    if ((r.kind === 'ridge' || r.kind === 'air') && Math.abs(r.ridgeOff) > (Math.min(r.width, body) - r.ridgeWidth) / 2 - 0.3) throw Error('The ridge lies partly off the rim. Move it nearer to the middle.');
  }
  if (r.kind === 'air') {
    if (r.airWidth > r.ridgeWidth - 0.6) throw Error('The trough is as wide as the ridge. Leave a ring of at least 0.3 mm on each side of it.');
    if (r.airDepth > r.diameter / 2 - r.axle / 2 - 1.2) throw Error('The trough goes down to the axle. Measure its depth again, from the top of the ridge.');
    if (r.airWidth - 2 * r.airDepth * Math.tan((r.airSlope * Math.PI) / 180) < 0.2) throw Error('With walls that lean this far the trough closes before it is this deep. Make the slope or the depth less.');
  }
  if (d.mould.middle === 'rim') {
    if (d.mould.way === 'silicone') throw Error('Casting on your own rim works in a printed mould only.');
    if (body < d.rim.width) throw Error('To cast on your own rim, the tyre has to be at least as wide as the rim, without the bulge of its sidewall.');
    if (d.rim.axle > d.rim.diameter - 2) throw Error('The axle is as thick as the rim.');
  }
  return d;
}
const depthOf = (d: TyreDesign) => (d.tread.rings.length || d.tread.cuts.length ? d.tread.depth : 0);

/** The tyre as it is cast, mm, before it is stretched on its rim. */
export interface CastTyre {
  /** Its inside from the sidewall you see (0) to the flat one: the radius at each height. */
  inside: Vec2[];
  /** The inside at both ends, where a core goes on: its radius. */
  bore: number;
  /** The widest place inside. */
  channel: number;
  outside: number;
  /** Without the bulge of the sidewall. */
  width: number;
  bulge: number;
  /** How deep the grooves are cast: the tread and what is sanded off. */
  depth: number;
  crown: number;
  shoulder: number;
  /** Cast size over size on the rim, for the tread's own sizes. */
  scale: number;
  /** How far the rubber is stretched inside, %. */
  stretch: number;
}
/** Room beside a ridge in the channel of the tyre, both sides together, mm. */
const LOOSE = 0.2;
/**
 * The rim along the tyre: its radius at each height, 0 the side you see.
 * Past the edge of the rim the tyre runs on at the same height.
 * more: how much wider than the ridge, for the channel in the tyre.
 * fill: how much of the trough of an air rim is filled, 0 to 1, for the rib in it.
 */
export function rimProfile(d: TyreDesign, more = 0, fill?: number): Vec2[] {
  const r = d.rim, w = d.width - d.bulge, top = r.diameter / 2, low = top - r.ridgeHeight, c = w / 2;
  if (r.kind === 'flat') return [[top, 0], [top, w]];
  if (r.kind === 'air') {
    const h = (r.ridgeWidth + more) / 2, m = c - r.ridgeOff, a = Math.max(0.1, (r.airWidth - (fill === undefined ? 0 : more)) / 2), deep = r.airDepth * (fill ?? 1), floor = Math.max(0.05, a - deep * Math.tan((r.airSlope * Math.PI) / 180));
    const trough: Vec2[] = deep > 0.02 ? [[top, m - a], [top - deep, m - floor], [top - deep, m + floor], [top, m + a]] : [];
    return [[low, 0], [low, m - h], [top, m - h], ...trough, [top, m + h], [low, m + h], [low, w]];
  }
  const half = r.kind === 'ridge' ? (r.ridgeWidth + more) / 2 : (r.width - 2 * r.ridgeWidth - more) / 2, m = c - (r.kind === 'ridge' ? r.ridgeOff : 0);
  const [ends, middle] = r.kind === 'ridge' ? [low, top] : [top, low];
  return [[ends, 0], [ends, m - half], [middle, m - half], [middle, m + half], [ends, m + half], [ends, w]];
}
/** The mean of the squared radius along a profile. */
const meanSquare = (p: readonly Vec2[]) => p.slice(1).reduce((sum, q, i) => sum + ((q[1] - p[i][1]) * (q[0] ** 2 + p[i][0] ** 2)) / 2, 0) / (p.at(-1)![1] - p[0][1]);
/**
 * The size to cast. Rubber keeps its volume and a tyre hardly gets narrower
 * on its rim, so what the hole grows by is taken off its wall. Tables of the
 * same tyres on two sizes of hub bear this out within 0.05 mm.
 */
export function castTyre(d: TyreDesign, grip = d.grip): CastTyre {
  const own = d.mould.middle === 'rim' && d.mould.way === 'print', k = own ? 1 : 1 - grip / 100;
  // On the rim the tyre lies against it, but for the part of a trough its rib leaves open.
  const fill = own ? 1 : d.fill / 100, rim = rimProfile(d, 0, fill), inside = rimProfile(d, own ? 0 : LOOSE, fill).map(([r, z]): Vec2 => [r * k, z]), road = d.diameter / 2 + d.mould.truing;
  const outside = Math.sqrt(road ** 2 - meanSquare(rim) * (1 - k * k)), wall = road - Math.sqrt(meanSquare(rim)), thick = (outside - Math.sqrt(meanSquare(rim)) * k) / wall;
  const s = 1 / (1 - d.rubber.shrink / 100), grow = own ? 1 : s;
  return {
    inside: inside.map(([r, z]): Vec2 => [r * grow, z * s]), bore: inside[0][0] * grow, channel: Math.max(...inside.map((q) => q[0])) * grow,
    outside: outside * s, width: (d.width - d.bulge) * s, bulge: d.bulge * s, depth: depthOf(d) ? (d.tread.depth + d.mould.truing) * thick * s : 0,
    crown: d.crown * thick * s, shoulder: d.shoulder * s, scale: s, stretch: 100 * (1 / k - 1),
  };
}
/** The sidewall you see: how far it stands out at a radius. A flat arch from the hole to the road face. */
export function sidewall(c: CastTyre): Vec2[] {
  const from = c.bore, to = roadRadius(c, 0);
  if (c.bulge < 0.01) return [];
  return Array.from({ length: 15 }, (_, i): Vec2 => { const u = (i + 1) / 16; return [from + (to - from) * u, -c.bulge * Math.sin(Math.PI * u) ** 0.7]; });
}
/** The road face of the cast tyre: its radius at a height, 0 to its width, without tread. */
export function roadRadius(c: CastTyre, z: number) {
  const u = (2 * z) / c.width - 1, s = c.shoulder, edge = Math.min(z, c.width - z);
  const drop = edge < s ? s - Math.sqrt(Math.max(0, s * s - (s - edge) ** 2)) : 0;
  return c.outside - c.crown * u * u - drop;
}
/** The heights to draw the road face through: fine over the rounded edges, a few over a crown. */
export function roadStations(c: CastTyre) {
  const s = c.shoulder, z = [0, c.width];
  if (s > 0.01) for (let i = 1; i <= 8; i++) { const e = s * (1 - Math.cos((i / 8) * (Math.PI / 2))); z.push(e, c.width - e); }
  if (c.crown > 0) for (let i = 1; i < 16; i++) z.push((c.width * i) / 16);
  return [...new Set(z.map((v) => Number(v.toFixed(5))))].sort((a, b) => a - b);
}
