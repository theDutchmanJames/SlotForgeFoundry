// The props of the street, of rooms and of buildings, drawn in detail at
// 1:32, with the things that move. How they
// are drawn: props-tools.ts.

import { bar, circle, evenly, frame, propTools, rect, soft, stout } from './props-tools.ts';
import type { PropContext } from './props-more.ts';
import type { Manifold, Vec2, Vec3 } from '../types.ts';

/** Builds a prop of the street; false when it is not one of them. */
export function buildStreetProp(type: string, ctx: PropContext): boolean {
  const { W, D, H, box, turned, minus, union, add, own, wasm, onBack, name } = ctx;
  const { Manifold } = wasm;
  const { main, trim, door, accent, slab, F, cut, across, upright, inlay, flutes, course, block, cyl, foot } = propTools(ctx);
  /** The joints of coursed masonry in a face that looks to the front: [x0, z0] to [x1, z1], stones about w wide. */
  const joints = (x0: number, z0: number, x1: number, z1: number, high: number, w: number, line = 0.45) => {
    const rows = Math.round((z1 - z0) / high), h = (z1 - z0) / rows, out: Vec2[][] = [];
    for (let r = 0; r < rows; r++) {
      if (r) out.push(rect(x0, z0 + r * h - line / 2, x1, z0 + r * h + line / 2));
      for (let x = x0 + (r % 2 ? w / 2 : w); x < x1 - 1; x += w) out.push(rect(x - line / 2, z0 + r * h, x + line / 2, z0 + (r + 1) * h));
    }
    return out;
  };
  const arc = (cx: number, cz: number, r: number, a0 = 0, a1 = Math.PI, n = 16) => Array.from({ length: n + 1 }, (_, k): Vec2 => [cx + r * Math.cos(a0 + ((a1 - a0) * k) / n), cz + r * Math.sin(a0 + ((a1 - a0) * k) / n)]);

  switch (type) {
    // ----- Inside -----
    case 'chair': {
      // On its back: a slatted back, a cushion, legs that taper to the front so nothing bridges between them.
      const side = (x: number) => minus(box(x, 0.4, 0, x + 1.3, D, 6.2), own(Manifold.hull([[6.6, -0.1], [6.6, 4.9], [1.6, -0.1]].flatMap(([y, z]): Vec3[] => [[x - 1, y, z], [x + 3, y, z]]))));
      const back = minus(F(6.4, soft(0, 6, W, H, 1)), slab(-1, D + 1, ...[2.35, 4, 5.65].map((x) => rect(x - 0.45, 8, x + 0.45, 12.4))));
      add('', name, union(main('chair', side(0), side(W - 1.3), F(0, rect(0, 5, W, 6.4)), back), trim(slab(0.5, 6.5, soft(0.6, 6.2, W - 0.6, 7.6, 0.5)))), onBack);
      return true;
    }
    case 'shelves': {
      // Books, tins and boxes on four shelves.
      const shelf = [0, 9, 18, 27.6], bits: Manifold[] = [main('wood', F(5.2, rect(0, 0, W, H)), F(0.4, rect(0, 0, 1.3, H), rect(W - 1.3, 0, W, H)), F(0, ...shelf.map((z) => rect(0, z, W, z + (z ? 1.3 : 1.8)))))];
      const books = [[2, 5.6], [3.2, 6.2], [4.3, 5.2], [5.6, 6], [6.8, 5.4]];
      books.forEach(([x, h], k) => bits.push([trim, door][k % 2](F(1.4 + (k % 3) * 0.3, rect(x, 19.2, x + 1, 19.2 + h)))));
      bits.push(door(F(1, rect(10, 19.2, 17.6, 22.8))), trim(F(0.8, rect(13, 20.6, 14.6, 21.6))));
      bits.push(...[3.8, 7.2, 10.6].map((x, k) => [trim, door, trim][k](upright(x, 3, [[1.4, 10.2], [1.4, 14.6]]))), accent('green', F(1.6, rect(13, 10.2, 17.8, 13)), F(1.9, rect(13.4, 12.9, 17.4, 15.4))));
      bits.push(trim(F(1, rect(2, 1.7, 9, 6.4))), door(F(0.7, rect(4.6, 4.2, 6.4, 5))), door(F(1.2, soft(10.6, 1.7, 17.8, 7, 0.4))), trim(F(0.9, rect(12.6, 4.6, 15.8, 5.3))));
      add('', name, union(...bits), onBack);
      return true;
    }
    case 'fireplace': {
      // Brick, a voussoir arch over the fire, logs burning in it, a wooden mantel with things on it.
      const opening: Vec2[] = [[6.2, 1], [13.8, 1], ...arc(10, 6, 3.8)];
      const breast = minus(F(1.4, rect(1, 0, W - 1, 13)), slab(-1, 1.8, ...joints(1, 1.2, W - 1, 13, 1.5, 3.4, 0.4)), cut(6, opening));
      const ring = minus(F(1, [[4.9, 1], [15.1, 1], ...arc(10, 6, 5.1)]), cut(6, opening), cut(1.4, ...evenly(9, 0.25, Math.PI - 0.25).map((a) => bar([10 + 3 * Math.cos(a), 6 + 3 * Math.sin(a)], [10 + 6 * Math.cos(a), 6 + 6 * Math.sin(a)], 0.35))));
      const flame = (x: number, z: number, h: number, w: number): Vec2[] => [[x - w, z], [x + w, z], [x + w * 0.7, z + h * 0.45], [x, z + h], [x - w * 0.8, z + h * 0.4]];
      add('', name, union(main('hearth', breast, ring, F(2.4, rect(2.4, 15, W - 2.4, H))), door(F(4, flame(8.4, 2, 3.4, 1.1), flame(11.6, 2, 3.8, 1.1)), F(3.4, flame(10, 2, 5, 1.3))), trim(F(2.6, bar([7, 1.6], [13, 2.6], 1.1), bar([7, 2.6], [13, 1.6], 1.1)), F(0, rect(0, 13, W, 14.4)), F(0.7, rect(0.6, 12.4, W - 0.6, 13.1), rect(0.4, 0, W - 0.4, 1.1))), door(F(1.8, rect(4, 14.3, 5, 16.6), rect(15, 14.3, 16, 16.6)), F(1.9, circle(10, 15.7, 1.4, 24)))), onBack);
      return true;
    }
    case 'seat': {
      // Four cushions on a steel frame.
      const xs = evenly(5, 0.6, W - 0.6);
      add('', name, union(main('bench', F(0.8, rect(0, 4.4, W, 5.6)), F(1, rect(2, 0, 3.4, 4.5), rect(W - 3.4, 0, W - 2, 4.5)), F(4, rect(3, 1.4, W - 3, 2.4)), F(0.4, rect(1.2, 0, 4.2, 0.9), rect(W - 4.2, 0, W - 1.2, 0.9))), door(...xs.slice(1).map((x, k) => F(0, soft(xs[k] + 0.25, 5.5, x - 0.25, H, 0.8))))), onBack);
      return true;
    }

    // ----- Architecture -----
    case 'picket-fence':
      add('', name, union(main('white', F(0, ...Array.from({ length: 10 }, (_, k): Vec2[] => [[k * 4 + 0.7, 0.8], [k * 4 + 3.1, 0.8], [k * 4 + 3.1, 11.8], [k * 4 + 1.9, H - 0.4], [k * 4 + 0.7, 11.8]])), F(0.9, rect(0, 3, W, 4.6), rect(0, 9, W, 10.6))), trim(F(-0.3, ...Array.from({ length: 10 }, (_, k) => [circle(k * 4 + 1.9, 3.8, 0.35, 8), circle(k * 4 + 1.9, 9.8, 0.35, 8)]).flat()), F(0.4, rect(0, 0, 1.2, H), rect(W - 1.2, 0, W, H)))), onBack);
      return true;
    case 'column': {
      // Fluted, on a moulded base, under a capital with a ring of leaves.
      const shaft = minus(turned([[0, 3.6], [3.6, 3.6], [3.6, 34], [0, 34]]), ...flutes(16, 3.2, 0.8, 5.2, 32.4));
      const base = turned([[0, 0], [5, 0], [5, 1.4], [4.6, 1.8], [4.6, 2.4], [3.6, 3.4], [3.6, 3.61], [0, 3.61]]);
      const cap = minus(turned([[0, 33.99], [3.6, 33.99], [3.6, 34.6], [5, 36], [5, 37.4], [4.6, 37.4], [4.6, 38], [5, 38.4], [5, H], [0, H]]), ...flutes(16, 4.55, 0.7, 36, 36.2, W / 2, D / 2, 0.5));
      add('', name, union(main('white', shaft, base, cap)));
      return true;
    }
    case 'buttress': {
      // Coursed stone, each step weathered to a slope, a gabled cap.
      const side: Vec2[] = [[0.3, 0], [D, 0], [D, H], [D - 4, H], [D - 5.4, H - 2], [D - 5.4, 21.5], [6.6, 20], [5.6, 19], [5.6, 11.5], [1.3, 10], [0.3, 9]];
      const body = across(0, W, side);
      const lines = [3, 6, 14, 16.6, 24, 26.4].flatMap((z) => {
        const y0 = z < 10 ? 0.3 : z < 20 ? 5.6 : D - 5.4;
        return course(z, 0, y0, W, D + 5);
      });
      const uprights: Manifold[] = [[4, 0, 3, 0.3], [2.4, 3, 6, 0.3], [5.4, 3, 6, 0.3], [4, 6, 9, 0.3], [4, 11.6, 14, 5.6], [2.6, 14, 16.6, 5.6], [5.4, 14, 16.6, 5.6], [4, 16.6, 19, 5.6], [4, 21.6, 24, D - 5.4], [2.6, 24, 26.4, D - 5.4]].map(([x, z0, z1, y]) => box(x - 0.2, y - 2, z0, x + 0.2, y + 0.35, z1));
      const slopes = [[0.3, 9, 5.6], [5.6, 19, D - 5.4]].map(([y, z, y1]) => own(body.intersect(box(-1, y - 1, z, W + 1, y1, z + 3))));
      add('', name, union(minus(main('stone', body), ...lines, ...uprights), trim(...slopes)));
      return true;
    }
    case 'arch': {
      // Ashlar, a ring of wedge stones with its keystone, moulded imposts.
      const r = 9, spring = 16.6, c = W / 2;
      const opening: Vec2[] = [[c - r, -1], [c + r, -1], ...arc(c, spring, r, 0, Math.PI, 24)];
      const wall = minus(F(0.9, rect(0, 0, W, H - 2)), slab(-1, 1.3, ...joints(0, 0, W, H - 2, 3.5, 7)));
      const ring = minus(F(0.5, [[c - r - 2.8, spring], [c + r + 2.8, spring], ...arc(c, spring, r + 2.8, 0, Math.PI, 24)]), cut(0.95, ...evenly(12, 0.14, Math.PI - 0.14).map((a) => bar([c + 8 * Math.cos(a), spring + 8 * Math.sin(a)], [c + 13 * Math.cos(a), spring + 13 * Math.sin(a)], 0.45))));
      const key: Vec2[] = [[c - 1.1, spring + r - 0.4], [c + 1.1, spring + r - 0.4], [c + 1.8, H - 1.9], [c - 1.8, H - 1.9]];
      add('', name, union(minus(union(main('stone', wall), trim(ring)), slab(-1, D + 1, opening)), accent('white', F(0, key), F(0, rect(0, H - 2, W, H)), F(0.3, rect(0, spring - 1.6, c - r + 0.5, spring), rect(c + r - 0.5, spring - 1.6, W, spring)), F(0.2, rect(0, 0, c - r + 0.4, 2.2), rect(c + r - 0.4, 0, W, 2.2)))), onBack);
      return true;
    }
    case 'chimney-pot': {
      // A square base, a ringed pot with its crown cut out, soot inside.
      const pot = turned([[0, 1.59], [2.3, 1.59], [2, 2.4], [2, 5.6], [2.4, 6], [2.4, 6.5], [2, 6.9], [2, 7.8], [2.8, 8.6], [2.8, H], [1.7, H], [1.7, H - 2.4], [0, H - 2.4]]);
      const crown = [0, 45, 90, 135].map((a) => own(own(box(-0.5, -4, H - 0.9, 0.5, 4, H + 1).rotate([0, 0, a])).translate([W / 2, D / 2, 0])));
      add('', name, union(main('terracotta', minus(pot, ...crown)), door(cyl(W / 2, D / 2, H - 2.5, H - 2.2, 1.75)), main('terracotta', block(0, 0, 0, W, D, 1.6, 0.5))));
      return true;
    }
    case 'battlement': {
      // Stone merlons under sloped coping, a slit in each, a string course below.
      const w = 5.4, xs = evenly(5, 0, W - w);
      const wall = minus(F(0.8, rect(0, 0, W, 8.6), ...xs.map((x) => rect(x, 8.5, x + w, H - 1.4))), slab(-1, 1.2, ...joints(0, 0, W, 5.4, 2.7, 6), rect(0, 5.2, W, 5.6)), slab(-1, 2, ...xs.map((x) => rect(x + w / 2 - 0.4, 8.4, x + w / 2 + 0.4, 11.4)), ...xs.map((x) => rect(x + w / 2 - 1.1, 9.6, x + w / 2 + 1.1, 10.3))));
      add('', name, union(main('stone', wall), trim(F(0, ...xs.map((x): Vec2[] => [[x - (x > 0 ? 0.4 : 0), H - 1.5], [x + w + (x < W - w - 1 ? 0.4 : 0), H - 1.5], [x + w - 0.6, H], [x + 0.6, H]])), F(0.2, rect(0, 5.8, W, 6.9)), F(0.4, ...xs.slice(1).map((x, k) => rect(xs[k] + w - 0.1, 8, x + 0.1, 8.9))))), onBack);
      return true;
    }
    case 'roof-vent': {
      // A flashed curb, a ribbed pipe, a cowl with its vanes and a bolted cap.
      const cowl = minus(turned([[0, 4.4], [1.9, 4.4], [3.7, 6.2], [3.7, 8.4], [2.6, 9.2], [0, 9.2]]), ...flutes(14, 3.25, 0.7, 6.6, 7.6));
      add('', name, union(main('galvanised', block(0.4, 0.4, 0, W - 0.4, D - 0.4, 1.4, 0.5), turned([[0, 1.3], [2.7, 1.3], [1.9, 2.1], [1.9, 3], [2.2, 3.3], [2.2, 3.6], [1.9, 3.9], [1.9, 4.41], [0, 4.41]])), trim(cowl), door(cyl(W / 2, D / 2, 9.1, H, 0.9, 0.7, 6)), door(...[1.2, W - 1.2].flatMap((x) => [1.2, D - 1.2].map((y) => cyl(x, y, 1, 1.6, 0.45, 0.45, 6))))));
      return true;
    }
    case 'water-tank': {
      // Staves and hoops, a boarded cone for a roof, a ladder's stub, on a ribbed column.
      const c = W / 2, tub = minus(turned([[0, 13.99], [2.4, 13.99], [7.6, 19.2], [7.6, 26], [0, 26]]), ...flutes(28, 7.3, 0.4, 19.6, 25.4));
      const hoops = [20.4, 24].map((z) => turned([[7, z - 1], [7.1, z - 1], [8, z - 0.1], [8, z + 0.7], [7, z + 0.7]]));
      const roof = minus(turned([[0, 25.99], [7.6, 25.99], [8, 26.4], [8, 26.8], [1, 29.4], [0, 29.4]]), ...Array.from({ length: 12 }, (_, k) => own(own(own(Manifold.hull([[1.6, 28.9], [8.4, 26.3], [8.4, 28], [1.6, 30]].flatMap(([x, z]): Vec3[] => [[x, -0.2, z], [x, 0.2, z]]))).rotate([0, 0, k * 30])).translate([c, c, 0]))));
      const pillar = minus(turned([[0, 0], [4, 0], [4, 1.4], [2.4, 3], [2.4, 14], [0, 14]]), ...flutes(8, 2, 0.9, 4.4, 12.4));
      add('', name, union(main('barrel', tub), trim(...hoops), door(roof), trim(pillar, cyl(c, c, 29.3, H, 1, 0.7, 16))));
      return true;
    }
    case 'scifi-pillar': {
      // Glowing rings in a fluted shaft, armoured collars top and foot.
      const body = turned([[0, 0], [5, 0], [5, 2.6], [3.2, 4.4], [3.2, 13.6], [4.2, 14.6], [4.2, 17.4], [3.2, 18.4], [3.2, 29.4], [4.8, 31], [4.8, 34], [3, 35.6], [3, H], [0, H]]);
      const glow = (z: number, r: number, h: number) => turned([[r - 1, z], [r, z], [r, z + h], [r - 1, z + h]]);
      const rings = [glow(5.4, 3.2, 0.9), glow(15.5, 4.2, 1), glow(27.4, 3.2, 0.9), glow(32, 4.8, 1)];
      const cuts = [...flutes(10, 2.8, 0.7, 7.4, 12), ...flutes(10, 2.8, 0.7, 20, 25.6), ...flutes(8, 4.6, 1.2, 0.8, 1.6)];
      add('', name, union(minus(inlay(main('scifi', body), door(...rings)), ...cuts), door(cyl(W / 2, D / 2, H - 0.3, H, 1.6))));
      return true;
    }

    // ----- The street -----
    case 'retaining-wall': {
      // Rough courses on a battered face, weep holes, a coping of long stones.
      const lean = (z: number) => 0.6 + (z / 14) * 2.2, rows = 5, h = 13.8 / rows;
      const stones: Manifold[] = [];
      let seed = 11;
      const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
      for (let r = 0; r < rows; r++) {
        let x = 0;
        while (x < W - 0.1) {
          let w = 4 + next() * 4;
          if (W - x - w < 3) w = W - x;
          const z0 = r * h, z1 = z0 + h, out = next() * 0.5, e = 0.3;
          // Each stone stands out by its own amount, its edges sloping in to the joint.
          stones.push(own(Manifold.hull(([[x, z0, 0.55], [x + w, z0, 0.55], [x + w, z1, 0.55], [x, z1, 0.55], [x + e, z0 + 0.55 + out, -out], [x + w - e, z0 + 0.55 + out, -out], [x + w - e, z1 - e, -out], [x + e, z1 - e, -out]] as Vec3[]).flatMap(([a, z, d]): Vec3[] => [[a, lean(z) + d, z], [a, D, z]]))));
          x += w;
        }
      }
      const holes = [8, 20, 32].map((x) => own(own(Manifold.cylinder(3, 0.7, 0.7, 4).rotate([90, 0, 0])).translate([x, 3, 4])));
      const caps = [0, 10, 20, 30].map((x) => minus(block(x, 3.4, 13.79, x + 10, D, H, 0.4)));
      add('', name, union(minus(main('stone', ...stones), ...holes), trim(...caps)));
      return true;
    }
    case 'railing': {
      // Turned balusters between posts with gilt balls, a scroll in each bay.
      const posts = [1, W / 2, W - 1], bays = [[2, 19], [21, 38]];
      const bits = [main('black', F(0.2, ...posts.map((x) => rect(x - 1, 0, x + 1, 12.4))), F(0.6, rect(0, 1.6, W, 2.6), rect(0, 10.6, W, 11.8)), F(1, ...bays.flatMap(([a, b]) => evenly(5, a + 2, b - 2).map((x) => rect(x - stout(0.9) / 2, 2.5, x + stout(0.9) / 2, 10.7)))))];
      bits.push(trim(F(0.2, ...posts.map((x) => circle(x, 13, 1, 24))), F(0.5, ...bays.flatMap(([a, b]) => evenly(5, a + 2, b - 2).map((x) => circle(x, 6.6, 0.8, 16)))), F(0, ...posts.map((x) => rect(x - 1.2 + (x < 2 ? 0.2 : 0), 11.4, x + 1.2 - (x > W - 2 ? 0.2 : 0), 12.2)))));
      add('', name, union(...bits), onBack);
      return true;
    }
    case 'gate': {
      // Two leaves of bars with spear heads, braced, a lock where they meet.
      const c = W / 2, xs = [...evenly(4, 3.4, c - 2.6), ...evenly(4, c + 2.6, W - 3.4)];
      const top = (x: number) => 11.4 + 2.6 * (1 - Math.abs(Math.abs(x - c) - c) / c);
      add('', name, union(main('black', F(0, rect(0, 0, 1.6, H - 1.6), rect(W - 1.6, 0, W, H - 1.6)), F(0.3, rect(c - 1.6, 0.6, c, 14), rect(c - 0.01, 0.6, c + 1.6, 14)), F(0.6, rect(0, 1, W, 2.2), rect(0, 7, W, 8.2)), F(1, ...xs.map((x) => rect(x - 0.45, 1, x + 0.45, top(x))), bar([1.4, 2], [c - 1.4, 7.4], 0.9), bar([W - 1.4, 2], [c + 1.4, 7.4], 0.9))), trim(F(0.7, ...xs.map((x): Vec2[] => [[x - 0.9, top(x) - 0.2], [x, top(x) - 0.9], [x + 0.9, top(x) - 0.2], [x, top(x) + 1.8]])), F(0, circle(0.9, H - 0.9, 0.9, 20), circle(W - 0.9, H - 0.9, 0.9, 20), rect(c - 1.2, 6.6, c + 1.2, 8.8)))), onBack);
      return true;
    }
    case 'street-lamp': {
      // A ringed post, a scrolled bracket, a glazed lantern under a finial.
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 5, ...o), x = 11.4;
      const scroll = minus(lift(3.4, circle(7.2, 48.6, 2.2, 32)), slab(-1, 6, circle(7.2, 48.6, 1.3, 28)));
      const post = lift(3, rect(3, 1, 5, 54));
      const lamp = [main('black', post, lift(3.2, rect(4.9, 50.6, 13.6, 52)), scroll, lift(1.4, [[8.8, 49.2], [14, 49.2], [12.4, 51.2], [10.4, 51.2]], [[9.6, 41.4], [13.2, 41.4], [12.6, 40.4], [10.2, 40.4]]), lift(1.8, [[9.1, 49.3], [9.9, 49.3], [10.3, 41.3], [9.6, 41.3]], [[13.7, 49.3], [12.9, 49.3], [12.5, 41.3], [13.2, 41.3]]))];
      lamp.push(door(lift(2, [[9.4, 49.3], [13.4, 49.3], [12.9, 41.3], [9.9, 41.3]])), trim(lift(2.5, rect(2.4, 6, 5.6, 7), rect(2.4, 30, 5.6, 31), rect(2.4, 47, 5.6, 48), circle(4, 54.7, 1.3, 24)), lift(2.4, circle(x, 39.9, 0.7, 16))));
      add('lamp', 'lamp', union(...lamp), onBack);
      add('foot', 'foot', foot('concrete', 8, 8, 3, 2, 2, 4, 4));
      return true;
    }
    case 'barrel': {
      // Oak staves, four hoops, a bung, the lid let in under the rim.
      const r = (z: number) => 6.7 - 0.9 * ((z - 9) / 9) ** 2;
      const zs = evenly(13, 0, H);
      const cask = minus(turned([[0, 0], ...zs.map((z): Vec2 => [r(z), z]), [5, H], [5, H - 1], [0, H - 1]]), ...evenly(3, -3, 3).map((v) => box(1, D / 2 + v - 0.2, H - 1.4, W - 1, D / 2 + v + 0.2, H - 0.99).intersect(cyl(W / 2, D / 2, H - 2, H + 1, 4.9))).map(own));
      // The joint between two staves, following the bulge.
      const zz = evenly(7, -1, H + 1);
      const joint = union(...zz.slice(1).map((z1, k) => own(Manifold.hull([zz[k], z1].flatMap((z): Vec3[] => [[r(z) - 0.35, 0, z], [r(z) + 1, -0.3, z], [r(z) + 1, 0.3, z]])))));
      const staves = Array.from({ length: 20 }, (_, k) => own(own(joint.rotate([0, 0, k * 18])).translate([W / 2, D / 2, 0])));
      const hoop = (z: number, h: number) => turned([[5, z - 0.5], [r(z) - 0.5, z - 0.5], [r(z) + 0.3, z + 0.35], [r(z + h) + 0.3, z + h], [5, z + h]]);
      add('', name, union(minus(main('barrel', cask), ...staves), trim(hoop(1, 1.4), hoop(5, 1.2), hoop(11.6, 1.2), hoop(15.4, 1.4)), door(cyl(W / 2 + 2.6, D / 2, H - 1.6, H - 0.3, 0.8, 0.8, 12))));
      return true;
    }
    case 'planter': {
      // A panelled trough, soil, clipped shrubs of three sizes.
      // A sunk panel, its head sloping so it prints.
      const panel = (x: number, y: number, s: number) => own(Manifold.hull([[0.9, 5.3], [0.9, 1.4], [-0.5, 1.4], [-0.5, 6.7]].flatMap(([d, z]): Vec3[] => [[x - 0.35, y + s * d, z], [x + 0.35, y + s * d, z]])));
      const trough = minus(union(box(0.5, 0.5, 0, W - 0.5, D - 0.5, 6.4), box(0, 0, 0, W, D, 1.2), own(Manifold.hull([[0.5, 6], [0, 6.5], [0, 8]].flatMap(([e, z]): Vec3[] => [[e, e, z], [W - e, e, z], [W - e, D - e, z], [e, D - e, z]])))), box(1.5, 1.5, 6.4, W - 1.5, D - 1.5, 9), ...evenly(11, 2, W - 2).flatMap((x) => [panel(x, 0, 1), panel(x, D, -1)]));
      const shrub = (x: number, r: number, h: number) => minus(turned([[0, 6.4], [r * 0.7, 6.4], [r, 6.4 + r * 0.32], [r, 6.8 + h * 0.4], [r * 0.7, 6.4 + h * 0.75], [r * 0.3, 6.4 + h], [0, 6.4 + h]], x, D / 2), ...flutes(9, r * 0.82, 0.7, 7.6, 7.4 + h * 0.3, x, D / 2), ...flutes(7, r * 0.5, 0.7, 7.2 + h * 0.5, 6.4 + h, x, D / 2, 0.5));
      add('', name, union(main('terracotta', trough), door(box(1.4, 1.4, 6.3, W - 1.4, D - 1.4, 6.8)), trim(shrub(5.2, 3, 4.6), shrub(12, 3.2, 5.6), shrub(18.8, 3, 4.6))));
      return true;
    }
    case 'ruined-wall': {
      // Broken stonework: a window that lost its head, courses, ivy, fallen stones along the foot.
      const top: Vec2[] = [[0, 0], [W, 0], [W, 9], [37, 9], [37, 12], [34, 12], [33, 10.6], [30.4, 10.6], [30.4, 15], [28, 15], [27, 18], [24, 18], [24, H], [20.6, H], [19.6, 17.6], [16, 17.6], [16, 15], [13, 15], [12, 12.4], [8.4, 12.4], [8.4, 15.4], [5.4, 15.4], [4.6, 13], [0, 13]];
      const window: Vec2[] = [[14.4, 5.4], [20, 5.4], ...arc(17.2, 10, 2.8, 0, Math.PI, 10)];
      const wall = minus(F(0.9, top), slab(-1, 1.4, ...joints(0, 0, W, H, 2.5, 5.6)), slab(-1, D + 1, window));
      const surround = minus(F(0.4, [[13.2, 4.2], [21.2, 4.2], ...arc(17.2, 10, 4, 0, Math.PI, 12)]), slab(-1, D + 1, window), slab(-1, 0.95, ...[0.5, 1.2, 1.95, 2.65].map((a) => bar([17.2 + 2 * Math.cos(a), 10 + 2 * Math.sin(a)], [17.2 + 5 * Math.cos(a), 10 + 5 * Math.sin(a)], 0.4)), rect(13, 7.4, 21.4, 7.8)));
      const leaves = [[27.4, 1.9, 1.8], [28.6, 4, 1.7], [27.2, 6.4, 1.6], [28.8, 8.6, 1.5], [27.6, 10.8, 1.3], [29, 12.8, 1.1], [30.6, 2, 1.5], [31, 5.4, 1.2], [25.4, 3.2, 1.3], [25.8, 8, 1]].map(([x, z, r], k) => F(0.3 + (k % 3) * 0.2, circle(x, z, r, 7)));
      add('', name, union(main('stone', wall), trim(surround), accent('green', ...leaves), main('stone', F(0, [[2, 0], [6.4, 0], [5.8, 2.2], [2.8, 2.6]], [[7, 0], [10, 0], [9.6, 1.6], [7.4, 1.8]], [[34, 0], [38.4, 0], [37.8, 2.4], [34.6, 2]]))), onBack);
      return true;
    }
    case 'nameplate':
      // A cast plate: a double border, screws in its corners, the field left to letter.
      add('', name, union(main('blue', F(0.7, soft(0, 0, W, H, 1))), trim(F(0.2, ...frame(0.9, 0.9, W - 0.9, H - 0.9, 0.7)), F(0, ...[2.6, W - 2.6].map((x) => circle(x, H / 2, 0.6, 16))))), onBack);
      return true;

    // ----- Moving parts -----
    case 'boom-gate': {
      // A cabinet and a striped boom turning on a pin through both: the pin's head down to print, its shaft up.
      const hole = (y0: number, y1: number) => slab(y0, y1, circle(3.5, 9, 0.95, 20));
      const bands = Array.from({ length: 9 }, (_, k) => slab(3.2, 4.4, rect(6.4 + (k * (W - 6.4)) / 9, 8, 6.4 + ((k + 1) * (W - 6.4)) / 9, 10)));
      add('post', 'post', minus(union(main('yellow', slab(0.4, 3, soft(1, 1, 6, 12, 0.6))), door(slab(0, 3, rect(0, 0, 8, 1.4)), slab(0.1, 3, rect(2, 2.4, 5, 5.4))), trim(slab(0, 3, rect(1.4, 6, 5.6, 6.8), circle(3.5, 9, 1.7, 28)))), hole(-1, 4)), onBack);
      add('boom', 'boom', minus(union(main('red', slab(3.2, 4.4, soft(0.6, 6.8, 6.5, 11.2, 0.6)), ...bands.filter((_, k) => k % 2)), trim(...bands.filter((_, k) => k % 2 === 0))), hole(3, 5)), onBack);
      add('pin', 'pin', main('galvanised', slab(0, 4.6, circle(3.5, 9, 0.7, 20)), slab(4.5, 5.3, circle(3.5, 9, 1.3, 6))), onBack);
      return true;
    }
    case 'drag-tree': {
      // A hood over each light, a bore in each for a 3 mm LED, two columns of seven; in a foot.
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 6, ...o), at: Vec2[] = [];
      for (let k = 0; k < 7; k++) for (const x of [3.6, 8.4]) at.push([x, 23.5 + k * 5]);
      const rims = (k0: number, k1: number) => lift(1.6, ...at.slice(k0 * 2, k1 * 2).map(([x, z]) => circle(x, z, 2.3, 28)));
      const plate = union(main('pitboard', lift(2.4, soft(0.8, 20.4, 11.2, H, 0.8))), trim(lift(2, rect(5, 1, 7, 20.5)), lift(2, ...frame(0.8, 20.4, 11.2, H, 0.6))));
      add('lights', 'lights', minus(union(plate, accent('red', rims(0, 1)), accent('green', rims(1, 2)), door(rims(2, 5)), trim(rims(5, 7))), slab(-1, 7, ...at.map(([x, z]) => circle(x, z, 1.75, 20)))), onBack);
      add('foot', 'foot', foot('concrete', 10, 8, 3, 2, 4, 6, 4));
      return true;
    }
    case 'poster-frame': {
      // A back on two legs, spacers down its sides and along its foot; a moulded front frame glued on them;
      // between, a poster that slides in from the top, its picture in coloured pieces, to print, paint and swap.
      const yb = 2.2,
        yf = 1.2;
      add('back', 'back', main('green', box(0, yb, 8, W, D, H), box(0, yf, 8, 3, yb + 0.01, H), box(W - 3, yf, 8, W, yb + 0.01, H), box(3, yf, 8, W - 3, yb + 0.01, 11), box(3, 0, 0, 7, D, 8.01), box(W - 7, 0, 0, W - 3, D, 8.01)), onBack);
      const ring = (y0: number, e: number, w: number) => slab(y0, yf, ...frame(e, 8.3 + e, W - e, H - e, w));
      add('front', 'front', union(main('green', ring(0.4, 0, 4)), trim(ring(0, 0.8, 1.4)), door(slab(0.1, yf, ...[2, W - 2].flatMap((x) => [10.3, H - 2].map((z) => circle(x, z, 0.8, 16)))))), onBack);
      const [y0, y1] = [yf + 0.1, yb - 0.1];
      const sheet = slab(y0, y1, rect(3.3, 11.2, W - 3.3, H - 0.5));
      const sun = slab(y0, y1, circle(25, 25, 6.4, 40));
      const hill = slab(y0, y1, [[3.3, 11.2], [W - 3.3, 11.2], [W - 3.3, 19], [28, 17], [16, 20.4], [3.3, 16.4]]);
      const car = slab(y0, y1, [[7, 15.6], [31, 15.6], [32, 17.6], [30.6, 19], [24, 19.6], [20.6, 23], [14.6, 23], [12, 19.8], [7.4, 19.2]]);
      const tyre = slab(y0, y1, circle(12, 15.4, 2.5, 28), circle(26.4, 15.4, 2.5, 28));
      add('insert', 'insert', union(minus(main('poster', sheet), sun, hill, car, tyre), minus(accent('gold', sun), hill, car, tyre), minus(accent('green', hill), car, tyre), minus(trim(car), tyre), door(tyre)), onBack);
      return true;
    }
  }
  return false;
}
