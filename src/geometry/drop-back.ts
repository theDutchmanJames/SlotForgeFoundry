// A building over the track that lifts off to reach a car under it: plates or
// feet that stay on the table inside the hollow of its base, so that it drops
// back in the same place without glue, and notches under the edge of its base
// for the fingers. They belong to a passage open for the track (passage.ts):
// the plates and feet are parts of it, the notches are cut into the base.
import { pick, type Field } from './extra-fields.ts';
import { halves, half } from './plain-shapes.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import type { Manifold, Vec3 } from '../types.ts';

type Box = [x0: number, y0: number, x1: number, y1: number];
type Side = 'front' | 'back' | 'left' | 'right';
export const LIFT_FIELDS: readonly Field[] = [
  pick('seat', 'Drops back into place on', 'none', ['none', 'Nothing: it is glued down or stands loose'], ['plates', 'Locating plates on the table'], ['feet', 'Feet at its corners']),
  // Not a length of the building: the same at every scale.
  pick('seatPlay', 'Play round them', '0.4', ...['0.2', '0.3', '0.4', '0.5', '0.6', '0.8', '1'].map((v): [string, string] => [v, v + ' mm'])),
  pick('grip', 'To lift it by', 'none', ['none', 'Nothing'], ['notches', 'Finger notches under the base']),
];
export interface LiftSettings { way: string; at: number; width: number; track: string; seat: string; seatPlay: string; grip: string }
/** What it needs to know of a base: how far it reaches past each wall, how high it is hollow, the thickness of its rim and of its top; whether it is solid for the sake of its floor. */
export interface LiftBase { ledge: number; hollow: number; rim: number; deck: number; sides: readonly [left: number, right: number]; back: number; solid: boolean }
/** A notch for the fingers: the wall it is under, its middle along that wall on the plan (x or y), and how wide it is. */
export interface Grip { wall: Side; at: number; wide: number }
interface House { width: number; depth: number; baseHeight: number }

/** Sizes that belong to a hand and a printer, not to the building: the same at every scale. */
export const LIFT = Object.freeze({ high: 3, under: 0.5, least: 1.4, ring: 10, foot: 20, footWide: 9, finger: 24, reach: 13, grip: 2.4, outside: 18, corner: 12, edge: 0.5 });
const mm = (v: number) => String(Math.round(v * 10) / 10);
const up = (v: number) => mm(Math.ceil(v * 10 - 1e-6) / 10);
/** The settings that say nothing as the others stand. */
export const idleLift = (e: { [key: string]: unknown }) => (e.track !== 'yes' ? ['seat', 'seatPlay', 'grip'] : e.seat === 'none' ? ['seatPlay'] : []);
/** The passage a building lifts off with, if any. */
export const liftOf = (b: { extras?: readonly any[] | null }): LiftSettings | null =>
  (b.extras ?? []).find((e) => e?.type === 'passage' && e.track === 'yes' && ((e.seat ?? 'none') !== 'none' || (e.grip ?? 'none') !== 'none')) ?? null;

/** The base on both sides of the track, out to its edge; the first is the left one, or the one at the front. */
function halvesOf(e: LiftSettings, b: House, base: LiftBase): Box[] {
  const [l, r] = base.sides, m = base.ledge, h = e.width / 2;
  return e.way === 'side' ? [[-l, -m, b.width + r, e.at - h], [-l, e.at + h, b.width + r, b.depth + base.back]] : [[-l, -m, e.at - h, b.depth + base.back], [e.at + h, -m, b.width + r, b.depth + base.back]];
}
/** The room inside the rim on both sides. */
const hollows = (e: LiftSettings, b: House, base: LiftBase) => halvesOf(e, b, base).map(([x0, y0, x1, y1]): Box => [x0 + base.rim, y0 + base.rim, x1 - base.rim, y1 - base.rim]);
const NAMES = (e: LiftSettings) => (e.way === 'side' ? ['front', 'back'] : ['left', 'right']);
const meets = (a: readonly number[], c: readonly number[]) => a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3];

/** The edge of the base under a wall, `along` it from u0 to u1, from n0 outside the edge to n1 inside it. */
function edgeBox(b: House, base: LiftBase, wall: Side, u0: number, u1: number, n0: number, n1: number): Box {
  const [l, r] = base.sides, m = base.ledge;
  return wall === 'front' ? [u0, -m - n0, u1, -m + n1] : wall === 'back' ? [u0, b.depth + base.back - n1, u1, b.depth + base.back + n0] : wall === 'left' ? [-l - n0, u0, -l + n1, u1] : [b.width + r - n1, u0, b.width + r + n0, u1];
}
/**
 * Where the notches go: under both ends, in the middle or as near to it as
 * the things on the table let them; at an end against a neighbour or a
 * backdrop under the two sides next to it instead. Throws where a hand cannot get at the base.
 */
export function gripsOf(e: LiftSettings, b: House, base: LiftBase, near: readonly { name: string; box: readonly number[] }[], name = 'Passage'): Grip[] {
  if (e.grip !== 'notches') return [];
  const parts = halvesOf(e, b, base);
  return NAMES(e).flatMap((end, i): Grip[] => {
    const shut = (end === 'left' && base.sides[0] === 0) || (end === 'right' && base.sides[1] === 0) || (end === 'back' && base.back === 0), part = parts[i];
    return (!shut ? [end as Side] : end === 'back' ? (['left', 'right'] as const) : base.back ? (['front', 'back'] as const) : (['front'] as const)).map((wall) => {
      const alongX = wall === 'front' || wall === 'back', [from, to] = alongX ? [part[0], part[2]] : [part[1], part[3]], L = to - from, wide = Math.min(LIFT.finger, L * 0.45);
      const lo = from + Math.min(LIFT.corner, L * 0.2) + wide / 2, hi = to - Math.min(LIFT.corner, L * 0.2) - wide / 2, mid = (from + to) / 2;
      let blocked = '';
      for (let d = 0; d <= hi - mid + 1; d += 1)
        for (const at of [mid + d, mid - d]) {
          if (at < lo - 0.01 || at > hi + 0.01) continue;
          const zone = edgeBox(b, base, wall, at - wide / 2, at + wide / 2, LIFT.outside, -0.1), hit = near.find((q) => meets(zone, q.box));
          if (!hit) return { wall, at, wide };
          blocked ||= hit.name;
        }
      throw Error(name + ': your fingers cannot get under the base at the ' + wall + ', ' + (blocked || 'the corner') + ' is in the way. Move that, or choose Nothing for To lift it by.');
    });
  });
}
/** What cannot be, with a value that works. */
export function checkDropBack(e: LiftSettings, b: House, base: LiftBase, near: readonly { name: string; box: readonly number[] }[], others: number, name: string) {
  const what = e.seat === 'plates' ? 'locating plates' : e.seat === 'feet' ? 'feet to drop onto' : 'finger notches';
  if (others) throw Error(name + ': a building with one way for the track through it can have ' + what + '. Take the other passage off, or choose Nothing.');
  if (base.solid) throw Error(name + ': ' + what + ' go in the hollow under the base, and with this floor the base is solid. Choose one of the first six floors in the list, Plain to Brick paving, or choose Nothing.');
  const least = Math.max(e.seat !== 'none' ? LIFT.least : 0, e.grip === 'notches' ? LIFT.grip : 0);
  if (base.hollow < least - 0.011) throw Error(name + ': ' + (e.grip === 'notches' && LIFT.grip === least ? 'finger notches' : what) + ' need a higher base: make it at least ' + up(base.deck + least) + ' mm high.');
  const small = hollows(e, b, base).findIndex(([x0, y0, x1, y1]) => Math.min(x1 - x0, y1 - y0) < 6);
  if (e.seat !== 'none' && small >= 0) throw Error(name + ': there is too little of the building at its ' + NAMES(e)[small] + ' for ' + what + '. Make it wider there, or the passage narrower.');
  if (e.seat === 'feet')
    for (const foot of feetOf(e, b, base)) {
      const hit = near.find((q) => meets(foot.box, q.box));
      if (hit) throw Error(name + ': ' + hit.name + ' goes down to the table at the ' + foot.which + ' corner, where a foot would be. Choose Locating plates on the table.');
    }
  gripsOf(e, b, base, near, name);
}
/** The feet: an L at each of the corners on the outside, along both edges of the hollow. */
function feetOf(e: LiftSettings, b: House, base: LiftBase): { box: Box; right: number; back: number; which: string; wide: number; long: number }[] {
  const play = Number(e.seatPlay);
  return hollows(e, b, base).flatMap(([x0, y0, x1, y1], i) => {
    const X0 = x0 + play, Y0 = y0 + play, X1 = x1 - play, Y1 = y1 - play, long = Math.min(LIFT.foot, (X1 - X0) * 0.42, (Y1 - Y0) * 0.42), wide = Math.min(LIFT.footWide, long);
    return (e.way === 'side' ? [[0, i], [1, i]] : [[i, 0], [i, 1]]).map(([right, back]) => ({
      right, back, wide, long, which: (back ? 'back' : 'front') + ' ' + (right ? 'right' : 'left'), box: [right ? X1 - long : X0, back ? Y1 - long : Y0, right ? X1 : X0 + long, back ? Y1 : Y0 + long] as Box,
    }));
  });
}
/** A notch as a box to cut out of the rim of the base. */
export function gripCut(q: Grip, b: House, base: LiftBase): [number, number, number, number, number, number] {
  const [x0, y0, x1, y1] = edgeBox(b, base, q.wall, q.at - q.wide / 2, q.at + q.wide / 2, 1, base.rim + 0.01);
  return [x0, y0, -1, x1, y1, base.hollow];
}

/** A plate with its upper edge bevelled, so that the base finds its way over it. */
function bevelled(T: Tools, [x0, y0, x1, y1]: Box, high: number): Manifold {
  const c = Math.min(LIFT.edge, high / 3), ring = (d: number, z: number): Vec3[] => [[x0 + d, y0 + d, z], [x1 - d, y0 + d, z], [x1 - d, y1 - d, z], [x0 + d, y1 - d, z]];
  return T.own(T.wasm.Manifold.hull([...ring(0, 0), ...ring(0, high - c), ...ring(c, high)]));
}
/** What stays on the table: the plates or the feet, each flat on the plate of the printer as it lies there. */
export function seatParts(e: LiftSettings, b: House, base: LiftBase, grips: () => readonly Grip[], down: () => readonly { box: readonly number[] }[] = () => []): PlainPart[] {
  if (e.track !== 'yes' || (e.seat ?? 'none') === 'none') return [];
  const play = Number(e.seatPlay), high = Math.min(LIFT.high, base.hollow - LIFT.under), up: Vec3 = [0, 0, 1], names = NAMES(e);
  /** Room for the fingers behind each notch, `more` round it. */
  const hands = (T: Tools, more: number) => grips().map((q) => T.box(...(([x0, y0, x1, y1]) => [x0, y0, -1, x1, y1, high + 1] as const)(edgeBox(b, base, q.wall, q.at - q.wide / 2 - 1 - more, q.at + q.wide / 2 + 1 + more, 1, LIFT.reach + more))));
  if (e.seat === 'feet')
    return feetOf(e, b, base).map(({ box, right, back, which, wide, long }): PlainPart => ({
      id: 'foot-' + (back ? 'b' : 'f') + (right ? 'r' : 'l'), name: 'foot on the table, ' + which, role: 'buildingBase', pose: up, apart: [right ? 8 : -8, back ? 8 : -8, -18],
      make: (T) => {
        const [x0, y0, x1, y1] = box, inner = T.box(right ? x0 - 1 : x0 + wide, back ? y0 - 1 : y0 + wide, -1, right ? x1 - wide : x1 + 1, back ? y1 - wide : y1 + 1, high + 1);
        return T.minus(bevelled(T, box, high), ...(long - wide > 1 ? [inner] : []), ...hands(T, 0));
      },
    }));
  return hollows(e, b, base).flatMap(([hx0, hy0, hx1, hy1], i): PlainPart[] => {
    const at: Box = [hx0 + play, hy0 + play, hx1 - play, hy1 - play], [x0, y0, x1, y1] = at, W = x1 - x0, D = y1 - y0, away: Vec3 = e.way === 'side' ? [0, i ? 8 : -8, -18] : [i ? 8 : -8, 0, -18];
    const across = halves(x0, x1), deep = halves(y0, y1), one = across.length === 1 && deep.length === 1, gap = 0.3;
    // Clear of a tower that goes down through the base to the table.
    const clear = down().filter((q) => meets(at, q.box)).map(({ box: q }) => q);
    // Open in the middle where that saves anything: a ring stays one body, also in two halves or four quarters.
    const open = !clear.length && Math.min(W, D) > 2 * LIFT.ring + 8 && across.length < 3 && deep.length < 3;
    return across.flatMap(([u0, u1], j) => deep.map(([v0, v1], n): PlainPart => {
      const of = j * deep.length + n + 1, all = across.length * deep.length;
      return {
        id: 'plate-' + (i + 1) + (one ? '' : half([...across, ...deep], j * deep.length + n).id), name: 'locating plate, ' + names[i] + (one ? '' : ' ' + of + ' of ' + all), role: 'buildingBase', pose: up, apart: away,
        make: (T) => {
          let solid = bevelled(T, at, high);
          if (open) {
            const hole = T.box(x0 + LIFT.ring, y0 + LIFT.ring, -1, x1 - LIFT.ring, y1 - LIFT.ring, high + 1);
            solid = T.minus(solid, T.minus(hole, ...hands(T, LIFT.ring)));
          }
          solid = T.minus(solid, ...hands(T, 0), ...clear.map((q) => T.box(q[0] - play - 0.5, q[1] - play - 0.5, -1, q[2] + play + 0.5, q[3] + play + 0.5, high + 1)));
          return one ? solid : T.own(solid.intersect(T.box(j ? u0 + gap / 2 : u0 - 1, n ? v0 + gap / 2 : v0 - 1, -1, j < across.length - 1 ? u1 - gap / 2 : u1 + 1, n < deep.length - 1 ? v1 - gap / 2 : v1 + 1, high + 1)));
        },
      };
    }));
  });
}
