// Racks of tyres as one fixed shape: tyres seen by their tread or from the side,
// on the bars of a frame, tier over tier, drawn against a plane at their back so
// that a rack prints lying on it. For the paddock tents (paddock-tent.ts), and
// as an extra against a wall of a box building (extras.ts).
import { ACCENT_MARK, tagged } from './building-texture.ts';
import { checkEnds } from './endurance-wall.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { rect, thick } from './plain-shapes.ts';
import { coat, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type Tools, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Vec3 } from '../types.ts';

const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0];
/** A rack: its width, tiers, the tyres' size across and wide, how they lie, and its paint. */
export interface Rack { width: number; tiers: number; tyre: number; wide: number; shown: string; paint: string }
export const TYRES_SHOWN: readonly (readonly [string, string])[] = [['tread', 'Upright, their tread to the front'], ['side', 'Side on, wheels in them']];
const frameOf = () => ({ post: thick(1.8, 1.3), bar: thick(1.5, 1.1), foot: 2.6 * detailScale() });
/** From tier to tier, how high it is and how far it stands out. */
export function rackSize(r: Rack) {
  const k = detailScale(), { bar, foot } = frameOf(), step = r.tyre + bar + 1.6 * k;
  return { step, high: foot + r.tiers * step + 0.6 * k, deep: r.shown === 'side' ? Math.min(r.wide, r.tyre * 0.5) + 0.8 : r.tyre / 2 + 0.3 };
}
/** How many tyres lie side by side. */
export const rackCount = (r: Rack) => Math.floor((r.width - 2 * frameOf().post - 0.6 * detailScale() + 1e-6) / ((r.shown === 'side' ? r.tyre : r.wide) + 0.8 * detailScale()));
export function checkRack(r: Rack, name: string) {
  const k = detailScale();
  if (rackCount(r) < 1) throw Error(name + ' is too narrow for a tyre: at least ' + mm(Math.ceil((r.shown === 'side' ? r.tyre : r.wide) + 2 * frameOf().post + 1.6 * k)) + ' mm wide.');
  if (r.tyre < 6 || r.wide < 2.4) throw Error(name + ' has tyres too small to print at this scale: make them larger.');
}
/** The rack with its back at y = 0, out to y < 0, x from its middle, standing on z = 0. */
export function tyreRack(T: Tools, r: Rack): Manifold {
  const k = detailScale(), { own } = T, { post, bar, foot } = frameOf(), { step, high, deep } = rackSize(r), n = rackCount(r), h = r.width / 2, R = r.tyre / 2, side = r.shown === 'side', each = side ? r.tyre : r.wide, room = r.width - 2 * post, gap = (room - n * each) / (n + 1), out = Math.max(1.4, deep * (side ? 0.55 : 0.62));
  const frame: Manifold[] = [], rubber: Manifold[] = [], rims: Manifold[] = [], back = thick(1.1, 0.9);
  for (const d of [-1, 1]) frame.push(T.box(d < 0 ? -h : h - post, -out, 0, d < 0 ? -h + post : h, 0, high), T.box(d < 0 ? -h : h - post - 0.8 * k, -out - 0.6 * k, 0, d < 0 ? -h + post + 0.8 * k : h, 0, 1.2 * k));
  const long = (a: number, b: number, z0: number, z1: number, y: number) => T.box(a, -y, z0, b, 0, z1);
  for (let i = 0; i < r.tiers; i++) {
    const z = foot + i * step, zc = z + bar + R;
    // The bar they lie on, and one behind the tyres that holds the whole together.
    frame.push(long(-h + 0.1, h - 0.1, z, z + bar, out), long(-h + 0.1, h - 0.1, zc - bar * 0.7, zc + bar * 0.7, back));
    for (let j = 0; j < n; j++) {
      const u0 = -h + post + gap + j * (each + gap), mid = u0 + each / 2;
      if (side) {
        const disc = (q: number, y0: number, y1: number, m = 40) => T.sweep(own(own(T.wasm.CrossSection.circle(q, m)).translate([mid, zc])), X, Z, O, OUT, y0, y1), d = deep - 0.8;
        // Its wall a step lower at the shoulder, a ring raised on it, the wheel sunk in the middle.
        let tyre = T.union(disc(R, 0, d * 0.82), disc(R - 0.6 * k, 0, d), T.minus(disc(R * 0.86, 0, d + 0.3), disc(R * 0.78, -1, d + 1)));
        tyre = T.minus(tyre, disc(R * 0.6, d - Math.min(1.2 * k, d * 0.4), d + 2));
        rubber.push(tyre);
        const low = d - Math.min(1.2 * k, d * 0.4), spokes = Array.from({ length: 5 }, (_, q) => own(own(T.poly(rect(-0.09 * r.tyre, 0, 0.09 * r.tyre, R * 0.56)).rotate((q * 360) / 5)).translate([mid, zc])));
        rims.push(T.minus(disc(R * 0.6, low - 0.1, low + 0.75 * k + 0.2), disc(R * 0.5, low - 1, low + 9)), T.sweep(own(T.wasm.CrossSection.union([...spokes, own(own(T.wasm.CrossSection.circle(R * 0.2, 20)).translate([mid, zc]))])), X, Z, O, OUT, low - 0.1, low + 0.5 * k + 0.2));
      } else {
        // Half a tyre: round to the front, its back flat on the plate; two grooves round its tread.
        const half = (q: number, a: number, b: number) => own(T.sweep(own(own(T.wasm.CrossSection.circle(q, 40)).translate([0, zc])), Y, Z, O, X, a, b).trimByPlane([0, -1, 0], 0)), c = Math.min(0.7 * k, r.wide * 0.18);
        const tyre = T.union(half(R - c, u0, u0 + r.wide), half(R, u0 + c, u0 + r.wide - c)), g = Math.max(0.35, 0.4 * k);
        rubber.push(r.wide > 4 ? T.minus(tyre, ...[1 / 3, 2 / 3].map((q) => T.minus(half(R + 1, u0 + r.wide * q - g / 2, u0 + r.wide * q + g / 2), half(R - 0.35, u0, u0 + r.wide)))) : tyre);
      }
    }
  }
  frame.push(long(-h + 0.1, h - 0.1, high - bar, high, out * 0.8));
  const metal = r.paint in PAINTED ? tagged(own, T.union(...frame), PAINTED[r.paint], 0, 'prop') : coat(own, T.union(...frame), r.paint as Paint);
  return T.union(metal, tagged(own, T.union(...rubber), 'rubber', ACCENT_MARK, r.paint in PAINTED ? 'prop' : 'frame'), ...rims.map((s) => tagged(own, s, r.paint in PAINTED ? 'aluminium' : 'white', ACCENT_MARK, r.paint in PAINTED ? 'prop' : 'frame')));
}
const PAINTED: Readonly<Record<string, string>> = { red: 'red', blue: 'blue' };
export const RACK_PAINTS: readonly (readonly [string, string])[] = [['steel', 'Bare metal'], ['iron', 'Dark grey'], ['white', 'White'], ['yellow', 'Yellow'], ['red', 'Red'], ['blue', 'Blue']];

export const RACK_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 40, 0, 1500), num('width', 'Width', 48, 12, 138), pick('tiers', 'Tyres over each other', '2', ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']),
  pick('shown', 'The tyres stand', 'tread', ...TYRES_SHOWN.map(([a, b]): [string, string] => [a, b])), num('tyre', 'A tyre is across', 19, 10, 40), num('wide', 'A tyre is wide', 8, 4, 20), pick('paint', 'Its frame', 'red', ...RACK_PAINTS.map(([a, b]): [string, string] => [a, b])),
];
export interface RackSettings { wall: Side; at: number; width: number; tiers: string; shown: string; tyre: number; wide: number; paint: string }
export function rackPlan(e: RackSettings, P: WallPlace, name = 'Tyre rack'): WallPlan {
  const r: Rack = { ...e, tiers: Number(e.tiers) }, h = e.width / 2;
  checkRack(r, name);
  const { high, deep } = rackSize(r), back = P.out(e.wall, false) + GAP, { span, holes } = wallRoom(P, e.wall, high, name);
  if (high > 185) throw Error(name + ' is too high to print in one piece: ' + mm(high) + ' mm. Take fewer tyres over each other.');
  checkEnds(name, e.at, h, span, e.width);
  const box: OnWall = [e.at - h, 0, e.at + h, high];
  if (holes.some((q) => meets(q, box))) throw Error(name + ' would stand in front of a window or a door: move one of them, or take fewer tyres over each other.');
  if (!P.open) { const most = Math.min(...[-1, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * h), back + deep))); if (high > most - 0.3) throw Error(name + ' stands higher than the eaves: take fewer tyres over each other.'); }
  // Clear of what stands out on the wall behind it: a sill or a sign reaches out less than the base does.
  for (const j of P.juts(e.wall)) if (meets(j.box, box) && j.out > back - 0.05) throw Error(name + ' runs into ' + j.name + ': move one of them, or take that off.');
  return {
    items: [{ key: 'rack', name: '', role: 'frame', up: OUT, apart: [0, -20, 0], make: (T) => T.own(tyreRack(T, r).translate([0, -back, 0])) }],
    from: e.at - h - 0.3, to: e.at + h + 0.3, deep: back + deep + 0.8 * detailScale() + 0.3, mirrored: false, at: e.at, high: [0, high],
  };
}
