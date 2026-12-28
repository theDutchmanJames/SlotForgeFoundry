import { buildTrack, type TrackParams, type TrackResult } from './track.ts';
import { isFused, isHill } from './geometry/offroad.ts';
import { SolidWorkshop } from './geometry/solids.ts';
import { installPart, type BridgePart } from './geometry/bridge-build.ts';
import { sectionsFor } from './planner-source.ts';
import { pitch, type LayoutNode, type PieceSection, type Pose } from './planner-model.ts';
import type { Manifold, Vec2, Wasm } from './types.ts';

/** What the whole track is made of: the recipes of a layout and where their sections lie. */
export interface WholeTrack {
  // any: track pieces sent from the page, as the planner keeps them
  sources: Record<string, { track: any }>;
  nodes: Pick<LayoutNode, 'source' | 'index' | 'pose' | 'h'>[];
  /** Solid underneath, without the hollow and its ribs. */
  solid?: boolean;
}

const BITE = 0.5; // how much of an end is taken to close a seam, mm
const OVER = 0.03; // how far that reaches into the next section, mm

const CRUMB = 0.5; // mm³

/** A recipe without anything that joins its parts: the same road and borders, their faces plain. Loose surfaces are not in it, so nor are the holes for their pins. */
export const withoutJoints = (params: TrackParams, solid = false): TrackParams => ({
  ...params,
  joint: 'none',
  jointStart: 'none',
  jointEnd: 'none',
  borderMount: 'none',
  borderJoint: 'none',
  connectorCounts: undefined,
  offroadHold: isFused(params) ? 'fused' : 'glue',
  offroadHoles: 'needed',
  placements: undefined,
  ...(solid && { hollow: false, reinforcement: false }),
});

const onPlan = (p: Pose, [x, y]: readonly number[]): Vec2 => {
  const c = Math.cos(p.a), s = Math.sin(p.a), v = p.flip ? -y : y;
  return [p.x + c * x - s * v, p.y + s * x + c * v];
};

/** The track of a layout as one solid, its road and its borders, with no joints or seams. The caller deletes it. */
export function wholeTrack(wasm: Wasm, { sources, nodes, solid = false }: WholeTrack): Manifold {
  if (!nodes.length) throw Error('Place a track piece before exporting.');
  const recipes = new Map<string, { parts: Map<string, TrackResult>; sections: PieceSection[]; height: number }>(),
    work = new SolidWorkshop(wasm);
  try {
    for (const key of new Set(nodes.map((n) => n.source))) {
      const { track } = sources[key],
        params = withoutJoints(track.params, solid),
        plan = buildTrack(wasm, params, track.plan, undefined, undefined, { planning: true });
      recipes.set(key, { parts: new Map(plan.map((p) => [p.id, p])), sections: [], height: params.height });
      const recipe = recipes.get(key)!;
      recipe.sections = sectionsFor(plan, params) as unknown as PieceSection[];
      // The plan has a coarse relief. What is printed has the real one.
      if (isFused(params) || isHill(params))
        for (const part of buildTrack(wasm, params, track.plan)) {
          recipe.parts.get(part.id)?.solid.delete();
          recipe.parts.set(part.id, part);
        }
    }
    const placed = nodes.map((n) => {
      const def = recipes.get(n.source)!, section = def.sections[n.index];
      if (!section) throw Error('A section is absent from its track piece.');
      return { n, def, section, ports: section.ports.map((p) => ({ port: p, at: onPlan(n.pose, p.xy) })) };
    });
    const bodies = placed.map(({ n, def, section, ports }) => {
      const pose = { ...pitch(n, def), end: n.h[1] },
        pieces = section.parts
          .map((id) => def.parts.get(id)!)
          .filter((p) => p.role === 'road' || p.role === 'border')
          .map((p) => {
            const part = { ...p, kerbMarkings: undefined, jointGuides: undefined, plannerStrip: undefined };
            installPart(work, part as unknown as BridgePart, pose, def.height);
            return part.solid;
          });
      const own = work.union(pieces);
      // Two faces that only touch can stay apart by a rounding error: each end
      // that meets another reaches a hair into it.
      const ends = ports.flatMap(({ port, at }, i) => {
        if (!placed.some((o) => o.ports.some((q, j) => !(o.n === n && i === j) && Math.hypot(q.at[0] - at[0], q.at[1] - at[1]) < 0.5))) return [];
        const out: [number, number, number] = [Math.cos(port.angle), Math.sin(port.angle), 0],
          face = out[0] * port.xy[0] + out[1] * port.xy[1],
          // Only this end, not another part of a bend that comes back beside it.
          reach = 2 * Math.max(...port.edges.map((e) => Math.hypot(e[0] - port.xy[0], e[1] - port.xy[1]))) + 150,
          near = work.own(work.own(wasm.Manifold.cylinder(2000, reach, reach, 24)).translate([port.xy[0], port.xy[1], -500])),
          slice = work.own(work.own(own.intersect(near)).trimByPlane(out, face - BITE));
        return slice.isEmpty() ? [] : [work.own(slice.translate([out[0] * OVER, out[1] * OVER, 0]))];
      });
      let body = ends.length ? work.union([own, ...ends]) : own;
      if (n.pose.flip) body = work.own(body.mirror([0, 1, 0]));
      return work.own(work.own(body.rotate([0, 0, (n.pose.a * 180) / Math.PI])).translate([n.pose.x, n.pose.y, 0]));
    });
    const joined = work.union(bodies),
      bits = joined.decompose().map((b) => work.own(b)),
      // Melting the seams can leave crumbs without any volume to speak of.
      real = bits.filter((b) => Math.abs(b.volume()) > CRUMB),
      whole = real.length === bits.length ? joined : work.own(wasm.Manifold.compose(real));
    if (whole.status() !== 'NoError' || whole.isEmpty()) throw Error('The whole track could not be made into one solid.');
    // From the corner of its own box, on the table.
    const { min } = whole.boundingBox();
    return whole.translate([-min[0], -min[1], -min[2]]);
  } finally {
    work.close();
    for (const { parts } of recipes.values()) for (const p of parts.values()) p.solid.delete();
  }
}
