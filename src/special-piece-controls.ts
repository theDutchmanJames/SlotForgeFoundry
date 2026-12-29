import { check, choice, esc, field, fmt } from './ui.ts';
import { islandRuns, specialAssemblyNotes, specialPieceName } from './special-pieces.ts';
import { r0CrossingAngle, r0Segments, swapAngle, swapLengthOf, swapRoad, type RacingPiece } from './special-racing.ts';
import {
  TURNOUT_LIMITS,
  TURNOUT_MODE_HINTS,
  TURNOUT_MODES,
  turnoutHasBlade,
  turnoutSettings,
} from './geometry/turnout-layout.ts';
import { TURNOUT_DRIVE, turnoutMotor } from './geometry/turnout-drive.ts';
import { ACTUATOR_THROW_LIMITS, PIT_MOTOR_LIMITS, pitMotorSettings } from './geometry/pit-motor-settings.ts';
import { maxPitMotorHeight, motorMountFit } from './geometry/pit-motor-mount.ts';
import { pitEyeHardware } from './geometry/pit-turnout.ts';
import { BRAID_DISTANCE_LIMITS } from './geometry/pit-braids.ts';
import { LANE_CHANGE_DEFAULTS, LANE_CHANGE_LAYOUTS, LANE_CHANGE_LIMITS, laneChangeBend, laneChangeLength, laneChangeSettings } from './geometry/lane-change.ts';
import { pitDividerControl } from './paint-controls.ts';
import { pitGridControls, readPitGridFields, syncPitGridControls } from './starting-grid-controls.ts';
import type { SpecialPiece, SpecialSettings } from './special-pieces.ts';
import type { TrackParams } from './track.ts';
import type { PitMotorSettings } from './geometry/pit-motor-settings.ts';
import type { JunctionPiece } from './geometry/special-junction-paths.ts';
import { PIT_ENDS, PIT_TRANSITION_LIMITS, pitCurve, pitLengthFor, pitOnRoad, pitRoadWidth, pitTransitionLength } from './geometry/special-junction-layout.ts';

/** The form's named controls. */
type FormControls = Record<string, HTMLInputElement>;

export const specialName = (type: string) => specialPieceName(type);

export const specialBorderChoices: [string, string][] = [
  ['none', 'None'],
  ['outer', 'Outside / left'],
  ['inner', 'Inside / right'],
  ['both', 'Both'],
];

const descriptions = {
  hairpin:
    'Both slots cross twice and return to their original side. Each driver keeps a separate electrical circuit.',
  r0Crossover:
    'Half a turn on one filled half disc, both ends on its straight edge. Each lane is a half circle of the lane radius, so both lanes are exactly as long; they cross once at the top and leave on the other side.',
  crossover:
    'The two lanes change sides, so every car drives both lanes and both lanes become equally long over a lap. Each driver keeps a separate electrical circuit.',
  duel: 'Two fixed racing lines take different apexes and rejoin the pack at its usual lane spacing.',
  chicane:
    'The road steps sideways and returns to its starting line. Use a smaller radius for a sharper turn, or give the exit more room to flow.',
  diamond:
    'Two roads cross at surface level. Each slot continues to the opposite arm, with insulating gaps in the braid at each intersection.',
  pit: 'Each pit uses its own lane’s controller. Choose Bottom in Track Set to see the crank move with the flipper.',
  timing:
    'Choose the detector you plan to fit. Optical gates keep the running braids continuous. Dead strips isolate a short sensing section in each lane.',
  turnout:
    'One lane splits in two. The area around the split is a separate insert. It goes in from below with two screws, so you can swap it without lifting the braid.',
  laneChange:
    'For a digital track: a car can cross into the next lane. A flipper at each crossing, set by your lane-change electronics, sends it across or lets it run straight on.',
};

const motorBodyFields = ['motorLength', 'motorWidth', 'motorHeight', 'plungerProjection', 'motorStroke'];
const motorLabels = {
  rodDiameter: 'Pushrod diameter',
  eyeDiameter: 'Crank hole diameter',
  motorLength: 'Body length',
  motorWidth: 'Body width',
  motorHeight: 'Body height',
  plungerProjection: 'Retracted plunger reach',
  motorStroke: 'Usable stroke',
};
const specialFieldName = (key: string) => 'sp' + key[0].toUpperCase() + key.slice(1);

function pitLinkageControls(p: SpecialPiece) {
  const s = pitMotorSettings(p.special);
  const measurement = (key: string) => {
    const [min, max] = PIT_MOTOR_LIMITS[key as keyof typeof PIT_MOTOR_LIMITS];
    return field(specialFieldName(key), motorLabels[key as keyof typeof motorLabels], s[key as keyof PitMotorSettings], 'mm', { min, max });
  };
  const [minStroke, maxStroke] = TURNOUT_DRIVE.strokeLimits,
    [minPlay, maxPlay] = TURNOUT_DRIVE.playLimits;
  const stroke = field('spMotorStroke', motorLabels.motorStroke, s.motorStroke, 'mm', { min: minStroke, max: maxStroke });
  return check('spMotorMount', 'Push-pull motor under the road', s.motorMount) +
    '<div data-manual-fields' + (s.motorMount ? ' hidden' : '') + '>' +
    '<p class="hint">Without a motor the crank has an eye for a bent pushrod, which leaves through a channel at the side for a lever or a motor of your own.</p>' +
    check('spDriveBelow', 'From under the baseboard · point motor or servo', s.driveBelow) +
    '<div data-below-fields' + (s.driveBelow ? '' : ' hidden') + '>' +
    field('spActuatorThrow', 'Actuator throw', s.actuatorThrow, 'mm', { min: ACTUATOR_THROW_LIMITS[0], max: ACTUATOR_THROW_LIMITS[1] }) +
    '<p class="hint">A twin-coil point motor or a servo under the baseboard works the crank through a slot in the baseboard, with its pin or a wire up into the eye. There is no pushrod channel. Print the baseboard template to mark the slot. Set the throw to how far your motor moves its pin; a longer throw than the eye needs is taken up by a spring wire.</p></div>' +
    measurement('rodDiameter') +
    '</div>' +
    field(specialFieldName('eyeDiameter'), s.motorMount ? 'Plunger eye diameter' : motorLabels.eyeDiameter, s.eyeDiameter, 'mm', {
      min: PIT_MOTOR_LIMITS.eyeDiameter[0], max: PIT_MOTOR_LIMITS.eyeDiameter[1],
    }) +
    '<p class="hint" data-pushrod-play></p>' +
    '<div data-motor-fields' + (s.motorMount ? '' : ' hidden') + '>' +
    '<p class="hint">The motor lies under the road between the main slot and the pit slot, in line with a slider that works a pin on the crank. Nothing passes under a slot, and no wire has to be bent. Measure the body along its plunger, the retracted reach from the end face to the eye in the plunger, and the travel between stops.</p>' +
    motorBodyFields.filter((key) => key !== 'motorStroke').map(measurement).join('') + stroke +
    '<p class="hint">From about 5 mm of stroke the slant in the slider is shallow: the motor needs little force, and the flat ends of the slot hold the flipper in place. At 2 to 4 mm it is steep: it needs more push, and a knock on the flipper can push the slider back.</p>' +
    field('spTurnoutPlay', 'Pin play', p.special.turnoutPlay ?? TURNOUT_DRIVE.play, 'mm', { min: minPlay, max: maxPlay, step: 0.05 }) +
    '<figure class="joint-fit-diagram" data-motor-diagram data-track-height="' + esc(p.height) +
    '" data-max-height="' + esc(maxPitMotorHeight(p)) + '"></figure></div>';
}

// Draw the fitted motor and the available height with a common scale.
function syncPitLinkage(form: HTMLFormElement) {
  const group = form.querySelector<HTMLElement>('[data-motor-fields]');
  if (!group) return;
  const enabled = form.querySelector<HTMLInputElement>('[name="spMotorMount"]')!.checked;
  const rod = form.querySelector<HTMLInputElement>('[name="spRodDiameter"]')!.valueAsNumber;
  const hole = form.querySelector<HTMLInputElement>('[name="spEyeDiameter"]')!.valueAsNumber;
  const play = hole - rod;
  const hardware = pitEyeHardware(rod, hole);
  // With a motor the eye is the plunger's, for the pin under the slider.
  // Without one it is the hole in the crank, for the pushrod.
  form.querySelector('[data-pushrod-play]')!.textContent = enabled
    ? 'A straight pin of this diameter goes into the hole under the end of the slider, and the eye of the plunger hooks over it.'
    : Number.isFinite(play) && rod > 0 && play >= 0
      ? `Pushrod play · ${fmt(play)} mm. A pin head or retainer up to Ø${fmt(hardware.headDiameter)} mm can extend ${fmt(hardware.headProjection)} mm above the tab, with ${fmt(hardware.headTopClearance)} mm to spare.` : '';
  const eyeLabel = form.querySelector<HTMLInputElement>('[name="spEyeDiameter"]')!.labels?.[0]?.firstElementChild;
  if (eyeLabel) eyeLabel.textContent = enabled ? 'Plunger eye diameter' : motorLabels.eyeDiameter;
  const manual = form.querySelector<HTMLElement>('[data-manual-fields]');
  if (manual) {
    manual.hidden = enabled;
    for (const input of manual.querySelectorAll('input')) input.disabled = enabled;
    const below = manual.querySelector<HTMLElement>('[data-below-fields]');
    const on = !enabled && Boolean(form.querySelector<HTMLInputElement>('[name="spDriveBelow"]')?.checked);
    if (below) {
      below.hidden = !on;
      for (const input of below.querySelectorAll('input')) input.disabled = !on;
    }
  }
  group.hidden = !enabled;
  for (const input of group.querySelectorAll('input')) input.disabled = !enabled;
  if (!enabled) return;
  const diagram = group.querySelector<HTMLElement>('[data-motor-diagram]')!;
  const [length, width, height, reach, stroke] = motorBodyFields.map(
    (key) => group.querySelector<HTMLInputElement>('[name="' + specialFieldName(key) + '"]')!.valueAsNumber,
  );
  const limit = Number(diagram.dataset.maxHeight);
  const trackHeight = Number(diagram.dataset.trackHeight);
  if (![length, width, height, reach, stroke, limit, trackHeight].every(Number.isFinite) ||
      Math.min(length, width, height, stroke) <= 0 || reach < 0) {
    diagram.replaceChildren();
    return;
  }
  const table = 56, x = 24;
  const bodyZ = motorMountFit.tableClearance + motorMountFit.trayThickness;
  const scale = Math.min(148 / (length + reach + stroke), 48 / Math.max(height + bodyZ, trackHeight));
  const base = table - bodyZ * scale, body = length * scale, rise = height * scale;
  const face = x + body, axis = base - rise / 2, parked = face + reach * scale, extended = parked + stroke * scale;
  const ceilingY = base - (Math.min(height, limit) + motorMountFit.topClearance) * scale;
  const roadY = table - trackHeight * scale;
  const bodyInk = height > limit ? 'var(--d-error)' : 'var(--d-track)';
  const status = height > limit
    ? 'Body is ' + fmt(height - limit) + ' mm too tall for this deck.'
    : 'Maximum body height here · ' + fmt(limit) + ' mm.';
  const travel = `Plunger travel ${fmt(stroke)} mm, taken by the slider`;
  diagram.innerHTML =
    `<svg viewBox="0 0 202 64" role="img" aria-label="Motor side view, ${fmt(length)} mm long, ${fmt(width)} mm wide and ${fmt(height)} mm high. Plunger travel ${fmt(stroke)} mm.">
      <rect x="12" y="${roadY}" width="162" height="${ceilingY - roadY}" fill="var(--d-track)"/>
      <g font-size="6" fill="var(--d-ink)"><text x="177" y="${roadY + 4}">Road</text><text x="177" y="${table + 2}">Table</text></g>
      <rect x="${x - 2}" y="${base}" width="${body + 4}" height="${motorMountFit.trayThickness * scale}" fill="var(--d-hardware)"/>
      <rect x="${x}" y="${base - rise}" width="${body}" height="${rise}" rx="1" fill="${bodyInk}"/>
      <path d="M${face} ${axis}H${parked}" stroke="var(--d-guide)" stroke-width="3"/>
      <path d="M${parked} ${axis}H${extended} m0 -4v8 M${parked} ${axis - 4}v8" fill="none" stroke="var(--d-warn)" stroke-width="1.5"/>
      <path d="M12 ${table}H174" stroke="var(--d-guide)"/>
    </svg><figcaption>${travel}<br>${esc(status)}</figcaption>`;
}

/** The one-braid runs of a piece in words, for its panel. */
export function islandRunText(runs: ReturnType<typeof islandRuns>) {
  if (!runs) return '';
  if (runs.exit) return 'A car runs on one braid for ' + Math.round(runs.after) + ' mm before the slots join. ';
  return 'A car runs on one braid for ' + Math.round(runs.after) + ' mm after the flipper' +
    (runs.before !== null ? ' and ' + Math.round(runs.before) + ' mm before the slots join again' : '') + '. ';
}

// Where the braid strips on a flipper's island start after its toe and end
// before its slots join again. Empty, they go as close as they fit, which the
// placeholder shows.
function islandBraidControls(p: SpecialPiece) {
  if (!(p.braidWidth > 0)) return '';
  const closest = islandRuns({ ...p, special: { ...p.special, braidStart: undefined, braidEnd: undefined } });
  const [min, max] = BRAID_DISTANCE_LIMITS;
  const distance = (key: 'braidStart' | 'braidEnd', label: string, near: number | null | undefined) =>
    field(specialFieldName(key), label, p.special[key] ?? '', 'mm', {
      min, max, optional: true, placeholder: near == null ? 'closest' : String(Math.ceil(near)),
    });
  // A pit exit has no flipper: its strips run in from the open end and stop
  // before the slots join, which is where its one setting goes.
  return distance('braidStart', closest?.exit ? 'Braid end before the slots join' : 'Braid start after the flipper', closest?.after) +
    (closest?.before != null ? distance('braidEnd', 'Braid end before the slots join', closest.before) : '') +
    '<p class="hint"><span data-island-runs>' + esc(islandRunText(islandRuns(p))) + '</span>' +
    'Where the slots part or join, the island between them has no room for two braid strips, so a car runs a short way on one braid. Empty, the strips go as close as they fit; type a distance to move them further from the flipper.</p>';
}
/** A pit lane's tightest bend in words, for its panel, and whether it turns against the bend of a curve. */
export function pitBendText(p: SpecialPiece) {
  try {
    const { least, flattest } = pitCurve(p as unknown as JunctionPiece);
    return 'its tightest bend is ' + fmt(Math.round(least)) + ' mm in radius.' +
      (flattest !== null && flattest < 0 ? ' On this curve it turns against the bend for a moment: lengthen the transition or the curve to smooth that out.' : '');
  } catch {
    return '';
  }
}
// What a pit's open end is, in words: the road the pit lane is there.
function pitEndsHint(ends: string, width: number) {
  if (ends === 'entry')
    return 'The pit lane runs out of the far end as a one-lane road ' + fmt(width) + ' mm wide, beside the main road: carry it on with single-lane pieces that wide.';
  if (ends === 'exit')
    return 'The pit lane comes in at the near end as a one-lane road ' + fmt(width) + ' mm wide, beside the main road. An exit has no flipper: the pit lane simply joins the lane beside it.';
  return '';
}
// The seats for the infrared receivers of a digital lane change or pit lane.
function receiverControls(s: { irSensor?: boolean; sensorSize?: number; sensorLead?: number }, hint: string) {
  const limit = (key: 'sensorSize' | 'sensorLead') => ({ min: LANE_CHANGE_LIMITS[key][0], max: LANE_CHANGE_LIMITS[key][1] });
  return check('spIrSensor', 'Seats for infrared receivers', Boolean(s.irSensor)) +
    '<div data-ir-fields' + (s.irSensor ? '' : ' hidden') + '>' +
    field('spSensorSize', 'Receiver diameter', s.sensorSize ?? LANE_CHANGE_DEFAULTS.sensorSize, 'mm', limit('sensorSize')) +
    field('spSensorLead', 'Receiver before the flipper', s.sensorLead ?? LANE_CHANGE_DEFAULTS.sensorLead, 'mm', limit('sensorLead')) +
    '<p class="hint">' + esc(hint) + '</p></div>';
}

// The slider and the motor of a turnout's Digital insert.
function turnoutDriveControls(special: SpecialSettings) {
  const m = turnoutMotor(special);
  const size = (key: string, label: string) => {
    const [min, max] = PIT_MOTOR_LIMITS[key as keyof typeof PIT_MOTOR_LIMITS];
    return field(specialFieldName(key), label, m[key as keyof typeof m], 'mm', { min, max });
  };
  const [minStroke, maxStroke] = TURNOUT_DRIVE.strokeLimits, [minPlay, maxPlay] = TURNOUT_DRIVE.playLimits;
  return '<div data-turnout-drive' + (turnoutSettings(special).turnoutMode === 'digital' ? '' : ' hidden') + '>' +
    field('spMotorStroke', 'Usable stroke', m.motorStroke, 'mm', { min: minStroke, max: maxStroke }) +
    '<p class="hint">The travel of your push-pull motor. From about 5 mm the slant is shallow: the motor needs little force, and the flat ends of the slot hold the blade in place. At 2 to 4 mm the slant is steep: it needs more push, and a knock on the blade can push the slider back.</p>' +
    field('spTurnoutPlay', 'Pin play', m.play, 'mm', { min: minPlay, max: maxPlay, step: 0.05 }) +
    '<p class="hint">Clearance between the crank pin and the slot in the slider. A little play here becomes two to three times as much at the tip of the blade.</p>' +
    '<p class="hint">The motor lies under the road between the two slots, in line with the slider. Measure its body along the plunger. Measure retracted reach from the end face to the eye in the plunger.</p>' +
    size('motorLength', 'Body length') + size('motorWidth', 'Body width') + size('motorHeight', 'Body height') +
    size('plungerProjection', 'Retracted plunger reach') + size('eyeDiameter', 'Plunger eye diameter') +
    '</div>';
}

// The pack creator and the Road inspector edit the same recipe fields.
export function specialControls(p: SpecialPiece, { creating = false }: { creating?: boolean } = {}) {
  const s = p.special;
  const mm = (key: string, label: string, value: unknown, min: number, max = 20000) =>
    field(key, label, value, 'mm', { min, max });
  const position = (key: string, label: string, value: number, min: number, max: number) =>
    field(key, label, Number((value * 100).toFixed(6)), '%', { min, max });
  let body =
    s.type === 'r0Crossover'
      ? mm('spRadius', 'Lane radius', p.radius, 1) +
        '<p class="hint" data-r0-hint data-width="' + p.width + '" data-lane-spacing="' + p.laneSpacing + '">' +
        esc(r0Hint(p.radius, p.width, p.laneSpacing)) + '</p>'
      : p.kind === 'curve'
      ? mm('spRadius', 'Centre radius', p.radius, 1) +
        field(
          'spAngle',
          'Sweep angle',
          p.angle,
          '°',
          s.type === 'hairpin' ? { min: 45, max: 210 } : s.type === 'laneChange' || s.type === 'pit' ? { min: 1, max: 180 } : s.type === 'crossover' ? { min: 10, max: 180 } : { min: 70, max: 145 },
        )
      : mm(
          'spLength',
          s.type === 'diamond' ? 'End-to-end span' : s.type === 'turnout' ? 'Main road length' : 'Overall length',
          p.length,
          1,
        );
  if (s.type === 'turnout') {
    const t = turnoutSettings(s);
    const limit = (key: string) => ({ min: TURNOUT_LIMITS[key as keyof typeof TURNOUT_LIMITS][0], max: TURNOUT_LIMITS[key as keyof typeof TURNOUT_LIMITS][1] });
    const blade = turnoutHasBlade(t.turnoutMode);
    body +=
      choice('spSide', 'Branch side', t.side, [
        ['left', 'Left'],
        ['right', 'Right'],
      ]) +
      choice('spTurnoutMode', 'Insert', t.turnoutMode, TURNOUT_MODES) +
      '<p class="hint" data-turnout-mode-hint>' + esc(TURNOUT_MODE_HINTS[t.turnoutMode as keyof typeof TURNOUT_MODE_HINTS] ?? '') + '</p>' +
      field('spTurnoutRadius', 'Branch radius', t.turnoutRadius, 'mm', limit('turnoutRadius')) +
      field('spTurnoutAngle', 'Branch angle', t.turnoutAngle, '°', limit('turnoutAngle')) +
      field('spTurnoutLead', 'Lead before the branch', t.turnoutLead, 'mm', limit('turnoutLead')) +
      '<div data-turnout-blade' + (blade ? '' : ' hidden') + '>' +
      choice('spTurnoutPosition', 'Blade position', t.turnoutPosition, [
        ['main', 'Straight on'],
        ['pit', 'Branch'],
      ]) + '</div>' + turnoutDriveControls(s) + islandBraidControls(p);
  }
  if (s.type === 'chicane') {
    body +=
      choice('spHand', 'First turn', s.hand, [
        ['left', 'Left'],
        ['right', 'Right'],
      ]) +
      mm('spOffset', 'Lateral offset', s.offset, 1, 5000) +
      mm('spEntryRadius', 'Entry corner radius', s.entryRadius, 1) +
      mm('spExitRadius', 'Exit corner radius', s.exitRadius, 1);
  }
  if (s.type === 'duel')
    body += position('spApex', 'Outside lane apex', s.apex!, 52, 75);
  if (s.type === 'hairpin' && s.crossingAt != null)
    body += position('spCrossingAt', 'First crossing', s.crossingAt, 12, 38);
  if (s.type === 'diamond')
    body += field('spCrossingAngle', 'Crossing angle', s.crossingAngle, '°', {
      min: 55,
      max: 125,
    });
  if (s.type === 'crossover')
    body += mm('spSwapLength', 'Length of the crossing', Number(swapLengthOf(p as RacingPiece).toFixed(3)), 20) +
      '<p class="hint">The lanes change sides over this much road, in the middle of the piece. Shorter crosses more steeply, and cars have to slow down more.' +
      (creating ? '' : ' Now they cross at ' + Math.round(swapAngle(p as RacingPiece)) + '°.') + '</p>';
  if (s.type === 'hairpin' || s.type === 'r0Crossover' || s.type === 'crossover' || s.type === 'diamond')
    body += mm(
      'spIsolation',
      'Braid isolation clearance',
      s.isolation,
      s.type === 'diamond' ? 0.25 : 0.2,
      s.type === 'diamond' ? 40 : 12,
    );
  if (s.type === 'pit') {
    // A joker lap is a pit lane by another name.
    const joker = s.preset === 'joker';
    const exit = s.pitEnds === 'exit';
    body +=
      // On a curve the pit is on the outside or the inside of the bend.
      choice('spSide', joker ? 'Joker side' : 'Pit side', s.side, p.kind === 'curve'
        ? [['left', 'Outside'], ['right', 'Inside'], ['both', 'Both · independent pits']]
        : [
            ['left', 'Left lane'],
            ['right', 'Right lane · mirrored'],
            ['both', 'Both · independent pits'],
          ]) +
      (joker ? '' : choice('spPitEnds', 'Pit ends', s.pitEnds ?? 'both', PIT_ENDS as unknown as [string, string][])
        .replace('<select ', '<select data-pit-road="' + pitRoadWidth(p as unknown as JunctionPiece, s.side === 'right' ? -1 : 1) + '" ') +
        '<p class="hint" data-pit-ends-hint data-ends="' + esc(s.pitEnds ?? 'both') + '">' + esc(pitEndsHint(s.pitEnds ?? 'both', pitRoadWidth(p as unknown as JunctionPiece, s.side === 'right' ? -1 : 1))) + '</p>') +
      mm('spPitOffset', joker ? 'Joker lane offset' : 'Pit lane offset', s.pitOffset, 1, 2000) +
      // How far along the road the pit lane takes to move out, and back in.
      // Empty, it is chosen to fit, smooth as the pit is set; the placeholder shows it.
      field('spPitTransition', (joker ? 'Joker' : 'Pit') + ' lane transition', s.pitTransition ?? '', 'mm',
        { min: PIT_TRANSITION_LIMITS[0], max: PIT_TRANSITION_LIMITS[1], optional: true,
          placeholder: String(Math.round(pitTransitionLength(pitOnRoad(p as unknown as JunctionPiece).flat))) })
        .replace('<input ', '<input data-pit-ends="' + esc(s.pitEnds ?? 'both') + '" ') +
      '<p class="hint">How far along the road the ' + (joker ? 'joker' : 'pit') + ' lane takes to move out to its offset, and back in. Longer is gentler for a car at speed: <span data-pit-bend>' +
      esc(pitBendText(p)) + '</span> ' +
      (s.pitShape === 2 ? 'Empty, it is as smooth as the pit\'s length allows; type a length and the pit grows to fit it.' : 'Empty, the pit keeps the shape it was made with; type a length for a smooth one.') + '</p>' +
      (creating ? pitDividerControl(p) : '') +
      pitGridControls(p as unknown as JunctionPiece, creating) +
      // A pit exit has no flipper: the pit lane simply joins the lane beside it.
      '<div data-pit-flipper' + (exit ? ' hidden' : '') + '>' +
      choice('spTurnoutPosition', 'Flipper position', s.turnoutPosition ?? 'main', joker
        ? [['main', 'Main lane · joker closed'], ['pit', 'Joker lane · joker open']]
        : [['main', 'Main lane · pit closed'], ['pit', 'Pit lane · pit open']]) + receiverControls(s, 'A hole in the main slot floor before each flipper, and one in each pit box, for the receivers of your digital electronics, with a channel under the road for their leads.') +
      '</div>' +
      islandBraidControls(p) +
      '<div data-pit-flipper' + (exit ? ' hidden' : '') + '>' + pitLinkageControls(p) + '</div>';
  }
  if (s.type === 'laneChange') {
    const c = laneChangeSettings(s);
    const limit = (key: keyof typeof LANE_CHANGE_LIMITS) => ({ min: LANE_CHANGE_LIMITS[key][0], max: LANE_CHANGE_LIMITS[key][1] });
    body +=
      choice('spChangeLayout', 'Layout', c.changeLayout, LANE_CHANGE_LAYOUTS.filter(([id]) => id !== 'weave' || p.lanes >= 3))
        .replace('<select ', '<select data-lanes="' + p.lanes + '" ') +
      '<div data-change-direction' + (c.changeLayout === 'weave' ? ' hidden' : '') + '>' +
      field('spFromLane', 'From lane', c.fromLane, '', { min: 1, max: p.lanes, step: 1 }) +
      choice('spSide', 'Towards', c.side, p.kind === 'curve'
        ? [['left', 'Outside · in to out'], ['right', 'Inside · out to in']]
        : [['left', 'Left · the next lane up'], ['right', 'Right · the next lane down']]) + '</div>' +
      field('spCrossingLength', 'Crossing length', c.crossingLength, 'mm', limit('crossingLength')) +
      '<p class="hint">How far along the road a car takes to cross. Longer is gentler: the tightest bend of the crossing is ' +
      esc(fmt(laneChangeBend(p as unknown as JunctionPiece))) + ' mm in radius.</p>' +
      '<div data-pass-length' + (c.changeLayout === 'overtake' ? '' : ' hidden') + '>' +
      field('spPassLength', 'Overtaking run', c.passLength, 'mm', limit('passLength')) + '</div>' +
      choice('spTurnoutPosition', 'Flipper position', c.turnoutPosition, [
        ['main', 'Straight on'],
        ['pit', 'Lane change'],
      ]) +
      receiverControls(c, 'A hole in the slot floor before each flipper, for the receiver of your lane-change electronics, with a channel under the road for its leads.') +
      islandBraidControls(p) +
      pitLinkageControls(p);
  }
  if (s.type === 'timing') {
    body +=
      choice('spDetector', 'Detection', s.detector, [
        ['optical', 'Optical gate'],
        ['strip', 'Isolated dead strip'],
        ['ir', 'Infrared receiver · digital'],
      ]) +
      '<div data-sensor-size>' +
      mm('spSensorSize', 'Sensor pocket width', s.sensorSize, 1.5, 10) +
      '</div>' +
      '<div data-strip-size>' +
      mm('spStripLength', 'Sensing strip length', s.stripLength, 8, 150) +
      '</div>';
  }
  return body + '<p class="hint">' + esc(descriptions[s.type as keyof typeof descriptions]) + '</p>';
}

// What the lane radius of an R0 Crossover makes of it.
function r0Hint(radius: number, width: number, laneSpacing: number) {
  return 'Both lanes turn on this radius. The lanes cross at ' +
    (radius > laneSpacing / 2 ? r0CrossingAngle({ radius, laneSpacing }).toFixed(1) + '°' : 'no angle yet') +
    '; a smaller radius crosses them more steeply, which is kinder to a guide. The half disc is ' +
    Math.round(2 * radius + width) + ' mm across.';
}

export function syncSpecialControls(form: HTMLFormElement | null | undefined) {
  if (!form) return;
  // The crossing angle and the size of an R0 Crossover follow its lane radius.
  const r0Note = form.querySelector<HTMLElement>('[data-r0-hint]');
  const laneRadius = form.querySelector<HTMLInputElement>('[name="spRadius"]')?.valueAsNumber;
  if (r0Note && Number.isFinite(laneRadius))
    r0Note.textContent = r0Hint(laneRadius!, Number(r0Note.dataset.width), Number(r0Note.dataset.laneSpacing));
  // A pit grows to fit its transition, as readSpecialFields makes it.
  const transition = form.querySelector<HTMLInputElement>('[name="spPitTransition"]');
  if (transition && Number.isFinite(transition.valueAsNumber)) {
    const endsNow = form.querySelector<HTMLSelectElement>('[name="spPitEnds"]')?.value ?? transition.dataset.pitEnds;
    const need = pitLengthFor(transition.valueAsNumber, endsNow);
    const length = form.querySelector<HTMLInputElement>('[name="spLength"]');
    if (length && length.valueAsNumber < need) length.value = String(need);
    const angle = form.querySelector<HTMLInputElement>('[name="spAngle"]'), radius = form.querySelector<HTMLInputElement>('[name="spRadius"]')?.valueAsNumber;
    if (angle && radius && radius > 0) {
      const sweep = Math.min(180, Math.ceil(((need / radius) * 180) / Math.PI));
      if (angle.valueAsNumber < sweep) angle.value = String(sweep);
    }
  }
  // A pit exit has no flipper, so its flipper settings are put away.
  const ends = form.querySelector<HTMLSelectElement>('[name="spPitEnds"]');
  if (ends) {
    for (const group of form.querySelectorAll<HTMLElement>('[data-pit-flipper]')) group.hidden = ends.value === 'exit';
    // An exit's one braid setting is where its strips stop before the join;
    // an open pit lane has no join at its far end.
    const start = form.querySelector<HTMLInputElement>('[name="' + specialFieldName('braidStart') + '"]');
    const startLabel = start?.closest('label')?.querySelector('span');
    if (startLabel) startLabel.textContent = ends.value === 'exit' ? 'Braid end before the slots join' : 'Braid start after the flipper';
    const end = form.querySelector<HTMLInputElement>('[name="' + specialFieldName('braidEnd') + '"]');
    const endRow = end?.closest('label');
    if (end && endRow) endRow.hidden = end.disabled = ends.value !== 'both';
    const hint = form.querySelector<HTMLElement>('[data-pit-ends-hint]');
    if (hint && hint.dataset.ends !== ends.value) {
      hint.dataset.ends = ends.value;
      hint.textContent = pitEndsHint(ends.value, Number(ends.dataset.pitRoad));
    }
  }
  syncPitGridControls(form);
  const crossingStyle = form.querySelector<HTMLFieldSetElement>('[data-pit-crossing-style]');
  if (crossingStyle) {
    const off = !form.querySelector<HTMLInputElement>('[name="spPitWhiteLine"]')!.checked;
    crossingStyle.hidden = crossingStyle.disabled = off;
  }
  const pitSlot = form.querySelector<HTMLElement>('[data-pit-contact-slot]');
  if (pitSlot) {
    const hasBraid = (form.elements as unknown as FormControls).braidWidth.valueAsNumber > 0;
    form.querySelector<HTMLElement>('[data-pit-braid-width]')!.hidden = hasBraid;
    (form.elements as unknown as FormControls).spPitContactMode.disabled = !hasBraid;
    const braidSlot = hasBraid && (form.elements as unknown as FormControls).spPitContactMode.value === 'braid';
    pitSlot.hidden = !braidSlot;
    (form.elements as unknown as FormControls).spPitContactLength.disabled = !braidSlot;
  }
  syncPitLinkage(form);
  const layout = form.querySelector<HTMLSelectElement>('[name="spChangeLayout"]');
  if (layout) {
    const show = (selector: string, on: boolean) => {
      const group = form.querySelector<HTMLElement>(selector);
      if (!group) return;
      group.hidden = !on;
      for (const input of group.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')) input.disabled = !on;
    };
    show('[data-change-direction]', layout.value !== 'weave');
    show('[data-pass-length]', layout.value === 'overtake');
    // Show the road growing to fit its crossings, as readSpecialFields makes it.
    const value = (name: string) => form.querySelector<HTMLInputElement>('[name="' + name + '"]');
    const length = value('spLength');
    const need = laneChangeLength({
      lanes: Number(layout.dataset.lanes) || 2,
      special: {
        changeLayout: layout.value,
        crossingLength: value('spCrossingLength')?.valueAsNumber,
        passLength: value('spPassLength')?.valueAsNumber,
        irSensor: value('spIrSensor')?.checked,
        sensorLead: value('spSensorLead')?.valueAsNumber,
        sensorSize: value('spSensorSize')?.valueAsNumber,
      },
    });
    if (length && Number.isFinite(need) && length.valueAsNumber < need) length.value = String(need);
    // On a curve: the sweep angle, at its centre radius.
    const angle = value('spAngle'), radius = value('spRadius')?.valueAsNumber;
    if (angle && radius && radius > 0 && Number.isFinite(need)) {
      const sweep = Math.min(180, Math.ceil(((need / radius) * 180) / Math.PI));
      if (angle.valueAsNumber < sweep) angle.value = String(sweep);
    }
  }
  const receivers = form.querySelector<HTMLElement>('[data-ir-fields]');
  if (receivers) {
    const on = form.querySelector<HTMLInputElement>('[name="spIrSensor"]')!.checked;
    receivers.hidden = !on;
    for (const input of receivers.querySelectorAll('input')) input.disabled = !on;
  }
  const modeHint = form.querySelector('[data-turnout-mode-hint]');
  if (modeHint) {
    const mode = form.querySelector<HTMLSelectElement>('[name="spTurnoutMode"]')!.value;
    modeHint.textContent = TURNOUT_MODE_HINTS[mode as keyof typeof TURNOUT_MODE_HINTS] ?? '';
    const blade = form.querySelector<HTMLElement>('[data-turnout-blade]')!;
    blade.hidden = !turnoutHasBlade(mode);
    blade.querySelector('select')!.disabled = blade.hidden;
    const drive = form.querySelector<HTMLElement>('[data-turnout-drive]')!;
    drive.hidden = mode !== 'digital';
    for (const input of drive.querySelectorAll('input')) input.disabled = drive.hidden;
  }
  const row = form.querySelector<HTMLElement>('[data-strip-size]');
  if (!row) return;
  const detector = form.querySelector<HTMLSelectElement>('[name="spDetector"]')!.value;
  const strip = detector === 'strip';
  row.hidden = !strip;
  row.querySelector('input')!.disabled = !strip;
  const sensor = form.querySelector<HTMLElement>('[data-sensor-size]')!;
  sensor.hidden = strip;
  sensor.querySelector('input')!.disabled = strip;
  const sizeLabel = sensor.querySelector('label span');
  if (sizeLabel) sizeLabel.textContent = detector === 'ir' ? 'Receiver diameter' : 'Sensor pocket width';
  const notes = form.querySelector<HTMLElement>('[data-assembly-notes="timing"]');
  if (notes && notes.dataset.detector !== detector) {
    notes.innerHTML = specialAssemblyNotes({
      special: { type: 'timing', detector },
    } as SpecialPiece)
      .map((note) => '<p class="hint">' + esc(note) + '</p>')
      .join('');
    notes.dataset.detector = detector;
  }
}

// Prefix input names so ordinary fields on adjacent pages cannot accidentally
// overwrite a special's nested options when a user applies multiple pages.
// any: raw form values
export function readSpecialFields(fields: Record<string, any>, p: TrackParams) {
  if (!p.special) return;
  const s = { ...p.special };
  for (const k of ['length', 'radius', 'angle']) {
    const name = specialFieldName(k);
    if (Object.hasOwn(fields, name)) {
      fields[k] = fields[name];
      delete fields[name];
    }
  }
  for (const k of [
    'detector',
    'hand',
    'side',
    'turnoutPosition',
    'turnoutMode',
    'turnoutRadius',
    'turnoutAngle',
    'turnoutLead',
    'turnoutPlay',
    'motorMount',
    'rodDiameter',
    'eyeDiameter',
    ...motorBodyFields,
    'offset',
    'entryRadius',
    'exitRadius',
    'pitOffset',
    'pitEnds',
    'pitTransition',
    'pitWhiteLine',
    'pitCrossingStyle',
    'pitContactMode',
    'pitContactLength',
    'isolation',
    'swapLength',
    'crossingAngle',
    'apex',
    'crossingAt',
    'stripLength',
    'sensorSize',
    'changeLayout',
    'fromLane',
    'crossingLength',
    'passLength',
    'irSensor',
    'sensorLead',
    'driveBelow',
    'actuatorThrow',
    'braidStart',
    'braidEnd',
  ]) {
    const name = specialFieldName(k);
    if (!Object.hasOwn(fields, name)) continue;
    const value = fields[name];
    delete fields[name];
    // An empty braid distance goes as close as the strip fits; an empty pit
    // lane transition is chosen to fit.
    if ((k === 'braidStart' || k === 'braidEnd' || k === 'pitTransition') && (value === '' || value === null || value === undefined || Number.isNaN(value))) {
      delete (s as Record<string, unknown>)[k];
      continue;
    }
    // A crossing as long as its road stays so when the road changes length.
    if (k === 'swapLength' && (!Number.isFinite(value) || value >= swapRoad(p) - 0.01)) {
      delete s.swapLength;
      continue;
    }
    // A user can switch a motor off halfway through editing a measurement.
    // Keep its last usable settings so it can be mounted again later.
    if (motorBodyFields.includes(k) && !s.motorMount) {
      const [min, max] = PIT_MOTOR_LIMITS[k as keyof typeof PIT_MOTOR_LIMITS];
      if (!Number.isFinite(value) || value < min || value > max) continue;
    }
    if (k === 'pitContactLength' && (s.pitContactMode !== 'braid' || fields.braidWidth === 0) &&
        (!Number.isFinite(value) || value < 0.3 || value > 50)) continue;
    if (
      (k !== 'stripLength' || s.detector === 'strip') &&
      (k !== 'sensorSize' || s.detector !== 'strip')
    )
      (s as Record<string, unknown>)[k] = k === 'apex' || k === 'crossingAt' ? value / 100 : value;
  }
  p.special = s;
  // A pit grows to fit its transition, a curve by sweeping further.
  if (s.type === 'pit' && Number.isFinite(s.pitTransition)) {
    const need = pitLengthFor(s.pitTransition!, s.pitEnds);
    if (Number.isFinite(fields.length) && fields.length < need) fields.length = need;
    if (Number.isFinite(fields.angle) && Number.isFinite(fields.radius) && fields.radius > 0) {
      const sweep = Math.ceil(((need / fields.radius) * 180) / Math.PI);
      if (fields.angle < sweep) fields.angle = Math.min(180, sweep);
    }
  }
  // An R0 Crossover is sliced to fit the plate, unless its slices were
  // just set by hand.
  if (s.type === 'r0Crossover' && Number.isFinite(fields.radius) && (fields.segments ?? p.segments) === p.segments) {
    try {
      fields.segments = r0Segments({ ...p, ...fields, special: s } as RacingPiece);
    } catch {
      // A radius the crossover refuses keeps its slices; the build says why.
    }
  }
  // A lane change grows to fit its crossings when they need more road.
  if (s.type === 'laneChange' && Number.isFinite(fields.length)) {
    const need = laneChangeLength({ lanes: fields.lanes ?? p.lanes, special: s });
    if (fields.length < need) fields.length = need;
  }
  // On a curve it sweeps further instead, along its centre line.
  if (s.type === 'laneChange' && Number.isFinite(fields.angle) && Number.isFinite(fields.radius) && fields.radius > 0) {
    const sweep = Math.ceil(((laneChangeLength({ lanes: fields.lanes ?? p.lanes, special: s }) / fields.radius) * 180) / Math.PI);
    if (fields.angle < sweep) fields.angle = Math.min(180, sweep);
  }
  readPitGridFields(fields, p);
}
