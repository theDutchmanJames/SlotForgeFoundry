// Gantries and bridges over the track: a start gantry (two legs and a beam
// with start lights and an advertising board), a half gantry (one leg and a
// beam reaching out over the road) and a footbridge (a walkway of planks
// between railings, on an open staircase at each side). Each part prints without
// supports: legs stand on their feet, a beam lies on its back with its lights
// up, a walkway lies flat and its railings beside it, a staircase lies on its side. A part
// longer than the plate is cut, joining with dovetail tabs. Toy proportions
// for 1:32: x across the track, y along it, z up.

import { JOINT, seamRegion, tabPlaces } from './building-cuts.ts';
import { painted } from './building-texture.ts';
import { archBracket, barRing, braceLines, isLattice, type LatticeStyle } from './lattice.ts';
import { kitShapes, type RailingSpec } from './kit-shapes.ts';
import { isRailingStyle, railingOpenings, type RailingStyle } from './railing-panel.ts';
import { LETTERING, checkText, fitHeight, letterDepth, raisedText, textWidth } from './lettering.ts';
import type { KitLayout, KitPart, Rect } from './container-crane.ts';
import type { PlateSize } from './drive-through.ts';
import type { CrossSection, Deletable, Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';
import { kindThickness, LEAST, thicknessOf, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** A gantry's settings, checked. */
export interface Gantry {
  kind: 'gantry';
  type: string;
  span: number;
  clearance: number;
  lights: number;
  board: boolean;
  text: string;
  textCut: boolean;
  boardHeight: number;
  reach: number;
  deckWidth: number;
  wallHeight: number;
  members: string;
  legWidth: number;
  footScrew: boolean;
  screwDiameter: number;
  screwHead: number;
  sign: boolean;
  /** A footbridge's railings: one of RAILING_STYLES. */
  railingStyle: RailingStyle;
  /** How a lattice or timber gantry's panels are braced: one of LATTICES. */
  lattice: LatticeStyle;
  /** The outline of its board: one of BOARD_SHAPES. */
  boardShape: string;
  /** Floodlights along the top of a lattice or timber beam. */
  floods: number;
}

/** The outline of a lattice or timber gantry's board. */
export const BOARD_SHAPES = Object.freeze([
  ['flat', 'Plain'],
  ['framed', 'Framed'],
  ['arch', 'Framed, arched top'],
  ['peak', 'Framed, pointed top'],
  ['step', 'Framed, stepped top'],
] as const);

export const GANTRY_TYPES = Object.freeze([
  ['start', 'Start gantry'],
  ['half', 'Half gantry'],
  ['bridge', 'Footbridge'],
]);
export const GANTRY_DEFAULTS = Object.freeze({
  kind: 'gantry',
  type: 'start',
  span: 220, // clear between the legs or the staircases: the track and its borders
  clearance: 70, // clear under the beam or the walkway
  lights: 5, // start lights in the beam
  board: true, // an advertising board on top of the beam
  text: '', // lettered on the board: START, FINISH
  textCut: false, // its letters cut into the board, not raised
  boardHeight: 20,
  reach: 140, // a half gantry: how far its beam reaches from its leg
  deckWidth: 30, // a footbridge: its walkway, outside its walls
  wallHeight: 22, // and its railings, above the walkway
  // The legs, the beam and the walkway's walls: 'solid', 'lattice' (open
  // trusses, like steel) or 'timber' (the same, its members chunkier, the
  // board of planks, like wood).
  members: 'solid',
  // A lattice or timber leg's side, its foot plate 8 mm wider: 0 keeps the
  // kit's own (22 lattice, 26 timber). A solid leg follows the thickness of
  // posts and beams.
  legWidth: 0,
  // A lattice or timber leg's foot: a countersunk hole in its middle, to
  // screw it down; the hole's diameter, and the head's at the top.
  footScrew: false,
  screwDiameter: 3.5,
  screwHead: 7,
  // A half gantry: a box sign on top of its leg instead of a beam, its
  // height the board height.
  sign: false,
  railingStyle: 'bars', // a footbridge's railings
  lattice: 'classic', // crosses, all as thick; the others with thin braces set back and joint plates
  boardShape: 'flat',
  floods: 0,
});
/** The widest open leg. */
export const LEG_MOST = 100;
export const GANTRY_LIMITS = limitsAt({
  span: [LEAST, 1200],
  clearance: [LEAST, 200],
  lights: [0, 10],
  floods: [0, 10],
  boardHeight: [LEAST, 60],
  reach: [LEAST, 600],
  deckWidth: [LEAST, 80],
  wallHeight: [LEAST, 40],
  screwDiameter: [0.5, 10],
  screwHead: [1, 20],
});
export const GANTRY = thicknessTable({
  leg: 10, // a leg, square
  foot: [24, 3], // its foot plate: square, thick; a half gantry's is wider
  pin: [6, 4], // the pin on top of a leg: square, tall
  play: 0.15,
  beam: [12, 16], // the beam: deep, high
  light: [2.5, 1], // a start light: radius, depth
  board: 3, // the board: thick
  deck: 3, // the walkway, thick, and its walls
  rise: 7, // a step of a staircase at most this high
  tread: 9, // and this deep
  landing: 18, // the top of a staircase, under the end of the walkway
  // A lattice: a leg as an open box (its side, its corner posts), its bars;
  // the girders (high, thick) and the longest panel between their posts; the
  // margin round the diamonds in a footbridge's walls.
  lattice: { leg: 22, post: 3, bar: 2.4, girder: [26, 3], pitch: 26, margin: 2 },
  timber: { leg: 26, post: 4.5, bar: 3.4, girder: [30, 3.5], pitch: 32, margin: 2.5 },
  trestle: { slab: 4.5, post: 5, brace: 3, bay: 30 }, // under a staircase: the slab of the steps, its end post, its posts and braces, a post about so far apart
  plank: [4, 0.6, 0.5], // a timber board's planks: wide, the groove between them wide and deep
  brace: { wide: 0.62, deep: 0.6, plate: 5 }, // the braces of a lattice in the new styles: as wide as a bar × this, as deep as a girder × this; a joint's plate
  frame: [1.4, 0.6], // the raised rim of a framed board: wide, high
  flood: { head: [9, 7, 4.5], stem: 4, rail: 2.6, long: 180 }, // a floodlight: its head (wide, high, deep), the stem it stands on, the rail they share, at most so long
  sign: { depth: 12, back: 10, panel: [3, 1.6], rim: [1.6, 0.6] }, // a box sign: deep, past the leg at the back; its faces in from the edges, sunk; the rim raised round each: wide, high
}, { leg: 'post', foot: ['base', 1], board: 'sign', deck: 'floor' }, { pin: (k) => Object.freeze([thicknessOf('post') == null ? 6 : Math.min(6, k.leg * 0.6), 4]) });
// Posts and beams: a solid leg's side, or a lattice or timber gantry's members (its corner posts, chords and girders).
kindThickness('gantry', (b) => ({ post: b.members === 'lattice' || b.members === 'timber' ? GANTRY[b.members as 'lattice' | 'timber'].post : 10, base: 3, sign: 3, floor: 3 }));
/**
 * The open members of a gantry: a lattice or timber, or none for solid. With
 * a thickness for posts and beams, its corner posts, chords and girders that
 * thick, its braces in proportion.
 */
const openOf = (g: Gantry) => {
  if (g.members === 'solid') return null;
  const own = GANTRY[g.members as 'lattice' | 'timber'],
    t = thicknessOf('post');
  if (t == null) return own;
  const k = t / own.post;
  return { ...own, post: t, bar: own.bar * k, girder: [own.girder[0], own.girder[1] * k] as const };
};
/** A lattice or timber gantry's board: as long as this, in the middle of the span (at the end of a half gantry's reach). */
const boardWidth = (g: Gantry) => Math.min((g.type === 'half' ? g.reach : g.span) * 0.6, 160);
/** Whether floodlights stand on its beam: a lattice or timber one. */
export const hasFloods = (g: Gantry) => g.floods > 0 && g.members !== 'solid' && g.type !== 'bridge' && !g.sign;
/** How long the rail of its floodlights may be. */
const floodRun = (g: Gantry) => Math.min((g.type === 'half' ? g.reach : g.span) * 0.8, GANTRY.flood.long);
/** How far a board's shaped top rises over its sides. */
const crownOf = (g: Gantry, h: number) => (g.boardShape === 'flat' || g.boardShape === 'framed' ? 0 : Math.min(h * 0.5, boardWidth(g) * 0.12));
/** A leg's side: wider as a lattice tube, or as wide as the user set it. */
export const legOf = (g: Gantry) => (openOf(g) && g.legWidth ? g.legWidth : openOf(g)?.leg ?? GANTRY.leg);
/** The narrowest open leg: its two corner posts and room for an X between them. */
export const leastLeg = (g: Gantry) => Math.ceil(2 * (openOf(g) ?? GANTRY.lattice).post + 6);
/** A foot's thickness: a half gantry's, carrying all of it on one, a little more. */
export const footThick = (g: Gantry) => (g.type === 'half' ? GANTRY.foot[1] + 1 : GANTRY.foot[1]);
/** The ridge on an open leg's foot, just inside its panels: wide, high (no higher than the foot is thick, at least 1 mm). */
const RIDGE = [1.2, 2] as const;
/** A foot's side: round its leg. */
export const footOf = (g: Gantry) => Math.max(g.type === 'half' ? GANTRY.foot[0] + 10 : GANTRY.foot[0], legOf(g) + 8);
const LABELS = {
  span: 'Span',
  clearance: 'Clearance',
  lights: 'Start lights',
  floods: 'Floodlights',
  boardHeight: 'Board height',
  reach: 'Reach',
  deckWidth: 'Walkway width',
  wallHeight: 'Railing height',
  screwDiameter: 'The screw hole',
  screwHead: 'The screw head',
};

/** The gantry as kept: known settings only, each checked. */
// any: the gantry's saved settings, checked here
export function validateGantry(input: any): Gantry {
  const g = { ...GANTRY_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(g)) if (!Object.hasOwn(GANTRY_DEFAULTS, key)) throw Error('The gantry has an unknown setting: ' + key + '.');
  if (!GANTRY_TYPES.some(([id]) => id === g.type)) throw Error('Choose a start gantry, a half gantry or a footbridge.');
  for (const [key, [min, max]] of Object.entries(GANTRY_LIMITS))
    if (!Number.isFinite(g[key]) || g[key] < min || g[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + (key === 'lights' || key === 'floods' ? '' : ' mm') + '.');
  if (!Number.isInteger(g.lights)) throw Error('Start lights are a whole number.');
  if (!Number.isInteger(g.floods)) throw Error('Floodlights are a whole number.');
  if (!isLattice(g.lattice)) throw Error('Choose a lattice for the gantry from the list.');
  if (!BOARD_SHAPES.some(([id]) => id === g.boardShape)) throw Error('Choose a shape of board from the list.');
  if (hasFloods(g) && g.floods * (GANTRY.flood.head[0] + 2) > floodRun(g)) throw Error('There is no room for ' + g.floods + ' floodlights on this beam: at most ' + Math.floor(floodRun(g) / (GANTRY.flood.head[0] + 2)) + '.');
  if (typeof g.board !== 'boolean') throw Error('Choose whether the beam has a board.');
  if (!['solid', 'lattice', 'timber'].includes(g.members)) throw Error('Choose solid, lattice or timber members.');
  if (!Number.isFinite(g.legWidth) || (g.legWidth !== 0 && (g.legWidth < 10 || g.legWidth > LEG_MOST))) throw Error('Leg width must be between 10 and ' + LEG_MOST + ' mm, or empty for the kit’s own.');
  const open = openOf(g);
  if (open) {
    // Posts and beams as thick as set: a leg wide enough for them, a beam high enough.
    if (legOf(g) < leastLeg(g)) throw Error('A ' + g.members + ' leg is at least ' + leastLeg(g) + ' mm wide' + (thicknessOf('post') == null ? '' : ' with posts of ' + thicknessOf('post') + ' mm') + ': its corner posts and an X between them.');
    const most = Math.floor((open.girder[0] / (2 + (2 * open.bar) / open.post)) * 10) / 10;
    if (open.post > most) throw Error('Posts and beams of a ' + g.members + ' gantry are at most ' + most + ' mm: room for an X between the chords of its beam.');
  }
  if (typeof g.footScrew !== 'boolean') throw Error('Choose whether the feet have a screw hole.');
  if (g.footScrew && open && g.type !== 'bridge') {
    // The head inside the ridge the panels stand round, and its countersink in the foot.
    if (g.screwHead <= g.screwDiameter) throw Error('The screw head is wider than its hole: make it more than ' + g.screwDiameter + ' mm.');
    const room = Math.floor((legOf(g) - 2 * open.girder[1] - 2 * GANTRY.play - 2 * RIDGE[0]) * 10) / 10;
    if (g.screwHead > room) throw Error('A screw head of ' + g.screwHead + ' mm does not fit inside the leg: at most ' + room + ' mm, or a wider leg.');
    const sink = (g.screwHead - g.screwDiameter) / 2,
      thick = footThick(g);
    if (sink > thick) throw Error('The foot is ' + thick + ' mm thick: a countersunk head of ' + g.screwHead + ' mm on a ' + g.screwDiameter + ' mm hole needs ' + sink + ' mm. Make the base plate thicker, or the head smaller.');
  }
  if (!isRailingStyle(g.railingStyle)) throw Error('Choose a style of railing from the list.');
  if (typeof g.sign !== 'boolean') throw Error('Choose whether the half gantry has a box sign.');
  if (g.sign && g.type !== 'half') throw Error('A box sign is for a half gantry.');
  if (g.sign && g.boardHeight < LEAST) throw Error('A box sign is at least ' + LEAST + ' mm high: set the board height.');
  g.text = checkText(g.text, 'The gantry text');
  if (typeof g.textCut !== 'boolean') throw Error('Choose raised or cut letters for the gantry.');
  // Text goes on the board of a beam or the faces of a box sign: with no board
  // (or as a footbridge) it is kept, for when the board comes back, but left off.
  if (hasText(g)) {
    const { wide, high } = textRoom(g);
    if (fitHeight(g.text, wide, high) < LETTERING.height[0]) throw Error('The board is too small for “' + g.text + '”: make it higher, the span longer, or the text shorter.');
  }
  if (g.type === 'start' && g.lights * 8 > g.span) throw Error('There is no room for ' + g.lights + ' start lights on a beam of ' + g.span + ' mm: at most ' + Math.floor(g.span / 8) + '.');
  // A lattice or timber gantry carries its lights on the board, which is shorter than the span.
  if (g.type === 'start' && g.members !== 'solid' && g.board) {
    const w = boardWidth(g);
    if (g.lights * 8 > w) throw Error('There is no room for ' + g.lights + ' start lights on a board of ' + Math.round(w) + ' mm: at most ' + Math.floor(w / 8) + ', or a longer span.');
  }
  return g;
}

/** Whether the gantry's text is lettered: on the board of a beam. */
export const hasText = (g: Gantry) => {
  if (!g.text || g.type === 'bridge') return false;
  if (!g.sign) return g.board;
  // On a box sign only where it fits: a sign too small for it stays plain.
  const { wide, high } = textRoom(g);
  return wide > 0 && high > 0 && fitHeight(g.text, wide, high) >= LETTERING.height[0];
};
/**
 * Where the text goes on the board: how wide and high it may be, and its
 * middle above the bottom of the board. A lattice or timber board carries the
 * start lights across its middle: then the text goes above them.
 */
export function textRoom(g: Gantry) {
  // On each face of a box sign, inside its rim.
  if (g.sign) {
    const { back, panel: [pi], rim: [rw] } = GANTRY.sign;
    return { wide: back + legOf(g) + g.reach - 2 * (pi + rw) - 6, high: g.boardHeight - 2 * (pi + rw) - 5, up: g.boardHeight / 2 };
  }
  const open = openOf(g);
  if (!open) return { wide: (g.type === 'half' ? g.reach : g.span) - 10, high: g.boardHeight - 4, up: g.boardHeight / 2 };
  const w = boardWidth(g),
    h = Math.max(g.boardHeight, open.girder[0] - 4);
  if (g.type === 'start' && g.lights) {
    const from = h / 2 + GANTRY.light[0] + 1.5,
      to = h + crownOf(g, h) * 0.55 - 1.5 - (g.boardShape === 'flat' ? 0 : GANTRY.frame[0]);
    // Under a shaped top the room above the lights is narrower, but higher.
    return { wide: (w - 6) * (crownOf(g, h) ? 0.62 : 1), high: to - from, up: (from + to) / 2 };
  }
  return { wide: w - 6, high: h - 4, up: h / 2 };
}
// Text on a face that looks to the front (negative y), its plane at y, its middle at x, z: raised, or the letters to cut.
const frontText = (wasm: Wasm, own: Own, text: string, height: number, x: number, y: number, z: number, cut: boolean) => own(raisedText(wasm, own, text, height, [0, 0], ...letterDepth(cut)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, x, y, z, 1]));
const lettered = (own: Own, solid: Manifold, letters: Manifold, cut: boolean) => own(cut ? solid.subtract(letters) : solid.add(painted(own, letters, 'trim')));

/** How many steps a footbridge staircase has, and how far it runs out from the track. */
export function stairOf(g: Gantry) {
  const steps = Math.max(2, Math.ceil(g.clearance / GANTRY.rise));
  return { steps, rise: g.clearance / steps, run: steps * GANTRY.tread + GANTRY.landing };
}
/** The size of a gantry on the table: across the track (x) and along it (y). */
export function gantrySize(g: Gantry): Vec2 {
  const L = legOf(g);
  if (g.type === 'bridge') return [2 * stairOf(g).run + g.span, g.deckWidth];
  const foot = footOf(g);
  if (g.type === 'half') return [Math.max(foot, L + g.reach), foot];
  return [2 * L + g.span + (foot - L), foot];
}
/** Where the feet stand on the table, as rectangles [x0, y0, x1, y1]: only they meet the table beside the track. */
export function gantryFeet(g: Gantry): Rect[] {
  const L = legOf(g);
  if (g.type === 'bridge') {
    const { run } = stairOf(g);
    return [[0, 0, run, g.deckWidth], [run + g.span, 0, 2 * run + g.span, g.deckWidth]];
  }
  const f = footOf(g),
    o = (f - L) / 2;
  if (g.type === 'half') return [[0, 0, f, f]];
  return [[0, 0, f, f], [o + L + g.span - o, 0, o + L + g.span - o + f, f]];
}

/** The parts of a gantry, without geometry. */
// any: as validateGantry()
export function gantryLayout(input: any, _plate: PlateSize | null = null): KitLayout<Gantry> {
  const g = validateGantry(input);
  const names = ({
    start: [['leg-1', 'Leg, left', 'frame'], ['leg-2', 'Leg, right', 'frame'], ['beam', 'Beam', 'roof']],
    half: [['leg-1', 'Leg', 'frame'], ['beam', 'Beam', 'roof']],
    bridge: [['stair-1', 'Staircase, left', 'wall'], ['stairrail-1', 'Stair railing, left', 'frame'], ['stair-2', 'Staircase, right', 'wall'], ['stairrail-2', 'Stair railing, right', 'frame'], ['deck', 'Walkway', 'floor'], ['rail-front', 'Walkway railing, front', 'frame'], ['rail-back', 'Walkway railing, back', 'frame']],
  } as Record<string, string[][]>)[g.type];
  // A lattice or timber leg: a foot and four flat panels.
  const openLegs = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const which = n === 1 ? '' : i ? 'Right ' : 'Left ',
        leg = n === 1 ? 'Leg' : which + 'leg';
      return [['foot-' + (i + 1), n === 1 ? 'Foot' : which + 'foot', 'frame'], ...[['front', 'front'], ['back', 'back'], ['out', 'outer side'], ['in', 'inner side']].map(([id, name]) => ['leg-' + (i + 1) + '-' + id, leg + ', ' + name, 'frame'])];
    }).flat();
  // A half gantry with a box sign: its leg, the sign on top.
  if (g.sign) return { building: g, parts: [...(g.members === 'solid' ? [['leg-1', 'Leg', 'frame']] : openLegs(1)), ['sign', 'Box sign', 'frame'], ['signface-front', 'Sign face, front', 'wall'], ['signface-back', 'Sign face, back', 'wall']].map(([id, name, role]) => ({ id, name, role })) };
  // A lattice gantry: open legs, a beam of flat lattice panels, and a board.
  if (g.members !== 'solid' && g.type !== 'bridge') {
    const legs = openLegs(g.type === 'half' ? 1 : 2);
    const more = [['beam-front', 'Girder, front', 'roof'], ['beam-back', 'Girder, back', 'roof'], ['beam-top', 'Girder, top', 'roof'], ...(g.board ? [['board', 'Board', 'wall']] : []), ...(hasFloods(g) ? [['floods', 'Floodlights', 'frame']] : [])];
    return { building: g, parts: [...legs, ...more].map(([id, name, role]) => ({ id, name, role })) };
  }
  return { building: g, parts: names.map(([id, name, role]) => ({ id, name, role })) };
}

const box = (Manifold: Wasm['Manifold'], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);

/**
 * The gantry, built. With a plate, a beam or a walkway longer than it is cut
 * into pieces that join with dovetail tabs.
 */
// any: as validateGantry()
export function buildGantry(wasm: Wasm, input: any, plate: PlateSize | null = null): KitPart[] {
  const { Manifold, CrossSection } = wasm;
  const g = validateGantry(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const B = (...a: [number, number, number, number, number, number]) => own(box(Manifold, ...a));
  const minus = (a: Manifold, ...cuts: Manifold[]) => (cuts.length ? own(a.subtract(own(Manifold.union(cuts)))) : a);
  const L = legOf(g),
    [pinW, pinH] = GANTRY.pin,
    pl = GANTRY.play;
  const lattice = g.members !== 'solid',
    LT = openOf(g) ?? GANTRY.lattice;
  const parts: KitPart[] = [];
  try {
    if (g.type === 'bridge') {
      const { steps, rise, run } = stairOf(g);
      const W = g.deckWidth,
        t = GANTRY.deck,
        zTop = g.clearance;
      const { poly, sweep, railing } = kitShapes(wasm, own);
      const H = g.wallHeight,
        tr = GANTRY.tread,
        { slab, post: P, brace, bay } = GANTRY.trestle;
      // A staircase in (x, z), x from its foot towards the track: steps on a
      // slab, and under them a trestle, posts with a brace between each two.
      const slope = rise / tr,
        drop = slab * Math.hypot(1, slope),
        zl = zTop - slab,
        sPost = run - P,
        meet = Math.min((zl + drop) / slope, sPost);
      const outline: Vec2[] = [[0, 0], [run, 0], [run, zTop], [(steps - 1) * tr, zTop]];
      for (let k = steps - 1; k >= 1; k--) outline.push([k * tr, k * rise], [(k - 1) * tr, k * rise]);
      const line = (a: Vec2, c: Vec2) => {
        const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1,
          n = [(-(c[1] - a[1]) / l) * (brace / 2), ((c[0] - a[0]) / l) * (brace / 2)];
        return poly([[a[0] - n[0], a[1] - n[1]], [c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]);
      };
      const under = (x: number) => Math.min(slope * x - drop, zl);
      const foot = drop / slope;
      let side = poly(outline);
      if (sPost - foot > 12 && zl > 12) {
        const bays = Math.max(1, Math.round((sPost - foot) / bay)),
          at = (k: number) => foot + ((sPost - foot) * k) / bays;
        const kept: CrossSection[] = [];
        for (let k = 1; k <= bays; k++) {
          if (k < bays) kept.push(poly([[at(k) - brace / 2, 0], [at(k) + brace / 2, 0], [at(k) + brace / 2, zTop], [at(k) - brace / 2, zTop]]));
          if (k > 1) kept.push(line([at(k - 1), 0], [at(k), under(at(k))]), line([at(k - 1), under(at(k - 1))], [at(k), 0]));
        }
        const open = poly([[foot, 0], [meet, zl], [sPost, zl], [sPost, 0]]);
        // A foot along the table, so the posts stand on one line.
        const sole = poly([[0, 0], [run, 0], [run, brace], [0, brace]]);
        side = own(side.subtract(own(open.subtract(own(CrossSection.union([...kept, sole]))))));
      }
      // Its railings: over the noses of the steps, then level to where the walkway's begin.
      const end = run - GANTRY.landing - 0.1;
      const string = poly([[0, 0], [foot, 0], [meet, zl], [end, zl], [end, zTop + H], [(steps - 1) * tr, zTop + H], [0, rise + H]]);
      const openings = railingOpenings(wasm, own, g.railingStyle, [[0, rise], [(steps - 1) * tr, zTop], [end, zTop]], { height: H, band: 2, post: t });
      const rail = openings ? own(string.subtract(openings)) : string;
      // The back railing is one with the staircase, which prints lying on it; the front one is glued on.
      const across = (cs: CrossSection, y0: number, y1: number) => sweep(cs, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y0, y1);
      const body = own(Manifold.union([across(side, t, W), across(rail, W - t, W)])),
        front = across(rail, 0, t);
      const total = 2 * run + g.span;
      const mirrored = (m: Manifold) => own(own(m.mirror([1, 0, 0])).translate([total, 0, 0]));
      for (const [k, name, dx] of [[1, 'left', -15], [2, 'right', 15]] as const) {
        parts.push({ id: 'stair-' + k, name: 'Staircase, ' + name, role: 'wall', solid: k === 1 ? body : mirrored(body), lie: [-90, 0, 0], apart: [dx, 0, 0] });
        parts.push({ id: 'stairrail-' + k, name: 'Stair railing, ' + name, role: 'frame', solid: k === 1 ? front : mirrored(front), outward: [0, -1, 0], apart: [dx, -12, 0] });
      }
      // The walkway: a floor of planks from landing to landing, a railing along each side in its pockets.
      const x0 = run - GANTRY.landing,
        x1 = run + g.span + GANTRY.landing;
      const cuts: Manifold[] = [];
      const [pw, gw, gd] = GANTRY.plank,
        deep = Math.min(gd, t / 4);
      for (let x = x0 + pw; x < x1 - pw / 2; x += pw) cuts.push(B(x - gw / 2, t + 0.4, zTop + t - deep, x + gw / 2, W - t - 0.4, zTop + t + 1));
      const spec: RailingSpec = { band: 4, thick: t, height: H, post: t, tab: Math.min(1.2, t / 2), style: g.railingStyle };
      const room = plate ? Math.max(plate.width, plate.depth) - 2 * (plate.margin ?? 0) - 4 : Infinity,
        n = Math.max(1, Math.ceil((x1 - x0) / room - 1e-9));
      const rails: KitPart[] = [];
      for (const [id, name, y, inward] of [['rail-front', 'Walkway railing, front', 0, 1], ['rail-back', 'Walkway railing, back', W, -1]] as const)
        for (let k = 0; k < n; k++) {
          const a = x0 + ((x1 - x0) * k) / n + (k ? 0.1 : 0),
            c = x0 + ((x1 - x0) * (k + 1)) / n - (k < n - 1 ? 0.1 : 0);
          const { panel, pockets } = railing({ from: [a, y], dir: [1, 0], len: c - a, inward: [0, inward], z: zTop + t, inset: 0, spec });
          cuts.push(...pockets);
          rails.push({ id: n > 1 ? id + '-' + (k + 1) : id, name: n > 1 ? name + ' ' + (k + 1) + ' of ' + n : name, role: 'frame', solid: panel, outward: [0, -inward, 0], apart: [(k - (n - 1) / 2) * 6, -inward * 12, 28] });
        }
      parts.push(...cutLong({ id: 'deck', name: 'Walkway', role: 'floor', solid: minus(B(x0, 0, zTop, x1, W, zTop + t), ...cuts), lie: [0, 0, 0], apart: [0, 0, 20] }, [x0, x1], 'xy'), ...rails);
    } else if (lattice) {
      // Like a steel truss, as the kits are: each leg a box of four flat
      // lattice panels glued together on its foot, up to the top of the beam;
      // the beam two flat girders between the legs, in the legs' own front
      // and back faces, and a flat top over the girders and the legs; a board
      // for a sign on the front, the start lights in it. Every panel is made
      // as the top is: a chord along each edge, a bar across between panels
      // no longer than the pitch, an X in each. Nothing overlaps another.
      // Every panel and the board print flat, the foot on its bottom.
      const { sweep, poly } = kitShapes(wasm, own);
      const half = g.type === 'half';
      const f = footOf(g),
        ft = footThick(g);
      const o = (f - L) / 2;
      const { post: P, bar, girder: [bh, gt], pitch } = LT;
      const legX = half ? [o] : [o, o + L + g.span];
      const zBeam = g.clearance,
        zTop = g.sign ? zBeam : zBeam + bh;
      const rect = (u0: number, v0: number, u1: number, v1: number) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
      const line = (a: readonly number[], c: readonly number[]) => {
        const d = [c[0] - a[0], c[1] - a[1]],
          l = Math.hypot(...d),
          n = [(-d[1] / l) * (bar / 2), (d[0] / l) * (bar / 2)];
        return poly([[a[0] - n[0], a[1] - n[1]], [c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]);
      };
      // An X between u0 and u1, v0 and v1, a little into what is round it so it is one with it.
      const cross = (u0: number, v0: number, u1: number, v1: number) => own(own(CrossSection.union([line([u0, v0], [u1, v1]), line([u0, v1], [u1, v0])])).intersect(rect(u0 - 0.3, v0 - 0.3, u1 + 0.3, v1 + 0.3)));
      // Where a part from u0 to u1 is cut to fit the plate.
      const cutsAlong = (u0: number, u1: number) => {
        if (!plate) return [];
        const room = Math.max(plate.width, plate.depth) - 2 * (plate.margin ?? 0) - JOINT.length;
        const pieces = Math.ceil((u1 - u0) / room - 1e-9);
        return Array.from({ length: Math.max(0, pieces - 1) }, (_, k) => u0 + ((k + 1) * (u1 - u0)) / pieces);
      };
      // Posts along a lattice from u0 to u1: those given, and where it is cut
      // to fit the plate a joint ('joint': solid there, for dovetail tabs) or
      // a bar each side of the cut ('butt': each piece ending in its own bar,
      // as truss sections meet), and more between, no further apart than
      // the pitch.
      const postsAlong = (u0: number, u1: number, given: number[], cut: 'joint' | 'butt' = 'joint') => {
        const posts = [...given];
        const solidAt: Vec2[] = [];
        for (const c of cutsAlong(u0, u1)) {
          if (cut === 'butt') posts.push(c - P, c);
          else {
            posts.push(c - JOINT.length - P, c + JOINT.length);
            solidAt.push([c - JOINT.length - P, c + JOINT.length + P]);
          }
        }
        const sorted = [...new Set(posts.map((u) => Math.round(u * 100) / 100))].sort((a, c) => a - c);
        const all: number[] = [];
        for (let k = 0; k < sorted.length; k++) {
          all.push(sorted[k]);
          const next = sorted[k + 1];
          if (next === undefined) break;
          const extra = Math.max(0, Math.ceil((next - sorted[k] - P) / pitch) - 1);
          for (let j = 1; j <= extra; j++) all.push(sorted[k] + (j * (next - sorted[k])) / (extra + 1));
        }
        return { all, solidAt };
      };
      // A lattice from u0 to u1 along, v0 to v1 across: a chord along each
      // edge, a bar at each post from u0 to u1 (one outside only sets where
      // a panel ends), an X in each panel.
      const lattice2d = (u0: number, u1: number, v0: number, v1: number, { all, solidAt }: { all: number[]; solidAt: Vec2[] }) => {
        const web = [rect(u0, v0, u1, v0 + P), rect(u0, v1 - P, u1, v1)];
        for (const u of all) if (u > u0 - 0.01 && u + P < u1 + 0.01) web.push(rect(u, v0, u + P, v1));
        for (const [a, c] of solidAt) web.push(rect(a, v0, c, v1));
        for (let k = 0; k + 1 < all.length; k++) {
          const a = all[k] + P,
            c = all[k + 1];
          if (g.lattice === 'classic' && c - a > 2 * bar && v1 - v0 - 2 * P > 2 * bar) web.push(cross(a, v0 + P, c, v1 - P));
        }
        return own(own(CrossSection.union(web)).intersect(rect(u0, v0, u1, v1)));
      };
      // The braces of a lattice2d in the newer styles, with a plate at each
      // joint: thinner than the panel, in its inner face. `up`: the way up
      // the panel, along it (a leg) or across it (a girder).
      const braces2d = (u0: number, u1: number, v0: number, v1: number, { all, solidAt }: { all: number[]; solidAt: Vec2[] }, up: 'along' | 'across') => {
        if (g.lattice === 'classic') return null;
        const B2 = GANTRY.brace,
          web: CrossSection[] = [];
        const lo = v0 + P / 2,
          hi = v1 - P / 2;
        let n = 0;
        for (let k = 0; k + 1 < all.length; k++) {
          const a = all[k] + P / 2,
            c = all[k + 1] + P / 2;
          if (c - a < P + 2 * bar || hi - lo < P + 2 * bar || solidAt.some(([p, q]) => a > p && c < q)) continue;
          const cell: [Vec2, Vec2, Vec2, Vec2] = up === 'across' ? [[a, lo], [c, lo], [c, hi], [a, hi]] : [[a, lo], [a, hi], [c, hi], [c, lo]];
          if (g.lattice === 'arch') {
            // Brackets under the top of the cell: drawn upright, then laid along the leg.
            const W = up === 'across' ? c - a : hi - lo,
              H = up === 'across' ? hi - lo : c - a;
            for (const ring of archBracket([[0, 0], [W, 0], [W, H], [0, H]], bar)) web.push(poly(ring.map(([x, z]): Vec2 => (up === 'across' ? [a + x, lo + z] : [a + z, lo + x]))));
            continue;
          }
          for (const [p, q] of braceLines(g.lattice, cell, n)) {
            web.push(poly(barRing(p, q, bar * B2.wide)));
            for (const e of [p, q]) web.push(poly(Array.from({ length: 8 }, (_, i): Vec2 => [e[0] + (B2.plate / 2) * Math.cos(((i + 0.5) * Math.PI) / 4), e[1] + (B2.plate / 2) * Math.sin(((i + 0.5) * Math.PI) / 4)])));
          }
          n++;
        }
        return web.length ? own(own(CrossSection.union(web)).intersect(rect(u0, v0, u1, v1))) : null;
      };
      // Legs: a foot, and on it four panels up to the top of the beam (to the
      // top, under a box sign), as thick as the girders. Up each, a bar at
      // its foot, one at the bottom of the beam level with the girders' bottom
      // chord, one at its top, and between them bars no further apart than
      // the pitch. The front and the back are as wide as the leg, in the
      // girders' faces; the sides fit between them, the front's and the
      // back's chords their corners. A panel longer than the plate is cut,
      // its pieces joined by dovetail tabs, as the beam's are.
      const ups = postsAlong(ft, zTop, [ft, ...(g.sign ? [] : [zBeam]), zTop - P]);
      const wide = lattice2d(ft, zTop, 0, L, ups);
      const narrowIn = own(lattice2d(ft, zTop, gt - P, L - gt + P, ups).intersect(rect(ft, gt, zTop, L - gt)));
      // In the newer styles a side has an upright of its own along each edge: its braces need not meet there.
      const narrow = g.lattice === 'classic' ? narrowIn : own(CrossSection.union([narrowIn, rect(ft, gt, zTop, gt + bar * 0.75), rect(ft, L - gt - bar * 0.75, zTop, L - gt)]));
      const wideBraces = braces2d(ft, zTop, 0, L, ups, 'along'),
        narrowRaw = braces2d(ft, zTop, gt - P, L - gt + P, ups, 'along'),
        narrowBraces = narrowRaw && own(narrowRaw.intersect(rect(ft, gt, zTop, L - gt)));
      const thin = gt * GANTRY.brace.deep;
      legX.forEach((x, i) => {
        const which = half ? '' : i ? 'Right ' : 'Left ';
        const leg = half ? 'Leg' : which + 'leg';
        // The foot: its plate, a low ridge just inside the panels so they
        // stand square on it, and a countersunk hole in its middle if it is
        // to be screwed down, the head flush with its top.
        const [rw, rh] = [RIDGE[0], Math.min(RIDGE[1], Math.max(1, ft))];
        const r0 = [x + gt + pl, o + gt + pl],
          r1 = [x + L - gt - pl, o + L - gt - pl];
        let foot = minus(own(Manifold.union([B(x - o, 0, 0, x - o + f, f, ft), B(r0[0], r0[1], ft - 0.01, r1[0], r1[1], ft + rh)])), B(r0[0] + rw, r0[1] + rw, ft, r1[0] - rw, r1[1] - rw, ft + rh + 1));
        if (g.footScrew) {
          const r = g.screwDiameter / 2,
            R = g.screwHead / 2,
            sink = R - r;
          const hole = own(own(Manifold.cylinder(ft + 2, r, r, 48)).translate([x + L / 2, o + L / 2, -1]));
          const head = own(own(Manifold.cylinder(sink + 0.5, r, R + 0.5, 48)).translate([x + L / 2, o + L / 2, ft - sink]));
          foot = minus(foot, hole, head);
        }
        parts.push({ id: 'foot-' + (i + 1), name: half ? 'Foot' : which + 'foot', role: 'frame', solid: foot, lie: [0, 0, 0], apart: [i ? 12 : -12, 0, -10] });
        const outAt = i ? x + L - gt : x,
          inAt = i ? x : x + L - gt,
          outDir = i ? 1 : -1;
        // Each panel made lying along x (up the leg) and across y, as thick
        // as the girders in z, cut there if it must be, then stood in place:
        // up the leg to z, across it to x (front, back) or y (sides), its
        // thickness to y or x. Each matrix turns it without mirroring it.
        // Its braces lie in the face that looks into the leg.
        const lying = (cs: CrossSection, z0: number, z1: number) => sweep(cs, [1, 0, 0], [0, 1, 0], [0, 0, 0], [0, 0, 1], z0, z1);
        const flat = (cs: CrossSection, light: CrossSection | null, inside: 'low' | 'high') => {
          const heavy = lying(cs, 0, gt);
          return light ? own(heavy.add(inside === 'low' ? lying(light, 0, thin) : lying(light, gt - thin, gt))) : heavy;
        };
        const panels: [string, string, CrossSection, number[], Vec3][] = [
          ['front', 'front', wide, [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, x, o, 0, 1], [0, -1, 0]],
          ['back', 'back', wide, [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, x, o + L - gt, 0, 1], [0, 1, 0]],
          ['out', 'outer side', narrow, [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, outAt + gt, o, 0, 1], [outDir, 0, 0]],
          ['in', 'inner side', narrow, [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, inAt + gt, o, 0, 1], [-outDir, 0, 0]],
        ];
        for (const [id, name, cs, stand, out] of panels) {
          const light = cs === wide ? wideBraces : narrowBraces;
          // The way its thickness runs, against the way it faces.
          const inside = stand[8] * out[0] + stand[9] * out[1] > 0 ? 'low' : 'high';
          const lain: KitPart = { id: 'leg-' + (i + 1) + '-' + id, name: leg + ', ' + name, role: 'frame', solid: flat(cs, light, inside), outward: out, apart: [(i ? 12 : -12) + out[0] * 6, out[1] * 6, 0] };
          for (const piece of cutLong(lain, [ft, zTop], 'xy')) parts.push({ ...piece, solid: own(piece.solid.transform(stand as Parameters<Manifold['transform']>[0])), apart: lain.apart });
        }
      });
      if (!g.sign) {
      // The girders: in the legs' front and back faces, from the inner corner
      // posts of one leg to the other's (or out over the road from a half
      // gantry's leg, a post at its end): the posts of the legs are theirs.
      const gx0 = o + L,
        gx1 = half ? o + L + g.reach : o + L + g.span;
      const along = postsAlong(gx0, gx1, [gx0 - P, half ? gx1 - P : gx1]);
      const girder = lattice2d(gx0, gx1, zBeam, zTop, along),
        girderBraces = braces2d(gx0, gx1, zBeam, zTop, along, 'across');
      for (const [id, name, y0, out] of [['beam-front', 'Girder, front', o, [0, -1, 0]], ['beam-back', 'Girder, back', o + L - gt, [0, 1, 0]]] as [string, string, number, Vec3][]) {
        let solid = sweep(girder, [1, 0, 0], [0, 0, 1], [0, y0, 0], [0, 1, 0], 0, gt);
        if (girderBraces) solid = own(solid.add(sweep(girderBraces, [1, 0, 0], [0, 0, 1], [0, y0, 0], [0, 1, 0], ...((out[1] < 0 ? [gt - thin, gt] : [0, thin]) as [number, number]))));
        parts.push(...cutLong({ id, name, role: 'roof', solid, outward: out, apart: [0, out[1] * 8, 20] }, [gx0, gx1], 'xz'));
      }
      // The top: a flat lattice from the outside of one leg to the outside of
      // the other (or to the end of a half gantry's beam), over the legs and
      // the girders, closing the beam like a roof: a bar over each of the
      // legs' posts, and over the road the girders' panels.
      const tx0 = o,
        tx1 = half ? gx1 : o + 2 * L + g.span;
      const overLegs = legX.flatMap((x) => [x, x + L - P]);
      // Cut to fit the plate, its pieces butt together, each ending in a bar
      // across, a double bar where they meet as where truss sections are
      // bolted together: no tabs, as it lies glued on the girders, which
      // carry the dovetails.
      const topPosts = postsAlong(tx0, tx1, [...overLegs, ...(half ? [gx1 - P] : [])], 'butt');
      let top = sweep(lattice2d(tx0, tx1, o, o + L, topPosts), [1, 0, 0], [0, 1, 0], [0, 0, zTop], [0, 0, 1], 0, gt);
      const topBraces = braces2d(tx0, tx1, o, o + L, topPosts, 'across');
      if (topBraces) top = own(top.add(sweep(topBraces, [1, 0, 0], [0, 1, 0], [0, 0, zTop], [0, 0, 1], 0, thin)));
      const at = [tx0, ...cutsAlong(tx0, tx1), tx1];
      const tops = at.slice(1).map((c, k): KitPart => {
        const piece = own(own(top.trimByPlane([1, 0, 0], at[k])).trimByPlane([-1, 0, 0], -c));
        return at.length > 2
          ? { id: 'beam-top-' + (k + 1), name: 'Girder, top ' + (k + 1) + ' of ' + (at.length - 1), role: 'roof', solid: piece, lie: [0, 0, 0], apart: [(k - (at.length - 2) / 2) * 6, 0, 30] }
          : { id: 'beam-top', name: 'Girder, top', role: 'roof', solid: top, lie: [0, 0, 0], apart: [0, 0, 30] };
      });
      parts.push(...tops);
      const v0 = zBeam,
        v1 = zTop;
      // The board: on the front of the front girder, in the middle of the span (at the end of a half gantry's reach), the start lights in it.
      if (g.board) {
        const w = boardWidth(g),
          mid = half ? o + L + g.reach - w / 2 - P : o + L + g.span / 2;
        const h = Math.max(g.boardHeight, bh - 4),
          zc = (v0 + v1) / 2,
          y1 = o;
        let board = B(mid - w / 2, y1 - GANTRY.board, zc - h / 2, mid + w / 2, y1, zc + h / 2);
        if (g.boardShape !== 'flat') {
          // Its outline, a shaped top on it, a raised rim all round its face.
          const up = crownOf(g, h),
            z0 = zc - h / 2,
            z1 = zc + h / 2;
          const crown: Vec2[] =
            g.boardShape === 'arch' ? Array.from({ length: 25 }, (_, k): Vec2 => [mid + (w / 2) * Math.cos((k * Math.PI) / 24), z1 + up * Math.sin((k * Math.PI) / 24)])
            : g.boardShape === 'peak' ? [[mid + w / 2, z1], [mid, z1 + up], [mid - w / 2, z1]]
            : g.boardShape === 'step' ? [[mid + w / 2, z1], [mid + w * 0.34, z1], [mid + w * 0.34, z1 + up / 2], [mid + w * 0.2, z1 + up / 2], [mid + w * 0.2, z1 + up], [mid - w * 0.2, z1 + up], [mid - w * 0.2, z1 + up / 2], [mid - w * 0.34, z1 + up / 2], [mid - w * 0.34, z1], [mid - w / 2, z1]]
            : [[mid + w / 2, z1], [mid - w / 2, z1]];
          const outline = poly([[mid - w / 2, z0], [mid + w / 2, z0], ...crown]);
          const [rw, rh] = GANTRY.frame;
          const rim = own(outline.subtract(own(outline.offset(-rw, 'Miter'))));
          board = own(sweep(outline, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y1 - GANTRY.board, y1).add(painted(own, sweep(rim, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y1 - GANTRY.board - rh, y1 - GANTRY.board + 0.01), 'trim')));
        }
        if (g.type === 'start' && g.lights) {
          const [r, depth] = GANTRY.light;
          const lights: Manifold[] = [];
          for (let k = 0; k < g.lights; k++) {
            const x = mid + (k - (g.lights - 1) / 2) * 8;
            lights.push(own(own(Manifold.cylinder(depth + 1, r, r, 24)).rotate([-90, 0, 0]).translate([x, y1 - GANTRY.board - 1, zc])));
          }
          board = minus(board, ...lights);
        }
        // Timber: the board of planks, a groove along its face between each two.
        if (g.members === 'timber') {
          const [pw, gw, gd] = GANTRY.plank;
          const grooves: Manifold[] = [];
          for (let z = zc - h / 2 + pw; z < zc + h / 2 - pw / 2; z += pw) grooves.push(B(mid - w / 2 - 1, y1 - GANTRY.board - 1, z - gw / 2, mid + w / 2 + 1, y1 - GANTRY.board + gd, z + gw / 2));
          // Behind the text the board is smooth: a letter across a groove would print over it.
          if (hasText(g)) {
            const { wide, high, up } = textRoom(g),
              th = fitHeight(g.text, wide, high),
              half = textWidth(g.text, th) / 2 + 1;
            const behind = B(mid - half, y1 - GANTRY.board - 2, zc - h / 2 + up - th / 2 - 1, mid + half, y1 - GANTRY.board + gd + 1, zc - h / 2 + up + th / 2 + 1);
            for (let k = 0; k < grooves.length; k++) grooves[k] = minus(grooves[k], behind);
          }
          board = minus(board, ...grooves);
        }
        if (hasText(g)) {
          const { wide, high, up } = textRoom(g);
          board = lettered(own, board, frontText(wasm, own, g.text, fitHeight(g.text, wide, high), mid, y1 - GANTRY.board, zc - h / 2 + up, g.textCut), g.textCut);
        }
        parts.push({ id: 'board', name: 'Board', role: 'wall', solid: board, outward: [0, -1, 0], apart: [0, -15, 20] });
      }
      // Floodlights along the back of the beam's top: heads on stems on one
      // rail, their backs in one plane, so they print lying on them.
      if (hasFloods(g)) {
        const { head: [hw, hh, hd], stem, rail } = GANTRY.flood;
        const run = floodRun(g),
          gap = run / g.floods,
          mid = half ? o + L + g.reach / 2 : o + L + g.span / 2,
          z0 = zTop + gt,
          y1 = o + L;
        const long = gap * (g.floods - 1) + hw;
        const bits = [B(mid - long / 2, y1 - rail, z0, mid + long / 2, y1, z0 + rail)];
        const lenses: Manifold[] = [];
        for (let k = 0; k < g.floods; k++) {
          const x = mid + (k - (g.floods - 1) / 2) * gap,
            z = z0 + rail + stem;
          bits.push(B(x - rail / 2, y1 - rail, z0, x + rail / 2, y1, z + 0.1), B(x - hw / 2, y1 - hd, z, x + hw / 2, y1, z + hh));
          // A hood over the lamp: it prints standing up from its face.
          bits.push(B(x - hw / 2, y1 - hd - 1.6, z + hh - 1.2, x + hw / 2, y1 - hd + 0.1, z + hh));
          lenses.push(B(x - hw / 2 + 1.2, y1 - hd - 2, z + 1.2, x + hw / 2 - 1.2, y1 - hd + 0.8, z + hh - 1.2));
        }
        parts.push({ id: 'floods', name: 'Floodlights', role: 'frame', solid: minus(own(Manifold.union(bits)), ...lenses), outward: [0, -1, 0], apart: [0, 0, 45] });
      }
      }
    } else {
      const half = g.type === 'half';
      const f = footOf(g),
        ft = half ? GANTRY.foot[1] + 1 : GANTRY.foot[1];
      const o = (f - L) / 2;
      const [bd, bh] = GANTRY.beam;
      const legX = half ? [o] : [o, o + L + g.span];
      const zBeam = g.clearance;
      // The pin on a leg, and its socket under the beam (`play` wider): square at the back, pointed at
      // 45° to the front, because the beam prints on its back, its front up, the socket across it: a
      // square socket's front would print over air.
      const { poly } = kitShapes(wasm, own);
      const house = (cx: number, cy: number, play: number, z0: number, z1: number) => {
        const h = pinW / 2 + play;
        return own(own(poly([[cx - h, cy + h], [cx - h, cy], [cx, cy - h], [cx + h, cy], [cx + h, cy + h]]).extrude(z1 - z0)).translate([0, 0, z0]));
      };
      // Legs: a column on a foot plate, a pin on top that the beam drops onto.
      legX.forEach((x, i) => {
        const leg = own(Manifold.union([B(x - o, 0, 0, x - o + f, f, ft), B(x, o, 0, x + L, o + L, zBeam), house(x + L / 2, o + L / 2, 0, zBeam - 0.01, zBeam + pinH)]));
        parts.push({ id: 'leg-' + (i + 1), name: half ? 'Leg' : i ? 'Leg, right' : 'Leg, left', role: 'frame', solid: leg, lie: [0, 0, 0], apart: [i ? 12 : -12, 0, 0] });
      });
      if (!g.sign) {
      // The beam: over the legs, a socket for each pin underneath, the lights in
      // front, a board on top flush with its back.
      const bx0 = half ? o : o,
        bx1 = half ? o + L + g.reach : o + 2 * L + g.span;
      const by0 = o + L / 2 - bd / 2,
        by1 = by0 + bd;
      let beam = B(bx0, by0, zBeam, bx1, by1, zBeam + bh);
      if (g.board) beam = own(beam.add(B(bx0, by1 - GANTRY.board, zBeam + bh - 0.01, bx1, by1, zBeam + bh + g.boardHeight)));
      // The text on the board, over the middle of the road.
      if (hasText(g)) {
        const { wide, high, up } = textRoom(g);
        beam = lettered(own, beam, frontText(wasm, own, g.text, fitHeight(g.text, wide, high), half ? o + L + g.reach / 2 : o + L + g.span / 2, by1 - GANTRY.board, zBeam + bh + up, g.textCut), g.textCut);
      }
      const sockets = legX.map((x) => house(x + L / 2, o + L / 2, pl, zBeam - 1, zBeam + pinH + 0.2));
      const lights: Manifold[] = [];
      if (g.type === 'start' && g.lights) {
        const [r, depth] = GANTRY.light;
        const mid = (o + L + o + L + g.span) / 2,
          gap = 8;
        for (let k = 0; k < g.lights; k++) {
          const x = mid + (k - (g.lights - 1) / 2) * gap;
          lights.push(own(own(Manifold.cylinder(depth + 1, r, r, 24)).rotate([-90, 0, 0]).translate([x, by0 - 1, zBeam + bh / 2])));
        }
      }
      beam = minus(beam, ...sockets, ...lights);
      // It prints on its back: the board flat on the plate, the lights up.
      parts.push(...cutLong({ id: 'beam', name: 'Beam', role: 'roof', solid: beam, lie: [-90, 0, 0], apart: [0, 0, 20] }, [bx0, bx1], 'xz'));
      }
    }
    // A box sign on top of a half gantry's leg, reaching out over the road
    // and a little past the leg at the back; a panel sunk in each face for
    // the poster, its top edge at 45° so the sign prints standing on its
    // bottom. Over a solid leg, a socket for its pin.
    if (g.sign) {
      const f = footOf(g),
        o = (f - L) / 2;
      const { depth: sd, back, panel: [pi, pdp], rim: [rw, rh] } = GANTRY.sign;
      const x0 = o - back,
        x1 = o + L + g.reach,
        y0 = o + L / 2 - sd / 2,
        y1 = y0 + sd,
        z0 = g.clearance,
        z1 = z0 + g.boardHeight;
      const { poly, sweep } = kitShapes(wasm, own);
      let sign = B(x0, y0, z0, x1, y1, z1);
      // A panel's section in (y, z) on each face: sunk, its top sloping back out at 45°.
      const panels: Manifold[] = [];
      for (const [face, dir] of [[y0, 1], [y1, -1]]) {
        const sec = poly([[face - dir, z0 + pi], [face + dir * pdp, z0 + pi], [face + dir * pdp, z1 - pi - pdp], [face, z1 - pi], [face - dir, z1 - pi]]);
        panels.push(sweep(sec, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0 + pi, x1 - pi));
      }
      sign = minus(sign, ...panels);
      // Over a solid leg, a socket for its pin, its top pointed so the sign prints standing.
      if (g.members === 'solid') {
        const a = o + (L - pinW) / 2 - pl,
          c = o + (L + pinW) / 2 + pl,
          top = z0 + pinH + 0.2;
        sign = minus(sign, sweep(poly([[a, z0 - 1], [c, z0 - 1], [c, top], [(a + c) / 2, top + (c - a) / 2], [a, top]]), [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], a, c));
      }
      // Longer than the plate: cut upright, so the joints print standing too.
      parts.push(...cutLong({ id: 'sign', name: 'Box sign', role: 'frame', solid: sign, lie: [0, 0, 0], apart: [0, 0, 20] }, [x0, x1], 'xy'));
      // Its faces: a flat panel in the hollow of each side, a rim and the text raised on it in the colour of the trim.
      const fx0 = x0 + pi + pl,
        fx1 = x1 - pi - pl,
        fz0 = z0 + pi + pl,
        fz1 = z1 - pi - pdp - pl;
      if (fx1 - fx0 > 4 * rw && fz1 - fz0 > 4 * rw) {
        const cx = (x0 + x1) / 2;
        const ring = minus(B(fx0, y0 - rh, fz0, fx1, y0 + pdp, fz1), B(fx0 + rw, y0 - rh - 1, fz0 + rw, fx1 - rw, y0 + pdp + 1, fz1 - rw));
        const plain = B(fx0 + rw - 0.01, y0, fz0 + rw - 0.01, fx1 - rw + 0.01, y0 + pdp, fz1 - rw + 0.01);
        let face = own(plain.add(painted(own, ring, 'trim')));
        if (hasText(g)) {
          const { wide, high } = textRoom(g),
            letters = frontText(wasm, own, g.text, Math.min(fitHeight(g.text, wide, high), fz1 - fz0 - 2 * rw - 2), cx, y0, (fz0 + fz1) / 2, g.textCut);
          face = g.textCut ? own(face.subtract(letters)) : own(face.add(painted(own, letters, 'trim')));
        }
        // The back one is the front one turned round.
        const back = own(own(own(face.translate([-cx, -(y0 + y1) / 2, 0])).rotate([0, 0, 180])).translate([cx, (y0 + y1) / 2, 0]));
        for (const [id, name, solid, out] of [['signface-front', 'Sign face, front', face, -1], ['signface-back', 'Sign face, back', back, 1]] as const) parts.push(...cutLong({ id, name, role: 'wall', solid, outward: [0, out, 0], apart: [0, out * 12, 20] }, [fx0, fx1], 'xz'));
      }
    }
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const s of temp) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }

  // A part longer than the plate, cut across its length (x) into pieces
  // joined by dovetail tabs drawn in the plane it prints in: xy for a
  // walkway standing up, xz for a beam on its back.
  function cutLong(part: KitPart, [x0, x1]: readonly number[], plane: 'xy' | 'xz'): KitPart[] {
    if (!plate) return [part];
    const room = Math.max(plate.width, plate.depth) - 2 * (plate.margin ?? 0) - JOINT.length;
    const n = Math.ceil((x1 - x0) / room - 1e-9);
    if (n < 2) return [part];
    const { min, max } = part.solid.boundingBox();
    const [v0, v1] = plane === 'xy' ? [min[1], max[1]] : [min[2], max[2]];
    const far = 1e4;
    const cuts = Array.from({ length: n - 1 }, (_, i) => x0 + ((i + 1) * (x1 - x0)) / n);
    const lefts = cuts.map((at) => own(new CrossSection(seamRegion(at, [v0, v1], tabPlaces([v0, v1])), 'NonZero')));
    const regions = [...lefts, own(new CrossSection([[[-far, v0 - far], [far, v0 - far], [far, v1 + far], [-far, v1 + far]]], 'NonZero'))].map((region, k) =>
      k ? own(region.subtract(own(lefts[k - 1].offset(JOINT.play, 'Miter', 2)))) : region,
    );
    // A prism through the part for each region: extruded across the plane, turned into place.
    const depth = plane === 'xy' ? [min[2] - 2, max[2] + 2] : [min[1] - 2, max[1] + 2];
    return regions.map((region, k): KitPart => {
      let prism = own(own(region.extrude(depth[1] - depth[0])).translate([0, 0, depth[0]]));
      // Into the plane: xy as it is; xz with v up and the extrusion along y.
      if (plane === 'xz') prism = own(prism.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1]));
      const solid = own(part.solid.intersect(prism));
      return { ...part, id: part.id + '-' + (k + 1), name: part.name + ' ' + (k + 1) + ' of ' + regions.length, solid, apart: [part.apart[0] + (k - (regions.length - 1) / 2) * 6, part.apart[1], part.apart[2]] };
    });
  }
}
