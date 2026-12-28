// How off-road parts stand on the printer. On their side the layers follow the
// relief, so stones, bark and slopes come out far finer than in flat layers.
import type { Manifold, Vec3 } from '../types.ts';

type Posed = { solid: Manifold; printPose?: <T>(callback: (solid: Manifold) => T, sideDown?: boolean) => T };
function turned<P extends Posed>(part: P, turn: Vec3): P {
  part.printPose = function printPose<T>(this: Posed, callback: (solid: Manifold) => T, sideDown?: boolean): T {
    if (!sideDown) return callback(this.solid);
    const up = this.solid.rotate(turn), placed = up.translate([0, 0, -up.boundingBox().min[2]]);
    try {
      return callback(placed);
    } finally {
      up.delete();
      placed.delete();
    }
  };
  return part;
}
/** Standing on its right (sign 1) or left (-1) long side, seen along the road. */
export const onLongSide = <P extends Posed>(part: P, sign = 1) => turned(part, [sign * 90, 0, 0]);
/** Standing on its end: a log. */
export const onEnd = <P extends Posed>(part: P) => turned(part, [0, -90, 0]);
