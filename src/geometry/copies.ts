// Copies of a whole part: one beside it, mirrored, in a row or in a circle.
// Every copy is a part of its own; the part itself stays where it is.

/** A saved step that copies a whole part. */
export interface CopiesOp {
  id: string;
  kind: 'copy' | 'mirror' | 'row' | 'ring';
  axis: 'x' | 'y' | 'z';
  /** The part itself counted. */
  count: number;
  /** Room between two copies, in mm; a ring has its own radius. */
  gap: number;
  /** A ring: how far round it goes, in degrees. */
  angle: number;
  /** A ring: from its middle to the middle of the part; left out, just wide enough. */
  radius?: number;
  /** Mirror: keep the part, and put the mirrored one beside it. */
  keep: boolean;
}
interface Box {
  min: readonly number[];
  max: readonly number[];
}
/** Column by column, as Manifold takes it. */
type Matrix = [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];

export const MAX_COPIES = 60;
const AXES = ['x', 'y', 'z'];
const moved = (by: number[]): Matrix => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, by[0], by[1], by[2], 1];

// any: a saved step, checked here
export function validateCopies(op: any) {
  if (!['copy', 'mirror', 'row', 'ring'].includes(op.kind) || !AXES.includes(op.axis))
    throw Error('A saved copy step has an unknown kind or direction.');
  if (!Number.isInteger(op.count) || op.count < 2 || op.count > MAX_COPIES)
    throw Error('Choose from 2 to ' + MAX_COPIES + ' copies, the part itself counted.');
  if (!Number.isFinite(op.gap) || Math.abs(op.gap) > 10000) throw Error('Enter the gap between the copies.');
  if (!Number.isFinite(op.angle) || op.angle === 0 || Math.abs(op.angle) > 360)
    throw Error('A circle of copies goes round by up to 360°.');
  if (op.radius !== undefined && !(op.radius > 0 && op.radius <= 10000)) throw Error('The circle needs a radius above 0.');
  if (typeof op.keep !== 'boolean') throw Error('Choose whether the mirrored part replaces the original.');
}

/** Whether the step replaces the part instead of adding parts. */
export const replacesPart = (op: Pick<CopiesOp, 'kind' | 'keep'>) => op.kind === 'mirror' && !op.keep;

/** The radius of a ring on which the parts just clear each other. */
export function ringRadius(op: CopiesOp, box: Box) {
  if (op.radius !== undefined) return op.radius;
  const across = Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1]) + 5;
  const step = ringStep(op);
  return Math.max(across / 2, across / (2 * Math.sin(Math.min(Math.abs(step), 180) * (Math.PI / 360))));
}
// All the way round, the last copy would land on the first.
const ringStep = (op: CopiesOp) => op.angle / (Math.abs(op.angle) >= 360 ? op.count : op.count - 1);

/** Where each copy goes, from the place of the part itself. */
export function copyMatrices(op: CopiesOp, box: Box): Matrix[] {
  const i = AXES.indexOf(op.axis),
    size = box.max[i] - box.min[i];
  if (op.kind === 'mirror') {
    const flat: Matrix = moved([0, 0, 0]);
    flat[i * 5] = -1;
    // Turned about its own middle, or about a plane half a gap beside it.
    flat[12 + i] = op.keep ? 2 * box.max[i] + op.gap : box.min[i] + box.max[i];
    return [flat];
  }
  if (op.kind === 'ring') {
    const step = (ringStep(op) * Math.PI) / 180,
      cx = (box.min[0] + box.max[0]) / 2 - ringRadius(op, box),
      cy = (box.min[1] + box.max[1]) / 2;
    return Array.from({ length: op.count - 1 }, (_, n) => {
      const c = Math.cos(step * (n + 1)),
        s = Math.sin(step * (n + 1));
      return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, cx - c * cx + s * cy, cy - s * cx - c * cy, 0, 1];
    });
  }
  const count = op.kind === 'copy' ? 2 : op.count;
  return Array.from({ length: count - 1 }, (_, n) => {
    const by = [0, 0, 0];
    by[i] = (size + op.gap) * (n + 1);
    return moved(by);
  });
}
