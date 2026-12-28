// Shaped building kits: a rectangle, an L, U or T, an octagon or a round
// building of many sides, or an outline drawn wall by wall at any angle. Wall
// identities follow the boundary, including re-entrant corners. Storeys stand
// one on another, each on a floor with a groove for its walls; the roof on
// top is flat, or a hip roof over any outline, round courtyards too, its
// hips and valleys from the plan's straight skeleton; or a dome.
// This generator is deliberately separate from the existing rectangular/storey schema.
import { kitShapes } from './kit-shapes.ts';
import { straightSkeleton, type SkeletonFace } from './straight-skeleton.ts';
import { hasFlatFrame, hasSash, shellSash, SHELL_FINISH_DEFAULTS, SHELL_OPENING_KEYS, SHELL_TEXTURE_DEFAULTS, checkShellFinish, checkShellOpening, checkShellTexture, finishShellWall, shellExtras, shellFrame, shellHole, trimOf } from './shell-details.ts';
import { checkShellTrims, shellTrims } from './trim-shell.ts';
import { edgedRoof } from './trim-roof.ts';
import { trimsOut, type TrimStrip } from './trim-strips.ts';
import { SHELL_CORNICES, SHELL_DETAIL_DEFAULTS, checkShellDetail, corniceFits, dressPanel, feltRoof, shellStones } from './shell-trim.ts';
import type { RoofEdge, ShellDetail } from './shell-trim.ts';
import { breakShellWall, buildShellHeaps, checkShellBreaks, inZone, keptWhole, shellHeaps, type BreakRoom, type ShellBreak, type ShellHeap } from './shell-breaks.ts';
import { DETAIL } from './detail-sizes.ts';
import { overOf, sideOf, underOf } from './opening-shapes.ts';
import { ACCENT_MARK, checkFloor, floorFinish, painted, tagged } from './building-texture.ts';
import { LETTERING, checkText, fitHeight, letterDepth, textShape, textWidth } from './lettering.ts';
import polygonClipping from 'polygon-clipping';
import { PROP_GAP, checkPropList, placeProp, propFootprint, propOf, propPartIds, type PlacedProp } from './props.ts';
import type { Finish, TextureSettings } from './building-texture.ts';
import type { ShellOpening, ShellWall } from './shell-details.ts';
import type { KitPartInfo } from './container-crane.ts';
import { LEAST, THICKNESS_RANGE, detailScale, kindThickness, thicknessTable } from './thickness.ts';
import type { PlateSize } from './drive-through.ts';
import type { KitPart } from './building.ts';
import type { Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

/** An outline as its corners follow from: a shape and its sizes, or drawn corners. */
export interface FootprintOutline {
  shape: string;
  width: number;
  depth: number;
  /** The L, U and T only. */
  wing?: number;
  sides?: number;
  points?: Ring | null;
}
/** A courtyard on the plan, checked: a shape, its place and size; a drawn one its corners too. */
export interface Courtyard {
  shape?: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  sides?: number;
  points?: Ring;
}
/** A storey above the ground floor, checked. */
export interface FootprintUpper extends Finish {
  height: number;
  jetty: number;
  /** Its floor, or '' for the same as the rest of the building. */
  floorTexture: string;
  openings: ShellOpening[];
  /** Trim strips and raised panels; not there without any. */
  trims?: TrimStrip[];
  /** Broken pieces of its walls; not there without any. */
  damage?: ShellBreak[];
}
/** A shaped building (kind 'footprint'), checked. */
export interface Footprint extends TextureSettings, Finish, ShellDetail {
  /** The floors between the storeys stand out as a band; a cornice on the top storey (SHELL_CORNICES). */
  bands: boolean;
  cornice: string;
  /** Trim strips and raised panels of the ground floor; not there without any. */
  trims?: TrimStrip[];
  /** Broken pieces of the ground floor's walls; not there without any. */
  damage?: ShellBreak[];
  kind: 'footprint';
  shape: string;
  width: number;
  depth: number;
  wing: number;
  sides: number;
  height: number;
  baseHeight: number;
  wall: number;
  play: number;
  roof: number;
  overhang: number;
  roofShape: string;
  pitch: number;
  domeRise: number;
  /** A dome's skin: 'smooth'; 'ribs' from its foot to its top; 'panels', ribs and rings between them. */
  domeStyle: string;
  /** A lantern on top of a dome: a glazed drum under a pointed cap. */
  lantern: boolean;
  /** Two steps on a flat roof, set in from its edge, their rims in the colour of the trim. */
  crown: boolean;
  /** Letters on a board standing on a flat roof. */
  roofText: string;
  teeth: number;
  /** A hip roof's ridges all as high, wider wings sloping a little less: every hip runs corner to corner. */
  levelRidges: boolean;
  points: Ring | null;
  floorTexture: string;
  openings: ShellOpening[];
  upper: FootprintUpper[];
  props: Required<PlacedProp>[];
  courtyards: Courtyard[];
}
/** A storey of a shaped building, ground floor first: its settings, number, floor, top, how far it stands out, and its id suffix and label. */
export interface ShapedStorey extends Finish {
  height: number;
  openings: ShellOpening[];
  trims?: TrimStrip[];
  damage?: ShellBreak[];
  jetty?: number;
  /** Its floor: its own, or the building's. */
  floorTexture: string;
  n: number;
  floor: number;
  top: number;
  out: number;
  suffix: string;
  label: string;
}
/** A wall of a shaped building: its frame and length, its name, which ring and which side of it. */
export interface FootprintWall extends ShellWall {
  name: string;
  ring: number;
  index: number;
  end: Vec2;
}

export const FOOTPRINT_DEFAULTS = Object.freeze({ kind: 'footprint', shape: 'L', width: 220, depth: 180, wing: 80, sides: 16, height: 75, baseHeight: 6, wall: 3, play: 0.2, roof: 3, overhang: 3, roofShape: 'flat', pitch: 30, domeRise: 40, domeStyle: 'smooth', lantern: false, crown: false, roofText: '', teeth: 3, ...SHELL_DETAIL_DEFAULTS, bands: false, cornice: 'none', levelRidges: true, points: null, ...SHELL_FINISH_DEFAULTS, ...SHELL_TEXTURE_DEFAULTS, floorTexture: 'plain', openings: [], upper: [], props: [], courtyards: [] });
export const SHAPES = Object.freeze(['rectangle', 'L', 'U', 'T', 'octagon', 'round', 'custom']);
/** A drawn outline: its walls at least this long, its corners at most this many, each turning at least `least` and at most `most` degrees. */
export const OUTLINE = Object.freeze({ shortest: LEAST, most: 48, size: [LEAST, 1200], least: 3, turn: 90 });
/** A storey above: its height, its windows and doors, its finish. */
// jetty: how far its walls stand out past the walls below, on a floor that reaches out under them: a jettied storey.
export const FOOTPRINT_UPPER = Object.freeze({ height: 60, jetty: 0, openings: Object.freeze([]), ...SHELL_FINISH_DEFAULTS, floorTexture: '' });
/** A jetty: at most this far out past the walls below. */
export const JETTY = 10;
/** Storeys: at most so many above the ground floor; the floor between, its groove and the frame under it. */
export const FLOORS = thicknessTable({ most: 3, slab: 4, groove: 2, lip: 2, lipDepth: 3 }, { slab: 'floor' }, {
  // The groove for a storey's walls goes at most half through its floor.
  groove: (k) => Math.min(2, k.slab / 2),
});
/** The groove the walls stand in, in the base and in each floor: at most half through either. */
export const grooveOf = (b: Pick<Footprint, 'baseHeight'>) => Math.min(FLOORS.groove, b.baseHeight / 2);
kindThickness('footprint', { floor: 4, sill: 3, lintel: 4, frame: 2, door: 1.2, shutter: 1.2 });
/** A pitched roof's pitch. */
export const PITCH = Object.freeze([10, 45]);
/** Courtyards: at most so many, each at least `least` across inside its walls, and `clear` from another wall's inside. */
export const COURTYARD = Object.freeze({ most: 4, least: LEAST, clear: LEAST });

/** How far past a wall a cut to the plate reaches, mm: past all that stands out of it at any scale. */
const PROUD = 10;
export function footprintPoints(b: FootprintOutline): Ring {
  if (b.shape === 'custom') return b.points!.map(([x, y]) => [x, y]); // a drawn outline has its points
  const W = b.width, D = b.depth, a = b.wing as number; // only the L, U and T read it
  if (b.shape === 'rectangle') return [[0, 0], [W, 0], [W, D], [0, D]];
  if (b.shape === 'L') return [[0, 0], [W, 0], [W, a], [a, a], [a, D], [0, D]];
  if (b.shape === 'U') return [[0, 0], [W, 0], [W, D], [W - a, D], [W - a, a], [a, a], [a, D], [0, D]];
  if (b.shape === 'octagon') {
    // Its corners cut at 45°, as much as makes the sides equal on a square.
    const c = Math.min(W, D) / (2 + Math.SQRT2);
    return [[c, 0], [W - c, 0], [W, c], [W, D - c], [W - c, D], [c, D], [0, D - c], [0, c]];
  }
  if (b.shape === 'round') {
    // So many sides round an ellipse W by D, one of them facing the front.
    const n = b.sides as number, start = -Math.PI / 2 - Math.PI / n; // a round one has its sides
    const pts = Array.from({ length: n }, (_, k): Vec2 => [W / 2 + (W / 2) * Math.cos(start + (2 * Math.PI * k) / n), D / 2 + (D / 2) * Math.sin(start + (2 * Math.PI * k) / n)]);
    const x0 = Math.min(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1]));
    return pts.map(([x, y]) => [Math.round((x - x0) * 1e6) / 1e6, Math.round((y - y0) * 1e6) / 1e6]);
  }
  return [[0, 0], [W, 0], [W, a], [(W + a) / 2, a], [(W + a) / 2, D], [(W - a) / 2, D], [(W - a) / 2, a], [0, a]];
}
/** A courtyard's shapes: as an outline's, or drawn in Draw. */
export const COURTYARD_SHAPES = Object.freeze(['rectangle', 'octagon', 'round', 'custom']);
/**
 * A courtyard's ring on the plan: its corners the other way round from the
 * outline's, so its walls' inside faces the building, wall 1 running from
 * its corner nearest the left front along its left side. A drawn one keeps
 * its corners as they were drawn.
 */
export function courtyardPoints(c: Courtyard): Ring {
  if (c.shape === 'custom') return c.points!.map(([x, y]) => [x, y]); // a drawn courtyard has its points
  const pts = footprintPoints({ shape: c.shape ?? 'rectangle', width: c.width, depth: c.depth, sides: c.sides ?? 16 }).map(([x, y]): Vec2 => [x + c.x, y + c.y]);
  return [pts[0], ...pts.slice(1).reverse()];
}
/** The rings of the plan: the outline, then each courtyard's. */
export function footprintRings(b: FootprintOutline & { courtyards?: readonly Courtyard[] | null }) {
  return [footprintPoints(b), ...(b.courtyards ?? []).map(courtyardPoints)];
}
/**
 * The walls, round the outline and then round each courtyard: each with its
 * ring, where it starts and ends, its length, its direction and the way into
 * the building. A courtyard's walls face out into the courtyard.
 */
export function footprintWalls(b: FootprintOutline & { courtyards?: readonly Courtyard[] | null }) {
  return wallsOf(footprintRings(b));
}
/** The walls of a storey: round the outline and the courtyards moved out by its jetties. */
export function storeyWalls(b: FootprintOutline & { courtyards?: readonly Courtyard[] | null }, s?: { out?: number } | null) {
  return wallsOf(ringsOffset(b, s?.out ?? 0));
}
function wallsOf(rings: Ring[]) {
  return rings.flatMap((points, r) =>
    points.map((a, i): FootprintWall => {
      const end = points[(i + 1) % points.length], dx = end[0] - a[0], dy = end[1] - a[1], length = Math.hypot(dx, dy);
      const id = r ? 'court-' + r + '-' + (i + 1) : 'edge-' + (i + 1), name = r ? 'Courtyard ' + r + ', wall ' + (i + 1) : 'Wall ' + (i + 1);
      return { id, name, ring: r, index: i, a, end, length, dir: [dx / length, dy / length], inward: [-dy / length, dx / length] };
    }),
  );
}
// Each corner moved out by `amount` (in, when negative) from both its walls,
// preserving the boundary's vertex order: a mitre. The outline only.
export function footprintOffset(b: FootprintOutline, amount: number) {
  return offsetPoints(footprintPoints(b), amount);
}
/** Every ring moved out by `amount`, away from the building: the outline outward, a courtyard's into it. */
export function ringsOffset(b: FootprintOutline & { courtyards?: readonly Courtyard[] | null }, amount: number) {
  return footprintRings(b).map((r) => offsetPoints(r, amount));
}
export function offsetPoints(points: Ring, amount: number) {
  const n = points.length;
  return points.map((a, i): Vec2 => {
    const inward = (p: Vec2, q: Vec2): Vec2 => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [-dy / l, dx / l]; };
    const m = inward(points[(i + n - 1) % n], a), w = inward(a, points[(i + 1) % n]);
    const k = amount / (1 + m[0] * w[0] + m[1] * w[1]);
    return [a[0] - k * (m[0] + w[0]), a[1] - k * (m[1] + w[1])];
  });
}
const area = (pts: Ring) => pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
// Whether two segments cross or touch, apart from a shared end.
function crosses(a: Vec2, b: Vec2, c: Vec2, d: Vec2) {
  const o = (p: Vec2, q: Vec2, r: Vec2) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const on = (p: Vec2, q: Vec2, r: Vec2) => Math.min(p[0], q[0]) - 1e-9 <= r[0] && r[0] <= Math.max(p[0], q[0]) + 1e-9 && Math.min(p[1], q[1]) - 1e-9 <= r[1] && r[1] <= Math.max(p[1], q[1]) + 1e-9;
  const [o1, o2, o3, o4] = [o(a, b, c), o(a, b, d), o(c, d, a), o(c, d, b)];
  if (o1 !== o2 && o3 !== o4) return true;
  return (!o1 && on(a, b, c)) || (!o2 && on(a, b, d)) || (!o3 && on(c, d, a)) || (!o4 && on(c, d, b));
}
const simple = (pts: Ring) => pts.every((a, i) => pts.every((c, j) => {
  const n = pts.length;
  if (j <= i || j === i + 1 || (i === 0 && j === n - 1)) return true;
  return !crosses(a, pts[(i + 1) % n], c, pts[(j + 1) % n]);
}));
/** How far each corner turns, in degrees: left (outward) positive, an inside corner negative. */
export function cornerTurns(points: Ring) {
  const n = points.length;
  const dirs = points.map((p, i) => { const q = points[(i + 1) % n]; return Math.atan2(q[1] - p[1], q[0] - p[0]); });
  return dirs.map((d, i) => {
    let turn = ((d - dirs[(i + n - 1) % n]) * 180) / Math.PI;
    while (turn > 180) turn -= 360;
    while (turn <= -180) turn += 360;
    return turn;
  });
}
/**
 * Checks a drawn outline and moves it so its corner nearest the origin is at
 * 0, 0. Walls run any way, each at least OUTLINE.shortest long; a corner
 * turns at least a few degrees and at most 90°, so a wall's mitred end prints
 * without supports; the walls, `wall` thick, leave room inside.
 */
export function checkOutline(points: unknown, wall: number) {
  if (!Array.isArray(points) || points.length < 3 || points.length > OUTLINE.most || points.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)))
    throw Error('A drawn outline has 3 to ' + OUTLINE.most + ' corners.');
  const x0 = Math.min(...points.map((p) => p[0])), y0 = Math.min(...points.map((p) => p[1]));
  // Clear of the arithmetic's dust, so walls that meet square stay square, and 45° stays 45°.
  const pts = points.map(([x, y]): Vec2 => [Math.round((x - x0) * 1e6) / 1e6, Math.round((y - y0) * 1e6) / 1e6]);
  checkRing(pts, wall, '', 'The outline');
  const w = Math.max(...pts.map((p) => p[0])), d = Math.max(...pts.map((p) => p[1]));
  if (Math.min(w, d) < OUTLINE.size[0] || Math.max(w, d) > OUTLINE.size[1]) throw Error('A drawn building is ' + OUTLINE.size[0] + ' to ' + OUTLINE.size[1] + ' mm across.');
  return { points: pts, width: w, depth: d };
}
// The courtyards and props moved back by dx, dy with the outline, so they keep their places among its walls; checked later.
// any: a saved courtyard's or prop's place, checked later
const back = (v: any, d: number) => (Number.isFinite(v) ? Math.round((v - d) * 1e6) / 1e6 : v);
// any: the building as saved, being checked
function shiftPlan(b: any, dx: number, dy: number) {
  const courtyards = Array.isArray(b.courtyards)
    ? b.courtyards.map((c: any) => (!c || typeof c !== 'object' ? c : {
      ...c,
      ...('x' in c && { x: back(c.x, dx) }),
      ...('y' in c && { y: back(c.y, dy) }),
      ...(Array.isArray(c.points) && { points: c.points.map((p: any) => (Array.isArray(p) ? [back(p[0], dx), back(p[1], dy)] : p)) }),
    }))
    : b.courtyards;
  // A prop's place left out is 0, 0: on the plan, so it moves too.
  const props = Array.isArray(b.props) ? b.props.map((p: any) => (!p || typeof p !== 'object' ? p : { ...p, x: back(p.x ?? 0, dx), y: back(p.y ?? 0, dy) })) : b.props;
  return { courtyards, props };
}
/**
 * A ring of walls, wound so its inside is the building's: each wall at least
 * OUTLINE.shortest long, each corner turning at least a few degrees and at
 * most 90° so a wall's mitred end prints without supports, nothing crossing,
 * and room inside the walls, `wall` thick. `where` names whose walls they are.
 */
function checkRing(pts: Ring, wall: number, where: string, what: string) {
  const n = pts.length;
  const turns = cornerTurns(pts);
  for (let i = 0; i < n; i++) {
    const q = pts[(i + 1) % n], len = Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]);
    if (len < OUTLINE.shortest - 1e-6) throw Error(where + 'Wall ' + (i + 1) + ' is ' + (Math.round(len * 10) / 10) + ' mm: each wall is at least ' + OUTLINE.shortest + ' mm long.');
    if (Math.abs(turns[i]) < OUTLINE.least) throw Error(where + 'Walls ' + (i ? i : n) + ' and ' + (i + 1) + ' run on in one line: make them one wall.');
    if (Math.abs(turns[i]) > OUTLINE.turn + 1e-6) throw Error(where + 'The corner between walls ' + (i ? i : n) + ' and ' + (i + 1) + ' is too sharp: corners turn at most ' + OUTLINE.turn + '°.');
  }
  if (area(pts) <= 0 || !simple(pts)) throw Error(what + ' crosses itself.');
  // The inside of the walls: each wall still runs the same way, and nothing crosses.
  const inner = offsetPoints(pts, -wall - 1);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = inner[i], e = inner[(i + 1) % n];
    if ((b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) <= 1) throw Error(where + 'Wall ' + (i + 1) + ' is too short for the walls beside it: there is no room inside.');
  }
  if (!simple(inner)) throw Error(where + 'Two walls are too close together: there is no room between them inside.');
}
/** The storeys of a shaped building, ground floor first: each its height, openings and finish, the height of its floor and of its top. */
export function footprintStoreys(b: Footprint) {
  const out: ShapedStorey[] = [];
  let floor = b.baseHeight;
  let reach = 0;
  [{ height: b.height, openings: b.openings, trims: b.trims, damage: b.damage, wallTexture: b.wallTexture, wallTextures: b.wallTextures, lowerTexture: b.lowerTexture, lowerHeight: b.lowerHeight, floorTexture: b.floorTexture } as Omit<FootprintUpper, 'jetty'> & { jetty?: number }, ...b.upper].forEach((s, i) => {
    // How far its walls stand out past the ground floor's: its jetty and those below it.
    reach += i ? s.jetty ?? 0 : 0;
    out.push({ ...s, floorTexture: s.floorTexture || b.floorTexture, n: i + 1, floor, top: floor + s.height, out: reach, suffix: i ? '-' + (i + 1) : '', label: i ? ', storey ' + (i + 1) : '' });
    floor += s.height + FLOORS.slab;
  });
  return out;
}
// A storey's windows and doors, checked against its walls and height.
function checkOpenings(openings: unknown, walls: FootprintWall[], height: number, where: string, wall: number) {
  // Wall kept beside, above and between openings: twice the wall, at most 6 mm; from a corner, the wall itself as well.
  const keep = Math.min(6, Math.max(LEAST, 2 * wall)), corner = Math.round((wall + keep) * 100) / 100;
  if (!Array.isArray(openings) || openings.length > 64) throw Error('Use at most 64 openings' + where + '.');
  const out = openings.map((o, i) => {
    if (!o || typeof o !== 'object' || Object.keys(o).some(k => !SHELL_OPENING_KEYS.includes(k))) throw Error('Invalid opening ' + (i + 1) + where);
    const w = walls.find(w => w.id === o.wall);
    if (!['window', 'door'].includes(o.type)) throw Error('Opening ' + (i + 1) + where + ': choose a window or a door.');
    // A wall the shape has not got, after the shape changed to one with fewer walls, or no wall at all.
    if (!w) {
      const name = (o.type === 'door' ? 'Door ' : 'Window ') + (i + 1) + (where ? ' of' + where.slice(1) : '');
      const m = /^(?:edge-(\d+)|court-(\d+)-(\d+))$/.exec(o.wall ?? '');
      if (!m) throw Error(name + ' is on no wall: choose one.');
      throw Error(name + ' is on ' + (m[1] ? 'wall ' + m[1] : 'wall ' + m[3] + ' of courtyard ' + m[2]) + ', which this ' + (m[1] ? 'shape' : 'building') + ' has not got: move it or remove it.');
    }
    const q = { ...o, sill: o.type === 'door' ? 0 : o.sill };
    if (![q.at, q.width, q.height, q.sill].every(Number.isFinite) || q.width < LEAST || q.height < LEAST || q.sill < 0) throw Error('Openings need positive sizes and a position above the floor.');
    const p = checkShellOpening(q, w.name);
    // A frame reaches past the sides and top of its opening: it keeps the same room.
    const t = trimOf(p);
    const side = sideOf(p);
    if (p.at - p.width / 2 - t - side < corner || p.at + p.width / 2 + t + side > w.length - corner) throw Error(w.name + where + ': keep the opening' + (t ? ' and its frame' : '') + (side ? (p.shutters && !p.shut ? ' and its shutters' : p.boxed ? ' and its window box' : ' and its sill and lintel') : '') + ' at least ' + corner + ' mm from each corner.');
    if (p.sill + p.height + t + overOf(p) > height - keep + (p.lintel ? Math.min(4, keep) : 0)) throw Error(w.name + where + ': leave at least ' + keep + ' mm above the opening' + (t ? ' and its frame' : '') + (p.lintel ? ', 2 mm above its lintel' : '') + '.');
    return p;
  });
  out.forEach((o, i) => out.slice(i + 1).forEach(p => {
    if (p.wall !== o.wall) return;
    const across = Math.abs(p.at - o.at) - (p.width + o.width) / 2 - sideOf(p) - sideOf(o);
    const vertical = Math.max(p.sill - o.sill - o.height - overOf(o) - underOf(p), o.sill - p.sill - p.height - overOf(p) - underOf(o));
    const t = trimOf(o) + trimOf(p);
    if (across < keep + t && vertical < keep + t) throw Error('Keep at least ' + keep + ' mm between openings' + (t ? ' and their frames' : '') + where + '.');
  }));
  return out;
}
// any: the shaped building's saved settings, checked here
export function validateFootprint(input: any): Footprint {
  for (const key of Object.keys(input)) if (!Object.hasOwn(FOOTPRINT_DEFAULTS, key) && key !== 'trims' && key !== 'damage' && key !== 'roofEdge') throw Error('Unknown footprint setting: ' + key);
  const b = { ...FOOTPRINT_DEFAULTS, ...input };
  if (!SHAPES.includes(b.shape)) throw Error('Choose a rectangular, L, U, T, octagonal or round footprint, or draw one.');
  if (!Number.isInteger(b.sides) || b.sides < 6 || b.sides > 32) throw Error('A round building has 6 to 32 sides.');
  // A drawn outline sets the width and the depth; the wing is not used.
  if (b.shape === 'custom') {
    const drawn = b.points;
    Object.assign(b, checkOutline(drawn, b.wall));
    // Moved so its nearest corner is at 0, 0: the courtyards and props on the plan move with it.
    const dx = Math.min(...drawn.map((p: Vec2) => p[0])), dy = Math.min(...drawn.map((p: Vec2) => p[1]));
    if (dx || dy) Object.assign(b, shiftPlan(b, dx, dy));
  } else b.points = null;
  for (const [key, min, max] of [['width', b.shape === 'custom' ? OUTLINE.size[0] : LEAST, 1200], ['depth', b.shape === 'custom' ? OUTLINE.size[0] : LEAST, 1200], ['wing', LEAST, 500], ['height', LEAST, 180], ['baseHeight', THICKNESS_RANGE[0], 20], ['wall', THICKNESS_RANGE[0], THICKNESS_RANGE[1]], ['play', 0.1, 0.5], ['roof', THICKNESS_RANGE[0], THICKNESS_RANGE[1]], ['overhang', 0, 12], ['pitch', ...PITCH], ['domeRise', LEAST, 300]]) {
    if (!Number.isFinite(b[key]) || b[key] < min || b[key] > max) throw Error(key + ' must be between ' + min + ' and ' + max + (key === 'pitch' ? '°.' : ' mm.'));
  }
  // The recess beside a wing: room for two walls and a little between, 30 mm on a building of the kit's size.
  const recess = Math.min(30, 2 * b.wall + 4 * LEAST);
  if (!['rectangle', 'custom', 'octagon', 'round'].includes(b.shape) && (b.wing > b.depth - recess || b.wing > (b.shape === 'U' ? (b.width - recess) / 2 : b.shape === 'T' ? b.width - 2 * recess : b.width - recess))) throw Error('The wing leaves too little room for the recess. Reduce the wing width or enlarge the building.');
  // A round building's walls are drawn too: their lengths and corners are checked as any outline's.
  if (b.shape === 'round' || b.shape === 'octagon') checkOutline(footprintPoints(b), b.wall);
  if (!['flat', 'hip', 'dome', 'sawtooth'].includes(b.roofShape)) throw Error('Choose a flat roof, a hip roof, a dome or a sawtooth.');
  if (!DOME_STYLES.some(([id]) => id === b.domeStyle)) throw Error('Choose a smooth, a ribbed or a panelled dome.');
  if (typeof b.lantern !== 'boolean' || typeof b.crown !== 'boolean') throw Error('Choose whether the roof has a lantern or a crown.');
  b.roofText = checkText(b.roofText, 'The sign on the roof');
  // What stands on one roof goes with it.
  if (b.roofShape !== 'dome') { b.lantern = false; b.domeStyle = 'smooth'; }
  if (b.roofShape !== 'flat') { b.crown = false; b.roofText = ''; }
  if (typeof b.levelRidges !== 'boolean') throw Error('Level the ridges is on or off.');
  b.floorTexture = checkFloor(b.floorTexture);
  checkShellDetail(b);
  if (typeof b.bands !== 'boolean') throw Error('Choose whether the building has a band between its storeys.');
  if (!SHELL_CORNICES.some(([id]) => id === b.cornice)) throw Error('Choose a cornice from the list.');
  if (b.roofShape === 'sawtooth') {
    if (!Number.isInteger(b.teeth) || b.teeth < 1 || b.teeth > 8) throw Error('A sawtooth roof has 1 to 8 teeth.');
    if (b.pitch > SAW.most) throw Error('A sawtooth\u2019s slopes are at most ' + SAW.most + '\u00b0, so its north lights stay low enough.');
    const { wd, h } = sawOf(b);
    if (wd < SAW.least) throw Error('The teeth are only ' + Math.round(wd * 10) / 10 + ' mm deep: at least ' + SAW.least + ' mm each, so fewer teeth.');
    if (h < SAW.light + 4) throw Error('The teeth are too low for their north lights: a steeper pitch, or fewer teeth.');
  }
  if (b.roofShape === 'dome') {
    if (cornerTurns(footprintPoints(b)).some((t) => t < 0)) throw Error('A dome goes on an outline without inside corners: an L, U or T, or a drawn outline with one, takes a flat roof.');
    if (b.domeRise > domeOf(b).a) throw Error('A dome rises at most as high as half its span, a half round: ' + Math.floor(domeOf(b).a) + ' mm.');
  }
  b.courtyards = checkCourtyards(b);
  if (b.lantern && lanternOf(b).r > domeOf(b).a / 3) throw Error('The dome is too small for a lantern: make it at least ' + Math.ceil(6 * lanternOf(b).r) + ' mm across.');
  if (b.crown || b.roofText) {
    if (b.courtyards.length) throw Error('A crown or a sign goes on a roof without a courtyard.');
    checkCrown(b);
  }
  if (b.courtyards.length && !['flat', 'hip'].includes(b.roofShape)) throw Error('A building round a courtyard takes a flat roof or a hip roof.');
  // A hip roof's panels cover the plan exactly, or the outline is too intricate for one.
  if (b.roofShape === 'hip') hipFaces(b);
  const walls = footprintWalls(b);
  checkShellTexture(b);
  Object.assign(b, checkShellFinish(b, walls.map((w) => w.id), b.height, ''));
  b.openings = checkOpenings(b.openings, walls, b.height, '', b.wall);
  setTrims(b, checkShellTrims(b.trims, walls, b.openings, b.height, ''));
  if (!Array.isArray(b.upper) || b.upper.length > FLOORS.most) throw Error('A shaped building has at most ' + FLOORS.most + ' storeys above the ground floor.');
  // any: a storey as saved, checked here
  b.upper = b.upper.map((u: any, i: number) => {
    if (!u || typeof u !== 'object' || Object.keys(u).some((k) => !Object.hasOwn(FOOTPRINT_UPPER, k) && k !== 'trims' && k !== 'damage')) throw Error('Invalid storey ' + (i + 2) + '.');
    const s = { ...FOOTPRINT_UPPER, ...u };
    if (!Number.isFinite(s.height) || s.height < 30 || s.height > 180) throw Error('Storey ' + (i + 2) + ' is 30 to 180 mm high.');
    if (!Number.isFinite(s.jetty) || s.jetty < 0 || s.jetty > JETTY) throw Error('Storey ' + (i + 2) + ' stands out 0 to ' + JETTY + ' mm past the walls below.');
    if (s.floorTexture !== '') s.floorTexture = checkFloor(s.floorTexture);
    return s;
  });
  // Each storey's windows and doors along its own walls, moved out by its jetties.
  if (b.upper.some((u: FootprintUpper) => u.jetty) && b.roofShape === 'dome') throw Error('A dome goes on walls that stand one above the other: no jetties under it.');
  footprintStoreys(b).slice(1).forEach((st: ShapedStorey, i: number) => {
    const s = b.upper[i], where = ', storey ' + (i + 2), mine = storeyWalls(b, st);
    if (st.out) {
      // Moved out, the outline and each courtyard keep their shape.
      try {
        ringsOffset(b, st.out).forEach((r: Ring, k: number) => checkRing(k ? [...r].reverse() : r, b.wall, '', k ? 'Courtyard ' + k : 'The outline'));
      } catch (e) {
        throw Error('Storey ' + (i + 2) + ' stands out too far: ' + (e as Error).message);
      }
    }
    Object.assign(s, checkShellFinish(s, mine.map((w: FootprintWall) => w.id), s.height, where));
    s.openings = checkOpenings(s.openings, mine, s.height, where, b.wall);
    setTrims(s, checkShellTrims(s.trims, mine, s.openings, s.height, where));
  });
  if (b.cornice !== 'none') {
    const s = footprintStoreys(b).at(-1)!, drop = corniceDrop(b);
    if (!corniceFits(s.openings, s.height - drop)) throw Error('The cornice takes the top ' + Math.ceil((DETAIL.corniceHigh + drop) * 10) / 10 + ' mm of the walls' + s.label + ': keep the windows and doors, and what stands over them, under it.');
  }
  // The broken pieces last: they keep clear of all the rest.
  footprintStoreys(b).forEach((st: ShapedStorey, i: number, all: ShapedStorey[]) => {
    const s = i ? b.upper[i - 1] : b;
    setBreaks(s, checkShellBreaks(s.damage, storeyWalls(b, st), { ...st, height: st.height }, b, i ? ', storey ' + (i + 1) : '', breakRoom(b, st, i === all.length - 1)));
  });
  b.props = checkFootprintProps(b);
  return b;
}
/** Its trim strips as checked; no setting where there are none, as it was saved. */
const setBreaks = (s: { damage?: ShellBreak[] }, list: ShellBreak[] | undefined) => { if (list) s.damage = list; else delete s.damage; };
/** What a break leaves whole on a storey: its corner stones, and the cornice on the top one. */
const breakRoom = (b: Footprint, s: ShapedStorey, last: boolean): BreakRoom => ({ wall: b.wall, quoins: b.quoins, drop: last ? corniceDrop(b, trimsOut(s.trims)) + (b.cornice !== 'none' ? DETAIL.corniceHigh : 0) : 0 });
/** What of a storey's wall a break leaves whole. */
export function footprintKept(b: Footprint, level: number, wall: string) {
  const all = footprintStoreys(b), s = all[level];
  return keptWhole(s, storeyWalls(b, s).find((w) => w.id === wall)!, breakRoom(b, s, level === all.length - 1)); // a wall of its own, from editWalls()
}
/** The rubble at the foot of its walls. */
export function footprintHeaps(b: Footprint): ShellHeap[] {
  const all = footprintStoreys(b), feet = storeyWalls(b, all[0]);
  return shellHeaps(all.map((s) => ({ level: s, floor: s.floor, walls: storeyWalls(b, s), feet })));
}
const setTrims = (s: { trims?: unknown }, trims: unknown) => { if (trims) s.trims = trims; else delete s.trims; };
/** How far under the top of the walls their cornice and corner stones end: under a sloped roof its eaves come down past them. */
function corniceDrop(b: Footprint, least32 = 0) {
  if (!['hip', 'sawtooth'].includes(b.roofShape)) return 0;
  const t = Math.tan((b.pitch * Math.PI) / 180), out = Math.max(least32, b.cornice === 'none' ? DETAIL.quoinOut : DETAIL.cornice);
  // With its ridges level, a wider wing's roof rises less from the same eaves: it lies lowest over that wall.
  const least = b.roofShape === 'hip' ? t / Math.max(...hipFaces(b).map((f) => f.speed)) : t;
  return t * b.overhang - least * (b.overhang - out) + 0.05;
}
/** How much the outline turns where a wall starts and ends, degrees: an inside corner negative. */
function turnsOf(w: FootprintWall, walls: readonly FootprintWall[]) {
  const ring = walls.filter((q) => q.ring === w.ring), n = ring.length;
  const turn = (p: FootprintWall, q: FootprintWall) => (Math.atan2(p.dir[0] * q.dir[1] - p.dir[1] * q.dir[0], p.dir[0] * q.dir[0] + p.dir[1] * q.dir[1]) * 180) / Math.PI;
  return [turn(ring[(w.index + n - 1) % n], w), turn(w, ring[(w.index + 1) % n])];
}
/** A sawtooth: each tooth at least so deep; its north light's frame wide, its panes' bars this far apart; the slopes at most this steep. */
export const SAW = Object.freeze({ least: LEAST, light: 6, frame: 2, bar: 22, thick: 2, most: 35 });
/** The teeth across the outline from front to back: where they start, how deep each is, how high it rises. */
export function sawOf(b: Footprint) {
  const jet = footprintStoreys(b).at(-1)!.out ?? 0; // the ground floor at least
  const pts = footprintOffset(b, jet + b.overhang);
  const ys = pts.map((p) => p[1]);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const wd = (y1 - y0) / b.teeth;
  return { y0, y1, wd, h: wd * Math.tan((b.pitch * Math.PI) / 180) };
}
/** How a dome is finished. */
export const DOME_STYLES = Object.freeze([['smooth', 'Smooth'], ['ribs', 'Ribs'], ['panels', 'Ribs and rings']] as const);
/** The crown's steps at 1:32: how far each is set in and how high, its rim; the sign's letters, border and board; how deep it stands in. */
const CROWN = { inset: [12, 22], high: [6, 6], rim: 1.6, letters: 16, pad: 5, board: 3, slot: 2 } as const;
const lanternOf = (b: Footprint) => { const k = detailScale(); return { r: 13 * k, flat: 14 * k, drum: 11 * k, cap: 11 * k, b }; };
/** The sign on the roof: its letters, its board's length and height, and where it stands, its back at y. */
function roofSign(b: Footprint) {
  const k = detailScale(), ring = footprintPoints(b), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const wide = Math.max(...xs) - Math.min(...xs), room = Math.min(wide * 0.8 - (b.crown ? 2 * CROWN.inset[1] * k : 0), 170 * k);
  const h = fitHeight(b.roofText, room - 2 * CROWN.pad * k, CROWN.letters * k), long = textWidth(b.roofText, h) + 2 * CROWN.pad * k;
  return { h, long, high: h + 2 * CROWN.pad * k, x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 };
}
// The crown and the sign fit on the roof they stand on.
function checkCrown(b: Footprint) {
  const k = detailScale(), ring = footprintPoints(b), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const least = b.crown ? 2 * (CROWN.inset[1] + 12) * k : 0;
  const across = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), ['L', 'U', 'T'].includes(b.shape) ? b.wing : Infinity);
  if (across < least) throw Error('The roof is too small for a crown: at least ' + Math.ceil(least) + ' mm across.');
  if (!b.roofText) return;
  const s = roofSign(b);
  if (s.h < LETTERING.height[0]) throw Error('The roof is too small for \u201c' + b.roofText + '\u201d: make the building wider, or the text shorter.');
  const t = CROWN.board * k, foot = closed([[s.x - s.long / 2, s.y - t], [s.x + s.long / 2, s.y - t], [s.x + s.long / 2, s.y], [s.x - s.long / 2, s.y]]);
  if (areaOf(polygonClipping.difference([foot], [closed(b.crown ? ringsOffset(b, -CROWN.inset[1] * k)[0] : ring)])) > 1e-6) throw Error('The sign would stand past the roof, which has no room for it at its middle: make the text shorter, or take the sign off.');
}
/** A dome: a cap of a sphere over the outline, its middle, the radius of its foot out past the corners, and its sphere. */
export const DOME = Object.freeze({ cone: 50, shell: 3 });
export function domeOf(b: Footprint) {
  const pts = footprintOffset(b, b.overhang + (footprintStoreys(b).at(-1)!.out ?? 0)); // the ground floor at least
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const c: Vec2 = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const a = Math.max(...pts.map(([x, y]) => Math.hypot(x - c[0], y - c[1])));
  const h = b.domeRise;
  return { c, a, h, R: (a * a + h * h) / (2 * h) };
}
/**
 * The courtyards on the plan: each a rectangle, an octagon or a round one of
 * so many sides, { shape, x, y, width, depth, sides }, or drawn, { shape:
 * 'custom', points } (its ring, its place and size following from it). Each
 * at least COURTYARD.least across, its walls as an outline's, inside the
 * building's walls with room for its own and COURTYARD.clear more, and as far
 * from every other courtyard.
 */
function checkCourtyards(b: Footprint) {
  // any: the courtyards as saved, checked here
  const list: any = b.courtyards ?? [];
  if (!Array.isArray(list) || list.length > COURTYARD.most) throw Error('A building has at most ' + COURTYARD.most + ' courtyards.');
  const inside = [closed(footprintOffset(b, -(2 * b.wall + COURTYARD.clear)))];
  const grown: Ring[][] = [];
  return list.map((c: any, k: number) => {
    const name = 'Courtyard ' + (k + 1);
    if (!c || typeof c !== 'object' || Object.keys(c).some((key) => !['shape', 'x', 'y', 'width', 'depth', 'sides', 'points'].includes(key))) throw Error(name + ' has a shape, a place and a size.');
    const shape = c.shape ?? 'rectangle';
    if (!COURTYARD_SHAPES.includes(shape)) throw Error(name + ': choose a rectangular, octagonal or round courtyard, or draw one.');
    let q: Courtyard;
    if (shape === 'custom') {
      if (!Array.isArray(c.points) || c.points.length < 3 || c.points.length > OUTLINE.most || c.points.some((p: unknown) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) throw Error(name + ' is drawn with 3 to ' + OUTLINE.most + ' corners.');
      const points = c.points.map(([x, y]: Vec2): Vec2 => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6]);
      const xs = points.map((p: Vec2) => p[0]), ys = points.map((p: Vec2) => p[1]);
      q = { shape, x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys), points };
    } else {
      if (!['x', 'y', 'width', 'depth'].every((key) => Number.isFinite(c[key]))) throw Error(name + ' has a place and a size.');
      q = { shape, x: c.x, y: c.y, width: c.width, depth: c.depth, ...(shape === 'round' && { sides: c.sides ?? 16 }) };
      if (shape === 'round' && (!Number.isInteger(q.sides) || q.sides! < 6 || q.sides! > 32)) throw Error(name + ': a round courtyard has 6 to 32 sides.');
    }
    if (q.width < COURTYARD.least || q.depth < COURTYARD.least) throw Error(name + ' is at least ' + COURTYARD.least + ' mm across each way.');
    // Its walls as an outline's: its ring wound back the outline's way to check.
    const ring = courtyardPoints(q);
    checkRing([...ring].reverse(), b.wall, name + ': ', name);
    if (areaOf(polygonClipping.difference([closed(ring)], inside)) > 1e-6) throw Error(name + ' is too near a wall: keep it ' + COURTYARD.clear + ' mm inside the walls round it, with room for its own.');
    // Out to the outside of its walls and half the clearance more: none of these may meet.
    const mine = [closed(offsetPoints(ring, -(b.wall + COURTYARD.clear / 2)))];
    for (const [j, other] of grown.entries()) if (areaOf(polygonClipping.intersection(mine, other)) > 1e-6) throw Error(name + ' is too near courtyard ' + (j + 1) + ': keep their walls ' + COURTYARD.clear + ' mm apart.');
    grown.push(mine);
    return q;
  });
}
/** Whether a square on the plan lies in a courtyard, clear of the walls round it: on its paving. */
function inCourtyard(b: Footprint, square: Ring[]) {
  return (b.courtyards ?? []).some((c) => areaOf(polygonClipping.difference(square, [closed(offsetPoints(courtyardPoints(c), PROP_GAP))])) < 1e-6);
}
/** The base's outline, out past the walls. */
const BASE_OUT = 3;
// The area of a polygon-clipping result.
const areaOf = (multi: Ring[][]) => multi.reduce((sum, poly) => sum + poly.reduce((t, ring, k) => {
  let twice = 0;
  for (let i = 0; i < ring.length; i++) twice += ring[i][0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * ring[i][1];
  return t + (k ? -1 : 1) * Math.abs(twice / 2);
}, 0), 0);
const closed = (points: Ring): Ring => [...points, points[0]];
// A ring wound anticlockwise, or clockwise.
const twiceArea = (pts: Ring) => pts.reduce((sum, p, i) => sum + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0);
const ccw = (pts: Ring) => (twiceArea(pts) < 0 ? [...pts].reverse() : pts);
const cw = (pts: Ring) => (twiceArea(pts) > 0 ? [...pts].reverse() : pts);
/**
 * The props of a shaped building: each inside a storey, its footprint clear
 * of the walls all round however the outline turns, and under the floor
 * above; or outside on the table clear of the base; none on another.
 */
function checkFootprintProps(b: Footprint) {
  const props = checkPropList(b.props);
  if (!props.length) return props;
  const storeys = footprintStoreys(b);
  const roomOf = (s: ShapedStorey) => ringsOffset(b, s.out - (b.wall + b.play + PROP_GAP)).map(closed),
    base = [closed(footprintOffset(b, BASE_OUT + PROP_GAP))];
  const placed: { storey: number; box: number[]; name: string }[] = [];
  props.forEach((p, i) => {
    // checkPropList() keeps known props only.
    const name = 'Prop ' + (i + 1) + ', the ' + propOf(p.type)!.name.toLowerCase();
    const [fw, fd] = propFootprint(p.type, p.rotation);
    const box = [p.x, p.y, p.x + fw, p.y + fd];
    const square: Ring[] = [closed([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]])];
    if (p.storey >= storeys.length) throw Error(name + ' stands on a storey the building has not got.');
    if (p.storey >= 0) {
      const s = storeys[p.storey], where = p.storey ? 'storey ' + (p.storey + 1) : 'the ground floor';
      if (areaOf(polygonClipping.difference(square, roomOf(s))) > 1e-6) throw Error(name + ' stands inside ' + where + ', ' + PROP_GAP + ' mm clear of its walls.');
      if (propOf(p.type)!.size[2] > s.height - FLOORS.lipDepth - 1) throw Error(name + ' is too tall for ' + where + ': ' + propOf(p.type)!.size[2] + ' mm under a ceiling ' + s.height + ' mm high.');
    } else if (inCourtyard(b, square)) {
      // Outside, in a courtyard: on its paving, the base, clear of the walls round it.
    } else {
      if (areaOf(polygonClipping.intersection(square, base)) > 1e-6) throw Error(name + ' stands on the table outside, or in a courtyard: keep it ' + PROP_GAP + ' mm clear of the base and the walls.');
      if (box[0] < -150 || box[1] < -150 || box[2] > b.width + 150 || box[3] > b.depth + 150) throw Error(name + ' stands at most 150 mm from the building.');
    }
    for (const q of placed)
      if (q.storey === p.storey && box[0] < q.box[2] + PROP_GAP && q.box[0] < box[2] + PROP_GAP && box[1] < q.box[3] + PROP_GAP && q.box[1] < box[3] + PROP_GAP)
        throw Error(name + ' stands on ' + q.name + ': keep them ' + PROP_GAP + ' mm apart.');
    placed.push({ storey: p.storey, box, name: 'prop ' + (i + 1) });
  });
  return props;
}
const frameName = (o: ShellOpening, i: number, s: ShapedStorey) => (o.type === 'door' ? 'Door ' : 'Window ') + (i + 1) + ' frame' + s.label;
// The panels of a hip roof: one over each wall, round the outline and then round each courtyard.
const roofPanels = (b: Footprint) => (b.roofShape === 'hip' ? storeyWalls(b, footprintStoreys(b).at(-1)).map((w, i) => ({ id: 'roof-' + (i + 1), name: 'Roof panel ' + (i + 1), wall: w })) : []);
/**
 * A hip roof's panels on the plan: the straight skeleton of the eaves, the
 * top storey's walls out by the overhang. Each face is the ground under one
 * wall's panel; where two meet is a hip, or a valley over an inside corner.
 * With level ridges each wall moves in at a speed of its own, so every
 * wall's ridge is reached at once: wider wings slope a little less, every
 * ridge stands as high, every hip runs from corner to corner. speed: how
 * much faster than the narrowest its wall moves, so its pitch is that much
 * shallower.
 */
export function hipFaces(b: Pick<Footprint, 'overhang' | 'levelRidges'> & Parameters<typeof footprintStoreys>[0]): (SkeletonFace & { speed: number })[] {
  const rings = ringsOffset(b, footprintStoreys(b).at(-1)!.out + b.overhang);
  const check = (faces: SkeletonFace[]) => {
    const plan = rings.reduce((s, r) => s + area(r), 0), covered = faces.reduce((s, f) => s + area(f.points), 0);
    if (!(Math.abs(covered - plan) <= plan * 1e-6) || faces.some((f) => f.points.length < 3 || area(f.points) <= 0))
      throw Error('This outline is too intricate for a hip roof: give it a flat roof, or fewer corners.');
    return faces;
  };
  const even = check(straightSkeleton(rings));
  // How far each wall's ridge is in from it: half the way across its wing, to the nearest wall facing
  // it, or, nearer, as far as its face reaches before levelling (the end of a wing, a peak).
  const walls = rings.flatMap((r, k) => r.map((a, i) => {
    const e = r[(i + 1) % r.length], l = Math.hypot(e[0] - a[0], e[1] - a[1]);
    return { ring: k, index: i, a, e, d: [(e[0] - a[0]) / l, (e[1] - a[1]) / l] as Vec2, n: [-(e[1] - a[1]) / l, (e[0] - a[0]) / l] as Vec2 };
  }));
  const reach = even.map((f) => {
    const w = walls.find((x) => x.ring === f.ring && x.index === f.index)!;
    let ridge = Math.max(...f.points.map((q) => w.n[0] * (q[0] - w.a[0]) + w.n[1] * (q[1] - w.a[1])));
    for (const o of walls) {
      if (w.d[0] * o.d[0] + w.d[1] * o.d[1] > -0.999) continue;
      const across = w.n[0] * (o.a[0] - w.a[0]) + w.n[1] * (o.a[1] - w.a[1]);
      if (across <= 1e-6) continue;
      // Facing it: the two overlap along the wall.
      const along = (p: Vec2) => w.d[0] * (p[0] - w.a[0]) + w.d[1] * (p[1] - w.a[1]);
      const lo = Math.max(0, Math.min(along(o.a), along(o.e))), hi = Math.min(along(w.e), Math.max(along(o.a), along(o.e)));
      if (hi - lo > 1e-6) ridge = Math.min(ridge, across / 2);
    }
    return ridge;
  });
  const least = Math.min(...reach);
  if (!b.levelRidges || Math.max(...reach) - least < 0.01) return even.map((f) => ({ ...f, speed: 1 }));
  const speeds = rings.map((r, k) => r.map((_, i) => reach[even.findIndex((f) => f.ring === k && f.index === i)] / least));
  return check(straightSkeleton(rings, speeds)).map((f) => ({ ...f, speed: speeds[f.ring][f.index] }));
}
// any: as validateFootprint()
export function footprintLayout(input: any) {
  const b = validateFootprint(input);
  const walls = footprintWalls(b), storeys = footprintStoreys(b);
  const parts: KitPartInfo[] = [{ id: 'base', name: 'Shaped base', role: 'buildingBase' }];
  for (const s of storeys) {
    if (s.n > 1) parts.push({ id: 'floor' + s.suffix, name: 'Floor' + s.label, role: 'floor' }, { id: 'floor' + s.suffix + '-frame', name: 'Floor frame' + s.label, role: 'lip' });
    parts.push(...walls.map((w) => ({ id: w.id + s.suffix, name: w.name + s.label, role: 'wall' })));
    parts.push(...s.openings.flatMap((o, i) => (hasFlatFrame(o) ? [{ id: 'frame-' + (i + 1) + s.suffix, name: frameName(o, i, s), role: 'frame' }] : hasSash(o) ? [{ id: 'sash-' + (i + 1) + s.suffix, name: frameName(o, i, s).replace(' frame', ' sash'), role: 'frame' }] : [])));
  }
  if (b.roofShape === 'hip') {
    parts.push(...roofPanels(b).map((p) => ({ id: p.id, name: p.name, role: 'roof' })));
  }
  else if (b.roofShape === 'sawtooth')
    for (let k = 0; k < b.teeth; k++) {
      parts.push({ id: 'roof-' + (k + 1), name: 'Roof tooth ' + (k + 1), role: 'roof' });
      if (k < b.teeth - 1) parts.push({ id: 'light-' + (k + 1), name: 'North light ' + (k + 1), role: 'wall' });
    }
  else parts.push({ id: 'roof', name: b.roofShape === 'dome' ? 'Dome' : 'Shaped flat roof', role: 'roof' });
  if (b.crown) parts.push({ id: 'crown', name: 'Roof crown', role: 'roof' });
  if (b.roofText) parts.push({ id: 'roofsign', name: 'Sign on the roof', role: 'wall' });
  if (b.lantern) parts.push({ id: 'lantern', name: 'Lantern', role: 'wall' });
  parts.push(...footprintHeaps(b).map(({ id, name }) => ({ id, name, role: 'wall' })), ...propPartIds(b.props));
  return { building: b, storeys: [], doors: [], parts };
}

// A wall prints lying on its inside face: one at an angle is first turned square to the front.
const lay = (w: FootprintWall): Pick<KitPart, 'outward' | 'turn'> => {
  const out: Vec3 = [-w.inward[0], -w.inward[1], 0];
  // Square to the plan: exactly so, for a hair to one side would turn it face down.
  if (Math.abs(out[0]) < 1e-9 || Math.abs(out[1]) < 1e-9) return { outward: [Math.round(out[0]), Math.round(out[1]), 0] };
  return { turn: [-90 - (Math.atan2(out[1], out[0]) * 180) / Math.PI, -90] };
};
// any: as validateFootprint()
export function buildFootprint(wasm: Wasm, input: any, plate: PlateSize | null = null) {
  const b = validateFootprint(input), temp: Deletable[] = [], result: KitPart[] = [];
  const own: Own = s => (temp.push(s), s);
  const { poly, box, sweep } = kitShapes(wasm, own);
  const { Manifold } = wasm;
  // The plan out to an offset of every ring, the courtyards open: the outline wound one way, each courtyard the other.
  const region = (amount: number) => own(new wasm.CrossSection(ringsOffset(b, amount).map((r, k) => (k ? cw(r) : ccw(r))), 'Positive'));
  const storeys = footprintStoreys(b);
  const top = storeys.at(-1)!.top, jet = storeys.at(-1)!.out; // the ground floor at least
  // The top storey's walls, the roof's eaves over them.
  const topWalls = storeyWalls(b, storeys.at(-1));
  const room = plate ? [plate.width - 2 * (plate.margin ?? 0), plate.depth - 2 * (plate.margin ?? 0)] : [Infinity, Infinity];
  if (room.some(n => n < 40)) throw Error('Use a print plate with at least 40 mm usable width and depth.');
  const trim = (s: Manifold, n: Vec3, off: number) => own(s.trimByPlane(n, off));
  // A hip roof: over each wall a plane rising inward at the pitch from the outside of the wall at the eaves.
  const t = Math.tan((b.pitch * Math.PI) / 180), lenT = Math.hypot(t, 1);
  const hip = b.roofShape === 'hip', saw = b.roofShape === 'sawtooth';
  const teeth = saw ? sawOf(b) : null;
  // teeth is set for a sawtooth, the only roof that reads it.
  const rise = hip ? t * Math.max(b.width, b.depth) : saw ? teeth!.h + b.roof * lenT : 0;
  // Under a sawtooth each tooth's underside: rising from its front edge at the eaves; under a north light, up to its foot.
  const sawUnder = (k: number, y: number) => top + (y - teeth!.y0 - k * teeth!.wd) * t;
  const underRoof = (solid: Manifold) => {
    if (saw) {
      const pieces: Manifold[] = [];
      for (let k = 0; k < b.teeth; k++) {
        const a = teeth!.y0 + k * teeth!.wd, c = a + teeth!.wd;
        const zone = sweep([[a, -1000], [c, -1000], [c, sawUnder(k, c)], [a, sawUnder(k, a)]], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -1000, 3000);
        const piece = own(solid.intersect(zone));
        if (!piece.isEmpty()) pieces.push(piece);
      }
      return pieces.length ? own(Manifold.union(pieces)) : solid;
    }
    if (!hip) return solid;
    // Counted on a cut of its own: counting finishes a solid there and then, and the wall would get other triangles.
    const cut = own(solid.intersect(underHip())), n = bodiesIn(own(solid.intersect(underHip())));
    if (n < 2) return cut;
    // Where the ridge between two other faces runs over a short wall, their prisms can touch without joining: again, each a hair wider.
    // Only where that joins something: corner stones are bodies of their own either way.
    const again = own(solid.intersect((joined ??= own(Manifold.union(topWalls.map((w, k) => trim(facePrism(k, 0.003), ...belowPlane(w, k))))))));
    return bodiesIn(again) < n ? again : cut;
  };
  const bodiesIn = (s: Manifold) => {
    const all = s.decompose();
    all.forEach((q) => q.delete());
    return all.length;
  };
  // Under a hip roof: over each wall's face of the plan, below that wall's plane.
  const faces = hip ? hipFaces(b) : [];
  // Each wall's plane: from the eaves, all as high, rising at the pitch, less over a wall that moves faster.
  const eaves = hip ? ringsOffset(b, jet + b.overhang) : [];
  const zEave = top - t * b.overhang;
  const slopeOf = (k: number) => t / faces[k].speed;
  const planeOf = (w: FootprintWall, k: number): Vec3 => {
    const a = eaves[w.ring][w.index], s = slopeOf(k);
    return [s * w.inward[0], s * w.inward[1], zEave - s * (w.inward[0] * a[0] + w.inward[1] * a[1])];
  };
  // Keeps what is under the plane z = a x + c y + k.
  const belowPlane = (w: FootprintWall, k: number): [Vec3, number] => {
    const [a, c, z0] = planeOf(w, k);
    return [[a, c, -1], -z0 / Math.hypot(a, c, 1)];
  };
  const facePrism = (k: number, by = 0) => own(own((by ? own(poly(faces[k].points).offset(by, 'Miter', 2)) : poly(faces[k].points)).extrude(rise + 1200)).translate([0, 0, top - 1000]));
  let under: Manifold | null = null, joined: Manifold | null = null;
  const underHip = () => (under ??= own(Manifold.union(topWalls.map((w, k) => trim(facePrism(k), ...belowPlane(w, k))))));
  // Flat panels split into labelled butt-jointed tiles. No overlap or internal duplicate walls.
  function tiles(solid: Manifold, part: Omit<KitPart, 'solid'>, wall: FootprintWall | null = null, [zLow, zHigh] = [b.baseHeight - 2, top], lean = { pitch: 0, thick: 0 }, loose: Parameters<typeof inZone>[1][] = []) {
    const bb = solid.boundingBox();
    const long = Math.max(...room), short = Math.min(...room);
    let segments: Manifold[];
    if (wall) {
      // Plane cuts along the wall and its height keep every panel printable, even on small beds; the top piece reaches up under the roof.
      const nx = plate ? Math.ceil((wall.length + 2 * b.wall) / long) : 1;
      // As high as the wall really is: under a sawtooth or a hip its top rises past zHigh.
      const zTop = Math.max(zHigh, bb.max[2]);
      const nz = plate ? Math.ceil((zTop - zLow - 1e-6) / short) : 1;
      segments = [];
      for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
        // The first and last piece past the ends, with the stones round the corners.
        const lo = -b.wall + x * (wall.length + 2 * b.wall) / nx - (x ? 0 : PROUD), hi = -b.wall + (x + 1) * (wall.length + 2 * b.wall) / nx + (x < nx - 1 ? 0 : PROUD);
        const z0 = zLow + z * (zTop - zLow) / nz, z1 = z === nz - 1 ? zTop + rise + 10 : zLow + (z + 1) * (zTop - zLow) / nz;
        // A hair past the wall's foot and top; where two pieces meet, exactly, so they do not overlap.
        const f = z ? z0 : z0 - 0.00001, g = z === nz - 1 ? z1 + 0.00001 : z1;
        const cutter = sweep([[lo, f], [hi, f], [hi, g], [lo, g]], [...wall.dir, 0], [0, 0, 1], [...wall.a, 0], [...wall.inward, 0], -b.wall - 1 - PROUD, 2 * b.wall + 1);
        segments.push(own(solid.intersect(cutter)));
      }
    } else {
      const dx = bb.max[0] - bb.min[0], dy = bb.max[1] - bb.min[1];
      // A slope laid flat by its pitch (`lean`, and how high it is thick) is longer printed than on the
      // plan: each piece 1/cos as long, and its upright ends lying over by its thickness × sin.
      const cos = Math.cos((lean.pitch * Math.PI) / 180), over = lean.thick * Math.sin((lean.pitch * Math.PI) / 180);
      if (plate && room[1] <= over) throw Error(part.name + ' is too thick to lie on the plate.');
      const nx = plate ? Math.ceil(dx / room[0]) : 1, ny = plate ? Math.ceil(dy / (cos * (room[1] - over))) : 1;
      segments = [];
      for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) segments.push(own(solid.intersect(box(bb.min[0] + x * dx / nx, bb.min[1] + y * dy / ny, bb.min[2] - 1, bb.min[0] + (x + 1) * dx / nx, bb.min[1] + (y + 1) * dy / ny, bb.max[2] + 1))));
    }
    const pieces: Manifold[] = [];
    for (const segment of segments) for (const piece of segment.decompose()) {
      // What a cut leaves loose in a hole is no part.
      if (piece.volume() > 0.001 && !loose.some((z) => inZone(piece, z))) pieces.push(piece); else piece.delete();
    }
    pieces.forEach((solid, i) => result.push({ ...part, solid, id: part.id + (pieces.length > 1 ? '-' + (i + 1) : ''), name: part.name + (pieces.length > 1 ? ' ' + (i + 1) + ' of ' + pieces.length : '') }));
  }
  // A sloped panel's plane at its top, and the edges it meets another at along a ridge or a hip: each other panel lower past them.
  const topPlane = (w: FootprintWall, k: number): Vec3 => {
    const [a, c, z] = planeOf(w, k);
    return [a, c, z + b.roof * Math.hypot(a, c, 1)];
  };
  const heightAt = ([a, c, z]: Vec3, [x, y]: Vec2) => a * x + c * y + z;
  const inFace = (pts: Ring, [x, y]: Vec2) => pts.reduce((odd, p, i) => { const q = pts[(i + 1) % pts.length]; return p[1] > y !== q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0] ? !odd : odd; }, false);
  const ridgesOf = (f: number): RoofEdge[] => {
    const pts = faces[f].points, mine = planeOf(topWalls[f], f);
    // Counter-clockwise, its inside lies to the left of each edge.
    const spin = Math.sign(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
    return pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (long < 1) return [];
      const inward: Vec2 = [(-(q[1] - p[1]) / long) * spin, ((q[0] - p[0]) / long) * spin];
      const past: Vec2 = [(p[0] + q[0]) / 2 - inward[0] * 0.2, (p[1] + q[1]) / 2 - inward[1] * 0.2];
      const next = faces.findIndex((g, k) => k !== f && inFace(g.points, past));
      return next >= 0 && heightAt(planeOf(topWalls[next], next), past) < heightAt(mine, past) - 1e-4 ? [{ p, q, inward }] : [];
    });
  };
  // A ring between two offsets of the outline, from z0 up to z1.
  const ring = (outer: number, innerBy: number, z0: number, z1: number) => own(own(own(region(outer).subtract(region(innerBy))).extrude(z1 - z0)).translate([0, 0, z0]));
  try {
    const outer = poly(footprintOffset(b, BASE_OUT));
    const g = grooveOf(b);
    const groove = ring(b.play, -b.wall - b.play, b.baseHeight - g, b.baseHeight + 0.01);
    // A floor texture inside the walls, round any courtyard; in each floor between storeys too, the same or that storey's own.
    const floored = (solid: Manifold, out: number, zTop: number, kind: string) => floorFinish(wasm, own, solid, region(out - b.wall - b.play), zTop, b, kind);
    const base = floored(own(own(outer.extrude(b.baseHeight)).subtract(groove)), 0, b.baseHeight, b.floorTexture);
    tiles(base, { id: 'base', name: 'Shaped base', role: 'buildingBase', lie: [0, 0, 0], apart: [0, 0, -12] });
    for (const s of storeys) {
      const lift = (s.n - 1) * 40;
      const last = s.n === storeys.length;
      // The floor under an upper storey: on the walls below, a groove on top for its walls, a frame under it inside the walls below.
      if (s.n > 1) {
        const under = s.floor - FLOORS.slab;
        // Out to its own walls, which stand out past those below by its jetty; its frame inside the walls below.
        const below = storeys[s.n - 2].out;
        const slab = floored(own(own(own(region(s.out + (b.bands ? DETAIL.band : 0)).extrude(FLOORS.slab)).translate([0, 0, under])).subtract(ring(s.out + b.play, s.out - b.wall - b.play, s.floor - g, s.floor + 0.01))), s.out, s.floor, s.floorTexture);
        tiles(slab, { id: 'floor' + s.suffix, name: 'Floor' + s.label, role: 'floor', lie: [0, 0, 0], apart: [0, 0, lift - 8] });
        const frame = ring(below - b.wall - b.play, below - b.wall - b.play - FLOORS.lip, under - FLOORS.lipDepth, under);
        tiles(frame, { id: 'floor' + s.suffix + '-frame', name: 'Floor frame' + s.label, role: 'lip', lie: [0, 0, 0], apart: [0, 0, lift - 16] });
      }
      const rings = ringsOffset(b, s.out), inners = ringsOffset(b, s.out - b.wall), mineWalls = storeyWalls(b, s);
      mineWalls.forEach((w) => {
        const outline = rings[w.ring], inner = inners[w.ring], i = w.index, j = (i + 1) % outline.length;
        // From the bottom of its groove up to the floor above, or the roof.
        let solid = own(own(poly([outline[i], outline[j], inner[j], inner[i]]).extrude(s.height + g + (last && (hip || saw) ? rise + 2 : 0))).translate([0, 0, s.floor - g]));
        if (last) solid = underRoof(solid);
        const mine = s.openings.filter(o => o.wall === w.id);
        for (const o of mine) {
          const z0 = o.type === 'door' ? s.floor - g - 0.01 : s.floor + o.sill;
          const hole = o.shape && o.shape !== 'square' ? shellHole(wasm, own, o, w, s.floor, b.wall, sweep) : sweep([[o.at - o.width / 2, z0], [o.at + o.width / 2, z0], [o.at + o.width / 2, s.floor + o.sill + o.height], [o.at - o.width / 2, s.floor + o.sill + o.height]], [...w.dir, 0], [0, 0, 1], [...w.a, 0], [...w.inward, 0], -1, b.wall + 1);
          solid = own(solid.subtract(hole));
        }
        solid = finishShellWall(wasm, own, solid, w, { floor: s.floor, top: s.top, wall: b.wall, openings: mine }, b, s);
        if (b.quoins || (last && b.cornice !== 'none')) solid = shellStones(wasm, own, solid, w, { floor: s.floor, top: s.top - (last ? corniceDrop(b) : 0), wall: b.wall, openings: mine, turns: turnsOf(w, mineWalls), quoins: b.quoins, cornice: last ? b.cornice : 'none' }, b, s);
        const drop = last ? corniceDrop(b, trimsOut(s.trims)) + (b.cornice !== 'none' ? DETAIL.corniceHigh : 0) : 0;
        solid = shellTrims(wasm, own, solid, w, { floor: s.floor, height: s.height, wall: b.wall, openings: mine, trims: s.trims, turns: turnsOf(w, mineWalls), quoins: b.quoins, drop }, b, s, sweep);
        solid = shellExtras(wasm, own, solid, w, { floor: s.floor, wall: b.wall, openings: mine }, b, s, sweep);
        const broken = breakShellWall(wasm, own, solid, w, s.floor, s, b, breakRoom(b, s, last), sweep);
        solid = broken.solid;
        tiles(solid, { id: w.id + s.suffix, name: w.name + s.label, role: 'wall', ...lay(w), apart: [-w.inward[0] * 20, -w.inward[1] * 20, 8 + lift] }, w, [s.floor - FLOORS.groove, s.top], undefined, broken.loose);
      });
      // A frame prints face up, glued on round its opening.
      s.openings.forEach((o, i) => {
        if (!hasFlatFrame(o) && !hasSash(o)) return;
        const w = mineWalls.find((x) => x.id === o.wall)!; // checkOpenings() put it on one of the storey's walls
        // A set-back window drops into its hole from behind; printed as its wall is, its face up.
        if (o.sash) tiles(shellSash(wasm, own, o, w, s.floor, b.wall, sweep), { id: 'sash-' + (i + 1) + s.suffix, name: frameName(o, i, s).replace(' frame', ' sash'), role: 'frame', ...lay(w), apart: [w.inward[0] * 12, w.inward[1] * 12, 8 + lift] });
        else tiles(shellFrame(o, w, s.floor, { sweep, own, Manifold, wasm }), { id: 'frame-' + (i + 1) + s.suffix, name: frameName(o, i, s), role: 'frame', ...lay(w), apart: [-w.inward[0] * 28, -w.inward[1] * 28, 8 + lift] });
      });
    }
    const roofLift = (storeys.length - 1) * 40 + 30;
    if (saw) {
      // Each tooth a slope over its strip of the plan, out to the overhang, a north light between it and the
      // next, standing on the next tooth's low edge, framed round panes; each slope prints on its underside.
      const T = b.roof * lenT, lt = SAW.thick;
      const plan = own(own(poly(footprintOffset(b, jet + b.overhang)).extrude(rise + 400)).translate([0, 0, top - 200]));
      const inside = own(own(poly(footprintOffset(b, jet - b.wall - b.play)).extrude(rise + 400)).translate([0, 0, top - 200]));
      for (let k = 0; k < b.teeth; k++) {
        const a = teeth!.y0 + k * teeth!.wd, c = a + teeth!.wd, last = k === b.teeth - 1;
        const end = last ? c : c - lt;
        const slope = sweep([[a, sawUnder(k, a)], [end, sawUnder(k, end)], [end, sawUnder(k, end) + T], [a, sawUnder(k, a) + T]], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], -1000, 3000);
        let panel = own(slope.intersect(plan));
        if (!panel.isEmpty()) panel = dressPanel(wasm, own, panel, { top: [0, t, sawUnder(k, 0) + T], eave: [0, a], edges: [], thick: b.roof }, b);
        // Longer than the plate as it prints, laid down its pitch: in pieces end to end.
        if (!panel.isEmpty()) tiles(panel, { id: 'roof-' + (k + 1), name: 'Roof tooth ' + (k + 1), role: 'roof', lie: [-b.pitch, 0, 0], apart: [0, 0, roofLift + k * 6] }, null, undefined, { pitch: b.pitch, thick: T });
        if (last) continue;
        // The north light: from the next tooth's low edge up to this one's high edge, over the inside of the walls.
        const z1 = sawUnder(k, end) + T;
        let light = own(box(-1000, c - lt, top, 3000, c, z1).intersect(inside));
        if (light.isEmpty()) continue;
        const { min, max } = light.boundingBox();
        const panes: Manifold[] = [];
        const n = Math.max(1, Math.round((max[0] - min[0] - SAW.frame) / SAW.bar));
        const step = (max[0] - min[0] - SAW.frame) / n;
        for (let q = 0; q < n; q++) panes.push(box(min[0] + SAW.frame + q * step, c - lt - 1, top + SAW.frame, min[0] + (q + 1) * step, c + 1, z1 - SAW.frame));
        light = own(light.subtract(own(Manifold.union(panes))));
        // Longer than the plate, cut in the middle of a bar: as few pieces as fit.
        const long = Math.max(...room), bars = Array.from({ length: n - 1 }, (_, q) => min[0] + SAW.frame / 2 + (q + 1) * step);
        const cuts: number[] = [];
        let from = min[0];
        while (max[0] - from > long) {
          const next = bars.filter((x) => x > from + 1 && x - from <= long).pop();
          if (next === undefined) throw Error('North light ' + (k + 1) + ' cannot be cut to fit the plate between its panes: a bigger plate, or another number of teeth.');
          cuts.push(next);
          from = next;
        }
        const edges = [min[0] - 1, ...cuts, max[0] + 1];
        const pieces = edges.slice(1).map((e, q) => own(light.intersect(box(edges[q], -1000, -1000, e, 3000, 3000)))).flatMap((piece) => piece.decompose().map(own));
        // Where the plan narrows it may come apart too: each piece its own.
        pieces.forEach((piece, i, all) => result.push({ id: 'light-' + (k + 1) + (all.length > 1 ? '-' + (i + 1) : ''), name: 'North light ' + (k + 1) + (all.length > 1 ? ', ' + (i + 1) + ' of ' + all.length : ''), role: 'wall', solid: piece, outward: [0, 1, 0], apart: [0, 0, roofLift + k * 6 + 3] }));
      }
    } else if (b.roofShape === 'dome') {
      // A cap of a sphere on the walls, trimmed to the outline and its overhang; hollowed by a cone
      // steeper than 45 degrees under it, all inside the shell, so it prints the right way up.
      const { c, h, R } = domeOf(b);
      const zc = top + h - R;
      const sphere = (r: number) => own(own(Manifold.sphere(r, 256)).translate([c[0], c[1], zc]));
      let dome = own(sphere(R).intersect(own(own(poly(footprintOffset(b, jet + b.overhang)).extrude(h + 2)).translate([0, 0, top]))));
      const k = detailScale();
      if (b.domeStyle !== 'smooth') {
        // Ribs up the dome, standing proud of it with upright sides; rings between them on a panelled one.
        const out = R + 1 * k, wide = 2 * k, a = domeOf(b).a, turns = ['octagon', 'round'].includes(b.shape) ? (b.shape === 'round' && b.sides <= 16 ? b.sides : 8) : 12, bars: Manifold[] = [];
        // A rib to each corner of an octagon or a round plan, the rest evenly.
        const first = Math.atan2(footprintPoints(b)[0][1] - c[1], footprintPoints(b)[0][0] - c[0]);
        const corners = ['octagon', 'round'].includes(b.shape) && turns === footprintPoints(b).length ? footprintPoints(b).map((p) => Math.atan2(p[1] - c[1], p[0] - c[0])) : Array.from({ length: turns }, (_, q) => first + (2 * Math.PI * q) / turns);
        for (const w of corners) bars.push(own(own(box(4 * k, -wide / 2, top, a + 40, wide / 2, top + h + 5).rotate([0, 0, (w * 180) / Math.PI])).translate([c[0], c[1], 0])));
        const ringAt = (r: number) => bars.push(own(own(own(Manifold.cylinder(h + 5, r + wide / 2, r + wide / 2, 96)).subtract(own(own(Manifold.cylinder(h + 7, r - wide / 2, r - wide / 2, 96)).translate([0, 0, -1])))).translate([c[0], c[1], top])));
        if (b.domeStyle === 'panels') for (const s of [0.36, 0.62, 0.86]) ringAt(a * s);
        const skin = own(own(sphere(out).intersect(own(own(poly(footprintOffset(b, jet + b.overhang)).extrude(h + 2 + k)).translate([0, 0, top])))).intersect(own(Manifold.union(bars))));
        dome = own(dome.add(tagged(own, skin, 'stripes', ACCENT_MARK)));
      }
      const L = lanternOf(b);
      let flat = 0;
      if (b.lantern) {
        // A flat for the lantern to stand on.
        flat = zc + Math.sqrt(R * R - L.flat * L.flat);
        dome = own(dome.subtract(box(c[0] - L.flat - 1, c[1] - L.flat - 1, flat, c[0] + L.flat + 1, c[1] + L.flat + 1, flat + h)));
      }
      // The hollow: the widest cone steeper than 45 degrees that stays inside the shell, on the tops of
      // the walls, inside their inner faces; the solid round it is left to the slicer's infill.
      const inner = footprintOffset(b, -b.wall - b.play);
      const rIn = Math.min(...inner.map((p, i) => {
        const q = inner[(i + 1) % inner.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
        return Math.abs((c[0] - p[0]) * dy - (c[1] - p[1]) * dx) / l;
      }));
      const t = Math.tan((DOME.cone * Math.PI) / 180), Ri = R - DOME.shell;
      const fits = (rc: number) => {
        for (let k = 0; k <= 60; k++) {
          const r = (rc * k) / 60;
          if (top + (rc - r) * t > Math.min(zc + Math.sqrt(Math.max(0, Ri * Ri - r * r)), flat ? flat - DOME.shell : Infinity)) return false;
        }
        return true;
      };
      let lo = 0, hi = rIn;
      for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
      if (lo > 2) dome = own(dome.subtract(own(own(Manifold.cylinder(lo * t, lo, 0, 128)).translate([c[0], c[1], top - 0.01]))));
      const { min, max } = dome.boundingBox();
      const [x, y] = [max[0] - min[0], max[1] - min[1]];
      if (plate && !((x <= room[0] && y <= room[1]) || (x <= room[1] && y <= room[0]))) throw Error('The dome is ' + Math.round(x) + ' × ' + Math.round(y) + ' mm: too big for the plate. A dome prints whole: make the building smaller, or the roof flat.');
      result.push({ id: 'roof', name: 'Dome', role: 'roof', solid: dome, lie: [0, 0, 0], apart: [0, 0, roofLift] });
      if (b.lantern) {
        // A drum with eight panes, its cap a cone, a ball of a finial; it stands on its foot.
        const N = 8, turn = 180 / N, cyl = (hh: number, r0: number, r1: number, z: number) => own(own(own(Manifold.cylinder(hh, r0, r1, N)).rotate([0, 0, turn])).translate([c[0], c[1], z]));
        const eave = 1.6 * k, z1 = flat + L.drum;
        const glass: Manifold[] = [];
        const apothem = L.r * Math.cos(Math.PI / N), side = 2 * L.r * Math.sin(Math.PI / N);
        for (let q = 0; q < N; q++) glass.push(own(own(box(apothem - 0.6 * k, -side / 2 + 1.2 * k, flat + 2 * k, apothem + 1, side / 2 - 1.2 * k, z1 - 1.4 * k).rotate([0, 0, (360 * q) / N])).translate([c[0], c[1], 0])));
        let body = own(cyl(L.drum + 0.01, L.r, L.r, flat).subtract(tagged(own, own(Manifold.union(glass)), 'glass', ACCENT_MARK)));
        const cap = own(Manifold.union([cyl(eave, L.r, L.r + eave, z1), cyl(L.cap, L.r + eave, 1.4 * k, z1 + eave - 0.01), own(own(Manifold.cylinder(5 * k, 1.4 * k, 0.7 * k, 16)).translate([c[0], c[1], z1 + eave + L.cap - 0.02]))]));
        body = own(body.add(painted(own, cap, 'trim')));
        result.push({ id: 'lantern', name: 'Lantern', role: 'wall', solid: body, lie: [0, 0, 0], apart: [0, 0, roofLift + 15] });
      }
    } else if (!hip) {
      let roof = own(own(region(jet + b.overhang).extrude(b.roof)).translate([0, 0, top]));
      if (b.felt) roof = feltRoof(wasm, own, roof, b.roof, b);
      tiles(roof, { id: 'roof', name: 'Shaped flat roof', role: 'roof', lie: [0, 0, 0], apart: [0, 0, roofLift] });
      const k = detailScale();
      let on = top + b.roof;
      const sign = b.roofText ? roofSign(b) : null, thick = CROWN.board * k;
      if (b.crown) {
        // Two steps, each a rim round a flat, lying as they stand.
        const steps: Manifold[] = [];
        CROWN.inset.forEach((inset, i) => {
          const z0 = i ? on - 0.01 : on, high = CROWN.high[i] * k, outer = region(-inset * k);
          steps.push(own(own(outer.extrude(on + high - z0)).translate([0, 0, z0])));
          steps.push(painted(own, own(own(own(outer.subtract(region(-(inset + CROWN.rim) * k))).extrude(high + 0.8 * k)).translate([0, 0, on])), 'trim'));
          on += high;
        });
        let crown = own(Manifold.union(steps));
        if (sign) crown = own(crown.subtract(box(sign.x - sign.long / 2 - b.play, sign.y - thick - b.play, on - CROWN.slot * k, sign.x + sign.long / 2 + b.play, sign.y + b.play, on + 1)));
        tiles(crown, { id: 'crown', name: 'Roof crown', role: 'roof', lie: [0, 0, 0], apart: [0, 0, roofLift + 12] });
      }
      if (sign) {
        // A board with a rounded top, its letters raised: standing in the crown's slot, or on the roof.
        const z0 = b.crown ? on - CROWN.slot * k : on, zt = on + sign.high, r = Math.min(sign.high * 0.45, sign.long / 4), [x0, x1] = [sign.x - sign.long / 2, sign.x + sign.long / 2];
        const arc = (cx: number, from: number) => Array.from({ length: 9 }, (_, q): Vec2 => { const w = from + (q * Math.PI) / 16; return [cx + r * Math.cos(w), zt - r + r * Math.sin(w)]; });
        const shape: Ring = [[x0, z0], [x1, z0], ...arc(x1 - r, 0), ...arc(x0 + r, Math.PI / 2)];
        const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], Y: Vec3 = [0, 1, 0], y0 = sign.y - thick;
        const [w0, w1] = letterDepth(false), text = own(textShape(wasm, own, b.roofText, sign.h).translate([sign.x - textWidth(b.roofText, sign.h) / 2, on + (sign.high - sign.h) / 2]));
        const outline = poly(shape), inner = own(outline.offset(-1.4 * k, 'Round')), rim = own(own(outline.subtract(inner)).intersect(poly([[x0 - 1, on + 0.2], [x1 + 1, on + 0.2], [x1 + 1, zt + 1], [x0 - 1, zt + 1]])));
        const board = painted(own, sweep(outline, X, Z, [0, 0, 0], Y, y0, sign.y), 'door');
        const marks = [sweep(text, X, Z, [0, y0, 0], Y, -w1, -w0), sweep(rim, X, Z, [0, y0, 0], Y, -w1, 0.01)];
        result.push({ id: 'roofsign', name: 'Sign on the roof', role: 'wall', solid: own(board.add(painted(own, own(Manifold.union(marks)), 'trim'))), outward: [0, -1, 0], apart: [0, 0, roofLift + 24] });
      }
    } else {
      // Each panel: as thick as the roof over its plane, over its wall's face of the plan, out to the eaves.
      roofPanels(b).forEach(({ id, name, wall: w }, f) => {
        const [a, c, k] = planeOf(w, f), len = Math.hypot(a, c, 1), pitch = (Math.atan(slopeOf(f)) * 180) / Math.PI;
        let panel = trim(facePrism(f), [-a, -c, 1], k / len);
        panel = trim(panel, [a, c, -1], -(k + b.roof * len) / len);
        const bodies = panel.decompose();
        const kept = bodies.filter((q) => q.volume() > 0.5);
        bodies.filter((q) => !kept.includes(q)).forEach((q) => q.delete());
        kept.forEach(own);
        if (!kept.length) return;
        let solid = kept.length === 1 ? kept[0] : own(Manifold.union(kept));
        if (b.roofTexture !== 'plain' || b.ridgeTiles) solid = dressPanel(wasm, own, solid, { top: topPlane(w, f), eave: eaves[w.ring][w.index], edges: b.ridgeTiles ? ridgesOf(f) : [], thick: b.roof }, b);
        // Laid flat on its underside: turned so it rises along y, then down by its pitch.
        const part: KitPart & { turn: number[] } = { id, name, role: 'roof', solid, turn: [90 - (Math.atan2(w.inward[1], w.inward[0]) * 180) / Math.PI, -pitch], apart: [-w.inward[0] * 10, -w.inward[1] * 10, roofLift] };
        // How big it is laid flat on the plate.
        const laid = (s: Manifold) => {
          const printed = s.rotate([0, 0, part.turn[0]]), flat = printed.rotate([part.turn[1], 0, 0]);
          const { min, max } = flat.boundingBox();
          printed.delete();
          flat.delete();
          return [max[0] - min[0], max[1] - min[1]];
        };
        const fits = (s: Manifold) => { const [x, y] = laid(s); return !plate || (x <= room[0] && y <= room[1]) || (x <= room[1] && y <= room[0]); };
        // Longer than the plate, it is cut straight up its slope into pieces as long, glued end to end.
        let pieces = [solid];
        const dir: Vec3 = [w.inward[1], -w.inward[0], 0], along = solid.rotate([0, 0, part.turn[0]]), span = along.boundingBox();
        along.delete();
        for (let n = 2; n <= 8 && !pieces.every(fits); n++) {
          const step = (span.max[0] - span.min[0]) / n;
          pieces = Array.from({ length: n }, (_, i) => {
            let piece = solid;
            if (i) piece = trim(piece, dir, span.min[0] + i * step);
            if (i < n - 1) piece = trim(piece, [-dir[0], -dir[1], 0], -(span.min[0] + (i + 1) * step));
            return piece;
          });
        }
        if (!pieces.every(fits)) {
          const [x, y] = laid(solid);
          throw Error(name + ' is ' + Math.round(x) + ' × ' + Math.round(y) + ' mm: too big for the plate, also in pieces. Make the building smaller, or the roof flat.');
        }
        pieces.forEach((piece, i) => result.push({ ...part, ...(pieces.length > 1 && { id: id + '-' + (i + 1), name: name + ', piece ' + (i + 1) + ' of ' + pieces.length }), solid: own(piece.translate([0, 0, 0])) }));
      });
    }
    if (b.roofEdge) for (const p of result) if (p.role === 'roof' && /^roof/.test(p.id)) p.solid = edgedRoof(own, p.solid, region(jet + b.overhang), b.roofEdge);
    // Props: on a storey's floor, or on the table outside; each runs into nothing.
    const ids = propPartIds(b.props);
    let k = 0;
    b.props.forEach((p) => {
      const [fw, fd] = propFootprint(p.type, p.rotation);
      const square: Ring[] = [closed([[p.x, p.y], [p.x + fw, p.y], [p.x + fw, p.y + fd], [p.x, p.y + fd]])];
      // In a courtyard it stands on the base, its paving; outside, on the table.
      const z = p.storey >= 0 ? storeys[p.storey].floor : inCourtyard(b, square) ? b.baseHeight : 0;
      for (const q of placeProp(wasm, own, p, z)) {
        const id = ids[k++];
        for (const other of result) {
          if (/^prop-/.test(other.id)) continue;
          const both = q.solid.intersect(other.solid);
          const v = both.volume();
          both.delete();
          if (v > 0.01) throw Error(id.name + ' runs into the ' + other.name.toLowerCase() + ': move it.');
        }
        result.push({ ...id, solid: q.solid, turn: q.pose, apart: [0, 0, p.storey < 0 ? 0 : p.storey * 40 + 6] });
      }
    });
    // Every solid kept in a part is the part's own: nothing freed under it.
    for (const p of result) { const i = temp.indexOf(p.solid); if (i >= 0) temp.splice(i, 1); }
    result.push(...buildShellHeaps(wasm, own, footprintHeaps(b), b, breakRoom(b, storeys[0], false), result));
    return result;
  } catch (err) {
    result.forEach(p => { const i = temp.indexOf(p.solid); if (i >= 0) temp.splice(i, 1); p.solid.delete(); });
    throw err;
  } finally { temp.forEach(s => s.delete()); }
}
