// A glass front on a wall of a box building, an add-on (extras.ts): the grid of
// panes of the glass towers (nightcity-glass.ts) over a part of a wall or all of
// it, past the storeys, with fins if you like. Larger than the plate it comes in
// panels side by side and over each other, each with its own rim.
import { checkEnds, checkJuts } from './endurance-wall.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { BANDS, FINS, FIN_SHAPES, FRAMES, GRIDS, LIT, checkGlass, glassFront, glassSizes, type GlassLook } from './nightcity-glass.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, meets, mm, wallRoom, type OnWall, type Side, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Vec3 } from '../types.ts';

const list = (l: readonly (readonly [string, string])[]) => l.map(([a, b]): [string, string] => [a, b]);
export const FRONT_FIELDS: readonly Field[] = [
  onWallPick('front'), num('at', 'Middle from the left end', 60, 0, 1500), num('width', 'Width', 90, 12, 1400), num('foot', 'Begins above the floor', 6, 0, 300), num('height', 'Height', 44, 10, 500),
  pick('grid', 'The glass', 'grid', ...list(GRIDS)), num('pane', 'Width of a pane', 12, 4, 80), num('rise', 'From one row to the next', 22, 6, 100), pick('panes', 'The panes are', 'solid', ['solid', 'Printed'], ['open', 'Open, for clear sheet']),
  pick('frames', 'Its frames', 'iron', ...list(FRAMES)), pick('band', 'Band at each row', 'none', ...list(BANDS)), pick('lit', 'Lit windows', 'some', ...list(LIT)),
  pick('fins', 'Fins', 'none', ...list(FINS)), pick('finShape', 'Shape of the fins', 'straight', ...list(FIN_SHAPES)), num('finReach', 'Fins reach out', 6, 1, 30),
];
export interface FrontSettings extends GlassLook { wall: Side; at: number; width: number; foot: number; height: number; pane: number; rise: number }
export const idleFront = (e: { [key: string]: unknown }) => [...(e.fins === 'none' ? ['finShape', 'finReach'] : []), ...(e.panes === 'open' ? ['lit'] : [])];

const X: Vec3 = [1, 0, 0];
export function frontPlan(e: FrontSettings, P: WallPlace, name = 'Glass front'): WallPlan {
  const k = detailScale(), h = e.width / 2, z0 = P.levels[0].floor + e.foot, z1 = z0 + e.height, S = glassSizes(e.panes === 'open'), rows = Math.max(1, Math.round(e.height / e.rise)), columns = Math.max(1, Math.round(e.width / e.pane)), step = e.width / columns, rise = e.height / rows;
  checkGlass(name, e, step, rise);
  if (Math.min(e.width, e.height) < 2 * S.edge + 3) throw Error(name + ' is too small to print: at least ' + mm(Math.ceil(2 * S.edge + 3)) + ' mm wide and high.');
  const { span, holes } = wallRoom(P, e.wall, z1, name);
  checkEnds(name, e.at, h, span, e.width);
  // In front of what the wall has on it.
  const back = GAP + P.relief, reach = S.thick + (e.fins === 'none' ? 0 : e.finReach) + back, box: OnWall = [e.at - h, z0, e.at + h, z1];
  const most = P.open ? P.levels.at(-1)!.eave : Math.min(...[-1, 0, 1].map((q) => P.under(e.wall, Math.max(0, e.at + q * h), reach))) - 0.3;
  if (z1 > most) throw Error(name + ' reaches past the top of the wall: at most ' + mm(Math.max(0, Math.floor((most - z0) * 10) / 10)) + ' mm high here, or let it begin lower.');
  if (holes.some((q) => meets(q, box, 0.3))) throw Error(name + ' would cover a window or a door: take that out of the wall, or set the glass front beside it.');
  checkJuts(name, P, e.wall, box, 3.4 * k);
  // Panels of whole panes and whole rows.
  const cut = (n: number, each: number) => { const per = Math.max(1, Math.floor(184 / each)), m = Math.ceil(n / per); return Array.from({ length: m }, (_, i) => [Math.round((i * n) / m), Math.round(((i + 1) * n) / m)] as const); };
  if (step > 184 || rise > 184) throw Error(name + ' has a pane too large for the plate: at most 184 mm.');
  const across = cut(columns, step), up = cut(rows, rise), items: WallItem[] = [];
  up.forEach(([r0, r1], j) => across.forEach(([c0, c1], i) => {
    const nr = j * across.length + i + 1, all = across.length * up.length;
    items.push({
      key: 'glass' + (all > 1 ? '-' + nr : ''), name: all > 1 ? ', panel ' + nr + ' of ' + all : ', panel', role: 'frame', up: OUT, apart: [(i - (across.length - 1) / 2) * 8, -22, (j - (up.length - 1) / 2) * 8], clear: 'y',
      make: (T) => {
        const g = 0.05, u0 = -h + c0 * step + (i ? g : 0), u1 = -h + c1 * step - (i < across.length - 1 ? g : 0), a = z0 + r0 * rise + (j ? g : 0), b = z0 + r1 * rise - (j < up.length - 1 ? g : 0);
        const { panel, fins } = glassFront(T, e, { u0, u1, z0: a, z1: b, columns: c1 - c0, from: c0, floors: Array.from({ length: r1 - r0 + 1 }, (_, q) => (q === 0 ? a : q === r1 - r0 ? b : z0 + (r0 + q) * rise)), seed: nr + 40 }, X, [0, -back, 0], OUT);
        return fins ? T.own(panel.add(fins)) : panel;
      },
    });
  }));
  return { items, from: e.at - h, to: e.at + h, deep: reach, mirrored: false, at: e.at, high: [z0, z1] };
}
