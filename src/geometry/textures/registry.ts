// Every pattern there is, by where it goes. A pattern added to one of the
// four lists is offered, coloured, drawn and worn everywhere from here.
import { CLADDING } from './cladding.ts';
import { FLOORS } from './floors.ts';
import { MASONRY } from './masonry.ts';
import type { Pattern, PatternGroup, Place } from './pattern.ts';
import { ROOFS } from './roofs.ts';

export const PATTERNS: readonly Pattern[] = Object.freeze([...MASONRY, ...CLADDING, ...FLOORS, ...ROOFS]);
const byId = new Map(PATTERNS.map((p) => [p.id, p]));
export const patternsFor = (place: Place) => PATTERNS.filter((p) => p.on.includes(place));
/** The pattern of a texture on a wall, a floor, a roof or a loose wall; undefined for the textures drawn in building-texture.ts. */
export const patternOf = (place: Place, id: string) => {
  const p = byId.get(id);
  return p?.on.includes(place) ? p : undefined;
};
/** Its entries for a menu: [id, label]. */
export const patternMenu = (place: Place) => patternsFor(place).map((p): [string, string] => [p.id, p.label]);
/** What is laid in mortar: a gable of it is dressed like a brick one. */
export const isLaid = (id: string) => !!byId.get(id)?.mortar;
/** Its picture in a menu, as SVG lines in a box of 60 by 28. */
export const pictureOf = (id: string) => byId.get(id)?.picture;
/** Its heading in a menu: its own, or a guess from its list and its name. */
export function groupOf(id: string, place: Place): PatternGroup {
  const p = byId.get(id),
    name = p ? p.id + ' ' + p.label : '';
  if (p?.group) return p.group;
  if (place === 'floor') return /paving|cobble|sett|grass|gravel|earth|deck/i.test(name) ? 'Outdoors' : /plate|grat|concrete|bay|drain|crack/i.test(name) ? 'Workshop' : 'Indoors';
  if (/flint|rubble/i.test(name)) return 'Stone';
  if (/concrete|render|plaster|precast/i.test(name)) return 'Concrete and render';
  if (/brick/i.test(name)) return 'Brick';
  if (/wood|board|log|shingle|thatch/i.test(name)) return 'Wood';
  if (/slate|tile|mosaic|glass/i.test(name)) return 'Tiles';
  if (/sheet|steel|metal|rivet|rust|clad/i.test(name)) return 'Metal';
  return p?.bare ? 'Metal' : place === 'roof' ? 'Tiles' : 'Stone';
}
