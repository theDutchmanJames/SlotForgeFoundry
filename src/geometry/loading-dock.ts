// A loading dock against a wall of a box building, an extra (extras.ts): a
// raised platform on the table in front of its doors, its edge guarded by a
// steel or a rubber strip with bumpers for the lorries, steps or a ramp at its
// ends, railings, and a canopy over it on brackets or posts. Drawn against a
// wall along y = 0 (wall-room.ts), x from the middle of the platform. The
// platform, the steps and the canopy print as they stand; strips, posts,
// brackets and railings on their backs.
import { floorFinish } from './building-texture.ts';
import { num, onWallPick, pick, railingChoices, words, type Field } from './extra-fields.ts';
import type { RailingSpec } from './kit-shapes.ts';
import { barRing } from './lattice.ts';
import { LETTERING, fitHeight, textWidth } from './lettering.ts';
import { board, half, halves, rect, thick } from './plain-shapes.ts';
import type { RailingStyle } from './railing-panel.ts';
import { accent, coat, gusset, rivet, rivetRow, section, sheet, steelSheet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import { boxFaces, dressWalls, finishSettings } from './wall-finish.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const ENDS: [string, string][] = [['none', 'Nothing'], ['steps', 'Steps'], ['ramp', 'A ramp']];
export const DOCK_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 60, 0, 1500), num('length', 'Length', 110, 24, 900), num('depth', 'Reaches out', 34, 12, 120),
  pick('level', 'Top', 'floor', ['floor', 'Level with the floor'], ['own', 'A height of its own']), num('height', 'Its own height', 18, 5, 60),
  pick('surface', 'Surface', 'slabs', ['slabs', 'Concrete slabs'], ['oldconcrete', 'Cracked concrete'], ['decking', 'Planks'], ['chequer', 'Chequer plate'], ['plain', 'Smooth']),
  pick('front', 'Front', 'bays', ['bays', 'Concrete, in bays'], ['brick', 'Bricks'], ['block', 'Concrete blocks'], ['boards', 'Boards']),
  pick('edge', 'Edge', 'steel', ['steel', 'Steel strip, bolted'], ['yellow', 'Yellow and black strip'], ['rubber', 'Rubber strip'], ['none', 'None']),
  pick('bumpers', 'Bumpers', 'doors', ['doors', 'Either side of each door'], ['even', 'All along'], ['none', 'None']),
  pick('left', 'At the left end', 'steps', ...ENDS), pick('right', 'At the right end', 'none', ...ENDS),
  pick('railing', 'Railing', 'bars', ['none', 'None'], ...railingChoices), pick('rails', 'Railing along', 'ends', ['ends', 'The ends'], ['front', 'The ends and the front, open at the doors']),
  pick('canopy', 'Canopy', 'none', ['none', 'None'], ['flat', 'Flat'], ['slope', 'Sloping']), pick('held', 'Canopy on', 'brackets', ['brackets', 'Brackets on the wall'], ['posts', 'Posts']),
  num('headroom', 'Canopy over the platform', 62, 20, 160), words('text', 'Name on the canopy'),
];
export interface DockSettings {
  wall: Side; at: number; length: number; depth: number; level: string; height: number; surface: string; front: string; edge: string; bumpers: string;
  left: string; right: string; railing: string; rails: string; canopy: string; held: string; headroom: number; text: string;
}

const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
/** How steep a sloping canopy falls away from the wall. */
const FALL = Math.tan((10 * Math.PI) / 180);

/** The dock, planned: throws what cannot be, starting with its name. */
export function dockPlan(e: DockSettings, P: WallPlace, name = 'Loading dock'): WallPlan {
  const k = detailScale(), floor = P.levels[0].floor, H = e.level === 'floor' ? floor : e.height, h = e.length / 2, D = e.depth, back = P.out(e.wall, false) + GAP, items: WallItem[] = [];
  if (H < 4 * k - 0.01) throw Error(name + ' is level with a floor only ' + mm(floor) + ' mm up: raise the base of the building to at least ' + mm(4 * k) + ' mm, or give the dock a height of its own.');
  if (D < back + 8 * k) throw Error(name + ' reaches out too little: at least ' + mm(Math.ceil((back + 8 * k) * 10) / 10) + ' mm here.');
  const lid = thick(2, 1.4), Dc = D + 3 * k, zc = H + e.headroom, covered = e.canopy !== 'none', highest = covered ? zc + lid + 0.8 * k : H;
  const { span, holes } = wallRoom(P, e.wall, highest, name);
  if (e.at - h < span[0] - 0.011 || e.at + h > span[1] + 0.011) throw Error(name + ' reaches past the end of the wall: ' + (e.length > span[1] - span[0] ? 'at most ' + mm(span[1] - span[0]) + ' mm long here.' : 'its middle at ' + mm(span[0] + h) + ' to ' + mm(span[1] - h) + ' mm.'));
  const mine = holes.map(([a, z0, b, z1]) => [a - e.at, z0, b - e.at, z1] as const), doors = mine.filter((q) => q[1] < floor + 0.1 && q[0] < h && q[2] > -h);
  if (doors.length && H > floor + 0.05) throw Error(name + ' stands ' + mm(H - floor) + ' mm higher than the floor inside and would cover the foot of a door: make its top level with the floor, and raise the base of the building for a higher dock.');
  if (mine.some((q) => meets(q, [-h, floor + 0.2, h, H + 0.4]) && !doors.includes(q))) throw Error(name + ' would cover the foot of a window: make it lower, or move one of them.');
  if (P.levels[0].openings.some((o) => o.wall === e.wall && o.step && Math.abs(o.at - e.at) < h + o.width / 2 + 3 * k)) throw Error(name + ' stands where a door has a step: take the step away.');

  // The platform. Its back stands clear of the base; over the base it leans in to the wall, at 45 degrees.
  const lean = back - GAP, room = H - floor - GAP, w = room > lean + 1.6 * k ? GAP : back, x0 = -h, x1 = h;
  const side: Ring = w < back ? [[-D, 0], [-back, 0], [-back, floor + GAP], [-w, floor + GAP + lean], [-w, H], [-D, H]] : [[-D, 0], [-back, 0], [-back, H], [-D, H]];
  const eh = Math.min(4.4 * k, H * 0.62), et = thick(1.5, 1), R = rivet(), cuts = halves(x0, x1);
  const S = { frame: thick(2.4, 1.5), edge: thick(1, 0.85), bar: thick(1.7, 1.1) }, railed = e.railing !== 'none', style = e.railing as RailingStyle, inset = Math.max(1.1, 1.2 * k);
  const spec: RailingSpec = { band: 1.6 * k, thick: S.frame, height: 18 * k, post: Math.max(2.6 * k, style === 'lattice' ? 1.75 : 0), tab: 1.2, style };
  const wide = Math.min(D - back, 24 * k), run = (what: string) => (what === 'steps' ? stepsRun(H, k) : what === 'ramp' ? Math.min(H * 4.5, 110 * k) : 0), runs = [run(e.left), run(e.right)];
  // Where a railing stands: across an end, from the steps out; and along the front, not in front of a door.
  type Rail = { key: string; name: string; place: Parameters<Tools['railing']>[0]; up: Vec3 };
  const rails: Rail[] = [];
  if (railed) {
    const front = e.rails === 'front', out = front ? inset + S.frame + 0.4 : 0;
    for (const q of [0, 1]) {
      const y1 = runs[q] ? -back - wide - 0.4 : -Math.max(w, P.out(e.wall, false)) - 0.4, len = D + y1 - out, d = q ? 1 : -1;
      if (len > 8 * k) rails.push({ key: 'endrail-' + (q + 1), name: q ? ', right end railing' : ', left end railing', up: [d, 0, 0], place: { from: [q ? x1 : x0, y1], dir: [0, -1], len, inward: [-d, 0], z: H, inset, spec } });
    }
    if (front) {
      let from = x0 + inset;
      const open: Vec2[] = [...doors.map((q): Vec2 => [q[0] - 2 * k, q[2] + 2 * k]).sort((a, b) => a[0] - b[0]), [x1 - inset, 1e9]], pieces: Vec2[] = [];
      for (const [a, b] of open) { if (a - from > 10 * k) pieces.push(...halves(from, a).map(([u, v]): Vec2 => [u + 0.05, v - 0.05])); from = Math.max(from, b); }
      pieces.forEach(([a, b], i) => rails.push({ key: 'frontrail-' + (i + 1), name: ', front railing' + (pieces.length > 1 ? ' ' + (i + 1) : ''), up: OUT, place: { from: [a, -D], dir: [1, 0], len: b - a, inward: [0, 1], z: H, inset, spec } }));
    }
  }
  cuts.forEach(([a, b], c) => items.push({
    key: 'platform' + half(cuts, c).id, name: ', platform' + half(cuts, c).name, role: 'buildingBase', up: Z, apart: [c * 8 - (cuts.length - 1) * 4, -18, 0], clear: 'z', above: floor + 0.1,
    make: (T) => {
      const { own } = T, top = H - eh - 0.6 * k, foot = 2 * k;
      let solid = T.sweep(side, Y, Z, O, X, x0, x1);
      const ends = boxFaces('dock', x0, -D, x1, -back, [0, top]).filter((f) => !f.id.endsWith('back'));
      if (e.front === 'bays') {
        // Panels sunk between ribs, their heads sloped so that they print standing.
        const deep = Math.min(0.9 * k, 1), n = (l: number) => Math.max(1, Math.round(l / (27 * k)));
        if (top - foot > 3 * k)
          solid = T.minus(solid, ...ends.flatMap((f) => Array.from({ length: n(f.length) }, (_, j) => {
            const l = f.length / n(f.length), u0 = j * l + 1.6 * k, u1 = (j + 1) * l - 1.6 * k, at = (u: number, z: number, i: number): Vec3 => [f.a[0] + f.dir[0] * u + f.inward[0] * i, f.a[1] + f.dir[1] * u + f.inward[1] * i, z];
            return own(T.wasm.Manifold.hull([at(u0, foot, -0.1), at(u1, foot, -0.1), at(u1, top, -0.1), at(u0, top, -0.1), at(u0 + 0.3, foot + 0.3, deep), at(u1 - 0.3, foot + 0.3, deep), at(u1 - 0.3, top - deep * 1.4, deep), at(u0 + 0.3, top - deep * 1.4, deep)]));
          })));
      } else solid = dressWalls(T, solid, e.front, { thick: 6 * k }, ends);
      // Its surface; a steel plate before each door, for the trolleys.
      const settings = finishSettings(), area = T.poly(rect(x0, -D, x1, -w)), plates = e.surface === 'slabs' || e.surface === 'oldconcrete' ? doors.filter((q) => q[0] > x0 + 2 * k && q[2] < x1 - 2 * k && D - back > 24 * k).map((q) => T.poly(rect(q[0] + 1.5 * k, -back - 15 * k, q[2] - 1.5 * k, -back - 1 * k))) : [];
      solid = floorFinish(T.wasm, own, solid, plates.length ? own(area.subtract(own(T.wasm.CrossSection.union(plates)))) : area, H, settings, e.surface, 3, { thick: 3 * k });
      for (const [i, p] of plates.entries()) solid = floorFinish(T.wasm, own, solid, own(p.offset(1.5 - 0.3, 'Miter', 2)), H, settings, 'chequer', 7 + i, { thick: 3 * k });
      const pockets = rails.map((r) => T.railing(r.place).pockets).flat();
      if (pockets.length) solid = T.minus(solid, ...pockets);
      return cuts.length > 1 ? own(solid.intersect(T.box(a, -1e3, -1, b, 1e3, 1e3))) : solid;
    },
  }));
  for (const r of rails) items.push({ key: r.key, name: r.name, role: 'frame', up: r.up, apart: [r.up[0] * 14, -26, 12], clear: r.up[0] ? 'x' : undefined, make: (T) => { const p = T.railing(r.place).panel; return style === 'glass' ? p : coat(T.own, p); } });

  // The strip along its edge, and the bumpers on it; without a strip each bumper is glued on by itself.
  const strips = halves(x0, x1, 0.56), bw = 5.4 * k, bh = Math.min(10 * k, H - 1 * k), bout = 2.6 * k, places: number[] = [];
  if (e.bumpers !== 'none') {
    const near = e.bumpers === 'doors' && doors.length ? doors.flatMap((q) => [q[0] - 1 * k, q[2] + 1 * k]) : Array.from({ length: Math.max(2, Math.round(e.length / (32 * k))) }, (_, j, all = Math.max(2, Math.round(e.length / (32 * k)))) => x0 + ((j + 0.5) * e.length) / all);
    for (let u of near.sort((a, b) => a - b)) {
      if (e.edge !== 'none') for (const [, v] of strips.slice(0, -1)) if (Math.abs(u - v) < bw / 2 + 1) u = v + (u < v ? -1 : 1) * (bw / 2 + 1);
      u = Math.min(x1 - bw / 2 - 0.5 * k, Math.max(x0 + bw / 2 + 0.5 * k, u));
      if (!places.length || u - places.at(-1)! > bw + 2 * k) places.push(u);
    }
  }
  const face = -D - 0.05, bumper = (T: Tools, u: number) => {
    // A block of rubber with two grooves across it and a bolt in each.
    const at = (a: number, z0: number, z1: number, i: number): Vec3[] => [[u - a, face - i, z0], [u + a, face - i, z0], [u + a, face - i, z1], [u - a, face - i, z1]], deep = et + bout, c = 0.7 * k, z1 = H - 0.4 * k, z0 = H - bh;
    const block = T.own(T.wasm.Manifold.hull([...at(bw / 2, z0, z1, 0), ...at(bw / 2, z0, z1, deep - c), ...at(bw / 2 - c, z0 + c, z1 - c, deep)]));
    const slot = (z: number) => T.box(u - bw, face - deep - 1, z - 0.45 * k, u + bw, face - deep + 0.8 * k, z + 0.45 * k), bolt = (z: number) => T.sweep(T.own(T.own(T.wasm.CrossSection.circle(R.r * 1.3, 12)).translate([u, z])), X, Z, [0, face, 0], OUT, deep - 0.7 * k, deep + 1);
    return coat(T.own, T.minus(block, slot(z0 + (z1 - z0) * 0.33), slot(z0 + (z1 - z0) * 0.67), ...(bh > 7 * k ? [bolt((z0 + z1) / 2)] : [])), 'rubber');
  };
  if (e.edge !== 'none')
    strips.forEach(([a, b], c) => items.push({
      key: 'edge' + half(strips, c).id, name: (e.edge === 'rubber' ? ', rubber strip' : ', steel strip') + half(strips, c).name, role: 'frame', up: OUT, apart: [c * 8 - (strips.length - 1) * 4, -30, 2],
      make: (T) => {
        const z0 = H - eh, lay = (r: Ring, to: number) => T.sweep(r, X, Z, [0, face, 0], OUT, 0, to), here = places.filter((u) => u > a && u < b), free = (u: number, by: number) => here.every((q) => Math.abs(q - u) > bw / 2 + by);
        const paint: Paint = e.edge === 'rubber' ? 'rubber' : e.edge === 'yellow' ? 'yellow' : 'steel', bits: Manifold[] = [];
        let strip: Manifold;
        if (e.edge === 'rubber') {
          // Two round ridges with a groove between them.
          const ridge = (z: number): Ring => Array.from({ length: 13 }, (_, j): Vec2 => { const g = (j * Math.PI) / 12; return [z + (eh / 4) * Math.cos(g), et * 0.5 + Math.min(eh / 4, 1.3 * k) * Math.sin(g)]; });
          strip = T.union(lay(rect(a, z0, b, H), et * 0.6), ...[0.25, 0.75].map((q) => T.sweep([...ridge(z0 + eh * q), [z0 + eh * (q - 0.25), 0.05], [z0 + eh * (q + 0.25), 0.05]], Z, OUT, [0, face, 0], X, a, b)));
        } else {
          const lip = 0.9 * k;
          strip = T.union(lay(rect(a, z0, b, H), et * 0.75), lay(rect(a, H - lip, b, H), et), ...(eh > 3.4 * k ? [lay(rect(a, z0, b, z0 + lip * 0.8), et)] : []));
          if (e.edge === 'yellow') {
            const n = Math.round((b - a) / (5.2 * k)), step = (b - a) / n, room = T.poly(rect(a + 0.05, z0 + lip, b - 0.05, H - lip - 0.05)), slant = Array.from({ length: n + 2 }, (_, j) => T.poly(barRing([a + (j - 1) * step, z0], [a + (j - 1) * step + eh, H], 1.9 * k)));
            bits.push(accent(T.own, T.sweep(T.own(T.own(T.wasm.CrossSection.union(slant)).intersect(room)), X, Z, [0, face, 0], OUT, et * 0.5, et * 0.75 + 0.35), 'iron'));
          } else for (let u = a + 3 * k; u < b - 2 * k; u += 8 * k) if (free(u, 1.4 * k)) bits.push(T.sweep(T.own(T.own(T.wasm.CrossSection.circle(R.r * 1.2, 12)).translate([u, z0 + (eh - lip) / 2 + 0.1 * k])), X, Z, [0, face, 0], OUT, 0.1, et * 0.75 + R.high));
        }
        return T.union(coat(T.own, strip, paint), ...bits.map((q) => (e.edge === 'yellow' ? q : coat(T.own, q, paint))), ...here.map((u) => (e.edge === 'rubber' ? bumper(T, u) : accent(T.own, bumper(T, u), 'rubber'))));
      },
    }));
  else places.forEach((u, i) => items.push({ key: 'bumper-' + (i + 1), name: ', bumper ' + (i + 1), role: 'frame', up: OUT, apart: [0, -30, 0], make: (T) => bumper(T, u) }));

  // Steps or a ramp at its ends, beside the wall, a low cheek along their open side.
  [e.left, e.right].forEach((what, q) => {
    if (what === 'none') return;
    const d = q ? 1 : -1, L = runs[q], xe = (q ? x1 : x0) + d * 0.1, at = (u: number) => xe + d * (L - u), y1 = -back, y0 = -back - wide, cheek = thick(2, 1.4), where = q ? 'right' : 'left';
    const slab = (r: Ring, from: number, to: number) => (T: Tools) => T.sweep(r.map(([u, v]): Vec2 => [at(u), v]), X, Z, O, Y, from, to);
    const n = stepCount(H, k), rise = H / n, tread = L / (n - 1), line = (u: number) => (what === 'steps' ? (u / tread + 1) * rise : (u / L) * H);
    items.push({
      key: what + '-' + (q + 1), name: what === 'steps' ? ', steps at the ' + where : ', ramp at the ' + where, role: 'buildingBase', up: Z, apart: [d * 22, -18, 0],
      make: (T) => {
        const { own } = T, lip = 1.6 * k;
        if (what === 'steps') {
          const ring: Ring = [[0, 0]];
          for (let j = 0; j < n - 1; j++) ring.push([j * tread, (j + 1) * rise], [(j + 1) * tread, (j + 1) * rise]);
          ring.push([L, 0]);
          // Two grooves along the nose of each step.
          const grooves = Array.from({ length: n - 1 }, (_, j) => [1.1 * k, 2.3 * k].map((u) => slab(rect(j * tread + u, (j + 1) * rise - 0.35, j * tread + u + Math.max(0.4, 0.45 * k), (j + 1) * rise + 1), y0 + cheek + 0.8 * k, y1 - 1 * k)(T))).flat();
          return own(T.union(T.minus(slab(ring, y0, y1)(T), ...grooves), slab([[0, 0], [0, rise + lip], [L, H + lip], [L, 0]], y0, y0 + cheek)(T)).simplify(1e-4));
        }
        const toe = Math.max(0.8, 1 * k), ring: Ring = [[0, 0], [0, toe], [L, H], [L, 0]], ribs = Array.from({ length: Math.max(3, Math.floor(L / (5 * k))) }, (_, j, all = Math.max(3, Math.floor(L / (5 * k)))) => { const u = ((j + 0.7) * L) / all, v = toe + ((H - toe) * u) / L; return slab([[u, v - 0.4], [u + Math.max(0.5, 0.6 * k), v - 0.4], [u + Math.max(0.5, 0.6 * k), v + 1], [u, v + 1]], y0 + cheek + 0.8 * k, y1 - 1 * k)(T); });
        return own(T.union(T.minus(slab(ring, y0, y1)(T), ...ribs), slab([[0, 0], [0, toe + lip], [L, H + lip], [L, 0]], y0, y0 + cheek)(T)).simplify(1e-4));
      },
    });
    if (!railed) return;
    // Its handrail, glued to the outside of the cheek, on posts from the ground.
    items.push({
      key: 'handrail-' + (q + 1), name: ', handrail at the ' + where, role: 'frame', up: OUT, apart: [d * 22, -34, 6], make: (T) => {
        const s = sheet(), p = thick(2, 1.4), high = 16 * k, posts = Math.max(1, Math.round((L - p) / (24 * k))), u0 = p / 2, u1 = L - p / 2 - 0.1, v = (u: number, up: number): Vec2 => [at(u), line(Math.max(0, u)) + up];
        for (let j = 0; j <= posts; j++) { const u = u0 + (j * (u1 - u0)) / posts; s.full.push(rect(at(u) - p / 2, 0, at(u) + p / 2, line(u) + high - p * 0.4)); }
        s.full.push(barRing(v(0, high - p / 2), v(L - 0.1, high - p / 2), p));
        s.bars.push(barRing(v(u0, high * 0.55), v(u1, high * 0.55), p * 0.8));
        return steelSheet(T, s, S.frame, X, Z, [0, y0 - 0.05, 0], OUT, { within: [Math.min(at(0), at(L)), 0, Math.max(at(0), at(L)) , 1e3] });
      },
    });
  });

  let edge: WallPlan['edge'];
  if (covered) canopy();
  const guard = et + (places.length ? bout : 0) + 0.4;
  return { items, from: e.at + x0 - Math.max(runs[0] + 0.2, covered ? 1.6 * k : 0) - 0.3, to: e.at + x1 + Math.max(runs[1] + 0.2, covered ? 1.6 * k : 0) + 0.3, deep: Math.max(D + guard, covered ? Dc + 4 * k : 0, back + wide + S.frame + R.high + 0.3), mirrored: false, at: e.at, ...(edge && { edge }) };

  /** The canopy: a ribbed sheet with a gutter's edge round it, its ledger on the wall, and what carries it. */
  function canopy() {
    const fall = e.canopy === 'slope' ? FALL : 0, deg = (Math.atan(fall) * 180) / Math.PI, over = 1.6 * k, a0 = Math.max(x0 - over, span[0] - e.at), a1 = Math.min(x1 + over, span[1] - e.at), ledge = 2.8 * k, ledger = thick(2.2, 1.5), under = (y: number) => zc + fall * y;
    const most = Math.min(P.under(e.wall, e.at + a0, Dc), P.under(e.wall, e.at + a1, Dc)) - lid - 0.8 * k - 0.4;
    if (zc > most) throw Error(name + ' has its canopy too high for this wall: at most ' + mm(Math.max(0, most - H)) + ' mm over the platform.');
    const hit = mine.filter((q) => meets(q, [a0, zc - ledge, a1, zc + lid + 1.6 * k], 0.3));
    if (hit.length) {
      const up = Math.max(...hit.map((q) => q[3])) + ledge + 0.5 - H;
      throw Error(name + ' has its canopy across a window or a door: ' + (up <= most - H && !mine.some((q) => meets(q, [a0, H + up - ledge, a1, H + up + lid + 1.6 * k])) ? 'put it at least ' + mm(Math.ceil(up)) + ' mm over the platform.' : 'move it higher or lower, or make the dock shorter.'));
    }
    const sheets = halves(a0, a1, 0.47), n = Math.max(2, Math.round((a1 - a0) / (8 * k))), rib = Math.max(0.9, 1.1 * k), step = (a1 - a0 - rib) / n;
    const long = Dc / Math.cos((deg * Math.PI) / 180), lying = (T: Tools, s: Manifold) => T.own(T.own(s.rotate([deg, 0, 0])).translate([0, 0, zc]));
    sheets.forEach(([a, b], c) => items.push({
      key: 'canopy' + half(sheets, c).id, name: ', canopy' + half(sheets, c).name, role: 'roof', up: [0, -Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)], apart: [c * 8 - (sheets.length - 1) * 4, -14, 34], clear: 'z',
      make: (T) => {
        const rim = 1.5 * k, bits = [T.box(a0, -long, 0, a1, -GAP, lid), T.box(a0, -long, 0, a1, -long + rim, lid + rim), ...Array.from({ length: n + 1 }, (_, j) => T.box(a0 + j * step, -long, 0, a0 + j * step + rib, -GAP, lid + 0.8 * k))];
        const whole = lying(T, T.union(...bits));
        return sheets.length > 1 ? T.own(whole.intersect(T.box(a, -1e3, -1, b, 1e3, 1e4))) : whole;
      },
    }));
    const ledges = halves(x0, x1, 0.55), top = under(-ledger) - 0.05;
    ledges.forEach(([a, b], c) => items.push({
      key: 'ledger' + half(ledges, c).id, name: ', rail on the wall' + half(ledges, c).name, role: 'frame', up: OUT, apart: [c * 8 - (ledges.length - 1) * 4, -4, 22], clear: 'y',
      make: (T) => { const s = sheet(); section(s, [a, top - ledge / 2], [b, top - ledge / 2], ledge, S.edge); return steelSheet(T, s, ledger, X, Z, [0, -GAP, 0], OUT); },
    }));
    if (e.text) {
      // The name of the firm along its front edge, as large as fits.
      const wide = Math.min(a1 - a0, 180), size = fitHeight(e.text, wide - 6 * k, Math.min(LETTERING.height[1], 7 * k)), long2 = Math.min(wide, textWidth(e.text, size) + 9 * k), deep = thick(1.6, 1.2), z0 = under(-Dc) - 0.8 * k, y = -Dc - Math.sin((deg * Math.PI) / 180) * (lid + 1.5 * k) - 0.05 - deep;
      items.push({ key: 'sign', name: ', name board', role: 'wall', up: OUT, apart: [0, -26, 34], make: (T) => board({ ...T, k } as Parameters<typeof board>[0], [-long2 / 2, z0, long2 / 2, z0 + size / 0.62], y, deep, e.text, true) });
    }
    edge = { x0: a0, x1: a1, y: -Dc - Math.sin((deg * Math.PI) / 180) * (lid + 1.5 * k) - 0.05, z0: under(-Dc), z1: under(-Dc) + (lid + 1.5 * k) * Math.cos((deg * Math.PI) / 180), taken: !!e.text };
    const front = -D + inset + S.frame + 1.2 * k + (railed && e.rails === 'front' ? S.frame + 0.4 : 0);
    if (e.held === 'posts') {
      const post = thick(3.4, 2), f = S.frame, z1 = under(front) - 0.05, u0 = x0 + inset + S.frame + 0.6 * k + post / 2, u1 = x1 - inset - S.frame - 0.6 * k - post / 2, bays = Math.max(1, Math.round((u1 - u0) / (46 * k))), at = (j: number) => u0 + (j * (u1 - u0)) / bays, beam = 4.4 * k;
      const joints = halves(u0 - post / 2, u1 + post / 2).slice(1).map(([v]) => { const j = Math.min(bays - 1, Math.max(0, Math.round((v - u0) / ((u1 - u0) / bays) - 0.5))); return at(j + 0.5); }), ends = [u0 - post / 2 - 0.6 * k, ...joints, u1 + post / 2 + 0.6 * k];
      if (z1 - H > 190) throw Error(name + ' has its canopy too high for posts in one piece: at most ' + mm(190 * 0.98) + ' mm over the platform.');
      ends.slice(1).forEach((b, c) => items.push({
        key: 'posts' + (bays && ends.length > 2 ? '-' + (c + 1) : ''), name: ', posts' + (ends.length > 2 ? ' ' + (c + 1) + ' of ' + (ends.length - 1) : ''), role: 'frame', up: OUT, apart: [c * 8 - (ends.length - 2) * 4, -24, 16],
        make: (T) => {
          const s = sheet();
          section(s, [u0 - post / 2, z1 - beam / 2], [u1 + post / 2, z1 - beam / 2], beam, S.edge);
          for (let j = 0; j <= bays; j++) {
            const u = at(j), foot = 1.5 * k;
            section(s, [u, H + 0.05], [u, z1], post, S.edge);
            s.full.push(rect(u - post / 2 - 0.6 * k, H + 0.05, u + post / 2 + 0.6 * k, H + foot));
            for (const du of [-1, 1]) if ((du < 0 && j) || (du > 0 && j < bays)) {
              // A curved brace to the beam, with a gusset in its corner.
              const r = Math.min(9 * k, (u1 - u0) / bays / 3), c0: Vec2 = [u + du * (post / 2 + r), z1 - beam - r], arc = (q: number) => Array.from({ length: 9 }, (_, i): Vec2 => { const g = (i * Math.PI) / 16; return [c0[0] - du * q * Math.cos(g), c0[1] + q * Math.sin(g)]; });
              s.bars.push([...arc(r + S.bar * 0.5), ...arc(r - S.bar * 0.5).reverse()]);
              gusset(s, [u + du * (post / 2 - 0.05), z1 - beam + 0.05], du, -1, r * 0.55);
            }
          }
          for (const v of joints) { s.plates.push(rect(v - 4 * k, z1 - beam, v + 4 * k, z1)); for (const d of [-2.6, -1.2, 1.2, 2.6]) rivetRow(s, [v + d * k, z1 - beam + 1.2 * k], [v + d * k, z1 - 1.2 * k], 2.4 * k); }
          rivetRow(s, [u0, z1 - beam + S.edge + R.r * 1.4], [u1, z1 - beam + S.edge + R.r * 1.4], 4 * k);
          // Its head as the canopy slopes.
          const solid = steelSheet(T, s, f, X, Z, [0, front, 0], OUT, { within: [ends[c], 0, b, 1e4] });
          return fall ? T.own(solid.trimByPlane([0, fall, -1], -(zc - 0.05) / Math.hypot(1, fall))) : solid;
        },
      }));
      return;
    }
    // Brackets on the wall, beside the windows and doors.
    const tb = thick(2.4, 1.5), count = Math.max(2, Math.round((x1 - x0) / (40 * k)) + 1), z1 = zc, reach = Dc * 0.86, free = (u: number, drop: number) => !mine.some((q) => meets(q, [u - tb / 2 - 1.6, z1 - drop, u + tb / 2 + 1.6, z1]));
    const tries = [20, 16, 12, 9, 7].map((v) => v * k + fall * reach).filter((v) => z1 - v > H + 2 * k).map((drop) => {
      const found: number[] = [];
      for (let j = 0; j < count; j++) {
        const want = x0 + tb / 2 + 1 * k + (j * (x1 - x0 - tb - 2 * k)) / (count - 1);
        for (let q = 0; q <= 24; q++) { const u = [want + (q * k) / 1.5, want - (q * k) / 1.5].find((v) => v > x0 + tb / 2 && v < x1 - tb / 2 && free(v, drop) && found.every((o) => Math.abs(o - v) > tb + 5 * k)); if (u !== undefined) { found.push(u); break; } }
      }
      return { drop, found };
    }), best = tries.find((t) => t.found.length >= Math.max(2, Math.ceil(count * 0.7))) ?? tries.find((t) => t.found.length >= 2);
    if (!best) throw Error(name + ' has no room for the brackets of its canopy between the windows and doors: put it higher, or on posts.');
    best.found.sort((a, b) => a - b).forEach((u, i) => items.push({
      key: 'bracket-' + (i + 1), name: ', bracket ' + (i + 1), role: 'frame', up: X, apart: [0, -8, 12], clear: 'x',
      make: (T) => {
        // Drawn out from the wall: under the canopy, behind the ledger a notch.
        const s = sheet(), m = thick(2.4, 1.5), low = z1 - best.drop, v = (y: number) => zc - fall * y - 0.05, w0 = ledger + GAP + 0.1;
        section(s, [w0 - 1, v(w0 - 1) - m / 2], [reach, v(reach) - m / 2], m, S.edge);
        s.full.push(rect(GAP, low, GAP + m, top - ledge - 0.1), rect(GAP, top - ledge - 0.1 - m, w0 + m, top - ledge - 0.1), rect(w0, top - ledge - 0.1 - m, w0 + m, v(w0) - m * 0.4));
        s.full.push(barRing([GAP + m * 0.6, low + m * 0.6], [reach - m * 0.6, v(reach) - m * 0.6], S.bar * 1.25));
        if (best.drop > 11 * k) { const c: Vec2 = [reach * 0.45, v(reach * 0.45) - m * 0.5], f = (reach * 0.45) / reach; s.bars.push(barRing(c, [GAP + reach * f, low + (v(reach) - low) * f], S.bar)); gusset(s, [w0 + m - 0.05, v(w0 + m) - m + 0.1], 1, -1, best.drop * 0.3); }
        const poly: Ring = [[GAP - 1, low - 1], [reach, low - 1], [reach, v(reach)], [w0, v(w0)], [w0, top - ledge - 0.1], [GAP - 1, top - ledge - 0.1]];
        const solid = steelSheet(T, s, tb, OUT, Z, [u - tb / 2, 0, 0], X, { within: [GAP, low, reach, zc] });
        return T.own(T.own(solid.intersect(T.sweep(poly, OUT, Z, O, X, u - tb, u + tb))).simplify(2e-3));
      },
    }));
  }
}
const stepCount = (H: number, k: number) => Math.max(2, Math.ceil(H / (5.6 * k) - 1e-6));
const stepsRun = (H: number, k: number) => (stepCount(H, k) - 1) * Math.max((H / stepCount(H, k)) * 1.2, 5 * k);
