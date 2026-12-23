// A kit of props on their own, to stand beside the track: so many of each,
// laid in a row on the table, each part printing flat as props do.

import type { Deletable, Own, Wasm } from '../types.ts';
import { PROP_IDS, PROP_PARTS, placeProp, propOf, stillMade } from './props.ts';
import { kindThickness } from './thickness.ts';
// Nothing of it has a thickness to set: it is made whole.
kindThickness('props', {});

/** One kind of prop in the kit, and how many. */
export interface PropsKitItem {
  type: string;
  count: number;
}
/** A props kit as validatePropsKit() keeps it. */
export interface PropsKit {
  kind: string;
  items: PropsKitItem[];
}
/** A prop as it stands in the row. */
interface RowProp {
  type: string;
  x: number;
  y: number;
  rotation: number;
  n: number;
}

export const PROPS_DEFAULTS = Object.freeze({
  kind: 'props',
  items: Object.freeze([Object.freeze({ type: 'tyre-stack', count: 3 }), Object.freeze({ type: 'cone', count: 4 })]),
});
export const PROPS_KIT = Object.freeze({ kinds: PROP_IDS.length, most: 12, gap: 4 });
const MANY = PROP_PARTS;

/** The kit as kept: each item a known prop and how many, at most twelve of each. */
export function validatePropsKit(input: unknown): PropsKit {
  // any: saved building data, checked field by field below
  const b: any = { ...PROPS_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(b)) if (!Object.hasOwn(PROPS_DEFAULTS, key)) throw Error('The props have an unknown setting: ' + key + '.');
  if (Array.isArray(b.items) && b.items.length) {
    b.items = b.items.filter(stillMade);
    // Nothing but props there no longer are: a new kit's.
    if (!b.items.length) b.items = PROPS_DEFAULTS.items;
  }
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > PROPS_KIT.kinds) throw Error('Choose 1 to ' + PROPS_KIT.kinds + ' kinds of prop.');
  const seen = new Set<string>();
  // any: saved prop items, checked here
  b.items = b.items.map((it: any, i: number) => {
    if (!it || typeof it !== 'object' || Object.keys(it).some((k) => !['type', 'count'].includes(k))) throw Error('Prop ' + (i + 1) + ' has a type and a count.');
    if (!PROP_IDS.includes(it.type)) throw Error('Prop ' + (i + 1) + ': choose a prop from the list.');
    if (seen.has(it.type)) throw Error('The ' + propOf(it.type)!.name.toLowerCase() + ' is in the list twice: give it one count.');
    seen.add(it.type);
    if (!Number.isInteger(it.count) || it.count < 1 || it.count > PROPS_KIT.most) throw Error('Make 1 to ' + PROPS_KIT.most + ' of the ' + propOf(it.type)!.name.toLowerCase() + '.');
    return { type: it.type, count: it.count };
  });
  return b;
}

/** Where each prop stands in the row: its type and its footprint's corner. */
export function propsRow(b: PropsKit) {
  const out: RowProp[] = [];
  let x = 0;
  for (const it of b.items)
    for (let k = 0; k < it.count; k++) {
      out.push({ type: it.type, x, y: 0, rotation: 0, n: k + 1 });
      // The kit holds known props only.
      x += propOf(it.type)!.size[0] + PROPS_KIT.gap;
    }
  return out;
}
/** The row on the table, [x0, y0, x1, y1]. */
export function propsFootprint(b: PropsKit) {
  const row = propsRow(b);
  // A checked kit has at least one prop.
  const last = row.at(-1)!;
  return [0, 0, last.x + propOf(last.type)!.size[0], Math.max(...row.map((p) => propOf(p.type)!.size[1]))];
}
const partsOf = (b: PropsKit) =>
  propsRow(b).flatMap((p) =>
    (MANY[p.type as keyof typeof MANY] ?? ['']).map((key: string) => ({
      id: p.type + '-' + p.n + (key ? '-' + key : ''),
      name: propOf(p.type)!.name + (b.items.find((it) => it.type === p.type)!.count > 1 ? ' ' + p.n : '') + (key ? ', ' + key.replace('-', ' ') : ''),
      role: 'frame',
    })),
  );
export function propsLayout(input: unknown) {
  const b = validatePropsKit(input);
  return { building: b, parts: partsOf(b) };
}
export function buildPropsKit(wasm: Wasm, input: unknown) {
  const b = validatePropsKit(input);
  const temp: Deletable[] = [],
    own: Own = (s) => (temp.push(s), s);
  try {
    const ids = partsOf(b);
    const parts = propsRow(b)
      .flatMap((p) => placeProp(wasm, own, p, 0))
      .map((q, i) => ({ ...ids[i], solid: q.solid, turn: q.pose, apart: [0, 0, 0] }));
    const keep = new Set<unknown>(parts.map((p) => p.solid));
    for (const s of new Set(temp)) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of new Set(temp)) s.delete();
    throw e;
  }
}
