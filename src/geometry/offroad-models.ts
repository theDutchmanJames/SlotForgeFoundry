// The inserts: single things to put on the road, each a model of its own. A
// model is drawn around its middle, in mm: x runs along the road, y across it.
// It has a flat underside and an outline, and says how high it is at a place.
import { clamp, dice, noise } from './offroad-surface.ts';
import { GROUND_MODELS } from './models-ground.ts';
import { THING_MODELS } from './models-things.ts';
import type { Vec2 } from '../types.ts';

const { min, max, abs, cos, sin, sqrt, PI } = Math;
/** What a model has to go by. */
export interface ModelSpec {
  /** Height of its highest place, mm. */
  high: number;
  /** Its own size over the usual one. */
  size: number;
  /** The room across the road from its middle, mm: a log fills it, a stone stays within it. */
  room: Vec2;
  /** Another number gives another one of the kind. */
  seed: number;
  /** How strong its relief is, 0 to 1. */
  rough: number;
}
export interface ModelShape {
  /** One closed ring round it, counter-clockwise. */
  outline: Vec2[];
  /** Height at a place in mm, and what it is made of there; below 0 beside it. */
  up: (x: number, y: number) => readonly [number, number];
}
export interface InsertModel {
  id: string;
  name: string;
  group: string;
  /** Fills the room from slot to edge; otherwise it lies under the wheel. */
  across?: boolean;
  /** Prints standing on its end, where it is straight. */
  onEnd?: boolean;
  /** Usual length along the road, mm: the next in a row clears it. */
  long: number;
  /** Usual height as a part of the height of the stage. */
  high?: number;
  shape: (spec: ModelSpec) => ModelShape;
}

const ringAround = (n: number, r: (a: number) => number): Vec2[] => Array.from({ length: n }, (_, i) => { const a = (2 * PI * i) / n; return [r(a) * cos(a), r(a) * sin(a)]; });

const log: InsertModel = {
  id: 'log', name: 'Log', group: 'Wood', across: true, onEnd: true, long: 12,
  shape: ({ high, size, room: [a, b], seed, rough }) => {
    // The top of a round log: never more than half of it, so that nothing hangs over.
    const r = max(high, 6 * size), half = sqrt(max(0, r * r - (r - high) ** 2));
    return {
      outline: [[-half, a], [half, a], [half, b], [-half, b]],
      up: (x, y) => (abs(x) > half || y < a || y > b ? [-1, 0] : [max(0.4, high - r + sqrt(r * r - x * x) - rough * 0.7 * noise(x / 1.1, y / 7, seed)), 0.3 + 0.6 * noise(x, y / 5, seed)]),
    };
  },
};
const boulder: InsertModel = {
  id: 'boulder', name: 'Boulder', group: 'Rock', long: 20,
  shape: ({ high, size, room: [a, b], seed, rough }) => {
    const r = min(11 * size, (b - a) / 2), n = 9, face = Array.from({ length: n }, (_, i) => { const t = ((i + 0.6 * dice(seed, i, 1)) * 2 * PI) / n, d = r * (0.72 + 0.28 * dice(seed, i, 2)); return [cos(t), sin(t), d, 0.35 + 0.5 * dice(seed, i, 3)] as const; });
    const inside = (x: number, y: number) => min(...face.map(([c, s, d]) => d - x * c - y * s));
    const edge = (t: number) => min(r, ...face.map(([c, s, d]) => { const q = c * cos(t) + s * sin(t); return q > 0.01 ? d / q : Infinity; }));
    return {
      outline: ringAround(48, edge),
      up: (x, y) => { const e = inside(x, y); return e < 0 ? [-1, 0] : [clamp(min(high, 0.5 + (e * high) / (r * 0.4)) - rough * 0.8 * noise(x / 2.4, y / 2.4, seed), 0.4, high), 0.3 + 0.6 * noise(x / 3, y / 3, seed)]; },
    };
  },
};

/** A stand-in gives way to a model with the same id. */
const own = [...THING_MODELS, ...GROUND_MODELS];
export const INSERT_MODELS: readonly InsertModel[] = Object.freeze([...own, ...[log, boulder].filter((m) => !own.some((q) => q.id === m.id))]);
export const insertModel = (id: string) => INSERT_MODELS.find((m) => m.id === id);
