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
