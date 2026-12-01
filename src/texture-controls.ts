import { choice, details, field } from './ui.ts';
import {
  ROAD_TEXTURES,
  TEXTURE_CHOICES,
  TEXTURE_FITS,
  TEXTURE_KEYS,
  TEXTURE_LIMITS,
  TEXTURE_SIZES,
  textureSettings,
  textureStoneSize,
} from './geometry/road-texture.ts';

/** A piece's settings, as far as the texture fields read them. */
type TextureParams = Record<string, unknown>;
/** The named fields of the piece form. */
type Fields = Record<string, HTMLInputElement>;

const group = (name: string, shown: boolean, body: string) =>
  '<fieldset class="border-apex-fields" ' + name + (shown ? '>' : ' hidden disabled>') + body + '</fieldset>';
const limits = (key: keyof typeof TEXTURE_LIMITS) => ({ min: TEXTURE_LIMITS[key][0], max: TEXTURE_LIMITS[key][1] });

/** The road surface texture of a plain straight or corner, under Markings. */
export function textureFolder(p: TextureParams) {
  return details('Road surface texture', textureFields(p), textureSettings(p).roadTexture !== 'none');
}

/** The same fields on their own, for the Pack rules. */
export function textureFields(p: TextureParams) {
  const s = textureSettings(p),
    on = s.roadTexture !== 'none';
  return (
    choice('roadTexture', 'Texture', s.roadTexture, TEXTURE_CHOICES) +
      group(
        'data-texture-fields',
        on,
        choice('textureSize', 'Stone size', s.textureSize, TEXTURE_SIZES) +
          group(
            'data-texture-custom',
            s.textureSize === 'custom',
            field('textureScale', 'Size of the drawn pattern', s.textureScale, '%', limits('textureScale')),
          ) +
          '<p class="hint" data-texture-size>' + (on ? sizeHint(p) : '') + '</p>' +
          field('textureJoint', 'Joint width', s.textureJoint, 'mm', { ...limits('textureJoint'), step: 0.05 }) +
          field('textureDepth', 'Joint depth', s.textureDepth, 'mm', { ...limits('textureDepth'), step: 0.05 }) +
          choice('textureFit', 'Along the piece', s.textureFit, TEXTURE_FITS) +
          '<p class="hint">The joints between the stones are cut into the road surface. They keep clear of the guide slots, the braid and painted lines, and the road stays plain over a connector pocket. The joint keeps the width set here whatever the stone size.</p>' +
          '<p class="hint">Same size everywhere lays the stones at exactly this size; the pattern starts again at each track joint. Fit to each piece stretches it a little so that a whole number of repeats fits the piece, and its joints line up with the next piece.</p>',
      )
  );
}

/** The texture settings as a form holds them. */
export function readTextureFields(form: HTMLFormElement) {
  const e = form.elements as unknown as Fields;
  return Object.fromEntries(
    TEXTURE_KEYS.map((key) => [key, e[key].type === 'number' ? e[key].valueAsNumber : e[key].value]),
  );
}

/** What the chosen size means on the road. */
export function sizeHint(p: TextureParams) {
  const texture: { size: number; stone: number } | undefined =
    ROAD_TEXTURES[textureSettings(p).roadTexture as keyof typeof ROAD_TEXTURES];
  if (!texture) return '';
  const stone = textureStoneSize(p);
  if (!Number.isFinite(stone)) return '';
  const tidy = (value: number) => String(Number(value.toFixed(1)));
  return (
    'Stones about ' + tidy(stone) + ' mm across. The pattern repeats every ' +
    tidy((texture.size * stone) / texture.stone) + ' mm.' +
    (stone < 3 ? ' Stones this small make a large file and take longer to build.' : '')
  );
}

export function syncTextureControls(form: HTMLFormElement) {
  const e = form.elements as unknown as Fields;
  if (!e.roadTexture) return;
  const on = e.roadTexture.value !== 'none';
  const fields = form.querySelector<HTMLFieldSetElement>('[data-texture-fields]')!,
    custom = form.querySelector<HTMLFieldSetElement>('[data-texture-custom]')!;
  fields.hidden = fields.disabled = !on;
  custom.hidden = custom.disabled = !on || e.textureSize.value !== 'custom';
  const hint = form.querySelector('[data-texture-size]');
  if (hint)
    hint.textContent = on
      ? sizeHint({
          roadTexture: e.roadTexture.value,
          textureSize: e.textureSize.value,
          textureScale: e.textureScale.valueAsNumber,
        })
      : '';
}
