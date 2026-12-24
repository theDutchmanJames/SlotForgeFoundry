// Lattice frames that look built: heavy posts at the corners, light bars
// across them in tiers, thin braces between and a plate where they meet. A
// panel is drawn flat, wider at its foot if the stand spreads: u along it
// (its middle at 0), v up it. Its heavy members are as thick as the panel;
// the light ones lie in its inner face, which prints on the plate, so the
// posts stand proud on the outside and nothing hangs in the air.

import type { KitShapes } from './kit-shapes.ts';
import type { CrossSection, Own, Ring, Vec2, Wasm } from '../types.ts';

/** How a braced frame is filled. 'classic' is the kit's first: one tall X between posts, all as thick. */
export const LATTICES = Object.freeze([
  ['classic', 'Tall crosses'],
  ['cross', 'Crosses in tiers'],
  ['zigzag', 'Zigzag'],
  ['single', 'Single diagonals'],
  ['k', 'K-braces'],
  ['diamond', 'Diamonds'],
  ['arch', 'Arched brackets'],
] as const);
export type LatticeStyle = (typeof LATTICES)[number][0];
export const isLattice = (v: unknown): v is LatticeStyle => LATTICES.some(([id]) => id === v);

/** The sizes of a panel's members, mm: a corner post, the chords at foot and top, a bar between tiers, a brace, a joint's plate. */
export interface LatticeSizes {
  post: number;
  chord: number;
  bar: number;
  brace: number;
  plate: number;
}

const between = (a: Vec2, c: Vec2, t: number): Vec2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];

/** The braces of one cell, from corner to corner [bottom left, bottom right, top right, top left], as lines; `k` counts cells, for a zigzag. */
export function braceLines(style: LatticeStyle, [bl, br, tr, tl]: readonly [Vec2, Vec2, Vec2, Vec2], k: number): [Vec2, Vec2][] {
  switch (style) {
    case 'zigzag':
      return k % 2 ? [[br, tl]] : [[bl, tr]];
    case 'single':
      return [[bl, tr]];
    case 'k': {
      const top = between(tl, tr, 0.5);
      return [[bl, top], [br, top]];
    }
    case 'diamond': {
      const m = [between(bl, br, 0.5), between(br, tr, 0.5), between(tr, tl, 0.5), between(tl, bl, 0.5)];
      return m.map((p, i): [Vec2, Vec2] => [p, m[(i + 1) % 4]]);
    }
    case 'arch':
      return [];
    default:
      return [[bl, tr], [br, tl]];
  }
}

/** A line as wide as `wide`, as an outline. */
export function barRing(a: Vec2, c: Vec2, wide: number): Ring {
  const d = [c[0] - a[0], c[1] - a[1]],
    l = Math.hypot(d[0], d[1]),
    n = [(-d[1] / l) * (wide / 2), (d[0] / l) * (wide / 2)];
  return [[a[0] - n[0], a[1] - n[1]], [c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]];
}

/** What is left of a cell under an arch: brackets curving from the posts to the bar above. */
export function archBracket([bl, br, tr, tl]: readonly [Vec2, Vec2, Vec2, Vec2], wide: number): Ring[] {
  const reach = Math.min((tr[0] - tl[0]) / 2, (tl[1] - bl[1]) * 0.85) - wide / 2;
  if (reach < wide) return [];
  // A quarter ring in each top corner, a band that follows it.
  const quarter = (corner: Vec2, side: number): Ring => {
    const at = (r: number, t: number): Vec2 => [corner[0] + side * (reach - r * Math.cos(t)), corner[1] - reach + r * Math.sin(t)];
    const N = 12,
      out: Ring = [],
      back: Ring = [];
    for (let i = 0; i <= N; i++) {
      const t = ((Math.PI / 2) * i) / N;
      out.push(at(reach + wide / 2, t));
      back.unshift(at(reach - wide / 2, t));
    }
    return [...out, ...back];
  };
  void br;
  return [quarter(tl, 1), quarter(tr, -1)];
}

/**
 * A panel `high` up its slope, `low` wide at its foot and `top` at its top:
 * its heavy members (posts and chords, with the tabs) and its light ones
 * (bars, braces and plates), as outlines. `tabs`: where along the top and
 * the foot a tab stands, and its size.
 */
export function latticePanel(wasm: Wasm, own: Own, poly: KitShapes['poly'], style: LatticeStyle, { low, top, high }: { low: number; top: number; high: number }, S: LatticeSizes, tab: { top: number[]; foot: number[]; wide: number; high: number } | null): { heavy: CrossSection; light: CrossSection } {
  const half = (v: number) => (low + ((top - low) * v) / high) / 2;
  const heavy: CrossSection[] = [],
    light: CrossSection[] = [];
  const post = Math.min(S.post, top / 4),
    chord = Math.min(S.chord, high / 5);
  for (const s of [-1, 1]) heavy.push(poly([[s * half(0), 0], [s * half(high), high], [s * (half(high) - post), high], [s * (half(0) - post), 0]]));
  heavy.push(poly([[-half(0), 0], [half(0), 0], [half(chord), chord], [-half(chord), chord]]));
  heavy.push(poly([[-half(high - chord), high - chord], [half(high - chord), high - chord], [half(high), high], [-half(high), high]]));
  // Cells near to square: bays across a wide panel, tiers up a high one. Arches keep one tier: a bracket under the top.
  const wide = (low + top) / 2 - post,
    tall = high - chord;
  const bays = Math.max(1, Math.round(wide / (style === 'arch' ? Math.max(tall, 45) : Math.min(Math.max(tall, 24), 60))));
  const tiers = style === 'arch' ? 1 : Math.max(1, Math.round(tall / ((wide / bays) * (style === 'k' ? 0.8 : 0.72))));
  // The middle lines the braces meet on: of the posts, the bars and the chords.
  const vAt = (k: number) => chord / 2 + (k * (high - chord)) / tiers;
  const uAt = (i: number, v: number) => (half(v) - post / 2) * ((2 * i) / bays - 1);
  for (let i = 1; i < bays; i++) (style === 'arch' ? heavy : light).push(poly(barRing([uAt(i, 0), 0], [uAt(i, high), high], style === 'arch' ? post : S.bar)));
  for (let k = 1; k < tiers; k++) light.push(poly(barRing([uAt(0, vAt(k)), vAt(k)], [uAt(bays, vAt(k)), vAt(k)], S.bar)));
  const plates = new Map<string, Vec2>();
  for (let k = 0; k < tiers; k++)
    for (let i = 0; i < bays; i++) {
      const [v0, v1] = [vAt(k), vAt(k + 1)];
      const cell = [[uAt(i, v0), v0], [uAt(i + 1, v0), v0], [uAt(i + 1, v1), v1], [uAt(i, v1), v1]] as [Vec2, Vec2, Vec2, Vec2];
      if (style === 'arch') {
        for (const ring of archBracket([cell[0], cell[1], cell[2], cell[3]], S.bar * 1.3)) light.push(poly(ring));
        continue;
      }
      // Mirrored either side of the middle, so a zigzag of two bays makes a W.
      for (const [a, c] of braceLines(style, cell, style === 'zigzag' ? k + i : 0)) {
        light.push(poly(barRing(a, c, S.brace)));
        for (const p of [a, c]) plates.set(p.map((x) => x.toFixed(1)).join(), p);
      }
    }
  // A plate where braces meet: eight-sided, within the panel.
  for (const p of plates.values()) {
    const r = S.plate / 2;
    light.push(poly(Array.from({ length: 8 }, (_, i): Vec2 => [p[0] + r * Math.cos(((i + 0.5) * Math.PI) / 4), p[1] + r * Math.sin(((i + 0.5) * Math.PI) / 4)])));
  }
  const inside = poly([[-half(0), 0], [half(0), 0], [half(high), high], [-half(high), high]]);
  const lights = light.length ? own(own(wasm.CrossSection.union(light)).intersect(inside)) : own(new wasm.CrossSection([]));
  if (tab) {
    for (const u of tab.top) heavy.push(poly([[u - tab.wide / 2, high - 0.01], [u + tab.wide / 2, high - 0.01], [u + tab.wide / 2, high + tab.high], [u - tab.wide / 2, high + tab.high]]));
    for (const u of tab.foot) heavy.push(poly([[u - tab.wide / 2, -tab.high], [u + tab.wide / 2, -tab.high], [u + tab.wide / 2, 0.01], [u - tab.wide / 2, 0.01]]));
  }
  return { heavy: own(wasm.CrossSection.union(heavy)), light: lights };
}
