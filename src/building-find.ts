// Finding a building: which of them match a group, a theme, a search, a space on
// the table and a number of parts, and in which order.
import { fitsSpace, type TableSize } from './building-resize.ts';
import { themesOf } from './building-themes.ts';

export interface FoundBuilding {
  /** A standard building's id, or a saved one's. */
  id: string;
  name: string;
  note: string;
  group: string;
  size: TableSize;
  parts: number;
  /** Whether its width and depth can be set. */
  resize: boolean;
  /** Whether it can stand between two neighbours, as a street of it. */
  street?: () => boolean;
  saved?: boolean;
}
export const SORTS = Object.freeze([
  ['group', 'Group'],
  ['name', 'Name'],
  ['small', 'Smallest first'],
  ['large', 'Largest first'],
  ['parts', 'Fewest parts'],
] as const);
export interface Wanted {
  /** 'all', 'mine' or a group's title. */
  group: string;
  /** 'all' or a theme's id; the saved buildings are in none. */
  theme: string;
  text: string;
  /** The space on the table, mm; a side left empty is as long as you like. */
  length: number | null;
  width: number | null;
  most: number | null;
  sort: (typeof SORTS)[number][0];
}
export const NOTHING_WANTED: Wanted = Object.freeze({ group: 'all', theme: 'all', text: '', length: null, width: null, most: null, sort: 'group' });
/** The categories of the page: the groups of the standard buildings, under a heading each. */
export const HEADINGS: readonly [string, readonly string[]][] = Object.freeze([
  ['At the track', ['Pit buildings', 'Towers and offices', 'In one strong colour', 'Marshal posts', 'Stands and spectators', 'Over the track', 'Stalls and signs', 'Circuit buildings', 'Paddock and endurance', 'Ovals, drag strips and club racing', 'Night race in the city', 'Old airfield', 'Walls', 'Rally']],
  ['Town and country', ['Town buildings', 'Village', 'Farm', 'Desert', 'Fences and gates', 'Mountain pass', 'Seaside', 'Fanzone', 'Car buildings', 'Steel and works', 'Industry', 'Harbour']],
  ['To start from', ['Start shapes', 'Props']],
]);
/** Down to this share of its own width and depth a building is offered in your size. */
const SMALLEST = 0.65;
/** Whether it goes in the space as it is, once made smaller, or not at all. */
export function fitOf(b: Pick<FoundBuilding, 'size' | 'resize'>, w: Pick<Wanted, 'length' | 'width'>): 'fits' | 'make' | 'no' {
  if (fitsSpace(b.size, w)) return 'fits';
  return b.resize && fitsSpace({ width: b.size.width * SMALLEST, depth: b.size.depth * SMALLEST }, w) ? 'make' : 'no';
}
export const inTheme = (b: Pick<FoundBuilding, 'id' | 'group' | 'saved'>, theme: string) => theme === 'all' || (!b.saved && themesOf(b.id, b.group).includes(theme));
export function findBuildings(list: readonly FoundBuilding[], w: Wanted): FoundBuilding[] {
  const words = w.text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = list.filter(
    (b) =>
      (w.group === 'all' ? !b.saved || words.length > 0 : w.group === 'mine' ? b.saved : !b.saved && b.group === w.group) &&
      inTheme(b, w.theme) &&
      words.every((word) => (b.name + ' ' + b.note + ' ' + b.group).toLowerCase().includes(word)) &&
      (w.most === null || b.parts <= w.most) &&
      fitOf(b, w) !== 'no',
  );
  const area = (b: FoundBuilding) => b.size.width * b.size.depth;
  const by = { group: null, name: (a: FoundBuilding, b: FoundBuilding) => a.name.localeCompare(b.name), small: (a: FoundBuilding, b: FoundBuilding) => area(a) - area(b), large: (a: FoundBuilding, b: FoundBuilding) => area(b) - area(a), parts: (a: FoundBuilding, b: FoundBuilding) => a.parts - b.parts }[w.sort];
  return by ? found.sort(by) : found;
}
