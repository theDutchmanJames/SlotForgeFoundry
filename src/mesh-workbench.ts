import './mesh-workbench.css';
import { helpPill } from './help-pill.ts';
import { Viewport } from './viewport.ts';
import { mountSectionView } from './section-control.ts';
import { meshEdges, meshSignature, weldedMesh } from './mesh-topology.ts';
import { faceRuns, growSurfaceSelection } from './mesh-sculpt.ts';
import { brushFaces, lassoFaces, visibleFaceMap } from './mesh-paint.ts';
import { esc, sect } from './ui.ts';
import { listenFriendlyControls, mountFriendlyControls, syncFriendlyControls } from './friendly-controls.ts';
import type { meshReviewMethods } from './mesh-repair.ts';
import type { SurfaceEdit } from './mesh-sculpt.ts';
import type { FaceMap } from './mesh-paint.ts';
import type { ViewPart } from './viewport.ts';

// any: the geometry worker's reply.
type WorkerCall = (type: string, payload?: unknown) => Promise<any>;
type ReviewMethods = ReturnType<typeof meshReviewMethods>;
/** An inspected STL, as the worker's inspectSTL sends it. */
type InspectedMesh = ReturnType<ReviewMethods['inspectSTL']>;
/** A repair preview, as the worker's previewSTLRepair sends it. */
type RepairPreview = ReturnType<ReviewMethods['previewSTLRepair']>;
/** A mesh to show: a part, or a scan whose bounds described() works out. */
interface ReviewMesh {
  positions: Float32Array;
  indices: Uint32Array;
  id?: string;
  role?: string;
  bounds?: { min: number[]; max: number[] } | null;
  /** The source triangle of each shown triangle (-1 for a patch). */
  sourceFaces?: ArrayLike<number>;
}
type ShownMesh = ReviewMesh & ViewPart;
/** The part whose surface is edited. */
type SurfacePart = ViewPart & { name?: string; indices: Uint32Array };
/** The section view takes the viewport; its parts are the shown meshes. */
type SectionHost = Parameters<typeof mountSectionView>[0];

/** A setting in the style of every other menu. `mark` is the attribute the code finds it by. */
const row = (label: string, mark: string, attributes: string, unit = '') =>
  '<label class="field"><span>' + label + '</span><span class="input-wrap"><input type="number" ' + mark + ' ' + attributes + '>' + (unit ? '<small>' + unit + '</small>' : '') + '</span></label>';
const onOff = (label: string, mark: string) => '<label class="check"><input type="checkbox" ' + mark + '>' + label + '</label>';
const pick = (label: string, mark: string, name: string, options: [string, string][]) =>
  '<label class="field"><span>' + label + '</span><select ' + mark + ' name="' + name + '">' + options.map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></label>';

function dialogFrame(title: string, help: string, views: string[], controls: string) {
  const dialog = document.createElement('dialog');
  dialog.className = 'mesh-workbench work-screen';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML =
    '<header><button type="button" class="secondary" data-cancel aria-label="Close">← Back</button><h2>' +
    title +
    '</h2>' +
    helpPill(help) +
    '</header>' +
    '<div class="mesh-layout"><div class="mesh-views">' +
    views
      .map(
        (name, i) =>
          '<section><header><strong>' +
          name +
          '</strong><span data-mesh-toolbar="' +
          i +
          '"></span></header><div class="mesh-canvas" data-view="' +
          i +
          '"></div></section>',
      )
      .join('') +
    '</div>' +
    '<aside><form><div class="property-scroll">' +
    controls +
    '</div></form><footer><p data-message role="status"></p><button type="button" class="secondary" data-cancel>Cancel</button><button type="button" class="primary" data-accept disabled>Apply</button></footer></aside></div>';
  const form = dialog.querySelector('form')!;
  form.onsubmit = (e) => e.preventDefault();
  mountFriendlyControls(form);
  listenFriendlyControls(dialog);
  form.addEventListener('change', () => syncFriendlyControls(form));
  document.body.append(dialog);
  dialog.showModal();
  const finished = new Promise<boolean>((resolve) =>
    dialog.addEventListener(
      'close',
      () => resolve(dialog.returnValue === 'ok'),
      { once: true },
    ),
  );
  for (const b of dialog.querySelectorAll<HTMLElement>('[data-cancel]'))
    b.onclick = () => dialog.close();
  return {
    dialog,
    finished,
    // The controls asked for are in the markup; the callers check the optional ones.
    query: (s: string) => dialog.querySelector(s) as HTMLInputElement,
    message: dialog.querySelector<HTMLElement>('[data-message]')!,
    accept: dialog.querySelector<HTMLButtonElement>('[data-accept]')!,
  };
}

function described(mesh: ReviewMesh): ShownMesh {
  if (mesh.bounds) return mesh as ShownMesh;
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const index of mesh.indices)
    for (let j = 0; j < 3; j++) {
      const value = mesh.positions[index * 3 + j];
      min[j] = Math.min(min[j], value);
      max[j] = Math.max(max[j], value);
    }
  return { ...mesh, id: 'review', role: 'body', bounds: { min, max } };
}

function liveTask<T>(run: () => Promise<T>, show: (value: T) => void, fail: (error: Error) => void) {
  let ticket = 0,
    running = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  async function launch() {
    const current = ticket;
    running = true;
    try {
      const value = await run();
      if (current === ticket) show(value);
    } catch (error) {
      if (current === ticket) fail(error as Error);
    } finally {
      running = false;
      if (ticket > current) timer = setTimeout(launch, 50);
    }
  }
  return {
    update() {
      ticket++;
      clearTimeout(timer);
      if (!running) timer = setTimeout(launch, 75);
    },
    cancel() {
      clearTimeout(timer);
      ticket = -Infinity;
    },
  };
}

function svgOverlay(host: HTMLElement) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('mesh-overlay');
  svg.setAttribute('aria-hidden', 'true');
  host.append(svg);
  return svg;
}
function overlayPath(svg: SVGSVGElement, points: number[][], close: boolean, accent = false, existing?: SVGPathElement) {
  const path = existing ?? document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement;
  const coords = points.map(
    ([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1),
  );
  path.setAttribute('d', coords.join(' ') + (close ? 'Z' : ''));
  path.setAttribute('class', accent ? 'accent' : '');
  if (!existing) svg.append(path);
  return path;
}

export async function reviewSTL(
  bytes: ArrayBuffer | ArrayBufferView,
  call: WorkerCall,
  { inspect = false, append = false }: { inspect?: boolean; append?: boolean } = {},
) {
  const usable: boolean = await call('checkSTL', bytes);
  if (!inspect && usable) return bytes;
  const source: InspectedMesh = await call('inspectSTL', bytes);
  const flipCount = source.components.reduce((n, c) => n + c.flipped, 0);
  const count = (n: number, singular: string, plural = singular + 's') =>
    n + ' ' + (n === 1 ? singular : plural);
  const base = described(source);
  const { dialog, finished, query, message, accept } = dialogFrame(
    'Check and repair',
    'repair',
    ['Your model'],
    sect(
      'What is wrong',
      '<p class="mesh-found">' +
        [count(source.loops.length, 'opening'), count(source.components.length, 'separate piece'), count(flipCount, 'inside-out triangle')].join('<br>') +
        '</p>' +
      (source.openChains || source.nonManifold || source.conflicts
        ? '<p class="mesh-found">' +
          [count(source.openChains, 'torn edge that branches', 'torn edges that branch'), count(source.nonManifold, 'edge shared by too many faces', 'edges shared by too many faces'), count(source.conflicts, 'place where inside and outside clash', 'places where inside and outside clash')].join('<br>') +
          '</p>'
        : ''),
    ) +
      (source.loops.length || flipCount
        ? sect(
            'Mend it',
            (source.loops.length
              ? row('Opening', 'data-loop', 'value="1" min="1" max="' + source.loops.length + '"', 'of ' + source.loops.length) +
                onOff('Close this opening', 'data-fill') +
                '<p class="hint">Or click an outlined opening on the model.</p>'
              : '') + (flipCount ? onOff('Turn the inside-out triangles', 'data-winding') : ''),
          )
        : '') +
      sect(
        'Loose pieces',
        row('Piece', 'data-shell', 'min="1" max="' + source.components.length + '" value="1"', 'of ' + source.components.length) +
          '<output data-shell-info></output>' +
          onOff('Show only this piece', 'data-isolate') +
          onOff('Leave this piece out', 'data-remove') +
          onOff('Turn this piece inside out', 'data-reverse') +
          '<p class="hint">Or click a piece on the model.</p>',
      ) +
      // Rebuild: the whole model made again as one closed solid (native engine only; shown when offered).
      '<div data-rebuild-section hidden>' +
      sect(
        'Make it again as one solid',
        onOff('Rebuild the model', 'data-rebuild') +
          '<p class="hint">For when closing the openings is not enough: holes, cracks, doubled or overlapping parts all go.</p>' +
          row('Detail', 'data-detail', 'min="0.01" max="5" step="0.01"', 'mm') +
          row('Close gaps up to', 'data-gap', 'value="0" min="0" max="20" step="0.1"', 'mm') +
          onOff('Keep sharp edges and detail', 'data-snap checked') +
          onOff('Keep thin parts', 'data-thin checked') +
          '<p class="hint">Finer detail keeps more of the shape and takes longer. Thin parts come out at least as thick as the detail.</p>',
      ) +
      // Thicken: for a surface with no inside, a wall round it instead.
      sect(
        'Give a sheet a thickness',
        onOff('Thicken the surface instead', 'data-thicken') +
          row('Wall', 'data-wall', 'value="1.2" min="0.05" max="50" step="0.1"', 'mm') +
          '<p class="hint">For a single sheet or a scan with no inside. The wall goes half on each side of it.</p>',
      ) +
      '</div>',
  );
  accept.textContent = append ? 'Add to project' : 'Open as new model';
  const host = query('[data-view]'),
    view = new Viewport(host, (_id, face) => {
      if (view.sectionPlane) return;
      const sourceFace = visibleMesh.sourceFaces?.[face!] ?? face!;
      if (sourceFace < 0 || !Number.isInteger(source.component[sourceFace]))
        return;
      query('[data-shell]').value = (source.component[sourceFace] + 1) as unknown as string;
      selectedShell = true;
      controls();
      draw();
    }),
    svg = svgOverlay(host);
  mountSectionView(view as SectionHost, call, query('[data-mesh-toolbar]'), host);
  const choices = {
    fill: new Set<number>(),
    remove: new Set<number>(),
    reverse: new Set<number>(),
    winding: false,
  };
  const payload = () => ({
    ...choices,
    fill: [...choices.fill],
    remove: [...choices.remove],
    reverse: [...choices.reverse],
  });
  const altered = () =>
    choices.fill.size ||
    choices.remove.size ||
    choices.reverse.size ||
    choices.winding;
  const shell = () => Number(query('[data-shell]').value) - 1,
    loop = () => Number(query('[data-loop]')?.value) - 1;
  const setChoice = (set: Set<number>, index: number, value: boolean) =>
    value ? set.add(index) : set.delete(index);
  let current = base,
    visibleMesh = base,
    selectedShell = false,
    changed: Iterable<number> = [],
    resultBytes: unknown,
    accepted = false;
  function draw() {
    let mesh = current;
    if (query('[data-isolate]').checked) {
      const indices: number[] = [],
        sourceFaces: number[] = [];
      for (let f = 0; f < source.component.length; f++)
        if (source.component[f] === shell()) {
          const k = 3 * f;
          indices.push(
            source.indices[k],
            source.indices[k + 1],
            source.indices[k + 2],
          );
          sourceFaces.push(f);
        }
      mesh = indices.length
        ? described({
            positions: source.positions,
            indices: Uint32Array.from(indices),
            sourceFaces,
          })
        : base;
    }
    visibleMesh = mesh;
    view.setParts(mesh.indices.length ? [mesh] : [], false);
    const highlights = new Set(mesh === current ? changed : []);
    if (flipCount || (selectedShell && source.components.length > 1)) {
      for (let i = 0; i < mesh.indices.length / 3; i++) {
        const sourceFace = mesh.sourceFaces?.[i] ?? i;
        if (
          sourceFace >= 0 &&
          (source.orient[sourceFace] ||
            (selectedShell && source.component[sourceFace] === shell()))
        )
          highlights.add(i);
      }
    }
    if (highlights.size) view.highlightFaces(mesh.id, [...highlights]);
  }
  function controls() {
    const c = source.components[shell()];
    if (!c) return;
    query('[data-shell-info]').textContent =
      c.triangles.toLocaleString() +
      ' triangles · ' +
      (c.closed ? 'closed shell' : 'open surface');
    query('[data-remove]').checked = choices.remove.has(c.id);
    query('[data-reverse]').checked = choices.reverse.has(c.id);
    if (query('[data-fill]'))
      query('[data-fill]').checked = choices.fill.has(loop());
  }
  // A preview or ResizeObserver can deliver a frame between pointerdown and
  // pointerup. Preserve the hit target while updating its projected geometry.
  const rimPaths = new Map<number, SVGPathElement>();
  view.onRender = () => {
    // The openings are outlined to patch them: not while the model is rebuilt whole.
    const hide = !!view.sectionPlane || !!query('[data-rebuild]')?.checked || !!query('[data-thicken]')?.checked;
    svg.style.display = hide ? 'none' : '';
    if (hide) return;
    const selected = loop();
    const shown = new Set<number>();
    // Keep dense damaged scans interactive. The numerical boundary picker can
    // focus any opening outside the currently displayed neighborhood.
    const first = Math.max(0, selected - 90),
      last = Math.min(source.loops.length, first + 180);
    for (let i = first; i < last; i++) {
      const vertices = source.loops[i],
        id = source.loopComponents[i];
      if (
        !vertices.length ||
        choices.fill.has(i) ||
        choices.remove.has(id) ||
        (query('[data-isolate]').checked && shell() !== id)
      )
        continue;
      const points: number[][] = [];
      for (
        let j = 0;
        j < vertices.length;
        j += Math.max(
          1,
          Math.ceil(vertices.length / (i === selected ? 1200 : 90)),
        )
      ) {
        const v = vertices[j] * 3,
          p = view.projectPoint(source.positions.subarray(v, v + 3));
        points.push([p.x, p.y]);
      }
      const path = overlayPath(
        svg,
        points,
        true,
        i === selected,
        rimPaths.get(i),
      );
      path.dataset.boundary = i as unknown as string;
      rimPaths.set(i, path);
      shown.add(i);
    }
    for (const [i, path] of rimPaths) {
      if (shown.has(i)) continue;
      path.remove();
      rimPaths.delete(i);
    }
  };
  svg.addEventListener('click', (event) => {
    const path = (event.target as Element).closest<SVGPathElement>('[data-boundary]');
    if (!path) return;
    const i = Number(path.dataset.boundary);
    query('[data-loop]').value = (i + 1) as unknown as string;
    query('[data-shell]').value = (source.loopComponents[i] + 1) as unknown as string;
    selectedShell = false;
    controls();
    draw();
    query('[data-fill]')?.focus({ preventScroll: true });
  });
  // Rebuild, when it is on, takes the place of the patches.
  const thickening = () => !!query('[data-thicken]').checked;
  const rebuilding = () => !!query('[data-rebuild]').checked || thickening();
  const rebuildChoices = () => ({
    detail: query('[data-detail]').valueAsNumber,
    gap: query('[data-gap]').valueAsNumber || 0,
    snap: query('[data-snap]').checked,
    thin: query('[data-thin]').checked,
    ...(thickening() ? { thicken: query('[data-wall]').valueAsNumber } : {}),
  });
  const task = liveTask(
    () => (rebuilding() ? call('previewSTLRebuild', rebuildChoices()) : call('previewSTLRepair', payload())),
    (preview: RepairPreview) => {
      changed = preview.changed;
      current = preview.indices.length
        ? described(preview)
        : { ...base, indices: new Uint32Array() };
      draw();
      message.textContent =
        preview.issue ||
        (thickening() ? 'The surface made a closed wall, ready to import.' : rebuilding() ? 'Rebuilt as one closed solid, ready to import.' : 'Closed solid ready to import.');
      accept.disabled = !!preview.issue;
      dialog.dataset.reviewState = 'ready';
    },
    (error) => {
      current = base;
      changed = [];
      draw();
      message.textContent = error.message;
      accept.disabled = true;
      dialog.dataset.reviewState = 'error';
    },
  );
  function update() {
    dialog.dataset.reviewState = 'checking';
    accept.disabled = true;
    message.textContent = thickening() ? 'Thickening the surface…' : rebuilding() ? 'Rebuilding the model…' : 'Checking the mesh…';
    task.update();
  }
  controls();
  view.setParts([base], true);
  query('[data-loop]')?.addEventListener('input', () => {
    controls();
    view.draw();
  });
  query('[data-shell]').oninput = () => {
    selectedShell = true;
    controls();
    draw();
  };
  query('[data-isolate]').onchange = draw;
  for (const [selector, set, index] of [
    ['[data-fill]', choices.fill, loop],
    ['[data-remove]', choices.remove, shell],
    ['[data-reverse]', choices.reverse, shell],
  ] as [string, Set<number>, () => number][]) {
    const el = query(selector);
    if (el)
      el.onchange = () => {
        setChoice(set, index(), el.checked);
        query('[data-isolate]').checked = false;
        update();
      };
  }
  const winding = query('[data-winding]');
  if (winding)
    winding.onchange = () => {
      choices.winding = winding.checked;
      update();
    };
  accept.onclick = async () => {
    accept.disabled = true;
    try {
      resultBytes = rebuilding()
        ? await call('finishSTLRebuild', rebuildChoices())
        : altered() || !usable
          ? await call('finishSTLRepair', payload())
          : bytes;
      accepted = true;
      dialog.close('ok');
    } catch (error) {
      message.textContent = (error as Error).message;
      update();
    }
  };
  // Rebuild is offered where the engine can run it, at a detail to suit the model.
  const offer: { detail: number } | null = await call('rebuildOffer').catch(() => null);
  if (offer) {
    query('[data-rebuild-section]').hidden = false;
    query('[data-detail]').value = String(offer.detail);
    const patching = ['[data-fill]', '[data-remove]', '[data-reverse]', '[data-winding]'];
    const rebuildChanged = () => {
      for (const selector of patching) {
        const el = query(selector) as HTMLInputElement | null;
        if (el) el.disabled = rebuilding();
      }
      update();
    };
    // Rebuild and Thicken are one or the other.
    query('[data-rebuild]').onchange = () => {
      if (query('[data-rebuild]').checked) query('[data-thicken]').checked = false;
      rebuildChanged();
    };
    query('[data-thicken]').onchange = () => {
      if (query('[data-thicken]').checked) query('[data-rebuild]').checked = false;
      rebuildChanged();
    };
    query('[data-wall]').onchange = () => thickening() && update();
    query('[data-snap]').onchange = () => rebuilding() && !thickening() && update();
    query('[data-thin]').onchange = () => rebuilding() && !thickening() && update();
    query('[data-detail]').onchange = () => rebuilding() && update();
    query('[data-gap]').onchange = () => rebuilding() && update();
  }
  update();
  try {
    return (await finished) && accepted ? resultBytes : null;
  } finally {
    task.cancel();
    view.dispose();
    dialog.remove();
    await call('closeSTLReview').catch(() => {});
  }
}

export async function editSurface(
  part: SurfacePart,
  saved: SurfaceEdit | null | undefined,
  preview: (op: SurfaceEdit) => Promise<ViewPart>,
  commit: (op: SurfaceEdit) => Promise<boolean> | boolean,
  call: WorkerCall,
) {
  const { dialog, finished, query, message, accept } = dialogFrame(
    'Edit a surface',
    'brush',
    ['Mark here', 'What you get'],
    sect(
      'Choose where',
      '<p class="hint">Drag over ' + esc(part.name) + ' to mark the triangles to change.</p>' +
        pick('With', 'data-paint', 'surfacePaint', [['brush', 'Brush'], ['lasso', 'Lasso'], ['orbit', 'Turn view']]) +
        row('Size of the brush', 'data-radius', 'min="2" max="120" value="22"', 'px') +
        onOff('Rub out', 'data-erase') +
        '<div class="mesh-row"><button type="button" class="secondary" data-grow>More</button><button type="button" class="secondary" data-shrink>Less</button><button type="button" class="secondary" data-clear>Clear</button></div>' +
        '<output data-count></output>',
    ) +
      sect(
        'What to do',
        pick('Do', 'data-method', 'surfaceMethod', [['smooth', 'Smooth'], ['round', 'Round edges'], ['patch', 'Remove and patch']]) +
          // Round edges: where the brush went, through the distance field (native engine).
          '<div data-round hidden>' +
          row('Radius', 'data-round-radius', 'min="0.05" max="50" step="0.1" value="1"', 'mm') +
          pick('Round', 'data-round-edges', 'surfaceEdges', [['outside', 'Outside edges'], ['inside', 'Inside corners'], ['both', 'Both']]) +
          '<p class="hint">Only the edges near what you marked are rounded.</p></div>' +
          '<div data-smooth>' +
          row('Strength', 'data-strength', 'min="0.01" max="1" step="0.05" value="0.4"') +
          row('Times over', 'data-passes', 'min="1" max="25" value="3"') +
          onOff('Keep sharp edges', 'data-protect checked') +
          // By the part's shape on the native engine; by its triangles where the engine is WebAssembly.
          pick('Smooth by', 'data-smooth-by', 'surfaceSmoothBy', [['shape', 'The part’s shape'], ['mesh', 'Its triangles']]) +
          '<p class="hint" data-smooth-hint></p></div>',
      ),
  );
  const source = new Viewport(query('[data-view="0"]'), () => {}),
    result = new Viewport(query('[data-view="1"]'), () => {});
  const canvas = source.canvas,
    overlay = svgOverlay(source.host);
  query('[data-paint]').onchange = () => {
    query('[data-radius]').disabled = query('[data-paint]').value !== 'brush';
    canvas.style.cursor =
      query('[data-paint]').value === 'orbit' ? 'grab' : 'crosshair';
  };
  (query('[data-paint]').onchange as () => void)();
  mountSectionView(result as SectionHost, call, query('[data-mesh-toolbar="1"]'), result.host);
  source.setParts([part], true);
  result.setParts([part], true);
  let selection = new Set<number>(),
    adjacency: ArrayLike<number> | undefined,
    depthMap: FaceMap | undefined,
    viewKey: string | undefined,
    gesture: { id: number; kind: string; points: number[][]; erase: boolean } | null | undefined,
    ticket = 0,
    lastOp: SurfaceEdit | null = null;
  const sourceKey = meshSignature(part);
  if (saved) {
    query('[data-method]').value = saved.method;
    if (saved.method === 'smooth') {
      query('[data-passes]').value = saved.iterations as unknown as string;
      query('[data-strength]').value = saved.strength as unknown as string;
      query('[data-protect]').checked = saved.protectEdges;
      query('[data-smooth-by]').value = saved.field ? 'shape' : 'mesh';
    }
    if (saved.method === 'round') {
      query('[data-round-radius]').value = String(saved.radius);
      query('[data-round-edges]').value = saved.edges;
    }
    if (sourceKey === saved.sourceKey)
      for (let i = 0; i < saved.selection.length; i += 2)
        for (let j = 0; j < saved.selection[i + 1]; j++)
          selection.add(saved.selection[i] + j);
  }
  syncFriendlyControls(dialog.querySelector('form'));
  // The part's shape needs the native engine: chosen there for a new edit, and not offered on WebAssembly
  // (a saved edit made with it still says so, and its preview says what it needs).
  const smoothBy = query('[data-smooth-by]');
  const native = document.documentElement.dataset.engine === 'native';
  if (!saved && !native) smoothBy.value = 'mesh';
  if (!native && smoothBy.value !== 'shape') (smoothBy.querySelector('[value=shape]') as HTMLOptionElement).disabled = true;
  const smoothHint = () => {
    query('[data-smooth-hint]').textContent =
      smoothBy.value === 'shape'
        ? 'Each corner moves straight onto the surface smoothed around it: triangles keep their shape, and uneven or fine areas smooth alike.'
        : 'Each corner moves towards its neighbours: quick, but an uneven mesh smooths unevenly.';
  };
  smoothHint();
  syncFriendlyControls(dialog.querySelector('form'));
  function operation() {
    // The method select offers 'smooth' and 'patch' only.
    return {
      type: 'surfaceEdit',
      method: query('[data-method]').value,
      sourceKey,
      selection: faceRuns(selection),
      iterations: query('[data-passes]').valueAsNumber,
      strength: query('[data-strength]').valueAsNumber,
      protectEdges: query('[data-protect]').checked,
      ...(query('[data-smooth-by]').value === 'shape' ? { field: true } : {}),
      ...(query('[data-method]').value === 'round'
        ? { radius: query('[data-round-radius]').valueAsNumber, edges: query('[data-round-edges]').value }
        : {}),
    } as SurfaceEdit;
  }
  const task = liveTask(
    async () => {
      if (!selection.size) return null;
      const op = operation();
      return { mesh: await preview(op), op };
    },
    (value) => {
      if (!value) {
        result.setParts([part], false);
        return;
      }
      result.setParts([value.mesh], false);
      accept.disabled = false;
      lastOp = value.op;
      message.textContent = 'Live result ready.';
    },
    (error) => {
      result.setParts([part], false);
      message.textContent = error.message;
      accept.disabled = true;
      lastOp = null;
    },
  );
  function highlight() {
    source.highlightFaces(part.id, [...selection]);
    query('[data-count]').textContent =
      selection.size.toLocaleString() + ' triangles marked';
  }
  function refresh() {
    highlight();
    accept.disabled = true;
    lastOp = null;
    query('[data-smooth]').hidden = query('[data-method]').value !== 'smooth';
    query('[data-round]').hidden = query('[data-method]').value !== 'round';
    message.textContent = selection.size
      ? 'Updating live result…'
      : 'Drag over the model to mark where.';
    task.update();
  }
  function extend(shrink: boolean) {
    if (!adjacency) {
      const mesh = weldedMesh(part);
      adjacency = meshEdges(mesh.indices, mesh.positions.length / 3).twins;
    }
    selection = growSurfaceSelection(selection, adjacency, shrink);
    refresh();
  }
  query('[data-grow]').onclick = () => extend(false);
  query('[data-shrink]').onclick = () => extend(true);
  query('[data-clear]').onclick = () => {
    selection.clear();
    refresh();
  };
  for (const name of ['method', 'passes', 'strength', 'protect', 'round-radius', 'round-edges'])
    query('[data-' + name + ']').oninput = refresh;
  smoothBy.oninput = () => {
    smoothHint();
    refresh();
  };
  function local(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function radius() {
    return Math.min(
      120,
      Math.max(2, query('[data-radius]').valueAsNumber || 22),
    );
  }
  // Marks are made during a gesture only.
  function mark(f: number) {
    if (gesture!.erase) selection.delete(f);
    else selection.add(f);
  }
  // A stroke is made during a gesture, after pointerdown made the face map.
  function stroke(point: number[]) {
    if (gesture!.kind === 'lasso') {
      const previous = gesture!.points.at(-1);
      if (
        !previous ||
        Math.hypot(previous[0] - point[0], previous[1] - point[1]) >= 2
      )
        gesture!.points.push(point);
      overlay.replaceChildren();
      overlayPath(overlay, gesture!.points, true);
    } else {
      const previous = gesture!.points[0] ?? point;
      const steps = Math.max(
        1,
        Math.ceil(
          Math.hypot(point[0] - previous[0], point[1] - previous[1]) /
            Math.max(1, radius() / 2),
        ),
      );
      for (let j = 1; j <= steps; j++)
        brushFaces(
          depthMap!,
          previous[0] + ((point[0] - previous[0]) * j) / steps,
          previous[1] + ((point[1] - previous[1]) * j) / steps,
          radius(),
          mark,
        );
      gesture!.points[0] = point;
      overlay.replaceChildren();
      const circle = document.createElementNS(overlay.namespaceURI, 'circle');
      circle.setAttribute('cx', point[0] as unknown as string);
      circle.setAttribute('cy', point[1] as unknown as string);
      circle.setAttribute('r', radius() as unknown as string);
      overlay.append(circle);
      if (!ticket)
        ticket = requestAnimationFrame(() => {
          ticket = 0;
          highlight();
        });
    }
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      const kind = query('[data-paint]').value;
      if (e.button !== 0 || kind === 'orbit' || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const key = [
        source.cssWidth,
        source.cssHeight,
        ...source.camera.projectionMatrix.elements,
        ...source.camera.matrixWorldInverse.elements,
      ].join(',');
      if (key !== viewKey) {
        depthMap = visibleFaceMap(
          part,
          source.camera,
          source.cssWidth,
          source.cssHeight,
        );
        viewKey = key;
      }
      canvas.setPointerCapture(e.pointerId);
      gesture = {
        id: e.pointerId,
        kind,
        points: [],
        erase: query('[data-erase]').checked || e.altKey,
      };
      stroke(local(e));
      accept.disabled = true;
      lastOp = null;
    },
    true,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!gesture || gesture.id !== e.pointerId) return;
      e.stopImmediatePropagation();
      stroke(local(e));
    },
    true,
  );
  function finish(e: PointerEvent) {
    if (!gesture || gesture.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    if (gesture.kind === 'lasso' && e.type === 'pointerup')
      lassoFaces(depthMap!, gesture.points, mark);
    gesture = null;
    overlay.replaceChildren();
    refresh();
  }
  canvas.addEventListener('pointerup', finish, true);
  canvas.addEventListener('pointercancel', finish, true);
  canvas.addEventListener('lostpointercapture', finish, true);
  // Matching camera directions keeps the before/after geometry easy to compare.
  source.controls.addEventListener('change', () => {
    result.camera.position.copy(source.camera.position);
    result.camera.quaternion.copy(source.camera.quaternion);
    result.camera.zoom = source.camera.zoom;
    result.span = source.span;
    result.controls.target.copy(source.controls.target);
    result.camera.updateMatrixWorld();
    result.resize();
  });
  accept.textContent = 'Apply';
  accept.onclick = async () => {
    if (!lastOp) return;
    accept.disabled = true;
    try {
      if (await commit(lastOp)) dialog.close('ok');
      else {
        message.textContent = 'The edit could not be applied to this history.';
        accept.disabled = false;
      }
    } catch (error) {
      message.textContent = (error as Error).message;
      accept.disabled = false;
    }
  };
  refresh();
  try {
    return await finished;
  } finally {
    task.cancel();
    if (ticket) cancelAnimationFrame(ticket);
    source.dispose();
    result.dispose();
    dialog.remove();
  }
}
