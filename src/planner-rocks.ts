// The rocks in the Track Planner: their part of the left list, the settings of
// a rock and its levels on the right, and the map and notes that go with their
// print files. The rock itself is made in geometry/rocks.ts.
import { esc, icon } from './ui.ts';
import { btn, hint, num, sect } from './planner-panel.ts';
import { filamentText, panelTabs, removeRow, usualInfill } from './planner-ground.ts';
import { picture } from './panel-pictures.ts';
import { FLOOR_MATERIALS, type PartPaint } from './building-colours.ts';
import { ROCK_FACES } from './geometry/rock-shapes.ts';
import { LEVEL_DEFAULTS, LEVEL_LIMITS, MAX_LEVELS, ROCK_DEFAULTS, ROCK_LIMITS, ROCK_STONES, checkRock, type Rock, type RockLevel, type RockPlan } from './geometry/rocks.ts';
import type { Ring, Vec2 } from './types.ts';

const PREFIX = 'r-';
const round = (n: number, d = 1) => Number(n.toFixed(d));
export const isRockField = (field: string | undefined) => !!field?.startsWith(PREFIX);

/** Ready-made rock faces: what a click sets of a level. Its outline stays. */
export const ROCK_LOOKS: readonly { id: string; name: string; about: string; set: Partial<RockLevel> }[] = Object.freeze([
  { id: 'terrace', name: 'Grass terrace', about: 'Blocks, flat on top', set: { face: 'blocks', height: 35, steep: 84, steps: 1, block: 20, broken: 0.8, flat: true, rim: 0, rimHeight: 3, loose: 8 } },
  { id: 'ledges', name: 'Rock ledges', about: 'Up in steps', set: { face: 'blocks', height: 70, steep: 82, steps: 3, ledge: 16, block: 20, broken: 0.9, flat: false, loose: 10 } },
  { id: 'crag', name: 'Crag', about: 'Tall and jagged', set: { face: 'crags', height: 90, steep: 78, steps: 1, block: 24, broken: 1, flat: false, loose: 12 } },
  { id: 'layers', name: 'Layered cliff', about: 'Thin beds of stone', set: { face: 'slabs', height: 45, steep: 80, steps: 1, block: 24, broken: 0.8, flat: true, rim: 0, rimHeight: 0, loose: 8 } },
  { id: 'boulders', name: 'Boulders', about: 'A heap of round stones', set: { face: 'stones', height: 35, steep: 55, steps: 1, block: 24, broken: 0.7, flat: false, loose: 12 } },
  { id: 'hill', name: 'Grass hill', about: 'A smooth slope', set: { face: 'smooth', height: 35, steep: 40, steps: 1, block: 22, broken: 0.6, flat: false, loose: 0 } },
]);
// The measurements that grow with the scale of a rock.
const SIZES = ['height', 'ledge', 'block', 'rim', 'rimHeight', 'loose', 'corner'] as const;
/** Settings of a level, made so many times as large, within what each can be. */
const sized = <T extends Partial<RockLevel>>(set: T, by: number): T => {
  const out = { ...set };
  for (const key of SIZES) if (out[key] !== undefined) out[key] = Math.min(LEVEL_LIMITS[key][1], Math.max(LEVEL_LIMITS[key][0], round(out[key]! * by, 2)));
  return out;
};
const lookSet = (id: string, scale: number) => sized(ROCK_LOOKS.find((k) => k.id === id)?.set ?? {}, scale / 100);
const lookOf = (l: RockLevel, scale: number) => ROCK_LOOKS.find((k) => Object.entries(lookSet(k.id, scale)).every(([key, v]) => { const is = l[key as keyof RockLevel]; return typeof v === 'number' ? Math.abs((is as number) - v) < 0.06 : is === v; }))?.id;
/** The whole rock at another scale, about the middle of its foot: outlines, heights and stones alike. */
export function scaledRock(r: Rock, scale: number): Rock {
  const [min, max] = ROCK_LIMITS.scale, by = scale / r.scale;
  if (!(scale >= min && scale <= max)) throw Error('Scale must be between ' + min + ' and ' + max + ' %.');
  const foot = r.levels[0].points, xs = foot.map((p) => p[0]), ys = foot.map((p) => p[1]), mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  for (const l of r.levels)
    for (const key of ['height', 'block'] as const) {
      const [low, high, label] = LEVEL_LIMITS[key], to = l[key] * by;
      if (to < low - 0.01 || to > high + 0.01) throw Error('At ' + round(scale) + ' % the ' + label.toLowerCase() + ' would be ' + round(to) + ' mm; it can be ' + low + ' to ' + high + ' mm.');
    }
  return checkRock({ ...r, scale, levels: r.levels.map((l) => ({ ...sized(l, by), points: l.points.map(([x, y]) => [round(mid[0] + (x - mid[0]) * by, 2), round(mid[1] + (y - mid[1]) * by, 2)]) })) });
}
export const withRockLook = (r: Rock, level: number, look: string): Rock => checkRock({ ...r, levels: r.levels.map((l, i) => (i === level ? { ...l, ...lookSet(look, r.scale) } : l)) });

const dice = () => 1 + Math.floor(Math.random() * 99998);
const tidy = (points: readonly Vec2[]): Vec2[] => points.map(([x, y]) => [round(x), round(y)]);
/** A new rock of one level, its name not used yet. */
export function newRock(rocks: readonly Rock[], points: readonly Vec2[]): Rock {
  let name = 'Rock';
  for (let k = 2; rocks.some((r) => r.name === name); k++) name = 'Rock ' + k;
  return checkRock({ ...ROCK_DEFAULTS, id: 'r-' + crypto.randomUUID(), name, levels: [{ ...LEVEL_DEFAULTS, ...lookSet('terrace', 100), seed: dice(), points: tidy(points) }] });
}
/** One more level on top, like the one below it. */
export function withLevel(r: Rock, points: readonly Vec2[]): Rock {
  if (r.levels.length >= MAX_LEVELS) throw Error('A rock can have ' + MAX_LEVELS + ' levels at most.');
  const below = r.levels.at(-1)!;
  return checkRock({ ...r, levels: [...r.levels, { ...below, seed: dice(), points: tidy(points) }] });
}
/** The outline of a level, made smaller about its middle: a quick next level. */
export function smaller(points: readonly Vec2[], by = 0.62): Vec2[] {
  const mid = [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  return points.map(([x, y]) => [mid[0] + (x - mid[0]) * by, mid[1] + (y - mid[1]) * by]);
}
export const movedRock = (r: Rock, by: Vec2): Rock => checkRock({ ...r, levels: r.levels.map((l) => ({ ...l, points: tidy(l.points.map(([x, y]) => [x + by[0], y + by[1]])) })) });
export const otherPattern = (r: Rock, level: number): Rock => checkRock({ ...r, levels: r.levels.map((l, i) => (i === level ? { ...l, seed: dice() } : l)) });

const PERCENT = 'broken';
/** The rock with one field of the panel changed. Throws what is wrong with it. */
export function withRockField(r: Rock, level: number, field: string, value: string | boolean): Rock {
  const key = field.slice(PREFIX.length), limits = { ...LEVEL_LIMITS, ...ROCK_LIMITS } as Record<string, readonly [number, number, string, string]>;
  let to: string | number | boolean = value;
  if (typeof value === 'string' && Object.hasOwn(limits, key)) {
    if (!value.trim()) throw Error('Enter a number for ' + limits[key][2].toLowerCase() + '.');
    to = Number(value) / (key === PERCENT ? 100 : 1);
    if (key === PERCENT && !(to >= 0 && to <= 1)) throw Error('How broken must be between 0 and 100 %.');
  }
  if (key === 'scale') return scaledRock(r, to as number);
  if (key === 'name') {
    if (!String(value).trim()) throw Error('Give the rock a name.');
    to = String(value).trim();
  }
  return Object.hasOwn(LEVEL_DEFAULTS, key) ? checkRock({ ...r, levels: r.levels.map((l, i) => (i === level ? { ...l, [key]: to } : l)) }) : checkRock({ ...r, [key]: to });
}

const boxOf = (rings: readonly (readonly Vec2[])[]) => { const all = rings.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
const ringD = (rings: readonly (readonly Vec2[])[]) => rings.map((r) => 'M' + r.map(([x, y]) => round(x) + ',' + round(-y)).join('L') + 'Z').join('');
const planPicture = (plan: RockPlan) => {
  const [l, b, r, t] = boxOf(plan.levels.flatMap((v) => v.outline)), pad = Math.max(r - l, t - b) * 0.05;
  return '<svg class="pl-home-thumb" aria-hidden="true" viewBox="' + [l - pad, -t - pad, r - l + 2 * pad, t - b + 2 * pad].map((n) => round(n)).join(' ') + '">' + plan.levels.map((v) => '<path class="pm-rock-level' + (v.smooth ? ' smooth' : '') + '" style="--up:' + Math.min(80, 25 + v.to * 0.45) + '%" fill-rule="evenodd" d="' + ringD(v.outline) + '"/>').join('') + '</svg>';
};
/** The rocks in the left list. */
export function rockList(rocks: readonly Rock[], plans: ReadonlyMap<string, RockPlan>, chosen: string | undefined, drawing: boolean) {
  const row = (attr: string, art: string, name: string, about: string, end = '', cls = '') => '<button type="button" class="pack-piece ' + cls + '" ' + attr + '>' + art + '<span><b>' + esc(name) + '</b><small>' + about + '</small></span>' + end + '</button>';
  return (
    '<div class="pack-group"><h3><span>Rocks and hills</span>' + (rocks.length ? '<span>' + rocks.length + '</span>' : '') + '</h3>' +
    row('data-rock-add aria-pressed="' + drawing + '"', icon('sketch'), 'Draw a rock', drawing ? 'Click its corners on the plan' : 'A cliff, ledges, boulders or a hill', icon('plus'), drawing ? 'active' : '') +
    rocks.map((r) => {
      const plan = plans.get(r.id), ok = plan && !plan.error;
      return row('data-rock="' + esc(r.id) + '"', ok ? planPicture(plan) : icon('warning'), r.name, ok ? round(plan.height, 0) + ' mm high · ' + plan.pieces.length + (plan.pieces.length === 1 ? ' piece' : ' pieces') : 'Cannot be made here', '', r.id === chosen ? 'active' : '');
    }).join('') +
    '</div>'
  );
}

export const ROCK_TABS = [
  ['face', 'Face', 'markings'],
  ['shape', 'Shape', 'layers'],
  ['top', 'Top', 'select'],
  ['print', 'Print', 'export'],
] as const;
export type RockTab = (typeof ROCK_TABS)[number][0];
/** The right panel for one rock: its levels, and the settings of the one chosen. */
export function rockPanel(r: Rock, level: number, plan: RockPlan | undefined, filament: { density: number; infill: number }, tab: RockTab = 'face') {
  const l = r.levels[level], made = plan && !plan.error ? plan : undefined, at = usualInfill(filament.infill), look = lookOf(l, r.scale), smooth = l.face === 'smooth';
  const field = (key: keyof typeof LEVEL_LIMITS) => { const [min, max, label, unit] = LEVEL_LIMITS[key]; return key === PERCENT ? num(PREFIX + key, label, round(l[key] * 100, 0), '%', { min: 0, max: 100 }) : num(PREFIX + key, label, round(l[key], 2), unit, { min, max }); };
  const whole = (key: keyof typeof ROCK_LIMITS) => { const [min, max, label, unit] = ROCK_LIMITS[key]; return num(PREFIX + key, label, round(r[key], 2), unit, { min, max }); };
  const tick = (key: string, on: boolean, label: string) => '<label class="check"><input type="checkbox" data-pl-field="' + PREFIX + key + '"' + (on ? ' checked' : '') + '><span>' + label + '</span></label>';
  const list = (key: string, label: string, options: readonly (readonly [string, string, ...unknown[]])[], value: string) => '<label class="field"><span>' + label + '</span><select name="' + PREFIX + key + '" data-pl-field="' + PREFIX + key + '">' + options.map(([id, text]) => '<option value="' + id + '"' + (id === value ? ' selected' : '') + '>' + esc(text) + '</option>').join('') + '</select></label>';
  const faceName = (f: string) => ROCK_FACES.find(([id]) => id === f)![1];
  const asked = r.levels.reduce((sum, v) => sum + v.height, 0);
  return (
    '<div class="pl-scope"><div class="pl-who"><h2>' + esc(r.name) + '</h2>' + btn('done', 'Done', '', 'secondary') + '</div><p class="scope-state">Rock · a piece of its own, to glue on' + (made ? ' · ' + round(made.height, 0) + ' mm high · about ' + filamentText(made, { density: filament.density, infill: at }) : '') + '</p></div>' +
    '<div class="property-scroll">' +
    (plan?.error ? '<p class="pl-note warn" role="alert">' + esc(plan.error) + '</p>' : '') +
    (made && made.height < asked * 0.8 ? '<p class="pl-note warn">It comes out ' + round(made.height, 0) + ' mm high instead of ' + round(asked, 0) + ': there is no room for more at this steepness. Make it steeper or its outline larger.</p>' : '') +
    sect(
      'Levels',
      '<div class="pl-levels" role="group" aria-label="Level to change">' +
        r.levels.map((v, i) => '<button type="button" class="secondary" data-pl="rock-level-' + i + '" aria-pressed="' + (i === level) + '"><b>Level ' + (i + 1) + '</b><small>' + faceName(v.face) + ' · ' + round(v.height) + ' mm</small></button>').reverse().join('') +
        '</div><div class="pl-acts">' + btn('rock-next', 'Draw the next level', 'sketch', 'primary') + btn('rock-smaller', 'Add a smaller one on top', 'plus', 'secondary') + (r.levels.length > 1 ? btn('rock-drop', 'Remove level ' + (level + 1), 'close', 'secondary') : '') + '</div>' +
        hint('Drag the corners on the plan to change its shape. A dot between two corners makes a new one; a double click takes one away. Drag the rock itself to move it.'),
      { cls: 'pl-rock-levels', note: String(r.levels.length) },
    ) +
    panelTabs('rock-tab', 'Settings of the rock', ROCK_TABS, tab) +
    { face: faceTab, shape: shapeTab, top: topTab, print: printTab }[tab]() +
    removeRow +
    '</div>'
  );
  function faceTab() {
    return (
      sect(
        'Ready-made faces',
        '<div class="pl-looks pl-pictures" role="group" aria-label="Ready-made faces">' + ROCK_LOOKS.map((k) => '<button type="button" class="secondary" data-pl="rock-look-' + k.id + '" aria-pressed="' + (k.id === look) + '" title="' + k.about + '">' + picture('rock-' + k.id) + '<b>' + k.name + '</b></button>').join('') + '</div>',
        { cls: 'pl-rock-looks', note: ROCK_LOOKS.find((k) => k.id === look)?.name ?? 'Your own' },
      ) +
      sect(
        'Kind of rock',
        list('face', 'Kind of rock', ROCK_FACES, l.face) + (smooth ? field('broken') : field('block') + field('broken') + field('loose')) + btn('rock-dice', 'Another pattern', 'reset', 'secondary wide'),
        { cls: 'pl-rock-face', note: faceName(l.face) },
      ) +
      sect('Colour', list('stone', 'Colour on screen', ROCK_STONES, r.stone), { cls: 'pl-rock-colour' })
    );
  }
  function shapeTab() {
    return (
      sect('Size of the whole rock', whole('scale') + hint('Makes the whole rock larger or smaller: its outline, every level and the stones. For larger stones alone, change Size of the stones.'), { cls: 'pl-rock-size', note: round(r.scale, 0) + ' %' }) +
      sect(
        r.levels.length > 1 ? 'Shape of level ' + (level + 1) : 'Shape',
        field('height') + field('steep') + hint('89° goes straight up.') + field('steps') + (l.steps > 1 ? field('ledge') : '') + tick('curved', l.curved, 'Flowing outline') + (l.curved ? '' : field('corner')),
        { cls: 'pl-rock-shape', note: round(l.height) + ' mm' },
      )
    );
  }
  function topTab() {
    return sect(
      r.levels.length > 1 ? 'Top of level ' + (level + 1) : 'Top',
      tick('flat', l.flat, 'Flatten the top') + (l.flat ? (smooth ? '' : field('rim') + field('rimHeight')) + hint('A level plate for grass, a building or the next level.') : hint('The top is as rough as its sides. Flatten it for grass, a building or the next level.')) + tick('grass', r.grass, 'Show grass on level tops'),
      { cls: 'pl-rock-top', note: l.flat ? 'Level' : 'Rough' },
    );
  }
  function printTab() {
    return (
      sect('Room to the track', whole('gap') + hint('A rock drawn over the track leaves this much room beside it.'), { cls: 'pl-rock-gap', note: round(r.gap) + ' mm' }) +
      sect(
        'Pieces',
        '<p class="pl-note">' + (made ? (made.pieces.length === 1 ? 'It prints in one piece, without supports.' : made.pieces.length + ' pieces that fit your plate, without supports.') : 'No pieces yet.') + '</p>' + whole('maxPiece') + hint('0 makes the pieces as large as your plate takes.') + tick('numbers', r.numbers, 'Numbers underneath'),
        { cls: 'pl-rock-pieces', note: made ? String(made.pieces.length) : '' },
      ) +
      sect('This rock', '<label class="field"><span>Name</span><span class="input-wrap"><input type="text" maxlength="60" data-pl-field="' + PREFIX + 'name" value="' + esc(r.name) + '"></span></label>')
    );
  }
}
const GRASS = FLOOR_MATERIALS.grass?.face ?? 0x6d8a3c;
/** Its colours in the 3D view. A rock that is all grass slope is green. */
export const rockTint = (r: Rock, grass = false): PartPaint => {
  const stone = grass || r.levels.every((l) => l.face === 'smooth' && r.grass) ? GRASS : ROCK_STONES.find(([id]) => id === r.stone)![2];
  return { face: stone, joint: stone, trim: stone, door: GRASS };
};
/** The pieces with their numbers, true to size. */
export function rockMap(name: string, plan: RockPlan) {
  const [l, b, r, t] = boxOf(plan.pieces.flatMap((p) => p.outline)), m = 10, w = r - l + 2 * m, h = t - b + 2 * m + 12;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + round(w) + 'mm" height="' + round(h) + 'mm" viewBox="' + [l - m, -t - m - 12, w, h].map((n) => round(n)).join(' ') + '"><text x="' + round(l) + '" y="' + round(-t - m) + '" font-family="sans-serif" font-size="8">' + esc(name) + ', seen from above</text>' +
    plan.pieces.map((p) => '<path d="' + ringD(p.outline) + '" fill="#d9d6d0" fill-rule="evenodd" stroke="#333" stroke-width="0.6"/>').join('') +
    plan.levels.slice(1).map((v) => '<path d="' + ringD(v.outline) + '" fill="none" stroke="#777" stroke-width="0.5" stroke-dasharray="3 2"/>').join('') +
    plan.pieces.map((p) => '<text x="' + round(p.at[0]) + '" y="' + round(-p.at[1] + 4) + '" text-anchor="middle" font-family="sans-serif" font-size="12">' + p.n + '</text>').join('') + '</svg>'
  );
}
export const rockNotes = (r: Rock, plan: RockPlan) =>
  [
    r.name, '',
    plan.pieces.length + (plan.pieces.length === 1 ? ' piece' : ' pieces') + ', ' + round(plan.height) + ' mm high, ' + r.levels.length + (r.levels.length === 1 ? ' level.' : ' levels.'), '',
    'Printing',
    '- Print every piece as it lies in its file. No supports.',
    '- It is solid in the file: 8 to 12 % infill is enough. A level top needs four top layers or more.',
    '- Layers of 0.2 mm show the cracks well.', '',
    'Putting it together',
    ...(plan.pieces.length > 1 ? ['- map.svg shows where each piece goes, seen from above.' + (r.numbers ? ' Its number is underneath, where there is room for it.' : ''), '- Glue the pieces to each other, then fill the seam with a little filler if it shows.'] : []),
    '- Glue it on the ground or the table where the Track Planner shows it.',
    ...(r.levels.some((l) => l.flat) ? ['- The level tops are for your own grass, a building or bushes.'] : []),
  ].join('\r\n') + '\r\n';
export type { Ring };
