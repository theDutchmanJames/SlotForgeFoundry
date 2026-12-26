// Benches for spectators, in a row along the track. Planked, like a wooden
// bench: the seat of planks with gaps between them, joined by cleats
// underneath, the back of planks joined by cleats behind, both on two end
// frames set in from the ends (legs, a bearer under the seat, a stretcher);
// the seat prints upside down, its planks on the plate and the cleats up,
// the back face down, the end frames flat. Or plain: a seat and back in one
// piece between two end frames, lying on the back. x along the row, y from
// the front (the track at negative y) back, z up.

import { kitShapes } from './kit-shapes.ts';
import { bendPlace, checkCurve, facets, type BendCurve } from './facets.ts';
import type { KitPart } from './building.ts';
import type { KitLayout, KitPartInfo, Rect } from './container-crane.ts';
import type { CrossSection, Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';
import { kindThickness, LEAST, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** A row of benches' settings, checked. */
export interface Bench {
  kind: 'bench';
  style: string;
  length: number;
  count: number;
  gap: number;
  seatHeight: number;
  backrest: boolean;
  /** Round a bend: the benches spread evenly over it, each turned to face the track; the gap follows. */
  curve: BendCurve | null;
}
/** A piece of a planked bench: which piece, its solid, how it prints and how it moves apart. */
export interface BenchPiece {
  key: string;
  solid: Manifold;
  pose: { flip?: boolean; outward?: Vec3; apart: Vec3 };
}

export const BENCH_DEFAULTS = Object.freeze({
  kind: 'bench',
  style: 'planks', // 'planks' or 'plain'
  length: 60, // one bench
  count: 3, // benches in the row
  gap: 12, // between two benches
  seatHeight: 14,
  backrest: true,
  curve: null, // { radius: at the front, angle: degrees, facing: 'in' | 'out' }
});
export const BENCH_LIMITS = limitsAt({
  length: [LEAST, 150],
  count: [1, 8],
  gap: [LEAST, 60],
  seatHeight: [LEAST, 20],
});
export const BENCH = thicknessTable({
  depth: 13, // the seat, front to back
  seat: 2.2, // thick
  back: [2.2, 11], // the back: thick, above the seat
  end: 2.5, // an end frame, thick
  leg: 2.5, // a leg, wide
  stretcher: [2, 2.5], // up from the floor, high
  plank: [4, 0.8, 1.6], // planks: about this wide, the gap between two, thick
  cleat: [2.5, 1.5], // a cleat under the planks: wide, thick
  inset: 5, // the end frames of a planked bench in from its ends
  bearer: 2, // under the seat, on an end frame
}, { seat: 'seat', back: ['seat', 0], end: 'post', plank: { role: 'seat', index: 2, scale: 1.6 / 2.2 } });
kindThickness('bench', { seat: 2.2, post: 2.5 });
const LABELS = { length: 'Length', count: 'Benches', gap: 'Gap', seatHeight: 'Seat height' };

/** The benches as kept: known settings only, each checked. */
// any: the benches' saved settings, checked here
export function validateBench(input: any): Bench {
  const b = { ...BENCH_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(b)) if (!Object.hasOwn(BENCH_DEFAULTS, key)) throw Error('The bench has an unknown setting: ' + key + '.');
  if (!['planks', 'plain'].includes(b.style)) throw Error('Choose planked or plain benches.');
  for (const [key, [min, max]] of Object.entries(BENCH_LIMITS))
    if (!Number.isFinite(b[key]) || b[key] < min || b[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + (key === 'count' ? '' : ' mm') + '.');
  if (!Number.isInteger(b.count)) throw Error('Benches are a whole number.');
  if (typeof b.backrest !== 'boolean') throw Error('Choose whether the benches have backs.');
  b.curve = checkCurve(b.curve, 'row of benches');
  if (b.curve) {
    const room = benchFacets(b).least(0, BENCH.depth);
    if (room < b.length + 1) throw Error('Along this curve there is ' + Math.max(0, Math.floor(room)) + ' mm for each bench of ' + b.length + ' mm: give it fewer or shorter benches, or a larger radius or angle.');
  }
  return b;
}

/** The benches' places round a bend: the middle of the row at the origin, its front towards negative y. */
export const benchFacets = (b: { count: number; curve: BendCurve | null }) => facets(b.curve!, b.count, bendPlace(b.curve!));
/** Their outline round a bend. */
export const benchOutline = (b: Bench): Ring => benchFacets(b).outline(0, BENCH.depth);
/** Where each bench starts along the row. */
export const benchStarts = (b: Bench) => Array.from({ length: b.count }, (_, k) => k * (b.length + b.gap));
/** The row on the table, [x0, y0, x1, y1]. */
export const benchFootprint = (b: Bench): Rect => [0, 0, b.count * b.length + (b.count - 1) * b.gap, BENCH.depth];
/** Planks across a width: how many, each how wide, where each starts. */
export function planksAcross(width: number) {
  const [pw, g] = BENCH.plank;
  const n = Math.max(1, Math.round((width + g) / (pw + g)));
  const w = (width - (n - 1) * g) / n;
  return Array.from({ length: n }, (_, k): Vec2 => [k * (w + g), k * (w + g) + w]);
}

/** The parts of the benches, without geometry. */
// any: as validateBench()
export function benchLayout(input: any): KitLayout<Bench> {
  const b = validateBench(input);
  const parts: KitPartInfo[] = [];
  const planked = b.style === 'planks';
  benchStarts(b).forEach((_, k) => {
    const n = b.count > 1 ? ' ' + (k + 1) : '';
    parts.push({ id: 'seat-' + (k + 1), name: (b.backrest && !planked ? 'Seat and back' : 'Seat') + n, role: 'wall' });
    if (planked && b.backrest) parts.push({ id: 'back-' + (k + 1), name: 'Back' + n, role: 'wall' });
    parts.push({ id: 'end-' + (k + 1) + '-left', name: 'End frame' + n + ', left', role: 'frame' }, { id: 'end-' + (k + 1) + '-right', name: 'End frame' + n + ', right', role: 'frame' });
  });
  return { building: b, parts };
}

/**
 * A planked bench from x0 to x1, its front at y0, standing on z0: a seat of
 * planks with gaps between them joined by cleats underneath, a back of
 * planks (if back > 0) joined by cleats behind, on two end frames set in
 * from its ends. depth front to back, seat the top of the seat above z0.
 * Returns its pieces: { key: 'seat' | 'back' | 'end-left' | 'end-right',
 * solid, pose: how it prints, and how it moves apart }.
 */
export function plankBench(wasm: Wasm, own: Own, { x0, x1, y0, z0, depth: D, seat: H, back: bh, inset: I }: { x0: number; x1: number; y0: number; z0: number; depth: number; seat: number; back: number; inset: number }): BenchPiece[] {
  const { box, poly, sweep } = kitShapes(wasm, own);
  const { end: et, leg: lw } = BENCH;
  const [sz, sh2] = BENCH.stretcher,
    [, , pt] = BENCH.plank,
    [cw, ct] = BENCH.cleat,
    br = BENCH.bearer;
  const rect = (a: number, z: number, c: number, w: number) => poly([[a, z], [c, z], [c, w], [a, w]]);
  const L = x1 - x0,
    under = H - pt;
  // The seat's planks reach back to the back legs, which rise behind them to carry the back.
  const SD = bh ? D - lw : D;
  // An end frame in (y, z): a leg at the front and the back, a bearer under
  // the seat's planks, a stretcher low between the legs.
  // A low bench has no room for the stretcher, a very low one a board for a bearer.
  const rung = Math.min(sz, under - br - sh2);
  const endCs = own(wasm.CrossSection.union([rect(0, 0, lw, under), rect(D - lw, 0, D, bh ? H + bh : under), ...(rung >= 0.4 ? [rect(0, rung, D, rung + sh2)] : []), rect(0, Math.max(0, under - br), D, under)]));
  // Cleats just inside each end frame, and in the middle of a long bench.
  const xs = [x0 + I + et, x0 + L - I - et - cw];
  if (L > 80) xs.push(x0 + L / 2 - cw / 2);
  const at = (m: Manifold) => own(m.translate([0, y0, z0]));
  const seatBits = planksAcross(SD).map(([a, c]) => box(x0, a, under, x1, c, H));
  for (const x of xs) seatBits.push(box(x, 0.4, under - ct, x + cw, SD - 0.4, under + 0.01));
  const out: BenchPiece[] = [{ key: 'seat', solid: at(own(wasm.Manifold.union(seatBits))), pose: { flip: true, apart: [0, 0, 10] } }];
  if (bh) {
    const backFront = SD - pt;
    const backBits = planksAcross(bh).map(([a, c]) => box(x0, backFront, H + a, x1, backFront + pt, H + c));
    for (const x of xs) backBits.push(box(x, backFront + pt - 0.01, H, x + cw, backFront + pt + ct, H + bh - 0.5));
    out.push({ key: 'back', solid: at(own(wasm.Manifold.union(backBits))), pose: { outward: [0, 1, 0], apart: [0, 8, 12] } });
  }
  for (const [side, a, dir] of [['left', x0 + I, [-1, 0, 0]], ['right', x0 + L - I - et, [1, 0, 0]]] as [string, number, Vec3][])
    out.push({ key: 'end-' + side, solid: at(sweep(endCs, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], a, a + et)), pose: { outward: dir, apart: [dir[0] * 6, 0, 0] } });
  return out;
}

/** The benches, built. */
// any: as validateBench()
export function buildBench(wasm: Wasm, input: any): KitPart[] {
  const b = validateBench(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const { poly, sweep } = kitShapes(wasm, own);
  const { depth: D, seat: st, end: et, leg: lw } = BENCH;
  const [bt, bh] = BENCH.back,
    [sz, sh2] = BENCH.stretcher;
  const H = b.seatHeight;
  const rect = (y0: number, z0: number, y1: number, z1: number) => poly([[y0, z0], [y1, z0], [y1, z1], [y0, z1]]);
  const across = (x0: number, x1: number, cs: CrossSection) => sweep(cs, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0, x1);
  const parts: KitPart[] = [];
  try {
    if (b.style === 'plain') {
      // The seat and back in (y, z): the seat under its top at H, the back up the back edge.
      const seatCs = own(wasm.CrossSection.union([rect(0, H - st, D, H), ...(b.backrest ? [rect(D - bt, H - 0.01, D, H + bh)] : [])]));
      // An end frame in (y, z): a leg at the front and at the back (rising with the back), a stretcher, a bearer under the seat.
      const endCs = own(wasm.CrossSection.union([rect(0, 0, lw, H), rect(D - lw, 0, D, b.backrest ? H + bh : H), rect(0, sz, D, sz + sh2), rect(0, H - st, D, H)]));
      benchStarts(b).forEach((x0, k) => {
        const n = b.count > 1 ? ' ' + (k + 1) : '';
        parts.push({ id: 'seat-' + (k + 1), name: (b.backrest ? 'Seat and back' : 'Seat') + n, role: 'wall', solid: across(x0 + et, x0 + b.length - et, seatCs), ...(b.backrest ? { outward: [0, -1, 0] } : { lie: [0, 0, 0] }), apart: [0, 0, 10] });
        for (const [side, a, c, out] of [['left', x0, x0 + et, [-1, 0, 0]], ['right', x0 + b.length - et, x0 + b.length, [1, 0, 0]]] as [string, number, number, Vec3][])
          parts.push({ id: 'end-' + (k + 1) + '-' + side, name: 'End frame' + n + ', ' + side, role: 'frame', solid: across(a, c, endCs), outward: out, apart: [out[0] * 6, 0, 0] });
      });
    } else {
      benchStarts(b).forEach((x0, k) => {
        const n = b.count > 1 ? ' ' + (k + 1) : '';
        for (const q of plankBench(wasm, own, { x0, x1: x0 + b.length, y0: 0, z0: 0, depth: D, seat: H, back: b.backrest ? bh : 0, inset: BENCH.inset })) {
          const name = ({ seat: 'Seat', back: 'Back', 'end-left': 'End frame', 'end-right': 'End frame' } as Record<string, string>)[q.key] + n + (q.key.startsWith('end') ? ', ' + q.key.slice(4) : '');
          const id = q.key.startsWith('end') ? 'end-' + (k + 1) + '-' + q.key.slice(4) : q.key + '-' + (k + 1);
          parts.push({ id, name, role: q.key.startsWith('end') ? 'frame' : 'wall', solid: q.solid, ...q.pose });
        }
      });
    }
    if (b.curve) {
      // Each bench on its own section of the curve, in the middle of it.
      const F = benchFacets(b),
        each = parts.length / b.count;
      parts.forEach((p, i) => {
        const k = Math.floor(i / each),
          { id, name, role, solid, ...pose } = p;
        parts[i] = { id, name, role, ...F.sectionPart(own, { ...pose, solid: own(solid.translate([-benchStarts(b)[k] - b.length / 2, 0, 0])) }, k) };
      });
    }
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const s of temp) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }
}
