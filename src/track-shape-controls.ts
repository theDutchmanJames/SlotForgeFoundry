import { syncSlopeControls } from './slope-controls.ts';
import { syncTextureControls } from './texture-controls.ts';
import { choice, details, field, fmt } from './ui.ts';
import { importedTrackPaths } from './geometry/import-track.ts';
import { nativePath } from './track.ts';
import { readSpecialFields, syncSpecialControls } from './special-piece-controls.ts';
import { pitOnRoad } from './geometry/special-junction-layout.ts';
import { readStartingGridFields, syncStartingGridControls } from './starting-grid-controls.ts';
import { syncRoadMarkingFields } from './paint-controls.ts';
import { consumeSlotFields, syncSlotPositionControls } from './slot-position-controls.ts';
import { syncTracksideControls } from './trackside-controls.ts';
import { readOffroadFields, syncOffroadControls } from './offroad-controls.ts';
import type { TrackParams } from './track.ts';
import type { TrackPiece } from './geometry/import-track.ts';
import type { JunctionPiece } from './geometry/special-junction-paths.ts';
import type { BorderSide } from './geometry/placements.ts';
import type { BorderEnds } from './geometry/border-ends.ts';

/** The piece whose border ends and shape the form shows. */
export interface ShapeTrack {
  params: TrackParams;
  plan?: { flatCrossing?: unknown } | null;
  custom?: unknown;
}
type Side = keyof typeof sideTitles;
type End = keyof BorderEnds;

export function laneLayoutControls(p: TrackParams) {
  const a = p.laneAdjustment;
  return (
    choice('laneMode', 'Distance along the piece', a?.mode ?? 'uniform', [
      ['uniform', 'Uniform'],
      ['squeeze', 'Squeeze'],
      ['spread', 'Spread'],
    ]) +
    '<fieldset class="border-apex-fields" data-lane-adjustment>' +
    field(
      'laneMiddle',
      'Distance in the middle',
      a?.spacingMm ?? suggestedSpacing(p.laneSpacing, 'squeeze'),
      'mm',
      { min: 0.1, max: 1000 },
    ) +
    (p.kind === 'curve'
      ? choice('laneAnchor', 'Corner alignment', a?.anchor ?? 'centre', [
          ['centre', 'Move lanes around the centre'],
          ['inner', 'Keep the inside lane fixed'],
        ])
      : '') +
    '<p class="hint">The slots and braids return to normal spacing at both ends.</p></fieldset>'
  );
}

export const suggestedSpacing = (spacing: number, mode: string) =>
  Number((spacing * (mode === 'spread' ? 1.15 : 0.8)).toFixed(3));

const importedLengths = new WeakMap<object, { width: number; outer: number; inner: number }>();
const racingLengths = new WeakMap<object, { inner: number; outer: number }>();
export function borderRunLength(track: ShapeTrack, side: string) {
  const p = track.params,
    sign = side === 'inner' ? -1 : 1;
  // Diamond angles give each exposed arm a different length. Its shared tip
  // control is measured as a percentage of each arm's own edge.
  if (p.special?.type === 'diamond') return 100;
  if (p.special?.type === 'pit') return pitOnRoad(p as unknown as JunctionPiece).path.edgeLength(sign);
  if (['chicane','duel','hairpin','r0Crossover','crossover'].includes(p.special?.type as string)) {
    if (!racingLengths.has(p)) {
      const path = nativePath(p);
      racingLengths.set(p,{ inner: path.edgeLength!(-1), outer: path.edgeLength!(1) }); // a racing path has edgeLength
    }
    return racingLengths.get(p)![side as Side];
  }
  if (p.kind === 'straight') return p.length;
  if (p.kind === 'curve')
    return ((p.radius + (sign * p.width) / 2) * p.angle * Math.PI) / 180;
  if (!track.plan || track.plan.flatCrossing || (track.custom as { closed?: boolean } | undefined)?.closed) return 0;
  let cached = importedLengths.get(track.plan);
  if (cached?.width !== p.width) {
    const { path } = importedTrackPaths(p as TrackPiece, track.plan);
    cached = {
      width: p.width,
      outer: path?.edgeLength(1) ?? 0,
      inner: path?.edgeLength(-1) ?? 0,
    };
    importedLengths.set(track.plan, cached);
  }
  return cached[side as Side];
}

const sideTitles = { outer: 'Outside', inner: 'Inside' };
const endTitles = { start: 'Start', finish: 'End' };
const shapeChoices: [string, string][] = [
  ['continue', 'Runs on, square'],
  ['rounded', 'Rounded'],
  ['tapered', 'Tapered'],
  ['s-curve', 'S-curve'],
  ['square', 'Stops here, cut square'],
];
export const endFieldKey = (side: string, end: string) =>
  side + (end === 'start' ? 'Start' : 'Finish');
export function borderEndControls(track: ShapeTrack, activeSide: string) {
  if (activeSide === 'none') return '';
  const diamond = track.params.special?.type === 'diamond';
  const active = Object.keys(sideTitles).filter(
    (s) => s === activeSide || activeSide === 'both',
  );
  const body = active
    .map((side) => {
      const total = borderRunLength(track, side);
      if (!(total > 0)) return '';
      return Object.keys(endTitles)
        .map((end) => {
          const key = endFieldKey(side, end),
            value = track.params.borderEnds?.[side as BorderSide]?.[end as End];
          const at = value?.at ?? (end === 'start' ? 0 : 1);
          return (
            '<div data-border-end="' +
            key +
            '">' +
            choice(
              key + 'Shape',
              sideTitles[side as Side] + ' border, ' + endTitles[end as End].toLowerCase(),
              value?.shape ?? 'continue',
              shapeChoices,
            ) +
            '<fieldset class="border-apex-fields" data-end-options>' +
            choice(key + 'Length', 'Finish length', value?.length ?? 'short', [
              ['short', 'Short'],
              ['long', 'Long'],
            ]) +
            field(
              key + 'Distance',
              diamond ? 'Tip along each arm' : 'Stops at, from the start',
              Number((at * total).toFixed(6)),
              diamond ? '%' : 'mm',
              { min: 0, max: Math.ceil(total * 1e6) / 1e6 },
            ) +
            '</fieldset></div>'
          );
        })
        .join('');
    })
    .join('');
  return body
    ? details(
        'Ends',
        body +
          (diamond
            ? '<p class="hint">Entry arms run from the port to the crossing. Exit arms run from the crossing to the port. Each tip is measured along its own arm.</p>'
            : '<p class="hint">Measure along the road edge from the start of the piece. Set an exit tip partway along a straight to leave the rest bare.</p>'),
        true,
      )
    : '<p class="hint">A shaped border end needs an open road with two identifiable ends.</p>';
}

export function syncTrackShapeControls(form: HTMLFormElement | null | undefined) {
  if (!form) return;
  syncSpecialControls(form);
  syncRoadMarkingFields(form);
  syncStartingGridControls(form);
  const e = form.elements as unknown as Record<string, HTMLInputElement>,
    mode = e.laneMode;
  if (e.reinforcement) {
    const ribs = form.querySelector<HTMLFieldSetElement>('[data-underside-ribs]')!;
    const spacing = form.querySelector<HTMLFieldSetElement>('[data-rib-spacing]')!;
    ribs.hidden = ribs.disabled = !e.hollow.checked;
    spacing.hidden = spacing.disabled = !e.reinforcement.checked;
  }
  if (e.endStop) {
    const stop = form.querySelector<HTMLFieldSetElement>('[data-end-stop]')!;
    stop.hidden = stop.disabled = !e.endStop.checked;
  }
  syncTracksideControls(form);
  syncTextureControls(form);
  syncOffroadControls(form);
  syncSlopeControls(form);
  if (e.braidStyle)
    for (const group of form.querySelectorAll<HTMLFieldSetElement>('[data-braid-style]'))
      group.hidden = group.disabled = group.dataset.braidStyle !== e.braidStyle.value;
  if (e.slotEdge)
    syncSlotPositionControls(form, {
      kind: e.kind?.value as string,
      lanes: e.lanes?.value,
      squeeze: Number(e.lanes?.value) >= 2 && Boolean(mode) && mode.value !== 'uniform',
      spacing: e.laneSpacing?.value,
    });
  if (e.laneSpacing) {
    const single = Number(e.lanes.value) === 1;
    form.querySelector<HTMLElement>('[data-lane-spacing-controls]')!.hidden = single;
    // One lane runs down the centre unless Slot position moves it.
    // A drawn piece sets its slot in its drawing.
    const centred = form.querySelector<HTMLElement>('[data-centred-lane]')!;
    centred.hidden =
      !single || (e.slotEdge?.value ?? 'centre') !== 'centre' || centred.dataset?.drawnSlot !== undefined;
    e.laneSpacing.disabled = single;
  }
  if (mode) {
    mode.disabled = Number(e.lanes.value) < 2;
    const group = form.querySelector<HTMLFieldSetElement>('[data-lane-adjustment]')!;
    group.hidden = group.disabled = mode.disabled || mode.value === 'uniform';
  }
  for (const row of form.querySelectorAll<HTMLElement>('[data-border-end]')) {
    const group = row.querySelector('fieldset')!;
    group.hidden = group.disabled =
      e[row.dataset.borderEnd + 'Shape'].value === 'continue';
  }
}

// Consume inspector-only fields before ordinary model parameters are assigned.
// any: raw form values
export function readTrackShapeFields(page: Record<string, any>, track: ShapeTrack) {
  const fields = { ...page },
    p = track.params;
  readSpecialFields(fields,p);
  // The slot comes first: a new grid mark is sized to the road beside it.
  consumeSlotFields(fields, p);
  readStartingGridFields(fields,p);
  readOffroadFields(fields, p as unknown as Record<string, unknown>);
  if (Number(fields.lanes) === 1 && !(fields.laneSpacing >= 0.1 && fields.laneSpacing <= 1000))
    delete fields.laneSpacing;
  if (Object.hasOwn(fields, 'laneMode')) {
    if (Number(fields.lanes) < 2 || fields.laneMode === 'uniform')
      delete p.laneAdjustment;
    else
      p.laneAdjustment = {
        version: 1,
        mode: fields.laneMode,
        spacingMm: fields.laneMiddle,
        anchor:
          (fields.kind ?? p.kind) === 'curve'
            ? (fields.laneAnchor ?? 'centre')
            : 'centre',
      };
    delete fields.laneMode;
    delete fields.laneMiddle;
    delete fields.laneAnchor;
  }
  let ends: Partial<Record<string, BorderEnds>> | undefined;
  for (const side of Object.keys(sideTitles))
    for (const end of Object.keys(endTitles)) {
      const key = endFieldKey(side, end),
        shape = fields[key + 'Shape'];
      if (shape === undefined) continue;
      ends ??= structuredClone(p.borderEnds ?? {});
      if (shape === 'continue') {
        if (ends[side]) delete ends[side][end as End];
      } else {
        const total = borderRunLength(track, side),
          distance = fields[key + 'Distance'];
        if (!(total > 0 && distance >= 0 && distance <= total + 1e-6))
          throw Error(
            'Set the ' +
              sideTitles[side as Side].toLowerCase() +
              ' ' +
              endTitles[end as End].toLowerCase() +
              ' tip between 0 and ' +
              fmt(total) +
              (p.special?.type === 'diamond' ? '%.' : ' mm.'),
          );
        const oldAt = ends[side]?.[end as End]?.at;
        const at =
          Number.isFinite(oldAt) &&
          Math.abs(distance - oldAt! * total) < 0.000001
            ? oldAt!
            : Math.min(1, distance / total);
        (ends[side] ??= {})[end as End] = {
          shape,
          length: fields[key + 'Length'],
          at,
        };
      }
      if (ends[side] && !Object.keys(ends[side]).length) delete ends[side];
      delete fields[key + 'Shape'];
      delete fields[key + 'Distance'];
      delete fields[key + 'Length'];
    }
  if (ends && Object.keys(ends).length) p.borderEnds = ends;
  else if (ends) delete p.borderEnds;
  return fields;
}
