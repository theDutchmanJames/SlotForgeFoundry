// Where a sign or a lamp of signs-extras.ts goes: on a wall, on the front of a
// railing, or along the front edge of a canopy, a porch or an awning. The
// building says where its railings and edges are (`mounts` of WallPlace, made
// in extras.ts); a sign on one covers nothing of the wall behind it.
import { checkEnds, checkJuts } from './endurance-wall.ts';
import { num, onWallPick, pick, type Field } from './extra-fields.ts';
import { detailScale } from './thickness.ts';
import { GAP, meets, mm, wallRoom, type OnWall, type Side, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Vec2 } from '../types.ts';

export interface Placed { wall: Side; place: string; at: number; foot: number }
export const PLACES: [string, string][] = [['wall', 'The wall'], ['rail', 'A railing'], ['edge', 'The edge of a canopy, porch or awning']];
export const placeFields = (at: number, foot: number): Field[] => [onWallPick('front'), pick('place', 'Fixed to', 'wall', ...PLACES), num('at', 'Middle from the left end', at, 0, 1500), num('foot', 'Its foot above the table', foot, 0, 700)];
export const WALL_NAME: Readonly<Record<Side, string>> = { front: 'front', back: 'back', left: 'left', right: 'right' };

/** Checks what hangs on a wall, W wide from its foot to `top`, `deep` out from it, and gives what it covers. */
export function onWall(name: string, P: WallPlace, wall: Side, at: number, W: number, foot: number, top: number, deep: number, much = 3 * detailScale()): OnWall {
  const h = W / 2, k = detailScale(), { span, holes } = wallRoom(P, wall, top, name), all: OnWall = [at - h, foot, at + h, top];
  checkEnds(name, at, h, span, W);
  const most = P.open ? P.levels.at(-1)!.eave : Math.min(...[-1, 0, 1].map((q) => P.under(wall, Math.max(0, at + q * (h + 1.1)), deep))) - 0.3, floor = P.levels[0].floor;
  if (top > most + 1e-6) throw Error(name + ' reaches past the top of the wall: ' + (most - (top - foot) >= Math.max(floor, 2 * k) ? 'its foot at most ' + mm(Math.floor((most - top + foot) * 10) / 10) + ' mm above the table.' : 'make it lower, or put it on another wall.'));
  if (foot < floor && P.out(wall, false) > 0) throw Error(name + ' begins below the floor, where the base stands out: its foot at least ' + mm(Math.ceil(floor * 10) / 10) + ' mm above the table.');
  if (holes.some((q) => meets(q, all, 0.3))) throw Error(name + ' would cover a window or a door: move it, or make it smaller.');
  checkJuts(name, P, wall, all, much);
  return all;
}
/** Where a sign goes: its foot, its back out from the wall, and what of the wall it covers. */
export interface Spot { z0: number; y: number; cover: OnWall | null }
export function spotFor(e: Placed, P: WallPlace, name: string, W: number, H: number, deep: number): Spot {
  if (e.place === 'wall') return { z0: e.foot, y: -GAP, cover: onWall(name, P, e.wall, e.at, W, e.foot, e.foot + H, deep + GAP) };
  const rail = e.place === 'rail', all = (P.mounts?.(e.wall) ?? []).filter((m) => m.rail === rail), what = rail ? 'railing' : 'straight front edge of a canopy, a flat porch or an awning';
  if (!all.length) throw Error(name + ' has no ' + what + ' before the ' + WALL_NAME[e.wall] + ' wall to go on: ' + (rail ? 'give the building a balcony or a roof with a railing there first, ' : 'add one there first, ') + 'or fix it to the wall.');
  // The one it lies along, nearest to the height asked for.
  const far = (m: Mount) => Math.max(0, m.x0 - e.at, e.at - m.x1) * 100 + Math.abs(m.z0 - e.foot), m = all.reduce((p, q) => (far(q) < far(p) ? q : p));
  if (m.taken) throw Error(name + ' would cover the name on ' + m.name + ': take that name off, or fix this to something else.');
  checkSpan(name, e.at, W / 2, [m.x0, m.x1], m.name);
  if (rail) {
    // Its top a little over the rail; it stands clear of the floor the railing is on.
    return { z0: Math.max(m.z0 + 0.3, m.z1 + 0.5 * detailScale() - H), y: m.y - GAP, cover: null };
  }
  // Its foot a little under the edge, so that it holds on to all of it, and the rest stands up over it.
  return { z0: H < m.z1 - m.z0 ? (m.z0 + m.z1 - H) / 2 : m.z0 - Math.min(0.6 * detailScale(), H - (m.z1 - m.z0)), y: m.y - GAP, cover: null };
}
function checkSpan(name: string, at: number, h: number, [a, b]: Vec2, on: string) {
  if (at - h < a - 0.011 || at + h > b + 0.011) throw Error(name + ' reaches past the end of ' + on + ': ' + (2 * h > b - a ? 'at most ' + mm(Math.floor((b - a) * 10) / 10) + ' mm wide in all here.' : 'its middle at ' + mm(Math.ceil((a + h) * 10) / 10) + ' to ' + mm(Math.floor((b - h) * 10) / 10) + ' mm.'));
}
/** A railing or an edge before a wall: from where to where along it, its face, and how high it is. */
export interface Mount { rail: boolean; name: string; x0: number; x1: number; y: number; z0: number; z1: number; /** It has a name on it already. */ taken?: boolean }
/** Signs on a railing or an edge cover nothing of the wall, so they are held against each other here, and against scaffolding before that wall. */
export function checkMounted(list: readonly object[], names: readonly string[], plan: (e: object) => WallPlan) {
  const mine = (list as readonly { type: string; wall?: string; place?: string }[]).map((e, i) => ({ e, name: names[i] })), hung = mine.filter(({ e }) => (e.type === 'signs' || e.type === 'picturesign') && e.place !== 'wall').map((q) => ({ ...q, p: plan(q.e) })), k = detailScale();
  hung.forEach(({ e, name, p }, i) => {
    const poles = mine.find((o) => o.e.type === 'scaffold' && o.e.wall === e.wall);
    if (poles) throw Error(name + ' would stand in the way of ' + poles.name.toLowerCase() + ': fix it to the wall, or put one of them before another wall.');
    const other = hung.slice(i + 1).find((q) => q.e.wall === e.wall && p.from < q.p.to + k && q.p.from < p.to + k && p.high![0] < q.p.high![1] && q.p.high![0] < p.high![1]);
    if (other) throw Error(other.name + ' runs into ' + name.toLowerCase() + ': move one of them.');
  });
}
