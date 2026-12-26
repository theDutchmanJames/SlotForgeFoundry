// Corner towers and clock towers, extras of a box building (extras.ts): round,
// eight-sided or square, on a corner, against a wall or on the roof. Below the
// eaves a tower at a corner or a wall is open where the building stands, its
// ends glued to the walls; from the eaves up it is whole and stands on their
// tops, the roof cut round it (cutForTowers). One that begins up the wall has a
// foot that prints upside down, as has the one that sits over a sloped roof.
// Drawn round a corner or a point of a wall at 0, 0, the building at y > 0 (and
// at a corner x > 0), then turned to its place.
import { WALL_TEXTURES, painted } from './building-texture.ts';
import { num, pick, type Field } from './extra-fields.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { CLOCK_MARKS, COVERS, FINIALS, HOURS, MINUTES, TOWER_ROOFS, WINDOW_SHAPES, alongSides, belfryPart, belfrySizes, bellPart, clockFace, clockItem, clockSeat, clockThick, headHigh, onSide, openingRing, roofHigh, roofOver, roofPart, surround, vane, windowParts, type TowerRoof, type TowerWindow } from './tower-parts.ts';
import { LEAN, SHAPES, about, clean, dressed, hollow, hoop, largest, ridge, spigot, turned, wallOf, type Shape } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import { GAP, mm, wallRoom, type Side, type WallPlace } from './wall-room.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

const LOOKS = (width: number, high: number, roof: number, rows = '2'): Field[] => [
  pick('windows', 'Windows', 'round', ...WINDOW_SHAPES), pick('count', 'Windows round it', '3', ...Array.from({ length: 8 }, (_, i): [string, string] => [String(i + 1), String(i + 1)])), pick('rows', 'Rows of windows', rows, ...Array.from({ length: 6 }, (_, i): [string, string] => [String(i + 1), String(i + 1)])),
  num('windowWidth', 'Window width', width, 3, 40), num('windowHeight', 'Window height', high, 6, 90),
  pick('walls', 'Built of', 'same', ['same', 'The same as the building'], ...WALL_TEXTURES.map(([id, label]): [string, string] => [id, label])), pick('courses', 'Bands between the rows', 'yes', ['yes', 'Yes'], ['no', 'No']),
  pick('cornice', 'Top of the walls', 'moulded', ['moulded', 'Moulded'], ['arches', 'A row of small arches'], ['none', 'Plain']),
  pick('roof', 'Roof', 'cone', ...TOWER_ROOFS), num('roofHeight', 'Height of the roof', roof, 5, 260), pick('cover', 'Covered with', 'slates', ...COVERS), pick('finial', 'On its tip', 'ball', ...FINIALS),
];
const CLOCK = (size: number): Field[] => [num('clockWidth', 'Clock width', size, 8, 90), pick('marks', 'On the clock', 'marks', ...CLOCK_MARKS), pick('hour', 'Hour', '10', ...HOURS), pick('minute', 'Minutes', '10', ...MINUTES)];
export const CORNER_TOWER_FIELDS: readonly Field[] = [
  pick('corner', 'Corner', 'frontleft', ['frontleft', 'Front left'], ['frontright', 'Front right'], ['backright', 'Back right'], ['backleft', 'Back left']), pick('shape', 'Shape', 'round', ...SHAPES),
  pick('foot', 'Stands', 'ground', ['ground', 'On the ground'], ['cone', 'Up the wall, on a cone'], ['steps', 'Up the wall, on steps'], ['bowl', 'Up the wall, on a bowl']), num('start', 'Begins above the table', 60, 5, 600),
  num('width', 'Width', 50, 16, 135), pick('out', 'Stands out', 'half', ['quarter', 'A quarter of its width'], ['half', 'Half its width']), num('height', 'Its walls above the table', 150, 20, 800),
  ...LOOKS(10, 24, 56), pick('clocks', 'Clock faces', '0', ['0', 'None'], ['1', 'One'], ['2', 'Two, over the walls'], ['4', 'Four']), ...CLOCK(24),
];
export const CLOCK_TOWER_FIELDS: readonly Field[] = [
  pick('wall', 'Stands', 'roof', ['roof', 'On the roof'], ['front', 'Against the front wall'], ['back', 'Against the back wall'], ['left', 'Against the left wall'], ['right', 'Against the right wall']),
  num('x', 'Its middle from the left', 90, 0, 1500), num('y', 'Its middle from the front', 60, 0, 1500), num('at', 'Its middle from the left end', 60, 0, 1500),
  pick('shape', 'Shape', 'square', ...SHAPES), num('width', 'Width', 42, 14, 135), pick('out', 'Stands out', 'half', ['quarter', 'A quarter of its width'], ['half', 'Half its width'], ['most', 'Three quarters of its width']),
  num('rise', 'Its walls above the roof', 72, 14, 500), num('height', 'Its walls above the table', 190, 30, 800),
  ...LOOKS(8, 18, 46, '1'), pick('clocks', 'Clock faces', '4', ['1', 'One, in front'], ['2', 'Two, at the sides'], ['3', 'Three'], ['4', 'Four']), ...CLOCK(26),
  pick('belfry', 'Belfry', 'none', ['none', 'None'], ['open', 'Open, with arches'], ['bell', 'Open, with a bell']), num('belfryHeight', 'Height of the belfry', 34, 16, 160),
];
export interface TowerSettings {
  type: string; corner?: string; wall?: string; x?: number; y?: number; at?: number; shape: string; foot?: string; start?: number; width: number; out: string; rise?: number; height: number;
  windows: string; count: string; rows: string; windowWidth: number; windowHeight: number; walls: string; courses: string; cornice: string; roof: string; roofHeight: number; cover: string; finial: string;
  clocks: string; clockWidth: number; marks: string; hour: string; minute: string; belfry?: string; belfryHeight?: number;
}
export const isTower = (e: { type: string }) => e.type === 'cornertower' || e.type === 'clocktower';
/** Whether it stands on the roof, or on the table. */
export const towerOnRoof = (e: { type: string; [key: string]: unknown }) => e.type === 'clocktower' && e.wall === 'roof';
export const towerOnGround = (e: { type: string; [key: string]: unknown }) => (e.type === 'cornertower' && e.foot === 'ground') || (e.type === 'clocktower' && e.wall !== 'roof');
/** The settings that say nothing as the others stand. */
export function idleTower(e: { type: string; [key: string]: unknown }): string[] {
  const clock = e.type === 'clocktower', roof = e.wall === 'roof';
  return [
    ...(clock ? (roof ? ['at', 'out', 'height'] : ['x', 'y', 'rise']) : e.foot === 'ground' ? ['start'] : []),
    ...(e.windows === 'none' ? ['count', 'rows', 'windowWidth', 'windowHeight'] : []),
    ...(e.roof === 'flat' ? ['roofHeight', 'cover', 'finial'] : []),
    ...(e.clocks === '0' ? ['clockWidth', 'marks', 'hour', 'minute'] : []),
    ...(clock && e.belfry === 'none' ? ['belfryHeight'] : []),
  ];
}
/** What a tower is built of: a texture, its wear and the building's texture settings. */
export interface TowerDress { walls: string; wear: number; texture?: object }

const ROUND: readonly Side[] = ['front', 'right', 'back', 'left'];
const CORNERS = ['frontleft', 'frontright', 'backright', 'backleft'];
/** How far a shape reaches sideways, `s` in front of its middle. */
const wideAt = (shape: Shape, r: number, s: number) => (shape === 'square' ? r : shape === 'round' ? Math.sqrt(Math.max(0, r * r - s * s)) : Math.min(r, r * Math.SQRT2 - Math.abs(s)));
/** The height of the top of the roof over a point of the top storey's own plan; past its walls none. */
export function roofTop(P: WallPlace, x: number, y: number) {
  const s = P.levels.at(-1)!, e = 0.5;
  // On a ridge too it is as thick as the slopes that meet there.
  if (P.plain && P.planes.length) return s.eave + Math.max(0, Math.min(...P.planes.map(({ dir, s0, t }) => t * (x * dir[0] + y * dir[1] - s0) + P.roof * Math.hypot(1, t))));
  const steep = Math.hypot((P.roofAt(x + e, y) - P.roofAt(x - e, y)) / (2 * e), (P.roofAt(x, y + e) - P.roofAt(x, y - e)) / (2 * e));
  return s.eave + P.roofAt(x, y) + P.roof * Math.hypot(1, Math.min(steep, 4));
}
/** The highest of the roof within so far of a point, on the plan of the top storey, over the building itself: looked for ever closer round the best place so far. */
export function highest(P: WallPlace, [cx, cy]: Vec2, hx: number, hy = hx, round = false) {
  const s = P.levels.at(-1)!;
  let high = s.eave + P.roof, best: Vec2 = [cx, cy];
  for (let step = 1; step > 0.002; step *= 0.5) {
    const [bx, by] = best;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const x = bx + (i / 6) * hx * step, y = by + (j / 6) * hy * step, u = (x - cx) / hx, v = (y - cy) / hy;
      if ((round ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v))) > 1.0001 || x <= 0 || y <= 0 || x >= s.width || y >= s.depth) continue;
      const z = roofTop(P, x, y);
      if (z > high) { high = z; best = [x, y]; }
    }
  }
  return high;
}

/** Nothing sits over a slope so steep that its foot would run out into a thin edge. */
export function steepUnder(P: WallPlace, at: readonly Vec2[], name: string) {
  if (at.some(([x, y]) => (P.panelAt(x, y)?.t ?? 0) > 1.25)) throw Error(name + ' reaches over the steep part of the roof: make it smaller, or move it to the middle.');
}

interface Clock { angle: number; z: number; a: number; seat: number; from: number; out: number }
/** The tower, planned: throws what cannot be, the reason starting with its name. */
export function towerPlan(e: TowerSettings, P: WallPlace, name = 'Tower') {
  const k = detailScale(), up = (v: number) => mm(Math.ceil(v * 10) / 10), down = (v: number) => mm(Math.floor(v * 10) / 10), shape = e.shape as Shape, r = e.width / 2, corner = e.type === 'cornertower', onRoof = towerOnRoof(e as never), top = P.levels.at(-1)!, ground = P.levels[0], W = ground.width, D = ground.depth, wall = wallOf(r);
  const side = corner ? CORNERS.indexOf(e.corner!) : onRoof ? 0 : ROUND.indexOf(e.wall as Side), turn = side * 90, region = onRoof ? 'none' : corner ? 'corner' : 'wall';
  const share = { quarter: 0.25, half: 0.5, most: 0.75 }[e.out] ?? 0.5, s = region === 'none' ? 0 : r - 2 * r * share, c: Vec2 = [corner ? s : 0, s];
  const origin: Vec2 = onRoof ? [top.ox + e.x!, top.oy + e.y!] : corner ? ([[0, 0], [W, 0], [W, D], [0, D]] as Vec2[])[side] : ([[e.at!, 0], [W, e.at!], [W - e.at!, D], [0, D - e.at!]] as Vec2[])[side];
  const a0 = (turn * Math.PI) / 180, cos = Math.round(Math.cos(a0)), sin = Math.round(Math.sin(a0));
  /** From its own frame to the plan of the building, and to that of the top storey. */
  const plan = ([x, y]: Vec2): Vec2 => [x * cos - y * sin + origin[0], x * sin + y * cos + origin[1]], over = (q: Vec2): Vec2 => { const [x, y] = plan(q); return [x - top.ox, y - top.oy]; };
  if (2 * r > 180) throw Error(name + ' is too wide for the plate: at most 180 mm.');
  const roofed: TowerRoof = { roof: e.roof, high: e.roofHeight, cover: e.cover, finial: !onRoof && e.height <= top.eave ? 'none' : e.finial }, eave = top.eave, ledge = P.out(ROUND[side], false), hang = roofOver(roofed, r) + (e.roof === 'flat' ? 0 : Math.max(0.9, 1.15 * k)), bell = !corner && e.belfry !== 'none' ? e.belfryHeight! : 0;
  const u = Math.min(1.25 * k, r * 0.08), corniceHigh = e.cornice === 'moulded' ? 4.6 * u : e.cornice === 'arches' ? 12.5 * u : 0;
  // What is under it: the table, its foot up the wall, or the roof.
  const near0 = Math.min(hang, r + 2 * k), high = highest(P, over(c), near0, near0, shape === 'round'), flat = P.flat;
  const foot = corner && e.foot !== 'ground' ? r * (e.foot === 'steps' ? 1.15 : e.foot === 'bowl' ? 1.05 : 1.35) : 0, z0 = onRoof ? (flat ? eave + P.roof : high + 2.5 * k) : corner && e.foot !== 'ground' ? e.start! : 0, zt = onRoof ? high + e.rise! : e.height, z1 = zt + bell, total = z1 + roofHigh(roofed);
  if (foot && z0 - foot < ground.floor + 0.5) throw Error(name + ' has no room for its foot over the base: let it begin at ' + up(ground.floor + foot + 0.5) + ' mm or higher, or stand on the ground.');
  if (foot && z0 > eave - 8 * k) throw Error(name + ' begins on the wall, under the roof: at ' + down(eave - 8 * k) + ' mm at most.');
  if (zt - z0 < 12 * k) throw Error(name + ' is too low: make its walls end at least ' + (onRoof ? up(z0 + 12 * k - high) + ' mm above the roof.' : up(z0 + 12 * k) + ' mm above the table.'));
  // Over the roof it stands clear of it; or all of it stays under the eaves.
  const walls = onRoof ? [] : ROUND.filter((_, i) => i === side || (corner && i === (side + 3) % 4)), along = (w: Side) => (corner ? (w === ROUND[side] ? 0 : w === 'front' || w === 'back' ? W : D) : e.at!);
  /** The lowest of the roof's overhang, or of its gutter, beside it. */
  const lowest = walls.reduce((m, w) => Math.min(m, P.under(w, along(w), 999)), eave);
  if (!onRoof) {
    const least = high + Math.max(4 * k, 2.5, corniceHigh + 1.2 * k);
    const under = walls.reduce((m, w) => Math.min(m, P.under(w, along(w), hang - s)), Infinity);
    if (zt < least && total > under - 1) throw Error(name + ' runs into the roof: end its walls at ' + up(least) + ' mm or higher, above the roof' + (zt - (total - under + 1) > z0 + 14 * k ? ', or at ' + down(zt - (total - under + 1)) + ' mm or lower, under it' : '') + '.');
  }
  const whole = !onRoof && zt > eave, near = !onRoof, reach = corner ? s + wideAt(shape, r, s) : wideAt(shape, r, Math.max(0, s));
  if (near) {
    if (P.balcony) throw Error(name + ' would stand in the balcony: it needs a building without one.');
    const zf = foot ? z0 - foot : 0, m = 2.2 * k;
    const check = (w: Side, lo: number, hi: number) => {
      const long = w === 'front' || w === 'back' ? W : D, { span, holes } = wallRoom(P, w, Math.min(zt, eave), name);
      if (whole && P.levels.some((l) => l.width !== W || l.depth !== D)) throw Error(name + ' needs storeys that are all as wide and as deep as the ground floor.');
      if (lo < span[0] - 0.01 && !corner) throw Error(name + ' reaches past the end of the wall: put its middle at ' + up(reach + 2 * k) + ' to ' + down(long - reach - 2 * k) + ' mm.');
      if (hi > span[1] + 0.01 && !corner) throw Error(name + ' reaches past the end of the wall: put its middle at ' + up(reach + 2 * k) + ' to ' + down(long - reach - 2 * k) + ' mm.');
      const blocks = holes.filter((h) => h[1] < zt + 2 * k && h[3] > zf - 2 * k), hit = blocks.filter((h) => h[0] < hi + m && h[2] > lo - m);
      if (P.lettered(w).some((h) => h[0] < hi + m && h[2] > lo - m && h[1] < zt && h[3] > zf)) throw Error(name + ' would cover lettering on the ' + w + ' wall: move one of them.');
      if (!hit.length) return;
      if (corner) {
        const free = w === ROUND[side] ? Math.min(...hit.map((h) => h[0])) : long - Math.max(...hit.map((h) => h[2])), wide = ((free - m) / reach) * e.width;
        throw Error(name + ' stands across a window or a door in the ' + w + ' wall: ' + (wide >= 16 * k ? 'make it at most ' + down(wide) + ' mm wide, or ' : '') + 'move that, or choose another corner.');
      }
      const free = Array.from({ length: Math.ceil(long) }, (_, j) => j).filter((x) => x - reach >= span[0] + 2 * k && x + reach <= span[1] - 2 * k && !blocks.some((h) => h[0] < x + reach + 2 * k + m && h[2] > x - reach - 2 * k - m)).sort((p, q) => Math.abs(p - e.at!) - Math.abs(q - e.at!))[0];
      throw Error(name + ' stands across a window or a door: ' + (free === undefined ? 'make it narrower, or choose another wall.' : 'put its middle at ' + mm(free) + ' mm from the left end.'));
    };
    if (corner) { const back = ROUND[(side + 3) % 4], long = back === 'front' || back === 'back' ? W : D; check(ROUND[side], -r, reach); check(back, long - reach, long + r); if (2 * r > Math.min(W, D) * 0.9) throw Error(name + ' is too wide for this building: at most ' + down(Math.min(W, D) * 0.9) + ' mm.'); }
    else { check(ROUND[side], e.at! - reach - 2 * k, e.at! + reach + 2 * k); if (whole && s + r > (e.wall === 'front' || e.wall === 'back' ? D : W) * 0.46) throw Error(name + ' reaches too far over the building: make it narrower, or let it stand out more.'); }
  } else {
    if (!P.plain) throw Error(name + ' stands on a flat, sloped, two-sided, hip, gambrel or mansard roof: choose another roof, or stand it against a wall.');
    steepUnder(P, [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]): Vec2 => [e.x! + x, e.y! + y]), name);
    const m = (P.rail ? 6 : 2) * k, q = r + m;
    if (e.x! < q - 0.01 || e.y! < q - 0.01 || e.x! > top.width - q + 0.01 || e.y! > top.depth - q + 0.01) throw Error(name + ' stands over the edge of the roof: ' + (2 * q > Math.min(top.width, top.depth) ? 'make it at most ' + down(Math.min(top.width, top.depth) - 2 * m) + ' mm wide.' : 'its middle at ' + up(q) + ' to ' + down(top.width - q) + ' mm from the left and ' + up(q) + ' to ' + down(top.depth - q) + ' mm from the front.'));
  }

  // From the top down: its cornice, the clocks, then the rows of windows.
  const n = Number(e.clocks), clockA = n ? e.clockWidth / 2 : 0, seat = clockA + 0.8 * k, face = r + 0.9 * k;
  const room = shape === 'round' ? 0.78 * r : shape === 'square' ? r - 1.6 * k : r * 0.414 - 0.6 * k;
  if (n && seat > room) throw Error(name + ' is too narrow for its clocks: make them at most ' + down(2 * (room - 0.8 * k)) + ' mm wide.');
  const from = shape === 'round' ? Math.sqrt(r * r - seat * seat) - 0.4 : r - 0.4, clockZ = zt - corniceHigh - seat - 1.4 * k, clockLow = clockZ - seat - (face - from) * 1.08 - 1.2 * k;
  const front = corner ? (side % 2 ? -90 : 0) : 0, angles = !n ? [] : n === 4 ? [0, 90, 180, 270] : corner ? (n === 2 ? [0, 270] : [shape === 'square' ? (front + 360) % 360 : 315]) : n === 3 ? [0, 90, 270] : n === 2 ? [90, 270] : [0];
  /** Whether something on a side, `half` wide, is outside the building or above its roof there. */
  const free = (angle: number, half: number, low: number) => {
    if (region === 'none') return true;
    const [dx, dy] = about([0, 0], angle, 1), at = [-1, -0.5, 0, 0.5, 1].flatMap((q) => [r * 0.9, r + 1.5 * k].map((o): Vec2 => { const w = shape === 'round' ? Math.sqrt(Math.max(0, o * o - (q * half) ** 2)) : o; return [c[0] + dx * w - dy * q * half, c[1] + dy * w + dx * q * half]; }));
    const m = P.relief + 1.2 * k, inside = ([x, y]: Vec2) => (corner ? x > -m && y > -m : y > -m);
    if (!at.some(inside)) return true;
    return at.every((q) => { const [x, y] = over(q); return low > eave && low > (x > 0 && y > 0 && x < top.width && y < top.depth ? roofTop(P, x, y) : inside(q) ? high : eave) + 1.5 * k; });
  };
  const clocks: Clock[] = angles.map((angle) => ({ angle, z: clockZ, a: clockA, seat, from, out: face }));
  for (const q of clocks) if (!free(q.angle, seat, clockLow + 1.2 * k)) throw Error(name + ' has a clock face behind the roof or the wall: make its walls at least ' + up(high + 1.7 * k + (zt - clockLow)) + ' mm high, or take fewer clocks.');
  const joinAt = whole ? eave : null, clearOf = eave + P.roof + 1.2 * k, lo = z0 + (region !== 'none' && !foot ? ground.floor : 0) + 3 * k, hi = n ? clockLow : zt - corniceHigh - 1.5 * k;
  if (n && (clockLow < z0 + 2 * k || (joinAt !== null && clockLow < clearOf && clockZ + seat > lowest - 1))) throw Error(name + ' has no room for its clocks: make its walls at least ' + up((joinAt !== null && clockLow < clearOf ? clearOf + 0.1 : z0 + 2 * k) + zt - clockLow - (onRoof ? high : 0)) + ' mm high' + (onRoof ? ' above the roof' : '') + ', or the clocks smaller.');
  if (joinAt !== null && zt - corniceHigh < joinAt + 0.5) throw Error(name + ' ends too close to the eaves: make its walls at least ' + up(joinAt + corniceHigh + 1) + ' mm high.');

  // The rows: shared out over the part below the eaves and the one above.
  const zones = (joinAt === null ? [[lo, hi]] : [[lo, Math.min(hi, lowest - 1.5 * k)], [clearOf, hi]]).filter(([a, b], i, list) => b - a > 4 * k || (list.length === 1 && !i)) as Vec2[];
  const { band, out: proud } = surround(), slit = e.windows === 'slit', ww = slit ? Math.max(1.6, e.windowWidth * 0.4) : e.windowWidth, wh = e.windowHeight, rows = e.windows === 'none' ? 0 : Number(e.rows), need = wh + 2 * band + (proud + 0.7 * k + wall) * 1.08 * 0.5 + 3 * k, cells: Vec2[] = [], windows: TowerWindow[] = [];
  const side0 = shape === 'round' ? 1.25 * r : shape === 'square' ? 2 * r - 2 * wall - 2 : 0.8284 * r - 2 * band - 0.6 * k;
  if (rows && ww + 2 * band > side0) throw Error(name + ' is too narrow for its windows: make them at most ' + down((side0 - 2 * band) / (slit ? 0.4 : 1)) + ' mm wide.');
  if (rows && headHigh(e.windows, ww) > wh * 0.8) throw Error(name + ', window height: at least ' + up(headHigh(e.windows, ww) / 0.8) + ' mm for this width.');
  const each = zones.map(([a, b]) => Math.max(0, Math.floor((b - a) / need))), all = zones.reduce((m, [a, b]) => m + b - a, 0), take = zones.map(([a, b], i) => Math.min(each[i], Math.round((rows * (b - a)) / all)));
  for (let left = rows - take.reduce((m, v) => m + v, 0); left; ) { const i = left > 0 ? take.findIndex((v, j) => v < each[j]) : take.findIndex((v) => v > 0); if (i < 0) break; take[i] += Math.sign(left); left -= Math.sign(left); }
  const fit = take.reduce((m, v) => m + v, 0);
  if (fit < rows) {
    // The rows that are short go at the top.
    const a = joinAt === null ? lo : clearOf, most = Math.max(0, Math.floor((hi - a) / need)), enough = up(zt + (most + rows - fit) * need - (hi - a) + 0.1 - (onRoof ? high : 0));
    throw Error(name + ' has room for ' + (fit ? fit + (fit > 1 ? ' rows' : ' row') + ' of these windows: take fewer,' : 'no window this high: make the windows lower,') + ' or make its walls at least ' + enough + ' mm high' + (onRoof ? ' above the roof.' : '.'));
  }
  const step = Math.min(270 / Math.max(3, Number(e.count)), 90), mid = corner ? 315 : 0, order = (list: number[]) => list.sort((p, q) => Math.abs(((p - mid + 540) % 360) - 180) - Math.abs(((q - mid + 540) % 360) - 180) || p - q);
  const spots = shape === 'square' ? order([0, 270, 90, 180]).slice(0, Number(e.count)) : shape === 'eight' ? order([0, 45, 90, 135, 180, 225, 270, 315]).slice(0, Number(e.count)) : region === 'none' ? Array.from({ length: Number(e.count) }, (_, j) => (j * 360) / Number(e.count)) : Array.from({ length: Number(e.count) }, (_, j) => (mid + (j - (Number(e.count) - 1) / 2) * step + 720) % 360);
  // On a round one they keep apart.
  if (rows && shape === 'round' && Number(e.count) > 1 && 2 * r * Math.sin(((region === 'none' ? 360 / Number(e.count) : step) * Math.PI) / 360) < ww + 2 * band + 2.4 * k) throw Error(name + ' has no room for so many windows side by side: take fewer, or make them narrower.');
  zones.forEach(([a, b], i) => {
    for (let j = 0; j < Math.max(1, take[i]); j++) {
      const m = Math.max(1, take[i]), z = [a + ((b - a) * j) / m, a + ((b - a) * (j + 1)) / m] as Vec2;
      cells.push(z);
      if (take[i]) for (const angle of spots) { const low = (z[0] + z[1]) / 2 - wh / 2 + 0.6 * k; if (free(angle, ww / 2 + band, low - band)) windows.push({ angle, wide: ww, z0: low, z1: low + wh, shape: e.windows }); }
    }
  });
  if (rows && !windows.length) throw Error(name + ' has its windows behind the roof or the wall: take more of them, or make it higher.');

  // Its sections: a joint at the eaves, others where nothing is in the way.
  const busy: Vec2[] = [...windows.map((w): Vec2 => [w.z0 - band - (proud + wall) * 1.1 - 0.4, w.z1 + band + 0.6]), ...clocks.map((): Vec2 => [clockLow, clockZ + seat + 0.6]), [zt - corniceHigh - 1, zt + 1]], sections: Vec2[] = [];
  for (const [a, b] of (joinAt !== null ? [[z0, joinAt], [joinAt, zt]] : [[z0, zt]]) as Vec2[]) {
    const most = 176, clear = (z: number) => !busy.some(([p, q]) => z > p && z < q);
    let cuts: number[] | null = b - a <= most ? [] : null;
    for (let m = Math.ceil((b - a) / most); !cuts && m < 12; m++) {
      const at = Array.from({ length: m - 1 }, (_, j) => { const want = a + ((b - a) * (j + 1)) / m; return Array.from({ length: 160 }, (_, q) => want + (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 0.5).find((z) => clear(z) && z > a + 8 && z < b - 8) ?? NaN; });
      if ([...at, b].every((z, j) => z - (j ? at[j - 1] : a) <= most && z - (j ? at[j - 1] : a) > 6)) cuts = at;
    }
    if (!cuts) throw Error(name + ' has no place for a joint that keeps its pieces on the plate: change its windows a little.');
    [a, ...cuts].forEach((z, j) => sections.push([z, cuts![j] ?? b]));
  }
  // A band between each two rows, and at every joint.
  const line = { high: 2 * k, out: 0.8 * k }, bands = e.courses === 'yes' ? [...new Set([...sections.slice(1).map(([z]) => z), ...cells.slice(1).map(([z]) => z)])].filter((z, _, list) => { const at = sections.some(([q]) => Math.abs(q - z) < 0.01); return (at || !list.some((q) => q !== z && Math.abs(q - z) < 5 * k)) && !(whole && z > eave + 0.1 && z - 1.8 * line.out < high + 0.5) && !busy.some(([p, q]) => z + line.high > p && z - 1.8 * line.out < q) && (at || !sections.some(([q]) => z - 1.8 * line.out < q && z + line.high > q)); }) : [];
  const reachOut = Math.max(hang, face + clockThick().plate, r + 2 * k);
  return { k, e, name, shape, r, c, s, region, turn, origin, plan, z0, zt, z1, total, eave, whole, foot, wall, u, corniceHigh, clocks, windows, sections, bands, line, roofed, bell, ledge, relief: P.relief, floor: ground.floor, onRoof, flat, high, lowest, reachOut, topAt: [top.ox, top.oy] as Vec2, planes: P.planes, roofThick: P.roof };
}
export type TowerPlan = ReturnType<typeof towerPlan>;
/** What a tower takes up of the walls it stands against, [u0, z0, u1, z1] from the left end of each as you look at it: two of them at a corner, none on the roof. */
export function onWalls(p: TowerPlan, P: WallPlace): { wall: Side; box: [number, number, number, number] }[] {
  if (p.region === 'none') return [];
  const { e, r, s, k, shape } = p, m = 2.2 * k, low = p.foot ? p.z0 - p.foot - m : 0, side = p.turn / 90;
  if (p.region === 'wall') { const reach = wideAt(shape, r, Math.max(0, s)) + m; return [{ wall: ROUND[side], box: [e.at! - reach, low, e.at! + reach, p.zt + m] }]; }
  const reach = s + wideAt(shape, r, s) + m, past = ROUND[(side + 3) % 4], long = past === 'front' || past === 'back' ? P.levels[0].width : P.levels[0].depth;
  return [{ wall: ROUND[side], box: [-r - m, low, reach, p.zt + m] }, { wall: past, box: [long - reach, low, long + r + m, p.zt + m] }];
}

const FAR = 2000;
/** The building as a tower's own frame sees it, from z0 to z1, grown by `by`: a corner or everything behind a wall. */
const building = (T: Tools, p: TowerPlan, by: number, z0: number, z1: number) => T.box(p.region === 'corner' ? -by : -FAR, -by, z0, FAR, FAR, z1);
/** A part of a tower without what is inside the building: a glue gap off the walls. */
const open = (T: Tools, p: TowerPlan, s: Manifold) => (p.region === 'none' ? s : T.minus(s, building(T, p, GAP, -9, FAR)));
/** The same for what is on top of the walls: whole, if they rise over the roof. */
const openTop = (T: Tools, p: TowerPlan, s: Manifold) => (p.whole ? s : open(T, p, s));
/** What stands out from it, clear of the base and of the reliefs on the walls. */
const beside = (T: Tools, p: TowerPlan, s: Manifold) => (p.region === 'none' ? s : T.minus(s, building(T, p, p.ledge + 0.3, -9, Math.min(p.floor + 0.3, p.eave)), building(T, p, Math.max(GAP, p.relief + (p.relief ? 0.3 : 0)), -9, p.whole ? p.high + 0.3 : FAR)));

/** Its foot up the wall: its outline from its tip up to where the walls begin, `by` larger. */
function footLine(p: TowerPlan, by = 0): Ring {
  const { r, z0, foot, k, e } = p, zf = z0 - foot, tip = 2 * k, rim = 0.8 * k;
  const line: Vec2[] = e.foot === 'steps' ? Array.from({ length: 4 }, (_, j) => j).flatMap((j): Vec2[] => { const a = tip + ((r + rim - tip) * (j + 1)) / 4, z = zf + (foot * j) / 4; return [[a - 1.2 * k, z], [a, z + 1.2 * k], [a, zf + (foot * (j + 1)) / 4]]; })
    : e.foot === 'bowl' ? [...Array.from({ length: 21 }, (_, j): Vec2 => { const q = (j / 20) * (Math.PI / 2); return [tip + (r - tip) * Math.sin(q), z0 - 2.4 * k - (foot - 2.4 * k) * Math.cos(q)]; }), [r + rim, z0 - 2.4 * k + rim], [r + rim, z0]]
      : [[tip, zf], [r, z0 - 2.4 * k - rim], [r + rim, z0 - 2.4 * k], [r + rim, z0]];
  return [[0, line[0][1] - by], [line[0][0] + by, line[0][1] - by], ...line.map(([a, z]): Vec2 => [a + by, z]), [0, z0]];
}
/** One section of its walls. */
function section(T: Tools, p: TowerPlan, i: number, dress: TowerDress): Manifold {
  const { k, c, r, shape, wall, u } = p, [z0, z1] = p.sections[i], last = i === p.sections.length - 1, at = () => r, here = (z: number) => z >= z0 - 1e-6 && z < z1 - 0.01, plate = (z: number) => Math.abs(z - z0) < 0.01;
  const wins = p.windows.filter((w) => here(w.z0)), clocks = last ? p.clocks : [], g = surround(), zc = p.zt - p.corniceHigh;
  const body = dressed(T, c, shape, at, [z0, z1], wall, { kind: dress.walls, wear: dress.wear, settings: dress.texture, ...(last && { upto: zc }), keep: [...wins.map((w) => ({ angle: w.angle, wide: w.wide + 2 * g.band + 1.2 * k, z: [w.z0 - g.band - 1, w.z1 + g.band] as const })), ...clocks.map((q) => ({ angle: q.angle, wide: 2 * q.seat, z: [q.z - q.seat - (q.out - q.from) * 1.1, q.z + q.seat] as const }))] });
  const on: Manifold[] = [], cuts: Manifold[] = [hollow(T, c, shape, at, [z0, z1], !last)], bars: Manifold[] = [], paint = (s: Manifold) => painted(T.own, s, 'trim');
  if (!i && !p.foot) on.push(paint(hoop(T, c, shape, at, z0, 3 * k, 1.1 * k, true)));
  for (const z of p.bands) if (here(z)) on.push(paint(hoop(T, c, shape, at, z, p.line.high, p.line.out, plate(z))));
  if (last) {
    // Its cornice, each step out sloped underneath.
    const rise = (o: number) => o / LEAN;
    if (p.e.cornice === 'moulded') on.push(paint(turned(T, c, shape, [[0, zc], [r - 0.05, zc], [r + 0.9 * u, zc + rise(0.95 * u)], [r + 0.9 * u, zc + 2.2 * u], [r + 2 * u, zc + 2.2 * u + rise(1.1 * u)], [r + 2 * u, p.zt], [0, p.zt]])));
    if (p.e.cornice === 'arches') {
      const o = 1.5 * u, zr = zc + rise(o + 0.05), za = p.zt - 2.4 * u, ring = turned(T, c, shape, [[0, zc], [r - 0.05, zc], [r + o, zr], [r + o, za], [0, za]]), pitch = Math.max(6.4 * u, 2.8), wide = Math.max(1.3, pitch * 0.52);
      on.push(T.minus(ring, // At the corners a pier between two arches holds on to the wall.
      ...alongSides(shape, shape === 'round' ? r + o : r - 0.5, pitch).map(({ angle, off }) => { const w = openingRing('pointed', wide, zc - 1, za - 1.1 * u); return onSide(T, c, angle, w.map(([x, z]): Vec2 => [x + off, z]), r - 0.02, r + 9, false); })));
      on.push(paint(turned(T, c, shape, [[0, za - 0.2], [r + o, za - 0.2], [r + o, za], [r + o + 0.9 * u, za + rise(0.9 * u)], [r + o + 0.9 * u, p.zt], [0, p.zt]])));
    }
  }
  for (const w of wins) { const q = windowParts(T, c, r, wall, w); on.push(q.frame); cuts.push(q.cut); bars.push(...q.bars); }
  for (const q of clocks) on.push(clockSeat(T, c, q.angle, q.z, q.seat, q.from, q.out));
  // The windows go through what stands out as well; a clock's seat stays whole.
  let s = T.union(T.minus(T.union(body, ...on.map((q) => beside(T, p, q))), ...cuts), ...bars);
  s = T.union(s, last ? ridge(T, c, r, wall, p.zt, shape) : spigot(T, c, shape, at, z1));
  return clean(T, z0 < p.eave - 0.01 ? open(T, p, s) : s);
}
/** The sloped roof under a tower, from its top surface down, a little higher than it is. */
export function underRoof(T: Tools, planes: WallPlace['planes'], eave: number, thickRoof: number, [ox, oy]: Vec2, by = 0.12): Manifold {
  let s = T.box(-FAR, -FAR, eave - 400, FAR, FAR, eave + 900);
  for (const { dir: [dx, dy], s0, t } of planes) {
    const l = Math.hypot(1, t);
    // z <= eave + t (d - s0) + roof * l, on the plan of the top storey.
    s = T.own(s.trimByPlane([(t * dx) / l, (t * dy) / l, -1 / l], -(eave - t * (s0 + dx * ox + dy * oy)) / l - thickRoof - by));
  }
  return s;
}
/** What it sits over a sloped roof with: from the slopes up to a level top. Tiles that stand up are cut out of it. */
function saddle(T: Tools, p: TowerPlan, dress: TowerDress, others: readonly Manifold[]): Manifold {
  const { c, r, shape, k, z0 } = p, [ox, oy] = p.origin, at = () => r, low = p.eave;
  const body = T.union(dressed(T, c, shape, at, [low, z0], r * 0.4, { kind: dress.walls, wear: dress.wear, settings: dress.texture }), painted(T.own, hoop(T, c, shape, at, z0 - 2 * k, 2 * k, 0.8 * k), 'trim'));
  return largest(T, T.minus(body, T.own(underRoof(T, p.planes, p.eave, p.roofThick, p.topAt).translate([-ox, -oy, 0])), // The tiles as they lie and a little higher: the undersides of their edges too.
    ...others.flatMap((o) => [0, 0.05].map((up) => T.own(o.translate([-ox, -oy, up]))))));
}

/** Cut against a wall, it ends where it is still thick enough to print. */
function blunt(T: Tools, s: Manifold, cut: boolean, below = false): Manifold {
  if (!cut) return s;
  const { min, max } = s.boundingBox(), way = below ? 1 : -1;
  for (let j = 0; j < 80; j++) {
    const z = (below ? min : max)[2] + way * (0.05 + j * 0.25), flat = T.own(s.slice(z));
    if (!T.own(flat.offset(-0.45, 'Miter', 2)).isEmpty()) return j ? largest(T, T.own(s.trimByPlane([0, 0, way], way * z))) : s;
  }
  return s;
}

/** The parts of a tower, in its own frame; `others`: what of the building may stand up under it. */
export function towerItems(p: TowerPlan, dress: TowerDress, others: readonly Manifold[] = []): PlainPart[] {
  const { c, r, shape, e, k } = p, list: PlainPart[] = [], n = p.sections.length, side = (z: number): Vec3 => (p.region === 'corner' ? [-14, -14, z] : p.region === 'wall' ? [0, -20, z] : [0, 0, 20 + z]);
  if (p.foot) list.push({ id: 'foot', name: 'Foot', role: 'wall', pose: 'down', apart: side(-6), make: (T) => blunt(T, largest(T, open(T, p, beside(T, p, turned(T, c, shape, footLine(p))))), true, true) });
  if (p.onRoof && !p.flat) list.push({ id: 'foot', name: 'Foot', role: 'wall', pose: 'down', apart: side(0), make: (T) => saddle(T, p, dress, others) });
  p.sections.forEach((_, i) => list.push({ id: 'walls' + (n > 1 ? '-' + (i + 1) : ''), name: 'Walls' + (n > 1 ? ', section ' + (i + 1) + ' of ' + n : ''), role: 'wall', pose: 'up', apart: side(12 * (i + 1)), make: (T) => section(T, p, i, dress) }));
  if (p.bell) list.push({ id: 'belfry', name: 'Belfry', role: 'wall', pose: 'up', apart: side(12 * (n + 1)), make: (T) => clean(T, openTop(T, p, belfryPart(T, c, shape, r, p.zt, p.bell, e.windows === 'pointed' || e.windows === 'slit'))) });
  if (p.bell && e.belfry === 'bell') list.push({ id: 'bell', name: 'Bell', role: 'frame', pose: 'down', apart: side(12 * (n + 1) + 18), make: (T) => bellPart(T, c, r, p.zt + belfrySizes().slab + 0.05, p.bell - belfrySizes().slab) });
  list.push({ id: 'roof', name: e.roof === 'flat' ? 'Battlements' : 'Roof', role: e.roof === 'flat' ? 'wall' : 'roof', pose: 'up', apart: side(12 * (n + 3) + (p.bell ? 26 : 0)), make: (T) => blunt(T, clean(T, openTop(T, p, beside(T, p, roofPart(T, c, shape, r, p.z1, p.roofed)))), p.region !== 'none' && !p.whole) });
  if (e.roof !== 'flat' && p.roofed.finial === 'vane') list.push({ id: 'vane', name: 'Weather vane', role: 'frame', pose: [0, -1, 0], apart: side(12 * (n + 4) + (p.bell ? 26 : 0) + 10 * k), make: (T) => vane(T, c, p.z1 + e.roofHeight) });
  p.clocks.forEach((q, i) => list.push(clockItem(i, p.clocks.length, q.angle, (T) => clockFace(T, c, q.angle, q.z, q.a, q.out + 0.05, { hour: Number(e.hour), minute: Number(e.minute), marks: e.marks }))));
  return list;
}
/** A part of a tower from its own frame to its place on the building. */
export const placeTower = (T: Tools, p: TowerPlan, s: Manifold) => T.own(T.own(s.rotate([0, 0, p.turn])).translate([p.origin[0], p.origin[1], 0]));
/** What it takes on the plan of the building, up to `reach` from its middle. */
export function towerBox(p: TowerPlan, reach = p.r + 1.2 * p.k): [number, number, number, number] { const [x, y] = p.plan(p.c); return [x - reach, y - reach, x + reach, y + reach]; }

/** A part of the building as it is made, before the towers stand in it. */
interface Cuttable { id: string; name: string; role: string; solid: Manifold }
const CUT = /^(base|front|back|left|right|roof|floor|gutter)/;
/**
 * Cuts the building clear of its towers: what stands out from the walls and the
 * roof's overhang where a tower stands, and all of the roof from the eaves up.
 */
export function cutForTowers(T: Tools, plans: readonly TowerPlan[], parts: Cuttable[]) {
  for (const p of plans) {
    if (p.region === 'none') continue;
    const { c, r, shape, eave } = p, by = 0.25, prism = (z0: number, z1: number) => turned(T, c, shape, [[0, z0], [r + by, z0], [r + by, z1], [0, z1]]), above = p.whole ? prism(eave, FAR) : null;
    // Its foot, and its roof where that is under the eaves, are other shapes than its walls.
    const shape0 = p.foot ? T.union(prism(p.z0 - 0.3, p.whole ? eave + 1 : p.zt), turned(T, c, shape, footLine(p, by))) : prism(-9, p.whole ? eave + 1 : p.zt), wide = r + by + (p.bands.some((z) => Math.abs(z - eave) < 0.01) ? p.line.out : 0);
    // Beside the band at the eaves the overhang is cut a little wider.
    const outside = T.minus(p.whole ? T.union(shape0, turned(T, c, shape, [[0, p.lowest - 1], [wide, p.lowest - 1], [wide, p.high + 60 * p.k], [0, p.high + 60 * p.k]])) : shape0, building(T, p, 0.05, -99, FAR));
    const cut = placeTower(T, p, above ? T.union(outside, above) : outside), column = placeTower(T, p, prism(eave - 40 * p.k, FAR)), box = cut.boundingBox();
    for (const q of parts) {
      if (!CUT.test(q.id)) continue;
      const lip = p.whole && /^roof.*frame/.test(q.id), b = q.solid.boundingBox();
      if ([0, 1, 2].some((a) => b.min[a] >= box.max[a] || b.max[a] <= box.min[a])) continue;
      const left = T.minus(q.solid, lip ? column : cut), whole = q.solid.volume();
      if (whole - left.volume() < 1e-4) continue;
      const bodies = left.decompose().map(T.own).sort((m, n) => n.volume() - m.volume());
      // The frame under a roof only locates it: a piece of it cut loose is left out, as is the tongue of a joint beside a tower.
      if (!bodies.length || (!lip && bodies.slice(1).some((m) => m.volume() > Math.max(2, 0.012 * whole)))) throw Error(p.name + ' would cut the ' + q.name.toLowerCase() + ' in two: make it narrower, or move it.');
      q.solid = bodies[0];
    }
  }
}
