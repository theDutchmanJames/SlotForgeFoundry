// Fence and gate as a kit of its own on the Buildings page: a straight row of
// sections with a gate in the middle. It stands in feet, or has pegs for the
// holes of a ground in the Track Planner. The sections are garden-fence.ts.
import { CONCRETED, FENCE_CAPS, FENCE_GATES, FENCE_LINES, FENCE_STYLES, FENCE_TOPS, GATE_STATES, LEAF_TURN, LINED, TOPPED, TRELLISED, fenceDepth, fenceGate, fencePosts, fenceSection, gatePegs, hungLeaf, pegOff, type FenceGate, type FenceLook } from './garden-fence.ts';
import { plainKind, type PlainPart } from './plain-kind.ts';
import { detailScale } from './thickness.ts';
import type { Vec3 } from '../types.ts';

// Up when it prints: the front lies on the plate.
const BACK_UP: Vec3 = [0, 1, 0];

type GardenFence = Omit<FenceLook, 'peg' | 'pegLong'> & { kind: string; count: number; length: number; gate: 'none' | FenceGate; gateState: string; gateWidth: number; stand: string; peg: number; pegLong: number };
/** The settings only some fences have. */
export const FENCE_ONLY: Readonly<Record<string, readonly string[]>> = Object.freeze({ top: TOPPED, line: LINED, trellis: TRELLISED, concrete: CONCRETED });
const FOOT = 3.6; // how high a foot is, at 1:32
const footHigh = () => Math.max(2.4, FOOT * detailScale());
const lookOf = (t: GardenFence): FenceLook => ({ ...t, pegLong: t.stand === 'feet' ? footHigh() - 0.9 : t.pegLong });
/** What stands in the row: the sections before the gate, the gate and those after it. */
function row(t: GardenFence) {
  const gate = t.gate !== 'none',
    before = gate ? Math.ceil(t.count / 2) : t.count,
    out: { x: number; len: number; gate: boolean; end: boolean }[] = [];
  let x = 0;
  for (let i = 0; i <= t.count; i++) {
    if (gate && i === before) {
      out.push({ x, len: t.gateWidth, gate: true, end: false });
      x += t.gateWidth + 0.15;
    }
    if (i === t.count) break;
    out.push({ x, len: t.length - 0.15, gate: false, end: i === t.count - 1 || (gate && i === before - 1) });
    x += t.length;
  }
  return { out, long: x };
}
export const gardenFence = plainKind<GardenFence>({
  kind: 'gardenfence',
  title: 'Fence and gate',
  hint: 'A fence in as many sections as you like, with a gate to match. Every section prints flat in one piece. It stands in feet of its own, or on pegs that plug into the holes of a ground in the Track Planner. A ground there can also have a fence of its own, all along its edge.',
  defaults: { kind: 'gardenfence', style: 'picket', count: 2, length: 80, height: 30, post: 3.2, postEvery: 40, board: 0, gap: 0, top: 'pointed', line: 'level', cap: 'none', trellis: false, concrete: false, gate: 'single', gateState: 'shut', gateWidth: 44, stand: 'feet', peg: 2.4, pegLong: 5 },
  limits: { count: [0, 12], length: [30, 180], height: [8, 90], post: [1.6, 10], postEvery: [10, 120], board: [0, 12], gap: [0, 6], gateWidth: [24, 180], peg: [1.2, 6], pegLong: [2, 20] },
  counts: ['count'],
  fields: [
    ['style', 'Fence', FENCE_STYLES],
    ['count', 'Sections of fence'],
    ['length', 'Length of a section'],
    ['height', 'Height'],
    ['post', 'Post thickness'],
    ['postEvery', 'Distance between posts'],
    ['board', 'Boards or bars, 0 as usual'],
    ['gap', 'Gap between them, 0 as usual'],
    ['top', 'Tops', FENCE_TOPS],
    ['line', 'Top line', FENCE_LINES],
    ['cap', 'Post caps', FENCE_CAPS],
    ['trellis', 'A trellis on top'],
    ['concrete', 'Concrete posts and foot board'],
    ['gate', 'Gate', [['none', 'None'], ...FENCE_GATES]],
    ['gateState', 'The gate stands', GATE_STATES],
    ['gateWidth', 'Width of the gate'],
    ['stand', 'It stands', [['feet', 'In feet of its own'], ['pegs', 'On pegs, for a ground with holes']]],
    ['peg', 'Peg thickness'],
    ['pegLong', 'Peg length'],
  ],
  check: (t) => { if (!t.count && t.gate === 'none') throw Error('Fence and gate: choose at least one section or a gate.'); },
  footprint: (t) => {
    const e = t.post + 5 * detailScale(), { long, out } = row(t), slides = t.gate === 'slide' && t.gateState !== 'shut', leaf = t.gate === 'none' || t.gateState === 'shut' ? 0 : slides ? 2 * t.post + 1 : t.gate === 'double' ? t.gateWidth / 2 : t.gateWidth;
    return [-e / 2, -e, Math.max(long, slides ? out.find((s) => s.gate)!.x + 1.95 * t.gateWidth : 0) + e / 2, Math.max(e, leaf)];
  },
  parts(t) {
    const k = detailScale(), look = lookOf(t), deep = fenceDepth(look), feet = t.stand === 'feet', base = feet ? footHigh() : look.pegLong, { out } = row(t), list: PlainPart[] = [], pegs: number[] = [];
    let n = 0;
    out.forEach((s, i) => {
      const side = (i - (out.length - 1) / 2) * 8;
      pegs.push(...(s.gate ? gatePegs(look, s.len) : fencePosts(look, s.len, s.end)).map((u) => s.x + u));
      if (!s.gate) return void list.push({ id: 'fence-' + ++n, name: 'Fence ' + n, role: 'frame', pose: BACK_UP, apart: [side, 0, 8], make: (T) => T.own(fenceSection(T.wasm, T.own, look, s.len, { end: s.end, k })).translate([s.x, 0, base]) });
      const shut = t.gateState === 'shut', build = (T: Parameters<PlainPart['make']>[0]) => {
        const g = fenceGate(T.wasm, T.own, look, s.len, t.gate as FenceGate, shut, k);
        T.own(g.frame);
        g.leaves.forEach((l) => T.own(l.solid));
        return g;
      };
      list.push({ id: 'gate', name: shut ? 'Gate' : 'Gate posts', role: 'frame', pose: BACK_UP, apart: [side, 0, 8], make: (T) => build(T).frame.translate([s.x, 0, base]) });
      if (!shut)
        for (let j = 0; j < (t.gate === 'double' ? 2 : 1); j++) {
          const a = t.gate === 'slide' ? 0 : ((j ? -1 : 1) * LEAF_TURN[t.gateState] * Math.PI) / 180, face: Vec3 = [-Math.sin(a), Math.cos(a), 0];
          list.push({ id: 'leaf-' + (j + 1), name: t.gate === 'double' ? 'Leaf ' + (j + 1) + ' of the gate' : 'Leaf of the gate', role: 'frame', pose: face, apart: [side, 14, 8], make: (T) => T.own(hungLeaf(T.own, build(T).leaves[j], j > 0, t.gate as FenceGate, t.gateState, deep)).translate([s.x, 0, base]) });
        }
    });
    if (feet) {
      // One foot to a post, or one for several that stand close together.
      const half = look.post / 2 + 2.4 * k, groups: number[][] = [];
      for (const x of pegs) if (groups.length && x - groups.at(-1)!.at(-1)! < 2 * half + 1) groups.at(-1)!.push(x); else groups.push([x]);
      groups.forEach((g, i) => list.push({
        id: 'foot-' + (i + 1), name: 'Foot ' + (i + 1), role: 'buildingBase', pose: 'up', apart: [0, 0, -8],
        make: (T) => {
          const a = g[0] - half, b = g.at(-1)! + half, y = deep / 2 + 3.4 * k, e = Math.min(1, 0.8 * k), p = Math.min(look.peg, deep) / 2 + 0.12, o = pegOff(look), h = base - 0.02;
          const block = T.own(T.wasm.Manifold.hull([[a, 0], [b, 0], [a + e, h], [b - e, h]].flatMap(([x, z], j): Vec3[] => [[x, j > 1 ? -y + e : -y, z], [x, j > 1 ? y - e : y, z]])));
          return T.minus(block, ...g.map((x) => T.box(x - p, o - p, 0.6, x + p, o + p, base + 1)));
        },
      }));
    }
    return list;
  },
  about: (t, fmt) => (t.count ? t.count + (t.count === 1 ? ' section' : ' sections') + ' of fence of ' + fmt(t.length) + ' mm' : 'No fence') + (t.gate === 'none' ? '' : ' and a gate of ' + fmt(t.gateWidth) + ' mm') + ', ' + fmt(t.height) + ' mm high.',
  printing: 'The fence and the gate print flat, the front down, the feet as they stand; no supports.',
  steps: (t) => [
    t.stand === 'feet' ? 'Push the pegs of the fence into the feet, with a drop of glue.' : 'Push the pegs into the holes of the ground: round, ' + 'and a little wider than the peg from corner to corner.',
    ...(t.gate !== 'none' && t.gateState !== 'shut' ? ['Glue the gate to its posts, as far open as you like.'] : []),
  ],
});
