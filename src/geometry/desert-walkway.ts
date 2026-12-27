// A covered walkway along a wall, an add-on (extras.ts): a roof that falls a
// little to the front, on a row of posts from the table, for the rooms of a
// motel, a shop on a main street or, reaching out far, the pumps of a fuel
// stop. The posts are one flat frame with its beam: plain, with carved blocks
// under the beam, slanting in pairs, or a wall of round arches. The roof prints
// as it lies, its edge board and the posts on their backs.
import { LETTERING, checkText, fitHeight, raisedText } from './lettering.ts';
import { LONGEST, checkEnds, checkJuts, cutAt } from './endurance-wall.ts';
import { num, onWallPick, pick, words, type Field } from './extra-fields.ts';
import { painted } from './building-texture.ts';
import { half, rect, thick } from './plain-shapes.ts';
import { accent, coat, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const WALKWAY_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 60, 0, 1500), num('width', 'Length', 100, 24, 1400), num('reach', 'Reaches out', 34, 12, 180), num('high', 'Height at the wall, above the table', 58, 24, 180), num('fall', 'Falls to the front by', 3, 0, 40),
  pick('posts', 'Posts', 'carved', ['plain', 'Plain'], ['carved', 'With carved blocks'], ['vee', 'In slanting pairs'], ['arches', 'A wall of round arches']), num('post', 'Posts, how thick', 5, 2, 24), num('apart', 'Posts at most apart', 44, 16, 170),
  pick('paint', 'Colour of the posts', 'timber', ['timber', 'Wood'], ['white', 'White'], ['iron', 'Dark grey'], ['steel', 'Bare metal'], ['turquoise', 'Turquoise'], ['red', 'Red'], ['trim', 'As the trim'], ['walls', 'As the walls']),
  pick('top', 'Its roof', 'boards', ['plain', 'Smooth'], ['boards', 'Boards'], ['ribs', 'Ribbed sheet']), num('edge', 'Board along the edge, high', 7, 0, 30), words('text', 'Name on the edge'),
  pick('floor', 'Raised floor under it', 'none', ['none', 'None'], ['slab', 'A slab'], ['boards', 'Boards']), pick('pumps', 'Fuel pumps under it', '0', ['0', 'None'], ['1', 'One'], ['2', 'Two'], ['3', 'Three'], ['4', 'Four']),
];
export interface WalkwaySettings { wall: Side; at: number; width: number; reach: number; high: number; fall: number; posts: string; post: number; apart: number; paint: string; top: string; edge: number; text: string; floor: string; pumps: string }
export const idleWalkway = (e: { [key: string]: unknown }) => (Number(e.edge) > 0 ? [] : ['text']);
const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1];

/** Places for the posts: evenly, one moved where it would stand in the way of a door. */
function postsAt(x0: number, x1: number, apart: number, half0: number, taken: readonly Vec2[], name: string): number[] {
  const n = Math.max(1, Math.ceil((x1 - x0) / apart - 1e-6)), step = (x1 - x0) / n, out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const want = x0 + i * step, free = (u: number) => u >= x0 - 1e-6 && u <= x1 + 1e-6 && taken.every(([a, b]) => u + half0 < a || u - half0 > b) && (!out.length || u - out.at(-1)! > 2 * half0 + 3);
    let u: number | undefined;
    for (let d = 0; d < step * 0.45 && u === undefined; d += 0.5) u = [want + d, want - d].find(free);
    if (u !== undefined) out.push(u);
  }
  if (out.length < 2) throw Error(name + ' has its posts in front of a door: make it longer, or set its posts further apart.');
  return out;
}
/** Paints a frame part: a frame material, the trim or as the walls. */
const paintAs = (T: Pick<Tools, 'own'>, m: Manifold, paint: string) => (paint === 'trim' || paint === 'walls' ? m : coat(T.own, m, paint as Paint));

export function walkwayPlan(e: WalkwaySettings, P: WallPlace, name = 'Covered walkway'): WallPlan {
  const k = detailScale(), h = e.width / 2, D = e.reach, lid = thick(2, 1.4), tilt = e.fall / D, cos = 1 / Math.hypot(1, tilt), o = 1.6 * k, t = Math.max(2, Math.min(e.post, 5 * k)), up = Math.max(0.35, 0.45 * k), te = thick(1.5, 1.2), text = checkText(e.text, 'The name on the edge');
  const under = (y: number) => e.high - lid / cos - up - tilt * y, front = D - o, door = 14 * k;
  if (tilt > 0.6) throw Error(name + ' falls too steeply: at most ' + mm(Math.floor(D * 0.6)) + ' mm here.');
  if (D + 2 * o > 190) throw Error(name + ' reaches out too far for the plate: at most ' + mm(Math.floor(190 - 2 * o)) + ' mm.');
  const { span, holes } = wallRoom(P, e.wall, e.high, name);
  checkEnds(name, e.at, h + o, span, e.width);
  const mine = holes.map(([a, z0, b, z1]): OnWall => [a - e.at, z0, b - e.at, z1]), ledge = 3 * k, tl = thick(2, 1.4) + P.relief, band: OnWall = [-h - o, under(tl) - ledge, h + o, e.high];
  const most = P.open ? P.levels.at(-1)!.eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * h), D + o))) - 0.4;
  if (e.high > most) throw Error(name + ' is too high for this wall: at most ' + mm(Math.floor(most * 10) / 10) + ' mm above the table.');
  const hit = mine.filter((q) => meets(q, band, 0.2));
  if (hit.length) {
    const wants = Math.max(...hit.map((q) => q[3])) + (e.high - band[1]) + 0.4;
    throw Error(name + ' meets the wall across a window or a door: ' + (wants <= most && !mine.some((q) => meets(q, [band[0], wants - (e.high - band[1]), band[2], wants], 0.2)) ? 'put it at least ' + mm(Math.ceil(wants)) + ' mm above the table.' : 'move it higher or lower, or make it shorter.'));
  }
  checkJuts(name, P, e.wall, [e.at + band[0], band[1], e.at + band[2], band[3]], 3.4 * k);
  const base = P.out(e.wall, false) + GAP, F = P.levels[0].floor, zt = under(front) - 0.05, beam = Math.min(5 * k, zt * 0.2), foot = 0;
  if (front - t < base + 4 * k) throw Error(name + ' has its posts on the base of the building: let it reach out at least ' + mm(Math.ceil((base + t + o + 4 * k) * 10) / 10) + ' mm.');
  if (zt < F + 16 * k) throw Error(name + ' is too low at its front: put it higher, or let it fall less.');
  if (zt > 184) throw Error(name + ' stands too high for posts in one piece: put it lower.');

  // The frame of posts.
  const wide = e.posts === 'arches' ? Math.max(e.post, 6 * k, 3) : Math.max(1.8, e.post), doors = mine.filter((q) => q[1] < F + 0.2).map((q): Vec2 => { const m = (q[0] + q[2]) / 2, r = Math.max(door / 2, (q[2] - q[0]) * 0.32); return [m - r, m + r]; }), at = postsAt(-h + wide / 2, h - wide / 2, Math.max(e.apart, wide + 8), wide / 2, doors, name), items: WallItem[] = [];
  const middles = at.slice(1).map((u, i) => (u + at[i]) / 2), role = e.paint === 'walls' ? 'wall' : 'frame';
  const outline = (): Ring[] => {
    const out: Ring[] = [];
    if (e.posts === 'arches') return out;
    out.push(rect(-h, zt - beam, h, zt));
    at.forEach((u, i) => {
      const w = wide / 2, room = Math.min(...[at[i - 1], at[i + 1]].filter((v) => v !== undefined).map((v) => Math.abs(v - u))) / 2 - 0.6;
      if (e.posts === 'vee') {
        // Two slanting from one foot, inwards at the ends.
        const s = Math.min(room - w, 10 * k);
        for (const d of [-1, 1]) if (u + d * s - w >= -h - 0.01 && u + d * s + w <= h + 0.01) out.push([[u - w, foot], [u + w, foot], [u + d * s + w, zt - beam + 0.1], [u + d * s - w, zt - beam + 0.1]]);
        if (![-1, 1].some((d) => u + d * s - w >= -h - 0.01 && u + d * s + w <= h + 0.01)) out.push(rect(u - w, foot, u + w, zt));
      } else out.push(rect(u - w, foot, u + w, zt - beam + 0.1));
      out.push(rect(Math.max(-h, u - w - 0.8 * k), foot, Math.min(h, u + w + 0.8 * k), foot + 2 * k));
      if (e.posts === 'carved') {
        // A block under the beam, its ends rounded in two steps.
        const l = Math.min(room, w + 7 * k), z1 = zt - beam + 0.1, c = 2.6 * k, a = Math.max(-h, u - l), b = Math.min(h, u + l), l2 = Math.min(l, w + 3.2 * k), a2 = Math.max(-h, u - l2), b2 = Math.min(h, u + l2);
        out.push([[a, z1], [a, z1 - c * 0.45], [a + c * 0.3, z1 - c], [b - c * 0.3, z1 - c], [b, z1 - c * 0.45], [b, z1]], [[a2, z1 - c + 0.1], [a2 + c * 0.3, z1 - 2 * c], [b2 - c * 0.3, z1 - 2 * c], [b2, z1 - c + 0.1]]);
      }
    });
    return out;
  };
  /** The wall of arches: what is open in it. */
  const lights = (): Ring[] => at.slice(1).map((b, i) => {
    const a = at[i] + wide / 2, c = b - wide / 2, r = (c - a) / 2, m = (a + c) / 2, rise = Math.min(r, zt - beam - F - 10 * k), spring = zt - beam - rise;
    return [[a, -1], [c, -1], [c, spring], ...Array.from({ length: 23 }, (_, j): Vec2 => { const g = (Math.PI * (j + 1)) / 24; return [m + r * Math.cos(g), spring + rise * Math.sin(g)]; }), [a, spring]];
  });
  const frames = cutAt(-h, h, middles, LONGEST);
  frames.forEach(([a, b], c) => items.push({
    key: 'posts' + half(frames, c).id, name: ', posts' + half(frames, c).name, role, up: OUT, apart: [c * 8 - (frames.length - 1) * 4, -30, -6],
    make: (T) => {
      const g0 = a + (c ? 0.05 : 0), g1 = b - (c < frames.length - 1 ? 0.05 : 0), room = T.poly(rect(g0, -1, g1, 1e3)), cs = e.posts === 'arches' ? T.own(T.poly(rect(-h, foot, h, zt)).subtract(T.own(T.wasm.CrossSection.union(lights().map((r) => T.poly(r)))))) : T.own(T.wasm.CrossSection.union(outline().map((r) => T.poly(r)))), all = T.own(cs.intersect(room)), run = (s: typeof all, d0: number, d1: number) => T.sweep(s, X, Z, [0, -(front - t), 0], OUT, d0, d1);
      // Its front edges a little rounded.
      const soft = T.own(all.offset(-0.4, 'Miter', 3)), body = T.union(run(all, 0, t - 0.4), run(soft, 0, t));
      return paintAs(T, body, e.paint);
    },
  }));
  // The roof, along the wall in pieces, its boards or ribs down the slope.
  const each = (e.top === 'ribs' ? 3.4 : 7) * k, n = Math.max(2, Math.round((2 * (h + o)) / each)), step = (2 * (h + o)) / n, seams = Array.from({ length: n - 1 }, (_, i) => -h - o + (i + 1) * step), sheets = cutAt(-h - o, h + o, seams.map((u) => u + (e.top === 'ribs' ? step / 2 : 0)), LONGEST), deg = (Math.atan(tilt) * 180) / Math.PI, run = (D + o - (e.edge > 0 ? te : 0) - 0.1 - ((lid + up) * tilt) * cos) / cos;
  sheets.forEach(([a, b], c) => items.push({
    key: 'roof' + half(sheets, c).id, name: ', roof' + half(sheets, c).name, role: 'roof', up: [0, -Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)], apart: [c * 8 - (sheets.length - 1) * 4, -14, 26], clear: 'z',
    make: (T) => {
      const g0 = a + (c ? 0.05 : 0), g1 = b - (c < sheets.length - 1 ? 0.05 : 0), slab = T.box(g0, -run, 0, g1, -GAP - tilt * lid, lid), bits: Manifold[] = [slab], w = e.top === 'ribs' ? Math.min(step * 0.42, 1.5 * k) : 0.4;
      if (e.top !== 'plain') for (const u of seams) if (u - w > g0 + 0.3 && u + w < g1 - 0.3) bits.push(T.box(u - w, -run, lid - 0.1, u + w, -GAP - tilt * lid - 0.2, lid + up));
      return T.own(T.own(T.union(...bits).rotate([deg, 0, 0])).translate([0, 0, under(0)]));
    },
  }));
  // The board along its edge, one piece more where a name would not be in the middle, and the strip it lies on along the wall.
  let edge: WallPlan['edge'];
  if (e.edge > 0) {
    const z1 = under(D + o) + lid + up + 0.6 * k, high = Math.max(e.edge, lid + 1.5), z0 = z1 - high, cuts = cutAt(-h - o, h + o, Array.from({ length: 40 }, (_, i) => -h - o + ((i + 1) * 2 * (h + o)) / 41), LONGEST), odd = cuts.length + 1, boards = text && cuts.length % 2 === 0 ? Array.from({ length: odd }, (_, i): Vec2 => [-h - o + (i * 2 * (h + o)) / odd, -h - o + ((i + 1) * 2 * (h + o)) / odd]) : cuts, y = D + o - te, middle = boards.reduce((m, [a, b], i) => (b - a > boards[m][1] - boards[m][0] + 0.5 || Math.abs(a + b) < Math.abs(boards[m][0] + boards[m][1]) - 0.5 ? i : m), 0);
    edge = { x0: -h - o, x1: h + o, y: -D - o - (high > 5 * Math.max(0.7, 0.8 * k) ? 0.4 : 0), z0, z1, taken: !!text };
    if (z0 < F + 12 * k) throw Error(name + ' has its edge board too low: make that lower, or put the walkway higher.');
    boards.forEach(([a, b], c) => items.push({
      key: 'sign' + half(boards, c).id, name: ', edge' + half(boards, c).name, role: 'wall', up: OUT, apart: [c * 8 - (boards.length - 1) * 4, -32, 20],
      make: (T) => {
        const g0 = a + (c ? 0.05 : 0), g1 = b - (c < boards.length - 1 ? 0.05 : 0), line = Math.max(0.7, 0.8 * k), body = painted(T.own, T.box(g0, -y - te, z0, g1, -y, z1), 'door'), bits = [body];
        if (high > 5 * line) bits.push(painted(T.own, T.union(T.box(g0, -y - te - 0.4, z1 - line, g1, -y - te + 0.05, z1), T.box(g0, -y - te - 0.4, z0, g1, -y - te + 0.05, z0 + line)), 'trim'));
        if (text && c === middle) {
          const size = fitHeight(text, b - a - 6 * k, Math.min(LETTERING.height[1], (high - 2 * line) * 0.7));
          if (size < 2) throw Error(name + ' has no room for “' + text + '” on its edge: make the board higher, or the name shorter.');
          bits.push(painted(T.own, T.own(raisedText(T.wasm, T.own, text, size, [(a + b) / 2, (z0 + z1) / 2], -0.05, LETTERING.depth).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, -y - te, 0, 1])), 'trim'));
        }
        return T.union(...bits);
      },
    }));
    if (text) { const [a, b] = boards[middle], line = Math.max(0.7, 0.8 * k); if (fitHeight(text, b - a - 6 * k, Math.min(LETTERING.height[1], (high - 2 * line) * 0.7)) < 2) throw Error(name + ' has no room for “' + text + '” on its edge: make the board higher, or the name shorter.'); }
  }
  const rails = cutAt(-h, h, Array.from({ length: 40 }, (_, i) => -h + ((i + 1.4) * 2 * h) / 42), LONGEST);
  rails.forEach(([a, b], c) => items.push({
    key: 'rail' + half(rails, c).id, name: ', strip on the wall' + half(rails, c).name, role, up: OUT, apart: [c * 8 - (rails.length - 1) * 4, -4, 14], clear: 'y',
    make: (T) => { const top = under(GAP) - 0.05; return paintAs(T, T.sweep([[GAP, top - ledge], [tl, top - ledge], [tl, top - tilt * tl], [GAP, top - tilt * GAP]], OUT, Z, [0, 0, 0], X, a + (c ? 0.05 : 0), b - (c < rails.length - 1 ? 0.05 : 0)), e.paint); },
  }));
  if (e.floor !== 'none') {
    // From the base to the posts, as high as the floor inside: at most the step a door has.
    const y0 = base + 0.1, y1 = front - t - 0.2, top = Math.max(1.6, F - 0.2), slabs = cutAt(-h, h, Array.from({ length: 60 }, (_, i) => -h + ((i + 1) * 2 * h) / 61), LONGEST), step = 5 * k;
    if (y1 - y0 < 8 * k) throw Error(name + ' has no room for a floor between the wall and its posts: let it reach out further, or leave the floor out.');
    slabs.forEach(([a, b], c) => items.push({
      key: 'floor' + half(slabs, c).id, name: ', floor' + half(slabs, c).name, role: 'floor', up: Z, apart: [c * 8 - (slabs.length - 1) * 4, -16, -12],
      make: (T) => {
        const g0 = a + (c ? 0.05 : 0), g1 = b - (c < slabs.length - 1 ? 0.05 : 0), body = T.box(g0, -y1, 0, g1, -y0, top), cuts: Manifold[] = [], g = Math.max(0.5, 0.6 * k);
        const each2 = e.floor === 'boards' ? step : 24 * k;
        for (let i = 1; i * each2 < y1 - y0 - 1.5; i++) if (e.floor === 'boards') cuts.push(T.box(g0 - 1, -y0 - i * each2 - g / 2, top - 0.4, g1 + 1, -y0 - i * each2 + g / 2, top + 1));
        if (e.floor === 'slab') for (let u = -h + 24 * k; u < h - 6 * k; u += 24 * k) if (u > g0 + 1.5 && u < g1 - 1.5) cuts.push(T.box(u - g / 2, -y1 - 1, top - 0.4, u + g / 2, -y0 + 1, top + 1));
        return cuts.length ? T.minus(body, ...cuts) : body;
      },
    }));
  }
  const pumps = Number(e.pumps);
  if (pumps) {
    // On an island between the posts and the wall, the pumps towards the road.
    const y0 = base + 0.1, y1 = front - t - 0.2, deep = 16 * k, long = Math.min(2 * h - 8 * k, 185, pumps * 46 * k), mid = Math.max(y0 + deep / 2, Math.min(y1 - deep / 2 - 2 * k, (y0 + y1) / 2 + 8 * k)), tall = 46 * k, step = long / pumps;
    if (e.floor !== 'none') throw Error(name + ' has a raised floor where the pumps stand: take the floor or the pumps out.');
    if (y1 - y0 < deep + 14 * k) throw Error(name + ' has no room for pumps: let it reach out at least ' + mm(Math.ceil(D + deep + 14 * k - (y1 - y0))) + ' mm.');
    if (step < 20 * k) throw Error(name + ' is too short for ' + pumps + ' pumps: at least ' + mm(Math.ceil(pumps * 20 * k + 8 * k)) + ' mm.');
    if (under(mid) < tall + 14 * k) throw Error(name + ' is too low for pumps: put it at least ' + mm(Math.ceil(e.high + tall + 14 * k - under(mid))) + ' mm above the table.');
    items.push({
      key: 'pumps', name: ', pumps', role: 'frame', up: Z, apart: [0, -20, -10],
      make: (T) => {
        const isle = 3 * k, y = -mid, bits: Manifold[] = [coat(T.own, T.union(T.box(-long / 2, y - deep / 2, 0, long / 2, y + deep / 2, isle - 0.6 * k), T.box(-long / 2 + 0.7 * k, y - deep / 2 + 0.7 * k, 0, long / 2 - 0.7 * k, y + deep / 2 - 0.7 * k, isle)), 'lagging')];
        for (let i = 0; i < pumps; i++) {
          const x = -long / 2 + (i + 0.5) * step, w = 6.5 * k, d = 4.4 * k, f = y - d, z = isle + 28 * k, g = Math.max(0.4, 0.5 * k), dial = (r: number, a: number, b: number, zc: number) => T.own(T.own(T.wasm.Manifold.cylinder(b - a, r + (b - a) * 1.3, r, 28).rotate([90, 0, 0])).translate([x, f - a, zc]));
          // A foot, the body, a head with a dial, and a globe on top; a hose looped down its side.
          bits.push(accent(T.own, T.union(T.box(x - w - k, y - d - k, isle - 0.1, x + w + k, y + d + k, isle + 2 * k), T.box(x - w, y - d, isle, x + w, y + d, z), T.box(x - w * 0.86, y - d * 0.92, z - 0.1, x + w * 0.86, y + d * 0.92, z + 9 * k)), 'red'));
          bits.push(accent(T.own, T.union(T.sweep([[f + 0.3, isle + 7 * k], [f, isle + 7 * k], [f - g, isle + 7 * k + g * 1.1], [f - g, isle + 21 * k], [f + 0.3, isle + 21 * k]], [0, 1, 0], Z, [0, 0, 0], X, x - w * 0.66, x + w * 0.66), dial(3.6 * k, -d * 0.1, g, z + 4.6 * k)), 'white'));
          const c = (r0: number, r1: number, z0: number, z1: number) => T.own(T.wasm.Manifold.cylinder(z1 - z0, r0, r1, 28).translate([x, y, z0]));
          bits.push(accent(T.own, T.union(c(2 * k, 2 * k, z + 8.9 * k, z + 10 * k), c(2 * k, 4 * k, z + 9.9 * k, z + 12.1 * k), c(4 * k, 4 * k, z + 12.1 * k, z + 14 * k), c(4 * k, 2.4 * k, z + 13.9 * k, z + 16 * k)), 'lamp'));
          const hose = Math.max(1, 1.2 * k);
          bits.push(accent(T.own, T.union(T.box(x + w - 0.1, y - hose, isle + 5 * k, x + w + hose, y + hose, z - 4 * k), T.box(x + w - 0.1, y - 2 * hose, isle - 0.1, x + w + hose, y + 2 * hose, isle + 9 * k)), 'rubber'));
        }
        return T.own(T.wasm.Manifold.union(bits));
      },
    });
  }
  return { items, from: e.at - h - o, to: e.at + h + o, deep: D + o, mirrored: false, at: e.at, high: [0, e.high + 0.5], ...(edge && { edge }) };
}
