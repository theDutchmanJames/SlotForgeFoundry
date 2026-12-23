// The finer details the two kinds of pit building share: their doors, more
// and finer panes, lines along the walls and felt on the roof, doors and
// windows on the back, and a cooling unit on the roof of each bay. A bay
// prints standing on its end, so what runs along the row prints straight up;
// everything else is a flat part of its own, glued on.
import { DETAIL } from './detail-sizes.ts';
import { painted } from './building-texture.ts';
import { thicknessTable } from './thickness.ts';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

export interface PitDetail {
  /** Panes across the glazing of a bay, and whether a bar runs across them near the top. */
  panes: number;
  transom: boolean;
  /** Lines along the front and the back wall, felt on the roof. */
  lines: boolean;
  felt: boolean;
  /** Windows in both ends of the row, which are closed; doors and windows on the back wall; a cooling unit and a rooflight on each bay's roof. */
  ends: boolean;
  rear: boolean;
  units: boolean;
}
export const PIT_DETAIL_DEFAULTS = Object.freeze({ panes: 2, transom: false, lines: false, felt: false, ends: false, rear: false, units: false });
export const PIT_DOORS = Object.freeze([['panel', 'Up-and-over'], ['roller', 'Roller'], ['windows', 'Roller, a row of windows']]);
export const PIT_DETAIL = thicknessTable({
  line: 7, lineDeep: 0.5, // lines so far apart, so deep
  doorWide: 22, doorHigh: 44, windowWide: 30, windowHigh: 20, border: 2.2, plate: 1, proud: 2, sill: 3.2,
  unit: [24, 18, 11],
  light: [44, 18, 5], lightBorder: 2.4, // a rooflight: long, wide, high, its frame
  endWindow: [34, 20], endBar: 2,
  windowsHigh: 9, // the row of windows in a door
}, {}, {}, { except: ['lineDeep', 'plate'] });
const PANES = [1, 8];
export const doorName = (door: string) => (door === 'panel' ? 'Up-and-over door ' : 'Roller door ');

export function checkPitDetail(m: PitDetail & { door: string }) {
  if (!PIT_DOORS.some(([id]) => id === m.door)) throw Error('Choose an up-and-over door, a roller door or one with windows.');
  if (!Number.isInteger(m.panes) || m.panes < PANES[0] || m.panes > PANES[1]) throw Error('The glazing has ' + PANES[0] + ' to ' + PANES[1] + ' panes a bay.');
  for (const [key, name] of [['transom', 'a bar across its panes'], ['lines', 'lines along its walls'], ['felt', 'roofing felt'], ['ends', 'windows in its ends'], ['rear', 'doors and windows on the back'], ['units', 'cooling units and rooflights']] as const)
    if (typeof m[key] !== 'boolean') throw Error('Choose whether the pit building has ' + name + '.');
}

type Box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => Manifold;
/** A garage door: a plate from y0 back to y1, its face towards the lane with panels, ribs, or ribs and a row of windows. */
export function pitDoor(wasm: Wasm, own: Own, box: Box, door: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const H = z1 - z0, plate = box(x0, y0, z0, x1, y1, z1), marks: Manifold[] = [];
  if (door === 'panel') {
    for (const k of [1, 2, 3]) marks.push(box(x0 - 1, y0 - 1, z0 + (k * H) / 4 - 0.5, x1 + 1, y0 + 0.6, z0 + (k * H) / 4 + 0.5));
    return own(plate.subtract(own(wasm.Manifold.union(marks))));
  }
  const high = door === 'windows' ? Math.min(PIT_DETAIL.windowsHigh, H / 3) : 0, w0 = z0 + H * 0.58, w1 = w0 + high;
  for (let z = z0 + 2.5; z + 1.6 <= z1; z += 5) if (!high || z + 1.6 < w0 - 0.8 || z > w1 + 0.8) marks.push(box(x0 + 0.5, y0 - 1, z, x1 - 0.5, y0 + 0.01, z + 1.6));
  if (high) {
    const a = x0 + 2, b = x1 - 2, n = Math.max(2, Math.round((b - a) / 12)), step = (b - a) / n, bar = 1.2;
    const holes = Array.from({ length: n }, (_, k) => box(a + k * step + bar / 2, y0 - 2, w0 + bar, a + (k + 1) * step - bar / 2, y0 - 0.001, w1 - bar));
    marks.push(painted(own, own(box(a, y0 - 1, w0, b, y0 + 0.01, w1).subtract(own(wasm.Manifold.union(holes)))), 'trim'));
  }
  return own(plate.add(own(wasm.Manifold.union(marks))));
}

/** Where the panes of a bay stand between a and b, a mullion between each two: finer bars between more than two. */
export function paneSpans(m: PitDetail, a: number, b: number, mullion: number): Vec2[] {
  const bar = m.panes > 2 ? Math.min(mullion, 2.4) : mullion, w = (b - a - (m.panes - 1) * bar) / m.panes;
  if (w < 5) throw Error('The glazing has too many panes for a bay this wide: at most ' + Math.max(1, Math.floor((b - a + bar) / (5 + bar))) + '.');
  return Array.from({ length: m.panes }, (_, k): Vec2 => [a + k * (w + bar), a + k * (w + bar) + w]);
}
/** Up the glass: from its sill to its head, in two where a bar runs across it and there is room for one. */
export const paneHeights = (m: PitDetail, len: number): Vec2[] => (m.transom && len > 16 ? [[3, len * 0.7 - 1], [len * 0.7 + 1, len - 3]] : [[3, len - 3]]);

/** V-grooves of a profile in (y, z): along a wall facing the way `out` along y, or along a roof. Each runs the length of a bay. */
export function wallLines(poly: (pts: Vec2[]) => CrossSection, y: number, out: 1 | -1, z0: number, z1: number) {
  const d = PIT_DETAIL.lineDeep, cuts: CrossSection[] = [];
  for (let z = z0 + PIT_DETAIL.line; z < z1 - 2; z += PIT_DETAIL.line) cuts.push(poly([[y + out * d, z - 2 * d], [y + out * d, z + 2 * d], [y - out * d, z]]));
  return cuts;
}
export function roofLines(poly: (pts: Vec2[]) => CrossSection, z: number, y0: number, y1: number) {
  const d = PIT_DETAIL.lineDeep, n = Math.max(1, Math.round((y1 - y0) / DETAIL.felt)), cuts: CrossSection[] = [];
  for (let k = 1; k < n; k++) {
    const y = y0 + (k * (y1 - y0)) / n;
    cuts.push(poly([[y - 2 * d, z + d], [y + 2 * d, z + d], [y, z - d]]));
  }
  return cuts;
}

/**
 * The windows in an end of the row, to be cut out of it: between y0 and y1,
 * on the ground floor and, where there is one, upstairs. An end lies flat on
 * the plate, on its own or under the bay standing on it.
 */
export function endWindows(box: Box, x0: number, x1: number, floors: readonly { y0: number; y1: number; z0: number; z1: number }[]) {
  const [wide, high] = PIT_DETAIL.endWindow as unknown as number[], bar = PIT_DETAIL.endBar, cuts: Manifold[] = [];
  for (const { y0, y1, z0, z1 } of floors) {
    const h = Math.min(high, (z1 - z0) * 0.45), w = Math.min(wide, (y1 - y0) * 0.36), n = 3, step = (w + bar) / n, z = z0 + (z1 - z0) * 0.32;
    if (w < 9 || h < 5) continue;
    for (const at of [0.27, 0.73]) for (let i = 0; i < n; i++) {
      const a = y0 + (y1 - y0) * at - w / 2 + i * step;
      cuts.push(box(x0 - 1, a, z, x1 + 1, a + step - bar, z + h));
    }
  }
  return cuts;
}

/** What the details add to a bay as parts of their own. */
export function pitDetailParts(m: PitDetail, k: number, upper: boolean): KitPartInfo[] {
  return [
    ...(m.rear ? [{ id: 'reardoor-' + k, name: 'Back door ' + k, role: 'door' }, { id: 'rearwindow-' + k, name: 'Back window ' + k, role: 'frame' }] : []),
    ...(m.rear && upper ? [{ id: 'rearupper-' + k, name: 'Back window upstairs ' + k, role: 'frame' }] : []),
    ...(m.units ? [{ id: 'unit-' + k, name: 'Roof unit ' + k, role: 'floor' }, { id: 'light-' + k, name: 'Rooflight ' + k, role: 'floor' }] : []),
  ];
}
export interface BayPlace { x0: number; x1: number; back: number; floor: number; ceiling: number; upper: Vec2 | null; roof: number }
/** The same, built: on the back wall (facing +y at `back`) and on the roof of a bay. */
export function buildPitDetail(wasm: Wasm, own: Own, box: Box, m: PitDetail, k: number, at: BayPlace): KitPart[] {
  const S = PIT_DETAIL, W = at.x1 - at.x0, D = at.back, out: KitPart[] = [];
  const union = (list: Manifold[]) => own(wasm.Manifold.union(list));
  const names = new Map(pitDetailParts(m, k, !!at.upper).map((p) => [p.id, p]));
  const add = (id: string, solid: Manifold, rest: Partial<KitPart>) => out.push({ ...names.get(id)!, solid, ...rest } as KitPart);
  // A window glued on: a frame round its panes, a sill that stands out further.
  const window = (id: string, cx: number, z0: number, wide: number, high: number) => {
    const b = S.border, bar = 1.2, a = cx - wide / 2, c = cx + wide / 2, n = Math.max(2, Math.round(wide / 10)), step = (wide - 2 * b + bar) / n;
    const holes: Manifold[] = [];
    const mid = z0 + high * 0.62;
    for (let i = 0; i < n; i++) for (const [lo, hi] of [[z0 + b, mid - bar / 2], [mid + bar / 2, z0 + high - b]]) holes.push(box(a + b + i * step, D - 1, lo, a + b + (i + 1) * step - bar, D + S.proud + 1, hi));
    add(id, union([own(box(a, D, z0, c, D + S.proud, z0 + high).subtract(union(holes))), box(a - 1.5, D, z0 - 1.6, c + 1.5, D + S.sill, z0 + 0.4)]), { outward: [0, 1, 0], apart: [0, 18, 0] });
  };
  if (m.rear) {
    const wide = Math.min(S.doorWide, W * 0.28), high = Math.min(S.doorHigh, at.ceiling - at.floor - 6), cx = at.x0 + W * 0.27, b = S.border;
    const a = cx - wide / 2, c = cx + wide / 2, z = at.floor;
    // Its frame, its leaf set back in it with raised panels.
    const frame = own(box(a, D, z, c, D + S.proud, z + high).subtract(box(a + b, D - 1, z - 1, c - b, D + S.proud + 1, z + high - b)));
    const leaf = box(a + b - 0.01, D, z, c - b + 0.01, D + S.plate, z + high - b + 0.01), panels: Manifold[] = [];
    const lw = (wide - 2 * b - 4.5) / 2, lh = (high - b - 6) / 3;
    if (lw > 1.5 && lh > 2) for (const i of [0, 1]) for (const j of [0, 1, 2]) panels.push(box(a + b + 1.5 + i * (lw + 1.5), D + S.plate - 0.01, z + 1.5 + j * (lh + 1.5), a + b + 1.5 + i * (lw + 1.5) + lw, D + S.plate + 0.5, z + 1.5 + j * (lh + 1.5) + lh));
    add('reardoor-' + k, union([painted(own, frame, 'trim'), leaf, ...panels]), { outward: [0, 1, 0], apart: [0, 18, 0] });
    const ww = Math.min(S.windowWide, W * 0.36), wh = Math.min(S.windowHigh, (at.ceiling - at.floor) * 0.4);
    window('rearwindow-' + k, at.x0 + W * 0.7, at.floor + high - wh, ww, wh);
    if (at.upper) window('rearupper-' + k, at.x0 + W / 2, at.upper[0] + (at.upper[1] - at.upper[0]) * 0.35, Math.min(W * 0.55, 2 * S.windowWide), Math.min(S.windowHigh, (at.upper[1] - at.upper[0]) * 0.45));
  }
  if (m.units) {
    // A box with louvres of 45° V-grooves in its sides, a round fan guard on top.
    const [ux, uy, uz] = S.unit as unknown as number[], cx = at.x0 + W * 0.68, cy = D * 0.68, z = at.roof;
    const grooves: Manifold[] = [];
    const ring = (half: number): Ring => [[cx - ux / 2 - half, cy - uy / 2 - half], [cx + ux / 2 + half, cy - uy / 2 - half], [cx + ux / 2 + half, cy + uy / 2 + half], [cx - ux / 2 - half, cy + uy / 2 + half]];
    const slab = (z0: number, z1: number, h0: number, h1: number) => {
      const [p, q] = [ring(h0), ring(h1)];
      return own(wasm.Manifold.hull([...p.map(([x, y]): [number, number, number] => [x, y, z0]), ...q.map(([x, y]): [number, number, number] => [x, y, z1])]));
    };
    const d = 0.6;
    for (let g = z + 2; g + 2 * d < z + uz - 1.5; g += 2) grooves.push(own(box(cx - ux, cy - uy, g, cx + ux, cy + uy, g + 2 * d).subtract(union([slab(g - 0.01, g + d, 0.01, -d), slab(g + d, g + 2 * d + 0.01, -d, 0.01)]))));
    const r = Math.min(ux, uy) / 2 - 1.5;
    const cyl = (rad: number, z0: number, z1: number) => own(own(wasm.Manifold.cylinder(z1 - z0, rad, rad, 40)).translate([cx, cy, z0]));
    const guard = union([own(cyl(r, z + uz - 0.01, z + uz + 0.8).subtract(cyl(r - 1, z + uz - 1, z + uz + 2))), box(cx - r + 0.4, cy - 0.5, z + uz - 0.01, cx + r - 0.4, cy + 0.5, z + uz + 0.8), box(cx - 0.5, cy - r + 0.4, z + uz - 0.01, cx + 0.5, cy + r - 0.4, z + uz + 0.8)]);
    add('unit-' + k, own(own(slab(z, z + uz, 0, 0).subtract(union(grooves))).add(guard)), { lie: [0, 0, 0], apart: [0, 0, 24] });
    // A rooflight: a box with its panes sunk between bars.
    const [lx, ly, lz] = S.light as unknown as number[], b = S.lightBorder, w = Math.min(lx, W * 0.5), px = at.x0 + W * 0.36, py = D * 0.36, n = 4, step = (w - b) / n;
    const glass = Array.from({ length: n }, (_, i) => box(px - w / 2 + b + i * step, py - ly / 2 + b, z + lz - 1, px - w / 2 + (i + 1) * step, py + ly / 2 - b, z + lz + 1));
    add('light-' + k, own(box(px - w / 2, py - ly / 2, z, px + w / 2, py + ly / 2, z + lz).subtract(union(glass))), { lie: [0, 0, 0], apart: [0, 0, 24] });
  }
  return out;
}
