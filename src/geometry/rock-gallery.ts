// A rock gallery on a mountain stage: a half tunnel cut into a cliff, the
// rock face on one side of the road and a row of pillars on the other, open
// to the valley, under a flat roof. It stands in runs that fit the plate:
// for each, the pillars print as one flat frame, the rock face flat, its
// rough top rising above the roof, and the roof in two halves across the
// road. x along the road (the cars drive along x), y across it, the valley
// at negative y and the cliff beyond the road, z up. The rock face is laid
// stone, or carved: crags and ledges standing out towards the road by the
// relief set. Without its shelter it is a cutting: the rock alone, on a bank
// of loose earth at its foot. Round a bend it stands in straight runs set at
// an angle to each other, each as flat to print as a straight one's.

import { kitShapes } from './kit-shapes.ts';
import { ACCENT_MARK, tagged, wallJoints } from './building-texture.ts';
import { archOutline, checkKeys, checkLimits, cutRun, keepParts, partLines, plateRoom, type PlateSize } from './drive-through.ts';
import { facetCount, facets, nearest, type Facets } from './facets.ts';
import type { KitPart } from './building.ts';
import type { KitLayout, KitPartInfo, PartSizes, Rect } from './container-crane.ts';
import type { PlanCurve } from './rally-kinds.ts';
import type { CrossSection, Deletable, Format, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';
import { detailScale, kindThickness, LEAST, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** Whether it runs straight, or round a bend with the rock outside it or inside it. */
export const ROCK_BENDS = Object.freeze([['none', 'Straight'], ['in', 'Outside a bend'], ['out', 'Inside a bend']] as const);

/** A rock gallery's settings, checked. */
export interface RockGallery {
  kind: 'rockgallery';
  length: number;
  span: number;
  clearance: number;
  arches: boolean;
  /** How far the carved rock stands out, mm; 0 for a flat face of laid stone. */
  relief: number;
  /** The top of its roof: a flat slab, or rock with boulders and rubble on it. */
  top: 'flat' | 'rock';
  /** The roof and its pillars; without them, a cutting. */
  shelter: boolean;
  /** Along a straight, or round a bend: the rock outside it ('in', its face towards the middle) or inside it. */
  bend: (typeof ROCK_BENDS)[number][0];
  /** The radius of the foot of the rock face, and the angle in degrees; the length follows. */
  radius: number;
  angle: number;
}

export const ROCK_GALLERY_DEFAULTS = Object.freeze({
  kind: 'rockgallery',
  length: 200, // along the road
  span: 220, // between the pillars and the rock: the track and its borders
  clearance: 80, // under the roof
  arches: true, // the openings between the pillars arched, or square
  relief: 0, // how far the carved rock stands out
  top: 'flat', // of the roof: a slab, or rock with boulders on it
  shelter: true, // the roof and its pillars, or the rock alone
  bend: 'none',
  radius: 450, // of the rock's face, round a bend
  angle: 30,
});
export const ROCK_GALLERY_LIMITS = limitsAt({ length: [LEAST, 1000], span: [LEAST, 300], clearance: [LEAST, 110], relief: [0, 15], radius: [LEAST, 3000], angle: [5, 180] });
export const ROCK_GALLERY = thicknessTable({
  pillar: 8, // wide along the road
  pillarDepth: 7, // across it
  bay: 46, // about this far apart
  kerb: 5, // the frame's foot, high
  beam: 10, // over the openings
  arch: 8, // the arches' rise
  rock: 5, // the rock face, thick
  cliff: [22, 40], // its top above the roof, lowest and highest
  step: 12, // the rough top's points this far apart
  crag: 36, // the biggest crags of carved rock, about this far apart
  facet: 4, // its facets, about this wide
  bank: [14, 9], // the bank at the foot of a cutting: deep, high
  ledge: [3, 3], // under the roof's back edge: deep, high
  roof: 4,
  edge: [2.4, 3], // a kerb along the valley side of the roof: wide, high
  overhang: 2,
}, { rock: 'wall', roof: 'roof' });
kindThickness('rockgallery', { wall: 5, roof: 4 });
const LABELS = { length: 'Length', span: 'Width of the road', clearance: 'Height under the roof', relief: 'Carved rock', radius: 'Radius', angle: 'Angle' };

// any: saved project data, checked here
export function validateRockGallery(input: any): RockGallery {
  const g = { ...ROCK_GALLERY_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  checkKeys(g, ROCK_GALLERY_DEFAULTS, 'rock gallery');
  if (!ROCK_BENDS.some(([id]) => id === g.bend)) throw Error('Choose a straight rock gallery, or on which side of the bend its rock stands.');
  if (g.bend !== 'none' && Number.isFinite(g.radius) && Number.isFinite(g.angle)) {
    g.length = Math.round(((g.radius * g.angle * Math.PI) / 180) * 10) / 10;
    const most = ROCK_GALLERY_LIMITS.length[1];
    if (g.length > most) throw Error('Along this curve the rock is ' + Math.round(g.length) + ' mm long; it can be ' + most + ' mm at most. Change the radius or the angle.');
  }
  checkLimits(g, ROCK_GALLERY_LIMITS, LABELS);
  if (typeof g.arches !== 'boolean') throw Error('Choose arched or square openings.');
  if (!['flat', 'rock'].includes(g.top)) throw Error('Choose a flat roof, or one of rock.');
  if (typeof g.shelter !== 'boolean') throw Error('Choose the rock with its roof and pillars, or alone.');
  if (g.bend !== 'none') {
    const room = g.bend === 'in' ? g.radius - (g.shelter ? g.span + ROCK_GALLERY.pillarDepth + ROCK_GALLERY.overhang : ROCK_GALLERY.bank[0]) : g.radius - g.relief - ROCK_GALLERY.rock;
    if (room < 30 || galleryFacets(g).least(room < 0 ? 0 : -ahead(g), roadWidth(g) + g.relief + ROCK_GALLERY.rock) < 12) throw Error('This bend is too tight for the rock' + (g.shelter && g.bend === 'in' ? ' and a road ' + g.span + ' mm wide' : '') + ': give it a larger radius.');
  }
  return g;
}
/** The road between the pillars and the rock; none of a cutting's own. */
const roadWidth = (g: RockGallery) => (g.shelter ? g.span : 0);
/** What reaches forward of the front: the pillars and the roof's edge, or the bank. */
const ahead = (g: RockGallery) => (g.shelter ? ROCK_GALLERY.pillarDepth + ROCK_GALLERY.overhang : ROCK_GALLERY.bank[0]);
/** Its runs round a bend, y 0 the valley side of the road; the middle of that at the origin. */
export function galleryFacets(g: RockGallery, plate: PlateSize | null = null): Facets {
  const c = { radius: g.radius, angle: g.angle, facing: g.bend },
    S = roadWidth(g),
    inward = g.bend === 'in';
  const n = facetCount(inward ? c : { ...c, radius: g.radius + S + ahead(g) }, plateRoom(plate), g.relief + ROCK_GALLERY.rock);
  return facets(c, n, { centre: [0, inward ? S - g.radius : S + g.radius], mid: inward ? Math.PI / 2 : -Math.PI / 2 }, -S);
}
/** Its outline round a bend, or null for a straight one. */
export const rockGalleryOutline = (g: RockGallery): Ring | null => (g.bend === 'none' ? null : galleryFacets(g).outline(-ahead(g), roadWidth(g) + g.relief + ROCK_GALLERY.rock));
/** What stands on the table of a gallery over the road: its pillars and its rock, each an outline; null of a cutting. */
export function rockGalleryFeet(g: RockGallery): Ring[] | null {
  if (!g.shelter) return null;
  const spans: Vec2[] = [[-ROCK_GALLERY.pillarDepth, 0], [g.span, g.span + g.relief + ROCK_GALLERY.rock]];
  if (g.bend === 'none') return spans.map(([a, b]) => [[0, a], [g.length, a], [g.length, b], [0, b]]);
  const F = galleryFacets(g);
  return spans.map(([a, b]) => F.outline(a, b));
}
/** Its curve on the plan: its front the rock's face, or the bank at its foot. */
export function rockGalleryCurve(g: RockGallery): PlanCurve | null {
  if (g.bend === 'none') return null;
  const F = galleryFacets(g),
    S = roadWidth(g),
    centre: Vec2 = [0, F.inward ? S - g.radius : S + g.radius];
  return { centre, dir: [0, F.side], near: g.shelter ? g.radius : nearest(rockGalleryOutline(g)!, centre, F.inward), angle: (g.angle * Math.PI) / 180, inward: F.inward };
}
/** On the table: [x0, y0, x1, y1], from the roof's edge over the valley to the back of the rock. */
export function rockGalleryFootprint(g: RockGallery): Rect {
  const ring = rockGalleryOutline(g);
  if (ring) return [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];
  return g.shelter ? [0, -ROCK_GALLERY.pillarDepth - ROCK_GALLERY.overhang, g.length, g.span + g.relief + ROCK_GALLERY.rock] : [0, -ROCK_GALLERY.bank[0], g.length, g.relief + ROCK_GALLERY.rock];
}

// A repeatable number from 0 to 1 for a point of a grid.
const hash = (i: number, j: number, seed: number) => {
  let a = (Math.imul(i + 7919, 2654435761) ^ Math.imul(j + 104729, 1597334677) ^ Math.imul(seed + 1, 3812015801)) >>> 0;
  a = Math.imul(a ^ (a >>> 15), 2246822519) >>> 0;
  a = Math.imul(a ^ (a >>> 13), 3266489917) >>> 0;
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
};
// Smooth noise from 0 to 1, its bumps one apart.
export const noise = (x: number, y: number, seed: number) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const row = (k: number) => hash(i, k, seed) * (1 - u) + hash(i + 1, k, seed) * u;
  return row(j) * (1 - v) + row(j + 1) * v;
};
/**
 * How far carved rock stands out at x along the road and z up, as a share of
 * its relief: crags, beds of rock tilting along the face, each stepping out
 * over the one above, and smaller breaks. The same at every join of two runs.
 */
export function rockAt(x: number, z: number) {
  const c = ROCK_GALLERY.crag;
  const crags = 1 - Math.abs(2 * noise(x / c, z / (0.8 * c), 1) - 1);
  const bed = (z + 0.22 * x) / (0.45 * c) + 0.8 * noise(x / (0.7 * c), z / c, 2);
  const out = 0.5 * crags + 0.28 * (1 - (bed - Math.floor(bed))) + 0.22 * noise(x / (0.25 * c), z / (0.2 * c), 3);
  return Math.min(1, Math.max(0, out));
}
/**
 * Carved rock from x0 to x1 and up to `height`: its back flat on y1, its face
 * standing out from y0 + relief towards y0 in facets.
 */
function carvedRock(wasm: Wasm, own: Own, [x0, x1]: Vec2, height: number, y0: number, relief: number, y1: number): Manifold {
  const f = ROCK_GALLERY.facet;
  const nx = Math.max(2, Math.round((x1 - x0) / f)), nz = Math.max(2, Math.round(height / f)), across = nx + 1;
  const at: number[] = [];
  const back = across * (nz + 1);
  for (const side of [0, 1])
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        // Inside the face the points are shifted, so the facets are uneven; along its edges they stay.
        const inside = !side && i > 0 && i < nx && j > 0 && j < nz;
        const x = x0 + ((x1 - x0) * i) / nx + (inside ? (hash(i, j, 5) - 0.5) * 0.7 * f : 0),
          z = (height * j) / nz + (inside ? (hash(i, j, 6) - 0.5) * 0.7 * f : 0);
        at.push(x, side ? y1 : y0 + relief * (1 - rockAt(x, z)), z);
      }
  const tri: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => tri.push(a, b, c, a, c, d);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const p = j * across + i;
      quad(p, p + 1, p + across + 1, p + across);
      quad(back + p, back + p + across, back + p + across + 1, back + p + 1);
    }
  for (let i = 0; i < nx; i++) {
    const t = nz * across + i;
    quad(i, back + i, back + i + 1, i + 1);
    quad(t, t + 1, back + t + 1, back + t);
  }
  for (let j = 0; j < nz; j++) {
    const l = j * across, r = l + nx;
    quad(l, l + across, back + l + across, back + l);
    quad(r, back + r, back + r + across, r + across);
  }
  // Listed as stone without joints, so the view gives it the stone's colour.
  return tagged(own, own(wasm.Manifold.ofMesh(new wasm.Mesh({ numProp: 3, vertProperties: Float32Array.from(at), triVerts: Uint32Array.from(tri) }))), 'stone', 0);
}

/**
 * How high the rock on a roof lies at x along it, y across (0 its valley edge,
 * 1 the cliff): rubble banked up towards the cliff, rough ground, and a
 * boulder here and there. The same at every join.
 */
export function rubbleAt(x: number, y: number, across: number): { high: number; moss: number } {
  const k = detailScale(), u = x / k, v = y / k, share = Math.min(1, Math.max(0, y / across));
  // Ledges of rock, each a step up from the last, their edges wandering; the top of each rough.
  const bed = (17 * share ** 1.4 + 17 * noise(u / 48, v / 38, 11)) / 5.5, on = bed - Math.floor(bed);
  let high = 1 + 5.5 * (Math.floor(bed) + Math.min(1, on / 0.2)) + 2 * noise(u / 7, v / 7, 12), stone = 0;
  // Fallen boulders: flat-topped blocks with sloping sides, no two alike.
  const cell = 38, i0 = Math.floor(u / cell), j0 = Math.floor(v / cell);
  for (let i = i0 - 1; i <= i0 + 1; i++)
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      if (hash(i, j, 21) < 0.5) continue;
      const r = 5 + 8 * hash(i, j, 22), du = u - (i + 0.2 + 0.6 * hash(i, j, 23)) * cell, dv = v - (j + 0.2 + 0.6 * hash(i, j, 24)) * cell;
      let far = 0;
      for (let s = 0; s < 5; s++) { const a = ((s + 0.7 * hash(i, j, 30 + s)) * 2 * Math.PI) / 5; far = Math.max(far, (du * Math.cos(a) + dv * Math.sin(a)) / (0.75 + 0.25 * hash(i, j, 40 + s))); }
      if (far < r) stone += Math.min(0.8 * r + 0.15 * du, 2.4 * (r - far));
    }
  high += stone;
  // Moss on the flat of the ledges, never on a boulder or a step.
  const moss = stone > 0 || on < 0.24 ? -1 : Math.max(-1, Math.min(0.6, 7 * (noise(u / 26, v / 20, 13) - 0.5)));
  return { high: high * k, moss: moss * k };
}
/** Rock, or with `moss` the moss on it, on a roof from x0 to x1 and y0 to y1, from z0 up to z1 and over it by rubbleAt, in facets. */
function rubble(wasm: Wasm, own: Own, [x0, x1]: Vec2, [y0, y1]: Vec2, [z0, z1]: Vec2, off: number, edge: number, across: number, moss = false): Manifold {
  const f = ROCK_GALLERY.facet * 0.6, nx = Math.max(2, Math.round((x1 - x0) / f)), ny = Math.max(2, Math.round((y1 - y0) / f)), w = nx + 1, n = w * (ny + 1);
  const at: number[] = [], tri: number[] = [];
  for (const top of [1, 0])
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const inside = (top || moss) && i > 0 && i < nx && j > 0 && j < ny;
        const x = x0 + ((x1 - x0) * i) / nx + (inside ? (hash(i, j, 15) - 0.5) * 0.6 * f : 0), y = y0 + ((y1 - y0) * j) / ny + (inside ? (hash(i, j, 16) - 0.5) * 0.6 * f : 0);
        const on = top || moss ? rubbleAt(x + off, y - edge, across) : null;
        // The moss is a skin on the rock: it shows on top, not down the cut edges.
        at.push(x, y, on ? z1 + on.high + (moss ? (top ? on.moss : -2 * detailScale()) : 0) : z0);
      }
  const quad = (a: number, b: number, c: number, d: number) => tri.push(a, b, c, a, c, d);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * w + i; quad(p, p + 1, p + w + 1, p + w); quad(n + p, n + p + w, n + p + w + 1, n + p + 1); }
  for (let i = 0; i < nx; i++) { const q = ny * w + i; quad(n + i, n + i + 1, i + 1, i); quad(q, q + 1, n + q + 1, n + q); }
  for (let j = 0; j < ny; j++) { const l = j * w, r = l + nx; quad(l, l + w, n + l + w, n + l); quad(n + r, n + r + w, r + w, r); }
  return tagged(own, own(wasm.Manifold.ofMesh(new wasm.Mesh({ numProp: 3, vertProperties: Float32Array.from(at), triVerts: Uint32Array.from(tri) }))), moss ? 'moss' : 'stone', moss ? ACCENT_MARK : 0);
}

// The rough top of the rock, the same at every join: its height at x.
const cliffTop = (g: RockGallery, x: number) => {
  const R = ROCK_GALLERY;
  const at = (k: number) => {
    let a = (Math.imul(k + 7919, 2654435761) ^ 0x5bd1e995) >>> 0;
    a = (Math.imul(a ^ (a >>> 15), 2246822519) ^ (a >>> 13)) >>> 0;
    return R.cliff[0] + ((a % 1000) / 1000) * (R.cliff[1] - R.cliff[0]);
  };
  const k = Math.floor(x / R.step),
    f = x / R.step - k;
  // A cutting's lowest point is as high as set; over a roof the cliff rises past it.
  return g.clearance + (g.shelter ? R.roof : -R.cliff[0]) + at(k) * (1 - f) + at(k + 1) * f;
};

const pieceName = (what: string, i: number, n: number) => what + (n > 1 ? ' ' + (i + 1) + ' of ' + n : '');
// any: saved project data, checked by validateRockGallery()
export function rockGalleryLayout(input: any, plate: PlateSize | null = null): KitLayout<RockGallery> {
  const g = validateRockGallery(input);
  const runs = g.bend === 'none' ? cutRun(g.length, plateRoom(plate)) : Array.from({ length: galleryFacets(g, plate).n });
  const parts: KitPartInfo[] = [];
  runs.forEach((_, i) => {
    const s = runs.length > 1 ? '-' + (i + 1) : '';
    if (!g.shelter) return void parts.push({ id: 'rock' + s, name: pieceName('Rock face', i, runs.length), role: 'wall' });
    parts.push(
      { id: 'pillars' + s, name: pieceName('Pillars', i, runs.length), role: 'wall' },
      { id: 'rock' + s, name: pieceName('Rock face', i, runs.length), role: 'wall' },
      { id: 'roof-valley' + s, name: pieceName('Roof, valley side', i, runs.length), role: g.top === 'rock' ? 'wall' : 'roof' },
      { id: 'roof-rock' + s, name: pieceName('Roof, rock side', i, runs.length), role: g.top === 'rock' ? 'wall' : 'roof' },
    );
  });
  return { building: g, parts };
}

// any: saved project data, checked by validateRockGallery()
export function buildRockGallery(wasm: Wasm, input: any, plate: PlateSize | null = null): KitPart[] {
  const g = validateRockGallery(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const { box, poly, sweep } = kitShapes(wasm, own);
  const { Manifold, CrossSection } = wasm;
  const R = ROCK_GALLERY;
  // Round a bend each run is built about its own middle, longer than it is, and cut off at its joints.
  const F = g.bend === 'none' ? null : galleryFacets(g, plate);
  const wide = F ? F.width(roadWidth(g)) : 0;
  const runs = F ? Array.from({ length: F.n }, (): Vec2 => [-wide / 2, wide / 2]) : cutRun(g.length, plateRoom(plate));
  const rect = (u0: number, v0: number, u1: number, v1: number) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  const C = g.clearance,
    P = R.pillar,
    pd = R.pillarDepth,
    S = g.shelter ? g.span : 0;
  const parts: KitPart[] = [];
  // The rock face of a run: its rough top, its stones or crags on the road's side, a ledge for the roof or a bank at its foot.
  const rockFace = (from: number, to: number, i: number) => {
    // Along the rock from the start of the gallery, so its crags and its top run on across the joints.
    const off = F ? (i + 0.5) * wide : 0,
      more = F ? F.beyond(-R.bank[0], S + g.relief + R.rock) - wide / 2 : 0,
      a = from + off - more,
      b = to + off + more;
    const made = rockOf(a, b, i, more);
    return F ? F.mitred(own, own(made.translate([-off, 0, 0]))) : made;
  };
  const rockOf = (a: number, b: number, i: number, more: number) => {
    const pts: Vec2[] = [[a, 0], [b, 0], [b, cliffTop(g, b)]];
    for (let x = Math.floor(b / R.step) * R.step; x > a + 1e-6; x -= R.step) if (x < b - 1e-6) pts.push([x, cliffTop(g, x)]);
    pts.push([a, cliffTop(g, a)]);
    const top = Math.max(...pts.map((q) => q[1])), back = S + g.relief + R.rock;
    const outline = sweep(poly(pts), [1, 0, 0], [0, 0, 1], [0, S, 0], [0, 1, 0], 0, g.relief + R.rock);
    let rock = outline;
    if (g.relief > 0) rock = own(outline.intersect(carvedRock(wasm, own, [a, b], top + 1, S, g.relief, back)));
    else {
      const joints = wallJoints(wasm, own, 'gallery-rock-' + i, { length: b - a - 2 * more, bottom: 0, top, frame: { a: [a + more, S], dir: [1, 0], inward: [0, 1] }, ceil: top }, g.shelter ? [[0, C - R.ledge[1] - 0.5, b - a, C + R.roof + 0.5]] : [], { textureScale: 170, textureJoint: 0.8, textureDepth: 0.8 }, 'stone');
      if (joints) rock = own(rock.subtract(joints));
    }
    if (!g.shelter) return own(Manifold.union([rock, sweep(poly([[-R.bank[0], 0], [0.01 + g.relief, 0], [0.01 + g.relief, Math.min(R.bank[1], C)], [-R.bank[0], 1.2]]), [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], a, b)]));
    // The ledge, and behind the roof's edge a band of rock out to the road's width.
    return own(Manifold.union([rock, box(a, S - R.ledge[0], C - R.ledge[1], b, S + g.relief + 0.01, C), ...(g.relief > 0 ? [box(a, S, C - 0.01, b, back, C + R.roof)] : [])]));
  };
  try {
    runs.forEach(([a, b], i) => {
      const s = runs.length > 1 ? '-' + (i + 1) : '';
      const n = runs.length;
      // Swung to its place round a bend.
      const put = ({ id, name, role, ...piece }: KitPart): KitPart => ({ id, name, role, ...(F ? F.sectionPart(own, piece, i) : piece) });
      const rock = (): KitPart => put({ id: 'rock' + s, name: pieceName('Rock face', i, n), role: 'wall', solid: rockFace(a, b, i), outward: [0, -1, 0], apart: [0, 24, 0] });
      if (!g.shelter) return void parts.push(rock());
      // The pillars: half a pillar at each end of the run, so two runs make a whole one where they meet.
      // Round a bend they stand clear of the next run's at both their faces.
      const half = F ? F.least(-pd, 0) / 2 - 0.1 : 0,
        pa = F ? -half : a,
        pb = F ? half : b;
      const bays = Math.max(1, Math.round((pb - pa) / R.bay)),
        bw = (pb - pa) / bays;
      const holes: CrossSection[] = [];
      for (let k = 0; k < bays; k++) {
        // A whole pillar at each end of the gallery.
        const u0 = pa + k * bw + (k === 0 && i === 0 ? P : P / 2),
          u1 = pa + (k + 1) * bw - (k === bays - 1 && i === n - 1 ? P : P / 2),
          top = C - R.beam;
        const rise = Math.min(R.arch, (u1 - u0) / 2);
        holes.push(g.arches ? poly(archOutline(u0, u1, top - rise, rise, R.kerb)) : rect(u0, R.kerb, u1, top));
      }
      const frame = sweep(own(rect(pa, 0, pb, C).subtract(own(CrossSection.union(holes)))), [1, 0, 0], [0, 0, 1], [0, -pd, 0], [0, 1, 0], 0, pd);
      parts.push(put({ id: 'pillars' + s, name: pieceName('Pillars', i, n), role: 'wall', solid: frame, outward: [0, -1, 0], apart: [0, -24, 0] }));
      parts.push(rock());
      // The roof, in two across the road, on the pillars and the ledge; a kerb along its valley edge.
      const o = R.overhang,
        mid = S / 2,
        M = F ? F.beyond(-pd - o, S) : 0,
        ra = F ? -M : a,
        rb = F ? M : b,
        cut = (m: Manifold) => (F ? F.mitred(own, m) : m);
      if (g.top === 'rock') {
        // Each half with its underside flat on the plate, the rock on it running on over the joins.
        const off = F ? (i + 0.5) * wide : 0, edge = -pd - o;
        const half = (y0: number, y1: number) => cut(own(Manifold.union([false, true].map((moss) => rubble(wasm, own, [ra, rb], [y0, y1], [C, C + R.roof], off, edge, S - edge, moss)))));
        parts.push(put({ id: 'roof-valley' + s, name: pieceName('Roof, valley side', i, n), role: 'wall', solid: half(edge, mid), lie: [0, 0, 0], apart: [0, -12, 30] }));
        parts.push(put({ id: 'roof-rock' + s, name: pieceName('Roof, rock side', i, n), role: 'wall', solid: half(mid, S), lie: [0, 0, 0], apart: [0, 12, 30] }));
        return;
      }
      const valley = own(Manifold.union([box(ra, -pd - o, C, rb, mid, C + R.roof), box(ra, -pd - o, C + R.roof - 0.01, rb, -pd - o + R.edge[0], C + R.roof + R.edge[1])]));
      parts.push(put({ id: 'roof-valley' + s, name: pieceName('Roof, valley side', i, n), role: 'roof', solid: cut(valley), lie: [0, 0, 0], apart: [0, -12, 30] }));
      parts.push(put({ id: 'roof-rock' + s, name: pieceName('Roof, rock side', i, n), role: 'roof', solid: cut(box(ra, mid, C, rb, S, C + R.roof)), lie: [0, 0, 0], apart: [0, 12, 30] }));
    });
    return keepParts(temp, parts);
  } catch (e) {
    for (const x of temp) x.delete();
    throw e;
  }
}

export function rockGalleryNotes(name: string, g: RockGallery, parts: KitPartInfo[], sizes: PartSizes, fmt: Format) {
  const round = g.bend === 'none' ? '' : ' round a bend, on a radius of ' + fmt(g.radius) + ' mm at the rock,';
  if (!g.shelter)
    return [
      name + ' · SlotForge Foundry rock cutting kit',
      '',
      'A rock cutting ' + fmt(g.length) + ' mm long' + round + ' and ' + fmt(g.clearance) + ' mm high at its lowest, ' + (g.relief ? 'its carved face standing out up to ' + fmt(g.relief) + ' mm' : 'its face of laid stone') + ', on a bank of earth at its foot.',
      '',
      'Parts, as they lie on the plate:',
      partLines(parts, sizes, fmt),
      '',
      'Printing',
      '- Every piece prints without supports, lying on its flat back, the rock up.',
      '',
      'Putting it together',
      '1. Stand the pieces along the stage, the bank to the road, each end to end with the next: the rock runs on across the joins.',
      '2. Glue them to the table or to a strip of card under them.',
      'Paint the rock grey and brown, a paler grey brushed over its edges; scatter earth and small stones on the bank.',
    ].join('\n');
  return [
    name + ' · SlotForge Foundry rock gallery kit',
    '',
    'A rock gallery ' + fmt(g.length) + ' mm long' + round + ' over a road ' + fmt(g.span) + ' mm wide, ' + fmt(g.clearance) + ' mm high under its roof: the rock face on one side' + (g.relief ? ', carved up to ' + fmt(g.relief) + ' mm deep' : '') + ', a row of pillars' + (g.arches ? ' and arches' : '') + ' open to the valley on the other.',
    '',
    'Parts, as they lie on the plate:',
    partLines(parts, sizes, fmt),
    '',
    'Printing',
    '- Every part prints without supports. The pillars and the rock face lie flat, their faces to the road up; the roof lies flat.',
    '',
    'Putting it together',
    '1. Stand the rock face along the far side of the track and the pillars along the near side, each run end to end with the next.',
    '2. Lay the roof on them, the rock side on the ledge along the rock face, the valley side on the pillars, ' + (g.top === 'rock' ? 'its low edge' : 'its kerb') + ' to the valley.',
    g.top === 'rock' ? 'Paint the rock and the roof grey and brown, a paler grey brushed over their edges, the pillars concrete grey; the moss on its ledges green.' : 'Paint the rock grey and brown, the pillars and the roof concrete grey; scatter loose stones and earth on the roof.',
  ].join('\n');
}
