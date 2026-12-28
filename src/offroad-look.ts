// How off-road ground looks: small pictures of the surfaces for the menu, and
// the colours of the parts in the 3D view. Both come from the same ground the
// parts are made of. The colours are for the screen only.
import { HILL_TYPES, OFFROAD_TYPES, hasOffroad, isHill, offroadStart } from './geometry/offroad.ts';
import { clamp, offroadColour, offroadColours, offroadGround, offroadTop, STUFF_COLOURS, type Ground, type OffroadSite } from './geometry/offroad-surface.ts';
import { offroadPlace, offroadSite, type OffroadRoad } from './geometry/offroad-site.ts';
import { hillAt } from './geometry/offroad-hill.ts';

// ---- pictures: a stretch of road from above, its slot in the middle, lit from the top left ----
const WIDE = 192, HIGH = 96, STEP = 0.5;
export const PICTURE_SIZE = [WIDE, HIGH] as const;
const kindOf = (type: string) => Object.keys(OFFROAD_TYPES).find((kind) => OFFROAD_TYPES[kind].some(([id]) => id === type))!;
/** Two pairs of logs over a gully: the one surface that is more than a height. */
const logsOver: Ground = (s, v) => {
  const u = Math.abs(v), d = Math.abs(u - 14.5);
  if (u < 5) return [9, 0];
  if (d < 7.6) { const q = (d - 3.8) / 3.8; return [9 + 3 * Math.sqrt(Math.max(0, 1 - q * q)), 0.55 + 0.45 * Math.sign(v)]; }
  return Math.abs(s) < 30 ? [9 - 9 * Math.min(1, (30 - Math.abs(s)) / 12), -1] : [9, 0];
};
/** Draws the picture of a type into `out` (RGBA), some rows at a time. */
export function* drawPicture(type: string, out: Uint8ClampedArray): Generator<void> {
  const kind = kindOf(type), start = offroadStart(kind, type), hill = HILL_TYPES.includes(type);
  const p = { ...start, offroadWave: Math.min(start.offroadWave, 80), offroadStart: 'on', offroadEnd: 'on', offroadRim: 'wall', offroadFall: 0, offroadBetween: 100, offroadRun: 'piece', offroadFree: 0, offroadSlotSlope: 1 };
  const site: OffroadSite = { length: ['cross', 'obst'].includes(kind) ? 110 : 160, half: 40, radius: 0, lanes: () => [0], gutter: 1.6 };
  const ground = type === 'twin' ? logsOver : offroadGround(p, site);
  const row = (j: number) => {
    const high = new Float32Array(WIDE + 1), stuff = new Float32Array(WIDE + 1), v = (HIGH / 2 - j) * STEP;
    for (let i = 0; i <= WIDE; i++) {
      const s = (i - WIDE / 2) * STEP, [z, m] = ground(s, v);
      high[i] = z + (hill && type !== 'twin' ? hillAt({ ...p, offroadHill: 14 }, 110, s + 55) : 0);
      stuff[i] = m;
    }
    return { high, stuff };
  };
  let above = row(-1);
  for (let j = 0; j < HIGH; j++) {
    const here = row(j), slot = Math.abs((HIGH / 2 - j - 0.5) * STEP) < 1.6;
    for (let i = 0; i < WIDE; i++) {
      const z = here.high[i + 1], light = slot ? 1 : clamp(0.95 + (z - here.high[i]) * 0.75 + (z - above.high[i + 1]) * 0.55, 0.35, 1.4);
      const [r, g, b] = slot ? [0.13, 0.14, 0.16] : offroadColour(p, here.stuff[i + 1], light), at = (j * WIDE + i) * 4;
      out[at] = r * 255; out[at + 1] = g * 255; out[at + 2] = b * 255; out[at + 3] = 255;
    }
    above = here;
    yield;
  }
}

const pictures = new Map<string, string>(), waiting: string[] = [], asked = new Set<string>();
let drawing = false;
/** Draws what is waiting, a few milliseconds at a time, so that the page stays quick. */
async function drawWaiting() {
  if (drawing) return;
  drawing = true;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = PICTURE_SIZE;
  const paint = canvas.getContext('2d')!, image = paint.createImageData(WIDE, HIGH);
  for (let type = waiting.shift(); type; type = waiting.shift()) {
    let until = performance.now() + 8;
    for (const _ of drawPicture(type, image.data))
      if (performance.now() > until) { await new Promise((done) => setTimeout(done)); until = performance.now() + 8; }
    paint.putImageData(image, 0, 0);
    pictures.set(type, canvas.toDataURL());
    for (const place of document.querySelectorAll('i[data-offroad-art="' + type + '"]')) place.outerHTML = offroadPicture(type);
  }
  drawing = false;
}
/** The picture of a type as HTML: an empty place at first, filled in as soon as it is drawn. */
export function offroadPicture(type: string): string {
  const known = pictures.get(type);
  if (known) return '<img class="offroad-art" alt="" src="' + known + '">';
  if (type !== 'none' && typeof document !== 'undefined' && !asked.has(type)) { asked.add(type); waiting.push(type); setTimeout(drawWaiting); }
  return '<i class="offroad-art" data-offroad-art="' + type + '" aria-hidden="true"></i>';
}

// ---- the 3D view ----
/** A part as the view has it. */
interface Shown { id: string; role?: string; positions: Float32Array; indices: Uint32Array | Uint16Array }
/** The piece on show, as far as its colours go. */
export type OffroadLook = OffroadRoad & { height: number; readonly [key: string]: unknown };
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const linear = (c: number) => LINEAR[Math.round(clamp(c, 0, 1) * 255)];
const hex = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
/** What of the loose parts lies on the road: this is what can be lifted off it. Pins and caps stay. */
export const liftsOff = (part: { id: string; role?: string }) => part.role === 'offroad' && !/^offroad-(pin|cap)/.test(part.id);
/** One colour for a part, where its corners cannot be coloured. */
export const offroadPlain = (p: OffroadLook, id: string) => (/^offroad-pin/.test(id) ? 0xe5484d : /^offroad-cap/.test(id) ? 0x59616c : offroadColours(p)[/^offroad-(log|rail)/.test(id) ? 1 : 0]);
/**
 * Colours for the corners of a part, red, green and blue from 0 to 1 as three.js wants them; null for a part in
 * one colour. A hill is the road itself: only its ground takes the colours, on corners of its own (`split`).
 */
export function offroadCorners(p: OffroadLook, part: Shown, road: number): { colours: Float32Array; split: Float32Array | null } | null {
  if (!hasOffroad(p)) return null;
  const rises = isHill(p) && part.role === 'road';
  if (!rises && (part.role !== 'offroad' || /^offroad-(pin|cap)/.test(part.id))) return null;
  const site = offroadSite(p), ground = offroadGround(p, site), top = offroadTop(p, site), { positions, indices } = part;
  const wood = /^offroad-(log|rail)/.test(part.id), bank = part.id.startsWith('offroad-bank'), snow = p.offroadKind === 'snow';
  // What crosses the road or lies on it ends at its edge: beside it is plain ground.
  const plain = bank && ['cross', 'obst'].includes(String(p.offroadKind));
  const colour = (x: number, y: number, z: number, out: Float32Array, at: number) => {
    const [s, v] = offroadPlace(site, x, y), up = z - p.height - (rises ? hillAt(p, site.length, s + site.length / 2) : 0);
    const stuff = wood ? 0.7 + 0.3 * Math.sin(s * 0.9 + v * 7) : plain ? 0 : ground(s, clamp(v, -site.half - 200, site.half + 200))[1];
    const light = wood ? 1 : snow ? (bank ? 0.88 : 0.7 + 0.32 * clamp(up / top, 0, 1)) : bank ? 0.92 : 0.8 + 0.26 * clamp(up / top, 0, 1);
    const [r, g, b] = offroadColour(p, stuff, STUFF_COLOURS[stuff] !== undefined && stuff === 9 ? 1 : light);
    out[at] = linear(r); out[at + 1] = linear(g); out[at + 2] = linear(b);
  };
  if (!rises) {
    const colours = new Float32Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) colour(positions[i], positions[i + 1], positions[i + 2], colours, i);
    return { colours, split: null };
  }
  const n = indices.length, split = new Float32Array(n * 3), colours = new Float32Array(n * 3), plainRoad = hex(road).map(linear);
  const clear = site.gutter + 0.3;
  for (let t = 0; t < n; t += 3) {
    for (let k = 0; k < 3; k++) split.set(positions.subarray(indices[t + k] * 3, indices[t + k] * 3 + 3), (t + k) * 3);
    const q = split.subarray(t * 3, t * 3 + 9), nz = (q[3] - q[0]) * (q[7] - q[1]) - (q[4] - q[1]) * (q[6] - q[0]);
    const [s, v] = offroadPlace(site, (q[0] + q[3] + q[6]) / 3, (q[1] + q[4] + q[7]) / 3), lift = p.height + hillAt(p, site.length, s + site.length / 2);
    // The top of the road beside the slots, not its underside, its sides or the slot itself.
    const on = nz > 0 && (q[2] + q[5] + q[8]) / 3 > lift - 1 && site.lanes(s).every((lane) => Math.abs(v - lane) > clear);
    for (let k = 0; k < 9; k += 3) if (on) colour(q[k], q[k + 1], q[k + 2], colours, t * 3 + k); else colours.set(plainRoad, t * 3 + k);
  }
  return { colours, split };
}
