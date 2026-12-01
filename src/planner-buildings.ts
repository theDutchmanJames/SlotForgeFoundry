// @ts-nocheck
// Buildings in a layout: a building from the Library placed beside the track.
// A layout keeps each one whole (its settings, name and place), so a layout
// file is complete on its own. Its place is the middle of its base and the
// way it faces: its front, with the garage door, looks along -y turned by a.
// Dropped near the track it snaps with its front along the outside of the
// border, so the doorstep meets the road.
import polygonClipping from 'polygon-clipping';
import { connectedOutline, sectionPositions, sectionRect, sectionWalls } from './geometry/connected-building.ts';
import { footprintOffset, footprintRings, footprintWalls } from './geometry/footprint-building.ts';
import { ACCESS, KIT, RELIEF, STAND as LEGS, dividers, garageDoors, standFeet, storeyStack, validateBuilding } from './geometry/building.ts';
import { propFootprint } from './geometry/props.ts';
import { STAND, standDepth, standExtent } from './geometry/grandstand.ts';
import { GANTRY, footOf, gantryFeet, gantrySize, legOf } from './geometry/gantry.ts';
import { marshalFootprint } from './geometry/marshal-post.ts';
import { flagFootprint } from './geometry/flag-post.ts';
import { billboardFootprint } from './geometry/billboard.ts';
import { canopyFootprint } from './geometry/canopy.ts';
import { stageFootprint } from './geometry/stage.ts';
import { switchbackFootprint } from './geometry/switchback.ts';
import { benchFootprint } from './geometry/bench.ts';
import { RALLY_KINDS } from './geometry/rally-kinds.ts';
import { propsFootprint } from './geometry/props-kit.ts';
import { FIT, fitFootprint } from './geometry/fit-test.ts';
import { tyreFeet, tyreFootprint, tyreHeadroom } from './geometry/tyre-bridge.ts';
import { containerCraneSpan } from './geometry/container-crane.ts';
import { picnicFootprint } from './geometry/picnic.ts';
import { platformFootprint } from './geometry/viewing-platform.ts';
import { WALKWAY, WALKWAY_LIMITS, walkwayFeet, walkwayFootprint } from './geometry/walkway.ts';
import { BAYS } from './geometry/pit-bays.ts';
import { PIT } from './geometry/pit-module.ts';
import { buildingPaint, checkColours } from './building-colours.ts';

export const MAX_BUILDINGS = 100;
export const SNAP = 40; // a building snaps to an edge this close to its front, in mm
export const GAP = 1; // and stands this far from it
const ENTRY_KEYS = ['id', 'name', 'libraryId', 'building', 'colours', 'pose', 'bay', 'over'];

/** The buildings of a layout as kept: each checked, or an error. */
export function validateBuildings(list) {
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
      validateBuilding(e.building);
    } catch (err) {
      throw Error('The building ' + e.name + ' in the layout file cannot be used: ' + err.message);
    }
    ids.add(e.id);
  }
}

/** A building ready to place, from one saved in the Library. */
export function layoutBuilding(saved, pose, id) {
  return { id, name: saved.name, ...(saved.id && { libraryId: saved.id }), building: validateBuilding(saved.building), ...(saved.colours && { colours: checkColours(saved.colours) }), pose };
}

const rect = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const boxRect = (rs) => [Math.min(...rs.map((r) => r[0])), Math.min(...rs.map((r) => r[1])), Math.max(...rs.map((r) => r[2])), Math.max(...rs.map((r) => r[3]))];
// A rectangle against a wall of a storey W × D: from u0 to u1 along it (from
// its left end as you look at it), from n0 to n1 out from its face.
function wallRect(wall, W, D, u0, u1, n0, n1) {
  const r = wall === 'front' ? [u0, -n0, u1, -n1] : wall === 'back' ? [W - u0, D + n0, W - u1, D + n1] : wall === 'left' ? [-n0, D - u0, -n1, D - u1] : [W + n0, u0, W + n1, u1];
  return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
}
// The way up the outside of a garage, as the kit builds it: the storey whose
// wall it stands against, how high it climbs and how far out it stands.
function accessPlace(b) {
  const all = [b, ...b.upper],
    stack = storeyStack(b);
  const H = b.standType === 'none' ? 0 : b.standHeight,
    w = b.accessWall;
  if (b.accessTo === 'base') return { against: stack[0], rise: H + b.baseHeight, out: 0 };
  if (b.accessTo === 'roof') {
    const top = stack.at(-1);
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
export function garageExtras(b) {
  const steps = [],
    stand = [];
  const ground = storeyStack(b)[0];
  for (const o of ground.openings) {
    if (!o.step) continue;
    const [reach, wider] = KIT.step;
    const [x0, y0, x1, y1] = wallRect(o.wall, ground.width, ground.depth, o.at - o.width / 2 - wider, o.at + o.width / 2 + wider, KIT.ledge, KIT.ledge + reach);
    steps.push([x0 + ground.ox, y0 + ground.oy, x1 + ground.ox, y1 + ground.oy]);
  }
  const way = [];
  if (b.access !== 'none') {
    const { against: s, rise, out } = accessPlace(b);
    const relief = s.relief.plinth || s.relief.cornice || s.relief.pilasters ? RELIEF.depth : 0;
    const off = Math.max(KIT.ledge, out, relief) + 0.2;
    let r;
    if (b.access === 'ladder') {
      // Leaning on the wall, its foot out on the table: its thickness there across the slope.
      const Q = ACCESS.ladder,
        a = (Q.angle * Math.PI) / 180;
      r = wallRect(b.accessWall, s.width, s.depth, b.accessAt - Q.width / 2, b.accessAt + Q.width / 2, off, off + rise / Math.tan(a) + Q.thick / Math.sin(a));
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
      return [p.x, p.y, p.x + fw, p.y + fd];
    });
  // A stand's foot plates, out past the hollow of the base.
  const pad = LEGS.foot[1];
  const lo = -KIT.ledge + KIT.shell + b.play;
  if (b.standType === 'legs') stand.push(...standFeet(b));
  if (b.standType === 'frames') stand.push([lo - pad, lo - pad, b.width - lo + pad, b.depth - lo + pad]);
  if (b.standType === 'tower' || b.standType === 'column') {
    const r = (b.standType === 'tower' ? b.standSize : b.standSize * (1 + b.standTaper / 100)) / 2 + pad;
    stand.push([b.width / 2 - r, b.depth / 2 - r, b.width / 2 + r, b.depth / 2 + r]);
  }
  return { steps, way, props, stand };
}
// A garage on the table: its base plate with the ledge, and all that stands beside it.
function garageRects(b) {
  const m = KIT.ledge,
    { steps, way, props, stand } = garageExtras(b);
  return [[-m, -m, b.width + m, b.depth + m], ...steps, ...way, ...props, ...stand];
}
/**
 * The shape of a building on the table, in its own coordinates (as its
 * parts are built): its outline, the box round it, and its front, the middle
 * of the side that faces the track and the way it faces. A garage's front
 * has its doors; a grandstand's, its parapet. A curved grandstand stands
 * round the middle of its curve, its front an arc.
 */
export function shapeOf(b) {
  // mid: the point it turns round, where that is not the middle of its outline.
  let outline, front, mid;
  if (b.kind === 'sections') {
    outline = connectedOutline(b, 3);
    const edges = outline.map((p,i) => [p,outline[(i+1)%outline.length]]).filter(([a,c]) => Math.abs(a[1]-c[1])<1e-7);
    const [a,c] = edges.sort((a,c) => a[0][1]-c[0][1])[0];
    front = { p: [(a[0]+c[0])/2,a[1]], f: [0,-1] };
  } else if (b.kind === 'footprint') {
    outline = footprintOffset(b, 3);
    front = { p: [b.width / 2, -3], f: [0, -1] };
  } else if (b.kind === 'gantry') {
    // Over the track: it has no front to stand against the track with.
    const [w, d] = gantrySize(b);
    outline = rect(0, 0, w, d);
    front = null;
  } else if (b.kind === 'pitmodule') {
    // On the table it stands on its bays and the end panel; the balcony and
    // the visor reach out over the pit lane above the cars.
    outline = rect(0, 0, b.bays * b.bayWidth + PIT.shell, b.depth);
    front = { p: [(b.bays * b.bayWidth) / 2, 0], f: [0, -1] };
  } else if (b.kind === 'pitbays') {
    // On the table it stands on its bays and the end panel, its pillars out
    // in front of them; the frames and balconies reach out over the lane.
    const w = b.types.length * b.bayWidth + BAYS.side,
      y0 = b.pillars ? -BAYS.pillar : 0;
    outline = rect(0, y0, w, b.depth);
    front = { p: [(b.types.length * b.bayWidth) / 2, y0], f: [0, -1] };
    // It turns round the middle of its bays, as it always has: a layout keeps it in place.
    mid = [w / 2, b.depth / 2];
  } else if (b.kind === 'walkway') {
    // Between two buildings: it is placed by hand, its front side along x.
    const [x0, y0, x1, y1] = walkwayFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [b.length / 2, y0], f: [0, -1] };
  } else if (b.kind === 'platform') {
    // Its deck and the staircase beside it; the front of the deck faces the track.
    const [x0, y0, x1, y1] = platformFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [b.width / 2, 0], f: [0, -1] };
  } else if (b.kind === 'picnic') {
    // The row along the track, a seat towards it.
    const [x0, y0, x1, y1] = picnicFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'tyrebridge') {
    // Across the track: its arch along x, the track running under it along y.
    const [x0, y0, x1, y1] = tyreFootprint(b);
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
    const [x0, y0, x1, y1] = propsFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (Object.hasOwn(RALLY_KINDS, b.kind ?? '')) {
    // A rally kind out to all it has on the table, its front (the road) at its low y.
    const [x0, y0, x1, y1] = RALLY_KINDS[b.kind].footprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'bench') {
    // The row along the track, the seats' fronts towards it.
    const [x0, y0, x1, y1] = benchFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'switchback') {
    // The flights side by side, the wall it stands against at the back.
    const [x0, y0, x1, y1] = switchbackFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'canopy' || b.kind === 'stage') {
    // A canopy out to its roof or slab, its front towards the track; a stage with its ramps and backdrop.
    const [x0, y0, x1, y1] = b.kind === 'canopy' ? canopyFootprint(b) : stageFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [(x0 + x1) / 2, y0], f: [0, -1] };
  } else if (b.kind === 'billboard') {
    // The board along its front, its struts behind it.
    const [x0, y0, x1, y1] = billboardFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [b.length / 2, y0], f: [0, -1] };
  } else if (b.kind === 'flagpost') {
    // The steps between their cheeks, the front rail towards the track.
    const [x0, y0, x1, y1] = flagFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [b.width / 2, y0], f: [0, -1] };
  } else if (b.kind === 'marshalpost') {
    // On its base plate, or on the ground on its floor; the cabin faces the track.
    const [x0, y0, x1, y1] = marshalFootprint(b);
    outline = rect(x0, y0, x1, y1);
    front = { p: [b.width / 2, y0], f: [0, -1] };
  } else if (b.kind === 'grandstand') {
    const D = standDepth(b),
      ahead = b.roof === 'canopy' ? STAND.reach : 0;
    if (!b.curve) {
      // With its staircases beside it, its back railing and the panel closing its far end.
      const [x0, y0, x1, y1] = standExtent(b);
      outline = rect(x0, y0, Math.max(x1, b.length + STAND.shell), y1);
      front = { p: [b.length / 2, y0], f: [0, -1] };
      // It turns round the middle of the stand without the end panel, as it always has.
      mid = [(x0 + x1) / 2, (y0 + y1) / 2];
    } else {
      const { radius: R, angle, facing } = b.curve;
      const A = (angle * Math.PI) / 180,
        inward = facing === 'in';
      const near = inward ? R - ahead : R + ahead,
        far = inward ? R + D : R - D;
      const steps = Math.max(4, Math.ceil(angle / 3));
      // On to the far side of the end panel, round the curve beyond its end.
      const E = A + STAND.shell / R;
      const arc = (r, to) => Array.from({ length: steps + 1 }, (_, k) => [r * Math.cos((to * k) / steps), r * Math.sin((to * k) / steps)]);
      // Its chords round the arcs, not cutting across them: the outer arc's
      // points out by the sag of a chord, the inner one's in by as much.
      const sag = Math.cos(E / steps / 2);
      outline = [...arc(near > far ? near / sag : near * sag, E), ...arc(far > near ? far / sag : far * sag, E).reverse()];
      const half = [Math.cos(A / 2), Math.sin(A / 2)];
      front = { p: [near * half[0], near * half[1]], f: inward ? [-half[0], -half[1]] : half };
      // It turns round the middle of the curve without the end panel, as it always has.
      const old = [...arc(near, A), ...arc(far, A)],
        [l, t, r, u] = boxRect(old.map(([x, y]) => [x, y, x, y]));
      mid = [(l + r) / 2, (t + u) / 2];
    }
  } else {
    // Its base with the ledge; what stands beside it on the table (door steps,
    // the way up, props, a stand's feet) is in its pieces (baseParts), which
    // keep off the track. Its front is the frontmost of the base, the steps
    // and the way up: a prop on the table does not push it back from the track.
    const m = KIT.ledge,
      { steps, way } = garageExtras(b);
    outline = rect(-m, -m, b.width + m, b.depth + m);
    front = { p: [b.width / 2, Math.min(-m, ...[...steps, ...way].map((r) => r[1]))], f: [0, -1] };
    // It turns round the middle of its walls, whatever stands beside it.
    mid = [b.width / 2, b.depth / 2];
  }
  const xs = outline.map(([x]) => x),
    ys = outline.map(([, y]) => y);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return { outline, box, centre: mid ?? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], front };
}
/** A point of the building, in its own coordinates, on the plan: turned by a round its middle. */
export function toPlan({ building: b, pose }, [x, y]) {
  const [cx, cy] = b.kind !== 'garage' ? shapeOf(b).centre : [b.width / 2, b.depth / 2];
  const u = x - cx,
    v = y - cy,
    c = Math.cos(pose.a),
    s = Math.sin(pose.a);
  return [pose.x + c * u - s * v, pose.y + s * u + c * v];
}
/** The building on the table, on the plan: a garage's base with its ledge, a grandstand's outline. */
export function footprint(entry) {
  return shapeOf(entry.building).outline.map((p) => toPlan(entry, p));
}
/** What the plan draws: the base, each storey, its dividing walls, and the garage doors in the front wall. */
export function planShapes(entry) {
  const b = validateBuilding(entry.building);
  if (b.kind === 'sections') {
    const sections = sectionPositions(b), doors = sections.flatMap(s => s.openings.filter(o => o.type === 'door').map(o => {
      const w = sectionWalls(s).find(w => w.id === o.wall);
      return [o.at-o.width/2,o.at+o.width/2].map(at => toPlan(entry,[w.a[0]+w.dir[0]*at,w.a[1]+w.dir[1]*at]));
    }));
    return { base: footprint(entry), storeys: sections.map(s => sectionRect(s).map(p => toPlan(entry,p))), dividers: [], doors };
  }
  if (b.kind === 'footprint') {
    const walls = footprintWalls(b);
    const doors = b.openings.filter(o => o.type === 'door').map(o => {
      const w = walls.find(w => w.id === o.wall);
      return [o.at - o.width / 2, o.at + o.width / 2].map(at => toPlan(entry, [w.a[0] + w.dir[0] * at, w.a[1] + w.dir[1] * at]));
    });
    return { base: footprint(entry), storeys: footprintRings(b).map((r) => r.map((p) => toPlan(entry, p))), dividers: [], doors };
  }
  if (b.kind === 'gantry') {
    // Its feet, and the beam or the walkway across.
    const [w, d] = gantrySize(b);
    const across = [[0, d / 2], [w, d / 2]].map((p) => toPlan(entry, p));
    return { base: footprint(entry), storeys: gantryFeet(b).map(([x0, y0, x1, y1]) => rect(x0, y0, x1, y1).map((p) => toPlan(entry, p))), dividers: [across], doors: [] };
  }
  if (b.kind === 'pitmodule') {
    // Its bays, a line between each two, and the doors in their reveals.
    const joins = Array.from({ length: b.bays - 1 }, (_, i) => [[(i + 1) * b.bayWidth, 0], [(i + 1) * b.bayWidth, b.depth]].map((p) => toPlan(entry, p)));
    const doors = Array.from({ length: b.bays }, (_, i) => {
      const cx = (i + 0.5) * b.bayWidth;
      return [toPlan(entry, [cx - b.doorWidth / 2, b.recess]), toPlan(entry, [cx + b.doorWidth / 2, b.recess])];
    });
    return { base: footprint(entry), storeys: [], dividers: joins, doors };
  }
  if (b.kind === 'pitbays') {
    // Its bays, a line between each two, and the doors.
    const joins = Array.from({ length: b.types.length - 1 }, (_, i) => [[(i + 1) * b.bayWidth, 0], [(i + 1) * b.bayWidth, b.depth]].map((p) => toPlan(entry, p)));
    const doors = b.types.map((_, i) => {
      const cx = i * b.bayWidth + (b.bayWidth + BAYS.side) / 2;
      return [toPlan(entry, [cx - b.doorWidth / 2, b.recess]), toPlan(entry, [cx + b.doorWidth / 2, b.recess])];
    });
    return { base: footprint(entry), storeys: [], dividers: joins, doors };
  }
  if (b.kind === 'walkway') {
    // Its deck, a line along each side.
    const side = (y) => [[0, y], [b.length, y]].map((p) => toPlan(entry, p));
    return { base: footprint(entry), storeys: [], dividers: [side(0), side(b.width)], doors: [] };
  }
  if (b.kind === 'platform') {
    // The deck over its frames.
    return { base: footprint(entry), storeys: [rect(0, 0, b.width, b.depth).map((p) => toPlan(entry, p))], dividers: [], doors: [] };
  }
  if (['flagpost', 'billboard', 'switchback', 'bench', 'tyrebridge', 'picnic', 'props', 'fittest', 'canopy', 'stage', ...Object.keys(RALLY_KINDS)].includes(b.kind)) return { base: footprint(entry), storeys: [], dividers: [], doors: [] };
  if (b.kind === 'marshalpost') {
    // Its base, and the cabin on it.
    return { base: footprint(entry), storeys: [rect(0, 0, b.width, b.depth).map((p) => toPlan(entry, p))], dividers: [], doors: [] };
  }
  if (b.kind === 'grandstand') {
    // Its rows, as lines along it.
    const rows = Array.from({ length: b.rows - 1 }, (_, i) => STAND.shell + (i + 1) * b.rowDepth);
    const line = (y) => {
      if (!b.curve) return [[0, y], [b.length, y]];
      const { radius: R, angle, facing } = b.curve;
      const r = facing === 'in' ? R + y : R - y,
        A = (angle * Math.PI) / 180;
      return Array.from({ length: 13 }, (_, k) => [r * Math.cos((A * k) / 12), r * Math.sin((A * k) / 12)]);
    };
    return { base: footprint(entry), storeys: [], dividers: rows.map((y) => line(y).map((p) => toPlan(entry, p))), doors: [] };
  }
  return {
    base: footprint(entry),
    storeys: storeyStack(b).map((s) => rect(s.ox, s.oy, s.ox + s.width, s.oy + s.depth).map((p) => toPlan(entry, p))),
    dividers: dividers(b).map((at) =>
      (b.rooms.along === 'width' ? [[at, 0], [at, b.depth]] : [[0, at], [b.width, at]]).map((p) => toPlan(entry, p)),
    ),
    doors: garageDoors(b).map((d) => [toPlan(entry, [d.x, 0]), toPlan(entry, [d.x + d.width, 0])]),
  };
}

/** The parts of a building (as the Buildings page gets them) where it stands in the layout. */
export function placeParts(parts, entry) {
  // Each part in the building's colours (by material when it has none), for the 3D view.
  const paint = buildingPaint(entry.colours, parts);
  return parts.map((p) => {
    const positions = new Float32Array(p.positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y] = toPlan(entry, [p.positions[i], p.positions[i + 1]]);
      positions[i] = x;
      positions[i + 1] = y;
      positions[i + 2] = p.positions[i + 2];
    }
    return { ...p, id: entry.id + '/' + p.id, positions, bounds: undefined, tint: paint(p) };
  });
}

const boxOf = (loop) =>
  loop.reduce(([l, b, r, t], [x, y]) => [Math.min(l, x), Math.min(b, y), Math.max(r, x), Math.max(t, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const area = (multi) =>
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
export function spanOf(b) {
  if (b.kind === 'gantry') {
    // A lattice or timber beam's board is centred on the girders: deeper than them, it hangs below.
    const open = b.members !== 'solid' && b.type !== 'bridge' && b.board ? GANTRY[b.members] : null;
    const drop = open ? Math.max(0, (Math.max(b.boardHeight, open.girder[0] - 4) - open.girder[0]) / 2) : 0;
    return { feet: gantryFeet(b), under: () => b.clearance - drop, zones: [] };
  }
  if (b.kind === 'garage' && b.standType === 'legs') {
    // On the table: the feet, the way up, the props. Knee braces reach out
    // from each leg below the base, lowest where they leave its foot.
    const { way, props } = garageExtras(b);
    const feet = standFeet(b),
      zones = [];
    if (b.standBraces) {
      const S = b.standSize,
        { reach, angle, thick } = LEGS.knee,
        a = (angle * Math.PI) / 180,
        tan = Math.tan(a);
      const rise = reach * tan,
        k = (S * thick) / 2,
        d = k / Math.cos(a),
        s0 = S / 2 - 0.3,
        low = b.standHeight + b.baseHeight - KIT.deck - rise - d,
        end = s0 + (rise + d) / tan,
        r = S / 2 + LEGS.foot[1];
      for (const [x0, y0, x1, y1] of feet) {
        const cx = (x0 + x1) / 2,
          cy = (y0 + y1) / 2,
          sx = cx < b.width / 2 ? 1 : -1,
          sy = cy < b.depth / 2 ? 1 : -1;
        if (end <= r) continue;
        const along = (u0, u1) => [Math.min(u0, u1), Math.max(u0, u1)];
        const [ax0, ax1] = along(cx + sx * r, cx + sx * end),
          [ay0, ay1] = along(cy + sy * r, cy + sy * end);
        zones.push({ rect: [ax0, cy - k, ax1, cy + k], under: (x) => low + (Math.abs(x - cx) - s0) * tan });
        zones.push({ rect: [cx - k, ay0, cx + k, ay1], under: (x, y) => low + (Math.abs(y - cy) - s0) * tan });
      }
    }
    return { feet: [...feet, ...way, ...props], under: () => b.standHeight, zones };
  }
  if (b.kind === 'tyrebridge') return { feet: tyreFeet(b), under: (x) => tyreHeadroom(b, x), zones: [] };
  if (b.kind === 'containercrane') return containerCraneSpan(b);
  if (b.kind === 'walkway') {
    // A tower is a building: its base plate reaches out past its walls.
    const m = KIT.ledge,
      feet = walkwayFeet(b).map(([x0, y0, x1, y1]) => (b.towers ? [x0 - m, y0 - m, x1 + m, y1 + m] : [x0, y0, x1, y1]));
    return { feet, under: () => b.clearance - WALKWAY.deck, zones: [] };
  }
  return null;
}
/**
 * The headroom over the track under something that spans it: the lowest of
 * its underside over the track, the highest road under it (roadOf(row), above
 * the table), and the room between. Null when it is not over the track.
 */
export function headroomOver(entry, rows, roadOf) {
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
export function baseParts(entry) {
  const b = entry.building,
    m = KIT.ledge;
  // A gantry meets the table only where its feet stand: its beam spans the track.
  if (b.kind === 'gantry') return gantryFeet(b).map(([x0, y0, x1, y1]) => rect(x0, y0, x1, y1).map((p) => toPlan(entry, p)));
  const span = spanOf(b);
  if (span) return pieces(entry, span.feet);
  if (b.kind !== 'garage') return [footprint(entry)];
  if (!b.lane) {
    const rects = garageRects(b);
    return rects.length === 1 ? [footprint(entry)] : pieces(entry, rects);
  }
  const half = b.lane.width / 2 + KIT.lanePlay,
    end = b.depth - KIT.wall - (b.play ?? KIT.play);
  const { steps, way, props, stand } = garageExtras(b);
  return pieces(entry, [[-m, -m, b.width / 2 - half, b.depth + m], [b.width / 2 + half, -m, b.width + m, b.depth + m], [b.width / 2 - half, end, b.width / 2 + half, b.depth + m], ...steps, ...way, ...props, ...stand]);
}
// Rectangles in a building's own coordinates, joined where they meet, on the plan: each piece's outline.
function pieces(entry, rects) {
  if (!rects.length) return [];
  return polygonClipping.union(...rects.map(([x0, y0, x1, y1]) => [rect(x0, y0, x1, y1)])).map(([outer]) => outer.slice(0, -1).map((p) => toPlan(entry, p)));
}
/** How much of the track (its outlines) lies under the building's base, in mm². */
export function overlap(entry, loops) {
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
function inside([x, y], loop) {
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
export function snapPose(entry, loops, radius = SNAP) {
  const b = entry.building;
  // A gantry is put over a straight, not against the track.
  if (b.kind === 'gantry') return null;
  const shape = shapeOf(b),
    { p: fp, f } = shape.front;
  const front = toPlan(entry, fp);
  const near = [];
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
    // A curved grandstand's ends reach forward of the middle of its front: it may have to stand back that far.
    const sag = b.kind === 'grandstand' && b.curve ? b.curve.radius * (1 - Math.cos((b.curve.angle * Math.PI) / 360)) : 0;
    // A garage's props on the table out in front of it: it stands back as far as one of them is on the track.
    const ahead = b.kind === 'garage' ? Math.max(0, ...garageExtras(b).props.map((r) => fp[1] - r[1])) : 0;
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
export function nearestRow(entry, rows) {
  const shape = shapeOf(entry.building);
  if (!shape.front) return null;
  const front = toPlan(entry, shape.front.p);
  let best = null;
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
export function bayEnd(end, polys) {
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
 * road. Its other settings stay as they were.
 */
export function pitGarage(building, width, roadHeight, most = Infinity) {
  const b = validateBuilding(building);
  const lane = { width: Math.round(width * 10) / 10 };
  const doorWidth = Math.max(b.doorWidth, Math.ceil(lane.width + 2 * KIT.laneClear));
  const least = doorWidth + 2 * (KIT.wall + KIT.frame);
  if (least > most)
    throw Error('The pit bays are too close together for a garage over each: a garage needs ' + Math.ceil(least) + ' mm and there is ' + Math.floor(most) + ' mm between two bays. Space the bays further apart.');
  return validateBuilding({
    ...b,
    lane,
    rooms: null,
    door: 'open',
    doorWidth,
    width: Math.min(Math.max(b.width, least), Math.floor(most)),
    baseHeight: Math.round(roadHeight * 100) / 100,
    cuts: {},
  });
}

/** Where a garage stands over a bay: the track along its middle, its back wall just beyond the end stop. */
export function bayPose(building, { at, dir }) {
  const reach = building.depth / 2 - KIT.wall - GAP;
  return { x: at[0] - dir[0] * reach, y: at[1] - dir[1] * reach, a: Math.atan2(-dir[0], dir[1]) };
}

/**
 * How much room each bay has across for a garage, its walls' width: the
 * distance to the nearest bay beside it, less GAP and the ledge of its base
 * and its neighbour's (half the room each side, each base out past its walls).
 */
export function bayRoom(ends, depth) {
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
export function straightAcross(a, b, polys) {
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
export function overGantry(building, width) {
  const feet = building.type === 'bridge' ? 0 : footOf({ ...building, type: 'start' }) - legOf(building);
  return validateBuilding({ ...building, span: Math.round((width + 2 * OVER_CLEAR + feet) * 10) / 10 });
}
/**
 * Where a gantry stands over a straight: across it, the middle of its span
 * on the middle of the road; a half gantry with its leg beside the road and
 * its beam reaching out over it.
 */
export function overPose(building, { at, across }) {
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
export function joinLevels(b) {
  if (b.kind !== 'garage') return [];
  const stack = storeyStack(b);
  const H = b.standType === 'none' ? 0 : b.standHeight;
  const out = [];
  if (H) out.push({ label: 'the base', z: H + b.baseHeight, storey: stack[0] });
  for (const s of stack.slice(1)) out.push({ label: 'storey ' + s.n, z: H + s.floor, storey: s });
  return out;
}
// Into the building's own coordinates from the plan: the inverse of toPlan.
function fromPlan({ building: b, pose }, [x, y]) {
  const [cx, cy] = b.kind !== 'garage' ? shapeOf(b).centre : [b.width / 2, b.depth / 2];
  const u = x - pose.x,
    v = y - pose.y,
    c = Math.cos(pose.a),
    s = Math.sin(pose.a);
  return [cx + c * u + s * v, cy - s * u + c * v];
}
// Where a ray from p (inside the storey) along d leaves the storey's walls, on the plan.
function leaves(entry, s, p, d) {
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
export function joinOptions(entries) {
  const homes = entries.filter((e) => !e.over && !e.bay && e.building.kind === 'garage');
  const out = [];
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
export function joinWalkway(walk, A, B, z) {
  const at = (entry) => joinLevels(entry.building).find((l) => Math.abs(l.z - z) < 0.5);
  const la = at(A),
    lb = at(B);
  if (!la || !lb) throw Error('Both buildings need a floor ' + Math.round(z * 10) / 10 + ' mm up to join.');
  const mid = (entry, s) => toPlan(entry, [s.ox + s.width / 2, s.oy + s.depth / 2]);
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
