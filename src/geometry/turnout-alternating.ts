// The Alternating insert of a turnout: the blade is turned over by the cars.
//
// It is the Hand-set point's blade, pivot and detent, with a short crank on
// the pivot and a SHUTTLE in the island between the two slots, under the
// road. The crank's upright pin stands in a slot of the shuttle, so the
// shuttle and the blade move together. The shuttle slides square to the main
// slot by TRAVEL, the distance that turns the blade over.
//
// Each end of the shuttle carries a TRIP, a nose that passes through a window
// low in the island side of a slot. Where the blade sends the next car, its
// trip stands OUT into that slot; the other trip is flush with its wall. The
// car's guide flag eases the standing trip back flush as it passes: the
// shuttle moves, the blade turns over, and the other trip comes out for the
// next car. The detent holds the blade, and so the shuttle, either way.
//
// The trips lie well past the blade's tip, so the tip moves only once the
// whole guide has left it, and below the braid, at the height of the guide.
// Plain arithmetic here; turnout-piece.ts builds the solids.
import type { Ring, Vec2 } from '../types.ts';

/** What of a piece's settings the turnout inserts read. */
export interface InsertSettings {
  height: number;
  slotDepth: number;
  slotWidth: number;
  braidDepth: number;
}
/** What of a turnout's layout (turnoutLayout) the inserts read: the blade, the hand and the slots. */
export interface InsertLayout {
  /** The blade: its pivot, its swing and its tip on the main slot. */
  fork: { heel: Vec2; swing: number; mainToe: Vec2 };
  /** 1 when the branch turns to +Y, -1 when it turns to -Y. */
  sign: number;
  /** The centre lines of the slots: main, then branch. */
  cutLanes: Ring[];
}
/** The crank of the Digital insert's drive, as far as the Alternating insert reads it. */
export interface DriveCrank {
  phase: number;
  pinTop: number;
  pinRadius: number;
}
/** A turnout's layout with the Digital insert's drive, which the Alternating insert's crank follows. */
export interface AlternatingInput<C extends DriveCrank> extends InsertLayout {
  drive: { crank: C; z: { top: number; headBottom: number } };
}
/** One of the shuttle's trips: see alternatingLayout. */
export interface Trip {
  base: Vec2;
  outward: Vec2;
  along: Vec2;
  wallDepth: number;
  out: number;
}
export const ALTERNATING = Object.freeze({
  travel: 1, // what the shuttle, and the crank's pin, move
  out: 0.9, // how far a trip stands into its slot: travel less 0.1 mm of flush
  wall: 1.2, // slot wall left between the shuttle and a slot, beside a trip's window
  gap: 0.25, // shuttle to its bay, each side
  length: 9, // shuttle along the main slot
  minWidth: 6, // least shuttle across the island
  ramp: 15, // degrees: a trip's two ends, to the slot
  tip: 1, // half the length of a trip's face
  minTrip: 2, // least height of a trip
  noseFloor: 1.2, // a trip starts this far above the slot floor
  roof: 1, // insert left above the shuttle
  bottom: 0.3, // the shuttle rides this far above the table
  pinPlay: 0.1, // crank pin to its slot across, each side
  minCrank: 12,
  maxCrank: 45,
  armClearance: 0.6,
});

const rotate = ([x, y]: Vec2, [cx, cy]: Vec2, a: number): Vec2 => [
  cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
  cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
];
const tidy = (n: number) => String(Number(n.toFixed(1)));

/**
 * Where the shuttle, its trips and the short crank go, for the turnout
 * layout `layout` (turnoutLayout). Throws when the turnout leaves no room.
 * In the actual frame of the piece: the main slot along X, the branch to
 * the side `sign`.
 */
export function alternatingLayout<C extends DriveCrank>(p: InsertSettings, layout: AlternatingInput<C>) {
  const A = ALTERNATING;
  const { fork, sign, cutLanes, drive } = layout;
  const H = p.height,
    floor = H - p.slotDepth,
    half = p.slotWidth / 2,
    roofBottom = H - p.braidDepth - 0.8;
  const swing = Math.abs(fork.swing);
  // The crank points where the Digital insert's does, and is just long enough
  // for its pin to move TRAVEL across the main slot.
  const phase = drive.crank.phase;
  const across = 2 * Math.sin(swing / 2) * Math.abs(Math.cos(phase));
  const radius = A.travel / across;
  if (radius < A.minCrank || radius > A.maxCrank)
    throw Error(
      'The blade of this turnout turns ' + (radius < A.minCrank ? 'too far' : 'too little') +
        ' for the Alternating insert’s crank. Use another Branch radius or Branch angle, or choose another insert.',
    );
  const cam = { ...drive.crank, radius };
  const direction = sign * phase;
  const mid: Vec2 = [fork.heel[0] + radius * Math.cos(direction), fork.heel[1] + radius * Math.sin(direction)];
  const mainPin = rotate(mid, fork.heel, -fork.swing / 2);
  const branchPin = rotate(mainPin, fork.heel, fork.swing);
  const shift: Vec2 = [0, branchPin[1] - mainPin[1]]; // main to branch: the shuttle's move

  // Heights: the shuttle from just above the table to under the insert's roof;
  // its trips from above the slot floor, below the braid.
  const zTop = Math.min(drive.z.top, roofBottom - A.roof);
  const zNose = floor + A.noseFloor;
  if (zTop - zNose < A.minTrip)
    throw Error(
      'The track is too low for the Alternating insert’s trips. Set Track height to at least ' +
        tidy(H + A.minTrip - (zTop - zNose)) + ' mm.',
    );
  if (cam.pinTop > zTop - 0.2)
    throw Error('The crank pin stands above the shuttle of the Alternating insert. Increase Track height.');

  // The island at the shuttle: the main slot's wall on one side, the branch
  // slot's on the other.
  const branch = cutLanes[1];
  const branchAt = (x: number) => {
    for (let i = 1; i < branch.length; i++) {
      const [a, b] = [branch[i - 1], branch[i]];
      if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
        const f = (x - a[0]) / (b[0] - a[0]);
        return { y: a[1] + f * (b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
      }
    }
    return null;
  };
  const x0 = mainPin[0] - A.length / 2,
    x1 = mainPin[0] + A.length / 2;
  const at0 = branchAt(x0),
    at1 = branchAt(x1),
    atMid = branchAt(mainPin[0]);
  if (!at0 || !at1 || !atMid) throw Error('The Alternating insert’s shuttle does not fit beside the branch slot.');
  const branchWall = ({ y, angle }: { y: number; angle: number }) => y - (sign * half) / Math.cos(angle);
  // Main state: the shuttle beside the main slot, a wall and a gap from it;
  // its branch side a wall, a gap and its travel from the branch slot.
  const mainEdge = sign * (half + A.wall + A.gap);
  const branchEdge = (at: { y: number; angle: number }) => branchWall(at) - sign * (A.wall + A.gap + A.travel);
  const widths = [at0, at1].map((at) => sign * (branchEdge(at) - mainEdge));
  if (Math.min(...widths) < A.minWidth)
    throw Error(
      'The island between the slots is too narrow there for the Alternating insert’s shuttle. Use a larger Branch angle or a smaller Branch radius.',
    );
  const shuttle: Ring = [[x0, mainEdge], [x1, mainEdge], [x1, branchEdge(at1)], [x0, branchEdge(at0)]];
  // The pin's slot: tight across, free along for the pin's arc.
  const pinSlot = {
    centre: [(mainPin[0] + branchPin[0]) / 2, mainPin[1]],
    halfX: Math.abs(branchPin[0] - mainPin[0]) / 2 + cam.pinRadius + 0.6,
    halfY: cam.pinRadius + A.pinPlay,
  };
  // At least 1 mm of shuttle each side of the pin's slot.
  const branchNear = Math.min(sign * branchEdge(at0), sign * branchEdge(at1));
  if (sign * pinSlot.centre[1] - sign * mainEdge < pinSlot.halfY + 1 || branchNear - sign * pinSlot.centre[1] < pinSlot.halfY + 1)
    throw Error('The crank pin comes too near the side of the Alternating insert’s shuttle. Use another Branch radius.');

  // The trips, each on its edge of the shuttle at the pin: `outward` into the
  // slot, `along` with it. wallDepth reaches the slot wall; `out` stands into it.
  const tan = Math.tan((A.ramp * Math.PI) / 180);
  const mainTrip: Trip = {
    base: [mainPin[0], mainEdge],
    outward: [0, -sign],
    along: [1, 0],
    wallDepth: A.wall + A.gap,
    out: A.out,
  };
  const a = atMid.angle;
  let outward: Vec2 = [-Math.sin(a), Math.cos(a)];
  if (outward[1] * sign < 0) outward = [-outward[0], -outward[1]];
  const reach = (branchWall(atMid) - branchEdge(atMid)) * sign * Math.abs(Math.cos(a));
  // Across the branch slot, the shuttle's move is shorter by the slot's angle.
  const branchOut = A.travel * Math.abs(Math.cos(a)) - (A.travel - A.out);
  const branchTrip: Trip = {
    base: [mainPin[0], branchEdge(atMid)],
    outward,
    along: [Math.cos(a), Math.sin(a)],
    // Flush in the main state: its face 0.1 mm short of the wall.
    wallDepth: reach - A.travel * Math.abs(Math.cos(a)),
    out: branchOut,
  };
  return {
    cam,
    radius,
    mainPin,
    branchPin,
    shift,
    shuttle,
    pinSlot,
    trips: [mainTrip, branchTrip],
    tan,
    z: { bottom: A.bottom, top: zTop, nose: zNose, armTop: drive.z.headBottom },
    // How far each trip stands into its slot when it is out, and how far
    // past the blade's tip they are.
    out: [A.out, branchOut],
    pastToe: mainPin[0] - fork.mainToe[0],
  };
}
