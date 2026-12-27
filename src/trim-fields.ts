// The Trim strips card: the strips and panels on the walls of the storey or
// the part chosen, for box, shaped and connected buildings alike. The page
// draws the rows, reads them and says when. No DOM beyond the form's fields.
import { editStorey, editWalls, patchStorey, type EditBuilding } from './building-edit.ts';
import { validateBuilding } from './geometry/building.ts';
import { NEXT_TRIMS, TRIMS, TRIM_PAINTS, TRIM_PLACES, freshTrim, type TrimStrip } from './geometry/trim-strips.ts';
import { paintMenu } from './geometry/wall-paints.ts';
import type { FieldHelp } from './wall-dress-fields.ts';

// any: a building as the page has it, checked by validateBuilding().
type Edited = any;
export const trimsOf = (b: Edited, level: number): TrimStrip[] => (editStorey(b as EditBuilding, level) as { trims?: TrimStrip[] } | undefined)?.trims ?? [];

const COLOURS = [['trim', 'As the trim'], ...paintMenu(TRIM_PAINTS)] as const;
export function trimRows(h: FieldHelp, b: Edited, level: number): string {
  const walls = editWalls(b, level), H = editStorey(b, level).height, L = Math.max(...walls.map((w) => w.length)), k = 32 / (b.scale ?? 32);
  const pick = (name: string, label: string, list: readonly (readonly string[])[], value: string) => `<label class="bd-row field"><span>${label}</span><select name="${name}">${list.map(([id, text]) => `<option value="${h.esc(id)}"${id === value ? ' selected' : ''}>${h.esc(text)}</option>`).join('')}</select></label>`;
  return trimsOf(b, level).map((q, i) => {
    const panel = q.place === 'panel', sides = (...fields: string[]) => `<div class="bd-sides">${fields.join('')}</div>`;
    return `<div class="bd-sub">Trim strip ${i + 1}<button type="button" class="bd-remove" data-bd-remove-trim="${i}" title="Remove" aria-label="Remove trim strip ${i + 1}">${h.icon('close')}</button></div>` +
      pick('ts-place-' + i, 'Where', TRIM_PLACES, q.place) + pick('ts-wall-' + i, 'On', [['all', 'All walls'], ...walls.map((w) => [w.id, w.name] as const)], q.wall) +
      pick('ts-colour-' + i, panel ? 'Colour of the rim' : 'Colour', COLOURS, q.colour) + (panel ? pick('ts-field-' + i, 'Colour inside', [['wall', 'As the wall'], ...COLOURS], q.field) : '') +
      h.field('ts-high-' + i, panel ? 'Rim wide' : 'Strip high', q.high, (panel ? TRIMS.rim : TRIMS.high).map((v) => Math.round(v * k * 10) / 10)) +
      (q.place === 'height' ? h.field('ts-from-' + i, 'Up from the floor', q.from, [0, H]) : '') +
      (panel ? sides(h.field('ts-start-' + i, 'From the left end', q.start, [0, L]), h.field('ts-end-' + i, 'As far as', q.end, [0, L]), h.field('ts-from-' + i, 'Up from the floor', q.from, [0, H]), h.field('ts-to-' + i, 'Up to', q.to, [0, H])) + h.field('ts-clock-' + i, 'Clock in the middle, 0 for none', q.clock, [0, H]) : '');
  }).join('');
}
/** What the rows are drawn for: drawn again when this is no longer it. */
export const trimSignature = (b: Edited, level: number) => JSON.stringify([b.kind, level, b.scale, editWalls(b, level).map((w) => [w.id, Math.round(w.length)]), trimsOf(b, level)]);
/** The strips as the fields have them. */
// any: the elements of the page's form, by name.
export const readTrims = (e: any, list: readonly TrimStrip[]): TrimStrip[] => list.map((q, i) => {
  if (!e['ts-place-' + i]) return q;
  const num = (key: 'high' | 'from' | 'to' | 'start' | 'end' | 'clock') => { const f = e['ts-' + key + '-' + i]; return f ? (f.value === '' ? NaN : Number(f.value)) : q[key]; };
  const next = { wall: e['ts-wall-' + i].value, place: e['ts-place-' + i].value, colour: e['ts-colour-' + i].value, field: e['ts-field-' + i]?.value ?? q.field, high: num('high'), from: num('from'), to: num('to'), start: num('start'), end: num('end'), clock: num('clock') };
  return next;
});
/** The building with these strips on one of its levels. */
export const withTrims = (b: Edited, level: number, trims: readonly TrimStrip[]): Edited => { const next = patchStorey(b, level, { trims }); return next; };

const half = (v: number) => Math.round(v * 2) / 2;
/** Panels to try on the walls of a level: round the small windows of a wall together, or in the free middle of one, with a clock where there is room. */
export function panelPlaces(b: Edited, level: number, walls?: readonly string[]): Partial<TrimStrip>[] {
  const s = editStorey(b, level), k = 32 / (b.scale ?? 32), out: Partial<TrimStrip>[] = [], high = Math.max(1, half(1.8 * k));
  for (const w of editWalls(b, level)) {
    if (walls && !walls.includes(w.id)) continue;
    const windows = s.openings.filter((o) => o.wall === w.id && o.type === 'window');
    if (windows.length) for (const room of [7, 5, 3]) {
      const m = room * k + high, box = [Math.min(...windows.map((o) => o.at - o.width / 2)) - m, Math.min(...windows.map((o) => o.sill)) - m, Math.max(...windows.map((o) => o.at + o.width / 2)) + m, Math.max(...windows.map((o) => o.sill + o.height)) + m];
      out.push({ wall: w.id, start: Math.max(0.5, half(box[0])), end: Math.min(half(w.length) - 0.5, half(box[2])), from: Math.max(0.5, half(box[1])), to: Math.min(half(s.height) - 0.5, half(box[3])), high });
    }
    for (const share of [0.5, 0.2, 0.8, 0.35, 0.65]) for (const big of [0.6, 0.42, 0.3]) {
      const wide = Math.min(w.length * 0.8, s.height * big), at = Math.max(wide / 2 + 2 * k, Math.min(w.length - wide / 2 - 2 * k, w.length * share)), mid = s.height * 0.62, clock = Math.floor(wide - 2 * high - 3 * k);
      if (clock >= 10 * k) out.push({ wall: w.id, start: half(at - wide / 2), end: half(at + wide / 2), from: half(mid - wide / 2), to: half(mid + wide / 2), high, clock });
    }
  }
  return out;
}
/** One more strip on a level: the next that is not there yet and has room; throws when none has. */
export function addTrim(b: Edited, level: number): Edited {
  const have = trimsOf(b, level), k = 32 / (b.scale ?? 32);
  if (have.length >= TRIMS.most) throw Error('A storey has at most ' + TRIMS.most + ' trim strips.');
  const order = [...NEXT_TRIMS].sort((p, q) => have.filter((t) => t.place === p.place).length - have.filter((t) => t.place === q.place).length);
  let why = '';
  for (const q of order) {
    const tries: Partial<TrimStrip>[] = q.place === 'panel' ? panelPlaces(b, level) : q.place === 'height' ? [0.5, 0.75, 0.3].map((f) => ({ from: half(editStorey(b, level).height * f) })) : [{}];
    for (const more of tries)
      try {
        return validateBuilding(withTrims(b, level, [...have, freshTrim({ ...q, high: Math.max(1, half((q.high ?? 4) * k)), ...more })]));
      } catch (error) {
        why ||= (error as Error).message;
      }
  }
  throw Error(why);
}
