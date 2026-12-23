// Simple or detailed: one press gives a box building its finer details, or
// takes them off again for a quicker print. Each detail is tried on its own,
// and one the building has no room for is left out.
import { validateBuilding, type Building, type BuildingOpening } from './geometry/building.ts';

/** Which finer details a building can have at all: a box building with solid walls. */
export const canDetail = (b: { kind?: string; container?: string }) => (b.kind ?? 'garage') === 'garage' && (b.container ?? 'none') === 'none';

type Change = (b: Building) => Building;
const storeysOf = (b: Building) => [b, ...b.upper];
/** The building with an opening of one of its storeys changed. */
const withOpening = (b: Building, level: number, i: number, patch: Partial<BuildingOpening>): Building => {
  const change = (list: BuildingOpening[]) => list.map((o, k) => (k === i ? { ...o, ...patch } : o));
  return level ? { ...b, upper: b.upper.map((u, k) => (k === level - 1 ? { ...u, openings: change(u.openings) } : u)) } : { ...b, openings: change(b.openings) };
};
/** Each change made in turn, those that do not fit left out. */
function tried(b: Building, changes: readonly Change[]): Building {
  let out = b;
  for (const change of changes)
    try {
      out = validateBuilding(change(out)) as Building;
    } catch {
      // No room for it here: the building stays as it was.
    }
  return out;
}
const MASONRY = new Set(['brick', 'stone', 'ashlar', 'block', 'plain']);

/** The building with its finer details, as far as they fit. */
export function detailed(input: Building): Building {
  const b = validateBuilding(input) as Building;
  const changes: Change[] = [];
  storeysOf(b).forEach((s, level) => {
    const metal = s.wallTexture === 'metal';
    s.openings.forEach((o, i) => {
      const set = (patch: Partial<BuildingOpening>) => changes.push((q) => withOpening(q, level, i, patch));
      const brick = s.wallTexture === 'brick';
      if (o.type === 'window') {
        if (o.counter || o.flap) return;
        const kind = metal ? 'industrial' : o.width > 60 ? 'shop' : o.width > 1.3 * o.height ? 'casement' : 'sash';
        // Few panes in a wide window grow by the size of the window.
        if (!o.sash) set({ sash: kind, ...(metal && { across: Math.min(6, Math.max(o.across ?? 1, Math.round(o.width / 11))), up: Math.min(6, Math.max(o.up ?? 1, Math.round(o.height / 10))) }) });
        if (brick) set({ frame: false });
        if (!metal) set({ ledge: true });
      } else if (o.leaf === 'panels') set({ leaf: 'six' });
      if (!metal && MASONRY.has(s.wallTexture) && (!o.head || o.head === 'block')) set({ lintel: true, head: brick ? 'bricks' : 'keystone' });
      // The way in: a pediment on pilasters, where there is room for it.
      if (!level && o.wall === 'front' && o.type === 'door' && o.leaf && o.leaf !== 'open' && MASONRY.has(s.wallTexture)) set({ lintel: true, head: 'pediment', jambs: true });
    });
  });
  const stone = storeysOf(b).every((s) => MASONRY.has(s.wallTexture) && !s.open && s.wallStyle === 'solid');
  if (stone) changes.push((q) => ({ ...q, quoins: true }));
  if (b.upper.length) changes.push((q) => ({ ...q, bands: true }));
  changes.push((q) => ({ ...q, corniceStyle: storeysOf(q).some((s) => s.cornice >= 7) ? 'dentils' : 'moulded' }));
  if (['gable', 'hip', 'gambrel', 'mansard'].includes(b.roof)) changes.push((q) => ({ ...q, ridgeTiles: true }));
  if (b.gableFront === 'stepped') changes.push((q) => ({ ...q, gableStones: true }));
  if (b.roof === 'flat') changes.push((q) => ({ ...q, felt: true }));
  if (b.chimney) changes.push((q) => ({ ...q, chimney: { ...q.chimney!, brick: true, pots: Math.max(1, q.chimney!.pots ?? 0, Math.min(4, Math.floor(Math.max(q.chimney!.width, q.chimney!.depth) / 8))) } }));
  b.dormers.forEach((_, i) => changes.push((q) => ({ ...q, dormers: q.dormers.map((d, k) => (k === i ? { ...d, sash: d.sash ?? 'sash' } : d)) })));
  return tried(b, changes);
}

/** The building without its finer details: windows with a flat frame again, plain lintels, plain corners. */
export function simple(input: Building): Building {
  const b = validateBuilding(input) as Building;
  const plain = (o: BuildingOpening): BuildingOpening => {
    const { sash, head: _head, jambs: _jambs, ...rest } = o;
    return { ...rest, ...(o.leaf === 'six' || o.leaf === 'fanlight' ? { leaf: 'panels' } : {}) } as BuildingOpening;
  };
  const chimney = b.chimney && { x: b.chimney.x, y: b.chimney.y, width: b.chimney.width, depth: b.chimney.depth, height: b.chimney.height };
  const bare = validateBuilding({
    ...b, quoins: false, bands: false, corniceStyle: 'plain', ridgeTiles: false, gableStones: false, felt: false, chimney,
    dormers: b.dormers.map(({ x, y, width, height }) => ({ x, y, width, height })),
    openings: b.openings.map(plain), upper: b.upper.map((u) => ({ ...u, openings: u.openings.map(plain) })),
  }) as Building;
  // A flat frame with its bars where a set-back window was, if there is room for one round it.
  return tried(bare, storeysOf(b).flatMap((s, level) => s.openings.flatMap((o, i) => (o.sash && !o.frame ? [(q: Building) => withOpening(q, level, i, { frame: true })] : []))));
}
