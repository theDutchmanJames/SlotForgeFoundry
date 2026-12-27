// A campsite for the night race: tents pitched in rows on plates of grass, four
// kinds of tent in colours of their own, with their groundsheets, pegs and
// ropes, paths between the rows, camp fires and boxes. Every tent is one shape
// that prints as it stands; x across, y away from the front, z up.
import { ACCENT_MARK, floorFinish, tagged } from './building-texture.ts';
import { cloth, dyed } from './paddock-awning.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { O, X, Y, Z, drum, halves, rect, thick } from './plain-shapes.ts';
import { chances } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { dusted, finishSettings } from './wall-finish.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Camp = { kind: string; columns: number; rows: number; placeWidth: number; placeDepth: number; tents: string; tentSize: number; colours: string; turned: string; ground: string; things: string; pattern: number };
export const TENTS = [['ridge', 'Ridge tent'], ['dome', 'Dome tent'], ['tunnel', 'Tunnel tent'], ['bell', 'Bell tent']] as const;
const COLOURS = ['green', 'orange', 'blue', 'army', 'red', 'yellow'] as const;
type Kind = (typeof TENTS)[number][0];

/** How long and wide a tent stands, at 1:32, its porch and pegs with it. */
const SIZE: Readonly<Record<Kind, Vec2>> = { ridge: [46, 72], dome: [56, 62], tunnel: [46, 84], bell: [70, 70] };
interface Pitch { x: number; y: number; kind: Kind; colour: string; turn: number }
/** Who stands where: always the same for the same number. */
function plan(c: Camp) {
  const k = detailScale(), next = chances(c.pattern * 13 + 5), way = 16 * k, pitches: Pitch[] = [], q = (c.tentSize / 100) * k;
  const mixed: Kind[] = ['ridge', 'dome', 'tunnel', 'dome', 'bell', 'ridge'];
  let n = c.pattern;
  for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.columns; i++, n++) {
    const kind = (c.tents === 'mixed' ? mixed[(n * 5 + j) % mixed.length] : c.tents) as Kind, colour = c.colours === 'mixed' ? (kind === 'bell' ? 'white' : COLOURS[(n * 5 + j * 2) % COLOURS.length]) : c.colours;
    // Pitched by hand: each a little out of line.
    const off = c.turned === 'straight' ? 0 : (next() - 0.5) * 16, dx = c.turned === 'straight' ? 0 : (next() - 0.5) * 4 * k, dy = c.turned === 'straight' ? 0 : (next() - 0.5) * 4 * k;
    pitches.push({ x: (i + 0.5) * c.placeWidth + dx, y: (j + 0.5) * c.placeDepth + Math.floor((j + 1) / 2) * way + dy, kind, colour, turn: (j % 2 ? 180 : 0) + off });
  }
  const W = c.columns * c.placeWidth, D = c.rows * c.placeDepth + Math.floor(c.rows / 2) * way;
  // The paths run between each two rows, the doors of the tents to them.
  const paths = Array.from({ length: Math.floor(c.rows / 2) }, (_, j) => (2 * j + 1) * c.placeDepth + j * way);
  return { k, q, way, W, D, paths, pitches, S: thick(2.4, 1.8) };
}

/** A door: an opening with a pointed head, its flap rolled to one side. */
const doorway = (T: Tools, w: number, high: number, y0: number, y1: number) => T.sweep([[-w / 2, -1], [w / 2, -1], [w / 2, high - w * 0.62], [0, high], [-w / 2, high - w * 0.62]], X, Z, O, Y, y0, y1);
/** One tent, its middle on the origin, its door to the front, standing on z = 0; q: mm for a mm at 1:32. */
function tent(T: Tools, kind: Kind, colour: string, q: number): Manifold {
  const { own } = T, { Manifold } = T.wasm, other = colour === 'white' ? 'army' : colour === 'yellow' ? 'black' : 'white', pole = Math.max(0.6, 0.7 * q), step = Math.max(0.3, 0.45 * q), dark = 'black';
  const place = (s: Manifold, v: Vec3) => own(s.translate(v));
  if (kind === 'ridge') {
    // An inner tent under a fly sheet that ends above the ground, its ridge sagging between two poles.
    const L = 56 * q, W = 34 * q, H = 27 * q, N = 12, bits: Manifold[] = [], at = (w: number, h: number, foot: number): Manifold => {
      const slices = Array.from({ length: N + 1 }, (_, j) => { const y = -L / 2 + (j * L) / N, sag = Math.sin((j * Math.PI) / N) * 1.3 * q; return [y, h - sag, w - sag * 0.8] as const; });
      return T.union(...slices.slice(1).map(([y, z, b], j) => { const [y0, z0, b0] = slices[j]; return own(Manifold.hull([[-b0 / 2, y0, foot], [b0 / 2, y0, foot], [0, y0, z0], [-b / 2, y, foot], [b / 2, y, foot], [0, y, z]])); }));
    };
    // It leans in under the edge of the fly, steep enough to print.
    const under = [-1, 1].map((d) => T.sweep([[d * (W / 2 - 2.2 * q), -0.1], [d * W, -0.1], [d * W, 2.6 * q], [d * (W / 2 - 0.1 * q), 2.6 * q]], X, Z, O, Y, -L, L));
    let body = cloth(T, at(W, H, 0), colour);
    // Its door in the front end, half open, the dark behind it.
    body = T.minus(body, dyed(T, doorway(T, 9 * q, 17 * q, -L / 2 - 1, -L / 2 + 5 * q), dark));
    bits.push(body);
    // Seams over the fly, a tape along the ridge, the poles' ends over it.
    for (const v of [-0.26, 0.26]) bits.push(dyed(T, own(at(W + 2 * step, H + step, 0).intersect(T.box(-W, L * v - 0.6 * q, 0, W, L * v + 0.6 * q, 99))), other));
    for (const y of [-L / 2 + pole, L / 2 - pole]) bits.push(tagged(own, place(own(Manifold.cylinder(H + 3 * q, pole, pole * 0.7, 12)), [0, y, 0]), 'wood', ACCENT_MARK, 'prop'));
    return T.minus(T.union(...bits), ...under);
  }
  if (kind === 'dome') {
    // Two poles crossed over a round of cloth, a porch in front.
    const R = 24 * q, H = 23 * q, ball = (r: number, h: number) => own(own(Manifold.sphere(1, 64).scale([r, r, h])).trimByPlane(Z, 0)), body = ball(R, H), porch = own(Manifold.hull([place(ball(R * 0.5, H * 0.72), [0, -R * 0.62, 0]), place(ball(R * 0.3, H * 0.6), [0, 0, 0])]));
    const cross = (a: number) => own(own(T.box(-0.8 * q, -R * 2, 0, 0.8 * q, R * 2, 99)).rotate([0, 0, a])), ribs = own(own(ball(R + step, H + step).subtract(porch)).intersect(T.union(cross(45), cross(-45))));
    const door = doorway(T, 11 * q, 14 * q, -R * 1.4, -R * 0.55 - 3 * q);
    // A band of the other colour round its foot.
    const band = T.minus(own(ball(R + step * 0.8, H + step * 0.8).intersect(T.box(-99, -99, 0, 99, 99, 3.2 * q))), porch);
    return T.union(T.minus(cloth(T, T.union(body, porch), colour), dyed(T, door, dark)), dyed(T, band, other), dyed(T, ribs, dark), dyed(T, place(own(Manifold.cylinder(1.2 * q, 1.8 * q, 1.2 * q, 16)), [0, 0, H - 0.2]), other));
  }
  if (kind === 'tunnel') {
    // Three hoops, the middle one the highest, mesh in the sides between two of them, the cloth taut between them, both ends sloping down.
    const L = 66 * q, W = 34 * q, hoop = (y: number, w: number, h: number): Vec3[] => Array.from({ length: 21 }, (_, j) => { const a = (j * Math.PI) / 20; return [-(w / 2) * Math.cos(a), y, h * Math.pow(Math.sin(a), 0.8)]; });
    const at: [number, number, number][] = [[-L * 0.5, W * 0.72, 11 * q], [-L * 0.3, W * 0.96, 21 * q], [0, W, 23.5 * q], [L * 0.28, W * 0.9, 18 * q], [L * 0.5, W * 0.56, 6 * q]], shell = (by: number) => T.union(...at.slice(1).map((p, j) => { const o = at[j]; return own(Manifold.hull([...hoop(o[0], o[1] + 2 * by, o[2] + by), ...hoop(p[0], p[1] + 2 * by, p[2] + by)])); }));
    const body = shell(0), rings = own(shell(step * 1.2).intersect(T.union(...at.slice(1, 4).map(([y]) => T.box(-99, y - 0.8 * q, 0, 99, y + 0.8 * q, 99))))), win = own(shell(step * 0.8).intersect(T.union(...[-1, 1].map((d) => T.sweep([[-L * 0.22, -1], [-L * 0.06, -1], [-L * 0.06, 13 * q], [-L * 0.22, 12 * q]], Y, Z, O, X, d > 0 ? W * 0.2 : -99, d > 0 ? 99 : -W * 0.2)))));
    const door = doorway(T, 10 * q, 15 * q, -L, -L * 0.36);
    return T.union(T.minus(cloth(T, body, colour), dyed(T, door, dark)), dyed(T, T.minus(rings, doorway(T, 10 * q + 1, 15 * q + 1, -L, -L * 0.33)), other), dyed(T, win, 'glass'));
  }
  // A bell tent: a low wall, a wide cone to one pole, a door with its flaps tied back.
  const R = 27 * q, wall = 6.5 * q, H = 33 * q, n = 16, cone = place(own(Manifold.cylinder(H - wall, R + 0.7 * q, 1.2 * q, n)), [0, 0, wall]), lip = place(own(Manifold.cylinder(0.8 * q + 0.05, R, R + 0.8 * q, n)), [0, 0, wall - 0.8 * q]);
  const seams = Array.from({ length: n }, (_, j) => { const a = (j * 360) / n; return own(own(Manifold.hull([[-0.5 * q, -R - 0.6 * q, wall], [0.5 * q, -R - 0.6 * q, wall], [0, -R + 2 * q, wall], [-0.4 * q, -1.5 * q, H], [0.4 * q, -1.5 * q, H], [0, 0, H - 2 * q]])).rotate([0, 0, a])); });
  const body = cloth(T, T.union(own(Manifold.cylinder(wall, R, R, n)), lip, cone, ...seams), colour), door = doorway(T, 10 * q, 17 * q, -R * 1.2, -R * 0.5), flaps = [-1, 1].map((d) => own(Manifold.hull([[d * 5 * q, -R + 0.6 * q, 0], [d * 8.6 * q, -R + 1.4 * q, 0], [d * 5.6 * q, -R - 1.2 * q, 0], [d * 4.4 * q, -R * 0.75, 14 * q], [d * 5.4 * q, -R * 0.75, 14 * q], [d * 5 * q, -R * 0.8, 13 * q]])));
  return T.union(T.minus(body, dyed(T, door, dark)), ...flaps.map((s) => dyed(T, s, other)), tagged(own, place(own(Manifold.cylinder(4 * q, 1.1 * q, 0.8 * q, 12)), [0, 0, H - 0.6 * q]), 'wood', ACCENT_MARK, 'prop'));
}
/** How far out a tent stands on the ground, its hoops, seams and bands with it: they are never thinner than prints. */
const footOf = (kind: Kind, q: number) => { const step = Math.max(0.3, 0.45 * q); return kind === 'ridge' ? 17 * q + step : kind === 'dome' ? 24 * q + 0.8 * step : kind === 'tunnel' ? 17 * q + 1.2 * step : 27.8 * q; };
/** The corners of a tent's groundsheet, for the plate it stands on. */
const sheetOf = (kind: Kind, q: number): Ring => { const [w, d] = kind === 'ridge' ? [38, 60] : kind === 'dome' ? [50, 56] : kind === 'tunnel' ? [38, 70] : [60, 60]; return rect((-w / 2) * q, (-d / 2) * q, (w / 2) * q, (d / 2) * q); };

/** How far round a camp fire its stones lie, at 1:32. */
const FIRE = 7;
/** Where the camp fires are: beside a path between two tents of a row, else on the path or between the tents, wherever no tent, sheet or peg is in the way. */
function firesOf(c: Camp, { k, q, W, paths, way, pitches }: ReturnType<typeof plan>): { x: number; y: number; on: boolean }[] {
  if (c.things === 'none' || pitches.length < 2) return [];
  const free = (x: number, y: number) => pitches.every((t) => {
    const a = (-t.turn * Math.PI) / 180, u = Math.abs((x - t.x) * Math.cos(a) - (y - t.y) * Math.sin(a)), v = Math.abs((x - t.x) * Math.sin(a) + (y - t.y) * Math.cos(a)), [w, d] = SIZE[t.kind], [, sheet] = sheetOf(t.kind, q);
    return [[w * q * 0.49 + k, d * q * 0.36 + k], [Math.abs(sheet[0]), Math.abs(sheet[1])]].every(([h, l]) => Math.hypot(Math.max(0, u - h), Math.max(0, v - l)) > FIRE * k + 0.2);
  });
  const out: { x: number; y: number; on: boolean }[] = [];
  for (let i = 0; i < Math.max(1, Math.round(pitches.length / 4)); i++) {
    const x = c.columns > 1 ? (1 + ((i * 2 + c.pattern) % (c.columns - 1))) * c.placeWidth : W / 2, path = paths[i % Math.max(1, paths.length)];
    const tries = paths.length ? [{ x, y: path - 8 * k, on: false }, { x, y: path + way + 8 * k, on: false }, { x, y: path + way / 2, on: true }] : [0.12, 0.3, 0.5, 0.7, 0.88].map((v) => ({ x, y: Math.min(c.placeDepth - (FIRE + 1) * k, Math.max((FIRE + 1) * k, c.placeDepth * v + (v < 0.2 ? 5 * k : 0))), on: false }));
    const at = tries.find((t) => free(t.x, t.y));
    if (at && !out.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < 14 * k + 0.2)) out.push(at);
  }
  return out;
}
function campParts(c: Camp): PlainPart[] {
  const p = plan(c), { k, q, W, D, S, paths, way, pitches } = p, parts: PlainPart[] = [], z = c.ground === 'none' ? 0 : S;
  const turned = (T: Tools, s: Manifold, t: Pitch, up: number) => T.own(T.own(s.rotate([0, 0, t.turn])).translate([t.x, t.y, up]));
  const spots = firesOf(c, p);
  if (c.ground !== 'none') {
    const xs = halves(0, W), ys = halves(0, D), many = xs.length * ys.length;
    /** Whether a cut between two plates goes through something round standing on them. */
    const cutThrough = (x: number, y: number, r: number) => xs.slice(1).some(([v]) => Math.abs(x - v) < r + 0.05) || ys.slice(1).some(([v]) => Math.abs(y - v) < r + 0.05);
    xs.forEach(([a, b], i) => ys.forEach(([v0, v1], j) => {
      const n = i * ys.length + j + 1;
      parts.push({ id: 'ground' + (many > 1 ? '-' + n : ''), name: 'Ground' + (many > 1 ? ' ' + n + ' of ' + many : ''), role: 'buildingBase', pose: 'up', apart: [(i - (xs.length - 1) / 2) * 8, (j - (ys.length - 1) / 2) * 8, -10], make: (T) => {
        const { own } = T, next = chances(c.pattern * 31 + 3), step = Math.max(0.3, 0.35 * k), on: Manifold[] = [];
        let plate = tagged(own, T.box(0, 0, 0, W, D, S), c.ground, 0, 'prop');
        // Paths of trodden ground between the rows, with the wheel ruts of a barrow.
        for (const y of paths) on.push(tagged(own, floorFinish(T.wasm, own, T.box(0, y + 1.5 * k, S - 0.2, W, y + way - 1.5 * k, S + step), T.poly(rect(0, y + 1.5 * k, W, y + way - 1.5 * k)), S + step, finishSettings(), 'plain'), 'concrete', ACCENT_MARK, 'prop'));
        for (const t of pitches) {
          on.push(turned(T, tagged(own, T.sweep(sheetOf(t.kind, q), X, Y, O, Z, -0.2, step), 'aluminium', ACCENT_MARK, 'prop'), t, S));
          // Pegs round it, each with its rope along the ground.
          const [w, d] = SIZE[t.kind], rope = Math.min((t.kind === 'dome' ? 2.2 : 5) * q, w * q * 0.49 - footOf(t.kind, q) - 0.15);
          for (const [u, v] of [[-1, -0.72], [1, -0.72], [-1, 0], [1, 0], [-1, 0.72], [1, 0.72]]) {
            // A peg stands beside the cut between two plates, never across it: moved along the tent, or in on its rope; else left out.
            const a = Math.max(0.45, 0.5 * k), r = a * 1.6, move = 2 * r + 0.2, first: Vec2 = [(u * w * q) / 2 * 0.98, (v * d * q) / 2], c0 = Math.cos((t.turn * Math.PI) / 180), s0 = Math.sin((t.turn * Math.PI) / 180);
            const end = [[0, 0], [0, v > 0 ? -move : move], [-u * move, 0], [-u * move, v > 0 ? -move : move]].map(([dx, dy]): Vec2 => [first[0] + dx, first[1] + dy]).find(([x, y]) => (x === first[0] || rope > move + r) && !cutThrough(t.x + x * c0 - y * s0, t.y + x * s0 + y * c0, r));
            if (!end) continue;
            on.push(turned(T, dyed(T, T.union(T.box(Math.min(end[0], first[0] - u * rope), end[1] - a, -0.2, Math.max(end[0], first[0] - u * rope), end[1] + a, step + 0.2), drum(T, end, a * 1.6, a * 1.2, -0.2, 1.3 * k, 10)), 'signboard'), t, S));
          }
        }
        // Tufts of grass where nothing stands.
        const tufts: Manifold[] = [];
        for (let i2 = 0; i2 < Math.min(160, Math.round((W * D) / (170 * k * k))); i2++) { const x = 3 * k + next() * (W - 6 * k), y = 3 * k + next() * (D - 6 * k), r = (0.7 + next() * 0.7) * k; if (pitches.some((t) => Math.hypot(x - t.x, y - t.y) < 38 * q) || (c.things !== 'none' && spots.some((f) => Math.hypot(x - f.x, y - f.y) < 9 * k)) || paths.some((v) => y > v - 2 * k && y < v + way + 2 * k) || cutThrough(x, y, r)) continue; tufts.push(drum(T, [x, y], r, r * 0.35, S - 0.1, S + (0.8 + next()) * k, 5)); }
        plate = T.union(plate, ...(tufts.length ? [tagged(own, T.union(...tufts), c.ground, 0, 'prop')] : []), ...on);
        // The pegs of a tent that fills its pitch stand on the very edge: nothing over it.
        plate = own(plate.intersect(T.box(0, 0, -1, W, D, 99)));
        return many > 1 ? own(plate.intersect(T.box(a + (i ? 0.05 : -1), v0 + (j ? 0.05 : -1), -1, b - (i < xs.length - 1 ? 0.05 : -1), v1 - (j < ys.length - 1 ? 0.05 : -1), 99))) : plate;
      } });
    }));
  }
  const names = new Map<string, number>(), all = (kind: Kind) => pitches.filter((t) => t.kind === kind).length;
  pitches.forEach((t, i) => {
    const n = (names.get(t.kind) ?? 0) + 1, name = TENTS.find(([id]) => id === t.kind)![1];
    names.set(t.kind, n);
    const lift = z ? z + Math.max(0.3, 0.35 * k) + 0.05 : 0;
    parts.push({ id: 'tent-' + (i + 1), name: name + (all(t.kind) > 1 ? ' ' + n : ''), role: 'frame', pose: 'up', apart: [0, 0, 14], make: (T) => dusted(T.own, T.wasm, turned(T, tent(T, t.kind, t.colour, q), t, lift)) });
  });
  if (c.things !== 'none') spots.forEach(({ x, y, on }, i) => parts.push({
    id: 'fire-' + (i + 1), name: 'Camp fire' + (spots.length > 1 ? ' ' + (i + 1) : ''), role: 'frame', pose: 'up', apart: [0, 0, 8],
    make: (T) => {
      const { own } = T, r = 5 * k, n = 9, z0 = z + (z ? 0.05 + (on ? Math.max(0.3, 0.35 * k) : 0) : 0), next = chances(i * 7 + 3), floor = tagged(own, drum(T, [x, y], r, r, z0, z0 + thick(0.9, 0.8), 40), 'black', 0, 'prop'), stones = Array.from({ length: n }, (_, j) => { const a = (j * 2 * Math.PI) / n, s = (1.5 + next() * 0.5) * k; return own(own(T.wasm.Manifold.cylinder(s * 1.3, s, s * 0.6, 7)).translate([x + (r - 0.6 * k) * Math.cos(a), y + (r - 0.6 * k) * Math.sin(a), z0])); });
      // Logs leaning to each other, a flame between them.
      const logs = Array.from({ length: 5 }, (_, j) => { const a = (j * 2 * Math.PI) / 5, at = (d: number, h: number, w: number): Vec3[] => { const c0 = [x + d * Math.cos(a), y + d * Math.sin(a)], s = [-Math.sin(a) * w, Math.cos(a) * w]; return [[c0[0] - s[0], c0[1] - s[1], h], [c0[0] + s[0], c0[1] + s[1], h]]; }; return own(T.wasm.Manifold.hull([...at(2.9 * k, z0, 0.8 * k), ...at(1.2 * k, z0, 0.8 * k), ...at(0.6 * k, z0 + 4 * k, 0.5 * k), ...at(-0.4 * k, z0 + 4 * k, 0.5 * k)])); });
      return T.union(floor, tagged(own, T.union(...stones), 'stone', ACCENT_MARK, 'prop'), tagged(own, T.union(...logs), 'wood', ACCENT_MARK, 'prop'), dyed(T, drum(T, [x, y], 1.7 * k, 0.35 * k, z0, z0 + 6.4 * k, 10), 'orange'));
    },
  }));
  return parts;
}
export const campSite = plainKind<Camp>({
  kind: 'campsite',
  title: 'Campsite',
  hint: 'Tents in rows for a race that goes on through the night: ridge, dome, tunnel and bell tents on plates of grass, with paths and camp fires. Each tent prints as it stands, without supports, and is glued on its groundsheet.',
  defaults: { kind: 'campsite', columns: 3, rows: 2, placeWidth: 80, placeDepth: 94, tents: 'mixed', tentSize: 100, colours: 'mixed', turned: 'loose', ground: 'green', things: 'fire', pattern: 1 },
  limits: { columns: [1, 8], rows: [1, 6], placeWidth: [50, 140], placeDepth: [50, 150], tentSize: [70, 140], pattern: [1, 99] },
  counts: ['columns', 'rows', 'tentSize', 'pattern'],
  fields: [
    ['columns', 'Tents side by side'], ['rows', 'Rows of tents'], ['placeWidth', 'Width of a pitch'], ['placeDepth', 'Depth of a pitch'],
    ['tents', 'Tents', [['mixed', 'All kinds'], ...TENTS]], ['tentSize', 'Size of the tents'], ['colours', 'Their colour', [['mixed', 'All colours'], ['white', 'White'], ['army', 'Army green'], ['green', 'Green'], ['blue', 'Blue'], ['orange', 'Orange'], ['red', 'Red'], ['yellow', 'Yellow']]],
    ['turned', 'Pitched', [['loose', 'By hand, a little out of line'], ['straight', 'In straight lines']]], ['pattern', 'Another arrangement'],
    ['ground', 'Ground', [['none', 'None, straight on the table'], ['green', 'Grass'], ['stone', 'Sand']]], ['things', 'Between the tents', [['none', 'Nothing'], ['fire', 'Camp fires']]],
  ],
  check: (c) => {
    const { q, pitches, k } = plan(c), kinds = [...new Set(pitches.map((t) => t.kind))];
    for (const kind of kinds) {
      const [w, d] = SIZE[kind], loose = c.turned === 'loose' ? 8 * k : 0, name = TENTS.find(([id]) => id === kind)![1].toLowerCase();
      if (w * q + loose > c.placeWidth || d * q + loose > c.placeDepth) throw Error('A ' + name + ' of this size needs a pitch at least ' + Math.ceil(w * q + loose) + ' mm wide and ' + Math.ceil(d * q + loose) + ' mm deep: make the pitches larger or the tents smaller.');
    }
    if (c.things !== 'none' && pitches.length > 1 && !firesOf(c, plan(c)).length) throw Error('There is no room for a camp fire between the tents: make the pitches wider, or choose Nothing for Between the tents.');
  },
  parts: campParts,
  footprint: (c) => { const { W, D } = plan(c); return [0, 0, W, D]; },
  about: (c, fmt) => { const { W, D } = plan(c); return 'A campsite of ' + c.columns * c.rows + (c.columns * c.rows > 1 ? ' tents, ' : ' tent, ') + fmt(W) + ' × ' + fmt(D) + ' mm.'; },
  steps: (c) => [...(c.ground === 'none' ? ['Stand the tents on the table, their doors to each other.'] : ['Lay the plates of ground against each other.', 'Glue each tent on its groundsheet.']), ...(c.things === 'none' ? [] : ['Glue the camp fires on last.'])],
  printing: 'Everything prints as it stands, without supports.',
});
