// Kits for a circuit on an old airfield: a control tower with a balcony and a
// glazed lookout, a hut of curved corrugated sheet, a long brick hut and the
// concrete of the runway with its number. x across, y away from the front,
// z up. Nothing needs supports: walls and roofs print flat, slabs with
// something under them upside down, the curved sheets on their ends.
import { ROOF_TEXTURES, WALL_TEXTURES, WEAR_LIMITS, painted, tagged } from './building-texture.ts';
import { barRing } from './lattice.ts';
import { checkText, textStrokes, textWidth } from './lettering.ts';
import { plainKind, type PlainPart, type Pose, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, board, drum, half, halves, rect, thick } from './plain-shapes.ts';
import { RAILING_STYLES, type RailingStyle } from './railing-panel.ts';
import { band, chance, ngon, seeded } from './textures/pattern.ts';
import { detailScale } from './thickness.ts';
import { boxFaces, dressRoof, dressWalls, dusted, type Face } from './wall-finish.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const GAP = 0.05;
const steel = (T: Tools, s: Manifold) => tagged(T.own, s, 'steel', 0, 'frame');
const trim = (T: Tools, ...s: Manifold[]) => painted(T.own, T.union(...s), 'trim');
/** A wall's own frame: u along it as seen from in front, v up, w out of its face. */
const onFace = (T: Tools, f: Pick<Face, 'a' | 'dir' | 'inward'>) => {
  const u: Vec3 = [f.dir[0], f.dir[1], 0], out: Vec3 = [-f.inward[0], -f.inward[1], 0], o: Vec3 = [f.a[0], f.a[1], 0];
  const sweep = (shape: Ring | CrossSection, w0: number, w1: number) => T.sweep(shape, u, Z, o, out, w0, w1);
  return {
    sweep,
    box: (u0: number, v0: number, u1: number, v1: number, w0: number, w1: number) => sweep(rect(u0, v0, u1, v1), w0, w1),
    /** An outline seen from above, in u and w, from v0 up to v1. */
    rise: (ring: Ring, v0: number, v1: number) => T.sweep(ring, u, out, o, Z, v0, v1),
  };
};
type OnFace = ReturnType<typeof onFace>;

/** A window or a door in a wall: its left bottom corner and its size; its panes across and up. */
interface Hole { u: number; v: number; wide: number; high: number; cols: number; rows: number; door?: 'boarded' | 'glazed'; leaves?: number; lintel?: boolean }
const keepOf = (h: Hole, k: number): [number, number, number, number] => [h.u - 2.6 * k, h.v - 2.2 * k, h.u + h.wide + 2.6 * k, h.v + h.high + 3 * k];

/** Bars of a metal window, set back in the wall: its frame, a heavier casement in it and the thin bars between the panes. */
function metalWindow(T: Tools, F: OnFace, s: number, { u, v, wide, high, cols, rows }: Hole) {
  const bar = thick(1, 0.8), edge = thick(1.4, 0.9), g = Math.min(s * 0.6, thick(1.3, 0.9)), u1 = u + wide, v1 = v + high, p = wide / cols, q = high / rows;
  const holes = Array.from({ length: cols * rows }, (_, n): Ring => {
    const i = n % cols, j = Math.floor(n / cols);
    return rect(u + (i ? i * p + bar / 2 : edge), v + (j ? j * q + bar / 2 : edge), i < cols - 1 ? u + (i + 1) * p - bar / 2 : u1 - edge, j < rows - 1 ? v + (j + 1) * q - bar / 2 : v1 - edge);
  });
  const lights = T.own(T.wasm.CrossSection.union(holes.map((r) => T.poly(r))));
  const bars = [F.sweep(T.own(T.poly(rect(u - 0.2, v - 0.2, u1 + 0.2, v1 + 0.2)).subtract(lights)), -s, -s + g)];
  if (cols > 2 && rows > 1) {
    const a = u + p * Math.floor((cols - 1) / 2), b = a + p * (cols % 2 ? 1 : 2), top = v + q * (rows - 1), e = Math.max(bar, 0.9 * T.k);
    bars.push(F.sweep(T.own(T.own(T.poly(rect(a - e / 2, v + 0.1, b + e / 2, top + e / 2)).subtract(T.poly(rect(a + e / 2, v + edge, b - e / 2, top - e / 2))))), -s, -s + g + Math.min(0.5, (s - g) * 0.8)));
  }
  return trim(T, ...bars);
}
/** A door set back in the wall, one leaf or two: boards on hinges, or panes over a panel. */
function hungDoor(T: Tools, F: OnFace, s: number, { u, v, wide, high, door, leaves = 1 }: Hole) {
  const k = T.k, g = Math.min(s * 0.62, thick(1.5, 1)), w = -s + g, u1 = u + wide, v1 = v + high, p = wide / leaves, e = 2.2 * k, cuts: Manifold[] = [], on: Manifold[] = [];
  for (let i = 0; i < leaves; i++) {
    const a = u + i * p, b = a + p, right = leaves > 1 && i === 0;
    if (i) cuts.push(F.box(a - 0.25, v - 1, a + 0.25, v1 + 1, w - 0.4, 1));
    if (door === 'glazed') {
      const n = Math.max(2, Math.round(p / (7 * k))), q = (p - 2 * e) / n, bar = thick(1, 0.8), z0 = v + high * 0.44;
      for (let j = 0; j < n; j++) for (const [c, d] of [[z0, (z0 + v1 - e - bar) / 2], [(z0 + v1 - e + bar) / 2, v1 - e]]) cuts.push(F.box(a + e + j * q + (j ? bar / 2 : 0), c, a + e + (j + 1) * q - (j < n - 1 ? bar / 2 : 0), d, -s - 1, 1));
      cuts.push(F.box(a + e, v + e, b - e, z0 - e, w - 0.4, 1));
    } else {
      const n = Math.max(3, Math.round(p / (3.6 * k)));
      for (let j = 1; j < n; j++) cuts.push(F.box(a + (j * p) / n - 0.2, v - 1, a + (j * p) / n + 0.2, v1 + 1, w - 0.35, 1));
      const h = right ? [b - p * 0.94, b - p * 0.3] : [a + p * 0.3, a + p * 0.94];
      for (const z of [v + high * 0.16, v + high * 0.8]) on.push(F.box(h[0], z, h[1], z + 1.5 * k, w - 0.45, w + 0.35));
    }
    const x = leaves > 1 ? (i ? a + 1.4 * k : b - 2.8 * k) : a + 1.2 * k;
    on.push(F.box(x, v + high * 0.42, x + 1.4 * k, v + high * 0.42 + 2.4 * k, w - 0.45, w + 0.6 * k + 0.2));
  }
  return T.union(painted(T.own, T.minus(F.box(u - 0.2, v, u1 + 0.2, v1 + 0.2, -s, w), ...cuts), 'door'), trim(T, ...on));
}
/** A wall of a part, dressed, with its windows and doors in it: `body` is the bare wall, `s` thick, its face at w 0. */
function furnished(T: Tools, F: OnFace, face: Face, body: Manifold, s: number, holes: readonly Hole[], walls: string, wear: number, within: (s: Manifold) => Manifold = (q) => q) {
  const k = T.k, dressed = dressWalls(T, body, walls, { thick: s, wear }, [{ ...face, keep: [...(face.keep ?? []), ...holes.map((h) => keepOf(h, k))] }]);
  // The blocks of a glass wall can leave a skin on its face: shaved off.
  const skin = walls === 'glassblock' ? [F.box(-99, face.z[0] - 9, face.length + 99, face.z[1] + 99, -0.01, 9)] : [];
  const open = holes.map((h) => F.box(h.u, h.door ? face.z[0] - 1 : h.v, h.u + h.wide, h.v + h.high, -s - 1, 1)), out = Math.max(0.6, 1.2 * k);
  const about = holes.flatMap((h) => {
    const u1 = h.u + h.wide, v1 = h.v + h.high, head = h.lintel === false ? [] : [F.box(h.u - 2.4 * k, v1, u1 + 2.4 * k, v1 + 2.8 * k, -0.5, out * 0.5)];
    if (!h.door) return [F.box(h.u - 1.8 * k, h.v - 1.8 * k, u1 + 1.8 * k, h.v, -0.5, out), ...head];
    return [F.box(h.u - 1.6 * k, h.v, h.u, v1, -0.5, out * 0.45), F.box(u1, h.v, u1 + 1.6 * k, v1, -0.5, out * 0.45), ...head];
  });
  const set = holes.map((h) => (h.door ? hungDoor(T, F, s, h) : metalWindow(T, F, s, h)));
  return dusted(T.own, T.wasm, within(T.union(T.minus(dressed, ...skin, ...open), ...(about.length ? [trim(T, ...about)] : []), ...set)));
}
/** A length cut at its piers, the fewest pieces that fit the plate. */
function atPiers(L: number, piers: readonly number[]): Vec2[] {
  for (let n = Math.ceil(L / 185); n < 40 && (piers.length || n < 2); n++) {
    const at = [0, ...Array.from({ length: n - 1 }, (_, j) => piers.reduce((a, b) => (Math.abs(b - ((j + 1) * L) / n) < Math.abs(a - ((j + 1) * L) / n) ? b : a))), L];
    if (at.every((v, i) => !i || (v > at[i - 1] + 1 && v - at[i - 1] <= 186))) return at.slice(1).map((v, i): Vec2 => [at[i], v]);
  }
  return halves(0, L);
}
/** The outline of a wall's piece from above, its ends mitred where it meets the next wall, up to `out` proud of its face. */
const mitred = ([a, b]: Vec2, L: number, s: number, out = 0): Ring => {
  const lo = a < 0.01, hi = b > L - 0.01;
  return [[lo ? GAP - out : a + GAP, out], [lo ? GAP + s : a + GAP, -s], [hi ? L - GAP - s : b - GAP, -s], [hi ? L - GAP + out : b - GAP, out]];
};
/** A slab cut into pieces that fit the plate. */
const pieces = (x0: number, y0: number, x1: number, y1: number, share = 0.5) => { const xs = halves(x0, x1, share), ys = halves(y0, y1, share); return xs.flatMap(([a, b], i) => ys.map(([c, d], j) => ({ i, j, n: i * ys.length + j, many: xs.length * ys.length > 1, box: [i ? a + GAP : a - 99, j ? c + GAP : c - 99, i < xs.length - 1 ? b - GAP : b + 99, j < ys.length - 1 ? d - GAP : d + 99] as const }))); };
const inPiece = (T: Tools, s: Manifold, b: readonly [number, number, number, number]) => T.own(s.intersect(T.box(b[0], b[1], -999, b[2], b[3], 999)));
const SIDES = [['front', FRONT], ['right', RIGHT], ['back', REAR], ['left', LEFT]] as const;
/** A ladder standing against a wall: x or y along it, printed on its front, its brackets to the wall up. */
function ladder(T: Tools, F: OnFace, u: number, v0: number, v1: number, w: number, reach: number) {
  const k = T.k, wide = 9 * k, m = thick(1.6, 1.2), d = thick(1.6, 1.2), step = 5 * k, n = Math.floor((v1 - v0 - 3 * k) / step), rungs = Array.from({ length: n }, (_, j) => rect(u - wide / 2, v0 + 3 * k + j * step, u + wide / 2, v0 + 3 * k + j * step + Math.max(1, 1.2 * k)));
  const flat = T.own(T.wasm.CrossSection.union([rect(u - wide / 2, v0, u - wide / 2 + m, v1), rect(u + wide / 2 - m, v0, u + wide / 2, v1), ...rungs].map((r) => T.poly(r))));
  const arms = reach > 0.4 ? [0.22, 0.62].flatMap((q) => [u - wide / 2, u + wide / 2 - m].map((x) => F.box(x, v0 + (v1 - v0) * q, x + m, v0 + (v1 - v0) * q + m, w - reach, w + 0.1))) : [];
  return steel(T, T.union(F.sweep(flat, w, w + d), ...arms));
}

type ControlTower = { kind: string; width: number; depth: number; height: number; storeys: number; deck: number; access: string; lookout: boolean; mast: boolean; roofRail: boolean; railing: string; walls: string; wear: number; text: string };
/** The sizes of a control tower its parts and its footprint share. */
function towerSizes(t: ControlTower) {
  const k = detailScale(), s = thick(2.6), f = thick(4), d = thick(3), lip = thick(2, 1.2), b = t.storeys > 1 ? t.deck : 0, over = 3.4 * k, floor = f + (t.storeys - 1) * (t.height + d), stair = 17 * k;
  return { k, s, f, d, lip, b, over, floor, stair, top: floor + t.height, edge: 5 * k, going: Math.max(1, Math.round(floor / (5.6 * k))) };
}
export const controlTower = plainKind<ControlTower>({
  kind: 'controltower',
  title: 'Control tower',
  hint: 'The watch office of a wartime airfield: a rendered block with large metal windows, a balcony all round the upper floor with a stair or a ladder up to it, and a glazed lookout on the flat roof. The walls, railings and stair print flat; the floors print upside down.',
  defaults: { kind: 'controltower', width: 130, depth: 104, height: 58, storeys: 2, deck: 18, access: 'stair', lookout: true, mast: true, roofRail: true, railing: 'wires', walls: 'plain', wear: 0, text: 'CONTROL' },
  limits: { width: [80, 170], depth: [70, 150], height: [48, 76], storeys: [1, 2], deck: [12, 24], wear: WEAR_LIMITS },
  counts: ['storeys'],
  fields: [
    ['width', 'Width'], ['depth', 'Depth'], ['height', 'Height of a storey'], ['storeys', 'Storeys'], ['deck', 'Balcony reaches out'], ['access', 'Up to the balcony', [['stair', 'A stair'], ['ladder', 'A ladder'], ['none', 'Nothing']]],
    ['lookout', 'A glazed lookout on the roof'], ['mast', 'An aerial mast'], ['roofRail', 'A railing round the roof'], ['railing', 'Railings', RAILING_STYLES], ['walls', 'Walls', WALL_TEXTURES], ['wear', 'Wear'], ['text', 'Lettering'],
  ],
  check: (t) => { checkText(t.text, 'The lettering'); },
  footprint: (t) => { const { k, b, edge, stair, over } = towerSizes(t), o = Math.max(b, edge, over), up = b && t.access === 'stair' ? stair + 0.4 : b && t.access === 'ladder' ? 3 * k + 0.6 : 0; return [-o - up, -o - 3 * k - 1, t.width + o, t.depth + Math.max(o, edge + 3 * k)]; },
  feet: (t) => { const { b, edge, stair } = towerSizes(t), base = rect(-edge, -edge, t.width + edge, t.depth + edge); return b && t.access === 'stair' ? [base, rect(-b - stair - 0.4, -b, -b, t.depth + b)] : [base]; },
  parts(t) {
    const { k, s, f, d, lip, b, over, floor, stair, top, edge, going } = towerSizes(t), W = t.width, D = t.depth, H = t.height, list: PlainPart[] = [], up = (i: number) => i * 18;
    const spec = { band: Math.max(1, 1.4 * k), thick: thick(1.8, 1.4), height: 19 * k, post: 2.6 * k, tab: d, style: t.railing as RailingStyle }, inset = Math.max(0.9, 1 * k), say = checkText(t.text), tab = 4.6 * k, doorHigh = Math.min(43 * k, H - (b ? 6 : 12) * k);
    /** The two tabs under a wall's piece, near its ends, through the floor it stands on. */
    const tabsOf = ([a, c]: Vec2): Vec2[] => { const e = s + 0.6 * k; return [[a + e, a + e + tab], [c - e - tab, c - e]]; };
    const slots = (T: Tools, faces: readonly Face[], tabs: (L: number, w: number) => Vec2[], wall: number, z: number) => faces.flatMap((face, w) => { const F = onFace(T, face); return tabs(face.length, w).map(([a, c]) => F.box(a - 0.15, z - 3 * k, c + 0.15, z + d + 1, -wall - 0.15, -0.35)); });
    const ring = (T: Tools, x0: number, y0: number, x1: number, y1: number, wide: number, z0: number, z1: number) => T.minus(T.box(x0, y0, z0, x1, y1, z1), T.box(x0 + wide, y0 + wide, z0 - 1, x1 - wide, y1 - wide, z1 + 1));

    for (const p of pieces(-edge, -edge, W + edge, D + edge))
      list.push({
        id: 'base' + (p.many ? '-' + (p.n + 1) : ''), name: 'Base' + (p.many ? ' ' + (p.n + 1) : ''), role: 'buildingBase', pose: 'up', apart: [p.i * 8, p.j * 8, -14],
        make: (T) => { const n = 13 * k, joints: Manifold[] = []; for (let x = W / 2 - Math.ceil(W / n) * n; x < W + edge; x += n) joints.push(T.box(x - 0.25, -99, f - 0.4, x + 0.25, D + 99, f + 1)); const inner = s + 0.2, plate = T.minus(T.box(-edge, -edge, 0, W + edge, D + edge, f), T.own(T.union(...joints).subtract(T.box(0, 0, 0, W, D, 99)))); return inPiece(T, T.union(plate, ring(T, inner, inner, W - inner, D - inner, 2 * k, f - 0.1, f + lip)), p.box); },
      });

    // The windows and doors of a storey's four walls.
    const across = (L: number, wide: number) => Math.max(1, Math.round(L / wide));
    const holesOf = (side: string, L: number, i: number): Hole[] => {
      const z = i ? floor : f, upper = i > 0 || t.storeys === 1, n = side === 'back' ? 2 : across(L, (upper ? 40 : 38) * k), p = L / n, wide = Math.min(p - (side === 'back' ? 17 : 9) * k, (upper ? 31 : 22) * k), high = Math.min(H - 24 * k, (upper ? 32 : 26) * k), sill = Math.max(12 * k, Math.min(H - high - 9 * k, 17 * k));
      const doorAt = side === 'front' && !i ? Math.floor(n / 2) : side === 'left' && i ? 0 : -1;
      return Array.from({ length: n }, (_, j): Hole => {
        const u = (j + 0.5) * p;
        if (j === doorAt) { const w = Math.min(17 * k, p - 2 * (s + 6 * k)); return { u: u - w / 2, v: z + GAP, wide: w, high: doorHigh, cols: 1, rows: 1, door: i ? 'glazed' : 'boarded' }; }
        return { u: u - wide / 2, v: z + sill, wide, high, cols: Math.max(2, Math.round(wide / (7.6 * k))), rows: upper ? 4 : 3 };
      });
    };
    const outside = (z: readonly [number, number]) => boxFaces('tower', 0, 0, W, D, z);
    const cutsOf = (side: string, L: number, i: number) => { const h = holesOf(side, L, i); return atPiers(L, h.slice(1).map((q, j) => (h[j].u + h[j].wide + q.u) / 2)); };
    const cutUpper = (L: number) => { const side = Math.abs(L - W) < 1e-9 ? 'front' : 'left'; return cutsOf(side, L, 1); };
    for (let i = 0; i < t.storeys; i++) {
      const z0 = (i ? floor : f) + GAP, z1 = z0 - GAP + H - GAP, faces = outside([z0, z1]);
      SIDES.forEach(([side, pose], w) => {
        const face = faces[w], L = face.length, cuts = i ? cutUpper(L) : cutsOf(side, L, i);
        cuts.forEach((cut, c) => {
          const h = half(cuts, c);
          list.push({
            id: side + '-' + (i + 1) + h.id, name: (i ? 'Upper ' : 'Lower ') + side + ' wall' + h.name, role: 'wall', pose, apart: [pose[0] * 16, pose[1] * 16, up(i)],
            make: (T) => {
              const F = onFace(T, face), holes = holesOf(side, L, i).filter((q) => q.u + q.wide > cut[0] - 1 && q.u < cut[1] + 1);
              const foot = i ? tabsOf(cut).map(([a, e]) => F.box(a, z0 - d + 0.15, e, z0 + 0.1, -s, -0.5)) : [];
              const body = T.union(F.rise(mitred(cut, L, s), z0, z1), ...foot), extra: Manifold[] = [], keep: [number, number, number, number][] = [], bored: Manifold[] = [];
              // Rainwater pipes down the back, with a hopper and clips; air bricks near the ground.
              if (side === 'back') for (const u of [5.4 * k, L - 5.4 * k]) if (u > cut[0] && u < cut[1]) {
                const r = 1.1 * k, low = z0 + (i ? 0 : 2 * k), hop = z1 - 5 * k;
                extra.push(F.box(u - r, low, u + r, z1 - 2 * k, -0.2, 1.3 * k), ...[0.2, 0.55].map((q) => F.box(u - 2 * k, z0 + H * q, u + 2 * k, z0 + H * q + 1.6 * k, -0.2, 0.7 * k)));
                if (i === t.storeys - 1) extra.push(F.sweep([[u - r, hop - 3 * k], [u + r, hop - 3 * k], [u + 2.6 * k, hop], [u + 2.6 * k, z1 - 1.3 * k], [u - 2.6 * k, z1 - 1.3 * k], [u - 2.6 * k, hop]], -0.2, 2 * k));
                keep.push([u - 2.6 * k, z0, u + 2.6 * k, z1]);
              }
              if (!i) for (const q of holes) if (!q.door) { const u = q.u + q.wide / 2, z = z0 + 5 * k; keep.push([u - 3.4 * k, z, u + 3.4 * k, z + 3 * k]); for (let j = 0; j < 3; j++) bored.push(F.box(u - 3 * k + j * 2.2 * k, z + 0.3 * k, u - 1.4 * k + j * 2.2 * k, z + 2.7 * k, -0.6, 1)); }
              // A plain band under the floor above.
              const line = trim(T, F.rise(mitred(cut, L, s * 0.5, 0.7 * k), z1 - 3 * k, z1));
              keep.push([-1, z1 - 3 * k, L + 1, z1 + 1]);
              const wall = furnished(T, F, { ...face, keep }, body, s, holes, t.walls, t.wear);
              return dusted(T.own, T.wasm, T.minus(T.union(wall, line, ...(extra.length ? [painted(T.own, T.union(...extra), 'door')] : [])), ...bored));
            },
          });
        });
      });
    }

    // Round a floor: railings on its edge, in lengths that fit, left open where one comes up.
    type Rail = { id: string; name: string; pose: Pose; place: (T: Tools, deep?: number) => { panel: Manifold; pockets: Manifold[] } };
    const railsOf = (id: string, name: string, o: number, z: number, gaps: Partial<Record<string, Vec2>>): Rail[] => outside([0, 1]).flatMap((face, w) => {
      const side = SIDES[w][0], flat = side === 'front' || side === 'back', a: Vec2 = [face.a[0] - face.dir[0] * o - face.inward[0] * o, face.a[1] - face.dir[1] * o - face.inward[1] * o], L = face.length + 2 * o, end = flat ? inset : inset + spec.thick + 0.3;
      const gap = gaps[side], runs: Vec2[] = gap ? [[end, gap[0]], [gap[1], L - end]] : [[end, L - end]];
      return runs.filter(([p, q]) => q - p > 9 * k).flatMap(([p, q]) => halves(p, q)).map(([p, q], n, all): Rail => ({
        id: id + '-' + side + (all.length > 1 ? '-' + (n + 1) : ''), name: name + ', ' + side + (all.length > 1 ? ' ' + (n + 1) : ''), pose: SIDES[w][1],
        // Its outer face is on the edge's side: run it the way that has the floor on its left.
        place: (T, deep = 0) => T.railing({ from: [a[0] + face.dir[0] * (q - GAP), a[1] + face.dir[1] * (q - GAP)], dir: [-face.dir[0], -face.dir[1]], len: q - p - 2 * GAP, inward: face.inward, z, inset, spec: { ...spec, tab: spec.tab + deep } }),
      }));
    });
    const landing = 17 * k, stairGap: Vec2 | undefined = t.access === 'stair' ? [0.01, landing + 0.6] : t.access === 'ladder' ? [b + D * 0.3 - 6 * k, b + D * 0.3 + 6 * k] : undefined;
    const balcony = b ? railsOf('rail', 'Balcony railing', b, floor, stairGap ? { left: stairGap } : {}) : [];
    const ladderGap: Vec2 = [over + W / 2 - 6 * k, over + W / 2 + 6 * k];
    const roofRails = t.roofRail ? railsOf('roofrail', 'Roof railing', over, top + d, { back: ladderGap }) : [];
    // The lookout stands back from the edge of the roof, a little to the front.
    const lw = Math.min(W * 0.58, W - 30 * k), ld = Math.min(D * 0.56, D - 30 * k), lx = (W - lw) / 2, ly = (D - ld) * 0.42, lh = 37 * k, lz = top + d, ls = thick(2.2), cab = (z: readonly [number, number]) => boxFaces('lookout', lx, ly, lx + lw, ly + ld, z), cabTabs = (L: number, w: number): Vec2[] => (w === 2 ? [0.52, 0.84].map((q): Vec2 => [L * q - tab / 2, L * q + tab / 2]) : tabsOf([0, L]));
    const mastAt: Vec2 = t.lookout ? [lx + lw * 0.76, ly + ld * 0.6] : [W * 0.76, D * 0.4], mastFoot = 4 * k, mw = thick(2, 1.4);
    const mastSlot = (T: Tools, z: number) => T.box(mastAt[0] - mastFoot / 2 - 0.15, mastAt[1] - 0.15, z - 9 * k, mastAt[0] + mastFoot / 2 + 0.15, mastAt[1] + mw + 0.15, z + d + 1);
    /** A floor or a roof: a slab with a lip under it inside the walls it lies on. */
    const slab = (T: Tools, x0: number, y0: number, x1: number, y1: number, o: number, wall: number, z: number, more: Manifold[], cut: Manifold[]) => T.minus(T.union(T.box(x0 - o, y0 - o, z + GAP, x1 + o, y1 + o, z + d), ring(T, x0 + wall + 0.2, y0 + wall + 0.2, x1 - wall - 0.2, y1 - wall - 0.2, 2 * k, z - lip, z + 0.1), ...more), ...cut);
    if (b)
      for (const p of pieces(-b, -b, W + b, D + b, 0.52))
        list.push({
          id: 'balcony' + (p.many ? '-' + (p.n + 1) : ''), name: 'Balcony floor' + (p.many ? ' ' + (p.n + 1) : ''), role: 'buildingBase', pose: 'down', apart: [p.i * 8, p.j * 8, up(1) - 9],
          make: (T) => {
            // Brackets under it at the piers, and a drip along its edge.
            const z = floor - d, tip = b - inset - spec.thick - 0.35, brackets = outside([0, 1]).flatMap((face) => { const n = across(face.length, 26 * k); return Array.from({ length: n + 1 }, (_, j) => 3 * k + (j * (face.length - 6 * k)) / n).map((u) => T.sweep([[0.9 * k, z - 7 * k], [2.4 * k, z - 7 * k], [tip, z - 1.4 * k], [tip, z + 0.2], [0.9 * k, z + 0.2]], [-face.inward[0], -face.inward[1], 0], Z, [face.a[0] + face.dir[0] * u, face.a[1] + face.dir[1] * u, 0], [face.dir[0], face.dir[1], 0], -1.1 * k, 1.1 * k)); });
            const drip = ring(T, -b, -b, W + b, D + b, 1.8 * k, z - 0.9 * k, z + 0.2);
            const s0 = slab(T, 0, 0, W, D, b, s, z, [...brackets, drip], [...slots(T, outside([0, 1]), (L) => cutUpper(L).flatMap(tabsOf), s, z), ...balcony.flatMap((r) => r.place(T, 2 * k).pockets)]);
            return inPiece(T, s0, p.box);
          },
        });
    for (const p of pieces(-over, -over, W + over, D + over, 0.52))
      list.push({
        id: 'roof' + (p.many ? '-' + (p.n + 1) : ''), name: 'Flat roof' + (p.many ? ' ' + (p.n + 1) : ''), role: 'roof', pose: 'down', apart: [p.i * 8, p.j * 8, up(t.storeys) - 6],
        make: (T) => inPiece(T, slab(T, 0, 0, W, D, over, s, top, [ring(T, -over, -over, W + over, D + over, 1.8 * k, top - 0.9 * k, top + 0.2)], [...(t.lookout ? slots(T, cab([0, 1]), cabTabs, ls, top) : t.mast ? [mastSlot(T, top)] : []), ...roofRails.flatMap((r) => r.place(T, 2 * k).pockets)]), p.box),
      });
    for (const [rails, z] of [[balcony, up(1)], [roofRails, up(t.storeys) + 8]] as const) for (const r of rails) list.push({ id: r.id, name: r.name, role: 'frame', pose: r.pose, apart: [(r.pose as Vec3)[0] * 14, (r.pose as Vec3)[1] * 14, z], make: (T) => { const p = r.place(T).panel; return t.railing === 'glass' ? p : steel(T, p); } });

    if (b && t.access === 'stair')
      list.push({
        id: 'stair', name: 'Outside stair', role: 'buildingBase', pose: RIGHT, apart: [-26, 0, 0],
        make: (T) => {
          // Seen from the side: up from the front, a landing level with the balcony; its railing lies on the plate with it.
          const x1 = -b - 0.2, x0 = x1 - stair, y1 = D + b, y0 = y1 - landing, n = going, rise = floor / n, run = Math.min(6.6 * k, (y0 + b) / n), slope = rise / run, under = thick(3.4) * Math.hypot(1, slope), steps: Ring = [];
          for (let j = 0; j < n; j++) steps.push([y0 - (n - j) * run, j * rise], [y0 - (n - j) * run, (j + 1) * rise]);
          const start = y0 - n * run, foot = start + under / slope, pier = thick(3.4), slabUnder = floor - thick(3.4), meet = y0 + (thick(3.4) * -1 + under) / slope;
          const side: Ring = [...steps, [y1, floor], [y1, 0], [y1 - pier, 0], [y1 - pier, slabUnder - 3 * k], [y1 - pier - 3 * k, slabUnder], [Math.min(meet, y1 - pier - 3.1 * k), slabUnder], [foot, 0]];
          const flat = (r: Ring, a: number, c: number) => T.sweep(r, Y, Z, O, X, a, c), high = 19 * k, post = thick(1.6, 1.2), hand = 2 * k, thin = thick(1.6, 1.2), nose = (y: number) => (y > y0 ? floor : floor + (y - y0) * slope), rail = (dz: number, w: number): Ring => { const a = start + run * 0.5; return [[a, nose(a) + rise + dz - w], [y0 - run * 0.5, floor + dz - w + rise * 0.5], [y1, floor + dz - w + rise * 0.5], [y1, floor + dz + rise * 0.5], [y0 - run * 0.5, floor + dz + rise * 0.5], [a, nose(a) + rise + dz]]; };
          const posts: Manifold[] = [];
          for (let j = 0; j < n; j += 2) { const y = start + (j + 0.5) * run; posts.push(flat(rect(y - post / 2, (j + 1) * rise - 0.4 * k, y + post / 2, nose(y) + rise + high - hand * 0.5), x0, x0 + thin)); }
          for (const y of [y0 + 2 * k, y1 - post]) posts.push(flat(rect(y, floor - 0.4, y + post, floor + high + rise * 0.3), x0, x0 + thin));
          // Across the end of the landing: two rails that stand up from the plate.
          const across = [high * 0.5, high - hand + rise * 0.5].map((dz) => flat(rect(y1 - post, floor + dz, y1, floor + dz + hand * 0.8), x0, x1));
          return T.union(flat(side, x0, x1), trim(T, flat(rail(high, hand), x0, x0 + thin), flat(rail(high * 0.52, hand * 0.7), x0, x0 + thin), ...posts, ...across));
        },
      });
    if (b && t.access === 'ladder') list.push({ id: 'ladder', name: 'Ladder to the balcony', role: 'frame', pose: RIGHT, apart: [-22, 0, 0], make: (T) => ladder(T, onFace(T, outside([0, 1])[3]), D * 0.3, GAP, floor + 13 * k, b + 0.15, 0) });
    const lower = b ? floor : 0;
    list.push({ id: 'roofladder', name: 'Ladder to the roof', role: 'frame', pose: FRONT, apart: [0, 24, up(t.storeys - 1)], make: (T) => ladder(T, onFace(T, outside([0, 1])[2]), W / 2, (b ? lower : f) + GAP, top + d + 12 * k, over + 0.2, over - 0.7 * k) });
    if (say) {
      const e = thick(1.6), y = b ? -b + inset - e - GAP : -e - 1.3 * k - GAP, wide = Math.min(W * 0.62, 150), z0 = b ? floor + 4 * k : f + doorHigh + 3.2 * k, high = b ? 13 * k : Math.min(10 * k, top - z0 - 1.3 * k);
      list.push({ id: 'sign', name: 'Name board', role: 'door', pose: FRONT, apart: [0, -34, up(b ? 1 : 0)], make: (T) => board(T, [(W - wide) / 2, z0, (W + wide) / 2, z0 + high], y, e, say, true) });
    }
    if (t.lookout) {
      const z0 = lz + GAP, z1 = lz + lh, faces = cab([z0, z1]), post = Math.max(3.4 * k, ls + 0.6);
      SIDES.forEach(([side, pose], w) => list.push({
        id: 'lookout-' + side, name: 'Lookout, ' + side, role: 'wall', pose, apart: [pose[0] * 12, pose[1] * 12, up(t.storeys) + 14],
        make: (T) => {
          const face = faces[w], L = face.length, F = onFace(T, face), foot = cabTabs(L, w).map(([a, e]) => F.box(a, z0 - d + 0.15, e, z0 + 0.1, -ls, -0.5)), body = T.union(F.rise(mitred([0, L], L, ls), z0, z1), ...foot), sill = z0 + 12 * k, high = z1 - 4 * k - sill, dw = side === 'back' ? 14 * k : 0;
          const panes = (u: number, wide: number): Hole => ({ u, v: sill, wide, high, cols: Math.max(1, Math.round(wide / (9 * k))), rows: 2, lintel: false });
          const n = Math.max(1, Math.round((L - post) / (30 * k))), p = (L - post - (dw ? dw + post : 0)) / (dw ? 1 : n), holes: Hole[] = dw ? [{ u: post, v: z0, wide: dw, high: z1 - 4 * k - z0, cols: 1, rows: 1, door: 'glazed', lintel: false }, panes(2 * post + dw, p - post)] : Array.from({ length: n }, (_, j) => panes(post + j * p, p - post));
          // Boards under the glass, a moulding over it.
          const wall = furnished(T, F, face, body, ls, holes, 'boards', 0);
          return dusted(T.own, T.wasm, T.union(wall, trim(T, F.rise(mitred([0, L], L, ls * 0.5, 0.7 * k), z1 - 2 * k, z1))));
        },
      }));
      list.push({ id: 'lookout-roof', name: 'Lookout roof', role: 'roof', pose: 'down', apart: [0, 0, up(t.storeys) + 30], make: (T) => slab(T, lx, ly, lx + lw, ly + ld, 4 * k, ls, z1, [ring(T, lx - 4 * k, ly - 4 * k, lx + lw + 4 * k, ly + ld + 4 * k, 1.6 * k, z1 - 0.8 * k, z1 + 0.2)], t.mast ? [mastSlot(T, z1)] : []) });
    }
    if (t.mast) {
      const z = (t.lookout ? lz + lh : top) + d;
      list.push({
        id: 'mast', name: 'Aerial mast', role: 'frame', pose: FRONT, apart: [0, 0, up(t.storeys) + 44],
        make: (T) => {
          const u = mastAt[0], high = 46 * k, m = thick(1.8, 1.3), arm = (v: number, r: number) => [rect(u - r, v, u + r, v + m * 0.8), ...[-r, r - m, -r * 0.5, r * 0.5 - m].map((x) => rect(u + x, v, u + x + m, v + 3 * k + m))];
          const rings = [rect(u - mastFoot / 2, z - d + 0.2, u + mastFoot / 2, z + 0.2), rect(u - mastFoot, z + GAP, u + mastFoot, z + 1.6 * k), rect(u - m / 2, z, u + m / 2, z + high), barRing([u - mastFoot + m / 2, z + k], [u, z + 11 * k], m * 0.8), barRing([u + mastFoot - m / 2, z + k], [u, z + 11 * k], m * 0.8), ...arm(z + high * 0.62, 10 * k), ...arm(z + high * 0.82, 6.5 * k)];
          return steel(T, T.sweep(T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))), X, Z, O, Y, mastAt[1], mastAt[1] + mw));
        },
      });
    }
    return list;
  },
  about: (t, fmt) => { const { top, d, k } = towerSizes(t); return 'A control tower of ' + (t.storeys > 1 ? 'two storeys' : 'one storey') + ', ' + fmt(t.width) + ' × ' + fmt(t.depth) + ' mm and ' + fmt(top + d) + ' mm to the roof' + (t.lookout ? ', with a lookout ' + fmt(37 * k) + ' mm high on it' : '') + '.'; },
  printing: 'The walls, railings, ladders and the stair print flat, the balcony and the roofs upside down; no supports.',
  steps: (t) => [
    'Glue the lower walls round the ridge on the base; their ends are mitred.',
    ...(t.storeys > 1 ? ['Lay the balcony on the walls: the ridge under it drops inside them.', 'Push the tabs of the upper walls through their slots in the balcony and glue the corners.'] : []),
    'Put the flat roof on.', ...(t.lookout ? ['Build the lookout in its slots in the roof and glue its own roof on.'] : []), ...(t.storeys > 1 || t.roofRail ? ['Push the railings into their slots.'] : []),
    ...(t.storeys > 1 && t.access === 'stair' ? ['Glue the stair against the edge of the balcony, its landing at the gap in the railing.'] : t.storeys > 1 && t.access === 'ladder' ? ['Glue the ladder against the balcony, at the gap in the railing.'] : []),
    'Glue the ladder to the roof against the back.', ...(t.mast ? ['Push the mast into its slot.'] : []), ...(t.text ? ['Glue the name board on the ' + (t.storeys > 1 ? 'balcony railing.' : 'front.')] : []),
  ],
});

type CurvedHut = { kind: string; width: number; bays: number; bayLength: number; doors: string; dormers: boolean; chimney: boolean; walls: string; wear: number; text: string };
/** Where the dormers of a curved hut stand: from the floor up, out from its middle, over the sheets of radius `rc`. */
function dormerSizes(t: CurvedHut) {
  const k = detailScale(), R = t.width / 2, h1 = 0.26 * R, h2 = 0.62 * R, rc = R + thick(0.7, 0.4) + 0.12, at = (h: number) => Math.sqrt(rc * rc - h * h), face = at(h1) + 1.2 * k, e = thick(1.4, 1.1);
  return { h1, h2, at, face, e, eave: face + e + 2 * k };
}
export const curvedHut = plainKind<CurvedHut>({
  kind: 'curvedhut',
  title: 'Curved corrugated hut',
  hint: 'A half-round hut of corrugated sheet on a concrete floor, in as many lengths as you like, its ends of brick or boards with a door between two windows. The curved lengths print standing on their ends; the end walls print flat.',
  defaults: { kind: 'curvedhut', width: 112, bays: 3, bayLength: 56, doors: 'single', dormers: true, chimney: true, walls: 'brick', wear: 0, text: 'HUT 4' },
  limits: { width: [70, 170], bays: [1, 10], bayLength: [40, 130], wear: WEAR_LIMITS },
  counts: ['bays'],
  fields: [['width', 'Width'], ['bays', 'Lengths'], ['bayLength', 'A length'], ['doors', 'Doors in the front', [['single', 'One door'], ['double', 'Double doors']]], ['dormers', 'Windows in the sides'], ['chimney', 'A stove pipe'], ['walls', 'End walls', WALL_TEXTURES], ['wear', 'Wear'], ['text', 'Lettering over the door']],
  check: (t) => { checkText(t.text, 'The lettering'); },
  footprint: (t) => { const k = detailScale(), o = Math.max(4.6 * k, t.dormers ? dormerSizes(t).eave - t.width / 2 : 0); return [-o, -12 * k, t.width + o, t.bays * t.bayLength + 4 * k]; },
  parts(t) {
    const k = detailScale(), W = t.width, R = W / 2, L = t.bays * t.bayLength, s = thick(2.4), f = thick(4), lap = thick(0.7, 0.4), wave = thick(0.8, 0.4), list: PlainPart[] = [], cuts = halves(0, W), away = (c: number) => (cuts.length > 1 ? (c ? 8 : -8) : 0);
    const lengths = Array.from({ length: t.bays }, (_, i): Vec2 => [i * t.bayLength, (i + 1) * t.bayLength]), rOut = R + lap;
    for (const [i, [a, b]] of lengths.entries()) for (const [c, [xa, xb]] of cuts.entries())
      list.push({
        id: 'floor-' + (i + 1) + half(cuts, c).id, name: 'Floor ' + (i + 1) + half(cuts, c).name, role: 'buildingBase', pose: 'up', apart: [away(c), i * 12, -14],
        make: (T) => {
          // A kerb each side that the sheets stand in, ribbed like the shuttering it was cast in; a step at the door.
          const o = 4.4 * k, y0 = i ? a + GAP : -3 * k, y1 = i < t.bays - 1 ? b - GAP : b + 3 * k, kerb = [[-o, -0.3], [W + 0.3, W + o]].map(([p, q]) => T.sweep([[p + (p < 0 ? 0.8 * k : 0), f + 3.4 * k], [p, f + 2.6 * k], [p, f - 0.1], [q, f - 0.1], [q, f + 2.6 * k], [q - (p < 0 ? 0 : 0.8 * k), f + 3.4 * k]], X, Z, O, Y, y0, y1));
          const step = i ? [] : [T.box(R - 13 * k, -11 * k, 0, R + 13 * k, y0 + 0.1, f * 0.55), T.box(R - 11 * k, -7 * k, 0, R + 11 * k, y0 + 0.1, f)], mid = (a + b) / 2;
          const joints = [T.box(3, mid - 0.25, f - 0.4, W - 3, mid + 0.25, f + 1), T.box(R - 0.25, y0 - 20 * k, f - 0.4, R + 0.25, y1 + 1, f + 1)];
          return T.own(T.minus(T.union(T.box(-o, y0, 0, W + o, y1, f), ...kerb, ...step), ...joints).intersect(T.box(c ? xa + GAP : -99, -99, -1, c < cuts.length - 1 ? xb - GAP : W + 99, L + 99, 99)));
        },
      });
    // Outside of the sheets over the length of one: waves with sides at 45 degrees, so that it prints standing.
    const sheet = (len: number, inner: number, outer: number): Ring => {
      const n = Math.max(3, Math.round(len / (4.4 * k))), p = len / n, w = Math.min(wave, p * 0.24), pts: Vec2[] = [];
      for (let j = 0; j < n; j++) { const y = j * p, g = p * 0.28; pts.push([outer, y + (j ? 0.5 * g : 0)], [outer, y + p * 0.5 - 0.5 * g], [outer - w, y + p * 0.5 - 0.5 * g + w], [outer - w, y + p - 0.5 * g - w], ...(j < n - 1 ? [[outer, y + p - 0.5 * g] as Vec2] : [[outer - w, len] as Vec2])); }
      return [[inner, 0], ...pts, [inner, len]];
    };
    const flueAt = t.bayLength * 0.5, fr = thick(2.2, 1.4);
    for (const [i, [a, b]] of lengths.entries()) for (const [c, [xa, xb]] of cuts.entries())
      list.push({
        id: 'sheet-' + (i + 1) + half(cuts, c).id, name: 'Curved sheets ' + (i + 1) + half(cuts, c).name, role: 'roof', pose: REAR, apart: [away(c), i * 12, 14],
        make: (T) => {
          // Turned about the middle of the hut; the sheet on top laps over the ones at the sides.
          const len = b - a - 2 * GAP, n = W > 130 ? 120 : 84, about = (ring: Ring, deg: number, from: number) => { const q = T.own(T.own(T.poly(ring).revolve(n, deg)).rotate([0, 0, from])); return T.own(q.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, R, b - GAP, f + GAP, 1])); };
          const shell = T.union(about(sheet(len, R - s, R), 180, 0), about(sheet(len, R - s * 0.6, rOut), 62, 59));
          const h = fr * 1.55, hole = t.chimney && !i ? [T.sweep([[R - h, a + flueAt], [R, a + flueAt - h], [R + h, a + flueAt], [R, a + flueAt + h]], X, Y, O, Z, f + R - s - 2, f + rOut + 2)] : [];
          const made = T.minus(shell, ...hole);
          return cuts.length > 1 ? T.own(made.intersect(T.box(c ? xa + GAP : -9, -9, -9, c < cuts.length - 1 ? xb - GAP : W + 9, L + 9, 999))) : made;
        },
      });
    const wall = thick(2.6), room = 0.25, r = R - s - room, back = 1.6 * k, disc: Ring = Array.from({ length: 73 }, (_, j): Vec2 => [R + r * Math.cos((j * Math.PI) / 72), f + GAP + r * Math.sin((j * Math.PI) / 72)]), double = t.doors === 'double', dw = Math.min(double ? 0.6 * R : 0.38 * R, (double ? 34 : 19) * k), dh = 0.66 * R, foot = f + GAP;
    const ww = 0.26 * R, light = (at: number): Hole => ({ u: at, v: f + 0.26 * R, wide: ww, high: 0.32 * R, cols: Math.max(2, Math.round(ww / (6 * k))), rows: 3 });
    for (const [side, pose] of [SIDES[0], SIDES[2]]) for (const [c, cut] of cuts.entries())
      list.push({
        id: side + half(cuts, c).id, name: (side === 'front' ? 'Front end' : 'Back end') + half(cuts, c).name, role: 'wall', pose, apart: [away(c), side === 'front' ? -20 : t.bays * 12 + 14, 0],
        make: (T) => {
          const face = { ...boxFaces('hut', 0, back, W, L - back, [foot, f + r])[side === 'front' ? 0 : 2] }, F = onFace(T, face), holes: Hole[] = side === 'front' ? [{ u: R - dw / 2, v: foot, wide: dw, high: dh, cols: 1, rows: 1, door: 'boarded', leaves: double ? 2 : 1 }, light(R - 0.37 * R - ww), light(R + 0.37 * R)] : [light(R - 0.5 * R), light(R + 0.5 * R - ww)];
          // A round air vent under the ridge.
          const vent: Vec2 = [R, f + 0.86 * R], slats = side === 'back' ? [0, 1, 2].map((j) => F.box(vent[0] - 3.4 * k, vent[1] - 2.6 * k + j * 2 * k, vent[0] + 3.4 * k, vent[1] - 1.6 * k + j * 2 * k, -0.7, 1)) : [], keep: [number, number, number, number][] = side === 'back' ? [[vent[0] - 4.4 * k, vent[1] - 3.6 * k, vent[0] + 4.4 * k, vent[1] + 3.6 * k]] : [];
          const lo = side === 'front' ? cut : ([W - cut[1], W - cut[0]] as Vec2), round = (q: Manifold) => T.own(q.intersect(F.sweep(disc, -99, 99))), within = (q: Manifold) => round(cuts.length > 1 ? T.own(q.intersect(F.box(lo[0] < 1 ? -9 : lo[0] + GAP, -9, lo[1] > W - 1 ? W + 9 : lo[1] - GAP, 999, -99, 99))) : q);
          return furnished(T, F, { ...face, keep }, T.minus(F.sweep(disc, -wall, 0), ...slats), wall, holes, t.walls, t.wear, within);
        },
      });
    if (checkText(t.text)) list.push({ id: 'sign', name: 'Sign over the door', role: 'door', pose: FRONT, apart: [0, -34, 6], make: (T) => { const e = thick(1.4, 1.2), z0 = f + dh + 3.2 * k, z1 = Math.min(z0 + 11 * k, f + 0.88 * R), wide = Math.min(2 * Math.sqrt(r * r - (z1 - f) ** 2) - 1, 60 * k); return board(T, [R - wide / 2, z0, R + wide / 2, z1], back - e - GAP - 0.7 * k * 0.9, e, checkText(t.text), true); } });
    if (t.dormers) {
      // A box with a window of its own on each side of a length, cut to the curve.
      const { h1, h2, at, face, e, eave } = dormerSizes(t), wide = Math.min(24 * k, t.bayLength * 0.55);
      for (const i of lengths.keys()) for (const q of [-1, 1]) {
        if (t.bays > 2 && i % 2 && t.bayLength < 70 * k) continue;
        const y = (i + 0.5) * t.bayLength, side = q < 0 ? 'left' : 'right', id = '-' + side + '-' + (i + 1), name = ', ' + side + ' ' + (i + 1), map = (x: number) => R + q * x;
        list.push({
          id: 'dormer' + id, name: 'Dormer' + name, role: 'roof', pose: FRONT, apart: [q * 18, i * 12, 14],
          make: (T) => {
            const hb = h2 + 3.2 * k, arc = Array.from({ length: 13 }, (_, j): Vec2 => { const h = hb - ((hb - h1) * j) / 12; return [map(at(h)), f + h]; }), roofT = 1.8 * k;
            return T.sweep([...arc, [map(face), f + h1], [map(face), f + h2 - roofT], [map(eave), f + h2 - roofT - 0.6 * k], [map(eave), f + h2 - 0.2 * k]], X, Z, O, Y, y - wide / 2, y + wide / 2);
          },
        });
        list.push({
          id: 'dormerwindow' + id, name: 'Dormer window' + name, role: 'frame', pose: q < 0 ? LEFT : RIGHT, apart: [q * 30, i * 12, 14],
          make: (T) => {
            const F = onFace(T, { a: [map(face + GAP), 0], dir: [0, q], inward: [-q, 0] }), u0 = q > 0 ? y - wide / 2 : -y - wide / 2, z0 = f + h1 + 0.2, z1 = f + h2 - 1.8 * k - 0.6 * k - 0.15, bar = thick(1, 0.8), edge = thick(1.8, 1.2), n = 3, p = (wide - 2 * edge + bar) / n, mid = z0 + (z1 - z0) * 0.55, panes: Manifold[] = [];
            for (let j = 0; j < n; j++) for (const [v0, v1] of [[z0 + edge, mid - bar / 2], [mid + bar / 2, z1 - edge]]) panes.push(F.box(u0 + edge + j * p, v0, u0 + edge + (j + 1) * p - bar, v1, -1, 9));
            return T.union(T.minus(F.box(u0, z0, u0 + wide, z1, 0, e), ...panes), F.box(u0 + 0.6 * k, z0, u0 + wide - 0.6 * k, z0 + 1.2 * k, e - 0.1, e + 1 * k));
          },
        });
      }
    }
    if (t.chimney)
      list.push({
        id: 'flue', name: 'Stove pipe', role: 'door', pose: 'up', apart: [0, 0, 34],
        make: (T) => { const c: Vec2 = [R, flueAt], z = f + rOut + 0.1, m = thick(1.6, 1), hat = 1.9 * k; return T.union(drum(T, c, fr, fr, z - s - 0.8 * k, z + 21 * k, 32), drum(T, c, fr, fr + m, z - 0.05, z + m, 32), drum(T, c, fr + m, fr + 0.1, z + m - 0.01, z + 2.4 * m, 32), drum(T, c, fr, fr + hat, z + 21 * k - 0.05, z + 21 * k + hat, 32), drum(T, c, fr + hat, 0.4, z + 21 * k + hat - 0.01, z + 21 * k + hat + 3 * k, 32)); },
      });
    return list;
  },
  about: (t, fmt) => 'A half-round hut ' + fmt(t.width) + ' mm wide, ' + fmt(t.width / 2 + thick(4)) + ' mm high and ' + fmt(t.bays * t.bayLength) + ' mm long.',
  printing: 'The curved sheets and the stove pipe print standing, the rest flat; no supports.',
  steps: (t) => [
    'Glue the floors end to end.', ...(halves(0, t.width).length > 1 ? ['Join the halves of the curved sheets along the ridge first.'] : []), 'Stand the curved sheets between the kerbs, the one with the hole for the stove pipe at the front.', 'Glue the ends inside the curve, a little back from its edge.',
    ...(t.dormers ? ['Glue the windows on the dormers, then the dormers on the sides.'] : []), ...(t.chimney ? ['Push the stove pipe into its hole.'] : []), ...(t.text ? ['Glue the sign over the door.'] : []),
  ],
});

type BrickHut = { kind: string; bays: number; bayWidth: number; depth: number; height: number; pitch: number; doors: string; chimney: boolean; walls: string; roof: string; wear: number; text: string };
export const brickHut = plainKind<BrickHut>({
  kind: 'brickhut',
  title: 'Brick airfield hut',
  hint: 'A long low hut of brick, in as many bays as you like: a pier between every two, a metal window in each, a shallow roof of sheets with gutters and a stove chimney astride the ridge. The walls and roof print flat, a long hut in pieces cut at the piers.',
  defaults: { kind: 'brickhut', bays: 5, bayWidth: 38, depth: 84, height: 46, pitch: 20, doors: 'front', chimney: true, walls: 'brick', roof: 'metal', wear: 0, text: '' },
  limits: { bays: [2, 16], bayWidth: [30, 60], depth: [56, 135], height: [38, 70], pitch: [10, 35], wear: WEAR_LIMITS },
  counts: ['bays'],
  fields: [['bays', 'Bays'], ['bayWidth', 'Width of a bay'], ['depth', 'Depth'], ['height', 'Height of the walls'], ['pitch', 'Slope of the roof (°)'], ['doors', 'Doors', [['front', 'In the front'], ['ends', 'In both ends'], ['all', 'In the front and both ends']]], ['chimney', 'A stove chimney'], ['walls', 'Walls', WALL_TEXTURES], ['roof', 'Roof', ROOF_TEXTURES], ['wear', 'Wear'], ['text', 'Lettering over the door']],
  check: (t) => { checkText(t.text, 'The lettering'); },
  footprint: (t) => { const k = detailScale(); return [-6 * k, -9 * k, t.bays * t.bayWidth + 6 * k, t.depth + 9 * k]; },
  parts(t) {
    const k = detailScale(), p = t.bayWidth, W = t.bays * p, D = t.depth, s = thick(2.4), f = thick(3.4), proud = 1.3 * k, pier = 5.4 * k, slope = Math.tan((t.pitch * Math.PI) / 180), z0 = f + GAP, z1 = f + t.height, lip = thick(2, 1.2), edge = 5 * k, r = thick(2.2), eave = 4 * k, verge = 3 * k, say = checkText(t.text), list: PlainPart[] = [];
    const lines = Array.from({ length: t.bays - 1 }, (_, i) => (i + 1) * p), cuts = atPiers(W, lines), faces = boxFaces('brickhut', 0, 0, W, D, [z0, z1]), under = (y: number) => z1 + slope * Math.min(y, D - y) + GAP;
    const inFront = t.doors !== 'ends', inEnds = t.doors !== 'front', doorBay = Math.floor(t.bays / 2), dw = Math.min(17 * k, p - pier - 6 * k), dh = Math.min(t.height - 6 * k, 40 * k), doorway = (u: number): Hole => ({ u: u - dw / 2, v: z0, wide: dw, high: dh, cols: 1, rows: 1, door: 'boarded' });
    const high = Math.min(t.height - 20 * k, 25 * k), light = (u: number, w: number): Hole => ({ u: u - w / 2, v: z1 - 6 * k - high, wide: w, high, cols: Math.max(2, Math.round(w / (6.4 * k))), rows: 3 }), ww = Math.min(p - pier - 6 * k, 25 * k);
    for (const q of pieces(-edge, -edge, W + edge, D + edge, 0.5))
      list.push({
        id: 'base' + (q.many ? '-' + (q.n + 1) : ''), name: 'Base' + (q.many ? ' ' + (q.n + 1) : ''), role: 'buildingBase', pose: 'up', apart: [q.i * 8, 0, -12],
        make: (T) => { const a = s + 0.2, b = a + 2 * k, step = inFront ? [T.box((doorBay + 0.5) * p - 11 * k, -edge - 3 * k, 0, (doorBay + 0.5) * p + 11 * k, 0, f * 0.6)] : [], joints = lines.map((x) => T.box(x - 0.25, -99, f - 0.4, x + 0.25, -proud - 0.4, f + 1)); return inPiece(T, T.union(T.minus(T.box(-edge, -edge, 0, W + edge, D + edge, f), ...joints), T.minus(T.box(a, a, f - 0.1, W - a, D - a, f + lip), T.box(b, b, 0, W - b, D - b, 99)), ...step), q.box); },
      });
    // The piers of a wall: dressed as one face in front of the wall, so that their courses run on, then cut to the piers.
    const piersOf = (T: Tools, F: OnFace, face: Face, L: number, at: readonly number[], top: number) => {
      // Rooted below the deepest joint of the wall.
      const m = s * 0.7, out: Face = { ...face, id: face.id + '-pier', a: [face.a[0] - face.inward[0] * proud, face.a[1] - face.inward[1] * proud], z: [z0, top] }, plate = F.rise([[-proud + GAP, proud], [GAP + m, -m], [L - GAP - m, -m], [L + proud - GAP, proud]], z0, top);
      const cap = F.sweep([[-9, top], [-9, top + 9], [L + 9, top + 9], [L + 9, top]], -9, 9), dressed = T.minus(dressWalls(T, plate, t.walls, { thick: proud + s, wear: t.wear }, [out]), cap);
      const where = at.map((u) => F.sweep([[u < 1 ? -9 : u - pier / 2, z0 - 1], [u > L - 1 ? L + 9 : u + pier / 2, z0 - 1], [u > L - 1 ? L + 9 : u + pier / 2, top], [u < 1 ? -9 : u - pier / 2, top]], -s, proud + 1));
      const ends = [0, L].flatMap((u) => (at.includes(u) ? [F.box(u ? L - pier * 0.75 : -9, z0 - 1, u ? L + 9 : pier * 0.75, top, -s, proud + 1)] : []));
      // Each has a sloped top.
      const wedge = T.sweep([[proud + 0.01, top - 1.8 * proud], [proud + 9, top - 1.8 * proud], [proud + 9, top + 1], [-0.05, top + 1], [-0.05, top]], [-face.inward[0], -face.inward[1], 0], Z, [face.a[0], face.a[1], 0], [face.dir[0], face.dir[1], 0], -20, L + 20);
      return T.minus(T.own(dressed.intersect(T.union(...where.filter((_, i) => at[i] > 1 && at[i] < L - 1), ...ends))), wedge);
    };
    const top = z1 - 5 * k, all = [0, ...lines, W];
    for (const side of [0, 2]) cuts.forEach((cut, c) => {
      const h = half(cuts, c), face = faces[side], front = side === 0;
      list.push({
        id: SIDES[side][0] + h.id, name: (front ? 'Front' : 'Back') + ' wall' + h.name, role: 'wall', pose: SIDES[side][1], apart: [(c - (cuts.length - 1) / 2) * 10, front ? -18 : 18, 0],
        make: (T) => {
          const F = onFace(T, face), mid = (i: number) => (i + 0.5) * p, holes = Array.from({ length: t.bays }, (_, i) => (front && inFront && i === doorBay ? doorway(mid(i)) : light(mid(i), ww))).filter((q) => q.u + q.wide > cut[0] && q.u < cut[1]), a = cut[0] < 1 ? -9 : cut[0] + GAP, b = cut[1] > W - 1 ? W + 9 : cut[1] - GAP;
          const wall = furnished(T, F, { ...face, keep: [...all.map((u): [number, number, number, number] => { const e = pier * (u < 1 || u > W - 1 ? 0.75 : 0.5) - 0.6; return [u - e, z0, u + e, top]; }), [W - 5.1 * k, z0, W + 1, z1]] }, F.rise(mitred(cut, W, s), z0, z1), s, holes, t.walls, t.wear);
          // A rainwater pipe down the last pier of the wall, from the gutter.
          const pipe = F.box(W - 4.1 * k, z0 + 2 * k, W - 1.7 * k, z1 - 1 * k - slope * (proud + 1.3 * k), -0.6, proud + 1.3 * k), clips = [0.25, 0.7].map((q) => F.box(W - 4.5 * k, z0 + t.height * q, W - 1.3 * k, z0 + t.height * q + 1.4 * k, -0.6, proud + 0.7 * k));
          return dusted(T.own, T.wasm, T.own(T.union(wall, piersOf(T, F, face, W, all, top), ...(cut[1] > W - 1 ? [painted(T.own, T.union(pipe, ...clips), 'trim')] : [])).intersect(F.box(a, -9, b, 999, -99, 99))));
        },
      });
    });
    const apex = z1 + (slope * D) / 2 - 0.05;
    for (const side of [1, 3])
      list.push({
        id: SIDES[side][0], name: (side === 1 ? 'Right' : 'Left') + ' gable', role: 'wall', pose: SIDES[side][1], apart: [side === 1 ? 20 + cuts.length * 5 : -20 - cuts.length * 5, 0, 0],
        make: (T) => {
          const face: Face = { ...faces[side], z: [z0, apex] }, F = onFace(T, face), n = D > 100 * k ? 3 : 2, holes: Hole[] = inEnds ? [doorway(D / 2), ...(D > 76 * k ? [light(D * 0.19, Math.min(ww, D * 0.38 - dw / 2 - 8 * k)), light(D * 0.81, Math.min(ww, D * 0.38 - dw / 2 - 8 * k))] : [])] : Array.from({ length: n }, (_, i) => light(((i + 0.5) * D) / n, Math.min(ww, D / n - 12 * k)));
          const outline: Ring = [[-9, z0 - 1], [D + 9, z0 - 1], [D + 9, z1], [D, z1 - 0], [D / 2, apex], [0, z1], [-9, z1]], body = T.own(F.rise(mitred([0, D], D, s), z0, apex).intersect(F.sweep(outline, -99, 99)));
          // A louvred vent up in the gable.
          const v = z1 + (slope * D) / 2 - 8.5 * k, room = slope * D * 0.5 > 13 * k, vent = room ? trim(T, F.box(D / 2 - 5 * k, v - 4 * k, D / 2 + 5 * k, v + 2 * k, -0.3, 0.7 * k)) : null, slats = room ? [0, 1, 2].map((j) => F.box(D / 2 - 4 * k, v - 3 * k + j * 1.7 * k, D / 2 + 4 * k, v - 2.1 * k + j * 1.7 * k, -0.4, 9)) : [];
          const keep: [number, number, number, number][] = [[-1, z0, pier * 0.75 - 0.6, top], [D - pier * 0.75 + 0.6, z0, D + 1, top], ...(room ? [[D / 2 - 5 * k, v - 4 * k, D / 2 + 5 * k, v + 2 * k] as [number, number, number, number]] : [])];
          return dusted(T.own, T.wasm, T.minus(T.union(furnished(T, F, { ...face, keep }, body, s, holes, t.walls, t.wear), piersOf(T, F, faces[side], D, [0, D], top), ...(vent ? [vent] : [])), ...slats));
        },
      });
    // Where the walls are cut a partition stands inside, to carry the roof.
    cuts.slice(1).forEach(([x], i) => list.push({
      id: 'partition-' + (i + 1), name: 'Partition ' + (i + 1), role: 'divider', pose: LEFT, apart: [(i + 1 - cuts.length / 2) * 10, 0, 10],
      make: (T) => { const e = thick(2), a = s + 0.4 + 2 * k, b = D - a, d = 9 * k; return T.minus(T.sweep([[a, z0], [b, z0], [b, under(b) - 0.12], [D / 2, under(D / 2) - 0.12], [a, under(a) - 0.12]], Y, Z, O, X, x - e / 2, x + e / 2), T.box(x - 9, D / 2 - d, 0, x + 9, D / 2 + d, z0 + Math.min(38 * k, t.height - 6 * k))); },
    }));
    // The roof: a slope to each side, a gutter along its foot and a capping along the ridge.
    const cos = 1 / Math.hypot(1, slope), sin = slope * cos, stackAt = Math.min(W - 14 * k, W * 0.3), stackW = 11 * k, stackD = 13 * k, long = (D / 2 + eave) / cos;
    for (const back of [false, true]) {
      const parts = halves(-verge, W + verge, back ? 0.47 : 0.53), side = back ? 'back' : 'front';
      parts.forEach(([a, b], c) => {
        const h = half(parts, c), dir = back ? -1 : 1, upSlope: Vec3 = [0, dir * cos, sin], out: Vec3 = [0, -dir * sin, cos], o: Vec3 = [0, back ? D + eave : -eave, z1 + GAP - eave * slope];
        list.push({
          id: 'roof-' + side + h.id, name: 'Roof, ' + side + h.name, role: 'roof', pose: out, apart: [(c - (parts.length - 1) / 2) * 10, back ? 12 : -12, 26],
          make: (T) => {
            const x0 = c ? a + GAP : a, x1 = c < parts.length - 1 ? b - GAP : b, at = (r0: number, r1: number, from: number, to: number) => T.sweep([[r0, from], [r1, from], [r1, to], [r0, to]], upSlope, out, o, X, x0, x1), top0: Vec3 = [0, o[1] + out[1] * r, o[2] + out[2] * r];
            const sheets = dressRoof(T, at(0, long + 9 * k, 0, r), t.roof, { thick: r, wear: t.wear }, { dir: [0, dir], t: slope, eave: [a, top0[1]], topAt: (_x, y) => top0[2] + slope * dir * (y - top0[1]) });
            const g = 3.4 * k, lipW = thick(0.9, 0.8), trough = T.minus(at(-g, 0.2, 0, r + 0.5 * k), at(-g + lipW, -0.6 * k, Math.min(r * 0.45, r - 0.6), r + 9)), cap = at(long - 4 * k, long + 9 * k, r * 0.3, r + Math.max(0.6, 0.9 * k));
            const stack = t.chimney ? [T.box(stackAt - stackW / 2 - 0.2, D / 2 - stackD / 2 - 0.2, 0, stackAt + stackW / 2 + 0.2, D / 2 + stackD / 2 + 0.2, 999)] : [], ridge = T.minus(cap, ...stack);
            const mid = D / 2, keep = back ? T.box(-99, mid + GAP, -9, W + 99, D + 99, 999) : T.box(-99, -99, -9, W + 99, mid - GAP, 999);
            return dusted(T.own, T.wasm, T.own(T.union(sheets, trim(T, trough, ridge)).intersect(keep)));
          },
        });
      });
    }
    const crest = z1 + GAP + (slope * D) / 2 + r / cos;
    if (t.chimney) {
      list.push({
        id: 'chimney', name: 'Chimney stack', role: 'wall', pose: 'down', apart: [0, 0, 44],
        make: (T) => {
          // Upside down it stands on its flat top; its foot is cut to both slopes.
          const x0 = stackAt - stackW / 2, x1 = x0 + stackW, y0 = D / 2 - stackD / 2, y1 = y0 + stackD, zt = crest + 15 * k, low = crest - slope * stackD, e = 1.2 * k, corbel = T.box(x0 - e, y0 - e, zt - 3.4 * k, x1 + e, y1 + e, zt);
          const flare = T.own(T.wasm.Manifold.hull([T.box(x0, y0, zt - 3.4 * k - e, x1, y1, zt - 3.4 * k - e + 0.05), T.box(x0 - e, y0 - e, zt - 3.4 * k, x1 + e, y1 + e, zt - 3.4 * k + 0.05)]));
          const saddle = T.sweep([[y0 - 9, crest - slope * (stackD / 2 + 9) + 0.12], [D / 2, crest + 0.12], [y1 + 9, crest - slope * (stackD / 2 + 9) + 0.12], [y1 + 9, low - 99], [y0 - 9, low - 99]], Y, Z, O, X, x0 - 9, x1 + 9);
          const shaft = dressWalls(T, T.box(x0, y0, low, x1, y1, zt - 1 * k), t.walls, { thick: 3 * k, wear: 0 }, boxFaces('stack', x0, y0, x1, y1, [crest - (slope * stackD) / 2, zt - 3.4 * k - e]));
          return dusted(T.own, T.wasm, T.minus(T.union(shaft, trim(T, corbel, flare)), saddle, drum(T, [stackAt, D / 2], thick(2.3, 1.5), thick(2.3, 1.5), 0, zt + 1, 32)));
        },
      });
      list.push({ id: 'pot', name: 'Stove pipe', role: 'door', pose: 'up', apart: [0, 0, 60], make: (T) => { const c: Vec2 = [stackAt, D / 2], zt = crest + 15 * k, a = thick(2.3, 1.5) - 0.15, hat = 1.8 * k; return T.union(drum(T, c, a, a, zt - 7 * k, zt + 9 * k, 32), drum(T, c, a, a + hat, zt + 9 * k - 0.05, zt + 9 * k + hat, 32), drum(T, c, a + hat, 0.4, zt + 9 * k + hat - 0.01, zt + 9 * k + hat + 2.8 * k, 32)); } });
    }
    // Over the door in the front, or over the one in the right end.
    if (say) list.push({
      id: 'sign', name: 'Sign over the door', role: 'door', pose: inFront ? FRONT : RIGHT, apart: inFront ? [0, -32, 6] : [34 + cuts.length * 5, 0, 6],
      make: (T) => {
        const e = thick(1.4, 1.2), y = -e - 0.7 * k;
        if (inFront) { const x = (doorBay + 0.5) * p, wide = Math.min(p - pier - 1 * k, 60 * k), v0 = z0 + dh + 0.3 * k; return board(T, [x - wide / 2, v0, x + wide / 2, Math.min(v0 + 6.4 * k, z1 - 0.3 * k)], y, e, say, true); }
        const wide = Math.min(D * 0.5, 60 * k), v0 = z0 + dh + 3.2 * k, vent = slope * D * 0.5 > 13 * k ? z1 + (slope * D) / 2 - 12.9 * k : Infinity;
        return T.own(board(T, [(D - wide) / 2, v0, (D + wide) / 2, Math.min(v0 + 9 * k, vent, z1 + (slope * (D - wide)) / 2 - 0.5 * k)], y - W, e, say, true).rotate([0, 0, 90]));
      },
    });
    return list;
  },
  about: (t, fmt) => 'A brick hut of ' + t.bays + ' bays, ' + fmt(t.bays * t.bayWidth) + ' × ' + fmt(t.depth) + ' mm, its walls ' + fmt(t.height) + ' mm high.',
  printing: 'The walls and the roof print flat, the chimney stack upside down and its pipe standing; no supports.',
  steps: (t) => [
    'Glue the bases side by side if there is more than one.', 'Glue the walls round the ridge on the base; their corners are mitred.', ...(t.bays * t.bayWidth > 185 ? ['Stand a partition inside where the front and back walls are cut.'] : []), 'Glue both slopes of the roof on, meeting at the ridge.',
    ...(t.chimney ? ['Set the chimney stack astride the ridge, where the capping is left out, and push the pipe into it.'] : []), ...(t.text ? ['Glue the sign on.'] : []),
  ],
});

type GroundPlates = { kind: string; width: number; length: number; slab: number; thick: number; text: string; size: number; paint: string; marks: string; tufts: boolean; wear: number };
/** Letters as they are painted on a runway: heavy strokes with square ends. */
function figures(T: Tools, text: string, size: number) {
  const { lines, stroke } = textStrokes(text, size), r = stroke / 2, w = stroke * 1.25, bits: Ring[] = [];
  for (const line of lines) line.forEach((p, i) => {
    if (i && i < line.length - 1) bits.push(ngon(p, w / 2 / Math.cos(Math.PI / 8), 8, Math.PI / 8));
    if (!i) return;
    const q = line[i - 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, d: Vec2 = [(p[0] - q[0]) / l, (p[1] - q[1]) / l], a = i === 1 ? r : 0, b = i === line.length - 1 ? r : 0;
    bits.push(barRing([q[0] - d[0] * a, q[1] - d[1] * a], [p[0] + d[0] * b, p[1] + d[1] * b], w));
  });
  return T.own(T.wasm.CrossSection.union(bits.map((b) => T.poly(b))));
}
/** The slabs along a side: as near to the size asked for as makes a whole number, and the plates they are printed in. */
function slabsOf(L: number, slab: number) {
  const n = Math.max(1, Math.round(L / slab)), size = L / n, per = Math.max(1, Math.floor((186 + 1e-6) / size)), plates = Math.ceil(n / per);
  return { n, size, cuts: Array.from({ length: plates }, (_, i): Vec2 => [Math.round((i * n) / plates) * size, Math.round(((i + 1) * n) / plates) * size]) };
}
export const groundPlates = plainKind<GroundPlates>({
  kind: 'groundplates',
  title: 'Runway concrete',
  hint: 'Concrete of an old runway to lay under and beside the track: slabs with worn joints, cracks and broken corners, and a painted runway number across them. It is cut along its joints into plates that lie edge to edge. The paint is raised or sunk a little, so that you can colour it without masking.',
  defaults: { kind: 'groundplates', width: 240, length: 320, slab: 60, thick: 3, text: '27', size: 130, paint: 'raised', marks: 'all', tufts: true, wear: 40 },
  limits: { width: [60, 900], length: [60, 1200], slab: [30, 130], thick: [2, 8], size: [15, 300], wear: WEAR_LIMITS },
  fields: [['width', 'Width'], ['length', 'Length'], ['slab', 'Size of a slab'], ['thick', 'Thickness'], ['text', 'Runway number'], ['size', 'Height of the number, at most'], ['marks', 'Other paint', [['all', 'Stripes and a centre line'], ['stripes', 'Stripes'], ['line', 'A centre line'], ['none', 'None']]], ['paint', 'The paint is', [['raised', 'Raised'], ['sunk', 'Sunk']]], ['tufts', 'Grass in the joints'], ['wear', 'Wear']],
  check: (t) => { checkText(t.text, 'The number'); if (Math.ceil(t.width / 100) * Math.ceil(t.length / 100) > 60) throw Error('Runway concrete: too large for one kit; make it in two.'); },
  footprint: (t) => [0, 0, t.width, t.length],
  parts(t) {
    const k = detailScale(), W = t.width, L = t.length, h = t.thick, xs = slabsOf(W, t.slab), ys = slabsOf(L, t.slab), say = checkText(t.text), deep = Math.min(0.6, h * 0.3), joint = Math.max(0.6, 1 * k), w = t.wear / 100, list: PlainPart[] = [];
    // Drawn over all of it at once, so that everything runs on from plate to plate.
    const flat = (T: Tools, rings: Ring[]) => T.own(new T.wasm.CrossSection(rings.map((r) => (r.reduce((v, [x, y], i) => v + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0) < 0 ? [...r].reverse() : r)), 'NonZero'));
    const paint = (T: Tools): CrossSection | null => {
      const m = Math.min(10 * k, W * 0.06), stripes = t.marks === 'all' || t.marks === 'stripes', line = t.marks === 'all' || t.marks === 'line', bits: CrossSection[] = [], from = stripes ? m + L * 0.24 + m : m;
      if (stripes) { const n = Math.max(2, 2 * Math.round(W / (44 * k))), p = (W - 2 * m) / (n + 0.6); bits.push(flat(T, Array.from({ length: n }, (_, j) => { const x = m + j * p + (j >= n / 2 ? 0.6 * p : 0) + 0.18 * p; return rect(x, m, x + 0.64 * p, m + L * 0.24); }))); }
      let y = from;
      if (say) {
        // Tall figures, as painted on a runway: half as high again as they are drawn.
        const tall = 1.5, room = L - from - m, high = (size: number) => size * tall; let size = Math.min(t.size, room) / tall;
        const wide = textWidth(say, size); if (wide > W - 2 * m) size *= (W - 2 * m) / wide;
        if (size > 4) { bits.push(T.own(T.own(figures(T, say, size).scale([1, tall])).translate([(W - textWidth(say, size)) / 2, from]))); y = from + high(size) + 1.6 * m; }
      }
      if (line) { const lw = Math.max(1.6, 5 * k), dash = 34 * k; const rings: Ring[] = []; for (; y + dash * 0.4 < L; y += dash * 1.6) rings.push(rect((W - lw) / 2, y, (W + lw) / 2, Math.min(L + 1, y + dash))); if (rings.length) bits.push(flat(T, rings)); }
      if (!bits.length) return null;
      // Worn paint: bites out of it here and there.
      const gone: Ring[] = [];
      for (let n = 0, all = Math.round((W * L * w) / (190 * k * k)); n < all; n++) { const q = seeded(n * 6151 + 77), x = q() * W, z = q() * L, r = (0.9 + 2.2 * q() ** 2) * k; gone.push(ngon([x, z], r, 7, q() * 6).map(([a, b]): Vec2 => [a + (q() - 0.5) * r, b + (q() - 0.5) * r])); }
      const whole = T.own(T.wasm.CrossSection.union(bits));
      return gone.length ? T.own(whole.subtract(flat(T, gone))) : whole;
    };
    xs.cuts.forEach(([x0, x1], i) => ys.cuts.forEach(([y0, y1], j) => {
      const n = j * xs.cuts.length + i + 1;
      list.push({
        id: 'plate-' + n, name: 'Plate ' + n, role: 'buildingBase', pose: 'up', apart: [(i - (xs.cuts.length - 1) / 2) * 12, (j - (ys.cuts.length - 1) / 2) * 12, 0],
        make: (T) => {
          const at = [x0 + (i ? GAP : 0), y0 + (j ? GAP : 0), x1 - (i < xs.cuts.length - 1 ? GAP : 0), y1 - (j < ys.cuts.length - 1 ? GAP : 0)] as const, inside = T.poly(rect(...at)), near = ([x, y]: Vec2, m = 12 * k) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;
          const lines: Ring[] = [], cracks: Ring[] = [], clumps: Vec2[] = [];
          for (let c = 0; c <= xs.n; c++) lines.push(rect(c * xs.size - joint / 2, -1, c * xs.size + joint / 2, L + 1));
          for (let c = 0; c <= ys.n; c++) lines.push(rect(-1, c * ys.size - joint / 2, W + 1, c * ys.size + joint / 2));
          // Joints broken out along their edges, more of it the more it is worn; grass where they are.
          const along = (salt: number, count: number, size: number, far: number, put: (a: number, v: number) => Vec2) => {
            for (let c = 0; c <= count; c++) for (let v = 0, m = 0; v < far; v += 9 * k, m++) {
              const q = seeded(salt * 9973 + c * 7919 + m * 6151), p = put(c * size, v + q() * 9 * k), chip = q(), r = (0.8 + 1.9 * q()) * k;
              if (near(p) && chip < 0.62 * w) lines.push(ngon(p, Math.max(0.7, r), 7, q() * 6).map(([a, b]): Vec2 => [a + (q() - 0.5) * 0.7 * r, b + (q() - 0.5) * 0.7 * r]));
              if (near(p) && q() < 0.16) clumps.push(p);
            }
          };
          along(1, xs.n, xs.size, L, (a, v) => [a, v]);
          along(2, ys.n, ys.size, W, (a, v) => [v, a]);
          // A slab in so many is cracked, from one side to another, now and then with a branch; some have lost a corner.
          for (let c = 0; c < xs.n; c++) for (let r = 0; r < ys.n; r++) {
            const a = c * xs.size, b = r * ys.size, q = seeded(c * 5003 + r * 7577 + 19), wide = Math.max(0.5, 0.7 * k), mid: Vec2 = [a + xs.size * (0.3 + 0.4 * q()), b + ys.size * (0.3 + 0.4 * q())], lot = q();
            const crack = (from: Vec2, to: Vec2) => { const s = Math.max(3, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / (5 * k))); let p = from; for (let v = 1; v <= s; v++) { const off = v < s ? (q() - 0.5) * 4 * k : 0, e: Vec2 = [from[0] + ((to[0] - from[0]) * v) / s + off, from[1] + ((to[1] - from[1]) * v) / s - off]; cracks.push(band(p, e, wide), ngon(e, wide / 2, 8)); p = e; } };
            if (lot < 0.85 * w) { crack(mid, q() < 0.5 ? [a, b + ys.size * q()] : [a + xs.size * q(), b]); crack(mid, q() < 0.5 ? [a + xs.size, b + ys.size * q()] : [a + xs.size * q(), b + ys.size]); if (q() < 0.6 * w) crack(mid, [a + xs.size * q(), b + ys.size]); }
            if (chance(37, c, r) < 0.5 * w) { const s = (3 + 5 * q()) * k, x = q() < 0.5 ? 0 : 1, y = q() < 0.5 ? 0 : 1, sx = x ? -1 : 1, sy = y ? -1 : 1, p: Vec2 = [a + x * xs.size, b + y * ys.size]; cracks.push(band([p[0] + sx * s, p[1]], [p[0] + sx * s * 0.6, p[1] + sy * s * 0.5], wide), band([p[0] + sx * s * 0.6, p[1] + sy * s * 0.5], [p[0], p[1] + sy * s * 1.1], wide)); }
          }
          const cut = (rings: Ring[], down: number) => { const cs = T.own(flat(T, rings).intersect(T.own(inside.offset(1, 'Miter', 2)))); return cs.isEmpty() ? [] : [T.own(T.own(cs.extrude(down + 2)).translate([0, 0, h - down]))]; };
          const marks = paint(T), here = marks && T.own(marks.intersect(inside)), slab = T.box(at[0], at[1], 0, at[2], at[3], h), raised = t.paint === 'raised';
          let out = slab;
          if (here && !here.isEmpty()) { const coat = T.own(T.own(here.extrude(raised ? 0.45 : 2)).translate([0, 0, raised ? h - 0.05 : h - Math.min(0.4, deep)])); out = raised ? T.union(slab, trim(T, coat)) : T.minus(slab, trim(T, coat)); }
          out = T.minus(out, ...cut(lines, deep).map((s) => tagged(T.own, s, 'crack', 1, 'wall')), ...(cracks.length ? cut(cracks, deep * 0.8).map((s) => tagged(T.own, s, 'crack', 1, 'wall')) : []));
          if (!t.tufts) return dusted(T.own, T.wasm, out);
          const e = 2.2 * k, green = clumps.filter(([x, y]) => x > at[0] + e && x < at[2] - e && y > at[1] + e && y < at[3] - e).flatMap(([x, y], c) => [0, 1, 2, 3].map((j) => { const q = seeded(c * 977 + j * 41 + 5), r = Math.max(0.6, (0.7 + 0.4 * q()) * k); return T.own(T.wasm.Manifold.cylinder(deep + (1.4 + 1.8 * q()) * k, Math.max(r, 0.5), 0.42, 6).translate([x + (q() - 0.5) * 1.8 * k, y + (q() - 0.5) * 1.8 * k, h - deep - 0.05])); }));
          return dusted(T.own, T.wasm, green.length ? T.union(out, painted(T.own, T.union(...green), 'door')) : out);
        },
      });
    }));
    return list;
  },
  about: (t, fmt) => 'Runway concrete of ' + fmt(t.width) + ' × ' + fmt(t.length) + ' mm, ' + fmt(t.thick) + ' mm thick, in ' + slabsOf(t.width, t.slab).n + ' by ' + slabsOf(t.length, t.slab).n + ' slabs' + (t.text ? ', with the number ' + t.text.toUpperCase() : '') + '.',
  printing: 'Every plate prints flat, the paint up; no supports.',
  steps: () => ['Lay the plates edge to edge in the order of their numbers, from the front left; the cuts lie in the joints.', 'Paint the number and the stripes white, then wash the joints with thin dark paint.'],
});
