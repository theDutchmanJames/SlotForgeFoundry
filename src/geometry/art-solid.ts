// A flat drawing extruded into a solid: base shapes make a plate, raised shapes stand on what lies under them,
// cut shapes are sunk into it from its top or from below. Each can have sloped sides and a chamfered or
// rounded edge. Built from the loops of an imported drawing (drawings/art.ts), already in mm.
import type { CrossSection, Manifold, Vec3, Wasm } from '../types.ts';
import type { Fill } from '../drawings/art.ts';

export type ArtRole = 'base' | 'raised' | 'cut';
/** A chamfered (45°) or rounded edge, `size` mm across. */
export interface ArtEdge {
  kind: 'chamfer' | 'round';
  size: number;
}
/** How a shape is shaped beyond its role and height. */
export interface ArtShaping {
  /** Raised or cut: where it starts, the top of what it lies on (none: the top of the thickest plate). */
  at?: number;
  /** Raised or cut: how far its sides lean in, in degrees from upright (0: straight up). */
  slope?: number;
  /** Plate and raised: its top edge. Cut: its rim. */
  edge?: ArtEdge | null;
  /** Plate: the edge round its underside too. */
  edgeBottom?: boolean;
  /** Cut: from the underside up, instead of from the top down. */
  fromBelow?: boolean;
}
export interface ArtPiece extends ArtShaping {
  /** Filled regions, each with its fill rule. */
  sets: Fill[];
  role: ArtRole;
  /** Base: its thickness. Raised: how far it stands above what it lies on. Cut: how deep it goes. */
  height: number;
}
export interface ArtSolidInput {
  pieces: ArtPiece[];
  /** The Base plate setting (each base piece carries its own height; the thickest is where raised shapes start). */
  base: number;
  /** Raised shapes as a second part, sitting on the first (for a second colour). */
  separate: boolean;
  /** Each separate piece of the drawing (a sign, a strip) as its own part, so each can lie on the plate. */
  split?: boolean;
}

export const ART_LIMITS = Object.freeze({ height: [0.2, 50] as const, slope: [0, 60] as const, edge: [0.1, 20] as const });

export function checkArtInput(input: ArtSolidInput) {
  if (!input.pieces.length) throw Error('Choose at least one shape to extrude.');
  for (const p of input.pieces) checkShaping(p);
  if (input.pieces.some((p) => p.role === 'cut') && !input.pieces.some((p) => p.role !== 'cut'))
    throw Error('A cut shape is sunk into a plate or a raised shape: choose one of those too.');
}

/** A shape's own settings, checked: the message says which and what to do. */
export function checkShaping(p: Pick<ArtPiece, 'role' | 'height'> & ArtShaping) {
  const [lo, hi] = ART_LIMITS.height;
  if (!(p.height >= lo && p.height <= hi)) throw Error('Heights must be between ' + lo + ' and ' + hi + ' mm.');
  if (p.slope) {
    if (p.role === 'base') throw Error('A plate stands straight up: its sides cannot slope. Give the plate an edge instead.');
    const [s0, s1] = ART_LIMITS.slope;
    if (!(p.slope >= s0 && p.slope <= s1)) throw Error('Sides can lean in from ' + s0 + '° (straight) to ' + s1 + '°.');
  }
  if (p.edge) {
    const [e0, e1] = ART_LIMITS.edge;
    if (!(p.edge.size >= e0 && p.edge.size <= e1)) throw Error('An edge must be between ' + e0 + ' and ' + e1 + ' mm.');
    const room = p.role === 'base' && p.edgeBottom ? p.height / 2 : p.height;
    if (p.edge.size > room + 1e-9)
      throw Error('An edge of ' + p.edge.size + ' mm does not fit a shape ' + p.height + ' mm high: make it ' + round(room) + ' mm or less' +
        (p.role === 'base' && p.edgeBottom ? ', as it is on the bottom edge too.' : '.'));
  }
}
const round = (v: number) => Math.round(v * 100) / 100;
const radians = (deg: number) => (deg * Math.PI) / 180;

/** How far an edge sets the outline in, `t` mm from the face it is on: a 45° chamfer, or a quarter round. */
function edgeInset(edge: ArtEdge | null | undefined, t: number) {
  if (!edge || t >= edge.size) return 0;
  const e = edge.size,
    u = Math.max(0, t);
  return edge.kind === 'chamfer' ? e - u : e - Math.sqrt(Math.max(0, e * e - (e - u) * (e - u)));
}
/** The heights a profile needs a level at: its ends, the ends of an edge and, for a round, the steps across it. */
function edgeLevels(edge: ArtEdge | null | undefined, face: number, dir: 1 | -1) {
  if (!edge) return [];
  const n = edge.kind === 'round' ? 8 : 1;
  return Array.from({ length: n + 1 }, (_, i) => face + (dir * edge.size * i) / n);
}

/** A profile: at each height, how far the outline is set in (out where negative), straight between. */
type Profile = { z: number[]; inset(z: number): number };

/**
 * The shaped solid of one shape, the 2D outline `cs` set in by the profile at each height. A convex piece is
 * the hull between its outlines, so its sloped and chamfered faces are flat and its rounds smooth; any other
 * piece is built in steps of 0.1 mm, finer than a printed layer.
 */
function profiled(wasm: Wasm, own: <T extends { delete(): void }>(x: T) => T, cs: CrossSection, profile: Profile): Manifold | null {
  const { Manifold: M } = wasm;
  const zs = [...new Set(profile.z.map((z) => Math.round(z * 1e6) / 1e6))].sort((a, b) => a - b);
  const off = (part: CrossSection, inset: number) =>
    Math.abs(inset) < 1e-9 ? part : own(part.offset(-inset, inset > 0 ? 'Miter' : 'Round', 2, 64));
  const prism = (part: CrossSection, z0: number, z1: number) => own(own(part.extrude(z1 - z0)).translate([0, 0, z0]));
  const out: Manifold[] = [];
  const parts = cs.decompose().map(own);
  for (const part of parts) {
    const convex = part.numContour() === 1 && own(part.hull()).area() - part.area() < 1e-6 * Math.max(1, part.area());
    for (let i = 0; i + 1 < zs.length; i++) {
      const [za, zb] = [zs[i], zs[i + 1]];
      const [ia, ib] = [profile.inset(za), profile.inset(zb)];
      if (Math.abs(ia - ib) < 1e-9) {
        const s = off(part, ia);
        if (!s.isEmpty()) out.push(prism(s, za, zb));
        continue;
      }
      if (convex) {
        const points: Vec3[] = [];
        const add = (z: number, inset: number) => {
          const s = off(part, inset);
          if (s.isEmpty()) return false;
          for (const poly of s.toPolygons()) for (const [x, y] of poly) points.push([x, y, z]);
          return true;
        };
        const hasA = add(za, ia),
          hasB = add(zb, ib);
        // Set in so far that it vanishes on the way (a cone that comes to a point): it ends where it does.
        if (hasA !== hasB) {
          let lo = 0,
            hi = 1;
          for (let n = 0; n < 30; n++) {
            const mid = (lo + hi) / 2;
            const inset = hasA ? ia + (ib - ia) * mid : ib + (ia - ib) * mid;
            if (off(part, inset).isEmpty()) hi = mid;
            else lo = mid;
          }
          add(hasA ? za + (zb - za) * lo : zb + (za - zb) * lo, hasA ? ia + (ib - ia) * lo : ib + (ia - ib) * lo);
        }
        if (points.length >= 4) {
          const h = own(M.hull(points));
          if (!h.isEmpty()) out.push(h);
        }
        continue;
      }
      // Steps no taller than 0.1 mm, each at the inset of its middle.
      const n = Math.max(1, Math.ceil((zb - za) / 0.1 - 1e-9));
      for (let k = 0; k < n; k++) {
        const z0 = za + ((zb - za) * k) / n,
          z1 = za + ((zb - za) * (k + 1)) / n;
        const s = off(part, ia + ((ib - ia) * (k + 0.5)) / n);
        if (!s.isEmpty()) out.push(prism(s, z0, z1));
      }
    }
  }
  if (!out.length) return null;
  return out.length === 1 ? out[0] : own(M.union(out));
}

/** The top of the thickest plate: where a raised or cut shape starts unless it says otherwise. */
const plateTop = (pieces: readonly { role: string; height: number }[]) =>
  Math.max(0, ...pieces.filter((p) => p.role === 'base').map((p) => p.height));

/**
 * One shape as a solid: a plate from the table up; a raised shape from the table to its height over what it
 * lies on (its sides and top edge shaped from where it stands); a cut as what it takes away, from its face
 * (the top of what it lies in, or the underside) to its depth, its rim shaped, reaching past the face.
 */
function shapeSolid(wasm: Wasm, own: <T extends { delete(): void }>(x: T) => T, cs: CrossSection, p: Pick<ArtPiece, 'role' | 'height'> & ArtShaping, B: number) {
  const slope = Math.tan(radians(p.slope ?? 0));
  const edge = p.edge ?? null;
  if (p.role === 'base') {
    const h = p.height;
    const bottom = p.edgeBottom ? edge : null;
    return profiled(wasm, own, cs, {
      z: [0, h, ...edgeLevels(edge, h, -1), ...edgeLevels(bottom, 0, 1)],
      inset: (z) => edgeInset(edge, h - z) + edgeInset(bottom, z),
    });
  }
  if (p.role === 'raised') {
    const at = p.at ?? B,
      top = at + p.height;
    return profiled(wasm, own, cs, {
      z: [0, at, top, ...edgeLevels(edge, top, -1)],
      inset: (z) => slope * Math.max(0, z - at) + edgeInset(edge, top - z),
    });
  }
  // A cut: t is how deep under its face a height lies. Past the face it runs on as wide as its rim.
  const face = p.fromBelow ? 0 : p.at ?? B;
  const dir = p.fromBelow ? 1 : -1;
  const end = face + dir * p.height;
  // Past its face it takes away everything above (from the top), or reaches just below the table.
  const past = p.fromBelow ? -1 : 1000;
  const depthOf = (z: number) => (z - face) * dir;
  return profiled(wasm, own, cs, {
    z: [past, face, end, ...edgeLevels(edge, face, dir)],
    inset: (z) => {
      const t = depthOf(z);
      // The rim is set out as far as an edge on the material round it is set in: e at the face, 0 at e deep.
      return t <= 0 ? -(edge?.size ?? 0) : slope * t - edgeInset(edge, t);
    },
  });
}

/** The solid (or base and raised parts), centred on the plate with its underside at z = 0. */
export function buildArtSolids(wasm: Wasm, input: ArtSolidInput): { name: string; solid: Manifold }[] {
  checkArtInput(input);
  const { CrossSection: CS, Manifold: M } = wasm;
  const temp: { delete(): void }[] = [];
  const own = <T extends { delete(): void }>(x: T) => (temp.push(x), x);
  try {
    const shape = (p: ArtPiece): CrossSection | null => {
      const parts = p.sets.filter((s) => s.loops.length).map((s) => own(new CS(s.loops, s.rule === 'nonzero' ? 'NonZero' : 'EvenOdd')));
      if (!parts.length) return null;
      const u = parts.length === 1 ? parts[0] : own(CS.union(parts));
      return u.area() > 1e-6 ? u : null;
    };
    // Raised and cut shapes start from the top of what they lie on, or of the thickest plate.
    const B = plateTop(input.pieces);
    const solids = (role: ArtRole) => {
      const out: Manifold[] = [];
      for (const p of input.pieces.filter((q) => q.role === role)) {
        const cs = shape(p);
        const s = cs && shapeSolid(wasm, own, cs, p, B);
        if (s && !s.isEmpty()) out.push(s);
      }
      return out.length ? (out.length === 1 ? out[0] : own(M.union(out))) : null;
    };
    const base = solids('base');
    const raised = solids('raised');
    const cut = solids('cut');
    if (!base && !raised) throw Error('The chosen shapes have no area to extrude. Check that they are closed.');
    const minus = (s: Manifold | null) => (s && cut ? own(s.subtract(cut)) : s);
    let parts: { name: string; solid: Manifold }[];
    if (input.separate && base && raised)
      parts = [
        { name: 'Base', solid: minus(base)! }, // base is set in this branch
        { name: 'Raised', solid: minus(own(raised.subtract(base)))! },
      ];
    else {
      const whole = base && raised ? own(base.add(raised)) : (base ?? raised)!; // one of them is set, checked above
      parts = [{ name: 'Drawing', solid: minus(whole)! }];
    }
    // Separate pieces: each connected body of the whole, with its base and raised parts.
    const all = parts.length === 1 ? parts[0].solid : own(M.union(parts.map((p) => p.solid)));
    if (input.split) {
      const bodies = all.decompose().map((b) => own(b));
      if (bodies.length > 1) {
        // Left to right, then top to bottom, as they lie in the drawing.
        const key = (b: Manifold) => {
          const bb = b.boundingBox();
          return [Math.round(-bb.max[1]), bb.min[0]];
        };
        bodies.sort((a, b) => {
          const [ay, ax] = key(a),
            [by, bx] = key(b);
          return ay - by || ax - bx;
        });
        const pieces: { name: string; solid: Manifold }[] = [];
        bodies.forEach((body, i) => {
          for (const p of parts) {
            const s = own(p.solid.intersect(body));
            if (!s.isEmpty()) pieces.push({ name: 'Piece ' + (i + 1) + (parts.length > 1 ? ' ' + p.name.toLowerCase() : ''), solid: s });
          }
        });
        parts = pieces;
      }
    }
    // Centre on the plate, underside on it.
    const box = all.boundingBox();
    if (all.isEmpty()) throw Error('Nothing is left to print: the cut shapes take away the whole base.');
    const shift: [number, number, number] = [-(box.min[0] + box.max[0]) / 2, -(box.min[1] + box.max[1]) / 2, -box.min[2]];
    const result = parts.filter((p) => !p.solid.isEmpty()).map((p) => ({ name: p.name, solid: p.solid.translate(shift) }));
    if (!result.length) throw Error('Nothing is left to print: the cut shapes take away the whole base.');
    return result;
  } finally {
    for (const t of temp) t.delete();
  }
}

/** A shape of the drawing as the live view shows it: extruded by its role, or flat (still the sketch). */
export interface ArtPreviewPiece extends ArtShaping {
  id: string;
  sets: Fill[];
  role: ArtRole | 'flat';
  height: number;
}
/** How thick a flat shape (or the mark of a cut) is drawn: a sheet the view can show and click. */
export const SKETCH_SHEET = 0.05;

/**
 * Each shape as the view shows it while it is shaped, in the drawing's own place, shaped as it will be: a
 * base standing from 0, a raised shape from 0 to its height over what it lies on, the plates and raised
 * shapes with the cuts taken out; a cut as a sheet on its floor (on the table when it goes through from the
 * top, on the top of the plate when from below), a flat shape as a sheet on the top of what it lies on (at).
 * One solid per shape.
 */
export function artPreviewSolids(wasm: Wasm, pieces: readonly ArtPreviewPiece[]): { id: string; role: ArtPreviewPiece['role']; solid: Manifold }[] {
  const { CrossSection: CS, Manifold: M } = wasm;
  const temp: { delete(): void }[] = [];
  const own = <T extends { delete(): void }>(x: T) => (temp.push(x), x);
  const out: { id: string; role: ArtPreviewPiece['role']; solid: Manifold }[] = [];
  try {
    const shape = (p: ArtPreviewPiece): CrossSection | null => {
      const parts = p.sets.filter((s) => s.loops.length).map((s) => own(new CS(s.loops, s.rule === 'nonzero' ? 'NonZero' : 'EvenOdd')));
      if (!parts.length) return null;
      const u = parts.length === 1 ? parts[0] : own(CS.union(parts));
      return u.area() > 1e-6 ? u : null;
    };
    const height = (p: ArtPreviewPiece) => Math.min(ART_LIMITS.height[1], Math.max(ART_LIMITS.height[0], p.height));
    const B = plateTop(pieces.map((p) => ({ role: p.role, height: height(p) })));
    const slab = (cs: CrossSection, z0: number, z1: number) => own(own(cs.extrude(z1 - z0)).translate([0, 0, z0]));
    const shapes = new Map(pieces.map((p) => [p.id, shape(p)]));
    // A setting the panel is still being typed into is drawn as it can be: out of range, it is left plain.
    const shaped = (p: ArtPreviewPiece) => {
      const q = { ...p, role: p.role as ArtRole, height: height(p) };
      try {
        checkShaping(q);
        return q;
      } catch {
        return { ...q, slope: 0, edge: null };
      }
    };
    const cuts = pieces.filter((p) => p.role === 'cut' && shapes.get(p.id)).map((p) => shapeSolid(wasm, own, shapes.get(p.id)!, shaped(p), B)).filter((s): s is Manifold => !!s);
    const cut = cuts.length ? (cuts.length === 1 ? cuts[0] : own(M.union(cuts))) : null;
    // A cut is drawn as a sheet on its floor, so the view shows how deep it goes. A deeper cut inside it is
    // left open in it, so the hole shows.
    const floor = (q: ArtPreviewPiece) => (q.fromBelow ? Math.min(q.at ?? B, height(q)) : Math.max(0, (q.at ?? B) - height(q)));
    const sinks = (q: ArtPreviewPiece) => (q.fromBelow ? -floor(q) : floor(q));
    for (const p of pieces) {
      const cs = shapes.get(p.id);
      if (!cs) continue;
      let solid: Manifold;
      if (p.role === 'base' || p.role === 'raised') {
        const s = shapeSolid(wasm, own, cs, shaped(p), B);
        if (!s) continue;
        solid = cut ? own(s.subtract(cut)) : s;
      } else if (p.role === 'cut') {
        const z = floor(p);
        const deeper = pieces.filter((q) => q !== p && q.role === 'cut' && !!q.fromBelow === !!p.fromBelow && shapes.get(q.id) && sinks(q) < sinks(p) - 1e-9).map((q) => shapes.get(q.id)!);
        const open = deeper.length ? own(cs.subtract(deeper.length === 1 ? deeper[0] : own(CS.union(deeper)))) : cs;
        if (open.area() < 1e-6) continue;
        solid = p.fromBelow ? slab(open, z - SKETCH_SHEET, z) : slab(open, z, z + SKETCH_SHEET);
      } else {
        const z = p.at ?? B;
        solid = slab(cs, z, z + SKETCH_SHEET);
      }
      if (solid.isEmpty()) continue;
      // Kept: the caller deletes what it is given.
      temp.splice(temp.indexOf(solid), 1);
      out.push({ id: p.id, role: p.role, solid });
    }
    return out;
  } catch (err) {
    for (const o of out) o.solid.delete();
    throw err;
  } finally {
    for (const t of temp) t.delete();
  }
}
