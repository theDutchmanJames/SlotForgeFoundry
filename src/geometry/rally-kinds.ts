// The rally kinds in one place: how each is checked, laid out, built, where
// it stands on the table and the notes of its kit; and the fields of its card.
import { ROOF_TEXTURES, WALL_TEXTURES, WEAR_LIMITS } from './building-texture.ts';
import type { Ring, Vec2 } from '../types.ts';
import { buildStoneWall, stoneWallFootprint, stoneWallLayout, stoneWallNotes, validateStoneWall, STONE_WALL_LIMITS, STONE_WALLS } from './stone-wall.ts';
import { buildFreeWall, freeWallCurve, freeWallFootprint, freeWallLayout, freeWallNotes, freeWallOutline, validateFreeWall, FREE_WALL_LIMITS, WALL_BENDS, WALL_OPENINGS, WALL_PLACES, WALL_PLANS, WALL_STEPS, WALL_STONES, WALL_TOPS } from './free-wall.ts';
import { buildHuntingTower, huntingTowerFootprint, huntingTowerLayout, huntingTowerNotes, validateHuntingTower, HUNTING_TOWER_LIMITS } from './hunting-tower.ts';
import { buildCaravan, caravanFootprint, caravanLayout, caravanNotes, validateCaravan, TIMING_CARAVAN_LIMITS } from './timing-caravan.ts';
import { archHouseFootprint, archHouseLayout, archHouseNotes, buildArchHouse, validateArchHouse, ARCH_HOUSE_LIMITS } from './arch-house.ts';
import { buildTunnelPortal, tunnelPortalFootprint, tunnelPortalLayout, tunnelPortalNotes, validateTunnelPortal, TUNNEL_PORTAL_LIMITS } from './tunnel-portal.ts';
import { buildRockGallery, rockGalleryFootprint, rockGalleryLayout, rockGalleryNotes, validateRockGallery, rockGalleryCurve, rockGalleryFeet, rockGalleryOutline, ROCK_BENDS, ROCK_GALLERY_LIMITS } from './rock-gallery.ts';
import { buildContainerCrane, containerCraneFootprint, containerCraneLayout, containerCraneNotes, validateContainerCrane, CONTAINER_CRANE_LIMITS, type BuildingKind } from './container-crane.ts';
import { openPits, pitWall } from './classic-pits.ts';
import { carShelter, carousel, hangar, roundTower, tripleBoard } from './paddock-kinds.ts';
import { paddockTent } from './paddock-tent.ts';
import { scaffoldStand } from './endurance-stand.ts';
import { campSite } from './endurance-camp.ts';
import { brickHut, controlTower, curvedHut, groundPlates } from './airfield-kinds.ts';
import { factoryChimney, silos, storageTank } from './industry-kinds.ts';
import { coolingTower, gasholder, waterTower } from './industry-towers.ts';
import { overheadCrane, pipeBridge } from './steel-kinds.ts';
import { conveyorBridge } from './conveyor.ts';
import { trackBridge } from './track-bridges.ts';
import { wallRibFields } from './oval-wall-ribs.ts';
import { numberBoard } from './oval-number-board.ts';
import { lapPylon } from './speedway-pylon.ts';
import { viaduct } from './mountain-viaduct.ts';
import { snowGallery } from './mountain-gallery.ts';
import { promenade } from './seaside-promenade.ts';
import { pier } from './seaside-pier.ts';
import { lighthouse } from './seaside-lighthouse.ts';
import { beachHuts } from './seaside-huts.ts';
import { dragStart } from './dragstrip-start.ts';
import { clayHouse } from './desert-clay-house.ts';
import { roadSign } from './desert-road-sign.ts';
import { glassTower } from './nightcity-tower.ts';
import { trackHotel } from './nightcity-hotel.ts';
import { gardenFence } from './fence-kind.ts';
import { containerStack, dodgems, farmFence, ferrisWheel, floodTower, toilets } from './fanzone-kinds.ts';
import { buildTerrace, terraceFootprint, terraceLayout, terraceNotes, validateTerrace, TERRACE_FIELDS } from './terrace.ts';
import { buildLevelCrossing, levelCrossingFootprint, levelCrossingLayout, levelCrossingNotes, validateLevelCrossing, LEVEL_CROSSING_LIMITS } from './level-crossing.ts';

// A field: [key, label, 'number' | 'check' | 'text' | options, limits or unit].
export type RallyField = readonly [
  key: string,
  label: string,
  type: 'number' | 'check' | 'text' | readonly (readonly [value: string, label: string])[],
  limits?: readonly number[] | string,
  /** Shown only while another setting is one of these; [setting, ...values]. */
  when?: readonly string[],
];
/** A curve on the plan: its middle, the way from there to the middle of the building, the radius of its front, its angle in radians, and whether the front faces the middle. */
export interface PlanCurve {
  centre: Vec2;
  dir: Vec2;
  near: number;
  angle: number;
  inward: boolean;
}
/** A rally kind: what a building kind offers, and its card. */
export interface RallyKind extends BuildingKind<unknown> {
  title: string;
  fields: readonly RallyField[];
  hint: string;
  /** Its outline on the table where that is not its footprint (a wall round a corner). */
  outline?: (b: never) => Ring | null;
  /** What it stands on the table with, of a kind that stands over the track; null for all of its outline. */
  feet?: (b: never) => Ring[] | null;
  /** The height under what goes over the track, where it goes over one. */
  over?: (b: never) => number | null;
  /** That height at a place along it, of a kind that climbs. */
  underAt?: (b: never, x: number) => number;
  /** Where along it the track goes through, if not in its middle. */
  way?: (b: never) => number;
  /** Its curve on the plan, of a kind that can be curved; null while it is not. */
  curve?: (b: never) => PlanCurve | null;
}
export const RALLY_KINDS = Object.freeze({
  // Its card is of its own: terrace-panel.ts.
  terrace: {
    title: 'Row of houses',
    fields: TERRACE_FIELDS as unknown as readonly RallyField[],
    hint: '',
    validate: validateTerrace,
    layout: terraceLayout,
    build: buildTerrace,
    footprint: terraceFootprint,
    notes: terraceNotes,
  },
  freewall: {
    title: 'Wall',
    validate: validateFreeWall, layout: freeWallLayout, build: buildFreeWall, footprint: freeWallFootprint, notes: freeWallNotes, outline: freeWallOutline as (b: never) => Ring, curve: freeWallCurve as (b: never) => PlanCurve | null,
    fields: [
      ['plan', 'Runs', WALL_PLANS],
      ['length', 'Length', 'number', FREE_WALL_LIMITS.length, ['plan', 'straight', 'corner', 'three', 'yard']],
      ['side', 'Depth', 'number', FREE_WALL_LIMITS.side, ['plan', 'corner', 'three', 'yard']],
      ['radius', 'Radius at the front', 'number', FREE_WALL_LIMITS.radius, ['plan', 'curve']],
      ['angle', 'Angle', 'number', FREE_WALL_LIMITS.angle, ['plan', 'curve']],
      ['bend', 'It stands', WALL_BENDS, undefined, ['plan', 'curve']],
      ['height', 'Height', 'number', FREE_WALL_LIMITS.height],
      ['thick', 'Thickness', 'number', FREE_WALL_LIMITS.thick],
      ['texture', 'Built of', WALL_STONES],
      ['top', 'Top', WALL_TOPS],
      ['pillars', 'Pillars', 'check'],
      ['spacing', 'Pillars at most apart', 'number', FREE_WALL_LIMITS.spacing],
      ['opening', 'Opening', WALL_OPENINGS],
      ['place', 'Opening at', WALL_PLACES],
      ['gateWidth', 'Opening width', 'number', FREE_WALL_LIMITS.gateWidth],
      ['steps', 'Steps down', WALL_STEPS],
      ['drop', 'Height of a step', 'number', FREE_WALL_LIMITS.drop],
      ['wear', 'Wear', 'number', FREE_WALL_LIMITS.wear],
      ...wallRibFields(FREE_WALL_LIMITS),
    ],
    hint: 'A free-standing wall, the same on both faces. Its height is at its lowest; steps make it higher towards the left, for a wall along a slope. Rock has a crest of its own: of the tops, only Broken off changes it. Ribs stand against its back or its front, with a beam along the top if you like; a catch fence stands in holes in its top. Every piece prints standing on its foot, cut to fit the plate, and locks to the next with a dovetail.',
  },
  caravan: {
    title: 'Timing caravan',
    validate: validateCaravan, layout: caravanLayout, build: buildCaravan, footprint: caravanFootprint, notes: caravanNotes,
    fields: [['length', 'Length', 'number', TIMING_CARAVAN_LIMITS.length], ['width', 'Width', 'number', TIMING_CARAVAN_LIMITS.width], ['height', 'Height', 'number', TIMING_CARAVAN_LIMITS.height], ['text', 'Lettering', 'text']],
    hint: 'A caravan for the timekeepers at a stage start or finish, on one axle: a serving hatch with a counter in its left side and a flap propped over it, a door on the right, an A-frame drawbar with a jockey leg, a steady at each corner and an aerial on the roof.',
  },
  stonewall: {
    title: 'Dry-stone wall',
    validate: validateStoneWall, layout: stoneWallLayout, build: buildStoneWall, footprint: stoneWallFootprint, notes: stoneWallNotes,
    fields: [['length', 'Length', 'number', STONE_WALL_LIMITS.length], ['height', 'Height', 'number', STONE_WALL_LIMITS.height], ['gate', 'Gate', [['middle', 'In the middle'], ['end', 'At the right end'], ['none', 'No gate']]], ['gateWidth', 'Gate width', 'number', STONE_WALL_LIMITS.gateWidth], ['walls', 'Built of', STONE_WALLS]],
    hint: 'A wall of stones laid without mortar along a stage, wider at its foot than at its top, a row of stones on end along it; a five-bar gate between two square gateposts. It stands in runs that fit the plate, each printing upright; the gate lies flat.',
  },
  huntingtower: {
    title: 'Hunting tower',
    validate: validateHuntingTower, layout: huntingTowerLayout, build: buildHuntingTower, footprint: huntingTowerFootprint, notes: huntingTowerNotes,
    fields: [['height', 'Height of the cabin', 'number', HUNTING_TOWER_LIMITS.height], ['cabinWidth', 'Cabin width', 'number', HUNTING_TOWER_LIMITS.cabinWidth], ['cabinDepth', 'Cabin depth', 'number', HUNTING_TOWER_LIMITS.cabinDepth], ['cabinHeight', 'Cabin walls', 'number', HUNTING_TOWER_LIMITS.cabinHeight], ['splay', 'Legs spread at their feet', 'number', HUNTING_TOWER_LIMITS.splay], ['ladder', 'A ladder up to the door', 'check'], ['walls', 'Cabin of', WALL_TEXTURES], ['roof', 'Roof', ROOF_TEXTURES], ['wear', 'Wear', 'number', WEAR_LIMITS]],
    hint: 'A forest lookout on a Nordic stage: a cabin on four legs spreading towards their feet, braced on every side, a ladder up to its door, a roof falling to the back. The front and the back legs print as flat frames, the sides as frames of braces glued between them; the cabin stands on its floor.',
  },
  archhouse: {
    title: 'Arch house',
    validate: validateArchHouse, layout: archHouseLayout, build: buildArchHouse, footprint: archHouseFootprint, notes: archHouseNotes,
    fields: [['span', 'Width of the arch', 'number', ARCH_HOUSE_LIMITS.span], ['clearance', 'Height under the arch', 'number', ARCH_HOUSE_LIMITS.clearance], ['depth', 'Depth', 'number', ARCH_HOUSE_LIMITS.depth], ['storeys', 'Storeys above the arch', 'number', ARCH_HOUSE_LIMITS.storeys], ['balcony', 'A balcony over the arch', 'check'], ['base', 'Ground floor of', WALL_TEXTURES], ['walls', 'Storeys of', WALL_TEXTURES], ['wear', 'Wear', 'number', WEAR_LIMITS]],
    hint: 'A town house over the road, the track running through an arch in its ground floor: stone piers, plaster above, shuttered windows, a flat roof. Its walls print flat, the front and the back each in two halves meeting over the arch.',
  },
  tunnelportal: {
    title: 'Tunnel portal',
    validate: validateTunnelPortal, layout: tunnelPortalLayout, build: buildTunnelPortal, footprint: tunnelPortalFootprint, notes: tunnelPortalNotes,
    fields: [['span', 'Width of the tunnel', 'number', TUNNEL_PORTAL_LIMITS.span], ['clearance', 'Height under the arch', 'number', TUNNEL_PORTAL_LIMITS.clearance], ['length', 'Length of the tunnel', 'number', TUNNEL_PORTAL_LIMITS.length], ['house', 'House beside the arch', [['right', 'On the right'], ['left', 'On the left'], ['none', 'No house']]], ['walls', 'Headwall of', WALL_TEXTURES], ['wear', 'Wear', 'number', WEAR_LIMITS]],
    hint: 'The mouth of a road tunnel: a stone headwall with voussoirs and a keystone round its arch, a lined tunnel behind it to build the hillside over, a small house against the headwall. The headwall lies flat in two halves; the lining stands on its ends.',
  },
  rockgallery: {
    title: 'Rock gallery',
    validate: validateRockGallery, layout: rockGalleryLayout, build: buildRockGallery, footprint: rockGalleryFootprint, notes: rockGalleryNotes,
    outline: rockGalleryOutline as (b: never) => Ring | null, feet: rockGalleryFeet as (b: never) => Ring[] | null, curve: rockGalleryCurve as (b: never) => PlanCurve | null,
    fields: [['bend', 'Runs', ROCK_BENDS], ['length', 'Length', 'number', ROCK_GALLERY_LIMITS.length, ['bend', 'none']], ['radius', 'Radius at the rock', 'number', ROCK_GALLERY_LIMITS.radius, ['bend', 'in', 'out']], ['angle', 'Angle', 'number', ROCK_GALLERY_LIMITS.angle, ['bend', 'in', 'out']], ['span', 'Width of the road', 'number', ROCK_GALLERY_LIMITS.span], ['clearance', 'Height under the roof', 'number', ROCK_GALLERY_LIMITS.clearance], ['relief', 'Carved rock', 'number', ROCK_GALLERY_LIMITS.relief], ['shelter', 'A roof on pillars over the road', 'check'], ['top', 'Top of the roof', [['flat', 'A flat slab'], ['rock', 'Rock and boulders']]], ['arches', 'Arches between the pillars', 'check']],
    hint: 'A half tunnel on a mountain stage: the rock face on one side of the road, a row of pillars open to the valley on the other, a flat roof over both. Carved rock is how far its crags stand out, in mm; at 0 the face is laid stone. Without the roof it is a cutting: the rock alone, as high as set, on a bank of earth. It stands in runs that fit the plate; every part lies flat.',
  },
  levelcrossing: {
    title: 'Level crossing',
    validate: validateLevelCrossing, layout: levelCrossingLayout, build: buildLevelCrossing, footprint: levelCrossingFootprint, notes: levelCrossingNotes,
    fields: [['span', 'Width of the road', 'number', LEVEL_CROSSING_LIMITS.span], ['verge', 'Railway each side', 'number', LEVEL_CROSSING_LIMITS.verge], ['barriers', 'Half barriers', 'check'], ['cottage', 'A keeper’s cottage', 'check'], ['walls', 'Cottage of', WALL_TEXTURES], ['roof', 'Cottage roof', ROOF_TEXTURES], ['wear', 'Wear', 'number', WEAR_LIMITS]],
    hint: 'A railway crossing the stage: the line runs up to the track’s borders each side over ballast and sleepers, the slots running on between; cross signs, half barriers with their booms raised, and the crossing keeper’s cottage.',
  },
  containercrane: {
    title: 'Container crane',
    validate: validateContainerCrane, layout: containerCraneLayout, build: buildContainerCrane, footprint: containerCraneFootprint, notes: containerCraneNotes,
    fields: [['span', 'Width between the legs', 'number', CONTAINER_CRANE_LIMITS.span], ['clearance', 'Height under the portal beam', 'number', CONTAINER_CRANE_LIMITS.clearance], ['height', 'Height under the boom', 'number', CONTAINER_CRANE_LIMITS.height], ['gauge', 'Legs apart along the track', 'number', CONTAINER_CRANE_LIMITS.gauge], ['outreach', 'Boom over the water', 'number', CONTAINER_CRANE_LIMITS.outreach], ['backreach', 'Boom over the quay', 'number', CONTAINER_CRANE_LIMITS.backreach], ['apex', 'Height of the A-frame', 'number', CONTAINER_CRANE_LIMITS.apex], ['details', 'Finer steelwork, handrails, fans on the house', 'check'], ['load', 'A container on the hook, where there is room', 'check']],
    hint: 'A ship-to-shore crane standing over the track: four legs on wheeled bogies, the road between them under the portal beam; a boom of two trussed girders out over the water and back over the quay, a machinery house on its back, a trolley with the driver’s cab and the spreader on its ropes under it, a ladder up a leg, an A-frame with stays to both ends. The portals, braces, booms and stays lie flat; the house and the cab stand on their floors.',
  },
  openpits: openPits,
  carshelter: carShelter,
  hangar,
  roundtower: roundTower,
  carousel,
  tripleboard: tripleBoard,
  trackbridge: trackBridge,
  pitwall: pitWall,
  floodtower: floodTower,
  ferriswheel: ferrisWheel,
  dodgems,
  toilets,
  containerstack: containerStack,
  farmfence: farmFence,
  gardenfence: gardenFence,
  numberboard: numberBoard,
  lappylon: lapPylon,
  clayhouse: clayHouse,
  roadsign: roadSign,
  glasstower: glassTower,
  trackhotel: trackHotel,
  dragstart: dragStart,
  controltower: controlTower,
  curvedhut: curvedHut,
  brickhut: brickHut,
  groundplates: groundPlates,
  pipebridge: pipeBridge,
  overheadcrane: overheadCrane,
  conveyor: conveyorBridge,
  factorychimney: factoryChimney,
  silos,
  storagetank: storageTank,
  watertower: waterTower,
  coolingtower: coolingTower,
  gasholder,
  paddocktent: paddockTent,
  scaffoldstand: scaffoldStand,
  campsite: campSite,
  viaduct,
  snowgallery: snowGallery,
  promenade,
  pier,
  lighthouse,
  beachhuts: beachHuts,
} satisfies Record<string, RallyKind>);
export const isRallyKind = (kind: string | null | undefined) => Object.hasOwn(RALLY_KINDS, kind ?? '');
