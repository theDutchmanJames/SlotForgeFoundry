// A row of houses, a building kind of its own: the settings the row was made
// from, and its houses, each kept whole as a box building with colours of its
// own. So one house can be opened, changed and printed by itself, the row
// stands on a track plan as one, and a saved row stays as it was even when
// the maker (terrace-maker.ts) draws other houses later. Changing a setting
// makes the houses again, but for those that were changed by hand (`own`).
// A row can also be one building of the user's own again and again, each a
// variation of it (building-surprise.ts), and its houses new or old
// (building-age.ts). Neighbours stand wall to wall (party-walls.ts). A row can go down a slope:
// each house then stands on a higher base than the one below it.
import { trimsLeft } from './trim-strips.ts';
import { AGES, checkAged, isAge, type Age } from '../building-aged.ts';
import { ageBuilding } from '../building-age.ts';
import { surprise } from '../building-surprise.ts';
import type { Deletable, Format, Manifold, Ring, Vec3, Wasm } from '../types.ts';
import type { PlateSize } from './drive-through.ts';
import { KIT, buildGarage, buildingLayout, stairPlace, stepOf, validateBuilding, type Building, type KitPart as HousePart } from './building.ts';
import type { KitPart, KitPartInfo, Rect } from './container-crane.ts';
import { ledgesOf } from './party-walls.ts';
import { SCALERS, limitsAt, scaleBuilding, type ModelScale } from './model-scale.ts';
import { rect } from './plain-shapes.ts';
import { kitShapes } from './kit-shapes.ts';
import { extraFeet, type Extra } from './extras.ts';
import { chance, makeHouse, type Picks, type Plot } from './terrace-maker.ts';
import { ROW_STYLES, styleOf } from './terrace-styles.ts';
import { detailScale, kindThickness, withBuilding } from './thickness.ts';

export { ROW_STYLES };
/** The style of a row that is one building of the user's own, varied. */
export const OWN_STYLE = 'own';
/** The building such a row is made from. */
export interface RowSource { name: string; building: Building; colours: any }

export interface RowHouse {
  name: string;
  // any: a box building's settings, checked by validateBuilding.
  building: Building;
  // any: its colours, as building-colours.ts keeps them.
  colours: any;
  /** Changed by hand: the row's settings leave it as it is, but for its place. */
  own?: boolean;
  /** Another house asked for in its place, so many times. */
  again?: number;
}
export interface Terrace {
  kind: 'terrace';
  style: string;
  count: number;
  sizing: 'length' | 'widths';
  length: number;
  widthFrom: number;
  widthTo: number;
  form: 'full' | 'relief';
  depth: number;
  reliefDepth: number;
  storeysFrom: number;
  storeysTo: number;
  differ: string;
  number: number;
  cornerLeft: boolean;
  cornerRight: boolean;
  shops: 'none' | 'some' | 'all';
  archway: boolean;
  roof: string;
  ridge: string;
  fall: 'level' | 'left' | 'right';
  drop: number;
  pavement: boolean;
  pavementWide: number;
  /** How old its houses are; mixed: some of them. */
  age: Age | 'mixed';
  source?: RowSource;
  houses: RowHouse[];
}
const LIMITS_32 = { count: [2, 12], length: [110, 2300], widthFrom: [54, 180], widthTo: [54, 180], depth: [70, 200], reliefDepth: [30, 60], storeysFrom: [1, 4], storeysTo: [1, 4], number: [1, 999], drop: [1, 8], pavementWide: [8, 60] };
export const TERRACE_LIMITS = limitsAt(LIMITS_32);
export const TERRACE_DEFAULTS: Omit<Terrace, 'houses'> = Object.freeze({
  kind: 'terrace', style: 'canal', count: 5, sizing: 'widths', length: 420, widthFrom: 70, widthTo: 90, form: 'full', depth: 110, reliefDepth: 45, storeysFrom: 3, storeysTo: 4, differ: '3', number: 1,
  cornerLeft: false, cornerRight: false, shops: 'some', archway: false, roof: 'mixed', ridge: 'mixed', fall: 'level', drop: 4, pavement: true, pavementWide: 18, age: 'new',
});
const DIFFER = [['0', 'All alike'], ['1', 'A little'], ['2', 'A lot'], ['3', 'All different']] as const;
const SHOPS = [['none', 'None'], ['some', 'In some houses'], ['all', 'In every house']] as const;
const ROOFS = [['mixed', 'As the style has them'], ['gable', 'Two-sided'], ['gambrel', 'Two slopes a side'], ['flat', 'Flat']] as const;
const RIDGES = [['mixed', 'As the style has them'], ['street', 'Gables to the street'], ['along', 'Along the street']] as const;
const FALLS = [['level', 'Is level'], ['left', 'Goes down to the left'], ['right', 'Goes down to the right']] as const;
/** The fields of its card, as a rally kind lists them. */
export const TERRACE_FIELDS = [
  ['style', 'Style', [...ROW_STYLES.map((s) => [s.id, s.label] as const), [OWN_STYLE, 'One building, varied'] as const]],
  ['count', 'How many houses', 'number', [2, 12]],
  ['differ', 'How much they differ', DIFFER],
  ['number', 'Row number', 'number', LIMITS_32.number],
  ['age', 'Age', [...AGES, ['mixed', 'Mixed'] as const]],
  ['sizing', 'Size by', [['widths', 'The width of the houses'], ['length', 'The length of the row']]],
  ['length', 'Length of the row', 'number', TERRACE_LIMITS.length, ['sizing', 'length']],
  ['widthFrom', 'Narrowest house', 'number', TERRACE_LIMITS.widthFrom, ['sizing', 'widths']],
  ['widthTo', 'Widest house', 'number', TERRACE_LIMITS.widthTo, ['sizing', 'widths']],
  ['form', 'Print', [['full', 'Whole houses'], ['relief', 'Fronts only, for a backdrop']]],
  ['depth', 'Depth', 'number', TERRACE_LIMITS.depth, ['form', 'full']],
  ['reliefDepth', 'Depth', 'number', TERRACE_LIMITS.reliefDepth, ['form', 'relief']],
  ['storeysFrom', 'Fewest storeys', 'number', LIMITS_32.storeysFrom],
  ['storeysTo', 'Most storeys', 'number', LIMITS_32.storeysTo],
  ['roof', 'Kind of roof', ROOFS],
  ['ridge', 'Ridge', RIDGES, undefined, ['roof', 'mixed', 'gable']],
  ['cornerLeft', 'Corner house at the left end', 'check'],
  ['cornerRight', 'Corner house at the right end', 'check'],
  ['shops', 'Shops', SHOPS],
  ['archway', 'An archway through one house', 'check', undefined, ['form', 'full']],
  ['fall', 'Ground', FALLS],
  ['drop', 'Each house lower by', 'number', TERRACE_LIMITS.drop, ['fall', 'left', 'right']],
  ['pavement', 'Pavement in front', 'check'],
  ['pavementWide', 'Pavement, how wide', 'number', TERRACE_LIMITS.pavementWide, ['pavement', 'true']],
] as const;
kindThickness('terrace', {});

/** Between two houses, so that they go side by side as printed. */
export const ROW_GAP = 0.2;
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100;
const mm = (v: number) => String(r1(v));

/** Where each house stands along the row: the left end of its walls, from that of the first. */
export function housePlaces(t: Pick<Terrace, 'houses'>): number[] {
  let x = 0;
  return t.houses.map((h) => { const at = x; x += h.building.width + ROW_GAP; return at; });
}
/** The settings alone, each checked. */
// any: saved project data, checked here.
function checkRecipe(input: any): Omit<Terrace, 'houses'> {
  const given = input && typeof input === 'object' ? input : {}, k = detailScale(), out: any = { kind: 'terrace' };
  for (const key of Object.keys(given)) if (key !== 'houses' && key !== 'source' && !Object.hasOwn(TERRACE_DEFAULTS, key)) throw Error('Row of houses: unknown setting ' + key + '.');
  for (const [key, label, type] of TERRACE_FIELDS) {
    const start = TERRACE_DEFAULTS[key], isSize = key in LIMITS_32 && !['count', 'storeysFrom', 'storeysTo', 'number'].includes(key), v = given[key] ?? (isSize ? r2((start as number) * k) : start);
    if (type === 'number') {
      const [lo, hi] = TERRACE_LIMITS[key as keyof typeof LIMITS_32];
      if (!Number.isFinite(v) || v < lo || v > hi || (!isSize && !Number.isInteger(v))) throw Error(label + ' must be ' + (isSize ? 'between ' + mm(lo) + ' and ' + mm(hi) + ' mm.' : 'a whole number from ' + lo + ' to ' + hi + '.'));
    } else if (type === 'check') {
      if (typeof v !== 'boolean') throw Error(label + ': choose yes or no.');
    } else if (!type.some(([id]) => id === v)) throw Error(label + ': choose one from the list.');
    out[key] = v;
  }
  if (given.source !== undefined) out.source = checkSource(given.source);
  if (out.style === OWN_STYLE) {
    if (!out.source) throw Error('Choose another style: this row has no building to make variations of.');
    return out;
  }
  if (out.storeysTo < out.storeysFrom) throw Error('Most storeys cannot be less than the fewest: ' + out.storeysFrom + '.');
  if (out.sizing === 'widths' && out.widthTo < out.widthFrom) throw Error('The widest house cannot be narrower than the narrowest: ' + mm(out.widthFrom) + ' mm.');
  return out;
}
// any: the building as saved, checked here.
function checkSource(raw: any): RowSource {
  const { name, building, colours } = checkHouse({ name: raw?.name, building: raw?.building, colours: raw?.colours ?? undefined }, 0);
  return { name, building, colours };
}
const hasArchway = (t: Omit<Terrace, 'houses'>) => t.style !== OWN_STYLE && t.archway && t.form === 'full';
/** The room an archway needs in a house, at 1:32. */
const ARCH_WIDTH = 98;
/** How high the base of each house is: each a step over the one below it, the lowest as high as a pavement in front needs. */
function basesOf(t: Omit<Terrace, 'houses'>, n: number) {
  const k = detailScale(), low = t.fall === 'level' ? 6 * k : Math.max(6 * k, t.drop + 2.5 * k);
  return Array.from({ length: n }, (_, i) => r2(low + (t.fall === 'level' ? 0 : t.drop * (t.fall === 'left' ? i : n - 1 - i))));
}
/** The widths of the houses at 1:32; those kept have their own. */
function widthsOf(t: Omit<Terrace, 'houses'>, own: readonly (RowHouse | undefined)[]) {
  const k = detailScale(), n = t.count, differ = Number(t.differ), share = (i: number) => (differ < 2 && !own[i]?.again ? 0.5 : chance(t.number, 'width', i, own[i]?.again ?? 0));
  const widths = Array.from({ length: n }, (_, i) => (own[i]?.own ? own[i]!.building.width / k : 0)), open = widths.flatMap((w, i) => (w ? [] : [i]));
  if (t.sizing === 'widths') for (const i of open) widths[i] = Math.round((t.widthFrom + share(i) * (t.widthTo - t.widthFrom)) / k);
  else {
    const least = 54, room = (t.length - (n - 1) * ROW_GAP - 2 * KIT.ledge) / k - widths.reduce((a, w) => a + w, 0);
    if (open.length && room < least * open.length) throw Error('Length of the row: ' + n + ' houses need at least ' + mm(Math.ceil(t.length + (least * open.length - room) * k)) + ' mm. Make the row longer, or have fewer houses.');
    if (open.length && room > 190 * open.length) throw Error('Length of the row: ' + n + ' houses fill at most ' + mm(Math.floor(t.length - (room - 190 * open.length) * k)) + ' mm. Have more houses, or make the row shorter.');
    // Some wider and some narrower, none under the least, and together as long as asked for.
    const spread = [0, 0, 0.5, 0.7][differ], parts = open.map((i) => 1 + spread * (share(i) - 0.5)), sum = parts.reduce((a, v) => a + v, 0), slack = room - least * open.length;
    open.forEach((i, j) => (widths[i] = Math.min(190, least + (slack * parts[j]) / sum)));
  }
  // A house with an archway is wide enough for it and a door beside it: the others give up some of theirs.
  let arch = -1;
  if (hasArchway(t)) {
    const can = open.filter((i) => n < 3 || (i > 0 && i < n - 1)), first = can.length ? can[Math.floor(chance(t.number, 'archway') * can.length)] : -1;
    if (first >= 0) {
      const short = ARCH_WIDTH - widths[first], others = open.filter((i) => i !== first), give = others.reduce((a, i) => a + Math.max(0, widths[i] - 66), 0);
      if (short <= 0) arch = first;
      else if (t.sizing === 'widths') { if (t.widthTo / k >= 80) (widths[first] = ARCH_WIDTH), (arch = first); }
      else if (give >= short) { for (const i of others) widths[i] -= (Math.max(0, widths[i] - 66) * short) / give; widths[first] = ARCH_WIDTH; arch = first; }
    }
  }
  return { widths: widths.map((w, i) => (own[i]?.own ? w : r1(w))), arch };
}
/** What of an add-on is measured from the table: it goes up and down with the house behind it. A porch and a side building stand on the floor of the house. */
const FROM_TABLE: Readonly<Record<string, readonly string[]>> = {
  buttress: ['height'], shores: ['height'], coveredwalk: ['high'], fabricawning: ['high'], positions: ['foot'], noticeboard: ['foot'], signs: ['foot'], picturesign: ['foot'], speakers: ['foot'],
  cornertower: ['start', 'height'], clocktower: ['start', 'height'], pipes: ['low', 'height'],
};
function lift(extras: readonly any[], up: number): any[] {
  return extras.map((e) => {
    const moved = { ...e };
    // What begins on the table still does.
    for (const key of FROM_TABLE[e.type] ?? []) if (typeof e[key] === 'number' && e[key] > 0) moved[key] = r2(e[key] + up);
    return moved;
  });
}
/** A house changed by hand, put in its place: against its neighbours, on its base. What cannot be on a wall against a neighbour is left out. */
function placeOwn(house: RowHouse, plot: Omit<Plot, 'width'>): RowHouse {
  const b: any = structuredClone(house.building);
  const up = r2(plot.base) - b.baseHeight, asIt = b.extras;
  b.baseHeight = r2(plot.base);
  if (plot.joined.length) b.joined = plot.joined; else delete b.joined;
  // A neighbour comes where the backdrop was.
  if (b.backdrop && plot.joined.includes(b.backdrop.side)) delete b.backdrop;
  // Its add-ons at the same height on the house; at the height they had where that is past their limits.
  for (const extras of up && asIt?.length ? [lift(asIt, up), asIt] : [asIt]) {
    if (extras) b.extras = extras;
    try {
      return { ...house, building: validateBuilding(b) as Building };
    } catch {
      // The next way.
    }
  }
  if (up && asIt) b.extras = lift(asIt, up);
  const off = (q: any) => !plot.joined.includes(q.wall) && !(typeof q.corner === 'string' && plot.joined.some((s) => q.corner.endsWith(s)));
  for (const s of [b, ...b.upper]) for (const key of ['openings', 'lettering', 'adverts']) if (s[key]) s[key] = s[key].filter(off);
  for (const s of [b, ...b.upper]) if (s.trims) s.trims = trimsLeft(s, (wall) => plot.joined.includes(wall as never));
  for (const key of ['climbers', 'extras']) if (b[key]) b[key] = b[key].filter(off);
  if (plot.joined.includes(b.accessWall)) b.access = 'none';
  try {
    return { ...house, building: validateBuilding(b) as Building };
  } catch (e) {
    throw Error(house.name + (house.own ? ', which you changed,' : '') + ' cannot stand in the row: ' + (e as Error).message);
  }
}
/** How old a house of the row is. */
const AGED_MIX: readonly Age[] = ['new', 'used', 'used', 'worn', 'worn', 'ruined'];
function aged(t: Omit<Terrace, 'houses'>, house: RowHouse, i: number): RowHouse {
  const level = t.age === 'mixed' ? AGED_MIX[Math.floor(chance(t.number, 'age', i, house.again ?? 0) * AGED_MIX.length)] : t.age;
  // New: also when the building itself was made older.
  if (!isAge(level) || (level === 'new' && !checkAged(house.colours?.aged))) return house;
  const made = ageBuilding(house.building, house.colours, level, 1 + Math.floor(chance(t.number, 'damage', i, house.again ?? 0) * 900));
  return { ...house, building: made.building as Building, colours: made.colours };
}
/** A building of the user's own in a place of the row. Its gutters stay where the eaves are at the front and the back, their pipe at a free end of the row. */
function placeSource(house: RowHouse, plot: Omit<Plot, 'width'>): RowHouse {
  // Scaffolding that goes round a corner, or is sheeted at one end, has no place between neighbours.
  if (plot.joined.length && (house.building as any).extras.some((e: any) => e.type === 'scaffold')) house = { ...house, building: { ...house.building, extras: (house.building as any).extras.filter((e: any) => e.type !== 'scaffold' || (e.corner === 'none' && (e.sheet === 'none' || e.sheetOn === 'whole'))) } as unknown as Building };
  const b: any = house.building, off = { ...house, building: { ...b, gutters: false, downpipes: 'none' } as Building };
  if (!b.gutters || !plot.joined.length) return placeOwn(house, plot);
  if (!['gable', 'gambrel'].includes(b.roof) || b.ridge !== 'width') return placeOwn(off, plot);
  try {
    const pipe = b.downpipes !== 'none' && plot.joined.length === 1 ? (plot.joined[0] === 'left' ? 'right' : 'left') : 'none';
    return placeOwn({ ...house, building: { ...b, downpipes: pipe } as Building }, plot);
  } catch {
    return placeOwn(off, plot);
  }
}
/** The whole row from one building: each house a variation of it, all of them the same when nothing may differ. */
function ownRow(t: Omit<Terrace, 'houses'>, kept: readonly RowHouse[]): RowHouse[] {
  const { building, colours } = t.source!, bases = basesOf(t, t.count), amount = [0, 0.4, 0.7, 1][Number(t.differ)];
  return Array.from({ length: t.count }, (_, i) => {
    const joined = [...(i > 0 ? (['left'] as const) : []), ...(i < t.count - 1 ? (['right'] as const) : [])], old = kept[i], again = old?.again ?? 0, plot = { i, base: bases[i], joined: [...joined], corners: [], again };
    if (old?.own) return placeOwn({ ...old }, plot);
    const plain: RowHouse = { name: 'House ' + (i + 1), building, colours: colours ?? {}, ...(again && { again }) };
    // One that cannot stand against its neighbours is drawn again.
    for (let j = 0; (amount || again) && j < 6; j++) {
      const drawn = surprise({ building, colours }, 1 + Math.floor(chance(t.number, 'own', i, again, j) * 1e6), { amount: amount || 0.4 });
      if (!drawn) break;
      try {
        return aged(t, placeSource({ ...plain, building: drawn.building, colours: drawn.colours }, plot), i);
      } catch {
        // The next one.
      }
    }
    return aged(t, placeSource(plain, plot), i);
  });
}
/** Whether a building can stand in a row between two others: null, or why not. */
// any: a building of any kind.
export function whyNoStreet(building: any): string | null {
  if ((building?.kind ?? 'garage') !== 'garage') return 'Only a building with four walls stands in a row.';
  try {
    withBuilding(building, () => placeSource({ name: 'It', building: building as Building, colours: null }, { i: 1, base: 6 * detailScale(), joined: ['left', 'right'], corners: [], again: 0 }));
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
/** The houses of a row from its settings; `kept` are those there now, of which the ones changed by hand stay. */
export function makeRow(t: Omit<Terrace, 'houses'>, kept: readonly RowHouse[] = []): RowHouse[] {
  if (t.style === OWN_STYLE) return ownRow(t, kept);
  const k = detailScale(), scale = Math.round(32 / k) as ModelScale, { widths, arch } = widthsOf(t, kept), bases = basesOf(t, t.count);
  let before: Picks | null = null;
  return widths.map((width, i) => {
    const joined = [...(i > 0 ? (['left'] as const) : []), ...(i < t.count - 1 ? (['right'] as const) : [])], corners = [...(i === 0 && t.cornerLeft ? (['left'] as const) : []), ...(i === t.count - 1 && t.cornerRight ? (['right'] as const) : [])];
    const old = kept[i], again = old?.again ?? 0, plot = { i, base: bases[i], joined: [...joined], corners, again };
    const made = makeHouse(
      { style: t.style, scale, depth: r1((t.form === 'relief' ? t.reliefDepth : t.depth) / k), storeysFrom: t.storeysFrom, storeysTo: t.storeysTo, differ: Number(t.differ), number: t.number, shops: t.shops, archway: arch, relief: t.form === 'relief', roof: t.roof, ridge: t.roof === 'mixed' || t.roof === 'gable' ? t.ridge : 'mixed', pavement: t.pavement },
      { ...plot, width, base: bases[i] / k }, before,
    );
    before = made.picks;
    if (old?.own) return placeOwn({ ...old }, plot);
    return aged(t, { name: 'House ' + (i + 1) + (made.shop ? ', shop' : i === arch ? ', archway' : ''), building: made.building as Building, colours: made.colours, ...(again && { again }) }, i);
  });
}
/** What the row could not do as asked, in words; null when it did. */
export function rowNote(t: Terrace): string | null {
  if (hasArchway(t) && !t.houses.some((h) => h.building.extras?.some((e: { type: string }) => e.type === 'passage'))) return 'No house is wide enough for an archway: it needs about ' + mm(ARCH_WIDTH * detailScale()) + ' mm. Make the row longer, or the houses wider.';
  return null;
}

// The same houses are checked again and again while a row is on screen: each once.
const CHECKED = new Map<string, Building>();
// any: a house as saved, checked here.
function checkHouse(raw: any, i: number): RowHouse {
  if (!raw || typeof raw !== 'object' || Object.keys(raw).some((key) => !['name', 'building', 'colours', 'own', 'again'].includes(key))) throw Error('House ' + (i + 1) + ' of the row cannot be read.');
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 80) : 'House ' + (i + 1);
  if ((raw.building?.kind ?? 'garage') !== 'garage') throw Error(name + ': a house in a row is a standard building with four walls.');
  if (Math.abs((raw.building.scale ?? 32) - 32 / detailScale()) > 0.01) throw Error(name + ' is of another scale than the row.');
  if (raw.colours !== undefined && (!raw.colours || typeof raw.colours !== 'object' || Array.isArray(raw.colours))) throw Error(name + ': its colours cannot be read.');
  const key = detailScale() + JSON.stringify(raw.building);
  let building = CHECKED.get(key);
  if (!building) {
    try {
      building = validateBuilding(raw.building) as Building;
    } catch (e) {
      throw Error(name + ': ' + (e as Error).message);
    }
    if (CHECKED.size > 200) CHECKED.clear();
    CHECKED.set(key, building);
  }
  return { name, building: structuredClone(building), colours: raw.colours ?? null, ...(raw.own === true && { own: true }), ...(Number.isInteger(raw.again) && raw.again > 0 && { again: raw.again }) };
}
/** The row as it is kept. Without houses (a standard row, or a new one) they are made from its settings. */
// any: saved project data, checked here.
export function validateTerrace(input: any): Terrace {
  const t = checkRecipe(input);
  if (input?.houses === undefined) return { ...t, houses: makeRow(t) };
  if (!Array.isArray(input.houses) || input.houses.length < 1 || input.houses.length > LIMITS_32.count[1]) throw Error('A row has 2 to 12 houses.');
  return { ...t, houses: input.houses.map(checkHouse) };
}
/** The row with its settings changed: the houses made again, but for those changed by hand. */
export const remakeRow = (t: Terrace): Terrace => { const recipe = checkRecipe(t); return { ...recipe, houses: makeRow(recipe, t.houses) }; };
/** Settings as the page reads them, without houses: those there now when nothing changed, or the row made again. */
// any: the page's building, its scale beside its settings.
export function rowFrom(next: any, now: any): any {
  if (next.kind !== 'terrace' || next.houses || now.kind !== 'terrace') return next;
  return withBuilding(next, () => {
    // The page reads fields; the building the row is made from comes along by itself.
    const { scale: _, thickness: __, ...settings } = next, recipe = checkRecipe({ ...(now.source && { source: now.source }), ...settings });
    const same = Object.keys(recipe).every((key) => key === 'source' || recipe[key as keyof typeof recipe] === now[key]);
    return { ...next, ...recipe, houses: same ? now.houses : makeRow(recipe, now.houses) };
  });
}
/** Another house in one place. The others stay: of the houses that could come, one that leaves its neighbours as they are. */
export function swapHouse(t: Terrace, i: number): Terrace {
  const from = t.houses[i].again ?? 0, others = (houses: readonly RowHouse[]) => JSON.stringify(houses.map((h, j) => (j === i ? 0 : { ...h, building: { ...h.building, width: 0 } })));
  let first: Terrace | null = null;
  for (let again = from + 1; again < from + 9; again++) {
    const next = remakeRow({ ...t, houses: t.houses.map((h, j) => (j === i ? { name: h.name, building: h.building, colours: h.colours, again } : h)) });
    if (JSON.stringify(next.houses[i].building) === JSON.stringify(t.houses[i].building)) continue;
    first ??= next;
    if (others(next.houses) === others(t.houses)) return next;
  }
  return first ?? t;
}
/** A house changed by hand put back in its place in the row: on its base, against its neighbours. */
export function putHouse(t: Terrace, i: number, house: RowHouse): Terrace {
  const n = t.houses.length, joined = [...(i > 0 ? (['left'] as const) : []), ...(i < n - 1 ? (['right'] as const) : [])];
  return { ...t, houses: t.houses.map((h, j) => (j === i ? placeOwn({ ...house, own: true }, { i, base: basesOf(t, n)[i], joined: [...joined], corners: [], again: 0 }) : h)) };
}

// At another scale: its own sizes in proportion, the houses changed by hand too, and the others made for that scale,
// where the finest bars of a window may want to be wider and the letters larger.
SCALERS.terrace = (row, to) => {
  const { houses, source, ...recipe } = row, at: Omit<Terrace, 'houses'> & { scale?: ModelScale } = scaleBuilding(recipe, to), { scale: _, ...sizes } = at;
  const own = source && { source: { ...source, building: scaleBuilding(source.building, to) } };
  return withBuilding({ scale: to }, () => ({ ...at, ...own, houses: makeRow(checkRecipe({ ...sizes, ...own }), houses.map((h: RowHouse) => (h.own ? { ...h, building: scaleBuilding(h.building, to) } : h))) }));
};

/** The pavement before one house: level, or up along the street; from `x0` to `x1`, its top there. */
interface Paving { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
export function pavingOf(t: Terrace, i: number): Paving | null {
  if (!t.pavement) return null;
  const b = t.houses[i].building, k = detailScale(), m = KIT.ledge, [l, r] = ledgesOf(b, m), top = b.baseHeight - Math.min(1, 0.8 * k), low = t.fall === 'level' ? top : Math.max(1, top - t.drop);
  return { x0: -l - (l ? 0 : ROW_GAP / 2 - 0.05), x1: b.width + r + (r ? 0 : ROW_GAP / 2 - 0.05), z0: t.fall === 'right' ? top : low, z1: t.fall === 'right' ? low : top, y0: -m - ROW_GAP - t.pavementWide, y1: -m - ROW_GAP };
}
/** Slabs of the pavement before a house, each as long as it is wide or nearly so. */
const slabsOf = (p: Paving) => Math.max(2, Math.round((p.x1 - p.x0) / (15 * detailScale())));
/** The pavement in pieces that fit the plate, cut between two slabs. One piece: what is left of it after all that stands in it; in more, each side of it. */
function splitPaving(bodies: Manifold[], p: Paving, plate: PlateSize | null): Manifold[] {
  const [whole, ...others] = bodies, long = p.x1 - p.x0, room = plate ? Math.max(plate.width, plate.depth) - 2 * (plate.margin ?? 0) : Infinity, n = slabsOf(p), pieces = Math.ceil(long / room);
  // Scaffolding along the whole front leaves none of it.
  if (!whole) return [];
  if (pieces < 2) {
    for (const q of others) q.delete();
    return [whole];
  }
  // Each piece takes whole slabs, as even as they go; more pieces where whole slabs would not fit.
  for (let k = pieces; k <= n; k++) {
    const ends = Array.from({ length: k + 1 }, (_, j) => Math.round((n * j) / k));
    if (ends.some((e, j) => j && ((e - ends[j - 1]) * long) / n > room)) continue;
    const at = ends.map((e) => p.x0 + (long * e) / n), out: Manifold[] = [];
    for (const body of bodies) {
      let rest = body;
      for (const x of at.slice(1, -1)) {
        const [right, left] = rest.splitByPlane([1, 0, 0], x);
        rest.delete();
        out.push(left);
        rest = right;
      }
      out.push(rest);
    }
    // Less than half a slab is not worth a piece.
    const keep = out.filter((q) => { const { min, max } = q.boundingBox(); return !q.isEmpty() && max[0] - min[0] > long / n / 2; });
    for (const q of out) if (!keep.includes(q)) q.delete();
    return keep.sort((a, b) => a.boundingBox().min[0] - b.boundingBox().min[0]);
  }
  for (const q of others) q.delete();
  return [whole];
}
function buildPaving(wasm: Wasm, p: Paving, house: readonly { solid: Manifold }[]): Manifold[] {
  const temp: Deletable[] = [], own = <S extends Deletable>(s: S) => (temp.push(s), s), k = detailScale(), { sweep } = kitShapes(wasm, own);
  const along = (ring: Ring, y0: number, y1: number) => sweep(ring, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y0, y1);
  try {
    const top = (x: number) => p.z0 + ((p.z1 - p.z0) * (x - p.x0)) / (p.x1 - p.x0), deep = Math.min(0.5, 0.3 * Math.min(p.z0, p.z1)), wide = Math.max(0.6, 0.8 * k), kerb = p.y0 + Math.max(2.5, 4 * k);
    const cuts = [along([[p.x0 - 1, top(p.x0 - 1) - deep], [p.x1 + 1, top(p.x1 + 1) - deep], [p.x1 + 1, top(p.x1 + 1) + 5], [p.x0 - 1, top(p.x0 - 1) + 5]], kerb, kerb + wide)];
    // Slabs behind the kerb, their joints straight across.
    const n = slabsOf(p);
    for (let j = 1; j < n; j++) { const x = p.x0 + ((p.x1 - p.x0) * j) / n; cuts.push(along(rect(x - wide / 2, top(x) - deep, x + wide / 2, top(x) + 9), kerb, p.y1 + 1)); }
    // What the house has out in front, a tower at the corner or steps of its own, stands clear of it.
    for (const { solid } of house) {
      const { min, max } = solid.boundingBox();
      if (min[1] < p.y1 && min[2] < Math.max(p.z0, p.z1) + 0.3) cuts.push(along(rect(min[0] - 0.3, -1, max[0] + 0.3, 99), min[1] - 0.3, p.y1 + 1));
    }
    const all = own(along([[p.x0, 0], [p.x1, 0], [p.x1, p.z1], [p.x0, p.z0]], p.y0, p.y1).subtract(own(wasm.Manifold.union(cuts))));
    // The largest first.
    return all.decompose().sort((a, q) => q.volume() - a.volume());
  } finally {
    for (const s of new Set(temp)) s.delete();
  }
}

/** Before its id, the house a part is of: 'h1-'. */
export const houseId = (i: number) => 'h' + (i + 1) + '-';
type Built = HousePart & { of?: unknown };
/** One house of a row, built where it would stand alone: its parts and its piece of pavement, in its colours. */
export function buildHouse(wasm: Wasm, t: Terrace, i: number, plate: PlateSize | null = null): Built[] {
  const house = t.houses[i], parts = buildGarage(wasm, house.building, plate) as Built[], paving = pavingOf(t, i);
  for (const p of parts) p.of = house.colours;
  if (paving) {
    const base = parts[0];
    try {
      const pieces = splitPaving(buildPaving(wasm, paving, parts.filter((p) => p !== base)), paving, plate), n = pieces.length;
      pieces.forEach((solid, j) => parts.push({ id: 'pavement' + (n > 1 ? '-' + (j + 1) : ''), name: 'Pavement' + (n > 1 ? ' ' + (j + 1) + ' of ' + n : ''), role: 'buildingBase', solid, apart: [(j - (n - 1) / 2) * 12, -30, 0], lie: [0, 0, 0], of: house.colours }));
    } catch (e) {
      for (const p of parts) p.solid.delete();
      throw e;
    }
  }
  return parts;
}
/** A house's part, where it stands in the row. */
export const inRow = (i: number, n: number, name: string) => ({ id: houseId(i), name: name + ': ', apart: [(i - (n - 1) / 2) * 45, 0, 0] as Vec3 });
export function buildTerrace(wasm: Wasm, input: unknown, plate: PlateSize | null = null): KitPart[] {
  const t = validateTerrace(input), places = housePlaces(t), out: Built[] = [];
  try {
    t.houses.forEach((_, i) => {
      const to = inRow(i, t.houses.length, 'House ' + (i + 1));
      for (const p of buildHouse(wasm, t, i, plate)) {
        const solid = p.solid.translate([places[i], 0, 0]);
        p.solid.delete();
        out.push({ id: to.id + p.id, name: to.name + p.name[0].toLowerCase() + p.name.slice(1), role: p.role, solid, apart: [p.apart[0] + to.apart[0], p.apart[1], p.apart[2]], ...(p.outward && { outward: p.outward }), ...(p.lie && { lie: p.lie }), ...(p.turn && { turn: p.turn }), ...(p.flip && { flip: true }), of: p.of });
      }
    });
    return out as unknown as KitPart[];
  } catch (e) {
    for (const p of out) p.solid.delete();
    throw e;
  }
}
export function terraceLayout(input: unknown) {
  const building = validateTerrace(input), parts: KitPartInfo[] = [];
  building.houses.forEach((h, i) => {
    const to = inRow(i, building.houses.length, 'House ' + (i + 1));
    for (const p of [...buildingLayout(h.building).parts, ...(building.pavement ? [{ id: 'pavement', name: 'Pavement', role: 'buildingBase' }] : [])]) parts.push({ id: to.id + p.id, name: to.name + p.name[0].toLowerCase() + p.name.slice(1), role: p.role });
  });
  return { building, parts };
}
/** What a house stands on: its base, its steps and what else of it reaches the table. */
const houseRects = (b: Building): Rect[] => withBuilding(b, () => houseRectsAs(b));
function houseRectsAs(b: Building): Rect[] {
  const m = KIT.ledge, [l, r] = ledgesOf(b, m);
  const steps = b.openings.filter((o) => o.step).map((o): Rect => {
    const [reach, wider] = stepOf(o), a = o.at - o.width / 2 - wider, c = o.at + o.width / 2 + wider, out = m + reach;
    return o.wall === 'front' ? [a, -out, c, 0] : o.wall === 'back' ? [b.width - c, b.depth, b.width - a, b.depth + out] : o.wall === 'left' ? [-out, b.depth - c, 0, b.depth - a] : [b.width, a, b.width + out, c];
  });
  return [[-l, -m, b.width + r, b.depth + m], ...steps, ...(extraFeet(b as unknown as { extras?: Extra[] }, stairPlace(b)) as Rect[])];
}
/** What the row takes of the table: every base with what stands out before it, and the pavement. */
export function terraceFootprint(t: Terrace): Rect {
  const places = housePlaces(t), boxes = t.houses.flatMap((h, i): Rect[] => [...houseRects(h.building).map(([x0, y0, x1, y1]): Rect => [x0 + places[i], y0, x1 + places[i], y1]), ...(t.pavement ? [((p) => [p.x0 + places[i], p.y0, p.x1 + places[i], p.y1] as Rect)(pavingOf(t, i)!)] : [])]);
  return [Math.min(...boxes.map((q) => q[0])), Math.min(...boxes.map((q) => q[1])), Math.max(...boxes.map((q) => q[2])), Math.max(...boxes.map((q) => q[3]))];
}
/** What the row is, in a line. */
export const terraceWords = (t: Terrace, fmt: Format) => { const [x0, y0, x1, y1] = terraceFootprint(t); return (t.style === OWN_STYLE ? 'Variations of ' + t.source!.name : styleOf(t.style).label) + ', ' + t.houses.length + ' houses: ' + fmt(r1(x1 - x0)) + ' mm long and ' + fmt(r1(y1 - y0)) + ' mm deep on the table'; };
export function terraceNotes(name: string, t: Terrace, parts: KitPartInfo[], _sizes: unknown, fmt: Format): string {
  const places = housePlaces(t);
  return [
    name, '', terraceWords(t, fmt) + '.', '',
    'The houses, from left to right',
    ...t.houses.map((h, i) => '- ' + (i + 1) + '. ' + h.name + ': ' + fmt(h.building.width) + ' × ' + fmt(h.building.depth) + ' mm, ' + (h.building.upper.length + 1) + (h.building.upper.length ? ' storeys' : ' storey') + ', from ' + fmt(r1(places[i])) + ' mm along the row.'),
    '', 'Putting the row together',
    '- Each house is a building of its own: print it and glue it together before you set it in the row.',
    '- The sides where two houses meet have no edge at the base and no roof past the wall. Set them side by side, flat against each other; the row then stands straight along its front.',
    ...(t.fall === 'level' ? [] : ['- The street goes down to the ' + t.fall + ': every house has a base ' + fmt(t.drop) + ' mm higher than the one below it. The row still stands on a flat table.']),
    ...(t.pavement ? ['- The pavement in front comes in one piece for each house, or in more where it is longer than your plate. Glue it against the edge of the base, its marked side up.'] : []),
    '', parts.length + ' parts in all.',
  ].join('\n');
}
