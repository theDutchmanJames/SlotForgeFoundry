// Scaffolding in front of a wall of a box building, or round one of its
// corners, an extra (extras.ts). It stands on the table by itself: a frame in
// front and one behind, each a flat panel of posts, ledgers, rails and braces;
// decks that lie on the ledgers of both, their edge through a slot in the front
// one under the toe board; closed ends between the two, ladders through hatches
// in the decks, and netting or sheets over the front, if wanted. Everything
// prints lying flat. Drawn against a wall along y = 0 (wall-room.ts), what goes
// round the corner against the next wall in the same way and turned into place.
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { painted, tagged } from './building-texture.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { O, X, Y, Z, half, halves, rect } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, type OnWall, type Side, type WallPlace } from './wall-room.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const COUNTS = Array.from({ length: 6 }, (_, i): [string, string] => [String(i + 1), String(i + 1)]);
export const SCAFFOLD_FIELDS: readonly Field[] = [
  onWallPick('front'), pick('corner', 'Round a corner', 'none', ['none', 'No'], ['left', 'At the left end'], ['right', 'At the right end']),
  num('from', 'Starts from the left end at', 0, 0, 1500), num('to', 'Ends at', 120, 10, 1500), num('next', 'Along the next wall', 60, 12, 1500),
  pick('levels', 'Decks', '2', ...COUNTS), num('rise', 'Height from deck to deck', 56, 24, 120),
  num('depth', 'Width of the decks', 24, 14, 70), num('gap', 'Away from the wall', 8, 3, 80), num('spacing', 'Posts at most this far apart', 45, 16, 90),
  pick('made', 'Made of', 'tubes', ['tubes', 'Steel tubes'], ['timber', 'Timber']),
  pick('deck', 'Decks made of', 'boards', ['boards', 'Boards'], ['metal', 'Metal gratings'], ['plain', 'Smooth']),
  pick('rails', 'Along the edge', 'both', ['both', 'Guard rails and toe boards'], ['rails', 'Guard rails'], ['none', 'Nothing']),
  pick('braces', 'Diagonal braces', 'zigzag', ['none', 'None'], ['zigzag', 'One to a bay, to and fro'], ['ends', 'Crosses at both ends'], ['cross', 'A cross in every bay']),
  pick('ladder', 'Ladders', 'left', ['none', 'None'], ['left', 'At the left end'], ['right', 'At the right end']),
  pick('foot', 'Boards along the foot', 'none', ['none', 'None'], ['plain', 'Plain'], ['striped', 'Red and white stripes']),
  pick('sheet', 'In front of it', 'none', ['none', 'Nothing'], ['net', 'Netting'], ['sheet', 'Sheets']),
  pick('sheetOn', 'Covers', 'whole', ['whole', 'All of it'], ['upper', 'From the first deck up'], ['left', 'The left half'], ['right', 'The right half']),
  pick('sheetPaint', 'Colour of that', 'green', ['green', 'Green'], ['blue', 'Blue'], ['white', 'White'], ['orange', 'Orange']),
  pick('paint', 'Colour', 'own', ['own', 'Bare steel or wood'], ['yellow', 'Yellow'], ['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['white', 'White']),
];
export interface ScaffoldSettings {
  wall: Side; corner: string; from: number; to: number; next: number; levels: string; rise: number; depth: number; gap: number; spacing: number;
  made: string; deck: string; rails: string; braces: string; ladder: string; foot: string; sheet: string; sheetOn: string; sheetPaint: string; paint: string;
}
/** The settings that say nothing as the others stand. */
export const idleScaffold = (e: { [key: string]: unknown }) => [
  ...(e.corner === 'none' ? ['next'] : e.corner === 'left' ? ['from'] : ['to']),
  ...(e.sheet === 'none' ? ['sheetOn', 'sheetPaint'] : []),
];

/** The wall that goes on past an end of a wall as you look at it. */
const NEXT: Readonly<Record<Side, { left: Side; right: Side }>> = { front: { left: 'left', right: 'right' }, right: { left: 'front', right: 'back' }, back: { left: 'right', right: 'left' }, left: { left: 'back', right: 'front' } };
/** A straight length of it, along x: where its posts stand (their middles), whether each end is closed, and where the ladders go. */
interface Run { wall: Side; x0: number; x1: number; posts: number[]; closed: [boolean, boolean]; ladder: string; sheet: Vec2 | null; key: string; name: string; place: (T: Tools, s: Manifold) => Manifold; about: (v: Vec3) => Vec3 }
export interface ScaffoldPlan extends ScaffoldSettings {
  n: number; runs: Run[];
  /** Post and rail across, a panel thick, how far its posts stand proud, a deck thick, sheeting thick. */
  m: number; t: number; r: number; td: number; ts: number;
  /** Its top, and how far out from the wall it reaches. */
  top: number; deep: number;
}
const longOf = (P: WallPlace, wall: Side) => (wall === 'front' || wall === 'back' ? P.levels[0].width : P.levels[0].depth);
const up = (v: number) => Math.ceil(v * 10 - 1e-6) / 10;
const LEAN = Math.tan((15 * Math.PI) / 180);
/** The longest a panel may be. */
const PLATE = 184;

/** The scaffolding, planned: throws what cannot be, starting with its name. */
export function scaffoldPlan(e: ScaffoldSettings, P: WallPlace, name = 'Scaffolding'): ScaffoldPlan {
  const k = detailScale(), timber = e.made === 'timber', n = Number(e.levels), L = longOf(P, e.wall), H = e.rise;
  const m = Math.max(timber ? 1.6 : 1.4, (timber ? 2.6 : 2) * k), t = Math.max(1.4, 1.8 * k), r = Math.max(0.4, 0.5 * k), td = Math.max(1.2, 1.5 * k), ts = Math.max(0.8, 0.9 * k);
  const { gap, depth } = e, guard = e.rails === 'none' ? 0 : guardOf(H, k), top = n * H + guard, deep = gap + depth + (e.sheet === 'none' ? 0 : 0.1 + ts + 0.4);
  const inner = depth - 2 * (t + r) - 0.3;
  if (inner < 7.4) throw Error(name + ' has decks too narrow to print: at least ' + mm(up(depth + 7.4 - inner)) + ' mm wide.');
  if (H < 5 * m + td + 8 * k) throw Error(name + ' has its decks too close over each other: at least ' + mm(up(5 * m + td + 8 * k)) + ' mm from deck to deck.');
  // Clear of the base it stands beside.
  const base = P.out(e.wall, false) + GAP, next = e.corner === 'none' ? null : NEXT[e.wall][e.corner as 'left' | 'right'];
  if (gap < base - 0.011) throw Error(name + ' stands on the table in front of the base: at least ' + mm(up(base)) + ' mm away from the wall.');
  const x0 = e.corner === 'left' ? -(gap + depth) : e.from, x1 = e.corner === 'right' ? L + gap + depth : e.to;
  if (e.corner !== 'right' && e.to > L + 0.011) throw Error(name + ' reaches past the end of the wall: let it end at ' + mm(Math.floor(L * 10) / 10) + ' mm at most.');
  if (e.corner !== 'left' && e.from > (e.corner === 'right' ? L : e.to) - 12 * k + 0.011) throw Error(name + ' is too short: let it start at ' + mm(Math.max(0, Math.floor((e.corner === 'right' ? L : e.to) - 12 * k))) + ' mm at most, or end further on.');
  if (e.corner === 'left' && e.to < 12 * k - 0.011) throw Error(name + ' is too short: let it end at ' + mm(up(12 * k)) + ' mm at least.');
  const bays = (a: number, b: number) => { const c = Math.max(1, Math.ceil((b - a) / e.spacing - 1e-6)); return Array.from({ length: c + 1 }, (_, i) => a + ((b - a) * i) / c); };
  // Round a corner its last bay is as long as the decks are wide, and open behind.
  const turnAt = e.corner === 'right' ? L + gap + m / 2 : -gap - m / 2;
  const posts = e.corner === 'right' ? [...bays(x0 + m / 2, turnAt), x1 - m / 2] : e.corner === 'left' ? [x0 + m / 2, ...bays(turnAt, x1 - m / 2)] : bays(x0 + m / 2, x1 - m / 2);
  const mid = posts.reduce((a, q) => (Math.abs(q - (x0 + x1) / 2) < Math.abs(a - (x0 + x1) / 2) ? q : a));
  const halfOf: Record<string, Vec2> = { left: [x0, Math.abs(mid - x0) < 9 * k ? (x0 + x1) / 2 : mid], right: [Math.abs(x1 - mid) < 9 * k ? (x0 + x1) / 2 : mid, x1] };
  const runs: Run[] = [{ wall: e.wall, x0, x1, posts, closed: [true, true], ladder: e.ladder, sheet: e.sheet === 'none' ? null : halfOf[e.sheetOn] ?? [x0, x1], key: '', name: '', place: (_, s) => s, about: (v) => v }];
  if (next) {
    const N = longOf(P, next), right = e.corner === 'right', a = right ? -gap + 0.1 : N - e.next, b = right ? e.next : N + gap - 0.1, turn = right ? 90 : -90;
    if (e.next > N + 0.011) throw Error(name + ' reaches past the far end of the ' + next + ' wall: at most ' + mm(Math.floor(N * 10) / 10) + ' mm along it.');
    runs.push({
      wall: next, x0: a, x1: b, posts: bays(a + m / 2, b - m / 2), closed: right ? [false, true] : [true, false], ladder: 'none', sheet: e.sheet !== 'none' && (e.sheetOn === 'whole' || e.sheetOn === 'upper' || e.sheetOn === e.corner) ? [a, b] : null, key: 'side-', name: ', round the corner',
      place: (T, s) => T.own(T.own(s.rotate([0, 0, turn])).translate(right ? [L, 0, 0] : [0, N, 0])),
      about: ([x, y, z]) => (right ? [-y, x, z] : [y, -x, z]),
    });
  }
  // The ladders, to and fro, between the closed ends.
  if (e.ladder !== 'none') { const long = ladderRoom(H, k, n), room = x1 - x0 - 2 * (t + r); if (long > room) throw Error(name + ' has no room for its ladders: make it at least ' + mm(up(long + x1 - x0 - room)) + ' mm long, or leave the ladders out.'); }
  // Clear of all that stands out on the walls behind it, and of the roof where it stands higher than the eaves.
  let need = 0, why = '';
  const wants = (v: number, what: string) => { if (v > need) { need = v; why = what; } };
  for (const q of runs) {
    const out = P.out(q.wall, true) + (P.gutter(q.wall) ? 8 * k : 0), long = longOf(P, q.wall), at = [q.x0, (q.x0 + q.x1) / 2, q.x1].map((v) => Math.min(long, Math.max(0, v))), eave = Math.min(...at.map((v) => P.under(q.wall, v, gap + depth)));
    if (P.open) { /* Nothing over the walls to run into. */ }
    else if (n * H > eave - 0.5) wants(out + 0.5, 'the roof');
    // Its closed ends stand up there, from the frame behind out.
    else if (top > eave - 0.5) wants(out + 0.5 - t - r, 'the roof');
    for (const j of P.juts(q.wall)) if (meets([q.x0 - 0.3, 0, q.x1 + 0.3, top + 0.3], j.box)) wants(j.out + 0.5, j.name);
  }
  if (gap < need - 0.011) throw Error(name + ' runs into ' + why + ': put it at least ' + mm(up(need)) + ' mm away from the wall' + (why === 'the roof' ? ', or make it lower.' : '.'));
  return { ...e, n, runs, m, t, r, td, ts, top, deep };
}
/** How high the guard rail stands over a deck: a metre, or half way up to the next. */
const guardOf = (H: number, k: number) => Math.min(28 * k, H * 0.5);
/** How a run of ladders goes: where one leaning on starts and its hatch ends, and where one leaning back starts. */
function ladderSteps(H: number, k: number) {
  const thick = Math.max(1.2, 1.4 * k), run = H * LEAN, a = 2 * k + 2 * thick, hatch = 7 * k;
  return { thick, run, a, hatch, back: a + run + hatch + 2 * k + 2.5 * thick };
}
const ladderRoom = (H: number, k: number, n: number) => { const s = ladderSteps(H, k); return (n > 1 ? s.back + 2 * s.thick : s.a + s.run + s.hatch) + 2 * k; };

/** What it takes on the table, on the plan of its own wall: [x0, y0, x1, y1] there, and in the frame of the next. */
export const scaffoldFeet = (p: ScaffoldPlan): { wall: Side; box: [number, number, number, number] }[] =>
  p.runs.map((q) => ({ wall: q.wall, box: [q.x0 - 0.3, -p.deep - 0.3, q.x1 + 0.3, -p.gap] }));

/** Its parts, in the frame of its own wall. */
export function scaffoldItems(p: ScaffoldPlan): PlainPart[] {
  const k = detailScale(), { m, t, r, td, ts, n, gap, depth } = p, H = p.rise, timber = p.made === 'timber', guard = p.rails === 'none' ? 0 : guardOf(H, k), toe = p.rails === 'both' ? Math.max(1.6, 4 * k) : 0;
  const kind = p.paint === 'own' ? (timber ? 'wood' : 'galvanised') : p.paint, pad = Math.max(0.5, 0.6 * k), sole = Math.max(1, 1.3 * k), low = Math.max(2 * m, 5 * k), foot = p.foot === 'none' ? 0 : Math.max(3, 7 * k);
  // Distances out from the wall: the frame behind, the one in front, and the closed ends between them.
  const back = gap, front = gap + depth - r - t, d0 = back + t + r + 0.1, d1 = front - 0.1, thick = t + r;
  const ledge = (i: number) => i * H - td;
  // Too high for the plate, the frames are cut at a deck: the lower ones end under it, the next stand on it.
  const stages: Vec2[] = [];
  for (let from = 0; from <= n;) {
    const start = from * H;
    let to = from;
    if (p.top - start <= PLATE) { stages.push([from, n + 1]); break; }
    while (to < n && (to + 1) * H - start <= PLATE) to++;
    stages.push([from, to]);
    from = to;
  }
  const joints = new Set(stages.slice(1).map(([a]) => a));
  const high = stages.length > 1 ? (i: number) => (i === 0 ? ', lower part' : i === stages.length - 1 ? ', upper part' : ', part ' + (i + 1)) : () => '';
  const bar = (a: Vec2, b: Vec2, w: number): Ring => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * (w / 2), nz = ((b[0] - a[0]) / l) * (w / 2); return [[a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]]; };
  const cut = (T: Tools, list: Ring[], [x0, z0, x1, z1]: OnWall): CrossSection => T.own(T.own(T.wasm.CrossSection.union(list.map(T.poly))).intersect(T.poly(rect(x0, z0, x1, z1))));

  /** A panel of posts and rails as outlines: its own thickness, the posts and couplers proud of it, and the boards on it. */
  const panel = (posts: number[], [x0, x1]: Vec2, { rails, braces, boards, last }: { rails: boolean; braces: string; boards: boolean; last: number }, [from, to]: Vec2, lift: number) => {
    const end = to > n ? last : ledge(to), z0 = from ? from * H + lift : 0, base: Ring[] = [], proud: Ring[] = [], wood: Ring[] = [];
    for (const x of posts) { base.push(rect(x - m / 2, z0, x + m / 2, end)); proud.push(rect(x - m / 2, z0, x + m / 2, end)); if (!from) base.push(rect(x - m / 2 - 1.2 * k, 0, x + m / 2 + 1.2 * k, sole)); }
    const across = (z: number, w = m) => { base.push(rect(x0, z, x1, z + w)); if (!timber) for (const x of posts) { const q = rect(x - m / 2 - pad, z - pad, x + m / 2 + pad, z + w); base.push(q); proud.push(q); } };
    if (!from) across(low - m);
    if (from) base.push(rect(x0, z0, x1, z0 + Math.max(m, lift < 0 ? td + m : 0)));
    for (let i = Math.max(1, from); i <= Math.min(n, to); i++) {
      if (i > from) across(ledge(i) - m);
      // Where the frames are cut, what is over the deck is on the next one up.
      if (rails && (i !== to || to > n)) {
        across(i * H + guard - m);
        if (guard > 5 * m + toe) base.push(rect(x0, i * H + (guard + toe - m) / 2, x1, i * H + (guard + toe + m) / 2));
        if (toe) { const z = i === from ? z0 : i * H + 0.2; base.push(rect(x0, z, x1, i * H + toe)); wood.push(rect(x0, i === from ? z0 : z, x1, i * H + toe)); }
      }
    }
    if (boards && foot && !from) { base.push(rect(x0, 0, x1, foot)); }
    // From over the boards or the lowest rail to under the next ledger.
    if (braces !== 'none') for (let i = from; i < Math.min(n, to); i++) {
      const a = i ? i * H + Math.max(toe, 0.3) : Math.max(low, foot), b = ledge(i + 1) - m;
      for (let j = 0; j + 1 < posts.length; j++) {
        const u = posts[j], v = posts[j + 1], both = braces === 'cross' || (braces === 'ends' && (j === 0 || j === posts.length - 2));
        if (both || (braces === 'zigzag' && (i + j) % 2 === 0)) base.push(bar([u, a], [v, b], m * 0.9));
        if (both || (braces === 'zigzag' && (i + j) % 2)) base.push(bar([v, a], [u, b], m * 0.9));
      }
    }
    return { base, proud, wood, z0, end };
  };
  /** Made in its plane: `a` along it, out along `dir` from `at`. */
  const flat = (T: Tools, s: ReturnType<typeof panel>, [x0, x1]: Vec2, a: Vec3, dir: Vec3, origin: Vec3, at: number, striped: boolean) => {
    const area: OnWall = [x0, s.z0, x1, s.end], lay = (shape: CrossSection, from: number, to: number) => T.sweep(shape, a, Z, origin, dir, from, to);
    const solids = [tagged(T.own, T.union(lay(cut(T, s.base, area), at, at + t), lay(cut(T, s.proud, area), at + t - 0.01, at + t + r)), kind, 0, 'prop')];
    if (s.wood.length) solids.push(painted(T.own, lay(cut(T, s.wood, area), at + t - 0.01, at + t + r * 0.6), 'wood'));
    if (striped && foot && !s.z0) {
      const board: OnWall = [x0, 0, x1, foot];
      solids.push(painted(T.own, lay(cut(T, [rect(x0, 0, x1, foot)], board), at + t - 0.01, at + t + r * 0.6), p.foot === 'striped' ? 'white' : 'wood'));
      if (p.foot === 'striped') {
        const w = foot * 0.8, stripes: Ring[] = [];
        for (let x = x0 - foot; x < x1 + foot; x += 2 * w) stripes.push([[x, -0.1], [x + w, -0.1], [x + w + foot * 0.7, foot + 0.1], [x + foot * 0.7, foot + 0.1]]);
        const shape = T.own(T.own(cut(T, stripes, board).offset(-0.4, 'Miter', 2)).offset(0.4, 'Miter', 2));
        if (!shape.isEmpty()) solids.push(painted(T.own, lay(shape, at + t + r * 0.6 - 0.01, at + t + r), 'red'));
      }
    }
    return T.union(...solids);
  };
  const items: PlainPart[] = [];
  for (const q of p.runs) {
    const add = (key: string, name: string, pose: PlainPart['pose'], apart: Vec3, make: (T: Tools) => Manifold) => items.push({ id: q.key + key, name: name + q.name, role: 'frame', pose: typeof pose === 'string' ? pose : q.about(pose), apart: q.about(apart), make: (T) => q.place(T, make(T)) });
    // Cut along its length at a post, its couplers in one piece; the decks half way between two posts, somewhere else.
    const edge = m / 2 + Math.max(pad, 1.2 * k) + 0.02, long: Vec2[] = [];
    for (let a = q.x0, i = 0; ;) {
      if (q.x1 - a <= PLATE) { long.push([a, q.x1]); break; }
      let j = i + 1;
      while (j + 1 < q.posts.length - 1 && q.posts[j + 1] + edge - a <= PLATE) j++;
      long.push([a, q.posts[j] + edge - 0.03]);
      a = q.posts[j] + edge + 0.03;
      i = j;
    }
    for (const [side, at, word] of [['front', front, 'Front frame'], ['back', back, 'Back frame']] as const) long.forEach((x, l) => stages.forEach((s, i) => {
      const isFront = side === 'front', id = half(long, l), use = { rails: isFront && !!guard, braces: isFront ? p.braces : 'none', boards: isFront, last: isFront && guard ? p.top : ledge(n) };
      if (s[1] > n && s[0] === n && !(isFront && guard)) return;
      add(side + id.id + (stages.length > 1 ? '-' + (i + 1) : ''), word + id.name + high(i), OUT, [(l - (long.length - 1) / 2) * 8, isFront ? -34 : -12, i * 14], (T) => flat(T, panel(q.posts, x, use, s, 0.05), x, X, OUT, O, at, isFront));
    }));
    // The ends, between the two frames.
    q.closed.forEach((shut, e) => { if (shut) stages.forEach((s, i) => {
      if (s[1] > n && s[0] === n && !guard) return;
      const dir: Vec3 = e ? [1, 0, 0] : [-1, 0, 0], at = e ? q.x1 - thick : -(q.x0 + thick), posts = [d0 + m / 2, d1 - m / 2];
      add('end-' + (e + 1) + (stages.length > 1 ? '-' + (i + 1) : ''), (e ? 'Right' : 'Left') + ' end' + high(i), dir, [e ? 22 : -22, -22, i * 14], (T) => flat(T, panel(posts, [d0, d1], { rails: !!guard, braces: 'none', boards: true, last: guard ? p.top : ledge(n) }, s, s[0] ? 0.05 - td : 0), [d0, d1], [0, -1, 0], dir, O, at, true));
    }); });
    // The ladders and their hatches.
    const S = ladderSteps(H, k), wide = Math.min(9 * k, d1 - d0 - 3.4), mid = (d0 + d1) / 2, left = q.ladder === 'left', spot = (s: number) => (left ? q.x0 + thick + s : q.x1 - thick - s), hatches: OnWall[] = [];
    if (q.ladder !== 'none') for (let i = 0; i < n; i++) {
      const on = i % 2 === 0, s0 = on ? S.a : S.back, way = (left ? 1 : -1) * (on ? 1 : -1), h0 = s0 + (on ? 1 : -1) * (S.run - td * LEAN - S.thick - 0.4), h1 = s0 + (on ? 1 : -1) * (S.run + S.hatch);
      const [a, b] = [spot(h0), spot(h1)];
      hatches.push([Math.min(a, b), mid - wide / 2 - 0.5, Math.max(a, b), mid + wide / 2 + 0.5]);
      const c = 1 / Math.hypot(1, LEAN), axis: Vec3 = [way * LEAN * c, 0, c], face: Vec3 = [-way * c, 0, LEAN * c], tall = (H + Math.min(8 * k, i === n - 1 && !guard ? 3 * k : 8 * k)) / c;
      add('ladder-' + (i + 1), 'Ladder ' + (i + 1), face, [0, -18, i * 14 + 8], (T) => {
        const w = wide / 2, stile = Math.max(1, 1.2 * k), rung = Math.max(0.9, 1 * k), every = Math.max(2.8, 7 * k), bits = [rect(-w, -2 * S.thick, -w + stile, tall), rect(w - stile, -2 * S.thick, w, tall)];
        for (let z = every * 0.6; z < tall - rung; z += every) bits.push(rect(-w, z, w, z + rung));
        const shape = T.own(T.wasm.CrossSection.union(bits.map(T.poly)));
        const solid = T.sweep(shape, Y, axis, [spot(s0), -mid, i * H], face, -S.thick / 2, S.thick / 2);
        return tagged(T.own, T.own(solid.trimByPlane([0, 0, 1], i * H + 0.02)), timber ? 'wood' : 'aluminium', 0, 'prop');
      });
    }
    // The decks: across both frames, round their posts; whole where the frames above stand on them.
    const seams = [q.x0];
    while (q.x1 - seams.at(-1)! > PLATE) {
      const a = seams.at(-1)!, room = m / 2 + 2, spots = q.posts.slice(1).flatMap((b, j) => [0.5, 0.3, 0.7].map((f) => q.posts[j] + (b - q.posts[j]) * f)).filter((x) => x - a <= PLATE && x > a + 5 && q.posts.every((y) => Math.abs(x - y) > room) && !hatches.some((h) => x > h[0] - 1.5 && x < h[2] + 1.5) && (q.x1 - x > 5));
      seams.push(spots.length ? Math.max(...spots) : a + PLATE);
    }
    const lengths = seams.map((a, i): Vec2 => [a + (i ? 0.03 : 0), i + 1 < seams.length ? seams[i + 1] - 0.03 : q.x1]);
    for (let i = 1; i <= n; i++) lengths.forEach(([a, b], l) => {
      const id = half(lengths, l), joint = joints.has(i), z0 = ledge(i) + 0.03, z1 = i * H - 0.02;
      add('deck-' + i + id.id, 'Deck ' + i + id.name, 'up', [(l - (lengths.length - 1) / 2) * 8, -22, i * 14], (T) => {
        const holes: Ring[] = [], far = gap + depth - r;
        for (const x of q.posts) {
          if (!joint && i < n) holes.push(rect(x - m / 2 - 0.15, back - 1, x + m / 2 + 0.15, back + t + r + 0.15));
          if (!joint && (i < n || guard)) holes.push(rect(x - m / 2 - 0.15, front - 0.15, x + m / 2 + 0.15, far + 1));
        }
        q.closed.forEach((shut, e) => { if (shut) holes.push(e ? rect(q.x1 - thick - 0.15, d0 - 0.1, q.x1 + 1, d1 + 0.1) : rect(q.x0 - 1, d0 - 0.1, q.x0 + thick + 0.15, d1 + 0.1)); });
        if (hatches[i - 1]) { const h = hatches[i - 1]; holes.push(rect(h[0], h[1], h[2], h[3])); }
        const all = T.own(T.poly(rect(a, back, b, far)).subtract(T.own(T.wasm.CrossSection.union(holes.length ? holes.map(T.poly) : [T.poly(rect(-9e3, 0, -9e3 + 1, 1))]))));
        let solid = tagged(T.own, T.sweep(all, X, OUT, O, Z, z0, z1), p.deck === 'boards' ? 'wood' : p.deck === 'metal' ? 'galvanised' : kind, 0, 'prop');
        if (p.deck !== 'plain') {
          const lines: Ring[] = [], w = p.deck === 'boards' ? Math.max(2.4, 4.6 * k) : Math.max(1.8, 2.6 * k);
          if (p.deck === 'boards') for (let d = back + t + r + w; d < front - w * 0.4; d += w) lines.push(rect(a - 1, d - 0.2, b + 1, d + 0.2));
          else for (let x = a + w; x < b - w * 0.5; x += w) lines.push(rect(x - 0.25, back + t + r + 0.9, x + 0.25, front - 0.9));
          // Clear of the edges round a hatch and the posts, so that no sliver is left between two.
          const shape = T.own(cut(T, lines, [a - 1, back, b + 1, far]).intersect(T.own(all.offset(-0.8, 'Miter', 2))));
          if (!shape.isEmpty()) solid = T.minus(solid, T.sweep(shape, X, OUT, O, Z, z1 - 0.35, z1 + 1));
        }
        return solid;
      });
    });
    // Netting or sheets, against the posts in front.
    if (q.sheet) {
      const at = gap + depth + 0.1, zs = halves(p.sheetOn === 'upper' ? ledge(1) : 1.5 * k, p.top), xs = halves(...q.sheet), net = p.sheet === 'net', pieces = zs.flatMap((z) => xs.map((x) => ({ x, z })));
      pieces.forEach(({ x, z }, i) => {
        const id = half(pieces.map(({ x: v }) => v), i), area: OnWall = [x[0] + (x[0] > q.sheet![0] ? 0.04 : 0), z[0] + (z[0] > zs[0][0] ? 0.04 : 0), x[1] - (x[1] < q.sheet![1] ? 0.04 : 0), z[1] - (z[1] < p.top ? 0.04 : 0)];
        add('sheet' + id.id, (net ? 'Netting' : 'Sheet') + id.name, OUT, [(i % xs.length) * 8, -52, Math.floor(i / xs.length) * 8], (T) => {
          const whole = T.poly(rect(...area)), rim = Math.max(1.2, 1.6 * k);
          if (net) {
            const bars = Math.max(0.9, 0.9 * k), step = bars + Math.max(1.7, 2.9 * k), wide = area[2] - area[0] - 2 * rim, tall = area[3] - area[1] - 2 * rim, nx = Math.max(1, Math.floor((wide + bars) / step)), nz = Math.max(1, Math.floor((tall + bars) / step));
            const sx = (wide + bars) / nx, sz = (tall + bars) / nz, holes: Ring[] = [];
            for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) holes.push(rect(area[0] + rim + i * sx, area[1] + rim + j * sz, area[0] + rim + (i + 1) * sx - bars, area[1] + rim + (j + 1) * sz - bars));
            return tagged(T.own, T.sweep(T.own(whole.subtract(T.own(new T.wasm.CrossSection(holes, 'Positive')))), X, Z, O, OUT, at, at + ts), p.sheetPaint, 0, 'prop');
          }
          // Its folds hang from the rails, of uneven width.
          const folds: Ring[] = [], w = Math.max(1.4, 2.2 * k);
          for (let u = area[0] + 1.5 * w, j = 0; u + w < area[2] - w; j++) { folds.push(rect(u, area[1] + 0.6, u + w * (j % 3 ? 1 : 1.5), area[3] - rim)); u += w * [2.6, 3.4, 2.2, 3][j % 4]; }
          const bodies = [T.sweep(whole, X, Z, O, OUT, at, at + ts)];
          if (folds.length) bodies.push(T.sweep(cut(T, folds, area), X, Z, O, OUT, at + ts - 0.01, at + ts + Math.min(0.4, 0.5 * k)));
          return tagged(T.own, T.union(...bodies), p.sheetPaint, 0, 'prop');
        });
      });
    }
  }
  return items;
}
