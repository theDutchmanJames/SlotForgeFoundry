import { choice, field, sect } from './ui.ts';
import { sketchPaths } from './create-sketch-data.ts';
import { solidNames } from './design.ts';
import type { SketchEntity } from './create-sketch-data.ts';
import type { Frame } from './design.ts';
import type { FieldOptions } from './ui.ts';

/** A sketch the creator can use: drawn (sketch) or already resolved (loops and paths). */
interface SketchSource {
  id: string;
  name?: string;
  label?: string;
  sketch?: { entities: SketchEntity[] };
  loops?: unknown[];
  paths?: unknown[];
  frame?: Frame;
  /** The part it was drawn on a face of. */
  partId?: string;
}
/** A sketch with its closed loops and open paths. */
type ResolvedSketch = SketchSource & { loops: unknown[]; paths: unknown[] };
/** A part a solid can join or cut. */
interface TargetPart {
  id: string;
  name?: string;
  label?: string;
}
/** What the creator offers: the parts and the sketches. */
export interface CreateContext {
  parts?: TargetPart[];
  sketches?: Map<unknown, SketchSource> | Iterable<SketchSource> | null;
  sketchId?: string;
  selectedId?: string;
}
/** A create-solid operation, or the form values read for one. any: saved history data and form values */
type SolidValues = Record<string, any>;

const shapeNames: Record<string, string> = {
  box: 'Box',
  cylinder: 'Cylinder',
  sphere: 'Sphere',
  cone: 'Cone',
  tube: 'Tube',
};
const defaults: Record<string, string | number> = {
  shape: 'box',
  width: 40,
  length: 30,
  height: 12,
  diameter: 20,
  bore: 8,
  topDiameter: 0,
  x: 0,
  y: 0,
  z: 0,
  distance: 24,
  direction: 'auto',
  axis: 'v',
  axisOffset: 0,
  angle: 360,
};
const num = (key: string, label: string, n: unknown, opts: FieldOptions = {}) => field(key, label, n, 'mm', opts);
const positive = (key: string, label: string, n: unknown) => num(key, label, n, { min: 0.001 });
const cachedSketches = new WeakMap<object, ReturnType<typeof sketchPaths>>();

function sketchEntries(collection: CreateContext['sketches']) {
  return Array.from(
    collection instanceof Map ? collection.values() : (collection ?? []),
    (s): ResolvedSketch => {
      if (s.loops && s.paths) return s as ResolvedSketch;
      if (!s.sketch) return { ...s, loops: [], paths: [] };
      if (!cachedSketches.has(s.sketch))
        cachedSketches.set(s.sketch, sketchPaths(s.sketch));
      return { ...s, ...cachedSketches.get(s.sketch)! };
    },
  );
}
export function createSolidControls(kind: string, op: SolidValues = {}, context: CreateContext = {}) {
  const stored = (form: string, prop: string, fallback: unknown = defaults[prop]) =>
    op[form] ?? op[prop] ?? fallback;
  const parts = context.parts ?? [],
    resolved = sketchEntries(context.sketches);
  const shape = stored('primitiveShape', 'shape');
  const available = resolved.filter((s) => s.loops.length);
  const requestedProfile = stored(
    'profileSketch',
    'sketchId',
    context.sketchId,
  );
  const profileId = available.some((sketch) => sketch.id === requestedProfile)
    ? requestedProfile
    : available[0]?.id;
  // A profile drawn on a face of a part grows from that part: it joins it (or, pushed in, cuts it).
  const onPart = kind !== 'primitive' ? available.find((s) => s.id === profileId)?.partId : undefined;
  const host = onPart && parts.some((p) => p.id === onPart) ? onPart : undefined;
  const result = stored('creationResult', 'result', host ? 'join' : 'new');
  const paths = resolved.filter((s) => s.paths.length === 1),
    sections = available.filter((s) => s.id !== profileId);
  const requestedSection = stored('loftSketch', 'sectionId');
  const sectionId = sections.some((sketch) => sketch.id === requestedSection)
    ? requestedSection
    : sections[0]?.id;
  const optionList = (entries: readonly (SketchSource | TargetPart)[], empty: string) =>
    entries.length
      ? entries.map((s) => [s.id, s.name ?? s.label ?? s.id])
      : [['', empty]];
  let html = '';
  if (kind === 'primitive') {
    html += sect('Shape', choice('primitiveShape', 'Shape', shape, Object.entries(shapeNames)));
    let size = '';
    if (shape === 'box')
      size +=
        positive('shapeWidth', 'Width', stored('shapeWidth', 'width')) +
        positive('shapeLength', 'Length', stored('shapeLength', 'length'));
    else
      size += positive(
        'shapeDiameter',
        shape === 'tube'
          ? 'Outside diameter'
          : shape === 'cone'
            ? 'Bottom diameter'
            : 'Diameter',
        stored('shapeDiameter', 'diameter'),
      );
    if (shape === 'tube')
      size += positive(
        'boreDiameter',
        'Hole diameter',
        stored('boreDiameter', 'bore'),
      );
    if (shape === 'cone')
      size += num(
        'topDiameter',
        'Top diameter',
        stored('topDiameter', 'topDiameter'),
        { min: 0 },
      );
    if (shape !== 'sphere')
      size += positive(
        'shapeHeight',
        'Height',
        stored('shapeHeight', 'height'),
      );
    html += sect('Size', size) + sect(
      'Place',
      num('shapeX', 'Left / right', stored('shapeX', 'x')) +
        num('shapeY', 'Front / back', stored('shapeY', 'y')) +
        num('shapeZ', 'Up / down', stored('shapeZ', 'z')) +
        '<button type="button" class="secondary" data-undo-position disabled>Undo move</button><p class="hint">Or drag it on the model: an arrow moves it one way, the middle moves it anywhere on the plate.</p>',
    );
  } else {
    html += choice(
      'profileSketch',
      kind === 'loft' ? 'First sketch' : 'Sketch',
      profileId,
      optionList(available, 'Create a closed sketch'),
    );
    if (kind === 'extrude')
      html +=
        positive(
          'extrudeDistance',
          'Height',
          stored('extrudeDistance', 'distance'),
        ) +
        choice(
          'extrudeDirection',
          'Direction',
          stored('extrudeDirection', 'direction'),
          [
            ['auto', 'Automatic'],
            ['forward', 'Up'],
            ['reverse', 'Down'],
            ['symmetric', 'Both ways'],
          ],
        );
    if (kind === 'revolve')
      html +=
        choice('revolveAxis', 'Turn round a line that is', stored('revolveAxis', 'axis'), [
          ['v', 'Upright'],
          ['u', 'Flat'],
        ]) +
        num(
          'revolveOffset',
          'Line, from the middle',
          stored('revolveOffset', 'axisOffset'),
        ) +
        field('revolveAngle', 'Angle', stored('revolveAngle', 'angle'), '°', {
          min: 0.001,
          max: 360,
        });
    if (kind === 'sweep')
      html +=
        choice(
          'pathSketch',
          'Path',
          stored('pathSketch', 'pathId', paths[0]?.id),
          optionList(paths, 'Create an open path'),
        ) +
        '<p class="hint">The middle of the sketch follows the path. What is up in the sketch points away from the path’s own plane.</p>';
    if (kind === 'loft') {
      const first = available.find((s) => s.id === profileId),
        last = sections.find((s) => s.id === sectionId);
      // Separate sketches on the same workplane can be lofted immediately.
      const separation =
        first?.frame && last?.frame
          ? first.frame.normal.reduce(
              (sum, n, i) =>
                sum + n * (last.frame!.origin[i] - first.frame!.origin[i]),
              0,
            )
          : 0;
      html +=
        choice(
          'loftSketch',
          'Second sketch',
          sectionId,
          optionList(sections, 'Create a second closed sketch'),
        ) +
        num(
          'loftDistance',
          'Distance between them',
          stored(
            'loftDistance',
            'sectionOffset',
            Math.abs(separation) < 1e-6 ? 20 : 0,
          ),
        ) +
        '<p class="hint">How far the second sketch is lifted off its own plane.</p>';
    }
  }
  if (kind !== 'primitive') html = sect({ extrude: 'Height', revolve: 'Turn', sweep: 'Path', loft: 'Sketches' }[kind] ?? 'Shape', html);
  let outcome = choice(
    'creationResult',
    'It becomes',
    result,
    parts.length
      ? [
          ['new', 'Own part'],
          ['join', 'Joins on'],
          ['cut', 'Cuts out'],
        ]
      : [['new', 'Own part']],
  );
  if (result !== 'new' && parts.length)
    outcome += choice(
      'creationTarget',
      result === 'cut' ? 'Out of' : 'On',
      stored('creationTarget', 'target', host ?? context.selectedId ?? parts[0].id),
      optionList(parts, 'Choose a part'),
    );
  return html + (parts.length ? sect('What it does', outcome) : '<div hidden>' + outcome + '</div>');
}
export function createSolidOperation(kind: string, fields: SolidValues, base: SolidValues = {}) {
  const val = (form: string, key: string, defaultVal: unknown = defaults[key]) =>
    fields[form] ?? base[key] ?? defaultVal;
  const op: SolidValues = {
    ...base,
    type: 'createSolid',
    kind,
    result: val('creationResult', 'result', 'new'),
  };
  if (op.result === 'new') delete op.target;
  else op.target = val('creationTarget', 'target');
  if (kind === 'primitive') {
    op.shape = val('primitiveShape', 'shape');
    for (const [key, form] of [
      ['width', 'shapeWidth'],
      ['length', 'shapeLength'],
      ['height', 'shapeHeight'],
      ['diameter', 'shapeDiameter'],
      ['bore', 'boreDiameter'],
      ['topDiameter', 'topDiameter'],
      ['x', 'shapeX'],
      ['y', 'shapeY'],
      ['z', 'shapeZ'],
    ])
      op[key] = val(form, key);
  } else {
    op.sketchId = val('profileSketch', 'sketchId');
    if (kind === 'extrude') {
      op.distance = val('extrudeDistance', 'distance');
      op.direction = val('extrudeDirection', 'direction');
    }
    if (kind === 'revolve') {
      op.axis = val('revolveAxis', 'axis');
      op.axisOffset = val('revolveOffset', 'axisOffset');
      op.angle = val('revolveAngle', 'angle');
    }
    if (kind === 'sweep') op.pathId = val('pathSketch', 'pathId');
    if (kind === 'loft') {
      op.sectionId = val('loftSketch', 'sectionId');
      op.sectionOffset = val('loftDistance', 'sectionOffset', 0);
    }
  }
  op.label =
    (kind === 'primitive' ? shapeNames[op.shape] : solidNames[kind as keyof typeof solidNames]) ??
    'Create solid';
  return op;
}
