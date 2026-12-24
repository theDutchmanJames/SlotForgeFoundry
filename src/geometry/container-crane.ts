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
import { detailScale } from './thickness.ts';
import { painted, tagged } from './building-texture.ts';
import { barRing } from './lattice.ts';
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
  /** Finer steelwork: slim braces with plates where they meet, handrails along the boom, a ribbed machinery house with fans on its roof. */
  details: boolean;
  /** A container hanging from the spreader. */
  load: boolean;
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
  details: false,
  load: false,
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
  box: [26, 28], // a container under the spreader: across, high, at 1:32; lower where the boom is
  hand: [9, 1.6, 2.4], // a handrail: high, its rails, thick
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
  if (typeof t.details !== 'boolean' || typeof t.load !== 'boolean') throw Error('Choose whether the crane has its finer steelwork and a container.');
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
  // The container, and how high it is: 20 mm clear of the table at 1:32; none where the boom is too low for one.
  const k = detailScale(), load = Math.min(C.box[1] * k, spreader - 3 - 20 * k), loaded = t.load && load >= 12 * k;
  return {
    W,
    top,
    houseStart: -t.backreach + 3,
    houseEnd,
    trolley,
    cab,
    spreader,
    load,
    loaded,
    box: Math.max(C.spreader[0] + 2, C.box[0] * k),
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
  const { W, cab, spreader, hook, load, loaded, box } = measures(t);
  const held = loaded ? box : C.spreader[0];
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
        rect: [hook - held / 2, G / 2 - sl / 2, hook + held / 2, G / 2 + sl / 2] as Rect,
        under: () => spreader - 3 - (loaded ? load : 0),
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

const FINER: [string, string, string][] = [
  ...['front', 'back'].flatMap((side): [string, string, string][] => [
    ['hand-mid-' + side, 'Handrail over the road, ' + side, 'frame'],
    ['hand-tip-' + side, 'Handrail to the tip, ' + side, 'frame'],
  ]),
  ['fans', 'Fans on the machinery house', 'frame'],
];
const partsOf = (t: ContainerCrane) => [...PARTS, ...(t.details ? FINER : []), ...(measures(t).loaded ? [['load', 'Container', 'wall'] as [string, string, string]] : [])];

// any: saved project data, checked by validateContainerCrane()
export function containerCraneLayout(input: any): KitLayout<ContainerCrane> {
  const t = validateContainerCrane(input);
  return {
    building: t,
    parts: partsOf(t).map(([id, name, role]) => ({ id, name, role })),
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
  const { W, top: Ht, houseStart, houseEnd, trolley: xt, cab: cz0, spreader: zs, hook: sx, load, loaded, box: wide } = measures(t);
  const fine = t.details;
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
  // Thin braces in a W between the portal beam and the boom, a round plate where they meet.
  const plateAt = (x: number, z: number, r: number) => own(CrossSection.circle(r, 20).translate([x, z]));
  const portalBraces = () => {
    const z0 = Cl + C.beam, z1 = Hb, field = rect(M - 0.01, z0 - 0.01, W - M + 0.01, z1 + 0.01);
    const n = Math.max(2, 2 * Math.round((W - 2 * M) / Math.max(20, z1 - z0) / 2)), p = (W - 2 * M) / n, bits: CrossSection[] = [];
    for (let q = 0; q < n; q++) {
      const [a, b] = [M + q * p, M + (q + 1) * p];
      bits.push(poly(q % 2 ? barRing([a, z1], [b, z0], 2.6) : barRing([a, z0], [b, z1], 2.6)));
      if (q) bits.push(plateAt(a, q % 2 ? z1 : z0, 5));
    }
    return [own(union(bits).intersect(field))];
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
        ...(fine ? portalBraces() : [own(bar([M, Cl + C.beam], [W - M, Hb], C.brace).intersect(rect(M - 0.01, Cl + C.beam - 0.01, W - M + 0.01, Hb + 0.01)))]),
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
        if (!fine) bits.push(own(union([bar([a, z0], [b, z1], C.brace - 1), bar([a, z1], [b, z0], C.brace - 1)]).intersect(field)));
        else {
          // K-braces up to the middle of the rail above, in tiers near to square, a plate at each meeting.
          const m = (a + b) / 2, tiers = Math.max(1, Math.round((z1 - z0) / ((b - a) * 0.75))), h = (z1 - z0) / tiers, list: CrossSection[] = [];
          for (let q = 0; q < tiers; q++) {
            const [lo, hi] = [z0 + q * h, z0 + (q + 1) * h];
            list.push(poly(barRing([a, lo], [m, hi], 2.4)), poly(barRing([b, lo], [m, hi], 2.4)), plateAt(m, hi, 4.5));
            if (q) list.push(rect(a, lo - 1.2, b, lo + 1.2));
          }
          bits.push(own(union(list).intersect(field)));
        }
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
    if (fine) {
      // Ribbed sheet: upright grooves round the house, clear of its windows and its door.
      const ribs: Manifold[] = [], g = 0.5;
      const groove = (at: Vec2, along: 'x' | 'y', sign: number, z0: number, z1: number) => {
        const [x, y] = at, ring: Vec2[] = along === 'x' ? [[x - 0.7, y - sign * 0.01], [x + 0.7, y - sign * 0.01], [x, y + sign * g]] : [[x - sign * 0.01, y - 0.7], [x - sign * 0.01, y + 0.7], [x + sign * g, y]];
        if (z1 > z0) ribs.push(own(own(poly(ring).extrude(z1 - z0)).translate([0, 0, z0])));
      };
      for (let x = hx0 + 3; x < hx1 - 2; x += 3) {
        const u = ((x - hx0) % step) - step / 2, top = Math.abs(u) < 5 ? zh - 13 : zh - 2;
        groove([x, hy0], 'x', 1, Ht + 2, top);
        groove([x, hy1], 'x', -1, Ht + 2, top);
      }
      for (let y = hy0 + 3; y < hy1 - 2; y += 3) {
        groove([hx0, y], 'y', 1, Ht + 2, zh - 2);
        groove([hx1, y], 'y', -1, Math.abs(y - G / 2) < 7.5 ? Ht + 23 : Ht + 2, zh - 2);
      }
      cuts.push(own(Manifold.union(ribs)));
    }
    house = own(house.subtract(own(Manifold.union(cuts))));
    part('house', house, [0, 0, 0], [-20, 0, 20]);
    let lid = box(hx0 - 1.5, hy0 - 1.5, zh, hx1 + 1.5, hy1 + 1.5, zh + C.roof);
    if (fine) {
      // Seams across the roof, and a unit of two fans on it.
      const seams = Math.max(2, Math.round((hx1 - hx0) / 9)), zr = zh + C.roof;
      lid = own(lid.add(own(Manifold.union(Array.from({ length: seams + 1 }, (_, q) => { const x = hx0 - 1.5 + 0.6 + (q * (hx1 - hx0 + 3 - 1.2)) / seams; return box(x - 0.6, hy0 - 1.5, zr - 0.01, x + 0.6, hy1 + 1.5, zr + 0.8); })))));
      // The fans' foot is notched over the seams.
      const cx = (hx0 + hx1) / 2, fw = Math.min(9, (hx1 - hx0) / 2 - 3), fl = Math.min(20, G / 2 - 4);
      let fans = box(cx - fw, G / 2 - fl, zr, cx + fw, G / 2 + fl, zr + 8);
      const rf = Math.min(fw, fl / 2) - 1.5;
      const wells = [-1, 1].flatMap((m) => {
        const well = own(own(Manifold.cylinder(3, rf, rf, 32)).translate([cx, G / 2 + (m * fl) / 2, zr + 6.5]));
        const blades = [0, 60, 120].map((w) => own(own(Manifold.cube([2 * rf + 1, 1.6, 4], true).rotate([0, 0, w])).translate([cx, G / 2 + (m * fl) / 2, zr + 5.5])));
        return [own(well.subtract(own(Manifold.union(blades))))];
      });
      fans = own(own(fans.subtract(own(Manifold.union(wells)))).subtract(lid));
      part('fans', tagged(own, fans, 'steel', 0, 'frame'), [0, 0, 0], [-20, 0, 55]);
    }
    part('house-roof', lid, [0, 0, 0], [-20, 0, 40]);
    if (fine) {
      // Handrails along the outer edges of the boom: a top rail, a knee rail and posts, flat to print.
      const [hh, hr, ht] = C.hand;
      const hand = (a: number, b: number) => {
        const n = Math.max(1, Math.round((b - a) / 14)), bits = [rect(a, Ht, b, Ht + hr), rect(a, Ht + hh - hr, b, Ht + hh), rect(a, Ht + hh / 2 - 0.4, b, Ht + hh / 2 + 0.8)];
        for (let q = 0; q <= n; q++) { const x = a + hr / 2 + (q * (b - a - hr)) / n; bits.push(rect(x - hr / 2, Ht, x + hr / 2, Ht + hh)); }
        return union(bits);
      };
      for (const [side, y0] of [['front', 0], ['back', G - M]] as [string, number][]) {
        // Beside the stays, which stand on the middle of the girders.
        const y = side === 'front' ? y0 - 0.6 : y0 + M - ht + 0.6;
        part('hand-mid-' + side, tagged(own, xz(hand(4, W - M - 1), y, ht), 'white', 0, 'frame'), flatXZ, [0, side === 'front' ? -14 : 14, 8]);
        part('hand-tip-' + side, tagged(own, xz(hand(xt + C.trolley + 3, W + O - 2), y, ht), 'white', 0, 'frame'), flatXZ, [20, side === 'front' ? -14 : 14, 8]);
      }
    }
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

    if (loaded) {
      // A container under the spreader's castings: ribbed sides, doors at one end; it stands on its floor to print.
      const z1 = zs - 3, z0 = z1 - load, [bx0, bx1, by0, by1] = [sx - wide / 2, sx + wide / 2, G / 2 - sl / 2, G / 2 + sl / 2];
      const ribs: Manifold[] = [], g = 0.8;
      const n = Math.max(4, Math.round((sl - 8) / 5)), p = (sl - 8) / n;
      for (let q = 0; q < n; q++) for (const [x, m] of [[bx0, 1], [bx1, -1]]) {
        const y = by0 + 4 + (q + 0.5) * p;
        // A groove with sloping sides and a sloping top.
        ribs.push(own(own(poly([[x - m * 0.01, y - p * 0.36], [x - m * 0.01, y + p * 0.36], [x + m * g, y + p * 0.18], [x + m * g, y - p * 0.18]]).extrude(load - 6)).translate([0, 0, z0 + 3])));
      }
      // The doors' middle joint and their locking bars.
      ribs.push(box(sx - 0.4, by0 - 1, z0 + 2.5, sx + 0.4, by0 + 0.6, z1 - 2.5));
      const bars = [-0.32, -0.12, 0.12, 0.32].map((u) => box(sx + u * wide - 0.6, by0 - 0.6, z0, sx + u * wide + 0.6, by0 + 0.01, z1 - 2));
      const hull = own(own(box(bx0, by0, z0, bx1, by1, z1).subtract(box(bx0 + 2, by0 + 2, z0 - 1, bx1 - 2, by1 - 2, z1 - 2))).subtract(own(Manifold.union(ribs))));
      part('load', tagged(own, own(hull.add(painted(own, own(Manifold.union(bars)), 'trim'))), 'blue', 0, 'prop'), [180, 0, 0], [0, 0, -50]);
    }
    const parts: KitPart[] = partsOf(t).map(([id, name, role]) => ({
      id,
      name,
      role,
      ...made.get(id)!, // every id in partsOf() is made above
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
    ...(t.details ? ['6. Glue the handrails along the outer edges of the girders and the fans on the roof of the machinery house, over its seams.'] : []),
    ...(measures(t).loaded ? [(t.details ? '7' : '6') + '. Glue the container under the four castings of the spreader, its doors to the front.'] : []),
    (6 + Number(t.details) + Number(measures(t).loaded)) + '. Stand it over the track: the road runs between the legs, under the portal beam.',
  ].join('\n');
}
