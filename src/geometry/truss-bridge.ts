// A long bridge under flat road: two trusses beside it, a cross beam under
// every joint of the road, and pillars. A pillar carries a beam that is its
// head, so a joint is made the same way with and without one, and a truss that
// runs on over a joint lets its pillar be left out.
//
// Everything is made level first, x along the road and z = 0 at its underside,
// and is then sheared to the slope: what stands upright stays upright. Only
// the pillars below their heads are made as they stand.
import { girder, trestle } from './steel-kinds.ts';
import { sheet, steelSheet, type Sheet } from './steelwork.ts';
import { barRing } from './lattice.ts';
import { rect } from './plain-shapes.ts';
import { ARCH_KINDS, BRACE_KINDS, FASCIA_DEFAULTS, FASCIA_LIMITS, STONE_KINDS, stoneFascia, type FasciaPart, type FasciaSettings } from './stone-fascia.ts';
import { toolsOf, type Tools } from './plain-kind.ts';
import type { SolidWorkshop } from './solids.ts';
import type { Manifold, Vec2, Vec3 } from '../types.ts';

const { min, max, abs, ceil, floor, hypot, atan, sin, cos, PI } = Math;
export interface TrussSettings extends FasciaSettings {
  truss: string;
  place: string;
  depth: number;
  thick: number;
  /** A pillar at every so many joints. */
  every: number;
  pillar: string;
  /** Thickness of a pillar along the road, mm. */
  size: number;
  /** Highest a part of a pillar may be, for the printer. */
  tall: number;
  /** Screw holes in the feet. */
  screws: boolean;
}
export const TRUSS_DEFAULTS: Readonly<TrussSettings> = Object.freeze({ truss: 'steel', place: 'below', depth: 36, thick: 5, every: 2, pillar: 'steel', size: 14, tall: 180, screws: true, ...FASCIA_DEFAULTS });
/** What a stone bridge begins with: a stout pillar under every other joint; the stone carries the one between. */
export const STONE_BRIDGE = Object.freeze({ truss: 'stone', pillar: 'pier', every: 2, size: 24 });
/** The faces that are glued to the road and the pillars, with the pillars that go with them, and what each may stand on. */
export const FACES: Readonly<Record<string, { set: { pillar: string; every: number; size: number }; pillars: readonly string[] }>> = Object.freeze({
  stone: { set: STONE_BRIDGE, pillars: ['pier', 'none'] },
  wood: { set: { pillar: 'timber', every: 2, size: 20 }, pillars: ['timber', 'pier', 'none'] },
  iron: { set: { pillar: 'steel', every: 2, size: 20 }, pillars: ['steel', 'pier', 'none'] },
});
export const pillarsFor = (truss: string): readonly string[] => FACES[truss]?.pillars ?? ['steel', 'columns', 'pier', 'none'];
export const settingsFor = (truss: string) => FACES[truss]?.set ?? TRUSS_DEFAULTS;
export const TRUSS_LIMITS = Object.freeze({
  depth: [12, 150, 'The height of the truss', ' mm'], thick: [3, 12, 'The thickness of the truss', ' mm'], every: [1, 8, 'The number of joints from pillar to pillar', ''],
  size: [8, 60, 'The thickness of a pillar', ' mm'], tall: [40, 600, 'The highest part of a pillar', ' mm'], ...FASCIA_LIMITS,
} as const);
export const TRUSS_KINDS = Object.freeze([['stone', 'Stone arches'], ['wood', 'Wooden arches'], ['iron', 'Riveted steel arches'], ['steel', 'Steel truss'], ['plate', 'Steel girder'], ['timber', 'Timber truss'], ['none', 'None']] as const);
export const TRUSS_PLACES = Object.freeze([['below', 'Below the road'], ['above', 'Beside it, as a railing']] as const);
export const PILLAR_KINDS = Object.freeze([['steel', 'Steel frames'], ['columns', 'Round columns'], ['pier', 'Stone piers'], ['timber', 'Timber frames'], ['none', 'None']] as const);
export function validateTruss(t: TrussSettings) {
  for (const [key, [low, high, name, unit]] of Object.entries(TRUSS_LIMITS) as [keyof typeof TRUSS_LIMITS, readonly [number, number, string, string]][])
    if (!Number.isFinite(t[key]) || t[key] < low || t[key] > high) throw Error(`${name} must be between ${low} and ${high}${unit}.`);
  if (!Number.isInteger(t.every)) throw Error('The number of joints from pillar to pillar must be a whole number.');
  for (const [value, list] of [[t.truss, TRUSS_KINDS], [t.place, TRUSS_PLACES], [t.pillar, PILLAR_KINDS], [t.arch, ARCH_KINDS], [t.stone, STONE_KINDS], [t.brace, BRACE_KINDS]] as const)
    if (!list.some(([id]) => id === value)) throw Error('Unknown kind of bridge.');
  if (typeof t.screws !== 'boolean') throw Error('Unknown setting of the bridge.');
  if (t.truss === 'none' && t.pillar === 'none') throw Error('A bridge needs trusses, pillars or both.');
}
/** The road a bridge carries: one straight line at one slope. */
export interface BridgeRun {
  /** Where the joints are along it on the plan, from 0; and where on the table and which way it begins. */
  joints: number[];
  origin: Vec2;
  angle: number;
  /** Height of its underside at the start, and how much it climbs per mm. */
  start: number;
  slope: number;
  /** How far the road reaches to its left and its right, and how high it is. */
  left: number;
  right: number;
  high: number;
  /** Joints where a pillar has no room to stand. */
  blocked?: readonly number[];
}
export interface TrussPart {
  id: string;
  name: string;
  role: 'support';
  solid: Manifold;
  printPose?: <T>(callback: (solid: Manifold) => T, onPlate?: boolean) => T;
}

/** A beam: its height, half its width, and the tenon through the truss. */
const BEAM = Object.freeze({ high: 7, half: 5, tenon: 5, deep: 5, out: 4.6, room: 0.15, pin: 1.95 });
/** Between the road and the back of a truss, where the splice plates are. */
const GAP = 2.8, SPLICE = Object.freeze({ half: 18, thick: 2.3, peg: 3, room: 0.3, at: 9 });
const FOOT = 5, TENON = 6, SLACK = 0.2, INSET = 8;
/** Lower than this under the road there is no room for a beam. */
const LEAST = BEAM.high + 0.5;

/** Which joints get a pillar: both ends and every so many; where one has no room, its neighbours carry. */
export function pillarsOf(run: BridgeRun, t: TrussSettings): { stands: number[]; spans: number[]; missing: number[] } {
  const last = run.joints.length - 1, under = (i: number) => run.start + run.slope * run.joints[i], step = t.truss === 'none' ? 1 : t.every, wanted: number[] = [];
  // Stone counts from the high end: a short arch that is left over comes where the bridge is low.
  const flip = (i: number) => (FACES[t.truss] && run.slope >= 0 ? last - i : i);
  for (let i = 0; i < last; i += step) wanted.push(i);
  // No short span left over at the end: the last one before it moves up.
  if (wanted.length > 1 && last - wanted.at(-1)! < step / 2) wanted.pop();
  wanted.push(last);
  wanted.splice(0, wanted.length, ...wanted.map(flip).sort((a, b) => a - b));
  const missing = t.pillar === 'none' ? wanted : wanted.filter((i) => run.blocked?.includes(i)), stands = wanted.filter((i) => !missing.includes(i));
  // The table carries a low end.
  const held = [...new Set([...stands, ...run.joints.map((_, i) => i).filter((i) => under(i) < LEAST)])].sort((a, b) => a - b);
  const spans = held.slice(1).map((i, k) => run.joints[i] - run.joints[held[k]]);
  if (held.length) { if (held[0] > 0) spans.push(2 * run.joints[held[0]]); if (held.at(-1)! < last) spans.push(2 * (run.joints[last] - run.joints[held.at(-1)!])); }
  return { stands, spans, missing: t.pillar === 'none' ? [] : missing };
}
/**
 * How far the stone faces bend between two pillars, mm: as two plain beams, as
 * deep as they are at the top of the arch, under the road and a car of 300 g.
 * On the safe side: near the legs they are deeper, and the road itself helps.
 */
export function stoneSag(run: BridgeRun, t: TrussSettings, span: number): number {
  const clear = max(0, span - t.size), deep = t.crown + run.high + t.parapet, stiff = 2000 * ((2 * t.face * deep ** 3) / 12), road = (run.left + run.right) * run.high * 5e-6;
  return ((3 * clear ** 3) / 48 + (5 * road * clear ** 4) / 384) / stiff;
}
/** What to know about a bridge before printing it, in plain words. */
export function trussNotes(run: BridgeRun, t: TrussSettings): string[] {
  const stone = Boolean(FACES[t.truss]);
  const { spans, missing, stands } = pillarsOf(run, t), out: string[] = [], longest = max(0, ...spans), deg = (atan(abs(run.slope)) * 180) / PI;
  if (missing.length) out.push(missing.length === 1 ? 'One pillar has no room to stand, so it is left out.' : missing.length + ' pillars have no room to stand, so they are left out.');
  if (stone) {
    const sag = stoneSag(run, t, longest);
    if (sag > 0.8) out.push(`The longest arch spans ${Math.round(longest)} mm and may sag about ${sag.toFixed(1)} mm under a car. Put a pillar at more joints, leave more room above the arch, or make the plate thicker.`);
    if (t.pillar === 'none' && run.start + run.slope * run.joints.at(-1)! > 40) out.push('Without pillars nothing holds the faces upright. Add pillars and glue the faces to them.');
  } else if (t.truss === 'none' ? missing.length > 0 : longest > 12 * t.depth) out.push(t.truss === 'none' ? 'Without a truss a joint without a pillar hangs. Add a truss.' : `The longest span is ${Math.round(longest)} mm. A truss of at least ${ceil(longest / 12)} mm high carries that better.`);
  if (!stands.length && t.pillar !== 'none') out.push('This road is too low for pillars.');
  if (deg > 15) out.push(`It climbs at ${deg.toFixed(0)}°. Many cars will not get up without a strong magnet: try yours first.`);
  return out;
}

/** The trusses in pieces that fit the plate: where they are cut, clear of the joints of the road. */
export function trussCuts(run: BridgeRun, t: TrussSettings, plate: number): number[] {
  // Its ends are upright, so on a slope a panel is a little longer than its chords.
  const L = run.joints.at(-1)!, sec = hypot(1, run.slope), longest = (plate - (run.high + t.depth) * (abs(run.slope) / sec)) / sec - 1, beams = beamsAt(run, t), out: number[] = [];
  let at = 0;
  while (L - at > longest) {
    let next = at + longest;
    // Not a stub at the end either.
    if (L - next < 45) next = L - 45;
    const free = (x: number) => beams.every((b) => abs(b - x) > SPLICE.half + BEAM.half + 1);
    const from = next;
    while (!free(next) && next > at + 50) next -= 1;
    if (!free(next)) next = from;
    out.push(next);
    at = next;
  }
  return out;
}
/** How far a foot reaches along the road from the middle of its pillar. */
const footReach = (run: BridgeRun, t: TrussSettings, x: number) => t.size * 0.5 + max(8, (run.start + run.slope * x) * 0.05);
/** The middles of the beams: under the joints; at both ends so far inwards that a foot leaves room for the support of the next piece. */
const beamsAt = (run: BridgeRun, t: TrussSettings) => {
  const last = run.joints.length - 1, inset = (x: number) => (t.pillar === 'none' ? INSET : max(INSET, footReach(run, t, x) + 0.5));
  return run.joints.map((x, i) => (i === 0 ? x + inset(x) : i === last ? x - inset(x) : x));
};

function timber(s: Sheet, u0: number, u1: number, v0: number, v1: number) {
  const high = v1 - v0, post = max(4, high * 0.13), n = max(2, Math.round((u1 - u0) / (high * 1.15))), step = (u1 - u0 - post) / n;
  s.full.push(rect(u0, v0, u1, v0 + post * 1.3), rect(u0, v1 - post * 1.3, u1, v1));
  for (let j = 0; j <= n; j++) {
    const u = u0 + post / 2 + j * step;
    s.full.push(rect(u - post / 2, v0, u + post / 2, v1));
    if (j < n) { s.bars.push(barRing([u, v0 + post], [u + step, v1 - post], post * 0.75), barRing([u, v1 - post], [u + step, v0 + post], post * 0.75)); s.rivets.push([u + step / 2, (v0 + v1) / 2]); }
    for (const v of [v0 + post * 0.65, v1 - post * 0.65]) s.rivets.push([u, v]);
  }
}
/**
 * A timber frame, as under a railway trestle: a post at each side, two raking
 * posts between them, level beams and crossed braces. `low` and `top` are of
 * the whole pillar: its parts follow on.
 */
function bent(s: Sheet, u0: number, u1: number, v0: number, v1: number, low: number, top: number, post: number) {
  const wide = u1 - u0, slim = max(4, post * 0.7), storey = max(34, wide * 0.42), n = max(1, Math.round((v1 - v0) / storey)), rake = (v: number, side: number) => (u0 + u1) / 2 + side * wide * (0.1 + 0.2 * (1 - (v - low) / max(1, top - low)));
  for (const u of [u0 + post / 2, u1 - post / 2]) s.full.push(rect(u - post / 2, v0, u + post / 2, v1));
  if (wide > 5 * post) for (const side of [-1, 1]) s.full.push(barRing([rake(v0, side), v0], [rake(v1, side), v1], slim));
  s.full.push(rect(u0, v0, u1, v0 + slim), rect(u0, v1 - slim, u1, v1));
  for (let j = 0; j < n; j++) {
    const a = v0 + ((v1 - v0) * j) / n, b = v0 + ((v1 - v0) * (j + 1)) / n;
    if (j) s.plates.push(rect(u0, a - slim * 0.45, u1, a + slim * 0.45));
    if (b - a > 16) for (const [p, q] of [[a, b], [b, a]]) s.bars.push(barRing([u0 + post / 2, p + (p < q ? slim : -slim) * 0.8], [u1 - post / 2, q + (p < q ? -slim : slim) * 0.8], slim * 0.7));
    if (b - a > 16) for (const u of [u0 + post / 2, u1 - post / 2]) for (const v of [a + slim * 0.8, b - slim * 0.8]) s.rivets.push([u, v]);
  }
}
const cylinder = (T: Tools, r: number, z0: number, z1: number, [x, y]: Vec2, r2 = r) => T.own(T.own(T.wasm.Manifold.cylinder(z1 - z0, r, r2, 40)).translate([x, y, z0]));

/** All parts of a bridge as they stand on the table. The workshop owns them. */
export function trussBridge(work: SolidWorkshop, run: BridgeRun, settings: TrussSettings, plate: { width: number; depth: number; margin?: number }, id = 'bridge'): TrussPart[] {
  const t = { ...TRUSS_DEFAULTS, ...settings };
  validateTruss(t);
  const own = <T extends { delete(): void }>(x: T) => work.own(x), T = toolsOf(work.wasm, own), { box } = T, parts: TrussPart[] = [];
  const stone = Boolean(FACES[t.truss]), kind = pillarsFor(t.truss).includes(t.pillar) ? t.pillar : settingsFor(t.truss).pillar;
  /** What a part is made of, for its colour in the view. */
  const made = stone ? '-' + (t.truss as 'stone' | 'wood' | 'iron') : '', ofPillar = kind === 'pier' ? '-stone' : kind === 'timber' ? '-wood' : made;
  const L = run.joints.at(-1)!, { slope, high: H } = run, y0 = -run.right, y1 = run.left, wide = y1 - y0, heading = (run.angle * 180) / PI, tilt = (atan(slope) * 180) / PI;
  const under = (x: number) => run.start + slope * x;
  /** From level to where it belongs, or only turned and moved there. */
  const set = (solid: Manifold, sheared = true) => {
    let s = sheared ? own(solid.transform([1, 0, slope, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, run.start, 1])) : solid;
    if (s.boundingBox().min[2] < 0) s = own(s.trimByPlane([0, 0, 1], 0));
    return own(own(s.rotate([0, 0, heading])).translate([run.origin[0], run.origin[1], 0]));
  };
  const put = (key: string, name: string, solid: Manifold, turn: Vec3, sheared = true, of = made) => {
    const part: TrussPart = { id: id + (stone ? of : '') + '-' + key, name, role: 'support', solid: set(solid, sheared) };
    // On the plate: level again, then turned to its best side.
    part.printPose = function (this: TrussPart, callback, onPlate) {
      if (!onPlate) return callback(this.solid);
      const steps = [this.solid.rotate([0, 0, -heading])];
      try {
        if (sheared) steps.push(steps.at(-1)!.rotate([0, tilt, 0]));
        steps.push(steps.at(-1)!.rotate(turn));
        return callback(steps.at(-1)!);
      } finally { for (const s of steps) s.delete(); }
    };
    parts.push(part);
  };
  const beams = beamsAt(run, t), { stands } = pillarsOf(run, t), low = (i: number) => under(beams[i]) - abs(slope) * BEAM.half < LEAST, trussed = t.truss !== 'none' && !stone;
  const out = GAP + t.thick, V0 = t.place === 'above' ? -BEAM.high - 3 : -t.depth, V1 = t.place === 'above' ? H + t.depth : H;

  // ---- beams, and the heads that are beams too ----
  const tenons = (x: number) => (trussed ? [[y1, 1], [y0, -1]] : []).flatMap(([y, sign]) => {
    const a = y - sign, b = y + sign * (out + BEAM.out), pin = cylinder(T, BEAM.pin / 2, -BEAM.deep - 1, 1, [x, y + sign * (out + BEAM.pin / 2 + 0.6)]);
    return [T.minus(box(x - BEAM.tenon / 2, min(a, b), -BEAM.deep, x + BEAM.tenon / 2, max(a, b), 0), pin)];
  });
  const POST = max(max(3, t.size * 0.38) + 3, t.size * (kind === 'timber' ? 0.5 : 0.8));
  const across = stone && (kind === 'steel' || kind === 'timber') ? [y0 + POST / 2, y1 - POST / 2] : kind === 'columns' ? [y0 + max(t.size * 0.75, wide * 0.14), y1 - max(t.size * 0.75, wide * 0.14)] : kind === 'steel' ? [y0 + t.size * 0.6, y1 - t.size * 0.6] : [y0 + wide * 0.27, y1 - wide * 0.27];
  const peg = max(3, t.size * 0.38), socket = (x: number, y: number, z: number) => box(x - peg / 2 - SLACK, y - peg / 2 - SLACK, z - 0.01, x + peg / 2 + SLACK, y + peg / 2 + SLACK, z + TENON + 0.4);
  const tongue = (x: number, y: number, z: number) => own(work.wasm.Manifold.hull([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]): Vec3[] => [[x + (a * peg) / 2, y + (b * peg) / 2, z - 0.5], [x + (a * peg) / 2, y + (b * peg) / 2, z + TENON - 1], [x + a * (peg / 2 - 0.6), y + b * (peg / 2 - 0.6), z + TENON]])));
  beams.forEach((x, i) => {
    if (low(i)) return;
    const n = i + 1;
    if (!stands.includes(i)) {
      if (trussed || stone) put('beam-' + n, 'Cross beam ' + n, T.union(box(x - BEAM.half, y0, -BEAM.high, x + BEAM.half, y1, 0), ...tenons(x)), [180, 0, 0]);
      return;
    }
    const half = max(BEAM.half + 1, t.size / 2 + 1.5), floorOf = under(x) - abs(slope) * half, top = floorOf - max(BEAM.high + 2, TENON + 2), tall = top - FOOT;
    /** A solid in the world, brought to where the heads are made. */
    const unshear = (s: Manifold) => own(s.transform([1, 0, -slope, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -run.start, 1]));
    const bottom = tall < TENON + 8 ? 0 : top;
    let head = own(box(x - half, y0, bottom - under(x) - abs(slope) * half - 2, x + half, y1, 0).subtract(unshear(box(x - half - 2, y0 - 2, -200, x + half + 2, y1 + 2, bottom))));
    if (bottom) head = T.minus(head, ...across.map((y) => unshear(socket(x, y, bottom))));
    put('head-' + n, bottom ? 'Pillar head ' + n : 'Low pillar ' + n, T.union(head, ...tenons(x)), [180, 0, 0], true, ofPillar);
    if (!bottom) return;
    // The foot, with the first tongues.
    const reach = footReach(run, t, x), e = 1.2, fy0 = y0 - (trussed ? 3 : 0), fy1 = y1 + (trussed ? 3 : 0);
    let foot = own(work.wasm.Manifold.hull([[x - reach, fy0], [x + reach, fy0], [x + reach, fy1], [x - reach, fy1]].flatMap(([a, b], k): Vec3[] => { const dx = k === 0 || k === 3 ? 1 : -1, dy = k < 2 ? 1 : -1; return [[a, b, 0], [a, b, FOOT - e], [a + dx * e, b + dy * e, FOOT]]; })));
    if (t.screws) foot = T.minus(foot, ...[-1, 1].flatMap((q) => [fy0 + 6, fy1 - 6].flatMap((y) => { const at: Vec2 = [x + q * (reach - 5), y]; return [cylinder(T, 1.7, -1, FOOT + 1, at), cylinder(T, 1.7, FOOT - 1.8, FOOT + 0.02, at, 3.4)]; })));
    put('foot-' + n, 'Foot ' + n, T.union(foot, ...across.map((y) => tongue(x, y, FOOT))), [0, 0, 0], false, ofPillar);
    // The pillar itself, in pieces that the printer can make.
    const flat = kind === 'steel' || kind === 'timber', room = flat ? min(t.tall, max(plate.width, plate.depth) - 2 * (plate.margin ?? 0)) - TENON : t.tall - TENON, m = max(1, ceil(tall / room)), step = tall / m;
    for (let k = 0; k < m; k++) {
      const z0 = FOOT + k * step, z1 = z0 + step, key = 'pillar-' + n + '-' + (k + 1), name = 'Pillar ' + n + (m > 1 ? ', part ' + (k + 1) + ' of ' + m : '');
      if (flat) {
        const s = sheet(), post = kind === 'timber' || stone ? POST : max(peg + 3, t.size * 0.8), thickness = t.size;
        if (kind === 'timber') bent(s, across[0] - post / 2, across[1] + post / 2, z0, z1, FOOT, top, post); else trestle(s, across[0] - post / 2, across[1] + post / 2, z0, z1, 'cross', post, 1.2);
        // Solid round the tongues and sockets.
        for (const y of across) s.full.push(rect(y - post / 2, z0, y + post / 2, z0 + TENON + 2), rect(y - post / 2, z1 - TENON, y + post / 2, z1));
        const frame = steelSheet(T, s, thickness, [0, 1, 0], [0, 0, 1], [x - thickness / 2, 0, 0], [1, 0, 0], { seed: n * 7 + k, ...(stone && { within: [y0, z0, y1, z1] }) });
        put(key, name, T.union(T.minus(frame, ...across.map((y) => socket(x, y, z0))), ...across.map((y) => tongue(x, y, z1))), [0, -90, 0], false, ofPillar);
      } else if (kind === 'columns') {
        across.forEach((y, q) => {
          const r = t.size / 2, c = min(1.6, r * 0.2), ring = own(own(work.section([[[0, z0], [r - 0.4, z0], [r, z0 + 0.4], [r, z0 + 3], [r - c, z0 + 3 + c], [r - c, z1 - 3 - c], [r, z1 - 3], [r, z1], [0, z1]]]).revolve(48)).translate([x, y, 0]));
          put(key + (q ? '-left' : '-right'), name + (q ? ', left' : ', right'), T.union(T.minus(ring, socket(x, y, z0)), tongue(x, y, z1)), [0, 0, 0], false, ofPillar);
        });
      } else {
        const a = t.size / 2, b0 = y0 + (stone ? 0 : wide * 0.08), b1 = y1 - (stone ? 0 : wide * 0.08), row = 8, groove = 0.7, cuts: Manifold[] = [], courses = max(1, Math.round(tall / row)), h = tall / courses;
        // Courses of cut stone: joints all round, the upright ones shifted in every other row.
        for (let j = floor((z0 - FOOT) / h); j * h + FOOT < z1; j++) {
          const z = FOOT + j * h;
          if (z > z0 + 1 && z < z1 - 1) for (const [p, q] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) if (p || !stone) cuts.push(p ? box(x + (p > 0 ? a - groove : -a - 1), b0 - 1, z - 0.35, x + (p > 0 ? a + 1 : -a + groove), b1 + 1, z + 0.35) : box(x - a - 1, q > 0 ? b1 - groove : b0 - 1, z - 0.35, x + a + 1, q > 0 ? b1 + 1 : b0 + groove, z + 0.35));
          for (let y = b0 + (j & 1 ? 7 : 14); y < b1 - 3; y += 14) for (const p of [-1, 1]) cuts.push(box(x + (p > 0 ? a - groove : -a - 1), y - 0.35, max(z, z0), x + (p > 0 ? a + 1 : -a + groove), y + 0.35, min(z + h, z1)));
        }
        put(key, name, T.union(T.minus(box(x - a, b0, z0, x + a, b1, z1), ...across.map((y) => socket(x, y, z0)), ...cuts), ...across.map((y) => tongue(x, y, z1))), [0, 0, 0], false, ofPillar);
      }
    }
  });

  // ---- stone faces: glued to the road and the pillars ----
  if (stone) {
    const all = pillarsOf(run, { ...t, pillar: 'pier' }).stands, { plates, joiners } = stoneFascia(T, {
      length: L, under, high: H * hypot(1, slope), slope, wide: t.size, joints: run.joints,
      legs: all.map((i) => ({ at: beams[i], first: i === 0, last: i === run.joints.length - 1 })),
    }, t, plate, t.truss as 'stone' | 'wood' | 'iron');
    for (const [side, sign, y] of [['left', 1, y1], ['right', -1, y0]] as const) {
      // Lying with its stones up, brought upright against the side of the bridge; its joiners the other way.
      const stand = (s: Manifold, way: number) => own(s.transform([1, 0, 0, 0, 0, 0, 1, 0, 0, sign * way, 0, 0, 0, y, 0, 1]));
      const add = (key: string, name: string, list: FasciaPart[], way: number) => { for (const p of list) put(key + '-' + side + '-' + p.key, name + ' ' + side + ' ' + p.name, stand(p.solid, way), [sign * way * 90, 0, 0], false); };
      add('face', t.truss === 'stone' ? 'Stone face' : t.truss === 'wood' ? 'Wooden face' : 'Steel face', plates, 1);
      add('joiner', 'Joining plate', joiners, -1);
    }
  }

  // ---- trusses ----
  if (trussed) {
    const usable = max(plate.width, plate.depth) - 2 * (plate.margin ?? 0), cuts = trussCuts(run, t, usable), ends = [0, ...cuts, L], held = beams.filter((_, i) => !low(i)), chord = t.truss === 'steel' ? max((V1 - V0) * 0.2, 3.4) : 5;
    const pegs = cuts.flatMap((c) => [-1, 1].flatMap((q) => [V0 + chord / 2 + 1, V1 - chord / 2 - 1].map((v): Vec2 => [c + q * SPLICE.at, v])));
    const s = sheet();
    if (t.truss === 'timber') timber(s, 0, L, V0, V1); else girder(s, 0, L, V0, V1, t.truss === 'steel', [], []);
    // At a low end the lower edge follows the table.
    if (min(under(0), under(L)) + V0 < 0) {
      const table = (u: number) => -under(u), from = slope > 0 ? 0 : max(0, slope ? (-V0 - run.start) / slope : 0), to = slope > 0 ? min(L, (-V0 - run.start) / slope) : L;
      if (to > from) s.full.push([[from, table(from)], [to, table(to)], [to, min(V1, table(to) + chord)], [from, min(V1, table(from) + chord)]]);
    }
    for (const x of held) s.full.push(rect(max(0, x - 8), -BEAM.deep - 4, min(L, x + 8), 4));
    for (const c of cuts) s.full.push(rect(c - SPLICE.at - 4, V0, c + SPLICE.at + 4, V0 + chord + 2), rect(c - SPLICE.at - 4, V1 - chord - 2, c + SPLICE.at + 4, V1));
    const slots = held.map((x) => rect(x - BEAM.tenon / 2 - BEAM.room, -BEAM.deep - BEAM.room, x + BEAM.tenon / 2 + BEAM.room, BEAM.room));
    const round = ([u, v]: Vec2, r: number) => Array.from({ length: 20 }, (_, i): Vec2 => [u + r * cos((i * PI) / 10), v + r * sin((i * PI) / 10)]), holes = [...slots, ...pegs.map((p) => round(p, (SPLICE.peg + SPLICE.room) / 2))];
    s.rivets = s.rivets.filter(([u, v]) => pegs.every(([a, b]) => hypot(a - u, b - v) > 3) && held.every((x) => abs(x - u) > 4 || v > 1.5 || v < -BEAM.deep - 1.5));
    for (const [side, sign, y] of [['left', 1, y1 + GAP], ['right', -1, y0 - GAP]] as const) {
      for (let k = 0; k + 1 < ends.length; k++) {
        const within = [ends[k] + (k ? 0.1 : 0), V0, ends[k + 1] - (k + 2 < ends.length ? 0.1 : 0), V1];
        const mine = holes.filter((ring) => ring.some(([u]) => u > within[0] && u < within[2]));
        put(`truss-${side}-${k + 1}`, `Truss ${side} ${k + 1}`, steelSheet(T, s, t.thick, [1, 0, 0], [0, 0, 1], [0, y, 0], [0, sign, 0], { within, holes: mine }), [sign * 90, 0, 0]);
      }
      cuts.forEach((c, k) => {
        const inner = y - sign * SPLICE.thick, mine = pegs.filter(([u]) => abs(u - c) < SPLICE.at + 1);
        // An H: a plate over each chord and a strip between them, so that the truss stays open.
        const slab = (a: number, b: number, v0: number, v1: number) => box(c + a, min(y - sign * 0.05, inner), v0, c + b, max(y - sign * 0.05, inner), v1), wide = chord + 1.5;
        const plateOf = T.union(slab(-SPLICE.half, SPLICE.half, V0 + 0.3, V0 + wide), slab(-SPLICE.half, SPLICE.half, V1 - wide, V1 - 0.3), slab(-3.5, 3.5, V0 + 0.3, V1 - 0.3));
        put(`splice-${side}-${k + 1}`, `Splice plate ${side} ${k + 1}`, T.union(plateOf, ...mine.map(([u, v]) => own(own(own(work.wasm.Manifold.cylinder(t.thick - 0.4 + 0.5, SPLICE.peg / 2, SPLICE.peg / 2 - 0.15, 24)).rotate([-sign * 90, 0, 0])).translate([u, y - sign * 0.5, v])))), [sign * 90, 0, 0]);
      });
    }
  }
  return parts;
}

// ---- in a layout ----
/** A bridge of a layout: the sections it carries. */
export interface LayoutBridge { id: string; nodes: string[]; settings: TrussSettings }
export const MAX_BRIDGES = 40;

export function validateBridges(list: unknown, nodes: ReadonlySet<string>) {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.length > MAX_BRIDGES) throw Error('Invalid bridges in the layout file.');
  const seen = new Set<string>(), ids = new Set<string>();
  for (const b of list) {
    if (!/^[\w-]{1,100}$/.test(b?.id) || ids.has(b.id) || !Array.isArray(b.nodes) || !b.nodes.length || !b.nodes.every((id: unknown) => typeof id === 'string' && nodes.has(id) && !seen.has(id)) || new Set(b.nodes).size !== b.nodes.length) throw Error('Invalid bridge in the layout file.');
    ids.add(b.id);
    for (const id of b.nodes) seen.add(id);
    validateTruss({ ...TRUSS_DEFAULTS, ...b.settings });
  }
}
