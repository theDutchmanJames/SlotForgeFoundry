// What the Buildings page is made of beside its settings: the eight sections
// and the small drawings on its buttons.
import type { Pick } from './friendly-controls.ts';

export const TABS = Object.freeze([
  ['size', 'Size and storeys', 'M4 20V4M4 20h16M8 16V9h8v7M4 4l-2 2M4 4l2 2M20 20l-2-2M20 20l-2 2'],
  ['walls', 'Walls', 'M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19'],
  ['open', 'Doors and windows', 'M4 20V4h7v16zM14 6h6v8h-6zM17 6v8M14 10h6M8.5 12v1'],
  ['roof', 'Roof', 'M2 13 12 4l10 9M5 11v9h14v-9'],
  ['add', 'Add-ons', 'M12 5v14M5 12h14M3 3h18v18H3z'],
  ['stand', 'Stand and stairs', 'M4 6h16M6 6v14M18 6v14M6 13h12M6 20 18 13'],
  ['colours', 'Colours', 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z'],
  ['print', 'Printing', 'M6 9V3h12v6M4 9h16v8H4zM8 14h8v7H8z'],
] as const);
export type Tab = (typeof TABS)[number][0];
export const CHECK = 'M4 12.5l5 5L20 6.5';
export const EYE = 'M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6';
export const EYE_OFF = 'M3 3l18 18M6 7.5C3.5 9.3 2 12 2 12s4 6.5 10 6.5c1.6 0 3-.4 4.3-1M10 5.7c.6-.1 1.3-.2 2-.2 6 0 10 6.5 10 6.5s-.9 1.5-2.5 3';
/** A line drawing as an icon. */
export const glyph = (path: string) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;

const roof = (walls: string, top: string) => `<svg class="bd-art" viewBox="0 0 70 38" aria-hidden="true"><path d="${walls}"/><path class="on" d="${top}"/></svg>`;
export const ROOF_ART: Record<string, string> = {
  flat: roof('M8 34V14H62V34', 'M5 14V9H65V14z'),
  slope: roof('M8 34V16L62 9V34', 'M4 17 66 9V5L4 13z'),
  gable: roof('M8 34V20H62V34', 'M4 21 35 5 66 21z'),
  hip: roof('M8 34V20H62V34', 'M4 21 20 7H50L66 21z'),
  gambrel: roof('M8 34V22H62V34', 'M5 23 14 12 35 5 56 12 65 23z'),
  mansard: roof('M8 34V22H62V34', 'M5 23 13 9H57L65 23z'),
  sawtooth: roof('M8 34V20H62V34', 'M5 21 24 8V21L44 8V21L64 8V21z'),
  vault: roof('M8 34V20H62V34', 'M5 21A30 16 0 0 1 65 21z'),
  dome: roof('M8 34V22H62V34', 'M10 22A25 18 0 0 1 60 22z'),
};
const pane = (bars: string) => `<svg class="bd-art" viewBox="0 0 40 38" aria-hidden="true"><path d="M5 4H35V34H5z"/>${bars ? `<path class="line" d="${bars}"/>` : ''}</svg>`;
export const SASH_ART: Record<string, string> = {
  none: pane(''),
  sash: pane('M5 19H35'),
  casement: pane('M20 4V34M8 7H17V31H8zM23 7H32V31H23z'),
  industrial: pane('M12.5 4V34M20 4V34M27.5 4V34M5 11.5H35M5 19H35M5 26.5H35'),
  shop: pane('M5 10H35M15 10V34M25 10V34M5 29H35'),
};
const under = (legs: string) => `<svg class="bd-art" viewBox="0 0 70 38" aria-hidden="true"><path d="M8 4H62V14H8z"/>${legs ? `<path class="line" d="${legs}"/>` : '<path d="M4 16H66V20H4z"/>'}</svg>`;
export const STAND_ART: Record<string, string> = {
  none: under(''),
  legs: under('M12 14V34M58 14V34'),
  column: under('M32 14V34M38 14V34M26 34H44'),
  tower: under('M22 14V34M48 14V34M22 14 48 24 22 34M48 14 22 24 48 34'),
  frames: under('M12 14V34M58 14V34M12 14 58 34M58 14 12 34'),
};

/** The choices of the Buildings page drawn as buttons or pictures (see friendly-controls.ts), by the name of their list. */
export const BUILDING_PICKS: Record<string, Pick> = {
  standType: { words: { none: 'The table' }, art: (v) => STAND_ART[v] ?? '', across: 3 },
  fpRoofShape: { words: { hip: 'Hip', dome: 'Dome' }, art: (v) => ROOF_ART[v] ?? '', across: 4 },
  'cs-roofType': { words: { hip: 'Hip', slope: 'Lean-to' }, art: (v) => ROOF_ART[v] ?? '', across: 4 },
  door: { words: { roller: 'Roller', panel: 'Up-and-over', open: 'Open', none: 'None' } },
  downpipes: { words: { left: 'Left end', right: 'Right end' } },
  opSash: { words: { none: 'Plain' }, art: (v) => SASH_ART[v] ?? '', across: 3 },
};
