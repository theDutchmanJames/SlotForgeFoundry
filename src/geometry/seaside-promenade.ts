// A promenade behind a sea wall, a kind made of settings (plain-kind.ts): a
// wall of stone, plain or with a row of arches with doors, a paved walk with a
// coping along its edge, a railing, lamp posts and a flight of steps down to
// the beach. x along it, y from the face of the wall back, z up. The wall, the
// back and the ribs print flat, the walk lies on top of them.
import { FLOOR_TEXTURES, WALL_TEXTURES, WEAR_LIMITS, floorFinish } from './building-texture.ts';
import { archOutline } from './drive-through.ts';
import { cutAt } from './endurance-wall.ts';
import { onWalls } from './mountain-wood.ts';
import { cloth, dyed } from './paddock-awning.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, half, halves, rect, thick } from './plain-shapes.ts';
import { DECK_RAILS, LAMPS, PAINTS, lampPost, paved, railRun, railThick } from './seaside-parts.ts';
import { clean, slabs } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import { dressWalls, finishSettings } from './wall-finish.ts';
import type { Manifold, Ring, Vec2 } from '../types.ts';

export type Promenade = { kind: 'promenade'; length: number; depth: number; high: number; face: string; doors: string; walls: string; paving: string; railing: string; railHigh: number; paint: string; lamps: number; lamp: string; steps: string; wear: number }
const KIND = 'Promenade';
function plan(t: Promenade) {
  const k = detailScale(), tf = thick(4, 2.6), tb = thick(2.4, 1.7), td = thick(2.6, 1.8), lip = 1.8 * k, top = t.high - td, riser = Math.max(1.6, 5 * k), n = Math.max(2, Math.ceil(t.high / riser)), tread = Math.max(2.4, 8 * k), sw = 46 * k, sx = t.steps === 'left' ? sw / 2 + 6 * k : t.steps === 'right' ? t.length - sw / 2 - 6 * k : t.length / 2, stairs = t.steps !== 'none', out = Math.max(0.5, 0.8 * k), deep = stairs ? out * 1.6 + 0.1 + (n - 1) * tread : lip;
  // Bays between buttresses, each with an arch if it has them.
  const bays = Math.max(1, Math.round(t.length / (t.face === 'arches' ? 62 * k : 80 * k))), bay = t.length / bays;
  return { k, tf, tb, td, lip, top, riser: t.high / n, n, tread, sw, sx, stairs, out, deep, bays, bay };
}
/** The arches in the face: not where the steps come down. */
const archesOf = (t: Promenade) => { const p = plan(t), w = p.bay * 0.62; if (t.face !== 'arches' || t.high < 18 * p.k) return []; return Array.from({ length: p.bays }, (_, j) => (j + 0.5) * p.bay).filter((x) => !p.stairs || Math.abs(x - p.sx) > (w + p.sw) / 2 + p.k).map((x) => { const high = Math.min(p.top - 5 * p.k, w * 1.15); return { x, w, high, rise: Math.min(w / 2, high * 0.55) }; }); };

function parts(t: Promenade): PlainPart[] {
  const p = plan(t), { k, tf, tb, td, top, out } = p, L = t.length, D = t.depth, list: PlainPart[] = [], arches = archesOf(t), posts = Array.from({ length: p.bays + 1 }, (_, j) => j * p.bay), pw = 7 * k;
  const faces = cutAt(0, L, posts.length > 2 ? posts.slice(1, -1).map((x) => x + p.bay / 2) : []);
  faces.forEach(([a, b], i) => list.push({
    id: 'wall' + half(faces, i).id, name: 'Sea wall' + half(faces, i).name, role: 'wall', pose: FRONT, apart: [((a + b) / 2 / L - 0.5) * 24, -26, 0],
    make: (T) => {
      const u0 = a + (i ? 0.05 : 0), u1 = b - (i < faces.length - 1 ? 0.05 : 0), mine = arches.filter((q) => q.x + q.w / 2 + 3 * k > u0 && q.x - q.w / 2 - 3 * k < u1), ring = Math.max(1.6, 2.6 * k), bits: Manifold[] = [], room = T.poly(rect(u0, 0, u1, top)), lay = (r: Ring | ReturnType<Tools['poly']>, y0: number, y1: number, tint = 'trim') => { const cs = T.own((Array.isArray(r) ? T.poly(r) : r).intersect(room)); if (!cs.isEmpty()) bits.push(onWalls(T, T.sweep(cs, X, Z, O, Y, y0, y1), tint)); };
      const shape = (q: typeof arches[number], by = 0) => T.poly(archOutline(q.x - q.w / 2 - by, q.x + q.w / 2 + by, q.high - q.rise, q.rise + by));
      const recess = mine.map((q) => T.sweep(shape(q), X, Z, O, Y, -9, tf * 0.45)), keep = [...mine.map((q) => ({ poly: archOutline(q.x - q.w / 2 - ring, q.x + q.w / 2 + ring, q.high - q.rise, q.rise + ring) })), ...posts.map((x): [number, number, number, number] => [x - pw / 2 - 0.4, 0, x + pw / 2 + 0.4, top])];
      bits.push(T.minus(dressWalls(T, T.box(u0, 0, 0, u1, tf, top), t.walls, { thick: tf, wear: t.wear }, [{ id: 'front', a: [0, 0], dir: [1, 0], inward: [0, 1], length: L, z: [0, top], keep }]), ...recess));
      for (const x of posts) { lay(rect(x - pw / 2, 0, x + pw / 2, top), -out, tf - 0.05); lay(rect(x - pw / 2 - 0.7 * k, 0, x + pw / 2 + 0.7 * k, 4 * k), -out * 1.6, tf - 0.05); }
      lay(rect(0, top - 2.6 * k, L, top - 1 * k), -out, tf - 0.05);
      for (const q of mine) {
        lay(T.own(shape(q, ring).subtract(shape(q))), -out, 1);
        // A double door of boards in each, or a window over a panel.
        const y = tf * 0.45, d = Math.max(0.4, 0.5 * k), inner = T.own(shape(q).intersect(T.poly(rect(q.x - q.w / 2, 0.2, q.x + q.w / 2, 1e3)))), leaf = T.own(inner.offset(-0.9 * k - 0.2, 'Miter', 2)), n = 6, gaps = Array.from({ length: n - 1 }, (_, j) => T.poly(rect(q.x - q.w / 2 + ((j + 1) * q.w) / n - (j === 2 ? 0.45 : 0.22), -1, q.x - q.w / 2 + ((j + 1) * q.w) / n + (j === 2 ? 0.45 : 0.22), 1e3)));
        lay(T.own(leaf.subtract(T.own(T.wasm.CrossSection.union(gaps)))), y - d, y + 0.3, t.doors);
      }
      return clean(T, T.minus(T.union(...bits), T.box(-99, -99, -99, L + 99, 99, 0), T.box(-99, -9, -9, 0, 99, 999), T.box(L, -9, -9, L + 99, 99, 999)));
    },
  }));
  const backs = halves(0, L, 0.42);
  backs.forEach(([a, b], i) => list.push({ id: 'back' + half(backs, i).id, name: 'Back' + half(backs, i).name, role: 'wall', pose: REAR, apart: [((a + b) / 2 / L - 0.5) * 24, 26, 0], make: (T) => T.box(a + (i ? 0.05 : 0), D - tb, 0, b - (i < backs.length - 1 ? 0.05 : 0), D, top) }));
  // Its ends, and ribs between them that carry the walk.
  const n = Math.max(1, Math.ceil(L / (62 * k))), y0 = tf + 0.1, y1 = D - tb - 0.1;
  for (let j = 0; j <= n; j++) {
    const end = j === 0 || j === n, x = j === 0 ? 0 : j === n ? L - tb : (j * L) / n - tb / 2;
    halves(y0, y1).forEach(([a, b], h, cuts) => list.push({ id: (end ? (j ? 'end-2' : 'end-1') : 'rib-' + j) + half(cuts, h).id, name: (end ? (j ? 'Right end' : 'Left end') : 'Rib ' + j) + half(cuts, h).name, role: 'wall', pose: j === 0 ? LEFT : RIGHT, apart: [j === 0 ? -24 : j === n ? 24 : (j / n - 0.5) * 24, (h - (cuts.length - 1) / 2) * 14, 0], make: (T) => { const v0 = a + (h ? 0.05 : 0), v1 = b - (h < cuts.length - 1 ? 0.05 : 0), s = T.box(x, v0, 0, x + tb, v1, top); return end ? clean(T, dressWalls(T, s, t.walls, { thick: tb, wear: t.wear }, [j ? { id: 'right', a: [L, y0], dir: [0, 1], inward: [-1, 0], length: y1 - y0, z: [0, top] } : { id: 'left', a: [0, y1], dir: [0, -1], inward: [1, 0], length: y1 - y0, z: [0, top] }])) : s; } }));
  }
  const edge = 6 * k;
  slabs([0, -p.lip, L, D], 0.6).forEach((s) => list.push({
    id: 'walk' + s.id, name: 'Walk' + s.name, role: 'floor', pose: 'up', apart: [s.apart[0], s.apart[1], 30],
    make: (T) => {
      const z = t.high, whole = T.box(0, -p.lip, top + 0.05, L, D, z), piece = s.cut(T, whole), { min, max } = piece.boundingBox(), y = Math.max(min[1] + 0.8, edge - p.lip + 0.8), bits: Manifold[] = [];
      let floor = piece;
      if (t.paving !== 'plain' && max[1] - 0.8 > y + 2) floor = floorFinish(T.wasm, T.own, piece, T.poly(rect(min[0] + 0.8, y, max[0] - 0.8, max[1] - 0.8)), z, finishSettings(t.wear) as never, t.paving, 3, { thick: td });
      if (min[1] > edge - p.lip) return paved(T, floor);
      // A coping of long stones along the edge.
      const m = Math.max(1, Math.round(L / (20 * k))), strip = T.own(T.box(-1, -p.lip - 1, z - 0.5, L + 1, edge - p.lip, z).intersect(piece)), joints = [T.box(-1, edge - p.lip - 0.25, z - 0.45, L + 1, edge - p.lip + 0.25, z + 1), ...Array.from({ length: m - 1 }, (_, j) => T.box(((j + 1) * L) / m - 0.25, -p.lip - 1, z - 0.45, ((j + 1) * L) / m + 0.25, edge - p.lip, z + 1))];
      bits.push(T.minus(floor, strip), dyed(T, strip, 'stone'));
      return paved(T, T.minus(T.union(...bits), ...joints));
    },
  }));
  if (p.stairs) list.push({
    id: 'steps', name: 'Steps to the beach', role: 'base', pose: 'up', apart: [0, -44, 0],
    make: (T) => {
      const yb = out * 1.6 + 0.1, line: Ring = [[yb, 0]], cheek = Math.max(1.8, 3 * k), up = 3 * k;
      line.push([yb + (p.n - 1) * p.tread, 0]);
      for (let j = p.n - 1; j > 0; j--) line.push([yb + j * p.tread, (p.n - j) * p.riser], [yb + (j - 1) * p.tread, (p.n - j) * p.riser]);
      const far = yb + (p.n - 1) * p.tread, high = Math.min(top - 0.1, (p.n - 1) * p.riser + up), side: Ring = [[yb, 0], [far, 0], [far, p.riser + up * 0.6], [far - p.tread, p.riser + up], [yb + p.tread * 0.5, high], [yb, high]];
      const sweep = (r: Ring, a: number, b: number) => T.sweep(r, FRONT, Z, O, X, a, b), x0 = p.sx - p.sw / 2, x1 = p.sx + p.sw / 2;
      return T.union(cloth(T, sweep(line.filter((q, i) => !i || Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]) > 1e-6), x0, x1), 'concrete'), dyed(T, T.union(sweep(side, x0, x0 + cheek), sweep(side, x1 - cheek, x1)), 'stone'));
    },
  });
  if (t.railing !== 'none') {
    const runs: Vec2[] = p.stairs ? [[0, p.sx - p.sw / 2 + 1.5 * k], [p.sx + p.sw / 2 - 1.5 * k, L]] : [[0, L]];
    let m = 0;
    const all = runs.filter(([a, b]) => b - a > 6 * k), total = all.reduce((q, [a, b]) => q + halves(a, b, 0.55).length, 0);
    for (const [a, b] of all) halves(a, b, 0.55).forEach(([u0, u1], i, cuts) => { m++; const f = u0 + (i ? 0.05 : 0), g = u1 - (i < cuts.length - 1 ? 0.05 : 0); list.push(railRun('railing' + (total > 1 ? '-' + m : ''), 'Railing' + (total > 1 ? ' ' + m + ' of ' + total : ''), 'front', [f, 1.4 * k - p.lip], g - f, t.high, t.railHigh, t.railing, t.paint, [((u0 + u1) / 2 / L - 0.5) * 24, -30, 38])); });
  }
  lampsOf(t).forEach((x, j) => list.push({ id: 'lamp-' + (j + 1), name: 'Lamp post ' + (j + 1), role: 'frame', pose: FRONT, apart: [0, -10, 60], make: (T) => lampPost(T, [x, lampAt(t)], t.high + 0.05, t.lamp, t.paint === 'wood' ? 'black' : t.paint) }));
  return list;
}
const lampAt = (t: Promenade) => { const p = plan(t); return 1.4 * p.k - p.lip + railThick() + 5.4 * p.k; };
/** Lamp posts evenly along the walk, moved clear of the steps. */
const lampsOf = (t: Promenade) => { const p = plan(t), h = 19 * p.k; return Array.from({ length: t.lamps }, (_, j) => { let x = ((j + 0.5) * t.length) / t.lamps; if (p.stairs && Math.abs(x - p.sx) < p.sw / 2 + h) x = p.sx + (x < p.sx || (x === p.sx && t.steps === 'right') ? -1 : 1) * (p.sw / 2 + h); return Math.min(t.length - h, Math.max(h, x)); }); };

export const promenade = plainKind<Promenade>({
  kind: 'promenade', title: KIND, hint: 'A paved walk behind a sea wall, with a railing, lamps and steps down to the beach.',
  defaults: { kind: 'promenade', length: 340, depth: 84, high: 48, face: 'arches', doors: 'blue', walls: 'ashlar', paving: 'flags', railing: 'rounds', railHigh: 22, paint: 'white', lamps: 2, lamp: 'two', steps: 'middle', wear: 0 },
  limits: { length: [40, 1100], depth: [20, 360], high: [10, 140], railHigh: [5, 40], lamps: [0, 12], wear: WEAR_LIMITS }, counts: ['lamps'],
  fields: [['length', 'Length'], ['depth', 'Depth'], ['high', 'Height above the beach'], ['face', 'Sea wall', [['plain', 'Plain, with buttresses'], ['arches', 'With arches and doors']]], ['doors', 'Doors in the arches', [['blue', 'Blue'], ['green', 'Green'], ['red', 'Red'], ['white', 'White'], ['wood', 'Bare wood']], ['face', 'arches']], ['walls', 'Built of', WALL_TEXTURES], ['steps', 'Steps to the beach', [['none', 'None'], ['left', 'At the left'], ['middle', 'In the middle'], ['right', 'At the right']]], ['paving', 'Paving', FLOOR_TEXTURES], ['railing', 'Railing', DECK_RAILS], ['railHigh', 'Height of the railing'], ['lamps', 'Lamp posts'], ['lamp', 'Kind of lamp', LAMPS], ['paint', 'Railing and lamps in', PAINTS], ['wear', 'Wear, %']],
  check: (t) => {
    const p = plan(t);
    if (p.top < 5 * p.k + 1) throw Error(KIND + ': there is no wall left under the walk: make it at least ' + Math.ceil(p.td + 5 * p.k + 1) + ' mm high.');
    if (p.stairs && t.length < p.sw + 24 * p.k) throw Error(KIND + ': there is no room for the steps: make it at least ' + Math.ceil(p.sw + 24 * p.k) + ' mm long, or choose None for the steps.');
    if (p.stairs && p.deep > 186) throw Error(KIND + ': its steps would be too long for the plate: make it at most ' + Math.floor((Math.floor((186 - p.deep + (p.n - 1) * p.tread) / p.tread) + 1) * Math.max(1.6, 5 * p.k)) + ' mm high, or choose None for the steps.');
    if (t.lamps) { const xs = lampsOf(t), gap = 38 * p.k; if (xs.some((x, j) => j && x - xs[j - 1] < gap) || (p.stairs && xs.some((x) => Math.abs(x - p.sx) < p.sw / 2 + 17 * p.k)) || t.length < gap) throw Error(KIND + ': the lamp posts stand too close together or on the steps: take fewer, or make it longer.'); }
    if (t.depth < p.tf + p.tb + 12 * p.k) throw Error(KIND + ': it is not deep enough for its walls: at least ' + Math.ceil(p.tf + p.tb + 12 * p.k) + ' mm.');
  },
  parts, footprint: (t) => { const p = plan(t); return [0, -Math.max(p.deep, p.lip) - 0.1, t.length, t.depth]; },
  about: (t, fmt) => 'A promenade ' + fmt(t.length) + ' long and ' + fmt(t.depth) + ' deep, ' + fmt(t.high) + ' above the beach.',
  steps: (t) => ['Glue the lengths of the sea wall together, face down on a flat table, and those of the back.', 'Stand the ends and the ribs upright between the two.', 'Lay the walk on top, its edge a little over the sea wall.', ...(t.steps === 'none' ? [] : ['Push the steps against the sea wall.']), ...(t.railing === 'none' ? [] : ['Glue the railing along the coping.']), ...(t.lamps ? ['Glue the lamp posts behind the railing.'] : [])],
  printing: 'Walls, ribs, railings and lamp posts lie flat; the walk and the steps stand as they are. Nothing needs supports.',
});
