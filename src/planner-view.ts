import { Viewport, type PartPaint, type ViewPart } from './viewport.ts';
import { pitch, sourcePartMap, xyOf, type Defs, type End, type LayoutNode, type PieceDef, type Row, type SourceMesh } from './planner-model.ts';
import { esc } from './ui.ts';
import { creaseLineIndices, isTrackSurface } from './surface-features.ts';
import { slotTitle } from './slot-position.ts';
import { planShapes, type LayoutBuilding } from './planner-buildings.ts';
import type { Vec2 } from './types.ts';

/** What the plan view draws: the placed sections, their ends, what is chosen, and the buildings. */
export interface PlanDraw {
  rows: Row[];
  ends: End[];
  chosen?: string | null;
  selected?: string | null;
  defs?: Defs;
  /** Supports under raised roads, as the 3D view shows them. */
  blocks: ViewPart[];
  /** Ends that touch but do not join, and why. */
  blocked?: { a: End; b: End; text: string }[];
  marked?: Set<string>;
  drafts?: DraftMarks;
  buildings?: LayoutBuilding[];
  building?: string | null;
  /** The buildings' parts, as the 3D view shows them. */
  homes?: ViewPart[];
}
/** Drawn along a section by its id: lines, kerbs, and what is not applied yet; hides says which old parts step back. */
export type DraftMarks = Map<string, { svg: string; hides: string }>;
/** A press on the plan: what it started on, and where. */
interface PlanDrag {
  building: string | undefined;
  from: DOMPoint | null;
  x: number;
  y: number;
  target: Element;
  box: number[];
  moved: boolean;
  extend: boolean;
}

// The colours a placed building's part carries (placeParts gives each its tint).
const PAINT_TINT = (part: ViewPart) => (part as { tint?: PartPaint | null }).tint ?? null;
const digits = (n: number) => Number(n.toFixed(3));
const points = (path: readonly (readonly number[])[]) =>
  path.map(([x, y]) => digits(x) + ',' + digits(-y)).join(' ');
const pathD = (loops: readonly (readonly (readonly number[])[])[]) =>
  loops.map((loop) => 'M' + points(loop) + 'Z').join(' ');
// Placed copies are kept while their section stays put, so the 3D view only
// builds meshes for what changed. Edge lines belong to the source part: every
// placement of a part shares the same triangles, so they are worked out once.
const placedCache = new Map<string, { part: SourceMesh; pose: string; placed: ViewPart }>();
function placedFor(part: SourceMesh, node: LayoutNode, def: PieceDef) {
  const key = node.id + '/' + part.id,
    pose = JSON.stringify([node.pose, node.h, def.track.params.height]);
  const hit = placedCache.get(key);
  if (hit?.part === part && hit.pose === pose) return hit.placed;
  if (isTrackSurface(part)) part.creaseLines ??= creaseLineIndices(part);
  const placed = placedMesh(part, node, def);
  placedCache.set(key, { part, pose, placed });
  return placed;
}
function placedMesh(part: SourceMesh, node: LayoutNode, def: PieceDef) {
  const pose = pitch(node, def),
    h = def.track.params.height,
    sec = Math.hypot(1, pose.slope);
  function point(x: number, y: number, z: number) {
    return [
      ...xyOf(node.pose, [x, y]),
      Math.max(
        0,
        z * sec +
          h * (1 - sec) +
          pose.start +
          pose.slope *
            ((x - pose.origin[0]) * pose.direction[0] +
              (y - pose.origin[1]) * pose.direction[1]),
      ),
    ];
  }
  const positions = new Float32Array(part.positions.length);
  for (let i = 0; i < positions.length; i += 3)
    positions.set(
      point(part.positions[i], part.positions[i + 1], part.positions[i + 2]),
      i,
    );
  const indices = node.pose.flip ? part.indices.slice() : part.indices;
  if (node.pose.flip)
    for (let i = 0; i < indices.length; i += 3)
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  return {
    ...part,
    id: node.id + '/' + part.id,
    positions,
    indices,
    bounds: undefined,
    kerbMarkings: part.kerbMarkings?.map((m) => ({
      ...m,
      points: m.points.map((p) => point(...(p as [number, number, number]))),
    })),
  };
}
// A building on the plan: its base, the outline of each storey, and a bar
// along the garage door so its front shows.
function buildingMarkup(entry: LayoutBuilding, chosen: string | null | undefined) {
  const { base, storeys, dividers, doors } = planShapes(entry);
  return (
    '<g data-building="' + entry.id + '" class="pm-building' + (entry.id === chosen ? ' selected' : '') + '"><title>' + esc(entry.name) +
    ' · drag to move it; dropped near the track it stands along the border</title>' +
    '<path class="pm-building-base" d="' + pathD([base]) + '"/>' +
    storeys.map((loop) => '<path class="pm-building-storey" d="' + pathD([loop]) + '"/>').join('') +
    dividers.map((line) => '<polyline class="pm-building-divider" points="' + points(line) + '"/>').join('') +
    doors.map((door) => '<polyline class="pm-building-door" points="' + points(door) + '"/>').join('') +
    '</g>'
  );
}
export function createPlanView(
  host: HTMLElement,
  /** Without an id: the empty map was clicked. */
  onPick: (id: string | undefined, end?: string, extend?: boolean) => void,
  onMoveBuilding: (id: string, by: Vec2) => void = () => {},
) {
  // Both are in the planner's markup.
  const svg = host.querySelector<SVGSVGElement>('.planner-map')!,
    solid = host.querySelector<HTMLElement>('.planner-solid')!;
  let viewport: Viewport | undefined,
    current: PlanDraw | undefined,
    mode = 'plan',
    box = [-250, -160, 500, 320],
    drag: PlanDrag | null = null,
    fitted = false,
    markup = new Map<string, string>();
  const update = () => svg.setAttribute('viewBox', box.join(' '));
  function fit() {
    if (!current) return;
    const w = svg.clientWidth || host.clientWidth,
      h = svg.clientHeight || host.clientHeight;
    // The track and the buildings beside it.
    const rows = [
      ...current.rows,
      ...(current.buildings ?? []).map((entry) => {
        const base = planShapes(entry).base;
        const xs = base.map(([x]) => x),
          ys = base.map(([, y]) => y);
        return { bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
      }),
    ];
    const [l, b, r, t] = rows.reduce(
      ([l, b, r, t], { bounds: v }) => [
        Math.min(l, v[0]),
        Math.min(b, v[1]),
        Math.max(r, v[2]),
        Math.max(t, v[3]),
      ],
      [Infinity, Infinity, -Infinity, -Infinity],
    );
    const aspect = Math.max(0.2, w / Math.max(1, h)),
      height = rows.length
        ? Math.max(140, (r - l) / aspect, t - b) * 1.26
        : 460;
    const width = height * aspect,
      cx = rows.length ? (l + r) / 2 : 0,
      cy = rows.length ? -(b + t) / 2 : 0;
    box = [cx - width / 2, cy - height / 2, width, height];
    update();
    fitted = true;
    if (mode === 'solid') viewport?.fit();
  }
  function draw(
    { rows, ends, chosen, selected, defs, blocks, blocked = [], marked = new Set(), drafts = new Map(), buildings = [], building = null, homes = [] }: PlanDraw,
    refit = false,
  ) {
    current = { rows, ends, chosen, selected, defs, blocks, blocked, marked, drafts, buildings, building, homes };
    if (mode === 'solid') {
      if (!viewport) {
        viewport = new Viewport(solid, (id: string) => onPick(id.split('/')[0] || undefined));
        // A building's parts in its colours, as placed; the track in the colours of its parts.
        viewport.setPaint(PAINT_TINT, false);
      }
      const free = new Set(ends.map((e) => e.key));
      const parts = rows.flatMap(({ n, def }) =>
        def.sections[n.index].parts
          .filter(
            (id) =>
              !free.has(n.id + ':' + def.sections[n.index].hardwareEnds[id]),
          )
          .map((id) =>
            placedFor(
              ((n.pose.flip && def.mirroredParts) || sourcePartMap(def)).get(
                id,
              )!,
              n,
              def,
            ),
          ),
      );
      viewport.setParts([...parts, ...blocks, ...homes], refit || !fitted);
      // Forget placements that left the layout.
      const live = new Set(parts.map((p) => p.id));
      for (const key of placedCache.keys()) if (!live.has(key)) placedCache.delete(key);
      viewport.select(
        building
          ? homes.find((p) => p.id.startsWith(building + '/'))?.id
          : parts.find((p) => p.id.startsWith(selected + '/') && p.role === 'road')?.id,
        new Set(),
      );
      fitted = true;
      return;
    }
    const elevation = (r: Row) =>
      Math.max(...r.n.h) +
      Math.max(0, ...r.def.sections[r.n.index].ports.map((p) => p.baseZ || 0));
    const used = new Map<string, string>();
    const body = rows
      .slice()
      .sort((a, b) => elevation(a) - elevation(b))
      .map(({ n, def, key }) => {
        // Unchanged sections reuse their markup from the last drawing.
        const along = drafts.get(n.id);
        const id = [n.id, key, n.id === selected, marked.has(n.id), def.name, along?.hides, along?.svg].join('|');
        const known = markup.get(id);
        if (known !== undefined) {
          used.set(id, known);
          return known;
        }
        const s = def.sections[n.index],
          map = sourcePartMap(def),
          slot = slotTitle(def.track.params);
        const path = (id: string) =>
          pathD(
            (map.get(id)!.outline ?? []).map((loop) =>
              loop.map((p) => xyOf(n.pose, p)),
            ),
          );
        const piece = s.parts
          .filter((id) => map.get(id)!.outline)
          .sort(
            (a, b) =>
              Number(map.get(a)!.role === 'road') -
              Number(map.get(b)!.role === 'road'),
          )
          .map(
            (id) =>
              '<path class="pm-' +
              map.get(id)!.role +
              '" d="' +
              path(id) +
              '"/>',
          )
          .join('');
        const lanes = s.lanes
          .map(
            (line) =>
              '<polyline points="' +
              points(line.map((p) => xyOf(n.pose, p))) +
              '"/>',
          )
          .join('');
        const html =
          '<g data-node="' +
          n.id +
          '" class="pm-piece' +
          (n.id === selected ? ' selected' : '') +
          (marked.has(n.id) ? ' marked' : '') +
          (Math.max(...n.h) > 0 ? ' elevated' : '') +
          (along?.hides ?? '') +
          '"><title>' +
          esc(def.name) +
          ' · ' +
          esc(s.road) +
          (slot && !def.name.includes(slot) ? ' · ' + esc(slot) : '') +
          '</title>' +
          piece +
          (along?.svg ?? '') +
          lanes +
          '</g>';
        used.set(id, html);
        return html;
      })
      .join('');
    markup = used;
    const radius = Math.max(
      2,
      Math.min(22, (box[2] / Math.max(200, svg.clientWidth)) * 6),
    );
    // Ends that touch but do not join: a bar along the seam and a ring, and
    // the reason as the tooltip of both ends. Clicks still reach the ends.
    const reasons = new Map(
      blocked.flatMap((j) => [j.a, j.b].map((e): [string, string] => [e.key, j.text])),
    );
    // vector-effect is not inherited, so each shape carries the whole style.
    const warning =
      ' style="fill:none;stroke:var(--warn);stroke-width:3;stroke-linecap:round;vector-effect:non-scaling-stroke;pointer-events:none"/>';
    const marks = blocked
      .map(({ a }) => {
        const [from, to] = [a.edges[0], a.edges.at(-1)!];
        return (
          '<g class="pm-blocked"><line x1="' +
          digits(from[0]) +
          '" y1="' +
          digits(-from[1]) +
          '" x2="' +
          digits(to[0]) +
          '" y2="' +
          digits(-to[1]) +
          '"' +
          warning +
          '<circle cx="' +
          a.xy[0] +
          '" cy="' +
          -a.xy[1] +
          '" r="' +
          radius * 1.9 +
          '"' +
          warning +
          '</g>'
        );
      })
      .join('');
    const ports = ends
      .map(
        (e) =>
          '<g data-end="' +
          e.key +
          '" class="pm-end' +
          (chosen === e.key ? ' active' : '') +
          '"><title>' +
          esc(reasons.get(e.key) ?? 'Build from this end') +
          '</title><circle class="hit" cx="' +
          e.xy[0] +
          '" cy="' +
          -e.xy[1] +
          '" r="' +
          radius * 2.3 +
          '"/><circle cx="' +
          e.xy[0] +
          '" cy="' +
          -e.xy[1] +
          '" r="' +
          radius +
          '"/></g>',
      )
      .join('');
    svg.innerHTML =
      '<defs><pattern id="plan-grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="var(--d-guide)" stroke-width="0.8" vector-effect="non-scaling-stroke"/></pattern></defs><rect x="-1000000" y="-1000000" width="2000000" height="2000000" fill="url(#plan-grid)"/>' +
      body +
      buildings.map((entry) => buildingMarkup(entry, building)).join('') +
      marks +
      ports;
    if (refit || !fitted) fit();
    else update();
  }
  function svgPoint(e: MouseEvent) {
    const pt = new DOMPoint(e.clientX, e.clientY);
    return pt.matrixTransform(svg.getScreenCTM()!.inverse());
  }
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = svgPoint(e),
        factor = Math.exp(Math.max(-0.6, Math.min(0.6, e.deltaY * 0.0015)));
      if (box[2] * factor < 15 || box[2] * factor > 100000) return;
      box = [
        p.x + (box[0] - p.x) * factor,
        p.y + (box[1] - p.y) * factor,
        box[2] * factor,
        box[3] * factor,
      ];
      update();
    },
    { passive: false },
  );
  svg.onpointerdown = (e) => {
    const home = (e.target as Element).closest<SVGElement>('[data-building]');
    drag = {
      // Dragging a building moves it; dragging anything else pans.
      building: home?.dataset.building,
      from: home ? svgPoint(e) : null,
      x: e.clientX,
      y: e.clientY,
      target: e.target as Element,
      box: [...box],
      moved: false,
      // Ctrl, Cmd or Shift adds the section to the selection.
      extend: e.ctrlKey || e.metaKey || e.shiftKey,
    };
    svg.setPointerCapture(e.pointerId);
  };
  svg.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) < 4 && !drag.moved) return;
    drag.moved = true;
    if (drag.building) {
      const p = svgPoint(e);
      svg.querySelector('[data-building="' + drag.building + '"]')?.setAttribute('transform', 'translate(' + (p.x - drag.from!.x) + ' ' + (p.y - drag.from!.y) + ')');
      return;
    }
    const scale = 1 / svg.getScreenCTM()!.a;
    box = [
      drag.box[0] - dx * scale,
      drag.box[1] - dy * scale,
      ...drag.box.slice(2),
    ];
    update();
  };
  svg.onpointercancel = () => {
    drag = null;
  };
  svg.onpointerup = (e) => {
    if (drag?.building) {
      const p = svgPoint(e);
      // The plan draws y upwards.
      if (drag.moved) onMoveBuilding(drag.building, [p.x - drag.from!.x, -(p.y - drag.from!.y)]);
      else onPick(drag.building);
      drag = null;
      return;
    }
    if (drag && !drag.moved) {
      const end = drag.target.closest<SVGElement>('[data-end]')?.dataset.end;
      const id =
        end?.split(':')[0] ?? drag.target.closest<SVGElement>('[data-node]')?.dataset.node;
      onPick(id, end, drag.extend && !end);
    }
    drag = null;
  };
  return {
    draw,
    fit,
    // The middle of the plan in view, where a new building is put.
    centre: () => [box[0] + box[2] / 2, -(box[1] + box[3] / 2)],
    setMode(value: string) {
      mode = value;
      (svg as SVGSVGElement & { hidden: boolean }).hidden = value !== 'plan';
      solid.hidden = value !== 'solid';
      // SVG elements do not reflect the HTML hidden attribute.
      svg.style.display = value === 'plan' ? 'block' : 'none';
      if (current) draw(current, true);
    },
  };
}
