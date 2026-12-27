// Dressing a whole building at once, and places for what is put on its walls:
// shutters, window boxes and awnings on every window where they fit, and a
// first place for a painted advert, a climbing plant or rows of brick. No DOM.
import { AWNING, WALLS, storeySuffix, validateBuilding, wallSpots } from './geometry/building.ts';
import type { BrickBand } from './geometry/brick-bands.ts';
import { NEW_CLIMBER } from './geometry/climbers.ts';
import { ADVERTS, NEW_ADVERT } from './geometry/painted-adverts.ts';

// any: a building as the page has it, checked by validateBuilding().
type Edited = any;
/** What every window can be given at once, or be rid of. */
export const DRESSINGS = Object.freeze([
  ['open', 'Shutters, open'],
  ['closed', 'Shutters, closed'],
  ['box', 'Window boxes'],
  ['sloping', 'Sloping awnings'],
  ['round', 'Rounded awnings'],
  ['noShutters', 'No shutters'],
  ['noBox', 'No window boxes'],
  ['noAwning', 'No awnings'],
] as const);
export interface DressLook {
  shutterStyle?: string;
  shutterColour?: string;
  boxColour?: string;
  flowers?: string;
  reach?: number;
}
/** What one window gets of it. */
export function dressing(what: string, look: DressLook = {}): Edited {
  const shutters = { shutters: true, shutterStyle: look.shutterStyle, shutterColour: look.shutterColour };
  if (what === 'open') return { ...shutters, shut: false };
  if (what === 'closed') return { ...shutters, shut: true };
  if (what === 'box') return { boxed: true, boxColour: look.boxColour, flowers: look.flowers };
  if (what === 'sloping' || what === 'round') return { awning: look.reach ?? AWNING.usual, awningShape: what === 'round' ? 'round' : undefined };
  if (what === 'noShutters') return { shutters: false, shut: false };
  if (what === 'noBox') return { boxed: false };
  return { awning: 0 };
}
/**
 * Every window of a storey, one of its walls or the whole building dressed;
 * each on its own, so one without room stays as it is and is counted, with
 * the reason of the first.
 */
export function dressWindows(b: Edited, where: { storey?: number; wall?: string }, what: string, look: DressLook = {}): { building: Edited; done: number; left: number; why: string } {
  let building = validateBuilding(b) as Edited, done = 0, left = 0, why = '';
  // An awning takes the place of a lintel.
  const give = dressing(what, look), tries = give.awning ? [give, { ...give, lintel: false }] : [give];
  for (let k = 0; k <= building.upper.length; k++) {
    if (where.storey !== undefined && k !== where.storey) continue;
    const many = (k ? building.upper[k - 1] : building).openings.length;
    for (let i = 0; i < many; i++) {
      const s = k ? building.upper[k - 1] : building, o = s.openings[i];
      if (o.type !== 'window' || (where.wall && o.wall !== where.wall)) continue;
      let refused = '';
      for (const more of tries) {
        const openings = s.openings.map((q: Edited, j: number) => (j === i ? { ...q, ...more } : q));
        try {
          building = validateBuilding(k ? { ...building, upper: building.upper.map((u: Edited, j: number) => (j === k - 1 ? { ...u, openings } : u)) } : { ...building, openings });
          refused = '';
          break;
        } catch (error) {
          refused = (error as Error).message;
        }
      }
      if (!refused) done++;
      else left++, (why ||= refused);
    }
  }
  return { building, done, left, why };
}

const round = (v: number) => Math.round(v * 2) / 2;
const withList = (b: Edited, k: number, key: string, item: unknown) => {
  const s = k ? b.upper[k - 1] : b, list = [...(s[key] ?? []), item];
  return validateBuilding(k ? { ...b, upper: b.upper.map((u: Edited, j: number) => (j === k - 1 ? { ...u, [key]: list } : u)) } : { ...b, [key]: list }) as Edited;
};
/** The free rectangles of a wall, [u0, z0, u1, z1], each as large as it can be. */
export function freeRooms(L: number, H: number, taken: readonly (readonly number[])[], gap: number): number[][] {
  const boxes = taken.map(([a, b, c, d]) => [a - gap, b - gap, c + gap, d + gap]);
  const cuts = [...new Set([gap, L - gap, ...boxes.flatMap(([a, , c]) => [a, c])])].filter((u) => u >= gap && u <= L - gap).sort((p, q) => p - q), out: number[][] = [];
  cuts.forEach((u0, i) => {
    for (const u1 of cuts.slice(i + 1)) {
      let z = gap;
      for (const [, a, , c] of [...boxes.filter(([a, , c]) => a < u1 - 1e-6 && c > u0 + 1e-6).sort((p, q) => p[1] - q[1]), [0, H - gap, 0, H]]) {
        if (a - z > 0) out.push([u0, z, u1, a]);
        z = Math.max(z, c);
      }
    }
  });
  return out;
}
/** A first painted advert, in the largest free part of the wall asked for, or else of another; throws when there is none. */
export function addAdvert(b: Edited, k: number, walls: readonly string[]): Edited {
  const ds = 32 / (b.scale ?? 32);
  let why = '';
  if (((k ? b.upper[k - 1] : b).adverts ?? []).length >= ADVERTS.most) throw Error('A storey has at most ' + ADVERTS.most + ' painted adverts' + storeySuffix(b, k) + '.');
  for (const wall of walls) {
    if (b.leaveOut?.includes(wall)) continue;
    const { length: L, height: H, taken } = wallSpots(b, k, wall);
    const fits = freeRooms(L, H, taken, 3 * ds).map(([u0, z0, u1, z1]) => {
      // A sign of a likely shape, in the middle of the room there is, high up.
      const w = Math.min(u1 - u0, (z1 - z0) * 2.6, 170 * ds), h = Math.min(z1 - z0, w * 0.85), mid = (u0 + u1) / 2;
      return { w, h, start: round(mid - w / 2 + 0.25), end: round(mid + w / 2 - 0.25), from: round(z1 - h + 0.25), to: round(z1 - 0.25) };
    }).filter(({ w, h }) => w >= 16 * ds && h >= 9 * ds).sort((p, q) => q.w * q.h - p.w * p.h);
    for (const { start, end, from, to } of fits.slice(0, 4))
      for (const lines of [NEW_ADVERT.lines, ['GARAGE'], ['TEA']]) {
        try {
          return withList(b, k, 'adverts', { ...NEW_ADVERT, lines: [...lines], wall, start, end, from, to });
        } catch (error) {
          why ||= (error as Error).message;
        }
      }
  }
  // Refused for what the walls are made of, not for want of room.
  if (/solid|flat wall|container/.test(why)) throw Error(why);
  throw Error('There is no room for a painted advert on ' + (walls.length > 1 ? 'the walls' : 'the ' + walls[0] + ' wall') + storeySuffix(b, k) + ': take a window out, or choose another ' + (walls.length > 1 ? 'storey' : 'wall') + '.');
}
/** A first climbing plant, where it covers most wall and least of the windows. */
export function addClimber(b: Edited, walls: readonly string[]): Edited {
  let why = '';
  const grown: Edited[] = b.climbers ?? [];
  // A wall that is half free, or else any with some room.
  for (const [wall, least] of [0.5, 0].flatMap((share) => walls.map((w) => [w, share] as const))) {
    if (b.leaveOut?.includes(wall)) continue;
    const { length: L, height: H, taken } = wallSpots(b, 0, wall), width = round(Math.max(4, L * 0.5) - 0.25), ds = 32 / (b.scale ?? 32);
    const others = grown.filter((c) => c.wall === wall).map((c) => { const u = c.root === 'left' ? 0 : c.root === 'right' ? L - c.width : Math.max(0, Math.min(L - c.width, c.at - c.width / 2)); return [u, 0, u + c.width, c.height]; });
    const free = (u0: number) => width * H - [...taken, ...others, ...others].reduce((sum, [a, c, e, f]) => sum + Math.max(0, Math.min(e, u0 + width) - Math.max(a, u0)) * Math.max(0, Math.min(f, H) - Math.max(c, 0)), 0);
    const places = [{ root: 'left', at: 0, room: free(0) }, { root: 'right', at: 0, room: free(L - width) }, ...[0.25, 0.4, 0.5, 0.6, 0.75].map((f) => ({ root: 'ground', at: round(L * f), room: 0.96 * free(Math.max(0, Math.min(L - width, L * f - width / 2))) }))].filter((p) => p.room > Math.max(60 * ds * ds, least * width * H)).sort((p, q) => q.room - p.room);
    for (const { root, at } of places)
      try {
        return withList(b, 0, 'climbers', { ...NEW_CLIMBER, wall, root, at, width, height: Math.floor(H * 0.85 * 2) / 2, number: grown.length + 1 });
      } catch (error) {
        why ||= (error as Error).message;
      }
  }
  throw Error(why || 'There is no room for a climbing plant on ' + (walls.length > 1 ? 'the walls' : 'the ' + walls[0] + ' wall') + ': its windows, doors and extras take it all.');
}
/** The next rows of brick: a course in another colour again and again, then one standing out, then others. */
export function addBrickBand(b: Edited, k: number): Edited {
  const s = k ? b.upper[k - 1] : b, have = (s.brickBands ?? []).length, H = s.height;
  const next: BrickBand[] = [
    { wall: 'all', style: 'colour', from: round(H * 0.15), rows: 1, every: 6, colour: 'buff' },
    { wall: 'all', style: 'proud', from: round(H * 0.82), rows: 1, every: 0, colour: 'same' },
    { wall: 'all', style: 'tooth', from: round(H * 0.88), rows: 1, every: 0, colour: 'same' },
    { wall: 'all', style: 'soldier', from: round(H * 0.5), rows: 2, every: 0, colour: 'redBrick' },
  ];
  return withList(b, k, 'brickBands', next[have % next.length]);
}
/** The walls to try for something new: the one looked at first, then the others when all are chosen. */
export const wallsFrom = (wall: string, all: boolean): string[] => [wall, ...(all ? WALLS.filter((w) => w !== wall) : [])];
