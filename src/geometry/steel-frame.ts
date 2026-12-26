// Steelwork for any standard building: portal frames inside (two I-beam
// columns with a truss or a beam from one to the other, right under the roof
// or the floor above), and I-beam columns on the outside of the walls. With
// walls or the roof left out the frames show: a bare steel building, or one
// half clad; beams along the eaves and a cross in the end bays then tie them.
//
// Each frame prints lying on its side: the hollow of the I is a short bridge
// between its two flanges, nothing else hangs. It stands on the floor, glued.
import type { KitShapes } from './kit-shapes.ts';
import { barRing } from './lattice.ts';
import { LEAST, detailScale } from './thickness.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

type Wall = 'front' | 'back' | 'left' | 'right';
const WALLS: readonly Wall[] = ['front', 'back', 'left', 'right'];

/** What joins the columns of a frame at the top. */
export const STEEL_TOPS = Object.freeze([
  ['pratt', 'Truss, posts and diagonals'],
  ['warren', 'Truss, zigzag'],
  ['cross', 'Truss, crosses'],
  ['beam', 'A single beam'],
] as const);
export type SteelTop = (typeof STEEL_TOPS)[number][0];
/** Which way the frames span. */
export const STEEL_SPANS = Object.freeze([
  ['auto', 'With the roof'],
  ['width', 'From side to side'],
  ['depth', 'From front to back'],
] as const);

export interface Steel {
  /** Frames inside, on every storey. */
  inside: boolean;
  across: (typeof STEEL_SPANS)[number][0];
  /** From one frame, or one outside column, to the next: about this far. */
  spacing: number;
  /** How deep a beam or a column is, seen from its side, and how wide its flanges are. */
  beam: number;
  flange: number;
  top: SteelTop;
  /** How deep the truss is where it meets the columns. */
  trussDeep: number;
  /** Plates with rivets where the members meet. */
  rivets: boolean;
  /** The walls with columns on the outside. */
  outside: Wall[];
}
export const STEEL_DEFAULTS: Readonly<Steel> = Object.freeze({ inside: true, across: 'auto', spacing: 55, beam: 7, flange: 5, top: 'pratt', trussDeep: 16, rivets: true, outside: Object.freeze([]) as unknown as Wall[] });
/** At 1:32; a building at another scale has them in proportion. */
export const STEEL_LIMITS = Object.freeze({ spacing: [15, 300], beam: [3, 20], flange: [2, 15], trussDeep: [5, 60] } as const);

/** The steelwork of a building as saved, checked; null when it has none. */
export function checkSteel(v: unknown): Steel | null {
  if (v == null) return null;
  if (typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some((k) => !Object.hasOwn(STEEL_DEFAULTS, k))) throw Error('The steelwork has a setting it does not know.');
  const s: Steel = { ...STEEL_DEFAULTS, ...(v as Partial<Steel>) };
  if (typeof s.inside !== 'boolean' || typeof s.rivets !== 'boolean') throw Error('Choose whether there are steel frames inside, and whether they have rivets.');
  if (!STEEL_TOPS.some(([id]) => id === s.top)) throw Error('Choose a truss or a beam for the steel frames.');
  if (!STEEL_SPANS.some(([id]) => id === s.across)) throw Error('Choose which way the steel frames span.');
  const NAMES = { spacing: 'The steel frames stand', beam: 'A steel beam is', flange: 'The flanges of a steel beam are', trussDeep: 'A steel truss is' };
  const AFTER = { spacing: ' mm apart.', beam: ' mm deep.', flange: ' mm wide.', trussDeep: ' mm deep at the columns.' };
  for (const k of ['spacing', 'beam', 'flange', 'trussDeep'] as const) {
    const lo = Math.max(LEAST, Math.floor(STEEL_LIMITS[k][0] * detailScale() * 100) / 100),
      hi = Math.ceil(STEEL_LIMITS[k][1] * detailScale() * 100) / 100;
    if (!Number.isFinite(s[k]) || s[k] < lo || s[k] > hi) throw Error(NAMES[k] + ' ' + lo + ' to ' + hi + AFTER[k]);
  }
  if (!Array.isArray(s.outside) || s.outside.some((w) => !WALLS.includes(w)) || new Set(s.outside).size !== s.outside.length) throw Error('Choose the walls with steel columns outside, each once.');
  if (!s.inside && !s.outside.length) return null;
  return { ...s, outside: WALLS.filter((w) => s.outside.includes(w)) };
}

/** A storey as the steelwork sees it. */
export interface SteelStorey {
  n: number;
  ox: number;
  oy: number;
  width: number;
  depth: number;
  floor: number;
  eave: number;
  label: string;
  /** Its walls lean out or it has none: no columns on them. */
  bareOutside: boolean;
  /** Along each wall what a column outside keeps clear of: [from, to]. */
  taken: Record<Wall, Vec2[]>;
  /** Where no frame stands, for frames that span the width (along the depth) and for those that span the depth: doors its columns would stand in, walls and props. */
  blocked: { width: Vec2[]; depth: Vec2[] };
}
export interface SteelRoom {
  storeys: SteelStorey[];
  /** From the outside of a wall to what stands in from it: the wall and its clearance. */
  wall: number;
  /** The frame under a ceiling: how deep it hangs, how far it reaches in with its tabs, and how far a corner brace does. */
  lip: { deep: number; in: number };
  corner: number;
  /** The way a sloped roof falls: frames span it. */
  falls: 'width' | 'depth';
  leaveOut: readonly string[];
  /** The ceiling over a point of a storey; just outside its walls, the underside of the roof's overhang. */
  ceiling: (s: SteelStorey, x: number, y: number) => number;
}
export interface SteelId {
  id: string;
  name: string;
  role: 'frame';
}
export interface SteelPart extends SteelId {
  solid: Manifold;
  outward: Vec3;
  apart: Vec3;
}

const spans = (s: Steel, room: SteelRoom) => (s.across === 'auto' ? room.falls : s.across);
/** Clear of what a frame stands against. */
const GAP = 0.3;

/** Where the frames of a storey stand, along the building: their middles. */
export function framePlaces(st: Steel, room: SteelRoom, s: SteelStorey): number[] {
  const alongY = spans(st, room) === 'width',
    L = alongY ? s.depth : s.width;
  const edge = room.wall + room.corner + st.flange / 2 + 1;
  if (L - 2 * edge < 0) return [L / 2];
  const n = Math.max(1, Math.round((L - 2 * edge) / st.spacing));
  const pitch = (L - 2 * edge) / n,
    pad = st.flange / 2 + 0.6;
  const taken: Vec2[] = [];
  for (const [a, c] of [...s.blocked[alongY ? 'width' : 'depth']].sort((p, q) => p[0] - q[0])) {
    const last = taken.at(-1);
    if (last && a - pad <= last[1]) last[1] = Math.max(last[1], c + pad);
    else taken.push([a - pad, c + pad]);
  }
  // One that would stand in a door or in a wall moves to the nearest place beside it, or is left out where there is none.
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const at = edge + i * pitch,
      block = taken.find(([a, c]) => at > a && at < c);
    const spots = (block ? [...block] : [at]).filter((v) => v >= edge - 1e-6 && v <= L - edge + 1e-6 && out.every((o) => Math.abs(o - v) > 2 * st.flange));
    if (spots.length) out.push(spots.reduce((p, q) => (Math.abs(q - at) < Math.abs(p - at) ? q : p)));
  }
  return out.sort((a, c) => a - c);
}

/** Where the columns outside a wall stand, from its left end on the plan: none where a window, a door or lettering is. */
export function columnPlaces(st: Steel, s: SteelStorey, wall: Wall): number[] {
  if (s.bareOutside) return [];
  const L = wall === 'front' || wall === 'back' ? s.width : s.depth,
    half = st.flange / 2,
    edge = half + 1;
  const n = Math.max(1, Math.round((L - 2 * edge) / st.spacing));
  return Array.from({ length: n + 1 }, (_, i) => edge + (i * (L - 2 * edge)) / n).filter((u) => s.taken[wall].every(([a, c]) => u + half < a || u - half > c));
}

/** The walls between which a storey's frames are tied: those along the building, where they are left out. */
const openSides = (st: Steel, room: SteelRoom): Wall[] => (spans(st, room) === 'width' ? (['left', 'right'] as Wall[]) : (['front', 'back'] as Wall[])).filter((w) => room.leaveOut.includes(w));

/** The steel parts of a building, without geometry. */
export function steelIds(st: Steel, room: SteelRoom): SteelId[] {
  const out: SteelId[] = [];
  for (const s of room.storeys) {
    const n = s.n > 1 ? String(s.n) : '';
    if (st.inside) {
      const places = framePlaces(st, room, s);
      places.forEach((_, i) => out.push({ id: 'steel' + n + '-frame-' + (i + 1), name: 'Steel frame ' + (i + 1) + s.label, role: 'frame' }));
      if (places.length > 1) {
        for (const w of openSides(st, room)) out.push({ id: 'steel' + n + '-cross-' + w, name: 'Steel cross, ' + w + s.label, role: 'frame' });
        if (s === room.storeys.at(-1) && room.leaveOut.includes('roof'))
          for (const w of spans(st, room) === 'width' ? ['left', 'right'] : ['front', 'back']) out.push({ id: 'steel' + n + '-eaves-' + w, name: 'Steel eaves beam, ' + w + s.label, role: 'frame' });
      }
    }
    for (const w of st.outside)
      if (!room.leaveOut.includes(w)) columnPlaces(st, s, w).forEach((_, i) => out.push({ id: 'steel' + n + '-column-' + w + '-' + (i + 1), name: 'Steel column, ' + w + ' ' + (i + 1) + s.label, role: 'frame' }));
  }
  return out;
}

/** Points on a line through one another's middle are left out. */
const straight = (pts: Vec2[]) =>
  pts.filter((p, i) => {
    const a = pts[i - 1], c = pts[i + 1];
    return !a || !c || Math.abs((p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0])) > 1e-6;
  });

/**
 * The steelwork, where it stands. `wallsOf`: the outside walls as made, which
 * a column outside is cut to fit against, texture, plinth and cornice
 * included. `plateRoom`: the longest side of the plate; a longer frame is cut
 * with a half lap.
 */
export function buildSteel(wasm: Wasm, own: Own, { poly, sweep }: Pick<KitShapes, 'poly' | 'sweep'>, st: Steel, room: SteelRoom, { wallsOf, plateRoom, storeyApart }: { wallsOf: (s: SteelStorey, w: Wall) => Manifold[]; plateRoom: number | null; storeyApart: number }): SteelPart[] {
  const { Manifold, CrossSection } = wasm;
  const join = (list: Manifold[]) => (list.length === 1 ? list[0] : own(Manifold.union(list)));
  const flat = (list: (CrossSection | Ring)[]) => own(CrossSection.union(list.map((q) => (Array.isArray(q) ? poly(q) : q))));
  const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const names = new Map(steelIds(st, room).map((q) => [q.id, q]));
  const out: SteelPart[] = [];
  const B = st.beam,
    F = st.flange;
  // A flange is as thick as a fifth of the beam, at least two lines of a nozzle; the hollow leaves a web of a third.
  const edge = Math.min(B / 3, Math.max(0.9, B / 5)),
    web = Math.max(0.8, F / 3),
    hollow = (F - web) / 2;
  const brace = Math.min(B, Math.max(1.2, B * 0.36));
  const width = spans(st, room) === 'width';
  // u across the building, w along it, z up.
  const U: Vec3 = width ? [1, 0, 0] : [0, 1, 0],
    W: Vec3 = width ? [0, 1, 0] : [1, 0, 0],
    Z: Vec3 = [0, 0, 1];

  const deepOf = (high: number) => Math.max(Math.min(st.trussDeep, high / 3), room.lip.deep + GAP + B * 0.6);
  for (const s of room.storeys) {
    const n = s.n > 1 ? String(s.n) : '',
      apart: Vec3 = [0, 0, (s.n - 1) * storeyApart];
    const S = width ? s.width : s.depth,
      at: Vec3 = [s.ox, s.oy, 0];
    const u0 = room.wall + GAP,
      u1 = S - room.wall - GAP;
    if (st.inside) {
      if (u1 - u0 < 4 * B) throw Error('The steel frames' + s.label + ' have no room between the walls: make the beams less deep.');
      const places = framePlaces(st, room, s);
      if (!places.length) throw Error('There is no place for a steel frame' + s.label + ' between the doors and the walls: let the frames span the other way.');
      const notch = room.lip.in + GAP;
      let foot = 0;
      places.forEach((w, i) => {
        const ref = names.get('steel' + n + '-frame-' + (i + 1))!;
        // The ceiling along the frame, the lower of its two faces; lower still at the walls, under the lip.
        const high = (u: number) => Math.min(...[w - F / 2, w + F / 2].map((v) => (width ? room.ceiling(s, u, v) : room.ceiling(s, v, u)))) - GAP;
        const N = 96;
        const us = [...Array.from({ length: N + 1 }, (_, k) => u0 + ((u1 - u0) * k) / N), S / 2].sort((a, c) => a - c).filter((u, k, all) => !k || u - all[k - 1] > 1e-6);
        const roofLine = straight(us.map((u): Vec2 => [u, high(u)]));
        const eaves = Math.min(high(u0), high(u1));
        // On a low storey the truss is less deep: it leaves two thirds of the height free.
        const deep = deepOf(eaves - s.floor);
        const zLow = eaves - deep;
        if (zLow - s.floor < 2 * B) throw Error('The steel frames' + s.label + ' leave no height under them: make the truss or the beams less deep.');
        // Everything under the roof line and inside the notches at the walls.
        const room2 = flat([[...roofLine, [u1, s.floor - 1], [u0, s.floor - 1]]]);
        const cut = flat([
          [[u0 - 1, 2 * high(u0) - high(u0 + 1) - room.lip.deep - GAP], [u0 + notch, high(u0 + notch) - room.lip.deep - GAP], [u0 + notch, high(u0 + notch) + 99], [u0 - 1, high(u0) + 99]],
          [[u1 - notch, high(u1 - notch) - room.lip.deep - GAP], [u1 + 1, 2 * high(u1) - high(u1 - 1) - room.lip.deep - GAP], [u1 + 1, high(u1) + 99], [u1 - notch, high(u1 - notch) + 99]],
        ]);
        const inRoom = (cs: CrossSection) => own(own(cs.intersect(room2)).subtract(cut));
        /** A band under the roof line. */
        const under = (d: number) => flat([[...roofLine, ...[...roofLine].reverse().map(([u, z]): Vec2 => [u, z - d])]]);
        const columns = [rect(u0, s.floor, u0 + B, eaves), rect(u1 - B, s.floor, u1, eaves)];
        const heavy: (CrossSection | Ring)[] = [...columns],
          light: Ring[] = [],
          plates: Ring[] = [],
          rivets: Vec2[] = [];
        // A foot under each column, as far as it can reach in.
        foot = Math.max(1.2, B / 5);
        const feet = [rect(u0, s.floor, u0 + B * 1.5, s.floor + foot), rect(u1 - B * 1.5, s.floor, u1, s.floor + foot)];
        const chord = Math.max(1.6, B * 0.42);
        const topOf = (u: number) => high(u);
        const plate = (u: number, z: number, r: number) => {
          plates.push([[u - r, z - r * 0.7], [u + r, z - r * 0.7], [u + r, z + r * 0.7], [u - r, z + r * 0.7]]);
          rivets.push([u - r * 0.55, z], [u + r * 0.55, z]);
        };
        if (st.top === 'beam') {
          heavy.push(under(Math.max(B, room.lip.deep + GAP + B * 0.6)));
          // A haunch in each corner.
          const h = B * 1.6,
            z = (u: number) => topOf(u) - B * 0.6;
          for (const [a, d] of [[u0 + B, 1], [u1 - B, -1]] as Vec2[]) {
            plates.push([[a - d, z(a) - h - B * 0.4], [a, z(a) - h - B * 0.4], [a + d * h, z(a + d * h) - B * 0.4], [a + d * h, z(a + d * h)], [a - d, z(a)]]);
            rivets.push([a + d * h * 0.2, z(a) - h * 0.75], [a + d * h * 0.2, z(a) - h * 0.4], [a + d * h * 0.6, z(a + d * h * 0.6) - B * 0.45]);
          }
        } else {
          heavy.push(under(chord), rect(u0, zLow, u1, zLow + chord));
          const a = u0 + B / 2,
            c = u1 - B / 2,
            mean = (topOf(a) + topOf((a + c) / 2)) / 2 - zLow;
          // Bays about as wide as the truss is high, halfway up its slope; an even number.
          const bays = Math.max(2, 2 * Math.round((c - a) / Math.max(mean, B * 2) / 2));
          const x = (k: number) => a + ((c - a) * k) / bays,
            low = zLow + chord / 2,
            up = (k: number) => topOf(x(k)) - chord / 2;
          for (let k = 0; k <= bays; k++) {
            if (st.top !== 'warren' && k > 0 && k < bays) light.push(barRing([x(k), low], [x(k), up(k)], brace));
            if (k === bays) break;
            const first = k < bays / 2;
            if (st.top === 'cross') light.push(barRing([x(k), low], [x(k + 1), up(k + 1)], brace), barRing([x(k), up(k)], [x(k + 1), low], brace));
            else if (st.top === 'warren' ? k % 2 === 0 : !first) light.push(barRing([x(k), low], [x(k + 1), up(k + 1)], brace));
            else light.push(barRing([x(k), up(k)], [x(k + 1), low], brace));
          }
          const r = B * 0.46;
          for (let k = 0; k <= bays; k++) {
            if (st.top !== 'warren' || k % 2 === 0 || !k || k === bays) plate(x(k), low + chord * 0.2, r);
            if (k > 0 && k < bays && (st.top !== 'warren' || k % 2)) plate(x(k), up(k) - chord * 0.2, r);
          }
        }
        const solidHeavy = inRoom(flat(heavy)),
          whole2 = inRoom(flat([...heavy, ...feet, ...light, ...(st.rivets ? plates : [])]));
        // The hollows: the heavy members in from their edges, one by one so that each keeps its flanges.
        const hollows = inRoom(flat(heavy.map((q) => own((Array.isArray(q) ? poly(q) : q).offset(-edge, 'Miter')))));
        const spared = flat([...feet, ...(st.rivets ? plates : [])]);
        const sunk = own(hollows.subtract(own(spared.offset(0.01, 'Miter'))));
        const pieces: Vec2[] = [];
        const long = plateRoom === null || u1 - u0 <= plateRoom ? 1 : Math.ceil((u1 - u0 + 2 * B) / plateRoom);
        for (let k = 0; k < long; k++) pieces.push([u0 + ((u1 - u0) * k) / long, u0 + ((u1 - u0) * (k + 1)) / long]);
        const slab = (cs: CrossSection, from: number, to: number) => sweep(cs, U, Z, at, W, w + from, w + to);
        const half = F / 2;
        pieces.forEach(([p0, p1], k) => {
          // Face up: the front (or the left) side, of every second piece the other one, so that a lap lies on the plate.
          const face = k % 2 ? 1 : -1;
          const lap = B / 2;
          const bodyOf = (cs: CrossSection, thick: number) => {
            // The plate's side is flat right through; the light members lie on it.
            const z = face < 0 ? ([half - thick, half] as Vec2) : ([-half, -half + thick] as Vec2);
            const part = (a: number, c: number, from: number, to: number) => {
              const strip = own(cs.intersect(poly(rect(a, s.floor - 2, c, s.floor + 9999))));
              return strip.isEmpty() || to - from < 1e-6 ? [] : [slab(strip, from, to)];
            };
            if (long === 1) return part(u0 - 1, u1 + 1, ...z);
            // Its half next to the plate reaches past the cut, the other half stops short of it.
            const on = face < 0 ? ([0.05, half] as Vec2) : ([-half, -0.05] as Vec2),
              // Into the other half, which is there too all along it: two faces that only touch may stay apart.
              into = Math.min(0.3, half / 2),
              off = face < 0 ? ([-half, into] as Vec2) : ([-into, half] as Vec2);
            const clip = ([a, c]: Vec2): Vec2 => [Math.max(a, z[0]), Math.max(Math.max(a, z[0]), Math.min(c, z[1]))];
            const a = k ? lap - 0.1 : 1,
              c = k < long - 1 ? lap - 0.1 : 1,
              a2 = k ? -lap - 0.1 : 1,
              c2 = k < long - 1 ? -lap - 0.1 : 1;
            return [...part(p0 - a, p1 + c, ...clip(on)), ...part(p0 - a2, p1 + c2, ...clip(off))];
          };
          const lightThick = Math.max(1, F * 0.6);
          const made = [...bodyOf(solidHeavy, F), ...bodyOf(whole2, lightThick)];
          if (st.rivets && plates.length) made.push(...bodyOf(inRoom(flat(plates)), Math.min(F, lightThick + Math.max(0.4, F * 0.12))));
          made.push(...bodyOf(inRoom(flat(feet)), F));
          let solid = join(made);
          if (!sunk.isEmpty() && hollow > 0.2) {
            // Under the web only where the hollow is a short bridge.
            const cuts = [slab(sunk, face < 0 ? -half - 1 : half - hollow, face < 0 ? -half + hollow : half + 1)];
            if (B - 2 * edge <= 10) cuts.push(slab(sunk, face < 0 ? half - hollow : -half - 1, face < 0 ? half + 1 : -half + hollow));
            // The light members and the chords' ends are not hollowed on the plate's side.
            const keep = light.length ? bodyOf(inRoom(flat(light)), lightThick) : [];
            solid = own(solid.subtract(join(cuts)));
            if (keep.length) solid = join([solid, ...keep]);
          }
          if (st.rivets) {
            const r = Math.max(0.5, B * 0.1),
              h = Math.max(0.35, B * 0.06),
              top = Math.min(F, lightThick + Math.max(0.4, F * 0.12)) - half;
            const heads = rivets.filter(([u, z]) => u > p0 + (k ? lap + r : 0) && u < p1 - (k < long - 1 ? lap + r : 0) && z < high(u) - r).map(([u, z]) => {
              // A plate lies over a heavy member, whose face is higher.
              const probe = own(solidHeavy.intersect(poly(rect(u - 0.05, z - 0.05, u + 0.05, z + 0.05))));
              const level = probe.isEmpty() ? top : half;
              const dot = own(own(CrossSection.circle(r, 16)).translate([u, z]));
              return slab(dot, face < 0 ? -level - h : level - 0.2, face < 0 ? -level + 0.2 : level + h);
            });
            if (heads.length) solid = join([solid, ...heads]);
          }
          // A sliver a cut leaves loose is not printed.
          const bodies = solid.decompose();
          bodies.forEach(own);
          const kept = bodies.filter((q) => q.volume() > 1);
          solid = join(kept.length ? kept : bodies);
          out.push({
            ...ref,
            id: ref.id + (long > 1 ? '-' + (k + 1) : ''),
            name: ref.name + (long > 1 ? ', ' + (k + 1) + ' of ' + long : ''),
            solid,
            outward: W.map((v) => v * face || 0) as Vec3,
            apart,
          });
        });
      });
      if (places.length > 1) {
        // With a side left out: a cross between the first two columns, as deep as the light members.
        const thickX = Math.max(1.2, F * 0.4),
          uSide = (w: Wall) => (w === 'left' || w === 'front' ? u0 + (B - thickX) / 2 : u1 - (B + thickX) / 2);
        const [w0, w1] = [places[0] + F / 2 + 0.15, places[1] - F / 2 - 0.15];
        const eaves = Math.min(...places.slice(0, 2).flatMap((w) => [u0, u1].map((u) => (width ? room.ceiling(s, u, w) : room.ceiling(s, w, u))))) - GAP;
        const z0 = s.floor + foot + 0.2,
          z1 = eaves - deepOf(eaves - s.floor) - 0.2;
        for (const w of openSides(st, room)) {
          const ref = names.get('steel' + n + '-cross-' + w)!;
          const frame = flat([rect(w0, z0, w0 + brace, z1), rect(w1 - brace, z0, w1, z1), rect(w0, z0, w1, z0 + brace), rect(w0, z1 - brace, w1, z1), barRing([w0, z0], [w1, z1], brace), barRing([w0, z1], [w1, z0], brace)]);
          const solid = sweep(own(frame.intersect(poly(rect(w0, z0, w1, z1)))), W, Z, at, U, uSide(w), uSide(w) + thickX);
          const sign = w === 'left' || w === 'front' ? -1 : 1;
          out.push({ ...ref, solid, outward: U.map((v) => v * sign || 0) as Vec3, apart: [U[0] * sign * 15, U[1] * sign * 15, apart[2]] });
        }
        // Without a roof: a beam along the tops of the columns, in the notch its lip would hang in.
        if (s === room.storeys.at(-1) && room.leaveOut.includes('roof'))
          for (const w of width ? (['left', 'right'] as Wall[]) : (['front', 'back'] as Wall[])) {
            const ref = names.get('steel' + n + '-eaves-' + w)!;
            const near = w === 'left' || w === 'front',
              u = near ? u0 : u1,
              dir = near ? 1 : -1;
            const zAt = (q: number) => Math.min(...places.map((v) => (width ? room.ceiling(s, u + dir * q, v) : room.ceiling(s, v, u + dir * q)))) - GAP;
            // Its underside lies on the sloping foot of the notch; its top follows the roof.
            const reach = room.lip.in;
            const section: Ring = [[u, zAt(0) - room.lip.deep - GAP], [u + dir * reach, zAt(reach) - room.lip.deep - GAP], [u + dir * reach, zAt(reach)], [u, zAt(0)]];
            const from = places[0] - F / 2,
              to = places.at(-1)! + F / 2;
            const parts = plateRoom === null ? 1 : Math.ceil((to - from) / plateRoom);
            // Cut over a frame where there is one near, if every piece still fits the plate; else in equal pieces.
            const even = Array.from({ length: parts + 1 }, (_, k) => from + ((to - from) * k) / parts);
            const over = even.map((aim, k) => (!k || k === parts ? aim : places.reduce((q, v) => (Math.abs(v - aim) < Math.abs(q - aim) ? v : q))));
            const cuts = over.every((v, k) => !k || (v > over[k - 1] && v - over[k - 1] <= plateRoom!)) ? over : even;
            for (let k = 0; k < parts; k++)
              out.push({
                ...ref,
                id: ref.id + (parts > 1 ? '-' + (k + 1) : ''),
                name: ref.name + (parts > 1 ? ', ' + (k + 1) + ' of ' + parts : ''),
                solid: sweep(section, U, Z, at, W, cuts[k], cuts[k + 1]),
                outward: U.map((v) => -v * dir || 0) as Vec3,
                apart: [0, 0, apart[2] + 15],
              });
          }
      }
    }
    for (const w of st.outside) {
      if (room.leaveOut.includes(w)) continue;
      const alongX = w === 'front' || w === 'back';
      const A: Vec3 = alongX ? [1, 0, 0] : [0, 1, 0],
        N: Vec3 = { front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] }[w] as Vec3;
      const face: Vec3 = [s.ox + (w === 'right' ? s.width : 0), s.oy + (w === 'back' ? s.depth : 0), 0];
      const deep = Math.max(edge + 1, B * 0.55);
      const walls = wallsOf(s, w);
      columnPlaces(st, s, w).forEach((u, i) => {
        const ref = names.get('steel' + n + '-column-' + w + '-' + (i + 1))!;
        // Up to the roof where it is lowest over the column: under a gable higher than the eaves.
        const zTop = Math.min(...[u - F / 2, u + F / 2].flatMap((v) => [0, deep].map((q) => {
          const p = [0, 1].map((k) => face[k] - [s.ox, s.oy][k] + A[k] * v + N[k] * q);
          return room.ceiling(s, p[0], p[1]);
        }))) - GAP;
        // Seen from above: a flange on the outside, the web back to the wall, a foot and a cap to it.
        const section = flat([rect(u - F / 2, deep - edge, u + F / 2, deep), rect(u - web / 2, -0.5, u + web / 2, deep)]);
        const plate = poly(rect(u - F / 2, -0.5, u + F / 2, deep));
        const f = Math.max(1.2, B / 5);
        let solid = join([sweep(section, A, N, face, Z, s.floor, zTop), sweep(plate, A, N, face, Z, s.floor, s.floor + f), sweep(plate, A, N, face, Z, zTop - f, zTop)]);
        // Cut to the wall as it is: its texture, plinth and cornice.
        const behind = sweep(rect(u - F, -9, u + F, 0), A, N, face, Z, s.floor - 1, zTop + 1);
        solid = own(solid.subtract(join([behind, ...walls])));
        const bodies = solid.decompose();
        bodies.forEach(own);
        solid = bodies.reduce((p, q) => (q.volume() > p.volume() ? q : p));
        // It prints lying on its flange: the side to the wall up.
        out.push({ ...ref, solid, outward: N.map((v) => -v || 0) as Vec3, apart: [N[0] * 30, N[1] * 30, apart[2]] });
      });
    }
  }
  return out;
}
