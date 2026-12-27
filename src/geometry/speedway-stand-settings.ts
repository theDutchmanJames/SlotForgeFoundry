// The settings of what a grandstand can have besides its rows; speedway-stand.ts
// makes the parts. Apart, as the stand's own settings begin with these.
import { CATCH_FENCE, type CatchFence } from './speedway-catch-fence.ts';
import { STAND_SIGNS, type StandSigns } from './signs-stand-settings.ts';
import { STAND_COVER, type StandCover } from './nightcity-stand-roof.ts';
import { STAND_TRIM, type StandTrim } from './trim-stand.ts';

export const CANOPY_EDGES = Object.freeze([['plain', 'Plain'], ['scallops', 'Scalloped awning'], ['points', 'Pointed awning'], ['trim', 'Scalloped trim, in one colour']] as const);
export const TITLE_SHAPES = Object.freeze([['board', 'Straight'], ['pediment', 'Pointed, as a pediment'], ['arch', 'Arched']] as const);
export interface StandExtras extends CatchFence, StandCover, StandTrim, StandSigns {
  /** How many steps there are in an aisle from one row to the next, besides the row itself. */
  aisleSteps: number;
  canopyEdge: (typeof CANOPY_EDGES)[number][0];
  /** The name on a board; empty for none. */
  title: string;
  titleShape: (typeof TITLE_SHAPES)[number][0];
}
export const STAND_EXTRAS = Object.freeze({ aisleSteps: 1, canopyEdge: 'plain', title: '', titleShape: 'board', ...CATCH_FENCE, ...STAND_COVER, ...STAND_TRIM, ...STAND_SIGNS } as const);
/** A stand without them, as each tier of one with an upper tier is made. */
export const bareStand = { canopyEdge: 'plain', title: '', fence: 'none', cover: 'none', trusses: 'none', frontSigns: '', backSigns: '' } as const;
/** Whether it has any: a curved stand is then built in straight sections. */
export const hasStandExtras = (g: StandExtras) => g.canopyEdge !== 'plain' || g.title !== '' || g.fence !== 'none' || g.cover !== 'none' || g.trusses !== 'none' || g.frontSigns !== '' || g.backSigns !== '';
