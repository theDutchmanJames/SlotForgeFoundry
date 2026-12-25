import { connectorWarning, formatMm as mm } from './connector-warning.ts';
import { apexPositionFor } from './border-profile.ts';
import type { BorderProfile } from './border-profile.ts';
import type { BorderSide } from './placements.ts';

/** What the border width warnings read of a piece. */
export interface BorderFitSettings extends BorderProfile {
  kind: string;
  borderSide: string;
  radius: number;
  width: number;
}
const bordersField = (field: string, label: string) => ({ tab: 'borders', field, label });
const jointMode = {
  tab: 'joints',
  field: 'borderJoint',
  label: 'Edit border end joints',
};
const editPosition = (type: string, key: string) => ({
  tab: 'joints',
  field: 'place_' + key,
  label: 'Edit border end ' + type + ' positions',
});

export function borderEndWidthWarning(
  location: string,
  p: BorderFitSettings,
  t: number,
  width: number,
  required: number,
  connectors: string,
  side: BorderSide,
  allowFewer = false,
) {
  const fewer = allowFewer ? ' You can also choose fewer connectors under Joints → Borders → Border to border.' : '';
  const reason =
    connectors +
    ' requires at least ' +
    mm(required) +
    ' of border width here, including clearance and supporting walls. This border is ' +
    mm(width) +
    ' wide.';
  // The entry and exit widths are shared. Inside widths must clear the bend centre.
  const innerLimit =
    p.kind === 'curve' &&
    (side === 'inner' || ((t === 0 || t === 1) && p.borderSide === 'both'))
      ? p.radius - p.width / 2
      : Infinity;
  if (required >= innerLimit)
    return connectorWarning(
      location,
      reason,
      'The inside edge reaches the bend centre at ' +
        mm(innerLimit) +
        '. Increase Shape → Radius at the middle of the road or change Joints → Borders → Border to border.' + fewer,
      { tab: 'geometry', field: 'radius', label: 'Edit centre radius' },
    );
  const widthField =
    t === 0
      ? 'Entry'
      : t === 1
        ? 'Exit'
        : Math.abs(t - apexPositionFor(p, side)) < 1e-10
          ? 'Apex'
          : null;
  if (widthField) {
    const rounded = Math.ceil(required - 1e-9);
    const target = rounded < innerLimit ? rounded : required;
    return connectorWarning(
      location,
      reason,
      'Set Borders → Width → ' + ({ Entry: 'At the start', Exit: 'At the end', Apex: 'the widest point' } as const)[widthField] + ' to ' + mm(target) + '.' + fewer,
      bordersField(
        widthField === 'Apex' ? side + 'ApexWidth' : 'border' + widthField,
        'Edit ' + ({ Entry: 'start', Exit: 'end', Apex: 'widest' } as const)[widthField] + ' width',
      ),
    );
  }
  const names =
    t < apexPositionFor(p, side) ? 'Entry and Apex' : 'Apex and Exit';
  return connectorWarning(
    location,
    reason,
    'This seam is ' +
      Number((100 * t).toFixed(2)) +
      '% along the border. Adjust ' +
      names +
      ' in Borders → Width to widen it here.' + fewer,
    bordersField(side + 'ApexWidth', 'Edit border width'),
  );
}

export function borderEndLengthWarning(
  location: string,
  available: number,
  required: number,
  count: number,
  name: string,
) {
  const max = Math.floor((available * count) / required);
  const reason =
    'The road-facing edge averages ' +
    mm(available) +
    ' per segment. The ' +
    name +
    ' supports at both ends need at least ' +
    mm(required) +
    ' per segment.';
  return max > 0
    ? connectorWarning(
        location,
        reason,
        'Under Print → Parts, cut each border into ' +
          max +
          (max === 1 ? ' part.' : ' parts or fewer.'),
        bordersField('borderSegments', 'Edit segments per side'),
      )
    : connectorWarning(
        location,
        reason,
        'Lengthen this track piece or change Joints → Borders → Border to border.',
        jointMode,
      );
}

export function borderEndPositionWarning(
  location: string,
  type: string,
  name: string,
  value: number,
  width: number,
  half: number,
  occupied: readonly { position: number; half: number; name: string }[],
  key = type === 'clip' ? 'endClips' : 'endTabs',
) {
  const offset = value * width;
  const subject =
    'The ' + name + ' centre at ' + Number((value * 100).toFixed(3)) + '%';
  const advice =
    'Adjust Joints → Exact positions on the borders → Border end ' +
    type +
    's, or clear that field for automatic placement.';
  if (offset < half - 1e-8 || offset > width - half + 1e-8) {
    const fromRoad = offset < half;
    return connectorWarning(
      location,
      subject +
        ' is ' +
        mm(fromRoad ? offset : width - offset) +
        ' from the ' +
        (fromRoad ? 'road-facing' : 'free') +
        ' edge. Its pocket and walls need ' +
        mm(half) +
        ' on that side.',
      advice,
      editPosition(type, key),
    );
  }
  const previous = occupied.find(
    ({ position, half: other }) =>
      Math.abs(offset - position) < half + other + 0.2 - 1e-8,
  );
  if (previous)
    return connectorWarning(
      location,
      subject +
        ' is ' +
        mm(Math.abs(offset - previous.position)) +
        ' from the neighbouring ' +
        previous.name +
        ' centre. Their supports need at least ' +
        mm(half + previous.half + 0.2) +
        ' between centres.',
      advice,
      editPosition(type, key),
    );
  return connectorWarning(
    location,
    subject +
      ' puts part of its pocket or supporting walls outside the border outline.',
    advice,
    editPosition(type, key),
  );
}
