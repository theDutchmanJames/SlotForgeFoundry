// Windows in one frame: a wide window made as two to five beside each other,
// posts between them, one raised moulding round them all. The hole in the
// wall is one, so the posts are part of what fills it: of a flat frame glued
// on, or of a window set back in the wall, where they stand up as far as the
// moulding round the hole. Either prints flat with nothing over air.
import { detailScale } from './thickness.ts';

/** At most so many windows in one frame; a light at 1:32 at least so wide. */
export const GROUP = Object.freeze({ most: 5, least: 5 } as const);
/** How wide a post between two of them is. */
export const groupPost = () => Math.max(1.2, 2.4 * detailScale());

interface Grouped { type: string; width: number; height: number; shape?: string; group?: number; across?: number; up?: number }
/** Each light of a window: its two sides from the middle of the window. One light for a window by itself. `edge`: what is round it all inside the hole. */
export function lightsOf(o: Pick<Grouped, 'width' | 'group'>, edge = 0): [number, number][] {
  const L = -o.width / 2 + edge, R = o.width / 2 - edge, n = o.group ?? 1;
  if (n < 2) return [[L, R]];
  const post = groupPost(), wide = (R - L - (n - 1) * post) / n;
  return Array.from({ length: n }, (_, i) => [L + i * (wide + post), L + i * (wide + post) + wide]);
}
/** The posts of a window in groups: their two sides from its middle. */
export const postsOf = (o: Pick<Grouped, 'width' | 'group'>, edge = 0): [number, number][] => { const all = lightsOf(o, edge); return all.slice(1).map(([a], i) => [all[i][1], a]); };

/** Checks how many windows an opening has in its frame; kept only when more than one. */
// any: an opening as saved, checked here.
export function checkGroup(o: any, name: string) {
  if (o.group === undefined) return;
  const n = o.group;
  if (!Number.isInteger(n) || n < 1 || n > GROUP.most) throw Error(name + ' has 1 to ' + GROUP.most + ' windows in its frame.');
  if (n === 1 || o.type !== 'window') return void delete o.group;
  if ((o.shape ?? 'square') !== 'square') throw Error(name + ': several windows in one frame are square. Make the window square, or choose 1 in its frame.');
  if (!o.frame && (o.sash ?? 'none') === 'none') throw Error(name + ' has ' + n + ' windows in one frame: give it a frame, or a window set back in the wall.');
  if (o.sash === 'shop') throw Error(name + ': a shopfront has posts of its own. Choose another window, or 1 in its frame.');
  if (o.shutters) throw Error(name + ': shutters go beside a single window. Take them off, or choose 1 in its frame.');
  if (o.state === 'broken') throw Error(name + ': break the panes of a single window, or board these up.');
  const k = detailScale(), least = Math.max(3, GROUP.least * k), wide = Math.ceil((n * least + (n - 1) * groupPost()) * 10) / 10;
  if (o.width < wide - 0.011) throw Error(name + ' is too narrow for ' + n + ' windows in one frame: make it at least ' + wide + ' mm wide, or choose fewer.');
  const [a, b] = lightsOf(o)[0];
  if ((b - a) / (o.across ?? 1) < 2 || o.height / (o.up ?? 1) < 2) throw Error(name + ': the panes are too small, each window in the frame has as many as you choose. Choose fewer panes, or make the window larger.');
}
