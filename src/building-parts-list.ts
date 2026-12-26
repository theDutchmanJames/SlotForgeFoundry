// The parts of a kit in groups, as the Buildings page lists them: identical
// parts share a line ("Corner brace × 4"), every line knows its group.
export interface ListedPart {
  id: string;
  name: string;
  role?: string;
}
export interface PartLine {
  /** The parts of the line, all the same but for where they go. */
  ids: string[];
  name: string;
}
export interface PartGroup {
  title: string;
  lines: PartLine[];
}

// The first that fits names the group; the order here is the order of the list.
const RULES: [title: string, test: (p: ListedPart) => boolean][] = [
  ['Joining pieces', (p) => p.role === 'brace' || /(^|-)brace\d?-/.test(p.id)],
  ['Props', (p) => /^prop-/.test(p.id)],
  ['Stand and frame', (p) => /^steel\d*-/.test(p.id)],
  ['Add-ons', (p) => /^(extra-|sign(-|$)|board-|number|awning|counter-|flap)/.test(p.id) || /^(unit|light)-\d/.test(p.id)],
  ['Railings', (p) => (/rail/.test(p.id) && !/^rails-/.test(p.id)) || /railing/i.test(p.name)],
  ['Floors', (p) => p.role === 'floor' || /floor frame/i.test(p.name)],
  ['Doors and windows', (p) => /(^|-)(sash|glazing)\d?(-|$)|^(door|reardoor|rearwindow|rearupper|endwindow)|^frame\d?-\d+$|-frame-\d+$/.test(p.id) || /door|window/i.test(p.name.split(',')[0]) && p.role !== 'wall' && p.role !== 'buildingBase'],
  ['Seats', (p) => /^(seats?|bench)-/.test(p.id)],
  ['Roof', (p) => p.role === 'roof' || /^(roof|gutter|downpipe|chimney|dormer|fascia|canopy|cornice)/.test(p.id)],
  ['Stairs and ladders', (p) => /^(access|ladder|stair|step|landing)/.test(p.id) || /stair|ladder/i.test(p.name)],
  ['Stand and frame', (p) => /^(leg|legs|column|tower-|tower$|stand|foot|frame|mast|post|portal|strut)(-|$)|^(tower|stand)/.test(p.id) && !/^tower\d/.test(p.id)],
  ['Walls', (p) => p.role === 'wall' || p.role === 'divider' || p.role === 'partition'],
  ['Base', (p) => p.role === 'buildingBase'],
];
const ORDER = ['Walls', 'Doors and windows', 'Roof', 'Floors', 'Stairs and ladders', 'Railings', 'Seats', 'Add-ons', 'Props', 'Stand and frame', 'Base', 'Other parts', 'Joining pieces'];
/** The group a part is listed in. */
export const groupOf = (p: ListedPart) => RULES.find(([, test]) => test(p))?.[0] ?? 'Other parts';

// The name without what only tells two of the same apart: its number, or its corner.
function shared(p: ListedPart, group: string) {
  let name = p.name.replace(/(storey|row|room) (\d)/gi, '$1\u00a7$2').replace(/ \d+( of \d+)?(?=,| |$)/g, '');
  if (group === 'Joining pieces' || group === 'Stand and frame') name = name.replace(/, (front|back|left|right)( (left|right))?(?=,|$)/, '');
  return name.replaceAll('\u00a7', ' ').replace(/, piece$/, '').trim();
}
/** The parts of a row of houses: a group for each house, in the order of its own groups. */
export function rowGroups(parts: readonly ListedPart[], size: (id: string) => string): PartGroup[] {
  const houses = new Map<string, ListedPart[]>();
  for (const p of parts) {
    const pre = /^h\d+-/.exec(p.id)?.[0] ?? '';
    if (!houses.has(pre)) houses.set(pre, []);
    houses.get(pre)!.push({ ...p, id: p.id.slice(pre.length), name: p.name.replace(/^House \d+: ./, (c) => c.at(-1)!.toUpperCase()) });
  }
  return [...houses].map(([pre, own]) => ({
    title: 'House ' + pre.slice(1, -1),
    lines: partGroups(own, (id) => size(pre + id)).flatMap((g) => g.lines).map((l) => ({ ...l, ids: l.ids.map((id) => pre + id) })),
  }));
}
/** The parts in their groups. `size` gives a part's size in words: only the same size shares a line. `only`: all in this one group. */
export function partGroups(parts: readonly ListedPart[], size: (id: string) => string, only?: string): PartGroup[] {
  const groups = new Map<string, Map<string, { ids: string[]; first: string; name: string }>>();
  for (const p of parts) {
    const title = only ?? groupOf(p),
      name = shared(p, title);
    if (!groups.has(title)) groups.set(title, new Map());
    const lines = groups.get(title)!,
      key = name + '|' + size(p.id),
      line = lines.get(key);
    if (line) line.ids.push(p.id);
    else lines.set(key, { ids: [p.id], first: p.name, name });
  }
  return ORDER.filter((title) => groups.has(title)).map((title) => ({
    title,
    lines: [...groups.get(title)!.values()].map(({ ids, first, name }) => ({ ids, name: ids.length > 1 ? name : first.replace(/((?:storey|row|room) \d+) (\d+)/i, '$1, piece $2') })),
  }));
}
