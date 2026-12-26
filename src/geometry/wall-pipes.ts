// Pipes and ventilation ducts on the outside of a box building, an extra
// (extras.ts): one to four round pipes side by side or a square duct, up a wall,
// along it, or up and then along; with flanged joints, brackets to the wall,
// valves with a handwheel, and at their end a bend into the wall, a cowl, a hood
// or a bolted plate. Drawn against a wall along y = 0 (wall-room.ts), x from
// where they start, running to the right and mirrored for the left. Each pipe has
// a flat along its back, so that it prints lying on it; so do its bends.
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { barRing } from './lattice.ts';
import { half, halves, rect, thick } from './plain-shapes.ts';
import { accent, coat, rivet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const PIPE_FIELDS: readonly Field[] = [
  onWallPick('right'), pick('kind', 'Kind', 'round', ['round', 'Round pipes'], ['duct', 'Square ventilation duct']),
  pick('count', 'Side by side', '2', ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']), num('size', 'Thickness', 9, 3, 34),
  pick('run', 'They run', 'up', ['up', 'Up the wall'], ['along', 'Along the wall'], ['both', 'Up, then along the wall']),
  num('at', 'Start from the left end', 40, 0, 1500), num('low', 'Begin above the table', 0, 0, 400),
  pick('to', 'Up to', 'over', ['over', 'Over the roof edge'], ['roof', 'Just under the roof edge'], ['height', 'A height of its own']), num('height', 'Height along the wall', 60, 10, 700),
  num('length', 'Length along the wall', 90, 20, 1500), pick('side', 'Along to', 'right', ['right', 'The right'], ['left', 'The left']),
  pick('end', 'At the end', 'cowl', ['cowl', 'A cowl'], ['hood', 'A hood, or a swan neck'], ['wall', 'Into the wall'], ['shut', 'A bolted plate']),
  pick('valve', 'Valves', 'wheel', ['wheel', 'With a handwheel'], ['none', 'None']),
  pick('paint', 'Colour', 'mixed', ['mixed', 'Each its own'], ['steel', 'Steel'], ['lagging', 'Pale lagging'], ['green', 'Green'], ['yellow', 'Yellow'], ['iron', 'Dark iron'], ['rust', 'Rust']),
];
export interface PipeSettings { wall: Side; kind: string; count: string; size: number; run: string; at: number; low: number; to: string; height: number; length: number; side: string; end: string; valve: string; paint: string }

const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
/** Each pipe's share of the thickest, and its own colour. */
const PIPES: readonly (readonly [number, Paint])[] = [[1, 'lagging'], [0.74, 'green'], [0.86, 'steel'], [0.6, 'yellow']];
const circle = ([u, v]: Vec2, r: number, n = 48): Ring => Array.from({ length: n }, (_, j): Vec2 => [u + r * Math.cos((j * 2 * Math.PI) / n), v + r * Math.sin((j * 2 * Math.PI) / n)]);

/** One pipe or the duct: its half width and how far it stands out from its flat back; the same of its flanges; its place among the others. */
interface Pipe { r: number; half: number; deep: number; flange: number; o: number; paint: Paint }

/** The pipes, planned: throws what cannot be, starting with their name. */
export function pipePlan(e: PipeSettings, P: WallPlace, name = 'Pipes and ducts'): WallPlan {
  const k = detailScale(), duct = e.kind === 'duct', gap = 2.2 * k, ft = thick(1.6, 1.1), R = rivet(), items: WallItem[] = [];
  const list = (duct ? [1] : PIPES.slice(0, Number(e.count)).map(([share]) => share)).map((share, i): Pipe => {
    const r = Math.max(1.3, (e.size / 2) * share), paint = e.paint === 'mixed' ? (duct ? 'steel' : PIPES[i][1]) : (e.paint as Paint);
    return { r, half: r, deep: duct ? r * 1.25 : r * (1 + Math.SQRT1_2), flange: duct ? r + Math.max(0.8, 1.1 * k) : r * 1.2 + Math.max(0.7, 1 * k), o: 0, paint };
  });
  let wide = 0;
  for (const p of list) { p.o = wide + p.flange; wide += 2 * p.flange + gap; }
  wide -= gap;
  for (const p of list) p.o -= wide / 2;
  const n = list.length, last = list[n - 1], most = Math.max(...list.map((p) => p.flange)), ear = wide / 2 + 2.6 * k, mirrored = e.run !== 'up' && e.side === 'left', s = mirrored ? -1 : 1;
  const up = e.run === 'up', level = up ? 0 : e.height;
  // Out past what stands on the wall, the overhang of the roof they go over, and steel columns.
  const columns = P.columns(e.wall), over = up && e.to === 'over', off = Math.max(P.out(e.wall, over), columns.deep) + 1.6 * Math.max(1, k), deepest = off + Math.max(...list.map((p) => Math.max(p.deep + 1.4 * k, duct ? (e.end === 'hood' ? p.deep * 1.55 : 0) : e.valve === 'wheel' ? stemTop(p) + thick(1.4, 1) : 0))) + 0.2;
  if (over && P.gutter(e.wall)) throw Error(name + ' would go through the gutter over this wall: let them end just under the roof edge, or choose a wall without a gutter.');
  const roofAt = (us: number[]) => Math.min(...us.map((u) => P.under(e.wall, e.at + s * u, deepest)));
  const outlet = e.end === 'cowl' ? (duct ? e.size * 0.9 : 0) + 6 * k + most : e.end === 'hood' ? e.size * 1.6 + 3 * k : e.end === 'shut' ? 2 * k : most;
  const reach = up ? ear : e.length, bend = most * 1.6 + last.r + 1.5 * k, X0 = last.o + bend, Z0 = level - X0;
  // How much higher, or further, each goes than the lowest, so that their ends keep clear of each other.
  const neck = (p: Pipe) => p.r * 1.25 + p.flange * 0.5 + 1 * k, turns = (i: number) => (n > 1 && i < Math.ceil(n / 2) ? -1 : 1);
  const later = list.map((p, i) => {
    if (duct) return 0;
    if (e.end === 'cowl') return n > 1 && i % 2 === 0 ? 5.5 * k + most * 1.5 : 0;
    if (e.end !== 'hood') return 0;
    if (!up) return last.o - p.o;
    const inner = turns(i) < 0 ? i : n - 1 - i;
    return inner ? neck(list[turns(i) < 0 ? i - 1 : i + 1]) + 2 * most + 3 * k : 0;
  });
  const extra = Math.max(...later) + outlet, ends = e.end === 'hood' && !duct ? Math.max(...list.map((p) => Math.abs(p.o) + 2 * neck(p) + p.flange)) : 0, half0 = Math.max(ear, up ? ends : 0);
  let top = level;
  if (up) {
    if (e.to === 'over') top = P.edge(e.wall, e.at) + 12 * k;
    else if (e.to === 'roof') top = roofAt([-half0, half0]) - extra - 1 * k;
    else top = e.height;
  }
  const end = up ? top : reach;
  // The room they take on the wall, each a box: up it, and along it.
  const boxes: OnWall[] = [], grounded = e.low <= 0.01 && e.run !== 'along';
  const z0 = grounded ? 0 : e.low, foot = grounded ? 0 : e.low - most;
  if (e.run !== 'along') boxes.push([-(up ? half0 : ear), foot, up ? half0 : ear, up ? top + extra : level + wide / 2]);
  if (!up) boxes.push([e.run === 'along' ? -most : -ear, level - ear - (e.end === 'hood' && !duct ? most * 2 + 4 * k : 0), reach + extra, level + ear]);
  const high = Math.max(...boxes.map((b) => b[3])), { span, holes } = wallRoom(P, e.wall, Math.min(high, P.levels.at(-1)!.eave), name);
  const onWall = (b: OnWall, at = e.at): OnWall => [Math.min(at + s * b[0], at + s * b[2]), b[1], Math.max(at + s * b[0], at + s * b[2]), b[3]];
  const fits = (at: number) => boxes.every((b) => { const q = onWall(b, at); return q[0] > span[0] - 0.011 && q[2] < span[1] + 0.011 && !holes.some((h) => meets(q, h, 0.3)); });
  const floor = P.levels[0].floor;
  if (!grounded && e.run !== 'along' && foot < floor) throw Error(name + ' begin ' + mm(e.low) + ' mm up: begin at 0, on the table, or at ' + mm(Math.ceil(floor + most)) + ' mm or more, on the wall.');
  if (!up && level - ear < floor) throw Error(name + ' run too low along the wall: at least ' + mm(Math.ceil(floor + ear)) + ' mm up.');
  if (e.run === 'both' && Z0 - z0 < 14 * k) throw Error(name + ' have no room to go up before they turn along the wall: at least ' + mm(Math.ceil(z0 + X0 + 14 * k)) + ' mm high.');
  if (e.run === 'both' && reach - X0 < 12 * k) throw Error(name + ' have no room to run along the wall after their bend: at least ' + mm(Math.ceil(X0 + 12 * k)) + ' mm long.');
  if (up && top - z0 < 16 * k) throw Error(name + ' are too short here: at least ' + mm(Math.ceil(z0 + 16 * k)) + ' mm high.');
  if (Math.max(wide + last.half, e.run === 'both' ? bend + wide + ft : 0, deepest - off + outlet) > 184) throw Error(name + ' are too thick to fit the plate: take fewer, or thinner ones.');
  if (!over) {
    const roof = roofAt([boxes.at(-1)![0], boxes.at(-1)![2]]) - 0.5 * k;
    if (high > roof + 0.01) throw Error(name + ' reach the roof: at most ' + mm(Math.floor((up ? top : level) - high + roof)) + ' mm high here' + (up ? ', or let them go over the roof edge.' : '.'));
  }
  if (!fits(e.at)) {
    const long = span[1] - span[0], near = Array.from({ length: Math.ceil(long) }, (_, j) => Math.floor(span[0] + j)).filter(fits).sort((a, b) => Math.abs(a - e.at) - Math.abs(b - e.at))[0], here = boxes.map((b) => onWall(b)), past = here.some((q) => q[0] < span[0] - 0.011 || q[2] > span[1] + 0.011);
    throw Error(name + (past ? ' reach past the end of the wall' : ' run across a window or a door') + ': ' + (near === undefined ? (up ? 'there is no room for them on this wall. Take fewer or thinner ones.' : 'make them shorter, or change their height.') : 'start them at ' + mm(near) + ' mm from the left end.'));
  }

  const back = -off, label = (i: number) => (duct ? ', duct' : n > 1 ? ', pipe ' + (i + 1) : ', pipe');
  /** A pipe seen from its end, flat at its back: across it, and out from the wall. */
  const ring = (T: Tools, r: number, p: Pipe): CrossSection => duct ? T.poly(rect(-r, 0, r, p.deep + r - p.r)) : T.own(T.poly(circle([0, p.r * Math.SQRT1_2], r, 64)).intersect(T.poly(rect(-3 * r, 0, 3 * r, 4 * r))));
  const painted = (T: Tools, m: Manifold, p: Pipe) => coat(T.own, m, p.paint);
  /** Flanges in bare steel on lagging, else in the colour of the pipe. */
  const trim = (T: Tools, m: Manifold, p: Pipe) => (p.paint === 'lagging' ? accent(T.own, m, 'steel') : p.paint === 'rust' ? accent(T.own, m, 'iron') : painted(T, m, p));

  /** A straight run, up (upright) or along, of every pipe: the joints and the brackets are shared. */
  const straight = (key: string, what: string, upright: boolean, from: number, to: number, first: 'foot' | 'wall' | 'joint', closing: string) => {
    const joint = closing === 'joint', cuts = halves(from, to + (joint ? 0 : extra)), across = (p: Pipe) => (upright ? p.o : level - p.o), A = upright ? X : Z, S = upright ? Z : X;
    const mids: number[] = [], pairs: number[][] = [], stems: (number | null)[] = [];
    cuts.forEach(([a, b0], c) => {
      const b = c === cuts.length - 1 ? to : b0, m = Math.max(1, Math.round((b - a) / (46 * k))), l = (b - a) / m;
      pairs.push(Array.from({ length: m - 1 }, (_, j) => a + (j + 1) * l));
      for (let j = 0; j < m; j++) mids.push(a + (j + 0.5) * l);
      stems.push(e.valve === 'wheel' && c === 0 && l > 26 * k ? a + (l / 2) * 0.5 + 0.6 * k : null);
    });
    list.forEach((p, i) => cuts.forEach(([a, b], c) => {
      const final = c === cuts.length - 1, stop = final ? to + (joint ? 0 : later[i]) : b, a1 = a + (c ? 0.04 : 0), b1 = stop - (final ? 0 : 0.04), stem = duct ? null : stems[c];
      items.push({
        key: key + '-' + (i + 1) + half(cuts, c).id, name: label(i) + what + half(cuts, c).name, role: 'frame', up: OUT, apart: upright ? [0, -16, c * 10] : [c * 10, -16, 0],
        make: (T) => {
          const { own } = T, origin: Vec3 = upright ? [across(p), back, 0] : [0, back, across(p)], lay = (r: number, v0: number, v1: number) => T.sweep(ring(T, r, p), A, OUT, origin, S, v0, v1), bits: Manifold[] = [];
          /** Drawn along the run: s along it, q out from the back, over the whole width u0 to u1. */
          const profile = (pts: Ring, u0: number, u1: number) => T.sweep(pts, S, OUT, origin, A, u0, u1), cq = p.r * Math.SQRT1_2;
          let body = lay(p.r, a1, b1);
          if (c === 0 && first === 'wall') body = T.union(body, turned(T, p, a1, -1));
          else if (c === 0 && first === 'foot') bits.push(lay(p.flange + 0.7 * k, 0, 0.9 * ft));
          bits.push(...(c === 0 && first === 'wall' ? [] : [lay(p.flange, a1, a1 + ft * (c === 0 && first === 'foot' ? 1.8 : 1))]));
          for (const m of pairs[c]) bits.push(lay(p.flange, m - ft - 0.3, m - 0.3), lay(p.flange, m + 0.3, m + 0.3 + ft));
          if (!final || joint) bits.push(lay(p.flange, b1 - ft, b1));
          // Straps over the brackets, and bands round lagging.
          const stay = [a1, b1, ...pairs[c]], clear = (v: number, by: number) => stay.every((q) => Math.abs(q - v) > by + 2 * ft) && (stem === null || Math.abs(stem - v) > by + 4.6 * k);
          for (const m of mids) if (m > a1 && m < b1) bits.push(lay(p.r + 0.45 * k, m - 1 * k, m + 1 * k));
          if (p.paint === 'lagging') for (let v = a1 + 9 * k; v < b1 - 3 * k; v += 9 * k) if (clear(v, 0.6 * k) && mids.every((m) => Math.abs(m - v) > 2.4 * k)) bits.push(lay(p.r + 0.3, v - 0.5 * k, v + 0.5 * k));
          if (duct) {
            // Sheets creased from corner to corner, between the joints.
            const at = [a1 + ft, ...pairs[c].flatMap((m) => [m - 0.3 - ft, m + 0.3 + ft]), b1 - ft], w = Math.max(0.8, 0.8 * k), h = p.r - 0.8 * k;
            for (let j = 0; j + 1 < at.length; j += 2) for (const m of [at[j], ...mids.filter((v) => v > at[j] && v < at[j + 1])].map((v, q, all): Vec2 => [q ? v + 1 * k : v, q + 1 < all.length ? all[q + 1] - 1 * k : at[j + 1]])) if (m[1] - m[0] > 5 * k) bits.push(T.sweep(own(T.wasm.CrossSection.union([barRing([m[0] + k, -h], [m[1] - k, h], w), barRing([m[0] + k, h], [m[1] - k, -h], w)].map((r) => T.poly(r)))), S, A, origin, OUT, p.deep - 0.1, p.deep + 0.35 * k + 0.1));
          }
          if (stem !== null) {
            // A valve: a round body between two flanges, a bonnet for its handwheel.
            const rb = Math.max(1.5, p.r * 0.5), z = 3.2 * k;
            bits.push(lay(p.flange, stem - z, stem - z + ft), lay(p.flange, stem + z - ft, stem + z), lay(p.r * 1.1 + 0.2 * k, stem - z, stem + z));
            const post = (r: number, q0: number, q1: number) => T.sweep(own(T.poly(circle([0, 0], r, 32)).translate([stem, 0])), S, A, origin, OUT, q0, q1);
            bits.push(post(Math.min(p.flange * 0.8, z - ft + p.r * 0.2), 0, cq + p.r + 0.9 * k), post(rb, 0, stemTop(p)));
          }
          if (final && !joint) {
            const v = b1;
            if (closing === 'wall') body = T.union(body, turned(T, p, v, 1));
            else if (closing === 'shut') bits.push(lay(p.flange, v - ft - 0.1, v), lay(p.flange, v + 0.3, v + 0.3 + ft), lay(p.r, v - 0.1, v + 0.4), ...boltsOn(p).map(([u, q]) => T.sweep(T.poly(circle([u, Math.max(q, Math.max(0.5, R.r) * 1.2 + 0.05)], Math.max(0.5, R.r) * 1.2, 4)), A, OUT, origin, S, v + 0.3, v + 0.6 + ft + 0.3 * k)));
            else if (closing === 'cowl' && duct) {
              // A cap on a narrower neck, its top sloped to a ridge.
              const w = p.r + 1.5 * k, d = p.deep + 1.4 * k, z1 = v + 2.4 * k, z2 = z1 + 1.2 * k, tip = z2 + p.r * 0.55;
              const at = (u: number, q: number, z: number): Vec3 => [0, 1, 2].map((j) => origin[j] + A[j] * u + OUT[j] * q + S[j] * z) as Vec3;
              bits.push(lay(p.flange, v - ft, v), T.sweep(rect(-p.r * 0.7, 0, p.r * 0.7, p.deep * 0.75), A, OUT, origin, S, v - 0.1, z1 + 0.1), own(T.wasm.Manifold.hull([z1, z2].flatMap((z) => [at(-w, 0, z), at(w, 0, z), at(w, d, z), at(-w, d, z)]).concat([at(-w * 0.35, 0, tip), at(w * 0.35, 0, tip), at(w * 0.35, d * 0.4, tip), at(-w * 0.35, d * 0.4, tip)]))));
            } else if (closing === 'cowl') {
              // Turned about the pipe: a neck, then a cap like a flat hat.
              const cap = Math.min(p.r * 1.75, p.flange + 1.5 * k), nk = p.r * 0.72, hat = own(T.poly([[0, -0.1], [nk, -0.1], [nk, 1.8 * k], [cap, 1.8 * k], [cap, 2.9 * k], [p.r * 0.45, 2.9 * k + p.r * 0.75], [0, 2.9 * k + p.r * 0.75]]).revolve(48));
              const [ax, ay, az] = [0, 1, 2].map((j) => origin[j] + OUT[j] * cq + S[j] * v), stood = own(upright ? hat.translate([ax, ay, az]) : own(hat.rotate([0, 90, 0])).translate([ax, ay, az]));
              // Under its neck, which is thinner than the pipe, a foot down to the plate.
              bits.push(lay(p.flange, v - ft, v), own(stood.trimByPlane([0, -1, 0], off)), T.sweep(rect(-nk * 0.72, 0, nk * 0.72, cq), A, OUT, origin, S, v - 0.1, v + 2 * k));
            } else if (duct) {
              // A hood that leans out over a louvred mouth.
              const w = p.flange + 0.4 * k, d0 = p.deep, d = p.deep * 1.55, z1 = v + e.size * 1.25, hood = profile([[v - 0.1, 0], [z1, 0], [z1, d0 * 0.6], [z1 - (d - d0 * 0.6) * 0.5, d], [v + 0.4 * k, d], [v - 0.1, d - 0.5 * k]], -w, w), m = Math.max(3, Math.round((e.size * 0.9) / (2.4 * k))), step = (e.size * 0.9) / m;
              const front = z1 - (d - d0 * 0.6) * 0.5 - 1 * k, room = front - v - 1 * k;
              bits.push(T.minus(hood, ...Array.from({ length: Math.max(1, Math.floor(room / step)) }, (_, j) => { const z = v + 1 * k + j * step; return accent(own, T.sweep(rect(z, -w + 1.2 * k, z + step * 0.5, w - 1.2 * k), S, A, origin, OUT, d - Math.min(1, 0.8 * k), d + 1), 'iron'); })));
            } else {
              // A swan neck back down; a pipe along the wall turns down once.
              const b = neck(p), d = upright ? turns(i) : -1, turn = upright ? 180 : 90, cut = (r: number) => own(own(ring(T, r, p).translate([b, 0])).revolve(72, turn)), centre: Vec3 = upright ? [across(p) + d * b, back, v] : [v, back, across(p) - b];
              // At first the way of the pipe, then round its middle.
              const place = (q: Manifold) => own(q.transform(upright ? [-d, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, ...centre, 1] : [0, 0, 1, 0, 1, 0, 0, 0, 0, -1, 0, 0, ...centre, 1]));
              const mouth: Vec3 = upright ? [across(p) + 2 * d * b, back, v] : [v + b, back, across(p) - b], down = (r: number, z1: number, z2: number) => T.sweep(ring(T, r, p), X, OUT, [mouth[0], back, 0], Z, mouth[2] - z2, mouth[2] - z1);
              body = T.union(body, place(cut(p.r)), down(p.r, -0.02, 2.4 * k));
              bits.push(lay(p.flange, v - ft, v), down(p.r + 0.6 * k, 1.2 * k, 2.4 * k));
            }
          }
          return T.union(painted(T, body, p), ...bits.map((q) => trim(T, q, p)));
        },
      });
      if (stem !== null)
        items.push({
          key: 'wheel-' + (key === 'run' ? 'b' : '') + (i + 1), name: ', handwheel' + (key === 'run' && e.run === 'both' ? ' along' : '') + (n > 1 ? ' ' + (i + 1) : ''), role: 'frame', up: OUT, apart: upright ? [0, -30, 0] : [0, -30, 0],
          make: (T) => {
            const c0: Vec2 = upright ? [across(p), stem] : [stem, across(p)], ro = Math.min(p.flange + 0.8 * k, Math.max(3, 4.2 * k)), w = thick(1.2, 0.9), t = thick(1.4, 1), spokes = Array.from({ length: 5 }, (_, j) => { const g = (j * 2 * Math.PI) / 5 + 0.3; return T.poly(barRing(c0, [c0[0] + (ro - w / 2) * Math.cos(g), c0[1] + (ro - w / 2) * Math.sin(g)], w * 0.9)); });
            const flat = T.own(T.wasm.CrossSection.union([T.own(T.poly(circle(c0, ro)).subtract(T.poly(circle(c0, ro - w)))), T.poly(circle(c0, Math.max(1.2, w * 1.1))), ...spokes]));
            return coat(T.own, T.sweep(flat, X, Z, [0, back - stemTop(p) - 0.05, 0], OUT, 0, t), 'yellow');
          },
        });
      // A collar on the wall round a pipe that goes into it.
      for (const [on, v] of [[c === 0 && first === 'wall', a1], [final && closing === 'wall', b1]] as const) if (on) collar(p, i, upright, across(p), v, v === a1 && first === 'wall' ? 'start' : 'end', v === a1 && first === 'wall' ? -1 : 1);
    }));
    // The brackets: a bar behind the pipes on two or more feet on the wall, past them at both sides.
    mids.forEach((m, j) => {
      // Clear of steel columns, and of the flange on the wall at an end that goes into it: that holds a short piece by itself.
      const room = most + thick(3, 1.8) / 2 + 0.6, atEnd = (v: number) => (first === 'wall' && v - from < room) || (closing === 'wall' && to - v < room);
      const taken = (v: number) => atEnd(v) || (!upright && columns.at.some((u) => Math.abs(e.at + s * v - u) < columns.half + 1.6 * k)), at = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((q) => m + q * 1.5 * k).find((v) => !taken(v)) ?? m;
      if (atEnd(at)) return;
      items.push({
        key: 'bracket-' + (key === 'run' ? 'b' : '') + (j + 1), name: ', bracket ' + (key === 'run' ? 'along ' : '') + (j + 1), role: 'frame', up: upright ? Z : X, apart: [0, -6, 0], clear: 'y',
        make: (T) => {
          const t2 = thick(3, 1.8), plate = Math.min((off - GAP) * 0.4, thick(1.8, 1.3)), front = off - 0.05, web = thick(2.4, 1.5), feet = [-ear + web, ...(wide > 30 * k ? [0] : []), ear - web];
          const rings = [rect(-ear, -front, ear, -front + plate), ...feet.map((u) => rect(u - web / 2, -front + 0.1, u + web / 2, -GAP)), ...feet.map((u) => rect(u - web, -GAP - plate, u + web, -GAP))];
          // A lug at each side with the bolt that holds the strap.
          for (const d of [-1, 1]) rings.push(rect(d > 0 ? ear - 1.7 * k : -ear, -front - 1.5 * k, d > 0 ? ear : -ear + 1.7 * k, -front + 0.1));
          const flat = T.own(T.wasm.CrossSection.union(rings.map((q) => T.poly(q))));
          return coat(T.own, upright ? T.sweep(flat, X, Y, O, Z, at - t2 / 2, at + t2 / 2) : T.sweep(flat, Z, Y, [0, 0, level], X, at - t2 / 2, at + t2 / 2), 'iron');
        },
      });
    });
  };
  /** The end of a pipe where it turns in to the wall: rounded, or sloped back on a duct. `d`: which way it ends. */
  function turned(T: Tools, p: Pipe, v: number, d: number, upright = e.run === 'both' ? d < 0 : up): Manifold {
    const across = upright ? p.o : level - p.o;
    if (duct) return T.sweep([[v - d * 0.1, 0], [v + d * p.deep, 0], [v + d * p.deep, 0.05], [v, p.deep], [v - d * 0.1, p.deep]], upright ? Z : X, OUT, upright ? [across, back, 0] : [0, back, across], upright ? X : Z, -p.r, p.r);
    const ball = T.own(T.own(T.wasm.Manifold.sphere(p.r, 48)).translate(upright ? [across, back - p.r * Math.SQRT1_2, v] : [v, back - p.r * Math.SQRT1_2, across]));
    return T.own(ball.trimByPlane([0, -1, 0], off));
  }
  function collar(p: Pipe, i: number, upright: boolean, across: number, v: number, which: string, d: number) {
    items.push({
      key: 'collar-' + which + '-' + (i + 1), name: ', wall flange' + (n > 1 ? ' ' + (i + 1) : '') + (which === 'start' ? ' at the start' : ' at the end'), role: 'frame', up: OUT, apart: [0, -5, 0], clear: 'y',
      make: (T) => {
        const v0 = duct ? v + d * p.deep * 0.4 : v, c0: Vec2 = upright ? [across, v0] : [v0, across], disc = duct ? T.poly(rect(c0[0] - p.flange, c0[1] - p.flange, c0[0] + p.flange, c0[1] + p.flange)) : T.poly(circle(c0, p.flange));
        const stub = duct ? T.poly(rect(c0[0] - (upright ? p.r * 0.8 : p.deep * 0.35), c0[1] - (upright ? p.deep * 0.35 : p.r * 0.8), c0[0] + (upright ? p.r * 0.8 : p.deep * 0.35), c0[1] + (upright ? p.deep * 0.35 : p.r * 0.8))) : T.poly(circle(c0, p.r * 0.66));
        return coat(T.own, T.union(T.sweep(disc, X, Z, O, OUT, GAP, Math.max(off * 0.55, off - 1.3 * k)), T.sweep(stub, X, Z, O, OUT, GAP, off - 0.05)), 'iron');
      },
    });
  }
  /** How far out from the back of a pipe the spindle of its valve ends. */
  function stemTop(p: Pipe) { return p.r * Math.SQRT1_2 + Math.max(p.r + 3.4 * k, p.flange + 1.6 * k); }
  function boltsOn(p: Pipe): Vec2[] {
    const q = p.r * Math.SQRT1_2, r = p.r * 0.72;
    return duct ? [-1, 1].flatMap((u) => [0.2, 0.8].map((v): Vec2 => [u * p.r * 0.75, v * p.deep])) : Array.from({ length: 6 }, (_, j): Vec2 => { const g = ((-10 + j * 40) * Math.PI) / 180; return [r * Math.cos(g), q + r * Math.sin(g)]; });
  }

  const start = grounded ? 'foot' : 'wall';
  if (up) straight('up', '', true, z0, end, start, e.end);
  else if (e.run === 'along') straight('run', '', false, 0, reach, 'wall', e.end);
  else {
    straight('up', ' up the wall', true, z0, Z0 - ft - 0.05, start, 'joint');
    list.forEach((p, i) => items.push({
      key: 'bend-' + (i + 1), name: label(i) + ', bend', role: 'frame', up: OUT, apart: [0, -16, 14],
      make: (T) => {
        // From going up at its left to going along at its top.
        const place = (q: Manifold) => T.own(q.transform([-1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, X0, back, Z0, 1])), turn = X0 - p.o;
        const lay = (r: number) => [T.sweep(ring(T, r, p), X, OUT, [p.o, back, 0], Z, Z0 - ft, Z0 + 0.02), T.sweep(ring(T, r, p), Z, OUT, [0, back, level - p.o], X, X0 - 0.02, X0 + ft)];
        const elbow = T.own(T.own(ring(T, p.r, p).translate([turn, 0])).revolve(96, 90));
        return T.union(painted(T, T.union(place(elbow), ...lay(p.r)), p), ...lay(p.flange).map((q) => trim(T, q, p)));
      },
    }));
    straight('run', ' along the wall', false, X0 + ft + 0.05, reach, 'joint', e.end);
  }
  const x = boxes.map((b) => onWall(b)), lo = Math.min(...x.map((q) => q[0])), hi = Math.max(...x.map((q) => q[2]));
  return { items, from: lo - 0.5, to: hi + 0.5, deep: deepest + 0.5, mirrored, at: e.at };
}
