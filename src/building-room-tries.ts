// Where the Buildings page tries a new cable exit, air slots, a place for a
// device or places for cars, the best first: the page keeps the first that fits.
import { desertTries } from './building-desert-tries.ts';
import { mountainTries } from './building-mountain-tries.ts';
import { trimTries } from './building-trim-tries.ts';
import { paddockTries } from './building-paddock-tries.ts';
import { signTries } from './building-sign-tries.ts';
// any: a building as the page has it.
type Any = any;
const WALLS = ['back', 'left', 'right', 'front'];
/** Along a wall or a floor: the middle first, then outwards. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9];

export function roomTries(b: Any, type: string): Any[] {
  const k = 32 / (b.scale ?? 32), long = (wall: string) => (wall === 'front' || wall === 'back' ? b.width : b.depth), out: Any[] = [];
  if (type === 'cable') for (const wall of WALLS) for (const q of ALONG) for (const cableWide of [10, 6]) out.push({ type, wall, at: Math.round(long(wall) * q), x: Math.round(b.width / 2), y: Math.round(b.depth / 2), cableWide, cableHigh: Math.round(cableWide * 0.7) });
  if (type === 'vents')
    for (const [columns, rows] of [[3, 5], [2, 4], [1, 4], [1, 2]]) for (const wall of WALLS) for (const q of ALONG) for (const up of [0.65, 0.4, 0.15])
      out.push({ type, wall, columns, rows, at: Math.round(long(wall) * q), above: Math.round(Math.max(2 * k, Math.min(b.height * up, b.height - (rows * 4.6 + 6) * k))), x: Math.round(b.width / 2), y: Math.round(b.depth * (b.roof === 'flat' || b.roof === 'slope' ? 0.5 : 0.25)) });
  if (type === 'device')
    for (const [deviceLong, deviceWide, deviceHigh] of [[60, 35, 25], [40, 25, 15], [25, 15, 10]]) for (const y of [0.5, 0.65, 0.35]) for (const x of [0.5, 0.35, 0.65]) out.push({ type, deviceLong, deviceWide, deviceHigh, x: Math.round(b.width * x), y: Math.round(b.depth * y) });
  if (type === 'cars')
    // As many as fit side by side, with the front wall as it is where it has doors or windows of its own.
    for (const front of ['glazed', 'wall']) for (const [carLong, carWide, carHigh] of [[155, 72, 48], [145, 64, 42], [130, 58, 40]]) for (let n = 10; n > 0; n--) for (const faces of ['front', 'left'])
      if (n * carWide * k < Math.max(b.width, b.depth)) out.push({ type, places: String(n), faces, front, carLong: Math.round(carLong * k), carWide: Math.round(carWide * k), carHigh: Math.round(carHigh * k), x: b.width / 2, y: b.depth / 2 });
  out.push(...paddockTries(b, type), ...desertTries(b, type), ...mountainTries(b, type), ...trimTries(b, type), ...signTries(b, type));
  return out;
}
