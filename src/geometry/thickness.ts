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
const KINDS: Record<string, Partial<Record<ThicknessRole, string>>> = {};
/** Says which roles a kind has a thickness for, and their defaults. */
export function kindThickness(kind: string, roles: Partial<Record<ThicknessRole, string | number>>) {
  KINDS[kind] = Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, String(v)]));
}
export const thicknessDefaults = (kind: string | undefined): Partial<Record<ThicknessRole, string>> => KINDS[kind ?? ''] ?? STANDARD;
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
): Readonly<T> {
  const table = {} as T;
  for (const key of Object.keys(base) as (keyof T)[]) {
    const spec = roles[key],
      make = derived[key];
    if (typeof make === 'function') {
      Object.defineProperty(table, key, { enumerable: true, get: () => (make as (t: T) => unknown)(table) });
      continue;
    }
    if (!spec) {
      Object.defineProperty(table, key, { enumerable: true, value: base[key] });
      continue;
    }
    const [role, index, scale] = typeof spec === 'string' ? [spec, undefined, 1] : Array.isArray(spec) ? [spec[0], spec[1], 1] : [(spec as { role: ThicknessRole }).role, (spec as { index?: number }).index, (spec as { scale: number }).scale];
    Object.defineProperty(table, key, {
      enumerable: true,
      get: () => {
        const v = active[role as ThicknessRole];
        if (v == null) return base[key];
        if (index == null) return v * scale;
        const list = [...(base[key] as unknown as number[])];
        list[index] = v * scale;
        return Object.freeze(list);
      },
    });
  }
  return Object.freeze(table);
}
