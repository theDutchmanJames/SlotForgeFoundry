// A box building cut to a part of its depth, to stand behind the track against
// a wall or a board: its back or one of its ends goes, and the side that is
// left there is open, closed and flat, or closed with holes for two screws.
// The back is cut as a building in low relief (geometry/low-relief.ts).
import { trimsLeft } from './geometry/trim-strips.ts';
import { resizeWalls } from './building-resize.ts';
import { KEYHOLE, type BackdropSide } from './geometry/backdrop.ts';
import { validateBuilding, type Building } from './geometry/building.ts';
import { LOW_RELIEF, lowRelief } from './geometry/low-relief.ts';
import { withBuilding, detailScale } from './geometry/thickness.ts';

export const BACKS = Object.freeze([['open', 'Open'], ['flat', 'Closed and flat'], ['holes', 'Closed, holes for two screws']] as const);
export type Back = (typeof BACKS)[number][0];
export interface HalfDepth { side: BackdropSide; deep: number; back: Back }
// any: a building's settings, changed one by one and checked again at the end.
type Any = any;

/** How a building stands against a backdrop now; null when it stands free. */
export function halfDepthOf(b: Any): HalfDepth | null {
  const d = b?.backdrop;
  return d ? { side: d.side, deep: d.side === 'back' ? b.depth : b.width, back: b.leaveOut?.includes(d.side) ? 'open' : d.holes ? 'holes' : 'flat' } : null;
}
/** How deep a new one is, at the scale of the building. */
export const usualDepth = (b: Any) => Math.round(LOW_RELIEF * 32 / (b.scale ?? 32));

/** The building cut so, and what had to go for it. Throws what cannot be, with a value that works. */
export function cutToDepth(from: Building, { side, deep, back }: HalfDepth): { building: Building; dropped: string[] } {
  return withBuilding(from as never, () => {
    const k = detailScale(), now = side === 'back' ? from.depth : from.width, least = Math.ceil(16 * k), again = from.backdrop?.side === side;
    if (!(deep >= least - 0.01)) throw Error('A building cut off for a backdrop is at least ' + least + ' mm ' + (side === 'back' ? 'deep' : 'wide') + '.');
    if (!again && deep > now + 0.01) throw Error('This building is only ' + now + ' mm ' + (side === 'back' ? 'deep' : 'wide') + ': cut it to that or less.');
    const b: Any = structuredClone(from), dropped: string[] = [];
    if (b.unfinished) b.unfinished = { ...b.unfinished, [side]: 0 };
    delete b.backdrop;
    if (b.joined) b.joined = b.joined.filter((s: string) => s !== side);
    // Cut on this side before: only as deep as asked now, with all that was put on it since.
    if (again) {
      const holds = side === 'back' ? resizeWalls(from, from.width, deep) : resizeWalls(from, deep, from.depth), c: Any = structuredClone(deep === now ? from : holds.building);
      return finish(c, side, back, deep === now ? [] : holds.dropped);
    }
    // The side that is cut has its wall for now, so that both ways are checked alike.
    b.leaveOut = b.leaveOut.filter((w: string) => w !== side);
    const cut = side === 'back' ? backOff(b, deep, dropped) : endOff(b, side, deep, dropped);
    return finish(structuredClone(cut.building), side, back, [...dropped, ...cut.dropped]);
  });
}
/** The cut side as asked for: open, or closed and plain. */
function finish(c: Any, side: BackdropSide, back: Back, dropped: string[]) {
  c.leaveOut = [...c.leaveOut.filter((w: string) => w !== side), ...(back === 'open' ? [side] : [])];
  c.backdrop = { side, holes: back === 'holes' };
  if (c.steel?.outside?.includes(side)) c.steel = { ...c.steel, outside: c.steel.outside.filter((w: string) => w !== side) };
  if (back !== 'open') for (const s of [c, ...c.upper]) s.wallTextures = { ...s.wallTextures, [side]: 'plain' };
  return { building: validateBuilding(c) as Building, dropped: [...new Set(dropped)] };
}
/** The back gone, as in low relief; without what is too deep for what is left, one thing at a time. */
function backOff(b: Any, deep: number, dropped: string[]): { building: Building; dropped: string[] } {
  try {
    return lowRelief(b as Building, deep);
  } catch (why) {
    const less: [string, Any][] = [...(b.roofDamage ? [['the damage to the roof', { ...b, roofDamage: null }] as [string, Any]] : []), ...b.extras.map((_: Any, i: number): [string, Any] => ['an add-on too deep for it', { ...b, extras: b.extras.filter((_e: Any, j: number) => j !== i) }])];
    for (const [name, next] of less) try { const cut = lowRelief(next as Building, deep); dropped.push(name); return cut; } catch { /* not this one */ }
    throw why;
  }
}
/** An end gone: the rest of the building keeps its depth, its windows closer together or left out. */
function endOff(b: Any, side: 'left' | 'right', deep: number, dropped: string[]) {
  if (b.standType !== 'none') throw Error('A building on a stand cannot stand against a backdrop.');
  if (b.container !== 'none') throw Error('A container cannot be cut to half its depth.');
  if (b.lane) throw Error('A garage with the track through it cannot be cut to half its depth.');
  const drop = (key: string, name: string, empty: unknown) => { if (Array.isArray(b[key]) ? b[key].length : b[key]) dropped.push(name); b[key] = empty; };
  drop('chimney', 'the chimney', null);
  drop('dormers', 'dormers', []);
  drop('rooflights', 'rooflights', []);
  drop('props', 'props', []);
  drop('partitions', 'inside walls', []);
  drop('stairs', 'stairs inside', []);
  drop('damage', 'broken pieces of wall', []);
  drop('rooms', 'rooms', null);
  if (b.roofDamage) drop('roofDamage', 'the damage to the roof', null);
  if (b.access !== 'none') { dropped.push('the way up'); b.access = 'none'; }
  const off = (list: Any[], what: string) => { const kept = (list ?? []).filter((q: Any) => q.wall !== side); if (kept.length < (list ?? []).length) dropped.push(what); return kept; };
  let openings = false;
  for (const s of [b, ...b.upper]) {
    const kept = s.openings.filter((o: Any) => o.wall !== side);
    openings ||= kept.length < s.openings.length;
    s.openings = kept;
    s.lettering = off(s.lettering, 'lettering on the ' + side + ' wall');
    s.patches = (s.patches ?? []).filter((p: Any) => p.wall !== side);
    s.adverts = off(s.adverts, 'painted adverts on the ' + side + ' wall');
    if (s.trims) {
      const left = trimsLeft(s, (wall) => wall === side);
      if (left.length < s.trims.length) dropped.push('trim strips on the ' + side + ' wall');
      s.trims = left;
    }
    if (s !== b) Object.assign(s, { width: null, x: 0, balconyAll: false });
  }
  if (openings) dropped.push('windows and doors in the ' + side + ' wall');
  b.climbers = off(b.climbers, 'plants on the ' + side + ' wall');
  // Only what stands against one of the other walls, or in front of it, stays.
  const stays = (e: Any) => e.type === 'front' || (e.wall && e.wall !== side && !['roofsign', 'recess'].includes(e.type) && !(e.type === 'scaffold' && e.corner !== 'none')), kept = b.extras.filter(stays);
  if (kept.length < b.extras.length) dropped.push('add-ons on the roof or at the ' + side);
  b.extras = kept;
  if (b.steel) drop('steel', 'the steelwork', null);
  // A roof whose ridge runs towards the board keeps its shape there; any other becomes one slope up to it.
  if (['hip', 'mansard'].includes(b.roof)) Object.assign(b, { roof: 'gable', ridge: 'width', pitch: Math.min(45, b.pitch) });
  else if (b.roof === 'sawtooth' || (['gable', 'gambrel', 'vault'].includes(b.roof) && b.ridge === 'depth')) Object.assign(b, { roof: 'slope', rises: side, pitch: Math.min(35, b.pitch), ridgeTiles: false, gutters: false, downpipes: 'none' });
  else if (b.roof === 'slope' && b.rises !== side && ['left', 'right'].includes(b.rises)) Object.assign(b, { rises: side, gutters: false, downpipes: 'none' });
  Object.assign(b, { gableFront: 'none', gableStones: false, braces: b.braces && deep > 40 * detailScale(), roofRailing: false });
  b[side === 'left' ? 'overhangLeft' : 'overhangRight'] = 0;
  const cut = resizeWalls(b, deep, b.depth);
  return { building: cut.building as Building, dropped: [...cut.dropped] };
}
/** The size of the screws its holes are for, in words. */
export const SCREWS = 'a head up to ' + (KEYHOLE.head - 0.5) + ' mm and a neck up to ' + (KEYHOLE.neck - 0.2) + ' mm thick';
