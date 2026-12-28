import { buildTrack, chooseSegmentation, fitPlate, quickSegmentCount, type TrackParams, type TrackResult } from './track.ts';
import { checkProject, newProject } from './project.ts';
import { SolidWorkshop } from './geometry/solids.ts';
import { bridgeBlocks } from './geometry/bridge-supports.ts';
import { installPart, type BridgePart, type BridgePose } from './geometry/bridge-build.ts';
import { printableSTL, type KitProject } from './kit.ts';
import { encodeSTL } from './editor.ts';
import { isScrewClip, screwClipFamily } from './geometry/screw-clip.ts';
import { isHill } from './geometry/offroad.ts';
import { trussBridge, type BridgeRun, type TrussPart, type TrussSettings } from './geometry/truss-bridge.ts';
import { isOffroadHardware, offroadPartKind } from './offroad-list.ts';
import type { plannerStrip } from './planner-strip.ts';
import type { CrossSection, Manifold, Ring, Vec2, Wasm } from './types.ts';

/** A road's planner strip, as plannerStrip() samples it. */
type Strip = ReturnType<typeof plannerStrip>;
/** Where a part's joint hardware sits: its point, its outward direction and which side of the seam. */
interface PlannerJoint {
  xy: number[];
  dir: number[];
  side: number;
}
/** A part as describeParts() in engine.ts gives it to the page. */
export interface PlannerMesh {
  outline?: Vec2[][];
  [key: string]: unknown;
}
/** describeParts() in engine.ts: the mesh of each part, for the page. */
export type DescribeParts = (parts: { solid: unknown }[], project: unknown) => PlannerMesh[];
/** A print plate. */
export interface PlannerPlate {
  width: number;
  depth: number;
  margin?: number;
}
/** A support the planner asks for under a raised road. */
/** The room a part takes as it lies on the plate. */
function lyingOutline(part: TrussPart): Vec2[] {
  return part.printPose!((solid) => { const { min, max } = solid.boundingBox(); return [[min[0], min[1]], [max[0], min[1]], [max[0], max[1]], [min[0], max[1]]]; }, true);
}
export interface SupportRequest {
  start: number;
  end: number;
  correction?: number;
  obstacles: Ring[][];
  count: number;
  style?: string;
  peg?: readonly number[] | null;
  sides: Ring[];
  node: number;
}

const middle = (a: readonly number[], b: readonly number[]) => a.map((x, i) => (x + b[i]) / 2);
function distanceToPath(q: readonly number[], line: readonly (readonly number[])[]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    const t = Math.max(
      0,
      Math.min(
        1,
        ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
    best = Math.min(
      best,
      Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy),
    );
  }
  return best;
}

export function sectionsFor(parts: TrackResult[], p: TrackParams) {
  const sections: { strip: Strip; parts: string[]; road: string }[] = [],
    roads = parts.filter((part) => part.role === 'road');
  for (const road of roads) {
    const strip = road.plannerStrip;
    if (!strip)
      throw Error(
        'This drawing has no identifiable road ends. Open a track piece with two road edges in Track Set.',
      );
    // A wide pit prints as two parallel halves at each station. Their lane
    // network and the transverse joint belong to the same placement section.
    const pair = p.special?.type === 'pit' && p.segments > 1 && p.lanes > 1;
    if (pair && sections.at(-1)?.strip === strip) {
      sections.at(-1)!.parts.push(road.id);
      continue;
    }
    sections.push({ strip, parts: [road.id], road: road.id });
  }
  const axes = sections.map(({ strip }) =>
    strip.sides[0].map((a, i) => middle(a, strip.sides[1][i])),
  );
  const portHardware: Record<string, number> = {};
  for (const part of parts.filter((v) => v.role !== 'road')) {
    // Pins and caps are for the whole piece: they come with its first section.
    if (isOffroadHardware(part)) {
      sections[0].parts.push(part.id);
      continue;
    }
    const box = part.solid.boundingBox(),
      q = middle(box.min, box.max);
    let idx = 0,
      best = Infinity;
    for (const [i, line] of axes.entries()) {
      const d = distanceToPath(q, line);
      if (d < best - 0.0001) {
        best = d;
        idx = i;
      }
    }
    // Hardware at a seam is issued with the preceding road, just as in
    // Track Set. The same keeper on a curved seam can lie nearer the next axis.
    const clip = /^road-clip-(\d+)(?:-|$)/.exec(part.id);
    if (clip && !p.special && p.kind !== 'import')
      idx = Math.min(sections.length - 1, Math.max(0, Number(clip[1]) - 1));
    if (part.plannerJoint) {
      const { xy, dir, side } = part.plannerJoint as unknown as PlannerJoint;
      let owner: { index: number; i: number } | undefined;
      sections.forEach(({ strip }, index) =>
        strip.ports.forEach((port, i) => {
          const outward =
            Math.cos(port.angle) * dir[0] + Math.sin(port.angle) * dir[1];
          if (outward * side < -0.65 && distanceToPath(xy, port.edges) < 0.15)
            owner = { index, i };
        }),
      );
      if (owner) {
        idx = owner.index;
        portHardware[part.id] = owner.i;
      }
    }
    sections[idx].parts.push(part.id);
  }
  const byId = new Map(parts.map((p) => [p.id, p]));
  return sections.map(({ road, strip, parts: ids }) => ({
    ...strip,
    road,
    parts: ids,
    hardwareEnds: Object.fromEntries(
      ids
        .filter((id) => Object.hasOwn(portHardware, id))
        .map((id) => [id, portHardware[id]]),
    ),
    ports: strip.ports.map((port) => ({
      ...port,
      hardware: ids
        .flatMap((id) =>
          byId.get(id)!.role === 'road' ? (byId.get(id)!.jointGuides ?? []) : [],
        )
        .filter((g) => distanceToPath(g.point, port.edges) < 0.12)
        .map((g) => ({
          kind: g.kind,
          xy: g.point.slice(0, 2),
          family: g.kind === 'Clip' ? (isScrewClip(p) ? screwClipFamily(p) : p.clipType) : '',
        })),
    })),
  }));
}

// Where an off-road part lies on the plan: a pad by its flat underside, which
// is as wide as it gets, anything else by its shadow.
export function offroadOutline(part: TrackResult): Vec2[][] | undefined {
  if (part.role !== 'offroad' || isOffroadHardware(part)) return undefined;
  const section = offroadPartKind(part) === 'pad' ? part.solid.slice(part.solid.boundingBox().min[2] + 0.02) : part.solid.project(),
    plain = section.simplify(0.05);
  try {
    return plain.toPolygons();
  } finally {
    plain.delete();
    section.delete();
  }
}
// A loose surface on a ramp lies flat on it: it is a little longer than on the
// level, as the ramp is, and its underside stays flat.
export function layOnRamp(work: SolidWorkshop, part: TrackResult, { slope, direction: [x, y] }: BridgePose) {
  const more = Math.hypot(1, slope) - 1;
  part.solid = work.own(part.solid.transform([1 + more * x * x, more * x * y, 0, 0, more * x * y, 1 + more * y * y, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
}

export function plannerSource(
  wasm: Wasm,
  // any: a track piece sent from the page, checked by checkProject()
  { track, plate, autoFit = true, mirrorPockets = false }: { track: any; plate: PlannerPlate; autoFit?: boolean; mirrorPockets?: boolean },
  describe: DescribeParts,
) {
  const project = checkProject({
    ...newProject(),
    track: structuredClone(track),
    plate,
  });
  const p = project.track.params,
    plan = project.track.plan;
  // A turnout prints as one road piece: it is never cut to fit a plate.
  const whole = p.special?.type === 'turnout';
  if (whole) autoFit = false;
  // Nor is a hill: its road is one part, but its borders can be cut.
  const hill = isHill(p);
  let parts: TrackResult[] = [],
    warning = '';
  const free = () => {
    for (const part of parts) part.solid.delete();
    parts = [];
  };
  const build = () => {
    free();
    parts = buildTrack(wasm, p, plan, undefined, undefined, {
      planning: true,
      mirrorPockets,
    });
  };
  const fits = (part: TrackResult) =>
    fitPlate(part.footprintXY!, plate.width, plate.depth, plate.margin).fits;
  // A border that starts or stops along the piece has cuts of its own.
  const endsInside = Object.values(p.borderEnds ?? {}).some(
    (ends) => (ends?.start?.at ?? 0) !== 0 || (ends?.finish?.at ?? 1) !== 1,
  );
  function alignBorderCuts() {
    if (
      p.borderSide === 'none' ||
      endsInside ||
      p.special?.type === 'diamond'
    )
      return;
    const perRoad = Math.min(
      Math.ceil(p.borderSegments / p.segments),
      Math.floor(32 / p.segments),
    );
    p.borderSegments = perRoad * p.segments;
  }
  try {
    // A piece that plainly cannot fit as it is starts at the fewest segments whose outlines can: one build
    // instead of one too many. Matching border seams allow a partial corner to keep its own borders.
    if (autoFit && !hill) {
      p.segments = quickSegmentCount(p, plate);
      alignBorderCuts();
    }
    let firstError: unknown;
    try {
      build();
    } catch (err) {
      firstError = err;
    }
    if (
      autoFit &&
      !hill &&
      (firstError || parts.some((v) => v.role === 'road' && !fits(v)))
    ) {
      const answer = chooseSegmentation(wasm, p, plan, plate, 'road-1');
      if (answer.fits) {
        p.segments = answer.count!; // given whenever it fits
        alignBorderCuts();
        build();
      } else if (firstError) throw firstError;
      else warning = answer.reason!;
    } else if (firstError) throw firstError;
    if (autoFit && parts.some((v) => v.role === 'border' && !fits(v))) {
      const answer = chooseSegmentation(
        wasm,
        p,
        plan,
        plate,
        parts.find((v) => v.role === 'border')!.id,
      );
      if (answer.fits) {
        p.borderSegments = answer.count!; // given whenever it fits
        alignBorderCuts();
        build();
      } else warning = answer.reason!;
    }
    if (whole && parts.some((v) => v.role === 'road' && !fits(v)))
      warning = 'A turnout prints as one road piece, and this one is larger than the print plate.';
    if (autoFit && hill && parts.some((v) => v.role === 'road' && !fits(v)))
      warning = 'A hill prints as one road piece, and this one is larger than the print plate. Use a shorter straight.';
    const sections = sectionsFor(parts, p);
    const meshes = describe(parts, project);
    meshes.forEach((m, i) => {
      m.outline = parts[i].outline ?? offroadOutline(parts[i]);
    });
    return { track: project.track, sections, meshes, warning };
  } finally {
    free();
  }
}

// Rebuild the original parts for printing, then apply the requested handedness
// in their flat print pose. Keep generated connector-specific print poses.
export function plannerPrint(
  wasm: Wasm,
  // any: a track piece sent from the page, as the planner keeps it
  { track, items }: { track: any; items: { id: string; mirror: boolean; pose?: BridgePose }[] },
) {
  const variants = new Map<boolean, Map<string, TrackResult>>();
  try {
    return items.map(({ id, mirror, pose }) => {
      if (!variants.has(mirror)) {
        const parts = buildTrack(
          wasm,
          track.params,
          track.plan,
          undefined,
          undefined,
          { mirrorPockets: mirror },
        );
        variants.set(mirror, new Map(parts.map((part) => [part.id, part])));
      }
      const byId = variants.get(mirror)!;
      const original = byId.get(id);
      if (!original)
        throw Error('A requested print segment is absent from the recipe.');
      const work = new SolidWorkshop(wasm);
      try {
        const part = {
          ...original,
          kerbMarkings: undefined,
          jointGuides: undefined,
        };
        const loose = part.role === 'clip' || part.role === 'retainer' || isOffroadHardware(part);
        if (pose?.slope && offroadPartKind(part) === 'pad') layOnRamp(work, part, pose);
        else if (pose?.slope && !loose)
          installPart(work, part as BridgePart, pose, track.params.height);
        const bytes = printableSTL(
          part,
          mirror && !loose
            ? (solid: Manifold, header?: string) => {
                const mirrored = work.own(solid.mirror([0, 1, 0]));
                return encodeSTL(mirrored, header);
              }
            : encodeSTL,
          (part as { clipType?: string }).clipType,
          { mode: 'track', track } as KitProject,
          true,
        );
        return bytes;
      } finally {
        work.close();
      }
    });
  } finally {
    for (const byId of variants.values())
      for (const part of byId.values()) part.solid.delete();
  }
}

/** A long bridge to make: its number, and the road it carries. */
export interface BridgeRequest { id: string; run: BridgeRun; settings: TrussSettings }
export function plannerSupports(wasm: Wasm, { requests, bridges = [], plate }: { requests: SupportRequest[]; bridges?: BridgeRequest[]; plate: PlannerPlate }, describe: DescribeParts) {
  const work = new SolidWorkshop(wasm),
    occupied: CrossSection[] = [],
    blocks: ReturnType<typeof bridgeBlocks> = [];
  try {
    for (const [index, r] of requests.entries()) {
      const { start, end } = r;
      const slope = start !== end;
      const correction = r.correction || 0;
      const profile = {
        level: { start: 0, end: slope ? 0 : 1, z: start },
        approaches: slope
          ? [
              {
                start: 0,
                end: 1,
                zStart: start + correction,
                zEnd: end + correction,
              },
            ]
          : [],
      };
      const obstacles = r.obstacles.length
        ? work.own(
            wasm.CrossSection.union(
              r.obstacles.map((loops) => work.section(loops)),
            ),
          )
        : null;
      blocks.push(
        ...bridgeBlocks(
          work,
          { bridgeSupportCount: r.count, bridgeSupportStyle: r.style, bridgePegSize: r.peg },
          { sides: r.sides },
          profile,
          { crossingIndex: index, sectionIndex: r.node, obstacles, occupied },
        ),
      );
    }
    const first = blocks.length;
    for (const b of bridges) for (const part of trussBridge(work, b.run, b.settings, plate, b.id)) blocks.push({ ...part, footprintXY: lyingOutline(part) } as unknown as (typeof blocks)[number]);
    return describe(blocks, { plate }).map((m, i) => ({
      ...m,
      // Of a long bridge only what stands on the table takes room there.
      footprint: i >= first && blocks[i].solid.boundingBox().min[2] > 0.5 ? [] : work.own(blocks[i].solid.project()).toPolygons(),
      stl: printableSTL(blocks[i], encodeSTL),
    }));
  } finally {
    work.close();
  }
}
