// Low relief: a building made shallow, its back open, to stand against a wall
// or a backdrop. A roof with a ridge becomes the front half of it.
import { validateBuilding, type Building } from './building.ts';
import { detailScale } from './thickness.ts';
import { trimsLeft } from './trim-strips.ts';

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
  drop('damage', 'broken pieces of wall', []);
  if (b.rooms) drop('rooms', 'rooms', null);
  if (b.access !== 'none' && b.accessWall !== 'front') {
    dropped.push('the way up');
    b.access = 'none';
  }
  // One giant shape stays, in the middle of the shallow roof; it is half round, for this.
  const giant = b.extras.find((e: any) => e.type === 'giant' && e.faces === 'front');
  const kept = b.extras.filter((e: any) => e === giant || e.type === 'front' || (e.wall === 'front' && e.type !== 'recess'));
  if (giant) giant.y = deep / 2;
  // Scaffolding stays in front: there is no depth to go round a corner of.
  for (const e of kept) if (e.type === 'scaffold' && e.corner !== 'none') Object.assign(e, e.corner === 'left' ? { corner: 'none', from: 0 } : { corner: 'none', to: b.width });
  if (b.unfinished) b.unfinished = { ...b.unfinished, back: 0, left: 0, right: 0 };
  if (kept.length < b.extras.length) dropped.push('extras at the other walls or on the roof');
  b.extras = kept;
  if (!['flat', 'slope'].includes(b.roof)) Object.assign(b, { pitch: Math.min(45, b.pitch), ridgeTiles: false });
  if (b.roof !== 'flat') Object.assign(b, { roof: 'slope', rises: 'back', gableFront: 'none', gableStones: false });
  Object.assign(b, { depth: deep, leaveOut: [...new Set([...b.leaveOut, 'back'])], overhangBack: 0, braces: false });
  let sides = false,
    patches = false,
    adverts = false,
    trims = false;
  for (const s of [b, ...b.upper]) {
    const all = s.openings, front = all.filter((o: any) => o.wall === 'front');
    sides ||= front.length < all.length;
    s.openings = front;
    s.lettering = (s.lettering ?? []).filter((l: any) => l.wall === 'front');
    patches ||= (s.patches ?? []).some((p: any) => p.wall !== 'front');
    s.patches = (s.patches ?? []).filter((p: any) => p.wall === 'front');
    adverts ||= (s.adverts ?? []).some((a: any) => a.wall !== 'front');
    s.adverts = (s.adverts ?? []).filter((a: any) => a.wall === 'front');
    if (s.trims) {
      // A panel on every wall would be wider than the sides are now.
      const left = trimsLeft(s, (wall) => wall !== 'front' && wall !== 'all').map((t) => (t.place === 'panel' ? { ...t, wall: 'front' } : t));
      if (left.length < s.trims.length) trims = true;
      s.trims = left;
    }
    if (s !== b) Object.assign(s, { depth: null, y: 0, balconyAll: false });
  }
  if ((b.climbers ?? []).some((c: any) => c.wall !== 'front')) dropped.push('plants on the other walls');
  b.climbers = (b.climbers ?? []).filter((c: any) => c.wall === 'front');
  if (sides) dropped.push('windows and doors in the other walls');
  if (patches) dropped.push('patches on the other walls');
  if (adverts) dropped.push('painted adverts on the other walls');
  if (trims) dropped.push('trim strips on the other walls');
  if (b.stepRoof) try { validateBuilding({ ...b, extras: [] }); } catch {
    // No storey stands back any more, or its step has no room for a roof.
    delete b.stepRoof;
    dropped.push('the roofs on the steps');
  }
  const high = (e: any) => e.type === 'giant' || e.type === 'roofsign';
  if (!b.extras.some(high)) return { building: validateBuilding(b) as Building, dropped };
  try {
    return { building: validateBuilding(b) as Building, dropped };
  } catch {
    // Too deep for this roof, or too far up its slope.
    return { building: validateBuilding({ ...b, extras: b.extras.filter((e: any) => !high(e)) }) as Building, dropped: [...dropped, 'what stood on the roof'] };
  }
}
