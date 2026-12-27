// A fabric awning along a wall of a box building, an extra (extras.ts): striped
// cloth that falls away from the wall to a row of posts or hangs on brackets, a
// scalloped edge along its front, and cloth down its sides if you like. It makes
// the shade before a hospitality building. The cloth prints as it lies, the rest
// flat on its back.
import { ACCENT_MARK, tagged } from './building-texture.ts';
import { brackets, checkEnds, checkJuts, cutAt, postRow } from './endurance-wall.ts';
import { num, onWallPick, pick, words, type Field } from './extra-fields.ts';
import { LETTERING, fitHeight, raisedText } from './lettering.ts';
import { half, rect, thick } from './plain-shapes.ts';
import { section, sheet, steelSheet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

/** The colours cloth comes in, by the paints of props (building-colours.ts). */
export const CLOTHS: readonly (readonly [string, string])[] = [['white', 'White'], ['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['yellow', 'Yellow'], ['orange', 'Orange'], ['pitboard', 'Black']];
export const VALANCES: readonly (readonly [string, string])[] = [['none', 'None'], ['straight', 'Straight'], ['scallops', 'Scalloped'], ['points', 'Pointed']];
const SIDES: [string, string][] = [['open', 'Open'], ['cloth', 'Cloth'], ['window', 'Cloth with a window']];
export const AWNING_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 60, 0, 1500), num('width', 'Width', 90, 20, 900), num('reach', 'Reaches out', 42, 12, 135), num('high', 'Height at the wall, above the table', 66, 24, 400), num('fall', 'Falls to the front by', 10, 1, 60),
  pick('colour', 'Cloth', 'blue', ...CLOTHS.map(([a, b]): [string, string] => [a, b])), pick('stripes', 'Stripes', 'wide', ['none', 'None'], ['wide', 'Broad'], ['narrow', 'Narrow']), pick('second', 'Stripes in', 'white', ...CLOTHS.map(([a, b]): [string, string] => [a, b])),
  pick('edge', 'Edge along the front', 'scallops', ...VALANCES.map(([a, b]): [string, string] => [a, b])), words('text', 'Name along the edge'),
  pick('left', 'Left side', 'open', ...SIDES), pick('right', 'Right side', 'open', ...SIDES),
  pick('held', 'Held on', 'posts', ['posts', 'Posts on the table'], ['brackets', 'Brackets on the wall']), num('apart', 'Posts at most apart', 50, 20, 150), pick('paint', 'Its frame', 'white', ['white', 'White'], ['steel', 'Bare metal'], ['iron', 'Dark grey']),
];
export interface AwningSettings { wall: Side; at: number; width: number; reach: number; high: number; fall: number; colour: string; stripes: string; second: string; edge: string; text: string; left: string; right: string; held: string; apart: number; paint: string }
export const idleAwning = (e: { [key: string]: unknown }) => [...(e.held === 'posts' ? [] : ['apart', 'left', 'right']), ...(e.stripes === 'none' ? ['second'] : []), ...(e.edge === 'none' ? ['text'] : [])];
/** Whether an awning stands on the table: on posts, or with cloth down its sides. */
export const awningOnTable = (e: { [key: string]: unknown }) => e.held === 'posts';

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1];
export const cloth = (T: Pick<Tools, 'own'>, s: Manifold, kind: string) => tagged(T.own, s, kind, 0, 'prop');
export const dyed = (T: Pick<Tools, 'own'>, s: Manifold, kind: string) => (s.isEmpty() ? s : tagged(T.own, s, kind, ACCENT_MARK, 'prop'));
/** How deep the points or scallops are cut into a valance `high` deep with a point every `step`. */
const cutIn = (shape: string, high: number, step: number) => (shape === 'straight' ? 0 : Math.min(high * 0.45, step * 0.45));
/** Where a name goes on a valance: under its trim, and above where the points are cut in, so that every letter lies on cloth. */
const NAME = { top: () => 1.4 * detailScale(), foot: 0.1, line: 1.12, least: 2.2 };
const pointStep = (x0: number, x1: number, wide: number) => (x1 - x0) / Math.max(1, Math.round((x1 - x0) / wide));
/** How deep a valance has to be to carry a name in letters large enough to print. */
export const nameDeep = (shape: string, x0: number, x1: number, wide: number) => NAME.top() + NAME.foot + NAME.line * NAME.least + (shape === 'straight' ? 0 : pointStep(x0, x1, wide) * 0.45);
/** The highest letters that go on it: under half its depth, but where it is low as high as print well. */
export const nameHigh = (shape: string, high: number, x0: number, x1: number, wide: number, share: number) => Math.min(Math.max(high * share, NAME.least), (high - cutIn(shape, high, pointStep(x0, x1, wide)) - NAME.top() - NAME.foot) / NAME.line);
/** Letters under this do not print: a name that would need them is refused, not left out. */
const LEAST = 2;
export function checkName(text: string, size: number, what: string) {
  if (text && size < LEAST) throw Error('The name is too long for ' + what + ': its letters would be too small to print. Make it shorter, or ' + what + ' wider.');
}
/** The piece of an edge its name is on: the middle one, or each where there is none in the middle. */
export const named = (n: number, c: number) => (n % 2 ? c === (n - 1) / 2 : true);
/** The outline of a valance hanging from z1, `high` deep, x0 to x1: scallops, points or straight. */
export function valance(T: Pick<Tools, 'poly' | 'own' | 'wasm'>, shape: string, x0: number, x1: number, z1: number, high: number, wide: number) {
  if (shape === 'straight') return T.poly(rect(x0, z1 - high, x1, z1));
  const n = Math.max(1, Math.round((x1 - x0) / wide)), step = (x1 - x0) / n, deep = cutIn(shape, high, step), foot = z1 - high, ring: Ring = [[x0, z1]];
  for (let j = 0; j < n; j++) {
    const a = x0 + j * step;
    if (shape === 'points') ring.push([a, foot + deep], [a + step / 2, foot]);
    else for (let q = 0; q <= 8; q++) { const g = (q * Math.PI) / 8; ring.push([a + (step / 2) * (1 - Math.cos(g)), foot + deep * (1 - Math.sin(g))]); }
  }
  ring.push([x1, foot + deep], [x1, z1]);
  return T.poly(ring.filter((p, i) => !i || Math.hypot(p[0] - ring[i - 1][0], p[1] - ring[i - 1][1]) > 1e-6));
}

export function awningPlan(e: AwningSettings, P: WallPlace, name = 'Fabric awning'): WallPlan {
  const k = detailScale(), h = e.width / 2, D = e.reach, lid = thick(1.5, 1.2), fall = e.fall / D, cos = 1 / Math.hypot(1, fall), up = Math.max(0.3, 0.4 * k), o = 0.6 * k, posts = e.held === 'posts', paint = e.paint as Paint;
  /** The underside of the cloth, y out from the wall. */
  const under = (y: number) => e.high - lid / cos - up - fall * y, ledger = thick(2, 1.5), ledge = 2.6 * k, skirt = e.edge === 'none' ? 0 : Math.max(6 * k, 4), tv = thick(1.3, 1);
  if (fall > 1) throw Error(name + ' falls too steeply: at most ' + mm(D) + ' mm over ' + mm(D) + ' mm.');
  if (under(D) - skirt < 12 * k) throw Error(name + ' comes down too low at its front: put it higher, or let it fall less.');
  const { span, holes } = wallRoom(P, e.wall, e.high, name);
  checkEnds(name, e.at, h + o, span, e.width);
  const mine = holes.map(([a, z0, b, z1]): OnWall => [a - e.at, z0, b - e.at, z1]), long = P.levels.at(-1)!, band: OnWall = [-h - o, under(ledger) - ledge, h + o, e.high];
  const most = P.open ? long.eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * h), D + o))) - 0.4;
  if (e.high > most) throw Error(name + ' is too high for this wall: at most ' + mm(Math.floor(most * 10) / 10) + ' mm above the table.');
  const hit = mine.filter((q) => meets(q, band, 0.2));
  if (hit.length) {
    const wants = Math.max(...hit.map((q) => q[3])) + (e.high - band[1]) + 0.4;
    throw Error(name + ' meets the wall across a window or a door: ' + (wants <= most && !mine.some((q) => meets(q, [band[0], wants - (e.high - band[1]), band[2], wants], 0.2)) ? 'put it at least ' + mm(Math.ceil(wants)) + ' mm above the table.' : 'move it higher or lower, or make it narrower.'));
  }
  checkJuts(name, P, e.wall, [e.at + band[0], band[1], e.at + band[2], band[3]], 3.4 * k);

  const items: WallItem[] = [], run = (D + o) / cos, deg = (Math.atan(fall) * 180) / Math.PI, x0 = -h - o, x1 = h + o;
  // Broad or narrow stripes from the wall to the front; an odd number, so both ends are alike.
  const count = Math.max(3, Math.round((x1 - x0) / ((e.stripes === 'narrow' ? 5 : 10) * k))) | 1, wide = (x1 - x0) / count, seams = Array.from({ length: count - 1 }, (_, j) => x0 + (j + 1) * wide), sheets = cutAt(x0, x1, seams);
  sheets.forEach(([a, b], c) => items.push({
    key: 'cloth' + half(sheets, c).id, name: ', cloth' + half(sheets, c).name, role: 'roof', up: [0, -Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)], apart: [c * 8 - (sheets.length - 1) * 4, -14, 26], clear: 'z',
    make: (T) => {
      const g0 = a + (c ? 0.05 : 0), g1 = b - (c < sheets.length - 1 ? 0.05 : 0), base = cloth(T, T.box(g0, -run, 0, g1, -GAP, lid), e.colour), bits: Manifold[] = [];
      if (e.stripes !== 'none') for (let j = 1; j < count; j += 2) { const u0 = x0 + j * wide; if (u0 > a - 0.1 && u0 + wide < b + 0.1) bits.push(dyed(T, T.box(Math.max(g0, u0), -run, lid - 0.1, Math.min(g1, u0 + wide), -GAP, lid + up), e.second)); }
      else for (const u of seams) if (u > a + 1 && u < b - 1) bits.push(cloth(T, T.box(u - 0.45, -run + 0.2, lid - 0.1, u + 0.45, -GAP - 0.2, lid + up), e.colour));
      return T.own(T.own(T.union(base, ...bits).rotate([deg, 0, 0])).translate([0, 0, under(0)]));
    },
  }));
  // The hem that hangs from its front edge.
  const face = -(D + o) - fall * cos * (lid + up) - 0.05;
  let hem: Vec2 | null = null;
  if (skirt) {
    const z1 = under(D + o) + lid * cos * 0.8, high = Math.max(z1 - under(D + o) + skirt, e.text ? nameDeep(e.edge, x0, x1, 5.5 * k) : 0), strips = cutAt(x0, x1, seams.map((u) => u + wide / 2));
    hem = [z1 - high, z1];
    const size = Math.min(...strips.filter((_, c) => named(strips.length, c)).map(([a, b]) => fitHeight(e.text, b - a - 8 * k, Math.min(LETTERING.height[1], nameHigh(e.edge, high, x0, x1, 5.5 * k, 0.44)))));
    checkName(e.text, size, 'the edge of ' + name.toLowerCase());
    strips.forEach(([a, b], c) => items.push({
      key: 'hem' + half(strips, c).id, name: ', edge' + half(strips, c).name, role: 'frame', up: OUT, apart: [c * 8 - (strips.length - 1) * 4, -30, 20],
      make: (T) => {
        const all = valance(T, e.edge, x0, x1, z1, high, 5.5 * k), room = T.poly(rect(a + (c ? 0.05 : -1), -1, b - (c < strips.length - 1 ? 0.05 : -1), 1e4)), lay = (cs: Parameters<Tools['sweep']>[0], q0: number, q1: number) => T.sweep(cs, X, Z, [0, face, 0], OUT, q0, q1);
        const cut = T.own(all.intersect(room)), bits = [cloth(T, lay(cut, 0, tv), e.stripes === 'none' ? e.colour : e.second), dyed(T, lay(T.own(T.poly(rect(x0, z1 - 1.1 * k, x1, z1)).intersect(room)), 0.1, tv + 0.35), e.colour)];
        if (e.text && named(strips.length, c)) {
          bits.push(dyed(T, T.own(raisedText(T.wasm, T.own, e.text, size, [(a + b) / 2, z1 - 1.4 * k - size * 0.62], -0.01, LETTERING.depth).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, face - tv, 0, 1])), (e.stripes === 'none' ? e.colour : e.second) === 'pitboard' ? 'signboard' : 'pitboard'));
        }
        return T.union(...bits);
      },
    }));
  }
  // The rail it is laced to along the wall.
  const rails = cutAt(-h, h, seams.map((u) => u + wide / 3)), top = under(ledger + GAP) - 0.05;
  rails.forEach(([a, b], c) => items.push({
    key: 'rail' + half(rails, c).id, name: ', rail on the wall' + half(rails, c).name, role: 'frame', up: OUT, apart: [c * 8 - (rails.length - 1) * 4, -4, 14], clear: 'y',
    make: (T) => { const s = sheet(); section(s, [a + (c ? 0.05 : 0), top - ledge / 2], [b - (c < rails.length - 1 ? 0.05 : 0), top - ledge / 2], ledge, thick(0.9, 0.8)); return steelSheet(T, s, ledger, X, Z, [0, -GAP, 0], OUT, { paint }); },
  }));

  let bottom = band[1];
  const close: OnWall[] = [];
  if (posts) {
    const base = P.out(e.wall, false) + GAP, front = -D + 1.2 * k, t = thick(2.4, 1.6), row = postRow({ x0: -h, x1: h, front, foot: 0, top: under(-front) - 0.05, holes: mine, floor: P.levels[0].floor, apart: e.apart, paint, name, high: 'put it lower, or hold it on brackets.' });
    if (-front - t < base) throw Error(name + ' has its posts on the base of the building: let it reach out at least ' + mm(Math.ceil((base + t + 1.2 * k) * 10) / 10) + ' mm.');
    items.push(...row.items);
    [e.left, e.right].forEach((what, q) => {
      if (what === 'open') return;
      const d = q ? 1 : -1, tc = thick(1.6, 1.2), y0 = GAP + ledger + 0.2, y1 = -front - t - 0.2;
      // One sheet of cloth, printed on its side.
      if (under(y0) - 0.1 > 190) throw Error(name + ' has sides too high to print in one piece: put it at most ' + mm(Math.floor((e.high - under(y0) + 190) * 10) / 10) + ' mm above the table, or leave its sides open.');
      if (P.columns(e.wall).deep) throw Error(name + ' cannot have cloth down its sides beside steel columns: leave them open.');
      // It stands before the wall from the table up to the cloth; what is between the two sides stays free.
      const s0 = h - o - tc - 0.3, s1 = h - o + up + 0.9;
      close.push([e.at + (q ? s0 : -s1), 0, e.at + (q ? s1 : -s0), bottom]);
      items.push({
        key: 'side-' + (q + 1), name: ', ' + (q ? 'right' : 'left') + ' side', role: 'frame', up: [d, 0, 0], apart: [d * 18, -16, 6], clear: 'x',
        make: (T) => {
          const back = P.out(e.wall, false) + 0.3, foot = P.levels[0].floor + 0.3, ring: Ring = y0 < back ? [[back, 0], [y1, 0], [y1, under(y1) - 0.1], [y0, under(y0) - 0.1], [y0, foot], [back, foot]] : [[y0, 0], [y1, 0], [y1, under(y1) - 0.1], [y0, under(y0) - 0.1]];
          const outline = T.poly(ring), a = Math.max(y0, back), lay = (cs: Parameters<Tools['sweep']>[0], to: number, from = 0) => T.sweep(cs, OUT, Z, [d * (h - tc - o), 0, 0], [d, 0, 0], from, to);
          const n = Math.max(1, Math.round((y1 - a) / (12 * k))), lines = Array.from({ length: n - 1 }, (_, j) => a + ((j + 1) * (y1 - a)) / n), high = under(y1), hem = T.own(outline.subtract(T.own(outline.offset(-1.2 * k, 'Miter', 3))));
          const w: Vec2 | null = what === 'window' && y1 - a > 14 * k && high > 26 * k ? [a + 4 * k, y1 - 4 * k] : null, pane = w && rect(w[0], high * 0.42, w[1], high * 0.8), clear = (u: number) => !w || u < w[0] - k || u > w[1] + k;
          const bits: Manifold[] = [cloth(T, T.union(lay(outline, tc), lay(hem, tc + up), ...lines.filter(clear).map((u) => lay(T.own(T.poly(rect(u - 0.45, 0.2, u + 0.45, 1e3)).intersect(outline)), tc + up * 0.8))), e.colour)];
          if (pane) {
            const [[u0, v0], , [u1, v1]] = pane, bar = thick(0.9, 0.8), cols = Math.max(1, Math.round((u1 - u0) / (12 * k)));
            bits.push(dyed(T, lay(pane, tc + up + 0.2), e.second), dyed(T, T.union(...Array.from({ length: cols }, (_, j) => lay(rect(u0 + (j * (u1 - u0)) / cols + bar, v0 + bar, u0 + ((j + 1) * (u1 - u0)) / cols - (j === cols - 1 ? bar : 0), v1 - bar), tc + up + 0.45, tc - 0.2))), 'glass'));
          }
          return T.union(...bits);
        },
      });
    });
  } else {
    const b = brackets({ x0: -h, x1: h, top: (y) => under(y), reach: D * 0.92, low: P.levels[0].floor + 14 * k, holes: mine, paint, name, else: 'choose Posts on the table for Held on, or put it higher.', pitch: 45 });
    // They stand under the rail along the wall.
    items.splice(items.findIndex((p) => p.key.startsWith('rail')), rails.length);
    items.push(...b.items);
    bottom = under(GAP) - b.drop;
  }
  return { items, from: e.at - h - o - 0.2, to: e.at + h + o + 0.2, deep: -face + (skirt ? tv + LETTERING.depth : 0) + 0.3, mirrored: false, at: e.at, high: [bottom, e.high], ...(close.length ? { close } : {}), ...(hem && { edge: { x0, x1, y: face - tv - 0.35, z0: hem[0], z1: hem[1], taken: !!e.text } }) };
}
