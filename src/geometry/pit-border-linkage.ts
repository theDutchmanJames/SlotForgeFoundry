import { connectorWarning } from './connector-warning.ts';
import { configuredPositionKey, configuredPositions, placementKeys } from './placements.ts';
import { pitActuatorSpec } from './pit-turnout.ts';
import type { BorderSide, JointScope, PlacementSettings } from './placements.ts';
import type { PitFork, PitSettings } from './pit-turnout.ts';
import type { SolidWorkshop } from './solids.ts';
import type { Manifold } from '../types.ts';

/** What of a pit lane's settings the border hardware check reads. */
export type PitBorderSettings = PlacementSettings & Pick<PitSettings, 'height' | 'slotDepth' | 'special'> & { borderSegments: number };
/** A loose clip of a border, as the check reads it. */
export interface BorderHardware {
  id: string;
  name: string;
  solid: Manifold;
}

export function pitHardwareObstruction(p: PitBorderSettings, part: Pick<BorderHardware, 'id' | 'name'>, fork: Pick<PitFork, 'side'>, component = 'pushrod') {
  // Use the keeper's own station. At an open end its parent clip is supplied
  // by the far end of the *next* track piece, which has a different ID.
  const [scope, , side, segment, ordinal] = part.id.split('-') as [JointScope, string, BorderSide, string, string];
  const number = Number(ordinal) || 1;
  const position = configuredPositions(p, scope, 'clip', side)?.[number - 1];
  const percent = position === undefined ? '' : ' at ' + Number((position * 100).toFixed(3)) +
    (scope === 'side' ? '% along this section' : '% across this border end');
  const border = side === 'outer' ? 'Outside border' : 'Inside border';
  const where = scope === 'side' ? 'attachment ' + segment :
    Number(segment) === 0 ? 'start' : Number(segment) === p.borderSegments ? 'finish' : 'seam ' + segment;
  const location = border + ' ' + where + ' · clip ' + number;
  const reason = 'The ' + part.name.toLowerCase() + percent + ' blocks the ' + fork.side + ' pit ' + component + ' underneath the track.';
  if (scope === 'end') {
    return connectorWarning(location, reason,
      'Under Print → Parts, cut each border into another number of parts to move the seam, or change Joints → Borders → Border to border.',
      { tab: 'borders', field: 'borderSegments', label: 'Edit segments per side' });
  }
  const key = configuredPositionKey(p, scope, 'clip', side);
  return connectorWarning(location, reason,
    'Move clip ' + number + ' along the border in Joints → Exact positions on the borders.',
    { tab: 'joints', field: 'place_' + key, label: 'Edit ' + placementKeys[key].toLowerCase() });
}

export function checkPitBorderHardware(work: SolidWorkshop, p: PitBorderSettings, fork: PitFork, hardware: BorderHardware[]) {
  // An internal motor's linkage ends inside its cradle, before the edge, and
  // a drive under the baseboard has no pushrod at all.
  if (p.special.motorMount || p.special.driveBelow) return;
  const { mainEye, pitEye, rodDiameter, rodCenterZ } = pitActuatorSpec(p, fork);
  const radius = rodDiameter / 2;
  const x0 = Math.min(mainEye[0], pitEye[0]), x1 = Math.max(mainEye[0], pitEye[0]);
  const side = fork.sign > 0 ? 'outer' : 'inner';
  const candidates: { part: BorderHardware; outside: number }[] = [];
  for (const part of hardware) {
    if (!part.id.startsWith('side-clip-' + side + '-') && !part.id.startsWith('end-clip-' + side + '-')) continue;
    const { min, max } = part.solid.boundingBox();
    if (max[0] <= x0 - radius || min[0] >= x1 + radius ||
        max[2] <= rodCenterZ - radius || min[2] >= rodCenterZ + radius) continue;
    const outside = fork.sign > 0 ? max[1] : min[1];
    if (fork.sign * (outside - mainEye[1]) > 0) candidates.push({ part, outside });
  }
  if (!candidates.length) return;

  // The wire moves sideways with the eye. Across the border, its whole
  // throw is the hull of two parallel round wires. The pocket itself is
  // wider and taller, and can overlap a connector that the wire clears.
  const end = fork.sign * Math.max(...candidates.map(c => fork.sign * c.outside)) + fork.sign;
  const wires = [mainEye, pitEye].map(([x, y]) => {
    const tube = work.own(work.wasm.Manifold.cylinder(Math.abs(end - y), radius, radius, 48));
    const along = work.own(tube.rotate([-fork.sign * 90, 0, 0]));
    return work.own(along.translate([x, y, rodCenterZ]));
  });
  const sweep = work.own(work.wasm.Manifold.hull(wires));
  for (const { part } of candidates) {
    if (work.and(sweep, part.solid).volume() > 1e-6) throw pitHardwareObstruction(p, part, fork);
  }
}
