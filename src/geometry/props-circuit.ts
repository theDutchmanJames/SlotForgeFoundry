// The props of the circuit, drawn in detail at 1:32: the paddock's, the
// signs, the grid's, the marshals' and what stands along the track. How they
// are drawn: props-tools.ts.

import { LETTERING, fitHeight, textWidth } from './lettering.ts';
import { bar, circle, evenly, frame, propTools, rect, soft, stout } from './props-tools.ts';
import type { PropContext } from './props-more.ts';
import type { Manifold, Vec2, Vec3 } from '../types.ts';

/** Builds a prop of the circuit; false when it is not one of them. */
export function buildCircuitProp(type: string, ctx: PropContext): boolean {
  const { W, D, H, box, turned, minus, union, add, own, wasm, onBack, name } = ctx;
  const { Manifold } = wasm;
  const { main, trim, door, accent, slab, F, cut, S, across, axle, text, inlay, block, cyl, foot } = propTools(ctx);
  const onSide = [-90, -90];

  // A sign on two posts, its legend raised, standing in a foot.
  if (/^(brake|chevron|pit-(in|out))/.test(type)) {
    const post = 2,
      bh = type.startsWith('brake') ? 26 : 12,
      py = (D - post) / 2,
      mid = H - bh / 2,
      posts = [3, W - 3 - post],
      kind = type.startsWith('brake') ? 'signboard' : type.startsWith('chevron') ? 'chevrons' : 'pitsign';
    const lift = (y0: number, ...o: Vec2[][]) => slab(y0, py + post, ...o);
    const bits = [main(kind, lift(py, soft(0, H - bh, W, H, 1.2))), door(lift(py - 0.4, ...frame(0.6, H - bh + 0.6, W - 0.6, H - 0.6, 0.8)))];
    bits.push(trim(lift(py, ...posts.map((x) => rect(x, 0, x + post, H - bh + 0.01)))));
    if (type.startsWith('chevron')) {
      const s = type.endsWith('left') ? -1 : 1,
        q = 3.6;
      for (const k of [-1, 0, 1]) {
        const c = W / 2 + k * 7.6 + s * 1.2;
        bits.push(trim(lift(py - 0.6, [[c + s * q / 2, mid], [c - s * q / 2, mid + q], [c - s * (q / 2 + 2.6), mid + q], [c - s * (q / 2 - 1), mid], [c - s * (q / 2 + 2.6), mid - q], [c - s * q / 2, mid - q]])));
      }
    } else {
      const s = ({ 'brake-150': '150', 'brake-100': '100', 'brake-50': '50', 'pit-in': 'PIT IN', 'pit-out': 'PIT OUT' } as Record<string, string>)[type];
      const letters = text(s, W / 2, mid, fitHeight(s, W - 5, bh - 5), py);
      bits.push(type.startsWith('brake') ? trim(letters) : door(letters));
    }
    add('board', 'board', union(...bits), onBack);
    const holes = posts.map((x) => box(x - 0.2, py - 0.2, -1, x + post + 0.2, py + post + 0.2, 3));
    add('foot', 'foot', union(main('concrete', minus(block(0, 0, 0, W, D, 1.5, 0.5), ...holes)), trim(...[2, W - 2, W / 2].flatMap((x) => [2, D - 2].map((y) => cyl(x, y, 1.4, 1.9, 0.6, 0.6, 6))))));
    return true;
  }

  switch (type) {
    case 'cone': {
      // Rubber foot, two white bands standing a hair proud.
      const r = (z: number) => 4.5 - ((z - 1.2) * 3.3) / (H - 1.2);
      const band = (a: number, b: number) => turned([[0, a], [r(a), a], [r(a + 0.3) + 0.25, a + 0.3], [r(b) + 0.25, b], [0, b]]);
      const body = turned([[0, 1.19], [r(1.2) + 0.5, 1.19], [r(1.7), 1.7], [r(H), H], [0.6, H], [0.6, H - 1], [0, H - 1]]);
      add('', name, union(main('orange', body), trim(band(4.4, 7.4), band(9.6, 11.8)), door(minus(block(0, 0, 0, W, D, 1.2, 0.3), ...[0, 90].map((a) => own(own(box(-1, -W, -1, 1, W, 0.01).rotate([0, 0, a])).translate([W / 2, D / 2, 0])))))));
      return true;
    }
    case 'extinguisher': {
      const head = turned([[0, 12.6], [1.1, 12.6], [1.1, 13.1], [1.7, 13.7], [1.7, 14.4], [0, 14.4]]);
      const body = turned([[0, 0], [2.2, 0], [2.4, 0.3], [2.4, 4], [2.4, 11.2], [1.1, 12.5], [1.1, 12.7], [0, 12.7]]);
      const label = turned([[0, 4.6], [2.4, 4.6], [2.4, 8.6], [0, 8.6]]);
      add('', name, union(inlay(main('red', body), trim(label)), door(head, box(1.9, 1, 14.39, 3.1, 4, H - 0.3), box(1.9, 1, 14.39, 3.1, 1.9, H), box(2, 0, 0, 3, 0.6, 11.1))));
      return true;
    }
    case 'barrier': {
      // Tube frame, thin bars, a plate in the middle, a coupling at each end, feet that taper away behind it.
      const t = 1.4,
        lie = (y1: number, ...o: Vec2[][]) => slab(0, y1, ...o);
      const ring = minus(lie(t, soft(0, 1.6, W, H, 2.6)), slab(-1, t + 1, soft(t, 1.6 + t, W - t, H - t, 1.4)));
      const bars = evenly(13, 3.6, W - 3.6).map((x) => rect(x - stout(0.9) / 2, 2, x + stout(0.9) / 2, H - 1));
      const legs = [4, W - 5.4].map((x) => own(Manifold.hull([[0, 0], [D, 0], [D, 1], [1.4, 3], [0, 3]].flatMap(([y, z]): Vec3[] => [[x, y, z], [x + t, y, z]]))));
      const hooks = [rect(0, 6, 0.9, 8), rect(W - 0.9, 13, W, 15)];
      add('', name, union(main('galvanised', ring, lie(1, ...bars), ...legs), trim(lie(1.9, ...hooks)), door(lie(1.5, soft(12, 9.5, 28, 15.5, 0.8)))), [0, 90]);
      return true;
    }
    case 'podium': {
      // Ribbed sides, a carpet on each step with its number on it.
      const w = W / 3;
      const steps: [number, number, string][] = [[0, 8, '2'], [w, H - 0.6, '1'], [2 * w, 5, '3']];
      const ribs = [...evenly(20, 1.05, W - 1.05).map((x) => box(x - 0.3, -1, -1, x + 0.3, 0.4, H + 1)), ...evenly(5, 2, D - 2).flatMap((y) => [box(-1, y - 0.3, -1, 0.4, y + 0.3, H + 1), box(W - 0.4, y - 0.3, -1, W + 1, y + 0.3, H + 1)])];
      const bits = [main('podium', minus(union(...steps.map(([x, h]) => box(x, 0, 0, x + w + (x + w < W ? 0.01 : 0), D, h - 0.4))), ...ribs))];
      for (const [x, h, n] of steps) bits.push(door(box(x + 0.9, 0.9, h - 0.8, x + w - 0.9, D - 0.9, h)), trim(own(text(n, 0, 0, 6, 0).transform([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, x + w / 2, D / 2, h, 1]))));
      add('', name, union(...bits));
      return true;
    }
    case 'parasol': {
      // Eight panels in two colours, a rib along each seam, a rim hanging round it.
      const pole = 1.6,
        high = 4,
        cx = W / 2,
        R = W / 2;
      const hole = (z0: number, z1: number) => box(cx - pole / 2 - 0.2, cx - pole / 2 - 0.2, z0, cx + pole / 2 + 0.2, cx + pole / 2 + 0.2, z1);
      const at = (r: number, k: number, z: number): Vec3 => [cx + r * Math.cos((k * Math.PI) / 4), cx + r * Math.sin((k * Math.PI) / 4), z];
      const z0 = H - high;
      const panel = (k: number) => own(Manifold.hull([at(0, k, z0), at(R, k, z0), at(R, k + 1, z0), at(R, k, z0 + 0.7), at(R, k + 1, z0 + 0.7), at(1.6, k, H - 0.4), at(1.6, k + 1, H - 0.4), at(0, k, H - 0.4)]));
      const rib = (k: number) => {
        const s = 0.35, [dx, dy] = [-Math.sin((k * Math.PI) / 4) * s, Math.cos((k * Math.PI) / 4) * s];
        return own(Manifold.hull([at(1, k, z0 + 1), at(R - 0.4, k, z0), at(R - 0.4, k, z0 + 1.15), at(1.2, k, H)].flatMap(([x, y, z]): Vec3[] => [[x + dx, y + dy, z], [x - dx, y - dy, z]])));
      };
      const eight = [0, 1, 2, 3, 4, 5, 6, 7];
      const knob = cyl(cx, cx, H - 1, H, 1.9, 1.7, 24);
      const top = union(main('parasol', ...eight.filter((k) => k % 2).map(panel)), trim(...eight.filter((k) => k % 2 === 0).map(panel)), door(...eight.map(rib), knob));
      add('canopy', 'canopy', minus(top, hole(z0 - 1, H + 1)));
      add('pole', 'pole', main('galvanised', box(cx - pole / 2, cx - pole / 2, 0, cx + pole / 2, cx + pole / 2, H - 1.5)), [0, 90]);
      add('foot', 'foot', main('concrete', minus(turned([[0, 0], [6, 0], [6, 0.8], [5.6, 1.2], [3.4, 1.2], [2.6, 2], [0, 2]]), hole(-1, 3))));
      return true;
    }
    case 'table': {
      // A top of planks; folding legs, crossed.
      const t = 1.5,
        leg = 1.4,
        inset = 3;
      add('top', 'top', main('wood', minus(box(0, 0, H - t, W, D, H), ...[1, 2, 3, 4].map((k) => box(-1, (k * D) / 5 - 0.25, H - 0.5, W + 1, (k * D) / 5 + 0.25, H + 1)))));
      for (const side of [0, 1]) {
        const x0 = side ? W - inset - t : inset,
          zt = H - t;
        const sides = [rect(0, zt - 2, D, zt), rect(0, 0, 4, 1), rect(D - 4, 0, D, 1), bar([1.4, 0.7], [D - 1.6, zt - 1], leg), bar([D - 1.4, 0.7], [1.6, zt - 1], leg), rect(D / 2 - 3.5, 5.4, D / 2 + 3.5, 6.6)];
        const legs = own(union(...sides.map((o) => across(x0, x0 + t, o))).intersect(box(x0, 0, 0, x0 + t, D, zt)));
        const pin = own(own(Manifold.cylinder(t, 0.9, 0.9, 20).rotate([0, 90, 0])).translate([x0, D / 2, zt / 2 + 0.2]));
        add('end-' + (side + 1), 'end ' + (side + 1), union(main('bench', legs), trim(pin)), side ? [-90, 90] : [90, 90]);
      }
      return true;
    }
    case 'counter': {
      // Framed panels, a kick board set back, a wooden top with a lip.
      const top = H - 1.6;
      const xs = evenly(5, 1.5, W - 1.5);
      const panels = xs.slice(1).flatMap((x, k) => [rect(xs[k] + 1, 3, x - 1, top - 1.6)]);
      const fields = xs.slice(1).map((x, k) => rect(xs[k] + 2.1, 4.1, x - 2.1, top - 2.7));
      const body = minus(F(1.4, rect(1.2, 1.8, W - 1.2, top + 0.1)), cut(2.1, ...panels));
      add('', name, union(main('green', body, F(1.6, ...fields)), door(F(2.4, rect(1.8, 0, W - 1.8, 2))), trim(F(0, rect(0, top, W, H)), F(0.7, rect(0.6, top - 0.6, W - 0.6, top + 0.1)))), onBack);
      return true;
    }
    case 'rubble': {
      // Broken blocks and bricks, heaped: each reaches down to the ground, wider at its foot.
      let seed = 7;
      const next = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      const lump = (x: number, y: number, r: number, h: number) => {
        const a = next() * Math.PI, n = 5 + Math.floor(next() * 2), lean = (next() - 0.5) * 0.7;
        return own(Manifold.hull(Array.from({ length: n }, (_, k): Vec3[] => {
          const b = a + ((k + next() * 0.5) * 2 * Math.PI) / n, c = Math.cos(b) * r, s = Math.sin(b) * r;
          return [[x + c, y + s, 0], [x + c * 0.92, y + s * 0.92, h * 0.6], [x + c * 0.72, y + s * 0.72, Math.max(0.8, h + c * lean)]];
        }).flat()));
      };
      const grey: Manifold[] = [], red: Manifold[] = [];
      for (let ring = 0; ring < 4; ring++) {
        const n = [1, 6, 11, 15][ring], f = [0, 0.36, 0.62, 0.82][ring];
        for (let k = 0; k < n; k++) {
          const b = ((k + next() * 0.4) * 2 * Math.PI) / n;
          (k % 3 === 1 ? red : grey).push(lump(W / 2 + Math.cos(b) * f * (W / 2), D / 2 + Math.sin(b) * f * (D / 2), [5, 3.8, 3, 1.9][ring], [10.4, 7.6, 4.8, 2.2][ring] * (0.8 + next() * 0.3)));
        }
      }
      const clip = box(0, 0, 0, W, D, H);
      add('', name, union(main('concrete', own(union(...grey).intersect(clip))), door(own(union(...red).intersect(clip)))));
      return true;
    }
    case 'fuel-pump': {
      // An old pump: a dial, a window for the litres, its hose looped on the front.
      const body = minus(F(2, soft(1, 1.4, W - 1, 21, 1)), cut(2.5, soft(2, 8.6, W - 2, 10.8, 0.4)));
      const face = F(1.4, circle(W / 2, 16, 3.3));
      const dial = [F(1, bar([W / 2, 16], [W / 2 + 1.4, 17.8], 0.6)), F(1, circle(W / 2, 16, 0.7, 16)), F(2.2, rect(2.6, 9.1, W - 2.6, 10.3))];
      const hose = [bar([1.6, 12.4], [1.6, 5], 0.9), bar([1.6, 5], [3, 3.4], 0.9), bar([3, 3.4], [5.4, 3.4], 0.9), bar([5.4, 3.4], [7.6, 6.4], 0.9), circle(1.6, 5, 0.45, 12), circle(3, 3.4, 0.45, 12), circle(5.4, 3.4, 0.45, 12)];
      add('', name, union(main('red', body, F(0, rect(0, 0, W, 1.5)), F(2.4, rect(2.6, 20.9, W - 2.6, 21.8))), trim(face, F(1.6, circle(W / 2, 22, 2)), F(1.2, rect(6.8, 5.6, 8.4, 8.2))), door(...dial, F(1.3, ...hose))), onBack);
      return true;
    }
    case 'pit-board': {
      // A black board in a frame, its panels ruled off, a grip on the pole.
      const px = (W - 2) / 2,
        py = (D - 2) / 2,
        lift = (y0: number, ...o: Vec2[][]) => slab(y0, py + 2, ...o);
      const h = Math.max(LETTERING.height[0], Math.min(7, (W - 4) / (textWidth('P1', 1) || 1)));
      add('board', 'board', union(main('pitboard', lift(py, soft(0, H - 14, W, H, 0.8))), trim(lift(py - 0.4, ...frame(0, H - 14, W, H, 0.8), rect(1, H - 11.8, W - 1, H - 11.2)), lift(py, rect(px, 0, px + 2, H - 13.9))), door(text('P1', W / 2, H - 6, h, py), lift(py - 0.4, ...[3, 7, 11].map((x) => rect(x - 1, H - 13.2, x + 1, H - 12.4))))), onBack);
      add('foot', 'foot', foot('concrete', 12, 10, 1.5, 2, 2));
      return true;
    }

    // ----- The grid -----
    case 'lollipop': {
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 5, ...o);
      add('board', 'board', union(main('red', lift(3, circle(6, 34, 5.4, 48))), trim(minus(lift(2.5, circle(6, 34, 6, 48)), cut(3.01, circle(6, 34, 5.1, 48))), lift(2.5, soft(2.4, 32.8, 9.6, 35.2, 0.4)), lift(3, rect(5, 1, 7, 28.2))), door(lift(2.6, soft(4.6, 12, 7.4, 18, 0.6), rect(4.7, 26, 7.3, 27.4)))), onBack);
      add('foot', 'foot', foot('concrete', 10, 8, 3, 2, 2, 6, 4));
      return true;
    }
    case 'starter-stand': {
      // A rostrum with ribbed sides and grooved treads; a chequered flag standing in it.
      const socket = box(W - 4.2, D / 2 - 1.2, 10, W - 1.8, D / 2 + 1.2, 15);
      const ribs = [...evenly(6, 1.4, W - 1.4).map((x) => box(x - 0.3, -1, -1, x + 0.3, 0.4, 20)), ...evenly(5, 1.4, D - 1.4).map((y) => box(W - 0.4, y - 0.3, -1, W + 1, y + 0.3, 20))];
      const steps = minus(union(box(0, 0, 0, W, D, 7), box(4, 3, 6.99, W, D, 13)), ...ribs);
      // The ribs run up through the treads: nothing juts over them.
      const treads = [minus(box(0, 0, 6.99, W, D, 8), ...[0.8, 1.7].map((y) => box(-1, y - 0.2, 7.6, W + 1, y + 0.2, 9))), minus(box(4, 3, 12.99, W, D, 14), ...evenly(7, 4.2, D - 1.2).map((y) => box(3, y - 0.2, 13.6, W + 1, y + 0.2, 15)))];
      add('rostrum', 'rostrum', minus(union(main('red', steps), trim(...treads.map((t) => minus(t, ...ribs)))), socket));
      const [y0, y1] = [D / 2 - 1, D / 2 + 1], x0 = W - 13, z0 = H - 7.2;
      const squares: Vec2[][] = [];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) squares.push(rect(x0 + i * 1.8, z0 + j * 1.8, x0 + (i + 1) * 1.8, z0 + (j + 1) * 1.8));
      add('flag', 'flag', union(main('signboard', slab(y0 + 0.6, y1, rect(x0, z0, W - 3.9, H))), trim(slab(y0 + 0.2, y1, ...squares)), door(slab(y0, y1, rect(W - 4, 10, W - 2, H)))), onBack);
      return true;
    }
    case 'wing-stand': {
      // Two spare wings on a rack, each with its flap and end plates.
      const bits = [main('bench', F(2.6, rect(0, 0, 1.6, H), rect(W - 1.6, 0, W, H)), F(0, rect(0, 0, 3.4, 1.3), rect(W - 3.4, 0, W, 1.3)), F(4, rect(1.5, 2.4, W - 1.5, 3.4)))];
      for (const z of [6, 13.6]) {
        const wing: Vec2[] = [[2.2, z + 1.2], [8, z], [W - 8, z], [W - 2.2, z + 1.2], [W - 2.2, z + 2.6], [W - 8, z + 1.8], [8, z + 1.8], [2.2, z + 2.6]];
        // What holds them, behind.
        bits.push(main('bench', F(3.4, wing, rect(2.8, z + 3.1, W - 2.8, z + 4.4))), trim(slab(1.4, 4, wing)), door(F(0.7, rect(1.4, z - 0.6, 2.9, z + 5), rect(W - 2.9, z - 0.6, W - 1.4, z + 5)), slab(2.2, 4, rect(2.8, z + 3.1, W - 2.8, z + 4.4)), F(1, rect(W / 2 - 2.4, z - 0.4, W / 2 - 1.6, z + 2.2), rect(W / 2 + 1.6, z - 0.4, W / 2 + 2.4, z + 2.2))));
      }
      add('', name, union(...bits), onBack);
      return true;
    }
    case 'helmet': {
      // On its stand: a dark visor, a stripe over the crown.
      const shell = turned([[0, 7.99], [1.6, 7.99], [3.7, 10.1], [4, 11], [4, 12.6], [3.7, 13.8], [3, 14.9], [1.9, 15.7], [0.8, H], [0, H]]);
      const visor = own(shell.intersect(box(0, -1, 10.6, W, 2.5, 13.2)));
      const stripe = own(shell.intersect(box(3.2, 2.5, 8, 4.8, D + 1, H + 1)));
      add('', name, union(inlay(main('red', shell), door(visor), trim(stripe)), door(turned([[0, 0], [3, 0], [3, 0.8], [2.6, 1.2], [1.2, 1.2], [1.2, 6.9], [1.9, 8], [1.9, 8.4], [0, 8.4]]))));
      return true;
    }

    // ----- The marshals -----
    case 'light-panel': {
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 5, ...o), xs = [3.3, 8, 12.7];
      const holes = xs.map((x) => slab(-1, 6, circle(x, 23, 1.6, 20)));
      const panel = union(main('pitboard', lift(3, soft(0, 16, W, H, 1), rect(7, 1, 9, 16.1))), trim(lift(2.4, ...xs.map((x) => circle(x, 23, 2.3, 28))), lift(2.6, ...frame(0.5, 16.5, W - 0.5, H - 0.5, 0.7))), door(lift(2.5, rect(2, 18, W - 2, 19), rect(2, 27, W - 2, 28))));
      add('panel', 'panel', minus(panel, ...holes), onBack);
      add('foot', 'foot', foot('concrete', 10, 8, 3, 2, 2, 8, 4));
      return true;
    }
    case 'tv-camera': {
      // Tripod, fluid head, the camera with its lens hood, viewfinder and handle.
      const legs = [bar([6.6, 14], [1.2, 0.4], 1.1), bar([6.8, 14], [12.8, 0.4], 1.1), bar([3.2, 5.4], [10.6, 5.4], 0.7), rect(0, 0, 2.4, 0.8), rect(11.6, 0, D, 0.8)];
      add('', name, union(main('pitboard', S(2, ...legs), S(3.4, rect(5, 13.4, 8.6, 15.6)), S(5, soft(4, 15.5, 12.4, 20, 0.6)), S(3, [[1, 16.8], [4.1, 16.8], [4.1, 19], [1, 19]])), trim(S(4, [[0, 16.2], [1.2, 16.8], [1.2, 19], [0, 19.6]]), S(3, rect(5.4, 21, 11, 21.8), rect(5.6, 19.9, 6.4, 21.2), rect(10, 19.9, 10.8, 21.2)), S(5.5, circle(9.8, 17.8, 1.2, 20))), door(S(W, rect(5, 16.6, 7.6, 17.4)), S(4, bar([8, 14.6], [13.6, 12.6], 0.9)))), onSide);
      return true;
    }
    case 'tow-dolly': {
      // A ramped bed between two rollers of wheels, a winch post, hazard ends.
      const wheels = [3, D - 3].map((y) => axle(y, 3, [[0, 0], [3, 0], [3, 3.4], [1.9, 4.5], [1.9, W - 5.4], [3, W - 4.3], [3, W - 0.4], [0, W - 0.4]]));
      const hubs = [3, D - 3].map((y) => S(W, circle(y, 3, 1.4, 20)));
      const bed = S(W - 2, [[0.4, 3.4], [D - 0.4, 3.4], [D - 0.4, 4.9], [0.4, 4.9]]);
      add('', name, union(main('yellow', bed, S(W - 5, rect(5.2, 2.2, 6.8, 6))), trim(...wheels), door(...hubs, S(W - 1.4, rect(0.4, 3.8, 1.2, 4.5), rect(D - 1.2, 3.8, D - 0.4, 4.5)))), onSide);
      return true;
    }
    case 'spill-bin': {
      const drop: Vec2[] = [[6, 8.4], [5, 6.4], ...Array.from({ length: 9 }, (_, k): Vec2 => [6 + 1.15 * Math.cos(Math.PI + (Math.PI * k) / 8), 5.9 + 1.15 * Math.sin(Math.PI + (Math.PI * k) / 8)]), [7, 6.4]];
      const tub = F(1, [[1.4, 1], [W - 1.4, 1], [W - 0.7, 10.4], [0.7, 10.4]]);
      add('', name, union(main('yellow', tub, F(0.6, rect(0.4, 9.4, W - 0.4, 10.5)), F(0.4, [[0, 10.4], [W, 10.4], [W, 11.6], [W - 2, H], [2, H], [0, 11.6]])), trim(F(0.5, soft(3.4, 3.4, 8.6, 9, 0.5)), F(2, circle(2, 1.4, 1.4, 20), circle(W - 2, 1.4, 1.4, 20)), F(0, rect(5, 10.8, 7, 12))), door(F(0.1, drop))), onBack);
      return true;
    }

    // ----- Along the track -----
    case 'flag-rack': {
      // Flags on their sticks, hanging in folds from the rail.
      const bits = [main('galvanised', F(1.6, rect(0, 0, 1.4, H), rect(W - 1.4, 0, W, H)), F(0.8, rect(0, H - 1.6, W, H)), F(3, rect(0, 4, W, 5.2)), F(0, rect(0, 0, W, 1.2)))];
      for (const [k, x] of evenly(3, 3.8, W - 3.8).entries()) {
        const paint = [trim, door, (...s: Manifold[]) => accent('blue', ...s)][k];
        bits.push(main('galvanised', F(3, rect(x - 2.1, 1, x - 1.2, H - 1))), paint(F(2.6, [[x - 1.3, H - 1.5], [x + 1.9, H - 1.5], [x + 1.6, H - 12.6], [x - 0.8, H - 14]]), F(1.8, [[x - 0.6, H - 1.5], [x + 0.1, H - 1.5], [x + 0.2, H - 13], [x - 0.4, H - 13.6]], [[x + 0.9, H - 1.5], [x + 1.5, H - 1.5], [x + 1.3, H - 12.6], [x + 0.9, H - 12.7]])));
      }
      add('', name, union(...bits), onBack);
      return true;
    }
    case 'pa-speaker': {
      // A horn, its mouth stepping in to the driver, on a clamped pole.
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 5, ...o);
      let horn = lift(1.4, soft(0, 25.4, W, H, 1));
      horn = minus(horn, cut(2, soft(0.8, 26.2, W - 0.8, H - 0.8, 0.8)), cut(2.8, soft(1.9, 27.2, W - 1.9, H - 1.8, 0.6)), cut(3.8, soft(3, 28.2, W - 3, H - 2.8, 0.4)));
      add('speaker', 'speaker', union(main('galvanised', lift(3, rect(4, 1, 6, 26)), horn), trim(lift(2.6, circle(5, 29.7, 0.9, 20))), door(lift(2.6, rect(3.5, 22.6, 6.5, 24.4), rect(3.5, 13, 6.5, 14.2)))), onBack);
      add('foot', 'foot', foot('concrete', 8, 8, 3, 2, 2, 5, 4));
      return true;
    }
    case 'trophy': {
      // A gold cup with two handles on a dark plinth, a plate on it.
      const cup = turned([[0, 2.2], [2.2, 2.2], [2.2, 2.6], [0.9, 3.9], [0.9, 4.7], [1.3, 5.1], [0.9, 5.5], [3.1, 7.7], [3.3, 9], [3.1, 10.6], [3.5, 11], [3.5, H], [2.5, H], [2.5, 9.4], [1.8, 8.7], [0, 8.7]]);
      const ears = slab(3.4, 4.6, ...[-1, 1].map((s) => [[1, 5.8], [4, 8.8], [4, 10.4], [2, 10.4]].map(([r, z]): Vec2 => [4 + s * r, z])));
      add('', name, union(main('gold', cup, ears), trim(block(0.7, 0.7, 0, W - 0.7, D - 0.7, 2.21, 0.3)), main('gold', box(2.4, 0.4, 0, 5.6, 0.8, 1.5))));
      return true;
    }
    case 'jerry-can': {
      // Pressed ribs, three handles, a cap with its clip.
      const body = minus(F(0.6, soft(0, 0, W, 10.4, 1)), cut(1, bar([2, 2], [W - 2, 8.6], 1), bar([W - 2, 2], [2, 8.6], 1)));
      add('', name, union(main('army', body, F(1, [[0.4, 9], [W - 0.4, 9], [W - 0.4, 10.6], [W - 1.6, 11], [0.4, 11]]), F(1.2, rect(1, 10.9, 1.8, 11.8), rect(5.4, 10.9, 6.2, 11.8), rect(1, 11.4, 6.2, H))), trim(F(0.8, soft(7, 10.4, 9.4, H, 0.4))), door(F(0.4, rect(7.4, 9.4, 9, 10.2)))), onBack);
      return true;
    }
    case 'trestle': {
      // Splayed legs with a brace, a beam with bolted ends.
      const legs = [bar([1.4, 0], [6, 17], 2), bar([W - 1.4, 0], [W - 6, 17], 2)];
      add('', name, union(main('wood', own(F(2.4, ...legs).intersect(box(0, 0, 0, W, D, 18))), F(4, bar([4, 6.4], [W - 4, 6.4], 1.6)), F(0, rect(1, 16.4, W - 1, H))), door(F(0, rect(1, 17, 3, 19.4), rect(W - 3, 17, W - 1, 19.4))), trim(F(1.8, ...[[3.2, 6.4], [W - 3.2, 6.4]].map(([x, z]) => circle(x, z, 0.8, 6))), F(0.4, rect(0.6, 17.6, 1.2, 18.8), rect(W - 1.2, 17.6, W - 0.6, 18.8)))), onBack);
      return true;
    }
    case 'ladder': {
      // Rails, round rungs, rubber feet.
      const rungs = evenly(9, 4, H - 3.6);
      add('', name, union(main('galvanised', F(0, rect(0, 1.6, 1.5, H), rect(W - 1.5, 1.6, W, H)), F(0.7, ...rungs.map((z) => rect(1.4, z - 0.55, W - 1.4, z + 0.55)))), door(F(0, rect(-0.3, 0, 1.8, 1.8), rect(W - 1.8, 0, W + 0.3, 1.8))), trim(F(0, rect(0, H - 1, 1.5, H), rect(W - 1.5, H - 1, W, H)))), onBack);
      return true;
    }
    case 'steps': {
      // Open steel stringer, a tread standing out at each step.
      const n = 5,
        t = D / n,
        r = H / n;
      const outline: Vec2[] = [[0, 0]];
      for (let k = 1; k <= n; k++) outline.push([(k - 1) * t, k * r - 0.6], [k * t, k * r - 0.6]);
      outline.push([D, H - 5.4], [6, 0]);
      const treads = Array.from({ length: n }, (_, k) => rect(k * t - (k ? 0.5 : 0), (k + 1) * r - 0.9, (k + 1) * t, (k + 1) * r));
      add('', name, union(main('bench', S(W - 1, outline)), door(S(W, ...treads)), trim(S(W, ...Array.from({ length: n - 1 }, (_, k) => circle((k + 0.7) * t + 1.5, (k + 0.5) * r, 0.5, 12))))), onSide);
      return true;
    }
    case 'circuit-clock': {
      // White face, a mark at each hour, black hands, a rim standing round it.
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 6, ...o), cz = 34, cx = 7;
      const at = (r: number, h: number): Vec2 => [cx + r * Math.sin((h * Math.PI) / 6), cz + r * Math.cos((h * Math.PI) / 6)];
      const rim = minus(lift(1.6, circle(cx, cz, 6, 56)), cut(6.01, circle(cx, cz, 5.2, 56)));
      const marks = Array.from({ length: 12 }, (_, h) => bar(at(3.9, h), at(4.7, h), h % 3 ? 0.4 : 0.8));
      add('clock', 'clock', union(main('signboard', lift(2.6, circle(cx, cz, 5.3, 56))), trim(rim, lift(2.2, ...marks, bar(at(-0.8, 10), at(2.6, 10), 0.9), bar(at(-0.8, 2), at(3.8, 2), 0.7)), lift(2, rect(6, 1, 8, 28.4)), lift(1.6, rect(5.4, 26, 8.6, 27.4), rect(5.4, 6, 8.6, 7.2))), door(lift(1.9, circle(cx, cz, 0.7, 16)))), onBack);
      add('foot', 'foot', foot('concrete', 10, 8, 3, 2, 4, 7, 4));
      return true;
    }
    case 'sign-board': {
      // Boards in a frame on two braced posts.
      add('', name, union(main('green', minus(F(0.8, rect(0.6, 9, W - 0.6, H - 0.4)), cut(1.2, ...[12.5, 16].map((z) => rect(0, z - 0.2, W, z + 0.2))))), trim(F(0.3, ...frame(0, 8.6, W, H, 1))), door(F(1.2, rect(3.4, 0, 5.2, 8.7), rect(W - 5.2, 0, W - 3.4, 8.7), bar([5, 2], [9, 8.8], stout(0.9)), bar([W - 5, 2], [W - 9, 8.8], stout(0.9))), F(0, rect(2.2, 0, 6.4, 1.2), rect(W - 6.4, 0, W - 2.2, 1.2), rect(6, 0, W - 6, stout(0.8))))), onBack);
      return true;
    }
    case 'pit-wall': {
      // A concrete section with a painted foot, bolt pockets, joints; a fence of posts and mesh on top.
      const wall = own(Manifold.hull([[0, 0], [D, 0], [D, 12], [3, 12], [0, 4]].flatMap(([y, z]): Vec3[] => [[0, y, z], [W, y, z]])));
      const seams = [W / 3, (2 * W) / 3].map((x) => own(box(x - 0.25, -1, -1, x + 0.25, D - 1, 13).intersect(wall)));
      const proud = own(wall.translate([0, 0.5, 0]));
      const cutLines = seams.map((s) => own(s.subtract(proud)));
      const stripe = own(own(wall.subtract(proud)).intersect(union(...[0, 2, 4, 6].map((k) => box((k * W) / 7, -1, 0, ((k + 1) * W) / 7, D, 4)))));
      // Its holes stand on a corner: their half side, so that what is left between two corners prints.
      const r = Math.min(1.1, ((W - 5.8) / 9 - stout(0.6)) / 2 / Math.SQRT2);
      const fence = minus(box(0, D - 1.4 - stout(1), 11.99, W, D - 1.4, H), ...evenly(10, 2.9, W - 2.9).map((x) => own(own(box(-r, 0, -r, r, D + 1, r).rotate([0, 45, 0])).translate([x, 0, 15.4]))));
      add('', name, union(inlay(minus(main('concrete', wall), ...cutLines), door(minus(stripe, ...cutLines))), trim(fence, ...evenly(4, 0.8, W - 0.8).map((x) => box(x - 0.8, D - 3, 11.99, x + 0.8, D - 1, H)))));
      return true;
    }
    case 'crash-barrier': {
      // Two steel beams with a rounded wave, bolted to posts, on a kerb.
      const beam = (z: number) => own(Manifold.hull([[2, z - 1.75], [0.7, z - 0.4], [0.7, z + 0.4], [2, z + 1.75]].flatMap(([y, q]): Vec3[] => [[0, y, q], [W, y, q]])));
      const posts = [3, W / 2, W - 3];
      add('', name, union(main('galvanised', box(0, 1.6, 1.5, W, 2.6, H - 0.4), beam(4.2), beam(7.7)), trim(...posts.map((x) => box(x - 0.8, 2.5, 1.9, x + 0.8, D - 0.6, H))), door(block(0, 0, 0, W, D, 2, 0.4)), trim(...posts.flatMap((x) => [own(own(Manifold.hull([[0, 0.6], [0, -0.6], [-0.6, 0], [0.6, 0]].flatMap(([a, b]): Vec3[] => [[a, 1.3, b * 1.1], [a, 2, b * 1.1]]))).translate([x, 0, 5.95]))]))));
      return true;
    }
    case 'tyre-wall': {
      // Four stacks strapped together, a painted belt along the front.
      const r = 4.9, bits: Manifold[] = [];
      for (const [k, x] of [5, 15, 25, 35].entries()) {
        const pts: Vec2[] = [[0, 0]];
        for (let j = 0; j < 4; j++) pts.push([r - 0.7, j * 4.5], [r, j * 4.5 + 0.7], [r, j * 4.5 + 3.8], [r - 0.7, j * 4.5 + 4.5]);
        pts.push([2.4, H], [2.4, H - 1.4], [0, H - 1.4]);
        const one = minus(turned(pts, x, 5), ...[0, 1, 2, 3].flatMap((j) => Array.from({ length: 16 }, (_, i) => own(own(own(Manifold.hull([[r - 0.4, 1.3], [r - 0.4, 3.2], [r + 1, 4.6], [r + 1, -0.1]].flatMap(([a, z]): Vec3[] => [[a, -0.35, z], [a, 0.35, z]]))).rotate([0, 0, ((i + (j % 2) / 2) * 360) / 16])).translate([x, 5, j * 4.5])))));
        bits.push(k % 2 ? trim(one) : main('tyrewall', one));
      }
      const joins = [10, 20, 30].map((x) => box(x - 1.5, 3.6, 0, x + 1.5, 6.4, H - 0.6));
      add('', name, union(...bits, door(...joins)));
      return true;
    }
    case 'catch-fence': {
      // Posts, cables and a diamond mesh, a kerb along its foot.
      // Between two holes the mesh is (2.05 + 2.3 - 2 s) / √2 wide.
      const holes: Vec2[][] = [], s = Math.min(1.6, (4.35 - stout(0.8) * Math.SQRT2) / 2);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 14; j++) {
        const x = 3.6 + i * 4.1 + (j % 2 ? 2.05 : 0), z = 5.6 + j * 2.3;
        if (x + s < W - 1.6 && x - s > 1.6) holes.push([[x - s, z], [x, z - s], [x + s, z], [x, z + s]]);
      }
      add('', name, union(minus(main('galvanised', F(2.8, rect(0, 0, W, H))), slab(-1, D + 1, ...holes)), trim(F(1, rect(0, 0, 1.6, H), rect(W - 1.6, 0, W, H), rect(W / 2 - 0.7, 0, W / 2 + 0.7, H)), F(2, rect(0, H - 1.4, W, H), rect(0, 19.4, W, 20.4))), door(F(0, rect(0, 0, W, 3.2)))), onBack);
      return true;
    }
    case 'pylon': {
      // Six places, each a number on its panel, a lit cap over them.
      const lift = (y0: number, ...o: Vec2[][]) => slab(y0, 6, ...o), step = 6.6;
      const rows = Array.from({ length: 6 }, (_, k) => 5 + k * step);
      const bits = [main('pitboard', lift(2.6, rect(1, 1, W - 1, H))), trim(lift(2, rect(1, 3.4, 1.9, H), rect(W - 1.9, 3.4, W - 1, H)), ...rows.map((z, k) => text(String(6 - k), W / 2, z + 2.9, 5, 2.6))), door(lift(2, rect(1, H - 4.4, W - 1, H)), lift(2.2, ...rows.slice(1).map((z) => rect(1.8, z - 0.55, W - 1.8, z - 0.05))))];
      add('pylon', 'pylon', union(...bits), onBack);
      add('foot', 'foot', foot('concrete', W, 8, 3, W - 2, 4, W / 2, 4));
      return true;
    }
  }
  return false;
}
