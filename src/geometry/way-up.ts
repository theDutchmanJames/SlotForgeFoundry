// More ways up the outside of a building than a leaning ladder and a flight
// along the wall: a ladder with a safety cage, a steep ship's ladder with
// handrails, a zigzag stair with a landing half way, and a spiral stair. Each
// is made against a wall along y = 0: x along the wall as you look at it, the
// building behind it (y > 0), z up from the table; building.ts turns it round
// to its own wall. Everything prints without supports: the caged ladder on its
// back, its cage rising from it; the ship's ladder on the back of its treads,
// its handrails flat beside it; the spiral standing, its treads on 45° brackets.

import { barRing } from './lattice.ts';
import { kitShapes } from './kit-shapes.ts';
import type { RailingStyle } from './railing-panel.ts';
import { SWITCHBACK_LIMITS, buildSwitchback, switchbackFootprint, switchbackLayout } from './switchback.ts';
import { detailScale, thicknessTable } from './thickness.ts';
import type { Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

export const WAY_KINDS = Object.freeze([
  ['caged', 'A ladder with a safety cage'],
  ['ship', 'A steep ship’s ladder'],
  ['zigzag', 'A zigzag stair'],
  ['spiral', 'A spiral stair'],
] as const);
export type WayKind = (typeof WAY_KINDS)[number][0];
export const isWay = (v: unknown): v is WayKind => WAY_KINDS.some(([id]) => id === v);

export const WAY = thicknessTable({
  // A caged ladder: wide, its rails and rungs, its cage's depth, hoops and how far apart, where the cage begins, how far it reaches above the top.
  caged: { width: 16, rail: 3, rung: 2.4, pitch: 9, deep: 3, out: 13, bend: 5, hoop: 1.6, gap: 14, from: 24, above: 14 },
  // A ship's ladder: wide between its handrails, its slope, how deep its treads and how thick, their rise, its sides, the handrails' height.
  ship: { width: 18, angle: 62, deep: 6, tread: 1.8, rise: 7, side: 1.6, rail: 2, hand: 15, bar: 2 },
  zigzag: { width: 20, rail: 15 },
  // A spiral: its radius, its pole, a step at most so high and turning so far, the outer string, the handrail above the steps.
  spiral: { radius: 16, pole: 3.2, rise: 7, turnAngle: 25, string: 1.6, rail: 15, lip: 1.4 },
}, {}, {}, ['caged', 'ship', 'zigzag']);
// The angle a step turns is not a length: scaled by hand.
const spiralOf = () => {
  const k = detailScale(),
    { turnAngle, ...S } = WAY.spiral;
  return { turn: turnAngle, radius: S.radius * k, pole: Math.max(2, S.pole * k), rise: S.rise * k, string: Math.max(1.2, S.string * k), rail: S.rail * k, lip: Math.max(1, S.lip * k) };
};
/** The longest or highest a way up may be, to print in one piece. */
const LONGEST = 190;

const zig = (rise: number, style: RailingStyle) => ({ height: rise, width: WAY.zigzag.width, railHeight: WAY.zigzag.rail, railingStyle: style });

/** How much of the wall a way up takes, from where it is set (`from`, `to`), how far out it stands, and the part of it (`top`) that must meet the wall. */
export function wayExtent(kind: WayKind, rise: number): { from: number; to: number; deep: number; top: Vec2 } {
  if (kind === 'caged') {
    const h = WAY.caged.width / 2;
    return { from: -h, to: h, deep: WAY.caged.out, top: [-h, h] };
  }
  if (kind === 'ship') {
    const Q = WAY.ship,
      h = Q.width / 2 + Q.rail,
      a = (Q.angle * Math.PI) / 180;
    // Out to its foot, and to its handrail's lower end.
    return { from: -h, to: h, deep: rise / Math.tan(a) + Q.deep / Math.sin(a), top: [-h, h] };
  }
  if (kind === 'zigzag') {
    const [x0, , x1, y1] = switchbackFootprint(zig(rise, 'bars') as Parameters<typeof switchbackFootprint>[0]);
    return { from: 0, to: x1 - x0, deep: y1, top: [0, WAY.zigzag.width] };
  }
  const R = spiralOf().radius;
  return { from: -R, to: R, deep: 2 * R, top: [-0.84 * R, 0.84 * R] };
}

/** Checks that a way up this high can be made. */
export function checkWay(kind: WayKind, rise: number) {
  const over = kind === 'caged' ? WAY.caged.above : kind === 'spiral' ? spiralOf().rail : 0;
  const most = kind === 'zigzag' ? SWITCHBACK_LIMITS.height[1] : kind === 'ship' ? LONGEST * Math.sin((WAY.ship.angle * Math.PI) / 180) - 8 : LONGEST - over;
  if (rise > most) throw Error('That is ' + Math.ceil(rise) + ' mm up: ' + { caged: 'a caged ladder', ship: 'a ship’s ladder', zigzag: 'a zigzag stair', spiral: 'a spiral stair' }[kind] + ' goes at most ' + Math.floor(most) + ' mm.');
}

/** The parts of a way up, without geometry. */
export function wayParts(kind: WayKind, rise: number): { id: string; name: string; role: string }[] {
  if (kind === 'caged') return [{ id: 'access', name: 'Caged ladder', role: 'frame' }];
  if (kind === 'spiral') return [{ id: 'access', name: 'Spiral stair', role: 'frame' }];
  if (kind === 'ship') return [{ id: 'access', name: 'Ship’s ladder', role: 'frame' }, { id: 'access-rail-left', name: 'Ship’s ladder, left handrail', role: 'frame' }, { id: 'access-rail-right', name: 'Ship’s ladder, right handrail', role: 'frame' }];
  return switchbackLayout(zig(rise, 'bars')).parts.map((p) => ({ id: 'access-' + p.id, name: 'Zigzag stair: ' + p.name.toLowerCase(), role: 'frame' }));
}

/** A piece of a way up, made: `up`, the direction that faces up on the plate, or `stand` as it is, or `flip`, upside down. */
export interface WayPiece {
  id: string;
  name: string;
  role: string;
  solid: Manifold;
  up?: Vec3;
  stand?: boolean;
  flip?: boolean;
  apart: Vec3;
}

/** A way up `rise` high, `at` along the wall, `off` clear of it. */
export function buildWay(wasm: Wasm, own: Own, kind: WayKind, { rise, at, off, railingStyle }: { rise: number; at: number; off: number; railingStyle: RailingStyle }): WayPiece[] {
  const { Manifold } = wasm;
  const { box, poly, sweep } = kitShapes(wasm, own);
  const names = wayParts(kind, rise);
  const X: Vec3 = [1, 0, 0],
    Y: Vec3 = [0, 1, 0],
    Z: Vec3 = [0, 0, 1];
  if (kind === 'caged') {
    const Q = WAY.caged,
      w = Q.width,
      x0 = at - w / 2,
      top = rise + Q.above;
    const bits = [box(x0, -off - Q.deep, 0, x0 + Q.rail, -off, top), box(x0 + w - Q.rail, -off - Q.deep, 0, x0 + w, -off, top)];
    for (let z = Q.pitch; z <= rise + 0.01; z += Q.pitch) bits.push(box(x0 + Q.rail - 0.01, -off - Q.deep, z - Q.rung / 2, x0 + w - Q.rail + 0.01, -off, z + Q.rung / 2));
    // The cage: hoops with their corners cut at 45°, and bars down them at the corners and the middle.
    const from = Math.min(Q.from, rise * 0.4),
      n = Math.max(1, Math.round((top - Q.hoop - from) / Q.gap));
    const hoop = (inset: number): Ring => {
      const l = x0 + inset,
        r = x0 + w - inset,
        d = -off - Q.out + inset,
        b = Q.bend - inset * 0.4,
        y = -off - Q.deep + 0.5;
      return [[l, inset ? -off : y], [l, d + b], [l + b, d], [r - b, d], [r, d + b], [r, inset ? -off : y]];
    };
    const ring = own(poly(hoop(0)).subtract(poly(hoop(Q.hoop))));
    for (let k = 0; k <= n; k++) {
      const z = from + ((top - Q.hoop - from) * k) / n;
      bits.push(own(own(ring.extrude(Q.hoop)).translate([0, 0, z])));
    }
    const near = (x: number, y: number, r: number) => poly([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]);
    const yd = -off - Q.out,
      bars = own(ring.intersect(own(wasm.CrossSection.union([near(x0, yd + Q.bend + 0.6, 1.3), near(x0 + w, yd + Q.bend + 0.6, 1.3), near(at, yd, 1.3)]))));
    bits.push(own(own(bars.extrude(top - from)).translate([0, 0, from])));
    return [{ ...names[0], solid: own(Manifold.union(bits)), up: [0, -1, 0], apart: [0, -20, 0] }];
  }
  if (kind === 'ship') {
    const Q = WAY.ship,
      a = (Q.angle * Math.PI) / 180,
      tan = Math.tan(a),
      d = Q.deep / Math.sin(a);
    // The underside of the treads, and their front edge, at a height.
    const under = (z: number) => -off - (rise - z) / tan,
      front = (z: number) => under(z) - d;
    const slope: Ring = [[under(0), 0], [under(rise), rise], [front(rise), rise], [front(0), 0]];
    const h = Q.width / 2;
    const bits = [sweep(slope, Y, Z, [0, 0, 0], X, at - h, at - h + Q.side), sweep(slope, Y, Z, [0, 0, 0], X, at + h - Q.side, at + h)];
    const n = Math.max(2, Math.ceil(rise / Q.rise - 1e-6));
    for (let k = 1; k <= n; k++) {
      const z = (k * rise) / n;
      bits.push(sweep([[under(z), z], [front(z), z], [front(z - Q.tread), z - Q.tread], [under(z - Q.tread), z - Q.tread]], Y, Z, [0, 0, 0], X, at - h + Q.side - 0.01, at + h - Q.side + 0.01));
    }
    // A handrail: the ladder's side, three posts on it and a rail along their tops.
    const mid = (z: number): Vec2 => [front(z) + d / 2, z];
    const zs = [0.1, 0.52, 0.94].map((t) => t * rise);
    const rail = [poly(slope), ...zs.map((z) => poly(barRing([mid(z)[0], z], [mid(z)[0], z + Q.hand], Q.bar)))];
    const [l, , u] = zs.map((z): Vec2 => [mid(z)[0], z + Q.hand]);
    const over = Q.bar / 2;
    rail.push(poly(barRing([l[0] - over / tan, l[1] - over], [u[0] + over / tan, u[1] + over], Q.bar)));
    rail.push(poly(barRing([l[0], l[1] - Q.hand * 0.45], [u[0], u[1] - Q.hand * 0.45], Q.bar * 0.7)));
    const side = own(wasm.CrossSection.union(rail));
    return [
      { ...names[0], solid: own(Manifold.union(bits)), up: [0, -Math.sin(a), Math.cos(a)], apart: [0, -20, 0] },
      { ...names[1], solid: sweep(side, Y, Z, [0, 0, 0], X, at - h - Q.rail, at - h), up: [-1, 0, 0], apart: [-10, -20, 0] },
      { ...names[2], solid: sweep(side, Y, Z, [0, 0, 0], X, at + h, at + h + Q.rail), up: [1, 0, 0], apart: [10, -20, 0] },
    ];
  }
  if (kind === 'zigzag') {
    const s = zig(rise, railingStyle);
    const [x0, , , y1] = switchbackFootprint(s as Parameters<typeof switchbackFootprint>[0]);
    return buildSwitchback(wasm, s).map((p, i) => ({ ...names[i], solid: own(own(p.solid).translate([at - x0, -off - y1, 0])), ...(p.flip ? { flip: true } : { up: p.outward }), apart: [p.apart[0], p.apart[1] - 20, p.apart[2]] }));
  }
  // The spiral: round a pole, each step a wedge on a 45° bracket, a string along their ends, a handrail on balusters.
  const { radius: R, pole, rise: most, turn, string: st, rail: hand, lip } = spiralOf();
  const n = Math.max(2, Math.ceil(rise / most - 1e-6)),
    r = rise / n;
  const cy = -off - R;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const wedge = (a0: number, a1: number, reach: number): Ring => [[0, 0], ...Array.from({ length: 9 }, (_, i): Vec2 => [reach * Math.cos(rad(a0 + ((a1 - a0) * i) / 8)), reach * Math.sin(rad(a0 + ((a1 - a0) * i) / 8))])];
  // Its top at z = 0: a lip, and a cone under it.
  const bracket = (reach: number) => own(Manifold.union([own(own(Manifold.cylinder(lip, reach, reach, 72)).translate([0, 0, -lip])), own(own(Manifold.cylinder(reach, 0.01, reach, 72)).translate([0, 0, -lip - reach + 0.01]))]));
  const step = bracket(R);
  const LAND = 50, // the landing begins here, and ends as far past the way to the wall
    start = LAND - n * turn;
  const bits = [own(Manifold.cylinder(rise + hand, pole, pole, 32)), own(Manifold.cylinder(2, R, R, 72))];
  const cut = (solid: Manifold, ring: Ring, z: number) => own(own(solid.translate([0, 0, z])).intersect(own(poly(ring).extrude(rise + 1))));
  for (let k = 1; k < n; k++) bits.push(cut(step, wedge(start + k * turn, start + (k + 1) * turn + 1, R * 1.2), k * r));
  const reach = R / Math.sin(rad(LAND));
  bits.push(own(cut(bracket(reach + 0.5), wedge(LAND, 180 - LAND, reach * 1.2), rise).trimByPlane([0, -1, 0], -R)));
  // A band winding up with the steps: at each angle its top on the line of their front edges, `high` over it.
  const band = (thick: number, high: number, k0: number) => {
    const wide = ((thick / r) * turn),
      a0 = start + k0 * turn,
      N = 6;
    const arc = (q: number, a: number): Vec2 => [q * Math.cos(rad(a)), q * Math.sin(rad(a))];
    const shape: Ring = [...Array.from({ length: N + 1 }, (_, i) => arc(R, a0 + (wide * i) / N)), ...Array.from({ length: N + 1 }, (_, i) => arc(R - st, a0 + (wide * (N - i)) / N))];
    const up = (n - k0) * r;
    return own(own(poly(shape).extrude(up, Math.max(2, Math.round((n - k0) * 4)), (n - k0) * turn)).translate([0, 0, k0 * r + high]));
  };
  const outside = own(Manifold.union([band(r + lip, 0, 1), band(Math.max(2, 0.4 * r), hand - Math.max(2, 0.4 * r), 1)]));
  bits.push(own(outside.intersect(box(-R, -R, 0, R, R, rise + hand))));
  for (let k = 1; k <= n; k++) {
    const a = start + (k + (k === n ? 0.08 : 0.5)) * turn;
    const z1 = Math.min(rise + hand, (k + 0.5) * r + hand - 0.5);
    bits.push(own(box(R - st, -st / 2, k * r - 0.5, R - 0.05, st / 2, z1).rotate([0, 0, a])));
  }
  // The landing's open side: a post at its edge and two rails to the pole.
  const fence = own(Manifold.union([box(R - st, 0, rise - 0.5, R - 0.05, st, rise + hand), box(pole - 1, 0, rise + hand - 2, R - 0.1, st, rise + hand), box(pole - 1, 0, rise + hand * 0.45, R - 0.1, st, rise + hand * 0.45 + 1.6)]));
  bits.push(own(own(fence.translate([0, -st, 0])).rotate([0, 0, 180 - LAND])));
  return [{ ...names[0], solid: own(own(Manifold.union(bits)).translate([at, cy, 0])), stand: true, apart: [0, -20, 0] }];
}
