// The off-road parts of a piece in lists, exports and choices: what each one
// is called, which come loose and by the number, and the surfaces to pick
// from. The settings themselves are in geometry/offroad.ts.
import { hasOffroad, OFFROAD_KINDS, OFFROAD_LIMITS, OFFROAD_TYPES, offroadSettings, offroadStart, isHill, takesOffroad, type OffroadInput, type OffroadSettings } from './geometry/offroad.ts';
import { hasSlope } from './geometry/slope.ts';

/** What the lists read of a part. */
interface ListedPart {
  id: string;
  role?: string;
  quantity?: number;
}
// By the start of a part's id, in the order of the parts list.
const NAMES = [
  ['pad', 'Loose surfaces'],
  ['bank', 'Off-road side pieces'],
  ['log', 'Logs'],
  ['rail', 'Railings and low walls'],
  ['pin', 'Loose pins'],
  ['cap', 'Caps for the holes'],
] as const;
export type OffroadPartKind = (typeof NAMES)[number][0] | 'other';
/** What an off-road part is: a pad, a pin and so on; null for a part of another role. */
export function offroadPartKind(part: ListedPart): OffroadPartKind | null {
  if (part.role !== 'offroad') return null;
  const word = /^offroad-([a-z]+)/.exec(part.id)?.[1];
  return NAMES.find(([kind]) => kind === word)?.[0] ?? 'other';
}
export const OFFROAD_PART_ORDER: readonly OffroadPartKind[] = Object.freeze([...NAMES.map(([kind]) => kind), 'other']);
export const offroadPartLabel = (kind: OffroadPartKind) => NAMES.find(([k]) => k === kind)?.[1] ?? 'Off-road parts';
/** Pins and caps: one solid each, printed by the number, with no place of its own on the piece. */
export const isOffroadHardware = (part: ListedPart) => ['pin', 'cap'].includes(offroadPartKind(part) ?? '');
/** How many of a part to print. */
export const printQuantity = (part: { quantity?: number }) =>
  Number.isFinite(part.quantity) ? Math.max(1, Math.round(part.quantity!)) : 1;

/** Every surface in one list, as kind/type. */
export const OFFROAD_SURFACES: readonly (readonly [string, string])[] = Object.freeze([
  ['none', 'None'],
  ...OFFROAD_KINDS.filter(([kind]) => kind !== 'none').flatMap(([kind, name]) =>
    OFFROAD_TYPES[kind].map(([type, label]): readonly [string, string] => [
      kind + '/' + type,
      name + ': ' + label.toLowerCase() + (isHill({ offroadKind: kind, offroadType: type }) ? ' (rises)' : ''),
    ]),
  ),
]);
export const offroadSurface = (p: OffroadInput) => {
  const s = offroadSettings(p);
  return hasOffroad(s) ? s.offroadKind + '/' + s.offroadType : 'none';
};
/** The name of a surface without its note. */
export const offroadSurfaceName = (surface: string) =>
  (OFFROAD_SURFACES.find(([id]) => id === surface)?.[1] ?? 'None').replace(/ \(.*/, '');
// What belongs to the piece and its fixing, not to one surface.
const KEPT = [
  'offroadBanks', 'offroadBankWidth', 'offroadRim', 'offroadRimWidth', 'offroadRails',
  'offroadHold', 'offroadPin', 'offroadPinLength', 'offroadPinFit', 'offroadSpare',
  'offroadHoles', 'offroadPitch', 'offroadCaps',
] as const;
/** These settings with another surface: its starting values, with the fixing, holes and side pieces as they are. */
export function withOffroadSurface(p: OffroadInput, surface: string): OffroadSettings {
  const now = offroadSettings(p);
  if (surface === offroadSurface(now)) return now;
  if (surface === 'none') return { ...now, offroadKind: 'none', offroadType: 'none' };
  const [kind, type] = surface.split('/');
  return { ...offroadStart(kind, type), ...Object.fromEntries(KEPT.map((key) => [key, now[key]])) };
}
/**
 * Whether a piece can carry this off-road surface: a hill only a straight, and
 * not a sloped piece, an end stop or one with a starting grid.
 */
export const carriesOffroad = (piece: { kind?: string; special?: unknown; endStop?: unknown; startingGrid?: unknown; slopeForm?: string }, rule: OffroadInput) =>
  takesOffroad(piece) && !piece.startingGrid && !hasSlope(piece as Parameters<typeof hasSlope>[0]) && (!isHill(rule) || piece.kind === 'straight');
/** The limits of one setting, as a number field takes them. */
export const offroadLimits = (key: keyof typeof OFFROAD_LIMITS) => ({ min: OFFROAD_LIMITS[key][0], max: OFFROAD_LIMITS[key][1] });
