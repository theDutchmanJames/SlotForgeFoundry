// A tent of the paddock: cloth over a row of light frames, its roof two slopes
// or one curve, any side open, closed, with windows or rolled up, a floor, and
// racks of tyres in it as fixed shapes. x across, y away from the front, z up.
// The frames, the cloth and the racks print flat, a curved roof standing on end.
import { floorFinish } from './building-texture.ts';
import { cutAt } from './endurance-wall.ts';
import { LETTERING, checkText, fitHeight, raisedText } from './lettering.ts';
import { CLOTHS, VALANCES, cloth, dyed, nameDeep, nameHigh, valance, checkName, named } from './paddock-awning.ts';
import { RACK_PAINTS, TYRES_SHOWN, checkRack, rackSize, tyreRack, type Rack } from './paddock-tyres.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, half, halves, rect, thick } from './plain-shapes.ts';
import { gusset, rivet, sheet, steelSheet, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import { finishSettings } from './wall-finish.ts';
import { barRing } from './lattice.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Tent = {
  kind: string; bays: number; bayWidth: number; depth: number; height: number; roofRise: number; roofShape: string; roofColour: string; stripes: string; second: string; hem: string; text: string;
  frontSide: string; backSide: string; leftSide: string; rightSide: string; wallColour: string; ground: string; racks: string; tiers: number; shown: string; tyre: number; wide: number; paint: string; frames: string;
};
const SIDES = [['open', 'Open'], ['closed', 'Closed'], ['window', 'Closed, with windows'], ['rolled', 'Rolled up']] as const;
const PAINTS = [['white', 'White'], ['steel', 'Bare metal'], ['iron', 'Dark grey']] as const;
const HAS_RACKS = ['racks', 'back', 'both', 'middle'] as const;

/** The strips a curved cloth is made of. */
const STRIPS = 48;
/** What every part is drawn from. */
function plan(t: Tent) {
  const k = detailScale(), W = t.bays * t.bayWidth, D = t.depth, H = t.height, m = thick(2.4, 1.7), f = thick(2.4, 1.8), ov = 3 * k, lid = thick(1.5, 1.2), tc = thick(1.4, 1.1), up = Math.max(0.3, 0.4 * k), S = t.ground === 'none' ? 0 : thick(2.4, 2), mid = D / 2, slope = t.roofRise / mid;
  const curved = t.roofShape === 'curve', R = (mid * mid + t.roofRise * t.roofRise) / (2 * t.roofRise);
  /** The underside of the cloth over a place across the tent. */
  const under = (y: number) => (curved ? H + t.roofRise - R + Math.sqrt(Math.max(0, R * R - (y - mid) ** 2)) : H + t.roofRise - slope * Math.abs(y - mid));
  // How far round its circle a curved cloth goes, each side of the top; it is made of flat strips, whose middles lie a little inside the circle.
  const half0 = Math.asin(Math.min(1, mid / R)), reach = half0 + ov / R, sag = R * (1 - Math.cos(reach / STRIPS));
  /** An arc under the curved cloth, `off` in from it, from the front to the back: as far off where it is steep as at the top. */
  const arc = (off: number, n: number): Ring => Array.from({ length: n + 1 }, (_, j): Vec2 => { const g = -half0 + (2 * half0 * j) / n; return [mid + (R - sag - off) * Math.sin(g), H + t.roofRise - R + (R - sag - off) * Math.cos(g)]; });
  const lines = Array.from({ length: t.bays + 1 }, (_, i) => (i * (W - f)) / t.bays);
  // Between two frames, clear of their rivets: with few bays the frames stand closer than a bay is wide.
  const beside = rivet().high + 0.05, rack: Rack = { width: Math.min(t.bayWidth - f - 1.6 * k, (W - f) / t.bays - f - 2 * beside), tiers: t.tiers, tyre: t.tyre, wide: t.wide, shown: t.shown, paint: t.paint }, size = rackSize(rack);
  return { k, W, D, H, m, f, ov, lid, tc, up, S, mid, slope, curved, R, reach, arc, under, lines, beside, rack, size };
}
type Plan = ReturnType<typeof plan>;

/** Cloth down a side, drawn from its left end as seen from outside: seams, a hem, windows, or rolled up under the eaves. `cuts`: where its bays meet. */
function wallCloth(T: Tools, t: Tent, p: Plan, what: string, outline: CrossSection, cuts: readonly number[], high: number, a: Vec3, origin: Vec3, dir: Vec3, most = Infinity): Manifold {
  const { k, tc, up } = p, { own } = T, lay = (cs: CrossSection | Ring, from: number, to: number) => T.sweep(cs, a, Z, origin, dir, from, to), colour = t.wallColour, bar = thick(1, 0.85), n = cuts.length - 1;
  const inside = (cs: CrossSection) => own(cs.intersect(outline));
  const hem = own(outline.subtract(own(outline.offset(-1.3 * k, 'Miter', 3)))), bits: Manifold[] = [lay(outline, 0, tc), lay(hem, tc - 0.1, tc + up)];
  const wins: Ring[] = what === 'window' ? cuts.slice(1).flatMap((v, i) => { const u0 = cuts[i] + 4.5 * k, u1 = v - 4.5 * k; const v0 = high * 0.42, v1 = Math.min(high * 0.78, most); return u1 - u0 > 9 * k && high > 24 * k && v1 - v0 > 5 * k ? [rect(u0, v0, u1, v1)] : []; }) : [];
  // Two seams in each bay, straps along its middle that end short of a window.
  for (let i = 0; i < n; i++) {
    const u0 = cuts[i], u1 = cuts[i + 1], step = u1 - u0;
    if (i) bits.push(lay(inside(T.poly(rect(u0 - bar, 0.2, u0 + bar, 1e3))), tc - 0.1, tc + up));
    if (!wins.length) for (const q of [1 / 3, 2 / 3]) bits.push(lay(inside(T.poly(rect(u0 + step * q - 0.45, 0.4, u0 + step * q + 0.45, 1e3))), tc - 0.1, tc + up * 0.7));
  }
  const body = cloth(T, T.union(...bits), colour), glass: Manifold[] = [];
  for (const w of wins) {
    const [[u0, v0], , [u1, v1]] = w, cols = Math.max(1, Math.round((u1 - u0) / (11 * k)));
    glass.push(dyed(T, lay(w, tc - 0.1, tc + up + 0.2), t.roofColour === colour ? t.second : t.roofColour));
    for (let j = 0; j < cols; j++) glass.push(dyed(T, lay(rect(u0 + (j * (u1 - u0)) / cols + (j ? bar / 2 : bar), v0 + bar, u0 + ((j + 1) * (u1 - u0)) / cols - (j < cols - 1 ? bar / 2 : bar), v1 - bar), tc - 0.1, tc + up + 0.4), 'glass'));
  }
  return T.union(body, ...glass);
}
/** Cloth rolled up under the eaves, half a roll with its straps: flat on its back. */
function rolled(T: Tools, t: Tent, p: Plan, from: number, to: number, straps: readonly number[], z1: number, r: number, a: Vec3, origin: Vec3, dir: Vec3): Manifold {
  const { k } = p, roll = (q: number, u0: number, u1: number): Manifold => {
    const arc: Ring = Array.from({ length: 17 }, (_, j): Vec2 => { const g = (j * Math.PI) / 16; return [z1 - r - q * Math.cos(g), q * Math.sin(g)]; });
    return T.sweep(arc, Z, dir, [origin[0], origin[1], origin[2]], a, u0, u1);
  };
  return T.union(cloth(T, roll(r, from, to), t.wallColour), ...straps.filter((u) => u > from + k && u < to - k).map((u) => dyed(T, roll(r + STRAP, u - 0.7 * k, u + 0.7 * k), 'pitboard')));
}

/** How thick the straps of a roll are. */
const STRAP = 0.35;
function tentParts(t: Tent): PlainPart[] {
  const p = plan(t), { k, W, D, H, m, f, ov, lid, tc, up, S, mid, slope, curved, R, reach, arc, under, lines } = p, parts: PlainPart[] = [], edge = 3 * k, x0 = -ov, x1 = W + ov, last = lines.length - 1;
  // The floor, a slot right through it for each foot of a frame.
  if (S) {
    const x = halves(-edge, W + edge), y = halves(-edge, D + edge);
    x.forEach(([a, b], i) => y.forEach(([c, d], j) => {
      const many = x.length * y.length, n = i * y.length + j + 1;
      parts.push({ id: 'floor' + (many > 1 ? '-' + n : ''), name: 'Floor' + (many > 1 ? ' ' + n + ' of ' + many : ''), role: 'buildingBase', pose: 'up', apart: [(i - (x.length - 1) / 2) * 8, (j - (y.length - 1) / 2) * 8, -12], make: (T) => {
        const g = 0.15, plate = T.minus(T.box(-edge, -edge, 0, W + edge, D + edge, S), ...lines.flatMap((u) => [0, D - m].map((v) => T.box(u - g, v - g, -1, u + f + g, v + m + g, S + 1))));
        const laid = floorFinish(T.wasm, T.own, plate, T.poly(rect(-edge, -edge, W + edge, D + edge)), S, finishSettings(), t.ground, 5, { thick: S });
        return many > 1 ? T.own(laid.intersect(T.box(a + (i ? 0.05 : -1), c + (j ? 0.05 : -1), -1, b - (i < x.length - 1 ? 0.05 : -1), d - (j < y.length - 1 ? 0.05 : -1), 99))) : laid;
      } });
    }));
  }
  // The frames, the flat backs of the outer two to the cloth beside them: two legs, a tie at the eaves, rafters or a bent tube, struts from the tie.
  lines.forEach((u, i) => parts.push({
    id: 'frame-' + (i + 1), name: 'Frame ' + (i + 1), role: 'frame', pose: i === last ? LEFT : RIGHT, apart: [(i - last / 2) * 10, 0, 0],
    make: (T) => {
      const s = sheet(), bar = thick(1.7, 1.2), N = curved ? 24 : 2, top: Ring = curved ? arc(0.05, N) : [0, mid, D].map((y): Vec2 => [y, under(y) - 0.05]), low: Ring = curved ? arc(0.05 + m, N) : top.map(([y, z]): Vec2 => [y, z - m * Math.hypot(1, slope)]);
      s.full.push(rect(0, 0, m, under(0) - 0.05), rect(D - m, 0, D, under(D) - 0.05));
      for (let j = 0; j < N; j++) s.full.push([top[j], top[j + 1], low[j + 1], low[j]]);
      if (t.roofRise > 3.2 * m) {
        s.full.push(rect(0.1, H - m * 1.1, D - 0.1, H - 0.1));
        s.bars.push(barRing([mid, H - m * 0.5], [mid, under(mid) - m * 0.6], bar));
        for (const q of [0.25, 0.75]) if (under(D * q) - H > 2.6 * m) s.bars.push(barRing([mid + (q - 0.5) * 2 * m, H - m * 0.5], [D * q, under(D * q) - m * 0.6], bar));
        for (const [v, d] of [[m, 1], [D - m, -1]]) gusset(s, [v - d * 0.05, H - m * 1.1 + 0.05], d, -1, Math.min(6 * k, D / 5));
      } else for (const [v, d] of [[m, 1], [D - m, -1]]) s.bars.push(barRing([v - d * 0.1, H - 9 * k], [v + d * 8 * k, under(8 * k) - m * 0.7], bar));
      if (!S) s.full.push(rect(0, 0, m + 1.4 * k, 1.4 * k), rect(D - m - 1.4 * k, 0, D, 1.4 * k));
      return steelSheet(T, s, f, Y, Z, i === last ? [u + f, 0, 0] : [u, 0, 0], i === last ? LEFT : X, { paint: t.frames as Paint });
    },
  }));

  // The roof, striped from the ridge to the eaves.
  const count = Math.max(3, Math.round((x1 - x0) / ((t.stripes === 'narrow' ? 6 : 12) * k))) | 1, wide = (x1 - x0) / count, seams = Array.from({ length: count - 1 }, (_, j) => x0 + (j + 1) * wide), spans = cutAt(x0, x1, seams), cos = 1 / Math.hypot(1, slope);
  const piece = (T: Tools, [a, b]: Vec2, c: number, ring: (from: number, high: number) => Ring): Manifold => {
    const g0 = a + (c ? 0.05 : 0), g1 = b - (c < spans.length - 1 ? 0.05 : 0), run = (r: Ring, u0: number, u1: number) => T.sweep(r, Y, Z, O, X, u0, u1), base = cloth(T, run(ring(0, lid), g0, g1), t.roofColour), on: Manifold[] = [];
    if (t.stripes !== 'none') { for (let j = 1; j < count; j += 2) { const u = x0 + j * wide; if (u > a - 0.1 && u + wide < b + 0.1) on.push(dyed(T, run(ring(lid - 0.1, lid + up), Math.max(g0, u), Math.min(g1, u + wide)), t.second)); } }
    else for (const u of seams) if (u > a + 1 && u < b - 1) on.push(cloth(T, run(ring(lid - 0.1, lid + up), u - 0.45, u + 0.45), t.roofColour));
    return T.union(base, ...on);
  };
  if (curved) {
    // A shell bent over the frames, printed on its end.
    const c0 = H + t.roofRise - R, N = STRIPS, ring = (from: number, to: number): Ring => { const at = (r: number, j: number): Vec2 => { const g = -reach + (2 * reach * j) / N; return [mid + r * Math.sin(g), c0 + r * Math.cos(g)]; }; return [...Array.from({ length: N + 1 }, (_, j) => at(R + from, j)), ...Array.from({ length: N + 1 }, (_, j) => at(R + to, N - j))]; };
    spans.forEach((s, c) => parts.push({ id: 'roof' + half(spans, c).id, name: 'Curved cloth' + half(spans, c).name, role: 'roof', pose: LEFT, apart: [(c - (spans.length - 1) / 2) * 8, 0, 26], make: (T) => piece(T, s, c, ring) }));
  } else
    for (const side of [0, 1]) {
      const d = side ? -1 : 1, at = (y: number) => (side ? D - y : y), ring = (from: number, to: number): Ring => [[at(-ov), under(-ov) + from / cos], [at(mid - 0.02), under(mid) + from / cos], [at(mid - 0.02), under(mid) + to / cos], [at(-ov), under(-ov) + to / cos]];
      spans.forEach((s, c) => parts.push({ id: 'roof-' + (side ? 'back' : 'front') + half(spans, c).id, name: 'Roof, ' + (side ? 'back' : 'front') + half(spans, c).name, role: 'roof', pose: [0, -d * slope * cos, cos], apart: [(c - (spans.length - 1) / 2) * 8, -d * 16, 26], make: (T) => piece(T, s, c, ring) }));
    }
  // The hem along the eaves, front and back. Its foot hangs from the edge of the cloth: straight out from a slope, in front of where a curved roof ends.
  const g = reach, out = curved ? mid - (R + lid + up) * Math.sin(g) : -ov;
  // Cloth rolled up under the eaves is as thick as there is room for behind the hem, its straps with it.
  const thickRoll = 2.2 * k + 0.3, roll = t.hem === 'none' ? thickRoll : Math.min(thickRoll, -out - STRAP - 0.15);
  // Windows stand out from their cloth: where the hem hangs too close in front of them they end below it.
  let below = Infinity;
  if (t.hem !== 'none') {
    const c0 = H + t.roofRise - R, z1 = curved ? c0 + R * Math.cos(g) : under(-ov) - 0.1, z2 = curved ? c0 + (R + lid) * Math.cos(g) : z1 + lid / cos + 0.05, high = Math.max(6 * k, 4, t.text ? nameDeep(t.hem, x0, x1, 5.5 * k) - (z2 - z1) : 0), bits = cutAt(x0, x1, seams.map((u) => u + wide / 2));
    const size = Math.min(...bits.filter((_, c) => named(bits.length, c)).map(([a, b]) => fitHeight(t.text, b - a - 8 * k, Math.min(LETTERING.height[1], nameHigh(t.hem, high + z2 - z1, x0, x1, 5.5 * k, 0.42)))));
    checkName(t.text, size, 'the edge of the tent');
    if (-out - 0.05 < 0.05 + tc + up + 0.4 + 0.1) below = z1 - high - 0.3;
    for (const side of [0, 1])
      bits.forEach(([a, b], c) => parts.push({
        id: 'hem-' + (side ? 'back' : 'front') + half(bits, c).id, name: 'Edge, ' + (side ? 'back' : 'front') + half(bits, c).name, role: 'frame', pose: side ? REAR : FRONT, apart: [(c - (bits.length - 1) / 2) * 8, side ? 30 : -30, 18],
        make: (T) => {
          const tv = thick(1.2, 1), face = side ? D - out + 0.05 : out - 0.05, dir: Vec3 = side ? REAR : FRONT, colour = t.stripes === 'none' ? t.roofColour : t.second, lay = (cs: CrossSection, from: number, to: number) => T.sweep(cs, X, Z, [0, face, 0], dir, from, to), room = T.poly(rect(a + (c ? 0.05 : -1), -1, b - (c < bits.length - 1 ? 0.05 : -1), 1e4));
          const all = [cloth(T, lay(T.own(valance(T, t.hem, x0, x1, z2, high + z2 - z1, 5.5 * k).intersect(room)), 0, tv), colour), dyed(T, lay(T.own(T.poly(rect(x0, z2 - 1.1 * k, x1, z2)).intersect(room)), 0.1, tv + 0.35), t.roofColour)];
          if (t.text && !side && named(bits.length, c)) {
            all.push(dyed(T, T.own(raisedText(T.wasm, T.own, t.text, size, [(a + b) / 2, z2 - 1.4 * k - size * 0.62], -0.01, LETTERING.depth).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, face - tv, 0, 1])), ['pitboard', 'blue', 'green', 'red'].includes(colour) ? 'signboard' : 'pitboard'));
          }
          return T.union(...all);
        },
      }));
  }
  // Cloth down the sides, outside the frames.
  const bayEnds = [0, ...lines.slice(1, -1).map((u) => u + f / 2), W], z0 = S + 0.05;
  for (const [side, what] of [['front', t.frontSide], ['back', t.backSide]] as const) {
    if (what === 'open') continue;
    const back = side === 'back', face = back ? D + 0.05 : -0.05, dir: Vec3 = back ? REAR : FRONT, top = under(back ? D : 0) - 0.1, hangs = under(back ? D + tc + up : -tc - up) - 0.1, runs = cutAt(0, W, bayEnds);
    runs.forEach(([a, b], c) => parts.push({
      id: 'cloth-' + side + half(runs, c).id, name: 'Cloth, ' + side + half(runs, c).name, role: 'frame', pose: dir, apart: [(c - (runs.length - 1) / 2) * 8, back ? 20 : -20, 0],
      make: (T) => {
        const g0 = a + (c ? 0.05 : 0), g1 = b - (c < runs.length - 1 ? 0.05 : 0), cuts = bayEnds.filter((u) => u > a - 0.1 && u < b + 0.1), z = Math.min(top, hangs) - (curved ? 0.3 : 0);
        if (what === 'rolled') return rolled(T, t, p, g0, g1, cuts.flatMap((u, i) => (i ? [cuts[i - 1] + (u - cuts[i - 1]) * 0.3, cuts[i - 1] + (u - cuts[i - 1]) * 0.7] : [])), under(back ? D + 3 * k + 1 : -3 * k - 1) - 0.2, roll, X, [0, face, 0], dir);
        return wallCloth(T, t, p, what, T.poly(rect(g0, z0, g1, z)), cuts, z, X, [0, face, 0], dir, below);
      },
    }));
  }
  for (const [side, what] of [['left', t.leftSide], ['right', t.rightSide]] as const) {
    if (what === 'open') continue;
    const right = side === 'right', face = right ? W + 0.05 : -0.05, dir: Vec3 = right ? RIGHT : LEFT;
    parts.push({
      id: 'cloth-' + side, name: 'Cloth, ' + side, role: 'frame', pose: dir, apart: [right ? 22 : -22, 0, 0],
      make: (T) => {
        const n = Math.max(1, Math.round(D / (34 * k))), cuts = Array.from({ length: n + 1 }, (_, i) => (i * D) / n);
        if (what === 'rolled') return rolled(T, t, p, 0.1, D - 0.1, cuts.slice(1).map((v) => v - D / n / 2), H - 0.4, thickRoll, Y, [face, 0, 0], dir);
        const outline = T.poly([[0, z0], [D, z0], ...(curved ? arc(0.12, 32).reverse() : [D, mid, 0].map((y): Vec2 => [y, under(y) - 0.12]))]);
        return wallCloth(T, t, p, what, outline, cuts, H, Y, [face, 0, 0], dir);
      },
    });
  }
  // The racks, on the floor between the frames.
  const back = D - m - 0.4, put = (T: Tools, r: Rack, turn: number, at: Vec3) => T.own(T.own(tyreRack(T, r).rotate([0, 0, turn])).translate(at)), centre = (i: number) => (lines[i] + f + lines[i + 1]) / 2, zf = S + 0.05;
  if (t.racks === 'back' || t.racks === 'both') for (let i = 0; i < t.bays; i++) parts.push({ id: 'rack-' + (i + 1), name: 'Tyre rack ' + (i + 1), role: 'frame', pose: FRONT, apart: [(i - (t.bays - 1) / 2) * 10, 6, 0], make: (T) => put(T, p.rack, 0, [centre(i), back, zf]) });
  if (t.racks === 'both') {
    // Clear of the frame beside it and the rivets that stand out from that.
    const off = f + Math.max(0.4, p.beside - 0.1), y0 = m + 1 * k, y1 = back - p.size.deep - 2 * k, r: Rack = { ...p.rack, width: y1 - y0 };
    for (const d of [0, 1]) parts.push({ id: 'rack-end-' + (d + 1), name: 'Tyre rack at the ' + (d ? 'right' : 'left'), role: 'frame', pose: d ? LEFT : RIGHT, apart: [d ? 6 : -6, 0, 0], make: (T) => put(T, r, d ? -90 : 90, [d ? lines[last] - off + f : off, (y0 + y1) / 2, zf]) });
  }
  if (t.racks === 'middle') for (let i = 0; i < t.bays; i++) for (const d of [0, 1]) parts.push({ id: 'rack-' + (i * 2 + d + 1), name: 'Tyre rack ' + (i * 2 + d + 1), role: 'frame', pose: d ? REAR : FRONT, apart: [(i - (t.bays - 1) / 2) * 10, d ? 8 : -8, 0], make: (T) => put(T, p.rack, d ? 180 : 0, [centre(i), mid + (d ? 0.05 : -0.05), zf]) });
  return parts;
}

export const paddockTent = plainKind<Tent>({
  kind: 'paddocktent',
  title: 'Paddock tent',
  hint: 'A tent for the paddock: cloth over light frames, each side open, closed, with windows or rolled up, a floor and racks of tyres. The frames, the cloth and the racks print flat; the feet of the frames go through the floor.',
  defaults: {
    kind: 'paddocktent', bays: 3, bayWidth: 52, depth: 90, height: 62, roofRise: 24, roofShape: 'gable', roofColour: 'red', stripes: 'wide', second: 'white', hem: 'scallops', text: '',
    frontSide: 'open', backSide: 'closed', leftSide: 'open', rightSide: 'open', wallColour: 'white', ground: 'tiles', racks: 'back', tiers: 2, shown: 'tread', tyre: 19, wide: 8, paint: 'steel', frames: 'white',
  },
  limits: { bays: [1, 8], bayWidth: [30, 110], depth: [40, 135], height: [30, 100], roofRise: [6, 60], tiers: [1, 5], tyre: [10, 40], wide: [4, 20] },
  counts: ['bays', 'tiers'],
  fields: [
    ['bays', 'Bays'], ['bayWidth', 'Width of a bay'], ['depth', 'Depth'], ['height', 'Height of the sides'], ['roofRise', 'Height of the roof over them'], ['roofShape', 'Roof', [['gable', 'Two slopes'], ['curve', 'Curved']]],
    ['roofColour', 'Cloth of the roof', CLOTHS], ['stripes', 'Stripes', [['none', 'None'], ['wide', 'Broad'], ['narrow', 'Narrow']]], ['second', 'Stripes in', CLOTHS, ['stripes', 'wide', 'narrow']], ['hem', 'Edge of the roof', VALANCES], ['text', 'Name along the edge', null, ['hem', 'straight', 'scallops', 'points']],
    ['frontSide', 'Front', SIDES], ['backSide', 'Back', SIDES], ['leftSide', 'Left side', SIDES], ['rightSide', 'Right side', SIDES], ['wallColour', 'Cloth of the sides', CLOTHS], ['frames', 'Frames', PAINTS],
    ['ground', 'Floor', [['none', 'None'], ['tiles', 'Tiles'], ['decking', 'Boards'], ['chequer', 'Chequer plate'], ['plain', 'Smooth']]],
    ['racks', 'Racks of tyres', [['none', 'None'], ['back', 'Along the back'], ['both', 'Along the back and the ends'], ['middle', 'A double row in the middle']]], ['tiers', 'Tyres over each other', null, HAS_RACKS], ['shown', 'The tyres stand', TYRES_SHOWN, HAS_RACKS], ['tyre', 'A tyre is across', null, HAS_RACKS], ['wide', 'A tyre is wide', null, HAS_RACKS], ['paint', 'Racks', RACK_PAINTS, HAS_RACKS],
  ],
  check: (t) => {
    checkText(t.text, 'The name');
    const p = plan(t), { k, size } = p, mm = (v: number) => String(Math.ceil(v * 10) / 10);
    if (t.roofRise > t.depth / 2) throw Error('The roof is too steep: at most ' + mm(t.depth / 2) + ' mm high over the sides here.');
    // Bent further round than this, the edge of the cloth would come back in over the sides.
    const steep = (rise: number) => plan({ ...t, roofRise: rise }).reach > (84 * Math.PI) / 180;
    if (p.curved && steep(t.roofRise)) { let most = Math.floor(t.roofRise * 10) / 10; while (most > 1 && steep(most)) most -= 0.1; throw Error('A curved roof this high would bend back in under its edges: at most ' + String(Math.floor(most * 10 + 1e-6) / 10) + ' mm high over the sides here, or make the tent deeper.'); }
    if (t.height + t.roofRise > 188) throw Error('The frames are too high to print in one piece: the sides and the roof over them at most 188 mm together, now ' + mm(t.height + t.roofRise) + ' mm.');
    // Whether its name fits comes with the plan of its edge.
    tentParts(t);
    if (t.racks === 'none') return;
    checkRack(p.rack, 'A tyre rack');
    if (p.S + size.high > t.height - (t.racks === 'middle' ? 0 : p.m * 1.2) - 0.5) throw Error('The racks are higher than the sides of the tent: take fewer tyres over each other, or make its sides at least ' + mm(p.S + size.high + p.m * 1.2 + 0.5) + ' mm high.');
    if (t.racks === 'both') { const room = t.depth - 2 * p.m - size.deep - 3.4 * k; if (room < 20 * k) throw Error('There is no room for racks at the ends: make the tent deeper, or have them along the back only.'); checkRack({ ...p.rack, width: room }, 'A tyre rack at an end'); if (t.bays < 2 && p.W < 2 * size.deep + 24 * k) throw Error('There is no room for racks at both ends: make the tent wider.'); }
    if (t.depth < size.deep * (t.racks === 'middle' ? 2 : 1) + 2 * p.m + 6 * k) throw Error('The racks fill the tent: make it deeper, or the tyres smaller.');
  },
  parts: tentParts,
  footprint: (t) => { const { k, W, D, ov } = plan(t), e = Math.max(ov, 3 * k) + 3 * k + 1; return [-e, -e, W + e, D + e]; },
  about: (t, fmt) => 'A paddock tent, ' + fmt(t.bays * t.bayWidth) + ' mm wide and ' + fmt(t.depth) + ' mm deep, in ' + t.bays + (t.bays > 1 ? ' bays.' : ' bay.'),
  steps: (t) => [
    t.ground === 'none' ? 'Stand the frames on the table, evenly apart, and glue the cloth of the sides to them.' : 'Push the feet of the frames through the slots in the floor, their flat side in, and glue them.',
    ...(t.racks === 'none' ? [] : ['Glue the racks of tyres on the floor between the frames, before the roof goes on.']),
    'Glue the cloth of the sides to the outside of the frames.', t.roofShape === 'curve' ? 'Lay the roof over the frames.' : 'Lay the two halves of the roof on the frames and glue them where they meet.', ...(t.hem === 'none' ? [] : ['Glue the edge along the eaves, front and back.']),
  ],
  printing: 'Everything prints without supports: the frames, the cloth and the racks flat on their back' + ', a curved roof standing on its end.',
});
