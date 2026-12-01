/** The lettering being placed: its face's frame and where on it it sits. */
export interface TextHandleOp {
  frame: { origin: number[]; u: number[]; v: number[] };
  offset: number[];
  userOffset: number[];
}
/** The view the handle sits over: where a point in space shows on screen. */
export interface TextHandleStage {
  projectPoint(point: number[]): { x: number; y: number; visible?: boolean };
}
/** What decides whether the handle shows. */
export interface TextHandleContext {
  mode?: string;
  tab?: string;
  measuring?: boolean;
  plateVisible?: boolean;
  part?: unknown;
  op?: TextHandleOp | null;
}

export function createTextHandle(host: HTMLElement, stage: TextHandleStage) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'text-position-handle';
  el.dataset.textHandle = '';
  el.textContent = '✥';
  el.title = 'Move lettering · drag or use the arrow keys';
  el.setAttribute('aria-label', 'Move lettering on surface');
  el.hidden = true;
  host.append(el);
  let op: TextHandleOp | null | undefined = null,
    drag: {
      id: number;
      x: number;
      y: number;
      offset: number[];
      ux: number;
      uy: number;
      vx: number;
      vy: number;
      det: number;
    } | null = null;
  function write(x: number, y: number) {
    const form = document.querySelector<HTMLFormElement & { elements: Record<string, HTMLInputElement> }>('#settings-form');
    if (!form?.elements.labelText || form.closest('[inert]')) return;
    for (const [field, value] of [
      [form.elements.dx, x],
      [form.elements.dy, y],
    ] as [HTMLInputElement, number][]) {
      const rounded = Math.round(value * 100) / 100;
      if (!Number.isFinite(rounded) || field.valueAsNumber === rounded)
        continue;
      field.value = String(rounded);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  // Called only while op is set.
  function anchor() {
    return op!.frame.origin.map(
      (x, i) => x + op!.offset[0] * op!.frame.u[i] + op!.offset[1] * op!.frame.v[i],
    );
  }
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !op) return;
    const p = anchor(),
      origin = stage.projectPoint(p);
    const axis = (direction: number[]) => {
      const end = stage.projectPoint(p.map((x, i) => x + direction[i]));
      return [end.x - origin.x, end.y - origin.y];
    };
    const [ux, uy] = axis(op!.frame.u),
      [vx, vy] = axis(op!.frame.v),
      det = ux * vy - uy * vx;
    if (Math.abs(det) < 0.001) return;
    el.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      offset: op!.userOffset,
      ux,
      uy,
      vx,
      vy,
      det,
    };
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    write(
      drag.offset[0] + (x * drag.vy - y * drag.vx) / drag.det,
      drag.offset[1] + (y * drag.ux - x * drag.uy) / drag.det,
    );
  });
  el.addEventListener('lostpointercapture', () => {
    drag = null;
    if (!op) el.hidden = true;
  });
  el.addEventListener('keydown', (e) => {
    if (
      !op ||
      !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
    )
      return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 1;
    write(
      op.userOffset[0] +
        // A true key counts 1, a false one 0.
        step * (((e.key === 'ArrowRight') as unknown as number) - ((e.key === 'ArrowLeft') as unknown as number)),
      op.userOffset[1] +
        step * (((e.key === 'ArrowUp') as unknown as number) - ((e.key === 'ArrowDown') as unknown as number)),
    );
  });
  return {
    set(context: TextHandleContext) {
      op =
        context.mode === 'editor' &&
        context.tab === 'text' &&
        !context.measuring &&
        !context.plateVisible &&
        context.part
          ? context.op
          : null;
      if (!op && !drag) el.hidden = true;
    },
    project() {
      if (!op) return;
      const p = stage.projectPoint(anchor());
      if (!p.visible && !drag) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.style.left = p.x + 'px';
      el.style.top = p.y + 'px';
      return { x: p.x - 13, y: p.y - 13, w: 26, h: 26 };
    },
  };
}
