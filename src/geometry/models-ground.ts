// Inserts of the ground itself: rock, river, winter and mud.
//
// Each draws three things at a place: how far it is inside its edge, how high
// it is as a part of the whole, and how deep its relief goes. What they share
// is here: no edge is steeper than a wheel can climb, the highest place is the
// height asked for, and nothing gets thinner than a nozzle can print.
import { clamp, dice, ease, OFFROAD_STUFF as S } from './offroad-surface.ts';
import { plates, ramp, shade, smooth } from './offroad-ground-shapes.ts';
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
function band(spec: ModelSpec, front: (y: number) => number, back: (y: number) => number, draw: Draw): ModelShape {
  const [a, b] = spec.room, n = max(2, Math.ceil((b - a) / 0.7)), y = (i: number) => a + ((b - a) * i) / n;
  const f = Float64Array.from({ length: n + 1 }, (_, i) => front(y(i))), g = Float64Array.from({ length: n + 1 }, (_, i) => max(f[i] + 3, back(y(i))));
  const inside = (x: number, v: number) => {
    if (v < a || v > b) return -1;
    const q = ((v - a) / (b - a)) * n, i = min(n - 1, floor(q)), t = q - i;
    return min(x - f[i] - (f[i + 1] - f[i]) * t, g[i] + (g[i + 1] - g[i]) * t - x);
  };
  const right: Vec2[] = Array.from(g, (x, i) => [x, y(i)]), left: Vec2[] = Array.from(f, (x, i): Vec2 => [x, y(i)]).reverse();
  return finished(spec, [...right, ...left], inside, draw, [min(...f), max(...g)], [a, b]);
}
/** A thing that lies by itself. `inside` falls to 0 once on the way out from the middle. */
function lone(spec: ModelSpec, reach: number, inside: (x: number, y: number) => number, draw: Draw, n = 72): ModelShape {
  const outline = Array.from({ length: n }, (_, i): Vec2 => {
    const c = cos((TAU * i) / n), s = sin((TAU * i) / n);
    let low = 0.5, high = reach;
    for (let k = 0; k < 14; k++) { const mid = (low + high) / 2; if (inside(mid * c, mid * s) > 0) low = mid; else high = mid; }
    return [low * c, low * s];
  });
  const box = (k: 0 | 1): Vec2 => [min(...outline.map((p) => p[k])), max(...outline.map((p) => p[k]))];
  return finished(spec, outline, inside, draw, box(0), box(1));
}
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
    return lone(spec, r * 1.2, (x, y) => nearest(sides, ...turned(x, y)), (x, y) => {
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
    return band(spec, (y) => { const q = blocks[at(-13 * z, y)]; return q.front + slant(q, y) * 0.6 + rag(y); }, (y) => { const q = blocks[at(12 * z, y)]; return q.back - slant(q, y) * 0.6 + rag(y + 40); }, (x, y) => {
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
  id: 'columns', name: 'Basalt columns', group: 'Rock', across: true, long: 40,
  shape: (spec) => {
    const k = spec.seed * 29 + 7, z = spec.size, wide = 7.2 * z ** 0.7, cells = plates(k, 0.3, true), n = smooth(k + 5), m = smooth(k + 6), half = 19 * z, turn = 0.35 * (dice(1, 1, k) - 0.5), c = cos(turn), s = sin(turn);
    // Six-sided columns broken off at heights of their own, low outside and high in the middle.
    const on = (x: number, y: number) => { const p = (x * c - y * s) / wide, q = (x * s + y * c) / wide; return cells(p, q); };
    const levelOf = (px: number, py: number, id: number) => { const X = (px * c + py * s) * wide, off = abs(X + 3 * (dice(floor(py), 4, k) - 0.5) * z) / half; return off > 1.02 ? 0 : clamp(round((1.12 - 0.85 * off ** 1.5 + 0.34 * (id - 0.5)) * 6) / 6, 0.3, 1); };
    const end = (y: number, sign: number) => { for (let x = half + wide; x > wide / 2; x -= 0.35) { const q = on(x * sign, y).me; if (levelOf(q.x, q.y, q.id) > 0) return x * sign; } return (sign * wide) / 2; };
    return band(spec, (y) => end(y, -1), (y) => end(y, 1), (x, y) => {
      const q = on(x, y), me = q.me, e = q.edge * wide, r = hypot(q.dx, q.dy) * 2, up = levelOf(me.x, me.y, me.id) || 0.3, next = levelOf(q.next.x, q.next.y, q.next.id), grain = 0.5 + 0.5 * m(x / 1.3, y / 1.3);
      // Worn edges, a shallow dish in each top, and a joint between them.
      const joint = ramp(0.5, 0.15, e), worn = 0.35 * ramp(1.2, 0.3, e), dish = 0.35 * max(0, 1 - r * r), broke = me.tx > 0.3 && q.dx * 2 + n(x / 3, y / 3) * 0.5 > 0.35 ? 0.5 : 0;
      return [up + (q.dx * me.tx + q.dy * me.ty) * 0.09, joint * (next > up ? 0.4 : 1.1) + worn + dish + broke + 0.25 * grain, joint > 0.5 ? shade(S.basalt, 0) : n(x / 2.4 + 9, y / 2.4) > 0.5 ? shade(S.stone, 0.2 + 0.3 * grain) : shade(S.basalt, 0.25 + 0.4 * me.id + 0.3 * grain)];
    });
  },
};

export const GROUND_MODELS: readonly InsertModel[] = [boulder, rockstep, columns];
