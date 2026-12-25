// A sloped straight: a road that bends in height, from level into a climb or
// from a climb back to level.
//
// The piece is first built flat, as any straight, with its slots, braid and
// connectors. Then every part is bent along the curve of the road surface:
// a point keeps its distance along the surface and its depth below it. So
// the slot stays as deep as it was, measured square to the road, and both end
// faces stay square to the road. The level end meets a level piece. The
// sloped end meets a straight that is tilted to the climb angle; its end
// face is then made upright, as the end faces of a tilted straight are.
//
//   up    level at end A, climbing at end B: the foot of a climb
//   down  climbing at end A, level at end B: the top of a climb
//   over  level at end A, descending at end B: the top of a descent
//   out   descending at end A, level at end B: the foot of a descent
//
// The first two rise from A to B and the last two drop. A descending form
// is the shape of a climbing one turned round, built with its ends the
// other way, so that its connectors match the pieces before and after it.
// A short stretch at each end stays straight, so the connectors there are
// turned as a whole and never bent.
import type { Manifold, Vec2, Vec3, Wasm } from '../types.ts';
import type { SolidWorkshop } from './solids.ts';

/** A piece's slope settings. */
export interface SlopeSettings {
  slopeForm: string;
  slopeAngle: number;
  slopeBend: number;
  slopeFill: boolean;
  slopeOpen: number;
}
/** A piece's settings, as the slope reads its own from them: typed, or not yet checked. */
export type SlopeInput = Partial<SlopeSettings> | { readonly [key: string]: unknown };
/** What of a piece's settings the slope reads: its own settings, unchecked, and the road's. */
export interface SlopePiece extends Partial<SlopeSettings> {
  length: number;
  height: number;
  width: number;
  kind?: string;
  special?: unknown;
  segments?: number;
  tracksideSide?: string;
  whiteLineRoad?: string;
  whiteLineBorder?: string;
  roadCentreLine?: string;
  roadKerbSide?: string;
  borderSide?: string;
  kerbEdge?: string;
  startingGrid?: unknown;
}
/**
 * The curve of the road surface along a sloped piece. at(d) is the run, the
 * rise and the angle of the road at d along the surface.
 */
export interface SlopeProfile {
  form: string;
  drops: boolean;
  length: number;
  climb: number;
  bend: number;
  start: number;
  end: number;
  radius: number;
  run: number;
  rise: number;
  at(d: number): Vec3;
  angleAt(d: number): number;
}
/** A part that can be laid on its side to print. */
export interface PosedPart {
  solid: Manifold;
  printPose?: <T>(callback: (solid: Manifold) => T, sideDown?: boolean) => T;
}

export const SLOPE_FORMS = Object.freeze([
  ['none', 'Level'],
  ['up', 'Level into a climb'],
  ['down', 'Climb back to level'],
  ['over', 'Level into a descent'],
  ['out', 'Descent back to level'],
]);
export const SLOPE_DEFAULTS = Object.freeze({
  slopeForm: 'none',
  slopeAngle: 8,
  slopeBend: 70,
  slopeFill: true,
  slopeOpen: 25,
});
export const SLOPE_KEYS = Object.freeze(Object.keys(SLOPE_DEFAULTS) as (keyof SlopeSettings)[]);
export const SLOPE_LIMITS = Object.freeze({
  slopeAngle: [1, 30],
  slopeBend: [10, 100],
  slopeOpen: [0, 200],
});
// Straight at each end, for the connectors; and the tightest bend a car's
// guide and chassis are asked to follow.
export const SLOPE_LEAD = 15;
export const SLOPE_MIN_RADIUS = 150;

export function slopeSettings(p: SlopeInput) {
  return Object.fromEntries(SLOPE_KEYS.map((key) => [key, p[key] ?? SLOPE_DEFAULTS[key]])) as unknown as SlopeSettings;
}
export const hasSlope = (p: SlopeInput | null | undefined) => (p?.slopeForm ?? 'none') !== 'none';
// The two forms that go down from end A to end B.
export const slopeDescends = (p: SlopeInput) => ['over', 'out'].includes(slopeSettings(p).slopeForm);
// The foot of a climb or of a descent stands on the table.
export const slopeOnTable = (p: SlopeInput) => ['up', 'out'].includes(slopeSettings(p).slopeForm);
// There it stands on a solid base; it is then made without a hollow underside.
export const slopeFilled = (p: SlopeInput) => hasSlope(p) && slopeOnTable(p) && slopeSettings(p).slopeFill === true;

const fmt = (value: number) => String(Number(value.toFixed(1)));
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * The curve of the road surface along a piece of this length: where it
 * bends, how tightly, and how far it rises. Lengths are along the surface.
 */
export function slopeProfile(p: SlopeInput & { length: number }): SlopeProfile {
  if (!slopeDescends(p)) return climbProfile(p);
  // A descent is a climb seen from its other end: the top of a descent is
  // the top of a climb turned round, and the foot likewise. Heights are
  // measured from the low end, which is end B here.
  const form = slopeSettings(p).slopeForm;
  const turned = climbProfile({ ...p, slopeForm: form === 'over' ? 'down' : 'up' });
  const { length, run } = turned;
  return {
    ...turned,
    form,
    drops: true,
    start: length - turned.end,
    end: length - turned.start,
    angleAt: (d: number) => -turned.angleAt(length - d) || 0,
    at(d: number): Vec3 {
      const [x, z, angle] = turned.at(length - d);
      return [run - x, z, -angle || 0];
    },
  };
}
function climbProfile(p: SlopeInput & { length: number }): SlopeProfile {
  const s = slopeSettings(p),
    length = p.length,
    climb = radians(s.slopeAngle);
  const room = length - 2 * SLOPE_LEAD;
  const bend = (room * s.slopeBend) / 100;
  // Where the bend starts: after the level lead of a climb, or so that it
  // ends before the level lead at the top of a hill.
  const start = s.slopeForm === 'down' ? length - SLOPE_LEAD - bend : SLOPE_LEAD;
  const end = start + bend;
  const radius = bend / climb;
  const angleAt = (d: number) => {
    const along = Math.max(0, Math.min(1, (d - start) / bend));
    return s.slopeForm === 'down' ? climb * (1 - along) : climb * along;
  };
  // Run and rise up to a distance along the surface: straight, arc, straight.
  function at(d: number): Vec3 {
    const first = angleAt(0),
      last = angleAt(length);
    if (d <= start) return [d * Math.cos(first), d * Math.sin(first), first];
    const x0 = start * Math.cos(first),
      z0 = start * Math.sin(first);
    const turn = s.slopeForm === 'down' ? -1 : 1;
    const arc = (to: number): Vec3 => {
      const a = angleAt(to);
      // The arc from the angle `first` to `a`, with radius `radius`.
      return [x0 + turn * radius * (Math.sin(a) - Math.sin(first)), z0 - turn * radius * (Math.cos(a) - Math.cos(first)), a];
    };
    if (d <= end) return arc(d);
    const [x1, z1] = arc(end);
    return [x1 + (d - end) * Math.cos(last), z1 + (d - end) * Math.sin(last), last];
  }
  const [run, rise] = at(length);
  return { form: s.slopeForm, drops: false, length, climb, bend, start, end, radius, run, rise, at, angleAt };
}

/**
 * How steeply the road climbs at each end of a sloped piece, as rise over
 * run from end A towards end B: [at A, at B]. A level piece gives [0, 0].
 */
export function slopeEndRates(p: SlopeInput): Vec2 {
  if (!hasSlope(p)) return [0, 0];
  const s = slopeSettings(p),
    rate = Math.tan(radians(s.slopeAngle));
  // One of these four: validateSlope() refuses any other form, and a piece is built, so checked, before the planner asks.
  return ({ up: [0, rate], down: [rate, 0], over: [0, -rate], out: [-rate, 0] } as Record<string, Vec2>)[s.slopeForm];
}

export function validateSlope(p: SlopePiece) {
  const s = slopeSettings(p);
  if (s.slopeForm === 'none') return;
  if (!SLOPE_FORMS.some(([id]) => id === s.slopeForm))
    throw Error('Choose Level, a climb or a descent for the slope.');
  if (p.kind !== 'straight' || p.special)
    throw Error('Only a plain straight can be a sloped piece. Set Slope to Level for this piece.');
  for (const [key, name, unit] of [
    ['slopeAngle', 'The climb angle', '°'],
    ['slopeBend', 'The curve', ' %'],
    ['slopeOpen', 'The open length under the high end', ' mm'],
  ] as [keyof typeof SLOPE_LIMITS, string, string][]) {
    const [low, high] = SLOPE_LIMITS[key];
    if (!Number.isFinite(s[key]) || s[key] < low || s[key] > high)
      throw Error(name + ' must be between ' + low + ' and ' + high + unit + '.');
  }
  if (typeof s.slopeFill !== 'boolean') throw Error('Choose whether the climb stands on a solid base.');
  if (p.segments !== 1)
    throw Error('A sloped piece prints as one road piece. Set the road Segments to 1.');
  const room = p.length - 2 * SLOPE_LEAD;
  if (room < 20)
    throw Error('A sloped piece needs a road at least ' + (2 * SLOPE_LEAD + 20) + ' mm long.');
  const { radius, bend } = slopeProfile(p);
  if (radius < SLOPE_MIN_RADIUS - 1e-9) {
    // What would do: a longer bend, a longer road, or a smaller angle.
    const need = (SLOPE_MIN_RADIUS * radians(s.slopeAngle) * 100) / room;
    const angle = Math.floor(((bend / SLOPE_MIN_RADIUS) * 180) / Math.PI * 10) / 10;
    throw Error(
      'The road would bend on a radius of ' + fmt(radius) + ' mm, too tight for a car to follow (' + SLOPE_MIN_RADIUS + ' mm at least). ' +
        (need <= 100
          ? 'Set Curve to at least ' + Math.ceil(need) + ' %, or the climb angle to at most ' + angle + '°.'
          : 'Set the climb angle to at most ' + angle + '°, or use a road at least ' +
            Math.ceil(SLOPE_MIN_RADIUS * radians(s.slopeAngle) + 2 * SLOPE_LEAD) + ' mm long.'),
    );
  }
  if ((p.tracksideSide ?? 'none') !== 'none')
    throw Error('A sloped piece cannot have trackside accessories yet. Set Trackside → Which side of the road to None for this piece.');
  if ([p.whiteLineRoad, p.whiteLineBorder, p.roadCentreLine, p.roadKerbSide].some((value) => (value ?? 'none') !== 'none') ||
      (p.borderSide !== 'none' && (p.kerbEdge ?? 'none') !== 'none'))
    throw Error('A sloped piece cannot have white lines or kerbstones yet. Switch them off under Markings for this piece.');
  if (p.startingGrid) throw Error('A sloped piece cannot carry a starting grid. Switch one of them off.');
}

/**
 * Bend one finished part of the flat piece along the slope. The flat piece
 * lies from x = -length/2 to length/2 with its road surface at `height`.
 */
export function bendToSlope(work: SolidWorkshop, solid: Manifold, p: SlopePiece, profile = slopeProfile(p)) {
  const { length } = profile,
    top = p.height;
  // Short facets, so that the long flat faces of the road follow the curve.
  const fine = work.own(solid.refineToLength(Math.max(1.5, Math.min(4, profile.radius / 80))));
  return work.own(
    fine.warp((v) => {
      const d = v[0] + length / 2,
        depth = top - v[2];
      // Beyond either end (a clip that reaches out of the end face) the road runs on straight.
      const inside = Math.max(0, Math.min(length, d));
      const [x, z, angle] = profile.at(inside);
      const over = d - inside;
      v[0] = -length / 2 + x + over * Math.cos(angle) + depth * Math.sin(angle);
      v[2] = top + z + over * Math.sin(angle) - depth * Math.cos(angle);
    }),
  );
}

/**
 * Give the sloped end of a bent road or border an upright end face.
 *
 * Bent, the end face is square to the road, so it leans. The Track Planner
 * tilts a straight with upright end faces: the two meet in an upright plane
 * through the top edge of the joint. Where the foot of the leaning face lies
 * beyond that plane, the wedge beyond it is cut off. Where it lies short of
 * it, the piece is made that much longer underneath, with the outline of its
 * own end face, so slots and connector pockets stay open. flat is the part
 * before it was bent.
 */
export function uprightEnds(work: SolidWorkshop, flat: Manifold, bent: Manifold, p: SlopePiece, profile = slopeProfile(p)) {
  const { length } = profile,
    height = p.height;
  let solid = bent;
  for (const end of [0, 1]) {
    const [x, , angle] = profile.at(end ? length : 0);
    if (Math.abs(angle) < 1e-9) continue;
    const plane = -length / 2 + x,
      outward = end ? 1 : -1;
    if (outward * Math.sin(angle) > 0) {
      // Nothing of the road lies beyond the upright plane. Cut by the plane
      // itself: a wedge along the leaning face would share that face, and
      // leave a paper-thin sheet of it standing.
      solid = work.own(solid.trimByPlane([-outward, 0, 0], -outward * plane));
      continue;
    }
    // The outline of the end face, run on beyond the end and bent with the road.
    const more = height * Math.abs(Math.tan(angle)) + 0.3;
    const station = (end ? 1 : -1) * (length / 2 - 0.02);
    const face = work.own(work.own(flat.rotate([0, -90, 0])).slice(station));
    if (face.isEmpty()) continue;
    const run = work.own(
      work.own(work.own(face.extrude(more)).translate([0, 0, end ? station : station - more])).rotate([0, 90, 0]),
    );
    const added = work.own(bendToSlope(work, run, p, profile).trimByPlane([-outward, 0, 0], -outward * plane));
    if (!added.isEmpty()) solid = work.own(solid.add(added));
  }
  // A sloped end made longer underneath may reach a hair below its own table
  // level. Only the two hilltop forms do that, and they are always lifted:
  // there it meets the foot of the tilted straight, so it is not trimmed.
  return solid;
}

/**
 * The solid base under a climb: from the table up to the underside of the
 * bent road, from where that underside leaves the table to `slopeOpen` short
 * of the high end, so that connectors there stay open from below.
 */
export function slopeBase(work: SolidWorkshop, p: SlopePiece, profile = slopeProfile(p)) {
  const { length } = profile,
    { slopeOpen } = slopeSettings(p);
  // From where the underside leaves the table, to short of the high end.
  const from = profile.drops ? slopeOpen : profile.start,
    to = profile.drops ? profile.end : length - slopeOpen;
  if (to - from < 5) return null;
  // The underside of the road, taken a hair inside it so the two become one.
  const depth = p.height - 0.05;
  const steps = Math.max(8, Math.ceil((to - from) / 2));
  const under: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const [x, z, angle] = profile.at(from + ((to - from) * i) / steps);
    under.push([-length / 2 + x + depth * Math.sin(angle), p.height + z - depth * Math.cos(angle)]);
  }
  // `under` holds steps + 1 points, at least nine.
  const loop: Vec2[] = [[under[0][0], 0], [under.at(-1)![0], 0], ...under.slice().reverse()];
  const side = work.own(new work.wasm.CrossSection([loop], 'Positive'));
  if (side.isEmpty()) return null;
  const width = p.width;
  // Drawn from the side and pulled across the road.
  return work.own(
    work.own(side.extrude(width)).warp((v) => {
      const across = width / 2 - v[2];
      v[2] = v[1];
      v[1] = across;
    }),
  );
}

/** A bent part prints on its side: the curve of the road is then smooth. */
export function onItsSide<P extends PosedPart>(part: P, _wasm: Wasm) {
  part.printPose = function printPose<T>(this: PosedPart, callback: (solid: Manifold) => T, sideDown?: boolean): T {
    if (!sideDown) return callback(this.solid);
    const turned = this.solid.rotate([90, 0, 0]);
    const placed = turned.translate([0, 0, -turned.boundingBox().min[2]]);
    try {
      return callback(placed);
    } finally {
      turned.delete();
      placed.delete();
    }
  };
  return part;
}
