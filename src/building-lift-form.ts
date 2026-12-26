// The Lifts off card of the Buildings page: its fields, what they say, and which
// of them count. The setting itself is in geometry/lift-off.ts.
import { LIFT_CHOICES, LIFT_DEFAULTS, LIFT_LIMITS, type LiftOff } from './geometry/lift-off.ts';

type Field = (name: string, label: string, value: unknown, range: readonly unknown[], unit?: string, extra?: string) => string;
// any: a building as the page has it, and the elements of its form by name.
type Any = any;
const pick = (name: string, label: string) => `<label class="bd-row field" data-bd-lift="${name}"><span>${label}</span><select name="${name}">${LIFT_CHOICES.map(([id, text]) => `<option value="${id}">${text}</option>`).join('')}</select></label>`;

export const liftCard = (field: Field) => `<section class="bd-box" data-bd-tab="roof" data-bd-card="lift" data-bd-kinds="garage"><h3>Glued or loose</h3>
      ${pick('liftRoof', 'The roof')}
      ${pick('liftFloors', 'The floors between storeys')}
      ${field('liftPlay', 'Play round the rim, each side', LIFT_DEFAULTS.play, LIFT_LIMITS.play, 'mm', ' data-bd-lift="play"')}
      ${field('liftTies', 'Ties under the ridge', LIFT_DEFAULTS.ties, LIFT_LIMITS.ties, '', ' data-bd-lift="ties"')}
      <p class="bd-hint hint">What lifts off drops back in place by the rim under it, with no glue. A floor comes up with the storey on it. More play makes it looser: 0.3 mm suits most printers. The two halves of a two-sided roof are held together by ties, so it comes off in one piece.</p>
    </section>`;

/** The setting from its fields; null where all is glued. */
export function readLift(e: Any): LiftOff | null {
  const roof = e.liftRoof?.value === 'lift', floors = e.liftFloors?.value === 'lift', num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value));
  return roof || floors ? { roof, floors, play: num(e.liftPlay), ties: num(e.liftTies) } : null;
}
export function fillLift(e: Any, b: Any) {
  const l: LiftOff = b.lift ?? LIFT_DEFAULTS;
  e.liftRoof.value = l.roof ? 'lift' : 'glue';
  e.liftFloors.value = l.floors ? 'lift' : 'glue';
  e.liftPlay.value = l.play;
  e.liftTies.value = l.ties;
}
/** Only the fields that do something. */
export function showLift(form: ParentNode, b: Any) {
  const on: Record<string, boolean> = { liftRoof: !(b.leaveOut ?? []).includes('roof'), liftFloors: !!b.upper?.length, play: !!b.lift, ties: !!b.lift?.roof && b.roof === 'gable' };
  for (const el of form.querySelectorAll<HTMLElement>('[data-bd-lift]')) el.hidden = !on[el.dataset.bdLift!];
  const card = form.querySelector<HTMLElement>('[data-bd-card="lift"]');
  if (card) card.classList.toggle('bd-lift-none', !on.liftRoof && !on.liftFloors);
}
