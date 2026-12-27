// The themes of the standard buildings: what goes together in one scene. A
// building can be in several.
//
// A new scene is one more entry in BUILDING_THEMES, before 'any'. A building in no
// theme here takes the themes of its group, so a new one needs no line of its
// own; once named under a theme, it is only in those that name it.

export interface BuildingTheme {
  id: string;
  name: string;
  /** Ids of standard buildings. */
  buildings: readonly string[];
}
export const BUILDING_THEMES: readonly BuildingTheme[] = Object.freeze([
  {
    id: 'classic',
    name: 'Classic circuit',
    buildings: [
      'garage', 'classic', 'shed',
      'pitrow', 'pit-tower', 'open-pits', 'open-pits-deck', 'stepped-tower',
      'tower', 'commentary-booth', 'starter-tower', 'race-control', 'timing', 'tower-pyramid', 'booth-column', 'camera-tower', 'press-tower', 'round-tower',
      'marshal', 'marshal-lookout', 'marshal-low', 'marshal-shelter', 'marshal-tall', 'hut-brick', 'hut-first-aid', 'hut-large', 'hut-legs', 'hut-frames', 'hut-tower', 'flag-post',
      'stand', 'stand-raised', 'stand-mini', 'stand-bleachers', 'stand-terrace', 'picnic-pergola', 'benches', 'picnic', 'platform', 'platform-both', 'platform-plain',
      'finish-bridge', 'gantry-timber', 'footbridge', 'tyre-bridge', 'walkway-towers',
      'stall-kiosk', 'stall-tickets', 'billboard', 'hoarding',
      'scrutineering', 'briefing-hall', 'paddock-club', 'podium-pavilion', 'parc-ferme', 'timing-rotunda', 'timber-pavilion', 'score-beacon', 'ticket-office', 'paddock-pavilion', 'car-shelters',
      'hillclimb-lodge', 'weighbridge-office', 'crowd-barriers', 'wall-boards', 'driver-station', 'lap-counter-hut', 'display-garage-two',
      'props-pit', 'props-trackside', 'props-paddock', 'props-braking', 'props-grid', 'props-circuit',
    ],
  },
  {
    id: 'modern',
    name: 'Modern circuit',
    buildings: [
      'container', 'pit-modern', 'pit-building', 'pit-building-behind', 'pit-row-modern', 'pit-boxes', 'pit-wall', 'pit-building-extended',
      'press-gallery', 'race-hq', 'vip', 'crosswalk-tower', 'post-box', 'flag-post',
      'stand', 'stand-covered', 'stand-curved', 'stand-terrace', 'stand-double', 'platform', 'platform-both', 'platform-plain',
      'gantry-lattice', 'gantry-half', 'gantry-sign', 'crosswalk', 'stairs-switchback', 'banner-bridge', 'tyre-bridge',
      'stall-container', 'stall-twin', 'billboard', 'triple-billboard', 'hoarding',
      'tyre-depot', 'recovery-garage', 'score-beacon', 'research-habitat', 'driver-station', 'display-garage', 'car-shelves',
      'crash-test-hall', 'transporter-depot', 'inspection-lane', 'victory-lane',
      'container-bar', 'toilet-cabins', 'floodlight-tower', 'palisade-fence', 'chain-link-fence', 'crowd-barriers', 'wall-concrete',
      'props-pit', 'props-trackside', 'props-paddock', 'props-braking', 'props-garage', 'props-pitcrew', 'props-grid', 'props-scrutineering', 'props-circuit',
    ],
  },
  {
    id: 'village',
    name: 'Village and town',
    buildings: [
      'connected', 'footprint-l', 'footprint-t', 'footprint-court', 'derelict-workshop', 'abandoned-garage', 'classic',
      'corner-house-tower', 'town-hall-clock', 'market-hall-glass', 'turret-villa', 'school-clock-tower', 'town-gate-house', 'coaching-inn', 'clubhouse-over-track', 'hillside-house', 'house-going-up', 'house-new-roof', 'city-hotel', 'city-arcade', 'city-shops-boarded', 'city-gap-stand', 'city-house-over-track', 'corner-shop', 'village-station', 'canal-house', 'watchtower', 'timber-cottage', 'townhouse', 'ruined-townhouse',
      'village-stone-house', 'village-tall-house', 'village-corner-house', 'harbour-cafe', 'village-pub', 'village-front',
      'shutter-cafe', 'advert-shop', 'ivy-cottage', 'banded-townhouse', 'painted-garage', 'row-canal', 'row-hill',
      'auction-hall', 'motor-showroom', 'car-storage-tower', 'display-garage', 'display-garage-two',
      'picket-fence', 'garden-fence', 'woven-fence', 'slat-fence', 'iron-railings',
      'wall-brick', 'wall-bend', 'wall-yard', 'wall-ruined',
      'bridge-suspension', 'bridge-bow', 'benches', 'picnic', 'carport', 'carport-twin',
      'rally-arch-house', 'rally-level-crossing',
      'props-interiors', 'props-architecture', 'props-street',
    ],
  },
  {
    id: 'farm',
    name: 'Farm and country',
    buildings: [
      'connected', 'footprint-u', 'shed', 'farmhouse', 'stable', 'timber-cottage', 'village-stone-house', 'ivy-cottage', 'painted-garage', 'watchtower', 'car-shelters',
      'farm-fence', 'woven-fence', 'wall-dry-stone', 'wall-bend', 'wall-yard', 'wall-boards', 'wall-rock', 'wall-ruined',
      'bridge-covered', 'picnic', 'picnic-pergola', 'rally-stone-wall', 'rally-hunting-tower', 'rally-level-crossing',
    ],
  },
  {
    id: 'rally',
    name: 'Rally',
    buildings: [
      'rally-timing-caravan', 'rally-hunting-tower', 'rally-stone-wall', 'rally-arch-house', 'rally-tunnel-portal', 'rally-rock-gallery', 'rally-rock-cutting', 'rally-level-crossing', 'rally-start-ramp', 'rally-service-tent',
      'hillclimb-lodge', 'parc-ferme', 'timing', 'marshal', 'marshal-shelter', 'gantry-timber', 'bridge-covered',
      'timber-cottage', 'village-stone-house', 'wall-dry-stone', 'wall-bend', 'wall-rock', 'wall-ruined', 'crowd-barriers',
      'props-trackside',
    ],
  },
  {
    id: 'harbour',
    name: 'Harbour',
    buildings: ['container-crane', 'harbour-cafe', 'canal-house', 'engineering-works', 'container', 'container-bar', 'stall-container', 'bridge-bow', 'bridge-suspension', 'rally-tunnel-portal', 'iron-railings', 'palisade-fence', 'wall-concrete'],
  },
  {
    id: 'airfield',
    name: 'Old airfield',
    buildings: [
      'control-tower', 'watch-office', 'curved-hut', 'curved-store', 'brick-hut', 'airfield-hangar', 'runway-27', 'apron-concrete', 'steel-hall-half', 'marshal', 'flag-post', 'picnic', 'crowd-barriers', 'props-paddock',
      'curved-hangar', 'tower', 'briefing-hall', 'shed', 'hut-brick', 'hut-first-aid', 'camera-tower', 'stand-bleachers', 'floodlight-tower', 'chain-link-fence', 'wall-concrete',
    ],
  },
  {
    id: 'works',
    name: 'Steel and works',
    buildings: [
      'steel-hall-bare', 'steel-hall-half', 'steel-workshop', 'pipe-bridge', 'pipe-bridge-old', 'overhead-crane', 'overhead-crane-yard', 'works-fire-escape', 'works-office', 'abandoned-factory', 'factory-ruin', 'steelworks', 'old-brewery', 'power-station', 'goods-warehouse', 'warehouse-row-behind', 'cold-store', 'process-works', 'coal-conveyor', 'gravel-conveyor', 'works-conveyor', 'derelict-workshop', 'wall-brick',
      'mill-chimney', 'boiler-house', 'factory-chimney', 'factory-chimney-square', 'factory-chimney-tall', 'factory-chimney-ruin', 'silos', 'silos-farm', 'storage-tank', 'tank-farm', 'tanks-lying', 'water-tower', 'water-tower-old', 'cooling-tower', 'gasholder', 'gasholder-old',
      'engineering-works', 'container-crane', 'curved-hangar', 'container', 'scrutineering', 'tyre-depot', 'recovery-garage', 'trackside-garage', 'crash-test-hall', 'paint-body-shop', 'car-assembly-hall', 'salvage-yard', 'transporter-depot', 'weighbridge-office', 'inspection-lane', 'car-storage-tower', 'gantry-lattice', 'banner-bridge', 'bridge-bow', 'stairs-switchback', 'floodlight-tower', 'palisade-fence', 'chain-link-fence', 'wall-concrete', 'props-garage', 'props-machinery',
    ],
  },
  {
    id: 'roadside',
    name: 'Roadside',
    buildings: [
      'trackside-garage', 'abandoned-garage', 'classic', 'paddock-diner', 'carhop-diner', 'burger-bar', 'drag-timing-booth', 'drive-in-box-office', 'drive-in-screen', 'motor-court', 'toll-booth',
      'auto-parts-store', 'auction-hall', 'salvage-yard', 'hot-rod-shop', 'paint-body-shop', 'car-wash', 'motor-showroom', 'car-storage-tower',
      'filling-station', 'forecourt-canopy', 'carport', 'carport-twin', 'billboard', 'triple-billboard',
      'props-moving', 'props-machinery',
    ],
  },
  {
    id: 'fair',
    name: 'Funfair and food',
    buildings: [
      'ferris-wheel', 'dodgems', 'carousel-platform', 'doughnut-stall', 'ice-cream-stall', 'burger-bar', 'drinks-stall', 'container-bar', 'toilet-cabins',
      'stall-container', 'stall-twin', 'stall-kiosk', 'stall-tickets', 'benches', 'picnic', 'picnic-pergola', 'crowd-barriers',
      'props-paddock',
    ],
  },
  { id: 'endurance', name: 'Paddock and endurance', buildings: ['paddock-hospitality', 'tyre-tent', 'tyre-tent-closed', 'endurance-pits', 'score-tower', 'scaffold-stand', 'campsite', 'pit-modern', 'pit-building', 'race-control', 'paddock-club', 'rally-service-tent', 'props-paddock', 'props-pitcrew'] },
  {
    id: 'oval',
    name: 'Old banked oval',
    buildings: [
      'oval-banking-wall', 'oval-timing-hut', 'oval-members-stand', 'oval-scoreboard', 'oval-scoreboard-slots', 'club-commentary-shed',
      'garage', 'open-pits', 'timber-pavilion', 'car-shelters', 'stand', 'stand-bleachers', 'stand-raised', 'flag-post', 'benches', 'picnic', 'ticket-office', 'footbridge', 'hut-brick', 'iron-railings',
    ],
  },
  {
    id: 'speedway',
    name: 'Speedway and drag strip',
    buildings: [
      'speedway-stand', 'speedway-pylon', 'speedway-wall', 'dragstrip-start', 'drag-timing-booth', 'hot-rod-shop', 'stand-covered', 'stand-double', 'press-gallery', 'victory-lane', 'gantry-lattice', 'floodlight-tower',
      'pit-wall', 'chain-link-fence', 'crowd-barriers', 'triple-billboard', 'burger-bar', 'drinks-stall', 'toilet-cabins',
    ],
  },
  {
    id: 'club',
    name: 'Club racing',
    buildings: [
      'club-barn-garage', 'club-commentary-shed', 'oval-timing-hut', 'oval-scoreboard', 'oval-scoreboard-slots', 'garage', 'shed', 'painted-garage', 'hut-legs', 'marshal', 'marshal-shelter', 'flag-post', 'stand-mini', 'stall-kiosk',
      'picnic', 'benches', 'farm-fence', 'wall-boards', 'crowd-barriers', 'rally-timing-caravan',
    ],
  },
  {
    id: 'desert',
    name: 'Desert race',
    buildings: [
      'desert-clay-house', 'desert-clay-tower', 'desert-clay-garage', 'desert-motel', 'desert-motel-two', 'desert-diner', 'desert-sign', 'desert-water-tower', 'desert-fuel-stop',
      'motor-court', 'carhop-diner', 'filling-station', 'drive-in-screen', 'salvage-yard', 'flag-post', 'finish-bridge', 'stand-bleachers', 'triple-billboard',
    ],
  },
  {
    id: 'night',
    name: 'Night race in the city',
    buildings: [
      'night-tower', 'night-tower-slim', 'night-hotel-bridge', 'night-stand', 'night-stand-bend', 'night-pit-building',
      'pit-modern', 'pit-row-modern', 'race-hq', 'vip', 'gantry-lattice', 'banner-bridge', 'crosswalk-tower', 'stand-covered', 'stand-curved', 'triple-billboard', 'floodlight-tower', 'pit-wall',
    ],
  },
  {
    id: 'mountain',
    name: 'Mountain pass',
    buildings: [
      'mountain-chalet', 'mountain-viaduct', 'mountain-viaduct-track', 'mountain-avalanche-gallery', 'mountain-gallery-bend', 'mountain-chapel', 'mountain-cable-station', 'mountain-summit-hotel',
      'rally-rock-gallery', 'rally-rock-cutting', 'rally-tunnel-portal', 'wall-rock', 'hillclimb-lodge', 'hillside-house', 'timber-cottage', 'bridge-covered', 'village-stone-house', 'farmhouse',
    ],
  },
  {
    id: 'seaside',
    name: 'Seaside',
    buildings: [
      'seaside-promenade', 'seaside-pier', 'seaside-pier-track', 'seaside-lighthouse', 'seaside-lighthouse-stripe', 'seaside-boathouse', 'seaside-boat-club', 'seaside-beach-huts', 'seaside-beach-huts-plain',
      'harbour-cafe', 'ice-cream-stall', 'doughnut-stall', 'ferris-wheel', 'carousel-platform', 'dodgems', 'city-hotel', 'benches',
    ],
  },
  { id: 'any', name: 'Suits any scene', buildings: ['fit-test', 'props-shapes', 'props-slotcars'] },
]);
/** The themes of a building not named above, by its group. */
export const GROUP_THEMES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'Start shapes': ['any'],
  'Pit buildings': ['classic', 'modern'],
  'Towers and offices': ['classic'],
  'Marshal posts': ['classic'],
  'Stands and spectators': ['classic', 'modern'],
  'Over the track': ['modern'],
  'Stalls and signs': ['modern', 'fair'],
  'Circuit buildings': ['classic'],
  'Old airfield': ['airfield'],
  'Steel and works': ['works'],
  Industry: ['works'],
  'Town buildings': ['village'],
  'Ovals, drag strips and club racing': ['oval', 'speedway', 'club'],
  Desert: ['desert'],
  'Night race in the city': ['night'],
  'Mountain pass': ['mountain'],
  Seaside: ['seaside'],
  'In one strong colour': ['modern', 'classic'],
  Village: ['village'],
  Farm: ['farm'],
  'Fences and gates': ['village'],
  Fanzone: ['fair'],
  'Paddock and endurance': ['endurance', 'modern'],
  'Car buildings': ['roadside'],
  Walls: ['village', 'farm'],
  Rally: ['rally'],
  Harbour: ['harbour'],
  Props: ['any'],
});

const NAMED = new Map<string, string[]>();
for (const t of BUILDING_THEMES) for (const id of t.buildings) NAMED.set(id, [...(NAMED.get(id) ?? []), t.id]);
/** The themes a standard building is in: always one at least, also in a group not known here. */
export const themesOf = (id: string, group: string): readonly string[] => NAMED.get(id) ?? GROUP_THEMES[group] ?? ['any'];
export const buildingThemeName = (id: string) => BUILDING_THEMES.find((t) => t.id === id)?.name ?? '';
