import './custom-track.css';
import { helpPill } from './help-pill.ts';
import { check, choice, details, esc, field, fmt, icon, more } from './ui.ts';
import { listenFriendlyControls, mountFriendlyControls, syncFriendlyControls } from './friendly-controls.ts';
import { trackParameters, validateTrack } from './track.ts';
import { openCustomTrackEditor } from './custom-track-editor.ts';
import {
  bindCreatorLaneControls,
  creatorLaneControls,
} from './creator-lane-controls.ts';
import {
  applySlotLanes,
  applySlotMode,
  readSlotPosition,
  showSlotAdvice,
  slotFieldNames,
  slotFieldValues,
  slotPositionControls,
  slotSpacingHint,
  snapSlotField,
  syncSlotPositionControls,
} from './slot-position-controls.ts';
import { slotDistances, slotTitle } from './slot-position.ts';
import { matchingFamilyPreview, piecePreview } from './track-piece-preview.ts';
import { defaultStartingGrid } from './geometry/starting-grid.ts';
import { fitUneditedPitGrid } from './starting-grid-controls.ts';
import { ALL_SPECIAL_PIECES, specialTrackParams } from './special-pieces.ts';
import { PIECE_CARDS, PIECE_GROUPS, cardNeeds, packHas, pieceCards } from './piece-cards.ts';
import { applyPackBorders, applyPackOffroad } from './track-pack-rules.ts';
import {
  specialControls,
  specialName,
  specialBorderChoices,
  readSpecialFields,
  syncSpecialControls,
} from './special-piece-controls.ts';
import type { TrackParams } from './track.ts';
import type { CustomTrackEditorOptions } from './custom-track-editor.ts';
import type { SlotControl } from './slot-position-controls.ts';
import type { SpecialPiece } from './special-pieces.ts';
import type { PackRules } from './track-pack-rules.ts';
import type { TrackPiece } from './geometry/import-track.ts';
import type { PackPiece } from './library-database.ts';

/** The curve family last used: saved in the browser, so read back from storage. */
export interface FamilyDefaults {
  r1InnerRadius?: number;
  index?: number;
  matched?: boolean;
  angle?: number;
  gridRadius?: number;
  width?: number;
  lanes?: number;
  laneSpacing?: number;
}
/** The piece the creator hands to onApply. */
export interface CreatedPiece {
  params: TrackParams;
  plan: null;
  sourceName: string;
  curveFamily?: { index: number; r1InnerRadius: number };
}
export interface PieceCreatorOptions {
  track: { params: TrackParams };
  /** Takes a new piece, or one drawn in the path editor; false when it cannot be built. */
  onApply: (track: CreatedPiece | Parameters<CustomTrackEditorOptions['onApply']>[0]) => unknown;
  familyDefaults?: FamilyDefaults | null;
  onFamilyApplied?: (family: FamilyDefaults) => void;
  collectionName?: string;
  packRules?: PackRules | null;
  /** The pieces of the pack now: the page stays open to add more, and marks what the pack has. */
  pieces?: () => readonly PackPiece[];
  /** Takes a piece drawn in the path editor, where it differs from onApply. */
  onDrawn?: PieceCreatorOptions['onApply'];
  onClose?: () => void;
}

const radiusOptions = Array.from({ length: 8 }, (_, i) => [
  String(i + 1),
  'R' + (i + 1),
]);
const slotFields = slotFieldNames('pc');

export function openTrackPieceCreator({
  track,
  onApply,
  familyDefaults,
  onFamilyApplied,
  collectionName,
  packRules,
  pieces,
  onDrawn,
  onClose,
}: PieceCreatorOptions) {
  const base = trackParameters(track.params);
  delete base.special;
  delete base.startingGrid;
  // A new piece starts with a centred slot, whatever it was started from.
  delete base.slotPosition;
  const dialog = document.createElement('dialog');
  dialog.className = 'custom-track-editor piece-creator add-pieces';
  dialog.setAttribute('aria-labelledby', 'piece-creator-title');
  const r1 = packRules?.r1InnerRadius ?? familyDefaults?.r1InnerRadius ?? 200;
  const index = familyDefaults?.index ?? 1;
  const mode = familyDefaults?.matched === false ? 'independent' : 'family';
  const dimensions =
    packRules ?? (collectionName ? { ...base, ...familyDefaults } : base);
  dialog.innerHTML = `
    <header><h2 id="piece-creator-title">${collectionName ? 'Add pieces' : 'Create a track piece'}</h2>${collectionName ? '<p class="hint">to ' + esc(collectionName) + '</p>' : ''}
      <label class="pc-search">${icon('search')}<input type="search" data-pc-search placeholder="Search pieces" aria-label="Search pieces"></label>
      ${helpPill('new-piece')}<button type="button" class="secondary" data-close>${pieces ? 'Back to the piece' : 'Cancel'}</button></header>
    <nav class="pc-cats" aria-label="Kinds of piece">${[{ id: 'all', title: 'All pieces', cards: PIECE_CARDS }, ...PIECE_GROUPS]
      .map((g) => '<button type="button" data-cat="' + g.id + '" aria-pressed="' + (g.id === 'all') + '">' + esc(g.title) + '<span>' + g.cards.length + '</span></button>')
      .join('')}</nav>
    <div class="pc-cards" role="group" aria-label="Pieces">${pieceCards({ ...base, width: dimensions.width!, lanes: dimensions.lanes!, laneSpacing: dimensions.laneSpacing! }, Boolean(packRules))}
      <p class="hint" data-pc-none hidden>Nothing found. Try a shorter word, such as pit or lane.</p></div>
    <div class="pc-detail"><div class="ct-body pc-body">
      <div class="pc-preview"><div class="pc-footprint"><svg data-piece-preview role="img" aria-label="Track outline and guide slots"></svg></div></div>
      <h2 data-pc-title></h2><p class="hint" data-pc-text></p>
      <form class="ct-controls"><div class="property-scroll">
        <div hidden>${choice('pcSpecial', 'Special piece', 'hairpin', ALL_SPECIAL_PIECES as unknown as [string, string][])}</div>
        <label class="ct-name">Piece name<input class="text" data-piece-name maxlength="100"></label>
        <div data-for="straight">${details('Size', field('pcLength', 'Length', base.length, 'mm', { min: 1, max: 20000 }) +
          check('pcStartingGrid', 'Starting grid', false), true)}</div>
        <div data-for="curve">${details('Bend', `
          ${choice('pcMode', 'Radius', mode, [
            ['family', 'Fits beside the others'],
            ['independent', 'My own radius'],
          ])}
          <div data-family>
            ${choice('pcIndex', 'Which one', String(index), radiusOptions)}
            ${field('pcBase', 'Inside radius of R1', r1, 'mm', { min: 0.01, max: 20000 })}
          </div>
          ${field('pcInner', 'Inside radius', r1, 'mm', { min: 0.01, max: 20000 })}
          ${field('pcAngle', 'Angle', packRules?.angle ?? familyDefaults?.angle ?? 45, '°', { min: 0.1, max: 359 })}
          <p class="hint" data-family-note></p>
          ${more('The radii side by side', '<div data-family-graphic></div>').replace('class="more"', 'class="more pc-family" data-family-preview hidden')}`, true)}
        </div>
        <div data-for="special" hidden>
          ${details('This piece', '<div data-special-controls></div>', true)}
          ${details('Borders', choice('pcBorderSide', 'Which borders', base.borderSide, specialBorderChoices), true)}
        </div>
        <div data-lanes-section>${details('Lanes', `
        <div class="lane-diagram" data-lane-diagram></div>
        ${field('pcWidth', 'Road width', dimensions.width, 'mm', { min: 2, max: 5000 })}
        ${field('pcLanes', 'Number of lanes', dimensions.lanes, '', { min: 1, max: 8, step: 1 })}
        ${field('pcSpacing', 'Distance between lanes', dimensions.laneSpacing, 'mm', { min: 0.1, max: 1000 })}
        ${slotSpacingHint(base)}
        ${packRules ? '<p class="hint">Road width, lanes and joints follow the pack. You can change everything after adding.</p>' : ''}
        ${creatorLaneControls()}
        ${slotPositionControls({ ...base, kind: 'curve', width: dimensions.width, lanes: dimensions.lanes, laneSpacing: dimensions.laneSpacing }, slotFields)}
        <p class="hint" data-slot-lengths></p>`, true)}</div>
      </div></form>
    </div>
    <footer><span role="status" data-ct-status></span><button type="button" class="primary" data-pc-apply>${collectionName ? 'Add to pack' : 'Use track piece'}</button></footer>`;
  document.body.append(dialog);
  // Every selector names a part of the markup above.
  const get = <E extends Element = HTMLElement>(selector: string) => dialog.querySelector<E>(selector)!;
  const input = (name: string) => get<HTMLInputElement>('[name="' + name + '"]');
  const number = (name: string) => input(name).valueAsNumber;
  const name = get<HTMLInputElement>('[data-piece-name]');
  const commit = get<HTMLButtonElement>('[data-pc-apply]');
  const status = get('[data-ct-status]');
  const lanes = bindCreatorLaneControls(dialog, base.laneAdjustment);
  // The same pictures, steppers and switches as the settings of Track Set.
  const form = get<HTMLFormElement>('.ct-controls');
  form.addEventListener('submit', (e) => e.preventDefault());
  mountFriendlyControls(form);
  listenFriendlyControls(form);
  if (packRules) {
    for (const key of ['pcWidth', 'pcLanes', 'pcSpacing', 'pcBase'])
      input(key).readOnly = true;
  }
  let shape = 'curve',
    cardId = 'curve',
    added = '',
    editingName = false,
    busy = false,
    recipe: CreatedPiece | null | undefined;
  let activeSpecial: string | undefined;
  const templateDrafts = new Map<string, Record<string, unknown>>();

  function readSpecial() {
    const settings: Record<string, unknown> = {};
    for (const el of get('[data-special-controls]').querySelectorAll<HTMLInputElement>(
      'input[name], select[name]',
    )) {
      if (el.type === 'checkbox') settings[el.name] = el.checked;
      else settings[el.name] = el.type === 'number' ? el.valueAsNumber : el.value;
    }
    return settings;
  }

  function refresh(changed?: unknown) {
    const curve = shape === 'curve';
    const special = shape === 'special';
    const grid = shape === 'straight' && input('pcStartingGrid').checked;
    if (shape === 'straight' && cardId !== 'powerFeed') cardId = grid ? 'grid' : 'straight';
    const card = PIECE_CARDS.find((c) => c.id === cardId)!; // cardId is one of them
    const drawn = ['freeform', 'flowing', 'bezier'].includes(shape);
    const need = cardNeeds(card, number('pcLanes'));
    const family = curve && input('pcMode').value === 'family';
    const r1InnerRadius = number('pcBase'),
      index = Number(input('pcIndex').value);
    const width = number('pcWidth'),
      angle = number('pcAngle');
    const spacing = input('pcSpacing');
    const single = number('pcLanes') === 1;
    spacing.closest('label')!.hidden = single;
    if (single && !spacing.validity.valid) spacing.value = spacing.defaultValue;
    if (family) {
      const inner = r1InnerRadius + (index - 1) * width;
      input('pcInner').value = (Number.isFinite(inner)
        ? Number(inner.toFixed(8))
        : '') as unknown as string;
    }
    input('pcInner').readOnly = family;
    for (const button of dialog.querySelectorAll<HTMLElement>('[data-card]')) {
      const own = PIECE_CARDS.find((c) => c.id === button.dataset.card)!;
      button.setAttribute('aria-pressed', String(own === card));
      button.querySelector<HTMLElement>('.pc-tag')!.hidden = !pieces || !packHas(own, pieces());
    }
    get('[data-pc-title]').textContent = card.name;
    get('[data-pc-text]').textContent = card.text;
    get('.ct-controls').hidden = drawn || Boolean(need && packRules);
    commit.textContent = drawn ? 'Start drawing' : added && added === cardId ? 'Add another' : collectionName ? 'Add to pack' : 'Use track piece';
    get('[data-piece-preview]').classList.toggle('lib-thumb', drawn || Boolean(need));
    if (drawn || need) {
      recipe = null;
      get('[data-piece-preview]').setAttribute('viewBox', '0 0 144 72');
      // The card's own picture: this road cannot draw the piece.
      get('[data-piece-preview]').innerHTML = dialog.querySelector('[data-card="' + cardId + '"] .lib-thumb')?.innerHTML ?? '';
      const box = dialog.querySelector('[data-card="' + cardId + '"] .lib-thumb')?.getAttribute('viewBox');
      if (box) get('[data-piece-preview]').setAttribute('viewBox', box);
      const lanesNow = number('pcLanes');
      status.textContent = need
        ? need + '. ' + (collectionName ?? 'This road') + ' has ' + (lanesNow === 1 ? 'one' : lanesNow) + '.'
        : 'You draw it on a full page. The road width and lanes come from your ' + (packRules ? 'pack.' : 'settings.');
      status.classList.toggle('ct-error', Boolean(need));
      commit.disabled = busy || Boolean(need);
      return;
    }
    for (const el of dialog.querySelectorAll<HTMLElement>('[data-for]'))
      el.hidden = el.dataset.for !== shape;
    get('[data-family]').hidden = !family;
    get('[data-family-preview]').hidden = !family;
    const template = input('pcSpecial').value;
    const source = {
      ...base,
      width,
      lanes: number('pcLanes'),
      laneSpacing: number('pcSpacing'),
    };
    let templateParams: ReturnType<typeof specialTrackParams> | undefined;
    if (special) {
      templateParams = specialTrackParams(template, source);
      if (activeSpecial !== template) {
        if (activeSpecial) templateDrafts.set(activeSpecial, readSpecial());
        const controls = get('[data-special-controls]');
        controls.innerHTML = specialControls(templateParams as SpecialPiece, { creating: true });
        for (const el of controls.querySelectorAll<HTMLInputElement>('input, select')) {
          const old = templateDrafts.get(template)?.[el.name];
          if (old === undefined) continue;
          if (el.type === 'checkbox') el.checked = old as boolean;
          else el.value = Number.isNaN(old) ? '' : old as string;
        }
        mountFriendlyControls(controls);
        activeSpecial = template;
      }
      syncSpecialControls(dialog as unknown as HTMLFormElement); // the creator's controls have no form; nothing here reads form.elements
    }
    const params = special ? templateParams! : { ...source, kind: shape };
    delete params.curveGridRadius;
    if (curve) {
      params.angle = angle;
      params.radius = number('pcInner') + width / 2;
      if (family)
        params.curveGridRadius =
          familyDefaults?.gridRadius &&
          r1InnerRadius + index * width <= familyDefaults.gridRadius
            ? familyDefaults.gridRadius
            : Math.min(25000, r1InnerRadius + 8 * width);
    } else if (special) {
      const fields = readSpecial();
      readSpecialFields(fields, params);
      Object.assign(params, fields, {
        borderSide: input('pcBorderSide').value,
      });
    } else params.length = number('pcLength');
    // Openings on every strip in the middle, where the wires are soldered on.
    if (cardId === 'powerFeed') Object.assign(params, { braidFeedSide: 'both', braidFeedLane: 0, braidFeedStations: [0.5] });
    // A new straight or corner has the borders of its pack.
    if (!special && packRules?.borders) applyPackBorders(params, packRules.borders);
    // And its off-road surface; the wires of a power feed need a plain road.
    if (!special && cardId !== 'powerFeed' && packRules?.offroad) applyPackOffroad(params, packRules.offroad);
    const adjustment = special ? null : lanes(params, changed);
    if (special) get('[data-lane-editor]').hidden = true;
    if (adjustment) params.laneAdjustment = adjustment;
    else delete params.laneAdjustment;
    syncSlotPositionControls(dialog, {
      kind: shape,
      lanes: params.lanes,
      // A diamond or a pit shows the controls with one distance; the other
      // specials hide them.
      special: special ? input('pcSpecial').value || true : false,
      squeeze: Boolean(adjustment),
      spacing: input('pcSpacing').value,
    });
    const slot = readSlotPosition(slotFieldValues(dialog, slotFields), params);
    if (slot) params.slotPosition = slot;
    else delete params.slotPosition;
    showSlotAdvice(dialog, params);
    // A special piece takes its lanes from the pack: nothing is left to set.
    get('[data-lane-diagram]').hidden = special;
    get('[data-lanes-section]').hidden = special && Boolean(packRules) && get('[data-slot-position]').hidden;
    syncFriendlyControls(form);
    const slotName =
      slot && [...slotDistances(params, 0), ...slotDistances(params, 1)].every(Number.isFinite)
        ? ' · ' + slotTitle(params)
        : '';
    if (!editingName)
      name.value =
        (special
          ? specialName(template)
          : curve
            ? (family ? 'R' + index + ' corner' : 'Corner') +
              (Number.isFinite(angle) ? ' · ' + angle + '°' : '')
            : (cardId === 'powerFeed' ? card.name : grid ? 'Starting grid' : 'Straight') +
              (Number.isFinite(number('pcLength'))
                ? ' · ' + number('pcLength') + ' mm'
                : '')) +
        slotName;
    try {
      if (
        [...dialog.querySelectorAll<HTMLInputElement>('input[type="number"]')].some(
          (el) => !el.disabled && !el.closest('[hidden]') && !el.validity.valid,
        )
      )
        throw Error('Enter a valid measurement in each visible field.');
      if (grid) params.startingGrid = defaultStartingGrid(params as TrackPiece);
      validateTrack(params);
      fitUneditedPitGrid(dialog, params);
      recipe = { params, plan: null, sourceName: name.value.trim() };
      if (family) recipe.curveFamily = { index, r1InnerRadius };
      const preview = piecePreview(params);
      const svg = get('[data-piece-preview]');
      svg.setAttribute('viewBox', preview.viewBox);
      svg.innerHTML = preview.marks;
      get('[data-slot-lengths]').textContent = preview.lengths.length
        ? 'Slot lengths · ' + preview.lengths.map(fmt).join(' / ') + ' mm'
        : '';
      if (family) {
        const familyView = matchingFamilyPreview(r1InnerRadius, width, index);
        get('[data-family-graphic]').innerHTML =
          familyView.diagram + familyView.table;
        const turns = 360 / angle;
        // Slot 1 of the next radius out sits beside the last slot of this one.
        const slots = slot ? slotDistances(params, 0) : [];
        const span = slots.length
          ? slots.at(-1)! - slots[0]
          : (params.lanes - 1) * params.laneSpacing;
        get('[data-family-note]').textContent =
          'Nesting shown at 90°. ' +
          (Number.isInteger(turns)
            ? turns + ' pieces make a full circle. '
            : '') +
          'Slot spacing across adjacent radii is ' +
          fmt(width - span) +
          (slot ? ' mm when every radius uses this slot position.' : ' mm.');
      } else get('[data-family-note]').textContent = '';
      status.textContent = recipe.sourceName
        ? added && added === cardId ? 'Added to ' + collectionName + '.' : ''
        : 'Enter a name for this piece.';
      status.classList.remove('ct-error');
    } catch (err) {
      recipe = null;
      get('[data-piece-preview]').replaceChildren();
      get('[data-family-graphic]').replaceChildren();
      get('[data-slot-lengths]').textContent = '';
      get('[data-family-note]').textContent = '';
      status.textContent = (err as Error).message;
      status.classList.add('ct-error');
    }
    commit.disabled = busy || !recipe?.sourceName;
  }

  dialog.addEventListener('input', (e) => {
    if ((e.target as Element).matches('[data-pc-search]')) return find((e.target as HTMLInputElement).value);
    if (e.target === name) editingName = true;
    // The Centred / Off-centre switch sets the edge field it stands for, and
    // the Lanes choice carries the slot positions into the mode it opens.
    applySlotLanes(e.target as SlotControl, number('pcSpacing'), slotFields);
    refresh(applySlotMode(e.target as SlotControl) ?? e.target);
  });
  dialog.addEventListener('change', (e) => {
    if (snapSlotField(e.target as HTMLInputElement, slotFields)) refresh(e.target);
  });
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('cancel', (e) => {
    if (busy) e.preventDefault();
  });
  dialog.addEventListener('close', () => { dialog.remove(); onClose?.(); }, { once: true });
  // One kind of piece, or the pieces a word is in.
  function find(word: string, cat = 'all') {
    const q = word.trim().toLowerCase();
    let any = false;
    for (const group of PIECE_GROUPS) {
      const section = get('[data-group="' + group.id + '"]');
      let shown = 0;
      for (const c of group.cards) {
        const on = (cat === 'all' || cat === group.id) && (!q || (c.name + ' ' + c.text + ' ' + group.title).toLowerCase().includes(q));
        get('[data-card="' + c.id + '"]').hidden = !on;
        if (on) shown++;
      }
      section.hidden = !shown;
      any ||= shown > 0;
    }
    get('[data-pc-none]').hidden = any;
    for (const b of dialog.querySelectorAll<HTMLElement>('[data-cat]')) b.setAttribute('aria-pressed', String(b.dataset.cat === cat));
  }
  // After adding: every control again, the choices drawn afresh with the answers this piece allows.
  function unlock() {
    for (const control of dialog.querySelectorAll<HTMLButtonElement>('button,input,select')) control.disabled = false;
    for (const group of form.querySelectorAll<HTMLElement>('[data-pick-for]')) delete group.dataset.drawn;
  }
  dialog.addEventListener('click', async (e) => {
    e.stopPropagation();
    const button = (e.target as Element).closest('button');
    if (!button || busy) return;
    if (button.hasAttribute('data-close')) return dialog.close();
    if (button.dataset.cat) {
      get<HTMLInputElement>('[data-pc-search]').value = '';
      return find('', button.dataset.cat);
    }
    const nextShape = button.dataset.shape;
    // The drawn shapes open the path editor: through points, as a curve or as a Bezier path.
    if (button === commit && (shape === 'freeform' || shape === 'flowing' || shape === 'bezier')) {
      const params = { ...base, ...(recipe?.params || {}), kind: 'import' };
      delete params.special;
      delete params.curveGridRadius;
      // A freeform path keeps its slot where it is drawn.
      delete params.slotPosition;
      if (params.laneAdjustment)
        params.laneAdjustment = { ...params.laneAdjustment, anchor: 'centre' };
      dialog.close();
      openCustomTrackEditor({
        track: {
          params,
          plan: null,
          sourceName: editingName ? name.value.trim() : '',
        },
        onApply: onDrawn ?? onApply,
        collectionName,
        packRules,
        shape: shape === 'freeform' ? undefined : shape,
      });
    } else if (nextShape) {
      if (button.dataset.special) input('pcSpecial').value = button.dataset.special;
      shape = nextShape;
      if (cardId !== button.dataset.card) added = '';
      cardId = button.dataset.card!; // every shape button is a card
      editingName = false;
      if (shape === 'straight') input('pcStartingGrid').checked = cardId === 'grid';
      input('pcStartingGrid').closest('label')!.hidden = cardId === 'powerFeed';
      refresh();
      get('.pc-body').scrollTop = 0;
    } else if (button === commit && recipe?.sourceName) {
      busy = true;
      for (const control of dialog.querySelectorAll<HTMLButtonElement>('button,input,select'))
        control.disabled = true;
      const applied = recipe;
      try {
        if ((await onApply(applied)) === false)
          throw Error(
            'Could not build this track piece with its current settings.',
          );
        if (shape === 'curve')
          onFamilyApplied?.({
            index: Number(input('pcIndex').value),
            matched: Boolean(applied.curveFamily),
            ...(!packRules && {
              r1InnerRadius: number('pcBase'),
              angle: applied.params.angle,
            }),
            ...(applied.curveFamily &&
              !packRules && {
                width: applied.params.width,
                lanes: applied.params.lanes,
                laneSpacing: applied.params.laneSpacing,
              }),
          });
        if (pieces) {
          // The page stays open for the next piece.
          busy = false;
          unlock();
          added = cardId;
          editingName = false;
          refresh();
          commit.focus();
          return;
        }
        dialog.close();
      } catch (err) {
        busy = false;
        unlock();
        refresh();
        status.textContent = (err as Error).message;
        status.classList.add('ct-error');
      }
    }
  });
  refresh();
  dialog.showModal();
  return dialog;
}

