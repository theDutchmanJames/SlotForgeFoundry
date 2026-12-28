// Inserts made by people or grown: wood, rally stage, raid and trial course.
// Each is a height over a flat underside (`Raw`, below 0 where there is
// nothing). `around` and `through` put the outline round it, fill what is open
// inside with a thin floor, and make the highest place as high as asked.
import type { InsertModel, ModelShape, ModelSpec } from './offroad-models.ts';
import { BARK, barkAt, boneSkin, grain, Heap, longBone, MADE, paint, ringsAt, rod, rolled, sackThing, skullThings, tone, tyreThing, wave, type Bench, type Knot, type Thing } from './offroad-things.ts';
import { clamp, dice, ease } from './offroad-surface.ts';
import { THING_STUFF } from './thing-stuff.ts';
import type { Vec2 } from '../types.ts';

const { bark, sawn, bone, concrete, steel, moss, board, stone, wood, earth, red, white, asphalt, straw, yellow, green, blue, rope, tar } = THING_STUFF;
const { min, max, abs, floor, round, sqrt, hypot, sin, cos, atan2, asin, exp, sign, PI } = Math;
const TAU = 2 * PI;
/** Height at a place, below 0 beside it; it paints what is there. */
type Raw = (x: number, y: number) => number;
const LEAST = 0.45, FLOOR = 0.7;

// ---- from a height to a model ----
/**
 * The heights made to measure: the highest place exactly as high as asked.
 * `edge` is how far a place lies inside the outline; the sides lean in a
 * little, for the wheels and for the print.
 */
function measured(raw: Raw, { high }: ModelSpec, x0: number, x1: number, y0: number, y1: number, edge: (x: number, y: number) => number, floorOf: number): ModelShape['up'] {
  let most = 0.1;
  for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) most = max(most, raw(x0 + ((i + 0.5) / 26) * (x1 - x0), y0 + ((j + 0.5) / 26) * (y1 - y0)));
  const k = high / most, low = min(FLOOR, high * 0.4);
  return (x, y) => {
    const e = edge(x, y);
    if (e < 0) return [-1, 0];
    const h = min(raw(x, y) * k, 0.9 + e * 3);
    return h > low ? [min(high, h), MADE] : h >= 0 ? [max(LEAST, h), MADE] : [low, floorOf];
  };
}
/** How far out along a line the thing reaches: from outside in, then finer. */
const reach = (on: (d: number) => boolean, far: number, least: number) => {
  let d = far;
  const step = far / 14;
  while (d > least && !on(d)) d -= step;
  if (d <= least) return least;
  let a = d, b = min(far, d + step);
  for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (on(m)) a = m; else b = m; }
  return a;
};
/** A thing by itself, round its middle: hx and hy are as far as it can reach. */
function around(spec: ModelSpec, x1: number, wide: number, raw: Raw, floorOf: number = earth): ModelShape {
  // The rays end on an oval that has the corners of a box inside it.
  const y1 = min(wide, -spec.room[0], spec.room[1]), n = 128, hx = x1 * 1.42, hy = y1 * 1.42, far = Array.from({ length: n }, (_, i) => { const a = (i * TAU) / n, c = cos(a) * hx, s = sin(a) * hy; return reach((q) => abs(c * q) <= x1 && abs(s * q) <= y1 && raw(c * q, s * q) >= 0, 1, 0.12); });
  const outline = far.map((q, i): Vec2 => [cos((i * TAU) / n) * hx * q, sin((i * TAU) / n) * hy * q]);
  const edge = (x: number, y: number) => {
    const t = (((atan2(y / hy, x / hx) / TAU) * n) % n + n) % n, i = floor(t) % n, a = outline[i], b = outline[(i + 1) % n];
    return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) + 1e-9) / hypot(b[0] - a[0], b[1] - a[1]);
  };
  return { outline, up: measured(raw, spec, -x1, x1, -y1, y1, edge, floorOf) };
}
/** A thing from one side of the room to the other. */
function through(spec: ModelSpec, hx: number, raw: Raw, floorOf: number = earth, step = 1.6): ModelShape {
  const [a, b] = spec.room, n = max(4, round((b - a) / step)), ys = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const side = (way: number) => ys.map((y) => way * reach((q) => raw(way * q, clamp(y, a + 0.05, b - 0.05)) >= 0, hx, 0.8)), front = side(-1), back = side(1);
  const edge = (x: number, y: number) => {
    if (y < a || y > b) return -1;
    const t = ((y - a) / (b - a)) * n, i = min(n - 1, floor(t)), f = t - i;
    return min(x - front[i] - (front[i + 1] - front[i]) * f, back[i] + (back[i + 1] - back[i]) * f - x);
  };
  return { outline: [...ys.map((y, i): Vec2 => [back[i], y]), ...ys.map((y, i): Vec2 => [front[i], y]).reverse()], up: measured(raw, spec, -hx, hx, a, b, edge, floorOf) };
}

/** Its size with the room it has, and all that the shapes of the surfaces go by. `wide` is how much it wants across. */
interface Table extends Bench { E: (i: number, j?: number) => number; w: number }
function table({ high, size, room: [a, b], seed, rough }: ModelSpec, wide = 0): Table {
  const w = min(-a, b) - 0.3, z = wide ? min(size, (2 * w) / wide) : size;
  return {
    z, w, k: seed * 13 + 7, B: high, D: min(1.25, 0.45 * high) * rough ** 0.62, E: (i, j = 0) => dice(seed, i, 900 + j),
    plan: (s, v) => [s, v], lay: (x, y, t, r, up) => ({ x, y, c: cos(t), s: sin(t), r, up }),
  };
}
const heapOf = (list: Thing[]): Raw => { const heap = new Heap(list); return (x, y) => heap.top(x, y); };
/** A slope for the wheels at the front and the back, from the edge up. */
const climb = (x: number, hx: number, steep = 1.5) => 0.6 + max(0, hx - abs(x)) * steep;

// ---- timber that is used again and again ----
/** Weathered wood: height to take off, and its colour. x along the grain. */
function timber(x: number, y: number, k: number, D: number, light = 0.5) {
  const g = grain(x, y, k), soft = wave(x / 13, y / 2.6, k + 5);
  paint(tone(wood, light + 0.22 * soft - 0.65 * g));
  return D * (0.75 * g + 0.2 * abs(soft));
}
/** A sawn board with worn ends, from z0 up, sloped a little to its sides. Nails at both ends. */
function plank(t: Table, me: number, x: number, y: number, a: number, long: number, wide: number, top: number, tilt = 0): Thing {
  const { k, D, lay } = t, E = (j: number) => dice(me, j, k + 70), light = 0.3 + 0.5 * E(1), hx = long / 2, hy = wide / 2, gone = E(2) < 0.35 ? 1 : 0, split = (E(3) - 0.5) * hy, bow = (E(4) - 0.5) * 0.12 * top;
  return lay(x, y, a, hypot(hx, hy), (px, py) => {
    const jag = 0.7 * wave(py / 1.3, me, k + 71) + 0.35 * wave(py / 0.6, me, k + 72), end = hx - abs(px) - 0.4 + jag * (px > 0 && gone ? 1.7 : 0.45), side = hy - abs(py) - 0.12 + 0.2 * wave(px / 5, me * 3 + sign(py), k + 73), e = min(end, side);
    if (e <= 0) return -1;
    const nail = hypot(abs(px) - hx + 3.2, abs(py) - hy * 0.42), crack = abs(py - split - 0.05 * px + 0.4 * wave(px / 4, me, k + 74)) < 0.28 && px > hx * 0.25 ? 1 : 0;
    let h = top + tilt * px + bow * (1 - (2 * px * px) / (hx * hx)) - rolled(e, min(0.8, top * 0.4)) - timber(px + me * 31, py, k + me, D, light);
    if (nail < 1) { h = max(h, top + tilt * px - 0.1) + (nail < 0.75 ? 0.35 * D : -0.6 * D); paint(tone(steel, nail < 0.75 ? 0.35 : 0)); }
    else if (crack) { h -= 0.9 * D; paint(tone(wood, 0)); }
    return max(0.1, h);
  });
}
/** A round pole or trunk along y at x, with its bark or without. */
function roundWood(t: Table, d: number, y: number, r: number, me: number, bare = false) {
  const { k, D } = t;
  if (abs(d) >= r) return -1;
  const q = sqrt(r * r - d * d), up = 0.3 + 0.7 * sqrt(max(0, 1 - (d / r) ** 2));
  if (bare) return q - timber(y + me * 53, d * 1.2, k + me, D, 0.55) * up;
  const deep = (barkAt(y + me * 137, asin(clamp(d / r, -1, 1)), max(2, r), k + me * 13) * D) / 0.95, made = BARK, green = wave(y / 11 + me * 9, d / 6, k + 31) + 0.3 * wave(y / 2.6, d / 2.6, k + 32) - 0.12;
  if (green > 0.42 && D) { paint(tone(moss, 0.5 + 0.9 * wave(y / 1.1, d / 1.1, k + 33))); return q - deep * up + min(deep * up, min(1, (green - 0.42) * 7) * D * (0.4 + 0.2 * wave(y / 0.9, d / 0.9, k + 33))); }
  paint(made);
  return q - deep * up;
}

// ==== Wood ====
const log: InsertModel = {
  id: 'log', name: 'Log', group: 'Wood', across: true, onEnd: true, long: 12,
  shape: (spec) => {
    // The top of a round log, never more than half of it, so that nothing hangs over.
    const t = table(spec), r = max(t.B, 6 * t.z), half = (spec.room[1] - spec.room[0]) / 2, low = t.B - r, chord = sqrt(max(0, r * r - low * low)), bow = 0.1 * r * (t.E(1) < 0.5 ? -1 : 1), slip = t.E(2) * 2;
    return through(spec, chord + 1, (x, y) => { const h = roundWood(t, x - bow * sin((y / half) * 1.8 + slip), y, r, 1); return h < 0 || h + low < 0 ? -1 : h + low; });
  },
};
const trunk: InsertModel = {
  id: 'trunk', name: 'Crooked trunk', group: 'Wood', across: true, long: 22,
  shape: (spec) => {
    const t = table(spec), { z, B, E, k, D } = t, [a, b] = spec.room, big = max(B * 0.9, 5.6 * z), mid = (y: number) => 2.4 * z * sin(y / (9 + 3 * E(1)) + E(2) * 6) + 1.2 * z * sin(y / 4.3 + E(3) * 6);
    // Sawn or snapped branches, low enough to roll over.
    const n = max(2, round((b - a) / 14)), stubs = Array.from({ length: n }, (_, i) => {
      const y = a + ((i + 0.3 + 0.4 * E(i, 1)) * (b - a)) / n, side = (i + (E(4) < 0.5 ? 0 : 1)) % 2 ? 1 : -1, lean = (E(i, 2) - 0.3) * 1.1, long = (4.5 + 3.5 * E(i, 3)) * z, r = (1.5 + 0.6 * E(i, 4)) * z, x = mid(y) + side * big * 0.55;
      const line: Knot[] = [[x, y, B * 0.62 - r, r * 1.25], [x + side * long * 0.5 * cos(lean), y + long * 0.5 * sin(lean), B * 0.55 - r, r], [x + side * long * cos(lean), y + long * sin(lean), B * 0.5 - r * 0.85, r * 0.85]];
      return { line, tip: long, r };
    });
    const heap = heapOf(stubs.flatMap(({ line, tip, r }, i) => rod(t, line, (_x, y, along, d) => {
      if (along > tip - 0.5 * r) { const g = ringsAt(d, y + i, r, i); paint(BARK); return D * 0.5 * g; }
      const deep = barkAt(along + i * 40, asin(clamp(y / r, -1, 1)), 2, k + i) * D; paint(BARK); return deep;
    })));
    return through(spec, big + 9 * z, (x, y) => {
      const swell = stubs.reduce((q, { line: [[, v]] }) => q + 0.13 * exp(-(((y - v) / (3 * z)) ** 2)), 0), r = big * (0.9 - 0.16 * ((y - a) / (b - a) - 0.5) + swell), h = roundWood(t, x - mid(y), y, r, 3), low = B * (0.93 + 0.4 * swell) - r, made = MADE, stub = heap(x, y);
      if (h > 0 && h + low > stub) { paint(made); return h + low; }
      return stub;
    });
  },
};
const split: InsertModel = {
  id: 'splitlog', name: 'Split firewood', group: 'Wood', across: true, long: 27,
  shape: (spec) => {
    // Two or three billets: bark on the one side of the ridge, split wood on the other.
    const t = table(spec), { z, B, E, k, D } = t, [a, b] = spec.room, bits = [0, 1].map((i) => ({ x: (i - 0.5) * 12.4 * z, hw: (6.4 + 1.1 * E(i, 1)) * z, ridge: (E(i, 2) - 0.5) * 5 * z, lean: (E(i, 3) - 0.5) * 0.12, high: B * (0.86 + 0.14 * E(i, 4)), flip: i ? -1 : 1, lo: a + 0.8 + 2.4 * E(i, 5), hi: b - 0.8 - 2.4 * E(i, 6) }));
    return through(spec, 15 * z, (x, y) => {
      let best = -1, made = 0;
      bits.forEach((q, i) => {
        const d = (x - q.x - q.lean * y) * q.flip, off = d - q.ridge * q.flip, end = min(y - q.lo, q.hi - y) + 0.6 * wave(x / 1.7, i + sign(y), k + 5), e = q.hw - abs(d);
        if (e <= 0 || end <= 0) return;
        let h: number;
        if (off > 0) { const f = off / (q.hw - q.ridge * q.flip); h = q.high * (sqrt(max(0, 1 - f * f * 0.97)) * 0.98 + 0.02) - (barkAt(y + i * 77, off / 7, 5, k + i) * D) / 1.1; paint(BARK); }
        else {
          // Split along the grain: long torn fibres and steps.
          const f = -off / (q.hw + q.ridge * q.flip), torn = wave(y / 19, off / 1.25 + i * 9, k + 6 + i), step = 0.5 + 0.5 * wave(y / 26, off / 3.4, k + 9 + i), g = grain(y + i * 90, off, k + 12);
          h = q.high * (1 - 0.86 * f ** 1.25) - D * (0.5 * abs(torn) + 0.5 * step + 0.35 * g); paint(tone(sawn, 0.85 - 0.5 * abs(torn) - 0.4 * g - 0.15 * step));
        }
        h = max(0.2, min(h, end * 1.9 + 0.5));
        if (h > best) { best = h; made = MADE; }
      });
      paint(made);
      return best;
    });
  },
};
const brushwood: InsertModel = {
  id: 'brushwood', name: 'Bundle of brushwood', group: 'Wood', across: true, long: 20,
  shape: (spec) => {
    const t = table(spec), { z, B, E, k, D } = t, [a, b] = spec.room, n = 13, hw = 9 * z, mound = (x: number) => sqrt(max(0, 1 - (x / (hw * 1.06)) ** 2));
    const sticks = Array.from({ length: n }, (_, i) => { const x = (((i * 5) % n) / (n - 1) - 0.5) * 2 * (hw - 1.4 * z) + (E(i, 1) - 0.5) * z; return { x, r: (1.05 + 0.65 * E(i, 2)) * z, lean: (E(i, 3) - 0.5) * 0.11, up: 0.72 + 0.28 * E(i, 4), lo: a + 3.5 * E(i, 5) ** 2, hi: b - 3.5 * E(i, 6) ** 2, bare: E(i, 7) < 0.22 }; });
    const cords = [a + (b - a) * (0.24 + 0.06 * E(20)), a + (b - a) * (0.76 - 0.06 * E(21))];
    return through(spec, hw + 1.5, (x, y) => {
      const tie = cords.reduce((q, c) => min(q, abs(y - c - 0.5 * sin(x / 3))), 9), pinch = 1 - 0.13 * exp(-((tie / 3) ** 2)), px = x / pinch;
      let best = abs(px) < hw - 1.2 * z ? B * 0.42 * mound(px) : -1, made: number = tone(earth, 0);
      sticks.forEach((q, i) => {
        const d = px - q.x - q.lean * y - 0.75 * z * wave(y / 10, i * 3, k + 2);
        if (abs(d) >= q.r || y < q.lo || y > q.hi) return;
        const h = max(q.r, B * mound(q.x) * q.up) - q.r + sqrt(q.r * q.r - d * d) - D * 0.4 * abs(wave(y / 2.4, d + i * 5, k + 3)), knot = abs(((y / 9 + E(i, 8)) % 1) * 9) < 0.7 ? 0.3 * D : 0;
        if (h + knot > best) { best = h + knot; made = min(y - q.lo, q.hi - y) < 0.7 ? tone(sawn, 0.9) : q.bare ? tone(sawn, 0.35 + 0.3 * wave(y / 6, i, k + 4)) : tone(bark, 0.55 + 0.35 * E(i, 9) - 0.5 * abs(d / q.r) + 0.3 * wave(y / 3, i, k + 5)); }
      });
      if (tie < 1 && abs(x) < hw * pinch) { const twist = 0.5 + 0.5 * sin((x * 1.2 + y) * 2.6), c = B * 0.9 * mound(px * 0.97) + 0.55 * sqrt(1 - tie * tie) - D * 0.25 * twist; if (c > best) { best = c; made = tone(rope, 0.9 - 0.5 * twist); } }
      paint(made);
      return best;
    });
  },
};
const planks: InsertModel = {
  id: 'planks', name: 'Old planks with nails', group: 'Wood', long: 30,
  shape: (spec) => {
    const t = table(spec, 27), { z, B, E } = t, turn = E(1) < 0.5 ? 1 : -1, list = [
      plank(t, 1, -7 * z, 0.4 * z, PI / 2 + 0.1 * turn, 25 * z, 6.4 * z, B * 0.52), plank(t, 2, 6.8 * z, -0.4 * z, PI / 2 - 0.16 * turn, 23 * z, 6 * z, B * 0.5),
      plank(t, 3, 0, 5.4 * z, 0.2 * turn, 27 * z, 5.6 * z, B * 0.95, 0.008), plank(t, 4, 0.8 * z, -5 * z, -0.13 * turn, 25 * z, 6.2 * z, B, -0.008),
    ], raw = heapOf(list);
    return around(spec, 17 * z, 15.5 * z, (x, y) => { const h = raw(x, y); return h < 0 ? h : min(h, climb(x, 15 * z, 1.2)); });
  },
};
const pallet: InsertModel = {
  id: 'pallet', name: 'Broken pallet', group: 'Wood', long: 32,
  shape: (spec) => {
    const t = table(spec, 31), { z, B, E } = t, hx = 14.6 * z, hy = 14.8 * z, gone = 1 + floor(E(1) * 4), list: Thing[] = [];
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 5.05 * z, w = 3.7 * z;
      if (i === gone) { const part = (0.35 + 0.25 * E(2)) * hy; list.push(plank(t, 20 + i, x, (E(3) < 0.5 ? -1 : 1) * (hy - part), PI / 2, 2 * part, w, B * 0.93)); continue; }
      list.push(plank(t, 20 + i, x, 0, PI / 2 + (E(i, 1) - 0.5) * 0.03, 2 * hy, w, B * (0.92 + 0.08 * E(i, 2))));
    }
    for (const y of [-1, 0, 1]) list.push(plank(t, 40 + y, 0, y * (hy - 2.4 * z), 0, 2 * hx - 1, 4 * z, B * 0.6));
    const raw = heapOf(list);
    return around(spec, hx + 1.5, hy + 1.5, (x, y) => { const h = raw(x, y); return h < 0 ? h : min(h, climb(x, hx + 0.4, 1.4)); });
  },
};
const sleeper: InsertModel = {
  id: 'sleeper', name: 'Railway sleeper', group: 'Wood', across: true, onEnd: true, long: 13,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, top = 4.2 * z, foot = top + B * 0.42, hx = foot + 0.2, plates = [spec.room[0] + 9.5, spec.room[1] - 9.5];
    return through(spec, hx, (x, y) => {
      const f = foot - 0.35 * abs(wave(y / 5, sign(x) * 3, k)), a = abs(x);
      if (a > f) return -1;
      const side = a > top ? (a - top) / (foot - top) : 0, crack = abs(x - 1.1 * z * (E(1) - 0.5) - 1.3 * wave(y / 13, 2, k + 1)), gape = clamp(1.2 * wave(y / 16, 7, k + 2) + 0.5, 0, 1), deep = crack < 0.75 * gape ? 1 - crack / (0.75 * gape) : 0;
      let h = B * (1 - 0.86 * side) - (a > top ? 0 : rolled(top - a + 0.35, 0.8)) - timber(y, x * 1.1, k + 3, D * 1.2, 0.36);
      if (deep) { h -= deep * D * 1.5; paint(tone(wood, 0)); }
      // The chair of the rail, with its two spikes.
      const p = min(...plates.map((q) => abs(y - q)));
      if (p < 3.1 * z && a < 3.6 * z) {
        const e = min(3.1 * z - p, 3.6 * z - a), spike = hypot(a - 2.4 * z, p - 1.5 * z), rust = wave(x / 1.6, y / 1.6, k + 6);
        h = B * 0.96 + min(0.55, e) * D * 0.6 - 0.15 * D * abs(rust); paint(tone(steel, 0.22 + 0.35 * rust));
        if (spike < 0.95 * z) { h += 0.4 * D; paint(tone(steel, 0.55)); } else if (p < 0.9 * z) { h -= 0.45 * D; paint(tone(steel, 0.65)); }
      }
      return max(0.3, h);
    });
  },
};
const stump: InsertModel = {
  id: 'stump', name: 'Tree stump with roots', group: 'Wood', long: 30,
  shape: (spec) => {
    const t = table(spec, 29), { z, B, D, E, k } = t, R = 7.2 * z, n = 6 + floor(E(1) * 2), flute = (a: number) => 1 + 0.07 * sin(a * 3 + E(2) * 6) + 0.05 * sin(a * 5 + E(3) * 6), roots: Thing[] = [];
    for (let i = 0; i < n; i++) {
      let a = ((i + 0.25 + 0.5 * E(i, 1)) * TAU) / n, x = cos(a) * R * 0.72, y = sin(a) * R * 0.72;
      const long = (4 + 3 * E(i, 2)) * z, line: Knot[] = [];
      for (let q = 0; q < 6; q++) {
        const r = z * (2.5 - 0.36 * q) * (0.8 + 0.35 * E(i, 3)), top = B * [0.74, 0.55, 0.4, 0.3, 0.23, 0.17][q];
        line.push([x, y, top - r, r]); a += (E(i, 10 + q) - 0.5) * 0.75; x += cos(a) * (long / 3); y += sin(a) * (long / 3);
        const far = hypot(x, y) / (14 * z); if (far > 1) { x /= far; y /= far; }
      }
      roots.push(...rod(t, line, (_x, w, along, _d, r) => { const h = barkAt(along + i * 60, asin(clamp(w / r, -1, 1)), 2.4, k + i) * D * 0.9; paint(BARK); return h; }));
    }
    const heap = heapOf(roots), hx0 = (E(4) - 0.5) * 2 * z, hy0 = (E(5) - 0.5) * 2 * z, slope = (E(6) - 0.5) * 0.09, cut = E(7) * TAU;
    return around(spec, 14.4 * z, 14.4 * z, (x, y) => {
      const a = atan2(y, x), d = hypot(x, y), r = R * flute(a), root = heap(x, y), made = MADE;
      if (d < r) {
        // The saw stopped short: a step where the last wood broke.
        const u = x * cos(cut) + y * sin(cut), hinge = u > r * 0.62 && u < r * 0.8 ? D * (0.9 + 0.7 * wave(x / 0.9, y / 0.9, k + 3)) : 0, e = r - d, out = hypot(x - hx0 * (1 - d / r), y - hy0 * (1 - d / r));
        let h = B * 0.93 + slope * u - D * (0.75 * ringsAt((out / flute(a)), a, R, E(8) * 5) + 0.1 * abs(wave(x / 5, y / 0.7, k + 4))) + hinge - rolled(e, 0.6);
        paint(hinge ? tone(sawn, 0.9) : e < 1.1 * z ? tone(bark, 0.35) : BARK);
        if (e < 1.1 * z) h -= D * 0.3;
        return h;
      }
      const skirt = B * 0.86 * exp(-((d - r) / (1.5 * z))) - (barkAt(a * R, 0.4 + (d - r) / 4, 4, k + 9) * D) / 1.4, tint = BARK;
      if (skirt > root && skirt > 0.35) { paint(tint); return skirt; }
      paint(made);
      return root;
    }, bark);
  },
};

// ==== Rally stage ====
/** Heights of something laid flat over the road: up at the front, level, down at the back. */
const hump = (x: number, hx: number, run: number, B: number, foot = 0.7) => foot + (B - foot) * ease((hx - abs(x)) / run);
const cobbles: InsertModel = {
  id: 'cobbles', name: 'Cobbles', group: 'Rally stage', across: true, long: 36,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, px = 5.8 * z, py = 5.2 * z, rows = 6, hx = (rows * px) / 2, joint = min(1.3, B * 0.36);
    return through(spec, hx, (x, y) => {
      const i = floor(x / px + rows / 2), way = y + 0.9 * wave(x / 14, 1, k), j = floor(way / py + (i & 1) * 0.5 + 0.2 * E(i, 2)), id = dice(i, j, k + 1);
      const cx = x - (i - rows / 2 + 0.5) * px, cy = (way / py + (i & 1) * 0.5 + 0.2 * E(i, 2) - j - 0.5) * py;
      if (i < 0 || i >= rows) return -1;
      const wob = 0.35 * wave(x / 2.1, y / 2.1, k + 2), e = min(px / 2 - 0.45 - abs(cx), py / 2 - 0.42 - abs(cy), (px / 2 + py / 2 - abs(cx) - abs(cy)) * 0.71 - 0.9) + wob, base = hump(x, hx, px * 1.5, B, 0.9);
      if (e < 0) { paint(id < 0.4 ? tone(moss, 0.25) : tone(earth, 0.2)); return max(0.5, base - joint - 0.15); }
      const dome = min(1, e / (1.7 * z)), full = sqrt(max(0, 1 - (1 - dome) ** 2)), pit = ease((wave(x / 1.1, y / 1.1, k + 3) - 0.35) * 4), face = wave(x / 3.1 + i * 7, y / 3.1 + j * 5, k + 4);
      paint(tone(stone, 0.12 + 0.7 * id + 0.2 * face - 0.3 * pit - 0.25 * (1 - full)));
      return max(0.5, base - joint * (1 - full) - 0.3 * D * dice(i, j, k + 5) + (dice(i, j, k + 6) - 0.5) * 0.11 * cx * min(1, D) - D * (0.35 * pit + 0.3 * abs(face)));
    });
  },
};
const kerb: InsertModel = {
  id: 'kerb', name: 'Painted kerb', group: 'Rally stage', across: true, onEnd: true, long: 26,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, hx = 12.5 * z, each = 10.5 * z, shift = E(1);
    return through(spec, hx, (x, y) => {
      if (abs(x) > hx) return -1;
      const q = y / each + shift, n = floor(q), seam = min(q - n, n + 1 - q) * each, e = min(hx - abs(x) + 0.2, 9), tint = ((n % 2) + 2) % 2 ? red : white;
      // Ribs with a steep and an easy side, as poured in a mould.
      const f = (x + hx) / (4.15 * z), saw = f - floor(f), rib = saw < 0.72 ? saw / 0.72 : (1 - saw) / 0.28, chip = ease((wave(x / 3, y / 3, k + 2) + 0.5 * wave(x / 1.1, y / 1.1, k + 3) - 0.5) * 5), pore = ease((wave(x / 1.2, y / 1.2, k + 4) - 0.4) * 4), black = ease(1.5 * wave(x / 30, y / 4.2, k + 5) - 0.2);
      let h = hump(x, hx, 7.5 * z, B * 0.97, 0.8) - min(0.9, B * 0.24) * (1 - rib) - D * (0.55 * chip + 0.12 * pore) - rolled(e, 0.4);
      paint(chip > 0.45 ? tone(concrete, 0.55 - 0.3 * pore) : tone(tint, 0.92 - 0.6 * black - 0.25 * (1 - rib) - 0.2 * pore));
      if (seam < 0.55) { h -= D * 1.1 * (1 - seam / 0.55); paint(tone(concrete, 0.05)); }
      return max(0.5, h);
    });
  },
};
const slab: InsertModel = {
  id: 'asphalt', name: 'Broken asphalt', group: 'Rally stage', long: 34,
  shape: (spec) => {
    const t = table(spec, 28), { z, B, D, E, k } = t, hx = 16.5 * z, hy = 13.8 * z, mids = Array.from({ length: 6 }, (_, i) => ({ x: ((i % 3) - 1) * 10.5 * z + (E(i, 1) - 0.5) * 5 * z, y: (floor(i / 3) - 0.5) * 13 * z + (E(i, 2) - 0.5) * 5 * z, tx: (E(i, 3) - 0.5) * 0.13, ty: (E(i, 4) - 0.5) * 0.16, up: B * (0.72 + 0.22 * E(i, 5)) }));
    const i0 = (q: (typeof mids)[number]) => mids.indexOf(q), line = (E(6) - 0.5) * 0.5, at = (E(7) - 0.5) * 8 * z;
    return around(spec, hx, hy, (x, y) => {
      const jag = 1.1 * wave(x / 3.4, y / 3.4, k + 1) + 0.5 * wave(x / 1.2, y / 1.2, k + 2), rim = (1 - sqrt((x / hx) ** 2 + (y / hy) ** 2) + 0.1 * wave(atan2(y, x) * 1.6, 3, k + 3)) * hy * 0.9 - 1.1 + jag * 0.6;
      if (rim < 0) return -1;
      let f = 99, g = 99, on = mids[0];
      for (const q of mids) { const d = hypot(x - q.x, y - q.y) + 0.9 * wave(x / 3.1 + i0(q) * 9, y / 3.1, k + 8) + 0.4 * jag; if (d < f) { g = f; f = d; on = q; } else if (d < g) g = d; }
      const gap = g - f - 0.55, e = min(gap * 1.1, rim * 1.1);
      if (gap < 0) { paint(tone(earth, 0.25)); return FLOOR; }
      // Crushed stone in tar; at the broken edge the stones stand out of it.
      const grit = wave(x / 1.15, y / 1.15, k + 4), stones = ease((wave(x / 1.5 + 9, y / 1.5, k + 5) - 0.12) * 4), worn = 1 - ease(e / 2.2), mark = abs(y - at - line * x) < 1.9 * z ? ease(1 + 1.6 * wave(x / 2.6, y / 2.6, k + 6)) : 0;
      const h = min(on.up + on.tx * (x - on.x) + on.ty * (y - on.y), 0.75 + e * 1.9 + 0.5 * jag * worn) - D * (0.3 + 0.4 * worn) * (1 - stones) - D * 0.15 * abs(grit) + 0.2 * D * mark;
      paint(mark > 0.5 && e > 1 ? tone(white, 0.75 + 0.2 * grit) : tone(asphalt, 0.15 + 0.55 * stones * (0.6 + 0.4 * worn) + 0.25 * grit));
      return max(0.6, h);
    });
  },
};
const bale: InsertModel = {
  id: 'bale', name: 'Squashed straw bale', group: 'Rally stage', long: 22,
  shape: (spec) => {
    const t = table(spec, 29), { z, B, D, E, k } = t, hx = 9.6 * z, hy = 13.6 * z;
    return around(spec, hx + 1.6, hy + 1.6, (x, y) => {
      const loose = 0.9 * wave(x / 1.1, y / 1.1, k) + 0.7 * wave(x / 4, y / 4, k + 1), e = min(hx - abs(x), hy - abs(y), (hx + hy - abs(x) - abs(y)) * 0.71 - 1.2) + loose;
      if (e < 0) return -1;
      // Straws lie in flakes, each with its own direction; two strings hold them.
      const n = floor(y / (4.1 * z) + 0.3 * wave(x / 6, y / 6, k + 2)), a = (dice(n, 3, k) - 0.5) * 1.5 + 0.6 * wave(x / 7, y / 7, k + 3), u = x * cos(a) + y * sin(a), v = y * cos(a) - x * sin(a);
      const s1 = 1 - min(1, abs(wave(u / 7, v / 0.62, k + 4)) * 2.6), s2 = 1 - min(1, abs(wave((u * 0.8 + v * 0.6) / 6, (v * 0.8 - u * 0.6) / 0.7, k + 5)) * 3), fibre = max(s1, s2 * 0.85), flake = abs(((y / (4.1 * z)) % 1 + 1) % 1 - 0.5) * 2;
      const string = min(...[-1, 1].map((q) => abs(y - q * hy * 0.42 - 0.5 * sin(x / 4 + E(1) * 6)))), pull = exp(-((string / (1.7 * z)) ** 2));
      let h = B * (1 - 0.3 * (1 - ease(e / 3.6)) - 0.17 * pull) - (B * 0.55) * (1 - sqrt(1 - (1 - min(1, e / (2.6 * z))) ** 2)) - D * (0.75 * (1 - fibre) + 0.45 * ease(flake * 4 - 3)) + 0.1 * B * wave(x / 9, y / 9, k + 6);
      paint(tone(straw, 0.12 + 0.85 * fibre - 0.3 * pull - 0.2 * (1 - ease(e / 2))));
      if (string < 0.6) { h += D * 0.35; paint(tone(rope, 0.25 + 0.35 * sin(x * 3.4))); }
      return max(0.5, h);
    }, straw);
  },
};
const bars: InsertModel = {
  id: 'bars', name: 'Steel bars', group: 'Rally stage', across: true, onEnd: true, long: 28,
  shape: (spec) => {
    const t = table(spec), { z, B, D, k } = t, pitch = 6.2 * z, r = min(2.35 * z, max(1.6, B)), hx = 1.5 * pitch + r + 1.6;
    return through(spec, hx, (x, y) => {
      const i = clamp(round(x / pitch + 0.5), -1, 2) - 0.5, lead = abs(i) > 1 ? 0.78 : 1, d = (x - i * pitch - 0.2 * sin(y / 17 + i)) / r, beam = abs((((y / 21 + 0.25) % 1) + 1) % 1 - 0.5) * 21;
      if (abs(x) > hx) return -1;
      if (abs(d) < 1) {
        const rust = 0.55 * wave(y / 8, i * 3 + d, k + 1) + 0.35 * wave(y / 2.1, i * 5 + d * 2, k + 2), worn = ease((0.62 - abs(d)) * 3), scale = ease((rust - 0.1) * 5) * (1 - 0.7 * worn), weld = abs(d) > 0.5 ? exp(-(((beam - 2.2) / 0.7) ** 2)) : 0;
        paint(tone(steel, 0.32 + 0.65 * worn - 0.45 * scale + 0.15 * rust));
        return max(0.6, B * lead - r * (1 - sqrt(1 - d * d)) * min(1, B / r) - D * 0.4 * scale + D * 0.6 * weld);
      }
      if (beam < 2.2 && abs(x) < hx - 1) { paint(tone(steel, 0.1)); return B * 0.42 - 0.2 * D * abs(wave(x / 2, y / 2, k + 3)); }
      paint(tone(steel, 0.02));
      return FLOOR;
    });
  },
};
const crossing: InsertModel = {
  id: 'crossing', name: 'Rail between planks', group: 'Rally stage', across: true, onEnd: true, long: 34,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, hx = 16.5 * z, edges = [2.9 * z, 9.3 * z, hx];
    return through(spec, hx, (x, y) => {
      const a = abs(x);
      if (a > hx) return -1;
      if (a < 1.5) { const e = 1.5 - a, shine = ease((e - 0.2) * 3), rust = wave(y / 3.4, x, k); paint(tone(steel, 0.1 + 0.85 * shine + 0.1 * rust)); return B - rolled(e, 0.5) - 0.12 * D * abs(rust); }
      const i = a < edges[1] ? 0 : 1, lo = edges[i], up = 0.75 + (B * 0.93 - 0.75) * min(1, (hx - a) / (hx - lo - (i ? 0 : 2.2 * z)));
      if (a < lo && !i) { paint(tone(steel, 0)); return max(FLOOR, B * 0.42); }
      const c = a - (lo + edges[i + 1]) / 2, w = (edges[i + 1] - lo) / 2, me = i * 2 + (x > 0 ? 1 : 0), long = 31 + 9 * E(me, 1), q = y / long + E(me, 2), n = floor(q), end = min(q - n, n + 1 - q) * long, e = min(w - abs(c) - (i ? 0 : 0.1), end - 0.3) + 0.2 * wave(y / 3, me, k + 1), bolt = hypot(c, end - 4);
      if (e < 0) { paint(tone(wood, 0)); return max(FLOOR, up - 1.4 * D - 0.3); }
      let h = up - rolled(e, 0.6) - timber(y + me * 71, c + n * 31, k + 2, D, 0.35 + 0.35 * dice(me, n, k + 3));
      if (bolt < 1.35) { h = up - (bolt < 0.95 ? 0.15 : 1) * D; paint(tone(steel, bolt < 0.95 ? 0.4 : 0)); }
      return max(0.5, h);
    });
  },
};
const bump: InsertModel = {
  id: 'speedhump', name: 'Speed hump', group: 'Rally stage', across: true, onEnd: true, long: 20,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, hx = 9.6 * z, each = 12.5 * z;
    return through(spec, hx, (x, y) => {
      if (abs(x) > hx) return -1;
      const q = y / each + E(1), n = floor(q), f = q - n, seam = min(f, 1 - f) * each, u = abs(x) / hx, light = ((n % 2) + 2) % 2, cy = (f - 0.5) * each;
      const lug = ((x * 0.55 + abs(cy) * 0.75 + 40) / 2.3) % 1, stud = lug < 0.5 ? 1 : 0, eye = max(abs(abs(x) - 5.6 * z) / 1.5, abs(cy) / 2.6), bolt = hypot(x, cy), dirt = 0.5 + 0.5 * wave(x / 5, y / 7, k);
      let h = 0.6 + (B * 0.96 - 0.6) * (1 - u ** 2.3) - D * 0.6 * (1 - stud);
      paint(tone(light ? yellow : tar, light ? 0.95 - 0.45 * dirt * (1.2 - stud) : 0.35 + 0.35 * stud - 0.2 * dirt));
      if (eye < z) { h = 0.6 + (B * 0.96 - 0.6) * (1 - u ** 2.3) + 0.2 * D; paint(tone(white, 0.95)); }
      else if (eye < 1.35 * z) { h -= 0.4 * D; paint(tone(tar, 0.1)); }
      if (bolt < 1.9 * z) { h = 0.6 + (B * 0.96 - 0.6) * (1 - u ** 2.3) - (bolt < 1.05 * z ? 0.5 : 1.3) * D; paint(tone(steel, bolt < 1.05 * z ? 0.6 : 0)); }
      if (seam < 0.45) { h -= D * 0.9; paint(tone(tar, 0)); }
      return max(0.5, h - rolled(hx - abs(x) + 0.2, 0.4));
    });
  },
};

// ==== Raid ====
const tyre: InsertModel = {
  id: 'tyre', name: 'Old tyre', group: 'Raid', long: 25,
  shape: (spec) => { const t = table(spec, 23.6), { z, B, D, k } = t, raw = heapOf([tyreThing(t, 1, 0, 0)]); return around(spec, 12 * z, 12 * z, (x, y) => { const h = raw(x, y); if (h >= 0 || hypot(x, y) > 6 * z) return h; paint(tone(earth, 0.45 + 0.5 * wave(x / 2, y / 2, k + 3))); return min(B * 0.35, 1.1) + D * 0.35 * wave(x / 2.2, y / 2.2, k + 4) + 0.15; }); },
};
const sandbags: InsertModel = {
  id: 'sandbags', name: 'Sandbags', group: 'Raid', across: true, long: 34,
  shape: (spec) => {
    const t = table(spec), { z, B, E } = t, [a, b] = spec.room, list: Thing[] = [], row = 10.2 * z;
    for (let i = -1; i < 2; i++) {
      const n = max(1, round((b - a) / (20 * z))), cuts = Array.from({ length: n + 1 }, (_, j) => a + 0.4 + ((b - a - 0.8) * (j + (j && j < n ? (E(i + 2, j) - 0.5) * 0.45 + (i ? 0.13 : -0.13) : 0))) / n);
      for (let j = 0; j < n; j++) list.push(sackThing(t, (i + 2) * 10 + j, i * row, (cuts[j] + cuts[j + 1]) / 2, 5.9 * z, (cuts[j + 1] - cuts[j]) / 2 + 0.15, B * (i ? 0.66 : 1) * (0.93 + 0.07 * E(i + 2, j + 20)), (E(i + 2, j + 30) - 0.5) * 0.08));
    }
    return through(spec, row + 7 * z, heapOf(list), THING_STUFF.sack, 1);
  },
};
const can: InsertModel = {
  id: 'jerrycan', name: 'Jerrycan', group: 'Raid', long: 20,
  shape: (spec) => {
    const t = table(spec, 27), { z, B, D, E, k } = t, turn = PI / 2 + (E(1) - 0.5) * 0.8, c = cos(turn), s = sin(turn), hx = 10.4 * z, hy = 7.2 * z, soft = min(B * 0.75, 2.4 * z);
    return around(spec, 13.5 * z, 13.5 * z, (px, py) => {
      const x = px * c + py * s, y = py * c - px * s, corner = hypot(max(0, abs(x + 1.4 * z) - hx + 2.6 * z), max(0, abs(y) - hy + 2.6 * z)), e = 2.6 * z - corner;
      const rust = ease((wave(x / 3.4, y / 3.4, k + 2) + 0.4 * wave(x / 1.2, y / 1.2, k + 3) - 0.38) * 5), dent = 0.09 * B * wave(x / 6, y / 6, k + 4), skin = () => paint(rust > 0.5 ? tone(steel, 0.12 + 0.2 * rust) : tone(green, 0.62 + 0.3 * wave(x / 5, y / 5, k + 5)));
      if (x > hx - 1.4 * z - 0.3) {
        // Three handles side by side, and the cap beside them.
        const u = x - hx + 1.4 * z, bar = min(...[-1, 0, 1].map((q) => abs(y + 1.6 * z - q * 2.7 * z))), spout = hypot((u - 1.6 * z) / (2 * z), (y - 5 * z) / (1.75 * z));
        if (spout < 1) { skin(); return B * (0.5 + 0.35 * sqrt(1 - spout * spout)) - D * (spout > 0.6 && spout < 0.75 ? 0.5 : 0); }
        if (u < 3.3 * z && abs(y + 1.6 * z) < 3.7 * z) { skin(); return bar < 0.95 * z && u < 3.1 * z ? B * 0.72 * (1 - 0.12 * (u / z / 2) ** 2) - rolled(0.95 * z - bar, 0.6) : B * 0.3; }
        if (e < 0) return -1;
      }
      if (e < 0) return -1;
      // The pressed cross with its frame, and the seam all round.
      const u = x + 1.4 * z, ex = hx - 2.5 * z, ey = hy - 1.9 * z, frame = min(ex - abs(u), ey - abs(y)), cross = abs(abs(u) * ey - abs(y) * ex) / hypot(ex, ey), press = frame > 0 ? ease((cross - 0.55 * z) / 0.6) * ease(frame / 0.7) : 0;
      skin();
      if (press > 0.8 && rust < 0.5) paint(tone(green, 0.35 + 0.2 * wave(x / 4, y / 4, k + 6)));
      return max(0.6, B * 0.97 + dent - rolled(min(e, soft), soft) * 0.92 - D * (0.95 * press + 0.3 * rust * abs(wave(x, y, k + 7))));
    }, green);
  },
};
const drum: InsertModel = {
  id: 'drum', name: 'Oil drum, half sunk', group: 'Raid', long: 18,
  shape: (spec) => {
    const t = table(spec, 28.5), { z, B, D, E, k } = t, r = max(B, 9 * z), low = B - r, hy = 13.9 * z, chord = sqrt(max(0, r * r - low * low)), tint = [blue, red, yellow][floor(E(1) * 3)];
    const dents = [0, 1, 2].map((i) => [(E(i, 1) - 0.5) * chord * 1.4, (E(i, 2) - 0.5) * 20 * z, (2.2 + 2 * E(i, 3)) * z] as const);
    return around(spec, chord + 1.5, hy + 0.6, (x, y) => {
      const e = hy - abs(y);
      if (e < 0 || abs(x) >= r) return -1;
      const chime = e < 1.25 * z ? 1 : 0, hoop = exp(-(((abs(y) - 4.6 * z) / (0.75 * z)) ** 2)), ribs = abs(y) > 6.4 * z && !chime ? 0.5 + 0.5 * cos((abs(y) * TAU) / (1.9 * z)) : 0;
      let h = low + sqrt(r * r - x * x);
      if (h < 0) return -1;
      for (const [dx, dy, w] of dents) { const q = hypot(x - dx, (y - dy) * 0.8) / w; if (q < 1) h -= 0.13 * B * (1 - q * q) ** 2 * (1 + 0.3 * cos(q * 9)); }
      const rust = wave(x / 4.2, y / 4.2, k + 2) + 0.45 * wave(x / 1.3, y / 1.3, k + 3) + 0.3 * chime - 0.12, flake = ease((rust - 0.12) * 6), hole = rust > 0.75 ? 1 : 0;
      h += D * (0.75 * hoop + 0.7 * chime + 0.25 * ribs - 0.75) - D * (0.4 * flake * (0.6 + 0.4 * abs(wave(x / 0.9, y / 0.9, k + 4))) + 0.8 * hole);
      paint(hole ? tone(steel, 0) : flake > 0.5 ? tone(steel, 0.08 + 0.35 * abs(rust - 0.4)) : tone(tint, 0.6 + 0.3 * hoop + 0.25 * wave(x / 6, y / 6, k + 5) - 0.3 * (1 - h / B)));
      return max(0.45, h);
    });
  },
};
const sandboard: InsertModel = {
  id: 'sandboard', name: 'Sand board', group: 'Raid', long: 58, high: 0.8,
  shape: (spec) => {
    const t = table(spec, 15.2), { z, B, D, E, k } = t, long = 28 * spec.size, half = 7.4 * z, bent = 0.05 + 0.16 * E(1), twist = (E(2) - 0.5) * 0.16;
    return around(spec, long + 0.5, half + 0.5, (x, y) => {
      const e = long - abs(x), a = abs(y), side = half - a, in0 = min(side, e, 0.71 * (side + e) - 1.3), b = a / z;
      if (in0 < 0) return -1;
      // The ends bend down like a shovel; between them ribs, pegs and long holes.
      const level = 0.6 + (B - 0.6) * ease((e + 0.5) / (11 * z)) * (1 - bent * (0.5 + 0.5 * cos((x / long) * 3 + E(3) * 6)) + (twist * y) / half - abs(twist)), X = x / 7.2, f = (X - floor(X) - 0.5) * 7.2, dirt = wave(x / 4, y / 4, k);
      let h = level - D * 0.75, light = 0.45;
      if (e < 12 && e > 4) { const q = max(abs(e - 8) - 1.6, b - 3); if (q < 0) { paint(tone(board, 0)); return max(0.5, level * 0.4); } if (q < 0.9) { paint(tone(board, 0.85)); return level - 0.1 * D; } }
      if (b > 6.1 || e < 1.6) { h = level - 0.15 * D; light = 0.85; }
      else if (e > 12) {
        if (abs(f) > 2.95) { h = level - 0.3 * D; light = 0.75; }
        else if (abs(b - 3.1) < 1.75 && abs(f) < 0.85) { h = level * 0.45; light = 0; }
        else { const px = (f + 2.4) / 1.6, py = (b + 0.8) / 1.6, d = hypot(px - round(px), py - round(py)) * 1.6; if (d < 0.64 && abs(abs(f) - 1.6) < 1) { h = level - 0.15 * D * d; light = 0.95; } }
      }
      // Dried mud fills the low places, elsewhere each time.
      const mud = level - 0.25 * D - 0.5 * D * (0.5 - wave(x / 1.7, y / 1.7, k + 2)) - 3 * max(0, 0.12 - wave(x / 10, y / 5, k + 1));
      if (mud > h && in0 > 0.8) { paint(tone(earth, 0.55 + 0.4 * dirt)); return max(0.5, mud); }
      paint(tone(board, light + 0.2 * dirt));
      return max(0.5, h - rolled(in0, 0.5));
    }, board);
  },
};
const crate: InsertModel = {
  id: 'crate', name: 'Crate, broken open', group: 'Raid', long: 28,
  shape: (spec) => {
    const t = table(spec, 27), { z, B, D, E, k } = t, hx = 11 * z, hy = 12.4 * z, list: Thing[] = [], side = E(1) < 0.5 ? -1 : 1;
    // Four walls of two boards seen from above, posts in the corners, and what is left of the lid.
    for (const q of [-1, 1]) {
      list.push(plank(t, 50 + q, q * (hx - 1.1 * z), 0, PI / 2, 2 * hy, 2.3 * z, B * 0.78));
      list.push(plank(t, 54 + q, 0, q * (hy - 1.1 * z), 0, 2 * hx - 3 * z, 2.3 * z, B * (q === side ? 0.55 : 0.78)));
    }
    list.push(plank(t, 60, -6.6 * z, side * -0.6 * z, PI / 2 + 0.07, 25 * z, 5 * z, B * 0.96), plank(t, 61, 6.8 * z, side * 5.4 * z, PI / 2 - 0.3 * side, 15 * z, 4.8 * z, B));
    // In the straw lie bottles.
    const bottles: Thing[] = [0, 1, 2].flatMap((i) => { const y = (i - 1) * 6.6 * z + (E(i, 2) - 0.5) * z, a = (E(i, 3) - 0.5) * 0.35, r = 1.9 * z, p = (q: number, w: number): Knot => [0.6 * z + q * z * cos(a), y + q * z * sin(a), B * 0.74 - w, w]; return rod(t, [p(-3.8, r), p(0.9, r), p(2.3, r * 0.5), p(4.4, r * 0.45)], (_x, _y, along, d) => { paint(along > 7.2 * z ? tone(sawn, 0.7) : tone(green, 0.45 + 0.6 * ease(1 - d / r))); return 0; }); });
    const heap = heapOf(list), glass = heapOf(bottles);
    return around(spec, 15 * z, 14.4 * z, (x, y) => {
      const h = heap(x, y), made = MADE, out = min(climb(x, 14 * z, 1.1), B);
      if (abs(x) < hx - 2 * z && abs(y) < hy - 2 * z) {
        const g = glass(x, y), tint = MADE, s = 1 - min(1, 2.6 * min(abs(wave((x + y) / 6, (x - y) / 0.8, k + 3)), abs(wave((x - y * 0.5) / 6, (y + x * 0.5) / 0.75, k + 4)))), fill = B * 0.3 + D * 0.7 * s;
        if (max(g, fill) > h) { if (g > fill) { paint(tint); return g; } paint(tone(straw, 0.1 + 0.85 * s)); return fill; }
      }
      paint(made);
      return h < 0 ? h : min(h, out);
    }, wood);
  },
};
const skull: InsertModel = {
  id: 'skull', name: 'Dinosaur skull', group: 'Raid', long: 34,
  shape: (spec) => {
    const t = table(spec, 27), { z, E, k } = t, size = 32 * z, raw = heapOf(skullThings(t, 0, 0, size, E(1) < 0.5 ? -1 : 1, E(2) < 0.5 ? -1 : 1));
    return around(spec, size * 0.56, size * 0.5, (x, y) => { const h = raw(x, y); if (h < 0 && hypot(x / 1.3, y) < size * 0.3) { paint(tone(THING_STUFF.sand, 0.4 + 0.4 * wave(x / 3, y / 3, k + 4))); return 0.6 + 0.2 * wave(x / 2, y / 2, k + 5); } return h; }, THING_STUFF.sand);
  },
};
const ribs: InsertModel = {
  id: 'ribs', name: 'Ribs and spine', group: 'Raid', long: 40,
  shape: (spec) => {
    const t = table(spec, 29), { z, B, D, E, k } = t, list: Thing[] = [], skin = boneSkin(t), way = E(1) < 0.5 ? -1 : 1, n = 6, bow = (E(2) - 0.5) * 3 * z, at = (i: number): Vec2 => [way * (i - (n - 1) / 2) * 5.6 * z - way * 3 * z, bow * sin(i * 0.7)];
    for (let i = 0; i < n; i++) {
      const [x, y] = at(i), w = 1.25 * z;
      list.push(t.lay(x, y, 0, 3.2 * w, (px, py) => {
        const X = abs(px) / (2.1 * w), Y = abs(py) / ((1.8 + 0.7 * X ** 3) * w);
        if (X >= 1 || Y >= 1) return -1;
        const ridge = exp(-((py / (0.55 * w)) ** 2)) * ease((1 - abs(px) / (1.8 * w)) * 2.4), pore = ease((wave(px / 1.1 + i * 5, py / 1.1, k + 3) - 0.35) * 4);
        paint(tone(bone, 0.6 + 0.35 * ridge + 0.2 * ease((X - 0.72) * 9) - 0.35 * pore - 0.3 * Y ** 4));
        return B * (0.46 + 0.32 * sqrt(1 - Y ** 2.4) + 0.22 * ridge) - D * 0.3 * pore;
      }));
      if (i === n - 1) continue;
      const long = (10.5 + 2.4 * sin((i / (n - 2)) * PI)) * z;
      for (const side of [-1, 1]) {
        const snapped = E(i, side + 3) < 0.2 ? 0.6 : 1;
        list.push(...rod(t, Array.from({ length: 8 }, (_, q): Knot => { const f = (q / 7) * snapped, r = 1.35 * z * (1.05 - 0.35 * f); return [x + way * 7.5 * z * f * f + way * f * 2.4 * z, y + side * (1.6 * z + long * sin(f * 1.35)), B * (0.62 + 0.3 * sin(PI * min(1, 0.1 + 0.7 * f)) - 0.45 * max(0, f - 0.6) ** 1.2) - r, r]; }), skin));
      }
    }
    return around(spec, 22 * z, 14.6 * z, heapOf(list), THING_STUFF.sand);
  },
};
const femur: InsertModel = {
  id: 'bone', name: 'Big bone', group: 'Raid', long: 24,
  shape: (spec) => {
    const t = table(spec, 27), { z, B, E } = t, turn = PI / 2 + (E(1) - 0.5) * 1.1, raw = heapOf(longBone({ ...t, B: max(B, 0.1) }, 0, 0, turn, 25.5 * z, 2.5 * z, 0.04 + 0.03 * E(2)));
    return around(spec, 12.5 * z, 14.6 * z, raw, THING_STUFF.sand);
  },
};
const rim: InsertModel = {
  id: 'rim', name: 'Wheel rim', group: 'Raid', long: 23,
  shape: (spec) => {
    const t = table(spec, 21.6), { z, B, D, E, k } = t, R = 10.4 * z, holes = 8, turn = E(1) * TAU, tx = (E(2) - 0.5) * 0.02, ty = (E(3) - 0.5) * 0.02;
    return around(spec, R + 0.5, R + 0.5, (x, y) => {
      const bent = R * (1 - 0.05 * max(0, cos(atan2(y, x) - turn * 3)) ** 8), d = hypot(x, y), e = bent - d;
      if (e < 0) return -1;
      const a = atan2(y, x) + turn, u = d / z, rust = wave(x / 4, y / 4, k + 1) + 0.4 * wave(x / 1.3, y / 1.3, k + 2), slot = abs((((a / TAU) * holes) % 1 + 1) % 1 - 0.5) / holes * TAU * d, bolt = hypot(u - 3.5, (abs(((((a + 0.3) / TAU) * 5) % 1 + 1) % 1 - 0.5) / 5) * TAU * 3.5);
      // Lip, deep bed, dish with round holes, hub with its nuts.
      let h = u > 8.6 ? B - rolled(min(e, u * z - 8.6 * z + 0.4), 0.9) : u > 7.4 ? B * 0.5 : B * (0.5 + 0.36 * ease((7.4 - u) / 2.2) - 0.14 * ease((3 - u) / 1.2)), light = 0.72;
      if (u > 7.4 && u < 8.6) light = 0.3;
      if (hypot(u * z - 5.9 * z, slot) < 1.15 * z) { h = B * 0.24; light = -9; }
      if (bolt < 0.85) { h += 0.7 * D; light = 0.95; } else if (bolt < 1.15) light = 0.25;
      if (u < 1.35) { h = B * 0.3; light = -9; }
      paint(light < 0 ? tone(steel, 0) : rust > 0.3 ? tone(steel, 0.12 + 0.2 * rust) : tone(white, light - 0.25 + 0.2 * rust));
      return max(0.6, h + (light > 0 ? tx * x + ty * y - D * 0.3 * ease((rust - 0.2) * 5) : 0));
    }, steel);
  },
};

// ==== Trial course ====
const ladder: InsertModel = {
  id: 'ladder', name: 'Log ladder', group: 'Trial course', across: true, long: 40,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, [a, b] = spec.room, pitch = 11.2 * z, r = max(B * 0.52, 2.9 * z), rails = [a + 5.5 * z, b - 5.5 * z], hx = 1.5 * pitch + r + 1;
    return through(spec, hx, (x, y) => {
      const i = clamp(round(x / pitch + 0.5), -1, 2) - 0.5, c = i * pitch + 0.9 * z * sin(y / 15 + E(round(i + 5)) * 6), rr = r * (0.92 + 0.08 * E(round(i + 9))), top = B * (abs(i) > 1 ? 0.86 : 1), h = roundWood(t, x - c, y, rr, round(i + 3), E(round(i + 14)) < 0.3), made = MADE, rung = h < 0 ? -1 : top - rr + h;
      const side = abs(y - rails[0]) < abs(y - rails[1]) ? 0 : 1, d = y - rails[side] - 0.4 * sin(x / 9), w = 2.5 * z, rail = abs(d) < w && abs(x) < hx - 0.6 && rung < B * 0.62 ? B * 0.62 - w * 0.6 + 0.6 * roundWood(t, d, x, w, 8 + side) : -1, tint = MADE;
      // Rope round every crossing, laid crosswise.
      const u = x - c, turns = 2.7 * z, lash = abs(d) < turns && abs(u) < rr * 0.98 ? min(abs(((abs(d + u * 0.35) / 0.95) % 1) - 0.5), 0.5) : 1;
      if (lash < 0.5) { paint(tone(rope, 0.95 - 1.1 * lash)); return top - rr + sqrt(max(0, rr * rr - u * u)) + min(0.55, 0.12 * B) * (1 - 1.6 * lash); }
      if (rung > 0.2 && rung >= rail) { paint(made); return rung; }
      if (rail > 0) { paint(tint); return rail; }
      if (abs(x) > hx - 0.9) return -1;
      paint(tone(earth, 0.4 + 0.5 * wave(x / 2.5, y / 2.5, k + 4)));
      return FLOOR + D * 0.3 * (0.5 + wave(x / 1.8, y / 1.8, k + 5));
    });
  },
};
const pipes: InsertModel = {
  id: 'pipes', name: 'Concrete pipes', group: 'Trial course', across: true, long: 34,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, [a, b] = spec.room, r = max(B, 7.4 * z), low = B * 0.94 - r, chord = sqrt(max(0, r * r - low * low)), apart = max(chord * 2 + 0.8, 15.5 * z) / 2;
    return through(spec, apart + chord + 1.5, (x, y) => {
      const i = x < 0 ? 0 : 1, d = x - (i ? apart : -apart), flip = (i + (E(1) < 0.5 ? 0 : 1)) % 2, u = flip ? b - y : y - a, collar = u < 5.2 * z ? min(1, (5.2 * z - u) / 0.7, u / 0.5 + 0.3) : 0, rr = r + min(0.75, 0.12 * B) * collar;
      if (abs(d) >= rr) { if (abs(x) > apart) return -1; paint(tone(earth, 0.2)); return FLOOR; }
      const h0 = low + sqrt(rr * rr - d * d), chip = ease((wave(x / 3.6, y / 3.6, k + 1) + 0.6 * wave(x / 1.2, y / 1.2, k + 2) - 0.55) * 5), pore = ease((wave(x / 1.25, y / 1.25, k + 3) - 0.36) * 4), stain = wave(x / 7, y / 2.6, k + 4), seam = abs(d - 0.5 * r) < 0.4 ? 1 : 0, ring = abs(((u / (9 * z)) % 1) - 0.5) * 9 * z < 0.35 && !collar ? 1 : 0;
      if (h0 < 0) { if (abs(x) > apart) return -1; paint(tone(earth, 0.2)); return FLOOR; }
      paint(tone(concrete, 0.55 + 0.35 * stain - 0.45 * pore - 0.3 * chip - 0.25 * ring));
      return max(0.5, h0 - D * (0.4 * pore + 0.7 * chip + 0.5 * ring - 0.3 * seam));
    });
  },
};
const blocks: InsertModel = {
  id: 'blocks', name: 'Stepping blocks', group: 'Trial course', across: true, long: 34,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k, lay } = t, [a, b] = spec.room, n = max(2, round((b - a) / (12.5 * z))), py = (b - a) / n, px = 11 * z, list: Thing[] = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) {
      const me = i * 10 + j, F = (q: number) => dice(me, q, k + 20), hx = px / 2 - 0.45, hy = py / 2 - 0.45, high = i === 1 ? B * (0.8 + 0.2 * ((j + floor(E(1) * 2)) % 2)) : B * (0.42 + 0.24 * ((i / 2 + j) % 2)), light = F(1);
      list.push(lay((i - 1) * px, a + (j + 0.5) * py, (F(2) - 0.5) * 0.09, hypot(hx, hy) + 0.5, (x, y) => {
        const chip = ease((wave(x / 3.3 + me * 3, y / 3.3, k + 2) - 0.2) * 4), e = min(hx - abs(x), hy - abs(y), (hx + hy - abs(x) - abs(y)) * 0.71 - 0.5) - 0.6 * chip * ease(1.5 - min(hx - abs(x), hy - abs(y)) / 2);
        if (e < 0) return -1;
        // Cast with a chamfer, and a lifting eye in a hollow on top.
        const pore = ease((wave(x / 1.3 + me, y / 1.3, k + 3) - 0.36) * 4), hollow = hypot(x, y) / z, eye = hollow < 2.1 ? 1 : 0, bar = abs(y) < 0.6 && hollow < 2 ? 1 : 0;
        paint(bar ? tone(steel, 0.25) : tone(concrete, 0.3 + 0.5 * light - 0.45 * pore + 0.25 * wave(x / 5, y / 5 + me, k + 4) + (e < 1.2 ? 0.15 : 0) - 0.5 * eye));
        return max(0.5, min(high, high - 1.1 * min(1, B / 4) + e * 1.05) - D * (0.4 * pore + 0.2 * abs(wave(x / 2.7, y / 2.7 + me, k + 5)) + (bar ? 0.15 : eye ? 1.1 : 0)));
      }));
    }
    const raw = heapOf(list);
    return through(spec, 1.5 * px + 0.5, (x, y) => { const h = raw(x, y); return h < 0 ? h : min(h, climb(x, 1.5 * px, 1.4)); });
  },
};
const mesh: InsertModel = {
  id: 'meshramp', name: 'Mesh ramp', group: 'Trial course', across: true, long: 44,
  shape: (spec) => {
    const t = table(spec), { z, B, D, E, k } = t, [a, b] = spec.room, hx = 21 * z, top = 5.5 * z, wire = min(1.1, B * 0.4), lx = 5.6 * z, ly = 3.7 * z, dent = [0, 1].map((i) => [(E(i, 2) - 0.5) * 30 * z, a + (b - a) * (0.2 + 0.6 * E(i, 3)), (4 + 4 * E(i, 4)) * z] as const);
    return through(spec, hx, (x, y) => {
      const u = abs(x), e = min(hx - u, y - a + 0.4, b - y + 0.4);
      if (hx - u < 0) return -1;
      const way = u < top ? B : 0.95 + (B - 0.95) * ((hx - u) / (hx - top)), brace = min(abs(u - top), abs(u - (hx + top) / 2)), rust = wave(x / 3.6, y / 3.6, k + 1) + 0.4 * wave(x / 1.2, y / 1.2, k + 2);
      // Something heavy has stood on it.
      const sunk = dent.reduce((q, [dx, dy, w]) => { const d = hypot(x - dx, y - dy) / w; return d < 1 ? max(q, 0.2 * B * (1 - d * d) ** 2) : q; }, 0);
      const metal = (light: number) => paint(rust > 0.28 ? tone(steel, 0.12 + 0.25 * rust) : tone(steel, light));
      if (min(e, y - a, b - y) < 1.5 || brace < 0.85) { metal(0.75); return max(0.5, way - rolled(min(e, 2), 0.3) - D * 0.15 * abs(rust)); }
      // Diamonds of stretched steel, every strand twisted to the same side.
      const p = x / lx + y / ly + E(2), q = x / lx - y / ly + E(3), n1 = abs(p - round(p)), n2 = abs(q - round(q)), d = min(n1, n2) * 2.6 * z;
      if (d < 0.62) { metal(0.55 + 0.5 * (0.62 - d)); return max(0.6, way - sunk) - 0.18 * D - 0.35 * d * min(1, D) + 0.12 * D * (p - round(p) > 0 ? 1 : -1) * E(1); }
      paint(tone(steel, 0));
      return max(FLOOR, way - sunk - wire);
    });
  },
};

/** The same thing is asked for many times over: for the drawing, the car, the pins and the solids. */
const kept = new Map<string, ModelShape>();
const keeping = (m: InsertModel): InsertModel => ({
  ...m,
  shape: (spec) => {
    const key = [m.id, spec.high, spec.size, spec.room, spec.seed, spec.rough].join();
    let made = kept.get(key);
    if (!made) { if (kept.size > 300) kept.clear(); kept.set(key, (made = m.shape(spec))); }
    return made;
  },
});
export const THING_MODELS: readonly InsertModel[] = [
  log, trunk, split, brushwood, planks, pallet, sleeper, stump,
  cobbles, kerb, slab, bale, bars, crossing, bump,
  tyre, sandbags, can, drum, sandboard, crate, skull, ribs, femur, rim,
  ladder, pipes, blocks, mesh,
].map(keeping);
