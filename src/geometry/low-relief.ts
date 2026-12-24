// Low relief: a building made shallow, its back open, to stand against a wall
// or a backdrop. A roof with a ridge becomes the front half of it.
import { validateBuilding, type Building } from './building.ts';
import { detailScale } from './thickness.ts';

/** How deep a building in low relief is, mm at 1:32. */
export const LOW_RELIEF = 45;

/** The building in low relief, and what had to go for it. */
export function lowRelief(from: Building, deep = LOW_RELIEF * detailScale()): { building: Building; dropped: string[] } {
  // any: settings changed one by one, checked again at the end.
  const b: any = structuredClone(from), dropped: string[] = [];
  const drop = (key: string, name: string, empty: unknown) => {
    if (Array.isArray(b[key]) ? b[key].length : b[key]) dropped.push(name);
    b[key] = empty;
  };
  if (b.standType && b.standType !== 'none') throw Error('A building on a stand cannot be made in low relief.');
  if (b.container !== 'none') throw Error('A container cannot be made in low relief.');
  if (b.lane) throw Error('A garage with the track through it cannot be made in low relief.');
  drop('chimney', 'the chimney', null);
  drop('dormers', 'dormers', []);
  drop('rooflights', 'rooflights', []);
  drop('props', 'props inside', []);
  drop('partitions', 'inside walls', []);
  drop('stairs', 'stairs inside', []);
  drop('damage', 'breaches', []);
  if (b.rooms) drop('rooms', 'rooms', null);
  if (b.access !== 'none' && b.accessWall !== 'front') {
    dropped.push('the way up');
    b.access = 'none';
  }
  const kept = b.extras.filter((e: any) => e.type === 'front' || (e.wall === 'front' && e.type !== 'recess'));
  if (kept.length < b.extras.length) dropped.push('extras at the other walls or on the roof');
  b.extras = kept;
  if (!['flat', 'slope'].includes(b.roof)) Object.assign(b, { pitch: Math.min(45, b.pitch), ridgeTiles: false });
  if (b.roof !== 'flat') Object.assign(b, { roof: 'slope', rises: 'back', gableFront: 'none', gableStones: false });
  Object.assign(b, { depth: deep, leaveOut: [...new Set([...b.leaveOut, 'back'])], overhangBack: 0, braces: false });
  let sides = false;
  for (const s of [b, ...b.upper]) {
    const all = s.openings, front = all.filter((o: any) => o.wall === 'front');
    sides ||= front.length < all.length;
    s.openings = front;
    s.lettering = (s.lettering ?? []).filter((l: any) => l.wall === 'front');
    if (s !== b) Object.assign(s, { depth: null, y: 0, balconyAll: false });
  }
  if (sides) dropped.push('windows and doors in the other walls');
  return { building: validateBuilding(b) as Building, dropped };
}
