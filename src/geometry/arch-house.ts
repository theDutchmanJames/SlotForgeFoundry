// A town house over the road, the stage running through an arch in its
// ground floor: stone piers up to where the arch springs, plaster above,
// a band round the arch, windows with shutters on every storey, a cornice
// and a flat roof with a low wall round it, a balcony over the arch. Its
// walls print flat, each front and back in two halves meeting over the
// middle of the arch; the walls of the passage, its ceiling and the roof
// glue in between. x across the road, y along it (the cars drive through
// along y), z up; the front faces negative y.

import { kitShapes } from './kit-shapes.ts';
import { dusted } from './wall-finish.ts';
import { WALL_TEXTURES, checkWorn, wallJoints } from './building-texture.ts';
import { archOutline, checkKeys, checkLimits, keepParts, partLines } from './drive-through.ts';
import type { KitLayout, KitPart, KitPartInfo, PartSizes, Rect } from './container-crane.ts';
import type { KeepOut, WallFrame } from './building-texture.ts';
import type { CrossSection, Deletable, Format, Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';
import { kindThickness, LEAST, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** An arch house's settings, checked. */
export interface ArchHouse {
  kind: 'archhouse';
  span: number;
  clearance: number;
  depth: number;
  storeys: number;
  balcony: boolean;
  base: string;
  walls: string;
  wear: number;
}


export const ARCH_HOUSE_DEFAULTS = Object.freeze({
  kind: 'archhouse',
  span: 220, // the arch, wide: the track and its borders
  clearance: 80, // under the top of the arch
  depth: 70, // the house, along the road
  storeys: 2, // above the arch
  balcony: true,
  base: 'stone', // one of WALL_TEXTURES
  walls: 'plain', // one of WALL_TEXTURES
  wear: 0, // how worn it is, 0 to 100
});
export const ARCH_HOUSE_LIMITS = limitsAt({ span: [LEAST, 300], clearance: [LEAST, 110], depth: [LEAST, 140], storeys: [1, 3] });
export const ARCH_HOUSE = thicknessTable({
  pier: 24, // beside the arch, each side
  wall: 2.4,
  rise: 30, // the arch, from where it springs to its top
  lintel: 12, // above the arch to the first floor
  storey: 36,
  roof: 2.4,
  overhang: 2,
  parapet: [2, 4], // the low wall round the roof: wide, high
  window: [15, 22], // wide, high
  door: 31, // a door out to the balcony, high
  sill: 9, // above its floor
  shutter: [6, 0.8, 0.5], // wide, thick, clear of the window
  ring: [5, 0.8], // the band round the arch: wide, standing out
  band: [2.4, 0.8], // the band along the first floor: high, standing out
  cornice: [3.5, 1.4],
  balcony: { deep: 9, slab: 2, rail: 10, bar: 0.9, pitch: 3.2 },
  print: 205, // a wall lies flat: no higher than this
}, { wall: 'wall', roof: 'roof', shutter: ['shutter', 1] });
kindThickness('archhouse', { wall: 2.4, roof: 2.4, shutter: 0.8 });
const LABELS = { span: 'Width of the arch', clearance: 'Height under the arch', depth: 'Depth', storeys: 'Storeys' };

/** Its walls' height, to under the roof. */
const heightOf = (h: ArchHouse) => h.clearance + ARCH_HOUSE.lintel + h.storeys * ARCH_HOUSE.storey;
const widthOf = (h: ArchHouse) => h.span + 2 * ARCH_HOUSE.pier;
const balconyOf = (h: ArchHouse) => {
  const W = widthOf(h),
    w = Math.min(W * 0.36, 90);
  return [W / 2 - w / 2, W / 2 + w / 2];
};

// any: saved project data, checked here
export function validateArchHouse(input: any): ArchHouse {
  const h = { ...ARCH_HOUSE_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  checkKeys(h, ARCH_HOUSE_DEFAULTS, 'arch house');
  checkLimits(h, ARCH_HOUSE_LIMITS, LABELS, { storeys: '' });
  if (!Number.isInteger(h.storeys)) throw Error('Storeys must be a whole number.');
  if (typeof h.balcony !== 'boolean') throw Error('Choose whether the house has a balcony.');
  if (heightOf(h) > ARCH_HOUSE.print) throw Error('The house is too high for its walls to lie flat on the plate: at most ' + ARCH_HOUSE.print + ' mm, and it is ' + heightOf(h) + ' mm. Make it a storey lower or the arch lower.');
  checkWorn(h.wear);
  if (!WALL_TEXTURES.some(([id]) => id === h.base)) throw Error('Choose what the ground floor is built of from the list.');
  if (!WALL_TEXTURES.some(([id]) => id === h.walls)) throw Error('Choose what the storeys are built of from the list.');
  return h;
}
/** How far the band along the first floor and the shutters stand out of the front: the balcony is glued against them. */
const standsOut = () => Math.max(ARCH_HOUSE.shutter[1], ARCH_HOUSE.band[1]);
/** On the table: [x0, y0, x1, y1], out to the roof's overhang and the balcony. */
export const archHouseFootprint = (h: ArchHouse): Rect => {
  const { overhang: o, balcony: B } = ARCH_HOUSE;
  return [-o, h.balcony ? -(standsOut() + B.deep) : -o, widthOf(h) + o, h.depth + o];
};

const PARTS: [string, string, string][] = [
  ['front-left', 'Front, left half', 'wall'], ['front-right', 'Front, right half', 'wall'],
  ['back-left', 'Back, left half', 'wall'], ['back-right', 'Back, right half', 'wall'],
  ['side-left', 'Left side', 'wall'], ['side-right', 'Right side', 'wall'],
  ['passage-left', 'Passage wall, left', 'wall'], ['passage-right', 'Passage wall, right', 'wall'],
  ['ceiling-left', 'Passage ceiling, left', 'floor'], ['ceiling-right', 'Passage ceiling, right', 'floor'],
  ['roof-left', 'Roof, left', 'roof'], ['roof-right', 'Roof, right', 'roof'],
];
// any: saved project data, checked by validateArchHouse()
export function archHouseLayout(input: any): KitLayout<ArchHouse> {
  const h = validateArchHouse(input);
  const parts = PARTS.map(([id, name, role]) => ({ id, name, role }));
  if (h.balcony) parts.push({ id: 'balcony', name: 'Balcony', role: 'frame' });
  return { building: h, parts };
}

// any: saved project data, checked by validateArchHouse()
export function buildArchHouse(wasm: Wasm, input: any): KitPart[] {
  const h = validateArchHouse(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const { box, poly, sweep } = kitShapes(wasm, own);
  const { Manifold, CrossSection } = wasm;
  const A = ARCH_HOUSE;
  const t = A.wall,
    W = widthOf(h),
    D = h.depth,
    H = heightOf(h);
  const x0 = A.pier,
    x1 = A.pier + h.span,
    spring = h.clearance - A.rise,
    first = h.clearance + A.lintel; // the first floor
  const stone = { textureScale: 100, textureJoint: 0.6, textureDepth: 0.6, wear: h.wear };
  const rect = (a: number, b: number, c: number, d: number) => poly([[a, b], [c, b], [c, d], [a, d]]);
  const [b0, b1] = balconyOf(h);
  // The windows across the front and the back: an even number, none on the join in the middle.
  const n = Math.max(2, 2 * Math.floor(W / 110));
  const windows = (door: boolean) => {
    const out: Rect[] = [];
    for (let k = 0; k < h.storeys; k++)
      for (let i = 0; i < n; i++) {
        const c = ((i + 0.5) * W) / n,
          floor = first + k * A.storey;
        const out2 = door && k === 0 && c > b0 && c < b1; // out onto the balcony
        const z0 = out2 ? floor + A.balcony.slab : floor + A.sill;
        out.push([c - A.window[0] / 2, z0, c + A.window[0] / 2, out2 ? floor + A.door : floor + A.sill + A.window[1]]);
      }
    return out;
  };
  const opening = archOutline(x0, x1, spring, A.rise);
  const parts: KitPart[] = [];
  try {
    // A front or a back, whole: its outline, the stones of its piers, its bands and shutters standing out.
    const facade = (back: boolean) => {
      const wins = windows(!back && h.balcony);
      const cs = own(rect(0, 0, W, H).subtract(own(CrossSection.union([poly(opening), ...wins.map(([a, b, c, d]) => rect(a, b, c, d))]))));
      const y = back ? D - t : 0;
      let solid = sweep(cs, [1, 0, 0], [0, 0, 1], [0, y, 0], [0, 1, 0], 0, t);
      // u along the wall as seen from in front of it.
      const frame: WallFrame = back ? { a: [W, D], dir: [-1, 0], inward: [0, -1] } : { a: [0, 0], dir: [1, 0], inward: [0, 1] };
      const flipU = (u: number) => (back ? W - u : u);
      const keep: KeepOut[] = [{ poly: opening.map(([u, v]): Vec2 => [flipU(u), v]), grow: A.ring[0] }];
      const joints = wallJoints(wasm, own, back ? 'arch-back' : 'arch-front', { length: W, bottom: 0, top: spring, frame, ceil: spring, thick: t }, keep, stone, h.base);
      if (joints) solid = own(solid.subtract(joints));
      const upper = wallJoints(wasm, own, back ? 'arch-back-up' : 'arch-front-up', { length: W, bottom: first + A.band[0] / 2, top: H - A.cornice[0], frame, ceil: H - A.cornice[0], thick: t }, wins.map(([a, b, c, d]): KeepOut => { const o = A.shutter[0] + A.shutter[2]; return back ? [W - c - o, b, W - a + o, d] : [a - o, b, c + o, d]; }), stone, h.walls);
      if (upper) solid = own(solid.subtract(upper));
      // Standing out of its face: the band round the arch and its imposts, the first floor's band, the shutters; the cornice further.
      const rw = A.ring[0];
      const ring = own(poly(archOutline(x0 - rw, x1 + rw, spring, A.rise + rw, spring)).subtract(poly(opening)));
      const imposts = [rect(x0 - rw - 1.5, spring - 2.5, x0, spring + 0.01), rect(x1, spring - 2.5, x1 + rw + 1.5, spring + 0.01)];
      const shutters: CrossSection[] = [];
      for (const [a, b, c, d] of wins) {
        const [sw, , gap] = A.shutter;
        shutters.push(rect(a - gap - sw, b, a - gap, d), rect(c + gap, b, c + gap + sw, d));
      }
      const low = own(CrossSection.union([ring, ...imposts, rect(0, first - A.band[0] / 2, W, first + A.band[0] / 2), ...shutters]));
      const out: Vec3 = back ? [0, 1, 0] : [0, -1, 0];
      const face = back ? D : 0;
      const raise = (cs2: CrossSection, d: number) => sweep(cs2, [1, 0, 0], [0, 0, 1], [0, face, 0], out, -0.01, d);
      solid = own(Manifold.union([solid, raise(low, A.band[1]), raise(rect(0, H - A.cornice[0], W, H), A.cornice[1])]));
      return solid;
    };
    const halves = (solid: Manifold, ids: string[], back: boolean) => {
      const left = dusted(own, wasm, own(solid.intersect(box(-10, -10, -1, W / 2, D + 10, H + 10)))),
        right = dusted(own, wasm, own(solid.intersect(box(W / 2, -10, -1, W + 10, D + 10, H + 10))));
      const out: Vec3 = back ? [0, 1, 0] : [0, -1, 0];
      parts.push({ id: ids[0], name: back ? 'Back, left half' : 'Front, left half', role: 'wall', solid: left, outward: out, apart: [-8, out[1] * 22, 0] });
      parts.push({ id: ids[1], name: back ? 'Back, right half' : 'Front, right half', role: 'wall', solid: right, outward: out, apart: [8, out[1] * 22, 0] });
    };
    halves(facade(false), ['front-left', 'front-right'], false);
    halves(facade(true), ['back-left', 'back-right'], true);
    // The sides, between the front and the back: a window on each storey, the stones up to the arch's spring.
    for (const [id, name, xw, sign] of [['side-left', 'Left side', 0, -1], ['side-right', 'Right side', W - t, 1]] as [string, string, number, number][]) {
      const L = D - 2 * t;
      const wins: CrossSection[] = [], keep: KeepOut[] = [];
      for (let k = 0; k < h.storeys; k++) wins.push(rect(L / 2 - A.window[0] / 2, first + k * A.storey + A.sill, L / 2 + A.window[0] / 2, first + k * A.storey + A.sill + A.window[1]));
      for (let k = 0; k < h.storeys; k++) keep.push([L / 2 - A.window[0] / 2, first + k * A.storey + A.sill, L / 2 + A.window[0] / 2, first + k * A.storey + A.sill + A.window[1]]);
      const cs = own(rect(0, 0, L, H).subtract(own(CrossSection.union(wins))));
      let solid = sweep(cs, [0, 1, 0], [0, 0, 1], [xw, t, 0], [1, 0, 0], 0, t);
      const frame: WallFrame = sign < 0 ? { a: [0, D - t], dir: [0, -1], inward: [1, 0] } : { a: [W, t], dir: [0, 1], inward: [-1, 0] };
      const joints = wallJoints(wasm, own, id, { length: L, bottom: 0, top: spring, frame, ceil: spring, thick: t }, [], stone, h.base);
      if (joints) solid = own(solid.subtract(joints));
      const upper = wallJoints(wasm, own, id + '-up', { length: L, bottom: first + A.band[0] / 2, top: H - A.cornice[0], frame, ceil: H - A.cornice[0], thick: t }, keep, stone, h.walls);
      if (upper) solid = own(solid.subtract(upper));
      const band = sweep(rect(0, first - A.band[0] / 2, L, first + A.band[0] / 2), [0, 1, 0], [0, 0, 1], [sign < 0 ? 0 : W, t, 0], [sign, 0, 0], -0.01, A.band[1]);
      const cornice = sweep(rect(0, H - A.cornice[0], L, H), [0, 1, 0], [0, 0, 1], [sign < 0 ? 0 : W, t, 0], [sign, 0, 0], -0.01, A.cornice[1]);
      solid = dusted(own, wasm, own(Manifold.union([solid, band, cornice])));
      parts.push({ id, name, role: 'wall', solid, outward: [sign, 0, 0], apart: [sign * 22, 0, 0] });
    }
    // The walls of the passage, their faces flush with the arch's jambs, the stones up to its spring; the ceiling on them.
    for (const [id, name, xf, sign] of [['passage-left', 'Passage wall, left', x0, 1], ['passage-right', 'Passage wall, right', x1, -1]] as [string, string, number, number][]) {
      const L = D - 2 * t;
      let solid = sweep(rect(0, 0, L, h.clearance), [0, 1, 0], [0, 0, 1], [xf, t, 0], [-sign, 0, 0], 0, t);
      const frame: WallFrame = sign > 0 ? { a: [xf, t], dir: [0, 1], inward: [-1, 0] } : { a: [xf, D - t], dir: [0, -1], inward: [1, 0] };
      const joints = wallJoints(wasm, own, id, { length: L, bottom: 0, top: spring, frame, ceil: spring, thick: t }, [], stone, h.base);
      if (joints) solid = own(solid.subtract(joints));
      parts.push({ id, name, role: 'wall', solid, outward: [sign, 0, 0], apart: [sign * 10, 0, 0] });
    }
    // The ceiling and the roof each in two, their joins either side of the middle, not over the fronts' join.
    const split = (room: number, reach: number, off: number) => (W / 2 + off + reach <= room ? off : 0);
    const cOff = split(205, A.wall, 12);
    const cm = W / 2 + cOff;
    parts.push({ id: 'ceiling-left', name: 'Passage ceiling, left', role: 'floor', solid: box(x0 - t, t, h.clearance, cm, D - t, h.clearance + t), lie: [0, 0, 0], apart: [-8, 0, 12] });
    parts.push({ id: 'ceiling-right', name: 'Passage ceiling, right', role: 'floor', solid: box(cm, t, h.clearance, x1 + t, D - t, h.clearance + t), lie: [0, 0, 0], apart: [8, 0, 12] });
    const o = A.overhang,
      [pw, ph] = A.parapet;
    const rm = W / 2 - split(205, o, 12);
    const roof = (a: number, b: number, ends: number[]) => {
      const bits = [box(a, -o, H, b, D + o, H + A.roof), box(a, -o, H + A.roof - 0.01, b, -o + pw, H + A.roof + ph), box(a, D + o - pw, H + A.roof - 0.01, b, D + o, H + A.roof + ph)];
      for (const x of ends) bits.push(box(x, -o, H + A.roof - 0.01, x + pw, D + o, H + A.roof + ph));
      return own(Manifold.union(bits));
    };
    parts.push({ id: 'roof-left', name: 'Roof, left', role: 'roof', solid: roof(-o, rm, [-o]), lie: [0, 0, 0], apart: [-8, 0, 34] });
    parts.push({ id: 'roof-right', name: 'Roof, right', role: 'roof', solid: roof(rm, W + o, [W + o - pw]), lie: [0, 0, 0], apart: [8, 0, 34] });
    // The balcony: a slab on the band along the first floor, its railing round it, glued to the front.
    if (h.balcony) {
      const B = A.balcony,
        yb = -standsOut();
      const y0 = yb - B.deep,
        zt = first;
      const bits = [box(b0, y0, zt - B.slab, b1, yb, zt)];
      const top = zt + B.rail;
      bits.push(box(b0, y0, top - 1, b1, y0 + 1, top), box(b0, y0, top - 1, b0 + 1, yb, top), box(b1 - 1, y0, top - 1, b1, yb, top));
      for (let x = b0; x <= b1 - B.bar + 1e-6; x += (b1 - b0 - B.bar) / Math.round((b1 - b0) / B.pitch)) bits.push(box(x, y0, zt - 0.01, x + B.bar, y0 + B.bar, top - 0.99));
      for (const x of [b0, b1 - B.bar]) for (let y = y0 + B.pitch; y < yb - 1; y += B.pitch) bits.push(box(x, y, zt - 0.01, x + B.bar, y + B.bar, top - 0.99));
      parts.push({ id: 'balcony', name: 'Balcony', role: 'frame', solid: own(Manifold.union(bits)), lie: [0, 0, 0], apart: [0, -34, 0] });
    }
    // In the order of the layout.
    const order = [...PARTS.map(([id]) => id), 'balcony'];
    parts.sort((p, q) => order.indexOf(p.id) - order.indexOf(q.id));
    return keepParts(temp, parts);
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }
}

export function archHouseNotes(name: string, h: ArchHouse, parts: KitPartInfo[], sizes: PartSizes, fmt: Format) {
  return [
    name + ' · SlotForge Foundry arch house kit',
    '',
    'A house ' + fmt(widthOf(h)) + ' mm wide and ' + fmt(h.depth) + ' mm deep over the road, the track running through an arch ' + fmt(h.span) + ' mm wide and ' + fmt(h.clearance) + ' mm high in its ground floor, ' + h.storeys + (h.storeys > 1 ? ' storeys' : ' storey') + ' above it' + (h.balcony ? ', a balcony over the arch.' : '.'),
    '',
    'Parts, as they lie on the plate:',
    partLines(parts, sizes, fmt),
    '',
    'Printing',
    '- Every part prints without supports. The walls lie flat, their outsides up; the ceiling, the roof' + (h.balcony ? ' and the balcony' : '') + ' lie flat too.',
    '',
    'Putting it together',
    '1. Glue the two halves of the front together over the middle of the arch, and the two halves of the back.',
    '2. Stand the front and the back up either side of the track, and glue the sides and the walls of the passage between them, the passage walls’ faces flush with the arch.',
    '3. Lay the two halves of the ceiling on the passage walls, then the roof on top, its low wall up.',
    ...(h.balcony ? ['4. Glue the balcony to the front on the band along the first floor, over the middle of the arch.'] : []),
    'Paint the walls white, the shutters green, and wash the stones of the piers grey.',
  ].join('\n');
}
