// The finer details the two kinds of pit building share: their doors, more
// and finer panes, lines along the walls and felt on the roof, doors and
// windows on the back, and a cooling unit on the roof of each bay. A bay
// prints standing on its end, so what runs along the row prints straight up;
// everything else is a flat part of its own, glued on.
import { DETAIL } from './detail-sizes.ts';
import { ACCENT_MARK, checkWorn, faceCuts, jointPolygons, painted, roomIn, tagged, TRIM_MARK, WALL_TEXTURES } from './building-texture.ts';
import { detailScale, thicknessTable } from './thickness.ts';
import { patternOf } from './textures/registry.ts';
import { dusted } from './wall-finish.ts';
import type { Mat4 } from 'manifold-3d';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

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
  /** Joints cut into the ends and the back wall: one of PIT_WALLS. */
  wallTexture: string;
  /** How worn those are, 0 to 100. */
  wear: number;
}
export const PIT_DETAIL_DEFAULTS = Object.freeze({ panes: 2, transom: false, lines: false, felt: false, ends: false, rear: false, units: false, wallTexture: 'plain', wear: 0 });
/** What its ends and its back wall can be built of. */
export const PIT_WALLS = Object.freeze(WALL_TEXTURES.filter(([id]) => !['planks', 'timber', 'weathered'].includes(id)));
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
  if (!PIT_WALLS.some(([id]) => id === m.wallTexture)) throw Error('Choose what the walls of the pit building are built of from the list.');
  checkWorn(m.wear);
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
/** The grooves between the boards of a deck, from y0 to y1. */
export function deckLines(poly: (pts: Vec2[]) => CrossSection, z: number, y0: number, y1: number) {
  const d = PIT_DETAIL.lineDeep * 0.8, cuts: CrossSection[] = [];
  for (let y = y0 + 4; y < y1 - 1.5; y += 4) cuts.push(poly([[y - d, z + d], [y + d, z + d], [y, z - d]]));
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
export function endWindows(box: Box, x0: number, x1: number, floors: readonly EndFloor[]) {
  const bar = PIT_DETAIL.endBar;
  return endPlaces(floors).flatMap(([y0, z0, y1, z1]) => {
    const n = 3, step = (y1 - y0 + bar) / n;
    return Array.from({ length: n }, (_, i) => box(x0 - 1, y0 + i * step, z0, x1 + 1, y0 + (i + 1) * step - bar, z1));
  });
}
export interface EndFloor { y0: number; y1: number; z0: number; z1: number }
/** Where those windows are: [y0, z0, y1, z1] each. */
function endPlaces(floors: readonly EndFloor[]) {
  const [wide, high] = PIT_DETAIL.endWindow as unknown as number[], out: number[][] = [];
  for (const { y0, y1, z0, z1 } of floors) {
    const h = Math.min(high, (z1 - z0) * 0.45), w = Math.min(wide, (y1 - y0) * 0.36), z = z0 + (z1 - z0) * 0.32;
    if (w < 9 || h < 5) continue;
    for (const at of [0.27, 0.73]) out.push([y0 + (y1 - y0) * at - w / 2, z, y0 + (y1 - y0) * at + w / 2, z + h]);
  }
  return out;
}
/** Their frames, glued on: the parts at the ends of the row. */
export const endFrameParts = (m: PitDetail, left: readonly EndFloor[], right: readonly EndFloor[]): KitPartInfo[] =>
  m.ends ? ([['left', left], ['right', right]] as const).flatMap(([side, floors]) => endPlaces(floors).map((_, i) => ({ id: 'endwindow-' + side + '-' + (i + 1), name: 'End window, ' + side + ' ' + (i + 1), role: 'frame' }))) : [];
/** The same, built: on the face at xl looking left and the one at xr looking right. */
export function buildEndFrames(wasm: Wasm, own: Own, box: Box, m: PitDetail, left: readonly EndFloor[], right: readonly EndFloor[], xl: number, xr: number): KitPart[] {
  const S = PIT_DETAIL, b = S.border, names = endFrameParts(m, left, right);
  const one = (floors: readonly EndFloor[], x: number, out: 1 | -1) => {
    const holes = endWindows(box, x - 5, x + 5, floors), at = (from: number, to: number) => (out > 0 ? [x + from, x + to] : [x - to, x - from]);
    return endPlaces(floors).map(([y0, z0, y1, z1], i) => {
      const [a, c] = at(0, S.proud), [, d] = [0, S.sill], [e, f] = at(0, d);
      const frame = own(box(a, y0 - b, z0 - b, c, y1 + b, z1 + b).subtract(own(wasm.Manifold.union(holes.slice(3 * i, 3 * i + 3)))));
      return own(wasm.Manifold.union([frame, box(e, y0 - b - 1.5, z0 - b - 1.4, f, y1 + b + 1.5, z0 - b + 0.4)]));
    });
  };
  if (!m.ends) return [];
  const solids = [...one(left, xl, -1).map((solid) => ({ solid, out: -1 })), ...one(right, xr, 1).map((solid) => ({ solid, out: 1 }))];
  return solids.map(({ solid, out }, i) => ({ ...names[i], solid, outward: [out, 0, 0], apart: [out * 18, 0, 0] }) as KitPart);
}

/** A flat face of a bay with joints cut into it: at x or y = `at`, looking the way `out`, from u0 to u1 along it and z0 to z1 up it. */
export interface PitFace { axis: 'x' | 'y'; at: number; out: 1 | -1; u0: number; u1: number; z0: number; z1: number; windows?: readonly EndFloor[]; clear?: readonly number[][] }
const area = (r: readonly (readonly number[])[]) => r.reduce((t, [x, y], i) => t + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0);
/** Cuts the joints of the walls' texture, and their wear, into some faces of a solid; its walls are `thick`. */
export function pitWalls(wasm: Wasm, own: Own, m: PitDetail, body: Manifold, thick: number, faces: readonly PitFace[]) {
  if (m.wallTexture === 'plain' && !m.wear) return body;
  const deep = PIT_DETAIL.lineDeep, cuts: Manifold[] = [], patterned: Manifold[] = [];
  for (const f of faces) {
    const rings = jointPolygons(m.wallTexture, [f.u0, f.u1], [f.z0, f.z1], { textureScale: 100, textureJoint: 0.6 }, f.axis === 'x' ? 3 : 5).map((r) => (area(r) < 0 ? [...r].reverse() : r) as Ring);
    const pattern = !!patternOf('wall', m.wallTexture);
    if (!rings.length && !pattern && !m.wear) continue;
    const whole: Ring = [[f.u0, f.z0], [f.u1, f.z0], [f.u1, f.z1], [f.u0, f.z1]];
    let cs = own(new wasm.CrossSection([whole], 'NonZero'));
    const b = PIT_DETAIL.border;
    for (const [y0, z0, y1, z1] of endPlaces(f.windows ?? [])) cs = own(cs.subtract(own(new wasm.CrossSection([[[y0 - b, z0 - b], [y1 + b, z0 - b], [y1 + b, z1 + b], [y0 - b, z1 + b]]], 'NonZero'))));
    // Over the socket of a tab the wall is thin: no joints there. [u0, z0, u1, z1] each.
    for (const [u0, z0, u1, z1] of f.clear ?? []) cs = own(cs.subtract(own(new wasm.CrossSection([[[u0, z0], [u1, z0], [u1, z1], [u0, z1]]], 'NonZero'))));
    if (cs.isEmpty()) continue;
    // A pattern or wear, in the room left for it; a bay prints on its end, so its walls stand.
    if (pattern || m.wear) {
      const x: Vec3 = f.axis === 'x' ? [0, 1, 0] : [1, 0, 0], n: Vec3 = f.axis === 'x' ? [1, 0, 0] : [0, 1, 0], in3 = n.map((v) => -f.out * v), o = n.map((v) => (f.at + f.out) * v);
      patterned.push(...faceCuts(wasm, own, m.wallTexture, { textureScale: pattern ? 100 * detailScale() : 100, textureJoint: 0.6, textureDepth: deep, wear: m.wear }, { place: 'wall', x: [f.u0, f.u1], y: [f.z0, f.z1], seed: f.axis === 'x' ? 3 : 5, standing: true, most: roomIn(thick, { textureDepth: deep }), clip: { inner: cs, corner: cs }, at: (q) => own(q.transform([...x, 0, 0, 0, 1, 0, ...in3, 0, ...o, 1] as Mat4)) }));
    }
    if (pattern || !rings.length) continue;
    // Along the face, up it, out of it.
    const lines = own(own(new wasm.CrossSection(rings, 'NonZero')).intersect(cs));
    if (lines.isEmpty()) continue;
    const w0 = f.at - (f.out > 0 ? deep : 1), prism = own(lines.extrude(deep + 1));
    cuts.push(own(prism.transform(f.axis === 'x' ? [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, w0, 0, 0, 1] : [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, w0, 0, 1])));
  }
  if (cuts.length) body = own(body.subtract(tagged(own, own(wasm.Manifold.union(cuts)), m.wallTexture, 1, 'wall')));
  return patterned.length ? dusted(own, wasm, own(body.subtract(own(wasm.Manifold.union(patterned))))) : body;
}
/** Shows some regions of a solid in another colour: 'trim', or a finish (building-colours.ts, FINISHES). Its shape stays as it is. */
export function pitSkins(wasm: Wasm, own: Own, body: Manifold, skins: readonly (readonly [string, Manifold | null])[]) {
  const pieces: Manifold[] = [];
  let rest = body;
  for (const [kind, region] of skins) {
    if (!region) continue;
    const piece = own(rest.intersect(region));
    if (piece.isEmpty()) continue;
    pieces.push(tagged(own, piece, kind, kind === 'trim' ? TRIM_MARK : ACCENT_MARK, 'finish'));
    rest = own(rest.subtract(region));
  }
  return pieces.length ? own(wasm.Manifold.union([rest, ...pieces])) : body;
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
    const [ux, uy, uz] = S.unit as unknown as number[], cx = at.x0 + W * 0.68, cy = D * 0.68, z = at.roof + 0.002; // a hair clear of the roof, which can lie a rounding higher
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
