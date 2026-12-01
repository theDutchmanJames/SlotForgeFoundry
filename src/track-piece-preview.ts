import { laneOffsetAt } from './lane-adjustment.ts';
import { hasSlotPosition, lanesVary } from './slot-position.ts';
import { nativeTrackPoint } from './track.ts';
import { specialPreview } from './special-pieces.ts';
import { startingGridLayout } from './geometry/starting-grid.ts';
import type { TrackParams } from './track.ts';
import type { SpecialPiece, SpecialPlan } from './special-pieces.ts';
import type { TrackPiece } from './geometry/import-track.ts';

type Points = readonly (readonly number[])[];
/** A break in the braid, drawn as a circle (no plan gives these today). */
type BraidBreak = { x: number; y: number; radius: number };

const digits = (n: number) => Number(n.toFixed(3));
const pointList = (points: Points) =>
  points.map(([x, y]) => digits(x) + ',' + digits(-y)).join(' ');

export function piecePreview(p: TrackParams) {
  if (p.special) return specialFootprint(p as SpecialPiece);
  const steps = Math.max(
    1,
    p.kind === 'curve' ? Math.ceil(p.angle) : 1,
    lanesVary(p) ? 120 : 1,
  );
  const sample = (offset: (t: number) => number) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return nativeTrackPoint(p, t, offset(t));
    });
  const outline = [
    ...sample(() => -p.width / 2),
    ...sample(() => p.width / 2).reverse(),
  ];
  const xs = outline.map((q) => q[0]),
    ys = outline.map((q) => -q[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const width = Math.max(...xs) - x,
    height = Math.max(...ys) - y;
  const pad = Math.max(width, height) * 0.1;
  const lengths: number[] = [];
  const marks = Array.from({ length: p.lanes }, (_, lane) => {
    const path = sample((t) => laneOffsetAt(p, lane, t));
    const length = lanesVary(p)
      ? path
          .slice(1)
          .reduce(
            (sum, q, i) =>
              sum + Math.hypot(q[0] - path[i][0], q[1] - path[i][1]),
            0,
          )
      : p.kind === 'curve'
        ? ((p.radius + laneOffsetAt(p, lane, 0)) * p.angle * Math.PI) / 180
        : p.length;
    lengths.push(length);
    return (
      '<polyline class="ct-lane" fill="none" vector-effect="non-scaling-stroke" points="' +
      pointList(path) +
      '"/>'
    );
  });
  const grid = p.startingGrid ? startingGridLayout(p as TrackPiece).paint : [];
  return {
    viewBox: [x - pad, y - pad, width + 2 * pad, height + 2 * pad].join(' '),
    marks:
      '<polygon class="ct-road" vector-effect="non-scaling-stroke" points="' +
      pointList(outline) +
      '"/>' +
      grid.map(loop => '<polygon class="ct-starting-grid" points="' + pointList(loop) + '"/>').join('') +
      marks.join('') +
      (hasSlotPosition(p) ? slotEndMarks(p, Math.max(width, height)) : ''),
    lengths,
  };
}

// A slot position is typed "from the left edge", so the picture says which
// way the piece runs: letters at both ends and an arrowhead on the slot. The
// preview plots -y, which puts the left edge of a straight at the top.
function slotEndMarks(p: TrackParams, size: number) {
  const centre = (t: number) => nativeTrackPoint(p, t, 0);
  // The arrowhead sits on slot 1, the slot nearest the edge measured from.
  const first = p.slotPosition!.edge === 'outer' ? p.lanes - 1 : 0;
  const slot = (t: number) => nativeTrackPoint(p, t, laneOffsetAt(p, first, t));
  const towards = (from: readonly number[], to: readonly number[]) => {
    const dx = to[0] - from[0],
      dy = to[1] - from[1],
      d = Math.hypot(dx, dy) || 1;
    return [dx / d, dy / d];
  };
  const text = (cls: string, scale: number, label: string, [x, y]: readonly number[], [dx, dy]: readonly number[]) =>
    '<text class="' + cls + '" font-size="' + digits(size * scale) +
    '" text-anchor="middle" dominant-baseline="central" x="' + digits(x + dx * size * 0.05) +
    '" y="' + digits(-(y + dy * size * 0.05)) + '">' + label + '</text>';
  const travel = towards(slot(0.49), slot(0.51)),
    tip = slot(0.5),
    h = size * 0.035;
  const wing = (side: number) => [
    tip[0] - travel[0] * h - side * travel[1] * h * 0.6,
    tip[1] - travel[1] * h + side * travel[0] * h * 0.6,
  ];
  return (
    text('ct-end-label', 0.06, 'A', centre(0), towards(centre(0.001), centre(0))) +
    text('ct-end-label', 0.06, 'B', centre(1), towards(centre(0.999), centre(1))) +
    (p.kind === 'straight'
      ? text('ct-edge-label', 0.042, 'left', nativeTrackPoint(p, 0.5, p.width / 2), [0, 1]) +
        text('ct-edge-label', 0.042, 'right', nativeTrackPoint(p, 0.5, -p.width / 2), [0, -1])
      : '') +
    '<polyline class="ct-travel" fill="none" vector-effect="non-scaling-stroke" points="' +
    pointList([wing(1), [tip[0] + travel[0] * h, tip[1] + travel[1] * h], wing(-1)]) +
    '"/>'
  );
}

function specialFootprint(p: SpecialPiece) {
  const {
    outlines,
    lanes,
    details = [],
    borders = [],
    breaks = [],
    turnouts = [],
    pitWhiteLines = [],
    pitGrid,
  } = specialPreview(p) as SpecialPlan & { breaks?: BraidBreak[] };
  const paths = [...outlines, ...borders, ...lanes, ...details];
  let xmin = Infinity,
    xmax = -Infinity,
    ymin = Infinity,
    ymax = -Infinity;
  for (const path of paths)
    for (const [x, y] of path) {
      xmin = Math.min(xmin, x);
      xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, -y);
      ymax = Math.max(ymax, -y);
    }
  const w = xmax - xmin,
    h = ymax - ymin,
    margin = Math.max(w, h) * 0.08;
  const mark = (tag: string, cls: string, path: Points) =>
    '<' +
    tag +
    ' class="' +
    cls +
    '" ' +
    (tag === 'polyline' ? 'fill="none" ' : '') +
    'vector-effect="non-scaling-stroke" points="' +
    pointList(path) +
    '"/>';
  const distance = (points: Points) =>
    points
      .slice(1)
      .reduce(
        (sum, p, i) =>
          sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]),
        0,
      );
  return {
    viewBox: [
      xmin - margin,
      ymin - margin,
      w + margin * 2,
      h + margin * 2,
    ].join(' '),
    marks:
      borders.map((path) => mark('polygon', 'ct-border', path)).join('') +
      outlines.map((path) => mark('polygon', 'ct-road', path)).join('') +
      pitWhiteLines.map((path) => mark('polygon', 'ct-pit-divider', path)).join('') +
      (pitGrid?.paint ?? []).map((path) => mark('polygon', 'ct-starting-grid', path)).join('') +
      lanes.map((path) => mark('polyline', 'ct-lane', path)).join('') +
      details.slice(turnouts.length).map((path) => mark('polyline', 'ct-detail', path)).join('') +
      turnouts.map(({ outline, guide }) =>
        mark('polygon', 'ct-flipper', outline) + mark('polyline', 'ct-flipper-route', guide),
      ).join('') +
      breaks
        .map(
          ({ x, y, radius }) =>
            '<circle class="ct-break" cx="' +
            digits(x) +
            '" cy="' +
            digits(-y) +
            '" r="' +
            digits(radius) +
            '"/>',
        )
        .join(''),
    lengths: lanes.map(distance),
  };
}

export function matchingFamilyPreview(r1: number, width: number, selected: number) {
  const count = Math.max(4, selected);
  const format = (n: number) => Number(n.toFixed(2)).toString();
  const outline: string[] = [],
    rows: string[] = [];
  for (let i = 1; i <= count; i++) {
    const inner = r1 + (i - 1) * width,
      outer = inner + width;
    outline.push(
      '<path class="' +
        (i === selected ? 'chosen' : '') +
        '" d="M0 ' +
        -outer +
        'A' +
        outer +
        ' ' +
        outer +
        ' 0 0 1 ' +
        outer +
        ' 0H' +
        inner +
        'A' +
        inner +
        ' ' +
        inner +
        ' 0 0 0 0 ' +
        -inner +
        'Z"/>',
    );
    rows.push(
      '<tr' +
        (i === selected ? ' class="chosen"' : '') +
        '><th scope="row">R' +
        i +
        '</th><td>' +
        format(inner) +
        '</td><td>' +
        format(outer) +
        '</td></tr>',
    );
  }
  const extent = r1 + count * width;
  return {
    diagram:
      '<svg aria-label="Nested road edges, R' +
      selected +
      ' selected" role="img" viewBox="' +
      [-extent * 0.03, -extent * 1.03, extent * 1.06, extent * 1.06].join(' ') +
      '">' +
      outline.join('') +
      '</svg>',
    table:
      '<table><thead><tr><th>Radius</th><th>Inner · mm</th><th>Outer · mm</th></tr></thead><tbody>' +
      rows.join('') +
      '</tbody></table>',
  };
}
