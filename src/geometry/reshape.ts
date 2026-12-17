// Round & resize (STL Edit → Change the part): a whole part, any shape, with its outside edges rounded, its
// inside corners filled, or both, to a radius; or grown or shrunk all round by a distance, so printed parts fit
// (a peg 0.15 mm smaller fits its hole). A detailed part goes through its distance field on the native engine;
// a part of few flat faces takes exact Minkowski steps with a ball, which are quick for it.
import { vdbOf } from '../native/manifold.ts';
import { offsetSolid } from './shell-simplify.ts';
import type { Manifold, Own, Wasm } from '../types.ts';

/** What Round & resize does: round edges (outside, inside or both) to a radius, or offset by a distance. */
export type ReshapeMode = 'outside' | 'inside' | 'both' | 'offset';
export interface ReshapeOp {
  type: 'reshape';
  mode: ReshapeMode;
  /** The radius (rounding), or the distance, out (+) or in (−), in mm. */
  amount: number;
  /** The detail of the distance field, mm; none: chosen from the part and the amount. */
  detail?: number;
}
export const RESHAPE_MODES: readonly ReshapeMode[] = ['outside', 'inside', 'both', 'offset'];

export function checkReshape(op: { mode?: unknown; amount?: unknown; detail?: unknown }) {
  if (!RESHAPE_MODES.includes(op.mode as ReshapeMode)) throw Error('Choose to round the outside edges, fill the inside corners, both, or grow or shrink.');
  const amount = op.amount as number;
  if (!Number.isFinite(amount) || amount === 0) throw Error('Enter a size other than 0 mm.');
  if (op.mode !== 'offset' && amount < 0) throw Error('A rounding radius is above 0 mm.');
  if (Math.abs(amount) > 100) throw Error('Round or resize by 100 mm at most.');
  if (op.detail != null && !((op.detail as number) > 0)) throw Error('Choose a detail above 0 mm, or leave it empty.');
}

/**
 * The detail a part is worked at: a fifth of a rounding radius (so the round is smooth), at most a
 * three-hundredth of the part; for a resize, a thousandth of the part. Never finer than a three-thousandth of it.
 */
export function reshapeDetail(size: number, op: Pick<ReshapeOp, 'mode' | 'amount'>) {
  const wanted = op.mode === 'offset' ? size / 1000 : Math.min(op.amount / 5, size / 300);
  return Math.max(wanted, size / 3000);
}

export function reshapeSolid(wasm: Wasm, solid: Manifold, op: ReshapeOp, own: Own): Manifold {
  checkReshape(op);
  const box = solid.boundingBox();
  const size = Math.max(...box.max.map((x, i) => x - box.min[i]));
  const vdb = vdbOf(wasm);
  if (op.mode === 'offset') {
    // A shrink that leaves nothing is said.
    const out = offsetSolid(wasm, solid, op.amount, own);
    if (out.isEmpty()) throw Error('Shrinking by ' + -op.amount + ' mm leaves nothing of this part.');
    return out;
  }
  const r = op.amount;
  if (vdb && solid.numTri() > 1000) return own(vdb.round(solid, r, op.detail ?? reshapeDetail(size, op), op.mode));
  // Few flat faces: in by the radius then out again rounds the outside edges; out then in fills the corners.
  let out = solid;
  if (op.mode === 'outside' || op.mode === 'both') {
    const inner = offsetSolid(wasm, out, -r, own);
    if (inner.isEmpty()) throw Error('A radius of ' + r + ' mm is more than this part is thick.');
    out = offsetSolid(wasm, inner, r, own);
  }
  if (op.mode === 'inside' || op.mode === 'both') out = offsetSolid(wasm, offsetSolid(wasm, out, r, own), -r, own);
  return out;
}
