// The straight skeleton of a plan: every wall moves inward at the same
// speed, square to itself, until nothing is left. Where two walls meet as
// they move is a line of the skeleton; the ground each wall covers before
// it meets the others is its face. A hip roof is exactly this: over each
// wall a plane rising at the pitch, its panel that wall's face, the hips
// and valleys the skeleton's lines, on an outline of any shape, round
// courtyards too. Walls may move at speeds of their own (a weighted
// skeleton): a wall twice as fast slopes half as steeply over its face.
//
// Rings run with the plan on their left: the outline anticlockwise, each
// courtyard clockwise. Plans here have at most a few dozen corners, so the
// simple way serves: find the next event of the moving walls, move every
// corner to it, tidy up, again.

export type Vec2 = [number, number];

/** A wall of the plan: ring and index, the wall from corner index to the next. */
export interface SkeletonEdge {
  ring: number;
  index: number;
}
/** A face of the skeleton: the ground its wall covers, a ring with the plan on its left. */
export interface SkeletonFace extends SkeletonEdge {
  points: Vec2[];
}

interface Corner {
  p: Vec2; // where it is now
  v: Vec2; // how fast it moves, per unit of time
  edge: number; // the wall from this corner to the next, by label
  from: Vec2; // where its present track began
}
interface Arc {
  a: Vec2;
  b: Vec2;
  left: number;
  right: number;
}

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Vec2, k: number): Vec2 => [a[0] * k, a[1] * k];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
const len = (a: Vec2) => Math.hypot(a[0], a[1]);
const areaOf = (pts: readonly Vec2[]) => pts.reduce((s, p, i) => s + cross(p, pts[(i + 1) % pts.length]), 0) / 2;

/**
 * The faces of the plan's straight skeleton, one for each wall of each ring,
 * in the order of the rings and their walls. speeds: how fast each wall
 * moves in, ring by ring (1 each when left out).
 */
export function straightSkeleton(rings: readonly (readonly Vec2[])[], speeds?: readonly (readonly number[])[]): SkeletonFace[] {
  const labels: SkeletonEdge[] = [];
  const speed: number[] = [];
  const dirs: Vec2[] = [];
  const normals: Vec2[] = [];
  const starts: Vec2[] = [];
  const ends: Vec2[] = [];
  let size = 0;
  for (const r of rings) for (const p of r) size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]));
  const eps = Math.max(1e-9, size * 1e-9);
  const near = Math.max(1e-7, size * 1e-7); // two corners this close are one
  let lavs: Corner[][] = rings.map((ring, r) => {
    if (ring.length < 3) throw Error('A ring of the plan needs at least 3 corners.');
    return ring.map((p, i): Corner => {
      const q = ring[(i + 1) % ring.length];
      const d = sub(q, p), l = len(d);
      if (!(l > eps)) throw Error('A wall of the plan has no length.');
      const label = labels.length;
      labels.push({ ring: r, index: i });
      const w = speeds?.[r]?.[i] ?? 1;
      if (!(w > 0) || !Number.isFinite(w)) throw Error('A wall of the plan needs a speed above 0.');
      speed.push(w);
      dirs.push(mul(d, 1 / l));
      normals.push([-d[1] / l, d[0] / l]);
      starts.push([p[0], p[1]]);
      ends.push([q[0], q[1]]);
      return { p: [p[0], p[1]], v: [0, 0], edge: label, from: [p[0], p[1]] };
    });
  });
  const arcs: Arc[] = [];
  const prevEdge = (lav: Corner[], i: number) => lav[(i + lav.length - 1) % lav.length].edge;
  // A corner's velocity: it stays on both its walls as each moves in at its speed.
  const velocity = (m: Vec2, n: Vec2, wm: number, wn: number): Vec2 | null => {
    const det = cross(m, n);
    if (Math.abs(det) < 1e-12) return dot(m, n) > 0 ? mul(add(m, n), (wm + wn) / 4) : null; // walls in line
    return [(wm * n[1] - wn * m[1]) / det, (m[0] * wn - n[0] * wm) / det];
  };
  // The end of a corner's track: from where it began to where it is.
  const finish = (c: Corner, left: number, right: number) => {
    if (len(sub(c.p, c.from)) > near) arcs.push({ a: c.from, b: c.p, left, right });
  };
  // A ring that has closed up, or has no area: its corners' tracks end, joined where it lies flat.
  const collapse = (lav: Corner[]) => {
    lav.forEach((c, i) => finish(c, prevEdge(lav, i), c.edge));
    // Flat, it is a line or lines walked both ways: where a stretch of one wall lies on a stretch of
    // another going back, the two walls' faces meet along what they share.
    for (let i = 0; i < lav.length; i++) {
      const a = lav[i], b = lav[(i + 1) % lav.length];
      const d = dirs[a.edge], length = dot(sub(b.p, a.p), d);
      if (length <= near) continue;
      for (let j = i + 1; j < lav.length; j++) {
        const c = lav[j], e = lav[(j + 1) % lav.length];
        if (dot(dirs[c.edge], d) > -0.999 || c.edge === a.edge) continue;
        if (Math.abs(cross(d, sub(c.p, a.p))) > near * 10 || Math.abs(cross(d, sub(e.p, a.p))) > near * 10) continue;
        const lo = Math.max(0, dot(sub(e.p, a.p), d)), hi = Math.min(length, dot(sub(c.p, a.p), d));
        if (hi - lo > near) arcs.push({ a: add(a.p, mul(d, lo)), b: add(a.p, mul(d, hi)), left: a.edge, right: c.edge });
      }
    }
  };
  for (let round = 0; lavs.length && round < 10000; round++) {
    // Tidy: corners that met are one; a corner that reached a wall splits its ring; rings with no area close.
    let changed = true;
    while (changed) {
      changed = false;
      // Corners that met.
      for (const lav of lavs)
        for (let i = 0; lav.length > 1 && i < lav.length; i++) {
          const a = lav[i], j = (i + 1) % lav.length, b = lav[j];
          if (len(sub(a.p, b.p)) > near) continue;
          finish(a, prevEdge(lav, i), a.edge);
          finish(b, a.edge, b.edge);
          const m: Corner = { p: mul(add(a.p, b.p), 0.5), v: [0, 0], edge: b.edge, from: mul(add(a.p, b.p), 0.5) };
          if (j > i) lav.splice(i, 2, m);
          else {
            lav.splice(i, 1, m);
            lav.splice(0, 1);
          }
          changed = true;
          break;
        }
      if (changed) continue;
      // A corner on another wall: the ring splits, or two rings join.
      outer: for (let li = 0; li < lavs.length; li++) {
        const lav = lavs[li];
        for (let i = 0; i < lav.length; i++) {
          const c = lav[i];
          const pe = prevEdge(lav, i);
          if (cross(dirs[pe], dirs[c.edge]) >= 0) continue; // only an inside corner reaches a wall
          for (let lj = 0; lj < lavs.length; lj++) {
            const other = lavs[lj];
            for (let k = 0; k < other.length; k++) {
              const s = other[k], e = other[(k + 1) % other.length];
              if (lj === li && (k === i || (k + 1) % other.length === i)) continue;
              if (s === c || e === c) continue;
              const d = dirs[s.edge];
              const u = dot(sub(c.p, s.p), d), l = dot(sub(e.p, s.p), d);
              if (u <= -near || u >= l - near) continue; // on its start corner too: the two corners then meet
              if (Math.abs(cross(d, sub(c.p, s.p))) > near) continue;
              // c is on the wall from s to e: c's track ends, two corners go on from here.
              finish(c, pe, c.edge);
              const c1: Corner = { p: [c.p[0], c.p[1]], v: [0, 0], edge: c.edge, from: [c.p[0], c.p[1]] }; // after s, on to c's next
              const c2: Corner = { p: [c.p[0], c.p[1]], v: [0, 0], edge: s.edge, from: [c.p[0], c.p[1]] }; // after c's previous, on to e
              const rot = (arr: Corner[], at: number) => [...arr.slice(at), ...arr.slice(0, at)];
              if (lj === li) {
                // One ring into two: c1 then c's next on round to s; c2 then e on round to c's previous.
                const r = rot(lav, i).slice(1); // c's next … c's previous
                const ks = r.indexOf(s);
                lavs.splice(li, 1, [c1, ...r.slice(0, ks + 1)], [c2, ...r.slice(ks + 1)]);
              } else {
                // Two rings into one: c1, c's next … c's previous, c2, e … s.
                const r = rot(lav, i).slice(1);
                const o = rot(other, (k + 1) % other.length); // e … s
                const joined = [c1, ...r, c2, ...o];
                lavs = lavs.filter((_, x) => x !== li && x !== lj);
                lavs.push(joined);
              }
              changed = true;
              break outer;
            }
          }
        }
      }
      if (changed) continue;
      // Rings with two corners or fewer, or no area, close.
      const kept: Corner[][] = [];
      for (const lav of lavs) {
        if (lav.length <= 2 || Math.abs(areaOf(lav.map((c) => c.p))) <= near * lav.reduce((s, c, i) => s + len(sub(lav[(i + 1) % lav.length].p, c.p)), 0)) {
          collapse(lav);
          changed = true;
        } else kept.push(lav);
      }
      lavs = kept;
    }
    if (!lavs.length) break;
    // Every corner's velocity, and the next event: two corners meeting, or an inside corner reaching a wall.
    for (const lav of lavs)
      lav.forEach((c, i) => {
        const pe = prevEdge(lav, i);
        const v = velocity(normals[pe], normals[c.edge], speed[pe], speed[c.edge]);
        c.v = v ?? [0, 0];
      });
    let next = Infinity;
    for (const lav of lavs)
      for (let i = 0; i < lav.length; i++) {
        const a = lav[i], b = lav[(i + 1) % lav.length];
        const d = dirs[a.edge];
        const shrink = dot(sub(b.v, a.v), d);
        if (shrink < -1e-12) next = Math.min(next, dot(sub(b.p, a.p), d) / -shrink);
      }
    for (const lav of lavs)
      for (let i = 0; i < lav.length; i++) {
        const c = lav[i];
        if (cross(dirs[prevEdge(lav, i)], dirs[c.edge]) >= 0) continue;
        for (const other of lavs)
          for (let k = 0; k < other.length; k++) {
            const s = other[k], e = other[(k + 1) % other.length];
            if (s === c || e === c) continue;
            const n = normals[s.edge], d = dirs[s.edge];
            const closing = dot(n, c.v) - speed[s.edge];
            if (closing > -1e-12) continue;
            const tau = (dot(n, s.p) - dot(n, c.p)) / closing;
            if (!(tau > 0) || tau >= next) continue;
            const hit = add(c.p, mul(c.v, tau)), s1 = add(s.p, mul(s.v, tau)), e1 = add(e.p, mul(e.v, tau));
            const u = dot(sub(hit, s1), d);
            if (u > -near && u < dot(sub(e1, s1), d) + near) next = tau;
          }
      }
    if (!Number.isFinite(next)) {
      // Nothing more happens: whatever is left lies flat.
      for (const lav of lavs) collapse(lav);
      break;
    }
    for (const lav of lavs) for (const c of lav) c.p = add(c.p, mul(c.v, next));
  }
  // Each face: its wall, then round the lines of the skeleton on its sides, back to the wall's start.
  const key = (p: Vec2) => Math.round(p[0] / near / 10) + ',' + Math.round(p[1] / near / 10);
  return labels.map((label, e) => {
    const segs = arcs.filter((a) => a.left === e || a.right === e);
    const from = new Map<string, { to: Vec2; used: boolean }[]>();
    const link = (a: Vec2, b: Vec2) => {
      for (const [p, q] of [[a, b], [b, a]] as [Vec2, Vec2][]) {
        const k = key(p);
        if (!from.has(k)) from.set(k, []);
        from.get(k)!.push({ to: q, used: false });
      }
    };
    for (const s of segs) link(s.a, s.b);
    const points: Vec2[] = [starts[e], ends[e]];
    let at = ends[e];
    const goal = key(starts[e]);
    for (let guard = 0; key(at) !== goal && guard <= segs.length; guard++) {
      const options = (from.get(key(at)) ?? []).filter((o) => !o.used);
      if (!options.length) break;
      // Turning most to the left keeps to this face.
      const back = sub(points[points.length - 2], at);
      let best = options[0], bestTurn = -Infinity;
      for (const o of options) {
        const d = sub(o.to, at);
        const turn = Math.atan2(cross(d, back), dot(d, back));
        const t = turn < 0 ? turn + 2 * Math.PI : turn;
        if (-t > bestTurn) {
          bestTurn = -t;
          best = o;
        }
      }
      best.used = true;
      // and the way back, so it is not walked again
      const rev = (from.get(key(best.to)) ?? []).find((o) => !o.used && key(o.to) === key(at));
      if (rev) rev.used = true;
      at = best.to;
      if (key(at) !== goal) points.push(at);
    }
    return { ...label, points };
  });
}
