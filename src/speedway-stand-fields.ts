// The fields of what a grandstand can have besides its rows, on the Buildings
// page: more steps in an aisle, an awning edge, a name board and a catch fence.
import { GRANDSTAND_LIMITS } from './geometry/grandstand.ts';
import { LETTERING } from './geometry/lettering.ts';
import { CATCH_FENCES } from './geometry/speedway-catch-fence.ts';
import { COVERS } from './geometry/nightcity-stand-roof.ts';
import { BACK_WALLS, STAND_TRUSSES } from './geometry/trim-stand.ts';
import { CANOPY_EDGES, STAND_EXTRAS, TITLE_SHAPES } from './geometry/speedway-stand-settings.ts';

type Field = (name: string, label: string, value: unknown, limits: readonly unknown[], unit?: string, extra?: string) => string;
const pick = (name: string, label: string, list: readonly (readonly [string, string])[], extra = '') =>
  `<label class="bd-row field"${extra}><span>${label}</span><select name="${name}">${list.map(([id, text]) => `<option value="${id}">${text}</option>`).join('')}</select></label>`;
const NUMBERS = [['gAisleSteps', 'aisleSteps'], ['gFenceHeight', 'fenceHeight'], ['gFenceLean', 'lean'], ['gFenceSpacing', 'fenceSpacing'], ['gCoverHigh', 'coverHigh'], ['gCoverOut', 'coverOut'], ['gCoverBay', 'coverBay']] as const;

export const aisleStepsField = (field: Field) => field('gAisleSteps', 'Steps in an aisle for each row', STAND_EXTRAS.aisleSteps, GRANDSTAND_LIMITS.aisleSteps, '');
export const awningField = () => pick('gTrusses', 'Under the canopy', STAND_TRUSSES, ' data-bd-over-stand');
export const edgeField = () => pick('gCanopyEdge', 'Edge of the roof', CANOPY_EDGES, ' data-bd-stand-edge');
export const backWallField = () => pick('gBackWall', 'Back wall', BACK_WALLS, ' data-bd-stand-back');
/** The large curved roof, under the fields of the canopy. */
export const coverFields = (field: Field) => pick('gCover', 'Large curved roof', COVERS) +
  field('gCoverHigh', 'It rises over the back wall', STAND_EXTRAS.coverHigh, GRANDSTAND_LIMITS.coverHigh, 'mm', ' data-bd-stand-cover') +
  field('gCoverOut', 'It reaches out past the first row', STAND_EXTRAS.coverOut, GRANDSTAND_LIMITS.coverOut, 'mm', ' data-bd-stand-cover') +
  field('gCoverBay', 'Its ribs at most apart', STAND_EXTRAS.coverBay, GRANDSTAND_LIMITS.coverBay, 'mm', ' data-bd-stand-cover') +
  '<p class="bd-hint hint" data-bd-stand-cover>Ribs behind the stand carry this roof, so no post stands in front of the seats. The ribs print flat, the roof standing on its end.</p>';
export const standExtrasCard = (field: Field) => `
    <section class="bd-box" data-bd-tab="add" data-bd-card="standExtras" data-bd-stand hidden><h3>Name and catch fence</h3>
      <label class="bd-row field"><span>Name on the stand</span><input name="gTitle" maxlength="${LETTERING.longest}" placeholder="None"></label>
      ${pick('gTitleShape', 'Shape of the name board', TITLE_SHAPES, ' data-bd-stand-title')}
      ${pick('gFence', 'Catch fence in front', CATCH_FENCES)}
      ${field('gFenceHeight', 'Height of the catch fence', STAND_EXTRAS.fenceHeight, GRANDSTAND_LIMITS.fenceHeight, 'mm', ' data-bd-stand-fence')}
      ${field('gFenceSpacing', 'Fence posts at most apart', STAND_EXTRAS.fenceSpacing, GRANDSTAND_LIMITS.fenceSpacing, 'mm', ' data-bd-stand-fence')}
      ${field('gFenceLean', 'It leans over by', STAND_EXTRAS.lean, GRANDSTAND_LIMITS.lean, '°', ' data-bd-stand-lean')}
      <p class="bd-hint hint">The name stands on a board along the front of the canopy, or on top of the back wall of a stand open to the sky. A catch fence stands before the first row, its posts down to the table, its mesh from the top of the parapet up. Both print flat. A curved stand with any of these is built in short straight sections.</p></section>`;

// any: the page's form elements and the stand as it is edited.
export function fillStandExtras(e: any, g: any) {
  for (const [name, key] of NUMBERS) e[name].value = g[key];
  e.gCanopyEdge.value = g.canopyEdge;
  e.gTitle.value = g.title;
  e.gTitleShape.value = g.titleShape;
  e.gFence.value = g.fence;
  e.gCover.value = g.cover;
  e.gTrusses.value = g.trusses;
  e.gBackWall.value = g.backWall;
}
export function readStandExtras(e: any) {
  return {
    ...Object.fromEntries(NUMBERS.map(([name, key]) => [key, e[name].value === '' ? NaN : Number(e[name].value)])),
    // Without a roof its edge is hidden and goes back to plain, and so are the trusses without a canopy and the boards without a back wall.
    trusses: e.gRoof.value === 'canopy' ? e.gTrusses.value : 'none', backWall: e.gBuild.value === 'shell' ? e.gBackWall.value : 'panels',
    canopyEdge: e.gRoof.value === 'canopy' || e.gCover.value !== 'none' ? e.gCanopyEdge.value : 'plain',
    title: e.gTitle.value, titleShape: e.gTitleShape.value, fence: e.gFence.value, cover: e.gCover.value,
  };
}
export function drawStandExtras(host: HTMLElement, g: any) {
  const show = (mark: string, on: boolean) => host.querySelectorAll<HTMLElement>('[data-bd-stand-' + mark + ']').forEach((el) => (el.hidden = !on));
  show('title', !!g.title);
  show('cover', g.cover !== 'none');
  show('edge', g.cover !== 'none' || g.roof === 'canopy');
  show('back', g.build === 'shell');
  show('fence', g.fence !== 'none');
  show('lean', g.fence === 'leaning');
}
/** The card a part of these belongs to, or null. */
export const standExtraOf = (id: string) => (/^(catch|title)/.test(id) ? 'standExtras' : /^(awning|bigr|truss|girder)/.test(id) ? 'standRoof' : null);
