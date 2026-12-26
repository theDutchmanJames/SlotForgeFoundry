// The fields of what is put on the walls of a box building: rows of brick,
// painted adverts and climbing plants, a list of each. The page draws them,
// reads them and says when.
import { WALL_NAMES, WALLS } from './geometry/building.ts';
import { BAND_PAINTS, BAND_STYLES, BRICK_BANDS, type BrickBand } from './geometry/brick-bands.ts';
import { CLIMBER_KINDS, CLIMBER_ROOTS, CLIMBERS, type Climber } from './geometry/climbers.ts';
import { ADVERTS, SIGN_BORDERS, SIGN_PAINTS, type Advert } from './geometry/painted-adverts.ts';
import { LETTERING } from './geometry/lettering.ts';
import { paintMenu } from './geometry/wall-paints.ts';

export interface FieldHelp {
  field: (name: string, label: string, value: unknown, limits: readonly unknown[], unit?: string) => string;
  icon: (name: string) => string;
  esc: (text: string) => string;
}
const pick = (esc: FieldHelp['esc'], name: string, label: string, list: readonly (readonly string[])[], value: string) =>
  `<label class="bd-row field"><span>${label}</span><select name="${name}">${list.map(([id, text]) => `<option value="${id}"${id === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
const onWalls = WALLS.map((w) => [w, WALL_NAMES[w] + ' wall'] as const);
const headOf = (h: FieldHelp, what: string, key: string, i: number) =>
  `<div class="bd-sub">${what} ${i + 1}<button type="button" class="bd-remove" data-bd-remove-dress="${key}:${i}" title="Remove" aria-label="Remove ${what.toLowerCase()} ${i + 1}">${h.icon('close')}</button></div>`;
const sides = (...fields: string[]) => `<div class="bd-sides">${fields.join('')}</div>`;

export function brickBandRows(h: FieldHelp, list: readonly BrickBand[], height: number): string {
  return list.map((q, i) => headOf(h, 'Brick band', 'brickBands', i) +
    pick(h.esc, 'bb-wall-' + i, 'On', [['all', 'All walls'], ...onWalls], q.wall) + pick(h.esc, 'bb-style-' + i, 'Laid', BAND_STYLES, q.style) +
    pick(h.esc, 'bb-colour-' + i, 'Colour', [...(q.style === 'colour' ? [] : [['same', 'As the wall'] as const]), ...paintMenu(BAND_PAINTS)], q.colour) +
    sides(h.field('bb-from-' + i, 'Up from the floor', q.from, [0, height]), h.field('bb-rows-' + i, 'Rows high', q.rows, BRICK_BANDS.rows, '')) +
    h.field('bb-every-' + i, 'Again every so many rows, 0 for once', q.every, [0, BRICK_BANDS.every[1]], '')).join('');
}
export function advertRows(h: FieldHelp, list: readonly Advert[], length: (wall: string) => number, height: number): string {
  const text = (i: number, n: number, value: string) => `<label class="bd-row field"><span>${['First', 'Second', 'Third'][n]} line</span><input name="ad-line${n}-${i}" maxlength="${LETTERING.longest}" value="${h.esc(value).replace(/"/g, '&quot;')}"${n ? ' placeholder="None"' : ''}></label>`;
  return list.map((a, i) => headOf(h, 'Painted advert', 'adverts', i) +
    pick(h.esc, 'ad-wall-' + i, 'On the', onWalls, a.wall) + Array.from({ length: ADVERTS.lines }, (_, n) => text(i, n, a.lines[n] ?? '')).join('') +
    pick(h.esc, 'ad-ground-' + i, 'Background', paintMenu(SIGN_PAINTS), a.ground) + pick(h.esc, 'ad-ink-' + i, 'Letters', paintMenu(SIGN_PAINTS), a.ink) + pick(h.esc, 'ad-border-' + i, 'Border', SIGN_BORDERS, a.border) +
    `<label class="bd-check check"><input type="checkbox" name="ad-cut-${i}"${a.cut ? ' checked' : ''}><span>Letters sunk, not raised</span></label>` +
    sides(h.field('ad-start-' + i, 'From the left end', a.start, [0, length(a.wall)]), h.field('ad-end-' + i, 'As far as', a.end, [0, length(a.wall)]), h.field('ad-from-' + i, 'Up from the floor', a.from, [0, height]), h.field('ad-to-' + i, 'Up to', a.to, [0, height])) +
    h.field('ad-wear-' + i, 'Worn away', a.wear, [0, 100], '%') + (a.wear ? h.field('ad-number-' + i, 'Another pattern', a.number, ADVERTS.number, '') : '')).join('');
}
export function climberRows(h: FieldHelp, list: readonly Climber[], length: (wall: string) => number, high: number): string {
  return list.map((c, i) => headOf(h, 'Climbing plant', 'climbers', i) +
    pick(h.esc, 'cl-wall-' + i, 'On the', onWalls, c.wall) + pick(h.esc, 'cl-kind-' + i, 'Plant', CLIMBER_KINDS, c.kind) + pick(h.esc, 'cl-root-' + i, 'Grows from', CLIMBER_ROOTS, c.root) +
    (c.root === 'ground' ? h.field('cl-at-' + i, 'Stem from the left end', c.at, [0, length(c.wall)]) : '') +
    sides(h.field('cl-width-' + i, 'Spreads', c.width, [CLIMBERS.least, length(c.wall)]), h.field('cl-height-' + i, 'Climbs', c.height, [CLIMBERS.least, high])) +
    h.field('cl-coverage-' + i, 'Covered in leaves', c.coverage, CLIMBERS.coverage, '%') + h.field('cl-number-' + i, 'Another shape', c.number, CLIMBERS.number, '')).join('');
}

// any: the elements of the page's form, by name.
type Elements = any;
const num = (e: Elements, name: string, was: number) => (e[name] ? (e[name].value === '' ? NaN : Number(e[name].value)) : was);
/** The lists as the fields have them now; an entry not drawn stays as it is. */
export const readBrickBands = (e: Elements, list: readonly BrickBand[]): BrickBand[] => list.map((q, i) => {
  if (!e['bb-wall-' + i]) return q;
  const style = e['bb-style-' + i].value, colour = e['bb-colour-' + i].value;
  // Laid flat it only shows in another colour: its colour is one of those from then on.
  return { wall: e['bb-wall-' + i].value, style, colour: style === 'colour' && colour === 'same' ? 'buff' : colour, from: num(e, 'bb-from-' + i, q.from), rows: num(e, 'bb-rows-' + i, q.rows), every: num(e, 'bb-every-' + i, q.every) };
});
export const readAdverts = (e: Elements, list: readonly Advert[]): Advert[] => list.map((a, i) => {
  const n = (key: 'start' | 'end' | 'from' | 'to' | 'wear' | 'number') => num(e, 'ad-' + key + '-' + i, a[key]);
  return e['ad-wall-' + i] ? { wall: e['ad-wall-' + i].value, lines: [0, 1, 2].map((k) => e['ad-line' + k + '-' + i].value), ground: e['ad-ground-' + i].value, ink: e['ad-ink-' + i].value, border: e['ad-border-' + i].value, cut: e['ad-cut-' + i].checked, start: n('start'), end: n('end'), from: n('from'), to: n('to'), wear: n('wear'), number: n('number') } : a;
});
export const readClimbers = (e: Elements, list: readonly Climber[]): Climber[] => list.map((c, i) => {
  const n = (key: 'at' | 'width' | 'height' | 'coverage' | 'number') => num(e, 'cl-' + key + '-' + i, c[key]);
  return e['cl-wall-' + i] ? { wall: e['cl-wall-' + i].value, kind: e['cl-kind-' + i].value, root: e['cl-root-' + i].value, at: n('at') || (e['cl-at-' + i] ? n('at') : c.width / 2), width: n('width'), height: n('height'), coverage: n('coverage'), number: n('number') } : c;
});
/** The fields that others wait for: the lists are drawn again after one of them. */
export const REDRAWS = /^(bb-style|ad-wear|cl-root|ad-wall|cl-wall)-/;
