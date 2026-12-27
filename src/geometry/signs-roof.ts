// A large sign on a flat roof, an extra (extras.ts): a lattice frame that stands
// on the roof with a brace before and behind each upright, and a board on either
// side of it, so that it reads from both. The frame, its braces and the boards all
// print flat; the frame and the braces are glued to the roof.
import { num, pick, words, type Field } from './extra-fields.ts';
import { barRing } from './lattice.ts';
import { X, Y, Z, rect, thick } from './plain-shapes.ts';
import type { PlainPart } from './plain-kind.ts';
import { SIGN_SHAPES, boardPick, checkPictured, checkSign, letterPick, rimPicks, signDeep, signSolid, type SignLook } from './signs-face.ts';
import { section, sheet, steelSheet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { OUT, mm, type Tools, type WallPlace } from './wall-room.ts';
import type { Manifold, Vec2, Vec3 } from '../types.ts';

export const FRAME_PAINTS: [string, string][] = [['iron', 'Dark grey'], ['steel', 'Bare metal'], ['white', 'White'], ['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['yellow', 'Yellow'], ['timber', 'Timber']];
export const FRAME_SIGN_FIELDS: readonly Field[] = [
  num('x', 'Its middle from the left', 60, 0, 1500), num('y', 'Its middle from the front', 40, 0, 1500), pick('faces', 'Faces', 'front', ['front', 'The front and the back'], ['side', 'The two sides']),
  num('width', 'Width of the board', 100, 30, 180), num('height', 'Height of the board', 36, 12, 120), num('clear', 'Board above the roof', 16, 4, 80), pick('shape', 'Shape', 'rect', ...SIGN_SHAPES), words('text', 'Words', 'GRAND PRIX'),
  pick('behind', 'The other side', 'same', ['same', 'The same'], ['other', 'Other words'], ['none', 'No board']), words('back', 'Words on the other side', 'WELCOME'), { key: 'picture', label: 'Your picture', of: '', picture: true },
  boardPick('white'), letterPick(), ...rimPicks(), pick('paint', 'Its frame', 'iron', ...FRAME_PAINTS),
];
export interface FrameSignSettings extends SignLook { x: number; y: number; faces: string; width: number; height: number; clear: number; text: string; behind: string; back: string; picture: string; paint: string }
export const idleFrameSign = (e: { [key: string]: unknown }) => [...(e.behind === 'other' ? [] : ['back']), ...(e.rim === 'none' ? ['rimColour'] : [])];

export function frameSignPlan(e: FrameSignSettings, P: WallPlace, name = 'Roof sign on a frame') {
  const k = detailScale(), top = P.levels.at(-1)!, W = e.width, H = e.height, C = e.clear, side = e.faces === 'side', tf = thick(2.6, 1.8), ts = thick(2.4, 1.8), m = thick(3, 2), edge = thick(1, 0.8), deep = signDeep(), bar = thick(1.8, 1.2);
  if (!P.flat || P.open) throw Error(name + ' stands on a flat roof: choose one, or take it off.');
  const texts = e.behind === 'none' ? [e.text] : [e.text, e.behind === 'other' ? e.back : e.text];
  texts.forEach((t, i) => { const of = name + (i ? ', the other side,' : ''); if (e.picture) checkPictured(e, W, H, t, e.picture, of); else checkSign(e, W, H, t, of); });
  // The frame goes up to the middle of the board, and is narrower than that there.
  const half = W * (e.shape === 'diamond' || e.shape === 'oval' ? 0.3 : 0.4), zt = C + H * 0.55, n = Math.max(2, Math.min(5, Math.round((2 * half) / (46 * k)) + 1)), at = Array.from({ length: n }, (_, i) => -half + m / 2 + (i * (2 * half - m)) / (n - 1));
  if (zt > 190) throw Error(name + ' has a frame too high to print in one piece: a lower board, or one nearer the roof.');
  // Braces low enough to stand under the boards.
  const rise = C - 0.6 * k, long = Math.max(rise * 0.9, Math.min(H * 0.24, 16 * k), 5), hy = tf / 2 + 0.1 + Math.max(long, deep + 0.2), hx = Math.max(W / 2, half + ts), [ax, ay] = side ? [hy, hx] : [hx, hy], edgeOff = (P.rail ? 6 : 1) * k;
  if (rise < m + 0.8) throw Error(name + ' has its board too near the roof for its braces: at least ' + mm(Math.ceil((m + 0.8 + 0.6 * k) * 10) / 10) + ' mm above it.');
  for (const [v, room, h, from] of [[e.x, top.width, ax, 'left'], [e.y, top.depth, ay, 'front']] as const) if (v < h + edgeOff - 0.01 || v > room - h - edgeOff + 0.01) throw Error(name + ' stands over the edge of the roof: ' + (2 * (h + edgeOff) > room ? 'make it smaller, or turn it.' : 'its middle at ' + mm(Math.ceil((h + edgeOff) * 10) / 10) + ' to ' + mm(Math.floor((room - h - edgeOff) * 10) / 10) + ' mm from the ' + from + '.'));
  const angle = side ? 90 : 0, put = (T: Tools, s: Manifold) => T.own((angle ? T.own(s.rotate([0, 0, angle])) : s).translate([top.ox + e.x, top.oy + e.y, top.eave + P.roof + 0.05])), way = ([x, y, z]: Vec3): Vec3 => (side ? [y === 0 ? 0 : -y, x, z] : [x, y, z]), paint = e.paint as Paint;
  const items = (): PlainPart[] => {
    const list: PlainPart[] = [{
      id: 'frame', name: 'frame', role: 'frame', pose: way(OUT), apart: [0, 0, 26],
      make: (T) => {
        const s = sheet(), zc = Math.max(m * 1.5, C - m * 0.2);
        for (const z of [m / 2, zc, zt - m / 2]) section(s, [-half, z], [half, z], m, edge);
        for (const u of at) section(s, [u, 0], [u, zt], m, edge);
        for (let i = 1; i < n; i++) {
          const a = at[i - 1], b = at[i], cell = (z0: number, z1: number) => { const c = Math.max(1, Math.round((b - a) / Math.max(5 * k, (z1 - z0) * 1.1))); for (let j = 0; j < c; j++) { const u0 = a + (j * (b - a)) / c, u1 = a + ((j + 1) * (b - a)) / c, up: [Vec2, Vec2] = j % 2 ? [[u0, z1], [u1, z0]] : [[u0, z0], [u1, z1]]; s.bars.push(barRing(up[0], up[1], bar)); } };
          if (zc - m / 2 - m > 4 * k) cell(m / 2, zc);
          cell(zc, zt - m / 2);
        }
        return put(T, steelSheet(T, s, tf, X, Z, [0, tf / 2, 0], OUT, { within: [-half, 0, half, zt], paint }));
      },
    }];
    at.forEach((u, i) => [-1, 1].forEach((d) => list.push({
      id: 'brace-' + (i + 1) + (d < 0 ? 'a' : 'b'), name: 'brace ' + (2 * i + (d < 0 ? 1 : 2)), role: 'frame', pose: way([1, 0, 0]), apart: way([0, d * 16, 14]),
      make: (T) => {
        const s = sheet(), y0 = tf / 2 + 0.1, w = Math.min(m, rise * 0.4), across = (v: number) => y0 + v;
        s.full.push(rect(across(0), 0, across(w), rise), rect(across(0), 0, across(long), w), barRing([across(w * 0.5), rise - w * 0.5], [across(long - w * 0.5), w * 0.5], w));
        const out: Vec3 = [0, d, 0];
        return put(T, steelSheet(T, s, ts, out, Z, [u - ts / 2, 0, 0], X, { within: [across(0), 0, across(long), rise], paint }));
      },
    })));
    texts.forEach((text, i) => list.push({
      id: 'sign-' + (i + 1), name: i ? 'board on the other side' : 'board', role: 'wall', pose: way(i ? Y : OUT), apart: way([0, i ? 26 : -26, 30]),
      make: (T) => { const s = signSolid(T, e, { x: 0, z: C + H / 2, w: W, h: H, y: -tf / 2 - 0.1, text, picture: e.picture }, name); return put(T, i ? T.own(s.rotate([0, 0, 180])) : s); },
    }));
    return list;
  };
  return { ax, ay, items };
}
