// Editing operations shared by the wall canvas and its accessible numeric controls.
import { validateBuilding, OPENING_DEFAULTS, wallLength } from './geometry/building.ts';
import { sectionPositions, sectionWalls, type Attached } from './geometry/connected-building.ts';
import { footprintStoreys, storeyWalls, type Courtyard, type Footprint } from './geometry/footprint-building.ts';
import type { Dressing } from './geometry/window-dressing.ts';
import type { Ring } from './types.ts';

/** A window or door, as the editor changes it. */
export interface EditOpening extends Dressing {
  wall: string;
  type: string;
  at: number;
  width: number;
  height: number;
  sill: number;
  frame?: boolean;
  shape?: string;
  ledge?: boolean;
  lintel?: boolean;
  shutters?: boolean;
  leaf?: string;
  swing?: boolean;
  /** A box building's: a set-back window, what stands over it, a door's pilasters. */
  sash?: string;
  head?: string;
  jambs?: boolean;
  awning?: number;
  /** A framed window's panes across and up. */
  across?: number;
  up?: number;
  /** How many windows stand in its one frame; what a door is opened by. */
  group?: number;
  handle?: string;
}
/** A line of lettering on a wall: its middle at `at` along it and `up` above the floor. */
export interface EditLettering {
  wall: string;
  at: number;
  up: number;
  height: number;
  text: string;
}
/** A storey, an upper storey or a section: what the editor reads of it. */
export interface EditStorey {
  openings: EditOpening[];
  height: number;
  width: number;
  depth: number;
  lettering?: EditLettering[];
  /** A section's: where it attaches to its parent. */
  parent?: string | null;
  side?: string;
  offset?: number;
}
/** A wall of a storey, as the editor lists it. */
export interface EditWall {
  id: string;
  name: string;
  length: number;
}
/**
 * A building being edited, as validateBuilding() checks it: its ground storey's fields, and
 * the upper storeys (a garage) or the sections (a connected building) of its kind, and
 * a shaped building's outline.
 */
export interface EditBuilding extends EditStorey {
  kind: string;
  shape: string;
  wing: number;
  points?: Ring | null;
  courtyards?: Courtyard[];
  upper: EditStorey[];
  sections: (EditStorey & Attached)[];
}

export const editStorey = (b: EditBuilding, level: number) => b.kind === 'sections' ? b.sections[level] : level ? b.upper[level - 1] : b;
export const patchStorey = (b: EditBuilding, level: number, patch: object) => b.kind === 'sections' ? { ...b, sections: b.sections.map((s,i) => i === level ? { ...s, ...patch } : s) } : level ? { ...b, upper: b.upper.map((s, i) => i === level - 1 ? { ...s, ...patch } : s) } : { ...b, ...patch };
export function editWalls(b: EditBuilding, level = 0): EditWall[] {
  if (b.kind === 'sections') return sectionWalls(sectionPositions(b)[level]);
  // A shaped building's walls on the storey: a jettied one's stand out, a little longer.
  // Of kind 'footprint', a shaped building as checked.
  if (b.kind === 'footprint') return storeyWalls(b as unknown as Footprint, footprintStoreys(b as unknown as Footprint)[level]).map((w: EditWall) => ({ id: w.id, name: w.name, length: w.length }));
  const s = editStorey(b, level);
  return ['front', 'left', 'back', 'right'].map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), length: wallLength(s, id) }));
}
export function changeOpening(b: EditBuilding, level: number, index: number, patch: object) {
  const s = editStorey(b, level);
  if (!s?.openings[index]) throw Error('Select a window or door first.');
  const openings = s.openings.map((o, i) => i === index ? { ...o, ...patch } : o);
  return validateBuilding(patchStorey(b, level, { openings }));
}
export function repeatOpening(b: EditBuilding, level: number, index: number, count: number, gap: number) {
  if (!Number.isInteger(count) || count < 2 || count > 16 || !Number.isFinite(gap) || gap < 6) throw Error('Use 2–16 openings and at least 6 mm between them.');
  const s = editStorey(b, level), o = s.openings[index];
  if (!o) throw Error('Select the first window or door in the row.');
  const copies = Array.from({ length: count - 1 }, (_, i) => ({ ...o, at: o.at + (i + 1) * (o.width + gap) }));
  return validateBuilding(patchStorey(b, level, { openings: [...s.openings, ...copies] }));
}
export function alignOpenings(b: EditBuilding, level: number, wall: string, edge: string) {
  const s = editStorey(b, level), windows = s.openings.filter(o => o.wall === wall && o.type === 'window');
  if (windows.length < 2) throw Error('This wall needs at least two windows to align.');
  const target = edge === 'top' ? Math.max(...windows.map(o => o.sill + o.height)) : Math.min(...windows.map(o => o.sill));
  return validateBuilding(patchStorey(b, level, { openings: s.openings.map(o => o.wall === wall && o.type === 'window' ? { ...o, sill: edge === 'top' ? target - o.height : target } : o) }));
}
export function placeOpening(b: EditBuilding, level: number, wall: string, type = 'window') {
  const s = editStorey(b, level), length = editWalls(b, level).find(w => w.id === wall)?.length;
  if (!length) throw Error('Select a wall first.');
  const o = ['footprint','sections'].includes(b.kind) ? { type, wall, width: type === 'door' ? 28 : 40, height: type === 'door' ? 48 : 30, sill: type === 'door' ? 0 : 20 } : { ...OPENING_DEFAULTS[type as 'window' | 'door'], wall };
  if (o.type === 'window') o.sill = Math.max(0, Math.min(o.sill, s.height - o.height - 6));
  // On a short wall, a narrower one: down to 10 mm wide.
  for (const width of [o.width, 30, 20, 14, 10].filter((w, i) => !i || w < o.width))
    for (let at = width / 2 + 9; at <= length - width / 2 - 9; at++) {
      try { return validateBuilding(patchStorey(b, level, { openings: [...s.openings, { ...o, width, at }] })); } catch { /* Try the next millimetre. */ }
    }
  throw Error('There is no room for this opening. Enlarge the wall or move an existing opening.');
}

export function createBuildingHistory<T>(initial: T, limit = 60) {
  let states = [structuredClone(initial)], position = 0;
  return {
    get canUndo() { return position > 0; },
    get canRedo() { return position + 1 < states.length; },
    commit(value: T) {
      if (JSON.stringify(value) === JSON.stringify(states[position])) return;
      states.splice(position + 1);
      states.push(structuredClone(value));
      if (states.length > limit) states.shift();
      position = states.length - 1;
    },
    /** What belongs to the step just made: it takes its place, without a step of its own. */
    amend(value: T, same: (now: T) => boolean) { if (position > 0 && same(states[position])) states[position] = structuredClone(value); },
    undo() { if (position > 0) position--; return structuredClone(states[position]); },
    redo() { if (position + 1 < states.length) position++; return structuredClone(states[position]); },
    reset(value: T) { states = [structuredClone(value)]; position = 0; },
  };
}

// Several windows and doors of one wall at once: indices into the storey's openings.
function chosenOn(b: EditBuilding, level: number, indices: number[]) {
  const s = editStorey(b, level), list = [...new Set(indices)].map((i): [number, EditOpening] => [i, s.openings[i]]);
  if (!list.length || list.some(([, o]) => !o)) throw Error('Select one or more windows or doors first.');
  const wall = list[0][1].wall;
  if (list.some(([, o]) => o.wall !== wall)) throw Error('Select windows and doors of one wall.');
  // An opening stands on one of its storey's walls.
  const length = editWalls(b, level).find((w) => w.id === wall)!.length;
  return { s, list, wall, length };
}
const round = (n: number) => Math.round(n * 1e6) / 1e6;
/** A copy of each, mirrored about the middle of the wall; one already there, or in the middle, is not copied. */
export function mirrorOpenings(b: EditBuilding, level: number, indices: number[]) {
  const { s, list, length } = chosenOn(b, level, indices);
  const copies: EditOpening[] = [];
  for (const [, o] of list) {
    const at = round(length - o.at);
    const there = (p: EditOpening) => p.wall === o.wall && p.type === o.type && Math.abs(p.at - at) < 1 && Math.abs(p.sill - o.sill) < 1;
    if (Math.abs(at - o.at) < 1 || s.openings.some(there) || copies.some(there)) continue;
    copies.push({ ...o, at });
  }
  if (!copies.length) throw Error('They are mirrored already.');
  return validateBuilding(patchStorey(b, level, { openings: [...s.openings, ...copies] }));
}
/** Spread along the wall in their order, the gaps between them and at the two ends all the same. */
export function spaceOpenings(b: EditBuilding, level: number, indices: number[]) {
  const { s, list, length } = chosenOn(b, level, indices);
  const sorted = [...list].sort((p, q) => p[1].at - q[1].at);
  const gap = (length - sorted.reduce((sum, [, o]) => sum + o.width, 0)) / (sorted.length + 1);
  if (gap <= 0) throw Error('They are wider together than the wall.');
  const at = new Map<number, number>();
  let u = 0;
  for (const [i, o] of sorted) {
    u += gap;
    at.set(i, round(u + o.width / 2));
    u += o.width;
  }
  return validateBuilding(patchStorey(b, level, { openings: s.openings.map((o, i) => (at.has(i) ? { ...o, at: at.get(i) } : o)) }));
}
/** Moved together so they stand in the middle of the wall. */
export function centreOpenings(b: EditBuilding, level: number, indices: number[]) {
  const { s, list, length } = chosenOn(b, level, indices);
  const lo = Math.min(...list.map(([, o]) => o.at - o.width / 2)), hi = Math.max(...list.map(([, o]) => o.at + o.width / 2));
  const by = length / 2 - (lo + hi) / 2, chosen = new Set(list.map(([i]) => i));
  return validateBuilding(patchStorey(b, level, { openings: s.openings.map((o, i) => (chosen.has(i) ? { ...o, at: round(o.at + by) } : o)) }));
}
/** Moved together, along the wall and up it. */
export function moveOpenings(b: EditBuilding, level: number, indices: number[], along: number, up = 0) {
  const { s, list } = chosenOn(b, level, indices), chosen = new Set(list.map(([i]) => i));
  return validateBuilding(patchStorey(b, level, { openings: s.openings.map((o, i) => (chosen.has(i) ? { ...o, at: round(o.at + along), ...(o.type === 'window' && { sill: round(o.sill + up) }) } : o)) }));
}
/** A copy of each on another wall, as far from its middle as they are from the middle of theirs. */
export function copyOpenings(b: EditBuilding, level: number, indices: number[], to: string) {
  const { s, list, wall, length } = chosenOn(b, level, indices);
  const target = editWalls(b, level).find((w) => w.id === to);
  if (!target) throw Error('Choose the wall to copy them to.');
  if (to === wall) throw Error('Choose another wall to copy them to.');
  const copies = list.map(([, o]) => ({ ...o, wall: to, at: round(o.at - length / 2 + target.length / 2) }));
  return validateBuilding(patchStorey(b, level, { openings: [...s.openings, ...copies] }));
}
/** All of them gone. */
export function removeOpenings(b: EditBuilding, level: number, indices: number[]) {
  const { s, list } = chosenOn(b, level, indices), chosen = new Set(list.map(([i]) => i));
  return validateBuilding(patchStorey(b, level, { openings: s.openings.filter((_, i) => !chosen.has(i)) }));
}
