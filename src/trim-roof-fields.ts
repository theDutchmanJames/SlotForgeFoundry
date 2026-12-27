// The card Coloured edge and steps: the edge round the roof on box, shaped
// and connected buildings, and the roof on every step of a box building.
import { STEP_DEFAULTS, STEP_LIMITS, STEP_ROOFS } from './geometry/trim-roof.ts';
import { KERB } from './geometry/trim-flat.ts';
import { TRIM_PAINTS } from './geometry/trim-strips.ts';
import { paintMenu } from './geometry/wall-paints.ts';

type Field = (name: string, label: string, value: unknown, limits: readonly unknown[], unit?: string) => string;
const options = (list: readonly (readonly string[])[]) => list.map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
export const roofTrimFields = (field: Field) => `<label class="bd-row field"><span>Edge of the roof</span><select name="roofEdge">${options([['none', 'As the roof'], ['trim', 'As the trim'], ...paintMenu(TRIM_PAINTS)])}</select></label>
      <div data-bd-flatfinish><label class="bd-check check"><input type="checkbox" name="flatFinish"><span>Finish the flat roofs</span></label>
      <p class="bd-hint hint">Roofing felt on the roof and on every step, with the slots and the tabs of a seam hidden under it.</p></div>
      <div data-bd-roofkerb>${field('roofKerb', 'Raised edge round them', 0, [0, KERB.most])}</div>
      <div data-bd-steproofs><label class="bd-row field"><span>Roof on the steps</span><select name="stepRoof">${options(STEP_ROOFS)}</select></label>
      <div data-bd-stepover>${field('stepOver', 'It reaches out', STEP_DEFAULTS.stepOver, STEP_LIMITS.stepOver)}</div><div data-bd-steppitch>${field('stepPitch', 'Its pitch', STEP_DEFAULTS.stepPitch, STEP_LIMITS.stepPitch, '°')}</div>
      <p class="bd-hint hint">A roof on every storey that stands out past the one above it. Make that storey smaller, or move it back, to get a step.</p></div>`;
/** The settings as the fields have them; those of the steps only for a box building (`steps`), and only with storeys on it. */
// any: the elements of the page's form, by name; a building as saved.
export const readRoofTrim = (e: any, steps?: boolean) => ({
  roofEdge: e.roofEdge.value,
  ...(steps !== undefined && { flatFinish: e.flatFinish.checked, roofKerb: Number(e.roofKerb.value), stepRoof: steps ? e.stepRoof.value : 'none', stepOver: Number(e.stepOver.value), stepPitch: Number(e.stepPitch.value) }),
});
export function fillRoofTrim(form: any, b: any) {
  const e = form.elements, k = 32 / (b.scale ?? 32);
  e.roofEdge.value = b.roofEdge ?? 'none';
  e.flatFinish.checked = Boolean(b.flatFinish);
  e.roofKerb.value = b.roofKerb ?? 0;
  e.roofKerb.max = String(Math.ceil(KERB.most * k * 10) / 10);
  e.stepRoof.value = b.stepRoof ?? 'none';
  e.stepOver.value = b.stepOver ?? Math.round(STEP_DEFAULTS.stepOver * k * 10) / 10;
  e.stepOver.max = String(Math.round(STEP_LIMITS.stepOver[1] * k * 10) / 10);
  e.stepPitch.value = b.stepPitch ?? STEP_DEFAULTS.stepPitch;
  showRoofTrim(form, b);
}
/** Whether a raised edge has a place: a flat roof without a railing, or a storey smaller than the one under it. */
export function takesKerb(b: any): boolean {
  if ((b.roof ?? 'flat') === 'flat' && !b.roofRailing) return true;
  const storeys = [b, ...(b.upper ?? [])];
  return storeys.some((s, i) => i > 0 && !storeys[i - 1].railing && (s.width < storeys[i - 1].width || s.depth < storeys[i - 1].depth));
}
/** The fields of the steps only where there are storeys, and those of the roof chosen. */
export function showRoofTrim(form: any, b: any) {
  const box = (what: string) => form.querySelector('[data-bd-' + what + ']') as HTMLElement;
  const plain = !!b.kind && b.kind !== 'garage' || (b.roof !== 'flat' && !b.upper?.length);
  box('flatfinish').hidden = plain;
  box('roofkerb').hidden = plain || !takesKerb(b);
  box('steproofs').hidden = !!b.kind && b.kind !== 'garage' || !b.upper?.length;
  box('stepover').hidden = !b.stepRoof;
  box('steppitch').hidden = b.stepRoof !== 'slope';
}
