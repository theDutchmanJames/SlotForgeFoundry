// A tyre bridge over the track: two sidewalls shaped like half a tyre, an
// arch with tread round its rim and a recessed band on its outside, and
// between them a deck of steps climbing the arch from both feet to a flat
// top, set down inside the tyre so its sidewalls are the parapets. Where the
// lowest steps run out past the tyre, a low wall each side. The sidewalls
// and the deck are cut in two at the middle, with a dovetail, to fit the
// plate; the sidewalls and the walls print flat, the deck on its side. Over
// the top, a lattice frame: a side on each sidewall's rim, a flat lattice
// roof across them, each printing flat. The track runs under it along y; x
// across the arch, z up.

import { ACCENT_MARK, tagged } from './building-texture.ts';
import { kitShapes } from './kit-shapes.ts';
import { checkText, fitHeight, LETTERING, textShape, textWidth } from './lettering.ts';
import { railingOpenings } from './railing-panel.ts';
import { JOINT, seamRegion, tabPlaces } from './building-cuts.ts';
import type { KitLayout, KitPart, KitPartInfo, Rect } from './container-crane.ts';
import type { CrossSection, Deletable, Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';
import { kindThickness, LEAST, thicknessOf, thicknessTable, detailScale } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** A tyre bridge's settings, checked. */
export interface TyreBridge {
  kind: 'tyrebridge';
  span: number;
  height: number;
  width: number;
  tread: boolean;
  canopy: boolean;
  /** Lettered round the sidewalls: its first word up the left side, the rest down the right. */
  text: string;
}

export const TYRE_BRIDGE_DEFAULTS = Object.freeze({
  kind: 'tyrebridge',
  span: 340, // across the arch at the table, outside the tyre
  height: 130, // the top of the tyre
  width: 53, // along the track, outside the sidewalls
  tread: true, // tread round the rim
  canopy: true, // a lattice frame over the top
  text: 'RACING TYRES', // round the sidewalls
});
export const TYRE_BRIDGE_LIMITS = limitsAt({
  span: [LEAST, 400],
  height: [LEAST, 180],
  width: [LEAST, 110],
});
export const TYRE = thicknessTable({
  wall: 3, // a sidewall, thick
  band: [0.22, 24, 40], // the tyre, from rim to inner edge: this share of the height, within these
  sunk: 10, // the deck below the rim
  rise: 7, // a step at most this high
  tread: 6, // and at least this deep
  slab: 6, // under the noses of the steps
  block: [1.8, 2, 6.5], // tread: a notch deep, wide, this far apart round the rim
  rail: 20, // the railings of the lowest steps, above their noses
  groove: [5, 0.6], // the recessed band on the outside: in from the edges, deep
  play: 0.2, // round the deck between the sidewalls
  canopy: { reach: [0.2, 40, 90], high: 18, bar: 2.5, pitch: 22, roof: 2.5 }, // over the top: each side of the middle (share of the span, within these), above the rim, its bars, its posts at most so far apart, the roof thick
}, { wall: 'wall' }, { groove: (k) => Object.freeze([5, thicknessOf('wall') == null ? 0.6 : Math.min(0.6, k.wall / 3)]) });
kindThickness('tyrebridge', { wall: 3 });
const LABELS = { span: 'Span', height: 'Height', width: 'Width' };

/** The arch: its circle (centre height, radius at the rim), the tyre's inner radius, the deck's. */
export function tyreArch(t: TyreBridge) {
  const c = t.span / 2,
    h = t.height;
  const R = (c * c + h * h) / (2 * h);
  const [share, lo, hi] = TYRE.band;
  const T = Math.min(hi, Math.max(lo, h * share));
  return { R, zc: h - R, T, Ri: R - T, Rd: R - TYRE.sunk };
}
const arcX = (r: number, zc: number, z: number) => Math.sqrt(Math.max(0, r * r - (z - zc) ** 2));
/**
 * The steps from the top down one side: the height of each level (0 the
 * table) and how far out from the middle each reaches; each step at least
 * TYRE.tread deep, so where the arch is steeper they run out past it.
 */
export function tyreSteps(t: TyreBridge) {
  const { zc, Rd } = tyreArch(t);
  const K = Math.floor((zc + Rd) / TYRE.rise);
  const z = Array.from({ length: K + 1 }, (_, k) => k * TYRE.rise);
  const X: number[] = new Array(K + 1);
  X[K] = arcX(Rd, zc, z[K]);
  for (let k = K - 1; k >= 1; k--) X[k] = Math.max(arcX(Rd, zc, z[k]), X[k + 1] + TYRE.tread);
  X[0] = X[1];
  return { K, z, X };
}
/** The clear opening under the arch: its width at the table and its height in the middle. */
export function tyreOpening(t: TyreBridge) {
  const { zc, Ri } = tyreArch(t);
  return { width: 2 * arcX(Ri, zc, 0), height: zc + Ri };
}

/** The tyre bridge as kept: known settings only, each checked. */
// any: saved project data, checked here
export function validateTyreBridge(input: any): TyreBridge {
  const t = { ...TYRE_BRIDGE_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(t)) if (!Object.hasOwn(TYRE_BRIDGE_DEFAULTS, key)) throw Error('The tyre bridge has an unknown setting: ' + key + '.');
  for (const [key, [min, max]] of Object.entries(TYRE_BRIDGE_LIMITS))
    if (!Number.isFinite(t[key]) || t[key] < min || t[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + ' mm.');
  if (typeof t.tread !== 'boolean' || typeof t.canopy !== 'boolean') throw Error('Choose whether the tyre has tread and a lattice frame over its top.');
  t.text = checkText(t.text, 'The text on the tyre');
  if (t.height > t.span / 2) throw Error('The arch is at most a half circle: at most ' + t.span / 2 + ' mm high for a span of ' + t.span + ' mm.');
  const o = tyreOpening(t);
  // Room for the cars under it: 50 mm at 1:32, in proportion at another scale.
  if (o.height < 50 * detailScale()) throw Error('The opening under the arch is only ' + Math.round(o.height) + ' mm high: make it higher or wider.');
  // Each half of the deck lies on the plate as it prints.
  if (tyreSteps(t).X[1] > 190) throw Error('The stairs reach ' + Math.round(tyreSteps(t).X[1]) + ' mm from the middle: too long for a half to print. Make it lower or narrower.');
  return t;
}
/** The lattice frame over the top: how far it reaches each side of the middle, its top, its posts along x. */
export function tyreCanopy(t: TyreBridge) {
  const { reach: [share, lo, hi], high, bar, pitch } = TYRE.canopy;
  const xc = Math.min(hi, Math.max(lo, t.span * share));
  const n = Math.max(2, Math.ceil((2 * xc - bar) / pitch));
  const posts = Array.from({ length: n + 1 }, (_, k) => -xc + (k * (2 * xc - bar)) / n);
  return { xc, top: t.height + high, posts };
}
/** Its outline on the table, [x0, y0, x1, y1]: the stairs' feet at the ends, the sidewalls' outsides. */
export function tyreFootprint(t: TyreBridge): Rect {
  const reach = Math.max(t.span / 2, tyreSteps(t).X[1]);
  return [-reach, 0, reach, t.width];
}

/** Where the tyre meets the table, as [x0, y0, x1, y1]: each side of the opening under its arch. */
export function tyreFeet(t: TyreBridge): Rect[] {
  const [x0, y0, x1, y1] = tyreFootprint(t),
    half = tyreOpening(t).width / 2;
  return [[x0, y0, -half, y1], [half, y0, x1, y1]];
}
/** How high the arch is above the table this far from its middle; 0 outside the opening. */
export function tyreHeadroom(t: TyreBridge, x: number) {
  const { zc, Ri } = tyreArch(t);
  const h = zc + Math.sqrt(Math.max(0, Ri * Ri - x * x));
  return Math.abs(x) < Ri && h > 0 ? h : 0;
}

/** The parts of a tyre bridge, without geometry. */
// any: saved project data, checked by validateTyreBridge()
export function tyreBridgeLayout(input: any): KitLayout<TyreBridge> {
  const t = validateTyreBridge(input);
  const parts: KitPartInfo[] = [];
  for (const [side, name] of [['front', 'front'], ['back', 'back']]) for (const k of [1, 2]) parts.push({ id: 'side-' + side + '-' + k, name: 'Sidewall, ' + name + ' ' + k + ' of 2', role: 'wall' });
  for (const k of [1, 2]) parts.push({ id: 'deck-' + k, name: 'Stairs ' + k + ' of 2', role: 'floor' });
  if (runsOut(t)) for (const end of ['left', 'right']) for (const side of ['front', 'back']) parts.push({ id: 'wall-' + end + '-' + side, name: 'Stair wall, ' + end + ', ' + side, role: 'frame' });
  if (t.canopy) parts.push({ id: 'canopy-front', name: 'Lattice frame, front', role: 'frame' }, { id: 'canopy-back', name: 'Lattice frame, back', role: 'frame' }, { id: 'canopy-roof', name: 'Lattice roof', role: 'roof' });
  return { building: t, parts };
}
// Whether the lowest steps run out past the tyre, needing walls of their own.
const runsOut = (t: TyreBridge) => tyreSteps(t).X[1] > t.span / 2 + 3;

/** The tyre bridge, built. x from the middle of the arch, y from the front outside of it. */
// any: saved project data, checked by validateTyreBridge()
export function buildTyreBridge(wasm: Wasm, input: any): KitPart[] {
  const { CrossSection } = wasm;
  const t = validateTyreBridge(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const { poly, sweep } = kitShapes(wasm, own);
  const P = TYRE.wall,
    W = t.width;
  const { R, zc, Ri } = tyreArch(t);
  const { K, z, X } = tyreSteps(t);
  const S = TYRE.rise + TYRE.slab;
  const ground = poly([[-1e3, 0], [1e3, 0], [1e3, 1e3], [-1e3, 1e3]]);
  const circle = (r: number) => own(own(CrossSection.circle(r, 256)).translate([0, zc]));
  // The sidewall: the tyre between its rim and its inner edge, above the table; tread notched round the rim.
  let tyre = own(own(circle(R).subtract(circle(Ri))).intersect(ground));
  if (t.tread) {
    const [dep, wid, pitch] = TYRE.block;
    const a0 = Math.asin(Math.min(1, -zc / R));
    const notches: CrossSection[] = [];
    for (let a = a0 + pitch / R / 2; a < Math.PI - a0; a += pitch / R) {
      const [ux, uz] = [Math.cos(a), Math.sin(a)],
        [vx, vz] = [-uz, ux];
      const p = (r: number, s: number): Vec2 => [ux * r + vx * s, zc + uz * r + vz * s];
      notches.push(poly([p(R - dep, -wid / 2), p(R - dep, wid / 2), p(R + 1, wid / 2), p(R + 1, -wid / 2)]));
    }
    tyre = own(tyre.subtract(own(CrossSection.union(notches))));
  }
  // The deck in (x, z): the steps down each side from the flat top, the slab under their noses, above the table.
  const half = (sign: number) => {
    const pts: Vec2[] = [[0, z[K]]];
    for (let k = K; k >= 1; k--) pts.push([sign * X[k], z[k]], [sign * X[k], z[k - 1]]);
    for (let k = 1; k <= K; k++) pts.push([sign * X[k], z[k] - S]);
    pts.push([0, z[K] - S]);
    return own(poly(pts).intersect(ground));
  };
  const deckCs = own(half(1).add(half(-1)));
  const parts: KitPart[] = [];
  const B = W - 2 * P;
  // Cut in two at the middle: a dovetail across what is there at x = 0.
  const halves = (solid: Manifold, _plane: string, [v0, v1]: Vec2, part: Omit<KitPart, 'solid'>) => {
    const at = 0;
    // The seam runs the whole height of the part; its tab only where there is material at the middle.
    const lo = -1,
      hi = t.height + 10;
    const left = own(new CrossSection(seamRegion(at, [lo, hi], tabPlaces([lo, hi], [], [[lo, v0], [v1, hi]])), 'NonZero'));
    const right = own(own(CrossSection.square([2e3, 2e3]).translate([-1e3, -1e3])).subtract(own(left.offset(JOINT.play, 'Miter', 2))));
    return [left, right].map((region, k): KitPart => {
      // The region in x and v (z), through the part along y.
      const prism = own(own(own(region.extrude(400)).translate([0, 0, -200])).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1]));
      return { ...part, id: part.id + '-' + (k + 1), name: part.name + ' ' + (k + 1) + ' of 2', solid: own(solid.intersect(prism)), apart: [(k ? 1 : -1) * 8 + part.apart[0], part.apart[1], part.apart[2]] };
    });
  };
  try {
    // The sidewalls, the recessed band on the outside of each.
    const [gin, gd] = TYRE.groove;
    const band = own(own(circle(R - (t.tread ? TYRE.block[0] : 0) - gin).subtract(circle(Ri + gin))).intersect(poly([[-1e3, gin], [1e3, gin], [1e3, 1e3], [-1e3, 1e3]])));
    // The words round the band, each letter upright on the tyre; seen from behind for the back.
    const lettering = (back: boolean): CrossSection | null => {
      const words = [t.text.split(' ')[0], t.text.split(' ').slice(1).join(' ')];
      const outerR = R - (t.tread ? TYRE.block[0] : 0) - gin,
        mid = (outerR + Ri + gin) / 2,
        lean = Math.asin(Math.min(1, Math.max(-1, -zc / mid)));
      const half = Math.PI / 2 - lean; // from the top to the table
      const out: CrossSection[] = [];
      words.forEach((word, i) => {
        if (!word) return;
        const size = fitHeight(word, half * mid * 0.78, (outerR - Ri - gin) * 0.8);
        if (size < LETTERING.height[0]) return;
        const wide = textWidth(word, size);
        [...word].forEach((ch, k) => {
          // Where this letter starts and ends in the word, as the whole word is set.
          const upTo = textWidth(word.slice(0, k + 1), size),
            w = ch === ' ' ? 0 : textWidth(ch, size);
          const c = -wide / 2 + upTo - w / 2;
          if (ch === ' ') return;
          const a = ((i ? -1 : 1) * half) / 2 - c / mid;
          const letter = textShape(wasm, own, ch, size);
          const { min, max } = letter.bounds();
          out.push(own(own(own(letter.translate([-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2 + mid])).rotate((a * 180) / Math.PI)).translate([0, zc])));
        });
      });
      if (!out.length) return null;
      const all = own(CrossSection.union(out));
      return back ? own(all.mirror([1, 0])) : all;
    };
    const atMiddle: Vec2 = [zc + Ri, zc + R - (t.tread ? TYRE.block[0] : 0)];
    for (const [side, y0, out] of [['front', 0, [0, -1, 0]], ['back', W - P, [0, 1, 0]]] as [string, number, Vec3][]) {
      let wall = sweep(tyre, [1, 0, 0], [0, 0, 1], [0, y0, 0], [0, 1, 0], 0, P);
      const outer = side === 'front' ? [y0 - 1, y0 + gd] : [y0 + P - gd, y0 + P + 1];
      wall = own(wall.subtract(sweep(band, [1, 0, 0], [0, 0, 1], [0, outer[0], 0], [0, 1, 0], 0, outer[1] - outer[0])));
      // Black rubber, its lettering white: raised out of the band to a little past the sidewall.
      wall = tagged(own, wall, 'rubber', 0, 'frame');
      const letters = lettering(side === 'back');
      if (letters) {
        const [a, c] = side === 'front' ? [y0 - 0.3, y0 + gd + 0.01] : [y0 + P - gd - 0.01, y0 + P + 0.3];
        wall = own(wall.add(tagged(own, sweep(letters, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], a, c), 'white', ACCENT_MARK, 'frame')));
      }
      parts.push(...halves(wall, 'xz', atMiddle, { id: 'side-' + side, name: 'Sidewall, ' + side, role: 'wall', outward: out, apart: [0, out[1] * 12, 0] }));
    }
    // The deck between them, a little play each side; it prints on its side.
    const pl = TYRE.play;
    const deck = sweep(deckCs, [1, 0, 0], [0, 0, 1], [0, P + pl, 0], [0, 1, 0], 0, B - 2 * pl);
    parts.push(...halves(deck, 'xz', [z[K] - S, z[K]], { id: 'deck', name: 'Stairs', role: 'floor', outward: [0, -1, 0], apart: [0, 0, 12] }));
    // Where the lowest steps run out past the tyre: a wall each side, from
    // under the steps to the rim's height over them, outside the tyre.
    if (runsOut(t)) {
      const d = TYRE.rail;
      for (const sign of [-1, 1]) {
        const pts: Vec2[] = [];
        for (let k = K; k >= 1; k--) pts.push([sign * X[k], z[k] + d]);
        pts.push([sign * X[1], 0]);
        for (let k = 1; k <= K; k++) pts.push([sign * X[k], z[k] - S]);
        let cs = own(own(poly(pts).intersect(ground)).subtract(circle(R + 0.5)));
        // Openings over the steps that run straight, a post left along the tyre.
        let m = 1;
        while (m < K && Math.abs(X[m] - X[m + 1] - TYRE.tread) < 0.01) m++;
        const line: Vec2[] = [[sign * X[1], z[1]], [sign * X[m], z[m]]];
        const open = railingOpenings(wasm, own, 'bars', sign < 0 ? line : line.reverse(), { height: d, band: 2, post: P });
        if (open) cs = own(cs.subtract(own(open.subtract(circle(R + 3)))));
        // Up to the lattice frame over the top, not into it.
        if (t.canopy) {
          const { xc } = tyreCanopy(t);
          cs = own(cs.subtract(own(own(CrossSection.square([2 * xc + 0.6, 2 * t.height])).translate([-xc - 0.3, 0]))));
        }
        // Only what stands clear of the tyre; slivers along its rim dropped.
        const bits = cs.decompose().filter((b) => (own(b), Math.abs(b.area()) > 20));
        cs = own(CrossSection.union(bits));
        for (const [side, y0, out] of [['front', 0, [0, -1, 0]], ['back', W - P, [0, 1, 0]]] as [string, number, Vec3][]) {
          const solid = sweep(cs, [1, 0, 0], [0, 0, 1], [0, y0, 0], [0, 1, 0], 0, P);
          parts.push({ id: 'wall-' + (sign < 0 ? 'left' : 'right') + '-' + side, name: 'Stair wall, ' + (sign < 0 ? 'left' : 'right') + ', ' + side, role: 'frame', solid, outward: out, apart: [sign * 10, out[1] * 12, 0] });
        }
      }
    }
    // Over the top, a lattice frame: each side standing on a sidewall's rim,
    // from the rim up to a level top, posts with an X between each two; a
    // flat lattice roof across them, cross bars over the posts.
    if (t.canopy) {
      const { bar, roof: rt } = TYRE.canopy;
      const { xc, top, posts } = tyreCanopy(t);
      const rect = (x0: number, z0: number, x1: number, z1: number) => poly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
      const line = (a: Vec2, c: Vec2) => {
        const d = [c[0] - a[0], c[1] - a[1]],
          l = Math.hypot(...d),
          n = [(-d[1] / l) * (bar / 2), (d[0] / l) * (bar / 2)];
        return poly([[a[0] - n[0], a[1] - n[1]], [c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]);
      };
      const rimAt = (x: number) => zc + Math.sqrt(R * R - x * x);
      // A side: everything between the rim and the top, less a panel between each two posts, an X across each panel.
      let side = own(rect(-xc, 0, xc, top).subtract(circle(R)));
      const holes: CrossSection[] = [],
        crosses: CrossSection[] = [];
      for (let k = 0; k + 1 < posts.length; k++) {
        const xa = posts[k] + bar,
          xb = posts[k + 1];
        const zLow = Math.max(rimAt(xa), rimAt(xb)) + bar;
        if (top - bar - zLow < 4) continue;
        const hole = own(rect(xa, 0, xb, top - bar).subtract(circle(R + bar)));
        holes.push(hole);
        const za = rimAt(xa) + bar,
          zb = rimAt(xb) + bar;
        crosses.push(own(own(CrossSection.union([line([xa, za], [xb, top - bar]), line([xa, top - bar], [xb, zb])])).intersect(own(hole.offset(0.3, 'Miter', 2)))));
      }
      if (holes.length) side = own(own(side.subtract(own(CrossSection.union(holes)))).add(own(CrossSection.union(crosses))));
      for (const [s0, y0, out] of [['front', 0, [0, -1, 0]], ['back', W - P, [0, 1, 0]]] as [string, number, Vec3][])
        parts.push({ id: 'canopy-' + s0, name: 'Lattice frame, ' + s0, role: 'frame', solid: sweep(side, [1, 0, 0], [0, 0, 1], [0, y0, 0], [0, 1, 0], 0, P), outward: out, apart: [0, out[1] * 10, 12] });
      // The roof in (x, y): a chord over each side, a cross bar over each post, an X between each two.
      const web = [rect(-xc, 0, xc, P), rect(-xc, W - P, xc, W)];
      for (const x of posts) web.push(rect(x, 0, x + bar, W));
      for (let k = 0; k + 1 < posts.length; k++) {
        const xa = posts[k] + bar,
          xb = posts[k + 1];
        const field = rect(xa - 0.3, P - 0.3, xb + 0.3, W - P + 0.3);
        web.push(own(own(CrossSection.union([line([xa, P], [xb, W - P]), line([xa, W - P], [xb, P])])).intersect(field)));
      }
      const roofCs = own(CrossSection.union(web));
      parts.push({ id: 'canopy-roof', name: 'Lattice roof', role: 'roof', solid: own(own(roofCs.extrude(rt)).translate([0, 0, top])), lie: [0, 0, 0], apart: [0, 0, 20] });
    }
    // In the layout's order: sidewalls, stairs, walls, the frame over the top.
    const order = tyreBridgeLayout(t).parts.map((p) => p.id);
    parts.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const s of temp) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }
}
