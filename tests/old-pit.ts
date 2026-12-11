// The older pit tests were written for a pit whose lane moves out over a
// fixed share of its length, as a pit saved before the Pit lane transition
// setting still does. They make their pits that way: as the shelf does,
// without the transition, at the old length.
import { specialTrackParams as fromShelf } from '../src/special-pieces.ts';

export function specialTrackParams(...args: Parameters<typeof fromShelf>): ReturnType<typeof fromShelf> {
  const p = fromShelf(...args);
  if (p.special?.type !== 'pit' || p.special.preset) return p;
  const special = { ...p.special };
  delete special.pitTransition;
  delete special.pitShape;
  delete special.pitBendTarget;
  return { ...p, length: p.kind === 'curve' ? p.length : Math.max(600, 3 * p.width), special };
}
