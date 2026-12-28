// Rock that stands on a ground: an outline drawn on the plan, how high and how
// steep it is, in how many steps it goes up, and what its face is made of. It
// is built as rock breaks: angular stones, each with its own facets, tilt and
// chipped corners, packed with cracks between them round a solid core. What
// leans out does so at a slope that prints without supports.
import { noise } from './rock-gallery.ts';
import type { Manifold, Own, Vec2, Wasm } from '../types.ts';

export const ROCK_FACES = Object.freeze([
  ['blocks', 'Blocks'],
  ['crags', 'Crags'],
  ['slabs', 'Layers'],
  ['stones', 'Round stones'],
  ['smooth', 'Grass slope'],
] as const);
export type RockFace = (typeof ROCK_FACES)[number][0];
export interface RockShape {
  /** Its outline: one ring, or more where it has holes or falls apart. */
  rings: readonly (readonly Vec2[])[];
  /** Of its top above where it begins, mm. */
  height: number;
  /** Of its faces, degrees. */
  steep: number;
  /** How many steps it goes up in, and how wide the ledge on each is, mm. */
  steps: number;
  ledge: number;
  face: RockFace;
  /** About how large a block or a stone is, mm. */
  block: number;
  /** 0 even, 1 as broken as it gets. */
  broken: number;
  /** A level plate on top, and the rock round it: how wide and how high, mm. */
  flat: boolean;
  rim: number;
  rimHeight: number;
  /** Stones along its foot, how far out, mm; 0 for none. */
  loose: number;
  seed: number;
}
const bound = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const hash = (i: number, j: number, k: number, seed: number) => {
  let a = (Math.imul(i + 7919, 2654435761) ^ Math.imul(j + 104729, 1597334677) ^ Math.imul(k + 15485863, 2246822519) ^ Math.imul(seed + 1, 3812015801)) >>> 0;
  a = Math.imul(a ^ (a >>> 15), 2246822519) >>> 0;
  a = Math.imul(a ^ (a >>> 13), 3266489917) >>> 0;
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
};

/** How far inside the outline a place is, mm; less than nothing outside it. */
export function insideBy(rings: readonly (readonly Vec2[])[], x: number, y: number): number {
  let best = Infinity, hit = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? bound(((x - ax) * dx + (y - ay) * dy) / l, 0, 1) : 0;
    best = Math.min(best, (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2);
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) hit = !hit;
  }
  return (hit ? 1 : -1) * Math.sqrt(best);
}


/** The part of a convex ring on the near side of a line. */
function halfOf(ring: Vec2[], nx: number, ny: number, far: number): Vec2[] {
  return ring.flatMap((p, i): Vec2[] => {
    const q = ring[(i + 1) % ring.length], a = p[0] * nx + p[1] * ny - far, b = q[0] * nx + q[1] * ny - far, f = a / (a - b);
    return [...(a <= 0 ? [p] : []), ...(a <= 0 !== b <= 0 ? [[p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f] as Vec2] : [])];
  });
}
/** A stone seen from above: where it is, its corners, and dice of its own. */
interface Cell { x: number; y: number; ring: Vec2[]; in: number; dice: (n: number) => number }
/** The cracks as they run over the plan: every place belongs to the stone nearest to it. */
function crackle(rings: RockShape['rings'], size: number, seed: number, reach: number, uneven = 0): Cell[] {
  const all = rings.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), out: Cell[] = [];
  const at = (i: number, j: number): Vec2 => [(i + 0.14 + 0.72 * hash(i, j, 1, seed)) * size, (j + 0.14 + 0.72 * hash(i, j, 2, seed)) * size];
  // Here and there a stone is left out: those round it are larger.
  const gone = (i: number, j: number) => hash(i, j, 3, seed) < uneven && (i + j) % 2 === 0;
  for (let j = Math.floor((Math.min(...ys) - reach) / size); j <= (Math.max(...ys) + reach) / size; j++)
    for (let i = Math.floor((Math.min(...xs) - reach) / size); i <= (Math.max(...xs) + reach) / size; i++) {
      if (gone(i, j)) continue;
      const [x, y] = at(i, j), inside = insideBy(rings, x, y);
      if (inside < -reach) continue;
      let ring: Vec2[] = [[x - 2 * size, y - 2 * size], [x + 2 * size, y - 2 * size], [x + 2 * size, y + 2 * size], [x - 2 * size, y + 2 * size]];
      for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
        if ((!p && !q) || gone(i + p, j + q)) continue;
        const [u, v] = at(i + p, j + q), l = Math.hypot(u - x, v - y);
        ring = halfOf(ring, (u - x) / l, (v - y) / l, ((u + x) / 2) * ((u - x) / l) + ((v + y) / 2) * ((v - y) / l));
      }
      out.push({ x, y, ring, in: inside, dice: (n) => hash(i, j, n + 10, seed) });
    }
  return out;
}
type V3 = [number, number, number];

/** One rock, from z 0 up, its foot flat. `plain`: without its fine grain, for a quick look. */
export function rockSolid(wasm: Wasm, own: Own, s: RockShape, plain = false): Manifold {
  const { Manifold, CrossSection } = wasm, c = s.block, H = s.height, w = s.broken, tan = Math.tan((bound(s.steep, 20, 89) * Math.PI) / 180);
  const stones: Manifold[] = [], outline = own(new CrossSection(s.rings.map((r) => r.map((p): Vec2 => [p[0], p[1]])), 'EvenOdd'));
  if (outline.isEmpty()) throw Error('This rock has no room inside its outline.');
  const rise = H / s.steps, run = rise / tan;
  /** How high the rock may be so far inside its outline. */
  const climb = (d: number) => {
    if (d <= 0) return 0;
    const n = Math.min(s.steps - 1, Math.floor(d / (run + s.ledge)));
    return rise * (n + Math.min(1, (d - n * (run + s.ledge)) / run));
  };
  /** Its solid middle at a height: so far in from the outline. */
  const core = (from: number, to: number, back: number) => {
    const part = own(outline.offset(-back, 'Round', 2, 24));
    if (!part.isEmpty() && to > from) stones.push(own(own(part.extrude(to - from)).translate([0, 0, from])));
  };
  /** One broken stone: a ring at each of a few heights, the corners knocked off. */
  const stone = (points: V3[], middle: V3, chips: number, deep: number, dice: (n: number) => number) => {
    let solid = own(Manifold.hull(points));
    for (let k = 0; k < chips; k++) {
      const a = dice(50 + 3 * k) * 6.2832, up = -0.45 + 1.15 * dice(51 + 3 * k), l = Math.hypot(1, up), n: V3 = [Math.cos(a) / l, Math.sin(a) / l, up / l];
      const far = Math.max(...points.map((p) => (p[0] - middle[0]) * n[0] + (p[1] - middle[1]) * n[1] + (p[2] - middle[2]) * n[2]));
      const cut = far - deep * (0.25 + dice(52 + 3 * k)), at = middle[0] * n[0] + middle[1] * n[1] + middle[2] * n[2];
      if (cut > far * 0.35) solid = own(solid.trimByPlane([-n[0], -n[1], -n[2]], -(at + cut)));
    }
    if (!solid.isEmpty()) stones.push(solid);
  };
  const edge = run * s.steps + s.ledge * (s.steps - 1);

  if (s.face === 'smooth') {
    const slope = own(own(outline.extrude(H)).refineToLength(plain ? 5 : 2.5));
    return own(slope.warp((v) => {
      if (v[2] < 0.01) return;
      const d = insideBy(s.rings, v[0], v[1]), up = bound(climb(d) / H, 0, 1), soft = s.steps > 1 ? up : up * up * (3 - 2 * up);
      const sway = s.flat && up > 0.995 ? 0 : (noise(v[0] / (c * 1.3), v[1] / (c * 1.3), s.seed) - 0.5) * 0.16 * w * H * soft;
      v[2] = (v[2] / H) * Math.max(0.6, 0.6 + (H - 0.6) * soft - Math.abs(sway));
    }));
  }
  // A stone keeps to the outline: what would stick out is drawn in towards its middle.
  const kept2 = (x: number, y: number, mx: number, my: number): Vec2 => {
    if (insideBy(s.rings, x, y) >= 0) return [x, y];
    let lo = 0, hi = 1;
    for (let k = 0; k < 7; k++) { const t = (lo + hi) / 2; if (insideBy(s.rings, mx + (x - mx) * t, my + (y - my) * t) >= 0) lo = t; else hi = t; }
    return [mx + (x - mx) * lo, my + (y - my) * lo];
  };
  if (s.face === 'stones') {
    // Boulders on a heap: round, broken off flat on many sides.
    const size = c * 0.78, up = (d: number) => Math.min(climb(d), H);
    for (const n of crackle(s.rings, size, s.seed, -c * 0.12)) {
      if (s.flat && n.in > edge + c) continue;
      const top = Math.max(c * 0.4, up(n.in + c * 0.25) * (1 - 0.18 * w * n.dice(1)));
      for (let z = top, k = 0; z > 0; z -= c * 0.55, k++) {
        const R = c * (0.5 + 0.24 * n.dice(2 + k)), flatter = 0.68 + 0.2 * n.dice(9 + k), mid: V3 = [n.x + (n.dice(12 + k) - 0.5) * 0.2 * c, n.y + (n.dice(15 + k) - 0.5) * 0.2 * c, z - R * flatter], points: V3[] = [];
        for (let m = 0; m < 34; m++) {
          const e = 1 - (1.35 * (m + 0.5)) / 34, a = m * 2.39996 + 6.28 * n.dice(3 + k), r = Math.sqrt(1 - e * e), j = R * (1 - 0.13 * w * hash(m, k, 5, s.seed + Math.round(n.x * 7)));
          points.push([...kept2(mid[0] + Math.cos(a) * r * j, mid[1] + Math.sin(a) * r * j * (0.82 + 0.18 * n.dice(6)), n.x, n.y), mid[2] + e * j * flatter]);
        }
        // Below its middle it runs in steeply, so that it prints on what is under it.
        for (let m = 0; m < 8; m++) points.push([...kept2(mid[0] + Math.cos(m * 0.785) * 0.4 * R, mid[1] + Math.sin(m * 0.785) * 0.4 * R, n.x, n.y), mid[2] - R]);
        stone(points, mid, 4, R * 0.2 * w, (q) => n.dice(q + 20 * k));
      }
    }
    for (let k = 0; k < s.steps; k++) core(0, Math.max(1, rise * (k + 1) - (s.flat && k === s.steps - 1 ? 0 : c * 0.7)), k * (run + s.ledge) + run + c * 0.42);
  } else {
    const layers = s.face === 'slabs', crags = s.face === 'crags', wide = c * (layers ? 1.25 : crags ? 0.95 : 1), gap = bound(c * 0.035, 0.5, 1.3) * (0.5 + w / 2), nick = c * (layers ? 0.05 : 0.075) * (0.4 + w);
    for (const n of crackle(s.rings, wide * 0.92, s.seed, -wide * 0.03, layers ? 0.15 : 0.5)) {
      const deep = n.in > edge + 0.75 * wide + (s.flat ? s.rim : 0);
      if (s.flat && deep) continue;
      // How high its column stands: a step, and some of it broken off.
      const full = Math.min(H, climb(n.in + wide * 0.42)), lost = crags ? 0.4 * (deep ? 0.6 : 1) : layers ? 0.05 : 0.16, level = s.flat && full > H - 0.01;
      let top = level ? H + s.rimHeight * (0.35 + 0.65 * n.dice(1)) - (s.rimHeight ? 0 : 0.3) : full * (1 - lost * w * n.dice(1) ** 1.6);
      if (!level && n.in < wide * 0.35 && n.dice(2) < 0.35 * w) top *= 0.35 + 0.4 * n.dice(3); // one that came down
      top = Math.max(top, Math.min(H, c * 0.25));
      // Its cracks across: beds that run on all round, or each stone its own.
      const cuts = [0];
      if (layers) for (let k = 1, z = 0; ; k++) { z += c * (0.17 + 0.2 * hash(k, 3, 3, s.seed)); if (z > top - c * 0.08) break; cuts.push(z); }
      else for (let z = 0, k = 0; ; k++) { z += c * (crags ? 0.9 + 1.3 * n.dice(20 + k) : 0.42 + 0.62 * n.dice(20 + k)); if (z > top - c * (crags ? 0.5 : 0.25)) break; cuts.push(z); }
      cuts.push(top);
      const lean: Vec2 = crags ? [(n.dice(4) - 0.5) * 0.24 * w, (n.dice(5) - 0.5) * 0.24 * w] : [0, 0];
      const spread = (size: number, mx: number, my: number): Vec2[] => {
        // Shrunk by the crack and by its own size, about its middle.
        let ring = n.ring;
        const back = gap / 2 + size;
        for (let q = 0; q < n.ring.length; q++) {
          const a = n.ring[q], b = n.ring[(q + 1) % n.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (l > 1e-6) { const nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; ring = halfOf(ring, nx, ny, a[0] * nx + a[1] * ny - back); }
        }
        return ring.map(([x, y]) => [x + mx, y + my]);
      };
      for (let k = 1; k < cuts.length; k++) {
        const z0 = cuts[k - 1], z1 = cuts[k], last = k === cuts.length - 1, die = (q: number) => hash(Math.round(n.x * 13), Math.round(n.y * 13), 100 * k + q, s.seed), tall = z1 - z0;
        // In or out of the face, by itself, or with its whole bed.
        const bed = layers ? (hash(k, 9, 9, s.seed) - 0.35) * 0.2 * c * w : 0, size = bed + (die(1) - 0.25) * 0.16 * c * w, slip = 0.09 * c * w, mx = (die(2) - 0.5) * slip + lean[0] * z0, my = (die(3) - 0.5) * slip + lean[1] * z0;
        const low = Math.min(nick * (0.6 + die(4)), tall * 0.3), high = Math.min(nick * (0.6 + 1.2 * die(5)), tall * 0.35);
        const tilt = (last && !(level && !s.rimHeight) ? (crags ? 0.85 : layers ? 0.07 : 0.3) : 0.05) * w, tx = (die(6) - 0.5) * tilt, ty = (die(7) - 0.5) * tilt, points: V3[] = [];
        const ring = (size: number, z: number, dx: number, dy: number, slope: number) => { for (const [u, v] of spread(size, dx, dy)) { const [x, y] = kept2(u, v, n.x, n.y); points.push([x, y, Math.max(z0, z + slope * ((x - n.x) * tx + (y - n.y) * ty))]); } };
        const hx = mx + (die(8) - 0.5) * 0.12 * c * w + lean[0] * tall, hy = my + (die(9) - 0.5) * 0.12 * c * w + lean[1] * tall;
        // Underneath it runs in at a slope, on into the one below: whatever broke off that one, it prints without supports.
        const root = Math.min(0.7 * c, z0 + low), sole = k > 1 ? spread(size, mx, my).map(([x, y]) => kept2(x, y, n.x, n.y)) : [], cx = sole.reduce((sum, p) => sum + p[0], 0) / sole.length, cy = sole.reduce((sum, p) => sum + p[1], 0) / sole.length;
        for (const [x, y] of sole) { const l = Math.hypot(cx - x, cy - y), in1 = Math.min(1, root / Math.max(l, 1e-6)); points.push([x + (cx - x) * in1, y + (cy - y) * in1, z0 + low - root * 0.95]); }
        ring(size, k > 1 ? z0 + low : 0, mx, my, 0);
        ring(size + 0.02 * c * die(10), z1 - high, hx, hy, 1);
        ring(size + high * (1 + die(11)), z1, hx, hy, 1);
        if (points.length > 5) stone(points, [n.x + mx, n.y + my, (z0 + z1) / 2], layers ? 3 : crags ? 6 : 5, c * (layers ? 0.09 : crags ? 0.2 : 0.17) * w, die);
      }
    }
    // Behind the stones it is solid, so far back that the cracks show.
    for (let k = 0; k < s.steps; k++) {
      const last = k === s.steps - 1, back = k * (run + s.ledge), lower = rise * (k + 1) - (s.flat && last ? 0 : c * (crags ? 0.42 : layers ? 0.12 : 0.22) * w + 0.6);
      core(0, Math.max(1, lower), back + run + 0.42 * wide);
      for (let q = 1; q < 6 && run > c * 0.2; q++) core(0, Math.max(1, rise * (k + q / 6) - c * 0.3), back + (run * q) / 6 + 0.42 * wide);
    }
  }
  // Stones that came down, along its foot.
  if (s.loose) for (const n of crackle(s.rings, bound(c * 0.3, 3, 9), s.seed + 40, s.loose)) {
    if (n.in > c * 0.35 || n.dice(1) > 0.85 - 0.6 * bound(-n.in / s.loose, 0, 1)) continue;
    const r = bound(c * 0.3, 3, 9) * (0.42 + 0.38 * n.dice(2)), points: V3[] = [];
    for (let m = 0; m < 14; m++) { const e = 1 - (m + 0.5) / 14, a = m * 2.39996 + 6 * n.dice(3), q = Math.sqrt(1 - e * e) * r * (0.75 + 0.4 * n.dice(30 + m)); points.push([n.x + Math.cos(a) * q, n.y + Math.sin(a) * q, e * r * (0.7 + 0.4 * n.dice(4))], [n.x + Math.cos(a) * q, n.y + Math.sin(a) * q, 0]); }
    stone(points, [n.x, n.y, r * 0.3], 2, r * 0.25, n.dice);
  }
  const whole = own(own(Manifold.union(stones)).trimByPlane([0, 0, 1], 0));
  const bodies = whole.decompose().map(own);
  if (!bodies.length) throw Error('This rock is too small for its stones: make them smaller.');
  const large = Math.max(...bodies.map((b) => b.volume())), kept = bodies.filter((b) => b.volume() > Math.min(large * 0.05, c ** 3 * 2));
  const body = kept.length === 1 ? kept[0] : own(Manifold.union(kept));
  if (plain || !w) return body;
  // The grain of the stone, over every facet; its foot and a level top stay flat.
  const grain = 0.22 + 0.3 * w;
  return own(own(own(body.simplify(0.02)).refineToLength(bound(c * 0.11, 1.8, 3.5))).warp((v) => {
    const [x, y, z] = v;
    if (z < 0.05 || (s.flat && Math.abs(z - H) < 0.01)) return;
    v[0] = x + (noise(y / 2.3 + z / 3.7, z / 2.1 - x / 5, s.seed + 5) - 0.5) * 2 * grain;
    v[1] = y + (noise(x / 2.3 - z / 3.9, z / 2.2 + y / 5, s.seed + 6) - 0.5) * 2 * grain;
    v[2] = Math.max(0.05, z + (noise(x / 2.4, y / 2.4, s.seed + 7) - 0.5) * 1.2 * grain);
  }));
}
/** Its cracks as they show on the plan. */
export const rockCracks = (s: RockShape): Vec2[][] =>
  s.face === 'smooth' ? [] : crackle(s.rings, s.face === 'stones' ? s.block * 0.78 : s.block * 0.92 * (s.face === 'slabs' ? 1.25 : s.face === 'crags' ? 0.95 : 1), s.seed, 0, s.face === 'stones' ? 0 : s.face === 'slabs' ? 0.15 : 0.5).map((n) => n.ring);
