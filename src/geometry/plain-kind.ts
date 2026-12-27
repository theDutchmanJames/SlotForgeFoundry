// A building kind made of a table of settings: checked against its limits and
// lists, its parts listed with their build, its kit notes written from both.
// Each kind says only what its settings are and how its parts are made.
import { kitShapes, type KitShapes } from './kit-shapes.ts';
import type { KitPart, KitPartInfo, Rect } from './container-crane.ts';
import type { RallyField, RallyKind } from './rally-kinds.ts';
import { limitsAt } from './model-scale.ts';
import { checkWorn } from './building-texture.ts';
import { detailScale, kindThickness } from './thickness.ts';
import type { Deletable, Format, Manifold, Own, Ring, Vec3, Wasm } from '../types.ts';

type Settings = Record<string, number | string | boolean>;
/** How a part goes on the plate: as it stands, upside down, or on the face away from `Vec3`. */
export type Pose = 'up' | 'down' | Vec3;
/** A part: its id, its name and role, and what makes it when the kit is built. */
export interface PlainPart extends KitPartInfo { pose: Pose; apart: Vec3; /** Turned on the plate, degrees: a part of a section round a bend. */ spin?: number; make: (tools: Tools) => Manifold }
export interface Tools extends KitShapes { wasm: Wasm; own: Own; k: number; union: (...s: Manifold[]) => Manifold; minus: (a: Manifold, ...cuts: Manifold[]) => Manifold }

export interface PlainKind<T extends Settings> {
  kind: string;
  title: string;
  hint: string;
  defaults: T;
  /** Numbers, mm at 1:32 (counts keep theirs); lists of choices; the rest are checks or texts. */
  limits: { [key: string]: readonly number[] };
  /** Settings that are whole numbers. */
  counts?: readonly string[];
  /** The fields of its card, in order: its limits are filled in. */
  fields: readonly (readonly [key: string, label: string, choices?: readonly (readonly [string, string])[] | null, when?: readonly string[]])[];
  /** What cannot be, beyond the limits: throws with the reason. */
  check?: (t: T) => void;
  /** Its parts share no solid while they are made, and there may be many large ones. */
  partByPart?: true;
  parts: (t: T) => PlainPart[];
  footprint: (t: T) => Rect;
  /** What it stands on the table with, where that is less than its footprint. */
  feet?: (t: T) => Ring[] | null;
  /** The height under what goes over the track, if anything does: `feet` says where it stands. */
  over?: (t: T) => number | null;
  /** That height at a place along it, where it is not the same everywhere. */
  underAt?: (t: T, x: number) => number;
  /** Where along it the track goes through, if not in its middle. */
  way?: (t: T) => number;
  /** What it is, in a line, and how it goes together. */
  about: (t: T, fmt: Format) => string;
  steps: (t: T) => string[];
  printing: string;
}

/** What a part is made with. */
export function toolsOf(wasm: Wasm, own: Own): Tools {
  const union = (...s: Manifold[]) => (s.length === 1 ? s[0] : own(wasm.Manifold.union(s)));
  return { ...kitShapes(wasm, own), wasm, own, k: detailScale(), union, minus: (a, ...cuts) => (cuts.length ? own(a.subtract(union(...cuts))) : a) };
}
/** The turns that bring a face up: straight for the four walls, else round z or over x (a slope to the back). */
export function facing([x, y, z]: Vec3): { outward?: Vec3; turn?: [number, number]; lie?: Vec3 } {
  // Out to a side and leaning, or out at an angle: round to the front first, then over.
  if (Math.abs(x) > 1e-6 && (Math.abs(z) > 1e-6 || Math.abs(y) > 1e-6)) return { turn: [(-Math.atan2(x, -y) * 180) / Math.PI, -90 + (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI] };
  if (Math.abs(z) > 1e-6) return { lie: [(Math.atan2(y, z) * 180) / Math.PI, 0, 0] };
  if (Math.min(Math.abs(x), Math.abs(y)) < 1e-6) return { outward: [x, y, z] };
  return { turn: [(-Math.atan2(x, -y) * 180) / Math.PI, -90] };
}
// any: saved project data, checked by validate
export function plainKind<T extends Settings>(d: PlainKind<T>): Omit<RallyKind, 'validate'> & { validate(input: any): T } {
  kindThickness(d.kind, {});
  const limits = limitsAt(d.limits), base: Settings = { ...d.defaults };
  // A size at another scale than 1:32 starts in proportion.
  const start = (key: string) => (typeof base[key] === 'number' && !d.counts?.includes(key) ? Math.round((base[key] as number) * detailScale() * 100) / 100 : base[key]);
  // any: saved project data, checked here
  const validate = (input: any): T => {
    const given = input && typeof input === 'object' ? input : {}, out: Settings = {};
    for (const key of Object.keys(given)) if (key !== 'kind' && !Object.hasOwn(base, key)) throw Error(d.title + ': unknown setting ' + key + '.');
    for (const key of Object.keys(base)) {
      const v = given[key] ?? start(key), [, label, choices] = d.fields.find(([k]) => k === key) ?? [key, key];
      if (d.limits[key]) {
        if (key === 'wear') checkWorn(v);
        const [lo, hi] = limits[key];
        if (!Number.isFinite(v) || v < lo || v > hi || (d.counts?.includes(key) && !Number.isInteger(v))) throw Error(d.title + ', ' + label.toLowerCase() + ': ' + lo + ' to ' + hi + (d.counts?.includes(key) ? '.' : key === 'wear' ? ' %.' : ' mm.'));
      } else if (choices) {
        if (!choices.some(([id]) => id === v)) throw Error(d.title + ': choose ' + label.toLowerCase() + ' from the list.');
      } else if (typeof v !== typeof base[key]) throw Error(d.title + ': ' + label + ' is not as it should be.');
      else if (typeof v === 'string' && (v.length > 40 || /[\r\n]/.test(v))) throw Error(d.title + ', ' + label.toLowerCase() + ': at most 40 letters, on one line.');
      out[key] = v;
    }
    const t = { kind: d.kind, ...out } as unknown as T;
    d.check?.(t);
    return t;
  };
  const info = ({ id, name, role }: KitPartInfo): KitPartInfo => ({ id, name, role });
  return {
    title: d.title,
    hint: d.hint,
    validate,
    layout: (input) => { const t = validate(input); return { building: t, parts: d.parts(t).map(info) }; },
    build: (wasm, input) => {
      const t = validate(input), temp = new Set<Deletable>(), done: Manifold[] = [], own: Own = (s) => { temp.add(s); return s; };
      try {
        const tools = toolsOf(wasm, own);
        /** Of a large kit, what one part was made of goes before the next is made: all together would not fit the memory. */
        const made = (p: PlainPart) => {
          const solid = p.make(tools);
          if (!d.partByPart) return solid;
          solid.numTri();
          temp.delete(solid);
          done.push(solid);
          for (const s of temp) s.delete();
          temp.clear();
          return solid;
        };
        const parts = d.parts(t).map((p): KitPart => ({ ...info(p), solid: made(p), apart: p.apart, ...(p.pose === 'down' ? { flip: true, ...(p.spin && { lie: [0, 0, p.spin] as Vec3 }) } : p.pose === 'up' ? { lie: [0, 0, p.spin ?? 0] as Vec3 } : facing(p.pose)) }));
        for (const p of parts) temp.delete(p.solid);
        // One solid used for two parts would be freed twice.
        if (new Set(parts.map((p) => p.solid)).size !== parts.length) throw Error(d.title + ': two parts share a solid.');
        return parts;
      } catch (e) {
        for (const s of done) s.delete();
        throw e;
      } finally {
        for (const s of temp) s.delete();
      }
    },
    footprint: (t) => d.footprint(t as T),
    ...(d.over && { over: (t: never) => d.over!(t as T) }),
    ...(d.underAt && { underAt: (t: never, x: number) => d.underAt!(t as T, x) }),
    ...(d.way && { way: (t: never) => d.way!(t as T) }),
    ...(d.feet && { feet: (t: never) => d.feet!(t as T) }),
    notes: (name, t, parts, sizes, fmt) => [
      name + ' · SlotForge Foundry ' + d.title.toLowerCase() + ' kit', '', d.about(t as T, fmt), '', 'Parts, as they lie on the plate:',
      ...parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')), '', 'Printing', '- ' + d.printing, '', 'Putting it together',
      ...d.steps(t as T).map((s, i) => i + 1 + '. ' + s),
    ].join('\n'),
    fields: d.fields.map(([key, label, choices, when]): RallyField => [key, label, choices ?? (d.limits[key] ? 'number' : typeof base[key] === 'boolean' ? 'check' : 'text'), d.limits[key] ? limits[key] : undefined, when]),
  };
}
