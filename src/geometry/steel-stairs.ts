// Steel stairs up the outside of a building: a straight flight, a fire escape
// that zigzags from landing to landing, a stair tower that turns half way up
// each storey, and a ladder in a cage. An extra (extras.ts), made against a
// wall along y = 0: x along the wall from the middle of the top landing, the
// building behind it at y > 0, z up from the table; drawn coming up from the
// left and mirrored for the right. Every flight climbs at 45 degrees, so that it
// prints lying on the back of its steps; landings print as they stand, the
// frames under them, brackets and railings flat.
import { kitShapes, type KitShapes, type RailingSpec } from './kit-shapes.ts';
import { barRing } from './lattice.ts';
import { halves, rect, thick } from './plain-shapes.ts';
import { railingOpenings, railingPanel, type RailingStyle } from './railing-panel.ts';
import { coat, gusset, rivet, rivetRow, section, sheet, steelSheet } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

type Wall = 'front' | 'left' | 'back' | 'right';
interface Opening { wall: string; at: number; width: number; height: number; sill?: number; frame?: boolean; step?: boolean }
export interface StairLevel { width: number; depth: number; ox: number; oy: number; floor: number; eave: number; lean: number; openings: Opening[] }
/** What the stairs need to know of their building: its storeys, how thick its roof is, and how far out from a wall what stands out on it reaches, with the roof over it or not. */
export interface StairPlace { levels: readonly StairLevel[]; roof: number; out: (wall: Wall, roof: boolean) => number }
export interface StairSettings { wall: Wall; shape: string; to: string; from: string; steps: string; railing: string; at: number; width: number; height: number }

export const STAIR_SHAPES: [string, string][] = [['zigzag', 'Fire escape, zigzag'], ['tower', 'Stair tower, turning half way'], ['straight', 'Straight up'], ['ladder', 'Ladder in a cage']];
export const STAIR_TO: [string, string][] = [['2', 'Storey 2'], ['3', 'Storey 3'], ['4', 'Storey 4'], ['roof', 'The flat roof'], ['height', 'A height of its own']];

interface Tools extends KitShapes { wasm: Wasm; own: Own }
/** A part: which way is up on the plate, and along which way it is cut clear of what stands out on the wall. */
interface Item { key: string; name: string; role: string; up: Vec3; apart: Vec3; clear?: 'x' | 'z'; make: (T: Tools) => Manifold }
export interface StairPlan { items: Item[]; /** Along the wall, and out from it. */ from: number; to: number; deep: number; rise: number; mirrored: boolean }

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1], O: Vec3 = [0, 0, 0], OUT: Vec3 = [0, -1, 0];
/** The glue gap against the wall. */
const GAP = 0.2;
/** A flight climbs at most this far in one piece. */
const FLIGHT = 120;
const mm = (v: number) => String(Math.round(v * 10) / 10);
const sizes = () => {
  const k = detailScale();
  return { k, frame: thick(2.4, 1.5), side: thick(1.5, 1), tread: thick(1.5, 0.9), deck: thick(2.6, 1.7), rail: 18 * k, post: thick(3.6, 2), edge: thick(0.9, 0.7), bar: thick(1.7, 1.1) };
};

/** A landing: how high, its two lanes from the wall out, each from where to where along it, the end with a railing across it, and whether its outer lane is shut towards the stairs. */
interface Landing { z: number; lanes: Vec2[]; end: -1 | 0 | 1; shut: boolean }
interface Flight { from: number; dir: 1 | -1; lane: number; z: number; rise: number; n: number }

/** The stairs, planned: throws what cannot be, starting with their name. */
export function stairPlan(e: StairSettings, P: StairPlace, name = 'Steel stairs'): StairPlan {
  const S = sizes(), { k } = S, ground = P.levels[0], W = e.width, left = e.from === 'left', side = e.wall === 'front' || e.wall === 'back';
  const plane = (l: StairLevel) => ({ front: l.oy, back: -(l.oy + l.depth), left: l.ox, right: -(l.ox + l.width) })[e.wall];
  const start = (l: StairLevel) => ({ front: l.ox, back: -(l.ox + l.width), left: -(l.oy + l.depth), right: l.oy })[e.wall];
  const span = (l: StairLevel): Vec2 => { const a = start(l) - start(ground); return [a, a + (side ? l.width : l.depth)]; };
  const roof = e.to === 'roof', storey = roof || e.to === 'height' ? 0 : Number(e.to);
  if (storey > P.levels.length) throw Error(name + ' goes up to storey ' + storey + ': the building has ' + P.levels.length + '.');
  const top = P.levels.at(-1)!, rise = roof ? top.eave + P.roof : storey ? P.levels[storey - 1].floor : e.height;
  if (rise > top.eave + P.roof + 0.01) throw Error(name + ' would climb past the top of the building: at most ' + mm(top.eave + P.roof) + ' mm.');
  // The storeys it climbs past, all flush with the lowest.
  const past = P.levels.filter((l) => l.floor < rise - 0.01);
  for (const l of past) if (l.lean || Math.abs(plane(l) - plane(ground)) > 0.01) throw Error(name + ' climbs one upright wall: the storeys it goes past have to stand flush with the ground floor there.');
  const wall = past.map(span).reduce((a, b): Vec2 => [Math.max(a[0], b[0]), Math.min(a[1], b[1])]), off = P.out(e.wall, roof) + 0.4;
  // Openings, in the stairs' own frame.
  const own = (x: number) => (left ? x - e.at : e.at - x);
  const holes = P.levels.flatMap((l) => l.openings.filter((o) => o.wall === e.wall).map((o) => {
    const x = o.at + span(l)[0], h = o.width / 2 + (o.frame ? 3 * k : 0) + 0.4, z = l.floor + (o.sill ?? 0), ends = [own(x - h), own(x + h)];
    return [Math.min(...ends), z - (o.frame && o.sill ? 3 * k : 0), Math.max(...ends), z + o.height + (o.frame ? 3 * k : 0)];
  }));
  const clear = (u0: number, z0: number, u1: number, z1: number) => !holes.some((h) => u0 < h[2] && h[0] < u1 && z0 < h[3] && h[1] < z1);
  const inside = (u0: number, u1: number, what: string) => {
    const [a, b] = left ? [e.at + u0, e.at + u1] : [e.at - u1, e.at - u0];
    if (a < wall[0] - 0.011 || b > wall[1] + 0.011) throw Error(name + ' ' + what + ' past the end of the wall: ' + (u1 - u0 > wall[1] - wall[0] ? 'that takes ' + mm(u1 - u0) + ' mm of wall, and there is ' + mm(wall[1] - wall[0]) + '.' : 'put it at ' + mm(e.at + Math.max(0, wall[0] - a) - Math.max(0, b - wall[1])) + ' mm.'));
  };
  if (e.shape === 'ladder') return ladder(e, S, rise, off, !!storey, left, clear, inside, name);

  // Where it stops on the way: at every storey, half way too, and wherever a flight would be too long.
  const floors = [...past.slice(1).map((l) => l.floor).filter((z) => e.to !== 'height' || z < rise - 30 * k), rise], stops: number[] = [];
  let z = 0;
  for (const f of floors) {
    const least = e.shape === 'tower' || (e.shape === 'zigzag' && floors.length === 1) ? 2 : 1, n = Math.max(least, Math.ceil((f - z) / FLIGHT - 1e-6)), z0 = z;
    for (let j = 1; j <= n; j++) stops.push(j === n ? f : z0 + ((f - z0) * j) / n);
    z = f;
  }
  const m = stops.length, turning = e.shape !== 'straight', G = S.frame + 0.2, deep = turning ? 2 * W + G : W, long = Math.max(W + 2 * k, 26 * k), h = long / 2;
  const flights: Flight[] = stops.map((to, i) => {
    const from = i ? stops[i - 1] : 0, up = to - from, n = Math.max(2, Math.ceil(up / (6.6 * k) - 1e-6)), near = (m - 1 - i) % 2 === 0;
    return { from: 0, dir: !turning || near ? 1 : -1, lane: turning && !near ? 1 : 0, z: from, rise: up, n };
  });
  const runOf = (f: Flight) => f.rise - f.rise / f.n;
  const landings: Landing[] = [];
  let far = -h;
  if (turning) {
    const most = Math.max(...flights.map(runOf)), end = -h - most - long;
    far = Math.min(end, -h - most);
    flights.forEach((f, i) => {
      f.from = f.dir > 0 ? -h - runOf(f) : -h;
      if (f.dir > 0) { landings.push({ z: stops[i], lanes: [[-h, h], [-h, h]], end: 1, shut: i === m - 1 }); return; }
      // Its lanes reach as far as the flight in each.
      const edge = (q?: Flight) => -h - (q ? runOf(q) : most);
      landings.push({ z: stops[i], lanes: [[end, edge(flights[i + 1])], [end, edge(f)]], end: -1, shut: false });
    });
    // Nothing to stand on at the far end: the first flight begins there.
    if (m < 2) far = -h - most;
  } else {
    let u = -h;
    for (let i = m - 1; i >= 0; i--) {
      landings.unshift({ z: stops[i], lanes: [[u, u + long]], end: i === m - 1 ? 1 : 0, shut: false });
      flights[i].from = u - runOf(flights[i]);
      u = flights[i].from - long;
    }
    far = flights[0].from;
  }
  const ends = landings.map((l): Vec2 => [Math.min(...l.lanes.map((q) => q[0])), Math.max(...l.lanes.map((q) => q[1]))]);
  inside(Math.min(...ends.map((q) => q[0])), h, 'reaches');

  const items: Item[] = [], yo = -off - deep - 0.05, laneY = (lane: number) => -off - lane * (W + G);
  const style = e.railing as RailingStyle, spec = { band: 1.6 * k, thick: S.frame, height: S.rail, post: Math.max(2.6 * k, style === 'lattice' ? 1.75 : 0) };
  const several = (n: number, i: number) => (n > 1 ? ' ' + (i + 1) : '');

  flights.forEach((f, i) => {
    const r = f.rise / f.n, run = runOf(f), d = 1.45 * r, y0 = laneY(f.lane), low = i ? r - d : 0, a: Vec3 = [f.dir, 0, 0], origin: Vec3 = [f.from, 0, f.z], t0 = 0.05, t1 = run - 0.05;
    // Its side, in the way it climbs and up: between the line of the noses of its steps and the back of them.
    const outline: Ring = i ? [[t0, low + t0], [t0, r + t0], [t1, t1 + r], [t1, t1 + r - d]] : [[t0, 0], [t0, r + t0], [t1, t1 + r], [t1, t1 + r - d], [d - r, 0]];
    items.push({
      key: 'flight-' + (i + 1), name: ', flight' + several(m, i), role: 'floor', up: [-f.dir, 0, 1], apart: [0, -14, 6 + i * 6],
      make: (T) => {
        const { own } = T, flat = T.poly(outline), across = (cs: ReturnType<KitShapes['poly']>, from: number, to: number) => T.sweep(cs, a, Z, origin, OUT, from - y0, to - y0);
        const treads = Array.from({ length: f.n - 1 }, (_, j): Ring => { const v = (j + 1) * r, u = j * r; return [[u, v], [u + d, v], [u + d - S.tread, v - S.tread], [u - S.tread, v - S.tread]]; });
        // The last ends at the landing: under its edge it reaches down to the plate it prints on.
        const w = S.tread * 1.4, v = (f.n - 1) * r, foot = t1 + r - d, q = Math.max(0, v - S.tread - (foot - w));
        treads.push([[t1, v], [t1, foot], [t1 - w, foot - w], [t1 - w - q, foot - w + q], [t1 - w - q, v]]);
        const steps = own(own(T.wasm.CrossSection.union(treads.map((ring) => T.poly(ring)))).intersect(flat));
        let solid = own(T.wasm.Manifold.union([across(flat, 0, S.side), across(flat, W - S.side, W), across(steps, S.side - 0.01, W - S.side + 0.01)]));
        const bits: Manifold[] = [], wide = W - 2 * S.side;
        if (e.steps === 'open') {
          // A grating: slots straight down between bars that run from its nose to its back.
          const bar = Math.max(0.9, 1.1 * k), cols = Math.max(1, Math.round((wide - bar) / Math.max(2, 3 * k))), hw = (wide - (cols + 1) * bar) / cols;
          if (hw > 0.7)
            for (let j = 0; j < f.n - 1; j++) {
              const u0 = j * r + bar, u1 = (j < f.n - 2 ? j * r + d - S.tread : t1 - w - q) - bar;
              if (u1 - u0 > S.tread + 0.8) for (let c = 0; c < cols; c++) { const at = S.side + bar + c * (hw + bar); bits.push(T.sweep([[u0, -S.tread - 0.2], [u1 + 0.2, -S.tread - 0.2], [u1 - S.tread - 0.2, 0.2], [u0, 0.2]], a, Z, [f.from, y0, f.z + (j + 1) * r], OUT, at, at + hw)); }
            }
          if (bits.length) solid = own(solid.subtract(own(T.wasm.Manifold.union(bits))));
        } else {
          const size = Math.max(1.6, 1.9 * k), stud = lozenge(T, size);
          for (let j = 0; j < f.n - 1; j++) for (let p = 0; p < 3; p++) {
            const u = j * r + (d * (p + 0.7)) / 3.2, cols = Math.max(2, Math.round(wide / (1.5 * size)));
            if (u + size / 2 > Math.min(t1, j * r + r) - 0.2) continue;
            for (let q = 0; q < cols; q++) bits.push(own(own(stud.rotate([0, 0, (p + q) % 2 ? 45 : -45])).translate([f.from + f.dir * u, y0 - S.side - ((q + 0.5) * wide) / cols, f.z + (j + 1) * r])));
          }
          if (bits.length) solid = own(solid.add(own(T.wasm.Manifold.union(bits))));
        }
        return coat(own, solid);
      },
    });
    // On its open side a handrail, one with a channel over the side of the steps.
    items.push({
      key: 'flightrail-' + (i + 1), name: ', railing of flight' + several(m, i), role: 'frame', up: OUT, apart: [0, -28 + (f.lane || !turning ? 0 : 10), 6 + i * 6],
      make: (T) => {
        const { own } = T, yb = y0 - W - 0.05, R = rivet(), edge = S.edge * 1.42;
        const line: [Vec2, Vec2] = [[t0, t0 + r], [t1, t1 + r]], drawn = railingOpenings(T.wasm, own, style, line, { height: S.rail, band: 1.6 * k, post: spec.post });
        // On the slope its thin bars come out thinner: the openings give them back what they lost.
        const bars = style === 'lattice' ? 0.9 - spec.post * 0.3 : ['wires', 'mesh'].includes(style) ? 0.9 - Math.max(0.8, spec.post * 0.37) * Math.SQRT1_2 : 0, lost = Math.max(bars / 2, 0.86 - spec.post * 0.733 * Math.SQRT1_2), open = drawn && lost > 0 ? own(drawn.offset(-lost, 'Miter', 2)) : drawn;
        const shape = T.poly([...outline.slice(0, 1), [t0, t0 + r + S.rail], [t1, t1 + r + S.rail], ...outline.slice(3)]);
        const up = (cs: ReturnType<KitShapes['poly']>, from: number, to: number) => T.sweep(cs, a, Z, origin, OUT, from - yb, to - yb);
        const web = own(T.poly([[t0 - 9, t0 - 9 + r - edge], [t1 + 9, t1 + 9 + r - edge], [t1 + 9, t1 + 9 + r - d + edge], [t0 - 9, t0 - 9 + r - d + edge]]).intersect(own(shape.offset(-S.edge, 'Miter', 2))));
        const body = own(up(open ? own(shape.subtract(open)) : shape, 0, S.frame).subtract(up(web, S.frame * 0.65, S.frame + 1)));
        // A bolt at each step.
        const bolts = Array.from({ length: f.n - 1 }, (_, j): Vec2 => [j * r + r * 0.72, (j + 1) * r - r * 0.02]).filter(([u]) => u > t0 + 2 * R.r && u < t1 - 2 * R.r).map((c) => own(own(T.wasm.CrossSection.circle(R.r, 12)).translate(c)));
        return coat(own, bolts.length ? own(body.add(up(own(T.wasm.CrossSection.union(bolts)), 0.05, S.frame * 0.65 + R.high))) : body);
      },
    });
  });

  landings.forEach((l, i) => {
    const [u0, u1] = ends[i], n = landings.length, inset = Math.max(1.1, 1.2 * k), rails: RailingSpec = { ...spec, tab: 1.2, style };
    // It stops short of the wall: clear of a door's frame.
    const y0 = Math.min(off, 3 * k + 0.4), across = off + deep - y0 - 0.2, shut = turning ? W - 0.4 : 0;
    const railing = (T: Tools, which: 'end' | 'shut') =>
      which === 'end' ? T.railing({ from: [l.end > 0 ? u1 : u0, -y0], dir: [0, -1], len: across, inward: [-l.end, 0], z: l.z, inset, spec: rails }) : T.railing({ from: [l.lanes[1][0], laneY(1) - 0.2], dir: [0, -1], len: shut, inward: [1, 0], z: l.z, inset, spec: rails });
    items.push({
      key: 'landing-' + (i + 1), name: ', landing' + several(n, i), role: 'floor', up: Z, apart: [0, -14, 9 + i * 6], clear: 'z',
      make: (T) => {
        const { own } = T, mid = laneY(1) + G / 2, plan = l.lanes.map(([a, b], q) => T.poly(l.lanes.length === 1 ? rect(a, -off - deep, b, -GAP) : q ? rect(a, -off - deep, b, laneY(1)) : rect(a, laneY(1) + G, b, -GAP)));
        // Between the lanes it ends where the shorter does: the railing of a flight goes there.
        if (l.lanes.length > 1) plan.push(T.poly(rect(u0, laneY(1) - 0.01, Math.min(...l.lanes.map((q) => q[1])), laneY(1) + G + 0.01)));
        let solid = T.sweep(own(T.wasm.CrossSection.union(plan)), X, [0, 1, 0], O, Z, l.z - S.deck, l.z);
        const near = 2.6 * k, rim = inset + S.frame + 1, bits: Manifold[] = [], bar = Math.max(0.9, 1.2 * k);
        l.lanes.forEach(([a, b], q) => {
          const x0 = a + (l.end < 0 || (l.shut && q) ? rim : near), x1 = b - (l.end > 0 ? rim : near), y1 = q ? mid - bar / 2 : -off - 0.5 * k, y0 = q || l.lanes.length === 1 ? -off - deep + near : mid + bar / 2;
          const cols = Math.max(1, Math.round((x1 - x0 + bar) / (Math.max(1.1, 1.9 * k) + bar))), rows = Math.max(1, Math.round((y1 - y0 + bar) / (7 * k))), hu = (x1 - x0 + bar) / cols - bar, hv = (y1 - y0 + bar) / rows - bar;
          if (e.steps === 'open') {
            if (hu > 0.7 && hv > 0.7) for (let c = 0; c < cols; c++) for (let p = 0; p < rows; p++) bits.push(T.box(x0 + c * (hu + bar), y0 + p * (hv + bar), l.z - S.deck - 1, x0 + c * (hu + bar) + hu, y0 + p * (hv + bar) + hv, l.z + 1));
          } else {
            const size = Math.max(1.6, 1.9 * k), stud = lozenge(T, size), nx = Math.max(1, Math.floor((x1 - x0) / (1.5 * size))), ny = Math.max(1, Math.floor((y1 - y0) / (1.5 * size)));
            for (let c = 0; c < nx; c++) for (let p = 0; p < ny; p++) bits.push(own(own(stud.rotate([0, 0, (c + p) % 2 ? 45 : -45])).translate([x0 + ((c + 0.5) * (x1 - x0)) / nx, y0 + ((p + 0.5) * (y1 - y0)) / ny, l.z])));
          }
        });
        if (bits.length) solid = e.steps === 'open' ? own(solid.subtract(own(T.wasm.Manifold.union(bits)))) : own(solid.add(own(T.wasm.Manifold.union(bits))));
        const pockets = [...(l.end ? railing(T, 'end').pockets : []), ...(l.shut ? railing(T, 'shut').pockets : [])];
        return coat(own, pockets.length ? own(solid.subtract(own(T.wasm.Manifold.union(pockets)))) : solid);
      },
    });
    const rail = (key: string, what: string, which: 'end' | 'shut', up: Vec3) => items.push({ key: key + '-' + (i + 1), name: what + several(n, i), role: 'frame', up, apart: [up[0] * 14, -14, 14 + i * 6], clear: 'x', make: (T) => { const p = railing(T, which).panel; return style === 'glass' ? p : coat(T.own, p); } });
    if (l.end) rail('endrail', ', end railing of landing', 'end', [l.end, 0, 0]);
    if (l.shut) rail('shutrail', ', railing across landing', 'shut', [-1, 0, 0]);
    // Two brackets to the wall, clear of windows and doors; shorter where they must be.
    const tb = thick(2.4, 1.5), at = [14, 10, 7, 5].flatMap((drop) => {
      const low = l.z - S.deck - drop * k, free = (c: number) => clear(c - tb / 2 - 0.3, low - 0.5, c + tb / 2 + 0.3, l.z - S.deck);
      const a = l.lanes[0][0], b = Math.min(...l.lanes.map((q) => q[1])), reach = (a0: number, b0: number) => { const n2 = Math.max(1, Math.round(Math.abs(b0 - a0) / k)); for (let q = 0; q <= n2; q++) { const c = a0 + ((b0 - a0) * q) / n2; if (free(c)) return c; } return null; };
      const p = reach(a + 3 * k, b - 3 * k), q = reach(b - 3 * k, a + 3 * k);
      return p === null || q === null || low < 0 ? [] : [{ drop: drop * k, at: q - p > tb + 2 * k ? [p, q] : [p] }];
    })[0];
    if (!at) throw Error(name + ' has no room for the brackets under its landing at ' + mm(l.z) + ' mm: a window or a door is in the way. Move the stairs, or the opening.');
    at.at.forEach((c, j) => items.push({
      key: 'bracket-' + (i + 1) + '-' + (j + 1), name: ', wall bracket' + several(n, i) + (at.at.length > 1 ? (j ? ' right' : ' left') : ''), role: 'frame', up: X, apart: [0, -6, 2 + i * 6], clear: 'x',
      make: (T) => {
        const s = sheet(), zt = l.z - S.deck - 0.05, w = Math.min(at.drop * 0.3, thick(2.6, 1.6)), far2 = Math.min((off + deep) * 0.72, at.drop * 2.6), zb = zt - at.drop;
        section(s, [GAP, zt - w / 2], [far2, zt - w / 2], w, S.edge);
        section(s, [GAP + w / 2, zb], [GAP + w / 2, zt], w, S.edge);
        s.full.push(barRing([GAP + w / 2, zb + w / 2], [far2 - w * 0.6, zt - w / 2], S.bar * 1.1));
        if (at.drop > 6 * k) gusset(s, [GAP + w * 0.9, zt - w * 0.9], 1, -1, at.drop * 0.34);
        return steelSheet(T, s, tb, OUT, Z, [c - tb / 2, 0, 0], X, { within: [GAP, zb, far2, zt] });
      },
    }));
  });

  // The frames that carry the outer edge of the landings, one above the other: posts from the table to the handrail of the highest.
  const groups: number[][] = turning ? [landings.flatMap((l, i) => (l.end > 0 ? [i] : [])), landings.flatMap((l, i) => (l.end < 0 ? [i] : []))].filter((g) => g.length) : landings.map((_, i) => [i]);
  groups.forEach((g, q) => {
    const lane = turning ? 1 : 0, u0 = Math.min(...g.map((i) => landings[i].lanes[lane][0])), u1 = turning && landings[g[0]].end < 0 ? Math.max(u0 + long, Math.min(...g.map((i) => landings[i].lanes[lane][1]))) : u0 + long;
    const high = landings[g.at(-1)!].z + S.rail, cuts = halves(0, high), what = ', posts' + (groups.length > 1 ? (turning ? (q ? ' of the far landings' : ' of the near landings') : ' ' + (q + 1)) : '');
    cuts.forEach(([v0, v1], c) =>
      items.push({
        key: 'posts-' + (q + 1) + (cuts.length > 1 ? '-' + (c + 1) : ''), name: what + (cuts.length > 1 ? ', piece ' + (c + 1) : ''), role: 'frame', up: OUT, apart: [0, -34, c * 10],
        make: (T) => {
          const { own } = T, s = sheet(), p = S.post, foot = 1.6 * k, beams = g.map((i) => landings[i]);
          for (const u of [u0 + p / 2, u1 - p / 2]) {
            section(s, [u, 0], [u, high], p, S.edge);
            // Base plates, not in the way of a flight that starts beside them.
            const sides = !turning ? [-1, 1] : (u < (u0 + u1) / 2) === landings[g[0]].end > 0 ? [u < (u0 + u1) / 2 ? 1 : -1] : [-1, 1];
            s.full.push(rect(u - p / 2 - (sides.includes(-1) ? 1.4 * k : 0), 0, u + p / 2 + (sides.includes(1) ? 1.4 * k : 0), foot));
            for (const d of sides) s.plates.push([[u + d * (p / 2 - 0.1), foot - 0.1], [u + d * (p / 2 + 1.4 * k), foot - 0.1], [u + d * (p / 2 - 0.1), foot + 3.4 * k]]);
          }
          let from = foot;
          for (const l of beams) {
            const [a, b] = l.lanes[lane], zb = l.z - S.deck - 1.4 * k, zc = (zb + l.z) / 2;
            section(s, [a, zc], [b, zc], l.z - zb, S.edge);
            // Crossed angles down to the beam below, with a plate where they meet.
            const w = u1 - u0 - 2 * p, tall = zb - from, tiers = Math.max(1, Math.round(tall / (w * 1.25)));
            if (tall > 7 * k) {
              for (let j = 0; j < tiers; j++) {
                const a0 = from + (tall * j) / tiers, a1 = from + (tall * (j + 1)) / tiers, x0 = u0 + p * 0.7, x1 = u1 - p * 0.7;
                s.bars.push(barRing([x0, a0], [x1, a1], S.bar), barRing([x1, a0], [x0, a1], S.bar));
                if (j) s.bars.push(rect(x0, a0 - S.bar / 2, x1, a0 + S.bar / 2));
                const c0: Vec2 = [(u0 + u1) / 2, (a0 + a1) / 2], z = 1.9 * S.bar;
                s.plates.push([[c0[0] - z, c0[1]], [c0[0], c0[1] - z], [c0[0] + z, c0[1]], [c0[0], c0[1] + z]]);
                s.rivets.push(c0);
              }
              const size = Math.min(w * 0.3, 6 * k);
              for (const [x, du] of [[u0 + p, 1], [u1 - p, -1]] as const) { gusset(s, [x - du * 0.05, zb + 0.05], du, -1, size); if (from > foot) gusset(s, [x - du * 0.05, from - 0.05], du, 1, size * 0.8); }
            }
            from = l.z + S.rail;
          }
          // A plate over each joint, in the posts and across.
          for (const [, v] of cuts.slice(0, -1)) for (const u of [u0 + p / 2, u1 - p / 2]) { s.plates.push(rect(u - p / 2, v - 4 * k, u + p / 2, v + 4 * k)); rivetRow(s, [u, v - 3 * k], [u, v - 1.4 * k], 2 * k); rivetRow(s, [u, v + 1.4 * k], [u, v + 3 * k], 2 * k); }
          for (const [, v] of cuts.slice(0, -1)) s.full.push(rect(u0 + p / 2, v - 1.8 * k, u1 - p / 2, v + 1.8 * k));
          const frame = steelSheet(T, s, S.frame, X, Z, [0, yo, 0], OUT, { within: [u0 - 9 * k, v0, Math.max(u1, ...beams.map((l) => l.lanes[lane][1])) + 9 * k, v1] });
          const room = T.box(-1e4, -1e4, v0, 1e4, 1e4, v1), panels: Manifold[] = [];
          for (const l of beams) {
            if (l.z > v1 || l.z + S.rail < v0) continue;
            const [a, b] = l.lanes[lane], panel = own(railingPanel(T.wasm, own, style, { ...spec, len: b - a }).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, a, yo - S.frame, l.z - 0.01, 1]));
            const cut = own(panel.intersect(room));
            panels.push(style === 'glass' ? cut : coat(own, cut));
          }
          return own(T.wasm.Manifold.union([frame, ...panels]));
        },
      }),
    );
  });
  // A post's foot reaches a little past the landings.
  const low = Math.min(far, ...ends.map((q) => q[0])) - 1.6 * k, highest = Math.max(h, ...ends.map((q) => q[1])) + 1.6 * k;
  return { items, from: left ? e.at + low : e.at - highest, to: left ? e.at + highest : e.at - low, deep: off + deep + S.frame + 0.5 * k + 0.3, rise, mirrored: !left };
}

/** A raised lozenge of chequer plate, its sides sloped: it prints on a level step and on one lying at 45 degrees. */
function lozenge(T: Tools, size: number): Manifold {
  const a = size / 2, b = Math.max(0.35, size * 0.2), high = Math.max(0.25, 0.3 * detailScale());
  return T.own(T.wasm.Manifold.hull([[-a, 0, -0.1], [a, 0, -0.1], [0, -b, -0.1], [0, b, -0.1], [-a * 0.55, 0, high], [a * 0.55, 0, high]]));
}

/** A ladder with a cage round it: on its back to print, in pieces if it is longer than the plate, on ties to the wall. */
function ladder(e: StairSettings, S: ReturnType<typeof sizes>, rise: number, off: number, storey: boolean, left: boolean, clear: (u0: number, z0: number, u1: number, z1: number) => boolean, inside: (u0: number, u1: number, what: string) => void, name: string): StairPlan {
  const { k } = S, w = e.width, h = w / 2, stile = thick(2.4, 1.5), deep = thick(3, 1.8), rung = thick(1.7, 1.1), hoop = thick(1.6, 1), out = deep + 11 * k, top = rise + 15 * k, items: Item[] = [];
  inside(-h - 2 * k, h + 2 * k, 'reaches');
  const n = Math.max(2, Math.round(rise / (7 * k))), pitch = rise / n, rungs = Array.from({ length: n }, (_, j) => (j + 1) * pitch);
  // Hoops half way between two rungs, every other gap; the joints of a long ladder in the gaps without one.
  const first = Math.max(1, Math.min(n - 1, Math.round((26 * k) / pitch))), hoops: number[] = [];
  for (let j = first; (j + 0.5) * pitch < top - 0.5 * pitch; j += 2) hoops.push((j + 0.5) * pitch);
  hoops.push(top - hoop);
  const pieces = Math.max(1, Math.ceil(top / 185)), cuts = [0, ...Array.from({ length: pieces - 1 }, (_, i) => { const want = (top * (i + 1)) / pieces / pitch - 0.5, j = first + 1 + 2 * Math.round((want - first - 1) / 2); return (j + 0.5) * pitch; }), top];
  for (let i = 0; i < pieces; i++)
    items.push({
      key: 'ladder' + (pieces > 1 ? '-' + (i + 1) : ''), name: ', ladder' + (pieces > 1 ? ', piece ' + (i + 1) : ''), role: 'frame', up: OUT, apart: [0, -20, i * 12],
      make: (T) => {
        const { own } = T, y = (v: number) => -off - v, bits: Manifold[] = [T.box(-h, y(deep), 0, -h + stile, y(0), top), T.box(h - stile, y(deep), 0, h, y(0), top)];
        for (const z of rungs) bits.push(T.box(-h + stile - 0.01, y(deep * 0.72), z - rung / 2, h - stile + 0.01, y(0), z + rung / 2));
        // A hoop bent in straight lengths; its corners lean at 45 degrees.
        const bend = w * 0.34, shape = (i0: number): Ring => { const l = -h + i0, r = h - i0, d = y(out) + i0, b = bend - i0 * 0.4; return [[l, y(i0 ? -1 : deep - 0.6)], [l, d + b], [l + b, d], [r - b, d], [r, d + b], [r, y(i0 ? -1 : deep - 0.6)]]; };
        const ring = own(T.poly(shape(0)).subtract(T.poly(shape(hoop)))), band = Math.max(1.2, 1.8 * k);
        for (const z of hoops) bits.push(own(own(ring.extrude(band)).translate([0, 0, Math.min(z - band / 2, top - band)])));
        const strap = (u: number, v: number) => T.poly(rect(u - hoop * 1.05, v - hoop * 0.75, u + hoop * 1.05, v + hoop * 0.75)), yd = y(out);
        const straps = own(ring.intersect(own(T.wasm.CrossSection.union([strap(-h, yd + bend + hoop), strap(h, yd + bend + hoop), strap(0, yd), strap(-h + bend * 0.6, yd + bend * 0.4), strap(h - bend * 0.6, yd + bend * 0.4)]))));
        bits.push(own(own(straps.extrude(top - hoops[0])).translate([0, 0, hoops[0]])));
        const whole = own(T.wasm.Manifold.union(bits));
        return coat(own, pieces > 1 ? own(whole.intersect(T.box(-1e3, -1e4, cuts[i], 1e3, 1e4, cuts[i + 1]))) : whole);
      },
    });
  // Ties to the wall; at a door upstairs the highest is a step to it.
  const tall = thick(2.2, 1.5), reach = h + 2 * k, places: number[] = [];
  for (let z = storey ? rise : rise - 12 * k; z > 12 * k; ) {
    let q = z;
    const step = storey && !places.length;
    while (!step && q > 8 * k && !clear(-reach, q - tall, reach, q)) q -= k;
    if (q <= 8 * k) break;
    places.push(q);
    z = q - 42 * k;
  }
  if (!places.length) throw Error(name + ' has no room for a tie to the wall: move the ladder, or the windows behind it.');
  places.reverse().forEach((z, i) => {
    const step = storey && i === places.length - 1;
    items.push({
      key: 'tie-' + (i + 1), name: step ? ', step to the door' : ', wall tie' + (places.length - (storey ? 1 : 0) > 1 ? ' ' + (i + 1) : ''), role: 'frame', up: Z, apart: [0, -8, i * 6], clear: 'z',
      make: (T) => {
        const back = -GAP, front = -off + 0.05, plate = Math.max(0.85, Math.min((back - front) * 0.45, thick(1.6, 1.2)));
        const bits = step ? [T.box(-reach, front, z - tall, reach, back, z)] : [T.box(-reach, back - plate, z - tall, reach, back, z), T.box(-h, front, z - tall, -h + stile, back - 0.01, z), T.box(h - stile, front, z - tall, h, back - 0.01, z)];
        return coat(T.own, T.own(T.wasm.Manifold.union(bits)));
      },
    });
  });
  return { items, from: e.at - reach, to: e.at + reach, deep: off + out + 0.2, rise, mirrored: !left };
}

/** `clear`: along which way it is cut clear of what stands out on the wall; 'y': its back is made level in front of that. `above`: only of what is higher than this. */
export interface StairPart { key: string; solid: Manifold; up: Vec3; apart: Vec3; clear?: 'x' | 'y' | 'z'; above?: number }
/** The stairs made, in their wall's own frame: along it from its left end, out of it at y < 0. */
export function buildStairs(wasm: Wasm, own: Own, plan: StairPlan, at: number): StairPart[] {
  const T: Tools = { ...kitShapes(wasm, own), wasm, own }, s = plan.mirrored ? -1 : 1;
  return plan.items.map((p) => {
    const made = p.make(T);
    return { key: p.key, solid: own((plan.mirrored ? own(made.mirror([1, 0, 0])) : made).translate([at, 0, 0])), up: [p.up[0] * s, p.up[1], p.up[2]], apart: [p.apart[0] * s, p.apart[1], p.apart[2]], ...(p.clear && { clear: p.clear }) };
  });
}
