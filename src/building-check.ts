// The print check of a building kit in words: for the Print check fold of
// the Buildings page and for the kit's notes.
import { fmt } from './ui.ts';
import type { PartCheck } from './geometry/kit-check.ts';

/** What the check found in one part, sentence by sentence. */
export function checkSentences(p: PartCheck, names: ReadonlyMap<string, string>, thinnest: number): string[] {
  const out: string[] = [];
  if (p.thin)
    out.push('Has bits narrower than ' + fmt(thinnest) + ' mm, from ' + fmt(p.thin.from) + ' to ' + fmt(p.thin.to) + ' mm up as it prints: the printer may leave them out or make them weak.');
  if (p.air) out.push('Has an island that starts in mid-air ' + fmt(p.air.at) + ' mm up as it prints: it needs a support there.');
  if (p.hits?.length) out.push('Runs into ' + p.hits.map((id) => names.get(id) ?? id).join(', ') + ' when the kit is put together.');
  return out;
}

/** The whole check as the kit's notes give it. */
export function checkNotes(found: readonly PartCheck[], names: ReadonlyMap<string, string>, thinnest: number): string {
  const head = 'Print check (each part in layers as it lies on the plate, thinnest wall ' + fmt(thinnest) + ' mm):';
  if (!found.length) return head + '\n- Every part should print: nothing narrower, nothing that starts in mid-air, no parts that run into each other.';
  return head + '\n' + found.map((p) => '- ' + p.name + ': ' + checkSentences(p, names, thinnest).join(' ')).join('\n');
}
