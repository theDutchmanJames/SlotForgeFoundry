// Builds the single-lane turnout: one road body with three ends, and a
// swappable insert that carries everything around the split.
//
// The insert goes into the road from below, so the braid on top never has to
// be lifted to change it. The road is the same for every kind of insert: the
// same pocket, the same fixed roof with its braid shelf above the pocket and
// the same two screw points. Only the insert differs.
import { SolidWorkshop, addSlot, makePart, shell } from './solids.ts';
import { plannerStrip } from '../planner-strip.ts';
import { laneTools } from './import-track.ts';
import { addRoadJoints } from './track-joints.ts';
import { cutPitBraidFeeds, pitBraidSections } from './pit-braids.ts';
import { M2, buildPitTurnout, pitTurnoutFootprint, turnoutOutline } from './pit-turnout.ts';
import { inlineMotorTray } from './pit-motor-mount.ts';
import { ALTERNATING, alternatingLayout } from './turnout-alternating.ts';
import { ROCKER, rockerLayout } from './turnout-rocker.ts';
import {
  TURNOUT_INSERT,
  turnoutBraidLayout,
  turnoutFlipperOptions,
  turnoutHasBlade,
  turnoutInsertSpan,
  turnoutLayout,
  turnoutModeName,
} from './turnout-layout.ts';
import type { WorkPart } from './solids.ts';
import type { JointWorkshop, LooseHardware } from './fork-clip.ts';
import type { TrackPiece } from './import-track.ts';
import type { JointRoad } from './track-joints.ts';
import type { DriveCam, HostPart, PitFork, PitSettings } from './pit-turnout.ts';
import type { TurnoutDrive } from './turnout-drive.ts';
import type { TurnoutLayoutSettings, TurnoutPiece } from './turnout-layout.ts';
import type { Trip } from './turnout-alternating.ts';
import type { LanePiece } from '../lane-adjustment.ts';
import type { CrossSection, Manifold, Ring, Vec2, Wasm } from '../types.ts';

/** A part the turnout hands on: a blade, a pin, a bearing, the slider, the cradle or the shuttle. */
interface TurnoutPart {
  id: string;
  name: string;
  role: string;
  solid: Manifold;
}
type PrintPose = <T>(callback: (solid: Manifold) => T, sideDown?: boolean) => T;
type AlternatingLayout = ReturnType<typeof alternatingLayout>;
type RockerLayout = ReturnType<typeof rockerLayout>;

const FAR = 1e5;
// A fixed island nose is rounded to this radius, so it prints as a wall and
// not as a knife edge.
const NOSE_RADIUS = 0.4;
// The detent of a hand-set blade stands this far above the blade's underside.
const DETENT_BITE = 0.13;
const BLADE_FLOOR_GAP = 0.22;

const union2 = (work: SolidWorkshop, areas: CrossSection[]) =>
  areas.length === 1 ? areas[0] : work.own(work.wasm.CrossSection.union(areas));
const rectangle = (work: SolidWorkshop, x0: number, y0: number, x1: number, y1: number) =>
  work.section([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
const disc = (work: SolidWorkshop, [x, y]: readonly number[], radius: number, n = 48) =>
  work.section([
    Array.from({ length: n }, (_, i): Vec2 => [
      x + radius * Math.cos((2 * Math.PI * i) / n),
      y + radius * Math.sin((2 * Math.PI * i) / n),
    ]),
  ]);
const grow = (work: SolidWorkshop, section: CrossSection, by: number) => work.own(section.offset(by, 'Round', 2, 48));
// Remove every part of a shape thinner than 2 × radius and round what is left.
const opened = (work: SolidWorkshop, section: CrossSection, radius: number) => grow(work, grow(work, section, -radius), radius);
const signedArea = (loop: Ring) =>
  loop.reduce((sum, [x, y], i) => {
    const [nx, ny] = loop[(i + 1) % loop.length];
    return sum + x * ny - nx * y;
  }, 0) / 2;

function renameHardware(list: { id: string; parentClipId?: string }[], prefix: string) {
  for (const item of list) {
    item.id = prefix + item.id;
    if (item.parentClipId) item.parentClipId = prefix + item.parentClipId;
  }
}

// The outline of the insert: around the blade pocket, the handoff reliefs,
// the pivot and the crank, and around both guide slots over that length.
function insertOutline(work: SolidWorkshop, p: Pick<PitSettings, 'height' | 'slotDepth' | 'special'>, fork: PitFork, sleeves: CrossSection, drive: TurnoutDrive) {
  const { margin } = TURNOUT_INSERT;
  const span = turnoutInsertSpan(fork, drive);
  const lanes = work.own(
    sleeves.intersect(rectangle(work, span.clipStart, -FAR, span.clipEnd, FAR)),
  );
  const content = union2(work, [pitTurnoutFootprint(work, p, fork, { cam: drive.crank }), lanes]);
  // Close narrow notches between the slots, then keep the outside loop only:
  // one pocket without islands or slivers.
  const closing = 4;
  const blob = grow(work, grow(work, content, margin + closing), -closing);
  const outer = blob
    .toPolygons()
    .filter((loop) => signedArea(loop) > 0)
    .sort((a, b) => signedArea(b) - signedArea(a))[0];
  return work.own(work.section([outer]).simplify(0.005));
}

// A screw lug on one flank of the insert, at this X.
function lugAt(work: SolidWorkshop, outline: CrossSection, x: number, outward: number) {
  const { lugRadius, lugReach } = TURNOUT_INSERT;
  const strip = work.own(outline.intersect(rectangle(work, x - 0.05, -FAR, x + 0.05, FAR)));
  const { min, max } = strip.bounds();
  const edge = outward > 0 ? max[1] : min[1];
  const centre: Vec2 = [x, edge + outward * lugReach];
  const root = [x, edge - outward];
  const plan = work.own(
    work.wasm.CrossSection.hull([disc(work, centre, lugRadius), disc(work, root, lugRadius)]),
  );
  return { centre, plan };
}

// How a hand-set blade stays where it is put.
//
// Near its toe the blade is narrower than the distance it travels, so the
// places it rests in, straight on and branch, do not overlap there. A low
// ridge stands on the floor of the insert between those two places. The
// blade rests beside the ridge on either side with a little clearance. To
// change over it has to ride over the ridge, which lifts the toe by
// DETENT_BITE; the blade springs that far and has that much room under the
// fixed roof. The ridge is ramped on all sides. It stands in the slot floor,
// DETENT_BITE + BLADE_FLOOR_GAP proud, so a car's guide must clear the slot
// floor by more than that.
function bladeDetent(work: SolidWorkshop, p: Pick<PitSettings, 'height' | 'slotDepth'>, fork: PitFork) {
  const floor = p.height - p.slotDepth;
  const rest = work.section([fork.outline]),
    thrown = work.section([turnoutOutline(fork, 1)]);
  const span = (section: CrossSection, x: number) => {
    const cut = work.own(section.intersect(rectangle(work, x - 0.02, -FAR, x + 0.02, FAR)));
    if (cut.isEmpty()) return null;
    const { min, max } = cut.bounds();
    return [min[1], max[1]];
  };
  // The free strip between the two resting places at this X.
  const between = (x: number) => {
    const a = span(rest, x),
      b = span(thrown, x);
    if (!a || !b) return null;
    const [low, high] = a[0] > b[0] ? [b[1], a[0]] : [a[1], b[0]];
    return high > low ? [low, high] : null;
  };
  const length = 3;
  for (let along = 5; along <= 30; along += 1) {
    const x = fork.mainToe[0] + along;
    const gaps = [x - length / 2, x, x + length / 2].map(between);
    if (gaps.some((gap) => !gap)) continue;
    // Every gap is there: see above.
    const low = Math.max(...gaps.map((gap) => gap![0])),
      high = Math.min(...gaps.map((gap) => gap![1]));
    const width = Math.min(1, high - low - 0.4);
    if (width < 0.6) continue;
    const half = width / 2;
    const base = work.own(
      work.wasm.CrossSection.hull([
        disc(work, [-(length / 2 - half), 0], half, 24),
        disc(work, [length / 2 - half, 0], half, 24),
      ]),
    );
    const height = BLADE_FLOOR_GAP + DETENT_BITE;
    const ridge = work.own(base.extrude(height + 0.2, 0, 0, [0.5, 0.4]));
    return work.own(ridge.translate([x, (low + high) / 2, floor - 0.2]));
  }
  throw Error(
    'The hand-set blade has no room for its detent. Use a smaller Branch radius or choose another insert.',
  );
}

// A trip of the Alternating insert, standing `out` into its slot: as wide as
// the shuttle through the slot wall, then a face 2 × tip long with both ends
// ramped (turnout-alternating.js). `grow` widens it all round, for a window.
function tripSection(work: SolidWorkshop, trip: Trip, out: number, tan: number, tip: number, grow = 0) {
  const { base, outward, along, wallDepth } = trip;
  const at = (u: number, v: number): Vec2 => [
    base[0] + along[0] * u + outward[0] * v,
    base[1] + along[1] * u + outward[1] * v,
  ];
  const half = tip + Math.max(out, 0) / tan + grow;
  return work.section([[
    at(-half, -0.01), at(half, -0.01), at(half, wallDepth),
    at(tip + grow, wallDepth + out), at(-tip - grow, wallDepth + out), at(-half, wallDepth),
  ]]);
}

// The shuttle of the Alternating insert as it is set straight on: its body
// across the island and a trip at each end, the main trip out. Relieved from
// below where the crank arm passes and slotted for the crank's pin; the top
// face is flat all over, so it prints upside down without support.
export function shuttleSolid(work: SolidWorkshop, alt: AlternatingLayout, heel: Vec2) {
  const { shuttle, trips, z, pinSlot, tan } = alt;
  const tip = 1;
  const body = work.prism(work.section([shuttle]), z.bottom, z.top);
  // Each trip's shape is fixed: set straight on, the main trip stands out
  // and the branch trip is flush, from where they sit on the shuttle.
  const noses = trips.map((trip) => work.prism(tripSection(work, trip, trip.out, tan, tip), z.nose, z.top));
  const [cx, cy] = pinSlot.centre;
  const slot = rectangle(work, cx - pinSlot.halfX, cy - pinSlot.halfY, cx + pinSlot.halfX, cy + pinSlot.halfY);
  // The crank arm, from the pivot to the pin in both positions, a little wide.
  const arm = work.own(work.wasm.CrossSection.hull([
    disc(work, heel, 3, 32),
    disc(work, alt.mainPin, 2.3 + 0.6, 32),
    disc(work, alt.branchPin, 2.3 + 0.6, 32),
  ]));
  return work.cut(work.union([body, ...noses]), [
    work.prism(slot, z.bottom - 1, z.top + 1),
    work.prism(work.own(arm.subtract(slot)), z.bottom - 0.1, z.armTop),
  ]);
}

// What the Rocker insert adds to the Hand-set blade, set straight on: the
// heel behind the pivot, the detent finger and its nub (turnout-rocker.js).
function rockerAdditions(work: SolidWorkshop, rk: RockerLayout) {
  const { faces, z } = rk;
  const strip = work.section([[...faces.low, ...faces.high.slice().reverse()]]);
  // The heel's two ends, square to it in the middle of its swing. It starts
  // past the pivot's bearing, over the Hand-set blade's own tail, so the two
  // are one piece; that close to the pivot the heel would stand only a few
  // tenths into its slot.
  const start = faces.x0 + 4;
  const band = work.section([turnBack(rk, [[start, -500], [faces.x1, -500], [faces.x1, 500], [start, 500]])]);
  const heel = work.prism(work.own(strip.intersect(band)), z.blade, z.heelTop);
  const finger = work.prism(work.section([rk.finger]), z.fingerBottom, z.fingerTop);
  // The nub: a rounded foot from the blade's underside up into the finger.
  const ball = work.own(work.wasm.Manifold.sphere(ROCKER.nubRadius, 32));
  const nub = work.own(ball.scale([1, 1, ROCKER.nubHeight / ROCKER.nubRadius]).translate([...rk.nub.main, z.fingerBottom]));
  return work.union([heel, finger, nub]);
}
// The heel band is given in the middle of the swing, unmirrored: set it straight on.
function turnBack(rk: RockerLayout, pts: Vec2[]) {
  const [cx, cy] = rk.pivot;
  const a = -rk.swing / 2;
  return pts.map(([x, y]): Vec2 => {
    const [px, py] = [x, rk.sign * y];
    return [cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a)];
  });
}
// A plan swept through the blade's swing, from straight on to the branch.
function swept(work: SolidWorkshop, section: CrossSection, rk: RockerLayout, by: number) {
  const [cx, cy] = rk.pivot;
  const steps = Array.from({ length: 9 }, (_, i) => {
    const turned = work.own(section.translate([-cx, -cy]).rotate((rk.swing * i * 180) / 8 / Math.PI).translate([cx, cy]));
    return turned;
  });
  return grow(work, union2(work, steps), by);
}
// The ridge in the floor of the finger's pocket, across the nub's path,
// halfway along it: a low rounded bank, ROCKER.ridge high.
function rockerRidge(work: SolidWorkshop, rk: RockerLayout) {
  const { CrossSection } = work.wasm;
  const R = ROCKER;
  const profile = work.own(CrossSection.hull([
    work.own(CrossSection.circle(0.01, 8).translate([-R.ridgeHalf, 0])),
    work.own(CrossSection.circle(0.01, 8).translate([R.ridgeHalf, 0])),
    work.own(CrossSection.circle(0.15, 24).translate([0, R.ridge - 0.15])),
  ]));
  const bank = work.own(profile.extrude(R.ridgeLength));
  const t = [rk.nub.branch[0] - rk.nub.main[0], rk.nub.branch[1] - rk.nub.main[1]];
  const tn = Math.hypot(...t);
  const across = [t[0] / tn, t[1] / tn];
  let along = [rk.nub.middle[0] - rk.pivot[0], rk.nub.middle[1] - rk.pivot[1]];
  const an = Math.hypot(...along);
  along = [along[0] / an, along[1] / an];
  // x of the profile runs across the nub's path, y up, z along the finger;
  // keep the turn proper (no mirror).
  if (across[0] * along[1] - across[1] * along[0] > 0) along = [-along[0], -along[1]];
  const [cx, cy] = rk.nub.middle;
  const L = R.ridgeLength / 2;
  return work.own(bank.transform([
    across[0], across[1], 0, 0,
    0, 0, 1, 0,
    along[0], along[1], 0, 0,
    cx - along[0] * L, cy - along[1] * L, rk.z.pocketFloor - 0.01, 1,
  ]));
}

// The slider at its straight-on end: a head with the cam slot, a neck, a plain
// bar and a tongue that reaches over the motor's plunger. The head and the
// tongue are relieved from below; the top face is flat all over, so the
// slider prints upside down on that face without support.
export function sliderSolid(work: SolidWorkshop, drive: TurnoutDrive, sign: number) {
  const box = ({ x0, x1, y0, y1 }: { x0: number; x1: number; y0: number; y1: number }) =>
    rectangle(work, x0, Math.min(sign * y0, sign * y1), x1, Math.max(sign * y0, sign * y1));
  const { head, neck, bar, tongue, pinHole, z } = drive;
  const tongueBox = box({ ...tongue, y0: bar.y0, y1: bar.y1 });
  const headBox = union2(work, [box(head), box(neck)]);
  const line = drive.camLine.map(([x, y]): Vec2 => [x, sign * y]);
  const slot = union2(
    work,
    line.slice(1).map((q, i) =>
      work.own(
        work.wasm.CrossSection.hull([
          disc(work, line[i], drive.slotHalf, 32),
          disc(work, q, drive.slotHalf, 32),
        ]),
      ),
    ),
  );
  const blank = work.prism(union2(work, [headBox, box(bar), tongueBox]), z.bottom, z.top);
  return work.cut(blank, [
    work.prism(slot, z.bottom - 1, z.top + 1),
    // The crank arm passes under the head.
    work.prism(headBox, z.bottom - 0.1, z.headBottom),
    // The plunger passes under the tongue, which carries the pin for its eye.
    work.prism(tongueBox, z.bottom - 0.1, tongue.z0),
    work.prism(
      disc(work, [pinHole.x, sign * pinHole.y], pinHole.radius, 32),
      tongue.z0 - 0.1,
      tongue.z0 + pinHole.depth,
    ),
  ]);
}

// Upside down on the bed, resting on what is its top face in the road.
// rebuild makes the part afresh where it was drawn moved along for the
// selected route, so the same part always gives the same STL.
export function printsTopDown<P extends { solid: Manifold }>(
  part: P & { printPose?: PrintPose }, wasm: Wasm, rebuild?: (shop: SolidWorkshop) => Manifold,
) {
  part.printPose = function printPose<T>(this: { solid: Manifold }, callback: (solid: Manifold) => T, sideDown?: boolean): T {
    // Only on the bed: anything else wants the part where it sits in the road.
    if (!sideDown) return callback(this.solid);
    const shop = new SolidWorkshop(wasm);
    try {
      const turned = shop.own((rebuild ? rebuild(shop) : this.solid).rotate([180, 0, 0]));
      return callback(shop.own(turned.translate([0, 0, -turned.boundingBox().min[2]])));
    } finally {
      shop.close();
    }
  };
  return part;
}

// The turnout for the Track Planner: the main road with its two ends, and
// the end of the branch as a third. Both exits lead away from the entry.
export function turnoutStrip(p: TurnoutLayoutSettings & LanePiece, layout = turnoutLayout(p)) {
  const main = plannerStrip(layout.mainPath, p, 0, 1),
    branch = plannerStrip(layout.branchPath, p, 0, 1);
  return {
    ...main,
    lanes: [...main.lanes, ...branch.lanes],
    // The branch is the same lane carrying on, not a second lane of the pack.
    laneOf: [0, 0],
    ports: [...main.ports, { ...branch.ports[1], out: true, branch: true }],
  };
}

export function buildTurnout(work: JointWorkshop, p: TurnoutPiece & TrackPiece) {
  const layout = turnoutLayout(p),
    { fork, sign, settings, drive } = layout;
  const electrical = turnoutBraidLayout(p, layout);
  const mode = settings.turnoutMode;
  const { fit, roof, lugTop, pilotDepth } = TURNOUT_INSERT;
  const H = p.height,
    floor = H - p.slotDepth,
    roofBottom = H - p.braidDepth - roof;

  // The road: the main straight and the branch as one printable body.
  const core: WorkPart & JointRoad & { plannerStrip?: ReturnType<typeof turnoutStrip> } =
    makePart('road-1', 'Turnout road', 'road', work.section([layout.outline]));
  shell(work, core, p);
  if (work.planning) core.plannerStrip = turnoutStrip(p, layout);
  const tools = laneTools(work, p, { lanes: layout.cutLanes, outlines: [] });
  const { recess, cover } = pitBraidSections(work, p, electrical);
  for (const lane of tools) lane[2] = null;
  tools[0][2] = recess;
  for (const args of tools) addSlot(work, core, p, ...(args as unknown as [CrossSection, CrossSection, CrossSection | null]));
  cutPitBraidFeeds(work, p, [core], electrical);
  const mainGuide = tools[0][0];
  const guides = union2(work, tools.map(([guide]) => guide));
  const sleeves = union2(work, tools.map(([, sleeve]) => sleeve));

  // The pocket for the insert, with a lug on each flank for its two screws.
  // The blade and its pivot are solid parts of the insert whatever the road is.
  const flipperParams = { ...p, hollow: false };
  const pocket = insertOutline(work, flipperParams, fork, sleeves, drive);
  const insertPlan = grow(work, pocket, -fit);
  const { start, end } = turnoutInsertSpan(fork, drive);
  const lugs = [
    lugAt(work, pocket, start + 0.72 * (end - start), -sign),
    lugAt(work, pocket, start + 0.3 * (end - start), sign),
  ];
  const lugPlan = union2(work, lugs.map((lug) => lug.plan));
  const lugPocket = grow(work, lugPlan, fit);
  const housing = grow(work, union2(work, [pocket, lugPocket]), p.wall);
  if (work.own(housing.subtract(core.section)).area() > 1e-4)
    throw Error(
      'The turnout insert and its screws reach the edge of the road. Use a wider road or a longer Lead before the branch.',
    );
  core.additions.push(work.prism(housing, 0, H));
  if (p.hollow && p.reinforcement) (core.ribKeepouts ??= []).push(housing);

  // The drive of the Digital insert: the slider's channel and the motor's
  // cavity, in the island between the two slots. They are part of the road
  // whichever insert is fitted, hollow or solid.
  const box = ([x0, y0, x1, y1]: readonly number[]) =>
    rectangle(work, x0, Math.min(sign * y0, sign * y1), x1, Math.max(sign * y0, sign * y1));
  const channel = union2(work, drive.channels.map(box));
  const chamber = box(drive.chamber),
    traySlide = box(drive.slide);
  const driveOpenings = union2(work, [channel, chamber, traySlide]);
  const driveHousing = grow(work, driveOpenings, Math.max(p.wall, drive.tray.rim));
  if (work.own(driveHousing.subtract(core.section)).area() > 1e-4)
    throw Error(
      'The slider and its motor reach the edge of the road. Use a wider road or a longer Main road length.',
    );
  core.additions.push(work.prism(driveHousing, 0, H));
  // Set above, on the same condition.
  if (p.hollow && p.reinforcement) core.ribKeepouts!.push(driveHousing);
  const trayPilot = work.own(
    work.wasm.Manifold.cylinder(drive.tray.pilotHeight, M2.pilotRadius, M2.pilotRadius, 40),
  );
  const driveCuts = [
    work.prism(channel, -0.1, drive.z.channelTop),
    work.prism(chamber, -0.1, drive.z.cavityTop),
    work.prism(traySlide, -0.1, drive.tray.trayTop + 0.15),
    ...drive.screws.map(([x, y]) => work.own(trayPilot.translate([x, sign * y, drive.tray.trayTop - 0.01]))),
  ];
  const slotsAndBraid = union2(work, [guides, ...(recess ? [recess] : [])]);
  if (work.own(driveOpenings.intersect(slotsAndBraid)).area() > 1e-6)
    throw Error(
      'The slider or its motor would lie under a guide slot or its braid. Use a narrower motor, a shorter Usable stroke or a smaller Branch radius.',
    );

  // The road takes its other openings from the digital insert, whichever
  // insert is fitted: the slot and the window the blade's crown rises through.
  // That keeps the road identical.
  const flipper = (host: HostPart, linkage: boolean, cam: DriveCam = drive.crank) =>
    buildPitTurnout(
      work, flipperParams, fork, host, cover, guides, [], undefined,
      turnoutFlipperOptions(linkage, cam),
    );
  const host = () => ({ section: insertPlan, additions: [] as Manifold[], cuts: [] as Manifold[], feedCuts: [] as Manifold[] });
  const digital = host();
  const digitalParts = flipper(digital, true);
  const roofSlab = work.prism(pocket, roofBottom - 0.02, H + 1);
  const window = work.and(work.union(digital.cuts), roofSlab);
  const pilotTop = Math.min(H - p.braidDepth - 1, lugTop + fit + pilotDepth);
  const pilot = work.own(
    work.wasm.Manifold.cylinder(pilotTop - lugTop - fit + 0.01, M2.pilotRadius, M2.pilotRadius, 40),
  );
  core.cuts.push(
    work.prism(pocket, -0.1, roofBottom),
    window,
    ...driveCuts,
    work.prism(lugPocket, -0.1, lugTop + fit),
    ...lugs.map(({ centre }) => work.own(pilot.translate([...centre, lugTop + fit - 0.01]))),
  );

  // The insert: a block from the table to the underside of the fixed roof.
  const slots = work.prism(guides, floor, H + 1);
  let block = [work.prism(insertPlan, 0, roofBottom)],
    additions: Manifold[] = [],
    cuts: Manifold[] = [],
    parts: TurnoutPart[] = [],
    detent: Manifold | null = null;
  if (mode === 'digital') {
    ({ additions, cuts } = digital);
    // The head of the slider works inside the insert, around the crank's pin.
    cuts = [...cuts, slots, work.prism(channel, -0.1, drive.z.channelTop)];
    const travelled = settings.turnoutPosition === 'pit' ? drive.stroke : 0;
    const slider = printsTopDown({
      id: 'turnout-slider',
      name: 'Turnout slider',
      role: 'turnoutSlider',
      solid: work.own(sliderSolid(work, drive, sign).translate([travelled, 0, 0])),
    }, work.wasm, (shop) => sliderSolid(shop, drive, sign));
    const tray = inlineMotorTray(work, drive.motor);
    const cradle = {
      id: 'turnout-motor-cradle',
      name: 'Turnout motor cradle',
      role: 'motorMount',
      solid: work.own(tray.solid.translate([drive.motorCentre, sign * drive.axis, 0])),
    };
    parts = [...digitalParts, slider, cradle];
  } else if (mode === 'manual') {
    const manual = host();
    parts = flipper(manual, false);
    additions = manual.additions;
    cuts = [...manual.cuts, slots];
    detent = bladeDetent(work, p, fork);
  } else if (mode === 'rocker') {
    // The Hand-set blade and pin, set straight on, with its heel and finger.
    const rk = rockerLayout(p, layout);
    const rocker = host();
    const straightOn = { ...flipperParams, special: { ...flipperParams.special, turnoutPosition: 'main' } };
    const [plainBlade, pin, bearing] = buildPitTurnout(
      work, straightOn, fork, rocker, cover, guides, [], undefined, turnoutFlipperOptions(false, drive.crank),
    );
    additions = rocker.additions;
    // Round the pivot the Hand-set blade keeps its own shape, clear of the
    // pin and the bearing.
    const pivotRoom = grow(work, work.own(work.union([pin.solid, bearing.solid]).project()), 0.3);
    const extra = work.cut(rockerAdditions(work, rk), [work.prism(pivotRoom, -1, H + 1)]);
    const blade = work.union([plainBlade.solid, extra]);
    // Room for the heel and the finger through the swing, open to the top of
    // the insert so the blade goes in from above.
    const reach = work.own(work.wasm.CrossSection.union([
      work.own(work.section([[...rk.faces.low, ...rk.faces.high.slice().reverse()]]).intersect(
        work.section([turnBack(rk, [[rk.faces.x0 - 1, -500], [rk.faces.x1, -500], [rk.faces.x1, 500], [rk.faces.x0 - 1, 500]])]))),
    ]));
    const heelPocket = swept(work, reach, rk, ROCKER.clearance);
    const fingerPlan = union2(work, [work.section([rk.finger]), disc(work, rk.nub.main, ROCKER.nubRadius, 24)]);
    const fingerPocket = swept(work, fingerPlan, rk, ROCKER.clearance + 0.1);
    if (work.own(fingerPocket.intersect(guides)).area() > 1e-6)
      throw Error('The Rocker insert’s detent finger would cut into a guide slot. Use a larger Branch angle or a smaller Branch radius.');
    if (work.own(union2(work, [heelPocket, fingerPocket]).subtract(insertPlan)).area() > 1e-6)
      throw Error('The Rocker insert’s heel or finger reaches outside the insert. Use a smaller Branch radius or a larger Branch angle.');
    cuts = [
      ...rocker.cuts,
      slots,
      work.prism(heelPocket, rk.z.blade - 0.1, roofBottom + 0.1),
      work.prism(fingerPocket, rk.z.pocketFloor, roofBottom + 0.1),
    ];
    detent = rockerRidge(work, rk);
    // Set for the branch, the blade and its keyed pin are turned through the swing.
    const turned = (solid: Manifold) => settings.turnoutPosition === 'pit'
      ? work.own(solid.translate([-fork.heel[0], -fork.heel[1], 0]).rotate([0, 0, (fork.swing * 180) / Math.PI]).translate([...fork.heel, 0]))
      : solid;
    const wasm = work.wasm;
    // Printed as it lies in the road, on its underside.
    const onBed = <P extends TurnoutPart>(part: P) => ({
      ...part,
      printPose<T>(callback: (solid: Manifold) => T, sideDown?: boolean): T {
        if (!sideDown) return callback(this.solid);
        const shop = new SolidWorkshop(wasm);
        try {
          return callback(shop.own(this.solid.translate([0, 0, -this.solid.boundingBox().min[2]])));
        } finally {
          shop.close();
        }
      },
    });
    parts = [
      onBed({ ...plainBlade, name: plainBlade.name.replace('blade', 'rocker blade'), solid: turned(blade) }),
      onBed({ ...pin, solid: turned(pin.solid) }),
      bearing,
    ];
  } else if (mode === 'alternating') {
    // The Hand-set blade and detent, a short crank, and the shuttle in its bay.
    const alt = alternatingLayout(p, layout);
    const alternating = host();
    parts = flipper(alternating, true, alt.cam);
    additions = alternating.additions;
    detent = bladeDetent(work, p, fork);
    const { gap } = ALTERNATING;
    const moved = (section: CrossSection) => work.own(section.translate(alt.shift));
    const plan = work.section([alt.shuttle]);
    const bayPlan = grow(work, union2(work, [plan, moved(plan)]), gap);
    if (work.own(bayPlan.intersect(guides)).area() > 1e-6)
      throw Error('The Alternating insert’s shuttle would cut into a guide slot. Use a smaller Branch radius or a larger Branch angle.');
    if (work.own(bayPlan.subtract(insertPlan)).area() > 1e-6)
      throw Error('The Alternating insert’s shuttle reaches outside the insert. Use a smaller Branch radius or a larger Branch angle.');
    const blades = union2(work, [work.section([fork.outline]), work.section([turnoutOutline(fork, 1)])]);
    if (work.own(bayPlan.intersect(blades)).area() > 1e-6)
      throw Error('The Alternating insert’s shuttle would meet the blade. Use a smaller Branch radius or a larger Branch angle.');
    // A window for each trip low in its slot wall, round it in both positions.
    const windows = alt.trips.flatMap((trip) => {
      const shape = tripSection(work, trip, trip.out + 0.3, alt.tan, 1, 0.3);
      return [shape, moved(shape)].map((s) => work.prism(s, alt.z.nose - 0.3, alt.z.top + 0.3));
    });
    cuts = [...alternating.cuts, slots, work.prism(bayPlan, -0.1, alt.z.top + 0.3), ...windows];
    const thrown: Vec2 = settings.turnoutPosition === 'pit' ? alt.shift : [0, 0];
    parts.push(printsTopDown({
      id: 'turnout-shuttle',
      name: 'Turnout shuttle',
      role: 'turnoutShuttle',
      solid: work.own(shuttleSolid(work, alt, fork.heel).translate([...thrown, 0])),
    }, work.wasm, (shop) => shuttleSolid(shop, alt, fork.heel)));
  } else {
    // No blade. Fill the window in the fixed roof flush with the road, from
    // the narrowest outline the roof opening has, so the plug passes up
    // through it.
    const opening = work.union([
      window,
      work.prism(work.own(guides.intersect(pocket)), roofBottom - 0.02, H + 1),
    ]);
    const passage = grow(work, work.own(opening.slice(roofBottom + 0.02)), -fit);
    // Analog keeps both slots. Closed keeps the main slot only: the branch
    // slot is filled to the road surface, up through its opening in the roof.
    const open = mode === 'analog' ? guides : mainGuide;
    let plug = opened(work, work.own(passage.subtract(open)), 0.3);
    if (mode === 'analog') {
      // Build the walls beside the two slots as they are meant to print, with
      // the island nose between them rounded, and stand them on a solid base.
      const walls = opened(work, work.own(insertPlan.subtract(guides)), NOSE_RADIUS);
      plug = work.own(plug.intersect(walls));
      block = [work.prism(insertPlan, 0, floor), work.prism(walls, floor - 0.01, roofBottom)];
    } else cuts = [work.prism(open, floor, H + 1)];
    additions = [work.prism(plug, roofBottom - 0.01, H)];
  }
  const sink = work.own(
    work.wasm.Manifold.cylinder(M2.headDepth, M2.headRadius, M2.clearanceRadius, 48),
  );
  const body = work.cut(
    work.union([...block, work.prism(lugPlan, 0, lugTop), ...additions]),
    [
      ...cuts,
      ...lugs.flatMap(({ centre }) => [
        work.prism(disc(work, centre, M2.clearanceRadius), -0.1, lugTop + 0.1),
        work.own(sink.translate([...centre, 0])),
      ]),
    ],
  );
  const insert = {
    id: 'turnout-insert',
    name: 'Turnout insert · ' + turnoutModeName(mode),
    role: 'turnoutInsert',
    solid: detent ? work.union([body, detent]) : body,
    turnoutMode: mode,
    screws: lugs.map((lug) => lug.centre),
    // For checks and guides: what the drive opens in the road, and what it
    // has to keep clear of.
    driveOpenings: driveOpenings.toPolygons(),
    slotsAndBraid: slotsAndBraid.toPolygons(),
  };

  // Road joints on all three ends. Connector pockets keep clear of the insert.
  core.adjustedLaneSleeves = union2(work, [
    sleeves,
    grow(work, union2(work, [pocket, lugPocket, driveOpenings]), TURNOUT_INSERT.jointWeb),
  ]);
  const loose: (LooseHardware | TurnoutPart)[] = [];
  const ends = { ...p, segments: 1 };
  // The joints add only their own loose hardware.
  addRoadJoints(work, ends, layout.mainPath, [0], [core], loose as LooseHardware[]);
  const branchHardware: LooseHardware[] = [];
  addRoadJoints(work, ends, layout.branchPath, [0], [core], branchHardware, {
    skipped: new Set([0]),
  });
  renameHardware(branchHardware, 'branch-');
  loose.push(...branchHardware, insert, ...(turnoutHasBlade(mode) ? parts : []));
  return { pieces: [core], loose };
}
