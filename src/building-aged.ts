// How old a building was made, and what that changed: kept beside its colours,
// so that New can put it back (building-age.ts). Without it, as in every
// building saved before, a building has no age.

export const AGES = Object.freeze([
  ['new', 'New'],
  ['used', 'Used'],
  ['worn', 'Worn'],
  ['ruined', 'Ruined'],
] as const);
export type Age = (typeof AGES)[number][0];
export const isAge = (v: unknown): v is Age => AGES.some(([id]) => id === v);

export interface Aged {
  level: Exclude<Age, 'new'>;
  /** The same age again gives other damage: how many times. */
  number: number;
  /** Settings by their path, as they were and as they became. */
  was: [path: string, before: string, after: string][];
  /** Colours by their surface, as they were and as they became. */
  paint: [surface: string, before: number, after: number][];
  /** Plants and adverts that came with it, by what tells them apart. */
  added: string[];
}
/** The record as saved, or undefined for anything that cannot be read. */
// any: saved data, put right here.
export function checkAged(raw: any): Aged | undefined {
  if (!raw || typeof raw !== 'object' || !isAge(raw.level) || raw.level === 'new') return undefined;
  const text = (v: unknown) => typeof v === 'string', colour = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffffff;
  const pairs = (list: unknown, ok: (v: unknown) => boolean) => (Array.isArray(list) ? list.filter((q) => Array.isArray(q) && q.length === 3 && text(q[0]) && ok(q[1]) && ok(q[2])).slice(0, 60) : []);
  return { level: raw.level, number: Number.isInteger(raw.number) && raw.number > 0 ? raw.number : 1, was: pairs(raw.was, text) as Aged['was'], paint: pairs(raw.paint, colour) as Aged['paint'], added: Array.isArray(raw.added) ? raw.added.filter(text).slice(0, 40) : [] };
}
