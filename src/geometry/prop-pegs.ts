// Pegs under the props that stand free beside the track, for the plug holes
// of a ground in the Track Planner. A prop that prints lying down has its pegs
// in one piece with it, flat on the plate. One that prints as it stands cannot:
// it gets a hole up into its foot and pegs of their own, which print lying down.
// A peg is a real size: the holes are the same at every scale.
import { holeFor } from './garden-fence.ts';
import { painted, tagged } from './building-texture.ts';
import { detailScale } from './thickness.ts';
import type { PropPart } from './props.ts';
import type { Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';

/** The peg settings of a props kit. */
export interface PegSettings {
  pegs: boolean;
  pegThick: number;
  pegLength: number;
  pegLoose: number;
  /** From the middle of one peg to the other's; 0: as far apart as the prop allows. */
  pegApart: number;
}
/** They fit the plug holes a ground starts with: 3 mm wide and 5 mm deep. */
export const PEG_DEFAULTS: Readonly<PegSettings> = Object.freeze({ pegs: false, pegThick: 1.9, pegLength: 4.5, pegLoose: 0.3, pegApart: 0 });
export const PEG_LIMITS = Object.freeze({
  pegThick: [1.2, 6, 'Peg thickness', 'mm'],
  pegLength: [2, 20, 'Peg length', 'mm'],
  pegLoose: [0, 1, 'Looseness of the pegs', 'mm'],
  pegApart: [0, 200, 'Distance between two pegs, 0 as usual', 'mm'],
} as const);
export const PEG_NUMBERS = Object.keys(PEG_LIMITS) as (keyof typeof PEG_LIMITS)[];

const WALL = 0.8, // round a hole: two lines of a 0.4 nozzle
  SLIDE = 0.2, // round a peg that goes through a foot, each side
  GLUE = 0.15, // round a loose peg in its hole, each side
  INTO = [2, 4], // how far a loose peg goes up into a prop, at least and at most
  APART = 12, // closer than this a second peg helps little
  SPARE = 0.4; // a hole is this much deeper than its peg

/** What is solid in a prop's foot, mm at 1:32, in the prop's own frame. */
interface Lying {
  /** The part with the pegs, and the depth of the face it lies on: its back, or its front. */
  part: string;
  face: number;
  front?: true;
  /** From where to where along it a peg can be; or the middles of the posts they go under. */
  along?: Vec2;
  posts?: readonly number[];
  /** The pegs reach up to here, into something solid. */
  up: number;
  /** The foot of its own that they go through: how high it is, the floor of its socket, and the post that stands in it, wide and deep. */
  foot?: { high: number; floor: number; post: Vec2 };
}
interface Standing {
  along?: Vec2;
  posts?: readonly number[];
  /** Solid from front to back, and up to `high`. */
  deep: Vec2;
  high: number;
  /** Round, this wide from its middle. */
  round?: number;
  /** A block is put round the hole, as large as it needs, in the colour of the prop or of its foot. */
  block?: 'main' | 'door';
}
const sign = (w: number): Lying => ({ part: 'board', face: 6, posts: [4, w - 4], up: 1.5, foot: { high: 1.5, floor: -1, post: [2, 2] } });
const post = (part: string, x: number, size: Vec2 = [2, 2]): Lying => ({ part, face: 4 + size[1] / 2, posts: [x], up: 3, foot: { high: 3, floor: 1, post: size } });
const LYING: Readonly<Record<string, Lying>> = Object.freeze({
  barrier: { part: '', face: 0, front: true, along: [3.75, 36.25], up: 3 },
  'catch-fence': { part: '', face: 4, along: [0, 40], up: 3.2 },
  'picket-fence': { part: '', face: 2, along: [0, 40], up: 4.6 },
  railing: { part: '', face: 2, along: [0, 40], up: 2.6 },
  gate: { part: '', face: 2, along: [0, 30], up: 2.2 },
  'sign-board': { part: '', face: 3, along: [3.3, 26.7], up: 1.2 },
  'flag-rack': { part: '', face: 6, along: [0, 16], up: 1.2 },
  'ruined-wall': { part: '', face: 4, along: [1, 39], up: 2 },
  'fuel-pump': { part: '', face: 9, along: [0, 10], up: 1.5 },
  'poster-frame': { part: 'back', face: 4, posts: [5, 35], up: 3 },
  'boom-gate': { part: 'post', face: 3, along: [0, 8], up: 1.4 },
  'brake-150': sign(22),
  'brake-100': sign(22),
  'brake-50': sign(22),
  'chevron-left': sign(30),
  'chevron-right': sign(30),
  'pit-in': sign(36),
  'pit-out': sign(36),
  'pit-board': { part: 'board', face: 7, posts: [7], up: 1.5, foot: { high: 1.5, floor: -1, post: [2, 2] } },
  lollipop: post('board', 6),
  'light-panel': post('panel', 8),
  'pa-speaker': post('speaker', 5),
  'street-lamp': post('lamp', 4),
  'speaker-post': post('post', 6),
  'circuit-clock': post('clock', 7, [2, 4]),
  'drag-tree': post('lights', 6, [2, 4]),
  pylon: post('pylon', 6, [10, 4]),
  parasol: { part: 'pole', face: 13.2, front: true, posts: [14], up: 2, foot: { high: 2, floor: -1, post: [1.6, 1.6] } },
});
const STANDING: Readonly<Record<string, Standing>> = Object.freeze({
  'crash-barrier': { along: [1, 39], deep: [1.6, 6], high: 10, block: 'door' },
  'tyre-wall': { posts: [5, 35], deep: [0.8, 9.2], high: 16.6, round: 4.2 },
  'pit-wall': { along: [1, 39], deep: [3.5, 8], high: 12, block: 'main' },
  'retaining-wall': { along: [1, 39], deep: [3.4, 8], high: 13, block: 'main' },
  planter: { along: [2, 22], deep: [1.5, 8.5], high: 6.3 },
  'starter-stand': { along: [1, 15], deep: [1, 11], high: 6.5 },
});
/** The props that can stand on pegs. */
export const PEGGED: readonly string[] = Object.freeze([...Object.keys(LYING), ...Object.keys(STANDING)]);

/** The pegs of a prop at the scale being made, mm in its own frame. */
export interface PropPegs {
  /** The middles of its pegs, along it and front to back. */
  at: Vec2[];
  /** From peg to peg; 0 for one. */
  apart: number;
  /** Loose: how far they go up into it. 0: in one piece with it. */
  into: number;
  /** What the pegs and the foot round them take up, front to back. */
  deep: Vec2;
}
/** Where the pegs go: under its posts, or `edge` in from both ends of what is solid; one in the middle where two would be close. */
function places(s: Pick<Lying, 'along' | 'posts'>, edge: number, p: PegSettings, least: number): number[] {
  const f = detailScale();
  if (s.posts) {
    const xs = s.posts.map((x) => x * f);
    return xs.length > 1 && xs[1] - xs[0] < least ? [xs[0]] : xs;
  }
  const [a, b] = s.along!.map((x) => x * f), mid = (a + b) / 2, most = b - a - 2 * edge;
  if (!(p.pegApart && p.pegApart <= most ? most >= least : most >= Math.max(APART, least))) return [mid];
  const d = p.pegApart ? Math.max(least, Math.min(p.pegApart, most)) : most;
  return [mid - d / 2, mid + d / 2];
}
/** The pegs a prop gets, or null: pegs are off, it has no place for any, or its foot is too small for them. */
export function pegsOf(type: string, given: Partial<PegSettings>): PropPegs | null {
  if (!given.pegs) return null;
  // A layout keeps a building as it was written: what it leaves out is as usual.
  const p = { ...PEG_DEFAULTS, ...given };
  const f = detailScale(), t = p.pegThick;
  // Two holes in the ground keep a wall between them.
  const least = Math.max(holeFor(t, p.pegLoose), t + 2 * SLIDE) + 1.2;
  const row = (xs: number[], y: number, into: number, deep: Vec2): PropPegs => ({ at: xs.map((x): Vec2 => [x, y]), apart: xs.length > 1 ? xs[1] - xs[0] : 0, into, deep });
  const l = Object.hasOwn(LYING, type) ? LYING[type] : null;
  if (l) {
    const y = l.face * f + (l.front ? t / 2 : -t / 2), r = t / 2 + (l.foot ? SLIDE + WALL : 0);
    return row(places(l, t / 2, p, least), y, 0, [y - r, y + r]);
  }
  const s = Object.hasOwn(STANDING, type) ? STANDING[type] : null;
  if (!s) return null;
  // Its hole ends in a point, so that nothing bridges.
  const q = t / 2 + GLUE, r = q + WALL, into = Math.min(INTO[1], s.high * f - q - WALL), [y0, y1] = s.deep.map((y) => y * f), tight = y1 - y0 < 2 * r - 1e-6;
  if (into < INTO[0]) return null;
  if (s.round ? s.round * f < Math.max(r, q * Math.SQRT2 + 0.5) : tight && !s.block) return null;
  const y = tight && !s.round ? y0 + r : (y0 + y1) / 2;
  return row(places(s, r, p, least), y, into, [y - r, y + r]);
}

/** A peg from its foot up to `top`, its middle at (x, y): its tip narrower, both its flat sides whole. */
function peg(wasm: Wasm, own: Own, [x, y]: Vec2, t: number, long: number, top: number, both = false): Manifold {
  const h = t / 2, c = Math.min(0.5, t / 5),
    tip: Vec2[] = [[h, -long + 2 * c], [h - c, -long], [c - h, -long], [-h, -long + 2 * c]],
    head: Vec2[] = both ? [[-h, top - 2 * c], [c - h, top], [h - c, top], [h, top - 2 * c]] : [[-h, top], [h, top]];
  return own(wasm.Manifold.hull([...tip, ...head].flatMap(([u, z]): Vec3[] => [[x + u, y - h, z], [x + u, y + h, z]])));
}
/**
 * The parts of a prop with its pegs, standing on z = 0 with its corner at
 * `x`: the pegs reach below it. Loose pegs come last, `peg-1` and on.
 */
export function withPegs(wasm: Wasm, own: Own, type: string, parts: readonly PropPart[], x: number, given: Partial<PegSettings>): PropPart[] {
  const p = { ...PEG_DEFAULTS, ...given }, g = pegsOf(type, p);
  if (!g) return [...parts];
  const f = detailScale(), t = p.pegThick, box = (cx: number, cy: number, r: number, z0: number, z1: number, d = r) => own(own(wasm.Manifold.cube([2 * r, 2 * d, z1 - z0])).translate([cx - r, cy - d, z0]));
  const at = g.at.map(([u, y]): Vec2 => [x + u, y]), join = (...s: Manifold[]) => own(wasm.Manifold.union(s)), less = (a: Manifold, s: Manifold[]) => own(a.subtract(join(...s)));
  const l = LYING[type];
  if (l) {
    const up = Math.max(l.up * f, t);
    return parts.map((q) => {
      if (q.key === l.part) return { ...q, solid: join(q.solid, ...at.map((m) => peg(wasm, own, m, t, p.pegLength, up))) };
      if (!l.foot || q.key !== 'foot') return q;
      // Its foot, with walls round the pegs that go through it; the sockets of its posts stay open.
      const r = t / 2 + SLIDE, { high, floor, post: [w, d] } = l.foot, y = l.face + (l.front ? d / 2 : -d / 2);
      const sockets = l.posts!.map((c) => box(x + c * f, y * f, (w / 2 + 0.2) * f, floor * f, high * f + 1, (d / 2 + 0.2) * f));
      return { ...q, solid: less(join(q.solid, ...at.map(([a, b]) => box(a, b, r + WALL, 0, high * f))), [...sockets, ...at.map(([a, b]) => box(a, b, r, -1, high * f + 1))]) };
    });
  }
  const s = STANDING[type], q = t / 2 + GLUE;
  const holes = at.map(([a, b]) => join(box(a, b, q, -1, g.into), own(wasm.Manifold.hull([...[[-q, -q], [q, -q], [q, q], [-q, q]].map(([u, v]): Vec3 => [a + u, b + v, g.into - 0.01]), [a, b, g.into + q]]))));
  const blocks = s.block ? at.map(([a, b]) => painted(own, box(a, b, q + WALL, 0, g.into + q + WALL), s.block === 'door' ? 'door' : undefined)) : [];
  const [first, ...rest] = parts;
  return [
    { ...first, solid: less(join(first.solid, ...blocks), holes) },
    ...rest,
    // A little short of the end of its hole, so that the prop comes down on the ground.
    ...at.map((m, i): PropPart => ({ key: 'peg-' + (i + 1), name: 'peg ' + (i + 1), solid: tagged(own, peg(wasm, own, m, t, p.pegLength, g.into - 0.2, true), 'galvanised', 0, 'prop'), pose: [0, -90] })),
  ];
}
/** The keys of a prop's loose pegs. */
export const loosePegs = (type: string, p: Partial<PegSettings>): string[] => { const g = pegsOf(type, p); return g?.into ? g.at.map((_, i) => 'peg-' + (i + 1)) : []; };

const up = (v: number) => Math.ceil(v * 10 - 1e-6) / 10;
/** The plug hole for a peg: how wide, by the ground's own rule for its fences, and how deep at least. */
export const pegHole = (p: Pick<PegSettings, 'pegThick' | 'pegLength' | 'pegLoose'>) => ({ wide: up(holeFor(p.pegThick, p.pegLoose)), deep: up(p.pegLength + SPARE) });
/** What the pegs of a kit are, in lines of text: the holes for them, each prop that has them, and those that have none. */
export function pegWords(types: readonly string[], nameOf: (type: string) => string, p: Partial<PegSettings>): { hole: string; with: string[]; none: string[]; small: string[] } {
  const hole = pegHole({ ...PEG_DEFAULTS, ...p }), out = { hole: 'Plug holes for them: ' + hole.wide + ' mm wide and at least ' + hole.deep + ' mm deep.', with: [] as string[], none: [] as string[], small: [] as string[] };
  for (const type of types) {
    const g = pegsOf(type, p);
    if (g) out.with.push(nameOf(type) + ': ' + (g.at.length > 1 ? 'two pegs, ' + Math.round(g.apart * 10) / 10 + ' mm apart' : 'one peg') + (g.into ? ', to glue in' : ''));
    else (PEGGED.includes(type) ? out.small : out.none).push(nameOf(type));
  }
  return out;
}
