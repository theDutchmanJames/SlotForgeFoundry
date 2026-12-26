// The fence along the edge of a ground: its sections and gates, the holes
// their pegs go in, and the files they print from. The holes are placed from
// the fence itself, so they fit however it runs round a bend.
import { FENCE_CAPS, FENCE_GATES, FENCE_LINES, FENCE_STYLES, FENCE_TOPS, GATE_STATES, fenceDepth, fenceGate, fencePosts, fenceRow, fenceSection, gatePegs, holeFor, hungLeaf, isWooden, pegOff, type FenceGate, type FenceLook, type FencePlace, type FenceStyle } from './garden-fence.ts';
import { painted } from './building-texture.ts';
import { plateRoom } from './building-cuts.ts';
import type { PlateSize } from './drive-through.ts';
import type { Manifold, Own, Vec2, Wasm } from '../types.ts';

export const GROUND_FENCES = Object.freeze([['none', 'None'] as const, ...FENCE_STYLES]);
export const FENCE_EDGES = Object.freeze([
  ['track', 'Beside the track'],
  ['outer', 'Along the outer edge'],
  ['all', 'Along every edge'],
] as const);
export const FENCE_COLOURS = Object.freeze([
  ['usual', 'As usual for it'],
  ['white', 'White'],
  ['brown', 'Brown'],
  ['black', 'Black'],
  ['green', 'Green'],
  ['grey', 'Steel grey'],
] as const);
const COLOURS: Record<string, number> = { white: 0xe8e5dc, brown: 0x8a6440, black: 0x2c2e31, green: 0x3f6148, grey: 0x9aa0a5 };

/** The settings of a ground's fence, as they lie in the ground itself. */
export interface GroundFence {
  fence: 'none' | FenceStyle;
  fenceOn: (typeof FENCE_EDGES)[number][0];
  fenceFlip: boolean;
  fenceInset: number;
  fenceHeight: number;
  fenceSection: number;
  fencePost: number;
  fenceEvery: number;
  fenceBoard: number;
  fenceGap: number;
  fenceTop: FenceLook['top'];
  fenceLine: FenceLook['line'];
  fenceCap: FenceLook['cap'];
  fenceTrellis: boolean;
  /** Concrete posts, and a concrete board along the foot. */
  fenceConcrete: boolean;
  /** It goes up and down with the hills; otherwise the ground stays level under it. */
  fenceFollows: boolean;
  fenceColour: (typeof FENCE_COLOURS)[number][0];
  fencePeg: number;
  fencePegLong: number;
  fenceLoose: number;
  fenceGates: number;
  fenceGateWidth: number;
  fenceGateShift: number;
  fenceGateKind: FenceGate;
  fenceGateState: (typeof GATE_STATES)[number][0];
}
export const FENCE_DEFAULTS: Readonly<GroundFence> = Object.freeze({
  fence: 'none',
  fenceOn: 'all',
  fenceFlip: false,
  fenceInset: 5,
  fenceHeight: 30,
  fenceSection: 80,
  fencePost: 3.2,
  fenceEvery: 40,
  fenceBoard: 0,
  fenceGap: 0,
  fenceTop: 'pointed',
  fenceLine: 'level',
  fenceCap: 'none',
  fenceTrellis: false,
  fenceConcrete: false,
  fenceFollows: false,
  fenceColour: 'usual',
  fencePeg: 2.4,
  fencePegLong: 5,
  fenceLoose: 0.3,
  fenceGates: 0,
  fenceGateWidth: 50,
  fenceGateShift: 0,
  fenceGateKind: 'single',
  fenceGateState: 'shut',
});
export const FENCE_LIMITS = Object.freeze({
  fenceInset: [2, 100, 'Fence from the edge', 'mm'],
  fenceHeight: [8, 120, 'Fence height', 'mm'],
  fenceSection: [30, 240, 'Longest section', 'mm'],
  fencePost: [1.6, 10, 'Post thickness', 'mm'],
  fenceEvery: [10, 120, 'Distance between posts', 'mm'],
  fenceBoard: [0, 12, 'Width of boards or bars', 'mm'],
  fenceGap: [0, 6, 'Gap between them', 'mm'],
  fencePeg: [1.2, 6, 'Peg thickness', 'mm'],
  fencePegLong: [2, 20, 'Peg length', 'mm'],
  fenceLoose: [0, 1, 'Looseness of the pegs', 'mm'],
  fenceGates: [0, 12, 'Gates', ''],
  fenceGateWidth: [24, 200, 'Gate width, posts included', 'mm'],
  fenceGateShift: [0, 100, 'Move the gates along', '%'],
} as const satisfies Partial<Record<keyof GroundFence, readonly [number, number, string, string]>>);
/** The lists a fence is chosen from. */
export const FENCE_LISTS = Object.freeze({
  fence: GROUND_FENCES,
  fenceOn: FENCE_EDGES,
  fenceTop: FENCE_TOPS,
  fenceLine: FENCE_LINES,
  fenceCap: FENCE_CAPS,
  fenceColour: FENCE_COLOURS,
  fenceGateKind: FENCE_GATES,
  fenceGateState: GATE_STATES,
}) as Readonly<Record<string, readonly (readonly [string, string])[]>>;
export const fenceColour = (g: Pick<GroundFence, 'fence' | 'fenceColour'>) =>
  COLOURS[g.fenceColour] ?? (g.fence === 'picket' ? COLOURS.white : g.fence === 'railing' || g.fence === 'iron' ? COLOURS.black : isWooden(g.fence) ? COLOURS.brown : COLOURS.grey);

/** A fence laid out along the ground: its sections, the holes for it, and the height it stands at. */
export interface FencePlan {
  places: FencePlace[];
  pegs: Vec2[];
  /** The holes: how wide, and how deep below `base`. */
  hole: number;
  deep: number;
  base: number;
}
export const NO_FENCE: Readonly<FencePlan> = Object.freeze({ places: [], pegs: [], hole: 0, deep: 0, base: 0 });
const UNDER = 0.8; // left of the ground under a hole
const SPARE = 0.4; // a hole goes on this far below its peg

export const fenceLook = (g: GroundFence, pegLong: number): FenceLook => ({
  style: g.fence === 'none' ? 'picket' : g.fence,
  height: g.fenceHeight,
  post: g.fencePost,
  postEvery: g.fenceEvery,
  board: g.fenceBoard,
  gap: g.fenceGap,
  top: g.fenceTop,
  line: g.fenceLine,
  cap: g.fenceCap,
  trellis: g.fenceTrellis,
  concrete: g.fenceConcrete,
  peg: g.fencePeg,
  pegLong,
});
const turned = (p: FencePlace, u: number, v: number): Vec2 => {
  const t = (p.turn * Math.PI) / 180;
  return [p.at[0] + u * Math.cos(t) - v * Math.sin(t), p.at[1] + u * Math.sin(t) + v * Math.cos(t)];
};
/**
 * Lays the fence along lines that already keep `fenceInset` from the edge,
 * where `keep` wants it, on a ground whose surface is `base` high there.
 */
export function layFence(g: GroundFence, lines: readonly (readonly (readonly number[])[])[], keep: (p: Vec2) => boolean, base: number, plate: PlateSize | null = null): FencePlan {
  if (g.fence === 'none') return NO_FENCE;
  const room = plate ? plateRoom(plate).long : Infinity;
  if (g.fenceGates && g.fenceGateWidth > room) throw Error('The gate is wider than your print plate: ' + Math.floor(room) + ' mm at most.');
  const long = Math.max(0, Math.min(g.fencePegLong, base - UNDER - SPARE)),
    look = fenceLook(g, long),
    deep = fenceDepth(look),
    around = lines.map((l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0)),
    longest = around.indexOf(Math.max(...around));
  const places = lines.flatMap((line, i) =>
    fenceRow(g.fenceFlip ? [...line].reverse() : line, {
      section: Math.min(g.fenceSection, room / 1.06),
      deep,
      // The gates go in the longest row.
      gates: i === longest ? g.fenceGates : 0,
      gate: g.fenceGateWidth,
      shift: g.fenceGateShift / 100,
      keep,
    }),
  );
  const pegs = long < 1.5 ? [] : places.flatMap((p) => (p.gate ? gatePegs(look, p.len) : fencePosts(look, p.len, p.end)).map((u) => turned(p, u, pegOff(look))));
  return { places, pegs, hole: holeFor(Math.min(g.fencePeg, deep), g.fenceLoose), deep: long + SPARE, base };
}
const pegOf = (plan: Pick<FencePlan, 'pegs' | 'deep'>) => (plan.pegs.length ? plan.deep - SPARE : 0);

/** The different sections of a fence and how many there are of each, gates last. */
export interface FenceKind {
  len: number;
  end: boolean;
  gate: boolean;
  /** How far it goes up for every mm along it. */
  rise: number;
  count: number;
}
const STEP = 0.05; // slopes are rounded to this, so that most sections are alike
const STEEPEST = 1;
/**
 * A fence set on a ground that goes up and down: every section slopes, in a
 * few slopes only, and begins where the one before it ends. Gates stay level.
 */
export function followed(places: readonly FencePlace[], height: (x: number, y: number) => number): FencePlace[] {
  const n = places.length, end = (p: FencePlace) => turned(p, p.len, 0), meets = (i: number, j: number) => { const a = end(places[i]), b = places[j].at; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 6; };
  const joined = places.map((_, i) => meets((i + n - 1) % n, i)), out: FencePlace[] = places.map((p) => ({ ...p, z: 0, rise: 0 }));
  // From the start of each row; a closed one starts anywhere.
  let first = joined.indexOf(false);
  const closed = first < 0;
  if (closed) first = 0;
  let z = 0, began = 0;
  for (let k = 0; k < n; k++) {
    const i = (first + k) % n, p = out[i];
    if (!k || !joined[i]) began = z = Math.round(height(...p.at) * 10) / 10;
    p.z = z;
    if (!p.gate) {
      const last = closed && k === n - 1, to = last ? began : height(...end(p)), slope = (to - z) / p.len;
      p.rise = Math.abs(to - z) < 0.05 ? 0 : Math.max(-STEEPEST, Math.min(STEEPEST, last ? Math.round(slope * 1000) / 1000 : Math.round(slope / STEP) * STEP));
      p.rise = Math.round(p.rise * 1000) / 1000;
      z += p.rise * p.len;
    }
  }
  return out;
}
export function fenceKinds(places: readonly FencePlace[]): FenceKind[] {
  const kinds = new Map<string, FenceKind>();
  for (const { len, end, gate, rise = 0 } of places) {
    const key = [len, end, gate, rise].join(),
      kind = kinds.get(key);
    if (kind) kind.count++;
    else kinds.set(key, { len, end, gate, rise, count: 1 });
  }
  return [...kinds.values()].sort((a, b) => Number(a.gate) - Number(b.gate) || b.count - a.count || b.len - a.len);
}
/** One kind of section, standing at the origin, and the leaves of a gate that is not shut. The caller owns them. */
function made(wasm: Wasm, own: Own, g: GroundFence, peg: number, kind: Pick<FenceKind, 'len' | 'end' | 'gate'> & { rise?: number }) {
  const look = fenceLook(g, peg);
  if (!kind.gate) {
    const solid = fenceSection(wasm, own, look, kind.len, { end: kind.end, paint: (s) => painted(own, s, 'trim') });
    // Up a slope every post stays upright.
    return { solid: kind.rise ? own(solid).transform([1, 0, kind.rise, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) : solid, leaves: [] };
  }
  const { frame, leaves } = fenceGate(wasm, own, look, kind.len, g.fenceGateKind, g.fenceGateState === 'shut');
  return { solid: frame, leaves };
}
/** The whole fence where it stands, for the 3D view. The caller deletes the solids. */
export function standFence(wasm: Wasm, g: GroundFence, plan: FencePlan): { id: string; name: string; solid: Manifold }[] {
  const temp = new Set<{ delete(): void }>(),
    own: Own = (s) => (temp.add(s), s),
    out: { id: string; name: string; solid: Manifold }[] = [];
  try {
    const kinds = new Map<string, ReturnType<typeof made>>();
    plan.places.forEach((p, i) => {
      const key = [p.len, p.end, p.gate, p.rise ?? 0].join();
      if (!kinds.has(key)) {
        const m = made(wasm, own, g, pegOf(plan), p);
        own(m.solid);
        m.leaves.forEach((l) => own(l.solid));
        kinds.set(key, m);
      }
      const { solid, leaves } = kinds.get(key)!,
        stand = (s: Manifold) => own(s.rotate([0, 0, p.turn])).translate([p.at[0], p.at[1], plan.base + (p.z ?? 0)]);
      out.push({ id: 'fence-' + (i + 1), name: (p.gate ? 'Gate ' : 'Fence ') + (i + 1), solid: stand(solid) });
      leaves.forEach((l, j) => {
        const hung = own(hungLeaf(own, l, j > 0, g.fenceGateKind, g.fenceGateState, fenceDepth(fenceLook(g, 0)), g.fenceFlip));
        out.push({ id: 'fence-' + (i + 1) + '-leaf-' + (j + 1), name: 'Leaf ' + (j + 1) + ' of gate ' + (i + 1), solid: stand(hung) });
      });
    });
    return out;
  } catch (e) {
    for (const p of out) p.solid.delete();
    throw e;
  } finally {
    for (const s of temp) s.delete();
  }
}
/** The files a kind of section prints from: itself, and every leaf of an open gate. */
export const fenceLeaves = (g: GroundFence, kind: Pick<FenceKind, 'gate'>) => (!kind.gate || g.fenceGateState === 'shut' ? 0 : g.fenceGateKind === 'double' ? 2 : 1);
/** One kind of section as it prints: flat, its front on the plate. leaf: that leaf of its gate. The caller deletes it. */
export function lyingFence(wasm: Wasm, g: GroundFence, plan: Pick<FencePlan, 'pegs' | 'deep'>, kind: Pick<FenceKind, 'len' | 'end' | 'gate'> & { rise?: number }, leaf = 0): Manifold {
  const temp = new Set<{ delete(): void }>(),
    own: Own = (s) => (temp.add(s), s);
  try {
    const m = made(wasm, own, g, pegOf(plan), kind);
    own(m.solid);
    m.leaves.forEach((l) => own(l.solid));
    // (x, y, z) to (x, -z, y): the front, at -y, goes down.
    const flat = own((leaf ? m.leaves[leaf - 1].solid : m.solid).rotate([90, 0, 0])),
      { min } = flat.boundingBox();
    return flat.translate([-min[0], -min[1], -min[2]]);
  } finally {
    for (const s of temp) s.delete();
  }
}
