// The scale a building is made for. Every standard building is drawn in toy
// proportions for 1:32; at another scale its sizes are the same building
// smaller or larger: each length times 32 / scale, its thicknesses too (set in
// its Thickness card, where they can be changed, never under 0.5 mm). Counts,
// angles and the joints' clearance stay.
import { THICKNESS_RANGE, detailScale, thicknessDefaults, thicknessRoles } from './thickness.ts';
import type { Thickness } from './thickness.ts';

export const SCALES = Object.freeze([24, 32, 43, 64] as const);
export type ModelScale = (typeof SCALES)[number];
export const BASE_SCALE: ModelScale = 32;

/** Settings that are not lengths: counts, angles, shares, choices of place, and the joints' fit. */
const KEEP = new Set([
  'across', 'aisles', 'along', 'angle', 'bands', 'bare', 'bars', 'bays', 'columns', 'count', 'edgeRound', 'firstNumber', 'flapAngle', 'floods',
  'gableSteps', 'lean', 'legs', 'legsWider', 'lifts', 'lights', 'lowered', 'lowerPitch', 'missing', 'number', 'panes', 'pattern', 'pipes', 'pitch',
  'play', 'pots', 'ribCount', 'risen', 'rotation', 'rows', 'sides', 'standTaper', 'statePattern', 'stepPitch', 'steps', 'storey', 'storeys', 'storeysFrom', 'storeysTo', 'teeth', 'tentSize', 'textureDepth',
  'textureJoint', 'textureRelief', 'tiers', 'trestleCount', 'upperTier', 'wear',
  // How often rows of brick come again, and how much of a plant is leaves.
  'every', 'coverage',
  // How many steps an aisle of a stand has for each row.
  'aisleSteps',
  // The places on a lap pylon, the lanes of a drag strip.
  'places', 'lanes',
  // The storeys of a tower on the hotel over the track.
  'towers',
  // How many windows a wall of a clay house has.
  'windows',
  // The arches of a viaduct, the slope of a gallery's roof in degrees; the lamp posts, huts, bands and windows of the seaside.
  'archesLeft', 'archesRight', 'roofSlope', 'lamps', 'huts', 'bandCount', 'windowRows',
  // How many windows stand in one frame ('steps', above, are those in front of a door too).
  'group',
  // How many ties hold a roof that lifts off together.
  'ties',
  // A real screw is its own size at every scale.
  'screwDiameter', 'screwHead',
  // And so are a cable, and a power supply or a lap counter inside.
  'cableWide', 'cableHigh', 'deviceLong', 'deviceWide', 'deviceHigh',
  // And the pegs of props, for the holes of a ground.
  'pegThick', 'pegLength', 'pegLoose', 'pegApart',
]);
/**
 * A kind's limits at the scale of the building being checked: a size's range
 * in proportion (a sign at most 180 mm long at 1:32 is 240 mm at 1:24), its
 * counts, angles and the joints' clearance as they are.
 */
export function limitsAt<T extends Record<string, readonly number[]>>(limits: T): Readonly<T> {
  const table = {} as T;
  for (const key of Object.keys(limits) as (keyof T)[]) {
    const [lo, hi] = limits[key];
    if (KEEP.has(key as string) || key === 'textureScale') Object.defineProperty(table, key, { enumerable: true, value: limits[key] });
    // To a hundredth, outwards: a size rounded when its scale changed still lies within.
    else Object.defineProperty(table, key, { enumerable: true, get: () => (detailScale() === 1 ? limits[key] : Object.freeze([Math.floor(lo * detailScale() * 100) / 100, Math.ceil(hi * detailScale() * 100) / 100])) });
  }
  return Object.freeze(table);
}
/** A shaped or connected building's own wall and roof thickness: scaled, but printable. */
const THICK = new Set(['wall', 'roof']);
const round = (v: number) => Math.round(v * 100) / 100;

/** A kind that is more than its sizes scales itself; it puts how here, as it is read after this file. */
// any: a building's settings, as saved.
export const SCALERS: Record<string, (b: any, to: ModelScale) => any> = {};

/** Checks a building's scale: one of SCALES, or none (1:32). */
export function checkScale(s: unknown): ModelScale | null {
  if (s == null || s === BASE_SCALE) return null;
  if (!SCALES.includes(s as ModelScale)) throw Error('Choose a scale: ' + SCALES.map((n) => '1:' + n).join(', ') + '.');
  return s as ModelScale;
}

/**
 * A building made for one scale, remade for another: every length times
 * from / to. Lettering's place up the wall is a length; an opening's panes up
 * it are a count. The texture (textureScale, a share of its own size) is
 * drawn smaller or larger with the building.
 */
// any: a building's settings, as saved; checked again by validateBuilding.
export function scaleBuilding(b: any, to: ModelScale): any {
  const from = (b.scale ?? BASE_SCALE) as ModelScale,
    k = from / to;
  // any: a value of the settings, walked through.
  const walk = (v: any, key: string, parent: any): any => {
    if (typeof v === 'number') {
      if (key === 'up' && !(parent && 'text' in parent)) return v;
      if (KEEP.has(key)) return v;
      if (THICK.has(key)) return Math.max(THICKNESS_RANGE[0], round(v * k));
      return round(v * k);
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, key, parent));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, x]) => [a, walk(x, a, v)]));
    return v;
  };
  // A row of houses: made again at the other scale (terrace.ts).
  if (b.kind === 'terrace' && b.houses) return SCALERS.terrace(b, to);
  const { thickness, scale: _, kind, ...rest } = b;
  const out = walk(rest, '', null);
  // Each thickness it has, set or the kit's own, in proportion; one back at the kit's own is left out.
  const shown = thicknessDefaults(kind, b);
  const t: Thickness = {};
  for (const role of thicknessRoles(kind)) {
    // One not set is the kit's own, whatever the scale.
    const own = Number(shown[role]),
      v = (thickness as Thickness | undefined)?.[role] ?? (Number.isFinite(own) ? own : null);
    if (v == null) continue;
    const next = Math.max(THICKNESS_RANGE[0], round(v * k));
    if (!(to === BASE_SCALE && Number.isFinite(own) && Math.abs(next - own) < 0.011)) t[role] = next;
  }
  // Rooms make the building as wide or deep as they add up to.
  if (out.rooms?.along && Array.isArray(out.rooms.sizes)) out[out.rooms.along] = round(out.rooms.sizes.reduce((a: number, v: number) => a + v, 0));
  return { ...(kind ? { kind } : {}), ...out, ...(Object.keys(t).length ? { thickness: t } : {}), ...(to === BASE_SCALE ? {} : { scale: to }) };
}
