// A box building that is still going up: the walls of its top storey stop short
// of the eaves in steps of whole bricks, its windows and doors are empty holes,
// and its roof is bare timbers or not there yet. What the finished building has
// besides, it keeps in its settings: asBuilt says what of it stands already.
import { rect, seeded } from './textures/pattern.ts';
import { detailScale } from './thickness.ts';
import type { CrossSection, Own, Ring, Wasm } from '../types.ts';

const SIDES = ['front', 'back', 'left', 'right'] as const;
type Side = (typeof SIDES)[number];
export const UNFINISHED_EDGES = Object.freeze([
  ['corners', 'Highest at the corners'],
  ['uneven', 'Up and down'],
  ['left', 'Highest at its left end'],
  ['right', 'Highest at its right end'],
  ['level', 'Level'],
] as const);
export const UNFINISHED_ROOFS = Object.freeze([
  ['none', 'No roof yet'],
  ['bare', 'Bare timbers'],
  ['whole', 'As it will be'],
] as const);
export interface Unfinished {
  /** How far under the eaves the top storey's walls stop, mm; 0 for a finished wall. */
  front: number;
  back: number;
  left: number;
  right: number;
  /** How the unfinished edge runs, how much higher its highest part is, mm, and another pattern of it. */
  edge: string;
  uneven: number;
  number: number;
  /** Windows and doors are holes without anything in them. */
  empty: boolean;
  roof: string;
  /** Bare timbers: how much of the roof, %, from which side of it. */
  bare: number;
  bareFrom: string;
}
export const UNFINISHED_DEFAULTS: Readonly<Unfinished> = Object.freeze({ front: 0, back: 0, left: 0, right: 0, edge: 'corners', uneven: 14, number: 1, empty: true, roof: 'none', bare: 100, bareFrom: 'back' });
const mm = (v: number) => String(Math.round(v * 10) / 10);

/** What it needs to know of the building. */
interface Built {
  unfinished?: Unfinished | null;
  container: string;
  [key: string]: unknown;
}
/** The setting as it is kept: null for a finished building. Refuses what the building cannot have, but for its walls. */
// any: the setting as saved, checked here.
export function checkUnfinished(input: any, b: Built): Unfinished | null {
  if (input == null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) throw Error('What is still being built is not readable.');
  for (const key of Object.keys(input)) if (!Object.hasOwn(UNFINISHED_DEFAULTS, key)) throw Error('What is still being built has an unknown setting: ' + key + '.');
  const k = detailScale(), u: Unfinished = { ...UNFINISHED_DEFAULTS, uneven: UNFINISHED_DEFAULTS.uneven * k, ...input };
  if (b.container !== 'none') throw Error('The steel walls of a container come finished: choose no container, or a finished building.');
  for (const w of SIDES) if (!Number.isFinite(u[w]) || u[w] < 0) throw Error('How far the ' + w + ' wall stops under the eaves is 0 mm or more.');
  if (!UNFINISHED_EDGES.some(([id]) => id === u.edge)) throw Error('Choose how the unfinished edge of the walls runs from the list.');
  if (!Number.isFinite(u.uneven) || u.uneven < 0 || u.uneven > 100 * k + 0.011) throw Error('The unfinished edge goes 0 to ' + mm(100 * k) + ' mm up and down.');
  if (!Number.isInteger(u.number) || u.number < 1 || u.number > 99) throw Error('The pattern of the unfinished edge is a whole number from 1 to 99.');
  if (typeof u.empty !== 'boolean') throw Error('Choose whether the windows and doors are still empty.');
  if (!UNFINISHED_ROOFS.some(([id]) => id === u.roof)) throw Error('Choose how far the roof is: not there yet, bare timbers, or as it will be.');
  if (!Number.isFinite(u.bare) || u.bare < 5 || u.bare > 100) throw Error('The bare timbers are 5 to 100 % of the roof.');
  if (!(SIDES as readonly string[]).includes(u.bareFrom)) throw Error('Choose the side of the roof the bare timbers start from.');
  return u;
}
/** The walls that stop short of the eaves. */
export const shortWalls = (b: Pick<Built, 'unfinished'>): Side[] => (b.unfinished ? SIDES.filter((w) => b.unfinished![w] > 0) : []);

/** Add-ons that need a roof. */
const ON_ROOF = new Set(['front', 'cornertower', 'clocktower', 'lantern', 'glassroof', 'unit', 'giant', 'roofsign']);
const HOLE = ['wall', 'type', 'at', 'width', 'height', 'sill', 'shape', 'open'];
// any: an opening, a storey and a building already checked; the same come back with less on them.
const emptied = (s: any) => ({ ...s, openings: s.openings.map((o: any) => ({ ...Object.fromEntries(HOLE.filter((key) => o[key] !== undefined).map((key) => [key, o[key]])), frame: false, ...(o.type === 'door' && { leaf: 'open' }) })) });
/** The building as it stands: a finished one itself, one still going up without what is not there yet. */
export function asBuilt<T extends Built>(b: T): T {
  const u = b.unfinished;
  if (!u) return b;
  let out: any = { ...b };
  if (u.empty) {
    out = { ...emptied(out), upper: out.upper.map(emptied) };
    if (out.door !== 'none') out.door = 'open';
  }
  if (u.front > 0 && !out.upper.length) out.numbers = false;
  if (u.roof === 'bare') out.roofDamage = { missing: 0, bare: u.bare, bareFrom: u.bareFrom, corner: 'none', cornerSize: 40, pattern: u.number };
  if (u.roof !== 'none') return out;
  // Nor anything to lift off, but the floors.
  if (out.lift) out.lift = out.lift.floors ? { ...out.lift, roof: false } : null;
  return { ...out, leaveOut: [...new Set(['roof', ...out.leaveOut])], roofDamage: null, chimney: null, dormers: [], rooflights: [], gutters: false, downpipes: 'none', roofRailing: false, gableFront: 'none', sign: out.sign === 'billboard' ? 'none' : out.sign, extras: out.extras.filter((e: { type: string }) => !ON_ROOF.has(e.type)) };
}

/** A wall that stops short: how long and thick it is, its eaves, how far under them it stops. */
export interface ShortWall { wall: string; length: number; thick: number; floor: number; eave: number; over: number; down: number }
/** How high it stands at a place along it: steps, the same every time for the same number. */
export function wallLine(u: Pick<Unfinished, 'edge' | 'uneven' | 'number'>, w: ShortWall): (x: number) => number {
  const k = detailScale(), random = seeded(u.number * 4099 + w.wall.length * 53 + w.wall.charCodeAt(0)), low = w.eave - w.down, rise = Math.min(u.uneven, w.down);
  if (u.edge === 'level' || !rise) return () => low;
  // The same number of steps from both ends, so that two walls meet at a corner at about one height.
  const each = Math.max(3, 13 * k), n = Math.max(3, Math.round(w.length / each)), raw = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), jog = random();
    if (u.edge === 'left') return 1 - t + (i && i < n - 1 ? (jog - 0.5) * 0.25 : 0);
    if (u.edge === 'right') return t + (i && i < n - 1 ? (jog - 0.5) * 0.25 : 0);
    if (u.edge === 'uneven') return jog;
    // Racked back from both corners, low in between.
    const far = Math.min(i, n - 1 - i) / Math.max(1, Math.min(4, (n - 1) / 2));
    return far >= 1 ? jog * 0.2 : 1 - far;
  });
  const steps = raw.map((v) => low + rise * Math.min(1, Math.max(0, v)));
  return (x) => steps[Math.min(n - 1, Math.max(0, Math.floor((x / w.length) * n)))];
}
/** The lowest it stands between two places along it. */
export function lowestOf(line: (x: number) => number, from: number, to: number) {
  let least = Infinity;
  for (let i = 0; i <= 60; i++) least = Math.min(least, line(from + ((to - from) * i) / 60));
  return least;
}

/** What is not there yet of a wall, seen from outside: whole bricks, right up from its edge; `holes` the openings that are open at the top. */
export function unbuilt(wasm: Wasm, own: Own, w: ShortWall, line: (x: number) => number, bricks: readonly Ring[], holes: readonly (readonly number[])[]): CrossSection {
  const { CrossSection } = wasm, k = detailScale(), PAST = 12;
  let units = bricks;
  if (!units.length) {
    // A wall without bricks to follow goes up in blocks about as large.
    const wide = Math.max(3, 9 * k), high = Math.max(1.5, 4 * k), blocks: Ring[] = [];
    for (let j = 0; w.floor + j * high < w.over; j++) for (let i = -1; (i + (j % 2) / 2) * wide < w.length; i++) blocks.push(rect((i + (j % 2) / 2) * wide, w.floor + j * high, (i + 1 + (j % 2) / 2) * wide, w.floor + (j + 1) * high));
    units = blocks;
  }
  // The walls are mitred: what would stay of one by itself at its very end is only a wedge.
  const gone: Ring[] = [], near = w.thick + 1.5 * k;
  for (const r of units) {
    const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]), a = Math.max(0, Math.min(...xs)), b = Math.min(w.length, Math.max(...xs)), lo = Math.min(...zs), hi = Math.max(...zs);
    if (b <= a || (lo + hi) / 2 < line((a + b) / 2)) continue;
    // Past the ends of the wall, over what stands out there.
    gone.push(rect(a < near ? -PAST : a, lo, b > w.length - near ? w.length + PAST : b, hi));
  }
  gone.push(rect(-PAST, w.over - 0.5, w.length + PAST, w.over + 2));
  for (const [a, lo, b, hi] of holes) gone.push(rect(a, (lo + hi) / 2, b, w.over + 1));
  // Neither slits nor slivers of wall, and no brick left hanging.
  const e = 0.4, shape = own(own(own(own(new CrossSection(gone as Ring[], 'NonZero')).offset(e, 'Miter')).offset(-2 * e, 'Miter')).offset(e, 'Miter'));
  const area = (r: readonly (readonly number[])[]) => r.reduce((s, [x, y], i) => { const [p, q] = r[(i + 1) % r.length]; return s + x * q - p * y; }, 0) / 2;
  return own(new CrossSection(shape.toPolygons().filter((r) => area(r) > 0.5) as unknown as Ring[], 'NonZero'));
}
