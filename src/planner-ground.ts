// The ground round the track in the Track Planner: what lies round it, its
// list on the left, its settings on the right, and the map and notes that go
// with its print files. The shapes themselves are made in geometry/ground.ts.
import { esc, icon } from './ui.ts';
import { btn, hint, num, sect, more } from './planner-panel.ts';
import { picture } from './panel-pictures.ts';
import { hillFields, type HeatMap, type HillTool } from './planner-hills.ts';
import { roadTopAt, type Row } from './planner-model.ts';
import { baseParts, slopeUnder, type LayoutBuilding } from './planner-buildings.ts';
import { FLOOR_MATERIALS } from './building-colours.ts';
import { GROUND_DEFAULTS, GROUND_EDGES, GROUND_LIMITS, GROUND_TEXTURES, SLOPE_TEXTURES, checkGround, isPaving, type GroundBulk, type Ground, type GroundSite, type Ring } from './geometry/ground.ts';
import { CONCRETED, LINED, TOPPED, TRELLISED } from './geometry/garden-fence.ts';
import { FENCE_LISTS, fenceColour, fenceLeaves, type FenceKind, type FencePlan } from './geometry/ground-fence.ts';
import { EDGE_LISTS, FACE_COLOURS } from './geometry/ground-edge.ts';
import type { Lie } from './geometry/ground-hills.ts';
import type { PropMiss } from './geometry/ground-stands.ts';
import { TABLE_LISTS } from './geometry/ground-table.ts';
import { GROUND_LOOKS, lookOf } from './ground-looks.ts';
import { peggedOf, pegLengthOf, propFields, type PropTool } from './planner-props.ts';
import type { PartPaint } from './building-colours.ts';
import type { Vec2 } from './types.ts';

// What a new ground starts with: the user's own settings, once they kept them.
const OWN = 'foundry.ground';
const PLACED = ['id', 'name', 'kind', 'at', 'points', 'cutX', 'cutY', 'tableX', 'tableY', 'hills'];
type Start = Partial<Record<string, unknown>>;
const store = () => (typeof localStorage === 'undefined' ? null : localStorage);
export function startSettings(): Start {
  try {
    const kept = JSON.parse(store()?.getItem(OWN) ?? '{}') as Start;
    // Checked as a ground is: one bad value and the usual ones are back.
    if (kept.tableShape === 'own') delete kept.tableShape; // its corners belong to the one layout
    const { id: _id, name: _name, ...rest } = checkGround({ ...GROUND_DEFAULTS, ...kept, kind: 'inside', points: [], id: 'g-0', name: 'x' });
    return rest;
  } catch {
    return { ...GROUND_DEFAULTS };
  }
}
/** Keeps the settings of a ground for the next ones. */
export function keepSettings(g: Ground) {
  store()?.setItem(OWN, JSON.stringify(Object.fromEntries(Object.entries(g).filter(([key]) => !PLACED.includes(key)))));
}

/** A ground as the engine laid it out, or why it could not. */
export interface GroundPlan {
  id: string;
  error?: string;
  top: number;
  /** How far down its hills can go, mm. */
  lowest: number;
  /** What it keeps to and how its outer edge slopes; the lower part of a step; the channel for wires. */
  lie: Lie;
  ledge: Ring[];
  wires: Ring[];
  outline: Ring[];
  area: number;
  plugs: Vec2[];
  fence: FencePlan & { kinds: FenceKind[] };
  /** The props that stand in it and how high, and those over it that cannot. */
  stands: { id: string; z: number }[];
  missed: PropMiss[];
  /** The table it fills: corners to begin a shape of your own with, and whether track lies beyond it. */
  table: { points: Vec2[]; curved: boolean; off: boolean } | null;
  bulk: GroundBulk;
  pieces: { n: number; outline: Ring[]; at: Vec2 }[];
  taken: Ring[][];
}
export interface GroundLoop {
  ring: Ring;
  area: number;
  at: Vec2;
}

/** What lies round the ground of a layout: the track, how high it is, and the buildings. */
export function groundSite(rows: readonly Row[], buildings: readonly LayoutBuilding[] = [], supports: readonly { footprint: Ring[] }[] = []): GroundSite {
  const track: Ring[] = [],
    tops: number[] = [],
    highs: number[][] = [],
    lows: number[] = [],
    exact = (n: number) => Math.round(n * 1000) / 1000,
    // Props on pegs stand in the ground: it makes the holes for them.
    props = new Map(buildings.flatMap((b) => { const p = peggedOf(b); return p ? [[b, p] as const] : []; })),
    slopes = new Map(buildings.flatMap((b) => { const s = slopeUnder(b); return s ? [[b, s] as const] : []; }));
  for (const row of rows)
    for (const ring of row.polys) {
      track.push(ring as Ring);
      const high = ring.map((p) => exact(roadTopAt(row, p))),
        top = Math.min(...high);
      highs.push(high);
      tops.push(top);
      lows.push(exact(top - row.def.track.params.height));
    }
  return { track, tops, highs, lows, supports: supports.flatMap((s) => s.footprint), buildings: buildings.flatMap((b) => (slopes.has(b) || props.has(b) ? [] : (baseParts(b) as Ring[]))), ...(props.size && { props: [...props.values()] }), ...(slopes.size && { slopes: [...slopes.values()] }) };
}

const inside = ([x, y]: readonly number[], ring: readonly (readonly number[])[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
/** How high a building stands: on the ground that runs on under it, or on the table. */
export function liftOf(entry: LayoutBuilding, grounds: readonly Ground[], plans: ReadonlyMap<string, GroundPlan>) {
  // On its pegs in a ground: they are part of it, below its foot.
  const pegged = peggedOf(entry);
  if (pegged) {
    for (const plan of plans.values()) {
      if (plan.error) continue;
      const stand = plan.stands.find((s) => s.id === entry.id);
      if (stand) return stand.z - pegLengthOf(entry);
      if (plan.missed.some((m) => m.id === entry.id)) return plan.top;
    }
    return 0;
  }
  return Math.max(
    0,
    ...grounds.map((g) => {
      const plan = plans.get(g.id);
      // One on a slope always stands on the ground: that rises under it.
      if ((g.aroundBuildings && !slopeUnder(entry)) || !plan || plan.error) return 0;
      const on = (baseParts(entry) as Ring[]).some((ring) => ring.some((p) => plan.outline.reduce((hit, r) => hit !== inside(p, r), false)));
      return on ? plan.top : 0;
    }),
  );
}
/** The ground that already fills a loop. */
export const filling = (loop: GroundLoop, grounds: readonly Ground[]) => grounds.find((g) => g.kind === 'inside' && inside(g.at, loop.ring));

/** A new ground with the usual settings, its name not used yet. */
export function newGround(grounds: readonly Ground[], name: string, set: Partial<Ground>): Ground {
  let free = name;
  for (let k = 2; grounds.some((g) => g.name === free); k++) free = name + ' ' + k;
  return checkGround({ ...startSettings(), ...set, id: 'g-' + crypto.randomUUID(), name: free });
}

const round = (n: number, d = 1) => Number(n.toFixed(d));
/** How far apart its plug holes came out, straight from one to the next: they are spread evenly along an edge, so not quite as set. */
export function plugGaps(plugs: readonly Vec2[], every: number): string {
  const gaps = plugs.slice(1).map((p, i) => Math.hypot(p[0] - plugs[i][0], p[1] - plugs[i][1])).filter((d) => Math.abs(d - every) < every * 0.4),
    [lo, hi] = [round(Math.min(...gaps)), round(Math.max(...gaps))];
  return !gaps.length ? '' : lo === hi ? lo + ' mm' : lo + ' to ' + hi + ' mm';
}
export const areaText = (mm2: number) => (mm2 >= 1e5 ? round(mm2 / 1e6, 2) + ' m²' : round(mm2 / 100, 0) + ' cm²');
const textureName = (id: string) => GROUND_TEXTURES.find(([t]) => t === id)?.[1] ?? id;
const ringD = (rings: readonly (readonly (readonly number[])[])[]) => rings.map((r) => 'M' + r.map(([x, y]) => round(x, 2) + ',' + round(-y, 2)).join(' ') + 'Z').join(' ');
const boxOf = (rings: readonly (readonly (readonly number[])[])[]) => {
  const all = rings.flat();
  return all.reduce<[number, number, number, number]>(([l, b, r, t], [x, y]) => [Math.min(l, x), Math.min(b, y), Math.max(r, x), Math.max(t, y)], [Infinity, Infinity, -Infinity, -Infinity]);
};
const thumb = (rings: readonly Ring[]) => {
  const [l, b, r, t] = boxOf(rings),
    pad = Math.max(r - l, t - b) * 0.05;
  return '<svg class="pl-home-thumb" aria-hidden="true" viewBox="' + [l - pad, -t - pad, r - l + 2 * pad, t - b + 2 * pad].map((n) => round(n)).join(' ') + '"><path class="pm-ground-shape" d="' + ringD(rings) + '"/></svg>';
};

/** The left list: what ground can be added, and what the layout has. */
export function groundList(loops: readonly GroundLoop[], grounds: readonly Ground[], plans: ReadonlyMap<string, GroundPlan>, chosen: string | undefined, { track, drawing }: { track: boolean; drawing: boolean }) {
  const row = (attr: string, picture: string, name: string, about: string, end = icon('plus'), cls = '') =>
    '<button type="button" class="pack-piece ' + cls + '" ' + attr + '>' + picture + '<span><b>' + esc(name) + '</b><small>' + about + '</small></span>' + end + '</button>';
  const open = loops.flatMap((loop, i) =>
    filling(loop, grounds) ? [] : [row('data-ground-add="' + i + '"', thumb([loop.ring]), loops.length > 1 ? 'Fill loop ' + (i + 1) : 'Fill the infield', areaText(loop.area))],
  );
  const strip = track && !grounds.some((g) => g.kind === 'outside') ? [row('data-ground-add="outside"', icon('fit'), 'Around the outside', 'A strip along the track')] : [];
  return (
    '<div class="pack-group"><h3><span>Add ground</span></h3>' +
    open.join('') +
    strip.join('') +
    row('data-ground-add="area" aria-pressed="' + drawing + '"', icon('sketch'), 'Draw an area', drawing ? 'Click its corners on the plan' : 'Its corners where you click', icon('plus'), drawing ? 'active' : '') +
    (track && !loops.length ? '<p class="pl-note">Close the track to fill its infield.</p>' : '') +
    '</div>' +
    (grounds.length
      ? '<div class="pack-group"><h3><span>In this layout</span><span>' + grounds.length + '</span></h3>' +
        grounds
          .map((g) => {
            const plan = plans.get(g.id);
            const about = !plan ? '' : plan.error ? 'Cannot be made here' : esc(textureName(g.texture)) + ' · ' + plan.pieces.length + (plan.pieces.length === 1 ? ' piece' : ' pieces');
            return row('data-ground="' + esc(g.id) + '"', plan && !plan.error ? thumb(plan.outline) : icon('warning'), g.name, about, '', g.id === chosen ? 'active' : '');
          })
          .join('') +
        '</div>'
      : '')
  );
}

const PREFIX = 'g-';
type NumberKey = keyof typeof GROUND_LIMITS;
const field = (g: Ground, key: NumberKey, label: string = GROUND_LIMITS[key][2]) => {
  const [min, max, , unit] = GROUND_LIMITS[key];
  return num(PREFIX + key, label, round(g[key], 2), unit, { min, max });
};
const toggle = (g: Ground, key: 'toTable' | 'aroundBuildings' | 'levelWithRoad' | 'hollow' | 'joints' | 'numbers' | 'fenceFlip' | 'fenceTrellis' | 'fenceConcrete' | 'fenceFollows' | 'curved' | 'underBridges' | 'plugThrough' | 'wires' | 'faceTrack', label: string) =>
  '<label class="check"><input type="checkbox" data-pl-field="' + PREFIX + key + '"' + (g[key] ? ' checked' : '') + '><span>' + label + '</span></label>';
const list = (key: string, label: string, options: readonly (readonly [string, string])[], value: string, extra = '') =>
  '<label class="field"><span>' + label + '</span><select data-pl-field="' + PREFIX + key + '" name="' + PREFIX + key + '"' + extra + '>' + options.map(([id, text]) => '<option value="' + id + '"' + (id === value ? ' selected' : '') + '>' + esc(text) + '</option>').join('') + '</select></label>';

const table = (g: Ground, key: keyof typeof TABLE_LISTS, label: string) => list(key, label, TABLE_LISTS[key], g[key]);
const pick = (g: Ground, key: 'fence' | 'fenceOn' | 'fenceTop' | 'fenceLine' | 'fenceCap' | 'fenceColour' | 'fenceGateKind' | 'fenceGateState', label: string) => list(key, label, FENCE_LISTS[key], g[key]);
const choose = (g: Ground, key: 'outer' | 'rim' | 'face', label: string) => list(key, label, EDGE_LISTS[key], g[key]);
const listed = (key: string, id: string) => EDGE_LISTS[key].find(([v]) => v === id)![1];
/** The shape of the edges away from the track, and what they are built of. */
function edgeFields(g: Ground) {
  return (
    choose(g, 'outer', 'Outer edge') +
    (g.outer !== 'straight' ? field(g, 'outerWide') + field(g, 'outerFoot') : '') +
    (g.outer === 'slope' ? hint('Where the track or a fence is near, the slope is as wide as there is room for.') : '') +
    choose(g, 'rim', 'Top of the edge') +
    (g.rim !== 'square' ? field(g, 'rimSize') + hint('On the edges away from the track, not where two pieces meet.') : '') +
    choose(g, 'face', 'Its sides') +
    (g.face !== 'plain'
      ? field(g, 'faceScale') + field(g, 'faceDepth') + toggle(g, 'faceTrack', 'Also beside the track') + hint(g.hollow && g.wall < 1.5 ? 'The sides are only ' + round(g.wall) + ' mm thick: make them 1.5 mm or more under Print to have room for the joints.' : 'A wall shows best on ground that stands high: raise an area for a terrace.')
      : '')
  );
}
/** What a fence takes: its sections and its gates. */
const fenceCount = (kinds: readonly FenceKind[]) => {
  const n = (gate: boolean) => kinds.filter((k) => k.gate === gate).reduce((s, k) => s + k.count, 0), some = (c: number, word: string) => (c ? [c + ' ' + word + (c === 1 ? '' : 's')] : []);
  return [...some(n(false), 'section'), ...some(n(true), 'gate')].join(' and ');
};
function fenceTab(g: Ground, made: GroundPlan | undefined) {
  const has = g.fence !== 'none', plan = made?.fence, topped = TOPPED.includes(g.fence), lined = LINED.includes(g.fence), trellised = TRELLISED.includes(g.fence), concreted = CONCRETED.includes(g.fence);
  return (
    sect(
      'Fence',
      pick(g, 'fence', 'Fence') +
        (has && plan ? '<p class="pl-note' + (plan.places.length && plan.pegs.length ? '' : ' warn') + '">' + (!plan.places.length ? 'There is no room for a fence along this edge.' : fenceCount(plan.kinds) + (plan.pegs.length ? ', with a hole for every peg.' : '. The ground is too thin for pegs: glue the fence on.')) + '</p>' : '') +
        (has ? pick(g, 'fenceOn', 'Where') + field(g, 'fenceHeight') + pick(g, 'fenceColour', 'Colour in the view') : hint('A fence along the edge. It plugs into holes that are made for it.')),
      { cls: 'pl-ground-fence', note: has ? esc(FENCE_LISTS.fence.find(([id]) => id === g.fence)![1]) : 'None' },
    ) +
    (!has
      ? ''
      : sect('Gates', field(g, 'fenceGates') + (g.fenceGates ? pick(g, 'fenceGateKind', 'Kind of gate') + pick(g, 'fenceGateState', 'It stands') + field(g, 'fenceGateWidth') + field(g, 'fenceGateShift') : ''), { cls: 'pl-ground-gates', note: g.fenceGates ? String(g.fenceGates) : 'None' }) +
        sect(
          topped || lined ? 'Tops and post caps' : 'Post caps',
          (topped ? pick(g, 'fenceTop', 'Tops') : '') + (lined ? pick(g, 'fenceLine', 'Top line') : '') + pick(g, 'fenceCap', 'Post caps') + (trellised ? toggle(g, 'fenceTrellis', 'A trellis on top') : '') + (concreted ? toggle(g, 'fenceConcrete', 'Concrete posts and foot board') : ''),
          { cls: 'pl-ground-tops' },
        ) +
        sect(
          'Fine-tuning',
          field(g, 'fenceInset') +
            toggle(g, 'fenceFlip', 'Its front to the other side') +
            toggle(g, 'fenceFollows', 'Goes up and down with the hills') +
            (g.climb > 0 && !g.fenceFollows ? hint('It climbs with the road; painted hills stay level under it.') : '') +
            field(g, 'fenceSection') + field(g, 'fencePost') + field(g, 'fenceEvery') + field(g, 'fenceBoard') + field(g, 'fenceGap') +
            hint('0 is as usual for this fence.') +
            field(g, 'fencePeg') + field(g, 'fencePegLong') + field(g, 'fenceLoose') +
            hint('Pegs too tight? Give them more looseness: the holes grow, the fence stays the same.'),
          { cls: 'pl-ground-fine', open: false },
        ))
  );
}

/** The table: its shape and size, and where it lies. */
function tableFields(g: Ground, made: GroundPlan | undefined) {
  const shape = g.tableShape, cut = shape === 'l' || shape === 'u' || shape === 't';
  return (
    table(g, 'tableShape', 'Shape of the table') +
    (shape === 'own'
      ? toggle(g, 'curved', 'Flowing outline') + (g.curved ? '' : field(g, 'corner')) + hint(CORNERS)
      : field(g, 'tableWidth') + field(g, 'tableDepth') +
        (cut ? (shape === 'l' ? table(g, 'tableCorner', 'Corner left out') : table(g, 'tableSide', shape === 'u' ? 'Opening at' : 'Narrow end at')) + field(g, 'tableCutWide', shape === 'u' ? 'Width of the opening' : shape === 't' ? 'Left out on each side' : undefined) + field(g, 'tableCutDeep', shape === 'u' ? 'Depth of the opening' : undefined) : '') +
        (shape === 'oval' ? '' : field(g, 'tableRound')) + field(g, 'tableX') + field(g, 'tableY') +
        hint('The track lies in the middle of the table until you move it. The front is at the bottom of the plan.')) +
    (made?.table?.off ? '<p class="pl-note warn">Part of the track lies beyond this table.</p>' : '')
  );
}
const CORNERS = 'Drag its corners on the plan. Drag a small dot between two corners to add one; double-click a corner to take it away.';
/** The filament a ground takes, in words: its walls and layers solid, the rest at the infill that is set. */
export function filamentText(bulk: GroundBulk, { density, infill }: { density: number; infill: number }) {
  const grams = ((bulk.dense + (bulk.volume - bulk.dense) * (infill / 100)) / 1000) * density;
  return grams >= 995 ? round(grams / 1000, 1) + ' kg' : (grams >= 100 ? Math.round(grams / 10) * 10 : Math.max(1, Math.round(grams))) + ' g';
}
/** The infill to count with: what is set, or a usual one while that is still at 100 %, the upper bound it begins at. */
export const usualInfill = (infill: number) => (infill < 100 ? infill : 15);
/** The colours of a texture as a small picture of a look. */
const swatch = (texture: string) => {
  const m = FLOOR_MATERIALS[texture] ?? PLAIN, css = (n: number) => '#' + n.toString(16).padStart(6, '0');
  return '<i class="pl-look-swatch" style="background:' + css(m.face) + ';box-shadow:inset 0 0 0 4px ' + css(m.joint ?? m.face) + '"></i>';
};
export interface PanelTools {
  hill: HillTool;
  prop: PropTool;
  filament: { density: number; infill: number };
  /** The name of a building of the layout. */
  nameOf: (id: string) => string;
}
/** Under every group: away with it. */
export const removeRow = '<div class="pl-remove">' + btn('remove', 'Remove from the layout', 'close', 'secondary') + '</div>';
export const GROUND_TABS = [
  ['look', 'Look', 'markings'],
  ['shape', 'Shape', 'layers'],
  ['fence', 'Fence', 'trackside'],
  ['props', 'Props', 'join'],
  ['print', 'Print', 'export'],
] as const;
export type GroundTab = (typeof GROUND_TABS)[number][0];
/** The buttons over a panel that has its settings in groups; `marks`: the groups something is wrong in. */
export const panelTabs = (key: string, label: string, tabs: readonly (readonly [string, string, string])[], shown: string, marks: Readonly<Record<string, boolean>> = {}) =>
  '<div class="pl-groups" role="group" aria-label="' + label + '">' + tabs.map(([id, name, symbol]) => '<button type="button" data-pl="' + key + '-' + id + '" aria-pressed="' + (id === shown) + '">' + icon(symbol) + '<span>' + name + '</span>' + (marks[id] ? '<i class="pl-mark" title="Look here"></i>' : '') + '</button>').join('') + '</div>';

/** The right panel for one ground: its name, the groups of its settings, and the group that is shown. */
export function groundPanel(g: Ground, plan: GroundPlan | undefined, tools: PanelTools, map: HeatMap | null, tab: GroundTab = 'look') {
  const { density, infill: set } = tools.filament, filament = { density, infill: usualInfill(set) };
  const made = plan && !plan.error ? plan : undefined, weight = made ? filamentText(made.bulk, filament) : '',
    kind = g.kind === 'inside' ? 'Inside the track' : g.kind === 'outside' ? 'Around the outside' : 'An area you drew';
  const body = { look: () => lookTab(g), shape: () => shapeTab(g, made, map, tools.hill), fence: () => fenceTab(g, made), props: () => propsTab(g, made, tools), print: () => printTab(g, made, weight, filament) }[tab]();
  return (
    '<div class="pl-scope"><div class="pl-who"><h2>' + esc(g.name) + '</h2>' + btn('done', 'Done', '', 'secondary') + '</div><p class="scope-state">Ground · ' + kind + (made ? ' · ' + areaText(made.area) + ' · about ' + weight : '') + '</p>' +
    panelTabs('ground-tab', 'Settings of the ground', GROUND_TABS, tab, { shape: !!made?.table?.off, fence: g.fence !== 'none' && !!made && !made.fence.places.length, props: !!made?.missed.length }) + '</div>' +
    '<div class="property-scroll">' +
    (plan?.error ? '<p class="pl-note warn" role="alert">' + esc(plan.error) + '</p>' : '') +
    body +
    removeRow +
    '</div>'
  );
}
function lookTab(g: Ground) {
  const look = lookOf(g), textured = g.texture !== 'plain';
  return (
    sect(
      'Ready-made looks',
      '<div class="pl-looks pl-pictures" role="group" aria-label="Ready-made looks">' + GROUND_LOOKS.map((l) => '<button type="button" class="secondary" data-pl="look-' + l.id + '" aria-pressed="' + (l.id === look) + '" title="' + esc(l.about) + '">' + (picture('look-' + l.id) || swatch(l.set.texture!)) + '<b>' + esc(l.name) + '</b></button>').join('') + '</div>' +
        hint('Sets the surface, the edges, the kerb and the fence. Its place, height, holes and pieces stay as they are, and so do hills you painted.'),
      { cls: 'pl-ground-looks', note: esc(GROUND_LOOKS.find((l) => l.id === look)?.name ?? 'Your own') },
    ) +
    sect(
      'Surface',
      list('texture', 'Texture', GROUND_TEXTURES as readonly (readonly [string, string])[], g.texture, ' data-texture="floor"') +
        (textured ? field(g, 'textureScale') + field(g, 'wear') : '') +
        (isPaving(g.texture) && (g.hills || g.climb > 0 || g.outer === 'slope')
          ? field(g, 'pavedTo') + (g.pavedTo < 90 ? list('slopeTexture', 'Steeper than that', SLOPE_TEXTURES as readonly (readonly [string, string])[], g.slopeTexture) : '') + hint('90° paves every slope.')
          : '') +
        (textured ? more('Fine-tuning', field(g, 'textureJoint') + field(g, 'textureDepth') + field(g, 'textureAngle')) : ''),
      { cls: 'pl-ground-surface', note: esc(textureName(g.texture)) },
    ) +
    sect('Kerb', field(g, 'kerb') + (g.kerb > 0 ? field(g, 'kerbHeight') + hint('A smooth band along every edge. 0 mm high lies level with the ground.') : hint('A smooth band along every edge. 0 is none.')), {
      cls: 'pl-ground-kerb',
      note: g.kerb > 0 ? round(g.kerb) + ' mm' : 'None',
    })
  );
}
function shapeTab(g: Ground, made: GroundPlan | undefined, map: HeatMap | null, tool: HillTool) {
  const outline = g.kind === 'outside' ? toggle(g, 'toTable', 'Out to the edge of the table') + (g.toTable ? tableFields(g, made) : field(g, 'width')) : g.kind === 'area' ? toggle(g, 'curved', 'Flowing outline') + (g.curved ? '' : field(g, 'corner')) + hint(CORNERS) : '';
  return (
    (outline ? sect(g.kind === 'outside' ? 'How far it goes' : 'Outline', outline, { cls: 'pl-ground-outline' }) : '') +
    sect(
      'Height',
      toggle(g, 'levelWithRoad', 'Level with the road') +
        (g.levelWithRoad ? (made ? '<p class="pl-note">Its top is ' + round(made.top, 2) + ' mm above the table' + (made.top < GROUND_LIMITS.height[0] ? ': too thin' : '') + '.</p>' : '') + field(g, 'raise') : field(g, 'height')) +
        field(g, 'climb') +
        hint('0 keeps the ground level beside a road that climbs.'),
      { cls: 'pl-ground-height', note: made ? round(made.top, 1) + ' mm' : '' },
    ) +
    sect('Edges', edgeFields(g), {
      cls: 'pl-ground-edges',
      note: esc(g.face !== 'plain' ? listed('face', g.face) : g.outer !== 'straight' ? listed('outer', g.outer) : listed('rim', g.rim)),
    }) +
    sect('Hills and rock', hillFields(g, tool, made, map, (key) => field(g, key)), { cls: 'pl-ground-hills', note: map ? round(map.lowest, 0) + ' to ' + round(map.highest, 0) + ' mm' : 'Flat' }) +
    sect(
      'Buildings and bridges',
      toggle(g, 'aroundBuildings', 'Leave room for buildings') +
        (g.aroundBuildings ? field(g, 'buildingGap') : hint('The ground runs on under the buildings: stand them on top of it.')) +
        (g.kind === 'inside' ? '' : toggle(g, 'underBridges', 'Runs on under bridges') + (g.underBridges ? field(g, 'bridgeRoom') + hint('Under a road at least this far above it. It leaves room for the supports.') : '')),
      { cls: 'pl-ground-around' },
    )
  );
}
function propsTab(g: Ground, made: GroundPlan | undefined, { prop, nameOf }: PanelTools) {
  return (
    sect(
      'Plug holes',
      list('plugs', 'Where', GROUND_EDGES, g.plugs) +
        (g.plugs === 'none'
          ? hint('A row of holes along the edge, for posts, lamps and trees on a pin. A fence brings its own holes.')
          : field(g, 'plugSize') + toggle(g, 'plugThrough', 'Right through, for lamps') + (g.plugThrough || g.wires ? '' : field(g, 'plugDepth')) + field(g, 'plugEvery') + field(g, 'plugInset') + hint('Holes come out a little tight: make them 0.2 to 0.3 mm wider than the pin.') + (made && plugGaps(made.plugs, g.plugEvery) ? hint('From hole to hole it is ' + plugGaps(made.plugs, g.plugEvery) + '. Props on two pegs need that same distance.') : '') +
            toggle(g, 'wires', 'A channel for wires underneath') +
            (g.wires ? field(g, 'wireWide') + field(g, 'wireDeep') + hint(g.kind === 'inside' ? 'It runs from hole to hole. Drill one hole in the table to bring the wires out.' : 'It runs from hole to hole, and out at the outer edge where the ground has one.') : '')),
      { cls: 'pl-ground-plugs', note: g.plugs === 'none' ? 'None' : made ? String(made.plugs.length) : '' },
    ) +
    sect('Props', propFields(prop, made, nameOf), { cls: 'pl-ground-props', note: made?.stands.length ? String(made.stands.length) : 'None', warn: !!made?.missed.length })
  );
}
function printTab(g: Ground, made: GroundPlan | undefined, weight: string, filament: { density: number; infill: number }) {
  const sizes = made?.pieces.length ?? 0;
  return (
    sect(
      'Gap to the track',
      field(g, 'gap') +
        hint('Room between the ground and the track, all the way along. More if your printer prints wide.') +
        (made ? btn('ground-test', 'Save a test piece', 'export', 'secondary wide') + hint('A small flat piece along the sharpest bend, to try this gap before you print the rest.') : ''),
      { cls: 'pl-ground-gap', note: round(g.gap, 2) + ' mm' },
    ) +
    sect(
      'Pieces',
      '<p class="pl-note">' + (made ? (sizes === 1 ? 'It fits your plate in one piece.' : 'Cut into ' + sizes + ' pieces that fit your plate.') : 'No pieces yet.') + '</p>' +
        (made ? '<p class="pl-note" data-pl-filament>About ' + weight + ' of filament at ' + round(filament.infill) + ' % infill, or ' + filamentText(made.bulk, { density: filament.density, infill: 100 }) + ' printed solid' + (made.fence.places.length ? ', without the fence' : '') + '.</p>' : '') +
        field(g, 'maxPiece') +
        hint('0 makes the pieces as large as your plate takes.') +
        toggle(g, 'joints', 'Tabs between the pieces') +
        toggle(g, 'numbers', 'Numbers underneath') +
        more('Where it is cut', field(g, 'cutX') + field(g, 'cutY') + field(g, 'jointPlay')),
      { cls: 'pl-ground-pieces', note: made ? String(sizes) : '' },
    ) +
    sect(
      'Inside',
      toggle(g, 'hollow', 'Hollow, with ribs') +
        (g.hollow ? more('Fine-tuning', field(g, 'skin') + field(g, 'wall') + field(g, 'ribs') + field(g, 'ribEvery') + hint('It prints top up, without supports: the top bridges from rib to rib.')) : hint('Solid takes much more filament.')),
      { cls: 'pl-ground-inside', note: g.hollow ? 'Hollow' : 'Solid' },
    ) +
    sect(
      'This ground',
      '<label class="field"><span>Name</span><span class="input-wrap"><input type="text" maxlength="60" data-pl-field="' + PREFIX + 'name" value="' + esc(g.name) + '"></span></label>' +
        '<div class="pl-acts">' + btn('ground-keep', 'Start new ground like this', 'check', 'secondary') + btn('ground-usual', 'Back to the usual settings', 'reset', 'secondary') + '</div>',
    )
  );
}
/** The ground with one field of the panel changed. Throws what is wrong with it. */
export function withField(g: Ground, field: string, value: string | boolean, plan?: Pick<GroundPlan, 'table'>): Ground {
  const key = field.slice(PREFIX.length);
  // A table of your own shape begins as the one it is.
  if (key === 'tableShape' && value === 'own' && g.tableShape !== 'own') {
    if (!plan?.table) throw Error('First give the table a shape that can be made.');
    return checkGround({ ...g, tableShape: 'own', points: plan.table.points, curved: plan.table.curved, corner: Math.min(g.tableRound, GROUND_LIMITS.corner[1]) });
  }
  if (typeof value === 'string' && Object.hasOwn(GROUND_LIMITS, key)) {
    if (!value.trim()) throw Error('Enter a number for ' + GROUND_LIMITS[key as NumberKey][2].toLowerCase() + '.');
    return checkGround({ ...g, [key]: Number(value) });
  }
  if (key === 'name' && !String(value).trim()) throw Error('Give the ground a name.');
  return checkGround({ ...g, [key]: key === 'name' ? String(value).trim() : value });
}
export const isGroundField = (field: string | undefined) => !!field?.startsWith(PREFIX);
/** The usual settings again, Foundry's own, in the same place. */
export const usualGround = (g: Ground): Ground => checkGround({ ...GROUND_DEFAULTS, id: g.id, name: g.name, kind: g.kind, at: g.at, points: g.points, hills: g.hills });

const ROCK = 0x85807a;
const PLAIN = { face: 0xaeaaa1, joint: 0x77756f };
/** The ground's colours in the 3D view: those of its texture, or concrete. */
export function groundTint(g: Ground, laid?: { kind?: string; floors?: string[] } | null): PartPaint {
  // On a hill a piece can have two textures: the one there is most of comes first.
  const of = (kind: string | undefined) => FLOOR_MATERIALS[kind ?? ''] ?? PLAIN, m = of(laid?.kind && laid.kind !== 'plain' ? laid.kind : g.texture);
  return { face: m.face, joint: m.joint, door: ROCK, trim: FACE_COLOURS[g.face] ?? m.face, ...(laid?.floors && { floors: laid.floors.map((k) => ({ face: of(k).face, joint: of(k).joint })) }) } as PartPaint;
}

export const fenceTint = (g: Ground): PartPaint => ({ face: fenceColour(g), joint: fenceColour(g), trim: 0xb3b0a8 }) as PartPaint;
/** The files a fence prints from: the name of each, and how many of it. */
export function fenceFiles(g: Ground, kind: FenceKind) {
  const name = (kind.gate ? 'gate-' : 'section-') + kind.len + 'mm' + (kind.end ? '-end' : '') + (kind.rise ? (kind.rise > 0 ? '-up-' : '-down-') + round(Math.abs(kind.rise) * 100) : '');
  return Array.from({ length: 1 + fenceLeaves(g, kind) }, (_, leaf) => name + (leaf ? '-leaf-' + leaf : '') + '-x' + kind.count + '.stl');
}

/** The sections of a fence as lines on the plan. */
export const fenceLines = (fence: Pick<FencePlan, 'places'> | undefined) =>
  (fence?.places ?? []).map((p) => {
    const t = (p.turn * Math.PI) / 180;
    return { gate: p.gate, d: 'M' + round(p.at[0], 2) + ',' + round(-p.at[1], 2) + 'L' + round(p.at[0] + p.len * Math.cos(t), 2) + ',' + round(-p.at[1] - p.len * Math.sin(t), 2) };
  });
/** The map of the pieces with their numbers, true to size, to put them together by. */
export function groundMap(name: string, plan: GroundPlan) {
  const [l, b, r, t] = boxOf(plan.pieces.flatMap((p) => p.outline)),
    m = 10,
    w = r - l + 2 * m,
    h = t - b + 2 * m + 12;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + round(w) + 'mm" height="' + round(h) + 'mm" viewBox="' + [l - m, -t - m - 12, w, h].map((n) => round(n)).join(' ') + '">' +
    '<text x="' + round(l) + '" y="' + round(-t - m) + '" font-family="sans-serif" font-size="8">' + esc(name) + ', seen from above</text>' +
    plan.pieces.map((p) => '<path d="' + ringD(p.outline) + '" fill="#eeeae0" fill-rule="evenodd" stroke="#333" stroke-width="0.6"/>').join('') +
    plan.pieces.map((p) => '<text x="' + round(p.at[0]) + '" y="' + round(-p.at[1] + 4) + '" text-anchor="middle" font-family="sans-serif" font-size="12">' + p.n + '</text>').join('') +
    fenceLines(plan.fence).map((l) => '<path d="' + l.d + '" stroke="' + (l.gate ? '#c0392b' : '#2d6a3e') + '" stroke-width="1.6"/>').join('') +
    '</svg>'
  );
}
export function groundNotes(g: Ground, plan: GroundPlan, props: readonly { name: string; count: number }[] = []) {
  const lines = [
    g.name,
    '',
    plan.pieces.length + (plan.pieces.length === 1 ? ' piece' : ' pieces') + ', ' + round(plan.top, 2) + ' mm high, ' + areaText(plan.area) + '. Texture: ' + textureName(g.texture) + '.',
    '',
    'Printing',
    '- Print every piece as it lies in its file, the texture up. No supports.',
    ...(g.hollow && plan.top - Math.min(g.skin, plan.top) >= 1 ? ['- The pieces are hollow underneath: the top bridges from rib to rib, ' + g.ribEvery + ' mm apart.'] : []),
    ...(g.hills ? ['- The hills are solid underneath: 10 to 15 % infill is enough. A flat top of a hill needs four top layers or more.', ...(g.hollow ? ['- Where the ground is flat it stays hollow.'] : [])] : []),
    ...(g.face !== 'plain' ? ['- The sides are a wall: ' + listed('face', g.face).toLowerCase() + '. Paint it before you put the pieces together.'] : []),
    '- Try one piece beside the track first. If it is tight, give the ground a wider gap to the track.',
    '',
    'Putting it together',
    '- map.svg shows where each piece goes, seen from above.' + (g.numbers ? ' Its number is underneath.' : ''),
    ...(g.joints && plan.pieces.length > 1 ? ['- The tabs drop in from above. Glue is not needed; a drop keeps it for good.'] : []),
    ...(plan.plugs.length ? ['- Plug holes: ' + g.plugSize + ' mm wide, ' + (g.plugThrough || g.wires ? 'right through' : g.plugDepth + ' mm deep') + ', about ' + g.plugEvery + ' mm apart. A hole on a seam is left out.'] : []),
    ...(props.length ? ['- Props on pegs, in the folder buildings: ' + props.map((p) => p.count + ' × ' + p.name).join(', ') + '. Each has its own holes in the ground; Track Planner shows which goes where.'] : []),
    ...(plan.wires.length ? ['- Lay the wires in the channel underneath, ' + g.wireWide + ' mm wide, before you put the pieces down. A strip of tape holds them.'] : []),
    ...(plan.fence.places.length
      ? [
          '',
          'The fence',
          '- ' + fenceCount(plan.fence.kinds) + ', in the folder fence. The name of a file says how long it is and how many you need.',
          '- They print flat as they lie, the front down. No supports.',
          plan.fence.pegs.length ? '- Push the pegs into the holes in the ground. Too tight: more looseness, or a stroke of a file on the corners of the peg.' : '- The ground is too thin for pegs: glue the fence on.',
          '- map.svg shows where it goes: green for the fence, red for the gates.' + (plan.fence.kinds.some((k) => k.end) ? ' A section with "end" in its name closes a row.' : ''),
          ...(plan.fence.kinds.some((k) => k.rise) ? ['- "up-5" in a name: seen from its front it climbs 5 mm in every 100 mm to the right; "down-5" goes down. Its posts stay upright.'] : []),
          ...(g.fenceGates && g.fenceGateState !== 'shut' ? ['- Glue the leaves of a gate on as far open as you like.'] : []),
        ]
      : []),
  ];
  return lines.join('\r\n') + '\r\n';
}
