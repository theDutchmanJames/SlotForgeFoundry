// A grandstand: rows of seats stepping up from the front, a parapet in
// front of the first row, a back wall, aisles with half steps, and a canopy
// roof on posts if wanted. Straight, or curved round a corner. It is a
// hollow stepped shell, 3 mm thick, cut into sections that each print
// standing on their end: the stepped side lies on the plate and the rows
// rise straight up, so nothing overhangs. The sections join end to end with
// two small tabs; the roof and its posts print flat. A straight stand can be
// raised on braced frames that print flat, have a staircase up an end and
// railings round its sides and back, glued on. Toy proportions for 1:32.

import { tabInWall } from './section-tab.ts';
import { railingOpenings } from './railing-panel.ts';
import { kitShapes } from './kit-shapes.ts';
import { plankBench, type BenchPiece } from './bench.ts';
import { bentLayout, buildBent, checkBent, isBent } from './bent-stand.ts';
import { bareStand, STAND_EXTRAS, type StandExtras } from './speedway-stand-settings.ts';
import { backBoards, blockBench, boardSizes } from './trim-stand.ts';
import { STAND_COVER_LIMITS } from './nightcity-stand-roof.ts';
import { STAND_SIGN_LIMITS } from './signs-stand-settings.ts';
import { underSign } from './signs-stand.ts';
import { CATCH_FENCE_LIMITS } from './speedway-catch-fence.ts';
import { buildStandExtras, checkStandExtras, standExtraLayout, standReach } from './speedway-stand.ts';
import { checkCurve, curveLength, type BendCurve } from './facets.ts';
import type { KitLayout, KitPartInfo, Rect } from './container-crane.ts';
import type { KitPart } from './building.ts';
import type { CrossSection, Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import { atScale, kindThickness, LEAST, thicknessTable, detailScale } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** A grandstand's settings, checked. */
export interface Grandstand extends StandExtras {
  kind: 'grandstand';
  length: number;
  rows: number;
  rowDepth: number;
  rowRise: number;
  frontHeight: number;
  seats: boolean;
  backrests: boolean;
  benchStyle: string;
  parapet: boolean;
  build: string;
  aisles: number;
  backHeight: number;
  roof: string;
  roofHeight: number;
  /** Standing seams down the canopy. */
  seams: boolean;
  curve: BendCurve | null;
  sectionLength: number;
  raised: number;
  stairs: string;
  railings: boolean;
  upperTier: number;
}
/** A grandstand's layout: its parts, and the sections it is cut into along the front. */
export interface GrandstandLayout extends KitLayout<Grandstand> {
  sections: Vec2[];
}
/** A wooden bench on a row: the row (from 1), from x0 to x1, its front at y0, standing on z0. */
export interface WoodBench {
  row: number;
  x0: number;
  x1: number;
  y0: number;
  z0: number;
}
/** The side profile of a stand: outlines as [y0, z0, y1, z1], and the grooves between the planks. */
export type StandProfile = ReturnType<typeof profile>;

export const GRANDSTAND_DEFAULTS = Object.freeze({
  kind: 'grandstand',
  length: 240, // along the front, at the front for a curved stand
  rows: 6,
  rowDepth: 18,
  rowRise: 9,
  frontHeight: 12, // the first row above the table
  seats: true, // a bench on each row
  backrests: false, // a back to each bench
  // The benches: 'block', moulded into the rows; or 'wood', planked benches
  // standing on rows of planks, a part of their own each (a straight stand);
  // or 'seats', rows of single seats with backs, a strip for each stretch.
  benchStyle: 'block',
  parapet: true, // a wall in front of the first row, above it; or the front open
  // How it is built: 'shell', a hollow stepped shell; or 'frames', each row
  // a planked deck on X-braced frames on a base board, open underneath, an
  // aisle a few steps from one deck up to the next (a straight stand).
  build: 'shell',
  aisles: 1, // aisles with half steps, spread evenly
  backHeight: 15, // the back wall above the last row
  roof: 'none', // 'none' or 'canopy'
  seams: false, // standing seams down the canopy
  roofHeight: 50, // the canopy above the last row
  curve: null, // { radius: at the front, angle: degrees, facing: 'in' | 'out' }
  sectionLength: 120, // the longest section, as it stands on the plate
  raised: 0, // the stand on braced frames this high, or 0 on the table
  stairs: 'none', // a staircase up an end: 'none', 'left', 'right' or 'both'
  railings: false, // railings round the sides and the back
  // An upper tier of this many rows behind the stand, raised on braced
  // frames so its first row is level with the top of the lower one's back
  // wall: the staircases and railings are the upper tier's (a straight
  // shell stand on the table, open to the sky).
  upperTier: 0,
  // More steps in an aisle, a catch fence, an awning, a name (speedway-stand.ts).
  ...STAND_EXTRAS,
});
export const GRANDSTAND_LIMITS = limitsAt({
  length: [LEAST, 1500],
  rows: [1, 20],
  rowDepth: [LEAST, 40],
  rowRise: [LEAST, 25],
  frontHeight: [LEAST, 60],
  aisles: [0, 12],
  backHeight: [LEAST, 60],
  roofHeight: [LEAST, 120],
  sectionLength: [LEAST, 300],
  raised: [0, 100],
  upperTier: [0, 12],
  aisleSteps: [1, 5],
  ...CATCH_FENCE_LIMITS,
  ...STAND_COVER_LIMITS,
  ...STAND_SIGN_LIMITS,
});
export const STAND = thicknessTable({
  shell: 3, // the stepped shell, the parapet and the back wall
  parapet: 8, // above the first row
  bench: [7, 4], // a bench: deep, high, at the back of each row
  aisle: 16, // an aisle, wide
  tab: [1.8, 8, 4], // a tab between two sections: thick, high, long
  tabPlay: 0.15,
  post: 4, // a canopy post, square
  roof: 3, // the canopy, thick
  reach: 6, // the canopy beyond the front row
  backrest: [2, 7, 5], // a bench's back: thick, above the bench at least, above the next row at least
  framed: { longest: 180, base: 2, deck: 3, frame: 2.5, member: 3, brace: 2.5, bay: 30, truss: 10, step: [7, 5] }, // a stand of frames: its pieces at most this long, the base board and the decks thick, the frames thick, their members, braces and bays, braced from this high; its steps at most this high, this deep
  wood: { depth: 9, seat: 8, back: 7, behind: 1.5, margin: 2, longest: 120, gap: 3, inset: 3, plank: [4, 0.8, 0.5] }, // a wooden bench on a row: deep, its seat above the row, its back; clear of the step up behind it and of the ends; at most this long, this far from the next; the rows' planks: wide, the groove between them wide and deep
  // A strip of seats on a row: deep, the seat above the row, the back above the row at least and above the next row,
  // thick; the slope under its front; clear of the step up behind; a seat every pitch, the gap between two; the strip under them.
  chair: { depth: 9.5, pan: 5.5, back: 13, above: 4, thick: 2, toe: 2.5, behind: 1, pitch: 14, gap: 1.4, base: 1.6, corner: 1.8 },
  panel: { sunk: 0.8, edge: 3.5, pier: 5, wide: 34, high: 32 }, // the front and the back wall, outside: panels sunk between piers, in from the top and the foot; at most so wide and high
  fascia: [9, 2], // a board along the front of the canopy: high, thick
  knee: [13, 2.5], // braces from a canopy post up to the canopy: their reach, wide
  frame: { member: 4, brace: 3, bay: 40, play: 0.15 }, // the frames under a raised stand
  rail: { height: 14, bar: 2.5, glue: 10 }, // railings: above the walls, their bars, the back railing's band glued on
  stair: { width: 24, rise: 8, tread: [6, 10], slab: 5, post: 5, wall: [3, 18] }, // a staircase up an end
  across: 190, // a part that grows with the rows and the height: at most this much each way on the plate
}, { shell: 'wall', post: 'post', roof: 'roof', backrest: { role: 'seat', index: 0, scale: 2 / 2.2 } }, {
  // Room for the posts between the parapet and the board, also for thick ones on a small stand.
  reach: (t) => Math.max(atScale(6), t.post + 0.5),
}, ['parapet', 'bench', 'aisle', 'backrest', 'wood', 'chair', 'fascia', 'knee', 'rail', 'stair']);
// Seats: the wooden benches' (BENCH, 2.2); the moulded backs follow.
kindThickness('grandstand', { wall: 3, post: 4, roof: 3, seat: 2.2 });
const LABELS = {
  length: 'Length',
  rows: 'Rows',
  rowDepth: 'Row depth',
  rowRise: 'Row rise',
  frontHeight: 'Front row height',
  aisles: 'Aisles',
  backHeight: 'Back wall height',
  roofHeight: 'Canopy height',
  sectionLength: 'Section length',
  raised: 'Raised',
  upperTier: 'Upper tier rows',
  aisleSteps: 'Steps in an aisle for each row',
  fenceHeight: 'Height of the catch fence',
  lean: 'How far the catch fence leans over',
  fenceSpacing: 'Fence posts at most apart',
  coverHigh: 'How far the curved roof rises over the back wall',
  coverOut: 'How far the curved roof reaches out past the first row',
  coverBay: 'Ribs of the curved roof at most apart',
  signWide: 'Width of a sign',
  signHigh: 'Height of a sign',
};

/** The grandstand as kept: known settings only, each checked. */
// any: the grandstand's saved settings, checked here
export function validateGrandstand(input: any): Grandstand {
  const g = { ...GRANDSTAND_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of ['fenceHeight', 'fenceSpacing', 'coverHigh', 'coverOut', 'coverBay', 'signWide', 'signHigh']) if (!Object.hasOwn(input ?? {}, key)) g[key] = Math.round(g[key] * detailScale() * 100) / 100;
  for (const key of Object.keys(g)) if (!Object.hasOwn(GRANDSTAND_DEFAULTS, key)) throw Error('The grandstand has an unknown setting: ' + key + '.');
  for (const [key, [min, max]] of Object.entries(GRANDSTAND_LIMITS))
    if (!Number.isFinite(g[key]) || g[key] < min || g[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + (['rows', 'aisles', 'upperTier', 'aisleSteps'].includes(key) ? '' : key === 'lean' ? '°' : ' mm') + '.');
  if (!Number.isInteger(g.rows) || !Number.isInteger(g.aisles) || !Number.isInteger(g.upperTier)) throw Error('Rows, aisles and the rows of an upper tier are whole numbers.');
  if (typeof g.seats !== 'boolean') throw Error('Choose whether the rows have benches.');
  if (typeof g.backrests !== 'boolean' || typeof g.railings !== 'boolean') throw Error('Choose whether the benches have backs and the stand railings.');
  if (g.backrests && !g.seats) throw Error('Backs are for benches: choose benches too.');
  // Room for a bench and its back: 16 mm at 1:32, in proportion at another scale.
  const backed = Math.round(16 * detailScale() * 10) / 10;
  if (g.backrests && g.rowDepth < backed) throw Error('Benches with backs need rows at least ' + backed + ' mm deep.');
  if (typeof g.parapet !== 'boolean') throw Error('Choose whether the first row has a parapet in front.');
  if (!['shell', 'frames'].includes(g.build)) throw Error('Choose a stand built as a shell or of frames.');
  if (g.build === 'frames') {
    if (g.roof !== 'none' || g.raised || g.stairs !== 'none' || g.railings) throw Error('A stand of frames is open to the sky, on the table, without staircases or railings.');
    if (g.seats && !['wood', 'blocks'].includes(g.benchStyle)) throw Error('A stand of frames has wooden benches, boards on blocks, or none.');
  }
  if (!['block', 'wood', 'seats', 'blocks'].includes(g.benchStyle)) throw Error('Choose benches moulded into the rows, of wood or of boards on blocks, or single seats.');
  if (g.benchStyle === 'seats') {
    if (!g.seats) throw Error('Single seats are benches: choose benches too.');
    const least = Math.round((STAND.chair.depth + STAND.chair.behind + 3 * detailScale()) * 10) / 10;
    if (g.rowDepth < least) throw Error('Single seats need rows at least ' + least + ' mm deep.');
  }
  if (g.benchStyle === 'blocks' && !g.seats) throw Error('Boards on blocks are benches: choose benches too.');
  if (g.benchStyle === 'wood' || g.benchStyle === 'blocks') {
    if (!g.seats) throw Error('Wooden benches are benches: choose benches too.');
    const wooden = Math.round((STAND.wood.depth + STAND.wood.behind + 3 * detailScale()) * 10) / 10;
    if (g.rowDepth < wooden) throw Error((g.benchStyle === 'wood' ? 'Wooden benches' : 'Boards on blocks') + ' need rows at least ' + wooden + ' mm deep.');
  }
  // Frames at least 20 mm high at 1:32, in proportion at another scale.
  const framed = Math.round(20 * detailScale() * 10) / 10;
  if (g.raised > 0 && g.raised < framed) throw Error('Raised must be 0, on the table, or between ' + framed + ' and 100 mm.');
  if (!['none', 'left', 'right', 'both'].includes(g.stairs)) throw Error('Choose a staircase for the grandstand from the list.');
  // One step is no staircase, and its slab would not fit under it.
  if (g.stairs !== 'none' && standStair(g).steps < 2) throw Error('A staircase needs the last row more than ' + STAND.stair.rise + ' mm up.');
  if (g.railings && g.roof === 'canopy') throw Error('Railings are for a stand open to the sky: under a canopy its back wall is high.');
  if (typeof g.seams !== 'boolean') throw Error('Choose whether the canopy has seams.');
  if (!['none', 'canopy'].includes(g.roof)) throw Error('Choose a roof for the grandstand from the list.');
  if (g.curve !== null) {
    const c = checkCurve(g.curve, 'grandstand')!; // it is not null
    const depth = standDepth(g);
    if (c.facing === 'out' && c.radius - depth < 30) throw Error('Facing out of the curve, the radius must be at least ' + Math.ceil(depth + 30) + ' mm for these rows.');
    // Its length follows from the curve: along the front.
    g.length = curveLength(c);
    g.curve = c;
  }
  if (g.upperTier) {
    if (g.build !== 'shell' || g.raised || g.roof !== 'none') throw Error('An upper tier is for a stand of a stepped shell, on the table and open to the sky.');
    const r = upperRaise(g);
    if (r < framed || r > GRANDSTAND_LIMITS.raised[1]) throw Error('The upper tier would stand ' + Math.round(r) + ' mm up on its frames: keep it between ' + framed + ' and ' + GRANDSTAND_LIMITS.raised[1] + ' mm, with fewer or lower rows below.');
  }
  const room = (g.length - g.aisles * STAND.aisle) / (g.aisles + 1);
  if (room < 20) throw Error('Too many aisles for a grandstand ' + g.length + ' mm long: at most ' + Math.max(0, Math.floor((g.length - 20) / (STAND.aisle + 20))) + '.');
  if (isBent(g)) checkBent(g);
  checkStandExtras(g);
  // What grows with the rows and the height must still lie on the plate.
  const tierParts: [string, Grandstand][] = g.upperTier ? [['', tiers(g).lower], ['the upper tier: ', tiers(g).upper]] : [['', g]];
  for (const [tier, t] of tierParts)
    for (const [what, a, b] of printedSpans(t))
      if (a > STAND.across || b > STAND.across) {
        const name = tier ? tier[0].toUpperCase() + tier.slice(1) + what[0].toLowerCase() + what.slice(1) : what;
        throw Error(name + ' would print ' + Math.round(a) + ' × ' + Math.round(b) + ' mm: at most ' + STAND.across + ' mm each way. Give it fewer or shallower rows, or make it lower.');
      }
  return g;
}

/**
 * The parts of a stand that grow with its rows and its height, as they lie to
 * print: [what, one way, the other] in mm. A section stands on its end, the
 * profile on the plate; the frames, the canopy and its posts and a staircase
 * lie flat or on their sides.
 */
function printedSpans(g: Grandstand): [string, number, number][] {
  const s = STAND.shell,
    D = standDepth(g);
  if (g.build === 'frames') return [['A base board', D - s, Math.min(g.length, STAND.framed.longest)]];
  const p = profile(g, false);
  const high = Math.max(...[...p.solid, ...p.top].map((r) => r[3])) + (g.railings ? STAND.rail.height : 0);
  const out: [string, number, number][] = [['A grandstand section', D, high]];
  if (g.roof === 'canopy') out.push(['The canopy', D + STAND.reach, 0], ['A canopy post', standHeight(g), 0]);
  if (g.raised > 0) out.push(['A cross frame', D - 2 * s, g.raised + Math.max(0, ...p.hollow.map((r) => r[3]))]);
  if (g.stairs !== 'none') {
    const { top, y0 } = standStair(g);
    out.push(['A staircase', D - y0, top + STAND.stair.wall[1]]);
  }
  return out;
}

/** A building's size in a line: a garage's outside, a grandstand's rows and length. */
// any: a building of any kind, as saved (each kind checks its own)
export function sizeLine(b: any) {
  if (b.kind === 'sections') return `${b.sections.length} connected sections · independent heights and roofs`;
  if (b.kind === 'footprint') return (({ L: 'L-shaped', U: 'U-shaped', T: 'T-shaped', custom: 'Drawn', octagon: 'Octagonal', round: 'Round' } as Record<string, string>)[b.shape] ?? 'Rectangular') + ' footprint · ' + Math.round(b.width) + ' × ' + Math.round(b.depth) + ' mm' + (b.upper?.length ? ' · ' + (b.upper.length + 1) + ' storeys' : '');
  if (b.kind === 'gantry') return ({ start: 'Start gantry', half: 'Half gantry', bridge: 'Footbridge' } as Record<string, string>)[b.type] + ' · span ' + Math.round(b.span) + ' mm';
  if (b.kind === 'pitmodule') return b.bays + (b.bays === 1 ? ' bay' : ' bays') + ' · ' + Math.round(b.bays * b.bayWidth + 3) + ' × ' + Math.round(b.depth) + ' mm';
  if (b.kind === 'pitbays') return b.types.length + (b.types.length === 1 ? ' bay' : ' bays') + ' · ' + Math.round(b.types.length * b.bayWidth + 5) + ' × ' + Math.round(b.depth) + ' mm';
  if (b.kind === 'walkway') return 'Walkway · ' + Math.round(b.length) + ' mm, ' + Math.round(b.clearance) + ' mm up';
  if (b.kind === 'platform') return 'Viewing platform · ' + Math.round(b.width) + ' × ' + Math.round(b.depth) + ' mm';
  if (b.kind === 'picnic') return (b.count === 1 ? 'Picnic table' : b.count + ' picnic tables') + ' · ' + Math.round(b.length) + ' mm long';
  if (b.kind === 'tyrebridge') return 'Tyre bridge · ' + Math.round(b.span) + ' × ' + Math.round(b.height) + ' mm';
  if (b.kind === 'bench') return (b.count === 1 ? 'Bench' : b.count + ' benches') + ' · ' + Math.round(b.length) + ' mm each';
  if (b.kind === 'switchback') return 'Switchback stairs · ' + Math.round(b.height) + ' mm up';
  if (b.kind === 'canopy') return 'Canopy · ' + Math.round(b.width) + ' × ' + Math.round(b.depth) + ' mm, ' + Math.round(b.height) + ' mm up';
  if (b.kind === 'stage') return 'Stage · ' + Math.round(b.width) + ' × ' + Math.round(b.depth) + ' mm, ' + Math.round(b.height) + ' mm high';
  if (b.kind === 'billboard') return (b.style === 'board' ? 'Billboard' : 'Hoarding') + ' · ' + Math.round(b.length) + ' × ' + Math.round(b.height) + ' mm';
  if (b.kind === 'flagpost') return "Flag waver's post · " + Math.round(b.width) + ' wide, ' + Math.round(b.height) + ' mm up';
  if (b.kind === 'marshalpost') return (b.deckHeight > 0 ? 'Marshal post' : 'Marshal shelter') + ' · ' + Math.round(b.width) + ' × ' + Math.round(b.depth) + ' mm';
  if (b.kind !== 'grandstand') return Math.round(b.width) + ' × ' + Math.round(b.depth) + ' mm';
  return b.rows + ' rows' + (b.upperTier ? ' and ' + b.upperTier + ' on an upper tier' : '') + ' · ' + Math.round(b.length) + ' mm' + (b.curve ? ' · curved' : '');
}

/** How high the front wall stands above the bottom of the shell: up to the first row, and the parapet above it. */
export const frontWall = (g: Grandstand) => g.frontHeight + (g.parapet ? STAND.parapet : 0);
/** How deep the stand is, from the front of the parapet to the back of its back wall. */
export const standDepth = (g: Grandstand) => STAND.shell + g.rows * g.rowDepth + STAND.shell;
/** How high its back wall stands above the bottom of the shell: above the last row, or up to the canopy. */
export const wallTop = (g: Grandstand) => g.frontHeight + (g.rows - 1) * g.rowRise + (g.roof === 'canopy' ? g.roofHeight : g.backHeight);
/** How high its back wall stands above the table, raised or not; with an upper tier, the upper one's. */
export const standHeight = (g: Grandstand): number => (g.upperTier ? standHeight(tiers(g).upper) : g.raised + wallTop(g));
/** How high the frames raise an upper tier: its first row level with the top of the lower tier's back wall. */
const upperRaise = (g: Grandstand) => wallTop(g) - g.frontHeight;
/**
 * A stand with an upper tier as two stands: the lower one on the table,
 * without staircases or railings; the upper one behind it, raised, with
 * them. The upper one is as built at y 0: it stands `behind` further back.
 */
export function tiers(g: Grandstand) {
  const lower = { ...g, ...bareStand, frontSigns: g.frontSigns, upperTier: 0, stairs: 'none', railings: false };
  const upper = { ...g, ...bareStand, backSigns: g.backSigns, upperTier: 0, rows: g.upperTier, raised: upperRaise(g) };
  return { lower, upper, behind: standDepth(lower) };
}
/** Which ends have a staircase. */
export const stairEnds = (g: Grandstand) => ({ none: [], left: ['left'], right: ['right'], both: ['left', 'right'] } as Record<string, string[]>)[g.stairs];
/**
 * A staircase up an end, from the table to the last row: as many steps as
 * it takes, no higher than STAND.stair.rise, over the depth of the stand if
 * they are not too shallow, else reaching out in front of it.
 */
export function standStair(g: Grandstand) {
  const top = g.raised + g.frontHeight + (g.rows - 1) * g.rowRise;
  const steps = Math.ceil(top / STAND.stair.rise - 1e-9),
    [least, most] = STAND.stair.tread;
  const tread = Math.min(most, Math.max(least, standDepth(g) / steps));
  return { top, steps, rise: top / steps, tread, y0: standDepth(g) - steps * tread };
}
/** A straight stand's outline on the table, [x0, y0, x1, y1]: its staircases beside it, its back railing behind. */
export function standExtent(g: Grandstand): Rect {
  const [x0, y0, x1, y1] = rowsExtent(g), [front, back] = standReach(g);
  return [x0, Math.min(y0, -front), x1, y1 + back];
}
function rowsExtent(g: Grandstand): Rect {
  if (g.upperTier) {
    const { lower, upper, behind } = tiers(g);
    const a = rowsExtent(lower),
      b = rowsExtent(upper);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1] + behind), Math.max(a[2], b[2]), b[3] + behind];
  }
  const ends = stairEnds(g),
    S = STAND.stair.width;
  const x0 = ends.includes('left') ? -S : 0,
    x1 = g.length + (ends.includes('right') ? STAND.shell + S : 0);
  const y0 = Math.min(g.roof === 'canopy' ? -STAND.reach : 0, ends.length ? standStair(g).y0 : 0);
  return [x0, y0, x1, standDepth(g) + (g.railings ? STAND.rail.bar : 0)];
}

/**
 * The side profile of the stand, in (y from the front, z up): the hollow
 * stepped shell with its parapet and back wall, open underneath, and on
 * top of it the benches, or in an aisle the half steps.
 */
export function profile(g: Grandstand, aisle = false) {
  const s = STAND.shell;
  const rects: number[][] = [];
  const row = (i: number) => ({ y0: s + i * g.rowDepth, y1: s + (i + 1) * g.rowDepth, z: g.frontHeight + i * g.rowRise });
  // The solid under the rows, the parapet and the back wall; hollowed below.
  const solid: number[][] = [[0, 0, s, frontWall(g)]];
  for (let i = 0; i < g.rows; i++) {
    const r = row(i);
    solid.push([r.y0, 0, r.y1, r.z]);
  }
  const back = s + g.rows * g.rowDepth;
  solid.push([back, 0, back + s, wallTop(g)]);
  // The hollow under the rows, open to the table: under each row less the
  // shell of its tread, and of its riser, the step up from the row before;
  // under the riser, as high as the row before reaches.
  const hollow: number[][] = [];
  for (let i = 0; i < g.rows; i++) {
    const r = row(i);
    const y1 = r.y1 + 0.01;
    if (r.z - s > 0.5) hollow.push([i === 0 ? s : r.y0 + s, -1, y1, r.z - s]);
    if (i > 0) {
      const below = row(i - 1).z - s;
      if (below > 0.5) hollow.push([r.y0 - 0.01, -1, r.y0 + s + 0.01, below]);
    }
  }
  // The benches, or the half steps of an aisle; with wooden benches, the rows of planks, a groove between each two.
  const grooves: Ring[] = [];
  for (let i = 0; i < g.rows; i++) {
    const r = row(i);
    if (g.benchStyle === 'wood') {
      const [pw, gw, gd] = STAND.wood.plank;
      for (let y = r.y0 + (i === 0 ? s : 0) + pw; y < r.y1 - 1; y += pw) grooves.push([[y - gw / 2, r.z + 0.01], [y, r.z - gd], [y + gw / 2, r.z + 0.01]]);
    }
    if (aisle) for (let j = 1, n = g.aisleSteps + 1; j < n; j++) rects.push([r.y0 + (j * g.rowDepth) / n, r.z - 0.01, r.y1, r.z + (j * g.rowRise) / n]);
    else if (g.benchStyle !== 'block') continue;
    else if (g.seats && g.backrests) {
      // Its back stands against the step up behind it (the back wall, on the
      // last row), rising clear above the next row so it reads as a back.
      const [bt, bh, above] = STAND.backrest;
      const top = r.z + Math.max(STAND.bench[1] + bh, i < g.rows - 1 ? g.rowRise + above : 0);
      rects.push([r.y1 - bt - STAND.bench[0], r.z - 0.01, r.y1 - bt + 0.01, r.z + STAND.bench[1]], [r.y1 - bt, r.z - 0.01, r.y1 + 0.01, top]);
    } else if (g.seats) rects.push([r.y1 - STAND.bench[0], r.z - 0.01, r.y1, r.z + STAND.bench[1]]);
  }
  return { solid, hollow, top: rects, grooves };
}

/**
 * Where the wooden benches stand: on each row at its back, clear of the step
 * up behind it, from end to end between the aisles, as many on a stretch as
 * keep each no longer than STAND.wood.longest. Each { row, x0, x1, y0, z0 }.
 */
export const woodBenches = (g: Grandstand): WoodBench[] => (g.benchStyle === 'wood' || g.benchStyle === 'blocks' ? rowRuns(g, STAND.wood) : []);
/** One of them, in its pieces. */
export const benchPieces = (wasm: Wasm, own: Own, g: Grandstand, b: Pick<WoodBench, 'x0' | 'x1' | 'y0' | 'z0'>): BenchPiece[] => {
  const W = STAND.wood;
  return g.benchStyle === 'blocks' ? blockBench(wasm, own, b) : plankBench(wasm, own, { x0: b.x0, x1: b.x1, y0: b.y0, z0: b.z0, depth: W.depth, seat: W.seat, back: g.backrests ? W.back : 0, inset: W.inset });
};
/** The strips of single seats, in the same way. */
export const seatStrips = (g: Grandstand): WoodBench[] => (g.benchStyle === 'seats' ? rowRuns(g, { ...STAND.chair, margin: 1.5, longest: STAND.wood.longest, gap: 0.3 }) : []);
function rowRuns(g: Grandstand, W: { depth: number; behind: number; margin: number; longest: number; gap: number }): WoodBench[] {
  const
    s = STAND.shell;
  const edges = [s, ...aisleSpans(g).flat(), g.length];
  const stretches: Vec2[] = [];
  for (let k = 0; k < edges.length; k += 2) stretches.push([edges[k] + W.margin, edges[k + 1] - W.margin]);
  const out: WoodBench[] = [];
  for (let i = 0; i < g.rows; i++) {
    const y1 = s + (i + 1) * g.rowDepth - W.behind;
    const z0 = g.raised + g.frontHeight + i * g.rowRise;
    for (const [a, c] of stretches) {
      const n = Math.max(1, Math.ceil((c - a + W.gap) / (W.longest + W.gap) - 1e-9));
      const len = (c - a - (n - 1) * W.gap) / n;
      for (let k = 0; k < n; k++) out.push({ row: i + 1, x0: a + k * (len + W.gap), x1: a + k * (len + W.gap) + len, y0: y1 - W.depth, z0 });
    }
  }
  return out;
}
export const benchKeys = (g: Grandstand) => g.benchStyle === 'blocks' ? ['seat'] : ['seat', ...(g.backrests ? ['back'] : []), 'end-left', 'end-right'];
export const benchName = (key: string, row: number, k: number) => ({ seat: 'Bench seat', back: 'Bench back', 'end-left': 'Bench end, left', 'end-right': 'Bench end, right' } as Record<string, string>)[key] + ', row ' + row + ' ' + k;

/**
 * A side railing, in the plane of an end of the stand (y, z), as outlines:
 * a rail from above the parapet up to above the back wall, a second one close
 * under it, posts up from the parapet, from each row and from the back wall,
 * and bars between them.
 */
function sideRail(g: Grandstand) {
  const s = STAND.shell,
    D = standDepth(g),
    { height: RH, bar } = STAND.rail;
  const zf = frontWall(g) + RH,
    zb = wallTop(g) + RH;
  const at = (y: number) => zf + ((zb - zf) * y) / D;
  const band = (drop: number): Ring => [[0, zf - drop - bar], [D, zb - drop - bar], [D, zb - drop], [0, zf - drop]];
  const outlines = [band(0), band(bar + 2.2)];
  const post = (y0: number, z0: number) => outlines.push([[y0, z0 - 0.01], [y0 + s, z0 - 0.01], [y0 + s, at(y0 + s)], [y0, at(y0)]]);
  post(0, frontWall(g));
  for (let i = 1; i < g.rows; i++) post(s + i * g.rowDepth, g.frontHeight + i * g.rowRise);
  post(D - s, wallTop(g));
  // Bars between the posts, standing on the rows.
  const slim = Math.max(0.8, bar * 0.45),
    n = Math.max(1, Math.round((D - 2 * s) / (slim + 2.4)));
  for (let k = 1; k < n; k++) {
    const y = s + (k * (D - 2 * s)) / n - slim / 2,
      row = Math.min(g.rows - 1, Math.floor((y - s) / g.rowDepth));
    outlines.push([[y, g.frontHeight + row * g.rowRise - 0.01], [y + slim, g.frontHeight + row * g.rowRise - 0.01], [y + slim, at(y + slim) - bar - 1], [y, at(y) - bar - 1]]);
  }
  return outlines;
}

/** The parts of a raised stand under it: a frame along the front and the back under each section, a frame across at each end and each joint. */
function frameSpans(g: Grandstand) {
  const sections = sectionSpans(g),
    last = sections.length - 1;
  // The last frames along reach under the end panel too.
  const along = sections.map(([a, b], i): Vec2 => [a, i === last ? b + STAND.shell : b]);
  const F = STAND.shell,
    pl = STAND.frame.play;
  // Across: just inside each end, and astride each joint.
  const across = [STAND.shell + pl, ...sections.slice(0, -1).map(([, b]) => b - F / 2), g.length - F - pl];
  return { along, across };
}

/** The parts of a grandstand, without geometry: its sections, and the canopy and its posts. */
// any: as validateGrandstand()
export function grandstandLayout(input: any): GrandstandLayout {
  const layout = rowsLayout(input);
  return { ...layout, parts: [...layout.parts, ...standExtraLayout(layout.building)] };
}
// any: as validateGrandstand()
function rowsLayout(input: any): GrandstandLayout {
  const g = validateGrandstand(input);
  if (isBent(g)) return bentLayout(g);
  if (g.build === 'frames') return framedLayout(g);
  if (g.upperTier) {
    const { lower, upper } = tiers(g);
    const below = rowsLayout(lower);
    return { building: g, parts: [...below.parts, ...rowsLayout(upper).parts.map(upperPart)], sections: below.sections };
  }
  const sections = sectionSpans(g);
  const parts: KitPartInfo[] = sections.map((_, i) => ({ id: 'stand-' + (i + 1), name: 'Grandstand section ' + (i + 1) + ' of ' + sections.length, role: 'wall' }));
  parts.push({ id: 'end', name: 'End panel', role: 'wall' });
  if (g.roof === 'canopy') {
    canopySpans(g).forEach((_, i, all) => parts.push({ id: 'canopy-' + (i + 1), name: 'Canopy' + (all.length > 1 ? ' ' + (i + 1) + ' of ' + all.length : ''), role: 'roof' }));
    if (!g.curve) canopySpans(g).forEach((_, i, all) => parts.push({ id: 'fascia-' + (i + 1), name: 'Canopy board' + (all.length > 1 ? ' ' + (i + 1) + ' of ' + all.length : ''), role: 'frame' }));
    postPlaces(g).forEach((_, i) => parts.push({ id: 'post-' + (i + 1), name: 'Canopy post ' + (i + 1), role: 'frame' }));
  }
  if (g.raised > 0) {
    const { along, across } = frameSpans(g);
    along.forEach((_, i) => parts.push({ id: 'frame-front-' + (i + 1), name: 'Frame, front ' + (i + 1), role: 'frame' }, { id: 'frame-back-' + (i + 1), name: 'Frame, back ' + (i + 1), role: 'frame' }));
    across.forEach((_, i) => parts.push({ id: 'frame-' + (i + 1), name: 'Cross frame ' + (i + 1), role: 'frame' }));
  }
  for (const end of stairEnds(g)) parts.push({ id: 'stair-' + end, name: 'Staircase, ' + end, role: 'wall' });
  if (g.railings) sections.forEach((_, i) => parts.push({ id: 'rail-back-' + (i + 1), name: 'Back railing ' + (i + 1), role: 'wall' }));
  const strips: Record<number, number> = {};
  for (const b of seatStrips(g)) {
    const k = (strips[b.row] = (strips[b.row] ?? 0) + 1);
    parts.push({ id: 'seats-' + b.row + '-' + k, name: 'Seats, row ' + b.row + ' ' + k, role: 'frame' });
  }
  // The wooden benches, row by row along it.
  const counts: Record<number, number> = {};
  for (const b of woodBenches(g)) {
    const k = (counts[b.row] = (counts[b.row] ?? 0) + 1);
    for (const key of benchKeys(g)) parts.push({ id: 'bench-' + b.row + '-' + k + '-' + key, name: benchName(key, b.row, k), role: key.startsWith('end') ? 'frame' : 'wall' });
  }
  return { building: g, parts, sections };
}

/** Where the aisles are along the front: [from, to] each, spread evenly. */
export function aisleSpans(g: Grandstand) {
  const out: Vec2[] = [];
  const step = (g.length - g.aisles * STAND.aisle) / (g.aisles + 1);
  for (let k = 0; k < g.aisles; k++) {
    const from = step * (k + 1) + STAND.aisle * k;
    out.push([from, from + STAND.aisle]);
  }
  return out;
}

/**
 * The sections the stand is cut into, as [from, to] along the front: a cut
 * where each aisle begins, so every aisle starts a section and its half
 * steps stand on the plate as it prints; between them as many more as keep
 * a section no longer than sectionLength (along the back for a curve facing
 * in, where it is longest), kept out of the aisles.
 */
export function sectionSpans(g: Grandstand) {
  const longest = g.curve ? (g.curve.facing === 'in' ? (g.curve.radius + standDepth(g)) / g.curve.radius : 1) : 1;
  // Its tab reaches into the next section: that counts too.
  const most = g.sectionLength / longest - STAND.tab[2];
  const aisles = aisleSpans(g);
  const marks = [0, ...aisles.map(([a]) => a), g.length];
  const spans: Vec2[] = [];
  for (let k = 0; k + 1 < marks.length; k++) {
    const [p, q] = [marks[k], marks[k + 1]];
    // A stretch beginning with an aisle: further cuts only after it.
    const after = aisles.find(([a]) => a === p)?.[1] ?? p;
    for (let n = Math.max(1, Math.ceil((q - p) / most - 1e-9)); ; n++) {
      const edges = [p];
      for (let i = 1; i < n; i++) edges.push(Math.max(after + 1, p + (i * (q - p)) / n));
      edges.push(q);
      const pieces = edges.slice(0, -1).map((v, i): Vec2 => [v, edges[i + 1]]);
      if ((pieces.every(([a, b]) => b - a <= most + 1e-9 && b - a > STAND.tab[2] + 1)) || n > 200) {
        spans.push(...pieces);
        break;
      }
    }
  }
  return spans;
}

/** The canopy in pieces no longer than a section. */
export const canopySpans = (g: Grandstand) => sectionSpans(g);
/** Where the canopy posts stand, along the front: at both ends and at every section joint. */
export function postPlaces(g: Grandstand) {
  const spans = sectionSpans(g);
  return [0, ...spans.map(([, b]) => b)].map((at, i, all) => (i === 0 ? at + STAND.post : i === all.length - 1 ? at - STAND.post : at));
}

/**
 * The grandstand, built: each section in its place, x along the front from
 * its left end (for a curve, the arc unrolled onto the curve), y from the
 * front back, z up. Parts as the building kit has them.
 */
/**
 * A stand of frames: the rows as decks, each from its front to its back, its
 * top at the row's height; under each a frame along its front and its back
 * and one across each end, standing on the base board; at an aisle, steps on
 * each deck up to the next. All along x in the sections' pieces.
 */
/** The boards and frames of a framed stand: a low first row, as at a small scale, gets a thinner base board and decks, with a frame between them. */
export function framedSizes(g: Pick<Grandstand, 'frontHeight'>) {
  const f = STAND.framed, k = Math.min(1, g.frontHeight / (f.base + f.deck + 1));
  return { ...f, base: f.base * k, deck: f.deck * k };
}
export function framedRows(g: Grandstand) {
  const s = STAND.shell;
  return Array.from({ length: g.rows }, (_, i) => ({ i, y0: i === 0 ? 0 : s + i * g.rowDepth, y1: s + (i + 1) * g.rowDepth, z: g.frontHeight + i * g.rowRise }));
}
/** A stand of frames in pieces along it: its decks and frames print flat, so only as many as the plate needs. */
const framedSpans = (g: Grandstand) => {
  const n = Math.max(1, Math.ceil(g.length / STAND.framed.longest - 1e-9));
  return Array.from({ length: n }, (_, i): Vec2 => [(i * g.length) / n, ((i + 1) * g.length) / n]);
};
function framedLayout(g: Grandstand): GrandstandLayout {
  const sections = framedSpans(g);
  const n = sections.length;
  const k = (i: number) => (n > 1 ? ' ' + (i + 1) + ' of ' + n : '');
  const parts = sections.map((_, i) => ({ id: 'base-' + (i + 1), name: 'Base board' + k(i), role: 'buildingBase' }));
  for (const r of framedRows(g)) {
    sections.forEach((_, i) => parts.push({ id: 'deck-' + (r.i + 1) + '-' + (i + 1), name: 'Deck, row ' + (r.i + 1) + k(i), role: 'floor' }));
    for (const side of ['front', 'back']) sections.forEach((_, i) => parts.push({ id: 'frame-' + (r.i + 1) + '-' + side + '-' + (i + 1), name: 'Frame, row ' + (r.i + 1) + ', ' + side + k(i), role: 'frame' }));
    for (const end of ['left', 'right']) parts.push({ id: 'frame-' + (r.i + 1) + '-' + end, name: 'Frame, row ' + (r.i + 1) + ', ' + end, role: 'frame' });
  }
  // Rows a single step apart have none between them (buildFramed).
  if (g.rowRise > STAND.framed.step[0] + 1e-9) aisleSpans(g).forEach((_, a) => {
    for (let i = 0; i + 1 < g.rows; i++) parts.push({ id: 'steps-' + (a + 1) + '-' + (i + 1), name: 'Steps, aisle ' + (a + 1) + ', row ' + (i + 1) + ' to ' + (i + 2), role: 'wall' });
  });
  const counts: Record<number, number> = {};
  for (const b of woodBenches(g)) {
    const c = (counts[b.row] = (counts[b.row] ?? 0) + 1);
    for (const key of benchKeys(g)) parts.push({ id: 'bench-' + b.row + '-' + c + '-' + key, name: benchName(key, b.row, c), role: key.startsWith('end') ? 'frame' : 'wall' });
  }
  return { building: g, parts, sections };
}
function buildFramed(wasm: Wasm, g: Grandstand) {
  const { Manifold } = wasm;
  const temp: Deletable[] = [];
  const own: Own = (m) => (temp.push(m), m);
  const { box, poly, sweep, truss } = kitShapes(wasm, own);
  const F = framedSizes(g),
    W = STAND.wood;
  const sections = framedSpans(g);
  const L = g.length,
    D = standDepth(g) - STAND.shell; // the back of the last row
  const parts: KitPart[] = [];
  try {
    const zb = F.base;
    // The base board under it all.
    sections.forEach(([a, c], i) => parts.push({ id: 'base-' + (i + 1), name: 'Base board' + (sections.length > 1 ? ' ' + (i + 1) + ' of ' + sections.length : ''), role: 'buildingBase', solid: box(a, 0, 0, c, D, zb), lie: [0, 0, 0], apart: [0, 0, -10] }));
    const k = (i: number) => (sections.length > 1 ? ' ' + (i + 1) + ' of ' + sections.length : '');
    // A frame between u0 and u1 (along it), from the base board to under a deck: braced if it is high enough, a board if not.
    const frameCs = (len: number, high: number) => (high >= F.truss ? truss(len, high, { member: F.member, brace: F.brace, bay: F.bay, tab: [2, 0] }).shape : poly([[0, 0], [len, 0], [len, high], [0, high]]));
    const [pw, gw, gd] = W.plank;
    for (const r of framedRows(g)) {
      const under = r.z - F.deck,
        high = under - zb;
      // The deck: planks along the row, a groove between each two; it prints the right way up.
      sections.forEach(([a, c], i) => {
        let deck = box(a, r.y0, under, c, r.y1, r.z);
        const grooves: Manifold[] = [];
        for (let y = r.y0 + pw; y < r.y1 - 1; y += pw) grooves.push(box(a - 1, y - gw / 2, r.z - gd, c + 1, y + gw / 2, r.z + 1));
        if (grooves.length) deck = own(deck.subtract(own(Manifold.union(grooves))));
        parts.push({ id: 'deck-' + (r.i + 1) + '-' + (i + 1), name: 'Deck, row ' + (r.i + 1) + k(i), role: 'floor', solid: deck, lie: [0, 0, 0], apart: [0, 0, 12 + r.i * 6] });
        // Along its front and its back, inside its ends.
        for (const [side, y0, out] of [['front', r.y0, [0, -1, 0]], ['back', r.y1 - F.frame, [0, 1, 0]]] as [string, number, Vec3][]) {
          const a0 = i === 0 ? a + F.frame : a,
            c0 = i === sections.length - 1 ? c - F.frame : c;
          const solid = sweep(frameCs(c0 - a0, high), [1, 0, 0], [0, 0, 1], [a0, y0, zb], [0, 1, 0], 0, F.frame);
          parts.push({ id: 'frame-' + (r.i + 1) + '-' + side + '-' + (i + 1), name: 'Frame, row ' + (r.i + 1) + ', ' + side + k(i), role: 'frame', solid, outward: out, apart: [0, out[1] * 6, 0] });
        }
      });
      // Across each end, from front to back of the deck.
      for (const [end, x0, out] of [['left', 0, [-1, 0, 0]], ['right', L - F.frame, [1, 0, 0]]] as [string, number, Vec3][]) {
        const solid = sweep(frameCs(r.y1 - r.y0, high), [0, 1, 0], [0, 0, 1], [x0, r.y0, zb], [1, 0, 0], 0, F.frame);
        parts.push({ id: 'frame-' + (r.i + 1) + '-' + end, name: 'Frame, row ' + (r.i + 1) + ', ' + end, role: 'frame', solid, outward: out, apart: [out[0] * 6, 0, 0] });
      }
    }
    // At an aisle, steps on each deck at its back, up to the next deck; each prints on its side.
    const rows = framedRows(g),
      [rise, tread] = F.step;
    aisleSpans(g).forEach(([p, q], a) => {
      for (let i = 0; i + 1 < rows.length; i++) {
        const lo = rows[i],
          hi = rows[i + 1];
        const n = Math.max(1, Math.ceil((hi.z - lo.z) / rise - 1e-9)),
          h = (hi.z - lo.z) / n;
        // The steps in (y, z): n - 1 steps up towards the next deck, against its front frame; the next deck is the last step.
        const yb = hi.y0;
        const outline: Ring = [[yb - (n - 1) * tread, lo.z]];
        for (let j = 1; j < n; j++) outline.push([yb - (n - j) * tread, lo.z + j * h], [yb - (n - j - 1) * tread, lo.z + j * h]);
        outline.push([yb, lo.z]);
        if (n < 2) continue;
        const solid = sweep(poly(outline), [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], p + 1, q - 1);
        parts.push({ id: 'steps-' + (a + 1) + '-' + (i + 1), name: 'Steps, aisle ' + (a + 1) + ', row ' + (i + 1) + ' to ' + (i + 2), role: 'wall', solid, outward: [-1, 0, 0], apart: [0, -6, 6] });
      }
    });
    // The wooden benches on the decks.
    const counts: Record<number, number> = {};
    for (const b of woodBenches(g)) {
      const c = (counts[b.row] = (counts[b.row] ?? 0) + 1);
      for (const q of benchPieces(wasm, own, g, b))
        parts.push({ id: 'bench-' + b.row + '-' + c + '-' + q.key, name: benchName(q.key, b.row, c), role: q.key.startsWith('end') ? 'frame' : 'wall', solid: q.solid, ...q.pose });
    }
    const order = framedLayout(g).parts.map((p) => p.id);
    parts.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id));
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const m of temp) if (!keep.has(m)) m.delete();
    return parts;
  } catch (e) {
    for (const m of temp) m.delete();
    throw e;
  }
}

/** The cross-sections of a stand's shell in (y, z): with its benches, bare for an aisle and the half steps on it, and closed for an end. */
export function standProfiles(wasm: Wasm, own: Own, g: Grandstand) {
  const { CrossSection } = wasm;
  const cs = (rects: number[][]) => own(new CrossSection(rects.map(([a, b, c, d]): Ring => [[a, b], [c, b], [c, d], [a, d]]), 'Positive'));
  // The shell with its benches; or, for an aisle, bare: its half steps are added each on its own.
  // The grooves between the planks of the rows, cut from the top of each.
  const grooved = (section: CrossSection, p: StandProfile) => (p.grooves.length ? own(section.subtract(own(new CrossSection(p.grooves.map((t) => [t[0], t[1], t[2]]), 'NonZero')))) : section);
  // The boards of its back wall: on its inside over the last row, and cut from its outside.
  const lapped = backBoards(g, wallTop(g));
  const boarded = (section: CrossSection) => (g.backWall === 'boards' ? own(own(section.add(own(CrossSection.union(lapped.add.map(poly))))).subtract(own(CrossSection.union(lapped.cut.map(poly))))) : section);
  const { poly } = kitShapes(wasm, own);
  const shape = (aisle: boolean, withTop = true) => {
    const p = profile(g, aisle);
    let section = p.hollow.length ? own(cs(p.solid).subtract(cs(p.hollow))) : cs(p.solid);
    section = grooved(section, p);
    if (withTop && p.top.length) section = own(section.add(cs(p.top)));
    return boarded(section);
  };
  const halfSteps = profile(g, true).top;
  const plain = shape(false),
    bare = shape(true, false);
  // The profile closed, for the ends: the shell without its hollow; with
  // its side railing, where there is no staircase at that end.
  const closedFor = (end: string) => {
    const p = profile(g, false);
    let c = grooved(cs(p.solid), p);
    if (p.top.length) c = own(c.add(cs(p.top)));
    c = boarded(c);
    if (g.railings && !stairEnds(g).includes(end)) c = own(c.add(own(CrossSection.union(sideRail(g).map(poly)))));
    return c;
  };
  return { cs, plain, bare, halfSteps, closedFor };
}

/** The staircase up the left end of a stand, beside it: x from minus its width to 0. */
export function staircase(wasm: Wasm, own: Own, g: Grandstand) {
  const { Manifold } = wasm,
    { poly, sweep } = kitShapes(wasm, own),
    D = standDepth(g);
  const { top, steps, rise, tread: t, y0 } = standStair(g);
  const { width: S, slab, post, wall: [pt, ph] } = STAND.stair;
  const outline: Ring = [[D, top], [y0 + (steps - 1) * t, top]];
  for (let k = steps - 1; k >= 1; k--) outline.push([y0 + k * t, k * rise], [y0 + (k - 1) * t, k * rise]);
  // Under the steps a slab, as thick as `slab` square to them, up to the post under the top.
  const slope = rise / t,
    drop = slab * Math.hypot(1, slope);
  const zUnder = top - slab,
    yPost = D - post;
  const foot = y0 + drop / slope,
    meet = Math.min(y0 + (zUnder + drop) / slope, yPost);
  outline.push([y0, 0], [foot, 0], [meet, zUnder], [yPost, zUnder], [yPost, 0], [D, 0]);
  const steps2d = poly(outline);
  // Its wall follows the slab under the steps, open below it as they are.
  const side = poly([[y0, 0], [foot, 0], [meet, zUnder], [yPost, zUnder], [yPost, 0], [D, 0], [D, top + ph], [y0 + (steps - 1) * t, top + ph], [y0, rise + ph]]);
  const open = railingOpenings(wasm, own, 'bars', [[y0, rise], [y0 + (steps - 1) * t, top], [D, top]], { height: ph, band: 2, post: 3 });
  return own(Manifold.union([sweep(steps2d, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -S + pt - 0.01, 0), sweep(open ? own(side.subtract(open)) : side, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -S, -S + pt)]));
}

/** A strip of single seats on a row, swept by `run`: straight, or round a curve of radius R (0 for none). */
export function seatStrip(wasm: Wasm, own: Own, g: Grandstand, b: WoodBench, run: (section: CrossSection, x0: number, x1: number) => Manifold, R = 0): Manifold {
  const { Manifold } = wasm,
    { poly } = kitShapes(wasm, own),
    C = STAND.chair;
  const cs = ([[y0, z0, y1, z1]]: number[][]) => poly([[y0, z0], [y1, z0], [y1, z1], [y0, z1]]);
  const { y0, z0 } = b,
    y1 = y0 + C.depth,
    zb = z0 + Math.max(C.back, b.row < g.rows ? g.rowRise + C.above : 0);
  // On a curve the length is measured along the front; the seats are as wide where they stand.
  const k1 = R ? R / (g.curve!.facing === 'in' ? R + y0 : R - y0) : 1;
  const n = Math.max(1, Math.round((b.x1 - b.x0) / (C.pitch * k1))),
    step = (b.x1 - b.x0) / n,
    half = (C.gap * k1) / 2;
  const seat = poly([[y0 + C.toe, z0], [y1, z0], [y1, zb], [y1 - C.thick, zb], [y1 - C.thick - 0.7, z0 + C.pan - 0.6], [y0 + 1, z0 + C.pan], [y0, z0 + C.pan - 0.8], [y0, z0 + C.toe]]);
  const bits = [run(cs([[y0 + C.toe, z0, y1, z0 + C.base]]), b.x0, b.x1)];
  for (let i = 0; i < n; i++) {
    const u0 = b.x0 + i * step + half,
      u1 = b.x0 + (i + 1) * step - half;
    let one = run(seat, u0, u1);
    for (const [u, d] of [[u0, 1], [u1, -1]] as const) {
      const a = R ? u / R : 0;
      const n3: Vec3 = R ? [-Math.sin(a) * d, Math.cos(a) * d, -1] : [d, 0, -1];
      one = own(one.trimByPlane(n3, ((R ? 0 : d * u) + C.corner - zb) / Math.SQRT2));
    }
    bits.push(one);
  }
  return own(Manifold.union(bits));
}

/** A part of the upper tier: its id and name marked so. */
export const upperPart = <T extends KitPartInfo,>(p: T) => ({ ...p, id: 'upper-' + p.id, name: 'Upper tier, ' + p.name[0].toLowerCase() + p.name.slice(1) });

// any: as validateGrandstand()
export function buildGrandstand(wasm: Wasm, input: any): KitPart[] {
  const parts = buildRows(wasm, input);
  try {
    return [...parts, ...buildStandExtras(wasm, validateGrandstand(input))];
  } catch (e) {
    for (const p of parts) p.solid.delete();
    throw e;
  }
}
// any: as validateGrandstand()
function buildRows(wasm: Wasm, input: any): KitPart[] {
  const { Manifold, CrossSection } = wasm;
  const { building: g, sections } = rowsLayout(input);
  if (isBent(g)) return buildBent(wasm, g);
  if (g.build === 'frames') return buildFramed(wasm, g);
  if (g.upperTier) {
    const { lower, upper, behind } = tiers(g);
    const below = buildRows(wasm, lower);
    let above: KitPart[];
    try {
      above = buildRows(wasm, upper);
    } catch (e) {
      for (const p of below) p.solid.delete();
      throw e;
    }
    // The upper tier behind the lower one, set apart further back when the parts are spread.
    return [
      ...below,
      ...above.map((p): KitPart => {
        const solid = p.solid.translate([0, behind, 0]);
        p.solid.delete();
        return { ...upperPart(p), solid, apart: [p.apart?.[0] ?? 0, (p.apart?.[1] ?? 0) + 30, p.apart?.[2] ?? 0] };
      }),
    ];
  }
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const parts: KitPart[] = [];
  try {
    const { sweep, truss, railing } = kitShapes(wasm, own);
    const { cs, plain, bare, halfSteps, closedFor } = standProfiles(wasm, own, g);
    const closedStart = closedFor('left'),
      closedEnd = closedFor('right');
    // Raised: the shell and all on it stand on the frames.
    const up = (m: Manifold) => (g.raised ? own(m.translate([0, 0, g.raised])) : m);
    const aisles = aisleSpans(g);
    const D = standDepth(g),
      H = wallTop(g);
    // The stretches of one section: seats and aisles, each its own profile.
    const stretches = ([a, b]: Vec2) => {
      const out: [number, number, boolean][] = [];
      let at = a;
      for (const [p, q] of aisles) {
        if (q <= a || p >= b) continue;
        if (p > at) out.push([at, p, false]);
        out.push([Math.max(p, a), Math.min(q, b), true]);
        at = Math.min(q, b);
      }
      if (at < b) out.push([at, b, false]);
      return out;
    };
    // A straight run of the profile from x0 to x1: the profile in (y, z), along x.
    const straightRun = (section: CrossSection, x0: number, x1: number) =>
      own(own(section.extrude(x1 - x0)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1]));
    // On a curve: the profile in (r, z) turned round the centre through the
    // angle of the stretch. Facing in, the front is at the radius; facing
    // out, the back is, and the profile is mirrored.
    const R = g.curve?.radius ?? 0;
    const radial = (section: CrossSection) => {
      if (g.curve!.facing === 'in') return own(section.translate([R, 0]));
      return own(own(section.mirror([1, 0])).translate([R, 0]));
    };
    const curvedRun = (section: CrossSection, x0: number, x1: number) => {
      const deg = ((x1 - x0) / R) * (180 / Math.PI);
      const swept = own(Manifold.revolve(radial(section), Math.max(3, Math.ceil(deg / 2)), deg));
      return own(swept.rotate([0, 0, (x0 / R) * (180 / Math.PI)]));
    };
    const run = g.curve ? curvedRun : straightRun;
    // The tabs that join one section to the next: in the back wall and in
    // the parapet, reaching from the end of a section into the next.
    const [tt, th, tl] = STAND.tab,
      pl = STAND.tabPlay;
    // A low front wall takes a shorter tab, or none.
    const fw = frontWall(g),
      fth = Math.min(th, fw - 3);
    const tabProfile = (grow: number) => {
      const [f0, f1] = tabInWall(STAND.shell, tt, pl, grow), [b0, b1] = tabInWall(STAND.shell, tt, pl, grow, g.backWall === 'boards' ? boardSizes().cut : 0, g.backWall === 'boards' ? boardSizes().bevel + 0.05 : 0);
      return cs([
        ...(fth >= 3 ? [[f0, fw / 2 - fth / 2 - grow, f1, fw / 2 + fth / 2 + grow]] : []),
        [D - b1, H / 2 - th / 2 - grow, D - b0, H / 2 + th / 2 + grow],
      ]);
    };
    // Panels sunk in the outside of the front and the back wall, between piers.
    // It prints on its end, so a panel shallows out towards its far side.
    const { sunk: deep, edge, pier, wide: most, high: tall } = STAND.panel;
    const panelsOf = (a: number, b: number) => {
      const cuts: Manifold[] = [];
      const n = Math.max(1, Math.round((b - a) / most)),
        step = (b - a) / n;
      for (const [front, top] of [[true, fw], [false, H]] as const) {
        if (STAND.shell - deep < 0.8 || top - 2 * edge < 4 || step - pier < 6 || (!front && g.backWall === 'boards')) continue;
        const rows = Math.max(1, Math.round((top - edge) / tall)),
          up = (top - edge) / rows;
        for (let k = 0; k < n; k++)
          for (let r = 0; r < rows; r++)
            {
              const z0 = edge + r * up,
                z1 = z0 + up - edge,
                far = a + (k + 1) * step - pier / 2;
              if (underSign(g, front, 0, [a + k * step + pier / 2, far], [z0, z1])) continue;
              // Its far side slopes out, steeper than 45° as it prints, from the edge it has on the face of the wall.
              const cut = run(cs([front ? [-1, z0, deep, z1] : [D - deep, z0, D + 1, z1]]), a + k * step + pier / 2, far + 1);
              const at = g.curve ? far / R : 0,
                along = g.curve ? [-Math.sin(at), Math.cos(at)] : [1, 0],
                side = g.curve ? (g.curve.facing === 'in' ? 1 : -1) : 1, // which way back is, out from the middle of the curve
                back = g.curve ? [side * Math.cos(at), side * Math.sin(at)] : [0, 1],
                reach = g.curve ? R + side * (front ? 0 : D) : 0,
                edgeAt = g.curve ? [reach * Math.cos(at), reach * Math.sin(at)] : [far, front ? 0 : D],
                into = front ? 1 : -1,
                len = Math.hypot(0.5, 1);
              const n: Vec3 = [(-0.5 * along[0] - into * back[0]) / len, (-0.5 * along[1] - into * back[1]) / len, 0];
              cuts.push(own(cut.trimByPlane(n, n[0] * edgeAt[0] + n[1] * edgeAt[1])));
            }
      }
      return cuts;
    };
    const tabs = tabProfile(0),
      sockets = tabProfile(pl);
    sections.forEach(([a, b], i) => {
      // An aisle: the bare rows, and on each a half step. A section prints
      // standing on its start, and every aisle begins a section, so its half
      // steps stand on the plate. Benches with backs beginning again after an
      // aisle would stand out over it: each begins with a 45° slope.
      const slopedRun = (tops: number[][]) => (p: number, q: number, from = p) => {
        const pieces = [run(bare, p, q)];
        for (const [y0, z0, y1, z1] of tops) {
          let step = run(cs([[y0, z0, y1, z1]]), p, q);
          if (g.curve) {
            const th = from / R;
            step = own(step.trimByPlane([-Math.sin(th), Math.cos(th), -1], -z0 / Math.SQRT2));
          } else step = own(step.trimByPlane([1, 0, -1], (from - z0) / Math.SQRT2));
          if (!step.isEmpty()) pieces.push(step);
        }
        return own(Manifold.union(pieces));
      };
      const aisleRun = (p: number, q: number) => own(Manifold.union([run(bare, p, q), ...halfSteps.map(([y0, z0, y1, z1]) => run(cs([[y0, z0, y1, z1]]), p, q))])),
        benchRun = slopedRun(profile(g, false).top);
      // Each stretch overlaps the next a hair, so on a curve two never meet face to face.
      const eps = 0.02;
      let body = own(
        Manifold.union(stretches([a, b]).map(([p, q, aisle]) => {
          const p0 = p > a ? p - eps : p,
            q0 = q < b ? q + eps : q;
          if (aisle) return aisleRun(p0, q0);
          // After an aisle (a stretch that does not begin the section), backs would stand out over it.
          return g.backrests && g.benchStyle === 'block' && p > a ? benchRun(p0, q0, p) : run(plain, p0, q0);
        })),
      );
      const sunk = panelsOf(a, b);
      if (sunk.length) body = own(body.subtract(own(Manifold.union(sunk))));
      if (i < sections.length - 1) body = own(body.add(run(tabs, b - 0.01, b + tl)));
      if (i > 0) body = own(body.subtract(run(sockets, a - 0.01, a + tl + 0.2)));
      // The first section is closed at its start, the end it prints on.
      if (i === 0) body = own(body.add(run(closedStart, a, a + STAND.shell)));
      // Where a slope meets a facet of a curve it can leave a speck of nothing: only the section is kept.
      const bodies = body.decompose();
      if (bodies.length > 1) {
        const kept = bodies.filter((piece) => piece.volume() > 1);
        for (const piece of bodies) if (!kept.includes(piece)) piece.delete();
        kept.forEach(own);
        body = kept.length === 1 ? kept[0] : own(Manifold.union(kept));
      } else bodies[0].delete();
      // It prints standing on its end: on a curve, its start turned to lie on the plate.
      const startDeg = g.curve ? (a / R) * (180 / Math.PI) : 0;
      parts.push({
        id: 'stand-' + (i + 1),
        name: 'Grandstand section ' + (i + 1) + ' of ' + sections.length,
        role: 'wall',
        solid: up(body),
        // Straight: its start face down. Curved: turned so its start lies along x, then stood up on it.
        ...(g.curve ? { turn: [-startDeg, 90] } : { lie: [0, -90, 0] }),
        apart: g.curve ? [0, 0, 0] : [i * 8, 0, 0],
      });
    });
    // The far end closed by a panel of its own, glued on: printed on the
    // section it would have to bridge the hollow, so it prints flat.
    {
      const end = up(run(closedEnd, g.length, g.length + STAND.shell));
      const endDeg = g.curve ? (g.length / R) * (180 / Math.PI) : 0;
      parts.push({ id: 'end', name: 'End panel', role: 'wall', solid: end, ...(g.curve ? { turn: [-endDeg, 90] } : { lie: [0, -90, 0] }), apart: g.curve ? [0, 0, 0] : [16, 0, 0] });
    }
    // The canopy: a plate over the rows on posts at the back, held by the back wall.
    if (g.roof === 'canopy') {
      const zTop = standHeight(g),
        front = -STAND.reach;
      const roofCs = cs([[front, zTop, D, zTop + STAND.roof]]);
      canopySpans(g).forEach(([a, b], i, all) => {
        let plate = run(roofCs, a, b);
        if (g.seams) {
          // Seams front to back, on its top as it prints; one at each end of a piece.
          const seam = cs([[front, zTop + STAND.roof - 0.2, D, zTop + STAND.roof + 0.9]]), n = Math.max(1, Math.round((b - a) / 14));
          plate = own(Manifold.union([plate, ...Array.from({ length: n + 1 }, (_, k) => a + ((b - a - 1.6) * k) / n).map((u) => run(seam, u, u + 1.6))]));
        }
        parts.push({ id: 'canopy-' + (i + 1), name: 'Canopy' + (all.length > 1 ? ' ' + (i + 1) + ' of ' + all.length : ''), role: 'roof', solid: plate, lie: [0, 0, 0], apart: [0, 0, 30] });
      });
      // Posts under the front edge of the canopy, standing on the table in front of the parapet.
      // Clear of the wall behind them, also where posts as thick as they print leave little room.
      const y0 = Math.min(front + 1, -STAND.post - 0.4), postCs = cs([[y0, 0, y0 + STAND.post, zTop]]);
      const places = postPlaces(g);
      places.forEach((at, i) => {
        let post = run(postCs, at - STAND.post / 2, at + STAND.post / 2);
        // A brace up to the canopy each side, where it reaches: the post still prints flat.
        const [reach, bw] = STAND.knee,
          t2 = STAND.post / 2;
        if (!g.curve && zTop > 3 * reach && g.trusses === 'none')
          for (const d of [-1, 1]) {
            if (at + d * (t2 + reach) < 0 || at + d * (t2 + reach) > g.length + STAND.shell) continue;
            // Nor where it would cross the brace of a post close by.
            if (places.some((o) => (o - at) * d > 0.01 && (o - at) * d < 2 * (t2 + reach) + 0.4)) continue;
            const e = bw * Math.SQRT2;
            const knee: Ring = [[at + d * (t2 - 0.5), zTop - reach - 0.5], [at + d * (t2 + reach), zTop], [at + d * (t2 + reach - e), zTop], [at + d * (t2 - 0.5), zTop - reach - 0.5 + e]];
            post = own(post.add(sweep(knee, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y0, y0 + STAND.post)));
          }
        parts.push({ id: 'post-' + (i + 1), name: 'Canopy post ' + (i + 1), role: 'frame', solid: post, ...(g.curve ? { lie: [0, 90, 0] as Vec3 } : { outward: [0, -1, 0] as Vec3 }), apart: [0, -20, 15] });
      });
      // A board along the front edge of the canopy, a line sunk along it.
      if (!g.curve) {
        const [fh, ft] = STAND.fascia;
        canopySpans(g).forEach(([a, b], i, all) => {
          const top = zTop + STAND.roof + (g.seams ? 0.9 : 0);
          const board = own(sweep([[a, top - fh], [b, top - fh], [b, top], [a, top]], [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], front - ft, front).subtract(own(Manifold.union([1.6, fh - 2.4].map((z) => sweep([[a - 1, top - fh + z], [b + 1, top - fh + z], [b + 1, top - fh + z + 0.8], [a - 1, top - fh + z + 0.8]], [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], front - ft - 1, front - ft + Math.min(0.6, ft / 2)))))));
          parts.push({ id: 'fascia-' + (i + 1), name: 'Canopy board' + (all.length > 1 ? ' ' + (i + 1) + ' of ' + all.length : ''), role: 'frame', solid: board, outward: [0, -1, 0], apart: [0, -12, 30] });
        });
      }
    }
    const s = STAND.shell;
    // The frames of a raised stand: braced, printing flat. Along the front
    // and the back under the parapet and the back wall; across, standing
    // between them, each with its top in the hollow of the shell, which holds it square.
    if (g.raised > 0) {
      const { member, brace, bay, play } = STAND.frame;
      const frame = (len: number) => truss(len, g.raised, { member, brace, bay, tab: [2, 0] }).shape;
      const { along, across } = frameSpans(g);
      along.forEach(([a, b], i) => {
        const shape = frame(b - a);
        parts.push({ id: 'frame-front-' + (i + 1), name: 'Frame, front ' + (i + 1), role: 'frame', solid: sweep(shape, [1, 0, 0], [0, 0, 1], [a, 0, 0], [0, 1, 0], 0, s), outward: [0, -1, 0], apart: [0, -15, 0] });
        parts.push({ id: 'frame-back-' + (i + 1), name: 'Frame, back ' + (i + 1), role: 'frame', solid: sweep(shape, [1, 0, 0], [0, 0, 1], [a, D - s, 0], [0, 1, 0], 0, s), outward: [0, 1, 0], apart: [0, 15, 0] });
      });
      const hollow = profile(g, false).hollow.map(([y0, z0, y1, z1]) => [y0, Math.max(z0, -1) + g.raised, y1, z1 + g.raised]);
      // Notched where a tab between two sections stands in past a thin wall.
      const plug = own(own(cs(hollow).offset(-play, 'Miter')).subtract(own(tabProfile(pl).translate([0, g.raised]))));
      const cross = own(CrossSection.union([own(frame(D - 2 * s).translate([s, 0])), plug]));
      across.forEach((x, i) => {
        parts.push({ id: 'frame-' + (i + 1), name: 'Cross frame ' + (i + 1), role: 'frame', solid: sweep(cross, [0, 1, 0], [0, 0, 1], [x, 0, 0], [1, 0, 0], 0, s), outward: [-1, 0, 0], apart: [0, 0, -10] });
      });
    }
    // A staircase up an end, from the table to the last row: steps on a
    // slab, a post under the top, a wall on its outer side. Its profile in
    // (y, z), swept across its width; it prints on its side.
    if (stairEnds(g).length) {
      const left = staircase(wasm, own, g);
      for (const end of stairEnds(g)) {
        const right = end === 'right';
        const solid = right ? own(own(left.mirror([1, 0, 0])).translate([g.length + s, 0, 0])) : left;
        parts.push({ id: 'stair-' + end, name: 'Staircase, ' + end, role: 'wall', solid, outward: [right ? -1 : 1, 0, 0], apart: [right ? 20 : -20, 0, 0] });
      }
    }
    // The back railing: a panel per section glued on the back of the back
    // wall, its band down the wall, rising above it as high as the side railings.
    if (g.railings) {
      const { height: RH, bar, glue } = STAND.rail;
      const spec = { thick: bar, band: glue, post: 3, height: glue + RH, tab: 0.01 };
      const last = sections.length - 1;
      sections.forEach(([a, b], i) => {
        const len = (i === last ? b + s : b) - a;
        const { panel } = railing({ from: [a, D + bar], dir: [1, 0], len, inward: [0, -1], z: standHeight(g) - glue, inset: 0, spec });
        parts.push({ id: 'rail-back-' + (i + 1), name: 'Back railing ' + (i + 1), role: 'wall', solid: panel, outward: [0, 1, 0], apart: [0, 15, 10] });
      });
    }
    // The strips of seats: a base, and on it a seat every pitch, its back rounded off at the corners; printed as they stand.
    {
      const count: Record<number, number> = {};
      for (const b of seatStrips(g)) {
        const k = (count[b.row] = (count[b.row] ?? 0) + 1);
        const strip = seatStrip(wasm, own, g, b, run, R);
        parts.push({ id: 'seats-' + b.row + '-' + k, name: 'Seats, row ' + b.row + ' ' + k, role: 'frame', solid: strip, lie: [0, 0, 0], apart: [0, 0, 14] });
      }
    }
    // The wooden benches: planked seat and back on two end frames each, standing on the rows.
    {
      const counts: Record<number, number> = {};
      for (const b of woodBenches(g)) {
        const k = (counts[b.row] = (counts[b.row] ?? 0) + 1);
        for (const q of benchPieces(wasm, own, g, b))
          parts.push({ id: 'bench-' + b.row + '-' + k + '-' + q.key, name: benchName(q.key, b.row, k), role: q.key.startsWith('end') ? 'frame' : 'wall', solid: q.solid, ...q.pose });
      }
    }
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const x of temp) if (!keep.has(x)) x.delete();
    return parts;
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }
}
