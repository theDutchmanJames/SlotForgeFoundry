import { buildTyre, buildTyreMould, tyreLayout, type TyrePart } from './geometry/tyre-mould.ts';
import { artPreviewSolids, buildArtSolids } from './geometry/art-solid.ts';
import { mouldHalves, type MouldOp } from './geometry/mould.ts';
import { copyMatrices, replacesPart, type CopiesOp } from './geometry/copies.ts';
import { wallThicknessOf } from './native/manifold.ts';
import type { Mat4 } from 'manifold-3d';
import type { Deletable, Manifold, Own, Vec2, Vec3, Wasm } from './types.ts';
import type { EditOp, EditorHistory, Project } from './project.ts';
import type { DescribeParts } from './planner-source.ts';
import type { KitProject } from './kit.ts';
import type { FinishEdge } from './geometry/feature-selection.ts';
import type { FaceRegion } from './geometry/post-selection.ts';
import type { StretchOp } from './geometry/heal-stretch.ts';
import type { AlignOp } from './geometry/assembly.ts';
import type { CreationOp as SolidOp } from './geometry/create-solids.ts';
import type { CreationOp as FeatureOp } from './geometry/create-features.ts';
import { validateLibraryTrack } from './library-profile.ts';
import { plannerSource, plannerSupports, plannerPrint } from './planner-source.ts';
import { wholeTrack, type WholeTrack } from './planner-whole.ts';
import { crossingCoupon } from './special-print.ts';
import { buildGarage, printPose, printSize } from './geometry/building.ts';
import { checkRow, houseOfRow, withColours } from './geometry/terrace-engine.ts';
import { jointMarks, passTag } from './geometry/building-texture.ts';
import { vdbOf } from './native/manifold.ts';
import { remember } from './geometry/solid-memory.ts';
import { checkKit, isSound } from './geometry/kit-check.ts';
import { fenceLeaves, lyingFence, standFence } from './geometry/ground-fence.ts';
import { fillBend, infillBends } from './planner-infill.ts';
import { buildRock } from './geometry/rocks.ts';
import { buildGround, fitTest, planGround, trackLoops, type Ground, type Ring } from './geometry/ground.ts';
import {
  buildTrack,
  fitPlate,
  chooseSegmentation,
  buildTestJoint,
} from './track.ts';
import {
  parseSTL,
  encodeSTL,
  makeDemo,
  applyEdit,
  additionsOnly,
  surfaceRegion,
  editWithAddedProfile,
  editFaceHeights,
} from './editor.ts';
import { activeOps,
  checkProject,
  createsSeparateAddition,
  fromBase64,
  isFlatCrossingProject,
  printsFaceUp,
} from './project.ts';
import { parseDrawing } from './imports.ts';
import { inspectFlatImport } from './drawings/flat-import.ts';
import { isOffroadHardware } from './offroad-list.ts';
import { packKit, packBarrierSTLs, packBorderSTLs, packOffroadSTLs, packSupportSTLs, printableSTL } from './kit.ts';
import { packFitSamples } from './fit-samples.ts';
import { offroadSTL } from './offroad-links.ts';
import { keeperToolSTL } from './keeper-tool-stl.ts';
import { footprintHull } from './geometry/plate.ts';
import { withPrintableSolid } from './geometry/joints.ts';
import { clipSTLHeader } from './geometry/clip-types.ts';
import { postOnFace } from './geometry/post-selection.ts';
import { meshReviewMethods } from './mesh-repair.ts';
import { createSectionStore } from './geometry/section-view.ts';
import { materializeSketch } from './design.ts';
import { createSolid, applyCreationResult } from './geometry/create-solids.ts';
import {
  applyCreationFeature,
  repeatableFeature,
} from './geometry/create-features.ts';
import {
  locateHole,
  pickFinishEdge,
  resolveFinishEdge,
  topology,
  withRoundedCorner,
} from './geometry/feature-selection.ts';
import { wallPickSeeds } from './geometry/wall-edge-modify.ts';
import { isModification, applyModification } from './geometry/modify.ts';
import { stretchReference } from './geometry/heal-stretch.ts';
import {
  alignmentMatrix,
  combineBodies,
  verifyAlignmentFace,
} from './geometry/assembly.ts';

/** Arguments the page posts to an engine method. */
// any: a message from the page, checked where each method uses it
type Posted = any;
/** A part the engine holds: a body of STL Edit, or a part of a built track or building. */
export interface EnginePart {
  id: string;
  name: string;
  role: string;
  clipType?: string;
  solid: Manifold;
  /** STL Edit: the original material of this body, to tell what was added. */
  base?: Manifold | null;
  /** STL Edit: the material added so far; null for none, undefined when it must be worked out again. */
  extra?: Manifold | null;
  fabricationKey?: string;
  jointGuides?: unknown;
  motorGuide?: unknown;
  crankGuide?: unknown;
  pitGrooveGuide?: unknown;
  pitGridGrooveGuide?: unknown;
  bridgeDiagram?: unknown;
  crossingSection?: number;
  kerbMarkings?: unknown;
  footprintXY?: Vec2[];
  printContours?: unknown;
  /** How many to print; one when left out. */
  quantity?: number;
}
/** A part as describeParts() reads it. */
type DescribablePart = Partial<EnginePart> & { solid: Manifold };
/** A tool kept for a later pattern to repeat. */
interface Seed {
  mode: string;
  tool: Manifold;
  target: string;
}
/** Where a sketch on a face was placed. */
type SketchFrame = ReturnType<typeof materializeSketch>['frame'];
/** The state after the last step of a run, for a later run to continue from. */
interface Fold {
  bodies: Map<string, EnginePart>;
  sketches: Map<string, ReturnType<typeof materializeSketch>>;
  count: number;
}
/** What the engine holds of an applied (or previewed) project. */
interface EngineState {
  source: Manifold | null | undefined;
  placements: Map<string, SketchFrame>;
  sourceKey: string | number | undefined;
  parts: EnginePart[];
  project: Project;
  fold: Fold | null;
}
/** Solids to delete together: those of its parts, and its source. */
interface Releasable {
  parts: EnginePart[];
  source?: Manifold | null;
}
/** A project's identity: its JSON without embedded models, and those models. */
interface ProjectKey {
  text: string;
  data: string[];
}
/** A live preview kept for Apply to adopt. */
interface Pending {
  key: ProjectKey;
  next: EngineState;
  retained: Manifold | null | undefined;
  shared: EngineState | null;
}
/** A picked finish edge as the page receives it. */
type DescribedEdge = Pick<
  FinishEdge,
  'a' | 'b' | 'n1' | 'n2' | 'convex' | 'witness' | 'circle' | 'centerWitness' | 'corner' | 'cornerPath'
> & { halfEdge?: number };

function rotationToPlate(normal: number[], op: EditOp): Mat4 {
  if (
    !Array.isArray(normal) ||
    normal.length !== 3 ||
    !normal.every(Number.isFinite) ||
    Math.hypot(...normal) < 1e-10
  )
    throw new Error('Pick a face with a valid normal to lay flat.');
  let [x, y, z] = normal;
  if (op.mirror) x = -x;
  const rotatePair = (a: number, b: number, deg: number) => {
    const angle = (deg * Math.PI) / 180;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return [a * c - b * s, a * s + b * c];
  };
  // Manifold's Euler angles rotate about global X, then Y, then Z.
  [y, z] = rotatePair(y, z, op.rotate[0]);
  [z, x] = rotatePair(z, x, op.rotate[1]);
  [x, y] = rotatePair(x, y, op.rotate[2]);
  const length = Math.hypot(x, y, z),
    horizontal = Math.hypot(x, y);
  const a = horizontal > 1e-12 * length ? -y / horizontal : 1;
  const b = horizontal > 1e-12 * length ? x / horizontal : 0;
  const c = -z / length,
    s = horizontal / length,
    t = 1 - c;
  // Shortest rotation from the face normal to (0,0,-1), column major.
  return [
    t * a * a + c,
    t * a * b,
    -s * b,
    0,
    t * a * b,
    t * b * b + c,
    s * a,
    0,
    s * b,
    -s * a,
    c,
    0,
    0,
    0,
    0,
    1,
  ];
}

function originalDifference(wasm: Wasm, part: EnginePart, own: Own) {
  if (!part.base) return part.solid;
  if (part.extra !== undefined) return part.extra;
  const delta = own(additionsOnly(wasm, part.solid, part.base));
  return delta.isEmpty() ? null : delta;
}

function transformPair(
  wasm: Wasm,
  part: EnginePart,
  op: EditOp,
  own: Own,
  moveTools: (transform: (tool: Manifold) => Manifold) => void,
) {
  const box = part.solid.boundingBox();
  const centre = box.min.map((v, i) => (v + box.max[i]) / 2);
  const flatten = op.layFlat == null ? null : rotationToPlate(op.layFlat, op);
  const place = (solid: Manifold) => {
    let placed = own(solid.translate(centre.map((n) => -n) as Vec3));
    if (op.mirror) placed = own(placed.mirror([1, 0, 0]));
    placed = own(placed.scale(op.scale));
    placed = own(placed.rotate(op.rotate));
    if (flatten) placed = own(placed.transform(flatten));
    return own(placed.translate(centre.map((n, i) => n + op.move[i]) as Vec3));
  };
  let solid = place(part.solid);
  let base =
    part.base === part.solid ? solid : part.base ? place(part.base) : null;
  // Evaluate material differences before a rotation. Subtracting two large,
  // independently rotated surfaces can leave floating-point slivers.
  const priorExtra = originalDifference(wasm, part, own);
  let extra =
    priorExtra === part.solid ? solid : priorExtra ? place(priorExtra) : null;
  let floorShift: Vec3 | undefined;
  if (flatten) {
    // Use the edited body's floor for both solids, even if a bottom-side
    // addition has made its bounds different from the original reference.
    const shift = (floorShift = [0, 0, -solid.boundingBox().min[2]]);
    const same = base === solid,
      extraSame = extra === solid;
    solid = own(solid.translate(shift));
    if (base) base = same ? solid : own(base.translate(shift));
    if (extra) extra = extraSame ? solid : own(extra.translate(shift));
  }
  moveTools((tool) => {
    const moved = place(tool);
    return floorShift ? own(moved.translate(floorShift)) : moved;
  });
  return { solid, base, extra };
}

function splitReference(base: Manifold | null | undefined, op: EditOp, keep: string, own: Own) {
  if (!base) return null;
  let normal: Vec3, offset: number;
  if (op.type === 'split') {
    normal = [0, 0, 0];
    // Saved projects may spell the axis 'X'; the split itself accepts that.
    const index = ['x', 'y', 'z'].indexOf(String(op.axis ?? 'x').toLowerCase());
    if (index < 0) throw Error('The split needs a valid axis and cut position.');
    normal[index] = 1;
    offset = op.position;
  } else {
    const angle = (op.splitAngle * Math.PI) / 180;
    normal = [-Math.sin(angle), Math.cos(angle), 0];
    const centre = op.center ?? [0, 0];
    offset = normal[0] * centre[0] + normal[1] * centre[1];
  }
  const sign = keep === 'low' ? -1 : 1;
  // The copied end is new material. Only the ordinary cut region of the
  // original is the reference for deciding which material was added here.
  const result = own(
    base.trimByPlane(
      normal.map((n) => sign * n) as Vec3,
      sign * offset,
    ),
  );
  return result.isEmpty() ? null : result;
}

// resume (optional) continues from the state a previous run reached after its
// first resume.count steps; out (optional) receives the state after the last
// step so a later run can continue from it.
function editBodies(
  wasm: Wasm,
  source: Manifold | null | undefined,
  editor: EditorHistory,
  loadAddedModel: (data: string) => Manifold,
  placements?: Map<string, SketchFrame>,
  resume?: Fold | null,
  out?: { fold?: Fold | null },
) {
  const bodies: Map<string, EnginePart> = resume
    ? new Map(resume.bodies)
    : new Map(
    source
      ? [
          [
            'body',
            {
              id: 'body',
              name: editor.source.label,
              role: 'body',
              clipType: editor.source.clipType,
              solid: source,
              base: source,
              extra: null,
            },
          ],
        ]
      : [],
  );
  const sketches = new Map(resume?.sketches),
    seeds = new Map<string, Seed>();
  const lastUse = new Map<string, string>();
  for (const op of editor.ops)
    if (op.type === 'featurePattern') lastUse.set(op.sourceId, op.id);
  function moveSeeds(target: string, transform: (tool: Manifold) => Manifold) {
    for (const seed of seeds.values())
      if (seed.target === target) seed.tool = transform(seed.tool);
  }
  const owned = new Set<Deletable>();
  const own: Own = (value) => {
    owned.add(value);
    return value;
  };
  const discardExcept = (keep: Set<Deletable | null | undefined>) => {
    for (const solid of owned)
      if (!keep.has(solid)) {
        solid.delete();
        owned.delete(solid);
      }
  };
  function requireNewPart(id: unknown) {
    if (typeof id !== 'string' || !id || bodies.has(id))
      throw new Error('The new part ID is already in use or missing.');
  }
  for (const op of resume ? editor.ops.slice(resume.count) : editor.ops) {
    try {
      if (op.type === 'sketch') {
        const sketch = materializeSketch(op as unknown as Parameters<typeof materializeSketch>[0]);
        if (op.attachment) {
          const host = bodies.get(op.attachment.partId);
          if (!host)
            throw Error('The sketch workplane needs its original part.');
          const anchor = locateHole(host.solid, op.attachment, false);
          sketch.frame = {
            ...op.frame,
            origin: anchor.map((x, i) => x + op.offset * op.frame.normal[i]),
          };
          placements?.set(op.id, sketch.frame);
        }
        sketches.set(op.id, sketch);
        continue;
      }
      // Every edit but an added model or a new solid has its target: checked below.
      const part = bodies.get(op.target!)!;
      const newSolid = op.type === 'createSolid' && op.result === 'new';
      if (!part && op.type !== 'addModel' && !newSolid)
        throw new Error('The target of this edit no longer exists.');
      let seed: { mode: string; tool: Manifold; target: string } | undefined;
      if (op.type === 'createSolid') {
        const tool = createSolid(wasm, op as unknown as SolidOp, sketches, own);
        if (newSolid) {
          requireNewPart(op.id);
          bodies.set(op.id, {
            id: op.id,
            name: op.label,
            role: 'body',
            solid: tool,
            base: tool,
            extra: null,
          });
        } else {
          const solid = applyCreationResult(part.solid, tool, op.result, own);
          bodies.set(part.id, {
            ...part,
            solid,
            extra:
              op.result === 'cut' && part.extra
                ? own(part.extra.intersect(solid))
                : op.result === 'cut'
                  ? part.extra
                  : undefined,
          });
          seed = { tool, mode: op.result, target: part.id };
        }
      } else if (isModification(op.type)) {
        const solid = applyModification(wasm, part.solid, op, own);
        if (op.type === 'stretchSection') {
          const stretch = (ref: Manifold) => stretchReference(wasm, ref, op as unknown as StretchOp, own);
          const base =
            part.base === part.solid ? solid : part.base && stretch(part.base);
          const before = originalDifference(wasm, part, own);
          const extra =
            before === part.solid ? solid : before && stretch(before);
          bodies.set(part.id, { ...part, solid, base, extra });
          moveSeeds(part.id, stretch);
        } else {
          bodies.set(part.id, { ...part, solid, extra: undefined });
        }
      } else if (['hole', 'edgeFinish', 'featurePattern'].includes(op.type)) {
        const result = applyCreationFeature(wasm, part.solid, op as FeatureOp, seeds, own);
        const extra =
          result.mode === 'cut' && part.extra
            ? own(part.extra.intersect(result.solid))
            : result.mode === 'cut'
              ? part.extra
              : undefined;
        bodies.set(part.id, { ...part, solid: result.solid, extra });
        seed = { ...result, target: part.id };
      } else if (op.type === 'addModel') {
        requireNewPart(op.id);
        const solid = own(loadAddedModel(op.data));
        bodies.set(op.id, {
          id: op.id,
          name: op.name,
          role: 'body',
          clipType: op.clipType,
          solid,
          base: solid,
          extra: null,
        });
      } else if (op.type === 'alignParts') {
        const reference = bodies.get(op.reference);
        if (!reference)
          throw Error('The alignment reference no longer exists.');
        if (op.alignment === 'faces') {
          verifyAlignmentFace(part, op.sourceFace);
          verifyAlignmentFace(reference, op.destinationFace);
        }
        const matrix = alignmentMatrix(
          part.solid.boundingBox(),
          reference.solid.boundingBox(),
          op as unknown as AlignOp,
        );
        const solid = own(part.solid.transform(matrix));
        const base =
          part.base === part.solid
            ? solid
            : part.base && own(part.base.transform(matrix));
        const before = originalDifference(wasm, part, own);
        const extra =
          before === part.solid
            ? solid
            : before && own(before.transform(matrix));
        bodies.set(part.id, { ...part, solid, base, extra });
        moveSeeds(part.id, (tool: Manifold) => own(tool.transform(matrix)));
      } else if (op.type === 'combineParts') {
        const tools = op.tools.map((id: string) => {
          const tool = bodies.get(id);
          if (!tool) throw Error('A selected part no longer exists.');
          return tool;
        });
        bodies.set(
          part.id,
          combineBodies(wasm, part, tools, op.method, own, (body) =>
            originalDifference(wasm, body, own),
          ),
        );
        for (const tool of tools as EnginePart[]) bodies.delete(tool.id);
      } else if (op.type === 'separate') {
        const shells = part.solid.decompose().map(own);
        if (shells.length < 2)
          throw new Error('This part contains one connected shell.');
        for (let i = 1; i < shells.length; i++) requireNewPart(op.id + '-' + i);
        shells.forEach((solid, i) => {
          const id = i ? op.id + '-' + i : part.id;
          const base =
            part.base === part.solid
              ? solid
              : part.base
                ? own(solid.intersect(part.base))
                : null;
          const extra = part.extra
            ? own(solid.intersect(part.extra))
            : part.extra;
          bodies.set(id, {
            ...part,
            id,
            name: part.name + ' ' + (i + 1),
            solid,
            base,
            extra,
          });
        });
      } else if (op.type === 'duplicate') {
        requireNewPart(op.id);
        const solid = own(part.solid.translate(op.move));
        const base =
          part.base === part.solid
            ? solid
            : part.base
              ? own(part.base.translate(op.move))
              : null;
        const difference = originalDifference(wasm, part, own);
        const extra = difference ? own(difference.translate(op.move)) : null;
        bodies.set(op.id, {
          ...part,
          id: op.id,
          name: part.name + ' copy',
          solid,
          base,
          extra,
        });
      } else if (op.type === 'copies') {
        const copies = op as unknown as CopiesOp;
        const difference = originalDifference(wasm, part, own);
        copyMatrices(copies, part.solid.boundingBox()).forEach((matrix, i) => {
          const place = (tool: Manifold) => own(tool.transform(matrix));
          const solid = place(part.solid);
          const base = part.base === part.solid ? solid : part.base ? place(part.base) : null;
          const extra = difference === part.solid ? solid : difference ? place(difference) : null;
          if (replacesPart(copies)) {
            bodies.set(part.id, { ...part, solid, base, extra });
            moveSeeds(part.id, place);
            return;
          }
          const id = op.id + '-' + (i + 1);
          requireNewPart(id);
          bodies.set(id, { ...part, id, name: part.name + (copies.kind === 'mirror' ? ' mirrored' : ' ' + (i + 2)), solid, base, extra });
        });
      } else if (op.type === 'split' || op.type === 'radialSplit') {
        if (op.keep === 'both') requireNewPart(op.id);
        const keeps: string[] = op.keep === 'both' ? ['low', 'high'] : [op.keep];
        for (const keep of keeps) {
          const solid = own(applyEdit(wasm, part.solid, { ...op, keep }) as Manifold); // a split gives a solid
          const base =
            !op.rebuild && part.base === part.solid
              ? solid
              : splitReference(part.base, op, keep, own);
          const id = op.keep === 'both' && keep === 'high' ? op.id : part.id;
          const name =
            op.keep === 'both'
              ? part.name + (keep === 'low' ? ' A' : ' B')
              : part.name;
          const extra = op.rebuild
            ? undefined
            : part.extra
              ? splitReference(part.extra, op, keep, own)
              : part.extra;
          bodies.set(id, { ...part, id, name, solid, base, extra });
        }
      } else if (op.type === 'mould') {
        // The part becomes its mould: the lower half keeps its place in the list, the upper half is a new part.
        requireNewPart(op.id);
        const { lower, upper } = mouldHalves(wasm, part.solid, op as unknown as MouldOp, own);
        bodies.set(part.id, { ...part, name: part.name + ' mould, lower', solid: lower, base: lower, extra: null });
        bodies.set(op.id, { ...part, id: op.id, name: part.name + ' mould, upper', solid: upper, base: upper, extra: null });
      } else if (op.type === 'transform') {
        bodies.set(part.id, {
          ...part,
          ...transformPair(wasm, part, op, own, (transform) =>
            moveSeeds(part.id, transform),
          ),
        });
      } else {
        const separate = createsSeparateAddition(op);
        let profile: { edited?: Manifold | null; addition?: Manifold | null; removing?: boolean } | null = null;
        if (op.type === 'moveFaces')
          profile = editFaceHeights(wasm, part.solid, op, own);
        else if (
          op.type === 'add' &&
          (separate || (op.tool === 'move-face' && op.faceRefs?.length))
        )
          profile = editWithAddedProfile(wasm, part.solid, op, own);
        if (separate) {
          requireNewPart(op.id);
          const extra =
            profile?.addition ??
            own(
              additionsOnly(
                wasm,
                own(applyEdit(wasm, part.solid, op) as Manifold),
                part.solid,
              ),
            );
          if (extra.isEmpty())
            throw new Error('The addition did not create a separate part.');
          bodies.set(op.id, {
            id: op.id,
            name:
              op.type === 'tiltFace' ? 'Tilt wedge' : op.label || 'Attachment',
            role: 'addition',
            clipType: part.clipType,
            solid: extra,
            base: null,
          });
        } else {
          const edited =
            profile?.edited ?? own(applyEdit(wasm, part.solid, op) as Manifold); // not null: planFaceHeights() refuses a face move where no face moves
          const removing =
            profile?.removing ||
            op.type === 'cut' ||
            op.type === 'trimFace' ||
            op.type === 'hollow' ||
            op.type === 'simplify' ||
            // Round & resize takes away where it rounds outside edges or shrinks.
            (op.type === 'reshape' && (op.mode === 'outside' || op.mode === 'both' || op.amount < 0)) ||
            (op.type === 'tiltFace' && op.angle < 0);
          let extra: Manifold | null | undefined;
          if (profile?.addition) {
            let prior = originalDifference(wasm, part, own);
            if (prior && removing) prior = own(prior.intersect(edited));
            const gained =
              part.base && part.base !== part.solid
                ? own(profile.addition.subtract(part.base))
                : profile.addition;
            extra = prior ? own(prior.add(gained)) : gained;
          } else if (removing)
            extra = part.extra ? own(part.extra.intersect(edited)) : part.extra;
          bodies.set(part.id, { ...part, solid: edited, extra });
        }
      }
      if (lastUse.has(op.id) && repeatableFeature(op)) {
        if (!seed) {
          const edited = bodies.get(part.id)!.solid;
          const mode = op.type === 'cut' ? 'cut' : 'join';
          seed = {
            mode,
            target: part.id,
            tool: own(
              mode === 'cut'
                ? part.solid.subtract(edited)
                : edited.subtract(part.solid),
            ),
          };
        }
        seeds.set(op.id, {
          mode: seed.mode,
          tool: seed.tool,
          target: seed.target,
        });
      }
      if (lastUse.get(op.sourceId) === op.id) seeds.delete(op.sourceId);
      const keep = new Set(
        [...bodies.values()].flatMap((p) => [p.solid, p.base, p.extra]),
      );
      for (const seed of seeds.values()) keep.add(seed.tool);
      discardExcept(keep);
    } catch (error) {
      discardExcept(new Set());
      throw new Error((op.label || 'Edit') + ' — ' + (error as Error).message);
    }
  }
  // A run can be continued only when no repeat seed is waiting for a later step.
  if (out)
    out.fold = seeds.size
      ? null
      : { bodies: new Map(bodies), sketches: new Map(sketches), count: editor.ops.length };
  return [...bodies.values()];
}
// Each worker owns one active assembly. Replacement is atomic on a failed rebuild.
export function createEngine(wasm: Wasm) {
  const sections = createSectionStore(wasm);
  // What buildings were made of, kept between their builds: about 500 MB at most in the native engine, less in the
  // web engine, whose memory is small.
  const memory = remember(wasm, vdbOf(wasm) ? 2e6 : 1e6, passTag);
  let state: EngineState | null = null;
  let history: { id: string; parts: EnginePart[] } | null = null;
  const stats = { builds: 0, resumed: 0, adopted: 0 };
  // The last live preview, kept so Apply on the same project adopts it instead
  // of building it again. It may share solids with state, so it is dropped
  // before state changes.
  let pending: Pending | null = null;
  function dropPending() {
    if (!pending) return;
    release(pending.next, pending.retained, pending.shared);
    pending = null;
  }
  // A project's identity: its JSON without embedded models, plus those models
  // compared by string equality (they can be megabytes).
  function projectKey(project: Project): ProjectKey {
    const data: string[] = [];
    const text = JSON.stringify(project, (k, v) => {
      if (k === 'data' && typeof v === 'string') {
        data.push(v);
        return data.length;
      }
      return v;
    });
    return { text, data };
  }
  const sameKey = (a: ProjectKey, b: ProjectKey) =>
    a.text === b.text && a.data.length === b.data.length && a.data.every((d, i) => d === b.data[i]);
  const imported = new Map<string, Manifold>();
  function loadAddedModel(data: string) {
    if (!imported.has(data))
      imported.set(data, parseSTL(wasm, fromBase64(data)));
    // Each build owns its handle. Manifold shares the underlying immutable mesh.
    return imported.get(data)!.translate([0, 0, 0]);
  }
  // Keeps the added models the applied project or the pending live preview
  // use; a model only the preview has so far must not be parsed again on
  // every keystroke.
  function pruneImports(...projects: (Project | null | undefined)[]) {
    const used = new Set(
      projects.flatMap((project) =>
        project?.mode === 'editor'
          ? project.editor.ops
              .filter((op) => op.type === 'addModel')
              .map((op) => op.data)
          : [],
      ),
    );
    for (const [data, solid] of imported)
      if (!used.has(data)) {
        solid.delete();
        imported.delete(data);
      }
  }
  const solidsOf = (s: Releasable | null | undefined) => {
    const all = new Set(
      s ? s.parts.flatMap((p) => [p.solid, p.base, p.extra]).filter(Boolean) as Manifold[] : [],
    );
    if (s?.source) all.add(s.source);
    return all;
  };
  // Deletes the solids of s, except those still used elsewhere (the retained
  // source, or solids an incremental build shares with the other state).
  function release(s: Releasable | null | undefined, retained?: Manifold | null, shared?: Releasable | null) {
    if (!s) return;
    const unique = solidsOf(s);
    unique.delete(retained as Manifold); // deleting nothing is fine
    if (shared) for (const solid of solidsOf(shared)) unique.delete(solid);
    unique.forEach((solid) => solid.delete());
  }
  // Ops compared by content; embedded model data by string equality.
  const opText = (op: unknown) => JSON.stringify(op, (k, v) => (k === 'data' ? undefined : v));
  const sameOp = (a: EditOp, b: EditOp) => a === b || (a.data === b.data && opText(a) === opText(b));
  // A build that only adds one step after the committed history continues from
  // the committed result instead of replaying every step from the source.
  function resumable(
    project: Project,
    ops: EditOp[],
    sourceKey: string | number,
    retainedSource: Manifold | null | undefined,
  ) {
    const fold = state?.fold;
    // A fold is kept only in a state.
    if (!fold || state!.project.mode !== 'editor' || state!.sourceKey !== sourceKey)
      return null;
    if (project.editor.source.empty ? state!.source : !retainedSource) return null;
    if (opText(project.editor.source) !== opText(state!.project.editor.source)) return null;
    const done = activeOps(state!.project.editor);
    if (done.length !== fold.count || ops.length !== fold.count + 1) return null;
    const next = ops.at(-1)!;
    if (next.type === 'featurePattern') return null;
    for (let i = 0; i < done.length; i++) if (!sameOp(done[i], ops[i])) return null;
    return fold;
  }
  function describeParts(parts: DescribablePart[], project: { plate: { width: number; depth: number; margin?: number } }) {
    return parts.map((part) => {
      const solid = part.solid;
      if (solid.isEmpty() || solid.status() !== 'NoError')
        throw new Error('The operation produced an empty or invalid part.');
      const mesh = solid.getMesh();
      const positions = new Float32Array(mesh.numVert * 3);
      for (let i = 0; i < mesh.numVert; i++)
        positions.set(
          mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3),
          i * 3,
        );
      const bounds = solid.boundingBox();
      const footprint =
        part.footprintXY ??
        footprintHull(
          Array.from({ length: mesh.numVert }, (_, i) => [
            positions[i * 3],
            positions[i * 3 + 1],
          ]),
        );
      const fit = fitPlate(
        footprint,
        project.plate.width,
        project.plate.depth,
        project.plate.margin,
      );
      return {
        id: part.id,
        name: part.name,
        role: part.role,
        fabricationKey: part.fabricationKey,
        clipType: part.clipType,
        jointGuides: part.jointGuides,
        motorGuide: part.motorGuide,
        crankGuide: part.crankGuide,
        pitGrooveGuide: part.pitGrooveGuide,
        pitGridGrooveGuide: part.pitGridGrooveGuide,
        bridgeDiagram: part.bridgeDiagram,
        crossingSection: part.crossingSection,
        kerbMarkings: part.kerbMarkings,
        footprintXY: footprint,
        printContours: part.printContours,
        quantity: part.quantity,
        positions,
        indices: new Uint32Array(mesh.triVerts),
        bounds,
        fit,
        volume: solid.volume(),
        // A building part: the joints of its texture, to shade them in the view.
        joints: jointMarks(mesh) ?? undefined,
      };
    });
  }
  function forgetHistory(id?: string) {
    if (!history || (id && history.id !== id)) return;
    release(history, state!.source); // a history is kept only while its state is
    history = null;
  }
  function historyInput(id: string) {
    if (history?.id === id) return history.parts;
    const editor = state?.project.mode === 'editor' && state.project.editor;
    const index = editor ? editor.ops.findIndex((op) => op.id === id) : -1;
    if (index < 0)
      throw Error('This edit is no longer in the applied history.');
    const parts = editBodies(
      wasm,
      state!.source, // editor is found in the state
      {
        ...editor as EditorHistory,
        ops: activeOps({ ...editor as EditorHistory, ops: (editor as EditorHistory).ops.slice(0, index) }),
      },
      loadAddedModel,
    );
    forgetHistory();
    history = { id, parts };
    return parts;
  }
  // The project comes from the page: checkProject() checks it first.
  function build(project: Project, commit = true) {
    project = checkProject(project);
    const key = projectKey(project);
    if (commit && pending && sameKey(pending.key, key)) {
      // Apply after a live preview of the same project: adopt the preview.
      const adopted = pending;
      pending = null;
      try {
        const result = describeParts(adopted.next.parts, project);
        forgetHistory();
        release(state, adopted.retained, adopted.next);
        state = { ...adopted.next, project };
        stats.adopted++;
        return result;
      } catch (e) {
        release(adopted.next, adopted.retained, adopted.shared);
        throw e;
      } finally {
        pruneImports(state?.project, (pending as Pending | null)?.next.project);
      }
    }
    dropPending();
    const asset = project.editor.source;
    const sourceKey = asset.data ?? asset.demoVersion ?? 1;
    // Both live and applied edits can reuse the same immutable original STL.
    const retainedSource =
      project.mode === 'editor' &&
      state?.source &&
      !asset.empty &&
      state.sourceKey === sourceKey
        ? state.source
        : null;
    let source: Manifold | null | undefined,
      parts: EnginePart[],
      next: EngineState | undefined,
      resume: Fold | null | undefined;
    const placements = new Map<string, SketchFrame>(),
      out: { fold?: Fold | null } = {};
    try {
      if (project.mode === 'editor') {
        source = asset.empty
          ? null
          : (retainedSource ??
            (asset.data
              ? parseSTL(wasm, fromBase64(asset.data))
              : makeDemo(wasm, asset.demoVersion ?? 1)));
        const ops = activeOps(project.editor);
        resume = resumable(project, ops, sourceKey, retainedSource);
        stats.builds++;
        if (resume) stats.resumed++;
        if (resume) for (const [k, v] of state!.placements) placements.set(k, v); // resumed from the state
        parts = editBodies(
          wasm,
          source,
          { ...project.editor, ops },
          loadAddedModel,
          placements,
          resume,
          out,
        );
      } else parts = buildTrack(wasm, project.track.params, project.track.plan);
      next = {
        source,
        placements,
        sourceKey: project.mode === 'editor' ? sourceKey : undefined,
        parts,
        project,
        fold: out.fold ?? null,
      };
      const result = describeParts(parts, project);
      if (commit) {
        forgetHistory();
        release(state, retainedSource, resume && next);
        state = next;
      } else {
        pending = { key, next, retained: retainedSource, shared: resume ? state : null };
      }
      return result;
    } catch (e) {
      if (next) release(next, retainedSource, resume && state);
      else if (source !== retainedSource) source?.delete();
      throw e;
    } finally {
      pruneImports(state?.project, pending?.next.project);
    }
  }
  function find(id: string) {
    const part = state?.parts.find((p) => p.id === id);
    if (!part) throw new Error('Select a part first.');
    return part;
  }
  // The applied build: none yet when the first build of a project failed.
  function applied() {
    if (!state) throw Error('Fix the project so it builds, then try again.');
    return state;
  }
  function exported(mode: string, id: string) {
    const single = mode === 'part' || mode === 'printPart' ? find(id) : null;
    if (mode === 'printPart')
      return printableSTL(single!, encodeSTL, single!.clipType, state!.project); // find() found it in the state
    if (mode === 'assembly' && isFlatCrossingProject(state?.project))
      throw Error(
        'Export All printable parts for separate ' +
          (printsFaceUp(state!.project) ? 'road' : 'road-face-down') +
          ' STLs, supports and the crossing assembly map.',
      );
    if (mode === 'part')
      return withPrintableSolid(single!, (solid) =>
        encodeSTL(solid, clipSTLHeader(single!.clipType)),
      );
    const { project, parts } = applied();
    if (mode === 'additions') {
      if (project.mode !== 'editor')
        throw new Error('Additions only is available in the STL editor.');
      const additions: Manifold[] = [],
        temporary: Deletable[] = [];
      let clipType: string | undefined;
      try {
        for (const part of parts) {
          const difference = originalDifference(wasm, part, (s) => {
            temporary.push(s);
            return s;
          });
          if (difference && !difference.isEmpty() && difference.volume() > 0) {
            additions.push(difference);
            clipType ??= part.clipType;
          }
        }
        if (!additions.length)
          throw new Error('There is no added material to export.');
        const result = wasm.Manifold.union(additions);
        temporary.push(result);
        return encodeSTL(result, clipSTLHeader(clipType));
      } finally {
        temporary.forEach((s) => s.delete());
      }
    }
    const included = parts.filter(
      // Loose pins and caps have no place on the piece: they only print.
      (p) => (mode !== 'base' || p.role !== 'addition') && !isOffroadHardware(p),
    );
    if (!included.length)
      throw Error('Create or add a solid before exporting an STL.');
    const union = wasm.Manifold.union(included.map((p) => p.solid));
    try {
      return encodeSTL(
        union,
        clipSTLHeader(included.find((p) => p.clipType)?.clipType),
      );
    } finally {
      union.delete();
    }
  }
  function kit() {
    const { parts, project } = applied();
    if (!parts.length)
      throw Error('Create or add a solid before exporting a kit.');
    return packKit(wasm, parts, project, encodeSTL);
  }
  function pickPart(id: string, historyId?: string) {
    const part = historyId
      ? historyInput(historyId).find((p) => p.id === id)
      : find(id);
    if (!part) throw Error('Select a part that exists at this step.');
    return part;
  }
  function pickedSurface({
    id,
    triangle,
    tolerance,
    historyId,
    point,
    preferPost,
  }: Posted) {
    const part = pickPart(id, historyId);
    const region = surfaceRegion(part.solid, triangle, tolerance);
    return preferPost ? (postOnFace(wasm, region as unknown as FaceRegion, point) ?? region) : region;
  }
  function describeEdge(edge: FinishEdge): DescribedEdge {
    const {
      a,
      b,
      n1,
      n2,
      convex,
      witness,
      circle,
      centerWitness,
      halfEdge,
      corner,
      cornerPath,
    } = edge;
    return {
      a,
      b,
      n1,
      n2,
      convex,
      witness,
      circle,
      centerWitness,
      halfEdge,
      ...(corner ? { corner, cornerPath } : {}),
    };
  }
  return {
    build,
    plannerSource: (args: Posted) => plannerSource(wasm,args,describeParts as DescribeParts),
    plannerSupports: (args: Posted) => plannerSupports(wasm,args,describeParts as DescribeParts),
    plannerPrint: (args: Posted) => plannerPrint(wasm,args),
    // The whole track of a layout as one STL, how large it is and how many loose parts it has.
    plannerWhole: (args: Posted) => {
      const solid = wholeTrack(wasm, args as WholeTrack);
      try {
        const { max } = solid.boundingBox(), parts = solid.decompose(), loose = parts.length;
        for (const p of parts) p.delete();
        return { bytes: encodeSTL(solid, 'SlotForge Foundry track in one piece | millimetres'), size: [...max], loose };
      } finally {
        solid.delete();
      }
    },
    // A building: its parts where they stand, for the 3D view, with their
    // print sizes and how much filament the kit takes.
    // whole: as it stands, not cut to fit the plate (a building in a layout).
    // house: only that one of a row of houses, where it would stand alone.
    // sound: refuses a kit that does not print, for a building drawn by chance (Surprise me).
    buildingParts: ({ building, plate, whole = false, house, sound = false }: Posted) => memory.run(() => {
      const parts = house === undefined ? buildGarage(memory.wasm, building, whole ? null : plate) : houseOfRow(memory.wasm, building, house, plate);
      try {
        if (sound && !isSound(parts, plate)) throw Error('This one does not print.');
        const shown = describeParts(parts, { plate });
        return shown.map((p, i) => ({ ...p, print: printSize(parts[i]), apart: parts[i].apart, ...withColours(parts[i]) }));
      } finally {
        for (const p of parts) p.solid.delete();
      }
    }),
    // A building as STL files, each part as it prints.
    buildingKit: ({ building, plate, house }: Posted) => memory.run(() => {
      const parts = house === undefined ? buildGarage(memory.wasm, building, plate) : houseOfRow(memory.wasm, building, house, plate);
      try {
        return parts.map((part) => {
          const printed = printPose(part);
          try {
            return { id: part.id, name: part.name, bytes: encodeSTL(printed, 'SlotForge Foundry building | ' + part.name + ' | millimetres') };
          } finally {
            printed.delete();
          }
        });
      } finally {
        for (const p of parts) p.solid.delete();
      }
    }),
    // A tyre on its rim and the parts of its mould, for the 3D view, and what the page tells about them.
    tyreParts: ({ tyre, plate }: Posted) => {
      const layout = tyreLayout(tyre, plate), worn = buildTyre(wasm, tyre), open = buildTyre(wasm, tyre, true);
      let mould: TyrePart[] = [];
      try {
        mould = buildTyreMould(wasm, tyre, plate);
        const describe = (parts: TyrePart[]) => describeParts(parts, { plate }).map((p, i) => ({ ...p, quantity: parts[i].quantity, copies: parts[i].copies ?? [], apart: parts[i].apart, size: parts[i].solid.boundingBox(), volume: parts[i].solid.volume() }));
        return { layout, worn: describe(worn), open: describe(open), mould: describe(mould) };
      } finally {
        for (const p of [...worn, ...open, ...mould]) p.solid.delete();
      }
    },
    // The mould as STL files, each part as it prints, standing on the plate.
    tyreKit: ({ tyre, plate }: Posted) => {
      const parts = buildTyreMould(wasm, tyre, plate);
      try {
        return parts.map((part) => {
          const turned = part.flip ? part.solid.rotate([180, 0, 0]) : part.solid.translate([0, 0, 0]), { min } = turned.boundingBox(), printed = turned.translate([-min[0], -min[1], -min[2]]);
          turned.delete();
          try {
            return { id: part.id, name: part.name, quantity: part.quantity, size: [...printed.boundingBox().max], bytes: encodeSTL(printed, 'SlotForge Foundry tyre mould | ' + part.name + ' | millimetres') };
          } finally {
            printed.delete();
          }
        });
      } finally {
        for (const p of parts) p.solid.delete();
      }
    },
    // The ground round the track: each one's outline and pieces on the plan, or why it cannot be made.
    // Those before it in the list keep their place: the next stays clear of them.
    groundPlans: ({ grounds, site, plate }: Posted) => {
      const taken: Ring[][] = [];
      // An area drawn by hand goes first: a path you draw cuts through the infield, not the other way round.
      const order = [...grounds.filter((g: Ground) => g.kind === 'area'), ...grounds.filter((g: Ground) => g.kind !== 'area')], done = new Map<string, unknown>();
      for (const g of order) done.set(g.id, plan(g));
      return grounds.map((g: Ground) => done.get(g.id));
      function plan(g: Ground) {
        try {
          const plan = planGround(wasm, g, { ...site, taken: [...taken] }, plate);
          const before = [...taken];
          taken.push(plan.outline);
          return { id: g.id, ...plan, taken: before };
        } catch (e) {
          return { id: g.id, error: (e as Error).message };
        }
      }
    },
    groundLoops: ({ track }: Posted) => trackLoops(wasm, track),
    // The bends a building can fill, and one that fills a bend or a loop.
    infillBends: ({ track }: Posted) => infillBends(wasm, track),
    fillBend: (job: Posted) => fillBend(wasm, job as unknown as Parameters<typeof fillBend>[1]),
    // One piece of a ground, or all of them, for the 3D view; the texture left out for a quick look.
    groundParts: ({ ground, site, plate, only, plain }: Posted) => {
      const pieces = buildGround(wasm, ground, site, plate, { only, plain });
      try {
        return describeParts(pieces.map((p) => ({ id: ground.id + '/' + p.n, name: ground.name + ' ' + p.n, role: 'ground', solid: p.solid })), { plate });
      } finally {
        for (const p of pieces) p.solid.delete();
      }
    },
    // The fence of a ground where it stands, and one kind of its sections as it prints.
    groundFence: ({ ground, fence, plate }: Posted) => {
      const parts = standFence(wasm, ground, fence);
      try {
        return describeParts(parts.map((p) => ({ ...p, id: ground.id + '/' + p.id, name: ground.name + ', ' + p.name.toLowerCase(), role: 'ground' })), { plate });
      } finally {
        for (const p of parts) p.solid.delete();
      }
    },
    groundFenceSTL: ({ ground, fence, kind }: Posted) =>
      Array.from({ length: 1 + fenceLeaves(ground, kind) }, (_, leaf) => {
        const solid = lyingFence(wasm, ground, fence, kind, leaf);
        try {
          return encodeSTL(solid, 'SlotForge Foundry fence | ' + ground.name + (kind.gate ? ' gate ' : ' section ') + kind.len + (leaf ? ' leaf ' + leaf : '') + ' | millimetres');
        } finally {
          solid.delete();
        }
      }),
    groundTest: ({ ground, site }: Posted) => {
      const solid = fitTest(wasm, ground, site);
      if (!solid) throw new Error('This ground does not lie along the track, so there is no gap to try.');
      try {
        return encodeSTL(solid, 'SlotForge Foundry ground | test of a ' + ground.gap + ' mm gap | millimetres');
      } finally {
        solid.delete();
      }
    },
    // A rock on the plan and its pieces for the 3D view, as high as what it stands on; one piece as it prints.
    rockMade: ({ rock, track, plate, lift = 0, plain, view = true }: Posted) => {
      try {
        const { plan, pieces, grass } = buildRock(wasm, rock, track, plate, { plain, view }), up: { n: string | number; solid: Manifold }[] = pieces.map((p) => ({ n: p.n, solid: p.solid.translate([0, 0, lift]) }));
        for (const p of pieces) p.solid.delete();
        if (grass) {
          up.push({ n: 'grass', solid: grass.translate([0, 0, lift]) });
          grass.delete();
        }
        try {
          return { plan, parts: describeParts(up.map((p) => ({ id: rock.id + '/' + p.n, name: rock.name + ' ' + p.n, role: 'ground', solid: p.solid })), { plate }) };
        } finally {
          for (const p of up) p.solid.delete();
        }
      } catch (e) {
        return { plan: { id: rock.id, error: (e as Error).message }, parts: [] };
      }
    },
    rockSTL: ({ rock, track, plate, only }: Posted) => {
      const { pieces } = buildRock(wasm, rock, track, plate, { only }), [piece] = pieces;
      try {
        const { min } = piece.solid.boundingBox(), lying = piece.solid.translate([-min[0], -min[1], -min[2]]);
        try {
          return encodeSTL(lying, 'SlotForge Foundry rock | ' + rock.name + ' ' + piece.n + ' | millimetres');
        } finally {
          lying.delete();
        }
      } finally {
        for (const p of pieces) p.solid.delete();
      }
    },
    // One piece of a ground as an STL, as it prints: flat on the plate, its top up.
    groundSTL: ({ ground, site, plate, only }: Posted) => {
      const [piece] = buildGround(wasm, ground, site, plate, { only });
      try {
        const { min } = piece.solid.boundingBox();
        const lying = piece.solid.translate([-min[0], -min[1], 0]);
        try {
          return encodeSTL(lying, 'SlotForge Foundry ground | ' + ground.name + ' ' + piece.n + ' | millimetres');
        } finally {
          lying.delete();
        }
      } finally {
        piece.solid.delete();
      }
    },
    // A building's kit checked for printing: narrow bits, islands in mid-air, parts that run into each other.
    buildingCheck: ({ building, plate, thinnest }: Posted) => memory.run(() => {
      if (building?.kind === 'terrace') return checkRow(memory.wasm, building, plate, thinnest);
      const parts = buildGarage(memory.wasm, building, plate);
      try {
        return checkKit(parts, thinnest);
      } finally {
        for (const p of parts) p.solid.delete();
      }
    }),
    validateLibraryTrack: (track: Posted) => validateLibraryTrack(wasm, track),
    sketchPlacements: () => [...(state?.placements ?? [])],
    preview: (project: Posted) => build(project, false),
    buildStats: () => ({ ...stats }),
    historySource: (id: string) => describeParts(historyInput(id), state!.project), // historyInput() needs the state
    forgetHistory,
    pick: pickedSurface,
    pickEdge: ({ id, historyId, triangle, point, tolerance }: Posted) => {
      const edge = pickFinishEdge(
        pickPart(id, historyId).solid,
        triangle,
        point,
      );
      if (!edge || edge.pickDistance! > tolerance) return null; // undefined > tolerance is false
      return describeEdge(edge);
    },
    restoredEdges: ({ id, historyId, edges }: Posted) => {
      const { solid } = pickPart(id, historyId);
      return edges.map((ref: FinishEdge) => {
        const edge = describeEdge(
          withRoundedCorner(topology(solid), resolveFinishEdge(solid, ref)),
        );
        // Perimeter selection follows the side originally clicked, even if
        // the worker found this crease from the opposite triangle on replay.
        if (
          !ref.circle &&
          edge.n1.reduce((sum, x, i) => sum + x * ref.n1[i], 0) < 0.99999
        ) {
          [edge.n1, edge.n2] = [edge.n2, edge.n1];
          [edge.a, edge.b] = [edge.b, edge.a];
          delete edge.halfEdge;
        }
        return edge;
      });
    },
    wallPicks: ({ id, historyId, walls }: Posted) =>
      wallPickSeeds(pickPart(id, historyId).solid, walls),
    ...meshReviewMethods(wasm),
    sectionView: sections.sectionView,
    closeSection: sections.closeSection,
    // The Wall thickness view: one value per triangle of a displayed part, mm.
    wallThickness: ({ positions, indices }: Posted) => {
      const measure = wallThicknessOf(wasm);
      if (!measure) throw new Error('The wall thickness check needs the desktop app\'s own geometry engine, which did not start.');
      return measure(positions, indices);
    },
    export: ({ mode, id }: Posted) => exported(mode, id),
    kit,
    keeperToolSTL: () => keeperToolSTL(wasm),
    // Loose off-road parts for other tracks, and the strip to try a car on.
    offroadSTL: ({ params, file }: Posted) => offroadSTL(wasm, params, file, encodeSTL),
    fitSamples: (params: Posted) => packFitSamples(wasm, params),
    crossingSample: (params: Posted) => {
      const solid = crossingCoupon(wasm, params);
      try {
        return printableSTL({ solid, role: 'road' }, encodeSTL, undefined,
          { mode: 'track', track: { params } } as KitProject);
      } finally {
        solid.delete();
      }
    },
    borderSTLs: () =>
      packBorderSTLs(state?.parts ?? [], encodeSTL, state?.project!), // no parts throws first
    barrierSTLs: () =>
      packBarrierSTLs(state?.parts ?? [], encodeSTL, state?.project!),
    offroadSTLs: () =>
      packOffroadSTLs(state?.parts ?? [], encodeSTL, state?.project!),
    supportSTLs: () =>
      packSupportSTLs(state?.parts ?? [], encodeSTL, state?.project!),
    testJoint: ({ params, which }: Posted) => {
      const { project } = applied();
      const pieces = buildTestJoint(wasm, params, which);
      try {
        const source = { ...project, track: { ...project.track, params } };
        return packKit(wasm, pieces, source, encodeSTL, 'source-track.slotfab');
      } finally {
        pieces.forEach((p) => p.solid.delete());
      }
    },
    suggest: ({
      id,
      // A setting the page leaves out comes from the applied project.
      params = applied().project.track.params,
      plate = applied().project.plate,
      plan = applied().project.track.plan,
    }: Posted) => chooseSegmentation(wasm, params, plan, plate, id),
    parse: ({ text, ext }: Posted) => parseDrawing(text, ext),
    // An imported drawing extruded: one STL per part (base and raised, or the whole).
    artSTL: (input: Posted) => {
      const parts = buildArtSolids(wasm, input);
      try {
        return parts.map(({ name, solid }) => ({ name, bytes: encodeSTL(solid) }));
      } finally {
        for (const p of parts) p.solid.delete();
      }
    },
    // The drawing as it is being shaped: each shape extruded by its role, or flat, for the live view.
    artPreview: ({ pieces }: Posted) => {
      const made = artPreviewSolids(wasm, pieces);
      try {
        return describeParts(
          made.map(({ id, role, solid }) => ({ id, name: id, role: 'art-' + role, solid })),
          { plate: state?.project.plate ?? { width: 200, depth: 200 } },
        );
      } finally {
        for (const p of made) p.solid.delete();
      }
    },
    flatImport: ({ lanes, heights, width, profile, road, widen }: Posted) =>
      inspectFlatImport({ lanes, heights }, width, profile, { road, widen }),
    dispose: () => {
      sections.dispose();
      dropPending();
      forgetHistory();
      release(state);
      pruneImports(null);
      state = null;
    },
  };
}
/** The geometry engine the worker runs: one method for each call the page makes. */
export type Engine = ReturnType<typeof createEngine>;
