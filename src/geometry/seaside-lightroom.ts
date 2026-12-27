// The room at the top of a lighthouse: a floor with a railing round it, a cage
// of glazing bars with the lamp inside, and a dome, a bell or a pointed roof.
// The lighthouse has one (seaside-lighthouse.ts), and as an add-on (extras.ts)
// it goes on the flat roof of any building. All of it prints standing.
import { num, pick, railingChoices, type Field } from './extra-fields.ts';
import { dyed, cloth } from './paddock-awning.ts';
import type { PlainPart } from './plain-kind.ts';
import { thick } from './plain-shapes.ts';
import { coat, type Paint } from './steelwork.ts';
import { LEAN, clean, ridge, roundRailing, turned, wallOf } from './tall-shapes.ts';
import { onSide, roofHigh, roofOver, roofPart, type TowerRoof } from './tower-parts.ts';
import { detailScale } from './thickness.ts';
import { mm, type WallPlace } from './wall-room.ts';
import type { Manifold, Ring, Vec2 } from '../types.ts';

export const LIGHT_ROOFS: [string, string][] = [['dome', 'Dome'], ['bell', 'Bell-shaped'], ['cone', 'Pointed']];
export const LIGHT_PANES: [string, string][] = [['diamonds', 'In diamonds'], ['upright', 'Upright panes']];
export const LIGHT_TIPS: [string, string][] = [['ball', 'A ball'], ['spike', 'A spike'], ['none', 'Nothing']];
export const LIGHT_PAINTS: [string, string][] = [['white', 'White'], ['iron', 'Dark grey'], ['green', 'Green'], ['steel', 'Bare metal']];
/** Railings that can go round: boards and rings are drawn flat only. */
export const ROUND_STYLES = railingChoices.filter(([id]) => ['bars', 'glass', 'wires', 'iron', 'mesh', 'lattice', 'solid'].includes(id));

export interface LightRoom { /** Half its width, over the glass. */ r: number; /** The glass, high. */ glass: number; panes: string; roof: string; tip: string; paint: string; /** How far the floor goes out round it: 0 for none. */ walk: number; rail: string; railHigh: number; /** The widest its foot may be; its floor spreads from there. */ foot?: number }
const sizes = (l: LightRoom) => { const k = detailScale(), foot = Math.min(l.foot ?? Infinity, l.r + l.walk), R = l.r + l.walk, flare = Math.max(0, (R - foot) / LEAN), floor = l.walk ? flare + 1.8 * k + 0.4 : 0, low = Math.max(2.6, 5 * k), t: TowerRoof = { roof: l.roof, high: Math.max(6, l.r * (l.roof === 'dome' ? 0.86 : l.roof === 'bell' ? 1.15 : 1.05)), cover: 'seams', finial: l.tip }; return { k, foot, R, flare, floor, low, head: Math.max(1.8, 2.4 * k), t }; };
/** How high it is in all, and how far its roof or its floor reaches from the middle. */
export const lightHigh = (l: LightRoom) => { const s = sizes(l); return s.floor + s.low + l.glass + s.head + roofHigh(s.t) + 0.2; };
export const lightReach = (l: LightRoom) => { const s = sizes(l); return Math.max(s.R, roofOver(s.t, l.r)) + Math.max(0.9, 1.15 * s.k); };
/** What cannot be, whatever it stands on: a name for it, and what to change. */
export function checkLight(l: LightRoom, name: string) {
  const k = detailScale();
  if (l.r - wallOf(l.r) < 3 * k + 1) throw Error(name + ' is too narrow for its lamp: at least ' + mm(Math.ceil(2 * (4.2 * k + 2.8))) + ' mm wide.');
  if (l.walk && l.railHigh > sizes(l).low + l.glass - 0.5) throw Error(name + ' has a railing as high as its glass: make the railing at most ' + mm(Math.floor((sizes(l).low + l.glass - 0.5) * 10) / 10) + ' mm high.');
  if (l.walk && l.walk < 5 * k) throw Error(name + ' has no room to walk round it: let its floor go out at least ' + mm(Math.ceil(5 * k * 10) / 10) + ' mm, or none (0).');
}

/** A profile that never comes out faster than it rises. */
export const leaning = (line: Vec2[]): Vec2[] => { const out: Vec2[] = []; line.forEach(([r, z], i) => { const p = out[i - 1]; out.push(!p || i < 2 ? [r, z] : [r > p[0] ? Math.min(r, p[0] + (z - p[1]) * LEAN) : r, z]); }); return out; };

/** Its parts round `c`, standing on `z`. */
export function lightParts(c: Vec2, z: number, l: LightRoom): PlainPart[] {
  const s = sizes(l), { k, R, floor } = s, wall = wallOf(l.r), z0 = z + floor + 0.1, g0 = z0 + s.low, g1 = g0 + l.glass, zt = g1 + s.head, paint = l.paint as Paint, list: PlainPart[] = [];
  if (l.walk) {
    const inset = 1.1 * k, tr = thick(1.9, 1.4);
    list.push({
      id: 'walk', name: 'Floor round the lamp', role: 'floor', pose: 'up', apart: [0, 0, 14],
      make: (T) => {
        const top = z + floor, e = 0.5 * k, solid = coat(T.own, turned(T, c, 'round', [[0, z], [s.foot, z], [R, z + s.flare], [R, top - e], [R - e, top], [0, top]]), paint), ring = turned(T, c, 'round', [[0, top - 0.4], [R - inset + 0.3, top - 0.4], [R - inset + 0.3, top + 9], [0, top + 9]]), inner = turned(T, c, 'round', [[0, top - 1], [R - inset - tr - 0.3, top - 1], [R - inset - tr - 0.3, top + 10], [0, top + 10]]);
        // A groove that the railing stands in.
        return T.minus(solid, T.minus(ring, inner));
      },
    }, { id: 'rail', name: 'Railing round the lamp', role: 'frame', pose: 'up', apart: [0, 0, 24], make: (T) => roundRailing(T, c, R - inset, z + floor - 0.35, l.railHigh, [], l.rail, paint) });
  }
  list.push({
    id: 'glass', name: 'Glass round the lamp', role: 'frame', pose: 'up', apart: [0, 0, 40],
    make: (T) => {
      const bar = Math.max(1.1, 1.3 * k), outer = turned(T, c, 'round', [[0, z0], [l.r + 0.8 * k, z0], [l.r + 0.8 * k, z0 + 1.6 * k], [l.r, z0 + 2.4 * k], [l.r, zt], [0, zt]]), bore = turned(T, c, 'round', [[0, z0 - 1], [l.r - wall, z0 - 1], [l.r - wall, zt + 9], [0, zt + 9]]), cuts: Manifold[] = [];
      const through = (angle: number, ring: Ring) => cuts.push(onSide(T, c, angle, ring, (l.r - wall) * 0.6, l.r + 2, false));
      if (l.panes === 'diamonds') {
        // Every side of a diamond stands steeper than 45 degrees: nothing hangs in the air.
        const n = Math.max(6, Math.ceil((2 * Math.PI * l.r) / Math.max(4.6, Math.min(8 * k + 0.4, l.glass / 1.25)))), w = (2 * Math.PI * (l.r - wall)) / n, rows = Math.max(1, Math.floor(l.glass / (w * 1.25))), h = l.glass / rows, b = bar * 0.62;
        for (let j = 0; j <= 2 * rows; j++) for (let i = 0; i < n; i++) { const v = g0 + (j * h) / 2, a = ((i + (j % 2) / 2) * 360) / n, du = w / 2 - b * 1.05, dv = h / 2 - b * 1.05, ring: Ring = j === 0 ? [[-du, v + b * 0.5], [du, v + b * 0.5], [0, v + dv]] : j === 2 * rows ? [[0, v - dv], [du * 0.9, v - 0.6 * b], [-du * 0.9, v - 0.6 * b]] : [[0, v - dv], [du, v], [0, v + dv], [-du, v]]; if (j < 2 * rows) through(a, ring); }
      } else {
        const n = Math.max(6, Math.round((2 * Math.PI * l.r) / Math.max(5.5, 8.5 * k))), w = (2 * Math.PI * (l.r - wall)) / n - bar, m = l.glass > 1.9 * w ? 2 : 1, h = (l.glass - (m - 1) * bar) / m;
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const v0 = g0 + j * (h + bar), v1 = v0 + h; through((i * 360) / n, [[-w / 2, v0], [w / 2, v0], [w / 2, v1 - w * 0.55], [0, v1], [-w / 2, v1 - w * 0.55]]); }
      }
      const body = clean(T, T.minus(outer, bore, ...cuts));
      return coat(T.own, T.union(body, ridge(T, c, l.r, wall, zt)), paint);
    },
  }, {
    id: 'lamp', name: 'Lamp', role: 'frame', pose: 'up', apart: [0, 0, 30],
    make: (T) => {
      // A lens of rings on a foot, wider in the middle.
      const r = Math.min(l.r - wall - 0.8 * k - 0.3, l.r * 0.52), zb = z0 + 0.05, foot = s.low + l.glass * 0.1, top = Math.min(g1 + s.head - 0.5, g0 + l.glass * 0.92), n = 7, line: Vec2[] = [[0, zb], [r * 0.8, zb], [r * 0.8, zb + 1.2 * k], [r * 0.5, zb + 1.2 * k + r * 0.32], [r * 0.5, zb + foot - r * 0.3]], span = top - zb - foot;
      if (line[4][1] < line[3][1]) line.pop();
      const lens: Vec2[] = [[0, zb + foot - 0.3], [r * 0.4, zb + foot - 0.3]];
      for (let j = 0; j < n; j++) { const a = (j / n) * 2 - 1, b = ((j + 1) / n) * 2 - 1, at = (q: number) => r * (0.62 + 0.36 * Math.sqrt(Math.max(0, 1 - q * q))), v0 = zb + foot + (span * j) / n, v1 = zb + foot + (span * (j + 1)) / n, w = Math.max(at(a), at(b)), e = Math.min(0.5 * k, (v1 - v0) * 0.3); lens.push([w - e, v0], [w, v0 + e / LEAN], [w, v1 - e], [w - e, v1]); }
      lens.push([0, top]);
      const stand: Vec2[] = [...line, [r * 0.7, zb + foot + 0.2], [0, zb + foot + 0.2]];
      return T.union(cloth(T, turned(T, c, 'round', leaning(stand)), 'black'), dyed(T, turned(T, c, 'round', leaning(lens)), 'yellow'));
    },
  }, { id: 'roof', name: 'Roof over the lamp', role: 'roof', pose: 'up', apart: [0, 0, 62], make: (T) => roofPart(T, c, 'round', l.r, zt + 0.1, s.t) });
  return list;
}

export const LIGHT_ROOM_FIELDS: readonly Field[] = [
  num('x', 'Its middle from the left', 40, 0, 1500), num('y', 'Its middle from the front', 40, 0, 1500), num('width', 'Width of the glass', 44, 10, 150), num('height', 'Height of the glass', 28, 5, 90),
  pick('panes', 'Glass', 'diamonds', ...LIGHT_PANES), pick('roof', 'Its roof', 'dome', ...LIGHT_ROOFS), pick('tip', 'On top', 'ball', ...LIGHT_TIPS), num('walk', 'Floor round it, wide (0: none)', 12, 0, 60), pick('rail', 'Railing', 'bars', ...ROUND_STYLES), num('high', 'Height of the railing', 18, 4, 40), pick('paint', 'Paint', 'white', ...LIGHT_PAINTS),
];
export interface LightRoomSettings { x: number; y: number; width: number; height: number; panes: string; roof: string; tip: string; walk: number; rail: string; high: number; paint: string }
export const idleLightRoom = (e: { [key: string]: unknown }) => (e.walk ? [] : ['rail', 'high']);
const asLight = (e: LightRoomSettings): LightRoom => ({ r: e.width / 2, glass: e.height, panes: e.panes, roof: e.roof, tip: e.tip, paint: e.paint, walk: e.walk, rail: e.rail, railHigh: e.high });
/** Where it stands on a flat roof: half its width there. */
export function lightRoomPlan(e: LightRoomSettings, P: WallPlace, name = 'Lamp room') {
  const k = detailScale(), top = P.levels.at(-1)!, l = asLight(e), R = lightReach(l), m = (P.rail ? 6 : 1) * k;
  if (!P.flat || P.open) throw Error(name + ' stands on a flat roof: choose one, or take it off.');
  checkLight(l, name);
  if (2 * R > 186) throw Error(name + ' is too wide for the plate: at most ' + mm(Math.floor(186 - 2 * (R - l.r))) + ' mm of glass.');
  for (const [v, long, from] of [[e.x, top.width, 'left'], [e.y, top.depth, 'front']] as const) if (v < R + m - 0.01 || v > long - R - m + 0.01) throw Error(name + ' stands over the edge of the roof: ' + (2 * (R + m) > long ? 'make it smaller.' : 'its middle at ' + mm(Math.ceil((R + m) * 10) / 10) + ' to ' + mm(Math.floor((long - R - m) * 10) / 10) + ' mm from the ' + from + '.'));
  return { R, items: () => lightParts([top.ox + e.x, top.oy + e.y], top.eave + P.roof + 0.05, l) };
}
