// The props of the pit garage, drawn in detail at 1:32: tyres, a tool chest,
// a workbench, gas bottles, oil drums and crates. As every prop (props.ts):
// each part prints as it lies, without supports, inside the size it says.
// Each has colours of its own (PROP_COLOURS in building-colours.ts): the part
// in the first, what is marked as trim or as a door in the others.

import { painted, tagged } from './building-texture.ts';
import { stout } from './props-tools.ts';
import type { PropContext } from './props-more.ts';
import type { Manifold, Vec2 } from '../types.ts';

const STACKED = 4;
// How far each tyre of a stack lies off the middle: stacked by hand.
const OFF: readonly Vec2[] = [[0, 0], [0.35, 0.2], [-0.15, 0.3], [0.2, -0.15]];

/** Builds a prop of the pit garage; false when it is not one of them. */
export function buildPitProp(type: string, ctx: PropContext): boolean {
  const { W, D, H, box, turned, minus, union, add, own, wasm, onBack, name } = ctx;
  const { Manifold } = wasm;
  const main = (solid: Manifold, colours: string) => tagged(own, solid, colours, 0, 'prop');
  const trim = (solid: Manifold) => painted(own, solid, 'trim');
  const second = (solid: Manifold) => painted(own, solid, 'door');

  if (type === 'tyre-stack' || type === 'tyre') {
    const n = type === 'tyre' ? 1 : STACKED, h = H / n, R = W / 2 - (n > 1 ? 0.5 : 0), ri = 5, deep = 0.5, lugs = 22;
    const tyres = Array.from({ length: n }, (_, k) => {
      // A hair into the one under it: one solid.
      const z = k * (h - 0.02), [ox, oy] = OFF[k];
      // A ring in its side wall, where it shows: under another it would be a closed hollow.
      const ring: Vec2[] = k === n - 1 ? [[R - 2.1, z + h], [R - 2.5, z + h - 0.4], [R - 2.9, z + h]] : [];
      // Its shoulders and the bead round its bore at 45°: wide enough at the foot to lie off the middle of the one under it.
      const body = turned([[ri + 0.8, z], [R - 1.7, z], [R, z + 1.7], [R, z + h - 1], [R - 1, z + h], ...ring, [ri + 0.1, z + h], [ri, z + h - 0.1], [ri, z + 0.8]]);
      // The tread: notches round its edge, turned by half a one from tyre to tyre.
      const notch = Array.from({ length: lugs }, (_, i) => own(own(box(R - deep, -0.4, z - 1, R + 1, 0.4, z + h + 1).rotate([0, 0, ((i + (k % 2) / 2) * 360) / lugs])).translate([W / 2, D / 2, 0])));
      return own(minus(body, ...notch).translate([ox, oy, 0]));
    });
    add('', name, main(union(...tyres), 'rubber'));
    return true;
  }
  if (type === 'drum') {
    // Rolled hoops round it, a rim round its lid, two bungs in the lid, a white band.
    const R = W / 2, r = R - 0.7, a = H / 3, b = (2 * H) / 3;
    const hoop = (z: number): Vec2[] => [[r, z - 1], [R, z - 0.3], [R, z + 0.3], [r, z + 1]];
    const lower = turned([[0, 0], [R - 0.3, 0], [R, 0.3], [R, 0.7], [r, 1.4], ...hoop(a), [r, a + 1.6], [0, a + 1.6]]);
    const band = turned([[0, a + 1.6], [r, a + 1.6], [r, b - 1.6], [0, b - 1.6]]);
    const upper = turned([[0, b - 1.6], [r, b - 1.6], ...hoop(b), [r, H - 1.4], [R, H - 0.7], [R, H], [R - 1, H], [R - 1, H - 1], [0, H - 1]]);
    const bungs = [[-4.5, 0, 1.6], [4.5, 1.5, 1]].map(([x, y, q]) => own(own(Manifold.cylinder(0.81, q, q, 6)).translate([W / 2 + x, D / 2 + y, H - 1.01])));
    add('', name, union(main(union(lower, upper), 'drum'), trim(band), ...bungs.map(trim)));
    return true;
  }
  if (type === 'gas-bottle') {
    // A foot ring, a round shoulder in a second colour, a neck and a guard round the valve.
    const R = W / 2, z = H - 7.5, s = R - 1.6;
    const body = turned([[0, 0], [R - 0.2, 0], [R - 0.2, 1.6], [R - 0.6, 2], [R, 2.6], [R, z], [0, z]]);
    // The shoulder is a quarter round, stood up so that it never closes in flatter than it can be printed.
    const round = Array.from({ length: 9 }, (_, i): Vec2 => [1.6 + s * Math.cos((i * Math.PI) / 16), z + 3.6 * Math.sin((i * Math.PI) / 16)]);
    const shoulder = turned([[0, z], ...round, [1.6, z + 4.4], [0, z + 4.4]]);
    const guard = turned([[0, z + 4.4], [1.6, z + 4.4], [2.4, z + 5.2], [2.4, H], [1.7, H], [1.7, H - 0.9], [0, H - 0.9]]);
    // Two openings in the guard, for the valve.
    const open = box(W / 2 - 0.5, -1, H - 0.9, W / 2 + 0.5, D + 1, H + 1);
    add('', name, union(main(body, 'bottle'), trim(shoulder), second(minus(guard, open))));
    return true;
  }
  if (type === 'crate') {
    // Boards inside a frame on each side, a lid of planks, stood proud of the sides.
    const f = 2.2, deep = 0.7, top = H - 0.3;
    // The board panel of one side, sunk between the posts and the rails, its edges sloping so the top rail prints.
    const cuts: Manifold[] = [];
    const lines: Manifold[] = [];
    const sunk = (L: number) => {
      const at = (e: number, y: number) => [[f - e, y, f - e], [L - f + e, y, f - e], [L - f + e, y, top - f + e], [f - e, y, top - f + e]] as [number, number, number][];
      return own(Manifold.hull([...at(0, deep), ...at(deep + 1, -1)]));
    };
    const board = (L: number, z: number) => own(Manifold.hull(([[deep + 0.35, z], [deep - 0.1, z - 0.45], [deep - 0.1, z + 0.45]] as Vec2[]).flatMap(([y, q]): [number, number, number][] => [[f, y, q], [L - f, y, q]])));
    const sides: [number, number, number, number][] = [[W, 0, 0, 0], [W, W, D, 180], [D, W, 0, 90], [D, 0, D, 270]];
    for (const [L, x, y, turn] of sides) {
      const place = (m: Manifold) => own(own(m.rotate([0, 0, turn])).translate([x, y, 0]));
      cuts.push(place(sunk(L)));
      for (let k = 1; k < 4; k++) lines.push(place(board(L, f + (k * (top - 2 * f)) / 4)));
    }
    for (let k = 1; k < 5; k++) lines.push(box((k * W) / 5 - 0.25, -1, top - 0.5, (k * W) / 5 + 0.25, D + 1, H + 1));
    const wood = minus(box(0, 0, 0, W, D, top), ...cuts, ...lines);
    // Two steel straps over the lid.
    const straps = [3.2, D - 4.6].map((y) => trim(box(0.4, y, top - 0.6, W - 0.4, y + 1.4, H)));
    add('', name, union(main(wood, 'wood'), ...straps));
    return true;
  }
  if (type === 'tool-chest') {
    // Drawers from shallow to deep with a steel pull along each, a lock, a rubber mat on top; it lies on its back.
    const lip = 0.5, grip = 0.9, x0 = lip, x1 = W - lip, y0 = grip;
    const heights = [2.4, 2.4, 3.2, 3.2, 4.1, 4.9], z0 = 2.4;
    const body = union(box(x0, y0, z0 - 0.01, x1, D, H - 1), box(x0 + 1, y0 + 1, 0, x1 - 1, D, z0));
    const cuts: Manifold[] = [], pulls: Manifold[] = [];
    let z = z0 + 0.6;
    for (const h of heights) {
      // A drawer: a line round it, its pull along the top.
      cuts.push(box(x0 + 0.8, y0 - 1, z - 0.25, x1 - 0.8, y0 + 0.5, z + 0.25));
      pulls.push(box(x0 + 1.6, y0 - grip, z + h - 1.3, x1 - 1.6, y0 + 0.01, z + h - 0.6));
      z += h;
    }
    cuts.push(box(x0 + 0.8, y0 - 1, z - 0.25, x1 - 0.8, y0 + 0.5, z + 0.25));
    for (const x of [x0 + 0.8, x1 - 0.8]) cuts.push(box(x - 0.25, y0 - 1, z0 + 0.35, x + 0.25, y0 + 0.5, z + 0.25));
    const lock = box(W / 2 - 0.7, y0 - 0.5, z + 0.35, W / 2 + 0.7, y0 + 0.01, H - 0.99);
    // Its ribs run front to back: upright as it prints.
    const mat = minus(box(0, y0 - lip, H - 1, W, D, H), ...Array.from({ length: 8 }, (_, k) => box(2 + k * 2.2, -1, H - 0.4, 2.6 + k * 2.2, D + 1, H + 1)));
    add('', name, union(main(minus(body, ...cuts), 'chest'), ...pulls.map(trim), trim(lock), second(mat)), onBack);
    return true;
  }
  if (type === 'workbench') {
    // A top of planks with tools lying on it, two steel end frames, a shelf with boxes on it.
    const t = 1.5, leg = 1.6, inset = 3, high = H - 1, play = 0.2;
    const planks = [1, 2, 3].map((k) => box(-1, (k * D) / 4 - 0.25, high - 0.45, W + 1, (k * D) / 4 + 0.25, H + 2));
    const spanner = union(box(8, 4.2, high - 0.46, 17, 5.4, H - 0.3), ...[7.6, 17.4].map((x) => own(own(Manifold.cylinder(1.16, 1.5, 1.5, 6)).translate([x, 4.8, high - 0.46]))));
    const hammer = box(21, 9.6, high - 0.46, 29, 10.6, H - 0.3), head = box(28.4, 7.9, high - 0.46, 30.4, 12.3, H);
    // A box of parts, open at the top.
    const tray = minus(box(34, 3, high - 0.46, 41, 10, H), box(34.8, 3.8, high + 0.3, 40.2, 9.2, H + 1));
    add('top', 'top', union(main(minus(box(0, 0, high - t, W, D, high), ...planks), 'wood'), trim(spanner), trim(head), main(hammer, 'wood'), second(tray)));
    for (const side of [0, 1]) {
      const x0 = side ? W - inset - t : inset, zt = high - t;
      const bits = [box(x0, 0, 0, x0 + t, leg, zt), box(x0, D - leg, 0, x0 + t, D, zt), box(x0, 0, zt - 2.5, x0 + t, D, zt), box(x0, 0, 4, x0 + t, D, 5.5)];
      // A cross between the legs, over the shelf's rail.
      const half = stout(0.8) / Math.SQRT2;
      const [ya, yb, za, zb] = [leg / 2, D - leg / 2, 9.2, zt - 1.5];
      for (const [p, q] of [[ya, yb], [yb, ya]]) bits.push(own(Manifold.hull([[p, za], [q, zb]].flatMap(([y, z]): [number, number, number][] => [x0, x0 + t].flatMap((x): [number, number, number][] => [[x, y - half, z], [x, y + half, z], [x, y, z - half], [x, y, z + half]])))));
      // A ledge on its inside for the shelf.
      bits.push(side ? box(x0 - 1.5, leg, 4, x0 + 0.01, D - leg, 5.5) : box(x0 + t - 0.01, leg, 4, x0 + t + 1.5, D - leg, 5.5));
      add('end-' + (side + 1), 'end ' + (side + 1), main(union(...bits), 'bench'), side ? [-90, 90] : [90, 90]);
    }
    const [sx0, sx1, sy0, sy1] = [inset + t + play, W - inset - t - play, leg + play, D - leg - play];
    // On the shelf: a tool box with a handle, two bins.
    const kit = union(box(9, 4, 6.49, 19, 10, 10.5), box(10, 5.5, 10.49, 18, 8.5, 11.3));
    const bins = [23, 30.5].map((x) => minus(box(x, 3.5, 6.49, x + 6, 11, 10), box(x + 0.9, 4.4, 7.4, x + 5.1, 10.1, 11)));
    add('shelf', 'shelf', union(main(box(sx0, sy0, 5.5, sx1, sy1, 6.5), 'wood'), second(kit), ...bins.map(trim)));
    return true;
  }
  return false;
}
