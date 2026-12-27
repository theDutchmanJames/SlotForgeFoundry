// A house of clay for a desert stage: soft corners, walls that lean in a little,
// one to three storeys that step back, the ends of its roof beams, a ladder to
// the roof, a dome or a flat roof, and a yard with an oven beside it. Each
// storey's walls print standing, open at the top; the roof drops in on a ledge.
// Doors, windows and beams are flat pieces glued on, in colours of their own.
import { beamEnd, uneven } from './desert-beams.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { X, Y, Z, O, thick } from './plain-shapes.ts';
import { accent, coat, type Paint } from './steelwork.ts';
import { ACCENT_MARK, tagged } from './building-texture.ts';
import { turned } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Clay = { kind: 'clayhouse'; width: number; depth: number; storeyHigh: number; storeys: number; stepIn: number; side: string; angle: number; corner: number; edge: string; parapet: number; windows: number; opening: string; joinery: string; beams: string; top: string; ladder: boolean; yard: string; yardWide: number; oven: boolean };
const JOINERY = [['turquoise', 'Turquoise'], ['blue', 'Blue'], ['timber', 'Wood'], ['white', 'White'], ['red', 'Red'], ['green', 'Green']] as const;
const EDGES = [['level', 'Level'], ['wavy', 'Soft and wavy'], ['horns', 'Raised corners']] as const;
type Side = 'front' | 'right' | 'back' | 'left';
const SIDES: readonly Side[] = ['front', 'right', 'back', 'left'];

interface Level { cx: number; cy: number; w: number; d: number; z: number; high: number; top: boolean }
function plan(t: Clay) {
  const k = detailScale(), wall = thick(2.2, 1.6), ledge = Math.max(1.2, 1.3 * k), base = 3 * k, tan = Math.tan((t.angle * Math.PI) / 180), lid = thick(2, 1.4), levels: Level[] = [];
  let cx = 0, cy = 0, w = t.width, d = t.depth, z = base;
  for (let i = 0; i < t.storeys; i++) {
    const last = i === t.storeys - 1;
    levels.push({ cx, cy, w, d, z, high: t.storeyHigh * (i ? 0.92 : 1) + t.parapet, top: last });
    // The next stands on the roof of this one, back from its edge.
    const lean = levels[i].high * tan, inside = wall + ledge + lean + 0.6 * k, nw = w - 2 * inside - t.stepIn, nd = d - 2 * inside - t.stepIn;
    cx += { left: -1, middle: 0, right: 1 }[t.side as 'left']! * (t.stepIn / 2);
    cy += t.stepIn / 2;
    z += levels[i].high - t.parapet + lid + 0.1; w = nw; d = nd;
  }
  return { k, wall, ledge, base, tan, lid, levels, // The same for every storey, so that a storey stays within the round corners of the one under it.
    cornerOf: (_l: Level) => Math.max(1, Math.min(t.corner, ...levels.map((q) => Math.min(q.w, q.d) * 0.4))) };
}
type Plan = ReturnType<typeof plan>;
/** A rounded rectangle round a middle. */
const soft = (w: number, d: number, r: number): Ring => {
  const a = w / 2, b = d / 2, q = Math.max(0.3, Math.min(r, a - 0.2, b - 0.2)), n = 10;
  return ([[a - q, -b + q, -90], [a - q, b - q, 0], [-a + q, b - q, 90], [-a + q, -b + q, 180]] as const).flatMap(([x, y, from]) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const g = ((from + (i * 90) / n) * Math.PI) / 180; return [x + q * Math.cos(g), y + q * Math.sin(g)]; }));
};
/** The walls' outside (in: 0) or a face inside it, solid, from z to z above the foot of a level. */
function leaning(T: Tools, p: Plan, l: Level, inward: number, z0: number, z1: number): Manifold {
  // One outline at the foot, drawn in on the way up: pieces of it over each other have the same corners.
  const w = l.w - 2 * inward, d = l.d - 2 * inward, at = (z: number): Vec2 => { const a = 2 * (z - l.z) * p.tan; return [(w - a) / w, (d - a) / d]; }, [x0, y0] = at(z0), [x1, y1] = at(z1);
  return T.own(T.own(T.poly(soft(w, d, p.cornerOf(l) - inward).map(([x, y]): Vec2 => [x * x0, y * y0])).extrude(z1 - z0, 0, 0, [x1 / x0, y1 / y0])).translate([l.cx, l.cy, z0]));
}
/** A face of a level: a point on it, u along it from its middle as you look at it, and v up the slope. */
function face(p: Plan, l: Level, side: Side) {
  const s = Math.sin(Math.atan(p.tan)), c = Math.cos(Math.atan(p.tan)), i = SIDES.indexOf(side), g = (i * Math.PI) / 2, turn = ([x, y, z]: Vec3): Vec3 => [Math.round(Math.cos(g)) * x - Math.round(Math.sin(g)) * y, Math.round(Math.sin(g)) * x + Math.round(Math.cos(g)) * y, z];
  const half = side === 'front' || side === 'back' ? l.d / 2 : l.w / 2, long = side === 'front' || side === 'back' ? l.w : l.d, at = turn([0, -half, 0]);
  return { along: turn([1, 0, 0]), up: turn([0, s, c]), out: turn([0, -c, s]), origin: [l.cx + at[0], l.cy + at[1], l.z] as Vec3, long, room: (v: number) => long / 2 - Math.max(p.cornerOf(l), 0) - v * s };
}
interface Piece { id: string; name: string; side: Side; level: number; u: number; v: number; w: number; h: number; door: boolean }
/** The doors and windows of every storey, spread along what is straight of each wall. */
function pieces(t: Clay, p: Plan): Piece[] {
  const { k } = p, out: Piece[] = [];
  p.levels.forEach((l, i) => SIDES.forEach((side) => {
    if (side === 'back' && i === 0 && t.windows < 2) return;
    const f = face(p, l, side), clear = l.high - t.parapet, door = side === 'front', wd = 21 * k, hd = Math.min(48 * k, clear * 0.7), ww = (t.opening === 'slit' ? 7 : 15) * k, hw = (t.opening === 'slit' ? 20 : 17) * k, sill = clear * 0.38, room = 2 * f.room(clear * 0.8) - 2 * k;
    const n = Math.max(0, t.windows + (door ? 1 : 0)), list: { w: number; door: boolean }[] = Array.from({ length: n }, (_, j) => ({ w: door && j === Math.floor((n - 1) / 2) ? wd : ww, door: door && j === Math.floor((n - 1) / 2) }));
    while (list.length && list.reduce((s, q) => s + q.w + 7 * k, 0) > room) { const q = list.findLastIndex((v) => !v.door); if (q < 0) { list.length = 0; break; } list.splice(q, 1); }
    const gap = list.length ? (room - list.reduce((s, q) => s + q.w, 0)) / list.length : 0;
    let u = -room / 2;
    list.forEach((q, j) => { u += gap / 2; const z0 = q.door ? 0 : sill, h = Math.min(q.door ? hd : Math.min(hw, clear * 0.42), beamSides(t).includes(side) ? beamsOf(t, p, l).v - beamsOf(t, p, l).h - 0.6 - z0 : Infinity); out.push({ id: (q.door ? 'door-' : 'window-') + (i + 1) + '-' + side + (q.door ? '' : '-' + (j + 1)), name: (q.door ? 'Door' : 'Window') + ', storey ' + (i + 1) + ', ' + side + (q.door ? '' : ' ' + (j + 1)), side, level: i, u: u + q.w / 2, v: q.door ? 0 : sill, w: q.w, h, door: q.door }); u += q.w + gap / 2; });
  }));
  // Where the ladder stands there is no window.
  const way = t.ladder ? ladderAt(t, p) : null;
  return way ? out.filter((q) => q.door || q.level > 0 || q.side !== 'front' || Math.abs(q.u - way.x) > way.half + q.w / 2 + k) : out;
}
const frameOut = (k: number) => ({ rim: Math.max(1.1, 1.5 * k), deep: thick(1.8, 1.3), sunk: Math.max(0.8, 0.9 * k) });
/** The ladder's middle along the front, right of the door, and how far to a side it takes. */
const ladderAt = (t: Clay, p: Plan) => { const l = p.levels[0]; return { x: Math.min(face(p, l, 'front').room(0) - 7 * p.k, t.width / 2 - p.cornerOf(l) - 7 * p.k), half: 8.2 * p.k }; };
/** Where the beams stick out: a groove along the wall, a strip in it. */
const beamsOf = (t: Clay, p: Plan, l: Level) => { const size = Math.max(1.8, 4.6 * p.k), h = size / 2 + Math.max(0.7, 0.9 * p.k), deep = Math.max(1, 1.1 * p.k), v = l.high - t.parapet - h - deep - 0.4; return { size, v, h, deep, step: Math.max(13 * p.k, size + 1.6) }; };
const beamSides = (t: Clay): Side[] => (t.beams === 'none' ? [] : t.beams === 'front' ? ['front'] : t.beams === 'two' ? ['front', 'back'] : [...SIDES]);

function walls(T: Tools, t: Clay, p: Plan, l: Level, i: number): Manifold {
  const { k } = p, top = l.z + l.high, roof = top - t.parapet, r = Math.min(0.9 * k, p.wall * 0.3), soften = Math.min(r, (p.wall - 1.2) / 0.55), body = [leaning(T, p, l, 0, l.z, top - r)];
  // The top edge rounded off.
  for (const [a, b, q] of [[0, 0.5, 0.18], [0.5, 1, 0.55]] as const) body.push(leaning(T, p, l, soften * q, top - r + r * a - 0.02, top - r + r * b));
  // Hollow: thick up to the ledge the roof lies on, thinner over it. It thickens at 45 degrees below the ledge.
  const thin = leaning(T, p, l, p.wall, roof, top + 1), low = leaning(T, p, l, p.wall + p.ledge, l.z - 1, roof + 0.05), cuts = [thin, low];
  if (t.edge !== 'level') {
    // The top drawn down between the corners, or in waves.
    const deep = t.parapet * (t.edge === 'horns' ? 0.42 : 0.3), curve = (long: number): Ring => {
      const a = long / 2 + 2, n = 48, waves = Math.max(1, Math.round(long / (34 * k))), corner = Math.min(p.cornerOf(l) + 2 * k, long * 0.3);
      const down = (x: number) => (t.edge === 'horns' ? Math.min(1, Math.max(0, (long / 2 - Math.abs(x) - corner * 0.35) / (corner * 0.9))) : Math.abs(x) > long / 2 - corner ? 0 : 0.5 - 0.5 * Math.cos((2 * Math.PI * waves * (x + long / 2 - corner)) / (long - 2 * corner)));
      const smooth = (q: number) => q * q * (3 - 2 * q);
      return [[-a, top + 5], ...Array.from({ length: n + 1 }, (_, j): Vec2 => { const x = -a + (j * 2 * a) / n; return [x, top + 0.02 - deep * smooth(down(x))]; }), [a, top + 5]];
    };
    // Each way right through, but not in the corners of the other.
    cuts.push(T.sweep(curve(l.w), X, Z, [l.cx, 0, 0], Y, l.cy - l.d, l.cy + l.d), T.sweep(curve(l.d), Y, Z, [0, l.cy, 0], X, l.cx - l.w, l.cx + l.w));
  }
  const F = frameOut(k);
  for (const q of pieces(t, p).filter((v) => v.level === i)) {
    const f = face(p, l, q.side), a = q.w / 2 - F.rim * 0.4, z0 = q.door ? -1 : q.v, z1 = q.v + q.h - F.rim, peak = Math.min(a, q.h * 0.8);
    // The hole behind it, its head at 45 degrees so that it prints standing.
    const hole: Ring = [[q.u - a, z0], [q.u + a, z0], [q.u + a, z1 - peak], [q.u + a - peak, z1], [q.u - a + peak, z1], [q.u - a, z1 - peak]];
    if (2 * (a - peak) > 0.4 && 2 * (a - peak) < 6) cuts.push(T.sweep(hole, f.along, f.up, f.origin, f.out, -(p.wall + p.ledge) * 1.6 - 1, 2));
    else cuts.push(T.sweep([[q.u - a, z0], [q.u + a, z0], [q.u + a, z1 - a], [q.u, z1], [q.u - a, z1 - a]], f.along, f.up, f.origin, f.out, -(p.wall + p.ledge) * 1.6 - 1, 2));
  }
  const B = beamsOf(t, p, l);
  for (const side of beamSides(t)) { const f = face(p, l, side), a = f.room(B.v + B.h) - 0.5; if (a > B.size) cuts.push(T.sweep([[-B.deep, B.v - B.h - 0.12], [1, B.v - B.h - 0.12], [1, B.v + B.h + 0.12 + B.deep + 1], [-B.deep, B.v + B.h + 0.12]], f.out, f.up, f.origin, f.along, -a, a)); }
  return T.minus(T.union(...body), ...cuts);
}
/** A door or a window: a flat frame over its hole, a wooden lintel on it. */
function joinery(T: Tools, t: Clay, p: Plan, q: Piece): Manifold {
  // Made lying flat, and set against its wall at the end.
  const { k } = p, F = frameOut(k), wall = face(p, p.levels[q.level], q.side), f = { along: X, up: Y, out: Z, origin: O }, set = (m: Manifold) => T.own(T.own(m).transform([...wall.along, 0, ...wall.up, 0, ...wall.out, 0, ...wall.origin, 1])), paint = t.joinery as Paint, a = q.w / 2, z0 = q.v + (q.door ? 0.3 : 0), z1 = q.v + q.h, run = (r: Ring, from: number, to: number) => T.sweep(r, f.along, f.up, f.origin, f.out, 0.08 + from, 0.08 + to);
  const outline: Ring = t.opening === 'arch' ? [[q.u - a, z0], [q.u + a, z0], [q.u + a, z1 - a * 0.7], ...Array.from({ length: 13 }, (_, i): Vec2 => { const g = (Math.PI * (i + 1)) / 14; return [q.u + a * Math.cos(g), z1 - a * 0.7 + a * 0.7 * Math.sin(g)]; }), [q.u - a, z1 - a * 0.7]] : [[q.u - a, z0], [q.u + a, z0], [q.u + a, z1], [q.u - a, z1]];
  const cs = T.poly(outline), inner = T.own(cs.offset(-F.rim, 'Miter', 3)), rim = T.own(cs.subtract(inner)), lay = (s: typeof cs, x: number, y: number) => T.sweep(s, f.along, f.up, f.origin, f.out, 0.08 + x, 0.08 + y);
  const bits = [lay(cs, 0, F.deep - F.sunk), lay(rim, 0, F.deep)], bar = Math.max(0.8, 0.9 * k), extra: Manifold[] = [];
  const within = (r: Ring[]) => T.own(T.own(T.wasm.CrossSection.union(r.map((v) => T.poly(v)))).intersect(T.own(cs.offset(-F.rim * 0.5, 'Miter', 3))));
  if (q.door) {
    // Planks with a band across, top and bottom.
    const n = Math.max(2, Math.round((q.w - 2 * F.rim) / (3 * k))), w = (q.w - 2 * F.rim) / n;
    bits.push(lay(within([z0 + q.h * 0.18, z0 + q.h * 0.66].map((z): Ring => [[q.u - a, z - bar], [q.u + a, z - bar], [q.u + a, z + bar], [q.u - a, z + bar]])), F.deep - F.sunk - 0.1, F.deep - F.sunk * 0.4));
    const lines = T.own(T.own(T.wasm.CrossSection.union(Array.from({ length: n - 1 }, (_, i) => { const x = q.u - a + F.rim + (i + 1) * w; return T.poly([[x - 0.2, z0], [x + 0.2, z0], [x + 0.2, z1], [x - 0.2, z1]]); }))).intersect(inner)), body = T.minus(T.union(...bits), lay(lines, F.deep - F.sunk - 0.35, F.deep + 1));
    return set(T.union(coat(T.own, body, paint)));
  }
  bits.push(lay(within([[[q.u - bar / 2, z0], [q.u + bar / 2, z0], [q.u + bar / 2, z1], [q.u - bar / 2, z1]], ...(t.opening === 'slit' ? [] : [[[q.u - a, z0 + q.h * 0.55 - bar / 2], [q.u + a, z0 + q.h * 0.55 - bar / 2], [q.u + a, z0 + q.h * 0.55 + bar / 2], [q.u - a, z0 + q.h * 0.55 + bar / 2]] as Ring])]), 0.1, F.deep - F.sunk * 0.35));
  if (t.opening !== 'arch') { const l = Math.max(1.4, 1.8 * k); extra.push(run([[q.u - a - 1.6 * k, z1 - l], [q.u + a + 1.6 * k, z1 - l], [q.u + a + 1.6 * k, z1], [q.u - a - 1.6 * k, z1]], 0, F.deep + 0.5)); }
  const frame = coat(T.own, T.union(...bits), paint), glass = accent(T.own, lay(T.own(inner.offset(0.05, 'Miter', 3)), 0.1, F.deep - F.sunk + 0.02), 'glass');
  return set(T.wasm.Manifold.union([glass.add(frame), ...extra.map((s) => accent(T.own, s, 'timber'))].map((s) => T.own(s))));
}

export const clayHouse = plainKind<Clay>({
  kind: 'clayhouse',
  title: 'Clay house',
  hint: 'A house of clay for a desert stage, with soft corners and walls that lean in a little. Give it one to three storeys that step back, windows, the ends of its roof beams, a ladder, a dome, and a yard with an oven. The walls of each storey print standing and open; the roof drops in from above.',
  defaults: { kind: 'clayhouse', width: 134, depth: 100, storeyHigh: 64, storeys: 2, stepIn: 26, side: 'left', angle: 4, corner: 13, edge: 'wavy', parapet: 11, windows: 2, opening: 'square', joinery: 'turquoise', beams: 'two', top: 'flat', ladder: true, yard: 'right', yardWide: 66, oven: true },
  limits: { width: [34, 180], depth: [34, 180], storeyHigh: [22, 120], storeys: [1, 3], stepIn: [0, 80], angle: [0, 10], corner: [1, 40], parapet: [3, 24], windows: [0, 6], yardWide: [24, 150] },
  counts: ['storeys', 'windows', 'angle'],
  fields: [['width', 'Width'], ['depth', 'Depth'], ['storeyHigh', 'Height of a storey'], ['storeys', 'Storeys'], ['stepIn', 'The next storey steps back by'], ['side', 'It stands to the', [['left', 'Left'], ['middle', 'Middle'], ['right', 'Right']]], ['angle', 'The walls lean in, degrees'], ['corner', 'Corners, how round'],
    ['edge', 'Top edge of the walls', EDGES], ['parapet', 'Wall round the roof, high'], ['windows', 'Windows in a wall'], ['opening', 'Windows are', [['square', 'Square, a wooden lintel over them'], ['arch', 'Round at the top'], ['slit', 'Narrow slits']]], ['joinery', 'Doors and windows', JOINERY], ['beams', 'Roof beams stick out', [['none', 'Nowhere'], ['front', 'At the front'], ['two', 'Front and back'], ['all', 'All round']]],
    ['top', 'The highest roof', [['flat', 'Flat'], ['dome', 'A dome']]], ['ladder', 'Ladder to the first roof'], ['yard', 'Yard with a low wall', [['none', 'None'], ['left', 'On the left'], ['right', 'On the right']]], ['yardWide', 'Width of the yard', null, ['yard', 'left', 'right']], ['oven', 'Oven in the yard', null, ['yard', 'left', 'right']]],
  check: (t) => {
    const p = plan(t), { k } = p, last = p.levels.at(-1)!, small = pieces(t, p).find((q) => q.h < (q.door ? 24 : 6) * k);
    if (small) throw Error('There is no room for a ' + (small.door ? 'door' : 'window') + ' under the beams of the clay house: make its storeys higher, its wall round the roof lower, or leave the beams out.');
    p.levels.forEach((l, i) => {
      const inner = Math.min(l.w, l.d) - 2 * (p.wall + p.ledge + l.high * p.tan);
      if (Math.min(l.w, l.d) < 26 * k || inner < 14 * k) throw Error(i ? 'There is no room for storey ' + (i + 1) + ' of the clay house: make it wider or deeper, let that step back less, or take fewer storeys.' : 'The clay house is too small for its height: make it wider and deeper, or lower.');
    });
    if (t.parapet < p.lid + 1) throw Error('The wall round the roof is too low for the roof inside it: at least ' + Math.ceil((p.lid + 1) * 10) / 10 + ' mm.');
    if (t.storeyHigh + t.parapet > 185) throw Error('A storey of the clay house would be too high for the plate: at most ' + Math.floor(185 - t.parapet) + ' mm.');
    if (t.width + 8 * k > 190 || t.depth + 8 * k > 190) throw Error('The base of the clay house would not fit the plate: at most ' + Math.floor(190 - 8 * k) + ' mm wide and deep.');
    if (t.top === 'dome' && Math.min(last.w, last.d) - 2 * (last.high * p.tan + p.wall) < 18 * k) throw Error('The highest storey is too small for a dome: make the house wider and deeper, or choose a flat roof.');
    if (t.ladder && t.width < 70 * k) throw Error('There is no room for a ladder beside the door: make the house at least ' + Math.ceil(70 * k) + ' mm wide, or leave the ladder out.');
    if (t.yard !== 'none' && t.yardWide > 185) throw Error('The yard would not fit the plate: at most 185 mm wide.');
  },
  parts: (t) => {
    const p = plan(t), { k } = p, list: PlainPart[] = [], ledge = 4 * k, F = frameOut(k), first = p.levels[0];
    const inside = (T: Tools, l: Level, z0: number, z1: number, less: number) => leaning(T, p, { ...l, z: l.z }, p.wall + p.ledge + less, z0, z1);
    list.push({ id: 'base', name: 'Base', role: 'buildingBase', pose: 'up', apart: [0, 0, -16], make: (T) => {
      const slab = T.union(T.own(T.poly(soft(t.width + 2 * ledge, t.depth + 2 * ledge, t.corner + ledge)).extrude(p.base - 0.6 * k)), T.own(T.own(T.poly(soft(t.width + 2 * ledge - 1.4 * k, t.depth + 2 * ledge - 1.4 * k, t.corner + ledge - 0.7 * k)).extrude(p.base))));
      return T.union(slab, inside(T, first, p.base - 0.1, p.base + 1.6 * k, 0.25));
    } });
    p.levels.forEach((l, i) => {
      const nr = i + 1, lift = i * 34, next = p.levels[i + 1], roof = l.z + l.high - t.parapet;
      list.push({ id: 'walls-' + nr, name: 'Walls, storey ' + nr, role: 'wall', pose: 'up', apart: [0, 0, lift], make: (T) => walls(T, t, p, l, i) });
      const dome = l.top && t.top === 'dome';
      list.push({ id: 'roof-' + nr, name: dome ? 'Dome' : 'Roof, storey ' + nr, role: 'roof', pose: 'up', apart: [0, 0, lift + 18], make: (T) => {
        const slab = leaning(T, p, l, p.wall + 0.2, roof + 0.1, roof + 0.05 + p.lid);
        if (dome) {
          const r = Math.min(l.w, l.d) / 2 - l.high * p.tan - p.wall - Math.max(1.2, 1.6 * k), c: Vec2 = [l.cx, l.cy], z = roof + p.lid, drum = Math.max(0.14 * r, t.parapet - p.lid - 0.12 * r), ring: Ring = [[0, z - 0.1], [r, z - 0.1], [r, z + drum], ...Array.from({ length: 13 }, (_, j): Vec2 => { const g = ((j + 1) * Math.PI) / 28; return [r * Math.cos(g), z + drum + r * 0.92 * Math.sin(g)]; }), [0.1 * r, z + drum + r * 0.92], [0.1 * r, z + drum + r * 1.02], [0.04 * r, z + drum + r * 1.14], [0, z + drum + r * 1.14]];
          const solid = turned(T, c, 'round', ring), w = Math.max(1.6, 2 * k), cone = turned(T, c, 'round', [[0, roof - 1], [r - w, roof - 1], [r - w, z + drum * 0.4], [0, z + drum * 0.4 + (r - w) * 1.06]]);
          const ridge = turned(T, c, 'round', [[0, z - 0.1], [r + 0.9 * k, z - 0.1], [r + 0.9 * k, z + 1.2 * k], [r - 0.2, z + 1.2 * k + 0.9 * k], [0, z + 1.2 * k + 0.9 * k]]);
          return T.minus(T.union(slab, solid, ridge), cone);
        }
        // A roof with a trodden edge, and the ring that holds the storey above.
        const rim = T.minus(leaning(T, p, l, p.wall + 0.2, roof + p.lid, roof + p.lid + 0.4), leaning(T, p, l, p.wall + 0.2 + 1.6 * k, roof + p.lid - 1, roof + p.lid + 1)), bits = [slab, rim];
        if (next) bits.push(inside(T, next, next.z - 0.1, next.z + 1.6 * k, 0.25));
        if (!next && Math.min(l.w, l.d) > 44 * k) { const a = 6 * k; bits.push(T.box(l.cx - a, l.cy + l.d * 0.12 - a, roof + p.lid - 0.1, l.cx + a, l.cy + l.d * 0.12 + a, roof + p.lid + 1.6 * k), T.box(l.cx - a + 1.2 * k, l.cy + l.d * 0.12 - a + 1.2 * k, roof + p.lid + 1.5 * k, l.cx + a - 1.2 * k, l.cy + l.d * 0.12 + a - 1.2 * k, roof + p.lid + 2.1 * k)); }
        return T.union(...bits);
      } });
      const B = beamsOf(t, p, l);
      for (const side of beamSides(t)) {
        const f = face(p, l, side), a = f.room(B.v + B.h) - 0.7;
        if (a <= B.size) continue;
        const n = Math.max(1, Math.floor((2 * a - B.size - 2 * k) / B.step) + 1), way = ladderAt(t, p), free = (u: number) => !(t.ladder && !i && side === 'front' && Math.abs(u - way.x) < way.half + B.size / 2);
        list.push({ id: 'beams-' + nr + '-' + side, name: 'Beam ends, storey ' + nr + ', ' + side, role: 'wall', pose: f.out, apart: [f.out[0] * 20, f.out[1] * 20, lift + 6], make: (T) => {
          const strip = T.sweep([[-B.deep + 0.12, B.v - B.h], [0, B.v - B.h], [0, B.v + B.h + B.deep * 0.9], [-B.deep + 0.12, B.v + B.h]], f.out, f.up, f.origin, f.along, -a, a);
          const ends = Array.from({ length: n }, (_, j) => (j - (n - 1) / 2) * B.step).filter(free).map((u, j) => beamEnd(T, 'round', B.size, B.deep + (9 * k + 0.6) * uneven(j + i), u, B.v, f.along, f.up, [f.origin[0] - f.out[0] * (B.deep - 0.12), f.origin[1] - f.out[1] * (B.deep - 0.12), f.origin[2] - f.out[2] * (B.deep - 0.12)], f.out));
          if (!ends.length) return strip;
          const out = T.own(T.union(...ends).subtract(T.sweep([[-1e3, -1e3], [1e3, -1e3], [1e3, 1e3], [-1e3, 1e3]], f.along, f.up, f.origin, f.out, -50, -0.02)));
          return T.union(strip, ...ends, tagged(T.own, out, 'beamtimber', ACCENT_MARK));
        } });
      }
    });
    for (const q of pieces(t, p)) { const f = face(p, p.levels[q.level], q.side); list.push({ id: q.id, name: q.name, role: q.door ? 'door' : 'frame', pose: f.out, apart: [f.out[0] * 14, f.out[1] * 14, q.level * 34], make: (T) => joinery(T, t, p, q) }); }
    if (t.ladder) {
      // It leans on the edge of the first roof, right of the door.
      const top = first.high, yTop = -t.depth / 2 + top * p.tan, foot = -t.depth / 2 - Math.min(17 * k, top * 0.28), x = ladderAt(t, p).x, dy = yTop - foot, L = Math.hypot(dy, top), s: Vec3 = [0, dy / L, top / L], out: Vec3 = [0, -top / L, dy / L], w = 6.4 * k, bar = thick(2, 1.3), over = L + 10 * k, d = thick(1.8, 1.3);
      list.push({ id: 'ladder', name: 'Ladder', role: 'frame', pose: out, apart: [0, -30, 0], make: (T) => {
        const n = Math.max(3, Math.round(over / (8.5 * k))), rect = (a: number, b: number, c: number, e: number): Ring => [[a, b], [c, b], [c, e], [a, e]], o: Vec3 = [x, foot, p.base], low = d * 0.3 + 0.2, off = 0.5 + d * 0.5;
        const rails = [-1, 1].map((q) => T.sweep([[q * w - bar / 2, low], [q * w + bar / 2, low], [q * w * 0.86 + bar / 2, over + (q > 0 ? 1.4 * k : 0)], [q * w * 0.86 - bar / 2, over + (q > 0 ? 1.4 * k : 0)]], X, s, o, out, off, off + d)), rungs = Array.from({ length: n - 1 }, (_, j) => { const v = ((j + 0.7) * over) / (n - 0.6); return T.sweep(rect(-w - 0.9 * k, v - bar * 0.45, w + 0.9 * k, v + bar * 0.45), X, s, o, out, off, off + d * 0.75); });
        return coat(T.own, T.union(...rails, ...rungs), 'timber');
      } });
    }
    if (t.yard !== 'none') {
      const s = t.yard === 'left' ? -1 : 1, x0 = t.width / 2 + ledge + 0.2, x1 = x0 + t.yardWide, y0 = -t.depth / 2 - ledge, y1 = Math.min(t.depth / 2 + ledge, y0 + 185), h = 20 * k, w = Math.max(2, 4 * k), box = (a: number, b: number, c: number, e: number, z0: number, z1: number) => (s > 0 ? T0(a, b, c, e, z0, z1) : T0(-c, b, -a, e, z0, z1));
      let T0: (a: number, b: number, c: number, e: number, z0: number, z1: number) => Manifold;
      list.push({ id: 'yard', name: 'Yard', role: 'wall', pose: 'up', apart: [s * 24, 0, -8], make: (T) => {
        // A floor of trodden earth and a low wall on three sides, its top worn into waves; a gap for a gate at the front.
        T0 = (a, b, c, e, z0, z1) => T.box(a, b, z0, c, e, z1);
        const floor = Math.max(1.6, p.base * 0.7), gate = Math.min(22 * k, (x1 - x0) * 0.4), g0 = x0 + (x1 - x0) * 0.3 - gate / 2, run = [box(x0, y0, g0, y0 + w, floor - 0.1, h), box(g0 + gate, y0, x1, y0 + w, floor - 0.1, h), box(x1 - w, y0, x1, y1, floor - 0.1, h), box(x0, y1 - w, x1, y1, floor - 0.1, h)].filter((m) => !m.isEmpty()), long = Math.max(x1, y1 - y0), wave = (a: number): Ring => [[-3 * a, h + 9], ...Array.from({ length: 97 }, (_, i): Vec2 => { const u = -a + (i * 2 * a) / 96; return [u, h - 1.1 * k * (1 + Math.sin(u / (5.2 * k)) * 0.8 + Math.sin(u / (2.9 * k) + 1) * 0.2)]; }), [3 * a, h + 9]];
        const posts = [g0, g0 + gate].map((x) => { const c: Vec2 = [s * (x + (x === g0 ? -1 : 1) * w * 0.55), y0 + w * 0.96]; return x === g0 && g0 - x0 < w * 1.6 ? null : turned(T, c, 'round', [[0, floor - 0.1], [w * 0.95, floor - 0.1], [w * 0.85, h + 2 * k], [w * 0.5, h + 3 * k], [0, h + 3.3 * k]]); }).filter((m) => m !== null);
        const low = T.minus(T.union(...run), T.sweep(wave(long), X, Z, O, Y, -1e3, 1e3)), bits = [box(x0, y0, x1, y1, 0, floor), low, ...posts];
        if (t.oven) {
          const r = Math.min(14 * k, (x1 - x0 - 2 * w) * 0.32, (y1 - y0) * 0.2), c: Vec2 = [s * (x1 - w - r - 2 * k), y1 - w - r - 2 * k], dome = turned(T, c, 'round', [[0, floor - 0.1], [r * 1.12, floor - 0.1], [r * 1.12, floor + 1.4 * k], [r, floor + 1.4 * k], ...Array.from({ length: 12 }, (_, j): Vec2 => { const g = ((j + 1) * Math.PI) / 26; return [r * Math.cos(g), floor + 1.4 * k + r * 1.1 * Math.sin(g)]; }), [0, floor + 1.4 * k + r * 1.1 * Math.sin((12 * Math.PI) / 26)]]);
          const m = r * 0.42, mouth = T.sweep([[-m, floor + 1.4 * k], [m, floor + 1.4 * k], [m, floor + 1.4 * k + m * 0.7], [0, floor + 1.4 * k + m * 1.75], [-m, floor + 1.4 * k + m * 0.7]], X, Z, [c[0], c[1], 0], [0, -1, 0], r * 0.45, r * 2);
          bits.push(T.minus(dome, mouth));
        }
        return T.union(...bits);
      } });
    }
    void F;
    return list;
  },
  footprint: (t) => { const k = detailScale(), g = 4 * k, a = t.width / 2 + g, y = t.yardWide + 0.2; return [-a - (t.yard === 'left' ? y : 0), -t.depth / 2 - (t.ladder ? Math.max(g, 19 * k) : g), a + (t.yard === 'right' ? y : 0), t.depth / 2 + g]; },
  about: (t, fmt) => 'A clay house of ' + t.storeys + (t.storeys > 1 ? ' storeys' : ' storey') + ', ' + fmt(t.width) + ' by ' + fmt(t.depth) + ' mm' + (t.yard === 'none' ? '' : ', with a yard ' + fmt(t.yardWide) + ' mm wide') + '.',
  steps: (t) => [
    'Set the walls of the ground floor round the raised part of the base and glue them.', 'Lay its roof on the ledge inside the walls, a little below their top.' + (t.storeys > 1 ? ' Set the walls of the next storey round the raised part of that roof, and so on up.' : ''),
    'Glue the doors and windows over their holes, flat on the wall.', ...(t.beams === 'none' ? [] : ['Press the strips with the beam ends into the grooves near the top of the walls, with a little glue.']),
    ...(t.ladder ? ['Lean the ladder against the front, right of the door.'] : []), ...(t.yard === 'none' ? [] : ['Set the yard against the base.']),
  ],
  printing: 'The walls print standing, the roofs, the base and the yard as they lie, a dome standing on its roof; doors, windows, beam ends and the ladder on their backs. No supports.',
});
