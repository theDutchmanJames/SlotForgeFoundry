// The settings of the signs on the front and the back wall of a grandstand;
// signs-stand.ts makes them. Apart, without imports, as the stand's own
// settings begin with these.
export interface StandSigns {
  /** What the signs on each wall say, a slash between two; empty for none. */
  frontSigns: string; backSigns: string;
  signWide: number; signHigh: number;
  signShape: string; signBoard: string; signLetters: string; signRim: string; signRimColour: string;
}
export const STAND_SIGNS = Object.freeze({ frontSigns: '', backSigns: '', signWide: 52, signHigh: 14, signShape: 'round', signBoard: 'doors', signLetters: 'auto', signRim: 'line', signRimColour: 'letters' } as const satisfies StandSigns);
export const STAND_SIGN_LIMITS = Object.freeze({ signWide: [12, 180], signHigh: [6, 60] } as const);
/** The most letters of one wall's signs together. */
export const STAND_SIGN_LETTERS = 160;
