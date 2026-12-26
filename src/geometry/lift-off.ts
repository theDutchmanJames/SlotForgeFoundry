// A roof, or the floors between storeys, that lift off without glue. The frame
// under each (lipFrame in building.ts) is glued to the roof or the floor and
// drops between the walls: made a little smaller all round, with a lead-in along
// its lower edge, it finds its place by itself and comes up again. The two halves
// of a two-sided roof are held together by flat frames under the ridge, its
// ties, so that they come off as one; a hip roof holds itself along its hips.
import { detailScale } from './thickness.ts';
import type { PlainPart } from './plain-kind.ts';
import type { Ring, Vec2, Vec3 } from '../types.ts';

export interface LiftOff {
  /** Whether the roof lifts off, and the floors with the walls standing on them. */
  roof: boolean;
  floors: boolean;
  /** The play between the frame and the walls, mm a side. */
  play: number;
  /** How many ties hold a two-sided roof together. */
  ties: number;
}
export const LIFT_DEFAULTS: Readonly<LiftOff> = Object.freeze({ roof: false, floors: false, play: 0.3, ties: 2 });
export const LIFT_LIMITS = Object.freeze({ play: [0.1, 1], ties: [1, 8] } as const);
export const LIFT_CHOICES = Object.freeze([['glue', 'Fixed with glue'], ['lift', 'Lifts off']] as const);
/** The least a rim is wide, two lines of a 0.4 mm nozzle; the bevel along its lower edge. */
const RIM = 0.8, BEVEL = 0.4;
const mm = (v: number) => String(Math.round(v * 100) / 100);
/** The roofs that come off in one piece. */
const LIFTS: readonly string[] = ['flat', 'slope', 'gable', 'hip'];
const NAMES: Readonly<Record<string, string>> = { gambrel: 'A gambrel roof', mansard: 'A mansard roof', sawtooth: 'A sawtooth roof', vault: 'A barrel vault' };

/** What it needs to know of the building; `rim`: how wide the frame's rim is, `play` the clearance it has when glued. */
interface House {
  // any: the setting as saved, checked here.
  lift?: any;
  roof: string;
  roofLip: string;
  leaveOut: readonly string[];
  upper: readonly unknown[];
  extras: readonly { type: string; [key: string]: any }[];
}
/** The setting as it is kept: null where nothing lifts off. Refuses what cannot, and names what can. `across`: the add-ons glued to the walls of two storeys, by name. */
export function checkLift(b: House, rim: { wide: number; play: number }, nameOf: (i: number) => string, across: readonly string[] = []): LiftOff | null {
  const input = b.lift;
  if (input == null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) throw Error('What lifts off is not readable.');
  for (const key of Object.keys(input)) if (!Object.hasOwn(LIFT_DEFAULTS, key)) throw Error('What lifts off has an unknown setting: ' + key + '.');
  const l: LiftOff = { ...LIFT_DEFAULTS, ...input };
  if (typeof l.roof !== 'boolean' || typeof l.floors !== 'boolean') throw Error('Choose whether the roof and the floors lift off or are fixed with glue.');
  // Play and a number of ties say nothing where all is glued.
  if (!l.roof && !l.floors) return null;
  const [lo, hi] = LIFT_LIMITS.play, most = Math.floor(Math.min(hi, Math.max(rim.play, rim.play + rim.wide - RIM)) * 100 + 1e-6) / 100;
  if (!Number.isFinite(l.play) || l.play < lo || l.play > hi) throw Error('The play round a roof or a floor that lifts off is ' + lo + ' to ' + hi + ' mm.');
  if (l.play > most + 1e-9) throw Error('The play round a roof or a floor that lifts off leaves too thin a rim under it: at most ' + mm(most) + ' mm here.');
  if (!Number.isInteger(l.ties) || l.ties < LIFT_LIMITS.ties[0] || l.ties > LIFT_LIMITS.ties[1]) throw Error('A two-sided roof that lifts off has ' + LIFT_LIMITS.ties.join(' to ') + ' ties under its ridge.');
  if (l.floors && !b.upper.length) {
    // A storey taken off later: what is said of the floors waits, and the roof is as it was.
    if (!l.roof) return null;
    l.floors = false;
  }
  if (l.roof) {
    if (!LIFTS.includes(b.roof)) throw Error((NAMES[b.roof] ?? 'This roof') + ' comes in panels that lean on each other and on the walls: it does not lift off. Choose a flat, sloped, two-sided or hip roof, or Fixed with glue.');
    if (b.leaveOut.includes('roof')) throw Error('The roof is left out: there is nothing to lift off. Put the roof back, or choose Fixed with glue.');
    if (b.roofLip === 'none') throw Error('A roof that lifts off is found by the frame under it: choose Frame with tabs under the roof, or Fixed with glue.');
  }
  // What goes on past the joint would hold the two together.
  b.extras.forEach((e, i) => {
    const name = nameOf(i), stands = e.type === 'clocktower' ? e.wall !== 'roof' : e.type === 'cornertower';
    if (stands) throw Error(name + ' goes up through the ' + (l.roof ? 'roof' : 'floors') + ' and would hold ' + (l.roof ? 'it' : 'them') + ' down: ' + (e.type === 'clocktower' ? 'let it stand on the roof' : 'take it off') + ', or choose Fixed with glue.');
  });
  if (l.floors && across.length) throw Error(across[0] + ': glued to the walls of two storeys, this would hold the floor between them down. Keep it on one storey, or choose Fixed with glue for the floors.');
  return l;
}

/** The outline of a rim that drops between walls: a box from `lo` in all round, a bevel along its foot. `at`: how high the ceiling is over a point; `deep`: how far under it the rim reaches. */
export function leadIn(W: number, D: number, lo: number, rim: number, deep: number, at: (x: number, y: number) => number): Vec3[] {
  const e = Math.max(0, Math.min(BEVEL, rim - RIM)), ring = (by: number, z: number) => ([[by, by], [W - by, by], [W - by, D - by], [by, D - by]] as Vec2[]).map(([x, y]): Vec3 => [x, y, at(x, y) + z]);
  return [...ring(lo + e, -deep), ...ring(lo, -deep + e), ...ring(lo, 3)];
}

/* ---------- The ties of a two-sided roof ---------- */

/** What the ties go between: the storey's size, which way the ridge runs, the pitch, and what of the inside the frames under the panels take from the outside of the walls. */
export interface TieRoom { W: number; D: number; ridge: string; t: number; inner: number; drop: number; blocked: readonly { name: string; box: readonly number[] }[] }
const thick = () => Math.max(2.4, 3 * detailScale());
/** Where the ties stand along the ridge: spread evenly, each moved to the nearest place that is free. Null where there is no room for them, with what is in the way. */
export function tiePlaces(count: number, r: TieRoom): { at: number[]; free: number; way: string | null } {
  const deep = r.ridge === 'depth', long = deep ? r.D : r.W, h = thick() / 2 + 0.6, from = r.inner + h, to = long - r.inner - h, at: number[] = [];
  let way: string | null = null;
  const free = (v: number) => !r.blocked.some(({ name, box }) => { const hit = v + h > box[deep ? 1 : 0] && v - h < box[deep ? 3 : 2]; if (hit) way ??= name; return hit; });
  // A tie needs room across as well: a triangle that is more than its two bars.
  if (to < from || (deep ? r.W : r.D) < 2 * r.inner + 4 * thick()) return { at: [], free: 0, way: 'the walls' };
  const apart = 3 * thick(), spots: number[] = [];
  for (let v = from; v <= to + 1e-6; v += 0.5) if (free(v)) spots.push(Math.round(v * 100) / 100);
  const most: number[] = [];
  for (const v of spots) if (!most.length || v - most.at(-1)! >= apart) most.push(v);
  if (most.length < count) return { at: [], free: most.length, way };
  for (let i = 0; i < count; i++) {
    const want = from + ((i + 0.5) * (to - from)) / count, near = spots.filter((v) => at.every((q) => Math.abs(q - v) >= apart)).sort((p, q) => Math.abs(p - want) - Math.abs(q - want))[0];
    // Taken by the ones before it: the evenest there is instead.
    if (near === undefined) return { at: Array.from({ length: count }, (_, j) => most[Math.round((j * (most.length - 1)) / Math.max(1, count - 1))]), free: most.length, way };
    at.push(near);
  }
  return { at: at.sort((p, q) => p - q), free: most.length, way };
}
/** Refuses a roof its ties have no room under. */
export function checkTies(count: number, r: TieRoom) {
  const { at, free, way } = tiePlaces(count, r);
  if (at.length) return;
  if (free) throw Error('There is room for ' + free + (free > 1 ? ' ties' : ' tie') + ' under the ridge of this roof: choose ' + free + '.');
  throw Error('The ties that hold a two-sided roof together have no room under its ridge' + (way && way !== 'the walls' ? ' for ' + way + ': move or shorten that, turn the ridge the other way' : ': make the building larger') + ', or choose Fixed with glue.');
}
/** The ties: flat frames across the building under both slopes, on a wide one only its middle, so they fit the plate; z from the eaves up. */
export function tieParts(count: number, r: TieRoom, eave: number): PlainPart[] {
  const deep = r.ridge === 'depth', span = deep ? r.W : r.D, k = detailScale(), h = thick(), bar = Math.max(2, 4 * k), u0 = Math.max(r.inner + 0.3, span / 2 - 88), zAt = (u: number) => r.t * Math.min(u, span - u), foot = Math.max(-r.drop, zAt(u0) - bar);
  const outline: Ring = [[u0, foot], [span - u0, foot], [span - u0, zAt(u0)], [span / 2, zAt(span / 2)], [u0, zAt(u0)]];
  return tiePlaces(count, r).at.map((v, i): PlainPart => ({
    id: 'roof-tie-' + (i + 1), name: 'Roof tie ' + (i + 1), role: 'lip', pose: deep ? [0, 1, 0] : [1, 0, 0], apart: [0, 0, 0],
    make: (T) => {
      const all = T.poly(outline);
      let section = all;
      // Hollow where there is room for it, a post in the middle.
      const hollow = T.own(all.offset(-bar, 'Miter', 3));
      if (!hollow.isEmpty()) {
        const cut = T.own(hollow.subtract(T.poly([[span / 2 - bar / 2, foot - 1], [span / 2 + bar / 2, foot - 1], [span / 2 + bar / 2, 1e3], [span / 2 - bar / 2, 1e3]])));
        const open = T.own(T.own(cut.offset(-0.8, 'Miter', 3)).offset(0.8, 'Miter', 3));
        if (!open.isEmpty()) section = T.own(all.subtract(open));
      }
      return deep ? T.sweep(section, [1, 0, 0], [0, 0, 1], [0, 0, eave], [0, 1, 0], v - h / 2, v + h / 2) : T.sweep(section, [0, 1, 0], [0, 0, 1], [0, 0, eave], [1, 0, 0], v - h / 2, v + h / 2);
    },
  }));
}
