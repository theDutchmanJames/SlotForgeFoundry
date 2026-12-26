// A free-standing wall, as it is set: straight, round a corner, along a
// curve, on three sides or round a yard; of laid stone, brick, concrete, wood or rock, the
// same on both faces; its top flat, under coping stones, with stones on end
// or broken off; with pillars, a gap or a gate, and stepping down along its
// front. Every piece prints standing on its foot, as it stands on the table,
// so both faces come out as sharp; pieces lock with a dovetail down their
// height. x along the front, y back from the road, z up.

import { kitShapes } from './kit-shapes.ts';
import { faceCuts, grainPolygons, jointPolygons, painted, tagged, unitsOf } from './building-texture.ts';
import { patternMenu } from './textures/registry.ts';
import { WORN_BEHIND } from './textures/wear.ts';
import { checkKeys, keepParts, partLines, plateRoom, type PlateSize } from './drive-through.ts';
import { railingPanel } from './railing-panel.ts';
import { noise, rockAt } from './rock-gallery.ts';
import type { KitLayout, KitPart, KitPartInfo, PartSizes, Rect } from './container-crane.ts';
import type { CrossSection, Deletable, Format, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import { detailScale, kindThickness, LEAST, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';
import { toolsOf } from './plain-kind.ts';
import { checkWallRibs, ribBusy, ribPaint, ribPlaces, ribReach, ribSolids, ribWords, WALL_RIB_DEFAULTS, WALL_RIB_LABELS, WALL_RIB_LIMITS, type WallRibs } from './oval-wall-ribs.ts';
import { buildFence, fenceLayout, fenceSteps, pegHole, type FencePost } from './speedway-catch-fence.ts';

type Choice = readonly (readonly [string, string])[];
export const WALL_PLANS = Object.freeze([['straight', 'Straight'], ['corner', 'Round a corner'], ['curve', 'Along a curve'], ['three', 'On three sides'], ['yard', 'Round a yard']] as const);
/** Which side of a curved wall its front is: towards the middle of the curve, or away from it. */
export const WALL_BENDS = Object.freeze([['in', 'Outside the bend'], ['out', 'Inside the bend']] as const);
export const WALL_STONES = Object.freeze<[string, string][]>([
  ['drystone', 'Dry stone'],
  ['stone', 'Stone and mortar'],
  ['ashlar', 'Dressed stone blocks'],
  ['brick', 'Bricks'],
  ['block', 'Concrete blocks'],
  ['panels', 'Concrete panels'],
  ['planks', 'Wooden planks'],
  ['boards', 'Upright boards'],
  ['rock', 'Rock'],
  ['plain', 'Smooth'],
  ...patternMenu('loose'),
]);
export const WALL_TOPS = Object.freeze([['flat', 'Flat'], ['coping', 'Coping stones'], ['upright', 'Stones on end'], ['ruined', 'Broken off']] as const);
export const WALL_OPENINGS = Object.freeze([['none', 'None'], ['gap', 'A gap'], ['farm', 'Five-bar gate'], ['boarded', 'Boarded gate'], ['iron', 'Wrought-iron gate']] as const);
export const WALL_PLACES = Object.freeze([['left', 'On the left'], ['middle', 'In the middle'], ['right', 'On the right']] as const);
export const WALL_STEPS = Object.freeze([['0', 'None'], ['1', 'One'], ['2', 'Two'], ['3', 'Three'], ['4', 'Four'], ['5', 'Five'], ['6', 'Six']] as const);

/** A free-standing wall's settings, checked. */
export interface FreeWall extends WallRibs {
  kind: 'freewall';
  plan: (typeof WALL_PLANS)[number][0];
  /** The front, end to end; of a curved wall it follows from the radius and the angle. */
  length: number;
  /** Front to back, of a wall with sides. */
  side: number;
  /** Of a curved wall: the radius of its front, the angle in degrees, and which way its front faces: into the curve or out of it. */
  radius: number;
  angle: number;
  bend: (typeof WALL_BENDS)[number][0];
  /** At its lowest, coping and all. */
  height: number;
  thick: number;
  /** One of WALL_STONES. */
  texture: string;
  top: (typeof WALL_TOPS)[number][0];
  pillars: boolean;
  /** Pillars at most this far apart. */
  spacing: number;
  opening: (typeof WALL_OPENINGS)[number][0];
  place: (typeof WALL_PLACES)[number][0];
  gateWidth: number;
  /** How often the front steps down from left to right, and how much each time. */
  steps: number;
  drop: number;
  /** How worn it is, 0 (new) to 100. Rock is as it is. */
  wear: number;
}
export const FREE_WALL_DEFAULTS = Object.freeze({
  kind: 'freewall', plan: 'straight', length: 240, side: 120, radius: 450, angle: 45, bend: 'in', height: 32, thick: 8, texture: 'brick', top: 'coping',
  pillars: true, spacing: 80, opening: 'none', place: 'middle', gateWidth: 50, steps: 0, drop: 6, wear: 0,
  ...WALL_RIB_DEFAULTS,
});
export const FREE_WALL_LIMITS = limitsAt({ length: [LEAST, 2000], side: [LEAST, 1000], radius: [LEAST, 3000], angle: [5, 180], height: [LEAST, 120], thick: [LEAST, 40], spacing: [LEAST, 400], gateWidth: [LEAST, 160], drop: [LEAST, 40], wear: [0, 100], ...WALL_RIB_LIMITS });
export const FREE_WALL = thicknessTable({
  post: 4, // a pillar is this much wider than the wall
  above: 3, // and stands this much higher, under its cap
  cap: [1.2, 2.4], // a pillar's cap: out past it, high
  lip: 1, // coping stones reach out past the wall
  coping: 2.6, // and are this high
  slab: 20, // each this long
  soldier: 4, // or of bricks on end
  upright: 5, // stones on end, high
  stones: [3, 5.4], // each this wide
  joint: 0.6,
  depth: 0.5,
  relief: 6, // carved rock, in from its face at most
  facet: 3.4,
  gate: 2.2,
  play: 0.8, // round the gate, each side
  foot: 1.5, // the gate, clear of the table
}, { gate: 'door' });
kindThickness('freewall', { door: 2.2 });
/** The dovetail down the end of a piece: long, wide at its neck and at its head; and the play round it. */
const DOVETAIL = { long: 2.6, neck: 0.3, head: 0.46, play: 0.15 } as const;
const LABELS: Record<string, string> = { length: 'Length', side: 'Depth', radius: 'Radius', angle: 'Angle', height: 'Height', thick: 'Thickness', spacing: 'Pillars apart', gateWidth: 'Gate width', drop: 'Height of a step', wear: 'Wear', ...WALL_RIB_LABELS };

// any: saved project data, checked here
export function validateFreeWall(input: any): FreeWall {
  const w = { ...FREE_WALL_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  checkKeys(w, FREE_WALL_DEFAULTS, 'wall');
  // Ribs and a catch fence not set yet start in proportion to the scale.
  for (const key of Object.keys(WALL_RIB_LIMITS)) if (key !== 'lean' && !Object.hasOwn(input ?? {}, key)) w[key] = Math.round(w[key] * detailScale() * 100) / 100;
  w.steps = Number(w.steps);
  const choose = (key: string, list: Choice, what: string) => {
    if (!list.some(([id]) => id === String(w[key]))) throw Error('Choose ' + what + ' from the list.');
  };
  choose('plan', WALL_PLANS, 'how the wall runs');
  choose('bend', WALL_BENDS, 'which side of the bend the wall stands');
  choose('texture', WALL_STONES, 'what the wall is built of');
  choose('top', WALL_TOPS, 'the top of the wall');
  choose('opening', WALL_OPENINGS, 'the opening in the wall');
  choose('place', WALL_PLACES, 'where the opening is');
  choose('steps', WALL_STEPS, 'how often the wall steps down');
  if (typeof w.pillars !== 'boolean') throw Error('Choose a wall with pillars, or without.');
  const curved = w.plan === 'curve' && Number.isFinite(w.radius) && Number.isFinite(w.angle);
  // Its length follows from the curve: along the front.
  if (curved) w.length = Math.round(((w.radius * w.angle * Math.PI) / 180) * 10) / 10;
  for (const [key, [min, max]] of Object.entries(FREE_WALL_LIMITS)) {
    if (Number.isFinite(w[key]) && w[key] >= min && w[key] <= max) continue;
    if (curved && key === 'length') throw Error('Along this curve the wall is ' + Math.round(w.length) + ' mm long; it must be between ' + min + ' and ' + max + ' mm. Change the radius or the angle.');
    throw Error(LABELS[key] + ' must be between ' + min + ' and ' + max + (key === 'angle' || key === 'lean' ? '°.' : key === 'wear' ? ' %.' : ' mm.'));
  }
  const k = detailScale();
  const tall = Math.ceil(FREE_WALL.depth * 2 + 1);
  if (w.texture !== 'plain' && w.thick < tall) throw Error('A wall with a texture on both faces is at least ' + tall + ' mm thick.');
  if (w.wear > 0 && w.texture !== 'rock' && wornRoom(w) < 0.3) throw Error('A wall this thin does not take wear: make it thicker, or set the wear to 0.');
  if (w.height < topOf(w) + 4 * k) throw Error('The wall is too low for its top: at least ' + Math.ceil(topOf(w) + 4 * k) + ' mm high.');
  checkWallRibs(w, topOf(w));
  if (w.plan === 'curve') {
    const least = Math.ceil(3 * postOf(w));
    if (w.radius < least) throw Error('A wall this thick needs a radius of at least ' + least + ' mm.');
    if (hasGate(w) && w.gateWidth / w.radius > Math.PI / 3) throw Error('The gate is too wide for this curve: at most ' + Math.floor((w.radius * Math.PI) / 3) + ' mm, or make the radius larger.');
  }
  if (hasSides(w)) {
    const least = Math.ceil(2 * (postOf(w) + 6 * k));
    if (w.side < least || w.length < least) throw Error('A wall with sides is at least ' + least + ' mm long and deep.');
  }
  if (w.opening !== 'none') {
    const least = Math.ceil(w.gateWidth + 2 * postOf(w) + 2 * (cornerOf(w) + 6 * k));
    if (w.length < least) throw Error('The wall is too short for its opening: at least ' + least + ' mm.');
  }
  return w as FreeWall;
}

/** How much of the height its top takes; rock has a crest of its own, with nothing laid on it. */
const topOf = (w: Pick<FreeWall, 'top' | 'texture'>) => (w.texture === 'rock' ? 0 : w.top === 'coping' ? FREE_WALL.coping + FREE_WALL.lip : w.top === 'upright' ? FREE_WALL.upright : 0);
/** A pillar, square. */
const postOf = (w: Pick<FreeWall, 'thick'>) => w.thick + FREE_WALL.post;
/** Whether it turns corners: a straight and a curved wall are one run. */
const hasSides = (w: Pick<FreeWall, 'plan'>) => w.plan !== 'straight' && w.plan !== 'curve';
/** How far along the front a corner reaches. */
const cornerOf = (w: Pick<FreeWall, 'thick' | 'pillars' | 'plan'>) => (!hasSides(w) ? 0 : w.pillars ? (w.thick + postOf(w)) / 2 : w.thick);
/** The top of the front at x: highest on the left, a step down at a time. */
const topAt = (w: FreeWall, x: number) => w.height + (w.steps - Math.min(w.steps, Math.max(0, Math.floor((x / w.length) * (w.steps + 1) + 1e-9)))) * w.drop;

/** Its gap in the front, [x0, x1] clear between the pillars beside it. */
export function freeWallGap(w: FreeWall): Vec2 | null {
  if (w.opening === 'none') return null;
  const edge = cornerOf(w) + 6 * detailScale() + postOf(w);
  const x0 = w.place === 'left' ? edge : w.place === 'right' ? w.length - edge - w.gateWidth : (w.length - w.gateWidth) / 2;
  return [x0, x0 + w.gateWidth];
}
/** A stretch of wall in its own frame: u along it, from its start on the plan. */
interface Stretch {
  id: string;
  name: string;
  /** Where u = 0 is, on the middle of the wall, and which way it runs. */
  at: Vec2;
  along: 'x' | 'y';
  len: number;
  /** Middles of its pillars. */
  posts: number[];
  /** Whether its start and its end lock into the wall it meets. */
  joined: [boolean, boolean];
  /** Slots down its back for the sides that meet it, at u. */
  slots: number[];
  /** Where the stretch steps, along the front. */
  high: (u: number) => number;
  levels: number[];
}
/** The stretches of the wall, before they are cut to fit the plate. */
export function freeWallStretches(w: FreeWall): Stretch[] {
  const T = w.thick,
    P = postOf(w),
    out: Stretch[] = [];
  const steps = Array.from({ length: w.steps }, (_, i) => ((i + 1) * w.length) / (w.steps + 1));
  // Evenly between two places that have a pillar or an end already.
  const evenly = (a: number, b: number) => {
    if (!w.pillars) return [];
    const n = Math.max(1, Math.ceil((b - a) / Math.max(w.spacing, 2 * P) - 1e-9));
    return Array.from({ length: n - 1 }, (_, i) => a + ((b - a) * (i + 1)) / n);
  };
  const sided = hasSides(w);
  const run = (id: string, name: string, y: number, gap: Vec2 | null, slots: boolean) => {
    const ends = sided ? T / 2 : P / 2;
    const first = w.pillars ? [ends] : [],
      last = w.pillars ? [w.length - ends] : [];
    // A corner that the plan leaves out ends in a pillar of its own.
    if (w.pillars && w.plan === 'corner') first[0] = P / 2;
    const slotsAt = slots ? (w.plan === 'corner' ? [w.length - T / 2] : [T / 2, w.length - T / 2]) : [];
    const make = (key: string, title: string, a: number, b: number, posts: number[]): void => {
      out.push({ id: key, name: title, at: [a, y], along: 'x', len: b - a, posts: posts.map((x) => x - a), joined: [false, false], slots: slotsAt.filter((x) => x > a && x < b).map((x) => x - a), high: (u) => topAt(w, a + u), levels: steps.filter((x) => x > a && x < b).map((x) => x - a) });
    };
    if (!gap) return make(id, name, 0, w.length, [...first, ...evenly(first[0] ?? 0, last[0] ?? w.length), ...last]);
    const l = gap[0] - P / 2,
      r = gap[1] + P / 2;
    make(id + '-left', name + ', left', 0, gap[0], [...first, ...evenly(first[0] ?? 0, l), l]);
    make(id + '-right', name + ', right', gap[1], w.length, [r, ...evenly(r, last[0] ?? w.length), ...last]);
  };
  run('front', 'Front wall', T / 2, freeWallGap(w), sided);
  const start = w.pillars ? (T + P) / 2 : T;
  const sideWall = (id: string, name: string, x: number) => {
    const end = w.plan === 'yard' ? w.side - start : w.side;
    const len = end - start;
    const posts = w.pillars ? [...evenly(-P / 2, w.plan === 'yard' ? len + P / 2 : len - P / 2), ...(w.plan === 'yard' ? [] : [len - P / 2])] : [];
    out.push({ id, name, at: [x, start], along: 'y', len, posts, joined: [true, w.plan === 'yard'], slots: [], high: () => topAt(w, x), levels: [] });
  };
  if (sided && w.plan !== 'corner') sideWall('left', 'Left wall', T / 2);
  if (sided) sideWall('right', 'Right wall', w.length - T / 2);
  if (w.plan === 'yard') run('back', 'Back wall', w.side - T / 2, null, true);
  return out;
}
/**
 * A point of a curved wall, from where it would be were the wall straight:
 * the middle of its front stays where it is, and x runs round the curve.
 */
export function bendPoint(w: Pick<FreeWall, 'length' | 'radius' | 'bend'>, x: number, y: number): Vec2 {
  const R = w.radius,
    a = (x - w.length / 2) / R,
    s = w.bend === 'in' ? 1 : -1,
    r = R + s * y;
  return [w.length / 2 + r * Math.sin(a), s * (r * Math.cos(a) - R)];
}
/** The curve of a wall: its middle, the way from there to the middle of the wall, and the radius its front reaches to. Null for any other wall. */
export function freeWallCurve(w: FreeWall) {
  if (w.plan !== 'curve') return null;
  const s = w.bend === 'in' ? 1 : -1;
  return { centre: [w.length / 2, -s * w.radius] as Vec2, dir: [0, s] as Vec2, near: w.radius - s * reachOf(w).front, angle: w.length / w.radius, inward: s > 0 };
}
/** What stands out past the wall's faces: a pillar's cap, or its coping. */
export const outOf = (w: FreeWall) => (w.pillars || w.opening !== 'none' ? FREE_WALL.post / 2 + (w.top === 'ruined' ? 0 : FREE_WALL.cap[0]) : w.texture === 'rock' ? 0 : w.top === 'coping' ? FREE_WALL.lip : 0);
/** How far it reaches past its front, its back and its open ends, ribs and a leaning fence and all. */
const reachOf = (w: FreeWall) => { const end = outOf(w), { front, back } = ribReach(w); return { front: Math.max(end, front), back: Math.max(end, back), end }; };
/** On the table: [x0, y0, x1, y1]. */
export function freeWallFootprint(w: FreeWall): Rect {
  const { front, back, end } = reachOf(w);
  if (w.plan === 'curve') {
    const ring = freeWallOutline(w),
      xs = ring.map((p) => p[0]),
      ys = ring.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  // Round a corner the outside of the wall is its front.
  if (w.plan === 'straight') return [-end, -front, w.length + end, w.thick + back];
  return [w.plan === 'corner' ? -end : -front, -front, w.length + front, w.side + (w.plan === 'yard' ? front : end)];
}
/** Its outline on the table: round a corner, along a curve and on three sides only where the wall is. */
export function freeWallOutline(w: FreeWall): Ring {
  if (w.plan === 'curve') {
    const { front: before, back: behind, end: out } = reachOf(w),
      inner = w.bend === 'in' ? w.radius - before : w.radius - w.thick - behind,
      steps = Math.max(4, Math.ceil(w.angle / 2)),
      // As far past its ends at the inner side as its caps reach there.
      half = w.length / 2 + (out * w.radius) / inner,
      // The outer side's chords go round the arc, not across it.
      grow = 1 / Math.cos(half / w.radius / steps);
    const side = (y: number, k: number) =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const r = w.bend === 'in' ? w.radius + y : w.radius - y;
        return bendPoint(w, w.length / 2 - half + (2 * half * i) / steps, y + (w.bend === 'in' ? 1 : -1) * r * (k - 1));
      });
    const front = side(-before, w.bend === 'in' ? 1 : grow),
      back = side(w.thick + behind, w.bend === 'in' ? grow : 1);
    return [...front, ...back.reverse()];
  }
  const [x0, y0, x1, y1] = freeWallFootprint(w),
    t = w.thick + reachOf(w).back;
  if (w.plan === 'corner') return [[x0, y0], [x1, y0], [x1, y1], [w.length - t, y1], [w.length - t, t], [x0, t]];
  if (w.plan === 'three') return [[x0, y0], [x1, y0], [x1, y1], [w.length - t, y1], [w.length - t, t], [t, t], [t, y1], [x0, y1]];
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** Which side of a stretch, across it, is the outside of the wall. */
const outsideOf = (s: Stretch) => (s.id === 'left' || s.id === 'back' ? 1 : -1);
const placesOf = (w: FreeWall, s: Stretch) => ribPlaces(w, s, postOf(w), FREE_WALL.cap[0], w.thick);
/** The posts of its catch fence on the plan, a run between every two things in the way. */
function fenceRuns(w: FreeWall): FencePost[][] {
  const bend = w.bend === 'in' ? 1 : -1;
  return freeWallStretches(w).flatMap((s) => placesOf(w, s).posts.map((run) => {
    const out = run.map((u): FencePost => {
      const x = s.along === 'x' ? s.at[0] + u : s.at[0], y = s.along === 'x' ? s.at[1] : s.at[1] + u;
      const at: Vec2 = w.plan === 'curve' ? bendPoint(w, x, y) : [x, y], way = w.plan === 'curve' ? (-bend * (x - w.length / 2)) / w.radius : s.along === 'x' ? 0 : Math.PI / 2;
      return { at, way: outsideOf(s) > 0 ? way + Math.PI : way, z: s.high(u) };
    });
    return outsideOf(s) > 0 ? out.reverse() : out;
  }));
}
/** Where a stretch is cut to fit the plate: clear of its pillars, steps and slots. */
function cutsOf(w: FreeWall, s: Stretch, room: number): Vec2[] {
  const P = postOf(w),
    clear = P / 2 + 4 * detailScale();
  const busy = [...s.posts, ...s.slots].map((u): Vec2 => [u - clear, u + clear]).concat(s.levels.map((u): Vec2 => [u - 4, u + 4]), ribBusy(w, placesOf(w, s))).sort((a, b) => a[0] - b[0]);
  // Outside a bend its back is longer than its front.
  const reach = (room - DOVETAIL.long - 2 * outOf(w)) * (w.plan === 'curve' && w.bend === 'in' ? w.radius / (w.radius + w.thick + reachOf(w).back) : 1);
  const out: Vec2[] = [];
  let a = 0;
  while (s.len - a > reach) {
    const left = s.len - a,
      n = Math.ceil(left / reach);
    let c = a + left / n;
    // Pushed back past whatever is there, towards the start: the piece only gets shorter.
    for (let i = busy.length - 1; i >= 0; i--) if (c > busy[i][0] && c < busy[i][1]) c = busy[i][0];
    if (c < a + 8) c = Math.min(a + reach, a + left / n);
    out.push([a, c]);
    a = c;
  }
  out.push([a, s.len]);
  return out;
}
const pieceTitle = (s: Stretch, i: number, n: number) => s.name + (n > 1 ? ' ' + (i + 1) + ' of ' + n : '');

// any: saved project data, checked by validateFreeWall()
export function freeWallLayout(input: any, plate: PlateSize | null = null): KitLayout<FreeWall> {
  const w = validateFreeWall(input),
    room = plateRoom(plate);
  const parts: KitPartInfo[] = freeWallStretches(w).flatMap((s) => {
    const cuts = cutsOf(w, s, room);
    return cuts.map((_, i) => ({ id: s.id + (cuts.length > 1 ? '-' + (i + 1) : ''), name: pieceTitle(s, i, cuts.length), role: 'wall' }));
  });
  if (hasGate(w)) parts.push({ id: 'gate', name: WALL_OPENINGS.find(([id]) => id === w.opening)![1], role: 'door' });
  parts.push(...fenceLayout(w, fenceRuns(w)));
  return { building: w, parts };
}
/** Thick enough for a dovetail; a thinner wall is glued end to end. */
const locks = (w: FreeWall) => w.thick >= (w.texture === 'rock' ? 9 : 5);
/** The deepest a pattern or wear may cut into each face: it leaves enough between the two, and beside the slot of a dovetail. */
const wornRoom = (w: FreeWall) => ((locks(w) ? w.thick * (1 - DOVETAIL.head) - 2 * DOVETAIL.play : w.thick) - (locks(w) ? 2 : 1) * WORN_BEHIND) / 2;
const hasGate = (w: FreeWall) => w.opening !== 'none' && w.opening !== 'gap';

const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
};

// any: saved project data, checked by validateFreeWall()
export function buildFreeWall(wasm: Wasm, input: any, plate: PlateSize | null = null): KitPart[] {
  const w = validateFreeWall(input);
  const { Manifold, CrossSection } = wasm;
  const F = FREE_WALL,
    T = w.thick,
    P = postOf(w),
    k = detailScale();
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  try {
    const { box, poly, sweep } = kitShapes(wasm, own), tools = toolsOf(wasm, own);
    const joined = (cs: CrossSection[]) => own(CrossSection.union(cs));
    const many = (ms: Manifold[]) => own(Manifold.union(ms));
    const kind = w.texture === 'panels' ? 'block' : w.texture === 'rock' ? 'stone' : w.texture;
    // Small stones for a low wall, at the scale of the kit.
    const settings = { textureScale: 100 * k * (w.texture === 'drystone' ? 0.85 : 1), textureJoint: F.joint };
    const depth = Math.min(F.depth, T / 4);

    // The joints of a face from u0 to u1 and up to v1, as cuts into it.
    const pattern = (u0: number, u1: number, v1: number, seed: number, end = false): CrossSection | null => {
      if (w.texture === 'plain' || w.texture === 'rock') return null;
      const rect = (a: number, b: number, c: number, d: number): Ring => [[a, b], [c, b], [c, d], [a, d]];
      const j = F.joint / 2;
      let rings: Ring[];
      if (w.texture === 'panels') {
        // Panels stacked between slim posts.
        const wide = 34 * k,
          high = 11 * k,
          slim = 3 * k;
        rings = [];
        for (let v = high; v < v1 - 2; v += high) rings.push(rect(u0 - 1, v - j, u1 + 1, v + j));
        // An end is the side of a post: only the panels' rows run round it.
        if (!end) for (let u = Math.ceil(u0 / wide) * wide; u < u1; u += wide) rings.push(rect(u - slim / 2 - j, -1, u - slim / 2 + j, v1 + 1), rect(u + slim / 2 - j, -1, u + slim / 2 + j, v1 + 1));
      } else {
        rings = jointPolygons(w.texture === 'drystone' ? 'stone' : w.texture, [u0, u1], [0, v1], settings, seed, 0);
        // Planks lie flat on a wall of its own: a groove between each two, not a lap.
        if (w.texture === 'planks') for (let v = 4 * k; v < v1 - 1; v += 4 * k) rings.push(rect(u0 - 1, v - j, u1 + 1, v + j));
      }
      if (!rings.length) return null;
      const cs = own(own(new CrossSection(rings, 'NonZero')).intersect(poly(rect(u0, -1, u1, v1))));
      return cs.isEmpty() ? null : cs;
    };
    const grain = (u0: number, u1: number, v1: number, seed: number) => {
      const rings = grainPolygons(w.texture, [u0, u1], [0, v1], settings, seed);
      if (!rings.length) return null;
      const cs = own(own(new CrossSection(rings, 'NonZero')).intersect(poly([[u0, 0], [u1, 0], [u1, v1], [u0, v1]])));
      return cs.isEmpty() ? null : cs;
    };
    /** Cuts a pattern into the face at `face` (across the wall, y) looking along `out`, or into an end (across = false). */
    const cutFace = (cs: CrossSection, a: Vec3, origin: Vec3, inward: Vec3, deep: number, mark: number) => tagged(own, sweep(cs, a, [0, 0, 1], origin, inward, -1, deep), kind, mark);
    const facesOf = (u0: number, u1: number, half: number, v1: number, seed: number, ends: [boolean, boolean], from = -half, against: readonly [number, number] = [0, 0]): Manifold[] => {
      const cuts: Manifold[] = [];
      for (const [side, s] of [[-1, seed], [1, seed + 7]] as const)
        for (const [cs, deep, mark] of [[pattern(u0, u1, v1, s), depth, 1], [grain(u0, u1, v1, s), depth / 3, 2]] as const)
          if (cs) cuts.push(cutFace(cs, [1, 0, 0], [0, side * half, 0], [0, -side, 0], deep, mark));
      ends.forEach((open, e) => {
        const cs = open ? pattern(from, half, v1, seed + 13 + e, true) : null;
        if (cs) cuts.push(cutFace(cs, [0, 1, 0], [e ? u1 : u0, 0, 0], [e ? -1 : 1, 0, 0], depth, 1));
      });
      // A pattern, or wear on any of them.
      if (w.texture === 'rock') return cuts;
      const more = (x: Vec2, s: number, a: Vec3, inward: Vec3, origin: Vec3, edges: { start?: boolean; end?: boolean }, wall = 0) => {
        let room = poly([[x[0], -1], [x[1], -1], [x[1], v1], [x[0], v1]]);
        // Where the wall runs into this face, up to `wall` high, it stays whole: cut there too, only shreds would hold the two together.
        if (wall) room = own(room.subtract(poly([[-T / 2, -2], [T / 2, -2], [T / 2, wall], [-T / 2, wall]])));
        // Its own panels are one piece each: they lose bits, not a panel.
        const drawn = w.texture === 'drystone' ? 'stone' : w.texture === 'panels' ? 'plain' : w.texture;
        cuts.push(...faceCuts(wasm, own, drawn, { ...settings, textureDepth: depth, wear: w.wear }, { place: 'loose', x, y: [0, v1], seed: s, standing: true, most: wornRoom(w), clip: { inner: room, corner: room }, edges: { ...edges, top: w.top === 'flat' }, as: kind, units: w.wear > 0 && ['drystone', 'stone', 'ashlar', 'brick', 'block', 'planks', 'boards'].includes(w.texture) ? unitsOf(drawn, 'loose', x, [0, v1], settings.textureScale, s, 0) : undefined, at: (q) => own(q.transform([...a, 0, 0, 0, 1, 0, ...inward, 0, origin[0] - inward[0], origin[1] - inward[1], 0, 1])) }));
      };
      for (const [side, s] of [[-1, seed], [1, seed + 7]] as const) more([u0, u1], s, [1, 0, 0], [0, -side, 0], [0, side * half, 0], { start: ends[0], end: ends[1] });
      ends.forEach((open, e) => { if (open) more([from, half], seed + 13 + e, [0, 1, 0], [e ? -1 : 1, 0, 0], [e ? u1 : u0, 0, 0], { start: true, end: true }, against[e]); });
      return cuts;
    };

    // The dovetail, looking down: out of the end of a piece at u along dir (1 or -1), full length down the wall.
    const wideEnough = locks(w);
    const tail = (u: number, dir: number, grow: number): CrossSection => {
      const t = w.texture === 'rock' ? T * 0.55 : T; // rock is thinner where it is carved in
      const n = (t * DOVETAIL.neck) / 2 + grow,
        h = (t * DOVETAIL.head) / 2 + grow,
        l = DOVETAIL.long + grow;
      return poly([[u - dir * 0.1, -n], [u + dir * l, -h], [u + dir * l, h], [u - dir * 0.1, n]]);
    };
    const upTo = (cs: CrossSection, z0: number, z1: number) => own(own(cs.extrude(z1 - z0)).translate([0, 0, z0]));

    // The profile of a broken wall: courses missing, more in some places than in others.
    const broken = (s: Stretch, seed: number) => {
      const course = 3.4 * k,
        random = seeded(seed);
      const pts: Vec2[] = [];
      for (let u = -1; u < s.len + 1; ) {
        const wide = (4 + random() * 7) * k,
          share = 0.42 + 0.58 * noise(u / (34 * k) + seed, seed * 0.37, 4) + (random() - 0.5) * 0.12;
        const v = Math.max(course, Math.round((s.high(Math.min(s.len, Math.max(0, u))) * Math.min(1, share)) / course) * course);
        pts.push([u, v], [u + wide, v]);
        u += wide;
      }
      return poly([[pts[0][0], 0], [pts[pts.length - 1][0], 0], ...pts.reverse()]);
    };

    // Rock from u0 to u1, both faces and its open ends carved in, wider at its foot, its crest uneven and falling with the
    // wall instead of stepping; no ledge stands out further than it prints on what is under it.
    const carved = (s: Stretch, u0: number, u1: number, seed: number, ends: [boolean, boolean]) => {
      const most = Math.min(F.relief, T * 0.3);
      const along = [0, ...s.levels, s.len].slice(1).map((u, n, all) => (u + (n ? all[n - 1] : 0)) / 2);
      const level = (u: number) => {
        const n = along.findIndex((m) => m >= u);
        if (n <= 0) return s.high(n ? s.len : 0);
        const f = (u - along[n - 1]) / (along[n] - along[n - 1]);
        return s.high(along[n - 1]) * (1 - f) + s.high(along[n]) * f;
      };
      // Peaks and saddles, a quarter of its height.
      const crest = (u: number) => level(u) * (0.72 + 0.2 * noise((u + seed) / (26 * k), 5, 2) + 0.08 * noise((u + seed) / (7 * k), 8, 3));
      const nx = Math.max(2, Math.round((u1 - u0) / F.facet)),
        nz = Math.max(3, Math.round(level(0) / F.facet)),
        across = nx + 1;
      const at: number[] = [];
      const us = Array.from({ length: nx + 1 }, (_, i) => u0 + ((u1 - u0) * i) / nx);
      const faces = [0, 1].map((side) => {
        const deep: number[][] = [];
        for (let j = 0; j <= nz; j++)
          deep.push(us.map((u, i) => {
            const v = (crest(u) * j) / nz;
            // Drawn in towards the top, and rounded over at it.
            const d = most * (0.8 * (1 - rockAt(((u + seed) / k) * 1.3 + side * 400, (v / k) * 1.3)) + 0.2 * (j / nz) + 0.35 * Math.max(0, (4 * j) / nz - 3));
            return j ? Math.max(d, deep[j - 1][i] - (0.68 * crest(u)) / nz) : d;
          }));
        return deep;
      });
      for (const f of [0, 1])
        for (let j = 0; j <= nz; j++)
          for (let i = 0; i <= nx; i++) {
            const d = faces[f][j][i];
            const u = i === 0 && ends[0] ? u0 + d : i === nx && ends[1] ? u1 - d : us[i];
            at.push(u, f ? T / 2 - d : -T / 2 + d, (crest(us[i]) * j) / nz);
          }
      const back = across * (nz + 1),
        tri: number[] = [];
      const quad = (a: number, b: number, c: number, d: number) => tri.push(a, b, c, a, c, d);
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const p = j * across + i;
          quad(p, p + 1, p + across + 1, p + across);
          quad(back + p, back + p + across, back + p + across + 1, back + p + 1);
        }
      for (let i = 0; i < nx; i++) {
        const t = nz * across + i;
        quad(i, back + i, back + i + 1, i + 1);
        quad(t, t + 1, back + t + 1, back + t);
      }
      for (let j = 0; j < nz; j++) {
        const l = j * across,
          r = l + nx;
        quad(l, l + across, back + l + across, back + l);
        quad(r, back + r, back + r + across, r + across);
      }
      return tagged(own, own(Manifold.ofMesh(new wasm.Mesh({ numProp: 3, vertProperties: Float32Array.from(at), triVerts: Uint32Array.from(tri) }))), 'stone', 0);
    };

    const stony = ['drystone', 'stone', 'ashlar', 'rock'].includes(w.texture);
    const dressed = (m: Manifold) => (stony || w.texture === 'panels' || w.texture === 'block' || w.texture === 'plain' ? m : painted(own, m, 'trim'));

    const parts: KitPart[] = [];
    freeWallStretches(w).forEach((s, si) => {
      const seed = 211 + si * 53,
        cuts = cutsOf(w, s, plateRoom(plate));
      const profile = w.top === 'ruined' ? broken(s, seed) : null, places = placesOf(w, s);
      cuts.forEach(([a, b], i) => {
        const first = i === 0,
          last = i === cuts.length - 1;
        // Its stretch of level tops.
        const marks = [a, ...s.levels.filter((u) => u > a && u < b), b];
        const spans = marks.slice(1).map((u, n): [number, number, number] => [marks[n], u, s.high((marks[n] + u) / 2)]);
        const bare = topOf(w);
        const open: [boolean, boolean] = [first && !s.joined[0], last && !s.joined[1]];
        const posts = s.posts.filter((u) => u > a - P / 2 && u < b + P / 2);
        const hidden = (u: number) => posts.some((q) => Math.abs(q - u) < P / 2 + 0.01);
        let body: Manifold;
        const tops = Math.max(...spans.map((q) => q[2]));
        if (w.texture === 'rock') {
          body = carved(s, a, b, s.along === 'y' ? 700 + s.at[0] : s.at[0] + s.at[1] * 2.3, [open[0] && !hidden(a), open[1] && !hidden(b)]);
          if (profile) body = own(body.intersect(sweep(profile, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], -T, T)));
        } else {
          body = many(spans.map(([u0, u1, v]) => box(u0, -T / 2, 0, u1, T / 2, v - bare)));
          if (profile) body = own(body.intersect(sweep(profile, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], -T, T)));
          const joints = facesOf(a, b, T / 2, tops, seed + (s.along === 'y' ? 3 : 0), [open[0] && !hidden(a), open[1] && !hidden(b)]);
          if (joints.length) body = own(body.subtract(many(joints)));
        }

        const ribs = ribSolids(tools, w, places, a, b, (u) => s.high(u) - bare, outsideOf(s));
        if (ribs.length) body = many([body, ribPaint(tools, many(ribs), w.texture)]);

        // Its top: coping stones on a slope of their own, or stones on end.
        const adds: Manifold[] = [];
        for (const [from, to, v] of w.texture === 'rock' ? [] : spans) {
          const z = v - bare;
          // Where a side meets a wall without a pillar, its coping stops at that wall's, which reaches out over it.
          const meets = w.top === 'coping' && !w.pillars ? F.lip + 0.1 : 0,
            u0 = from + (from === 0 && s.joined[0] ? meets : 0),
            u1 = to - (to === s.len && s.joined[1] ? meets : 0);
          // Out past an open end as past the faces; flush where it meets the next piece or a step.
          const e0 = open[0] && u0 === a && !hidden(a) ? F.lip : 0,
            e1 = open[1] && u1 === b && !hidden(b) ? F.lip : 0;
          if (w.top === 'coping') {
            const h = T / 2,
              o = F.lip;
            const flare = own(Manifold.hull([...[[u0, -h], [u1, -h], [u1, h], [u0, h]].map(([x, y]): Vec3 => [x, y, z - 0.01]), ...[[u0 - e0, -h - o], [u1 + e1, -h - o], [u1 + e1, h + o], [u0 - e0, h + o]].flatMap(([x, y]): Vec3[] => [[x, y, z + o], [x, y, v - 0.7 * k]]), ...[[u0 - e0, -h * 0.5], [u1 + e1, -h * 0.5], [u1 + e1, h * 0.5], [u0 - e0, h * 0.5]].map(([x, y]): Vec3 => [x, y, v])]));
            const each = (w.texture === 'brick' ? F.soldier : F.slab) as number;
            const n = Math.max(1, Math.round((u1 - u0) / each));
            const gaps = Array.from({ length: n - 1 }, (_, q) => u0 + ((u1 - u0) * (q + 1)) / n);
            const inner = 0.45;
            // The joints between them: a groove over the top and down both sides.
            const slots = gaps.flatMap((g) => [box(g - F.joint / 2, -T, z + o, g + F.joint / 2, -h - o + inner, v + 1), box(g - F.joint / 2, h + o - inner, z + o, g + F.joint / 2, T, v + 1), box(g - F.joint / 2, -T, v - inner, g + F.joint / 2, T, v + 1)]);
            adds.push(dressed(slots.length ? own(flare.subtract(many(slots))) : flare));
          } else if (w.top === 'upright') {
            const random = seeded(seed + Math.round(u0) * 7);
            for (let u = u0; u < u1 - 0.5; ) {
              const wd = Math.min(u1 - u, F.stones[0] + random() * (F.stones[1] - F.stones[0])),
                rest = u1 - u - wd < 1.2 ? u1 - u : wd;
              adds.push(box(u, -T / 2 + 0.2, z - 0.4, u + rest - (u + rest < u1 - 0.01 ? 0.5 : 0), T / 2 - 0.2, z + F.upright * (0.8 + random() * 0.2)));
              u += rest;
            }
          }
        }
        body = adds.length ? many([body, ...adds]) : body;

        // Pillars: the wall cut out from under them, so their own joints show; a cap on each.
        for (const u of posts) {
          const low = Math.max(s.high(Math.max(0, u - P / 2 - 0.1)), s.high(Math.min(s.len, u + P / 2 + 0.1)));
          const ruin = w.top === 'ruined',
            z = ruin ? low * 0.8 : low + F.above;
          // At a joined end the pillar belongs to the wall it meets.
          let post = box(u - P / 2, -P / 2, 0, u + P / 2, P / 2, z);
          // How high the wall comes up against each side of it: nothing at an open end.
          const beside = (to: number) => (to < 0.01 || to > s.len - 0.01 ? 0 : ruin ? z : Math.min(z, s.high(to) - bare));
          const own4 = facesOf(u - P / 2, u + P / 2, P / 2, z, seed + 31, [true, true], -P / 2, [beside(u - P / 2 - 0.1), beside(u + P / 2 + 0.1)]);
          if (own4.length) post = own(post.subtract(many(own4)));
          else if (w.texture === 'rock') post = tagged(own, post, 'stone', 0);
          const bits = [post];
          if (!ruin) {
            const [o, h] = F.cap,
              q = P / 2;
            const ring = (r: number, at: number): Vec3[] => [[u - r, -r, at], [u + r, -r, at], [u + r, r, at], [u - r, r, at]];
            bits.push(dressed(own(Manifold.hull([...ring(q, z - o), ...ring(q + o, z), ...ring(q + o, z + h - 1 * k), ...ring(q * 0.35, z + h)]))));
          }
          const core = box(u - P / 2 + 0.01, -P, -1, u + P / 2 - 0.01, P, 4 * tops);
          body = own(own(body.subtract(core)).add(many(bits)));
        }

        const holes = places.posts.flat().filter((u) => u > a && u < b).map((u) => own(pegHole(tools, w).translate([u, 0, s.high(u)])));
        if (holes.length) body = own(body.subtract(many(holes)));

        // Locked to its neighbours: a dovetail out of its start, its slot in the end of the one before.
        if (wideEnough) {
          const under = (u: number) => (w.top === 'ruined' ? 2.6 * k : w.texture === 'rock' ? Math.max(2, w.height * 0.5) : Math.max(2, s.high(u) - bare - 1.5 * k));
          if (!first) body = own(body.add(upTo(tail(a, -1, 0), 0, under(a) - 0.4)));
          if (!last) body = own(body.subtract(upTo(tail(b, -1, DOVETAIL.play), -1, under(b))));
          if (first && s.joined[0]) body = own(body.add(upTo(tail(a, -1, 0), 0, under(a) - 0.4)));
          if (last && s.joined[1]) body = own(body.add(upTo(tail(b, 1, 0), 0, under(b) - 0.4)));
          for (const u of s.slots.filter((q) => q > a && q < b)) {
            const inside = s.id === 'back' ? -1 : 1,
              y = inside * (w.pillars ? P / 2 : T / 2);
            // Turned a quarter: the side's dovetail comes in from behind the front, or before the back.
            const slot = own(own(tail(0, -1, DOVETAIL.play).rotate(inside > 0 ? 90 : -90)).translate([u, y]));
            body = own(body.subtract(upTo(slot, -1, under(u))));
          }
        }
        // A chip between two joints at a corner that holds on to nothing is left off.
        const bodies = body.decompose().map((m) => own(m));
        if (bodies.length > 1) {
          const kept = bodies.filter((m) => m.volume() > 8 * k ** 3);
          body = kept.length === 1 ? kept[0] : many(kept);
        }
        // Stood where it belongs on the plan.
        const flat = s.along === 'x' ? own(body.translate([s.at[0], s.at[1], 0])) : own(own(body.rotate([0, 0, 90])).translate([s.at[0], s.at[1], 0]));
        const curve = w.plan === 'curve',
          turn = (((s.at[0] + (a + b) / 2 - w.length / 2) / w.radius) * (w.bend === 'in' ? 1 : -1) * 180) / Math.PI;
        // A curved wall is made straight and bent: fine enough that its faces run round.
        const placed = curve ? own(own(flat.refineToLength(Math.max(1.5, Math.min(8, Math.sqrt(0.16 * w.radius))))).warp((p) => ([p[0], p[1]] = bendPoint(w, p[0], p[1])))) : flat;
        const spread = (turn * Math.PI) / 180;
        const away: Vec3 = curve ? [14 * Math.sin(spread) * (w.bend === 'in' ? 1 : -1), 14 * Math.cos(spread) * (w.bend === 'in' ? 1 : -1), 0] : s.id === 'left' ? [-12, 0, 0] : s.id === 'right' ? [12, 0, 0] : s.id === 'back' ? [(i - (cuts.length - 1) / 2) * 8, 14, 0] : [(i - (cuts.length - 1) / 2) * 8 + (s.id === 'front-left' ? -8 : s.id === 'front-right' ? 8 : 0), -14, 0];
        parts.push({ id: s.id + (cuts.length > 1 ? '-' + (i + 1) : ''), name: pieceTitle(s, i, cuts.length), role: 'wall', solid: placed, lie: [0, 0, curve ? turn : 0], apart: away });
      });
    });

    const gap = freeWallGap(w);
    if (gap && hasGate(w)) {
      // Along a curve the gate hangs straight across, clear of the pillars' nearer corners.
      const curve = w.plan === 'curve',
        half = (gap[1] - gap[0]) / 2 / w.radius,
        ring = w.radius + ((w.bend === 'in' ? 1 : -1) * T) / 2;
      const len = (curve ? 2 * (ring * Math.sin(half) - (F.gate / 2) * Math.tan(half)) : gap[1] - gap[0]) - 2 * F.play,
        u0 = (gap[0] + gap[1] - len) / 2,
        high = Math.max(3 * k, Math.min(topAt(w, gap[0]), topAt(w, gap[1])) - F.foot - (w.opening === 'farm' ? topOf(w) : 1));
      let gate: Manifold;
      if (w.opening === 'iron') gate = railingPanel(wasm, own, 'iron', { len, height: high, band: 1.6 * k, thick: F.gate, post: 3 * k });
      else {
        const rect = (a: number, c: number, d: number, e: number) => poly([[a, c], [d, c], [d, e], [a, e]]);
        const bar = (A: Vec2, B: Vec2, wide: number) => {
          const d = [B[0] - A[0], B[1] - A[1]],
            l = Math.hypot(...d) || 1,
            n = [(-d[1] / l) * (wide / 2), (d[0] / l) * (wide / 2)];
          return own(poly([[A[0] - n[0], A[1] - n[1]], [B[0] - n[0], B[1] - n[1]], [B[0] + n[0], B[1] + n[1]], [A[0] + n[0], A[1] + n[1]]]).intersect(rect(0, 0, len, high)));
        };
        if (w.opening === 'farm') {
          const thin = 1.8 * k,
            stile = 3 * k;
          const bits = [rect(0, 0, stile, high), rect(len - 2.4 * k, 0, len, high), bar([stile, 1], [len - 2.4 * k, high - 1], thin)];
          for (let q = 0; q < 5; q++) bits.push(rect(0, ((high - 2.4 * k) * q) / 4, len, ((high - 2.4 * k) * q) / 4 + (q === 4 ? 2.4 * k : thin)));
          gate = own(joined(bits).extrude(F.gate));
        } else {
          // Two leaves of boards, a groove between each two; two ledges and a brace on each, on its face.
          const plate = own(rect(0, 0, len, high).extrude(F.gate * 0.6)),
            half = len / 2;
          const wide = 5 * k,
            grooves: Manifold[] = [box(half - 0.3, -1, F.gate * 0.2, half + 0.3, high + 1, F.gate)];
          for (let u = wide; u < len - 1; u += wide) if (Math.abs(u - half) > 1) grooves.push(box(u - 0.25, -1, F.gate * 0.6 - 0.35, u + 0.25, high + 1, F.gate));
          const ledge = 3 * k,
            bits: CrossSection[] = [];
          for (const [a, c, sign] of [[1 * k, half - 0.8, 1], [half + 0.8, len - 1 * k, -1]] as const) {
            bits.push(rect(a, high * 0.14, c, high * 0.14 + ledge), rect(a, high * 0.86 - ledge, c, high * 0.86));
            const [p, q]: [Vec2, Vec2] = sign > 0 ? [[a + 1, high * 0.14 + 1], [c - 1, high * 0.86 - 1]] : [[c - 1, high * 0.14 + 1], [a + 1, high * 0.86 - 1]];
            bits.push(bar(p, q, 2 * k));
          }
          gate = own(own(plate.subtract(many(grooves))).add(own(own(joined(bits).extrude(F.gate * 0.4 + 0.01)).translate([0, 0, F.gate * 0.6 - 0.01]))));
        }
        // Laid face up; its face is the road's side.
        gate = own(gate.mirror([0, 0, 1]));
        gate = own(gate.translate([0, 0, F.gate]));
      }
      // u along, v up, the outer face at the road.
      let stood = own(gate.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, u0, T / 2 - F.gate / 2, F.foot, 1]));
      let outward: Vec3 = [0, -1, 0];
      if (curve) {
        const s = w.bend === 'in' ? 1 : -1,
          mid = (gap[0] + gap[1]) / 2,
          turn = (-s * (mid - w.length / 2)) / w.radius;
        // On the chord between the pillars, a little nearer the middle of the curve than the wall.
        const at = bendPoint(w, mid, T / 2 - s * ring * (1 - Math.cos(half)));
        stood = own(own(own(stood.translate([-mid, -T / 2, 0])).rotate([0, 0, (turn * 180) / Math.PI])).translate([at[0], at[1], 0]));
        outward = [Math.sin(turn), -Math.cos(turn), 0];
      }
      const wood = w.opening === 'iron' ? tagged(own, stood, 'steel', 0, 'frame') : stood;
      parts.push({ id: 'gate', name: WALL_OPENINGS.find(([id]) => id === w.opening)![1], role: 'door', solid: wood, outward, apart: [outward[0] * 26, outward[1] * 26, 0] });
    }
    parts.push(...buildFence(tools, w, fenceRuns(w), { behind: T / 2 }));
    return keepParts(temp, parts);
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }
}

export function freeWallNotes(name: string, w: FreeWall, parts: KitPartInfo[], sizes: PartSizes, fmt: Format) {
  const words = (list: Choice, id: string) => list.find(([v]) => v === id)![1].toLowerCase();
  const gate = hasGate(w);
  let n = 1;
  return [
    name + ' · SlotForge Foundry wall kit',
    '',
    'A wall, ' + words(WALL_PLANS, w.plan) + ': ' + fmt(w.length) + ' mm long' + (w.plan === 'curve' ? ' along its front, at a radius of ' + fmt(w.radius) + ' mm through ' + fmt(w.angle) + '°' : !hasSides(w) ? '' : ' and ' + fmt(w.side) + ' mm deep') + ', ' + fmt(w.height) + ' mm high' + (w.steps ? ' at its lowest, stepping up to ' + fmt(topAt(w, 0)) + ' mm on the left' : '') + ' and ' + fmt(w.thick) + ' mm thick; built of ' + words(WALL_STONES, w.texture) + ', its top: ' + words(WALL_TOPS, w.top) + '.' + ribWords(w),
    '',
    'Parts, as they lie on the plate:',
    ...partLines(parts, sizes, fmt),
    '',
    'Printing',
    '- Every part prints without supports. Each piece of wall stands on its foot, so both of its faces come out alike' + (gate ? '; the gate lies flat.' : '.'),
    '- A tall, thin piece holds better with a brim.',
    '',
    'Putting it together',
    n++ + '. ' + (locks(w) ? 'Each piece slides down over the dovetail of the next, from above; a drop of glue holds it.' : 'Glue the pieces end to end.'),
    ...(gate ? [n++ + '. Glue the gate between the pillars, shut or standing open, its foot clear of the table.'] : []),
    ...fenceSteps(w, true).map((line) => n++ + '. ' + line),
  ].join('\n');
}
