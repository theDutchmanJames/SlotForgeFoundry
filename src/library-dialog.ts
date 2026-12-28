import { details, esc, icon, field, choice } from './ui.ts';
import { listenFriendlyControls, mountFriendlyControls, syncFriendlyControls } from './friendly-controls.ts';
import { card, sharedLabels } from './library-view.ts';
import { COLLECTION_RULE_FIELDS, MAX_LIBRARY_BYTES, paramsUnderPackRules } from './library-database.ts';
import { packApplyNotice } from './slot-position-controls.ts';
import {
  profileFromTrack,
  starterPack,
  SHARED_PROFILE_FIELDS,
  trackWithProfile,
} from './library-profile.ts';
import './library.css';
import { helpPill } from './help-pill.ts';
import { defaultPackRules, validatePackRules, withPackSections } from './track-pack-rules.ts';
import { syncTracksideControls } from './trackside-controls.ts';
import { syncPropertyReadouts } from './property-panel.ts';
import { syncTextureControls } from './texture-controls.ts';
import {
  NEW_PACK_STEPS,
  RULES_STEPS,
  optionalStepForms,
  readOptionalSteps,
  footNote,
  stepHead,
  stepRail,
  stepSummary,
  stepValues,
  syncOffroadControls,
} from './new-pack-steps.ts';
import type { FieldOptions } from './ui.ts';
import type { LibraryProfile, LibraryTrack } from './library-profile.ts';
import type { DefaultsOptions, LibraryBackup, NewPiece, PackPiece, TrackPack } from './library-database.ts';
import type { TrackLibrary } from './library-store.ts';
import type { PackDimensions, PackRuleExtras, PackRules } from './track-pack-rules.ts';
import type { PackStep, StepValues } from './new-pack-steps.ts';

/** The piece open in Track Set, and the pack piece it was opened from. */
export interface OpenWork {
  name: string;
  track: LibraryTrack;
  link?: { collectionId: string; pieceId: string; revision: number } | null;
}
/** What the Track packs window works with. */
export interface TrackLibraryOptions {
  store: TrackLibrary;
  current: () => OpenWork;
  /** Saves the open piece before its pack changes. */
  prepare: () => Promise<unknown>;
  /** Builds a piece in the geometry worker; rejects when it cannot be made. */
  validateTrack: (track: LibraryTrack) => Promise<unknown>;
  openPiece: (pack: TrackPack, piece: PackPiece | undefined) => Promise<unknown>;
  /** Draws a new piece for the pack; save keeps it in the pack. */
  createPiece?: ((pack: TrackPack, save: (recipe: LibraryTrack) => Promise<boolean>) => Promise<unknown>) | null;
  download: (name: string, bytes: Uint8Array, type: string) => void;
  canSavePiece?: boolean;
  collectionId?: string;
  screen?: string;
  /** Shows the pack rules in Track Set's own column, not in a window. */
  panel?: PackPanelHost;
}
/** Where Track Set shows the pack rules, and what it hears from them. */
export interface PackPanelHost {
  host: HTMLElement;
  tab: string;
  /** The rules were changed, applied or put back. */
  onChange: (changed: ReadonlySet<string>) => void;
  /** A setting that needs attention is in another section. */
  onTab: (tab: string) => void;
}
/** The pack rules in Track Set: which section shows, and whether edits wait. */
export interface PackPanel {
  id: string;
  revision: number;
  show: (tab: string) => void;
  dirty: () => boolean;
}
// The sections of Track Set and the steps of the pack rules each one holds.
const PANEL_STEPS: Record<string, { title: string; icon: string; steps: string[]; note?: string }> = {
  geometry: { title: 'Shape', icon: 'track', steps: ['basics'] },
  profile: { title: 'Cross-section', icon: 'layers', steps: ['road', 'slot'] },
  borders: { title: 'Borders', icon: 'move', steps: ['borders'], note: 'For the straights and corners. A special piece keeps its own borders.' },
  markings: { title: 'Markings', icon: 'markings', steps: ['lines', 'surface'] },
  offroad: { title: 'Off-road', icon: 'sweep', steps: ['offroad'], note: 'For the straights and corners. A hill is for the straights only.' },
  trackside: { title: 'Trackside', icon: 'trackside', steps: ['trackside'] },
  joints: { title: 'Joints', icon: 'join', steps: ['connections'] },
  print: { title: 'Print', icon: 'plate', steps: ['segments'] },
};
/** A pack a new pack starts from: a pack of the library, a starter pack, or nothing. */
interface PackSource {
  profile: LibraryProfile;
  pieces: readonly NewPiece[];
  rules?: Partial<PackDimensions> & PackRuleExtras;
}
/** The starting values of the steps, the profile they change and the pack they came from. */
type StepStart = StepValues & { baseProfile: LibraryProfile; source: PackSource };
/** A backup chosen to restore. */
interface Backup {
  name: string;
  bytes: Uint8Array;
  collections: LibraryBackup;
  n: number;
}
/** A part of the pack rules, the store call that gives it to every piece, and its name in notes. */
type PackSetter = [
  'borders' | 'markings' | 'texture' | 'offroad' | 'trackside',
  'setBorders' | 'setMarkings' | 'setTexture' | 'setOffroad' | 'setTrackside',
  string,
];
/** The store calls of PackSetter, as one. */
type SetPart = (id: string, value: unknown, options?: DefaultsOptions) => Promise<unknown>;

const ruleFields: [string, keyof PackDimensions, string, string, FieldOptions][] = [
  ['packWidth', 'width', 'Road width', 'mm', { min: 2, max: 5000 }],
  ['packLanes', 'lanes', 'Lane count', '', { min: 1, max: 8, step: 1 }],
  [
    'packLaneSpacing',
    'laneSpacing',
    'Normal slot spacing',
    'mm',
    { min: 0.1, max: 1000 },
  ],
  [
    'packR1',
    'r1InnerRadius',
    'R1 inner road edge',
    'mm',
    { min: 0.1, max: 20000 },
  ],
  ['packAngle', 'angle', 'Default curve angle', '°', { min: 0.1, max: 359 }],
];
function ruleInputs(rules: PackDimensions) {
  return (
    '<fieldset class="lib-pack-rules"><legend>Track pack rules</legend>' +
    '<div class="lib-rule-fields">' +
    ruleFields
      .map(([key, prop, label, unit, limits]) =>
        field(key, label, rules[prop], unit, limits),
      )
      .join('') +
    '</div>' +
    '<p class="hint">Each successive radius adds one road width. A single lane runs down the centre unless a piece sets its own Slots on the road. With multiple lanes, normal slot spacing applies at both ends.</p></fieldset>'
  );
}

const count = (n: number) => n + (n === 1 ? ' piece' : ' pieces');
// The pieces of a pack that are cut into more than one road or border segment.
const cutPieces = (c: TrackPack) =>
  c.pieces.filter(
    ({ track }) => (track.params.segments ?? 1) > 1 || (track.params.borderSegments ?? 1) > 1,
  ).length;
const btn = (id: string, label: string, cls = 'outline', glyph = '') =>
  '<button type="button" data-lib="' +
  id +
  '" class="' +
  cls +
  '">' +
  (glyph ? icon(glyph) : '') +
  esc(label) +
  '</button>';
const nameField = (label: string, value: string) =>
  '<label class="lib-name">' +
  esc(label) +
  '<input class="text" name="itemName" required maxlength="120" value="' +
  esc(value) +
  '"></label>';
const different = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  SHARED_PROFILE_FIELDS.filter((k) => (a[k] ?? null) !== (b[k] ?? null));

export async function showTrackLibrary({
  store,
  current,
  prepare,
  validateTrack,
  openPiece,
  createPiece,
  download,
  canSavePiece = true,
  collectionId,
  screen: initialScreen = 'browse',
  panel,
}: TrackLibraryOptions): Promise<PackPanel | undefined> {
  let collections = await store.list();
  // In Track Set the rules live in a plain box of its column. Only the window
  // is ever closed; the box is replaced.
  const dialog = document.createElement(panel ? 'div' : 'dialog') as HTMLDialogElement;
  dialog.className = panel ? 'pack-rules-panel friendly' : 'track-library';
  if (panel) {
    dialog.close = () => {};
    panel.host.replaceChildren(dialog);
  } else {
    dialog.setAttribute('aria-labelledby', 'lib-title');
    document.body.append(dialog);
  }
  let panelTab = panel?.tab ?? 'geometry';
  let activeId = collectionId ?? current().link?.collectionId ?? collections[0]?.id;
  let screen = initialScreen;
  let page = 0,
    locked = false,
    backup: Backup | null = null,
    replaceId: string | null | undefined = null;
  let copying = false,
    message = '';
  // The open pack: none in a library with no packs, where the pieces screen
  // offers New track pack.
  const active = (): TrackPack | undefined =>
    collections.find((c) => c.id === activeId) ?? collections[0];
  // The open pack, for the screens and buttons only a pack shows.
  const pack = () => {
    const c = active();
    if (!c) throw Error('Create a track pack first.');
    return c;
  };
  // An element of the dialog, read as a control or a form. Where one may be missing, the code checks.
  const $ = (selector: string) => dialog.querySelector(selector) as HTMLInputElement & HTMLFormElement;
  const back = () => btn('browse', 'Back to pieces');
  const pieceCount = () => collections.reduce((n, c) => n + c.pieces.length, 0);
  const selectCollection = () =>
    '<label class="lib-collection">Track pack<select name="collection">' +
    collections
      .map(
        (c) =>
          '<option value="' +
          esc(c.id) +
          '" ' +
          (c.id === active()?.id ? 'selected' : '') +
          '>' +
          esc(c.name) +
          '</option>',
      )
      .join('') +
    '</select></label>';
  // The steps of a new pack: the one shown, the ones changed, and the
  // values the optional steps started with.
  // npValues and npSteps are set while the window of steps is shown, and
  // the code that reads them (marked !) runs only then.
  let npStep = 0,
    npChanged = new Set<string>(),
    npValues: StepStart | null = null,
    npSteps: readonly PackStep[] | null = null,
    npReturn: string | null = null;
  // The window of steps: a new pack, or the rules of the open one.
  // Pack rules need the open pack; a new pack can start without one.
  function stepWindow(mode: string, c: TrackPack | undefined) {
    const rules = mode === 'rules' && c ? c : null;
    npSteps = rules ? RULES_STEPS : NEW_PACK_STEPS;
    npStep = 0;
    npChanged = new Set();
    npValues = rules
      ? { ...stepValues(rules), baseProfile: rules.profile, source: rules }
      : startValues('empty');
    const basics = rules
      ? ruleInputs(rules.rules)
      : nameField('Pack name', '') +
        choice('startWith', 'Start with', 'empty', [
          ['empty', 'Empty track pack'],
          ...(c ? [['copy', 'Copy of ' + c.name + ' · ' + count(c.pieces.length)]] : []),
          ['starter', 'Two-lane starter pack · 200 mm wide'],
          ['single-starter', 'Single-lane starter pack · 100 mm wide'],
        ]) +
        '<div data-new-pack-rules>' + ruleInputs(defaultPackRules()) + '</div>';
    const cut = rules ? cutPieces(rules) : 0;
    const segments = rules
      ? '<div class="np-step" data-step="segments" data-summary="' +
        (cut ? count(cut) + ' cut' : 'Every piece whole') + '" hidden>' +
        stepHead(RULES_STEPS.at(-1)!) +
        '<p>' + (cut
          ? count(cut) + ' of this pack ' + (cut === 1 ? 'is' : 'are') + ' cut into more than one segment. Resetting makes every piece whole again, with one road segment and one border segment.'
          : 'Every piece of this pack is whole: one road segment and one border segment.') + '</p>' +
        (cut ? btn('reset-segments', 'Reset every piece to one segment', 'outline', 'reset') : '') +
        '</div></div>'
      : '';
    return (
      '<div class="np">' +
      '<nav class="np-rail" aria-label="' + (rules ? 'Pack rules' : 'Steps of the new pack') + '">' +
      stepRail(npSteps, rules ? 'Changed, not applied yet' : 'Your settings') + '</nav>' +
      '<div class="np-panel">' +
      '<form data-lib-form class="np-step" data-step="basics">' + stepHead(npSteps[0]) + basics + '</div></form>' +
      '<div data-np-optional>' + optionalStepForms(npValues) + '</div>' +
      segments +
      '</div></div>' +
      '<div class="lib-footer np-footer">' +
      '<p class="np-note" data-np-note></p>' +
      '<span data-np-first>' + back() + '</span>' +
      btn('np-back', 'Back') +
      (rules ? '' : btn('np-skip', 'Skip this step')) +
      (rules
        ? btn('commit-rules', rules.pieces.length ? 'Apply to all ' + count(rules.pieces.length) : 'Save pack rules', 'primary', 'check')
        : btn('commit-new', 'Create track pack', 'outline', 'plus')) +
      btn('np-next', 'Next', rules ? 'outline' : 'primary') +
      '</div>'
    );
  }
  // The pack rules as Track Set shows them: the same forms, one section at a time.
  function panelView(c: TrackPack) {
    npSteps = RULES_STEPS;
    npChanged = new Set();
    npValues = { ...stepValues(c), baseProfile: c.profile, source: c };
    const r = c.rules;
    const rule = (key: string, label: string) => {
      const [, prop, , unit, limits] = ruleFields.find(([k]) => k === key)!; // one of the five
      return field(key, label, r[prop], unit, limits);
    };
    const cut = cutPieces(c);
    return (
      '<h3 class="property-title"></h3><div class="property-scroll"><p class="hint" data-panel-note></p>' +
      '<form data-lib-form class="np-step" data-step="basics">' +
      details('Road', rule('packWidth', 'Road width') + '<p class="hint">Every piece gets this width. Lengths and angles stay with each piece.</p>', true) +
      details('Lanes', '<div class="lane-diagram" data-lane-diagram></div>' + rule('packLanes', 'Number of lanes') + rule('packLaneSpacing', 'Distance between lanes'), true) +
      details('New corners', rule('packR1', 'Inside radius of R1') + rule('packAngle', 'Angle') +
        '<p class="hint">Each next radius is one road width wider, so corners lie side by side. Corners you already have keep their radius.</p>', true) +
      '</form>' +
      optionalStepForms(npValues) +
      '<div class="np-step" data-step="segments">' +
      '<p>' + (cut
        ? count(cut) + ' of this pack ' + (cut === 1 ? 'is' : 'are') + ' cut into parts for printing.'
        : 'Every piece of this pack is whole.') + '</p>' +
      (cut ? btn('reset-segments', 'Make every piece whole again', 'secondary full', 'reset') : '') +
      '<p class="hint">Cut a piece under This piece. The Track Planner can cut every piece of a layout to fit your print plate.</p></div>' +
      '</div><div class="property-commit"><p class="lib-status" role="status"></p><div class="form-actions">' +
      '<button type="button" data-lib="undo-rules" class="secondary" title="Undo changes">' + icon('reset') + '<span>Undo changes</span></button>' +
      btn('commit-rules', c.pieces.length ? 'Apply to all ' + count(c.pieces.length) : 'Save pack rules', 'primary') +
      '</div></div>'
    );
  }
  function showPanel(tab: string) {
    const view = PANEL_STEPS[tab] ?? PANEL_STEPS.geometry;
    const moved = panelTab !== tab;
    panelTab = tab;
    $('.property-title').innerHTML = icon(view.icon) + view.title + helpPill('packs');
    $('[data-panel-note]').textContent = view.note ?? '';
    $('[data-panel-note]').hidden = !view.note;
    for (const step of dialog.querySelectorAll<HTMLElement>('.np-step')) step.hidden = !view.steps.includes(step.dataset.step!);
    if (moved) $('.property-scroll').scrollTop = 0;
    syncPanel();
  }
  // Settings that do nothing now are left out: the length of the dashes of a
  // line without dashes, or the screws of a clip without screws.
  function syncUnused() {
    const el = (name: string) => dialog.querySelector<HTMLSelectElement>('[name="' + name + '"]')!;
    const show = (name: string, on: boolean) => { el(name).closest('label')!.hidden = !on; };
    const dashed = el('roadCentreLine').value === 'dashed',
      raised = el('braidStyle').value === 'raised';
    show('dashLength', dashed);
    show('dashGap', dashed);
    show('braidDepth', !raised);
    show('braidRaise', raised);
    show('packLaneSpacing', Number(el('packLanes').value) !== 1);
    el('screwDirection').closest('details')!.hidden = el('clipType').value !== 'side-screw';
  }
  function syncPanel() {
    if (!panel || !npSteps) return;
    syncUnused();
    for (const form of dialog.querySelectorAll('form')) syncFriendlyControls(form);
    $('[data-lib="commit-rules"]').disabled = $('[data-lib="undo-rules"]').disabled = locked || !npChanged.size;
    panel.onChange(npChanged);
  }
  // The profile, pieces and rules a new pack starts with.
  function startSource(from: string): PackSource {
    if (from === 'copy') return pack(); // offered only with a pack open
    if (from === 'starter' || from === 'single-starter') return starterPack(from === 'single-starter' ? 1 : 2);
    return {
      profile: canSavePiece ? profileFromTrack(current().track) : starterPack().profile,
      pieces: [],
      rules: {},
    };
  }
  function startValues(from: string) {
    const source = startSource(from);
    return { ...stepValues(source), baseProfile: source.profile, source };
  }
  // Each step says what it holds now, and has a dot once you changed it.
  // The header shows the name of the pack, and whether it can be made.
  function syncRail() {
    if (panel) return syncPanel();
    for (const b of dialog.querySelectorAll<HTMLElement>('.np-rail [data-np-go]')) {
      const key = b.dataset.npGo!;
      b.classList.toggle('np-done', npChanged.has(key));
      const form = dialog.querySelector<HTMLFormElement>('.np-step[data-step="' + key + '"]');
      const line = form ? stepSummary(key, form) : '';
      const sum = b.querySelector('[data-np-sum]')!;
      if (sum.textContent !== line) sum.textContent = line;
    }
    const pill = $('[data-np-ready]');
    if (screen === 'rules') {
      pill.classList.add('np-ready-ok');
      pill.lastChild!.textContent = count(pack().pieces.length);
    } else {
      const name = $('[name="itemName"]').value.trim();
      $('[data-np-title]').textContent = name || 'Untitled pack';
      const ready = name !== '' && $('form[data-step="basics"]').checkValidity();
      pill.classList.toggle('np-ready-ok', ready);
      pill.lastChild!.textContent = ready ? 'Ready to create' : name ? 'Check the basics' : 'Give it a name';
    }
    $('[data-np-note]').textContent = footNote(npChanged, npSteps!);
  }
  function showStep(i: number) {
    npStep = i;
    const key = npSteps![i].key;
    if (panel) return panel.onTab(Object.keys(PANEL_STEPS).find((t) => PANEL_STEPS[t].steps.includes(key))!);
    for (const step of dialog.querySelectorAll<HTMLElement>('.np-step')) step.hidden = step.dataset.step !== key;
    for (const b of dialog.querySelectorAll<HTMLElement>('.np-rail [data-np-go]')) {
      if (b.dataset.npGo === key) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    }
    syncRail();
    const last = i === npSteps!.length - 1;
    $('[data-lib="np-back"]').hidden = i === 0;
    const skip = $('[data-lib="np-skip"]');
    if (skip) skip.hidden = i === 0 || last;
    $('[data-lib="np-next"]').hidden = last;
    const create = $('[data-lib="commit-new"]');
    if (create) create.className = last ? 'primary' : 'outline';
    $('.np-panel').scrollTop = 0;
    syncTrackside();
    syncTexture();
  }
  // The first step whose form is not valid is shown, with its message.
  function validSteps(upTo = npSteps!.length) {
    for (const form of dialog.querySelectorAll<HTMLFormElement>('form.np-step')) {
      const i = npSteps!.findIndex((s) => s.key === form.dataset.step);
      if (i >= upTo || form.checkValidity()) continue;
      showStep(i);
      form.reportValidity();
      return false;
    }
    return true;
  }
  function readRules() {
    return validatePackRules(
      Object.fromEntries(ruleFields.map(([key, prop]) => [prop, $('[name="' + key + '"]').valueAsNumber])),
    );
  }
  const PACK_SETTERS: PackSetter[] = [
    ['borders', 'setBorders', 'the borders'],
    ['markings', 'setMarkings', 'the lines and kerbs'],
    ['texture', 'setTexture', 'the road surface'],
    ['offroad', 'setOffroad', 'the off-road surface'],
    ['trackside', 'setTrackside', 'the trackside accessories'],
  ];
  async function commitNew() {
    const name = $('[name="itemName"]').value.trim();
    if (!name) {
      showStep(0);
      throw Error('Enter a pack name.');
    }
    const from = $('[name="startWith"]').value;
    // The pack the steps were filled from: its profile is the one they change.
    const { source } = npValues!;
    const chosen = readOptionalSteps(dialog, npChanged, npValues!);
    const rules = from === 'empty' ? readRules() : (source.rules ?? defaultPackRules());
    if (source.pieces.length && chosen.profile !== source.profile) await verify(source.pieces, chosen.profile);
    const setters = PACK_SETTERS.filter(([key]) => chosen[key]);
    // An empty pack keeps them in its rules for new pieces; a pack with
    // pieces gives them to its pieces as well, as Pack rules does.
    const id = await store.createCollection(
      name,
      chosen.profile,
      source.pieces,
      (source.pieces.length ? rules : { ...rules, ...Object.fromEntries(setters.map(([key]) => [key, chosen[key]])) }) as PackRules,
    );
    if (source.pieces.length)
      try {
        for (const [key, setter, what] of setters) {
          note('Applying ' + what + ' to ' + count(source.pieces.length) + '…');
          await (store[setter] as SetPart)(id, chosen[key]);
        }
      } catch (e) {
        // Nothing is left half made: the pack goes, and the dialog stays open.
        await store.deletePack(id);
        throw e;
      }
    activeId = id;
    await reload();
    page = 0;
    copying = false;
    screen = 'browse';
    message = 'Track pack ' + name + ' created.';
    render();
  }
  // Pack rules: every changed step, checked on every piece first, so a
  // setting a piece cannot take leaves the pack as it was.
  async function commitRules() {
    const c = pack();
    if (!npChanged.size) {
      screen = 'browse';
      message = 'Nothing changed in the pack rules.';
      render();
      return;
    }
    const chosen = readOptionalSteps(dialog, npChanged, npValues!);
    const dimensions = npChanged.has('basics') ? readRules() : null;
    const setters = PACK_SETTERS.filter(([key]) => chosen[key]);
    const extras = Object.fromEntries(setters.map(([key]) => [key, chosen[key]]));
    const sections = setters.map(([key]) => key);
    // In Track Set the road width and the lanes go to every piece, as they do
    // from a piece itself; the Library window sets them for new pieces.
    const every: Partial<PackDimensions> | null =
      panel && dimensions && COLLECTION_RULE_FIELDS.some((k) => dimensions[k] !== c.rules[k])
        ? Object.fromEntries(COLLECTION_RULE_FIELDS.map((k) => [k, dimensions[k]]))
        : null;
    const trial = (piece: { name: string; track: LibraryTrack }) => {
      const params = withPackSections(piece.track.params, extras, sections);
      return { name: piece.name, track: { ...piece.track, params: every ? paramsUnderPackRules(params, every).params : params } };
    };
    const work = current();
    const open = work.link?.collectionId === c.id;
    // Every piece is checked before anything is saved, the open one as it is
    // in Track Set, so a refused setting leaves the pack as it was.
    if (chosen.profile !== npValues!.baseProfile || sections.length || every) {
      await verify(c.pieces.map(trial), chosen.profile);
      if (open) await verify([trial({ name: work.name, track: work.track })], chosen.profile);
    }
    // Save the piece that is open before its pack changes under it.
    if (open) await prepare();
    let fresh = open ? (await reload(), pack()) : c;
    const step = async (run: (f: TrackPack) => Promise<unknown>) => {
      await run(fresh);
      await reload();
      fresh = pack();
    };
    let slots = '';
    if (every)
      await step(async (f) => {
        const result = await store.applyToCollection(f.id, { values: every }, { expectedRevision: f.revision });
        // The first sentence says it reached every piece, as the line below does.
        slots = packApplyNotice(result).split('.').slice(1).join('.').trim();
      });
    if (dimensions) await step((f) => store.setRules(f.id, dimensions, { expectedRevision: f.revision }));
    if (chosen.profile !== npValues!.baseProfile)
      await step((f) => store.setProfile(f.id, chosen.profile, { expectedRevision: f.revision }));
    for (const [key, setter, what] of setters) {
      note('Applying ' + what + ' to ' + count(fresh.pieces.length) + '…');
      await step((f) => (store[setter] as SetPart)(f.id, chosen[key], { expectedRevision: f.revision }));
    }
    // The open piece is one of them: open it again as the pack has it now.
    const again = open && fresh.pieces.find((p) => p.id === work.link!.pieceId);
    if (again) await openPiece(fresh, again);
    screen = panel ? 'rules' : 'browse';
    message = fresh.pieces.length
      ? 'Pack rules applied to ' + count(fresh.pieces.length) + '. New pieces start with them.' + (slots && ' ' + slots)
      : 'Pack rules saved for new pieces.';
    render();
  }
  // The distance between lanes is for two lanes or more.
  function syncRuleSpacing() {
    const lanes = $('[name="packLanes"]');
    if (!lanes) return;
    const spacing = $('[name="packLaneSpacing"]');
    const single = lanes.valueAsNumber === 1;
    spacing.closest('label')!.hidden = single;
    if (single && !spacing.validity.valid) spacing.value = spacing.defaultValue;
  }
  function saveSettings() {
    const c = pack(),
      work = current();
    // false (another pack) acts as no piece: it is only tested and read with ?.
    const source = (c?.id === work.link?.collectionId &&
      c.pieces.find((p) => p.id === work.link!.pieceId)) as PackPiece | undefined;
    const target = copying ? null : source;
    const changes = different(c.profile, profileFromTrack(work.track));
    return { c, work, target, changes };
  }
  // The pieces of a page in groups, as in Track Set.
  function pieceGroups(pieces: readonly PackPiece[], profile: LibraryProfile) {
    const plain = (p: PackPiece) => !p.track.params.special;
    return (
      [
        ['Straights', (p: PackPiece) => plain(p) && p.track.params.kind === 'straight'],
        ['Corners', (p: PackPiece) => plain(p) && p.track.params.kind === 'curve'],
        ['Drawn pieces', (p: PackPiece) => plain(p) && !['straight', 'curve'].includes(p.track.params.kind)],
        ['Special pieces', (p: PackPiece) => !plain(p)],
      ] as const
    )
      .map(([title, takes]) => {
        const members = pieces.filter(takes);
        return members.length
          ? '<div class="lib-group">' + esc(title) + '</div><div class="lib-cards">' +
              members.map((piece) => card(piece, profile)).join('') + '</div>'
          : '';
      })
      .join('');
  }
  function browse(c: TrackPack | undefined) {
    if (!c)
      return (
        '<p>Create a track pack to set the road width, lane spacing and matching corner radii.</p>' +
        btn('new', 'New track pack', 'primary', 'plus') +
        btn('restore', 'Restore backup…')
      );
    const perPage = 24,
      start = page * perPage;
    // "Centred" stays true only while no piece moves its slots.
    const offCentre = c.pieces.some((piece) => piece.track.params.slotPosition);
    const singleLane = offCentre ? '1 lane · some slots off-centre' : '1 centred lane';
    return (
      '<div class="lib-controls">' +
      selectCollection() +
      btn('new', 'New track pack', 'outline', 'plus') +
      '</div>' +
      '<div class="lib-section-head"><div><h3>' +
      count(c.pieces.length) +
      '</h3><small>' +
      esc(c.rules.width) + ' mm wide · ' +
      (c.rules.lanes === 1
        ? singleLane
        : esc(c.rules.lanes) + ' lanes · ' + esc(c.rules.laneSpacing) + ' mm spacing' +
          (offCentre ? ' · some slots off-centre' : '')) +
      '</small></div>' +
      (createPiece ? btn('create-piece', 'Add pieces', 'soft', 'plus') : '') +
      btn('rules', 'Pack rules', 'primary', 'settings') +
      '</div>' +
      (c.pieces.length
        ? pieceGroups(c.pieces.slice(start, start + perPage), c.profile)
          : '<p>Add a straight, corner or special piece, or draw a path of your own.</p>') +
      (c.pieces.length > perPage
        ? '<div class="lib-controls">' +
          (start ? btn('previous', 'Previous') : '') +
          '<span>Page ' +
          (page + 1) +
          ' of ' +
          Math.ceil(c.pieces.length / perPage) +
          '</span>' +
          (start + perPage < c.pieces.length ? btn('next', 'Next') : '') +
          '</div>'
        : '') +
      '<div class="lib-footer">' +
      (canSavePiece ? btn('save', 'Save current piece…', 'outline', 'save') : '') +
      '<div>' +
      btn('backup', 'Back up SQLite') +
      btn('restore', 'Restore backup…') +
      '</div></div>'
    );
  }
  function saveView() {
    const { c, work, target, changes } = saveSettings();
    replaceId = target?.id;
    return (
      '<div class="lib-controls">' +
      selectCollection() +
      '</div><form data-lib-form>' +
      nameField('Piece name', target?.name ?? work.name) +
      (target
        ? '<div class="lib-controls">' +
          btn('copy', 'Save as a new piece') +
          '</div>'
        : '') +
      (changes.length
        ? '<fieldset><legend>Shared settings differ</legend><p>' +
          esc(changes.map((k) => sharedLabels[k]).join(', ')) +
          '</p><label class="lib-radio"><input type="radio" name="policy" value="inherit" ' +
          (!target ? 'checked' : '') +
          '>Use ' +
          esc(c.name) +
          ' settings on this piece</label>' +
          '<label class="lib-radio"><input type="radio" name="policy" value="share" ' +
          (target ? 'checked' : '') +
          '>Apply this piece’s settings to the whole collection (' +
          count(c.pieces.length + (target ? 0 : 1)) +
          ')</label></fieldset>'
        : '<p class="hint">This piece uses the collection’s shared track and connector dimensions.</p>') +
      '<div class="lib-footer">' +
      back() +
      btn(
        'commit-piece',
        target ? 'Update saved piece' : 'Save piece',
        'primary',
        'save',
      ) +
      '</div></form>'
    );
  }
  function render() {
    queueMicrotask(syncTrackside);
    npSteps = null;
    const c = active();
    if (panel) {
      const top = dialog.querySelector('.property-scroll')?.scrollTop ?? 0;
      dialog.innerHTML = panelView(pack());
      for (const form of dialog.querySelectorAll('form')) mountFriendlyControls(form);
      for (const box of dialog.querySelectorAll<HTMLDetailsElement>('.sect')) box.open = true;
      syncRuleSpacing();
      showPanel(panelTab);
      syncTrackside();
      syncTexture();
      $('.property-scroll').scrollTop = top;
      note(message);
      return;
    }
    let title = 'Track packs',
      body: string;
    if (screen === 'save' && c) {
      title = 'Save to library';
      body = saveView();
    } else if ((screen === 'rules' && c) || screen === 'new') {
      title = screen === 'new' ? 'New track pack' : pack().name + ' · Pack rules';
      body = stepWindow(screen, c);
    } else if (screen === 'restore') {
      title = 'Restore SQLite backup';
      body =
        '<p>Choose a SlotForge library backup to replace the library on this device.</p><input type="file" name="backupFile" accept=".sqlite,.sqlite3,.db">' +
        (backup
          ? '<p><strong>' +
            esc(backup.name) +
            '</strong> contains ' +
            count(backup.n) +
            ' in ' +
            backup.collections.length +
            ' collections. Restoring replaces the current ' +
            count(pieceCount()) +
            '.' +
            // A backup from this version also carries layouts and STL parts,
            // and replaces the ones on this device.
            (backup.collections.layouts
              ? ' It also replaces every saved layout and STL part with its own ' +
                backup.collections.layouts.length +
                (backup.collections.layouts.length === 1 ? ' layout' : ' layouts') +
                ' and ' +
                (backup.collections.stlParts?.length ?? 0) +
                ((backup.collections.stlParts?.length ?? 0) === 1 ? ' STL part' : ' STL parts') +
                '.'
              : ' Saved layouts and STL parts stay as they are.') +
            '</p>'
          : '') +
        '<div class="lib-footer">' +
        back() +
        (backup ? btn('commit-restore', 'Replace library', 'primary') : '') +
        '</div>';
    } else {
      screen = 'browse';
      body = browse(c);
    }
    dialog.innerHTML =
      (npSteps
        ? '<header class="np-head"><span class="np-badge">' + icon(screen === 'new' ? 'library' : 'settings') + '</span>' +
          '<div><div class="sf-eyebrow">' + (screen === 'new' ? 'New track pack' : 'Pack rules') + '</div>' +
          '<h2 id="lib-title" data-np-title>' + esc(screen === 'new' ? 'Untitled pack' : pack().name) + '</h2></div>' +
          '<span class="np-ready" data-np-ready><span class="np-dot" aria-hidden="true"></span><span></span></span>'
        : '<header class="np-head lib-head"><span class="np-badge">' +
          icon(screen === 'restore' ? 'import' : screen === 'save' ? 'save' : 'library') +
          '</span><div><div class="sf-eyebrow">' +
          esc(screen === 'browse' && c ? 'Track pack' : 'Library') +
          '</div><h2 id="lib-title">' + esc(screen === 'browse' && c ? c.name : title) + '</h2></div>') +
      helpPill('packs') +
      '<button type="button" class="icon-button" aria-label="Close library" data-lib="close">' +
      icon('close') +
      '</button></header>' +
      body +
      '<p class="lib-status" role="status"></p>';
    dialog.classList.toggle('lib-wide', Boolean(npSteps));
    // stepWindow() above sets npSteps for the window of steps.
    if (npSteps) showStep(Math.max(0, (npSteps as readonly PackStep[]).findIndex((s) => s.key === npReturn)));
    npReturn = null;
    syncRuleSpacing();
    note(message);
  }
  function note(text: string, error = false) {
    const out = $('.lib-status');
    if (out) {
      out.textContent = text;
      out.classList.toggle('lib-error', error);
    }
  }
  async function reload() {
    collections = await store.list();
  }
  async function verify(pieces: readonly { name: string; track: LibraryTrack }[], profile: LibraryProfile) {
    for (const [i, piece] of pieces.entries()) {
      note('Checking ' + piece.name + ' · ' + (i + 1) + ' of ' + pieces.length);
      try {
        await validateTrack(trackWithProfile(piece.track, profile));
      } catch (e) {
        throw Error(piece.name + ' — ' + (e as Error).message);
      }
    }
  }
  async function perform(fn: () => Promise<unknown>) {
    if (locked) return;
    locked = true;
    dialog.setAttribute('aria-busy', 'true');
    dialog.querySelectorAll<HTMLInputElement>('button, select, input').forEach((el) => {
      el.disabled = true;
    });
    try {
      await fn();
    } catch (e) {
      note((e as Error).message ?? String(e), true);
    } finally {
      locked = false;
      dialog.removeAttribute('aria-busy');
      dialog.querySelectorAll<HTMLInputElement>('button, select, input').forEach((el) => {
        el.disabled = false;
      });
      // The buttons that only a change makes usable.
      syncPanel();
    }
  }
  async function commitPiece() {
    const { c, work, target } = saveSettings();
    const name = $('[name="itemName"]').value.trim();
    if (!name) throw Error('Enter a piece name.');
    if (target && work.link!.revision !== c.revision)
      throw Error(
        'This collection changed since you opened the piece. Reopen the saved piece, or choose Save as a new piece to keep your edits.',
      );
    const share = $('[name="policy"]:checked')?.value === 'share';
    const profile = share ? profileFromTrack(work.track) : c.profile;
    const track = trackWithProfile(work.track, profile);
    await verify(
      [
        ...(share ? c.pieces.filter((p) => p.id !== replaceId) : []),
        { name, track },
      ],
      profile,
    );
    const id = await store.savePiece(
      c.id,
      { id: replaceId ?? undefined, name, track },
      { expectedRevision: c.revision, ...(share ? { profile } : {}) },
    );
    await reload();
    const saved = pack();
    await openPiece(
      saved,
      saved.pieces.find((p) => p.id === id),
    );
    dialog.close();
  }
  dialog.addEventListener('cancel', (e) => {
    if (locked) e.preventDefault();
  });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  // The pack's trackside form shows the parts its choices use.
  function syncTrackside() {
    const form = $('[data-lib-trackside]');
    if (!form) return;
    syncTracksideControls(form);
    syncPropertyReadouts(form);
  }
  dialog.addEventListener('input', syncTrackside);
  dialog.addEventListener('change', syncTrackside);
  // So does the pack's texture form.
  function syncTexture() {
    const form = $('[data-lib-texture]');
    if (form) syncTextureControls(form);
  }
  dialog.addEventListener('input', syncTexture);
  dialog.addEventListener('change', syncTexture);
  // And its off-road form, where another surface brings its own heights.
  dialog.addEventListener('change', (e) => {
    const control = e.target as HTMLInputElement, form = control.closest?.<HTMLFormElement>('[data-lib-offroad]');
    if (form) syncOffroadControls(form, control.name === 'offroadSurface');
  });
  // A step the user changed sets the pack; a step left alone keeps what
  // the pack starts with.
  const markStep = (e: Event) => {
    const step = (e.target as Element).closest?.<HTMLElement>('form.np-step')?.dataset.step;
    if (step && (step !== 'basics' || screen === 'rules')) npChanged.add(step);
    if (step && panel) note('');
    if (step) syncRail();
  };
  dialog.addEventListener('input', markStep);
  dialog.addEventListener('change', markStep);
  dialog.addEventListener('input', (e) => {
    if ((e.target as HTMLInputElement).name === 'packLanes') syncRuleSpacing();
  });
  dialog.addEventListener('change', (e) => {
    if ((e.target as HTMLInputElement).name === 'startWith') {
      const group = $('[data-new-pack-rules]');
      group.hidden = group.querySelector('fieldset')!.disabled = (e.target as HTMLInputElement).value !== 'empty';
      // The optional steps start again from the chosen pack.
      npValues = startValues((e.target as HTMLInputElement).value);
      npChanged = new Set();
      $('[data-np-optional]').innerHTML = optionalStepForms(npValues);
      showStep(0);
    }
    if ((e.target as HTMLInputElement).name === 'collection') {
      activeId = (e.target as HTMLInputElement).value;
      page = 0;
      copying = false;
      message = '';
      render();
    }
    if ((e.target as HTMLInputElement).name === 'backupFile') {
      const file = (e.target as HTMLInputElement).files![0];
      backup = null;
      message = '';
      render();
      if (file)
        void perform(async () => {
          if (file.size > MAX_LIBRARY_BYTES)
            throw Error(
              'Choose a library backup no larger than ' +
                MAX_LIBRARY_BYTES / 1024 / 1024 +
                ' MiB.',
            );
          const bytes = new Uint8Array(await file.arrayBuffer());
          const incoming = await store.inspectBytes(bytes);
          backup = {
            name: file.name,
            bytes,
            collections: incoming,
            n: incoming.reduce((n, c) => n + c.pieces.length, 0),
          };
          render();
        });
    }
  });
  dialog.addEventListener('submit', (e) => {
    e.preventDefault();
    if (panel) return $('[data-lib="commit-rules"]').click();
    if (npSteps && npStep < npSteps.length - 1) {
      $('[data-lib="np-next"]').click();
      return;
    }
    dialog.querySelector<HTMLElement>('[data-lib^="commit-"]')?.click();
  });
  dialog.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || locked) return;
    const id = b.dataset.lib;
    // The picture buttons and steppers of Track Set's column set a field themselves.
    if (panel && !id) return;
    // A card, Reset and Add track piece show only with a pack open.
    if (b.dataset.openPiece) {
      void perform(async () => {
        const c = pack();
        await openPiece(
          c,
          c.pieces.find((p) => p.id === b.dataset.openPiece),
        );
        dialog.close();
      });
      return;
    }
    if (id === 'undo-rules') {
      message = '';
      render();
      return;
    }
    if (id === 'close') {
      dialog.close();
      return;
    }
    if (b.dataset.npGo) {
      const i = npSteps!.findIndex((s) => s.key === b.dataset.npGo);
      // Basics first: the steps after it need a valid start.
      if (i > 0 && !validSteps(1)) return;
      showStep(i);
      return;
    }
    if (id === 'np-next' || id === 'np-skip') {
      const form = $('.np-step:not([hidden])');
      if (id === 'np-next' && form?.matches('form') && !form.reportValidity()) return;
      showStep(Math.min(npStep + 1, npSteps!.length - 1));
      return;
    }
    if (id === 'np-back') {
      showStep(Math.max(npStep - 1, 0));
      return;
    }
    if (id === 'commit-new' || id === 'commit-rules') {
      if (!validSteps()) return;
      void perform(id === 'commit-new' ? commitNew : commitRules);
      return;
    }
    if (id === 'reset-segments') {
      void perform(async () => {
        const c = pack();
        const work = current();
        const open = work.link?.collectionId === c.id;
        // Save the piece that is open before its pack changes under it.
        if (open) await prepare();
        const fresh = open ? (await reload(), pack()) : c;
        const { changed } = await store.resetSegments(fresh.id, {
          expectedRevision: fresh.revision,
        });
        await reload();
        // The open piece is one of them: open it again as the pack has it now.
        const again = open && pack().pieces.find((p) => p.id === work.link!.pieceId);
        if (again) await openPiece(pack(), again);
        message = changed
          ? count(changed) + (changed === 1 ? ' is' : ' are') + ' whole again: one segment each.'
          : 'Every piece was already whole.';
        npReturn = 'segments';
        render();
      });
      return;
    }
    if (id === 'create-piece') {
      void perform(async () => {
        const c = pack();
        let savedId: string | undefined;
        let revision = c.revision;
        await createPiece!(c, async (recipe) => {
          const track = trackWithProfile(recipe, c.profile);
          await validateTrack(track);
          await prepare();
          savedId = await store.savePiece(
            c.id,
            // A piece without a name is refused by the library, with a message.
            { id: savedId, name: track.sourceName ?? '', track },
            { expectedRevision: revision },
          );
          await reload();
          // The pack was just saved to, so it is there.
          const saved = collections.find((row) => row.id === c.id)!;
          revision = saved.revision;
          await openPiece(
            saved,
            saved.pieces.find((piece) => piece.id === savedId),
          );
          dialog.close();
          return true;
        });
      });
      return;
    }
    if (id === 'commit-piece') {
      if (!$('[data-lib-form]').reportValidity()) return;
      void perform(commitPiece);
      return;
    }
    if (id === 'backup') {
      void perform(async () => {
        download(
          'SlotForge-track-library.sqlite',
          await store.exportBytes(),
          'application/vnd.sqlite3',
        );
        note('SQLite backup downloaded.');
      });
      return;
    }
    if (id === 'commit-restore' && backup) {
      void perform(async () => {
        for (const col of backup!.collections)
          await verify(col.pieces, col.profile);
        await store.importBytes(backup!.bytes, {
          expectedCollections: collections,
        });
        backup = null;
        await reload();
        activeId = collections[0]?.id;
        page = 0;
        screen = 'browse';
        message = 'Library restored.';
        render();
      });
      return;
    }
    if (id === 'copy') {
      copying = true;
      screen = 'save';
    } else if (id === 'save') {
      void perform(async () => {
        await prepare();
        copying = false;
        screen = 'save';
        message = '';
        render();
      });
      return;
    } else if (id === 'next') page++;
    else if (id === 'previous') page--;
    else {
      // Every other button of the dialog has data-lib (cards and steps are
      // handled above); render() shows the pieces for any screen it does not know.
      screen = id ?? 'browse';
      copying = false;
    }
    message = '';
    backup = null;
    render();
  });
  if (panel) {
    listenFriendlyControls(dialog);
    render();
    return {
      id: activeId!, // the pack Track Set has open
      get revision() {
        return active()?.revision ?? -1;
      },
      show: showPanel,
      dirty: () => npChanged.size > 0 || locked,
    };
  }
  render();
  dialog.showModal();
  return undefined;
}
