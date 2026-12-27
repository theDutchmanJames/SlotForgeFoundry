// The card Coloured edge and steps: the edge round the roof on box, shaped
// and connected buildings, and the roof on every step of a box building.
import { STEP_DEFAULTS, STEP_LIMITS, STEP_ROOFS } from './geometry/trim-roof.ts';
import { TRIM_PAINTS } from './geometry/trim-strips.ts';
import { paintMenu } from './geometry/wall-paints.ts';

type Field = (name: string, label: string, value: unknown, limits: readonly unknown[], unit?: string) => string;
const options = (list: readonly (readonly string[])[]) => list.map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
export const roofTrimFields = (field: Field) => `<label class="bd-row field"><span>Edge of the roof</span><select name="roofEdge">${options([['none', 'As the roof'], ['trim', 'As the trim'], ...paintMenu(TRIM_PAINTS)])}</select></label>
      <div data-bd-steproofs><label class="bd-row field"><span>Roof on the steps</span><select name="stepRoof">${options(STEP_ROOFS)}</select></label>
      <div data-bd-stepover>${field('stepOver', 'It reaches out', STEP_DEFAULTS.stepOver, STEP_LIMITS.stepOver)}</div><div data-bd-steppitch>${field('stepPitch', 'Its pitch', STEP_DEFAULTS.stepPitch, STEP_LIMITS.stepPitch, '°')}</div>
      <p class="bd-hint hint">A roof on every storey that stands out past the one above it. Make that storey smaller, or move it back, to get a step.</p></div>`;
/** The settings as the fields have them; those of the steps only for a box building (`steps`), and only with storeys on it. */
// any: the elements of the page's form, by name; a building as saved.
export const readRoofTrim = (e: any, steps?: boolean) => ({
  roofEdge: e.roofEdge.value,
  ...(steps !== undefined && { stepRoof: steps ? e.stepRoof.value : 'none', stepOver: Number(e.stepOver.value), stepPitch: Number(e.stepPitch.value) }),
});
export function fillRoofTrim(form: any, b: any) {
  const e = form.elements, k = 32 / (b.scale ?? 32);
  e.roofEdge.value = b.roofEdge ?? 'none';
  e.stepRoof.value = b.stepRoof ?? 'none';
  e.stepOver.value = b.stepOver ?? Math.round(STEP_DEFAULTS.stepOver * k * 10) / 10;
  e.stepOver.max = String(Math.round(STEP_LIMITS.stepOver[1] * k * 10) / 10);
  e.stepPitch.value = b.stepPitch ?? STEP_DEFAULTS.stepPitch;
  showRoofTrim(form, b);
}
/** The fields of the steps only where there are storeys, and those of the roof chosen. */
export function showRoofTrim(form: any, b: any) {
  const box = (what: string) => form.querySelector('[data-bd-' + what + ']') as HTMLElement;
  box('steproofs').hidden = !!b.kind && b.kind !== 'garage' || !b.upper?.length;
  box('stepover').hidden = !b.stepRoof;
  box('steppitch').hidden = b.stepRoof !== 'slope';
}
