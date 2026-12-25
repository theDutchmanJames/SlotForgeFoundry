import { choice, field, fmt, sect } from './ui.ts';
import { sideName } from './side-name.ts';
import {
  edgeGroupOperation,
  edgeSelectionLabel,
  pickedOrSavedEdges,
  updateWallControls,
  wallControls,
  wallEdgeGuides,
  wallOperation,
} from './wall-edge-modify-controls.ts';
import type { EdgeGroupOp, ModifyContext, WallOp } from './wall-edge-modify-controls.ts';
import {
  defaultHolePlacement,
  patternCentre,
  repeatableFeature,
} from './geometry/create-features.ts';
import {
  add3,
  sub3,
  mul3,
  cross3,
  length3,
  locateHole,
  unit3,
} from './geometry/feature-selection.ts';
import type { EdgeFinishOp, FinishSize, HoleOp, PatternOp } from './geometry/create-features.ts';
import type { FinishEdge, HoleLocation, HoleSeat, MeshPart } from './geometry/feature-selection.ts';
import type { Vec3 } from './types.ts';
export { pickFinishEdge } from './geometry/feature-selection.ts';

/** A feature operation from the history, any field perhaps unset. */
interface SavedFeature {
  id?: string;
  type?: string;
  target?: string;
  label?: string;
  kind?: string;
  seat?: HoleSeat;
  diameter?: number;
  extent?: string;
  depth?: number;
  headDiameter?: number;
  headDepth?: number;
  headAngle?: number;
  fromU?: string;
  fromV?: string;
  offsetU?: number;
  offsetV?: number;
  scope?: string;
  size?: number;
  sourceId?: string;
  axis?: string;
  count?: number;
  spacing?: number;
  angle?: number;
  centerMode?: string;
  center?: number[];
}
/** What is picked, the operation being edited and the history before it. */
export interface FeatureContext extends ModifyContext {
  op?: (NonNullable<ModifyContext['op']> & SavedFeature) | null;
  ops?: SavedFeature[];
}
/** The feature fields as read from the form (wall, edge, hole and pattern). */
export type FeatureFields = Parameters<typeof wallOperation>[0] &
  Parameters<typeof edgeGroupOperation>[0] & {
    holeKind: string;
    boreDiameter: number;
    holeExtent: string;
    holeFromU: string;
    holeFromV: string;
    holeU: number;
    holeV: number;
    holeDepth: number;
    headDiameter: number;
    headDepth: number;
    headAngle: number;
    patternSource: string;
    patternKind: string;
    patternAxis: string;
    patternCount: number;
    patternSpacing: number;
    patternAngle: number;
    patternCenterMode: string;
    [name: string]: unknown;
  };
/** An operation the feature guides draw: a finish needs only its edge. */
export type FeatureGuideOp =
  | HoleOp
  | PatternOp
  | WallOp
  | EdgeGroupOp
  | (Pick<EdgeFinishOp, 'type' | 'edge'> & Partial<FinishSize>);
/** A line drawing over the view. */
interface Guide {
  id: string;
  tone: string;
  paths: Vec3[][];
  dots: Vec3[];
  anchor: Vec3;
  text?: string;
  dashed?: boolean;
  strong?: boolean;
}

const axisOptions = [['x', 'Left / right'], ['y', 'Front / back'], ['z', 'Up / down']];
const holeKinds: Record<string, string> = {
  plain: 'Plain hole',
  counterbore: 'Counterbore',
  countersink: 'Countersink',
};
const finishKinds = { fillet: 'Round', chamfer: 'Chamfer' };
const patternKinds: Record<string, string> = {
  mirror: 'Mirrored',
  linear: 'In a row',
  circular: 'In a circle',
};
const rows = (options: Record<string, string>) => Object.entries(options);
const cachedPlacements = new WeakMap<object, { part: MeshPart; value: ReturnType<typeof defaultHolePlacement> }>();
function placement({ region, part, op }: FeatureContext): Partial<HoleLocation> | null {
  if (region?.planar && part) {
    let prior = cachedPlacements.get(region);
    if (!prior || prior.part !== part) {
      prior = { part, value: defaultHolePlacement(region, part) };
      cachedPlacements.set(region, prior);
    }
    return prior.value;
  }
  return op?.seat ? op : null;
}
const sides = (direction?: readonly number[]) => [['min', sideName(direction, false)], ['max', sideName(direction, true)], ['center', 'Middle']];
function earlierFeatures({ ops = [], op, part }: FeatureContext) {
  const index = op ? ops.findIndex((item) => item.id === op.id) : -1;
  return (index < 0 ? ops : ops.slice(0, index)).filter(
    (item) => item.target === (part as { id?: string } | null | undefined)?.id && repeatableFeature(item as { type: string }),
  );
}
const positiveField = (key: string, label: string, value: unknown, unit = 'mm') =>
  field(key, label, value, unit, { min: 0.001 });
function describeEdgeSelection(edges: FinishEdge[], scope: string) {
  if (!edges.length) return 'Click near an edge on the model.';
  if (edges.length > 1) return edgeSelectionLabel(edges, scope) + ' selected';
  const [edge] = edges;
  if (edge.circle)
    return 'Circular rim · Ø ' + fmt(2 * edge.circle.radius) + ' mm';
  if (edge.corner && scope === 'corner')
    return (
      '1 rounded corner selected · ' +
      fmt(edge.corner.length) +
      ' mm along edge'
    );
  return (
    (edge.convex ? 'Outside' : 'Inside') +
    ' edge · ' +
    fmt(length3(sub3(edge.b, edge.a))) +
    ' mm'
  );
}
export function featureControls(tab: string, ctx: FeatureContext) {
  const saved: NonNullable<FeatureContext['op']> = ctx.op ?? {};
  if (tab === 'wall-modify') return wallControls(ctx);
  if (tab === 'hole') {
    const p: Partial<HoleLocation> = placement(ctx) ?? {};
    return (
      sect('Kind of hole', choice('holeKind', 'Kind of hole', saved.kind ?? 'plain', rows(holeKinds))) +
      sect('Size', positiveField('boreDiameter', 'Hole diameter', saved.diameter ?? 3) +
      positiveField('headDiameter', 'Head diameter', saved.headDiameter ?? 6) +
      positiveField('headDepth', 'Head depth', saved.headDepth ?? 2) +
      field('headAngle', 'Head angle', saved.headAngle ?? 90, '°', {
        min: 1,
        max: 179,
      }) +
      choice('holeExtent', 'How deep', saved.extent ?? 'through', [
        ['through', 'Right through'],
        ['blind', 'Set a depth'],
      ]) +
      positiveField('holeDepth', 'Depth', saved.depth ?? 6)) +
      sect(
        'Place',
        choice(
          'holeFromU',
          'Measure from',
          saved.fromU ?? p.fromU ?? 'min',
          sides(p.seat?.u),
        ) +
          field(
            'holeU',
            'Distance',
            saved.offsetU ?? p.offsetU ?? 0,
          ) +
          choice(
            'holeFromV',
            'And from',
            saved.fromV ?? p.fromV ?? 'min',
            sides(p.seat?.v),
          ) +
          field('holeV', 'Distance', saved.offsetV ?? p.offsetV ?? 0) +
          '<p class="hint">Or drag the hole on the model. It keeps these distances when the face changes size.</p>',
      )
    );
  }
  if (tab === 'edge-finish') {
    const scope =
      saved.scope ?? (saved.type === 'edgeFinish' ? 'picked' : 'corner');
    const edges = pickedOrSavedEdges(ctx, scope);
    return (
      '<p class="selection-note" data-edge-description>' +
      describeEdgeSelection(edges, scope) +
      '</p>' +
      sect('Finish', choice('edgeKind', 'Finish', saved.kind ?? 'fillet', rows(finishKinds)) +
      positiveField('edgeSize', 'Radius', saved.size ?? 1)) +
      sect('Which edges', choice('edgeScope', 'Take', scope, [
        ['corner', 'This edge or corner'],
        ['picked', 'Only this bit'],
        ['loop', 'All round the face'],
        ['tangent', 'All in line'],
      ]) +
      '<p class="hint">Hold Shift and click to add another edge, or take one off again.</p>')
    );
  }
  const sources = earlierFeatures(ctx).map((item) => [
    item.id,
    item.label ?? item.type,
  ]);
  const center = ctx.part?.bounds?.min.map(
    (x, i) => (x + ctx.part!.bounds.max[i]) / 2,
  ) ?? [0, 0, 0];
  return (
    sect('Which step', sources.length
      ? choice('patternSource', 'Repeat', saved.sourceId ?? sources.at(-1)?.[0], sources) + '<p class="hint">The copies follow when you change that step.</p>'
      : '<p class="hint">Put a hole, a shape or a cut on this part first. Then you can repeat it here.</p>' + '<div hidden>' + choice('patternSource', 'Repeat', '', []) + '</div>') +
    sect('How', choice(
      'patternKind',
      'Copies',
      saved.kind ?? 'mirror',
      rows(patternKinds),
    ) +
    choice('patternAxis', 'Direction', saved.axis ?? 'x', axisOptions) +
    field('patternCount', 'How many, with the first', saved.count ?? 3, '', {
      step: 1,
      min: 2,
      max: 256,
    }) +
    field('patternSpacing', 'From one to the next', saved.spacing ?? 5) +
    field('patternAngle', 'Goes round', saved.angle ?? 360, '°', {
      min: -360,
      max: 360,
    }) +
    choice('patternCenterMode', 'Middle', saved.centerMode ?? 'part', [
      ['part', 'Of the part'],
      ['custom', 'My own'],
    ]) +
    ['X', 'Y', 'Z']
      .map((name, i) =>
        field(
          'patternCenter' + name,
          'Middle ' + name,
          saved.center?.[i] ?? Number(center[i].toFixed(4)),
        ),
      )
      .join(''))
  );
}
export function updateFeatureControls(form: HTMLFormElement | null | undefined, ctx?: FeatureContext | null) {
  if (!form) return;
  updateWallControls(form);
  // The controls are inputs and selects in labels, as field() and choice() make them.
  const f = form.elements as HTMLFormControlsCollection & Record<string, HTMLInputElement>;
  const row = (name: string, visible: boolean) => {
    const el = f.namedItem(name) as HTMLInputElement | null;
    if (el) {
      el.closest('label')!.hidden = !visible;
      el.disabled = !visible;
    }
  };
  if (f.holeKind) {
    row('holeDepth', f.holeExtent.value === 'blind');
    row('headDiameter', f.holeKind.value !== 'plain');
    row('headDepth', f.holeKind.value === 'counterbore');
    row('headAngle', f.holeKind.value === 'countersink');
  }
  if (f.edgeKind) {
    f.edgeSize.closest('label')!.firstElementChild!.textContent =
      f.edgeKind.value === 'fillet' ? 'Radius' : 'Width';
    if (ctx)
      form.querySelector('[data-edge-description]')!.textContent =
        describeEdgeSelection(
          pickedOrSavedEdges(ctx, f.edgeScope.value),
          f.edgeScope.value,
        );
  }
  if (f.patternKind) {
    const kind = f.patternKind.value,
      custom = f.patternCenterMode.value === 'custom';
    f.patternAxis.closest('label')!.firstElementChild!.textContent =
      kind === 'mirror'
        ? 'Mirror across'
        : kind === 'linear'
          ? 'Direction'
          : 'Round the line';
    row('patternCount', kind !== 'mirror');
    row('patternSpacing', kind === 'linear');
    row('patternAngle', kind === 'circular');
    row('patternCenterMode', kind !== 'linear');
    for (const name of ['X', 'Y', 'Z'])
      row(
        'patternCenter' + name,
        custom &&
          kind !== 'linear' &&
          (kind === 'mirror'
            ? name.toLowerCase() === f.patternAxis.value
            : name.toLowerCase() !== f.patternAxis.value),
      );
  }
}
export function featureOperation(tab: string, fields: FeatureFields, base: object, ctx: FeatureContext) {
  if (tab === 'wall-modify') return wallOperation(fields, base, ctx);
  if (tab === 'edge-finish') return edgeGroupOperation(fields, base, ctx);
  if (tab === 'hole') {
    const p = placement(ctx);
    if (!p) throw Error('Click a flat face at the centre of the hole.');
    return {
      ...base,
      type: 'hole',
      label: holeKinds[fields.holeKind],
      kind: fields.holeKind,
      seat: p.seat,
      diameter: fields.boreDiameter,
      extent: fields.holeExtent,
      fromU: fields.holeFromU,
      fromV: fields.holeFromV,
      offsetU: fields.holeU,
      offsetV: fields.holeV,
      ...(fields.holeExtent === 'blind' ? { depth: fields.holeDepth } : {}),
      ...(fields.holeKind === 'counterbore'
        ? { headDiameter: fields.headDiameter, headDepth: fields.headDepth }
        : {}),
      ...(fields.holeKind === 'countersink'
        ? { headDiameter: fields.headDiameter, headAngle: fields.headAngle }
        : {}),
    };
  }
  if (!fields.patternSource)
    throw Error('Choose an earlier feature to repeat.');
  const kind = fields.patternKind;
  return {
    ...base,
    type: 'featurePattern',
    kind,
    label: patternKinds[kind],
    sourceId: fields.patternSource,
    axis: fields.patternAxis,
    ...(kind !== 'mirror' ? { count: fields.patternCount } : {}),
    ...(kind === 'linear' ? { spacing: fields.patternSpacing } : {}),
    ...(kind === 'circular' ? { angle: fields.patternAngle } : {}),
    ...(kind !== 'linear' ? { centerMode: fields.patternCenterMode } : {}),
    ...(kind !== 'linear' && fields.patternCenterMode === 'custom'
      ? { center: ['X', 'Y', 'Z'].map((k) => fields['patternCenter' + k]) }
      : {}),
  };
}
export function featureGuides(op: FeatureGuideOp | null | undefined, part: MeshPart | null | undefined): Guide[] {
  if (!op || !part) return [];
  if (op.type === 'edgeGroup' || op.type === 'wallModify')
    return wallEdgeGuides(op, part);
  if (op.type === 'edgeFinish' && op.edge) {
    const { a, b, circle } = op.edge;
    let outline = [a, b];
    if (circle) {
      const u = unit3(sub3(a, circle.center)),
        v = unit3(cross3(circle.normal, u));
      outline = Array.from({ length: 73 }, (_, i) =>
        add3(
          circle.center,
          mul3(
            add3(
              mul3(u, Math.cos((i * Math.PI) / 36)),
              mul3(v, Math.sin((i * Math.PI) / 36)),
            ),
            circle.radius,
          ),
        ),
      );
    }
    return [
      {
        id: 'finish-edge',
        tone: 'reference',
        anchor: mul3(add3(a, b), 0.5),
        text:
          (op.kind === 'fillet' ? 'Radius ' : 'Chamfer ') +
          fmt(op.size) +
          ' mm',
        paths: [outline],
        dots: circle ? [] : [a, b],
        strong: true,
      },
    ];
  }
  if (op.type === 'hole') {
    let p: Vec3;
    try {
      p = locateHole(part, op, false);
    } catch {
      return [];
    }
    const { u, v, normal } = op.seat;
    function ring(r: number) {
      return Array.from({ length: 49 }, (_, i) =>
        add3(
          p,
          add3(
            mul3(u, r * Math.cos((i * Math.PI) / 24)),
            mul3(v, r * Math.sin((i * Math.PI) / 24)),
          ),
        ),
      );
    }
    const paths = [ring(op.diameter / 2)];
    if (op.kind !== 'plain') paths.push(ring(op.headDiameter! / 2));
    if (op.extent === 'blind') paths.push([p, sub3(p, mul3(normal, op.depth!))]);
    const guides: Guide[] = [
      {
        id: 'hole-location',
        tone: 'cut',
        anchor: p,
        dots: [p],
        paths,
        text: 'Ø ' + fmt(op.diameter) + ' mm',
        strong: true,
      },
    ];
    for (const [axis, dir, from, offset] of [
      ['U', u, op.fromU, op.offsetU],
      ['V', v, op.fromV, op.offsetV],
    ] as [string, Vec3, string, number][]) {
      if (!Number.isFinite(offset) || Math.abs(offset) < 1e-7) continue;
      const ref = sub3(p, mul3(dir, from === 'max' ? -offset : offset));
      guides.push({
        id: 'hole-' + axis.toLowerCase(),
        tone: 'reference',
        anchor: mul3(add3(p, ref), 0.5),
        dots: [ref],
        paths: [[ref, p]],
        text: axis + ' · ' + fmt(Math.abs(offset)) + ' mm',
        dashed: true,
      });
    }
    return guides;
  }
  if (op.type === 'featurePattern') {
    const a = ['x', 'y', 'z'].indexOf(op.axis);
    if (a < 0) return [];
    const p = patternCentre(op, part.bounds),
      dir: Vec3 = [0, 0, 0];
    dir[a] = Math.max(
      2,
      length3(sub3(part.bounds.max, part.bounds.min)) * 0.35,
    );
    if (op.kind === 'mirror') {
      const b = (a + 1) % 3,
        c = (a + 2) % 3;
      const outline = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
      ].map(([u, v]) => {
        const pos = [...p] as Vec3;
        pos[b] += u * dir[a];
        pos[c] += v * dir[a];
        return pos;
      });
      return [
        {
          id: 'mirror-plane',
          tone: 'reference',
          anchor: p,
          paths: [outline],
          dots: [p],
          text: 'Mirror plane',
          dashed: true,
        },
      ];
    }
    return [
      {
        id: 'pattern-axis',
        tone: 'reference',
        anchor: p,
        paths: [[sub3(p, dir), add3(p, dir)]],
        dots: [p],
        text:
          op.kind === 'linear'
            ? fmt(op.spacing) + ' mm spacing'
            : 'Rotation axis',
        dashed: true,
      },
    ];
  }
  return [];
}
