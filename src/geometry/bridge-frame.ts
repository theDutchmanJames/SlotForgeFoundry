// The wooden and the riveted steel face of a long bridge: the same flat plates
// as its stone one (stone-fascia.ts), but open. An arch rib springs from leg to
// leg, posts stand on it under the road, and braces run between them. What
// lies further back is drawn lower, so everything stands up from the flat back
// and nothing hangs over.
import { chances } from './steelwork.ts';
import { rect } from './plain-shapes.ts';
import { barRing } from './lattice.ts';
import { plateOf, type Layer } from './plate-layers.ts';
import type { Tools } from './plain-kind.ts';
import type { Arch, FasciaPart, FasciaRun, FasciaSettings } from './stone-fascia.ts';
import type { CrossSection, Ring, Vec2 } from '../types.ts';

const { min, max, floor, hypot, round } = Math;
export type FrameStyle = 'wood' | 'iron';

export interface FrameSite {
  run: FasciaRun;
  t: FasciaSettings;
  style: FrameStyle;
  legs: { a: number; b: number; first: boolean; last: boolean }[];
  /** Where the plate of a leg begins above the arch before it. */
  seams: number[];
  arches: (Arch | null)[];
  /** The whole face, filled in. */
  face: CrossSection;
  /** A band along the road, from one height over its underside to another. */
  along: (a: number, b: number, u0?: number, u1?: number) => Ring;
  /** The top of the railing over the underside of the road. */
  crest: number;
}
/** How wide the members are, mm. */
export const frameWidths = (t: Pick<FasciaSettings, 'stones' | 'crown'>, style: FrameStyle) => {
  const k = t.stones / 100;
  return { post: max(2.4, (style === 'wood' ? 4.2 : 4.6) * k), brace: max(1.6, (style === 'wood' ? 2.6 : 2.2) * k), rib: min(max(3.6, 7.5 * k), max(3, t.crown - 2)), edge: max(1.8, 2.8 * k), panel: 30 * max(0.7, k) };
};

/** The beams of a wooden arch are straight, from post to post: its line with only those corners. */
export function straightened(q: Arch, panel: number): Arch {
  const P = q.line, at = [0];
  for (let i = 1; i < P.length; i++) at.push(at[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = at.at(-1)!, n = max(3, round(total / (panel * 1.5)));
  const line = Array.from({ length: n + 1 }, (_, j): Vec2 => {
    const s = (total * j) / n;
    let i = 1;
    while (i < P.length - 1 && at[i] < s) i++;
    const f = (s - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f];
  });
  return { ...q, line };
}

/** Where the posts stand between one leg and the next, both edges of the legs with them. */
export function frameNodes(a: number, b: number, arch: Arch | null, W: ReturnType<typeof frameWidths>, style: FrameStyle): number[] {
  if (style === 'wood' && arch && arch.line.length > 3) return [a, ...arch.line.slice(1, -1).map(([u]) => u).filter((u) => u > a + W.post * 2 && u < b - W.post * 2), b];
  const n = max(1, round((b - a) / W.panel));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/** The plates, from their outlines. */
export function framePlates(T: Tools, site: FrameSite, pieces: readonly { key: string; name: string; area: CrossSection }[]): FasciaPart[] {
  const { own, wasm } = T, { run, t, style, legs, seams, arches, along, crest, face } = site, { length: L, under, high } = run, W = frameWidths(t, style), wood = style === 'wood';
  const ccw = (r: Ring): Ring => (r.reduce((s, [x, y], i) => { const [p, q] = r[(i + 1) % r.length]; return s + x * q - p * y; }, 0) < 0 ? [...r].reverse() : r);
  const flat = (rings: Ring[]): CrossSection => { if (rings.length) return own(new wasm.CrossSection(rings.map(ccw), 'NonZero')); const s = own(new wasm.CrossSection([rect(0, 0, 1, 1)], 'NonZero')); return own(s.subtract(s)); };
  const and = (a: CrossSection, b: CrossSection) => own(a.intersect(b)), less = (a: CrossSection, b: CrossSection) => own(a.subtract(b)), both = (list: CrossSection[]) => own(wasm.CrossSection.union(list));
  /** The beam along the road: a little under it, to its top. */
  const beam: readonly [number, number] = [-2.6, high - 0.4], railing = crest - high;

  // ---- where the posts stand ----
  const holes = arches.flatMap((q) => (q ? [[...q.line, [q.to, -50], [q.from, -50]] as Ring] : [])), open = flat(holes), rib = less(own(open.offset(W.rib, 'Miter', 3)), open);
  /** The top of whatever lies under the road there: the rib, or the table. */
  const floorAt = (u: number): number => {
    for (const q of arches) if (q && u >= q.from && u <= q.to) { const i = max(1, q.line.findIndex(([x]) => x >= u)), [a, b] = [q.line[i - 1], q.line[i]]; return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0] || 1); }
    return 0;
  };
  const spans = legs.slice(1).map((q, i) => ({ a: legs[i].b, b: q.a, arch: arches[i] })), nodes = spans.map(({ a, b, arch }) => frameNodes(a, b, arch, W, style));
  const posts: Ring[] = [], braces: Ring[] = [], girts: Ring[] = [], plates: Ring[] = [], dots: { at: Vec2; on: 'beam' | 'rib' | 'post' | 'plate' | 'brace' }[] = [];
  const upright = (u: number, wide = W.post) => posts.push(rect(u - wide / 2, -5, u + wide / 2, under(u) + high));
  /** Braces in a bay with these heights at its two sides. */
  const bay = (u0: number, l0: number, h0: number, u1: number, l1: number, h1: number, way: number) => {
    if (t.brace === 'none' || u1 - u0 < 5 || max(h0 - l0, h1 - l1) < 7) return;
    const pairs: [Vec2, Vec2][] = [[[u0, l0], [u1, h1]], [[u0, h0], [u1, l1]]], used = t.brace === 'cross' ? pairs : [pairs[way > 0 ? 1 : 0]];
    for (const [p, q] of used) braces.push(barRing(p, q, W.brace));
    // Where two braces cross they are bolted, or riveted through a small plate.
    if (used.length === 2 && min(h0 - l0, h1 - l1) > 10) {
      const [[p, q], [r, s]] = pairs, d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]), f = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / (d || 1), c: Vec2 = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f], z = W.brace * 1.25;
      if (!wood) plates.push([[c[0] - z, c[1]], [c[0], c[1] - z], [c[0] + z, c[1]], [c[0], c[1] + z]]);
      dots.push({ at: c, on: wood ? 'brace' : 'plate' });
    }
  };
  /** A corner plate at a joint, riveted. */
  const gusset = (u: number, z: number, up: number) => {
    if (wood) { dots.push({ at: [u, z], on: up > 0 ? 'rib' : 'beam' }); return; }
    const g = W.post * 1.55, h = W.post * 1.35;
    plates.push([[u - g, z - up], [u + g, z - up], [u + g * 0.55, z + up * h], [u - g * 0.55, z + up * h]]);
    for (const s of [-1, 1]) dots.push({ at: [u + s * g * 0.62, z + up * 1.3], on: 'plate' });
  };
  spans.forEach(({ a, b }, i) => {
    const list = nodes[i], mid = (a + b) / 2;
    list.forEach((u, j) => {
      const inner = j > 0 && j < list.length - 1, roof = under(u) + beam[0], low = floorAt(u) + (floorAt(u) > 0 ? W.rib : 0);
      if (inner) { upright(u); if (roof - low > 9) { gusset(u, roof, -1); gusset(u, low, 1); } else if (wood) dots.push({ at: [u, floorAt(u) + W.rib / 2], on: 'rib' }); }
      if (j) { const v = list[j - 1], floor2 = floorAt(v) + (floorAt(v) > 0 ? W.rib * 0.6 : 0), here = floorAt(u) + (floorAt(u) > 0 ? W.rib * 0.6 : 0); bay(v, floor2, under(v) + beam[0], u, here, roof, (v + u) / 2 < mid ? 1 : -1); }
    });
  });
  // Level beams right through a wooden trestle, storey by storey.
  const storey = 38 * max(0.7, t.stones / 100);
  if (wood) for (let z = storey; z < max(under(0), under(L)); z += storey) girts.push(rect(-1, z - W.brace * 0.7, L + 1, z + W.brace * 0.7));
  // ---- the legs: two posts with braces between them ----
  legs.forEach((q, i) => {
    const l = q.first ? 0 : q.a, r = q.last ? L : q.b, top = under((l + r) / 2) + beam[0], n = max(1, round(top / ((r - l) * (wood ? 1.7 : 1.25)))), inner = W.post;
    posts.push(rect(l, -5, l + inner, max(0.1, under(l) + high)), rect(r - inner, -5, r, under(r) + high));
    if (seams[i] > l + 0.5) posts.push(rect(seams[i], -5, seams[i] + inner, under(seams[i]) + high));
    if (r - l < 3.2 * inner || top < 12) { if (top > 0) posts.push(rect(l, -5, r, min(top + 4, 9))); return; }
    for (let j = 0; j < n; j++) {
      const z0 = (top * j) / n, z1 = (top * (j + 1)) / n;
      bay(l + inner * 0.7, z0, z1, r - inner * 0.7, z0, z1, j & 1 ? 1 : -1);
      if (j) { (wood ? girts : posts).push(rect(l, z0 - W.brace * 0.75, r, z0 + W.brace * 0.75)); for (const u of [l + inner / 2, r - inner / 2]) dots.push({ at: [u, z0], on: 'post' }); }
    }
    // A sill, or a bed plate, at its foot.
    posts.push(rect(l, -1, r, wood ? 4.4 : 3));
  });
  // ---- the railing ----
  const rails: Ring[] = [];
  if (railing > 0 && railing < 4) rails.push(along(high - 1, crest));
  else if (railing >= 4) {
    const n = max(1, round(L / (14 * max(0.8, t.stones / 100)))), w = wood ? 2.4 : 1.8;
    for (let i = 0; i <= n; i++) { const u = w / 2 + ((L - w) * i) / n; rails.push([[u - w / 2, under(u) + high - 1], [u + w / 2, under(u) + high - 1], [u + w / 2, under(u) + crest - 0.4], [u - w / 2, under(u) + crest - 0.4]]); }
    rails.push(along(crest - 2, crest));
    if (railing >= 7) { const m = high + (railing - 2) / 2; rails.push(along(m - 0.8, m + 0.8)); }
  }

  // ---- how high each lies on the plate ----
  const body = and(flat([along(...beam)]), face), F = t.face, H = wood ? { brace: F, girt: F + 0.4, plate: F, post: F + 0.8, rib: F + 1.3, beam: F + 1.3, rail: F } : { brace: F, girt: F, plate: F + 0.6, post: F + 0.5, rib: F + 0.7, beam: F + 0.7, rail: F };
  const ribs = and(rib, flat(arches.flatMap((q) => (q ? [rect(q.from - W.rib * 2, max(0, q.spring - 1.5), q.to + W.rib * 2, 5000)] : [])))), region = { brace: flat(braces), girt: flat(girts), plate: flat(plates), post: flat(posts), rail: flat(rails), rib: ribs, beam: body };
  /** Lines of the grain, or nothing: along whatever way a piece of wood runs. */
  const grain: Ring[] = [];
  if (wood) {
    const line = (p: Vec2, q: Vec2, wide: number, seed: number) => {
      const c = chances(seed), l = hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n: Vec2 = [-d[1], d[0]], rows = max(1, floor(wide / 1.5));
      for (let i = 0; i < rows; i++) for (let s = 3 * c(); s < l; ) {
        const long = 7 + 16 * c(), off = ((i + 0.5) / rows - 0.5) * wide + 0.35 * (c() - 0.5), e = min(l, s + long), bend = 0.3 * (c() - 0.5), at = (x: number, y: number): Vec2 => [p[0] + d[0] * x + n[0] * y, p[1] + d[1] * x + n[1] * y];
        if (e - s > 2) grain.push([at(s, off - 0.2), at((s + e) / 2, off + bend - 0.24), at(e, off - 0.2), at(e, off + 0.2), at((s + e) / 2, off + bend + 0.24), at(s, off + 0.2)]);
        s = e + 2 + 4 * c();
      }
    };
    spans.forEach((_, i) => nodes[i].slice(1, -1).forEach((u, j) => line([u, 0], [u, under(u)], W.post - 0.8, i * 97 + j * 7 + 3)));
    legs.forEach((q, i) => { for (const u of [q.a + W.post / 2, q.b - W.post / 2]) line([u, 4], [u, under(u)], W.post - 0.8, i * 31 + round(u)); });
    arches.forEach((q, i) => q?.line.slice(1).forEach((b, j) => { const a = q.line[j], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, o: Vec2 = [(-(b[1] - a[1]) / l) * (W.rib / 2), ((b[0] - a[0]) / l) * (W.rib / 2)]; line([a[0] + o[0], a[1] + o[1]], [b[0] + o[0], b[1] + o[1]], W.rib - 1.2, i * 53 + j * 11 + 5); }));
    line([0, under(0) + (beam[0] + high - 3.6) / 2], [L, under(L) + (beam[0] + high - 3.6) / 2], max(1.6, high - 3.6 - beam[0] - 1), 77);
  }
  const grooves = flat(grain);
  /** The ends of the planks of the deck, along the top of the beam. */
  const planks: Ring[] = [];
  if (wood) { const n = max(1, round(L / 5.2)); for (let i = 0; i < n; i++) planks.push(along(high - 3.4 + 0.3 * ((i * 7) % 3) * 0.4, high - 0.4, (L * i) / n + 0.3, (L * (i + 1)) / n - 0.3)); }
  const deck = flat(planks);
  // Steel: rivets along the edges of the rib and the beam, and stiffeners over the posts.
  const rivetsOf: { at: Vec2; high: number }[] = [], edge = max(1.1, W.rib * 0.2), stiff: Ring[] = [];
  if (!wood) {
    const every = 4.2;
    for (const z of [beam[0] + edge / 2 + 0.05, beam[1] - edge / 2 - 0.05]) for (let u = 2.2; u < L - 1; u += every) rivetsOf.push({ at: [u, under(u) + z], high: H.beam + 0.8 + 0.4 });
    for (const q of arches) if (q) for (let i = 1, s = 0; i < q.line.length; i++) {
      const [a, b] = [q.line[i - 1], q.line[i]], l = hypot(b[0] - a[0], b[1] - a[1]);
      for (; s < l; s += every) { const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l, o: Vec2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; for (const m of [edge / 2 + 0.05, W.rib - edge / 2 - 0.05]) rivetsOf.push({ at: [x + o[0] * m, z + o[1] * m], high: H.rib + 0.8 + 0.4 }); }
      s -= l;
    }
    for (const list of nodes) for (const u of list) stiff.push([[u - 0.8, under(u) + beam[0]], [u + 0.8, under(u) + beam[0]], [u + 0.8, under(u) + beam[1]], [u - 0.8, under(u) + beam[1]]]);
  }
  for (const { at, on } of dots) rivetsOf.push({ at, high: H[on] + (on === 'beam' || on === 'rib' ? (wood ? 0.5 : 1.2) : 0.5) });

  return pieces.map(({ key, name, area }): FasciaPart => {
    const layers: Layer[] = [], base = (s: CrossSection, up: number) => { layers.push([s, up]); };
    /** Its own edge all round, so that a plate cut anywhere is whole: a second post beside the one across the cut. */
    const rim = less(area, own(area.offset(-W.edge, 'Miter', 3)));
    const mine = Object.fromEntries(Object.entries(region).map(([k, s]) => [k, and(s, area)])) as Record<keyof typeof region, CrossSection>;
    // The rim of the railing is its top rail and an end post; the rest of it is drawn where it belongs.
    const over = flat([along(high - 0.5, crest + 5, -5, L + 5)]), under2 = less(rim, over), above = and(less(area, own(area.offset(-(wood ? 2.2 : 1.8), 'Miter', 3))), over);
    const all = both([under2, above, ...Object.values(mine)]);
    // Slits too narrow to print are closed.
    base(and(own(own(all.offset(0.55, 'Miter', 2)).offset(-0.55, 'Miter', 2)), area), max(1, F - 0.8));
    const lay = (s: CrossSection, up: number) => {
      if (s.isEmpty()) return;
      if (!wood) return base(s, up);
      base(s, up - min(0.3, t.joint * 0.5));
      base(less(s, grooves), up);
    };
    base(mine.rail, H.rail);
    base(above, H.rail);
    lay(mine.brace, H.brace);
    lay(mine.girt, H.girt);
    if (wood) {
      lay(both([mine.post, under2]), H.post);
      lay(mine.rib, H.rib);
      lay(mine.beam, H.beam);
      base(and(deck, area), H.beam + 0.5);
    } else {
      // Flanges stand out, the web between them lies back.
      for (const [s, up, wide] of [[both([mine.post, under2]), H.post, min(1.2, W.post * 0.27)], [mine.rib, H.rib, edge], [mine.beam, H.beam, edge]] as const) { base(s, up); if (!s.isEmpty()) base(less(s, own(s.offset(-wide, 'Miter', 3))), up + 0.8); }
      base(mine.plate, H.plate);
      base(and(and(flat(stiff), mine.beam), area), H.beam + 0.8);
    }
    // Bolts and rivets, only where they lie wholly on something.
    const b = area.bounds(), r = wood ? 0.95 : 0.6, solidOf = own(all.offset(-r - 0.1, 'Miter', 2)), near = rivetsOf.filter(({ at: [u, z] }) => u > b.min[0] && u < b.max[0] && z > b.min[1] && z < b.max[1]);
    for (const up of new Set(near.map((q) => q.high))) {
      const pins = near.filter((q) => q.high === up).map(({ at: [u, z] }): Ring => Array.from({ length: 10 }, (_, i): Vec2 => [u + r * Math.cos((i * Math.PI) / 5), z + r * Math.sin((i * Math.PI) / 5)]));
      const on = own(flat(pins).intersect(all)).decompose().map((s) => own(s)).filter((s) => s.area() > 2.6 * r * r && own(s.intersect(solidOf)).area() > 0);
      if (on.length) base(both(on), up);
    }
    return { key, name, solid: plateOf(wasm, own, layers) };
  });
}
