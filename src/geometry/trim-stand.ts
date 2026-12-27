// More detail on a grandstand: open trusses under its canopy, one across from
// every post to the back wall and a lattice girder along the front between
// the posts; benches of boards on blocks; and a back wall of lapped boards.
// The frames print flat, a bench upside down on its boards, and the boards of
// the wall are part of the shell's profile, so they print as it does.
import { planksAcross } from './bench.ts';
import { bentPostY, standFacets } from './bent-stand.ts';
import { painted } from './building-texture.ts';
import { frontWall, postPlaces, sectionSpans, standDepth, standHeight, STAND, type Grandstand, type WoodBench } from './grandstand.ts';
import { toolsOf, type Tools } from './plain-kind.ts';
import { detailScale } from './thickness.ts';
import type { BendCurve } from './facets.ts';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { BenchPiece } from './bench.ts';
import type { CrossSection, Own, Ring, Vec2, Wasm } from '../types.ts';

export const STAND_TRUSSES = Object.freeze([['none', 'Braces on the posts'], ['open', 'Open trusses']] as const);
export const BACK_WALLS = Object.freeze([['panels', 'Sunk panels'], ['boards', 'Lapped boards']] as const);
export interface StandTrim {
  /** What is under the canopy. */
  trusses: (typeof STAND_TRUSSES)[number][0];
  backWall: (typeof BACK_WALLS)[number][0];
}
export const STAND_TRIM = Object.freeze({ trusses: 'none', backWall: 'panels' } as const);

const bent = (g: Grandstand) => (g.curve ? standFacets(g as Grandstand & { curve: BendCurve }) : null);
/** A truss: deep at the back wall and at the front, its chords and braces, thick; the girder along the front; how far they stay clear. */
const sizes = () => {
  const k = detailScale();
  return { k, deep: 16 * k, shallow: 11 * k, girder: 14 * k, chord: Math.max(1.4, 2 * k), brace: Math.max(1, 1.4 * k), thick: Math.max(1.6, 2.4 * k), gap: 0.12, head: 24 * k, most: 188 };
};
/** The boards of a back wall: each so high, standing out so far on the inside, its edges bevelled; the grooves between them outside, shallow enough to stay clear of the tabs in the wall. */
export const boardSizes = () => { const k = detailScale(); return { high: Math.max(3, 6.5 * k), foot: Math.max(0.5, 0.8 * k), bevel: Math.max(0.4, 0.65 * k), cut: Math.min(0.4, STAND.shell * 0.25) }; };

export function checkStandTrim(g: Grandstand) {
  if (!STAND_TRUSSES.some(([id]) => id === g.trusses)) throw Error('Choose what is under the canopy from the list.');
  if (!BACK_WALLS.some(([id]) => id === g.backWall)) throw Error('Choose the back wall from the list.');
  if (g.benchStyle === 'blocks' && g.backrests) throw Error('Boards on blocks have no backs: take the backs off, or choose wooden benches.');
  if (g.backWall === 'boards') {
    if (g.build === 'frames') throw Error('Decks on braced frames have no back wall to board: choose A stepped shell, or leave the boards out.');
    if (STAND.shell - boardSizes().cut < 1) throw Error('The back wall is too thin for boards: make Walls at least 1.4 mm.');
  }
  if (g.trusses === 'none') return;
  if (g.roof !== 'canopy') throw Error('Open trusses carry a canopy: choose A canopy on posts for the roof, or leave the trusses out.');
  const s = sizes(), least = Math.ceil(s.deep + s.head);
  if (g.roofHeight < least) throw Error('The trusses would hang too low over the last row: make the canopy at least ' + least + ' mm above it.');
  if (standHeight(g) - s.girder < g.raised + frontWall(g) + s.head) throw Error('The girder along the front would hang too low over the first row: make the canopy higher.');
  const long = Math.max(...girders(g).map(([a, b]) => b - a), trussSpan(g)[1] - trussSpan(g)[0]);
  if (long > s.most) throw Error('A truss would be ' + Math.round(long) + ' mm long: at most ' + s.most + ' mm. Make the longest section shorter, or take fewer rows.');
}

/** Where a canopy post's front is on a straight stand. */
export const straightPostY = () => Math.min(1 - STAND.reach, -STAND.post - 0.4);
/** A straight truss across: from the back of a post to the back wall, its boards too. */
const trussSpan = (g: Grandstand): Vec2 => [straightPostY() + STAND.post + sizes().gap, standDepth(g) - STAND.shell - (g.backWall === 'boards' ? boardSizes().foot : 0) - sizes().gap];
/** The girders along the front, [from, to] along their section, between each two posts. */
function girders(g: Grandstand): Vec2[] {
  const { gap } = sizes(), P = STAND.post, F = bent(g);
  if (!F) return postPlaces(g).slice(1).map((x, i): Vec2 => [postPlaces(g)[i] + P / 2 + gap, x - P / 2 - gap]);
  // A post on a joint stands at a slant to the section: it takes a little more.
  const slant = P * Math.tan(F.half) + gap + 0.1, half = F.least(-STAND.reach, 0) / 2 - P / 2 / Math.cos(F.half) - slant;
  return Array.from({ length: F.n }, (_, k): Vec2 => [-half + (k ? 0 : P), half - (k === F.n - 1 ? P : 0)]);
}

/** Two chords with braces zigzagging between them, from u0 to u1, their top at `top`; its foot slopes from `d0` under it to `d1`. */
function lattice(T: Tools, u0: number, u1: number, top: number, d0: number, d1: number): CrossSection {
  const { chord: c, brace: b } = sizes(), long = u1 - u0, foot = (u: number) => top - d0 - ((d1 - d0) * (u - u0)) / long;
  const n = Math.max(1, Math.round((long - c) / ((d0 + d1) * 0.62))) * 2, at = (i: number): Vec2 => { const u = u0 + c / 2 + ((long - c) * i) / n; return i % 2 ? [u, top - c / 2] : [u, foot(u) + c / 2]; };
  const bar = ([x0, z0]: Vec2, [x1, z1]: Vec2): Ring => { const l = Math.hypot(x1 - x0, z1 - z0), p = (-(z1 - z0) / l) * (b / 2), q = ((x1 - x0) / l) * (b / 2); return [[x0 + p, z0 + q], [x1 + p, z1 + q], [x1 - p, z1 - q], [x0 - p, z0 - q]]; };
  const rings: Ring[] = [
    [[u0, top - c], [u1, top - c], [u1, top], [u0, top]], [[u0, foot(u0)], [u1, foot(u1)], [u1, foot(u1) + c], [u0, foot(u0) + c]],
    [[u0, foot(u0)], [u0 + c, foot(u0 + c)], [u0 + c, top], [u0, top]], [[u1 - c, foot(u1 - c)], [u1, foot(u1)], [u1, top], [u1 - c, top]],
    ...Array.from({ length: n }, (_, i) => bar(at(i), at(i + 1))),
  ];
  return T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r))));
}
const trussCount = (g: Grandstand) => (g.trusses === 'none' ? 0 : (bent(g)?.n ?? sectionSpans(g).length) + 1);
/** The trusses and girders of a stand, without geometry. */
export const standTrimLayout = (g: Grandstand): KitPartInfo[] => {
  const n = trussCount(g);
  return [
    ...Array.from({ length: n }, (_, i): KitPartInfo => ({ id: 'truss-' + (i + 1), name: 'Roof truss ' + (i + 1), role: 'frame' })),
    ...Array.from({ length: Math.max(0, n - 1) }, (_, i): KitPartInfo => ({ id: 'girder-' + (i + 1), name: 'Front girder ' + (i + 1), role: 'frame' })),
  ];
};
export function buildStandTrim(T: Tools, g: Grandstand): Omit<KitPart, 'id' | 'name' | 'role'>[] {
  if (g.trusses === 'none') return [];
  const s = sizes(), F = bent(g), z = standHeight(g), h = s.thick / 2, out: Omit<KitPart, 'id' | 'name' | 'role'>[] = [];
  const across = (y0: number, y1: number, x: number) => T.sweep(lattice(T, y0, y1, z, s.shallow, s.deep), [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x - h, x + h);
  const along = (a: number, b: number, y: number) => T.sweep(lattice(T, a, b, z, s.girder, s.girder), [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y, y + s.thick);
  const [y0, y1] = trussSpan(g), sit = (STAND.post - s.thick) / 2;
  if (!F) {
    for (const x of postPlaces(g)) out.push({ solid: across(y0, y1, x), outward: [1, 0, 0], apart: [0, -6, 22] });
    for (const [a, b] of girders(g)) out.push({ solid: along(a, b, straightPostY() + sit), outward: [0, -1, 0], apart: [0, -16, 22] });
    return out;
  }
  for (let j = 0; j <= F.n; j++) {
    const x = j === 0 ? STAND.post : j === F.n ? -STAND.post : 0, dips = [x - h, x + h].map((v) => F.dip(Math.abs(v)));
    // The cut is longer than the stand is deep, and jointPart stretches a part to it.
    out.push(F.jointPart(T.own, { solid: across(bentPostY(g, F, x) + STAND.post + s.gap, y1 + Math.min(0, ...dips) - 0.05, x), outward: [1, 0, 0], apart: [0, -6, 22] }, j));
  }
  girders(g).forEach(([a, b], k) => out.push(F.sectionPart(T.own, { solid: along(a, b, bentPostY(g, F, 0) + sit), outward: [0, -1, 0], apart: [0, -16, 22] }, k)));
  return out;
}

/** The lapped boards of the back wall: rings added inside it, over the last row, and cut from its outside. In (y, z) from the bottom of the shell. */
export function backBoards(g: Grandstand, top: number): { add: Ring[]; cut: Ring[] } {
  if (g.backWall !== 'boards') return { add: [], cut: [] };
  const s = boardSizes(), D = standDepth(g), inside = D - STAND.shell, rows = (z0: number, z1: number) => { const n = Math.max(1, Math.round((z1 - z0) / s.high)); return Array.from({ length: n }, (_, i): Vec2 => [z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n]); };
  return {
    add: rows(g.frontHeight + (g.rows - 1) * g.rowRise, top).map(([a, b]) => [[inside + 0.05, a - 0.01], [inside + 0.05, b], [inside - 0.08, b], [inside - s.foot, b - s.bevel], [inside - s.foot, a + s.bevel], [inside - 0.08, a - 0.01]]),
    cut: rows(0, top).slice(1).map(([a]) => [[D + 0.01, a - s.bevel], [D + 0.01, a + s.bevel], [D - s.cut, a]]),
  };
}

/** A bench of boards on blocks, in one: it prints upside down, lying on its boards. */
export function blockBench(wasm: Wasm, own: Own, b: Pick<WoodBench, 'x0' | 'x1' | 'y0' | 'z0'>): BenchPiece[] {
  const T = toolsOf(wasm, own), { k } = T, W = STAND.wood, H = W.seat * 0.8, board = Math.max(1.2, 1.8 * k), wide = Math.max(2.4, 5 * k), inset = 2.5 * k, long = b.x1 - b.x0, room = long - 2 * inset - wide;
  const n = room < wide ? 1 : Math.max(2, Math.round(room / (34 * k)) + 1);
  const blocks = Array.from({ length: n }, (_, i) => { const x = n < 2 ? b.x0 + (long - wide) / 2 : b.x0 + inset + (room * i) / (n - 1); return T.box(x, b.y0 + 0.7 * k, b.z0, x + wide, b.y0 + W.depth - 0.7 * k, b.z0 + H - board + 0.3); });
  const boards = planksAcross(W.depth).map(([a, c]) => T.box(b.x0, b.y0 + a, b.z0 + H - board, b.x1, b.y0 + c, b.z0 + H));
  return [{ key: 'seat', solid: T.union(...blocks, painted(own, T.union(...boards), 'trim')), pose: { flip: true, apart: [0, 0, 10] } }];
}

/** How they go together, for the notes. */
export const standTrimSteps = (g: Grandstand) => [
  ...(g.trusses === 'none' ? [] : ['Glue a roof truss from each post back to the back wall, its deep end at the wall, and a front girder between each two posts, all with their tops level with the tops of the posts. Do this before the canopy goes on: it lies on them.']),
  ...(g.seats && g.benchStyle === 'blocks' ? ['Glue the benches on the rows, each on its blocks at the back of its row, clear of the step up behind it. They print upside down, lying on their boards.'] : []),
];
