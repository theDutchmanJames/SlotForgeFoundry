// Sets of standard buildings that belong together: race control, stand, pits,
// a bridge and a stall in the same three colours, to save in one go.
import { houseColours, checkHouse, type House } from './house-colours.ts';

export interface BuildingSet {
  id: string;
  name: string;
  note: string;
  /** Ids of standard buildings. */
  buildings: readonly string[];
  house: Pick<House, 'strong' | 'light' | 'dark'> & { use?: Partial<House['use']> };
}
export const BUILDING_SETS: readonly BuildingSet[] = Object.freeze([
  { id: 'club', name: 'Club circuit', note: 'White boards and one strong green on every roof edge, door and strip.', buildings: ['trim-stepped-tower', 'trim-race-office', 'trim-clubhouse', 'trim-grandstand', 'open-pits', 'footbridge', 'stall-kiosk'], house: { strong: 0x1f7049, light: 0xf1ede2, dark: 0x3a4047 } },
  { id: 'classic', name: 'Classic circuit', note: 'Brick and stone as they are, with dark red joinery under slate roofs.', buildings: ['race-control', 'stand', 'pitrow', 'gantry-timber', 'stall-tickets', 'marshal', 'commentary-booth'], house: { strong: 0x8e2f2b, light: 0xefe5cd, dark: 0x454b53, use: { walls: 'texture', trim: 'light', frames: 'texture' } } },
  { id: 'modern', name: 'Modern circuit', note: 'Light walls and blue, for a new pit lane.', buildings: ['race-hq', 'pit-modern', 'stand-covered', 'gantry-lattice', 'press-gallery', 'stall-twin', 'post-box'], house: { strong: 0x1f5fa8, light: 0xeeeff0, dark: 0x2f353c } },
  { id: 'endurance', name: 'Endurance weekend', note: 'Orange and dark grey, from the pits to the paddock.', buildings: ['endurance-pits', 'score-tower', 'paddock-hospitality', 'scaffold-stand', 'finish-bridge', 'camera-tower', 'container-bar'], house: { strong: 0xd96a1d, light: 0xeceae4, dark: 0x343a41, use: { frames: 'texture' } } },
  { id: 'speedway', name: 'Speedway', note: 'Red and white round a steep oval.', buildings: ['speedway-stand', 'speedway-pylon', 'pit-wall', 'starter-tower', 'victory-lane', 'burger-bar'], house: { strong: 0xc2282d, light: 0xf2f0ea, dark: 0x2d3238 } },
  { id: 'hillclimb', name: 'Hill climb', note: 'Bare timber with cream windows and dark green doors.', buildings: ['hillclimb-lodge', 'club-commentary-shed', 'timber-pavilion', 'gantry-timber', 'picnic-pergola', 'bridge-covered', 'car-shelters'], house: { strong: 0x2f4f3a, light: 0xefe6d0, dark: 0x54483c, use: { walls: 'texture', roof: 'texture', trim: 'light', frames: 'texture' } } },
  { id: 'airfield', name: 'Airfield circuit', note: 'Pale walls, sand and field green, on old concrete.', buildings: ['control-tower', 'watch-office', 'curved-hut', 'brick-hut', 'stand-bleachers', 'gantry-half', 'runway-27'], house: { strong: 0x4f6146, light: 0xe5dfcc, dark: 0x4a4f4b, use: { frames: 'texture' } } },
  { id: 'night', name: 'Street race at night', note: 'Glass and dark panels with turquoise.', buildings: ['night-tower', 'night-pit-building', 'night-stand', 'night-hotel-bridge', 'stall-container', 'banner-bridge'], house: { strong: 0x1f8f8c, light: 0xe6e9ea, dark: 0x2a3038 } },
]);
export const buildingSet = (id: string) => BUILDING_SETS.find((s) => s.id === id);
/** A set's three colours and what takes them, as house colours. */
export const setHouse = (s: BuildingSet) => checkHouse({ ...s.house, use: s.house.use });
export const setPaintOf = (s: BuildingSet) => houseColours(setHouse(s));
