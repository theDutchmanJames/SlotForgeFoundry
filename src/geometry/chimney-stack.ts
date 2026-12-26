// A factory chimney: a round, square or eight-sided shaft that tapers, on a
// foot, with iron bands, a crown and a ladder. A kit of its own
// (industry-kinds.ts) and an add-on beside a building (extras.ts). It stands
// round `c`, its front to -y; every section prints standing.
import { painted } from './building-texture.ts';
import { checkText, fitHeight } from './lettering.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { O, X, Y, Z, thick } from './plain-shapes.ts';
import { chances } from './steelwork.ts';
import { LEAN, about, clean, dressed, hollow, hoop, ladderParts, ladderSize, lettersOn, lug, lugsAt, paintedZones, spigot, storeysOf, turned, wallOf, type Shape } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export interface StackSettings { shape: string; height: number; foot: number; mouth: number; plinth: string; plinthHeight: number; crown: string; bands: number; ladder: string; walls: string; paint: string; text: string; wear: number; /** The texture settings of the building it belongs to. */ texture?: object }
export const PLINTHS: [string, string][] = [['block', 'A square block'], ['panels', 'A square block with panels'], ['steps', 'Steps'], ['none', 'A plain slab']];
export const CROWNS: [string, string][] = [['corbel', 'Stepped out'], ['arcade', 'A row of arches'], ['flare', 'Flared'], ['plain', 'A plain rim'], ['broken', 'Broken off']];
export const STACK_PAINT: [string, string][] = [['none', 'None'], ['top', 'A band at the top'], ['stripes', 'Stripes at the top']];
/** At 1:32: from, to. */
export const STACK_LIMITS = { height: [70, 620], foot: [16, 110], mouth: [10, 100], plinthHeight: [16, 90], bands: [0, 14] } as const;

/** How high a crown is and how far it reaches out, in its own unit. */
const CROWN: Readonly<Record<string, Vec2>> = { corbel: [12.3, 5.3], arcade: [22, 4.2], flare: [19, 5.8], plain: [4, 1.3], broken: [0, 0] };
export function stackPlan(t: StackSettings) {
  const k = detailScale(), a0 = t.foot / 2, a1 = t.mouth / 2, H = t.height, block = t.plinth === 'block' || t.plinth === 'panels', u = Math.min(1.25 * k, a1 * 0.15), zp = block ? t.plinthHeight : t.plinth === 'steps' ? 9.6 * k : thick(3), half0 = a0 + (block ? 4 * k : t.plinth === 'steps' ? 5 * k : 3 * k);
  const at = (z: number) => a0 + ((a1 - a0) * (z - zp)) / (H - zp), [high, out] = CROWN[t.crown].map((v) => v * u), zc = H - high, sections = storeysOf(zp, H), joints = sections.slice(1).map(([z]) => z), lean = Math.atan((a0 - a1) / (H - zp));
  const cap = t.paint === 'none' ? 0 : Math.min(45 * k, (H - zp) * 0.28), zones: Vec2[] = t.paint === 'top' ? [[H - cap, H + 1]] : t.paint === 'stripes' ? [0, 2, 4].map((j): Vec2 => [H - (cap * (j + 1)) / 5, j ? H - (cap * j) / 5 : H + 1]) : [];
  const band = { high: 2.3 * k, out: 0.75 * k };
  // The letters one under the other, in the section where they come out largest.
  const letters = [...t.text], low = Math.min(zc, H - cap) - 4 * k;
  const spots = letters.length ? sections.map(([a, b], i) => {
    const z0 = a + (i ? band.high : 3 * k) + 3 * k, z1 = Math.min(b - 1.5 * k, low), r = at(z1), wide = r * (t.shape === 'round' ? 1.1 : t.shape === 'square' ? 1.5 : 0.7);
    const size = Math.min(26 * k, ((z1 - z0) / letters.length) * 0.8, ...letters.filter((q) => q !== ' ').map((q) => fitHeight(q, wide, 26 * k)));
    return { z0, z1, size };
  }) : [], spot = spots.reduce<(typeof spots)[number] | null>((m, q) => (!m || q.size > m.size + 0.2 ? q : m), null), cell = spot ? spot.size * 1.28 : 0, top = spot ? Math.min(spot.z1, (spot.z0 + spot.z1) / 2 + (cell * letters.length) / 2) : 0;
  const words: Vec2 | null = spot ? [top - cell * letters.length, top] : null;
  // Bands evenly up it: one on every joint, none across the letters or on the crown.
  const from = zp + 6 * k, to = Math.min(zc, t.crown === 'broken' ? H - 30 * k : zc) - 5 * k, even = Array.from({ length: t.bands }, (_, j) => from + ((j + 0.5) * (to - from)) / t.bands);
  for (const q of joints) if (even.length) { const near = even.reduce((m, z, i) => (Math.abs(z - q) < Math.abs(even[m] - q) ? i : m), 0); if (Math.abs(even[near] - q) < (to - from) / t.bands) even[near] = q; }
  const bands = even.filter((z, i) => (joints.includes(z) || !joints.some((q) => z - band.out * 2 < q && q < z + band.high + 0.3)) && (!words || z > words[1] + k || z + band.high < words[0] - k) && !even.slice(0, i).some((q) => Math.abs(q - z) < 2 * band.high));
  const L = ladderSize(t.ladder), off = 2.8 * k, zs = zp + 3 * k, zt = (t.crown === 'broken' ? H - 34 * k : zc - 1.5 * k), reach = Math.max(half0 + 1.3 * k, a1 + out, a0 + band.out + 2.4 * k);
  const right = t.ladder === 'none' ? reach : Math.max(reach, at(zs) + off + L.out + 0.6 * k);
  return { k, a0, a1, H, u, zp, half0, block, at, high, out, zc, sections, joints, lean, zones, band, bands, words, cell, size: spot?.size ?? 0, L, off, zs, zt, reach, right };
}
export type StackPlan = ReturnType<typeof stackPlan>;
/** What cannot be: throws, the reason starting with its name. */
export function checkStack(t: StackSettings, name = 'Factory chimney') {
  checkText(t.text, name + ', the lettering');
  const p = stackPlan(t), mm = (v: number) => String(Math.ceil(v * 10) / 10);
  if (t.mouth > t.foot + 1e-6) throw Error(name + ' is wider at the top than at the foot: make the foot wider, or the top narrower.');
  if (p.zc - p.zp < 30 * p.k) throw Error(name + ' is too low for its foot and its top: make it at least ' + mm(p.zp + p.high + 30 * p.k) + ' mm high.');
  if (Math.tan(p.lean) > 0.3) throw Error(name + ' narrows too fast: make it higher, or the foot narrower.');
  if (t.text && p.size < 3) throw Error(name + ' has no room for this lettering: take fewer letters, or a thicker chimney.');
}

/** Niches or panels round a shaft: the angle each faces and how far it is from the middle of its side. */
function round(shape: string, a: number, pitch: number): { angle: number; off: number; pitch: number }[] {
  if (shape === 'round') { const n = Math.max(6, Math.round((2 * Math.PI * a) / pitch)); return Array.from({ length: n }, (_, j) => ({ angle: (j * 360) / n, off: 0, pitch: (2 * Math.PI * a) / n })); }
  const sides = shape === 'square' ? 4 : 8, wide = 2 * a * Math.tan(Math.PI / sides) - pitch * 0.25, m = Math.max(1, Math.round(wide / pitch));
  return Array.from({ length: sides }, (_, s) => s).flatMap((s) => Array.from({ length: m }, (_, j) => ({ angle: (s * 360) / sides, off: ((j + 0.5) / m - 0.5) * wide, pitch: wide / m })));
}
/** A niche with a pointed head cut into a side, from r0 out. */
const niche = (T: Tools, c: Vec2, { angle, off }: { angle: number; off: number }, wide: number, z0: number, z1: number, r0: number, r1: number) => {
  const h = wide / 2, ring: Ring = [[off - h, z0], [off + h, z0], [off + h, z1 - 1.12 * h], [off, z1], [off - h, z1 - 1.12 * h]];
  return T.own(T.own(T.sweep(ring, X, Z, O, [0, -1, 0], r0, r1).rotate([0, 0, angle])).translate([c[0], c[1], 0]));
};

/** The crown round the top of the shaft, solid. */
function crown(T: Tools, t: StackSettings, p: StackPlan, c: Vec2): Manifold[] {
  const { u, at, zc, H } = p, shape = t.shape as Shape, line: Vec2[] = [[0, zc - 0.5], [at(zc - 0.5) - 0.02, zc - 0.5]];
  let z = zc, o = -0.02;
  const to = (more: number, up: number) => { const rise = more / LEAN; z += rise; o += more; line.push([at(z) + o, z]); z += up; line.push([at(z) + o, z]); };
  line.push([at(z) + o, z]);
  const solid = () => turned(T, c, shape, [...line, [0, line.at(-1)![1]]]);
  if (t.crown === 'corbel') {
    for (let j = 0; j < 3; j++) to(1.5 * u, 1.55 * u);
    const body = solid(), z1 = z;
    return [body, painted(T.own, turned(T, c, shape, [[0, z1 - 0.3], [at(z1) + o, z1 - 0.3], [at(z1) + o, z1], [at(z1) + o + 0.8 * u, z1 + 0.87 * u], [at(H) + o + 0.8 * u, H], [0, H]]), 'trim')];
  }
  if (t.crown === 'flare') {
    const body = painted(T.own, hoop(T, c, shape, at, zc + u, 1.5 * u, 0.9 * u), 'trim');
    line.push(...Array.from({ length: 10 }, (_, j): Vec2 => { const q = (j + 1) / 10, h = zc + 15 * u * q; return [at(h) + 5 * u * q ** 2.2, h]; }));
    z = zc + 15 * u; o = 5 * u;
    const cone = solid();
    return [body, cone, painted(T.own, turned(T, c, shape, [[0, z - 0.5], [at(z) + o - 0.42, z - 0.5], [at(z) + o, z], [at(z) + o + 0.8 * u, z + 0.87 * u], [at(H) + o + 0.8 * u, H], [0, H]]), 'trim')];
  }
  if (t.crown === 'arcade') {
    to(1.6 * u, 14 * u);
    const z1 = z, a = at(z1) + o, ring = turned(T, c, shape, [...line, [0, z1]]), pitch = Math.max(7 * u, 2.4), cuts = round(shape, a, pitch).map((q) => niche(T, c, q, Math.max(1, q.pitch * 0.56), zc + 3.2 * u, z1 - 1.4 * u, a - 1.15 * u, a + 9));
    to(1.4 * u, 1.3 * u);
    const upper = turned(T, c, shape, [[0, z1 - 0.3], [a, z1 - 0.3], [a, z1], ...line.slice(-2), [0, z]]);
    return [T.minus(ring, ...cuts), upper, painted(T.own, turned(T, c, shape, [[0, z - 0.3], [at(z) + o, z - 0.3], [at(z) + o, z], [at(z) + o + 0.9 * u, z + 0.98 * u], [at(H) + o + 0.9 * u, H], [0, H]]), 'trim')];
  }
  return t.crown === 'plain' ? [painted(T.own, turned(T, c, shape, [[0, zc], [at(zc), zc], [at(zc + 1.42 * u) + 1.3 * u, zc + 1.42 * u], [at(H) + 1.3 * u, H], [0, H]]), 'trim')] : [];
}
/** What is gone of a broken top: a slice of each wedge round it, in whole courses. */
function broken(T: Tools, p: StackPlan, c: Vec2): Manifold[] {
  const { k, at, H, sections } = p, next = chances(17), n = Math.max(7, Math.round((2 * Math.PI * at(H)) / (5 * k))), course = 3.4 * k, deep = Math.min(28 * k, (H - sections.at(-1)![0]) * 0.5), far = at(H) * 3;
  return Array.from({ length: n }, (_, j) => {
    const tilt = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n), down = Math.round((deep * (tilt * 0.75 + next() * 0.25)) / course) * course;
    return down > 0.1 ? T.sweep([c, ...[0, 0.5, 1].map((q) => about(c, ((j + q) * 360) / n + 25, far))], X, Y, O, Z, H - down, H + 1) : null;
  }).filter((q): q is Manifold => !!q);
}
/** What it stands on: a slab, steps or a square block, with a ring on top for the shaft. */
function plinth(T: Tools, t: StackSettings, p: StackPlan, c: Vec2): Manifold {
  const { k, at, zp, half0: B } = p, shape = t.shape as Shape, peg = spigot(T, c, shape, at, zp);
  if (!p.block) {
    const steps = t.plinth === 'steps' ? [[B, 0, 3.2], [B - 1.7 * k, 3.2, 6.4], [B - 3.4 * k, 6.4, 9.6]].map(([a, z0, z1]) => [a, z0 * k, z1 * k]) : [[B, 0, zp]], e = 0.5 * k;
    return T.union(...steps.map(([a, z0, z1]) => turned(T, c, shape, [[0, z0 ? z0 - 0.2 : 0], [a, z0 ? z0 - 0.2 : 0], [a, z1 - e], [a - e, z1], [0, z1]])), peg);
  }
  const zb = zp - 5 * k, side = () => B, body = dressed(T, c, 'square', side, [0, zb], 4, { kind: t.walls, wear: t.wear, settings: t.texture, keep: [{ angle: 0, wide: 14 * k, z: [0, 19 * k] }] });
  const cap = painted(T.own, turned(T, c, 'square', [[0, zb - 0.3], [B, zb - 0.3], [B, zb], [B + 1.2 * k, zb + 1.31 * k], [B + 1.2 * k, zb + 3.2 * k], [p.a0 + 1.5 * k, zp], [0, zp]]), 'trim');
  const foot = painted(T.own, turned(T, c, 'square', [[0, 0], [B + 1.1 * k, 0], [B + 1.1 * k, 2.6 * k], [B - 0.1, 3.8 * k], [0, 3.8 * k]]), 'trim'), cuts: Manifold[] = [], doors: Manifold[] = [];
  if (t.plinth === 'panels' && zb > 14 * k) for (const angle of [0, 90, 180, 270]) if (angle || zb <= 20 * k) { const m = Math.max(1, Math.round((1.7 * B) / (13 * k))), pitch = (1.7 * B) / m; for (let j = 0; j < m; j++) cuts.push(niche(T, c, { angle, off: (j + 0.5 - m / 2) * pitch }, pitch * 0.74, 6 * k, zb - 2.4 * k, B - 0.9 * k, B + 9)); }
  // The iron door to its foot, for the soot.
  if (zb > 20 * k) {
    const face = (ring: Ring, w0: number, w1: number) => T.sweep(ring, X, Z, [c[0], c[1], 0], [0, -1, 0], w0, w1), arch = (w: number, z: number): Ring => [[-w, 0], [w, 0], ...Array.from({ length: 13 }, (_, j): Vec2 => [w * Math.cos((j * Math.PI) / 12), z + w * Math.sin((j * Math.PI) / 12)])];
    doors.push(painted(T.own, face(arch(6 * k, 10 * k), B - 1, B + 1.5 * k), 'trim'), painted(T.own, face(arch(4.4 * k, 10 * k), B - 1, B + 2 * k), 'door'));
    doors.push(...[4.5, 9.5].map((z) => painted(T.own, T.own(T.wasm.Manifold.hull([[-4.2, z], [0.5, z], [0.5, z + 1.2], [-4.2, z + 1.2]].flatMap(([x, h]): Vec3[] => [[c[0] + x * k, c[1] - B - 1.9 * k, h * k - (0.6 * k)], [c[0] + x * k, c[1] - B - 2.5 * k, h * k]]))), 'trim')));
  }
  return clean(T, T.union(cuts.length ? T.minus(body, ...cuts) : body, cap, foot, ...doors, peg));
}

/** The parts of a chimney round `c`, its front to -y and its ladder at its right. */
export function stackParts(t: StackSettings, c: Vec2): PlainPart[] {
  const p = stackPlan(t), { k, at, sections, zc, band } = p, shape = t.shape as Shape, bolted = shape === 'square' ? 270 : 315, n = sections.length, lugs = t.ladder === 'none' ? [] : lugsAt(at, p.zs + 7 * k, p.zt - 3 * k, p.L.wide, p.off - 0.06, 2 * k, p.joints);
  const list: PlainPart[] = [{ id: 'base', name: 'Foot', role: 'wall', pose: 'up', apart: [0, 0, 0], make: (T) => plinth(T, t, p, c) }];
  sections.forEach(([z0, z1], i) => list.push({
    id: 'shaft-' + (i + 1), name: 'Shaft' + (n > 1 ? ', section ' + (i + 1) + ' of ' + n : ''), role: 'wall', pose: 'up', apart: [0, 0, 14 * (i + 1)],
    make: (T) => {
      const last = i === n - 1, here = (z: number) => z >= z0 - 1e-6 && z < z1 - 0.1, on: Manifold[] = [];
      let body = dressed(T, c, shape, at, [z0, last && t.crown !== 'broken' ? Math.min(z1, zc + 0.5) : z1], wallOf(at(z1)), { kind: t.walls, wear: t.wear, settings: t.texture, ...(last && t.crown !== 'broken' ? { upto: Math.max(z0 + 1, zc - 1.2 * k) } : {}), keep: [...lugs.filter(here).map((z) => ({ angle: 90, wide: p.L.wide, z: [z - 4 * k, z + 2 * k] as const })), ...p.bands.filter(here).map((z) => ({ angle: bolted, wide: 3 * k, z: [z - 2.7 * k, z + band.high] as const }))] });
      if (!i) on.push(painted(T.own, hoop(T, c, shape, at, z0, 2.4 * k, 1.2 * k, true), 'trim'));
      for (const z of p.bands) if (here(z)) {
        on.push(painted(T.own, hoop(T, c, shape, at, z, band.high, band.out, Math.abs(z - z0) < 0.01), 'door'));
        // Where its two ends are bolted together.
        const a = at(z) + band.out, w = 0.9 * k + 0.3, up = Math.abs(z - z0) < 0.01;
        for (const q of [-1, 1]) on.push(painted(T.own, T.own(T.own(T.own(T.wasm.Manifold.hull([q * 0.5 * k, q * (0.5 * k + w)].flatMap((x): Vec3[] => [[x, -a + 1.6 * k, up ? z : z - 2.7 * k], [x, -a - 1.5 * k, up ? z : z + 0.8 * k], [x, -a - 1.5 * k, z + band.high], [x, -a + 1.6 * k, z + band.high]]))).rotate([0, 0, bolted])).translate([c[0], c[1], 0])), 'door'));
      }
      for (const z of lugs) if (here(z)) on.push(painted(T.own, lug(T, c, at, 90, z, p.L.wide, p.off - 0.06, 2 * k), 'door'));
      if (last) on.push(...crown(T, t, p, c));
      if (on.length) body = T.union(body, ...on);
      body = paintedZones(T, body, p.zones);
      if (p.words) {
        const letters = [...t.text];
        letters.forEach((q, j) => { const z = p.words![1] - (j + 0.5) * p.cell; if (q !== ' ' && here(z)) body = T.union(body, painted(T.own, lettersOn(T, c, shape, at, q, p.size, z, 0, Math.max(0.45, 0.6 * k)), 'trim')); });
      }
      const cuts = [hollow(T, c, shape, at, [z0, z1], !last)];
      if (last && t.crown === 'broken') cuts.push(...broken(T, p, c));
      body = T.minus(body, ...cuts);
      return clean(T, last ? body : T.union(body, spigot(T, c, shape, at, z1)));
    },
  }));
  if (t.ladder !== 'none') list.push(...ladderParts(t.ladder, { foot: [c[0] + at(p.zs) + p.off, c[1], p.zs], angle: 90, lean: p.lean, long: (p.zt - p.zs) / Math.cos(p.lean) }));
  return list;
}
