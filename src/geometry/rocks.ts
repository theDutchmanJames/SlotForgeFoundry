// The rocks of a layout: each drawn on the plan in levels, one on top of the
// other, every level with an outline, a height and a rock face of its own. A
// rock is a piece apart, glued on the ground or the table, and cut to fit the
// print plate. It keeps clear of the track.
import { insideBy, rockCracks, rockSolid, ROCK_FACES, type RockFace, type RockShape } from './rock-shapes.ts';
import { areaOutline } from './ground-edge.ts';
import { trackOutline, withOwn } from './ground.ts';
import { textShape, textWidth } from './lettering.ts';
import type { PlateSize } from './drive-through.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

export interface RockLevel extends Omit<RockShape, 'rings'> {
  points: Vec2[];
  /** A flowing outline, or its corners rounded by so much, mm. */
  curved: boolean;
  corner: number;
}
export interface Rock {
  id: string;
  name: string;
  /** Room between it and the track, mm. */
  gap: number;
  /** How large it was made, %: its measurements are already at this scale. */
  scale: number;
  stone: string;
  /** Grass on its level tops in the 3D view. */
  grass: boolean;
  /** The largest piece, mm; 0 for the whole plate. */
  maxPiece: number;
  numbers: boolean;
  levels: RockLevel[];
}
export const ROCK_STONES = Object.freeze([
  ['grey', 'Grey', 0x85827d],
  ['sand', 'Sandstone', 0xb39a72],
  ['red', 'Red rock', 0x9a5f45],
  ['slate', 'Slate', 0x5a626b],
  ['chalk', 'Limestone', 0xc4beb0],
  ['dark', 'Dark basalt', 0x4b4947],
] as const);
export const LEVEL_DEFAULTS: Readonly<Omit<RockLevel, 'points'>> = Object.freeze({ height: 40, steep: 82, steps: 1, ledge: 12, face: 'blocks', block: 22, broken: 0.8, flat: true, rim: 0, rimHeight: 3, loose: 8, seed: 1, curved: true, corner: 0 });
export const ROCK_DEFAULTS: Readonly<Omit<Rock, 'id' | 'name' | 'levels'>> = Object.freeze({ gap: 4, scale: 100, stone: 'grey', grass: true, maxPiece: 0, numbers: true });
export const LEVEL_LIMITS = Object.freeze({
  height: [3, 250, 'Height', 'mm'],
  steep: [20, 89, 'Steepness', '°'],
  steps: [1, 6, 'Steps', ''],
  ledge: [0, 100, 'Width of each ledge', 'mm'],
  block: [6, 90, 'Size of the stones', 'mm'],
  broken: [0, 1, 'How broken', ''],
  rim: [0, 80, 'Wider rock edge', 'mm'],
  rimHeight: [0, 30, 'Rock edge above the plate', 'mm'],
  loose: [0, 40, 'Loose stones at the foot', 'mm'],
  corner: [0, 200, 'Rounded corners', 'mm'],
} as const);
export const ROCK_LIMITS = Object.freeze({ gap: [0, 60, 'Room to the track', 'mm'], maxPiece: [0, 1000, 'Largest piece', 'mm'], scale: [25, 400, 'Scale', '%'] } as const);
export const MAX_ROCKS = 40, MAX_LEVELS = 8, TALLEST = 400;
const LEAST = 120, CRUMB = 1500; // smaller is no piece, or one loose stone that nobody prints apart, mm³

const BAD = 'Invalid rock in the layout file.';
const taken = (input: any, usual: object): any => {
  const out: any = {};
  for (const [key, value] of Object.entries(usual)) {
    out[key] = input[key] === undefined ? value : input[key];
    if (typeof out[key] !== typeof value) throw Error(BAD);
  }
  return out;
};
const within = (o: any, limits: Readonly<Record<string, readonly [number, number, string, string]>>) => {
  for (const [key, [min, max, label, unit]] of Object.entries(limits))
    if (!Number.isFinite(o[key]) || o[key] < min || o[key] > max) throw Error((label + ' must be between ' + min + ' and ' + max + ' ' + unit).trim() + '.');
};
/** One rock as a layout file has it, checked: what is missing has its usual value. */
// any: from a file or the page, checked here.
export function checkRock(input: any): Rock {
  if (!input || typeof input !== 'object' || !/^r-[\w-]{1,60}$/.test(input.id) || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120 || !Array.isArray(input.levels) || !input.levels.length || input.levels.length > MAX_LEVELS) throw Error(BAD);
  const rock = { id: input.id, name: input.name, ...taken(input, ROCK_DEFAULTS) };
  within(rock, ROCK_LIMITS);
  if (rock.maxPiece && rock.maxPiece < 40) throw Error('The largest piece is 0 for the whole plate, or at least 40 mm.');
  if (!ROCK_STONES.some(([id]) => id === rock.stone)) throw Error('Choose the kind of stone from the list.');
  rock.levels = input.levels.map((l: any): RockLevel => {
    if (!l || typeof l !== 'object' || !Array.isArray(l.points) || l.points.length < 3 || l.points.length > 300 || !l.points.every((p: any) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6))) throw Error(BAD);
    const level = { ...taken(l, LEVEL_DEFAULTS), points: l.points.map((p: Vec2): Vec2 => [p[0], p[1]]) };
    within(level, LEVEL_LIMITS);
    if (!Number.isInteger(level.steps)) throw Error('Steps: a whole number.');
    if (!Number.isInteger(level.seed) || Math.abs(level.seed) > 1e6) throw Error(BAD);
    if (!ROCK_FACES.some(([id]) => id === level.face)) throw Error('Choose the rock face from the list.');
    return level;
  });
  if (rock.levels.reduce((sum: number, l: RockLevel) => sum + l.height, 0) > TALLEST) throw Error('All levels together can be ' + TALLEST + ' mm high at most.');
  return rock;
}
export function validateRocks(list: unknown) {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.length > MAX_ROCKS || new Set(list.map((r) => checkRock(r).id)).size !== list.length) throw Error(BAD);
}

export interface RockPiece { n: number; outline: Ring[]; at: Vec2; solid: Manifold }
export interface RockPlan {
  id: string;
  error?: string;
  height: number;
  /** All of it, and what prints solid whatever the infill: its skin, mm³. */
  volume: number;
  dense: number;
  /** Each level on the plan: its outline, its cracks and whether its top is level. */
  levels: { outline: Ring[]; cracks: Ring[]; flat: boolean; smooth: boolean; from: number; to: number }[];
  pieces: { n: number; outline: Ring[]; at: Vec2 }[];
}
/** The outline of each level, clear of the track. */
function outlines(wasm: Wasm, own: Own, rock: Rock, road: CrossSection | null): CrossSection[] {
  return rock.levels.map((l, i) => {
    let area = own(new wasm.CrossSection([areaOutline(l.points, l)], 'NonZero'));
    if (area.area() < 0) area = own(new wasm.CrossSection([areaOutline(l.points, l).reverse()], 'NonZero'));
    if (road) area = own(area.subtract(road));
    // Threads between two roads are too thin for rock.
    area = own(own(own(area.offset(-1.5, 'Miter', 2)).offset(1.5, 'Miter', 2)).simplify(0.15));
    if (area.isEmpty()) throw Error(rock.levels.length > 1 ? 'Level ' + (i + 1) + ' has no room beside the track.' : 'There is no room for this rock beside the track.');
    return area;
  });
}
// The levels as they were made last: a change to one leaves the others as they are.
const made = new WeakMap<object, Map<string, Manifold>>();
const KEPT = 24;
function levelSolid(wasm: Wasm, shape: RockShape, plain: boolean): Manifold {
  const kept = made.get(wasm) ?? new Map<string, Manifold>(), key = JSON.stringify([shape, plain]);
  made.set(wasm, kept);
  let solid = kept.get(key);
  if (solid) kept.delete(key); // to the end again: used last
  else solid = withOwn((own) => rockSolid(wasm, own, shape, plain).translate([0, 0, 0]));
  kept.set(key, solid);
  if (kept.size > KEPT) { const [oldest, old] = kept.entries().next().value!; old.delete(); kept.delete(oldest); }
  return solid;
}
const middleOf = (solid: Manifold): Vec2 => { const { min, max } = solid.boundingBox(); return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2]; };
/** Where to cut so that no piece is longer than the room there is. */
const cutsOf = (from: number, to: number, room: number) => { const n = Math.ceil((to - from) / room - 1e-6); return Array.from({ length: Math.max(0, n - 1) }, (_, i) => from + ((to - from) * (i + 1)) / n); };

/**
 * A rock and its pieces, standing where it goes, z 0 at its foot. The caller
 * deletes the solids. `view`: with the grass on its level tops, a thin layer
 * that is not printed; `plain`: without the fine grain; `only`: this piece and no other.
 */
export function buildRock(wasm: Wasm, rock: Rock, track: readonly Ring[], plate: PlateSize | null, { plain = false, view = false, only }: { plain?: boolean; view?: boolean; only?: number } = {}): { plan: RockPlan; pieces: RockPiece[]; grass: Manifold | null } {
  const pieces: RockPiece[] = [], lawns: Manifold[] = [];
  let grass: Manifold | null = null;
  try {
    const plan = withOwn((own): RockPlan => {
      const road = track.length ? own(own(new wasm.CrossSection(trackOutline(wasm, track as Ring[]), 'EvenOdd')).offset(rock.gap, 'Round', 2, 32)) : null;
      const areas = outlines(wasm, own, rock, road), solids: Manifold[] = [], levels: RockPlan['levels'] = [];
      let from = 0;
      const plates: { area: CrossSection; z: number }[] = [];
      rock.levels.forEach((l, i) => {
        const area = areas[i], rings = area.toPolygons() as Ring[];
        // Where it runs past the level below, it goes down to the ground.
        const below = i ? areas[i - 1] : null, back = i ? rock.levels[i - 1].height / Math.tan((rock.levels[i - 1].steep * Math.PI) / 180) : 0;
        const rests = !!below && own(area.subtract(own(below.offset(-Math.min(back, 40) - 0.5, 'Round', 2, 24)))).area() < 1;
        const sink = rests ? Math.min(from, rock.levels[i - 1].flat ? 1.5 : rock.levels[i - 1].block * 0.6 + 1.5) : from, shape: RockShape = { ...l, rings, height: l.height + sink };
        solids.push(own(levelSolid(wasm, shape, plain).translate([0, 0, from - sink])));
        levels.push({ outline: rings, cracks: rockCracks(shape).map((r) => r.map(([x, y]): Vec2 => [Math.round(x * 10) / 10, Math.round(y * 10) / 10])), flat: l.flat, smooth: l.face === 'smooth', from, to: from + l.height });
        from += l.height;
        if (l.flat && l.face !== 'smooth') plates.push({ area, z: from });
      });
      let whole = solids.length === 1 ? solids[0] : own(wasm.Manifold.union(solids));
      // The stones that came down stay off the track too.
      if (road) whole = own(whole.subtract(own(own(road.extrude(TALLEST * 2)).translate([0, 0, -1]))));
      const volume = whole.volume(), dense = Math.min(volume, whole.surfaceArea() * 1.2), height = whole.boundingBox().max[2];
      if (view && rock.grass) for (const { area, z } of plates) {
        // Only what lies level there is grass: a thin layer of its own, for the eye.
        const over = own(own(whole.slice(z + 0.06)).offset(0.4, 'Round', 2, 12)), open = own(own(own(whole.slice(z - 0.02)).intersect(area)).subtract(over));
        if (!open.isEmpty()) lawns.push(own(own(open.extrude(0.12)).translate([0, 0, z - 0.02])));
      }
      if (lawns.length) grass = lawns.length === 1 ? lawns[0].translate([0, 0, 0]) : wasm.Manifold.union(lawns);
      const { min, max } = whole.boundingBox(), margin = 2 * (plate?.margin ?? 0) + 1, room = (v: number) => Math.max(30, Math.min(v - margin, rock.maxPiece || Infinity));
      const ways = plate ? [[room(plate.width), room(plate.depth)], [room(plate.depth), room(plate.width)]] : [[Infinity, Infinity]];
      const grid = ways.map(([w, d]) => [cutsOf(min[0], max[0], w), cutsOf(min[1], max[1], d)]).sort((a, b) => (a[0].length + 1) * (a[1].length + 1) - (b[0].length + 1) * (b[1].length + 1))[0];
      const split = (list: Manifold[], cuts: number[], axis: Vec2) => {
        let rest = list;
        const out: Manifold[] = [];
        for (const at of cuts) { const next: Manifold[] = []; for (const m of rest) { const [a, b] = m.splitByPlane([axis[0], axis[1], 0], at); own(a); own(b); if (!a.isEmpty()) next.push(a); if (!b.isEmpty()) out.push(b); } rest = next; }
        return [...out, ...rest];
      };
      const parts = split(split([whole], grid[0], [1, 0]), grid[1], [0, 1]).flatMap((m) => m.decompose().map(own)).map((m) => ({ m, v: m.volume(), at: middleOf(m) }));
      const most = Math.max(...parts.map((p) => p.v));
      // From the front left to the back right, whatever order they were cut in: the map and the files agree.
      const cells = parts.filter((p) => p.v > LEAST && (p.v > CRUMB || p.v > most / 10)).sort((a, b) => Math.round(a.at[1] / 30) - Math.round(b.at[1] / 30) || a.at[0] - b.at[0]).map((p) => p.m);
      if (!cells.length) throw Error('This rock is too small to print.');
      cells.forEach((m, i) => {
        const n = i + 1;
        if (only !== undefined && only !== n) return;
        const foot = own(m.slice(0.3)), outline = own(own(m.project()).simplify(0.2)).toPolygons() as Ring[];
        let solid = m, at = middleOf(m);
        if (!foot.isEmpty()) {
          // Its number underneath, where there is room for it.
          const best = own(foot.offset(-6, 'Miter', 2));
          if (!best.isEmpty()) { const fields = best.decompose().map(own).sort((a, b) => b.area() - a.area()), ring = fields[0].toPolygons()[0], b = fields[0].bounds(), mid: Vec2 = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2]; at = insideBy([ring as Ring], mid[0], mid[1]) > 0 ? mid : [ring[0][0], ring[0][1]]; }
          const text = String(n), tall = 7, pad = own(own(wasm.CrossSection.square([textWidth(text, tall) + 3, tall + 3], true)).translate(at));
          if (rock.numbers && cells.length > 1 && own(pad.subtract(foot)).isEmpty()) {
            const letters = own(own(own(textShape(wasm, own, text, tall).translate([-textWidth(text, tall) / 2, -tall / 2])).mirror([1, 0])).translate(at));
            solid = own(solid.subtract(own(own(letters.extrude(1.6)).translate([0, 0, -1]))));
          }
        }
        pieces.push({ n, outline, at, solid: solid.translate([0, 0, 0]) });
      });
      return { id: rock.id, height, volume, dense, levels, pieces: pieces.map(({ n, outline, at }) => ({ n, outline, at })) };
    });
    return { plan, pieces, grass };
  } catch (e) {
    (grass as Manifold | null)?.delete();
    for (const p of pieces) p.solid.delete();
    throw e;
  }
}
export type { RockFace };
