// The arc a curved piece was made on, read from its mesh: the centre, and the
// angles of its two ends, counterclockwise from +X as the radial split takes them.
//
// The upright faces of a curved wall each face the centre, so the lines along
// their normals meet there; the ends are the upright faces whose planes run
// through it. Faces that don't agree (an end, a tab's front) are left out by
// weighting them down in turn. A straight piece, whose normals never meet, has
// no arc.

export interface EstimatedArc {
  center: [number, number];
  start: number;
  end: number;
  mid: number;
}

interface Upright {
  // A point on the face, its normal across the plate (unit) and its area.
  x: number;
  y: number;
  nx: number;
  ny: number;
  area: number;
}

const round = (v: number, step = 1e-3) => +(Math.round(v / step) * step).toFixed(6);

export function estimateArc(positions: ArrayLike<number>, indices: ArrayLike<number>): EstimatedArc | null {
  if (indices.length < 3) return null;
  // A flat face's triangles together: only the middle of the whole face lies
  // on the line from the centre (a triangle's own middle is off to one side).
  const planes = new Map<string, Upright>();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2];
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const across = Math.hypot(nx, ny), twice = Math.hypot(across, nz);
    for (const k of [a, b, c]) {
      x0 = Math.min(x0, positions[k]); x1 = Math.max(x1, positions[k]);
      y0 = Math.min(y0, positions[k + 1]); y1 = Math.max(y1, positions[k + 1]);
    }
    // Upright within about 6°.
    if (!(twice > 0) || Math.abs(nz) > 0.1 * twice) continue;
    const ux1 = nx / across, uy1 = ny / across, area = twice / 2;
    const x = (positions[a] + positions[b] + positions[c]) / 3,
      y = (positions[a + 1] + positions[b + 1] + positions[c + 1]) / 3;
    const key = Math.round(Math.atan2(uy1, ux1) * 1800 / Math.PI) + ' ' + Math.round((x * ux1 + y * uy1) * 50);
    const f = planes.get(key);
    if (!f) planes.set(key, { x: x * area, y: y * area, nx: ux1 * area, ny: uy1 * area, area });
    else { f.x += x * area; f.y += y * area; f.nx += ux1 * area; f.ny += uy1 * area; f.area += area; }
  }
  const faces: Upright[] = [...planes.values()].map((f) => {
    const n = Math.hypot(f.nx, f.ny);
    return { x: f.x / f.area, y: f.y / f.area, nx: f.nx / n, ny: f.ny / n, area: f.area };
  });
  const size = Math.hypot(x1 - x0, y1 - y0);
  if (faces.length < 3 || !(size > 0)) return null;
  const tol = Math.max(size * 2e-3, 0.05);
  // How far a point is from a face's normal line.
  const off = (f: Upright, x: number, y: number) => Math.abs((x - f.x) * f.ny - (y - f.y) * f.nx);
  // Candidates: where two of the larger faces' normal lines cross. The one
  // most of the upright area agrees with wins; a few thousand faces judge it.
  const big = [...faces].sort((p, q) => q.area - p.area).slice(0, 100);
  const step = Math.max(1, Math.floor(faces.length / 1500)),
    judges = faces.filter((_, i) => i % step === 0);
  let best: [number, number] | null = null,
    bestScore = 0;
  for (let i = 0; i < big.length; i++)
    for (let j = i + 1; j < big.length; j++) {
      const f = big[i], g = big[j];
      const cross = f.nx * g.ny - f.ny * g.nx;
      // Lines within about 3° of each other cross too far out to trust.
      if (Math.abs(cross) < 0.05) continue;
      const t = ((g.x - f.x) * g.ny - (g.y - f.y) * g.nx) / cross;
      const x = f.x + t * f.nx, y = f.y + t * f.ny;
      let score = 0;
      for (const h of judges) if (off(h, x, y) <= tol) score += h.area;
      if (score > bestScore) { bestScore = score; best = [x, y]; }
    }
  if (!best) return null;
  // Then the point nearest the agreeing lines, by least squares.
  let centre = best;
  for (let pass = 0; pass < 3; pass++) {
    let a = 0, b = 0, d = 0, px = 0, py = 0, n = 0;
    for (const f of faces) {
      if (off(f, ...centre) > tol) continue;
      // I - n nᵀ, the part of a step that leaves the line.
      const m00 = 1 - f.nx * f.nx, m01 = -f.nx * f.ny, m11 = 1 - f.ny * f.ny, w = f.area;
      a += w * m00; b += w * m01; d += w * m11;
      px += w * (m00 * f.x + m01 * f.y);
      py += w * (m01 * f.x + m11 * f.y);
      n++;
    }
    const det = a * d - b * b;
    // The agreeing lines all near one direction: a straight piece.
    if (n < 3 || !(det > 1e-4 * (a + d) * (a + d))) return null;
    centre = [(d * px - b * py) / det, (a * py - b * px) / det];
  }
  const [cx, cy] = centre;
  // Far beyond the piece, the curve is too gentle to tell from straight.
  const reach = Math.hypot(Math.max(Math.abs(x0 - cx), Math.abs(x1 - cx)), Math.max(Math.abs(y0 - cy), Math.abs(y1 - cy)));
  if (!(reach < 100 * size)) return null;
  // The angle of everything from the centre, about the middle of the piece.
  const toward = Math.atan2((y0 + y1) / 2 - cy, (x0 + x1) / 2 - cx) * 180 / Math.PI;
  const angle = (x: number, y: number) => {
    const raw = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
    return raw + 360 * Math.round((toward - raw) / 360);
  };
  // The ends: upright faces whose planes run through the centre.
  const ends = faces.filter((f) => Math.abs((cx - f.x) * f.nx + (cy - f.y) * f.ny) <= tol && Math.hypot(f.x - cx, f.y - cy) > tol);
  let start = Infinity, end = -Infinity;
  for (const f of ends) {
    const t = angle(f.x, f.y);
    start = Math.min(start, t);
    end = Math.max(end, t);
  }
  if (!(end - start > 0.5)) {
    // No end faces through the centre: the piece's whole sweep instead.
    start = Infinity; end = -Infinity;
    for (let k = 0; k < positions.length; k += 3) {
      if (Math.hypot(positions[k] - cx, positions[k + 1] - cy) < tol) continue;
      const t = angle(positions[k], positions[k + 1]);
      start = Math.min(start, t);
      end = Math.max(end, t);
    }
  }
  if (!(end - start > 0.5 && end - start <= 180)) return null;
  // One start in (-180, 180], the end after it.
  const shift = 360 * Math.round(start / 360);
  start -= shift;
  end -= shift;
  if (start <= -180) { start += 360; end += 360; }
  return {
    center: [round(cx), round(cy)],
    // To a hundredth of a degree: what a float mesh can tell.
    start: round(start, 0.01),
    end: round(end, 0.01),
    mid: round((start + end) / 2, 0.01),
  };
}
