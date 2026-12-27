// A stage for the cars: a low deck with a ramp up to each end, like a rally's
// ceremonial start ramp or a Victory Lane podium. A portal can stand over it
// (two piers and a header lettered along its front) and a backdrop behind it
// (three panels of raised checks, the middle one lettered, each standing in a
// foot). The deck is a hollow shell that prints upside down; the ramps are
// wedges on their side; the piers, the header and the panels lie flat, the
// letters and the checks up; the feet stand as they are. x along the front,
// y from the front (the track at negative y) to the back, z up.

import { kitShapes } from './kit-shapes.ts';
import { LETTERING, checkText, fitHeight, letterDepth, textShape, textWidth } from './lettering.ts';
import type { KitLayout, KitPart, KitPartInfo, Rect } from './container-crane.ts';
import type { CrossSection, Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import { detailScale, kindThickness, LEAST, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';
import { ACCENT_MARK, painted, tagged } from './building-texture.ts';
import { barRing } from './lattice.ts';

/** A stage's settings, checked. */
export interface Stage {
  kind: 'stage';
  width: number;
  depth: number;
  height: number;
  ramps: 'ends' | 'none';
  rampLength: number;
  /** Planks across the deck and the ramps. */
  planks: boolean;
  portal: boolean;
  /** 'piers': two solid piers and a board; 'truss': lattice towers and a girder; 'arch': one inflatable arch. */
  portalStyle: string;
  portalHeight: number;
  text: string;
  backdrop: boolean;
  backdropHeight: number;
  backdropText: string;
  /** 'flat', or 'arch': the three panels' tops in one curve, a raised rim round them. */
  backdropTop: string;
  /** The winners' steps at the back of the deck. */
  podium: boolean;
  /** A chequered flag on a pole at each end, behind the deck. */
  flags: boolean;
  /** Blocks along the deck's front and back edges. */
  edge: boolean;
}

export const STAGE_DEFAULTS = Object.freeze({
  kind: 'stage',
  width: 150, // along the front, the deck
  depth: 100, // front to back, the deck
  height: 14, // the deck's top above the table
  ramps: 'ends', // 'ends': a ramp up to each end; 'none'
  rampLength: 70, // each ramp, along x
  planks: false, // lines across the deck and the ramps
  portal: false, // two piers at the ends of the deck and a header across over it
  portalHeight: 100, // the header's top above the deck
  text: '', // along the header's front
  backdrop: false, // three panels standing behind the deck
  backdropHeight: 60,
  backdropText: '', // on the middle panel
  portalStyle: 'piers',
  backdropTop: 'flat',
  podium: false,
  flags: false,
  edge: false,
});
export const STAGE_LIMITS = limitsAt({
  width: [LEAST, 180],
  depth: [LEAST, 180],
  height: [LEAST, 40],
  rampLength: [LEAST, 180],
  portalHeight: [LEAST, 150],
  backdropHeight: [LEAST, 120],
});
export const STAGE = thicknessTable({
  shell: 2.5, // the deck's sides
  top: 3, // the deck's top
  rib: 60, // ribs under the deck at most this far apart
  pier: [10, 12], // a pier: wide (x), deep (y)
  header: [8, 16], // the header: deep (y), high
  panel: 3, // a backdrop panel, thick
  gap: 4, // the backdrop behind the deck
  foot: [12, 6, 3], // a panel's foot: deep, high, the slot this deep
  check: [8, 1], // the checks: square, proud of the face
  play: 0.2,
  plank: [8, 0.5], // a plank, wide; the line between two, deep
}, { shell: 'wall', top: 'floor', panel: { role: 'wall', scale: 1.2 } });
kindThickness('stage', { wall: 2.5, floor: 3 });
const LABELS = { width: 'Width', depth: 'Depth', height: 'Deck height', rampLength: 'Ramp length', portalHeight: 'Portal height', backdropHeight: 'Backdrop height' };

export const PORTAL_STYLES = Object.freeze([['piers', 'Two solid piers'], ['truss', 'Steel truss'], ['arch', 'Inflatable arch']] as const);
/** The finer pieces at 1:32: a truss tower's width, its posts, its braces; an arch's tube; the podium's steps; a flag. */
const FINE = { tower: 15, post: 2.6, brace: 1.8, tube: 16, step: [22, 18], rises: [8, 14, 10], flag: [34, 22], pole: [2.6, 78], edge: [10, 5, 0.6] } as const;
/** The podium's steps on the deck: [x0, y0, x1, y1]. */
export const podiumRect = (s: Stage): Rect => {
  const k = detailScale(), [w, d] = FINE.step;
  return [s.width / 2 - 1.5 * w * k, s.depth - (d + 2) * k, s.width / 2 + 1.5 * w * k, s.depth - 2 * k];
};
// How much of an arch's corners is cut off.
const archCorner = (s: Stage) => Math.min(24 * detailScale(), s.portalHeight / 3, s.width / 4);
// The header's board, clear of what carries it: across the deck between piers, less on a truss or an arch.
const headerRoom = (s: Stage) => (s.portalStyle === 'arch' ? s.width - 2 * (archCorner(s) + FINE.tube * 0.59 * detailScale()) - 4 * detailScale() : s.width - 2 * STAGE.pier[0] - 6 - (s.portalStyle === 'piers' ? 0 : 14 * detailScale()));
const headerHeight = (s: Stage) => fitHeight(s.text, headerRoom(s), s.portalStyle === 'arch' ? (FINE.tube - 7) * detailScale() : STAGE.header[1] - 4);
// The panels behind: three, side by side across the deck, [x0, x1] each.
const panelSpans = (s: Stage) => [0, 1, 2].map((k): Vec2 => [(s.width * k) / 3 + 1, (s.width * (k + 1)) / 3 - 1]);
const panelTextHeight = (s: Stage) => {
  const [a, b] = panelSpans(s)[1];
  return fitHeight(s.backdropText, b - a - 6, Math.min(16, s.backdropHeight / 3));
};

/** The stage as kept: known settings only, each checked. */
// any: saved project data, checked here
export function validateStage(input: any): Stage {
  const s = { ...STAGE_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(s)) if (!Object.hasOwn(STAGE_DEFAULTS, key)) throw Error('The stage has an unknown setting: ' + key + '.');
  for (const [key, [min, max]] of Object.entries(STAGE_LIMITS))
    if (!Number.isFinite(s[key]) || s[key] < min || s[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + ' mm.');
  if (!['ends', 'none'].includes(s.ramps)) throw Error('Choose a ramp up to each end, or none.');
  if (typeof s.planks !== 'boolean') throw Error('Choose whether the stage has planks.');
  if (typeof s.portal !== 'boolean' || typeof s.backdrop !== 'boolean') throw Error('Choose whether the stage has a portal and a backdrop.');
  for (const key of ['podium', 'flags', 'edge']) if (typeof s[key] !== 'boolean') throw Error('Choose whether the stage has a podium, flags and a chequered edge.');
  if (!PORTAL_STYLES.some(([id]) => id === s.portalStyle)) throw Error('Choose piers, a truss or an arch for the portal.');
  if (!['flat', 'arch'].includes(s.backdropTop)) throw Error('Choose a flat or a curved top for the backdrop.');
  s.text = checkText(s.text, 'The portal text');
  s.backdropText = checkText(s.backdropText, 'The backdrop text');
  if (s.text && !s.portal) throw Error('The portal text goes on the portal: choose a portal too.');
  if (s.backdropText && !s.backdrop) throw Error('The backdrop text goes on the backdrop: choose a backdrop too.');
  if (s.text && headerHeight(s) < LETTERING.height[0]) throw Error('The portal is too short for “' + s.text + '”: make the stage wider, or the text shorter.');
  if (s.backdropText && panelTextHeight(s) < LETTERING.height[0]) throw Error('The backdrop panel is too small for “' + s.backdropText + '”: make the stage wider, or the text shorter.');
  // A ramp at most a 1 in 3, so a car runs up it.
  if (s.ramps === 'ends' && s.rampLength < 3 * s.height) throw Error('A ramp is at least three times as long as the deck is high: at least ' + 3 * s.height + ' mm.');
  if (s.portal && s.width < 2 * STAGE.pier[0] + 30) throw Error('A portal needs the deck at least ' + (2 * STAGE.pier[0] + 30) + ' mm wide.');
  const k = detailScale();
  if (s.portal && s.portalStyle !== 'piers' && (s.width < 70 * k || s.portalHeight < 45 * k)) throw Error('A truss or an arch needs a deck at least ' + Math.ceil(70 * k) + ' mm wide and a portal at least ' + Math.ceil(45 * k) + ' mm high.');
  if (s.podium) {
    const [x0, y0] = podiumRect(s);
    if (x0 < 2 * k || y0 < 2 * k) throw Error('The podium needs a deck at least ' + Math.ceil(70 * k) + ' × ' + Math.ceil(22 * k) + ' mm.');
    if (s.portal && y0 < s.depth / 2 + STAGE.pier[1] / 2 + k) throw Error('The podium stands behind the portal: make the stage at least ' + Math.ceil(2 * ((FINE.step[1] + 3) * k + STAGE.pier[1] / 2)) + ' mm deep.');
  }
  return s;
}

/** The stage on the table, [x0, y0, x1, y1]: its ramps and its backdrop. */
export function stageFootprint(s: Stage): Rect {
  const r = s.ramps === 'ends' ? s.rampLength : 0;
  const f = s.flags ? (16 + FINE.flag[0]) * detailScale() : 0, e = s.edge ? FINE.edge[2] * detailScale() : 0;
  return [-Math.max(r, f), -e, s.width + Math.max(r, f), s.depth + Math.max(e, s.backdrop || s.flags ? STAGE.gap + STAGE.foot[0] : 0)];
}

/** The parts of a stage, without geometry. */
// any: saved project data, checked by validateStage()
export function stageLayout(input: any): KitLayout<Stage> {
  const s = validateStage(input);
  const parts: KitPartInfo[] = [{ id: 'deck', name: 'Deck', role: 'buildingBase' }];
  if (s.ramps === 'ends') parts.push({ id: 'ramp-left', name: 'Ramp, left', role: 'floor' }, { id: 'ramp-right', name: 'Ramp, right', role: 'floor' });
  if (s.portal && s.portalStyle === 'arch') parts.push({ id: 'arch', name: 'Start arch', role: 'door' });
  else if (s.portal) parts.push({ id: 'pier-left', name: 'Pier, left', role: 'frame' }, { id: 'pier-right', name: 'Pier, right', role: 'frame' }, { id: 'header', name: 'Header', role: 'wall' });
  if (s.backdrop) for (const k of [1, 2, 3]) parts.push({ id: 'backdrop-' + k, name: 'Backdrop panel ' + k, role: 'wall' }, { id: 'foot-' + k, name: 'Foot ' + k, role: 'frame' });
  if (s.podium) parts.push({ id: 'podium', name: 'Podium', role: 'door' });
  if (s.flags) for (const side of ['left', 'right']) parts.push({ id: 'flag-' + side, name: 'Flag, ' + side, role: 'frame' }, { id: 'flagfoot-' + side, name: 'Flag foot, ' + side, role: 'frame' });
  return { building: s, parts };
}

/** The stage, built where it stands. */
// any: saved project data, checked by validateStage()
export function buildStage(wasm: Wasm, input: any): KitPart[] {
  const { Manifold } = wasm;
  const s = validateStage(input);
  const temp: Deletable[] = [];
  const own: Own = (x) => (temp.push(x), x);
  const kit = kitShapes(wasm, own), { box, poly, sweep } = kit;
  const union = (bits: Manifold[]) => own(Manifold.union(bits));
  const minus = (a: Manifold, cuts: Manifold[]) => (cuts.length ? own(a.subtract(union(cuts))) : a);
  const W = s.width,
    D = s.depth,
    H = s.height;
  const { shell: t, top: T } = STAGE;
  const parts: KitPart[] = [];
  const f = detailScale();
  // Letters raised on a face looking to -y at y, their middle at (x, z).
  const lettered = (text: string, h: number, x: number, z: number, y: number) => {
    const shape = own(textShape(wasm, own, text, h).translate([x - textWidth(text, h) / 2, z - h / 2]));
    const [w0, w1] = letterDepth(false);
    return painted(own, sweep(shape, [1, 0, 0], [0, 0, 1], [0, y, 0], [0, 1, 0], -w1, -w0), 'trim');
  };
  try {
    // The deck: a shell open underneath, ribs across it at most STAGE.rib apart; upside down to print.
    const n = Math.max(0, Math.ceil(W / STAGE.rib) - 1);
    const ribs = Array.from({ length: n }, (_, k) => box((W * (k + 1)) / (n + 1) - t / 2, t - 0.01, 0, (W * (k + 1)) / (n + 1) + t / 2, D - t + 0.01, H - T + 0.01));
    // No deeper than half the deck.
    const pw0 = STAGE.plank[0], g = Math.min(STAGE.plank[1], T / 2);
    // A line between two planks, across the deck: its sides slope, so it prints on the plate too.
    const vee = (x: number, z: number) => sweep([[x - 2 * g, z + g], [x + 2 * g, z + g], [x, z - g]], [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], -1, D + 1);
    const planks = s.planks ? Math.max(2, Math.round(W / pw0)) : 0;
    let deck = minus(union([minus(box(0, 0, 0, W, D, H), [box(t, t, -1, W - t, D - t, H - T)]), ...ribs]), Array.from({ length: Math.max(0, planks - 1) }, (_, k) => vee((W * (k + 1)) / planks, H)));
    if (s.edge) {
      // Blocks along the top edge, every other one: down from the deck's top, which lies on the plate.
      const [ew, eh, out] = FINE.edge.map((v) => v * f), m = Math.max(3, Math.round(W / ew)) | 1, high = Math.min(eh, H * 0.6), blocks: Manifold[] = [];
      for (let q = 0; q < m; q += 2) for (const [y0, y1] of [[-out, 0.01], [D - 0.01, D + out]]) blocks.push(box((q * W) / m, y0, H - high, ((q + 1) * W) / m, y1, H));
      deck = own(deck.add(painted(own, union(blocks), 'trim')));
    }
    parts.push({ id: 'deck', name: 'Deck', role: 'buildingBase', solid: deck, flip: true, apart: [0, 0, 0] });
    // The ramps: wedges from the table up to the deck's top at each end, as deep as the deck; each on its side.
    if (s.ramps === 'ends') {
      // Two lines of a nozzle at its foot: a sharp edge would not print.
      const L = s.rampLength, tip = Math.min(0.8, H / 4), rise = (u: number) => tip + (u * (H - tip)) / L;
      for (const [side, pts] of [['left', [[-L, 0], [0, 0], [0, H], [-L, tip]]], ['right', [[W, 0], [W + L, 0], [W + L, tip], [W, H]]]] as [string, Vec2[]][]) {
        const m = s.planks ? Math.max(2, Math.round(L / pw0)) : 0;
        // Its lines down from its slope, none in its thin end.
        const lines = Array.from({ length: Math.max(0, m - 1) }, (_, k) => ((k + 1) * L) / m).filter((u) => rise(u) > 2 * g + 0.6).map((u) => vee(side === 'left' ? u - L : W + L - u, rise(u)));
        const ramp = minus(sweep(pts, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], 0, D), lines);
        parts.push({ id: 'ramp-' + side, name: 'Ramp, ' + side, role: 'floor', solid: ramp, outward: [0, -1, 0], apart: [side === 'left' ? -12 : 12, 0, 0] });
      }
    }
    // The portal: a pier at each end of the deck, a header across on them, lettered along its front.
    const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];
    // An outline in the x-z plane, from y0 to y1.
    const slabOf = (shape: Ring | CrossSection, y0: number, y1: number) => sweep(shape, X, Z, [0, 0, 0], Y, y0, y1);
    const rect = (x0: number, z0: number, x1: number, z1: number): Ring => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    if (s.portal && s.portalStyle === 'arch') {
      // One arch of tubes blown up: its corners cut off, its front edges rounded in steps, seams across it.
      const ym = D / 2, deep = 14 * f, w = FINE.tube * f, zt = H + s.portalHeight, c = archCorner(s), i = c - w * 0.4142;
      const out: Ring = [[0, H], [0, zt - c], [c, zt], [W - c, zt], [W, zt - c], [W, H], [W - w, H], [W - w, zt - w - i - 0.01], [W - w - i, zt - w], [w + i, zt - w], [w, zt - w - i - 0.01], [w, H]];
      const outline = own(new wasm.CrossSection([[...out].reverse()], 'Positive'));
      const r = 3 * f, steps = 5, bits = [slabOf(outline, ym - deep / 2 + r, ym + deep / 2)];
      for (let q = 0; q < steps; q++) {
        const a = (Math.PI / 2) * ((q + 1) / steps), inset = r * (1 - Math.cos(a - Math.PI / (4 * steps)));
        const y1 = ym - deep / 2 + r * (1 - Math.sin((Math.PI / 2) * (q / steps))), y0 = ym - deep / 2 + r * (1 - Math.sin(a));
        // The feet stay flat on the deck.
        bits.push(slabOf(own(own(outline.offset(-inset, 'Miter')).add(poly(rect(inset, H, w - inset, H + r + 0.1))).add(poly(rect(W - w + inset, H, W - inset, H + r + 0.1)))), y0, y1 + 0.01));
      }
      let arch = union(bits);
      const seams: Manifold[] = [], sw = 0.8 * f;
      const seam = (a: Vec2, b: Vec2) => seams.push(slabOf(barRing(a, b, sw), ym - deep / 2 - 1, ym - deep / 2 + 0.6 * f));
      for (const m of [0, 1]) {
        const at = ([x, z]: Vec2): Vec2 => [m ? W - x : x, z];
        const legHigh = zt - c - H, n = Math.max(1, Math.round(legHigh / (20 * f)));
        for (let q = 1; q <= n; q++) seam(at([-1, H + (q * legHigh) / n]), at([w + 1, H + (q * legHigh) / n + (q === n ? c - i - w : 0)]));
        seam(at([c, zt + 1]), at([w + i, zt - w - 1]));
      }
      arch = minus(arch, seams);
      if (s.text) arch = own(arch.add(lettered(s.text, headerHeight(s), W / 2, zt - w / 2, ym - deep / 2)));
      parts.push({ id: 'arch', name: 'Start arch', role: 'door', solid: arch, outward: [0, -1, 0], apart: [0, 0, 20] });
    } else if (s.portal && s.portalStyle === 'truss') {
      // Two lattice towers and a girder across them, open but for its board; each lies on its back.
      const ym = D / 2, deep = 7 * f, tw = FINE.tower * f, pt = FINE.post * f, bt = FINE.brace * f, hh = STAGE.header[1], zt = H + s.portalHeight, zb = zt - hh;
      // Chords along both edges, bars and zigzag braces between: [u along, v across] turned to x and z by `at`.
      const lattice = (long: number, wide: number, at: (u: number, v: number) => Vec2, from = 0, to = long) => {
        const cells = Math.max(1, Math.round((to - from) / (wide * 1.05))), p = (to - from) / cells, bar = (a: Vec2, b: Vec2, t: number) => poly(barRing(at(...a), at(...b), t));
        const list = [bar([0, pt / 2], [long, pt / 2], pt), bar([0, wide - pt / 2], [long, wide - pt / 2], pt), bar([pt / 2, 0], [pt / 2, wide], pt), bar([long - pt / 2, 0], [long - pt / 2, wide], pt)];
        for (let q = 0; q < cells; q++) {
          const [a, b] = [from + q * p, from + (q + 1) * p];
          list.push(q % 2 ? bar([a, wide - pt / 2], [b, pt / 2], bt) : bar([a, pt / 2], [b, wide - pt / 2], bt));
          if (q) list.push(bar([a, pt / 2], [a, wide - pt / 2], bt));
        }
        // The ends of the braces end with it.
        return own(own(wasm.CrossSection.union(list)).intersect(poly([at(0, 0), at(long, 0), at(long, wide), at(0, wide)])));
      };
      for (const [side, x0, m] of [['left', 0, 1], ['right', W, -1]] as [string, number, number][]) {
        const tower = lattice(zb - H, tw, (u, v) => [x0 + m * v, H + u]);
        // A foot out along the deck, a gusset on it.
        const foot = poly([[x0 + m * (tw - 0.01), H], [x0 + m * (tw + 8 * f), H], [x0 + m * (tw + 8 * f), H + pt], [x0 + m * (tw - 0.01), H + pt + 8 * f]]);
        parts.push({ id: 'pier-' + side, name: 'Pier, ' + side, role: 'frame', solid: tagged(own, slabOf(own(tower.add(foot)), ym - deep / 2, ym + deep / 2), 'steel', 0, 'frame'), outward: [0, -1, 0], apart: [-m * 10, 0, 10] });
      }
      let girder = tagged(own, slabOf(lattice(W, hh, (u, v) => [u, zb + v]), ym - deep / 2, ym + deep / 2), 'steel', 0, 'frame');
      if (s.text) {
        const h = headerHeight(s), bw = Math.min(W - 2 * tw, textWidth(s.text, h) + 12 * f);
        // The board stands a little proud of the girder, right through it, so nothing hangs over an opening.
        const board = slabOf(rect(W / 2 - bw / 2, zb, W / 2 + bw / 2, zt), ym - deep / 2 - 0.8 * f, ym + deep / 2);
        girder = own(own(painted(own, board, 'door').add(girder)).add(lettered(s.text, h, W / 2, zt - hh / 2, ym - deep / 2 - 0.8 * f)));
      }
      parts.push({ id: 'header', name: 'Header', role: 'wall', solid: girder, outward: [0, -1, 0], apart: [0, 0, 30] });
    } else if (s.portal) {
      const [pw, pd] = STAGE.pier,
        [hd, hh] = STAGE.header;
      const ym = D / 2,
        zh = H + s.portalHeight;
      for (const [side, x0] of [['left', 0], ['right', W - pw]] as [string, number][])
        parts.push({ id: 'pier-' + side, name: 'Pier, ' + side, role: 'frame', solid: box(x0, ym - pd / 2, H, x0 + pw, ym + pd / 2, zh - hh), outward: [0, -1, 0], apart: [side === 'left' ? -10 : 10, 0, 10] });
      const bits: Manifold[] = [box(0, ym - hd / 2, zh - hh, W, ym + hd / 2, zh)];
      if (s.text) bits.push(lettered(s.text, headerHeight(s), W / 2, zh - hh / 2, ym - hd / 2));
      parts.push({ id: 'header', name: 'Header', role: 'wall', solid: union(bits), outward: [0, -1, 0], apart: [0, 0, 30] });
    }
    // The backdrop: three panels behind the deck, raised checks on their faces, the middle one lettered; each in a foot.
    if (s.backdrop) {
      const [fd, fh, slot] = STAGE.foot,
        [cs, cp] = STAGE.check,
        P = STAGE.panel,
        play = STAGE.play;
      const y0 = D + STAGE.gap + (fd - P) / 2;
      const zp = fh - slot,
        zt = zp + s.backdropHeight;
      const th = s.backdropText ? panelTextHeight(s) : 0;
      panelSpans(s).forEach(([a, b], k) => {
        const curved = s.backdropTop === 'arch', rise = s.backdropHeight * 0.28;
        const topAt = (x: number) => zt + (curved ? rise * (1 - ((x - W / 2) / (W / 2)) ** 2) : 0);
        const edge = Array.from({ length: 17 }, (_, q): Vec2 => { const x = b - ((b - a) * q) / 16; return [x, topAt(x)]; });
        const bits: Manifold[] = curved ? [slabOf([[a, zp], [b, zp], ...edge], y0, y0 + P)] : [box(a, y0, zp, b, y0 + P, zt)];
        const checks: Manifold[] = [];
        if (curved) {
          // A rim round the three together: along the top, down the outer ends.
          const rim = 2 * f, inner: Ring = [[k ? a - 1 : a + rim, fh - 1], [k < 2 ? b + 1 : b - rim, fh - 1], ...Array.from({ length: 17 }, (_, q): Vec2 => { const x0 = k ? a - 1 : a + rim, x1 = k < 2 ? b + 1 : b - rim, x = x1 - ((x1 - x0) * q) / 16; return [x, topAt(x) - rim]; })];
          bits.push(painted(own, slabOf(own(poly([[a, fh + 0.2], [b, fh + 0.2], ...edge]).subtract(poly(inner))), y0 - cp * 1.4, y0 + 0.01), 'trim'));
        }
        // The checks, a square raised in every other place above the foot, clear of the edges; on the middle one round its text.
        const zc = fh + 2,
          rows = Math.floor((zt + (curved ? rise : 0) - 2 - zc) / cs),
          cols = Math.floor((b - a - 4) / cs);
        const x0 = (a + b) / 2 - (cols * cs) / 2;
        const textBand = k === 1 && th ? [(zc + zt) / 2 - th / 2 - 2, (zc + zt) / 2 + th / 2 + 2] : null;
        for (let r = 0; r < rows; r++)
          for (let q = 0; q < cols; q++) {
            if ((r + q) % 2) continue;
            const z = zc + r * cs;
            if (curved && z + cs > Math.min(topAt(x0 + q * cs), topAt(x0 + (q + 1) * cs)) - 2 * f - 0.6) continue;
            if (textBand && z + cs > textBand[0] && z < textBand[1]) continue;
            checks.push(box(x0 + q * cs, y0 - cp, z, x0 + (q + 1) * cs, y0 + 0.01, z + cs));
          }
        if (checks.length) bits.push(tagged(own, union(checks), 'checks', ACCENT_MARK));
        if (k === 1 && th) bits.push(lettered(s.backdropText, th, (a + b) / 2, (zc + zt) / 2, y0));
        parts.push({ id: 'backdrop-' + (k + 1), name: 'Backdrop panel ' + (k + 1), role: 'wall', solid: union(bits), outward: [0, -1, 0], apart: [0, 20, 10] });
        // Its foot: a block along it with a slot the panel stands in.
        const foot = minus(box(a, D + STAGE.gap, 0, b, D + STAGE.gap + fd, fh), [box(a - 1, y0 - play, zp, b + 1, y0 + P + play, fh + 1)]);
        parts.push({ id: 'foot-' + (k + 1), name: 'Foot ' + (k + 1), role: 'frame', solid: foot, lie: [0, 0, 0], apart: [0, 20, 0] });
      });
    }
    if (s.podium) {
      // Three steps, the winner's highest: lying on its back, a number on each front.
      const [px0, py0, , py1] = podiumRect(s), w = FINE.step[0] * f, rises = FINE.rises.map((v) => v * f);
      const outline: Ring = [[px0, H], [px0 + 3 * w, H], [px0 + 3 * w, H + rises[2]], [px0 + 2 * w, H + rises[2]], [px0 + 2 * w, H + rises[1]], [px0 + w, H + rises[1]], [px0 + w, H + rises[0]], [px0, H + rises[0]]];
      const bits = [slabOf(outline, py0, py1), ...[0, 1, 2].map((q) => lettered(['2', '1', '3'][q], Math.min(rises[q] - 2 * f, 8 * f), px0 + (q + 0.5) * w, H + rises[q] / 2, py0))];
      parts.push({ id: 'podium', name: 'Podium', role: 'door', solid: union(bits), outward: [0, -1, 0], apart: [0, 0, 14] });
    }
    if (s.flags) {
      const [fw, fh2] = FINE.flag.map((v) => v * f), [pt, ph] = FINE.pole.map((v) => v * f), [fd, fh, slot] = STAGE.foot, y = D + STAGE.gap + fd / 2, play = STAGE.play;
      for (const [side, x, m] of [['left', -9 * f, -1], ['right', W + 9 * f, 1]] as [string, number, number][]) {
        const z0 = fh - slot, zt = z0 + ph, N = 24;
        // The cloth waves: its top and bottom edges in step.
        const wave = (u: number) => 1.6 * f * Math.sin((u / fw) * Math.PI * 2);
        const at = (u: number, v: number): Vec2 => [x + m * (pt / 2 + u), zt - 1.5 * f - fh2 + v - wave(u)];
        const cloth = (u0: number, u1: number, v0: number, v1: number): Ring => { const n = Math.max(1, Math.ceil((N * (u1 - u0)) / fw)), us = Array.from({ length: n + 1 }, (_, q) => u0 + ((u1 - u0) * q) / n); return [...us.map((u) => at(u, v0)), ...[...us].reverse().map((u) => at(u, v1))]; };
        const bits = [tagged(own, union([box(x - pt / 2, y - pt / 2, z0, x + pt / 2, y + pt / 2, zt), slabOf(cloth(-0.1, fw, 0, fh2), y + pt / 2 - 1.2, y + pt / 2)]), 'signboard', 0, 'prop')];
        const dark: Manifold[] = [];
        for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) if ((r + q) % 2 === 0) dark.push(slabOf(cloth((q * fw) / 6, ((q + 1) * fw) / 6, (r * fh2) / 4, ((r + 1) * fh2) / 4), y + pt / 2 - 1.8, y + pt / 2 - 1.19));
        bits.push(painted(own, union(dark), 'trim'));
        parts.push({ id: 'flag-' + side, name: 'Flag, ' + side, role: 'frame', solid: union(bits), outward: [0, -1, 0], apart: [m * 10, 10, 10] });
        parts.push({ id: 'flagfoot-' + side, name: 'Flag foot, ' + side, role: 'frame', solid: minus(box(x - 7 * f, y - fd / 2, 0, x + 7 * f, y + fd / 2, fh), [box(x - pt / 2 - play, y - pt / 2 - play, z0, x + pt / 2 + play, y + pt / 2 + play, fh + 1)]), lie: [0, 0, 0], apart: [m * 10, 10, 0] });
      }
    }
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const x of temp) if (!keep.has(x)) x.delete();
    return parts;
  } catch (e) {
    for (const x of temp) x.delete();
    throw e;
  }
}
