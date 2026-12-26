// A box building that stands against a neighbour, as in a row of houses: on
// that side its base has no edge past the wall, its roof no overhang, and
// nothing of it reaches past the wall. The wall there has no windows or doors.
import { ledgeAt, type Backdrop } from './backdrop.ts';
import { onNoWall } from './extra-fields.ts';
import type { Manifold } from '../types.ts';

export type JoinedSide = 'left' | 'right';
export const JOINED_SIDES = Object.freeze([
  ['left', 'Left'],
  ['right', 'Right'],
] as const);
/** The sides of a building that stand against a neighbour. */
export const joinedOf = (b: { joined?: readonly string[] | null }) => (Array.isArray(b.joined) ? b.joined : []) as readonly JoinedSide[];
/** How far the base reaches out past the walls at the left and at the right: not against a neighbour or a backdrop. */
export const ledgesOf = (b: { joined?: readonly string[] | null; backdrop?: Backdrop | null }, ledge: number): [left: number, right: number] => [joinedOf(b).includes('left') ? 0 : ledgeAt(b, 'left', ledge), joinedOf(b).includes('right') ? 0 : ledgeAt(b, 'right', ledge)];

/** The sides as kept: known, once each, left first; the roof has no overhang there. Before the rest is checked. */
// any: a building as saved, checked here.
export function checkJoined(b: any): JoinedSide[] {
  const list = b.joined ?? [];
  if (!Array.isArray(list) || list.some((s) => s !== 'left' && s !== 'right')) throw Error('A building stands against a neighbour at its left, its right or both.');
  const joined = (['left', 'right'] as const).filter((s) => list.includes(s));
  if (joined.includes('left')) b.overhangLeft = 0;
  if (joined.includes('right')) b.overhangRight = 0;
  return joined;
}
/** Refuses what cannot be on a side that stands against a neighbour, with what to do instead. */
// any: a building as saved, its settings checked.
export function checkAgainstNeighbour(b: any) {
  for (const side of joinedOf(b)) {
    const why = 'The ' + side + ' side stands against a neighbour: ', on = (list: any) => Array.isArray(list) && list.some((q: any) => q?.wall === side);
    for (const s of [b, ...b.upper]) {
      if (on(s.openings)) throw Error(why + 'take the windows and doors out of the ' + side + ' wall' + (s === b ? '.' : ' of every storey.'));
      if (on(s.lettering) || on(s.adverts)) throw Error(why + 'take the lettering and the adverts off the ' + side + ' wall.');
      if (s.lean) throw Error(why + 'walls that lean out would stand in it. Set them upright.');
      if (s.balconyAll && s.balcony) throw Error(why + 'let the balcony run along the front only.');
    }
    if (on(b.climbers)) throw Error(why + 'take the climbing plants off the ' + side + ' wall.');
    if (b.standType !== 'none') throw Error(why + 'let the building stand on the table, not on a stand.');
    if (b.container !== 'none') throw Error(why + 'a container stands by itself.');
    if (b.access !== 'none' && b.accessWall === side) throw Error(why + 'move the way up to another wall.');
    if (b.steel?.outside?.includes(side)) throw Error(why + 'take the steel columns off the ' + side + ' wall.');
    for (const e of b.extras ?? []) {
      // A hole in the floor or slots in the roof are on no wall, whatever wall they had before.
      if ((e.wall === side && !onNoWall(e)) || (typeof e.corner === 'string' && e.corner.endsWith(side))) throw Error(why + 'move what stands at the ' + side + ' side to another wall or corner, or take it off.');
      if (e.type === 'passage' && e.way === 'side') throw Error(why + 'let the passage run from the front to the back.');
      if (e.type === 'slope') throw Error(why + 'a plinth for sloping ground needs all four sides free. Give the building a higher base instead.');
    }
    if ((b.props ?? []).some((p: any) => p.storey < 0 && (side === 'left' ? p.x < 0 : p.x > b.width - 1))) throw Error(why + 'props on the table cannot stand there.');
  }
}
/** Takes off whatever reaches past a side that stands against a neighbour. The old bodies are deleted. */
export function trimJoined(parts: { solid: Manifold }[], b: { joined?: readonly string[] | null; width?: number }) {
  const joined = joinedOf(b);
  if (!joined.length) return;
  for (const p of parts) {
    const { min, max } = p.solid.boundingBox(), cut = (normal: [number, number, number], at: number) => { const old = p.solid; p.solid = old.trimByPlane(normal, at); old.delete(); };
    if (joined.includes('left') && min[0] < -1e-6) cut([1, 0, 0], 0);
    if (joined.includes('right') && max[0] > b.width! + 1e-6) cut([-1, 0, 0], -b.width!);
  }
}
