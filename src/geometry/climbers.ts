// Climbing plants on the outside of a building: ivy, a creeper in autumn,
// wisteria or a climbing rose. One grows from the ground, or up from a corner,
// over as many storeys as it is high, round the windows, the doors and what
// else is on the wall. Leaves of three depths on stems, all straight up from a
// wall that prints outside face up; the same number grows the same plant.
import type { CrossSection, Own, Ring, Vec2, Wasm } from '../types.ts';
import { band, ngon, seeded } from './textures/pattern.ts';
import { detailScale, thicknessTable } from './thickness.ts';
import { paintKey } from './wall-paints.ts';

export const CLIMBER_KINDS = Object.freeze([
  ['ivy', 'Ivy'],
  ['creeper', 'Creeper in autumn'],
  ['wisteria', 'Wisteria'],
  ['rose', 'Climbing rose'],
] as const);
export const CLIMBER_ROOTS = Object.freeze([
  ['ground', 'The ground'],
  ['left', 'The left corner'],
  ['right', 'The right corner'],
] as const);
/** The paints of each: its leaves, some lighter ones, its flowers. */
const LOOK: Record<string, { leaf: string; light: string; flower?: string; hangs?: boolean }> = {
  ivy: { leaf: 'leaf', light: 'leafLight' },
  creeper: { leaf: 'leafRed', light: 'leafOrange' },
  wisteria: { leaf: 'leafLight', light: 'leaf', flower: 'petalPurple', hangs: true },
  rose: { leaf: 'leaf', light: 'leafLight', flower: 'petalRed' },
};

/** A climbing plant on a wall. */
export interface Climber {
  wall: string;
  kind: string;
  /** CLIMBER_ROOTS: a plant at a corner spreads away from it. */
  root: string;
  /** Its stem from the left end of the ground floor's wall; for one from the ground only. */
  at: number;
  /** How far it spreads along the wall, and how high it is over the floor of the ground floor. */
  width: number;
  height: number;
  /** How much of that its leaves cover, %. */
  coverage: number;
  /** Another number, another plant. */
  number: number;
}
export const CLIMBER_KEYS = Object.freeze(['wall', 'kind', 'root', 'at', 'width', 'height', 'coverage', 'number'] as const);
export const CLIMBERS = Object.freeze({ most: 8, least: 4, coverage: [10, 100] as const, number: [1, 99] as const });
export const NEW_CLIMBER = Object.freeze({ kind: 'ivy', root: 'ground', coverage: 70, number: 1 });
/** A leaf across at 1:32, how far the three depths of leaves stand out, a stem across, a flower. */
const LEAF = thicknessTable({ leaf: 4.2, out: [0.7, 1.1, 1.5], stem: 1.4, flower: 2.2 }, {}, {}, { except: [] });
/** How far a plant stands out of its wall. */
export const climberOut = () => LEAF.out[2] + 0.3;

const mm = (v: number) => String(Math.round(v * 10) / 10);
/** A wall as a plant sees it: how long the ground floor's is, how high one can climb, and why no higher. */
export interface ClimbedWall {
  length: number;
  high: number;
  why: string;
}
/** Checks the climbing plants of a building; `on` tells about a wall, or throws why nothing grows there. */
// any: the plants as saved, checked here.
export function checkClimbers(list: any, walls: readonly string[], on: (wall: string, name: string) => ClimbedWall): Climber[] {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > CLIMBERS.most) throw Error('A building has at most ' + CLIMBERS.most + ' climbing plants.');
  // any: a plant as saved.
  return list.map((raw: any, i) => {
    const name = 'Climbing plant ' + (i + 1);
    if (!raw || typeof raw !== 'object' || Object.keys(raw).some((k) => !(CLIMBER_KEYS as readonly string[]).includes(k))) throw Error(name + ' has a setting this version does not know.');
    const c: Climber = { ...NEW_CLIMBER, at: 0, ...raw };
    if (!walls.includes(c.wall)) throw Error(name + ': choose the front, back, left or right wall.');
    if (!CLIMBER_KINDS.some(([id]) => id === c.kind)) throw Error(name + ': choose a plant from the list.');
    if (!CLIMBER_ROOTS.some(([id]) => id === c.root)) throw Error(name + ' grows from the ground or from a corner.');
    const { length: L, high, why } = on(c.wall, name);
    if (![c.at, c.width, c.height].every(Number.isFinite)) throw Error(name + ' has a place, a width and a height.');
    if (c.width < CLIMBERS.least || c.width > L + 0.03) throw Error(name + ' spreads ' + CLIMBERS.least + ' to ' + mm(L) + ' mm along the ' + c.wall + ' wall.');
    if (c.height < CLIMBERS.least || c.height > high + 0.03) throw Error(name + ' climbs ' + CLIMBERS.least + ' to ' + mm(high) + ' mm up the ' + c.wall + ' wall: ' + why + '.');
    if (c.root === 'ground' && (c.at < 0 || c.at > L + 0.03)) throw Error(name + ' has its stem 0 to ' + mm(L) + ' mm from the left end of the ' + c.wall + ' wall.');
    const [lo, hi] = CLIMBERS.coverage, [first, last] = CLIMBERS.number;
    if (!Number.isFinite(c.coverage) || c.coverage < lo || c.coverage > hi) throw Error(name + ': its leaves cover ' + lo + ' to ' + hi + ' % of it.');
    if (!Number.isInteger(c.number) || c.number < first || c.number > last) throw Error(name + ': its shape is a whole number from ' + first + ' to ' + last + '.');
    return { wall: c.wall, kind: c.kind, root: c.root, at: c.root === 'ground' ? c.at : 0, width: c.width, height: c.height, coverage: c.coverage, number: c.number };
  });
}

/** An ivy leaf pointing down, one across. */
const IVY: Ring = [[0, -0.62], [0.24, -0.22], [0.5, -0.1], [0.36, 0.2], [0.3, 0.42], [0, 0.3], [-0.3, 0.42], [-0.36, 0.2], [-0.5, -0.1], [-0.24, -0.22]];
/** A longer leaf, for the others. */
const LONG: Ring = [[0, -0.7], [0.24, -0.3], [0.3, 0.08], [0.15, 0.42], [0, 0.5], [-0.15, 0.42], [-0.3, 0.08], [-0.24, -0.3]];

/** One layer of a plant: straight up from the face to `to`. */
export interface Foliage {
  section: CrossSection;
  to: number;
  paint: string;
}
/**
 * A plant over the whole of its wall, drawn from the left end of the ground
 * floor's wall and the floor `floor`; `clear` are the places it grows round,
 * [u0, z0, u1, z1], and `whole` where there is wall at all. The caller cuts
 * each storey's part from it.
 */
export function climberFoliage(wasm: Wasm, own: Own, c: Climber, { length: L, floor, clear }: { length: number; floor: number; clear: readonly (readonly number[])[] }): Foliage[] {
  const { CrossSection } = wasm, look = LOOK[c.kind], random = seeded(c.number * 7703 + c.kind.length * 31), ds = detailScale();
  const size = Math.max(1.9, LEAF.leaf), stem = Math.max(0.9, LEAF.stem), low = Math.min(1, size / 6);
  // Half as far to each side of a stem in the ground; from a corner all of it one way.
  const root = c.root === 'left' ? 0 : c.root === 'right' ? L : c.at, x0 = c.root === 'left' ? 0 : c.root === 'right' ? L - c.width : Math.max(0, Math.min(L - c.width, c.at - c.width / 2)), x1 = x0 + c.width;
  const blocked = (u: number, z: number, by: number) => clear.some(([a, b, e, f]) => u > a - by && u < e + by && z > b - by && z < f + by);
  const stems: Ring[] = [], along: Vec2[] = [];
  // A stem wanders up from a point towards one at the edge of the plant; it stops at a window and goes on beyond it.
  const climb = (from: Vec2, to: Vec2, wide: number) => {
    const n = Math.max(3, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / (4 * Math.max(0.6, ds))));
    let p = from;
    for (let i = 1; i <= n; i++) {
      const t = i / n, sway = (random() - 0.5) * 5 * ds * Math.min(1, 4 * t * (1 - t) + 0.2), q: Vec2 = [Math.min(x1 - stem / 2, Math.max(x0 + stem / 2, from[0] + (to[0] - from[0]) * t ** 1.4 + sway)), from[1] + (to[1] - from[1]) * t];
      const w = Math.max(0.9, wide * (1 - 0.45 * t));
      stems.push(band(p, q, w), ngon(q, w / 2, 8));
      along.push(q);
      p = q;
    }
  };
  // How wide the plant is at a height, 0 to 1: narrow at a stem in the ground, full from a third up, thinning out at the top.
  const shares = Array.from({ length: 9 }, () => 0.72 + 0.28 * random());
  const reach = (h: number) => { const foot = c.root === 'ground' ? Math.min(1, 0.22 + 2.4 * h) : 1, k = h * 8, i = Math.min(7, Math.floor(k)), rag = shares[i] + (shares[i + 1] - shares[i]) * (k - i); return foot * rag * (h > 0.72 ? Math.sqrt(Math.max(0, 1 - ((h - 0.72) / 0.3) ** 2)) : 1); };
  const start: Vec2 = [Math.min(x1 - stem, Math.max(x0 + stem, root)), 0], arms = Math.max(3, Math.min(9, Math.round(c.width / (16 * ds))));
  climb(start, [start[0] + (x0 + x1 - 2 * start[0]) * 0.25, c.height * 0.94], stem * 1.5);
  for (let i = 0; i < arms; i++) {
    const h = 0.45 + 0.5 * random(), u = x0 + ((i + 0.5) / arms) * c.width, off = (u - start[0]) * reach(h);
    climb([start[0], c.height * (0.02 + 0.16 * random())], [start[0] + off, c.height * h], stem);
  }
  // Leaves on a grid moved about at random, thickest along the stems, thinning to a ragged edge.
  const leaves: Ring[][] = [[], [], []], pale: Ring[][] = [[], [], []], blooms: Ring[] = [];
  const pitch = size * 0.68, full = c.coverage / 100, shape = c.kind === 'ivy' || c.kind === 'creeper' ? IVY : LONG;
  // Clumps: a leaf stays where the plant is thick.
  const clumps = Array.from({ length: Math.max(4, Math.round((c.width * c.height) / (260 * ds * ds))) }, (): Vec2 => [x0 + random() * c.width, random() * c.height]), wideClump = 13 * ds;
  for (let z = size * 0.4; z < c.height - size * 0.3; z += pitch)
    for (let u = x0 + size * 0.3; u < x1 - size * 0.2; u += pitch) {
      const p: Vec2 = [u + (random() - 0.5) * pitch, z + (random() - 0.5) * pitch], h = Math.min(1, p[1] / c.height), dice = random(), tone = random(), turn = (random() - 0.5) * 1.5, big = size * (0.8 + 0.45 * random());
      const mid = start[0], side = p[0] < mid ? mid - x0 : x1 - mid, away = side > 0 ? Math.abs(p[0] - mid) / side : 1, r = reach(h);
      if (away > r) continue;
      const nearStem = Math.min(1, ...along.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) / (6 * ds))), clump = Math.min(1, ...clumps.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) / wideClump));
      const thick = full * 1.9 - 0.55 * nearStem - 0.75 * clump - 0.35 * (away / Math.max(0.05, r)) ** 3 + 0.18;
      if (dice > thick || p[0] < x0 + size * low || p[0] > x1 - size * low || blocked(p[0], p[1] + floor, 0)) continue;
      const cos = Math.cos(turn), sin = Math.sin(turn), leaf = shape.map(([a, b]): Vec2 => [p[0] + big * (a * cos - b * sin), p[1] + big * (a * sin + b * cos)]);
      (tone < 0.3 ? pale : leaves)[Math.floor(random() * 3)].push(leaf);
      if (look.flower && random() < (look.hangs ? 0.06 : 0.12) && !blocked(p[0], p[1] + floor, LEAF.flower)) {
        const f = Math.max(0.65, LEAF.flower / 2);
        if (look.hangs) blooms.push(...[0, 1, 2, 3].map((k) => ngon([p[0], p[1] - k * f * 1.15], f * (1 - k * 0.16), 9)));
        else blooms.push(ngon(p, f, 9));
      }
    }
  const up = (rings: Ring[]) => rings.map((r) => r.map(([a, b]): Vec2 => [a, b + floor]));
  // Clear of the windows, on the wall, and nothing thinner than the nozzle lays or too small to hold on.
  const area = own(new CrossSection([[[x0, floor], [x1, floor], [x1, floor + c.height], [x0, floor + c.height]]], 'Positive'));
  const free = clear.length ? own(area.subtract(own(new CrossSection(clear.map(([a, b, e, f]): Ring => [[a, b], [e, b], [e, f], [a, f]]), 'NonZero')))) : area;
  const out: Foliage[] = [];
  const lay = (rings: Ring[], to: number, paint: string, least: number) => {
    if (!rings.length) return;
    const all = own(own(CrossSection.union(up(rings).map((r) => own(new CrossSection([r], 'NonZero'))))).intersect(free)), open = own(own(own(all.simplify(0.04)).offset(-0.41, 'Miter', 2)).offset(0.41, 'Miter', 2));
    const bits = own(own(open.intersect(free)).simplify(0.04)).decompose().map(own).filter((q) => q.area() >= least);
    if (bits.length) out.push({ section: own(CrossSection.compose(bits)), to, paint: paintKey(paint) });
  };
  lay(stems, Math.max(0.4, LEAF.out[0] * 0.7), 'brown', 1);
  LEAF.out.forEach((to, i) => { lay(leaves[i], Math.max(0.5 + 0.2 * i, to), look.leaf, 1.2); lay(pale[i], Math.max(0.5 + 0.2 * i, to) + 0.05, look.light, 1.2); });
  if (look.flower) lay(blooms, Math.max(1.1, LEAF.out[2]) + 0.3, look.flower, 0.9);
  return out;
}
