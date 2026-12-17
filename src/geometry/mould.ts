// Make a mould (STL Edit → Change the part): the negative of a part in a block, split in two halves at a
// parting height, for casting resin, plaster, wax or silicone. The halves locate on round keys (bumps on the
// lower half, sockets in the upper), and a pour hole runs from the part's highest point up through the top.
// The cavity can be a little larger than the part, so a cast part comes out at its size or the halves close.
import { offsetSolid } from './shell-simplify.ts';
import type { Manifold, Own, Wasm } from '../types.ts';

export interface MouldOp {
  type: 'mould';
  /** The block's wall round the part, mm. */
  margin: number;
  /** The cavity larger than the part all round by this, mm (0: the part exactly). */
  clearance: number;
  /** The height the halves part at, mm; none: where the part is widest, so it comes out of both halves. */
  split?: number;
  /** Round keys at the block's corners, so the halves go together one way only. */
  keys: boolean;
  /** The pour hole across, mm (0: none). */
  sprue: number;
}

export function checkMould(op: { margin?: unknown; clearance?: unknown; split?: unknown; keys?: unknown; sprue?: unknown }) {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
  if (!(n(op.margin) >= 2 && n(op.margin) <= 50)) throw Error('Choose a mould wall of 2 to 50 mm.');
  if (!(n(op.clearance) >= 0 && n(op.clearance) <= 2)) throw Error('Choose a clearance of 0 to 2 mm.');
  if (!(n(op.sprue) >= 0 && n(op.sprue) <= 20)) throw Error('Choose a pour hole of 0 to 20 mm across.');
  if (op.split != null && !Number.isFinite(op.split)) throw Error('Choose a parting height, or leave it empty for the widest place.');
  if (typeof op.keys !== 'boolean') throw Error('Choose whether the halves have keys.');
}

/** The height a part is widest at: where its slice is largest, so it comes out of both halves. */
export function widestHeight(part: Manifold, own: Own) {
  const box = part.boundingBox();
  const lo = box.min[2],
    hi = box.max[2];
  let best = (lo + hi) / 2,
    area = -1;
  for (let i = 1; i < 40; i++) {
    const z = lo + ((hi - lo) * i) / 40;
    const a = own(part.slice(z)).area();
    if (a > area + 1e-9) (area = a), (best = z);
  }
  return best;
}

/** The two halves: the lower (with the key bumps) and the upper (with the sockets and the pour hole). */
export function mouldHalves(wasm: Wasm, part: Manifold, op: MouldOp, own: Own) {
  checkMould(op);
  const box = part.boundingBox();
  const split = op.split ?? widestHeight(part, own);
  if (!(split > box.min[2] && split < box.max[2])) throw Error('Part the mould within the part’s height, between ' + box.min[2].toFixed(1) + ' and ' + box.max[2].toFixed(1) + ' mm.');
  const m = op.margin;
  const lo = box.min.map((v) => v - m),
    hi = box.max.map((v) => v + m);
  const block = own(own(wasm.Manifold.cube([hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]])).translate(lo as [number, number, number]));
  const cavity = op.clearance > 0 ? offsetSolid(wasm, part, op.clearance, own) : part;
  let mould = own(block.subtract(cavity));
  if (op.sprue > 0) {
    // From the part's highest point straight up and out of the top.
    const mesh = part.getMesh();
    let top = 0;
    for (let v = 1; v < mesh.numVert; v++) if (mesh.vertProperties[v * mesh.numProp + 2] > mesh.vertProperties[top * mesh.numProp + 2]) top = v;
    const [x, y, z] = [0, 1, 2].map((c) => mesh.vertProperties[top * mesh.numProp + c]);
    const r = op.sprue / 2;
    const sprue = own(own(wasm.Manifold.cylinder(hi[2] - z + r + 1, r, r, 32)).translate([x, y, z - r]));
    mould = own(mould.subtract(sprue));
  }
  const [above, below] = mould.splitByPlane([0, 0, 1], split).map(own);
  if (above.isEmpty() || below.isEmpty()) throw Error('The mould did not part in two at this height.');
  let lower = below,
    upper = above;
  if (op.keys) {
    // A half-ball at each corner of the block's wall, as big as the wall allows: up from the lower half into a
    // socket in the upper, which is larger by the clearance (at least 0.15 mm) so they close.
    const r = Math.min(m * 0.3, 5);
    const gap = Math.max(op.clearance, 0.15);
    for (const [x, y] of [
      [lo[0] + m / 2, lo[1] + m / 2],
      [hi[0] - m / 2, lo[1] + m / 2],
      [hi[0] - m / 2, hi[1] - m / 2],
      [lo[0] + m / 2, hi[1] - m / 2],
    ]) {
      const ball = own(own(wasm.Manifold.sphere(r, 32)).translate([x, y, split]));
      lower = own(lower.add(own(ball.trimByPlane([0, 0, 1], split))));
      upper = own(upper.subtract(own(own(wasm.Manifold.sphere(r + gap, 32)).translate([x, y, split]))));
    }
  }
  return { lower, upper, split };
}
