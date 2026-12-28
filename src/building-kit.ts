// The notes that come with a building kit: its parts, how they print and
// how they go together.
import { standExtraSteps } from './geometry/speedway-stand.ts';
import { fenceSteps } from './geometry/speedway-catch-fence.ts';
import type { ExtraType } from './geometry/extras.ts';
import { glazingSheets } from './building-glazing.ts';
import { asBuilt } from './geometry/half-built.ts';
import { fmt } from './ui.ts';
import { RALLY_KINDS } from './geometry/rally-kinds.ts';
import { propOf } from './geometry/props.ts';
import { baseFaceUp } from './geometry/building.ts';
import { fitClearances } from './geometry/fit-test.ts';
import { marshalLevels } from './geometry/marshal-post.ts';
import { BILLBOARD } from './geometry/billboard.ts';
import { insertOf } from './geometry/opening-state.ts';
import { tyreOpening } from './geometry/tyre-bridge.ts';
import type { Building, BuildingOpening } from './geometry/building.ts';
import type { ShellOpening } from './geometry/shell-details.ts';
import type { Connected } from './geometry/connected-building.ts';
import type { Footprint } from './geometry/footprint-building.ts';
import type { Grandstand } from './geometry/grandstand.ts';
import type { Gantry } from './geometry/gantry.ts';
import type { PitModule } from './geometry/pit-module.ts';
import type { MarshalPost } from './geometry/marshal-post.ts';
import type { FlagPost } from './geometry/flag-post.ts';
import type { Billboard } from './geometry/billboard.ts';
import type { Canopy } from './geometry/canopy.ts';
import { trimPartNotes } from './building-trim-notes.ts';
import { stepRoofSteps } from './geometry/trim-roof.ts';
import type { Stage } from './geometry/stage.ts';
import type { Switchback } from './geometry/switchback.ts';
import type { Bench } from './geometry/bench.ts';
import type { TyreBridge } from './geometry/tyre-bridge.ts';
import type { Picnic } from './geometry/picnic.ts';
import type { Platform } from './geometry/viewing-platform.ts';
import type { Walkway } from './geometry/walkway.ts';
import type { PitBays } from './geometry/pit-bays.ts';
import type { PitDetail } from './geometry/pit-details.ts';
import type { PropsKit } from './geometry/props-kit.ts';
import { pegWords } from './geometry/prop-pegs.ts';
import { withBuilding } from './geometry/thickness.ts';
import type { FitTest } from './geometry/fit-test.ts';
import type { RallyKind } from './geometry/rally-kinds.ts';
import type { KitPartInfo, PartSizes } from './geometry/container-crane.ts';

/** A garage or building, the kind the notes fall back to. */
type Garage = Building & { kind: 'garage' };
/**
 * A building of a kind with a kit, checked (validateBuilding). A rally kind's
 * building is not in it: its notes come from the kind (RALLY_KINDS), and the
 * check for one does not narrow the type, so a caller passes one as a KitBuilding.
 */
export type KitBuilding =
  | Garage
  | Connected
  | Footprint
  | Grandstand
  | Gantry
  | PitModule
  | MarshalPost
  | FlagPost
  | Billboard
  | Canopy
  | Stage
  | Switchback
  | Bench
  | TyreBridge
  | Picnic
  | Platform
  | Walkway
  | PitBays
  | (PropsKit & { kind: 'props' })
  | FitTest;
/** A file of a kit, as the notes list it. */
export type KitFile = Pick<KitPartInfo, 'id' | 'name'>;

/**
 * How the parts of a kit are printed and put together, for the kit's notes.
 * parts: the parts as exported (a part cut to fit the plate is in pieces);
 * sizes: each part's size as it lies on the plate, by its id.
 */
const andList = (items: string[]) => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1));
// What prints the right way up, if anything: the roof, the floors, their frames.
const rightWayUp = (items: string[]) => {
  if (!items.length) return '';
  const list = andList(items);
  // Without a roof (left out, or a vault printing on its end): a floor on its underside.
  const roof = items.some((i) => /roof/i.test(i));
  return list[0].toUpperCase() + list.slice(1) + (items.length > 1 || items[0].endsWith('s') ? ' print' : ' prints') + ' the right way up: ' + (roof ? 'a roof on its underside, its texture on top' : 'a floor on its underside') + (items.some((i) => /frames/.test(i)) ? ', a frame flat with its tabs up.' : '.');
};

// Window and door frames on a connected or shaped building.
const FRAMES_NOTE = 'Window and door frames print face up, their back flat on the plate. Paint them, then glue each round its opening on the outside of its wall, its inner edge flush with the opening; the texture keeps clear of where it sits.';
// The parts are as exported, with their ids: a frame is "frame-2", "s1-frame-2" or a piece of one.
// Lettering on a building's sign and walls, raised or cut, and how to paint it.
function letteringNote(b: Garage) {
  const lines = [...(b.lettering ?? []), ...(b.upper ?? []).flatMap((u) => u.lettering ?? [])];
  if (!lines.length && !(b.signText && b.sign !== 'none')) return [];
  const out: string[] = [];
  if (b.signText && b.sign !== 'none') out.push('“' + b.signText + '” ' + (b.signCut ? 'is cut 0.6 mm into' : 'stands 0.6 mm proud on') + ' the face of the ' + (b.sign === 'billboard' ? 'billboard' : 'sign') + '.');
  if (lines.some((l) => !l.cut)) out.push('Raised lettering on the walls: ' + lines.filter((l) => !l.cut).map((l) => '“' + l.text + '”').join(', ') + '.');
  if (lines.some((l) => l.cut)) out.push('Cut lettering on the walls: ' + lines.filter((l) => l.cut).map((l) => '“' + l.text + '”').join(', ') + '.');
  return ['Lettering: ' + out.join(' ') + ' Paint raised letters with a fine brush, or roll a little paint over them on a flat card; fill cut letters with paint and wipe the face clean while it is wet.'];
}
// The glazing template, when there are windows to glaze.
const glazingNote = (b: Garage | Connected | Footprint) => (glazingSheets(b).length ? ['Glazing: glazing.svg has the clear sheet for each window, full size. Print it at 100 %, cut the sheets from clear plastic 0.3 to 0.5 mm thick, and glue each behind its window on the inside of its wall before the walls go together.'] : []);
// Sills, lintels, shutters and door leaves: part of their walls, on any kind of building.
const SASH_NOTE = 'Fit the windows before the walls go up: lay a wall on the table with its outside up and drop each window into its hole, its flat back down on the table like the wall, with a little glue round its edge. It ends up set back in the wall. Glue clear sheet behind it.';
const hasSashes = (parts: readonly { id: string }[]) => parts.some((p) => /(^|-)sash-\d/.test(p.id));
// The finer details of a shaped or connected building: all of them part of its walls and roof.
const shellDetailNote = (b: Connected | Footprint) => {
  const f = b as Partial<Footprint>, on = [b.quoins && 'corner stones', f.bands && f.upper?.length && 'the bands between the storeys', f.cornice && f.cornice !== 'none' && 'the cornice', b.ridgeTiles && 'ridge tiles'].filter(Boolean) as string[];
  return on.length ? [(on.length > 1 ? on.slice(0, -1).join(', ') + ' and ' + on.at(-1) : on[0]).replace(/^./, (c) => c.toUpperCase()) + ' are part of the parts they stand on and print with them. Paint them before you glue the building together.'] : [];
};
const trimsNote = (b: Garage | Connected | Footprint) => [...sillsNote(b), ...trimPartNotes(b)];
const sillsNote = (b: Garage | Connected | Footprint) => {
  const all = b.kind === 'sections' ? b.sections.flatMap((s) => s.openings) : [b, ...(b.upper ?? [])].flatMap<BuildingOpening | ShellOpening>((s) => s.openings ?? []);
  const boxes = all.some((o) => o.boxed) ? ', window boxes' : '';
  return all.some((o) => o.ledge || o.lintel || o.shutters || o.boxed || (o.leaf && o.leaf !== 'open'))
    ? ['Sills, lintels, shutters' + boxes + ' and doors are part of their walls: they print with them, standing up from the outside face, a door in the back of its doorway. Paint them before the walls go together.']
    : [];
};
// What is painted on the walls or grows up them: when to paint it, without a second colour in the printer.
const wallPaintNote = (b: Garage) => {
  const all = [b, ...(b.upper ?? [])], on = [
    all.some((s) => s.brickBands?.length) && 'the brick bands', all.some((s) => s.adverts?.length) && 'the painted adverts', b.climbers?.length && 'the climbing plants',
  ].filter(Boolean) as string[];
  if (!on.length) return [];
  const list = on.length > 1 ? on.slice(0, -1).join(', ') + ' and ' + on.at(-1) : on[0];
  return [list.replace(/^./, (c) => c.toUpperCase()) + ' are part of their walls. Print them in colours of their own, or paint them before the walls go together: a dry brush over what stands out leaves the wall behind it as it is.'];
};
/**
 * A name made safe as a file name on every system: no \ / : * ? " < > |
 * (a part of a walkway's tower is "Left tower: base plate"), and no dots or
 * spaces at its end, which Windows drops.
 */
export const fileSafe = (name: unknown, fallback = 'Building') => String(name ?? '').replace(/[\\/:*?"<>|]+/g, '-').replace(/[. ]+$/, '') || fallback;
/** The file of the i-th part (from 0) in a kit's zip: "01 Front wall.stl". */
export const kitStlName = (i: number, name: unknown) => String(i + 1).padStart(2, '0') + ' ' + fileSafe(name, 'Part') + '.stl';
const rubbleNote = (parts: KitFile[]) => (parts.some((p) => /^rubble-/.test(p.id)) ? ['Rubble prints as it stands; glue each heap at the foot of the wall, under the hole it fell from.'] : []);
const hasFrames = (parts: KitFile[]) => parts.some((p) => /(^|-)frame-\d/.test(p.id));
export function kitNotes(name: string, b: KitBuilding, parts: KitFile[], sizes: PartSizes) {
  const notes = kitNotesOf(name, b, parts, sizes);
  // The scale it is made for, beside its name, when it is not 1:32.
  const scale = (b as { scale?: number }).scale;
  return scale ? notes.replace(/^[^\n]*/, (title) => title + ' · made for 1:' + scale) : notes;
}
function kitNotesOf(name: string, b: KitBuilding, parts: KitFile[], sizes: PartSizes) {
  if (b.kind === 'sections') return [
    name + ' · SlotForge Foundry connected building kit',
    ...b.sections.map(s => s.name+' ('+s.id+'): '+s.width+' × '+s.depth+' mm, eaves '+s.height+' mm, '+s.roofType+' roof'+(s.roofType === 'flat' ? '' : ', pitch '+s.pitch+' degrees')+'. '+(s.parent ? 'Attached to '+s.parent+' '+s.side+', offset '+s.offset+' mm.' : 'Main section.')),
    'All sections share one base and floor level. Connections are open; no duplicate internal walls. Upper walls close steps between roofs.',
    'Parts are supplied in print orientation. Assemble numbered tiles flat using straight glue seams, then dry-fit wall feet into the base grooves and glue. Groove clearance: '+b.play+' mm per side.',
    'Roof panels print flat on their undersides. Join panels at their mitred ridges/hips at the specified pitch, then glue along the shaped wall tops. Eaves are trimmed at attached sections; roof junctions are stepped joins, not continuous valleys. There is no locating frame or flashing.',
    ...(hasFrames(parts) ? [FRAMES_NOTE] : []),
    ...(hasSashes(parts) ? [SASH_NOTE] : []),
    ...shellDetailNote(b),
    ...trimsNote(b),
    ...glazingNote(b),
    ...rubbleNote(parts),
    'Sections and wall directions are included in part names. Keep matching pieces together. Dry-fit each section and its roof before gluing; perform a printer fit trial before a complete kit.',
    '', 'Parts:', ...parts.map(p => '- '+p.name+(sizes[p.id] ? ': '+sizes[p.id].join(' × ')+' mm' : '')),
  ].join('\n');
  if (b.kind === 'footprint') return [
    name + ' · SlotForge Foundry shaped building kit',
    `${{ L: 'L-shaped', U: 'U-shaped', T: 'T-shaped', custom: 'Drawn', octagon: 'Octagonal', round: 'Round' }[b.shape] ?? 'Rectangular'} footprint${b.shape === 'round' ? ' of ' + b.sides + ' sides' : ''}, ${fmt(b.width)} × ${fmt(b.depth)} mm; walls ${b.height} mm tall, ${b.wall} mm thick.` +
      (b.upper?.length ? ' ' + (b.upper.length + 1) + ' storeys: ' + b.upper.map((u, i) => 'storey ' + (i + 2) + ' ' + fmt(u.height) + ' mm').join(', ') + ', each on a floor.' : '') +
      (b.roofShape === 'hip' ? ' A hip roof at ' + b.pitch + '°, a panel over each wall.' : '') +
      (b.roofShape === 'sawtooth' ? ' A sawtooth roof of ' + b.teeth + (b.teeth === 1 ? ' tooth' : ' teeth') + ' at ' + b.pitch + '°, each rising towards the back' + (b.teeth > 1 ? ', a north light between each tooth and the next' : '') + '.' : '') +
      (b.courtyards?.length ? ' Round ' + (b.courtyards.length === 1 ? 'a courtyard' : b.courtyards.length + ' courtyards') + ', open to the sky, its walls named Courtyard 1, wall 1 and on; the base is its paving.' : ''),
    'Print the base' + (b.upper?.length ? ', the floors, their frames' : '') + ' and ' + (b.roofShape === 'hip' ? 'each roof panel flat on its underside' : b.roofShape === 'sawtooth' ? 'each roof tooth flat on its underside' + (b.teeth > 1 ? ', each north light flat, its glazed face up' : '') : 'the roof flat') + ', and the walls on their inside face with the outside face up. Parts are supplied in print orientation.',
    'Shaped panels larger than the selected plate are tiled with straight glue seams. Align matching numbered pieces on a flat surface and glue before assembly. These seams do not have interlocking keys.',
    'Assemble the base first. Dry-fit the walls in its groove in numbered perimeter order; mitres meet at both outside and recessed corners.' + (b.courtyards?.length ? ' Stand each courtyard’s walls in the groove round it the same way.' : '') + ' Glue the wall seams and feet.',
    ...(b.upper?.length ? ['Glue each floor frame under its floor, its outside a little inside the walls. Lay the floor on the walls below, its frame dropping inside them, and stand the next storey\'s walls in the groove on top, in the same order as the walls below.'] : []),
    ...(b.props?.length ? ['Glue each prop where it stands, on its floor before the storey above goes on, or on the table outside. ' + propLines(b.props.map((p) => p.type)).slice(1).map((l) => l.slice(2)).join(' ')] : []),
    b.roofShape === 'hip'
      ? 'Lay the roof panels on the tops of the walls, each over its own wall, numbered as the walls; they meet along the hips at the top. Glue them to the walls and to each other.'
      : b.roofShape === 'sawtooth'
      ? b.teeth > 1
        ? 'Glue clear sheet behind the panes of each north light. Lay the roof teeth on the walls in order from the front, tooth 1 first, each sloping up towards the back. Stand each north light upright between its tooth and the next, inside the walls: its foot on the low edge of the next tooth, its top under the high edge of its own, its panes facing the back. Glue the teeth along the tops of the walls, to each other and to the lights.'
        : 'Lay the roof tooth on the walls, sloping up towards the back, and glue it along their tops.'
      : 'Assemble the roof flat, then glue it along the wall tops, or leave it loose for access. This version has no locating frame under a shaped roof.',
    ...(b.crown ? ['Glue the crown on the middle of the roof' + (b.roofText ? ' and push the sign into the slot in it' : '') + '.'] : b.roofText ? ['Glue the sign upright on the middle of the roof.'] : []),
    ...(b.lantern ? ['Glue the lantern on the flat at the top of the dome. The dome and the lantern print as they stand.'] : []),
    ...(hasFrames(parts) ? [FRAMES_NOTE] : []),
    ...(hasSashes(parts) ? [SASH_NOTE] : []),
    ...shellDetailNote(b),
    ...trimsNote(b),
    ...glazingNote(b),
    ...rubbleNote(parts),
    'Check fit on your printer before printing the complete kit. The groove clearance is ' + b.play + ' mm per side.',
    '', 'Parts:', ...parts.map(p => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].join(' × ') + ' mm' : '')),
  ].join('\n');
  if (b.kind === 'grandstand') return standNotes(name, b, parts, sizes);
  if (b.kind === 'gantry') return gantryNotes(name, b, parts, sizes);
  if (b.kind === 'pitmodule') return pitNotes(name, b, parts, sizes);
  if (b.kind === 'marshalpost') return marshalNotes(name, b, parts, sizes);
  if (b.kind === 'flagpost') return flagNotes(name, b, parts, sizes);
  if (b.kind === 'billboard') return billboardNotes(name, b, parts, sizes);
  if (b.kind === 'switchback') return switchbackNotes(name, b, parts, sizes);
  if (b.kind === 'bench') return benchNotes(name, b, parts, sizes);
  if (Object.hasOwn(RALLY_KINDS, b.kind ?? '')) return (RALLY_KINDS[b.kind as string as keyof typeof RALLY_KINDS] as RallyKind).notes(name, b, parts as KitPartInfo[], sizes, fmt);
  if (b.kind === 'props') return propsNotes(name, b, parts, sizes);
  if (b.kind === 'fittest') return fitNotes(name, b, parts, sizes);
  if (b.kind === 'tyrebridge') return tyreNotes(name, b, parts, sizes);
  if (b.kind === 'picnic') return picnicNotes(name, b, parts, sizes);
  if (b.kind === 'platform') return platformNotes(name, b, parts, sizes);
  if (b.kind === 'walkway') return walkwayNotes(name, b, parts, sizes);
  if (b.kind === 'pitbays') return pitBaysNotes(name, b, parts, sizes);
  if (b.kind === 'canopy') return canopyNotes(name, b, parts, sizes);
  if (b.kind === 'stage') return stageNotes(name, b, parts, sizes);
  const cut = parts.some((p) => / \d+ of \d+$/.test(p.name));
  const list = parts
    .map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : ''))
    .join('\n');
  // Still going up: only what stands of it.
  b = asBuilt(b as never) as typeof b;
  const upper = b.upper ?? [];
  // Left out: the roof, open to the sky, or up to three walls, on every storey.
  const leaveOut = b.leaveOut ?? [];
  const roofless = leaveOut.includes('roof');
  const walls = ['front', 'back', 'left', 'right'].filter((w) => !leaveOut.includes(w));
  // A corner where a front or back wall meets a side wall.
  const cornered = walls.some((w) => w === 'front' || w === 'back') && walls.some((w) => w === 'left' || w === 'right');
  const wallsNamed = walls.length === 4 ? 'the four walls' : walls.length === 1 ? 'the ' + walls[0] + ' wall' : !walls.length ? 'no walls' : 'the ' + ['', '', 'two', 'three'][walls.length] + ' walls, the ' + andList(walls) + ',';
  const sloped = b.roof !== 'flat';
  const has = (type: ExtraType) => b.extras?.some((e) => e.type === type);
  const framed = [b, ...upper].some((s) => s.openings.some((o: BuildingOpening) => insertOf(o) === 'frame'));
  const braced = parts.some((p) => /^brace/.test(p.id));
  // The roof has a frame under it, held by tabs in pockets in its underside.
  const framed2 = parts.some((p) => /^roof.*-frame/.test(p.id));
  const divided = parts.some((p) => /^divide/.test(p.id));
  const doors = parts.filter((p) => /^door\d*$/.test(p.id)).length;
  const stand = ({
    legs: 'Stand the four legs on the table and lay the base on them, each pin up into its pocket under the base, with a drop of glue.',
    column: 'Stand the column on the table and lay the base on it, its pin up into the pocket under the middle of the base, with a drop of glue.',
    tower: 'Stand the four tower frames in the slots of the tower foot, the front and the back outside the ends, and glue the corners. Lay the base on top, the tabs of the frames up into the pockets under it.',
    frames: 'Stand the four frames in the slots of the foot frame, the front and the back outside the ends, and glue the corners. Lay the base on top, the tabs of the frames up into the pockets under it.',
  } as Record<string, string>)[b.standType];
  // What lifts off is not glued to what it stands on.
  const loose = !!b.lift?.roof && !roofless, looseFloors = !!b.lift?.floors, fits = b.lift ? ' If it sits too tight or too loose, change the play round its rim (' + fmt(b.lift.play) + ' mm) and print its frame again.' : '';
  // The roof goes on last of the shell; left out, the building is open to the sky.
  const roofStep = loose
    ? (b.roof === 'gable'
        ? 'Lay the two roof panels on the walls so they meet at the ridge, their frames inside the walls, and glue them to each other along the ridge only. Lift them off together when the glue has set and glue the ties under the ridge, against both.'
        : b.roof === 'hip'
        ? 'Lay the four roof panels on the walls so they meet along the hips, their frames inside the walls, and glue them to each other along the hips only.'
        : 'Set the roof on the walls, its frame inside them.') + ' Do not glue the roof to the walls: it lifts straight off.' + fits
    : sloped
      ? b.roof === 'gambrel' || b.roof === 'mansard'
        ? 'Lay the steep lower panels on the walls, their feet on the tops of the walls, and glue them to the walls' + (b.roof === 'mansard' ? ' and to each other along the hips' : '') + '. Then lay the upper panels on their mitred tops so they meet ' + (b.roof === 'mansard' ? 'along the hips and at the top' : 'at the ridge, their ends on the gables of the end walls') + ', and glue them.'
        : b.roof === 'sawtooth'
        ? 'Glue each north light upright on the end walls where they step down, its panes facing the way the roof rises, its foot under the eaves. Lay roof panel 1 on the low wall and the end walls, its high edge on north light 1; then each next panel, its low edge against the foot of the north light before it. Glue them along the tops of the walls and the lights.'
        : b.roof === 'vault'
        ? 'Lay the vault on the walls, its flat edges on the tops of the side walls, the end walls rising inside the arch' + (parts.some((p) => /^roof-\d/.test(p.id)) ? '; its pieces end to end, in order' : '') + '. Glue it along the tops of the walls' + (parts.some((p) => /^roof-\d/.test(p.id)) ? ' and its pieces to each other' : '') + '.'
        : b.roof === 'hip'
        ? 'Lay the four roof panels on the walls so they meet along the hips' + (framed2 ? ', their frames inside the walls' : '') + ', and glue them along the tops of the walls and to each other.'
        : b.roof === 'gable'
        ? 'Lay the two roof panels on the walls so they meet at the ridge' + (framed2 ? ', their frames inside the walls' : '') + ', and glue them along the tops of the walls and to each other.'
        : 'Lay the roof panel on the walls, its high edge on the tallest wall' + (framed2 ? ', its frame inside the walls' : '') + '. Glue it along the tops of the walls.'
      : framed2
        ? 'Drop the roof on: its frame fits inside the walls and keeps them square. Glue it, or leave it loose to look inside.'
        : 'Lay the roof on the walls and glue it along their tops, or leave it loose to look inside.';
  const steps = [
    ...(cut
      ? ['Join the pieces of each cut part first (they are numbered, 1 of 2 and so on): lay them flat, push each tab into its socket or each brick into its step, glue, and let them set flat.' + (b.flatFinish && parts.some((p) => /^(roof|floor\d+)-\d+$/.test(p.id)) ? ' The tabs of a finished flat roof stay under its top: lay its first piece down and lower the next onto the tabs from above.' : '')]
      : []),
    ...(b.lane
      ? ['Stand the base over the end of its pit bay: the track runs in through the open front, its end stop inside, with the base beside it as high as the road.']
      : []),
    ...(stand ? [stand] : []),
    ...(b.access === 'ladder' ? ['Stand the ladder with its foot on the table and its top against ' + ({ base: 'the edge of the base', roof: 'the edge of the roof', 2: 'the floor of storey 2', 3: 'the floor of storey 3', 4: 'the floor of storey 4' } as Record<string, string>)[b.accessTo] + ', on the ' + b.accessWall + ' wall, and glue it there.'] : []),
    ...(({
      caged: ['Stand the caged ladder upright on the table, its rails against the edge of the base or the roof, on the ' + b.accessWall + ' wall, and glue it there.'],
      ship: ['Glue a handrail to each side of the ship’s ladder, its lower band along the side of the treads. Stand it on the table, its top against the ' + b.accessWall + ' side of the building, and glue it there.'],
      zigzag: ['Stand the two landings of the zigzag stair on their posts, the top one against the ' + b.accessWall + ' wall. Glue the lower flight to the side of the middle landing, the upper flight between the two, and push the railings into their pockets.'],
      spiral: ['Stand the spiral stair on the table, its landing against the ' + b.accessWall + ' wall, and glue it there.'],
    } as Record<string, string[]>)[b.access] ?? []),
    ...(b.access === 'stairs' ? ['Stand the staircase on the table against the ' + b.accessWall + ' wall, its landing level with ' + ({ base: 'the top of the base', roof: 'the roof', 2: 'the floor of storey 2', 3: 'the floor of storey 3', 4: 'the floor of storey 4' } as Record<string, string>)[b.accessTo] + ', ' + (b.openStairs ? 'its open side' : 'its own wall') + ' on the outside, and glue it.'] : []),
    ...(parts.some((p) => /^sash/.test(p.id))
      ? [SASH_NOTE]
      : []),
    !walls.length ? 'The walls are left out: the steel frames carry the building.' : 'Stand ' + wallsNamed + ' ' + (upper.length ? 'of the ground floor ' : '') + 'in the groove of the base.' + (b.door === 'none' || !walls.includes('front') ? '' : ' The front wall has the garage door opening' + (b.rooms?.along === 'width' ? 's.' : '.')),
    ...(!walls.length ? [] : [(cornered ? 'The mitred corners meet without a seam on the outside. Glue them, and glue the walls into the groove.' : walls.length > 1 ? 'Glue the walls into the groove.' : 'Glue the wall into the groove.') + ' The grooves leave ' + b.play + ' mm on each side of a wall: if your walls are too tight or too loose in them, change the joint clearance and print the base again.']),
    ...(divided
      ? ['Stand each dividing wall in its groove in the base, between the walls, and glue its ends to them. Its notched top corners let the lip of the roof or the floor above pass over it.']
      : []),
    ...(braced
      ? ['Glue a corner brace into each inside corner, standing on the floor with a leg against each wall: it holds the corner square while the glue sets.']
      : []),
    ...(b.door === 'roller'
      ? [doors > 1 ? 'Glue each roller door behind its opening, its ribs facing out, standing on the floor of its room.' : 'Glue the roller door behind its opening, its ribs facing out, standing on the floor of the base.']
      : []),
    ...(b.door === 'panel'
      ? [doors > 1 ? 'Glue each up-and-over door behind its opening, standing on the floor of its room, its panelled face out through the opening.' : 'Glue the up-and-over door behind its opening, standing on the floor of the base, its panelled face out through the opening.']
      : []),
    ...upper.map(
      (_, i) =>
        'Push the floor frame of storey ' + (i + 2) + ' onto the underside of its floor, each tab up into its slot until it is flush, with a drop of glue. ' + (looseFloors ? 'Set the floor on the walls below, the frame inside them, without glue: it lifts straight off with its storey.' + (i ? '' : fits) : 'Lay the floor on the walls below, the frame inside them.') + ' Stand the walls of storey ' + (i + 2) + ' in the groove on top, and glue them as you did below.',
    ),
    ...(framed ? ['Glue each frame around its window or door on the outside of the wall; a window frame has the cross.'] : []),
    ...(parts.some((p) => /^counter/.test(p.id)) ? ['Glue each counter under its window, level, its fins flat against the wall below it.'] : []),
    ...(parts.some((p) => /^flap/.test(p.id)) ? ['Glue each flap over its window, propped open: the back edge of its two fins against the wall' + (framed ? ' or the frame' : '') + ' sets its angle.'] : []),
    ...(parts.some((p) => /^awning/.test(p.id)) ? ['Glue each awning over its window or door, the back edge of its two brackets flat against the wall' + (framed ? ' or the frame' : '') + ', which sets its slope. Its stripes are marked by fine lines: paint every other one, or print it in two colours.'] : []),
    ...wallPaintNote(b),
    ...stepRoofSteps(parts.some((p) => /^steproof/.test(p.id))),
    ...(has('recess') ? ['Glue the set-back entrance behind its open doorway from inside, its floor level with the base, before the roof goes on.'] : []),
    ...(has('passage') ? ['Passage: slide its walls and ceiling into the building from above, between the front and the back or the two sides, before anything goes on the walls. Glue them against the wall round each mouth.' + (parts.some((p) => /^base-/.test(p.id)) && (b.extras as { type: string; track?: string }[]).some((e) => e.type === 'passage' && e.track === 'yes') ? ' The base is in parts, one each side of the track: the walls over the passage hold them together. Glue it all on a flat table.' : '')] : []),
    ...(has('cars') ? ['Places for cars: ' + (parts.some((p) => /^extra-\d+-upright/.test(p.id)) ? 'glue the plates of the lowest level on the floor with an upright on each side of every plate, then push the tabs of the shelves into the slots of the uprights, from one end to the other, with a drop of glue.' : 'glue each plate on the floor, its number at the nose of the car, before what is above goes on.')] : []),
    ...(has('device') && parts.some((p) => /^extra-\d+-rim/.test(p.id)) ? ['Place for a device: glue the rim on the floor and set the device in it. Give what gets warm air slots, and do not cover it.'] : []),
    ...(has('cable') ? ['Bring the cables in through the cable exit before you close the building.'] : []),
    ...(parts.some((p) => /-(plate|foot)-/.test(p.id) && /on the table/.test(p.name)) ? ['The plates or feet stay on the table: lay them in the hollow of the base, set the building in its place over the track, and fix them there with double-sided tape or a drop of glue. Do not glue the building to them: it lifts off straight up to reach a car, and drops back over them.'] : []),
    ...(has('slope') ? ['Sloping ground: glue the four sides of the plinth together at their corners, the cross walls between them, and set the building on top, its base over the cross walls. Glue the steps under the doors against the plinth last.'] : []),
    ...(has('annex') ? ['Side building: glue its two ends to its long wall and its floor, then the three against the wall of the building, and lay its roof on them.'] : []),
    ...(has('porch') ? ['Porch: stand its posts on its floor, glue them against the wall, and lay its roof on them.'] : []),
    ...(has('balcony') ? ['Push the railings into the slab of a balcony, then glue the slab to the wall, its top level with the floor behind it.'] : []),
    ...(has('bay') ? ['Glue a bay window onto its foot and its roof on top, then the whole against the wall.'] : []),
    ...(has('steelstair') ? ['Steel stairs: glue the brackets and ties to the wall and stand the posts in front of it, lay the landings on both, then the flights between them. Push the end railings into the landings and glue the other railings on the outside, last.'] : []),
    ...(has('dock') ? ['Loading dock: stand the platform against the base, in front of the doors, and glue the strip with the bumpers along its edge. Glue the steps or the ramp to its end and the handrail to their outside, and push the railings into the platform.' + (parts.some((p) => /^extra-\d+-ledger/.test(p.id)) ? ' Glue the rail of the canopy to the wall, stand the posts or glue the brackets, and lay the canopy on them.' : '')] : []),
    ...(has('pipes') ? ['Pipes and ducts: glue the brackets to the wall, spread along the run, then lay the pipes against them, flat side to the wall, and glue the bends and lengths end to end. Glue the handwheels on the valves, and a wall flange behind each end that goes into the wall.'] : []),
    ...(has('gallery') ? ['Glass gallery: glue the ends and the glazed front on its floor, and its roof on them. Glue the brackets to the wall, or stand the posts in front of it, and set the gallery on them, its back against the wall.' + ((b.extras as { type: string; panes?: string }[]).some((e) => e.type === 'gallery' && e.panes === 'open') ? ' Glue clear sheet behind its open panes before the roof goes on.' : '')] : []),
    ...(has('positions') ? ['Position board: glue it flat against the wall and its lamps along its top.' + ((b.extras as { type: string; plates?: string }[]).some((e) => e.type === 'positions' && e.plates === 'loose') ? ' Lay the plates of the rows in it with a little putty, so that you can change them.' : '')] : []),
    ...(has('fabricawning') ? ['Fabric awning: glue its rail or its brackets to the wall, stand the posts in front of it, lay the cloth on them and glue its edge along the front; the sides stand between the wall and the posts.'] : []),
    ...(has('tyrerack') ? ['Tyre rack: stand it on the table against the edge of the base, and glue it.'] : []),
    ...(has('coveredwalk') ? ['Covered walkway: glue its strip to the wall and stand the posts in front of it, lay the roof on both, then glue the board along its edge. A raised floor, or the island with the pumps, goes between the wall and the posts first.'] : []),
    ...(has('roofbeams') ? ['Roof beams: glue their strip flat to the wall, the beams out.'] : []),
    ...(has('glassfront') ? ['Glass front: glue its panels to the wall, side by side.' + ((b.extras as { type: string; panes?: string }[]).some((e) => e.type === 'glassfront' && e.panes === 'open') ? ' Glue clear sheet behind the open panes first.' : '')] : []),
    ...(has('buttress') ? ['Buttresses: stand them on the table against the wall, the notch over the edge of the base, and glue them.'] : []),
    ...(has('shores') ? ['Timber props: stand them on the table against the wall, their board in front of the base, and glue them to the wall.'] : []),
    ...(has('scaffold') ? ['Scaffolding: stand its back frame and its front frame up, the ends between them, and lay the decks on the ledgers, their front edge pushed through the slot under the toe board; glue them at the posts. Where it is cut in height, the upper frames stand on the deck at the cut. Slide the ladders in through the hatches, and glue the netting or sheets on the front last. It stands on the table by itself, in front of the finished building.'] : []),
    ...(has('factorychimney') ? ['Factory chimney: glue its foot against the wall, or where the picture shows it, the sections of its shaft on top, each over the ring of the one below, and its ladder to the blocks on it.'] : []),
    ...(has('cornertower') || has('clocktower') ? ['Towers: glue the lowest section, or the foot, in its place first, then the sections on each other, each over the ring of the one below, up to the eaves. Once the roof is on, glue the sections above it, the belfry and the roof of the tower on top, and the clock faces on their round seats, the 12 up.'] : []),
    ...(has('lantern') ? ['Roof lantern: once the roof is on, glue its kerb on the slope, then the glazed sides, and clear sheet behind the panes. Its own roof goes on last.'] : []),
    ...(has('glassroof') ? ['Glass roof: lay clear sheet over the opening in the roof and glue the frame of glazing bars on it, its edge on the kerb round the opening.'] : []),
    ...(has('front') ? ['Once the roof is on, glue the shop front over the top edge of the front wall, its ends level with the corners' + (parts.some((p) => /^extra-\d+-front-2$/.test(p.id)) ? ', its pieces end to end' : '') + '.'] : []),
    ...(has('blade') ? ['Glue the upright sign to the wall by its two arms.'] : []),
    ...(has('numberboard') ? ['Number board: glue its two battens to the wall and the board on them. Its plates hang on their hooks or slide into their slots from the right, without glue, so that you can change them.'] : []),
    ...(has('eaves') ? ['Carved eaves: once the roof is on, glue the boards along its edge, the finial at the point, and the timbers to the wall under it.'] : []),
    ...(has('longbalcony') ? ['Timber balcony: glue the timbers to the wall, the floor on them, then the ends, the railing between them and the flowers in front of it.'] : []),
    ...(has('bellgable') ? ['Bell gable: glue it flat against the wall, its foot down the wall and its bells above the roof.'] : []),
    ...(has('cabledock') ? ['Cable car platform: glue its brackets and its floor to the wall, the railings on the floor, then the arms and the frame over it. The cabin hangs from the frame in the notch of the floor: glue it there.'] : []),
    ...(has('linkbridge') ? ['Link bridge: glue its strip to the wall under the floor of that storey' + (parts.some((p) => /-strip-far$/.test(p.id)) ? ', and the other strip as high on the next building' : '') + '. Glue the sides to the edges of the floor, flat on a table, lay it on the strips' + (parts.some((p) => /-legs/.test(p.id)) ? ' and the legs' : '') + ', and put its roof on last if it has one.'] : []),
    ...(has('slipway') ? ['Slipway: push it against the base in front of the doors and glue it.'] : []),
    ...(has('lightroom') ? ['Lamp room: glue its floor in the middle of the flat roof, the railing in its groove, the lamp in the middle and the glass round it. Leave its roof loose if you want to put a light inside.'] : []),
    ...(has('noticeboard') ? ['Notice board: glue it flat against the wall.'] : []),
    ...(has('signs') || has('picturesign') ? ['Signs: glue each by its back, flat against the wall, on the front of the railing, or with its foot against the edge of the canopy or awning, as the picture shows it.'] : []),
    ...(has('speakers') ? ['Loudspeakers and floodlights: glue them to the wall by their backs' + (parts.some((p) => /^extra-\d+-post-\d+$/.test(p.id)) ? '; those on posts to the arm across the top, before you stand the posts in the slots of their feet on the table.' : '.')] : []),
    ...(has('framesign') ? ['Roof sign: glue a board to each side of its frame, flat on the table. Once the roof is on, stand the frame on it and glue a brace before and behind each upright.'] : []),
    ...(has('roofspeakers') ? ['Glue the loudspeakers and lights on the corners of the roof last.'] : []),
    ...(has('hoist') ? ['Loading door: glue it flat to the wall, and its hoist beam over it, in the middle.'] : []),
    ...(has('giant') ? ['Glue the giant shape on the roof, by its foot.'] : []),
    ...(has('roofsign') ? ['Glue the letter board flat on the slope of the roof.'] : []),
    ...(has('unit') ? ['Glue the roof units on the roof, as the picture shows them.'] : []),
    ...(b.sign === 'fascia' ? ['Glue the sign along the top of the front wall, under the eaves, for the name of the stall.'] : []),
    ...(b.sign === 'billboard' ? ['Glue the two fins upright against the back of the billboard, 3 mm in from each end, their long side on the roof behind it. Stand the billboard on the roof at its front edge, its foot following the roof, and glue it and its fins down.'] : []),
    ...(parts.some((p) => /^number/.test(p.id))
      ? [(b.upper?.[0]?.balcony ? 'Glue each bay number under the front edge of the balcony, over its door.' : 'Glue each bay number on the wall above its door.') + ' Paint the raised number, or print the plaque in two colours.']
      : []),
    ...(parts.some((p) => /^(railing|roofrail)/.test(p.id))
      ? ['Push the two tabs of each railing into their pockets along the edge of its floor or roof, the posts on the outside, with a drop of glue in each. The pieces of a long railing meet end to end.']
      : []),
    ...(parts.some((p) => /^step-/.test(p.id))
      ? ['Glue each step against the side of the base, in front of its door, its foot on the table.']
      : []),
    ...(b.rooflights?.length ? ['Glue clear sheet under each rooflight, 3 mm bigger than its hole all round, before the roof goes on.'] : []),
    ...(framed2 ? ['Push the roof frame' + (sloped && ['gable', 'hip'].includes(b.roof) ? 's' : '') + ' onto the underside of the roof, each tab into its pocket, with a drop of glue.'] : []),
    ...(roofless ? [] : [roofStep]),
    ...([b, ...(b.upper ?? [])].some((st) => (st.openings ?? []).some((o) => o.swing)) ? ['Hang each door that swings before the storey above goes on: tip its top pin up into the slot over its doorway, then lower its bottom pin into the hole in the floor. Do not glue it.'] : []),
    ...(b.partitions?.length ? ['Glue each partition upright on its floor where it stands, its ends against the walls, before the storey above goes on.'] : []),
    ...(b.steel?.inside ? ['Stand each steel frame on the floor inside, its feet between the walls, evenly along the building as the picture shows, and glue it, before the roof or the floor above goes on.' + (parts.some((p) => /^steel\d*-cross/.test(p.id)) ? ' Glue each steel cross between the first two columns on its side.' : '') + (parts.some((p) => /^steel\d*-eaves/.test(p.id)) ? ' Lay the eaves beams in the notches on top of the columns and glue them: they tie the frames together.' : '')] : []),
    ...(b.steel?.outside?.length ? ['Glue each steel column upright against its wall, its foot on the edge of the base.'] : []),
    ...(b.stairs?.length ? ['Glue each flight of stairs on its floor, its top step under the stairwell in the floor above, before that floor goes on.'] : []),
    ...(b.props?.length ? ['Glue each prop where it stands, on its floor before the storey above goes on, or on the table outside. ' + propLines(b.props.map((p) => p.type)).slice(1).map((l) => l.slice(2)).join(' ')] : []),
    ...(b.dormers?.length ? ['Stand each dormer over its opening in the roof, facing down the roof, its cheeks and roof ending on the roof, and glue it. Glue clear sheet behind its window first.' + (b.dormers.some((d) => d.sash) ? ' Push its window into the front from behind before that, flush with the inside.' : '')] : []),
    ...(b.chimney ? ['Stand the chimney on the roof, its cap up, its foot fitting the roof under it, ' + fmt(b.chimney.x) + ' mm from the left wall and ' + fmt(b.chimney.y) + ' mm from the front wall to its middle, and glue it.' + (b.chimney.pots ? ' Glue the plate with the pots on top of it, over the flue.' : '')] : []),
    ...(b.gutters ? ['Glue each gutter along its eave, open side up, against the edge of the roof, its top just under the top of the roof.' + (loose ? ' Keep the glue off the walls: the gutters come off with the roof.' : '')] : []),
    ...(b.downpipes && b.downpipes !== 'none' ? ['Push the top of each downpipe up into the hole in its gutter, its foot on the base, and glue it to the wall' + (looseFloors ? ' of the ground floor only' : '') + (loose ? ', not to the gutter' : '') + '.'] : []),
  ];
  const awnings = [b, ...upper].flatMap((s) => s.openings).filter((o) => o.awning);
  const storeys = upper.length
    ? ' ' + (upper.length + 1) + ' storeys: ' + upper.map((u, i) => 'storey ' + (i + 2) + ' ' + fmt(u.width) + ' × ' + fmt(u.depth) + ' mm, ' + fmt(u.height) + ' mm high').join('; ') + '.'
    : '';
  return [
    name + ' · SlotForge Foundry building kit',
    '',
    'Outside ' + fmt(b.width) + ' × ' + fmt(b.depth) + ' mm, walls ' + fmt(b.height) + ' mm high to the eaves on a base ' + fmt(b.baseHeight) + ' mm high.' + storeys +
      (b.rooms ? ' ' + b.rooms.sizes.length + ' rooms ' + (b.rooms.along === 'width' ? 'side by side' : 'front to back') + ': ' + b.rooms.sizes.map((v) => fmt(v)).join(' + ') + ' mm, outside to outside.' : '') +
      (b.unfinished ? ' It is still being built.' : '') +
      (roofless ? (b.unfinished?.roof === 'none' ? ' It has no roof yet.' : ' It has no roof: it is open to the sky.') : '') +
      (walls.length < 4 ? ' It has ' + (!walls.length ? 'no walls' : walls.length === 1 ? 'one wall, the ' + walls[0] : ['', '', 'two', 'three'][walls.length] + ' walls, the ' + andList(walls)) + (upper.length ? ', on every storey' : '') + '; the ' + andList(leaveOut.filter((w) => w !== 'roof')) + (walls.length < 3 ? ' walls are' : ' wall is') + ' left out.' : ''),
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints flat as it is in its file, without supports.',
    '- The walls and frames lie with their outside face up. The mitred ends of the walls are 45° overhangs.',
    ...(parts.some((p) => /^(counter|flap)/.test(p.id)) ? ['- A counter or a flap lies on its top, its two fins standing up from it.'] : []),
    ...(b.extras?.length ? ['- A shop front, the walls of a side building, an upright sign and the railings of a balcony lie flat; a balcony and the foot of a bay window print upside down, a flight of steel stairs on the back of its steps, the bay window and its roof as they stand; roof units and the foot and shaft of a factory chimney stand as they do on the building, its ladder on its back.'] : []),
    ...((b.extras as { type: string }[] | undefined)?.some((e) => e.type === 'passage') ? ['- The walls and ceiling of a passage stand on one end, so they need no support.'] : []),
    ...((b as { backdrop?: { side: string; holes: boolean } | null }).backdrop ? ['- Its ' + ((b as { backdrop: { side: string } }).backdrop.side === 'back' ? 'back' : (b as { backdrop: { side: string } }).backdrop.side + ' side') + ' stands flat against the wall or the board behind it.' + ((b as { backdrop: { holes: boolean } }).backdrop.holes ? ' Drive two screws into the board where the holes are, their heads standing out a little more than the wall is thick, and let the building slide down on them.' : '')] : []),
    ...((b.extras as { type: string }[] | undefined)?.some((e) => e.type === 'slope') ? ['- The sides of a plinth and its cross walls lie flat, the stones up. A flight of steps lies on its side.'] : []),
    ...((b.extras as { type: string }[] | undefined)?.some((e) => ['cornertower', 'clocktower', 'lantern', 'glassroof'].includes(e.type)) ? ['- The sections of a tower, its belfry and its roof stand as they do on the building; its foot up the wall or over a slope and the kerb of a roof lantern print upside down. Clock faces, a weather vane and glazing bars lie flat, the sides of a roof lantern stand.'] : []),
    ...(parts.some((p) => /^rubble-/.test(p.id)) ? ['- Rubble prints as it stands; glue each heap at the foot of the wall, under the hole it fell from.'] : []),
    ...(b.steel ? ['- Steel frames lie on their side, the hollow between two flanges a short bridge; a column for the outside lies on its outer flange.'] : []),
    ...(awnings.some((o) => o.awningShape !== 'round') ? ['- An awning lies on its smooth top, its brackets and its scalloped edge standing up from it.'] : []),
    ...(awnings.some((o) => o.awningShape === 'round') ? ['- A rounded awning lies on its back, the side that is glued to the wall, its round face up.'] : []),
    ((baseFaceUp(b) ? '- The base is solid and prints as it stands, its floor up; a light infill is plenty. ' : '- The base prints upside down. ') + rightWayUp([...(b.roof === 'vault' || roofless ? [] : [sloped ? 'The roof panels' : 'The roof']), ...(upper.length ? ['the floors'] : []), ...(framed2 || upper.length ? ['their frames'] : [])])).trimEnd() +
      (parts.some((p) => /^brace/.test(p.id)) ? ' A corner brace lies on one leg.' : '') +
      (parts.some((p) => /^(railing|roofrail)/.test(p.id)) ? ' A railing lies flat, its tabs in its own plane.' : ''),
    ...(b.roof === 'vault' && !roofless ? ['- The barrel vault prints standing on its end, every face upright' + (b.roofTexture === 'metal' ? ', its corrugations V-grooves with steep sides' : '') + '.'] : []),
    ...(b.roof === 'sawtooth' && !roofless ? ['- Each north light lies flat, its glazed face up. Add clear sheet behind its panes.'] : []),
    ...(b.props?.length ? [propLines(b.props.map((p) => p.type))[0]] : []),
    ...(b.dormers?.length ? ['- Each dormer prints standing on its front, its window on the plate, open at the back and underneath.'] : []),
    ...(b.chimney ? ['- The chimney prints upside down, standing on its cap; its flue is a pointed pocket.'] : []),
    ...(b.gutters ? ['- The gutters print as they hang, open side up' + (b.downpipes && b.downpipes !== 'none' ? '; each downpipe on its side, its swan neck flat on the plate' : '') + '.'] : []),
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
    '',
    ...(b.container && b.container !== 'none' ? ['Container details: the corner posts, rails, cargo-door hardware and roof ribs are integrated into their panels. Cargo doors and corner-casting recesses are decorative, not working hinges or stacking connectors. Keep the roof loose for interior access. Add clear sheet behind the windows and your own graphics to the sign.'] : []),
    ...trimsNote(b),
    ...glazingNote(b),
    ...letteringNote(b),
    'Paint the parts before you glue them, or print them in different colours.',
  ].join('\n');
}

// The notes of a grandstand: its sections stood on end, joined, and its canopy.
function standNotes(name: string, g: Grandstand, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const sections = parts.filter((p) => /^stand/.test(p.id)).length,
    upperSections = parts.filter((p) => /^upper-stand/.test(p.id)).length;
  const canopy = parts.some((p) => /^canopy/.test(p.id));
  const framed = g.build === 'frames';
  const benches = parts.some((p) => /^bench-/.test(p.id)) && g.benchStyle !== 'blocks'
    ? ['Put each wooden bench together: stand its two ends up, lay the seat on them, its cleats down just inside the ends' + (parts.some((p) => /^bench-.*-back$/.test(p.id)) ? ', and stand the back on the seat against the back legs' : '') + '. Glue each on its row, at the back, clear of the step up behind it, as the parts list numbers them by row.']
    : [];
  const steps = framed
    ? [
        ...(parts.filter((p) => /^base-/.test(p.id)).length > 1 ? ['Glue the pieces of the base board end to end on a flat table, and the pieces of each deck and frame the same way.'] : []),
        'Stand the frames of each row on the base board: one along its front and one along its back, one across each end between them; the first row at the front, each next row behind it.',
        'Lay each deck on its frames, its planks along the row.',
        ...(parts.some((p) => /^steps-/.test(p.id)) ? ['Glue the steps on each deck at an aisle, against the front of the deck above.'] : []),
        ...benches,
        'Stand it beside the track, its first row towards it.',
      ]
    : [
    ...(sections > 1
      ? ['Join the sections end to end in their order, 1 of ' + sections + ' first: push the two tabs at the end of each into the slots of the next, with a drop of glue, and let them set on a flat table.']
      : []),
    ...(upperSections
      ? [
          'Stand the lower tier on the table, its parapet towards the track.',
          ...(upperSections > 1 ? ['Join the sections of the upper tier the same way.'] : []),
          'Stand the upper tier’s frames behind the lower tier, the front frames against its back wall, and lower the upper tier onto them as the frames of a raised stand take it: its first row level with the top of the back wall in front of it.',
        ]
      : parts.some((p) => /^frame/.test(p.id))
      ? [
          'Stand the frames: glue a front and a back frame for each section along the table, as far apart as the stand is deep, and the cross frames between them, at each end and at each joint between two sections.',
          'Lower the grandstand onto the frames, the top of each cross frame up into the hollow under the rows, its parapet over the front frames, towards the track.',
        ]
      : ['Stand the grandstand on the table, its parapet towards the track.']),
    ...(parts.some((p) => /^(upper-)?stair/.test(p.id)) ? ['Glue each staircase against its end of the stand, its top step level with the last row, its wall on the outside.'] : []),
    ...(parts.some((p) => /^(upper-)?rail-back/.test(p.id)) ? ['Glue the back railings on the back of the back wall, their solid band down against it, one for each section, end to end.'] : []),
    ...benches,
    ...(canopy
      ? ['Glue the canopy' + (parts.filter((p) => /^canopy/.test(p.id)).length > 1 ? ' pieces' : '') + ' on top of the back wall, reaching out over the rows, and glue the posts under its front edge, in front of the parapet.']
      : []),
  ];
  steps.push(...standExtraSteps(g), ...fenceSteps(g, false));
  return [
    name + ' · SlotForge Foundry grandstand kit',
    '',
    g.rows + ' rows' + (g.upperTier ? ', and an upper tier of ' + g.upperTier + ' behind them,' : '') + ' ' + fmt(g.length) + ' mm long' + (g.curve ? ' along the front, curved on a radius of ' + fmt(g.curve.radius) + ' mm through ' + fmt(g.curve.angle) + '°' : '') + '; each row ' + fmt(g.rowDepth) + ' mm deep and ' + fmt(g.rowRise) + ' mm higher than the one before.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    framed
      ? '- The base board and the decks lie flat, their planks up; the frames lie flat; the steps on their side.'
      : '- Each section stands on its end: the stepped side lies on the plate and the rows rise straight up. It is a hollow shell, 3 mm thick.',
    ...(parts.some((p) => /^bench-/.test(p.id)) ? ['- Each bench seat prints upside down, its planks on the plate; each back face down; the bench ends flat.'] : []),
    ...(canopy ? ['- The canopy lies flat; each post lies on its side.'] : []),
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
    '',
    'Paint the benches before you put the stand together, or print the sections in a colour of their own.',
  ].join('\n');
}

// The notes of a gantry or a footbridge over the track.
function gantryNotes(name: string, g: Gantry, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const cut = parts.some((p) => / \d+ of \d+$/.test(p.name));
  const bridge = g.type === 'bridge';
  // A lattice or timber leg: a foot and four flat panels glued into a box on it.
  const open = !bridge && g.members !== 'solid';
  const legs = g.type === 'half' ? 'the leg' : 'each leg';
  const openLegs = open
    ? [
        ...(g.footScrew ? ['Screw ' + (g.type === 'half' ? 'the foot' : 'each foot') + ' down where the gantry stands, ' + (g.type === 'half' ? 'beside the track' : fmt(g.span) + ' mm apart inside, one each side of the track') + ', through the hole in its middle, the head flush.'] : []),
        'Glue the four panels of ' + legs + ' into a box on its foot: the front and the back outside, the sides between them, all standing round the ridge on the foot.',
      ]
    : [];
  const steps = [
    ...(cut ? ['Join the pieces of ' + (bridge ? 'the walkway' : g.sign ? 'the sign' : open ? 'each part cut in pieces' : 'the beam') + ' first: glue them end to end' + (g.sign ? ', standing on a flat table.' : ': push each tab into its socket, glue, and let it set flat.')] : []),
    ...(bridge
      ? [
          'Glue the railing on the open side of each staircase, its foot on the table.',
          'Stand a staircase on each side of the track, ' + fmt(g.span) + ' mm apart, their landings towards it.',
          'Lay the walkway across, each end on a landing, and glue it there. Push its railings into the pockets along its edges.',
        ]
      : [
          ...openLegs,
          ...(open && g.footScrew ? [] : ['Stand the leg' + (g.type === 'half' ? ' beside the track.' : 's on each side of the track, ' + fmt(g.span) + ' mm apart inside.')]),
          g.sign
            ? 'Glue the box sign on top of the leg, reaching out over the road' + (g.members === 'solid' ? ', the socket under it over the pin on top of the leg.' : '.') + ' Glue a face into the hollow of each side.'
            : open
              ? 'Glue the girders ' + (g.type === 'half' ? 'to the leg, reaching out over the road' : 'between the legs') + ', in the front and back faces of ' + (g.type === 'half' ? 'the leg' : 'the legs') + ', their bottom chords level with the bar across ' + legs + '; lay the top over ' + (g.type === 'half' ? 'the leg' : 'the legs') + ' and the girders and glue it.' + (g.board ? ' Glue the board on the front girder.' : '') + (parts.some((p) => p.id === 'floods') ? ' Glue the rail of the floodlights along the back edge of the top, the lamps to the front.' : '')
              : 'Drop the beam on' + (g.type === 'half' ? ': the socket at its end goes over the pin on top of the leg, and the beam reaches out over the road.' : ': the sockets at its ends go over the pins on top of the legs.') + ' Glue it.',
        ]),
  ];
  return [
    name + ' · SlotForge Foundry ' + (bridge ? 'footbridge' : 'gantry') + ' kit',
    '',
    (bridge ? 'A footbridge' : g.type === 'half' ? 'A half gantry' : 'A start gantry') + ' over ' + fmt(g.span) + ' mm of track, ' + fmt(g.clearance) + ' mm clear underneath.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    ...(bridge
      ? ['- A staircase lies on its side; the walkway and every railing lie flat.']
      : open
        ? ['- Each foot lies on its bottom; every panel of the legs and the beam lies flat' + (g.board ? ', and the board on its back' : '') + '.' + (g.sign ? ' The box sign stands on its bottom edge, the tops of its panels sloping so they print.' : '')]
        : g.sign
          ? ['- The leg stands on its foot; the box sign stands on its bottom edge, the tops of its panels sloping so they print.']
          : ['- A leg stands on its foot. The beam lies on its back' + (g.board ? ', the board flat on the plate,' : '') + ' its front' + (g.type === 'start' && g.lights ? ' with the start lights' : '') + ' up.']),
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
    '',
    'Paint the start lights red, or put a sticker on the board.',
  ].join('\n');
}

// The notes of a pit building made of bays.
// What the finer details of a pit building add to its steps.
const pitDetailSteps = (m: PitDetail) => [
  ...(m.rear ? ['Glue a back door on the back of each bay, standing on the floor, and the back windows beside it and above it.'] : []),
  ...(m.units ? ['Glue a cooling unit and a rooflight on the roof of each bay.'] : []),
];
const pitDetailPrint = (m: PitDetail) => [
  ...(m.rear || m.units ? ['- ' + [m.rear && 'The back doors and windows lie flat on their backs', m.units && (m.rear ? 'the roof units and rooflights stand upright' : 'The roof units and rooflights stand upright')].filter(Boolean).join('; ') + '.'] : []),
];
function pitNotes(name: string, m: PitModule, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const door = m.door === 'panel' ? 'up-and-over door' : 'roller door';
  const rails = [m.railing && 'the balcony', m.roofRailing && 'the front and the back of the roof'].filter(Boolean);
  const steps = [
    ...(m.bays > 1 ? ['Join the bays end to end in their order, bay 1 first: push the two tabs at the end of each into the slots of the next, with a drop of glue, and let them set on a flat table.'] : []),
    'Glue the end panel on the open end of the last bay.',
    'Glue ' + (m.door === 'panel' ? 'an ' : 'a ') + door + ' into each doorway, against the wall at the back of its reveal, standing on the floor.',
    ...(m.numbers ? ['Glue the bay numbers on the angled front of the balcony, one over each door, ' + m.firstNumber + ' at bay 1.'] : []),
    ...(rails.length ? ['Push the railings into the pockets along ' + rails.join(' and ') + ', their tabs down, and glue them.'] : []),
    ...pitDetailSteps(m),
    'Stand the building beside the pit lane, the doors towards it; the balcony and the visor reach out over the lane.',
  ];
  return [
    name + ' · SlotForge Foundry pit building kit',
    '',
    m.bays + (m.bays === 1 ? ' bay, ' : ' bays, each ') + fmt(m.bayWidth) + ' mm wide; ' + fmt(m.depth) + ' mm deep. The ' + door + 's are ' + fmt(m.doorWidth) + ' × ' + fmt(m.doorHeight) + ' mm, set back ' + fmt(m.recess) + ' mm; the glazing leans out ' + fmt(m.lean) + '°.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- Each bay stands on its end: the side of the building lies on the plate, the angled fascia, the leaning glazing and the visor rise straight up. It is a hollow shell, 3 mm thick, open underneath.',
    '- The end panel, the doors, the numbers and the railings lie flat.',
    ...pitDetailPrint(m),
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
    '',
    'Paint the panes of the glazing dark before you put it together, or print the bays in two colours.',
  ].join('\n');
}

// The notes of a marshal post or a marshal shelter.
// The notes of picnic tables: a top, two seats and two ends each.
function picnicNotes(name: string, p: Picnic, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((q) => '- ' + q.name + (sizes[q.id] ? ': ' + sizes[q.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  return [
    name + ' · SlotForge Foundry picnic table kit',
    '',
    (p.count === 1 ? 'A picnic table ' : p.count + ' picnic tables, each ') + fmt(p.length) + ' mm long: a top and a seat each side of planks, on two A-frame ends.' + (p.pergola ? ' Over ' + (p.count === 1 ? 'it' : 'them') + ' a pergola: posts under a beam along each side, slats across on top.' : ''),
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- The top and the seats print upside down, their planks on the plate and the cleats up; the ends lie flat.',
    ...(p.pergola ? ['- The pergola frames lie flat on their side; its roof upside down, the slats on the plate and the battens up.'] : []),
    '',
    'Putting it together',
    ...[
      'Stand the two ends up and lay the seats on the low bearers, their cleats down just inside the ends, the planks reaching past them.',
      'Lay the top on the high bearers the same way and glue it all.',
      ...(p.pergola
        ? [
            'Stand the pergola frames up on the table, one along the front and one along the back of the row' + (parts.some((q) => q.id === 'pergola-front-2') ? ', bay after bay, end to end' : '') + ', and put the tables between them.',
            'Lay each roof on its frames, the battens down just inside them, and glue it.',
          ]
        : []),
      'Stand it beside the track.',
    ].map((line, i) => i + 1 + '. ' + line),
  ].join('\n');
}

// The notes of a tyre bridge: two sidewalls and the stairs, each in halves, and the stair walls.
function tyreNotes(name: string, t: TyreBridge, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const o = tyreOpening(t);
  const walls = parts.some((p) => /^wall-/.test(p.id));
  const steps = [
    'Join the two halves of each sidewall and of the stairs at the middle: push the dovetail into its slot, with a drop of glue, flat on the table.',
    'Glue the stairs to the inside of one sidewall, its steps level with the table at both ends, then the other sidewall to them.',
    ...(walls ? ['Glue a stair wall each side of the lowest steps at each end, outside the tyre.'] : []),
    ...(t.canopy ? ['Glue a lattice frame on the rim of each sidewall over the top, and the lattice roof across them.'] : []),
    'Stand it over the track, the road running under the arch.',
  ];
  return [
    name + ' · SlotForge Foundry tyre bridge kit',
    '',
    'A bridge like half a tyre, ' + fmt(t.span) + ' mm across and ' + fmt(t.height) + ' mm high, ' + fmt(t.width) + ' mm wide along the track; under it ' + fmt(Math.round(o.width)) + ' mm clear at the table and ' + fmt(Math.round(o.height)) + ' mm high in the middle.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- The sidewalls print flat, their tread' + (t.text ? ', band and letters' : ' and band') + ' up; the stairs on their side' + (walls ? '; the stair walls flat' : '') + (t.canopy ? '; the lattice frames and roof flat.' : '.'),
    '',
    'Putting it together',
    ...steps.map((x, i) => i + 1 + '. ' + x),
    '',
    'Paint the tyre black, the band in a colour of your own.',
  ].join('\n');
}

// The notes of benches: a seat and two end frames each.
// How each prop prints and goes together, by its parts.
const PROP_HOW: Record<string, string> = {
  workbench: 'A workbench: stand its two end frames up, their ledges inward, lay the shelf on the ledges and the top on the frames, and glue them.',
  table: 'A table: stand its two end frames up and glue the top on them.',
  'pit-board': 'A pit board: push its pole into the socket in its foot and glue it.',
  parasol: 'A parasol: push the pole into its foot, and the canopy onto the pole, its flat side down.',
  sign: 'A sign: push its two posts into the sockets in its foot and glue them; braking boards are white with a black legend, chevrons white on red, PIT IN and PIT OUT white on blue.',
};
/** The props' lines in a kit's notes: how they print, how those of several parts go together. */
export function propLines(types: string[]) {
  const has = (t: string) => types.includes(t);
  return [
    '- Props print as they lie, without supports: round ones on their bases, a tool chest, a counter, a pit board and a sign on their backs, a crowd barrier on its front, tops and frames flat.',
    ...Object.entries(PROP_HOW).filter(([t]) => has(t) || (t === 'sign' && types.some((x) => /^(brake|chevron|pit-(in|out))/.test(x)))).map(([, how]) => '- ' + how),
  ];
}
function fitNotes(name: string, b: FitTest, parts: KitFile[], sizes: PartSizes) {
  const [lo, mid, hi] = fitClearances(b);
  return [
    name + ' · SlotForge Foundry fit test',
    '',
    'Print this before a big kit, with the settings you will print the kit with. It finds the joint clearance your printer needs: the room each side of a wall in the groove of a base or a floor, and of every tab in its pocket.',
    '',
    'Parts, as they lie on the plate:',
    ...parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')),
    '',
    'Trying it',
    '- The block has three grooves, with a clearance of ' + lo + ', ' + mid + ' and ' + hi + ' mm each side, raised in front of each.',
    '- Push the wall strip into each groove from the back. The one it slides into with a little push, and stays in without falling out, is right for your printer.',
    '- Set Joint clearance on your buildings to that number. Too tight in all three: print the test again at a larger clearance; too loose in all three: at a smaller one.',
  ].join('\n');
}
// The notes of a canopy: its slab, posts and roof, its screens, sign and props.
function canopyNotes(name: string, c: Canopy, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const pieces = (re: RegExp) => parts.filter((p) => re.test(p.id)).length > 1;
  const steps = [
    ...(c.base ? ['Lay the slab' + (pieces(/^slab/) ? ' pieces end to end on a flat table and glue them' : ' on the table') + '.'] : []),
    c.base ? 'Push each post into its socket in the slab, its pin at the top, the pins all to the back.' : 'Stand the posts on the table where they go, their pins at the top, all to the back.',
    c.roof === 'flat'
      ? 'Lower the roof' + (pieces(/^roof/) ? ', its pieces glued end to end,' : '') + ' onto the pins, each up into its socket, and glue it.'
      : c.roof === 'peaks' ? 'Lower a pointed roof over each bay onto the pins, each up into its socket, and glue them edge to edge.'
      : 'Lower the front and the back rail onto the pins, each up into its socket, and glue them; then lay the two slopes of the tent on the rails, meeting at the ridge, and glue them along it.',
    ...(parts.some((p) => /^screen/.test(p.id)) ? ['Glue the screens between the end posts' + (parts.some((p) => /^screen-back/.test(p.id)) ? ', and the back one against the back posts' : '') + '.'] : []),
    ...(c.text ? ['Glue the sign along the front' + (c.roof === 'flat' ? ' of the roof, its top flush with the roof' : ', under the front rail, against the front posts') + '.'] : []),
    ...(c.valance ? ['Glue the scalloped edge along the front' + (c.text ? ', either side of the sign where there is room for it' : '') + ', its scallops down.'] : []),
    ...(c.props.length ? ['Glue the props on the ' + (c.base ? 'slab' : 'table') + ' where they stand. ' + propLines(c.props.map((p) => p.type)).slice(1).map((l) => l.slice(2)).join(' ')] : []),
  ];
  return [
    name + ' · SlotForge Foundry canopy kit',
    '',
    'A canopy ' + fmt(c.width) + ' × ' + fmt(c.depth) + ' mm on ' + 2 * (c.bays + 1) + ' posts, ' + fmt(c.height) + ' mm up to the underside of its ' + (c.roof === 'flat' ? 'flat roof' : c.roof === 'peaks' ? 'pointed roofs' : 'tent') + '.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports: the slab as it is, the posts on their side, ' + (c.roof === 'peaks' ? 'the pointed roofs as they stand, on their flat underside; they are solid, so 10% infill is plenty' : 'the roof' + (c.roof === 'flat' ? '' : "'s rails") + ' upside down' + (c.roof === 'flat' ? '' : ', the tent on its underside')) + ', the screens and the sign on their back.',
    '',
    'Putting it together',
    ...steps.map((line, i) => i + 1 + '. ' + line),
  ].join('\n');
}
// The notes of a stage: its deck and ramps, its portal and backdrop.
function stageNotes(name: string, s: Stage, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const steps = [
    'Stand the deck on the table, its open side down.',
    ...(s.ramps === 'ends' ? ['Glue a ramp against each end of the deck, its top level with the deck.'] : []),
    ...(s.portal && s.portalStyle === 'arch' ? ['Glue the arch upright across the middle of the deck, its letters to the front.'] : s.portal ? ['Glue the piers upright at the ends of the deck, across its middle, and the header across their tops, its letters to the front.'] : []),
    ...(s.backdrop ? ['Stand the feet in a row behind the deck and push a backdrop panel down into each slot, the lettered one in the middle, its checks to the front.'] : []),
    ...(s.podium ? ['Glue the podium at the back of the deck, its numbers to the front.'] : []),
    ...(s.flags ? ['Push each flag into its foot, and stand one behind the deck at each end, the flags flying outwards.'] : []),
  ];
  return [
    name + ' · SlotForge Foundry stage kit',
    '',
    'A deck ' + fmt(s.width) + ' × ' + fmt(s.depth) + ' mm, ' + fmt(s.height) + ' mm high' + (s.ramps === 'ends' ? ', a ramp ' + fmt(s.rampLength) + ' mm long up to each end' : '') + '.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports: the deck upside down, the ramps on their side, the piers, the header and the panels flat with their letters and checks up, the feet as they stand' + (s.podium || s.flags ? '; the podium and the flags on their back' : '') + '.',
    '',
    'Putting it together',
    ...steps.map((line, i) => i + 1 + '. ' + line),
  ].join('\n');
}
function propsNotes(name: string, b: PropsKit, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  return [
    name + ' · SlotForge Foundry props kit',
    '',
    // A checked kit names known props only.
    b.items.map((it) => it.count + ' × ' + propOf(it.type)!.name.toLowerCase()).join(', ') + ', at 1:' + ((b as { scale?: number }).scale ?? 32) + '.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing and putting together',
    ...propLines(b.items.map((it) => it.type)),
    ...withBuilding(b as { scale?: number }, () => pegLines(b)),
    '- Paint them before gluing: tyres black, cones orange and white, drums and bottles in bright colours.',
  ].join('\n');
}
/** The pegs of a props kit: which props have them, the holes they need, and how they go in. */
function pegLines(b: PropsKit) {
  if (!b.pegs) return [];
  const { hole, with: on, none, small } = pegWords(b.items.map((it) => it.type), (type) => propOf(type)!.name, b);
  return [
    ...(on.length ? ['- Pegs under ' + (on.length === 1 ? 'it' : 'them') + ', for a ground with holes. ' + on.join('; ') + '. ' + hole] : ['- No prop in this kit can stand on pegs.']),
    ...(on.some((s) => s.endsWith('to glue in')) ? ['- Loose pegs print lying down. Push each up into the hole under its prop, with a drop of glue.'] : []),
    ...(small.length ? ['- Foot too small for a peg: ' + small.join(', ') + '.'] : []),
    ...(none.length ? ['- No pegs: ' + none.join(', ') + '.'] : []),
  ];
}
function benchNotes(name: string, b: Bench, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  return [
    name + ' · SlotForge Foundry benches kit',
    '',
    (b.count === 1 ? 'A bench ' : b.count + ' benches, each ') + fmt(b.length) + ' mm long, the seat ' + fmt(b.seatHeight) + ' mm up' + (b.backrest ? ', with a back.' : '.'),
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    ...(b.style === 'planks'
      ? ['- Each seat prints upside down, its planks on the plate and the cleats up' + (b.backrest ? '; each back face down, its cleats up' : '') + '; the end frames lie flat.']
      : ['- ' + (b.backrest ? 'Each seat and back prints lying on the back, the seat standing up' : 'Each seat prints flat') + '; the end frames lie flat.']),
    '',
    'Putting it together',
    ...(b.style === 'planks'
      ? [
          '1. Stand two end frames up and lay a seat on their bearers, its cleats down just inside them, the planks reaching past them at both ends.',
          ...(b.backrest ? ['2. Stand the back on the seat against the back legs, its cleats behind, and glue it.'] : []),
        ]
      : ['1. Glue an end frame against each end of a seat, its legs down, the seat on its bearer' + (b.backrest ? ' and the back against the back leg.' : '.')]),
    (b.style === 'planks' && b.backrest ? '3' : '2') + '. Stand the benches ' + (b.curve ? 'along the bend, spread evenly over ' + fmt(b.curve.angle) + '° of it, each turned to face the road.' : 'in a row beside the track, ' + fmt(b.gap) + ' mm apart, the seats facing the road.'),
  ].join('\n');
}

// The notes of switchback stairs: two flights, two landings, their railings.
function switchbackNotes(name: string, s: Switchback, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  return [
    name + ' · SlotForge Foundry switchback stairs kit',
    '',
    'Two flights up to a landing ' + fmt(s.height) + ' mm above the table, ' + fmt(s.width) + ' mm wide, a landing on posts between them; railings of ' + s.railingStyle + ' ' + fmt(s.railHeight) + ' mm high.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- Each flight prints on its side; the landings print upside down, their posts up; the railings lie flat.',
    '',
    'Putting it together',
    '1. Push the railings into the slots of the landings, their tabs down, with a drop of glue: on each, one across its free end and one along its open side.',
    '2. Stand the lower flight against the back of the building, its railing wall away from it, and the middle landing on its posts at its top, the end of the flight against the landing.',
    '3. Glue the upper flight against the building, its foot against the middle landing, and the top landing on its posts at its top, against the building at the door.',
  ].join('\n');
}

// The notes of a billboard or a hoarding: its board pieces and the struts behind its posts.
function billboardNotes(name: string, b: Billboard, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const pieces = parts.filter((p) => /^board/.test(p.id)).length;
  return [
    name + ' · SlotForge Foundry ' + (b.style === 'board' ? 'billboard' : 'hoarding') + ' kit',
    '',
    (b.style === 'board' ? 'A billboard on two posts, ' : 'A hoarding on a post every ' + fmt(BILLBOARD.pitch) + ' mm at most, ') + fmt(b.length) + ' mm long' + (b.curve ? ', round a bend on a radius of ' + fmt(b.curve.radius) + ' mm' : '') + '; the board ' + fmt(b.height) + ' mm high, ' + fmt(b.clearance) + ' mm above the table.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- Each board prints on its back, the face up' + (b.border ? ', its border raised round it' : '') + (b.text ? ', “' + b.text + '” ' + (b.textCut ? 'cut into' : 'raised on') + ' it' + (pieces > 1 ? ' across the pieces' : '') : '') + '; the struts lie flat.',
    ...(b.text ? [b.textCut ? '- Paint the board, then fill the cut letters with paint and wipe the face clean while it is wet.' : '- Paint the board, then the raised letters with a fine brush, or roll a little paint over them on a flat card.'] : []),
    '',
    'Putting it together',
    ...[
      ...(b.curve ? ['Stand the boards side by side along the bend, in their order, 1 of ' + pieces + ' on the left, each turned a little from the one before so their ends meet, and glue them where they do.'] : pieces > 1 ? ['Lay the boards face down in their order, 1 of ' + pieces + ' first, and glue each against the post at the start of the next.'] : []),
      (b.curve ? 'Glue' : 'Stand the board up and glue') + ' a strut behind each post, its foot on the table and its upright against the post.',
      'Stand it beside the track, its face towards the road.',
    ].map((s, i) => i + 1 + '. ' + s),
    '',
    'Paint the face, or glue a printed poster on it.',
  ].join('\n');
}

// The notes of a flag waver's post: the steps, their cheeks and the front rail.
function flagNotes(name: string, f: FlagPost, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  return [
    name + " · SlotForge Foundry flag waver's post kit",
    '',
    f.steps + ' steps up to a landing ' + fmt(f.height) + ' mm above the table, ' + fmt(f.width) + ' mm wide, a handrail ' + fmt(f.railHeight) + ' mm high each side' + (f.board ? ' and a board on the front rail.' : '.'),
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- The steps print on their side, their profile on the plate; the ' + (f.build === 'frame' ? 'side frames' : 'cheeks') + ' and the front lie flat' + (parts.some((p) => p.id === 'roof') ? ', and so does the roof, its ribs up' : '') + '.',
    '',
    'Putting it together',
    '1. Glue a cheek against each side of the steps, its foot on the table, the handrail over the steps.',
    '2. Glue the front against the front of the landing, between the cheeks, its band down and the rail level with the handrails.',
    ...(parts.some((p) => p.id === 'roof') ? ['3. Lay the roof on the top rails of the two sides, falling to the back, and glue it.'] : []),
    (parts.some((p) => p.id === 'roof') ? '4' : '3') + '. Stand it beside the track, the front rail towards the road.',
  ].join('\n');
}

function marshalNotes(name: string, m: MarshalPost, parts: KitFile[], sizes: PartSizes) {
  const L = marshalLevels(m);
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const what = !L.raised ? 'A marshal shelter' : m.deckHeight >= 80 ? 'A tall marshal post' : 'A low marshal post';
  const walls = { slats: 'slatted', boards: 'boarded', plain: 'plain' }[m.walls];
  const steps = [
    ...(L.raised ? ['Push the cabin onto the pegs on top of the legs, each into its socket under the floor, with a drop of glue in each.'] : []),
    'Lay the ' + (m.roof === 'pergola' ? 'pergola roof, its rails over the posts and its slats across,' : 'roof') + ' on the corner posts, the pin on top of each post up through its hole, ' + (m.fall > 0 ? 'the low edge at the back' : 'level') + ', and glue it.',
    ...(L.ladder ? ['Glue the ladder with its foot on the base behind the cabin and its top against the floor in the opening of the back wall.'] : []),
    ...(m.numbers ? ['Glue the number disc in the middle of the front wall.'] : []),
    'Stand it beside the track, its front towards the road.',
  ];
  return [
    name + ' · SlotForge Foundry marshal post kit',
    '',
    what + ': a cabin ' + fmt(m.width) + ' × ' + fmt(m.depth) + ' mm with a ' + walls + ' wall ' + fmt(m.wallHeight) + ' mm high' + (L.raised ? ', its floor ' + fmt(m.deckHeight) + ' mm above the table' : ', on the ground') + '; about ' + fmt(Math.round(L.high)) + ' mm high to the top of the roof.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- The cabin prints the right way up, its floor on the plate; ' + (m.walls === 'slats' ? 'each gap between the slats closes in a point, so it prints.' : 'its walls rise straight up.'),
    ...(L.raised ? ['- The legs stand on their base plate.'] : []),
    '- The roof lies on its underside' + (m.roof === 'tin' ? ', its corrugations on top' : '') + (L.ladder ? '; the ladder' : '') + (m.numbers ? (L.ladder ? ' and' : ';') + ' the number disc' : '') + (L.ladder || m.numbers ? ' lie flat.' : '.'),
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
    '',
    'Paint the number before you glue the disc on, or print it in two colours.',
  ].join('\n');
}

// The notes of a viewing platform.
function platformNotes(name: string, p: Platform, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((q) => '- ' + q.name + (sizes[q.id] ? ': ' + sizes[q.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const steps = [
    ...(p.curve ? ['The platform stands in ' + parts.filter((q) => /^deck/.test(q.id)).length + ' sections round the bend, numbered from the left as you face it. Put each together as below, then stand them side by side and glue their decks where they meet.'] : []),
    'Stand the four frames on a flat table, the front and the back outside the two ends, and glue the corners.',
    'Lay the deck on top, the tabs of the frames up into the pockets underneath: it holds them square. Glue it.',
    ...(p.stair !== 'none' ? [(p.stair === 'both' ? 'Glue a staircase against each end' : 'Glue the staircase against the ' + p.stair + ' end') + ', its landing level with the deck at the back, its post and its foot on the table.'] : []),
    ...(p.railing ? ['Push the railings into the pockets along the edges of the deck, the front and the back first, then the ends between them, and glue them.' + (p.stair === 'both' ? ' Both ends are open at the top of their staircases.' : p.stair !== 'none' ? ' The ' + p.stair + ' end is open at the top of the staircase.' : '')] : []),
    ...(p.board ? ['Glue ' + (p.curve ? 'each' : 'the') + ' board on the front frame, under the deck, flush with its front edge, for a sign.'] : []),
    'Stand the platform beside the track, its front towards the road.',
  ];
  return [
    name + ' · SlotForge Foundry viewing platform kit',
    '',
    'A deck ' + fmt(p.width) + ' × ' + fmt(p.depth) + ' mm, ' + fmt(p.height) + ' mm above the table' + (p.curve ? ', round a bend on a radius of ' + fmt(p.curve.radius) + ' mm' : '') + (p.stair === 'both' ? ', a staircase up each end' : p.stair !== 'none' ? ', a staircase up its ' + p.stair + ' end' : '') + '.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- The frames, the railings and the board lie flat; the deck prints the right way up, its planks on top.',
    ...(p.stair !== 'none' ? ['- ' + (p.stair === 'both' ? 'Each staircase' : 'The staircase') + ' lies on its outer wall, the steps rising straight up.'] : []),
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
    '',
    'Paint the frames before you put the deck on.',
  ].join('\n');
}

// The notes of a walkway between two buildings.
function walkwayNotes(name: string, w: Walkway, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((q) => '- ' + q.name + (sizes[q.id] ? ': ' + sizes[q.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const steps = [
    ...(w.towers ? ['Build each tower as a building: stand its walls in the groove of its base, the doorway facing the walkway, and lay its roof on.', 'Stand the two towers ' + fmt(w.length) + ' mm apart, their doorways facing each other.'] : []),
    ...(w.towers ? ['Lay the deck between the towers, in their doorways, level with their sills, and glue it.'] : w.legs ? ['Stand the legs on the table, two at each end, and lay the deck on them, each pin up into its pocket under the deck.'] : ['Lay the deck between the two buildings, level with the floors it joins, and glue its ends to them.']),
    'Stand the two sides in the grooves along the deck, the windows up from the deck, and glue them.',
    'Lay the roof on top, its two rails just inside the sides, and glue it.',
    ...(w.towers ? [] : ['Push the walkway up to the buildings it joins: its open ends meet their walls. Cut a door in each wall to walk through, or leave them closed.']),
  ];
  return [
    name + ' · SlotForge Foundry walkway kit',
    '',
    'A covered walkway ' + fmt(w.length) + ' mm long and ' + fmt(w.width) + ' mm wide, its deck ' + fmt(w.clearance) + ' mm above the table, ' + w.panes + ' windows along each side.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- The deck prints the right way up, its grooves on top; the roof upside down, its rails up; the sides flat, outside up; the legs stand on their feet.',
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
  ].join('\n');
}

// The notes of a pit building of mixed bays.
function pitBaysNotes(name: string, m: PitBays, parts: KitFile[], sizes: PartSizes) {
  const list = parts.map((q) => '- ' + q.name + (sizes[q.id] ? ': ' + sizes[q.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const kinds: Record<string, string> = { single: 'single storey', box: 'corporate box', podium: 'podium' };
  const door = m.door === 'panel' ? 'up-and-over door' : 'roller door';
  const steps = [
    ...(m.types.length > 1 ? ['Join the bays end to end in their order, bay 1 first: push the tabs at the end of each into the slots of the next, with a drop of glue, and let them set on a flat table. The closed side at the start of each bay is the wall between two garages, and the fin of a frame.'] : []),
    'Glue the end panel on the open end of the last bay.',
    'Glue ' + (m.door === 'panel' ? 'an ' : 'a ') + door + ' into each doorway, against the back of its reveal, standing on the floor.',
    ...(m.numbers ? ['Glue the bay numbers on the front wall over the doors, ' + m.firstNumber + ' at bay 1.'] : []),
    ...(m.types.includes('podium') ? ['Glue each podium on its platform, the highest step in the middle.'] : []),
    ...(m.balconyRailing || m.roofRailing ? ['Push the railings into their pockets along the balconies and round the roofs, their tabs down, and glue them.'] : []),
    ...pitDetailSteps(m),
    'Stand the building beside the pit lane, the doors towards it.',
  ];
  return [
    name + ' · SlotForge Foundry pit building kit',
    '',
    m.types.length + (m.types.length === 1 ? ' bay, ' : ' bays, each ') + fmt(m.bayWidth) + ' mm wide, ' + fmt(m.depth) + ' mm deep: ' + m.types.map((t, i) => i + 1 + ' ' + kinds[t]).join(', ') + '.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports.',
    '- Each bay stands on its end, the side of the building on the plate: the fins, the roof reaching out and the balcony rise straight up.',
    '- The end panel, the doors, the numbers and the railings lie flat; a podium stands on its foot.',
    ...pitDetailPrint(m),
    '',
    'Putting it together',
    ...steps.map((s, i) => i + 1 + '. ' + s),
  ].join('\n');
}
