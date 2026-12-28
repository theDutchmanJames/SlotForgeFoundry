// The broken pieces of a shaped or a connected building on the Buildings page:
// those of the storey or the section chosen, and a place for a new one.
import { editStorey, editWalls, patchStorey } from './building-edit.ts';
import { validateBuilding } from './geometry/building.ts';
import { connectedKept, type Connected } from './geometry/connected-building.ts';
import { footprintKept, type Footprint } from './geometry/footprint-building.ts';
import { withBuilding } from './geometry/thickness.ts';
import { SHELL_BREAKS, type ShellBreak } from './geometry/shell-breaks.ts';
import { NEW_BREAK } from './geometry/wall-breaks.ts';

// any: a building as edited, checked by validateBuilding().
type Edited = any;
export const damageOf = (b: Edited, level: number): ShellBreak[] => (editStorey(b, level) as { damage?: ShellBreak[] } | undefined)?.damage ?? [];
export const withDamage = (b: Edited, level: number, damage: readonly ShellBreak[]): Edited => patchStorey(b, level, { damage });
/** The breaks as the form has them; `have` where a field is not there. */
export function readShellBreaks(e: Record<string, HTMLInputElement | undefined>, have: readonly ShellBreak[]): ShellBreak[] {
  return have.map((d, i) => {
    const num = (key: string) => { const v = e['br-' + key + '-' + i]?.value; return v === undefined || v === '' ? NaN : Number(v); };
    if (!e['br-wall-' + i]) return d;
    return { wall: e['br-wall-' + i]!.value, at: num('at'), width: num('w'), depth: num('d'), kind: e['br-kind-' + i]!.value as ShellBreak['kind'], above: num('above'), edge: e['br-edge-' + i]!.value as ShellBreak['edge'], skin: num('skin'), rubble: num('rubble'), number: num('number') };
  });
}
/** The building with one broken piece more where one fits, the largest first; null with no room for any. */
export function addShellBreak(b: Edited, level: number): Edited | null {
  const have = damageOf(b, level), s = editStorey(b, level) as { height: number }, k = 32 / (b.scale ?? 32), room = 4 * k;
  if (have.length >= SHELL_BREAKS.most) throw Error('A storey or a section has at most ' + SHELL_BREAKS.most + ' broken pieces.');
  // Clear of openings and of the sections against the wall, as the builder keeps it.
  const whole = (id: string) => withBuilding(b, () => (b.kind === 'sections' ? connectedKept(b as Connected, level, id) : footprintKept(b as Footprint, level, id)));
  const mine = (id: string) => [...whole(id).map(([x0, z0, x1, z1]) => [x0, x1, z0, z1]), ...have.filter((d) => d.wall === id).map((d) => [d.at - d.width / 2, d.at + d.width / 2, d.above, d.above + d.depth])];
  const walls = editWalls(b, level).map((w) => ({ ...w, taken: mine(w.id) }));
  for (const share of [0.45, 1 / 3, 1 / 5])
    for (const w of walls)
      for (const f of [0.5, 0.3, 0.7, 0.2, 0.8]) {
        const width = Math.round(Math.min(90 * k, Math.max(10 * k, w.length * share))), depth = Math.max(Math.round(10 * k), Math.round(s.height * share * 1.2)), at = Math.round(w.length * f), above = Math.round(s.height * 0.15);
        if (w.taken.some(([x0, x1, z0, z1]) => x0 - room < at + width / 2 && x1 + room > at - width / 2 && z0 - room < above + depth && z1 + room > above)) continue;
        for (const skin of [Math.round(NEW_BREAK.skin * k), 0])
          try {
            const next = withDamage(b, level, [...have, { ...NEW_BREAK, wall: w.id, at, width, depth, kind: 'hole', above, skin }]);
            validateBuilding(next);
            return next;
          } catch {
            // Not here: the next place.
          }
      }
  return null;
}
