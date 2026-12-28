import type { HeatMap } from './planner-hills.ts';
import { Viewport, type PartPaint, type ViewPart } from './viewport.ts';
import { pitch, sourcePartMap, xyOf, type Defs, type End, type LayoutNode, type PieceDef, type Row, type SourceMesh } from './planner-model.ts';
import { esc } from './ui.ts';
import { areaOutline } from './geometry/ground-edge.ts';
import type { RockPlan } from './geometry/rocks.ts';
import { creaseLineIndices, isTrackSurface } from './surface-features.ts';
import { slotTitle } from './slot-position.ts';
import { planShapes, type LayoutBuilding } from './planner-buildings.ts';
import { hasOffroad, isHill } from './geometry/offroad.ts';
import { offroadColours } from './geometry/offroad-surface.ts';
import { isOffroadHardware, offroadSurface, offroadSurfaceName } from './offroad-list.ts';
import type { Ring, Vec2 } from './types.ts';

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
  /** The ground: its pieces on the plan, and the corners to drag of the one chosen. */
  grounds?: { id: string; name: string; outline: Ring[]; pieces: { n: number; outline: Ring[]; at: Vec2 }[]; plugs: Vec2[]; ledge?: Ring[]; wires?: Ring[]; hole: number; curved?: boolean; corner?: number; fence?: { gate: boolean; d: string }[]; points?: Vec2[]; heat?: HeatMap | null }[];
  ground?: string | null;
  /** The pieces of ground and the rocks, as the 3D view shows them. */
  groundParts?: ViewPart[];
  /** The rocks: their levels on the plan. */
  rocks?: { id: string; name: string; levels: RockPlan['levels']; pieces: RockPlan['pieces'] }[];
  rock?: string | null;
  /** The outline with corners to drag: of the level chosen. */
  area?: { points: Vec2[]; curved: boolean; corner: number } | null;
}
/** Drawn along a section by its id: lines, kerbs, and what is not applied yet; hides says which old parts step back. */
export type DraftMarks = Map<string, { svg: string; hides: string }>;
/** A press on the plan: what it started on, and where. */
interface PlanDrag {
  building: string | undefined;
  /** A corner of an area: its place in the list; extra when it is a new one between two others. */
  corner?: { index: number; extra: boolean; points: Vec2[] };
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
// An off-road surface in its own colour, thin enough to see what is chosen
// under it. A hill is the road itself, so that is what gets the colour.
const offroadMarkup = (params: PieceDef['track']['params'], d: string) =>
  '<path class="pm-offroad" style="fill:#' + offroadColours(params)[1].toString(16).padStart(6, '0') + ';fill-opacity:.65;stroke:none" d="' + d + '"/>';
// Loose pins and caps lie nowhere in particular: they are listed, not drawn.
const isPlaced = (part: SourceMesh | undefined) => !!part && !isOffroadHardware(part);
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
// Its hills: coloured by height, with a line at every few millimetres.
const heatMarkup = (id: string, outline: Ring[], heat: HeatMap | null | undefined) =>
  heat
    ? '<clipPath id="heat-' + id + '"><path clip-rule="evenodd" d="' + pathD(outline) + '"/></clipPath><g clip-path="url(#heat-' + id + ')"><image href="' + heat.href + '" x="' + heat.box[0] + '" y="' + heat.box[1] + '" width="' + heat.box[2] + '" height="' + heat.box[3] + '" preserveAspectRatio="none"/><path class="pm-contour" d="' + heat.lines + '"/></g>'
    : '';
// The ground on the plan: under the track, its pieces with their numbers.
function groundMarkup(g: NonNullable<PlanDraw['grounds']>[number], chosen: boolean) {
  return (
    '<g data-ground-shape="' + g.id + '" class="pm-ground' + (chosen ? ' selected' : '') + '"><title>' + esc(g.name) + '</title>' +
    g.pieces.map((p) => '<path class="pm-ground-piece" d="' + pathD(p.outline) + '"/>').join('') +
    '<g class="pm-heat" data-heat="' + g.id + '">' + heatMarkup(g.id, g.outline, g.heat) + '</g>' +
    (g.ledge?.length ? '<path class="pm-ground-ledge" fill-rule="evenodd" d="' + pathD(g.ledge) + '"/>' : '') +
    (g.wires?.length ? '<path class="pm-ground-wires" fill-rule="evenodd" d="' + pathD(g.wires) + '"/>' : '') +
    g.plugs.map(([x, y]) => '<circle class="pm-ground-plug" cx="' + digits(x) + '" cy="' + digits(-y) + '" r="' + g.hole / 2 + '"/>').join('') +
    (g.fence ?? []).map((l) => '<path class="pm-ground-fence' + (l.gate ? ' gate' : '') + '" d="' + l.d + '"/>').join('') +
    (g.pieces.length > 1 ? g.pieces.map((p) => '<text class="pm-ground-number" x="' + digits(p.at[0]) + '" y="' + digits(-p.at[1]) + '">' + p.n + '</text>').join('') : '') +
    '</g>'
  );
}
// A rock: its levels, the higher the lighter, with their cracks; a level top as a plain plate.
const rockMarkup = (r: NonNullable<PlanDraw['rocks']>[number], chosen: boolean) =>
  '<g data-rock-shape="' + r.id + '" class="pm-rock' + (chosen ? ' selected' : '') + '"><title>' + esc(r.name) + (chosen ? ' · drag to move it' : '') + '</title>' +
  r.levels.map((l, i) => {
    const clip = 'rock-' + r.id + '-' + i, up = Math.min(80, 25 + l.to * 0.45);
    return '<clipPath id="' + clip + '"><path clip-rule="evenodd" d="' + pathD(l.outline) + '"/></clipPath><path class="pm-rock-level' + (l.smooth ? ' smooth' : '') + '" style="--up:' + digits(up) + '%" fill-rule="evenodd" d="' + pathD(l.outline) + '"/>' +
      (l.cracks.length ? '<path class="pm-rock-cracks' + (l.flat ? ' flat' : '') + '" clip-path="url(#' + clip + ')" d="' + pathD(l.cracks) + '"/>' : '');
  }).join('') +
  (r.pieces.length > 1 ? r.pieces.map((p) => '<path class="pm-rock-piece" d="' + pathD(p.outline) + '"/><text class="pm-ground-number" x="' + digits(p.at[0]) + '" y="' + digits(-p.at[1]) + '">' + p.n + '</text>').join('') : '') +
  '</g>';
export function createPlanView(
  host: HTMLElement,
  /** Without an id: the empty map was clicked. */
  onPick: (id: string | undefined, end?: string, extend?: boolean) => void,
  onMoveBuilding: (id: string, by: Vec2) => void = () => {},
  /** The corners of the chosen area of ground were changed. */
  onShape: (points: Vec2[]) => void = () => {},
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
  // An area being drawn: its corners so far, where the pointer is, and who asked.
  let sketch: { points: Vec2[]; at: Vec2 | null; done: (points: Vec2[] | null) => void } | null = null;
  // The brush for hills: how wide, what a touch does, and where it is.
  let brush: { radius: number; once: boolean; touch: (at: Vec2, back: boolean) => void; done: () => void } | null = null,
    over: Vec2 | null = null,
    stroke: Vec2 | null = null,
    planned: Vec2[] | null = null;
  const unit = () => box[2] / Math.max(1, svg.clientWidth); // one pixel, in mm
  // The corners to drag, and the area being drawn: over everything, the same size at any zoom.
  function overlay() {
    svg.querySelector('.pm-shape')?.remove();
    const u = unit(),
      dot = (cls: string, [x, y]: readonly number[], r: number, attr = '') => '<circle class="' + cls + '" cx="' + digits(x) + '" cy="' + digits(-y) + '" r="' + digits(r * u) + '" ' + attr + '/>';
    let html = '';
    if (sketch) {
      const line = [...sketch.points, ...(sketch.at ? [sketch.at] : [])];
      html = (line.length > 1 ? '<polygon class="pm-sketch" points="' + points(line) + '"/>' : '') + sketch.points.map((p, i) => dot(i ? 'pm-corner' : 'pm-corner first', p, i ? 5 : 7)).join('');
    } else {
      const ground = current?.area ?? current?.grounds?.find((g) => g.id === current!.ground),
        area = ground?.points,
        list = drag?.corner?.points ?? area;
      if (list?.length)
        html =
          '<polygon class="pm-sketch" points="' + points(areaOutline(list, { curved: !!ground?.curved, corner: ground?.corner ?? 0 })) + '"/>' +
          list.map((p, i) => { const q = list[(i + 1) % list.length]; return dot('pm-corner extra', [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], 4, 'data-between="' + i + '"'); }).join('') +
          list.map((p, i) => dot('pm-corner', p, 6, 'data-corner="' + i + '"')).join('');
    }
    if (planned) html += '<polygon class="pm-sketch pm-planned" points="' + points(planned) + '"/>';
    if (brush && over) html += '<circle class="pm-brush" cx="' + digits(over[0]) + '" cy="' + digits(-over[1]) + '" r="' + digits(brush.radius) + '"/>';
    if (html) svg.insertAdjacentHTML('beforeend', '<g class="pm-shape">' + html + '</g>');
  }
  const update = () => {
    svg.setAttribute('viewBox', box.join(' '));
    if (sketch || brush || planned || current?.ground || current?.area) overlay();
  };
  function endSketch(keep: boolean) {
    const was = sketch;
    if (!was) return;
    sketch = null;
    svg.classList.remove('sketching');
    overlay();
    was.done(keep && was.points.length > 2 ? was.points : null);
  }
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
      ...(current.grounds ?? []).filter((g) => g.outline.length || g.points?.length).map((g) => {
        const all = [...g.outline.flat(), ...(g.points ?? [])],
          xs = all.map(([x]) => x),
          ys = all.map(([, y]) => y);
        return { bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
      }),
      ...(current.rocks ?? []).filter((r) => r.levels.length).map((r) => {
        const all = r.levels.flatMap((l) => l.outline.flat()), xs = all.map(([x]) => x), ys = all.map(([, y]) => y);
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
    { rows, ends, chosen, selected, defs, blocks, blocked = [], marked = new Set(), drafts = new Map(), buildings = [], building = null, homes = [], grounds = [], ground = null, groundParts = [], rocks = [], rock = null, area = null }: PlanDraw,
    refit = false,
  ) {
    current = { rows, ends, chosen, selected, defs, blocks, blocked, marked, drafts, buildings, building, homes, grounds, ground, groundParts, rocks, rock, area };
    if (mode === 'solid') {
      if (!viewport) {
        viewport = new Viewport(solid, (id: string) => onPick(id.split('/')[0] || undefined));
        // A building's parts in its colours, as placed; the track in the colours of its parts.
        viewport.setPaint(PAINT_TINT, false);
        viewport.showShadows();
      }
      const free = new Set(ends.map((e) => e.key));
      const parts = rows.flatMap(({ n, def }) =>
        def.sections[n.index].parts
          .filter(
            (id) =>
              !free.has(n.id + ':' + def.sections[n.index].hardwareEnds[id]) && isPlaced(sourcePartMap(def).get(id)),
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
      viewport.setParts([...parts, ...blocks, ...homes, ...groundParts], refit || !fitted);
      // Forget placements that left the layout.
      const live = new Set(parts.map((p) => p.id));
      for (const key of placedCache.keys()) if (!live.has(key)) placedCache.delete(key);
      viewport.select(
        ground || rock
          ? groundParts.find((p) => p.id.startsWith((ground || rock) + '/'))?.id
          : building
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
        // The road over its borders, and what lies on the road over that.
        const layer = (part: SourceMesh) => (part.role === 'road' ? 1 : part.role === 'offroad' ? 2 : 0);
        const path = (id: string) =>
          pathD(
            (map.get(id)!.outline ?? []).map((loop) =>
              loop.map((p) => xyOf(n.pose, p)),
            ),
          );
        const piece = s.parts
          .filter((id) => map.get(id)!.outline && isPlaced(map.get(id)))
          .sort(
            (a, b) =>
              layer(map.get(a)!) - layer(map.get(b)!),
          )
          .map(
            (id) =>
              map.get(id)!.role === 'offroad'
                ? offroadMarkup(def.track.params, path(id))
                : '<path class="pm-' +
                  map.get(id)!.role +
                  '" d="' +
                  path(id) +
                  '"/>' +
                  (map.get(id)!.role === 'road' && isHill(def.track.params) ? offroadMarkup(def.track.params, path(id)) : ''),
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
          (hasOffroad(def.track.params) ? ' · ' + esc(offroadSurfaceName(offroadSurface(def.track.params))) : '') +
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
      grounds.map((g) => groundMarkup(g, g.id === ground)).join('') +
      rocks.map((r) => rockMarkup(r, r.id === rock)).join('') +
      body +
      buildings.map((entry) => buildingMarkup(entry, building)).join('') +
      marks +
      ports;
    if (refit || !fitted) fit();
    else update();
    overlay();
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
  svg.addEventListener('contextmenu', (e) => brush && e.preventDefault());
  svg.addEventListener('pointerleave', () => {
    if (!brush || stroke) return;
    over = null;
    overlay();
  });
  svg.onpointerdown = (e) => {
    if (brush && e.button === 0 && !(e.target as Element).closest('[data-corner], [data-between]')) {
      const p = svgPoint(e);
      stroke = over = [p.x, -p.y];
      svg.setPointerCapture(e.pointerId);
      brush.touch(stroke, e.shiftKey);
      return;
    }
    const home = sketch ? null : (e.target as Element).closest<SVGElement>('[data-building], .pm-rock.selected');
    const dot = sketch ? null : (e.target as Element).closest<SVGElement>('[data-corner], [data-between]');
    const shape = dot && (current?.area ?? current?.grounds?.find((g) => g.id === current!.ground))?.points;
    const extra = dot?.dataset.between !== undefined;
    drag = {
      corner: shape ? { index: Number(extra ? dot!.dataset.between : dot!.dataset.corner), extra, points: shape.map(([x, y]): Vec2 => [x, y]) } : undefined,
      // Dragging a building or the chosen rock moves it; dragging anything else pans.
      building: home?.dataset.building ?? home?.dataset.rockShape,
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
    if (brush) {
      const p = svgPoint(e), to: Vec2 = [p.x, -p.y];
      over = to;
      // A touch every quarter of the brush, however fast it goes.
      if (stroke && !brush.once) {
        const every = brush.radius / 4, far = Math.hypot(to[0] - stroke[0], to[1] - stroke[1]), n = Math.min(400, Math.floor(far / every)), from: Vec2 = stroke;
        for (let i = 1; i <= n; i++) brush.touch((stroke = [from[0] + ((to[0] - from[0]) * i * every) / far, from[1] + ((to[1] - from[1]) * i * every) / far]), e.shiftKey);
      }
      overlay();
      if (stroke) return;
    }
    if (sketch) {
      const p = svgPoint(e);
      sketch.at = [p.x, -p.y];
      overlay();
    }
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) < 4 && !drag.moved) return;
    if (drag.corner?.extra) {
      // A new corner between two others, from here on dragged like any other.
      drag.corner.points.splice(drag.corner.index + 1, 0, [0, 0]);
      drag.corner = { ...drag.corner, index: drag.corner.index + 1, extra: false };
    }
    drag.moved = true;
    if (drag.corner) {
      const p = svgPoint(e);
      drag.corner.points[drag.corner.index] = [p.x, -p.y];
      overlay();
      return;
    }
    if (drag.building) {
      const p = svgPoint(e);
      svg.querySelector('[data-building="' + drag.building + '"], [data-rock-shape="' + drag.building + '"]')?.setAttribute('transform', 'translate(' + (p.x - drag.from!.x) + ' ' + (p.y - drag.from!.y) + ')');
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
    if (stroke) {
      stroke = null;
      brush?.done();
    }
    const corner = drag?.corner;
    drag = null;
    if (corner) overlay();
  };
  svg.addEventListener('dblclick', () => endSketch(true));
  // The corner clicked last and when: the plan holds the pointer, so a double click does not say where it was.
  let tapped = { index: -1, at: 0 };
  svg.onpointerup = (e) => {
    if (stroke) {
      stroke = null;
      brush?.done();
      return;
    }
    // While painting, a click with another button chooses nothing.
    if (brush && !drag?.corner) {
      drag = null;
      return;
    }
    if (sketch && drag && !drag.moved) {
      drag = null;
      const p = svgPoint(e),
        at: Vec2 = [p.x, -p.y],
        close = (q: Vec2 | undefined, far: number) => !!q && Math.hypot(q[0] - at[0], q[1] - at[1]) < far * unit();
      // The first corner again closes it; the second click of a double click is no corner.
      if (sketch.points.length > 2 && close(sketch.points[0], 12)) return endSketch(true);
      if (!close(sketch.points.at(-1), 4)) sketch.points.push(at);
      return overlay();
    }
    if (drag?.corner) {
      const { points: moved, index, extra } = drag.corner,
        changed = drag.moved,
        twice = !extra && tapped.index === index && e.timeStamp - tapped.at < 450;
      drag = null;
      tapped = { index: changed || extra || twice ? -1 : index, at: e.timeStamp };
      if (changed) onShape(moved);
      else if (twice && moved.length > 3) onShape(moved.filter((_, i) => i !== index));
      return;
    }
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
        end?.split(':')[0] ?? drag.target.closest<SVGElement>('[data-node]')?.dataset.node ?? drag.target.closest<SVGElement>('[data-rock-shape]')?.dataset.rockShape ?? drag.target.closest<SVGElement>('[data-ground-shape]')?.dataset.groundShape;
      onPick(id, end, drag.extend && !end);
    }
    drag = null;
  };
  return {
    draw,
    fit,
    // The middle of the plan in view, where a new building is put.
    centre: () => [box[0] + box[2] / 2, -(box[1] + box[3] / 2)],
    /** Draws an area: a corner at each click. done gets its corners, or null when it was given up. */
    sketchArea(done: (points: Vec2[] | null) => void) {
      endSketch(false);
      sketch = { points: [], at: null, done };
      svg.classList.add('sketching');
      overlay();
    },
    endSketch,
    /** The brush for hills, or null to stop painting. */
    setBrush(value: typeof brush) {
      brush = value;
      if (!value) over = stroke = null;
      svg.classList.toggle('painting', !!value);
      overlay();
    },
    get painting() {
      return !!stroke;
    },
    /** Shows the heights of a ground while they are painted. */
    showHeat(id: string, heat: HeatMap | null) {
      const g = current?.grounds?.find((o) => o.id === id), at = svg.querySelector('[data-heat="' + id + '"]');
      if (g && at) at.innerHTML = heatMarkup(id, g.outline, heat);
    },
    get sketching() {
      return !!sketch;
    },
    /** The outline of a building being made, or null. */
    plan(outline: Vec2[] | null) {
      planned = outline;
      overlay();
    },
    /** Takes back the last corner. */
    unsketch() {
      sketch?.points.pop();
      overlay();
    },
    setMode(value: string) {
      if (value !== 'plan') endSketch(false);
      mode = value;
      (svg as SVGSVGElement & { hidden: boolean }).hidden = value !== 'plan';
      solid.hidden = value !== 'solid';
      // SVG elements do not reflect the HTML hidden attribute.
      svg.style.display = value === 'plan' ? 'block' : 'none';
      if (current) draw(current, true);
    },
  };
}
