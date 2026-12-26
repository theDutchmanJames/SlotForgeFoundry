// The towers of a works yard, each kit made of settings: a water tower on
// four lattice legs that lean in, a cooling tower whose shell narrows to a
// waist, and a gasholder, a drum that rises in a ring of columns. Shells print
// standing in sections, frames, ladders and girders flat (tall-shapes.ts, steelwork.ts).
import { WALL_TEXTURES, WEAR_LIMITS, painted } from './building-texture.ts';
import { STACK_PAINT } from './chimney-stack.ts';
import { hoopsAt, joints, lidOf, ringOn, ringParts, roofTop, roundRoof, shellParts } from './industry-kinds.ts';
import { barRing } from './lattice.ts';
import { checkText, fitHeight } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, drum, halves, rect, spoke, thick } from './plain-shapes.ts';
import { coat, gusset, rivet, rivetRow, section, sheet, steelSheet, type Sheet } from './steelwork.ts';
import { LADDERS, LEAN, about, bevelled, clean, dressed, hollow, hoop, ladderParts, ladderSize, lettersOn, lipOf, lug, outOf, paintedZones, slabs, spigot, storeysOf, turned, wallOf } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const BRACES: [string, string][] = [['cross', 'Crossed'], ['zigzag', 'Zigzag'], ['k', 'K-shaped']];
/** Two legs that lean towards each other and what holds them apart, up a sheet from v0 to v1; `at`: how far the outside of a leg is from the middle. */
function leaning(s: Sheet, at: (v: number) => number, v0: number, v1: number, style: string, post: number, edge: number) {
  const k = detailScale(), from = v0, all = v1 - v0, bar = thick(2, 1.3), n = Math.max(1, Math.round(all / (2.1 * at(from + all / 2)))), cell = all / n, mid = (v: number) => at(v) - post / 2;
  for (const q of [-1, 1]) section(s, [q * mid(v0 - 9), v0 - 9], [q * mid(v1 + 9), v1 + 9], post, edge);
  for (let j = 0; j <= n; j++) {
    const v = from + j * cell, last = j === n;
    const foot = Math.abs(v - v0) < 0.6 ? v + post * 0.35 : Math.abs(v - v1) < 0.6 ? v - post * 0.35 : v, h = mid(foot), w = Math.abs(foot - v) > 0.1 ? post * 0.7 : bar * 1.3;
    s.full.push(rect(-h, foot - w / 2, h, foot + w / 2));
    if (last) continue;
    const a = mid(v) - post * 0.2, b = mid(v + cell) - post * 0.2, up = v + cell, size = Math.min(a * 0.32, 7 * k);
    if (style === 'cross') {
      s.bars.push(barRing([-a, v], [b, up], bar), barRing([a, v], [-b, up], bar));
      const m = v + (cell * a) / (a + b), z = 2.1 * bar;
      s.plates.push([[-z, m], [0, m - z], [z, m], [0, m + z]]);
      s.rivets.push([0, m]);
    } else if (style === 'zigzag') s.bars.push(j % 2 ? barRing([a, v], [-b, up], bar) : barRing([-a, v], [b, up], bar));
    else { s.bars.push(barRing([-a, v], [0, up], bar), barRing([a, v], [0, up], bar)); s.plates.push([[-3 * bar, up], [3 * bar, up], [bar, up - 2.6 * bar], [-bar, up - 2.6 * bar]]); s.rivets.push([0, up - bar]); }
    for (const q of [-1, 1]) for (const [y, dv] of [[v + w * 0.4, 1], [up - bar * 0.6, -1]] as const) gusset(s, [q * (mid(y) - post * 0.45), y], -q, dv, size);
  }
}

type WaterTower = { kind: string; height: number; width: number; tank: number; legsWider: number; frames: string; bottom: string; roof: string; bands: number; railing: string; ladder: string; riser: boolean; walls: string; text: string; wear: number };
function waterPlan(t: WaterTower) {
  const k = detailScale(), R = t.width / 2, f = thick(3.6), foot = f + 4 * k, zt = f + t.height, ft = thick(4, 2.4), h1 = R * 0.72, h0 = h1 * (1 + t.legsWider / 100), post = thick(5, 3), rise = zt - foot, s = (h0 - h1) / rise, lean = Math.atan(s), at = (z: number) => h0 - s * (z - foot);
  const tiers = halves(foot, zt, 0.44), deck = thick(3.4, 2.2), Rd = R + (t.railing === 'none' ? 3 : 10) * k, zb = zt + deck, ztop = zb + t.tank, L = ladderSize(t.ladder), pad = h0 + 6 * k, left = t.ladder === 'none' ? pad : Math.max(pad, Rd + L.out + 2 * k), reach = Math.max(left, pad, Rd), y = Math.max(pad, Rd);
  return { k, R, f, foot, zt, ft, h0, h1, post, s, lean, at, tiers, deck, Rd, zb, ztop, L, pad, left, reach, y, right: Math.max(pad, Rd), a: Math.max(2.6, 3.2 * k) };
}
export const waterTower = plainKind<WaterTower>({
  kind: 'watertower',
  title: 'Water tower',
  hint: 'A round tank on four lattice legs that lean in. A walkway runs round its foot, with a railing and a ladder up to it. The legs are four flat frames that print lying down; the tank prints standing, its round bottom upside down.',
  defaults: { kind: 'watertower', height: 150, width: 72, tank: 58, legsWider: 45, frames: 'cross', bottom: 'bowl', roof: 'cone', bands: 4, railing: 'bars', ladder: 'cage', riser: true, walls: 'plain', text: '', wear: 0 },
  limits: { height: [40, 330], width: [36, 112], tank: [20, 180], legsWider: [0, 90], bands: [0, 14], wear: WEAR_LIMITS },
  counts: ['bands', 'legsWider'],
  fields: [
    ['height', 'Height of the legs'], ['width', 'Width of the tank'], ['tank', 'Height of the tank'], ['legsWider', 'Legs wider at the foot'], ['frames', 'Bracing', BRACES], ['bottom', 'Under the tank', [['bowl', 'A bowl'], ['cone', 'A cone'], ['none', 'Flat']]], ['riser', 'A pipe down the middle'],
    ['roof', 'Roof', [['cone', 'Pointed'], ['dome', 'Domed'], ['flat', 'Nearly flat']]], ['bands', 'Hoops'], ['railing', 'Walkway', [['none', 'No walkway'], ['bars', 'With a railing']]], ['ladder', 'Ladder', LADDERS], ['walls', 'Tank of', WALL_TEXTURES], ['text', 'Lettering'], ['wear', 'Wear and rust'],
  ],
  check(t) {
    checkText(t.text, 'Water tower, the lettering');
    const p = waterPlan(t);
    if (p.s > 0.45) throw Error('Water tower: legs this low cannot stand so far out. Make them higher, or less wide at the foot.');
    if (t.ladder !== 'none' && p.h0 > p.Rd - 0.8 * p.k) throw Error('Water tower: its legs stand out where the ladder goes. Take at most ' + Math.max(0, Math.floor(((p.Rd - 0.8 * p.k) / p.h1 - 1) * 100)) + ' % wider at the foot, or no ladder.');
  },
  footprint: (t) => { const p = waterPlan(t); return [-0.5, -0.5, p.reach + p.right + 0.5, 2 * p.y + 0.5]; },
  feet: (t) => { const p = waterPlan(t); return [rect(p.reach - p.left, p.y - p.pad, p.reach + p.pad, p.y + p.pad)]; },
  parts(t) {
    const p = waterPlan(t), { k, R, f, foot, zt, ft, post, at, lean, zb, ztop, a } = p, c: Vec2 = [p.reach, p.y], list: PlainPart[] = [], edge = thick(1.1, 0.8), cos = Math.cos(lean), sin = Math.sin(lean), up = (z: number) => (z - foot) / cos, into = ft / cos;
    for (const q of slabs([c[0] - p.left, c[1] - p.pad, c[0] + p.pad, c[1] + p.pad]))
      list.push({
        id: 'slab' + q.id, name: 'Foundation' + q.name, role: 'buildingBase', pose: 'up', apart: q.apart,
        make: (T) => {
          const h = p.h0, w = 7 * k, blocks = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => { const x = c[0] + sx * (h - post / 2), y = c[1] + sy * (h - post / 2); return bevelled(T, x - w, y - w, x + w, y + w, f - 0.3, foot, 0.7 * k); }));
          return q.cut(T, T.union(bevelled(T, c[0] - p.left, c[1] - p.pad, c[0] + p.pad, c[1] + p.pad, 0, f, 0.8 * k), ...blocks, ...(t.riser ? [painted(T.own, hoop(T, c, 'round', () => a + 0.5 * k, f - 0.2, 2 * k + 0.2, 2 * k, true), 'trim')] : [])));
        },
      });
    p.tiers.forEach(([z0, z1], i) => {
      const n = p.tiers.length, more = n > 1 ? ', part ' + (i + 1) + ' of ' + n : '', id = n > 1 ? '-' + (i + 1) : '', plate = n > 1 && i ? 0.05 : 0;
      for (const [j, [name, pose]] of ([['front', FRONT], ['back', REAR], ['left', LEFT], ['right', RIGHT]] as const).entries()) {
        const side = j > 1, out: Vec3 = [pose[0] * cos, pose[1] * cos, sin], along: Vec3 = side ? Y : X, v0 = up(z0) + 0.05 + plate, v1 = up(z1) - 0.05;
        list.push({
          id: 'legs-' + name + id, name: 'Legs, ' + name + more, role: 'frame', pose: out, apart: [pose[0] * 20, pose[1] * 20, i * 12],
          make: (T) => {
            const s = sheet(), high = rivet().high, // A side one is measured at its face, which leans over its back: there it is nearest the front one.
              h = (v: number) => (side ? at(foot + v * cos + ft * sin) - into - 0.2 : at(foot + v * cos));
            leaning(s, h, v0, v1, t.frames, side ? post * 0.62 : post, edge);
            const e = h(v0) + 5, up3: Vec3 = [-pose[0] * sin, -pose[1] * sin, cos], origin: Vec3 = [c[0] + pose[0] * (p.h0 - (ft + 0.02) / cos), c[1] + pose[1] * (p.h0 - (ft + 0.02) / cos), foot];
            const made = steelSheet(T, s, ft - high, along, up3, origin, out, { within: [-e, v0, e, v1], wear: t.wear, seed: i * 4 + j });
            return T.own(made.trimByPlane(Z, z0 + 0.02 + plate).trimByPlane([0, 0, -1], -(z1 - 0.05)));
          },
        });
      }
    });
    // Under the tank a round floor, its edge a walkway of grating.
    list.push({
      id: 'deck', name: 'Round floor', role: 'frame', pose: 'up', apart: [0, 0, 24],
      make: (T) => {
        const disc = turned(T, c, 'round', [[0, zt], [p.Rd, zt], [p.Rd, zb - 0.5 * k], [p.Rd - 0.5 * k, zb], [0, zb]]), w = p.Rd - R - 4.4 * k, n = Math.round((2 * Math.PI * (R + 2 * k)) / (3.4 * k + 0.6)), slots = w > 2 ? Array.from({ length: n }, (_, j) => spoke(T, c, (j * 360) / n, R + 2.2 * k, R + 2.2 * k + w, Math.max(0.9, 1.9 * k), zt - 1, zb + 1)) : [];
        const kept = slots.filter((_, j) => j % 6);
        return coat(T.own, T.union(kept.length ? T.minus(disc, ...kept) : disc, ringOn(T, c, R, zb)));
      },
    });
    const drop = t.bottom === 'none' ? 0 : Math.min(p.h1 * 0.72, t.height * 0.3), rb = p.h1 - into - 1.2 * k, zr = zt - 0.05 - drop;
    if (drop) list.push({
      id: 'bowl', name: 'Bottom of the tank', role: 'wall', pose: 'down', apart: [0, 0, 8],
      make: (T) => {
        const z = zt - 0.05, line: Ring = [[0, z], [rb, z], [rb, z - 1.6 * k]];
        for (let q = 1; q <= 14; q++) { const w = (q * Math.PI) / 28; line.push(t.bottom === 'cone' ? [rb + (a + 1.6 * k - rb) * (q / 14), z - 1.6 * k - (drop - 1.6 * k) * (q / 14)] : [Math.max(rb * Math.cos(w), a + 1.6 * k), z - 1.6 * k - (drop - 1.6 * k) * Math.sin(w)]); }
        line.push([0, zr]);
        const seams = Array.from({ length: 8 }, (_, q) => spoke(T, c, q * 45, 0, rb, 0.9 * k + 0.2, zr, z)), over = turned(T, c, 'round', line.map(([x, y], q): Vec2 => [x && q > 1 ? x + 0.45 * k : x, y]));
        return T.union(turned(T, c, 'round', line), T.own(T.union(...seams).intersect(over)));
      },
    });
    if (t.riser) storeysOf(f, zr).forEach(([z0, z1], i, all2) => {
      const n = all2.length, r = () => a;
      list.push({
        id: 'riser' + (n > 1 ? '-' + (i + 1) : ''), name: 'Pipe down the middle' + (n > 1 ? ', section ' + (i + 1) + ' of ' + n : ''), role: 'frame', pose: 'up', apart: [0, 0, i * 12],
        make: (T) => {
          const low = z0 + (i ? 0 : 2 * k + 0.05), top = z1 - (i === n - 1 ? 0.05 : 0), collars = [low, ...hoopsAt(low, top, Math.max(1, Math.round((top - low) / (45 * k))), 2 * k, []), top - 1.8 * k];
          const body = T.union(turned(T, c, 'round', [[0, low], [a, low], [a, top], [0, top]]), ...collars.map((z, q) => hoop(T, c, 'round', r, z, 1.8 * k, 1.2 * k, !q)));
          return coat(T.own, i < n - 1 ? T.union(body, turned(T, c, 'round', [[0, top - 0.3], [a * 0.5, top - 0.3], [a * 0.5, top + 2.4 * k], [0, top + 2.4 * k]])) : i ? T.minus(body, turned(T, c, 'round', [[0, low - 1], [a * 0.5 + 0.2, low - 1], [a * 0.5 + 0.2, low + 2.6 * k], [0, low + 2.6 * k + a * 0.6]])) : body);
        },
      });
      if (n > 1 && i && i < n - 1) { const last = list.at(-1)!, make = last.make; last.make = (T) => T.minus(make(T), turned(T, c, 'round', [[0, z0 - 1], [a * 0.5 + 0.2, z0 - 1], [a * 0.5 + 0.2, z0 + 2.6 * k], [0, z0 + 2.6 * k + a * 0.6]])); }
    });
    const cuts = joints(zb, ztop), high = t.text ? fitHeight(t.text, R * 1.9, Math.min(24 * k, t.tank * 0.4)) : 0, zw = zb + t.tank * 0.52, bands = hoopsAt(zb + 3 * k, ztop - 2 * k, t.bands, 1.5 * k, cuts).filter((z) => !high || z > zw + high / 2 + 0.6 * k || z + 1.5 * k < zw - high / 2 - 0.4 * k);
    list.push(...shellParts(c, R, zb, ztop, 'shell', 'Tank', { kind: t.walls, wear: t.wear }, (T, z0, z1, first) => {
      const r = () => R, on = first ? [painted(T.own, hoop(T, c, 'round', r, z0, 2.4 * k, 0.9 * k, true), 'door')] : [];
      for (const z of bands) if (z >= z0 - 0.01 && z < z1 - 0.1) on.push(painted(T.own, hoop(T, c, 'round', r, z, 1.5 * k, 0.6 * k, Math.abs(z - z0) < 0.01), 'door'));
      if (high > 2.5 && zw >= z0 && zw < z1) on.push(painted(T.own, lettersOn(T, c, 'round', r, t.text, high, zw, 0, Math.max(0.45, 0.6 * k)), 'trim'));
      return on;
    }, [], [0, 0, 36]));
    const cap = Math.max(3 * k, R * 0.14), crown = roofTop(R, ztop, t.roof, 1.8 * k) + (t.roof === 'flat' ? 4 * k : 2.4 * k);
    list.push({ id: 'roof', name: 'Roof', role: 'roof', pose: 'up', apart: [0, 0, 60], make: (T) => roundRoof(T, c, R, ztop + 0.05, t.roof, 1.8 * k, cap, crown, 16) });
    if (t.railing !== 'none') list.push(...ringParts('ring', 'Round railing of the walkway', c, p.Rd - 0.5 * k, zb + 0.05, 15 * k, t.ladder === 'none' ? [] : [[270, p.L.wide + 0.6]], [0, 0, 44]));
    if (t.ladder !== 'none') {
      list.push(...ladderParts(t.ladder, { foot: [c[0] - p.Rd - 0.05, c[1], f + 0.05], angle: 270, long: zb + 13 * k - f }));
      list.push(...ladderParts('plain', { foot: [c[0] + R + 1.8 * k + 0.05, c[1], zb + 0.05], angle: 90, long: t.tank + lidOf(R) + 3 * k, id: 'topladder', apart: 12 }).map((q) => ({ ...q, name: q.name.replace('Ladder', 'Ladder on the tank') })));
    }
    return list;
  },
  about: (t, fmt) => 'A tank ' + fmt(t.width) + ' mm wide on legs ' + fmt(t.height) + ' mm high.',
  steps: (t) => ['Glue the four frames of the legs on the blocks of the foundation: the left and the right one go between the front and the back one.' + (waterPlan(t).tiers.length > 1 ? ' The upper frames stand on the lower ones.' : ''), ...(t.bottom !== 'none' ? ['Glue the bottom of the tank under the middle of the round floor' + (t.riser ? ', its pipe under it' : '') + ', and the floor on the legs.'] : ['Glue the round floor on the legs' + (t.riser ? ', the pipe under its middle' : '') + '.']), 'Glue the tank over the ring on the floor, and its roof on top, the edge of the shell in the groove.', ...(t.railing !== 'none' ? ['Glue the railing on the edge of the floor.'] : []), ...(t.ladder !== 'none' ? ['Stand the ladder on the foundation against the edge of the floor, and the short one on the floor against the tank.'] : [])],
  printing: 'Tank, roof and floors print standing, the bottom of the tank upside down, legs and ladders flat; no supports.',
});

type CoolingTower = { kind: string; width: number; height: number; waist: number; mouth: number; open: number; legs: number; ribCount: number; railing: boolean; paint: string; walls: string; text: string; wear: number };
function coolingPlan(t: CoolingTower) {
  const k = detailScale(), f = thick(3.6), r0 = t.width / 2, rt = t.waist / 2, r1 = t.mouth / 2, H = f + t.height, zl = f + t.open, zw = f + t.height * 0.74, low = r0 > rt ? (zw - f) / Math.sqrt((r0 / rt) ** 2 - 1) : 1e9, high = r1 > rt ? (H - zw) / Math.sqrt((r1 / rt) ** 2 - 1) : 1e9;
  const at = (z: number) => rt * Math.sqrt(1 + ((z - zw) / (z < zw ? low : high)) ** 2), pitch = (2 * Math.PI * r0) / t.legs, sections = storeysOf(zl, H), pad = r0 + 7 * k;
  return { k, f, r0, H, zl, zw, at, pitch, sections, pad, slope: Math.max(rt / low, rt / high) };
}
export const coolingTower = plainKind<CoolingTower>({
  kind: 'coolingtower',
  title: 'Cooling tower',
  hint: 'The large round tower of a power station: its shell narrows to a waist and opens again at the top, on a ring of crossed legs over a basin. The shell prints standing, in rings that locate into each other.',
  defaults: { kind: 'coolingtower', width: 130, height: 190, waist: 76, mouth: 84, open: 22, legs: 20, ribCount: 40, railing: true, paint: 'none', walls: 'plain', text: '', wear: 0 },
  limits: { width: [50, 136], height: [60, 420], waist: [30, 130], mouth: [30, 136], open: [14, 60], legs: [8, 48], ribCount: [0, 80], wear: WEAR_LIMITS },
  counts: ['legs', 'ribCount'],
  fields: [
    ['height', 'Height'], ['width', 'Width at the foot'], ['waist', 'Width at the waist'], ['mouth', 'Width at the top'], ['open', 'Height of the legs'], ['legs', 'Pairs of legs'], ['ribCount', 'Ribs'], ['railing', 'A railing round the top'], ['paint', 'Painted', STACK_PAINT], ['walls', 'Shell of', WALL_TEXTURES], ['text', 'Lettering'], ['wear', 'Wear'],
  ],
  check(t) {
    checkText(t.text, 'Cooling tower, the lettering');
    if (t.waist > Math.min(t.width, t.mouth) + 1e-6) throw Error('Cooling tower: the waist is its narrowest place. Make it no wider than the foot and the top.');
    const p = coolingPlan(t), need = Math.ceil((2 * Math.PI * p.r0) / (1.35 * t.open));
    if (t.height < 3 * t.open) throw Error('Cooling tower: its legs are too high for it. Make them lower, or the tower higher.');
    if (p.pitch > 1.35 * t.open + 1e-6) throw Error('Cooling tower: legs this low stand closer together. Take at least ' + need + ' pairs, or make them higher.');
    if (p.pitch < 4 * thick(1.6, 1.2)) throw Error('Cooling tower: there is no room for so many legs. Take at most ' + Math.floor((2 * Math.PI * p.r0) / (4 * thick(1.6, 1.2))) + ' pairs.');
    if (p.slope > 0.8) throw Error('Cooling tower: it narrows too fast to print. Make it higher, or the waist wider.');
  },
  footprint: (t) => { const p = coolingPlan(t); return [-0.5, -0.5, 2 * p.pad + 0.5, 2 * p.pad + 0.5]; },
  parts(t) {
    const p = coolingPlan(t), { k, f, H, zl, at, pitch, r0 } = p, c: Vec2 = [p.pad, p.pad], list: PlainPart[] = [], zs = (z0: number, z1: number) => Array.from({ length: 9 }, (_, j) => z0 + ((z1 - z0) * (j + 1)) / 10);
    for (const q of slabs([0, 0, 2 * p.pad, 2 * p.pad]))
      list.push({
        id: 'basin' + q.id, name: 'Basin' + q.name, role: 'buildingBase', pose: 'up', apart: q.apart,
        make: (T) => {
          const rim = T.minus(turned(T, c, 'round', [[0, 0], [p.pad, 0], [p.pad, f + 4 * k], [p.pad - 0.6 * k, f + 4.6 * k], [0, f + 4.6 * k]]), drum(T, c, p.pad - thick(2.6, 1.8), p.pad - thick(2.6, 1.8), f, f + 20 * k, 96));
          return q.cut(T, T.union(rim, spigot(T, c, 'round', at, f)));
        },
      });
    list.push({
      id: 'legs', name: 'Ring of legs', role: 'wall', pose: 'up', apart: [0, 0, 12],
      make: (T) => {
        const own = T.own, high = t.open, lw = Math.max(thick(1.6, 1.2) * 1.25, pitch * 0.15), top = high - Math.max(1.4, 2.6 * k), a = pitch / 2 - lw / 2, foot = Math.max(1, 1.4 * k), tight = (Math.PI * at(zl)) / t.legs, b0 = foot + top * (1 - (tight - lw) / a), rise = 1.12, bm = Math.min(top - 0.5, (top / rise + (a * b0) / top) / (a / top + 1 / rise)), a2 = (top - bm) / rise;
        const cut = (ring: Ring, angle: number) => own(own(T.sweep(ring, X, Z, O, [0, -1, 0], at(zl) - 9, r0 + 9).rotate([0, 0, angle])).translate([c[0], c[1], f])), cuts: Manifold[] = [];
        for (let j = 0; j < t.legs; j++) {
          cuts.push(cut([[-a, foot], [a, foot], [0, top]], (j * 360) / t.legs));
          if (a2 > 0.4 && bm > b0 + 0.3) cuts.push(cut([[0, b0], [a2, bm], [0, top], [-a2, bm]], ((j + 0.5) * 360) / t.legs));
        }
        const body = turned(T, c, 'round', [[0, f], ...[0, 0.25, 0.5, 0.75, 1].map((q): Vec2 => [at(f + q * high), f + q * high]), [0, zl]]);
        // The shell narrows as it rises: the legs stand closer together at their heads.
        const line = hollow(T, c, 'round', at, [f, zl], true, 2.4, [0.25, 0.5, 0.75].map((q) => f + q * high));
        return clean(T, T.union(T.minus(body, line, ...cuts), spigot(T, c, 'round', at, zl)));
      },
    });
    const n = p.sections.length, cap = Math.min(40 * k, t.height * 0.22), zones: Vec2[] = t.paint === 'top' ? [[H - cap, H + 1]] : t.paint === 'stripes' ? [0, 2, 4].map((j): Vec2 => [H - (cap * (j + 1)) / 5, j ? H - (cap * j) / 5 : H + 1]) : [];
    const spot = p.sections.map(([a, b], i) => ({ i, z: Math.min(p.zw, (a + b) / 2 + (b - a) * 0.1), high: b - a })).reduce((m, q) => (Math.abs(q.z - p.zw) < Math.abs(m.z - p.zw) ? q : m)), size = t.text ? fitHeight(t.text, at(spot.z) * 1.8, Math.min(30 * k, spot.high * 0.5)) : 0;
    p.sections.forEach(([z0, z1], i) => list.push({
      id: 'shell-' + (i + 1), name: 'Shell' + (n > 1 ? ', ring ' + (i + 1) + ' of ' + n : ''), role: 'wall', pose: 'up', apart: [0, 0, 26 + i * 14],
      make: (T) => {
        const { own } = T, last = i === n - 1, mids = zs(z0, z1), letters = i === spot.i && size > 2.5;
        let body = dressed(T, c, 'round', at, [z0, z1], wallOf(at(z1)), { kind: t.walls, wear: t.wear, keep: letters ? [{ angle: 0, wide: at(spot.z) * 1.9, z: [spot.z - size, spot.z + size] }] : [] }, mids);
        if (t.ribCount) {
          // Drawn upright, then bent in with the shell; they end below the rim.
          const end = last ? z1 - 5 * k : z1, wide = Math.min(1.3 * k + 0.2, (at(p.zw) * Math.PI) / t.ribCount), all = T.union(...Array.from({ length: t.ribCount }, (_, j) => spoke(T, c, (j * 360) / t.ribCount, 60, 100 + 60 * k / at(p.zw), (wide * 100) / at(p.zw), z0, end)));
          const zone = letters ? T.minus(all, T.sweep([[0, 0], ...[-1, -0.5, 0, 0.5, 1].map((q) => about([0, 0], q * 57, 400))].map(([x, y]): Vec2 => [x + c[0], y + c[1]]), X, Y, O, Z, spot.z - size * 0.72, spot.z + size * 0.78)) : all;
          body = T.union(body, own(own(zone.refineToLength(Math.max(4, (z1 - z0) / 12))).warp((q) => { const s = at(q[2]) / 100; q[0] = c[0] + (q[0] - c[0]) * s; q[1] = c[1] + (q[1] - c[1]) * s; })));
        }
        // The lines the shell was cast in: grooves that follow it, their upper side steep enough where it flares.
        const step = 12 * k, lines: Manifold[] = [];
        if (t.walls === 'plain') for (let z = zl + step; z < z1 - 3 * k; z += step) if (z > z0 + 2.5 * k && !(last && z > z1 - 7 * k)) {
          const flare = Math.max(0, at(z + 1) - at(z)), up = 0.4 / (0.9 - Math.min(flare, 0.7)), low = 0.45, far = at(z) + 9;
          if (flare < 0.65) lines.push(turned(T, c, 'round', [[at(z) - 0.3, z], [at(z - low) + 0.1, z - low], [far, z - low], [far, z + up], [at(z + up) + 0.1, z + up]]));
        }
        if (lines.length) body = T.minus(body, ...lines);
        if (last) body = T.union(body, painted(own, hoop(T, c, 'round', at, z1 - 3.4 * k, 3.4 * k, 2 * k), 'trim'));
        if (letters) body = T.union(body, painted(own, lettersOn(T, c, 'round', at, t.text, size, spot.z, 0, Math.max(0.45, 0.7 * k)), 'trim'));
        body = T.minus(paintedZones(T, body, zones), hollow(T, c, 'round', at, [z0, z1], !last, 2.4, mids));
        return clean(T, last ? body : T.union(body, spigot(T, c, 'round', at, z1)));
      },
    }));
    if (t.railing) list.push(...ringParts('ring', 'Round railing of the top', c, at(H) + 1.6 * k, H + 0.05, 9 * k, [], [0, 0, 40 + n * 14]));
    return list;
  },
  about: (t, fmt) => 'A cooling tower ' + fmt(t.height) + ' mm high, ' + fmt(t.width) + ' mm wide at its foot and ' + fmt(t.waist) + ' mm at its waist.',
  steps: (t) => ['Glue the ring of legs over the ring in the basin.', 'Glue the rings of the shell on top, each over the ring of the one below.', ...(t.railing ? ['Glue the railing on the rim.'] : [])],
  printing: 'Everything prints standing, as it is put together; no supports.',
});

type Gasholder = { kind: string; width: number; height: number; columns: number; tiers: number; frames: string; lifts: number; risen: number; walls: string; text: string; wear: number };
function gasPlan(t: Gasholder) {
  const k = detailScale(), n = t.columns, Ro = t.width / 2, ft = thick(4, 2.4), half = Math.PI / n, apo = Ro * Math.cos(half), f = thick(4.4, 3.2), groove2 = Math.min(1.6 * k, f * 0.35), z0 = f - groove2 + 0.05, H = f + t.height, Rd = apo - ft - 5.4 * k, step = Math.max(3.6 * k, 3), least = lipOf() + (step + 1.8) / LEAN + 1.5, lifts = Math.max(1, Math.min(t.lifts, Math.floor((t.height - 16 * k) / least))), each = (t.height - 16 * k) / lifts;
  const show = 9 * k + ((t.height - 16 * k - 9 * k) * t.risen) / 100, shown = Math.min(lifts, Math.max(1, Math.ceil((show - least) / each - 1e-6))), pad = Ro + 6 * k;
  // As many lifts as have room to stand on one another; one that has only just come up shows with the one above it. From the top down: every lift that is up stands out whole, the lowest as far as it has risen.
  const rows = Array.from({ length: shown }, (_, j) => { const up = shown - 1 - j, b = f + show - up * each, a = j ? b - each : f; return { a, b, R: Rd - j * step }; });
  return { k, n, Ro, ft, half, apo, f, groove2, z0, H, Rd, step, rows, pad, chord: 2 * apo * Math.tan(half) };
}
export const gasholder = plainKind<Gasholder>({
  kind: 'gasholder',
  title: 'Gasholder',
  hint: 'A ring of iron columns with girders between them, and in it a drum of riveted plates that rises and sinks: set how far it is up. Each bay of the ring is a flat frame that prints lying down, half a column at each side; the drum prints standing.',
  defaults: { kind: 'gasholder', width: 150, height: 130, columns: 12, tiers: 3, frames: 'cross', lifts: 2, risen: 60, walls: 'plain', text: '', wear: 0 },
  limits: { width: [70, 220], height: [50, 330], columns: [6, 20], tiers: [1, 5], lifts: [1, 3], risen: [0, 100], wear: WEAR_LIMITS },
  counts: ['columns', 'tiers', 'lifts', 'risen'],
  fields: [
    ['width', 'Width of the ring'], ['height', 'Height of the columns'], ['columns', 'Columns'], ['tiers', 'Rows of girders'], ['frames', 'Between them', [...BRACES, ['none', 'Nothing']]], ['lifts', 'Sections of the drum'], ['risen', 'How far it is up'], ['walls', 'Drum of', WALL_TEXTURES], ['text', 'Lettering on the drum'], ['wear', 'Wear and rust'],
  ],
  check(t) {
    checkText(t.text, 'Gasholder, the lettering');
    const p = gasPlan(t);
    if (p.chord < 16 * p.k) throw Error('Gasholder: there is no room for so many columns. Take fewer, or make the ring wider.');
    if (2 * p.Rd > 180) throw Error('Gasholder: its drum has to fit the plate in one piece. Make the ring at most ' + Math.floor((t.width - (2 * p.Rd - 180)) * 10) / 10 + ' mm wide.');
    if (p.Rd - (t.lifts - 1) * p.step < 12 * p.k) throw Error('Gasholder: there is no room for the drum. Make the ring wider, or take fewer sections.');
    if (t.height / t.tiers < 14 * p.k) throw Error('Gasholder: there is no room for so many rows of girders. Take fewer, or make the columns higher.');
  },
  footprint: (t) => { const p = gasPlan(t); return [-0.5, -0.5, 2 * p.pad + 0.5, 2 * p.pad + 0.5]; },
  parts(t) {
    const p = gasPlan(t), { k, n, ft, f, H, z0, half: h, apo } = p, c: Vec2 = [p.pad, p.pad], list: PlainPart[] = [], lost = ft * Math.tan(h) * 0.4, post = thick(3, 2) + 2 * lost, edge = thick(1, 0.85) + lost, chord = p.chord, pieces = halves(z0, H + 3 * k, 0.5), high = Math.min(8 * k, (t.height / t.tiers) * 0.34), bar = thick(1.8, 1.2);
    const ring = (T: Tools, r: number) => T.poly(Array.from({ length: n }, (_, j): Vec2 => about(c, (j * 360) / n, r / Math.cos(h))));
    for (const q of slabs([0, 0, 2 * p.pad, 2 * p.pad]))
      list.push({
        id: 'base' + q.id, name: 'Base' + q.name, role: 'buildingBase', pose: 'up', apart: q.apart,
        make: (T) => {
          const disc = turned(T, c, 'round', [[0, 0], [p.pad, 0], [p.pad, f - 0.8 * k], [p.pad - 0.8 * k, f], [0, f]]), slot = T.sweep(T.own(ring(T, apo + 0.15).subtract(ring(T, apo - ft - 0.2))), X, Y, O, Z, f - p.groove2, f + 1);
          return q.cut(T, T.union(T.minus(disc, slot), ringOn(T, c, p.rows[0].R, f)));
        },
      });
    // A bay: half a column at each side, girders between them.
    const levels = Array.from({ length: t.tiers }, (_, j) => f + (t.height * (j + 1)) / t.tiers);
    for (let j = 0; j < n; j++) {
      const angle = ((j + 0.5) * 360) / n, out = outOf(angle), along: Vec3 = [-out[1], out[0], 0], mid = about(c, angle, apo - ft);
      pieces.forEach(([a, b], i) => list.push({
        id: 'bay-' + (j + 1) + (pieces.length > 1 ? '-' + (i + 1) : ''), name: 'Bay ' + (j + 1) + (pieces.length > 1 ? ', part ' + (i + 1) + ' of ' + pieces.length : ''), role: 'frame', pose: out, apart: [out[0] * 22, out[1] * 22, i * 10],
        make: (T) => {
          const s = sheet(), w = chord / 2 - 0.08, inner = w - post;
          for (const q of [-1, 1]) {
            section(s, [q * (w - post / 2), z0], [q * (w - post / 2), H + 3 * k], post, edge);
            // Its foot and its head, stepped.
            s.full.push(rect(Math.min(q * w, q * (w - post - 1.6 * k)), z0, Math.max(q * w, q * (w - post - 1.6 * k)), f + 3 * k), rect(Math.min(q * w, q * (w - post - 0.9 * k)), H + 0.6 * k, Math.max(q * w, q * (w - post - 0.9 * k)), H + 3 * k));
          }
          let low = f + 3 * k;
          levels.forEach((z, q) => {
            const top = q === t.tiers - 1 ? H : z, g0 = top - high, m = Math.max(2, Math.round((2 * inner) / high)), cell = (2 * inner) / m;
            s.full.push(rect(-inner - 0.1, g0, inner + 0.1, g0 + bar), rect(-inner - 0.1, top - bar, inner + 0.1, top));
            if (high > 4 * bar) for (let u = 0; u < m; u++) { const l = -inner + u * cell; s.bars.push(u % 2 ? barRing([l, top - bar], [l + cell, g0 + bar], bar * 0.85) : barRing([l, g0 + bar], [l + cell, top - bar], bar * 0.85)); }
            else s.webs.push(rect(-inner - 0.1, g0, inner + 0.1, top));
            for (const v of [g0 + bar / 2, top - bar / 2]) rivetRow(s, [-inner + bar, v], [inner - bar, v], 5 * k);
            if (t.frames !== 'none' && g0 - low > 8 * k) {
              const x = inner + post * 0.3, tall = g0 - low;
              if (t.frames === 'k') s.bars.push(barRing([-x, low], [0, g0 + bar / 2], bar), barRing([x, low], [0, g0 + bar / 2], bar));
              else { s.bars.push(barRing(q % 2 ? [x, low] : [-x, low], q % 2 ? [-x, g0] : [x, g0], bar)); if (t.frames === 'cross') { s.bars.push(barRing(q % 2 ? [-x, low] : [x, low], q % 2 ? [x, g0] : [-x, g0], bar)); const y = low + tall / 2, z2 = 2.1 * bar; s.plates.push([[-z2, y], [0, y - z2], [z2, y], [0, y + z2]]); s.rivets.push([0, y]); } }
            }
            const size = Math.min(inner * 0.4, 6 * k);
            for (const d of [-1, 1]) { gusset(s, [d * inner, g0 + 0.05], -d, -1, size); if (q < t.tiers - 1) gusset(s, [d * inner, top - 0.05], -d, 1, size); }
            low = top;
          });
          for (const [, v] of pieces.slice(0, -1)) for (const q of [-1, 1]) s.plates.push(rect(q * (w - post / 2) - post / 2, v - 4 * k, q * (w - post / 2) + post / 2, v + 4 * k));
          const made = steelSheet(T, s, ft - rivet().high, along, Z, [mid[0], mid[1], 0], out, { within: [-w - 1, a + (i ? 0.03 : 0), w + 1, b - (i < pieces.length - 1 ? 0.03 : 0)], wear: t.wear, seed: j * 3 + i });
          // Its two sides cut to the middle of the ring, so that the bays meet.
          const e = (0.06 / apo) * (180 / Math.PI), wedge = T.sweep([about(c, angle, 1), about(c, angle - (h * 180) / Math.PI + e, apo * 1.5), about(c, angle + (h * 180) / Math.PI - e, apo * 1.5)], X, Y, O, Z, -1, H + 99);
          return clean(T, T.own(made.intersect(wedge)));
        },
      }));
    }
    const say = t.text, tallest = p.rows.reduce((m, q, i) => (q.b - q.a > p.rows[m].b - p.rows[m].a + 0.1 ? i : m), 0);
    p.rows.forEach(({ a, b, R }, i) => {
      const lift = p.rows.length > 1 ? ', section ' + (i + 1) : '', size = say && i === tallest ? fitHeight(say, R * 1.4, Math.min(22 * k, (b - a) * 0.45)) : 0, zw = (a + b) / 2, m = Math.max(1, Math.round((b - a) / (13 * k))), bands = hoopsAt(a, b - 3 * k, m, 1.1 * k, joints(a, b)).slice(0, 40), last = i === p.rows.length - 1, plates = Math.max(8, Math.round((2 * Math.PI * R) / (26 * k)));
      const parts = shellParts(c, R, a, b, 'drum-' + (i + 1), 'Drum' + lift, { kind: t.walls, wear: t.wear, keep: size ? [{ angle: 0, wide: R * 1.5, z: [zw - size * 0.7, zw + size * 0.7] }] : [] }, (T, z1, z2, first) => {
        const r = () => R, on: Manifold[] = [], free = (z: number) => !size || Math.abs(z + 0.5 * k - zw) > size / 2 + 1.2 * k;
        if (first && b - a > 6 * k) on.push(hoop(T, c, 'round', r, z1, 1.6 * k, 0.8 * k, true));
        if (t.walls === 'plain') {
          for (const z of bands) if (free(z) && z > z1 + 2 * k && z < z2 - 3 * k) on.push(hoop(T, c, 'round', r, z, 1.1 * k, 0.4 * k));
          const rows = [a, ...bands, b];
          for (let q = 0; q < rows.length - 1; q++) {
            const lo = Math.max(z1, rows[q]), hi = Math.min(z2, rows[q + 1] + 0.3);
            if (hi - lo > 1 && (!size || hi < zw - size / 2 - k || lo > zw + size / 2 + k)) for (let u = 0; u < plates; u++) on.push(spoke(T, c, ((u + (q % 2) / 2) * 360) / plates, R - 0.5, R + 0.36 * k, 1.1 * k, lo, hi));
          }
        }
        // Round its top the cup, with a guide at each column.
        if (z2 > b - 0.01 && b - a > 8.5 * k) {
          on.push(painted(T.own, hoop(T, c, 'round', r, b - 2.6 * k, 2.6 * k, 1.3 * k), 'door'));
          for (let j = 0; j < n; j++) on.push(painted(T.own, lug(T, c, r, (j * 360) / n, b - 3 * k, 3.4 * k, 3.6 * k, 3 * k), 'door'));
        }
        if (size > 2.5 && zw >= z1 && zw < z2) on.push(painted(T.own, lettersOn(T, c, 'round', r, say, size, zw, 0, Math.max(0.45, 0.6 * k)), 'trim'));
        return on;
      }, [], [0, 0, 10 + i * 14], last ? 'roof' : p.rows[i + 1].R);
      list.push(...parts);
    });
    const { b, R } = p.rows.at(-1)!;
    list.push({ id: 'roof', name: 'Top of the drum', role: 'roof', pose: 'up', apart: [0, 0, 24 + p.rows.length * 14], make: (T) => roundRoof(T, c, R, b + 0.05, 'low', Math.max(0.9, 1.1 * k), 3.4 * k, roofTop(R, b, 'low', 0) + 2.6 * k, 24) });
    return list;
  },
  about: (t, fmt) => 'A gasholder of ' + t.columns + ' columns ' + fmt(t.height) + ' mm high, ' + fmt(t.width) + ' mm across, its drum ' + Math.round(t.risen) + '% up.',
  steps: () => ['Stand the bays in the groove of the base, side against side all the way round, their rivets outwards, and glue them.', 'Glue the drum over the ring on the base, a narrower section over the ring on the one below it, and its top on it, the edge of the shell in the groove. Turn its guides towards the columns.'],
  printing: 'The bays print flat on their backs, the drum, its top and the base standing; no supports.',
});
