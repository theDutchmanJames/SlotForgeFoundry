// The finish of a storey's, a section's or a footprint's walls in the
// editor: a texture of its own on any wall, and a band along their foot.
import { esc } from './ui.ts';
import { WALL_TEXTURES, LOWER } from './geometry/building-texture.ts';

/** The finish of a storey, a section or a footprint (the object itself has more). */
interface Finish {
  wallTexture: string;
  wallTextures?: Record<string, string>;
  lowerTexture?: string;
  lowerHeight?: number;
}
interface Wall {
  id: string;
  name: string;
}
/** The named fields of the form: selects and inputs. */
type Fields = Record<string, HTMLInputElement>;

const options = (list: readonly (readonly string[])[], value: string | undefined) => list.map(([id, name]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(name)}</option>`).join('');

/**
 * The fields: `walls` are [{ id, name }]; `main` true adds the select for
 * the texture of all the walls (an ordinary storey has swatches for it).
 */
export function finishFields(prefix: string, f: Finish, walls: Wall[], { main = false } = {}) {
  const lower = f.lowerTexture ?? 'none';
  return `${main ? `<label class="bd-row field bd-twin"><span>Walls</span><select name="${prefix}-wallTexture" data-texture="wall">${options(WALL_TEXTURES, f.wallTexture)}</select></label>` : ''}
    <label class="bd-row field"><span>Made of</span><select name="${prefix}-lowerTexture" data-texture="wall">${options([['none', 'The same as the walls'], ...WALL_TEXTURES], lower)}</select></label>
    <label class="bd-row field" data-bd-lower${lower === 'none' ? ' hidden' : ''}><span>Height</span><span class="bd-input input-wrap"><input type="number" name="${prefix}-lowerHeight" value="${esc(String(f.lowerHeight ?? 20))}" min="${LOWER.least}" step="1"><small>mm</small></span></label>
    <details class="more bd-own"><summary><span>A wall of its own</span></summary><div class="details-body">${walls.map((w) => `<label class="bd-row field"><span>${esc(w.name)}</span><select name="${prefix}-wall-${esc(w.id)}" data-texture="wall">${options([['', 'Same as the walls'], ...WALL_TEXTURES], f.wallTextures?.[w.id] ?? '')}</select></label>`).join('')}</div></details>`;
}

/** Shows a finish in fields made by finishFields. */
export function fillFinish(form: HTMLFormElement, prefix: string, f: Finish, walls: Wall[]) {
  const e = form.elements as unknown as Fields;
  if (e[prefix + '-wallTexture']) e[prefix + '-wallTexture'].value = f.wallTexture;
  for (const w of walls) if (e[prefix + '-wall-' + w.id]) e[prefix + '-wall-' + w.id].value = f.wallTextures?.[w.id] ?? '';
  e[prefix + '-lowerTexture'].value = f.lowerTexture ?? 'none';
  e[prefix + '-lowerHeight'].value = (f.lowerHeight ?? 20) as unknown as string;
  showBands(form);
}

/** The band's height shows while there is a band. */
export function showBands(root: ParentNode) {
  for (const select of root.querySelectorAll<HTMLSelectElement>('select[name$="-lowerTexture"]')) {
    // After its own row, and the pictures under that.
    let band = select.closest('label')!.nextElementSibling as HTMLElement | null;
    if (band?.classList.contains('tx')) band = band.nextElementSibling as HTMLElement | null;
    if (band?.hasAttribute('data-bd-lower')) band.hidden = select.value === 'none';
  }
}

/** Reads the fields; where a field is not there, the finish keeps what it had. */
export function readFinish(form: HTMLFormElement, prefix: string, f: Finish, walls: Wall[]) {
  const e = form.elements as unknown as Fields;
  const wallTexture = e[prefix + '-wallTexture']?.value ?? f.wallTexture;
  const wallTextures: Record<string, string> = {};
  for (const w of walls) {
    const t = e[prefix + '-wall-' + w.id] ? e[prefix + '-wall-' + w.id].value : f.wallTextures?.[w.id] ?? '';
    if (t) wallTextures[w.id] = t;
  }
  const h = e[prefix + '-lowerHeight'];
  return {
    wallTexture,
    wallTextures,
    lowerTexture: e[prefix + '-lowerTexture']?.value ?? f.lowerTexture ?? 'none',
    lowerHeight: h ? (h.value === '' ? NaN : Number(h.value)) : f.lowerHeight ?? 20,
  };
}

/** How worn it is, as a slider: 0 as new, 100 falling apart. */
export const wearField = (name: string, wear: number) =>
  `<label class="bd-row field bd-wear" title="Chips, cracks and missing pieces, on walls, floors and roofs. 0 is as new"><span>Wear</span><span class="bd-slide"><input type="range" name="${name}" min="0" max="100" step="1" value="${wear}"><output>${wear} %</output></span></label>`;
/** The numbers beside the sliders of a form, as they stand. */
export function showWear(root: ParentNode) {
  for (const input of root.querySelectorAll<HTMLInputElement>('.bd-wear input')) (input.nextElementSibling as HTMLOutputElement).value = input.value + ' %';
}
