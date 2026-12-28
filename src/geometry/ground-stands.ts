// Props that stand in a ground on their pegs (prop-pegs.ts). The holes are
// made for the prop that stands there, as those of a fence are for the fence:
// their size and spacing always match, on a straight and in a bend. On a hill
// the ground is level under it.
import type { CrossSection, Own, Ring, Vec2, Wasm } from '../types.ts';
import type { SlopedGround } from './slope-plinth.ts';

/** A prop on the plan: its outline and its pegs, and the holes they need. */
export interface GroundProp {
  id: string;
  ring: Ring;
  pegs: Vec2[];
  wide: number;
  deep: number;
}
/** One that stands in this ground, and how high the ground is under it. */
export interface PropStand extends GroundProp {
  z: number;
}
/** One that is over this ground and cannot stand in it, and why. */
export type PropMiss = { id: string; why: 'edge' | 'thin' | 'fence' | 'prop' };
export const MISSES: Readonly<Record<PropMiss['why'], string>> = Object.freeze({
  edge: 'Its pegs are too near the edge of the ground, or beside it.',
  thin: 'The ground is too thin for its pegs. Make the ground higher or its pegs shorter.',
  fence: 'It stands in the holes of the fence.',
  prop: 'It stands in the holes of another prop.',
});
const WALL = 1.2; // left between two holes, and between a hole and an edge
const PAD = 1.5; // level round a prop on a hill

/** Which of the props over a ground stand in it. `top`: its height; `under`: what is left below a hole. */
export function standProps(own: Own, deck: CrossSection, props: readonly GroundProp[], top: number, under: number, fence: { pegs: readonly Vec2[]; hole: number }, inside: (rings: readonly Ring[]) => (p: Vec2) => boolean): { stands: PropStand[]; missed: PropMiss[] } {
  const stands: PropStand[] = [], missed: PropMiss[] = [], over = inside(deck.toPolygons() as Ring[]), rims = new Map<number, (p: Vec2) => boolean>();
  for (const p of props) {
    if (!p.pegs.some(over)) continue;
    let within = rims.get(p.wide);
    if (!within) rims.set(p.wide, (within = inside(own(deck.offset(-p.wide / 2 - WALL, 'Miter', 2)).toPolygons() as Ring[])));
    const near = (others: readonly Vec2[], wide: number) => p.pegs.some((a) => others.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < (p.wide + wide) / 2 + WALL));
    const why = !p.pegs.every(within) ? 'edge' : p.deep > top - under + 1e-6 ? 'thin' : near(fence.pegs, fence.hole) ? 'fence' : stands.some((s) => near(s.pegs, s.wide)) ? 'prop' : null;
    if (why) missed.push({ id: p.id, why });
    else stands.push({ ...p, z: top });
  }
  return { stands, missed };
}
/** The level place a prop asks for on a hill, `up` above the ground's own top. */
export function levelUnder(wasm: Wasm, own: Own, p: GroundProp, up: number): SlopedGround {
  const area = Math.sign(p.ring.reduce((s, [x, y], i) => { const [u, v] = p.ring[(i + 1) % p.ring.length]; return s + x * v - u * y; }, 0)) || 1;
  const ring = own(own(new wasm.CrossSection([area < 0 ? [...p.ring].reverse() : p.ring], 'Positive')).offset(PAD, 'Miter', 2)).toPolygons() as Ring[];
  // A slope that has reached its top everywhere: level at that height.
  return { rings: ring, up: [0, 0], from: -1, long: 1, fall: up || 1e-6 };
}
