// More props, after the Scaleform library's accessories: the garage, the pit
// lane, the grid, the marshals, scrutineering, slot-car racing, the race
// weekend, rooms, buildings and the street. Their names and sizes at 1:32, in
// mm: x across the front, y back from it, z up. How they are drawn is in
// props-circuit, props-workshop and props-street.ts; the plain shapes are here.
import type { kitShapes } from './kit-shapes.ts';
import type { Manifold, Own, Vec2, Wasm } from '../types.ts';

/** The [z, x] turn that lays a part to print. */
export type PropPose = number[];
/**
 * What a prop is built with (see propParts in props.ts): its size W, D, H, the
 * kit's shapes, and `add`, which keeps a part with the turn that lays it to print.
 */
export interface PropContext {
  W: number;
  D: number;
  H: number;
  box: ReturnType<typeof kitShapes>['box'];
  sweep: ReturnType<typeof kitShapes>['sweep'];
  turned: (pts: Vec2[], cx?: number, cy?: number) => Manifold;
  minus: (a: Manifold, ...cuts: Manifold[]) => Manifold;
  union: (...bits: Manifold[]) => Manifold;
  add: (key: string, name: string, solid: Manifold, pose?: PropPose) => unknown;
  own: Own;
  wasm: Wasm;
  onBack: PropPose;
  name: string;
}

/** The props, with their group and size [width, depth, height]. */
export const MORE_PROPS = Object.freeze([
  // The garage.
  { id: 'vise', name: 'Bench vise', group: 'Garage', size: [10, 8, 8] },
  { id: 'oil-drain', name: 'Oil drain', group: 'Garage', size: [12, 12, 26] },
  { id: 'engine-stand', name: 'Engine on a stand', group: 'Garage', size: [14, 10, 20] },
  { id: 'compressor', name: 'Air compressor', group: 'Garage', size: [18, 9, 16] },
  { id: 'balancer', name: 'Wheel balancer', group: 'Garage', size: [12, 12, 22] },
  { id: 'press', name: 'Hydraulic press', group: 'Garage', size: [16, 8, 30] },
  { id: 'car-lift', name: 'Two-post lift', group: 'Garage', size: [56, 6, 56] },
  // The pit lane.
  { id: 'quick-jack', name: 'Quick jack', group: 'Pit lane', size: [8, 30, 9] },
  { id: 'bottle-cart', name: 'Bottle cart', group: 'Pit lane', size: [12, 10, 30] },
  { id: 'cooling-fan', name: 'Cooling fan', group: 'Pit lane', size: [16, 8, 22] },
  { id: 'hose-reel', name: 'Hose reel', group: 'Pit lane', size: [14, 8, 16] },
  { id: 'tyre-warmer', name: 'Tyre in its warmer', group: 'Pit lane', size: [19, 19, 7] },
  { id: 'wheel-gun', name: 'Wheel gun', group: 'Pit lane', size: [6, 4, 14] },
  // The grid.
  { id: 'lollipop', name: 'Lollipop board', group: 'Grid', size: [12, 8, 40] },
  { id: 'starter-stand', name: 'Starter’s rostrum', group: 'Grid', size: [16, 12, 34] },
  { id: 'wing-stand', name: 'Spare wings on a stand', group: 'Grid', size: [24, 8, 20] },
  { id: 'helmet', name: 'Helmet on a stand', group: 'Grid', size: [8, 8, 16] },
  // The marshals.
  { id: 'light-panel', name: 'Marshal light panel', group: 'Marshals', size: [16, 8, 30] },
  { id: 'tv-camera', name: 'TV camera on a tripod', group: 'Marshals', size: [6, 14, 22] },
  { id: 'tow-dolly', name: 'Tow dolly', group: 'Marshals', size: [20, 12, 6] },
  { id: 'spill-bin', name: 'Spill kit bin', group: 'Marshals', size: [12, 10, 14] },
  // Scrutineering.
  { id: 'width-arch', name: 'Width gauge arch', group: 'Scrutineering', size: [50, 6, 30] },
  { id: 'height-sled', name: 'Ride height sled', group: 'Scrutineering', size: [20, 8, 4] },
  { id: 'pyrometer', name: 'Pyrometer case', group: 'Scrutineering', size: [10, 6, 8] },
  { id: 'sample-bench', name: 'Fuel sample bench', group: 'Scrutineering', size: [24, 10, 19] },
  { id: 'alignment', name: 'Wheel alignment stand', group: 'Scrutineering', size: [8, 8, 20] },
  // Slot-car racing.
  { id: 'controllers', name: 'Hand controllers', group: 'Slot cars', size: [12, 4, 10] },
  { id: 'power-supply', name: 'Power supply', group: 'Slot cars', size: [14, 10, 8] },
  { id: 'tyre-truer', name: 'Tyre truer', group: 'Slot cars', size: [12, 8, 10] },
  { id: 'setup-board', name: 'Setup board', group: 'Slot cars', size: [24, 14, 3] },
  { id: 'pinion-puller', name: 'Pinion puller', group: 'Slot cars', size: [6, 6, 8] },
  { id: 'pit-case', name: 'Pit box', group: 'Slot cars', size: [16, 10, 10] },
  // The circuit and the race weekend.
  { id: 'flag-rack', name: 'Flag rack', group: 'Circuit', size: [16, 6, 24] },
  { id: 'pa-speaker', name: 'PA speaker on a pole', group: 'Circuit', size: [10, 8, 34] },
  { id: 'trophy', name: 'Trophy', group: 'Paddock', size: [8, 8, 12] },
  { id: 'jerry-can', name: 'Jerry can', group: 'Paddock', size: [10, 4, 12] },
  // Inside.
  { id: 'chair', name: 'Chair', group: 'Interiors', size: [8, 8, 14] },
  { id: 'shelves', name: 'Shelves', group: 'Interiors', size: [20, 6, 30] },
  { id: 'fireplace', name: 'Fireplace', group: 'Interiors', size: [20, 8, 18] },
  { id: 'seat', name: 'Bench seat', group: 'Interiors', size: [30, 8, 8] },
  // Architecture.
  { id: 'picket-fence', name: 'Picket fence', group: 'Architecture', size: [40, 2, 14] },
  { id: 'column', name: 'Column', group: 'Architecture', size: [10, 10, 40] },
  { id: 'buttress', name: 'Stepped buttress', group: 'Architecture', size: [8, 16, 30] },
  { id: 'arch', name: 'Arch', group: 'Architecture', size: [30, 6, 30] },
  { id: 'chimney-pot', name: 'Chimney pot', group: 'Architecture', size: [6, 6, 10] },
  { id: 'battlement', name: 'Battlement', group: 'Architecture', size: [40, 4, 14] },
  { id: 'roof-vent', name: 'Roof vent', group: 'Architecture', size: [8, 8, 10] },
  { id: 'water-tank', name: 'Water tank', group: 'Architecture', size: [16, 16, 30] },
  { id: 'scifi-pillar', name: 'Sci-fi pillar', group: 'Architecture', size: [10, 10, 36] },
  // The street.
  { id: 'retaining-wall', name: 'Retaining wall', group: 'Street', size: [40, 8, 16] },
  { id: 'railing', name: 'Railing', group: 'Street', size: [40, 2, 14] },
  { id: 'gate', name: 'Gate', group: 'Street', size: [30, 2, 16] },
  { id: 'street-lamp', name: 'Street lamp', group: 'Street', size: [14, 8, 56] },
  { id: 'barrel', name: 'Barrel', group: 'Street', size: [14, 14, 18] },
  { id: 'planter', name: 'Planter', group: 'Street', size: [24, 10, 12] },
  { id: 'ruined-wall', name: 'Ruined wall', group: 'Street', size: [40, 4, 20] },
  { id: 'nameplate', name: 'Name plate', group: 'Street', size: [20, 2, 8] },
  // Shapes, to build with.
  { id: 'shape-block', name: 'Block', group: 'Shapes', size: [20, 20, 20] },
  { id: 'shape-cylinder', name: 'Cylinder', group: 'Shapes', size: [20, 20, 20] },
  { id: 'shape-cone', name: 'Cone', group: 'Shapes', size: [20, 20, 20] },
  { id: 'shape-dome', name: 'Dome', group: 'Shapes', size: [20, 20, 10] },
  { id: 'shape-vault', name: 'Vault', group: 'Shapes', size: [20, 20, 10] },
  { id: 'shape-wedge', name: 'Wedge', group: 'Shapes', size: [20, 20, 10] },
  // For scale.
  // The circuit.
  { id: 'trestle', name: 'Trestle', group: 'Circuit', size: [30, 10, 20] },
  { id: 'ladder', name: 'Ladder', group: 'Circuit', size: [10, 2, 50] },
  { id: 'steps', name: 'Flight of steps', group: 'Circuit', size: [10, 24, 20] },
  { id: 'circuit-clock', name: 'Circuit clock', group: 'Circuit', size: [14, 8, 40] },
  { id: 'sign-board', name: 'Sign board', group: 'Circuit', size: [30, 3, 20] },
  { id: 'pit-wall', name: 'Pit wall section', group: 'Circuit', size: [40, 8, 20] },
  { id: 'crash-barrier', name: 'Crash barrier', group: 'Circuit', size: [40, 6, 10] },
  { id: 'tyre-wall', name: 'Tyre wall', group: 'Circuit', size: [40, 10, 18] },
  { id: 'catch-fence', name: 'Catch fence', group: 'Circuit', size: [40, 4, 40] },
  { id: 'pylon', name: 'Position pylon', group: 'Circuit', size: [12, 8, 50] },
  { id: 'tyre-rack', name: 'Tyre rack', group: 'Pit lane', size: [24, 10, 20] },
  { id: 'pit-perch', name: 'Pit wall stand', group: 'Pit lane', size: [20, 14, 30] },
  // Moving parts.
  { id: 'boom-gate', name: 'Boom gate', group: 'Moving parts', size: [50, 6, 14] },
  { id: 'drag-tree', name: 'Drag strip start lights', group: 'Moving parts', size: [12, 8, 56] },
  { id: 'poster-frame', name: 'Poster frame', group: 'Moving parts', size: [40, 4, 38] },
  // Machinery.
  { id: 'tunnel-fan', name: 'Wind tunnel fan', group: 'Machinery', size: [24, 8, 30] },
  { id: 'gantry-crane', name: 'Gantry crane', group: 'Machinery', size: [56, 10, 40] },
  { id: 'turntable', name: 'Showroom turntable', group: 'Machinery', size: [56, 56, 3] },
  { id: 'wash-gantry', name: 'Car wash brushes', group: 'Machinery', size: [40, 8, 30] },
  { id: 'monorail', name: 'Assembly line monorail', group: 'Machinery', size: [56, 8, 36] },
  { id: 'impact-block', name: 'Crash test block', group: 'Machinery', size: [30, 10, 20] },
  { id: 'spray-arch', name: 'Spray booth light arch', group: 'Machinery', size: [40, 6, 32] },
  { id: 'speaker-post', name: 'Drive-in speaker post', group: 'Machinery', size: [12, 8, 16] },
  { id: 'wheel-stop', name: 'Wheel stop', group: 'Machinery', size: [56, 5, 4] },
  { id: 'roller-bed', name: 'Brake test rollers', group: 'Machinery', size: [24, 16, 6] },
]);
/** The props of several parts, and what each part is called. */
export const MORE_PARTS = Object.freeze({
  lollipop: ['board', 'foot'],
  'starter-stand': ['rostrum', 'flag'],
  'light-panel': ['panel', 'foot'],
  'pa-speaker': ['speaker', 'foot'],
  'street-lamp': ['lamp', 'foot'],
  'circuit-clock': ['clock', 'foot'],
  pylon: ['pylon', 'foot'],
  'boom-gate': ['post', 'boom', 'pin'],
  'drag-tree': ['lights', 'foot'],
  'poster-frame': ['back', 'front', 'insert'],
  'wash-gantry': ['portal', 'brush-1', 'brush-2'],
  'speaker-post': ['post', 'foot'],
});

/** Builds one of the plain shapes to build with; false for any other prop (props-circuit, -workshop and -street.ts). */
export function buildShape(type: string, ctx: PropContext) {
  const { W, D, H, box, sweep, turned, add, name } = ctx;
  // A profile seen from the front [x, z], swept back; and one seen from the side [y, z], swept across.
  const front = (pts: Vec2[]) => sweep(pts, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], 0, D);
  const side = (pts: Vec2[]) => sweep(pts, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], 0, W);
  switch (type) {
    case 'shape-block':
      add('', name, box(0, 0, 0, W, D, H));
      return true;
    case 'shape-cylinder':
      add('', name, turned([[0, 0], [W / 2, 0], [W / 2, H], [0, H]]));
      return true;
    case 'shape-cone':
      add('', name, turned([[0, 0], [W / 2, 0], [0, H]]));
      return true;
    case 'shape-dome':
      add('', name, turned([[0, 0], ...Array.from({ length: 13 }, (_, k): Vec2 => [(W / 2) * Math.cos((Math.PI / 2) * (k / 12)), H * Math.sin((Math.PI / 2) * (k / 12))])]));
      return true;
    case 'shape-vault':
      // Half a cylinder lying along y, its curve up: it stands to print.
      add('', name, front([[0, 0], ...Array.from({ length: 17 }, (_, k): Vec2 => [W / 2 + (W / 2) * Math.cos(Math.PI * (k / 16)), H * Math.sin(Math.PI * (k / 16))]).reverse()]));
      return true;
    case 'shape-wedge':
      add('', name, side([[0, 0], [D, 0], [D, H]]));
      return true;
    default:
      return false;
  }
}
