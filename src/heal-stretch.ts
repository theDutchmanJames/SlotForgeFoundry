import { choice, esc, field, fmt } from './ui.ts';
import { faceSupportRange } from './face-trim.ts';
import { add3, dot3, mul3 } from './geometry/feature-selection.ts';
import {
  planeFrame,
  recognizeHealProfile,
  stretchAxes,
  stretchDirection,
  validateHealStretch,
  type HealProfile,
  type HealRegion,
  type PlaneFrame,
} from './geometry/heal-stretch.ts';
import type { Vec3 } from './types.ts';

/** A recognised boss, rib or pocket: its outline on its face, and how far that face is from the surface around it. */
interface HealFeature {
  profile: HealProfile;
  supportOffset: number;
}
/** A healFeature or stretchSection op as saved; each kind has its own fields. */
interface HealStretchOp extends HealFeature {
  type?: string;
  axis?: string;
  normal?: Vec3;
  fixedEnd?: string;
  start: number;
  end: number;
  change: number;
}
/** The part being edited: its mesh and bounds. */
interface StretchPart {
  positions: Float32Array;
  indices?: Uint32Array;
  bounds: { min: Vec3; max: Vec3 };
}
/** The picked region, the part and the op being edited. */
interface HealContext {
  region?: HealRegion | null;
  op?: HealStretchOp | null;
  part?: StretchPart | null;
}
/** The stretch form, with its fields by name. */
type StretchForm = HTMLFormElement & { elements: Record<string, HTMLInputElement> };
/** The stretch form's values. */
interface StretchFields {
  stretchAxis: string;
  stretchFixed: string;
  stretchStart: number;
  stretchEnd: number;
  stretchChange: number;
}

const cachedFeature = new WeakMap<HealRegion, { part: StretchPart | null | undefined; value?: HealFeature; error?: unknown }>();
function featureSelection(ctx: HealContext): HealFeature {
  if (!ctx.region && ctx.op?.type === 'healFeature') return ctx.op;
  if (!ctx.region)
    throw Error(
      'Click the flat top of a boss or rib, or the floor of a pocket.',
    );
  const old = cachedFeature.get(ctx.region);
  if (old?.part === ctx.part) {
    // NOTE: possibly no entry: with no part (undefined) and nothing cached, old?.part matches and old.error throws a TypeError.
    if (old!.error) throw old!.error;
    // An entry has either an error or a value.
    return old!.value!;
  }
  try {
    const value = recognizeHealProfile(ctx.part, ctx.region);
    cachedFeature.set(ctx.region, { part: ctx.part, value });
    return value;
  } catch (error) {
    cachedFeature.set(ctx.region, { part: ctx.part, error });
    throw error;
  }
}
const roundField = (n: number) => Number(n.toPrecision(7));
function axisNormal(ctx: HealContext) {
  return ctx.region?.planar ? ctx.region.normal : ctx.op?.normal;
}
function planeDefaults(part: StretchPart, n: readonly number[]) {
  const { min, max } = faceSupportRange(part.positions, n);
  return [roundField(min + (max - min) / 3), roundField(max - (max - min) / 3)];
}
export function healStretchControls(tab: string, ctx: HealContext) {
  if (tab === 'heal-feature') {
    let text;
    try {
      const { supportOffset: offset } = featureSelection(ctx);
      text =
        (offset < 0 ? 'Remove projection' : 'Fill pocket') +
        ' · ' +
        fmt(Math.abs(offset)) +
        ' mm to the surrounding face';
    } catch (error) {
      text = (error as Error).message;
    }
    return (
      '<p class="selection-note">' +
      esc(text) +
      '</p><p class="hint">The highlighted outline is healed to the flat surface where its walls end.</p>'
    );
  }
  const saved: Partial<HealStretchOp> = ctx.op ?? {};
  const options = Object.keys(stretchAxes).map((axis) => [
    axis,
    axis.toUpperCase(),
  ]);
  if (axisNormal(ctx)) options.push(['face', 'Normal to picked face']);
  const axis =
    saved.axis ??
    Object.keys(stretchAxes).sort((a, b) => {
      const span = (i: number) =>
        ctx.part ? ctx.part.bounds.max[i] - ctx.part.bounds.min[i] : 0;
      return span('xyz'.indexOf(b)) - span('xyz'.indexOf(a));
    })[0];
  const n = stretchDirection({ axis, normal: axisNormal(ctx) });
  const defaults = ctx.part && n ? planeDefaults(ctx.part, n) : [0, 10];
  return (
    choice('stretchAxis', 'Direction', axis, options) +
    field('stretchStart', 'First plane position', saved.start ?? defaults[0]) +
    field('stretchEnd', 'Second plane position', saved.end ?? defaults[1]) +
    choice('stretchFixed', 'Keep fixed', saved.fixedEnd ?? 'low', [
      ['low', 'Low end'],
      ['high', 'High end'],
    ]) +
    field('stretchChange', 'Length change', saved.change ?? 5) +
    '<p class="hint">Plane positions are measured from the world origin along the chosen direction. Only the section between them changes length. Enter a negative change to shorten it.</p>'
  );
}
export function updateHealStretchControls(form: StretchForm | null | undefined, ctx: HealContext | null | undefined) {
  const f = form?.elements;
  if (!f?.stretchAxis || !ctx?.part) return;
  const axis = f.stretchAxis.value;
  // f is the form's fields, so the form is there.
  if (form!.dataset.stretchAxis && axis !== form!.dataset.stretchAxis) {
    const n = stretchDirection({ axis, normal: axisNormal(ctx) });
    if (n) {
      const [start, end] = planeDefaults(ctx.part, n);
      f.stretchStart.value = start as unknown as string;
      f.stretchEnd.value = end as unknown as string;
    }
  }
  form!.dataset.stretchAxis = axis;
}
export function healStretchOperation(tab: string, fields: StretchFields, base: Record<string, unknown>, ctx: HealContext) {
  if (tab === 'heal-feature') {
    const { profile, supportOffset } = featureSelection(ctx);
    const op = {
      ...base,
      type: 'healFeature',
      label: supportOffset < 0 ? 'Remove projection' : 'Fill pocket',
      profile,
      supportOffset,
    };
    validateHealStretch(op);
    return op;
  }
  const axis = fields.stretchAxis;
  const op = {
    ...base,
    type: 'stretchSection',
    label: 'Stretch section',
    axis,
    ...(axis === 'face' ? { normal: axisNormal(ctx) } : {}),
    fixedEnd: fields.stretchFixed,
    start: fields.stretchStart,
    end: fields.stretchEnd,
    change: fields.stretchChange,
  };
  validateHealStretch(op);
  return op;
}
function point(frame: PlaneFrame, x: number, y: number, z: number) {
  return add3(
    frame.origin,
    add3(mul3(frame.u, x), add3(mul3(frame.v, y), mul3(frame.normal, z))),
  );
}
const closed = (ring: Vec3[]) => [...ring, ring[0]];
export function healStretchGuides(op: HealStretchOp | null | undefined, part: StretchPart | null | undefined) {
  if (!op || !part) return [];
  if (op.type === 'healFeature') {
    const {
      profile: { frame, loops },
      supportOffset: z,
    } = op;
    return ([
      [0, z < 0 ? 'Remove projection' : 'Fill pocket'],
      [z, 'Healed surface'],
    ] as [number, string][]).map(([level, text], i) => ({
      id: i ? 'heal-landing' : 'heal-face',
      tone: i ? 'reference' : z < 0 ? 'cut' : 'add',
      anchor: point(frame, ...loops[0][0], level),
      text,
      paths: loops.map((loop) =>
        closed(loop.map(([x, y]) => point(frame, x, y, level))),
      ),
      dashed: !!i,
      strong: true,
    }));
  }
  if (op.type !== 'stretchSection') return [];
  const n = stretchDirection(op),
    bounds = part.bounds;
  if (!n || !bounds) return [];
  const { u, v } = planeFrame(n, [0, 0, 0]);
  const center = mul3(add3(bounds.min, bounds.max), 0.5),
    half = bounds.max.map((x, i) => (x - bounds.min[i]) / 2);
  const size = (axis: readonly number[]) =>
    axis.reduce((sum, x, i) => sum + Math.abs(x) * half[i], 0) * 1.08;
  const w = size(u),
    h = size(v);
  const fixedLow = op.fixedEnd === 'low';
  return ([
    [fixedLow ? op.start : op.end, 'Fixed plane'],
    [fixedLow ? op.end : op.start, 'Moving plane'],
  ] as [number, string][]).map(([level, text], i) => {
    const frame = {
      u,
      v,
      normal: n,
      origin: add3(center, mul3(n, level - dot3(center, n))),
    };
    const ring = [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, h],
    ].map(([x, y]) => point(frame, x, y, 0));
    const offset = (fixedLow ? 1 : -1) * op.change;
    return {
      id: i ? 'stretch-moving' : 'stretch-fixed',
      tone: i ? 'accent' : 'reference',
      text: i ? text + ' · ' + fmt(op.change) + ' mm' : text,
      anchor: ring[2],
      paths: [
        closed(ring),
        ...(i ? [[ring[2], add3(ring[2], mul3(n, offset))]] : []),
      ],
      dashed: !i,
      strong: true,
    };
  });
}
