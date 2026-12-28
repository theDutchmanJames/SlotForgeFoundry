// The props of the workshop and of race day, drawn in detail at 1:32: the
// garage's, the pit lane's, scrutineering's, the slot-car table's and the
// machinery. How they are drawn: props-tools.ts.

import { bar, circle, evenly, frame, propTools, rect, soft, stout } from './props-tools.ts';
import type { PropContext } from './props-more.ts';
import type { Manifold, Vec2, Vec3 } from '../types.ts';

/** Builds a prop of the workshop; false when it is not one of them. */
export function buildWorkshopProp(type: string, ctx: PropContext): boolean {
  const { W, D, H, box, turned, minus, union, add, own, wasm, onBack, name } = ctx;
  const { Manifold } = wasm;
  const { main, trim, door, accent, slab, F, cut, S, across, upright, axle, hazard, flutes, block, cyl, foot } = propTools(ctx);
  const onSide = [-90, -90];
  // A wheel seen square on, its tyre at depth y: [tyre, rim].
  const wheel = (x: number, z: number, r: number, y: number) => {
    const spokes = Array.from({ length: 5 }, (_, k) => bar([x, z], [x + r * 0.62 * Math.cos((k * 2 * Math.PI) / 5 + 0.3), z + r * 0.62 * Math.sin((k * 2 * Math.PI) / 5 + 0.3)], r * 0.22));
    return { tyre: minus(F(y, circle(x, z, r)), cut(y + 0.8, circle(x, z, r * 0.66))), rim: union(F(y + 0.4, circle(x, z, r * 0.2, 16), ...spokes), minus(F(y + 0.5, circle(x, z, r * 0.67)), cut(y + 1.1, circle(x, z, r * 0.52)))) };
  };

  switch (type) {
    // ----- The garage -----
    case 'vise':
      add('', name, union(main('blue', F(0, soft(0, 0, W, 1.3, 0.4)), F(2, rect(2.6, 1.2, 7.4, 2.6)), F(1.2, [[1.6, 2.5], [8.6, 2.5], [9.2, 4.4], [9.2, 7.6], [5.7, 7.6], [5.7, 5], [1, 5]]), F(1.6, rect(1.2, 4.9, 4.6, 7.6))), main('blue', F(2.4, rect(3.9, 6, 4.7, H), rect(5.6, 6, 6.4, H), rect(0, 5.2, 5.8, 6.3))), trim(slab(0.8, 2.6, rect(3.9, 6, 4.7, H), rect(5.6, 6, 6.4, H)), slab(1.6, 2.6, rect(0, 5.2, 5.8, 6.3)), F(2, rect(-0.2, 3.4, 0.7, 7.8))), door(F(-0.2, circle(1.6, 0.65, 0.4, 6), circle(W - 1.6, 0.65, 0.4, 6)))), onBack);
      return true;
    case 'oil-drain': {
      // A drum on a wheeled foot, a sight glass, a wide pan on its stem.
      const tank = turned([[0, 0], [5.6, 0], [5.6, 1], [5, 1.6], [5, 5.6], [5.5, 6.1], [5.5, 6.7], [5, 7.2], [5, 10.4], [5.5, 10.9], [5.5, 11.5], [5, 12], [5, 13.4], [2, 16.4], [0, 16.4]]);
      const pan = turned([[0, 16.4], [1.4, 16.4], [1.4, 20], [5.7, 24.3], [5.7, H], [4.9, H], [4.9, 24.8], [2, 21.9], [0, 21.9]]);
      add('', name, union(main('red', tank), trim(pan), door(box(5.3, 0.6, 6.65, 6.7, 1.3, 9.6))));
      return true;
    }
    case 'engine-stand': {
      // A V engine from its front: rocker covers, heads, the pulleys and their belt.
      const tilt = (s: number, a: number, b: number, w: number): Vec2[] => bar([7 + s * a * 0.7, 11 + a * 0.7], [7 + s * b * 0.7, 11 + b * 0.7], w);
      const belt = [bar([7, 9.6], [10.2, 12.2], 0.6), bar([7, 9.6], [3.8, 12.2], 0.6), bar([3.8, 13.2], [10.2, 13.2], 0.6)];
      add('', name, union(main('blue', F(0, rect(0, 0, 3, 1.4), rect(W - 3, 0, W, 1.4)), F(2, rect(0, 0, W, 1)), F(5, rect(5.9, 0.9, 8.1, 9)), F(5, bar([1.6, 1], [6.4, 5.6], 1), bar([W - 1.6, 1], [7.6, 5.6], 1))), trim(F(3, [[4.4, 7.4], [9.6, 7.4], [11, 11.4], [9, 14.4], [5, 14.4], [3, 11.4]]), F(3.6, tilt(-1, 2.6, 6.6, 4.2), tilt(1, 2.6, 6.6, 4.2)), F(1.4, circle(7, 9.6, 1.5), circle(3.8, 12.7, 1.1, 24), circle(10.2, 12.7, 1.1, 24)), F(2.2, rect(5.4, 15.4, 8.6, 17))), door(F(2.6, tilt(-1, 6.4, 7.8, 4.6), tilt(1, 6.4, 7.8, 4.6)), F(2, ...belt), F(3, circle(7, 18, 2, 28), rect(6, 14, 8, 18)))), onBack);
      return true;
    }
    case 'compressor': {
      // The tank on its skids, its end domed; the motor and a guarded belt on top.
      const tank = [[4, 15.6], [3.6, 16.6], [2.8, 17.4], [1.4, W]].map(([r, x]) => S(x, circle(4.5, 6.1, r, 48)));
      add('', name, union(main('red', S(15, circle(4.5, 6.1, 4.3, 48)), ...tank, S(8.4, soft(1, 9.8, 8, H, 1.4))), trim(S(13.6, circle(4.5, 12.8, 1.9, 28)), S(9, circle(4.5, 12.8, 2.5, 28)), S(12, rect(3.4, 9.6, 5.6, 11.2)), S(11, circle(0.5 + 7, 11.4, 0.8, 16))), door(S(16.4, rect(0.6, 0, 1.8, 3), rect(7.2, 0, 8.4, 3)), S(16.4, rect(0.6, 1.4, 8.4, 2.4)), S(9, circle(4.5, 12.8, 0.8, 16)), S(W, circle(4.5, 6.1, 0.7, 16)))), onSide);
      return true;
    }
    case 'balancer': {
      // Cabinet with trays of weights, a wheel on the shaft under its hood, the screen on a post.
      const { tyre, rim } = wheel(4.9, 14.6, 4.1, 1);
      const hood = own(minus(F(3, circle(4.9, 14.6, 4.9, 48)), cut(5, circle(4.9, 14.6, 4.3, 48))).intersect(box(-1, 0, 14, 11, D, H)));
      add('', name, union(main('blue', F(3.4, soft(0.6, 0, W - 0.4, 12.4, 0.6)), hood, F(8, rect(8, 12, 9.4, 17))), trim(rim, F(2.6, rect(0.2, 11.6, W, 12.6)), F(3, soft(7.6, 16.6, W, H, 0.5)), F(3, rect(1.6, 2, 10.6, 3), rect(1.6, 4.6, 10.6, 5.6))), door(tyre, F(2.6, rect(8.3, 17.8, 11.3, 21.2)), F(2.8, rect(9.6, 7.6, 11, 9.6)))), onBack);
      return true;
    }
    case 'press': {
      // Two uprights drilled for the bed's pins, a ram under its cylinder, a gauge.
      const pins = [5, 11, 14, 17, 20, 23].flatMap((z) => [1.5, W - 1.5].map((x) => circle(x, z, 0.5, 12)));
      add('', name, union(main('orange', minus(F(1.6, rect(0, 0, 3, H), rect(W - 3, 0, W, H)), cut(2.2, ...pins)), F(1, rect(0, 25.4, W, 28.8)), F(0.4, rect(1, 7, W - 1, 9.6)), F(0, rect(0, 0, 4.4, 1.4), rect(W - 4.4, 0, W, 1.4))), trim(F(1.4, rect(5.8, 19.6, 10.2, 25.5)), F(2, rect(6.9, 14, 9.1, 19.7)), F(1.6, rect(6, 13.2, 10, 14.2)), F(0.6, circle(12.6, 27.1, 1.3, 24)), F(0, circle(3, 8.3, 0.6, 12), circle(W - 3, 8.3, 0.6, 12))), door(F(1, rect(5, 9.5, 7.2, 11.2), rect(8.8, 9.5, 11, 11.2)), F(0.3, bar([12.6, 27.1], [13.3, 27.8], 0.4)), F(0.7, rect(3.4, 26.4, 8, 27.8)))), onBack);
      return true;
    }
    case 'car-lift': {
      // Posts with the carriage running in them, arms in two lengths, pads, the motor on the left post.
      const bits: Manifold[] = [];
      for (const s of [1, -1]) {
        const x = (v: number) => (s > 0 ? v : W - v);
        const r = (a: number, z0: number, b: number, z1: number) => rect(Math.min(x(a), x(b)), z0, Math.max(x(a), x(b)), z1);
        bits.push(main('blue', minus(F(0.8, r(0, 0, 5, H)), cut(2, r(2, 3, 3.6, H - 2))), F(0, r(0, 0, 7, 1.4))));
        bits.push(trim(F(1.4, r(1.8, 6.6, 3.8, 13)), F(1, r(4.9, 8, 14, 10.6)), F(1.8, r(13.9, 8.4, 21, 10.2)), F(1, r(19, 10.1, 21.6, 11.2)), F(0.4, circle(x(1.2), 0.7, 0.4, 6), circle(x(5.9), 0.7, 0.4, 6))));
        bits.push(door(F(0.8, r(18.8, 11.1, 21.8, 12)), F(0.6, r(4.6, 7.6, 6, 11)), F(0.4, r(0.8, H - 6, 4.2, H - 3.4))));
      }
      bits.push(main('blue', F(3.4, rect(0, 0, W, stout(1)))), door(F(0.4, soft(0.6, 30, 4.4, 39, 0.6))), trim(F(0, circle(2.5, 36.4, 1, 16), circle(2.5, 32.6, 0.7, 16))));
      add('', name, union(...bits), onBack);
      return true;
    }

    // ----- The pit lane -----
    case 'quick-jack': {
      // Low frame on wheels, a cradle to lift by, a long handle with its grip.
      const rear = axle(12.6, 2, [[0, 0], [2, 0], [2, 1.7], [1.1, 2.6], [1.1, W - 2.6], [2, W - 1.7], [2, W], [0, W]]);
      add('', name, union(main('red', S(6.4, [[0.6, 1], [13, 1], [13, 3], [5, 3.4], [0.6, 3]]), S(5.4, [[11, 1.8], [13.4, 1.8], [D - 1, 7.2], [D - 1, 8.4]])), door(S(W, [[0, 3], [5.6, 3], [5.6, 7], [4.2, 7], [4.2, 5.6], [1.4, 5.6], [1.4, 7], [0, 7]])), trim(S(7, bar([5, 3], [10, 5.4], 0.9))), door(rear, S(W, circle(2.8, 1.6, 1.6, 24)), S(6.6, bar([24, 6.3], [D - 0.6, 8.3], 1.6)))), onSide);
      return true;
    }
    case 'bottle-cart': {
      // Two bottles strapped to a two-wheeled cart, gauges on their valves.
      const bottle = (x: number) => upright(x, 5, [[2.3, 1.6], [2.3, 21], [2, 22.2], [1.1, 23.1], [0.9, 24.6]]);
      const tap = (x: number) => union(F(4, rect(x - 1, 24.5, x + 1, 26)), F(3.4, circle(x + 0.9, 27, 1, 20)), F(4.4, rect(x - 0.4, 25.9, x + 0.4, 27)));
      add('', name, union(main('blue', F(0, rect(0.6, 0.6, W - 0.6, 1.7)), F(6.6, rect(0, 1, 1.1, H), rect(W - 1.1, 1, W, H), rect(0, H - 1.2, W, H)), F(2.2, rect(0.4, 8, W - 0.4, 9), rect(0.4, 16.4, W - 0.4, 17.4))), trim(bottle(3.3), tap(3.1), tap(8.3)), door(bottle(8.7), F(2, circle(1.6, 1.6, 1.6, 24), circle(W - 1.6, 1.6, 1.6, 24)))), onBack);
      return true;
    }
    case 'cooling-fan': {
      // Five blades in a drum on a stand, its grille two rings and a cross.
      const c: Vec2 = [8, 15], blades = Array.from({ length: 5 }, (_, k) => {
        const a = (k * 2 * Math.PI) / 5, p = (r: number, d: number): Vec2 => [c[0] + r * Math.cos(a + d), c[1] + r * Math.sin(a + d)];
        return [p(1, 0), p(5.6, 0.05), p(5.7, 0.4), p(5.3, 0.8), p(1.2, 1.1)];
      });
      const drum = minus(F(1, circle(...c, 7, 56)), cut(4.6, circle(...c, 7 - stout(0.9), 56)));
      add('', name, union(main('yellow', drum, F(4, rect(2.2, 1.2, 3.6, 12), rect(12.4, 1.2, 13.8, 12)), F(0.4, rect(1, 0, W - 1, 1.4)), F(4.6, rect(3, 4.4, 13, 5.6))), trim(F(2.8, ...blades)), door(F(1.8, circle(...c, 1.5, 24)), F(0.6, rect(2, 14.2, 2.8, 15.8), rect(13.2, 14.2, 14, 15.8)))), onBack);
      return true;
    }
    case 'hose-reel': {
      // Coils of hose on a drum, its crank, the end of the hose hanging down.
      const c: Vec2 = [7, 9];
      const coils = [5.6, 4.7, 3.8].map((r, k) => minus(F(1.4 + k * 0.5, circle(...c, r, 48)), cut(1.9 + k * 0.5, circle(...c, r - 0.55, 48))));
      add('', name, union(main('galvanised', F(5, circle(...c, 7, 56)), minus(F(1.4, circle(...c, 7, 56)), cut(5, circle(...c, 6.1, 56))), F(2.4, bar([1.4, 0.4], [6, 7], 1.2), bar([W - 1.4, 0.4], [8, 7], 1.2)), F(0, rect(0, 0, 3.4, 1.2), rect(W - 3.4, 0, W, 1.2)), F(4, rect(3, 0, W - 3, 1))), door(F(3.2, circle(...c, 5.6, 48)), ...coils), trim(F(0.8, circle(...c, 1.8, 24)), F(0.2, bar(c, [9.6, 11.6], 0.9)), F(-0.3, circle(9.6, 11.6, 0.8, 16)))), onBack);
      return true;
    }
    case 'tyre-warmer': {
      // A quilted blanket round the tyre, three straps with buckles.
      const R = W / 2 - 0.4;
      const quilt = minus(turned([[4, 0], [R - 0.6, 0], [R, 0.6], [R, 5.8], [R - 1.2, H], [4, H]]), ...flutes(18, R - 0.35, 0.7, 1.6, 4.4));
      const straps = [90, 210, 330].map((a) => own(own(own(own(Manifold.hull([[3.9, 0], [R + 0.25, 0], [R + 0.25, 5.7], [R - 1.05, H + 0], [3.9, H]].flatMap(([x, z]): Vec3[] => [[x, -1, z], [x, 1, z]]))).subtract(cyl(0, 0, -1, H + 1, 4, 4, 64))).rotate([0, 0, a + 180])).translate([W / 2, D / 2, 0])));
      add('', name, union(main('red', quilt), door(...straps)));
      return true;
    }
    case 'wheel-gun':
      add('', name, union(main('red', F(0.4, soft(0, 7.6, 4.6, 11.8, 0.8)), F(0.8, [[2, 1], [4.4, 1], [4.4, 8], [1.6, 8]])), door(F(0.4, rect(1.6, 0, 4.8, 1.4)), F(0.6, rect(0.8, 5.4, 1.8, 7)), F(0.2, rect(1, 9.2, 3.8, 10.2)), F(1.2, circle(4.4, 1.2, 0.6, 12))), trim(F(0.8, rect(4.5, 8.4, W, 11)), F(1, rect(1.4, 11.7, 3.4, 13), rect(1.8, 12.9, 3, H)))), onBack);
      return true;
    case 'tyre-rack': {
      const bits = [main('blue', F(2, rect(0, 0, 1.4, H), rect(W - 1.4, 0, W, H)), F(1.4, rect(0, 1, W, 2.2), rect(0, 10, W, 11.2)), F(7, rect(0, H - 1.2, W, H)), F(0, rect(0, 0, 2.6, 1.1), rect(W - 2.6, 0, W, 1.1)))];
      for (const x of [5, 12, 19]) for (const z of [5.5, 14.5]) {
        const { tyre, rim } = wheel(x, z, 3.5, 0.6);
        bits.push(door(tyre), trim(rim));
      }
      add('', name, union(...bits), onBack);
      return true;
    }
    case 'pit-perch': {
      // A desk of screens under a roof, on a braced platform.
      const screens = [4.4, 8.3, 12.2];
      add('', name, union(main('red', F(0, rect(0, 27.4, W, H)), F(4, rect(2.4, 13.5, 17.6, 18)), F(1, rect(0, 25.4, W, 27.5))), trim(F(1.4, rect(1, 0, 2.6, 12), rect(W - 2.6, 0, W - 1, 12), rect(1, 13.4, 2.2, 25.5), rect(W - 2.2, 13.4, W - 1, 25.5)), F(3, bar([2.4, 1], [W - 2.4, 11.6], stout(1)), bar([W - 2.4, 1], [2.4, 11.6], stout(1))), F(0, rect(0, 11.8, W, 13.6)), F(3.4, rect(2.2, 17.6, W - 2.2, 18.6))), door(F(11, rect(2, 18, W - 2, 26)), F(6, ...screens.map((x) => rect(x, 19.4, x + 3.4, 22.6))), F(-0.2, ...evenly(5, 2, W - 2).map((x) => rect(x - 0.8, 12.2, x + 0.8, 13.2)))), trim(F(5.8, ...screens.map((x) => rect(x + 0.4, 19.8, x + 3, 22.2))), F(7, ...screens.map((x) => rect(x + 1.3, 18.4, x + 2.1, 19.5))))), onBack);
      return true;
    }

    // ----- Scrutineering -----
    case 'width-arch': {
      // The gauge: a scale along the beam, gussets, the two feelers it is read by.
      const ticks = evenly(21, 6, W - 6).map((x, k) => rect(x - 0.3, H - (k % 5 ? 2.4 : 3.2), x + 0.3, H - 0.8));
      add('', name, union(main('yellow', F(1, rect(0, 1, 3.6, H), rect(W - 3.6, 1, W, H), rect(0, H - 4, W, H), [[3.5, H - 8], [7.6, H - 3.9], [3.5, H - 3.9]], [[W - 3.5, H - 8], [W - 3.5, H - 3.9], [W - 7.6, H - 3.9]])), door(F(0.5, ...ticks), F(0, rect(-0.3, 0, 5, 1.4), rect(W - 5, 0, W + 0.3, 1.4))), trim(F(0.4, rect(3.4, 5, 5.4, 6.4), rect(W - 5.4, 5, W - 3.4, 6.4)), F(0.6, ...[8, 14, 20].flatMap((z) => [circle(1.8, z, 0.7, 12), circle(W - 1.8, z, 0.7, 12)])))), onBack);
      return true;
    }
    case 'height-sled':
      add('', name, union(main('yellow', F(0.6, [[0, 0.4], [W, 0.4], [W - 2.4, 2.8], [2.4, 2.8]])), door(F(0, rect(0.6, 0, W - 0.6, 0.8)), F(0.2, ...evenly(9, 5, W - 5).map((x, k) => rect(x - 0.25, 1.2, x + 0.25, k % 4 ? 1.9 : 2.4)))), trim(F(1.4, rect(5, 2.7, W - 5, H)), F(0.2, circle(3.2, 1.7, 0.6, 12), circle(W - 3.2, 1.7, 0.6, 12)))), onBack);
      return true;
    case 'pyrometer':
      // Its case: a dial, the probe in clips, corners and a handle.
      add('', name, union(main('yellow', minus(F(0.8, soft(0, 0, W, 6.2, 0.5)), cut(1.2, rect(0, 4.2, W, 4.6)))), door(F(0.4, circle(2.9, 2.2, 1.5, 28)), F(2, rect(2.6, 6.1, 3.4, 7.4), rect(6.6, 6.1, 7.4, 7.4), rect(2.6, 7.1, 7.4, H)), F(0.3, rect(5.4, 0.8, 6.1, 2), rect(8.2, 0.8, 8.9, 2))), trim(F(0.2, circle(2.9, 2.2, 0.9, 24)), F(0.5, rect(5, 1.1, 9.4, 1.7)), F(0.3, rect(1.6, 3.8, 2.8, 5), rect(7.2, 3.8, 8.4, 5)))), onBack);
      return true;
    case 'sample-bench': {
      // Three jars of fuel with caps and labels, a drip tray, a braced bench.
      const xs = [5, 12, 19];
      add('', name, union(main('lab', F(1, rect(0.6, 0, 2, 13), rect(W - 2, 0, W - 0.6, 13)), F(4, rect(1.6, 3.6, W - 1.6, 4.8), bar([2, 4], [W - 2, 12.6], 0.9)), F(0, rect(0, 12.4, W, 14.2)), F(6.4, rect(0.6, 9, W - 0.6, 12.5))), trim(...xs.map((x) => upright(x, 4.6, [[1.9, 14.1], [1.9, 17.4]]))), door(...xs.map((x) => upright(x, 4.6, [[1.5, 17.3], [1.5, H]])), F(-0.3, rect(3, 12.9, 8, 13.7))), main('lab', F(2.4, ...xs.map((x) => rect(x - 0.9, 15, x + 0.9, 16.6))))), onBack);
      return true;
    }
    case 'alignment':
      // A stand with its camera head, a target plate, a levelling foot.
      add('', name, union(main('blue', F(0, soft(0, 0, W, 1.4, 0.4)), F(3, rect(3.1, 1.3, 4.9, 14)), F(2.4, [[2, 1.3], [6, 1.3], [4.9, 3.4], [3.1, 3.4]])), trim(F(1, soft(0.4, 12.6, 7.6, 19, 0.6)), F(2.4, rect(2.6, 8, 5.4, 9.2)), F(-0.3, circle(1.4, 0.7, 0.5, 6), circle(W - 1.4, 0.7, 0.5, 6))), door(F(0.5, circle(2.6, 15.8, 1.3, 24), rect(4.6, 13.6, 6.8, 18)), F(3, rect(3.2, 18.9, 4.8, H))), main('blue', F(0.2, circle(2.6, 15.8, 0.6, 16)))), onBack);
      return true;

    // ----- Slot cars -----
    case 'controllers': {
      // Two hand controllers on their stand: finned heat sinks, triggers, cables.
      const one = (x: number) => [main('red', F(0.8, soft(x, 1.2, x + 3, 7.6, 0.7))), door(F(1.2, [[x + 2.9, 4], [x + 4.3, 4.4], [x + 4.3, 5.2], [x + 2.9, 6.6]]), F(0.4, ...[2.2, 3.4, 4.6].map((z) => rect(x + 0.6, z, x + 2.4, z + 0.5))), F(1.8, rect(x + 1, 0.8, x + 2, 1.6))), trim(minus(F(0.6, rect(x + 0.2, 7.5, x + 3.4, H)), cut(1.2, ...[8.1, 9].map((z) => rect(x, z, x + 4, z + 0.45)))))];
      add('', name, union(...one(0.8), ...one(6.8), door(F(0, soft(0, 0, W, 1.3, 0.4)))), onBack);
      return true;
    }
    case 'power-supply': {
      // Two meters, two knobs, the terminals, vents: from its front, on its back to print.
      const dial = (x: number) => [trim(F(0.5, circle(x, 5.4, 1.9, 32))), door(F(0.2, bar([x, 4.6], [x + 0.8, 6.4], 0.5)))];
      add('', name, union(main('blue', minus(F(0.9, soft(0, 0.6, W, H, 0.7)), slab(-1, D + 1, ...evenly(3, 1.4, 6.4).map((z) => rect(-1, z + 0.4, 0.4, z + 1)), ...evenly(3, 1.4, 6.4).map((z) => rect(W - 0.4, z + 0.4, W + 1, z + 1))))), ...dial(2.9), ...dial(7.3), door(F(0, circle(11.4, 5.9, 1.2, 12), circle(11.4, 2.6, 0.7, 12)), F(1.6, rect(1, 0, 3, 0.7), rect(W - 3, 0, W - 1, 0.7))), trim(F(0.1, circle(2, 2, 0.6, 12), circle(4, 2, 0.6, 12), circle(6.4, 2, 0.6, 12), circle(8.4, 2, 0.6, 12)))), onBack);
      return true;
    }
    case 'tyre-truer': {
      // Motor with its fins, the sanding drum, a slot car's axle held against it.
      add('', name, union(main('blue', F(0, soft(0, 0, W, 1.8, 0.4)), minus(F(1.4, soft(0.6, 2.4, 5.4, 7, 0.8)), cut(1.9, ...[3.2, 4.2, 5.2, 6.2].map((z) => rect(0, z - 0.2, 4.4, z + 0.2)))), F(3, rect(1.4, 1.7, 4.6, 2.6))), trim(F(2.6, rect(5.3, 4.2, 6.6, 5.2)), F(1.8, rect(6.4, 2.6, 7.8, 6.8)), F(3, rect(9.6, 1.7, 11, H)), F(2, rect(9.2, 7.6, 11.4, 9))), door(F(0.8, circle(9.6, 4.8, 1.9, 28)), F(-0.2, circle(1.8, 0.9, 0.5, 12)))), onBack);
      return true;
    }
    case 'setup-board': {
      // Glass plate with a grid, the blocks a car stands on, a gauge along its edge.
      const lines = [...evenly(9, 2.4, W - 2.4).map((x) => box(x - 0.2, 1.4, 1.7, x + 0.2, D - 1.4, 3)), ...evenly(5, 2.4, D - 2.4).map((y) => box(1.4, y - 0.2, 1.7, W - 1.4, y + 0.2, 3))];
      const pads = [[5, 2.8], [5, 9], [17, 2.8], [17, 9]].map(([x, y]) => block(x, y, 1.6, x + 3, y + 2.2, H, 0.3));
      add('', name, union(main('aluminium', minus(block(0, 0, 0, W, D, 2, 0.4), ...lines)), trim(...pads), door(box(8.6, 6, 1.6, 16.4, 8, 2.6))));
      return true;
    }
    case 'pinion-puller':
      // Knurled body, a hexagon foot, the screw and its knob.
      add('', name, union(main('gold', minus(turned([[0, 1.4], [2.2, 1.4], [2.2, 3.4], [1.2, 4.4], [0, 4.4]]), ...flutes(12, 1.95, 0.4, 1.9, 2.4))), trim(cyl(W / 2, D / 2, 0, 1.41, 3, 3, 6), cyl(W / 2, D / 2, 4.39, 6, 0.9)), door(minus(turned([[0, 5.6], [0.9, 5.6], [2, 6.7], [2, H], [0, H]]), ...flutes(10, 1.75, 0.4, 6.9, 9)))));
      return true;
    case 'pit-case': {
      // Ribbed box, a lid with latches, steel corners, a folding handle on top.
      const ribs = [...evenly(5, 3.4, W - 3.4).flatMap((x) => [box(x - 0.3, -1, -1, x + 0.3, 0.75, 20), box(x - 0.3, D - 0.75, -1, x + 0.3, D + 1, 20)])];
      const body = box(0.4, 0.4, 0, W - 0.4, D - 0.4, 5.6), lid = block(0.4, 0.4, 5.59, W - 0.4, D - 0.4, 8, 0.7);
      // A handle with a pointed opening under it: nothing to bridge.
      const handle = minus(box(5, 4.2, 7.9, 11, 5.8, H), slab(-1, D + 1, [[6.6, 7.8], [9.4, 7.8], [8, 9.3]]));
      add('', name, union(main('red', minus(union(body, lid), ...ribs)), trim(...[0, W - 1.6].flatMap((x) => [0, D - 1.6].map((y) => box(x, y, 0, x + 1.6, y + 1.6, 5)))), door(handle), trim(...[4, 10.6].map((x) => own(Manifold.hull([[0.5, 3.6], [0, 4.1], [0, 6.6], [0.5, 7]].flatMap(([y, z]): Vec3[] => [[x, y, z], [x + 1.4, y, z]])))))));
      return true;
    }

    // ----- Machinery -----
    case 'tunnel-fan': {
      // Nine twisted blades round a spinner, in a bolted ring on a braced stand.
      const c: Vec2 = [12, 18], p = (r: number, a: number): Vec2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
      const step = (2 * Math.PI) / 9, blades = Array.from({ length: 9 }, (_, k) => k * step);
      const ring = minus(F(1, circle(...c, 11.6, 72)), cut(6.4, circle(...c, 10.2, 72)));
      add('', name, union(main('blue', ring, F(0, rect(2, 0, 22, 1.6)), F(3, bar([4, 1], [6, 10], 1.6), bar([20, 1], [18, 10], 1.6))), trim(F(4.6, ...blades.map((a) => [p(2, a), p(10.3, a), p(10.3, a + 0.24), p(2, a + 0.6)])), F(3.6, ...blades.map((a) => [p(2, a + 0.2), p(10.3, a + 0.1), p(10.3, a + 0.24), p(2, a + 0.6)])), F(0.6, ...Array.from({ length: 12 }, (_, k) => circle(...p(10.9, (k * Math.PI) / 6), 0.45, 8)))), door(F(2.4, circle(...c, 3, 36)), F(1.4, circle(...c, 2, 28)), F(0.6, circle(...c, 1, 20)), F(-0.3, circle(3.4, 0.8, 0.5, 6), circle(20.6, 0.8, 0.5, 6)))), onBack);
      return true;
    }
    case 'gantry-crane': {
      // A frames on castors, an I beam, the trolley and its chain hoist with a hook.
      const leg = (s: number) => (v: Vec2[]): Vec2[] => v.map(([x, z]) => [s > 0 ? x : W - x, z]);
      const bits: Manifold[] = [];
      for (const s of [1, -1]) {
        const m = leg(s);
        bits.push(main('yellow', F(1.4, m(bar([1.6, 2.6], [6, 34.6], 1.8)), m(bar([12, 2.6], [7.4, 34.6], 1.8))), F(2, m(rect(3, 11, 11, 12.4))), F(0.8, m(rect(0.6, 2.4, 13, 4)))));
        bits.push(door(F(0.6, circle(s > 0 ? 2 : W - 2, 1.4, 1.4, 24), circle(s > 0 ? 11.6 : W - 11.6, 1.4, 1.4, 24))));
      }
      bits.push(main('yellow', F(0, rect(0, 38.6, W, H), rect(0, 34, W, 35.4)), F(1.6, rect(0, 35.2, W, 38.8))));
      bits.push(trim(F(0.6, soft(24, 29.4, 32, 34.2, 0.6)), F(2, rect(28 - stout(1) / 2, 21.4, 28 + stout(1) / 2, 29.6)), minus(F(1.4, circle(28, 19.8, 1.2 + stout(1), 28)), slab(-1, D + 1, circle(28, 19.8, 1.2, 24), rect(25, 19.8, 27.2, 21)))), door(F(0.2, rect(25.4, 30.6, 28, 33)), F(0.1, circle(30.2, 31.8, 1, 16))));
      add('', name, union(...bits), onBack);
      return true;
    }
    case 'turntable': {
      // A chequered deck, a bright ring let into it, a dark edge with lamps.
      const R = W / 2;
      const deck = minus(turned([[0, 0], [23, 0], [23, 2.6], [0, 2.6]]), ...evenly(9, -20, 20).flatMap((v) => [box(R - 30, R + v - 0.25, 2.3, R + 30, R + v + 0.25, 4), box(R + v - 0.25, R - 30, 2.3, R + v + 0.25, R + 30, 4)]));
      const lamps = Array.from({ length: 16 }, (_, k) => cyl(R + 26 * Math.cos((k * Math.PI) / 8), R + 26 * Math.sin((k * Math.PI) / 8), 2.4, H, 0.8, 0.6, 12));
      add('', name, union(main('aluminium', deck), door(turned([[22.9, 0], [24.4, 0], [24.4, 2.9], [22.9, 2.9]])), trim(turned([[24.3, 0], [R - 0.8, 0], [R, 0.8], [R, 1.9], [R - 0.7, 2.6], [24.3, 2.6]])), ...lamps.map((l) => accent('gold', l))));
      return true;
    }
    case 'wash-gantry': {
      // A portal with nozzles and a striped beam, two brushes of tufts in bands.
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 6, ...o);
      add('portal', 'portal', union(main('blue', lift(2, rect(0, 0, 3, H), rect(W - 3, 0, W, H), rect(0, 26, W, H))), trim(lift(1.5, rect(0.8, 27, W - 0.8, 29)), lift(1.4, ...[4, 9, 14, 19].flatMap((z) => [circle(1.5, z, 0.7, 16), circle(W - 1.5, z, 0.7, 16)])), lift(1, rect(-0.3, 0, 3.6, 1.4), rect(W - 3.6, 0, W + 0.3, 1.4))), door(lift(1.1, ...evenly(5, 6, W - 6).map((x) => circle(x, 28, 0.7, 16))))), onBack);
      // One band of tufts and one turned by half a tuft, then as many as it takes.
      const bands = [0, 0.5].map((off) => minus(turned([[0, 0], [3.3, 0], [4, 0.7], [4, 2.5], [3.3, 3.2], [0, 3.2]], 0, 4), ...flutes(16, 3.4, 0.5, 0.7, 2.4, 0, 4, off)));
      for (const [k, x] of [[1, 12], [2, 28]]) {
        const rows = Array.from({ length: 8 }, (_, i) => own(bands[i % 2].translate([x, 0, i * 3.2])));
        add('brush-' + k, 'brush ' + k, union(main('red', ...rows.filter((_, i) => i % 2 === 0)), trim(...rows.filter((_, i) => i % 2)), door(cyl(x, 4, 0, 25.9, 1.4))));
      }
      return true;
    }
    case 'monorail': {
      // Two braced portals, the rail an I beam with a carrier hanging in each bay.
      const bits: Manifold[] = [];
      for (const s of [1, -1]) {
        const x = (v: number) => (s > 0 ? v : W - v), r = (a: number, z0: number, b: number, z1: number) => rect(Math.min(x(a), x(b)), z0, Math.max(x(a), x(b)), z1);
        bits.push(main('yellow', F(1.6, r(0.6, 0, 2.6, 33), r(17.4, 0, 19.4, 33)), F(2.4, r(0.6, 26.6, 19.4, 28), bar([x(2.4), 20], [x(9), 27], 1.1), bar([x(17.6), 20], [x(11), 27], 1.1))));
        bits.push(door(F(0.6, r(0, 0, 3.4, 1.4), r(16.8, 0, 20, 1.4))), trim(F(1, r(8.6, 29, 11.4, 33)), F(2.4, r(9.4, 21, 10.6, 29.4)), F(1.4, r(6, 19.6, 14, 21), r(6, 19.6, 7, 23), r(13, 19.6, 14, 23))));
      }
      bits.push(main('yellow', F(0, rect(0, 35, W, H), rect(0, 32, W, 33.2)), F(1.6, rect(0, 33, W, 35.2))), door(F(1.2, ...evenly(7, 4, W - 4).map((x) => rect(x - 0.4, 33.1, x + 0.4, 35.1)))));
      add('', name, union(...bits), onBack);
      return true;
    }
    case 'impact-block':
      // Concrete in a steel frame, a striped face to hit, bolted at its corners.
      add('', name, union(main('concrete', F(1.4, rect(0, 0, W, H))), accent('yellow', F(0.9, rect(2, 4, W - 2, H - 2))), door(hazard(2.6, 4.6, W - 2.6, H - 2.6, 0.5, 1.4, 4.4)), trim(F(0.5, ...frame(0, 0, W, H, 1.6)), F(0, ...[[0.8, 0.8], [W - 0.8, 0.8], [0.8, H - 0.8], [W - 0.8, H - 0.8], [W / 2, 0.8], [W / 2, H - 0.8]].map(([x, z]) => circle(x, z, 0.6, 6))), F(0.7, rect(1.5, 1.6, W - 1.5, 3)))), onBack);
      return true;
    case 'spray-arch':
      // White light boxes in a frame, their tubes showing, filters over them.
      add('', name, union(main('galvanised', F(1, rect(0, 0, 4, H), rect(W - 4, 0, W, H), rect(0, H - 4.4, W, H)), F(2.4, [[3.9, H - 8], [7.6, H - 4.3], [3.9, H - 4.3]], [[W - 3.9, H - 8], [W - 3.9, H - 4.3], [W - 7.6, H - 4.3]])), trim(F(0.4, soft(0.9, 4, 3.1, 24, 0.4), soft(W - 3.1, 4, W - 0.9, 24, 0.4), soft(6, H - 3.4, 19, H - 1, 0.4), soft(21, H - 3.4, W - 6, H - 1, 0.4))), door(F(0, rect(-0.3, 0, 5, 1.4), rect(W - 5, 0, W + 0.3, 1.4)), F(0.2, ...[9, 14, 19].flatMap((z) => [rect(0.7, z - 0.3, 3.3, z + 0.3), rect(W - 3.3, z - 0.3, W - 0.7, z + 0.3)])))), onBack);
      return true;
    case 'speaker-post': {
      // Two speakers hung on their hooks, louvred, a little lamp on the post.
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 5, ...o);
      const one = (x: number) => [trim(minus(lift(1.8, soft(x, 6.6, x + 3.8, 11.8, 0.6)), cut(2.3, ...[7.6, 8.6, 9.6].map((z) => rect(x + 0.6, z, x + 3.2, z + 0.5))))), door(lift(1.5, circle(x + 1.9, 10.9, 0.45, 12)))];
      add('post', 'post', union(main('red', lift(3, rect(5, 1, 7, 14.6)), lift(2.6, rect(1, 11.7, 11, 12.9)), lift(2.4, circle(6, 14.6, 1.4, 24))), ...one(0.4), ...one(7.8)), onBack);
      add('foot', 'foot', foot('concrete', 8, 8, 3, 2, 2, 6, 4));
      return true;
    }
    case 'wheel-stop': {
      // A sloped kerb in yellow and black, bolted down.
      const n = 9, side: Vec2[] = [[0, 0], [D, 0], [D, 1], [D - 1.4, H], [1.4, H], [0, 1]];
      const bands = Array.from({ length: n }, (_, k) => across((k * W) / n, ((k + 1) * W) / n, side));
      add('', name, union(main('yellow', ...bands.filter((_, k) => k % 2 === 0)), trim(...bands.filter((_, k) => k % 2)), door(...[6, W - 6].map((x) => cyl(x, D / 2, H - 0.3, H + 0.4, 0.8, 0.8, 6)))));
      return true;
    }
    case 'roller-bed': {
      // Two knurled rollers in a striped steel bed, their motor box at one end.
      const roll = (y: number) => {
        const half = own(axle(y, 3.6, [[0, 3], [2.4, 3], [2.4, W - 6], [0, W - 6]]).intersect(box(0, 0, 3, W, D, H + 1)));
        return minus(half, ...evenly(9, 4, W - 7).map((x) => box(x - 0.25, y - 3, 5.5, x + 0.25, y + 3, H + 1)));
      };
      const bed = block(0, 0, 0, W, D, 4.2, 0.4);
      const slant = (x: number, y: number) => own(Manifold.hull(([[x, y], [x + 1, y], [x + 2, y + 1.6], [x + 1, y + 1.6]] as Vec2[]).flatMap(([a, b]): Vec3[] => [[a, b, 3.6], [a, b, 4.5]])));
      const edge = (y: number) => union(...Array.from({ length: 12 }, (_, k) => slant(k * 2, y)));
      const stripes = [0, D - 1.6].map((y) => own(edge(y).intersect(box(0.6, 0.6, 3, W - 0.6, D - 0.6, 5))));
      add('', name, union(main('yellow', bed), trim(...stripes), door(roll(4.8), roll(D - 4.8)), trim(block(W - 5.4, 2.6, 4, W - 0.8, D - 2.6, H, 0.5))));
      return true;
    }
  }
  return false;
}
