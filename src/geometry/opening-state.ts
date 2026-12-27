// The state of a window or a door of an empty building: boarded up with rough
// planks, bricked up, or its panes broken. A wall prints outside face up, so
// whatever fills an opening is a column from the inside face of the wall up:
// planks reach through the whole wall, with a dark sheet (and what is left of
// the window) at the back of the gaps between them. A broken window is an
// insert of its own, as a set-back window is, its glass on the plate.
import type { CrossSection, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';
import { ACCENT_MARK, painted, tagged, wallJoints } from './building-texture.ts';
import type { TextureSettings } from './building-texture.ts';
import { checkOpeningShape, outlineOf, riseOf, SASH, sashDepth, sashLayers, TRIM } from './opening-shapes.ts';
import type { Opening } from './opening-shapes.ts';
import { band, boundsOf, clipRing, ngon, rect, seeded } from './textures/pattern.ts';
import { isLaid } from './textures/registry.ts';
import { detailScale } from './thickness.ts';

export const OPENING_STATES = Object.freeze([
  ['none', 'As new'],
  ['boarded', 'Boarded up'],
  ['bricked', 'Bricked up'],
  ['broken', 'Broken panes'],
] as const);
/** What a bricked-up opening is filled with. */
export const STATE_FILLS = Object.freeze([
  ['wall', 'Like the wall'],
  ['brick', 'Bricks'],
  ['block', 'Concrete blocks'],
] as const);
/** The number that varies the damage: another one, another pattern of it. */
export const PATTERN_LIMITS = Object.freeze([1, 99] as const);

/** The settings of an opening's state; none of them there when it is as new. */
export interface OpeningState {
  state?: string;
  statePattern?: number;
  stateFill?: string;
}
type Stated = Opening & OpeningState & { counter?: boolean; flap?: boolean; swing?: boolean; awning?: number };

/** The window a broken one is made as: its own kind, or steel with small panes when it had none. */
const windowOf = <T extends Stated>(o: T): T => (o.sash ? o : { ...o, sash: 'industrial' });
/** What an opening has as a part of its own: a set-back window, a flat frame round it, or nothing. */
export function insertOf(o: Pick<Stated, 'state' | 'sash' | 'frame' | 'type' | 'shut'>): 'sash' | 'frame' | null {
  if (o.state === 'broken' && o.type === 'window') return 'sash';
  // Behind closed shutters no window is made; its frame is a moulding round them.
  if (o.state === 'boarded' || o.state === 'bricked' || o.shut) return null;
  return o.sash ? 'sash' : o.frame ? 'frame' : null;
}
/** Whether an opening's frame is a moulding, one with the wall. */
export const hasSurround = (o: Pick<Stated, 'state' | 'sash' | 'frame' | 'type' | 'shut'>) => !!o.frame && insertOf(o) !== 'frame';

/** Checks an opening's state and takes away what it does not use, so an opening as new is saved as it always was. */
// any: an opening from saved building data, its other settings checked already.
export function checkOpeningState(o: any, name: string) {
  const state = o.state ?? 'none';
  if (!OPENING_STATES.some(([id]) => id === state)) throw Error(name + ': choose its state from the list: as new, boarded up, bricked up or broken panes.');
  const pattern = o.statePattern ?? 1, fill = o.stateFill ?? 'wall';
  if (!Number.isInteger(pattern) || pattern < PATTERN_LIMITS[0] || pattern > PATTERN_LIMITS[1]) throw Error(name + ': the pattern of its damage is a whole number from ' + PATTERN_LIMITS.join(' to ') + '.');
  if (!STATE_FILLS.some(([id]) => id === fill)) throw Error(name + ': fill it with the pattern of the wall, bricks or concrete blocks.');
  for (const key of ['state', 'statePattern', 'stateFill']) delete o[key];
  if (state === 'none') return;
  if (o.counter || o.flap) throw Error(name + ' has a counter or a flap: take them off before you board it up, brick it up or break its panes.');
  if (o.swing) throw Error(name + ' has a door that swings: let the door stand still first.');
  if (state === 'broken') {
    if (o.type === 'door' && !['glazed', 'fanlight', 'small'].includes(o.leaf)) throw Error(name + ' has no glass to break: choose a door with glass in it, or board the doorway up.');
    // The panes of the window it is made as have to be large enough.
    if (o.type === 'window' && !o.sash) checkOpeningShape(windowOf(o), name);
  }
  o.state = state;
  if (pattern !== 1) o.statePattern = pattern;
  if (state === 'bricked' && fill !== 'wall') o.stateFill = fill;
}

/** A random source of an opening's own: the same for the same opening, another for its neighbour. */
const sourceOf = (o: Stated, u: number, z0: number) => seeded(Math.imul(o.statePattern ?? 1, 7919) + Math.imul(Math.round(u * 4), 613) + Math.imul(Math.round(z0 * 4), 89) + o.type.length);
const accent = (own: Own, solid: Manifold, kind: string) => tagged(own, solid, kind, ACCENT_MARK);

/** Places a cross-section of the wall's plane between two depths, out from its face. */
type Place = (section: CrossSection, n0: number, n1: number) => Manifold;
export interface StatePlace {
  /** Its middle along the wall and its foot. */
  u: number;
  z0: number;
  wall: number;
  /** A frame's width. */
  k: number;
  /** How far a frame may reach towards what is next to it. */
  room: number;
  place: Place;
}

const union = (wasm: Wasm, own: Own, list: CrossSection[]) => own(wasm.CrossSection.union(list));
const drawn = (wasm: Wasm, own: Own, rings: Ring[]) => own(new wasm.CrossSection(rings, 'Positive'));
// Half the width of an opening between two heights over its foot.
function halfWidth(outline: Ring, w: number, a: number, b: number) {
  const cut = clipRing(outline, [-w, a, w, Math.max(b, a + 0.1)]);
  return cut.length ? Math.max(...cut.map((p) => Math.abs(p[0]))) : 0;
}

/**
 * Rough planks nailed across an opening: a few of them, uneven, with gaps, one
 * broken off, perhaps one nailed over the rest at a slant. What is in the
 * opening shows in the gaps, dark behind it. Solids to add to the wall, then
 * what to cut from it.
 */
export function boardedUp(wasm: Wasm, own: Own, o: Stated, { u, z0, wall: t, k, room, place }: StatePlace): { add: Manifold[]; cut: Manifold[]; on: Manifold[] } {
  const ds = detailScale(), random = sourceOf(o, u, z0);
  const w = o.width, h = o.shape === 'round' ? o.width : o.height, kf = o.frame ? k : 0;
  const outline = outlineOf({ ...o, height: h });
  const at = (r: Ring): Ring => r.map(([a, b]): Vec2 => [u + a, z0 + b]);
  const add: Manifold[] = [], cut: Manifold[] = [], on: Manifold[] = [];
  // At the back of the gaps: a dark sheet, and the window in it.
  const hole = own(drawn(wasm, own, [at(outline)]).offset(0.1, 'Miter', 2, 64));
  add.push(accent(own, place(hole, -t, -t + Math.min(0.8, t * 0.4)), 'behind'));
  if (o.type === 'window' && (o.sash || o.frame) && panesFit(o)) for (const l of sashLayers(wasm, own, windowOf(o), { u, z0, wall: t })) add.push(painted(own, place(l.section, -t, -t + l.high), 'trim'));
  // How far a plank reaches past the opening: over its frame or on to the wall, clear of what stands beside it.
  const free = o.awning ? 0.3 : o.jambs ? kf : o.shutters ? kf + TRIM.gap - 0.3 : Math.min(kf + 2.4 * ds, room);
  const over = o.awning ? 0 : o.lintel ? (o.shape === 'square' ? kf + 0.15 : 0) : Math.min(kf + 1.4 * ds, room),
    under = o.type === 'door' ? -0.4 * ds : o.ledge ? kf + 0.15 : Math.min(kf + 0.8 * ds, room);
  const lo = -under, hi = h + (o.shape === 'square' ? over : Math.min(over, 0.8 * ds));
  const gap = Math.max(0.6, 0.7 * ds);
  const n = Math.max(2, Math.round((hi - lo) / (5.6 * ds + gap)));
  const pitch = (hi - lo) / n;
  // The lines between the planks: each a little off level, so a plank is wider at one end and none runs into the next.
  const wide = w / 2 + free;
  const lines = Array.from({ length: n + 1 }, (_, i) => ({
    z: lo + pitch * i + (i && i < n ? (random() - 0.5) * pitch * 0.24 : 0),
    s: i && i < n ? ((random() - 0.5) * pitch * 0.42) / wide : 0,
    gap: i && i < n ? gap * (1 + (random() < 0.3 ? 1.1 : random() * 0.5)) : 0,
  }));
  const gone = n > 2 ? 1 + Math.floor(random() * (n - 1)) : -1;
  const face = (hasSurround(o) ? TRIM.out : 0) + 0.75 * ds;
  // Wide openings: two lengths of board, meeting on an upright post behind them.
  const halves = w > 52 * ds;
  if (halves) add.push(accent(own, place(own(drawn(wasm, own, [at(rect(-1.6 * ds, -1, 1.6 * ds, h + 1))]).intersect(hole)), -t, -0.3 * ds), 'olddark'));
  // Round an arch with a lintel the planks stop at the stones.
  const within = o.lintel && o.shape !== 'square' ? own(own(hole.offset(kf, 'Round', 2, 64)).add(drawn(wasm, own, [at(rect(-w - free, -h, w + free, o.shape === 'round' ? h / 2 : h - riseOf(o.shape, w)))]))) : null;
  const planks: { ring: Ring; top: number; ends: boolean[] }[] = [];
  for (let i = 0; i < n; i++) {
    const a = lines[i], b = lines[i + 1];
    const reach = Math.min(wide, halfWidth(outline, w, Math.max(0, a.z), Math.min(h, b.z)) + free);
    if (reach < 1.5 * ds) continue;
    const joint = halves ? (random() - 0.5) * 1.6 * ds : null;
    const spans: [number, number, boolean, boolean][] = joint == null ? [[-reach, reach, true, true]] : [[-reach, joint - 0.35, true, false], [joint + 0.35, reach, false, true]];
    const lost = i === gone ? Math.floor(random() * spans.length) : -1;
    spans.forEach(([x0, x1, l, r], j) => {
      // Each end sawn off roughly, not quite in line with the next.
      const back = Math.min(free * 0.7, 1.5 * ds);
      let e0 = x0 + (l ? random() * back : 0), e1 = x1 - (r ? random() * back : 0);
      const skew = () => (random() - 0.5) * 0.7 * ds;
      const top = face + random() * 0.4 * ds;
      const z = (line: { z: number; s: number; gap: number }, x: number, side: number) => line.z + line.s * x + (side * line.gap) / 2;
      const low = (x: number) => z(a, x, 1), high = (x: number) => z(b, x, -1);
      if (j === lost) {
        // Broken off: a stump of it at one end, its break in splinters.
        const long = (e1 - e0) * (0.22 + random() * 0.18), left = l && (!r || random() < 0.5);
        const x = left ? e0 + long : e1 - long, way = left ? 1 : -1;
        const teeth = Array.from({ length: 5 }, (_, q): Vec2 => {
          const f = (q + 0.5) / 5, xx = x + way * (q % 2 ? 1.1 : -0.7) * ds * (0.6 + random() * 0.7);
          return [xx, low(xx) + (high(xx) - low(xx)) * f];
        });
        const end = left ? e0 : e1;
        const ring: Ring = left ? [[end, low(end)], [x, low(x)], ...teeth, [x, high(x)], [end, high(end)]] : [[end, high(end)], [x, high(x)], ...[...teeth].reverse(), [x, low(x)], [end, low(end)]];
        planks.push({ ring, top, ends: [left, !left] });
        return;
      }
      const p = skew(), q = skew();
      e0 = Math.min(e0, e1 - 1);
      planks.push({ ring: [[e0 + Math.max(0, p), low(e0)], [e1 - Math.max(0, q), low(e1)], [e1 + Math.min(0, q), high(e1)], [e0 - Math.min(0, p), high(e0)]], top, ends: [l, r] });
    });
  }
  // One more nailed over the rest at a slant.
  let slant: CrossSection | null = null;
  if (!halves && w >= 16 * ds && h >= 18 * ds && random() < 0.45) {
    const up = random() < 0.5 ? 1 : -1, x = Math.max(w * 0.36, w / 2 - 3 * ds), z = Math.min(h * 0.3, 0.45 * w);
    planks.push({ ring: band([-x, h / 2 - up * z], [x, h / 2 + up * z], 4.6 * ds), top: face + 1.15 * ds, ends: [true, true] });
    slant = drawn(wasm, own, [at(planks.at(-1)!.ring)]);
  }
  planks.forEach(({ ring, top, ends }, i) => {
    let plank = drawn(wasm, own, [at(ring)]);
    if (within) plank = own(plank.intersect(within));
    if (plank.isEmpty()) return;
    add.push(accent(own, place(plank, -t, top), i % 3 === 1 ? 'oldboard2' : 'oldboard'));
    // Its grain, and the nails at its ends.
    const [x0, y0, x1, y1] = boundsOf(ring), slope = i < n && ring.length === 4 ? (ring[1][1] - ring[0][1]) / Math.max(1, ring[1][0] - ring[0][0]) : 0;
    const high = y1 - y0, mid = (x: number) => (ring[0][1] + ring[ring.length - 1][1]) / 2 + slope * (x - x0);
    // Nothing is cut or nailed under the slanting one: it would leave a hollow in the print.
    const bare = slant && i < planks.length - 1 ? own(plank.subtract(slant)) : plank;
    const inside = own(bare.offset(-0.8, 'Miter', 2));
    const nail = Math.max(0.45, 0.42 * ds), heads: Ring[] = [];
    ends.forEach((there, e) => {
      if (!there) return;
      const x = e ? x1 - 1.7 * ds : x0 + 1.7 * ds;
      for (const f of high > 3.6 ? [-0.22, 0.22] : [0]) heads.push(ngon([x, mid(x) + f * Math.min(high, 5.6 * ds) + (random() - 0.5) * 0.4 * ds], nail, 6));
    });
    const m = heads.length ? own(own(new wasm.CrossSection(heads.map(at), 'NonZero')).intersect(own(bare.offset(-0.1, 'Miter', 2)))) : null;
    if (m && !m.isEmpty()) on.push(accent(own, place(m, top - 0.1, top + 0.3), 'olddark'));
    if (!inside.isEmpty() && high > 3) {
      const grain: Ring[] = [];
      for (const f of [-0.24, 0.02, 0.27]) {
        const from = x0 + (x1 - x0) * random() * 0.35, to = from + (x1 - x0) * (0.3 + random() * 0.45), y = f * Math.min(high, 5.6 * ds) + (random() - 0.5) * 0.3 * ds;
        grain.push(band([from, mid(from) + y], [to, mid(to) + y + (random() - 0.5) * 0.3 * ds], 0.42));
      }
      let g = own(own(new wasm.CrossSection(grain.map(at), 'NonZero')).intersect(inside));
      // Not under a nail: its head would bridge the groove.
      if (m && !m.isEmpty()) g = own(g.subtract(own(m.offset(0.15, 'Miter', 2))));
      if (!g.isEmpty()) cut.push(accent(own, place(g, top - 0.3, top + 0.05), 'olddark'));
    }
  });
  return { add, cut, on };
}

const panesFit = (o: Stated) => {
  try {
    checkOpeningShape(windowOf(o), '');
    return true;
  } catch {
    return false;
  }
};

/** The wall an opening is in, as its texture is laid: its frame [start, along, inward], its floor, its finish. */
export interface FillWall {
  start: Vec2;
  dir: Vec2;
  inward: Vec2;
  floor: number;
  kind: string;
  id: string;
  settings: TextureSettings;
}
const FILL_LAID = new Set(['brick', 'block', 'stone', 'ashlar', 'glazed']);
/** The pattern an opening is filled with: the wall's own when that is laid in mortar, else bricks. */
export const fillOf = (o: OpeningState, wall: string) => (o.stateFill === 'brick' || o.stateFill === 'block' ? o.stateFill : FILL_LAID.has(wall) || isLaid(wall) ? wall : 'brick');
/** An opening filled in: a panel set back a little from the face, laid in the pattern of the wall, or in bricks or blocks. */
export function brickedUp(wasm: Wasm, own: Own, o: Stated, { u, z0, wall: t, place }: StatePlace, on: FillWall): Manifold {
  const ds = detailScale(), h = o.shape === 'round' ? o.width : o.height;
  const back = Math.min(0.9 * ds, t * 0.3), kind = fillOf(o, on.kind), same = kind === on.kind;
  const at = (r: Ring): Ring => r.map(([a, b]): Vec2 => [u + a, z0 + b]);
  // A hair into the wall round it, so the two are one body.
  const hole = own(drawn(wasm, own, [at(outlineOf({ ...o, height: h }))]).offset(0.1, 'Miter', 2, 64));
  let panel = place(hole, -t, -back);
  if (!same) panel = accent(own, panel, kind === 'block' ? 'fillblock' : 'fillbrick');
  // Laid by another hand than the wall: the courses in line with it, the bricks less even.
  const aside = 12, deep = Math.min(on.settings.textureDepth || 0.5, (t - back) / 2);
  const start: Vec2 = [on.start[0] + on.inward[0] * back + on.dir[0] * (u - o.width / 2 - aside), on.start[1] + on.inward[1] * back + on.dir[1] * (u - o.width / 2 - aside)];
  const settings: TextureSettings = { ...on.settings, wear: 0, textureDepth: deep, textureRelief: Math.min(Math.max(on.settings.textureRelief ?? 0, 0.3), (t - back - deep) / 2) };
  const joints = wallJoints(wasm, own, on.id, { length: o.width + 2 * aside, bottom: on.floor, top: z0 + h + 2, frame: { a: start, dir: on.dir, inward: on.inward }, thick: t - back }, [], settings, kind);
  if (!joints) return panel;
  const cut = own(joints.intersect(place(hole, -t, 1)));
  if (cut.isEmpty()) return panel;
  // In the wall's own pattern the joints are the wall's; in another they keep a colour of their own.
  return own(panel.subtract(same ? cut : accent(own, cut, 'fillmortar')));
}

// A hole broken in a pane: its edge zigzags between the frame and the middle, `most` how far out its points reach.
function breakIn(pane: Ring, random: () => number, most: number): Ring {
  const [x0, y0, x1, y1] = boundsOf(pane);
  const c: Vec2 = [x0 + (x1 - x0) * (0.35 + random() * 0.3), y0 + (y1 - y0) * (0.35 + random() * 0.3)];
  // How far the pane's edge is from there, that way.
  const edge = (a: number) => {
    let best = Infinity;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    pane.forEach((p, i) => {
      const q = pane[(i + 1) % pane.length], ex = q[0] - p[0], ey = q[1] - p[1], det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-9) return;
      const s = ((p[0] - c[0]) * ey - (p[1] - c[1]) * ex) / det, v = ((p[0] - c[0]) * dy - (p[1] - c[1]) * dx) / det;
      if (s > 0 && v >= -1e-6 && v <= 1 + 1e-6) best = Math.min(best, s);
    });
    return Number.isFinite(best) ? best : Math.min(x1 - x0, y1 - y0) / 2;
  };
  const n = 2 * (5 + Math.floor(random() * 3)), turn = random() * Math.PI;
  return Array.from({ length: n }, (_, i): Vec2 => {
    const a = turn + (2 * Math.PI * (i + (random() - 0.5) * 0.5)) / n, r = edge(a) * (i % 2 ? 0.3 + random() * 0.4 : most * (0.8 + random() * 0.35));
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  });
}
// The glass left in one pane, a hair into the bars round it: none, points of it round the edge, or all of it, starred. Lines are cracks to cut in it.
function glassLeft(wasm: Wasm, own: Own, pane: CrossSection, random: () => number): { glass: CrossSection; cracks: Ring[] } | null {
  const rings = pane.toPolygons() as Ring[], ring = rings.sort((a, b) => b.length - a.length)[0];
  const how = random();
  if (!ring || how < 0.26) return null;
  const grown = own(pane.offset(0.12, 'Miter', 2));
  const [x0, y0, x1, y1] = boundsOf(ring), small = Math.min(x1 - x0, y1 - y0);
  if (how > 0.8 && small > 3) {
    // Whole, with a hole a stone went through and cracks running out from it.
    const c: Vec2 = [x0 + (x1 - x0) * (0.3 + random() * 0.4), y0 + (y1 - y0) * (0.3 + random() * 0.4)], r = Math.max(0.5, small * 0.09);
    const star = Array.from({ length: 10 }, (_, i): Vec2 => [c[0] + r * (i % 2 ? 0.7 : 1.7) * Math.cos((i * Math.PI) / 5 + how), c[1] + r * (i % 2 ? 0.7 : 1.7) * Math.sin((i * Math.PI) / 5 + how)]);
    const cracks = Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3 + random() * 0.8, far = small * (0.5 + random() * 0.6);
      return band([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], [c[0] + far * Math.cos(a + 0.12), c[1] + far * Math.sin(a + 0.12)], 0.4);
    });
    return { glass: own(grown.subtract(drawn(wasm, own, [star]))), cracks };
  }
  const hole = own(new wasm.CrossSection([breakIn(ring, random, how < 0.55 ? 1.25 : 0.95)], 'NonZero'));
  // No point of it narrower than a nozzle lays: what is too fine broke off.
  const left = own(own(own(grown.subtract(hole)).offset(-0.42, 'Miter', 3)).offset(0.42, 'Miter', 3));
  return left.isEmpty() ? null : { glass: left, cracks: [] };
}
const glassDeep = (deep: number) => Math.min(0.5, deep * 0.4);

/**
 * A window with its panes broken, as the insert it is made of: bars broken
 * away here and there, one hanging loose, jagged glass left in some panes.
 * All of it stands on its back, so it prints flat.
 */
export function brokenWindow(wasm: Wasm, own: Own, o: Stated, { u, z0, wall, place }: StatePlace): Manifold {
  const { Manifold, CrossSection } = wasm;
  const w = windowOf(o), random = sourceOf(o, u, z0 + 7), deep = sashDepth(wall), ds = detailScale();
  const layers = sashLayers(wasm, own, w, { u, z0, wall });
  const h = o.shape === 'round' ? o.width : o.height;
  const outer = own(drawn(wasm, own, [outlineOf({ ...o, height: h }).map(([a, b]): Vec2 => [u + a, z0 + b])]).offset(-SASH.play, 'Miter', 2, 64));
  const clear = own(outer.subtract(union(wasm, own, layers.map((l) => l.section))));
  const panes = clear.decompose().map(own).filter((p) => p.area() > 1);
  // Between two panes side by side runs a bar: where a few of them broke.
  const bars: { at: Vec2; along: Vec2; wide: number }[] = [];
  const box = panes.map((p) => p.bounds());
  box.forEach((a, i) =>
    box.slice(i + 1).forEach((b) => {
      for (const [x, y] of [[0, 1], [1, 0]] as const) {
        const [l, r] = a.min[x] < b.min[x] ? [a, b] : [b, a], wide = r.min[x] - l.max[x];
        const y0 = Math.max(a.min[y], b.min[y]), y1 = Math.min(a.max[y], b.max[y]);
        // Next to each other, with a bar between them: not the rails of a sash or a post.
        if (wide < 0.3 || wide > Math.max(1.4, SASH.bar * 1.5) || y1 - y0 < 1.5) continue;
        const f = y0 + (y1 - y0) * (0.3 + random() * 0.4), q = (l.max[x] + r.min[x]) / 2;
        bars.push({ at: x ? [f, q] : [q, f], along: x ? [1, 0] : [0, 1], wide });
      }
    }),
  );
  const breaks: Ring[] = [], loose: Ring[] = [];
  const many = Math.min(bars.length, bars.length > 11 ? 4 : bars.length > 4 ? 3 : bars.length > 1 ? 1 : 0);
  for (let i = 0; i < many; i++) {
    const [b] = bars.splice(Math.floor(random() * bars.length), 1), r = (0.9 + random() * 0.8) * ds + b.wide / 2;
    breaks.push(Array.from({ length: 9 }, (_, q): Vec2 => [b.at[0] + r * (q % 2 ? 0.72 : 1.1) * Math.cos((q * 2 * Math.PI) / 9 + i), b.at[1] + r * (q % 2 ? 0.72 : 1.1) * Math.sin((q * 2 * Math.PI) / 9 + i)]));
    // Its end bent out of line, still hanging on.
    if (i < 2) {
      const side = random() < 0.5 ? 1 : -1, a = Math.atan2(b.along[1] * side, b.along[0] * side), from = r + 0.6 * ds, foot: Vec2 = [b.at[0] + Math.cos(a) * from, b.at[1] + Math.sin(a) * from], bend = a + Math.PI + (random() < 0.5 ? 0.55 : -0.55);
      loose.push(band(foot, [foot[0] + Math.cos(bend) * (r * 1.4 + 1.2 * ds), foot[1] + Math.sin(bend) * (r * 1.4 + 1.2 * ds)], b.wide));
    }
  }
  const gap = breaks.length ? own(new CrossSection(breaks, 'NonZero')) : null;
  const solids: Manifold[] = [];
  layers.forEach((l, i) => {
    const section = gap && i ? own(l.section.subtract(gap)) : l.section;
    if (!section.isEmpty()) solids.push(place(section, -wall, -wall + l.high));
  });
  if (loose.length) solids.push(place(own(own(new CrossSection(loose, 'NonZero')).intersect(outer)), -wall, -wall + Math.min(deep, Math.max(0.6, deep * 0.45))));
  const glass: CrossSection[] = [], cracks: Ring[] = [];
  for (const p of panes) {
    const left = glassLeft(wasm, own, p, random);
    if (!left) continue;
    const g = gap ? own(left.glass.subtract(gap)) : left.glass;
    if (!g.isEmpty()) glass.push(g), cracks.push(...left.cracks);
  }
  const thick = glassDeep(deep);
  // First the bars, so they keep their own colour where the glass runs into them.
  const frame = own(Manifold.union(solids));
  let whole = frame;
  if (glass.length) {
    let sheet = accent(own, place(union(wasm, own, glass), -wall, -wall + thick), 'brokenglass');
    if (cracks.length) sheet = own(sheet.subtract(place(own(new CrossSection(cracks, 'NonZero')), -wall + thick * 0.5, -wall + thick + 1)));
    whole = own(frame.add(sheet));
  }
  // What hangs on nothing fell out.
  const bodies = whole.decompose().map(own);
  return bodies.reduce((a, b) => (b.volume() > a.volume() ? b : a));
}

/** The glass left in the broken light of a door, standing in the back of its leaf: solids to add to the wall. */
export function brokenLight(wasm: Wasm, own: Own, o: Stated, { u, z0, wall, place }: StatePlace, light: CrossSection): Manifold[] {
  const random = sourceOf(o, u, z0 + 3), out: Manifold[] = [];
  for (const pane of light.decompose().map(own)) {
    // At least a few points of glass: an empty light would look open, not broken.
    const left = glassLeft(wasm, own, pane, () => 0.3 + random() * 0.65);
    if (!left) continue;
    let sheet = accent(own, place(left.glass, -wall, -wall + glassDeep(TRIM.leaf)), 'brokenglass');
    if (left.cracks.length) sheet = own(sheet.subtract(place(own(new wasm.CrossSection(left.cracks, 'NonZero')), -wall + glassDeep(TRIM.leaf) * 0.5, 1)));
    // Only what holds on to the door.
    const all = sheet.decompose().map(own), edge = place(own(own(pane.offset(0.3, 'Miter', 2)).subtract(own(pane.offset(-0.05, 'Miter', 2)))), -wall, 0);
    out.push(...all.filter((q) => own(q.intersect(edge)).volume() > 1e-4));
  }
  return out;
}
