// Native Manifold with manifold-3d's face. The add-on (native/src/addon.cc) is a thin layer of plain numbers and
// typed arrays; this builds the public classes on it the way manifold-3d's own bindings.js builds them on its
// WebAssembly layer: the same defaults, the same argument forms, the same errors. So the geometry code runs on
// either engine unchanged, and gives the same results (both are Manifold 3.5.5).
import type { ManifoldToplevel } from 'manifold-3d';

/** What the add-on exports (native/src/addon.cc). */
// any: the add-on is plain JavaScript values; each wrapper below gives them their manifold-3d types
type Addon = Record<string, any>;

type V2 = [number, number] | { x: number; y: number };
type V3 = [number, number, number] | { x: number; y: number; z: number };
const FILL: Record<string, number> = { EvenOdd: 0, NonZero: 1, Positive: 2, Negative: 3 };
const JOIN: Record<string, number> = { Square: 0, Round: 1, Miter: 2 };
const OP = { Add: 0, Subtract: 1, Intersect: 2, Compose: 3 };

const v2 = (v: V2 | number | undefined, y?: number): [number, number] => {
  if (Array.isArray(v)) return [v[0] ?? 0, v[1] ?? 0];
  if (typeof v === 'number') return [v || 0, y || 0];
  return v ? [v.x, v.y] : [0, 0];
};
const v3 = (v: V3 | number | undefined, y?: number, z?: number): [number, number, number] => {
  if (Array.isArray(v)) return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
  if (typeof v === 'number') return [v || 0, y || 0, z || 0];
  return v ? [v.x, v.y, v.z] : [0, 0, 0];
};
/** Polygons, or one simple polygon, as the add-on takes them: a Float64Array of x y per contour. */
function flatPolygons(polygons: unknown): Float64Array[] {
  // any: one polygon or a list of them, of [x, y] pairs or {x, y} points, as manifold-3d accepts
  let list = polygons as any[];
  if (list.length && (list[0].length < 3 || typeof list[0].x === 'number' || typeof list[0][0] === 'number')) list = [list];
  return list.map((poly) => {
    const flat = new Float64Array(poly.length * 2);
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      flat[2 * i] = Array.isArray(p) ? p[0] : p.x;
      flat[2 * i + 1] = Array.isArray(p) ? p[1] : p.y;
    }
    return flat;
  });
}
const fromFlat = (polys: Float64Array[]) =>
  polys.map((flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]] as [number, number]));

const MESSAGES: Record<string, string> = {
  NonFiniteVertex: 'Non-finite vertex',
  NotManifold: 'Not manifold',
  VertexOutOfBounds: 'Vertex index out of bounds',
  PropertiesWrongLength: 'Properties have wrong length',
  MissingPositionProperties: 'Less than three properties',
  MergeVectorsDifferentLengths: 'Merge vectors have different lengths',
  MergeIndexOutOfBounds: 'Merge index out of bounds',
  TransformWrongLength: 'Transform vector has wrong length',
  RunIndexWrongLength: 'Run index vector has wrong length',
  FaceIDWrongLength: 'Face ID vector has wrong length',
  InvalidConstruction: 'Manifold constructed with invalid parameters',
  ResultTooLarge: 'Result exceeds maximum size',
  InvalidTangents: 'Invalid halfedge tangents',
};
/** As manifold-3d's ManifoldError: an Error named ManifoldError, with the status as its code. */
export class ManifoldError extends Error {
  code: string;
  constructor(code: string) {
    super(MESSAGES[code] ?? 'Unknown error');
    this.name = 'ManifoldError';
    this.code = code;
  }
}

/** manifold-3d's Mesh, as its bindings.js defines it. */
class Mesh {
  numProp: number;
  triVerts: Uint32Array;
  vertProperties: Float32Array;
  mergeFromVert?: Uint32Array;
  mergeToVert?: Uint32Array;
  runIndex?: Uint32Array;
  runOriginalID?: Uint32Array;
  faceID?: Uint32Array;
  halfedgeTangent?: Float32Array;
  runTransform?: Float32Array;
  runFlags?: Uint8Array;
  tolerance: number;
  static addon: Addon;
  constructor({
    numProp = 3,
    triVerts = new Uint32Array(),
    vertProperties = new Float32Array(),
    mergeFromVert,
    mergeToVert,
    runIndex,
    runOriginalID,
    faceID,
    halfedgeTangent,
    runTransform,
    runFlags,
    tolerance = 0,
  }: Partial<Mesh> = {}) {
    Object.assign(this, { numProp, triVerts, vertProperties, mergeFromVert, mergeToVert, runIndex, runOriginalID, faceID, halfedgeTangent, runTransform, runFlags, tolerance });
    this.numProp = numProp;
    this.triVerts = triVerts;
    this.vertProperties = vertProperties;
    this.tolerance = tolerance;
  }
  get numTri() {
    return this.triVerts.length / 3;
  }
  get numVert() {
    return this.vertProperties.length / this.numProp;
  }
  get numRun() {
    return this.runOriginalID!.length;
  }
  merge() {
    const { changed, mesh } = Mesh.addon.merge(this);
    Object.assign(this, { ...mesh });
    return changed as boolean;
  }
  verts(tri: number) {
    return this.triVerts.subarray(3 * tri, 3 * (tri + 1));
  }
  position(vert: number) {
    return this.vertProperties.subarray(this.numProp * vert, this.numProp * vert + 3);
  }
  extras(vert: number) {
    return this.vertProperties.subarray(this.numProp * vert + 3, this.numProp * (vert + 1));
  }
  tangent(halfedge: number) {
    return this.halfedgeTangent!.subarray(4 * halfedge, 4 * (halfedge + 1));
  }
  transform(run: number) {
    const mat4 = new Array(16).fill(0);
    for (const col of [0, 1, 2, 3]) for (const row of [0, 1, 2]) mat4[4 * col + row] = this.runTransform![12 * run + 3 * col + row];
    mat4[15] = 1;
    return mat4;
  }
  backside(run: number) {
    return this.runFlags != null && run < this.runFlags.length && (this.runFlags[run] & 1) !== 0;
  }
  hasNormals(run: number) {
    return this.runFlags != null && run < this.runFlags.length && (this.runFlags[run] & 2) !== 0;
  }
}

/**
 * OpenVDB's tools, in the native engine only: a whole solid reshaped through its distance field, at a voxel
 * size (mm) that sets the detail. Each answers a new closed solid; the one given is kept.
 */
export interface Vdb {
  /** Grown (distance > 0) or shrunk (distance < 0) all round by the distance. */
  offset(solid: Manifold3d, distance: number, voxel: number): Manifold3d;
  /** Outside edges rounded, inside corners filled, or both, to the radius. */
  /** snap: what stays within half a voxel of the part put back exactly on it (its flat faces stay put). */
  round(solid: Manifold3d, radius: number, voxel: number, mode?: 'outside' | 'inside' | 'both', snap?: boolean): Manifold3d;
  /** Smoothed by mean curvature, the given number of times. */
  smooth(solid: Manifold3d, voxel: number, iterations?: number): Manifold3d;
  /**
   * A triangle mesh that need not be closed or clean (an imported STL), made one closed solid; gaps and slots
   * narrower than gap (mm) closed too. caps: triangles over its openings, so the field reaches across them.
   * thin: every part kept at least this thick (mm, 0: off), so a sheet thinner than the voxels stays. snap: the
   * new corners put back on the original surface where it is within a voxel, so its edges and detail stay.
   */
  rebuild(positions: Float32Array, triangles: Uint32Array, voxel: number, gap?: number, caps?: Uint32Array, thin?: number, snap?: boolean): Manifold3d;
  /**
   * The brush's Smooth by the part's shape: the corners that move put onto the part's surface smoothed around
   * them (strength: how far of the way). Answers new positions for the whole mesh; the rest stay.
   */
  smoothRegion(positions: Float32Array, triangles: Uint32Array, voxel: number, iterations: number, strength: number, moving: Uint32Array): Float32Array;
  /**
   * The same solid made again of even triangles about size (mm) across, from its distance field: for scans and
   * meshes of slivers. Edges sharper than the size come out rounded to about it.
   */
  remesh(solid: Manifold3d, size: number): Manifold3d;
  /** A surface with no inside given a wall of the thickness, half on either side of it, as one closed solid. */
  thicken(positions: Float32Array, triangles: Uint32Array, voxel: number, thickness: number): Manifold3d;
}
type Manifold3d = import('manifold-3d').Manifold;
/** OpenVDB's tools of a geometry module: there in the native engine, null on WebAssembly. */
export const vdbOf = (wasm: unknown): Vdb | null => (wasm as { vdb?: Vdb }).vdb ?? null;
/**
 * The wall thickness of every triangle of a surface (mm), from its middle straight into the part, by rays on
 * every core: in the native engine only. Infinity where no far side was found (an open surface).
 */
export type WallThickness = (positions: Float32Array, indices: Uint32Array) => Float32Array;
export const wallThicknessOf = (wasm: unknown): WallThickness | null => (wasm as { wallThickness?: WallThickness }).wallThickness ?? null;

/** The native engine as manifold-3d's module: CrossSection, Manifold, Mesh and the top-level functions. */
export function nativeToplevel(addon: Addon): ManifoldToplevel {
  Mesh.addon = addon;
  const CS = addon.CrossSection;
  const M = addon.Manifold;
  // any: the native classes' prototypes, given manifold-3d's methods here
  const csProto = CS.prototype as any;
  const mProto = M.prototype as any;
  const cross = (polygons: unknown, fillRule = 'Positive') =>
    polygons instanceof CS ? polygons : new CS(flatPolygons(polygons), FILL[fillRule] ?? 2);
  const checked = (out: { status(): string }) => {
    const status = out.status();
    if (status !== 'NoError') throw new ManifoldError(status);
    return out;
  };

  // ── CrossSection ──
  // any: inside these methods this is a native object, with the add-on's _-named methods too
  const csMethods: ThisType<any> = {
    translate(...vec: [V2 | number, number?]) {
      return this._translate(...v2(vec[0], vec[1]));
    },
    scale(vec: V2 | number) {
      return typeof vec === 'number' ? this._scale(vec, vec) : this._scale(...v2(vec));
    },
    mirror(vec: V2) {
      return this._mirror(...v2(vec));
    },
    transform(m: number[]) {
      return this._transform(m);
    },
    warp(func: (v: [number, number]) => void) {
      return this._warp(func);
    },
    bounds() {
      const b = this._bounds();
      return { min: [b[0], b[1]], max: [b[2], b[3]] };
    },
    offset(delta: number, joinType = 'Round', miterLimit = 2.0, circularSegments = 0) {
      return this._offset(delta, JOIN[joinType] ?? 0, miterLimit, circularSegments);
    },
    simplify(epsilon = 1e-6) {
      return this._simplify(epsilon);
    },
    extrude(height: number, nDivisions = 0, twistDegrees = 0.0, scaleTop: V2 | number = [1.0, 1.0], center = false) {
      const [sx, sy] = typeof scaleTop === 'number' ? [scaleTop, scaleTop] : v2(scaleTop);
      const man = addon.extrude(this._toPolygons(), height, nDivisions, twistDegrees, sx, sy);
      if (!center) return man;
      const moved = man.translate([0, 0, -height / 2]);
      man.delete();
      return moved;
    },
    revolve(circularSegments = 0, revolveDegrees = 360.0) {
      return addon.revolve(this._toPolygons(), circularSegments, revolveDegrees);
    },
    add(other: unknown) {
      return this._add(cross(other));
    },
    subtract(other: unknown) {
      return this._subtract(cross(other));
    },
    intersect(other: unknown) {
      return this._intersect(cross(other));
    },
    toPolygons() {
      return fromFlat(this._toPolygons());
    },
  };
  Object.assign(csProto, csMethods);
  const csBatch = (op: number) =>
    function (...args: unknown[]) {
      const list = (args.length === 1 ? args[0] : args) as unknown[];
      return addon.crossSectionBatch(list.map((cs) => cross(cs)), op);
    };
  function CrossSection(polygons: unknown, fillRule = 'Positive') {
    return new CS(flatPolygons(polygons), FILL[fillRule] ?? 2);
  }
  CrossSection.prototype = csProto;
  Object.defineProperty(CrossSection, Symbol.hasInstance, { value: (t: unknown) => t instanceof CS });
  Object.assign(CrossSection, {
    ofPolygons: (polygons: unknown, fillRule = 'Positive') => CrossSection(polygons, fillRule),
    square(...args: [(V2 | number)?, boolean?]) {
      const first = args[0];
      const size = first === undefined ? [1, 1] : typeof first === 'number' ? [first, first] : v2(first);
      return addon.square(size[0], size[1], args[1] || false);
    },
    circle: (radius: number, circularSegments = 0) => addon.circle(radius, circularSegments),
    compose: csBatch(OP.Compose),
    union: csBatch(OP.Add),
    difference: csBatch(OP.Subtract),
    intersection: csBatch(OP.Intersect),
    hull(...args: unknown[]) {
      const list = (args.length === 1 ? args[0] : args) as unknown[];
      const pts: number[] = [],
        sections: unknown[] = [];
      for (const cs of list) {
        // any: a cross-section, a point, a polygon or polygons, as manifold-3d's hull takes them
        const c = cs as any;
        if (c instanceof CS) sections.push(c);
        else if (Array.isArray(c) && c.length === 2 && typeof c[0] === 'number') pts.push(c[0], c[1]);
        else if (typeof c.x === 'number') pts.push(c.x, c.y);
        else for (const flat of flatPolygons(c)) pts.push(...flat);
      }
      return addon.crossSectionHull(new Float64Array(pts), sections);
    },
  });

  // ── Manifold ──
  // any: as for the cross-section methods above
  const mMethods: ThisType<any> = {
    translate(...vec: [V3 | number, number?, number?]) {
      return this._translate(...v3(vec[0], vec[1], vec[2]));
    },
    rotate(xOrVec: V3 | number, y?: number, z?: number) {
      return Array.isArray(xOrVec) ? this._rotate(...xOrVec) : this._rotate(xOrVec, y || 0, z || 0);
    },
    scale(vec: V3 | number) {
      return typeof vec === 'number' ? this._scale(vec, vec, vec) : this._scale(...v3(vec));
    },
    mirror(vec: V3) {
      return this._mirror(...v3(vec));
    },
    transform(m: number[]) {
      return this._transform(m);
    },
    trimByPlane(normal: V3, offset = 0) {
      return this._trimByPlane(...v3(normal), offset);
    },
    splitByPlane(normal: V3, offset = 0) {
      return this._splitByPlane(...v3(normal), offset);
    },
    slice(height = 0) {
      return new CS(this._slice(height), FILL.Positive);
    },
    project() {
      return new CS(this._project(), FILL.Positive);
    },
    rayCast(origin: V3, endpoint: V3) {
      return this._rayCast(...v3(origin), ...v3(endpoint));
    },
    boundingBox() {
      const b = this._boundingBox();
      return { min: [b[0], b[1], b[2]], max: [b[3], b[4], b[5]] };
    },
    simplify(tolerance = 0) {
      return this._simplify(tolerance);
    },
    smoothOut(minSharpAngle = 52.5, minSmoothness = 0) {
      return this._smoothOut(minSharpAngle, minSmoothness);
    },
    smoothByNormals(normalIdx = 0) {
      return this._smoothByNormals(normalIdx);
    },
    calculateNormals(normalIdx = 0, minSharpAngle = 52.5) {
      return this._calculateNormals(normalIdx, minSharpAngle);
    },
    warp(func: (v: [number, number, number]) => void) {
      return checked(this._warp(func));
    },
    warpBatch(func: (verts: Float64Array, count: number) => void) {
      return checked(this._warpBatch(func));
    },
    setProperties(numProp: number, func: unknown) {
      return this._setProperties(numProp, func);
    },
    getMesh(normalIdx = -1) {
      return new Mesh(this._getMesh(normalIdx));
    },
    withContext() {
      throw new Error('withContext is not available in Foundry’s native engine yet.');
    },
  };
  Object.assign(mProto, mMethods);
  const mBatch = (op: number) =>
    function (...args: unknown[]) {
      const list = (args.length === 1 ? args[0] : args) as unknown[];
      return addon.manifoldBatch(list, op);
    };
  function Manifold(mesh: unknown) {
    return checked(new M(mesh));
  }
  Manifold.prototype = mProto;
  Object.defineProperty(Manifold, Symbol.hasInstance, { value: (t: unknown) => t instanceof M });
  const union = mBatch(OP.Add);
  Object.assign(Manifold, {
    ofMesh: (mesh: unknown) => Manifold(mesh),
    tetrahedron: () => addon.tetrahedron(),
    cube(...args: [(V3 | number)?, boolean?]) {
      const first = args[0];
      const size = first === undefined ? [1, 1, 1] : typeof first === 'number' ? [first, first, first] : v3(first);
      return addon.cube(size[0], size[1], size[2], args[1] || false);
    },
    cylinder: (height: number, radiusLow: number, radiusHigh = -1.0, circularSegments = 0, center = false) =>
      addon.cylinder(height, radiusLow, radiusHigh, circularSegments, center),
    sphere: (radius: number, circularSegments = 0) => addon.sphere(radius, circularSegments),
    smooth: (mesh: unknown, sharpenedEdges: unknown[] = []) => addon.smooth(mesh, sharpenedEdges),
    extrude: (polygons: unknown, height: number, nDivisions = 0, twistDegrees = 0, scaleTop: V2 | number = [1, 1], center = false) =>
      cross(polygons).extrude(height, nDivisions, twistDegrees, scaleTop, center),
    revolve: (polygons: unknown, circularSegments = 0, revolveDegrees = 360) => cross(polygons).revolve(circularSegments, revolveDegrees),
    reserveIDs: (n: number) => addon.reserveIDs(n),
    union,
    // As manifold-3d: compose is union.
    compose: union,
    difference: mBatch(OP.Subtract),
    intersection: mBatch(OP.Intersect),
    levelSet: (sdf: (point: number[]) => number, bounds: { min: number[]; max: number[] }, edgeLength: number, level = 0, tolerance = -1) =>
      addon.levelSet(sdf, new Float64Array([...bounds.min, ...bounds.max]), edgeLength, level, tolerance),
    hull(...args: unknown[]) {
      const list = (args.length === 1 ? args[0] : args) as unknown[];
      const pts: number[] = [],
        solids: unknown[] = [];
      for (const m of list) {
        // any: a manifold, a point or a list of points, as manifold-3d's hull takes them
        const p = m as any;
        if (p instanceof M) solids.push(p);
        else if (Array.isArray(p) && p.length === 3 && typeof p[0] === 'number') pts.push(p[0], p[1], p[2]);
        else if (typeof p.x === 'number') pts.push(p.x, p.y, p.z);
        else for (const q of p) pts.push(...v3(q));
      }
      return addon.manifoldHull(new Float64Array(pts), solids);
    },
  });

  // OpenVDB: a solid's surface in (its positions alone), a closed solid out.
  const surface = (solid: { getMesh(): Mesh }) => {
    const mesh = solid.getMesh();
    if (mesh.numProp === 3) return [mesh.vertProperties, mesh.triVerts] as const;
    const pos = new Float32Array(mesh.numVert * 3);
    for (let v = 0; v < mesh.numVert; v++) pos.set(mesh.position(v), 3 * v);
    return [pos, mesh.triVerts] as const;
  };
  // The new surface as a solid, without the specks a distance field can leave at sharp corners: bodies smaller
  // than a voxel go (never the whole of it). A distance field puts small triangles everywhere, smooth or not:
  // they are thinned out where the surface stays within a tenth of a voxel (about 40 times fewer on a ball).
  const solidOf = (out: { vertProperties: Float32Array; triVerts: Uint32Array }, voxel: number) => {
    const mesh = new Mesh({ numProp: 3, vertProperties: out.vertProperties, triVerts: out.triVerts });
    mesh.merge();
    const dense = Manifold(mesh) as unknown as Manifold3d;
    const solid = dense.simplify(voxel / 10);
    dense.delete();
    const bodies = solid.decompose();
    const kept = bodies.filter((b) => b.volume() > voxel ** 3);
    if (!kept.length || kept.length === bodies.length) {
      bodies.forEach((b) => b.delete());
      return solid;
    }
    const whole = (Manifold as unknown as { union(list: Manifold3d[]): Manifold3d }).union(kept);
    bodies.forEach((b) => b.delete());
    solid.delete();
    return whole;
  };
  const vdb: Vdb = {
    offset: (solid, distance, voxel) => solidOf(addon.vdbOffset(...surface(solid as never), voxel, distance), voxel),
    round: (solid, radius, voxel, mode = 'both', snap = false) =>
      solidOf(addon.vdbRound(...surface(solid as never), voxel, radius, mode, snap), snap ? voxel / 4 : voxel),
    smooth: (solid, voxel, iterations = 3) => solidOf(addon.vdbSmooth(...surface(solid as never), voxel, iterations), voxel),
    // A snapped surface is already on the original: thinning it out would move it off again by up to the tolerance.
    rebuild: (positions, triangles, voxel, gap = 0, caps, thin = 0, snap = false) =>
      solidOf(addon.vdbRebuild(positions, triangles, voxel, gap, caps, thin, snap), snap ? voxel / 4 : voxel),
    smoothRegion: (positions, triangles, voxel, iterations, strength, moving) => addon.vdbSmoothRegion(positions, triangles, voxel, iterations, strength, moving),
    // Not thinned out afterwards as the others are: the point is triangles of one size.
    remesh: (solid, size) => {
      const out = addon.vdbOffset(...surface(solid as never), size, 0);
      const mesh = new Mesh({ numProp: 3, vertProperties: out.vertProperties, triVerts: out.triVerts });
      mesh.merge();
      return Manifold(mesh) as unknown as Manifold3d;
    },
    thicken: (positions, triangles, voxel, thickness) => solidOf(addon.vdbThicken(positions, triangles, voxel, thickness), voxel),
  };

  const triangulate = (polygons: unknown, epsilon = -1, allowConvex = true) => {
    const flat: Uint32Array = addon.triangulate(flatPolygons(polygons), epsilon, allowConvex);
    return Array.from({ length: flat.length / 3 }, (_, i) => [flat[3 * i], flat[3 * i + 1], flat[3 * i + 2]]);
  };
  return {
    CrossSection,
    Manifold,
    Mesh,
    triangulate,
    setMinCircularAngle: addon.setMinCircularAngle,
    setMinCircularEdgeLength: addon.setMinCircularEdgeLength,
    setCircularSegments: addon.setCircularSegments,
    getCircularSegments: addon.getCircularSegments,
    resetToCircularDefaults: addon.resetToCircularDefaults,
    ManifoldError,
    vdb,
    wallThickness: addon.wallThickness as WallThickness,
    setup() {},
  } as unknown as ManifoldToplevel;
}
