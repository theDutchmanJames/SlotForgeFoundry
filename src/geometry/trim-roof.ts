// Roof edges: a thin edge in a colour of its own round a roof, set off by a
// fine groove, on any building with a roof of panels or a flat one; and a
// roof on every step of a stepped building, round the storey that stands back:
// flat and reaching out past the walls below, or sloping down from the walls
// above. A step's roof prints as it lies and is glued on the floor there.
import { painted, roofJoints, type TextureSettings } from './building-texture.ts';
import { detailScale } from './thickness.ts';
import { FLAT_FINISH_KEYS, type FlatFinish } from './trim-flat.ts';
import { TRIM_PAINTS } from './trim-strips.ts';
import { isPaint } from './wall-paints.ts';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { Tools } from './plain-kind.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3 } from '../types.ts';

export const STEP_ROOFS = Object.freeze([['none', 'None'], ['flat', 'Flat, reaching out'], ['slope', 'Sloping']] as const);
/** How far a step's roof reaches out past the walls below, mm at 1:32, and how steep it is. */
export const STEP_LIMITS = Object.freeze({ stepOver: [0, 20], stepPitch: [8, 50] } as const);
export const STEP_DEFAULTS = Object.freeze({ stepOver: 5, stepPitch: 25 } as const);
/** What a building keeps of these: nothing at all while there is none. */
export interface RoofTrim extends FlatFinish { roofEdge?: string; stepRoof?: 'flat' | 'slope'; stepOver?: number; stepPitch?: number }
export const ROOF_TRIM_KEYS = ['roofEdge', 'stepRoof', 'stepOver', 'stepPitch', ...FLAT_FINISH_KEYS] as const;

// any: a building as saved, checked here.
export function checkRoofEdge(b: any) {
  if (b.roofEdge === undefined) return;
  if (b.roofEdge === 'none') { delete b.roofEdge; return; }
  if (b.roofEdge !== 'trim' && !isPaint(TRIM_PAINTS, b.roofEdge)) throw Error('Choose a colour for the edge of the roof from the list.');
}
/** The settings of the roofs on its steps; the places are checked when its storeys are known. */
// any: a building as saved, checked here.
export function checkStepSettings(b: any) {
  if (b.stepRoof === undefined || b.stepRoof === 'none') { delete b.stepRoof; delete b.stepOver; delete b.stepPitch; return; }
  if (!STEP_ROOFS.some(([id]) => id === b.stepRoof)) throw Error('Choose the roof on the steps from the list.');
  const k = detailScale();
  b.stepOver ??= Math.round(STEP_DEFAULTS.stepOver * k * 10) / 10;
  if (b.stepRoof === 'flat') delete b.stepPitch;
  else b.stepPitch ??= STEP_DEFAULTS.stepPitch;
  const most = Math.round(STEP_LIMITS.stepOver[1] * k * 10) / 10;
  if (!Number.isFinite(b.stepOver) || b.stepOver < 0 || b.stepOver > most) throw Error('The roof on the steps can reach out 0 to ' + most + ' mm.');
  const [low, steep] = STEP_LIMITS.stepPitch;
  if (b.stepPitch !== undefined && (!Number.isFinite(b.stepPitch) || b.stepPitch < low || b.stepPitch > steep)) throw Error('The pitch of the roof on the steps must be between ' + low + '° and ' + steep + '°.');
}

/** A roof with a thin edge in a colour: `outline`, its eaves and verges on the plan; the groove beside it goes `deep` into the top. */
export function edgedRoof(own: Own, roof: Manifold, outline: CrossSection, paint: string): Manifold {
  const k = detailScale(), wide = Math.max(1.2, 1.7 * k), groove = Math.max(0.4, 0.55 * k), deep = Math.max(0.3, 0.4 * k), { min, max } = roof.boundingBox();
  const inner = own(outline.offset(-wide, 'Miter')), column = (cs: CrossSection) => own(own(cs.extrude(max[2] - min[2] + 4)).translate([0, 0, min[2] - 2]));
  const rim = own(roof.intersect(column(own(own(outline.offset(1, 'Miter')).subtract(inner)))));
  if (rim.isEmpty()) return roof;
  // All over the groove that lies above the roof let down by its depth: past its top, so no film is left there.
  const line = own(column(own(inner.subtract(own(inner.offset(-groove, 'Miter'))))).subtract(own(roof.translate([0, 0, -deep]))));
  // It reaches a little into the edge, or the two only touch and may come apart.
  let rest = own(roof.intersect(column(own(inner.offset(0.05, 'Miter')))));
  if (rest.isEmpty()) return painted(own, roof, paint);
  if (!line.isEmpty()) rest = own(rest.subtract(line));
  const whole = own(rest.add(painted(own, rim, paint))), bits = whole.decompose().map(own);
  if (bits.length < 2) return whole;
  // Without the films and slips of the lips of tiles that are left where the groove crosses them.
  const kept = bits.filter((q) => q.volume() > 1);
  return kept.length ? kept.reduce((a, q) => own(a.add(q))) : whole;
}

type Side = 'front' | 'right' | 'back' | 'left';
const SIDES: readonly Side[] = ['front', 'right', 'back', 'left'];
/** A storey and what stands on it, on the plan. */
export interface Stepped { ox: number; oy: number; width: number; depth: number; n: number }
export interface StepRoof { side: Side; n: number; id: string; name: string; /** On the plan: along its outer edge and back along the wall, from the lower storey's corner. */ ring: Ring; /** Its height at each corner of the ring. */ high: number[]; pitch: number; at: Vec2; span: [number, number] }
const NAMES: Record<Side, string> = { front: 'front', right: 'right', back: 'back', left: 'left' };
/** The roofs on the step round `above`, on the storey `s`: each side it stands back at least a little. `out`: how far things stand out of its walls. */
export function stepRoofsOf(b: RoofTrim, s: Stepped, above: Stepped, out: number): StepRoof[] {
  if (!b.stepRoof) return [];
  const k = detailScale(), ax = above.ox - s.ox, ay = above.oy - s.oy, x1 = ax + above.width, y1 = ay + above.depth, over = b.stepOver!, edge = Math.max(1.2, 1.8 * k), gap = 0.25 + out;
  const step: Record<Side, number> = { front: ay, right: s.width - x1, back: s.depth - y1, left: ax }, least = Math.max(4 * k, gap + 2), on = (q: Side) => step[q] >= least;
  const sides = SIDES.filter(on);
  if (!sides.length) return [];
  const far = (q: Side) => (on(q) ? step[q] + over : 0), rise = b.stepRoof === 'slope' ? Math.min(...sides.map(far)) * Math.tan((b.stepPitch! * Math.PI) / 180) : 0;
  return sides.map((q) => {
    // From its left end as seen from outside: the wall's corner, and the eaves' corner out from it.
    const i = SIDES.indexOf(q), before = SIDES[(i + 3) % 4], after = SIDES[(i + 1) % 4], n = far(q), g = gap / n, L = i % 2 ? above.depth : above.width;
    const flat: Vec2[] = [[-far(before), n], [L + far(after), n], [L + far(after) * g, gap], [-far(before) * g, gap]];
    const place = ([u, v]: Vec2): Vec2 => (q === 'front' ? [ax + u, ay - v] : q === 'right' ? [x1 + v, ay + u] : q === 'back' ? [x1 - u, y1 + v] : [ax - v, y1 - u]);
    const top = edge + rise * (1 - g);
    return { side: q, n: above.n, id: 'steproof' + above.n + '-' + q, name: 'Roof on the step, storey ' + above.n + ', ' + NAMES[q], ring: flat.map(place), high: [edge, edge, top, top], pitch: rise / n, at: place([0, n]), span: [flat[0][0], flat[1][0]] };
  });
}
/** The pieces a side comes in, along it. */
const pieces = (r: StepRoof) => { const long = r.span[1] - r.span[0], n = Math.max(1, Math.ceil(long / 186 - 1e-9)); return Array.from({ length: n }, (_, i): [number, number] => [r.span[0] + (long * i) / n, r.span[0] + (long * (i + 1)) / n]); };
/** How deep the deepest is, as it lies on the plate. */
export const stepRoofDeep = (r: StepRoof) => Math.max(...r.ring.map(([x, y]) => (r.side === 'front' || r.side === 'back' ? y : x))) - Math.min(...r.ring.map(([x, y]) => (r.side === 'front' || r.side === 'back' ? y : x)));
export const stepRoofLayout = (roofs: readonly StepRoof[]): KitPartInfo[] => roofs.flatMap((r) => pieces(r).map((_, i, all) => ({ id: r.id + (all.length > 1 ? '-' + (i + 1) : ''), name: r.name + (all.length > 1 ? ', piece ' + (i + 1) + ' of ' + all.length : ''), role: 'roof' })));

/** Those roofs, built on the floor at z. */
export function buildStepRoofs(T: Tools, b: RoofTrim & TextureSettings & { roofTexture: string }, roofs: readonly StepRoof[], z: number, lift: number): KitPart[] {
  if (!roofs.length) return [];
  const xs = roofs.flatMap((r) => r.ring.map((p) => p[0])), ys = roofs.flatMap((r) => r.ring.map((p) => p[1]));
  const outline = T.poly([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.min(...xs), Math.max(...ys)]]);
  const info = stepRoofLayout(roofs), out: KitPart[] = [];
  for (const r of roofs) {
    const inward: Vec2 = { front: [0, 1], back: [0, -1], left: [1, 0], right: [-1, 0] }[r.side] as Vec2, along: Vec2 = [inward[1], -inward[0]];
    let solid = T.own(T.wasm.Manifold.hull(r.ring.flatMap(([x, y], i): Vec3[] => [[x, y, z], [x, y, z + r.high[i]]])));
    if (r.pitch > 0 && b.roofTexture !== 'plain') {
      const eave: Vec2 = [r.at[0], r.at[1]], topAt = (x: number, y: number) => z + r.high[0] + r.pitch * ((x - eave[0]) * inward[0] + (y - eave[1]) * inward[1]);
      const joints = roofJoints(T.wasm, T.own, solid, { dir: inward, t: r.pitch, eave, topAt, bounds: solid.boundingBox(), thick: r.high[0] }, b, b.roofTexture);
      if (joints) solid = T.own(solid.subtract(joints));
      const bodies = solid.decompose().map(T.own);
      if (bodies.length > 1) solid = bodies.reduce((p, q) => (q.volume() > p.volume() ? q : p));
    }
    solid = edgedRoof(T.own, solid, outline, b.roofEdge ?? 'trim');
    // Along the side as seen from outside: left to right.
    const u0 = r.at[0] * along[0] + r.at[1] * along[1];
    for (const [p, q] of pieces(r)) {
      const all = pieces(r).length < 2, cut = all ? solid : T.own(T.own(solid.trimByPlane([along[0], along[1], 0], u0 + p)).trimByPlane([-along[0], -along[1], 0], -(u0 + q)));
      out.push({ ...info[out.length], solid: cut, lie: [0, 0, 0], apart: [-inward[0] * 14, -inward[1] * 14, lift] });
    }
  }
  return out;
}
export const stepRoofSteps = (has: boolean) => (has ? ['Glue the roofs on the steps round the storey that stands back, against its walls, their corners meeting. Do it once that storey stands on its floor.'] : []);
