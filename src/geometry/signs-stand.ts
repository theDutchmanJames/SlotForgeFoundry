// Signs of the user's own words along the front and the back wall of a
// grandstand, evenly spread, one or up to twelve: boards of signs-face.ts glued
// on by their backs. The wall is left flat behind each. Under a canopy they
// hang between its posts; round a bend there is one on a straight section.
import { standFacets } from './bent-stand.ts';
import { frontWall, standDepth, standHeight, STAND, postPlaces, tiers, type Grandstand } from './grandstand.ts';
import { checkSign, signDeep, signSolid, RIMS, SIGN_COLOURS, SIGN_SHAPES, type SignLook } from './signs-face.ts';
import { STAND_SIGN_LETTERS } from './signs-stand-settings.ts';
import { detailScale } from './thickness.ts';
import type { BendCurve } from './facets.ts';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { Tools } from './plain-kind.ts';
import type { Tools as WallTools } from './wall-room.ts';
import type { Vec2 } from '../types.ts';

export const STAND_SIGN_MOST = 12;
type Wall = 'front' | 'back';
const WALLS: readonly Wall[] = ['front', 'back'];
const textsOf = (g: Grandstand, wall: Wall) => (wall === 'front' ? g.frontSigns : g.backSigns).split('/').map((t) => t.trim()).filter(Boolean);
export const hasStandSigns = (g: Pick<Grandstand, 'frontSigns' | 'backSigns'>) => g.frontSigns !== '' || g.backSigns !== '';
const lookOf = (g: Grandstand): SignLook => ({ shape: g.signShape, board: g.signBoard, letters: g.signLetters, rim: g.signRim, rimColour: g.signRimColour });

/** How far off the wall their backs are: at the smallest scales the tabs that join two sections come through it a little. */
const gap = () => Math.max(0, (STAND.tab[0] - STAND.shell) / 2) + (STAND.tab[0] > STAND.shell ? 0.02 : 0);
interface Spot { text: string; /** Its section round a bend. */ k: number; x: number; z: number }
/** Where the signs of a wall are, their middles along the front (or their section) and their height; and where the wall's face is. */
function spots(g: Grandstand, wall: Wall): { y: number; list: Spot[] } {
  const texts = textsOf(g, wall), n = texts.length, k = detailScale(), w = g.signWide, front = wall === 'front', two = g.upperTier ? tiers(g) : null, T = !front && two ? two.upper : g, y = front ? -gap() : (two ? two.behind : 0) + standDepth(T) + gap();
  // Under the top of the wall, or in the middle of the low one in front.
  const top = front ? g.raised + frontWall(g) : standHeight(g), taken = front ? 0 : Math.max(2 * k, g.railings ? STAND.rail.glue + k : 0, g.title && g.roof !== 'canopy' && g.cover === 'none' ? Math.min(10 * k, 0.6 * g.backHeight) + k : 0), foot = T.raised, room = top - taken - foot - (front ? 0 : k);
  const z = front ? foot + frontWall(g) / 2 : top - taken - g.signHigh / 2, F = g.curve ? standFacets(g as Grandstand & { curve: BendCurve }) : null, what = 'the ' + wall + ' wall';
  const fail = (why: string): never => { throw Error('The signs on ' + what + ' of the stand ' + why); };
  if (!n) return { y, list: [] };
  if (g.signHigh > room) fail('are too high for it: make them at most ' + Math.max(0, Math.floor(room * 10) / 10) + ' mm high, or make the ' + (front ? 'front row' : 'back wall') + ' higher.');
  const post = front && g.roof === 'canopy' ? 3 * STAND.post + 1 : 0, few = (most: number) => fail('are ' + n + ', and there is room for ' + (most ? 'at most ' + most : 'none') + ': write fewer' + (most ? ', or make them narrower.' : ', or make the stand longer.')), narrow = (most: number) => fail('are too wide: make them at most ' + Math.max(0, Math.floor(most)) + ' mm wide' + (F ? ', or give the bend a larger radius.' : n > 1 ? ', or write fewer.' : ', or make the stand longer.'));
  if (F) {
    if (n > F.n) fail('are ' + n + ', and this bend has ' + F.n + ' straight ' + (F.n > 1 ? 'sections' : 'section') + ' with room for one on each: write fewer.');
    const free = F.least(y, y + (front ? -1 : 1) * signDeep()) - 2 * k - post;
    if (w > free) narrow(free);
    return { y, list: texts.map((text, i) => ({ text, k: Math.floor(((front ? i : n - 1 - i) + 0.5) * (F.n / n)), x: 0, z })) };
  }
  const at = post ? postPlaces(g) : [0, g.length], bays = at.slice(1).map((b, i): Vec2 => [at[i], b]);
  if (post) {
    if (n > bays.length) few(bays.length);
    const mine = texts.map((_, i) => bays[Math.floor((i + 0.5) * (bays.length / n))]), free = Math.min(...mine.map(([a, b]) => b - a)) - STAND.post - 1;
    if (w > free) fail('are too wide to hang between the posts of the canopy: make them at most ' + Math.max(0, Math.floor(free)) + ' mm wide.');
    return { y, list: texts.map((text, i) => ({ text, k: 0, x: (mine[i][0] + mine[i][1]) / 2, z })) };
  }
  const slot = g.length / n;
  if (w + 3 * k > slot) narrow(slot - 3 * k);
  return { y, list: texts.map((text, i) => ({ text, k: 0, x: ((front ? i : n - 1 - i) + 0.5) * slot, z })) };
}

export function checkStandSigns(g: Grandstand) {
  if (!hasStandSigns(g)) return;
  for (const [v, list, what] of [[g.signShape, SIGN_SHAPES, 'the shape of the signs'], [g.signBoard, SIGN_COLOURS, 'the colour of the signs'], [g.signLetters, [['auto', ''], ...SIGN_COLOURS], 'the colour of the letters'], [g.signRim, RIMS, 'the rim of the signs'], [g.signRimColour, [['letters', ''], ['board', ''], ...SIGN_COLOURS], 'the colour of the rim']] as [string, [string, string][], string][])
    if (!list.some(([id]) => id === v)) throw Error('Choose ' + what + ' from the list.');
  if (g.build === 'frames') throw Error('Signs need a wall to hang on: choose A stepped shell for the stand, or leave the signs empty.');
  for (const wall of WALLS) {
    const texts = textsOf(g, wall), name = 'A sign on the ' + wall + ' wall';
    if (!texts.length) continue;
    if (texts.length > STAND_SIGN_MOST) throw Error('There is room for at most ' + STAND_SIGN_MOST + ' signs on the ' + wall + ' wall of the stand: write fewer.');
    if (wall === 'front' && g.fence !== 'none') throw Error('The posts of the catch fence stand in front of the signs on the front wall: put the signs on the back wall, or take the fence off.');
    if (wall === 'back' && g.cover !== 'none') throw Error('The ribs of the large curved roof stand in front of the signs on the back wall: put the signs on the front wall, or choose another roof.');
    for (const t of texts) checkSign(lookOf(g), g.signWide, g.signHigh, t, name);
    spots(g, wall);
  }
}
/** What the setting keeps: the words with one slash between two. */
export function tidySigns(v: unknown): string {
  if (typeof v !== 'string') throw Error('The signs on the stand are words, with a slash (/) between two signs.');
  if (v.length > STAND_SIGN_LETTERS) throw Error('The signs of one wall have at most ' + STAND_SIGN_LETTERS + ' letters together: write less.');
  return v.split('/').map((t) => t.trim()).filter(Boolean).join(' / ');
}
/** How far they reach out past the front and the back. */
export const signReach = (g: Grandstand): Vec2 => [g.frontSigns ? signDeep() + gap() : 0, g.backSigns ? signDeep() + gap() : 0];
/** Whether the wall is left flat there, for a sign: a panel sunk in it from x to x and z to z, z from the foot of the wall. A stand of two tiers asks for each. */
export function underSign(g: Grandstand, front: boolean, k: number, [x0, x1]: Vec2, [z0, z1]: Vec2): boolean {
  if (!(front ? g.frontSigns : g.backSigns)) return false;
  const w = g.signWide / 2, h = g.signHigh / 2;
  return spots(g, front ? 'front' : 'back').list.some((s) => s.k === k && s.x + w > x0 && s.x - w < x1 && s.z - g.raised + h > z0 && s.z - g.raised - h < z1);
}
export const standSignLayout = (g: Grandstand): KitPartInfo[] => WALLS.flatMap((wall) => { const n = textsOf(g, wall).length; return Array.from({ length: n }, (_, i) => ({ id: 'standsign-' + wall + '-' + (i + 1), name: 'Sign on the ' + wall + ' wall' + (n > 1 ? ' ' + (i + 1) + ' of ' + n : ''), role: 'wall' })); });
/** Their parts as standSignLayout() has them, built where they stand. */
export function buildStandSigns(T: Tools, g: Grandstand): Omit<KitPart, 'id' | 'name' | 'role'>[] {
  const F = g.curve ? standFacets(g as Grandstand & { curve: BendCurve }) : null;
  return WALLS.flatMap((wall) => {
    const front = wall === 'front', { y, list } = spots(g, wall);
    return list.map((s) => {
      const flat = signSolid(T as unknown as WallTools, lookOf(g), { x: 0, z: s.z, w: g.signWide, h: g.signHigh, y: 0, text: s.text }, 'A sign on the ' + wall + ' wall'), solid = T.own((front ? flat : T.own(flat.rotate([0, 0, 180]))).translate([s.x, y, 0]));
      const piece: Omit<KitPart, 'id' | 'name' | 'role'> = { solid, outward: [0, front ? -1 : 1, 0], apart: [0, front ? -26 : 26, 0] };
      return F ? F.sectionPart(T.own, piece, s.k) : piece;
    });
  });
}
