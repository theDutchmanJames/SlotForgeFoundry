// How thick each part of a building is, as its maker sets it. Every kind of
// building keeps its fixed sizes in a table (KIT, TRIM, MARSHAL, …); the
// entries that are a thickness name a role here, and while one building is
// checked, laid out or built (withThickness) they read that building's own
// thickness for the role, or the table's own value when it has none.
// Sizes that depend on a thickness (a groove cut into the base, a tab's
// pocket in the roof) are written as functions of the table, so they follow.

export const THICKNESS_ROLES = Object.freeze({
  wall: 'Walls',
  inner: 'Inside walls',
  floor: 'Floors',
  roof: 'Roof',
  base: 'Base plate',
  sill: 'Window sills',
  lintel: 'Lintels',
  step: 'Door sills and steps',
  frame: 'Window and door frames',
  door: 'Doors',
  shutter: 'Shutters',
  rail: 'Railings',
  post: 'Posts and beams',
  sign: 'Signs and plaques',
  brace: 'Braces',
  seat: 'Seats and tiers',
});
export type ThicknessRole = keyof typeof THICKNESS_ROLES;
export type Thickness = Partial<Record<ThicknessRole, number>>;
/** No size of a building has a minimum of its own: down to a millimetre, a miniature. */
export const LEAST = 1;
/** As thin as a nozzle prints a wall, and up to as thick as anyone needs. */
export const THICKNESS_RANGE = Object.freeze([0.5, 200] as const);

/**
 * The roles each kind of building has a thickness for, with what it is when
 * none is set (shown in an empty field). A kind not listed is the standard
 * building's. Each kind's own module adds its entry (kindThickness).
 */
const STANDARD: Partial<Record<ThicknessRole, string>> = {
  wall: '3', inner: '2.4', floor: '4', roof: '3', base: '4', sill: '3', lintel: '4', step: 'half the base',
  frame: '2', door: '1.2', shutter: '1.2', rail: '3', post: '9', sign: '1.5', brace: '2',
};
type Roles = Partial<Record<ThicknessRole, string | number>>;
// any: a building's settings, as saved, read only for what its kind's defaults depend on
const KINDS: Record<string, (b: any) => Roles> = {};
/**
 * Says which roles a kind has a thickness for, and their defaults: the same
 * for every building of the kind, or as its settings make them (a gantry's
 * posts, by its members). The roles are the same whatever the settings.
 */
// any: as KINDS
export function kindThickness(kind: string, roles: Roles | ((b: any) => Roles)) {
  KINDS[kind] = typeof roles === 'function' ? roles : () => roles;
}
// any: as KINDS
export const thicknessDefaults = (kind: string | undefined, b: any = {}): Partial<Record<ThicknessRole, string>> => {
  const make = KINDS[kind ?? ''];
  return make ? Object.fromEntries(Object.entries(make(b ?? {})).map(([k, v]) => [k, String(v)])) : STANDARD;
};
export const thicknessRoles = (kind: string | undefined): readonly ThicknessRole[] => Object.keys(thicknessDefaults(kind)) as ThicknessRole[];

let active: Thickness = {};

/** Runs `fn` with a building's own thicknesses in force. Nested calls with the same or no thickness keep the outer one. */
export function withThickness<T>(t: Thickness | null | undefined, fn: () => T): T {
  if (!t || !Object.keys(t).length) return fn();
  const outer = active;
  active = { ...outer, ...t };
  try {
    return fn();
  } finally {
    active = outer;
  }
}

/**
 * The scale of the building being checked or built, as a factor on the kit's
 * 1:32 details: 32 / its scale (0.74 at 1:43). Thicknesses are its own
 * (scaled when its scale is changed, model-scale.ts); details marked in a
 * table (thicknessTable's `details`) follow this factor.
 */
let detail = 1;
export const detailScale = () => detail;
/**
 * Where a tab between two sections lies in a wall `shell` thick, from the wall's outside in, grown by
 * its play for the slot. In a wall too thin for a slot in its middle it lies against the inside, thinner,
 * and its slot is open there: the outside stays whole.
 */
export function tabInWall(shell: number, thick: number, grow = 0): [number, number] {
  if (shell >= thick + 0.7) return [shell / 2 - thick / 2 - grow, shell / 2 + thick / 2 + grow];
  return [0.6 * shell - grow, shell + grow];
}
/** Runs `fn` with a building's thicknesses and scale in force. */
export function withBuilding<T>(b: { thickness?: Thickness | null; scale?: number | null } | null | undefined, fn: () => T): T {
  const f = b?.scale ? 32 / b.scale : null;
  if (f == null || f === detail) return withThickness(b?.thickness, fn);
  const outer = detail;
  detail = f;
  try {
    return withThickness(b?.thickness, fn);
  } finally {
    detail = outer;
  }
}
const KEEP_IN_GROUP = new Set(['angle', 'longest', 'most', 'play', 'thick']);
/** A detail drawn for 1:32, at the building's scale: a number, or each number of a list or an object. */
export function atScale<V>(v: V, f = detail): V {
  if (f === 1) return v;
  if (typeof v === 'number') return (v * f) as V;
  if (Array.isArray(v)) return Object.freeze(v.map((x) => atScale(x, f))) as V;
  // In a group of sizes, its angles, print limits and clearances stay as they are.
  if (v && typeof v === 'object') return Object.freeze(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, KEEP_IN_GROUP.has(k) ? x : atScale(x, f)]))) as V;
  return v;
}

/** The thickness in force for a role, or null when the building keeps the default. */
export const thicknessOf = (role: ThicknessRole): number | null => active[role] ?? null;

/** The thicknesses a building has set, checked: known roles, each within the range. Null when it has none. */
export function checkThickness(t: unknown, roles: readonly ThicknessRole[] = Object.keys(THICKNESS_ROLES) as ThicknessRole[]): Thickness | null {
  if (t == null) return null;
  if (typeof t !== 'object' || Array.isArray(t)) throw Error('The thicknesses are a list of parts and their thickness in mm.');
  const out: Thickness = {};
  const [lo, hi] = THICKNESS_RANGE;
  for (const [k, v] of Object.entries(t)) {
    if (!roles.includes(k as ThicknessRole)) throw Error('This building has no ' + JSON.stringify(k) + ' to set a thickness for.');
    if (v == null) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi)
      throw Error(THICKNESS_ROLES[k as ThicknessRole] + ' must be between ' + lo + ' and ' + hi + ' mm thick.');
    out[k as ThicknessRole] = v;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * A table of fixed sizes whose thickness entries follow the building being
 * built. `roles` names the role of each entry that is a thickness; for an
 * entry that is a list, `[role, index]` says which number of it. An entry
 * that follows a role in proportion, `{ role, scale, index? }`, is the role's
 * thickness times `scale`: the entry the field's grey default shows is the
 * role itself, the rest follow it, so typing that default changes nothing.
 * `derived` entries are functions of the table as it reads now.
 */
export type RoleOf = ThicknessRole | readonly [ThicknessRole, number] | { readonly role: ThicknessRole; readonly scale: number; readonly index?: number };
export function thicknessTable<T extends Record<string, unknown>>(
  base: T,
  roles: Partial<Record<keyof T, RoleOf>>,
  // any: the table as it reads now; each derived entry reads only its own sizes.
  derived: Partial<Record<keyof T, (t: any) => unknown>> = {},
  // Details drawn for 1:32 that follow the building's scale (detailScale): a
  // list, or every entry but the joints, clearances and print limits named.
  details: readonly (keyof T)[] | { readonly except: readonly (keyof T)[] } = [],
): Readonly<T> {
  const table = {} as T;
  const isDetail = (key: keyof T) => (Array.isArray(details) ? details.includes(key) : !(details as { except: readonly (keyof T)[] }).except.includes(key));
  for (const key of Object.keys(base) as (keyof T)[]) {
    const spec = roles[key],
      make = derived[key];
    if (typeof make === 'function') {
      Object.defineProperty(table, key, { enumerable: true, get: () => (make as (t: T) => unknown)(table) });
      continue;
    }
    if (!spec) {
      if (isDetail(key)) Object.defineProperty(table, key, { enumerable: true, get: () => atScale(base[key]) });
      else Object.defineProperty(table, key, { enumerable: true, value: base[key] });
      continue;
    }
    const [role, index, scale] = typeof spec === 'string' ? [spec, undefined, 1] : Array.isArray(spec) ? [spec[0], spec[1], 1] : [(spec as { role: ThicknessRole }).role, (spec as { index?: number }).index, (spec as { scale: number }).scale];
    Object.defineProperty(table, key, {
      enumerable: true,
      get: () => {
        const v = active[role as ThicknessRole];
        // A list with one thickness in it: its other numbers are details.
        const own = index != null && isDetail(key) ? atScale(base[key]) : base[key];
        if (v == null) return own;
        if (index == null) return v * scale;
        const list = [...(own as unknown as number[])];
        list[index] = v * scale;
        return Object.freeze(list);
      },
    });
  }
  return Object.freeze(table);
}
