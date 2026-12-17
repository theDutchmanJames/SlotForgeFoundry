// A flat drawing extruded into a solid: base shapes make a plate, raised shapes stand above it, cut shapes
// are sunk into it. Built from the loops of an imported drawing (drawings/art.ts), already in mm.
import type { CrossSection, Manifold, Wasm } from '../types.ts';
import type { Fill } from '../drawings/art.ts';

export type ArtRole = 'base' | 'raised' | 'cut';
export interface ArtPiece {
  /** Filled regions, each with its fill rule. */
  sets: Fill[];
  role: ArtRole;
  /** Base: its thickness. Raised: how far it stands above the base. Cut: how deep it goes into the base. */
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

export const ART_LIMITS = Object.freeze({ height: [0.2, 50] as const });

export function checkArtInput(input: ArtSolidInput) {
  if (!input.pieces.length) throw Error('Choose at least one shape to extrude.');
  for (const p of input.pieces) {
    if (!(p.height >= ART_LIMITS.height[0] && p.height <= ART_LIMITS.height[1]))
      throw Error('Heights must be between ' + ART_LIMITS.height[0] + ' and ' + ART_LIMITS.height[1] + ' mm.');
  }
  if (input.pieces.some((p) => p.role === 'cut') && !input.pieces.some((p) => p.role === 'base'))
    throw Error('A cut shape is sunk into the base: choose a base shape too.');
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
    // Raised and cut shapes start from the top of the plate: the thickest base piece, its own height or the
    // Base plate setting it was given.
    const bases = input.pieces.filter((p) => p.role === 'base');
    const B = bases.length ? Math.max(...bases.map((p) => p.height)) : 0;
    const solids = (role: ArtRole, z: (p: ArtPiece) => [number, number]) => {
      const out: Manifold[] = [];
      for (const p of input.pieces.filter((q) => q.role === role)) {
        const cs = shape(p);
        if (!cs) continue;
        const [z0, z1] = z(p);
        out.push(own(own(cs.extrude(z1 - z0)).translate([0, 0, z0])));
      }
      return out.length ? (out.length === 1 ? out[0] : own(M.union(out))) : null;
    };
    const base = solids('base', (p) => [0, p.height]);
    const raised = solids('raised', (p) => [0, B + p.height]);
    const cut = solids('cut', (p) => [B - p.height, 1000]);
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
    const shift: [number, number, number] = [-(box.min[0] + box.max[0]) / 2, -(box.min[1] + box.max[1]) / 2, -box.min[2]];
    const result = parts.filter((p) => !p.solid.isEmpty()).map((p) => ({ name: p.name, solid: p.solid.translate(shift) }));
    if (!result.length) throw Error('Nothing is left to print: the cut shapes take away the whole base.');
    return result;
  } finally {
    for (const t of temp) t.delete();
  }
}

/** A shape of the drawing as the live view shows it: extruded by its role, or flat (still the sketch). */
export interface ArtPreviewPiece {
  id: string;
  sets: Fill[];
  role: ArtRole | 'flat';
  height: number;
  /** A flat or cut shape: the top of the plate it lies on (none: the top of the thickest plate). */
  at?: number;
}
/** How thick a flat shape (or the mark of a cut) is drawn: a sheet the view can show and click. */
export const SKETCH_SHEET = 0.05;

/**
 * Each shape as the view shows it while it is shaped, in the drawing's own place: a base standing from 0, a
 * raised shape from 0 to the top of the thickest base and above, the base with the cuts taken out; a cut as a
 * sheet on its floor (on the table when it goes through), a flat shape as a sheet on the top of the plate it
 * lies on (at), or of the thickest. One solid per shape.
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
    const bases = pieces.filter((p) => p.role === 'base');
    const B = bases.length ? Math.max(...bases.map(height)) : 0;
    const slab = (cs: CrossSection, z0: number, z1: number) => own(own(cs.extrude(z1 - z0)).translate([0, 0, z0]));
    const shapes = new Map(pieces.map((p) => [p.id, shape(p)]));
    const cuts = pieces.filter((p) => p.role === 'cut' && shapes.get(p.id)).map((p) => slab(shapes.get(p.id)!, B - height(p), B + 1));
    const cut = cuts.length ? (cuts.length === 1 ? cuts[0] : own(M.union(cuts))) : null;
    for (const p of pieces) {
      const cs = shapes.get(p.id);
      if (!cs) continue;
      let solid: Manifold;
      if (p.role === 'base') {
        solid = slab(cs, 0, height(p));
        if (cut) solid = own(solid.subtract(cut));
      } else if (p.role === 'raised') solid = slab(cs, 0, B + height(p));
      else if (p.role === 'cut') {
        // A cut is drawn as a sheet on its floor, so the view shows how deep it goes: on the table for one
        // through the plate. A deeper cut inside it is left open in it, so the hole shows.
        const floor = (q: ArtPreviewPiece) => Math.max(0, (q.at ?? B) - height(q));
        const z = floor(p);
        const deeper = pieces.filter((q) => q !== p && q.role === 'cut' && shapes.get(q.id) && floor(q) < z - 1e-9).map((q) => shapes.get(q.id)!);
        const open = deeper.length ? own(cs.subtract(deeper.length === 1 ? deeper[0] : own(CS.union(deeper)))) : cs;
        if (open.area() < 1e-6) continue;
        solid = slab(open, z, z + SKETCH_SHEET);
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
