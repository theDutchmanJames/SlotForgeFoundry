import { encodeSTL, parseSTL } from './editor.ts';
import { readSTLMesh } from './stl-mesh.ts';
import { analyseMesh, capBoundaries, solidFromMesh, type MeshData } from './mesh-topology.ts';
import type { Wasm } from './types.ts';

/** What analyseMesh() finds in a mesh. */
type MeshAnalysis = ReturnType<typeof analyseMesh>;
/** The page's repair choices: shells to remove or turn over, boundaries to fill. Ids are checked here. */
export interface RepairChoices {
  remove?: number[];
  fill?: number[];
  reverse?: number[];
  /** Turn every face to agree with its shell. */
  winding?: boolean;
}

function validSolid(wasm: Wasm, mesh: MeshData) {
  const solid = solidFromMesh(wasm, mesh);
  try {
    return encodeSTL(solid);
  } finally {
    solid.delete();
  }
}

export function repairMesh(wasm: Wasm, mesh: MeshData, analysis: MeshAnalysis, choices: RepairChoices) {
  const removed = new Set(choices.remove ?? []),
    fill = new Set(choices.fill ?? []);
  const reverse = new Set(choices.reverse ?? []);
  const { component, components, loops, orient } = analysis;
  const indices: number[] = [],
    sourceFaces: number[] = [],
    changed: number[] = [];
  for (const id of [...removed, ...reverse])
    if (!Number.isInteger(id) || !components[id])
      throw Error('Choose an existing component.');
  for (let f = 0; f < component.length; f++) {
    const id = component[f];
    if (removed.has(id)) continue;
    const [a, b, c] = mesh.indices.subarray(3 * f, 3 * f + 3);
    const flip = Boolean(choices.winding && orient[f]) !== reverse.has(id);
    if (flip) changed.push(indices.length / 3);
    indices.push(a, flip ? c : b, flip ? b : c);
    sourceFaces.push(f);
  }
  const boundaries: number[][] = [];
  for (const id of fill) {
    const loop = loops[id];
    if (!Number.isInteger(id) || !loop)
      throw Error('Choose an existing boundary.');
    const shell = component[loop.faces[0]];
    if (removed.has(shell)) continue;
    boundaries.push(
      reverse.has(shell) ? [...loop.vertices].reverse() : loop.vertices,
    );
  }
  const cap = capBoundaries(wasm, mesh.positions, boundaries);
  for (let i = 0; i < cap.length; i += 3) {
    changed.push(indices.length / 3);
    indices.push(cap[i], cap[i + 1], cap[i + 2]);
    sourceFaces.push(-1);
  }
  return {
    positions: mesh.positions,
    indices: Uint32Array.from(indices),
    sourceFaces: Int32Array.from(sourceFaces),
    changed: Uint32Array.from(changed),
  };
}

export function meshReviewMethods(wasm: Wasm) {
  let session: { mesh: MeshData; analysis: MeshAnalysis } | null = null;
  return {
    checkSTL: (bytes: ArrayBuffer | ArrayBufferView) => {
      let solid;
      try {
        solid = parseSTL(wasm, bytes);
        return true;
      } catch {
        return false;
      } finally {
        solid?.delete();
      }
    },
    inspectSTL: (bytes: ArrayBuffer | ArrayBufferView) => {
      session = null;
      const mesh = readSTLMesh(bytes),
        analysis = analyseMesh(mesh);
      session = { mesh, analysis };
      return {
        ...mesh,
        components: analysis.components,
        component: analysis.component,
        orient: analysis.orient,
        loops: analysis.loops.map((loop) => Uint32Array.from(loop.vertices)),
        loopComponents: analysis.loops.map(
          (loop) => analysis.component[loop.faces[0]],
        ),
        openChains: analysis.openChains,
        conflicts: analysis.conflicts,
        nonManifold: analysis.nonManifold,
      };
    },
    previewSTLRepair: (choices: RepairChoices) => {
      if (!session) throw Error('Reopen the STL to inspect it again.');
      const preview = repairMesh(wasm, session.mesh, session.analysis, choices);
      let issue = '',
        solid;
      try {
        solid = solidFromMesh(wasm, preview);
      } catch (error) {
        issue = (error as Error).message;
      } finally {
        solid?.delete();
      }
      return { ...preview, issue };
    },
    finishSTLRepair: (choices: RepairChoices) => {
      if (!session) throw Error('Reopen the STL to inspect it again.');
      const repaired = repairMesh(
        wasm,
        session.mesh,
        session.analysis,
        choices,
      );
      return validSolid(wasm, repaired);
    },
    closeSTLReview: () => {
      session = null;
      return true;
    },
  };
}
