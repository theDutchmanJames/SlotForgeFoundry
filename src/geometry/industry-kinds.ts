// The tall things of a works yard, each kit made of settings: a factory
// chimney, silos in a row with a walkway over them, and storage tanks, upright
// with a stair or lying on saddles. Shells print standing in sections, frames,
// ladders and railings flat (tall-shapes.ts, steelwork.ts).
import { WALL_TEXTURES, WEAR_LIMITS, painted } from './building-texture.ts';
import { CROWNS, PLINTHS, STACK_LIMITS, STACK_PAINT, checkStack, stackParts, stackPlan } from './chimney-stack.ts';
import { checkText, fitHeight, textShape, textWidth } from './lettering.ts';
import { plainKind, type PlainPart, type Pose, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, drum, half, halves, rect, spoke, thick, words } from './plain-shapes.ts';
import { RAILING_STYLES, railingPanel, type RailingStyle } from './railing-panel.ts';
import { FRAMES, trestle } from './steel-kinds.ts';
import { stairPlan, type StairPlace } from './steel-stairs.ts';
import { accent, coat, rivet, sheet, steelSheet } from './steelwork.ts';
import { LADDERS, LEAN, SHAPES, about, bevelled, boreAt, clean, circleOf, dressed, gratingDeck, groove, hollow, hoop, ladderParts, ladderSize, lettersOn, paintedZones, ridge, roundRailing, slabs, spigot, storeysOf, tieSheet, turned, wallOf, type Dress } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type FactoryChimney = { kind: string; shape: string; height: number; foot: number; mouth: number; plinth: string; plinthHeight: number; crown: string; bands: number; ladder: string; walls: string; paint: string; text: string; wear: number };
const chimneyMiddle = (t: FactoryChimney): Vec2 => { const p = stackPlan(t); return [p.reach, p.reach]; };
export const factoryChimney = plainKind<FactoryChimney>({
  kind: 'factorychimney',
  title: 'Factory chimney',
  hint: 'A tall chimney that narrows towards its top: round, square or eight-sided, on a square block, on steps or on a slab. Bands of iron, a crown, a ladder and lettering down its front are all optional. It prints standing, in sections that locate into each other; the ladder lies flat.',
  defaults: { kind: 'factorychimney', shape: 'round', height: 270, foot: 44, mouth: 26, plinth: 'block', plinthHeight: 38, crown: 'corbel', bands: 6, ladder: 'cage', walls: 'brick', paint: 'none', text: '', wear: 0 },
  limits: { ...STACK_LIMITS, wear: WEAR_LIMITS },
  counts: ['bands'],
  fields: [
    ['shape', 'Shape', SHAPES], ['height', 'Height'], ['foot', 'Width at the foot'], ['mouth', 'Width at the top'], ['crown', 'Top', CROWNS], ['plinth', 'Stands on', PLINTHS], ['plinthHeight', 'Height of the block', undefined, ['plinth', 'block', 'panels']],
    ['bands', 'Iron bands'], ['ladder', 'Ladder', LADDERS], ['walls', 'Built of', WALL_TEXTURES], ['paint', 'Painted', STACK_PAINT], ['text', 'Lettering down the front'], ['wear', 'Wear'],
  ],
  check: (t) => checkStack(t),
  footprint: (t) => { const p = stackPlan(t); return [-0.5, -0.5 - 2.6 * p.k, p.reach + p.right + 0.5, 2 * p.reach + 0.5]; },
  feet: (t) => { const p = stackPlan(t), b = p.half0 + 3 * p.k; return [rect(p.reach - b, p.reach - b, p.reach + b, p.reach + b)]; },
  parts: (t) => stackParts(t, chimneyMiddle(t)),
  about: (t, fmt) => 'A chimney ' + fmt(t.height) + ' mm high, ' + fmt(t.foot) + ' mm wide at its foot and ' + fmt(t.mouth) + ' mm at the top.',
  steps: (t) => ['Glue the first section of the shaft over the ring on the foot.', ...(stackPlan(t).sections.length > 1 ? ['Glue the other sections on top, each over the ring of the one below, their marks in line.'] : []), ...(t.ladder !== 'none' ? ['Glue the ladder to the blocks on the shaft, its lowest piece first.'] : [])],
  printing: 'The foot and the sections of the shaft print standing, the ladder on its back; no supports.',
});

const textFlat = (T: Tools, text: string, high: number) => T.own(textShape(T.wasm, T.own, text, high));
/** The ring on a slab that locates a round shell. */
export const ringOn = (T: Tools, c: Vec2, R: number, z: number) => spigot(T, c, 'round', () => R, z);
/** A round shell of sections that locate into each other, from z0 to z1. At its top a ridge for the roof, nothing, or a ring for a narrower shell of this radius. */
export function shellParts(c: Vec2, R: number, z0: number, z1: number, id: string, name: string, dress: Dress, more: (T: Tools, a: number, b: number, first: boolean) => Manifold[], zones: readonly Vec2[] = [], apart: Vec3 = [0, 0, 0], end: 'roof' | 'open' | number = 'roof'): PlainPart[] {
  const at = () => R, tiers = storeysOf(z0, z1), n = tiers.length;
  return tiers.map(([a, b], i): PlainPart => ({
    id: id + (n > 1 ? '-' + (i + 1) : ''), name: name + (n > 1 ? ', section ' + (i + 1) + ' of ' + n : ''), role: 'wall', pose: 'up', apart: [apart[0], apart[1], apart[2] + i * 14],
    make: (T) => {
      const last = i === n - 1, body = paintedZones(T, T.union(dressed(T, c, 'round', at, [a, b], wallOf(R), dress), ...more(T, a, b, !i)), zones), tube = T.minus(body, hollow(T, c, 'round', at, [a, b], !last));
      if (last && typeof end === 'number') {
        // Its top draws in to carry the narrower one, over nothing.
        const bore = boreAt(() => end, b), rise = (R - wallOf(R) - bore) / LEAN, turn = Math.max(a + 0.5, b - 1 - rise), r0 = R - wallOf(R);
        return clean(T, T.union(T.minus(body, turned(T, c, 'round', [[0, a - 1], [r0, a - 1], [r0, turn], [bore, turn + rise], [bore, b + 1], [0, b + 1]])), spigot(T, c, 'round', () => end, b)));
      }
      return clean(T, last && end === 'open' ? tube : T.union(tube, last ? ridge(T, c, R, wallOf(R), b) : spigot(T, c, 'round', at, b)));
    },
  }));
}
/** Hoops round a straight shell between two heights, with their bolts. */
export function hoopsAt(z0: number, z1: number, count: number, high: number, joints: readonly number[]) {
  const at = Array.from({ length: count }, (_, j) => z0 + ((j + 0.5) * (z1 - z0)) / count);
  return at.map((z) => joints.find((q) => Math.abs(q - z) < high * 2.5) ?? z).filter((z, i, all) => !all.slice(0, i).some((q) => Math.abs(q - z) < 1.6 * high));
}
/** A roof on a round shell: its underside flat with a groove for the shell, ribs up it, and a flat cap at the middle. */
export function roundRoof(T: Tools, c: Vec2, R: number, z: number, shape: string, over: number, cap: number, capTop: number, ribs = 12, more: readonly Manifold[] = []) {
  const { k } = T, e = lidOf(R), r = R + over, curve: Vec2[] = roofLine(R, z, shape, over), rib = 0.55 * k + 0.2;
  const lift = (d: number): Ring => [[0, z + e * 0.5], [r - d * 0.2, z + e * 0.5], ...curve.map(([a, h]): Vec2 => [a - 0.2 * d, h + d]), [0, curve.at(-1)![1] + d]];
  const body = turned(T, c, 'round', [[0, z], [r, z], ...curve, [0, curve.at(-1)![1]]]), fins = shape === 'flat' ? [] : Array.from({ length: ribs }, (_, j) => spoke(T, c, ((j + 0.5) * 360) / ribs, 0, r, 2 * rib, z + 0.1, capTop - 0.1));
  const ribbed = fins.length ? [T.own(T.union(...fins).intersect(turned(T, c, 'round', lift(0.8 * k))))] : [];
  const top = painted(T.own, T.union(drum(T, c, cap, cap, z + 0.2, capTop), turned(T, c, 'round', [[0, capTop - 2.4 * k], [cap, capTop - 2.4 * k], [cap + 0.8 * k, capTop - 1.5 * k], [cap + 0.8 * k, capTop - 0.4 * k], [cap + 0.4 * k, capTop], [0, capTop]])), 'trim');
  const wall = wallOf(R);
  return T.minus(T.union(body, ...ribbed, ...more, top), groove(T, c, R, wall, z));
}
/** How thick the edge of a roof is: over its groove there is something left. */
export const lidOf = (R: number) => Math.max(1.6 * detailScale(), wallOf(R) * 0.53 + 0.8);
/** The outside of a roof from its eave to its middle: [out, up]. */
function roofLine(R: number, z: number, shape: string, over: number): Vec2[] {
  const e = lidOf(R), r = R + over;
  if (shape === 'dome') return [[r, z + e], ...Array.from({ length: 13 }, (_, j): Vec2 => { const a = (j * Math.PI) / 24; return [(r - 0.6 * detailScale()) * Math.cos(a), z + e + R * 0.5 * Math.sin(a)]; })];
  if (shape === 'low') return [[r, z + e], ...Array.from({ length: 12 }, (_, j): Vec2 => { const a = ((j + 1) * Math.PI) / 24; return [r * Math.cos(a), z + e + R * 0.13 * Math.sin(a)]; })];
  if (shape === 'cone') return [[r, z + e], [0, z + e + r * 0.5]];
  return [[r, z + e], [0, z + e + r * 0.09]];
}
export const roofTop = (R: number, z: number, shape: string, over: number) => roofLine(R, z, shape, over).at(-1)![1];

type Silos = { kind: string; count: number; width: number; height: number; gap: number; base: string; clear: number; frames: string; roof: string; bands: number; ladder: string; walkway: boolean; railing: string; walls: string; text: string; wear: number };
function siloPlan(t: Silos) {
  const k = detailScale(), R = t.width / 2, legs = t.base === 'legs', f = thick(3.6), q = R + k, ft = thick(4, 2.4), rim = q - ft - 0.5, out = Math.max(3.4 * k, rim * 0.2), hop = legs ? (rim - out) * 0.9 : 0, deck = legs ? f + t.clear + hop : f, d = thick(3), zb = legs ? deck + d : f, zt = zb + t.height, over = 1.6 * k;
  const cap = Math.max(3.4 * k, R * 0.2), top = roofTop(R, zt, t.roof, over) + (t.roof === 'flat' ? 5 * k : 1.4 * k), c = (j: number): Vec2 => [R + j * (t.width + t.gap), R], long = t.count * t.width + (t.count - 1) * t.gap, L = ladderSize(t.ladder);
  const side = Math.max(R + over, legs ? q + k : 0) + 0.15, wide = Math.max(14 * k, L.wide + k), walk = t.walkway, pad = legs ? q + 3 * k : R + 3 * k, left = t.ladder === 'none' ? pad : Math.max(pad, side + L.deep + 2.5 * k), base = (j: number) => (j ? pad : left);
  return { k, R, legs, f, q, ft, rim, out, hop, deck, d, zb, zt, over, cap, top, c, long, L, side, wide, walk, pad, left, base };
}
export const joints = (z0: number, z1: number) => storeysOf(z0, z1).slice(1).map(([z]) => z);
export const silos = plainKind<Silos>({
  kind: 'silos',
  title: 'Silos',
  hint: 'One silo or a row of them. On legs each has a hopper under it, with room for a truck; on the ground it stands on a slab. A walkway runs over their tops, with a ladder up to it at the left end. The shells print standing, in sections if they are taller than the plate; frames, ladders and railings lie flat.',
  defaults: { kind: 'silos', count: 3, width: 58, height: 120, gap: 12, base: 'legs', clear: 34, frames: 'cross', roof: 'cone', bands: 7, ladder: 'cage', walkway: true, railing: 'bars', walls: 'plain', text: '1, 2, 3', wear: 0 },
  limits: { count: [1, 6], width: [24, 110], height: [30, 260], gap: [9, 80], clear: [8, 90], bands: [0, 16], wear: WEAR_LIMITS },
  counts: ['count', 'bands'],
  fields: [
    ['count', 'Silos'], ['width', 'Width of a silo'], ['height', 'Height of the shell'], ['gap', 'Between them'], ['base', 'They stand', [['legs', 'On legs, over a hopper'], ['flat', 'On the ground']]], ['clear', 'Height under the hopper', undefined, ['base', 'legs']], ['frames', 'Legs', FRAMES, ['base', 'legs']],
    ['roof', 'Roof', [['cone', 'Pointed'], ['dome', 'Domed'], ['flat', 'Nearly flat']]], ['bands', 'Hoops'], ['walkway', 'A walkway over them'], ['ladder', 'Ladder', LADDERS], ['railing', 'Railing of the walkway', RAILING_STYLES], ['walls', 'Shell of', WALL_TEXTURES], ['text', 'Lettering, with commas'], ['wear', 'Wear and rust'],
  ],
  check: (t) => { for (const w of words(t.text)) checkText(w, 'Silos, the lettering'); },
  footprint: (t) => { const p = siloPlan(t); return [p.R - p.left - p.L.out - 1, Math.min(p.R - p.pad, p.R - p.wide / 2 - 3 * p.k) - 0.5, p.long + p.pad - p.R + 0.5, p.R + p.pad + 0.5]; },
  feet: (t) => { const p = siloPlan(t); return [rect(p.R - p.left, p.R - p.pad, p.long + p.pad - p.R, p.R + p.pad)]; },
  parts(t) {
    const p = siloPlan(t), { k, R, f, q, ft, deck, zb, zt, over } = p, list: PlainPart[] = [], post = thick(4.4, 2.6), edge = thick(1.1, 0.8), slot = Math.min(1.4 * k, f * 0.4), names = words(t.text), worn = (seed: number) => ({ wear: t.wear, seed }), cuts = joints(zb, zt), bands = hoopsAt(zb + 3 * k, zt - 3 * k, t.bands, 1.8 * k, cuts);
    for (let j = 0; j < t.count; j++) {
      const c = p.c(j), n = t.count > 1 ? ' ' + (j + 1) : '', id = '-' + (j + 1), aside = (j - (t.count - 1) / 2) * 14, x0 = c[0] - q, x1 = c[0] + q, y0 = c[1] - q, y1 = c[1] + q;
      list.push({
        id: 'pad' + id, name: 'Foundation' + n, role: 'buildingBase', pose: 'up', apart: [aside, 0, -14],
        make: (T) => {
          const slab = bevelled(T, c[0] - p.base(j), c[1] - p.pad, c[0] + p.pad, c[1] + p.pad, 0, f, 0.8 * k);
          if (!p.legs) return T.union(slab, ringOn(T, c, R, f));
          return T.minus(slab, ...[y0, y1 - ft].map((y) => T.box(x0 - 1.7 * k, y - 0.15, f - slot, x1 + 1.7 * k, y + ft + 0.15, f + 1)));
        },
      });
      if (p.legs) {
        for (const s of [0, 1])
          list.push({
            id: 'legs' + id + (s ? '-back' : '-front'), name: 'Legs' + n + (s ? ', back' : ', front'), role: 'frame', pose: s ? REAR : FRONT, apart: [aside, s ? 18 : -18, 0],
            make: (T) => { const g = sheet(); trestle(g, x0, x1, f - slot + 0.05, deck - 0.05, t.frames, post, edge); return steelSheet(T, g, ft - rivet().high, X, Z, [0, s ? y1 - ft + rivet().high : y0 + ft - rivet().high, 0], s ? REAR : FRONT, worn(j * 4 + s)); },
          }, {
            id: 'tie' + id + (s ? '-right' : '-left'), name: 'Legs' + n + (s ? ', right brace' : ', left brace'), role: 'frame', pose: s ? RIGHT : LEFT, apart: [aside + (s ? 12 : -12), 0, 0],
            make: (T) => steelSheet(T, tieSheet(y0 + ft + 0.1, y1 - ft - 0.1, f + 0.1, deck - 0.1), ft * 0.7, Y, Z, [s ? x1 - ft * 0.7 - rivet().high - 0.1 : x0 + ft * 0.7 + rivet().high + 0.1, 0, 0], s ? RIGHT : LEFT, worn(j * 4 + 2 + s)),
          });
        list.push({
          id: 'hopper' + id, name: 'Hopper' + n, role: 'wall', pose: 'down', apart: [aside, 0, 6],
          make: (T) => {
            // Upside down it stands on its rim and narrows to the gate.
            const zh = deck - 0.05, r = p.rim - ft * 0.75 - 0.4, cone: Ring = [[0, zh - p.hop], [p.out, zh - p.hop], [r, zh - 2 * k], [r, zh], [0, zh]], seams = Array.from({ length: 8 }, (_, i) => spoke(T, c, i * 45 + 22.5, 0, r, 0.9 * k + 0.2, zh - p.hop, zh));
            return T.union(turned(T, c, 'round', cone), T.own(T.union(...seams).intersect(turned(T, c, 'round', [[0, zh - p.hop], [p.out + 0.6 * k, zh - p.hop], [r + 0.4 * k, zh - 2 * k - 0.6 * k], [r + 0.4 * k, zh], [0, zh]]))), painted(T.own, T.union(turned(T, c, 'round', [[0, zh - p.hop - 2.4 * k], [p.out + k, zh - p.hop - 2.4 * k], [p.out + k, zh - p.hop + 0.8 * k], [p.out - 0.3, zh - p.hop + 2.4 * k], [0, zh - p.hop + 2.4 * k]]), T.own(T.wasm.Manifold.hull([-1.3, 1.3].flatMap((y): Vec3[] => [[0.4 * p.out, -2 * k], [-4 * k, -2 * k], [-4 * k, -1.2 * k], [0.4 * p.out, (4 * k + 0.4 * p.out) / LEAN - 1.2 * k]].map(([x, h]): Vec3 => [c[0] - p.out + x, c[1] + y * k, zh - p.hop + h]))))), 'door'));
          },
        }, {
          id: 'deck' + id, name: 'Platform' + n, role: 'frame', pose: 'up', apart: [aside, 0, 12],
          make: (T) => { const b = q + k, z1 = deck + p.d, R2 = rivet(), bolts = [-0.75, -0.25, 0.25, 0.75].flatMap((u) => [-1, 1].flatMap((s) => [[u * b, s * (b - 1.7 * R2.r)], [s * (b - 1.7 * R2.r), u * b]])).filter(([u, v]) => Math.hypot(u, v) > R + 0.9 * k + R2.r + 0.2); return coat(T.own, T.union(bevelled(T, c[0] - b, c[1] - b, c[0] + b, c[1] + b, deck, z1, 0.4 * k), ringOn(T, c, R, z1), ...bolts.map(([u, v]) => drum(T, [c[0] + u, c[1] + v], R2.r, R2.r, z1 - 0.3, z1 + R2.high, 12)))); },
        });
      }
      const say = names.length ? names[j % names.length] : '', dress: Dress = { kind: t.walls, wear: t.wear };
      const zw = zt - Math.min(t.height * 0.22, 26 * k), high = say ? fitHeight(say, R * 1.7, Math.min(24 * k, t.height * 0.3)) : 0;
      const clear = bands.filter((z) => !high || z > zw + high / 2 + 0.7 * k || z + 1.8 * k < zw - high / 2 - 0.4 * k);
      list.push(...shellParts(c, R, zb, zt, 'shell' + id, 'Silo' + n, dress, (T, a, b, first) => {
        const at = () => R, on: Manifold[] = first ? [painted(T.own, hoop(T, c, 'round', at, a, 2.6 * k, 0.9 * k, true), 'door')] : [];
        for (const z of clear) if (z >= a - 0.01 && z < b - 0.1 && (!first || z > a + 3 * k)) on.push(painted(T.own, hoop(T, c, 'round', at, z, 1.8 * k, 0.6 * k, Math.abs(z - a) < 0.01), 'door'));
        // A hatch at the foot of one on the ground.
        if (first && !p.legs && R > 9 * k) on.push(painted(T.own, T.own(T.own(T.wasm.Manifold.hull([-1, 1].flatMap((s): Vec3[] => [[s * 5 * k, -R - 1.2 * k, a], [s * 5 * k, -R - 1.2 * k, a + 15 * k], [s * 5 * k, -R * 0.8, a], [s * 5 * k, -R * 0.8, a + 15 * k]]))).translate([c[0], c[1], 0])), 'door'));
        if (high > 2.5 && zw >= a && zw < b) on.push(painted(T.own, lettersOn(T, c, 'round', at, say, high, zw, 0, Math.max(0.45, 0.6 * k)), 'trim'));
        return on;
      }, [], [aside, 0, 20]));
      list.push({ id: 'roof' + id, name: 'Roof' + n, role: 'roof', pose: 'up', apart: [aside, 0, 60], make: (T) => roundRoof(T, c, R, zt + 0.05, t.roof, over, p.cap, p.top) });
    }
    // The walkway over them, on the caps of their roofs.
    const c0 = p.c(0), lx = c0[0] - p.side, zw = p.top + 0.05, dk = thick(2.4, 1.6), ya = c0[1] - p.wide / 2, yb = c0[1] + p.wide / 2, xe = p.c(t.count - 1)[0] + p.wide / 2 + 2 * k, high = 17 * k, tk = thick(2, 1.4), top = p.walk ? zw + dk : zt + 1.6 * k;
    if (p.walk) {
      const decks = halves(lx, xe), rails = halves(lx, xe, 0.44);
      decks.forEach(([a, b], i) => list.push({ id: 'walkway' + half(decks, i).id, name: 'Walkway' + half(decks, i).name, role: 'floor', pose: 'up', apart: [i * 8, 0, 80], make: (T) => gratingDeck(T, [a + (i ? 0.03 : 0), ya, b - (i < decks.length - 1 ? 0.03 : 0), yb], zw, zw + dk) }));
      for (const s of [0, 1]) rails.forEach(([a, b], i) => list.push({
        id: 'rail-' + (s ? 'back' : 'front') + half(rails, i).id, name: 'Railing of the walkway, ' + (s ? 'back' : 'front') + half(rails, i).name, role: 'frame', pose: s ? REAR : FRONT, apart: [i * 8, s ? 16 : -16, 84],
        make: (T) => steelRail(T, t.railing, { len: b - a, height: high + dk, band: dk + 0.8 * k, thick: tk, post: 2.4 * k }, s ? [-1, 0, 0] : X, s ? FRONT : Y, [s ? b : a, s ? yb + 0.05 + tk : ya - 0.05 - tk, zw]),
      }));
      list.push({ id: 'rail-end', name: 'Railing of the walkway, right end', role: 'frame', pose: RIGHT, apart: [16, 0, 84], make: (T) => steelRail(T, t.railing, { len: p.wide, height: high + dk, band: dk + 0.8 * k, thick: tk, post: 2.4 * k }, Y, LEFT, [xe + 0.05 + tk, ya, zw]) });
    }
    list.push(...ladderParts(t.ladder, { foot: [lx - 0.05, c0[1], f + 0.05], angle: 270, long: top + 14 * k - f }));
    return list;
  },
  about: (t, fmt) => (t.count > 1 ? t.count + ' silos' : 'A silo') + ' ' + fmt(t.width) + ' mm wide, the shell ' + fmt(t.height) + ' mm high, ' + (t.base === 'legs' ? 'on legs with ' + fmt(t.clear) + ' mm free under the hopper' : 'on the ground') + '.',
  steps: (t) => [
    ...(t.base === 'legs' ? ['Stand the front and the back legs in the slots of each foundation, their rivets outwards, and glue the two braces between them.', 'Glue the hopper under the middle of the platform, its wide side up, and the platform on the legs.', 'Glue each silo over the ring on its platform' + ', and its roof on top, the edge of the shell in the groove.'] : ['Glue each silo over the ring on its foundation, and its roof on top, the edge of the shell in the groove.']),
    ...(t.walkway ? ['Lay the walkway on the caps of the roofs and glue its railings to its edges.'] : []), ...(t.ladder !== 'none' ? ['Stand the ladder on the left foundation, against the edge of the roof' + (t.walkway ? ' and the end of the walkway' : '') + '.'] : []),
  ],
  printing: 'Shells, roofs, platforms and foundations print standing, the hoppers upside down, frames, ladders and railings flat; no supports.',
});
/** A railing panel put along an edge: u along it, its outer face at w = 0 and w in from there. */
function steelRail(T: Tools, style: string, size: { len: number; height: number; band: number; thick: number; post: number }, along: Vec3, inward: Vec3, at: Vec3) {
  const s = railingPanel(T.wasm, T.own, style as RailingStyle, size);
  // The panel is drawn with u, v, w right-handed: along × up is out of it one way or the other.
  const placed = T.own(s.transform([...along, 0, ...Z, 0, ...inward, 0, ...at, 1]));
  return style === 'glass' ? placed : coat(T.own, placed);
}

/** A round railing, in as many pieces as it has gaps. */
export function ringParts(id: string, name: string, c: Vec2, r: number, z: number, high: number, gaps: readonly Vec2[], apart: Vec3, style = 'bars'): PlainPart[] {
  const at = gaps.map(([a]) => ((a % 360) + 360) % 360).sort((a, b) => a - b), n = Math.max(1, at.length);
  return Array.from({ length: n }, (_, i): PlainPart => ({
    id: id + (n > 1 ? '-' + (i + 1) : ''), name: name + (n > 1 ? ', piece ' + (i + 1) + ' of ' + n : ''), role: 'frame', pose: 'up', apart,
    make: (T) => {
      const whole = roundRailing(T, c, r, z, high, gaps, style);
      if (n < 2) return whole;
      const a0 = at[i], a1 = i < n - 1 ? at[i + 1] : at[0] + 360, m = Math.max(2, Math.ceil((a1 - a0) / 40));
      return T.own(whole.intersect(T.sweep([c, ...Array.from({ length: m + 1 }, (_, j) => about(c, a0 + ((a1 - a0) * j) / m, r * 1.6))], X, Y, O, Z, z - 1, z + high + 1)));
    },
  }));
}

type StorageTank = { kind: string; shape: string; count: number; width: number; height: number; gap: number; roof: string; bands: number; stair: string; railing: string; lowWall: boolean; pipe: boolean; walls: string; text: string; wear: number };
/** The stair that winds up a tank, a part of its shell: how far out it reaches, from which angle to which, and the angle the lettering keeps to. */
function spiralPlan(R: number, rise: number) {
  const k = detailScale(), wide = 12 * k, out = R + wide, run = ((rise / 1.04 / out) * 180) / Math.PI, land = ((17 * k) / out) * (180 / Math.PI), end = 150, start = end - run;
  return { k, wide, out, run, land, end, start, letters: Math.min(0, start - 50), rise };
}
/** The steps, their string and handrail bent round the shell, from `z0` up, solid as they climb a little over 45 degrees. */
function spiralStair(T: Tools, c: Vec2, R: number, z0: number, rise: number): Manifold {
  const { own, k } = T, P = spiralPlan(R, rise), n = Math.max(4, Math.round(rise / (6 * k))), r = rise / n, deg = Math.PI / 180, runs = P.run * deg * P.out, going = runs / n, side = thick(1.6, 1.2), post = thick(1.9, 1.4), rail = 16 * k, hand = thick(1.9, 1.1), low = thick(1.2, 0.95), deep = 2.4 * r;
  // Drawn flat, u along the outer edge and v up, then bent: the same angle at every radius.
  const bend = (ring: Ring | Ring[], from: number, to: number) => {
    const cs = own(T.wasm.CrossSection.union((Array.isArray(ring[0][0]) ? (ring as Ring[]) : [ring as Ring]).map((q) => T.poly(q)))), slab = own(own(cs.extrude(to - from)).refineToLength(Math.max(1.5, R / 10)));
    return own(slab.warp((p) => { const [u, v, w] = p, a = (P.start + (u / P.out) / deg) * deg, d = from + w; p[0] = c[0] + d * Math.sin(a); p[1] = c[1] - d * Math.cos(a); p[2] = z0 + v; }));
  };
  const slope = r / going, foot = deep / slope, line = (u: number) => u * slope;
  // Under them a line that climbs with them, its foot on the ground.
  const steps: Ring = [[0, 0], [0, r]];
  for (let j = 0; j < n; j++) { if (j) steps.push([j * going, (j + 1) * r]); steps.push([(j + 1) * going, (j + 1) * r]); }
  steps.push([runs, line(runs) - deep], [foot, 0]);
  const string: Ring = [[0, 0], [0, r * 1.5], [runs - 0.5 * going, rise + r * 0.5 + 0.4 * r], [runs, rise + 0.9 * r], [runs, rise - deep], [foot, 0]];
  const top = (u: number) => Math.min(line(u) + r, rise) + rail, posts: Ring[] = [], m = Math.max(2, Math.round(runs / (11 * k)));
  for (let j = 0; j <= m; j++) { const u = post * 0.5 + (j * (runs - post)) / m; posts.push(rect(u - post / 2, Math.max(0, line(u) - 0.3 * r), u + post / 2, top(u) - 0.2)); }
  const lines: Ring[] = [rail, rail * 0.52].map((h, i): Ring => { const w = i ? low : hand, q = (rise - r) / slope; return [[0, r + h - w * 1.4], [0, r + h], [q, rise + h], [runs, rise + h], [runs, rise + h - w * 1.4], [q, rise + h - w * 1.4]]; });
  // The last bit of its handrail runs level from post to post: shorter than a finger is wide.
  const parts = [bend(steps, R - 0.4, P.out), bend(string, P.out - side, P.out + 0.5 * k), bend([...posts, ...lines], P.out - side, P.out + 0.3 * k)];
  // The landing at the top, a bracket under it.
  const a0 = P.end - 0.5, sector = (ring: Ring, from: number, wide: number) => own(own(own(T.poly(ring).revolve(64, wide)).rotate([0, 0, from - 90])).translate([c[0], c[1], z0]));
  parts.push(sector([[R - 0.4, rise - r * 0.8 - P.wide / LEAN], [P.out, rise - r * 0.8], [P.out, rise], [R - 0.4, rise]], a0, P.land + 0.5));
  const end = P.end + P.land, bars: Manifold[] = [];
  for (let j = 0; j <= 3; j++) { const a = a0 + ((end - a0) * j) / 3 - (j === 3 ? ((post / P.out) / deg) : 0); bars.push(sector(rect(P.out - side * 0.8, rise - 0.3, P.out, rise + rail - 0.2), a, (post / P.out) / deg)); }
  for (const h of [rail, rail * 0.52]) bars.push(sector(rect(P.out - side * 0.8, rise + h - (h === rail ? hand : low), P.out, rise + h), a0, end - a0));
  return painted(own, T.union(...parts, ...bars), 'door');
}
function tankPlan(t: StorageTank) {
  const k = detailScale(), R = t.width / 2, lying = t.shape === 'lying', f = thick(3.6), over = 1.4 * k, r = R + over, zb = f, zt = zb + t.height, eave = zt + lidOf(R), long = t.count * t.width + (t.count - 1) * t.gap, L = ladderSize(t.stair === 'plain' ? 'plain' : 'cage');
  const c = (j: number): Vec2 => [j * (t.width + t.gap), 0], top = eave + r * (t.roof === 'dome' ? 0.24 : t.roof === 'cone' ? 0.16 : 0.05), deck = thick(2.4, 1.6), spiral = !lying && t.stair === 'spiral' ? spiralPlan(R, eave - f) : null, ladder = ['cage', 'plain'].includes(t.stair);
  // The straight stair runs along the front of the first tank, its top landing on the edge of the roof.
  const into = 3.6 * k, plane = -(r - into), away = 1200, frame = thick(2.4, 1.5), place: StairPlace = { levels: [{ width: 2 * away, depth: 100, ox: 0, oy: 0, floor: 0, eave: 1e4, lean: 0, openings: [] }], roof: 0, out: () => into + 0.6 * k };
  const stairs = !lying && t.stair === 'straight' ? stairPlan({ wall: 'front', shape: 'straight', to: 'height', from: 'left', steps: 'open', railing: t.railing === 'none' ? 'bars' : t.railing, at: away, width: 13 * k, height: eave - f + thick(2.6, 1.7) + 0.05 }, place, 'The straight stair') : null;
  const axis = f + 9 * k + R, m = 5 * k + (t.lowWall ? 4 * k : 0), pipe = t.pipe ? 25 * k : 0;
  const behind = t.stair === 'straight' && !lying;
  let x0 = -r, x1 = long - R + over, y0 = behind ? -r : -r - pipe, y1 = behind ? r + pipe : r;
  if (lying) { const d = headHigh(R); x0 = -t.height / 2 - d; x1 = t.height / 2 + d; y0 = -R - (ladder ? L.out + 2 * k : 0); y1 = (t.count - 1) * (t.width + t.gap) + R; }
  if (ladder && !lying) x0 = Math.min(x0, -r - L.out - k);
  if (spiral) { x1 = Math.max(x1, long - R + spiral.wide + k); y0 = Math.min(y0, -spiral.out - k); y1 = Math.max(y1, spiral.out + k); if (spiral.start < 0) x0 = Math.min(x0, -spiral.out - k); }
  if (stairs) { x0 = Math.min(x0, stairs.from - away - k); y0 = Math.min(y0, plane - stairs.deep - k); }
  return { k, R, lying, f, over, r, zb, zt, eave, long, L, c, top, deck, spiral, ladder, stairs, plane, away, frame, axis, pipe, box: [x0 - m, y0 - m, x1 + m, y1 + m] as [number, number, number, number], shift: [m - x0, m - y0] as Vec2 };
}
/** How far the domed end of a lying tank stands out. */
const headHigh = (R: number) => 0.42 * R;
export const storageTank = plainKind<StorageTank>({
  kind: 'storagetank',
  title: 'Storage tank',
  hint: 'A tank of steel plates, or a row of them: upright, with a stair that winds round it, a straight one or a ladder, or lying on saddles with a walkway on top. A low wall round them, a pipe with a valve and lettering are optional. The shells print standing, in sections if they are longer than the plate.',
  defaults: { kind: 'storagetank', shape: 'upright', count: 1, width: 96, height: 78, gap: 24, roof: 'cone', bands: 5, stair: 'spiral', railing: 'bars', lowWall: true, pipe: true, walls: 'plain', text: 'OIL', wear: 0 },
  limits: { count: [1, 5], width: [30, 130], height: [24, 330], gap: [8, 120], bands: [0, 14], wear: WEAR_LIMITS },
  counts: ['count', 'bands'],
  fields: [
    ['shape', 'It', [['upright', 'Stands upright'], ['lying', 'Lies on saddles']]], ['count', 'Tanks'], ['width', 'Width of a tank'], ['height', 'Height, or length if it lies down'], ['gap', 'Between them'], ['roof', 'Roof', [['cone', 'Pointed'], ['dome', 'Domed'], ['flat', 'Nearly flat']], ['shape', 'upright']],
    ['bands', 'Rings of plates'], ['stair', 'Way up', [['spiral', 'A stair round the tank'], ['straight', 'A straight stair'], ['cage', 'A ladder with a cage'], ['plain', 'A plain ladder'], ['none', 'None']]], ['railing', 'Railings', [['none', 'None'], ...RAILING_STYLES]],
    ['lowWall', 'A low wall round it'], ['pipe', 'A pipe with a valve', undefined, ['shape', 'upright']], ['walls', 'Shell of', WALL_TEXTURES], ['text', 'Lettering, with commas'], ['wear', 'Wear and rust'],
  ],
  check(t) {
    for (const w of words(t.text)) checkText(w, 'Storage tank, the lettering');
    if (t.shape === 'lying' && ['spiral', 'straight'].includes(t.stair)) throw Error('Storage tank: one that lies down has a ladder or none. Choose another way up.');
    const { spiral: s, k } = tankPlan(t);
    if (s && s.run + s.land > 335) throw Error('Storage tank: it is too high and too narrow for a stair round it. Make it wider or lower, or take another way up.');
    if (s && t.count > 1 && s.start < -55 && t.gap < s.wide + 3 * k) throw Error('Storage tank: the stair round it needs more room. Put the tanks at least ' + Math.ceil(s.wide + 3 * k) + ' mm apart.');
  },
  footprint: (t) => { const p = tankPlan(t); return [-0.5, -0.5, p.box[2] - p.box[0] + 0.5, p.box[3] - p.box[1] + 0.5]; },
  parts(t) {
    const p = tankPlan(t), { k, R, f, r, zb, zt, eave } = p, [sx, sy] = p.shift, list: PlainPart[] = [], names = words(t.text), cuts = joints(zb, zt), rail = 16 * k, [bx0, by0, bx1, by1] = p.box.map((v, i) => v + p.shift[i % 2]), wall = thick(2.6, 1.8);
    // Cut through the middle of a tank or half way between two: never along the edge of a ring.
    const places = p.lying ? [] : Array.from({ length: 2 * t.count - 1 }, (_, j) => p.c(j / 2)[0] + sx);
    for (const q of slabs([bx0, by0, bx1, by1], 0.5, places))
      list.push({
        id: 'slab' + q.id, name: 'Foundation' + q.name, role: 'buildingBase', pose: 'up', apart: q.apart,
        make: (T) => {
          const bits = [bevelled(T, bx0, by0, bx1, by1, 0, f, 0.7 * k)];
          if (t.lowWall) bits.push(T.minus(bevelled(T, bx0 + k, by0 + k, bx1 - k, by1 - k, f - 0.3, f + 9 * k, 0.6 * k), T.box(bx0 + k + wall, by0 + k + wall, f - 1, bx1 - k - wall, by1 - k - wall, f + 20 * k)));
          if (!p.lying) for (let j = 0; j < t.count; j++) bits.push(ringOn(T, [p.c(j)[0] + sx, sy], R, f));
          return q.cut(T, T.union(...bits));
        },
      });
    if (p.lying) { list.push(...lyingTanks(t, p, names)); return list; }
    for (let j = 0; j < t.count; j++) {
      const c: Vec2 = [p.c(j)[0] + sx, sy], n = t.count > 1 ? ' ' + (j + 1) : '', id = '-' + (j + 1), aside = (j - (t.count - 1) / 2) * 16, wound = p.spiral && j === t.count - 1 ? p.spiral : null, say = names.length ? names[j % names.length] : '', angle = wound ? wound.letters : p.stairs && !j ? 50 : 0;
      const bands = hoopsAt(zb, zt, t.bands + 1, 1.3 * k, cuts).map((z) => z + (zt - zb) / (t.bands + 1) / 2).filter((z) => z < zt - 4 * k), high = say ? fitHeight(say, R * 1.35, Math.min(26 * k, t.height * 0.34)) : 0, zw = zb + t.height * 0.6, plates = Math.max(6, Math.round((2 * Math.PI * R) / (42 * k)));
      const seams = [zb + 2.4 * k, ...bands];
      list.push(...shellParts(c, R, zb, zt, 'shell' + id, 'Tank' + n, { kind: t.walls, wear: t.wear, keep: say ? [{ angle, wide: Math.min(textWidth(say, high), R * 1.5) + k, z: [zw - high / 2 - k, zw + high / 2 + k] }] : [] }, (T, a, b, first) => {
        const at = () => R, on: Manifold[] = first ? [painted(T.own, hoop(T, c, 'round', at, a, 2.4 * k, 1.1 * k, true), 'door')] : [], free = (z: number) => !high || z > zw + high / 2 + 0.6 * k || z < zw - high / 2 - 0.6 * k;
        for (const z of bands) if (z >= a - 0.01 && z < b - 0.1) {
          const ring = hoop(T, c, 'round', at, z, 1.3 * k, 0.42 * k, Math.abs(z - a) < 0.01);
          // It leaves out the letters.
          on.push(free(z) ? ring : T.minus(ring, T.sweep([c, ...[-0.5, -0.25, 0, 0.25, 0.5].map((q): Vec2 => { const w = (angle + (q * (textWidth(say, high) + 3 * k) * 180) / Math.PI / R) * (Math.PI / 180); return [c[0] + 2 * R * Math.sin(w), c[1] - 2 * R * Math.cos(w)]; })], X, Y, O, Z, z - 9, z + 9)));
        }
        // An upright lap between the plates of each ring, half a plate on from the ring below.
        if (t.walls === 'plain') seams.forEach((z, i) => {
          const z1 = i < seams.length - 1 ? seams[i + 1] : zt, lo = Math.max(z, a), hi = Math.min(z1 + 0.2, b);
          if (hi - lo < 1) return;
          for (let q = 0; q < plates; q++) {
            const turn = ((q + (i % 2) / 2) * 360) / plates, off = Math.abs(((turn - angle + 540) % 360) - 180) * (Math.PI / 180) * R;
            if (high && off < textWidth(say, high) / 2 + 2 * k && hi > zw - high / 2 - k && lo < zw + high / 2 + k) continue;
            on.push(spoke(T, c, turn, R - 0.5, R + 0.36 * k, 1.2 * k, lo, hi));
          }
        });
        if (high > 2.5 && zw >= a && zw < b) on.push(painted(T.own, lettersOn(T, c, 'round', at, say, high, zw, angle, Math.max(0.45, 0.6 * k)), 'trim'));
        // A manhole cover near the foot, its bolts round it.
        if (first && R > 14 * k && t.height > 30 * k && !(high && zw - high / 2 < a + 16 * k)) on.push(...cover(T, c, R, a + 7 * k + 2.2, angle + (wound ? -28 : 28)));
        if (wound) { const s = T.minus(spiralStair(T, c, R, f, eave - f), drum(T, c, r + 0.2, r + 0.2, zt - 0.2, zt + 99)), cut = T.own(s.intersect(T.box(-1e4, -1e4, a, 1e4, 1e4, b >= zt - 0.01 ? 1e4 : b))); if (!cut.isEmpty()) on.push(cut); }
        return on;
      }, [], [aside, 0, 14]));
      const gaps: Vec2[] = [];
      if (j) gaps.push([270, 15 * k]);
      if (j < t.count - 1) gaps.push([90, 15 * k]);
      if (!j && p.ladder) gaps.push([270, p.L.wide + 0.4]);
      if (!j && p.stairs) gaps.push([0, 30 * k]);
      if (wound) gaps.push([wound.end + wound.land / 2, 14 * k]);
      const pads = gaps.filter(([a]) => a === 90 || (a === 270 && j > 0));
      list.push({
        id: 'roof' + id, name: 'Roof' + n, role: 'roof', pose: 'up', apart: [aside, 0, 44],
        make: (T) => {
          const rim = r - 3.8 * k, line: Ring = [[0, zt + 0.05], [r, zt + 0.05], [r, eave], [rim, eave], [rim - 0.4 * k, eave + 0.45 * k]], high2 = p.top - eave - 0.45 * k;
          for (let q = 1; q <= 12; q++) line.push([(rim - 0.4 * k) * (1 - q / 12), eave + 0.45 * k + high2 * (t.roof === 'dome' ? Math.sin((q * Math.PI) / 24) : q / 12)]);
          const ribs = T.own(T.union(...Array.from({ length: 16 }, (_, q) => spoke(T, c, q * 22.5 + 11.25, 3 * k, rim - 0.5 * k, 1.1 * k + 0.2, eave - 0.5, p.top + k))).intersect(turned(T, c, 'round', line.map(([a, z], q): Vec2 => (q > 3 ? [a, z + 0.5 * k] : [a, z]))))), at: Vec2 = [c[0] + rim * 0.45, c[1] - rim * 0.45], q0 = Math.min(1, 1 - (0.636 * rim - 4.6 * k) / rim), hz = eave + 0.45 * k + high2 * (t.roof === 'dome' ? Math.sin((q0 * Math.PI) / 2) : q0) + 0.9 * k, tall = p.top + 3 * k;
          // On it a vent in the middle, a hatch with a bolted lid, and pads for the bridges.
          const vent = painted(T.own, T.union(drum(T, c, 2.6 * k, 2.6 * k, eave, tall), turned(T, c, 'round', [[0, tall - 1.6 * k], [2.6 * k, tall - 1.6 * k], [4 * k, tall], [4 * k, tall + 0.6 * k], [0, tall + 2 * k]])), 'trim');
          const hatch = painted(T.own, T.union(drum(T, at, 4.6 * k, 4.6 * k, eave, hz), ...Array.from({ length: 8 }, (_, q) => { const [x, y] = [at[0] + 3.7 * k * Math.cos((q * Math.PI) / 4), at[1] + 3.7 * k * Math.sin((q * Math.PI) / 4)]; return drum(T, [x, y], 0.55 * k + 0.1, 0.55 * k + 0.1, hz - 0.2, hz + 0.6 * k, 10); })), 'door');
          const blocks = pads.map(([a]) => { const s2 = a === 90 ? 1 : -1; return T.box(Math.min(c[0] + s2 * (r - 4.6 * k), c[0] + s2 * (r - 0.2)), c[1] - 6 * k, eave - 0.4, Math.max(c[0] + s2 * (r - 4.6 * k), c[0] + s2 * (r - 0.2)), c[1] + 6 * k, eave + 1.4 * k); });
          return T.minus(T.union(turned(T, c, 'round', line), ribs, vent, hatch, ...blocks), groove(T, c, R, wallOf(R), zt + 0.05));
        },
      });
      if (t.railing !== 'none') list.push(...ringParts('ring' + id, 'Round railing of the roof' + n, c, r - 0.4 * k, eave + 0.05, rail, gaps, [aside, 0, 62], t.railing));
      // A bridge to the next.
      if (j < t.count - 1) {
        const z = eave + 1.4 * k + 0.05, a = c[0] + r - 4.2 * k, b = c[0] + t.width + t.gap - r + 4.2 * k, w = 5.6 * k, tk = thick(2, 1.4);
        list.push({ id: 'bridge' + id, name: 'Bridge' + (t.count > 2 ? ' ' + (j + 1) : ''), role: 'floor', pose: 'up', apart: [aside + 8, 0, 70], make: (T) => gratingDeck(T, [a, c[1] - w, b, c[1] + w], z, z + p.deck) });
        const ea = c[0] + r + 0.3, eb = c[0] + t.width + t.gap - r - 0.3;
        if (t.railing !== 'none' && eb - ea > 6 * k) for (const s of [0, 1]) list.push({ id: 'bridgerail' + id + (s ? '-back' : '-front'), name: 'Railing of bridge' + (t.count > 2 ? ' ' + (j + 1) : '') + (s ? ', back' : ', front'), role: 'frame', pose: s ? REAR : FRONT, apart: [aside + 8, s ? 14 : -14, 72], make: (T) => steelRail(T, t.railing, { len: eb - ea, height: rail, band: p.deck + 0.6 * k, thick: tk, post: 2.3 * k }, s ? [-1, 0, 0] : X, s ? FRONT : Y, [s ? eb : ea, s ? c[1] + w + 0.05 + tk : c[1] - w - 0.05 - tk, z]) });
      }
      if (t.pipe) list.push({ id: 'pipe' + id, name: 'Pipe and valve' + n, role: 'frame', pose: 'up', apart: [aside, p.stairs ? 20 : -20, 8], make: (T) => { const s = valve(T, [0, -R - 1.25 * k], f + 0.05, 20 * k); return T.own((p.stairs ? T.own(s.rotate([0, 0, 180])) : s).translate([c[0], c[1], 0])); } });
    }
    if (p.ladder) list.push(...ladderParts(t.stair, { foot: [sx - r - 0.05, sy, f + 0.05], angle: 270, long: eave + 13 * k - f }));
    if (p.stairs) {
      const at: Vec3 = [sx - 0, sy + p.plane, f + 0.05], last = p.stairs.items.filter((q) => q.key.startsWith('landing')).length, twin = p.stairs.deep - 0.5 * k + 0.4;
      for (const q of p.stairs.items) {
        if (q.key.startsWith('bracket')) continue;
        const pose: Pose = q.up[2] === 1 && !q.up[0] ? 'up' : q.up, put = (T: Tools, dy = 0) => T.own(q.make(T).translate([at[0], at[1] + dy, at[2]]));
        list.push({ id: 'stair-' + q.key, name: 'Steel stairs' + q.name, role: q.role as PlainPart['role'], pose, apart: q.apart, make: (T) => put(T) });
        // Landings on the way stand on posts at both sides.
        if (q.key.startsWith('posts') && !q.key.startsWith('posts-' + last)) list.push({ id: 'stair-inner' + q.key, name: 'Steel stairs' + q.name + ', inside', role: 'frame', pose, apart: [0, 10, 0], make: (T) => put(T, twin) });
      }
    }
    return list;
  },
  about: (t, fmt) => (t.count > 1 ? t.count + ' tanks' : 'A tank') + ' ' + fmt(t.width) + ' mm wide and ' + fmt(t.height) + ' mm ' + (t.shape === 'lying' ? 'long, on saddles.' : 'high.'),
  steps: (t) => t.shape === 'lying'
    ? ['Glue the saddles on the foundation, and lay the shell in them, its sections glued end to end.', 'Glue a domed end on each end of the shell.', 'Glue the brackets of the walkway over the shell, its floor on them, the railings to its edges and the manhole beside it.', ...(['cage', 'plain'].includes(t.stair) ? ['Stand the ladder against the walkway.'] : [])]
    : ['Glue each tank over the ring on the foundation, and its roof on top, the edge of the shell in the groove.', ...(t.railing !== 'none' ? ['Glue the round railing on the edge of the roof, its gap where the way up arrives.'] : []), ...(t.count > 1 ? ['Lay the bridges from roof to roof, their railings against their edges.'] : []), ...(t.stair === 'straight' ? ['Stand the posts of the stair on the foundation, lay the landings on them and on the edge of the roof, and the flights between them.'] : ['cage', 'plain'].includes(t.stair) ? ['Stand the ladder against the edge of the roof.'] : []), ...(t.pipe ? ['Glue the pipe with its valve to the foot of the tank.'] : [])],
  printing: 'Shells print standing, with the stair that winds round them; roofs, floors and foundations as they stand, frames, ladders and straight railings flat; no supports.',
});
/** A bolted cover on a round shell, its underside sloped. */
function cover(T: Tools, c: Vec2, R: number, z: number, angle: number): Manifold[] {
  const { k, own } = T, put = (s: Manifold) => own(own(s.rotate([0, 0, angle])).translate([c[0], c[1], z])), disc = (a: number, d0: number, d1: number, n = 32) => { const o = d1 - d0; return own(T.wasm.Manifold.hull(circleOf([0, 0], a, n).flatMap(([x, y]): Vec3[] => [[x, -d1, y], [x, -d0, y - o * 1.1]]))); };
  return [painted(T.own, put(disc(5.6 * k, R - 1.5, R + 1.1 * k)), 'door'), ...Array.from({ length: 8 }, (_, j) => { const a = ((j + 0.5) * Math.PI) / 4, [x, y] = [4.4 * k * Math.cos(a), 4.4 * k * Math.sin(a)]; return painted(T.own, put(own(disc(0.7 * k + 0.1, R, R + 1.8 * k, 10).translate([x, 0, y]))), 'trim'); })];
}
/** A pipe out from a tank with a valve in it: it stands on a web under its whole length. */
function valve(T: Tools, [x, y]: Vec2, z: number, long: number): Manifold {
  const { k } = T, h = 8 * k, rad = 3 * k, run = (r: number, a: number, b: number, web: number) => T.union(T.sweep(circleOf([0, h], r, 40), X, Z, [x, y, z], [0, -1, 0], a, b), T.sweep(rect(-web, 0, web, h - r * 0.5), X, Z, [x, y, z], [0, -1, 0], a, b)), flange = (a: number) => run(4.9 * k, a, a + Math.max(0.95, 1.3 * k), 3.6 * k);
  const mid = long * 0.55, stem = [x, y - mid] as Vec2, top = z + h + 12 * k, rim = Math.max(0.95, k);
  return coat(T.own, T.union(run(rad, 0, long, rad * 0.72), flange(0), flange(long - 1.3 * k), flange(mid - 6 * k), flange(mid + 4.7 * k), run(4.2 * k, mid - 4 * k, mid + 4 * k, 3 * k), drum(T, stem, 2.4 * k, 2.4 * k, z + h, z + h + 6 * k), drum(T, stem, thick(1.1, 0.8), thick(1.1, 0.8), z + h, top), accent(T.own, turned(T, stem, 'round', [[0, top - 4.6 * k], [0.7 * k, top - 4.6 * k], [4.6 * k, top - 0.3 * k], [4.6 * k, top + 0.8 * k], [4.6 * k - rim, top + 0.8 * k], [4.6 * k - rim, top + 0.1 * k], [1.2 * k, top + 0.1 * k], [1.2 * k, top + 1.2 * k], [0, top + 1.2 * k]]), 'yellow')));
}
/** Tanks that lie down along x, one behind the other. */
function lyingTanks(t: StorageTank, p: ReturnType<typeof tankPlan>, names: readonly string[]): PlainPart[] {
  const { k, R, f, axis } = p, [sx, sy] = p.shift, H = t.height, list: PlainPart[] = [], d = headHigh(R), wide = 6 * k, saddles = Math.max(2, Math.round(H / (90 * k)) + 1), post = 2.3 * k, tk = thick(2, 1.4);
  const xs = Array.from({ length: saddles }, (_, i) => sx - H / 2 + H * (0.14 + (0.72 * i) / (saddles - 1))), walk = axis + R + 4 * k, w = 6.5 * k, w0 = sx - H * 0.34, w1 = sx + H * 0.34, up = walk + p.deck;
  for (let j = 0; j < t.count; j++) {
    const y = sy + j * (t.width + t.gap), n = t.count > 1 ? ' ' + (j + 1) : '', id = '-' + (j + 1), say = names.length ? names[j % names.length] : '', back = j * 14;
    /** From standing on its end to lying along x: up becomes right. */
    const lay = (T: Tools, s: Manifold) => T.own(T.own(s.rotate([0, 90, 0])).translate([sx - H / 2, y, axis]));
    const bands = hoopsAt(0, H, t.bands, 1.4 * k, joints(0, H)), high = say ? fitHeight(say, H * 0.42, R * 0.62) : 0, bx = sx - H * 0.08;
    const shells = shellParts([0, 0], R, 0, H, 'shell' + id, 'Tank' + n, { kind: t.walls, wear: t.wear }, (T, a, b) => bands.filter((z) => z >= a - 0.01 && z < b - 0.1 && Math.abs(z - H * 0.92) > 9 * k && !xs.some((q) => Math.abs(q - (sx - H / 2) - z - 0.7 * k) < wide / 2 + 1.8 * k)).map((z) => hoop(T, [0, 0], 'round', () => R, z, 1.4 * k, 0.45 * k, Math.abs(z - a) < 0.01)), [], [0, 0, 0], 'open');
    list.push(...shells.map((q, i): PlainPart => ({ ...q, pose: RIGHT, apart: [i * 12 - 6, back, 12], make: (T) => lay(T, q.make(T)) })));
    for (const s of [0, 1])
      list.push({
        id: 'head' + id + (s ? '-right' : '-left'), name: 'Domed end' + n + (s ? ', right' : ', left'), role: 'wall', pose: s ? RIGHT : LEFT, apart: [s ? 26 : -26, back, 12],
        make: (T) => {
          const rim = 1.6 * k, line: Ring = [[0, 0.05], [R, 0.05], [R, rim], ...Array.from({ length: 14 }, (_, q): Vec2 => { const a = ((q + 1) * Math.PI) / 28; return [(R - 0.6 * k) * Math.cos(a), rim + (d - rim) * Math.sin(a)]; })];
          const dome = T.union(turned(T, [0, 0], 'round', line), painted(T.own, turned(T, [0, 0], 'round', [[0, d - 2 * k], [3.4 * k, d - 2 * k], [3.4 * k, d + 0.4 * k], [2.8 * k, d + k], [0, d + k]]), 'door'));
          return s ? T.own(lay(T, dome).translate([H, 0, 0])) : T.own(T.own(dome.rotate([0, -90, 0])).translate([sx - H / 2, y, axis]));
        },
      });
    xs.forEach((x, i) =>
      list.push({
        id: 'saddle' + id + '-' + (i + 1), name: 'Saddle' + n + ' ' + (i + 1), role: 'buildingBase', pose: RIGHT, apart: [0, back, -2],
        make: (T) => {
          // Lying on its side: a web with a thicker edge all round and ribs up it.
          const a = R * 0.86, top = axis - R * 0.42, plan = T.own(T.poly([[y - a - 2 * k, f + 0.05], [y + a + 2 * k, f + 0.05], [y + a + 2 * k, f + 3 * k], [y + a, top], [y - a, top], [y - a - 2 * k, f + 3 * k]]).subtract(T.poly(circleOf([y, axis], R + 0.15, 96)))), edge = 1.9 * k, inner = T.own(plan.offset(-edge, 'Miter', 2));
          const ribs = [-0.55, 0, 0.55].map((q) => T.poly(rect(y + q * a - 0.9 * k, f, y + q * a + 0.9 * k, axis))), pits = T.own(inner.subtract(T.own(T.wasm.CrossSection.union(ribs)))), solid = T.sweep(plan, Y, Z, [x - wide / 2, 0, 0], X, 0, wide);
          return pits.isEmpty() ? solid : T.minus(solid, T.sweep(pits, Y, Z, [x - wide / 2, 0, 0], X, wide * 0.55, wide + 1));
        },
      }),
    );
    // The name on a board against its side.
    if (high > 2.5) {
      const bw = textWidth(say, high) + 5 * k, bh = high + 4 * k, bt = thick(1.6, 1.1);
      list.push({ id: 'board' + id, name: 'Name board' + n, role: 'door', pose: FRONT, apart: [0, back - 22, 10], make: (T) => T.union(T.box(bx - bw / 2, y - R - 0.7 * k - bt, axis - bh / 2, bx + bw / 2, y - R - 0.7 * k, axis + bh / 2), painted(T.own, T.own(T.own(T.own(textFlat(T, say, high).extrude(bt * 0.5 + 0.4)).rotate([90, 0, 0])).translate([bx - textWidth(say, high) / 2, y - R - 0.7 * k - bt + 0.4, axis - high / 2])), 'trim')) });
    }
    list.push({
      id: 'manhole' + id, name: 'Manhole' + n, role: 'frame', pose: 'down', apart: [10, back, 24],
      make: (T) => {
        // It prints on its lid.
        const x = sx + H * 0.42, a = Math.min(6 * k, H * 0.055), top = axis + R + 7 * k, on: Vec2 = [x, y], turret = T.union(drum(T, on, a * 0.82, a * 0.82, axis + R * 0.5, top - 1.6 * k), turned(T, on, 'round', [[0, top - 4 * k], [a * 0.8, top - 4 * k], [a, top - 2.6 * k], [a, top], [0, top]])), lid = Array.from({ length: 8 }, (_, q) => T.box(-0.6 * k, -a - 0.4 * k, top - 2.6 * k, 0.6 * k, -a * 0.7, top).rotate([0, 0, q * 45])).map(T.own).map((q) => T.own(q.translate([x, y, 0])));
        return coat(T.own, T.minus(T.union(turret, ...lid), T.sweep(circleOf([y, axis], R + 0.05, 96), Y, Z, O, X, x - 30 * k, x + 30 * k)));
      },
    });
    // Over it a walkway on brackets that sit on the shell, and a manhole beside it.
    const holds = Math.max(2, Math.round((w1 - w0) / (55 * k)) + 1), tb = thick(2.8, 1.8);
    for (let i = 0; i < holds; i++) {
      const x = w0 + 3 * k + ((w1 - w0 - 6 * k - tb) * i) / (holds - 1);
      list.push({ id: 'bracket' + id + '-' + (i + 1), name: 'Walkway bracket' + n + ' ' + (i + 1), role: 'frame', pose: RIGHT, apart: [0, back, 24], make: (T) => { const cs = T.own(T.poly([[y - w, walk - 0.05], [y - w * 1.5, axis + R * 0.8], [y + w * 1.5, axis + R * 0.8], [y + w, walk - 0.05]]).subtract(T.poly(circleOf([y, axis], R + 0.6 * k, 96)))); return coat(T.own, T.sweep(cs, Y, Z, [x, 0, 0], X, 0, tb)); } });
    }
    const decks = halves(w0, w1), rails = halves(w0, w1);
    decks.forEach(([a, b], i) => list.push({ id: 'walkway' + id + half(decks, i).id, name: 'Walkway' + n + half(decks, i).name, role: 'floor', pose: 'up', apart: [i * 8, back, 34], make: (T) => gratingDeck(T, [a + (i ? 0.03 : 0), y - w, b - (i < decks.length - 1 ? 0.03 : 0), y + w], walk, up) }));
    if (t.railing !== 'none') rails.forEach(([a, b], i) => list.push({ id: 'rail' + id + half(rails, i).id, name: 'Railing of the walkway' + n + half(rails, i).name, role: 'frame', pose: REAR, apart: [i * 8, back + 14, 36], make: (T) => steelRail(T, t.railing, { len: b - a - 0.06, height: 16 * k, band: p.deck + 0.6 * k, thick: tk, post }, [-1, 0, 0], FRONT, [b - 0.03, y + w + 0.05 + tk, walk]) }));
  }
  if (p.ladder) list.push(...ladderParts(t.stair, { foot: [w1 - p.L.wide / 2 - k, sy - R - 1.2 * k, f + 0.05], angle: 0, long: up + 12 * k - f }));
  return list;
}
export type { Pose, StairPlace };
