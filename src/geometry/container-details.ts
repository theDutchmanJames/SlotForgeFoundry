// Shipping-container relief, fused into the existing printable wall and roof panels.
// Sizes are model details in mm, intentionally robust rather than ISO hardware.
import type { Manifold, Own, Wasm } from '../types.ts';

/** A box from its two corners: [x0, y0, z0] to [x1, y1, z1]. */
type Box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => Manifold;
/**
 * A block on a wall's outside face: along it from u0 to u1, out of it from
 * n0 to n1 (negative: into it), up it from za to zb.
 */
type OnWall = (wall: string, u0: number, u1: number, n0: number, n1: number, za: number, zb: number) => Manifold;
/**
 * The relief's sizes are a 20 ft container's at 1:32, 76 mm across; a smaller
 * container (a smaller scale, a miniature) has them in proportion: k times as big.
 */
export const containerScale = (b: { width: number; depth: number }) => Math.min(1, Math.min(b.width, b.depth) / 76);
// any: a building's settings and openings, from saved data; checked here.
export function checkContainer(b: any, openings: any[]) {
  if (!['none', 'frame', 'left', 'right'].includes(b.container)) throw Error('Choose container details from the list.');
  if (b.container === 'none') return;
  if (b.upper.length || b.roof !== 'flat' || b.arch || b.lean || b.open || b.wallStyle !== 'solid' || b.rooms || b.door !== 'none')
    throw Error('Container details need one enclosed storey, a flat roof, no garage door and no dividing walls.');
  if (b.plinth || b.cornice || b.pilasters || b.panels || b.sign === 'fascia' || b.roofRailing || b.access !== 'none')
    throw Error('Container rails replace wall relief and fascia signs. Use a roof billboard; remove roof railings and external stairs or ladders.');
  const k = containerScale(b),
    mm = (v: number) => Math.round(v * k * 100) / 100;
  if (['overhangFront', 'overhangBack', 'overhangLeft', 'overhangRight'].some((side) => b[side] < mm(2)))
    throw Error('A container roof needs at least ' + mm(2) + ' mm overhang on each side to cover its corner posts.');
  for (const o of openings) {
    if (o.wall === b.container) throw Error('The ' + o.wall + ' cargo-door end must stay free of openings. Choose frame only or move the cargo doors.');
    const length = ['front', 'back'].includes(o.wall) ? b.width : b.depth;
    const trim = o.frame ? mm(3) : 0;
    if (o.at - o.width / 2 - trim < mm(7) || o.at + o.width / 2 + trim > length - mm(7))
      throw Error('Keep openings and their frames at least ' + mm(7) + ' mm from a container corner.');
    if (o.sill + o.height + trim + (o.flap ? mm(6) : 0) > b.height - mm(5))
      throw Error('Keep openings and awning hinges below the container top rail (' + mm(5) + ' mm below the roof).');
  }
}

export function containerWall(
  { wall, length: L, bottom: z0, top: z1, cargo, sink, k = 1 }: { wall: string; length: number; bottom: number; top: number; cargo: boolean; sink: number; k?: number },
  { onWall, own, Manifold, minus }: { onWall: OnWall; own: Own; Manifold: Wasm['Manifold']; minus: (solid: Manifold, ...cuts: Manifold[]) => Manifold },
) {
  const bits: Manifold[] = [];
  // Every size of the relief k times a 1:32 container's.
  const add = (a: number, b: number, c: number, d: number, out = 2) => bits.push(onWall(wall, a, b, -sink, out * k, c, d));
  // Mitred by the caller so the posts and rails meet without overlapping adjacent panels.
  add(-2 * k, L + 2 * k, z0, z0 + 5 * k);
  add(-2 * k, L + 2 * k, z1 - 5 * k, z1);
  add(-2 * k, 6 * k, z0, z1);
  add(L - 6 * k, L + 2 * k, z0, z1);
  // Each cargo leaf has a narrow steel perimeter and two locking rods.
  if (cargo) {
    for (const [a, b] of [[7 * k, L / 2 - 0.5 * k], [L / 2 + 0.5 * k, L - 7 * k]]) {
      add(a, b, z0 + 6 * k, z0 + 8 * k, 0.9);
      add(a, b, z1 - 8 * k, z1 - 6 * k, 0.9);
      add(a, a + 1.5 * k, z0 + 6 * k, z1 - 6 * k, 0.9);
      add(b - 1.5 * k, b, z0 + 6 * k, z1 - 6 * k, 0.9);
      for (const fraction of [0.25, 0.75]) {
        const u = a + (b - a) * fraction;
        add(u - 0.7 * k, u + 0.7 * k, z0 + 9 * k, z1 - 9 * k, 1.4);
        for (const z of [z0 + 10 * k, (z0 + z1) / 2, z1 - 12 * k]) add(u - 1.5 * k, u + 1.5 * k, z, z + 2 * k, 1.8);
        add(u - 0.7 * k, u + 4 * k, z0 + (z1 - z0) * 0.42, z0 + (z1 - z0) * 0.42 + 1.4 * k, 1.8);
      }
    }
    for (const [a, b] of [[5 * k, 11 * k], [L - 11 * k, L - 5 * k]])
      for (const fraction of [0.2, 0.5, 0.8]) {
        const z = z0 + (z1 - z0) * fraction;
        add(a, b, z - 1.2 * k, z + 1.2 * k, 1.7);
      }
  }
  let solid = own(Manifold.union(bits));
  // Recesses in the corner castings; leave solid material underneath for reliable printing.
  const pockets: Manifold[] = [];
  for (const u of [2.3 * k, L - 2.3 * k]) for (const z of [z0 + 2.5 * k, z1 - 2.5 * k])
    pockets.push(onWall(wall, u - 1.2 * k, u + 1.2 * k, 1.15 * k, 2.1 * k, z - 0.85 * k, z + 0.85 * k));
  return minus(solid, ...pockets);
}

export function containerRoof(W: number, D: number, z: number, sign: string, { box, own, Manifold }: { box: Box; own: Own; Manifold: Wasm['Manifold'] }, k = 1) {
  const ribs: Manifold[] = [];
  // Leave the front 18 mm flat for the billboard and its support fins (as a 1:32 container's, k times).
  for (let x = 10 * k; x < W - 7 * k; x += 8 * k) ribs.push(box(x - k, sign === 'billboard' ? 18 * k : 7 * k, z - 0.1, x + k, D - 7 * k, z + k));
  return own(Manifold.union(ribs));
}
