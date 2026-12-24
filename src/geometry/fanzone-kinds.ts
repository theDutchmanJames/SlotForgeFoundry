// Kits round the track for the crowd and the evening: floodlight towers, a
// Ferris wheel, dodgems, a row of toilet cabins, stacked containers, and
// fences and gates for a farm. x across, y away from the front, z up. Nothing
// needs supports: frames print flat, boxes standing or upside down.
import { painted } from './building-texture.ts';
import { barRing } from './lattice.ts';
import { checkText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, board, drum, half, halves, rect, thick, words } from './plain-shapes.ts';
import { RAILING_STYLES, type RailingStyle } from './railing-panel.ts';
import { detailScale } from './thickness.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const flat = (T: Tools, rings: Ring[]): CrossSection => T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r))));
const circle = ([u, v]: Vec2, r: number, n = 48): Ring => Array.from({ length: n }, (_, j): Vec2 => [u + r * Math.cos((j * 2 * Math.PI) / n), v + r * Math.sin((j * 2 * Math.PI) / n)]);

type FloodTower = { kind: string; height: number; width: number; rows: number; count: number; ladder: boolean; railing: string };
export const floodTower = plainKind<FloodTower>({
  kind: 'floodtower',
  title: 'Floodlight tower',
  hint: 'A square lattice mast with a bank of floodlights at the top, a platform under it and a ladder up the back. A model without wiring. All of the mast prints flat; a tall one comes in pieces, the front and back cut at another height than the sides.',
  defaults: { kind: 'floodtower', height: 240, width: 26, rows: 3, count: 5, ladder: true, railing: 'bars' },
  limits: { height: [100, 420], width: [16, 44], rows: [1, 5], count: [2, 8] },
  counts: ['rows', 'count'],
  fields: [['height', 'Height of the mast'], ['width', 'Width of the mast'], ['rows', 'Rows of lamps'], ['count', 'Lamps in a row'], ['ladder', 'A ladder up the back'], ['railing', 'Railing of the platform', RAILING_STYLES]],
  footprint: (t) => { const k = detailScale(), b = Math.max(t.width / 2 + 11 * k, (t.count * 13 * k) / 2 + 3 * k); return [t.width / 2 - b, -12 * k, t.width / 2 + b, t.width + 11 * k]; },
  feet: (t) => { const e = 10 * detailScale(); return [rect(-e, -e, t.width + e, t.width + e)]; },
  parts(t) {
    const k = detailScale(), W = t.width, H = t.height, m = thick(3, 2), b = thick(1.8, 1.4), f = thick(4), list: PlainPart[] = [], z0 = f - f * 0.6 + 0.1, bay = W * 0.95, n = Math.max(2, Math.round((H - z0) / bay)), p = (H - z0 - m) / n;
    // A side of the mast: two legs, a bar at every bay and a brace across it, each the other way round.
    const lattice = (T: Tools, u0: number, u1: number, from: number, to: number, joins: number[], legs: boolean) => {
      const rings: Ring[] = [];
      if (legs) rings.push(rect(u0, z0, u0 + m, H), rect(u1 - m, z0, u1, H)); else rings.push(rect(u0, z0, u0 + b, H), rect(u1 - b, z0, u1, H));
      for (let j = 0; j <= n; j++) { const z = z0 + j * p; rings.push(rect(u0, z, u1, z + b)); if (j < n) rings.push(barRing(j % 2 ? [u1 - b / 2, z + b / 2] : [u0 + b / 2, z + b / 2], j % 2 ? [u0 + b / 2, z + p + b / 2] : [u1 - b / 2, z + p + b / 2], b)); }
      for (const z of joins) rings.push(rect(u0, z - m, u1, z + m));
      return T.own(flat(T, rings).intersect(T.poly(rect(u0 - 1, from, u1 + 1, to))));
    };
    list.push({
      id: 'foot', name: 'Foot', role: 'buildingBase', pose: 'up', apart: [0, 0, -14],
      make: (T) => { const e = 9 * k; return T.minus(T.union(T.box(-e, -e, 0, W + e, W + e, f), ...[[-e + 3 * k, -e + 3 * k], [W + e - 3 * k, -e + 3 * k], [-e + 3 * k, W + e - 3 * k], [W + e - 3 * k, W + e - 3 * k]].map((q) => drum(T, q as Vec2, 1.6 * k, 1.6 * k, f - 0.1, f + 1.4 * k, 6))), T.minus(T.box(-0.15, -0.15, f * 0.4, W + 0.15, W + 0.15, f + 9), T.box(m + 0.15, m + 0.15, 0, W - m - 0.15, W - m - 0.15, f + 10))); },
    });
    for (const [q, name, pose] of [[0, 'Front', FRONT], [1, 'Back', REAR]] as const) for (const [c, [a, e]] of halves(z0, H, 0.55).entries()) {
      const cuts = halves(z0, H, 0.55), h = half(cuts, c);
      list.push({ id: 'mast-' + name.toLowerCase() + h.id, name: name + ' of the mast' + h.name, role: 'frame', pose, apart: [0, q ? 14 : -14, c * 10], make: (T) => T.sweep(lattice(T, 0, W, a, e, cuts.slice(1).map(([z]) => z), true), X, Z, O, Y, q ? W - m : 0, q ? W : m) });
    }
    for (const [q, name, pose] of [[0, 'Left', LEFT], [1, 'Right', RIGHT]] as const) for (const [c, [a, e]] of halves(z0, H, 0.45).entries()) {
      const cuts = halves(z0, H, 0.45), h = half(cuts, c);
      list.push({ id: 'mast-' + name.toLowerCase() + h.id, name: name + ' of the mast' + h.name, role: 'frame', pose, apart: [q ? 14 : -14, 0, c * 10], make: (T) => T.sweep(lattice(T, m + 0.1, W - m - 0.1, a, e, cuts.slice(1).map(([z]) => z), false), Y, Z, O, X, q ? W - m : 0, q ? W : m) });
    }
    // The bank: lamps with a deep rim on a board in front of the top of the mast.
    const s = 13 * k, bw = t.count * s + 3 * k, bh = t.rows * s + 3 * k, top = H + 6 * k, y = -0.1, d = thick(2.4);
    list.push({
      id: 'lamps', name: 'Bank of lamps', role: 'door', pose: FRONT, apart: [0, -30, 20],
      make: (T) => {
        const x0 = W / 2 - bw / 2, z1 = top - bh, lamps: Manifold[] = [], rims: Manifold[] = [];
        for (let i = 0; i < t.count; i++) for (let j = 0; j < t.rows; j++) {
          const c: Vec2 = [x0 + 1.5 * k + (i + 0.5) * s, z1 + 1.5 * k + (j + 0.5) * s];
          rims.push(T.sweep(T.own(T.poly(circle(c, s * 0.44)).subtract(T.poly(circle(c, s * 0.36)))), X, Z, O, Y, y - d - 2.6 * k, y - d + 0.05));
          lamps.push(T.sweep(circle(c, s * 0.36 + 0.05), X, Z, O, Y, y - d - 0.8 * k, y - d + 0.05));
        }
        return T.union(T.box(x0, y - d, z1, x0 + bw, y, top), ...rims, painted(T.own, T.union(...lamps), 'trim'));
      },
    });
    const zp = top - bh - 5 * k, out = 7 * k, spec = { band: 1.6 * k, thick: thick(1.8, 1.4), height: 14 * k, post: 2.4 * k, tab: 1.2, style: t.railing as RailingStyle };
    if (zp > H * 0.3) {
      const rail = (T: Tools) => T.railing({ from: [-out, W + out], dir: [1, 0], len: W + 2 * out, inward: [0, -1], z: zp + thick(2.6), inset: 1.2, spec });
      for (const q of [0, 1])
        list.push({
          id: 'deck-' + (q + 1), name: 'Platform, ' + (q ? 'back' : 'front'), role: 'buildingBase', pose: 'up', apart: [0, q ? 26 : -20, 10],
          // Two halves round the mast, the join over its middle.
          make: (T) => { const plate = T.minus(T.box(-out, q ? W / 2 + 0.05 : -out, zp, W + out, q ? W + out : W / 2 - 0.05, zp + thick(2.6)), T.box(-0.2, -0.2, zp - 1, W + 0.2, W + 0.2, zp + 9)); return q ? T.minus(plate, ...rail(T).pockets) : plate; },
        });
      list.push({ id: 'rail', name: 'Platform railing', role: 'frame', pose: REAR, apart: [0, 36, 16], make: (T) => rail(T).panel });
    }
    if (t.ladder) {
      const high = zp > H * 0.3 ? zp - 0.05 : H, cuts = halves(f + 0.05, high);
      for (const [c, [a, e]] of cuts.entries()) {
        const h = half(cuts, c), w = 5.6 * k, r = thick(1.4, 1.2);
        list.push({
          id: 'ladder' + h.id, name: 'Ladder' + h.name, role: 'frame', pose: REAR, apart: [0, 22, c * 10],
          make: (T) => { const rings = [rect(W / 2 - w, a, W / 2 - w + r, e), rect(W / 2 + w - r, a, W / 2 + w, e)], steps = Math.max(2, Math.round((e - a) / (6 * k))); for (let j = 0; j < steps; j++) { const z = a + ((j + 0.5) * (e - a)) / steps; rings.push(rect(W / 2 - w, z - r / 2, W / 2 + w, z + r / 2)); } return T.sweep(flat(T, rings), X, Z, O, Y, W + 0.1, W + 0.1 + thick(2)); },
        });
      }
    }
    return list;
  },
  about: (t, fmt) => 'A floodlight mast ' + fmt(t.height) + ' mm high with ' + t.rows * t.count + ' lamps. A model: it has no wiring.',
  printing: 'The mast, lamps and ladder print flat, the foot and the platform as they stand; no supports.',
  steps: (t) => ['Glue the four sides of the mast together in the groove of its foot' + (t.height > 185 ? '; the joints of the front and back lie at another height than those of the sides.' : '.'), 'Glue the platform round the mast from both sides and push its railing in.', 'Glue the lamps to the front of the top' + (t.ladder ? ', and the ladder to the back.' : '.')],
});

type FerrisWheel = { kind: string; diameter: number; count: number; gondola: number; text: string };
export const ferrisWheel = plainKind<FerrisWheel>({
  kind: 'ferriswheel',
  title: 'Ferris wheel',
  hint: 'A big wheel with striped gondolas that swing on their pins, on two pairs of legs. The wheel turns on its axle if you do not glue it there. The two sides of the wheel print flat; larger than the plate, each comes in four quarters with plates over the joints.',
  defaults: { kind: 'ferriswheel', diameter: 210, count: 12, gondola: 26, text: 'BIG WHEEL' },
  limits: { diameter: [120, 225], count: [6, 18], gondola: [16, 40] },
  counts: ['count'],
  fields: [['diameter', 'Width of the wheel'], ['count', 'Gondolas'], ['gondola', 'Width of a gondola'], ['text', 'Name on the front']],
  check: (t) => { checkText(t.text, 'The name'); if (t.count * 25 * detailScale() > Math.PI * t.diameter) throw Error('Ferris wheel: too many gondolas for its width: at most ' + Math.floor((Math.PI * t.diameter) / (25 * detailScale())) + '.'); },
  footprint: (t) => { const k = detailScale(), r = t.diameter / 2 + 14 * k; return [-r, -t.gondola / 2 - 22 * k, r, t.gondola / 2 + 22 * k]; },
  feet: (t) => { const k = detailScale(), r = t.diameter * 0.29 + 8 * k; return [rect(-r, -t.gondola / 2 - 21 * k, r, t.gondola / 2 + 21 * k)]; },
  parts(t) {
    const k = detailScale(), R = t.diameter / 2, n = t.count, w = thick(2.6, 1.8), g = t.gondola / 2 + 1.2 * k, base = thick(3.4), hub = base + R + 26 * k, pin = Math.max(1.3, 1.4 * k), axle = Math.max(2, 3 * k), rimAt = R - 3 * k, list: PlainPart[] = [], c0: Vec2 = [0, hub];
    const place = (j: number): Vec2 => { const a = ((j + 0.5) * 2 * Math.PI) / n; return [Math.sin(a) * rimAt, hub + Math.cos(a) * rimAt]; };
    // One side of the wheel: two hoops with a zigzag between them, a spoke to every pin, a hub.
    const wheel = (T: Tools) => {
      const inner = R - 15 * k, b = thick(1.7, 1.4), m = n * 2, hoop = (ro: number, ri: number) => T.own(T.poly(circle(c0, ro, 120)).subtract(T.poly(circle(c0, ri, 120))));
      const rings: Ring[] = [], at = (r: number, a: number): Vec2 => [Math.sin(a) * r, hub + Math.cos(a) * r];
      for (let j = 0; j < n; j++) {
        const a = ((j + 0.5) * 2 * Math.PI) / n;
        rings.push(barRing(at(0, 0), at(rimAt, a), thick(2, 1.6)), circle(at(rimAt, a), pin + 2 * k + 0.4, 24));
      }
      for (let j = 0; j < m; j++) { const a = (j * 2 * Math.PI) / m, e = ((j + 1) * 2 * Math.PI) / m; rings.push(barRing(at(j % 2 ? rimAt : inner, a), at(j % 2 ? inner : rimAt, e), b)); }
      const solid = T.own(T.wasm.CrossSection.union([flat(T, [...rings, circle(c0, 11 * k)]), hoop(R - 1.6 * k, R - 4.4 * k), hoop(inner + 1.2 * k, inner - 1.2 * k)]));
      return T.own(solid.subtract(flat(T, [circle(c0, axle + 0.3, 32), ...Array.from({ length: n }, (_, j) => circle(place(j), pin + 0.12, 20))])));
    };
    const big = 2 * (R - 1.6 * k) > 185, quarters = big ? [0, 1, 2, 3] : [0];
    // Cut as far from the pins as the plate allows: turned by up to 15 degrees.
    const off = (q: number) => Math.min(...[0, 1, 2, 3].map((c) => { const a = (((q + c * 90) * n) / 360) % 1; return Math.abs(a - 0.5); }));
    const turn = Array.from({ length: 16 }, (_, a) => a).reduce((best, a) => (off(a) > off(best) + 1e-6 ? a : best), 0), ray = (a: number, far: number): Vec2 => [Math.sin((a * Math.PI) / 180) * far, hub + Math.cos((a * Math.PI) / 180) * far];
    for (const q of [0, 1]) {
      const side = q ? 'back' : 'front', pose = q ? REAR : FRONT, face = q ? g + w + 0.05 : -g - w - 0.05, plate = thick(1.6), out = q ? face + plate : face - plate;
      for (const h of quarters)
        list.push({
          id: 'wheel-' + side + (big ? '-' + 'abcd'[h] : ''), name: 'Wheel, ' + side + (big ? ', quarter ' + (h + 1) : ''), role: 'frame', pose, apart: [big ? (h < 2 ? 6 : -6) : 0, q ? 30 : -30, big ? (h % 3 ? -6 : 6) : 0],
          make: (T) => {
            const cs = wheel(T), a = turn + h * 90, wedge = T.own(T.poly([c0, ray(a, R * 3), ray(a + 45, R * 3), ray(a + 90, R * 3)]).offset(-0.05, 'Miter', 2));
            return T.sweep(big ? T.own(cs.intersect(wedge)) : cs, X, Z, O, Y, q ? g : -g - w, q ? g + w : -g);
          },
        });
      list.push({
        id: 'hub-' + side, name: 'Hub plate, ' + side, role: 'door', pose, apart: [0, q ? 40 : -40, 0],
        make: (T) => T.sweep(T.own(T.poly(circle(c0, big ? 22 * k : 12 * k, 48)).subtract(T.poly(circle(c0, axle + 0.3, 32)))), X, Z, O, Y, Math.min(face, out), Math.max(face, out)),
      });
      // Over the joints in the rim.
      if (big)
        for (const h of quarters)
          list.push({ id: 'joint-' + side + '-' + (h + 1), name: 'Joint plate, ' + side + ' ' + (h + 1), role: 'door', pose, apart: [0, q ? 40 : -40, 0], make: (T) => T.sweep([barRing(ray(turn + h * 90, R - 16.2 * k), ray(turn + h * 90, R - 1.6 * k), 8 * k)][0], X, Z, O, Y, Math.min(face, out), Math.max(face, out)) });
    }
    const outer = g + w + thick(1.6) + 1.2 * k, leg = thick(4, 2.6), spread = t.diameter * 0.29;
    for (const q of [0, 1])
      for (const h of hub + 8 * k - base > 185 ? [0, 1] : [0]) {
        const long = hub + 8 * k - base > 185, cut = base + (hub - base) * (q ? 0.4 : 0.55);
        list.push({
          id: 'legs-' + (q ? 'back' : 'front') + (long ? '-' + 'ab'[h] : ''), name: 'Legs, ' + (q ? 'back' : 'front') + (long ? (h ? ', upper part' : ', lower part') : ''), role: 'frame', pose: q ? REAR : FRONT, apart: [0, q ? 50 : -50, h * 8],
          make: (T) => {
            const m = 6 * k, z = base - base * 0.5 + 0.1, rings: Ring[] = [barRing([-spread, z + 2], [0, hub], m), barRing([spread, z + 2], [0, hub], m), rect(-spread - 4 * k, z, -spread + 4 * k, z + 5 * k), rect(spread - 4 * k, z, spread + 4 * k, z + 5 * k), circle(c0, 8 * k, 32)];
            const at = (u: number) => spread * (1 - u), up = (u: number) => z + 2 + (hub - z - 2) * u;
            for (const u of [0.3, 0.62]) rings.push(rect(-at(u), up(u) - 1.6 * k, at(u), up(u) + 1.6 * k));
            rings.push(barRing([-at(0.02), up(0.02)], [at(0.3), up(0.3)], b2), barRing([at(0.02), up(0.02)], [-at(0.3), up(0.3)], b2), barRing([-at(0.3), up(0.3)], [at(0.62), up(0.62)], b2), barRing([at(0.3), up(0.3)], [-at(0.62), up(0.62)], b2));
            if (long) { const u = (cut - z - 2) / (hub - z - 2); rings.push(rect(-at(u) - 1, cut - 2 * k, at(u) + 1, cut + 2 * k)); }
            let cs = T.own(T.own(flat(T, rings).intersect(T.poly(rect(-R * 2, z, R * 2, 1999)))).subtract(T.poly(circle(c0, axle + 0.15, 32))));
            if (long) cs = T.own(cs.intersect(T.poly(h ? rect(-999, cut + 0.05, 999, 1999) : rect(-999, -9, 999, cut - 0.05))));
            return T.sweep(cs, X, Z, O, Y, q ? outer : -outer - leg, q ? outer + leg : -outer);
          },
        });
      }
    const b2 = thick(2, 1.6), end = outer + leg + 1 * k;
    // Round rods with a flat along one side, to print lying.
    const rod = (T: Tools, [x, z]: Vec2, r: number, y0: number, y1: number) => T.own(T.sweep(circle([x, z], r, 24), X, Z, O, Y, y0, y1).trimByPlane([0, 0, 1], z - r * 0.72));
    list.push({ id: 'axle', name: 'Axle', role: 'door', pose: 'up', apart: [0, 0, 60], make: (T) => rod(T, c0, axle, -end, end) });
    for (let j = 0; j < n; j++) {
      const [x, z] = place(j), out: Vec3 = [(x / R) * 20, 0, ((z - hub) / R) * 20 + 20];
      list.push({ id: 'pin-' + (j + 1), name: 'Pin ' + (j + 1), role: 'frame', pose: 'up', apart: [out[0], 60, out[2]], make: (T) => rod(T, [x, z], pin, -g - w + 0.05, g + w - 0.05) });
      list.push({
        id: 'gondola-' + (j + 1), name: 'Gondola ' + (j + 1), role: j % 2 ? 'wall' : 'door', pose: FRONT, apart: out,
        make: (T) => {
          // Its outline from the side of the wheel's front, as deep as it is wide: a tub, two posts and a round roof, on its back to print.
          const u = 8.5 * k, y0 = -t.gondola / 2 + 0.3 * k, y1 = -y0, tub = z - 17 * k, p = thick(1.6, 1.2), r0 = pin + 0.35, roof: Ring = [[x - u - 1 * k, z - 1.5 * k], [x + u + 1 * k, z - 1.5 * k], [x + u * 0.7, z + 3 * k], [x + r0 + 1.5 * k, z + r0 + 1.6 * k], [x - r0 - 1.5 * k, z + r0 + 1.6 * k], [x - u * 0.7, z + 3 * k]];
          const shell = T.own(flat(T, [[[x - u, tub + 9 * k], [x - u * 0.72, tub], [x + u * 0.72, tub], [x + u, tub + 9 * k]], rect(x - u, tub + 8 * k, x - u + p, z), rect(x + u - p, tub + 8 * k, x + u, z), roof, circle([x, z], r0 + 1.6 * k, 24)]).subtract(flat(T, [circle([x, z], r0, 24)])));
          const seat = T.sweep(rect(x - u + p, tub + 5.4 * k, x + u - p, tub + 9.1 * k), X, Z, O, Y, y0 - 1, y1 - thick(1.4));
          const stripe = painted(T.own, T.sweep(T.own(flat(T, [rect(x - u - 0.35 * k, tub + 6.4 * k, x + u + 0.35 * k, tub + 9 * k)]).subtract(T.poly(rect(x - u + p - 0.2, 0, x + u - p + 0.2, 999)))), X, Z, O, Y, y0, y1), 'trim');
          return T.union(T.minus(T.sweep(shell, X, Z, O, Y, y0, y1), seat), stripe);
        },
      });
    }
    const bx = spread + 8 * k, by = outer + leg + 5 * k, cuts = halves(-bx, bx);
    for (const [c, [a, e]] of cuts.entries()) {
      const h = half(cuts, c);
      list.push({
        id: 'base' + h.id, name: 'Base' + h.name, role: 'buildingBase', pose: 'up', apart: [c ? 6 : cuts.length > 1 ? -6 : 0, 0, -20],
        make: (T) => T.minus(T.box(a, -by, 0, e, by, base), ...[-1, 1].flatMap((q) => [-1, 1].map((s) => T.box(s * spread - 4 * k - 0.15, q > 0 ? outer - 0.15 : -outer - leg - 0.15, base * 0.5, s * spread + 4 * k + 0.15, q > 0 ? outer + leg + 0.15 : -outer + 0.15, base + 1)))),
      });
    }
    list.push({ id: 'landing', name: 'Landing', role: 'wall', pose: 'up', apart: [0, 0, -6], make: (T) => T.union(T.box(-spread * 0.6, -g - w * 0.4, base + 0.05, spread * 0.6, g + w * 0.4, base + 4 * k), T.box(-spread * 0.6 - 7 * k, -g - w * 0.4, base + 0.05, -spread * 0.6 + 0.1, g + w * 0.4, base + 2 * k), T.box(spread * 0.6 - 0.1, -g - w * 0.4, base + 0.05, spread * 0.6 + 7 * k, g + w * 0.4, base + 2 * k)) });
    if (t.text)
      list.push({ id: 'sign', name: 'Name board', role: 'door', pose: FRONT, apart: [0, -64, 0], make: (T) => { const wide = Math.min(spread * 1.3, 110 * k), z = base + (hub - base) * 0.3 - 7 * k, e = thick(1.6), y = -outer - leg - 0.05 - e; return board(T, [-wide / 2, z, wide / 2, z + 14 * k], y, e, t.text, true); } });
    return list;
  },
  about: (t, fmt) => 'A Ferris wheel ' + fmt(t.diameter) + ' mm across with ' + t.count + ' gondolas.',
  printing: 'The wheel, legs, gondolas and pins print lying, the base as it stands; no supports. Print the pins and the axle slowly, or use wire of the same thickness.',
  steps: () => [
    'Glue the sides of the wheel together: a large one from four quarters, with its hub plate over the middle and a joint plate over each joint in the rim.', 'Push the pins into the front of the wheel, hang a gondola on each and glue the back of the wheel on the pins. Keep glue off the gondolas: they swing.',
    'Stand the front legs in the base, put the axle through legs and wheel, and add the back legs. Glue the axle to the legs only and the wheel turns.', 'Glue the landing under the wheel and the name board on the legs.',
  ],
});

type Dodgems = { kind: string; width: number; depth: number; height: number; count: number; text: string };
export const dodgems = plainKind<Dodgems>({
  kind: 'dodgems',
  title: 'Dodgems',
  hint: 'A dodgem ride: a floor with a kerb round it, arcades on all four sides, a roof with a lettered board round its edge and as many little cars as you like. The arcades print flat.',
  defaults: { kind: 'dodgems', width: 170, depth: 120, height: 54, count: 6, text: 'DODGEMS' },
  limits: { width: [90, 180], depth: [70, 135], height: [34, 90], count: [0, 12] },
  counts: ['count'],
  fields: [['width', 'Width'], ['depth', 'Depth'], ['height', 'Height of the arcades'], ['count', 'Dodgem cars'], ['text', 'Name round the roof']],
  check: (t) => checkText(t.text, 'The name'),
  footprint: (t) => { const e = 7 * detailScale() + 1; return [-e, -e, t.width + e, t.depth + e]; },
  parts(t) {
    const k = detailScale(), W = t.width, D = t.depth, f = 6 * k, H = t.height, m = thick(2.6, 1.8), e = 3 * k, z1 = f + H, list: PlainPart[] = [], cuts = halves(-e, W + e);
    for (const [c, [a, b]] of cuts.entries()) {
      const h = half(cuts, c);
      list.push({
        id: 'floor' + h.id, name: 'Floor' + h.name, role: 'buildingBase', pose: 'up', apart: [c ? 6 : cuts.length > 1 ? -6 : 0, 0, -10],
        make: (T) => {
          const kerb = T.minus(T.box(m + 0.3, m + 0.3, f - 0.1, W - m - 0.3, D - m - 0.3, f + 2.4 * k), T.box(m + 0.3 + 4 * k, m + 0.3 + 4 * k, 0, W - m - 0.3 - 4 * k, D - m - 0.3 - 4 * k, 99)), joints: Manifold[] = [];
          for (let x = 20 * k; x < W - 9 * k; x += 20 * k) joints.push(T.box(x - 0.25, m + 5 * k, f - 0.4, x + 0.25, D - m - 5 * k, f + 0.05));
          for (let y = 20 * k; y < D - 9 * k; y += 20 * k) joints.push(T.box(m + 5 * k, y - 0.25, f - 0.4, W - m - 5 * k, y + 0.25, f + 0.05));
          const whole = T.minus(T.union(T.box(-e, -e, 0, W + e, D + e, f), painted(T.own, kerb, 'trim')), ...joints);
          return cuts.length > 1 ? T.own(whole.intersect(T.box(a, -99, -1, b - (c < cuts.length - 1 ? 0.1 : 0), D + 99, 999))) : whole;
        },
      });
    }
    // An arcade: round arches on posts, a sunk panel over each.
    const arcade = (T: Tools, u0: number, u1: number) => {
      const n = Math.max(2, Math.round((u1 - u0) / (34 * k))), p = (u1 - u0) / n, post = 4 * k, holes: Ring[] = [];
      for (let j = 0; j < n; j++) { const a = u0 + j * p + post / 2, b = a + p - post, r = (b - a) / 2, zc = Math.max(f + H * 0.35, z1 - 5 * k - r), ry = z1 - 5 * k - zc; holes.push([[a, f - 1], [b, f - 1], ...Array.from({ length: 25 }, (_, i): Vec2 => { const q = (i * Math.PI) / 24; return [a + r + r * Math.cos(q), zc + ry * Math.sin(q)]; })]); }
      return T.own(T.poly(rect(u0, f + 0.05, u1, z1)).subtract(flat(T, holes)));
    };
    const sidesX = halves(0, W);
    for (const [id, name, pose, q] of [['front', 'Front arcade', FRONT, 0], ['back', 'Back arcade', REAR, 1]] as const)
      for (const [c, [a, b]] of sidesX.entries()) {
        const h = half(sidesX, c);
        list.push({ id: id + h.id, name: name + h.name, role: 'frame', pose, apart: [c ? 6 : sidesX.length > 1 ? -6 : 0, q ? 20 : -20, 6], make: (T) => T.sweep(arcade(T, a, b - (c < sidesX.length - 1 ? 0.1 : 0)), X, Z, O, Y, q ? D - m : 0, q ? D : m) });
      }
    for (const [id, name, pose, q] of [['left', 'Left arcade', LEFT, 0], ['right', 'Right arcade', RIGHT, 1]] as const) list.push({ id, name, role: 'frame', pose, apart: [q ? 20 : -20, 0, 6], make: (T) => T.sweep(arcade(T, m + 0.1, D - m - 0.1), Y, Z, O, X, q ? W - m : 0, q ? W : m) });
    const roof = halves(-e, W + e);
    for (const [c, [a, b]] of roof.entries()) {
      const h = half(roof, c);
      list.push({
        id: 'roof' + h.id, name: 'Roof' + h.name, role: 'roof', pose: 'up', apart: [c ? 6 : roof.length > 1 ? -6 : 0, 0, 40],
        make: (T) => { const hull = (i: number, z: number): Vec3[] => [[-e + i, -e + i, z], [W + e - i, -e + i, z], [W + e - i, D + e - i, z], [-e + i, D + e - i, z]], z = z1 + 0.05, whole = T.own(T.wasm.Manifold.hull([...hull(0, z), ...hull(0, z + 2 * k), ...hull(Math.min(W, D) * 0.4, z + 16 * k)])); return roof.length > 1 ? T.own(whole.intersect(T.box(a, -99, 0, b - (c < roof.length - 1 ? 0.1 : 0), D + 99, 999))) : whole; },
      });
    }
    // The boards round the edge: letters between two rows of bulbs.
    const s = thick(1.6), high = 15 * k, zb = z1 - 3 * k, sign = (T: Tools, wide: number, say: string) => {
      const n = Math.max(4, Math.round(wide / (7 * k))), bulbs: Manifold[] = [];
      for (let j = 0; j < n; j++) for (const z of [zb + 1.7 * k, zb + high - 1.7 * k]) bulbs.push(T.sweep(circle([-wide / 2 + ((j + 0.5) * wide) / n, z], Math.max(0.6, 0.9 * k), 12), X, Z, O, Y, -0.8 * k, 0.05));
      return T.union(board(T, [-wide / 2, zb + 3 * k, wide / 2, zb + high - 3 * k], 0, s, say, true), painted(T.own, T.box(-wide / 2, 0, zb, wide / 2, s, zb + high), 'door'), painted(T.own, T.union(...bulbs), 'trim'));
    };
    const sides: [string, string, number, Vec2, number, Vec3][] = [['front', 'front', 0, [W / 2, -e - s - 0.1], W + 2 * e + 2 * s, [0, -30, 30]], ['right', 'right', 90, [W + e + s + 0.1, D / 2], D + 2 * e, [30, 0, 30]], ['back', 'back', 180, [W / 2, D + e + s + 0.1], W + 2 * e + 2 * s, [0, 30, 30]], ['left', 'left', 270, [-e - s - 0.1, D / 2], D + 2 * e, [-30, 0, 30]]];
    for (const [id, name, turn, at, wide, apart] of sides) {
      const pieces = halves(-wide / 2, wide / 2);
      for (const [c, [a, b]] of pieces.entries()) {
        const h = half(pieces, c), one = pieces.length === 1;
        list.push({ id: 'board-' + id + h.id, name: 'Board, ' + name + h.name, role: 'door', pose: [FRONT, RIGHT, REAR, LEFT][turn / 90], apart, make: (T) => { const whole = sign(T, wide, t.text), piece = one ? whole : T.own(whole.intersect(T.box(a, -9, 0, b - (c ? 0 : 0.1), 99, 999))); return T.own(T.own(piece.rotate([0, 0, turn])).translate([at[0], at[1], 0])); } });
      }
    }
    const cols = Math.max(1, Math.floor((W - 16 * k) / (30 * k))), rows = Math.max(1, Math.floor((D - 16 * k) / (30 * k))), most = Math.min(t.count, cols * rows);
    for (let j = 0; j < most; j++) {
      const i = Math.floor((j * cols * rows) / most), x = 8 * k + ((i % cols) + 0.5) * ((W - 16 * k) / cols), y = 8 * k + (Math.floor(i / cols) + 0.5) * ((D - 16 * k) / rows), turn = (j * 67) % 360;
      list.push({
        id: 'car-' + (j + 1), name: 'Dodgem ' + (j + 1), role: j % 2 ? 'wall' : 'door', pose: 'up', apart: [0, 0, 14],
        make: (T) => {
          const oval = (g: number): Ring => circle([0, 0], 1, 40).map(([u, v]): Vec2 => [u * (8.5 * k + g), v * (12 * k + g)]), z = f + 0.05;
          const bumper = painted(T.own, T.sweep(oval(0), X, Y, O, Z, z, z + 2.8 * k), 'trim'), body = T.own(T.wasm.Manifold.hull([...oval(-0.8 * k).map(([u, v]): Vec3 => [u, v, z + 2.7 * k]), ...oval(-1.6 * k).map(([u, v]): Vec3 => [u, v, z + 6 * k]), ...oval(-3 * k).filter(([, v]) => v < 0).map(([u, v]): Vec3 => [u, v, z + 8 * k])]));
          const pit = T.box(-5 * k, -2 * k, z + 3.4 * k, 5 * k, 6.5 * k, z + 20 * k), seat = T.box(-5.6 * k, 6 * k, z + 2.7 * k, 5.6 * k, 8.4 * k, z + 11 * k), rod = drum(T, [0, 9 * k], Math.max(0.8, 0.9 * k), Math.max(0.6, 0.6 * k), z + 2.7 * k, z + 26 * k, 12);
          return T.own(T.own(T.union(bumper, T.minus(body, pit), seat, rod).rotate([0, 0, turn])).translate([x, y, 0]));
        },
      });
    }
    return list;
  },
  about: (t, fmt) => 'A dodgem ride of ' + fmt(t.width) + ' × ' + fmt(t.depth) + ' mm with ' + t.count + ' cars.',
  printing: 'The arcades and boards print flat, the floor, roof and cars as they stand; no supports.',
  steps: () => ['Glue the four arcades round the kerb on the floor.', 'Put the cars in, then glue the roof on the arcades and the boards round its edge.'],
});

type Toilets = { kind: string; count: number; width: number; height: number };
export const toilets = plainKind<Toilets>({
  kind: 'toilets',
  title: 'Toilet cabins',
  hint: 'A row of portable toilet cabins, as many as you like, each with ribbed walls, a door with a latch, a rounded roof and a vent pipe. Every cabin is three parts.',
  defaults: { kind: 'toilets', count: 4, width: 34, height: 66 },
  limits: { count: [1, 12], width: [26, 48], height: [48, 86] },
  counts: ['count'],
  fields: [['count', 'Cabins'], ['width', 'Width of a cabin'], ['height', 'Height of the walls']],
  footprint: (t) => { const k = detailScale(), p = t.width + 6 * k; return [-2 * k, -5 * k, (t.count - 1) * p + t.width + 2 * k, t.width + 3 * k]; },
  parts(t) {
    const k = detailScale(), w = t.width, H = t.height, s = thick(2), m = 3.4 * k;
    return Array.from({ length: t.count }, (_, i): PlainPart[] => {
      const x0 = i * (w + 6 * k), x1 = x0 + w, n = ' ' + (i + 1), dz = 3 * k;
      return [
        {
          id: 'cabin-' + (i + 1), name: 'Cabin' + n, role: 'wall', pose: 'up', apart: [0, 0, 0],
          make: (T) => {
            // Open at the top; upright ribs on the sides and the back.
            const count = Math.max(3, Math.round((w - 2 * m) / (5 * k))), p = (w - 2 * m) / count, ribs: Manifold[] = [];
            for (let j = 0; j < count; j++) { const u = m + (j + 0.25) * p; ribs.push(T.box(x0 - 0.8 * k, u, dz, x0 + 0.1, u + p / 2, H), T.box(x1 - 0.1, u, dz, x1 + 0.8 * k, u + p / 2, H), T.box(x0 + u, w - 0.1, dz, x0 + u + p / 2, w + 0.8 * k, H)); }
            const skid = T.box(x0 - 1.4 * k, -1.4 * k, 0, x1 + 1.4 * k, w + 1.4 * k, dz);
            return T.union(skid, T.minus(T.union(T.box(x0, 0, dz - 0.1, x1, w, H), ...ribs), T.box(x0 + s, s, dz + s, x1 - s, w - s, H + 1), T.box(x0 + m, -1, dz + 0.8 * k, x1 - m, s + 1, H + 1)));
          },
        },
        {
          id: 'door-' + (i + 1), name: 'Door' + n, role: 'door', pose: FRONT, apart: [0, -20, 0],
          make: (T) => {
            const a = x0 + m + 0.2, b = x1 - m - 0.2, z0 = dz + 0.8 * k + 0.1, z1 = H - 0.1, d = Math.min(s, thick(2)), e = 2.6 * k, u = (a + b) / 2;
            const slats = [0, 1, 2].map((j) => T.box(u - 6 * k, -1, z1 - (5 + j * 2.6) * k - 1.2 * k, u + 6 * k, 0.8, z1 - (5 + j * 2.6) * k));
            const leaf = T.minus(T.box(a, 0, z0, b, d, z1), T.box(a + e, -1, z0 + e, b - e, 0.6 * k, z0 + (z1 - z0) * 0.42), T.box(a + e, -1, z0 + (z1 - z0) * 0.42 + e, b - e, 0.6 * k, z1 - 14 * k), ...slats);
            return T.union(leaf, painted(T.own, T.union(T.box(b - 2.4 * k, -1 * k, z0 + (z1 - z0) * 0.48, b - 0.8 * k, 0.05, z0 + (z1 - z0) * 0.58), T.sweep(circle([a + 5 * k, z0 + (z1 - z0) * 0.72], 1.8 * k, 24), X, Z, O, Y, -0.1, 0.6 * k + 0.6)), 'trim'));
          },
        },
        {
          id: 'roof-' + (i + 1), name: 'Roof' + n, role: 'roof', pose: 'up', apart: [0, 0, 20],
          make: (T) => {
            const o = 1.4 * k, ring: Ring = [[x0 - o, H + 0.05], [x1 + o, H + 0.05], ...Array.from({ length: 21 }, (_, j): Vec2 => { const q = (j * Math.PI) / 20; return [(x0 + x1) / 2 + (w / 2 + o) * Math.cos(q), H + 0.05 + 2 * k + 5.5 * k * Math.sin(q)]; })];
            const c: Vec2 = [x0 + w * 0.24, w * 0.76];
            return T.union(T.sweep(ring, X, Z, O, Y, -o, w + o), painted(T.own, T.union(drum(T, c, 1.6 * k, 1.6 * k, H + 1, H + 17 * k, 24), drum(T, c, 1.6 * k, 2.6 * k, H + 14.6 * k, H + 15.8 * k, 24), drum(T, c, 2.6 * k, 2.6 * k, H + 15.8 * k, H + 17 * k, 24)), 'trim'));
          },
        },
      ];
    }).flat();
  },
  about: (t, fmt) => t.count + ' toilet cabin' + (t.count > 1 ? 's' : '') + ' of ' + fmt(t.width) + ' × ' + fmt(t.width) + ' mm, ' + fmt(t.height) + ' mm to the roof.',
  printing: 'The cabins and roofs print standing, the doors flat; no supports.',
  steps: () => ['Glue a door into the front of each cabin.', 'Glue the roofs on.'],
});

type Containers = { kind: string; bays: number; rows: number; length: number; deck: boolean; railing: string; text: string };
export const containerStack = plainKind<Containers>({
  kind: 'containerstack',
  title: 'Stacked containers',
  hint: 'Shipping containers side by side and on top of each other, each a part of its own to paint in its own colour. The top can be a deck for the crowd, with a railing. A name goes on each long side at the front, in turn, with commas between them.',
  defaults: { kind: 'containerstack', bays: 2, rows: 2, length: 150, deck: true, railing: 'bars', text: 'BAR, FAN SHOP' },
  limits: { bays: [1, 4], rows: [1, 4], length: [70, 190] },
  counts: ['bays', 'rows'],
  fields: [['bays', 'Containers deep'], ['rows', 'Containers high'], ['length', 'Length of a container'], ['deck', 'A deck on top'], ['railing', 'Railing', RAILING_STYLES, ['deck']], ['text', 'Names, with commas']],
  check: (t) => { for (const w of words(t.text)) checkText(w, 'A name'); },
  footprint: (t) => { const k = detailScale(); return [-2 * k, -3 * k - 1, t.length + 2 * k, t.bays * 77 * k + 2 * k]; },
  parts(t) {
    const k = detailScale(), L = t.length, W = 76 * k, H = 80 * k, s = thick(2.4), post = 4 * k, names = words(t.text), list: PlainPart[] = [], cuts = halves(0, L);
    for (let r = 0; r < t.rows; r++) for (let b = 0; b < t.bays; b++) {
      const y0 = b * 77 * k, y1 = y0 + W, z0 = r * (H + 0.1), id = '-' + (r + 1) + '-' + (b + 1), n = ' ' + (r * t.bays + b + 1), say = !b && names.length ? names[r % names.length] : '';
      for (const [c, [xa, xb]] of cuts.entries()) {
        const h = half(cuts, c);
        list.push({
          id: 'container' + id + h.id, name: 'Container' + n + h.name, role: (r + b) % 2 ? 'door' : 'wall', pose: 'down', apart: [c ? 8 : cuts.length > 1 ? -8 : 0, b * 14, r * 14],
          make: (T) => {
            // Upside down it prints as an open box: corrugations in its sides between the corner posts, its doors at one end.
            const e = 1.4 * k, pitch = 7 * k, count = Math.max(2, Math.round((L - 2 * post) / pitch)), p = (L - 2 * post) / count, waves: Manifold[] = [], low = z0 + 5 * k, top = z0 + H - 4 * k;
            const wave = (u: number, w: number): Ring => [[u, 0], [u + w * 0.2, e], [u + w * 0.5, e], [u + w * 0.7, 0], [u + w * 0.7, -1], [u, -1]];
            // Each groove's top slopes out, so that it prints the other way up without a step.
            const groove = (ring: Ring, flipY: boolean, at: number) => T.sweep(ring.map(([u, v]): Vec2 => [u, flipY ? at - v : at + v]), X, Y, O, Z, low, top);
            /** Where a groove may be: `v` into the face, from as much higher up as it is deep. */
            const slope: Ring = [[-2, low], [0, low], [e + 0.2, low + e + 0.2], [e + 0.2, top], [-2, top]];
            const near: Manifold[] = [], far: Manifold[] = [], end: Manifold[] = [];
            for (let j = 0; j < count; j++) { near.push(groove(wave(post + j * p + p * 0.15, p), false, y0)); far.push(groove(wave(post + j * p + p * 0.15, p), true, y1)); }
            const ends = Math.round((W - 2 * post) / pitch), pe = (W - 2 * post) / ends;
            for (let j = 0; j < ends; j++) end.push(T.sweep(wave(post + j * pe + pe * 0.15, pe).map(([u, v]): Vec2 => [L - v, y0 + u]), X, Y, O, Z, low, top));
            waves.push(T.own(T.union(...near).intersect(T.sweep(slope.map(([v, z]): Vec2 => [y0 + v, z]), Y, Z, O, X, -1, L + 1))), T.own(T.union(...far).intersect(T.sweep(slope.map(([v, z]): Vec2 => [y1 - v, z]), Y, Z, O, X, -1, L + 1))), T.own(T.union(...end).intersect(T.sweep(slope.map(([v, z]): Vec2 => [L - v, z]), X, Z, O, Y, y0 - 1, y1 + 1))));
            const box = T.minus(T.box(0, y0, z0, L, y1, z0 + H), T.box(s + e, y0 + s + e, z0 - 1, L - s - e, y1 - s - e, z0 + H - s), ...waves);
            const bars = [0.14, 0.36, 0.64, 0.86].map((q) => T.box(-0.8 * k, y0 + W * q - 0.7 * k, z0 + 3 * k, 0.1, y0 + W * q + 0.7 * k, z0 + H)), gap = T.box(-1, (y0 + y1) / 2 - 0.3, z0 + 3 * k, 0.6, (y0 + y1) / 2 + 0.3, z0 + H - 3 * k);
            const whole = T.union(T.minus(box, gap), painted(T.own, T.union(...bars), 'trim'));
            return cuts.length > 1 ? T.own(whole.intersect(T.box(xa - (c ? 0 : 9), -99, -1, c < cuts.length - 1 ? xb - 0.1 : xb + 9, 9999, 9999))) : whole;
          },
        });
      }
      if (say) list.push({ id: 'name' + id, name: 'Name on container' + n, role: 'roof', pose: FRONT, apart: [0, -24, r * 14], make: (T) => { const wide = Math.min(L * 0.66, 150), e = thick(1.6); return board(T, [(L - wide) / 2, z0 + H * 0.36, (L + wide) / 2, z0 + H * 0.72], -e - 0.1, e, say, true); } });
    }
    if (t.deck) {
      const z = t.rows * (H + 0.1), d = thick(2.6), D = t.bays * 77 * k - 1 * k, spec = { band: 1.8 * k, thick: thick(2.4, 1.4), height: 20 * k, post: 2.8 * k, tab: 1.2, style: t.railing as RailingStyle }, inset = Math.max(1.1, 1.2 * k);
      const xs = halves(0, L), ys = halves(0, D), sideLen = (a: number, b: number) => b - a - 0.1;
      const rails = (T: Tools) => [
        ...xs.flatMap(([a, b], i) => [{ id: 'front-' + (i + 1), pose: FRONT, r: T.railing({ from: [b - inset, 0], dir: [-1, 0], len: sideLen(a, b) - 2 * inset, inward: [0, 1], z: z + d, inset, spec }) }, { id: 'back-' + (i + 1), pose: REAR, r: T.railing({ from: [a + inset, D], dir: [1, 0], len: sideLen(a, b) - 2 * inset, inward: [0, -1], z: z + d, inset, spec }) }]),
        ...ys.flatMap(([a, b], i) => { const lo = i ? a + 0.1 : a + inset + spec.thick + 0.3, hi = i < ys.length - 1 ? b - 0.1 : b - inset - spec.thick - 0.3; return [{ id: 'left-' + (i + 1), pose: LEFT, r: T.railing({ from: [0, lo], dir: [0, 1], len: hi - lo, inward: [1, 0], z: z + d, inset, spec }) }, { id: 'right-' + (i + 1), pose: RIGHT, r: T.railing({ from: [L, hi], dir: [0, -1], len: hi - lo, inward: [-1, 0], z: z + d, inset, spec }) }]; }),
      ];
      for (const [i, [a, b]] of xs.entries()) for (const [j, [p, q]] of ys.entries())
        list.push({
          id: 'deck-' + (i + 1) + '-' + (j + 1), name: 'Deck' + (xs.length * ys.length > 1 ? ' ' + (i * ys.length + j + 1) : ''), role: 'buildingBase', pose: 'up', apart: [i * 8, j * 8, t.rows * 14 + 10],
          make: (T) => { const joints: Manifold[] = []; for (let x = 7 * k; x < L - 2 * k; x += 7 * k) joints.push(T.box(x - 0.25, 5 * k, z + d - 0.4, x + 0.25, D - 5 * k, z + d + 1)); return T.minus(T.box(a, p, z + 0.05, b - (i < xs.length - 1 ? 0.1 : 0), q - (j < ys.length - 1 ? 0.1 : 0), z + d), ...joints, ...rails(T).flatMap((v) => v.r.pockets)); },
        });
      const ids = [...xs.flatMap((_, i) => [['front-' + (i + 1), 'front', FRONT], ['back-' + (i + 1), 'back', REAR]]), ...ys.flatMap((_, i) => [['left-' + (i + 1), 'left', LEFT], ['right-' + (i + 1), 'right', RIGHT]])] as [string, string, Vec3][];
      for (const [id, name, pose] of ids) list.push({ id: 'rail-' + id, name: 'Railing, ' + name + (/-1$/.test(id) ? '' : ' ' + id.split('-')[1]), role: 'frame', pose, apart: [pose[0] * 14, pose[1] * 14, t.rows * 14 + 20], make: (T) => rails(T).find((v) => v.id === id)!.r.panel });
    }
    return list;
  },
  about: (t, fmt) => t.bays * t.rows + ' shipping containers of ' + fmt(t.length) + ' mm, ' + t.bays + ' deep and ' + t.rows + ' high.',
  printing: 'The containers print upside down as open boxes, the deck as it lies, the names and railings flat; no supports.',
  steps: (t) => ['Stack the containers and glue them together.', ...(t.text ? ['Glue the names on the front.'] : []), ...(t.deck ? ['Glue the deck on top and push the railings into their pockets.'] : [])],
});

type FarmFence = { kind: string; count: number; length: number; height: number; style: string; gate: string };
export const farmFence = plainKind<FarmFence>({
  kind: 'farmfence',
  title: 'Farm fence and gate',
  hint: 'A field fence in sections, as many as you like, and a gate between two heavy posts: a five-bar gate or an iron one, for a track or a cart. The fence and the gate print flat, with a foot for each post to stand in.',
  defaults: { kind: 'farmfence', count: 2, length: 110, height: 34, style: 'rails', gate: 'timber' },
  limits: { count: [0, 12], length: [50, 138], height: [18, 56] },
  counts: ['count'],
  fields: [['count', 'Sections of fence'], ['length', 'Length of a section'], ['height', 'Height'], ['style', 'Fence', [['rails', 'Three rails'], ['cross', 'Crossed rails'], ['pickets', 'Pickets']]], ['gate', 'Gate', [['timber', 'Five-bar gate'], ['iron', 'Iron gate'], ['none', 'None']]]],
  check: (t) => { if (!t.count && t.gate === 'none') throw Error('Farm fence: choose at least one section or a gate.'); },
  footprint: (t) => { const k = detailScale(), g = t.gate === 'none' ? 0 : Math.min(t.length, 110 * k) + 24 * k; return [-6 * k, -8 * k, t.count * t.length + g + 6 * k, 8 * k]; },
  parts(t) {
    const k = detailScale(), H = t.height, m = thick(2.4, 1.6), post = 3.6 * k, list: PlainPart[] = [], before = Math.ceil(t.count / 2), wide = Math.min(t.length, 110 * k), gx = before * t.length, gate = t.gate !== 'none', f = thick(2.4), sunk = f * 0.7;
    const foot = (id: string, name: string, x: number, w: number, d: number): PlainPart => ({ id, name, role: 'buildingBase', pose: 'up', apart: [0, 0, -10], make: (T) => T.minus(T.own(T.wasm.Manifold.hull([[x - w / 2 - 4 * k, -7 * k], [x + w / 2 + 4 * k, -7 * k], [x + w / 2 + 4 * k, 7 * k], [x - w / 2 - 4 * k, 7 * k]].flatMap(([u, v]): Vec3[] => [[u, v, 0], [u, v, f * 0.5], [x + (u - x) * 0.8, v * 0.8, f * 1.3]]))), T.box(x - w / 2 - 0.15, -d / 2 - 0.15, f * 1.3 - sunk, x + w / 2 + 0.15, d / 2 + 0.15, 99)) });
    const z0 = f * 1.3 - sunk + 0.1;
    for (let i = 0; i < t.count; i++) {
      const x0 = i * t.length + (gate && i >= before ? wide + 24 * k : 0) + 0.1, x1 = x0 + t.length - 0.2, inner = 6.2 * k;
      list.push({
        id: 'fence-' + (i + 1), name: 'Fence ' + (i + 1), role: 'frame', pose: FRONT, apart: [(i < before ? -1 : 1) * 10, 0, 6],
        make: (T) => {
          const n = Math.max(2, Math.round(t.length / (38 * k))), p = (x1 - x0 - post - 2 * inner) / n, rings: Ring[] = [], r = 2.6 * k, a = x0 + inner, foot = f * 1.3 + 3 * k;
          for (let j = 0; j <= n; j++) { const x = a + j * p, low = j === 0 || j === n ? z0 : f * 1.3 + 0.1; rings.push([[x, low], [x + post, low], [x + post, H - 1.6 * k], [x + post / 2, H], [x, H - 1.6 * k]]); }
          const rail = (z: number) => rings.push(rect(x0, z, x1, z + r));
          if (t.style === 'pickets') {
            rail(foot + 1 * k); rail(H * 0.68);
            const c = Math.round((x1 - x0) / (7 * k)), q = (x1 - x0) / c;
            for (let j = 0; j < c; j++) { const x = x0 + (j + 0.5) * q; rings.push([[x - 1.7 * k, foot - 1.4 * k], [x + 1.7 * k, foot - 1.4 * k], [x + 1.7 * k, H * 0.88], [x, H * 0.97], [x - 1.7 * k, H * 0.88]]); }
          } else {
            rail(H * 0.8); rail(foot);
            if (t.style === 'rails') rail((H * 0.8 + foot) / 2);
            else for (let j = 0; j < n; j++) { const u0 = a + j * p + post / 2, u1 = u0 + p; rings.push(barRing([u0, foot + r / 2], [u1, H * 0.8 + r / 2], thick(2, 1.6)), barRing([u1, foot + r / 2], [u0, H * 0.8 + r / 2], thick(2, 1.6))); }
          }
          return T.sweep(flat(T, rings), X, Z, O, Y, -m / 2, m / 2);
        },
      });
      list.push(foot('foot-' + (i + 1) + '-1', 'Foot ' + (2 * i + 1), x0 + inner + post / 2, post, m), foot('foot-' + (i + 1) + '-2', 'Foot ' + (2 * i + 2), x1 - inner - post / 2, post, m));
    }
    if (gate) {
      const pw = 7 * k, a = gx + 12 * k, b = a + wide, high = H * 1.15;
      for (const [q, x] of [[1, a - pw / 2 - 0.7 * k - 0.3], [2, b + pw / 2 + 0.7 * k + 0.3]] as const)
        list.push({
          id: 'gatepost-' + q, name: 'Gate post ' + q, role: 'wall', pose: 'up', apart: [q === 1 ? -6 : 6, 0, 0],
          make: (T) => { const h = pw / 2, z = high, pts = (g: number, v: number): Vec3[] => [[x - g, -g, v], [x + g, -g, v], [x + g, g, v], [x - g, g, v]]; return T.union(T.box(x - h, -h, 0, x + h, h, z), T.own(T.wasm.Manifold.hull([...pts(h, z - 0.01), [x, 0, z + 3 * k]])), painted(T.own, T.box(x - h - 0.7 * k, -h - 0.7 * k, 0, x + h + 0.7 * k, h + 0.7 * k, 4 * k), 'trim')); },
        });
      list.push({
        id: 'gate', name: 'Gate', role: 'door', pose: FRONT, apart: [0, -16, 6],
        make: (T) => {
          const z = 2 * k, top = H, e = 3 * k, rings: Ring[] = [rect(a, z, a + e, top + 2 * k), rect(b - e, z, b, top)], r = 2.2 * k;
          if (t.gate === 'timber') {
            for (const u of [0, 0.17, 0.36, 0.6, 1]) { const v = z + 1 * k + u * (top - z - r - 1 * k); rings.push(rect(a, v, b, v + r)); }
            rings.push(barRing([a + e / 2, z + 2 * k], [(a + b) / 2, top - r / 2], r), barRing([b - e / 2, z + 2 * k], [(a + b) / 2, top - r / 2], r), rect((a + b) / 2 - e / 2, z + 1 * k, (a + b) / 2 + e / 2, top));
          } else {
            const n = Math.max(4, Math.round((b - a) / (6 * k))), q = (b - a - e) / n, sag = (u: number) => top - 6 * k * (4 * u * (1 - u)), w = thick(1.4, 1.2);
            rings.push(rect(a, z, b, z + r), rect(a, z + H * 0.35, b, z + H * 0.35 + thick(1.6)));
            for (let j = 0; j < 24; j++) rings.push(barRing([a + e / 2 + ((b - a - e) * j) / 24, sag(j / 24)], [a + e / 2 + ((b - a - e) * (j + 1)) / 24, sag((j + 1) / 24)], r));
            for (let j = 1; j < n; j++) { const x = a + e / 2 + j * q, v = sag(j / n) + 3.4 * k; rings.push([[x - w / 2, z], [x + w / 2, z], [x + w / 2, v], [x, v + 1.6 * k], [x - w / 2, v]]); }
          }
          return T.sweep(flat(T, rings), X, Z, O, Y, -m / 2, m / 2);
        },
      });
    }
    return list;
  },
  about: (t, fmt) => (t.count ? t.count + ' sections of fence of ' + fmt(t.length) + ' mm' : 'No fence') + (t.gate === 'none' ? '' : ' and a gate') + ', ' + fmt(t.height) + ' mm high.',
  printing: 'The fence and the gate print flat, the feet and the gate posts as they stand; no supports.',
  steps: (t) => [...(t.count ? ['Glue each fence into its two feet.'] : []), ...(t.gate !== 'none' ? ['Stand the gate posts and glue the gate between them, or to one of them to have it open.'] : [])],
});
