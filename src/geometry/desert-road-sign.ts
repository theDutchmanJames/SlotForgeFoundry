// A tall sign beside the road, for a diner, a motel or a fuel stop: boards with
// your own words, one over the other in shapes that differ, on one or two poles.
// The poles are a flat frame that prints on its back, in lengths that overlap;
// the boards glue on its front, and on its back too for a sign read both ways.
import { painted } from './building-texture.ts';
import { LETTERING, checkText, fitHeight, raisedText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, REAR, X, Y, Z, O, rect, thick } from './plain-shapes.ts';
import { accent, coat, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Sign = { kind: 'roadsign'; height: number; width: number; poles: string; pole: number; paint: string; text: string; shape: string; headHigh: number; second: string; third: string; colours: string; bulbs: boolean; star: boolean; arrow: string; sides: string; foot: string };
const SHAPES = [['board', 'A board'], ['oval', 'An oval'], ['arch', 'Round at the top'], ['wedge', 'A slanting board'], ['diamond', 'Pointed at both ends']] as const;
const COLOURS: Readonly<Record<string, readonly [string, Paint | null, Paint | null, Paint | null]>> = {
  own: ['As the doors and the trim', null, null, null], red: ['Red, turquoise and yellow', 'red', 'turquoise', 'yellow'], blue: ['Blue, red and white', 'blue', 'red', 'white'], turquoise: ['Turquoise, yellow and red', 'turquoise', 'yellow', 'red'], yellow: ['Yellow, red and blue', 'yellow', 'red', 'blue'],
};
const LIGHT = new Set<Paint>(['yellow', 'white']);

interface Board { id: string; name: string; text: string; ring: (d: number) => Ring; x0: number; x1: number; z0: number; z1: number; /** Room for the words. */ room: Vec2; at: Vec2; colour: Paint | null; most: number }
function plan(t: Sign) {
  const k = detailScale(), pole = Math.max(2.4, t.pole), deep = Math.max(2.4, Math.min(pole, 5 * k)), tb = thick(1.8, 1.4), foot = 7 * k, a = t.width / 2, set = COLOURS[t.colours] ?? COLOURS.own, boards: Board[] = [];
  const top = t.height, z1 = top - (t.star ? 0 : 0), H = t.headHigh, z0 = z1 - H;
  const head = (d: number): Ring => {
    const x = a - d, lo = z0 + d, hi = z1 - d, zm = (z0 + z1) / 2, h = H / 2 - d;
    if (t.shape === 'oval') return Array.from({ length: 48 }, (_, i): Vec2 => { const g = (i * Math.PI) / 24, c = Math.cos(g), s = Math.sin(g); return [x * Math.sign(c) * Math.abs(c) ** 0.7, zm + h * Math.sign(s) * Math.abs(s) ** 0.7]; });
    if (t.shape === 'arch') { const rise = Math.min(H * 0.42, a * 0.8), base = z1 - rise; return [[-x, lo], [x, lo], [x, base], ...Array.from({ length: 23 }, (_, i): Vec2 => { const g = ((i + 1) * Math.PI) / 24; return [x * Math.cos(g), base + (rise - d) * Math.sin(g)]; }), [-x, base]]; }
    if (t.shape === 'wedge') { const s = Math.min(H * 0.22, a * 0.3); return [[-x + d * 0.3, lo + s * 0.9], [x, lo], [x - s * 0.5, hi - s * 0.5], [-x + s * 0.2, hi]]; }
    if (t.shape === 'diamond') { const s = Math.min(H * 0.45, a * 0.32); return [[-x + d * 0.4, zm], [-x + s, lo], [x - s, lo], [x - d * 0.4, zm], [x - s, hi], [-x + s, hi]]; }
    const c = Math.min(2.4 * k, H * 0.15); return [[-x + c, lo], [x - c, lo], [x, lo + c], [x, hi - c], [x - c, hi], [-x + c, hi], [-x, hi - c], [-x, lo + c]];
  };
  const share = { board: [0.88, 0.62, 0], oval: [0.78, 0.5, 0], arch: [0.84, 0.5, -0.1], wedge: [0.8, 0.46, 0.02], diamond: [0.74, 0.54, 0] }[t.shape] ?? [0.8, 0.5, 0];
  boards.push({ id: 'pylon-head', name: 'Large board', text: checkText(t.text, 'The large board'), ring: head, x0: -a, x1: a, z0, z1, room: [t.width * share[0], H * share[1]], at: [0, (z0 + z1) / 2 + share[2] * H], colour: set[1], most: H * 0.6 });
  // The smaller boards under it, each less wide.
  let z = z0;
  ([[t.second, 0.78, 0.36, 'Second board', 'pylon-second', set[2]], [t.third, 0.6, 0.28, 'Third board', 'pylon-third', set[3]]] as const).forEach(([text, w, h, name, id, colour]) => {
    const words = checkText(text, 'The ' + name.toLowerCase()); if (!words) return;
    const high = Math.max(8 * k, H * h), b = Math.max((t.width * w) / 2, 8 * k), y1 = z - 2.6 * k, y0 = y1 - high; z = y0;
    boards.push({ id, name, text: words, ring: (d) => { const c = Math.min(1.6 * k, high * 0.15), x = b - d; return [[-x + c, y0 + d], [x - c, y0 + d], [x, y0 + d + c], [x, y1 - d - c], [x - c, y1 - d], [-x + c, y1 - d], [-x, y1 - d - c], [-x, y0 + d + c]]; }, x0: -b, x1: b, z0: y0, z1: y1, room: [2 * b * 0.88, high * 0.62], at: [0, (y0 + y1) / 2], colour, most: high * 0.62 });
  });
  // The poles: one in the middle or two, up behind the boards.
  const spread = t.poles === 'two' ? Math.min(a * 0.62, 34 * k) : 0, poles = t.poles === 'two' ? [-spread, spread] : [0], up = z1 - Math.min(H * 0.3, 8 * k), lap = 9 * k + 2;
  const n = Math.max(1, Math.ceil((up - lap) / (180 - lap))), cuts = Array.from({ length: n + 1 }, (_, i) => (i * up) / n);
  return { k, pole, deep, tb, foot, a, boards, low: z, poles, up, lap, n, cuts, y0: -deep / 2, spread };
}
type Plan = ReturnType<typeof plan>;
const sizeOf = (b: Board) => fitHeight(b.text, b.room[0], Math.min(LETTERING.height[1], b.most, b.room[1]));

/** A length of the poles: their overlaps cut to half their depth, the first lying on its back, the next on its front. */
function poleFrame(T: Tools, t: Sign, p: Plan, i: number): Manifold {
  const { k, pole, deep, y0 } = p, w = pole / 2, lo = i ? p.cuts[i] - p.lap / 2 : 0, hi = i < p.n - 1 ? p.cuts[i + 1] + p.lap / 2 : p.up, rings: Ring[] = p.poles.map((x) => rect(x - w, lo, x + w, hi)), bar = pole * 0.7;
  const cross = (z: number, h: number) => { if (z >= lo && z + h <= hi) rings.push(rect(p.poles.length > 1 ? -p.spread : -p.a * 0.5, z, p.poles.length > 1 ? p.spread : p.a * 0.5, z + h)); };
  for (const b of p.boards) cross((b.z0 + b.z1) / 2 - bar / 2, bar);
  if (p.poles.length > 1) {
    // Rungs between the poles below the boards; they hold a length together where no board does.
    const free = p.low - p.foot, m = Math.max(1, Math.round(free / (40 * k)));
    for (let j = 1; j <= m; j++) cross(p.foot + (j * free) / (m + 0.6), bar);
    const has = rings.length > 2; if (!has) rings.push(rect(-p.spread, (lo + hi) / 2 - bar / 2, p.spread, (lo + hi) / 2 + bar / 2));
  }
  const cs = T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r)))), all = T.sweep(cs, X, Z, O, Y, y0, y0 + deep), cuts: Manifold[] = [], mid = y0 + deep / 2, face = i % 2;
  // Lying on its back an even one keeps the back half of its ends; an odd one keeps the front half, and lies on its front.
  const half = (z0: number, z1: number) => cuts.push(face ? T.box(-1e3, mid - 0.06, z0, 1e3, 1e3, z1) : T.box(-1e3, -1e3, z0, 1e3, mid + 0.06, z1));
  if (i) half(lo - 1, p.cuts[i] + p.lap / 2 + 0.1);
  if (i < p.n - 1) half(p.cuts[i + 1] - p.lap / 2 - 0.1, hi + 1);
  return coat(T.own, T.minus(all, ...cuts), t.paint as Paint);
}
function boardOf(T: Tools, t: Sign, p: Plan, b: Board, back: boolean): Manifold {
  const { k, tb } = p, rim = Math.max(1, 1.5 * k, t.bulbs && b.id === 'pylon-head' ? 2.1 * Math.max(0.6, 0.95 * k) + 0.1 : 0), y = p.y0 - 0.05, lay = (r: Ring | ReturnType<Tools['poly']>, d0: number, d1: number) => T.sweep(r, X, Z, [0, y, 0], [0, -1, 0], d0, d1), dark = b.colour ? !LIGHT.has(b.colour) : true;
  const own = (m: Manifold, what: 'board' | 'on') => (b.colour ? (what === 'board' ? coat(T.own, m, b.colour) : accent(T.own, m, dark ? 'white' : 'iron')) : painted(T.own, m, what === 'board' ? 'door' : 'trim'));
  const outer = T.poly(b.ring(0)), inner = T.own(outer.offset(-rim, 'Miter', 3)), bits: Manifold[] = [own(lay(outer, 0, tb), 'board'), own(lay(T.own(outer.subtract(inner)), tb - 0.05, tb + 0.6), 'on')];
  const size = sizeOf(b);
  bits.push(own(T.own(raisedText(T.wasm, T.own, b.text, size, b.at, -0.05, LETTERING.depth).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, y - tb, 0, 1])), 'on'));
  if (t.bulbs && b.id === 'pylon-head') {
    // A row of bulbs round the rim: round studs on it.
    const path = T.own(outer.offset(-rim * 0.5 - 0.05, 'Miter', 3)).toPolygons()[0] as Vec2[], long = path.map((q, i) => { const r = path[(i + 1) % path.length]; return Math.hypot(r[0] - q[0], r[1] - q[1]); }), total = long.reduce((s, v) => s + v, 0), n = Math.max(8, Math.round(total / (5.4 * k + 0.6))), r = Math.max(0.6, 0.95 * k), dots: Manifold[] = [];
    for (let j = 0; j < n; j++) { let d = (j * total) / n, i = 0; while (d > long[i]) d -= long[i++]; const q = path[i], s = path[(i + 1) % path.length], f = d / (long[i] || 1); dots.push(T.own(T.own(T.wasm.Manifold.cylinder(0.75, r, r * 0.75, 14).rotate([90, 0, 0])).translate([q[0] + (s[0] - q[0]) * f, y - tb - 0.55, q[1] + (s[1] - q[1]) * f]))); }
    bits.push(b.colour ? accent(T.own, T.union(...dots), 'lamp') : own(T.union(...dots), 'on'));
  }
  const made = b.colour ? T.own(T.wasm.Manifold.union(bits)) : T.union(...bits);
  return back ? T.own(made.rotate([0, 0, 180])) : made;
}
/** An arrow that bends down to the road, from behind the edge of the large board. */
const arrowRing = (t: Sign, p: Plan): Ring => {
  const { k } = p, s = t.arrow === 'left' ? -1 : 1, w = Math.max(2.4, 3.4 * k), x0 = p.a + 1.6 * k, x1 = x0 + w, z1 = (p.boards[0].z0 + p.boards[0].z1) / 2 + w, xi = Math.max(p.spread + p.pole / 2 + 0.8, p.poles.length > 1 ? 0 : p.a * 0.5 + 0.8), z0 = p.boards[0].z0 - 6 * k, h = 4.6 * k;
  return ([[xi, z1 - w], [x0 - w, z1 - w], [x0, z1 - 2 * w], [x0, z0], [x0 - h + w / 2, z0], [x0 + w / 2, z0 - h * 1.5], [x1 + h - w / 2, z0], [x1, z0], [x1, z1 - w * 1.4], [x1 - w * 1.4, z1], [xi, z1]] as Vec2[]).map(([x, z]): Vec2 => [x * s, z]);
};

export const roadSign = plainKind<Sign>({
  kind: 'roadsign',
  title: 'Tall roadside sign',
  hint: 'A tall sign to stand by the road, with your own words on up to three boards. An empty text leaves its board out. Everything prints flat: the poles in lengths that overlap, the boards on their backs.',
  defaults: { kind: 'roadsign', height: 190, width: 78, poles: 'two', pole: 5, paint: 'white', text: 'DINER', shape: 'wedge', headHigh: 34, second: 'OPEN LATE', third: 'PIES', colours: 'red', bulbs: true, star: true, arrow: 'right', sides: 'one', foot: 'stone' },
  limits: { height: [50, 480], width: [24, 180], pole: [2, 16], headHigh: [10, 120] },
  fields: [['height', 'Height'], ['text', 'On the large board'], ['shape', 'Its shape', SHAPES], ['width', 'Its width'], ['headHigh', 'Its height'], ['second', 'On the second board'], ['third', 'On the third board'], ['colours', 'Colours', Object.entries(COLOURS).map(([id, [label]]) => [id, label] as const)], ['bulbs', 'Bulbs round the large board'], ['star', 'Star on top'], ['arrow', 'Arrow to the road', [['none', 'None'], ['left', 'On the left'], ['right', 'On the right']]],
    ['sides', 'To read from', [['one', 'The front'], ['two', 'Both sides']]], ['poles', 'It stands on', [['one', 'One pole'], ['two', 'Two poles']]], ['pole', 'Poles, how thick'], ['paint', 'Colour of the poles', [['white', 'White'], ['iron', 'Dark grey'], ['steel', 'Bare metal'], ['rust', 'Rusty'], ['turquoise', 'Turquoise'], ['red', 'Red']]], ['foot', 'Foot', [['stone', 'A planter of stones'], ['block', 'A plain block']]]],
  check: (t) => {
    const p = plan(t), { k } = p;
    if (!p.boards[0].text) throw Error('Write something on the large board of the sign.');
    for (const b of p.boards) if (sizeOf(b) < 2.2) throw Error('“' + b.text + '” is too long for the ' + b.name.toLowerCase() + ' of the sign: use fewer letters, or make the board wider and higher.');
    if (p.low < p.foot + 12 * k) throw Error('The boards of the sign come down too low: make it higher, or the boards less high.');
    if (p.poles.length > 1 && p.spread < p.pole + 1.5) throw Error('The two poles of the sign would touch: make the board wider, the poles thinner, or choose one pole.');
    if (p.n > 1 && p.deep < 2.4) throw Error('The poles are too thin to join: make them at least 2.4 mm thick.');
    if (t.arrow !== 'none' && t.width + 24 * k > 200) throw Error('There is no room on the plate for the arrow beside so wide a board: make it narrower, or leave the arrow out.');
  },
  parts: (t) => {
    const p = plan(t), { k } = p, list: PlainPart[] = [], fw = p.spread + p.pole / 2 + 9 * k, fd = Math.max(13 * k, p.deep + 8 * k), slot = 0.15;
    list.push({ id: 'foot', name: 'Foot', role: 'buildingBase', pose: 'up', apart: [0, 0, -16], make: (T) => {
      const block = T.union(T.box(-fw - 1.6 * k, -fd - 1.6 * k, 0, fw + 1.6 * k, fd + 1.6 * k, 1.6 * k), T.box(-fw, -fd, 0, fw, fd, p.foot)), holes = p.poles.map((x) => T.box(x - p.pole / 2 - slot, p.y0 - slot, 1.2 * k, x + p.pole / 2 + slot, p.y0 + p.deep + slot, 99)), bits: Manifold[] = [];
      if (t.foot === 'stone') {
        // A few cactuses, and joints in its stones.
        const lines: Manifold[] = [], g = Math.max(0.5, 0.6 * k), m = Math.max(3, Math.round((2 * fw) / (8 * k)));
        for (let j = 1; j < m; j++) { const x = -fw + (j * 2 * fw) / m - g / 2; lines.push(T.box(x, -fd - 1, 1.6 * k, x + g, -fd + 0.45, 99), T.box(x, fd - 0.45, 1.6 * k, x + g, fd + 1, 99)); }
        const cactus = (x: number, y: number, h: number) => { const r = Math.max(1, 1.5 * k); return T.union(T.own(T.wasm.Manifold.cylinder(h, r, r * 0.9, 12).translate([x, y, p.foot - 0.1])), T.own(T.wasm.Manifold.cylinder(r * 0.8, r * 0.9, r * 0.3, 12).translate([x, y, p.foot - 0.12 + h]))); };
        const spots: [number, number, number][] = [[-fw + 4 * k, -fd + 4 * k, 8 * k], [fw - 4.5 * k, fd - 4.5 * k, 11 * k], [fw - 9 * k, -fd + 3.6 * k, 5 * k]];
        for (const [x, y, h] of spots) if (p.poles.every((q) => Math.abs(x - q) > p.pole / 2 + 2.6 * k || Math.abs(y) - 1.6 * k > p.deep / 2 + k)) bits.push(painted(T.own, cactus(x, y, h), 'trim'));
        return T.union(T.minus(block, ...holes, ...lines), ...bits);
      }
      return T.minus(block, ...holes);
    } });
    for (let i = 0; i < p.n; i++) list.push({ id: 'poles-' + (i + 1), name: 'Poles' + (p.n > 1 ? ' ' + (i + 1) + ' of ' + p.n : ''), role: 'frame', pose: i % 2 ? REAR : FRONT, apart: [0, 0, i * 14], make: (T) => T.own(poleFrame(T, t, p, i).translate([0, 0, 1.3 * k])) });
    const up = 1.3 * k, backs = t.sides === 'two' ? [false, true] : [false];
    for (const b of p.boards) for (const back of backs) list.push({ id: b.id + (back ? '-back' : ''), name: b.name + (back ? ', back' : ''), role: b.colour ? 'frame' : 'wall', pose: back ? REAR : FRONT, apart: [0, back ? 24 : -24, 10], make: (T) => T.own(boardOf(T, t, p, b, back).translate([0, 0, up])) });
    if (t.arrow !== 'none') list.push({ id: 'arrow', name: 'Arrow', role: 'frame', pose: FRONT, apart: [t.arrow === 'left' ? -20 : 20, -10, 14], make: (T) => {
      const s = T.sweep(T.poly(arrowRing(t, p)), X, Z, [0, p.y0 + 0.05, 0], [0, 1, 0], 0, p.tb);
      return T.own(coat(T.own, s, 'yellow').translate([0, 0, up]));
    } });
    if (t.star) list.push({ id: 'star', name: 'Star', role: 'frame', pose: FRONT, apart: [0, -14, 26], make: (T) => {
      // On a stalk glued behind the large board, its foot on the poles' front.
      const r = 9 * k, c: Vec2 = [0, p.boards[0].z1 + r * 0.95], ring = Array.from({ length: 10 }, (_, i): Vec2 => { const g = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; return [c[0] + q * Math.cos(g), c[1] + q * Math.sin(g)]; }), y = p.y0 + 0.05, s: Vec3 = [0, 1, 0], w = Math.max(1.4, 2 * k);
      return T.own(coat(T.own, T.union(T.sweep(ring, X, Z, [0, y, 0], s, 0, p.tb), T.sweep(rect(-w, p.up + 0.2, w, c[1]), X, Z, [0, y, 0], s, 0, p.tb)), 'yellow').translate([0, 0, up]));
    } });
    return list;
  },
  footprint: (t) => { const p = plan(t), x = Math.max(p.spread + p.pole / 2 + 10.6 * p.k, p.a + (t.arrow === 'none' ? 0 : 11 * p.k)), y = Math.max(14.6 * p.k, p.deep + 9.6 * p.k); return [-x, -y, x, y]; },
  about: (t, fmt) => 'A roadside sign ' + fmt(t.height) + ' mm high, to read from ' + (t.sides === 'two' ? 'both sides' : 'the front') + '.',
  steps: (t) => { const p = plan(t); return [
    ...(p.n > 1 ? ['Glue the lengths of the poles together at their overlaps, flat on a table, so that they stay straight.'] : []), 'Set the poles in the foot with a drop of glue.',
    ...(t.star ? ['Glue the stalk of the star behind the top of the large board.'] : []), 'Glue the boards on the front of the poles' + (t.sides === 'two' ? ', and the others on their back' : '') + ', the large one at the top.', ...(t.arrow === 'none' ? [] : ['Glue the arrow behind the edge of the large board, its point down.'])]; },
  printing: 'Everything lies flat: the poles, the boards, the arrow and the star on their backs, the foot as it stands. No supports.',
});
