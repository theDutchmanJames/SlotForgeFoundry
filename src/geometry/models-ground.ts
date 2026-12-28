// Inserts of the ground itself: rock, river, winter and mud.
//
// Each draws three things at a place: how far it is inside its edge, how high
// it is as a part of the whole, and how deep its relief goes. What they share
// is here: no edge is steeper than a wheel can climb, the highest place is the
// height asked for, and nothing gets thinner than a nozzle can print.
import { clamp, dice, ease, OFFROAD_STUFF as S } from './offroad-surface.ts';
import { clearWave, mix, plates, ramp, ripples, sandWave, shade, smooth, tread, tuft } from './offroad-ground-shapes.ts';
import type { InsertModel, ModelShape, ModelSpec } from './offroad-models.ts';
import type { Vec2 } from '../types.ts';

const { min, max, abs, floor, round, hypot, sin, cos, PI } = Math;
const TAU = PI * 2;
/** Height as a part of the whole, relief cut into it (0 to 1), what it is made of, and how far inside an edge where it is not the outline itself. */
type Place = readonly [number, number, number, number?];
type Draw = (x: number, y: number) => Place;
/** Thinnest it gets at its edge, and how steep it rises from there. */
const LIP = 0.6, STEEP = 1.75;

/** Turns a drawing into a model of the height asked for. `inside` is how far a place is from the edge, mm. */
function finished({ high, rough }: ModelSpec, outline: Vec2[], inside: (x: number, y: number) => number, draw: Draw, [x0, x1]: Vec2, [y0, y1]: Vec2): ModelShape {
  // Low things get shallower relief, so that they keep their shape.
  const cut = rough * min(1.05, 0.28 * high), step = max(0.9, (x1 - x0) / 40), wide = max(0.9, (y1 - y0) / 40);
  let gain = 1;
  const at = (x: number, y: number, e: number): readonly [number, number] => {
    const [part, relief, stuff, own] = draw(x, y), d = own === undefined ? e : min(e, own);
    return [min(high, max(LIP * 0.8, min(LIP + STEEP * d, part * high * gain - relief * cut))), stuff];
  };
  let made = 0;
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + wide / 2; y < y1; y += wide) { const e = inside(x, y); if (e > 0) made = max(made, at(x, y, e)[0]); }
  // Relief never quite spares the top, so it is all raised a little.
  gain = clamp(high / max(0.1, made), 1, 1.6);
  return { outline, up: (x, y) => { const e = inside(x, y); return e < 0 ? [-1, 0] : at(x, y, e); } };
}
/** A thing from slot to edge: its front and back are lines that wander across the road. */
function band(spec: ModelSpec, long: number, front: (y: number) => number, back: (y: number) => number, draw: Draw): ModelShape {
  const [a, b] = spec.room, most = (long * spec.size) / 2, n = max(2, Math.ceil((b - a) / 0.7)), y = (i: number) => a + ((b - a) * i) / n;
  const f = Float64Array.from({ length: n + 1 }, (_, i) => max(-most, front(y(i)))), g = Float64Array.from({ length: n + 1 }, (_, i) => max(f[i] + 3, min(most, back(y(i)))));
  const inside = (x: number, v: number) => {
    if (v < a || v > b) return -1;
    const q = ((v - a) / (b - a)) * n, i = min(n - 1, floor(q)), t = q - i;
    return min(x - f[i] - (f[i + 1] - f[i]) * t, g[i] + (g[i + 1] - g[i]) * t - x);
  };
  const right: Vec2[] = Array.from(g, (x, i) => [x, y(i)]), left: Vec2[] = Array.from(f, (x, i): Vec2 => [x, y(i)]).reverse();
  return finished(spec, [...right, ...left], inside, draw, [min(...f), max(...g)], [a, b]);
}
/** A thing that lies by itself. `inside` falls to 0 once on the way out from the middle. */
function lone(spec: ModelSpec, long: number, reach: number, inside: (x: number, y: number) => number, draw: Draw, n = 72): ModelShape {
  const outline = Array.from({ length: n }, (_, i): Vec2 => {
    const c = cos((TAU * i) / n), s = sin((TAU * i) / n);
    let low = 0.5, high = reach;
    for (let k = 0; k < 14; k++) { const mid = (low + high) / 2; if (inside(mid * c, mid * s) > 0) low = mid; else high = mid; }
    return [low * c, low * s];
  });
  const box = (k: 0 | 1): Vec2 => [min(...outline.map((p) => p[k])), max(...outline.map((p) => p[k]))];
  // Its ragged edge may reach further than was meant: then it is drawn in to its length and its room.
  const [x0, x1] = box(0), [y0, y1] = box(1), [a, b] = spec.room, i = min(1, (long * spec.size) / 2 / max(-x0, x1)), j = min(1, a / y0, b / y1);
  return finished(spec, outline.map(([x, y]) => [x * i, y * j]), (x, y) => inside(x / i, y / j) * min(i, j), (x, y) => draw(x / i, y / j), [x0 * i, x1 * i], [y0 * j, y1 * j]);
}
/** Loose stones do not grow into towers: over 6 mm high it is their bed that rises. */
const mounded = ({ high }: ModelSpec, draw: Draw): Draw => { const by = max(0, 1 - 6 / high); return (x, y) => { const [up, ...rest] = draw(x, y); return [by + (1 - by) * up, ...rest] as unknown as Place; }; };
/** Which way it faces along the road: the same on every strip of the road, so by the shape number the user set (see placeInserts). */
const wayOf = ({ seed }: ModelSpec) => (dice(floor(seed / 31), 5, 11) < 0.5 ? -1 : 1);
/** How much smaller a thing is made so that it stays in its room. */
const fits = ({ room: [a, b] }: ModelSpec, half: number) => min(1, min(b, -a) / half);

/** Broken rock: small flats at odd angles, with grit; 0 to 1. */
function rockFace(k: number) {
  const chips = plates(k, 0.95), n = smooth(k + 5), m = smooth(k + 6);
  return (x: number, y: number, fine: number) => {
    const c = chips(x / fine + 0.3 * n(x / 5, y / 5), y / fine + 0.3 * m(x / 5, y / 5));
    return clamp(0.45 + (c.dx * c.me.tx + c.dy * c.me.ty) * 0.9 + (c.me.id - 0.5) * 0.12 + 0.26 * m(x / 1.15, y / 1.15) + 0.3 * n(x / 2.7, y / 2.7), 0, 1);
  };
}
/** Flat faces that close round a middle: each a direction, how far away and how steep. */
interface Face { c: number; s: number; d: number; steep: number }
const facesOf = (n: number, k: number, d: (r: number) => number, steep: (r: number) => number): Face[] => {
  const turn = dice(n, 0, k) * TAU;
  return Array.from({ length: n }, (_, i) => { const a = turn + ((i + 0.7 * (dice(i, 1, k) - 0.5)) * TAU) / n; return { c: cos(a), s: sin(a), d: d(dice(i, 2, k)), steep: steep(dice(i, 3, k)) }; });
};
const nearest = (faces: Face[], x: number, y: number) => { let e = 99; for (const f of faces) e = min(e, f.d - x * f.c - y * f.s); return e; };

// ---- rock ----
const boulder: InsertModel = {
  id: 'boulder', name: 'Boulder', group: 'Rock', long: 24,
  shape: (spec) => {
    const k = spec.seed * 17 + 3, R = (i: number) => dice(i, 9, k), r = 11.5 * spec.size * fits(spec, 11.5 * spec.size), long = 1 + 0.35 * R(0), a = R(1) * PI, c = cos(a), s = sin(a), wide = r / Math.sqrt(long) / 1.02;
    // Steep sides, a ring of shoulders, and a top that leans.
    const sides = facesOf(7, k, (q) => wide * (0.8 + 0.2 * q), (q) => (1.9 + 1.7 * q) / wide), 
      waist = facesOf(6, k + 4, (q) => wide * (0.5 + 0.25 * q), (q) => (1 + 0.5 * q) / wide), shoulders = facesOf(5, k + 1, (q) => wide * (0.2 + 0.3 * q), (q) => (0.4 + 0.45 * q) / wide);
    const lean = R(2) * TAU, lx = (cos(lean) * 0.14) / wide, ly = (sin(lean) * 0.14) / wide, face = rockFace(k + 20), n = smooth(k + 2), crackAt = (R(3) - 0.5) * 0.7 * wide, ct = R(4) * PI;
    const turned = (x: number, y: number): Vec2 => [(x * c + y * s) / long, y * c - x * s];
    return lone(spec, 24, r * 1.2, (x, y) => nearest(sides, ...turned(x, y)), (x, y) => {
      const [p, q] = turned(x, y);
      let up = 0.94 - p * lx - q * ly;
      for (const f of shoulders) up = min(up, 1 + (f.d - p * f.c - q * f.s) * f.steep);
      for (const f of waist) up = min(up, 0.72 + (f.d - p * f.c - q * f.s) * f.steep);
      for (const f of sides) up = min(up, 0.16 + (f.d - p * f.c - q * f.s) * f.steep);
      const own = face(x, y, 3.6), split = abs(p * cos(ct) + q * sin(ct) - crackAt + 1.1 * n(p / 4, q / 4)), crack = ramp(0.75, 0.25, split) * ramp(-0.25, 0.1, n(p / 9 + 4, q / 9));
      const lichen = n(x / 2.2 + 30, y / 2.2) > 0.5 && up > 0.6;
      return [up, 0.1 + 0.7 * own + 0.9 * crack, crack > 0.6 ? shade(S.stone, 0) : lichen ? shade(S.stone, 0.95) : shade(S.stone, 0.2 + 0.5 * own + 0.25 * up)];
    });
  },
};
const rockstep: InsertModel = {
  id: 'rockstep', name: 'Rock step', group: 'Rock', across: true, long: 32,
  shape: (spec) => {
    const k = spec.seed * 23 + 5, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), face = rockFace(k + 20);
    // Blocks side by side, each broken off at a place of its own.
    interface Block { from: number; to: number; front: number; ledge: number; back: number; low: number; top: number; skew: number; tx: number; ty: number }
    const blocks: Block[] = [];
    for (let y = a, i = 0; y < b - 0.1; i++) {
      const R = (q: number) => dice(i, q, k + 3);
      let to = y + (8 + 8 * R(0)) * z;
      if (b - to < 5.5 * z) to = b;
      blocks.push({ from: y, to: min(b, to), front: (-14.5 + 3.5 * R(1)) * z, ledge: (-9.5 + 6 * R(2)) * z, back: (10.5 + 4 * R(3)) * z, low: 0.36 + 0.2 * R(4), top: 0.78 + 0.22 * R(5), skew: (R(8) - 0.5) * 0.9, tx: (R(6) - 0.5) * 0.014, ty: (R(7) - 0.5) * 0.016 });
      y = to;
    }
    const rag = (y: number) => 0.8 * n(y / 5, 3.5) + 0.35 * m(y / 1.8, 7.5), joint = (x: number) => 0.7 * m(x / 5, 1.5) + 0.3 * n(x / 1.7, 5.5);
    const slant = (q: Block, y: number) => (y - (q.from + q.to) / 2) * q.skew;
    const at = (x: number, y: number) => { const v = y + joint(x); let i = 0; while (i < blocks.length - 1 && v > blocks[i].to) i++; return i; };
    return band(spec, 32, (y) => { const q = blocks[at(-13 * z, y)]; return q.front + slant(q, y) * 0.6 + rag(y); }, (y) => { const q = blocks[at(12 * z, y)]; return q.back - slant(q, y) * 0.6 + rag(y + 40); }, (x, y) => {
      const i = at(x, y), q = blocks[i], v = y + joint(x), gap = min(i ? v - q.from : 9, i < blocks.length - 1 ? q.to - v : 9), X = x - rag(y + 80) - slant(q, y) * (x < 0 ? 1 : -0.6), own = face(x, y, 4), mid = (q.from + q.to) / 2;
      // Up over a ledge, along the top, and down where the back broke away in two bites.
      const drop = q.back - 4.5 * z + 1.2 * n(y / 4, x / 9 + 9), up = X < q.ledge ? q.low + (X - q.ledge) * 0.006 : X < drop ? q.top : q.top * 0.58;
      const edge = min(X < q.ledge ? 9 : X - q.ledge, X < drop ? drop - X : 9), rise = ramp(0, 0.9, edge), low = X < drop ? q.low : q.top * 0.58, flat = X > drop || X < q.ledge ? up : low + (up - low) * (0.25 + 0.75 * rise);
      const crack = ramp(0.75, 0.2, gap), split = ramp(0.55, 0.15, abs(n(x / 9 + 20, y / 9))) * ramp(0.05, 0.3, m(x / 12 + 5, y / 12)) * 0.6;
      return [flat + x * q.tx + (y - mid) * q.ty, 0.05 + 0.7 * own + 1.1 * crack + split, crack > 0.5 ? shade(S.soil, 0.1) : shade(S.stone, 0.12 + 0.45 * own + 0.25 * flat + 0.15 * dice(i, 11, k))];
    });
  },
};
const columns: InsertModel = {
  id: 'columns', name: 'Basalt columns', group: 'Rock', across: true, long: 48,
  shape: (spec) => {
    const k = spec.seed * 29 + 7, z = spec.size, wide = 7.2 * z ** 0.7, cells = plates(k, 0.3, true), n = smooth(k + 5), m = smooth(k + 6), half = 17 * z, turn = 0.35 * (dice(1, 1, k) - 0.5), c = cos(turn), s = sin(turn);
    // Six-sided columns broken off at heights of their own, low outside and high in the middle.
    const on = (x: number, y: number) => { const p = (x * c - y * s) / wide, q = (x * s + y * c) / wide; return cells(p, q); };
    const levelOf = (px: number, py: number, id: number) => { const X = (px * c + py * s) * wide, off = abs(X + 3 * (dice(floor(py), 4, k) - 0.5) * z) / half; return off > 1.02 ? 0 : clamp(round((1.12 - 0.85 * off ** 1.5 + 0.34 * (id - 0.5)) * 6) / 6, 0.3, 1); };
    const end = (y: number, sign: number) => { for (let x = half + wide; x > wide / 2; x -= 0.35) { const q = on(x * sign, y).me; if (levelOf(q.x, q.y, q.id) > 0) return x * sign; } return (sign * wide) / 2; };
    return band(spec, 48, (y) => end(y, -1), (y) => end(y, 1), (x, y) => {
      const q = on(x, y), me = q.me, e = q.edge * wide, r = hypot(q.dx, q.dy) * 2, up = levelOf(me.x, me.y, me.id) || 0.3, next = levelOf(q.next.x, q.next.y, q.next.id), grain = 0.5 + 0.5 * m(x / 1.3, y / 1.3);
      // Worn edges, a shallow dish in each top, and a joint between them.
      const joint = ramp(0.5, 0.15, e), worn = 0.35 * ramp(1.2, 0.3, e), dish = 0.35 * max(0, 1 - r * r), broke = me.tx > 0.3 && q.dx * 2 + n(x / 3, y / 3) * 0.5 > 0.35 ? 0.5 : 0;
      return [up + (q.dx * me.tx + q.dy * me.ty) * 0.09, joint * (next > up ? 0.4 : 1.1) + worn + dish + broke + 0.25 * grain, joint > 0.5 ? shade(S.basalt, 0) : n(x / 2.4 + 9, y / 2.4) > 0.5 ? shade(S.stone, 0.2 + 0.3 * grain) : shade(S.basalt, 0.25 + 0.4 * me.id + 0.3 * grain)];
    });
  },
};

// ---- heaps of stones ----
/** One stone of a heap: round, or with flat faces. `top` is its height as a part of the whole, `foot` that of what it lies on. */
interface Stone { x: number; y: number; r: number; c: number; s: number; long: number; top: number; foot: number; id: number; faces: Face[] | null; lx: number; ly: number }
const stoneOf = (x: number, y: number, r: number, foot: number, top: number, k: number, sharp: boolean, long = 1.4, way?: number): Stone => {
  const R = (i: number) => dice(i, 17, k), a = way === undefined ? R(0) * PI : way + (R(0) - 0.5) * 0.8, lean = R(1) * TAU, by = 0.16 * (top - foot);
  return { x, y, r, c: cos(a), s: sin(a), long: 1 + (long - 1) * R(2), foot, top, id: R(3), faces: sharp ? facesOf(5 + floor(R(4) * 3), k + 5, (q) => 0.72 + 0.28 * q, (q) => 1.8 + 2.4 * q) : null, lx: cos(lean) * by, ly: sin(lean) * by };
};
/** How high a stone is at a place as a part of the whole, -1 beside it. */
const stoneAt = (q: Stone, x: number, y: number) => {
  const dx = x - q.x, dy = y - q.y, a = (dx * q.c + dy * q.s) / q.long / q.r, b = (dy * q.c - dx * q.s) / q.r, d = a * a + b * b;
  if (d >= 1.6) return -1;
  if (!q.faces) return d < 1 ? q.foot + (q.top - q.foot) * (1 - d) ** 0.55 : -1;
  let up = q.top - (a + 0.5) * q.lx - (b + 0.5) * q.ly;
  for (const f of q.faces) { const e = f.d - a * f.c - b * f.s; if (e < 0) return -1; up = min(up, q.foot + 0.1 * (q.top - q.foot) + (q.top - q.foot) * e * f.steep); }
  return up;
};
interface Found { up: number; id: number; r: number }
/** The highest stone of a heap at a place, looked up in squares; `up` is -1 beside them all. */
function heap(list: Stone[]): (x: number, y: number) => Found {
  const size = 4, kept = new Map<number, Stone[]>(), key = (i: number, j: number) => i * 4096 + j, out: Found = { up: -1, id: 0, r: 0 }, none: Stone[] = [];
  for (const q of list) {
    const r = q.r * q.long * 1.1;
    for (let i = floor((q.x - r) / size); i <= floor((q.x + r) / size); i++) for (let j = floor((q.y - r) / size); j <= floor((q.y + r) / size); j++) { const at = kept.get(key(i, j)); if (at) at.push(q); else kept.set(key(i, j), [q]); }
  }
  return (x, y) => {
    out.up = -1;
    for (const q of kept.get(key(floor(x / size), floor(y / size))) ?? none) { const h = stoneAt(q, x, y); if (h > out.up) { out.up = h; out.id = q.id; out.r = q.r; } }
    return out;
  };
}
/** Throws places for stones of the sizes asked for, large ones first, none on another; `free` says whether one of that size may lie there. */
function thrown(k: number, sizes: number[], [x0, x1]: Vec2, [y0, y1]: Vec2, free: (x: number, y: number, r: number) => boolean, close = 0.95): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = [];
  sizes.forEach((r, i) => {
    for (let t = 0; t < 30; t++) {
      const x = x0 + (x1 - x0) * dice(i, t, k), y = y0 + (y1 - y0) * dice(i, t, k + 1);
      if (free(x, y, r) && out.every((q) => hypot(q.x - x, q.y - y) > (q.r + r) * close)) { out.push({ x, y, r }); break; }
    }
  });
  return out;
}
/** A round patch with a ragged edge: how far a place is inside it, mm. */
function patchOf(rx: number, ry: number, k: number, ragged = 0.14) {
  const n = smooth(k + 41);
  return (x: number, y: number) => { const d = hypot(x / rx, y / ry), c = d ? x / rx / d : 1, s = d ? y / ry / d : 0; return (1 - ragged * 0.6 + ragged * (n(c * 1.4 + 3, s * 1.4) + 0.4 * n(c * 4 + 9, s * 4)) - d) * min(rx, ry); };
}
/** Along and across the road: a thing keeps its length, and gets narrower where there is less room. */
const spread = (spec: ModelSpec, rx: number, ry: number): Vec2 => [rx * spec.size, ry * spec.size * fits(spec, ry * spec.size)];

const slab: InsertModel = {
  id: 'slab', name: 'Leaning slab', group: 'Rock', long: 38,
  shape: (spec) => {
    const k = spec.seed * 31 + 11, [rx, ry] = spread(spec, 19, 15), n = smooth(k), m = smooth(k + 1), face = rockFace(k + 20), way = dice(1, 1, k) < 0.5 ? -1 : 1, sides = facesOf(7, k + 2, (q) => 0.74 + 0.26 * q, (q) => q), leaf = max(2.6 * spec.size, 0.45 * spec.high), skew = (dice(2, 1, k) - 0.5) * 0.5;
    // Polygon in its own measure, so that it fits its room; the broken end is a straight cut across.
    const end = (x: number, y: number) => 0.72 * rx - x * way + skew * y + 0.9 * n(y / 5, 0.5) + 0.35 * m(y / 1.7, 0.5);
    const inside = (x: number, y: number) => min(nearest(sides, x / rx, y / ry) * min(rx, ry) + 0.7 * n(x / 5, y / 5) + 0.3 * m(x / 1.8, y / 1.8), end(x, y));
    return lone(spec, 38, rx * 1.3, inside, (x, y) => {
      const e = end(x, y), own = face(x, y, 4.5), climb = clamp(0.5 + (0.5 * x * way) / (0.72 * rx), 0, 1), layer = e < leaf + 0.9 * n(y / 3, 5.5) ? 0.62 : e < leaf * 2 + 1.4 * n(y / 4, 7.5) ? 0.4 : e < leaf * 3.4 + 2.6 * n(y / 6, 9.5) ? 0.2 : 0;
      const crack = ramp(0.6, 0.15, abs(x * 0.35 + y - 0.2 * ry + 1.6 * n(x / 7, 3.5) + 0.4 * m(x / 1.8, 3.5)));
      return [(0.22 + 0.78 * climb) * (1 - layer), 0.06 + 0.5 * own + 1.1 * crack, crack > 0.6 ? shade(S.slate, 0) : shade(S.slate, 0.25 + 0.4 * own + 0.25 * climb - (layer ? 0.15 : 0))];
    });
  },
};
const ledge: InsertModel = {
  id: 'ledge', name: 'Layered ledge', group: 'Rock', across: true, long: 42,
  shape: (spec) => {
    const k = spec.seed * 37 + 13, z = spec.size, n = smooth(k), m = smooth(k + 1), count = clamp(round(spec.high / 0.85), 3, 7), step = (15 * z) / count, grain = smooth(k + 9), way = wayOf(spec);
    // Each layer broke back a little further than the one under it, in blocks along its joints.
    const joints = Array.from({ length: count }, (_, i) => ({ wide: (9 + 7 * dice(i, 1, k)) * z, off: 20 * dice(i, 2, k), soft: dice(i, 3, k) < 0.35, tone: dice(i, 4, k) }));
    const seam = (i: number, x: number, y: number) => { const q = joints[i]; return (y + q.off + 1.6 * n(x / 7, i * 5 + 0.5) + 0.5 * m(x / 2.2, i * 5 + 0.5) + (q.tone - 0.5) * 0.7 * x) / q.wide; };
    const brink = (i: number, y: number) => { const q = joints[i], j = floor(seam(i, -20 * z + i * step, y)); return -20 * z + i * step + (dice(i, j + 50, k + 7) - 0.5) * step * 1.6 + 1.5 * n(y / 6, i * 3 + 0.5) + 0.7 * m(y / 2, i * 3 + 0.5) + (q.soft ? 0.8 : 0); };
    const front = (y: number) => min(...joints.map((_, i) => brink(i, y)));
    const back = (y: number) => 19 * z + 1.2 * n(y / 6, 40.5) + 0.4 * m(y / 1.8, 40.5);
    const flip = (f: (y: number) => number) => (y: number) => -f(y);
    return band(spec, 42, way > 0 ? front : flip(back), way > 0 ? back : flip(front), (X, y) => {
      const x = X * way;
      let i = 0, near = 9;
      for (let q = 0; q < count; q++) { const d = x - brink(q, y); if (d > 0) i = q; near = min(near, abs(d)); }
      // Behind, the top layer dips back into the ground, with the next one showing where it broke away.
      const dip = 1 - 0.72 * ramp(-3 * z, 21 * z, x), torn = i === count - 1 && x > 6 * z + 3 * n(y / 7, 60.5) ? 0.7 / count : 0, q = joints[i], j = seam(i, x, y), joint = ramp(0.55, 0.15, abs(j - round(j)) * q.wide) * (i < count - 1 ? 1 : ramp(9 * z, 0, x + 7 * n(round(j) * 3.7 + 0.5, 70.5)));
      const rough = 0.5 + 0.35 * grain(x / 2.2, y / 2.2) + 0.25 * m(x / 1, y / 1);
      return [((i + 1) / count - torn) * dip, 0.05 + 0.45 * rough + 0.9 * joint, shade(S.sandstone, 0.12 + 0.5 * q.tone + 0.3 * rough - (near < 0.4 ? 0.12 : 0))];
    });
  },
};
const rockgarden: InsertModel = {
  id: 'rockgarden', name: 'Rock garden', group: 'Rock', long: 42,
  shape: (spec) => {
    const k = spec.seed * 41 + 17, [rx, ry] = spread(spec, 21, 17), z = min(rx / 21, ry / 13, spec.size), inside = patchOf(rx, ry, k), face = rockFace(k + 20), n = smooth(k + 3), R = (i: number) => dice(i, 3, k);
    const sizes = [7.6, 5.8, 5.2, 4.4, 3.8, 3.4, 3, 2.6, 2.6, 2.3, 2.1].map((r, i) => r * z * (0.9 + 0.25 * R(i))).concat(Array(46).fill(1.15));
    const list = thrown(k, sizes, [-rx, rx], [-ry, ry], (x, y, r) => inside(x, y) > r * 0.75, 0.88).map(({ x, y, r }, i) => { const e = 1 - hypot(x / rx, y / ry); return r < 1.3 ? stoneOf(x, y, r, 0.12, 0.34, k + i * 9, true) : stoneOf(x, y, r, 0.12, clamp(0.36 + (0.6 * r) / (7.6 * z) + 0.1 * e, 0.4, 1), k + i * 9, R(i + 30) < 0.85); });
    const find = heap(list);
    return lone(spec, 42, rx * 1.2, inside, mounded(spec, (x, y) => {
      const q = find(x + 0.3 * n(x / 2, y / 2), y), own = face(x, y, 3.2);
      return q.up < 0 ? [0.2, 0.3 * own, shade(S.soil, 0.2 + 0.6 * own)] : [q.up, q.r < 1.3 ? 0.1 : 0.05 + 0.6 * own, shade(S.stone, 0.05 + 0.5 * q.id + 0.4 * own)];
    }));
  },
};
const bedrock: InsertModel = {
  id: 'bedrock', name: 'Cracked bedrock', group: 'Rock', across: true, long: 50,
  shape: (spec) => {
    const k = spec.seed * 43 + 19, z = spec.size, size = 12.5 * z ** 0.8, cells = plates(k, 0.85), n = smooth(k + 5), m = smooth(k + 6), face = rockFace(k + 20), half = 24.5 * z;
    const line = (s: number) => (y: number) => s * (half - 2.2 + 2.2 * n(y / 9, s * 9.5) + 0.9 * m(y / 2.6, s * 9.5));
    return band(spec, 50, line(-1), line(1), (x, y) => {
      const X = x + 0.9 * n(x / 6, y / 6) + 0.35 * m(x / 1.8, y / 1.8), Y = y + 0.9 * n(x / 6 + 30, y / 6) + 0.35 * m(x / 1.8 + 30, y / 1.8), q = cells(X / (size * 1.25), Y / size), e = q.edge * size, id = q.me.id, dx = q.dx * size, dy = q.dy * size;
      // The plates sank, tilted and rose apart; those at both ends lie lowest.
      const env = 1 - 0.55 * ramp(0.35, 1, abs(q.me.x * size * 1.25) / half), level = env * (0.62 + 0.38 * id) + (dx * q.me.tx + dy * q.me.ty) * 0.03, wide = 0.25 + 0.4 * ((id + q.next.id) % 1), crack = ramp(wide + 0.35, wide, e), own = face(x, y, 4.2);
      const flake = ramp(0, 0.4, dx * (id - 0.5) + dy * (0.6 - id) + 1.4 * n(x / 5, y / 5) - 0.8) * (id > 0.35 ? 0.45 : 0);
      if (crack > 0.75) return [0.18, 0.2 * own, n(x / 4 + 60, y / 4) > 0.1 ? shade(S.moss, 0.2 + 0.6 * own) : shade(S.soil, 0.2)];
      return [mix(level, 0.18, crack), 0.05 + 0.6 * own + flake, shade(S.stone, 0.05 + 0.4 * id + 0.45 * own - 0.1 * flake)];
    });
  },
};
const scree: InsertModel = {
  id: 'scree', name: 'Fallen scree', group: 'Rock', long: 44,
  shape: (spec) => {
    const k = spec.seed * 47 + 23, [rx, ry] = spread(spec, 22, 17), n = smooth(k + 3), m = smooth(k + 4), face = rockFace(k + 20), way = dice(1, 2, k) < 0.5 ? -1 : 1, top = 0.8 * ry * way;
    // A fan from a high point at one side: small stuff stays above, the large blocks rolled to its foot.
    const out = (x: number, y: number) => hypot(x / rx, (y - top) / (1.75 * ry)), inside = (x: number, y: number) => min((0.95 + 0.07 * n(x / 9, y / 9) + 0.04 * m(x / 2.2, y / 2.2) - out(x, y)) * ry * 1.4, ry * 0.97 - y * way);
    const slope = (x: number, y: number) => 0.14 + 0.56 * max(0, 1 - out(x, y)) ** 0.8, list: Stone[] = [];
    const sizes = [5, 4.4, 4, 3.6, 3.4, 3.2, 3, 2.8, 2.6, 2.4, 2.3, 2.2, 2.1, 2, 2, 1.9, 1.8, 1.8].map((r) => r * min(spec.size, ry / 11)).concat(Array(70).fill(1.45), Array(110).fill(1));
    thrown(k, sizes, [-rx, rx], [-ry, ry], (x, y, r) => inside(x, y) > r * 0.6 && (r < 1.5 || abs(out(x, y) - clamp(0.32 + 0.12 * r, 0.3, 0.9)) < 0.22), 0.8).forEach(({ x, y, r }, i) => { const h = slope(x, y); list.push(stoneOf(x, y, r, h, min(1, h + 0.1 + r * 0.085), k + i * 7, true, 1.6)); });
    const find = heap(list);
    return lone(spec, 44, hypot(rx, ry) * 1.2, inside, (x, y) => { const q = find(x, y), own = face(x, y, 2.6); return q.up < 0 ? [slope(x, y), 0.15 + 0.35 * own, shade(S.stone, 0.05 + 0.25 * own)] : [q.up, 0.35 * own * min(1, q.r / 2), shade(S.stone, 0.15 + 0.5 * q.id + 0.3 * own)]; }, 96);
  },
};
const lava: InsertModel = {
  id: 'lava', name: 'Lava ropes', group: 'Rock', across: true, long: 44,
  shape: (spec) => {
    const k = spec.seed * 53 + 29, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), half = 21.5 * z, wide = 15 * z;
    // Tongues that ran down the road side by side; the skin of each was pushed up into ropes that bow the way it ran.
    const tongues = Array.from({ length: Math.ceil((b - a) / wide) + 2 }, (_, i) => ({ y: a + (i - 0.4 + 0.5 * dice(i, 1, k)) * wide, r: wide * (0.62 + 0.18 * dice(i, 2, k)), end: half * (0.72 + 0.28 * dice(i, 3, k)), top: 0.72 + 0.28 * dice(i, 4, k), at: dice(i, 5, k) * 9 }));
    const bend = (at: number, x: number) => 3.4 * z * n(x / (13 * z), at);
    const lift = (q: (typeof tongues)[number], x: number, y: number) => { const v = (y - q.y - bend(q.at, x)) / q.r, nose = q.end * Math.sqrt(max(0, 1 - 0.55 * v * v)); return abs(v) >= 1 || x > nose ? 0 : q.top * (1 - v * v * v * v) ** 0.5 * min(1, 0.25 + ((nose - x) / (7 * z)) ** 0.6); };
    const best = (x: number, y: number) => { let up = 0, me = tongues[0]; for (const q of tongues) { const h = lift(q, x, y); if (h > up) { up = h; me = q; } } return { up, me }; };
    const front = (y: number) => { let e = 4; for (const q of tongues) { const v = (y - q.y - bend(q.at, q.end * 0.8)) / q.r; if (abs(v) < 1) e = max(e, q.end * Math.sqrt(1 - 0.55 * v * v)); } return e + 0.4 * m(y / 2, 3.5); };
    return band(spec, 44, (y) => -half + 1.5 * n(y / 7, 8.5), front, (x, y) => {
      const { up, me } = best(x, y), v = (y - me.y - bend(me.at, x)) / me.r, tail = 0.35 + 0.65 * ramp(-half, -half + 13 * z, x), p = (x + me.r * 0.7 * v * v * (0.8 + 0.6 * n(me.at, 2.5)) + 3.6 * n(x / 11 + me.at, y / 9) + 1.1 * m(x / 4 + me.at, y / 5)) / ((2.7 + 1.1 * n(me.at, 9.5)) * z ** 0.5), t = p - floor(p), rope = (1 - (2 * t - 1) ** 2) ** 0.5, twist = 0.5 + 0.5 * sin(TAU * (y / 2.6 + p * 0.5));
      const strong = ramp(0, 0.35, 0.95 - abs(v)) * clamp(0.7 + 1.5 * n(x / 13 + 20, y / 11), 0, 1), crust = 0.5 + 0.4 * m(x / 1.4, y / 1.4);
      return [max(0.15, up * tail), (1 - rope) * strong + 0.18 * twist * rope * strong + 0.2 * crust, shade(S.basalt, 0.05 + 0.5 * rope * strong + 0.3 * crust)];
    });
  },
};
const ammonite: InsertModel = {
  id: 'ammonite', name: 'Fossil shell', group: 'Rock', long: 32,
  shape: (spec) => {
    const k = spec.seed * 59 + 31, [rx, ry] = spread(spec, 16, 14), r = min(rx, ry) * 0.76, n = smooth(k), m = smooth(k + 1), face = rockFace(k + 20), sides = facesOf(8, k + 2, (q) => 0.88 + 0.12 * q, (q) => q), turn = dice(1, 1, k) * TAU, hand = dice(2, 1, k) < 0.5 ? -1 : 1, grow = Math.log(2.05);
    const inside = (x: number, y: number) => nearest(sides, x / rx, y / ry) * min(rx, ry) + 0.5 * n(x / 4, y / 4) + 0.25 * m(x / 1.6, y / 1.6);
    return lone(spec, 32, rx * 1.4, inside, (x, y) => {
      const d = hypot(x, y), a = ((Math.atan2(y * hand, x) + turn + TAU * 2) % TAU) / TAU, own = face(x, y, 3.4), e = inside(x, y);
      // The coil: each turn twice as wide as the one before, half round, with ribs over its back.
      const q = Math.log(max(d, 0.4) / r) / grow + 1 - a, w = q - floor(q), out = floor(q) + a, on = d < r * 2.05 ** (a - 1) && d > 0.6, back = Math.sqrt(max(0, 1 - (2 * w - 1.05) ** 2 * 0.95));
      if (!on) return [0.42 - 0.06 * ramp(3, 0.3, e), 0.1 + 0.6 * own, shade(S.sandstone, 0.15 + 0.55 * own)];
      const rib = 0.5 + 0.5 * cos(TAU * (a * 17 + 0.28 * w * w + 0.5 * floor(q)) * 1), size = clamp(1 + 0.16 * (out - 1), 0.62, 1), strong = min(1, d / 3.5);
      return [0.42 + 0.58 * size * back, 0.75 * (1 - rib) * back * strong + 0.12 * own + 0.5 * ramp(0.12, 0, min(w, 1 - w)), shade(S.ochre, 0.05 + 0.55 * rib * back + 0.25 * back)];
    });
  },
};
const dinotrack: InsertModel = {
  id: 'dinotrack', name: 'Dinosaur tracks', group: 'Rock', long: 50,
  shape: (spec) => {
    const k = spec.seed * 61 + 37, [rx, ry] = spread(spec, 25, 17), z = min(rx / 25, ry / 13, spec.size), n = smooth(k), m = smooth(k + 1), sides = facesOf(8, k + 2, (q) => 0.86 + 0.14 * q, (q) => q), wave = 3.4;
    const inside = (x: number, y: number) => nearest(sides, x / rx, y / ry) * min(rx, ry) + 0.7 * n(x / 4.5, y / 4.5) + 0.3 * m(x / 1.7, y / 1.7);
    // Two steps of a beast on three toes, along the road and a little to either side.
    const prints = [-1, 1].map((q) => ({ x: q * 10.5 * z, y: q * 3.6 * z * (dice(1, 1, k) < 0.5 ? -1 : 1), a: (dice(q + 3, 2, k) - 0.5) * 0.5 }));
    const pad = (x: number, y: number, ax: number, ay: number, bx: number, by: number, r: number, thin: number) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return r * (1 - thin * t) * (1 + 0.14 * cos(t * 3 * TAU)) - hypot(x - ax - dx * t, y - ay - dy * t); };
    const print = (X: number, Y: number) => {
      let deep = -9;
      for (const q of prints) {
        const dx = (X - q.x) / z, dy = (Y - q.y) / z, x = dx * cos(q.a) + dy * sin(q.a), y = dy * cos(q.a) - dx * sin(q.a);
        if (hypot(x, y) > 14) continue;
        deep = max(deep, pad(x, y, -4.2, 0, -2.6, 0, 2.5, 0), pad(x, y, -1.5, 0, 8.4, 0, 1.9, 0.72), pad(x, y, -2, 1.2, 4.8, 5.4, 1.8, 0.7), pad(x, y, -2, -1.2, 4.8, -5.4, 1.8, 0.7));
      }
      return deep * z;
    };
    return lone(spec, 50, rx * 1.3, inside, (x, y) => {
      const d = print(x, y), e = inside(x, y), sand = 0.5 + 0.3 * n(x / 1.8, y / 1.8) + 0.25 * m(x / 0.95, y / 0.95), into = min(0.5, 1.7 / spec.high), p = (x + 1.6 * n(x / 16, y / 11) + y * 0.12) / wave, ripple = 0.5 + 0.5 * cos(TAU * p + 0.6 * sin(TAU * p));
      const leaf = e < 1.6 + 0.8 * n(x / 3, y / 3) ? 0.42 : e < 3.4 + 1.6 * n(x / 5 + 9, y / 5) ? 0.2 : 0;
      if (d > -0.05) return [0.9 - into * ramp(0, 1.1, d), 0.25 * sand, shade(S.sandstone, 0.08 + 0.2 * sand)];
      // The mud it stood in was pressed up around its foot.
      const rim = ramp(-2.6, -0.5, d);
      return [0.88 + 0.12 * rim - leaf, (1 - rim) * 0.62 * (1 - ripple) + 0.2 * sand, shade(S.sandstone, 0.3 + 0.25 * ripple * (1 - rim) + 0.25 * sand + 0.15 * rim - (leaf ? 0.15 : 0))];
    }, 96);
  },
};

// ---- river ----
/** A worn stone, with a pale vein through some. */
const washed = (id: number, x: number, y: number, tint: number) => { const vein = id > 0.62 && abs(((x * cos(id * 40) + y * sin(id * 40)) / 5 + id * 7) % 1) < 0.13; return vein ? shade(S.stone, 0.99) : id < 0.25 ? shade(S.sandstone, 0.2 + 0.3 * tint) : id < 0.45 ? shade(S.slate, 0.35 + 0.4 * tint) : shade(S.stone, 0.05 + 0.7 * ((id * 5) % 1) + 0.15 * tint); };
const riverstones: InsertModel = {
  id: 'riverstones', name: 'River stones', group: 'River', long: 36,
  shape: (spec) => {
    const k = spec.seed * 67 + 41, [rx, ry] = spread(spec, 18, 15), z = min(rx / 18, ry / 12, spec.size), inside = patchOf(rx, ry, k, 0.16), n = smooth(k + 3), R = (i: number) => dice(i, 5, k);
    const sizes = [5.9, 5, 4.6, 4.3, 4, 3.8, 3.4, 3.2, 3, 2.7, 2.5, 2.3, 2.1, 2].map((r, i) => r * z * (0.9 + 0.2 * R(i))).concat(Array(60).fill(1.1));
    const find = heap(thrown(k, sizes, [-rx, rx], [-ry, ry], (x, y, r) => inside(x, y) > r * 1.02, 0.9).map(({ x, y, r }, i) => (r < 1.2 ? stoneOf(x, y, r, 0.14, 0.32, k + i * 9, false) : stoneOf(x, y, r, 0.1, clamp(0.4 + (0.62 * r) / (5.9 * z), 0.45, 1), k + i * 9, false, 1.35))));
    return lone(spec, 36, rx * 1.2, inside, mounded(spec, (x, y) => { const q = find(x, y), g = 0.5 + 0.5 * n(x / 1.2, y / 1.2); return q.up < 0 ? [0.2, 0.3 * g, shade(S.wet, 0.3 + 0.6 * g)] : [q.up, 0.14 * g, washed(q.id, x, y, g)]; }));
  },
};
const stepping: InsertModel = {
  id: 'stepping', name: 'Stepping stones', group: 'River', across: true, long: 32,
  shape: (spec) => {
    const k = spec.seed * 71 + 43, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), flow = ripples(k + 5, 3.2, 0.6, 0.3), half = 15.5 * z, R = (i: number) => dice(i, 7, k);
    // Flat stones in a row across the road, in a shallow run of water with a gravel edge on both sides.
    const count = max(2, round((b - a) / (13.5 * z))), each = (b - a) / count, flats = Array.from({ length: count }, (_, i) => ({ x: (R(i) - 0.5) * 7 * z, y: a + (i + 0.5) * each, r: min(each * 0.47, 8 * z) * (0.9 + 0.12 * R(i + 9)), up: 0.88 + 0.12 * R(i + 20), id: R(i + 30), lean: R(i + 40) * TAU, worn: patchOf(1, 1, k + i * 5, 0.09) }));
    const edge = (s: number) => (y: number) => s * (half - 1 + 1.1 * n(y / 6, s * 5.5) + 0.4 * m(y / 2, s * 5.5)), shore = (x: number, y: number) => half - 4.6 * z + 1.6 * n(x > 0 ? 30.5 : 40.5, y / 7) - abs(x);
    const find = heap(thrown(k + 2, Array(70).fill(0).map((_, i) => (i < 14 ? 2.1 : 1.2)), [-half, half], [a, b], (x, y, r) => { const d = shore(x, y); return d < 1.2 && d > -4.2 * z && flats.every((q) => hypot(q.x - x, q.y - y) > q.r + r * 0.4); }, 0.85).map(({ x, y, r }, i) => stoneOf(x, y, r, 0.16, r > 2 ? 0.5 : 0.36, k + i * 9, false, 1.4)));
    const bed = min(0.45, 1.05 / min(6, spec.high));
    return band(spec, 32, edge(-1), edge(1), mounded(spec, (x, y) => {
      const g = 0.5 + 0.5 * m(x / 1.3, y / 1.3);
      for (const q of flats) {
        const dx = (x - q.x) / q.r, dy = (y - q.y) / q.r, e = q.worn(dx, dy) * q.r;
        if (e > 0) return [min(q.up - 0.05 * (dx * cos(q.lean) + dy * sin(q.lean)), bed + e * 0.42), 0.12 * g + 0.3 * ramp(0.1, 0.4, n(x / 4 + q.id * 30, y / 4)), e < 0.8 ? shade(S.wetstone, 0.5 * g) : shade(S.stone, 0.2 + 0.4 * q.id + 0.3 * g)];
        // The water stands in a ring round each.
        if (e > -1.6) return [bed, 0.32 * ramp(-1.6, -0.6, e), shade(S.shallow, 0.8)];
      }
      const p = find(x, y);
      if (p.up > 0) return [p.up, 0.12 * g, washed(p.id, x, y, g)];
      if (shore(x, y) < 0) return [bed * 1.05, 0.3 * g, shade(S.wet, 0.2 + 0.5 * g)];
      const t = flow(y * 0.8, x * 0.8);
      return [bed, 0.42 * (0.5 - 0.5 * cos(TAU * t)), shade(S.pond, 0.25 + 0.45 * (0.5 + 0.5 * cos(TAU * t)))];
    }));
  },
};
const gravelbar: InsertModel = {
  id: 'gravelbar', name: 'Gravel bar', group: 'River', across: true, long: 48,
  shape: (spec) => {
    const k = spec.seed * 73 + 47, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), half = 23.5 * z, way = wayOf(spec), crest = -0.25;
    const env = (x: number, y: number) => { const q = (x * way) / half + 0.14 * n(y / 14, 2.5), t = q < crest ? (q + 1) / (1 + crest) : (1 - q) / (1 - crest); return 0.16 + 0.6 * ramp(-0.05, 1.05, t); };
    // The coarse stones lie at the head of the bar and all lean the way the water went; behind it is finer.
    const list: Stone[] = [], area = ((b - a) * half * 2) / 1900;
    const sizes = [...Array(round(34 * area)).fill(0).map((_, i) => (2 + 1.5 * dice(i, 2, k)) * z ** 0.5), ...Array(round(130 * area)).fill(1.45), ...Array(round(190 * area)).fill(1.05)];
    thrown(k + 3, sizes, [-half, half], [a, b], (x, _, r) => half - abs(x) > r * 0.6 && (r < 1.9 || x * way < half * (0.35 - 0.12 * r + 0.3)), 0.8).forEach(({ x, y, r }, i) => { const h = env(x, y); list.push(stoneOf(x, y, r, h - 0.05, min(1, h + 0.05 + 0.075 * r), k + i * 9, false, 1.7, PI / 2)); });
    const find = heap(list), line = (s: number) => (y: number) => s * (half - 1.2 + 1.3 * n(y / 6, s * 6.5) + 0.5 * m(y / 1.9, s * 6.5));
    return band(spec, 48, line(-1), line(1), (x, y) => { const q = find(x, y), g = 0.5 + 0.5 * m(x / 1.2, y / 1.2); return q.up < 0 ? [env(x, y) - 0.03, 0.4 * g, shade(S.sand, 0.05 + 0.4 * g)] : [q.up, 0.1 * g, washed(q.id, x, y, g)]; });
  },
};

// ---- winter ----
const iceplates: InsertModel = {
  id: 'iceplates', name: 'Broken ice', group: 'Winter', across: true, long: 38,
  shape: (spec) => {
    const k = spec.seed * 79 + 53, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), half = 18.5 * z;
    // Plates that were pushed over each other: each a flat piece that leans, the high edge towards the middle of the ridge.
    interface Floe { x: number; y: number; faces: Face[]; r: number; top: number; gx: number; gy: number; id: number }
    const floes: Floe[] = [], rows = max(2, round((b - a) / (9.5 * z)));
    for (let i = -1; i <= rows; i++) for (const side of [-1, 1, 0]) {
      const R = (q: number) => dice(i * 3 + side + 40, q, k), r = (side ? 8 : 6.4) * z * (0.85 + 0.3 * R(1)), lean = (side ? 0.048 : 0.03) / z;
      floes.push({ x: (side * (9 + 2.5 * R(2)) + 2 * (R(3) - 0.5)) * z, y: a + ((i + 0.5 + 0.6 * (R(4) - 0.5) + (side ? 0 : 0.5)) * (b - a)) / rows, r, faces: facesOf(4 + floor(R(5) * 2), k + i * 11 + side * 3 + 50, (q) => r * (0.72 + 0.28 * q), (q) => q), top: side ? 0.5 + 0.16 * R(6) : 0.72 + 0.2 * R(6), gx: -side * lean + (R(7) - 0.5) * 0.03, gy: ((R(8) - 0.5) * 0.045) / z, id: R(9) });
    }
    const line = (s: number) => (y: number) => s * (half - 1.6 + 1.6 * n(y / 6, s * 4.5) + 0.5 * m(y / 1.8, s * 4.5));
    return band(spec, 38, line(-1), line(1), (x, y) => {
      let up = -1, edge = 0, id = 0;
      for (const q of floes) { const dx = x - q.x, dy = y - q.y; if (abs(dx) > q.r * 1.5 || abs(dy) > q.r * 1.5) continue; const e = nearest(q.faces, dx, dy); if (e < 0) continue; const h = q.top + dx * q.gx + dy * q.gy; if (h > up) { up = h; edge = e; id = q.id; } }
      const g = 0.5 + 0.5 * m(x / 1.4, y / 1.4);
      if (up < 0) return [0.2 + 0.08 * n(x / 5, y / 5), 0.25 * g, shade(S.snow, 0.35 + 0.4 * g)];
      const rim = ramp(0.9, 0.2, edge), dust = n(x / 6 + id * 30, y / 5) > 0.22;
      if (dust && edge > 0.7) return [up, 0.05 + 0.2 * g, shade(S.snow, 0.4 + 0.4 * g)];
      return [up, 0.22 + 0.3 * rim + 0.12 * g, rim > 0.5 ? shade(S.snow, 0.35) : shade(S.ice, 0.15 + 0.6 * id + 0.2 * g)];
    });
  },
};
const snowbank: InsertModel = {
  id: 'snowbank', name: 'Snow bank', group: 'Winter', across: true, long: 42,
  shape: (spec) => {
    const k = spec.seed * 83 + 59, z = spec.size, n = smooth(k), m = smooth(k + 1), half = 20.5 * z, way = wayOf(spec), blocks = plates(k + 5, 0.9), wind = ripples(k + 7, 5.5, 0.7, 0.4), size = 6.4 * z ** 0.6;
    // Ploughed up: lumps and blocks on the side of the plough, and a long smooth drift behind.
    const line = (s: number) => (y: number) => s * (half - 1.8 + (s === way ? 1.6 : 0.8) * n(y / 7, s * 5.5) + (s === way ? 0.8 : 0.2) * m(y / 2.4, s * 5.5));
    return band(spec, 42, line(-1), line(1), (X, y) => {
      const x = X * way, crest = (3 + 3.4 * n(y / 12, 1.5)) * z, g = 0.5 + 0.5 * m(X / 1.6, y / 1.6), soft = 0.5 + 0.5 * n(X / 4.5, y / 4.5), q = blocks((X + 2 * n(X / 6, y / 6)) / size, (y + 2 * n(y / 6, X / 6)) / size), e = q.edge * size, rugged = ramp(crest - 6 * z, crest + 0.5 * z, x);
      const env = x < crest ? ramp(-half - 2, crest + 5 * z, x) * 0.98 + 0.05 : 0.2 + 0.75 * ramp(half + 1, crest - 3 * z, x), up = env * (0.88 + 0.12 * n(y / 10, 6.5)), crease = (q.me.id + q.next.id) % 1 > 0.35 ? ramp(1.5, 0.1, e) : 0.2 * ramp(1.5, 0.1, e), lump = (q.me.id - 0.45) * 0.45 + (q.dx * q.me.tx + q.dy * q.me.ty) * 0.6 + 0.16 * n(X / 3, y / 3) - 0.22 * crease;
      const t = wind(X, y), drift = (t < 0.8 ? 1 - (t / 0.8) ** 1.6 : (t - 0.8) / 0.2) * clearWave;
      return [clamp(up + lump * rugged * (0.35 + 0.65 * env), 0.1, 1), mix(0.55 * drift + 0.12 * soft, 0.25 * crease + 0.35 * g, rugged), shade(S.snow, 0.35 + 0.3 * (1 - rugged) + 0.2 * g + 0.2 * rugged * q.me.id - 0.2 * rugged * crease)];
    });
  },
};
/** Ruts along the road that weave through each other: how deep a place lies in one, 0 to 1, how much is pushed up beside it, and where it is on the tyre. */
const rutsOf = (k: number, a: number, b: number, count: number, bow: number) => {
  const n = smooth(k + 71), way = Array.from({ length: count }, (_, i) => ({ y: a + ((b - a) * (i + 0.35 + 0.3 * dice(i, 1, k))) / count, lean: (dice(i, 2, k) - 0.5) * bow }));
  return (x: number, y: number, ragged: number) => {
    let deep = 0, edge = 0, t = 0;
    for (const [i, q] of way.entries()) { const d = y - q.y - q.lean * x - 2.2 * n(x / 19, i * 5 + 0.5), v = abs(d) + ragged, h = ramp(6.5, 4.5, v); if (h > deep) { deep = h; t = d; } edge = max(edge, Math.exp(-(((v - 7.4) / 1.9) ** 2))); }
    return [deep, edge * (1 - deep), t] as const;
  };
};
const frozenruts: InsertModel = {
  id: 'frozenruts', name: 'Frozen ruts', group: 'Winter', across: true, long: 50,
  shape: (spec) => {
    const k = spec.seed * 89 + 61, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), half = 24.5 * z, clods = plates(k + 5, 0.95), ruts = rutsOf(k, a, b, max(2, round((b - a) / 14)), 0.42), deepest = min(0.62, 2.6 / spec.high);
    const line = (s: number) => (y: number) => s * (half - 1.4 + 1.4 * n(y / 6, s * 3.5) + 0.4 * m(y / 2, s * 3.5));
    return band(spec, 50, line(-1), line(1), (x, y) => {
      const [deep, edge, t] = ruts(x, y, 0.5 * n(x / 3, y / 3) + 0.25 * m(x / 1.4, y / 1.4)), g = 0.5 + 0.5 * m(x / 1.3, y / 1.3), end = 1 - 0.5 * ramp(half * 0.5, half, abs(x)), ice = ramp(-0.05, 0.12, n(x / 11 + 50, y / 9)), c = clods(x / 2.7, y / 2.7), rime = n(x / 5 + 70, y / 5) > 0.12;
      if (deep > 0.5) {
        // Ice stands in the lowest parts, with white cracks round its edge.
        if (ice > 0.6 && abs(t) < 4.4) return [end * (0.8 - deepest * 0.9), 0.1 + 0.35 * ramp(0.5, 0.15, abs(n(x / 5 + 9, y / 5)) * 4), shade(S.ice, 0.2 + 0.4 * n(x / 6, y / 6) + 0.2 * g)];
        const p = tread(x, t, 4.2);
        return [end * (0.8 - deepest * deep), 0.1 + 0.7 * p, p > 0.5 ? shade(S.soil, 0.1) : rime ? shade(S.snow, 0.05 + 0.3 * g) : shade(S.soil, 0.35 + 0.4 * g)];
      }
      const lump = c.me.id * ease(c.edge * 3);
      return [end * (0.74 + 0.05 * n(x / 7, y / 7) - deepest * deep) + 0.2 * edge * end, (1 - lump) * (0.35 + 0.35 * edge) + 0.15 * g, rime || edge > 0.55 ? shade(S.snow, 0.1 + 0.5 * lump + 0.25 * g) : shade(S.soil, 0.3 + 0.35 * lump + 0.2 * g)];
    });
  },
};
const icefall: InsertModel = {
  id: 'icefall', name: 'Ledge with icicles', group: 'Winter', across: true, long: 34,
  shape: (spec) => {
    const k = spec.seed * 97 + 67, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), face = rockFace(k + 20), half = 16.5 * z, way = wayOf(spec), fall = max(6 * z, spec.high * 1.1);
    // Seen from above the icicles are ribs that run down the face from under the snow.
    const spikes: { y: number; r: number; long: number }[] = [];
    for (let y = a, i = 0; y < b; i++) { const r = 0.8 + 0.9 * dice(i, 1, k) ** 1.5; if (dice(i, 4, k) > 0.12) spikes.push({ y: y + r, r, long: 0.45 + 0.55 * dice(i, 2, k) }); y += r * 1.75 + 0.7 * dice(i, 3, k); }
    const brow = (y: number) => -half + fall + 1.5 * n(y / 9, 2.5) + 0.7 * n(y / 3.4, 7.5), front = (y: number) => brow(y) - fall + 0.6 * m(y / 2.5, 1.5), back = (y: number) => half - 1 + n(y / 6, 9.5) + 0.4 * m(y / 2, 9.5), flip = (f: (y: number) => number) => (y: number) => -f(y);
    return band(spec, 34, way > 0 ? front : flip(back), way > 0 ? back : flip(front), (X, y) => {
      const x = X * way, d = x - brow(y), g = 0.5 + 0.5 * m(X / 1.5, y / 1.5), own = face(X, y, 3.2);
      if (d > 0) {
        // The snow lies thick to its rounded brow, and thins out where rock comes through behind.
        const bare = ramp(0.12, 0.3, n(X / 7 + 20, y / 7)) * ramp(3 * z, 8 * z, d), slope = 1 - 0.62 * ramp(4 * z, 2 * half - fall, d), brim = 0.86 + 0.14 * Math.sqrt(min(1, d / 2.4));
        return [slope * brim - 0.1 * bare, bare > 0.5 ? 0.1 + 0.6 * own : 0.15 * g + 0.15 * (0.5 + 0.5 * n(X / 4, y / 4)), bare > 0.5 ? shade(S.slate, 0.2 + 0.5 * own) : shade(S.snow, 0.45 + 0.4 * g)];
      }
      const t = -d / fall, rock = 0.7 - 0.55 * t;
      let ice = 0;
      for (const q of spikes) { const l = t / q.long; if (l >= 1) continue; const r = q.r * (1 - 0.75 * l), v = (y - q.y) / r; if (abs(v) < 1) ice = max(ice, Math.sqrt(1 - v * v) * (1 - 0.5 * l)); }
      return ice > 0.05 ? [rock + 0.24 * ice, 0, shade(S.ice, 0.2 + 0.75 * ice)] : [rock - 0.05, 0.1 + 0.6 * own, shade(S.slate, 0.05 + 0.4 * own)];
    });
  },
};

// ---- mud and earth ----
/** Earth that was churned: rounded lumps with creases between them, 0 to 1. */
const churn = (k: number) => { const n = smooth(k + 81), m = smooth(k + 82); return (x: number, y: number) => 0.62 * Math.sqrt(min(1, 1.6 * abs(n(x / 3.3, y / 3.3) - 0.17))) + 0.38 * Math.sqrt(min(1, 1.6 * abs(m(x / 1.7, y / 1.7) + 0.14))); };
const mudridge: InsertModel = {
  id: 'mudridge', name: 'Mud ridge with tracks', group: 'Mud and earth', across: true, long: 38,
  shape: (spec) => {
    const k = spec.seed * 101 + 71, z = spec.size, [a, b] = spec.room, n = smooth(k), m = smooth(k + 1), half = 18.5 * z, lumps = churn(k), ruts = rutsOf(k, a, b, max(1, round((b - a) / 19)), 0.3), into = min(0.24, 1 / spec.high);
    const line = (s: number) => (y: number) => s * (half - 1.6 + 1.6 * n(y / 6, s * 3.5) + 0.5 * m(y / 2, s * 3.5));
    return band(spec, 38, line(-1), line(1), (x, y) => {
      const [deep, edge, t] = ruts(x, y, 0.45 * n(x / 3.5, y / 3.5) + 0.2 * m(x / 1.5, y / 1.5)), off = x - 2.4 * n(y / 13, 4.5) * z, env = 0.12 + 0.72 * (0.5 + 0.5 * cos(PI * clamp(off / (half + 0.5), -1, 1))) ** 0.8, l = lumps(x, y), wet = n(x / 9 + 40, y / 9) > 0.05;
      if (deep > 0.5) { const p = tread(x, t, 4.3); return [env - into * deep * env, 0.05 + 0.85 * p, p > 0.5 ? shade(S.wet, 0.05) : shade(S.wet, 0.45 + 0.4 * (1 - p))]; }
      return [env + 0.17 * edge * (0.4 + env) - into * deep * env, (1 - l) * (0.6 + 0.3 * edge), wet ? shade(S.wet, 0.3 + 0.65 * l) : shade(S.soil, 0.1 + 0.6 * l)];
    });
  },
};
const drymud: InsertModel = {
  id: 'drymud', name: 'Dried mud', group: 'Mud and earth', long: 44,
  shape: (spec) => {
    const k = spec.seed * 103 + 73, [rx, ry] = spread(spec, 22, 17), size = 9.2 * spec.size ** 0.7, large = plates(k, 0.85), small = plates(k + 3, 0.9), n = smooth(k + 5), m = smooth(k + 6), blob = patchOf(rx, ry, k, 0.12), deep = min(0.7, 1.7 / spec.high);
    return lone(spec, 44, rx * 1.25, blob, (x, y) => {
      const X = x + 0.7 * n(x / 5, y / 5) + 0.25 * m(x / 1.5, y / 1.5), Y = y + 0.7 * n(x / 5 + 40, y / 5) + 0.25 * m(x / 1.5 + 40, y / 1.5), c = large(X / size, Y / size), e = c.edge * size, id = c.me.id, wide = 0.45 + 0.3 * ((id + c.next.id) % 1), g = 0.5 + 0.5 * m(x / 1.4, y / 1.4), env = 0.5 + 0.5 * ramp(0, 7, blob(x, y));
      if (e < wide) return [max(0.1, env * (0.8 - deep)), 0.2 * g, shade(S.wet, 0.2 * g)];
      // Each plate dried from above and curled up at its edge.
      const curl = Math.exp(-(e - wide) / (size * 0.12)), q = small(X / (size * 0.42), Y / (size * 0.42)), thin = (q.me.id + q.next.id) % 1 > 0.5 ? ramp(0.42, 0.12, q.edge * size * 0.42) : 0;
      return [env * mix(0.8 - deep, 0.7 + 0.12 * id + 0.18 * curl + (c.dx * c.me.tx + c.dy * c.me.ty) * 0.12, ramp(wide, wide + 0.5, e)), 0.1 + 0.2 * g + 0.75 * thin, shade(S.soil, clamp(0.35 + 0.25 * id + 0.35 * curl + 0.15 * g - 0.4 * thin, 0, 0.99))];
    });
  },
};
const hump: InsertModel = {
  id: 'hump', name: 'Grassy hump', group: 'Mud and earth', long: 40,
  shape: (spec) => {
    const k = spec.seed * 107 + 79, [rx, ry] = spread(spec, 20, 16), z = min(rx / 20, ry / 12, spec.size), n = smooth(k), m = smooth(k + 1), blob = patchOf(rx, ry, k, 0.16), lumps = churn(k);
    const dome = (x: number, y: number) => 0.14 + 0.6 * ramp(-2, min(rx, ry) * 0.95, blob(x, y));
    const grass = thrown(k + 2, [5, 4.6, 4.3, 4, 3.8, 3.5, 3.3, 3, 2.8].map((r) => r * z ** 0.7), [-rx, rx], [-ry, ry], (x, y, r) => blob(x, y) > r * 0.75, 0.72).map((q, i) => ({ ...q, a: dice(i, 9, k) * 9, high: 0.2 + 0.08 * dice(i, 10, k) }));
    const find = heap(thrown(k + 4, Array(7).fill(1.2), [-rx, rx], [-ry, ry], (x, y) => blob(x, y) > 1 && grass.every((q) => hypot(q.x - x, q.y - y) > q.r)).map(({ x, y, r }, i) => stoneOf(x, y, r, dome(x, y) - 0.02, dome(x, y) + 0.17, k + i * 3, true)));
    return lone(spec, 40, rx * 1.25, blob, (x, y) => {
      const h = dome(x, y), l = lumps(x, y), g = 0.5 + 0.5 * m(x / 1.3, y / 1.3);
      let best = 0, tall = 0;
      for (const q of grass) { const t = tuft(x - q.x, y - q.y, q.r, q.a); if (t * q.high > tall) { tall = t * q.high; best = t; } }
      if (best > 0) return [h + tall, 0.35 * (1 - best), shade(S.blade, 0.05 + 0.9 * best)];
      const p = find(x, y);
      if (p.up > h) return [p.up, 0.1 * g, shade(S.wetstone, 0.4 + 0.5 * p.id)];
      const moss = n(x / 7 + 30, y / 7) > 0.08;
      return [h, moss ? 0.3 + 0.35 * abs(m(x / 1.1, y / 1.1)) : 0.15 + 0.6 * (1 - l), moss ? shade(S.moss, 0.25 + 0.6 * g) : shade(S.soil, 0.1 + 0.7 * l)];
    });
  },
};
const molehills: InsertModel = {
  id: 'molehills', name: 'Molehills', group: 'Mud and earth', long: 44,
  shape: (spec) => {
    const k = spec.seed * 109 + 83, [rx, ry] = spread(spec, 22, 16), z = min(rx / 22, ry / 12, spec.size), m = smooth(k + 1), n = smooth(k), blob = patchOf(rx, ry, k, 0.14), clods = plates(k + 5, 0.95), crumbs = plates(k + 6, 0.95), R = (i: number) => dice(i, 1, k);
    const hills = thrown(k + 2, [8.4, 6.9, 5.8, 4.4].map((r) => r * z), [-rx, rx], [-ry, ry], (x, y, r) => blob(x, y) > r * 0.72, 0.84).map((q, i) => ({ ...q, top: [1, 0.82, 0.66, 0.5][i] * (0.9 + 0.1 * R(i)) }));
    const blades = Array.from({ length: 60 }, (_, i) => ({ x: (R(i + 20) * 2 - 1) * rx, y: (R(i + 90) * 2 - 1) * ry, r: 1.7 + 1.1 * R(i + 160), a: R(i + 230) * 9 }));
    const turf = min(0.3, 0.9 / spec.high);
    return lone(spec, 44, rx * 1.25, blob, (x, y) => {
      const g = 0.5 + 0.5 * m(x / 1.3, y / 1.3);
      let up = 0;
      for (const q of hills) { const d = hypot(x - q.x, y - q.y) / q.r + 0.12 * n(x / 3.5, y / 3.5); if (d < 1) up = max(up, turf + (q.top - turf) * (1 - d ** 1.2)); }
      if (up > turf) { const c = clods(x / 2.7 + 0.3 * n(x / 3, y / 3), y / 2.7), f = crumbs(x / 1.45, y / 1.45), l = 0.6 * ease(c.edge * 2.8) * (0.4 + 0.6 * c.me.id) + 0.4 * ease(f.edge * 2.8) * f.me.id; return [up, 1.05 * (1 - l), shade(S.soil, 0.05 + 0.85 * l)]; }
      let best = 0;
      for (const q of blades) { const dx = x - q.x, dy = y - q.y; if (abs(dx) < q.r && abs(dy) < q.r) best = max(best, tuft(dx, dy, q.r, q.a)); }
      return [turf + 0.5 * turf * best, 0.3 * g * (1 - best), best > 0 ? shade(S.blade, 0.1 + 0.8 * best) : shade(S.moss, 0.2 + 0.6 * g)];
    });
  },
};
const tractor: InsertModel = {
  id: 'tractor', name: 'Tractor track', group: 'Mud and earth', across: true, long: 42,
  shape: (spec) => {
    const k = spec.seed * 113 + 89, z = spec.size, n = smooth(k), m = smooth(k + 1), half = 20.5 * z, lumps = churn(k), wide = 11.5 * z, step = (7.6 + 1.8 * dice(3, 1, k)) * z ** 0.7, floorAt = 0.22, bar = min(0.62, 0.3 + 1 / spec.high), start = dice(1, 1, k), hand = dice(2, 1, k) < 0.5 ? -1 : 1;
    const line = (s: number) => (y: number) => s * (half - 1.5 + 1.3 * n(y / 6, s * 3.5) + 0.6 * m(y / 2.2, s * 3.5));
    // A wide tyre went across the road: its bars left gaps, and the mud between them stands up in a herringbone.
    return band(spec, 42, line(-1), line(1), (X, y) => {
      const x = X - 1.6 * n(y / 22, 2.5), a = abs(x) + 0.35 * n(X / 3, y / 3), l = lumps(X, y), track = ramp(wide + 0.9, wide - 0.5, a);
      if (track > 0.35) {
        const q = (y + a * 0.75 * hand + (x > 0 ? step / 2 : 0)) / step + start, t = q - floor(q), lug = ramp(0.02, 0.13, t) * ramp(0.52, 0.41, t) * ramp(0.4 * z, 1.3 * z, a), wet = n(X / 8 + 30, y / 8) > 0.1;
        return [mix(0.6, floorAt + (bar - floorAt) * (1 - lug), track), 0.1 + 0.3 * (1 - l) * (1 - lug), lug > 0.5 ? (wet ? shade(S.puddle, 0.4) : shade(S.wet, 0.1)) : shade(S.wet, 0.4 + 0.5 * l)];
      }
      const ridge = Math.exp(-(((a - wide - 3.2 * z) / (2.7 * z)) ** 2));
      return [0.26 + 0.74 * ridge * (0.88 + 0.16 * n(X / 5, y / 6)), (1 - l) * (0.6 + 0.4 * ridge), shade(S.soil, 0.05 + 0.7 * l)];
    });
  },
};
const dunecrest: InsertModel = {
  id: 'dunecrest', name: 'Dune crest', group: 'Mud and earth', across: true, long: 52,
  shape: (spec) => {
    const k = spec.seed * 127 + 97, z = spec.size, n = smooth(k), m = smooth(k + 1), half = 25.5 * z, way = wayOf(spec), wave = ripples(k + 5, 4.1, 0.6, 0.35);
    const line = (s: number) => (y: number) => s * (half - 1.2 + 1.1 * n(y / 9, s * 3.5));
    return band(spec, 52, line(-1), line(1), (X, y) => {
      const x = X * way, crest = (7.5 + 5.5 * n(y / 17, 1.5) + 1.2 * n(y / 6, 4.5)) * z, top = 0.93 + 0.07 * n(y / 15, 8.5), sand = 0.5 + 0.3 * n(X / 1.6, y / 1.6) + 0.25 * m(X / 0.9, y / 0.9);
      if (x < crest) { const t = clamp((x + half) / (crest + half), 0, 1), q = wave(X, y), up = mix(0.4, sandWave(way > 0 ? q : 1 - q), clearWave), much = ramp(0.03, 0.2, t) * ramp(1.01, 0.92, t); return [top * (0.08 + 0.92 * (0.35 * t + 0.65 * t * t * (3 - 2 * t))), 0.8 * (1 - up) * much + 0.12 * sand, shade(S.sand, 0.2 + 0.5 * up * much + 0.2 * sand)]; }
      // The lee side: smooth, with tongues where the sand slid.
      const t = clamp((x - crest) / (half - crest), 0, 1), slide = ramp(0.05, 0.32, abs(n(y / 4.6, 12.5) + 0.2 * n(X / 6, y / 5)));
      return [top * (1 - 0.92 * t ** 0.92), 0.55 * slide * ramp(0.04, 0.25, t) * ramp(1, 0.75, t) + 0.12 * sand, shade(S.sand, 0.05 + 0.25 * (1 - slide) + 0.15 * sand)];
    });
  },
};

export const GROUND_MODELS: readonly InsertModel[] = [
  boulder, slab, rockstep, ledge, rockgarden, bedrock, scree, columns, lava, ammonite, dinotrack, riverstones, stepping, gravelbar,
  iceplates, snowbank, frozenruts, icefall, mudridge, drymud, hump, molehills, tractor, dunecrest,
];
