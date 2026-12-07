import { faceHinge } from './editor.ts';
import { faceTrimMetrics, trimPlane } from './face-trim.ts';

/** A face's plane: its origin, in-plane axes and outward normal. */
interface FaceFrame {
  origin: number[];
  u: number[];
  v: number[];
  normal: number[];
  planar?: boolean;
}
/** A point in the viewport, in CSS pixels. */
interface ScreenPoint {
  x: number;
  y: number;
  visible?: boolean;
}
type Project = (point: number[]) => ScreenPoint;
/** The face operation being edited: a face move or a trim. */
interface FaceOp {
  type?: string;
  frame?: FaceFrame;
  faces?: { frame?: FaceFrame }[];
  trimMode?: string;
  amount?: number;
  reference?: string;
  /** A tilt: the face outline, its hinge and angle. */
  loops?: number[][][];
  angle?: number;
  /** A shell: its wall thickness and the way the walls go. */
  thickness?: number;
  direction?: string;
}
/** What the viewport guides know of the selection and the open tool. */
interface FaceHandleContext {
  part?: { positions: ArrayLike<number> } | null;
  tab?: string;
  op?: FaceOp | null;
  extrusion?: { factor: number; frame?: FaceFrame; start?: number[]; distance: number } | null;
  measuring?: boolean;
  plateVisible?: boolean;
  faceMoveMode?: string;
  region?: FaceFrame | null;
  face?: FaceFrame | null;
  faceProfiles?: { frame?: FaceFrame }[];
  facePoint?: number[] | null;
  faceDistance?: unknown;
  facePlan?: { min: number; normal: number[] } | null;
  faceHeight?: number;
}

// Project an outward millimetre into screen space. Looking straight at the
// face, use an upward gesture at the same scale as its in-plane dimensions.
export function faceDragAxis(project: Project, origin: number[], frame: { normal: number[]; u: number[]; v: number[] }) {
  const p = project(origin);
  const along = (direction: number[]) => {
    const q = project(origin.map((v, i) => v + direction[i]));
    return [q.x - p.x, q.y - p.y];
  };
  const normal = along(frame.normal);
  const scale = Math.max(
    Math.hypot(...along(frame.u)),
    Math.hypot(...along(frame.v)),
  );
  if (!(scale > 0) || !Number.isFinite(scale)) return null;
  return Math.hypot(...normal) < scale * 0.16 ? [0, -scale] : normal;
}

export function draggedFaceDistance(start: number, dx: number, dy: number, [x, y]: number[]) {
  return Math.round((start + (dx * x + dy * y) / (x * x + y * y)) * 10) / 10;
}

export function createFaceHandle(host: HTMLElement, stage: { projectPoint: Project }) {
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.dataset.faceHandle = '';
  handle.className = 'face-handle';
  handle.innerHTML =
    // An arrow from the face outward, along the way the face moves (turned to it in project()).
    '<svg viewBox="0 0 60 24" aria-hidden="true"><rect x="2" y="10" width="42" height="4" rx="2"/><path d="M42 3 58 12 42 21z"/></svg>';
  handle.hidden = true;
  host.append(handle);
  // trim is only set together with a context that has a trimFace operation.
  let context: FaceHandleContext | null = null,
    axis: number[] | null = null,
    drag: { id: number; x: number; y: number; start: number; axis: number[]; signed: boolean } | null = null,
    trim: ReturnType<typeof faceTrimMetrics> | null = null,
    // A tilt: how far its hinge is from the far edge, which the arrow lifts.
    tilt: { width: number; frame: FaceFrame; edge: number[] } | null = null;
  const RAD = Math.PI / 180;
  // A shell: the arrow stands on the face, at the wall's inner surface (or outer, with walls outside), and
  // points the way the wall grows; with walls half each way it is at the half that is inside.
  const shell = () => context?.op?.type === 'hollow' && context.tab === 'hollow';
  const shellWay = () => (context?.op?.direction === 'outside' ? 1 : -1) * (context?.op?.direction === 'both' ? 0.5 : 1);
  const isHeight = () => context?.faceMoveMode === 'height';
  const input = () => {
    const name = context?.extrusion
      ? 'extrudeDistance'
      : tilt
        ? 'faceAngle'
        : shell()
          ? 'wallThickness'
          : trim
        ? 'trimAmount'
        : isHeight()
          ? 'faceHeight'
          : 'faceDistance';
    return document.querySelector<HTMLInputElement>('#settings-form [name="' + name + '"]');
  };
  const inputSign = () =>
    context?.extrusion?.factor ?? (context?.op?.trimMode === 'remove' ? -1 : 1);
  // An extrusion that joins or cuts a part, outward from the face or into it: dragged through the face it
  // turns from the one to the other, so the arrow pulls a profile up or pushes it in.
  const resultField = () => document.querySelector<HTMLSelectElement>('#settings-form [name="creationResult"]');
  const signed = () => {
    const r = resultField();
    return Boolean(
      context?.extrusion &&
        r &&
        !r.disabled &&
        (r.value === 'join' || r.value === 'cut') &&
        [...r.options].some((o) => o.value === 'cut') &&
        (document.querySelector<HTMLSelectElement>('#settings-form [name="extrudeDirection"]')?.value ?? 'auto') === 'auto',
    );
  };
  // The signed distance: out of the face for a join, into it (below zero) for a cut.
  const signedValue = () => (input()?.valueAsNumber || 0) * (resultField()?.value === 'cut' ? -1 : 1);
  function writeSigned(value: number) {
    const r = resultField()!;
    if (!Number.isFinite(value) || Math.abs(value) < 0.05) return;
    const want = value < 0 ? 'cut' : 'join';
    if (r.value !== want) {
      r.value = want;
      // As a choice made by hand: input keeps it, change redraws the form for it.
      r.dispatchEvent(new Event('input', { bubbles: true }));
      r.dispatchEvent(new Event('change', { bubbles: true }));
    }
    write(Math.abs(value));
  }
  function write(value: number) {
    const field = input();
    if (
      !field ||
      field.disabled ||
      field.closest('[inert]') ||
      !Number.isFinite(value) ||
      (context?.extrusion && value <= 0) ||
      (tilt && !(Math.abs(value) >= 0.1 && Math.abs(value) < 85)) ||
      (shell() && !(value >= 0.1)) ||
      (!trim && !tilt && !shell() && isHeight() && value < 0)
    )
      return;
    if (
      trim &&
      !trimPlane(trim.min, trim.max, trim.face, context!.op!.trimMode!, value)
        .valid
    )
      return;
    field.value = String(value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag || !axis) return;
    const field = input();
    if (!field || field.disabled || field.closest('[inert]')) return;
    const both = signed();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      // A tilt is dragged by the height of its far edge.
      start: tilt ? tilt.width * Math.tan((field.valueAsNumber || 0) * RAD) : both ? signedValue() : field.valueAsNumber || 0,
      axis: shell() ? axis.map((v) => v * shellWay()) : both || tilt ? axis : axis.map((v) => v * inputSign()),
      signed: both,
    };
    handle.setPointerCapture(event.pointerId);
    handle.focus({ preventScroll: true });
    event.preventDefault();
  });
  handle.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    const value = draggedFaceDistance(
      drag.start,
      event.clientX - drag.x,
      event.clientY - drag.y,
      drag.axis,
    );
    if (tilt) {
      const angle = Math.round((Math.atan2(value, tilt.width) / RAD) * 10) / 10;
      if (input()?.valueAsNumber !== angle) write(Math.max(-84.9, Math.min(84.9, angle)));
    } else if (drag.signed) {
      if (signedValue() !== value) writeSigned(value);
    } else if (input()?.valueAsNumber !== value) write(value);
  });
  handle.addEventListener('lostpointercapture', () => {
    drag = null;
  });
  handle.addEventListener('keydown', (event) => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 1;
    if (shell()) {
      write(Math.round(((input()?.valueAsNumber || 0) + (event.key === 'ArrowUp' ? step : -step)) * 10) / 10);
      return;
    }
    if (tilt) {
      // A degree at a time, past 0 in one step.
      const next = Math.round(((input()?.valueAsNumber || 0) + (event.key === 'ArrowUp' ? step : -step)) * 10) / 10;
      write(next === 0 ? (event.key === 'ArrowUp' ? step : -step) : next);
      return;
    }
    if (signed()) {
      const next = Math.round((signedValue() + (event.key === 'ArrowUp' ? step : -step)) * 10) / 10;
      // Through the face in one step: it stops just short of it and goes on the other side.
      writeSigned(next === 0 ? (event.key === 'ArrowUp' ? step : -step) : next);
      return;
    }
    write(
      Math.round(
        ((input()?.valueAsNumber || 0) +
          (event.key === 'ArrowUp' ? step : -step) * inputSign()) *
          10,
      ) / 10,
    );
  });
  return {
    set(next: FaceHandleContext) {
      context =
        ((next.part &&
          (next.tab === 'move-face' || next.op?.type === 'trimFace' || (next.tab === 'tilt' && next.op?.type === 'tiltFace') || (next.tab === 'hollow' && next.op?.type === 'hollow'))) ||
          next.extrusion) &&
        !next.measuring &&
        !next.plateVisible
          ? next
          : null;
      trim =
        context?.op?.type === 'trimFace'
          ? faceTrimMetrics(
              context.part!.positions,
              context.op.frame!,
              context.op.trimMode!,
              context.op.amount!,
            )
          : null;
      tilt = null;
      if (context?.op?.type === 'tiltFace' && context.op.loops?.length && context.op.frame) {
        try {
          const { direction, start, width } = faceHinge(context.op, context.op.loops as [number, number][][]);
          // The middle of the far edge, across the face.
          const edge = [-direction[1], direction[0]];
          const across = context.op.loops.flat().map((p) => p[0] * edge[0] + p[1] * edge[1]);
          const middle = (Math.min(...across) + Math.max(...across)) / 2;
          tilt = { width, frame: context.op.frame, edge: [direction[0] * (start + width) + edge[0] * middle, direction[1] * (start + width) + edge[1] * middle] };
        } catch {
          tilt = null;
        }
      }
      const action = context?.extrusion
        ? 'Adjust extrusion distance'
        : tilt
          ? 'Tilt the face'
          : shell()
            ? 'Set the wall thickness'
            : trim
          ? 'Move cut plane'
          : isHeight()
            ? 'Adjust common height'
            : 'Move selected faces';
      handle.setAttribute(
        'aria-label',
        action + '. Drag along the arrow, or use the up and down arrow keys.',
      );
      handle.title = action + ' · ↑ / ↓ for 1 mm';
      if (!context) {
        handle.hidden = true;
        if (drag && handle.hasPointerCapture(drag.id))
          handle.releasePointerCapture(drag.id);
        drag = null;
      }
    },
    project() {
      const frame =
        context?.extrusion?.frame ??
        tilt?.frame ??
        (trim
          ? context!.op!.frame
          : (context?.region ??
            context?.face ??
            context?.faceProfiles?.[0]?.frame ??
            context?.op?.faces?.[0]?.frame ??
            context?.op?.frame));
      if (!frame?.normal || !frame.u || !frame.v || frame.planar === false) {
        handle.hidden = true;
        return;
      }
      // A frame was found, so there is a context.
      const origin = tilt
        ? frame.origin.map((x, i) => x + tilt!.edge[0] * frame.u[i] + tilt!.edge[1] * frame.v[i])
        : context!.extrusion?.start ??
        (context!.op?.reference === 'top'
          ? frame.origin
          : (context!.facePoint ?? frame.origin));
      const projection = (normal: number[]) =>
        origin.reduce((offset, x, i) => offset + x * normal[i], 0);
      let distance = Number(context!.faceDistance) || 0;
      if (context!.extrusion)
        distance = context!.extrusion.distance * context!.extrusion.factor;
      if (shell()) distance = (context!.op!.thickness ?? 0) * shellWay();
      else if (tilt) distance = tilt.width * Math.tan((context!.op!.angle ?? 0) * RAD);
      else if (trim) distance = trim.cut - projection(trim.normal);
      else if (isHeight()) {
        const plan = context!.facePlan;
        if (
          !Number.isFinite(plan?.min) ||
          !Number.isFinite(context!.faceHeight)
        ) {
          handle.hidden = true;
          return;
        }
        distance = plan!.min + context!.faceHeight! - projection(plan!.normal);
      }
      const point = stage.projectPoint(
        origin.map((v, i) => v + distance * frame.normal[i]),
      );
      axis = faceDragAxis((p) => stage.projectPoint(p), origin, frame);
      if (!axis || !point.visible) {
        if (!drag) handle.hidden = true;
        return;
      }
      const length = Math.hypot(...axis);
      // The middle of the arrow, which starts at the face and points along the axis; a cut points in.
      const radius = 30;
      const way = (signed() && resultField()!.value === 'cut') || (shell() && shellWay() < 0) ? -1 : 1;
      const clamp = (v: number, extent: number) =>
        Math.max(radius, Math.min(extent - radius, v));
      const x = clamp(point.x + (radius * way * axis[0]) / length, host.clientWidth);
      const y = clamp(point.y + (radius * way * axis[1]) / length, host.clientHeight);
      handle.hidden = false;
      handle.style.left = x + 'px';
      handle.style.top = y + 'px';
      handle.style.setProperty(
        '--arrow-angle',
        Math.atan2(way * axis[1], way * axis[0]) + 'rad',
      );
      return { x: x - radius, y: y - radius, w: 2 * radius, h: 2 * radius };
    },
  };
}
