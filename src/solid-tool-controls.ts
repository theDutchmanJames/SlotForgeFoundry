import { check, choice, esc, field, fmt, sect } from './ui.ts';
import { MAX_COPIES, validateCopies, type CopiesOp } from './geometry/copies.ts';
import { textOutline } from './text-outline.ts';

/** A picked face: its plane, outline and where the pick was. */
interface FaceRegion {
  origin: number[];
  normal: number[];
  u: number[];
  v: number[];
  planar?: boolean;
  loops?: number[][][];
  anchor?: number[];
  seed?: { triangle: number; point: number[] };
  boundaryAngle?: number;
}
/** A saved hollow, simplify or text operation, as far as these tools read it. */
interface SolidToolOp {
  type?: string;
  thickness?: number;
  deviation?: number;
  triangleTarget?: number;
  /** Reduce triangles: even triangles of this size (mm) instead. */
  remesh?: number;
  text?: string;
  textHeight?: number;
  depth?: number;
  rotation?: number;
  userOffset?: number[];
  frame?: FaceRegion;
  loops?: number[][][];
  baseOffset?: number[];
  textPatch?: unknown;
  /** A shell: the way its walls go, its open faces, or none (closed). */
  direction?: string;
  openings?: { frame: FaceRegion; loops: number[][][] }[];
  closed?: boolean;
  shellDirection?: string;
  shellOpen?: string;
  /** Round & resize: the mode, the radius or distance, and the detail (none: chosen). */
  mode?: string;
  amount?: number;
  detail?: number;
  margin?: number;
  clearance?: number;
  split?: number;
  keys?: boolean;
  sprue?: number;
  drain?: { count: number; diameter: number };
  infill?: { cell: number; wall: number };
}
/** The values of the tool's form fields. */
interface SolidToolFields {
  maxDeviation: number;
  triangleTarget: number;
  wallThickness: number;
  shellDirection?: string;
  shellOpen?: string;
  textMethod: string;
  labelText: string;
  separate?: boolean;
  textHeight: number;
  depth: number;
  rotation: number;
  dx: number;
  dy: number;
  mouldMargin?: number;
  mouldClearance?: number;
  mouldSplit?: number;
  mouldKeys?: string;
  mouldSprue?: number;
  drainCount?: number;
  drainDiameter?: number;
  infillKind?: string;
  infillCell?: number;
  infillWall?: number;
  simplifyWay?: string;
  remeshSize?: number;
  reshapeMode?: string;
  reshapeAmount?: number;
  reshapeDetail?: number;
  copiesKind?: string;
  copiesAxis?: string;
  copiesCount?: number;
  copiesGap?: number;
  copiesAngle?: number;
  copiesRadius?: number;
  copiesKeep?: boolean;
}
interface MeshPart {
  indices: ArrayLike<number>;
  positions: ArrayLike<number>;
}
type Bounds = { min: number[]; max: number[] };
type SilhouettePart = MeshPart & { bounds: Bounds };

/** The settings of a tool for the whole part; `view` is which button of the tool opened it. */
export function solidToolControls(tab: string, op: SolidToolOp, part?: { indices?: ArrayLike<number> } | null, view = '') {
  if (tab === 'copies') return copiesControls(op as Partial<CopiesOp>, view);
  if (tab === 'hollow')
    return (
      sect(
        'Walls',
        field('wallThickness', 'Wall thickness', op.thickness ?? 2, 'mm', { min: 0.001 }) +
          choice('shellDirection', 'Walls go', op.shellDirection ?? op.direction ?? 'inside', [
            ['inside', 'Inside the part'],
            ['outside', 'Outside the part'],
            ['both', 'Half each way'],
          ]),
      ) +
      sect(
        'Opening',
        choice('shellOpen', 'Leave open', op.shellOpen ?? (op.closed ? 'closed' : 'faces'), [
          ['faces', 'Chosen faces'],
          ['closed', 'Nothing'],
        ]) +
          // Both hints; the one for the choice made shows (stl-edit.css).
          '<p class="hint shell-hint-faces">Hold Shift and click more faces to leave them open too. Look inside, over the model, shows the hollow.</p>' +
          '<p class="hint shell-hint-closed">Hollow, and closed all round. Look inside, over the model, shows the hollow.</p>',
      ) +
      sect(
        'Drain holes and lattice',
        field('drainCount', 'Drain holes', op.drain?.count ?? 0, '', { min: 0, max: 4, step: 1 }) +
          field('drainDiameter', 'Hole size', op.drain?.diameter ?? 3, 'mm', { min: 0.5, step: 0.5 }) +
          '<p class="hint">Straight down from the lowest places inside, so resin runs out as it prints.</p>' +
          choice('infillKind', 'Inside', op.infill ? 'gyroid' : 'empty', [
            ['empty', 'Empty'],
            ['gyroid', 'Lattice'],
          ]) +
          field('infillCell', 'Lattice cell', op.infill?.cell ?? 10, 'mm', { min: 2, step: 1 }) +
          field('infillWall', 'Lattice wall', op.infill?.wall ?? 0.8, 'mm', { min: 0.2, step: 0.1 }) +
          '<p class="hint lattice-hint">The lattice holds up the roof of a large hollow. It parts the hollow in two, so a closed one for resin needs two drain holes.</p>',
      )
    );
  if (tab === 'mould')
    return (
      sect(
        'Mould',
        field('mouldMargin', 'Wall round the part', op.margin ?? 8, 'mm', { min: 2, step: 1 }) +
          field('mouldSprue', 'Pour hole', op.sprue ?? 6, 'mm', { min: 0, step: 0.5 }) +
          choice('mouldKeys', 'Round keys at the corners', op.keys === false ? 'no' : 'yes', [
            ['yes', 'Yes'],
            ['no', 'No'],
          ]) +
          '<p class="hint">A block with the shape of the part inside, in two halves. The keys keep the halves in place, and you pour in at the top. The part itself is gone after this: make a copy first to keep it.</p>',
      ) +
      sect(
        'Fine tuning',
        field('mouldSplit', 'Halves meet at', op.split ?? '', 'mm', { optional: true, step: 0.01, placeholder: 'Widest' }) +
          field('mouldClearance', 'Room round the part', op.clearance ?? 0.2, 'mm', { min: 0, step: 0.05 }),
      )
    );
  if (tab === 'reshape') {
    const mode = op.mode ?? (view === 'grow' ? 'offset' : 'outside');
    const detail = sect('Fine tuning', field('reshapeDetail', 'Detail', op.detail ?? '', 'mm', { optional: true, min: 0.01, step: 0.01, placeholder: 'Automatic' }));
    if (mode === 'offset')
      return (
        '<input type="hidden" name="reshapeMode" value="offset">' +
        sect(
          'How much',
          field('reshapeAmount', 'All round', op.amount ?? -0.15, 'mm', { step: 0.05 }) +
            '<p class="hint">A minus makes it smaller and its holes wider: −0.15 mm frees a tight peg or a tight hole. A plus does the opposite.</p>',
        ) + detail
      );
    return (
      sect(
        'Edges',
        choice('reshapeMode', 'Round off', mode, [
          ['outside', 'Outside'],
          ['inside', 'Inside corners'],
          ['both', 'Both'],
        ]) +
          field('reshapeAmount', 'Radius', op.amount ?? 1, 'mm', { step: 0.05 }) +
          '<p class="hint">Every edge of the part at once, whatever its shape. A part with a lot of detail takes longer.</p>',
      ) + detail
    );
  }
  if (tab === 'simplify')
    return (
      sect(
        'Make it lighter',
        choice('simplifyWay', 'Triangles', op.remesh != null ? 'remesh' : 'reduce', [
          ['reduce', 'Fewer'],
          ['remesh', 'All the same size'],
        ]) +
          field('remeshSize', 'Triangle size', op.remesh ?? 0.5, 'mm', { min: 0.05, step: 0.05 }) +
          '<p class="hint simplify-hint-remesh">Makes the part again out of even triangles: for scans, and models of long thin slivers. Sharp edges come out a little rounded.</p>' +
          field('maxDeviation', 'May move at most', op.deviation ?? 0.25, 'mm', { min: 0.0001 }) +
          field('triangleTarget', 'Aim for', op.triangleTarget ?? '', '', { optional: true, min: 4, step: 1, placeholder: 'As few as it can' }) +
          '<output data-triangle-count>' + fmt((part?.indices?.length ?? 0) / 3) + ' triangles now</output>',
      ) +
      sect(
        'Compare the outline',
        '<figure class="silhouette-comparison"><figcaption>Seen from</figcaption>' +
          '<label><select data-silhouette-view aria-label="Seen from"><option value="top">Top</option><option value="front">Front</option><option value="side">Side</option></select></label>' +
          '<canvas width="280" height="140" aria-label="Original outline overlaid on proposed silhouette"></canvas>' +
          '<small><b>Green</b> · after &nbsp; <b>Dark line</b> · before</small></figure>',
      )
    );
  return (
    sect('Words', '<label class="field edit-words"><input type="text" name="labelText" aria-label="Words" maxlength="128" required value="' + esc(op.text ?? 'Label') + '"></label>') +
    sect(
      'Look',
      choice('textMethod', 'Letters', op.type === 'cut' ? 'cut' : 'add', [
        ['add', 'Raised'],
        ['cut', 'Engraved'],
      ]) +
        field('textHeight', 'Height of a capital', op.textHeight ?? 5, 'mm', { min: 0.01 }) +
        field('depth', 'High or deep', op.depth ?? 1, 'mm', { min: 0.01 }),
    ) +
    sect(
      'Place',
      field('rotation', 'Turn', op.rotation ?? 0, '°') +
        field('dx', 'Along the face', op.userOffset?.[0] ?? 0) +
        field('dy', 'Across the face', op.userOffset?.[1] ?? 0) +
        '<p class="hint">Or drag the text on the model.</p>',
    )
  );
}
const directions = [['x', 'Left / right'], ['y', 'Front / back'], ['z', 'Up / down']];
function copiesControls(op: Partial<CopiesOp>, view: string) {
  const kind = op.kind ?? view;
  const start = '<input type="hidden" name="copiesKind" value="' + esc(kind) + '">';
  const axis = choice('copiesAxis', kind === 'mirror' ? 'Mirror across' : 'Which way', op.axis ?? 'x', directions);
  const count = field('copiesCount', 'How many, with this one', op.count ?? (kind === 'ring' ? 6 : 3), '', { min: 2, max: MAX_COPIES, step: 1 });
  const gap = field('copiesGap', 'Gap between them', op.gap ?? 5, 'mm');
  if (kind === 'ring')
    return (
      start +
      sect('In a circle', count + field('copiesAngle', 'Goes round', op.angle ?? 360, '°', { min: -360, max: 360 }) +
        field('copiesRadius', 'Radius', op.radius ?? '', 'mm', { optional: true, min: 0.001, placeholder: 'Just fits' }) +
        '<p class="hint">The radius is from the middle of the circle to the middle of each part. This part stays where it is.</p>')
    );
  if (kind === 'mirror')
    return start + sect('Mirror', axis + check('copiesKeep', 'Keep this one too', op.keep ?? true) + gap + '<p class="hint">With this one kept, the mirrored one comes beside it: a left and a right.</p>');
  return start + sect(kind === 'row' ? 'In a row' : 'Copy', axis + (kind === 'row' ? count : '') + gap + '<p class="hint">Each one is a part of its own.</p>');
}

export function solidToolOperation(
  tab: string,
  fields: SolidToolFields,
  base: Record<string, unknown>,
  region: FaceRegion | null | undefined,
  old: SolidToolOp | undefined,
  /** The faces chosen, one by one: a shell leaves each open. */
  faces: FaceRegion[] = [],
) {
  if (tab === 'copies') {
    const kind = fields.copiesKind!;
    const op = {
      ...base,
      type: tab,
      label: { copy: 'Copy', mirror: 'Mirror', row: fields.copiesCount + ' in a row', ring: fields.copiesCount + ' in a circle' }[kind],
      kind,
      axis: fields.copiesAxis ?? 'x',
      count: fields.copiesCount ?? 2,
      gap: fields.copiesGap ?? 0,
      angle: fields.copiesAngle ?? 360,
      keep: fields.copiesKeep ?? true,
      ...(Number.isFinite(fields.copiesRadius) ? { radius: fields.copiesRadius } : {}),
    };
    validateCopies(op);
    return op;
  }
  if (tab === 'mould')
    return {
      ...base,
      type: tab,
      label: 'Mould',
      margin: fields.mouldMargin,
      clearance: fields.mouldClearance ?? 0,
      ...(Number.isFinite(fields.mouldSplit) ? { split: fields.mouldSplit } : {}),
      keys: fields.mouldKeys !== 'no',
      sprue: fields.mouldSprue ?? 0,
    };
  if (tab === 'reshape') {
    const mode = fields.reshapeMode ?? 'outside';
    const amount = fields.reshapeAmount ?? 0;
    return {
      ...base,
      type: tab,
      label: mode === 'offset' ? (amount < 0 ? 'Shrink ' + -amount + ' mm' : 'Grow ' + amount + ' mm') : 'Round edges ' + amount + ' mm',
      mode,
      amount,
      ...(Number.isFinite(fields.reshapeDetail) && (fields.reshapeDetail as number) > 0 ? { detail: fields.reshapeDetail } : {}),
    };
  }
  if (tab === 'simplify')
    return {
      ...base,
      type: tab,
      label: fields.simplifyWay === 'remesh' ? 'Even triangles ' + fields.remeshSize + ' mm' : 'Simplify mesh',
      ...(fields.simplifyWay === 'remesh' ? { remesh: fields.remeshSize } : {}),
      deviation: fields.maxDeviation,
      ...(Number.isFinite(fields.triangleTarget)
        ? { triangleTarget: fields.triangleTarget }
        : {}),
    };
  const face = region ?? old?.frame;
  if (!face)
    throw Error(
      tab === 'hollow'
        ? 'Select a flat opening face.'
        : 'Select a surface for the text.',
    );
  const frame = {
    origin: face.origin,
    normal: face.normal,
    u: face.u,
    v: face.v,
  };
  if (tab === 'hollow') {
    if (face.planar === false || !(region?.loops ?? old?.loops)?.length)
      throw Error('Choose a flat face with a closed outline for the opening.');
    const closed = fields.shellOpen === 'closed';
    // Each flat face chosen is an opening; with none chosen again, the openings it had.
    const chosen = faces.filter((f) => f.planar !== false && f.loops?.length);
    if (!closed && faces.length > chosen.length) throw Error('Choose flat faces with a closed outline to leave open.');
    const openings = chosen.length
      ? chosen.map((f) => ({ frame: { origin: f.origin, normal: f.normal, u: f.u, v: f.v }, loops: f.loops! }))
      : old?.openings;
    return {
      ...base,
      type: tab,
      label: closed ? 'Hollow inside' : 'Shell',
      thickness: fields.wallThickness,
      ...((fields.drainCount ?? 0) > 0 ? { drain: { count: fields.drainCount!, diameter: fields.drainDiameter ?? 3 } } : {}),
      ...(fields.infillKind === 'gyroid' ? { infill: { cell: fields.infillCell ?? 10, wall: fields.infillWall ?? 0.8 } } : {}),
      direction: fields.shellDirection ?? 'inside',
      ...(closed ? { closed: true } : openings ? { openings } : {}),
      frame,
      // The check above found loops on the region or on the old operation.
      loops: region?.loops ?? old!.loops,
    };
  }
  const baseOffset = region?.anchor ?? old?.baseOffset ?? [0, 0];
  return {
    ...base,
    type: fields.textMethod,
    label:
      (fields.textMethod === 'cut' ? 'Engrave ' : 'Raise ') + fields.labelText,
    tool: 'text',
    profileKind: 'text',
    separate: fields.textMethod === 'add' && !!fields.separate,
    text: fields.labelText,
    textHeight: fields.textHeight,
    frame,
    loops: textOutline(fields.labelText, fields.textHeight, old),
    depth: fields.depth,
    rotation: fields.rotation,
    baseOffset,
    userOffset: [fields.dx, fields.dy],
    offset: [baseOffset[0] + fields.dx, baseOffset[1] + fields.dy],
    ...(region?.planar === false || (!region && old?.textPatch)
      ? {
          textPatch: region?.seed
            ? {
                triangle: region.seed.triangle,
                point: region.seed.point,
                tolerance: region.boundaryAngle,
              }
            : // A curved region is one picked face, which has its seed, so this is !region with old.textPatch.
              old!.textPatch,
        }
      : {}),
  };
}

// Rasterise exact orthographic silhouettes in short batches. A large imported
// model should still respond to typing, orbit and cancellation during comparison.
function silhouette(part: MeshPart, axis: number[], bounds: Bounds, width: number, height: number, active: () => boolean) {
  const [a, b] = axis,
    spanX = bounds.max[a] - bounds.min[a],
    spanY = bounds.max[b] - bounds.min[b];
  const scale = Math.min(
    (width - 14) / Math.max(1e-9, spanX),
    (height - 14) / Math.max(1e-9, spanY),
  );
  const ox = (width - spanX * scale) / 2 - bounds.min[a] * scale;
  const oy = (height + spanY * scale) / 2 + bounds.min[b] * scale;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { indices, positions } = part;
  let i = 0;
  return new Promise<Uint8ClampedArray | null>((resolve) => {
    function build() {
      if (!active()) return resolve(null);
      const deadline = performance.now() + 7;
      do {
        ctx.beginPath();
        const stop = Math.min(indices.length, i + 3 * 512);
        for (; i < stop; i += 3) {
          const s = 3 * indices[i],
            t = 3 * indices[i + 1],
            u = 3 * indices[i + 2];
          const x = positions[s + a],
            y = positions[s + b];
          const dx = positions[t + a] - x,
            dy = positions[t + b] - y;
          const ex = positions[u + a] - x,
            ey = positions[u + b] - y;
          if (dx * ey - dy * ex <= 0) continue;
          ctx.moveTo(ox + scale * x, oy - scale * y);
          ctx.lineTo(ox + scale * (x + dx), oy - scale * (y + dy));
          ctx.lineTo(ox + scale * (x + ex), oy - scale * (y + ey));
          ctx.closePath();
        }
        ctx.fill();
      } while (i < indices.length && performance.now() < deadline);
      if (i < indices.length) return requestAnimationFrame(build);
      resolve(ctx.getImageData(0, 0, width, height).data);
    }
    requestAnimationFrame(build);
  });
}
const comparisons = new WeakMap<HTMLCanvasElement, { part: SilhouettePart; result: SilhouettePart; view: string }>();
export async function updateSilhouette(
  form: HTMLElement | null | undefined,
  part: SilhouettePart | null | undefined,
  result?: SilhouettePart | null,
) {
  const canvas = form?.querySelector<HTMLCanvasElement>('.silhouette-comparison canvas');
  if (!canvas || !part) return;
  // The canvas was found in the form.
  const select = form!.querySelector<HTMLSelectElement>('[data-silhouette-view]')!;
  const existing = comparisons.get(canvas);
  result ??= part;
  if (
    existing?.part === part &&
    existing.result === result &&
    existing.view === select.value
  )
    return;
  const job = { part, result, view: select.value };
  comparisons.set(canvas, job);
  const active = () => canvas.isConnected && comparisons.get(canvas) === job;
  const axis = ({ top: [0, 1], front: [0, 2], side: [1, 2] } as Record<string, number[]>)[job.view];
  const w = canvas.width,
    h = canvas.height;
  const before = part.indices.length / 3,
    after = result.indices.length / 3;
  const output = form!.querySelector<HTMLElement>('[data-triangle-count]')!;
  output.textContent = fmt(before) + ' → ' + fmt(after) + ' triangles';
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  canvas.dataset.ready = 'false';
  const original = await silhouette(part, axis, part.bounds, w, h, active);
  if (!original || !active()) return;
  const edited =
    result === part
      ? original
      : await silhouette(result, axis, part.bounds, w, h, active);
  if (!edited || !active()) return;
  const image = ctx.createImageData(w, h);
  for (let i = w + 1; i < w * (h - 1) - 1; i++) {
    const k = i * 4;
    const edge =
      original[k + 3] > 120 &&
      [i - 1, i + 1, i - w, i + w].some((j) => original[4 * j + 3] <= 120);
    if (edge) image.data.set([44, 63, 63, 255], k);
    else if (edited[k + 3] > 120) image.data.set([109, 187, 170, 255], k);
  }
  ctx.putImageData(image, 0, 0);
  canvas.dataset.ready = 'true';
}
