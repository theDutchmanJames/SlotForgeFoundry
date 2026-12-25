import { check, choice, field } from './ui.ts';
import {
  SLOPE_FORMS,
  SLOPE_LIMITS,
  SLOPE_MIN_RADIUS,
  slopeDescends,
  slopeOnTable,
  slopeProfile,
  slopeSettings,
} from './geometry/slope.ts';

/** A piece's settings, as far as the slope fields read them. */
type SlopeParams = { length?: number; [key: string]: unknown };
/** The named fields of the piece form. */
type Fields = Record<string, HTMLInputElement>;

const group = (name: string, shown: boolean, body: string) =>
  '<fieldset class="border-apex-fields" ' + name + (shown ? '>' : ' hidden disabled>') + body + '</fieldset>';
const limits = (key: keyof typeof SLOPE_LIMITS) => ({ min: SLOPE_LIMITS[key][0], max: SLOPE_LIMITS[key][1] });
const tidy = (value: number) => String(Number(value.toFixed(1)));

/** What the slope comes to: its rise, its run and how tightly the road bends. */
export function slopeHint(p: SlopeParams) {
  // undefined > 0 is false: no length, no hint.
  if (!(p.length! > 0)) return '';
  const { rise, run, radius } = slopeProfile(p as SlopeParams & { length: number }); // a length, checked above
  if (![rise, run, radius].every(Number.isFinite)) return '';
  return (
    'End B is ' + tidy(rise) + ' mm ' + (slopeDescends(p) ? 'lower' : 'higher') + ' than end A, ' + tidy(run) +
    ' mm further on. The road bends on a radius of ' +
    tidy(radius) + ' mm' +
    (radius < SLOPE_MIN_RADIUS ? ', which is too tight for a car: ' + SLOPE_MIN_RADIUS + ' mm at least.' : '.')
  );
}

/** The slope of a plain straight, under Shape. */
export function slopeControls(p: SlopeParams) {
  const s = slopeSettings(p),
    on = s.slopeForm !== 'none';
  return (
    choice('slopeForm', 'Slope', s.slopeForm, SLOPE_FORMS) +
    group(
      'data-slope-fields',
      on,
      field('slopeAngle', 'How steep', s.slopeAngle, '°', { ...limits('slopeAngle'), step: 0.5 }) +
        field('slopeBend', 'Length of the bend', s.slopeBend, '%', { ...limits('slopeBend'), step: 5 }) +
        '<p class="hint">The bend can take all or part of the piece. At 100 % the road bends gently over its whole length. A smaller value bends more sharply and then runs straight at the climb angle.</p>' +
        '<p class="hint" data-slope-hint>' + (on ? slopeHint({ ...p, ...s }) : '') + '</p>' +
        group(
          'data-slope-base',
          slopeOnTable(s),
          check('slopeFill', 'Solid base down to the table', s.slopeFill) +
            field('slopeOpen', 'Open under the high end', s.slopeOpen, 'mm', limits('slopeOpen')) +
            '<p class="hint">With a base the piece stands on the table as one solid block, without a hollow underside. The base stops short of the high end, so that connectors there can be fitted from below.</p>',
        ) +
        '<p class="hint">A hill takes four pieces. Going up: Level into a climb at the foot and Climb back to level at the top, both rising from end A to end B. Going down again: Level into a descent at the top and Descent back to level at the foot, both dropping from end A to end B. The level end joins a level piece and the sloped end a straight tilted to the climb angle. Slots, braid and connectors follow the curve. A sloped piece prints on its side, so the curve of the road comes out smooth.</p>',
    )
  );
}

export function syncSlopeControls(form: HTMLFormElement) {
  const e = form.elements as unknown as Fields;
  if (!e.slopeForm) return;
  const kind = e.slopeForm.value,
    on = kind !== 'none';
  const fields = form.querySelector<HTMLFieldSetElement>('[data-slope-fields]')!,
    base = form.querySelector<HTMLFieldSetElement>('[data-slope-base]')!;
  fields.hidden = fields.disabled = !on;
  base.hidden = base.disabled = !slopeOnTable({ slopeForm: kind });
  const hint = form.querySelector('[data-slope-hint]');
  if (hint)
    hint.textContent = on
      ? slopeHint({
          // form.elements.length is the number of fields, not the Road length field.
          length: form.querySelector<HTMLInputElement>('[name="length"]')?.valueAsNumber,
          slopeForm: kind,
          slopeAngle: e.slopeAngle.valueAsNumber,
          slopeBend: e.slopeBend.valueAsNumber,
        })
      : '';
}
