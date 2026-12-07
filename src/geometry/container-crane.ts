// A ship-to-shore container crane that straddles the track: a portal of four
// legs on wheeled bogies, the road running between them under a portal beam;
// on top a boom of two girders reaching out over the water and back over the
// quay, a machinery house on its back end, a trolley with the driver's cab
// hanging under it, and an A-frame of two posts with stays to both ends.
// x across the track, from the landside legs (x = 0) to the water; y along
// the track; z up. Every part lies flat or stands on its own floor.

import { kitShapes } from './kit-shapes.ts';
import type { PlateSize } from './drive-through.ts';
import type { CrossSection, Deletable, Format, Manifold, Own, Vec2, Vec3, Wasm } from '../types.ts';
import { kindThickness, LEAST } from './thickness.ts';
import { limitsAt } from './model-scale.ts';
// Nothing of it has a thickness to set: it is made whole.
kindThickness('containercrane', {});

// The shape every building kind shares (the rally kinds, the billboard, the
// stage and the rest): checked, laid out, built, placed and written up.

/** A rectangle on the table: [x0, y0, x1, y1]. */
export type Rect = [number, number, number, number];

/** A part of a kit as the layout lists it. */
export interface KitPartInfo {
  id: string;
  name: string;
  role: string;
}
/**
 * A part of a kit, built: its solid, and how it goes on the plate (see
 * printPose in building.ts): `lie`, the turn [x, y, z] in degrees that lays
 * it there, then over if `flip`; or only `flip`, upside down; or else
 * `outward`, the normal of the face it lies on. And where it moves apart to
 * in the view.
 */
export interface KitPart extends KitPartInfo {
  solid: Manifold;
  lie?: Vec3;
  flip?: boolean;
  outward?: Vec3;
  apart: Vec3;
}
/** A kind's layout: the checked settings and the parts. */
export interface KitLayout<T> {
  building: T;
  parts: KitPartInfo[];
}
/** The size of each part as it lies on the plate, by id. */
export type PartSizes = Record<string, number[]>;

/** What a building kind offers: its settings checked, laid out, built, where it stands and the notes of its kit. */
export interface BuildingKind<T> {
  // any: a building's raw settings are saved project data, checked by validate()
  validate(input: any): T;
  // any: as validate()
  layout(input: any, plate?: PlateSize | null): KitLayout<T>;
  // any: as validate()
  build(wasm: Wasm, input: any, plate?: PlateSize | null): KitPart[];
  footprint(t: T): Rect;
  notes(name: string, t: T, parts: KitPartInfo[], sizes: PartSizes, fmt: Format): string;
}

/** A container crane's settings, checked. */
export interface ContainerCrane {
  kind: 'containercrane';
  span: number;
  clearance: number;
  height: number;
  gauge: number;
  outreach: number;
  backreach: number;
  apex: number;
}

export const CONTAINER_CRANE_DEFAULTS = Object.freeze({
  kind: 'containercrane',
  span: 170, // clear between the legs, across the track
  clearance: 90, // under the portal beam
  height: 150, // under the boom
  gauge: 100, // the legs apart along the track, outside to outside
  outreach: 150, // the boom past the waterside legs
  backreach: 70, // the boom behind the landside legs
  apex: 70, // the A-frame's posts above the boom
});
export const CONTAINER_CRANE_LIMITS = limitsAt({
  span: [LEAST, 190],
  clearance: [LEAST, 130],
  height: [LEAST, 190],
  gauge: [LEAST, 150],
  outreach: [LEAST, 200],
  backreach: [LEAST, 110],
  apex: [LEAST, 100],
});
export const CONTAINER_CRANE = Object.freeze({
  leg: 7, // square, and the girders as wide
  girder: 16, // the boom's depth, a truss
  chord: 3.5, // the truss's top and bottom
  web: 3, // its diagonals
  gusset: 14,
  ladder: [12, 2, 2.5, 6], // wide, stringers, thick, rungs apart
  spreader: [18, 6], // across, high
  rope: 2.4,
  beam: 8, // the portal beam's
  brace: 5, // the diagonals
  rail: 6, // the side frames' rails
  bogie: 12, // high; the legs stand 2 mm into it
  pocket: 2,
  play: 0.2,
  tongue: 8, // the boom's ends into the portal's girders
  stay: [4, 3], // wide, thick
  tie: 8, // the cross ties at the boom's ends
  house: 30, // the machinery house: high
  wall: 2,
  roof: 2,
  trolley: 26, // long
  cab: [20, 26, 22], // long, wide, high
});
const LABELS = {
  span: 'Width between the legs',
  clearance: 'Height under the portal beam',
  height: 'Height under the boom',
  gauge: 'Legs apart along the track',
  outreach: 'Boom over the water',
  backreach: 'Boom over the quay',
  apex: 'Height of the A-frame',
};

// any: saved project data, checked here
export function validateContainerCrane(input: any): ContainerCrane {
  const t = {
    ...CONTAINER_CRANE_DEFAULTS,
    ...(input && typeof input === 'object' ? input : {}),
  };
  for (const key of Object.keys(t)) if (!Object.hasOwn(CONTAINER_CRANE_DEFAULTS, key)) throw Error('The container crane has an unknown setting: ' + key + '.');
  for (const [key, [min, max]] of Object.entries(CONTAINER_CRANE_LIMITS)) if (!Number.isFinite(t[key]) || t[key] < min || t[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + ' mm.');
  // Room under the boom for the trolley, the cab and the spreader: 40 mm on a crane of the kit's size, in proportion on a smaller one.
  const room = Math.round(Math.min(40, t.height * 0.27) * 100) / 100;
  if (t.clearance > t.height - room) throw Error('The portal beam must be at least ' + room + ' mm under the boom: lower it to ' + Math.round((t.height - room) * 100) / 100 + ' mm, or raise the boom.');
  return t;
}

// Where things are, from the settings.
function measures(t: ContainerCrane) {
  const C = CONTAINER_CRANE;
  const W = 2 * C.leg + t.span; // the portal, outside to outside across the track
  const top = t.height + C.girder; // the boom's top
  const houseEnd = -17; // the machinery house's waterside wall
  const trolley = W + 4 + 0.25 * (t.outreach - 60);
  const cab = t.height - C.cab[2]; // the cab's floor
  const spreader = cab - 26; // the spreader's underside, but for its castings
  return {
    W,
    top,
    houseStart: -t.backreach + 3,
    houseEnd,
    trolley,
    cab,
    spreader,
    hook: trolley + C.trolley / 2,
  };
}

/** On the table: [x0, y0, x1, y1], from the back of the boom to its tip, the bogies past the legs. */
export const containerCraneFootprint = (t: ContainerCrane): Rect => {
  const { W } = measures(t);
  return [-t.backreach, -10, W + t.outreach, t.gauge + 10];
};

/**
 * Over the track, for the planner: it meets the table only at its bogies and
 * the ladder's foot; between the legs its underside is the portal beam's,
 * elsewhere the boom's; the cab and the spreader hang lower where they are.
 */
// any: saved project data, checked by validateContainerCrane()
export function containerCraneSpan(input: any) {
  const t = validateContainerCrane(input);
  const C = CONTAINER_CRANE,
    M = C.leg,
    G = t.gauge;
  const { W, cab, spreader, hook } = measures(t);
  const feet = [0, W - M].flatMap((x) => [0, G - M].map((y): Rect => (x ? [x, y - 10, x + M + 4, y + M + 10] : [x - 4, y - 10, x + M, y + M + 10])));
  feet.push([-C.ladder[2], M / 2 - C.ladder[0] / 2, 0, M / 2 + C.ladder[0] / 2]);
  const [cl, cw] = C.cab,
    sl = G - 2 * M - 4;
  return {
    feet,
    under: (x: number) => (x >= M && x <= W - M ? t.clearance : t.height),
    zones: [
      {
        rect: [hook - cl / 2, G / 2 - cw / 2, hook + cl / 2, G / 2 + cw / 2] as Rect,
        under: () => cab,
      },
      {
        rect: [hook - C.spreader[0] / 2, G / 2 - sl / 2, hook + C.spreader[0] / 2, G / 2 + sl / 2] as Rect,
        under: () => spreader - 3,
      },
    ],
  };
}

const PARTS: [string, string, string][] = [
  ['portal-front', 'Front portal', 'frame'],
  ['portal-back', 'Back portal', 'frame'],
  ['side-land', 'Landside braces', 'frame'],
  ['side-water', 'Waterside braces', 'frame'],
  ['bogie-1', 'Bogie, front landside', 'base'],
  ['bogie-2', 'Bogie, front waterside', 'base'],
  ['bogie-3', 'Bogie, back landside', 'base'],
  ['bogie-4', 'Bogie, back waterside', 'base'],
  ['boom-front', 'Boom over the water, front', 'frame'],
  ['boom-back', 'Boom over the water, back', 'frame'],
  ['tail-front', 'Boom over the quay, front', 'frame'],
  ['tail-back', 'Boom over the quay, back', 'frame'],
  ['tie-tip', 'Tie at the boom’s tip', 'frame'],
  ['tie-tail', 'Tie at the boom’s back', 'frame'],
  ['post-front', 'A-frame post, front', 'frame'],
  ['post-back', 'A-frame post, back', 'frame'],
  ['apex', 'A-frame head', 'frame'],
  ['forestay-front', 'Forestay, front', 'frame'],
  ['forestay-back', 'Forestay, back', 'frame'],
  ['backstay-front', 'Backstay, front', 'frame'],
  ['backstay-back', 'Backstay, back', 'frame'],
  ['house', 'Machinery house', 'wall'],
  ['house-roof', 'Machinery house roof', 'roof'],
  ['trolley', 'Trolley', 'frame'],
  ['cab', 'Driver’s cab', 'wall'],
  ['ladder', 'Ladder up the landside leg', 'frame'],
  ['spreader', 'Spreader', 'frame'],
  ['hoist', 'Hoist ropes and head block', 'frame'],
];

// any: saved project data, checked by validateContainerCrane()
export function containerCraneLayout(input: any): KitLayout<ContainerCrane> {
  const t = validateContainerCrane(input);
  return {
    building: t,
    parts: PARTS.map(([id, name, role]) => ({ id, name, role })),
  };
}

const deg = (r: number) => (r * 180) / Math.PI;

// any: saved project data, checked by validateContainerCrane()
export function buildContainerCrane(wasm: Wasm, input: any): KitPart[] {
  const t = validateContainerCrane(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const { box, poly, sweep } = kitShapes(wasm, own);
  const { Manifold, CrossSection } = wasm;
  const C = CONTAINER_CRANE;
  const M = C.leg,
    B = C.bogie,
    G = t.gauge,
    Hb = t.height,
    Cl = t.clearance,
    pl = C.play;
  const { W, top: Ht, houseStart, houseEnd, trolley: xt, cab: cz0, spreader: zs, hook: sx } = measures(t);
  const made = new Map<string, { solid: Manifold; lie: Vec3; apart: Vec3 }>();
  const part = (id: string, solid: Manifold, lie: Vec3, apart: Vec3) => made.set(id, { solid, lie, apart });
  // A bar between two points in a plane, as an outline.
  const bar = ([ax, ay]: Vec2, [bx, by]: Vec2, w: number) => {
    const l = Math.hypot(bx - ax, by - ay),
      n = [(-(by - ay) / l) * (w / 2), ((bx - ax) / l) * (w / 2)];
    return poly([
      [ax - n[0], ay - n[1]],
      [bx - n[0], by - n[1]],
      [bx + n[0], by + n[1]],
      [ax + n[0], ay + n[1]],
    ]);
  };
  const rect = (x0: number, z0: number, x1: number, z1: number) =>
    poly([
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ]);
  // An outline in the x-z plane, from y0 for `thick`.
  const xz = (cs: CrossSection, y0: number, thick: number) => sweep(cs, [1, 0, 0], [0, 0, 1], [0, y0, 0], [0, 1, 0], 0, thick);
  // An outline in the y-z plane, from x0 for `thick`.
  const yz = (cs: CrossSection, x0: number, thick: number) => sweep(cs, [0, 1, 0], [0, 0, 1], [x0, 0, 0], [1, 0, 0], 0, thick);
  const union = (list: CrossSection[]) => own(CrossSection.union(list));
  const flatXZ: Vec3 = [90, 0, 0],
    flatYZ: Vec3 = [0, -90, 0];
  // The girders are trusses: between a top and a bottom
  // chord, diagonals one way and the other, the triangles between open.
  const openings = (xa: number, xb: number) => {
    if (xb - xa < 10) return null;
    const z0 = Hb + C.chord,
      z1 = Ht - C.chord;
    const n = Math.max(1, Math.round((xb - xa) / (z1 - z0)));
    const p = (xb - xa) / n;
    const webs = [rect(xa - 1, z0 - 0.01, xa + C.web / 2, z1 + 0.01), rect(xb - C.web / 2, z0 - 0.01, xb + 1, z1 + 0.01)];
    for (let i = 0; i < n; i++) webs.push(i % 2 ? bar([xa + i * p, z1], [xa + (i + 1) * p, z0], C.web) : bar([xa + i * p, z0], [xa + (i + 1) * p, z1], C.web));
    return own(rect(xa, z0, xb, z1).subtract(union(webs)));
  };
  const open = (cs: CrossSection, xa: number, xb: number) => {
    const holes = openings(xa, xb);
    return holes ? own(cs.subtract(holes)) : cs;
  };
  try {
    // The portals, front and back: two legs from the bogies to the boom, the
    // boom's girder across them, the portal beam over the road and one long
    // diagonal above it. Slots in the girder's ends take the boom's tongues.
    const tz0 = Hb + 3,
      tz1 = Ht - 3;
    for (const [id, y0, sign] of [
      ['portal-front', 0, -1],
      ['portal-back', G - M, 1],
    ] as [string, number, number][]) {
      const cs = union([
        rect(0, B - C.pocket, M, Hb + 0.01),
        rect(W - M, B - C.pocket, W, Hb + 0.01),
        rect(0, Hb, W, Ht),
        rect(M - 0.01, Cl, W - M + 0.01, Cl + C.beam),
        own(bar([M, Cl + C.beam], [W - M, Hb], C.brace).intersect(rect(M - 0.01, Cl + C.beam - 0.01, W - M + 0.01, Hb + 0.01))),
        // Gussets in the corners over the portal beam.
        poly([
          [M - 0.01, Cl + C.beam - 0.01],
          [M + C.gusset, Cl + C.beam - 0.01],
          [M - 0.01, Cl + C.beam + C.gusset],
        ]),
        poly([
          [W - M + 0.01, Cl + C.beam - 0.01],
          [W - M + 0.01, Cl + C.beam + C.gusset],
          [W - M - C.gusset, Cl + C.beam - 0.01],
        ]),
      ]);
      const slots = union([rect(-1, tz0 - pl, C.tongue + pl, tz1 + pl), rect(W - C.tongue - pl, tz0 - pl, W + 1, tz1 + pl)]);
      part(id, xz(open(own(cs.subtract(slots)), M + 3, W - M - 3), y0, M), flatXZ, [0, sign * 30, 0]);
    }
    // The side frames between the legs along the track: rails at the foot,
    // at the portal beam and under the boom, crosses between them.
    const rails = [B + 3, Cl, Hb - C.rail];
    const between = (a: number, b: number) => {
      const bits = rails.map((z) => rect(a, z, b, z + C.rail));
      for (let i = 0; i + 1 < rails.length; i++) {
        const z0 = rails[i] + C.rail,
          z1 = rails[i + 1];
        const field = rect(a, z0 - 0.01, b, z1 + 0.01);
        bits.push(own(union([bar([a, z0], [b, z1], C.brace - 1), bar([a, z1], [b, z0], C.brace - 1)]).intersect(field)));
      }
      return union(bits);
    };
    for (const [id, x0, sign] of [
      ['side-land', 0, -1],
      ['side-water', W - M, 1],
    ] as [string, number, number][])
      part(id, yz(between(M, G - M), x0, M), flatYZ, [sign * 30, 0, 0]);
    // The bogies: a beam along the track on three wheels, a pocket for its
    // leg's foot; flush with the leg's inner face, so the road stays clear.
    const feet: Vec2[] = [
      [0, 0],
      [W - M, 0],
      [0, G - M],
      [W - M, G - M],
    ];
    feet.forEach(([x, y], i) => {
      const r = 3.5;
      const outline = union([rect(y - 10, r + 0.5, y + M + 10, B), ...[y - 6, y + M / 2, y + M + 6].map((v) => own(CrossSection.circle(r, 24).translate([v, r])))]);
      const solid = own(yz(outline, x ? x : x - 4, M + 4).subtract(box(x - pl, y - pl, B - C.pocket - pl, x + M + pl, y + M + pl, B + 1)));
      part('bogie-' + (i + 1), solid, flatYZ, [0, (y ? 1 : -1) * 20, -10]);
    });
    // The boom over the water and over the quay: a girder on each side, its
    // tongue into the portal's girder; tapered under its tip.
    const O = t.outreach,
      R = t.backreach;
    for (const [side, y0] of [
      ['front', 0],
      ['back', G - M],
    ] as [string, number][]) {
      const tip = poly([
        [W, Hb],
        [W + O - 14, Hb],
        [W + O, Hb + 4],
        [W + O, Ht],
        [W, Ht],
      ]);
      part('boom-' + side, xz(open(union([tip, rect(W - C.tongue, tz0, W + 0.01, tz1)]), W + 3, W + O - 16), y0, M), flatXZ, [30, 0, 0]);
      part('tail-' + side, xz(open(union([rect(-R, Hb, 0, Ht), rect(-0.01, tz0, C.tongue, tz1)]), -R + C.tie + 3, -3), y0, M), flatXZ, [-30, 0, 0]);
    }
    // Ties across between the girders at the tip and at the back.
    part('tie-tip', box(W + O - C.tie, M, Hb + 4, W + O, G - M, Ht), [0, 0, 0], [30, 0, 0]);
    part('tie-tail', box(-R, M, Hb, -R + C.tie, G - M, Ht), [0, 0, 0], [-30, 0, 0]);
    // The A-frame: a post on each girder over the waterside legs, a head across their tops.
    const A = t.apex;
    part('post-front', box(W - M, 0, Ht, W, M, Ht + A), flatXZ, [0, -10, 20]);
    part('post-back', box(W - M, G - M, Ht, W, G, Ht + A), flatXZ, [0, 10, 20]);
    part('apex', box(W - M, M, Ht + A - 8, W, G - M, Ht + A), [0, 0, 0], [0, 0, 30]);
    // The stays, from the posts' tops to the tip and to the back, standing on the girders.
    const [sw, st] = C.stay;
    const stay = (from: Vec2, to: Vec2, keep: CrossSection) => {
      const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
      return {
        cs: own(bar(from, to, sw).intersect(keep)),
        lie: [90, 0, deg(ang) + 45] as Vec3,
      };
    };
    const fore = stay([W, Ht + A - 4], [W + O - 10, Ht], rect(W, Ht, W + O, Ht + A));
    const back = stay([W - M, Ht + A - 4], [houseEnd + 10, Ht], rect(houseEnd, Ht, W - M, Ht + A));
    for (const [side, y0] of [
      ['front', M / 2 - st / 2],
      ['back', G - M / 2 - st / 2],
    ] as [string, number][]) {
      part('forestay-' + side, xz(fore.cs, y0, st), fore.lie, [10, 0, 20]);
      part('backstay-' + side, xz(back.cs, y0, st), back.lie, [-10, 0, 20]);
    }
    // The machinery house on the back of the boom: walls on a floor, open on
    // top under its roof; a band of windows and a door in its waterside wall.
    const hx0 = houseStart,
      hx1 = houseEnd,
      hy0 = -3,
      hy1 = G + 3,
      w = C.wall,
      zh = Ht + C.house;
    let house = own(box(hx0, hy0, Ht, hx1, hy1, zh).subtract(box(hx0 + w, hy0 + w, Ht + w, hx1 - w, hy1 - w, zh + 1)));
    const cuts: Manifold[] = [];
    // Windows along both long sides, recessed half the wall.
    const n = Math.max(1, Math.floor((hx1 - hx0 - 8) / 14));
    const step = (hx1 - hx0) / n;
    for (let i = 0; i < n; i++) {
      const cx = hx0 + step * (i + 0.5);
      cuts.push(box(cx - 4, hy0 - 1, zh - 12, cx + 4, hy0 + w / 2, zh - 5), box(cx - 4, hy1 - w / 2, zh - 12, cx + 4, hy1 + 1, zh - 5));
    }
    cuts.push(box(hx1 - w / 2, G / 2 - 6, Ht + w, hx1 + 1, G / 2 + 6, Ht + 22));
    house = own(house.subtract(own(Manifold.union(cuts))));
    part('house', house, [0, 0, 0], [-20, 0, 20]);
    part('house-roof', box(hx0 - 1.5, hy0 - 1.5, zh, hx1 + 1.5, hy1 + 1.5, zh + C.roof), [0, 0, 0], [-20, 0, 40]);
    // The trolley: a plate over both girders, a block down between them.
    const L = C.trolley;
    const trolley = own(Manifold.union([box(xt, -2, Ht, xt + L, G + 2, Ht + 5), box(xt + 4, M + pl, Hb, xt + L - 4, G - M - pl, Ht + 0.01)]));
    part('trolley', trolley, [180, 0, 0], [0, 0, 15]);
    // The driver's cab under it, glazed all round.
    const [cl, cw] = C.cab;
    const cx0 = xt + (L - cl) / 2,
      cy0 = G / 2 - cw / 2;
    const glass = [
      box(cx0 - 1, cy0 + 3, cz0 + 8, cx0 + 1, cy0 + cw - 3, Hb - 4),
      box(cx0 + cl - 1, cy0 + 3, cz0 + 8, cx0 + cl + 1, cy0 + cw - 3, Hb - 4),
      box(cx0 + 3, cy0 - 1, cz0 + 8, cx0 + cl - 3, cy0 + 1, Hb - 4),
      box(cx0 + 3, cy0 + cw - 1, cz0 + 8, cx0 + cl - 3, cy0 + cw + 1, Hb - 4),
    ];
    part('cab', own(box(cx0, cy0, cz0, cx0 + cl, cy0 + cw, Hb).subtract(own(Manifold.union(glass)))), [0, 0, 0], [0, 0, -15]);
    // A ladder up the outside of the front landside leg, from over its bogie to the boom.
    const [lw, ls, lt, lp] = C.ladder;
    const yc = M / 2,
      z0 = B + 1;
    const rungs: CrossSection[] = [rect(yc - lw / 2, z0, yc - lw / 2 + ls, Hb), rect(yc + lw / 2 - ls, z0, yc + lw / 2, Hb)];
    for (let z = z0 + 4; z < Hb - 2; z += lp) rungs.push(rect(yc - lw / 2 + ls - 0.01, z, yc + lw / 2 - ls + 0.01, z + 2));
    part('ladder', yz(union(rungs), -lt, lt), flatYZ, [-15, 0, 0]);
    // The spreader under the cab, along the track, its corner castings
    // under it; the ropes and their head block on it, up to the trolley.
    const [sa, sh] = C.spreader;
    const sl = G - 2 * M - 4;
    const castings = [-1, 1].flatMap((u) => [-1, 1].map((v) => box(sx + u * (sa / 2) - (u > 0 ? 4 : 0), G / 2 + v * (sl / 2) - (v > 0 ? 4 : 0), zs - 3, sx + u * (sa / 2) + (u < 0 ? 4 : 0), G / 2 + v * (sl / 2) + (v < 0 ? 4 : 0), zs + 0.01)));
    const spreader = own(Manifold.union([box(sx - sa / 2, G / 2 - sl / 2, zs, sx + sa / 2, G / 2 + sl / 2, zs + sh), ...castings]));
    part('spreader', spreader, [180, 0, 0], [0, 0, -30]);
    const rs = Math.min(24, G / 2 - M - 3),
      r = C.rope / 2;
    const hoist = union([rect(G / 2 - rs - 3, zs + sh, G / 2 + rs + 3, zs + sh + 6), rect(G / 2 - rs - r, zs + sh + 5.99, G / 2 - rs + r, Hb), rect(G / 2 + rs - r, zs + sh + 5.99, G / 2 + rs + r, Hb)]);
    part('hoist', yz(hoist, sx - 2, 4), flatYZ, [0, 0, -20]);

    const parts: KitPart[] = PARTS.map(([id, name, role]) => ({
      id,
      name,
      role,
      ...made.get(id)!, // every id in PARTS is made above
    }));
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const x of temp) if (!keep.has(x)) x.delete();
    return parts;
  } catch (e) {
    for (const x of temp) x.delete();
    throw e;
  }
}

export function containerCraneNotes(name: string, t: ContainerCrane, parts: KitPartInfo[], sizes: PartSizes, fmt: Format) {
  const list = parts.map((p) => '- ' + p.name + (sizes[p.id] ? ': ' + sizes[p.id].map((v) => fmt(v)).join(' × ') + ' mm' : '')).join('\n');
  const { W, top } = measures(t);
  return [
    name + ' · SlotForge Foundry container crane kit',
    '',
    'A ship-to-shore crane over the track: ' +
      fmt(t.span) +
      ' mm clear between its legs and ' +
      fmt(t.clearance) +
      ' mm under its portal beam, its boom ' +
      fmt(W + t.outreach + t.backreach) +
      ' mm long at ' +
      fmt(top) +
      ' mm, the A-frame ' +
      fmt(top + t.apex) +
      ' mm high.',
    '',
    'Parts, as they lie on the plate:',
    list,
    '',
    'Printing',
    '- Every part prints without supports. The portals, the side braces, the booms, the posts and the stays lie flat; the stays lie across the plate. The ladder and the hoist ropes lie flat too. The bogies lie on their sides, the trolley and the spreader upside down; the machinery house and the cab stand on their floors.',
    '',
    'Putting it together',
    '1. Push the four bogies onto the feet of the two portals, then glue the landside and the waterside braces between the portals’ legs.',
    '2. Push the tongues of the booms over the water and over the quay into the slots at the ends of the portals’ girders, and glue the ties between the girders at the tip and at the back.',
    '3. Glue the A-frame posts on the girders over the waterside legs and the head across their tops; then the forestays from the posts to the tip and the backstays to the back, beside the machinery house.',
    '4. Glue the machinery house on the back of the boom and its roof on it; set the trolley over the girders with its cab under it, and hang the hoist ropes from it beside the cab with the spreader on their head block.',
    '5. Glue the ladder up the outside of the front landside leg, its foot over the bogie.',
    '6. Stand it over the track: the road runs between the legs, under the portal beam.',
  ].join('\n');
}
