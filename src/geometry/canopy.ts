// A canopy: a roof on posts, open all round or screened at its ends or its
// back, like a filling station's forecourt canopy or a rally team's service
// tent. The posts stand in sockets in a slab and push a pin up into the roof;
// the roof is a deep flat plate, or a tent of two slopes from a ridge along
// it on a rail along the front and one along the back. A sign board hangs
// along the front; props stand on the slab under it. Everything prints flat:
// the slab, the posts on their side, the plate and the rails upside down, the
// tent's slopes on their underside, the screens and the sign on their back. A
// slab, plate, rail or slope longer than the plate is cut at the middle of a
// bay, glued end to end. x along the front, y from the front (the track at
// negative y) to the back, z up.

import { kitShapes } from './kit-shapes.ts';
import { LETTERING, checkText, fitHeight, letterDepth, textShape, textWidth } from './lettering.ts';
import { PROP_GAP, checkPropList, placeProp, propFootprint, propOf, propPartIds, type PlacedProp } from './props.ts';
import type { KitLayout, KitPartInfo, Rect } from './container-crane.ts';
import type { KitPart } from './building.ts';
import type { Deletable, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';
import { detailScale, kindThickness, LEAST, thicknessOf, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';
import { ACCENT_MARK, painted, tagged } from './building-texture.ts';
import { archBracket } from './lattice.ts';

/** A canopy's settings, checked. */
export interface Canopy {
  kind: 'canopy';
  width: number;
  depth: number;
  height: number;
  bays: number;
  roof: string;
  pitch: number;
  overhang: number;
  screens: string;
  text: string;
  base: boolean;
  /** Paving in the slab, collars on the posts, boards on the screens, felt lines on a flat roof or ribs on a tent. */
  details: boolean;
  /** Roof 'peaks': how high each bay's point stands over its eaves. */
  peak: number;
  /** Broad stripes on a tent or its peaks, in the colour of the trim. */
  stripes: boolean;
  /** A scalloped edge hung along the front, the sign's board with it. */
  valance: boolean;
  /** Curved brackets from the posts up to the roof. */
  brackets: boolean;
  props: Required<PlacedProp>[];
}

export const CANOPY_DEFAULTS = Object.freeze({
  kind: 'canopy',
  width: 160, // along the front, post to post outside
  depth: 110, // front to back, outside the posts
  height: 100, // the posts: from the slab (or the table) to the underside of the roof
  bays: 1, // between the posts along the front and the back
  roof: 'flat', // 'flat': a deep plate; 'tent': two slopes from a ridge along it
  pitch: 25, // a tent's slopes
  overhang: 8, // the roof past the posts all round
  screens: 'none', // 'none'; 'ends', a screen across each end; 'back', one along the back; 'three', the ends and the back
  text: '', // lettered on a sign board hung along the front
  details: false, // finer details on every part: see Canopy
  base: true, // a slab under it, the posts standing in its sockets; or the posts straight on the table
  peak: 45,
  stripes: false,
  valance: false,
  brackets: false,
  props: Object.freeze([]), // on the slab, or the table: each { type, x, y, rotation }
});
export const CANOPY_LIMITS = limitsAt({
  width: [LEAST, 600],
  depth: [LEAST, 180],
  height: [LEAST, 170],
  bays: [1, 8],
  pitch: [10, 40],
  overhang: [0, 20],
  peak: [LEAST, 90],
});
export const CANOPY = thicknessTable({
  post: 6, // a post, square
  pin: [3, 3], // the pin on top of a post: square, high
  socket: 2, // a post's foot in the slab
  play: 0.2,
  slab: 3, // the slab, thick
  margin: 4, // the slab past the posts
  plate: 5, // a flat roof, thick
  rail: [8, 6], // a tent's rail: wide, deep
  tent: 2.5, // a tent's slope, thick
  screen: 2, // a screen, thick
  board: [3, 14], // the sign board: thick, high
  groove: 0.5, // a line in the slab, the roof or a screen, deep
  collar: [1, 3], // a post's collar: out past it, high
  rib: [1.6, 0.8, 12], // a tent's ribs: wide, high, about this far apart
  piece: 180, // a piece at most this long
  across: 190, // and the slab or the roof at most this deep, front to back
}, { post: 'post', slab: 'base', plate: { role: 'roof', scale: 2 }, tent: 'roof', screen: 'wall', board: ['sign', 0] }, {
  pin: (k) => Object.freeze([thicknessOf('post') == null ? 3 : Math.min(3, k.post / 2), 3]),
  socket: (k) => (thicknessOf('base') == null ? 2 : Math.min(2, k.slab * 2 / 3)),
});
kindThickness('canopy', { post: 6, base: 3, roof: 2.5, wall: 2, sign: 3 });
const LABELS = { width: 'Width', depth: 'Depth', height: 'Height', bays: 'Bays', pitch: 'Pitch', overhang: 'Overhang', peak: 'Peaks' };
const SCREENS = ['none', 'ends', 'back', 'three'];

/** Where the posts stand: their middles along x, and the rows along y. */
export function canopyPosts(c: Canopy) {
  const P = CANOPY.post,
    x0 = P / 2,
    x1 = c.width - P / 2;
  const xs = Array.from({ length: c.bays + 1 }, (_, k) => x0 + ((x1 - x0) * k) / c.bays);
  return { xs, ys: [P / 2, c.depth - P / 2] };
}
/** Where a long piece is cut: at the middle of bays, so that no piece is longer than the plate takes. */
function cutsOf(c: Canopy, from: number, to: number) {
  const { xs } = canopyPosts(c);
  const mids = xs.slice(1).map((x, k) => (x + xs[k]) / 2);
  const cuts: number[] = [];
  let start = from;
  // Greedily the last middle that keeps the piece short enough.
  while (to - start > CANOPY.piece) {
    const next = mids.filter((m) => m > start + 1 && m - start <= CANOPY.piece).pop();
    if (next === undefined) return null;
    cuts.push(next);
    start = next;
  }
  return cuts;
}
/** The canopy on the table, [x0, y0, x1, y1]: out to the roof or the slab. */
export function canopyFootprint(c: Canopy): Rect {
  const m = Math.max(c.overhang, c.base ? CANOPY.margin : 0, c.text ? CANOPY.board[0] + c.overhang : 0);
  return [-m, -m, c.width + m, c.depth + m];
}
/** The sign board: along the front, as long as the posts are apart, at most a piece. */
const boardSpan = (c: Canopy) => {
  const L = Math.min(c.width - 2 * CANOPY.post, CANOPY.piece);
  return [c.width / 2 - L / 2, c.width / 2 + L / 2];
};
const textHeight = (c: Canopy) => {
  const [a, b] = boardSpan(c);
  return fitHeight(c.text, b - a - 4, CANOPY.board[1] - 4);
};

/** The canopy as kept: known settings only, each checked. */
// any: the canopy's saved settings, checked here
export function validateCanopy(input: any): Canopy {
  const c = { ...CANOPY_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(c)) if (!Object.hasOwn(CANOPY_DEFAULTS, key)) throw Error('The canopy has an unknown setting: ' + key + '.');
  for (const [key, [min, max]] of Object.entries(CANOPY_LIMITS))
    if (!Number.isFinite(c[key]) || c[key] < min || c[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + (key === 'bays' ? '' : key === 'pitch' ? '°' : ' mm') + '.');
  if (!Number.isInteger(c.bays)) throw Error('Bays are a whole number.');
  if (!['flat', 'tent', 'peaks'].includes(c.roof)) throw Error('Choose a flat roof, a tent or a pointed tent over each bay.');
  for (const key of ['stripes', 'valance', 'brackets']) if (typeof c[key] !== 'boolean') throw Error('Choose whether the canopy has stripes, a scalloped edge and brackets.');
  if (!SCREENS.includes(c.screens)) throw Error('Choose screens at the ends, along the back, both, or none.');
  if (typeof c.details !== 'boolean') throw Error('Choose whether the canopy has its finer details.');
  if (typeof c.base !== 'boolean') throw Error('Choose whether the posts stand in a slab.');
  c.text = checkText(c.text, 'The sign text');
  if (c.text && textHeight(c) < LETTERING.height[0]) throw Error('The sign is too small for “' + c.text + '”: make the canopy wider, or the text shorter.');
  // Long pieces are cut at the middle of a bay: there must be bays to cut at.
  const reach = c.width + 2 * Math.max(c.overhang, CANOPY.margin);
  if (cutsOf(c, -reach / 2 + c.width / 2, reach / 2 + c.width / 2) === null) throw Error('A canopy ' + Math.round(c.width) + ' mm wide is cut into pieces at the middle of its bays: give it more bays.');
  // The slab and the roof are cut along the front only: from front to back each piece is whole.
  const across = c.depth + 2 * Math.max(c.overhang, c.base ? CANOPY.margin : 0);
  if (across > CANOPY.across) throw Error((c.base && CANOPY.margin > c.overhang ? 'The slab' : 'The roof') + ' would be ' + Math.round(across) + ' mm from front to back, in one piece: at most ' + CANOPY.across + ' mm, make the canopy less deep or the overhang smaller.');
  if (c.roof === 'peaks') {
    // A pointed roof is one piece over each bay.
    const long = Math.max(...peakSpans(c).map(([a, b]) => b - a));
    if (long > CANOPY.across) throw Error('Each pointed roof is one piece, here ' + Math.round(long) + ' mm long: at most ' + CANOPY.across + ' mm, give the canopy more bays.');
  }
  const bay = (c.width - CANOPY.post) / c.bays;
  if (bay < CANOPY.post + 10) throw Error('Too many bays for a canopy ' + c.width + ' mm wide.');
  c.props = checkCanopyProps(c);
  return c;
}
// The props under it: on its slab or the table, inside the posts' rows, clear of the posts and of each other, under the roof.
function checkCanopyProps(c: Canopy) {
  const props = checkPropList(c.props);
  const { xs, ys } = canopyPosts(c);
  const P = CANOPY.post / 2 + PROP_GAP;
  const placed: { box: number[]; name: string }[] = [];
  props.forEach((p, i) => {
    const name = 'Prop ' + (i + 1) + ', the ' + propOf(p.type)!.name.toLowerCase(); // checkPropList() keeps known props only
    if (p.storey !== 0) throw Error(name + ' stands under the canopy.');
    const [fw, fd] = propFootprint(p.type, p.rotation);
    const box = [p.x, p.y, p.x + fw, p.y + fd];
    if (box[0] < 0 || box[1] < 0 || box[2] > c.width || box[3] > c.depth) throw Error(name + ' stands under the canopy, inside its posts.');
    // Screens across the ends stand in the line of the end posts, from the front row to the back.
    if (c.screens === 'ends' || c.screens === 'three') {
      const S = CANOPY.screen / 2 + PROP_GAP;
      if (box[0] < xs[0] + S || box[2] > xs[xs.length - 1] - S) throw Error(name + ' stands in a screen at the end: keep it ' + PROP_GAP + ' mm clear.');
    }
    for (const x of xs) for (const y of ys) if (box[0] < x + P && box[2] > x - P && box[1] < y + P && box[3] > y - P) throw Error(name + ' stands on a post: keep it ' + PROP_GAP + ' mm clear.');
    if (propOf(p.type)!.size[2] > c.height - 2) throw Error(name + ' is too tall for the canopy.');
    for (const q of placed)
      if (box[0] < q.box[2] + PROP_GAP && q.box[0] < box[2] + PROP_GAP && box[1] < q.box[3] + PROP_GAP && q.box[1] < box[3] + PROP_GAP) throw Error(name + ' stands on ' + q.name + ': keep them ' + PROP_GAP + ' mm apart.');
    placed.push({ box, name: 'prop ' + (i + 1) });
  });
  return props;
}

// A pointed roof over each bay: from post to post, out past the end posts by the overhang.
const peakSpans = (c: Canopy): Vec2[] => {
  const { xs } = canopyPosts(c), edges = [-c.overhang, ...xs.slice(1, -1), c.width + c.overhang];
  return edges.slice(1).map((e, k): Vec2 => [edges[k], e]);
};
/** The scalloped edge at 1:32: how high it is without a sign, and each scallop's width and depth. */
const VALANCE = { high: 9, wide: 9, deep: 3.5 } as const;
// The valance's boards: the sign's in the middle, and one or more each side of it out to the end posts.
const valanceSpans = (c: Canopy): Vec2[] => {
  if (!c.valance) return [];
  const a = CANOPY.post, b = c.width - CANOPY.post, middle = c.text || b - a <= CANOPY.piece ? (boardSpan(c) as Vec2) : null;
  const run = (from: number, to: number): Vec2[] => {
    if (to - from < 2) return [];
    const n = Math.ceil((to - from) / CANOPY.piece);
    return Array.from({ length: n }, (_, k): Vec2 => [from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n]);
  };
  if (!middle) return run(a, b);
  return [...run(a, middle[0]), ...(c.text ? [] : [middle]), ...run(middle[1], b)];
};

// The pieces of a run from a to b, cut at the bays' middles: [from, to] each.
function spans(c: Canopy, a: number, b: number) {
  const cuts = cutsOf(c, a, b) ?? [];
  const edges = [a, ...cuts, b];
  return edges.slice(1).map((e, k): Vec2 => [edges[k], e]);
}
const named = (base: string, all: readonly unknown[], i: number) => base + (all.length > 1 ? ' ' + (i + 1) + ' of ' + all.length : '');
const ided = (base: string, all: readonly unknown[], i: number) => base + (all.length > 1 ? '-' + (i + 1) : '');

/** The parts of a canopy, without geometry. */
// any: as validateCanopy()
export function canopyLayout(input: any): KitLayout<Canopy> {
  const c = validateCanopy(input);
  const parts: KitPartInfo[] = [];
  const m = CANOPY.margin,
    ov = c.overhang;
  if (c.base) spans(c, -m, c.width + m).forEach((_, i, all) => parts.push({ id: ided('slab', all, i), name: named('Slab', all, i), role: 'buildingBase' }));
  const { xs, ys } = canopyPosts(c);
  ys.forEach((_, r) => xs.forEach((_, k) => parts.push({ id: 'post-' + (r ? 'back' : 'front') + '-' + (k + 1), name: 'Post, ' + (r ? 'back' : 'front') + ' ' + (k + 1), role: 'frame' })));
  const roofSpans = spans(c, -ov, c.width + ov);
  if (c.roof === 'flat') roofSpans.forEach((_, i, all) => parts.push({ id: ided('roof', all, i), name: named('Roof', all, i), role: 'roof' }));
  else if (c.roof === 'peaks') peakSpans(c).forEach((_, i, all) => parts.push({ id: ided('roof', all, i), name: named('Pointed roof', all, i), role: 'roof' }));
  else {
    for (const side of ['front', 'back']) roofSpans.forEach((_, i, all) => parts.push({ id: ided('rail-' + side, all, i), name: named('Rail, ' + side, all, i), role: 'frame' }));
    for (const side of ['front', 'back']) roofSpans.forEach((_, i, all) => parts.push({ id: ided('roof-' + side, all, i), name: named('Tent, ' + side, all, i), role: 'roof' }));
  }
  if (c.screens === 'ends' || c.screens === 'three') parts.push({ id: 'screen-left', name: 'Screen, left', role: 'wall' }, { id: 'screen-right', name: 'Screen, right', role: 'wall' });
  if (c.screens === 'back' || c.screens === 'three') spans(c, 0, c.width).forEach((_, i, all) => parts.push({ id: ided('screen-back', all, i), name: named('Screen, back', all, i), role: 'wall' }));
  if (c.text) parts.push({ id: 'sign', name: 'Sign', role: 'wall' });
  valanceSpans(c).forEach((_, i, all) => parts.push({ id: ided('valance', all, i), name: named('Scalloped edge', all, i), role: 'wall' }));
  parts.push(...propPartIds(c.props));
  return { building: c, parts };
}

/** The canopy, built where it stands. */
// any: as validateCanopy()
export function buildCanopy(wasm: Wasm, input: any): KitPart[] {
  const { Manifold } = wasm;
  const c = validateCanopy(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const { box, poly, sweep } = kitShapes(wasm, own);
  const { post: P, play, socket, slab: S, margin: m } = CANOPY;
  const [pin, pinHigh] = CANOPY.pin;
  const ov = c.overhang;
  const z0 = c.base ? S : 0,
    zr = z0 + c.height;
  const { xs, ys } = canopyPosts(c);
  const parts: KitPart[] = [];
  const minus = (a: Manifold, cuts: Manifold[]) => (cuts.length ? own(a.subtract(own(Manifold.union(cuts)))) : a);
  // The sockets for the pins, or the posts' feet, at every post.
  const at = <T,>(fn: (x: number, y: number) => T) => xs.flatMap((x) => ys.map((y) => fn(x, y)));
  // Grooves with sloping sides, along x or y over [x0, y0, x1, y1] at about `pitch`, `up` or down into the face at z.
  // No deeper than half the part's own thickness.
  const lined = (solid: Manifold, [x0, y0, x1, y1]: Rect, z: number, along: string, pitch: number, thick: number) => {
    if (!c.details) return solid;
    const g = Math.min(CANOPY.groove, thick / 2);
    const L = along === 'y' ? x1 - x0 : y1 - y0, n = Math.max(2, Math.round(L / pitch)), cuts: Manifold[] = [];
    for (let k = 1; k < n; k++) {
      const u = (along === 'y' ? x0 : y0) + (k * L) / n, v: Ring = [[u - 2 * g, z + g], [u + 2 * g, z + g], [u, z - g]];
      cuts.push(along === 'y' ? sweep(v, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y0 - 1, y1 + 1) : sweep(v, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0 - 1, x1 + 1));
    }
    return minus(solid, cuts);
  };
  // A long solid cut along x into its pieces.
  const cut = (solid: Manifold, [a, b]: Vec2) => own(solid.intersect(box(a, -1000, -1000, b, 1000, 1000)));
  try {
    if (c.base) {
      const paved: Rect = [-m, -m, c.width + m, c.depth + m];
      let slab = lined(lined(box(-m, -m, 0, c.width + m, c.depth + m, S), paved, S, 'x', 40, S), paved, S, 'y', 40, S);
      slab = minus(slab, at((x: number, y: number) => box(x - P / 2 - play, y - P / 2 - play, S - socket, x + P / 2 + play, y + P / 2 + play, S + 1)));
      spans(c, -m, c.width + m).forEach((span, i, all) => parts.push({ id: ided('slab', all, i), name: named('Slab', all, i), role: 'buildingBase', solid: cut(slab, span), lie: [0, 0, 0], apart: [(i - (all.length - 1) / 2) * 6, 0, -10] }));
    }
    // The posts: from the foot of their socket up to the roof, a pin on top flush with the back face, the face
    // each prints lying on, so the pin lies on the plate too.
    const pinY = (y: number) => y + P / 2 - pin / 2;
    ys.forEach((y, r) =>
      xs.forEach((x, k) => {
        const bits = [box(x - P / 2, y - P / 2, z0 - (c.base ? socket : 0), x + P / 2, y + P / 2, zr), box(x - pin / 2, pinY(y) - pin / 2, zr - 0.01, x + pin / 2, pinY(y) + pin / 2, zr + pinHigh)];
        if (c.details) {
          // A collar at the foot and one at the top, on the three faces that are not on the plate.
          const [co, ch] = CANOPY.collar, h = Math.min(ch, c.height / 4);
          for (const z of [z0, zr - h]) bits.push(box(x - P / 2 - co, y - P / 2 - co, z, x + P / 2 + co, y + P / 2, z + h));
        }
        if (c.brackets) {
          // Curved brackets to the posts either side, flat on the back face the post prints on.
          const f = detailScale(), reach = Math.min(20 * f, c.height * 0.4, (xs[1] - xs[0] - P) / 2 - 1), thick = Math.min(3 * f, P);
          if (reach > 5 * f)
            for (const m of [-1, 1]) {
              if (!(k + m in xs)) continue;
              const x0 = x + (m * P) / 2, far = x0 + m * 2.4 * reach;
              const cell: [Vec2, Vec2, Vec2, Vec2] = m > 0 ? [[x0, zr - reach / 0.85], [far, zr - reach / 0.85], [far, zr], [x0, zr]] : [[far, zr - reach / 0.85], [x0, zr - reach / 0.85], [x0, zr], [far, zr]];
              const ring = archBracket(cell, 2.4 * f)[m > 0 ? 0 : 1];
              // A strip along the roof and one down the post carry its ends.
              const strip = (a: number, z0: number, b: number, z1: number): Ring => [[Math.min(a, b), z0], [Math.max(a, b), z0], [Math.max(a, b), z1], [Math.min(a, b), z1]];
              const area = poly(strip(x0 - m * 0.5, zr - 3 * reach, x0 + m * 3 * reach, zr));
              const shape = own(own(poly(ring).add(poly(strip(x0, zr - 1.6 * f, x0 + m * reach, zr)))).intersect(area));
              const body = sweep(shape, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y + P / 2 - thick, y + P / 2);
              const kept = body.decompose().map(own).filter((q) => { const t = q.boundingBox(); return m > 0 ? t.min[0] < x0 + 0.01 : t.max[0] > x0 - 0.01; });
              bits.push(...kept);
            }
        }
        const post = own(Manifold.union(bits));
        parts.push({ id: 'post-' + (r ? 'back' : 'front') + '-' + (k + 1), name: 'Post, ' + (r ? 'back' : 'front') + ' ' + (k + 1), role: 'frame', solid: post, outward: [0, -1, 0], apart: [0, r ? 10 : -10, 0] });
      }),
    );
    const sockets = (z: number) => at((x: number, y: number) => box(x - pin / 2 - play, pinY(y) - pin / 2 - play, z - 0.01, x + pin / 2 + play, pinY(y) + pin / 2 + play, z + pinHigh + play));
    const roofSpans = spans(c, -ov, c.width + ov);
    if (c.roof === 'flat') {
      // A deep plate on the posts' pins; it prints upside down, its sockets open.
      let plate = minus(box(-ov, -ov, zr, c.width + ov, c.depth + ov, zr + CANOPY.plate), sockets(zr));
      plate = lined(plate, [-ov, -ov, c.width + ov, c.depth + ov], zr + CANOPY.plate, 'y', 32, CANOPY.plate);
      roofSpans.forEach((span, i, all) => parts.push({ id: ided('roof', all, i), name: named('Roof', all, i), role: 'roof', solid: cut(plate, span), flip: true, apart: [(i - (all.length - 1) / 2) * 6, 0, 25] }));
    } else if (c.roof === 'peaks') {
      // A pointed roof over each bay, its sides hollow like cloth pulled up to a pole: one body, on its flat underside.
      const f = detailScale(), rim = 3.5 * f, tip = 0.035, N = 22;
      peakSpans(c).forEach(([a, b], i, all) => {
        const mid: Vec2 = [(a + b) / 2, c.depth / 2], half: Vec2 = [(b - a) / 2, c.depth / 2 + ov];
        const shell = (up: number, from: number) => {
          const at: number[] = [], tri: number[] = [];
          const ring = (s: number, z: number) => { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) at.push(mid[0] + u * s * half[0], mid[1] + v * s * half[1], z); };
          ring(1, from);
          for (let q = 0; q <= N; q++) { const s = 1 + (tip - 1) * (q / N) ** 0.8; ring(s, zr + rim + up + c.peak * (1 - s) ** 1.75); }
          const n = N + 2;
          for (let q = 0; q + 1 < n; q++) for (let e = 0; e < 4; e++) { const p = q * 4 + e, r = q * 4 + ((e + 1) % 4); tri.push(p, r, r + 4, p, r + 4, p + 4); }
          tri.push(0, 2, 1, 0, 3, 2);
          const t = (n - 1) * 4;
          tri.push(t, t + 1, t + 2, t, t + 2, t + 3);
          return own(Manifold.ofMesh(new wasm.Mesh({ numProp: 3, vertProperties: Float32Array.from(at), triVerts: Uint32Array.from(tri) })));
        };
        let roof = shell(0, zr);
        if (c.stripes) {
          // Broad stripes up each of the four sides, narrowing to the point as cloth is cut.
          const wedges: Manifold[] = [], high = zr + c.peak + 40 * f;
          for (const [e, long] of [[0, half[0]], [1, half[1]], [2, half[0]], [3, half[1]]] as [number, number][]) {
            const m = Math.max(3, Math.round((2 * long) / (15 * f))) | 1;
            for (let q = 1; q < m; q += 2) {
              const along = (t: number): Vec2 => { const w = (2 * t - 1) * 1.01; return e === 0 ? [w * half[0], -1.01 * half[1]] : e === 1 ? [1.01 * half[0], w * half[1]] : e === 2 ? [-w * half[0], 1.01 * half[1]] : [-1.01 * half[0], -w * half[1]]; };
              const [p, r] = [along(q / m), along((q + 1) / m)];
              // From a little out of the middle, so no two meet in a point.
              const near = (v: Vec2): Vec2 => [mid[0] + v[0] * 0.12, mid[1] + v[1] * 0.12], far = (v: Vec2): Vec2 => [mid[0] + v[0], mid[1] + v[1]];
              wedges.push(own(own(poly([near(p), far(p), far(r), near(r)]).extrude(high - zr)).translate([0, 0, zr])));
            }
          }
          const skin = own(shell(0.5 * f, zr + rim * 0.5).intersect(own(Manifold.union(wedges))));
          roof = own(roof.add(tagged(own, skin, 'stripes', ACCENT_MARK)));
        }
        // A knob on the point.
        const top = zr + rim + c.peak * (1 - tip) ** 1.75, r0 = Math.min(1.6 * f, tip * Math.min(...half));
        roof = own(roof.add(own(own(Manifold.cylinder(6 * f, r0, r0 * 0.7, 16)).translate([mid[0], mid[1], top - 0.3]))));
        parts.push({ id: ided('roof', all, i), name: named('Pointed roof', all, i), role: 'roof', solid: minus(roof, sockets(zr)), lie: [0, 0, 0], apart: [(i - (all.length - 1) / 2) * 6, 0, 25] });
      });
    } else {
      // A rail along the front and one along the back on the posts' pins, upside down to print;
      // on them the two slopes, each on its underside, meeting at the ridge over the middle.
      const [rw, rd] = CANOPY.rail;
      const t = Math.tan((c.pitch * Math.PI) / 180),
        T = CANOPY.tent / Math.cos((c.pitch * Math.PI) / 180);
      const top = zr + rd;
      for (const [side, y] of [['front', ys[0]], ['back', ys[1]]] as [string, number][]) {
        const rail = minus(box(-ov, y - rw / 2, zr, c.width + ov, y + rw / 2, top), sockets(zr));
        roofSpans.forEach((span, i, all) => parts.push({ id: ided('rail-' + side, all, i), name: named('Rail, ' + side, all, i), role: 'frame', solid: cut(rail, span), flip: true, apart: [(i - (all.length - 1) / 2) * 6, side === 'front' ? -12 : 12, 15] }));
      }
      const mid = c.depth / 2;
      // A slope's underside rests on its rail's outer top edge, rising from it to the ridge and falling past it to the eaves.
      const under = (y: number, side: string) => (side === 'front' ? top + (y - (ys[0] - rw / 2)) * t : top + (ys[1] + rw / 2 - y) * t);
      for (const [side, lo, hi] of [['front', -ov, mid], ['back', mid, c.depth + ov]] as [string, number, number][]) {
        const pts: Ring = [[lo, under(lo, side)], [hi, under(hi, side)], [hi, under(hi, side) + T], [lo, under(lo, side) + T]];
        let slope = sweep(pts, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -ov, c.width + ov);
        if (c.stripes) {
          // Broad stripes down the slope, every other one raised.
          const m = Math.max(3, Math.round((c.width + 2 * ov) / (15 * detailScale()))) | 1, w = (c.width + 2 * ov) / m, up = 0.5 * detailScale();
          const band: Ring = [[lo, under(lo, side) + T - 0.2], [hi, under(hi, side) + T - 0.2], [hi, under(hi, side) + T + up], [lo, under(lo, side) + T + up]];
          const bands = Array.from({ length: (m - 1) / 2 }, (_, k) => sweep(band, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -ov + (2 * k + 1) * w, -ov + (2 * k + 2) * w));
          slope = own(slope.add(tagged(own, own(Manifold.union(bands)), 'stripes', ACCENT_MARK)));
        } else if (c.details) {
          // Ribs down the slope, on its top as it prints.
          const [rw2, rh, pitch] = CANOPY.rib, x0 = -ov + rw2 / 2, L = c.width + 2 * ov - rw2, n = Math.max(1, Math.round(L / pitch));
          const rib: Ring = [[lo, under(lo, side) + T - 0.2], [hi, under(hi, side) + T - 0.2], [hi, under(hi, side) + T + rh], [lo, under(lo, side) + T + rh]];
          slope = own(Manifold.union([slope, ...Array.from({ length: n + 1 }, (_, k) => sweep(rib, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0 + (k * L) / n - rw2 / 2, x0 + (k * L) / n + rw2 / 2))]));
        }
        roofSpans.forEach((span, i, all) =>
          parts.push({ id: ided('roof-' + side, all, i), name: named('Tent, ' + side, all, i), role: 'roof', solid: cut(slope, span), lie: [side === 'front' ? -c.pitch : c.pitch, 0, 0], apart: [(i - (all.length - 1) / 2) * 6, side === 'front' ? -20 : 20, 35] }),
        );
      }
    }
    // The screens: in the line of the posts, between them, from the slab up to the roof or the rails.
    const sc = CANOPY.screen;
    // Boards: upright lines on the outside of a screen, which prints face up; clear of the posts' collars.
    const board = (solid: Manifold, from: number, to: number, face: number, dir: 'x' | 'y', sign: number) => {
      if (!c.details) return solid;
      const n = Math.max(2, Math.round((to - from) / 12)), g = Math.min(CANOPY.groove, sc / 2), cuts: Manifold[] = [];
      for (let k = 1; k < n; k++) {
        const u = from + (k * (to - from)) / n, v: Ring = [[u - 2 * g, face + sign * g], [u + 2 * g, face + sign * g], [u, face - sign * g]];
        cuts.push(own(own(poly(dir === 'x' ? v : v.map(([p, q]): Vec2 => [q, p])).extrude(zr - z0 + 2)).translate([0, 0, z0 - 1])));
      }
      return minus(solid, cuts);
    };
    const collar = c.details ? CANOPY.collar[0] : 0;
    const endScreen = (side: string, x: number) => {
      const sign = side === 'left' ? -1 : 1;
      const [co, ch] = CANOPY.collar, h = Math.min(ch, c.height / 4) + 0.2;
      let solid = box(x - sc / 2, ys[0] + P / 2, z0, x + sc / 2, ys[1] - P / 2, zr);
      // Notched round the collars of the back post.
      if (collar) solid = minus(solid, [z0, zr - h].map((z) => box(x - sc, ys[1] - P / 2 - co - 0.2, z - (z === z0 ? 1 : 0), x + sc, ys[1], z + h + (z === z0 ? 0 : 1))));
      return board(solid, ys[0] + P / 2, ys[1] - P / 2, x + (sign * sc) / 2, 'y', sign);
    };
    if (c.screens === 'ends' || c.screens === 'three')
      for (const [side, x] of [['left', xs[0]], ['right', xs[xs.length - 1]]] as [string, number][])
        parts.push({ id: 'screen-' + side, name: 'Screen, ' + side, role: 'wall', solid: endScreen(side, x), outward: [side === 'left' ? -1 : 1, 0, 0], apart: [side === 'left' ? -15 : 15, 0, 0] });
    if (c.screens === 'back' || c.screens === 'three') {
      const y = ys[1];
      // One board behind the back posts, glued against them, end post to end post.
      const screen = board(box(xs[0] - P / 2, y + P / 2, z0, xs[xs.length - 1] + P / 2, y + P / 2 + sc, zr), xs[0] - P / 2, xs[xs.length - 1] + P / 2, y + P / 2 + sc, 'x', 1);
      spans(c, 0, c.width).forEach((span, i, all) => parts.push({ id: ided('screen-back', all, i), name: named('Screen, back', all, i), role: 'wall', solid: cut(screen, span), outward: [0, 1, 0], apart: [(i - (all.length - 1) / 2) * 6, 15, 0] }));
    }
    // The sign: a board along the front of the roof, or hung from the front rail, its letters raised; it prints on its back.
    const [bt, bh] = CANOPY.board;
      // Under a tent it hangs in front of the posts, clear of their collars.
      const yf = c.roof === 'flat' ? -ov : ys[0] - P / 2 - (c.details ? CANOPY.collar[0] : 0);
      const zt = c.roof === 'flat' ? zr + CANOPY.plate : zr;
    // A board from a to b, `high` under zt, its foot in scallops under a valance.
    const scalloped = (a: number, b: number, high: number, thick: number) => {
      if (!c.valance) return box(a, yf - thick, zt - high, b, yf, zt);
      const f = detailScale(), n = Math.max(1, Math.round((b - a) / (VALANCE.wide * f))), w = (b - a) / n, dip = Math.min(VALANCE.deep * f, w / 2);
      const ring: Ring = [[b, zt], [a, zt]];
      for (let q = 0; q < n; q++) for (let t = 0; t <= 8; t++) { if (t || !q) ring.push([a + (q + t / 8) * w, zt - high - dip * Math.sin((Math.PI * t) / 8)]); }
      return sweep(ring, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], yf - thick, yf);
    };
    valanceSpans(c).forEach(([a, b], i, all) => parts.push({ id: ided('valance', all, i), name: named('Scalloped edge', all, i), role: 'wall', solid: painted(own, scalloped(a, b, (c.text ? bh - VALANCE.deep * detailScale() : VALANCE.high * detailScale()), Math.min(bt, 2 * detailScale())), 'door'), outward: [0, -1, 0], apart: [(i - (all.length - 1) / 2) * 6, -25, 10] }));
    if (c.text) {
      const [a, b] = boardSpan(c);
      const h = textHeight(c);
      const shape = own(textShape(wasm, own, c.text, h).translate([(a + b) / 2 - textWidth(c.text, h) / 2, zt - bh / 2 - h / 2]));
      const [w0, w1] = letterDepth(false);
      const letters = painted(own, sweep(shape, [1, 0, 0], [0, 0, 1], [0, yf - bt, 0], [0, 1, 0], -w1, -w0), 'trim');
      parts.push({ id: 'sign', name: 'Sign', role: 'wall', solid: own((c.valance ? painted(own, scalloped(a, b, bh, bt), 'door') : box(a, yf - bt, zt - bh, b, yf, zt)).add(letters)), outward: [0, -1, 0], apart: [0, -25, 10] });
    }
    // The props on the slab, or the table.
    const ids = propPartIds(c.props);
    let k = 0;
    for (const p of c.props) for (const q of placeProp(wasm, own, p, z0)) parts.push({ ...ids[k++], solid: q.solid, turn: q.pose, apart: [0, 0, 6] });
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const s of temp) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }
}
