// The steps of a new track pack. Only Basics is needed; every other step
// starts from the pack chosen under Start with and can be skipped.
import { check, choice, details, esc, field, icon } from './ui.ts';
import { clipChoices } from './joint-controls.ts';
import { sharedLabels } from './library-view.ts';
import { SCREW_PROFILE_FIELDS, SHARED_PROFILE_FIELDS } from './library-profile.ts';
import { SCREW_CLIP_DEFAULTS } from './geometry/screw-clip.ts';
import { centreLineStyles } from './paint-controls.ts';
import { braidStyleChoices } from './connection-controls.ts';
import { markingControls, markingsOf, readMarkingFields } from './markings-controls.ts';
import { readTextureFields, textureFields } from './texture-controls.ts';
import { readTracksideFields, tracksideControls } from './trackside-controls.ts';
import { isHill, hasOffroad, OFFROAD_CHOICES, offroadSettings } from './geometry/offroad.ts';
import { OFFROAD_SURFACES, offroadLimits, offroadSurface, offroadSurfaceName, withOffroadSurface } from './offroad-list.ts';
import { TRACKSIDE_DEFAULTS } from './geometry/trackside.ts';
import { BORDER_DEFAULTS, packSectionFrom, validatePackBorders, validatePackOffroad } from './track-pack-rules.ts';
import type { TrackParams } from './track.ts';
import type { LibraryProfile, LibraryTrack } from './library-profile.ts';
import type { PackBorders, PackOffroad, PackRuleExtras } from './track-pack-rules.ts';

/** A step of a new pack, or of Pack rules. */
export interface PackStep {
  key: string;
  group: string;
  icon: string;
  title: string;
  subtitle: string;
  hint: string;
}
/** A control of a step's form, read by name: an input, or a select with its options. */
type Control = HTMLInputElement & { selectedOptions?: HTMLCollectionOf<HTMLOptionElement> };
/** Settings read by name. */
type Named = Record<string, unknown>;
/** The starting values of the optional steps. */
export type StepValues = ReturnType<typeof stepValues>;

// Each step: its group in the column on the left, its icon, a short
// subtitle under its heading and a hint in its card.
export const NEW_PACK_STEPS: readonly PackStep[] = Object.freeze([
  {
    key: 'basics',
    group: 'This pack',
    icon: 'library',
    title: 'Basics',
    subtitle: 'Its name, the road width and the lanes',
    hint: 'Only this step is needed. The steps after it are optional: skip any of them, or create the pack now.',
  },
  {
    key: 'road',
    group: 'Every piece',
    icon: 'box',
    title: 'Road',
    subtitle: 'The body of every piece',
    hint: 'Its height, and a hollow underside with ribs that saves filament.',
  },
  {
    key: 'slot',
    group: 'Every piece',
    icon: 'track',
    title: 'Slot and braid',
    subtitle: 'Where the cars run',
    hint: 'The guide slot of each lane and the braid on either side of it.',
  },
  {
    key: 'connections',
    group: 'Every piece',
    icon: 'join',
    title: 'Connections',
    subtitle: 'How the pieces hold together',
    hint: 'How pieces, and the segments of a piece cut for your print plate, are joined.',
  },
  {
    key: 'borders',
    group: 'Only if you need it',
    icon: 'layers',
    title: 'Borders',
    subtitle: 'Beside the road',
    hint: 'Borders beside the road of the straights and corners. Special pieces you already have keep their own borders; for a new one you choose them when you add it.',
  },
  {
    key: 'lines',
    group: 'Only if you need it',
    icon: 'markings',
    title: 'Lines and kerbs',
    subtitle: 'Paint and kerbstones',
    hint: 'Painted lines on the road and the borders, and kerbstones. Border lines and kerbs show on pieces that have borders.',
  },
  {
    key: 'surface',
    group: 'Only if you need it',
    icon: 'pattern',
    title: 'Road surface',
    subtitle: 'A texture cut into the road',
    hint: 'A pattern such as cobbles, bricks or boards cut into the road of the straights and corners. Special pieces keep a plain road.',
  },
  {
    key: 'offroad',
    group: 'Only if you need it',
    icon: 'sweep',
    title: 'Off-road',
    subtitle: 'Dunes, rocks, mud and hills',
    hint: 'Loose surfaces to drive over, beside the slot of the straights and corners, or a hill in every straight. Special pieces, sloped pieces, end stops and starting grids keep a flat road, and so do corners when the straights are hills.',
  },
  {
    key: 'trackside',
    group: 'Only if you need it',
    icon: 'trackside',
    title: 'Trackside',
    subtitle: 'Barriers and boards',
    hint: 'Barriers, advertising boards with fences and guard rails beside the road.',
  },
]);
// Pack rules has the same steps, its dimensions in place of Basics, and the
// print segments of its pieces.
export const RULES_STEPS: readonly PackStep[] = Object.freeze([
  {
    ...NEW_PACK_STEPS[0],
    title: 'Dimensions',
    subtitle: 'The road width, the lanes and the corners',
    hint: 'These dimensions apply when adding a piece. Existing pieces keep their designed dimensions.',
  },
  ...NEW_PACK_STEPS.slice(1),
  {
    key: 'segments',
    group: 'Print',
    icon: 'plate',
    title: 'Print segments',
    subtitle: 'How the pieces are cut',
    hint: 'Every piece of a new pack starts in one road segment. Cut them in the Track Planner cuts the pieces of a layout to fit your print bed.',
  },
]);
/** The heading of a step and the start of its card. */
export const stepHead = (s: PackStep) =>
  '<h3 class="np-h">' + esc(s.title) + '</h3><p class="np-sub">' + esc(s.subtitle) + '</p>' +
  '<div class="np-card"><p class="hint">' + esc(s.hint) +
  (s.key === 'basics' || s.key === 'segments' ? '' : ' Skip this step to keep what the pack starts with; you can change it later under Pack rules.') +
  '</p>';

/** The column of steps, in groups, each with a line on what it holds now. */
export function stepRail(steps: readonly PackStep[] = NEW_PACK_STEPS, legend = 'Your settings') {
  let group = '';
  return (
    steps.map((s) => {
      const label = s.group !== group ? '<div class="np-group">' + esc((group = s.group)) + '</div>' : '';
      return (
        label +
        '<button type="button" data-np-go="' + s.key + '">' + icon(s.icon) +
        '<span class="np-item"><span>' + esc(s.title) + '</span><small data-np-sum></small></span>' +
        '<span class="np-dot" aria-hidden="true"></span></button>'
      );
    }).join('') +
    '<p class="np-legend"><span class="np-dot" aria-hidden="true"></span>' + esc(legend) + '</p>'
  );
}
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const SIDES: Record<string, string> = { outer: 'Outside', inner: 'Inside', both: 'Both sides' };
/** One line on what a step holds now, read from its form. */
export function stepSummary(key: string, form: HTMLFormElement) {
  const el = (name: string) => form.elements.namedItem(name) as Control | null;
  const value = (name: string) => el(name)?.value ?? '';
  const text = (name: string) => el(name)?.selectedOptions?.[0]?.textContent ?? value(name);
  switch (key) {
    case 'basics': {
      if (el('startWith') && value('startWith') !== 'empty') return text('startWith').split(' · ')[0];
      const lanes = Number(value('packLanes'));
      return value('packWidth') + ' mm · ' + lanes + (lanes === 1 ? ' lane' : ' lanes') + ' · R1 ' + value('packR1') + ' mm';
    }
    case 'road':
      return value('height') + ' mm high · ' + (el('hollow')?.checked ? 'hollow' : 'solid');
    case 'slot':
      return 'Slot ' + value('slotWidth') + ' × ' + value('slotDepth') + ' mm · ' + text('braidStyle').toLowerCase();
    case 'connections':
      return text('joint') + ' · ' + text('clipType');
    case 'borders':
      return value('borderSide') === 'none' ? 'None' : SIDES[value('borderSide')] + ' · ' + value('borderWidth') + ' mm';
    case 'lines': {
      const on = [];
      if (value('roadCentreLine') !== 'none') on.push('centre line');
      if (value('whiteLineRoad') !== 'none' || value('whiteLineBorder') !== 'none') on.push('white lines');
      if (value('roadKerbSide') !== 'none' || value('kerbEdge') !== 'none') on.push('kerbstones');
      return on.length ? capital(on.join(' · ')) : 'None';
    }
    case 'surface':
      return value('roadTexture') === 'none' ? 'Plain road' : text('roadTexture') + ' · ' + text('textureSize');
    case 'offroad': {
      const surface = value('offroadSurface');
      if (surface === 'none') return 'None';
      return offroadSurfaceName(surface) + ' · ' + value(risesWith(surface) ? 'offroadHill' : 'offroadHeight') + ' mm';
    }
    case 'trackside':
      return value('tracksideSide') === 'none' ? 'None' : SIDES[value('tracksideSide')] + ' · ' + text('tracksideShape').toLowerCase();
    case 'segments':
      return form.dataset.summary ?? '';
  }
  return '';
}
/** The line under the steps: which steps are yours. */
export function footNote(changed: ReadonlySet<string>, steps: readonly PackStep[] = NEW_PACK_STEPS) {
  const mine = steps.filter((s) => changed.has(s.key)).map((s) => s.title);
  if (steps !== NEW_PACK_STEPS)
    return mine.length
      ? 'Your changes: ' + mine.join(', ') + '. Applying gives them to every piece; new pieces start with them.'
      : 'Nothing changed yet. Change a step, then apply it to every piece.';
  if (!mine.length) return 'Everything after Basics keeps what the pack starts with.';
  return 'Your settings: ' + mine.join(', ') + '. Everything else keeps what the pack starts with.';
}
// The folders of the steps that set the shared print profile.
const PROFILE_FOLDERS: Record<string, [string, readonly string[], boolean][]> = {
  road: [
    ['Body', ['height', 'hollow', 'deck', 'wall'], true],
    ['Ribs under the road', ['reinforcement', 'ribSpacing'], false],
  ],
  slot: [
    ['Guide slot', ['slotWidth', 'slotDepth'], true],
    ['Braid', ['braidStyle', 'braidWidth', 'braidDepth', 'braidRaise', 'braidGap'], true],
  ],
  connections: [
    ['Between parts', ['joint'], true],
    ['Tabs and clips', ['clipType', 'tabWidth', 'tabLength', 'tabThickness', 'tabClearance', 'clipClearance'], false],
    ['Kevan Sideclip', SCREW_PROFILE_FIELDS, false],
  ],
  lines: [['Centre line', ['roadCentreLine', 'dashLength', 'dashGap'], true]],
};
export const PROFILE_STEPS = Object.freeze(Object.keys(PROFILE_FOLDERS));

/** One setting of the shared print profile, as Pack rules and this dialog show it. */
export function profileControl(k: string, v: Named) {
  if (k === 'hollow' || k === 'reinforcement') return check(k, sharedLabels[k], v[k]);
  if (k === 'roadCentreLine') return choice(k, sharedLabels[k], v[k] ?? 'none', centreLineStyles);
  if (k === 'braidStyle') return choice(k, sharedLabels[k], v[k] ?? 'recessed', braidStyleChoices);
  if (k === 'joint')
    return choice(k, sharedLabels[k], v[k] ?? 'none', [
      ['none', 'Plain'],
      ['tabs', 'Tabs and sockets'],
      ['clips', 'Removable clips'],
      ['both', 'Tabs and clips'],
    ]);
  if (k === 'clipType') return choice(k, sharedLabels[k], v[k] ?? '', clipChoices());
  if (k === 'screwDirection')
    return choice(k, sharedLabels[k], v[k] ?? SCREW_CLIP_DEFAULTS[k as keyof typeof SCREW_CLIP_DEFAULTS], [
      ['top', 'All from the top'],
      ['bottom', 'All from the bottom'],
      ['side', 'Per road side'],
    ]);
  if (k === 'screwLength')
    return field(k, sharedLabels[k], v[k] ?? '', 'mm', { optional: true, placeholder: 'Auto' });
  if (Object.hasOwn(SCREW_CLIP_DEFAULTS, k))
    return field(k, sharedLabels[k], v[k] ?? SCREW_CLIP_DEFAULTS[k as keyof typeof SCREW_CLIP_DEFAULTS], k === 'screwHeadAngle' ? '°' : 'mm');
  return field(k, sharedLabels[k], v[k] ?? '', 'mm', {
    optional: k === 'tabThickness',
    placeholder: 'Auto',
  });
}

const TAB_FIT_FIELDS = ['tabWidth', 'tabLength', 'tabClearance', 'tabThickness', 'clipType'];
/**
 * The shared print profile with the settings of these forms. A Kevan
 * Sideclip setting the pack never set stays unset while it is at its
 * default; an empty screw length is automatic.
 */
export function readProfileFields(forms: readonly HTMLFormElement[], previous: Named): LibraryProfile {
  const next: Named = { ...previous };
  for (const form of forms)
    for (const control of form.elements as Iterable<HTMLInputElement>) {
      if (!SHARED_PROFILE_FIELDS.includes(control.name)) continue;
      if (control.type === 'checkbox') next[control.name] = control.checked;
      else if (control.type === 'number') {
        if (control.value === '') {
          if (control.name !== 'tabThickness' && control.name !== 'screwLength')
            throw Error('Enter ' + sharedLabels[control.name] + '.');
          next[control.name] = null;
        } else next[control.name] = control.valueAsNumber;
      } else if (control.value) next[control.name] = control.value;
      else next[control.name] = null;
      if (
        Object.hasOwn(SCREW_CLIP_DEFAULTS, control.name) &&
        previous[control.name] == null &&
        (control.name === 'screwLength'
          ? next[control.name] == null
          : next[control.name] === SCREW_CLIP_DEFAULTS[control.name as keyof typeof SCREW_CLIP_DEFAULTS])
      )
        delete next[control.name];
    }
  if (TAB_FIT_FIELDS.some((k) => (next[k] ?? null) !== (previous[k] ?? null))) next.jointFitVersion = 2;
  return next as LibraryProfile;
}

/** The borders of a pack that has none in its rules, read from one of its corners. */
export function bordersOf(params: Partial<TrackParams> | undefined) {
  if (!params || params.borderSide === undefined) return { ...BORDER_DEFAULTS };
  return packSectionFrom('borders', params) as PackBorders;
}
const CONNECTIONS = [
  ['none', 'Plain'],
  ['tabs', 'Tabs + sockets'],
  ['clips', 'Removable clips'],
  ['both', 'Tabs + clips'],
];
export function borderControls(b: Partial<PackBorders>) {
  return (
    details(
      'Which borders',
      choice('borderSide', 'Border side', b.borderSide, [
        ['none', 'None'],
        ['outer', 'Outside / left'],
        ['inner', 'Inside / right'],
        ['both', 'Both'],
      ]),
      true,
    ) +
    details(
      'Width',
      field('borderWidth', 'Width at the ends', b.borderWidth, 'mm', { min: 0, max: 2000 }) +
        field('borderApexWidth', 'Width in the middle of a corner', b.borderApexWidth, 'mm', { min: 0, max: 2000 }) +
        '<p class="hint">Every piece has the same width at its ends, so the borders of two pieces meet. A straight keeps that width all along; a corner widens to its apex in the middle.</p>',
      true,
    ) +
    details(
      'Fixing',
      choice('borderMount', 'Attach to road', b.borderMount, CONNECTIONS) +
        choice('borderJoint', 'Join border ends', b.borderJoint, CONNECTIONS) +
        '<p class="hint">Kevan Sideclips join road ends only. Tabs use the tab size of Connections.</p>',
      false,
    )
  );
}
/** The borders as the form has them. */
export function readBorderFields(form: HTMLFormElement) {
  const e = form.elements as HTMLFormControlsCollection & Record<string, HTMLInputElement>;
  return validatePackBorders({
    borderSide: e.borderSide.value,
    borderWidth: e.borderWidth.valueAsNumber,
    borderApexWidth: e.borderApexWidth.valueAsNumber,
    borderMount: e.borderMount.value,
    borderJoint: e.borderJoint.value,
  });
}

// ---- The off-road surface of a pack ----
const risesWith = (surface: string) => {
  const [offroadKind, offroadType] = surface.split('/');
  return isHill({ offroadKind, offroadType });
};
const group = (name: string, shown: boolean, body: string) =>
  '<fieldset class="border-apex-fields" ' + name + (shown ? '>' : ' hidden>') + body + '</fieldset>';
/** The main settings of the surface; the finer ones come from a piece, by Apply to the pack rules. */
export function offroadControls(p: Partial<PackOffroad>) {
  const s = offroadSettings(p),
    surface = offroadSurface(s),
    hill = isHill(s);
  return details(
    'Off-road surface',
    choice('offroadSurface', 'What it is', surface, OFFROAD_SURFACES) +
      group('data-offroad-pads', hasOffroad(s) && !hill,
        field('offroadHeight', 'Height above the road', s.offroadHeight, 'mm', offroadLimits('offroadHeight')) +
          choice('offroadHold', 'Held by', s.offroadHold, OFFROAD_CHOICES.offroadHold)) +
      group('data-offroad-hill', hill,
        field('offroadHill', 'How far the road rises', s.offroadHill, 'mm', offroadLimits('offroadHill'))) +
      group('data-offroad-any', hasOffroad(s), choice('offroadPrint', 'How it prints', s.offroadPrint, OFFROAD_CHOICES.offroadPrint)) +
      '<p class="hint">For everything else, set up one piece in Track Set and give its off-road surface to the pack rules.</p>',
    true,
  );
}
/** Shows the settings of the chosen surface. Another surface starts from its own heights. */
export function syncOffroadControls(form: HTMLFormElement, chosen = false) {
  const e = form.elements as HTMLFormControlsCollection & Record<string, HTMLInputElement>;
  if (!e.offroadSurface) return;
  const surface = e.offroadSurface.value,
    hill = risesWith(surface);
  if (chosen && surface !== 'none') {
    const start = withOffroadSurface({}, surface);
    e.offroadHeight.value = String(start.offroadHeight);
    e.offroadHill.value = String(start.offroadHill);
  }
  form.querySelector<HTMLElement>('[data-offroad-pads]')!.hidden = surface === 'none' || hill;
  form.querySelector<HTMLElement>('[data-offroad-hill]')!.hidden = !hill;
  form.querySelector<HTMLElement>('[data-offroad-any]')!.hidden = surface === 'none';
}
/** The off-road surface as the form has it, over the settings the pack had. */
export function readOffroadFields(form: HTMLFormElement, previous: Partial<PackOffroad>) {
  const e = form.elements as HTMLFormControlsCollection & Record<string, HTMLInputElement>;
  return validatePackOffroad({
    ...withOffroadSurface(previous, e.offroadSurface.value),
    offroadHeight: e.offroadHeight.valueAsNumber,
    offroadHill: e.offroadHill.valueAsNumber,
    offroadHold: e.offroadHold.value,
    offroadPrint: e.offroadPrint.value,
  });
}

/**
 * The starting values of the optional steps: the pack chosen under Start
 * with, its rules, and one of its pieces for what the rules leave out.
 */
export function stepValues(
  {
    profile,
    rules = {},
    pieces = [],
  }: { profile: LibraryProfile; rules?: PackRuleExtras; pieces?: readonly { track: LibraryTrack }[] },
  fallbackParams: Partial<TrackParams> = {},
) {
  const sample = (kind: string) => pieces.find((p) => p.track.params.kind === kind && !p.track.params.special)?.track.params;
  const params = sample('curve') ?? sample('straight') ?? pieces[0]?.track.params ?? fallbackParams;
  return {
    profile: { ...fallbackParams, ...params, ...profile },
    borders: rules.borders ?? bordersOf(sample('curve')),
    markings: rules.markings ?? markingsOf(params as Partial<TrackParams>),
    texture: rules.texture ?? {},
    offroad: rules.offroad ?? {},
    trackside: { ...TRACKSIDE_DEFAULTS, ...rules.trackside },
  };
}

const folders = (step: string, v: Named) =>
  PROFILE_FOLDERS[step]
    .map(([title, keys, open]) => details(title, keys.map((k) => profileControl(k, v)).join(''), open))
    .join('');
/** The forms of the optional steps, one per step, each hidden until shown. */
export function optionalStepForms(values: StepValues) {
  const body: Record<string, string> = {
    road: folders('road', values.profile),
    slot: folders('slot', values.profile),
    connections: folders('connections', values.profile),
    borders: borderControls(values.borders),
    lines: folders('lines', values.profile) + markingControls(values.markings, { folders: true }),
    surface: details('Road surface texture', textureFields(values.texture), true),
    offroad: offroadControls(values.offroad),
    trackside: tracksideControls(values.trackside),
  };
  const data: Record<string, string> = { surface: ' data-lib-texture', offroad: ' data-lib-offroad', trackside: ' data-lib-trackside' };
  return NEW_PACK_STEPS.filter((s) => body[s.key])
    .map(
      (s) =>
        '<form class="np-step" data-step="' + s.key + '"' + (data[s.key] ?? '') + ' hidden>' +
        stepHead(s) + body[s.key] + '</div></form>',
    )
    .join('');
}

/**
 * What the changed steps set. Steps left alone set nothing: the pack keeps
 * what it starts with.
 */
export function readOptionalSteps(
  dialog: HTMLElement,
  changed: ReadonlySet<string>,
  values: StepValues & { baseProfile: LibraryProfile },
) {
  // Each step changed is a step of this dialog, with its form.
  const form = (key: string) => dialog.querySelector('form[data-step="' + key + '"]') as HTMLFormElement;
  const profileForms = PROFILE_STEPS.filter((k) => changed.has(k)).map(form);
  return {
    profile: profileForms.length ? readProfileFields(profileForms, values.baseProfile) : values.baseProfile,
    ...(changed.has('borders') && { borders: readBorderFields(form('borders')) }),
    ...(changed.has('lines') && { markings: readMarkingFields(form('lines'), values.markings) }),
    ...(changed.has('surface') && { texture: readTextureFields(form('surface')) }),
    ...(changed.has('offroad') && { offroad: readOffroadFields(form('offroad'), values.offroad) }),
    ...(changed.has('trackside') && { trackside: readTracksideFields(form('trackside'), values.trackside) }),
  };
}
