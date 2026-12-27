// A slipway, an add-on (extras.ts): a slope from a door of a boathouse down to
// the table, of planks, stones or concrete, with rails for the boats and a
// kerb along each side if you like. It prints as it stands.
import { checkEnds } from './endurance-wall.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { cloth, dyed } from './paddock-awning.ts';
import { half, halves, thick } from './plain-shapes.ts';
import { chances } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, mm, wallRoom, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Ring, Vec3 } from '../types.ts';

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0], OUT: Vec3 = [0, -1, 0];
export const SLIPWAY_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 40, 0, 1500), num('width', 'Width', 52, 12, 185), num('reach', 'Length', 80, 15, 185),
  pick('made', 'Made of', 'planks', ['planks', 'Planks'], ['stones', 'Stones'], ['concrete', 'Concrete with ribs']), pick('rails', 'Rails', 'two', ['none', 'None'], ['two', 'Two'], ['keel', 'Two, and rollers between them']), num('gauge', 'Rails apart', 24, 5, 120), pick('kerb', 'Kerbs', 'both', ['none', 'None'], ['both', 'Along both sides']),
];
export interface SlipwaySettings { wall: Side; at: number; width: number; reach: number; made: string; rails: string; gauge: number; kerb: string }
export const idleSlipway = (e: { [key: string]: unknown }) => (e.rails === 'none' ? ['gauge'] : []);

export function slipwayPlan(e: SlipwaySettings, P: WallPlace, name = 'Slipway'): WallPlan {
  const k = detailScale(), h = e.width / 2, F = P.levels[0].floor, { span } = wallRoom(P, e.wall, F + 1, name), y0 = P.out(e.wall, false) + GAP, y1 = y0 + e.reach, toe = Math.max(0.8, 0.8 * k), top = F - 0.2, kerb = e.kerb === 'both' ? thick(2.4, 1.5) : 0, bar = Math.max(1.1, 1.3 * k), up = Math.max(0.7, 1 * k);
  checkEnds(name, e.at, h, [span[0] - 3 * k, span[1] + 3 * k], e.width);
  if (e.width > 188) throw Error(name + ' is too wide for the plate: at most 188 mm.');
  if (top < toe + 1) throw Error(name + ' has nothing to come down from: the floor of the building lies on the table. Make its base higher.');
  if (top > e.reach * 0.7) throw Error(name + ' is too steep: let it be at least ' + mm(Math.ceil(top / 0.7)) + ' mm long.');
  if (e.rails !== 'none' && e.gauge + 2 * bar + 1 > e.width - 2 * kerb) throw Error(name + ' has no room for its rails: at most ' + mm(Math.max(0, Math.floor(e.width - 2 * kerb - 2 * bar - 1))) + ' mm apart, or make it wider.');
  const fall = (top - toe) / e.reach, z = (y: number) => top - (y - y0) * fall;
  // Longer than the plate, it is cut across.
  const cuts = halves(y0, y1);
  return {
    items: cuts.map(([from, to], c): WallItem => ({
      key: 'slope' + half(cuts, c).id, name: cuts.length > 1 ? ', length' + half(cuts, c).name : '', role: 'base', up: Z, apart: [0, -20 - c * 10, -6],
      make: (T) => {
        const side = (up: number, u0: number, u1: number, from = y0, to = y1) => T.sweep([[from, 0], [to, 0], [to, z(to) + up], [from, z(from) + up]], OUT, Z, O, X, u0, u1), bits: Manifold[] = [], d = 0.4, w = 0.5, colour = e.made === 'planks' ? 'wood' : e.made === 'stones' ? 'stone' : 'concrete';
        // Its top, with the joints between planks across it or ribs that give a grip.
        const step = Math.max(2.4, (e.made === 'concrete' ? 3.2 : 4.4) * k), n = Math.max(2, Math.round(e.reach / step)), line: Ring = [[y0, 0], [y1, 0], [y1, z(y1)]];
        for (let j = n - 1; j > 0; j--) { const y = y0 + (j * e.reach) / n, g = Math.min(d, z(y) * 0.5); line.push([y + w / 2, z(y + w / 2)], [y + w / 2, z(y) - g], [y - w / 2, z(y) - g], [y - w / 2, z(y - w / 2)]); }
        line.push([y0, z(y0)]);
        let body = T.sweep(line, OUT, Z, O, X, -h, h);
        if (e.made === 'stones') { const rnd = chances(11), cuts: Manifold[] = []; for (let j = 0; j < n; j++) { const a = y0 + (j * e.reach) / n, b = a + e.reach / n, m = Math.max(1, Math.round(e.width / (7 * k))), deep = Math.min(d, z(b) * 0.5); for (let i = 1; i < m; i++) { const u = -h + ((i + (j % 2 ? 0.25 : -0.25) + (rnd() - 0.5) * 0.2) * e.width) / m; if (u > -h + 1 && u < h - 1) cuts.push(T.sweep([[a, z(a) - deep], [b, z(b) - deep], [b, z(b) + 3], [a, z(a) + 3]], OUT, Z, O, X, u - w / 2, u + w / 2)); } } if (cuts.length) body = T.minus(body, ...cuts); }
        bits.push(cloth(T, body, colour));
        if (kerb) for (const q of [-1, 1]) bits.push(cloth(T, side(1.5 * k, q < 0 ? -h : h - kerb, q < 0 ? -h + kerb : h), colour));
        if (e.rails !== 'none') for (const q of [-1, 1]) bits.push(dyed(T, side(up, (q * e.gauge) / 2 - bar / 2, (q * e.gauge) / 2 + bar / 2), 'galvanised'));
        if (e.rails === 'keel') { const r = Math.max(1, 1.2 * k), m = Math.max(2, Math.round(e.reach / (13 * k))), half = Math.max(1, Math.min(4 * k, e.gauge / 2 - bar)); for (let j = 0; j < m; j++) { const y = y0 + ((j + 0.5) * e.reach) / m, v = z(y); bits.push(dyed(T, T.sweep([[y - r * 1.6, v - 0.6], [y + r * 1.6, v - 0.6 - fall * r], [y + r * 0.6, v + r], [y - r * 0.6, v + r]], OUT, Z, O, X, -half, half), 'rubber')); } }
        const all = T.union(...bits);
        return cuts.length > 1 ? T.own(all.intersect(T.box(-h - 1, -to + (c < cuts.length - 1 ? 0.05 : -1), -1, h + 1, -from - (c ? 0.05 : -1), 1e3))) : all;
      },
    })),
    from: e.at - h - 0.2, to: e.at + h + 0.2, deep: y1 + 0.1, mirrored: false, at: e.at, high: [0, F + 1.6 * k],
  };
}
