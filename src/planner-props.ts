// Putting props on the plug holes of a ground in the Track Planner: a prop is
// a small building of the layout, a kit of one on pegs, and the ground makes
// the holes it needs (geometry/ground-stands.ts).
import polygonClipping from 'polygon-clipping';
import { esc } from './ui.ts';
import { btn, hint, num } from './planner-panel.ts';
import { footprint, layoutBuilding, toPlan, type BuildingPose, type LayoutBuilding, type PlacedBuilding } from './planner-buildings.ts';
import { PEG_DEFAULTS, PEGGED, pegHole, pegsOf } from './geometry/prop-pegs.ts';
import { propsRow, type PropsKit } from './geometry/props-kit.ts';
import { propOf } from './geometry/props.ts';
import { SCALES, type ModelScale } from './geometry/model-scale.ts';
import { withBuilding } from './geometry/thickness.ts';
import { insideOf } from './geometry/ground.ts';
import { MISSES, type GroundProp } from './geometry/ground-stands.ts';
import type { GroundPlan } from './planner-ground.ts';
import type { Ring, Vec2 } from './types.ts';

/** The prop a click on the plan puts down: the same for every ground, until the app closes. */
export interface PropTool {
  on: boolean;
  type: string;
  scale: ModelScale;
  /** Its front away from the track. */
  flip: boolean;
  /** For a whole row: on every hole, every second one, and so on. */
  every: number;
}
export const propTool = (): PropTool => ({ on: false, type: 'street-lamp', scale: 32, flip: false, every: 1 });
const PREFIX = 'p-';
export const isPropField = (field: string | undefined) => !!field?.startsWith(PREFIX);
export function withPropTool(t: PropTool, field: string, value: string | boolean): PropTool {
  const key = field.slice(PREFIX.length);
  if (key === 'type') return PEGGED.includes(String(value)) ? { ...t, type: String(value) } : t;
  if (key === 'scale') return SCALES.includes(Number(value) as ModelScale) ? { ...t, scale: Number(value) as ModelScale } : t;
  if (key === 'flip') return { ...t, flip: value === true };
  if (key !== 'every') return t;
  const n = Number(value);
  if (!String(value).trim() || !Number.isInteger(n) || n < 1 || n > 20) throw Error('On every so many holes: a whole number from 1 to 20.');
  return { ...t, every: n };
}

type Kit = PropsKit & { scale?: number };
/** What a kit of props on pegs asks of the ground; null for any other building. */
export function peggedOf(entry: PlacedBuilding & { id: string }): GroundProp | null {
  const b = entry.building as Kit;
  if (b.kind !== 'props' || !b.pegs) return null;
  return withBuilding(b, () => {
    const pegs = propsRow(b).flatMap((p) => (pegsOf(p.type, b)?.at ?? []).map(([x, y]) => toPlan(entry, [p.x + x, y])));
    if (!pegs.length) return null;
    const { wide, deep } = pegHole({ ...PEG_DEFAULTS, ...b });
    return { id: entry.id, ring: footprint(entry), pegs, wide, deep };
  });
}
export const pegLengthOf = (entry: PlacedBuilding) => (entry.building as Kit).pegLength ?? PEG_DEFAULTS.pegLength;

/** The nearest place on some lines, and which way the line goes there. */
function nearestOn(rings: readonly Ring[], at: Vec2) {
  let best: { d: number; p: Vec2; dir: Vec2 } | null = null;
  for (const ring of rings)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      if (l < 1e-6) return;
      const t = Math.min(1, Math.max(0, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / (l * l))), p: Vec2 = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(p[0] - at[0], p[1] - at[1]);
      if (!best || d < best.d) best = { d, p, dir: [dx / l, dy / l] };
    });
  return best as { d: number; p: Vec2; dir: Vec2 } | null;
}
/** The prop with the middle of its pegs at a place, along the nearest edge of the ground and facing the track. */
export function poseAt(entry: PlacedBuilding, at: Vec2, outline: readonly Ring[], track: readonly Ring[], flip = false): BuildingPose {
  const edge = nearestOn(outline, at), road = nearestOn(track, at);
  let a = entry.pose.a;
  if (edge) {
    let n: Vec2 = [-edge.dir[1], edge.dir[0]];
    const to = road ? [road.p[0] - at[0], road.p[1] - at[1]] : [edge.p[0] - at[0], edge.p[1] - at[1]];
    if (n[0] * to[0] + n[1] * to[1] < 0 !== flip) n = [-n[0], -n[1]];
    // Its front looks along -y of its own.
    a = Math.atan2(n[1], n[0]) + Math.PI / 2;
  }
  const { pegs } = peggedOf({ building: entry.building, pose: { x: 0, y: 0, a }, id: '' })!, k = pegs.length;
  return { x: at[0] - pegs.reduce((s, p) => s + p[0], 0) / k, y: at[1] - pegs.reduce((s, p) => s + p[1], 0) / k, a };
}
export function newProp(t: Pick<PropTool, 'type' | 'scale'>, id: string): LayoutBuilding {
  const building = { kind: 'props', items: [{ type: t.type, count: 1 }], pegs: true, ...(t.scale !== 32 && { scale: t.scale }) };
  const entry = layoutBuilding({ name: propOf(t.type)!.name, building }, { x: 0, y: 0, a: 0 }, id);
  if (!peggedOf(entry)) throw Error('The ' + propOf(t.type)!.name.toLowerCase() + ' is too small for a peg at 1:' + t.scale + '.');
  return entry;
}
/** The free plug hole a click means: the nearest within reach. */
export function holeAt(plan: Pick<GroundPlan, 'plugs'>, at: Vec2, reach: number): Vec2 | null {
  let best: Vec2 | null = null, far = reach;
  for (const p of plan.plugs) { const d = Math.hypot(p[0] - at[0], p[1] - at[1]); if (d <= far) { far = d; best = p; } }
  return best;
}
/** Whether a place on the plan is on a ground. */
export const onGround = (plan: Pick<GroundPlan, 'outline'>, at: Vec2) => insideOf(plan.outline)(at);
/** The prop on pegs under a click. */
export const propUnder = (entries: readonly LayoutBuilding[], at: Vec2) => entries.find((e) => { const p = peggedOf(e); return !!p && insideOf([p.ring])(at); });

const boxOf = (ring: readonly Vec2[]) => ring.reduce(([l, b, r, t], [x, y]) => [Math.min(l, x), Math.min(b, y), Math.max(r, x), Math.max(t, y)], [Infinity, Infinity, -Infinity, -Infinity]);
/** Whether two outlines lie over each other by more than a touch. */
function meets(a: Ring, b: Ring) {
  const p = boxOf(a), q = boxOf(b);
  if (p[0] >= q[2] || q[0] >= p[2] || p[1] >= q[3] || q[1] >= p[3]) return false;
  const area = (r: readonly (readonly number[])[]) => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2);
  return polygonClipping.intersection([a], [b]).reduce((s, poly) => s + area(poly[0]), 0) > 0.5;
}
/** A prop on every so many free holes, clear of each other and of the buildings there. */
export function propRow(t: PropTool, plan: Pick<GroundPlan, 'plugs' | 'outline'>, track: readonly Ring[], buildings: readonly LayoutBuilding[], newId: () => string, most: number): { props: LayoutBuilding[]; left: number } {
  const props: LayoutBuilding[] = [], taken = buildings.map((b) => footprint(b));
  const within = insideOf(plan.outline);
  let left = 0;
  const holes = plan.plugs.filter((_, i) => i % t.every === 0);
  for (const at of holes) {
    const entry = newProp(t, newId());
    entry.pose = poseAt(entry, at, plan.outline, track, t.flip);
    const ring = footprint(entry);
    // Near a corner its pegs can be beside the ground.
    const { pegs, wide } = peggedOf(entry)!, stands = pegs.every((p) => within(p) && nearestOn(plan.outline, p)!.d >= wide / 2 + 1.5);
    if (!stands || props.length >= most || taken.some((r) => meets(ring, r))) { left++; continue; }
    taken.push(ring);
    props.push(entry);
  }
  return { props, left };
}

const select = (key: string, label: string, options: readonly (readonly [string, string])[], value: string) =>
  '<label class="field"><span>' + label + '</span><select data-pl-field="' + PREFIX + key + '">' + options.map(([id, text]) => '<option value="' + id + '"' + (id === value ? ' selected' : '') + '>' + esc(text) + '</option>').join('') + '</select></label>';
/** The panel's section: what to put down, and how. */
export function propFields(t: PropTool, plan: GroundPlan | undefined, names: (id: string) => string) {
  const holes = plan?.plugs.length ?? 0, stands = plan?.stands.length ?? 0;
  const options = PEGGED.map((id): [string, string] => [id, propOf(id)!.name]).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    select('type', 'Prop', options, t.type) +
    select('scale', 'Scale', SCALES.map((s): [string, string] => [String(s), '1:' + s]), String(t.scale)) +
    '<label class="check"><input type="checkbox" data-pl-field="p-flip"' + (t.flip ? ' checked' : '') + '><span>Its back to the track</span></label>' +
    btn('prop-tool', t.on ? 'Stop placing' : 'Click them on', t.on ? 'check' : 'plus', 'secondary wide') +
    hint(t.on ? 'Click a plug hole to put one on it, or anywhere else on the ground. Click a prop to take it off again.' : 'The ground gets holes for its pegs, exactly where they are.') +
    (holes
      ? num('p-every', 'On every so many holes', t.every, '', { min: 1, max: 20 }) + btn('prop-row', 'Put them along the whole row', 'join', 'secondary wide')
      : hint('For a whole row at once, first choose where under Plug holes.')) +
    (plan?.missed ?? []).map((m) => '<p class="pl-note warn">' + esc(names(m.id)) + ': ' + MISSES[m.why] + '</p>').join('') +
    (stands ? btn('prop-clear', 'Take all ' + stands + ' off', 'close', 'secondary wide') : '')
  );
}
