import { plannerStrip } from '../planner-strip.ts';
import { SolidWorkshop as Shop, addSlot, braidRecess, braidSections, left, makePart, move, shell, unit } from './solids.ts';
import { laneTools, measuredLane } from './import-track.ts';
import { M2, buildPitTurnout, pitActuatorSpec } from './pit-turnout.ts';
import { buildTurnout, printsTopDown, sliderSolid } from './turnout-piece.ts';
import { inlineMotorTray } from './pit-motor-mount.ts';
import { pitDriveLayout } from './pit-drive.ts';
import { checkPitBorderHardware } from './pit-border-linkage.ts';
import { pitWhiteLines } from './pit-white-line.ts';
import { grooveClearOfDovetails } from './paint-guides.ts';
import { centreLinePaint } from './road-centre-line.ts';
import { ribRun } from './reinforcement.ts';
import { WHITE_LINE_COLOR } from './kerbstones.ts';
import { addBorderEndJoints, addRoadJoints } from './track-joints.ts';
import { attachBraidFeeds } from './braid-feeds.ts';
import { activeJointMode, countedJoint } from './placements.ts';
import { bendPoint, centreLength, densify, laneChangeBraids, laneChangeLayout, laneChangePrintPath, laneChangeSensors, unrolled } from './lane-change.ts';
import { borderWidth } from './border-profile.ts';
import {
  cutPitBraidFeeds,
  pitBraidSections,
} from './pit-braids.ts';
import {
  diamondLayout,
  diamondJumperSize,
  offsets,
  bandPolygon,
  pitOnRoad,
  pitOpenEnds,
  pitSensors,
  jokerInfields,
  jokerKeep,
  JOKER_INFIELD_PLATE,
  pointOnAxis,
  specialJunctionPlan,
  validateSpecialJunction,
} from './special-junction-layout.ts';
import type { SimplePolygon } from 'manifold-3d';
import type { CrossSection, Manifold, Vec2 } from '../types.ts';
import type { SolidWorkshop, WorkPart } from './solids.ts';
import type { JointWorkshop } from './fork-clip.ts';
import type { JointGuide } from './joints.ts';
import type { JointPiece } from './track-joints.ts';
import type { LooseHardware } from './fork-clip.ts';
import type { BorderSide } from './placements.ts';
import type { RibRun } from './reinforcement.ts';
import type { BuiltPart, LaneTool, TrackGenerate } from './import-track.ts';
import type { JunctionPiece, PitFork, PitPrintPath } from './special-junction-paths.ts';

/** A road or border of a special junction while it is built, with what the junction adds to it. */
export type JunctionPart = WorkPart &
  BuiltPart & {
    roadPocketStock?: Vec2[][];
    jointGuides?: JointGuide[];
    drawKeyGuards?: Manifold[];
    paintSections?: { color: string; section: CrossSection }[];
    grooveSections?: CrossSection[];
    pitGrooveGuide?: SimplePolygon[];
    adjustedLaneSleeves?: CrossSection;
    plannerStrip?: unknown;
    ribRuns?: RibRun[];
    centreLinePaint?: CrossSection;
    laneKeepout?: CrossSection;
  };
/** A loose part of a special junction: a clip, keeper, slider or turnout. */
export type LoosePart = BuiltPart & { solid: Manifold };
/** A diamond as diamondLayout() lays it out. */
type DiamondModel = ReturnType<typeof diamondLayout>;
/** The lists of a part that mergeRoad() joins, by name. */
type PartLists = Record<string, unknown[] | undefined>;
/** One end of a diamond arm's border at a corner of the crossing. */
interface BorderCorner {
  part: JunctionPart;
  corner: Vec2;
  edge: Vec2;
  side: BorderSide;
  w: number;
  length: number;
}

export { specialJunctionPlan, validateSpecialJunction };
const between = (lo: number, hi: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
const lerp = (a: Vec2, b: Vec2, t: number) => a.map((v, i) => v + t * (b[i] - v)) as Vec2;
const direction = (a: Vec2, b: Vec2) => unit([b[0] - a[0], b[1] - a[1]]);
const closedDisc = (p: Vec2, r: number) =>
  between(0, 2 * Math.PI, 36)
    .slice(0, -1)
    .map((a): Vec2 => [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)]);
const union2 = (work: SolidWorkshop, areas: CrossSection[]) => work.own(work.wasm.CrossSection.union(areas));
function axisBox(work: SolidWorkshop, axis: Vec2, x0: number, x1: number, y0: number, y1: number) {
  return work.section([
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ].map(([x, y]) => pointOnAxis(axis, x, y)),
  ]);
}
function renameHardware(list: { id: string; parentClipId?: string }[], prefix: string) {
  for (const item of list) {
    item.id = prefix + item.id;
    if (item.parentClipId) item.parentClipId = prefix + item.parentClipId;
  }
}

function splitPitRoads(work: JointWorkshop, p: JunctionPiece, path: PitPrintPath, pieces: JunctionPart[], loose: LoosePart[]) {
  if (p.segments === 1 || p.lanes < 2) return pieces;
  const slots = offsets(p),
    central = Math.floor((slots.length - 1) / 2);
  const median = (slots[central] + slots[central + 1]) / 2;
  const result: JunctionPart[] = [];
  let segment = 0;
  for (const part of pieces) {
    if (part.role !== 'road') {
      result.push(part);
      continue;
    }
    const x0 = (path.cuts[segment] - 0.5) * p.length,
      x1 = (path.cuts[segment + 1] - 0.5) * p.length;
    const box = part.section.bounds();
    const sections = [
      axisBox(work, [1, 0], x0 - 0.05, x1 + 0.05, box.min[1] - 1, median),
      axisBox(work, [1, 0], x0 - 0.05, x1 + 0.05, median, box.max[1] + 1),
    ];
    if (p.hollow) {
      const web = axisBox(
        work,
        [1, 0],
        x0 - 0.05,
        x1 + 0.05,
        median - p.wall,
        median + p.wall,
      );
      part.additions.push(
        work.prism(work.own(web.intersect(part.section)), 0, p.height),
      );
    }
    const body = work.cut(work.union(part.additions), part.cuts);
    const halves = sections.map((section, i) => {
      const sign = i === 0 ? -1 : 1;
      const half = {
        ...part,
        id: 'road-' + (2 * segment + i + 1),
        name:
          'Pit ' + (i === 0 ? 'right' : 'left') + ' · section ' + (segment + 1),
        section: work.own(section.intersect(part.section)),
        additions: [work.own(body.trimByPlane([0, sign, 0], sign * median))],
        cuts: [...part.cuts],
        ribKeepouts: [...(part.ribKeepouts ?? [])],
        roadPocketStock: [...(part.roadPocketStock ?? [])],
        jointGuides: (part.jointGuides ?? []).filter(
          (g) => sign * (g.point[1] - median) >= 0,
        ),
      };
      return half;
    });
    // The median runs perpendicular to the road seams. Calculate its own row
    // across the available span; signed offsets from a road end do not apply.
    if (p.joint !== 'none') {
      const avg = (x1 + x0) / 2,
        span = x1 - x0;
      const counted = countedJoint({ ...p, placements: undefined }, 'seam', undefined, p.joint);
      const mode = counted ? p.joint : p.joint === 'tabs' ? 'tabs' : 'clips';
      const join: JointPiece = {
        ...p,
        width: span,
        segments: 2,
        kind: 'straight',
        joint: mode,
        jointStart: 'none',
        jointEnd: 'none',
        connectorOffset: 0,
        placements: !counted && mode === 'tabs' ? { seamTabs: [0] } : {},
        mutedPlacements: [],
      };
      const lateral = {
        point: (t: number, d: number): Vec2 => [avg - d, median + (t - 0.5) * p.width],
        tangent: (): Vec2 => [0, 1],
        minLength: p.width,
        segmentLengths: [median - box.min[1], box.max[1] - median],
      };
      const hardware: LooseHardware[] = [];
      addRoadJoints(work, join, lateral, [], halves, hardware, {
        skipped: new Set([0, 2]),
      });
      renameHardware(hardware, 'median-' + (segment + 1) + '-');
      loose.push(...hardware);
    }
    result.push(...halves);
    segment++;
  }
  return result;
}

// The slider and the motor of a driven flipper, in the island between the
// main slot and the pit slot. The road gets their channel and cavity; the
// slider and the motor cradle are loose parts.
function addPitDrive(
  work: SolidWorkshop,
  p: JunctionPiece,
  drive: NonNullable<ReturnType<typeof pitDriveLayout>>,
  fork: PitFork,
  road: JunctionPart,
  guides: CrossSection,
  recess: CrossSection | null | undefined,
) {
  const { sign, base, tray } = drive;
  const across = (v: number) => base + sign * v;
  const box = ([x0, y0, x1, y1]: readonly number[]) =>
    work.section([[
      [x0, Math.min(across(y0), across(y1))], [x1, Math.min(across(y0), across(y1))],
      [x1, Math.max(across(y0), across(y1))], [x0, Math.max(across(y0), across(y1))],
    ]]);
  const channel = union2(work, drive.channels.map(box));
  const chamber = box(drive.chamber),
    slide = box(drive.slide);
  const openings = union2(work, [channel, chamber, slide]);
  const housing = work.own(openings.offset(Math.max(p.wall, tray.rim), 'Round', 2, 32));
  if (work.own(housing.subtract(road.section)).area() > 1e-4)
    throw Error(
      'The slider and its motor cross the road edge or a print seam. Use fewer road segments, a larger Pit lane offset or a smaller motor.',
    );
  const slotsAndBraid = union2(work, [guides, ...(recess ? [recess] : [])]);
  if (work.own(openings.intersect(slotsAndBraid)).area() > 1e-6)
    throw Error(
      'The slider or its motor would lie under a guide slot or its braid. Use a narrower motor, a shorter Usable stroke or a larger Pit lane offset.',
    );
  road.additions.push(work.prism(housing, 0, p.height));
  if (p.hollow && p.reinforcement) (road.ribKeepouts ??= []).push(housing);
  const pilot = work.own(
    work.wasm.Manifold.cylinder(tray.pilotHeight, M2.pilotRadius, M2.pilotRadius, 40),
  );
  road.cuts.push(
    work.prism(channel, -0.1, drive.z.channelTop),
    work.prism(chamber, -0.1, drive.z.cavityTop),
    work.prism(slide, -0.1, tray.trayTop + 0.15),
    ...drive.screws.map(([x, y]) => work.own(pilot.translate([x, across(y), tray.trayTop - 0.01]))),
  );
  const hand = fork.side === 'left' ? 'Left' : 'Right';
  const travelled = p.special.turnoutPosition === 'pit' ? drive.stroke : 0;
  // For the preview: the measured motor body, and its plunger out to the pin
  // under the slider, which moves with the selected route.
  const m = drive.motor,
    centre = [drive.motorCentre, across(drive.axis)];
  const sides = [centre[1] - m.motorWidth / 2, centre[1] + m.motorWidth / 2];
  const motorGuide = {
    side: fork.side,
    caseBounds: {
      min: [centre[0] - m.motorLength / 2, sides[0], tray.trayTop],
      max: [centre[0] + m.motorLength / 2, sides[1], tray.bodyTop],
    },
    rodPath: [
      [drive.pinHole.x + travelled, centre[1], tray.shaftZ],
      [drive.motorFront, centre[1], tray.shaftZ],
    ],
  };
  return [
    printsTopDown({
      id: 'pit-slider-' + fork.side,
      name: hand + ' pit slider',
      role: 'turnoutSlider',
      solid: work.own(sliderSolid(work, drive, sign).translate([travelled, base, 0])),
    }, work.wasm, (shop: SolidWorkshop) => sliderSolid(shop, drive, sign)),
    {
      id: 'pit-mount-' + fork.side,
      name: hand + ' pit motor cradle',
      role: 'motorMount',
      motorGuide,
      solid: work.own(
        inlineMotorTray(work, drive.motor).solid.translate([drive.motorCentre, across(drive.axis), 0]),
      ),
    },
  ];
}

function buildPit(work: JointWorkshop, p: JunctionPiece, generate: TrackGenerate<JunctionPart, LoosePart>) {
  // On a curve the pit lane is laid out straight along the centre line and
  // bent onto the arc: the flipper, its drive, the island feeds, receivers
  // and a joker's infield are made on the unrolled road and bent with it.
  // A pit exit is made as an entry and turned end for end in the same way.
  const road = pitOnRoad(p);
  const { flat, geometry, electrical, flatPath, path, curved, exit, bend, curveBend, line } = road;
  const transformed = curved || exit;
  const { lanePaths, forks } = geometry;
  const placeSolid = (solid: Manifold) => {
    const turned = exit ? work.own(solid.mirror([1, 0, 0])) : solid;
    return curved ? bendSolid(work, turned, curveBend) : turned;
  };
  const placeSection = (section: CrossSection) =>
    work.section(section.toPolygons().map((ring) => {
      const out = (curved ? densify([...ring, ring[0]], 2).slice(0, -1) : ring).map(bend);
      return exit ? out.reverse() : out;
    }));
  const L = flat.length;
  const covered = lanePaths.map((pts): Vec2[] => [
    [-L / 2 - 0.05, pts[0][1]],
    ...pts,
    [L / 2 + 0.05, pts.at(-1)![1]],
  ]);
  const tools = laneTools(work, p, { lanes: covered.map(line), outlines: [] });
  const flatTools = transformed ? laneTools(work, flat, { lanes: covered, outlines: [] }) : tools;
  const bentElectrical = transformed
    ? { ...electrical, conductors: electrical.conductors.map((rail) => ({ ...rail, polygon: line(rail.polygon), turnoutCover: line(rail.turnoutCover), points: line(rail.points) })) }
    : electrical;
  const { recess } = pitBraidSections(work, p, bentElectrical);
  const flatSections = transformed ? pitBraidSections(work, flat, electrical) : { recess, cover: pitBraidSections(work, p, electrical).cover };
  for (const lane of tools) lane[2] = null;
  tools[0][2] = recess;
  path.measuredLanes = lanePaths
    .slice(0, p.lanes)
    .map((pts) => measuredLane(line(pts)));
  const { pieces, loose } = generate(work, p, path, tools, {
    deferRoadJoints: true,
  });
  const roads = pieces.filter((part) => part.role === 'road');
  const borders = pieces.filter((part) => part.role === 'border');
  // On a curve, a stand-in for each road section on the unrolled road; on an
  // exit, on the entry it is made from, where the sections run the other way.
  const hostOf = (j: number) => (exit ? roads.length - 1 - j : j);
  const hosts: JunctionPart[] = transformed
    ? roads.map((part, i) => ({
        ...part,
        section: work.section([bandPolygon(flatPath, flatPath.cuts[hostOf(i)], flatPath.cuts[hostOf(i) + 1], -p.width / 2, p.width / 2)]),
        cuts: [], additions: [], feedCuts: [], ribKeepouts: [],
      }))
    : roads;
  cutPitBraidFeeds(work, flat, hosts, electrical);
  const sleeves = union2(
    work,
    tools.map(([, sleeve]) => sleeve),
  );
  const guides = union2(work, flatTools.map(([guide]) => guide));
  for (const part of roads) part.adjustedLaneSleeves = sleeves;
  // addRoadJoints() only adds its own clips and keepers to the list. The open
  // end of a pit entry or exit has two road ends side by side: the main
  // road's, and the pit lane's, a one-lane road of its own.
  const open = pitOpenEnds(p, path);
  if (!open) addRoadJoints(work, p, path, offsets(p), roads, loose as LooseHardware[]);
  else {
    addRoadJoints(work, p, open.mainEnd, offsets(p), roads, loose as LooseHardware[]);
    const last = open.t ? roads.length - 1 : 0;
    for (const pit of open.pits) {
      const hardware: LooseHardware[] = [];
      // Only the end section of the road carries these, so it is the one road here.
      const end = { ...pit.path, segmentLengths: [path.segmentLengths[last]] };
      // Its joints are laid out by the rule for a one-lane road: positions set
      // by hand are for the main road's ends.
      const own = { ...p, segments: 1, width: pit.width, placements: undefined, connectorOffset: 0, slotPosition: undefined };
      addRoadJoints(work, own, end, [0], [roads[last]], hardware, {
        skipped: new Set([open.t ? 0 : 1]),
      });
      renameHardware(hardware, 'pit-' + (pit.sign > 0 ? 'left' : 'right') + '-');
      loose.push(...(hardware as unknown as LoosePart[]));
    }
    // In the Track Planner: the main road's end, and the pit lane's beside it.
    if (work.planning) {
      type Port = ReturnType<typeof plannerStrip>['ports'][number] & { out?: boolean; branch?: boolean };
      const road = roads[last] as JunctionPart & { plannerStrip?: Omit<ReturnType<typeof plannerStrip>, 'ports'> & { ports: Port[] } };
      const a = path.cuts[last], b = path.cuts[last + 1], end = open.t ? 1 : 0;
      if (road.plannerStrip) {
        const ports = road.plannerStrip.ports.slice();
        ports[end] = plannerStrip(open.mainRoad, p, a, b).ports[end];
        for (const pit of open.pits)
          ports.push({ ...plannerStrip(pit.path, { ...p, lanes: 1, width: pit.width }, a, b).ports[end], out: end === 1, branch: true });
        road.plannerStrip = { ...road.plannerStrip, ports };
      }
    }
  }
  const made: LoosePart[] = [];
  for (const [i, fork] of forks.entries()) {
    const station = 0.5 + fork.heel[0] / L;
    const index = flatPath.cuts.slice(1).findIndex((t) => t >= station);
    const host = hosts[hostOf(index)];
    // With a motor, a slider in the island works a pin on the crank. Without
    // one, the crank has an eye for a pushrod that leaves at the pit side.
    const drive = p.special.motorMount
      ? pitDriveLayout(flat, fork, lanePaths[p.lanes + i])
      : null;
    if (drive) made.push(...addPitDrive(work, flat, drive, fork, host, guides, flatSections.recess));
    else if (!curved) checkPitBorderHardware(work, p, fork, loose);
    else if (!p.special.driveBelow && p.borderSide !== 'none')
      throw Error('On a curve the pushrod cannot pass under a border. Use the push-pull motor or a drive from under the baseboard, or no border.');
    if (!drive && p.special.driveBelow)
      made.push(baseboardTemplate(work, flat, fork, 'pit-template-' + fork.side, (fork.side === 'left' ? 'Left' : 'Right') + ' pit baseboard template'));
    made.push(
      ...buildPitTurnout(work, flat, fork, host, flatSections.cover, guides, curved ? [] : borders, undefined, drive ? { cam: drive.crank } : {}),
    );
  }
  for (const { point, edge } of pitSensors(flat, geometry, flatPath.cuts)) {
    const index = flatPath.cuts.slice(1).findIndex((t) => t >= 0.5 + point[0] / L);
    addSensorSeat(work, flat, hosts[hostOf(Math.max(0, index))], point, p.special.sensorSize ?? 3.2, edge);
  }
  // A joker lap's infield: lowered to a thin plate on the table, so the
  // joker lane runs as a loop of its own. The plate keeps the piece whole
  // where a print seam crosses it.
  for (const ring of jokerInfields(flat, geometry, jokerKeep(geometry, electrical))) {
    const infield = work.section([ring]);
    // A wall all round it closes a hollow road along its edge, and joins the
    // plate to the road the whole way round, not only where a rib comes down.
    const rim = work.own(work.own(infield.offset(p.wall, 'Round', 2, 48)).subtract(infield));
    for (const host of hosts) {
      const part = work.own(infield.intersect(host.section));
      if (part.isEmpty()) continue;
      host.additions.push(work.prism(part, 0, JOKER_INFIELD_PLATE));
      host.cuts.push(work.prism(part, JOKER_INFIELD_PLATE, p.height + 1));
      const wall = work.own(rim.intersect(host.section));
      if (!wall.isEmpty()) host.additions.push(work.prism(wall, 0, p.height));
    }
  }
  if (transformed) {
    hosts.forEach((host, i) => {
      const part = roads[i];
      part.cuts.push(...host.cuts.map(placeSolid));
      part.additions.push(...host.additions.map(placeSolid));
      part.feedCuts.push(...host.feedCuts.map(placeSolid));
      if (host.ribKeepouts?.length) (part.ribKeepouts ??= []).push(...host.ribKeepouts.map(placeSection));
    });
    // An exit has no flipper, so nothing loose is made on its entry.
    for (const part of made) bendPart(work, part, curveBend);
  }
  loose.push(...made);
  // A wide pit on a straight prints as two halves either side of the median;
  // on a curve each section prints whole.
  const segmented = curved ? pieces : splitPitRoads(work, p, path, pieces, loose);
  const stripes = pitWhiteLines(flat, geometry);
  if (stripes.paint.length) {
    const paint = work.section(stripes.paint.map((ring) => line([...ring, ring[0]]).slice(0, -1)));
    const roadHalves = segmented.filter(part => part.role === 'road');
    const guards = [...new Set(roadHalves.flatMap(part => part.drawKeyGuards ?? []))];
    const groove = stripes.grooves.length ? grooveClearOfDovetails(work, guards, work.section(stripes.grooves.map((ring) => line([...ring, ring[0]]).slice(0, -1)))) : null;
    // Carry a single continuous guide across all seams, including the median.
    // The mask comes from the same enlarged or repositioned joints as the STL.
    const guide = groove && guards.length ? groove.toPolygons() : undefined;
    for (const part of roadHalves) {
      part.paintSections = [...(part.paintSections ?? []), { color: WHITE_LINE_COLOR, section: paint }];
      if (groove) part.grooveSections = [...(part.grooveSections ?? []), groove];
      part.pitGrooveGuide = guide;
    }
  }
  return { pieces: segmented, loose };
}
function diamondTools(work: SolidWorkshop, p: JunctionPiece, model: DiamondModel) {
  const result: LaneTool[] = [];
  const half = p.slotWidth / 2,
    end = p.length / 2 + 0.05;
  for (const { axis, laneData } of model.roads)
    for (const { d, crossings } of laneData) {
      const band = (a: number, b: number, w: number) => axisBox(work, axis, a, b, d - w, d + w);
      const poweredBand = (lo: number, hi: number) => {
        const spans: CrossSection[] = [];
        let start = -end;
        for (const x of crossings.concat(end + model.gap)) {
          spans.push(axisBox(work, axis, start, x - model.gap, d + lo, d + hi));
          start = x + model.gap;
        }
        return union2(work, spans);
      };
      result.push([
        band(-end, end, half),
        band(-end, end, half + p.wall),
        ...braidSections(work, p, poweredBand),
      ]);
    }
  return result;
}

function crossingFeeds(work: SolidWorkshop, p: JunctionPiece, model: DiamondModel, core: JunctionPart) {
  if (!p.braidWidth) return;
  const { depth, width: wireChannel } = diamondJumperSize(p);
  const feedLength = Math.max(1.2, 2 * braidRecess(p) + 0.2);
  for (const { axis, laneData } of model.roads)
    for (const { d, crossings } of laneData) {
      const stations: number[] = [];
      for (const x of crossings) {
        const reach = model.gap + feedLength / 2;
        stations.push(
          0.5 + (x - reach) / p.length,
          0.5 + (x + reach) / p.length,
        );
        for (const sign of [-1, 1]) {
          const y =
            d + sign * (p.slotWidth / 2 + p.braidGap + p.braidWidth / 2);
          const footprint = axisBox(
            work,
            axis,
            x - reach,
            x + reach,
            y - wireChannel / 2,
            y + wireChannel / 2,
          );
          core.cuts.push(work.prism(footprint, -1, depth));
        }
      }
      const line = measuredLane(
        [-p.length / 2, p.length / 2].map((x) => pointOnAxis(axis, x, d)),
      );
      attachBraidFeeds(
        work,
        {
          ...p,
          braidFeedLane: 0,
          braidFeedSide: 'both',
          braidFeedStations: stations,
          braidFeedLength: feedLength,
        },
        [core],
        [line],
      );
    }
}

function diamondPath(p: JunctionPiece, road: DiamondModel['roads'][number]) {
  const n = Math.max(1, p.segments - 1),
    count = 2 * n + 1;
  const [lo, hi] = road.arms,
    { axis } = road;
  function point(t: number, d: number) {
    if (p.segments === 1) return pointOnAxis(axis, (t - 0.5) * p.length, d);
    const f = t * count;
    if (f <= n) return lo.path.point(f / n, d);
    if (f >= n + 1) return hi.path.point((f - n - 1) / n, d);
    return lerp(lo.path.point(1, d), hi.path.point(0, d), f - n);
  }
  const parameters = between(0, 1, p.segments === 1 ? 1 : count);
  return {
    point,
    tangent: () => axis,
    normal: (t: number) => direction(point(t, -1), point(t, 1)),
    laneOffsets: () => offsets(p),
    minLength: p.length,
    segmentLengths: parameters.slice(1).map((t, i) => {
      const a = point(parameters[i], 0),
        b = point(t, 0);
      return Math.hypot(b[0] - a[0], b[1] - a[1]);
    }),
  };
}

function mergeRoad(work: SolidWorkshop, core: JunctionPart, arm: JunctionPart) {
  core.section = work.own(core.section.add(arm.section));
  for (const key of [
    'cuts',
    'additions',
    'feedCuts',
    'drawKeyGuards',
    'jointGuides',
    'paintSections',
    'grooveSections',
    'kerbBands',
    'ribRuns',
    'ribKeepouts',
    'ribSleeves',
  ])
    if ((arm as unknown as PartLists)[key]?.length) ((core as unknown as PartLists)[key] ??= []).push(...(arm as unknown as PartLists)[key]!);
}

function buildDiamond(work: JointWorkshop, p: JunctionPiece, generate: TrackGenerate<JunctionPart, LoosePart>) {
  const model = diamondLayout(p),
    tools = diamondTools(work, p, model);
  const core: JunctionPart = makePart(
    'road-1',
    'Diamond crossing',
    'road',
    work.section([model.coreLoop]),
  );
  shell(work, core, p);
  if (work.planning) {
    const count = 2 * Math.max(1, p.segments - 1) + 1;
    const a = p.segments === 1 ? 0 : (count - 1) / (2 * count);
    const strips = model.roads.map(road => plannerStrip({
      ...diamondPath(p, road), stations: [a, 1-a],
    }, p, a, 1-a));
    core.plannerStrip = { ...strips[0], lanes: strips.flatMap(s => s.lanes), ports: strips.flatMap(s => s.ports) };
  }
  if (p.hollow && p.reinforcement) {
    const [a, b, c, d] = model.coreLoop;
    core.ribRuns = [ribRun(core.section, [[a, d], [b, c]])];
  }
  // addSlot() takes the guide, sleeve and shelf; the envelope is for spacing checks.
  for (const args of tools) addSlot(work, core, p, ...(args as unknown as [CrossSection, CrossSection, CrossSection | null]));
  crossingFeeds(work, p, model, core);
  const sleeves = union2(
    work,
    tools.map(([, sleeve]) => sleeve),
  );
  core.adjustedLaneSleeves = sleeves;
  const pieces = [core],
    loose: LoosePart[] = [],
    armGroups: JunctionPart[][][] = [];
  let roadCount = 1;
  const borderCount = { inner: 0, outer: 0 };
  // Each arm ends on the bisector of its adjoining border; a second arm never
  // lays a shoulder over the through road or on top of this arm's border.
  const junctionBorders = new Map<string, BorderCorner[]>();
  for (const [axisIndex, road] of model.roads.entries()) {
    const group: JunctionPart[][] = [];
    for (const [i, arm] of road.arms.entries()) {
      const { config, path, sign } = arm,
        id = 'arm-' + axisIndex + '-' + i + '-';
      const atCore = sign === 1 ? 0 : 1,
        endIndex = atCore * config.borderSegments;
      const source = { ...config, braidFeedSide: 'none' };
      const armTools = tools.slice(
        axisIndex * p.lanes,
        (axisIndex + 1) * p.lanes,
      );
      const generated = generate(work, source, path, armTools, {
        deferRoadJoints: true,
        plainBorderEnds: [endIndex],
      });
      renameHardware(generated.loose, id);
      loose.push(...generated.loose);
      const roads = generated.pieces.filter((part) => part.role === 'road');
      for (const r of roads) {
        r.adjustedLaneSleeves = sleeves;
        if (p.segments === 1) mergeRoad(work, core, r);
        else {
          r.id = 'road-' + ++roadCount;
          r.name = 'Diamond arm ' + (axisIndex * 2 + i + 1) + ' · ' + r.name;
          pieces.push(r);
        }
      }
      for (const part of generated.pieces.filter(
        (part) => part.role === 'border',
      )) {
        const [, side, n] = part.id.split('-') as [string, BorderSide, string];
        if (Number(n) === (atCore ? config.borderSegments : 1)) {
          const across = side === 'outer' ? 1 : -1;
          const corner = path.point(atCore, (across * p.width) / 2);
          const cornerKey = corner.map((v) => Math.round(v * 10000)).join('/');
          const w = borderWidth(config, atCore, side);
          const edge = path.point(atCore, across * (p.width / 2 + w));
          const ends = junctionBorders.get(cornerKey) ?? [];
          ends.push({
            part,
            corner,
            edge,
            side,
            w,
            length: path.edgeLength(across) / config.borderSegments,
          });
          junctionBorders.set(cornerKey, ends);
        }
        part.id = 'border-' + side + '-' + ++borderCount[side];
        part.name =
          'Diamond arm ' + (axisIndex * 2 + i + 1) + ' · ' + part.name;
        pieces.push(part);
      }
      group.push(roads);
    }
    armGroups.push(group);
  }
  if (p.braidFeedSide !== 'none') {
    const segments = pieces.filter((part) => part.role === 'road');
    for (const road of model.roads) {
      const lines = road.laneData.map(({ d }) =>
        measuredLane(
          [-p.length / 2, p.length / 2].map((x) =>
            pointOnAxis(road.axis, x, d),
          ),
        ),
      );
      const half = p.braidFeedLength / 2;
      for (const [index, lane] of road.laneData.entries()) {
        if (p.braidFeedLane && p.braidFeedLane !== index + 1) continue;
        if (
          p.braidFeedStations.some((t) =>
            lane.crossings.some(
              (x) => Math.abs((t - 0.5) * p.length - x) < model.gap + half,
            ),
          )
        )
          throw Error(
            'The braid feed enters a diamond isolation gap. Move its station along the road.',
          );
      }
      attachBraidFeeds(work, p, segments, lines);
    }
  }
  for (const [i, road] of model.roads.entries()) {
    const roadParts =
      p.segments === 1
        ? [core]
        : [...armGroups[i][0], core, ...armGroups[i][1]];
    const additions: LooseHardware[] = [];
    addRoadJoints(
      work,
      { ...p, segments: roadParts.length },
      diamondPath(p, road),
      offsets(p),
      roadParts,
      additions,
    );
    renameHardware(additions, 'axis-' + (i + 1) + '-');
    loose.push(...additions);
  }
  if (p.roadCentreLine !== 'none') {
    const stripe = union2(work, model.roads.map(({ axis }) => centreLinePaint(work, p, {
      stations: [0, 1], tangent: () => axis,
      point: (t: number, d: number) => pointOnAxis(axis, (t - 0.5) * p.length, d),
    })));
    const channels = union2(work, tools.flatMap(([guide, , , envelope]) => envelope ? [guide, envelope] : [guide]));
    for (const part of pieces.filter(part => part.role === 'road')) {
      part.centreLinePaint = stripe;
      part.laneKeepout = channels;
    }
  }
  let junction = 0;
  for (const ends of junctionBorders.values()) {
    if (ends.length !== 2) continue;
    const [a, b] = ends;
    // A removable mount seats from below, so two perpendicular shoulders can
    // print as a single elbow. End hardware then lives on its straight cuts.
    // Integral side tabs need independent slide directions on the two arms.
    if (
      !ends.some((e) =>
        ['tabs', 'both'].includes(activeJointMode(p, 'side', e.side)),
      )
    ) {
      mergeRoad(work, a.part, b.part);
      a.part.name = a.part.name.replace(' · ', ' elbow · ');
      pieces.splice(pieces.indexOf(b.part), 1);
      continue;
    }
    const modes = [a, b].map((item) => activeJointMode(p, 'end', item.side));
    const mode = modes[0];
    if (mode === 'none' || mode !== modes[1]) continue;
    const line = direction(a.corner, a.edge),
      reach = Math.min(a.w, b.w) / a.w;
    const away = left(line);
    const containsAfter = work.section([
      closedDisc(move(lerp(a.corner, a.edge, 0.5 * reach), away, 1), 0.15),
    ]);
    const dir =
      work.own(b.part.section.intersect(containsAfter)).area() > 0
        ? away
        : away.map((v) => -v) as Vec2;
    const across = a.side === 'outer' ? 1 : -1;
    const span =
      Math.hypot(a.edge[0] - a.corner[0], a.edge[1] - a.corner[1]) * reach;
    const path = {
      point: (_: number, d: number) => move(a.corner, line, across * d - p.width / 2),
      tangent: () => dir,
      edgeLength: () => 2 * Math.min(a.length, b.length),
      borderStock: [0, 1],
    };
    const cornerHardware: LooseHardware[] = [];
    addBorderEndJoints(
      work,
      { ...p, borderSegments: 2 },
      path,
      a.side,
      across,
      [a.part, b.part],
      cornerHardware,
      () => span,
      new Set([0, 2]),
    );
    renameHardware(cornerHardware, 'miter-' + ++junction + '-');
    loose.push(...cornerHardware);
  }
  return { pieces, loose };
}

// The seat of an infrared receiver: a hole down through the slot floor, and
// a channel under the road out to the nearer edge for its leads.
function addSensorSeat(work: SolidWorkshop, p: JunctionPiece, road: JunctionPart, [x, y]: Vec2, size: number, edge = y >= 0 ? p.width / 2 + 1 : -p.width / 2 - 1) {
  const floor = p.height - p.slotDepth;
  const hole = work.section([closedDisc([x, y], size / 2 + 0.1)]);
  if (work.own(hole.subtract(road.section)).area() > 1e-6)
    throw Error('An infrared receiver falls on a print seam. Change the road segment count.');
  const w = Math.max(2, size * 0.7) / 2;
  const channel = work.section([[[x - w, Math.min(y, edge)], [x + w, Math.min(y, edge)], [x + w, Math.max(y, edge)], [x - w, Math.max(y, edge)]]]);
  road.cuts.push(work.prism(hole, -0.1, floor + 0.05), work.prism(channel, -0.1, Math.min(1.6, floor * 0.45)));
}

// For a point motor or a servo under the baseboard: a thin template the width
// of the road, laid where the piece goes, with the slot to cut in the
// baseboard under the crank eye and a notch at each edge where the flipper's
// toe is. The pin or wire comes up through the slot into the eye.
function baseboardTemplate(work: SolidWorkshop, p: JunctionPiece, fork: PitFork, id: string, name: string) {
  const spec = pitActuatorSpec(p, fork);
  const { mainEye, midEye, pitEye } = spec;
  const along = direction(mainEye, pitEye);
  const travel = Math.max(p.special.actuatorThrow ?? 6, Math.hypot(pitEye[0] - mainEye[0], pitEye[1] - mainEye[1]));
  const half = (travel + spec.rodDiameter) / 2 + 1,
    wide = spec.rodDiameter / 2 + 1;
  const across = left(along);
  const slot = [[-half, -wide], [half, -wide], [half, wide], [-half, wide]].map(([a, b]): Vec2 =>
    [midEye[0] + along[0] * a + across[0] * b, midEye[1] + along[1] * a + across[1] * b]);
  const x0 = Math.min(fork.mainToe[0], midEye[0]) - 25,
    x1 = Math.max(fork.heel[0], midEye[0]) + 25,
    w = p.width / 2;
  const toe = fork.mainToe[0];
  const outline: Vec2[] = [[x0, -w], [toe - 2, -w], [toe, -w + 2.5], [toe + 2, -w], [x1, -w], [x1, w], [toe + 2, w], [toe, w - 2.5], [toe - 2, w], [x0, w]];
  const plate = work.own(work.section([outline]).subtract(work.section([slot])));
  const solid = work.prism(plate, -1.2, 0);
  return { id, name, role: 'driveTemplate', solid };
}

// Bend a solid made on the unrolled road onto the curve (see lane-change.ts).
function bendSolid(work: SolidWorkshop, solid: Manifold, bend: (q: readonly number[]) => Vec2) {
  const fine = work.own(solid.refineToLength(2));
  return work.own(fine.warp((v) => {
    const [x, y] = bend(v);
    v[0] = x;
    v[1] = y;
  }));
}
function bendSection(work: SolidWorkshop, section: CrossSection, bend: (q: readonly number[]) => Vec2) {
  return work.section(section.toPolygons().map((ring) => densify([...ring, ring[0]], 2).slice(0, -1).map(bend)));
}
// A loose part made on the unrolled road, bent onto the curve. It prints
// as it lies, the slider turned over as on a straight piece.
function bendPart<P extends LoosePart & { printPose?: unknown; motorGuide?: unknown; crankGuide?: unknown }>(
  work: SolidWorkshop, part: P, bend: (q: readonly number[]) => Vec2,
) {
  part.solid = bendSolid(work, part.solid, bend);
  delete part.motorGuide;
  delete part.crankGuide;
  const flip = part.role === 'turnoutSlider';
  part.printPose = function <T>(this: { solid: Manifold }, callback: (solid: Manifold) => T, sideDown?: boolean): T {
    if (!sideDown) return callback(this.solid);
    const shop = new Shop(work.wasm);
    try {
      const turned = flip ? shop.own(this.solid.rotate([180, 0, 0])) : this.solid;
      return callback(shop.own(turned.translate([0, 0, -turned.boundingBox().min[2]])));
    } finally {
      shop.close();
    }
  };
  return part;
}

function buildLaneChange(work: JointWorkshop, p: JunctionPiece, generate: TrackGenerate<JunctionPart, LoosePart>) {
  // A curve is made as if it were straight, then bent onto its arc.
  const curved = p.kind === 'curve';
  const flat = unrolled(p);
  const bend = bendPoint(p as never);
  const model = laneChangeLayout(flat);
  const braids = laneChangeBraids(flat, model);
  const path = laneChangePrintPath(p, model, braids);
  const L = centreLength(p as never);
  const toWorld = (pts: readonly (readonly number[])[]) => (curved ? densify(pts, 2).map(bend) : (pts as Vec2[]));
  const covered = model.lanePaths.map((pts): Vec2[] => [[-L / 2 - 0.05, pts[0][1]], ...pts, [L / 2 + 0.05, pts.at(-1)![1]]]);
  const tools = laneTools(work, p, { lanes: covered.map(toWorld), outlines: [] });
  const flatTools = curved ? laneTools(work, flat, { lanes: covered, outlines: [] }) : tools;
  const bentBraids = curved
    ? { ...braids, conductors: braids.conductors.map((rail) => ({ ...rail, polygon: toWorld(rail.polygon), turnoutCover: toWorld(rail.turnoutCover), points: toWorld(rail.points) })) }
    : braids;
  const { recess } = pitBraidSections(work, p, bentBraids);
  const flatSections = curved ? pitBraidSections(work, flat, braids) : { recess, cover: pitBraidSections(work, p, braids).cover };
  for (const lane of tools) lane[2] = null;
  tools[0][2] = recess;
  path.measuredLanes = model.lanes.map((y) => measuredLane(toWorld([[-L / 2, y], [L / 2, y]])));
  const { pieces, loose } = generate(work, p, path as unknown as Parameters<typeof generate>[2], tools, { deferRoadJoints: true });
  const roads = pieces.filter((part) => part.role === 'road');
  const borders = pieces.filter((part) => part.role === 'border');
  // What the flipper, its drive, the island feeds and the receivers cut or
  // add is made on the unrolled road: on a curve, on a stand-in for each
  // road section, and bent onto it at the end.
  const hosts: JunctionPart[] = curved
    ? roads.map((road, i) => ({
        ...road,
        section: work.section([[[(path.cuts[i] - 0.5) * L, -p.width / 2], [(path.cuts[i + 1] - 0.5) * L, -p.width / 2],
          [(path.cuts[i + 1] - 0.5) * L, p.width / 2], [(path.cuts[i] - 0.5) * L, p.width / 2]]]),
        cuts: [], additions: [], feedCuts: [], ribKeepouts: [],
      }))
    : roads;
  cutPitBraidFeeds(work, flat, hosts, braids);
  const sleeves = union2(work, tools.map(([, sleeve]) => sleeve));
  const guides = union2(work, flatTools.map(([guide]) => guide));
  for (const road of roads) road.adjustedLaneSleeves = sleeves;
  addRoadJoints(work, p, path as unknown as Parameters<typeof addRoadJoints>[2], offsets(p), roads, loose as LooseHardware[]);
  const hostAt = (x: number) => hosts[Math.max(0, path.cuts.slice(1).findIndex((t) => t >= 0.5 + x / L))];
  const made: LoosePart[] = [];
  const many = model.forks.length > 1;
  for (const [i, fork] of model.forks.entries()) {
    const host = hostAt(fork.heel[0]);
    const drive = braids.drives[i] ?? null;
    const tag = 'crossing-' + (i + 1) + '-';
    const label = many ? ' · crossing ' + (i + 1) : '';
    if (drive) {
      const parts = addPitDrive(work, flat, drive as unknown as Parameters<typeof addPitDrive>[2], fork, host, guides, flatSections.recess);
      for (const part of parts) {
        part.id = tag + part.id.replace(/^pit-/, '');
        part.name = part.name.replace(' pit ', ' flipper ') + label;
      }
      made.push(...parts);
    } else if (!curved) checkPitBorderHardware(work, p, fork, loose);
    else if (!p.special.driveBelow && p.borderSide !== 'none')
      throw Error('On a curve the pushrod cannot pass under a border. Use the push-pull motor or a drive from under the baseboard, or no border.');
    if (!drive && p.special.driveBelow)
      made.push(baseboardTemplate(work, flat, fork, tag + 'template', 'Baseboard template' + label));
    made.push(...buildPitTurnout(work, flat, fork, host, flatSections.cover, guides, curved ? [] : borders, undefined, {
      ...(drive ? { cam: drive.crank } : {}),
      parts: { idPrefix: tag, blade: ' flipper blade' + label, crank: ' flipper crank' + label, bearing: ' flipper bearing' + label, pin: ' flipper pin' + label },
      words: { rise: 'Lengthen the crossing or reduce braid depth to leave a smooth rise to the road at the flipper pivot.' },
    }));
  }
  for (const point of laneChangeSensors(model)) addSensorSeat(work, flat, hostAt(point[0]), point, model.settings.sensorSize);
  if (curved) {
    hosts.forEach((host, i) => {
      const road = roads[i];
      road.cuts.push(...host.cuts.map((solid) => bendSolid(work, solid, bend)));
      road.additions.push(...host.additions.map((solid) => bendSolid(work, solid, bend)));
      road.feedCuts.push(...host.feedCuts.map((solid) => bendSolid(work, solid, bend)));
      if (host.ribKeepouts?.length) (road.ribKeepouts ??= []).push(...host.ribKeepouts.map((section) => bendSection(work, section, bend)));
    });
    for (const part of made) bendPart(work, part, bend);
  }
  loose.push(...made);
  return { pieces, loose };
}
export function buildSpecialJunction(work: JointWorkshop, p: JunctionPiece, generate: TrackGenerate<JunctionPart, LoosePart>) {
  validateSpecialJunction(p);
  if (p.special.type === 'turnout') return buildTurnout(work, p);
  if (p.special.type === 'laneChange') return buildLaneChange(work, p, generate);
  return p.special.type === 'pit'
    ? buildPit(work, p, generate)
    : buildDiamond(work, p, generate);
}
