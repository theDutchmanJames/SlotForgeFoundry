// Simple or detailed: one press gives a box, shaped or connected building its finer details, or
// takes them off again for a quicker print. Each detail is tried on its own,
// and one the building has no room for is left out.
import { KERB } from './geometry/trim-flat.ts';
import { validateBuilding, type Building, type BuildingOpening } from './geometry/building.ts';
import { PATTERNS } from './geometry/textures/registry.ts';
import type { Footprint } from './geometry/footprint-building.ts';
import type { Connected } from './geometry/connected-building.ts';
import type { ShellOpening } from './geometry/shell-details.ts';
import { PIT_DETAIL_DEFAULTS } from './geometry/pit-details.ts';
import type { PitModule } from './geometry/pit-module.ts';
import type { PitBays } from './geometry/pit-bays.ts';

/** Whether a building can have finer details at all: a box building with solid walls, a shaped or a connected one, a pit building. */
export const canDetail = (b: { kind?: string; container?: string }) => isShell(b) || isPit(b) || ((b.kind ?? 'garage') === 'garage' && (b.container ?? 'none') === 'none');

type Shell = Footprint | Connected;
const isShell = (b: { kind?: string }) => b.kind === 'footprint' || b.kind === 'sections';
type Pit = PitModule | PitBays;
const isPit = (b: { kind?: string }) => b.kind === 'pitmodule' || b.kind === 'pitbays';
type Change<T = Building> = (b: T) => T;
const storeysOf = (b: Building) => [b, ...b.upper];
/** The building with an opening of one of its storeys changed. */
const withOpening = (b: Building, level: number, i: number, patch: Partial<BuildingOpening>): Building => {
  const change = (list: BuildingOpening[]) => list.map((o, k) => (k === i ? { ...o, ...patch } : o));
  return level ? { ...b, upper: b.upper.map((u, k) => (k === level - 1 ? { ...u, openings: change(u.openings) } : u)) } : { ...b, openings: change(b.openings) };
};
/** Each change made in turn, those that do not fit left out. */
function tried<T extends object>(b: T, changes: readonly Change<T>[]): T {
  let out = b;
  for (const change of changes)
    try {
      out = validateBuilding(change(out)) as unknown as T;
    } catch {
      // No room for it here: the building stays as it was.
    }
  return out;
}
// The textures that are sheet metal, and those that are bricks laid in courses.
const METAL = new Set(['metal', 'boxprofile', 'boxbroad', 'rivets']);
const BRICKS = new Set(['brick', 'flemish', 'english', 'roman', 'oldbrick']);
// Small tiles are laid in mortar too, but a wall of them has no corner stones.
const MASONRY = new Set(['brick', 'stone', 'ashlar', 'block', 'plain', ...PATTERNS.filter((p) => p.mortar && p.id !== 'mosaicwall').map((p) => p.id)]);

/** The set-back window that suits an opening in a wall of this texture. */
function windowFor(o: { width: number; height: number; across?: number; up?: number }, metal: boolean) {
  const kind = metal ? 'industrial' : o.width > 60 ? 'shop' : o.width > 1.3 * o.height ? 'casement' : 'sash';
  // Few panes in a wide window grow by the size of the window.
  return { sash: kind, ...(metal && { across: Math.min(6, Math.max(o.across ?? 1, Math.round(o.width / 11))), up: Math.min(6, Math.max(o.up ?? 1, Math.round(o.height / 10))) }) };
}

/** The storeys of a shaped building, or the sections of a connected one: each its openings and wall texture. */
const levelsOf = (b: Shell) => (b.kind === 'sections' ? (b as Connected).sections : [b as Footprint, ...(b as Footprint).upper]) as { openings: ShellOpening[]; wallTexture: string }[];
/** The building with the openings of one storey or section changed. */
function withShellOpenings(b: Shell, level: number, change: (o: ShellOpening, i: number) => ShellOpening): Shell {
  const mine = <T extends { openings: ShellOpening[] }>(s: T, k: number) => (k === level ? { ...s, openings: s.openings.map(change) } : s);
  if (b.kind === 'sections') return { ...b, sections: (b as Connected).sections.map(mine) } as Shell;
  const f = b as Footprint;
  return level ? { ...f, upper: f.upper.map((u, k) => mine(u, k + 1)) } : mine(f, 0);
}
function detailedShell(input: Shell): Shell {
  const b = validateBuilding(input as object) as unknown as Shell, changes: Change<Shell>[] = [], levels = levelsOf(b);
  levels.forEach((s, level) => {
    const metal = METAL.has(s.wallTexture), brick = BRICKS.has(s.wallTexture), masonry = MASONRY.has(s.wallTexture);
    s.openings.forEach((o, i) => {
      const set = (patch: Partial<ShellOpening>) => changes.push((q) => withShellOpenings(q, level, (p, k) => (k === i ? { ...p, ...patch } : p)));
      if (o.type === 'window') {
        if (!o.sash) set(windowFor(o, metal));
        if (brick) set({ frame: false });
        if (!metal) set({ ledge: true });
      } else if (o.leaf === 'panels') set({ leaf: 'six' });
      if (masonry && (!o.head || o.head === 'block')) set({ lintel: true, head: brick ? 'bricks' : 'keystone' });
      if (o.type === 'door' && o.leaf && o.leaf !== 'open' && masonry && (b.kind === 'sections' || !level)) set({ lintel: true, head: 'pediment', jambs: true });
    });
  });
  if (levels.every((s) => MASONRY.has(s.wallTexture))) changes.push((q) => ({ ...q, quoins: true }));
  if (b.kind === 'footprint') {
    if ((b as Footprint).upper.length) changes.push((q) => ({ ...q, bands: true }) as Shell);
    if ((b as Footprint).cornice === 'none') changes.push((q) => ({ ...q, cornice: 'moulded' }) as Shell);
  }
  const roofs = b.kind === 'sections' ? (b as Connected).sections.map((s) => s.roofType) : [(b as Footprint).roofShape];
  if (b.roofTexture === 'plain' && roofs.some((r) => r !== 'flat' && r !== 'dome')) changes.push((q) => ({ ...q, roofTexture: levels.every((s) => METAL.has(s.wallTexture)) ? 'metal' : 'tile' }));
  if (roofs.some((r) => r === 'hip' || r === 'gable')) changes.push((q) => ({ ...q, ridgeTiles: true }));
  if (roofs.includes('flat')) changes.push((q) => ({ ...q, felt: true }));
  return tried(b, changes);
}
function simpleShell(input: Shell): Shell {
  const b = validateBuilding(input as object) as unknown as Shell;
  let bare = { ...b, quoins: false, ridgeTiles: false, felt: false, roofTexture: 'plain', ...(b.kind === 'footprint' && { bands: false, cornice: 'none' }) } as Shell;
  const levels = levelsOf(b);
  // Panes need bars: one without either, until there is room for a frame.
  levels.forEach((_, level) => (bare = withShellOpenings(bare, level, ({ sash, head: _head, jambs: _jambs, ...o }) => ({ ...o, ...(sash && !o.frame && { across: 1, up: 1 }), ...((o.leaf === 'six' || o.leaf === 'fanlight') && { leaf: 'panels' }) }))));
  return tried(validateBuilding(bare as object) as unknown as Shell, levels.flatMap((s, level) => s.openings.flatMap((o, i) => (o.sash && !o.frame ? [(q: Shell) => withShellOpenings(q, level, (p, k) => (k === i ? { ...p, frame: true, across: o.across, up: o.up } : p))] : []))));
}

function detailedPit(input: Pit): Pit {
  const b = validateBuilding(input as object) as unknown as Pit;
  const set = (patch: Partial<PitModule>): Change<Pit> => (q) => ({ ...q, ...patch }) as Pit;
  return tried(b, [
    set({ door: 'windows' }), ...(b.panes === 2 ? [set({ panes: 3 }), set({ panes: 4 })] : []), set({ transom: true }), set({ lines: true }), set({ felt: true }), set({ ends: true }), set({ rear: true }), set({ units: true }),
    ...(b.kind === 'pitmodule' ? [set({ columns: true }), ...(b.deepen ? [] : [set({ deepen: 3 }), set({ deepen: 6 })])] : []),
  ]);
}
const simplePit = (input: Pit): Pit => {
  const b = validateBuilding(input as object) as unknown as Pit;
  const bare = { ...b, ...PIT_DETAIL_DEFAULTS, ...(b.door === 'windows' && { door: 'roller' }), ...(b.kind === 'pitmodule' && { columns: false }) } as Pit;
  // A name board on a deeper fascia may not fit the shallow one: it keeps its fascia then.
  return tried(bare, b.kind === 'pitmodule' ? [(q) => ({ ...q, deepen: 0 }) as Pit] : []);
};

/** The building with its finer details, as far as they fit. */
export function detailed(input: Building): Building {
  if (isPit(input)) return detailedPit(input as unknown as Pit) as unknown as Building;
  if (isShell(input)) return detailedShell(input as unknown as Shell) as unknown as Building;
  const b = validateBuilding(input) as Building;
  const changes: Change[] = [];
  storeysOf(b).forEach((s, level) => {
    const metal = METAL.has(s.wallTexture);
    s.openings.forEach((o, i) => {
      const set = (patch: Partial<BuildingOpening>) => changes.push((q) => withOpening(q, level, i, patch));
      const brick = BRICKS.has(s.wallTexture);
      if (o.type === 'window') {
        if (o.counter || o.flap) return;
        if (!o.sash) set(windowFor(o, metal));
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
  if (b.roof === 'flat' || b.upper.length) changes.push((q) => ({ ...q, flatFinish: true }), (q) => ({ ...q, roofKerb: q.roofKerb ?? Math.round(KERB.usual * (32 / ((q as { scale?: number }).scale ?? 32)) * 10) / 10 }));
  if (b.access === 'stairs') changes.push((q) => ({ ...q, openStairs: true }));
  b.rooflights.forEach((l, i) => l.bars || changes.push((q) => ({ ...q, rooflights: q.rooflights.map((m, k) => (k === i ? { ...m, bars: Math.max(1, Math.min(4, Math.round(m.width / 9) - 1)) } : m)) })));
  if (b.chimney) changes.push((q) => ({ ...q, chimney: { ...q.chimney!, brick: true, pots: Math.max(1, q.chimney!.pots ?? 0, Math.min(4, Math.floor(Math.max(q.chimney!.width, q.chimney!.depth) / 8))) } }));
  b.dormers.forEach((_, i) => changes.push((q) => ({ ...q, dormers: q.dormers.map((d, k) => (k === i ? { ...d, sash: d.sash ?? 'sash' } : d)) })));
  return tried(b, changes);
}

/** The building without its finer details: windows with a flat frame again, plain lintels, plain corners. */
export function simple(input: Building): Building {
  if (isPit(input)) return simplePit(input as unknown as Pit) as unknown as Building;
  if (isShell(input)) return simpleShell(input as unknown as Shell) as unknown as Building;
  const b = validateBuilding(input) as Building;
  const plain = (o: BuildingOpening): BuildingOpening => {
    const { sash, head: _head, jambs: _jambs, ...rest } = o;
    return { ...rest, ...(o.leaf === 'six' || o.leaf === 'fanlight' ? { leaf: 'panels' } : {}) } as BuildingOpening;
  };
  const chimney = b.chimney && { x: b.chimney.x, y: b.chimney.y, width: b.chimney.width, depth: b.chimney.depth, height: b.chimney.height };
  const bare = validateBuilding({
    ...b, quoins: false, bands: false, corniceStyle: 'plain', ridgeTiles: false, gableStones: false, felt: false, flatFinish: undefined, roofKerb: undefined, openStairs: false, chimney,
    rooflights: b.rooflights.map(({ bars: _bars, ...l }) => l),
    dormers: b.dormers.map(({ x, y, width, height }) => ({ x, y, width, height })),
    openings: b.openings.map(plain), upper: b.upper.map((u) => ({ ...u, openings: u.openings.map(plain) })),
  }) as Building;
  // A flat frame with its bars where a set-back window was, if there is room for one round it.
  return tried(bare, storeysOf(b).flatMap((s, level) => s.openings.flatMap((o, i) => (o.sash && !o.frame ? [(q: Building) => withOpening(q, level, i, { frame: true })] : []))));
}
