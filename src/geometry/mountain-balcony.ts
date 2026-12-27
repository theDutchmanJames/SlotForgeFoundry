// A timber balcony along a storey, an add-on (extras.ts): a floor of planks on
// shaped timbers, a railing in any style in front and round both ends, boxes of
// flowers on it. As wide as the wall if you like, in pieces that fit the plate;
// all of it prints flat.
import { checkEnds, checkJuts, cutAt } from './endurance-wall.ts';
import { num, onWallPick, pick, railingChoices, type Field } from './extra-fields.ts';
import { carriers, timber, touch, woodPick } from './mountain-wood.ts';
import { half, halves, thick } from './plain-shapes.ts';
import { railingPanel, type RailingStyle } from './railing-panel.ts';
import { chances } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, wallRoom, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Vec2, Vec3 } from '../types.ts';

const Z: Vec3 = [0, 0, 1];
export const LONG_BALCONY_FIELDS: readonly Field[] = [
  onWallPick('front'), pick('storey', 'At storey', '2', ...[2, 3, 4, 5, 6].map((n): [string, string] => [String(n), String(n)])), num('at', 'Middle from the left end', 60, 0, 1500), num('width', 'Width', 100, 16, 900), num('reach', 'Reaches out', 26, 6, 60),
  num('high', 'Height of the railing', 22, 6, 40), pick('railing', 'Railing', 'hearts', ...railingChoices), pick('flowers', 'Flowers on it', 'boxes', ['none', 'None'], ['boxes', 'Boxes of flowers'], ['full', 'Flowers all along']),
  pick('held', 'Timbers under it', 'braced', ['braced', 'On braces'], ['beams', 'Beams only']), woodPick('colour', 'Railing in', 'wood'), woodPick('second', 'Floor and timbers in', 'barrel'),
];
export interface LongBalconySettings { wall: Side; storey: string; at: number; width: number; reach: number; high: number; railing: string; flowers: string; held: string; colour: string; second: string }

/** Boxes of flowers hanging on the outside of a railing, printed on their backs: x0 to x1, the top of the box at z, the back of it `y` out. */
export function flowerBox(T: Tools, x0: number, x1: number, z: number, y: number, colour: string, seed: number): Manifold {
  const k = detailScale(), h = 3.6 * k, d = Math.max(2, 3 * k), rnd = chances(seed), bits: Manifold[] = [timber(T, T.box(x0, -y - d, z - h, x1, -y, z), colour)];
  // Leaves along the top and over the edge, and flowers in two colours among them.
  const n = Math.max(2, Math.round((x1 - x0) / (2.6 * k))), step = (x1 - x0) / n, ball = (x: number, v: number, r: number, deep: number, tint: string) => { const s = T.own(T.wasm.Manifold.cylinder(deep, r, r * 0.55, 10)); bits.push(touch(T, T.own(s.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, x, -y, v, 1])), tint)); };
  for (let j = 0; j < n; j++) { const x = x0 + (j + 0.5) * step; ball(x, z + (0.3 + 0.7 * rnd()) * k, step * 0.72, d + (0.3 + 0.5 * rnd()) * k, 'green'); if (rnd() < 0.75) ball(x + (rnd() - 0.5) * step * 0.5, z + (rnd() * 2.4 - 0.9) * k, Math.max(0.75, 0.95 * k), d + 1.5 * k, rnd() < 0.7 ? 'red' : 'white'); }
  return T.union(...bits);
}

export function longBalconyPlan(e: LongBalconySettings, P: WallPlace, name = 'Timber balcony'): WallPlan {
  const k = detailScale(), s = P.levels[Number(e.storey) - 1], h = e.width / 2, D = e.reach, slab = thick(2.2, 1.5), t = thick(1.9, 1.4), over = 0.8 * k;
  if (P.levels.length < 2) throw Error(name + ' goes on storey 2 or higher: add a storey first.');
  if (!s) throw Error(name + ' is on storey ' + e.storey + ': the building has ' + P.levels.length + '.');
  const F = s.floor, z0 = F - slab, { span, holes } = wallRoom(P, e.wall, F + e.high, name), high = e.high + 0.5;
  checkEnds(name, e.at, h, span, e.width);
  const mine = holes.map(([a, b, c, d]): OnWall => [a - e.at, b, c - e.at, d]), band: OnWall = [-h, z0, h, F - 0.2];
  if (mine.some((q) => meets(q, band, 0.1))) throw Error(name + ' has its floor across a window or a door: make the ones of the storey below lower, or make it narrower.');
  // Its ends are not in front of a window or a door.
  for (const q of mine) if (q[1] < F + e.high && q[3] > F) for (const u of [-h + t / 2, h - t / 2]) if (q[0] < u + t / 2 + 0.3 && q[2] > u - t / 2 - 0.3) throw Error(name + ' ends in front of a window or a door: make it wider or narrower.');
  const levels = P.levels, i = Number(e.storey) - 1;
  if (i === levels.length - 1 && F + high > (P.open ? s.eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * h), D + over)))) - 0.3) throw Error(name + ' reaches up into the roof: make the railing lower, or the storey higher.');
  if (P.columns(e.wall).deep) throw Error(name + ' cannot go on a wall with steel columns outside: take those off, or choose another wall.');
  const items: WallItem[] = [], x0 = -h, x1 = h, yf = D, plank = Math.max(2.6, 4 * k), count = Math.max(2, Math.round((x1 - x0) / plank)), wide = (x1 - x0) / count, seams = Array.from({ length: count - 1 }, (_, j) => x0 + (j + 1) * wide), floors = cutAt(x0, x1, seams);
  floors.forEach(([a, b], c) => items.push({
    key: 'floor' + half(floors, c).id, name: ', floor' + half(floors, c).name, role: 'floor', up: Z, apart: [c * 8 - (floors.length - 1) * 4, -10, 0], clear: 'z',
    make: (T) => timber(T, T.minus(T.box(a + (c ? 0.05 : 0), -yf - over, z0, b - (c < floors.length - 1 ? 0.05 : 0), -GAP, F), ...seams.filter((u) => u > a + 0.6 && u < b - 0.6).map((u) => T.box(u - 0.25, -yf - over - 1, F - 0.4, u + 0.25, 1, F + 1))), e.second),
  }));
  const style = e.railing as RailingStyle, size = { height: e.high, band: Math.max(1.2, 2 * k), thick: t, post: Math.max(2.4, 3 * k) }, fronts = halves(x0, x1), rail = (T: Tools, len: number) => railingPanel(T.wasm, T.own, style, { ...size, len });
  fronts.forEach(([a, b], c) => items.push({
    key: 'railing' + half(fronts, c).id, name: ', railing' + half(fronts, c).name, role: 'frame', up: OUT, apart: [c * 8 - (fronts.length - 1) * 4, -24, 6],
    make: (T) => { const u0 = a + (c ? 0.05 : 0), u1 = b - (c < fronts.length - 1 ? 0.05 : 0); return timber(T, T.own(rail(T, u1 - u0).transform([-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, u1, -yf, F + 0.05, 1])), e.colour); },
  }));
  const len = yf - t - 0.1 - Math.max(GAP, P.relief + GAP);
  if (len > 3 * k) for (const d of [-1, 1] as const) items.push({
    key: d < 0 ? 'end-1' : 'end-2', name: ', ' + (d < 0 ? 'left' : 'right') + ' end', role: 'frame', up: [d, 0, 0], apart: [d * 16, -10, 6], clear: 'x',
    make: (T) => { const y0 = -yf + t + 0.05, m = rail(T, len); return timber(T, T.own(d < 0 ? m.transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, y0, F + 0.05, 1]) : m.transform([0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, x1, y0 + len, F + 0.05, 1])), e.colour); },
  });
  let deep = yf + over;
  if (e.flowers !== 'none') {
    const y = yf + 0.15, box = (a: number, b: number): Vec2 => [a, b], runs = fronts.flatMap(([a, b]) => { if (e.flowers === 'full') return [box(a + 2 * k, b - 2 * k)]; const n = Math.max(1, Math.round((b - a) / (40 * k))), step = (b - a) / n; return Array.from({ length: n }, (_, j) => box(a + (j + 0.5) * step - Math.min(11 * k, step * 0.4), a + (j + 0.5) * step + Math.min(11 * k, step * 0.4))); }).filter(([a, b]) => b - a > 5 * k);
    runs.forEach(([a, b], j) => items.push({ key: 'flowers-' + (j + 1), name: ', flowers ' + (j + 1), role: 'frame', up: OUT, apart: [0, -36, 10], make: (T) => flowerBox(T, a, b, F + e.high * 0.72, y, e.second, 7 + j) }));
    deep = y + Math.max(2, 3 * k) + 1.6 * k;
  }
  // Its timbers stand beside shutters, sills and frames too.
  const round = P.juts(e.wall).filter((j) => j.out > 1.2 * k && j.name !== 'the lettering').map(({ box: [a, b, c, d] }): OnWall => [a - e.at, b, c - e.at, d]), under = P.levels[i - 1], n = Math.max(2, Math.round(e.width / (32 * k)) + 1), held = carriers({ from: x0 + k, to: x1 - k, count: n, top: () => z0 - 0.05, reach: D * 0.92, low: under.floor + 6 * k, holes: [...mine, ...round], colour: e.second, name, braced: e.held === 'braced', else: 'choose Beams only under it, or make the windows below lower.' });
  items.push(...held.items);
  checkJuts(name, P, e.wall, [e.at - h, z0, e.at + h, F + high], D - t - 0.5 * k);
  return { items, from: e.at - h - 0.2, to: e.at + h + 0.2, deep: deep + 0.2, mirrored: false, at: e.at, high: [z0 - held.drop, F + high + (e.flowers === 'none' ? 0 : 2 * k)] };
}
