// The settings of the Track Planner's right panel, in the style of Track Set:
// headed sections with pictures, switches and steppers. This file only draws
// them; planner-workspace.ts reads the fields and changes the layout.
import { esc, icon } from './ui.ts';
import { BARRIER_END_SHAPES, BARRIER_TYPES, SUPPORT_STYLES, type Barrier } from './planner-model.ts';
import { BORDER_STOPS, ROAD_SIDES, type BorderWish } from './planner-borders.ts';
import { KERB_EDGES } from './markings-controls.ts';
import { hasOffroad, isHill, DECK_TYPES,
  OFFROAD_CHOICES, type OffroadSettings } from './geometry/offroad.ts';
import { OFFROAD_SURFACES, offroadLimits, offroadSurface, withOffroadSurface } from './offroad-list.ts';
import { TEXTURE_CHOICES, TEXTURE_FITS, TEXTURE_LIMITS, TEXTURE_SIZES, type textureSettings } from './geometry/road-texture.ts';

/** The value a field shows: what was typed or chosen, or else what the section has. */
export type Shown = <T extends string | number | boolean>(key: string, now: T) => T;
type Options = readonly (readonly string[])[];

export const TABS = [
  ['section', 'Section', 'track'],
  ['height', 'Height', 'layers'],
  ['borders', 'Borders', 'move'],
  ['barriers', 'Barriers', 'trackside'],
  ['lines', 'Lines and kerbs', 'markings'],
  ['surface', 'Road surface', 'select'],
  ['offroad', 'Off-road', 'sweep'],
  ['over', 'Over the track', 'library'],
] as const;
export type Tab = (typeof TABS)[number][0];

export const btn = (key: string, label: string, symbol = '', style = '') =>
  '<button type="button" data-pl="' + key + '" class="' + style + '">' + (symbol ? icon(symbol) : '') + label + '</button>';
export const hint = (text: string) => '<p class="hint">' + text + '</p>';

export const sect = (title: string, body: string, { cls = '', note = '', warn = false, open = true } = {}) =>
  '<details class="sect ' + cls + '"' + (open ? ' open' : '') + '><summary><span>' + title + '</span>' +
  (note ? '<small' + (warn ? ' class="warn"' : '') + '>' + note + '</small>' : '') + icon('down') +
  '</summary><div class="details-body">' + body + '</div></details>';
export const more = (title: string, body: string) =>
  '<details class="more"><summary><span>' + title + '</span>' + icon('down') + '</summary><div class="details-body">' + body + '</div></details>';

export function num(key: string, label: string, value: unknown, unit = 'mm', { min, max, name = 'pl-' + key, disabled = false, placeholder = '' }: { min?: number; max?: number; name?: string; disabled?: boolean; placeholder?: string } = {}) {
  return (
    '<label class="field"><span>' + label + '</span><span class="input-wrap"><input type="number" step="any" name="' + name + '" data-pl-field="' + key + '"' +
    (min === undefined ? '' : ' min="' + min + '"') + (max === undefined ? '' : ' max="' + max + '"') +
    (placeholder ? ' placeholder="' + placeholder + '"' : '') + (disabled ? ' disabled' : '') + ' value="' + esc(String(value)) + '"><small>' + unit + '</small></span></label>'
  );
}
/** A choice. With the name of a set of pictures or words, it is drawn as buttons. */
export const choose = (key: string, label: string, options: Options, value: unknown, name = '') =>
  '<label class="field"><span>' + label + '</span><select data-pl-field="' + key + '"' + (name ? ' name="' + name + '"' : '') + '>' +
  options.map(([id, text]) => '<option value="' + esc(id) + '"' + (id === value ? ' selected' : '') + '>' + esc(text) + '</option>').join('') +
  '</select></label>';
export const flip = (key: string, label: string, on: boolean) =>
  '<label class="check"><input type="checkbox" data-pl-field="' + key + '"' + (on ? ' checked' : '') + '><span>' + label + '</span></label>';

const round = (n: number) => Number(n.toFixed(2));

/* ---------- Height ---------- */
export interface HeightNow {
  a: number;
  b: number;
  supports: number;
  style: string;
  peg: number[];
  ramp: boolean;
  /** More than one section: they all come to one height. */
  several: boolean;
  headroom: string;
}
export function heightTab(now: HeightNow, v: Shown) {
  const a = Number(v('a', now.a)),
    b = now.ramp && !now.several ? Number(v('b', now.b)) : a,
    lifted = a > 0 || b > 0;
  return (
    sect(
      'Lift',
      '<div data-lift-art>' + heightArt(a, b, Number(v('supports', now.supports))) + '</div>' +
        (now.ramp && !now.several
          ? num('a', 'At end A', a, 'mm', { min: 0, max: 500 }) + num('b', 'At end B', b, 'mm', { min: 0, max: 500 })
          : num('a', 'Height above the table', a, 'mm', { min: 0, max: 500 }) + (now.several ? '' : hint('This piece stays level. Use a straight for a ramp.'))) +
        hint('Measured under the road. Sections joined to it follow its height.'),
      { cls: 'pl-bridge' },
    ) +
    '<div data-lifted' + (lifted ? '' : ' hidden') + '>' +
    sect(
      'Supports',
      num('supports', 'How many', v('supports', now.supports), '', { min: 0, max: 32, name: 'supports' }) +
        choose('style', 'Kind', SUPPORT_STYLES, v('style', now.style), 'supportStyle') +
        '<div' + (v('style', now.style) === 'pegs' ? '' : ' hidden') + '>' +
        num('pegAcross', 'Peg width', v('pegAcross', now.peg[0]), 'mm', { min: 5, max: 100 }) +
        num('pegAlong', 'Peg length', v('pegAlong', now.peg[1]), 'mm', { min: 5, max: 100 }) +
        hint('Pegs stand in pairs, one under each edge of the road.') +
        '</div>',
    ) +
    '</div>' +
    now.headroom
  );
}
/** While a height is typed: the drawing, and the supports a raised section can have. */
export function liftShown(form: HTMLElement) {
  const value = (key: string) => form.querySelector<HTMLInputElement>('[data-pl-field="' + key + '"]')?.valueAsNumber;
  const a = value('a') || 0,
    b = value('b') ?? a,
    supports = value('supports') || 0;
  form.querySelector('[data-lift-art]')!.innerHTML = heightArt(a, b || 0, supports);
  form.querySelector<HTMLElement>('[data-lifted]')!.hidden = !(a > 0 || b > 0);
}
function heightArt(a: number, b: number, supports: number) {
  const y = (h: number) => 60 - Math.min(44, h * 0.5);
  const leg = (x: number) => {
    const top = y(a) + ((y(b) - y(a)) * (x - 20)) / 260 + 8;
    return '<rect x="' + (x - 9) + '" y="' + top + '" width="18" height="' + (70 - top) + '" fill="var(--warn)"/>';
  };
  return (
    '<svg class="pl-lift-art" viewBox="0 0 300 78" aria-hidden="true"><path d="M10 70H290" stroke="var(--muted)" stroke-dasharray="4 4"/>' +
    ((a || b) && supports > 0 ? (supports === 1 ? leg(150) : leg(60) + leg(240)) : '') +
    '<path d="M20 ' + y(a) + 'L280 ' + y(b) + 'v8L20 ' + (y(a) + 8) + 'z" fill="var(--d-track)"/><text x="20" y="' + (y(a) - 5) + '">A</text><text x="280" y="' + (y(b) - 5) + '" text-anchor="end">B</text></svg>'
  );
}

/* ---------- Borders ---------- */
const HOLDS: Options = [['none', 'Nothing (glue)'], ['tabs', 'Tabs'], ['clips', 'Clips'], ['both', 'Tabs and clips']];
export function bordersTab(now: BorderWish, v: Shown) {
  const side = v('borderSide', now.side);
  // The fields stay in the form when there is no border: a new one starts from them.
  const rest =
    sect(
      'Size and ends',
      num('borderWidth', 'Width', v('borderWidth', round(now.width)), 'mm', { min: 1, max: 500 }) +
        num('borderMiddle', 'In the middle of corners', v('borderMiddle', round(now.middle)), 'mm', { min: 1, max: 500 }) +
        choose('borderStop', 'Where a row of borders stops', BORDER_STOPS, v('borderStop', now.stop), 'borderStop') +
        hint('Borders that meet run on into each other. At an open end they stay square, ready for the next piece.'),
    ) +
    sect(
      'Joints',
      choose('borderMount', 'Border to road', HOLDS, v('borderMount', now.mount), 'borderMount') +
        choose('borderJoint', 'Border to border', HOLDS, v('borderJoint', now.joint), 'borderJoint'),
    );
  return (
    sect(
      'Side of the road',
      choose('borderSide', 'Seen from end A to end B', ROAD_SIDES, side, 'roadBorders') +
        hint(side === 'none' ? 'Choose a side to add a border. Its width and ends appear here.' : 'They stay on that side of the road through every corner.'),
      { cls: 'pl-borders' },
    ) + '<div' + (side === 'none' ? ' hidden' : '') + '>' + rest + '</div>'
  );
}

/* ---------- Barriers ---------- */
const BARRIER_ENDS: Options = [['none', 'Plain ends'], ['start', 'Sloped at end A'], ['finish', 'Sloped at end B'], ['both', 'Sloped at both ends']];
function barrierSide(side: 'left' | 'right', title: string, now: Barrier, v: Shown) {
  const k = (name: string) => side + name,
    kind = String(v(k('Kind'), String(now.kind)));
  const part = (on: boolean, html: string) => '<div' + (on ? '' : ' hidden') + '>' + html + '</div>';
  return sect(
    title,
    choose(k('Kind'), 'Kind', BARRIER_TYPES, kind, side + 'Barrier') +
      part(
        kind !== 'none',
        num(k('Rise'), 'Height above the road', v(k('Rise'), Number(now.rise)), 'mm', { min: 5, max: 100 }) +
          part(
            kind === 'board',
            flip(k('Fence'), 'Catch fence on top', v(k('Fence'), Boolean(now.fence))) +
              part(Boolean(v(k('Fence'), Boolean(now.fence))), num(k('FenceHeight'), 'Fence height', v(k('FenceHeight'), Number(now.fenceHeight)), 'mm', { min: 10, max: 250 })),
          ) +
          part(
            /rail/.test(kind),
            flip(k('StartPost'), 'Post at the start', v(k('StartPost'), Boolean(now.startPost))) +
              hint('A rail hangs on the post of the section before it. Give the first section of a row a post.'),
          ) +
          more(
            'Ends and shape',
            choose(k('Ends'), 'Where the row stops', BARRIER_ENDS, v(k('Ends'), String(now.ends))) +
              part(kind === 'barrier', choose(k('Shape'), 'Shape of a sloped end', BARRIER_END_SHAPES, v(k('Shape'), String(now.shape))) +
                num(k('Angle'), 'Face angle', v(k('Angle'), Number(now.angle)), '°', { min: 0, max: 45 })),
          ),
      ),
    { cls: 'pl-barriers' },
  );
}
export const barriersTab = (now: Record<'left' | 'right', Barrier>, v: Shown) =>
  barrierSide('left', 'Left side', now.left, v) +
  barrierSide('right', 'Right side', now.right, v) +
  '<div class="pl-more-actions">' + btn('barriers-swap', 'Swap left and right', 'reset', 'secondary') + '</div>';

/* ---------- Lines and kerbs ---------- */
export function linesTab(now: { lineRoad: string; lineBorder: string; kerbRoad: string; kerbBorder: string }, bordered: boolean, v: Shown) {
  return (
    sect('Edge lines on the road', choose('lineRoad', 'White line', ROAD_SIDES, v('lineRoad', now.lineRoad), 'roadLines'), { cls: 'pl-markings' }) +
    sect('Kerbs on the road', choose('kerbRoad', 'Red and white', ROAD_SIDES, v('kerbRoad', now.kerbRoad), 'roadKerbs') + hint('Line and kerb sizes come from the piece: set them in Track Set.')) +
    '<div' + (bordered ? '' : ' hidden') + '>' +
    sect(
      'On the borders',
      choose('lineBorder', 'White lines', ROAD_SIDES, v('lineBorder', now.lineBorder), 'borderLines') +
        choose('kerbBorder', 'Kerbs', KERB_EDGES, v('kerbBorder', now.kerbBorder), 'kerbEdge'),
    ) +
    '</div>' +
    (bordered ? '' : '<div class="pl-more-actions">' + hint('With borders, lines and kerbs can go on them too.') + btn('tab-borders', 'Add borders', 'move', 'secondary') + '</div>')
  );
}

/* ---------- Road surface ---------- */
export function surfaceTab(now: ReturnType<typeof textureSettings>, v: Shown) {
  const kind = v('texKind', now.roadTexture),
    size = v('texSize', now.textureSize),
    lim = (key: keyof typeof TEXTURE_LIMITS) => ({ min: TEXTURE_LIMITS[key][0], max: TEXTURE_LIMITS[key][1] });
  return (
    sect('Road', choose('texKind', 'Surface', TEXTURE_CHOICES as unknown as Options, kind, 'roadTexture'), { cls: 'pl-texture' }) +
    '<div' + (kind === 'none' ? ' hidden' : '') + '>' +
    sect(
      'Pattern',
      choose('texSize', 'Size', TEXTURE_SIZES as unknown as Options, size) +
        '<div' + (size === 'custom' ? '' : ' hidden') + '>' + num('texScale', 'Your own size', v('texScale', now.textureScale), '%', lim('textureScale')) + '</div>' +
        choose('texFit', 'Along the piece', TEXTURE_FITS as unknown as Options, v('texFit', now.textureFit), 'textureFit') +
        more('Joints', num('texJoint', 'Width', v('texJoint', now.textureJoint), 'mm', lim('textureJoint')) + num('texDepth', 'Depth', v('texDepth', now.textureDepth), 'mm', lim('textureDepth'))) +
        hint('The joints are cut into the road. A small pattern takes longer to build and makes a large file.'),
    ) +
    '</div>'
  );
}

/* ---------- Off-road ---------- */
export function offroadTab(now: OffroadSettings, v: Shown) {
  const surface = v('offKind', offroadSurface(now)),
    // Another surface starts from its own values, not from those of the last one.
    chosen = withOffroadSurface(now, surface), deck = DECK_TYPES.includes(chosen.offroadType),
    s = deck ? { ...chosen, offroadSlot: v('offSlot', chosen.offroadSlot) as string } : chosen,
    part = (on: boolean, html: string) => '<div' + (on ? '' : ' hidden') + '>' + html + '</div>';
  return (
    sect('Surface', choose('offKind', 'What it is', OFFROAD_SURFACES, surface) + (surface === 'none' ? hint('Dunes, rocks, mud, logs and more to drive over. Choose one to see its settings.') : ''), { cls: 'pl-offroad' }) +
    part(
      hasOffroad(s),
      sect(
        'Shape',
        part(deck, choose('offSlot', 'The slot', OFFROAD_CHOICES.offroadSlot, s.offroadSlot)) +
          part(!isHill(s), num('offHeight', 'Height above the road', v('offHeight', s.offroadHeight), 'mm', offroadLimits('offroadHeight'))) +
          part(
            isHill(s),
            num('offHill', 'How far the road rises', v('offHill', s.offroadHill), 'mm', offroadLimits('offroadHill')) +
              choose('offPart', 'From end A to end B', OFFROAD_CHOICES.offroadHillPart, v('offPart', s.offroadHillPart)),
          ) +
          num('offSeed', 'Shape number', v('offSeed', s.offroadSeed), '', offroadLimits('offroadSeed')) +
          hint(isHill(s) ? 'The road goes up with its slot. Only straights take it: corners among these sections stay as they are.' : 'Loose parts that lie on the road beside the slot. Another number gives another shape. Everything else is in Track Set.'),
      ) +
        sect('Printing', part(!isHill(s), choose('offHold', 'Held by', OFFROAD_CHOICES.offroadHold, v('offHold', s.offroadHold))) + choose('offPrint', 'How it prints', OFFROAD_CHOICES.offroadPrint, v('offPrint', s.offroadPrint))),
    )
  );
}
/** The settings the panel asks for, from those a section has. */
export function readOffroad(now: OffroadSettings, field: (key: string) => { value: string; valueAsNumber: number }): OffroadSettings {
  const chosen = withOffroadSurface(now, field('offKind').value), s = DECK_TYPES.includes(chosen.offroadType) ? { ...chosen, offroadSlot: field('offSlot').value } : chosen;
  if (!hasOffroad(s)) return s;
  return {
    ...s,
    ...(isHill(s)
      ? { offroadHill: field('offHill').valueAsNumber, offroadHillPart: field('offPart').value }
      : { offroadHeight: field('offHeight').valueAsNumber, offroadHold: field('offHold').value }),
    offroadSeed: field('offSeed').valueAsNumber,
    offroadPrint: field('offPrint').value,
  };
}
