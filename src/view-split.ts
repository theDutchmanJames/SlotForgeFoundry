// A part's triangles cut along a height, for the view only: a wall with a
// band along its foot changes colour exactly there, not along the slanting
// sides of the large triangles that cross it.

export interface SplitTriangles {
  /** Nine numbers a triangle: x, y, z of its corners. */
  corners: number[];
  /** The triangle of the part each of them comes from. */
  from: number[];
}

/** The triangles of a mesh, those that cross height `z` in two or three. */
export function splitAtHeight(positions: ArrayLike<number>, indices: ArrayLike<number>, z: number): SplitTriangles {
  const corners: number[] = [],
    from: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const p = [0, 1, 2].map((j) => { const v = indices[i + j] * 3; return [positions[v], positions[v + 1], positions[v + 2]]; }),
      side = p.map((q) => (Math.abs(q[2] - z) < 1e-4 ? 0 : Math.sign(q[2] - z)));
    if (!side.includes(1) || !side.includes(-1)) {
      corners.push(...p.flat());
      from.push(i / 3);
      continue;
    }
    for (const keep of [-1, 1]) {
      const ring: number[][] = [];
      p.forEach((a, j) => {
        const b = p[(j + 1) % 3], s = side[j], t = side[(j + 1) % 3];
        if (s !== -keep) ring.push(a);
        if (s * t < 0) {
          // From the lower end always, so that the two triangles at an edge get the same point.
          const [lo, hi] = s < 0 ? [a, b] : [b, a], f = (z - lo[2]) / (hi[2] - lo[2]);
          ring.push([lo[0] + (hi[0] - lo[0]) * f, lo[1] + (hi[1] - lo[1]) * f, z]);
        }
      });
      for (let j = 1; j + 1 < ring.length; j++) {
        corners.push(...ring[0], ...ring[j], ...ring[j + 1]);
        from.push(i / 3);
      }
    }
  }
  return { corners, from };
}
