// The Rocker insert of a turnout: one blade that the cars rock over.
//
// It is the Hand-set point's blade and pivot, carried on past the pivot by a
// HEEL. The heel is the nose of the island between the two slots, under the
// road's fixed roof: in each position one face of it is flush with the wall
// of its slot, and the other stands into the slot the blade sends the next
// car into, most at its tip. The car's guide pushes that face back as it
// passes, along the blade's own swing angle: the blade rocks over and the
// heel now stands into the other slot.
//
// What holds the blade is printed with it: a thin DETENT FINGER reaches on
// from the heel along the middle of the island, in a pocket of the insert.
// At its tip a nub stands down to the blade's underside, so the finger prints
// as a short bridge from the heel to the nub. The nub rests on one side of a
// low RIDGE in the pocket floor; changing over, it rides over the ridge and
// the finger bends up a little. At rest the finger is straight.
//
// All in the frame where the branch turns to +Y; `sign` mirrors it for a
// right-hand turnout. Plain arithmetic here and the plans of the parts;
// turnout-piece.js builds the solids.
import type { Ring, Vec2 } from '../types.ts';
import type { InsertLayout, InsertSettings } from './turnout-alternating.ts';

/** The heights of the Rocker insert's parts, from the table. */
export interface RockerHeights {
  blade: number;
  heelTop: number;
  fingerBottom: number;
  fingerTop: number;
  pocketFloor: number;
  pocketTop: number;
}

export const ROCKER = Object.freeze({
  out: 0.9, // the heel stands this far into a slot at its tip
  fingerLength: 20,
  fingerWidth: 3.5,
  fingerThickness: 0.8,
  nubRadius: 0.5, // across, at its base; it stands nubHeight down
  nubHeight: 0.5,
  ridge: 0.35, // height of the ridge in the pocket floor
  ridgeHalf: 0.4, // half its width at the floor
  ridgeLength: 2.4,
  clearance: 0.2, // round the heel's and the finger's swing
  lift: 0.6, // room above the finger to bend over the ridge
  roofGap: 0.25, // the heel stops this far under the road's fixed roof
  minIsland: 1.2, // insert left each side of the finger's pocket
});

const rotate = ([x, y]: Vec2, [cx, cy]: Vec2, a: number): Vec2 => [
  cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
  cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
];

/**
 * Where the heel, the finger and the ridge go, for the turnout layout
 * `layout` (turnoutLayout). Throws when the turnout leaves no room.
 */
export function rockerLayout(p: InsertSettings, layout: InsertLayout) {
  const R = ROCKER;
  const { fork, sign, cutLanes } = layout;
  const H = p.height,
    floor = H - p.slotDepth,
    half = p.slotWidth / 2;
  const roofBottom = H - p.braidDepth - 0.8;
  const theta = Math.abs(fork.swing);
  // Into the frame where the branch turns to +Y, and back.
  const flip = ([x, y]: Vec2): Vec2 => [x, sign * y];
  const pivot = flip(fork.heel);
  const heelLength = R.out / theta;
  const lane = cutLanes[1].map(flip);
  const normals = lane.map((_q, i): Vec2 => {
    const a = lane[Math.max(0, i - 1)],
      b = lane[Math.min(lane.length - 1, i + 1)];
    const t: Vec2 = [b[0] - a[0], b[1] - a[1]],
      n = Math.hypot(...t);
    return [-t[1] / n, t[0] / n];
  });
  // The island side of each slot.
  const branchWall = lane.map(([x, y], i): Vec2 => [x - normals[i][0] * half, y - normals[i][1] * half]);
  const branchWallAt = (x: number) => {
    for (let i = 1; i < branchWall.length; i++)
      if ((branchWall[i - 1][0] - x) * (branchWall[i][0] - x) <= 0) {
        const [a, b] = [branchWall[i - 1], branchWall[i]];
        return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
      }
    return null;
  };
  const x0 = pivot[0],
    x1 = pivot[0] + heelLength;
  // The heel, set straight on (turned back half a swing from its middle): in
  // the middle of its swing it lies between the main slot's wall turned back
  // half a swing and the branch slot's turned on half a swing.
  const turnLine = (pts: Ring, a: number) => pts.map((q) => rotate(q, pivot, a));
  const sample = (from: number, to: number, n = 24) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  const xs = sample(x0 - 2, x1 + 2);
  const mainWall = xs.map((x): Vec2 => [x, half]);
  const branchLine = xs.map((x) => [x, branchWallAt(x)]);
  if (branchLine.some(([, y]) => y == null || y <= half + 2))
    throw Error('The two slots part too late for the Rocker insert’s heel. Use a smaller Branch radius or a larger Branch angle.');
  const middle = {
    low: turnLine(mainWall, -theta / 2),
    // Every point of branchLine has its y: the check above throws otherwise.
    high: turnLine(branchLine as Ring, theta / 2),
  };
  // The finger runs on from the heel along the middle of the island.
  const fx0 = x1 - 0.5,
    fx1 = x1 + R.fingerLength;
  const fingerMid = x1 + R.fingerLength / 2;
  const yb = branchWallAt(fx1);
  if (yb == null) throw Error('The Rocker insert’s finger reaches past the branch slot. Use a smaller Branch radius or a larger Branch angle.');
  // The wall is one connected line that reaches x1 (checked by branchLine) and fx1 (checked
  // just above), so it reaches every x between them: fingerMid and fx0 = x1 - 0.5 too.
  const fy = (half + branchWallAt(fingerMid)!) / 2;
  // Each point of the finger swings in proportion to its distance from the pivot.
  for (const x of [fx0, fingerMid, fx1]) {
    const reach = R.fingerWidth / 2 + R.clearance + (theta * (x - pivot[0])) / 2 + R.minIsland;
    // Every x here lies between x0 - 2 and fx1, where the wall is known to reach (see above).
    const room = Math.min(fy - half, branchWallAt(x)! - fy);
    if (room < reach)
      throw Error('The island between the slots is too narrow for the Rocker insert’s detent finger. Use a larger Branch angle or a smaller Branch radius.');
  }
  // The nub at the finger's tip, and how far it travels across the ridge.
  const nubMiddle: Vec2 = [fx1 - 1.2, fy];
  const nubTravel = theta * (nubMiddle[0] - pivot[0]);
  if (nubTravel / 2 < R.nubRadius + R.ridgeHalf + 0.03)
    throw Error('The Rocker insert’s blade swings too little for its detent. Use a larger Branch angle.');

  // Heights. The blade rides 0.22 mm above the slot floor; the heel stops under
  // the road's fixed roof; the finger bridges from the heel to its nub.
  const zBlade = floor + 0.22;
  const z = {
    blade: zBlade,
    heelTop: roofBottom - R.roofGap,
    fingerBottom: zBlade + R.nubHeight,
    fingerTop: zBlade + R.nubHeight + R.fingerThickness,
    pocketFloor: zBlade - 0.05,
  } as RockerHeights; // pocketTop is set just below
  z.pocketTop = z.fingerTop + R.lift;
  if (z.pocketTop > roofBottom - 0.4 || z.heelTop - zBlade < 3)
    throw Error('The track is too low for the Rocker insert. Increase Track height or Guide depth.');

  const back = (pts: Ring) => pts.map(flip);
  // Turned by `a` about the pivot, in the actual frame.
  const turned = (pts: Ring, a: number) => back(pts.map((q) => rotate(q, pivot, a)));
  const main = -theta / 2; // set straight on, from the middle of the swing
  return {
    sign,
    theta,
    heelLength,
    // The heel's two faces set straight on, run past both its ends, and the
    // X of its ends in the middle of its swing: turnout-piece.js cuts the
    // heel from between them.
    faces: { low: turned(middle.low, main), high: turned(middle.high, main), x0, x1 },
    finger: turned([[fx0, fy - R.fingerWidth / 2], [fx1, fy - R.fingerWidth / 2], [fx1, fy + R.fingerWidth / 2], [fx0, fy + R.fingerWidth / 2]], main),
    // The nub set straight on, set for the branch, and in between, where
    // the ridge stands across its path.
    nub: {
      main: turned([nubMiddle], main)[0],
      branch: turned([nubMiddle], -main)[0],
      middle: back([nubMiddle])[0],
    },
    pivot: fork.heel,
    // The swing from straight on to the branch, in the actual frame.
    swing: fork.swing,
    nubTravel,
    z,
  };
}
