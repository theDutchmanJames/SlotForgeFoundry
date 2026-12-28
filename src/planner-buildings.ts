// Buildings in a layout: a building from the Library placed beside the track.
// A layout keeps each one whole (its settings, name and place), so a layout
// file is complete on its own. Its place is the middle of its base and the
// way it faces: its front, with the garage door, looks along -y turned by a.
// Dropped near the track it snaps with its front along the outside of the
// border, so the doorstep meets the road.
import { extraFeet } from './geometry/extras.ts';
import { isOpen, openStrips, passagesOf, type PassageSettings } from './geometry/passage.ts';
import { slopeLift, slopeOf, slopeSite } from './geometry/slope-plinth.ts';
import { outlineOf } from './geometry/opening-shapes.ts';
import polygonClipping, { type MultiPolygon } from 'polygon-clipping';
import { connectedHeaps, connectedOutline, sectionPositions, sectionRect, sectionWalls } from './geometry/connected-building.ts';
import { footprintHeaps, footprintOffset, footprintRings, footprintWalls } from './geometry/footprint-building.ts';
import { shellHeapRing, type ShellHeap } from './geometry/shell-breaks.ts';
import { withBuilding } from './geometry/thickness.ts';
import type { Thickness } from './geometry/thickness.ts';
import { ACCESS, KIT, STAND as LEGS, dividers, garageDoors, heapFeet, reliefOut, stairPlace, standFeet, standFootSize, standSpreads, stepOf, storeyStack, validateBuilding } from './geometry/building.ts';
import { isWay, wayExtent } from './geometry/way-up.ts';
import { propFootprint, stillMade } from './geometry/props.ts';
import { STAND, sizeLine, standDepth, standExtent } from './geometry/grandstand.ts';
import { bentOutline, isBent, standFacets } from './geometry/bent-stand.ts';
import { bendPlace, nearest, type BendCurve } from './geometry/facets.ts';
import { GANTRY, footOf, gantryFeet, gantrySize, legOf } from './geometry/gantry.ts';
import { marshalFootprint } from './geometry/marshal-post.ts';
import { flagFootprint } from './geometry/flag-post.ts';
import { billboardFootprint, billboardOutline } from './geometry/billboard.ts';
import { canopyFootprint } from './geometry/canopy.ts';
import { stageFootprint } from './geometry/stage.ts';
import { switchbackFootprint } from './geometry/switchback.ts';
import { benchFootprint, benchOutline } from './geometry/bench.ts';
import { RALLY_KINDS, type PlanCurve, type RallyKind } from './geometry/rally-kinds.ts';
import { propsFootprint } from './geometry/props-kit.ts';
import { FIT, fitFootprint } from './geometry/fit-test.ts';
import { tyreFeet, tyreFootprint, tyreHeadroom } from './geometry/tyre-bridge.ts';
import { containerCraneSpan } from './geometry/container-crane.ts';
import { picnicFootprint } from './geometry/picnic.ts';
import { platformFacets, platformFootprint, platformOutline } from './geometry/viewing-platform.ts';
import { WALKWAY, WALKWAY_LIMITS, walkwayFeet, walkwayFootprint } from './geometry/walkway.ts';
import { BAYS } from './geometry/pit-bays.ts';
import { PIT } from './geometry/pit-module.ts';
import { buildingPaint, checkColours, type Colours, type PaintedPart } from './building-colours.ts';
import type { Building, Rect, Storey } from './geometry/building.ts';
import { ledgeAt } from './geometry/backdrop.ts';
import { ledgesOf } from './geometry/party-walls.ts';
import type { Connected } from './geometry/connected-building.ts';
import type { Footprint } from './geometry/footprint-building.ts';
import type { Gantry } from './geometry/gantry.ts';
import type { PitModule } from './geometry/pit-module.ts';
import type { PitBays } from './geometry/pit-bays.ts';
import type { Walkway } from './geometry/walkway.ts';
import type { Platform } from './geometry/viewing-platform.ts';
import type { Picnic } from './geometry/picnic.ts';
import type { TyreBridge } from './geometry/tyre-bridge.ts';
import type { PropsKit } from './geometry/props-kit.ts';
import type { Bench } from './geometry/bench.ts';
import type { Switchback } from './geometry/switchback.ts';
import type { Canopy } from './geometry/canopy.ts';
import type { Stage } from './geometry/stage.ts';
import type { Billboard } from './geometry/billboard.ts';
import type { FlagPost } from './geometry/flag-post.ts';
import type { MarshalPost } from './geometry/marshal-post.ts';
import type { Grandstand } from './geometry/grandstand.ts';
import type { Ring, Vec2 } from './types.ts';

/** A building's settings of any kind, as validateBuilding() keeps them. */
export type AnyBuilding = ReturnType<typeof validateBuilding>;
/** Where a building stands on the plan: the middle it turns round, and its turn. */
export interface BuildingPose {
  x: number;
  y: number;
  a: number;
}
/** A building placed in a layout, as the layout keeps it. */
export interface LayoutBuilding {
  id: string;
  name: string;
  libraryId?: string;
  building: AnyBuilding;
  colours?: Colours;
  pose: BuildingPose;
  /** The pit bay a garage stands over, or the straight a gantry stands over. */
  bay?: string;
  over?: string;
}
/** A building's place: what toPlan() and the rest need of a LayoutBuilding. */
export type PlacedBuilding = Pick<LayoutBuilding, 'building' | 'pose'>;
/** A placed piece of the track, as the building code reads it: its outlines on the plan. */
export interface TrackRow {
  polys: Ring[];
}
/** A rectangle over the track where something hangs lower, and its underside there. */
interface SpanZone {
  rect: Rect;
  under: (x: number, y: number) => number;
}
/** Where a building over the track meets the table, and its underside. */
interface Span {
  feet: Rect[];
  under: (x: number, y: number) => number;
  zones: SpanZone[];
}
/** A storey a walkway can join, and how high its floor is. */
interface JoinLevel {
  label: string;
  z: number;
  storey: Storey;
}

export const MAX_BUILDINGS = 400; // a row of barriers round a large track is a hundred or more
export const SNAP = 40; // a building snaps to an edge this close to its front, in mm
export const GAP = 1; // and stands this far from it
const ENTRY_KEYS = ['id', 'name', 'libraryId', 'building', 'colours', 'pose', 'bay', 'over'];

/** The buildings of a layout as kept: each checked, or an error. */
// any: the buildings of a layout file, checked here.
export function validateBuildings(list: any) {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.length > MAX_BUILDINGS) throw Error('Invalid buildings in the layout file.');
  const ids = new Set();
  for (const e of list) {
    if (
      !e ||
      typeof e !== 'object' ||
      Object.keys(e).some((k) => !ENTRY_KEYS.includes(k)) ||
      !/^b-[\w-]{1,100}$/.test(e.id) ||
      ids.has(e.id) ||
      typeof e.name !== 'string' ||
      e.name.length > 120 ||
      (e.libraryId !== undefined && (typeof e.libraryId !== 'string' || e.libraryId.length > 100)) ||
      (e.bay !== undefined && !/^[\w-]{1,100}$/.test(e.bay)) ||
      (e.over !== undefined && !/^[\w-]{1,100}$/.test(e.over)) ||
      (e.colours !== undefined && (!e.colours || typeof e.colours !== 'object' || Array.isArray(e.colours))) ||
      ![e.pose?.x, e.pose?.y, e.pose?.a].every((v) => Number.isFinite(v) && Math.abs(v) < 1e8)
    )
      throw Error('Invalid building in the layout file.');
    try {
      const kept = validateBuilding(e.building);
      // Props there no longer are go from the layout too: the plan draws a building as it is kept here.
      const props = e.building.props ?? e.building.items;
      if (Array.isArray(props) && !props.every(stillMade)) e.building = kept;
    } catch (err) {
      throw Error('The building ' + e.name + ' in the layout file cannot be used: ' + (err as Error).message);
    }
    ids.add(e.id);
  }
}

/** A building ready to place, from one saved in the Library. */
// any: a building as saved in the Library, checked by validateBuilding() and checkColours().
export function layoutBuilding(saved: any, pose: BuildingPose, id: string): LayoutBuilding {
  return withBuilding(saved?.building, () => layoutBuildingAs(saved, pose, id));
}
function layoutBuildingAs(saved: any, pose: BuildingPose, id: string): LayoutBuilding {
  return { id, name: saved.name, ...(saved.id && { libraryId: saved.id }), building: validateBuilding(saved.building), ...(saved.colours && { colours: checkColours(saved.colours) }), pose };
}

const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const boxRect = (rs: readonly (readonly number[])[]): Rect => [Math.min(...rs.map((r) => r[0])), Math.min(...rs.map((r) => r[1])), Math.max(...rs.map((r) => r[2])), Math.max(...rs.map((r) => r[3]))];
// A rectangle against a wall of a storey W × D: from u0 to u1 along it (from
// its left end as you look at it), from n0 to n1 out from its face.
function wallRect(wall: string, W: number, D: number, u0: number, u1: number, n0: number, n1: number): Rect {
  const r = wall === 'front' ? [u0, -n0, u1, -n1] : wall === 'back' ? [W - u0, D + n0, W - u1, D + n1] : wall === 'left' ? [-n0, D - u0, -n1, D - u1] : [W + n0, u0, W + n1, u1];
  return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
}
// The way up the outside of a garage, as the kit builds it: the storey whose
// wall it stands against, how high it climbs and how far out it stands.
function accessPlace(b: Building) {
  const all = [b, ...b.upper],
    stack = storeyStack(b);
  const H = b.standType === 'none' ? 0 : b.standHeight,
    w = b.accessWall;
  if (b.accessTo === 'base') return { against: stack[0], rise: H + b.baseHeight, out: 0 };
  if (b.accessTo === 'roof') {
    const top = stack.at(-1)!;
    const over = { front: b.overhangFront, back: b.overhangBack, left: b.overhangLeft, right: b.overhangRight }[w];
    return { against: top, rise: H + top.eave + KIT.roof, out: over + (b.roofRailing ? KIT.railInset + KIT.railThick + b.play : 0) };
  }
  const k = Number(b.accessTo);
  const balcony = w === 'front' || all[k - 1].balconyAll ? all[k - 1].balcony ?? 0 : 0;
  return { against: stack[k - 2], rise: H + stack[k - 1].floor, out: balcony };
}
/**
 * What a garage stands on the table with beyond its base plate, each
 * [x0, y0, x1, y1] in its own coordinates, as the kit builds them: the steps
 * at its doors (on the base, so in the air on a stand), the ladder or the
 * staircase up the outside, the props on the table, and a stand's feet.
 */
export function garageExtras(b: Building) {
  return withBuilding(b, () => garageExtrasAs(b));
}
function garageExtrasAs(b: Building) {
  const steps: Rect[] = [],
    stand: Rect[] = [];
  const ground = storeyStack(b)[0];
  for (const o of ground.openings) {
    if (!o.step) continue;
    const [reach, wider] = stepOf(o);
    const [x0, y0, x1, y1] = wallRect(o.wall, ground.width, ground.depth, o.at - o.width / 2 - wider, o.at + o.width / 2 + wider, KIT.ledge, KIT.ledge + reach);
    steps.push([x0 + ground.ox, y0 + ground.oy, x1 + ground.ox, y1 + ground.oy]);
  }
  const way: Rect[] = [];
  if (b.access !== 'none') {
    const { against: s, rise, out } = accessPlace(b);
    const relief = reliefOut(b, s.relief);
    const off = Math.max(KIT.ledge, out, relief) + 0.2;
    let r: Rect;
    if (b.access === 'ladder') {
      // Leaning on the wall, its foot out on the table: its thickness there across the slope.
      const Q = ACCESS.ladder,
        a = (Q.angle * Math.PI) / 180;
      r = wallRect(b.accessWall, s.width, s.depth, b.accessAt - Q.width / 2, b.accessAt + Q.width / 2, off, off + rise / Math.tan(a) + Q.thick / Math.sin(a));
    } else if (isWay(b.access)) {
      const e = wayExtent(b.access, rise);
      r = wallRect(b.accessWall, s.width, s.depth, b.accessAt + e.from, b.accessAt + e.to, off, off + e.deep);
    } else {
      const S = ACCESS.stairs,
        run = (Math.max(2, Math.ceil(rise / S.rise)) - 1) * S.tread + S.landing;
      r = wallRect(b.accessWall, s.width, s.depth, b.accessAt, b.accessAt + run, off, off + S.width);
    }
    way.push([r[0] + s.ox, r[1] + s.oy, r[2] + s.ox, r[3] + s.oy]);
  }
  const props = (b.props ?? [])
    .filter((p) => p.storey < 0)
    .map((p) => {
      const [fw, fd] = propFootprint(p.type, p.rotation ?? 0);
      return [p.x, p.y, p.x + fw, p.y + fd] as Rect;
    });
  // A stand's foot plates, out past the hollow of the base.
  const pad = LEGS.foot[1];
  const lo = -KIT.ledge + KIT.shell + b.play;
  if (b.standType === 'legs') stand.push(...standFeet(b)!); // legs: standFeet() gives their feet
  if (b.standType === 'frames') {
    const e = pad + standSpreads(b);
    stand.push([lo - e, lo - e, b.width - lo + e, b.depth - lo + e]);
  }
  if (b.standType === 'tower' || b.standType === 'column') {
    const r = standFootSize(b) / 2 + pad;
    stand.push([b.width / 2 - r, b.depth / 2 - r, b.width / 2 + r, b.depth / 2 + r]);
  }
  return { steps, way, props, stand };
}
// A garage on the table: its base plate with the ledge, and all that stands beside it.
export function garageRects(b: Building) {
  const m = KIT.ledge,
    { steps, way, props, stand } = garageExtras(b);
  // Beside a passage open for the track, not across it.
  const [mL, mR] = ledgesOf(b, m);
  let base: Rect[] = [[-mL, -m, b.width + mR, b.depth + ledgeAt(b, 'back', m)]];
  for (const { side, box } of openStrips(b)) base = base.flatMap((r): Rect[] => (side ? [[r[0], r[1], r[2], box[1]], [r[0], box[3], r[2], r[3]]] : [[r[0], r[1], box[0], r[3]], [box[2], r[1], r[2], r[3]]]));
  return [...base, ...steps, ...way, ...props, ...stand, ...extraFeet(b, stairPlace(b)), ...heapFeet(b)];
}
// A building in straight sections round a bend, the middle of its front at the origin: its front as near the track as its outline comes.
function bentShape(c: BendCurve, outline: Ring) {
  const { centre, mid } = bendPlace(c),
    inward = c.facing === 'in',
    dir: Vec2 = [0, Math.sin(mid)],
    near = nearest(outline, centre, inward);
  return { outline, front: { p: [0, centre[1] + dir[1] * near] as Vec2, f: [0, -1] as Vec2 }, curve: { centre, dir, near, angle: (c.angle * Math.PI) / 180, inward } };
}
/**
 * The shape of a building on the table, in its own coordinates (as its
 * parts are built): its outline, the box round it, and its front, the middle
 * of the side that faces the track and the way it faces. A garage's front
 * has its doors; a grandstand's, its parapet. A curved grandstand stands
 * round the middle of its curve, its front an arc.
 */
export function shapeOf(b: AnyBuilding) {
  return withBuilding((b as { thickness?: Thickness }), () => shapeOfAs(b));
}
/** An outline with the rubble at the foot of its walls. */
function withHeaps(outline: Ring, heaps: readonly ShellHeap[]): Ring {
  if (!heaps.length) return outline;
  const all = polygonClipping.union([outline], ...heaps.map((h) => [shellHeapRing(h)]));
  // Each lies against the base: one shape, its first ring the outside.
  const ring = all.map((q) => q[0]).reduce((m, q) => (q.length > m.length ? q : m)).slice(0, -1) as Ring;
  const twice = (r: Ring) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0);
  return twice(ring) * twice(outline) < 0 ? [...ring].reverse() : ring;
}
function shapeOfAs(b: AnyBuilding) {
  // mid: the point it turns round, where that is not the middle of its outline.
  let outline: Ring, front: { p: Vec2; f: Vec2 } | null, mid: Vec2 | undefined, curve: PlanCurve | null = null;
  if (b.kind === 'sections') {
    outline = connectedOutline(b as Connected, 3);
    const edges = outline.map((p,i) => [p,outline[(i+1)%outline.length]]).filter(([a,c]) => Math.abs(a[1]-c[1])<1e-7);
    const [a,c] = edges.sort((a,c) => a[0][1]-c[0][1])[0];
    front = { p: [(a[0]+c[0])/2,a[1]], f: [0,-1] };
    outline = withHeaps(outline, connectedHeaps(b as Connected));
  } else if (b.kind === 'footprint') {
    outline = withHeaps(footprintOffset(b as Footprint, 3), footprintHeaps(b as Footprint));
    front = { p: [(b as Footprint).width / 2, -3], f: [0, -1] };
  } else if (b.kind === 'gantry') {
    // Over the track: it has no front to stand against the track with.
    const [w, d] = gantrySize(b as Gantry);
    outline = rect(0, 0, w, d);
    front = null;
  } else if (b.kind === 'pitmodule') {
    // On the table it stands on its bays and the end panel; the balcony and
    // the visor reach out over the pit lane above the cars.
    outline = rect(0, 0, (b as PitModule).bays * (b as PitModule).bayWidth + PIT.shell, (b as PitModule).depth);
    front = { p: [((b as PitModule).bays * (b as PitModule).bayWidth) / 2, 0], f: [0, -1] };
  } else if (b.kind === 'pitbays') {
    // On the table it stands on its bays and the end panel, its pillars out
    // in front of them; the frames and balconies reach out over the lane.
    const w = (b as PitBays).types.length * (b as PitBays).bayWidth + BAYS.side,
      y0 = (b as PitBays).pillars ? -BAYS.pillar : 0;
    outline = rect(0, y0, w, (b as PitBays).depth);
    front = { p: [((b as PitBays).types.length * (b as PitBays).bayWidth) / 2, y0], f: [0, -1] };
    // It turns round the middle of its bays, as it always has: a layout keeps it in place.
    mid = [w / 2, (b as PitBays).depth / 2];
  } else if (b.kind === 'walkway') {
    // Between two buildings: it is placed by hand, its front side along x.
    const [x0, y0, x1, y1] = walkwayFootprint(b as Walkway);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(b as Walkway).length / 2, y0], f: [0, -1] };
  } else if (b.kind === 'platform') {
    // Its deck and the staircase beside it; the front of the deck faces the track.
    const [x0, y0, x1, y1] = platformFootprint(b as Platform);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(b as Platform).width / 2, 0], f: [0, -1] };
    if ((b as Platform).curve) ({ outline, front, curve } = bentShape((b as Platform).curve!, platformOutline(b as Platform)));
  } else if (b.kind === 'picnic') {
    // The row along the track, a seat towards it.
    const [x0, y0, x1, y1] = picnicFootprint(b as Picnic);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'tyrebridge') {
    // Across the track: its arch along x, the track running under it along y.
    const [x0, y0, x1, y1] = tyreFootprint(b as TyreBridge);
    outline = rect(x0, y0, x1, y1);
    front = { p: [0, y0], f: [0, -1] };
  } else if (b.kind === 'fittest') {
    const [x0, y0, x1, y1] = fitFootprint();
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
    // It turns round the middle of its block, as it always has: a layout keeps it in place.
    mid = [FIT.length / 2, FIT.depth / 2];
  } else if (b.kind === 'props') {
    // The row of props along the track.
    const [x0, y0, x1, y1] = propsFootprint(b as PropsKit);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (Object.hasOwn(RALLY_KINDS, b.kind ?? '')) {
    // A rally kind out to all it has on the table, its front (the road) at its low y.
    const kind = RALLY_KINDS[b.kind as keyof typeof RALLY_KINDS] as RallyKind;
    const [x0, y0, x1, y1] = kind.footprint(b as never);
    outline = kind.outline?.(b as never) ?? rect(x0, y0, x1, y1);
    curve = kind.curve?.(b as never) ?? null;
    // Of a curved one the middle of its front: outside a bend its ends reach further forward.
    front = { p: curve ? [curve.centre[0] + curve.dir[0] * curve.near, curve.centre[1] + curve.dir[1] * curve.near] : [(x0 + x1) / 2, y0], f: [0, -1] };
    // Of a rock gallery, which stands over the road, the foot of its rock: that runs along the track.
    const feet = curve ? null : kind.feet?.(b as never);
    if (feet && feet.length > 1 && !kind.over) front.p = [(x0 + x1) / 2, feet[1][0][1]];
    // Of a pit wall with a half gantry out over the track, the wall itself.
    else if (feet && kind.over?.(b as never)) front.p = [kind.way?.(b as never) ?? (x0 + x1) / 2, Math.min(...feet[0].map((q) => q[1]))];
  } else if (b.kind === 'bench') {
    // The row along the track, the seats' fronts towards it.
    const [x0, y0, x1, y1] = benchFootprint(b as Bench);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
    if ((b as Bench).curve) ({ outline, front, curve } = bentShape((b as Bench).curve!, benchOutline(b as Bench)));
  } else if (b.kind === 'switchback') {
    // The flights side by side, the wall it stands against at the back.
    const [x0, y0, x1, y1] = switchbackFootprint(b as Switchback);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'canopy' || b.kind === 'stage') {
    // A canopy out to its roof or slab, its front towards the track; a stage with its ramps and backdrop.
    const [x0, y0, x1, y1] = b.kind === 'canopy' ? canopyFootprint(b as Canopy) : stageFootprint(b as Stage);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'billboard') {
    // The board along its front, its struts behind it.
    const [x0, y0, x1, y1] = billboardFootprint(b as Billboard);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(b as Billboard).length / 2, y0], f: [0, -1] };
    if ((b as Billboard).curve) ({ outline, front, curve } = bentShape((b as Billboard).curve!, billboardOutline(b as Billboard)));
  } else if (b.kind === 'flagpost') {
    // The steps between their cheeks, the front rail towards the track.
    const [x0, y0, x1, y1] = flagFootprint(b as FlagPost);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(b as FlagPost).width / 2, y0], f: [0, -1] };
  } else if (b.kind === 'marshalpost') {
    // On its base plate, or on the ground on its floor; the cabin faces the track.
    const [x0, y0, x1, y1] = marshalFootprint(b as MarshalPost);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(b as MarshalPost).width / 2, y0], f: [0, -1] };
  } else if (b.kind === 'grandstand') {
    const D = standDepth(b as Grandstand),
      ahead = (b as Grandstand).roof === 'canopy' ? STAND.reach : 0;
    if (!(b as Grandstand).curve) {
      // With its staircases beside it, its back railing and the panel closing its far end.
      const [x0, y0, x1, y1] = standExtent(b as Grandstand);
      outline = rect(x0, y0, Math.max(x1, (b as Grandstand).length + STAND.shell), y1);
      front = { p: [(b as Grandstand).length / 2, y0], f: [0, -1] };
      // It turns round the middle of the stand without the end panel, as it always has.
      mid = [(x0 + x1) / 2, (y0 + y1) / 2];
    } else {
      const { radius: R, angle, facing } = (b as Grandstand).curve!;
      const A = (angle * Math.PI) / 180,
        inward = facing === 'in';
      let near = inward ? R - ahead : R + ahead;
      const far = inward ? R + D : R - D;
      const steps = Math.max(4, Math.ceil(angle / 3));
      // On to the far side of the end panel, round the curve beyond its end.
      const E = A + STAND.shell / R;
      const arc = (r: number, to: number) => Array.from({ length: steps + 1 }, (_, k): Vec2 => [r * Math.cos((to * k) / steps), r * Math.sin((to * k) / steps)]);
      // Its chords round the arcs, not cutting across them: the outer arc's
      // points out by the sag of a chord, the inner one's in by as much.
      const sag = Math.cos(E / steps / 2);
      outline = [...arc(near > far ? near / sag : near * sag, E), ...arc(far > near ? far / sag : far * sag, E).reverse()];
      const half: Vec2 = [Math.cos(A / 2), Math.sin(A / 2)];
      // In straight sections, with its staircases beside it: its own outline, and as near as that comes.
      const bent = isBent(b as Grandstand) ? bentOutline(b as Grandstand & { curve: BendCurve }) : null;
      if (bent) {
        outline = bent.ring;
        near = bent.near;
      }
      front = { p: [near * half[0], near * half[1]], f: inward ? [-half[0], -half[1]] : half };
      curve = { centre: [0, 0], dir: half, near, angle: A, inward };
      // It turns round the middle of the curve without the end panel, as it always has.
      const old = [...arc(inward ? R - ahead : R + ahead, A), ...arc(far, A)],
        [l, t, r, u] = boxRect(old.map(([x, y]) => [x, y, x, y]));
      mid = [(l + r) / 2, (t + u) / 2];
    }
  } else {
    // Its base with the ledge; what stands beside it on the table (door steps,
    // the way up, props, a stand's feet) is in its pieces (baseParts), which
    // keep off the track. Its front is the frontmost of the base, the steps
    // and the way up: a prop on the table does not push it back from the track.
    const m = KIT.ledge,
      { steps, way } = garageExtras(b as Building);
    const [mL, mR] = ledgesOf(b as Building, m);
    outline = rect(-mL, -m, (b as Building).width + mR, (b as Building).depth + ledgeAt(b as Building, 'back', m));
    front = { p: [(b as Building).width / 2, Math.min(-m, ...[...steps, ...way].map((r) => r[1]))], f: [0, -1] };
    // It turns round the middle of its walls, whatever stands beside it.
    mid = [(b as Building).width / 2, (b as Building).depth / 2];
  }
  const xs = outline.map(([x]) => x),
    ys = outline.map(([, y]) => y);
  const box: Rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return { outline, box, centre: mid ?? ([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] as Vec2), front, curve };
}
/** A building's size in a line, as the Library and the plan list it. */
export function sizeText(b: AnyBuilding) {
  // A kind without a width and a depth of its own takes as much of the table as it stands on.
  if (b.kind !== 'fittest' && b.kind !== 'props' && !Object.hasOwn(RALLY_KINDS, b.kind ?? '')) return sizeLine(b);
  const [x0, y0, x1, y1] = shapeOf(b).box;
  return Math.round(x1 - x0) + ' × ' + Math.round(y1 - y0) + ' mm';
}
/** A point of the building, in its own coordinates, on the plan: turned by a round its middle. */
export function toPlan({ building: b, pose }: PlacedBuilding, [x, y]: readonly number[]): Vec2 {
  const [cx, cy] = b.kind !== 'garage' ? shapeOf(b).centre : [(b as Building).width / 2, (b as Building).depth / 2];
  const u = x - cx,
    v = y - cy,
    c = Math.cos(pose.a),
    s = Math.sin(pose.a);
  return [pose.x + c * u - s * v, pose.y + s * u + c * v];
}
/** The building on the table, on the plan: a garage's base with its ledge, a grandstand's outline. */
export function footprint(entry: PlacedBuilding) {
  return shapeOf(entry.building).outline.map((p) => toPlan(entry, p));
}
/** What the plan draws: the base, each storey, its dividing walls, and the garage doors in the front wall. */
export function planShapes(entry: PlacedBuilding) {
  return withBuilding((entry.building as { thickness?: Thickness }), () => planShapesAs(entry));
}
function planShapesAs(entry: PlacedBuilding) {
  const b = validateBuilding(entry.building);
  if (b.kind === 'sections') {
    const sections = sectionPositions(b as Connected), doors = sections.flatMap(s => s.openings.filter(o => o.type === 'door').map(o => {
      const w = sectionWalls(s).find(w => w.id === o.wall)!;
      return [o.at-o.width/2,o.at+o.width/2].map(at => toPlan(entry,[w.a[0]+w.dir[0]*at,w.a[1]+w.dir[1]*at]));
    }));
    return { base: footprint(entry), storeys: sections.map(s => sectionRect(s).map(p => toPlan(entry,p))), dividers: [], doors };
  }
  if (b.kind === 'footprint') {
    const walls = footprintWalls(b as Footprint);
    const doors = (b as Footprint).openings.filter(o => o.type === 'door').map(o => {
      const w = walls.find(w => w.id === o.wall)!;
      return [o.at - o.width / 2, o.at + o.width / 2].map(at => toPlan(entry, [w.a[0] + w.dir[0] * at, w.a[1] + w.dir[1] * at]));
    });
    return { base: footprint(entry), storeys: footprintRings(b as Footprint).map((r) => r.map((p) => toPlan(entry, p))), dividers: [], doors };
  }
  if (b.kind === 'gantry') {
    // Its feet, and the beam or the walkway across.
    const [w, d] = gantrySize(b as Gantry);
    const across = [[0, d / 2], [w, d / 2]].map((p) => toPlan(entry, p));
    return { base: footprint(entry), storeys: gantryFeet(b as Gantry).map(([x0, y0, x1, y1]) => rect(x0, y0, x1, y1).map((p) => toPlan(entry, p))), dividers: [across], doors: [] };
  }
  if (b.kind === 'pitmodule') {
    // Its bays, a line between each two, and the doors in their reveals.
    const joins = Array.from({ length: (b as PitModule).bays - 1 }, (_, i) => [[(i + 1) * (b as PitModule).bayWidth, 0], [(i + 1) * (b as PitModule).bayWidth, (b as PitModule).depth]].map((p) => toPlan(entry, p)));
    const doors = Array.from({ length: (b as PitModule).bays }, (_, i) => {
      const cx = (i + 0.5) * (b as PitModule).bayWidth;
      return [toPlan(entry, [cx - (b as PitModule).doorWidth / 2, (b as PitModule).recess]), toPlan(entry, [cx + (b as PitModule).doorWidth / 2, (b as PitModule).recess])];
    });
    return { base: footprint(entry), storeys: [], dividers: joins, doors };
  }
  if (b.kind === 'pitbays') {
    // Its bays, a line between each two, and the doors.
    const joins = Array.from({ length: (b as PitBays).types.length - 1 }, (_, i) => [[(i + 1) * (b as PitBays).bayWidth, 0], [(i + 1) * (b as PitBays).bayWidth, (b as PitBays).depth]].map((p) => toPlan(entry, p)));
    const doors = (b as PitBays).types.map((_, i) => {
      const cx = i * (b as PitBays).bayWidth + ((b as PitBays).bayWidth + BAYS.side) / 2;
      return [toPlan(entry, [cx - (b as PitBays).doorWidth / 2, (b as PitBays).recess]), toPlan(entry, [cx + (b as PitBays).doorWidth / 2, (b as PitBays).recess])];
    });
    return { base: footprint(entry), storeys: [], dividers: joins, doors };
  }
  if (b.kind === 'walkway') {
    // Its deck, a line along each side.
    const side = (y: number) => [[0, y], [(b as Walkway).length, y]].map((p) => toPlan(entry, p));
    return { base: footprint(entry), storeys: [], dividers: [side(0), side((b as Walkway).width)], doors: [] };
  }
  if (b.kind === 'platform') {
    // The deck over its frames.
    return { base: footprint(entry), storeys: [((b as Platform).curve ? platformFacets(b as Platform).outline(0, (b as Platform).depth) : rect(0, 0, (b as Platform).width, (b as Platform).depth)).map((p) => toPlan(entry, p))], dividers: [], doors: [] };
  }
  if (['flagpost', 'billboard', 'switchback', 'bench', 'tyrebridge', 'picnic', 'props', 'fittest', 'canopy', 'stage', ...Object.keys(RALLY_KINDS)].includes(b.kind)) return { base: footprint(entry), storeys: [], dividers: [], doors: [] };
  if (b.kind === 'marshalpost') {
    // Its base, and the cabin on it.
    return { base: footprint(entry), storeys: [rect(0, 0, (b as MarshalPost).width, (b as MarshalPost).depth).map((p) => toPlan(entry, p))], dividers: [], doors: [] };
  }
  if (b.kind === 'grandstand') {
    // Its rows, as lines along it.
    const rows = Array.from({ length: (b as Grandstand).rows - 1 }, (_, i) => STAND.shell + (i + 1) * (b as Grandstand).rowDepth);
    const line = (y: number) => {
      if (!(b as Grandstand).curve) return [[0, y], [(b as Grandstand).length, y]];
      if (isBent(b as Grandstand)) {
        const F = standFacets(b as Grandstand & { curve: BendCurve });
        return Array.from({ length: F.n + 1 }, (_, j) => F.atJoint(j, 0, y));
      }
      const { radius: R, angle, facing } = (b as Grandstand).curve!;
      const r = facing === 'in' ? R + y : R - y,
        A = (angle * Math.PI) / 180;
      return Array.from({ length: 13 }, (_, k) => [r * Math.cos((A * k) / 12), r * Math.sin((A * k) / 12)]);
    };
    return { base: footprint(entry), storeys: [], dividers: rows.map((y) => line(y).map((p) => toPlan(entry, p))), doors: [] };
  }
  return {
    base: footprint(entry),
    storeys: storeyStack(b as Building).map((s) => rect(s.ox, s.oy, s.ox + s.width, s.oy + s.depth).map((p) => toPlan(entry, p))),
    dividers: dividers(b as Building).map((at) =>
      ((b as Building).rooms!.along === 'width' ? [[at, 0], [at, (b as Building).depth]] : [[0, at], [(b as Building).width, at]]).map((p) => toPlan(entry, p)),
    ),
    doors: garageDoors(b as Building).map((d) => [toPlan(entry, [d.x, 0]), toPlan(entry, [d.x + d.width, 0])]),
  };
}

/** The parts of a building (as the Buildings page gets them) where it stands in the layout. */
export function placeParts<P extends PaintedPart & { positions: ArrayLike<number> }>(parts: P[], entry: LayoutBuilding, lift = 0) {
  // Each part in the building's colours (by material when it has none), for the 3D view.
  const paint = buildingPaint(entry.colours, parts);
  return parts.map((p) => {
    const positions = new Float32Array(p.positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y] = toPlan(entry, [p.positions[i], p.positions[i + 1]]);
      positions[i] = x;
      positions[i + 1] = y;
      positions[i + 2] = p.positions[i + 2] + lift;
    }
    return { ...p, id: entry.id + '/' + p.id, positions, bounds: undefined, tint: paint(p) };
  });
}

const boxOf = (loop: readonly (readonly number[])[]) =>
  loop.reduce(([l, b, r, t], [x, y]) => [Math.min(l, x), Math.min(b, y), Math.max(r, x), Math.max(t, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const meets = (a: readonly number[], b: readonly number[]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const area = (multi: MultiPolygon) =>
  multi.reduce(
    (sum, poly) =>
      sum +
      poly.reduce((s, ring, k) => {
        let twice = 0;
        for (let i = 0; i < ring.length; i++) {
          const [x0, y0] = ring[i],
            [x1, y1] = ring[(i + 1) % ring.length];
          twice += x0 * y1 - x1 * y0;
        }
        return s + (k ? -1 : 1) * Math.abs(twice / 2);
      }, 0),
    0,
  );
/** The room a 1:32 slot car needs above the road, under anything over the track. */
export const CAR_HEADROOM = 50;
/**
 * What can stand over the track, on legs, towers or an arch: where it meets
 * the table, [x0, y0, x1, y1] each in its own coordinates; how high its
 * underside is above the table at a point of it; and where something hangs
 * lower than that, its zones: each a rectangle and the underside in it. Null
 * for what stands on its whole outline.
 */
export function spanOf(b: AnyBuilding): Span | null {
  return withBuilding((b as { thickness?: Thickness }), () => spanOfAs(b));
}
function spanOfAs(b: AnyBuilding): Span | null {
  // A passage with the track through it: under its arch, as high as that is there.
  const way = b.kind === 'garage' && passagesOf(b as Building).find(isOpen);
  if (way) return { feet: garageRects(b as Building), under: (x, y) => (b as Building).baseHeight + archOver(way, (way.way === 'side' ? y : x) - way.at), zones: [] };
  if (b.kind === 'gantry') {
    // A lattice or timber beam's board is centred on the girders: deeper than them, it hangs below.
    const open = (b as Gantry).members !== 'solid' && (b as Gantry).type !== 'bridge' && (b as Gantry).board ? GANTRY[(b as Gantry).members as 'lattice' | 'timber'] : null;
    const drop = open ? Math.max(0, (Math.max((b as Gantry).boardHeight, open.girder[0] - 4) - open.girder[0]) / 2) : 0;
    return { feet: gantryFeet(b as Gantry), under: () => (b as Gantry).clearance - drop, zones: [] };
  }
  if (b.kind === 'garage' && (b as Building).standType === 'legs') {
    // On the table: the feet, the way up, the props. Knee braces reach out
    // from each leg below the base, lowest where they leave its foot.
    const { way, props } = garageExtras(b as Building);
    const feet = standFeet(b as Building)!, // legs: standFeet() gives their feet
      zones: SpanZone[] = [];
    if ((b as Building).standBraces) {
      const S = (b as Building).standSize,
        { reach, angle, thick } = LEGS.knee,
        a = (angle * Math.PI) / 180,
        tan = Math.tan(a);
      const rise = reach * tan,
        k = (S * thick) / 2,
        d = k / Math.cos(a),
        s0 = S / 2 - 0.3,
        low = (b as Building).standHeight + (b as Building).baseHeight - KIT.deck - rise - d,
        end = s0 + (rise + d) / tan,
        r = S / 2 + LEGS.foot[1];
      for (const [x0, y0, x1, y1] of feet) {
        const cx = (x0 + x1) / 2,
          cy = (y0 + y1) / 2,
          sx = cx < (b as Building).width / 2 ? 1 : -1,
          sy = cy < (b as Building).depth / 2 ? 1 : -1;
        if (end <= r) continue;
        const along = (u0: number, u1: number) => [Math.min(u0, u1), Math.max(u0, u1)];
        const [ax0, ax1] = along(cx + sx * r, cx + sx * end),
          [ay0, ay1] = along(cy + sy * r, cy + sy * end);
        zones.push({ rect: [ax0, cy - k, ax1, cy + k], under: (x) => low + (Math.abs(x - cx) - s0) * tan });
        zones.push({ rect: [cx - k, ay0, cx + k, ay1], under: (_x, y) => low + (Math.abs(y - cy) - s0) * tan });
      }
    }
    return { feet: [...feet, ...way, ...props], under: () => (b as Building).standHeight, zones };
  }
  if (b.kind === 'tyrebridge') return { feet: tyreFeet(b as TyreBridge), under: (x) => tyreHeadroom(b as TyreBridge, x), zones: [] };
  if (b.kind === 'containercrane') return containerCraneSpan(b);
  const kind = Object.hasOwn(RALLY_KINDS, b.kind ?? '') ? (RALLY_KINDS[b.kind as keyof typeof RALLY_KINDS] as RallyKind) : null, over = kind?.over?.(b as never);
  if (over) return { feet: (kind!.feet!(b as never) ?? []).map((ring): Rect => { const u = ring.map((p) => p[0]), v = ring.map((p) => p[1]); return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)]; }), under: kind!.underAt ? (x) => kind!.underAt!(b as never, x) : () => over, zones: [] };
  if (b.kind === 'walkway') {
    // A tower is a building: its base plate reaches out past its walls.
    const m = KIT.ledge,
      feet = walkwayFeet(b as Walkway).map(([x0, y0, x1, y1]): Rect => ((b as Walkway).towers ? [x0 - m, y0 - m, x1 + m, y1 + m] : [x0, y0, x1, y1]));
    return { feet, under: () => (b as Walkway).clearance - WALKWAY.deck, zones: [] };
  }
  return null;
}
/** How high a passage is so far from its middle. */
function archOver(e: PassageSettings, u: number) {
  const ring = outlineOf({ width: e.width, height: e.height, shape: e.top } as never), at = Math.min(e.width / 2 - 0.01, Math.max(0.01 - e.width / 2, u));
  let high = 0;
  ring.forEach(([x0, y0], i) => { const [x1, y1] = ring[(i + 1) % ring.length]; if (x0 !== x1 && Math.min(x0, x1) <= at && Math.max(x0, x1) >= at) high = Math.max(high, y0 + ((y1 - y0) * (at - x0)) / (x1 - x0)); });
  return high;
}
/** The room a car needs under and beside what the track runs through, at the scale of the building: over the road, and from its slot to a wall, half the car and a little for its tail. */
export const carRoom = (b: AnyBuilding) => { const scale = (b as { scale?: number }).scale ?? 32, k = 32 / scale; return { scale, over: Math.round(CAR_HEADROOM * k), beside: Math.round(36 * k), half: 30 * k }; };
/** How the cars get through a passage: the least room from a slot to its wall and over a car, and the width and the height that would do. */
export interface ThroughPassage { beside: number; over: number; width: number; height: number; centred: boolean }
/**
 * The cars in the passage of a building the track runs through: from the
 * slots on the plan and the top of the road. Null when no slot runs there.
 */
export function carsThrough(entry: PlacedBuilding, lanes: readonly (readonly (readonly number[])[])[], road: number): ThroughPassage | null {
  return withBuilding(entry.building as { thickness?: Thickness }, () => {
    const b = entry.building as Building, way = b.kind === 'garage' ? passagesOf(b).find(isOpen) : null;
    if (!way) return null;
    const need = carRoom(b), side = way.way === 'side', long = side ? b.width : b.depth, m = KIT.ledge;
    // Where each slot runs from the middle of the passage, all the way through it.
    let lo = Infinity, hi = -Infinity, worst = 0;
    lanes.forEach((line) => line.slice(1).forEach((q, j) => {
      const [a, c] = [fromPlan(entry, line[j]), fromPlan(entry, q)], n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 4));
      for (let s = 0; s <= n; s++) {
        const p = [a[0] + ((c[0] - a[0]) * s) / n, a[1] + ((c[1] - a[1]) * s) / n], along = p[side ? 0 : 1], off = p[side ? 1 : 0] - way.at;
        // Another road beside the building is not in the passage.
        if (along < -m || along > long + m || Math.abs(off) > way.width / 2) continue;
        lo = Math.min(lo, off);
        hi = Math.max(hi, off);
        worst = Math.max(worst, Math.abs(off));
      }
    }));
    if (!(hi >= lo)) return null;
    // The arch is lowest over the outside of the outermost car.
    const over = (e: PassageSettings) => b.baseHeight + archOver(e, Math.min(worst + need.half, e.width / 2)) - road;
    const up = (v: number) => Math.ceil(v - 1e-6), centred = way.width >= hi - lo + 2 * need.beside - 0.01;
    const width = up(hi - lo + 2 * need.beside), wide = Math.max(way.width, width);
    let height = Math.ceil(way.height);
    while (over({ ...way, width: wide, height }) < need.over && height < 600) height++;
    return { beside: way.width / 2 - worst, over: over(way), width, height, centred };
  });
}
/** The sloping ground a building stands on, on the plan; null on level ground. */
export function slopeUnder(entry: PlacedBuilding) {
  const b = entry.building;
  return b.kind !== 'garage' || !slopeOf(b as Building) ? null : withBuilding(b as { thickness?: Thickness }, () => slopeSite(b as Building, stairPlace(b as Building).base, (p) => toPlan(entry, p)));
}
/**
 * A building with a passage for the track, set over the road under it: turned
 * along the nearest edge of the track, the road in the middle of its passage.
 * Null when the track is not there.
 */
function overRoad(entry: PlacedBuilding, way: PassageSettings, loops: readonly Ring[]) {
  const b = entry.building as Building, side = way.way === 'side', long = side ? b.width : b.depth, reach = way.width;
  const middle = toPlan(entry, side ? [b.width / 2, way.at] : [way.at, b.depth / 2]), turn = entry.pose.a + (side ? 0 : Math.PI / 2);
  let best: { d: number; a: number } | null = null;
  for (const loop of loops) loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
    if (len < 1) return;
    const t = Math.max(0, Math.min(1, ((middle[0] - p[0]) * dx + (middle[1] - p[1]) * dy) / (len * len))), d = Math.hypot(middle[0] - p[0] - t * dx, middle[1] - p[1] - t * dy);
    // The edges along the way through, not the ends of a piece.
    const off = Math.atan2(dy, dx) - turn, a = off - Math.PI * Math.round(off / Math.PI);
    if (d <= reach && Math.abs(a) < Math.PI / 5 && (!best || d < best.d)) best = { d, a };
  });
  if (!best) return null;
  const { a } = best as { d: number; a: number }, d = [Math.cos(turn + a), Math.sin(turn + a)], n = [-d[1], d[0]];
  let lo = Infinity, hi = -Infinity;
  // How far the road reaches to both sides, in the middle of the way and at its mouths.
  for (const s of [-long / 2, 0, long / 2]) {
    const m = [middle[0] + d[0] * s, middle[1] + d[1] * s];
    for (const loop of loops) loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length], u0 = (p[0] - m[0]) * d[0] + (p[1] - m[1]) * d[1], u1 = (q[0] - m[0]) * d[0] + (q[1] - m[1]) * d[1];
      if (u0 > 0 === u1 > 0) return;
      const t = u0 / (u0 - u1), v = (p[0] + (q[0] - p[0]) * t - m[0]) * n[0] + (p[1] + (q[1] - p[1]) * t - m[1]) * n[1];
      if (Math.abs(v) <= 1.5 * reach) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    });
  }
  if (!(hi > lo)) return null;
  const turned = { ...entry, pose: { ...entry.pose, a: entry.pose.a + a } }, now = toPlan(turned, side ? [b.width / 2, way.at] : [way.at, b.depth / 2]), by = (lo + hi) / 2;
  const pose = { x: entry.pose.x + middle[0] + n[0] * by - now[0], y: entry.pose.y + middle[1] + n[1] * by - now[1], a: turned.pose.a };
  return overlap({ ...entry, pose }, loops) < 0.5 ? pose : null;
}
/**
 * The headroom over the track under something that spans it: the lowest of
 * its underside over the track, the highest road under it (roadOf(row), above
 * the table), and the room between. Null when it is not over the track.
 */
export function headroomOver<R extends TrackRow>(entry: PlacedBuilding, rows: R[], roadOf: (row: R) => number) {
  const span = spanOf(entry.building);
  if (!span) return null;
  const outline = footprint(entry),
    box = boxOf(outline);
  let under = Infinity,
    road = -Infinity;
  for (const row of rows)
    for (const loop of row.polys) {
      if (loop.length < 3 || !meets(box, boxOf(loop))) continue;
      const cut = polygonClipping.intersection([outline], [loop]);
      if (area(cut) < 0.5) continue;
      road = Math.max(road, roadOf(row));
      for (const poly of cut) for (const ring of poly) for (const p of ring) under = Math.min(under, span.under(...fromPlan(entry, p)));
      // Where something hangs lower over the track: its underside where it is over it.
      for (const zone of span.zones) {
        const over = polygonClipping.intersection(cut, [rect(...zone.rect).map((p) => toPlan(entry, p))]);
        if (area(over) < 0.01) continue;
        for (const poly of over) for (const ring of poly) for (const p of ring) under = Math.min(under, zone.under(...fromPlan(entry, p)));
      }
    }
  return under === Infinity ? null : { under, road, room: under - road };
}
/**
 * The base on the plan as it stands on the table: one plate, or over a pit
 * bay the arms beside the track and the strip under the back wall; under
 * what spans the track, only its feet.
 */
export function baseParts(entry: PlacedBuilding) {
  return withBuilding((entry.building as { thickness?: Thickness }), () => basePartsAs(entry));
}
function basePartsAs(entry: PlacedBuilding) {
  const b = entry.building,
    m = KIT.ledge;
  // A gantry meets the table only where its feet stand: its beam spans the track.
  if (b.kind === 'gantry') return gantryFeet(b as Gantry).map(([x0, y0, x1, y1]) => rect(x0, y0, x1, y1).map((p) => toPlan(entry, p)));
  const span = spanOf(b);
  if (span) return pieces(entry, span.feet);
  // A rock gallery meets it with its pillars and its rock, the road between them.
  const feet = Object.hasOwn(RALLY_KINDS, b.kind ?? '') ? (RALLY_KINDS[b.kind as keyof typeof RALLY_KINDS] as RallyKind).feet?.(b as never) : null;
  if (feet) return feet.map((ring) => ring.map((p) => toPlan(entry, p)));
  if (b.kind !== 'garage') return [footprint(entry)];
  if (!(b as Building).lane) {
    const rects = garageRects(b as Building);
    return rects.length === 1 ? [footprint(entry)] : pieces(entry, rects);
  }
  const half = (b as Building).lane!.width / 2 + KIT.lanePlay,
    end = (b as Building).depth - KIT.wall - ((b as Building).play ?? KIT.play);
  const { steps, way, props, stand } = garageExtras(b as Building);
  return pieces(entry, [[-m, -m, (b as Building).width / 2 - half, (b as Building).depth + m], [(b as Building).width / 2 + half, -m, (b as Building).width + m, (b as Building).depth + m], [(b as Building).width / 2 - half, end, (b as Building).width / 2 + half, (b as Building).depth + m], ...steps, ...way, ...props, ...stand]);
}
// Rectangles in a building's own coordinates, joined where they meet, on the plan: each piece's outline.
function pieces(entry: PlacedBuilding, rects: readonly (readonly number[])[]) {
  if (!rects.length) return [];
  return polygonClipping.union(...(rects.map(([x0, y0, x1, y1]) => [rect(x0, y0, x1, y1)]) as [Ring[], ...Ring[][]])).map(([outer]) => outer.slice(0, -1).map((p) => toPlan(entry, p)));
}
/** How much of the track (its outlines) lies under the building's base, in mm². */
export function overlap(entry: PlacedBuilding, loops: readonly Ring[]) {
  let total = 0;
  for (const piece of baseParts(entry)) {
    const box = boxOf(piece);
    for (const loop of loops) {
      if (loop.length < 3 || !meets(box, boxOf(loop))) continue;
      total += area(polygonClipping.intersection([piece], [loop]));
    }
  }
  return total;
}
function inside([x, y]: readonly number[], loop: readonly (readonly number[])[]) {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i],
      [xj, yj] = loop[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * Where a building snaps to the track: the edge of an outline nearest the
 * middle of its front, within SNAP, that it can stand along without lying
 * on the track; its front along that edge, GAP from it, facing the track.
 * A building beside a corner moves out until it is clear. Null when there
 * is no such edge.
 */
export function snapPose(entry: PlacedBuilding, loops: readonly Ring[], radius = SNAP) {
  const b = entry.building;
  // A gantry is put over a straight, not against the track.
  if (b.kind === 'gantry') return null;
  const way = b.kind === 'garage' && passagesOf(b as Building).find(isOpen), through = way && overRoad(entry, way, loops);
  if (through) return through;
  const shape = shapeOf(b),
    { p: fp, f } = shape.front!; // only a gantry has none
  const front = toPlan(entry, fp);
  const near: { d: number; at: number[]; n: number[] }[] = [];
  for (const loop of loops)
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i],
        q = loop[(i + 1) % loop.length];
      const dx = q[0] - p[0],
        dy = q[1] - p[1],
        len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((front[0] - p[0]) * dx + (front[1] - p[1]) * dy) / (len * len)));
      const at = [p[0] + t * dx, p[1] + t * dy];
      const d = Math.hypot(front[0] - at[0], front[1] - at[1]);
      if (d > radius) continue;
      // The side of the edge away from the inside of its outline.
      let n = [-dy / len, dx / len];
      const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (inside([mid[0] + n[0] * 0.05, mid[1] + n[1] * 0.05], loop)) n = [-n[0], -n[1]];
      near.push({ d, at, n });
    }
  near.sort((a, c) => a.d - c.d);
  for (const { at, n } of near) {
    // Turned so its front faces the track: f, turned by a, points along -n.
    const a = Math.atan2(-n[1], -n[0]) - Math.atan2(f[1], f[0]);
    const c = Math.cos(a),
      s = Math.sin(a);
    const [ux, uy] = [fp[0] - shape.centre[0], fp[1] - shape.centre[1]];
    // A curved grandstand's or wall's ends reach forward of the middle of its front: it may have to stand back that far.
    const sag = shape.curve ? shape.curve.near * (1 - Math.cos(shape.curve.angle / 2)) : 0;
    // A garage's props on the table out in front of it: it stands back as far as one of them is on the track.
    const ahead = b.kind === 'garage' ? Math.max(0, ...garageExtras(b as Building).props.map((r) => fp[1] - r[1])) : 0;
    for (let out = 0; out <= 30 + sag + ahead; out += 1) {
      // The middle of its front GAP (and more) from the edge; the rest follows.
      const target = [at[0] + n[0] * (GAP + out), at[1] + n[1] * (GAP + out)];
      const pose = { x: target[0] - (c * ux - s * uy), y: target[1] - (s * ux + c * uy), a };
      if (overlap({ ...entry, pose }, loops) < 0.5) return pose;
    }
  }
  return null;
}

/** The outline loops of the track nearest the building, and how far its front is from them. */
export function nearestRow<R extends TrackRow>(entry: PlacedBuilding, rows: R[]) {
  const shape = shapeOf(entry.building);
  if (!shape.front) return null;
  const front = toPlan(entry, shape.front.p);
  let best: { row: R; d: number } | null = null;
  for (const row of rows)
    for (const loop of row.polys)
      for (let i = 0; i < loop.length; i++) {
        const p = loop[i],
          q = loop[(i + 1) % loop.length];
        const dx = q[0] - p[0],
          dy = q[1] - p[1],
          len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((front[0] - p[0]) * dx + (front[1] - p[1]) * dy) / len2));
        const d = Math.hypot(front[0] - p[0] - t * dx, front[1] - p[1] - t * dy);
        if (!best || d < best.d) best = { row, d };
      }
  return best;
}

/* ---------- Garages over the pit bays ---------- */

/**
 * The closed end of a pit bay, from the open end of its end stop (end A,
 * the only end it joins by, as the plan has it, facing out of the piece):
 * the far end of its outlines along the piece, the middle of the track
 * across it there, which way the bay runs into it, and how wide the track
 * is, borders included.
 */
export function bayEnd(end: { angle: number; xy: readonly number[] }, polys: readonly (readonly (readonly number[])[])[]) {
  const d = [-Math.cos(end.angle), -Math.sin(end.angle)],
    across = [-d[1], d[0]];
  let lo = Infinity,
    hi = -Infinity,
    far = -Infinity;
  for (const loop of polys)
    for (const [x, y] of loop) {
      const u = (x - end.xy[0]) * d[0] + (y - end.xy[1]) * d[1],
        v = (x - end.xy[0]) * across[0] + (y - end.xy[1]) * across[1];
      far = Math.max(far, u);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  const mid = (lo + hi) / 2;
  return { at: [end.xy[0] + d[0] * far + across[0] * mid, end.xy[1] + d[1] * far + across[1] * mid], dir: d, width: hi - lo };
}

/**
 * A garage for a pit bay, from a building: the track through it as wide as
 * the bay, an open door wide enough, the building wider if it has to be, at
 * most as wide as the room beside the next bay, and its base as high as the
 * road. Windows, roof lights, lettering, patches and what else is on the walls that no longer fit are left out;
 * its other settings stay as they were.
 */
export function pitGarage(building: AnyBuilding, width: number, roadHeight: number, most = Infinity) {
  return withBuilding((building as { thickness?: Thickness }), () => pitGarageAs(building, width, roadHeight, most));
}
/**
 * A building checked after its size has changed: the windows, doors, roof
 * lights, lettering and patches of its ground floor that no longer fit are left out,
 * the others stay. What is wrong with the rest of it is thrown as it is.
 */
function fitted(building: AnyBuilding): AnyBuilding {
  try {
    return validateBuilding(building);
  } catch (error) {
    const lists = (['openings', 'rooflights', 'lettering', 'patches', 'brickBands', 'trims', 'adverts', 'climbers'] as const).filter((key) => ((building as Partial<Building>)[key]?.length ?? 0) > 0);
    let kept: AnyBuilding = { ...building, ...Object.fromEntries(lists.map((key) => [key, []])) };
    try {
      if (!lists.length) throw error;
      validateBuilding(kept);
    } catch {
      throw error;
    }
    for (const key of lists)
      for (const item of (building as Building)[key]!) {
        const more = { ...kept, [key]: [...(kept as Building)[key]!, item] };
        try {
          validateBuilding(more);
          kept = more;
        } catch {} // no room for this one
      }
    return validateBuilding(kept);
  }
}
function pitGarageAs(building: AnyBuilding, width: number, roadHeight: number, most = Infinity) {
  const b = fitted(building);
  const lane = { width: Math.round(width * 10) / 10 };
  const doorWidth = Math.max((b as Building).doorWidth, Math.ceil(lane.width + 2 * KIT.laneClear));
  const least = doorWidth + 2 * (KIT.wall + KIT.frame);
  if (least > most)
    throw Error('The pit bays are too close together for a garage over each: a garage needs ' + Math.ceil(least) + ' mm and there is ' + Math.floor(most) + ' mm between two bays. Space the bays further apart.');
  return fitted({
    ...b,
    lane,
    rooms: null,
    door: 'open',
    doorWidth,
    width: Math.min(Math.max((b as Building).width, least), Math.floor(most)),
    baseHeight: Math.round(roadHeight * 100) / 100,
    cuts: {},
  } as AnyBuilding);
}

/** Where a garage stands over a bay: the track along its middle, its back wall just beyond the end stop. */
export function bayPose(building: { depth: number; thickness?: Thickness }, end: { at: readonly number[]; dir: readonly number[] }): BuildingPose {
  return withBuilding(building, () => bayPoseAs(building, end));
}
function bayPoseAs(building: { depth: number }, { at, dir }: { at: readonly number[]; dir: readonly number[] }): BuildingPose {
  const reach = building.depth / 2 - KIT.wall - GAP;
  return { x: at[0] - dir[0] * reach, y: at[1] - dir[1] * reach, a: Math.atan2(-dir[0], dir[1]) };
}

/**
 * How much room each bay has across for a garage, its walls' width: the
 * distance to the nearest bay beside it, less GAP and the ledge of its base
 * and its neighbour's (half the room each side, each base out past its walls).
 */
export function bayRoom(ends: readonly { at: readonly number[]; dir: readonly number[] }[], depth: number) {
  return ends.map((e, i) => {
    let room = Infinity;
    const across = [-e.dir[1], e.dir[0]];
    ends.forEach((o, j) => {
      if (i === j) return;
      const dx = o.at[0] - e.at[0],
        dy = o.at[1] - e.at[1];
      // Beside it, not far ahead or behind.
      if (Math.abs(dx * e.dir[0] + dy * e.dir[1]) > depth) return;
      room = Math.min(room, Math.abs(dx * across[0] + dy * across[1]) - GAP - 2 * KIT.ledge);
    });
    return room;
  });
}

/* ---------- Gantries over a straight ---------- */

/**
 * A straight on the plan: the middle of its road, the way it runs, and how
 * wide it is across, borders included, from its two ends and its outlines.
 */
export function straightAcross(a: { xy: readonly number[] }, b: { xy: readonly number[] }, polys: readonly (readonly (readonly number[])[])[]) {
  const len = Math.hypot(b.xy[0] - a.xy[0], b.xy[1] - a.xy[1]) || 1;
  const d = [(b.xy[0] - a.xy[0]) / len, (b.xy[1] - a.xy[1]) / len],
    across = [-d[1], d[0]];
  const mid = [(a.xy[0] + b.xy[0]) / 2, (a.xy[1] + b.xy[1]) / 2];
  let lo = Infinity,
    hi = -Infinity;
  for (const loop of polys)
    for (const [x, y] of loop) {
      const v = (x - mid[0]) * across[0] + (y - mid[1]) * across[1];
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  const c = (lo + hi) / 2;
  return { at: [mid[0] + across[0] * c, mid[1] + across[1] * c], dir: d, across, width: hi - lo };
}
/** Clear of the track each side, between a gantry's legs and the border. */
export const OVER_CLEAR = 8;
/**
 * A gantry made to span a straight of this width: OVER_CLEAR from the
 * road's edge to its feet, which reach in beyond its legs.
 */
export function overGantry(building: Gantry, width: number) {
  const feet = building.type === 'bridge' ? 0 : footOf({ ...building, type: 'start' }) - legOf(building);
  return validateBuilding({ ...building, span: Math.round((width + 2 * OVER_CLEAR + feet) * 10) / 10 });
}
/**
 * Where a gantry stands over a straight: across it, the middle of its span
 * on the middle of the road; a half gantry with its leg beside the road and
 * its beam reaching out over it.
 */
export function overPose(building: Gantry, { at, across }: { at: readonly number[]; across: readonly number[] }): BuildingPose {
  const shape = shapeOf(building);
  const [w] = gantrySize(building);
  let mid = w / 2;
  if (building.type === 'half') {
    // Its foot OVER_CLEAR from the road's edge: the middle of the road half a span on.
    const f = footOf(building);
    mid = f + (building.span - (footOf({ ...building, type: 'start' }) - legOf(building))) / 2;
  }
  const u = mid - shape.centre[0];
  const a = Math.atan2(across[1], across[0]);
  return { x: at[0] - across[0] * u, y: at[1] - across[1] * u, a };
}

/* ---------- A walkway joining two buildings ---------- */

/**
 * The levels a walkway can join a building at: the top of its base on a
 * stand, and the floor of each storey above the ground floor; each with the
 * storey it enters (in the building's own coordinates) and its height above
 * the table.
 */
export function joinLevels(b: AnyBuilding): JoinLevel[] {
  return withBuilding((b as { thickness?: Thickness }), () => joinLevelsAs(b));
}
function joinLevelsAs(b: AnyBuilding): JoinLevel[] {
  if (b.kind !== 'garage') return [];
  const stack = storeyStack(b as Building);
  const H = slopeLift(b as Building) || ((b as Building).standType === 'none' ? 0 : (b as Building).standHeight);
  const out: JoinLevel[] = [];
  if (H) out.push({ label: 'the base', z: H + (b as Building).baseHeight, storey: stack[0] });
  for (const s of stack.slice(1)) out.push({ label: 'storey ' + s.n, z: H + s.floor, storey: s });
  return out;
}
// Into the building's own coordinates from the plan: the inverse of toPlan.
function fromPlan({ building: b, pose }: PlacedBuilding, [x, y]: readonly number[]): Vec2 {
  const [cx, cy] = b.kind !== 'garage' ? shapeOf(b).centre : [(b as Building).width / 2, (b as Building).depth / 2];
  const u = x - pose.x,
    v = y - pose.y,
    c = Math.cos(pose.a),
    s = Math.sin(pose.a);
  return [cx + c * u + s * v, cy - s * u + c * v];
}
// Where a ray from p (inside the storey) along d leaves the storey's walls, on the plan.
function leaves(entry: PlacedBuilding, s: Storey, p: readonly number[], d: readonly number[]) {
  const q = fromPlan(entry, p),
    e = fromPlan(entry, [p[0] + d[0], p[1] + d[1]]);
  const dl = [e[0] - q[0], e[1] - q[1]];
  let t = Infinity;
  for (const [k, lo, hi] of [[0, s.ox, s.ox + s.width], [1, s.oy, s.oy + s.depth]]) {
    if (Math.abs(dl[k]) < 1e-12) continue;
    t = Math.min(t, ((dl[k] > 0 ? hi : lo) - q[k]) / dl[k]);
  }
  return [p[0] + d[0] * t, p[1] + d[1] * t];
}
/** Every way a walkway can join two buildings of the layout: two garages with a floor at the same height. */
export function joinOptions(entries: readonly LayoutBuilding[]) {
  const homes = entries.filter((e) => !e.over && !e.bay && e.building.kind === 'garage');
  const out: { a: string; b: string; z: number; label: string }[] = [];
  for (let i = 0; i < homes.length; i++)
    for (let j = i + 1; j < homes.length; j++)
      for (const la of joinLevels(homes[i].building))
        for (const lb of joinLevels(homes[j].building))
          if (Math.abs(la.z - lb.z) < 0.5) out.push({ a: homes[i].id, b: homes[j].id, z: la.z, label: homes[i].name + ' (' + la.label + ') and ' + homes[j].name + ' (' + lb.label + '), ' + Math.round(la.z * 10) / 10 + ' mm up' });
  return out;
}
/**
 * A walkway set to join two buildings at a level: along the line between
 * the middles of the storeys it enters, from the wall of one to the wall of
 * the other, its deck at that level, resting on them (no legs). Returns its
 * building and its pose, or throws why it cannot.
 */
export function joinWalkway(walk: Walkway, A: PlacedBuilding, B: PlacedBuilding, z: number) {
  const at = (entry: PlacedBuilding) => joinLevels(entry.building).find((l) => Math.abs(l.z - z) < 0.5);
  const la = at(A),
    lb = at(B);
  if (!la || !lb) throw Error('Both buildings need a floor ' + Math.round(z * 10) / 10 + ' mm up to join.');
  const mid = (entry: PlacedBuilding, s: Storey) => toPlan(entry, [s.ox + s.width / 2, s.oy + s.depth / 2]);
  const ca = mid(A, la.storey),
    cb = mid(B, lb.storey);
  const len = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]);
  if (len < 1) throw Error('The two buildings stand in the same place.');
  const d = [(cb[0] - ca[0]) / len, (cb[1] - ca[1]) / len];
  const pa = leaves(A, la.storey, ca, d),
    pb = leaves(B, lb.storey, cb, [-d[0], -d[1]]);
  const gap = (pb[0] - pa[0]) * d[0] + (pb[1] - pa[1]) * d[1];
  const [lo, hi] = WALKWAY_LIMITS.length;
  if (gap < lo || gap > hi) throw Error('Their walls are ' + Math.round(gap) + ' mm apart: a walkway spans ' + lo + ' to ' + hi + ' mm. Move them ' + (gap < lo ? 'apart' : 'closer') + '.');
  const building = validateBuilding({ ...walk, length: Math.round(gap * 10) / 10, clearance: Math.round(z * 10) / 10, legs: false, towers: false, towerCab: 'none' });
  // Its middle half way between the walls, along the line between them.
  return { building, pose: { x: (pa[0] + pb[0]) / 2, y: (pa[1] + pb[1]) / 2, a: Math.atan2(d[1], d[0]) } };
}
