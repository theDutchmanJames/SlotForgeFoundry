import type { Mat4, Mesh } from 'manifold-3d';
import type { CrossSection, Manifold, Own, Ring, Vec3, Wasm } from '../types.ts';
import type { SurfaceFrame } from './text-relief.ts';
import { vdbOf } from '../native/manifold.ts';

/**
 * A solid grown (distance > 0) or shrunk all round. A detailed part (curves, a scan) goes through its distance
 * field on the native engine: many times faster than a Minkowski sum with a ball on such a part, and closer to
 * the true wall, at a tenth of the distance for detail. A part of few flat faces keeps the exact Minkowski way,
 * which is quick for it.
 */
export function offsetSolid(wasm: Wasm, solid: Manifold, distance: number, own: Own) {
  const vdb = vdbOf(wasm);
  const r = Math.abs(distance);
  if (vdb && solid.numTri() > 1000) {
    const box = solid.boundingBox();
    const size = Math.max(...box.max.map((x, i) => x - box.min[i]));
    return own(vdb.offset(solid, distance, Math.max(r / 10, size / 1000)));
  }
  const ball = own(wasm.Manifold.sphere(r, 24));
  return own(distance < 0 ? solid.minkowskiDifference(ball) : solid.minkowskiSum(ball));
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function supportingPlanes(mesh: Mesh, visit: (normal: Vec3, distance: number) => void) {
  const { vertProperties: v, triVerts: ids, numProp: stride } = mesh;
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i] * stride,
      b = ids[i + 1] * stride,
      c = ids[i + 2] * stride;
    const ux = v[b] - v[a],
      uy = v[b + 1] - v[a + 1],
      uz = v[b + 2] - v[a + 2];
    const vx = v[c] - v[a],
      vy = v[c + 1] - v[a + 1],
      vz = v[c + 2] - v[a + 2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    const size = Math.hypot(x, y, z);
    if (!size) continue;
    const n: Vec3 = [x / size, y / size, z / size],
      p: Vec3 = [v[a], v[a + 1], v[a + 2]];
    visit(n, dot(n, p));
  }
}

// A convex solid is the intersection of its face half-spaces. Offsetting
// their support distances gives a uniform shell, even on dense angled facets.
// Polar duality computes that intersection with two hulls instead of one
// full mesh Boolean per face. Coordinates are local to an interior witness.
function convexCavity(wasm: Wasm, local: Manifold, profile: CrossSection, below: CrossSection, t: number, epsilon: number, own: Own) {
  const bounds = local.boundingBox();
  if (
    bounds.max[2] > epsilon * 3 ||
    own(below.subtract(own(profile.offset(12 * epsilon)))).area() >
      profile.area() * 1e-5
  )
    return null;
  const hull = own(local.hull());
  if (
    hull.volume() - local.volume() >
    Math.max(hull.volume() * 1e-7, hull.surfaceArea() * epsilon)
  )
    return null;
  const mesh = hull.getMesh(),
    center: Vec3 = [0, 0, 0],
    count = mesh.vertProperties.length / mesh.numProp;
  for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp)
    for (let j = 0; j < 3; j++) center[j] += mesh.vertProperties[i + j] / count;
  const dual: Vec3[] = [];
  let feasible = true;
  supportingPlanes(mesh, (n, h) => {
    const isOpening = n[2] > 0.999999 && Math.abs(h) < epsilon * 8;
    const gap = h - dot(n, center) + (isOpening ? t : -t);
    if (gap <= epsilon) feasible = false;
    else dual.push(n.map((a) => a / gap) as Vec3);
  });
  if (!feasible || dual.length < 4) return null;
  const polar = own(wasm.Manifold.hull(dual));
  if (polar.isEmpty() || polar.status() !== 'NoError') return null;
  const verts: Vec3[] = [];
  supportingPlanes(polar.getMesh(), (n, h) => {
    if (h <= 0) feasible = false;
    else verts.push(n.map((v, i) => center[i] + v / h) as Vec3);
  });
  if (!feasible || verts.length < 4) return null;
  const inner = own(wasm.Manifold.hull(verts));
  return inner.isEmpty() || inner.status() !== 'NoError' ? null : inner;
}

// Work in the opening's local frame so the wall setting is independent of
// the model's orientation. Only a cavity connected to that opening is cut.
export function hollowFromOpening(wasm: Wasm, source: Manifold, op: { thickness: number; loops: Ring[] }, frame: SurfaceFrame, own: Own) {
  const t = op.thickness;
  if (!Number.isFinite(t) || t <= 0)
    throw Error('Enter a positive wall thickness.');
  const { u, v, normal: n, location: p } = frame;
  const local = own(
    source.transform([
      u[0],
      v[0],
      n[0],
      0,
      u[1],
      v[1],
      n[1],
      0,
      u[2],
      v[2],
      n[2],
      0,
      -dot(u, p),
      -dot(v, p),
      -dot(n, p),
      1,
    ]),
  );
  const box = local.boundingBox();
  const epsilon = Math.max(
    local.tolerance() * 4,
    Math.max(...box.max.map((x, i) => x - box.min[i])) * 1e-7,
  );
  const profile = own(new wasm.CrossSection(op.loops, 'EvenOdd'));
  const mouth = own(profile.offset(-t, 'Round'));
  if (mouth.isEmpty() || t <= epsilon)
    throw Error(
      'This wall thickness leaves no usable opening. Choose a wider face or a different thickness.',
    );
  const stockBelow = own(local.slice(-epsilon)),
    stockAbove = own(local.slice(epsilon));
  const probe = own(mouth.intersect(stockBelow));
  if (
    probe.area() < mouth.area() * 0.99 ||
    own(mouth.intersect(stockAbove)).area() > mouth.area() * 0.01
  )
    throw Error(
      'The selected opening has changed. Select its current flat face again.',
    );

  // Extend the mouth temporarily. Eroding the extended stock maintains the
  // requested side and floor thickness while opening exactly the picked face.
  let core = convexCavity(wasm, local, profile, stockBelow, t, epsilon, own);
  if (!core) {
    const extension = own(
      own(profile.extrude(2 * t + epsilon)).translate([0, 0, -epsilon]),
    );
    const extended = own(local.add(extension));
    core = offsetSolid(wasm, extended, -t, own);
  }
  // Keep the cutter's overlap past the top plane. Clipping to the stock
  // first can leave a microscopic film when exporting the mouth to Float32.
  const reachable = core
    .decompose()
    .map(own)
    .filter((piece) => {
      const section = own(piece.slice(-epsilon));
      return !own(section.intersect(mouth)).isEmpty();
    });
  if (!reachable.length)
    throw Error(
      'There is no room for a cavity below this opening. Reduce the wall thickness.',
    );
  const inner =
    reachable.length === 1 ? reachable[0] : own(wasm.Manifold.union(reachable));
  const cavity = own(inner.transform([...u, 0, ...v, 0, ...n, 0, ...p, 1]));
  const result = own(source.subtract(cavity));
  if (
    result.status() !== 'NoError' ||
    result.isEmpty() ||
    !(result.volume() < source.volume())
  )
    throw Error('Hollowing could not make a printable wall at this thickness.');
  return result;
}

/** Which way a shell's walls go from the part's surface: in, out, or half each way. */
export type ShellDirection = 'inside' | 'outside' | 'both';
/** An opening of a shell: a flat face of the part, in its own frame. */
export interface ShellOpening {
  frame: SurfaceFrame;
  loops: Ring[];
}
const toLocal = (f: SurfaceFrame): Mat4 => {
  const { u, v, normal: n, location: p } = f;
  return [u[0], v[0], n[0], 0, u[1], v[1], n[1], 0, u[2], v[2], n[2], 0, -dot(u, p), -dot(v, p), -dot(n, p), 1] as Mat4;
};
const toWorld = (f: SurfaceFrame): Mat4 => [...f.u, 0, ...f.v, 0, ...f.normal, 0, ...f.location, 1] as Mat4;

/**
 * A shell, as in a CAD program: walls `thickness` thick, inside the part, outside it or half each way, with
 * any number of its flat faces left open (none: a closed hollow, sealed inside). One opening with the walls
 * inside is hollowFromOpening, as it always was.
 */
export function shellSolid(wasm: Wasm, source: Manifold, op: { thickness: number; direction?: ShellDirection; openings: ShellOpening[] }, own: Own) {
  const t = op.thickness,
    direction = op.direction ?? 'inside';
  if (!Number.isFinite(t) || t <= 0) throw Error('Enter a positive wall thickness.');
  if (!['inside', 'outside', 'both'].includes(direction)) throw Error('Choose the walls inside, outside or both.');
  if (direction === 'inside' && op.openings.length === 1)
    return hollowFromOpening(wasm, source, { thickness: t, loops: op.openings[0].loops }, op.openings[0].frame, own);
  const inner = direction === 'inside' ? t : direction === 'both' ? t / 2 : 0,
    outer = t - inner;
  const box = source.boundingBox();
  const epsilon = Math.max(source.tolerance() * 4, Math.max(...box.max.map((x, i) => x - box.min[i])) * 1e-7);
  // Each opening reaches past its face, further than the outer wall, so the cavity opens through it.
  const reach = 2 * t + epsilon;
  const mouths: Manifold[] = [],
    wide: Manifold[] = [];
  let extended = source;
  for (const { frame, loops } of op.openings) {
    const local = own(source.transform(toLocal(frame)));
    const profile = own(new wasm.CrossSection(loops, 'EvenOdd'));
    const below = own(local.slice(-epsilon)),
      above = own(local.slice(epsilon));
    if (own(profile.intersect(below)).area() < profile.area() * 0.99 || own(profile.intersect(above)).area() > profile.area() * 0.01)
      throw Error('An opening of the shell has changed. Select its current flat face again.');
    if (inner > 0 && own(profile.offset(-inner, 'Round')).isEmpty())
      throw Error('This wall thickness leaves no usable opening. Choose a wider face or a thinner wall.');
    const place = (m: Manifold) => own(m.transform(toWorld(frame)));
    extended = own(extended.add(place(own(own(profile.extrude(reach)).translate([0, 0, -epsilon])))));
    // The same, wider than the face: where two of these meet, beyond an edge two openings share, the corner
    // between them is open too (no strip of wall left along that edge).
    wide.push(place(own(own(own(profile.offset(reach, 'Miter')).extrude(reach)).translate([0, 0, -epsilon]))));
    // Just above the face, outside the part: a piece of the cavity there opens through this face.
    mouths.push(place(own(own(profile.extrude(Math.max(t / 2, epsilon * 4))).translate([0, 0, epsilon * 2]))));
  }
  for (let i = 0; i < wide.length; i++)
    for (let j = i + 1; j < wide.length; j++) {
      const corner = own(wide[i].intersect(wide[j]));
      if (!corner.isEmpty()) extended = own(extended.add(corner));
    }
  const core = inner > 0 ? offsetSolid(wasm, extended, -inner, own) : extended;
  // With openings only the cavity they reach is cut; a closed hollow keeps every one.
  const pieces = core
    .decompose()
    .map(own)
    .filter((piece) => !mouths.length || mouths.some((m) => !own(piece.intersect(m)).isEmpty()));
  if (!pieces.length) throw Error('There is no room for a cavity at this wall thickness. Choose a thinner wall.');
  const cavity = pieces.length === 1 ? pieces[0] : own(wasm.Manifold.union(pieces));
  let walls = outer > 0 ? offsetSolid(wasm, source, outer, own) : source;
  // Walls outside end flush with an open face, as a CAD shell's do, not in a rounded rim above it: what
  // grew past that face's plane goes (the part itself stays).
  if (outer > 0 && wide.length) {
    const past = wide.map((w) => own(w.subtract(source)));
    walls = own(walls.subtract(past.length === 1 ? past[0] : own(wasm.Manifold.union(past))));
  }
  const result = own(walls.subtract(cavity));
  if (result.status() !== 'NoError' || result.isEmpty() || !(result.volume() < walls.volume() - 1e-9))
    throw Error('The shell could not make a printable wall at this thickness.');
  return result;
}

/** A hollow's extras: drain holes through its floor, and a gyroid lattice inside its cavity. */
export interface HollowExtras {
  drain?: { count: number; diameter: number };
  infill?: { cell: number; wall: number };
}
export function checkHollowExtras(op: HollowExtras) {
  if (op.drain != null) {
    const { count, diameter } = op.drain;
    if (!Number.isInteger(count) || count < 1 || count > 4) throw Error('Choose 1 to 4 drain holes.');
    if (!(diameter >= 0.5 && diameter <= 20)) throw Error('Choose drain holes 0.5 to 20 mm across.');
  }
  if (op.infill != null) {
    const { cell, wall } = op.infill;
    if (!(cell >= 2 && cell <= 50)) throw Error('Choose a lattice cell of 2 to 50 mm.');
    if (!(wall >= 0.2 && wall < cell / 2)) throw Error('Choose a lattice wall from 0.2 mm to under half its cell.');
  }
}

/**
 * Drain holes and a lattice for a hollowed part (shell: the part with its cavity, source: the part before).
 * Drain holes: round holes straight down from the cavity's lowest places through whatever is below, so resin
 * or powder runs out of the cavity as the part is printed. Lattice: a gyroid sheet about the wall thick, with
 * cells of the size given, filling the cavity and joined to its walls: it holds up a large hollow's roof.
 */
export function hollowExtras(wasm: Wasm, source: Manifold, shell: Manifold, op: HollowExtras, own: Own) {
  checkHollowExtras(op);
  if (!op.drain && !op.infill) return shell;
  // The cavity: what the part and its walls take up, less the walls.
  const cavity = own(own(source.add(shell)).subtract(shell));
  if (cavity.isEmpty()) throw Error('There is no cavity for drain holes or a lattice.');
  let out = shell;
  // The cavity's channels round a lattice (a gyroid parts it in two): each wants a drain hole.
  let channels: Manifold[] = [];
  if (op.infill) {
    const { cell, wall } = op.infill;
    const k = (2 * Math.PI) / cell;
    const box = cavity.boundingBox();
    // The gyroid's slope is about 1.2 k on its surface: the value over that is roughly the distance to it.
    const sheet = own(
      wasm.Manifold.levelSet(
        ([x, y, z]) => wall / 2 - Math.abs(Math.sin(k * x) * Math.cos(k * y) + Math.sin(k * y) * Math.cos(k * z) + Math.sin(k * z) * Math.cos(k * x)) / (1.2 * k),
        { min: box.min.map((v) => v - wall) as Vec3, max: box.max.map((v) => v + wall) as Vec3 },
        Math.min(wall / 2, cell / 12),
      ),
    );
    // Cut to the whole part, not the cavity: it runs into the walls rather than grazing them (a graze leaves
    // slivers of no size).
    const inside = own(sheet.intersect(own(source.add(shell))));
    if (own(inside.intersect(cavity)).isEmpty()) throw Error('The cavity is smaller than one lattice cell. Choose a smaller cell.');
    out = own(out.add(inside));
    // Where the lattice meets the cavity's corners it can seal off small pockets, which would trap resin:
    // filled. (The gyroid's two big labyrinths stay open.)
    const open = own(cavity.subtract(inside)).decompose().map(own);
    const pockets = open.filter((p) => p.volume() < cell ** 3 * 0.02);
    channels = open.filter((p) => !pockets.includes(p)).sort((a, b) => b.volume() - a.volume());
    if (pockets.length) out = own(out.add(pockets.length === 1 ? pockets[0] : own(wasm.Manifold.union(pockets))));
  }
  if (op.drain) {
    const { count, diameter } = op.drain;
    const box = cavity.boundingBox();
    // A solid's corners, as points.
    const corners = (m: Manifold) => {
      const mesh = m.getMesh(),
        pts: number[][] = [];
      for (let v = 0; v < mesh.numVert; v++) pts.push([0, 1, 2].map((c) => mesh.vertProperties[v * mesh.numProp + c]));
      return pts;
    };
    const lowestOf = (pts: number[][]) => pts.reduce((a, b) => (b[2] < a[2] ? b : a));
    // With a lattice, one hole goes to each of its channels first (lowest first), so every channel drains: at
    // the channel's lowest corner, where it meets the floor.
    const chosen = channels
      .map((c) => lowestOf(corners(c)))
      .sort((a, b) => a[2] - b[2])
      .slice(0, count);
    // The rest, or all without a lattice: among the cavity's low places, as far from those chosen as can be,
    // pulled in from its edge by the hole's radius so the hole is round where it meets the cavity.
    const all = corners(cavity);
    const lowest = lowestOf(all);
    const low = all.filter((p) => p[2] <= lowest[2] + Math.max(diameter, (box.max[2] - box.min[2]) * 0.05));
    const cx = (box.min[0] + box.max[0]) / 2,
      cy = (box.min[1] + box.max[1]) / 2;
    const pulled = (p: number[]) => {
      const d = Math.hypot(cx - p[0], cy - p[1]) || 1,
        pull = Math.min(diameter, d);
      return [p[0] + ((cx - p[0]) / d) * pull, p[1] + ((cy - p[1]) / d) * pull, p[2]];
    };
    if (!chosen.length) chosen.push(pulled(lowest));
    while (chosen.length < count) {
      let best: number[] | null = null,
        far = diameter * 2;
      for (const p of low) {
        const d = Math.min(...chosen.map((c) => Math.hypot(p[0] - c[0], p[1] - c[1])));
        if (d > far) (far = d), (best = p);
      }
      if (!best) break;
      chosen.push(pulled(best));
    }
    const bottom = Math.min(shell.boundingBox().min[2], box.min[2]) - 1;
    for (const [x, y, z] of chosen) {
      const top = z + diameter;
      const hole = own(own(wasm.Manifold.cylinder(top - bottom, diameter / 2, diameter / 2, 32)).translate([x, y, bottom]));
      out = own(out.subtract(hole));
    }
  }
  return out;
}

/**
 * Reduce triangles: fewer triangles within a surface deviation, or (remesh, mm) the part made again of even
 * triangles about that size across, from its distance field, on the native engine.
 */
export function simplifySolid(source: Manifold, op: { deviation: number; triangleTarget?: number | null; remesh?: number }, own: Own, wasm?: Wasm) {
  if (op.remesh != null) {
    if (!(op.remesh > 0) || !Number.isFinite(op.remesh)) throw Error('Choose a triangle size above 0 mm.');
    const vdb = wasm && vdbOf(wasm);
    if (!vdb) throw Error('Even triangles need Foundry’s native geometry engine.');
    const out = own(vdb.remesh(source, op.remesh));
    if (out.isEmpty() || out.status() !== 'NoError') throw Error('At this triangle size nothing of the part is left. Choose a smaller size.');
    return out;
  }
  const count = source.numTri();
  if (!(op.deviation > 0) || !Number.isFinite(op.deviation))
    throw Error('Enter a positive surface deviation in millimetres.');
  if (
    op.triangleTarget != null &&
    (!Number.isSafeInteger(op.triangleTarget) ||
      op.triangleTarget < 4 ||
      op.triangleTarget >= count)
  )
    throw Error('Choose a triangle target between 4 and ' + (count - 1) + '.');
  // The kernel's tolerance-bounded collapse preserves topology. A target
  // is a budget within that tolerance, never permission to erase detail.
  let best = source.simplify(op.deviation);
  try {
    if (best.status() !== 'NoError' || best.isEmpty() || best.volume() <= 0)
      throw Error(
        'This deviation removes too much of the model. Choose a smaller value.',
      );
    if (op.triangleTarget != null && best.numTri() > op.triangleTarget)
      throw Error(
        'At this deviation the part needs ' +
          best.numTri() +
          ' triangles. Raise the target or allow more surface deviation.',
      );
    if (best.numTri() >= count)
      throw Error(
        'The mesh already needs all ' +
          count +
          ' triangles at this deviation. Increase the deviation to reduce it.',
      );
    if (op.triangleTarget != null) {
      let low = 0,
        high = op.deviation;
      for (let i = 0; i < 8 && best.numTri() < op.triangleTarget; i++) {
        const mid = (low + high) / 2;
        const candidate = source.simplify(mid);
        if (
          candidate.status() === 'NoError' &&
          candidate.numTri() > 0 &&
          candidate.numTri() <= op.triangleTarget
        ) {
          best.delete();
          best = candidate;
          high = mid;
        } else {
          candidate.delete();
          low = mid;
        }
      }
    }
    return own(best);
  } catch (error) {
    best.delete();
    throw error;
  }
}
