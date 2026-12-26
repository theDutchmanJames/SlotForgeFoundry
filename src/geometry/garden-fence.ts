// Fences and gates: pickets, boards, slats, woven panels, railings, palisade,
// mesh, rails and wire. One section is one flat piece: its front lies on the
// print plate, its rails and posts stand up from there, and pegs under its
// posts plug into the ground (geometry/ground.ts) or into feet.
//
// A section stands with x along it from 0 to its length, its front at -y and
// z 0 on the ground. It has a post where it begins and more along it; where it
// ends the next one's first post stands, so a row of them has its posts evenly
// apart. The last of a row has a post at its end as well (`end`).
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

export const FENCE_STYLES = Object.freeze([
  ['picket', 'Picket fence'],
  ['boards', 'Closed boards'],
  ['overlap', 'Boards, front and back in turn'],
  ['slats', 'Horizontal slats'],
  ['woven', 'Woven panels'],
  ['railing', 'Metal railings'],
  ['iron', 'Wrought iron with rings'],
  ['palisade', 'Steel palisade'],
  ['mesh', 'Welded mesh'],
  ['chain', 'Chain link'],
  ['rails', 'Post and rail'],
  ['wire', 'Post and wire'],
  ['barrier', 'Crowd barrier'],
] as const);
export type FenceStyle = (typeof FENCE_STYLES)[number][0];
export const FENCE_TOPS = Object.freeze([
  ['pointed', 'Pointed'],
  ['round', 'Rounded'],
  ['flat', 'Flat'],
] as const);
export const FENCE_LINES = Object.freeze([
  ['level', 'Level'],
  ['scallop', 'Lower between the posts'],
  ['arch', 'Higher between the posts'],
] as const);
export const FENCE_CAPS = Object.freeze([
  ['none', 'None'],
  ['flat', 'Flat cap'],
  ['point', 'Pointed'],
  ['ball', 'Ball'],
] as const);
export const FENCE_GATES = Object.freeze([
  ['single', 'One leaf'],
  ['double', 'Two leaves'],
  ['slide', 'Sliding'],
] as const);
export const GATE_STATES = Object.freeze([
  ['shut', 'Shut'],
  ['ajar', 'Ajar'],
  ['open', 'Open'],
] as const);
export type FenceGate = (typeof FENCE_GATES)[number][0];
/** Which styles a setting does something for. */
export const TOPPED: readonly string[] = ['picket', 'railing', 'boards', 'overlap'];
export const LINED: readonly string[] = ['picket', 'railing', 'boards', 'overlap', 'iron'];
export const TRELLISED: readonly string[] = ['boards', 'overlap', 'slats', 'woven'];
export const CONCRETED: readonly string[] = ['boards', 'overlap', 'slats', 'woven', 'mesh', 'chain'];
export const isWooden = (style: string) => ['picket', 'boards', 'overlap', 'slats', 'woven', 'rails', 'wire'].includes(style);

export interface FenceLook {
  style: FenceStyle;
  height: number;
  /** Its posts: how thick, and how far apart at most. */
  post: number;
  postEvery: number;
  /** The width of its boards or bars and the gap between them; 0: the usual for its style. */
  board: number;
  gap: number;
  top: (typeof FENCE_TOPS)[number][0];
  line: (typeof FENCE_LINES)[number][0];
  cap: (typeof FENCE_CAPS)[number][0];
  trellis: boolean;
  /** Thicker posts of concrete, with a concrete board along the foot (CONCRETED only). */
  concrete?: boolean;
  /** Its pegs: square, this wide and long. 0 long: none. */
  peg: number;
  pegLong: number;
}
/** Boards or bars and the gaps between them, mm at 1:32. */
const USUAL: Record<FenceStyle, readonly [board: number, gap: number]> = {
  picket: [3, 1.8],
  boards: [4.4, 0.6],
  overlap: [5, 2.6],
  slats: [3.6, 1],
  woven: [2.6, 0.5],
  railing: [1.2, 3],
  iron: [1.2, 3.4],
  palisade: [2.4, 1.8],
  mesh: [0.8, 3.2],
  chain: [0.8, 3.2],
  rails: [3, 0],
  wire: [0.9, 0],
  barrier: [1.2, 3],
};
const LEAST = 0.8; // two lines of a 0.4 nozzle
/** The boards or bars of a fence and the gap between them, as drawn. */
export function fenceBoards(look: Pick<FenceLook, 'style' | 'board' | 'gap'>, k = 1): [board: number, gap: number] {
  const [b, g] = USUAL[look.style];
  return [Math.max(LEAST, look.board || b * k), Math.max(0.4, look.gap || g * k)];
}
/** The looseness a peg is given in its hole: a square peg touches a round hole with its corners. */
export const holeFor = (peg: number, loose: number) => peg * Math.SQRT2 + loose;

/** Where the posts of a section stand, their middles along it. */
export function fencePosts(look: Pick<FenceLook, 'post' | 'postEvery'>, len: number, end = false): number[] {
  // Two at least: a section on one peg would turn round.
  const n = Math.max(2, Math.ceil(len / look.postEvery - 1e-6)),
    last = end ? len - look.post / 2 : 0,
    first = look.post / 2;
  return end ? Array.from({ length: n + 1 }, (_, i) => first + ((last - first) * i) / n) : Array.from({ length: n }, (_, i) => first + (len * i) / n);
}

const box = (u0: number, v0: number, u1: number, v1: number): Ring => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const disc = ([u, v]: Vec2, r: number, n = 24): Ring => Array.from({ length: n }, (_, i): Vec2 => [u + r * Math.cos((i * 2 * Math.PI) / n), v + r * Math.sin((i * 2 * Math.PI) / n)]);
function bar([a, b]: Vec2, [c, d]: Vec2, w: number): Ring {
  const l = Math.hypot(c - a, d - b) || 1,
    x = (-(d - b) / l) * (w / 2),
    y = ((c - a) / l) * (w / 2);
  return [[a - x, b - y], [c - x, d - y], [c + x, d + y], [a + x, b + y]];
}

/** What a section is drawn with: outlines, and layers of them from `a` to `b` behind its front. */
function pen(wasm: Wasm, own: Own, deep: number) {
  const { CrossSection } = wasm;
  const flat = (rings: readonly Ring[]): CrossSection => own(CrossSection.union(rings.map((r) => own(new CrossSection([r], 'NonZero')))));
  return {
    flat,
    // (u, v, w) to (x, z, y): its front at -deep/2.
    layer: (rings: readonly Ring[] | CrossSection, a: number, b: number): Manifold =>
      own(own((Array.isArray(rings) ? flat(rings as Ring[]) : (rings as CrossSection)).extrude(b - a)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, a - deep / 2, 0, 1])),
  };
}

/** A board, its top cut to shape. */
function topped(u0: number, u1: number, v0: number, v1: number, top: FenceLook['top']): Ring {
  const w = u1 - u0;
  if (top === 'pointed') return [[u0, v0], [u1, v0], [u1, v1 - w * 0.7], [(u0 + u1) / 2, v1], [u0, v1 - w * 0.7]];
  if (top === 'round') return [[u0, v0], [u1, v0], ...Array.from({ length: 9 }, (_, i): Vec2 => [(u0 + u1) / 2 + (w / 2) * Math.cos((i * Math.PI) / 8), v1 - w / 2 + (w / 2) * Math.sin((i * Math.PI) / 8)])];
  return box(u0, v0, u1, v1);
}

/** How thick a section is, front to back. */
export const fenceDepth = (look: Pick<FenceLook, 'post'>) => Math.max(look.post, 1.6);
const isConcrete = (look: FenceLook) => !!look.concrete && CONCRETED.includes(look.style);
/** How high the concrete board along the foot of a fence is. */
const footBoard = (look: FenceLook, k: number) => Math.max(2, Math.min(look.height * 0.18, 5.6 * k));

/**
 * What fills a fence between u0 and u1, its rails with it: from the ground up
 * to `H`. `bays` are the middles of its posts, `half` as wide either way: its
 * boards are laid out from post to post, and its top may dip between them.
 */
function filling(wasm: Wasm, own: Own, look: FenceLook, u0: number, u1: number, bays: readonly number[], deep: number, k: number, half = look.post / 2): Manifold[] {
  const { layer } = pen(wasm, own, deep),
    [b, g] = fenceBoards(look, k),
    H = look.height,
    out: Manifold[] = [],
    a = Math.min(deep * 0.45, Math.max(1, 1.2 * k)), // the boards
    r = Math.min(deep, a + Math.max(1, 1.2 * k)), // the back of the rails
    rail = Math.max(1.2, 2 * k),
    clear = Math.min(H * 0.12, 1.8 * k); // light under it
  const dip = look.line === 'level' || !LINED.includes(look.style) ? 0 : H * 0.16;
  const low = look.trellis && TRELLISED.includes(look.style) ? H * 0.76 : H;
  // The height of its top at u: a curve from post to post.
  const height = (u: number) => {
    if (!dip) return low;
    let i = 0;
    while (i < bays.length - 2 && bays[i + 1] < u) i++;
    const t = Math.min(1, Math.max(0, (u - bays[i]) / ((bays[i + 1] ?? u1) - bays[i] || 1))),
      s = Math.sin(Math.PI * t);
    return low - dip * (look.line === 'scallop' ? s : 1 - s);
  };
  // As many boards as fit between two posts, their gaps stretched to come out even.
  const spread = (wide: number, gap: number): Vec2[] =>
    bays.slice(1).flatMap((to, j) => {
      const s = Math.max(u0, bays[j] + half),
        e = Math.min(u1, to - half);
      if (e - s < LEAST) return [];
      const n = Math.max(1, Math.round((e - s + gap) / (wide + gap))),
        step = (e - s) / n,
        in1 = (step - Math.min(wide, step)) / 2;
      return Array.from({ length: n }, (_, i): Vec2 => [s + i * step + in1, s + (i + 1) * step - in1]);
    });
  // Under a trellis every board ends level.
  const ending = low < H ? 'flat' : look.top;
  const lowest = low - dip;
  switch (look.style) {
    case 'picket': {
      out.push(layer(spread(b, g).map(([p, q]) => topped(p, q, clear, height((p + q) / 2), look.top)), 0, a));
      out.push(layer([box(u0, H * 0.2, u1, H * 0.2 + rail), box(u0, lowest * 0.74 - rail, u1, lowest * 0.74)], a - 0.2, r));
      break;
    }
    case 'boards': {
      // One sheet with a groove between the boards, on both of its faces.
      const own1 = spread(b, 0.01),
        sheet = own1.map(([p, q]) => topped(p - 0.05, q + 0.05, 0, height((p + q) / 2), ending)),
        cuts = own1.slice(1).flatMap(([p], i) => (p - own1[i][1] < 0.1 ? [box(p - g / 2, -1, p + g / 2, H + 1)] : [])),
        d = Math.min(0.4, a / 3);
      let solid = layer(sheet, 0, a);
      if (cuts.length) solid = own(solid.subtract(own(wasm.Manifold.union([layer(cuts, -1, d), layer(cuts, a - d, a + 1)]))));
      out.push(solid, layer([box(u0, H * 0.14, u1, H * 0.14 + rail), box(u0, lowest * 0.8 - rail, u1, lowest * 0.8)], a - d - 0.2, r));
      break;
    }
    case 'overlap': {
      // Every other board behind, over the edges of its neighbours.
      const lap = Math.max(0.8, (b - g) / 2),
        all = spread(b, -lap);
      out.push(layer(all.filter((_, i) => !(i % 2)).map(([p, q]) => topped(p, q, clear, height((p + q) / 2), ending)), 0, a));
      const back = all.filter((_, i) => i % 2);
      if (back.length) out.push(layer(back.map(([p, q]) => topped(p, q, clear, height((p + q) / 2), ending)), a - 0.2, Math.min(deep, 2 * a - 0.2)));
      // Held where a board meets a post, and along the top and the foot.
      out.push(layer([box(u0, H * 0.14, u1, H * 0.14 + rail), box(u0, lowest * 0.8 - rail, u1, lowest * 0.8)], 0.4, a));
      break;
    }
    case 'slats': {
      const n = Math.max(1, Math.round((low - clear + g) / (b + g))),
        step = (low - clear + g) / n;
      out.push(layer(Array.from({ length: n }, (_, i) => box(u0, clear + i * step, u1, clear + (i + 1) * step - g)), 0, a));
      // Battens behind them, so they hold without a post close by.
      const m = Math.max(1, Math.round((u1 - u0) / (18 * k)));
      out.push(layer(Array.from({ length: m }, (_, i) => { const u = u0 + ((i + 0.5) * (u1 - u0)) / m; return box(u - rail / 2, clear, u + rail / 2, low); }), 0, r));
      break;
    }
    case 'woven': {
      // Strips that pass before and behind the uprights by turns.
      const n = Math.max(2, Math.round((low - clear) / (b + g))),
        step = (low - clear) / n,
        m = Math.max(2, Math.round((u1 - u0) / (9 * k))),
        wide = (u1 - u0) / m,
        lift = Math.max(0.4, a * 0.45),
        near: Ring[] = [],
        far: Ring[] = [];
      for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) ((i + j) % 2 ? near : far).push(box(u0 + i * wide - 0.01, clear + j * step + g / 2, u0 + (i + 1) * wide + 0.01, clear + (j + 1) * step - g / 2));
      // What stands out at the back lies back at the front.
      const sheet = layer([box(u0, clear, u1, low)], 0, a + lift);
      out.push(own(sheet.subtract(own(wasm.Manifold.union([layer(near, -1, lift), layer(far, a, deep + 1), layer(Array.from({ length: n - 1 }, (_, j) => box(u0 - 1, clear + (j + 1) * step - g / 2, u1 + 1, clear + (j + 1) * step + g / 2)), -1, lift)])))));
      const frame = [box(u0, clear, u1, clear + rail), box(u0, low - rail, u1, low)];
      out.push(layer(frame, 0, r));
      break;
    }
    case 'railing':
    case 'iron': {
      const t = Math.max(LEAST, a),
        tops = look.style === 'iron' ? 'pointed' : look.top,
        up = lowest * (tops === 'flat' ? 1 : 0.84);
      const bars = spread(b, g).map(([p, q]): Vec2 => [(p + q) / 2, height((p + q) / 2)]);
      const rings: Ring[] = [];
      for (const [u, v] of bars) {
        rings.push(box(u - b / 2, clear, u + b / 2, tops === 'flat' ? up : v - 2.4 * k));
        // A spear, or a ball, on every bar that goes through the top rail.
        if (tops === 'pointed') rings.push([[u - b / 2, v - 3 * k], [u - b * 0.95, v - 2 * k], [u, v], [u + b * 0.95, v - 2 * k], [u + b / 2, v - 3 * k]].reverse() as Ring);
        if (tops === 'round') rings.push(disc([u, v - b * 0.9], b * 0.9));
      }
      out.push(layer(rings, 0, t), layer([box(u0, clear, u1, clear + Math.max(LEAST, rail * 0.7)), box(u0, up - Math.max(LEAST, rail * 0.7), u1, up)], 0, r));
      if (look.style === 'iron') {
        // A band of rings under the top rail, standing on a third rail.
        const pitch = Math.min(...bars.slice(1).map(([u], i) => u - bars[i][0]), (b + g) * 1.4),
          wall = Math.max(LEAST, 0.8 * k),
          R = Math.max(wall + 0.5, pitch / 2 + wall / 4),
          mid = up - rail * 0.7 - R;
        const band = own(pen(wasm, own, deep).flat(bars.map(([u]) => disc([u, mid], R))).subtract(pen(wasm, own, deep).flat(bars.map(([u]) => disc([u, mid], R - wall)))));
        // The bars stop under the rings.
        out[out.length - 2] = own(out.at(-2)!.subtract(layer(bars.map(([u]) => disc([u, mid], R - wall)), -1, deep + 1)));
        out.push(layer(band, 0, t), layer([box(u0, mid - R - LEAST, u1, mid - R + 0.2)], 0, r));
      }
      break;
    }
    case 'palisade': {
      // Pales with three points, on two rails.
      out.push(
        layer(spread(b, g).map(([p, q]): Ring => { const w = q - p, m = (p + q) / 2, h = H; return [[p, clear], [q, clear], [q, h - w * 0.45], [q - w * 0.2, h - w * 0.75], [m, h], [p + w * 0.2, h - w * 0.75], [p, h - w * 0.45]]; }), 0, a),
        layer([box(u0, H * 0.16, u1, H * 0.16 + rail), box(u0, H * 0.78 - rail, u1, H * 0.78)], a - 0.2, r),
      );
      break;
    }
    case 'mesh': {
      const n = Math.max(2, Math.round((H - clear) / ((b + g) * 1.6))),
        up = Array.from({ length: n + 1 }, (_, j) => clear + (j * (H - clear - b)) / n);
      out.push(layer([...spread(b, g).map(([p, q]) => box(p, clear, q, H)), ...up.map((v) => box(u0, v, u1, v + b))], 0, Math.max(LEAST, a * 0.8)));
      break;
    }
    case 'chain': {
      const t = Math.max(LEAST, a * 0.8),
        step = (b + g) * Math.SQRT2,
        rings: Ring[] = [];
      for (let u = Math.floor((u0 - H) / step) * step; u < u1 + H; u += step) rings.push(bar([u, clear], [u + H, clear + H], b), bar([u + H, clear], [u, clear + H], b));
      const inside = pen(wasm, own, deep).flat([box(u0, clear, u1, H - rail / 2)]);
      out.push(layer(own(pen(wasm, own, deep).flat(rings).intersect(inside)), 0, t), layer([box(u0, H - rail * 0.8, u1, H), box(u0, clear, u1, clear + Math.max(LEAST, rail * 0.5))], 0, r));
      break;
    }
    case 'rails': {
      const n = 3,
        from = H * 0.2;
      out.push(layer(Array.from({ length: n }, (_, i) => { const v = from + ((H * 0.94 - b - from) * i) / (n - 1); return box(u0, v, u1, v + b); }), 0, r));
      break;
    }
    case 'wire': {
      const n = 5;
      out.push(layer(Array.from({ length: n }, (_, i) => { const v = H * 0.16 + ((H * 0.92 - b - H * 0.16) * i) / (n - 1); return box(u0, v, u1, v + b); }), 0, Math.max(LEAST, a)));
      break;
    }
    case 'barrier': {
      const t = Math.max(1.2, rail * 0.8);
      out.push(layer([...spread(b, g).map(([p, q]) => box(p, H * 0.18, q, H - 0.1))], 0, Math.max(LEAST, a)), layer([box(u0, H * 0.18, u1, H * 0.18 + t), box(u0, H - t, u1, H)], 0, r));
      break;
    }
  }
  if (low < H) {
    // A trellis on top: laths across each other in a frame.
    const lath = Math.max(LEAST, 0.8 * k),
      step = Math.max(3, 3.6 * k),
      rings: Ring[] = [],
      from = low - 0.2;
    for (let u = u0 - H; u < u1 + H; u += step) rings.push(bar([u, from], [u + H, from + H], lath), bar([u + H, from], [u, from + H], lath));
    const inside = pen(wasm, own, deep).flat([box(u0, from, u1, H - 0.1)]);
    out.push(layer(own(pen(wasm, own, deep).flat(rings).intersect(inside)), 0, Math.max(LEAST, a)), layer([box(u0, H - rail * 0.7, u1, H), box(u0, low - rail * 0.7, u1, low + 0.1)], 0, r));
  }
  return out;
}

/** A post with its cap and its peg. */
function post(look: FenceLook, u: number, w: number, deep: number, tall: number, layer: ReturnType<typeof pen>['layer'], len: number): Manifold[] {
  const top = tall,
    rings: Ring[] = [box(u - w / 2, 0, u + w / 2, top)],
    out: Manifold[] = [];
  if (look.cap === 'flat') rings.push([[u - w * 0.68, top], [u + w * 0.68, top], [u + w * 0.68, top + w * 0.3], [u, top + w * 0.6], [u - w * 0.68, top + w * 0.3]]);
  if (look.cap === 'point') rings.push([[u - w / 2, top - 0.01], [u + w / 2, top - 0.01], [u, top + w * 0.8]]);
  if (look.cap === 'ball') rings.push(box(u - w * 0.62, top - 0.01, u + w * 0.62, top + w * 0.2), disc([u, top + w * 0.6], w * 0.52));
  // A cap keeps to its own section: the next one may have a post right beside it.
  out.push(layer(rings.map((ring) => ring.map(([x, y]): Vec2 => [Math.min(len, Math.max(0, x)), y])), 0, deep));
  if (look.pegLong > 0) {
    // In the middle of the post both ways only if they are as thick; its end a little narrower, to find the hole.
    const p = Math.min(look.peg, deep),
      c = Math.min(0.5, p / 5);
    out.push(layer([[[u - p / 2, 0.5], [u - p / 2, -look.pegLong + 2 * c], [u - p / 2 + c, -look.pegLong], [u + p / 2 - c, -look.pegLong], [u + p / 2, -look.pegLong + 2 * c], [u + p / 2, 0.5]]], 0, p));
  }
  return out;
}
/** How far the middle of a peg lies from the middle of its section, front to back: pegs lie on the plate with the rest. */
export const pegOff = (look: Pick<FenceLook, 'peg' | 'post'>) => (Math.min(look.peg, fenceDepth(look)) - fenceDepth(look)) / 2;

/** One section of fence, in one piece. The caller owns it. */
export function fenceSection(wasm: Wasm, own: Own, look: FenceLook, len: number, { end = false, k = 1, paint = (s) => s }: { end?: boolean; k?: number; paint?: (concrete: Manifold) => Manifold } = {}): Manifold {
  const deep = fenceDepth(look),
    { layer } = pen(wasm, own, deep),
    posts = fencePosts(look, len, end),
    tall = look.height + (look.style === 'barrier' ? 0 : Math.min(2 * k, look.height * 0.06));
  const to = end ? len - look.post * 0.6 : len, bays = [...posts, ...(end ? [] : [len + look.post / 2])];
  if (isConcrete(look)) {
    // The fence itself starts on top of the concrete board.
    const low = footBoard(look, k), above = filling(wasm, own, { ...look, height: look.height - low }, look.post * 0.6, to, bays, deep, k).map((m) => own(m.translate([0, 0, low - 0.01])));
    const hard = own(wasm.Manifold.union([layer([box(look.post * 0.6, 0, to, low)], 0, Math.min(deep, Math.max(1.6, 2 * k))), ...posts.flatMap((u) => post(look, u, look.post, deep, tall, layer, len)), ...(['mesh', 'chain'].includes(look.style) ? [] : [layer([box(look.post * 0.6, low - 0.1, to, low + Math.min(look.height * 0.14, 2.4 * k))], 0, Math.max(1, 1.2 * k))])]));
    return whole(wasm, own, [...above.map((m) => own(m.subtract(hard))), paint(hard)]);
  }
  const parts = [...filling(wasm, own, look, look.post * 0.6, to, bays, deep, k), ...posts.flatMap((u) => post(look, u, look.post, deep, tall, layer, len))];
  return whole(wasm, own, parts);
}
// The largest body of a union: a crumb cut loose by a curve is no part of it.
function whole(wasm: Wasm, own: Own, parts: readonly Manifold[]): Manifold {
  const all = own(wasm.Manifold.union([...parts]));
  return all.decompose().map(own).sort((a, b) => b.volume() - a.volume())[0].translate([0, 0, 0]);
}

/** The posts of a gate: heavier than the fence's own. */
export const gatePost = (look: Pick<FenceLook, 'post'>) => Math.max(look.post * 1.35, look.post + 0.8);
/** Where the pegs of a gate are: under its two posts. */
export const gatePegs = (look: Pick<FenceLook, 'post'>, len: number): number[] => [gatePost(look) / 2, len - gatePost(look) / 2];
/**
 * A gate in a section of this length. Shut it is one piece with its posts;
 * otherwise the posts stand on a sill and every leaf is a piece of its own, to
 * glue on as far open as you like.
 */
export function fenceGate(wasm: Wasm, own: Own, look: FenceLook, len: number, kind: FenceGate, shut: boolean, k = 1): { frame: Manifold; leaves: { solid: Manifold; at: number; wide: number }[] } {
  const deep = fenceDepth(look),
    { layer } = pen(wasm, own, deep),
    w = gatePost(look),
    tall = look.height * 1.12,
    slit = 0.8,
    bar1 = Math.max(1.2, 2 * k),
    from = w + slit,
    to = len - w - slit,
    n = kind === 'double' ? 2 : 1,
    wide = (to - from - (n - 1) * slit) / n,
    sill = Math.max(LEAST, 1 * k),
    lift = Math.max(sill + 0.3, Math.min(look.height * 0.08, 2 * k));
  const frame = gatePegs(look, len).flatMap((u) => post(look, u, w, deep, tall, layer, len));
  const low: FenceLook = { ...look, line: 'level', trellis: false };
  const leaves = Array.from({ length: n }, (_, i) => {
    const at = from + i * (wide + slit),
      h = look.height,
      t = Math.min(deep, Math.max(1.6, 2.2 * k)),
      left = !(i % 2);
    // A frame round the same boards or bars, with a brace up from the hinge.
    const edge = [box(0, lift, bar1, h * 0.97), box(wide - bar1, lift, wide, h * 0.97), box(0, lift, wide, lift + bar1)];
    if (isWooden(look.style)) edge.push(box(0, h * 0.72 - bar1, wide, h * 0.72), left ? bar([bar1 / 2, lift + bar1 / 2], [wide - bar1 / 2, h * 0.72 - bar1 / 2], bar1) : bar([wide - bar1 / 2, lift + bar1 / 2], [bar1 / 2, h * 0.72 - bar1 / 2], bar1));
    const inside = layer([box(0, lift, wide, h + 1)], -1, deep + 1);
    const solid = whole(wasm, own, [layer(edge, 0, t), ...filling(wasm, own, low, 0.2, wide - 0.2, [0, wide], deep, k, 0).map((m) => own(m.intersect(inside)))]);
    return { solid, at, wide };
  });
  if (shut) {
    // Hinges and a latch hold it all together.
    const h = look.height,
      ties = [0.2, 0.62].flatMap((v) => [box(w - 0.4, h * v, from + bar1, h * v + bar1), box(to - bar1, h * v, len - w + 0.4, h * v + bar1), ...(n > 1 ? [box(from + wide - bar1, h * v, from + wide + slit + bar1, h * v + bar1)] : [])]);
    const parts = [...frame, layer(ties, 0, Math.min(deep, Math.max(1.6, 2.2 * k))), ...leaves.map((l) => own(own(l.solid).translate([l.at, 0, 0])))];
    return { frame: whole(wasm, own, parts), leaves: [] };
  }
  return { frame: whole(wasm, own, [...frame, layer([box(w / 2, 0, len - w / 2, sill)], 0, deep)]), leaves };
}

/** The way a leaf stands: degrees it is swung open, to the back, away from the road; a sliding one goes along behind. */
export const LEAF_TURN: Readonly<Record<string, number>> = Object.freeze({ ajar: 30, open: 85 });
/** A leaf of a gate hung where it goes, ajar or open. The caller owns it. */
export function hungLeaf(own: Own, leaf: { solid: Manifold; at: number; wide: number }, second: boolean, kind: FenceGate, state: string, deep: number, front = false): Manifold {
  if (kind === 'slide') return leaf.solid.translate([leaf.at + leaf.wide * (state === 'open' ? 0.92 : 0.35), (front ? -1 : 1) * (deep + 0.2), 0]);
  // Round the corner next to its post, at its back, so that it swings clear of it; at its front when it opens that way.
  const x = second ? leaf.wide : 0,
    y = front ? leaf.solid.boundingBox().min[1] : leaf.solid.boundingBox().max[1],
    turn = (second === front ? 1 : -1) * (LEAF_TURN[state] ?? 0);
  return own(own(leaf.solid.translate([-x, -y, 0])).rotate([0, 0, turn])).translate([leaf.at + x, y, 0]);
}

// ---- Along an edge ----
/** One section of a row: where it begins, which way it goes (degrees), how long it is. */
export interface FencePlace {
  at: Vec2;
  turn: number;
  len: number;
  gate: boolean;
  /** It is the last of its row, with a post at its end. */
  end: boolean;
  /** How high it begins above the ground's own top, and how far it goes up for every mm along it; level unless given. */
  z?: number;
  rise?: number;
}
const SAG = 1.6; // a straight section may cut a bend by this much, mm
/**
 * Straight sections along closed lines, the fence's front to the right of
 * them. They are `section` long where the line is straight and shorter in a
 * bend, in a few lengths only, so that most are alike. Gates stand at even
 * distances, the first `shift` of the way (0 to 1) to the second.
 */
export function fenceRow(line: readonly (readonly number[])[], { section, deep, gates = 0, gate = 60, shift = 0, keep }: { section: number; deep: number; gates?: number; gate?: number; shift?: number; keep?: (p: Vec2) => boolean }): FencePlace[] {
  const n = line.length,
    sides = line.map((p, i) => Math.hypot(line[(i + 1) % n][0] - p[0], line[(i + 1) % n][1] - p[1])),
    before = sides.reduce<number[]>((out, s) => [...out, out.at(-1)! + s], [0]),
    total = before[n];
  if (n < 3 || total < 40) return [];
  const on = (s: number): Vec2 => {
    const at = ((s % total) + total) % total;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (before[m] <= at) lo = m; else hi = m - 1; }
    const t = sides[lo] ? (at - before[lo]) / sides[lo] : 0, a = line[lo], b = line[(lo + 1) % n];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  // How far the line strays from the straight between two places on it.
  const strays = (s: number, e: number) => {
    const a = on(s), b = on(e), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let most = 0;
    for (let i = 1; i < 12; i++) { const p = on(s + ((e - s) * i) / 12); most = Math.max(most, Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l); }
    return most;
  };
  // Sharp corners are where sections meet.
  const corners = line.flatMap((p, i) => {
    const a = line[(i + n - 1) % n], b = line[(i + 1) % n],
      d = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 0.45 ? [before[i]] : [];
  });
  const spans: [number, number, boolean][] = [];
  const marks = Array.from({ length: gates }, (_, i) => (((i + shift) / gates) * total) % total).sort((a, b) => a - b);
  // A gate keeps clear of a corner: it moves on until it stands on a straight enough stretch.
  const doors: number[] = [];
  for (const m of marks) {
    for (let d = 0; d < total / Math.max(1, gates); d += 4) {
      const s = m + d;
      if (strays(s, s + gate) < SAG * 1.5 && !doors.some((o) => Math.abs(s - o) < gate + 24 || Math.abs(s - o - total) < gate + 24 || Math.abs(s - o + total) < gate + 24) && !corners.some((c) => [c, c + total].some((v) => v > s - 1 && v < s + gate + 1))) { doors.push(s); break; }
    }
  }
  const stops = [...new Set([...corners.map((c) => Math.round(c * 1000) / 1000), ...doors.flatMap((s) => [s % total, (s + gate) % total])])].sort((a, b) => a - b);
  if (!stops.length) stops.push(0);
  stops.forEach((s, i) => {
    const e = i + 1 < stops.length ? stops[i + 1] : stops[0] + total;
    if (e - s < 1) return;
    if (doors.some((d) => Math.abs((d % total) - s) < 0.01 && Math.abs(e - s - gate) < 0.01)) return void spans.push([s, e, true]);
    // Greedy: the longest of a few lengths that keeps to the line, and what is left shared by the last two.
    let at = s;
    while (e - at > 0.01) {
      const left = e - at;
      let step = [1, 0.75, 0.5, 0.35].map((f) => f * section).find((l) => l <= left && strays(at, at + l) <= SAG) ?? Math.min(left, Math.max(20, 0.35 * section));
      if (left - step < Math.max(20, 0.35 * section)) step = left <= section * 1.05 && strays(at, e) <= SAG * 1.3 ? left : left / 2 >= 16 ? left / 2 : left;
      spans.push([at, at + step, false]);
      at += step;
    }
  });
  const ends = spans.map(([s, e]) => [on(s), on(e)] as const),
    way = ends.map(([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0])),
    kept = spans.map(([s, e]) => !keep || (keep(on(s + 0.5)) && keep(on((s + e) / 2)) && keep(on(e - 0.5))));
  return spans.flatMap(([, , door], i): FencePlace[] => {
    if (!kept[i]) return [];
    const [a, b] = ends[i],
      j = (i + 1) % spans.length,
      last = !kept[j] || spans[j][2],
      d = way[j] - way[i];
    // Clear of the side of the next one's post, which stands across its end in a corner.
    const trim = 0.15 + (kept[j] ? (deep / 2) * Math.abs(Math.sin(d)) + (Math.cos(d) < -0.01 ? deep / 2 : 0) : 0),
      len = Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) - trim) * 10) / 10;
    return len < 14 ? [] : [{ at: a, turn: (way[i] * 180) / Math.PI, len, gate: door, end: last && !door }];
  });
}
