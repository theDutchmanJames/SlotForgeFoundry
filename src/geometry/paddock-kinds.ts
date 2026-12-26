// Kits for the paddock: timber shelters for cars, curved hangars, a round
// glazed tower, a viewing platform shaped as a carousel and a billboard with
// three sides. x across, y away from the front, z up. Nothing needs supports.
import { ROOF_TEXTURES, WALL_TEXTURES, WEAR_LIMITS, painted } from './building-texture.ts';
import { barRing } from './lattice.ts';
import { LETTERING, checkText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { boxFaces, dressRoof, dressRound, dressWalls, dusted } from './wall-finish.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, board, drum, half, halves, pointed, rect, ringRail, spoke, thick, tube, words } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type CarShelter = { kind: string; bays: number; bayWidth: number; depth: number; height: number; back: boolean; text: string; walls: string; roof: string; wear: number };
export const carShelter = plainKind<CarShelter>({
  kind: 'carshelter',
  title: 'Timber car shelter',
  hint: 'A row of open shelters for cars: timber frames with braces, a boarded back and a roof that falls to the back. The frames, the back and the roof print flat; the floor has a slot for the foot of every frame.',
  defaults: { kind: 'carshelter', bays: 3, bayWidth: 80, depth: 130, height: 62, back: true, text: '', walls: 'planks', roof: 'seam', wear: 0 },
  limits: { bays: [1, 10], bayWidth: [50, 130], depth: [60, 135], height: [36, 110], wear: WEAR_LIMITS },
  counts: ['bays'],
  fields: [['bays', 'Shelters'], ['bayWidth', 'Width of a shelter'], ['depth', 'Depth'], ['height', 'Height at the front'], ['back', 'A closed back'], ['walls', 'Back of', WALL_TEXTURES], ['roof', 'Roof', ROOF_TEXTURES], ['wear', 'Wear'], ['text', 'Name on the front beam']],
  check: (t) => checkText(t.text, 'The name'),
  footprint: (t) => { const k = detailScale(); return [-5 * k, -Math.max(7 * k, 4 * k + thick(1.6) + LETTERING.depth + 0.2), t.bays * t.bayWidth + 5 * k, t.depth + 5 * k]; },
  parts(t) {
    const k = detailScale(), w = t.bayWidth, D = t.depth, H = t.height, f = thick(3), m = thick(3.4, 2), b = thick(2.6, 1.6), fall = D * 0.09, slot = f * 0.6, r = thick(2.4), last = t.bays - 1;
    // The underside of the roof at y, and the way up from it.
    const at = (y: number) => H - (fall * y) / D, L = Math.hypot(D, fall), up: Vec3 = [0, fall / L, D / L], down: Vec3 = [0, D / L, -fall / L];
    const list: PlainPart[] = [];
    for (let i = 0; i <= t.bays; i++) {
      const x = i === 0 ? 0.1 : i > last ? t.bays * w - m - 0.1 : i * w - m / 2;
      list.push({
        id: 'frame-' + (i + 1), name: 'Frame ' + (i + 1), role: 'frame', pose: LEFT, apart: [(i - t.bays / 2) * 8, 0, 8],
        make: (T) => {
          const y1 = D - 3 * k - m, beam = 4.5 * k, z0 = f - slot + 0.1, knee = Math.min(D * 0.22, H * 0.4), under = (y: number) => at(y) - beam;
          const rings: Ring[] = [rect(0, z0, m, at(m)), rect(y1 - m, z0, y1, at(y1)), [[-4 * k, under(-4 * k)], [y1, under(y1)], [y1, at(y1)], [-4 * k, at(-4 * k)]]];
          rings.push(barRing([m / 2, under(0) - knee], [knee, under(knee) + b / 2], b), barRing([y1 - m / 2, under(y1) - knee], [y1 - knee, under(y1 - knee) + b / 2], b));
          // A rail along the side with a brace under it.
          const rail = f + (H - f) * 0.3;
          rings.push(rect(m / 2, rail, y1 - m / 2, rail + b), barRing([D * 0.5, rail + b / 2], [y1 - m / 2, f + b], b), barRing([D * 0.5, rail + b / 2], [m / 2, f + b], b));
          return T.sweep(T.own(T.wasm.CrossSection.union(rings.map((q) => T.poly(q)))), Y, Z, O, X, x, x + m);
        },
      });
    }
    for (let i = 0; i < t.bays; i++) {
      const x0 = i * w, x1 = x0 + w - 0.2, n = ' ' + (i + 1), away = (i - last / 2) * 8;
      const slots = (T: Tools) => [0, m, D - 3 * k - 2 * m].filter((_, j) => j !== 1).flatMap((y) => [i, i + 1].map((j) => { const x = j === 0 ? 0.1 : j > last ? t.bays * w - m - 0.1 : j * w - m / 2; return T.box(x - 0.15, y - 0.15, f - slot, x + m + 0.15, y + m + 0.15, f + 1); }));
      list.push({
        id: 'floor-' + (i + 1), name: 'Floor' + n, role: 'buildingBase', pose: 'up', apart: [away, 0, -10],
        make: (T) => T.minus(T.box(i ? x0 : -1.5 * k, -3 * k, 0, i < last ? x1 : x1 + 1.5 * k, D, f), ...slots(T)),
      });
      if (t.back)
        list.push({
          id: 'back-' + (i + 1), name: 'Back' + n, role: 'wall', pose: REAR, apart: [away, 16, 0],
          make: (T) => {
            const y0 = D - 3 * k + 0.1, s = thick(2), top = at(D) - 0.2, joints: Manifold[] = [];
            for (let z = f + 7 * k; z < top - 2 * k; z += 7 * k) joints.push(T.box(x0 - 1, y0 + s - 0.5, z - 0.25, x1 + 1, y0 + s + 1, z + 0.25));
            const plate = T.box(x0, y0, f + 0.05, x1, y0 + s, top);
            return t.walls === 'planks' && !t.wear ? T.minus(plate, ...joints) : dressWalls(T, plate, t.walls, { thick: s, wear: t.wear }, [boxFaces('shelter', x0, y0, x1, y0 + s, [f + 0.05, top])[2]]);
          },
        });
      list.push({
        id: 'roof-' + (i + 1), name: 'Roof' + n, role: 'roof', pose: up, apart: [away, 0, 26],
        make: (T) => {
          // Sheets with raised seams that run with the fall.
          const a = i ? x0 : -5 * k, c = i < last ? x1 : x1 + 5 * k, o: Vec3 = [0, 0, H + 0.05], from = -6 * k, to = L + 4 * k, count = Math.max(2, Math.round((c - a) / (9 * k))), p = (c - a) / count;
          const seams = Array.from({ length: count }, (_, j) => T.sweep(rect(a + (j + 0.5) * p - 0.5 * k - 0.2, from, a + (j + 0.5) * p + 0.5 * k + 0.2, to), X, down, o, up, r - 0.1, r + 0.9 * k));
          const sheet = T.sweep(rect(a, from, c, to), X, down, o, up, 0, r), zt = o[2] + up[2] * r, yt = up[1] * r;
          return t.roof === 'seam' ? T.union(sheet, ...seams) : dressRoof(T, sheet, t.roof, { thick: r, wear: t.wear }, { dir: [0, -1], t: fall / D, eave: [a, yt + to * down[1]], topAt: (_x, y) => zt - (fall / D) * (y - yt) });
        },
      });
      list.push({
        id: 'beam-' + (i + 1), name: 'Front beam' + n, role: 'door', pose: FRONT, apart: [away, -14, 14],
        make: (T) => { const s = thick(1.6), y = -4 * k - s - 0.1; return board(T, [x0, H - 9 * k, x1, H - 0.4], y, s, t.text, true); },
      });
    }
    return list;
  },
  about: (t, fmt) => 'A row of ' + t.bays + ' timber shelter' + (t.bays > 1 ? 's' : '') + ', ' + fmt(t.bays * t.bayWidth) + ' mm wide, ' + fmt(t.depth) + ' mm deep and ' + fmt(t.height) + ' mm high at the front.',
  printing: 'Every part prints flat, without supports.',
  steps: (t) => ['Glue the floors side by side.', 'Stand each frame in its slots, the higher end to the front.', ...(t.back ? ['Glue the back boards behind the frames.'] : []), 'Glue the front beams to the ends of the frames, then the roof on top.'],
});

type Hangar = { kind: string; width: number; height: number; bays: number; bayLength: number; doors: string; text: string; walls: string; ribs: boolean; wear: number; count: number; pockets: boolean };
/** The front of a hangar: its opening, and with more than two leaves or pockets the rails they run in, a track for each leaf of a side. */
function hangarFront(t: Hangar) {
  const k = detailScale(), W = t.width, big = t.doors !== 'none' && (t.count > 2 || t.pockets), dw = W * (big ? 0.68 : 0.56), x0 = (W - dw) / 2, m = t.count / 2, d = thick(2), track = d + 0.4 + Math.max(0.9, 0.9 * k), deep = m * track + k, skin = thick(1.8), leaf = dw / t.count + (m > 1 ? 0.8 * k : 0);
  // How far the rails reach: over the leaves pushed all the way open, and the pocket round them.
  const end = x0 - leaf - 2 * k - (t.pockets ? thick(2) : 0);
  return { big, dw, x0, m, d, track, deep, skin, leaf, end };
}
/** The doors of a wide hangar: leaves behind each other in rails, a guide over them and, if asked for, a pocket at each side. */
function slidingDoors(t: Hangar, dh: number): PlainPart[] {
  const k = detailScale(), W = t.width, { dw, x0, m, d, track, deep, skin, leaf, end } = hangarFront(t), list: PlainPart[] = [], f = thick(2.4), slot = Math.min(0.8, f * 0.4), z0 = f - slot + 0.05, low = dh - 2 * k, z1 = dh + 0.6 * k, high = dh + 5 * k, front = -deep - skin, e = thick(2), open = t.doors === 'open' ? 1 : t.doors === 'ajar' ? 0.4 : 0;
  // The way of leaf j of a side, 0 the one that meets the other side: the outermost runs next to the wall.
  const way = (j: number) => { const y1 = -k - 0.3 - (m - 1 - j) * track; return [y1 - d, y1] as const; };
  const ways = (T: Tools, a: number, b: number) => Array.from({ length: m }, (_, j) => { const [p, q] = way(j); return T.box(end - 9, p - 0.2, a, W - end + 9, q + 0.2, b); });
  for (const [c, cut] of halves(end, W - end).entries()) {
    const h = half(halves(end, W - end), c), n = halves(end, W - end).length;
    list.push({
      id: 'rails' + h.id, name: 'Door rails' + h.name, role: 'buildingBase', pose: 'up', apart: [(c - (n - 1) / 2) * 16, -30, -12],
      make: (T) => T.own(T.minus(T.box(end, front - 4 * k, 0, W - end, -0.05, f), ...ways(T, f - slot, f + 1), T.box(end - 1, front - 5 * k, f - 0.4 * k, W - end + 1, front - 3 * k, f + 1)).intersect(T.box(c ? cut[0] + 0.05 : end - 9, -999, -1, c < n - 1 ? cut[1] - 0.05 : W - end + 9, 9, 99))),
    });
  }
  const tops = halves(end, W - end, 0.55);
  tops.forEach((cut, c) => { const h = half(tops, c); list.push({
    id: 'guide' + h.id, name: 'Top guide' + h.name, role: 'wall', pose: 'down', apart: [(c - (tops.length - 1) / 2) * 16, -30, 16],
    make: (T) => {
      // Upside down its grooves are open; brackets along its face, wide at the top.
      const ribs: Manifold[] = [], n = Math.round((W - 2 * end) / (16 * k));
      for (let j = 0; j <= n; j++) { const x = end + 1.2 * k + (j * (W - 2 * end - 2.4 * k)) / n; ribs.push(T.box(x - 0.8 * k, front - 0.8 * k, low + 1.2 * k, x + 0.8 * k, front + 0.1, high)); }
      const signed = t.text ? [T.box((W - Math.min(W * 0.5, 170)) / 2 - 0.3, front - 9, low - 1, (W + Math.min(W * 0.5, 170)) / 2 + 0.3, front, high + 1)] : [];
      return T.own(T.union(T.minus(T.box(end, front, low, W - end, -0.05, high), ...ways(T, low - 1, z1 + 0.6)), T.minus(T.union(...ribs, T.box(end, front - 0.8 * k, high - 1.6 * k, W - end, front + 0.1, high)), ...signed)).intersect(T.box(c ? cut[0] + 0.05 : end - 9, -999, -1, c < tops.length - 1 ? cut[1] - 0.05 : W - end + 9, 9, 999)));
    },
  }); });
  for (const q of [-1, 1]) for (let j = 0; j < m; j++) {
    const name = 'Door leaf, ' + (q < 0 ? 'left' : 'right') + (m > 1 ? ' ' + (j + 1) : '');
    list.push({
      id: 'door-' + (q < 0 ? 'a' : 'b') + (m > 1 ? '-' + (j + 1) : ''), name, role: 'door', pose: FRONT, apart: [q * (10 + j * 5), -20 - (m - j) * 6, 0],
      make: (T) => {
        // From the middle out: shut, or as far open as the outermost goes, the others showing an edge.
        const shut = (j * dw) / t.count + 0.05, away = dw / 2 + 1 * k - (m - 1 - j) * 1.6 * k, from = shut + (away - shut) * open, [y0, y1] = way(j), a = q > 0 ? W / 2 + from : W / 2 - from - leaf, b = a + leaf - 0.1, w = 2.6 * k, bar = thick(1.1, 0.8), foot = z0 + w + slot, mid = z0 + (z1 - z0) * 0.6, r = 0.55 * k + 0.15, cuts: Manifold[] = [];
        // Sheets with upright ribs below, panes over them.
        const n = Math.max(3, Math.round((leaf - 2 * w) / (4.4 * k))), p = (b - a - 2 * w) / n;
        for (let i = 0; i < n; i++) cuts.push(T.box(a + w + i * p + 0.2 * p, y0 - 1, foot, a + w + (i + 1) * p - 0.2 * p, y0 + r, mid - w * 0.5));
        const cols = Math.max(2, Math.round((leaf - 2 * w) / (9 * k))), rows = 3, u = (b - a - 2 * w + bar) / cols, v = (z1 - 3.4 * k - mid - w * 0.5 + bar) / rows;
        for (let c = 0; c < cols; c++) for (let g = 0; g < rows; g++) cuts.push(T.box(a + w + c * u, y0 - 1, mid + w * 0.5 + g * v, a + w + (c + 1) * u - bar, y1 + 1, mid + w * 0.5 + (g + 1) * v - bar));
        const plate = T.minus(T.box(a, y0, z0, b, y1, z1), ...cuts), brace = T.own(T.sweep(T.own(T.poly(q > 0 ? barRing([a + w, mid], [b - w, foot], thick(1.8, 1.2)) : barRing([a + w, foot], [b - w, mid], thick(1.8, 1.2))).intersect(T.poly(rect(a + w - 0.2, foot - 0.2, b - w + 0.2, mid)))), X, Z, O, Y, y0, y1 - 0.3));
        // A wicket in the leaf at the middle, drawn on its sheets.
        const x = q > 0 ? a + w + 1.4 * k : b - w - 1.4 * k - 13 * k, wicket = j || q < 0 || leaf < 26 * k ? [] : [T.minus(T.box(x, y0, foot - 0.2, x + 13 * k, y1 - 0.3, mid - w * 0.5 - 0.2), T.minus(T.box(x + 1 * k, y0 - 1, foot + 0.8 * k, x + 12 * k, y0 + 0.4, mid - w * 0.5 - 1.2 * k), T.box(x + 1.6 * k, y0 - 2, foot + 1.4 * k, x + 11.4 * k, y1, mid - w * 0.5 - 1.8 * k))), painted(T.own, T.box(x + 9 * k, y0, foot + 16 * k, x + 10.4 * k, y0 + 1, foot + 18.4 * k), 'trim')];
        return T.union(plate, ...(wicket.length ? wicket : [brace]));
      },
    });
  }
  if (t.pockets)
    for (const q of [-1, 1]) {
      // A screen of sheets in front of the open leaves and one across their end, between the rails and the guide.
      const side = q < 0 ? 'left' : 'right', lo = f + 0.05, hi = low - 0.05, x1 = x0 - 0.6 * k, a = q < 0 ? end : W - x1, b = q < 0 ? x1 : W - end, kind = t.walls === 'boards' ? 'boxprofile' : t.walls, faces = boxFaces('pocket', a, front, b, -0.1, [lo, hi]), y1 = front + skin - 0.25;
      list.push({
        id: 'pocket-' + side, name: 'Door pocket, ' + side, role: 'wall', pose: FRONT, apart: [q * 26, -38, 0],
        make: (T) => {
          const n = Math.max(2, Math.round((x1 - end) / (13 * k))), w = 1.8 * k, o = 0.8 * k, body = dressWalls(T, T.box(a, front, lo, b, y1, hi), kind, { thick: y1 - front, wear: t.wear }, [faces[0]]);
          const frame = [...Array.from({ length: n + 1 }, (_, j) => a + (j * (b - a - w)) / n).map((x) => T.box(x, front - o, lo, x + w, y1 - 0.2, hi)), ...[lo, (lo + hi) / 2 - w / 2, hi - w].map((z) => T.box(a, front - o, z, b, y1 - 0.2, z + w))];
          return dusted(T.own, T.wasm, T.union(body, painted(T.own, T.union(...frame), 'trim')));
        },
      });
      list.push({
        id: 'pocketend-' + side, name: 'End of the door pocket, ' + side, role: 'wall', pose: q < 0 ? LEFT : RIGHT, apart: [q * 40, -30, 0],
        make: (T) => dressWalls(T, q < 0 ? T.box(a, y1 + 0.05, lo, a + e, -0.1, hi) : T.box(b - e, y1 + 0.05, lo, b, -0.1, hi), kind, { thick: e, wear: t.wear }, [faces[q < 0 ? 3 : 1]]),
      });
    }
  return list;
}
export const hangar = plainKind<Hangar>({
  kind: 'hangar',
  title: 'Curved hangar',
  hint: 'A hangar with a curved roof down to the ground, in as many lengths as you like. The lengths print standing on their ends, so the curve comes out smooth; the front, its sliding doors and the back print flat. With more than two leaves the doors run behind each other in rails, for a wide hangar; pockets at the sides take them in when they are open.',
  defaults: { kind: 'hangar', width: 180, height: 82, bays: 2, bayLength: 90, doors: 'open', text: 'HANGAR 1', walls: 'boards', ribs: true, wear: 0, count: 2, pockets: false },
  limits: { width: [80, 520], height: [40, 130], bays: [1, 8], bayLength: [40, 135], wear: WEAR_LIMITS, count: [2, 8] },
  counts: ['bays', 'count'],
  fields: [['width', 'Width'], ['height', 'Height'], ['bays', 'Lengths'], ['bayLength', 'A length'], ['doors', 'Sliding doors', [['open', 'Open'], ['ajar', 'Ajar'], ['shut', 'Closed'], ['none', 'None']]], ['count', 'Door leaves', undefined, ['doors', 'open', 'ajar', 'shut']], ['pockets', 'Pockets for the doors at the sides', undefined, ['doors', 'open', 'ajar', 'shut']], ['walls', 'End walls', WALL_TEXTURES], ['wear', 'Wear'], ['ribs', 'Ribs on the curved roof'], ['text', 'Lettering over the doors']],
  check: (t) => { checkText(t.text, 'The lettering'); if (t.height > t.width * 0.75) throw Error('Curved hangar: at most three quarters as high as it is wide.'); if (t.count % 2) throw Error('Curved hangar, door leaves: 2, 4, 6 or 8.'); },
  footprint: (t) => { const k = detailScale(), { big, deep, skin, end } = hangarFront(t); if (big) return [Math.min(-1, end - 1), -deep - skin - 6 * k, Math.max(t.width, t.width - end) + 1, t.bays * t.bayLength + 4 * k]; return [-1, -9 * k, t.width + 1, t.bays * t.bayLength + 4 * k]; },
  parts(t) {
    const k = detailScale(), W = t.width, H = t.height, s = thick(2.4), long = t.bays * t.bayLength, foot = H * 0.22, arcs = W > 260.5 * k ? 96 : 48, { big, dw, x0, deep, skin } = hangarFront(t);
    /** The curve, `inset` inside its outside: upright at the foot, then half an ellipse. */
    const arch = (inset: number, low = 0): Ring => [[W - inset, low], ...Array.from({ length: arcs + 1 }, (_, j): Vec2 => { const a = (j * Math.PI) / arcs; return [W / 2 + (W / 2 - inset) * Math.cos(a), foot + (H - foot - inset) * Math.sin(a)]; }), [inset, low]];
    const cuts = halves(0, W), list: PlainPart[] = [], aside = (c: number) => (c - (cuts.length - 1) / 2) * 16, tagOf = (c: number) => (cuts.length === 1 ? '' : cuts.length === 2 ? (c ? ', right' : ', left') : ', ' + (c + 1) + ' of ' + cuts.length);
    for (let i = 0; i < t.bays; i++) for (const [c, [a, b]] of cuts.entries()) {
      const h = half(cuts, c), y0 = i * t.bayLength + 0.05, y1 = (i + 1) * t.bayLength - 0.05;
      list.push({
        id: 'shell-' + (i + 1) + h.id, name: 'Curved roof, length ' + (i + 1) + tagOf(c), role: 'roof', pose: REAR, apart: [aside(c), i * 12, 12],
        make: (T) => {
          const ring = T.own(T.own(T.poly(arch(0)).subtract(T.poly(arch(s, -1)))).intersect(T.poly(rect(a, -1, b, H + 1))));
          const outer = T.own(T.poly(arch(-1)).subtract(T.poly(arch(0.5, -1)))), shell = T.sweep(ring, X, Z, O, Y, y0, y1), pitch = (W > 260.5 * k ? 12 : 9) * k, joints: Manifold[] = [];
          for (let y = y0 + pitch; y < y1 - 3; y += pitch) joints.push(T.sweep(outer, X, Z, O, Y, y - 0.3, y + 0.3));
          return t.ribs ? T.minus(shell, ...joints) : shell;
        },
      });
    }
    // A wide one has a ventilator along the ridge of each length, its foot cut to the curve.
    if (big && W > 260.5 * k)
      for (let i = 0; i < t.bays; i++)
        list.push({
          id: 'vent-' + (i + 1), name: 'Ridge ventilator ' + (i + 1), role: 'roof', pose: REAR, apart: [0, i * 12, 26],
          make: (T) => {
            const e = 9 * k, y = (i + 0.5) * t.bayLength, far = t.bayLength * 0.32, at = (x: number) => foot + (H - foot) * Math.sqrt(1 - (x / (W / 2)) ** 2) + 0.12, top = H + 6 * k, base = Array.from({ length: 17 }, (_, j): Vec2 => { const x = -e + (j * e) / 8; return [W / 2 + x, at(x)]; });
            const box = T.sweep([...base, [W / 2 + e, top], [W / 2 + e + 2 * k, top], [W / 2 + e + 2 * k, top + 1.2 * k], [W / 2, top + 5 * k], [W / 2 - e - 2 * k, top + 1.2 * k], [W / 2 - e - 2 * k, top], [W / 2 - e, top]], X, Z, O, Y, y - far, y + far);
            // Louvres along both sides.
            const slats = [1.6, 3.4].flatMap((z) => [-1, 1].map((q) => T.sweep([[W / 2 + q * (e - 0.9 * k), H + z * k], [W / 2 + q * (e + 1), H + z * k], [W / 2 + q * (e + 1), H + (z + 0.8) * k], [W / 2 + q * (e - 0.9 * k), H + (z + 0.8) * k]], X, Z, O, Y, y - far - 1, y + far + 1)));
            return T.minus(box, ...slats);
          },
        });
    // The ends stand inside the curve, their faces flush with it.
    const room = 0.25, wall = thick(2.4), dh = Math.min(H * 0.66, H - 22 * k), x1 = (W + dw) / 2;
    const end = (T: Tools, y0: number, y1: number, a: number, b: number) => T.sweep(T.own(T.poly(arch(s + room)).intersect(T.poly(rect(a, -1, b, H)))), X, Z, O, Y, y0, y1);
    for (const [c, [a, b]] of cuts.entries()) {
      const h = half(cuts, c), tag = tagOf(c);
      list.push({
        id: 'front' + h.id, name: 'Front' + tag, role: 'wall', pose: FRONT, apart: [aside(c), -16, 0],
        make: (T) => {
          const joints: Manifold[] = [];
          for (let x = W / 2 - Math.floor(W / 2 / (8 * k)) * 8 * k; x < W; x += 8 * k) joints.push(T.box(x - 0.25, -1, -1, x + 0.25, 0.5, H));
          const bare = end(T, 0, wall, a, b), door = T.box(x0, -1, -1, x1, wall + 1, dh), high = H - s - room;
          const face = t.walls === 'boards' && !t.wear ? T.minus(bare, door, ...joints) : T.minus(dressWalls(T, bare, t.walls, { thick: wall, wear: t.wear }, [{ ...boxFaces('hangar', 0, 0, W, long, [0, high])[0], keep: [[x0, -1, x1, dh]] }]), door);
          if (big) return dusted(T.own, T.wasm, face);
          // The rail the doors slide on.
          const rail = T.own(painted(T.own, T.box(W * 0.12, -1.2 * k, dh + 1 * k, W * 0.88, 0.6, dh + 4 * k), 'trim').intersect(end(T, -9, 9, a, b)));
          // A groove shut in behind the rail would print as a hollow.
          return dusted(T.own, T.wasm, T.union(face, rail));
        },
      });
      list.push({
        id: 'back' + h.id, name: 'Back' + tag, role: 'wall', pose: REAR, apart: [aside(c), t.bays * 12 + 16, 0],
        make: (T) => {
          // In a wide one as many as leaves the cuts between two windows.
          const n = big && cuts.length > 2 ? (cuts.length === 3 ? 8 : 14) : Math.max(2, 2 * Math.round(W / (90 * k))), p = (W * 0.7) / n, panes: Manifold[] = [], frames: Manifold[] = [];
          for (let j = 0; j < n; j++) {
            const x = W * 0.15 + (j + 0.5) * p, wide = p * 0.62, z0 = H * 0.32, z1 = H * 0.56, bar = thick(1, 0.8);
            frames.push(T.box(x - wide / 2 - 1.4 * k, long - 0.1, z0 - 1.4 * k, x + wide / 2 + 1.4 * k, long + 0.9 * k, z1 + 1.4 * k));
            for (const q of [0, 1, 2]) panes.push(T.box(x - wide / 2 + (q * wide) / 3 + bar / 2, long - wall - 1, z0, x - wide / 2 + ((q + 1) * wide) / 3 - bar / 2, long + 2 * k, (z0 + z1) / 2 - bar / 2), T.box(x - wide / 2 + (q * wide) / 3 + bar / 2, long - wall - 1, (z0 + z1) / 2 + bar / 2, x - wide / 2 + ((q + 1) * wide) / 3 - bar / 2, long + 2 * k, z1));
          }
          const inside = T.box(a, long - 9, 0, b, long + 9, H);
          const plain = end(T, long - wall, long, a, b), windows = Array.from({ length: n }, (_, j): [number, number, number, number] => { const u = W * 0.85 - (j + 0.5) * p, h = p * 0.31 + 1.4 * k; return [u - h, H * 0.32 - 1.4 * k, u + h, H * 0.56 + 1.4 * k]; });
          const dressed = t.walls === 'boards' && !t.wear && !big ? plain : dressWalls(T, plain, t.walls, { thick: wall, wear: t.wear }, [{ ...boxFaces('hangar', 0, 0, W, long, [0, H - s - room])[2], keep: windows }]);
          return T.minus(T.union(dressed, T.own(painted(T.own, T.union(...frames), 'trim').intersect(inside))), ...panes);
        },
      });
    }
    if (big) list.push(...slidingDoors(t, dh));
    else if (t.doors !== 'none')
      for (const q of [0, 1])
        list.push({
          id: 'door-' + 'ab'[q], name: 'Sliding door, ' + (q ? 'right' : 'left'), role: 'door', pose: FRONT, apart: [q ? 10 : -10, -30, 0],
          make: (T) => {
            const wide = dw / 2 + 0.5 * k, d = thick(2), y = -1.4 * k - d, open = t.doors === 'shut' ? 0 : Math.min(dw * 0.3, (W - dw) / 2 - 3 * k) * (t.doors === 'ajar' ? 0.35 : 1), a = q ? W / 2 + 0.1 + open : W / 2 - 0.1 - open - wide, b = a + wide, z1 = dh + 0.6 * k, e = 2.4 * k;
            const leaf = T.box(a, y, 0.3, b, y + d, z1), mid = z1 * 0.52, bar = thick(1.2, 0.8);
            const lower = T.box(a + e, y - 1, e, b - e, y + 0.6 * k, mid - e / 2), panes = [0, 1, 2].map((j) => { const p = (wide - 2 * e) / 3; return T.box(a + e + j * p + bar / 2, y - 1, mid + e / 2, a + e + (j + 1) * p - bar / 2, y + d + 1, z1 - e); });
            const brace = T.own(T.sweep(T.own(T.poly(barRing([a + e, e], [b - e, mid - e / 2], thick(1.6))).intersect(T.poly(rect(a + e - 0.1, e - 0.1, b - e + 0.1, mid - e / 2 + 0.1)))), X, Z, O, Y, y, y + d));
            const made = T.union(T.minus(leaf, lower, ...panes), brace);
            return t.doors === 'ajar' ? dusted(T.own, T.wasm, made) : made;
          },
        });
    if (t.text)
      list.push({
        id: 'sign', name: 'Sign', role: 'door', pose: FRONT, apart: [0, -30, 20],
        make: (T) => { const z0 = big ? dh - 1.4 * k : dh + 5 * k, z1 = big ? z0 + 15 * k : Math.min(z0 + 13 * k, H - s - 5 * k), wide = Math.min(W * 0.5, 170); return board(T, [(W - wide) / 2, z0, (W + wide) / 2, z1], (big ? -deep - skin : 0) - thick(1.6) - 0.05, thick(1.6), t.text, true); },
      });
    return list;
  },
  about: (t, fmt) => 'A hangar with a curved roof, ' + fmt(t.width) + ' mm wide, ' + fmt(t.height) + ' mm high and ' + fmt(t.bays * t.bayLength) + ' mm long.',
  printing: 'The lengths of the roof print standing on an end, the rest flat; no supports.',
  steps: (t) => [
    'Glue the lengths of the roof end to end.', ...(halves(0, t.width).length > 1 ? ['Join the halves along the ridge first.'] : []), 'Glue the front and the back inside the ends of the curve.',
    ...(hangarFront(t).big
      ? ['Glue the door rails in front of the opening, level with the ground' + (t.pockets ? ', and the pockets on their ends' : '') + '.', 'Stand the door leaves in their grooves, then glue the top guide on the front' + (t.pockets ? ' and the pockets' : '') + '; the leaves can go on sliding.']
      : t.doors !== 'none' ? ['Glue the sliding doors under the rail on the front.'] : []), ...(hangarFront(t).big && t.width > 260.5 * detailScale() ? ['Glue the ventilators along the ridge, one on each length.'] : []), ...(t.text ? ['Glue the sign ' + (hangarFront(t).big ? 'on the top guide.' : 'over the rail.')] : []),
  ],
});

type RoundTower = { kind: string; width: number; storeys: number; height: number; deck: number; text: string; walls: string; wear: number };
export const roundTower = plainKind<RoundTower>({
  kind: 'roundtower',
  title: 'Round glazed tower',
  hint: 'A round tower with tall windows, a deck with a railing all round and a glazed lookout under a pointed roof. Every storey prints standing: the windows have pointed heads, so nothing hangs in the air.',
  defaults: { kind: 'roundtower', width: 84, storeys: 2, height: 54, deck: 16, text: 'CONTROL', walls: 'plain', wear: 0 },
  limits: { width: [44, 100], storeys: [1, 5], height: [34, 90], deck: [8, 20], wear: WEAR_LIMITS },
  counts: ['storeys'],
  fields: [['width', 'Width of the tower'], ['storeys', 'Storeys under the deck'], ['height', 'Height of a storey'], ['deck', 'Deck reaches out'], ['walls', 'Walls', WALL_TEXTURES], ['wear', 'Wear'], ['text', 'Lettering over the door']],
  check: (t) => checkText(t.text, 'The lettering'),
  footprint: (t) => { const o = t.deck, k = detailScale(); return [-o, -o - 1 * k, t.width + o, t.width + o + 1 * k]; },
  feet: (t) => { const e = 4 * detailScale(); return [rect(-e, -e - 6 * detailScale(), t.width + e, t.width + e)]; },
  parts(t) {
    const k = detailScale(), R = t.width / 2, c: Vec2 = [R, R], s = thick(2.4), H = t.height, base = thick(4), n = Math.max(6, 2 * Math.round((Math.PI * R) / (22 * k))), step = 360 / n, wide = Math.min(((2 * Math.PI * R) / n) * 0.56, 16 * k), edge = Math.max(1.3, 1.2 * k), out = R + t.deck, lip = 1.2 * k + 0.4, list: PlainPart[] = [];
    list.push({ id: 'base', name: 'Base', role: 'buildingBase', pose: 'up', apart: [0, 0, -12], make: (T) => T.union(drum(T, c, R + 4 * k, R + 4 * k, 0, base), drum(T, c, R - s - 0.2, R - s - 0.2, base - 0.1, base + lip), T.box(R - 9 * k, -9 * k, 0, R + 9 * k, R - s - 4, base * 0.6)) });
    for (let i = 0; i < t.storeys; i++) {
      const z0 = base + i * H + 0.05, z1 = base + (i + 1) * H;
      list.push({
        id: 'storey-' + (i + 1), name: 'Storey ' + (i + 1), role: 'wall', pose: 'up', apart: [0, 0, i * 14],
        make: (T) => {
          const door = i === 0, holes = Array.from({ length: n }, (_, j) => j * step).map((a, j) => (door && !j ? pointed(T, c, a, R - s - 2, R + 9, 20 * k, z0 - 1, z0 + Math.min(44 * k, H - 6 * k)) : pointed(T, c, a, R - s - 2, R + 9, wide, z0 + H * 0.24, z1 - Math.max(5.5 * k, H * 0.12))));
          // Pilasters between the windows, a band at the foot and the head: the head's band slopes out, to print standing.
          const pilasters = Array.from({ length: n }, (_, j) => spoke(T, c, (j + 0.5) * step, R - s / 2, R + 1 * k, 4 * k, z0, z1));
          const foot = drum(T, c, R + 1 * k, R + 1 * k, z0, z0 + 4 * k, 96), head = T.union(drum(T, c, R - 0.1, R + 1.2 * k, z1 - 4.8 * k, z1 - 3 * k, 96), drum(T, c, R + 1.2 * k, R + 1.2 * k, z1 - 3 * k, z1, 96));
          const trim = painted(T.own, T.minus(T.union(foot, head, ...pilasters), drum(T, c, R - s / 2, R - s / 2, z0 - 1, z1 + 1)), 'trim');
          const open = Array.from({ length: n }, (_, j) => (door && !j ? { angle: 0, wide: 20 * k, z: [z0 - 1, z0 + Math.min(44 * k, H - 6 * k)] as const } : { angle: j * step, wide, z: [z0 + H * 0.24, z1 - Math.max(5.5 * k, H * 0.12)] as const }));
          return dusted(T.own, T.wasm, T.minus(T.union(dressRound(T, tube(T, c, R, R - s, z0, z1, 96), t.walls, { thick: s, wear: t.wear }, c, R, [z0 + 4 * k, z1 - 4.8 * k], open), trim), ...holes));
        },
      });
      list.push({
        id: 'glazing-' + (i + 1), name: 'Window frames, storey ' + (i + 1), role: 'frame', pose: 'up', apart: [0, 0, i * 14 + 7],
        // A ring of bars inside the wall: an upright in the middle of every window, two hoops.
        make: (T) => {
          const ro = R - s - 0.25, ri = ro - thick(1.6), a0 = i ? 0 : 1, ring = (a: number, b: number) => tube(T, c, ro, ri, a, b, 96), cut = i ? [] : [spoke(T, c, 0, 0, R, 2 * ri * Math.sin((step * Math.PI) / 360) - thick(3), z0 - 1, z0 + 46 * k)];
          const bars = Array.from({ length: n }, (_, j) => j).filter((j) => j >= a0).map((j) => spoke(T, c, j * step, ri + 0.05, ro - 0.1, thick(1.4), z0 + lip + 0.3, z1 - lip - 0.5));
          const posts = Array.from({ length: n }, (_, j) => spoke(T, c, (j + 0.5) * step, ri + 0.05, ro - 0.1, thick(3), z0 + lip + 0.3, z1 - lip - 0.5));
          return T.minus(T.union(ring(z0 + lip + 0.2, z0 + lip + 0.2 + 3 * k), ring(z0 + H * 0.56, z0 + H * 0.56 + thick(1.4)), ring(z1 - lip - 0.4 - 2 * k, z1 - lip - 0.4), ...bars, ...posts), ...cut);
        },
      });
      if (i < t.storeys - 1) list.push({ id: 'floor-' + (i + 1), name: 'Floor over storey ' + (i + 1), role: 'buildingBase', pose: 'down', apart: [0, 0, i * 14 + 10], make: (T) => T.union(drum(T, c, R - s - 0.2, R - s - 0.2, z1 - lip, z1 + lip)) });
    }
    if (t.text)
      list.push({
        id: 'sign', name: 'Sign over the door', role: 'door', pose: FRONT, apart: [0, -20, 0],
        make: (T) => { const w = Math.min(46 * k, R * 1.1), z = base + Math.min(46 * k, H - 5 * k), y = -2.4 * k - thick(1.6); return board(T, [R - w / 2, z - 3 * k, R + w / 2, z + 6 * k], y, thick(1.6), t.text, true); },
      });
    const top = base + t.storeys * H, d = thick(3), flare = t.deck * 0.8, zd = top + flare + 0.05, ch = Math.min(40 * k, H), cr = R * 0.86, zc = zd + d;
    list.push({
      id: 'deck', name: 'Round deck', role: 'wall', pose: 'down', apart: [0, 0, t.storeys * 14],
      make: (T) => T.minus(T.union(drum(T, c, out, out, zd, zd + d, 96), T.own(T.wasm.Manifold.cylinder(flare + 0.1, R + 1 * k, out - 1.5 * k, 96).translate([R, R, zd - flare])), drum(T, c, R - s - 0.2, R - s - 0.2, top - lip + 0.1, zd, 96)), tube(T, c, out - edge + 0.15, out - edge - thick(2) - 0.15, zc - 1, zc + 1, 96), tube(T, c, cr + 0.15, cr - s - 0.15, zc - 1, zc + 1, 96)),
    });
    list.push({ id: 'railing', name: 'Round railing', role: 'frame', pose: 'up', apart: [0, 0, t.storeys * 14 + 10], make: (T) => ringRail(T, c, out - edge, out - edge - thick(2), zc - 0.9, 18 * k) });
    list.push({
      id: 'cab', name: 'Lookout', role: 'wall', pose: 'up', apart: [0, 0, t.storeys * 14 + 22],
      make: (T) => {
        const m = Math.max(8, 2 * Math.round((Math.PI * cr) / (15 * k))), a = 360 / m, w = ((2 * Math.PI * cr) / m) - thick(2, 1.4), z0 = zc - 0.9;
        const panes = Array.from({ length: m }, (_, j) => pointed(T, c, j * a, cr - s - 2, cr + 9, Math.min(w, 16 * k), z0 + 10 * k, z0 + ch - 2.5 * k));
        return T.minus(T.union(tube(T, c, cr, cr - s, z0, z0 + ch, 96), painted(T.own, tube(T, c, cr + 0.7 * k, cr - 0.4, z0 + 1.2, z0 + 7 * k, 96), 'trim')), ...panes);
      },
    });
    const zr = zc - 0.9 + ch + 0.05, over = cr + 7 * k;
    list.push({
      id: 'roof', name: 'Roof', role: 'roof', pose: 'up', apart: [0, 0, t.storeys * 14 + 40],
      make: (T) => {
        const high = cr * 0.75, ribs = Array.from({ length: 12 }, (_, j) => T.own(T.own(T.sweep([[0, zr], [over, zr], [over, zr + 2.4 * k], [0.5, zr + 2.4 * k + high + 0.8 * k]], X, Z, O, Y, -0.6 * k - 0.2, 0.6 * k + 0.2).rotate([0, 0, j * 30])).translate([R, R, 0])));
        return T.union(drum(T, c, over, over, zr, zr + 1.6 * k, 96), drum(T, c, over, 1.5 * k, zr + 1.59 * k, zr + 1.6 * k + high, 96), ...ribs, painted(T.own, drum(T, c, 1.4 * k + 0.4, 0.8 * k + 0.3, zr + high - 1, zr + high + 16 * k, 24), 'trim'));
      },
    });
    return list;
  },
  about: (t, fmt) => 'A round tower ' + fmt(t.width) + ' mm wide with ' + t.storeys + ' storey' + (t.storeys > 1 ? 's' : '') + ' of ' + fmt(t.height) + ' mm under a deck of ' + fmt(t.width + 2 * t.deck) + ' mm.',
  printing: 'The storeys, window frames, railing, lookout and roof print standing, the deck and the floors upside down; no supports.',
  steps: (t) => ['Glue the first storey over the ring on the base.', 'Slide the window frames into each storey from above, the gap to the door.', ...(t.storeys > 1 ? ['Put a floor between the storeys: it holds them in line.'] : []), 'Glue the deck on top, then the railing and the lookout into their grooves, and the roof on the lookout.', ...(t.text ? ['Glue the sign over the door.'] : [])],
});

type Carousel = { kind: string; width: number; deck: number; height: number; count: number; steps: boolean };
export const carousel = plainKind<Carousel>({
  kind: 'carousel',
  title: 'Carousel platform',
  hint: 'A round viewing platform dressed as a carousel: a boarded deck, a ring of pointed arches with a balustrade, and a striped tent roof with a scalloped edge and a flag pole. The arches print standing, without supports.',
  defaults: { kind: 'carousel', width: 130, deck: 24, height: 60, count: 10, steps: true },
  limits: { width: [70, 135], deck: [8, 60], height: [40, 100], count: [6, 16] },
  counts: ['count'],
  fields: [['width', 'Width'], ['deck', 'Height of the deck'], ['height', 'Height of the arches'], ['count', 'Arches'], ['steps', 'Steps up to it']],
  footprint: (t) => { const k = detailScale(), o = 4.5 * k; return [-o, t.steps ? -(Math.ceil(t.deck / (6 * k)) * 7 * k + 1) - o : -o, t.width + o, t.width + o]; },
  parts(t) {
    const k = detailScale(), R = t.width / 2, c: Vec2 = [R, R], D = t.deck, s = thick(2.4), ro = R - 3 * k, n = t.count, step = 360 / n, z0 = D - 0.9, H = t.height, z1 = z0 + H, post = 5 * k, pitch = (2 * Math.PI * ro) / n, list: PlainPart[] = [];
    list.push({
      id: 'deck', name: 'Carousel deck', role: 'buildingBase', pose: 'up', apart: [0, 0, 0],
      make: (T) => {
        const boards: Manifold[] = [], panels = Array.from({ length: n * 2 }, (_, j) => spoke(T, c, ((j + 0.5) * step) / 2, R - 0.7 * k, R + 5, pitch / 2 - 3 * k, 2.4 * k, Math.max(3 * k, D - 3.4 * k)));
        for (let x = R - Math.floor(R / (7 * k)) * 7 * k; x < t.width; x += 7 * k) boards.push(T.box(x - 0.25, -1, D - 0.4, x + 0.25, t.width + 1, D + 1));
        return T.minus(drum(T, c, R, R, 0, D, 120), ...(D > 10 * k ? panels : []), T.minus(T.union(...boards), tube(T, c, R + 9, ro - s - 1, D - 2, D + 2, 120)), tube(T, c, ro + 0.15, ro - s - 0.15, z0 - 0.1, D + 1, 120));
      },
    });
    list.push({
      id: 'arches', name: 'Ring of arches', role: 'wall', pose: 'up', apart: [0, 0, 20],
      make: (T) => {
        const cuts: Manifold[] = [], rail = 20 * k, w = pitch - post, bars = Math.max(2, Math.round(w / (6 * k))), p = w / bars;
        for (let j = 0; j < n; j++) {
          const a = j * step, way = j === 0 && t.steps;
          cuts.push(pointed(T, c, a, ro - s - 3, ro + 9, w, way ? z0 + 0.9 : z0 + rail, z1 - 6 * k));
          if (!way) for (let q = 0; q < bars; q++) cuts.push(pointed(T, c, a + (((q + 0.5 - bars / 2) * p) / ro) * 57.3, ro - s - 3, ro + 9, p - thick(1.6, 1.2), z0 + 4 * k, z0 + rail - 2.4 * k));
        }
        const collar = painted(T.own, T.minus(T.union(drum(T, c, ro, ro + 1.4 * k, z1 - 5.4 * k, z1 - 3.6 * k, 120), drum(T, c, ro + 1.4 * k, ro + 1.4 * k, z1 - 3.6 * k, z1, 120)), drum(T, c, ro - 0.3, ro - 0.3, z0, z1 + 1, 120)), 'trim');
        return T.union(T.minus(tube(T, c, ro, ro - s, z0, z1, 120), ...cuts), collar);
      },
    });
    const over = R + 4 * k, rr = over - thick(1.6, 1.2) - 0.2, zr = z1 + 0.05, high = R * 0.62;
    list.push({
      id: 'roof', name: 'Tent roof', role: 'roof', pose: 'up', apart: [0, 0, 60],
      make: (T) => {
        const tent = (more: number) => T.own(T.wasm.Manifold.revolve([[[0, 0], [rr, 0], ...Array.from({ length: 13 }, (_, j): Vec2 => { const u = 1 - j / 12; return [1.4 * k + (rr - 1.4 * k) * u, more + 0.02 + high * (1 - u) ** 1.35]; }), [0, more + high]]], 120).translate([R, R, zr + 1.59 * k]));
        // Every other gore in the doors' colour, a little raised.
        const gores = Array.from({ length: n }, (_, j) => { const a = (j * 2 * Math.PI) / n, b = a + Math.PI / n, far = over * 1.2; return T.sweep([c, [R + far * Math.sin(a), R - far * Math.cos(a)], [R + far * Math.sin(b), R - far * Math.cos(b)]], X, Y, O, Z, zr - 1, zr + high + 9); });
        return T.union(drum(T, c, rr, rr, zr, zr + 1.6 * k, 120), tent(0), painted(T.own, T.own(tent(0.4).intersect(T.union(...gores))), 'door'), painted(T.own, drum(T, c, 1.4 * k + 0.4, 0.7 * k + 0.4, zr + high, zr + high + 18 * k, 24), 'trim'));
      },
    });
    list.push({
      id: 'valance', name: 'Scalloped edge', role: 'door', pose: 'down', apart: [0, 0, 44],
      make: (T) => {
        const m = n * 3, w = thick(1.6, 1.2), a = 360 / m, rim = tube(T, c, over, over - w, zr - 3 * k, zr + 1.6 * k, 120), wide = (2 * Math.PI * over) / m;
        // Cut from a ring between the scallops: each cut widens towards the edge.
        const skirt = tube(T, c, over, over - w, zr - 8 * k, zr - 2.9 * k, 120), nicks = Array.from({ length: m }, (_, j) => T.own(T.own(T.sweep([[-wide * 0.5, zr - 9 * k], [wide * 0.5, zr - 9 * k], [wide * 0.12, zr - 5.4 * k], [0, zr - 3.4 * k], [-wide * 0.12, zr - 5.4 * k]], X, Z, O, Y, -over - 4, -over + w + 3).rotate([0, 0, (j + 0.5) * a])).translate([R, R, 0])));
        return T.union(rim, T.minus(skirt, ...nicks));
      },
    });
    if (t.steps) {
      const count = Math.max(1, Math.ceil(D / (6 * k))), rise = D / count, tread = 7 * k, w = Math.min(pitch - post, 34 * k);
      list.push({
        id: 'steps', name: 'Steps', role: 'buildingBase', pose: 'up', apart: [0, -20, 0],
        make: (T) => {
          const flight = T.union(...Array.from({ length: count }, (_, j) => T.box(R - w / 2, -(j + 1) * tread, 0, R + w / 2, 9 * k, D - j * rise - (j ? 0 : 0.05))));
          return T.minus(flight, drum(T, c, R + 0.2, R + 0.2, -1, D + 9, 120));
        },
      });
    }
    return list;
  },
  about: (t, fmt) => 'A round viewing platform ' + fmt(t.width) + ' mm wide, its deck ' + fmt(t.deck) + ' mm up, under a striped tent roof on ' + t.count + ' arches.',
  printing: 'The deck, the arches, the steps and the roof print standing, the scalloped edge upside down; no supports.',
  steps: (t) => ['Glue the ring of arches into the groove in the deck' + (t.steps ? ', its open arch to the steps.' : '.'), 'Glue the scalloped edge round the roof, their tops level, then the roof on the arches.', ...(t.steps ? ['Glue the steps to the deck.'] : [])],
});

type TripleBoard = { kind: string; width: number; height: number; clear: number; text: string };
export const tripleBoard = plainKind<TripleBoard>({
  kind: 'tripleboard',
  title: 'Three-sided billboard',
  hint: 'Three boards round a column, to be read from every side of a hairpin or a roundabout. Names go on the boards in turn, with a comma between them. The boards print flat.',
  defaults: { kind: 'tripleboard', width: 110, height: 46, clear: 52, text: 'GRAND PRIX, RACE DAY, WELCOME' },
  limits: { width: [50, 135], height: [18, 90], clear: [10, 130] },
  fields: [['width', 'Width of a board'], ['height', 'Height of a board'], ['clear', 'Height under the boards'], ['text', 'Names, with commas']],
  check: (t) => { for (const w of words(t.text)) checkText(w, 'A board'); },
  footprint: (t) => { const e = 3 * detailScale() + 1, h = (t.width * Math.sqrt(3)) / 2; return [-e, -e, t.width + e, h + e]; },
  feet: (t) => { const r = Math.min(t.width * 0.24, 22 * detailScale()), cy = t.width / (2 * Math.sqrt(3)); return [rect(t.width / 2 - r, cy - r, t.width / 2 + r, cy + r)]; },
  parts(t) {
    const k = detailScale(), W = t.width, s = thick(2.4), cy = W / (2 * Math.sqrt(3)), c: Vec2 = [W / 2, cy], z0 = t.clear + thick(2.4), z1 = z0 + t.height, names = words(t.text), pole = Math.min(W * 0.09, 6 * k), foot = Math.min(W * 0.24, 22 * k), list: PlainPart[] = [];
    // A triangle `inset` inside the boards' faces.
    const tri = (inset: number): Ring => [0, 1, 2].map((j): Vec2 => { const r = 2 * (cy - inset), a = (j * 120 + 60) * (Math.PI / 180); return [W / 2 + r * Math.sin(a), cy - r * Math.cos(a)]; });
    const slab = (T: Tools, inset: number, a: number, b: number) => T.sweep(tri(inset), X, Y, O, Z, a, b);
    list.push({ id: 'foot', name: 'Column', role: 'buildingBase', pose: 'up', apart: [0, 0, 0], make: (T) => T.union(drum(T, c, foot, foot, 0, 3 * k), drum(T, c, foot * 0.8, pole, 3 * k - 0.01, 9 * k), drum(T, c, pole, pole, 0, t.clear + thick(2.4) + 8 * k)) });
    list.push({ id: 'tray', name: 'Tray under the boards', role: 'frame', pose: 'up', apart: [0, 0, 14], make: (T) => T.minus(T.union(slab(T, -1.2 * k, t.clear, z0 - 0.05), slab(T, s + 0.25, z0 - 0.1, z0 + 3 * k), drum(T, c, pole + 4 * k, pole + 2 * k, z0 - 0.1, z0 + 7 * k)), drum(T, c, pole + 0.2, pole + 0.2, 0, z1)) });
    for (let j = 0; j < 3; j++) {
      const say = names.length ? names[j % names.length] : '', angle = j * 120, out: Vec3 = [Math.sin((angle * Math.PI) / 180), -Math.cos((angle * Math.PI) / 180), 0];
      list.push({
        id: 'board-' + (j + 1), name: 'Board ' + (j + 1), role: 'wall', pose: out, apart: [out[0] * 20, out[1] * 20, 20],
        make: (T) => {
          // Its face as wide as the triangle, its ends mitred to meet the next.
          const face = T.minus(board(T, [-W / 2 + 1.5, z0, W / 2 - 1.5, z1], -cy, s, say, true), ...[-1, 1].map((q) => T.sweep([[q * (W / 2 + 1), -cy + 0.8], [q * (W / 2 - 0.1 - 0.8 * 1.7321), -cy + 0.8], [q * (W / 2 - 0.1 - (s + 1) * 1.7321), -cy + s + 1], [q * (W / 2 + 1), -cy + s + 1]], X, Y, O, Z, z0 - 1, z1 + 1)));
          return T.own(T.own(face.rotate([0, 0, angle])).translate([W / 2, cy, 0]));
        },
      });
    }
    list.push({ id: 'cap', name: 'Cap', role: 'roof', pose: 'down', apart: [0, 0, 44], make: (T) => T.union(slab(T, -1.2 * k, z1 + 0.05, z1 + thick(2.4)), slab(T, s + 0.25, z1 - 3 * k, z1 + 0.1)) });
    return list;
  },
  about: (t, fmt) => 'Three boards of ' + fmt(t.width) + ' × ' + fmt(t.height) + ' mm round a column, ' + fmt(t.clear) + ' mm clear under them.',
  printing: 'The boards print flat, the column and the tray standing, the cap upside down; no supports.',
  steps: () => ['Glue the tray over the top of the column.', 'Glue the three boards round the edge of the tray, their ends together.', 'Glue the cap on top.'],
});
