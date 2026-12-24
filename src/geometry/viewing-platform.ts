// A viewing platform: a planked deck on steel frames, X-braced between
// their legs, a railing all round, a staircase up one end or both and a board for a
// sign along the front. The four frames print flat and stand on the table,
// their tabs up into pockets under the deck, which holds them square; the
// deck prints the right way up, its planks on top; the railings print flat
// and push into pockets along its edges; the staircase prints on its side.
// x along the front, y from the front (the track at negative y) to the
// back, z up.

import { braceLights, isRailingStyle, railingOpenings, type RailingStyle } from './railing-panel.ts';
import { kitShapes, type RailingSpec } from './kit-shapes.ts';
import { bendPlace, checkCurve, curveLength, facetCount, facets, type BendCurve } from './facets.ts';
import type { KitPart } from './building.ts';
import type { KitLayout, KitPartInfo, Rect } from './container-crane.ts';
import type { Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import { detailScale, kindThickness, LEAST, thicknessOf, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** A viewing platform's settings, checked. */
export interface Platform {
  kind: 'platform';
  width: number;
  depth: number;
  height: number;
  stair: 'left' | 'right' | 'both' | 'none';
  stairWidth: number;
  railing: boolean;
  railingHeight: number;
  railingStyle: RailingStyle;
  board: boolean;
  boardHeight: number;
  planks: boolean;
  /** Round a bend: platforms side by side, set at an angle to each other; the width follows, along the front. */
  curve: BendCurve | null;
}

export const PLATFORM_DEFAULTS = Object.freeze({
  kind: 'platform',
  width: 150,
  depth: 110,
  height: 65, // the top of the deck above the table
  stair: 'left', // 'left', 'right', 'both' or 'none'
  stairWidth: 30,
  railing: true,
  railingHeight: 26,
  railingStyle: 'bars', // one of RAILING_STYLES
  board: true, // a board for a sign along the front, under the deck
  boardHeight: 18,
  planks: true,
  curve: null, // { radius: at the front, angle: degrees, facing: 'in' | 'out' }
});
/** A platform round a bend is at most this long along its front, at 1:32; a section of it at most so wide, and turning so much from the next. */
export const BENT_PLATFORM = 1000;
const BENT = { section: 150, turn: 15 } as const;
export const PLATFORM_LIMITS = limitsAt({
  width: [LEAST, 190],
  depth: [LEAST, 190],
  height: [LEAST, 120],
  stairWidth: [LEAST, 50],
  railingHeight: [LEAST, 40],
  boardHeight: [LEAST, 40],
});
export const PLATFORM = thicknessTable({
  deck: 5,
  frame: 4, // a frame: thick
  member: 6, // its legs and chords: wide
  brace: 4, // its braces: wide
  bay: 55, // a bay between two legs, at most
  inset: 5, // the frames stand in from the edge of the deck
  tab: [8, 2.5], // on top of a frame: long, high
  play: 0.15,
  plank: [8, 0.6], // planks: wide, the groove between them deep
  rise: 7, // a step at most this high
  tread: 9,
  landing: 24, // the top of the staircase, beside the deck
  slab: 6, // under the steps
  post: 6, // the post under the landing
  parapet: [3, 20], // the staircase's outer wall: thick, above the steps
  board: 5, // the board: thick, flush with the front of the deck
  rail: { thick: 3, band: 2.5, post: 3, tab: 2, inset: 1 },
}, { deck: 'floor', frame: { role: 'post', scale: 4 / 6 }, post: 'post', parapet: ['wall', 0], board: 'sign' }, { plank: (k) => Object.freeze([8, thicknessOf('floor') == null ? 0.6 : Math.min(0.6, k.deck / 3)]) });
kindThickness('platform', { floor: 5, post: 6, wall: 3, sign: 5 });
const LABELS = {
  width: 'Width',
  depth: 'Depth',
  height: 'Deck height',
  stairWidth: 'Staircase width',
  railingHeight: 'Railing height',
  boardHeight: 'Board height',
};

/** The viewing platform as kept: known settings only, each checked. */
// any: saved project data, checked here
export function validatePlatform(input: any): Platform {
  const p = { ...PLATFORM_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(p)) if (!Object.hasOwn(PLATFORM_DEFAULTS, key)) throw Error('The viewing platform has an unknown setting: ' + key + '.');
  p.curve = checkCurve(p.curve, 'viewing platform');
  if (p.curve) {
    p.width = curveLength(p.curve);
    const most = Math.round(BENT_PLATFORM * detailScale());
    if (p.width > most) throw Error('Along this curve the platform is ' + Math.round(p.width) + ' mm long; it can be ' + most + ' mm at most. Change the radius or the angle.');
    const F = Number.isFinite(p.depth) && platformFacets(p);
    if (F && (F.reach + F.side * p.depth < 20 || F.least(0, p.depth) < 30 * detailScale())) throw Error('This bend is too tight for a platform ' + p.depth + ' mm deep: give it a larger radius, or make it less deep.');
  }
  for (const [key, [min, max]] of Object.entries(PLATFORM_LIMITS))
    if (!(p.curve && key === 'width') && (!Number.isFinite(p[key]) || p[key] < min || p[key] > max)) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + ' mm.');
  if (!['left', 'right', 'both', 'none'].includes(p.stair)) throw Error('Put a staircase at the left, at the right or at both ends, or leave it out.');
  if (!isRailingStyle(p.railingStyle)) throw Error('Choose a style of railing from the list.');
  for (const key of ['railing', 'board', 'planks'] as const) if (typeof p[key] !== 'boolean') throw Error('Choose whether the platform has ' + { railing: 'a railing', board: 'a board', planks: 'planks' }[key] + '.');
  const room = p.height - PLATFORM.deck - 2 * PLATFORM.member;
  if (p.board && p.boardHeight > room) throw Error('The board is too high for the frames under the deck: at most ' + room + ' mm.');
  return p;
}

/** The sections of a platform round a bend: the middle of its front at the origin, facing negative y. */
export const platformFacets = (p: Pick<Platform, 'depth' | 'curve'>) => {
  const c = p.curve!;
  return facets(c, facetCount(c, BENT.section * detailScale(), p.depth, BENT.turn), bendPlace(c));
};
/** Its outline round a bend, the staircases beside it. */
export function platformOutline(p: Platform): Ring {
  const y0 = p.depth - platformStair(p).run,
    stair = (end: string): Vec3 | null => (stairEnds(p).includes(end) ? [p.stairWidth, y0, p.depth] : null);
  return platformFacets(p).outline(0, p.depth, stair('left'), stair('right'));
}

/** The staircase: how many steps, how high each, and where it starts in front of the back of the deck. */
export function platformStair(p: Platform) {
  const steps = Math.max(2, Math.ceil(p.height / PLATFORM.rise));
  return { steps, rise: p.height / steps, run: (steps - 1) * PLATFORM.tread + PLATFORM.landing };
}

/** The ends with a staircase: 'left', 'right', both or none. */
export function stairEnds(p: Platform): string[] {
  return { left: ['left'], right: ['right'], both: ['left', 'right'], none: [] }[p.stair];
}

/** The platform on the table, from its own origin: [x0, y0, x1, y1], the staircases beside it. */
export function platformFootprint(p: Platform): Rect {
  const { run } = platformStair(p);
  const ends = stairEnds(p);
  const at = (end: string) => (ends.includes(end) ? p.stairWidth : 0);
  return [-at('left'), ends.length ? Math.min(0, p.depth - run) : 0, p.width + at('right'), p.depth];
}

const FRAMES: [string, string][] = [
  ['frame-front', 'Frame, front'],
  ['frame-back', 'Frame, back'],
  ['frame-left', 'Frame, left'],
  ['frame-right', 'Frame, right'],
];
const RAILS: [string, string][] = [
  ['rail-front', 'Railing, front'],
  ['rail-back', 'Railing, back'],
  ['rail-left', 'Railing, left'],
  ['rail-right', 'Railing, right'],
];

/** The parts of a viewing platform, without geometry. */
// any: saved project data, checked by validatePlatform()
export function platformLayout(input: any): KitLayout<Platform> {
  const p = validatePlatform(input);
  if (p.curve) {
    const { n } = platformFacets(p);
    const each = [['deck', 'Deck', 'floor'], ...FRAMES.map(([id, name]) => [id, name, 'frame']), ...(p.railing ? RAILS.slice(0, 2).map(([id, name]) => [id, name, 'frame']) : []), ...(p.board ? [['board', 'Board', 'wall']] : [])];
    const parts: KitPartInfo[] = Array.from({ length: n }, (_, k) => each.map(([id, name, role]) => ({ id: id + '-' + (k + 1), name: name + ' ' + (k + 1), role }))).flat();
    if (p.railing) parts.push(...RAILS.slice(2).map(([id, name]) => ({ id, name, role: 'frame' })));
    for (const end of stairEnds(p)) parts.push({ id: 'stair-' + end, name: 'Staircase, ' + end, role: 'wall' });
    return { building: p, parts };
  }
  const parts: KitPartInfo[] = [{ id: 'deck', name: 'Deck', role: 'floor' }, ...FRAMES.map(([id, name]) => ({ id, name, role: 'frame' }))];
  for (const end of stairEnds(p)) parts.push({ id: 'stair-' + end, name: 'Staircase, ' + end, role: 'wall' });
  if (p.railing) parts.push(...RAILS.map(([id, name]) => ({ id, name, role: 'frame' })));
  if (p.board) parts.push({ id: 'board', name: 'Board', role: 'wall' });
  return { building: p, parts };
}

/**
 * A staircase, at the left: steps on a slab, a post under the landing, a
 * wall on its outer side. Profile in (y, z), swept across its width.
 */
function stairFlight(wasm: Wasm, own: Own, p: Platform): Manifold {
  const { poly, sweep } = kitShapes(wasm, own);
  const union = (list: Manifold[]) => own(wasm.Manifold.union(list));
  const D = p.depth,
    H = p.height;
  const { steps, rise, run } = platformStair(p);
  const t = PLATFORM.tread,
    y0 = D - run,
    S = p.stairWidth;
  // Down the steps from the landing: each riser, then its tread.
  const outline: Vec2[] = [[D, H], [y0 + (steps - 1) * t, H]];
  for (let k = steps - 1; k >= 1; k--) outline.push([y0 + k * t, k * rise], [y0 + (k - 1) * t, k * rise]);
  // Under the steps a slab, as thick as PLATFORM.slab square to them,
  // up to the underside of the landing; a post under the landing's end.
  const slope = rise / t,
    drop = PLATFORM.slab * Math.hypot(1, slope);
  const zLanding = H - PLATFORM.slab,
    yPost = D - PLATFORM.post;
  const foot = y0 + drop / slope,
    meet = Math.min(y0 + (zLanding + drop) / slope, yPost);
  outline.push([y0, 0], [foot, 0], [meet, zLanding], [yPost, zLanding], [yPost, 0], [D, 0]);
  const profile = poly(outline);
  const [pt, ph] = PLATFORM.parapet;
  const wall = poly([[y0, 0], [D, 0], [D, H + ph], [y0 + (steps - 1) * t, H + ph], [y0, rise + ph]]);
  // Its outer side: a railing along the steps and the landing, and open under them, a stringer and a post left standing.
  const railed = railingOpenings(wasm, own, p.railing ? p.railingStyle : 'bars', [[y0, rise], [y0 + (steps - 1) * t, H], [D, H]], { height: ph, band: 2, post: PLATFORM.rail.post });
  let outer = railed ? own(wall.subtract(railed)) : wall;
  const under = own(poly([[foot, 0], [meet, zLanding], [yPost, zLanding], [yPost, 0]]).offset(-3, 'Miter'));
  if (under.area() > 40) outer = own(outer.subtract(under));
  let flight = sweep(profile, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -S + pt - 0.01, 0);
  const lights = braceLights(wasm, own, -S + pt + 1, -3, 3, zLanding - 3);
  if (lights) flight = own(flight.subtract(sweep(lights, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], yPost - 1, D + 1)));
  return union([flight, sweep(outer, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -S, -S + pt)]);
}

/** A platform round a bend: one after another its sections, each on four frames of its own; railings and staircases at its two ends. */
function buildBentPlatform(wasm: Wasm, p: Platform): KitPart[] {
  const temp: Deletable[] = [];
  const own: Own = (x) => (temp.push(x), x);
  const { box, sweep, railing, truss } = kitShapes(wasm, own);
  const F = platformFacets(p),
    { n } = F,
    D = p.depth,
    H = p.height,
    under = H - PLATFORM.deck,
    T = PLATFORM.frame,
    I = PLATFORM.inset,
    [tl, th] = PLATFORM.tab,
    play = PLATFORM.play,
    ends = stairEnds(p);
  const made = new Map<string, Omit<KitPart, 'id' | 'name' | 'role'>>();
  let kept: Set<Deletable> = new Set();
  // A frame in its own plane, u along it from `from`, its thickness towards `inward`; and its pockets under the deck.
  const frame = (from: Vec2, dir: Vec3, inward: Vec3, len: number) => {
    const { shape, tabs } = truss(len, under, { member: PLATFORM.member, brace: PLATFORM.brace, bay: PLATFORM.bay, tab: PLATFORM.tab as Vec2 }),
      origin: Vec3 = [from[0], from[1], 0];
    const pocket = (u: number) => sweep([[u - tl / 2 - play, under - 1], [u + tl / 2 + play, under - 1], [u + tl / 2 + play, under + th + 0.2], [u - tl / 2 - play, under + th + 0.2]], dir, [0, 0, 1], origin, inward, -play, T + play);
    return { solid: sweep(shape, dir, [0, 0, 1], origin, inward, 0, T), pockets: tabs.map(pocket), outward: inward.map((v) => -v) as Vec3 };
  };
  try {
    for (let k = 0; k < n; k++) {
      const s = '-' + (k + 1),
        cuts: Manifold[] = [];
      const onSection = (m: Manifold) => F.onSection(own, m, k);
      for (const [id, y, dy] of [['frame-front', I, 1], ['frame-back', D - I, -1]] as const) {
        const half = F.least(y, y + dy * T) / 2 - I,
          f = frame([-half, y], [1, 0, 0], [0, dy, 0], 2 * half);
        made.set(id + s, F.sectionPart(own, { solid: f.solid, outward: f.outward, apart: [0, -15 * dy, 0] }, k));
        cuts.push(...f.pockets.map(onSection));
      }
      // Along its cuts, clear of the front and the back frame, which stand at a slant to them.
      const lean = Math.abs(F.dip(I + T)) + 0.1;
      for (const [id, j, dx] of [['frame-left', k, 1], ['frame-right', k + 1, -1]] as const) {
        const y = I + T + lean,
          f = frame([dx * I, y], [0, 1, 0], [dx, 0, 0], D - 2 * y);
        made.set(id + s, F.jointPart(own, { solid: f.solid, outward: f.outward, apart: [-10 * dx, 0, 0] }, j));
        cuts.push(...f.pockets.map((m) => F.onJoint(own, m, j)));
      }
      const M = F.beyond(0, D);
      let deck = F.mitred(own, box(-M, 0, under, M, D, H));
      const grooves: Manifold[] = [];
      if (p.planks) {
        const [pw, gd] = PLATFORM.plank;
        for (let y = pw; y < D - 2; y += pw) grooves.push(sweep([[y - gd, H + 0.5], [y, H - gd], [y + gd, H + 0.5]], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -M - 1, M + 1));
      }
      if (p.railing) {
        const R: RailingSpec & { inset: number } = { ...PLATFORM.rail, height: p.railingHeight, style: p.railingStyle },
          reach = R.inset + R.thick,
          side = reach + 0.2 + Math.abs(F.dip(reach + 0.2));
        for (const [id, y, dir, inward] of [['rail-front', 0, 1, 1], ['rail-back', D, -1, -1]] as const) {
          const half = F.least(y, y + inward * reach) / 2 - 0.1,
            { panel, pockets } = railing({ from: [-dir * half, y], dir: [dir, 0], len: 2 * half, inward: [0, inward], z: H, inset: R.inset, spec: R });
          made.set(id + s, F.sectionPart(own, { solid: panel, outward: [0, -inward, 0], apart: [0, -10 * inward, 45] }, k));
          cuts.push(...pockets.map(onSection));
        }
        // An end with a staircase stops short of its landing, leaving the way up open.
        for (const [end, at, j, dx] of [['left', 0, 0, 1], ['right', n - 1, n, -1]] as const) {
          if (k !== at) continue;
          const to = ends.includes(end) ? D - PLATFORM.landing - 1 : D - side,
            { panel, pockets } = railing({ from: [0, dx > 0 ? to : side], dir: [0, -dx], len: to - side, inward: [dx, 0], z: H, inset: R.inset, spec: R });
          made.set('rail-' + end, F.jointPart(own, { solid: panel, outward: [-dx, 0, 0], apart: [-10 * dx, 0, 45] }, j));
          cuts.push(...pockets.map((m) => F.onJoint(own, m, j)));
        }
      }
      if (grooves.length) deck = own(deck.subtract(own(wasm.Manifold.union(grooves))));
      // Laid as the section lies; its pockets are cut where it stands.
      const placed = F.sectionPart(own, { solid: deck, lie: [0, 0, 0], apart: [0, 0, 25] }, k);
      made.set('deck' + s, { ...placed, solid: own(placed.solid.subtract(own(wasm.Manifold.union(cuts)))) });
      if (p.board) {
        const half = F.least(I - PLATFORM.board, I) / 2 - 0.1,
          z = under - 0.01;
        made.set('board' + s, F.sectionPart(own, { solid: box(-half, I - PLATFORM.board, z - p.boardHeight, half, I, z), outward: [0, -1, 0], apart: [0, -20, 0] }, k));
      }
    }
    if (ends.length) {
      const left = stairFlight(wasm, own, p);
      for (const end of ends) {
        const right = end === 'right';
        made.set('stair-' + end, F.jointPart(own, { solid: right ? own(left.mirror([1, 0, 0])) : left, outward: [right ? -1 : 1, 0, 0], apart: [right ? 20 : -20, 0, 0] }, right ? n : 0));
      }
    }
    const parts = platformLayout(p).parts.map((info): KitPart => ({ ...info, ...made.get(info.id)! })); // the layout names the parts made here
    kept = new Set(parts.map((q) => q.solid));
    return parts;
  } finally {
    for (const x of new Set(temp)) if (!kept.has(x)) x.delete();
  }
}

/** The viewing platform, built, standing where it goes. */
// any: saved project data, checked by validatePlatform()
export function buildPlatform(wasm: Wasm, input: any): KitPart[] {
  const { Manifold } = wasm;
  const p = validatePlatform(input);
  if (p.curve) return buildBentPlatform(wasm, p);
  const temp: Deletable[] = [];
  const own: Own = (x) => (temp.push(x), x);
  const { box, sweep, railing, truss } = kitShapes(wasm, own);
  const union = (list: Manifold[]) => own(Manifold.union(list));
  const W = p.width,
    D = p.depth,
    H = p.height,
    T = PLATFORM.deck,
    F = PLATFORM.frame,
    M = PLATFORM.member,
    I = PLATFORM.inset;
  const under = H - T;
  const parts: KitPart[] = [];
  try {
    // A frame: braced, its tabs on top.
    const frameShape = (len: number) => truss(len, under, { member: M, brace: PLATFORM.brace, bay: PLATFORM.bay, tab: PLATFORM.tab as Vec2 });
    // Each frame: where it starts, along which way, the way in, and how long.
    const frames: { id: string; from: Vec2; dir: Vec3; inward: Vec3; len: number }[] = [
      { id: 'frame-front', from: [I, I], dir: [1, 0, 0], inward: [0, 1, 0], len: W - 2 * I },
      { id: 'frame-back', from: [I, D - I], dir: [1, 0, 0], inward: [0, -1, 0], len: W - 2 * I },
      { id: 'frame-left', from: [I, I + F], dir: [0, 1, 0], inward: [1, 0, 0], len: D - 2 * (I + F) },
      { id: 'frame-right', from: [W - I, I + F], dir: [0, 1, 0], inward: [-1, 0, 0], len: D - 2 * (I + F) },
    ];
    const pockets: Manifold[] = [];
    for (const f of frames) {
      const { shape, tabs } = frameShape(f.len);
      const origin: Vec3 = [f.from[0], f.from[1], 0];
      const solid = sweep(shape, f.dir, [0, 0, 1], origin, f.inward, 0, F);
      const [tl, th] = PLATFORM.tab,
        g = PLATFORM.play;
      // Its pockets under the deck, a little larger than its tabs.
      for (const u of tabs) {
        const at = (du: number, dw: number) => [origin[0] + f.dir[0] * (u + du) + f.inward[0] * dw, origin[1] + f.dir[1] * (u + du) + f.inward[1] * dw];
        const a = at(-tl / 2 - g, -g),
          c = at(tl / 2 + g, F + g);
        pockets.push(box(Math.min(a[0], c[0]), Math.min(a[1], c[1]), under - 1, Math.max(a[0], c[0]), Math.max(a[1], c[1]), under + th + 0.2));
      }
      const out = f.inward.map((v) => -v) as Vec3;
      parts.push({ id: f.id, name: FRAMES.find(([id]) => id === f.id)![1] /* every frame is in FRAMES */, role: 'frame', solid, outward: out, apart: [out[0] * 15, out[1] * 15, 0] });
    }

    // The deck: planks along the front, pockets under it for the frames and on top for the railings.
    let deck = box(0, 0, under, W, D, H);
    const cuts = [...pockets];
    if (p.planks) {
      const [pw, gd] = PLATFORM.plank;
      for (let y = pw; y < D - 2; y += pw) cuts.push(sweep([[y - gd, H + 0.5], [y, H - gd], [y + gd, H + 0.5]], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -1, W + 1));
    }
    const R: RailingSpec & { inset: number } = { ...PLATFORM.rail, height: p.railingHeight, style: p.railingStyle };
    const rails: { id: string; solid: Manifold; out: Vec3 }[] = [];
    if (p.railing) {
      const side = R.inset + R.thick + 0.2;
      const landing = PLATFORM.landing;
      // An end with a staircase stops short of its landing, leaving the way up open.
      const sideEnd = (s: string) => (stairEnds(p).includes(s) ? D - landing - 1 : D - side);
      const runs: { id: string; from: Vec2; dir: Vec2; len: number; inward: Vec2 }[] = [
        { id: 'rail-front', from: [0.1, 0], dir: [1, 0], len: W - 0.2, inward: [0, 1] },
        { id: 'rail-back', from: [W - 0.1, D], dir: [-1, 0], len: W - 0.2, inward: [0, -1] },
        { id: 'rail-left', from: [0, sideEnd('left')], dir: [0, -1], len: sideEnd('left') - side, inward: [1, 0] },
        { id: 'rail-right', from: [W, side], dir: [0, 1], len: sideEnd('right') - side, inward: [-1, 0] },
      ];
      for (const r of runs) {
        const { panel, pockets: pk } = railing({ ...r, z: H, inset: R.inset, spec: R });
        cuts.push(...pk);
        rails.push({ id: r.id, solid: panel, out: [-r.inward[0], -r.inward[1], 0] });
      }
    }
    deck = own(deck.subtract(union(cuts)));
    parts.unshift({ id: 'deck', name: 'Deck', role: 'floor', solid: deck, lie: [0, 0, 0], apart: [0, 0, 25] });

    if (stairEnds(p).length) {
      const left = stairFlight(wasm, own, p);
      // At the right, the same staircase the other way round.
      for (const end of stairEnds(p)) {
        const right = end === 'right';
        const solid = right ? own(own(left.mirror([1, 0, 0])).translate([W, 0, 0])) : left;
        parts.push({ id: 'stair-' + end, name: 'Staircase, ' + end, role: 'wall', solid, outward: [right ? -1 : 1, 0, 0], apart: [right ? 20 : -20, 0, 0] });
      }
    }

    for (const r of rails) parts.push({ id: r.id, name: RAILS.find(([id]) => id === r.id)![1] /* every railing is in RAILS */, role: 'frame', solid: r.solid, outward: r.out, apart: [r.out[0] * 10, r.out[1] * 10, 45] });

    // The board: on the front of the front frame, under the deck, flush with its edge.
    if (p.board) {
      const z1 = under - 0.01;
      parts.push({ id: 'board', name: 'Board', role: 'wall', solid: box(0, I - PLATFORM.board, z1 - p.boardHeight, W, I, z1), outward: [0, -1, 0], apart: [0, -20, 0] });
    }
    const keep = new Set<Deletable>(parts.map((q) => q.solid));
    for (const x of new Set(temp)) if (!keep.has(x)) x.delete();
    return parts;
  } catch (e) {
    for (const x of new Set(temp)) x.delete();
    throw e;
  }
}
