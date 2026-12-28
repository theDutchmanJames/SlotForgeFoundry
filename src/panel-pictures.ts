// Small pictures for the choices of a panel, by name. The page puts them in
// once (ground-pictures.ts); without them a choice shows its words alone.
import type { Pick } from './friendly-controls.ts';

let pictures: Readonly<Record<string, string>> = {};
export const setPictures = (files: Readonly<Record<string, string>>) => void (pictures = files);
/** A picture of a choice, or nothing where there is none. */
export const picture = (name: string) => (pictures[name] ? '<img class="pick-picture" src="' + pictures[name] + '" alt="" width="88" height="58" draggable="false">' : '');

const svg = (body: string) => '<svg viewBox="0 0 70 38" aria-hidden="true"><path d="M2 34H68" stroke="var(--muted)" stroke-dasharray="3 3"/>' + body + '</svg>';
// The edge of a ground from the side: the ground at the left, the table under it.
const side = (d: string) => svg('<path d="' + d + '" fill="var(--d-track)" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/>');
const EDGES: Record<string, string> = {
  straight: side('M4 12H44V34H4Z'),
  slope: side('M4 12H26L60 29V34H4Z'),
  step: side('M4 12H32V25H58V34H4Z'),
  square: side('M4 10H50V34H4Z'),
  round: side('M4 10H38A12 12 0 0 1 50 22V34H4Z'),
  bevel: side('M4 10H39L50 21V34H4Z'),
};
/** How the choices of the ground and the rocks are drawn, by the name of their field. */
export const GROUND_PICKS: Record<string, Pick> = {
  'g-fence': {
    words: { none: 'No fence', picket: 'Picket', boards: 'Closed boards', overlap: 'Boards in turn', slats: 'Slats', woven: 'Woven', railing: 'Railings', iron: 'Wrought iron', palisade: 'Palisade', mesh: 'Welded mesh', chain: 'Chain link', rails: 'Post and rail', wire: 'Post and wire', barrier: 'Crowd barrier' },
    art: (v) => picture('fence-' + v),
    across: 3,
  },
  'g-fenceCap': { words: { flat: 'Flat', point: 'Pointed' }, art: (v) => picture('cap-' + v), across: 4 },
  'g-fenceTop': { art: (v) => picture('top-' + v), across: 3 },
  'g-fenceLine': { words: { scallop: 'Lower between', arch: 'Higher between' }, art: (v) => picture('line-' + v), across: 3 },
  'g-fenceGateKind': { art: (v) => picture('gate-' + v), across: 3 },
  'g-outer': { words: { straight: 'Straight', slope: 'Slopes down', step: 'Lower step' }, art: (v) => EDGES[v] ?? '', across: 3 },
  'g-rim': { art: (v) => EDGES[v] ?? '', across: 3 },
  'g-face': { words: { stone: 'Dry stone', ashlar: 'Large blocks', block: 'Concrete blocks', brick: 'Brick', sleepers: 'Sleepers', boards: 'Boards', rubble: 'Rubble', boardmarked: 'Board-marked' }, art: (v) => picture('wall-' + v), across: 3 },
  'r-face': { art: (v) => picture('stone-' + v), across: 3 },
};
