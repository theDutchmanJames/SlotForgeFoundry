import { encodeSTL, parseSTL } from './editor.ts';
import { readSTLMesh } from './stl-mesh.ts';
import { analyseMesh, capBoundaries, solidFromMesh, type MeshData } from './mesh-topology.ts';
import { vdbOf } from './native/manifold.ts';
import type { Manifold, Wasm } from './types.ts';

/**
 * Rebuild's settings: the detail (voxel size) and the widest gap to close, in mm. thicken: instead of filling
 * what the model encloses, give its surface a wall this thick (a single sheet, a scanned shell).
 */
export interface RebuildChoices {
  detail: number;
  gap: number;
  thicken?: number;
  /** Keep parts thinner than the detail (at least the detail thick). On unless false. */
  thin?: boolean;
  /** Put the new corners back on the original surface, so edges and detail stay. On unless false. */
  snap?: boolean;
}

/**
 * The detail Rebuild starts at: a three-hundredth of the model's longest side, between 0.05 and 0.5 mm. Fine
 * enough to keep its shape, coarse enough to stay quick on a big model.
 */
export function rebuildDetail(positions: ArrayLike<number>) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], positions[i]);
    hi[i % 3] = Math.max(hi[i % 3], positions[i]);
  }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  return Math.min(0.5, Math.max(0.05, Math.round((size / 300) * 100) / 100));
}

/** The space a mesh's triangles enclose, as if it were closed (about right for one with a few holes). */
function enclosedVolume({ positions: p, indices }: MeshData) {
  let v = 0;
  for (let f = 0; f < indices.length; f += 3) {
    const a = 3 * indices[f], b = 3 * indices[f + 1], c = 3 * indices[f + 2];
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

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

/** A mesh's surface area, mm². */
function surfaceArea({ positions: p, indices: t }: MeshData) {
  let area = 0;
  for (let f = 0; f < t.length; f += 3) {
    const [a, b, c] = [t[f] * 3, t[f + 1] * 3, t[f + 2] * 3];
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]],
      w = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
  }
  return area;
}

export function meshReviewMethods(wasm: Wasm) {
  let session: { mesh: MeshData; analysis: MeshAnalysis } | null = null;
  // The last rebuilt solid and the settings it was made with, so Open uses the one the preview showed.
  let rebuilt: { key: string; solid: Manifold } | null = null;
  const forget = () => {
    rebuilt?.solid.delete();
    rebuilt = null;
  };
  function rebuild({ detail, gap, thicken = 0, thin = true, snap = true }: RebuildChoices) {
    if (!session) throw Error('Reopen the STL to inspect it again.');
    const vdb = vdbOf(wasm);
    if (!vdb) throw Error('Rebuild needs Foundry’s native geometry engine.');
    if (!(detail > 0)) throw Error('Choose a detail above 0 mm.');
    if (!(gap >= 0)) throw Error('Choose a gap of 0 mm or more.');
    if (!(thicken >= 0) || thicken > 50) throw Error('Choose a wall from above 0 to 50 mm thick.');
    // A wall needs a few voxels across it to come out whole.
    if (thicken && detail > thicken / 3)
      throw Error('A ' + thicken + ' mm wall needs a detail of ' + Math.floor((thicken / 3) * 1000 + 1e-6) / 1000 + ' mm or finer.');
    const key = [detail, gap, thicken, thin, snap].join('|');
    if (rebuilt?.key !== key) {
      forget();
      // A fan of triangles over each opening, from its first corner: only so the distance field reaches across
      // it (whether a point is inside is the winding number's, of the mesh as it is).
      const caps: number[] = [];
      for (const { vertices } of session.analysis.loops)
        for (let i = 1; i + 1 < vertices.length; i++) caps.push(vertices[0], vertices[i], vertices[i + 1]);
      rebuilt = {
        key,
        solid: thicken
          ? vdb.thicken(session.mesh.positions, session.mesh.indices, detail, thicken)
          : vdb.rebuild(session.mesh.positions, session.mesh.indices, detail, gap, Uint32Array.from(caps), thin ? detail : 0, snap),
      };
    }
    if (thicken) {
      if (rebuilt.solid.isEmpty()) throw Error('Nothing to thicken: this model has no surface the detail can see. Choose a finer detail.');
      return rebuilt.solid;
    }
    if (rebuilt.solid.isEmpty())
      throw Error('Nothing to rebuild: this model encloses no space. Give its surface a wall instead (Thicken the surface).');
    // Where an opening is wider than the detail can bridge, the inside runs out through it and little is left:
    // said, not shown as the result.
    const enclosed = Math.abs(enclosedVolume(session.mesh));
    if (enclosed > 0 && rebuilt.solid.volume() < enclosed * 0.25 && !thicken)
      throw Error('An opening is too wide to bridge at this detail. Choose a coarser detail (' + Math.round(detail * 3 * 100) / 100 + ' mm, say), or close gaps up to the opening\'s width.');
    // Kept thin, a model that encloses nothing (a sheet) comes out a skin only the detail thick: said, not
    // handed back, as that is too thin to print and Thicken is what it wants.
    if (thin && rebuilt.solid.volume() < surfaceArea(session.mesh) * detail * 1.5)
      throw Error('This model encloses no space: Rebuild keeps only a skin the detail thick. Give its surface a wall instead (Thicken the surface).');
    return rebuilt.solid;
  }
  return {
    // Whether Rebuild can run here (the native engine), and the detail it starts at.
    rebuildOffer: () => (vdbOf(wasm) && session ? { detail: rebuildDetail(session.mesh.positions) } : null),
    // The rebuilt model as the dialog shows it: every face is new, so none is marked as changed.
    previewSTLRebuild: (choices: RebuildChoices) => {
      const mesh = rebuild(choices).getMesh();
      const positions = new Float32Array(mesh.numVert * 3);
      for (let v = 0; v < mesh.numVert; v++) positions.set(mesh.position(v), 3 * v);
      return { positions, indices: mesh.triVerts, sourceFaces: new Int32Array(mesh.numTri).fill(-1), changed: new Uint32Array(), issue: '' };
    },
    finishSTLRebuild: (choices: RebuildChoices) => encodeSTL(rebuild(choices)),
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
      forget();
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
      forget();
      return true;
    },
  };
}
