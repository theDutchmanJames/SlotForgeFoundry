// An off-road surface for many sections of a layout at once: what each piece
// gets of it, and what to say about the pieces that cannot take it.
import { isHill, validateOffroad, type OffroadSettings } from './geometry/offroad.ts';
import { hillFor } from './geometry/offroad-hill.ts';
import { carriesOffroad } from './offroad-list.ts';
import { validateTrack, type TrackParams } from './track.ts';

/** The settings a piece gets, or why it stays as it is. Neither: a piece that never takes this surface. */
export interface OffroadFit {
  settings?: OffroadSettings;
  /** The hill is lower here than asked for. */
  lower?: boolean;
  why?: string;
}
const WHY: readonly (readonly [(p: TrackParams) => boolean, string])[] = [
  [(p) => (p.segments ?? 1) !== 1, 'it is cut into parts, and a hill prints as one'],
  [(p) => (p.tracksideSide ?? 'none') !== 'none', 'it has barriers. Take them off under Barriers first'],
  [(p) => [p.whiteLineRoad, p.whiteLineBorder, p.roadCentreLine, p.roadKerbSide, p.borderSide === 'none' ? 'none' : p.kerbEdge].some((v) => (v ?? 'none') !== 'none'), 'it has lines or kerbs. Take them off first'],
];
export function fitOffroad(params: TrackParams, wanted: OffroadSettings): OffroadFit {
  // A wrong number is wrong for every piece.
  validateOffroad({ kind: 'straight', ...wanted });
  if (!carriesOffroad(params, wanted)) return {};
  let settings = wanted, lower = false;
  if (isHill(wanted)) {
    const high = hillFor(wanted, params.length);
    if (!high) return { why: 'it is too short for this hill' };
    lower = high < wanted.offroadHill;
    settings = { ...wanted, offroadHill: high };
  }
  try {
    validateTrack({ ...params, ...settings });
  } catch (err) {
    return { why: (isHill(wanted) && WHY.find(([at]) => at(params))?.[1]) || (err as Error).message };
  }
  return { settings, ...(lower && { lower }) };
}
/** What to tell after it: the pieces left as they were, with the reason, and those with a lower hill. */
export function offroadReport(fits: Iterable<readonly [name: string, fit: OffroadFit]>): string {
  const left = new Set<string>(), low = new Map<string, number>();
  for (const [name, { settings, lower, why }] of fits) {
    if (why) left.add(name + ' stays as it is: ' + why.replace(/\.$/, '') + '.');
    else if (lower && settings) low.set(name, settings.offroadHill);
  }
  return [...left, ...[...low].map(([name, high]) => name + ' is short, so the road rises only ' + high + ' mm there.')].join(' ');
}
